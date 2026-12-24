/**
 * SketchUp(.skp) 해석기. 형식 지식은 공개 표본 바이트로 추론한 것에 비공개 참조 해석기(SketchUp C API를 비교 기준으로 맞춘 해석기)의
 * 형식 지식을 옮겨 더했다(docs/formats/skp.md).
 *
 * 지원: SketchUp 2021~2027(머리 뒤 "VFF" 블록 + ZIP 꾸러미, 안의 model.dat가 TLV)과
 * SketchUp 3·4·5·6·7·8·2013~2020(머리 뒤 MFC 객체 직렬화, src/mfcmodel.ts). 두 해석기가 같은 중간 모형(SkpModel)을 내서 장면 출력은 하나다.
 * 면(구멍 포함)·모서리·재질 색·그룹/컴포넌트/그림 인스턴스 변환·태그(보임·색·폴더·선 종류)·문자·치수·보조선·단면 평면·속성 사전·
 * 단위·카메라·장면(페이지)·스타일(style.xml 또는 옛 스타일 기록 + 렌더링 설정)을 읽는다. 부드러운 음영(매끈한 모서리)은 smooth 선택으로 낸다.
 * 무늬(텍스처)는 그림(readSkpImages)을 textures로 넘기면 면 무늬 좌표를 읽어 입힌다(2021+ 꾸러미의 무늬 그림·위치, 2020 이하의 CTexture·CFaceTextureCoords —
 *   넘기지 않으면 재질 색 = 무늬 평균색).
 * SketchUp 3보다 옛 판이나 모르는 MFC 스키마는 읽지 않고 까닭을 적은 경고와 빈 장면(meta.unsupported)을 돌려준다.
 */

import type { Scene3d, Texture3d } from 'opencad-viewer3d/types';
import { imageInfo } from 'opencad-viewer3d/texture';
import { readSkpHeader } from './header';
import { pbrImageReads, readSkpImages, zipImageReads, type SkpImageOptions, type SkpImages, type SkpPbrReads } from './images';
import { parseMaterialXml, type SkpMaterialInfo, type SkpPbrRole } from './materials';
import type { SkpMetaExtras } from './meta';
import { MfcRefused, readMfcModel, rememberMfcImages, takeMfcResult } from './mfcmodel';
import { readModelDat, type SkpModel } from './model';
import { inflateNative, STREAM_MIN_BYTES, streamModelDat, type InflateInput, type InflatePump } from './modelstream';
import { isOutOfMemory } from './oom';
import { buildSceneParts, type ScenePbr, type SceneTexture } from './scene';
import { axesMeta, cameraMeta, edgeColoringFor, locationMeta, pagesMeta, shadowMeta, styleFor, unitsFor } from './scene-meta';
import { parseStyleXml } from './styles';
import { blobSource, HEAD_BYTES, readSourceDirectory, SourceItems, type SkpSource } from './range';
import { findSkpZipItems, readZipItem, readZipItemPartial, runZipReads, runZipReadsAsync, zipItemData, type ZipItem, type ZipReads } from './zip';

export { readSkpHeader, type SkpHeader } from './header';
export { readModelDat, type SkpModel } from './model';
export { STREAM_MIN_BYTES } from './modelstream';
export { blobSource, bytesSource, sourceSha256, type SkpSource } from './range';
export {
  EDGE_UNKNOWN,
  edgeAt,
  edgeList,
  edgesFrom,
  faceAt,
  faceCorners,
  faceList,
  facesFrom,
  loopEdgesKnown,
  textureMapAt,
  type SkpEdges,
  type SkpFaces,
  type SkpTextureMaps,
} from './entities';
export { readSkpImages, type SkpImage, type SkpImages, type SkpImageOptions } from './images';
export { parseMaterialPbr, parseMaterialXml, type SkpMaterialInfo, type SkpMaterialPbr, type SkpMaterialTexture, type SkpPbrRole } from './materials';
export { colorizeRgba, rgbToHls, hlsToRgb, type ColorizeSpec } from './colorize';
export type { SkpExtraItems, SkpMaterialStat, SkpOutlineEntry, SkpTagStat, SkpTree } from './scene';
export { TREE_HIDDEN, TREE_MORE } from './scene';
export type * from './meta';
export { cameraMeta, pagesMeta, unitsFor } from './scene-meta';

/**
 * 읽는 가장 낮은 판(SketchUp 3 — #62부터). 해석기는 판 번호가 아니라 MFC 스키마로 가른다(mfcmodel.ts readHead — 3보다 옛 스키마·모르는 스키마는
 * meta.unsupported), 앱의 "아직 못 읽는 판" 안내(app/edition.ts unsupportedVersion)는 이 판보다 낮은 판 번호를 함께 본다
 */
export const SKP_MIN_SUPPORTED_MAJOR = 3;
/** 2021+ 형식(VFF + ZIP)이 시작하는 판. 이보다 낮으면 MFC 객체 직렬화다 */
export const SKP_ZIP_MIN_MAJOR = 21;
/**
 * 표본으로 확인한 가장 높은 판. 27(SketchUp 2027)은 87차에 실제 표본 하나(27.0.277)를 2026 표본 717개와 기록 단위로 견주어 올렸다:
 * 2021~2026의 기록·칸 길이가 그대로이고 해석기가 센 형상 수가 TLV 기록 수와 같다. 새로 본 기록(뿌리 0211·0215·0218, 렌더링 7388·738C,
 * style.xml 7019·7020)은 모두 빈 꼴·기본값이었다 — 뿌리 셋에 내용이 있으면 model.ts가 읽지 않았다고 경고한다(docs/formats/skp.md)
 */
export const SKP_MAX_CHECKED_MAJOR = 27;
/** 꾸러미의 스타일(styles/<이름>/style.xml)·재질(materials/<폴더>/material.xml) 항목 */
const STYLE_XML = /^styles\/(.+)\/style\.xml$/;
const MATERIAL_XML = /^materials\/(.+)\/material\.xml$/;

