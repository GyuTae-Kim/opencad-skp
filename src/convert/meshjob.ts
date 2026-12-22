/**
 * SKP STL 변환 쪽(skp-stl-converter/)의 워커 안 일(DOM 없음 — 해석 워커 parse.worker.ts의 'mesh' 요청, Node 시험에서도 부른다):
 * 앱 열기와 같은 해석이 만든 장면 → 파일을 막 열었을 때 보이는 그물(app/tagnodes.ts openingMeshes) → STL(이진)·OBJ 바이트(meshfile.ts).
 *
 * - 단위: SketchUp은 길이를 인치로 적고 해석기는 모형 단위 설정에 따라 장면 단위를 정한다(mm·cm → mm, m → m, 인치·피트·야드 → inch — scene-meta.ts unitsFor).
 *   STL·OBJ 좌표는 늘 mm(× app/units.ts mmPerSceneUnit — 3D 프린팅 슬라이서가 STL을 mm로 읽는다). 모형 단위 설정은 결과(modelUnit)와 OBJ 머리 주석에 적는다.
 * - 축은 바꾸지 않는다(SketchUp처럼 Z가 위 — 슬라이서도 Z가 위).
 * - 원점에서 1 km 넘게 떨어진 모형의 STL은 원점 가까이로 옮겨 담고 옮긴 거리를 알린다(509차 — STL 좌표는 32비트 수). OBJ는 원래 자리 그대로
 * - 들어가지 않는 것: 숨긴 형상·부드러운 모서리·꺼진 태그(폴더)·숨긴 개체(장면이 다시 보이는 것 포함 — 처음 열 때 꺼짐), 모서리·주석 선분(삼각형이 아니다),
 *   그림(SketchUp Image — 519차: SketchUp STL 내보내기(SketchUp/sketchup-stl exporter.rb find_faces)는 면·그룹·컴포넌트만 담고 그림은 건너뛴다. OBJ도 같은 삼각형).
 * - 알림은 앱 열기와 같은 것(worker/notice.ts): 옛 판(unsupported)·그릴 것 없음(empty)은 결과 없이, 일부만 읽은 파일(notice)은 결과와 함께.
 *   525차: 해석기 경고 줄(정의를 찾지 못한 인스턴스·자기 자신을 품는 인스턴스·잘린 꾸러미 목록 등 — 앱 열기 정보 탭 경고 칸과 같은 글)도 결과(warnings)와 함께.
 *   전에는 손상·한도 표시가 없는 경고는 넘기지 않아 컴포넌트가 빠진 STL도 결과 줄이 말없이 「완료」였고, 손상 알림은 까닭 한 줄만 보였다.
 *   알림 글에 이미 든 줄은 뺀다. 그림·무늬 손질 경고(앱 열기만 더한다 — parse.worker.ts open)는 없다: STL·OBJ는 그림·무늬를 담지 않는다(519차).
 * - 558차: GLB(재질·무늬까지)는 glbjob.ts — 이 모듈의 거르기·알림(meshRefusal·meshNotes)을 함께 쓴다.
 * - 머리 글(STL 80바이트 머리·OBJ 첫 줄 주석)은 「OpenCAD SketchUp viewer - 이름 - units mm」(OBJ는 모형 단위도).
 */
