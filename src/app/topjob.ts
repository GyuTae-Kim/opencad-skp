/**
 * 627차: 상판을 나누고 잇기의 셈(순수 셈, DOM 없음) — 위에서 본 상판의 윤곽에서 이음을 둘 수 있는 자리를 구하고, 넣은 한도를 모두 지키며 이음이 가장 적은 나눔을 찾고, 사람이 정한 이음을 다시 본다. 화면은 topview.ts, 나누는 것은 convert/fit.ts(FitAsk.splits), 값의 기억은 topstore.ts다.
 *
 * - 상판은 곧은 줄(일자), 안쪽 귀가 하나(ㄱ자)나 둘(ㄷ자)인 줄로 본다. 이음은 줄에 직각으로 가로지르거나 안쪽 귀에서 시작한다. 귀마다 하나다: 앞의 줄이 지나가거나(곧게) 뒤의 줄이 지나가거나(곧게) 귀를 반으로 나눈다(45°)
 * - 자리는 줄의 앞 변을 따라 잰다. 되는 자리는 구간으로 구한다(걸음으로 찾지 않는다): 이음의 수는 이 구간들을 끝에서 끝까지 이어 가며 구하므로 가장 적은 것이다
 * - 토막이 원판에 드는지는 그 토막을 두른 네모로 본다: 결의 쪽의 길이와 직각의 폭. 이음의 여유를 더하고 원판에서 다듬을 테두리를 뺀다. 무게는 구멍을 뺀 넓이 × 두께 × 밀도다
 * - 629차: 45°로 나눈 두 토막은 반 바퀴 돌려 비스듬한 끝을 마주 댄 네모 하나로도 앉혀 본다(convert/mitre.ts). 원판이 그만큼 줄 때만 그렇게 센다
 * - 이음이 가장 적은 것 가운데 원판이 가장 적은 것은 자리를 걸음마다 대어 본다. 토막 여섯까지는 한 장에 앉히는 법을 모두 본다(끝에서 끝까지 자르는 재단). 모두 대어 보지 못했으면 그렇다고 말한다(sure)
 * - 받침까지의 거리: 이음의 앞에서 20 · 50 · 80% 되는 세 점이 모두 그만큼 안에 있는 것. 뒤판은 이음의 한 끝에만 닿으므로 받침이 아니다
 * - 일의 양: 되는 자리의 수의 (이음의 수)제곱까지(TRIES에서 걸음을 넓힌다) × 토막 수의 3제곱승
 */
import type { P2 } from '../convert/dxf';
import { mateOf } from '../convert/mitre';

export type N = number | null;
export type Corner = 'butt' | 'mitre' | 'both';
export type Grain = 'leg' | 'one' | 'any';
/** 넣은 한도(mm · kg). null이면 보지 않는다 */
export interface TopRules {
  /** 원판: 결 쪽의 길이와 폭 */
  sheets: readonly { l: number; w: number }[];
  /** 원판의 네 변에서 다듬을 폭, 톱날, 이음마다 토막에 더할 여유 */
  trim: number;
  kerf: number;
  spare: number;
  grain: Grain;
  corner: Corner;
  /** 이음에서 구멍 · 따낸 자리까지, 끝 · 귀 · 다른 이음까지 */
  hole: N;
  end: N;
  /** 이음의 곁에 받침이 이 안에 있어야 한다, 받침에서 이만큼은 떨어져야 한다 */
  near: N;
  off: N;
  /** 한 토막의 길이와 무게 */
  long: N;
  kg: N;
}
export interface Top {
  /** 위에서 본 윤곽(반시계)과 뚫린 구멍들 */
  ring: readonly P2[];
  holes: readonly (readonly P2[])[];
  /** mm²마다의 무게(kg). 밀도를 모르면 null */
  dense: N;
  /** 밑에서 받치는 선 판들(위에서 본 볼록한 둘레) */
  posts: readonly (readonly P2[])[];
}
/** 이음 하나: 줄 k의 앞 변을 따라 s만큼 간 데, 또는 귀 k의 갈래. first: 앞의 줄이 귀까지 지나간다, last: 뒤의 줄이 지나간다 */
export type Seam = { leg: number; s: number } | { at: number; how: 'first' | 'last' | 'mitre' };
/** 곧은 줄 하나: 앞 변의 시작점과 방향, 안쪽, 되는 구간(끝의 기운 변을 뺀 것), 폭 */
export interface Leg {
  p: P2;
  d: P2;
  n: P2;
  lo: number;
  hi: number;
  long: number;
  wide: number;
}
export type Lack = 'shape';
export interface Shape {
  /** 같은 줄에 놓인 점을 뺀 윤곽 */
  ring: P2[];
  legs: Leg[];
  /** 안쪽 귀(ring의 몇째)들. 줄 k와 k + 1의 사이 */
  corners: number[];
  /** 기둥처럼 따낸 자리들 */
  nicks: P2[][];
}
const sub = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const dot = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];
const cross = (a: P2, b: P2): number => a[0] * b[1] - a[1] * b[0];
const on = (p: P2, d: P2, t: number): P2 => [p[0] + d[0] * t, p[1] + d[1] * t];
const size = (a: P2): number => Math.hypot(a[0], a[1]);
const unit = (a: P2): P2 => { const l = size(a) || 1; return [a[0] / l, a[1] / l]; };
export const areaOf = (l: readonly P2[]): number => l.reduce((s, p, i) => s + cross(p, l[(i + 1) % l.length]!), 0) / 2;
/** 안쪽 귀로 볼 가장 작은 꺾임(도)과, 그 귀의 두 앞 변의 가장 짧은 길이(mm): 이보다 짧으면 기둥만큼 따낸 자리다. 배부른 벽을 따른 뒤 변은 조금씩만 꺾인다 */
const [BEND, EDGE] = [25, 350];
/** 대어 볼 나눔의 수의 한도(이음이 하나 늘 때마다 앉히는 법이 세 배라 그만큼 줄인다)와 걸음(mm), 앉히는 법을 모두 볼 토막의 수 */
const TRIES = 30000;
const STEPS = [10, 25, 50, 100, 250] as const;
const ALL = 6;
/** 두 이음 사이의 가장 짧은 거리(넣지 않았을 때) */
const LEAST = 1;
/** 이음이 구멍의 둘레에 닿은 것으로 볼 거리(mm) */
const TOUCHING = 0.01;
const EPS = 1e-6;