export interface SkpOptions {
  /** 장면 이름(보통 파일 이름) */
  name?: string;
  /**
   * 모형 바로 아래 그룹·컴포넌트마다 그물·모서리를 따로 나누고 meta.outline에 목록을 적는다(화면에서 하나씩 고르기용).
   * 기본 false(나누지 않으면 그리기 호출이 적다). 윗단계 인스턴스가 너무 많으면 나누지 않고 meta.outlineSkipped에 수를 적는다.
   */
  outline?: boolean;
  /**
   * 부드러운·매끈한 모서리와 숨긴 형상(숨긴 면·모서리·인스턴스)을 따로 묶어 장면에 더 넣는다(화면에서 켜고 끄기용).
   * 항목 id는 meta.extraItems에 적는다. 기본 false(예전처럼 그리지 않는다). 장면 범위(bounds)에는 넣지 않는다.
   */
  extras?: boolean;
  /** 매끈한 모서리로 이어진 면을 부드럽게 칠할 꼭짓점 법선(Mesh3d.normals)을 낸다. 기본 false(예전처럼 평면 음영) */
  smooth?: boolean;
  /**
   * 주석(문자·치수·보조선·보조점·단면 평면)을 펼쳐 선분 묶음(skp-dims-*·skp-leaders-*·skp-guides-*·skp-sections-*)·보조점(scene.points)과
   * meta.texts·dimensions·sectionPlanes·annotationItems로 낸다. 기본 true(모형에 주석이 없으면 출력이 같다). false면 펼치지 않는다
   * (144차 — 그 전에는 이 선택이 buildSceneParts에만 있어 넘겨도 듣지 않았다)
   */
  annotations?: boolean;
  /** 558차: 나무 노드마다 배치 행렬(meta.treeInfo.matrix)을 낸다 — GLB 내보내기(같은 정의를 한 번만 적고 자리만 여러 번 두기)용. 기본 false */
  placements?: boolean;
  /** 584차: 그물과 모서리의 좌표를 64비트 배열로 낸다(배열의 형은 Float32Array로 적혀 있다) — 부품과 윤곽을 재는 데(convert/platesjob.ts · outlinejob.ts)만 쓴다. 기본 false */
  fine?: boolean;
  /**
   * 561차: 중간 모형을 받아 가는 곳(앞 판과 견주기 — src/compare.ts). 주면 모형까지만 읽고 장면은 만들지 않는다(그물·모서리가 빈 장면).
   * 564차: 셋째 인자는 스타일 글을 푼 것(열쇠 = 렌더링 설정의 styleName)
   */
  takeModel?: (model: SkpModel, materials: Map<string, SkpMaterialInfo>, styles: ReadonlyMap<string, Map<number, string>> | undefined) => void;
  /** 진행 알림(0~1, 단계 글). 해석은 동기라 단계 안에서도 몇천 항목마다 부른다 */
  onProgress?: (fraction: number, stage: string) => void;
  /**
   * 무늬 그림(readSkpImages(bytes).materials). 주면 무늬 재질 면의 무늬 투영을 읽어 그물에 무늬 좌표(uvs)·무늬 id(texture)를 두고
   * 쓰인 그림을 scene.textures에 넣는다(바이트는 복사하지 않고 같은 배열을 쓴다). 그림 정보·색 바꾸기는 meta.textures.
   * 주지 않으면 예전처럼 무늬 평균색만 칠한다. 2020 이하는 재질 열쇠가 폴더다(readSkpImages가 같은 열쇠로 꺼낸다).
   */
  textures?: SkpImages['materials'];
  /**
   * PBR 그림(readSkpImages(bytes).pbr — 55차). 주면 무늬를 입힌 재질의 <mat:pbrMR> 법선·거칠기·금속·가림(108차) 그림을 scene.textures에 넣고(바이트는 같은 배열)
   * 그 재질 그물(앞면 무늬 좌표를 단 것)에 normalTexture·roughnessTexture·metallicTexture·occlusionTexture를 단다. 그림 없이 값만 켠 칸(roughness·metallic)은 주지 않아도 단다
   */
  pbrTextures?: SkpImages['pbr'];
  /** 무늬 좌표를 다는 정점 수 한도(기본 없음 — 516차 전에는 600만, scene.ts BuildOptions.maxUvVertices) */
  maxUvVertices?: number;
  /**
   * 미리 푼 꾸러미 항목(이름 → 풀린 바이트, 지금은 'model.dat'만 본다). 따로 푼 것을 넘기면 해석기가 다시 풀지 않는다
   * (길이가 목록의 원래 크기와 같을 때만 — 다르면 예전처럼 직접 푼다). 2021+ 파일만. 큰 파일은 skpToSceneAsync가 풀면서 읽어 더 적게 잡는다.
   * 해석기는 'model.dat' 항목을 꺼낸 뒤 이 Map에서 지운다: 모형 요소를 다 읽으면 풀린 바이트(큰 모형은 수백 MB)가
   * 장면을 만드는 동안 남지 않게 한다(부르는 쪽도 그 바이트를 따로 붙들지 않아야 놓인다)
   */
  inflated?: Map<string, Uint8Array>;
  /**
   * 파일 바이트를 다 쓰면(2021+는 꾸러미의 재질·스타일을 읽고 model.dat를 꺼낸 뒤 — 풀면서 읽으면 model.dat를 다 읽은 뒤, 2020 이하는 모형을 읽은 뒤) 그 버퍼를 떼어 놓는다
   * (ArrayBuffer.prototype.transfer(0) — 넘긴 bytes는 길이 0이 된다). 파일 바이트를 더 쓰지 않는 쪽(앱 워커)이 모형 요소를 읽고
   * 장면을 만드는 동안 파일 크기만큼 덜 잡게 켠다. bytes가 버퍼 전체를 보지 않거나 떼어 놓을 수 없으면 그대로 둔다. 켜면 그 뒤에
   * 같은 bytes로 readSkpImages를 부를 수 없다(그림은 먼저 꺼낸다). 기본 false
   */
  releaseBytes?: boolean;
}

type Transfer = (this: ArrayBuffer, newByteLength?: number) => ArrayBuffer;

/** 파일 버퍼를 떼어 놓는다(releaseBytes). 버퍼 전체를 보는 바이트만, transfer가 없거나 떼어 놓을 수 없으면 그대로 */
function releaseFile(bytes: Uint8Array): void {
  const buf = bytes.buffer;
  const transfer = (buf as unknown as { transfer?: Transfer }).transfer;
  if (typeof transfer !== 'function' || !(buf instanceof ArrayBuffer) || bytes.byteOffset !== 0 || bytes.byteLength !== buf.byteLength) return;
  try {
    transfer.call(buf, 0);
  } catch {
    /* 떼어 놓을 수 없는 버퍼는 그대로 둔다 */
  }
}

/** 무늬 그림 정보(meta.textures) — 화면(워커)이 그림을 풀어 알파를 재거나 색을 바꿀 때 쓴다 */
export interface SkpTextureInfo {
  /** Scene3d.textures의 id */
  id: string;
  /** 재질 표시 이름 */
  material: string;
  /** 재질 폴더(= model.dat 재질 이름) */
  folder: string;
  /** 꾸러미 안 그림 경로 */
  path: string;
  /** 무늬 한 장 크기(인치) */
  tile: [number, number];
  /** 투명 화소를 담을 수 있는 꼴(PNG 알파 등) — 실제로 쓰는지는 풀어 봐야 안다 */
  alphaPossible: boolean;
  /** 색을 바꾼 무늬(재질 type 2): 방식·재질 색(0~255)·원래 평균색 */
  colorize?: { type: 'shift' | 'tint'; color: [number, number, number]; average?: [number, number, number] };
  /**
   * PBR 그림(55차 — 법선·거칠기·금속, 108차 가림, 그림 하나가 여러 쓰임이면 여럿). 있으면 색 무늬가 아니다: 워커가 풀거나 색을 바꾸지 않고(alphaPossible false),
   * 재질 목록 견본도 아니다. 놓기·문맥 복구는 바이트 그대로(raw) 쥐었다 준다
   */
  pbr?: SkpPbrRole[];
}

type TexImage = SkpImages['materials'][number];

function emptyScene(name: string, warnings: string[], meta: Record<string, unknown>): Scene3d {
  return { name, units: 'unknown', meshes: [], lines: [], warnings, meta };
}

/** 해석 시작: 머리를 읽고 장면 이름·meta·경고·진행 알림을 둔다. SketchUp 파일이 아니면 빈 장면 */
interface Start {
  name: string;
  header: NonNullable<ReturnType<typeof readSkpHeader>>;
  meta: Record<string, unknown>;
  warnings: string[];
  progress: (f: number, stage: string) => void;
}

function startScene(bytes: Uint8Array, opts: SkpOptions): Start | Scene3d {
  const name = opts.name ?? 'SketchUp 모형';
  const progress = (f: number, stage: string): void => {
    try {
      opts.onProgress?.(f, stage);
    } catch {
      /* 알림 쪽 오류는 해석을 멈추지 않는다 */
    }
  };
  progress(0.02, '파일 머리 읽는 중');
  const header = readSkpHeader(bytes);
  // 311차: 0바이트 파일(덜 받은 클라우드 파일·끊긴 복사 — 휴대폰에서 흔함)은 다른 형식이 아니라 비어 있다고 알린다(빈 상태 견딤 감사 — 전에는 「SketchUp 파일이 아닙니다」)
  if (!header)
    return emptyScene(name, [bytes.length ? 'SketchUp 파일이 아닙니다(머리 표지 "SketchUp Model"이 없습니다)' : '파일이 비어 있습니다(0바이트). 받기나 복사가 끝났는지 확인한 뒤 다시 열어 주세요.'], {
      format: 'SketchUp',
    });
  const meta: Record<string, unknown> = { format: 'SketchUp', version: header.version, container: header.container };
  const warnings: string[] = [];
  if (header.container !== 'mfc') {
    if (header.major > SKP_MAX_CHECKED_MAJOR)
      warnings.push(`표본으로 확인하지 않은 SketchUp 버전 ${header.version}입니다. 2021~2027 형식으로 읽어 봅니다.`);
    else if (!(header.major >= SKP_ZIP_MIN_MAJOR)) warnings.push(`2021 이후 꼴(VFF + ZIP)인데 판이 ${header.version}입니다. 2021~2027 형식으로 읽어 봅니다.`);
  }
  return { name, header, meta, warnings, progress };
}

