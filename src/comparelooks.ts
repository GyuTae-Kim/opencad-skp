/**
 * 564차: 앞 판과 견주기의 겉모습 — 장면이 기억하는 그림자·그리기 축·켜진 단면, 모형과 장면의 스타일, 글·치수의 글꼴·색. 길이는 인치, 낸 값(CmpLook)은 mm.
 *
 * 거짓 차이를 내지 않는 규칙:
 * - 값은 두 파일이 다 적었을 때만 견준다. 한쪽만 적었으면 SketchUp 기본값(이 저장소가 근거를 적어 둔 것만 — USUAL)과 같을 때 같은 것이고,
 *   그 밖은 달라졌다고 하지 않고 견주지 못한 수로 센다(판마다 적는 칸이 다르다 — 2020 이하는 「해로 음영」의 자리를 모르고, 안개와 글·치수 보기는 6판부터 있다)
 * - 화면에 같은 그림이 나오면 같은 것이다(카메라와 같은 원칙): 해를 쓰지 않는 장면의 날짜, 꺼 둔 윤곽선의 굵기, 꺼 둔 안개의 거리는 견주지 않는다
 * - 스타일은 이름이 아니라 푼 값으로 견준다(다시 저장하며 스타일 이름만 바뀐 파일)
 */
import type { CmpArrow, CmpFont, CmpLook, CmpLookKey, CmpLookValue, CmpPlace } from './comparetypes';
import { MM, point, TOL, type M4 } from './grid';
import type { SkpStyleMeta } from './meta';
import type { SkpAnnotationDefaults, SkpAxes, SkpDimension, SkpFont, SkpModel, SkpPage, SkpRenderingRaw, SkpShadowInfo, SkpText } from './model';
import { northAngleOf, PAGE_USE_AXES, PAGE_USE_SECTIONS, PAGE_USE_SHADOW, PAGE_USE_STYLE, styleFor } from './scene-meta';
import { edgeModeOf, ownHiddenObjects } from './styles';

export type Styles = ReadonlyMap<string, Map<number, string>>;

/** 두 값을 견주며 달라진 것과 견주지 못한 것을 모은다 */
class Found {
  readonly looks: CmpLook[] = [];
  blind = false;
  /** 다르면 적는다. usual: 적지 않은 쪽의 값(근거가 있는 것만) */
  add<T>(key: CmpLookKey, a: T | undefined, b: T | undefined, usual: T | undefined, same: (x: T, y: T) => boolean, show: (v: T) => CmpLookValue): void {
    if (a !== undefined && b !== undefined) {
      if (!same(a, b)) this.looks.push([key, show(a), show(b)]);
      return;
    }
    const own = a ?? b;
    if (own !== undefined && !(usual !== undefined && same(own, usual))) this.blind = true;
  }
  plain<T extends boolean | number | string>(key: CmpLookKey, a: T | undefined, b: T | undefined, usual?: T): void {
    this.add(key, a, b, usual, (x, y) => x === y, (v) => v);
  }
}
export type { Found };

// ───────────────────────── 그림자 ─────────────────────────

/** 해를 쓰는가(sun.ts usesSun과 같다). 쓰지 않으면 날짜와 밝기는 그림을 바꾸지 않는다 */
const lit = (s: SkpShadowInfo): boolean => s.display === true || s.useSun === true;
const near = (d: number) => (x: number, y: number): boolean => Math.abs(x - y) <= d;
const id = <T extends CmpLookValue>(v: T): T => v;
/** 해마다 같은 날·시각(윤년 2000년으로 옮긴 초). 해가 달라도 그림자는 같다(해의 자리가 0.3° 안) */
const ofYear = (t: number): number => {
  const d = new Date(t * 1000);
  return Date.UTC(2000, d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()) / 1000;
};
const YEAR = 366 * 86400;
const sameDay = (x: number, y: number): boolean => {
  const d = Math.abs(ofYear(x) - ofYear(y));
  return Math.min(d, YEAR - d) < 60;
};