/** 겹친 점과 곧은 변의 가운데 점을 뺀다 */
function tidy(l: readonly P2[]): P2[] {
  let r = l.filter((p, i) => size(sub(p, l[(i + l.length - 1) % l.length]!)) > 0.01);
  r = r.filter((p, i) => { const [a, b] = [r[(i + r.length - 1) % r.length]!, r[(i + 1) % r.length]!]; return Math.abs(cross(sub(p, a), sub(b, p))) > 1e-4 * size(sub(p, a)) * size(sub(b, p)) || dot(sub(p, a), sub(b, p)) < 0; });
  return areaOf(r) < 0 ? r.reverse() : r;
}
/** face: 앞이 보는 쪽(알면). 일자는 앞 변과 뒤 변의 길이가 같아 이것으로 가른다 */
export function shapeOf(top: Pick<Top, 'ring'>, face: P2 | null = null): Shape | Lack {
  const ring = tidy(top.ring);
  const N = ring.length;
  if (N < 3) return 'shape';
  const at = (i: number): P2 => ring[((i % N) + N) % N]!;
  const turn = (i: number): number => { const [a, b] = [unit(sub(at(i), at(i - 1))), unit(sub(at(i + 1), at(i)))]; return (Math.atan2(cross(a, b), dot(a, b)) * 180) / Math.PI; };
  const inner = ring.flatMap((_, i) => (turn(i) < -BEND ? [i] : []));
  const corners = inner.filter((i) => size(sub(at(i), at(i - 1))) >= EDGE && size(sub(at(i + 1), at(i))) >= EDGE);
  // 따낸 자리: 이어진 안쪽 귀들과 그 앞뒤의 점
  const nicks: P2[][] = [];
  const rest = inner.filter((i) => !corners.includes(i));
  for (const i of rest) { if (rest.includes((i + N - 1) % N)) continue; let j = i; while (rest.includes((j + 1) % N) && (j + 1) % N !== i) j = (j + 1) % N; const l = [at(i - 1)]; for (let k = i; ; k = (k + 1) % N) { l.push(at(k)); if (k === j) break; } l.push(at(j + 1)); nicks.push(l); }
  if (corners.length > 2) return 'shape';
  // 두 귀는 가운데 줄의 앞 변의 두 끝이다
  if (corners.length === 2 && (corners[0]! + 1) % N !== corners[1] && (corners[1]! + 1) % N !== corners[0]) return 'shape';
  if (corners.length === 2 && (corners[0]! + 1) % N !== corners[1]) corners.reverse();
  const longest = ring.reduce((m, _, i) => (size(sub(at(i + 1), at(i))) > size(sub(at(m + 1), at(m))) + 1 ? i : m), 0);
  const looks = (i: number): number => { const d = unit(sub(at(i + 1), at(i))); return face ? dot([d[1], 0 - d[0]], face) : 0; };
  const front = ring.reduce((m, _, i) => (size(sub(at(i + 1), at(i))) > 0.8 * size(sub(at(longest + 1), at(longest))) && looks(i) > looks(m) + 0.1 ? i : m), longest);
  const fronts = corners.length ? [corners[0]! - 1, ...corners] : [front];
  const legs = fronts.map((i, k): Leg => {
    const [p, q] = [at(i), at(i + 1)];
    const d = unit(sub(q, p));
    const n: P2 = [0 - d[1], d[0]];
    const far = (x: P2): number => dot(sub(x, p), d);
    const long = far(q);
    let [lo, hi] = [0, long];
    const back = (a: P2, b: P2): boolean => dot(unit(sub(b, a)), d) < -0.7;
    if (k < fronts.length - 1) { const c = ring[corners[k]!]!; const e = unit(sub(at(corners[k]! + 1), c)); const h = hit(ring, corners[k]!, [0 - e[0], 0 - e[1]]); if (h) hi = Math.min(hi, far(h.p)); }
    else for (let j = i + 1; j < i + N && !back(at(j), at(j + 1)); j++) hi = Math.min(hi, far(at(j + 1)));
    if (k) { const c = ring[corners[k - 1]!]!; const h = hit(ring, corners[k - 1]!, unit(sub(c, at(corners[k - 1]! - 1)))); if (h) lo = Math.max(lo, far(h.p)); }
    else for (let j = i; j > i - N && !back(at(j - 1), at(j)); j--) lo = Math.max(lo, far(at(j - 1)));
    const mid = hit(ring, i, n, (lo + hi) / 2);
    return { p, d, n, lo, hi, long, wide: mid ? dot(sub(mid.p, p), n) : 0 };
  });
  // 앞 변이 크게 끊긴 것: 끊긴 데 너머에는 이음을 둘 자리를 구하지 못한다
  if (!corners.length) { const { p, d, long, wide } = legs[0]!; if (ring.some((q) => { const v = dot(sub(q, p), d); return v < 0 - wide || v > long + wide; })) return 'shape'; }
  return legs.some((l) => !(l.wide > 1) || !(l.hi > l.lo)) ? 'shape' : { ring, legs, corners, nicks };
}
/** 628차: 줄마다 앞 변의 시작점이 처음 모형(old)보다 밖으로 나간 만큼(깎였으면 0보다 작다). 줄의 수가 다르면 0이다 */
export function outsOf(old: Shape | null, { legs }: Shape): number[] {
  return legs.map((leg, k) => { const from = old?.legs.length === legs.length ? old.legs[k]! : null; const v = from ? dot(sub(from.p, leg.p), leg.d) : 0; return Math.abs(v) < 0.01 ? 0 : v; });
}
/** 기억하는 이음(처음 모형의 앞 변에서 잰 것) → 지금의 앞 변에서 잰 것(by 1), 거꾸로(by −1) */
export const movedBy = (l: readonly Seam[], out: readonly number[], by: 1 | -1): Seam[] => l.map((x) => ('leg' in x ? { leg: x.leg, s: x.s + by * (out[x.leg] ?? 0) } : x));
/** 변 i의 시작점에서 along만큼 간 데서 안으로 n 쪽으로 그은 줄이 처음 만나는 둘레 */
interface Spot {
  /** 둘레의 자리: 변의 번호와 그 안의 비 */
  e: number;
  t: number;
  p: P2;
}
function hit(ring: readonly P2[], i: number, n: P2, along = 0): Spot | null {
  const N = ring.length;
  const a = ring[((i % N) + N) % N]!;
  const p = along ? on(a, unit(sub(ring[(((i + 1) % N) + N) % N]!, a)), along) : a;
  let best: (Spot & { far: number }) | null = null;
  for (let e = 0; e < N; e++) {
    const [b, c] = [ring[e]!, ring[(e + 1) % N]!];
    const s = sub(c, b);
    const den = cross(n, s);
    if (Math.abs(den) < 1e-12) continue;
    const far = cross(sub(b, p), s) / den;
    const t = cross(sub(b, p), n) / den;
    if (far < 0.01 || t < -1e-9 || t > 1 + 1e-9 || (best && far >= best.far - 1e-9)) continue;
    best = { e, t: Math.min(1, Math.max(0, t)), p: on(p, n, far), far };
  }
  return best && { e: best.e, t: best.t, p: best.p };
}