/** SketchUp 2020 이하: 객체 직렬화 하나(꾸러미·압축 없음). 무늬 그림을 먼저 꺼냈으면(readSkpImages) 그때 읽은 모형을 쓴다 */
function readMfcPackage(bytes: Uint8Array, st: Start, opts: SkpOptions): Package | Scene3d {
  const { name, header, meta, progress } = st;
  try {
    let res = takeMfcResult(bytes);
    if (!res) {
      progress(0.05, '옛 형식(2020 이하) 모형 읽는 중');
      res = readMfcModel(bytes, header, (f) => progress(0.05 + 0.59 * f, '모형 요소 읽는 중'));
      rememberMfcImages(bytes, res.images);
    }
    if (opts.releaseBytes) releaseFile(bytes);
    return { model: res.model, materials: res.materials, styles: res.styles, damaged: false, texImages: textureImages(res.materials, opts) };
  } catch (e) {
    if (e instanceof MfcRefused) {
      // 화면이 "아직 못 읽는 판" 안내를 띄우는 표시
      meta.unsupported = true;
      return emptyScene(name, [e.message], meta);
    }
    // 269차: 메모리가 모자라 난 오류는 「읽지 못했습니다」(파일 탓)로 감싸지 않고 그대로 던진다(oom.ts — 해석 워커가 메모리 글로 답한다). 아래 단계 catch도 같다
    if (isOutOfMemory(e)) throw e;
    return emptyScene(name, [`SketchUp 파일을 읽지 못했습니다: ${e instanceof Error ? e.message : String(e)}`], meta);
  }
}

/**
 * 2021+ model.dat를 어떻게 읽었는지(skpToSceneAsync onModelRead): stream 풀면서 정의를 하나씩, held 풀면서 읽었지만 정의 절은 통째로
 * 들고(재질·글꼴 절이 정의 절보다 뒤에 오거나 없음), whole 처음부터 통째로(작거나 압축이 아니거나 잘렸거나 내장 풀기가 없음),
 * shape 조각으로 읽을 수 없는 꼴(깨진 뿌리 등)이라 통째로 다시, inflate 내장 풀기가 실패해 직접 풀기
 */
export type SkpModelRead = 'stream' | 'held' | 'whole' | 'shape' | 'inflate';

/** skpToSceneAsync 선택 */
export interface SkpAsyncOptions extends SkpOptions {
  /** 압축된 model.dat가 이만큼(바이트) 이상이면 풀면서 읽는다(기본 STREAM_MIN_BYTES = 1 MiB, 0이면 압축된 모든 2021+ 파일) */
  streamMin?: number;
  /** model.dat를 어떻게 읽었는지 알린다(진단·훑기 도구용) */
  onModelRead?: (how: SkpModelRead) => void;
  /**
   * 풀면서 읽을 때 풀기를 맡길 곳(49차 — 앱 해석 워커는 풀기 워커에 맡겨 풀기와 객체 읽기를 겹친다: src/inflatepipe.ts).
   * 없으면 같은 스레드에서 푼다. 받는 바이트·차례가 같아 장면도 같다
   */
  inflate?: InflatePump;
}

/** SKP 바이트 → 장면. 읽지 못하는 판·깨진 파일은 경고와 함께 빈(또는 일부) 장면 */
export function skpToScene(bytes: Uint8Array, opts: SkpOptions = {}): Scene3d {
  const st = startScene(bytes, opts);
  if (!('header' in st)) return st;
  let read: Package | Scene3d;
  if (st.header.container === 'mfc') read = readMfcPackage(bytes, st, opts);
  else {
    const pkg = openZipPackage(bytes, st, opts);
    read = 'modelItem' in pkg ? readPackageModel(bytes, pkg, st, opts) : pkg;
  }
  return sceneFrom(read, st, opts);
}

/**
 * skpToScene과 같은 장면을 내되, 압축된 model.dat가 opts.streamMin(기본 1 MiB) 이상인 2021+ 파일은 내장 풀기(DecompressionStream)로
 * 조각조각 풀면서 읽는다(src/modelstream.ts) — 풀린 model.dat 전체(큰 모형은 수백 MB)를 들지 않는다. 내장 풀기가 없거나 실패하면
 * skpToScene처럼 통째로 푼다. releaseBytes면 파일 바이트는 압축된 model.dat를 다 읽은 뒤 놓는다
 */
export async function skpToSceneAsync(bytes: Uint8Array, opts: SkpAsyncOptions = {}): Promise<Scene3d> {
  const st = startScene(bytes, opts);
  if (!('header' in st)) return st;
  let read: Package | Scene3d;
  if (st.header.container === 'mfc') read = readMfcPackage(bytes, st, opts);
  else {
    const pkg = openZipPackage(bytes, st, opts);
    read = 'modelItem' in pkg ? await streamPackageModel(wholeModelBytes(bytes, opts.releaseBytes), pkg, st, opts) : pkg;
  }
  return sceneFrom(read, st, opts);
}

/** skpFileToScene 선택(장면은 skpToSceneAsync와 같다 — 무늬 그림은 직접 꺼내 넘긴다) */
export interface SkpFileOptions extends Omit<SkpAsyncOptions, 'textures' | 'pbrTextures' | 'inflated' | 'releaseBytes'> {
  /** 그림 꺼내기 선택(readSkpImages와 같다) */
  images?: SkpImageOptions;
  /**
   * 파일을 어떻게 읽었는지 알린다(진단·훑기 도구용): parts 2021+ 꾸러미에서 필요한 자리만, whole 파일 전체
   * (2020 이하 객체 직렬화·끝 목록이 없거나 깨진 꾸러미·SketchUp 파일이 아님)
   */
  onFileRead?: (how: SkpFileRead) => void;
}

export type SkpFileRead = 'parts' | 'whole';

/** skpFileToScene 결과 */
export interface SkpFileResult {
  scene: Scene3d;
  /** 꾸러미 안 그림(readSkpImages와 같다 — 못 꺼냈으면 없음) */
  images?: SkpImages;
  /** 그림을 꺼내다 난 예외 글(장면은 그림 없이 만든다) */
  imageError?: string;
}

/**
 * 파일(Blob·File 또는 SkpSource)을 앱 워커 차례로 해석한다: 그림을 꺼내고(readSkpImages) 그 무늬 그림으로 장면(skpToSceneAsync)을 만든다.
 * 2021+ 꾸러미는 파일 전체를 들지 않는다 — 머리·끝 레코드·중앙 목록과 필요한 항목만 읽고, 압축된 model.dat는 덩이씩 읽으며 푼다(src/range.ts).
 * 결과는 파일 전체 바이트로 readSkpImages → skpToSceneAsync(같은 선택, textures = 꺼낸 무늬 그림, releaseBytes)를 부른 것과 같다.
 * 다만 2021+ 꾸러미의 PBR 그림(images.pbr)은 61차부터 모형을 읽은 뒤 모형이 쓰는 재질(usedMaterialFolders)의 것만 꺼낸다(장면은 같다 —
 * 쓰지 않는 재질의 그림은 원래 장면에 들지 않았다. 한도는 꺼낸 그림만 쓴다).
 * 2020 이하(꾸러미 없는 객체 직렬화 — 모형을 읽으며 그림 자리를 찾는다), 끝 목록이 없거나 깨진 꾸러미(앞에서부터 항목을 찾는다),
 * SketchUp 파일이 아닌 것은 파일 전체를 읽어 그 길로 간다
 */
