/**
 * 616차: 현장에서 잰 벽에 가구를 맞추는 셈(순수 셈, DOM 없음) — 들어가는지, 어디에서 몇 mm 모자라는지, 필러의 네 변과 걸레받이의 높이, 다리의 조절, 상판의 벽 쪽 깎을 선, 콘센트와 배관의 구멍. 화면은 fitview.ts, 그림은 fitlay.ts, 판을 더하고 뚫는 것은 convert/fit.ts다.
 * 전에는 도면의 곧은 벽과 현장의 기운 벽을 사람이 견줘 필러와 걸레받이를 손으로 다시 셈했다.
 *
 * - 자리: X는 왼쪽 벽 앞에 세운 수직 줄에서 오른쪽으로, y는 뒤벽의 두 귀를 이은 곧은 줄에서 방 쪽으로, z는 바닥의 가장 높은 데에서 위로(mm). 가구는 가장 높은 바닥에 수평으로 놓는다
 * - 잰 점 사이는 곧게 잇고, 잰 데에서 REACH까지만 이어 본다. 그 밖과 넣지 않은 값은 곧은 것으로 보지 않고 모르는 것(null)이다. 모르는 것이 든 답은 내지 않고 무엇을 재지 않았는지 준다
 * - 가구의 자리는 설치도(install.ts)의 벽의 틀에서 잰 상자다(u는 벽을 보고 오른쪽, v는 벽에서 앞으로). 뒤벽이 배부르면 가장 나온 데에 닿게 가구를 앞으로 민다
 * - 틈은 가구의 앞면의 줄과 뒤의 줄 가운데 좁은 쪽이고, 필러는 앞면(판의 가장 앞)의 줄에서 자른다. 앞이 더 넓은 귀(둔각)면 뒤 모서리가 벽에 걸리지 않게 눕혀 켤 각을 준다
 * - 617차: 귀에서 옆 벽의 가구와 만나는 쪽은 그 가구의 앞면까지가 필러다(inleft · inright). 옆 벽의 가구가 귀를 비우고 서 있으면(hollow) 두 벽의 필러가 귀에서 만나므로, 왼쪽 귀의 것을 두께만큼 넓혀 옆 벽의 필러가 그 앞에 닿게 한다
 * - 필러의 가장 좁고 넓은 폭은 사람이 넣는다. 벗어나면 그렇다고 말하고, 고르는 것은 사람이다
 * - 629차: 귀에서 만나는 벽들에 함께 맞출 때는 놓이는 자리와 벽의 줄을 fitwalls.ts가 정해 준다(posed): 벽은 가구와 나란하지 않을 수 있고, 귀에서 만나는 쪽은 옆 벽의 줄이다
 * - 일의 양: 가구의 수 × 잰 점의 수, 구멍마다 그 가구의 부품 수
 */
import type { Box } from './install';

export type N = number | null;
export type P2 = [number, number];
/** z: 바닥의 가장 높은 데에서의 높이, w: 벽과 벽 사이, l: 수직 줄에서 왼쪽 벽까지 */
export interface WidthAt { z: N; w: N; l: N }
/** 귀 하나. a · b · c: 뒤벽을 따라, 옆벽을 따라, 두 점 사이의 대각선. deep · by: 뒤벽에서 deep만큼 앞에서 직각보다 벌어진 거리(좁아졌으면 음수). long: 옆벽의 길이 */
export interface Corner { a: N; b: N; c: N; deep: N; by: N; long: N }
/** x: 왼쪽 벽에서, back · front: 수평 줄에서 바닥까지(벽 쪽 · 가구의 앞줄) */
export interface FloorAt { x: N; back: N; front: N }
/** h: 바닥에서 천장까지 */
export interface CeilAt { x: N; h: N }
/** out: 두 귀를 이은 줄에서 방 쪽으로 나온 거리(들어갔으면 음수) */
export interface BowAt { x: N; out: N }
export const THINGS = { post: '튀어나온 기둥이나 보', pipe: '배관', outlet: '콘센트', vent: '환풍구' } as const;
export type ThingKind = keyof typeof THINGS;
export type Side = 'back' | 'left' | 'right';
/** x: 왼쪽 벽에서(옆벽이면 뒤 귀에서), z: 바닥에서 밑까지, d: 나온 깊이(기둥만). 배관은 둥글고 w가 지름이다 */
export interface ThingAt { kind: ThingKind; on: Side; x: N; z: N; w: N; h: N; d: N }
export interface Site {
  widths: WidthAt[];
  corners: [Corner, Corner];
  floor: FloorAt[];
  ceiling: CeilAt[];
  bow: BowAt[];
  things: ThingAt[];
  /** 624차: 왼쪽 벽과 오른쪽 벽의 배부름(x는 귀에서 그 벽을 따라, out은 방 쪽으로). 625차: 「현장 벽에 맞추기」에서도 잰 값을 넣는다 */
  beside?: [BowAt[], BowAt[]];
}
export const freshCorner = (): Corner => ({ a: null, b: null, c: null, deep: null, by: null, long: null });
export const freshSite = (): Site => ({ widths: [], corners: [freshCorner(), freshCorner()], floor: [], ceiling: [], bow: [], things: [] });
export interface FitRules {
  /** 필러의 가장 좁은 폭과 가장 넓은 폭 */
  least: number;
  most: number;
  /** still(617차): 놓인 자리 그대로 */
  place: 'mid' | 'left' | 'right' | 'still';
  /** 구멍의 둘레에 더 낼 여유 */
  room: number;
  /** 걸레받이가 앞면에서 들어간 거리 */
  inset: number;
  /** 넣을 것 */
  sides: boolean;
  between: boolean;
  top: boolean;
  kick: boolean;
  /** 617차: 상판의 뒤와 옆을 벽까지 넓히고 깎는다 */
  trim: boolean;
  /** 618차: 누운 판에서 기둥만큼 따낸다(없으면 따낸다) */
  notch?: boolean;
}
/** 놓을 가구 하나. face: 판의 가장 앞(v), low: 밑판의 밑(다리나 걸레받이가 드는 높이. 모르면 null), kicked: 모형에 이미 걸레받이가 있다 */
export interface FitUnit {
  key: string;
  box: Box;
  face: number;
  how: 'floor' | 'hung' | 'over';
  low: N;
  kicked: boolean;
  /** 밑판보다 아래로 내려온 판(바닥까지 온 옆판)마다의 폭과, 그 높이에서 살이 있는 앞뒤의 구간(v). 걸레받이는 그 사이에만 든다 */
  feet?: { u0: number; u1: number; runs: P2[] }[];
  /** 얹힌 상판처럼 어느 가구에도 들지 않은 누운 판 */
  slab?: true;
  /** 귀에서 만나는 옆 벽의 가구: 자리만 차지한다. 그쪽은 벽이 아니라 이 가구의 앞면까지가 필러다 */
  guest?: true;
  /** 617차: guest의 판들이 벽을 따라 차지한 폭(손잡이는 빼고)과, 이 벽의 앞줄 너머에서 시작해 귀를 비웠는가 */
  edge?: P2;
  hollow?: true;
  /** 629차: 귀에 놓여 두 벽에 모두 닿는 장(ㄱ자). side: 귀가 있는 쪽, inner: 옆 벽을 따라간 다리의 앞줄(u). guest면 이 벽을 따라간 다리가 차지한 폭이 [inner, 먼 끝]이고, 그 앞면은 leg */
  ell?: { side: 0 | 1; inner: number; leg: number; low: N; kicked: boolean };
  /** 629차: 누운 판에서 이 벽을 보는 변의 두 끝(u)과, 그 두 끝에서 벽과 직각으로 선 변이 앞으로 간 데(v). 비스듬한 끝이면 null */
  rim?: { lo: number; hi: number; ends: [N, N] };
}
/** 벽의 줄에 물을 것. 하나만 맞출 때는 Walls, 함께 맞출 때는 fitwalls.ts의 것이다 */
export type Lines = Pick<Walls, 'site' | 'slope' | 'plumb' | 'wide' | 'leveled' | 'ceiled' | 'bowed' | 'span' | 'left' | 'right' | 'into' | 'turns' | 'floor' | 'ceil' | 'inFrom' | 'away' | 'heights' | 'along' | 'rear' | 'rears' | 'sideAt'> & { /** 벽이 가구와 나란하지 않으면: 벽에서 잰 네모(왼쪽 · 오른쪽 X와 나온 깊이)의 네 귀 */ quad?(x0: number, x1: number, deep: number, z: number): P2[] | null };
/** 629차: 벽들에 함께 맞춰 정한 자리 */
export interface Posed {
  walls: Lines;
  dx: number;
  dy: number;
  /** 왼쪽 귀와 오른쪽 귀에서 함께 맞추는 옆 벽을 만나나. 만나면 거기 놓인 가구들의 높이의 구간 */
  joined: readonly [readonly P2[] | null, readonly P2[] | null];
  /** 이 벽에서 잰 바닥의 가장 높은 데가 함께 맞추는 벽들의 가장 높은 데보다 낮은 만큼(0보다 작거나 같다). 가구는 가장 높은 데에 수평으로 놓는다 */
  drop: number;
}
/** 잰 데에서 이만큼까지는 이어 본다(mm. 화면에 적는다) */
export const REACH = 300;
/** 끝수, 걸린 것으로 볼 높이, 구멍 앞에 비워 둘 거리(mm) */
const [EPS, HUNG, CLEAR] = [0.05, 200, 20];
/** 걸레받이의 두께로 볼 깊이와, 이보다 짧으면 두지 않는 길이(mm) */
const [BACK, SCRAP] = [25, 50];