/** 이음의 두 끝: 앞(안쪽 귀나 앞 변)과 뒤 */
export interface Chord {
  a: Spot;
  b: Spot;
}
export function chordOf({ ring, legs, corners }: Shape, x: Seam): Chord | null {
  const N = ring.length;
  if ('leg' in x) {
    const leg = legs[x.leg];
    if (!leg || !(x.s > 0) || !(x.s < leg.long)) return null;
    const i = corners.length ? (x.leg ? corners[x.leg - 1]! : (corners[0]! + N - 1) % N) : ring.findIndex((p) => p === leg.p);
    const b = hit(ring, i, leg.n, x.s);
    return b && { a: { e: i, t: x.s / leg.long, p: on(leg.p, leg.d, x.s) }, b };
  }
  const i = corners[x.at];
  if (i === undefined) return null;
  const c = ring[i]!;
  const [d1, d2] = [unit(sub(c, ring[(i + N - 1) % N]!)), unit(sub(ring[(i + 1) % N]!, c))];
  const b = hit(ring, i, x.how === 'first' ? d1 : x.how === 'last' ? [0 - d2[0], 0 - d2[1]] : unit(sub(d1, d2)));
  return b && { a: { e: i, t: 0, p: c }, b };
}
const place = ({ e, t }: Spot): number => e + t;
/** 둘레를 앞으로 돌아 from에서 to까지의 점들(두 끝을 넣어) */
function arc(ring: readonly P2[], from: Spot, to: Spot): P2[] {
  const N = ring.length;
  const [a, b] = [place(from), place(to)];
  const end = b > a + 1e-12 ? b : b + N;
  const out: P2[] = [from.p];
  for (let k = Math.floor(a + 1e-9) + 1; k < end - 1e-9; k++) out.push(ring[k % N]!);
  out.push(to.p);
  return out;
}
/** 두 이음 사이의 토막. 처음이나 끝까지면 null */
export function pieceOf({ ring }: Pick<Shape, 'ring'>, from: Chord | null, to: Chord | null): P2[] {
  const l = from && to ? [...arc(ring, from.a, to.a), ...arc(ring, to.b, from.b)] : from ? arc(ring, from.a, from.b) : to ? arc(ring, to.b, to.a) : [...ring];
  return l.filter((p, i) => size(sub(p, l[(i + l.length - 1) % l.length]!)) > 1e-6);
}
export const inside = (r: readonly P2[], [x, y]: P2): boolean => { let yes = false; r.forEach((a, k) => { const b = r[(k + 1) % r.length]!; if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) yes = !yes; }); return yes; };
/** 점에서 선분까지 */
export const off = (p: P2, a: P2, b: P2): number => { const s = sub(b, a); const l = dot(s, s); const t = l ? Math.min(1, Math.max(0, dot(sub(p, a), s) / l)) : 0; return size(sub(p, on(a, s, t))); };
/** 선분에서 둘레까지의 가장 가까운 거리. 안에 들었거나 지나가면 0 */
export function apart(a: P2, b: P2, r: readonly P2[]): number {
  if (inside(r, a) || inside(r, b)) return 0;
  return r.reduce((m, p, k) => {
    const q = r[(k + 1) % r.length]!;
    const [s, t] = [sub(b, a), sub(q, p)];
    if (cross(s, sub(p, a)) * cross(s, sub(q, a)) < 0 && cross(t, sub(a, p)) * cross(t, sub(b, p)) < 0) return 0;
    return Math.min(m, off(a, p, q), off(b, p, q), off(p, a, b), off(q, a, b));
  }, Infinity);
}
/** 받침 하나에서 이음까지: 세 점이 모두 이 안에 있다 */
export const heldBy = ([a, b]: readonly [P2, P2], post: readonly P2[]): number => [0.2, 0.5, 0.8].reduce((m, t) => { const p = on(a, sub(b, a), t); return Math.max(m, inside(post, p) ? 0 : post.reduce((n, q, k) => Math.min(n, off(p, q, post[(k + 1) % post.length]!)), Infinity)); }, 0);

export type Why = 'cross' | 'hole' | 'end' | 'near' | 'off' | 'sheet' | 'long' | 'kg' | 'grain' | 'corner' | 'twice';
export interface Piece {
  ring: P2[];
  holes: number[];
  /** 자를 크기(결 쪽의 길이 · 폭)와, 무게(밀도를 모르면 null). turn: 결을 보지 않아 돌려 앉혔다 */
  size: [number, number];
  kg: N;
  why: Why[];
  /** 629차: 45°로 끝난 토막이면 결을 가로로 놓은 윤곽 */
  flat?: P2[];
}
export interface SeamSaid {
  seam: Seam;
  line: [P2, P2];
  /** 가장 가까운 구멍이나 따낸 자리까지, 가장 가까운 받침까지, 끝이나 귀, 다른 이음까지 */
  hole: N;
  post: N;
  end: number;
  why: Why[];
}
export interface Plan {
  seams: SeamSaid[];
  pieces: Piece[];
  /** 원판마다 든 토막과 그 원판. 앉히지 못한 토막이 있으면 null */
  sheets: { of: number; own: number[]; /** 629차: 마주 대어 앉힌 짝(own의 두 토막) */ mates?: [number, number][] }[] | null;
  /** 원판의 수를 앉히는 법을 모두 보고 셈했다 */
  exact: boolean;
}
export interface Found {
  /** 나눌 수 있으면 그 나눔. 나누지 않아도 되면 이음이 없다 */
  plan: Plan | null;
  /** 원판이 가장 적다고 말할 수 있나: proved 더 적을 수 없음, 수: 그 걸음(mm)으로 자리를 모두 대어 봄, null: 다 대어 보지 못함 */
  least: 'proved' | number | null;
  /** 나눌 수 없으면: 하나만 풀면 되는 한도들. 없으면 여럿이 함께 막는다 */
  blocks: Why[];
  tried: number;
}

