/**
 * 해석 워커(src/worker/parse.worker.ts)와 화면 사이의 메시지 꼴과 직렬화 도움(순수 함수, DOM 없음).
 *
 * 파일은 Blob·File 그대로 화면 → 워커로 넘기고(바이트를 복사하지 않는다 — 워커가 필요한 자리만 읽는다), 결과 장면의 형식 배열·무늬 ImageBitmap은
 * 워커 → 화면으로 이전한다(복사 없이). 한 메시지 안에서 같은 버퍼를 여러 곳이 가리킬 수 있으므로 이전 목록은 버퍼마다 한 번만 넣는다.
 * 워커는 결과를 보낸 뒤 파일 내용 지문(SHA-256 — 측정 안내를 파일별로 기억하는 열쇠)을 덩이씩 읽으며 구해 따로 보낸다
 * (큰 모형은 화면이 해석 워커를 결과 뒤 곧바로 끝내고 지문 워커 worker/print.worker.ts에 따로 묻는다 — 34차, PrintRequest).
 * 큰 모형은 워커가 법선·무늬 좌표를 작은 정수 배열로 줄여 넘긴다(packed — 28차, worker/pack.ts).
 * 큰 모형을 올린 뒤 그래픽 문맥을 되찾으면 화면이 쥐고 있던 색을 바꾼 무늬의 원래 그림 바이트만 작은 손질 워커(worker/recolor.worker.ts)에 넘겨
 * 다시 손질한 그림을 받는다(recolor — 29차, release.ts. 27·28차는 같은 파일을 해석 워커로 다시 풀었다).
 * SKP STL 변환 쪽(src/convert)은 같은 해석 워커에 삼각형 파일을 묻는다(MeshRequest — 장면 대신 STL·OBJ 바이트만 돌려받는다).
 */
import type { CmpResult } from '../comparetypes';
import type { DxfLoop, Seg } from '../convert/dxf';
import type { IndexRange } from 'opencad-viewer3d';
import type { Scene3d, Texture3d } from 'opencad-viewer3d/types';
import type { SkpImages } from '../images';
import type { SkpTextureInfo } from '../index';
import type { PackStats } from '../worker/pack';
import type { Mixed } from './filetext';
import type { Site } from './fitjob';

export interface ParseRequest {
  id: number;
  type: 'open';
  /** 파일 이름(장면 이름) */
  name: string;
  /** 파일(Blob·File — 복사 없이 넘어가고 워커가 필요한 자리만 읽는다) */
  file: Blob;
  /** 워커가 푸는 무늬 그림(색 바꾸기·알파 재기)의 긴 변 한도(화소, 기본 코어 TEXTURE_LIMIT) — 뷰어의 textureLimit과 같게 */
  textureLimit?: number;
}

/**
 * 62차: 화면이 놓기 조각(release.ts)을 받았다는 알림(파일을 열 때 그 조각을 받으면 그 열기의 워커에 보낸다 — client.ts open의 defer).
 * 해석 워커는 이 알림을 받은 뒤에만 큰 모형의 색 바꾸기를 첫 그림 뒤로 미룬다(미룬 무늬는 그 조각이 손질해 준다). 받지 못했으면 예전처럼 워커가 손질한다
 */
export interface DeferNotice {
  type: 'defer';
}

/**
 * 쥐어 둔 무늬 하나(29차): 큰 모형을 놓아 올릴 때 쥔 원래 그림 파일 바이트(Blob — 그림 꼴은 type)와 그 무늬의 손질 정보(meta.textures — 색 바꾸기·알파).
 * 문맥을 되찾으면 색 바꾼 무늬는 처음 열 때와 같은 손질(worker/textures.ts)로 다시 그림을 만들고, raw(41차 — 코어가 푸는 무늬·워커가 알파만 잰 무늬)는
 * 바이트를 그대로 코어에 다시 준다. 103차: 첫 그림 뒤로 미룬 알파 재기만 무늬는 알파를 재기 전까지 손질 무늬(raw 아님)이고,
 * 손질 결과를 코어가 받아 alpha를 정하면 raw가 된다(release.ts ContextWatch — 코어는 정한 alpha를 문맥 복구 뒤에도 지킨다)
 */
export interface HeldTexture {
  id: string;
  blob: Blob;
  info: SkpTextureInfo;
  raw?: boolean;
}

/**
 * 61차: 해석 워커가 첫 그림 뒤로 미룬 손질 무늬(큰 모형 — worker/textures.ts markDeferredTrim, 61차는 알파 칸이 없는 색 바꾸기만, 103차부터 알파를 재는 무늬까지).
 * pending을 달고 그림 바이트는 data 대신 deferredData에 둔다 — 화면이 놓기 조각(release.ts prepareRelease)에서 쥐고 손질 워커로 손질해 준다. 62차: 워커는 화면이 그 조각을 받았다고
 * 알린 뒤에만 미룬다(DeferNotice — 61차는 받지 못하면 코어가 그 무늬를 기다린 채 그물 색(평균색)으로 남겼다)
 */
export interface DeferredTexture extends Texture3d {
  deferredData?: Uint8Array;
}

/** 쥐어 둔 무늬를 다시 손질해 받기(문맥 복구 — 처음 열 때와 같은 한도로 푼다). Blob은 복사 없이 넘어간다 */
export interface RecolorRequest {
  id: number;
  type: 'recolor';
  textures: HeldTexture[];
  /** 처음 열 때 해석 워커에 준 무늬 한도(ParseRequest.textureLimit) */
  textureLimit?: number;
  /** 61차: 처음 열 때 첫 그림 뒤로 미룬 손질 — 해석 워커처럼 모두를 함께 손질하고 재질 목록 견본 PNG도 만든다 */
  swatches?: boolean;
}

/** 다시 손질한 무늬(손질한 그림과 크기 — 풀지 못한 무늬는 빠진다) */
export interface RecolorResult {
  /** alpha(103차): 알파 칸이 있는 무늬(info.alphaPossible)면 잰 값 — 화면은 코어 setTexture에 함께 준다(그 밖은 없음 — 장면 값 그대로) */
  textures: { id: string; bitmap: ImageBitmap; width: number; height: number; alpha?: boolean }[];
  /**
   * 103차: 알파를 재 보니 손질한 그림이 없는 알파 재기만 무늬(투명 화소를 쓰지 않음·그림을 풀 수 없는 곳) — 해석 워커가 바이트 그대로 두던 무늬라
   * 화면이 쥔 바이트를 그대로 준다(alpha 거짓). 그런 무늬가 없으면 이 칸이 없다
   */
  plain?: string[];
  /** 다시 손질한 시간(ms) */
  ms: number;
  /** 61차: 색 바꾼 무늬의 재질 목록 견본 PNG(재질 폴더 — swatches를 물었을 때만) */
  swatches?: { folder: string; png: Uint8Array }[];
}

export type RecolorResponse = { id: number; type: 'recolored'; result: RecolorResult } | { id: number; type: 'error'; message: string };

/**
 * 파일 내용 지문만 구하기(34차 — 지문 워커 worker/print.worker.ts). 큰 모형은 화면이 결과를 받자마자 해석 워커를 끝내고(그 heap과 해석하며 남긴
 * 쓰레기를 한꺼번에 놓으려고) 지문은 이 요청으로 따로 묻는다. 답은 ParseResponse의 print
 */
export interface PrintRequest {
  id: number;
  type: 'print';
  file: Blob;
}

/** 삼각형 파일 형식(SKP STL 변환 쪽 — src/convert/meshfile.ts meshesToStl·meshesToObj, 558차 glb.ts sceneToGlb) */
export type MeshFormat = 'stl' | 'obj' | 'glb';
/** 562차: 앱의 「3D 파일 저장」은 2D 윤곽(DXF — src/convert/outline.ts)도 저장한다(STL 변환 쪽에는 없다) */
export type SaveFormat = MeshFormat | 'dxf';

/**
 * 삼각형 파일 요청(SKP STL 변환 쪽 — src/convert): 파일을 앱 열기와 같은 길로 해석해 워커 안에서 STL(이진)·OBJ·GLB 바이트로 바꿔 그 바이트만 돌려받는다.
 * 장면·그림은 화면으로 넘기지 않고 지문도 구하지 않는다(워커에 남는 문서가 없다 — 파일마다 한 벌만)
 */
export interface MeshRequest {
  id: number;
  type: 'mesh';
  /** 파일 이름(알림 글·STL 머리·OBJ 주석에 적는다) */
  name: string;
  /** 파일(Blob·File — 복사 없이 넘어가고 워커가 필요한 자리만 읽는다) */
  file: Blob;
  format: SaveFormat;
  /** 541차: OBJ 그물 이름 머리·GLB 재질 이름(해석기가 붙인 「기본 재질」·「재질 N」)를 화면 언어로 — [기본 재질, 재질 {0} 틀]. 워커에는 사전이 없어 화면이 옮겨 보낸다(없으면 한국어 그대로) */
  names?: ObjNames;
  /** 559차: 앱 화면에서 고른 범위(없으면 파일을 막 열었을 때 보이는 것 — STL 변환 쪽) */
  scope?: MeshScope;
  /** 560차: 범위 없이 GLB에 모서리 선도(STL 변환 쪽) */
  edges?: boolean;
}
/** 해석기가 붙인 이름의 화면 언어 글. edges(559차): GLB 모서리 선 재질의 이름, cut(560차): 단면이 막은 면의 이름 */
export type ObjNames = readonly [none: string, numbered: string, edges?: string | undefined, cut?: string | undefined];

/** 넣을 항목(그물 차례, 모서리 묶음은 그물 수 + 차례)과 그 안의 삼각형·선분 구간(null = 전부) */
export type SceneParts = [item: number, shown: IndexRange[] | null][];

