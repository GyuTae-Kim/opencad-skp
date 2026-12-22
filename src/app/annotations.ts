/**
 * 문자·치수 라벨 덧그림: 해석기가 meta.texts·meta.dimensions에 적은 글을 3D 보기 위 DOM 글로 그린다(덧그림 층 Overlay의 'annotations').
 * 지시선·치수선·연장선은 해석기가 장면 선(LineSet3d, meta.annotationItems)으로 이미 그리므로 여기서는 글만 그린다.
 *
 * - 자리: 지시선 글은 글 자리(textPoint) — 지시선 붙는 점의 반대쪽 옆에 3px 띄워 둔다(SketchUp처럼), 지시선이 없는 글은 그 점 가운데,
 *   화면 고정 글은 화면 비율 자리(왼쪽 위 기준), 치수 글은 글 자리 가운데. 치수 글이 선에 맞춰 놓이면(alignedText) 치수선 방향으로
 *   돌리되 아래·오른쪽에서 읽히게 한다(세로는 위로 읽는다).
 * - 글: 치수 글이 비었거나 '<>'가 들어 있으면 잰 값을 모형 단위 글로 채운다. 515차: 글 길이로 자르지 않는다(전에는 2,000자에서 「…」를 붙여 그 뒤는
 *   라벨·그림 저장 어디에도 없었다 — 문자는 고를 수 없어 다른 칸에도 없음). 상자 어림(estimateEm)은 자료를 받을 때 한 번(글 길이에 비례), 한 그림 배치는 글 길이와 상관없다.
 * - 글꼴: 화면 크기 글은 pointSize pt × 96/72 px(Windows SketchUp 규칙 — 파일 글꼴이 Windows 글꼴이라 비공개 참조 뷰어도 이것을 따른다),
 *   세계 크기 글(worldHeight)은 그 깊이에서 화소로 바꾼다 — 2px보다 작으면 숨기고 512px에서 자른다. 굵게·기울임·색도 파일을 따른다.
 * - 숨김: 화면 밖·눈 뒤, 끈 종류(글·치수), 숨긴 태그, 숨긴 노드(조상 포함은 부른 쪽 판정), 숨긴 것(hidden: true — 숨긴 형상·숨긴 개체 보기가 꺼졌을 때),
 *   단면에 잘린 쪽(글 자리 기준).
 * - 겹침: 우선순위(화면 고정 글 → 치수 → 문자, 같은 종류는 파일 차례)대로 놓으며, 앞서 놓인 라벨과 상자가 겹치는 라벨은
 *   숨기거나('hide', 기본) 흐리게('fade' — 흐린 라벨은 자리를 차지하지 않는다) 한다. 상자 크기는 글자 수로 어림한다(DOM을 재지 않는다).
 * - 많을 때: 한 번에 그리는 라벨은 LABEL_LIMIT(400)개까지, DOM 요소는 모아 두고 다시 쓴다(바뀐 속성만 쓴다).
 * - 가림(형상 뒤 글 숨기기): 카메라가 OCCLUSION_SETTLE_MS 멈추면 라벨 기준점(지시선 글은 붙는 점, 치수·지시선 없는 글은 글 자리)의
 *   화면 자리에서 부른 쪽의 가림 판정(코어 고르기 — 단면에 잘린 쪽·숨긴 항목은 고르지 않는다)으로 형상에 가린 라벨을 숨긴다.
 *   움직이는 동안은 앞의 판정을 쓰고(참조 뷰어처럼 멈춘 뒤 CPU 광선), 화면 고정 글은 가리지 않는다. 한 번에 OCCLUSION_LIMIT개까지 판정한다.
 * 규칙은 참조 뷰어의 문자·치수 라벨 코드에서 옮겼다.
 * 주석 선분(치수선·지시선·단면 기호)의 숨긴 노드 구간(annotationHiddenRanges)과 장면을 고를 때 숨긴 노드 바꾸기(applySceneHidden —
 * 장면이 숨기는 맨 위 주석 묶음)도 여기 둔다(70차 — 코어 입구와 함께 받는 조각이라 첫 화면 조각에 싣지 않는다).
 * 107차: 같은 까닭으로 장면을 고를 때 그리기 축 바꾸기(applyScene)와 코어 격자 축선을 그리기 축 자리에 두기(showDrawAxes — 코어 0.101.0 setAxesFrame)도 여기 둔다.
 * 113차: 축선의 SketchUp 모양(음의 쪽 점선·파랑 Z·격자 없는 축선 — 코어 0.108.0 setAxesStyle)과 좌표축 버튼 몫(showAxes)도 여기 둔다.
 * 114차: 스타일의 축 보이기(style.axes — DisplaySketchAxes)를 좌표축 상태로 — 문서를 열 때 문서 스타일(showDocAxes), 장면을 고를 때 그 장면 스타일(applyScene).
 * 117차: 좌표축이 꺼져 있으면 격자가 보여도 장면 안 축선 없음(코어 0.113.0 축선 모양 칸 hidden — showAxesStyle).
 */
import type { IndexRange, Viewer3d } from 'opencad-viewer3d';
import { projectToScreen, worldPerPixel, type ViewFrame } from 'opencad-viewer3d/camera';
import type { SkpAxesMeta, SkpDimensionMeta, SkpFontMeta, SkpPageMeta, Vec3 } from '../meta';
import { nodeHiddenByUser, whyShown, type SkpDoc } from './doc';
import type { Overlay } from './overlay';
import { DEFAULT_UNITS, formatLength, mmPerSceneUnit, type UnitsDisplay } from './units';

// 508차: 꺼진 태그를 단 그룹의 안쪽 숨기기도 이 조각과 함께(뷰어가 있어야 쓴다 — 첫 화면에 싣지 않게)
export { nodeEmpty, tagHiddenNodes, tagsHiding } from './tagnodes';

/** 덧그림 층 열쇠 */
export const ANNOTATIONS_KEY = 'annotations';
/** 한 번에 그리는 라벨 수 */
export const LABEL_LIMIT = 400;
/** 화면 크기 글: pt당 CSS 화소(Windows 100 %) */
export const SCREEN_PX_PER_PT = 96 / 72;
/** 크기가 없는 글꼴의 pt(SketchUp 기본 글 크기) */
export const DEFAULT_TEXT_PT = 12;
/** 글꼴이 없는 라벨의 글 크기(px) */
export const DEFAULT_LABEL_PX = 12;
/** 라벨 글 크기 상한(px) — 이상한 크기나 세계 크기 글 안에 들어간 카메라 */
export const MAX_LABEL_PX = 512;
/** 세계 크기 글이 이보다 작게 보이면 그리지 않는다(px) */
export const WORLD_TEXT_MIN_PX = 2;
/** 지시선 끝에서 글까지(px) */
export const LEADER_GAP_PX = 3;
/** 라벨을 화면 가장자리 안에 둘 여유(px) */
export const EDGE_MARGIN_PX = 2;
/** 이보다 밝은 글(상대 휘도)은 어두운 테두리(.is-light) */
export const LIGHT_INK = 0.6;
/** 카메라가 이만큼 멈춘 뒤 가림을 판정한다(ms) */
export const OCCLUSION_SETTLE_MS = 160;
/** 한 번에 가림을 판정할 라벨 수(화면 안 후보 차례대로) */
export const OCCLUSION_LIMIT = 2000;

/**
 * 가림 판정: 라벨 기준점 p(세계)와 그 화면 자리(x, y) → 형상에 가렸으면 true. 부른 쪽이 코어 고르기로 판정한다
 * (ViewFrame은 깊이 비교용 — occludedBy 참고)
 */
export type OcclusionTest = (p: Vec3, x: number, y: number, f: ViewFrame) => boolean;

/** 시선 방향 깊이(눈 앞이 +) */
export function viewDepthOf(f: Pick<ViewFrame, 'eye' | 'basis'>, p: readonly number[]): number {
  const b = f.basis.back;
  return -((p[0]! - f.eye[0]) * b[0] + (p[1]! - f.eye[1]) * b[1] + (p[2]! - f.eye[2]) * b[2]);
}

/**
 * 고른 점 hit(세계)이 라벨 기준점 p보다 시선 방향으로 tol보다 앞에 있으면 가렸다. tol은 기준점 깊이의 0.5 %와 abs 중 큰 것 —
 * 면 위에 붙은 지시선 점은 그 면을 고르므로(같은 깊이) 가리지 않는다
 */
export function occludedBy(f: Pick<ViewFrame, 'eye' | 'basis'>, p: readonly number[], hit: readonly number[], abs = 0): boolean {
  const dp = viewDepthOf(f, p);
  const dh = viewDepthOf(f, hit);
  const tol = Math.max(abs, Math.abs(dp) * 0.005);
  return dh < dp - tol;
}