export async function skpFileToScene(file: Blob | SkpSource, opts: SkpFileOptions = {}): Promise<SkpFileResult> {
  const { images: imageOpts, onFileRead, ...sceneOpts } = opts;
  const src = typeof Blob !== 'undefined' && file instanceof Blob ? blobSource(file) : (file as SkpSource);
  const told = (how: SkpFileRead): void => {
    try {
      onFileRead?.(how);
    } catch {
      /* 알림 쪽 오류는 해석을 멈추지 않는다 */
    }
  };
  const head = await src.read(0, Math.min(src.size, HEAD_BYTES));
  const header = readSkpHeader(head);
  // 머리를 다 본 것이 확실할 때만(머리 문자열·VFF 블록이 읽은 바이트 안) — 아니면 파일 전체로 같은 판정을 한다
  let dir: ZipItem[] | null = null;
  if (header?.container === 'zip' && (head.length === src.size || header.bodyOffset + 16 <= head.length))
    try {
      dir = await readSourceDirectory(src);
    } catch {
      /* 깨진 끝 목록은 파일 전체로(앞에서부터 항목 찾기) */
    }
  const out = (scene: Scene3d, images: SkpImages | undefined, imageError: string | undefined): SkpFileResult => {
    const r: SkpFileResult = { scene };
    if (images) r.images = images;
    if (imageError !== undefined) r.imageError = imageError;
    return r;
  };
  const errText = (e: unknown): string => (e instanceof Error ? e.message : String(e)).slice(0, 300);
  let images: SkpImages | undefined;
  let imageError: string | undefined;
  if (!header || !dir || !dir.some((d) => d.name === 'model.dat')) {
    told('whole');
    const bytes = await src.read(0, src.size);
    try {
      images = readSkpImages(bytes, imageOpts);
    } catch (e) {
      imageError = errText(e);
    }
    const scene = await skpToSceneAsync(bytes, { ...sceneOpts, textures: images?.materials, pbrTextures: images?.pbr, releaseBytes: true });
    return out(scene, images, imageError);
  }
  told('parts');
  const items = new SourceItems(src);
  const read = (item: ZipItem): Promise<Uint8Array> => items.content(item);
  // 48차: 그림·재질 항목(큰 모형은 수백 개)을 하나씩 기다리지 않게 곧 읽을 차례를 알려 읽기를 겹친다(SourceItems.plan — 읽는 자리·값은 같다)
  const plan = (list: readonly ZipItem[]): void => items.plan(list);
  // 61차: PBR 그림은 모형을 읽은 뒤 쓰는 재질의 것만 꺼낸다(아래) — 여기서는 그 후보와 한도 상태만 받는다
  const later: { pbr?: SkpPbrReads } = {};
  try {
    images = await runZipReadsAsync(zipImageReads(dir, imageOpts, undefined, plan, (p) => (later.pbr = p)), read);
  } catch (e) {
    imageError = errText(e);
  }
  const o: SkpAsyncOptions = { ...sceneOpts, textures: images?.materials };
  const st = startScene(head, o);
  if (!('header' in st)) return out(st, images, imageError);
  st.progress(0.05, '꾸러미(ZIP) 목록 읽는 중');
  const pkg = await runZipReadsAsync(packageReads({ items: dir, salvaged: false, truncated: false }, st, o, plan), read);
  // 받아 가지 않은 미리 읽기를 놓는다(model.dat를 읽는 동안 붙들지 않게)
  items.plan([]);
  const model: ModelBytes = {
    region: async (item) => ({ ...(await items.region(item)), release: true }),
    data: (item) => items.data(item),
    done: () => undefined,
  };
  const got = 'modelItem' in pkg ? await streamPackageModel(model, pkg, st, o) : pkg;
  // 61차: 모형이 쓰는 재질(면 앞·뒤, 그룹·컴포넌트)의 PBR 그림만 꺼낸다 — 쓰지 않는 재질의 그림을 해석하는 동안 들지 않게(55~60차는 모두 꺼냈다).
  // 장면은 원래 그물이 쓰는 그림만 넣으므로 같다. 한도는 꺼낸 그림만 쓴다(쓰지 않는 재질의 그림이 한도를 먹지 않는다)
  if (images && later.pbr?.want.length && 'model' in got) {
    const used = usedMaterialFolders(got.model);
    try {
      await runZipReadsAsync(pbrImageReads(later.pbr, (f) => used.has(f), images, plan), read);
    } catch {
      // PBR 그림은 없어도 된다(그 재질은 색 무늬·값만 — 항목 읽기 실패는 그림마다 pbrSkipped로 세므로 여기 오지 않는다)
      delete images.pbr;
    }
    items.plan([]);
    if (images.pbr) o.pbrTextures = images.pbr;
  }
  return out(sceneFrom(got, st, o), images, imageError);
}

/**
 * 모형이 쓰는 재질 폴더(61차 — skpFileToScene이 이 재질의 PBR 그림만 꺼낸다): 뿌리와 거기서 인스턴스로 닿는 정의(숨긴 인스턴스도)의 면 앞·뒤 재질과
 * 그룹·컴포넌트 재질(재질 없는 면이 물려받는다). 장면은 뿌리에서 인스턴스를 따라 펼치므로 장면 그물의 재질은 모두 이 안에 든다
 * (넉넉하게 — 장면은 이 가운데 그물이 실제로 쓰는 그림만 넣는다). 배치하지 않은 정의(모형 안 컴포넌트 목록에만 있는 것)의 재질은 들지 않는다
 */
export function usedMaterialFolders(model: SkpModel): Set<string> {
  const ids = new Set<number>();
  const seen = new Set<number>();
  const stack: SkpModel['root'][] = [model.root];
  while (stack.length) {
    const e = stack.pop()!;
    const F = e.faces;
    for (let i = 0; i < F.length; i++) {
      const fr = F.front[i]!;
      const bk = F.back[i]!;
      if (fr === fr) ids.add(fr);
      if (bk === bk) ids.add(bk);
    }
    for (const inst of e.instances) {
      if (inst.material !== undefined) ids.add(inst.material);
      if (seen.has(inst.definition)) continue;
      seen.add(inst.definition);
      const d = model.definitions.get(inst.definition);
      if (d) stack.push(d.entities);
    }
  }
  const folders = new Set<string>();
  for (const id of ids) {
    const f = model.materials.get(id);
    if (f !== undefined) folders.add(f);
  }
  return folders;
}