/** 잰 점들을 곧게 이은 것 */
export class Line {
  readonly pts: P2[];
  constructor(l: readonly (readonly [N, N])[]) {
    const some = l.filter((p): p is P2 => p[0] !== null && p[1] !== null).sort((a, b) => a[0] - b[0]);
    this.pts = some.filter((p, i) => !i || p[0] - some[i - 1]![0] > EPS);
  }
  /** 두 점이 있어야 기운 것을 안다 */
  get known(): boolean {
    return this.pts.length > 1;
  }
  at(p: number): N {
    const l = this.pts;
    if (!l.length || p < l[0]![0] - REACH - EPS || p > l.at(-1)![0] + REACH + EPS) return null;
    if (l.length < 2) return Math.abs(p - l[0]![0]) <= 1 ? l[0]![1] : null;
    let k = 1;
    while (k < l.length - 1 && l[k]![0] < p) k++;
    const [a, b] = [l[k - 1]!, l[k]!];
    return a[1] + ((b[1] - a[1]) * (p - a[0])) / (b[0] - a[0]);
  }
  /** 두 자리 사이에서 꺾이는 데 */
  within(lo: number, hi: number): number[] {
    return this.pts.flatMap(([p]) => (p > lo + EPS && p < hi - EPS ? [p] : []));
  }
}
/** 옆벽이 앞으로 1 mm 갈 때마다 방 안으로 들어오는 만큼. 재지 않았거나 세모가 되지 않으면 null */
export function slopeOf({ a, b, c, deep, by }: Corner): N {
  if (a !== null && b !== null && c !== null && a > 0 && b > 0 && c > Math.abs(a - b) && c < a + b) {
    const cos = (a * a + b * b - c * c) / (2 * a * b);
    return cos / Math.sqrt(1 - cos * cos);
  }
  return deep !== null && by !== null && deep > 0 ? 0 - by / deep : null;
}
/** 배부른 옆벽의 줄: 귀에서 벽을 따라 잰 자리와 나온 만큼을, 뒤벽에서 앞으로 간 거리와 방 안으로 들어온 만큼으로 옮긴다. 잰 데의 밖은 REACH까지 잇고 그 뒤로는 그대로 둔다 */
function sideLine(bow: readonly BowAt[], slope: N): P2[] {
  const l = new Line(bow.map((x) => [x.x, x.out]));
  if (!l.known || slope === null) return [];
  const [a, b] = [l.pts[0]![0], l.pts.at(-1)![0]];
  const h = Math.hypot(1, slope);
  return [...(a > EPS ? [Math.max(0, a - REACH)] : []), ...l.pts.map((p) => p[0]), b + REACH].map((t): P2 => { const out = l.at(t)!; return [(t - slope * out) / h, (slope * t + out) / h]; });
}

