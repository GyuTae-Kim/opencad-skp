/**
 * 604차: 만들기 전 점검 가운데 목록에서 읽는 것(DOM 없음) — 구멍과 홈이 얇게 남기거나 서로 만나거나 변에 가까운 것, 짝이 없거나 어긋난 구멍, 두께가 흔한 두께와 다른 판. 화면은 checkview.ts, 형상으로 보는 것(파고듦 · 문 · 서랍)은 convert/clash.ts
 *
 * - 구멍과 홈의 자리와 깊이는 다시 읽지 않는다. 가공 도면(drawlay.ts)과 같은 고리와, 목록이 적은 깊이 · 옆면 구멍의 자리 · 각재의 가공을 그대로 쓴다
 * - 저마다를 부품의 세 축에 나란한 원기둥이나 네모 덩이로 두고 그 사이를 잰다. 비스듬히 놓이거나 네모도 원도 아닌 것은 넓은 면에서 본 고리로 재고, 그것도 없으면 보지 못한 것으로 센다
 * - 일부러 만나게 한 것은 뺀다: 가운데가 같은 것(자리파기 · 접시), 홈의 바닥 안에 통째로 든 구멍, 옆면 구멍의 축이 넓은 면 구멍의 가운데를 지나는 것(캠)
 * - 홈끼리는 재지 않는다. 짜 맞추려고 서로 만나게 파는 것이 보통이다
 * - 일의 양: 부품마다 구멍과 홈의 짝(상자가 한계보다 먼 짝은 건너뜀)과, 구멍 × 윤곽의 토막. 종류(줄)마다 한 번만 본다
 */
import type { P2 } from '../convert/dxf';
import type { Drill, Face } from '../convert/holesets';
import { mouthRow, readMouth } from '../convert/mouths';
import type { Part } from '../convert/outline';
import type { V3 } from '../convert/remesh';
import { chain } from '../convert/trims';
import { seatOf } from './drawlay';
import { nameOrder } from './format';
import type { PlateBarWork, PlateList, PlateLoop, PlateRow } from './protocol';

/** 가까운 정도의 한계(mm): 남는 두께, 변에서의 거리 */
export interface Limits {
  thin: number;
  edge: number;
}
/** 구멍이나 홈 하나를 부르는 것. face: 각재의 면(PlateBarWork.face), side: 판의 옆면에 난 것 */
export interface CutName {
  round: boolean;
  /** 두 끝이나 한 끝이 둥근 긴 것 */
  long?: true;
  /** 지름이나 폭 */
  size: number;
  side?: true;
  face?: PlateBarWork['face'];
}
/** 한 부품에서 찾은 것. floor: 막힌 것의 바닥, skin: 옆면에 난 것에서 넓은 면까지, wall: 두 구멍(홈) 사이, edge: 변까지. left: 남은 거리(0이나 그보다 작으면 뚫었거나 만난다) */
export interface Fault {
  row: number;
  what: 'floor' | 'skin' | 'wall' | 'edge';
  left: number;
  a: CutName;
  b?: CutName;
  /** 그 부품 하나에 같은 것이 몇 군데인가 */
  n: number;
  /** 첫째 것의 자리: 긴 쪽을 가로로 놓고 왼쪽 끝과 아래쪽 끝에서 가운데까지(각재는 길이와 폭) */
  at: P2;
}
/** 축에 나란한 원기둥(축 a, 가운데는 다음 두 축의 차례)이나 네모 덩이 */
type Rod = { a: 0 | 1 | 2; c: P2; r: number; lo: number; hi: number };
type Block = { lo: V3; hi: V3 };
/** 넓은 면에서 본 고리와 깊이의 구간 */
type Prism = { poly: P2[]; lo: number; hi: number };
type Prim = Rod | Block | Prism;
interface Cut {
  name: CutName;
  /** 하나이거나, 끝이 둥근 홈이면 가운데와 두 끝 */
  of: readonly Prim[];
  /** 막힌 쪽에 남은 두께(뚫렸으면 없다) */
  floor?: number;
  /** 옆면에 난 것: 안으로 든 축 */
  into?: 0 | 1;
}
const isRod = (p: Prim): p is Rod => 'r' in p;
const isPrism = (p: Prim): p is Prism => 'poly' in p;
/** 같은 자리로 볼 거리(mm)와, 캠의 가운데에서 벗어나도 되는 거리 */
const [SAME, CAM] = [0.5, 1];