/** 중간 모형 → 장면(두 판의 해석기가 같은 중간 모형을 내서 여기는 하나다) */
function sceneFrom(read: Package | Scene3d, st: Start, opts: SkpOptions): Scene3d {
  const { name, meta, warnings, progress } = st;
  if (!('model' in read)) return read;
  const { model, materials, styles, damaged, texImages } = read;
  warnings.push(...model.warnings);

  const u = unitsFor(model.lengthUnit);
  if (opts.takeModel) {
    if (damaged || model.damaged) meta.damaged = true;
    opts.takeModel(model, materials, styles);
    return { name, units: u.units, meshes: [], lines: [], warnings, meta };
  }
  // 무늬 재질: model.dat 재질 번호 → 무늬 id·한 장 크기
  const sceneTex = new Map<number, SceneTexture>();
  const texByMat = new Map<number, { folder: string; info: SkpMaterialInfo; img: TexImage }>();
  // 77차: 같은 그림 바이트(그림 꺼내기가 한 번 읽어 함께 준 것 — 다른 재질 폴더의 그림을 가리키는 재질)를 쓰는 색 안 바꾼 재질은 무늬 하나를 함께 쓴다
  // (코어가 같은 그림을 두 번 풀어 올리지 않게). 한 장 크기는 재질마다 따로라 무늬 좌표는 재질마다 만든다. 색을 바꾼 무늬는 재질 색으로 그림을 바꾸므로 따로 둔다.
  // 따로 읽은 그림(2020 이하, 폴더마다 든 같은 그림)은 바이트가 달라 예전처럼 재질마다 무늬다
  const texOfBytes = new Map<Uint8Array, string>();
  for (const [id, folder] of model.materials) {
    const img = texImages.get(folder);
    const info = materials.get(folder);
    if (!img || !info?.texture) continue;
    let tid = `skp-tex-${id}`;
    if (!info.colorize) {
      const same = texOfBytes.get(img.bytes);
      if (same) tid = same;
      else texOfBytes.set(img.bytes, tid);
    }
    sceneTex.set(id, { id: tid, w: info.texture.width, h: info.texture.height });
    texByMat.set(id, { folder, info, img });
  }
  // 56차: 색 무늬 없이 PBR 그림만 있는 재질은 그 그림을 받았으면 무늬 좌표만 만든다(그물에 무늬 id는 달지 않는다 — 코어 0.43.0은 무늬 그림이 없어도
  // PBR 그림이 있으면 무늬 좌표를 올린다). 한 장 크기는 <mat:pbrMR xScale yScale>
  const pbrFolders = new Set((opts.pbrTextures ?? []).map((p) => p.folder));
  // 427차: 그림이 있는데 한 장 크기가 규격 밖(0·음수·글·무한·2^-64 ~ 2^64 밖 — parseMaterialPbr가 tile을 두지 않음)이면 무늬 좌표가 없어 PBR 그림을
  // 모두 뺀다(재질 색으로 칠함 — 1인치로 대신 그리면 SketchUp과 다를 수 있다). 전에는 알림 없이 뺐다 — PBR 그림을 받을 때만 센다
  let badTile = 0;
  for (const [id, folder] of model.materials) {
    const info = materials.get(folder);
    const p = info?.pbr;
    const tile = p?.tile;
    if (tile && !info?.texture && pbrFolders.has(folder)) sceneTex.set(id, { id: `skp-uv-${id}`, w: tile.width, h: tile.height, uvOnly: true });
    else if (opts.pbrTextures && p && !tile && !info?.texture && (p.normal || p.roughness?.file || p.metallic?.file || p.occlusion)) badTile++;
  }
  if (badTile) warnings.push(`그림 한 장 크기가 깨진 PBR 재질 ${badTile.toLocaleString('en-US')}개는 PBR 그림 없이 칠했습니다`);
  const { pbr: scenePbr, sources: pbrSources } = pbrFor(model.materials, materials, sceneTex, opts.pbrTextures);
  // 모형 스타일(렌더링 설정 + 그 스타일의 style.xml): 재질 없는 면은 스타일 앞면 색으로 칠한다(SketchUp 기본 화면처럼)
  let style: ReturnType<typeof styleFor>;
  try {
    style = styleFor(model.rendering, styles, u.scale);
  } catch {
    warnings.push('모형 스타일을 풀지 못했습니다');
  }
  const front = style?.front;
  const back = style?.back;
  const edge = style?.edgeColor;
  // 모서리 색 "재질별·축별"(모형 스타일, 아니면 스타일을 쓰는 장면): 모서리 묶음에 정점 색을 단다
  let edgeColoring: ReturnType<typeof edgeColoringFor>;
  try {
    edgeColoring = edgeColoringFor(model, style, styles, u.scale);
  } catch {
    edgeColoring = undefined;
  }
  const axes = model.axes;
  let parts: ReturnType<typeof buildSceneParts>;
  try {
    progress(0.65, '면 삼각화·인스턴스 펼치는 중');
    const build: Parameters<typeof buildSceneParts>[3] = {
      outline: !!opts.outline,
      extras: !!opts.extras,
      smooth: !!opts.smooth,
      placements: !!opts.placements,
      fine: !!opts.fine,
      annotations: opts.annotations !== false,
      ...(front && front.every(Number.isFinite) ? { defaultFaceColor: [front[0], front[1], front[2], 1] as const } : {}),
      // 앞·뒤 재질이 다른 면은 뒷면 색·무늬를 따로(재질 없는 뒷면은 스타일 뒷면 색)
      ...(back && back.every(Number.isFinite) ? { defaultBackColor: [back[0], back[1], back[2], 1] as const } : {}),
      // 모형 스타일의 모서리 색(SketchUp 기본은 검정, 회색 모서리 스타일도 있다)
      ...(edge && edge.every(Number.isFinite) ? { edgeColor: [edge[0], edge[1], edge[2], 1] as const } : {}),
      ...(edgeColoring ? { edgeColoring, ...(axes ? { axes: [axes.x, axes.y, axes.z] } : {}) } : {}),
      onProgress: (f) => progress(0.65 + 0.3 * f, '면 삼각화·인스턴스 펼치는 중'),
      // 중간 모형은 여기서만 쓴다(장면 정보는 표를 읽지 않는다) — 다 놓은 정의의 표를 펼치는 동안 놓는다
      releaseModel: true,
    };
    if (sceneTex.size) build.textures = sceneTex;
    if (scenePbr.size) build.pbr = scenePbr;
    if (opts.maxUvVertices !== undefined) build.maxUvVertices = opts.maxUvVertices;
    parts = buildSceneParts(model, materials, u.scale, build);
  } catch (e) {
    if (isOutOfMemory(e)) throw e;
    return emptyScene(name, [...warnings, `장면을 만들지 못했습니다: ${e instanceof Error ? e.message : String(e)}`], meta);
  }
  warnings.push(...parts.warnings);
  Object.assign(meta, {
    lengthUnit: u.label,
    definitions: model.definitions.size,
    instances: model.counts.instances,
    faces: model.counts.faces,
    edges: model.counts.edges,
    materials: model.materials.size,
    tags: [...model.layers.values()],
    triangles: parts.stats.triangles,
    segments: parts.stats.segments,
    tagStats: parts.tags,
    materialStats: parts.materials,
  });
  if (parts.outline) meta.outline = parts.outline;
  if (parts.outlineSkipped) meta.outlineSkipped = parts.outlineSkipped;
  if (parts.tree) meta.tree = parts.tree;
  if (parts.extras) meta.extraItems = parts.extras;
  // 면·곡선 고르기(화면의 면 넓이·곡선 길이): 그물마다 면 경계, 모서리 묶음마다 선분의 곡선 번호
  meta.faceRuns = parts.faceRuns;
  if (parts.segmentCurves) meta.segmentCurves = parts.segmentCurves;
  if (parts.edgeColoring) meta.edgeColoring = parts.edgeColoring;
  Object.assign(meta, extrasMeta(model, u.scale, styles, style, parts, warnings));
  // 화면이 알림을 띄울지 가리는 표시: 깨지거나 잘린 곳(damaged), 출력 한도(limited)
  if (damaged || model.damaged) meta.damaged = true;
  if (parts.limited) meta.limited = true;
  const scene: Scene3d = { name, units: u.units, meshes: parts.meshes, lines: parts.lines, warnings, meta };
  if (parts.points.length) scene.points = parts.points;
  if (parts.bounds) scene.bounds = parts.bounds;
  // 76차: 화면 맞춤(전체 보기·표준 뷰·첫 장면 맞춤)은 숨김과 상관없이 보이는 묶음(형상·치수선·지시선 등) 범위의 합으로(코어 0.65.0 fitRange).
  // 장면 범위(bounds — 형상만)는 격자·단면 위치·측정 자릿수에만 쓰인다(주석을 넣으면 격자가 단면 기호 아래 끝으로 내려간다 — 73차).
  // 보조선·보조점 묶음과 단면 기호(543차)는 맞춤에서 뺀다(scene.ts fit: false)
  scene.fitRange = 'visible';
  // 그물이 쓰는 무늬만 장면에 넣는다(55차: 색 무늬 다음에 PBR 그림 — 색 무늬 차례는 예전과 같다)
  if (sceneTex.size) {
    const used = new Set<string>();
    for (const m of scene.meshes) {
      if (m.texture) used.add(m.texture);
      if (m.backTexture) used.add(m.backTexture);
      for (const id of [m.normalTexture, m.roughnessTexture, m.metallicTexture, m.occlusionTexture]) if (id) used.add(id);
    }
    const textures: Texture3d[] = [];
    const infos: SkpTextureInfo[] = [];
    // 77차: 무늬 하나를 함께 쓰는 재질(같은 그림 바이트)은 그 무늬를 한 번만 넣는다(정보는 처음 재질의 것)
    const put = new Set<string>();
    for (const [id, t] of sceneTex) {
      if (t.uvOnly || !used.has(t.id) || put.has(t.id)) continue;
      put.add(t.id);
      const { folder, info, img } = texByMat.get(id)!;
      const head = imageInfo(img.bytes);
      const tex: Texture3d = { id: t.id, data: img.bytes, mime: img.mime };
      if (head?.width && head.height) {
        tex.width = head.width;
        tex.height = head.height;
      }
      textures.push(tex);
      const ti: SkpTextureInfo = { id: t.id, material: info.name, folder, path: img.path, tile: [t.w, t.h], alphaPossible: head?.alpha ?? true };
      if (info.colorize) {
        const c = info.color;
        ti.colorize = { type: info.colorize, color: [Math.round(c[0] * 255), Math.round(c[1] * 255), Math.round(c[2] * 255)] };
        if (info.texture?.average) ti.colorize.average = info.texture.average;
      }
      infos.push(ti);
    }
    for (const [id, s] of pbrSources) {
      if (!used.has(id)) continue;
      const head = imageInfo(s.img.bytes);
      const tex: Texture3d = { id, data: s.img.bytes, mime: s.img.mime };
      if (head?.width && head.height) {
        tex.width = head.width;
        tex.height = head.height;
      }
      textures.push(tex);
      infos.push({ id, material: s.info.name, folder: s.img.folder, path: s.img.path, tile: [s.tile.w, s.tile.h], alphaPossible: false, pbr: [...s.img.roles] });
    }
    if (textures.length) {
      scene.textures = textures;
      meta.textures = infos;
    }
  }
  return scene;
}