/** 잰 벽들. 모르는 것은 null */
export class Walls {
  private readonly l: Line;
  private readonly w: Line;
  private readonly back: Line;
  private readonly front: Line;
  private readonly high: Line;
  readonly bow: Line;
  readonly slope: [N, N];
  /** 624차: 두 옆벽이 앞으로 가며 방 안으로 들어온 만큼([y, 들어온 만큼], 가까운 것부터). 배부름을 모르면 비었다: 기움만 따라간다 */
  private readonly sides: [P2[], P2[]];
  /** 왼쪽 벽에서 잰 거리의 시작 */
  private readonly from: number;
  constructor(readonly site: Site) {
    const { widths, corners, floor, ceiling, bow } = site;
    this.l = new Line(widths.map((x) => [x.z, x.l === null ? null : 0 - x.l]));
    this.w = new Line(widths.map((x) => [x.z, x.w]));
    const top = floor.flatMap((x) => (x.x === null ? [] : [x.back, x.front])).reduce<number>((m, v) => (v === null ? m : Math.min(m, v)), Infinity);
    this.from = this.l.pts[0]?.[1] ?? 0;
    const down = (v: N): N => (v === null ? null : top - v);
    const at = (x: N): N => (x === null ? null : this.from + x);
    this.back = new Line(floor.map((x) => [at(x.x), down(x.back)]));
    this.front = new Line(floor.map((x) => [at(x.x), down(x.front)]));
    this.bow = new Line(bow.map((x) => [at(x.x), x.out]));
    this.slope = [slopeOf(corners[0]), slopeOf(corners[1])];
    this.sides = this.slope.map((s, k) => sideLine(site.beside?.[k] ?? [], s)) as [P2[], P2[]];
    this.high = new Line(ceiling.map((x) => { const p = at(x.x); const z = p === null ? null : this.back.at(p); return [p, x.h === null || z === null ? null : x.h + z]; }));
  }
  /** 왼쪽 벽이 수직 줄에서 얼마나 기울었는지 재었나 */
  get plumb(): boolean {
    return this.l.known && this.w.known;
  }
  get wide(): boolean {
    return this.w.pts.length > 0;
  }
  get leveled(): boolean {
    return this.back.known || this.front.known;
  }
  get ceiled(): boolean {
    return this.high.known;
  }
  get bowed(): boolean {
    return this.bow.known;
  }
  /** 뒤벽의 두 귀를 이은 줄에서 그 X의 벽이 나온 만큼. 높이 z는 함께 맞출 때만 쓴다 */
  rear(x: number, _z = 0): N {
    return this.bow.at(x);
  }
  /** 뒤벽이 꺾이는 데 */
  rears(lo: number, hi: number, _z = 0): number[] {
    return this.bow.within(lo, hi);
  }
  /** 옆벽을 따라 귀에서 x만큼 간 데가 뒤벽의 줄에서 앞으로 간 거리 */
  sideAt(_side: 0 | 1, x: number, _z: number): N {
    return x;
  }
  span(z: number): N {
    return this.w.at(z);
  }
  left(z: number, y: number): N {
    const x = this.l.at(z);
    const s = this.into(0, y);
    return x === null || s === null ? null : x + s;
  }
  /** 옆벽이 뒤벽의 줄에서 y만큼 앞에서 방 안으로 들어온 만큼. side: 0 왼쪽, 1 오른쪽 */
  into(side: 0 | 1, y: number): N {
    const [l, s] = [this.sides[side], this.slope[side]];
    if (!l.length) return y > EPS ? (s === null ? null : s * y) : 0;
    const k = l.findIndex((p) => p[0] >= y);
    if (k <= 0) return k ? l.at(-1)![1] + s! * (y - l.at(-1)![0]) : l[0]![1];
    const [a, b] = [l[k - 1]!, l[k]!];
    return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0]);
  }
  /** 옆벽이 lo와 hi 사이에서 꺾이는 데(뒤벽의 줄에서 앞으로) */
  turns(side: 0 | 1, lo: number, hi: number): number[] {
    return this.sides[side].flatMap(([y]) => (y > lo + EPS && y < hi - EPS ? [y] : []));
  }
  right(z: number, y: number): N {
    const [x, w] = [this.l.at(z), this.w.at(z)];
    const s = this.into(1, y);
    return x === null || w === null || s === null ? null : x + w - s;
  }
  floor(x: number, at: 'back' | 'front'): N {
    return this[at].at(x);
  }
  ceil(x: number): N {
    return this.high.at(x);
  }
  /** 왼쪽 벽에서 잰 거리 → X. 그 높이의 벽에서 */
  inFrom(x: number, z: number): N {
    const l = this.l.at(z);
    return l === null ? null : l + x;
  }
  /** 왼쪽 벽의 가장 낮은 잰 자리에서의 거리 */
  away(x: number): number {
    return x - this.from;
  }
  heights(lo: number, hi: number): number[] {
    return [...new Set([...this.l.within(lo, hi), ...this.w.within(lo, hi)])].sort((a, b) => a - b);
  }
  along(what: 'front' | 'back' | 'high', lo: number, hi: number): number[] {
    return this[what].within(lo, hi);
  }
}

export type StripKind = 'left' | 'right' | 'between' | 'inleft' | 'inright' | 'top' | 'kick';
/** 필러나 걸레받이 하나: 앞에서 본 고리(X · z, 반시계)와 앞면의 자리(y) */
export interface Strip {
  kind: StripKind;
  /** 옆이나 아래의 가구들(units의 몇째) */
  units: number[];
  /** 모르는 것이 있어 그릴 수 없으면 null */
  ring: P2[] | null;
  y: number;
  /** 네 변의 길이: 아래 · 위 · 가구 쪽 · 벽 쪽. 위의 필러와 걸레받이는 아래 · 위 · 왼쪽 · 오른쪽 */
  sides: [number, number, number, number];
  /** 가장 좁은 폭(높이)과 가장 넓은 폭 */
  low: number;
  high: number;
  /** 벽 쪽 변이 두 끝을 이은 줄에서 가장 벗어난 거리와 그 높이(또는 X) */
  bend: { by: number; at: number } | null;
  /** 벽 쪽 변을 눕혀 켤 각(도). 앞이 좁아 곧게 켜도 되면 0 */
  bevel: number;
  /** 사람이 정한 가장 좁은 폭보다 좁거나 가장 넓은 폭보다 넓다: 말만 하고 판으로 더하지 않는다. floor: 바닥을 재지 않아 가구의 밑까지만, lap: 옆 벽의 필러가 닿게 두께만큼 넓혔다 */
  notes: ('narrow' | 'wide' | 'floor' | 'lap')[];
}
/** 판으로 더할 것인가 */
export const added = (s: Strip): boolean => !!s.ring && !s.notes.some((n) => n === 'narrow' || n === 'wide');
export type Lack = 'width' | 'plumb' | 'reach' | 'left' | 'right' | 'floor' | 'front' | 'ceiling' | 'bow' | 'along';
/** 들어가지 않는 데. by: 모자란 만큼 */
export interface Short {
  /** end(629차): 함께 맞출 때 벽을 만나는 먼 끝 하나 */
  what: 'width' | 'top' | 'thing' | 'end';
  by: number;
  side?: 0 | 1;
  units: number[];
  /** 폭: 왼쪽이 가장 좁은 높이와 오른쪽이 가장 좁은 높이, 앞줄인가 */
  at?: { z: number; front: boolean }[];
  thing?: number;
}
export interface HoleAsk {
  /** site.things의 몇째 */
  thing: number;
  unit: number;
  on: Side;
  round: boolean;
  /** 벽의 틀에서의 네모: 뒤벽이면 u와 z, 옆벽이면 v와 z(모형의 자리) */
  box: [a0: number, a1: number, z0: number, z1: number];
}
export interface FitReport {
  /** 모형의 u에 더하면 X, v에 더하면 y */
  dx: N;
  dy: number;
  /** 높이마다 남는 폭(재지 않은 데는 null) */
  spare: { z: number; by: N }[];
  /** 두 쪽의 가장 좁은 틈을 더한 것. 모르면 null */
  slack: N;
  /** 가구의 폭을 모두 이만큼 넓히면(음수면 줄이면) 두 필러가 가장 좁은 폭이 된다 */
  grow: N;
  strips: Strip[];
  /** 617차: 옆 벽의 가구와 만나는 귀마다 두 가구(units의 몇째)와 그 사이 */
  corners: { kind: 'inleft' | 'inright'; unit: number; guest: number; gap: number }[];
  shorts: Short[];
  /** 가구마다 네 귀의 다리: 뒤 왼쪽 · 뒤 오른쪽 · 앞 왼쪽 · 앞 오른쪽(바닥에서 밑판까지) */
  legs: { unit: number; at: [N, N, N, N] }[];
  /** 상판마다: 벽을 따라 X와 그 자리에서 벽까지의 틈, 두 끝의 틈(뒤 · 앞) */
  tops: { unit: number; back: { x: number; gap: number }[] | null; left: [N, N] | null; right: [N, N] | null; /** 625차: 옆 벽이 배부르면 앞뒤의 자리(v)마다의 틈(뒤에서 앞으로) */ bends?: { left?: P2[]; right?: P2[] } }[];
  holes: HoleAsk[];
  /** 자리를 정할 수 없거나 앞에 가구가 없는 콘센트와 배관 */
  astray: { thing: number; why: 'unknown' | 'none' }[];
  lacks: Lack[];
}
const least = (l: readonly number[]): number => l.reduce((m, v) => Math.min(m, v), Infinity);
const most = (l: readonly number[]): number => l.reduce((m, v) => Math.max(m, v), -Infinity);
const all = (l: readonly N[]): l is number[] => l.every((v) => v !== null);
const far = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const length = (l: readonly P2[]): number => l.slice(1).reduce((s, p, i) => s + far(l[i]!, p), 0);
const shared = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1, b1) - Math.max(a0, b0);
/** 꺾은선이 두 끝을 이은 줄에서 가장 벗어난 데. axis: 자리를 적을 축 */
function bendOf(l: readonly P2[], axis: 0 | 1): Strip['bend'] {
  const [a, b] = [l[0]!, l.at(-1)!];
  const long = far(a, b);
  let best = { by: 0, at: 0 };
  for (const p of l.slice(1, -1)) { const by = Math.abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / long; if (by > best.by) best = { by, at: p[axis] }; }
  return best.by > EPS ? best : null;
}
/** 거의 한 줄에 놓인 점과 겹친 점을 뺀다 */
const tidy = (l: readonly P2[]): P2[] => { const one = l.filter((p, i) => far(p, l[(i + l.length - 1) % l.length]!) > EPS); return one.filter((p, i) => { const [a, b] = [one[(i + one.length - 1) % one.length]!, one[(i + 1) % one.length]!]; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-3 * far(a, b); }); };