const boxOf = (p: Prim): Block => {
  if (isPrism(p)) return p.poly.reduce<Block>((b, [x, y]) => ({ lo: [Math.min(b.lo[0], x), Math.min(b.lo[1], y), p.lo], hi: [Math.max(b.hi[0], x), Math.max(b.hi[1], y), p.hi] }), { lo: [Infinity, Infinity, p.lo], hi: [-Infinity, -Infinity, p.hi] });
  if (!isRod(p)) return p;
  const [lo, hi]: [V3, V3] = [[0, 0, 0], [0, 0, 0]];
  [lo[p.a], hi[p.a]] = [p.lo, p.hi];
  p.c.forEach((v, k) => { const c = (p.a + 1 + k) % 3; [lo[c], hi[c]] = [v - p.r, v + p.r]; });
  return { lo, hi };
};
const hull = (l: readonly Prim[]): Block => l.map(boxOf).reduce((a, b) => ({ lo: a.lo.map((v, c) => Math.min(v, b.lo[c]!)) as V3, hi: a.hi.map((v, c) => Math.max(v, b.hi[c]!)) as V3 }));
const apart = (a: Block, b: Block): number[] => [0, 1, 2].map((c) => Math.max(a.lo[c]! - b.hi[c]!, b.lo[c]! - a.hi[c]!));
/** 축마다의 사이 → 거리. 모든 축에서 겹치면 0보다 작다 */
const far = (s: readonly number[]): number => { const out = s.filter((v) => v > 0); return out.length ? Math.sqrt(out.reduce((m, v) => m + v * v, 0)) : s.reduce((m, v) => Math.max(m, v), -Infinity); };

const segment = (p: P2, a: P2, b: P2): number => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const l = dx * dx + dy * dy;
  const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
  return Math.hypot(a[0] + t * dx - p[0], a[1] + t * dy - p[1]);
};
const side = (a: P2, b: P2, c: P2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const crossed = (a: P2, b: P2, c: P2, d: P2): boolean => side(a, b, c) > 0 !== side(a, b, d) > 0 && side(c, d, a) > 0 !== side(c, d, b) > 0;
const between = (a: P2, b: P2, c: P2, d: P2): number => (crossed(a, b, c, d) ? 0 : Math.min(segment(a, c, d), segment(b, c, d), segment(c, a, b), segment(d, a, b)));
const within = (l: readonly P2[], [x, y]: P2): boolean => l.reduce((on, a, k) => { const b = l[(k + 1) % l.length]!; return a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) ? !on : on; }, false);
/** 점에서 고리까지. 안이면 0보다 작다 */
const toPoly = (l: readonly P2[], p: P2): number => { const d = l.reduce((m, a, k) => Math.min(m, segment(p, a, l[(k + 1) % l.length]!)), Infinity); return within(l, p) ? -d : d; };
const corners = ({ lo, hi }: Block): P2[] => [[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]];
/** 두 고리의 사이(겹치면 0) */
const polys = (a: readonly P2[], b: readonly P2[]): number => (within(a, b[0]!) || within(b, a[0]!) ? 0 : a.reduce((m, p, i) => b.reduce((n, q, j) => Math.min(n, between(p, a[(i + 1) % a.length]!, q, b[(j + 1) % b.length]!)), m), Infinity));