/** 누운 판의 윗면의 고리들(삼각형은 mm, 아홉 수씩, z가 위). 첫째가 둘레다. 읽지 못하면 null */
export function topRings(t: ArrayLike<number>): P2[][] | null {
  let high = -Infinity;
  for (let k = 2; k < t.length; k += 3) high = Math.max(high, t[k]!);
  const pts: P2[] = [];
  const ids = new Map<string, number>();
  const id = (x: number, y: number): number => { const [i, j] = [Math.round(x * 50), Math.round(y * 50)]; for (const a of [0, -1, 1]) for (const b of [0, -1, 1]) { const had = ids.get(`${i + a},${j + b}`); if (had !== undefined && Math.hypot(pts[had]![0] - x, pts[had]![1] - y) < 0.02) return had; } const n = pts.push([x, y]) - 1; ids.set(`${i},${j}`, n); return n; };
  const edges = new Set<string>();
  for (let k = 0; k < t.length; k += 9) {
    if ([2, 5, 8].some((c) => t[k + c]! < high - 0.05)) continue;
    const l = [0, 3, 6].map((c) => id(t[k + c]!, t[k + c + 1]!)) as [number, number, number];
    const [a, b, c] = l.map((i) => pts[i]!) as [P2, P2, P2];
    if (cross(sub(b, a), sub(c, a)) < 0) l.reverse();
    for (const [p, q] of [[l[0], l[1]], [l[1], l[2]], [l[2], l[0]]] as const) if (p !== q && !edges.delete(`${q} ${p}`)) edges.add(`${p} ${q}`);
  }
  const next = new Map<number, number[]>();
  for (const e of edges) { const [a, b] = e.split(' ').map(Number) as [number, number]; const l = next.get(a); if (l) l.push(b); else next.set(a, [b]); }
  const out: P2[][] = [];
  for (const [start, l] of next) while (l.length) {
    const loop = [start];
    for (let now = l.pop()!; now !== start; ) { loop.push(now); const to = next.get(now)?.pop(); if (to === undefined || loop.length > edges.size + 1) return null; now = to; }
    if (loop.length > 2) out.push(loop.map((i) => pts[i]!));
  }
  return out.length ? out.sort((a, b) => Math.abs(areaOf(b)) - Math.abs(areaOf(a))) : null;
}
/** 점들을 두른 볼록한 둘레(반시계) */
export function hullOf(l: readonly P2[]): P2[] {
  const s = [...l].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (q: readonly P2[]): P2[] => q.reduce<P2[]>((m, p) => { while (m.length > 1 && cross(sub(m.at(-1)!, m.at(-2)!), sub(p, m.at(-1)!)) <= 1e-9) m.pop(); m.push(p); return m; }, []);
  const [low, high] = [half(s), half([...s].reverse())];
  return [...low.slice(0, -1), ...high.slice(0, -1)];
}

/** 자리의 차례: 줄 k의 s는 (2k, s), 귀 k는 (2k + 1, 갈래) */
const order = (x: Seam): [number, number] => ('leg' in x ? [2 * x.leg, x.s] : [2 * x.at + 1, x.how === 'last' ? 0 : x.how === 'mitre' ? 1 : 2]);
export const sorted = (l: readonly Seam[]): Seam[] => [...l].sort((a, b) => { const [p, q] = [order(a), order(b)]; return p[0] - q[0] || p[1] - q[1]; });

/** 한 나눔을 넣은 한도로 본다: 토막마다 드는지, 이음마다의 거리 */
export function judge(top: Top, shape: Shape, rules: TopRules, list: readonly Seam[]): Plan | null {
  const seams = sorted(list);
  const chords = seams.map((x) => chordOf(shape, x));
  if (chords.some((x) => !x)) return null;
  const lines = (chords as Chord[]).map((x): [P2, P2] => [x.a.p, x.b.p]);
  const said = seams.map((seam, i): SeamSaid => {
    const [a, b] = lines[i]!;
    const why: Why[] = [];
    const holes = [...top.holes, ...shape.nicks];
    const hole = holes.length ? holes.reduce((m, h) => Math.min(m, apart(a, b, h)), Infinity) : null;
    if (hole !== null && hole < TOUCHING) why.push('cross');
    else if (hole !== null && rules.hole !== null && hole < rules.hole - EPS) why.push('hole');
    const held = top.posts.map((p) => heldBy([a, b], p));
    const post = held.length ? held.reduce((m, v) => Math.min(m, v)) : null;
    if (rules.near !== null && !(post !== null && post <= rules.near + EPS)) why.push('near');
    if (rules.off !== null && post !== null && post < rules.off - EPS) why.push('off');
    if ('at' in seam) {
      if ((seam.how === 'mitre') === (rules.corner === 'butt') && rules.corner !== 'both') why.push('corner');
      if (seams.some((x, k) => k !== i && 'at' in x && x.at === seam.at)) why.push('twice');
    }
    const end = roomOf(shape, seams, i);
    if (end < (rules.end ?? 0) - EPS) why.push('end');
    return { seam, line: [a, b], hole, post, end, why };
  });
  const pieces = Array.from({ length: seams.length + 1 }, (_, i) => fitPiece(top, shape, rules, seams[i - 1] ?? null, seams[i] ?? null, chords[i - 1] ?? null, chords[i] ?? null));
  const packed = packAll(pieces, rules);
  return { seams: said, pieces, sheets: packed.sheets, exact: packed.exact };
}
/** 이음에서 줄의 두 끝(끝의 기운 변, 귀)과 이웃 이음까지의 가장 가까운 거리 */
function roomOf({ legs }: Shape, seams: readonly Seam[], i: number): number {
  const x = seams[i]!;
  if (!('leg' in x)) {
    // 지나가는 줄은 이 이음에서 끊기지 않는다: 끊긴 줄의 남은 길이만
    const cut = [...(x.how === 'first' ? [] : [x.at]), ...(x.how === 'last' ? [] : [x.at + 1])];
    return cut.reduce((m, k) => { const { lo, hi } = legs[k]!; return seams.reduce((n, y) => ('leg' in y && y.leg === k ? Math.min(n, k === x.at ? hi - y.s : y.s - lo) : n), Math.min(m, hi - lo)); }, Infinity);
  }
  const { lo, hi } = legs[x.leg]!;
  return seams.reduce((m, y, k) => (k !== i && 'leg' in y && y.leg === x.leg ? Math.min(m, Math.abs(y.s - x.s)) : m), Math.min(x.s - lo, hi - x.s));
}
/** 토막에 든 구멍의 넓이. 631차: 이음이 구멍을 가로지르면 이쪽에 든 만큼만(전에는 구멍의 첫 귀가 든 토막에서 통째로 빼, 그 토막은 가볍고 옆 토막은 무겁게 나왔다) */
function openIn(ring: readonly P2[], h: readonly P2[], from: Chord | null, to: Chord | null): number {
  let l: readonly P2[] = h;
  // 토막은 앞의 이음의 오른쪽, 뒤의 이음의 왼쪽이다(둘레는 왼쪽으로 돈다)
  for (const [p, q] of [...(from ? [[from.b.p, from.a.p]] : []), ...(to ? [[to.a.p, to.b.p]] : [])] as [P2, P2][]) {
    const s = sub(q, p);
    const side = (x: P2): number => cross(s, sub(x, p));
    if (!h.some((x) => side(x) > EPS) || !h.some((x) => side(x) < -EPS) || apart(p, q, h) > 0) continue;
    const own: P2[] = [];
    l.forEach((x, k) => { const y = l[(k + 1) % l.length]!; const [u, v] = [side(x), side(y)]; if (u >= 0) own.push(x); if (u >= 0 !== v >= 0) own.push(on(x, sub(y, x), u / (u - v))); });
    l = own;
  }
  return l !== h || inside(ring, h[0]!) ? Math.abs(areaOf(l)) : 0;
}
/** 토막 하나를 잰다. 귀를 통째로 품은 토막은 한쪽 줄의 결이 어긋난다 */
function fitPiece(top: Top, shape: Shape, rules: TopRules, from: Seam | null, to: Seam | null, a: Chord | null, b: Chord | null): Piece {
  const ring = pieceOf(shape, a, b);
  const { legs, corners } = shape;
  // 어느 줄의 것인가: 처음 줄부터 끝 줄까지
  const first = !from ? 0 : 'leg' in from ? from.leg : from.how === 'last' ? from.at + 1 : from.at + 1;
  const last = !to ? legs.length - 1 : 'leg' in to ? to.leg : to.at;
  const why: Why[] = [];
  const whole = last > first && corners.length > 0;
  if (whole && rules.grain === 'leg') why.push('grain');
  const main = rules.grain === 'one' ? legs.reduce((m, l) => (l.long > m.long + EPS ? l : m)) : legs[Math.min(first, legs.length - 1)]!;
  const { d, n } = main;
  const span = (u: P2): [number, number] => ring.reduce<[number, number]>((m, p) => { const v = dot(p, u); return [Math.min(m[0], v), Math.max(m[1], v)]; }, [Infinity, -Infinity]);
  const [u, v] = [span(d), span(n)];
  const own = [u[1] - u[0], v[1] - v[0]] as const;
  // 이음의 여유는 이음이 끊은 쪽으로 더한다. 귀까지 지나가는 토막은 그 이음에서 잘리지 않는다
  const cuts = [from, to].filter((x, k) => x && !('at' in x && x.how === (k ? 'first' : 'last'))).map((x) => legs['leg' in x! ? x.leg : (x as { at: number }).at + (x === from ? 1 : 0)]!);
  const more = cuts.reduce<[number, number]>((m, l) => { const c = Math.abs(dot(l.d, d)); return c > 0.7 ? [m[0] + rules.spare, m[1]] : [m[0], m[1] + rules.spare]; }, [0, 0]);
  const cut: [number, number] = [own[0] + more[0], own[1] + more[1]];
  const goes = ([l, w]: readonly [number, number]): boolean => rules.sheets.some((s) => l <= s.l - 2 * rules.trim + EPS && w <= s.w - 2 * rules.trim + EPS);
  const turned: [number, number] = [cut[1], cut[0]];
  const size_ = !goes(cut) && rules.grain === 'any' && goes(turned) ? turned : cut;
  if (!goes(size_)) why.push('sheet');
  const open = top.holes.map((h) => openIn(ring, h, a, b));
  const holes = open.flatMap((v, k) => (v > EPS ? [k] : []));
  const kg = top.dense === null ? null : (areaOf(ring) - open.reduce((s, v) => s + v, 0)) * top.dense;
  if (rules.long !== null && Math.max(own[0], own[1]) > rules.long + EPS) why.push('long');
  if (rules.kg !== null && kg !== null && kg > rules.kg + EPS) why.push('kg');
  const lean = [from, to].some((x) => x && 'at' in x && x.how === 'mitre');
  return { ring, holes, size: size_, kg, why, ...(lean ? { flat: ring.map((p): P2 => (size_ === cut ? [dot(p, d), dot(p, n)] : [dot(p, n), 0 - dot(p, d)])) } : {}) };
}