/** 해석기 하나가 낸 것: 중간 모형, 재질 이름 → 색, 스타일 이름 → 항목, 꾸러미·압축이 깨졌는지 */
interface Package {
  model: SkpModel;
  materials: Map<string, SkpMaterialInfo>;
  styles: Map<string, Map<number, string>>;
  damaged: boolean;
  /** 무늬를 입힐 재질 폴더 → 그림(2021+ 꾸러미에서 textures를 받았을 때) */
  texImages: Map<string, TexImage>;
}

/** 2021+ 꾸러미를 열어 재질·스타일·무늬 그림까지 읽은 것(model.dat는 아직 꺼내지 않았다) */
interface OpenPackage {
  modelItem: ZipItem;
  /** 끝 목록이 없거나 깨져 앞에서부터 항목을 찾았다 */
  salvaged: boolean;
  materials: Map<string, SkpMaterialInfo>;
  styles: Map<string, Map<number, string>>;
  damaged: boolean;
  texImages: Map<string, TexImage>;
}

/** 2021+ 꾸러미(ZIP): 목록과 material.xml·style.xml·무늬 그림. 꾸러미나 model.dat를 찾지 못하면 경고와 빈 장면 */
function openZipPackage(bytes: Uint8Array, st: Start, opts: Pick<SkpOptions, 'textures'>): OpenPackage | Scene3d {
  let found: FoundZip;
  try {
    st.progress(0.05, '꾸러미(ZIP) 목록 읽는 중');
    found = findSkpZipItems(bytes, st.header.bodyOffset);
  } catch (e) {
    return emptyScene(st.name, [...st.warnings, `SketchUp 파일을 읽지 못했습니다: ${e instanceof Error ? e.message : String(e)}`], st.meta);
  }
  return runZipReads(packageReads(found, st, opts), bytes);
}

type FoundZip = ReturnType<typeof findSkpZipItems>;

/**
 * 꾸러미 목록(found)에서 재질·스타일을 읽는다(openZipPackage의 목록 뒤 — 항목 내용은 내어 받는다: runZipReads·range.ts).
 * plan을 주면 내어 받을 항목 차례(목록 차례의 스타일·재질 XML — 아래 고리와 같은 거르기)를 먼저 알린다(48차 — range.ts가 읽기를 앞질러 보낸다)
 */
function* packageReads(found: FoundZip, st: Start, opts: Pick<SkpOptions, 'textures'>, plan?: (items: readonly ZipItem[]) => void): ZipReads<OpenPackage | Scene3d> {
  const { name, meta, warnings, progress } = st;
  const materials = new Map<string, SkpMaterialInfo>();
  /** 무늬를 입힐 재질 폴더 → 그림 */
  const texImages = new Map<string, TexImage>();
  /** 꾸러미의 styles/<폴더>/style.xml(폴더 이름 = 스타일 이름) */
  const styles = new Map<string, Map<number, string>>();
  let damaged = false;
  try {
    const dir = found.items;
    if (!dir) return emptyScene(name, [found.error ? `SketchUp 꾸러미(ZIP)가 깨졌습니다: ${found.error}` : 'SketchUp 꾸러미(ZIP)를 찾지 못했습니다 — 파일이 잘렸거나(끝까지 받지 못함) 깨졌을 수 있습니다'], meta);
    const modelItem = dir.find((d) => d.name === 'model.dat');
    if (!modelItem)
      return emptyScene(
        name,
        [found.salvaged || found.truncated ? '파일이 잘렸거나 깨져 model.dat를 찾지 못했습니다(파일을 끝까지 받았는지 확인해 주세요)' : '꾸러미에 model.dat가 없습니다'],
        meta,
      );
    if (found.salvaged) {
      damaged = true;
      warnings.push('파일 끝의 꾸러미(ZIP) 목록이 없거나 깨져, 앞에서부터 항목을 찾아 읽었습니다 — 파일이 잘렸을 수 있습니다');
    }
    const text = new TextDecoder('utf-8');
    progress(0.1, '재질 읽는 중');
    // 538차: 스타일 글은 크기와 상관없이 읽는다(재질 XML과 같게 — 537차). 전에는 16 MiB를 넘으면 「스타일 파일이 너무 커서 건너뛰었습니다」와 함께 버려
    // 그 스타일의 style.xml 몫(앞면 색·배경·모서리 등)이 빠졌다. 지키는 것도 없었다: 깨진 크기 칸은 풀기가 압축 바이트로 정한 상한(inflate.ts — × 1032 + 1024)이 막고,
    // 바로 아래 재질 XML은 같은 읽기로 크기를 보지 않는다. 실제 파일 훑기의 style.xml 2,509개는 가장 커도 5,966바이트
    plan?.(dir.filter((it) => STYLE_XML.test(it.name) || MATERIAL_XML.test(it.name)));
    for (const item of dir) {
      const sm = STYLE_XML.exec(item.name);
      if (sm) {
        try {
          styles.set(sm[1]!, parseStyleXml(text.decode(yield item)));
        } catch {
          warnings.push(`스타일 파일을 읽지 못했습니다: ${item.name}`);
        }
        continue;
      }
      const m = MATERIAL_XML.exec(item.name);
      if (!m) continue;
      try {
        const info = parseMaterialXml(text.decode(yield item));
        if (!info) continue;
        // model.dat의 재질 이름은 폴더 이름과 같고(예: '<Black>' → '_Black_'), XML의 name은 원래 이름이다 → 둘 다로 찾는다
        materials.set(m[1]!, info);
        if (!materials.has(info.name)) materials.set(info.name, info);
      } catch {
        warnings.push(`재질 파일을 읽지 못했습니다: ${item.name}`);
      }
    }
    // 무늬: 그림이 있는 무늬 재질만(재질 폴더 = model.dat 재질 이름). 한도를 넘는 재질은 평균색
    const folders: string[] = [];
    for (const item of dir) {
      const m = MATERIAL_XML.exec(item.name);
      if (m) folders.push(m[1]!);
    }
    for (const [k, v] of textureImages(materials, opts, folders)) texImages.set(k, v);
    return { modelItem, salvaged: found.salvaged, materials, styles, damaged, texImages };
  } catch (e) {
    if (isOutOfMemory(e)) throw e;
    return emptyScene(name, [...warnings, `SketchUp 파일을 읽지 못했습니다: ${e instanceof Error ? e.message : String(e)}`], meta);
  }
}

/** model.dat를 통째로 꺼내(미리 푼 것, 아니면 직접 풀기·깨졌으면 앞부분) 모형으로 */
function readPackageModel(bytes: Uint8Array, pkg: OpenPackage, st: Start, opts: Pick<SkpOptions, 'inflated' | 'releaseBytes'>): Package | Scene3d {
  const { name, meta, warnings, progress } = st;
  const { modelItem, materials, styles, texImages } = pkg;
  let damaged = pkg.damaged;
  let model: SkpModel;
  try {
    progress(0.2, 'model.dat 푸는 중');
    const unpacking = (f: number): void => progress(0.2 + 0.19 * f, 'model.dat 푸는 중');
    // 미리 푼 바이트는 꺼내고 Map에서 지운다(쓰지 않는 길이여도) — 이 함수가 끝나면 장면을 만드는 동안 붙드는 곳이 없다
    const pre = opts.inflated?.get('model.dat');
    opts.inflated?.delete('model.dat');
    let dat: Uint8Array;
    if (pkg.salvaged || modelItem.truncated) {
      const part = readZipItemPartial(bytes, modelItem, unpacking);
      dat = part.data;
      if (!part.complete) {
        damaged = true;
        warnings.push('model.dat가 잘렸거나 압축이 깨져 앞부분만 읽었습니다 — 일부 형상이 빠졌을 수 있습니다');
      }
    } else {
      try {
        dat = pre && pre.length === modelItem.size ? pre : readZipItem(bytes, modelItem, unpacking);
      } catch (e) {
        // 압축이 중간에 깨졌으면 앞부분이라도(269차: 메모리가 모자라 못 푼 것은 깨진 것이 아니다 — 앞부분만 읽어 손상으로 알리지 않고 그대로 던진다)
        if (isOutOfMemory(e)) throw e;
        const part = readZipItemPartial(bytes, modelItem);
        if (part.data.length < 6) throw e;
        dat = part.data;
        damaged = true;
        warnings.push(`model.dat를 끝까지 풀지 못해 앞부분만 읽었습니다(${e instanceof Error ? e.message : String(e)})`);
      }
    }
    // 파일 바이트는 여기까지 쓴다(꺼낸 model.dat·재질·스타일은 사본이다)
    if (opts.releaseBytes) releaseFile(bytes);
    progress(0.4, '모형 요소 읽는 중');
    model = readModelDat(dat, (f) => progress(0.4 + 0.24 * f, '모형 요소 읽는 중'), { textured: texImages.keys() });
  } catch (e) {
    if (isOutOfMemory(e)) throw e;
    return emptyScene(name, [...warnings, `SketchUp 파일을 읽지 못했습니다: ${e instanceof Error ? e.message : String(e)}`], meta);
  }
  return { model, materials, styles, damaged, texImages };
}