/** 원기둥의 가운데가 축 x에서 놓인 자리(제 축이 아닌 두 축) */
const mid = (p: Rod, x: number): number => p.c[((x - p.a + 3) % 3) - 1]!;
/** lo ~ hi에서 f가 가장 작은 값. 볼록한 f만(한 자리로만 내려간다) */
function least(lo: number, hi: number, f: (v: number) => number): number {
  let [a, b] = [lo, hi];
  for (let k = 0; k < 40; k++) {
    const [p, q] = [a + (b - a) / 3, b - (b - a) / 3];
    if (f(p) < f(q)) b = q;
    else a = p;
  }
  return Math.min(f((a + b) / 2), f(lo), f(hi));
}
/** 직각으로 놓인 두 원기둥. 볼록한 것끼리라 두 축에 수직인 축 t의 자리마다 가장 가까운 것도 볼록하다 */
function square(a: Rod, b: Rod): number {
  const t = 3 - a.a - b.a;
  const [ca, cb, ma, mb] = [mid(a, t), mid(b, t), mid(a, b.a), mid(b, a.a)];
  const wide = (p: Rod, c: number, v: number): number => Math.sqrt(Math.max(0, p.r * p.r - (v - c) * (v - c)));
  /** a를 t = u에서, b를 t = v에서 자른 두 네모의 축마다의 사이 */
  const gaps = (u: number, v: number): [number, number] => {
    const [wa, wb] = [wide(a, ca, u), wide(b, cb, v)];
    return [Math.max(ma - wa - b.hi, b.lo - ma - wa), Math.max(mb - wb - a.hi, a.lo - mb - wb)];
  };
  const [lo, hi] = [Math.max(ca - a.r, cb - b.r), Math.min(ca + a.r, cb + b.r)];
  if (lo <= hi) {
    const deep = least(lo, hi, (v) => { const [x, y] = gaps(v, v); return Math.max(x, y); });
    if (deep <= 0) return deep;
  }
  return least(ca - a.r, ca + a.r, (u) => least(cb - b.r, cb + b.r, (v) => far([...gaps(u, v), Math.abs(u - v), 0])));
}
/** 누운 원기둥과 위아래로 곧은 덩이: 원기둥을 높이마다 잘라 본다. 가장자리가 가파르므로 각으로 나누고 가장 가까운 데를 좁힌다 */
function lying(p: Prism, q: Rod): number {
  const [c, t] = [mid(q, 2), 1 - q.a];
  const at = (turn: number): number => {
    const [z, w] = [c + q.r * Math.sin(turn), q.r * Math.cos(turn)];
    const [lo, hi]: [V3, V3] = [[0, 0, z], [0, 0, z]];
    [lo[q.a], hi[q.a], lo[t], hi[t]] = [q.lo, q.hi, mid(q, t) - w, mid(q, t) + w];
    return Math.hypot(polys(p.poly, corners({ lo, hi })), Math.max(0, p.lo - z, z - p.hi));
  };
  // 가운데의 높이가 가장 넓다
  if (c >= p.lo && c <= p.hi) return at(0);
  const half = Math.PI / 2;
  const up = c < p.lo ? 1 : -1;
  let [best, turn] = [Infinity, 0];
  for (let k = 0; k <= 16; k++) { const v = at((up * k * half) / 16); if (v < best) [best, turn] = [v, (up * k * half) / 16]; }
  for (let step = half / 32; step > 1e-4; step /= 2) for (const x of [turn - step, turn + step]) { const v = Math.abs(x) <= half ? at(x) : Infinity; if (v < best) [best, turn] = [v, x]; }
  return best;
}
/** 두 덩이의 사이. 0보다 작거나 같으면 만난다 */
export function gapOf(a: Prim, b: Prim): number {
  if (isPrism(a) || isPrism(b)) {
    const [p, q] = isPrism(a) ? [a, b] : [b as Prism, a];
    if (isRod(q)) return q.a === 2 ? far([toPoly(p.poly, q.c) - q.r, Math.max(p.lo - q.hi, q.lo - p.hi)]) : lying(p, q);
    const x = isPrism(q) ? q : { poly: corners(q), lo: q.lo[2], hi: q.hi[2] };
    return Math.hypot(polys(p.poly, x.poly), Math.max(0, p.lo - x.hi, x.lo - p.hi));
  }
  if (!isRod(a) && !isRod(b)) return far(apart(a, b));
  if (isRod(a) && isRod(b)) return a.a === b.a ? far([Math.hypot(a.c[0] - b.c[0], a.c[1] - b.c[1]) - a.r - b.r, Math.max(a.lo - b.hi, b.lo - a.hi)]) : square(a, b);
  const [rod, box] = isRod(a) ? [a, b as Block] : [b as Rod, a];
  const out = [1, 2].map((k) => { const x = (rod.a + k) % 3; return Math.max(box.lo[x]! - mid(rod, x), mid(rod, x) - box.hi[x]!); });
  return far([far(out) - rod.r, Math.max(box.lo[rod.a]! - rod.hi, rod.lo - box.hi[rod.a]!)]);
}