// ───────────────────────── 원판에 앉히기 ─────────────────────────

type Size = readonly [number, number];
/** 마주 대어 네모 하나가 되는 두 토막과 그 크기(이음의 여유까지) */
interface Pair { a: number; b: number; size: Size }
function pairsOf(pieces: readonly Pick<Piece, 'size' | 'flat'>[], kerf: number): Pair[] {
  return pieces.flatMap((p, a) => pieces.slice(a + 1).flatMap((q, k): Pair[] => {
    const got = p.flat && q.flat ? mateOf(p.flat, q.flat, kerf) : null;
    if (!got) return [];
    const more = (x: typeof p): [number, number] => [0, 1].map((c) => x.size[c]! - x.flat!.reduce((m, v) => Math.max(m, v[c]!), -Infinity) + x.flat!.reduce((m, v) => Math.min(m, v[c]!), Infinity)) as [number, number];
    const [s, t] = [more(p), more(q)];
    return [{ a, b: a + 1 + k, size: [got.size[0] + s[0] + t[0], got.size[1] + Math.max(s[1], t[1])] }];
  }));
}
/** 한 장에 끝에서 끝까지 잘라 앉히는 법을 모두 본 네모들(더 작은 것이 있으면 뺀다) */
function shapesOf(l: readonly Size[], kerf: number, free: boolean, pairs: readonly Pair[] = []): Size[][] {
  const out: Size[][] = [];
  const keep = (a: Size[]): Size[] => { const s = [...a].sort((p, q) => p[0] - q[0] || p[1] - q[1]); const r: Size[] = []; for (const x of s) if (!r.length || x[1] < r.at(-1)![1] - EPS) r.push(x); return r; };
  for (let set = 1; set < 1 << l.length; set++) {
    if (!(set & (set - 1))) { const [a, b] = l[31 - Math.clz32(set)]!; out[set] = keep(free ? [[a, b], [b, a]] : [[a, b]]); continue; }
    const all: Size[] = [];
    for (let p = (set - 1) & set; p; p = (p - 1) & set) { if (p < (set ^ p)) continue; for (const [a, b] of out[p]!) for (const [c, d] of out[set ^ p]!) all.push([a + kerf + c, Math.max(b, d)], [Math.max(a, c), b + kerf + d]); }
    for (const { a, b, size: [x, y] } of pairs) if (set === ((1 << a) | (1 << b))) all.push([x, y], ...(free ? [[y, x] as Size] : []));
    out[set] = keep(all);
  }
  return out;
}
/** 원판의 수. 토막이 여섯까지면 모두 대어 보고, 많으면 큰 것부터 드는 장에 넣는다 */
export function packAll(pieces: readonly Pick<Piece, 'size' | 'why' | 'flat'>[], { sheets, trim, kerf, grain }: Pick<TopRules, 'sheets' | 'trim' | 'kerf' | 'grain'>): { sheets: Plan['sheets']; exact: boolean } {
  if (pieces.some((p) => p.why.includes('sheet')) || !sheets.length) return { sheets: null, exact: true };
  const free = grain === 'any';
  const fits = (shapes: readonly Size[]): number => { let best = -1; sheets.forEach((s, k) => { if (shapes.some(([a, b]) => a <= s.l - 2 * trim + EPS && b <= s.w - 2 * trim + EPS) && (best < 0 || s.l * s.w < sheets[best]!.l * sheets[best]!.w)) best = k; }); return best; };
  const n = pieces.length;
  if (n > ALL) {
    const open: number[][] = [];
    for (const i of [...pieces.keys()].sort((a, b) => pieces[b]!.size[0] * pieces[b]!.size[1] - pieces[a]!.size[0] * pieces[a]!.size[1])) { const to = open.find((l) => l.length < ALL && fits(shapesOf([...l, i].map((k) => pieces[k]!.size), kerf, free).at(-1)!) >= 0); if (to) to.push(i); else open.push([i]); }
    return { sheets: open.map((own) => ({ of: fits(shapesOf(own.map((k) => pieces[k]!.size), kerf, free).at(-1)!), own })), exact: false };
  }
  const sizes = pieces.map((p) => p.size);
  const pairs = pairsOf(pieces, kerf);
  const plain = shapesOf(sizes, kerf, free).map((s) => fits(s));
  const bare = packed(plain);
  if (!pairs.length) return bare;
  // 마주 대어 앉히는 것은 원판이 덜 들 때만
  const got = packed(shapesOf(sizes, kerf, free, pairs).map((s) => fits(s)));
  if (!got.sheets || (bare.sheets && got.sheets.length >= bare.sheets.length)) return bare;
  return { ...got, sheets: got.sheets.map((s) => ({ ...s, ...matesIn(s.own, plain[s.own.reduce((m, k) => m | (1 << k), 0)]! >= 0) })) };
  /** 그 장을 앉히는 데 드는 짝: 하나로 되면 하나, 아니면 서로 겹치지 않는 둘이나 셋 */
  function matesIn(own: readonly number[], apart: boolean): { mates?: [number, number][] } {
    if (apart) return {};
    const mine = pairs.filter((p) => own.includes(p.a) && own.includes(p.b));
    const l = own.map((k) => sizes[k]!);
    const goes = (some: readonly Pair[]): boolean => fits(shapesOf(l, kerf, free, some.map((p) => ({ ...p, a: own.indexOf(p.a), b: own.indexOf(p.b) }))).at(-1)!) >= 0;
    let line: Pair[][] = mine.map((p) => [p]);
    while (line.length) {
      const hit = line.find(goes);
      if (hit) return { mates: hit.map((p) => [p.a, p.b]) };
      line = line.flatMap((some) => mine.filter((p) => p.a > some.at(-1)!.a && some.every((q) => ![q.a, q.b].some((k) => k === p.a || k === p.b))).map((p) => [...some, p]));
    }
    return {};
  }
  function packed(of: readonly number[]): { sheets: Plan['sheets']; exact: boolean } {
  /** 모인 것마다의 가장 적은 장과, 마지막 장에 든 것. 같으면 넓이가 작은 원판 */
  const least: { n: number; area: number; last: number }[] = [{ n: 0, area: 0, last: 0 }];
  for (let set = 1; set < 1 << n; set++) {
    const low = set & -set;
    let best = { n: Infinity, area: Infinity, last: 0 };
    for (let p = set; p; p = (p - 1) & set) { if (!(p & low) || of[p]! < 0) continue; const rest = least[set ^ p]!; const s = sheets[of[p]!]!; const got = { n: rest.n + 1, area: rest.area + s.l * s.w, last: p }; if (got.n < best.n || (got.n === best.n && got.area < best.area - EPS)) best = got; }
    least[set] = best;
  }
  const out: { of: number; own: number[] }[] = [];
  for (let set = (1 << n) - 1; set; set ^= least[set]!.last) { if (!Number.isFinite(least[set]!.n)) return { sheets: null, exact: true }; const p = least[set]!.last; out.push({ of: of[p]!, own: pieces.flatMap((_, k) => (p & (1 << k) ? [k] : [])) }); }
  return { sheets: out.sort((a, b) => a.own[0]! - b.own[0]!), exact: true };
  }
}

