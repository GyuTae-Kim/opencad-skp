/**
 * SKP STL 변환 쪽(skp-stl-converter/)의 저장 형식·이름·단위 글·실패 안내 — 화면 없이 시험하는 순수 함수(쪽 첫 화면이 받는 가벼운 몫).
 *
 * - 저장 형식: STL(이진 — 기본)·OBJ·GLB(558차 — 재질과 무늬까지). 바이트는 해석 워커 안에서 만든다(meshjob.ts — STL·OBJ 좌표는 늘 mm, 축은 SketchUp 그대로 Z가 위.
 *   glbjob.ts — GLB는 glTF 2.0대로 m, Y가 위).
 *   곡면 품질 고르기는 없다: SketchUp 면은 이미 평면 다각형이라 해석기가 그 다각형을 그대로 삼각형으로 나눈다(나눔 촘촘함을 고를 곡면이 없다).
 * - 저장 이름은 원래 이름에서 확장자를 떼고 .stl·.obj·.glb(앱 그림 저장과 같은 이름 다듬기 — app/exportimage.ts safeFileStem).
 *   ZIP 안에서는 같은 이름(대소문자 무시)을 「이름(2).확장자」로 나눈다.
 * - 실패 안내는 앱 열기와 같은 글(app.ts openBlob — 「"이름" 파일을 열지 못했습니다」 + 까닭, 옛 판·빈 모형 알림은 워커가 만든 그대로).
 *   527차: 넣기 전에 크기로 거르지 않는다(앱 openFile과 같게 — 사용자 정책 2026-11-02, 기기가 못 잡으면 해석 워커의 메모리 글).
 *   글은 파일 글이 섞인 꼴(Mixed — 화면이 mixNodes로 옮긴다)이다.
 */
import type { OpenError } from 'opencad-site-kit/analytics';
import { isChunkLoadError } from '../app/core';
import { safeFileStem } from '../app/exportimage';
import { fileText, mix, type Mixed } from '../app/filetext';
import { baseName, fmtCount } from '../app/format';
import { errorParts } from '../app/i18n';
import type { EmptyNotice, MeshFormat, MeshResult, OutlineFail, OutlineInfo, ParseNotice, PartPrints, PlateGoods, PlateLay, PlateList, PlateLoop, SaveFormat } from '../app/protocol';

export interface MeshTarget {
  format: MeshFormat;
  /** 560차: GLB에 모서리 선도 */
  edges?: boolean;
}

/** 처음 고른 설정: STL(이진) */
export const DEFAULT_TARGET: MeshTarget = { format: 'stl' };

/** 고르기 단추 값 → 설정(모르는 값은 처음 값) */
export function meshTarget(format: string | undefined, edges = false): MeshTarget {
  return { format: format === 'obj' || format === 'glb' ? format : 'stl', ...(edges && format === 'glb' ? { edges } : {}) };
}

/** 결과 칸 제목(사전에 있는 원문) */
export const FORMAT_TITLE: Readonly<Record<MeshFormat, string>> = { stl: 'STL로 변환', obj: 'OBJ로 변환', glb: 'GLB로 변환' };

/** 변환한 파일 하나(차례가 쥐는 결과) */
export interface MeshFile {
  blob: Blob;
  /** 저장 이름(outputName) */
  name: string;
  triangles: number;
  meshes: number;
  /** 559차: GLB에 넣은 모서리 선분 수(모서리 선을 넣은 때만) */
  segments?: number;
  /** 모형 단위 설정(mm·cm·m·inch·ft·yd — 모르면 없음). 좌표는 늘 mm */
  modelUnit?: string;
  /** 일부만 읽은 파일의 알림(앱이 열며 띄우는 경고와 같은 것 — 결과 줄 아래에 둔다) */
  notice?: ParseNotice;
  /** 525차: 해석기 경고 줄(앱 열기 정보 탭 경고 칸과 같은 글 — 알림에 든 줄은 뺀 것, protocol.ts MeshResult.warnings). 결과 줄 아래 알림 뒤에 둔다 */
  warnings?: Mixed[];
  /** 547차: 파일에서 숨겨 두어 넣지 않은 것(hiddenNote). 결과 줄 아래 맨 끝에 둔다 */
  note?: string;
  /** 558차: 원근 무늬가 휘어 보일 수 있다(BENT_NOTE — GLB만). note 앞에 둔다 */
  bent?: string;
  /** 560차: 단면으로 자른 모양에서 막지 못한 자리(openCutNote — 앱의 「3D 파일 저장」만) */
  open?: string;
  /** 562차: 2D 윤곽(DXF)의 셈이나 만들지 못한 까닭(앱의 「3D 파일 저장」만 — 글은 그 창이 짓는다) */
  outline?: OutlineInfo | OutlineFail;
  /** 563차: 판 부품 목록 */
  plates?: PlateList | 'none';
  /** 565차: 판 부품의 줄마다의 윤곽(재단 배치) */
  shapes?: PlateLoop[][];
  /** 594차: 줄마다의 지문(app/partnos.ts) */
  prints?: PartPrints;
  /** 597차: 철물로 셀 묶음을 고르는 데 드는 것(app/goods.ts) */
  goods?: PlateGoods;
  /** 611차: 놓인 판마다의 자세(app/matchjob.ts) */
  lays?: PlateLay[][];
  /** 614차: 치수를 바꾼 가구 */
  sized?: MeshResult['sized'];
  made?: MeshResult['made'];
  /** 616차: 뚫지 못한 구멍들 */
  fitted?: MeshResult['fitted'];
  rowed?: MeshResult['rowed'];
  /** 636차: 앞판의 줄과 틈을 맞춘 것 */
  faced?: MeshResult['faced'];
  insided?: MeshResult['insided'];
  /** 635차: SketchUp으로 되돌려 줄 파일의 셈 */
  back?: MeshResult['back'];
  /** 617차: 보관할 가구의 모양과, 보관한 장들로 지은 답 */
  cab?: MeshResult['cab'];
  run?: MeshResult['run'];
  /** 572차: 앞 판의 부품과 견준 것 */
  versus?: MeshResult['versus'];
}