/** 고리를 꺾은선으로(호는 2°마다) */
function lineOf(parts: readonly Part[]): P2[] {
  return parts.flatMap(({ a, round }): P2[] => {
    if (!round) return [a];
    const from = Math.atan2(a[1] - round.c[1], a[0] - round.c[0]);
    const n = Math.max(1, Math.ceil(Math.abs(round.sweep) / (Math.PI / 90)));
    return Array.from({ length: n }, (_, k): P2 => { const t = from + (round.sweep * k) / n; return [round.c[0] + round.r * Math.cos(t), round.c[1] + round.r * Math.sin(t)]; });
  });
}

/** 네모난 자리(lo ~ hi)에서 축 a로 판 홈. along: 길이의 축, ends: 둥근 끝(재는 쪽, 맞은쪽) */
function oblong(a: 0 | 1 | 2, along: number, { lo, hi }: Block, ends: readonly [boolean, boolean]): Prim[] {
  const across = 3 - a - along;
  const r = (hi[across]! - lo[across]!) / 2;
  const mid = { lo: [...lo] as V3, hi: [...hi] as V3 };
  const out: Prim[] = [];
  ends.forEach((on, k) => {
    if (!on) return;
    const at = k ? hi[along]! - r : lo[along]! + r;
    (k ? mid.hi : mid.lo)[along] = at;
    const c = [0, 0, 0];
    [c[along], c[across]] = [at, lo[across]! + r];
    out.push({ a, c: [c[(a + 1) % 3]!, c[(a + 2) % 3]!], r, lo: lo[a], hi: hi[a] });
  });
  return mid.hi[along]! > mid.lo[along]! ? [mid, ...out] : out;
}
/** 두 덩이들의 사이 */
const gapsOf = (a: readonly Prim[], b: readonly Prim[]): number => a.reduce((m, p) => b.reduce((n, q) => Math.min(n, gapOf(p, q)), m), Infinity);