/** 카메라·크기가 같은지 가리는 열쇠 */
export function frameKey(f: Pick<ViewFrame, 'eye' | 'basis' | 'width' | 'height' | 'projection' | 'pixelPerDepth' | 'pixelConst'>): string {
  const r = (v: number): string => (Number.isFinite(v) ? v.toPrecision(7) : 'x');
  // 267차: 눈 자리는 15자리 — 7자리는 원점에서 아주 먼 모형(1e10 mm)에서 1~10 m 안의 옮김을 같은 보기로 보아 가림을 다시 판정하지 않았다
  const e = (v: number): string => (Number.isFinite(v) ? v.toPrecision(15) : 'x');
  return [f.width, f.height, f.projection, ...f.eye.map(e), ...f.basis.back.map(r), ...f.basis.up.map(r), r(f.pixelPerDepth), r(f.pixelConst)].join(',');
}
/** 라벨 상자 안쪽 여백(px, 어림 크기에 더한다 — CSS padding 1px 2px와 맞춘다) */
const PAD_X = 4;
const PAD_Y = 2;
const LINE_EM = 1.2;

/** 518차: 'section' = 단면 기호 글(meta.sectionPlanes symbol — 단면 기호 보이기로 켜고 끈다) */
export type LabelKind = 'text' | 'screen' | 'dim' | 'section';
/** 자리 기준점에 대한 라벨 상자 자리 */
export type LabelAlign = 'center' | 'right' | 'left' | 'above' | 'below' | 'topLeft';

/** 그리기 준비를 마친 라벨 하나(setData 때 한 번 만든다) */
export interface AnnotationItem {
  kind: LabelKind;
  text: string;
  /** 글 자리(세계). 화면 고정 글은 null */
  at: Vec3 | null;
  /** 지시선이 붙는 점(지시선 글만) */
  anchor: Vec3 | null;
  /** 화면 고정 글: 화면 비율 0~1(왼쪽 위 원점) */
  screen: [number, number] | null;
  /** 글을 맞출 치수선 방향(세계 단위, alignedText 치수만) */
  dir: Vec3 | null;
  /** 552차: 치수선 위에 놓는 글(meta.dimensions[].textAbove) */
  above?: boolean;
  /** 553차: 잰 것에서 먼 쪽(세계 단위, meta.dimensions[].textOut) — 화면에서 그쪽인 글의 위나 아래로 놓는다 */
  out?: Vec3;
  /** 553차: 글 자리를 지나는 치수선(세계 단위 방향과 그 반대쪽·그쪽으로 남은 길이, 장면 단위) — 글 자리에서 선을 끊는다. ahead가 0이면 선 끝(글을 끝 너머에) */
  run?: { dir: Vec3; back: number; ahead: number };
  tag: string;
  /** 숨은 까닭(552차 — doc.ts whyShown, 0 = 보임) */
  why: number;
  node: number;
  /** 화면 크기 글(px). null = 기본 크기 */
  px: number | null;
  /** 세계 크기 글 높이(장면 단위). null = 화면 크기 */
  worldHeight: number | null;
  /** CSS font-family('' = 기본) */
  family: string;
  bold: boolean;
  italic: boolean;
  /** CSS 색('' = 기본) */
  color: string;
  /** 밝은 글(어두운 테두리가 필요) */
  light: boolean;
  /** 1px 글꼴에서 어림한 글 크기 [가로, 세로](px) */
  em: [number, number];
}

export interface AnnotationFilter {
  /** 문자(글·화면 고정 글) 보이기 */
  texts: boolean;
  /** 치수 글 보이기 */
  dimensions: boolean;
  /** 518차: 단면 기호 글 보이기(단면 기호 보이기와 같은 칸 — 없으면 보임) */
  sectionPlanes?: boolean;
  hiddenTags: ReadonlySet<string>;
  /** 노드(−1 = 모형 바로 아래)가 (조상 포함) 숨겨졌는지 — 부른 쪽이 판정한다 */
  isNodeHidden: ((node: number) => boolean) | null;
  /** 숨긴 형상 보기(hidden: true인 것도 그린다) */
  showHidden: boolean;
  /** 552차: 숨긴 개체 보기(숨긴 그룹·컴포넌트 안의 것) */
  showHiddenObjects?: boolean;
  /** 단면(코어 setSection 꼴: normal·p > offset 쪽이 잘린다). null = 없음 */
  section: { normal: readonly number[]; offset: number } | null;
  /**
   * 여러 단면(있으면 section 대신): 모두의 남는 쪽만. scope가 있으면 그 노드 안 라벨만 자른다(그룹 안 단면 — 라벨의 node로 판정)
   */
  sections?: { normal: readonly number[]; offset: number; scope?: ((node: number) => boolean) | null }[];
}

export interface LayoutOptions {
  /** 한 번에 그릴 라벨 수 */
  limit?: number;
  /** 겹친 라벨: 'hide' = 숨김(기본), 'fade' = 흐리게(.is-crowded), 'off' = 그대로 */
  crowd?: 'hide' | 'fade' | 'off';
  /** 화면 크기 글 상한(px, 좁은 화면에서 줄일 때) */
  maxScreenPx?: number;
  /** 글꼴이 없는 라벨의 글 크기(px) */
  defaultPx?: number;
  /** 298차: 브라우저 최소 글꼴 크기(px — 그보다 작은 글은 그 크기로 그려진다. 0·없음 = 설정 없음) */
  minPx?: number;
}

/** 놓은 라벨 하나 */
export interface Placement {
  /** items 차례 */
  item: number;
  /** 기준점(화면 CSS 화소, 가장자리 안으로 옮긴 뒤) */
  x: number;
  y: number;
  align: LabelAlign;
  /** 돌림(CSS 각도, 시계 방향) */
  angle: number;
  /** 글 크기(px) */
  px: number;
  /** 어림 상자(돌린 뒤의 둘레 상자, 왼쪽 위 기준) */
  box: { x: number; y: number; w: number; h: number };
  /** 겹쳐 흐리게 그리는지('fade') */
  crowded: boolean;
  /** 553차: 글 자리에서 치수선을 끊는 토막(라벨 가운데 기준, 라벨과 함께 돈다 — 가운데 자리·길이·각도). 선 위에 놓인 글만 */
  gap?: LineGap;
}

/** 치수선을 끊는 토막: 라벨 가운데에서 잰 자리(CSS 화소)·길이·라벨에 대한 각도(도) */
export interface LineGap {
  x: number;
  y: number;
  w: number;
  angle: number;
  /** 554차: 선 바로 옆 3D 그림의 색(선 방향 차례 — stripTints). 아직 고르지 않았으면 없다(바탕 색·글 테 색으로 그린다) */
  tint?: string[];
}

/** 글 상자 밖으로 더 끊는 길이·선 끝에 남기는 길이(끝 표시 자리 — dimmarks.ts MARK_PX) */
const GAP_PAD_PX = 2;
const GAP_END_PX = 10;
/** 554차: 치수선 아래에 놓는 글을 더 내리는 길이(글 크기의 배수) — 글 상자의 윗변은 글자에 바짝 붙어, 전에는 선 위의 글과 달리 글자 머리가 선에 닿았다 */
const BELOW_EM = 0.2;

export const DEFAULT_FILTER: Readonly<AnnotationFilter> = Object.freeze({
  texts: true,
  dimensions: true,
  hiddenTags: new Set<string>(),
  isNodeHidden: null,
  showHidden: false,
  section: null,
});

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

function vec3(v: unknown): Vec3 | null {
  if (!Array.isArray(v) || v.length < 3) return null;
  const [x, y, z] = v as unknown[];
  return isNum(x) && isNum(y) && isNum(z) ? [x, y, z] : null;
}

// ───────────────────────── 글꼴·색(순수) ─────────────────────────

/** 파일 글꼴(모르는 꼴이어도 안전하게) → 글꼴. 객체가 아니면 null */
export function readFont(v: unknown): SkpFontMeta | null {
  const o = obj(v);
  if (!o) return null;
  const f: SkpFontMeta = { face: typeof o.face === 'string' ? o.face : '', bold: o.bold === true, italic: o.italic === true };
  if (isNum(o.pointSize) && o.pointSize > 0 && o.pointSize <= 10000) f.pointSize = o.pointSize;
  if (isNum(o.worldHeight) && o.worldHeight > 0) f.worldHeight = o.worldHeight;
  return f;
}

/**
 * 글꼴 이름 → CSS font-family(이름을 깨끗이 해 따옴표로 감싸고 앱 글꼴 목록을 뒤에). 이름이 없으면 ''.
 * 64자는 깨진 파일 보호(536차 — 해석기는 이름을 자르지 않으므로 라벨마다 style에 넣는 글을 여기서 지킨다): 실제 글꼴 이름은 Windows LOGFONT
 * lfFaceName 31자 안이고 실제 파일 훑기의 라벨 글꼴 이름은 가장 길어도 19자라 닿지 않는다. 그림 저장은 끝의 var(--font)를 바꿔 쓴다(exportimage.ts labelOps)
 */