// ───────────────────────── 나눔 찾기 ─────────────────────────

type Gap = [lo: number, hi: number];
const minus = (l: readonly Gap[], a: number, b: number): Gap[] => l.flatMap(([p, q]): Gap[] => (b <= p + EPS || a >= q - EPS ? [[p, q]] : [...(a > p - EPS ? [[p, Math.max(p, a)] as Gap] : []), ...(b < q + EPS ? [[Math.min(q, b), q] as Gap] : [])]));
/** 줄 k에서 이음을 둘 수 있는 구간들 */
export function roomsOf(top: Top, shape: Shape, rules: TopRules, k: number): Gap[] {
  const { p, d, n, lo, hi, wide } = shape.legs[k]!;
  const pad = Math.max(rules.end ?? 0, LEAST);
  let out: Gap[] = hi - pad >= lo + pad - EPS ? [[lo + pad, Math.max(lo + pad, hi - pad)]] : [];
  const seen = (l: readonly P2[]): [number, number, number, number] => l.reduce<[number, number, number, number]>((m, q) => { const [a, b] = [dot(sub(q, p), d), dot(sub(q, p), n)]; return [Math.min(m[0], a), Math.max(m[1], a), Math.min(m[2], b), Math.max(m[3], b)]; }, [Infinity, -Infinity, Infinity, -Infinity]);
  // 구멍: 이음과 가장 가까운 거리가 한도보다 작은 자리를 뺀다. 이음은 줄의 폭을 다 지난다
  for (const h of [...top.holes, ...shape.nicks]) {
    const gap = Math.max(rules.hole ?? 0, TOUCHING);
    const box = seen(h);
    if (box[2] > 2 * wide + gap || box[3] < -gap) continue;
    const near = (s: number): number => { const c = chordOf(shape, { leg: k, s }); return c ? apart(c.a.p, c.b.p, h) : Infinity; };
    const mid = Math.min(hi - EPS, Math.max(lo + EPS, (box[0] + box[1]) / 2));
    if (near(mid) >= gap - EPS) continue;
    const edge = (from: number, to: number): number => { let [bad, ok] = [from, to]; if (near(ok) < gap - EPS) return ok; for (let i = 0; i < 50; i++) { const m = (bad + ok) / 2; if (near(m) < gap) bad = m; else ok = m; } return ok; };
    out = minus(out, edge(mid, Math.max(lo + EPS, box[0] - 2 * gap - 1)), edge(mid, Math.min(hi - EPS, box[1] + 2 * gap + 1)));
  }
  const span = (post: readonly P2[], r: number): Gap | null => {
    const held = (s: number): number => { const c = chordOf(shape, { leg: k, s }); return c ? heldBy([c.a.p, c.b.p], post) : Infinity; };
    const [a, b] = seen(post);
    const from = Math.min(hi - EPS, Math.max(lo + EPS, (a + b) / 2));
    // 받침이 이음과 나란하지 않으면 가운데가 가장 가까운 데가 아닐 수 있다: 줄여 가며 가장 가까운 데를 찾는다
    let [x, y] = [Math.max(lo + EPS, a - r), Math.min(hi - EPS, b + r)];
    if (x > y) return null;
    for (let i = 0; i < 60; i++) { const [u, v] = [x + (y - x) / 3, y - (y - x) / 3]; if (held(u) < held(v)) y = v; else x = u; }
    const best = held(from) <= held((x + y) / 2) ? from : (x + y) / 2;
    if (held(best) > r + EPS) return null;
    const edge = (to: number): number => { let [ok, bad] = [best, to]; if (held(bad) <= r) return bad; for (let i = 0; i < 50; i++) { const m = (bad + ok) / 2; if (held(m) <= r) ok = m; else bad = m; } return ok; };
    return [edge(Math.max(lo + EPS, a - r - 1)), edge(Math.min(hi - EPS, b + r + 1))];
  };
  if (rules.off !== null) for (const q of top.posts) { const g = span(q, rules.off - EPS / 2); if (g) out = minus(out, g[0], g[1]); }
  if (rules.near !== null) {
    const l = top.posts.flatMap((q) => { const g = span(q, rules.near!); return g ? [g] : []; }).sort((a, b) => a[0] - b[0]);
    out = out.flatMap(([a, b]) => l.flatMap(([c, e]): Gap[] => (Math.min(b, e) >= Math.max(a, c) - EPS ? [[Math.max(a, c), Math.max(Math.max(a, c), Math.min(b, e))]] : [])));
    out = joined(out);
  }
  return out;
}
const joined = (l: readonly Gap[]): Gap[] => [...l].sort((a, b) => a[0] - b[0]).reduce<Gap[]>((m, [a, b]) => { const last = m.at(-1); if (last && a <= last[1] + EPS) last[1] = Math.max(last[1], b); else m.push([a, b]); return m; }, []);

