/**
 * 그림 내보내기 도움(순수 함수, DOM 없음): 크기 고르기, 투명 배경 풀기(검정·흰 배경 두 장의 차이), 문자·치수 라벨을 캔버스에 그릴 명령.
 *
 * - 크기: "화면" = 지금 캔버스(CSS 크기 × 기기 화소 비율, 코어 상한 2), "2배" = CSS 크기의 2배 화소(기기 비율이 2보다 낮을 때만 다르다).
 * - 투명 배경: 코어 캔버스는 불투명이라 배경을 검정·흰색으로 바꿔 두 번 그리고 화소마다 α = 1 − (흰 − 검정), 색 = 검정 / α로 푼다
 *   (차이 매트). 불투명 형상은 두 장이 같아 α = 1, 배경은 α = 0, 반투명·가장자리는 그 사이.
 * - 라벨: 화면의 DOM 라벨(annotations.ts Placement)을 같은 자리·정렬·돌림·글꼴로 캔버스에 그리는 명령으로 바꾼다(CSS 화소 기준).
 */
import type { AnnotationItem, LabelAlign, LineGap, Placement } from './annotations';

/** 코어 화소 비율 상한(Viewer3dOptions.maxPixelRatio 기본) */
export const MAX_EXPORT_RATIO = 2;

export interface ExportSize {
  ratio: number;
  width: number;
  height: number;
}

/** 내보낼 크기 후보: [화면] 또는 [화면, 2배](2배가 더 클 때만) */
export function exportSizes(cssW: number, cssH: number, deviceRatio: number): ExportSize[] {
  const w = Math.max(1, Math.round(cssW));
  const h = Math.max(1, Math.round(cssH));
  const screen = Math.max(0.5, Math.min(Number.isFinite(deviceRatio) && deviceRatio > 0 ? deviceRatio : 1, MAX_EXPORT_RATIO));
  const out: ExportSize[] = [{ ratio: screen, width: Math.round(w * screen), height: Math.round(h * screen) }];
  if (screen < MAX_EXPORT_RATIO) out.push({ ratio: MAX_EXPORT_RATIO, width: w * MAX_EXPORT_RATIO, height: h * MAX_EXPORT_RATIO });
  return out;
}

/**
 * 556차: 종횡비를 고정한 장면의 틀 안만 담을 때 그림(width × height 화소)에서 오려 낼 네모 — 틀은 그림 한가운데에 있고 높이가 그림의 share배, 가로는 높이의 aspect배다
 * (555차 띠 — scenecam.ts paintSceneFrame). 양쪽을 같은 화소 수만큼 자르고, 틀이 화면보다 넓어 밖으로 나간 몫은 없는 그림이라 화면 끝까지만
 */
export function frameCrop(width: number, height: number, [share, aspect]: readonly [number, number]): { x: number; y: number; width: number; height: number } {
  const edge = (size: number, inner: number): number => Math.min((size - 1) >> 1, Math.max(0, Math.round((size - inner) / 2)));
  const x = edge(width, height * share * aspect);
  const y = edge(height, height * share);
  return { x, y, width: width - 2 * x, height: height - 2 * y };
}

/**
 * 차이 매트: 같은 장면을 검정(black)·흰(white) 배경으로 그린 RGBA 화소 → 투명 배경 RGBA(out, 같은 길이).
 * α는 채널 차이의 가장 큰 값으로 잰다(색 번짐으로 채널마다 조금 다를 때 배경을 남기지 않게)
 */
export function unmatte(black: ArrayLike<number>, white: ArrayLike<number>, out: { [i: number]: number; length: number }): void {
  const n = Math.min(black.length, white.length, out.length);
  for (let i = 0; i + 3 < n; i += 4) {
    const d = Math.max(white[i]! - black[i]!, white[i + 1]! - black[i + 1]!, white[i + 2]! - black[i + 2]!);
    const a = Math.min(255, Math.max(0, 255 - d));
    if (a <= 0) {
      out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0;
      continue;
    }
    const k = 255 / a;
    out[i] = Math.min(255, Math.round(black[i]! * k));
    out[i + 1] = Math.min(255, Math.round(black[i + 1]! * k));
    out[i + 2] = Math.min(255, Math.round(black[i + 2]! * k));
    out[i + 3] = a;
  }
}

/** 553차: 치수선을 끊는 토막의 굵기(CSS 화소 — 1화소 선과 그 부드러운 가장자리를 덮는다. styles.css .anno-label.is-cut::before의 높이와 같은 값) */
export const GAP_LINE_PX = 4;

/** 캔버스에 라벨 하나를 그릴 명령(CSS 화소, 내보낼 때 배율을 곱한다) */
export interface LabelOp {
  lines: string[];
  /** 기준점(화면 CSS 화소) */
  x: number;
  y: number;
  align: LabelAlign;
  /** 시계 방향 각도(도) */
  angle: number;
  px: number;
  /** canvas font 글 */
  font: string;
  color: string;
  /** 테두리 색(밝은 글은 어두운 테두리) */
  halo: string;
  /** 흐린 라벨(겹친 것) */
  alpha: number;
  /** 553차: 글 자리에서 치수선을 끊는 토막(라벨 가운데 기준 — annotations.ts LineGap)과 그 색(554차: 자리마다 고른 tint가 있으면 그것) */
  gap?: LineGap & { color: string };
}

/** 화면 라벨 글꼴(annotations.ts fontFamilyCss) 끝의 앱 글꼴 */
const APP_FONT = 'var(--font)';