/** 559차: 앱 화면에서 고른 저장 범위(app/exportparts.ts). 워커는 같은 파일을 다시 해석해 그 장면의 이 구간만 적는다 */
export interface MeshScope {
  parts: SceneParts;
  /** 카메라를 보는 그물에 실린 모서리(Mesh3d.edges)도 적는다 — GLB에 모서리 선을 넣을 때(다른 모서리는 parts의 묶음) */
  edges?: boolean;
  /** 범위 안에서 지금 보이지 않아 뺀 삼각형 수(MeshResult.hidden) */
  hidden: number;
  /** 화면 장면의 그물 수와 삼각형 수 — 다시 해석한 장면과 다르면 구간을 쓸 수 없다 */
  meshes: number;
  triangles: number;
  /** 560차: 단면으로 자른 모양 그대로 적는다(고른 때만 — convert/cut.ts). 화면에 켜진 단면 차례 */
  cuts?: MeshCut[];
  /** 562차: 2D 윤곽(DXF)으로 — cuts가 있으면 자른 자리의 윤곽, 없으면 평평한 면의 윤곽 */
  outline?: OutlineAsk;
  /** 563차: 판 부품 목록과 부품마다의 윤곽을 한 장에(DXF — convert/plates.ts) */
  plates?: PlateAsk;
}
/** 563차: label은 DXF의 부품 글 한 줄(「{0}개 · 두께 {1}」)을, 564차: loose는 그룹에 넣지 않은 부품의 이름을 화면 언어로 */
export interface PlateAsk {
  label: string;
  loose?: string;
  /** 579차: 각재의 글 한 줄(「{0}개 · 단면 {1}」) */
  bar?: string;
  /** 원처럼 그려진 다각형을 원·호로 */
  guess: boolean;
  /** 572차: 목록 대신 이 앞 판의 부품과 견준다(convert/versus.ts) */
  was?: { name: string; file: Blob; /** 594차: 앞 판의 내용의 지문도 구한다 */ print?: true; /** 597차: 철물 목록에서 고른 것. 앞 판에서도 같은 것을 뺀다 */ picks?: GoodsPicks };
  /** 597차: 견줄 지금 판의 목록에서 철물이라 뺀 부품들(줄 · 몇째를 이어서) */
  out?: number[];
  /** 614차: 이 치수로 고친 가구 하나의 목록을 낸다 */
  size?: SizeAsk;
  /** 615차: 마감을 이렇게 바꾼 목록을 낸다(convert/finish.ts) */
  finish?: FinishAsk;
  /** 616차: 판을 더하고 구멍을 뚫은 목록을 낸다(convert/fit.ts) */
  fit?: FitAsk | { row: RowAsk } | { faces: FacesAsk } | { inside: InsideAsk };
  /** 635차: 차례로 고친(past) 가구를 SketchUp이 여는 파일로 낸다(convert/backjob.ts). finish와 함께 주면 마감을 바꾼 것 */
  back?: BackAsk;
  /** 628차: fit보다 먼저 차례로 할 고침들. 부품의 번호는 저마다 그 앞까지 고친 목록의 것이다 */
  past?: PastAsk[];
  /** 629차: 다음 고침도 이 파일의 것이다: 워커가 읽은 장면과 앞의 고침까지 한 장면을 쥐고 있는다 */
  hold?: true;
  /** 617차: 가구 하나를 보관할 꼴로 낸다(convert/cabs.ts) */
  keep?: KeepAsk;
  /** 617차: 파일 대신 보관한 장들로 지은 장면에서(convert/cabs.ts). size · finish · fit과 함께 주면 지은 다음 그것을 한다 */
  run?: RunAsk;
}
/** 635차: SketchUp으로 되돌려 줄 파일. units: 처음 목록의 가구마다 든 부품과 앞 */
export interface BackAsk {
  /** 달라진 가구만 */
  only?: true;
  /** 이름의 띄어쓰기와 기호를 _로 바꾼다 */
  plain?: true;
  /** 638차: 무늬 그림도 담는다. 압축 파일 속의 .dae의 이름. 담을 그림이 없으면 .dae 그대로다 */
  zip?: string;
  /** 그룹 없이 놓인 형상에 붙일 이름 */
  loose: string;
  when: string;
  units: { no: number; own: number[]; right: [number, number]; front: [number, number] }[];
}
/** 635차: 그 답. 파일은 MeshResult.data이고, 다시 읽어 다르면(wrong) 비었다 */
export interface BackReport {
  /** 그룹과 컴포넌트를 놓은 자리, 그 가운데 컴포넌트, 적은 정의, 둘 넘게 나눠 쓴 정의, 달라져서 「이름#1」로 나뉜 정의 */
  nodes: number;
  components: number;
  defs: number;
  shared: number;
  forked: number;
  /** 적은 면(정의마다 한 번)과 세모로 적은 면, 구멍이 있거나 오목해서 조각으로 나눠 적은 면(놓인 자리마다), 모서리, 재질, 글자를 바꾼 이름, 놓인 자리마다 센 면 */
  polys: number;
  raw: number;
  split: number;
  lines: number;
  paints: number;
  renamed: number;
  faces: number;
  /** 638차: 담은 무늬 그림(있으면 파일은 ZIP이다)과, 원근으로 비튼 무늬라 세모마다 적은 면 */
  images: number;
  warped: number;
  /** 담지 못하는 것의 수. textures: 무늬 그림이 든 재질, back: 뒷면에 다른 재질을 칠한 면, tags: 태그와 그것이 붙은 것, notes: 글과 치수, dynamic · attrs: 동적 컴포넌트와 그 밖의 속성이 든 것, hidden: 숨겼거나 끈 면, pictures: 놓은 그림, boards: 항상 카메라 보기, loose: 그룹을 읽지 못했다 */
  lost: { textures: number; back: number; tags: [number, number]; scenes: number; notes: number; guides: number; sections: number; dynamic: number; attrs: number; hidden: number; pictures: number; locked: number; boards: number; /** 보이는 면 없이 선만 그린 그룹 */ wires: number; loose: boolean };
  /** 달라진 가구마다: 폭 · 깊이 · 높이(mm)와, 왼쪽 끝 · 뒤 · 밑이 옮겨 간 만큼(오른쪽 · 앞 · 위가 +) */
  units: { no: number; was: [number, number, number]; now: [number, number, number]; by: [number, number, number] }[];
  /** 달라진 부품: 크기, 구멍과 홈의 수, 새것, 없어진 것. 크기는 목록의 길이 · 폭 · 두께(mm) */
  parts: { what: 'size' | 'holes' | 'new' | 'gone'; name: string; count: number; was?: number[]; now?: number[]; holes?: [number, number] }[];
  /** 다시 읽어 장면과 다른 자리. 하나라도 있으면 파일을 내지 않는다 */
  wrong: { why: 'name' | 'tree' | 'points' | 'area' | 'volume' | 'paint' | 'unit' | 'print'; name: string }[];
}
/** 617차: 보관할 가구. own · irons · right · front · kits는 SizeAsk와 같다 */
export type KeepAsk = Pick<SizeAsk, 'own' | 'irons' | 'right' | 'front' | 'kits'>;
/** 617차: 보관한 장 하나의 모양: 앞에서 본 자리(x 왼쪽 → 오른쪽, y 앞 → 뒤, z 아래 → 위. 왼쪽 뒤 아래의 귀가 0)의 만 분의 1 mm. 파일의 단위, 태그, 그림, 속성은 담지 않는다 */
export interface CabBody {
  /** 윗노드(−1이면 맨 위)의 차례, 갈래, 이름, 정의의 이름. 윗노드가 먼저다 */
  nodes: [up: number, kind: number, name: string, def: string][];
  /** 노드마다의 가로 · 세로 · 높이(mm)와, 앞에서 본 세 축(9칸) */
  size: Float32Array;
  axes: Float32Array;
  mats: [name: string, color: [number, number, number, number], textured: boolean][];
  /** 그물마다의 앞과 뒤의 재질(mats의 몇째. −1이면 칠하지 않음, 뒤가 앞과 같으면 null) */
  meshes: [front: number, back: number | null][];
  /** 면마다 그물 · 노드 · 삼각형의 수, 그 삼각형들의 점 */
  faces: Int32Array;
  tris: Int32Array;
  /** 모서리의 묶음마다 갈래(0 보통, 1 부드러움, 2 숨김), 선분마다 묶음 · 노드 · 곡선, 두 끝 */
  sets: number[];
  segs: Int32Array;
  ends: Int32Array;
  /** 철물마다의 노드들 */
  irons: number[][];
  /** 철물 구멍의 틀로 찾은 묶음들(앞에서 본 mm) */
  kits: SizeAsk['kits'];
  /** 가장 아래에서 밑판의 밑까지(mm): 바닥까지 온 옆판이나 다리가 있으면 그 높이다 */
  low: number;
}
/** 617차: 보관한 장들로 짓는 줄 */
export interface RunAsk {
  /** 지을 좌표의 단위(문서의 장면과 같다) */
  units: string;
  cabs: CabBody[];
  /** 놓을 장: cabs의 몇째, 왼쪽 벽에서 왼쪽 끝까지와 바닥에서 밑까지, 새 폭 · 깊이 · 높이(그대로면 null), 이름 */
  items: { cab: number; at: [x: number, z: number]; to: SizeAsk['to']; name: string; /** 618차: 옆 벽에 놓음, 좌우를 뒤집음, 문의 경첩이 있는 쪽(뒤집은 다음) */ wall?: 1; flip?: true; hand?: 'left' | 'right' }[];
  /** 벽과 벽, 벽과 기둥 사이마다 왼쪽부터 놓인 것: items의 몇째이거나, 상판과 걸레받이가 지나가는 빈 자리. open: 그 끝에는 필러를 두지 않는다 */
  spans: { from: number; to: number; open: [boolean, boolean]; row: (number | [x: number, wide: number])[]; /** 618차: 옆 벽의 것, 위 줄의 것, 귀에 닿는 것 */ wall?: 1; high?: true; corner?: true; /** 왼쪽과 오른쪽 끝이 벽이다(기둥이나 창이 아니라) */ ends?: [boolean, boolean] }[];
  /** 618차: 벽마다의 틀(없으면 곧은 벽 하나): 장면에서 본 오른쪽과 방 쪽, X와 y가 0인 자리, 잰 벽, 장의 뒤를 벽의 줄에서 띄운 만큼. 자리(at · from · to)는 모두 이 틀의 X다 */
  walls?: { u: [number, number]; n: [number, number]; o: [number, number]; site: Site; push: number }[];
  /** 618차: ㄱ자의 귀. at: 첫 벽의 어느 끝인가(0 왼쪽), ends: 벽마다 귀의 X, 줄마다 귀까지 가는 벽과 거기 놓인 ㄱ자 장의 두 다리의 깊이 */
  corner?: { at: 0 | 1; ends: [number, number]; low: RunCorner | null; high: RunCorner | null; /** 619차: 귀가 직각보다 좁아진 만큼(runwall.ts Wall.tilt) */ tilt?: number };
  /** 필러의 가장 좁고 넓은 폭, 걸레받이가 앞면에서 들어간 거리, 무엇을 넣나 */
  rules: { least: number; most: number; inset: number; sides: boolean; between: boolean; kick: boolean };
  panel: { mat: string; color?: [number, number, number, number]; thick: number };
  /** 상판: 벽을 따라 처음과 끝, 밑면의 높이, 벽에서의 깊이 */
  top: { mat: string; color?: [number, number, number, number]; thick: number; spans: [from: number, to: number, z: number, deep: number][]; /** 618차: 벽을 따라 깎거나 기둥을 따낸 것: 밑면의 높이와 고리(틀의 X · y) */ rings?: { z: number; ring: [number, number][]; wall?: 1 }[] } | null;
  /** 623차: 비스듬한 벽과 장의 뒤 사이를 덮는 눕힌 판들: 밑면의 높이와 고리(틀의 X · y) */
  covers?: { z: number; ring: [number, number][]; wall?: 1 }[];
  /** 더하는 판의 이름(화면 언어): 필러마다의 틀({0} = 옆 장의 이름)과 상판 */
  names: { left: string; right: string; between: string; kick: string; top: string; inleft?: string; inright?: string; cover?: string };
}
export interface RunCorner {
  own: 0 | 1;
  ell: { long: number; side: number } | null;
}
/** 617차: 지을 수 없는 장(items의 몇째)과 까닭, 지었지만 살필 것 */
export interface RunMade {
  stops: { item: number; report: SizeReport }[];
  notes: { item: number; report: SizeReport }[];
  /** 618차: 귀마다: 옆 줄의 첫 장의 문과 서랍이 열리는 데 드는 폭(need)과 지금의 폭(gap). blocked: 귀까지 간 줄의 장이 옆 줄의 장에 by만큼 가려 열리지 않는다 */
  corners?: { high: boolean; item: number; by: number; gap: number; deg: number | null; guess: boolean; blocked?: true; /** 619차: 닫은 채로도 드는 폭이다(옆 줄의 손잡이와 이 장의 몸통) */ shut?: true }[];
}
/** 628차: 앞에 한 고침 하나. 630차: 맨 앞은 크기를 바꾼 것일 수 있다. 634차: 줄의 폭을 나눈 것도 */
export type PastAsk = FitAsk | { size: SizeAsk } | { row: RowAsk } | { inside: InsideAsk } | { faces: FacesAsk };
/** 634차: 벽을 따라 늘어선 것들의 폭을 함께 바꾸기(convert/rowed.ts) */
export interface RowAsk extends Pick<SizeAsk, 'right' | 'front' | 'kits'> {
  /** 줄에 선 것(가구 · 필러 · 가전)과, 선이 맞아 따라오는 다른 줄의 것. by: 폭이 늘 만큼, at: 왼쪽 끝이 옮겨 갈 만큼(mm) */
  members: (Pick<SizeAsk, 'own' | 'irons'> & { by: number; at: number; split: SizeSplit; /** 어느 줄의 것인가: 함께 쓰는 판이 따라갈 줄 */ tier: number; /** 필러처럼 판 하나다: 속의 칸 없이 두 끝만 옮긴다 */ plate?: true; /** 639차: 귀의 장이면 옆 벽을 따라간 팔이 차지한 데(귀가 있는 끝과 거기서 잰 거리). 거기는 늘리지 않는다 */ arm?: { end: 0 | 1; deep: number }; /** 635차: 밑과 위가 옮겨 갈 만큼, 앞이 나올 만큼(뒤는 그대로) */ up?: [number, number]; out?: number })[];
  /** 여러 장에 걸친 판과, 장의 위나 앞에 따로 놓인 것. tier: 어느 줄을 따라가나 */
  shared: { i: number; tier: number; /** 늘리지 않고 함께 옮길 묶음(가전 · 수전 · 개수대의 그릇): 같은 수끼리 하나다 */ set?: number; /** 635차: 밑과 위, 뒤와 앞이 옮겨 갈 만큼 */ up?: [number, number]; out?: [number, number] }[];
  /** 구멍과 따낸 자리 가운데 사람이 고른 것(부품, 그 판의 왼쪽부터 몇째, 그 자리에 두면 1 · 옮기면 0). 셋째가 없으면 634차에 정한 것과 반대로다: 구멍은 제 장을 따라가고, 누운 판의 따낸 자리는 그 자리에 둔다 */
  flip: [i: number, nth: number, stay?: 0 | 1][];
  /** 줄어든 칸을 가로지르는 철물은 새 길이로 자르거나 바꾼다: 막지 않고 말만 한다 */
  cut?: true;
  /** 636차: 귀에서 옆 벽의 줄이 차지한 데: 줄의 그 끝(0 왼쪽, 1 오른쪽)에서 deep까지. 거기 끝이 있는 함께 쓰는 판은 귀의 장이 넓어져도 그 끝을 지킨다 */
  corners?: { end: 0 | 1; deep: number }[];
  /** 636차: 귀에서 만나는 옆 벽의 줄. 이 줄을 고친 장면에서 이어 한다. 부품은 이 줄과 같이 처음 모형의 차례로 적는다 */
  also?: Omit<RowAsk, 'also'>;
}
/** 지을 수 없는 까닭. iron: 늘리거나 줄이지 못하는 철물이나 판이 아닌 것이 줄어든 칸의 옆판 · 칸막이로 by만큼 들어감, stiff: 비스듬하거나 판이 아니라 길이를 바꾸지 못하는 함께 쓰는 것, under: 구멍의 밑으로 세운 판(j)이 by만큼 들어옴, out: 구멍이 판의 끝에 걸침, hit: 구멍끼리 겹치거나 지나침, bite: 좁아진 자리에 놓인 가전이 장의 판(j)에 by만큼 파고듦, post(636차): 판의 귀를 따낸 자리가 벽의 것인지 그 끝의 것인지 알 수 없는데 끝이 by만큼 옮겨 감 */
export interface RowHalt { why: 'iron' | 'stiff' | 'under' | 'out' | 'hit' | 'bite' | 'post'; i: number; j?: number; by: number; /** 635차: 깊이나 높이를 바꾸다 걸린 철물 */ axis?: 1 | 2 }
/** 함께 쓰는 판의 구멍이나 따낸 자리 하나. at: 처음 가운데(그 판의 왼쪽 끝에서), by: 옮긴 만큼, size: 폭과 다른 쪽의 길이. cut: 윤곽에 이어진 따낸 자리, stay: 그 자리에 둔다, on: 밑의 것(members의 몇째, 없으면 −1) */
export interface RowHole { i: number; nth: number; at: number; by: number; size: [number, number]; cut?: true; stay?: true; on: number }
export type RowReport = SizeReport & { halts: RowHalt[]; holes: RowHole[]; /** 636차: 옆 벽의 줄(RowAsk.also)의 답. 크기는 그 줄을 앞에서 본 것이다 */ also?: RowReport };
/** 636차: 앞판의 줄과 틈을 맞추기(convert/fronts.ts) */
export interface FacesAsk extends Pick<SizeAsk, 'right' | 'front' | 'own' | 'irons'> {
  /** 앞판마다 왼쪽 · 오른쪽 · 아래 · 위의 변이 옮겨 갈 만큼(+ 오른쪽 · 위, mm) */
  faces: {
    i: number;
    by: [number, number, number, number];
    /** 경첩마다: 컵의 가운데(모형의 좌표 mm)와 반지름(그린 경첩만 있으면 0), 올라갈 만큼, 그 철물들 */
    hinges: { at: [number, number, number]; r: number; up: number; irons: number[][] }[];
    /** 앞판에 단 손잡이들 */
    grips: number[][];
    /** 서랍이면 통의 부품과 레일, 올라갈 만큼 */
    box?: { own: number[]; rails: number[][]; up: number };
    /** 637차: 울거미로 짠 앞판이면 그 부품마다 네 변이 옮겨 갈 만큼. way: 세로 울거미와 세로 살은 v, 가로는 h, 알판과 유리는 없다 */
    frame?: { i: number; by: [number, number, number, number]; way?: 'v' | 'h' }[];
  }[];
  /** 637차: 보이는 대로만 그린 짠 문에 홈과 장부를 넣는다(convert/doors.ts). way: 지나가는 울거미가 세로면 v. posts: 지나가는 둘, beams: 그 사이에 든 둘, panes: 알판이나 유리. deep: 홈의 깊이, play: 홈의 폭에서 알판의 두께를 뺀 것, room: 알판의 끝에서 홈의 바닥까지(한 변), ten: 장부의 길이(홈보다 짧으면 홈만큼의 혀), shy: 장부의 바깥쪽 어깨 */
  make?: { way: 'v' | 'h'; posts: number[]; beams: number[]; panes: number[]; deep: number; play: number; room: number; ten: number; shy: number }[];
}
/** 지을 수 없는 까닭. out: 구멍이 판의 끝에 걸침, hit: 구멍끼리 겹침, bite: 옮긴 것이 j에 by만큼 걸림, raster: 옮길 구멍이 by만큼 옮길 수 없는 줄 구멍(j)임, both: 두 앞판이 함께 쓰는 구멍이라 따로 옮길 수 없음, 640차 mixed: 경첩의 받침인지 선반의 이음인지 가를 수 없는 구멍이라 옮기지 못함, left: 서랍 통(j)을 받치는데 레일로 알아보지 못해 함께 가지 않음. 637차 lip: 홈의 앞뒤에 남는 살이 by만큼 모자람, plain: 울거미에 이미 홈이나 턱이 있어 새로 파지 못함 */
export interface FaceHalt { why: 'out' | 'hit' | 'bite' | 'raster' | 'both' | 'mixed' | 'left' | 'lip' | 'plain'; i: number; j?: number; by: number }
/** drilled: 몸통에서 옮긴 구멍의 수(부품마다) */
export type FaceReport = SizeReport & { halts: FaceHalt[]; drilled: { i: number; n: number; by: number }[] };
/** 638차: 장 안의 선반 · 서랍 · 칸막이 바꾸기(convert/inside.ts). 부품은 apartsOf의 차례, 길이는 앞에서 본 mm다 */
export interface InsideAsk extends Pick<SizeAsk, 'right' | 'front' | 'own' | 'irons'> {
  /** 문짝마다 그 부품과 함께 도는 것 · 경첩, 경첩을 단 쪽(모르면 null) */
  leaves: { own: number[]; irons: number[]; side: 'left' | 'right' | null; /** 640차: 문의 판만(손잡이를 뺀 것), still: 미는 문이나 걸레받이처럼 도는 문이 아닌 것 */ front?: number[]; still?: true }[];
  /** 서랍마다 통과 앞판, 레일 */
  drawers: number[][];
  /** 선반이 올라갈 만큼과 칸막이가 오른쪽으로 갈 만큼 */
  lifts: { i: number; by: number }[];
  slides: { i: number; by: number }[];
  drops: number[];
  /** 본보기(like)와 같은 선반을 두 판 사이에, 밑면이 가구의 밑에서 z만큼 오게 */
  adds: { like: number; left: number; right: number; z: number; name: string }[];
  /** 639차: 서랍마다(drawers와 같은 차례) 앞판과 통, 레일, 손잡이 */
  trays?: InsideTray[];
  /** 본보기로 쓸 서랍이 든 다른 가구 */
  guests?: (Pick<SizeAsk, 'right' | 'front' | 'own' | 'irons'> & { leaves: number[][]; trays: InsideTray[] })[];
  /** 쌓인 서랍을 이렇게. at: 그 줄에 처음부터 있던 서랍 하나(trays의 차례), drawers: 밑에서 위로. n: 처음의 것이면 그 서랍, 더한 것이면 null, like: 본보기(guests의 몇째 · 이 가구면 −1, 그 가구의 몇째 서랍), z · tall: 앞판의 밑(가구의 밑에서)과 높이. snap: 줄 구멍에 단 레일이면 통만 가까운 구멍에 맞춘다 */
  stacks?: { at: number; drawers: { n: number | null; like: [guest: number, n: number]; z: number; tall: number; /** 640차: 통의 새 높이(없으면 본보기의 것) */ box?: number }[]; snap?: true; /** 640차: 높이를 바꾼 통의 위쪽 구멍은 위 끝을 따라간다 */ top?: true; /** 640차: 문을 떼고 그 자리에 쌓는 것이면 그 자리(InsideReport.doors의 차례). 그때 at은 −1이다 */ door?: number }[];
}
/** front: 덧댄 앞판(없으면 통의 앞이 앞판이다), box: 통의 부품, odd: 울거미로 짠 앞판이라 높이를 바꾸지 못한다 */
export interface InsideTray { front: number[]; box: number[]; rails: number[][]; grips: number[][]; odd?: 'frame' }
/**
 * 옮기지 못하거나 지을 수 없는 까닭. i의 것이 j 때문에, by: 몇 mm인가.
 * post: j가 그 위에 서거나 밑에 매달림, drawer: 서랍이나 레일이 곁에 있음, hinge: 문을 단 판임, iron: 다른 판에도 닿은 철물, tilt: 비스듬하거나 판이 아니라 늘리지 못함, raster: 줄 구멍에서 벗어남, both: 두 선반이 함께 쓰는 구멍이라 따로 못 감,
 * 639차(서랍) tray: 통이 위아래의 앞판이나 가로대(j)에 by만큼 걸려 나오지 못함, wall: 양옆에 레일을 달 판이 없음, frame: 짠 앞판, beam: 서랍 사이의 가로대가 있는 데와 없는 데가 섞임, plain: 본보기에 레일의 구멍이 없거나 앞판의 꼴이 다름, lid: 통의 바로 앞에 붙은 판(j)이 이 서랍의 앞판인지 문인지 알 수 없음, over: 가로대의 끝이나 레일(i)이 옆판(j)에 난 다른 구멍을 덮음, grip: 앞판의 높이가 달라져 손잡이 나사의 자리를 통의 앞널이 by만큼 막음,
 * 640차 part: 문이 칸의 폭을 by만큼 덜 덮음(나란한 문과 높이가 달라 따로 읽힘), web: 판의 맞은편 면에서 판 구멍과 바닥이 맞닿음(남는 살 by), back: 칸이 얕아 통의 뒤가 그 판(j)에 by만큼 걸림,
 * 640차(통의 높이) comb: 위 끝까지 이어진 이음(도브테일 · 핑거)이나 따기가 있어 나눠 맞출 데가 없음, low: 통을 낮추면 그것이 by만큼 걸림(밑판의 홈 · 레일 · 통 속의 칸막이),
 * out: 구멍이 판 밖으로 나감, hit: 구멍끼리 겹침, bite: 걸림, cover: 선반의 끝이 다른 구멍을 덮음, face: 구멍을 낼 평평한 자리가 없음, deep: 판이 얇아 구멍이 뚫고 나감, open: 메울 수 없는 홈, room: 칸이 없어짐
 */