/** rows: 줄마다 왼쪽부터의 가구들(units의 몇째). thick: 필러의 두께 */
export function fitOf(site: Site, rules: FitRules, units: readonly FitUnit[], rows: readonly (readonly number[])[], thick = 0, posed: Posed | null = null): FitReport {
  const w: Lines = posed?.walls ?? new Walls(site);
  const lacks = new Set<Lack>();
  const own = units.filter((x) => !x.slab);
  const [u0, u1] = [least(own.map((x) => x.box.u0)), most(own.map((x) => x.box.u1))];
  const none: FitReport = { dx: null, dy: 0, spare: [], slack: null, grow: null, strips: [], corners: [], shorts: [], legs: [], tops: [], holes: [], astray: [], lacks: [] };
  if (!own.length) return none;
  // 함께 맞추면 자리는 귀에서 만나는 벽이 정한다: 먼 끝에 벽이 없을 수 있다
  if (!posed) { if (!w.wide) lacks.add('width'); else if (!w.plumb) lacks.add('plumb'); }
  // ── 앞뒤: 배부른 벽의 가장 나온 데에 닿게 ──
  /** 두 귀 사이 어디에 놓일지 아직 모르므로 가구의 폭 둘레까지 본다 */
  if (!w.bowed) lacks.add('bow');
  const dy = posed ? posed.dy : w.bowed ? most([...(w as Walls).bow.pts.map((p) => p[1]), 0]) : 0;
  // ── 좌우 ──
  /** 가구마다 볼 높이들과 앞뒤 */
  const spots = own.flatMap((x) => [...new Set([x.box.z0, ...w.heights(x.box.z0, x.box.z1), x.box.z1])].flatMap((z) => [x.box.v0 + dy, ...([0, 1] as const).flatMap((k) => w.turns(k, x.box.v0 + dy, x.box.v1 + dy)), x.box.v1 + dy].map((y, front) => ({ x, z, y: Math.max(0, y), front: !!front }))));
  const lefts = spots.map((s) => ({ ...s, wall: w.left(s.z, s.y) }));
  const rights = spots.map((s) => ({ ...s, wall: w.right(s.z, s.y) }));
  const tight = (l: typeof lefts, gap: (s: (typeof lefts)[number]) => number): (typeof lefts)[number] | null => l.reduce<(typeof lefts)[number] | null>((m, s) => (s.wall === null ? m : !m || gap(s) < gap(m) - 1e-9 ? s : m), null);
  const [gl, gr] = [(s: { x: FitUnit; wall: N }): number => s.x.box.u0 - s.wall!, (s: { x: FitUnit; wall: N }): number => s.wall! - s.x.box.u1];
  const [tl, tr] = [tight(lefts, gl), tight(rights, gr)];
  if ((posed ? w.wide : w.plumb) && [...(posed?.joined[0] ? [] : lefts), ...(posed?.joined[1] ? [] : rights)].some((s) => s.wall === null)) {
    if (w.slope[0] === null && !posed?.joined[0]) lacks.add('left');
    if (w.slope[1] === null && !posed?.joined[1]) lacks.add('right');
    if (spots.some((s) => w.left(s.z, 0) === null || w.right(s.z, 0) === null)) lacks.add('reach');
  }
  // 한 데라도 모르면 거기가 가장 좁을 수 있다: 자리도 틈도 정하지 않는다
  const [knownL, knownR] = [lefts, rights].map((l) => w.plumb && l.every((s) => s.wall !== null)) as [boolean, boolean];
  const sure = knownL && knownR;
  const slack = sure && !posed ? gl(tl!) + gr(tr!) : null;
  const ends = [...new Set([least(own.map((x) => x.box.z0)), ...w.heights(least(own.map((x) => x.box.z0)), most(own.map((x) => x.box.z1))), most(own.map((x) => x.box.z1))])];
  const spare = posed ? [] : ends.map((z) => { const v = w.span(z); return { z, by: v === null ? null : v - (u1 - u0) }; });
  let dx: N = posed?.dx ?? null;
  if (posed) void 0;
  else if (rules.place === 'left' ? knownL : rules.place === 'right' ? knownR : sure) dx = rules.place === 'still' ? 0 : rules.place === 'left' ? rules.least - gl(tl!) : rules.place === 'right' ? gr(tr!) - rules.least : (gr(tr!) - gl(tl!)) / 2;
  const shorts: Short[] = [];
  // 거의 같은 데가 여럿이면 아래와 벽 쪽부터 말한다
  if (slack !== null && slack < 2 * rules.least - EPS) shorts.push({ what: 'width', by: 2 * rules.least - slack, units: [], at: ([[lefts, gl, tl!], [rights, gr, tr!]] as const).map(([l, gap, t]) => l.find((s) => gap(s) < gap(t) + EPS)!).map(({ z, front }) => ({ z, front })) });
  // 함께 맞출 때: 귀가 아닌 끝에 벽이 있으면 필러가 들 만큼 남아야 한다
  if (posed) ([[lefts, gl, tl, 1], [rights, gr, tr, -1]] as const).forEach(([l, gap, t, s], side) => {
    if (posed.joined[side] || !t || l.some((x) => x.wall === null)) return;
    const left = gap(t) + s * posed.dx;
    const { z, front } = l.find((x) => gap(x) < gap(t) + EPS)!;
    if (left < rules.least - EPS) shorts.push({ what: 'end', side: side as 0 | 1, by: rules.least - left, units: [], at: [{ z, front }] });
  });
  // 어디에 놓일지 모르면 바닥과 천장은 왼쪽 벽에서의 자리로 어림한다
  const off = dx ?? ((w.span(ends[0]!) ?? w.site.widths.find((x) => x.w !== null)?.w ?? u1 - u0) - u1 - u0) / 2;
  const X = (u: number): number => u + off;

  // ── 필러 ──
  const strips: Strip[] = [];
  const floorOf = (x: FitUnit): boolean => x.box.z0 <= HUNG && x.how === 'floor';
  if (!w.leveled) lacks.add('floor');
  else if (!w.along('front', -Infinity, Infinity).length) lacks.add('front');
  const judge = (low: number, high: number): Strip['notes'] => [...(low < rules.least - EPS ? ['narrow' as const] : []), ...(high > rules.most + EPS ? ['wide' as const] : [])];
  const sideStrip = (kind: 'left' | 'right', i: number): Strip => {
    const { box, face } = units[i]!;
    const y = face + dy;
    const s = kind === 'left' ? 1 : -1;
    const wall = (z: number): N => (kind === 'left' ? w.left(z, Math.max(0, y)) : w.right(z, Math.max(0, y)));
    const inner = X(kind === 'left' ? box.u0 : box.u1);
    const ground = floorOf(units[i]!);
    const under = (x: number): N => (ground ? w.floor(x, 'front') : box.z0);
    const at = under(inner);
    const lowest = at ?? box.z0;
    const near = wall(lowest);
    const foot = near === null ? null : (under(near) ?? box.z0);
    const line = dx === null || foot === null ? null : [foot, ...w.heights(foot, box.z1), box.z1].map((z): [N, number] => [wall(z), z]);
    /** 필러의 두께만큼 뒤에서 앞면까지 벽이 들어온 기울기 */
    const side = kind === 'left' ? 0 : 1;
    const back = thick > 0 && y > thick ? thick : 0;
    const slope = w.slope[side] === null || !back ? w.slope[side] : (w.into(side, y)! - w.into(side, y - back)!) / back;
    const bevel = slope === null || slope >= 0 ? 0 : (Math.atan(0 - slope) * 180) / Math.PI;
    if (!line || line.some(([x]) => x === null)) return { kind, units: [i], ring: null, y, sides: [0, 0, 0, 0], low: 0, high: 0, bend: null, bevel, notes: [] };
    const outer = line as P2[];
    const wide = outer.map(([x]) => s * (inner - x));
    const [foot2, top]: [P2, P2] = [[inner, lowest], [inner, box.z1]];
    const ring = kind === 'left' ? [foot2, top, ...[...outer].reverse()] : [top, foot2, ...outer];
    // 아래 변은 벽과 바닥이 만나는 데부터 가구의 옆까지
    return { kind, units: [i], ring: tidy(ring), y, sides: [far(outer[0]!, foot2), far(outer.at(-1)!, top), box.z1 - lowest, length(outer)], low: least(wide), high: most(wide), bend: bendOf(outer, 1), bevel, notes: [...judge(least(wide), most(wide)), ...(ground && at === null ? ['floor' as const] : [])] };
  };
  const corners: FitReport['corners'] = [];
  /** 옆 벽의 가구 g의 앞면에서 이 벽의 가구 i까지 */
  const cornerStrip = (kind: 'inleft' | 'inright', g: number, i: number): Strip | null => {
    const [a, b] = [units[g]!, units[i]!];
    const s = kind === 'inleft' ? 1 : -1;
    const [from, to] = kind === 'inleft' ? [a.edge?.[1] ?? a.box.u1, b.box.u0] : [a.edge?.[0] ?? a.box.u0, b.box.u1];
    const gap = s * (to - from);
    corners.push({ kind, unit: i, guest: g, gap });
    const [z0, z1] = [Math.max(a.box.z0, b.box.z0), Math.min(a.box.z1, b.box.z1)];
    if (gap < Math.max(1, EPS) || z1 - z0 < 50) return null;
    const lap = kind === 'inleft' && a.hollow ? thick : 0;
    const [p, q] = [X(from - lap), X(to)].sort((m, n) => m - n) as P2;
    const ground = floorOf(a) && floorOf(b);
    const feet = [p, q].map((x) => (ground ? w.floor(x, 'front') : z0));
    const [m, n] = feet.map((v) => v ?? z0) as P2;
    return { kind, units: [i], ring: dx === null ? null : tidy([[q, n], [q, z1], [p, z1], [p, m]]), y: b.face + dy, sides: [Math.hypot(q - p, n - m), q - p, z1 - m, z1 - n], low: gap, high: gap, bend: null, bevel: 0, notes: [...judge(gap, gap), ...(feet.includes(null) ? ['floor' as const] : []), ...(lap > 0 ? ['lap' as const] : [])] };
  };
  /** 함께 맞추는 옆 벽의 가구가 그 앞을 가린다: 거기에는 필러가 들지 않는다. 먼 끝에 벽이 없으면 그쪽도 */
  const covered = (k: 0 | 1, { box }: FitUnit): boolean => !!posed && (posed.joined[k] ? posed.joined[k]!.some(([a, b]) => shared(a, b, box.z0, box.z1) >= 50) : !w.wide);
  if (w.plumb || posed) for (const row of rows) {
    const l = row.filter((i) => !units[i]!.slab);
    if (!l.length) continue;
    if (rules.sides) for (const [kind, i] of [['left', l[0]!], ['right', l.at(-1)!]] as const) {
      if (units[i]!.guest) { const next = kind === 'left' ? l[1] : l.at(-2); const x = next === undefined || units[next]!.guest ? null : cornerStrip(kind === 'left' ? 'inleft' : 'inright', i, next); if (x) strips.push(x); continue; }
      if (covered(kind === 'left' ? 0 : 1, units[i]!)) continue;
      const x = sideStrip(kind, i); if (!x.ring || x.high > EPS) strips.push(x); }
    if (rules.between) l.slice(1).forEach((i, k) => {
      const [a, b] = [units[l[k]!]!, units[i]!];
      if (a.guest || b.guest) return;
      const gap = b.box.u0 - a.box.u1;
      const [z0, z1] = [Math.max(a.box.z0, b.box.z0), Math.min(a.box.z1, b.box.z1)];
      if (gap < Math.max(1, rules.least) - EPS || gap > rules.most + EPS || z1 - z0 < 50) return;
      const [p, q] = [X(a.box.u1), X(b.box.u0)];
      const ground = floorOf(a) && floorOf(b);
      const feet = [p, q].map((x) => (ground ? w.floor(x, 'front') : z0));
      const [m, n] = feet.map((v) => v ?? z0) as P2;
      strips.push({ kind: 'between', units: [l[k]!, i], ring: dx === null ? null : tidy([[q, n], [q, z1], [p, z1], [p, m]]), y: Math.min(a.face, b.face) + dy, sides: [Math.hypot(gap, n - m), gap, z1 - m, z1 - n], low: gap, high: gap, bend: null, bevel: 0, notes: feet.includes(null) ? ['floor'] : [] });
    });
  }

  // ── 천장 ──
  if (!w.ceiled) lacks.add('ceiling');
  const upper = units.map((_, i) => i).filter((i) => !units[i]!.slab && !units[i]!.guest && !units.some((o, j) => j !== i && !o.slab && o.box.z0 >= units[i]!.box.z1 - 1 && shared(o.box.u0, o.box.u1, units[i]!.box.u0, units[i]!.box.u1) > 5)).sort((a, b) => units[a]!.box.u0 - units[b]!.box.u0);
  const groups: number[][] = [];
  for (const i of upper) {
    const last = groups.at(-1);
    const o = last && units[last.at(-1)!]!;
    if (o && Math.abs(o.box.z1 - units[i]!.box.z1) <= 0.5 && Math.abs(o.face - units[i]!.face) <= 0.5 && units[i]!.box.u0 - o.box.u1 <= rules.most + EPS) last!.push(i);
    else groups.push([i]);
  }
  const wallward = (kind: 'left' | 'right', i: number): boolean => strips.some((s) => s.kind === kind && s.units[0] === i && s.ring);
  if (w.ceiled) for (const g of groups) {
    const [a, b] = [units[g[0]!]!, units[g.at(-1)!]!];
    const z = a.box.z1;
    const y = a.face + dy;
    const [e0, e1] = [X(a.box.u0), X(b.box.u1)];
    const over = [e0, ...w.along('high', e0, e1), e1].map((x) => w.ceil(x));
    if (!all(over)) { lacks.add('ceiling'); continue; }
    if (least(over) < z - EPS) { shorts.push({ what: 'top', by: z - least(over), units: g }); continue; }
    const [lw, rw] = [wallward('left', g[0]!) ? w.left(z, y) : null, wallward('right', g.at(-1)!) ? w.right(z, y) : null];
    const [p, q] = [lw ?? e0, rw ?? e1];
    const roof = [p, ...w.along('high', p, q), q].map((x): [number, N] => [x, w.ceil(x)]);
    if (!all(roof.map((r) => r[1]))) { lacks.add('ceiling'); continue; }
    const line = roof as P2[];
    const gaps = line.map((r) => r[1] - z);
    // 가구는 들어가지만 옆 필러의 자리에서 천장이 더 처졌으면 필러를 그 위에 두지 않는다
    if (!rules.top || least(gaps) < -EPS || most(gaps) <= EPS || most(gaps) > rules.most + EPS) continue;
    // 두 끝은 벽을 따라간다
    const tilt = (x: number, zz: number, on: N, side: 'left' | 'right'): number => (on === null ? x : ((side === 'left' ? w.left(zz, y) : w.right(zz, y)) ?? x));
    const top = line.map(([x, zz], k): P2 => [k === 0 ? tilt(x, zz, lw, 'left') : k === line.length - 1 ? tilt(x, zz, rw, 'right') : x, zz]);
    strips.push({ kind: 'top', units: g, ring: dx === null ? null : tidy([[p, z], [q, z], ...[...top].reverse()]), y, sides: [q - p, length(top), far([p, z], top[0]!), far([q, z], top.at(-1)!)], low: least(gaps), high: most(gaps), bend: bendOf(top, 0), bevel: 0, notes: judge(least(gaps), most(gaps)).filter((n) => n !== 'wide') });
  }

  // ── 걸레받이와 다리 ──
  const legs: FitReport['legs'] = [];
  const stands = (x: FitUnit): boolean => floorOf(x) && !x.slab && x.low !== null && x.low > 20;
  const base = units.map((_, i) => i).filter((i) => stands(units[i]!)).sort((a, b) => units[a]!.box.u0 - units[b]!.box.u0);
  for (const i of base) {
    const { box, low } = units[i]!;
    const on = (u: number, at: 'back' | 'front'): N => { const f = w.floor(X(u), at); return f === null ? null : low! - f; };
    legs.push({ unit: i, at: [on(box.u0, 'back'), on(box.u1, 'back'), on(box.u0, 'front'), on(box.u1, 'front')] });
  }
  const runs: number[][] = [];
  for (const i of base) {
    const last = runs.at(-1);
    const o = last && units[last.at(-1)!]!;
    if (o && Math.abs(o.low! - units[i]!.low!) <= 0.5 && Math.abs(o.face - units[i]!.face) <= 0.5 && units[i]!.box.u0 - o.box.u1 <= rules.most + EPS) last!.push(i);
    else runs.push([i]);
  }
  /**
   * 629차: 귀에서 만나는 두 걸레받이의 끝. 이 벽의 것은 옆 벽의 걸레받이의 앞까지 가고, 왼쪽 귀에서는 두께만큼 더 가서 그 끝을 덮는다. 귀의 ㄱ자 장은 제 다리의 앞줄까지다. 바닥까지 온 귀의 필러가 막은 데에는 두지 않는다
   * side: 어느 귀인가, i: 그 끝의 가구, corner: 옆 벽의 것인 귀의 ㄱ자 장. 옆 벽의 가구와 만나지 않으면 null
   */
  const meet = (side: 0 | 1, i: number): { x: number; corner: number[] } | null => {
    if (!posed?.joined[side]) return null;
    const s = side ? 1 : -1;
    const own = units[i]!.ell;
    if (own?.side === side) return { x: X(own.inner + s * rules.inset) - (side ? 0 : thick), corner: [] };
    const row = rows.find((l) => l.includes(i));
    const next = row?.[row.indexOf(i) + s];
    const o = next === undefined ? null : units[next]!;
    if (!o?.guest || !floorOf(o) || strips.some((x) => x.kind === (side ? 'inright' : 'inleft') && x.units[0] === i && added(x))) return null;
    if (o.ell) return o.ell.kicked ? null : { x: X(o.ell.inner + s * rules.inset) - (side ? 0 : thick), corner: [next!] };
    const edge = side ? (o.edge?.[0] ?? o.box.u0) : (o.edge?.[1] ?? o.box.u1);
    return Math.abs(edge - (side ? units[i]!.box.u1 : units[i]!.box.u0)) > rules.most + EPS ? null : { x: X(edge + s * rules.inset) - (side || !o.hollow ? 0 : thick), corner: [] };
  };
  if (rules.kick) for (const g of runs) {
    if (g.some((i) => units[i]!.kicked)) continue;
    const [a, b] = [units[g[0]!]!, units[g.at(-1)!]!];
    const z = a.low!;
    const y = a.face + dy - rules.inset;
    const [lw, rw] = [wallward('left', g[0]!) ? w.left(0, Math.max(0, y)) : null, wallward('right', g.at(-1)!) ? w.right(0, Math.max(0, y)) : null];
    const [ml, mr] = [lw === null ? meet(0, g[0]!) : null, rw === null ? meet(1, g.at(-1)!) : null];
    const [p, q] = [lw ?? ml?.x ?? X(a.box.u0), rw ?? mr?.x ?? X(b.box.u1)];
    const sharing = [...g, ...(ml?.corner ?? []), ...(mr?.corner ?? [])];
    // 바닥까지 온 옆판이 있으면 그 사이마다 하나씩
    const feet = sharing.flatMap((i) => (units[i]!.feet ?? []).flatMap((x): P2[] => (x.runs.some(([v0, v1]) => shared(v0, v1, y - dy - BACK, y - dy) > EPS) ? [[X(x.u0), X(x.u1)]] : []))).sort((m, n) => m[0] - n[0]);
    // 633차: 가구가 벽에 들어가지 않아 벽이 옆판을 지나간 데에서도, 걸레받이는 벽과 옆판 어느 쪽도 지나지 않는다(was · next: 그 사이의 옆판)
    const spans: [s0: number, s1: number, was: number, next: number][] = [];
    let [from, was] = [p, -Infinity];
    for (const [m, n] of feet) { spans.push([from, Math.min(m, q), was, m]); [from, was] = [Math.max(from, n), Math.max(was, n)]; }
    spans.push([from, q, was, Infinity]);
    for (const [s0, s1, left, right] of spans) {
      if (s1 - s0 < SCRAP) continue;
      const under = sharing.filter((i) => shared(X(units[i]!.box.u0), X(units[i]!.box.u1), s0, s1) > EPS);
      // 벽과 옆판 사이는 바닥까지 온 필러가 막는다
      if (!under.length) continue;
      const ground = [s0, ...w.along('front', s0, s1), s1].map((x): [number, N] => [x, w.floor(x, 'front')]);
      if (dx === null || !all(ground.map((r) => r[1]))) { strips.push({ kind: 'kick', units: under, ring: null, y, sides: [0, 0, 0, 0], low: 0, high: 0, bend: null, bevel: 0, notes: [] }); continue; }
      const line = ground as P2[];
      const tall = line.map((r) => z - r[1]);
      // 짧은 높이라 옆벽의 기움은 위와 아래의 두 점으로
      const [tp, tq] = [lw === null || s0 !== p ? s0 : Math.max(left, w.left(z, Math.max(0, y)) ?? s0), rw === null || s1 !== q ? s1 : Math.min(right, w.right(z, Math.max(0, y)) ?? s1)];
      strips.push({ kind: 'kick', units: under, ring: tidy([...line, [tq, z], [tp, z]]), y, sides: [length(line), tq - tp, tall[0]!, tall.at(-1)!], low: least(tall), high: most(tall), bend: bendOf(line, 0), bevel: 0, notes: [] });
    }
  }

  // ── 상판 ──
  const tops = units.flatMap((x, unit): FitReport['tops'] => {
    if (!x.slab) return [];
    const { box, rim = { lo: x.box.u0, hi: x.box.u1, ends: [x.box.v1, x.box.v1] } } = x;
    const [p, q] = [X(rim.lo), X(rim.hi)];
    const back = [p, ...w.rears(p, q, box.z1), q].map((v): { x: number; gap: N } => { const b = w.rear(v, box.z1); return { x: v, gap: b === null || !w.bowed ? null : box.v0 + dy - b }; });
    // 옆벽 가까이에서 끝난 것만 그 벽에 맞춘다
    const end = (side: 'left' | 'right', ...at: number[]): N[] | null => {
      const k = side === 'left' ? 0 : 1;
      if (dx === null || (k ? u1 - rim.hi : rim.lo - u0) > 50 || rim.ends[k] === null || posed?.joined[k]) return null;
      return [box.v0, ...at, rim.ends[k]].map((v): N => { const wall = side === 'left' ? w.left(box.z1, Math.max(0, v + dy)) : w.right(box.z1, Math.max(0, v + dy)); return wall === null ? null : side === 'left' ? p - wall : wall - q; });
    };
    const bent = (side: 'left' | 'right'): { [k in typeof side]?: P2[] } => {
      const far = rim.ends[side === 'left' ? 0 : 1];
      if (far === null) return {};
      const at = w.turns(side === 'left' ? 0 : 1, box.v0 + dy, far + dy).map((y) => y - dy);
      const l = at.length ? end(side, ...at) : null;
      return l && all(l) ? { [side]: [box.v0, ...at, far].map((v, i): P2 => [v, l[i]!]) } : {};
    };
    const bends = { ...bent('left'), ...bent('right') };
    if (w.bowed && back.some((b) => b.gap === null)) lacks.add('along');
    return [{ unit, back: back.some((b) => b.gap === null) ? null : (back as { x: number; gap: number }[]), left: end('left') as [N, N] | null, right: end('right') as [N, N] | null, ...(bends.left || bends.right ? { bends } : {}) }];
  });

  // ── 튀어나온 것과 뚫린 것 ──
  const holes: HoleAsk[] = [];
  const astray: FitReport['astray'] = [];
  site.things.forEach((t, thing) => {
    const round = t.kind === 'pipe';
    const [x, z, wide] = [t.x, t.z === null ? null : t.z + (posed?.drop ?? 0), t.w];
    const tall = round ? wide : t.h;
    if (x === null || z === null || wide === null || tall === null) { astray.push({ thing, why: 'unknown' }); return; }
    const mid_ = t.on === 'back' ? w.inFrom(x + wide / 2, z + tall / 2) : w.sideAt(t.on === 'left' ? 0 : 1, x + wide / 2, z + tall / 2);
    const from = posed ? (mid_ === null ? null : mid_ - wide / 2) : t.on === 'back' ? w.inFrom(x, z + tall / 2) : x;
    if (dx === null || from === null || (t.on !== 'back' && !w.plumb && !posed)) { astray.push({ thing, why: 'unknown' }); return; }
    if (t.kind === 'post') {
      if (t.d === null) { astray.push({ thing, why: 'unknown' }); return; }
      const hit = units.flatMap((o, i): Short[] => {
        const { box } = o;
        const tallest = shared(z, z + tall, box.z0, box.z1);
        if (t.on === 'back') {
          const bow = w.rear(from + wide / 2, z + tall / 2) ?? 0;
          const four = w.quad?.(from, from + wide, t.d!, z + tall / 2);
          if (four) { const l = clipped(four, X(box.u0), X(box.u1), box.v0 + dy, box.v1 + dy); const wideOf = (k: 0 | 1): number => most(l.map((p) => p[k])) - least(l.map((p) => p[k])); const by = l.length > 2 ? Math.min(wideOf(0), wideOf(1)) : 0; return Math.min(by, tallest) > EPS ? [{ what: 'thing', by, units: [i], thing }] : []; }
          const by = [shared(from, from + wide, X(box.u0), X(box.u1)), bow + t.d! - (box.v0 + dy), tallest];
          return least(by) > EPS ? [{ what: 'thing', by: Math.min(by[0]!, by[1]!), units: [i], thing }] : [];
        }
        const wall = t.on === 'left' ? w.left(z + tall / 2, from + wide / 2) : w.right(z + tall / 2, from + wide / 2);
        if (wall === null) { astray.push({ thing, why: 'unknown' }); return []; }
        const into = t.on === 'left' ? wall + t.d! - X(box.u0) : X(box.u1) - (wall - t.d!);
        const by = [into, shared(from, from + wide, box.v0 + dy, box.v1 + dy), tallest];
        return least(by) > EPS ? [{ what: 'thing', by: into, units: [i], thing }] : [];
      });
      // 가장 많이 겹친 가구부터
      for (const x of hit.sort((a, b) => b.by - a.by)) shorts.push(x);
      return;
    }
    const r = rules.room;
    const box: HoleAsk['box'] = t.on === 'back' ? [from - dx - r, from - dx + wide + r, z - r, z + tall + r] : [from - dy - r, from - dy + wide + r, z - r, z + tall + r];
    const mid = [(box[0] + box[1]) / 2, z + tall / 2] as const;
    const fits = units.map((_, i) => i).filter((i) => { const { box: b, slab, guest } = units[i]!; return !slab && !guest && mid[1] > b.z0 && mid[1] < b.z1 && (t.on === 'back' ? mid[0] > b.u0 && mid[0] < b.u1 : mid[0] > b.v0 && mid[0] < b.v1); });
    const unit = t.on === 'back' ? fits[0] : fits.sort((p, q) => (t.on === 'left' ? units[p]!.box.u0 - units[q]!.box.u0 : units[q]!.box.u1 - units[p]!.box.u1))[0];
    // 귀에서 만나는 벽의 것은 그 벽에 붙은 가구에만 낸다: 사이에 옆 벽의 가구가 있으면 그 벽에서 본다
    const side = t.on === 'left' ? 0 : 1;
    const wall = unit === undefined || t.on === 'back' || !posed?.joined[side] ? null : side ? w.right(z + tall / 2, from + wide / 2) : w.left(z + tall / 2, from + wide / 2);
    if (unit === undefined || (wall !== null && Math.abs(wall - X(side ? units[unit]!.box.u1 : units[unit]!.box.u0)) > rules.most + EPS)) { astray.push({ thing, why: 'none' }); return; }
    holes.push({ thing, unit, on: t.on, round, box });
  });
  return { dx, dy, spare, slack, grow: slack === null ? null : slack - 2 * rules.least, strips, corners, shorts, legs, tops, holes, astray: astray.filter((a, i) => astray.findIndex((b) => b.thing === a.thing) === i), lacks: [...lacks] };
}