/** 558차: 원근 무늬(사진 맞춤) — glTF 무늬 좌표는 꼭짓점마다 두 값이라 삼각형 안의 원근을 담지 못한다 */
export const BENT_NOTE = '사진 맞춤처럼 원근이 든 무늬가 있습니다. GLB에서는 그 무늬가 조금 휘어 보일 수 있습니다.';

/** 547차: 숨긴 것이 빠졌다는 결과 줄 글(수는 삼각형 — 줄의 「삼각형 n」과 같은 단위) */
export const hiddenNote = (triangles: number): string => `숨긴 태그·숨긴 개체·숨긴 형상의 삼각형 ${fmtCount(triangles)}개는 넣지 않았습니다.`;

/** 560차: 단면으로 잘랐지만 닫힌 입체가 아니라 자른 자리를 막지 않은 것 */
export const openCutNote = (n: number): string => `닫힌 입체가 아닌 그룹·컴포넌트 ${fmtCount(n)}개는 자른 자리를 막지 않았습니다.`;

/** 단위 이름 → 결과 줄 글(인치는 in — 앱 정보 탭 unitSummary와 같은 꼴) */
const unitName = (u: string): string => (u === 'inch' ? 'in' : u);

/** 결과 줄의 요약: 「삼각형 1,234 · 단위 mm · 모형 단위 cm」(모형 단위를 모르면 그 조각은 없다. GLB는 m — glTF 2.0. 모서리 선을 넣었으면 「모서리 n」도) */
export function meshSummary(r: Pick<MeshFile, 'triangles' | 'modelUnit' | 'segments'> & Partial<Pick<MeshFile, 'name'>>): string {
  const edges = r.segments ? ` · 모서리 ${fmtCount(r.segments)}` : '';
  return `삼각형 ${fmtCount(r.triangles)}${edges} · 단위 ${r.name?.endsWith('.glb') ? 'm' : 'mm'}${r.modelUnit ? ` · 모형 단위 ${unitName(r.modelUnit)}` : ''}`;
}

/** 내려받을 파일의 MIME */
export const MESH_MIME: Readonly<Record<SaveFormat, string>> = { stl: 'model/stl', obj: 'model/obj', glb: 'model/gltf-binary', dxf: 'image/vnd.dxf' };

/** 저장 이름: 원래 이름(경로 뺌)에서 끝 확장자를 떼고 고른 형식의 확장자(앱 그림 저장 exportFileName과 같은 다듬기 — 바꿀 글자는 _, 비면 model) */
export function outputName(name: string, format: SaveFormat): string {
  const tail = `.${format}`;
  return safeFileStem(baseName(name).replace(/\.[^./\\]+$/, ''), tail) + tail;
}

/**
 * ZIP 안 이름: 경로 나눔(/ \)과 제어 글자는 「_」로(폴더가 생기지 않게), 같은 이름(대소문자 무시 — Windows·macOS 기본 파일 시스템,
 * NFC·NFD 무시 — macOS가 넘기는 NFD 「가」와 NFC 「가」는 풀면 같은 이름)은 둘째부터 「이름(2).확장자」. 견줄 열쇠만 맞추고 이름 글자는 받은 그대로
 */
export function zipEntryNames(names: readonly string[]): string[] {
  const taken = new Set<string>();
  const key = (s: string) => s.normalize('NFC').toLowerCase();
  return names.map((name) => {
    const safe = name.replace(/[\\/\u0000-\u001f\u007f]/g, '_') || 'model';
    const dot = safe.lastIndexOf('.');
    const stem = dot > 0 ? safe.slice(0, dot) : safe;
    const ext = dot > 0 ? safe.slice(dot) : '';
    let out = safe;
    for (let i = 2; taken.has(key(out)); i++) out = `${stem}(${i})${ext}`;
    taken.add(key(out));
    return out;
  });
}