export interface InsideHalt { why: 'back' | 'part' | 'web' | 'comb' | 'low' | 'tray' | 'grip' | 'wall' | 'frame' | 'beam' | 'plain' | 'over' | 'lid' | 'post' | 'drawer' | 'hinge' | 'iron' | 'tilt' | 'raster' | 'both' | 'out' | 'hit' | 'bite' | 'cover' | 'face' | 'deep' | 'open' | 'room'; i: number; j?: number; by: number }
/** 장 안을 읽은 것. 높이는 가구의 밑에서, 가로는 가구의 왼쪽 끝에서 잰다 */
export interface InsideShelf {
  i: number;
  cell: number;
  /** 밑면의 높이와 두께, 길이, 두 끝과 판 사이의 여유 */
  z: number;
  thick: number;
  long: number;
  gaps: [number, number];
  /** row: 줄 구멍의 다보에 얹음, pin: 따로 낸 다보 구멍에 얹음, slot: 홈에 끼움, bore: 구멍을 맞춰 박음, none: 이음을 그리지 않음 */
  joint: 'row' | 'pin' | 'slot' | 'bore' | 'none';
  /** 줄 구멍에 얹었으면 밑면이 올 수 있는 높이들과, 구멍의 가운데에서 밑면까지 */
  rows?: number[];
  perch?: number;
  /** 옮기지 못하는 까닭 */
  held?: InsideHalt;
}
export interface InsidePost {
  i: number;
  /** 왼쪽 면의 자리와 두께, 옮길 수 있는 데까지(왼쪽 면의 자리) */
  x: number;
  thick: number;
  room: [number, number];
  held?: InsideHalt;
}
export interface InsideCell {
  left: number;
  right: number;
  floor: number;
  ceil: number;
  /** 빈 네모: 왼쪽 · 오른쪽 · 밑 · 위 */
  at: [number, number, number, number];
  shelves: number[];
  /** 두 판에 함께 난 줄 구멍의 높이들 */
  rows: number[];
  /** 그 칸에 든 서랍의 수 */
  drawers: number;
}
/** 639차: 서랍 하나. z · tall: 앞판의 밑과 높이(앞판이 따로 없으면 통의 것), box: 통의 밑과 위, size: 통의 폭 · 깊이 · 높이, gaps: 통과 양옆의 판 사이, joint: 레일의 구멍이 줄 구멍(간격은 step) · 따로 낸 구멍 · 없음, holes · rails · grips: 구멍과 그린 레일, 손잡이의 수 */
export interface InsideDrawer { n: number; i: number; z: number; tall: number; box: [number, number]; size: [number, number, number]; gaps: [number, number]; joint: 'row' | 'bore' | 'none'; step?: number; holes: number; rails: number; grips: number; nose?: true }
/** 같은 두 판 사이에 쌓인 서랍(밑에서 위로). at: 앞판이 차지한 네모, gap: 앞판 사이의 틈(모르면 null), mixed: 틈이 저마다 다르면 가장 좁은 것과 넓은 것, beams: 사이마다의 가로대의 수, bars: 그 부품들 */
export interface InsideStack { left: number; right: number; drawers: number[]; at: [number, number, number, number]; gap: number | null; mixed?: [number, number]; beams: number; bars: number[]; held?: InsideHalt }
/** 640차: 문이 덮은 자리 하나. i: 문짝마다의 첫 부품, at: 문이 덮은 네모, gap: 양문 사이의 틈, plates: 메울 구멍의 수, shared · rowed · odd: 두는 구멍(다른 문과 함께 씀 · 줄 구멍 · 무엇의 것인지 모름), bare: 경첩과 컵을 그리지 않음, irons: 떼는 철물 */
export interface InsideDoorway { i: number[]; left: number; right: number; at: [number, number, number, number]; gap: number | null; plates: number; shared: number; rowed: number; odd: number; bare: boolean; irons: number; held?: InsideHalt }
/** 640차: 메울 구멍 하나(이미 깎은 판에). axis: 판의 두께가 그 쪽, at: 판의 면에서 본 자리 둘(앞이나 왼쪽 끝에서, 밑이나 앞 끝에서), d · deep: 지름과 깊이, size: 둥글지 않은 것의 두 길이 */
export interface InsidePlug { i: number; axis: 0 | 1 | 2; at: [number, number]; d: number; deep: number; through: boolean; size?: [number, number] }
/** read: 처음 모형의 칸들. moved · added · dropped: 한 일(부품의 수), drilled: 판마다 옮기거나 더하거나 메운 구멍, overs: 문의 변(j)이 그 앞에 있는 칸막이(i), fresh: 구성 나무의 끝에 더한 부품마다의 본보기 */
export type InsideReport = SizeReport & { halts: InsideHalt[]; shelves: InsideShelf[]; posts: InsidePost[]; cells: InsideCell[]; size0: [number, number, number]; drilled: { i: number; moved: number; made: number; shut: number }[]; longer: { i: number; was: number; now: number }[]; overs: { i: number; j: number; by: number }[]; fresh: number[]; /** 639차 */ drawers: InsideDrawer[]; stacks: InsideStack[]; /** 통만 줄 구멍에 맞춘 것: 앞판에서 옮겨 간 만큼 */ slips: { i: number; by: number }[]; /** 뺀 부품 */ went: number[]; /** 640차: 통의 높이를 바꾼 서랍(i: 앞판)과, 위 끝에서 가장 가까운 구멍까지 */ talls: { i: number; was: number; now: number; near: number | null }[]; doors: InsideDoorway[]; plugs: InsidePlug[]; /** 무엇의 것인지 몰라 둔 구멍 */ left: InsidePlug[]; /** 새 앞판의 앞면이 떼어 낸 문의 앞면보다 나온 만큼 */ proud: { i: number; by: number }[]; /** 레일의 구멍이 그려져 있지 않은 본보기(앞판) */ bare: number[] };
/** 616차: 현장의 벽에 맞추기. 자리는 모두 장면의 좌표에 mm를 곱한 것이다 */
export interface FitAsk {
  /** 더할 판: 앞면의 고리와 앞이 보는 쪽, 두께(mm). mat: 재질의 이름(빈 글이면 칠하지 않음), color: 파일에 없는 재질의 색 */
  adds: { name: string; mat: string; color?: [number, number, number, number]; ring: [number, number, number][]; n: [number, number, number]; thick: number; /** 617차: 뒷면의 고리(변을 눕혀 켠 것. 앞면과 같은 차례)와, 눕힌 변의 가운데와 각(도) */ back?: [number, number, number][]; bevel?: { at: [number, number, number]; deg: number } }[];
  /** 뚫을 구멍: 부품(apartsOf의 차례)과 뚫는 쪽, 고리. round: 원을 나눈 것이다. 625차 arcs: 고리의 토막(그 점에서 다음 점까지)마다 든 호의 번호(1부터, 곧은 변이면 0) */
  cuts: { i: number; n: [number, number, number]; ring: [number, number, number][]; round?: true; arcs?: number[]; /** 632차: 뚫지 않고 이만큼(mm)만 판 홈. n은 홈을 파는 면이 보는 쪽이고, ring은 네모 [처음 끝, 맞은 끝, 맞은 끝의 다른 옆, 처음 끝의 다른 옆]이다. open: 처음 끝과 맞은 끝이 판의 끝까지 열렸나 */ deep?: number; open?: [boolean, boolean] }[];
  /** 617차: 벽까지 넓히고 깎을 상판. u · n: 벽을 보고 오른쪽과 벽에서 방 쪽, box: 그 두 쪽으로 처음 차지한 자리(장면의 좌표 × mm), back: 오른쪽의 자리마다 벽 쪽으로 더 갈 만큼, left · right: 뒤와 앞에서 그 옆으로 더 갈 만큼 */
  trims?: { i: number; u: [number, number, number]; n: [number, number, number]; box: [u0: number, u1: number, v0: number, v1: number]; back: [at: number, by: number][]; left: [number, number] | null; right: [number, number] | null; /** 625차: 옆 벽이 배부르면 그 옆으로 더 갈 만큼을 자리마다(뒤에서 앞으로) */ bends?: { left?: [at: number, by: number][]; right?: [at: number, by: number][] }; /** 629차: 두 벽 넘게 보는 상판이면 벽마다의 변. 있으면 위의 것 대신 이것을 쓴다 */ sides?: TrimSide[] }[];
  /** 618차: 기둥만큼 따낼 누운 판들: 위에서 본 네모 */
  notches?: { i: number; ring: [number, number, number][]; /** 633차: 누운 판이 아니면 판의 두께의 쪽(ring은 그쪽에서 본 네모) */ n?: [number, number, number] }[];
  /** 627차: 이음에서 나눌 누운 판들: 이음의 줄(앞과 뒤의 두 끝)과, 토막마다의 이름과 위에서 본 윤곽. 처음의 판은 없어지고 토막이 새 부품이 된다 */
  splits?: { i: number; chords: [[number, number, number], [number, number, number]][]; pieces: { name: string; ring: [number, number, number][] }[] }[];
}
/** 629차: 상판의 한 변이 보는 벽. u: 변을 따라가는 쪽, n: 벽 쪽(둘 다 위에서 본 길이 1), at: 처음 변의 자리(n 쪽), lo · hi: 처음 변의 두 끝(u 쪽) — 모두 장면의 좌표 × mm. gaps: u의 자리마다 벽까지 더 갈 만큼(벽이 꺾이는 데마다, 처음과 끝은 넉넉히). ends: 그 끝에서 이어지는 변이 벽과 직각이 아니면 그 변의 쪽(그 변을 따라 옮긴다) */
export interface TrimSide {
  u: [number, number, number];
  n: [number, number, number];
  at: number;
  lo: number;
  hi: number;
  gaps: [at: number, by: number][];
  ends: [[number, number, number] | null, [number, number, number] | null];
}
/** 뚫지 못한 구멍(cuts의 몇째). miss: 그 자리에 판이 없음, edge: 판의 끝에 걸침, hit: 다른 구멍이나 홈에 걸침 */
export interface FitStop {
  cut: number;
  why: 'miss' | 'edge' | 'hit';
}
/** 615차: 마감 바꾸기. own: 그 부품들(apartsOf의 차례 — 찾은 목록 그대로의 것)의 from 재질을 to로. 빈 이름은 재질을 칠하지 않은 면이다. paints: 파일에 없는 재질의 색 */
export interface FinishAsk {
  swaps: { own: number[]; from: string; to: string }[];
  paints: [name: string, color: [number, number, number, number]][];
}
/** 614차: 치수를 바꾼 가구(convert/resize.ts). 쪽: 0 폭(왼쪽 → 오른쪽), 1 깊이(앞 → 뒤), 2 높이(아래 → 위) */
export type SizeAxis = 0 | 1 | 2;
/** 처음 끝(왼쪽 · 앞 · 아래)에서의 거리를, 맞은 끝에서의 거리를, 가운데를 지킨다. fill: 늘어선 줄의 간격을 지키며 늘어난 만큼 더하거나 뺀다 */
export type SizeRule = 'lo' | 'hi' | 'mid' | 'fill';
/** 늘어날 것을 사이마다 나누는 법 */
export type SizeSplit = { how: 'even' | 'ratio' } | { how: 'one'; k: number } | { how: 'own'; grow: number[] };
export interface SizeAsk {
  /** 가구에 든 부품과 철물 하나하나의 조각들: apartsOf의 차례(찾은 목록 그대로의 것) */
  own: number[];
  irons: number[][];
  /** 앞에서 본 오른쪽과, 앞이 보는 쪽(모형의 좌표) */
  right: [number, number];
  front: [number, number];
  /** 새 폭 · 깊이 · 높이(mm). 그대로면 null */
  to: [number | null, number | null, number | null];
  split: [SizeSplit, SizeSplit, SizeSplit];
  /** 「쪽 줄」 → 늘리지 않고 어디에 붙여 둘지 */
  parts: Record<string, SizeRule>;
  /** SizeGroup.key → 고른 것 */
  groups: Record<string, SizeRule>;
  /** 철물 구멍의 틀로 찾은 묶음들(613차): 구멍의 자리(모형의 좌표 mm, 셋씩). run: 늘어선 줄 */
  kits: { at: number[]; run?: true }[];
  /** 615차: 가까운 다보 구멍에 맞출 선반들(apartsOf의 차례) */
  snap?: number[];
  /** 619차: 두께를 바꿀 판들. 치수보다 먼저 바꾼다 */
  thick?: Thick[];
  /** 631차: 파일의 나머지도 그대로 둔 온 장면으로 */
  rest?: true;
}
/** 619차: 판들(apartsOf의 차례)과 새 두께(mm). keep: 그대로 둘 면(앞에서 본 왼쪽 · 앞 · 아래가 lo). 없으면 앱이 정한다 */
export interface Thick {
  own: number[];
  to: number;
  keep?: 'lo' | 'mid' | 'hi';
}
/** 함께 움직이는 구멍과 홈의 묶음. i: 자리를 잰 부품(apartsOf의 차례), more: 함께 움직이는 다른 부품들 */
export interface SizeGroup {
  key: string;
  axis: SizeAxis;
  i: number;
  more?: number[];
  n: number;
  /** 부품의 두 끝에서의 거리 */
  at: [number, number];
  rule: SizeRule | 'tie';
  by: number;
  /** 판의 윤곽에 이어진 것(따낸 자리 · 열린 홈) */
  main: boolean;
  irons: number;
  run?: { pitch: number; n: number; now?: number };
  /** 앞에서 본 좌표의 네모(작은 쪽 셋, 큰 쪽 셋) */
  box: number[];
}
/** 짓지 못한 까닭. room 늘릴 자리가 없음 · span 사이가 없어짐 · part 부품이 없어짐 · out 구멍이나 홈이 판 밖으로 · hit 서로 겹침 · iron 철물이 판보다 넓음 · skew 비스듬히 놓인 판이 늘릴 자리에 걸침 · dense 휘거나 촘촘한 윤곽이라 늘릴 데를 모름 · curve 원이나 호가 갈림 · bend 면이 평평하지 않게 됨 · lost 지은 뒤 부품으로 읽지 못함 · tilt 비스듬한 판의 두께 · miter 두께가 달라지면 각이 달라지는 면(619차) */
export interface SizeStop {
  why: 'room' | 'span' | 'part' | 'out' | 'hit' | 'iron' | 'skew' | 'dense' | 'curve' | 'bend' | 'lost' | 'tilt' | 'miter';
  axis: SizeAxis;
  i?: number;
  own?: number[];
  k?: number;
  by?: number;
}
/** 다시 지은 장면에서 화면으로 보내는 몫 */
export type MadeScene = Pick<Scene3d, 'meshes' | 'lines'> & { meta: Record<string, unknown> };
/** 셈의 답과, 지었으면 고친 부품만 든 그물과 모서리(문서의 장면과 차례가 같다) */
export type SizeMade = SizeReport & { scene?: MadeScene };
export interface SizeReport {
  size: [number, number, number];
  now: [number, number, number];
  axes: { axis: SizeAxis; from: number; to: number; /** 늘 수 있는 사이: 처음 끝에서의 자리와 늘어난 만큼 */ spans: { lo: number; hi: number; grow: number }[] }[];
  /** 부품마다 두 끝이 옮겨 간 거리. can: 늘릴지 고를 수 있다 */
  parts: { i: number; /** 찾은 목록의 줄 */ row: number; axis: SizeAxis; by: [number, number]; can?: true }[];
  groups: SizeGroup[];
  /** 칸을 가로지르는데 늘리지 않은 철물과 모자란(줄었으면 남는) 길이 */
  short: { own: number[]; axis: SizeAxis; by: number }[];
  /** 늘릴 자리에 걸쳤지만 판이 아니라 늘리지 않은 것 */
  off: { i: number; axis: SizeAxis }[];
  /** 넓게 따낸 자리인데 판과 함께 넓어진 것과 그만큼 */
  opened: { i: number; axis: SizeAxis; by: number }[];
  /** 다보에 얹은 선반이 새 자리에서 가까운 구멍과 어긋나는 만큼. 615차 at: 그 구멍에 맞춘(done이면 맞췄다) 선반의 밑이 가구의 아래 끝에서 얼마나 높은가. 앞뒤나 양옆의 줄이 저마다 달라 맞출 수 없으면 없다 */
  perched: { i: number; by: number; at?: number; done?: true }[];
  /** 한 줄에 놓인 같은 구멍들인데 간격이 달라진 것: 레일처럼 함께 뚫는 것이면 틀로 기억하거나 고른다 */
  parted: { i: number; axis: SizeAxis; n: number }[];
  stops: SizeStop[];
  /** 처음에는 맞던 자리가 지은 뒤 달라진 것(부품 둘씩). holes 구멍이 어긋나거나 짝이 없어짐 · apart 떨어짐 · bite 파고듦 */
  worse: { a: number; b: number; why: 'holes' | 'apart' | 'bite' }[];
  /** 615차: 긴 쪽이 바뀐 판. 처음의 결을 지켜 앉힌다(PlateRow.cross) */
  flips: number[];
  /** 619차: 두께를 바꾼 판마다의 앞뒤와 그대로 둔 면, 덮는 폭이 달라진 문(by: 옆판, more: 늘어난 만큼) */
  thick?: { i: number; axis: SizeAxis; from: number; to: number; keep: 'lo' | 'mid' | 'hi' }[];
  lids?: { i: number; by: number; more: number }[];
  /** 부품마다 앞에서 본 크기의 앞뒤 */
  boxes?: { i: number; was: [number, number, number]; now: [number, number, number] }[];
  /** 631차: 둘레의 나머지 부품(apartsOf의 차례)마다 이 가구와의 사이. was · by: 처음과 지금, 그것을 아래쪽(왼쪽 · 앞 · 아래)과 위쪽(오른쪽 · 뒤 · 위)으로 얼마나 옮기면 꼭 닿나(mm. 떨어져 있으면 −, 마주 보는 데가 없으면 −Infinity). at: 처음에 상자가 통째로 어느 쪽 밖에 있었나, bite: 새로 겹쳤다 */
  near?: { i: number; axis: SizeAxis; was: [number, number]; by: [number, number]; at: 0 | 1 | null; bite?: true }[];
  /** 634차: 이 가구를 두른 상자의 처음과 지금, 나머지 부품마다의 상자(부품마다 여섯: 왼쪽 · 앞 · 아래, 오른쪽 · 뒤 · 위. 이 가구의 것은 NaN). 둘레에 없는 것까지 보아야 이웃 가구가 어느 쪽에 있었는지 안다 */
  rest?: { was: number[]; now: number[]; boxes: Float32Array };
  /** 새 모양의 모서리(장면의 좌표, 두 점씩) */
  lines: Float32Array;
}
/** 563차: 판이 아닌 까닭: 휜 면, 비스듬한 면(두께가 고르지 않음), 막대·덩어리, 속이 비었거나 꺾인 모양, 닫힌 입체가 아님, 속이 막힌 빈 데의 벽(568차 — 부품이 아니라 바깥 덩이의 일부), 철물이라 뺀 것(597차 — app/aside.ts) */
export type PlateWhy = 'curved' | 'sloped' | 'block' | 'hollow' | 'open' | 'void' | 'goods';
/** 564차: 나무 노드의 일부인 부품(한 그룹 안의 떨어진 덩이, 그룹에 넣지 않은 것은 노드 -1). tris: 그물 차례·첫 삼각형·삼각형 수를 이어 적은 것 */
export interface PlateBit {
  node: number;
  tris: Uint32Array;
}
/** 564차: 판 부품의 옆면 구멍 하나(mm). 어느 변인지는 긴 쪽을 가로로, 앞면이 보이게 놓은 윤곽(DXF)에서 본 쪽이다 */
export interface PlateBore {
  /** 왼쪽·오른쪽·위쪽·아래쪽·비스듬한 변 */
  side: 0 | 1 | 2 | 3 | 4;
  /** 그 변의 길이 */
  edge: number;
  /** 변의 끝에서 가운데까지(왼쪽·오른쪽 변은 아래 끝, 그 밖은 왼쪽 끝) */
  at: number;
  /** 앞면에서 가운데까지 */
  z: number;
  /** 지름과 깊이 */
  d: number;
  depth: number;
  /** 맞은편 옆면까지 뚫렸다 */
  through?: true;
  /** 570차: 다른 옆면 홈·구멍과 이어졌다(머리 자리와 몸통, 홈 바닥에 뚫은 구멍 등). 깊이는 저마다 옆면에서 잰 것이다 */
  joined?: true;
  /** 573차: 끝이 뾰족하면 그 끝까지의 깊이(depth는 곧은 데까지 — 드릴의 어깨)와 원뿔의 각(도, 정수) */
  tip?: { depth: number; angle: number };
  /** 573차: 입구가 원뿔로 벌어졌으면(접시 자리) 입구의 지름과 원뿔의 각(도, 정수) */
  sink?: { d: number; angle: number };
  /** 577차: 윤곽(PlateLoop.segs)의 몇째 토막에 났고, 위에서 본 네모가 그 줄의 shapes의 몇째 고리인가(재단 크기에서의 자리 — convert/sidecuts.ts) */
  on: [seg: number, loop: number];
}
/** 573차: 네모나지 않은 홈의 단면: V홈·주먹장 홈·T홈. foot: 바닥(T홈은 속)의 폭(뾰족한 V홈은 0), neck: T홈에서 속이 넓어지는 깊이, angle: V홈의 벌어진 각(도, 정수) */
export interface PlateShape {
  form: 'vee' | 'dove' | 'tee';
  foot: number;
  neck?: number;
  angle?: number;
  /** 585차: 넓은 면의 V홈에서 날의 모양대로 둥근 끝의 수와, 다른 홈과 만난 끝의 수. 길이는 입구의 가운데 줄에서 둥근 끝까지, 만난 데는 두 줄이 만나는 점까지다 */
  round?: 1 | 2;
  met?: 1 | 2;
  /** 585차: 판을 가로질러 얇게 남긴 V홈(접는 선)이면 남은 두께(mm) */
  fold?: number;
}
/** 573차: 넓은 면에서 원뿔이나 비스듬한 벽으로 깎은 것 하나(mm). tip: 끝이 뾰족한 구멍, sink: 접시 자리, groove: 단면이 고른 V홈·주먹장 홈·T홈 */
export interface PlateCarve {
  kind: 'tip' | 'sink' | 'groove';
  /** 뒷면에서 깎은 것 */
  back?: true;
  /** 넓은 면에서의 깊이: 끝이 뾰족한 구멍은 곧은 데까지, 접시 자리는 원뿔이 끝나는 데까지. from: 접시 자리가 겉면보다 낮은 데서 시작하면 그 깊이 */
  depth: number;
  from?: number;
  /** 지름(접시 자리는 입구), 접시 자리에 이어진 구멍의 지름, 뾰족한 끝까지의 깊이, 원뿔의 각(도, 정수) */
  d?: number;
  hole?: number;
  tip?: number;
  angle?: number;
  /** 홈의 길이와 입구의 폭, 단면 */
  len?: number;
  wide?: number;
  shape?: PlateShape;
  /** 585차: 입구가 네모가 아니거나 접는 선이 있는 V홈이면, 입구가 그 줄의 shapes의 몇째 고리인가(접는 선은 그다음 — convert/sidecuts.ts) */
  on?: number;
}
/**
 * 586차: 판의 넓은 면에 곧게 판 구멍이나 홈 하나(mm — convert/mills.ts). hole: 뚫린 것, pocket: 막힌 것(back: 뒷면에서). 끝이 뾰족한 구멍과 접시 자리, V홈 등은 PlateCarve다. 가공마다의 합계와, 588차부터 목록의 줄 · CSV · 가공 도면이 쓴다
 * d: 둥근 것의 지름. 그 밖은 긴 쪽의 길이와 폭. round: 반원인 끝의 수, corner: 둥근 모퉁이(PlateSlot과 같다), odd: 네모도 띠도 아니다(두른 네모의 크기), open: 긴 쪽의 두 끝이 모두 판의 끝으로 트였다
 */