interface Read {
  cuts: Cut[];
  /** 윤곽과, 둥글지 않은 뚫린 자리 */
  rims: P2[][];
  /** 읽지 못했거나 재지 못한 가공이 있다 */
  dim: boolean;
}
/** 판 하나의 구멍과 홈. loops: 그 줄의 고리들(파일 단위), per: 그 단위 하나의 mm */
function plateCuts(r: PlateRow, loops: readonly PlateLoop[], per: number): Read {
  const T = r.size[2];
  const cuts: Cut[] = [];
  let dim = !!(r.side || r.tilt);
  const mm = (k: number): Part[] | null => {
    const l = loops[k];
    if (!l) return null;
    const p = (v: P2): P2 => [v[0] * per, v[1] * per];
    const segs = l.segs.map((s) => (s.kind === 'line' ? { ...s, a: p(s.a), b: p(s.b) } : { ...s, c: p(s.c), r: s.r * per }));
    return chain(segs, 1) ?? chain(segs, -1);
  };
  const outline = loops.findIndex((l) => l.layer === 'OUTLINE');
  const rims: P2[][] = [];
  const rim = mm(outline);
  if (rim) rims.push(lineOf(rim));
  else dim = true;
  /** 넓은 면의 것: 고리와 깊이 */
  const face = (on: number, depth: number, back: boolean, through: boolean, floor: number | undefined): void => {
    const ring = mm(on);
    if (!ring) { dim = true; return; }
    const [lo, hi] = through ? [0, T] : back ? [T - depth, T] : [0, depth];
    const m = mouthRow(readMouth(ring, 1, 0.01), 1);
    const left = floor === undefined ? {} : { floor };
    const seat = seatOf(ring);
    if (m.d !== undefined && seat.at) {
      cuts.push({ name: { round: true, size: m.d }, of: [{ a: 2, c: seat.at, r: m.d / 2, lo, hi }], ...left });
      return;
    }
    const slim = !!m.round && !!m.wide && m.wide <= 50;
    const name: CutName = { round: slim, ...(slim ? { long: true as const } : {}), size: m.wide ?? 0 };
    if (through && !name.round) rims.push(lineOf(ring));
    else if (seat.box && !seat.odd && !m.round) cuts.push({ name, of: [{ lo: [...seat.box[0], lo], hi: [...seat.box[1], hi] }], ...left });
    else cuts.push({ name, of: [{ poly: lineOf(ring), lo, hi }], ...left });
  };
  for (const x of r.mills ?? []) face(x.on, x.depth, !!x.back, x.kind === 'hole', x.kind === 'hole' ? undefined : T - x.depth);
  (r.carves ?? []).forEach((x, i) => {
    const on = r.seats?.[i]?.[0] ?? x.on;
    // 접시 자리는 이어진 구멍이 따로 있고, 접는 선은 일부러 얇게 남긴 것이다
    if (x.kind === 'sink') return;
    if (on === undefined) { dim = true; return; }
    const deep = x.kind === 'tip' ? (x.tip ?? x.depth) : x.depth;
    face(on, deep, !!x.back, false, x.shape?.fold === undefined ? T - deep : undefined);
  });
  for (const x of r.bores ?? []) {
    const ring = mm(x.on[1]);
    if (!ring || x.side > 3) { dim = true; continue; }
    const { box } = seatOf(ring);
    if (!box) { dim = true; continue; }
    const more = x.tip && !x.through ? x.tip.depth - x.depth : 0;
    const flat = x.side < 2;
    const [lo, hi] = flat ? [box[0][0] - (x.side === 1 ? more : 0), box[1][0] + (x.side === 0 ? more : 0)] : [box[0][1] - (x.side === 2 ? more : 0), box[1][1] + (x.side === 3 ? more : 0)];
    cuts.push({ name: { round: true, size: x.d, side: true }, into: flat ? 0 : 1, of: [flat ? { a: 0, c: [(box[0][1] + box[1][1]) / 2, x.z], r: x.d / 2, lo, hi } : { a: 1, c: [x.z, (box[0][0] + box[1][0]) / 2], r: x.d / 2, lo, hi }] });
  }
  for (const x of r.slots ?? []) {
    const ring = mm(x.on[1]);
    const box = ring && x.side < 4 ? seatOf(ring).box : null;
    const end = x.round === 'end';
    const slim = !!x.round && x.round !== 'floor';
    if (box) cuts.push({ name: { round: slim, ...(slim ? { long: true as const } : {}), size: x.wide, side: true }, into: x.side < 2 ? 0 : 1, of: oblong(x.side < 2 ? 0 : 1, x.side < 2 ? 1 : 0, { lo: [...box[0], x.z], hi: [...box[1], x.z + x.wide] }, [x.round === true || (end && (x.tip === 1 || x.open === 2)), x.round === true || (end && (x.tip === 2 || x.open === 1))]) });
    else dim = true;
  }
  return { cuts, rims, dim };
}
/** 각재 하나의 구멍과 홈: 길이 · 아래쪽 면에서 · 앞면에서 */
function barCuts(r: PlateRow): Read {
  const size = r.size;
  const cuts: Cut[] = [];
  let dim = !!(r.side || r.tilt);
  for (const w of r.works ?? []) {
    if (w.kind === 'odd' || w.kind === 'shape' || w.face > 5) dim = true;
    if ((w.kind !== 'hole' && w.kind !== 'slot') || w.face > 5) continue;
    const a = (w.face >> 1) as 0 | 1 | 2;
    const deep = (w.sunk ?? 0) + (w.through ? (w.depth ?? 0) : (w.tip?.depth ?? w.depth ?? 0));
    const full = size[a];
    // 왼쪽 끝 · 아래쪽 면 · 앞면에서 재는 것이 0이다
    const low = w.face === 0 || w.face === 3 || w.face === 4;
    const [lo, hi] = low ? [w.sunk ?? 0, deep] : [full - deep, full - (w.sunk ?? 0)];
    const left = w.through ? {} : { floor: full - deep };
    const slim = w.kind === 'slot' && !!w.round && w.round !== 'floor';
    const name: CutName = { round: w.kind === 'hole' || slim, ...(slim ? { long: true as const } : {}), size: (w.kind === 'hole' ? w.d : w.wide) ?? 0, face: w.face };
    /** at의 첫째와 둘째가 놓인 축 */
    const [p, q] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1];
    if (w.kind === 'hole') {
      const c: P2 = (a + 1) % 3 === p ? [w.at[0], w.at[1]] : [w.at[1], w.at[0]];
      cuts.push({ name, of: [{ a, c, r: (w.d ?? 0) / 2, lo, hi }], ...left });
      continue;
    }
    const [from, to]: [V3, V3] = [[0, 0, 0], [0, 0, 0]];
    [from[a], to[a], from[p!], to[p!], from[q!], to[q!]] = [lo, hi, w.at[0], w.at[0] + (w.len ?? 0), w.at[1], w.at[1] + (w.wide ?? 0)];
    const end = w.round === 'end';
    cuts.push({ name, of: oblong(a, p!, { lo: from, hi: to }, [w.round === true || (end && (w.tipped === 1 || w.open === 2)), w.round === true || (end && (w.tipped === 2 || w.open === 1))]), ...left });
  }
  return { cuts, rims: [], dim };
}
/** 613차: 한 줄의 부품에 난 둥근 구멍들(철물 구멍의 틀 — convert/holesets.ts). 긴 홈은 넣지 않는다. dim: 읽지 못한 가공이 있다 */
export function drillsOf(r: PlateRow, loops: readonly PlateLoop[], unit: PlateList['unit']): { drills: Drill[]; dim: boolean } {
  const { cuts, dim } = r.bar ? barCuts(r) : plateCuts(r, loops, unit === 'in' ? 25.4 : 1);
  return { dim, drills: cuts.flatMap(({ name, of }): Drill[] => {
    const [x] = of as [Prim];
    if (!name.round || name.long || !isRod(x)) return [];
    const full = r.size[x.a];
    const [low, high] = [x.lo <= 0.05, x.hi >= full - 0.05];
    if (!low && !high) return [];
    const at: V3 = [0, 0, 0];
    [at[x.a], at[(x.a + 1) % 3], at[(x.a + 2) % 3]] = [low ? x.lo : x.hi, x.c[0], x.c[1]];
    // 두께는 앞면에서 안으로 잰 것이라, 앞면에서 바깥으로 잰 좌표로 바꾼다
    return [{ face: (x.a === 2 ? (low ? 0 : 1) : 2 + 2 * x.a + (low ? 0 : 1)) as Face, p: [at[0], at[1], 0 - at[2]], d: x.r * 2, depth: low && high ? null : x.hi - x.lo }];
  }) };
}
/** 일부러 만나게 한 것인가 */
function meant(a: Cut, b: Cut): boolean {
  const [[p], [q]] = [a.of, b.of] as [[Prim], [Prim]];
  const lone = a.of.length < 2 && b.of.length < 2;
  if (lone && isRod(p) && isRod(q)) {
    if (p.a === q.a) return Math.hypot(p.c[0] - q.c[0], p.c[1] - q.c[1]) <= SAME && Math.max(p.lo - q.hi, q.lo - p.hi) <= 0.01;
    // 캠: 한 구멍의 축이 더 굵은 구멍의 가운데를 지난다
    const [thin, wide] = p.r <= q.r ? [p, q] : [q, p];
    const t = 3 - p.a - q.a;
    const at = (x: Rod, c: number): number => x.c[(c - x.a + 3) % 3 === 1 ? 0 : 1];
    return Math.abs(at(thin, t) - at(wide, t)) <= CAM && wide.r > thin.r + 1;
  }
  const [rod, other] = a.of.length < 2 && isRod(p) ? [p, b.of] : [q, a.of];
  if (!isRod(rod) || (other === a.of && b.of.length > 1)) return false;
  // 홈의 바닥 안에 통째로 든 구멍
  const [x, y] = [boxOf(rod), hull(other)];
  const inside = [1, 2].every((k) => { const c = (rod.a + k) % 3; return x.lo[c]! >= y.lo[c]! - 0.1 && x.hi[c]! <= y.hi[c]! + 0.1; });
  return inside && Math.max(x.lo[rod.a]! - y.hi[rod.a]!, y.lo[rod.a]! - x.hi[rod.a]!) <= 0.01;
}