function shadows(out: Found, a: SkpShadowInfo, b: SkpShadowInfo): void {
  if (!lit(a) && !lit(b)) return;
  out.plain('shadow', a.display, b.display, false);
  // 그림자를 보이면 해로 음영을 칠하는지는 따로 뜻이 없다
  if (!a.display && !b.display) out.plain('sun', a.useSun, b.useSun, false);
  if (!lit(a) !== !lit(b) && !out.looks.length) return;
  out.add('time', a.time, b.time, undefined, sameDay, id);
  if (!lit(a) || !lit(b)) return;
  const pair = (s: SkpShadowInfo): number[] => [s.light ?? 80, s.dark ?? 45];
  out.add('light', a.light === undefined && a.dark === undefined ? undefined : pair(a), b.light === undefined && b.dark === undefined ? undefined : pair(b), [80, 45], (x, y) => x.every((v, i) => near(0.5)(v, y[i]!)), id);
  if (a.display && b.display) {
    out.plain('onFaces', a.onFaces, b.onFaces, true);
    out.plain('onGround', a.onGround, b.onGround, true);
  }
  const place = (s: SkpShadowInfo): number[] | undefined => (s.latitude === undefined || s.longitude === undefined ? undefined : [s.latitude, s.longitude]);
  out.add('place', place(a), place(b), undefined, (x, y) => x.every((v, i) => near(0.002)(v, y[i]!)), id);
  out.add('tz', a.tz, b.tz, undefined, near(0.01), id);
  const turn = (x: number, y: number): boolean => Math.min(Math.abs(x - y), 360 - Math.abs(x - y)) <= 0.1;
  out.add('north', northAngleOf(a.north), northAngleOf(b.north), 0, turn, id);
}

// ───────────────────────── 그리기 축 ─────────────────────────