export interface PlateMill {
  kind: 'hole' | 'pocket';
  back?: true;
  d?: number;
  len?: number;
  wide?: number;
  depth: number;
  round?: 1 | 2;
  corner?: PlateSlot['corner'];
  odd?: true;
  open?: true;
  /** 같은 깊이로 서로 이어진 네모난 홈들이면(odd) 저마다의 길이와 폭. isles: 그 자리에 섬으로 남은 고리들(on처럼) */
  runs?: { len: number; wide: number }[];
  isles?: number[];
  /** 그 줄의 shapes의 몇째 고리인가 */
  on: number;
}
/** 566차: 판 부품의 옆면에 난 네모난 홈이나 구멍 하나(mm). 변과 재는 끝은 PlateBore와 같다 */
export interface PlateSlot {
  side: PlateBore['side'];
  edge: number;
  /** 변의 끝에서 홈까지(그 끝이 트였으면 0) */
  at: number;
  /** 변을 따라간 길이, 두께 방향의 폭, 안으로 들어간 깊이 */
  len: number;
  wide: number;
  depth: number;
  /** 앞면에서 홈까지(가까운 벽) */
  z: number;
  /** 트인 끝: 1 = 재는 끝, 2 = 맞은 끝, 3 = 끝에서 끝까지 */
  open?: 1 | 2 | 3;
  /** 맞은편 옆면까지 뚫렸다 */
  through?: true;
  /** 567차: 두 끝이 반원이다(도미노·긴 구멍). 길이는 둥근 끝에서 끝까지. end(569차): 한쪽은 트이고(open) 다른 끝만 반원이다. 길이는 트인 끝에서 둥근 끝까지(570차: 두 끝이 막힌 것도 있다 — tip이 둥근 끝). floor(570차): 바닥이 반원이다 */
  round?: true | 'end' | 'floor';
  /** 570차: 두 끝이 막힌 채 한쪽만 둥근 홈의 둥근 끝: 1 = 재는 끝 쪽, 2 = 맞은 끝 쪽 */
  tip?: 1 | 2;
  /** 570차: 다른 옆면 홈·구멍과 이어졌다(단이 진 홈의 겹, 모퉁이를 돌아 이어진 홈의 한 변 등). 크기와 깊이는 저마다 옆면에서 잰 것이고, 모두 파내면 모형과 같다 */
  joined?: true;
  /** 573차: 네모나지 않은 단면(wide는 입구의 폭) */
  shape?: PlateShape;
  /** 579차: 모퉁이가 둥근 네모 자리(둥근 날로 판 장부 구멍)의 모퉁이 반지름. some: 네 모퉁이 가운데 몇 개만 둥글면 그 수 */
  corner?: { r: number; some?: 1 | 2 | 3 };
  /** 577차: PlateBore와 같다 */
  on: PlateBore['on'];
}
/**
 * 574차: 옆면에 칠한 재질 하나가 둘레의 어디에 있나(mm — convert/rims.ts). 재질이 없는 옆면은 적지 않는다. 엣지 테이프인지는 파일에 없다(화면에서 고른다 — edgeview.ts)
 * len: 부품 하나의 길이 합, all: 그 줄의 부품 모두의 합, around: 둘레 모두, vary: 비스듬한 옆면의 재질이 낱개마다 달라 길이가 다르다, inner: 둥글지 않은 관통 구멍의 둘레에 칠한 길이(둘레에는 넣지 않는다)
 * 575차 — holes: inner의 구간들, mixed: 칠한 변이 낱개마다 다르다(길이의 합이 같아도 — 재단 크기를 셈하지 않는다)
 */