/** 한 줄의 부품에서 찾은 것. seen: 본 구멍과 홈의 수, dim: 읽지 못한 가공이 있다, cams: 일부러 만나게 한 것으로 보고 뺀 수 */
export function holesOf(r: PlateRow, row: number, loops: readonly PlateLoop[], unit: PlateList['unit'], { thin, edge }: Limits): { faults: Fault[]; seen: number; dim: boolean; cams: number } {
  const { cuts, rims, dim } = r.bar ? barCuts(r) : plateCuts(r, loops, unit === 'in' ? 25.4 : 1);
  const found = new Map<string, Fault>();
  let cams = 0;
  const add = (what: Fault['what'], left: number, box: Block, a: CutName, b?: CutName): void => {
    const v = Math.max(0, Number(left.toFixed(3)));
    const key = JSON.stringify([what, v.toFixed(2), a, b]);
    const had = found.get(key);
    if (had) had.n++;
    else found.set(key, { row, what, left: v, a, ...(b ? { b } : {}), n: 1, at: [0, 1].map((c) => Number(((box.lo[c]! + box.hi[c]!) / 2).toFixed(3))) as P2 });
  };
  const less = (v: number, most: number): boolean => v < most - 0.01;
  const boxes = cuts.map((c) => hull(c.of));
  cuts.forEach(({ name, of, floor, into }, i) => {
    const box = boxes[i]!;
    if (floor !== undefined && less(floor, thin)) add('floor', floor, box, name);
    if (r.bar) {
      if (name.round) {
        const a = name.face! >> 1;
        const left = [0, 1, 2].reduce((m, c) => (c === a ? m : Math.min(m, box.lo[c]!, r.size[c]! - box.hi[c]!)), Infinity);
        if (less(left, edge)) add('edge', left, box, name);
      }
    } else {
      if (name.side) {
        const left = Math.min(box.lo[2], r.size[2] - box.hi[2]);
        // 넓은 면으로 트인 턱은 얇은 것이 아니다
        if (less(left, thin) && (name.round || left > 0.05)) add('skin', left, box, name);
      }
      if (name.round) {
        let left = Infinity;
        for (const [k, l] of rims.entries()) {
          const [one] = of as [Prim];
          if (isRod(one) && one.a === 2) left = Math.min(left, Math.abs(toPoly(l, one.c)) - one.r);
          else if (isPrism(one)) left = Math.min(left, polyEdge(one.poly, l));
          else {
            // 옆면 구멍: 난 변을 빼고
            const q = corners(box);
            l.forEach((a, j) => {
              const b = l[(j + 1) % l.length]!;
              const c = into!;
              if (!k && Math.abs(a[c] - b[c]) < 0.05 && (Math.abs(a[c] - box.lo[c]!) < 0.05 || Math.abs(a[c] - box.hi[c]!) < 0.05)) return;
              left = Math.min(left, q.reduce((m, p, e) => Math.min(m, between(p, q[(e + 1) % 4]!, a, b)), Infinity));
            });
          }
        }
        if (less(left, edge)) add('edge', left, box, name);
      }
    }
    for (let j = i + 1; j < cuts.length; j++) {
      const other = cuts[j]!;
      if (!name.round && !other.name.round) continue;
      if (far(apart(box, boxes[j]!)) >= thin) continue;
      const left = gapsOf(of, other.of);
      if (!less(left, thin)) continue;
      if (meant(cuts[i]!, other)) { cams++; continue; }
      const [a, b] = [{ name, box }, { name: other.name, box: boxes[j]! }].sort((p, q) => +q.name.round - +p.name.round || p.name.size - q.name.size) as [{ name: CutName; box: Block }, { name: CutName; box: Block }];
      add('wall', left, a.box, a.name, b.name);
    }
  });
  return { faults: [...found.values()], seen: cuts.length + Math.max(0, rims.length - 1), dim, cams };
}
const polyEdge = (a: readonly P2[], b: readonly P2[]): number => a.reduce((m, p, i) => b.reduce((n, q, j) => Math.min(n, between(p, a[(i + 1) % a.length]!, q, b[(j + 1) % b.length]!)), m), Infinity);