export function fontFamilyCss(face: unknown): string {
  const name = String(face ?? '')
    .replace(/[\u0000-\u001f\u007f"'\\;{}<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
  return name ? `"${name}", var(--font)` : '';
}

/** 화면 크기 글의 px(글꼴이 없으면 null = 기본 크기, 크기가 없으면 12pt) */
export function screenFontPx(font: SkpFontMeta | null): number | null {
  if (!font) return null;
  return Math.min(MAX_LABEL_PX, (font.pointSize ?? DEFAULT_TEXT_PT) * SCREEN_PX_PER_PT);
}

/** 0~1 RGB → CSS 색(꼴이 아니면 '') */
export function annotationColor(c: unknown): string {
  const v = vec3(c);
  if (!v) return '';
  const b = v.map((x) => Math.round(Math.min(1, Math.max(0, x)) * 255));
  return `rgb(${b[0]}, ${b[1]}, ${b[2]})`;
}

/** 밝은 글인지(상대 휘도 > LIGHT_INK — 어두운 테두리가 필요) */
export function isLightInk(c: unknown): boolean {
  const v = vec3(c);
  if (!v) return false;
  const lin = (x: number): number => {
    const s = Math.min(1, Math.max(0, x));
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(v[0]) + 0.7152 * lin(v[1]) + 0.0722 * lin(v[2]) > LIGHT_INK;
}

/** 넓은 글자(한글·한자·가나·전각) */
function wideChar(c: number): boolean {
  return (
    (c >= 0x1100 && c <= 0x115f) ||
    (c >= 0x2e80 && c <= 0xa4cf) ||
    (c >= 0xac00 && c <= 0xd7a3) ||
    (c >= 0xf900 && c <= 0xfaff) ||
    (c >= 0xfe30 && c <= 0xfe4f) ||
    (c >= 0xff00 && c <= 0xff60) ||
    (c >= 0xffe0 && c <= 0xffe6) ||
    c >= 0x1f300
  );
}

/** 글 → 1px 글꼴에서의 어림 크기 [가로, 세로](줄은 '\n', 넓은 글자 1em, 빈칸 0.28em, 대문자 0.65em, 그 밖 0.55em) */
export function estimateEm(text: string): [number, number] {
  const lines = text.split('\n');
  let wMax = 0;
  for (const line of lines) {
    let w = 0;
    for (const ch of line) {
      const c = ch.codePointAt(0)!;
      if (c === 9) w += 2;
      else if (c < 0x20) continue;
      else if (c === 0x20) w += 0.28;
      else if (wideChar(c)) w += 1;
      else if (c >= 0x41 && c <= 0x5a) w += 0.65;
      else w += 0.55;
    }
    wMax = Math.max(wMax, w);
  }
  return [wMax, lines.length * LINE_EM];
}

/** 선 (x0, y0) → (x1, y1)을 따라 놓을 글의 CSS 각도(시계 방향): 아래·오른쪽에서 읽히게 — 가로 0°, 세로 −90°(위로 읽음) */
export function readableAngle(x0: number, y0: number, x1: number, y1: number): number {
  let a = (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI;
  if (a > 90) a -= 180;
  if (a <= -90) a += 180;
  if (a > 80) a -= 180;
  return a;
}

// ───────────────────────── 글 만들기(순수) ─────────────────────────

/** 파일 글이 비었을 때 앞에 붙이는 말(SketchUp 반지름·지름 치수 꼴 — 파일 글이 있으면 쓰지 않는다) */
const DIM_PREFIX: Record<SkpDimensionMeta['kind'], string> = { linear: '', radial: 'R', diameter: 'DIA ' };

/**
 * 치수 글: 파일 글이 비었으면 잰 값(모형 단위), '<>'가 있으면 그 자리를 잰 값으로 채운다. 그 밖에는 파일 글 그대로.
 * 553차: 빈칸만 적은 글도 파일 글 그대로다(글만 감추고 선은 남기는 데 쓰는 꼴 — 전에는 잰 값으로 채워 감춘 글이 보였다).
 * value는 장면 단위, mmPerUnit은 장면 한 단위의 mm.
 */
export function dimensionText(d: Partial<Pick<SkpDimensionMeta, 'kind' | 'text' | 'value'>>, units: UnitsDisplay = DEFAULT_UNITS, mmPerUnit = 1): string {
  const raw = typeof d.text === 'string' ? d.text : '';
  const value = isNum(d.value) ? formatLength(Math.abs(d.value) * mmPerUnit, units) : '';
  if (!raw) return value ? `${DIM_PREFIX[d.kind ?? 'linear'] ?? ''}${value}` : '';
  if (raw.includes('<>')) return raw.split('<>').join(value);
  return raw;
}

function baseItem(o: Record<string, unknown>, kind: LabelKind, text: string): AnnotationItem {
  const font = readFont(o.font);
  return {
    kind,
    text,
    at: null,
    anchor: null,
    screen: null,
    dir: null,
    tag: typeof o.tag === 'string' ? o.tag : '',
    why: o.hidden === true ? (isNum(o.hiddenWhy) ? o.hiddenWhy : 1) : 0,
    node: Number.isInteger(o.node) ? (o.node as number) : -1,
    px: screenFontPx(font),
    worldHeight: kind !== 'screen' && font?.worldHeight ? font.worldHeight : null,
    family: fontFamilyCss(font?.face),
    bold: font?.bold === true,
    italic: font?.italic === true,
    color: annotationColor(o.color),
    light: isLightInk(o.color),
    em: estimateEm(text),
  };
}

/** meta.texts → 라벨(글이 비었거나 자리가 없는 것은 뺀다) */
export function prepareTexts(texts: readonly unknown[] | null | undefined): AnnotationItem[] {
  const out: AnnotationItem[] = [];
  for (const raw of texts ?? []) {
    const o = obj(raw);
    if (!o || typeof o.text !== 'string' || !o.text.trim()) continue;
    const text = o.text.replace(/\r\n?/g, '\n');
    const point = vec3(o.point);
    const textPoint = vec3(o.textPoint);
    if (!point && !textPoint) {
      const s = Array.isArray(o.screen) && isNum(o.screen[0]) && isNum(o.screen[1]) ? ([o.screen[0], o.screen[1]] as [number, number]) : null;
      if (!s) continue;
      out.push({ ...baseItem(o, 'screen', text), screen: s });
      continue;
    }
    const item = baseItem(o, 'text', text);
    item.at = textPoint ?? point;
    // 지시선이 보이는 글만 붙는 점의 반대쪽 옆에 둔다
    if (o.leaderType !== 'none' && point && textPoint && (point[0] !== textPoint[0] || point[1] !== textPoint[1] || point[2] !== textPoint[2])) item.anchor = point;
    out.push(item);
  }
  return out;
}

/** meta.dimensions → 라벨(글 자리가 없거나 글이 비는 것은 뺀다) */
export function prepareDimensions(dims: readonly unknown[] | null | undefined, units: UnitsDisplay = DEFAULT_UNITS, mmPerUnit = 1): AnnotationItem[] {
  const out: AnnotationItem[] = [];
  for (const raw of dims ?? []) {
    const o = obj(raw);
    const at = o ? vec3(o.textPoint) : null;
    if (!o || !at) continue;
    const kind = o.kind === 'radial' || o.kind === 'diameter' ? o.kind : 'linear';
    const text = dimensionText({ kind, text: typeof o.text === 'string' ? o.text : '', value: isNum(o.value) ? o.value : undefined }, units, mmPerUnit);
    if (!text.trim()) continue;
    const item = baseItem(o, 'dim', text);
    item.at = at;
    const d = vec3(o.direction);
    const l = d ? Math.hypot(d[0], d[1], d[2]) : 0;
    if (d && l > 0) {
      const dir: Vec3 = [d[0] / l, d[1] / l, d[2] / l];
      if (o.alignedText === true) {
        item.dir = dir;
        const away = vec3(o.textOut);
        if (o.textAbove === true) item.above = true;
        else if (away) item.out = away;
      }
      const span = Array.isArray(o.lineSpan) ? o.lineSpan : kind === 'linear' && isNum(o.value) ? [Math.abs(o.value) / 2, Math.abs(o.value) / 2] : null;
      if (span && isNum(span[0]) && isNum(span[1]) && span[0] >= 0 && span[1] >= 0 && span[0] + span[1] > 0) item.run = { dir, back: span[0], ahead: span[1] };
    }
    out.push(item);
  }
  return out;
}

/**
 * 518차: meta.sectionPlanes → 단면 기호 글 라벨(기호 글이 있고 자리 둘이 있는 단면만 — 자리마다 하나). 전에는 해석기가 기호를 읽기만 하고 화면 어디에도 없었다.
 * 글꼴·색은 파일에 없어 기본(화면 크기 글), 태그·숨김·노드는 그 단면 기호 선분과 같다
 */
export function prepareSections(planes: readonly unknown[] | null | undefined): AnnotationItem[] {
  const out: AnnotationItem[] = [];
  for (const raw of planes ?? []) {
    const o = obj(raw);
    if (!o || typeof o.symbol !== 'string' || !o.symbol.trim() || !Array.isArray(o.symbolAt)) continue;
    for (const p of o.symbolAt) {
      const at = vec3(p);
      if (!at) continue;
      const item = baseItem({ tag: o.tag, hidden: o.hidden, hiddenWhy: o.hiddenWhy, node: Number.isInteger(o.symbolNode) ? o.symbolNode : o.node }, 'section', o.symbol.trim());
      item.at = at;
      out.push(item);
    }
  }
  return out;
}

// ───────────────────────── 고르기·배치(순수) ─────────────────────────

const PRIORITY: Record<LabelKind, number> = { screen: 0, dim: 1, text: 2, section: 3 };

/** 거르기를 지난 라벨 차례(우선순위 → 파일 차례). 카메라와 상관없는 것만 본다 */
export function annotationCandidates(items: readonly AnnotationItem[], f: AnnotationFilter): number[] {
  const nodeMemo = new Map<number, boolean>();
  const nodeHidden = (n: number): boolean => {
    if (!f.isNodeHidden) return false;
    let v = nodeMemo.get(n);
    if (v === undefined) nodeMemo.set(n, (v = !!f.isNodeHidden(n)));
    return v;
  };
  const secs: NonNullable<AnnotationFilter['sections']> = f.sections ?? (f.section ? [f.section] : []);
  const out: number[] = [];
  items.forEach((it, i) => {
    if (it.kind === 'section' ? f.sectionPlanes === false : it.kind === 'dim' ? !f.dimensions : !f.texts) return;
    if (!whyShown(it.why, f.showHidden, !!f.showHiddenObjects)) return;
    if (f.hiddenTags.has(it.tag)) return;
    if (nodeHidden(it.node)) return;
    if (it.at)
      for (const sec of secs) {
        if (sec.scope && !sec.scope(it.node)) continue;
        const n = sec.normal;
        if (n[0]! * it.at[0] + n[1]! * it.at[1] + n[2]! * it.at[2] > sec.offset) return;
      }
    out.push(i);
  });
  return out.sort((a, b) => PRIORITY[items[a]!.kind] - PRIORITY[items[b]!.kind] || a - b);
}

/** 정렬별 상자 왼쪽 위의 기준점에 대한 자리(상자 가로 w, 세로 h) */
function alignOffset(align: LabelAlign, w: number, h: number): [number, number] {
  switch (align) {
    case 'right':
      return [0, -h / 2];
    case 'left':
      return [-w, -h / 2];
    case 'above':
      return [-w / 2, -h];
    case 'below':
      return [-w / 2, 0];
    case 'topLeft':
      return [0, 0];
    default:
      return [-w / 2, -h / 2];
  }
}

type Box = Placement['box'];
const overlaps = (a: Box, b: Box): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** 겹침 찾기용 화면 칸(CELL_PX 화소 칸마다 그 칸에 걸친 상자) — 후보가 아주 많아도 놓인 상자 전부와 견주지 않는다 */
const CELL_PX = 64;
class BoxGrid {
  private readonly cells = new Map<number, Box[]>();
  private readonly cols: number;
  private readonly rows: number;
  constructor(width: number, height: number) {
    this.cols = Math.max(1, Math.ceil(width / CELL_PX));
    this.rows = Math.max(1, Math.ceil(height / CELL_PX));
  }
  private each(b: Box, fn: (key: number) => boolean | void): boolean {
    const cx = (v: number): number => Math.min(this.cols - 1, Math.max(0, Math.floor(v / CELL_PX)));
    const cy = (v: number): number => Math.min(this.rows - 1, Math.max(0, Math.floor(v / CELL_PX)));
    const x1 = cx(b.x + b.w);
    const y1 = cy(b.y + b.h);
    for (let y = cy(b.y); y <= y1; y++) for (let x = cx(b.x); x <= x1; x++) if (fn(y * this.cols + x) === true) return true;
    return false;
  }
  hits(b: Box): boolean {
    return this.each(b, (key) => this.cells.get(key)?.some((o) => overlaps(b, o)) === true);
  }
  add(b: Box): void {
    this.each(b, (key) => {
      const list = this.cells.get(key);
      if (list) list.push(b);
      else this.cells.set(key, [b]);
    });
  }
}

/** 글 자리를 지나는 치수선의 화면 꼴: 방향(단위)과 뒤·앞으로 남은 화소. 화면에서 점으로 보이면(눈 쪽을 향한 선) null */
function screenRun(f: ViewFrame, at: Vec3, run: NonNullable<AnnotationItem['run']>, s: readonly number[]): { ux: number; uy: number; back: number; ahead: number } | null {
  const step = worldPerPixel(f, s[2]!) * 40;
  const go = (k: number): readonly number[] | null => projectToScreen(f, [at[0] + run.dir[0] * k, at[1] + run.dir[1] * k, at[2] + run.dir[2] * k]);
  // 글 자리에서 40화소 몫만큼 간 점으로 방향을 잡는다(앞쪽이 눈 뒤면 반대쪽)
  const p = go(step);
  const q = p ?? go(-step);
  if (!q) return null;
  const dx = (q[0]! - s[0]!) * (p ? 1 : -1);
  const dy = (q[1]! - s[1]!) * (p ? 1 : -1);
  const l = Math.hypot(dx, dy);
  if (!(l > 0.5) || !Number.isFinite(l)) return null;
  const px = (len: number): number => {
    if (!len) return 0;
    const e = go(len);
    return e ? Math.hypot(e[0]! - s[0]!, e[1]! - s[1]!) : Infinity;
  };
  return { ux: dx / l, uy: dy / l, back: px(-run.back), ahead: px(run.ahead) };
}

/** 글 상자(가로 w·세로 h, r만큼 돈, 가운데 cx·cy)를 지나는 치수선 토막. 선이 상자를 지나지 않거나 끊을 만큼 길지 않으면 null */
function gapOf(run: { ux: number; uy: number; back: number; ahead: number }, x: number, y: number, cx: number, cy: number, r: number, w: number, h: number): LineGap | null {
  const c = Math.cos(r);
  const s = Math.sin(r);
  // 라벨 안 좌표로(가운데 원점, 글 방향이 +x)
  const px = (x - cx) * c + (y - cy) * s;
  const py = -(x - cx) * s + (y - cy) * c;
  const ux = run.ux * c + run.uy * s;
  const uy = -run.ux * s + run.uy * c;
  let t0 = -Infinity;
  let t1 = Infinity;
  for (const [p, u, half] of [
    [px, ux, w / 2],
    [py, uy, h / 2],
  ] as const) {
    if (Math.abs(u) < 1e-6) {
      if (Math.abs(p) > half) return null;
      continue;
    }
    const a = (-half - p) / u;
    const b = (half - p) / u;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
  }
  if (!(t1 > t0)) return null;
  t0 = Math.max(t0 - GAP_PAD_PX, GAP_END_PX - run.back);
  t1 = Math.min(t1 + GAP_PAD_PX, run.ahead - GAP_END_PX);
  if (!(t1 - t0 >= 2)) return null;
  const m = (t0 + t1) / 2;
  // 각도는 −90° < a ≤ 90°(토막은 앞뒤가 없다)
  let a = (Math.atan2(uy, ux) * 180) / Math.PI;
  if (a > 90) a -= 180;
  else if (a <= -90) a += 180;
  return { x: px + ux * m, y: py + uy * m, w: t1 - t0, angle: a };
}

/** 토막 색을 고르는 자리: 치수선에서 떨어진 거리(CSS 화소 — 1화소 선과 그 부드러운 가장자리를 지나지 않게)·줄 수와 선 방향으로 고르는 색 수 */
const TINT_OFF_PX = 4;
const TINT_ROWS = 3;
const TINT_STOPS = 5;
/** 무늬 그림이 풀리기를 기다려 다시 고르는 번 수 */
const TINT_TRIES = 20;

/** 토막 색을 고를 3D 그림(뷰어가 그대로 들어맞는다) */
export interface PictureSource {
  readonly canvas: HTMLCanvasElement;
  renderNow(): void;
  readonly stats: { readonly textures: { readonly count: number; readonly ready: number; readonly failed: number; readonly missing: number } };
}

/** 치수선을 끊는 토막의 화면 자리: 가운데(CSS 화소)·길이·각도(도, 시계 방향) */
export interface GapStrip {
  x: number;
  y: number;
  w: number;
  angle: number;
}

/** 라벨 배치의 끊는 토막 → 화면 자리(치수 글은 가운데 기준으로 놓이고 토막은 라벨과 함께 돈다) */
export function gapStrip(p: Placement, g: LineGap): GapStrip {
  const r = (p.angle * Math.PI) / 180;
  return { x: p.x + g.x * Math.cos(r) - g.y * Math.sin(r), y: p.y + g.x * Math.sin(r) + g.y * Math.cos(r), w: g.w, angle: p.angle + g.angle };
}

/** 한 번에 읽은 그림 조각(CSS 화소, RGBA) — x0·y0은 그 왼쪽 위의 화면 자리 */
export interface TintPixels {
  data: ArrayLike<number>;
  x0: number;
  y0: number;
  width: number;
  height: number;
}

/**
 * 554차: 그림에서 토막마다 치수선 바로 옆의 색을 선 방향으로 TINT_STOPS개 고른다(순수). 토막은 그 색으로 칠해 선만 끊긴 것처럼 보인다 —
 * 전에는 면이나 하늘 위 글 뒤에 바탕 색(흰) 띠가 그대로 보였다. 자리마다 가운데값을 써서 옆을 지나는 가는 선(모서리·격자·다른 치수선)은 섞이지 않는다.
 * 그림 밖이면 null, 비쳐 보이는 자리는 clear(투명 배경 그림 저장)일 때만 그 투명도로(아니면 null)
 */
export function stripTints(px: TintPixels, strips: readonly GapStrip[], clear = false): (string[] | null)[] {
  return strips.map((s) => {
    const r = (s.angle * Math.PI) / 180;
    const c = Math.cos(r);
    const n = Math.sin(r);
    const out: string[] = [];
    const step = s.w / (TINT_STOPS - 1);
    for (let k = 0; k < TINT_STOPS; k++) {
      const ch: number[][] = [[], [], [], []];
      const from = Math.max(-s.w / 2, -s.w / 2 + (k - 0.5) * step);
      const to = Math.min(s.w / 2, -s.w / 2 + (k + 0.5) * step);
      for (let u = from; u <= to; u++) {
        for (let q = 0; q < TINT_ROWS; q++) {
          const v = TINT_OFF_PX + q;
          const x = Math.floor(s.x + u * c - v * n) - px.x0;
          const y = Math.floor(s.y + u * n + v * c) - px.y0;
          if (!(x >= 0 && y >= 0 && x < px.width && y < px.height)) continue;
          for (let i = 0; i < 4; i++) ch[i]!.push(px.data[4 * (y * px.width + x) + i]!);
        }
      }
      if (!ch[0]!.length) return null;
      const [R, G, B, a] = ch.map((l) => l.sort((p, q) => p - q)[l.length >> 1]!);
      if (a! < 255 && !clear) return null;
      out.push(a! < 255 ? `rgba(${R}, ${G}, ${B}, ${Math.round((a! / 255) * 1000) / 1000})` : `rgb(${R}, ${G}, ${B})`);
    }
    return out;
  });
}

/** 방금 그린 그림 src(width × height CSS 화소로 펴서 본다)를 토막들을 담는 상자만큼 한 번 읽어 토막 색을 고른다. 읽지 못하면 모두 null */
export function pictureTints(src: HTMLCanvasElement, strips: readonly GapStrip[], width: number, height: number, clear = false): (string[] | null)[] {
  const none = strips.map(() => null);
  let x0 = width;
  let y0 = height;
  let x1 = 0;
  let y1 = 0;
  for (const s of strips) {
    const d = s.w / 2 + TINT_OFF_PX + TINT_ROWS;
    x0 = Math.min(x0, s.x - d);
    y0 = Math.min(y0, s.y - d);
    x1 = Math.max(x1, s.x + d);
    y1 = Math.max(y1, s.y + d);
  }
  x0 = Math.max(0, Math.floor(x0));
  y0 = Math.max(0, Math.floor(y0));
  const w = Math.min(Math.ceil(width), Math.ceil(x1)) - x0;
  const h = Math.min(Math.ceil(height), Math.ceil(y1)) - y0;
  if (!(w > 0 && h > 0)) return none;
  try {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    if (!g) return none;
    g.drawImage(src, -x0, -y0, width, height);
    return stripTints({ data: g.getImageData(0, 0, w, h).data, x0, y0, width: w, height: h }, strips, clear);
  } catch {
    // 그림을 읽지 못하면 바탕 색 그대로
    return none;
  }
}

/**
 * 라벨 배치: 후보 차례대로 화면 자리·글 크기·돌림·어림 상자를 정하고, 앞서 놓인 라벨과 겹치면 숨기거나 흐리게 한다.
 * 화면 밖·눈 뒤·너무 작은 세계 크기 글은 놓지 않는다. 놓은 수가 limit에 닿으면 멈춘다.
 */
export function layoutAnnotations(items: readonly AnnotationItem[], cand: readonly number[], f: ViewFrame, o: LayoutOptions = {}): Placement[] {
  const limit = isNum(o.limit) && o.limit >= 0 ? o.limit : LABEL_LIMIT;
  const crowd = o.crowd ?? 'hide';
  const defaultPx = isNum(o.defaultPx) && o.defaultPx > 0 ? o.defaultPx : DEFAULT_LABEL_PX;
  const maxScreen = isNum(o.maxScreenPx) && o.maxScreenPx > 0 ? o.maxScreenPx : MAX_LABEL_PX;
  const minPx = isNum(o.minPx) && o.minPx > 0 ? o.minPx : 0;
  const W = f.width;
  const H = f.height;
  const out: Placement[] = [];
  const kept = new BoxGrid(W, H);
  for (const i of cand) {
    if (out.length >= limit) break;
    const it = items[i];
    if (!it) continue;
    let x: number;
    let y: number;
    let px = Math.min(it.px ?? defaultPx, maxScreen);
    let align: LabelAlign = 'center';
    let angle = 0;
    /** 글 자리의 화면 점과 그 자리를 지나는 치수선(553차) */
    let s: readonly number[] | null = null;
    let run: ReturnType<typeof screenRun> = null;
    if (it.kind === 'screen' || !it.at) {
      if (!it.screen) continue;
      x = it.screen[0] * W;
      y = it.screen[1] * H;
      if (!(x >= -1 && y >= -1 && x <= W + 1 && y <= H + 1)) continue;
      align = 'topLeft';
    } else {
      s = projectToScreen(f, it.at);
      if (!s || !Number.isFinite(s[0]!) || !Number.isFinite(s[1]!)) continue;
      if (s[0]! < -1 || s[1]! < -1 || s[0]! > W + 1 || s[1]! > H + 1) continue;
      x = s[0]!;
      y = s[1]!;
      if (it.worldHeight) {
        const wpp = worldPerPixel(f, s[2]!);
        const size = wpp > 0 ? it.worldHeight / wpp : 0;
        if (!(size >= WORLD_TEXT_MIN_PX)) continue;
        px = Math.min(size, MAX_LABEL_PX);
      }
      if (it.run) run = screenRun(f, it.at, it.run, s);
      // 553차: 선 끝에 놓인 화면 맞춤 글(호 위·밖의 반지름·지름)은 지시선 글처럼 선의 반대쪽 옆에 둔다
      const tail = run && !it.run!.ahead && !it.dir ? [x - run.ux * Math.min(run.back, 1e4), y - run.uy * Math.min(run.back, 1e4)] : null;
      if (it.anchor || tail) {
        const a = tail ?? projectToScreen(f, it.anchor!);
        if (a && Number.isFinite(a[0]!) && Number.isFinite(a[1]!)) {
          const dx = x - a[0]!;
          const dy = y - a[1]!;
          if (Math.abs(dx) >= 2) {
            align = dx > 0 ? 'right' : 'left';
            x += dx > 0 ? LEADER_GAP_PX : -LEADER_GAP_PX;
          } else if (Math.abs(dy) >= 2) {
            align = dy < 0 ? 'above' : 'below';
            y += dy < 0 ? -LEADER_GAP_PX : LEADER_GAP_PX;
          }
        }
      }
      if (it.dir) {
        const k = worldPerPixel(f, s[2]!) * 40;
        const b = k > 0 ? projectToScreen(f, [it.at[0] + it.dir[0] * k, it.at[1] + it.dir[1] * k, it.at[2] + it.dir[2] * k]) : null;
        if (b && Math.hypot(b[0] - x, b[1] - y) > 1e-6) angle = readableAngle(x, y, b[0], b[1]);
      }
    }
    // 298차: 브라우저 최소 글꼴보다 작은 글은 그 크기로 그려진다 — 어림 상자(겹침·가장자리)와 쓰는 글 크기도 그 크기로(전에는 작게 어림해 커진 라벨끼리 겹쳤다)
    px = Math.max(px, minPx);
    const w0 = it.em[0] * px + PAD_X;
    const h0 = it.em[1] * px + PAD_Y;
    const r = (angle * Math.PI) / 180;
    const end = !!run && !it.run!.ahead;
    if (end && it.dir) {
      // 553차: 치수선에 맞춘 글이 선 끝(호 위·밖)이면 끝 너머로 — 글 상자가 끝점에서 시작한다
      x += run!.ux * (w0 / 2 + LEADER_GAP_PX);
      y += run!.uy * (w0 / 2 + LEADER_GAP_PX);
    } else if (it.above || it.out) {
      // 552차: 글 상자의 아랫변이 치수선에 닿게 글의 위쪽으로(전에는 「위」로 둔 글도 선 가운데 — 치수선이 글자를 가로질렀다)
      // 553차: 「바깥」은 잰 것에서 먼 쪽이 화면에서 글의 아래쪽이면 아래로(윗변이 선에 닿게)
      let up = h0;
      if (it.out && s) {
        const k = worldPerPixel(f, s[2]!) * 40;
        const b = projectToScreen(f, [it.at![0] + it.out[0] * k, it.at![1] + it.out[1] * k, it.at![2] + it.out[2] * k]);
        if (b && (b[0] - s[0]!) * Math.sin(r) - (b[1] - s[1]!) * Math.cos(r) < -1e-6) up = -h0 - 2 * BELOW_EM * px;
      }
      x += (up * Math.sin(r)) / 2;
      y -= (up * Math.cos(r)) / 2;
    }
    const w = angle ? Math.abs(w0 * Math.cos(r)) + Math.abs(h0 * Math.sin(r)) : w0;
    const h = angle ? Math.abs(w0 * Math.sin(r)) + Math.abs(h0 * Math.cos(r)) : h0;
    // 돌린 라벨은 가운데 기준(둘레 상자도 가운데)
    const [ox, oy] = alignOffset(angle ? 'center' : align, w, h);
    // 가장자리 안으로(상자가 화면보다 크면 왼쪽·위에 붙인다)
    const left = Math.min(Math.max(x + ox, EDGE_MARGIN_PX), Math.max(EDGE_MARGIN_PX, W - EDGE_MARGIN_PX - w));
    const top = Math.min(Math.max(y + oy, EDGE_MARGIN_PX), Math.max(EDGE_MARGIN_PX, H - EDGE_MARGIN_PX - h));
    const box = { x: left, y: top, w, h };
    let crowded = false;
    if (crowd !== 'off' && kept.hits(box)) {
      if (crowd === 'hide') continue;
      crowded = true;
    } else kept.add(box);
    const placed: Placement = { item: i, x: left - ox, y: top - oy, align: angle ? 'center' : align, angle, px, box, crowded };
    // 553차: 치수선 위에 놓인 글은 글 자리에서 선을 끊는다(전에는 치수선이 글자를 가로질렀다)
    const gap = run && s && !end && !it.above && !it.out ? gapOf(run, s[0]!, s[1]!, left + w / 2, top + h / 2, r, w0, h0) : null;
    if (gap) placed.gap = gap;
    out.push(placed);
  }
  return out;
}

// ───────────────────────── 주석 선분 숨김·장면이 숨기는 주석 ─────────────────────────

/**
 * 주석 선분 묶음에서 숨긴 노드의 구간(항목 차례 → 선분 구간). 묶음의 모든 구간을 숨겼으면 넣지 않는다(itemVisible이 묶음째 숨긴다).
 * 70차에 첫 화면 조각(doc.ts)에서 옮겼다 — 뷰어가 있어야 쓰고, 이 조각은 코어 입구와 함께 받는다
 */
export function annotationHiddenRanges(d: SkpDoc): Map<number, IndexRange[]> {
  const out = new Map<number, IndexRange[]>();
  if (!d.annotationRuns.size || (!d.hiddenNodes.size && !d.hiddenTagNodes.size && !d.hiddenOwn.size && !d.hiddenOutline.size)) return out;
  const memo = new Map<number, boolean>();
  const hidden = (n: number): boolean => {
    let v = memo.get(n);
    if (v === undefined) memo.set(n, (v = nodeHiddenByUser(d, n)));
    return v;
  };
  for (const [id, runs] of d.annotationRuns) {
    const li = d.lineIndex.get(id);
    const line = li === undefined ? undefined : d.scene.lines[li];
    if (!line) continue;
    const total = Math.floor(line.positions.length / 6);
    const list: IndexRange[] = [];
    let all = true;
    for (let k = 0; k < runs.node.length; k++) {
      if (!hidden(runs.node[k]!)) {
        all = false;
        continue;
      }
      const start = runs.start[k]!;
      const end = k + 1 < runs.start.length ? runs.start[k + 1]! : total;
      if (end <= start) continue;
      const last = list[list.length - 1];
      if (last && last.start + last.count === start) last.count += end - start;
      else list.push({ start, count: end - start });
    }
    if (list.length && !all) out.set(d.scene.meshes.length + li!, list);
  }
  return out;
}

/**
 * 장면을 고를 때 숨긴 노드를 그 장면 목록 쪽으로(70차): 숨긴 개체를 기억하는 장면이면 나무 노드(0 이상)를 비우고(부른 쪽이 장면 목록을 넣는다),
 * 숨긴 형상을 기억하는 장면이면 맨 위 주석 묶음 노드(−2 − k — meta.pages[].hiddenAnnotations)를 그 장면이 숨기는 묶음으로 바꾼다.
 * 기억하지 않는 쪽은 그대로 둔다(SketchUp 장면 고르기와 같게)
 */
export function applySceneHidden(hidden: Set<number>, page: Pick<SkpPageMeta, 'hiddenNodes' | 'hiddenAnnotations'>): void {
  const notes = page.hiddenAnnotations;
  for (const n of hidden) if (n < 0 ? notes : page.hiddenNodes) hidden.delete(n);
  for (const k of notes ?? []) hidden.add(-2 - k);
}

/** 축선 모양을 받는 뷰어(코어 0.108.0 setAxesStyle, 좌표축 켬 axesVisible — 시험에서는 가짜를 넘길 수 있다) */
type AxesStyleViewer = Pick<Viewer3d, 'setAxesStyle' | 'axesVisible'>;
/** 좌표축을 켜고 끄는 뷰어(코어 setAxesVisible — 왼쪽 아래 축 표시, 113차부터 격자를 끈 동안의 축선 모양도, 117차부터 격자가 보이는 동안의 장면 안 축선도) */
type AxesShowViewer = AxesStyleViewer & Pick<Viewer3d, 'setAxesVisible'>;
/** 그리기 축 틀을 받는 뷰어(코어 0.101.0 setAxesFrame, 113차부터 축선 모양도) */
type AxesFrameViewer = Pick<Viewer3d, 'setAxesFrame'> & AxesStyleViewer;
/** 문서 열기·장면 고르기의 축 몫을 받는 뷰어(틀·모양, 114차부터 스타일의 축 보이기도 — 시험에서는 가짜를 넘길 수 있다) */
export type AxesViewer = AxesFrameViewer & AxesShowViewer;

/**
 * 코어 격자의 빨강·초록 축선을 그리기 축 자리에(107차 — 코어 0.101.0 setAxesFrame, SketchUp처럼 옮기거나 돌린 축 자리). 원점은 해석기가 장면 좌표로 넘긴다
 * (scene-meta.ts axesMeta — 형상 정점과 같은 단위 배율, 옮기지 않음). 코어는 파랑을 받지 않는다(Z = 빨강 × 초록). 기본 축(null)이면 세계 원점·세계 축이고,
 * 코어가 받지 않는 축(길이 0·나란한 빨강·초록 같은 깨진 축 — 앞 틀이 남는다)도 세계 축으로 둔다. 축선 모양은 showAxesStyle(113차 — 기본 축에서도).
 * 문서를 열 때(앱 setDoc — 114차부터 showDocAxes 안에서)와 장면을 고를 때(applyScene) 부른다 — 뷰어가 있어야 쓰므로 코어와 함께 받는 이 조각에 둔다(첫 화면 조각에 싣지 않는다)
 */
export function showDrawAxes(v: AxesFrameViewer, axes: SkpAxesMeta | null): void {
  if (!v.setAxesFrame(axes)) v.setAxesFrame(null);
  showAxesStyle(v);
}

/**
 * 문서를 열 때(앱 setDoc — setScene 바로 뒤)의 축 몫(114차): 문서 스타일의 축 보이기(style.axes — DisplaySketchAxes, 스타일 Modeling Settings의 「Model Axes」 칸)로
 * 좌표축(왼쪽 아래 축 표시와 장면 안 축선 — 117차부터 격자가 보여도)을 켜고 끈 뒤 그 문서의 그리기 축 틀과 모양을 준다(showDrawAxes — 보이기를 먼저 정해 모양은 한 번).
 * 칸이 없으면 켬 — 글·치수·보조선·단면 기호 보이기(doc.ts createDoc의 `!== false`)와 같은 규칙이고, 좌표축 버튼으로 끈 상태는 다음 문서로 넘어가지 않는다
 * (SketchUp도 파일을 열면 그 파일의 스타일을 따른다)
 */
export function showDocAxes(v: AxesViewer, d: Pick<SkpDoc, 'drawAxes' | 'style'>): void {
  v.setAxesVisible(d.style?.axes !== false);
  showDrawAxes(v, d.drawAxes);
}

/**
 * 축선을 SketchUp 모양으로(113차 — 코어 0.108.0 setAxesStyle): 원점 양의 쪽 실선·음의 쪽 점선, 파랑 Z축선, 좌표축이 켜져 있으면 격자를 꺼도 축선만(withoutGrid).
 * SketchUp에는 격자가 없고 축은 따로 보이거나 숨는다(축 맥락 메뉴 Hide·스타일 「Model Axes」) — 그래서 장면 안 축선은 격자 버튼이 아니라 좌표축 버튼을 따른다.
 * 117차(코어 0.113.0 hidden): 좌표축이 꺼져 있으면 격자가 보여도 축선(X·Y·Z축선·음의 쪽 점선)을 하나도 그리지 않는다 — 그 자리는 격자선. 켜져 있으면 hidden: false로
 * 113차 모양 그대로(코어에 주지 않은 것과 같다). 같은 모양을 다시 주면 코어는 아무것도 하지 않는다
 */
function showAxesStyle(v: AxesStyleViewer): void {
  const on = v.axesVisible;
  v.setAxesStyle({ negativeDashed: true, z: true, withoutGrid: on, hidden: !on });
}

/**
 * 좌표축 버튼(앱 toggleAxes — 도구 막대·휴대폰 보기 설정 메뉴): 왼쪽 아래 축 표시(코어 setAxesVisible)와 함께 장면 안 축선도(showAxesStyle — 113차 격자를 끈 동안, 117차부터 격자가 보여도).
 * 뷰어가 없으면(문서를 열기 전) 아무것도 하지 않는다 — 이 조각은 코어와 함께 받으므로 뷰어가 있으면 늘 있다(모양 상수를 첫 화면 조각에 싣지 않는다)
 */
export function showAxes(v: AxesShowViewer | null, on: boolean): void {
  if (!v) return;
  v.setAxesVisible(on);
  showAxesStyle(v);
}

/** 코어에 같은 틀인지(원점·빨강·초록 — 기본 축끼리도 같다) */
function sameFrame(a: SkpAxesMeta | null, b: SkpAxesMeta | null): boolean {
  if (!a || !b) return a === b;
  for (let i = 0; i < 3; i++) if (a.origin[i] !== b.origin[i] || a.x[i] !== b.x[i] || a.y[i] !== b.y[i]) return false;
  return true;
}

/**
 * 장면을 고를 때(앱 applyPage) 장면이 기억하는 숨긴 노드(applySceneHidden)와 그리기 축을 문서에 넣는다. 그리기 축(73차 — 장면 속성 "Axes Location",
 * null = 기본 축)을 기억하는 장면이면 지금 그리기 축과 그 축을 정한 장면을 바꾸고 코어 축선 틀도 그 축으로(107차 — showDrawAxes), 기억하지 않는 장면은 그대로 둔다
 * (SketchUp 장면 고르기와 같게). 코어에 준 틀과 값이 같으면 다시 부르지 않는다(코어가 격자를 다시 만든다 — 장면 탭을 빨리 넘길 때).
 * 114차: 스타일을 담은 장면(use 깃발 0x002 — 도움말 "Creating Scenes"의 Style and Fog)이면 그 스타일의 축 보이기(style.axes)로 좌표축을 켜고 끈다(틀보다 먼저 — 모양은 한 번).
 * 좌표축 버튼으로 바꾼 뒤에도 장면 스타일이 다시 정한다(앱 applyPage의 글·치수·보조선·단면 기호 보이기와 같은 규칙). 스타일을 담지 않았거나 그 칸이 없는 장면은 그대로 둔다
 */
export function applyScene(
  d: Pick<SkpDoc, 'hiddenNodes' | 'drawAxes' | 'axesPage'>,
  page: Pick<SkpPageMeta, 'hiddenNodes' | 'hiddenAnnotations' | 'axes' | 'style'>,
  index: number,
  v: AxesViewer,
): void {
  applySceneHidden(d.hiddenNodes, page);
  const shown = page.style?.axes;
  if (typeof shown === 'boolean') v.setAxesVisible(shown);
  const axes = page.axes;
  if (axes !== undefined && !sameFrame(d.drawAxes, axes)) showDrawAxes(v, axes);
  else if (typeof shown === 'boolean') showAxesStyle(v);
  if (axes === undefined) return;
  d.drawAxes = axes;
  d.axesPage = index;
}

// ───────────────────────── DOM ─────────────────────────

/** 라벨을 얹을 덧그림 층(Overlay의 일부 — 시험에서는 가짜를 넘길 수 있다) */
export type AnnotationHost = Pick<Overlay, 'labels' | 'set' | 'invalidate'>;

/** 정렬별 CSS 이동(transform-origin 0 0 기준) */
const ALIGN_SHIFT: Record<LabelAlign, string> = {
  center: ' translate(-50%, -50%)',
  right: ' translate(0, -50%)',
  left: ' translate(-100%, -50%)',
  above: ' translate(-50%, -100%)',
  below: ' translate(-50%, 0)',
  topLeft: '',
};

/** 요소마다 마지막으로 쓴 값(바뀐 것만 다시 쓴다) */
interface ElState {
  cls: string;
  text: string;
  font: string;
  family: string;
  weight: string;
  style: string;
  color: string;
  transform: string;
  /** 치수선을 끊는 토막(없으면 '') */
  cut: string;
  shown: boolean;
}

const r1 = (v: number): number => Math.round(v * 10) / 10;

/**
 * 298차: 브라우저 최소 글꼴 크기(크롬·파이어폭스 설정 — px로 적은 글도 그보다 작으면 그 크기로 그린다)를 1px 글 한 줄(줄 높이 1)의 높이로 잰다.
 * 1 이하(설정 없음·배치 없는 환경)면 0
 */
function minFontPx(host: HTMLElement): number {
  const p = document.createElement('div');
  // 라벨 층(넘침 숨김·라벨은 모두 절대 자리) 흐름 안 맨 위에 잠깐 — 재고 곧 뗀다
  p.style.cssText = 'visibility:hidden;font-size:1px;line-height:1';
  p.textContent = 'x';
  host.append(p);
  const h = p.offsetHeight;
  p.remove();
  return h > 1 ? h : 0;
}

/**
 * 문자·치수 라벨 덧그림. 만들면 덧그림 층에 'annotations' 그리기 함수를 둔다.
 * 쓰는 차례: new AnnotationLabels(overlay) → setData(문서 글·치수·장면 단위·모형 단위) → setFilter(보기 상태가 바뀔 때마다) → dispose(문서를 닫을 때).
 */
export class AnnotationLabels {
  /** 라벨을 담는 층(overlay.labels 아래 .anno-layer) */
  readonly el: HTMLDivElement;
  private readonly host: AnnotationHost;
  private items: AnnotationItem[] = [];
  private filter: AnnotationFilter = { ...DEFAULT_FILTER };
  private options: LayoutOptions = {};
  private cand: number[] | null = null;
  private pool: HTMLDivElement[] = [];
  private states: ElState[] = [];
  private last: Placement[] = [];
  private disposed = false;
  /** 치수선을 끊는 토막의 색(setGround) — 자리마다 고른 색(tints)이 있으면 그것 */
  ground = '';
  /** 554차: 3D 그림을 그리는 뷰어(setPicture), 라벨(items 차례)마다 고른 토막 색, 고른 카메라 열쇠, 무늬를 기다려 다시 고른 번 수 */
  private picture: PictureSource | null = null;
  private tintTries = 0;
  private tints = new Map<number, string[]>();
  private tintKey = '';
  /** 가림 판정(없으면 가리지 않는다)·형상에 가린 라벨(items 차례)·판정한 카메라 열쇠·기다리는 판정 */
  private occlusion: OcclusionTest | null = null;
  private occluded = new Set<number>();
  private occKey = '';
  private lastKey = '';
  private occTimer: ReturnType<typeof setTimeout> | 0 = 0;
  private judge: (() => void) | null = null;
  /** 브라우저 최소 글꼴을 잼(첫 그림 때 한 번 — 298차) */
  private minMeasured = false;
  /** 덧그림 층이 부르는 그리기 함수 */
  readonly painter = (f: ViewFrame): void => this.paint(f);

  constructor(host: AnnotationHost, options: LayoutOptions = {}) {
    this.host = host;
    this.options = { ...options };
    this.el = document.createElement('div');
    this.el.className = 'anno-layer';
    // 279차: 파일의 글·치수는 브라우저 쪽 번역도 옮기지 않게(번역층은 .anno-layer를 건너뜀)
    this.el.setAttribute('translate', 'no');
    host.labels.append(this.el);
    host.set(ANNOTATIONS_KEY, this.painter);
  }

  /** 문서의 글·치수(meta.texts·meta.dimensions), 장면 좌표 단위(scene.units), 모형 표시 단위, 단면 평면(meta.sectionPlanes — 518차 기호 글) */
  setData(
    texts: readonly unknown[] | null | undefined,
    dims: readonly unknown[] | null | undefined,
    sceneUnits: string | undefined,
    units: UnitsDisplay = DEFAULT_UNITS,
    sections: readonly unknown[] | null = null,
  ): void {
    this.items = [...prepareTexts(texts), ...prepareDimensions(dims, units, mmPerSceneUnit(sceneUnits)), ...prepareSections(sections)];
    this.cand = null;
    this.tints.clear();
    this.tintTries = 0;
    this.resetOcclusion();
  }

  /** 보기 상태(주지 않은 칸은 앞의 값). 보이는 형상(태그·노드·단면)이 바뀌므로 가림도 다시 판정한다 */
  setFilter(f: Partial<AnnotationFilter>): void {
    this.filter = { ...this.filter, ...f };
    this.cand = null;
    this.resetOcclusion();
  }

  /**
   * 553차: 치수선을 끊는 토막의 색(3D 보기 바탕이 한 색일 때 그 CSS 색). ''면 글 테 색(하늘·지면을 그리는 바탕 — 자리마다 색이 다르다).
   * 그림 저장도 이 색을 쓴다(투명 배경이면 글 테 색 — 554차부터는 둘 다 저장하는 그림에서 고른 색이 먼저). 554차: 카메라가 멈추면 자리마다 고른 색이 이긴다(그때까지의 색) — 바탕·테마·그리기 방식이 바뀌면 다시 고른다
   */
  setGround(css: string): void {
    this.ground = css;
    this.el.style.setProperty('--anno-bg', css);
    this.tints.clear();
    this.retint();
  }

  /** 554차: 토막 색을 고를 그림을 그리는 뷰어. 카메라가 멈춰 가림을 판정한 뒤 끊는 글이 있을 때만 한 번 다시 그려 읽는다(그린 직후에만 캔버스에 그림이 남아 있다) */
  setPicture(picture: PictureSource): void {
    this.picture = picture;
  }

  /** 그림의 색이 바뀌었으면(빛·그림자·고른 것의 강조) 다음 그림에서 토막 색을 다시 고른다 */
  retint(): void {
    this.tintKey = '';
    this.host.invalidate();
  }

  /** 치수선을 끊는 글마다 선 옆의 색을 고른다 */
  private pickTints(list: readonly Placement[], f: ViewFrame): void {
    const cut = list.filter((p) => p.gap);
    if (!cut.length) return;
    this.tints.clear();
    const v = this.picture!;
    v.renderNow();
    pictureTints(v.canvas, cut.map((p) => gapStrip(p, p.gap!)), f.width, f.height).forEach((t, i) => t && this.tints.set(cut[i]!.item, t));
    // 파일을 막 열어 무늬 그림을 아직 푸는 중이면 다 풀릴 때까지 몇 번 더 고른다
    const t = v.stats.textures;
    if (t.ready + t.failed + t.missing < t.count && this.tintTries++ < TINT_TRIES) setTimeout(() => !this.disposed && this.retint(), OCCLUSION_SETTLE_MS);
  }

  setOptions(o: LayoutOptions): void {
    this.options = { ...this.options, ...o };
    this.host.invalidate();
  }

  /** 그릴 라벨 수(setData 뒤, 거르기 전) */
  get size(): number {
    return this.items.length;
  }

  /** 마지막 그림의 배치(상태 막대·그림 내보내기·시험용) */
  get placements(): readonly Placement[] {
    return this.last;
  }

  /** 라벨 자료(placements의 item 차례 — 그림 내보내기가 같은 글꼴·색으로 그린다) */
  get itemList(): readonly AnnotationItem[] {
    return this.items;
  }

  /** 가림 판정을 둔다(null이면 끈다). 숨긴 태그·노드·단면이 바뀌면 setFilter가 다시 판정하게 한다 */
  setOcclusion(test: OcclusionTest | null): void {
    this.occlusion = test;
    this.resetOcclusion();
  }

  /** 다음 그림에서 가림을 다시 판정한다(보이는 형상이 바뀌었을 때) */
  resetOcclusion(): void {
    this.occluded.clear();
    this.occKey = this.tintKey = '';
    if (this.occTimer) clearTimeout(this.occTimer);
    this.occTimer = 0;
    this.host.invalidate();
  }

  /** 형상에 가려 숨긴 라벨 수(마지막 판정) */
  get occludedCount(): number {
    return this.occluded.size;
  }

  /** 카메라가 멈췄으면 그 프레임으로 가림을 판정해 두고 다시 그린다 */
  private scheduleOcclusion(f: ViewFrame, key: string): void {
    if (this.occTimer) clearTimeout(this.occTimer);
    this.judge = () => {
      this.judge = null;
      this.occTimer = 0;
      if (this.disposed || !this.occlusion || this.lastKey !== key) return;
      this.occluded = this.computeOcclusion(f);
      this.occKey = key;
      this.host.invalidate();
    };
    this.occTimer = setTimeout(this.judge, OCCLUSION_SETTLE_MS);
  }

  /** 561차: 미룬 가림 판정이 있으면 기다리지 않고 지금 한다(축척 인쇄 — 카메라를 잠깐 옮긴 그 자리에서) */
  settle(): void {
    if (!this.occTimer) return;
    clearTimeout(this.occTimer);
    this.judge?.();
  }

  /** 후보 라벨의 기준점마다 가림 판정(화면 안·눈 앞만, OCCLUSION_LIMIT개까지) */
  private computeOcclusion(f: ViewFrame): Set<number> {
    const out = new Set<number>();
    const test = this.occlusion;
    if (!test || !this.cand) return out;
    let n = 0;
    for (const i of this.cand) {
      const it = this.items[i];
      const p = it ? (it.anchor ?? it.at) : null;
      if (!it || !p || it.kind === 'screen') continue;
      const s = projectToScreen(f, p);
      if (!s || !Number.isFinite(s[0]) || !Number.isFinite(s[1]) || s[0] < 0 || s[1] < 0 || s[0] > f.width || s[1] > f.height) continue;
      if (++n > OCCLUSION_LIMIT) break;
      try {
        if (test(p, s[0], s[1], f)) out.add(i);
      } catch {
        /* 판정을 못 하면 보인다 */
      }
    }
    return out;
  }

  /** 지금 프레임으로 그린다(덧그림 층이 부른다) */
  paint(f: ViewFrame): void {
    if (this.disposed) return;
    // 298차: 첫 그림 때 한 번 브라우저 최소 글꼴을 잰다(층이 문서에 붙은 뒤 — 부른 쪽이 준 minPx가 있으면 그것)
    if (!this.minMeasured) {
      this.minMeasured = true;
      const min = minFontPx(this.el);
      if (min > 0) this.options = { minPx: min, ...this.options };
    }
    if (!this.cand) this.cand = annotationCandidates(this.items, this.filter);
    let cand = this.cand;
    if (this.occlusion && cand.length) {
      const key = frameKey(f);
      this.lastKey = key;
      if (key !== this.occKey) this.scheduleOcclusion(f, key);
      if (this.occluded.size) cand = cand.filter((i) => !this.occluded.has(i));
    }
    const list = cand.length ? layoutAnnotations(this.items, cand, f, this.options) : [];
    this.last = list;
    if (this.picture && this.occKey && this.occKey === this.lastKey && this.tintKey !== this.occKey) {
      this.tintKey = this.occKey;
      this.pickTints(list, f);
    }
    if (this.tints.size) for (const p of list) if (p.gap && this.tints.has(p.item)) p.gap.tint = this.tints.get(p.item)!;
    list.forEach((p, k) => this.write(k, p, this.items[p.item]!));
    for (let k = list.length; k < this.pool.length; k++) {
      const st = this.states[k]!;
      if (st.shown) {
        this.pool[k]!.style.display = 'none';
        st.shown = false;
      }
    }
  }

  private element(k: number): [HTMLDivElement, ElState] {
    let el = this.pool[k];
    if (!el) {
      el = document.createElement('div');
      const s = el.style;
      // 자리 잡기에 꼭 필요한 것만 직접 둔다(모양은 CSS .anno-label)
      s.position = 'absolute';
      s.left = '0';
      s.top = '0';
      s.transformOrigin = '0 0';
      s.whiteSpace = 'pre';
      s.pointerEvents = 'none';
      s.display = 'none';
      this.el.append(el);
      this.pool[k] = el;
      this.states[k] = { cls: '', text: '', font: '', family: '', weight: '', style: '', color: '', transform: '', cut: '', shown: false };
    }
    return [el, this.states[k]!];
  }

  private write(k: number, p: Placement, it: AnnotationItem): void {
    const [el, st] = this.element(k);
    const s = el.style;
    const cls = `anno-label anno-${it.kind}${it.light ? ' is-light' : ''}${p.crowded ? ' is-crowded' : ''}${p.gap ? ' is-cut' : ''}`;
    if (st.cls !== cls) el.className = st.cls = cls;
    if (st.text !== it.text) el.textContent = st.text = it.text;
    const font = `${r1(p.px)}px`;
    if (st.font !== font) s.fontSize = st.font = font;
    if (st.family !== it.family) s.fontFamily = st.family = it.family;
    const weight = it.bold ? '700' : '';
    if (st.weight !== weight) s.fontWeight = st.weight = weight;
    const style = it.italic ? 'italic' : '';
    if (st.style !== style) s.fontStyle = st.style = style;
    if (st.color !== it.color) s.color = st.color = it.color;
    const transform = `translate(${r1(p.x)}px, ${r1(p.y)}px)${p.angle ? ` rotate(${r1(p.angle)}deg)` : ''}${ALIGN_SHIFT[p.align]}`;
    if (st.transform !== transform) s.transform = st.transform = transform;
    const g = p.gap;
    const cut = g ? `translate(${r1(g.x)}px, ${r1(g.y)}px)${g.angle ? ` rotate(${r1(g.angle)}deg)` : ''}|${r1(g.w)}px|${g.tint ? `linear-gradient(90deg, ${g.tint.join(', ')})` : ''}` : '';
    if (g && st.cut !== cut) {
      const [at, w, bg] = (st.cut = cut).split('|');
      s.setProperty('--cut-at', at!);
      s.setProperty('--cut', w!);
      s.setProperty('--cut-bg', bg!);
    }
    if (!st.shown) {
      s.display = '';
      st.shown = true;
    }
  }

  /** 덧그림 층에서 빼고 요소를 지운다 */
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.occTimer) clearTimeout(this.occTimer);
    this.occTimer = 0;
    this.host.set(ANNOTATIONS_KEY, null);
    this.el.remove();
    this.pool = [];
    this.states = [];
    this.items = [];
    this.last = [];
  }
}