export interface PlateRim {
  mat: string;
  len: number;
  all: number;
  spans: PlateRimSpan[];
  around?: true;
  vary?: true;
  inner?: number;
  holes?: PlateRimHole[];
  mixed?: true;
  /** 583차: 변의 일부나 두께의 일부에만 칠한 데가 있으면, 바깥 둘레의 길이(「그 변 모두」로 정한 뒤 둘레를 다 덮었는지 — app/edgewhole.ts) */
  girth?: number;
}
/**
 * 한 변의 구간: side는 PlateBore와 같고 5는 휜 변, edge는 그 변의 길이, thin이면 그 자리의 두께에 다른 재질도 있다. segs: PlateLoop와 같은 자리의 선(파일 단위)
 * 575차 — on: 윤곽(PlateLoop.segs)의 몇째 토막의 어디부터 어디까지(토막의 길이를 1로), slant: 곧은 옆면이 없는 비스듬한 면의 재질
 */
export interface PlateRimSpan {
  side: 0 | 1 | 2 | 3 | 4 | 5;
  edge: number;
  len: number;
  thin?: true;
  slant?: true;
  on?: [seg: number, from: number, to: number];
  segs: Seg[];
}
/** 575차: 관통 구멍 둘레의 구간. loop: 그 줄의 shapes의 몇째 고리인가 */
export type PlateRimHole = Omit<PlateRimSpan, 'side' | 'edge'> & { loop: number };
/** 563차: 같은 판 부품 한 줄. 치수는 길이·폭·두께(mm) */
export interface PlateRow {
  /** 579차: 각재(단면이 네모이고 곧은 막대). 판의 줄 뒤에 온다. size는 길이와, 앞면에서 본 폭과 두께다 */
  bar?: true;
  /** 579차: 각재의 가공들(면마다의 자리와 크기, 끝의 장부와 자른 각) */
  works?: PlateBarWork[];
  /** 581차: 비스듬히 자른 두 끝(convert/lengths.ts가 원재에서 맞대어 놓는 데 쓴다) */
  miters?: PlateMiters;
  /** 579차: 첫째 부품이 모형에 놓인 자리에서의 여섯 면의 가운데(PlateBarWork.face의 차례, 장면 좌표 세 수씩) */
  frame?: number[];
  /** 부품들의 이름(많은 차례로 한 번씩) */
  names: string[];
  /** 571차: 이름이 여럿이면 판마다(nodes 다음 bits의 차례) names의 몇째인지 */
  who?: number[];
  count: number;
  size: [length: number, width: number, thick: number];
  /** 615차: 결이 짧은 쪽을 따라간다: 크기를 바꾸며 긴 쪽이 바뀐 판이다(convert/resize.ts). 없으면 긴 쪽이 결이다 */
  cross?: true;
  /** 넓은 두 면의 재질과, 거기에 없는 옆면 재질(재질 없음은 빼고) */
  mats: string[];
  edges: string[];
  /** 574차: 옆면에 칠한 재질마다의 변과 길이(긴 것부터, 넓은 면과 같은 재질도) */
  rims?: PlateRim[];
  tags: string[];
  /** 통째로 부품인 나무 노드(모두)와, 노드의 일부인 부품 */
  nodes: number[];
  bits?: PlateBit[];
  /** 관통 구멍 수와 홈·막힌 구멍의 깊이들(mm) */
  holes: number;
  depths: number[];
  /** 564차: 곧은 옆면에서 안으로 난 둥근 구멍 */
  bores?: PlateBore[];
  /** 566차: 곧은 옆면에서 안으로 난 네모난 홈·구멍 */
  slots?: PlateSlot[];
  /** 573차: 넓은 면의 끝이 뾰족한 구멍·접시 자리·V홈·주먹장 홈·T홈 */
  carves?: PlateCarve[];
  /** 588차: carves와 같은 차례로, 그 입구가 그 줄의 shapes의 몇째 고리인가. 다른 홈과 만나거나 끝이 둥근 홈이면 이어서 중심선의 두 끝(mm, 윤곽의 왼쪽 아래에서 x · y 둘씩) */
  seats?: ([on: number] | [on: number, ax: number, ay: number, bx: number, by: number])[];
  /** 586차: 넓은 면에 곧게 판 구멍과 홈(각재는 works에 있다) */
  mills?: PlateMill[];
  /** 그 밖에 옆면에 난 구멍·홈이 있다(윤곽에 없다). hidden(567차): 그것이 모두 바깥 옆면에 닿지 않고 속에만 있다 */
  side?: boolean;
  hidden?: boolean;
  /** 옆면이 비스듬하다(윤곽은 가장 바깥) */
  slope?: boolean;
  /** 567차: 넓은 면에 비스듬히 깎인 데가 있다(573차부터는 carves로 적은 것 말고 더 있는 것 — 윤곽에 없다) */
  tilt?: boolean;
  /** 568차: 속이 막힌 빈 데가 있다(크기는 바깥, 윤곽에 없다) */
  cavity?: boolean;
  /** 거울로만 맞는 줄(0부터) */
  twin?: number;
  /** 594차: 이어받은 번호(partnos.ts). 없으면 줄의 차례 + 1이고, 0이면 번호를 붙인 적이 없다(앞 판의 줄). 읽는 것은 partno.ts */
  no?: number;
  twinNo?: number;
  /** 609차: 여러 현장을 모은 목록에서 재질과 두께가 같아도 따로 앉힐 판이면 그것을 가르는 글(pool.ts) */
  lot?: string;
}
/**
 * 579차: 각재의 가공 하나(mm — convert/bars.ts). face: 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 면 — 0 왼쪽 끝 · 1 오른쪽 끝 · 2 위쪽 면 · 3 아래쪽 면 · 4 앞면 · 5 뒷면 · 6 비스듬한 면
 * hole: 둥근 구멍, sink: 앞뒤의 접시 자리, slot: 네모난 홈·구멍(len은 부재를 따라간 길이, 두 끝에서는 아래위), groove: 앞뒤의 V홈 등, odd: 네모도 원도 아닌 것(감싸는 네모), tenon: 끝의 장부, miter: 비스듬히 자른 끝, shape: 네모가 아닌 윤곽
 */