import type { Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import { readUtf16String } from '../header';
import { HEAD_BYTES } from '../range';
import { plainText } from '../app/filetext';
import { fmtCount } from '../app/format';
import { readReveal } from '../app/doc';
import { cutMeshes, openingMeshes, openingParts } from '../app/tagnodes';
import { sceneHasGeometry, type MeshFormat, type MeshResult, type MeshScope, type ObjNames } from '../app/protocol';
import { mmPerSceneUnit } from '../app/units';
import { warningParts } from '../app/warntext';
import { damageNotice, emptySceneNotice, unsupportedNotice } from '../worker/notice';
import { farShift, meshesToObj, meshesToStl, triCount } from './meshfile';

/** 원점에서 먼 모형의 STL(meshfile.ts farShift — 말없이 옮기지 않는다) */
export const FAR_TITLE = '원점에서 먼 모형이라 STL을 원점 가까이로 옮겨 담았습니다.';

/** 쓰기(STL·OBJ 만들기)가 차지하는 진행 몫 — 해석이 대부분의 시간 */
export const WRITE_SHARE = 0.05;

/**
 * 읽기 전 거르기: 머리 표지가 「SketchUp Model」이 아니면(다른 형식·빈 파일) 머리 덩이만 해석기에 넘긴다 — 해석기는 그 파일 전체를 읽은 것과 같은 판정
 * (「SketchUp 파일이 아닙니다」·빈 파일 글 — 앱 열기와 같은 알림)을 내고, 큰 다른 파일(동영상 등)을 통째로 읽지 않는다.
 * 표지는 머리 덩이(HEAD_BYTES) 안에 다 든다(짧은 길이 앞붙이 글 — header.ts) — 표지가 맞으면 파일 그대로
 */
export async function skpSource(file: Blob): Promise<Blob> {
  const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
  return readUtf16String(head, 0)?.[0] === 'SketchUp Model' ? file : new Blob([head as BlobPart]);
}

/** 모형 단위 설정(해석기 meta.lengthUnit — mm·cm·m·inch·ft·yd). 모르면 undefined */
export function modelUnitOf(scene: Pick<Scene3d, 'meta'>): string | undefined {
  const u = (scene.meta as { lengthUnit?: unknown } | undefined)?.lengthUnit;
  return typeof u === 'string' && u ? u : undefined;
}

/**
 * 541차: OBJ 그물 이름 「<재질> · <태그>」의 머리가 해석기가 붙인 글(재질 없음 「기본 재질」·이름 못 찾음 「재질 N」 — scene.ts matName)이면 화면 언어 글로.
 * 전에는 영어·일본어 화면에서 받은 OBJ에도 「o 기본_재질_·_Layer0」이 남았다. 파일이 적은 재질·태그 이름은 그대로(뒤쪽 태그 이름은 보지 않는다)
 */
const objName = (name: string, [none, numbered]: ObjNames): string =>
  name.replace(/^(?:기본 재질|재질 (\d+))(?= · )/, (_, n?: string) => (n === undefined ? none : numbered.replace('{0}', () => n)));

/** 547차: 파일을 막 열었을 때 숨어 있어 넣지 않는 삼각형 수(태그·개체·형상 — 장면이 다시 보이는 사본은 같은 개체라 세지 않고, 보이는 그림은 숨긴 것이 아니다) */
export function hiddenTriangles(scene: Scene3d): number {
  const copies = readReveal(scene);
  let n = 0;
  for (const m of scene.meshes) if (!copies.has(m.id)) n += triCount(m);
  for (const m of openingMeshes(scene)) n -= triCount(m);
  return n;
}

/**
 * 559차: 앱 화면에서 고른 범위는 화면에 있는 장면의 항목 차례로 적혀 있다. 같은 파일은 늘 같은 장면으로 해석되지만, 그 사이 파일이 바뀌었으면 다른 형상을 자르게 되므로 멈춘다
 */
export function checkScope(scene: Scene3d, scope: MeshScope | undefined): void {
  if (scope && (scene.meshes.length !== scope.meshes || scene.meshes.reduce((n, m) => n + triCount(m), 0) !== scope.triangles)) throw new Error('파일이 연 뒤에 바뀌었습니다. 파일을 다시 연 다음 저장하세요.');
}

/** 해석기가 숨긴 형상·장면이 다시 보인 숨긴 개체의 그물에 붙인 이름 「갈래 · 재질 · 태그」 → 「재질 · 태그」(다른 그물은 그대로) */
export const plainMeshName = (m: Mesh3d): string => (/^skp-(hidden|reveal)-/.test(m.id) ? (m.name ?? '').replace(/^.*? · /, '') : (m.name ?? ''));

/** 결과 없이 끝나는 장면(옛 판·그릴 것 없음)의 답. 바꿀 수 있으면 null — GLB(glbjob.ts)와 함께 쓴다 */
export function meshRefusal(scene: Scene3d, name: string): MeshResult | null {
  const modelUnit = modelUnitOf(scene);
  const nothing: MeshResult = { ...(modelUnit ? { modelUnit } : {}), data: new ArrayBuffer(0), triangles: 0, meshes: 0 };
  const unsupported = unsupportedNotice(scene, name);
  if (unsupported) return { ...nothing, unsupported };
  if (!sceneHasGeometry(scene)) return { ...nothing, empty: emptySceneNotice(scene, name) };
  return null;
}

/** 결과와 함께 넘길 알림: 일부만 읽은 파일의 알림, 해석기 경고 줄, 숨겨서 넣지 않은 수(GLB도 같다. scope가 있으면 화면이 센 수) */
export function meshNotes(scene: Scene3d, name: string, scope?: MeshScope, notice = damageNotice(scene, name)): Pick<MeshResult, 'notice' | 'warnings' | 'hidden'> {
  // 525차: 해석기 경고 줄(정보 탭과 같은 warningParts 꼴) — 알림 글에 이미 든 줄(손상·한도 까닭)은 빼고
  const told = new Set(notice ? plainText(notice.text).split('\n') : []);
  const warnings = (scene.warnings ?? []).filter((w) => !told.has(w)).map(warningParts);
  // 547차: 숨겨 두어 빠진 것도 수로 알린다(전에는 숨긴 태그의 형상이 빠진 STL도 말없이 「완료」)
  const hidden = scope ? scope.hidden : hiddenTriangles(scene);
  return { ...(notice ? { notice } : {}), ...(warnings.length ? { warnings } : {}), ...(hidden > 0 ? { hidden } : {}) };
}

/**
 * 장면 → STL·OBJ. 옛 판·그릴 것이 없는 장면은 앱 열기와 같은 알림만(빈 바이트), 보이는 삼각형이 없으면 빈 결과(triangles 0 — 화면이 「바꿀 면이 없습니다」).
 * progress(쓰기 단계)는 해석 몫(1 − WRITE_SHARE) 뒤에서 한 번. names: 화면 언어의 OBJ 이름 머리(objName). scope: 앱 화면에서 고른 범위(559차 — 없으면 막 열었을 때 보이는 것)
 */
export function sceneToMeshFile(scene: Scene3d, name: string, format: Exclude<MeshFormat, 'glb'>, progress: (fraction: number, stage: string) => void = () => {}, names?: ObjNames, scope?: MeshScope): MeshResult {
  const refused = meshRefusal(scene, name);
  if (refused) return refused;
  const modelUnit = modelUnitOf(scene);
  const base: Pick<MeshResult, 'modelUnit'> = modelUnit ? { modelUnit } : {};
  checkScope(scene, scope);
  const meshes: Mesh3d[] = cutMeshes(scene, scope?.parts ?? openingParts(scene, false)).filter((m) => triCount(m) > 0);
  let triangles = 0;
  for (const m of meshes) triangles += triCount(m);
  if (!triangles) return { ...base, data: new ArrayBuffer(0), triangles: 0, meshes: 0 };
  let notice = damageNotice(scene, name);
  progress(1 - WRITE_SHARE, format);
  const scale = mmPerSceneUnit(scene.units);
  const head = `OpenCAD SketchUp viewer - ${name} - units mm`;
  let data: ArrayBuffer;
  if (format === 'stl') {
    const shift = farShift(meshes, scale);
    data = meshesToStl(meshes, head, scale, shift);
    if (shift.some((v) => v)) {
      const moved = `STL은 좌표를 32비트 수로 적어 그대로 담으면 모양이 뭉개집니다. 옮긴 거리(mm): X ${fmtCount(0 - shift[0])} · Y ${fmtCount(0 - shift[1])} · Z ${fmtCount(0 - shift[2])}. 원래 자리가 필요하면 OBJ로 변환하세요.`;
      notice = notice ? { title: notice.title, text: [...notice.text, '\n', FAR_TITLE, '\n', moved] } : { title: [FAR_TITLE], text: [moved] };
    }
  } else {
    // OBJ 글 → UTF-8(이름·재질·태그에 한글이 있을 수 있다). 옮길 버퍼가 바이트 길이와 꼭 맞게(남는 몫이 있으면 잘라 복사)
    const named = meshes.map((m) => ({ ...m, name: names ? objName(plainMeshName(m), names) : plainMeshName(m) }));
    const u = new TextEncoder().encode(meshesToObj(named, modelUnit ? `${head} - model units ${modelUnit}` : head, scale));
    data = u.byteLength === u.buffer.byteLength ? (u.buffer as ArrayBuffer) : u.slice().buffer;
  }
  return { ...base, data, triangles, meshes: meshes.length, ...meshNotes(scene, name, scope, notice) };
}