/**
 * 2021+ model.dat를 읽을 바이트를 주는 곳: 파일 전체 바이트(wholeModelBytes — skpToSceneAsync), 또는 필요한 자리만 파일에서 읽는 곳
 * (src/range.ts — skpFileToScene)
 */
interface ModelBytes {
  /** 항목의 지역 머리부터 내용 끝까지 바이트와 그 안 위치로 고친 항목(파일 전체 바이트면 파일과 항목 그대로), 다 쓰면 떼어 놓을지 */
  region(item: ZipItem): Promise<{ bytes: Uint8Array; item: ZipItem; release: boolean }>;
  /** 압축된 내용(풀면서 읽기). 지역 머리가 깨졌거나 내용이 파일 끝을 넘으면 Error(zipItemData와 같다) */
  data(item: ZipItem): Promise<InflateInput>;
  /** 풀면서 읽기로 압축된 model.dat를 다 읽었다(파일 바이트를 더 쓰지 않는다) */
  done(): void;
}

/** 파일 전체 바이트로 ModelBytes(releaseBytes면 다 쓴 뒤 그 버퍼를 떼어 놓는다) */
function wholeModelBytes(bytes: Uint8Array, releaseBytes: boolean | undefined): ModelBytes {
  return {
    region: async (item) => ({ bytes, item, release: !!releaseBytes }),
    data: async (item) => zipItemData(bytes, item),
    done: () => {
      if (releaseBytes) releaseFile(bytes);
    },
  };
}

/**
 * model.dat를 내장 풀기로 풀면서 읽는다(skpToSceneAsync·skpFileToScene). 압축이 아니거나 작거나 잘렸거나 미리 푼 바이트를 받았거나 내장 풀기가 없으면
 * readPackageModel. 풀기가 실패하면 예전에 미리 풀기가 실패했을 때처럼 직접 풀고, 조각으로 읽을 수 없는 꼴이면 통째로 풀어 읽는다(같은 결과)
 */
async function streamPackageModel(
  src: ModelBytes,
  pkg: OpenPackage,
  st: Start,
  opts: Pick<SkpAsyncOptions, 'inflated' | 'streamMin' | 'onModelRead' | 'inflate'>,
): Promise<Package | Scene3d> {
  const told = (how: SkpModelRead): void => {
    try {
      opts.onModelRead?.(how);
    } catch {
      /* 알림 쪽 오류는 해석을 멈추지 않는다 */
    }
  };
  const item = pkg.modelItem;
  /** 통째로 읽기(readPackageModel) — 항목 바이트를 받아 */
  const whole = async (inflated: Map<string, Uint8Array> | undefined): Promise<Package | Scene3d> => {
    const r = await src.region(item);
    return readPackageModel(r.bytes, { ...pkg, modelItem: r.item }, st, { inflated, releaseBytes: r.release });
  };
  let data: InflateInput | undefined;
  if (
    !pkg.salvaged &&
    !item.truncated &&
    item.method === 8 &&
    item.compressedSize >= (opts.streamMin ?? STREAM_MIN_BYTES) &&
    !opts.inflated?.has('model.dat') &&
    typeof DecompressionStream !== 'undefined'
  )
    try {
      data = await src.data(item);
    } catch {
      /* 지역 머리가 깨졌으면 예전 길 */
    }
  if (!data) {
    told('whole');
    return whole(opts.inflated);
  }
  const { name, meta, warnings, progress } = st;
  progress(0.4, '모형 요소 읽는 중');
  let res: Awaited<ReturnType<typeof streamModelDat>>;
  try {
    res = await streamModelDat(data, item.size, { textured: pkg.texImages.keys() }, (f) => progress(0.4 + 0.24 * f, '모형 요소 읽는 중'), opts.inflate);
  } catch (e) {
    if (isOutOfMemory(e)) throw e;
    return emptyScene(name, [...warnings, `SketchUp 파일을 읽지 못했습니다: ${e instanceof Error ? e.message : String(e)}`], meta);
  }
  told(typeof res === 'string' ? res : res.held ? 'held' : 'stream');
  data = undefined;
  if (typeof res !== 'string') {
    // 파일 바이트(압축된 model.dat)는 다 읽었다
    src.done();
    return { model: res.model, materials: pkg.materials, styles: pkg.styles, damaged: pkg.damaged, texImages: pkg.texImages };
  }
  if (res === 'inflate') return whole(undefined);
  // 조각으로 읽을 수 없는 꼴: 내장 풀기로 통째로 풀어 한 버퍼로
  const r = await src.region(item);
  const pre = await inflateNative(zipItemData(r.bytes, r.item), item.size);
  return readPackageModel(r.bytes, { ...pkg, modelItem: r.item }, st, { inflated: pre ? new Map([['model.dat', pre]]) : undefined, releaseBytes: r.release });
}

/**
 * 무늬를 입힐 재질 폴더 → 그림. 무늬 정보(크기)가 있고 그림을 받은 재질 모두(폴더 차례 — 2021+는 꾸러미 차례, 2020 이하는 재질 차례).
 * 2020 이하의 폴더는 재질 열쇠(readSkpImages가 같은 열쇠로 그림을 꺼낸다).
 * 515차: 수로 자르지 않는다 — 전에는 256개(MAX_SKP_TEXTURES) 뒤 재질은 평균색과 경고뿐이라 그 무늬는 볼 길이가 없었다. 그림 바이트는 그림 꺼내기(images.ts 한도 안)가
 * 이미 들고 재질 목록 견본으로도 넘기는 같은 배열이고, GPU 몫은 코어 무늬 예산(textureSides — 모두를 같은 비로 줄임)이 맡는다(잰 값은 README 515차)
 */
function textureImages(materials: ReadonlyMap<string, SkpMaterialInfo>, opts: Pick<SkpOptions, 'textures'>, folders: Iterable<string> = materials.keys()): Map<string, TexImage> {
  const out = new Map<string, TexImage>();
  if (!opts.textures?.length) return out;
  const byFolder = new Map(opts.textures.map((t) => [t.folder, t] as const));
  for (const folder of folders) {
    const img = byFolder.get(folder);
    if (materials.get(folder)?.texture && img && !out.has(folder)) out.set(folder, img);
  }
  return out;
}

type PbrImage = NonNullable<SkpImages['pbr']>[number];

/**
 * PBR 재질(SkpMaterialInfo.pbr — <mat:pbrMR>에서 켠 칸) → 재질 번호마다 그물 PBR 필드와 쓸 그림(55차, 코어 0.43.0).
 * - 법선·거칠기·금속 그림은 무늬를 입힌 재질(sceneTex — 색 무늬와 같은 무늬 좌표, 56차부터 색 무늬 없이 무늬 좌표만 만드는 uvOnly 재질도)이고
 *   그 그림을 받았을 때만: 그림 id와 배율(배율 1·OpenGL 꼴·뒤집지 않음은 코어 기본이라 뺀다).
 *   SketchUp 그림은 거칠기·금속이 따로라 metallicRoughnessTexture가 아니라 roughnessTexture·metallicTexture(코어는 초록·파랑 채널 — 회색조 그림이면 그대로).
 * - 그림이 없는 거칠기·금속 칸은 값(roughness·metallic — 그 재질 그물 모두). 그림이 있어야 할 칸인데 그림을 받지 못했으면(한도·무늬 없는 재질) 그 칸은 뺀다.
 * - 108차 가림(코어 0.102.0): 그림을 받았을 때만 occlusionTexture, 세기는 1(코어 기본)이 아닐 때만 occlusionStrength. 그림을 받지 못하면 세기도 달지 않는다(가림은 값만으로는 뜻이 없다).
 * 그림 id는 재질 번호와 쓰임(skp-pbr-<번호>-<쓰임들>) — 같은 그림을 여러 쓰임에 쓰면 하나
 */