/** 618차: 기둥 하나가 차지한 자리(모형의 u · v와 바닥에서의 높이, 여유까지)와, 거기 걸린 부품들. cut: 누운 판이라 따낼 것, hits: 그 밖의 것 */
export interface PostCut {
  thing: number;
  box: Box;
  cut: number[];
  hits: number[];
  /** 629차: 벽이 가구와 나란하지 않으면 기둥의 네 귀(u · v, 여유까지). box는 그것을 두른 네모다 */
  quad?: P2[];
}
/** 볼록한 고리에서 네모 안의 몫 */
export function clipped(l: readonly P2[], u0: number, u1: number, v0: number, v1: number): P2[] {
  let out = [...l];
  for (const [c, at, s] of [[0, u0, 1], [0, u1, -1], [1, v0, 1], [1, v1, -1]] as const) out = out.flatMap((p, i): P2[] => { const q = out[(i + 1) % out.length]!; const [a, b] = [s * (p[c] - at), s * (q[c] - at)]; const t = a / (a - b); return [...(a >= 0 ? [p] : []), ...((a > 0 && b < 0) || (a < 0 && b > 0) ? [[p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])] as P2] : [])]; });
  return out;
}
/** 누운 판으로 볼 가장 두꺼운 것(mm) */
const LYING = 80;
export function postsIn(site: Site, r: Pick<FitReport, 'dx' | 'dy'>, room: number, parts: readonly FitPart[], w: Lines = new Walls(site)): PostCut[] {
  if (r.dx === null) return [];
  return site.things.flatMap((t, thing): PostCut[] => {
    if (t.kind !== 'post' || t.on !== 'back' || t.x === null || t.z === null || t.w === null || t.h === null || t.d === null) return [];
    const from = w.inFrom(w.quad ? t.x + t.w / 2 : t.x, t.z + t.h / 2);
    if (from === null) return [];
    const four = w.quad?.(from - t.w / 2 - room, from + t.w / 2 + room, t.d + room, t.z + t.h / 2)?.map(([u, v]): P2 => [u - r.dx!, v - r.dy]);
    if (w.quad && !four) return [];
    const out = (w.rear(from + t.w / 2, t.z + t.h / 2) ?? 0) + t.d - r.dy;
    const box: Box = four ? { u0: least(four.map((p) => p[0])), u1: most(four.map((p) => p[0])), v0: -1e4, v1: most(four.map((p) => p[1])), z0: t.z, z1: t.z + t.h } : { u0: from - r.dx! - room, u1: from - r.dx! + t.w + room, v0: -1e4, v1: out + room, z0: t.z, z1: t.z + t.h };
    const met = parts.filter(({ box: b }) => shared(b.u0, b.u1, box.u0, box.u1) > EPS && shared(b.v0, b.v1, box.v0, box.v1) > EPS && shared(b.z0, b.z1, box.z0, box.z1) > EPS && (!four || (() => { const l = clipped(four, b.u0, b.u1, b.v0, b.v1); return l.length > 2 && Math.min(most(l.map((p) => p[0])) - least(l.map((p) => p[0])), most(l.map((p) => p[1])) - least(l.map((p) => p[1]))) > EPS; })()));
    const lying = (p: FitPart): boolean => p.board && p.box.z1 - p.box.z0 <= LYING && p.box.z1 - p.box.z0 < 0.5 * Math.min(p.box.u1 - p.box.u0, p.box.v1 - p.box.v0);
    return met.length ? [{ thing, box, ...(four ? { quad: four } : {}), cut: met.filter(lying).map((p) => p.i), hits: met.filter((p) => !lying(p)).map((p) => p.i) }] : [];
  });
}