/** 자리의 묶음: 줄의 구간이나 귀의 갈래. from: 앞 걸음의 몇째에서 왔나 */
type Zone = { leg: number; a: number; b: number; from: number } | { at: number; how: 'first' | 'last' | 'mitre'; from: number };
/** 한도를 모두 지키는, 이음이 가장 적은 나눔. 없으면 null */
function fewest(top: Top, shape: Shape, rules: TopRules): { seams: Seam[]; rooms: Gap[][]; turns: Seam[] } | null {
  const { legs, corners } = shape;
  const rooms = legs.map((_, k) => roomsOf(top, shape, rules, k));
  const good = (from: Seam | null, to: Seam | null): boolean => { const [a, b] = [from && chordOf(shape, from), to && chordOf(shape, to)]; if ((from && !a) || (to && !b)) return false; return !fitPiece(top, shape, rules, from, to, a, b).why.length; };
  const turns = corners.flatMap((_, at) => (['last', 'mitre', 'first'] as const).map((how): Seam => ({ at, how }))).filter((x) => !!judge(top, shape, { ...rules, sheets: [], long: null, kg: null }, [x])?.seams.every((q) => !q.why.length));
  if (good(null, null)) return { seams: [], rooms, turns };
  const gap = Math.max(rules.end ?? 0, LEAST);
  const steps: Zone[][] = [[]];
  const seam = (z: Zone, s: number): Seam => ('leg' in z ? { leg: z.leg, s } : { at: z.at, how: z.how });
  /** 자리 p에서 줄 k의 어디까지 갈 수 있나 */
  const reach = (p: Seam | null, k: number, lo: number, hi: number): number | null => {
    if (!good(p, { leg: k, s: lo })) return null;
    if (good(p, { leg: k, s: hi })) return hi;
    let [ok, bad] = [lo, hi];
    for (let i = 0; i < 44; i++) { const m = (ok + bad) / 2; if (good(p, { leg: k, s: m })) ok = m; else bad = m; }
    return ok;
  };
  const back = (level: number, z: Zone, s: number): Seam[] => {
    const out: Seam[] = [seam(z, s)];
    let [now, at] = [z, s];
    for (let l = level; now.from >= 0; l--) {
      const was: Zone = steps[l - 1]![now.from]!;
      at = 'leg' in was ? ('leg' in now && now.leg === was.leg ? Math.min(was.b, at - gap) : was.b) : 0;
      out.unshift(seam(was, at));
      now = was;
    }
    return out;
  };
  for (let level = 1; level <= 60; level++) {
    const next: Zone[] = [];
    const starts: (readonly [Zone | null, number])[] = level === 1 ? [[null, -1]] : steps[level - 1]!.map((z, i) => [z, i] as const);
    for (const [z, from] of starts) {
      const p = z && seam(z, 'leg' in z ? z.b : 0);
      const [k0, corner] = !z ? [0, -1] : 'leg' in z ? [z.leg, z.leg - 1] : [z.at + 1, z.at];
      for (let k = k0; k < legs.length; k++) for (const [a, b] of rooms[k]!) {
        const lo = z && 'leg' in z && z.leg === k ? Math.max(a, z.a + gap) : a;
        if (lo > b + EPS) continue;
        // 가장 뒤의 자리에서도 제 앞은 비워 둔다: 구간의 앞에서 시작한 것과 이어진 한 구간이다
        const far = z && 'leg' in z && z.leg === k ? Math.max(lo, Math.min(b, z.b + gap)) : lo;
        const e = reach(p, k, far, b) ?? (far > lo ? reach(seam(z!, far - gap), k, far, far) : null);
        if (e !== null) next.push({ leg: k, a: lo, b: e, from });
        else if (far > lo) { const s = (z as { a: number }).a; const e2 = reach(seam(z!, s), k, lo, lo); if (e2 !== null) next.push({ leg: k, a: lo, b: lo, from }); }
      }
      for (const t of turns) { if (!('at' in t) || t.at <= corner || t.at < k0) continue; if (good(p, t)) next.push({ at: t.at, how: t.how, from }); }
    }
    // 같은 구간에 든 것은 하나만
    steps[level] = next.filter((z, i) => !next.some((y, j) => j !== i && ('leg' in z ? 'leg' in y && y.leg === z.leg && y.a <= z.a + EPS && y.b >= z.b - EPS && (j < i || y.a < z.a - EPS || y.b > z.b + EPS) : 'at' in y && y.at === z.at && y.how === z.how && j < i)));
    if (!steps[level]!.length) return null;
    for (const z of steps[level]!) { const s = 'leg' in z ? z.b : 0; if (good(seam(z, s), null)) return { seams: back(level, z, s), rooms, turns }; }
  }
  return null;
}
const KNOBS: readonly (readonly [Why, (r: TopRules) => TopRules | null])[] = [
  ['hole', (r) => (r.hole ? { ...r, hole: null } : null)], ['end', (r) => (r.end ? { ...r, end: null } : null)], ['near', (r) => (r.near === null ? null : { ...r, near: null })], ['off', (r) => (r.off === null ? null : { ...r, off: null })],
  ['long', (r) => (r.long === null ? null : { ...r, long: null })], ['kg', (r) => (r.kg === null ? null : { ...r, kg: null })], ['corner', (r) => (r.corner === 'both' ? null : { ...r, corner: 'both' })], ['grain', (r) => (r.grain === 'any' ? null : { ...r, grain: 'any' })],
  ['sheet', (r) => ({ ...r, sheets: [{ l: 1e6, w: 1e6 }] })],
];
export function* findPlan(top: Top, shape: Shape, rules: TopRules): Generator<void, Found> {
  const got = fewest(top, shape, rules);
  yield;
  if (!got) {
    const blocks: Why[] = [];
    for (const [why, free] of KNOBS) { const r = free(rules); if (r && fewest(top, shape, r)) blocks.push(why); yield; }
    return { plan: null, least: null, blocks, tried: 0 };
  }
  const first = judge(top, shape, rules, got.seams)!;
  const n = got.seams.length;
  if (!n) return { plan: first, least: 'proved', blocks: [], tried: 1 };
  // ── 이음이 n개인 것들 가운데 ──
  const { legs } = shape;
  const gap = Math.max(rules.end ?? 0, LEAST);
  const chords = new Map<Seam, Chord>();
  const spots = (step: number): Seam[] => {
    const l: Seam[] = [...got.turns, ...got.seams];
    legs.forEach((_, leg) => { for (const [a, b] of got.rooms[leg]!) { for (let s = Math.ceil(a / step - 1e-9) * step; s <= b + EPS; s += step) l.push({ leg, s }); l.push({ leg, s: a }, { leg, s: b }); } });
    const out = sorted(l).filter((x, i, a) => { const y = a[i - 1]; return !y || ('leg' in x ? !('leg' in y) || y.leg !== x.leg || x.s - y.s > 1e-3 : !('at' in y) || y.at !== x.at || y.how !== x.how); });
    for (const x of out) { const c = chordOf(shape, x); if (c) chords.set(x, c); }
    return out.filter((x) => chords.has(x));
  };
  const near = (x: Seam, y: Seam): boolean => ('leg' in x && 'leg' in y ? x.leg === y.leg && y.s - x.s < gap - EPS : 'at' in x && 'at' in y && x.at === y.at);
  let list: Seam[] = [];
  let step: number | null = null;
  /** 자리마다 그 뒤에 더 드는 이음의 수와, 갈 수 있는 자리들(처음과 끝의 다음). 자리의 차례로 뒤로 갈수록 토막이 커지므로 한 구간이다 */
  let [rest, ways, open, all]: [number[], [number, number][], number[], number] = [[], [], [], Infinity];
  const most = n < ALL ? TRIES / 3 ** (n - 1) : 0;
  for (const by of most ? STEPS : []) {
    list = spots(by);
    step = by;
    const L = list.length;
    [rest, ways] = [Array.from({ length: L }, () => Infinity), Array.from({ length: L }, () => [0, 0])];
    const good = (i: number | null, j: number | null): boolean => { const [x, y] = [i === null ? null : list[i]!, j === null ? null : list[j]!]; return !fitPiece(top, shape, rules, x, y, x && chords.get(x)!, y && chords.get(y)!).why.length; };
    /** from부터 갈 수 있는 마지막 자리의 다음 */
    const far = (i: number | null, from: number): number => { if (from >= L || !good(i, from)) return from; let [ok, bad] = [from, L]; while (bad - ok > 1) { const m = (ok + bad) >> 1; if (good(i, m)) ok = m; else bad = m; } return bad; };
    for (let i = L - 1; i >= 0; i--) {
      let from = i + 1;
      while (from < L && near(list[i]!, list[from]!)) from++;
      const to = far(i, from);
      ways[i] = [from, to];
      if (good(i, null)) rest[i] = 0;
      else for (let j = from; j < to; j++) rest[i] = Math.min(rest[i]!, rest[j]! + 1);
      if (i % 64 === 0) yield;
    }
    open = Array.from({ length: far(null, 0) }, (_, i) => i).filter((i) => rest[i]! < n);
    // 이음 n개짜리의 수
    let count = list.map((_, i) => +(rest[i] === 0));
    for (let k = 1; k < n; k++) { const sum = [0]; for (const v of count) sum.push(sum.at(-1)! + v); count = ways.map(([a, b]) => sum[Math.max(a, b)]! - sum[a]!); }
    all = open.reduce((m, i) => m + count[i]!, 0);
    if (all <= most) break;
  }
  const whole = all <= most;
  const least = Math.max(1, Math.ceil(areaOf(shape.ring) / rules.sheets.reduce((m, s) => Math.max(m, (s.l - 2 * rules.trim) * (s.w - 2 * rules.trim)), 0) - 1e-9));
  /** 이음마다의 받침까지와 구멍까지: 자리마다 한 번만 잰다 */
  const told = new Map<Seam, [post: number, hole: number]>();
  const tell = (x: Seam): [number, number] => {
    let v = told.get(x);
    if (!v) { const { a, b } = chords.get(x) ?? chordOf(shape, x)!; told.set(x, (v = [top.posts.reduce((m, q) => Math.min(m, heldBy([a.p, b.p], q)), 1e4), [...top.holes, ...shape.nicks].reduce((m, h) => Math.min(m, apart(a.p, b.p, h)), 1e4)])); }
    return v;
  };
  /** 원판이 적은 것, 받침에 가까운 것, 구멍과 끝에서 먼 것의 차례 */
  const score = (l: readonly Seam[], sheets: number): [number, number, number] => [sheets, l.reduce((s, x) => s + tell(x)[0], 0), 0 - l.reduce((m, x, i) => Math.min(m, tell(x)[1], roomOf(shape, l, i)), 1e4)];
  const amount = (p: ReturnType<typeof packAll>): number => (p.sheets ? p.sheets.length + (p.exact ? 0 : 0.5) : Infinity);
  const better = (a: readonly number[], b: readonly number[]): boolean => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) > 0.05) return a[i]! < b[i]!; return false; };
  let [best, mark, tried]: [readonly Seam[], [number, number, number], number] = [got.seams, score(got.seams, amount(first)), 0];
  const cache = new Map<string, number>();
  const stack: number[][] = open.map((i) => [i]).reverse();
  while (stack.length && tried < most) {
    const l = stack.pop()!;
    const i = l.at(-1)!;
    if (l.length < n) { for (let j = ways[i]![1] - 1; j >= ways[i]![0]; j--) if (rest[j]! <= n - l.length - 1) stack.push([...l, j]); continue; }
    if (rest[i] !== 0) continue;
    if (++tried % 64 === 0) yield;
    const seams = l.map((k) => list[k]!);
    // 원판의 수는 토막의 크기에만 달렸다
    const pieces = Array.from({ length: n + 1 }, (_, k) => fitPiece(top, shape, rules, seams[k - 1] ?? null, seams[k] ?? null, k ? chords.get(seams[k - 1]!)! : null, seams[k] ? chords.get(seams[k]!)! : null));
    const key = pieces.map((p) => `${p.size.map((v) => v.toFixed(2)).join()}${p.flat ? `/${p.flat.map((q) => (q[0] - p.flat![0]![0]).toFixed(1)).join()}` : ''}`).join(' ');
    let sheets = cache.get(key);
    if (sheets === undefined) cache.set(key, (sheets = amount(packAll(pieces, rules))));
    if (sheets > mark[0] + 0.05) continue;
    const s = score(seams, sheets);
    if (better(s, mark)) [best, mark] = [seams, s];
  }
  const plan = judge(top, shape, rules, best)!;
  return { plan, least: plan.sheets && plan.exact && plan.sheets.length <= least ? 'proved' : whole && plan.exact ? step : null, blocks: [], tried };
}