function pbrFor(
  modelMaterials: ReadonlyMap<number, string>,
  materials: ReadonlyMap<string, SkpMaterialInfo>,
  sceneTex: ReadonlyMap<number, SceneTexture>,
  images: SkpImages['pbr'],
): { pbr: Map<number, ScenePbr>; sources: Map<string, { img: PbrImage; info: SkpMaterialInfo; tile: SceneTexture }> } {
  const pbr = new Map<number, ScenePbr>();
  const sources = new Map<string, { img: PbrImage; info: SkpMaterialInfo; tile: SceneTexture }>();
  const byFolder = new Map<string, Map<SkpPbrRole, PbrImage>>();
  for (const img of images ?? [])
    for (const role of img.roles) {
      let m = byFolder.get(img.folder);
      if (!m) byFolder.set(img.folder, (m = new Map()));
      if (!m.has(role)) m.set(role, img);
    }
  for (const [id, folder] of modelMaterials) {
    const info = materials.get(folder);
    const p = info?.pbr;
    if (!info || !p) continue;
    const tile = sceneTex.get(id);
    const imgs = tile ? byFolder.get(folder) : undefined;
    const mapId = (role: SkpPbrRole): string | undefined => {
      const img = imgs?.get(role);
      if (!img || !tile) return undefined;
      const tid = `skp-pbr-${id}-${img.roles.join('-')}`;
      sources.set(tid, { img, info, tile });
      return tid;
    };
    const maps: NonNullable<ScenePbr['maps']> = {};
    const values: NonNullable<ScenePbr['values']> = {};
    if (p.normal) {
      const t = mapId('normal');
      if (t) {
        maps.normalTexture = t;
        if (p.normal.scale !== 1) maps.normalScale = p.normal.scale;
        if (p.normal.directX) maps.normalFlipY = true;
      }
    }
    if (p.roughness) {
      if (!p.roughness.file) values.roughness = p.roughness.factor;
      else {
        const t = mapId('roughness');
        if (t) {
          maps.roughnessTexture = t;
          if (p.roughness.factor !== 1) maps.roughness = p.roughness.factor;
          if (p.roughness.invert) maps.roughnessInvert = true;
        }
      }
    }
    if (p.metallic) {
      if (!p.metallic.file) values.metallic = p.metallic.factor;
      else {
        const t = mapId('metallic');
        if (t) {
          maps.metallicTexture = t;
          if (p.metallic.factor !== 1) maps.metallic = p.metallic.factor;
        }
      }
    }
    if (p.occlusion) {
      const t = mapId('occlusion');
      if (t) {
        maps.occlusionTexture = t;
        if (p.occlusion.strength !== 1) maps.occlusionStrength = p.occlusion.strength;
      }
    }
    const sp: ScenePbr = {};
    if (Object.keys(maps).length) sp.maps = maps;
    if (Object.keys(values).length) sp.values = values;
    if (sp.maps || sp.values) pbr.set(id, sp);
  }
  return { pbr, sources };
}

/** 파일 칸이 깨진 카메라를 건너뛸 때 해석기(vffroot.ts·mfcview.ts)가 내는 알림 — 417차부터 그릴 수 없어 버린 카메라도 */
const CAMERA_LOST = '깨진 카메라를 건너뛰었습니다';
/** 418차: 남긴 모형·장면 카메라의 위 벡터를 그릴 수 없어 기본 [0,0,1](파랑 축 위)로 그릴 때 */
const UP_LOST = '위 벡터를 쓸 수 없는 카메라를 파랑 축이 위인 보기로 그립니다';

/** 417차: 같은 경고 줄(해석기가 모은 「 (N개)」 꼬리 포함)이 이미 있으면 그 줄에 수를 더하고, 없으면 끝에 새 줄로(꼬리는 model.ts와 같은 꼴) */
function addCounted(warnings: string[], m: string, more: number): void {
  let k = more;
  let at = warnings.length;
  for (let i = 0; i < warnings.length; i++) {
    const w = warnings[i]!;
    const tail = w.startsWith(m) ? /^ \((\d[\d,]*)개\)$/.exec(w.slice(m.length)) : null;
    const had = w === m ? 1 : tail ? Number(tail[1]!.replace(/,/g, '')) : 0;
    if (had > 0) {
      k += had;
      at = i;
      break;
    }
  }
  warnings[at] = k > 1 ? `${m} (${k.toLocaleString('en-US')}개)` : m;
}

/** 뿌리 절·주석·나무 정보 → meta에 더할 칸(src/meta.ts SkpMetaExtras). 없거나 풀지 못한 칸은 빠진다 */
function extrasMeta(
  model: SkpModel,
  scale: number,
  styles: Map<string, Map<number, string>>,
  style: SkpMetaExtras['style'],
  parts: ReturnType<typeof buildSceneParts>,
  warnings: string[],
): SkpMetaExtras {
  const out: SkpMetaExtras = {};
  if (model.units) out.units = model.units;
  // 418차: 위 벡터만 그릴 수 없으면 카메라는 남기고 위를 기본으로 그리되(cameraMeta) 모형·장면을 한 줄로 모아 알린다
  let lostUps = 0;
  const cam = cameraMeta(model.camera, scale, () => lostUps++);
  if (cam) out.camera = cam;
  // 417차: 파일 칸으로는 읽힌 모형·장면 카메라를 그릴 수 없는 값(눈·목표가 좌표 한도 밖, 눈–목표 거리 < 2^-64 — cameraMeta)이라 버리면
  // 말없이 잃었다(장면 탭을 눌러도 보기가 그대로, 모형 카메라는 전체 보기로). 388차가 깨진 카메라와 같다고 본 값이라 같은 알림으로
  let lostCameras = model.camera && !cam ? 1 : 0;
  if (style) out.style = style;
  try {
    if (model.pages?.length) {
      const p = pagesMeta(model, scale, {
        styles,
        nodePids: parts.nodePids,
        sectionPids: parts.sectionPids,
        hiddenAnnotations: parts.pageAnnotations,
        onLostCamera: () => lostCameras++,
        onLostUp: () => lostUps++,
      });
      out.pages = p.pages;
      if (p.activePage !== undefined) out.activePage = p.activePage;
    }
  } catch (e) {
    warnings.push(`장면 목록을 풀지 못했습니다(${e instanceof Error ? e.message : String(e)})`);
  }
  if (lostCameras) addCounted(warnings, CAMERA_LOST, lostCameras);
  if (lostUps) addCounted(warnings, UP_LOST, lostUps);
  if (model.animation?.loop !== undefined) out.animation = { loop: model.animation.loop };
  try {
    const loc = locationMeta(model);
    if (loc) out.location = loc;
    if (model.shadowInfo) out.shadow = shadowMeta(model.shadowInfo);
    const ax = axesMeta(model.axes, scale);
    if (ax) out.axes = ax;
  } catch {
    warnings.push('위치·그림자·그리기 축을 풀지 못했습니다');
  }
  if (parts.revealItems?.length) out.revealItems = parts.revealItems;
  if (parts.revealBacks) out.revealBacks = parts.revealBacks;
  if (model.tagFolders?.length) out.tagFolders = model.tagFolders.map((f) => ({ name: f.name, visible: f.visible !== false, parent: f.parent }));
  if (model.name) out.modelName = model.name;
  if (model.description) out.modelDescription = model.description;
  if (model.classifications?.length) out.classifications = [...model.classifications];
  if (parts.texts) out.texts = parts.texts;
  if (parts.dimensions) out.dimensions = parts.dimensions;
  if (parts.sectionPlanes) out.sectionPlanes = parts.sectionPlanes;
  if (parts.annotationItems) out.annotationItems = parts.annotationItems;
  if (parts.annotationRuns) out.annotationRuns = parts.annotationRuns;
  if (parts.annotationMarks) out.annotationMarks = parts.annotationMarks;
  if (parts.attributes) out.attributes = parts.attributes;
  if (parts.modelAttrs !== undefined) out.modelAttrs = parts.modelAttrs;
  if (parts.treeInfo) out.treeInfo = parts.treeInfo;
  return out;
}