export interface PlateBarWork {
  face: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  kind: 'hole' | 'sink' | 'slot' | 'groove' | 'odd' | 'tenon' | 'miter' | 'shape';
  /**
   * 자리(부재의 가장 바깥에서): 첫째는 왼쪽 끝에서(두 끝의 것은 아래쪽 면에서), 둘째는 아래쪽 면에서(위쪽·아래쪽 면과 두 끝의 것은 앞면에서).
   * 둥근 구멍·접시 자리·groove·odd는 가운데까지, 네모난 홈은 가까운 벽까지, 장부는 가까운 옆까지
   */
  at: [along: number, across: number];
  d?: number;
  depth?: number;
  len?: number;
  wide?: number;
  /** 장부의 두께(앞뒤로) */
  thick?: number;
  corner?: PlateSlot['corner'];
  /** 트인 끝: 1 = 왼쪽 끝, 2 = 오른쪽 끝, 3 = 끝에서 끝까지. full: 폭이 그 면의 폭 모두 */
  open?: 1 | 2 | 3;
  full?: true;
  through?: true;
  /** 그 면의 바깥에서 이만큼 들어간 데(어깨나 따낸 자리의 바닥)에 났다. 깊이는 거기서부터 */
  sunk?: number;
  joined?: true;
  round?: PlateSlot['round'];
  /** 한쪽 끝만 둥근 홈의 둥근 끝: 1 = 왼쪽(두 끝의 것은 아래쪽), 2 = 오른쪽(위쪽) */
  tipped?: 1 | 2;
  tip?: PlateBore['tip'];
  sink?: PlateBore['sink'];
  shape?: PlateShape;
  /** 접시 자리(PlateCarve와 같다). 끝을 비스듬히 자른 것은 직각에서 벗어난 각(도, 소수 한 자리) */
  hole?: number;
  from?: number;
  angle?: number;
  /** 비스듬히 자른 끝에서 짧은 쪽의 면. 앞면이나 뒷면이면 두께 쪽으로 기운 것이라 윤곽에 없다 */
  short?: 2 | 3 | 4 | 5;
}
/**
 * 581차: 각재의 비스듬히 자른 두 끝(왼쪽 · 오른쪽, 곧은 끝은 빈 목록). short: 짧은 쪽의 면, by: 그쪽이 긴 쪽보다 얼마나 짧은가(mm). 한 끝이 두 쪽으로 기울었으면 둘이다
 * fixed: 원재에서 뒤집거나 돌려 놓아도 되는지 모르는 까닭 — sides: 네 옆면의 재질이 다르다, run: 두 끝까지 이어지는 홈이나 길이를 따라 깎은 모서리, 읽지 못한 데가 있다(자르기 전에 낸 것일 수 있다), both: 한 끝이 두 쪽으로 기울었다
 */
export interface PlateMiters {
  ends: [left: { short: 2 | 3 | 4 | 5; by: number }[], right: { short: 2 | 3 | 4 | 5; by: number }[]];
  fixed?: 'sides' | 'run' | 'both';
}
/** 571차: 모형에 놓인 판 하나: 몇째 줄의 몇째 것(0부터, 줄의 nodes 다음에 bits의 차례) */
export type PlatePiece = [row: number, nth: number];
/** 571차: 붙는 자리에 난 구멍(mm). len이 있으면 끝이 둥근 홈(도미노 등)이고 끝에서 끝까지의 길이, d는 지름이나 홈의 폭 */
export interface PlateMouth {
  d: number;
  len?: number;
  depth: number;
  through?: true;
  /** 573차: 붙는 쪽의 입구가 접시 자리로 벌어졌으면 그 지름과 각 */
  sink?: PlateBore['sink'];
}
/**
 * 571차: 붙는 자리의 구멍 한 쌍(짝이 없으면 하나). fit: 자리와 크기가 같음, screw: 자리가 같고 한쪽은 뚫린 구멍, 다른 쪽은 그보다 가는 막힌 구멍(나사 자리), size: 자리는 같고 크기가 다름,
 * off: 자리가 어긋남(by — 붙는 네모의 긴 쪽과 짧은 쪽으로 얼마나), only: 한쪽에만 있음. p: 장면 좌표
 */
export interface PlatePair {
  what: 'fit' | 'screw' | 'size' | 'off' | 'only';
  a?: PlateMouth;
  b?: PlateMouth;
  by?: [long: number, short: number];
  p: [number, number, number];
}
/** 573차: 구멍이나 홈에 끼운 장부 하나(convert/tenons.ts). of: 장부가 난 판, size: 장부의 폭과 두께(578차: 끝을 깎지 않은 데서), long: 들어간 깊이(mm) */
export interface PlateTenon {
  of: 'a' | 'b';
  size: [number, number];
  long: number;
  /** 폭·두께·깊이의 여유(mm). 0보다 작으면 들어가지 않는다. 트인 쪽과 뚫린 구멍의 깊이는 null */
  room: [number | null, number | null, number | null];
  /** 어깨가 입구에서 뜬 거리(다 들어가지 않은 것) */
  up?: number;
  /** 크기로는 들어가는데 놓인 자리가 치우쳐 살에 겹친 폭·두께(mm). 578차: 셋째는 두 끝이 든 조각의 깊이 */
  over?: [number, number, number?];
  /** 578차: 단면의 모퉁이 반지름 가운데 가장 작은 것과 큰 것(모두 각지면 없다) */
  r?: [number, number];
  /** 578차: 끝에서 이만큼은 깎이거나 둥글려져 좁다 */
  tip?: number;
  /** 578차: 자리의 둥근 모퉁이에 겹친 장부의 모퉁이. n: 그 수, by: 겹친 길이, r: 자리의 모퉁이 반지름, never: 어디로 옮겨도 들어가지 않는다, at: 지금 겹친 점들(장면 좌표 세 수씩) */
  jut?: { n: number; by: number; r: number; never?: true; at: number[] };
  /** 578차: 각진 자리에 둥근 장부가 들어 모퉁이에 틈이 남는다 */
  loose?: true;
  /** 578차: 어깨 없이 두 끝이 저마다 막힌 자리에 든 조각이면, 두 자리를 더한 깊이의 여유(다른 끝이 바닥에 닿았으면 없다) */
  both?: number;
}
/**
 * 576차: 서로 파여 물린 자리의 이 하나(convert/laps.ts) — 손가락 장부의 손가락, 반턱의 남은 살, 턱이나 따낸 자리에 든 판. of: 이가 난 판, size: 폭과 들어간 깊이(턱은 턱의 폭과 깊이, mm)
 * room: 옆과 깊이의 여유(벽이 한쪽뿐이거나 뚫린 쪽은 null, 0보다 작으면 들어가지 않는다). up·over는 PlateTenon과 같고(over는 옆으로), wall: 턱의 벽까지 남은 거리
 */
export interface PlateTooth {
  of: 'a' | 'b';
  size: [wide: number, deep: number];
  room: [side: number | null, depth: number | null];
  up?: number;
  over?: number;
  wall?: number;
}
/**
 * 571차: 붙은 두 판. edge: a의 옆면이 b의 넓은 면에, ends: 옆면끼리, faces: 넓은 면끼리, groove: a가 b의 홈이나 구멍에 끼움, bevel: 비스듬한 면으로
 * 576차: finger: 손가락 장부, cross·tee·corner: 십자·T자(a의 끝이 b의 가운데에)·ㄱ자 반턱, rabbet: a를 b의 턱에 놓음
 */
export interface PlateJoin {
  kind: 'edge' | 'ends' | 'faces' | 'groove' | 'bevel' | 'finger' | 'cross' | 'tee' | 'corner' | 'rabbet';
  a: PlatePiece;
  b: PlatePiece;
  /** 붙는 자리를 감싸는 네모(mm)와, 그 두 쪽이 나란한 모형의 축(없으면 '') */
  size: [long: number, short: number];
  axes: [string, string];
  /** 네모의 네 모퉁이(장면 좌표) */
  at: number[];
  /** 맞닿지 않고 떨어진 거리, 파고든 깊이 */
  gap?: number;
  bite?: number;
  pairs: PlatePair[];
  /** 573차: 네모난 장부와 구멍의 맞춤(없으면 없다) */
  tenons?: PlateTenon[];
  /** 584차: 주먹장 홈에 끼운 혀의 맞춤(없으면 없다) */
  doves?: PlateDove[];
  /** 576차: 서로 물린 자리의 이들과, 손가락 장부에서 상대의 손가락이 없는 빈 자리의 수(판마다. 없으면 없다) */
  teeth?: PlateTooth[];
  bare?: [a: number, b: number];
  /** 읽지 못한 구멍이나 홈이 붙는 자리에 있다 */
  dim?: true;
  /** 575차: 옆면을 댄 자리의 곧은 변에 칠한 재질(판마다). 옆면을 대지 않았거나 칠하지 않았으면 없다. 576차: 서로 물린 자리에서는 상대에 닿은 변마다 */
  rims?: { a?: string[]; b?: string[] };
  /** 583차: 그 가운데 일부만 칠한 변이 있는 판은, 닿은 변마다 칠한 구간들(칠하지 않은 데에 닿았어도). 그 변을 「그 변 모두」로 정하면 rims가 달라진다 */
  some?: { a?: PlateTouch[]; b?: PlateTouch[] };
}
/**
 * 584차: 주먹장 홈에 끼운 혀 하나(mm — convert/doves.ts). of: 혀가 난 판, size: 목(입구 높이)의 폭 · 끝의 폭 · 든 깊이, room: 입구와 혀의 끝에서의 폭의 여유와 깊이의 여유(−는 모자람).
 * over: 크기로는 들어가지만 한쪽 벽을 넘은 거리, up: 어깨가 입구에서 떠 있는 거리, free: 혀의 끝이 입구보다 넓지 않아 곧게 빠진다
 */