/** 두께가 다른 판. like: 쓰는 두께나, 그 재질에서 더 흔한 두께, count: 그 두께인 부품의 수(쓰는 두께를 적었으면 없다) */
export interface Odd {
  row: number;
  like: number | null;
  count?: number;
}
/** 같은 재질에서 이만큼까지 다른 두께는 같은 두께로 그리려던 것일 수 있다(mm): 16과 18, 18과 21은 서로 다른 판이다 */
const NEAR = 1;
/** 목록에 적은 두께와 같은 것으로 볼 차이(mm) */
const ALIKE = 0.1001;
/** 두께가 흔한 두께와 다른 줄들. sizes: 사람이 적은 쓰는 두께(없으면 이 모형에서 같은 재질의 다른 판과 견준다) */
export function oddThick(rows: readonly PlateRow[], sizes: readonly number[]): Odd[] {
  const flat = rows.map((r, row) => ({ r, row, t: r.size[2] })).filter(({ r }) => !r.bar);
  if (sizes.length) return flat.filter(({ t }) => !sizes.some((v) => Math.abs(v - t) <= ALIKE)).map(({ row, t }) => ({ row, like: sizes.reduce((m, v) => (Math.abs(v - t) < Math.abs(m - t) ? v : m), sizes[0]!) }));
  const mark = (r: PlateRow): string => JSON.stringify([...r.mats].sort(nameOrder));
  const use = (t: number, of: string): { n: number; area: number } => flat.reduce((s, x) => (mark(x.r) === of && Math.abs(x.t - t) <= ALIKE ? { n: s.n + x.r.count, area: s.area + x.r.count * x.r.size[0] * x.r.size[1] } : s), { n: 0, area: 0 });
  return flat.flatMap(({ r, row, t }): Odd[] => {
    const of = mark(r);
    const mine = use(t, of);
    let best = null as { t: number; n: number; area: number } | null;
    for (const x of flat) {
      const by = Math.abs(x.t - t);
      if (by <= ALIKE || by > NEAR || mark(x.r) !== of) continue;
      const its = use(x.t, of);
      if ((its.n > mine.n || (its.n === mine.n && its.area > mine.area)) && (!best || its.n > best.n)) best = { t: x.t, ...its };
    }
    return best ? [{ row, like: best.t, count: best.n }] : [];
  });
}

/** 짝이 맞지 않는 구멍: joins의 몇째 붙은 자리에서, 또는 붙은 판이 없는 옆면 구멍(lone의 몇째) */
export type Unmatched = { join: number; what: 'only' | 'off' | 'size'; pairs: number[] } | { lone: number };
/** 목심이나 나사의 구멍으로 볼 가장 큰 지름(mm). 이보다 굵은 것(경첩의 컵 35, 배선 구멍)은 짝이 없는 것이 맞다 */
const DOWEL = 20;
/** 「맞닿는 판과 구멍 맞춤」이 읽은 것 가운데 짝이 없거나 어긋나거나 크기가 다른 것. 같은 자리의 같은 것은 하나로 */
export function unmatched({ joins = [], lone = [] }: Pick<PlateList, 'joins' | 'lone'>): Unmatched[] {
  return [
    ...joins.flatMap((j, join) => (['only', 'off', 'size'] as const).flatMap((what): Unmatched[] => { const pairs = j.pairs.flatMap((p, k) => (p.what === what && (what !== 'only' || (p.a ?? p.b)!.d <= DOWEL) ? [k] : [])); return pairs.length ? [{ join, what, pairs }] : []; })),
    ...lone.map((_, k) => ({ lone: k })),
  ];
}