type V3 = [number, number, number];
const WORLD: SkpAxes = { origin: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const far = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** 같은 방향으로 볼 각(라디안) — comparenotes.ts SAME_TURN과 같다 */
const SAME_TURN = 1e-3;
/** a의 축에서 b의 축으로 돌린 각(라디안): 돌림 행렬 bᵀ·a의 대각합 */
function turned(a: SkpAxes, b: SkpAxes): number {
  const n = (v: V3): V3 => v.map((x) => x / (Math.hypot(...v) || 1)) as V3;
  const most = (['x', 'y', 'z'] as const).reduce((m, k) => Math.max(m, far(n(a[k]), n(b[k]))), 0);
  // 작은 각은 대각합보다 벌어진 거리가 정확하다
  if (most < 0.01) return most;
  const t = (['x', 'y', 'z'] as const).reduce((s, k) => s + n(a[k]).reduce((d, v, i) => d + v * n(b[k])[i]!, 0), 0);
  return Math.acos(Math.min(1, Math.max(-1, (t - 1) / 2)));
}
const moved = (a: SkpAxes, f: M4): SkpAxes => {
  const o = point(f, ...a.origin);
  const way = (v: V3): V3 => {
    const p = point(f, a.origin[0] + v[0], a.origin[1] + v[1], a.origin[2] + v[2]);
    return [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
  };
  return { origin: o, x: way(a.x), y: way(a.y), z: way(a.z) };
};
const sameAxes = (a: SkpAxes, b: SkpAxes): boolean => far(a.origin, b.origin) <= TOL && turned(a, b) <= SAME_TURN;

function axes(out: Found, a: SkpAxes, b: SkpAxes, f: M4 | null): void {
  // 통째로 옮긴 모형: 함께 옮긴 축도 그대로 둔 축도 바뀐 것이 아니다
  if (sameAxes(a, b) || (f && sameAxes(a, moved(b, f)))) return;
  const mm = (p: V3): number[] => p.map((v) => v * MM);
  if (far(a.origin, b.origin) > TOL) out.looks.push(['origin', mm(a.origin), mm(b.origin)]);
  const t = turned(a, b);
  if (t > SAME_TURN) out.looks.push(['turn', null, (t * 180) / Math.PI]);
}

// ───────────────────────── 스타일 ─────────────────────────

const hex = (c: readonly number[]): string => `#${c.map((v) => Math.round(255 * Math.min(1, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
/**
 * 적지 않은 파일에서도 아는 값. 6판 표준 파일의 기본 스타일(mfcview.ts SU5_STYLE_ITEMS — 모서리·외곽선 굵기·가려진 모서리·축·보조선·단면·숨긴 형상·태그 색)과,
 * 그 칸이 생기기 전의 판에는 없던 보기(X-ray·안개는 끔, 글·치수는 보임). 모서리 색 방식은 거의 모든 파일이 1(모두 같게)이다(styles.ts)
 */
const USUAL: Partial<Record<CmpLookKey, boolean | number>> = {
  xray: false, edges: true, profileWidth: 3, backEdges: false, hiddenGeometry: false, axes: true, texts: true, dimensions: true, guides: true, sectionPlanes: true, sectionCuts: true, sectionFill: false, colorByTag: false, fog: false,
};
const MODES = ['material', 'same', 'axis'];

/** 스타일 둘에서 달라진 값. 이름은 값이 하나라도 다를 때만 앞에 적는다 */
export function styleLooks(a: SkpRenderingRaw | undefined, sa: Styles | undefined, b: SkpRenderingRaw | undefined, sb: Styles | undefined): Found {
  const out = new Found();
  const [x, y] = [styleFor(a, sa), styleFor(b, sb)];
  if (!x || !y) {
    if (x || y) out.blind = true;
    return out;
  }
  const same = (k: CmpLookKey & keyof SkpStyleMeta): void => out.plain(k, x[k] as boolean | undefined, y[k] as boolean | undefined, USUAL[k] as boolean | undefined);
  const color = (k: 'edgeColor' | 'background' | 'sky' | 'ground' | 'front' | 'back'): void => {
    const v = (s: SkpStyleMeta): string | null | undefined => (s[k] ? hex(s[k]) : (s[k] as null | undefined));
    out.add<string | null>(k, v(x), v(y), undefined, (p, q) => p === q, id);
  };
  const items = (r: SkpRenderingRaw | undefined, s: Styles | undefined): Map<number, string> | undefined => (r?.styleName === undefined ? undefined : s?.get(r.styleName));
  const [ia, ib] = [items(a, sa), items(b, sb)];
  out.plain('faceStyle', x.faceStyle, y.faceStyle);
  same('xray');
  same('edges');
  same('profiles');
  if (x.profiles && y.profiles) out.plain('profileWidth', x.profileWidth, y.profileWidth, 3);
  same('backEdges');
  color('edgeColor');
  const mode = (n: number | undefined): string | undefined => (n === undefined ? undefined : (MODES[n] ?? 'same'));
  out.plain('edgeColorMode', mode(edgeModeOf(a, ia)), mode(edgeModeOf(b, ib)), 'same');
  color('background');
  color('sky');
  color('ground');
  color('front');
  color('back');
  same('hiddenGeometry');
  // 2020 전에는 보기가 하나였다 — 따로 적지 않은 쪽은 숨긴 형상 보기를 따른 값이라, 같을 때만 같다고 하고 다르면 알 수 없다
  const [ha, hb] = [ownHiddenObjects(a, ia), ownHiddenObjects(b, ib)];
  if (ha !== undefined && hb !== undefined) out.plain('hiddenObjects', ha, hb);
  else if (x.hiddenObjects !== y.hiddenObjects && x.hiddenGeometry === y.hiddenGeometry) out.blind = true;
  for (const k of ['axes', 'texts', 'dimensions', 'guides', 'sectionPlanes', 'sectionCuts', 'sectionFill', 'colorByTag', 'fog'] as const) same(k);
  if (x.fog && y.fog) {
    const tint = (s: SkpStyleMeta): string | null | undefined => (s.fogUseBackground === false ? (s.fogColor ? hex(s.fogColor) : undefined) : null);
    out.add<string | null>('fogColor', tint(x), tint(y), undefined, (p, q) => p === q, id);
    const range = (s: SkpStyleMeta): number[] => [s.fogStart ?? -1, s.fogEnd ?? -1].map((v) => (v < 0 ? -1 : v * MM));
    out.add('fogRange', range(x), range(y), undefined, (p, q) => p.every((v, i) => Math.abs(v - q[i]!) <= TOL * MM + 1e-3 * Math.abs(v)), id);
  }
  if (out.looks.length && x.name && y.name && x.name !== y.name) out.looks.unshift(['style', x.name, y.name]);
  return out;
}

/**
 * 모형의 지금 스타일. 두 파일 모두 자기 장면 가운데 하나의 스타일을 켜 둔 채 저장했고 그 두 장면의 다름이 곧 지금 스타일의 다름이면
 * 저장할 때 보던 장면만 다른 것이라 적지 않는다(장면의 스타일이 바뀌었으면 그 장면의 줄에 나온다)
 */
export function modelStyle(a: SkpModel, sa: Styles | undefined, b: SkpModel, sb: Styles | undefined): Found {
  const out = styleLooks(a.rendering, sa, b.rendering, sb);
  if (!out.looks.length) return out;
  const scene = (m: SkpModel, s: Styles | undefined): SkpPage | undefined => (m.pages ?? []).find((p) => p.flags & PAGE_USE_STYLE && p.rendering && !styleLooks(m.rendering, s, p.rendering, s).looks.length);
  const [p, q] = [scene(a, sa), scene(b, sb)];
  if (!p || !q) return out;
  const known = new Set(styleLooks(p.rendering, sa, q.rendering, sb).looks.map(([k]) => k));
  if (out.looks.every(([k]) => k === 'style' || known.has(k))) out.looks.length = 0;
  return out;
}

// ───────────────────────── 장면 ─────────────────────────

/** 장면 하나에서 달라진 것(갈래마다 따로 — 줄의 비트와 못 견준 수가 갈래마다다) */
export interface PageLooks {
  shadow: Found;
  axes: Found;
  cut: Found;
  style: Found;
}
/** cuts: 그 장면이 켠 단면들 — [두 파일에서 같은 것끼리 같은 번호, 이름] */
export function pageLooks(a: SkpPage, b: SkpPage, sa: Styles | undefined, sb: Styles | undefined, cuts: [[number, string][], [number, string][]], f: M4 | null): PageLooks {
  const out: PageLooks = { shadow: new Found(), axes: new Found(), cut: new Found(), style: new Found() };
  /** 두 장면이 다 기억하면 참. 한쪽만 기억하면 그것이 달라진 것이다 */
  const both = (bit: number, key: CmpLookKey, o: Found): boolean => {
    const [x, y] = [(a.flags & bit) !== 0, (b.flags & bit) !== 0];
    if (x !== y) o.looks.push([key, x, y]);
    return x && y;
  };
  if (both(PAGE_USE_SHADOW, 'keepShadow', out.shadow)) {
    if (a.shadowInfo && b.shadowInfo) shadows(out.shadow, a.shadowInfo, b.shadowInfo);
    else out.shadow.blind = !a.shadowInfo !== !b.shadowInfo;
  }
  if (both(PAGE_USE_AXES, 'keepAxes', out.axes)) {
    if (a.axes !== undefined && b.axes !== undefined) axes(out.axes, a.axes ?? WORLD, b.axes ?? WORLD, f);
    else out.axes.blind = a.axes !== b.axes;
  }
  if (both(PAGE_USE_SECTIONS, 'keepCut', out.cut)) {
    const [x, y] = cuts.map((l) => new Map(l)) as [Map<number, string>, Map<number, string>];
    if (x.size !== y.size || [...x.keys()].some((n) => !y.has(n))) out.cut.looks.push(['cut', [...x.values()], [...y.values()]]);
  }
  if (both(PAGE_USE_STYLE, 'keepStyle', out.style)) out.style = styleLooks(a.rendering, sa, b.rendering, sb);
  return out;
}

// ───────────────────────── 글꼴·색 ─────────────────────────

const fontOf = (f: SkpFont | undefined): CmpFont | undefined => {
  if (!f?.face.trim()) return undefined;
  const out: CmpFont = { face: f.face.trim(), bold: !!f.bold, italic: !!f.italic };
  if (f.worldSize !== undefined && f.worldSize > 0) out.height = f.worldSize * MM;
  else if (f.pointSize !== undefined && f.pointSize > 0) out.size = f.pointSize;
  return out;
};
/** 화면이 쓰는 글꼴과 색(scene.ts와 같은 규칙: 자기 것 → 모형 기본값). 색은 '#rrggbb', mat은 그 색을 준 재질 번호 */
export interface NoteLook {
  font?: CmpFont;
  color?: string;
  mat?: number;
  /** 572차: 글의 지시선이 그려지는가(치수는 없음), 끝 표시(그려질 때만 — 읽지 못했으면 null), 치수 글을 놓는 법(읽지 못했으면 null) */
  leader?: boolean;
  arrow?: CmpArrow | null;
  place?: CmpPlace | null;
}
/**
 * 치수 글을 놓는 법. 화면에 같은 그림이 나오는 값은 같은 것으로 적는다(annotations.ts · scene.ts와 같은 규칙):
 * 화면에 맞춘 글에는 위·바깥이 걸리지 않고, 「바깥」은 띄움이 없는 치수선이면 위와 같고 반지름·지름이면 가운데와 같고, 글이 선의 끝에 놓인 반지름·지름은 어느 것이든 끝 너머다
 */
function placeOf(n: SkpDimension, d: SkpAnnotationDefaults | undefined): CmpPlace | null {
  const aligned = n.alignedText ?? d?.dimAlignedText;
  if (aligned === undefined) return null;
  if (!aligned) return 'screen';
  const at = n.textAlignment ?? d?.dimTextAlignment ?? null;
  if (n.kind === 'linear') return at === 'outside' && !(n.offset && Math.hypot(...n.offset) > 0) ? 'above' : at;
  if (n.center && n.arcPoint) {
    const [c, a, t] = [n.center, n.arcPoint, n.attach ?? n.arcPoint];
    const [r, far] = [a, t].map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2])) as [number, number];
    const along = ((a[0] - c[0]) * (t[0] - c[0]) + (a[1] - c[1]) * (t[1] - c[1]) + (a[2] - c[2]) * (t[2] - c[2])) / (r || 1);
    if (along >= r * (1 - 1e-6) && far - along <= 1e-6 * far) return 'center';
  }
  return at === 'outside' ? 'center' : at;
}
export function noteLook(m: SkpModel, n: SkpText | SkpDimension, matColor: (id: number) => string | undefined): NoteLook {
  const d = m.annotationDefaults;
  const kind = 'kind' in n ? 'dim' : 'text';
  const leader = 'kind' in n ? undefined : n.leaderType !== undefined && n.leaderType !== 'none' && !!n.point && !!n.leader && Math.hypot(...n.leader) > 0;
  const id = n.font ?? (kind === 'text' ? d?.textFont : d?.dimFont);
  const font = fontOf(id === undefined ? undefined : m.fonts?.get(id));
  const own = n.material === undefined ? undefined : matColor(n.material);
  const usual = kind === 'text' ? d?.textColor : d?.dimColor;
  const color = own ?? (usual && hex(usual.map((v) => v / 255)));
  return {
    ...(font ? { font } : {}),
    ...(color ? { color } : {}),
    ...(own ? { mat: n.material! } : {}),
    ...('kind' in n ? { arrow: n.arrow ?? d?.dimArrow ?? null, place: placeOf(n, d) } : { leader: leader!, ...(leader ? { arrow: n.arrow ?? d?.leaderArrow ?? null } : {}) }),
  };
}
/** 글꼴이 같은가. 크기를 한쪽만 알면 null(견주지 못함 — 이름과 꼴이 같을 때) */
export function sameFont(a: CmpFont, b: CmpFont): boolean | null {
  if (a.face.toLowerCase() !== b.face.toLowerCase() || a.bold !== b.bold || a.italic !== b.italic) return false;
  if (a.height !== undefined && b.height !== undefined) return Math.abs(a.height - b.height) <= TOL * MM;
  if (a.size !== undefined && b.size !== undefined) return Math.abs(a.size - b.size) < 0.5;
  const none = (f: CmpFont): boolean => f.height === undefined && f.size === undefined;
  return none(a) && none(b) ? true : none(a) || none(b) ? null : false;
}