export interface PlateDove {
  of: 'a' | 'b';
  size: [neck: number, end: number, deep: number];
  room: [mouth: number, foot: number, deep: number];
  over?: number;
  up?: number;
  free?: true;
}
/** 583차: 상대에 닿은 변 하나. edge: 그 변의 길이, mats: 닿은 자리에 칠한 재질, spans: 그 변에 칠한 구간(PlateRimSpan.on처럼 변의 길이를 1로) */
export interface PlateTouch {
  edge: number;
  mats: string[];
  spans: { mat: string; from: number; to: number; thin?: true }[];
}
/** 571차: 입구에 붙은 판이 없는 옆면 구멍들(판 하나마다) */
export interface PlateLone {
  a: PlatePiece;
  holes: (PlateMouth & { p: [number, number, number] })[];
}
export interface PlateList {
  rows: PlateRow[];
  /** 571차: 붙은 판과, 입구에 붙은 판이 없는 옆면 구멍(없으면 없다 — convert/mates.ts) */
  joins?: PlateJoin[];
  lone?: PlateLone[];
  other: { why: PlateWhy; count: number; nodes: number[]; bits?: PlateBit[] }[];
  rough: number;
  /** 원·호로 바꾼(고르지 않았으면 바꿀 수 있는) 다각형의 수 */
  guessed: number;
  /** DXF 한 장의 가로·세로와 단위 */
  size: [number, number];
  unit: 'mm' | 'in';
  /** 594차: 나무의 노드마다 놓인 방향 — 온 모형에서 본 세 축(길이 1)의 1000배, 9칸씩. 늘리거나 줄인 배율은 뺀다 */
  turns?: Int16Array;
}
/** 597차: 철물 목록에서 처음 값과 다르게 고른 것. 글은 모두 종류의 지문(app/goods.ts) */
export interface GoodsPicks {
  /** 처음 값과 다르게 세거나 세지 않는 종류 */
  goods?: readonly string[];
  /** 세지 않지만(소품) 부품 목록에서도 빼는 종류 */
  props?: readonly string[];
  /** 안의 것마다 세는 묶음과, 하나로 세는 묶음 */
  open?: readonly string[];
  shut?: readonly string[];
  /** 철물로 센 것의 조각도 부품 목록에 둔다 */
  bare?: true;
}
/** 597차: 어느 묶음을 철물 하나로 셀지 고르는 데 드는 것(app/goods.ts가 짓고 읽는다) */
export interface PlateGoods {
  /** 부품마다(app/apartmesh.ts apartsOf의 차례) 세 칸: 목록의 줄(판도 각재도 아니면 −1), 그 줄의 몇째, 바로 든 묶음(nodes의 몇째, 없으면 −1) */
  pieces: Int32Array;
  /** 부품이 든 묶음마다(바깥 것이 먼저) 네 칸: 나무의 노드, 바깥 묶음(없으면 −1), 종류(kinds의 몇째), 처음에 어떻게 세는가(0 안의 것마다, 1 하나로, 2 하나로 보되 나무 조각일 수도 있음) */
  nodes: Int32Array;
  kinds: { key: string; size: number[]; mats: string[] }[];
  /** 줄마다 PlateList의 rough와 guessed에서 차지하는 몫 */
  rounds?: Int32Array;
  /** 각재의 줄마다, 놓인 것 하나하나의 여섯 면의 가운데(PlateRow.frame) */
  frames?: Map<number, number[][]>;
  /** 철물로 볼 수 있는 것만 붙어 있는 옆면 구멍이 있는 판마다, 그것을 빼면 붙은 판이 없을 구멍들(by: 붙은 것들. 처음부터 없으면 빈 목록) */
  mouths?: { a: PlatePiece; holes: (PlateLone['holes'][number] & { by: PlatePiece[] })[] }[];
}
/** 611차: 놓인 판 하나의 자세(convert/lays.ts — 장면 좌표): 그 줄의 도면(shapes)의 왼쪽 아래가 앞면에서 놓인 자리, 도면의 가로와 세로, 앞면이 보는 쪽(길이 1) */
export type PlateLay = readonly [ox: number, oy: number, oz: number, ux: number, uy: number, uz: number, vx: number, vy: number, vz: number, nx: number, ny: number, nz: number];
/** 594차: 부품이 같은지 견주는 데 드는 값(mm — convert/partprint.ts). 이 브라우저에 적어 두는 꼴이기도 하다 */
export interface PartPrint {
  /** 길이 · 폭 · 두께, 깊이, 도는 반지름, 구멍과 홈이 가운데에서 떨어진 거리 둘 */
  still: number[];
  /** 앞 · 뒤 · 옆의 재질의 지문들(없으면 0) */
  mats: [string, string, string];
  /** 관통 구멍의 수, 홈과 막힌 구멍의 수 */
  cut: [holes: number, cuts: number];
  /** 견줄 자리: 갈래, 높이, 크기, 보는 쪽마다 가운데에서 잰 자리(x · y를 이어서) */
  marks: [kind: string, z: number, size: number, up: -1 | 0 | 1, ...at: number[]][];
  bar?: true;
  /** 가공만으로 견줘도 되는 네모난 각재의 가공 */
  works?: PlateBarWork[];
  /** 595차: 판에서 구멍도 홈도 비스듬한 변도 없는 가장 넓은 네모(convert/clear.ts): DXF의 모양에서 왼쪽 끝 · 아래 끝부터의 자리와 길이 · 폭, 왼쪽 · 아래 · 오른쪽 · 위 변에 닿은 옆면 재질의 지문들. 어디까지인지 모르면 없고, 그런 자리가 없으면 크기가 0이다. 598차: 각재는 단면이 통째로 성한 가장 긴 데(폭은 단면의 폭, 재질은 빈 글) */
  clear?: PartClear;
}
export type PartClear = readonly [x: number, y: number, length: number, width: number, left: string, bottom: string, right: string, top: string];
/** 줄마다의 지문. turn: 정사각 단면의 각재에서 이웃한 면을 앞으로 삼아 읽은 것, ways: 각재를 상자째 돌려 놓을 수 있는 자세마다의 가공. 둘은 적어 두지 않는다 */
export interface PartPrints {
  same: number;
  rows: { one: PartPrint; turn?: PartPrint; ways?: PlateBarWork[][] }[];
}
/** 572차: 구멍·홈 하나의 갈래와 크기(mm). sink·groove: 넓은 면의 접시 자리와 V홈 등(573차), slant: 넓은 면에 비스듬히 깎인 면, dark: 크기를 적지 못한 옆면 구멍·홈의 면, notch: 윤곽을 따낸 데(580차 — 비스듬하거나 휘었으면 odd) */
export interface PlateWork {
  kind: 'hole' | 'pocket' | 'bore' | 'slot' | 'sink' | 'groove' | 'slant' | 'dark' | 'notch';
  /** 둥근 것의 지름(두 끝이 둥근 것은 폭과 끝에서 끝까지의 길이). 그 밖은 두른 네모의 길이와 폭(네모가 아니면 odd) */
  d?: number;
  len?: number;
  wide?: number;
  odd?: true;
  depth?: number;
  through?: true;
  round?: PlateSlot['round'];
  corner?: PlateSlot['corner'];
  /** 573차: 구멍의 뾰족한 끝과 접시 자리, 홈의 단면, 넓은 면의 접시 자리(hole·from·angle은 PlateCarve와 같다) */
  tip?: PlateBore['tip'];
  sink?: PlateBore['sink'];
  shape?: PlateShape;
  hole?: number;
  from?: number;
  angle?: number;
  /** 뒷면에서 판 것 */
  back?: true;
  /** 가운데의 자리: 지금 판의 목록(DXF)에서 본 왼쪽 끝과 아래 끝에서. 옆면의 것은 목록과 같은 꼴로 */
  at?: [x: number, y: number];
  bore?: PlateBore;
  slot?: PlateSlot;
}
/** 572차: 같은 크기의 구멍·홈의 개수(앞 판, 지금 판)와, 자리까지 견줬으면 없어진 것과 더해진 것 */
export interface PlateWorkDiff {
  spec: PlateWork;
  was: number;
  now: number;
  lost?: PlateWork[];
  more?: PlateWork[];
}
/**
 * 580차: 크기가 바뀐 부품에서 가까운 끝에서의 거리가 달라진 구멍·홈(mm). axis: 지금 판의 길이·폭·두께, end: 잰 끝(0 = 왼쪽·아래·앞, 1 = 오른쪽·위·뒤), was·now: 그 끝에서의 거리(둥근 것은 가운데, 그 밖은 가까운 벽까지)
 * how — far: 맞은편 끝에서의 거리는 그대로(크기만 바꾸고 옮기지 않은 것), mid: 가운데에서의 거리는 그대로, part: 비율대로, none: 어느 것도 아님, stop: 그 끝까지 이어지던 것이 멈춤, deep: 깊이가 달라짐(was·now는 깊이), off: 두 끝의 사이에 있어 어느 끝의 것도 아니지만 정가운데에서 벗어났거나 정가운데로 옴(was·now는 가운데에서의 거리), gap(581차): 정가운데에 대칭이던 둘의 간격이 달라짐(was·now는 간격, 선은 그 둘 사이)
 */
export interface VersusShift {
  axis: 0 | 1 | 2;
  end: 0 | 1;
  how: 'far' | 'mid' | 'part' | 'none' | 'stop' | 'deep' | 'off' | 'gap';
  was: number;
  now: number;
  /** 규격과 거리가 같은 것의 수. row·gap: 그 변을 따라 row개씩 같은 간격으로 늘어선 것(거리는 그 끝에 가장 가까운 것의 것) */
  n: number;
  row?: number;
  gap?: number;
  /** 지금 판의 것(판은 PlateWork, 각재는 PlateBarWork) */
  spec: PlateWork | PlateBarWork;
  /** 지금 판에서 잰 끝부터 그 구멍·홈까지의 선들(두 끝의 장면 좌표 여섯 수씩) */
  seg: number[];
}
/** 580차: 크기나 윤곽이 바뀐 부품의 구멍·홈의 자리. kept: 바뀐 변마다 같은 거리를 지킨 것의 수(low·high: 그 끝에서, mid: 가운데에서, part: 비율대로, both: 두 끝에 맞춰 늘어나거나 다시 나눈 것), still: 바뀐 변과 상관없는 것의 수, bent: 견주지 못한 비스듬하거나 휜 윤곽이 있다 */
export interface VersusEnds {
  /** 지금 판에서 본 쪽으로 놓은 앞 판의 크기(없어진 것의 자리는 여기서 잰 것) */
  was: [number, number, number];
  kept?: { axis: 0 | 1 | 2; low?: number; high?: number; mid?: number; part?: number; both?: number }[];
  moved?: VersusShift[];
  still?: number;
  bent?: true;
}
/** 572차: 한 줄 가운데 이 일에 든 개수. nodes·bits: 줄의 모두가 아니면 그 부품들(지금 판만), maybe: 그 가운데 어느 것인지는 모른다 */
export interface VersusPart {
  row: number;
  n: number;
  nodes?: number[];
  bits?: PlateBit[];
  maybe?: true;
}
/**
 * 572차: 두 판에서 견준 부품 한 줄. cut: 다시 자를 것(크기·두께·윤곽·재질), drill: 구멍·홈만 다른 것, edge: 옆면 재질만 다른 것, count: 개수만 다른 것, same: 그대로, new·gone: 한쪽에만 있는 것,
 * unsure: 짝을 하나로 정하지 못한 것(why — many: 비슷한 것이 여럿, clash: 이름과 자리가 서로 다른 것을 가리킴. blank: 모두 구멍·홈만 다르다)
 */
export interface VersusItem {
  what: 'cut' | 'drill' | 'edge' | 'count' | 'same' | 'new' | 'gone' | 'unsure';
  was: VersusPart[];
  now: VersusPart[];
  /** 짝을 지은 근거(비었으면 모양만) */
  by?: ('name' | 'place')[];
  diff?: { size?: true; thick?: true; form?: true; mats?: true; edges?: true; /** 앞뒤 재질이 바뀜 */ swap?: true; /** 앞 판의 거울 모양 */ mirror?: true };
  /** 달라진 재질의 이름(앞 판, 지금). 칠하지 않은 것은 빈 글 */
  mats?: [was: string[], now: string[]];
  edges?: [was: string[], now: string[]];
  /** 574차: 앞 판의 옆면 재질을 지금 판에서 본 쪽으로 적은 것(크기와 윤곽이 같을 때만) */
  rims?: PlateRim[];
  /** 585차: rims에서 변과 길이는 같은데 두께의 다른 쪽에 칠한 데가 있는 변(지금 판의 PlateRimSpan.on의 첫째) */
  halves?: number[];
  /** 584차: 크기나 윤곽이 달라 포개지 못한 짝에서 앞 판을 놓고 볼 수 있는 쪽(1 왼오른, 2 위아래, 4 가로세로를 바꿈의 합). 구멍·홈과 따낸 데가 가장 잘 맞는 쪽들이고, 여럿이면 어느 쪽으로 놓아도 꼴이 같다. 없으면 모른다 */
  ways?: number[];
  works?: PlateWorkDiff[];
  /** 같은 자리에서 크기만 바뀐 것 */
  resized?: [was: PlateWork, now: PlateWork][];
  /** 579차: 각재의 가공에서 없어진 것과 더해진 것(지금 목록에서 본 면으로). 크기가 다르고 자리를 견줄 수 없으면(ends가 없다) 규격마다의 개수 */
  bar?: { lost?: PlateBarWork[]; more?: PlateBarWork[]; sums?: { spec: PlateBarWork; was: number; now: number }[] };
  /** 구멍·홈의 자리까지 견줬다 */
  spots?: true;
  /** 580차: 크기나 윤곽이 바뀐 부품에서 어느 끝에서 잰 거리를 지켰나. 없어진 것의 자리는 앞 판의 끝에서 잰 것이다 */
  ends?: VersusEnds;
  /** 더 뚫기만 하면 된다 */
  add?: true;
  why?: 'many' | 'clash';
  blank?: true;
  /** 앞 판의 그 부품들의 선(두 끝의 지금 장면 좌표 여섯 수씩) */
  lines?: Float64Array;
}
/** 572차: 앞 판의 목록과 견준 줄들(지금 판의 목록은 MeshResult.plates). moved: 똑같은 부품이 대개 제자리가 아니라 자리는 보지 않았다 */
export interface PlateVersus {
  rows: PlateRow[];
  items: VersusItem[];
  moved?: true;
  /** 앞 판의 모형 단위가 다르면 그 단위와 지금 판의 단위 */
  units?: [was: string, now: string];
  /** 597차: 철물이라 견주지 않은 부품의 수(앞 판, 지금 판) */
  aside?: [was: number, now: number];
  notice?: ParseNotice;
  warnings?: Mixed[];
  /** 594차: 앞 판의 내용의 지문(SHA-256 — 물었을 때만)과 줄마다의 지문 */
  print?: ArrayBuffer | null;
  prints?: PartPrints;
}
/** 565차: 판 부품 한 줄의 윤곽 하나(파일 단위, 두른 네모의 왼쪽 아래가 0, 0). deep: 옆면 구멍이면 앞면에서 가운데까지, 옆면 홈(566차)이면 앞면에서 홈까지이고 tall은 홈의 폭, round(567차)는 끝이 둥근 홈(end: 569차 한쪽 끝만, floor: 570차 바닥이 둥근 것) */
export interface PlateLoop extends DxfLoop {
  deep?: number;
  tall?: number;
  round?: PlateSlot['round'];
  /** 573차: 네모나지 않은 옆면 홈의 단면 */
  form?: PlateShape['form'];
  /** 579차: 모퉁이가 둥근 옆면 자리의 반지름(파일 단위) */
  corner?: PlateSlot['corner'];
}
/** 562차: 윤곽을 낼 면과 보는 쪽 */
export interface OutlineAsk {
  /** 고른 면 하나(그물 차례, 첫 삼각형). 없으면 범위에서 가장 넓은 평평한 쪽 */
  face?: [item: number, start: number];
  /** 보는 쪽: 원근이면 눈의 자리와 1, 평행이면 눈을 향한 방향과 0(장면 좌표) */
  from: [x: number, y: number, z: number, w: number];
  /** 563차: 원처럼 그려진 다각형을 원·호로 */
  guess?: boolean;
}
/** 562차: 저장한 윤곽의 셈 */
export interface OutlineInfo {
  outer: number;
  holes: number;
  /** 고리로 이어지지 않는 선(열린 형상을 자른 자리) */
  open: number;
  circles: number;
  arcs: number;
  /** 원·호로 적힌 곡선이지만 점이 한 원 위에 있지 않아(배율로 눌림) 꺾은선으로 둔 것 */
  rough: number;
  /** 가로·세로와 그 단위(파일의 단위와 같다) */
  size: [number, number];
  unit: 'mm' | 'in';
  /** 윤곽을 낸 단면 수(면이면 0) */
  cuts: number;
  /** 면을 나누는 선이 있어 뺐다 */
  inner?: boolean;
  /** 563차: 원·호로 바꾼(고르지 않았으면 바꿀 수 있는) 다각형의 수 */
  guessed?: number;
}
/** 562차: 윤곽을 만들지 못한 까닭: 휜 면, 평평한 면 없음, 단면이 자른 것 없음, 고리로 잇지 못함 */
export type OutlineFail = 'bent' | 'none' | 'uncut' | 'broken';
/** 560차: 켜진 단면 하나(장면 좌표). normal·p > offset 쪽을 버린다. node: 그룹 안 단면이면 그 나무 노드(그 안쪽만 자름), 모형·축 단면이면 -1 */
export interface MeshCut {
  normal: [number, number, number];
  offset: number;
  node: number;
}