/** 부품 하나: 벽의 틀에서의 상자. 판이 아니면(철물 · 각재) board가 아니다 */
export interface FitPart {
  i: number;
  box: Box;
  board: boolean;
}
/** 구멍을 낼 판과 걸리는 것들. cut: 뚫을 판(구멍이 통째로 드는 것만), off: 판의 끝에 걸친다, hits: 그 자리에 있는 다른 부품 */
export function holeIn({ box: [a0, a1, z0, z1], on }: HoleAsk, parts: readonly FitPart[]): { cut: number | null; off: boolean; hits: number[] } {
  const axis = on === 'back' ? (['v0', 'v1'] as const) : (['u0', 'u1'] as const);
  const [c0, c1] = on === 'back' ? (['u0', 'u1'] as const) : (['v0', 'v1'] as const);
  const deep = (p: FitPart): number => (on === 'right' ? 0 - p.box[axis[1]] : p.box[axis[0]]);
  const meets = (p: FitPart): boolean => shared(a0, a1, p.box[c0], p.box[c1]) > EPS && shared(z0, z1, p.box.z0, p.box.z1) > EPS;
  const thick = (p: FitPart): number => p.box[axis[1]] - p.box[axis[0]];
  // 벽과 나란한 판: 그 쪽의 두께가 다른 두 쪽보다 얇다
  const flat = parts.filter((p) => p.board && thick(p) < 0.5 * Math.min(p.box[c1] - p.box[c0], p.box.z1 - p.box.z0) && meets(p)).sort((p, q) => deep(p) - deep(q));
  const panel = flat[0];
  if (!panel) return { cut: null, off: false, hits: parts.filter(meets).map((p) => p.i) };
  const whole = panel.box[c0] < a0 + EPS && panel.box[c1] > a1 - EPS && panel.box.z0 < z0 + EPS && panel.box.z1 > z1 - EPS;
  /** 판의 앞뒤로 비워 둘 데 */
  const [lo, hi] = [panel.box[axis[0]] - (on === 'right' ? CLEAR : 1e6), panel.box[axis[1]] + (on === 'right' ? 1e6 : CLEAR)];
  const hits = parts.filter((p) => p !== panel && meets(p) && shared(lo, hi, p.box[axis[0]], p.box[axis[1]]) > EPS).map((p) => p.i);
  return { cut: whole ? panel.i : null, off: !whole, hits };
}