/** 「모두 ZIP으로 받기」 파일 이름(SKP-STL.zip·SKP-OBJ.zip·SKP-GLB.zip) */
export function zipFileName(t: MeshTarget): string {
  return `SKP-${t.format.toUpperCase()}.zip`;
}

export interface Failure {
  /** 무엇이 문제인지(앱 열기 알림의 제목과 같은 글 — 파일 이름은 파일 글 자리) */
  title: Mixed;
  /** 까닭·할 일(앱 열기 알림의 글과 같은 글). 없으면 빈 배열 */
  text: Mixed;
  /** 읽기(해석)는 됐다(바꿀 면이 없음) — 방문 통계에는 열기 성공(앱도 그 파일을 연다) */
  opened: boolean;
  /** 방문 통계 열기 오류 갈래(앱 열기 app.ts openBlob과 같은 나눔) */
  kind: OpenError;
}

/** 워커가 결과 없이 알림만 보냈다(옛 판·그릴 것 없음 — 앱은 그 알림을 띄우고 열지 않는다) */
export class MeshRefused extends Error {
  constructor(readonly failure: Failure) {
    super('');
    this.name = 'MeshRefused';
  }
}

/** 변환 조각(첫 파일에서 받는 몫)을 받지 못했다(까닭은 cause) */
export class MakerGone extends Error {
  constructor(cause: unknown) {
    super('', { cause });
    this.name = 'MakerGone';
  }
}

/** 보이는 면이 없을 때(STL·OBJ는 삼각형만 담는다) */
export const NO_FACES = '바꿀 면이 없습니다.';
export const NO_FACES_HINT =
  '이 모형에는 선이나 그림(이미지)만 있거나, 면이 숨긴 형상·숨긴 태그·숨긴 개체에만 있습니다. 파일에는 숨기지 않은 면(삼각형)만 들어갑니다. SKP 뷰어로 열어 확인하세요.';
/** 변환 조각(첫 파일에서 받는 몫)·해석 워커 스크립트를 받지 못했을 때 */
export const LOAD_FAILED_HINT = '변환 기능을 받지 못했습니다. 인터넷 연결을 확인하고 페이지를 새로 고친 뒤 파일을 다시 넣으세요.';

/** 앱 열기 실패 제목(app.ts openBlob — 「"이름" 파일을 열지 못했습니다」) */
const openFailed = (name: string): Mixed => mix`"${fileText(name)}" 파일을 열지 못했습니다`;

/** 워커 알림(옛 판·그릴 것 없음) → 안내(글은 워커가 만든 그대로 — 앱 열기 알림과 같다) */
export function noticeFailure(n: ParseNotice | EmptyNotice, kind: OpenError): Failure {
  return { title: n.title, text: n.text, opened: false, kind };
}

/** 해석은 됐지만 보이는 삼각형이 없다 — 앱은 그 파일을 연다(방문 통계 열기 성공) */
export function noFacesFailure(): Failure {
  return { title: [NO_FACES], text: [NO_FACES_HINT], opened: true, kind: 'empty' };
}

/** 560차: 단면이 범위를 모두 잘라 냈다 */
export function allCutFailure(): Failure {
  const text = '단면으로 자르고 남은 것이 없습니다.';
  return { title: [text], text: [text], opened: true, kind: 'empty' };
}

/** 차례가 던진 것 → 안내(워커 알림·조각 받기 실패·그 밖의 해석 오류). name은 화면이 보이는 파일 이름 */
export function meshFailure(e: unknown, name: string): Failure {
  if (e instanceof MeshRefused) return e.failure;
  // 조각(변환기)이나 해석 워커 스크립트를 받지 못함(새 판 배포 뒤 옛 탭·인터넷 끊김 — client.ts의 「Importing a module script failed」)
  if (e instanceof MakerGone || isChunkLoadError(e)) return { title: openFailed(name), text: [LOAD_FAILED_HINT], opened: false, kind: 'parse_error' };
  // 앱 열기와 같은 조각: 제목 + 까닭(errorParts — 날 영어 글은 lang="en" 조각)
  return { title: openFailed(name), text: errorParts(e), opened: false, kind: 'parse_error' };
}

/** ZIP이 4GB(32비트 크기·위치)나 항목 65,535개를 넘을 때(zip.ts가 던지고 화면 tool.ts가 이 글로 알린다 — ZIP 쓰기는 누를 때 받는 조각이라 글은 여기에) */
export const ZIP_TOO_LARGE = 'ZIP 파일이 4GB를 넘어 만들 수 없습니다. 파일을 하나씩 내려받으세요.';

/** 큰 파일 기준: 넘으면 미리 알린다(크기로 막지 않는다 — 527차부터 한도 없음) */
export const BIG_FILE_BYTES = 100 * 1024 * 1024;