/** 삼각형 파일 결과. STL·OBJ 좌표는 늘 mm, GLB는 m(장면 단위에서 바꾼다 — SketchUp 내부 단위는 인치) */
export interface MeshResult {
  /** STL·OBJ·GLB 바이트(이전된다). 넣을 삼각형이 없으면 빈 버퍼 */
  data: ArrayBuffer;
  /** 넣은 삼각형 수(0이면 바꿀 면이 없다 — 아래 unsupported·empty가 없으면 보이는 면이 없는 것) */
  triangles: number;
  /** 넣은 그물 수(OBJ의 o 묶음 수 — 재질·태그마다) */
  meshes: number;
  /** 모형 단위 설정(해석기 meta.lengthUnit — mm·cm·m·inch·ft·yd). 모르면 없다 */
  modelUnit?: string;
  /** 아직 읽지 못하는 옛 판(앱 열기와 같은 알림 — worker/notice.ts unsupportedNotice) */
  unsupported?: ParseNotice;
  /** 그릴 것이 없는 장면(앱 열기와 같은 알림 — worker/notice.ts emptySceneNotice) */
  empty?: EmptyNotice;
  /** 일부만 읽었거나 고쳐 읽은 파일·한도에 걸린 모형(앱이 열며 띄우는 경고와 같은 알림 — worker/notice.ts damageNotice). 결과는 그대로 만든다 */
  notice?: ParseNotice;
  /**
   * 525차: 해석기 경고 줄(앱 열기 정보 탭 경고 칸과 같은 글·같은 warningParts 꼴 — 정의를 찾지 못해 건너뛴 인스턴스 등). 위 notice 글에 이미 든 줄은 뺀다. 없으면 없다
   */
  warnings?: Mixed[];
  /** 547차: 파일에서 숨겨 두어(태그·개체·형상) 넣지 않은 삼각형 수(보이는 그림은 세지 않는다). 없으면 없다 */
  hidden?: number;
  /** 558차: GLB의 원근 무늬(사진 맞춤)가 꼭짓점 사이에서 휜다. 560차: 삼각형을 나눠도 다 펴지 못한 때만(convert/bend.ts). 없으면 없다 */
  bent?: boolean;
  /** 559차: GLB에 넣은 모서리 선분 수(범위에 모서리가 있을 때만) */
  segments?: number;
  /** 560차: 단면으로 잘랐지만 닫힌 입체가 아니라 자른 자리를 막지 않은 그룹·컴포넌트 수. 없으면 없다 */
  open?: number;
  /** 562차: 윤곽(DXF)의 셈, 만들지 못했으면 그 까닭(data는 빈 버퍼) */
  outline?: OutlineInfo | OutlineFail;
  /** 563차: 판 부품 목록(그룹 나무가 없는 아주 큰 모형이면 'none') */
  plates?: PlateList | 'none';
  /** 565차: 목록의 줄마다의 윤곽(재단 배치 DXF) */
  shapes?: PlateLoop[][];
  /** 594차: 목록의 줄마다의 지문(부품 번호를 이어 갈 때) */
  prints?: PartPrints;
  /** 597차: 어느 묶음을 철물 하나로 셀지 고르는 데 드는 것 */
  goods?: PlateGoods;
  /** 611차: 줄마다, 놓인 판마다의 자세 */
  lays?: PlateLay[][];
  /** 614차: 치수를 바꾼 가구 */
  sized?: SizeMade;
  /** 634차: 줄의 폭을 나눈 것 */
  rowed?: RowReport;
  /** 636차: 앞판의 줄과 틈을 맞춘 것 */
  faced?: FaceReport;
  /** 638차: 장 안의 선반 · 서랍 · 칸막이를 읽거나 바꾼 답 */
  insided?: InsideReport;
  /** 635차: SketchUp으로 되돌려 줄 파일(data)의 셈 */
  back?: BackReport;
  /** 616차: 뚫지 못한 구멍들(지은 장면은 made) */
  /** kept(617차): 모양이 복잡해 깎지 못한 상판(trims의 몇째). bevels: 줄마다 눕혀 켠 변(도면의 왼쪽 · 오른쪽 · 위쪽 · 아래쪽)과 각(도) */
  /** whole(618차): 기둥만큼 따내지 못한 판(notches의 몇째). unsplit(627차): 나누지 못한 판(splits의 몇째) */
  fitted?: { stops: FitStop[]; unsplit?: number[]; whole?: { notch: number; why: FitStop['why'] }[]; kept?: number[]; bevels?: { row: number; side: 0 | 1 | 2 | 3; deg: number }[] };
  /** 617차: 보관할 꼴로 옮긴 가구, 장들로 지은 답 */
  cab?: CabBody;
  run?: RunMade;
  /** 615차: 마감을 바꾼 장면 */
  made?: MadeScene;
  /** 572차: 앞 판의 부품과 견준 것. 앞 판을 읽지 못했으면 그 알림만 */
  versus?: PlateVersus | { refused: ParseNotice };
}

/**
 * 561차: 앞 판과 견주기 요청 — file(앞 판)과 now(지금 문서의 파일)를 차례로 중간 모형까지만 읽어 워커 안에서 견준다(src/compare.ts).
 * 지금 문서의 장면·카메라·고른 것은 건드리지 않는다
 */
export interface CompareRequest {
  id: number;
  type: 'compare';
  name: string;
  file: Blob;
  now: Blob;
  nowName: string;
}
/** 견준 결과. 한쪽을 견줄 수 없으면(SketchUp 파일이 아님·옛 판·빈 모형) 앱 열기와 같은 알림만 */
export type CompareAnswer = { refused: ParseNotice } | CmpResult;

export type ParseResponse =
  | { id: number; type: 'progress'; fraction: number; stage: string }
  /** separatePrint: 이 결과의 지문은 해석 워커가 보내지 않는다(큰 모형 — 화면이 해석 워커를 끝내고 지문 워커에 묻는다, 34차) */
  | { id: number; type: 'done'; result: ParseResult; separatePrint?: boolean }
  | { id: number; type: 'error'; message: string }
  /** 결과(done) 뒤: 파일 내용 SHA-256 32바이트(못 구하면 null) */
  | { id: number; type: 'print'; digest: ArrayBuffer | null }
  /** 삼각형 파일(MeshRequest의 대답 — 지문은 뒤따르지 않는다) */
  | { id: number; type: 'mesh'; result: MeshResult }
  /** 561차: 앞 판과 견주기(CompareRequest의 대답 — 지문은 뒤따르지 않는다) */
  | { id: number; type: 'compare'; result: CompareAnswer };

export interface ParseResult {
  scene: Scene3d;
  /** 해석 시간(ms) */
  ms: number;
  /** 꾸러미 안 그림(워커가 꺼낸 바이트 — 화면이 Blob 주소로 바꾼다) */
  images?: SkpImages;
  /** 파일 내용 SHA-256 32바이트(손님이 붙인다 — 워커가 결과 뒤에 보낸다, 못 구하면 null) */
  print?: Promise<ArrayBuffer | null>;
  /** 273차: 화면이 이 결과를 보이지 않고 버리면 부른다 — 지문을 구하지 않는다(지문 워커를 끝내고 print는 null, 손님이 붙인다) */
  dropPrint?: () => void;
  /** 큰 모형이라 워커가 법선·무늬 좌표를 줄였으면 그 셈(worker/pack.ts — 28차) */
  packed?: PackStats;
  /** 일부만 읽었거나(고쳐 읽었거나) 한도에 걸린 파일의 알림(worker/notice.ts — 41차, 글을 첫 화면 JS에 두지 않으려고 워커가 만든다) */
  notice?: ParseNotice;
  /**
   * 그릴 것이 없는 장면이면 그 알림(53차 — worker/notice.ts emptySceneNotice, 같은 까닭으로 워커가 만든다).
   * 311차: 그릴 것이 모두 숨긴 형상이면 그 안내(hiddenOnlyNotice — 화면은 문서를 연 뒤 손상 알림이 없을 때 띄운다)
   */
  empty?: EmptyNotice;
  /** 아직 읽지 못하는 옛 판이면 그 알림(62차 — worker/notice.ts unsupportedNotice, 같은 까닭으로 워커가 만든다. 화면은 장면을 보이지 않는다) */
  unsupported?: ParseNotice;
  /** 앞부분만 넘긴 아주 긴 속성 글 값의 원래 글(47차 — worker/attrlong.ts, 펼칠 때 app/attrview.ts가 잘라 읽는다) */
  attrLong?: AttrLong;
}

/** 속성 글 값이 이보다 길면(자) 장면 정보에는 앞부분만 넘긴다(47차 — 표본 값의 99%는 1,000자 아래, 화면은 2,000자에서 자른다) */
export const ATTR_LONG_CHARS = 4000;
/** 넘기는 앞부분(자): 화면이 자르는 2,000자(entity.ts ATTR_VALUE_CHARS)보다 한 자 길게 — 화면 글이 예전과 같고 "…"도 붙는다 */
export const ATTR_HEAD_CHARS = 2001;

/** 긴 값 하나의 자리: meta.attributes[i][d][k]의 원래 글이 blob의 at부터 bytes바이트(UTF-8, 글자 수 chars) */
export interface AttrLongRef {
  i: number;
  d: string;
  k: string;
  at: number;
  bytes: number;
  chars: number;
}

export interface AttrLong {
  blob: Blob;
  refs: AttrLongRef[];
}

/** 열고 나서 보일 알림(경고 띠의 제목·글). 53차: 파일 이름·꾸러미 항목 이름은 파일 글 자리로(filetext.ts — 화면이 mixNodes로 옮긴다) */
export interface ParseNotice {
  title: Mixed;
  text: Mixed;
}

/** 그릴 것이 없는 장면의 알림(53차 — 해석 워커가 만든다, worker/notice.ts emptySceneNotice) */
export interface EmptyNotice extends ParseNotice {
  kind: 'error' | 'info';
}

/**
 * 값 안의 모든 ArrayBuffer(형식 배열의 버퍼 포함)와 ImageBitmap을 한 번씩 모은다 — postMessage 이전 목록.
 * 일반 객체·배열·Map·Set을 따라 들어가고, 같은 객체는 한 번만 본다. SharedArrayBuffer는 넣지 않는다.
 */
export function collectTransfers(value: unknown): (ArrayBuffer | ImageBitmap)[] {
  const out = new Set<ArrayBuffer | ImageBitmap>();
  const seen = new Set<object>();
  const stack: unknown[] = [value];
  while (stack.length) {
    const v = stack.pop();
    if (v === null || typeof v !== 'object') continue;
    if (seen.has(v)) continue;
    seen.add(v);
    if (v instanceof ArrayBuffer) {
      if (v.byteLength > 0) out.add(v);
      continue;
    }
    if (typeof ImageBitmap !== 'undefined' && v instanceof ImageBitmap) {
      out.add(v);
      continue;
    }
    if (ArrayBuffer.isView(v)) {
      const b = v.buffer;
      if (b instanceof ArrayBuffer && b.byteLength > 0) out.add(b);
      continue;
    }
    if (Array.isArray(v)) {
      for (const x of v) if (x !== null && typeof x === 'object') stack.push(x);
      continue;
    }
    if (v instanceof Map) {
      for (const [k, x] of v) {
        stack.push(k);
        stack.push(x);
      }
      continue;
    }
    if (v instanceof Set) {
      for (const x of v) stack.push(x);
      continue;
    }
    for (const x of Object.values(v)) if (x !== null && typeof x === 'object') stack.push(x);
  }
  return [...out];
}

/** 나눠 올리기 기준: 삼각형+선분 수 */
export const INCREMENTAL_PRIMS = 1_000_000;
/** 나눠 올리기 기준: 그물·선 묶음 수 */
export const INCREMENTAL_ITEMS = 1500;

/**
 * GPU에 나눠 올릴 만큼 큰 장면인지(작은 모형은 지금처럼 한 번에). 화면은 이 기준으로 나눠 올리고 놓으며(app.ts setDoc — 27차),
 * 해석 워커는 같은 기준으로 법선·무늬 좌표를 줄여 넘긴다(worker/pack.ts — 28차)
 */
export function isBigScene(d: { scene: Pick<Scene3d, 'meshes' | 'lines'> }): boolean {
  const s = d.scene;
  if (s.meshes.length + s.lines.length >= INCREMENTAL_ITEMS) return true;
  let prims = 0;
  for (const m of s.meshes) prims += (m.indices ? m.indices.length : m.positions.length / 3) / 3;
  for (const l of s.lines) prims += l.positions.length / 6;
  return prims >= INCREMENTAL_PRIMS;
}

/** 장면에 그릴 것이 있는지(그물·선분·점) */
export function sceneHasGeometry(s: Scene3d): boolean {
  return (
    s.meshes.some((m) => m.positions.length >= 9) ||
    s.lines.some((l) => l.positions.length >= 6) ||
    (s.points ?? []).some((p) => p.positions.length >= 3)
  );
}

/** 오류 값 → 사람이 읽는 글 */
export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message || e.name;
  return String(e);
}