/**
 * 화면 라벨 배치 → 그리기 명령(색이 없으면 기본 글 색).
 * 536차: 파일 글꼴 뒤의 앱 글꼴 var(--font)는 기본 글꼴 목록으로 바꾼다 — canvas font는 CSS 변수를 풀지 못해 그 값을 통째로 버려
 * (HTML 표준: CSS font 값으로 읽지 못하는 값은 무시) 글꼴이 있는 라벨(실제 파일의 라벨은 모두)이 10px sans-serif로 그려졌다.
 * 537차: 앱(exporter.ts renderExport)은 화면 --font의 실제 값을 defaultFamily로 넘긴다(화면 라벨과 같은 대체 글꼴) — 기본값은 스타일이 없는 곳 몫
 */
export function labelOps(placements: readonly Placement[], items: readonly AnnotationItem[], defaultColor = '#1d2530', defaultFamily = 'system-ui, sans-serif', ground = ''): LabelOp[] {
  const out: LabelOp[] = [];
  for (const p of placements) {
    const it = items[p.item];
    if (!it || !it.text) continue;
    const family = !it.family ? defaultFamily : it.family.endsWith(APP_FONT) ? it.family.slice(0, -APP_FONT.length) + defaultFamily : it.family;
    const font = `${it.italic ? 'italic ' : ''}${it.bold ? '700 ' : ''}${Math.max(1, Math.round(p.px * 10) / 10)}px ${family}`;
    const halo = it.light ? 'rgba(0,0,0,0.85)' : '#ffffff';
    const op: LabelOp = {
      lines: it.text.split('\n'),
      x: p.x,
      y: p.y,
      align: p.align,
      angle: p.angle,
      px: p.px,
      font,
      color: it.color || defaultColor,
      halo,
      alpha: p.crowded ? 0.35 : 1,
    };
    if (p.gap) op.gap = { ...p.gap, color: ground || (it.light ? '#262626' : halo) };
    out.push(op);
  }
  return out;
}

/** 라벨 상자(가로 w, 세로 h)의 왼쪽 위 — 기준점에 대한 자리(CSS translate와 같은 정렬) */
export function labelBoxOrigin(align: LabelAlign, w: number, h: number): [number, number] {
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

/** 282차: 파일 이름에 못 쓰는 글자 — Windows 금지 글자·제어 글자와 방향 바꿈 글자(Bidi_Control — 이름 가운데에 두면 보이는 확장자를 속인다) */
const BAD_NAME_CHAR = /[<>:"/\\|?*\u0000-\u001f\u007f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
/** Windows 예약 이름(장치 — 확장자가 붙어도 같다: CON.png·nul.tar.gz) */
const RESERVED_NAME = /^(con|prn|aux|nul|com[0-9\u00b9\u00b2\u00b3]|lpt[0-9\u00b9\u00b2\u00b3])(?=\s*(?:\.|$))/i;

/**
 * 282차: 내려받기·공유 파일 이름의 줄기(확장자 앞)를 운영 체제가 받는 꼴로. 전에는 문서 이름(주소 ?open=의 경로 끝·공유 받은 파일 이름 포함)을
 * 그대로 써 `<a download>`는 브라우저마다 다르게 다듬고 공유(Web Share)는 그대로 넘겼다.
 * 금지·제어·방향 바꿈 글자는 `_`로, 앞뒤 점·빈칸은 지우고(점뿐이면 숨은 파일 `.png`), 예약 이름이면 `_`를 덧붙이고, 비면(보이는 글자가 없으면 — 501차) 대신 이름(model).
 * 뒤에 붙일 꼬리(tail — `@2x-transparent.png` 꼴)까지 UTF-8 255바이트(macOS·Linux·Android 한도 — Windows의 UTF-16 255자보다 늘 좁다)를 넘으면
 * 줄기만 글자 묶음(서로게이트 쌍·결합 문자·한글 자모·ZWJ 그림 글자) 경계에서 줄인다
 */
export function safeFileStem(stem: string, tail = ''): string {
  const enc = new TextEncoder();
  const room = 255 - enc.encode(tail).length;
  const trim = (s: string): string => s.replace(/^[\s.]+|[\s.]+$/g, '');
  let s = trim(stem.replace(BAD_NAME_CHAR, '_')).replace(RESERVED_NAME, '$1_');
  if (enc.encode(s).length > room) {
    // Intl.Segmenter가 없는 브라우저는 결합 문자까지만 묶는다(서로게이트 쌍은 u 플래그가 지킨다)
    const parts: Iterable<{ segment: string }> =
      typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s) : Array.from(s.matchAll(/\P{M}\p{M}*|\p{M}+/gu), (m) => ({ segment: m[0] }));
    let out = '';
    let n = 0;
    for (const { segment } of parts) {
      n += enc.encode(segment).length;
      if (n > room) break;
      out += segment;
    }
    s = trim(out);
  }
  // 501차: 보이는 글자가 없는 이름(기본 무시 글자 U+200B·U+00AD·U+2060 등뿐)도 빈 이름과 같게 대신 이름 — U+FEFF뿐인 이름은 이미 위 trim(\s)으로 그랬다.
  // 보이는 글자가 있으면 이름 속 보이지 않는 글자는 그대로 둔다(파일 이름은 식별자 — W3C Character Model: String Matching §3.2.2.1)
  return s.replace(/\p{Default_Ignorable_Code_Point}/gu, '') ? s : 'model';
}

/** 내보낼 파일 이름(확장자 뺀 문서 이름 — 282차 safeFileStem으로 다듬음, 2배면 @2x, 투명이면 -transparent) */
export function exportFileName(docName: string, ratioTag: boolean, transparent: boolean): string {
  const tail = `${ratioTag ? '@2x' : ''}${transparent ? '-transparent' : ''}.png`;
  return safeFileStem(docName.replace(/\.[^./\\]+$/, ''), tail) + tail;
}
