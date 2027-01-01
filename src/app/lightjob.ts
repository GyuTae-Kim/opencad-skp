/**
 * 632차: 가구 속의 조명의 셈(순수 셈, DOM 없음) — 판의 면에 단 조명이 칸막이에서 끊기는 데와 프로파일 · 띠를 자를 길이, 홈의 둘레에 남는 살과 부딪히는 것, 안정기까지 전선이 지나는 판과 뚫을 구멍, 안정기의 남는 몫. 화면은 lightview.ts, 기억은 lightstore.ts, 홈과 구멍을 내는 것은 convert/fit.ts(groove.ts)다.
 * 전에는 홈의 자리와 띠를 자를 길이, 전선이 지나갈 구멍, 안정기의 용량을 사람이 셈했다.
 *
 * - 용량 · 자를 수 있는 간격 · 먹일 수 있는 길이 · 여유 · 남길 살은 사람이 넣은 것만 쓴다. 비었으면 셈하지 않고 무엇이 비었는지 준다(lacks)
 * - 칸: 조명의 폭만큼의 띠를 판의 면에서 그어, 그 앞에 선 다른 판(칸막이 · 옆판)에서 끊는다. 두 끝은 판의 살이 온 폭에 있는 데까지다. 문과 서랍, 철물은 끊지 않고 부딪힌다고 말한다
 * - 띠는 프로파일에서 끝마개를 뺀 길이를 자를 수 있는 간격으로 내린 것이다. 남는 길이는 불이 들어오지 않는 끝이다
 * - 남는 살: 홈의 네모에서 그 판의 다른 면(반대 면 · 앞 끝 · 구멍 · 홈)까지의 가장 짧은 거리. 넣은 값보다 짧으면 말한다. 판에 그리지 않은 나사와 다보는 모른다
 * - 전선: 판에서 구멍의 반지름만큼 떨어져, 뒤판의 앞에서 넣은 거리의 세운 면을 따라 가로세로로만 간다. 조명의 차례대로, 새로 뚫는 구멍이 가장 적은 길 가운데 가장 짧은 것이다. 앞의 전선이 낸 구멍은 함께 쓴다
 * - 안정기: 물린 띠의 용량이 용량에서 남겨 둘 몫을 뺀 것을 넘지 않아야 한다. 넘으면 조명을 가장 적은 수로 나눈다
 * - 밝기, 전기 규정, 열은 보지 않는다
 * - 일의 양: 조명마다 둘레의 부품의 삼각형 × 폭의 칸, 전선마다 나란히 닿은 가구들의 판이 만드는 격자(가로줄 × 세로줄)
 */
import { type BarLot, barLots } from '../convert/lengths';
import type { V3 } from '../convert/remesh';
import { cellsOf, runsAt, type Seen } from '../convert/unmake';
import type { Model } from './checkjob';
import { type Board, cutOf, type Plank, sameOf } from './holejob';
import type { Driver, Face, KeptLight, Lamp, LightBook, N, Profile, Seat, Tape } from './lightstore';
import { lotMark } from './neststore';
import type { FitAsk } from './protocol';

type Axis = 0 | 1 | 2;
export interface Box { lo: V3; hi: V3 }
/** 파 넣는 조명의 앞에 비어 있어야 할 거리, 좌표의 끝자리(mm). 뒤판으로 볼 가장 두꺼운 것과, 가구의 앞면에서 차지할 가장 작은 몫 */
const [FRONT, GRAIN, THIN, SHARE] = [2, 0.01, 40, 0.3] as const;
/** 이보다 좁은 틈은 조명을 달 데가 아니다(mm) */
const SLIT = 2;
/** 새 구멍 하나를 이만큼의 길이(mm)로 친다: 전선 하나가 넘을 수 없는 길이 */
const DEAR = 1e6;
/** 옆으로 나란히 닿은 가구로 볼 틈과, 전선이 나가는 구멍을 끝마개에서 띄울 거리(mm) */
const [BESIDE, TUCK] = [3, 3] as const;
/** 안정기에 나눠 물리는 모든 나눔을 볼 조명의 수 */
const EVERY = 12;

// ───────────────────────── 살과 거리 ─────────────────────────

/** 삼각형을 상자로 자른 것을 두른 상자. 겹치지 않으면 null */
export function clipIn(q: ArrayLike<number>, k: number, { lo, hi }: Box): Box | null {
  let l: number[][] = [0, 3, 6].map((v) => [q[k + v]!, q[k + v + 1]!, q[k + v + 2]!]);
  for (let c = 0; c < 3; c++) if (Math.max(l[0]![c]!, l[1]![c]!, l[2]![c]!) < lo[c]! || Math.min(l[0]![c]!, l[1]![c]!, l[2]![c]!) > hi[c]!) return null;
  for (let c = 0; c < 3 && l.length; c++) for (const [at, way] of [[lo[c]!, 1], [hi[c]!, -1]] as const) {
    const next: number[][] = [];
    l.forEach((p, n) => {
      const r = l[(n + 1) % l.length]!;
      const [s, t] = [way * (p[c]! - at), way * (r[c]! - at)];
      if (s >= 0) next.push(p);
      if (s * t < 0) next.push(p.map((v, m) => v + ((r[m]! - v) * s) / (s - t)));
    });
    l = next;
  }
  if (!l.length) return null;
  return { lo: [0, 1, 2].map((c) => l.reduce((m, p) => Math.min(m, p[c]!), Infinity)) as V3, hi: [0, 1, 2].map((c) => l.reduce((m, p) => Math.max(m, p[c]!), -Infinity)) as V3 };
}
const touching = (s: Pick<Seen, 'lo' | 'hi'>, b: Box): boolean => [0, 1, 2].every((c) => s.lo[c]! < b.hi[c]! && s.hi[c]! > b.lo[c]!);
const shrunk = (b: Box, by: number): Box => ({ lo: b.lo.map((v) => v + by) as V3, hi: b.hi.map((v) => v - by) as V3 });
/** 그 부품의 살이 상자에 드나 */
export function fleshIn(s: Seen, box: Box): boolean {
  const b = shrunk(box, 0.05);
  if (!touching(s, b)) return false;
  for (let k = 0; k < s.q.length; k += 9) if (clipIn(s.q, k, b)) return true;
  // 겉면이 닿지 않아도 상자가 통째로 살 속일 수 있다
  const mid = b.lo.map((v, c) => v + 0.487 * (b.hi[c]! - v)) as V3;
  const r = runsAt(s.q, Array.from({ length: s.q.length / 9 }, (_, k) => 9 * k), 0, 1, 2, mid[1], mid[2]);
  return r.some((v, k) => k % 2 === 0 && v < mid[0] && r[k + 1]! > mid[0]);
}
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** 세모에서 그 점에 가장 가까운 점 */
function onTri(p: V3, a: V3, b: V3, c: V3): V3 {
  const [ab, ac, ap] = [sub(b, a), sub(c, a), sub(p, a)];
  const go = (o: V3, d: V3, t: number): V3 => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  const [d1, d2] = [dot(ab, ap), dot(ac, ap)];
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b);
  const [d3, d4] = [dot(ab, bp), dot(ac, bp)];
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return go(a, ab, d1 / (d1 - d3));
  const cp = sub(p, c);
  const [d5, d6] = [dot(ab, cp), dot(ac, cp)];
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return go(a, ac, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return go(b, sub(c, b), (d4 - d3) / (d4 - d3 + d5 - d6));
  const s = 1 / (va + vb + vc);
  return go(go(a, ab, vb * s), ac, vc * s);
}
/** 상자와 세모의 가장 짧은 거리와, 상자에서 세모 쪽으로 가는 길. 볼록한 둘에 번갈아 내린 발은 가장 가까운 두 점으로 간다 */
export function gapTo(q: ArrayLike<number>, k: number, box: Box): { d: number; way: V3; at: V3 } {
  const hit = clipIn(q, k, box);
  if (hit) return { d: 0, way: [0, 0, 0], at: hit.lo.map((v, c) => (v + hit.hi[c]!) / 2) as V3 };
  const [a, b, c] = [0, 3, 6].map((v) => [q[k + v]!, q[k + v + 1]!, q[k + v + 2]!] as V3) as [V3, V3, V3];
  let p = [0, 1, 2].map((e) => (a[e]! + b[e]! + c[e]!) / 3) as V3;
  let way: V3 = [0, 0, 0];
  let was = Infinity;
  for (let i = 0; i < 200; i++) {
    const o = p.map((v, e) => Math.max(box.lo[e]!, Math.min(box.hi[e]!, v))) as V3;
    p = onTri(o, a, b, c);
    way = sub(p, o);
    const d = Math.hypot(...way);
    if (was - d < 1e-7) break;
    was = d;
  }
  return { d: Math.hypot(...way), way, at: p };
}

// ───────────────────────── 칸 ─────────────────────────

/** 조명이 가는 축과, 판의 면에서 거기에 직각인 축 */
export const waysOf = ({ a, u, v }: Pick<Board, 'a' | 'u' | 'v'>): { r: Axis; o: Axis } => (a === 0 ? { r: v, o: u } : { r: u, o: v });
export type Span = [number, number];
/** 구간들에서 그 구간을 뺀 것 */
const minus = (l: readonly Span[], [a, b]: readonly [number, number]): Span[] => l.flatMap(([p, q]): Span[] => (b <= p || a >= q ? [[p, q]] : [...(a > p ? [[p, a] as Span] : []), ...(b < q ? [[b, q] as Span] : [])]));
/** 그 줄의 삼각형만 */
const over = (q: Float64Array, c: Axis, at: number): number[] => { const l: number[] = []; for (let k = 0; k < q.length; k += 9) if (Math.min(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!) <= at && Math.max(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!) >= at) l.push(k); return l; };
/**
 * 판의 그 면에서 폭 w의 조명이 온 폭으로 놓일 수 있는 칸들. c: 가운데의 자리, high: 면의 앞으로 비어 있어야 할 거리. stops: 앞을 막아 끊는 것들. ends: 판의 살이 온 폭에 있는 두 끝. 그 자리에 판이 없으면 null
 */
export function roomsAlong(own: Seen, { a, u, v, lo, hi }: Board, side: Face, c: number, w: number, high: number, stops: Iterable<Seen>): { ends: Span; rooms: Span[] } | null {
  const { r, o } = waysOf({ a, u, v });
  const face = side ? hi[a] : lo[a];
  const out = side ? 1 : -1;
  const [c0, c1] = [c - w / 2, c + w / 2];
  if (c0 < lo[o] - GRAIN || c1 > hi[o] + GRAIN) return null;
  let ends: Span = [-Infinity, Infinity];
  // 그 면에 이미 판 홈이 온 길이로 지나가면 더 깊은 데서 끝을 본다(만나는 것은 남는 살에서 말한다)
  const inner = [Math.min(0.31, (hi[a] - lo[a]) / 3), 0.523 * (hi[a] - lo[a]), 0.947 * (hi[a] - lo[a])].map((d) => face - out * d);
  // 판의 끝이 비스듬할 수 있어 폭의 두 가와 그 사이의 꼭짓점마다 본다. 가의 줄은 조금 안쪽이다
  for (const at of [c0 + 0.013, c1 - 0.017, ...own.cuts[o]!.filter((x) => x > c0 + 0.05 && x < c1 - 0.05).flatMap((x) => [x - 0.011, x + 0.011])]) {
    const near = over(own.q, o, at);
    const l = inner.map((z) => runsAt(own.q, near, r, o, a, at, z)).find((x) => x.length);
    if (!l) return null;
    ends = [Math.max(ends[0], l[0]!), Math.min(ends[1], l.at(-1)!)];
  }
  if (ends[1] - ends[0] < GRAIN) return null;
  let rooms: Span[] = [ends];
  const [z0, z1] = side ? [face + 0.02, face + high] : [face - high, face - 0.02];
  for (const s of stops) {
    if (s.lo[o] >= c1 - 0.02 || s.hi[o] <= c0 + 0.02 || s.lo[a] >= z1 || s.hi[a] <= z0 || s.lo[r] >= ends[1] || s.hi[r] <= ends[0]) continue;
    // 비스듬한 판이면 두 가의 줄까지 본다: 가장 많이 나온 데에서 끊는다
    const lines = (p: number, q: number, c: Axis, at?: number): number[] => [...cellsOf(p, q, [s.cuts[c]!], !s.square, at).map((v) => v[0]), ...(s.square ? [] : [p + 1e-3, q - 1e-3])];
    for (const y of lines(c0 + 0.02, c1 - 0.02, o)) {
      const near = over(s.q, o, y);
      for (const z of lines(z0, z1, a, 0.4219)) { const l = runsAt(s.q, near, r, o, a, y, z); for (let k = 0; k + 1 < l.length; k += 2) rooms = minus(rooms, [l[k]!, l[k + 1]!]); }
    }
  }
  return { ends, rooms: rooms.filter(([p, q]) => q - p > SLIT) };
}
/** 자를 길이들. room: 칸의 길이 */
export function lengthsIn(room: number, ends: readonly [number, number], cap: number, step: number): { whole: number; cut: number; tape: number; dark: number } {
  const whole = Math.max(0, room - ends[0] - ends[1]);
  const cut = Math.max(0, whole - 2 * cap);
  // 좌표의 끝자리(0.01 mm)만큼 모자란 것은 꼭 맞는 것이다
  const tape = cut > 0 ? Math.floor((cut + GRAIN) / step) * step : 0;
  return { whole, cut, tape, dark: Math.max(0, cut - tape) };
}

// ───────────────────────── 답 ─────────────────────────

/** 넣지 않은 것 */
export type Lack = 'plank' | 'off' | 'ends' | 'profile' | 'tape' | 'w' | 'deep' | 'cap' | 'watt' | 'volt' | 'step' | 'most' | 'left' | 'to' | 'hole' | 'back' | 'spare' | 'driver' | 'dvolt' | 'dwatt' | 'size' | 'place' | 'd';
/** 부딪히거나 모자란 것. bare: 그 자리에 판이 없음, none: 놓을 칸이 없음, short: 자를 수 있는 간격보다 짧음, far: 한쪽에서 먹일 수 있는 길이를 넘음, cut: 구멍이나 홈과 만남, thick · side · end: 두께 · 앞뒤 · 옆 끝에 남는 살이 모자람, iron: 철물, front: 문이나 서랍, pull: 서랍을 뺄 때, twin: 다른 조명, wide: 전선 구멍이 홈의 폭보다 작지 않음, past: 판의 밖, bump: 다른 것과 겹침, volt: 전압이 다름, over: 용량이 넘침, back: 맞은 면이 막힘 */
export type Bad = 'bare' | 'none' | 'short' | 'far' | 'cut' | 'thick' | 'side' | 'end' | 'iron' | 'front' | 'pull' | 'twin' | 'wide' | 'past' | 'bump' | 'volt' | 'over' | 'back';
export interface Clash {
  why: Bad;
  /** 남는 살이나 자리(mm) */
  by?: number;
  /** 걸린 자리(판의 처음 끝에서) */
  at?: number;
  /** 걸린 것(solids의 번호) */
  k?: number;
}
/** 조명 한 토막 */
export interface Strip {
  lamp: number;
  plank: Plank;
  /** 그 판에서 몇째 칸(처음 끝부터) */
  nth: number;
  side: Face;
  /** 프로파일이 놓인 자리(조명이 가는 축): 끝마개까지 */
  from: number;
  to: number;
  /** 폭의 자리 */
  o0: number;
  o1: number;
  /** 홈이 판의 끝까지 열린다 */
  open: [boolean, boolean];
  /** 프로파일을 자를 길이, 띠를 자를 길이, 불이 들어오지 않는 길이(끝마개는 빼고) */
  whole: number;
  cut: number;
  tape: number;
  dark: number;
  watt: number;
  /** 홈의 네모나, 붙인 프로파일이 차지한 자리 */
  body: Box;
  bad: Clash[];
}
export interface LampGot {
  lacks: Lack[];
  planks: Plank[];
  strips: Strip[];
  /** 첫 판의 칸마다의 길이(달지 않는 것까지) */
  rooms: number[];
  /** 칸과 길이를 셈했다(달지 않게 고른 칸만 있어도) */
  done: boolean;
  /** 조명 자체의 까닭(그 자리에 판이 없음 · 칸이 없음) */
  bad: Clash[];
  profile: Profile | null;
  tape: Tape | null;
}
/** 안정기 하나 */
export interface PlaceGot {
  lacks: Lack[];
  plank: Plank | null;
  driver: Driver | null;
  body: Box | null;
  /** 물린 용량, 쓸 수 있는 용량(남겨 둘 몫을 뺀 것). 모르면 null */
  load: number | null;
  room: number | null;
  /** 모자라면 나눌 안정기의 수와 저마다 물릴 토막들(strips의 몇째). sure: 더 적게는 되지 않는다 */
  split: { groups: number[][]; sure: boolean } | null;
  bad: Clash[];
}
/** 전선이 가지 못한 까닭. unit: 안정기가 나란히 닿지 않은 다른 가구에 있음, tight: 끝이 다른 판에 너무 가까움, shut: 지날 데가 없음 */
export type Stuck = 'unit' | 'tight' | 'shut';
export interface Wire {
  /** 토막(strips의 몇째)이나 스위치(switches의 몇째)에서 */
  strip: number;
  end: Face;
  sw: number;
  to: number;
  unit: number;
  /** 가구의 틀에서 지나는 점들 */
  path: V3[];
  long: number;
  /** 지나는 구멍들(holes의 몇째) */
  holes: number[];
  /** 가구의 맨 밑의 판보다 밑으로 나온 데가 있다: 벽장이면 밖에서 보인다 */
  under: boolean;
  stuck: Stuck | null;
  bad: Clash[];
}
export interface Hole {
  /** 뚫을 부품(solids의 번호) */
  k: number;
  unit: number;
  board: Board;
  at: V3;
  d: number;
  /** 지나는 전선의 수 */
  n: number;
  /** 조명에서 바로 뚫은 것이면 그 토막, 스위치의 것이면 그 스위치 */
  strip?: number;
  sw?: number;
  bad: Clash[];
}
export interface LightGot {
  lamps: LampGot[];
  strips: Strip[];
  places: PlaceGot[];
  switches: { lacks: Lack[]; plank: Plank | null; bad: Clash[] }[];
  wires: Wire[];
  holes: Hole[];
  /** 가구마다 전선이 지나는 면: 앞에서 뒤로, 뒤판의 앞면의 자리 */
  rears: Map<number, number>;
  /** 가구마다 든 무리(나란히 닿은 첫 가구의 번호). 전선을 셈하지 않았으면 비었다 */
  rowOf: number[];
  /** 전선의 셈에 빈 것 */
  lacks: Lack[];
}
export const isBad = (x: LightGot): boolean => x.lamps.some((l) => l.bad.length) || x.strips.some((s) => s.bad.length) || x.places.some((p) => p.bad.length) || x.switches.some((s) => s.bad.length) || x.wires.some((w) => w.stuck || w.bad.length) || x.holes.some((h) => h.bad.length);
export const lacksOf = (x: LightGot): Lack[] => [...new Set([...x.lamps.flatMap((l) => l.lacks), ...x.places.flatMap((p) => p.lacks), ...x.switches.flatMap((s) => s.lacks), ...x.lacks])];
export interface LightAsk {
  model: Model;
  planks: readonly Plank[];
  book: LightBook;
  kept: KeptLight;
}
const named = <T extends { name: string }>(l: readonly T[], mark: string): T | null => (mark ? (l.find((x) => lotMark(x.name) === mark) ?? null) : null);
/** 기억하는 자리(처음 모형의 끝에서) → 지금의 끝에서 */
export const offHere = (x: Pick<Lamp, 'off' | 'far'>, { board, out }: Pick<Plank, 'board' | 'out'>): N => (x.off === null ? null : x.off + out[(waysOf(board).o === board.u ? 0 : 2) + +x.far]!);
export const seatHere = (x: Pick<Seat, 'x' | 'y' | 'far'>, { out }: Pick<Plank, 'out'>): [N, N] => [x.x === null ? null : x.x + out[+x.far[0]]!, x.y === null ? null : x.y + out[2 + +x.far[1]]!];
/** 그 면에서의 자리의 가운데(가구의 틀) */
function spotOf(x: Pick<Seat, 'x' | 'y' | 'far' | 'side'>, plank: Plank): V3 | null {
  const { a, u, v, lo, hi } = plank.board;
  const [p, q] = seatHere(x, plank);
  if (p === null || q === null) return null;
  const at: V3 = [0, 0, 0];
  [at[a], at[u], at[v]] = [x.side ? hi[a] : lo[a], x.far[0] ? hi[u] - p : lo[u] + p, x.far[1] ? hi[v] - q : lo[v] + q];
  return at;
}

/** 용량들을 가장 적은 수의 안정기로 나눈다. 하나가 room을 넘으면 null */
export function splitLoads(watts: readonly number[], room: number): { groups: number[][]; sure: boolean } | null {
  const most = room + 1e-9;
  if (watts.some((w) => w > most)) return null;
  const n = watts.length;
  const least = Math.max(1, Math.ceil(watts.reduce((s, w) => s + w, 0) / most - 1e-9));
  if (n <= EVERY) {
    // 든 것들의 모음마다: 가장 적은 수와, 그때 마지막 안정기에 물린 가장 작은 용량
    const best: { n: number; load: number; last: number }[] = [{ n: n ? 1 : 0, load: 0, last: -1 }];
    for (let set = 1; set < 1 << n; set++) {
      let got = { n: Infinity, load: Infinity, last: -1 };
      for (let i = 0; i < n; i++) if (set & (1 << i)) { const was = best[set ^ (1 << i)]!; const fits = was.load + watts[i]! <= most; const [m, load] = [fits ? was.n : was.n + 1, fits ? was.load + watts[i]! : watts[i]!]; if (m < got.n || (m === got.n && load < got.load - 1e-12)) got = { n: m, load, last: i }; }
      best.push(got);
    }
    const groups: number[][] = [];
    for (let set = (1 << n) - 1, no = Infinity; set; ) { const { n: m, last } = best[set]!; const rest = set ^ (1 << last); if (m !== no) groups.push([]); no = m; groups.at(-1)!.push(last); const was = best[rest]!; if (was.n !== m) no = Infinity; set = rest; }
    return { groups: groups.map((l) => l.sort((a, b) => a - b)).sort((a, b) => a[0]! - b[0]!), sure: true };
  }
  const groups: { load: number; own: number[] }[] = [];
  for (const i of [...watts.keys()].sort((a, b) => watts[b]! - watts[a]! || a - b)) { const to = groups.find((g) => g.load + watts[i]! <= most); if (to) { to.load += watts[i]!; to.own.push(i); } else groups.push({ load: watts[i]!, own: [i] }); }
  return { groups: groups.map((g) => g.own.sort((a, b) => a - b)).sort((a, b) => a[0]! - b[0]!), sure: groups.length === least };
}

// ───────────────────────── 전선의 길 ─────────────────────────

/** 세운 면에서 본 것 하나: 네모와, 뚫고 지날 수 있는 쪽(누운 판은 세로로, 선 판은 가로로)과 그 줄에서 구멍의 가운데가 설 수 있는 구간들 */
export interface Wall {
  k: number;
  box: readonly [x0: number, x1: number, z0: number, z1: number];
  way: 'up' | 'across' | null;
  at: Span[];
  /** 이미 낸 구멍들의 자리 */
  had: number[];
}
export type P2 = readonly [number, number];
/** 판 하나를 지나는 자리. fresh: 새로 뚫는다 */
export interface Pass { wall: number; at: number; fresh: boolean }
/**
 * 두 점을 잇는 가로세로의 길: 판에서 r만큼 떨어지고, 새로 뚫는 구멍이 가장 적은 것 가운데 가장 짧은 것. wide: 가구의 두 끝(그 밖으로 나가지 않는다). 없으면 까닭
 */
export function routeIn(walls: readonly Wall[], r: number, [w0, w1]: Span, from: P2, to: P2): { path: P2[]; long: number; through: Pass[] } | 'tight' | 'shut' {
  const eps = 1e-6;
  const fat = walls.map(({ box: [a, b, c, d] }) => [a - r, b + r, c - r, d + r] as const);
  const within = (x: number, z: number): boolean => fat.some(([a, b, c, d]) => x > a + eps && x < b - eps && z > c + eps && z < d - eps);
  const bound = (x: number): boolean => x >= w0 + r - eps && x <= w1 - r + eps;
  if ([from, to].some(([x, z]) => within(x, z) || !bound(x))) return 'tight';
  const uniq = (l: number[]): number[] => l.sort((a, b) => a - b).filter((v, k) => !k || v - l[k - 1]! > eps);
  const doors = (k: number): number[] => [...walls[k]!.at.flat(), ...walls[k]!.had];
  const xs = uniq([from[0], to[0], w0 + r, w1 - r, ...fat.flatMap(([a, b]) => [a, b]), ...walls.flatMap((w, k) => (w.way === 'up' ? doors(k) : []))].filter(bound));
  const zs = uniq([from[1], to[1], ...fat.flatMap(([, , c, d]) => [c, d]), ...walls.flatMap((w, k) => (w.way === 'across' ? doors(k) : []))]);
  /** v보다 작지 않은 첫 줄 */
  const idx = (l: readonly number[], v: number): number => { let [a, b] = [0, l.length]; while (a < b) { const m = (a + b) >> 1; if (l[m]! < v - eps) a = m + 1; else b = m; } return a; };
  const nz = zs.length;
  // ── 막힌 데 ── 판마다 제 칸만 적는다. 줄에는 판의 곁이 모두 들어 있어, 이웃한 두 줄 사이는 통째로 막혔거나 비었다
  const open = new Uint8Array(xs.length * nz).fill(1);
  /** 다음 줄(오른쪽 · 위)까지 가지 못한다 */
  const [stopX, stopZ] = [new Uint8Array(open.length), new Uint8Array(open.length)];
  /** 줄마다 그 줄이 속을 지나는 판들 */
  const [onX, onZ] = [xs.map((): number[] => []), zs.map((): number[] => [])];
  /** 뚫고 지나기 시작할 수 있는 자리마다의 판과 가는 쪽 */
  const gates = new Map<number, [wall: number, way: 1 | -1][]>();
  walls.forEach((w, k) => {
    const [a, b, c, d] = fat[k]!;
    const [i0, i1, j0, j1] = [idx(xs, a), idx(xs, b), idx(zs, c), idx(zs, d)];
    const [p0, q0] = [idx(xs, a + 2 * eps), idx(zs, c + 2 * eps)];
    for (let i = p0; i < i1; i++) { onX[i]!.push(k); for (let j = q0; j < j1; j++) open[i * nz + j] = 0; }
    for (let j = q0; j < j1; j++) onZ[j]!.push(k);
    for (let i = Math.max(0, i0); i < i1 && i + 1 < xs.length; i++) for (let j = q0; j < j1; j++) stopX[i * nz + j] = 1;
    for (let i = p0; i < i1; i++) for (let j = j0; j < j1; j++) stopZ[i * nz + j] = 1;
    if (!w.way) return;
    const up = w.way === 'up';
    const line = up ? xs : zs;
    for (let i = up ? p0 : q0; i < (up ? i1 : j1); i++) {
      if (!fits(w, line[i]!)) continue;
      for (const [at, way] of [[up ? j0 : i0, 1], [up ? j1 : i1, -1]] as const) {
        const node = up ? i * nz + at : at * nz + i;
        // 가구의 끝 밖은 줄이 없다
        if (!up && (at >= xs.length || Math.abs(xs[at]! - (way > 0 ? a : b)) > 2 * eps)) continue;
        const had = gates.get(node);
        if (had) had.push([k, way]); else gates.set(node, [[k, way]]);
      }
    }
  });
  function fits(w: Wall, at: number): boolean { return w.had.some((v) => Math.abs(v - at) < eps) || w.at.some(([p, q]) => at >= p - eps && at <= q + eps); }
  const cost = new Float64Array(open.length).fill(Infinity);
  const back = new Int32Array(open.length).fill(-1);
  const via: (readonly Pass[])[] = Array.from({ length: open.length }, () => []);
  const [start, goal] = [idx(xs, from[0]) * nz + idx(zs, from[1]), idx(xs, to[0]) * nz + idx(zs, to[1])];
  cost[start] = 0;
  // 둘로 나눈 더미. 넣은 때의 비용을 함께 담는다: 뒤에 줄어든 비용으로 견주면 차례가 어긋나 더 긴 길을 고를 수 있다
  const heap: [cost: number, node: number][] = [[0, start]];
  const less = (a: number, b: number): boolean => heap[a]![0] < heap[b]![0] || (heap[a]![0] === heap[b]![0] && heap[a]![1] < heap[b]![1]);
  const swap = (a: number, b: number): void => { [heap[a], heap[b]] = [heap[b]!, heap[a]!]; };
  const push = (v: number): void => { let i = heap.push([cost[v]!, v]) - 1; while (i) { const p = (i - 1) >> 1; if (!less(i, p)) break; swap(i, p); i = p; } };
  const pop = (): number => { const [, v] = heap[0]!; const last = heap.pop()!; if (heap.length) { heap[0] = last; for (let i = 0; ; ) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && less(c, m)) m = c; if (m === i) break; swap(i, m); i = m; } } return v; };
  const done = new Uint8Array(open.length);
  while (heap.length) {
    const i = pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === goal) break;
    const [ix, iz] = [Math.floor(i / nz), i % nz];
    const step = (j: number, by: number, through: readonly Pass[]): void => { const c = cost[i]! + by + DEAR * through.reduce((m, t) => m + +t.fresh, 0); if (c < cost[j]! - eps) { cost[j] = c; back[j] = i; via[j] = through; push(j); } };
    if (ix + 1 < xs.length && !stopX[i] && open[i + nz]) step(i + nz, xs[ix + 1]! - xs[ix]!, []);
    if (ix && !stopX[i - nz] && open[i - nz]) step(i - nz, xs[ix]! - xs[ix - 1]!, []);
    if (iz + 1 < nz && !stopZ[i] && open[i + 1]) step(i + 1, zs[iz + 1]! - zs[iz]!, []);
    if (iz && !stopZ[i - 1] && open[i - 1]) step(i - 1, zs[iz]! - zs[iz - 1]!, []);
    for (const [k, on] of gates.get(i) ?? []) {
      const up = walls[k]!.way === 'up';
      const [at, here] = up ? [xs[ix]!, zs[iz]!] : [zs[iz]!, xs[ix]!];
      // 맞닿은 판(나란히 놓은 두 장의 옆판, 덧댄 판)은 함께 지난다: 뒤가 빌 때까지 하나씩 더한다
      const pass: Pass[] = [];
      const near = up ? onX[ix]! : onZ[iz]!;
      let [end, fine] = [here, true];
      for (let more = true; more && fine; ) {
        more = false;
        for (const j of near) {
          if (pass.some((p) => p.wall === j)) continue;
          const [lo, hi] = up ? [fat[j]![2], fat[j]![3]] : [fat[j]![0], fat[j]![1]];
          if (j !== k && !(on > 0 ? lo < end - eps && hi > here + eps : hi > end + eps && lo < here - eps)) continue;
          const own = walls[j]!;
          if (own.way !== walls[k]!.way || !fits(own, at)) { fine = false; break; }
          pass.push({ wall: j, at, fresh: !own.had.some((v) => Math.abs(v - at) < eps) });
          end = on > 0 ? Math.max(end, hi) : Math.min(end, lo);
          more = true;
        }
      }
      if (!fine) continue;
      const m = up ? idx(zs, end) : idx(xs, end);
      if (m >= (up ? zs : xs).length || Math.abs((up ? zs : xs)[m]! - end) > 2 * eps) continue;
      const j = up ? ix * nz + m : m * nz + iz;
      if (open[j]) step(j, Math.abs(end - here), pass);
    }
  }
  if (!Number.isFinite(cost[goal]!)) return 'shut';
  const path: P2[] = [];
  const through: Pass[] = [];
  for (let i = goal; i >= 0; i = back[i]!) { path.push([xs[Math.floor(i / nz)]!, zs[i % nz]!]); for (const t of [...via[i]!].reverse()) through.push(t); }
  path.reverse();
  // 한 줄에 놓인 점은 뺀다
  const bent = path.filter((p, k) => { const [a, b] = [path[k - 1], path[k + 1]]; return !a || !b || !((Math.abs(a[0] - p[0]) < eps && Math.abs(b[0] - p[0]) < eps) || (Math.abs(a[1] - p[1]) < eps && Math.abs(b[1] - p[1]) < eps)); });
  return { path: bent, long: bent.reduce((s, p, k) => (k ? s + Math.abs(p[0] - bent[k - 1]![0]) + Math.abs(p[1] - bent[k - 1]![1]) : 0), 0), through: through.reverse() };
}

// ───────────────────────── 모두 ─────────────────────────

/** 움직이는 것(문 · 서랍)의 번호들 */
const movingIn = ({ fronts }: Model['units'][number]): Set<number> => new Set([...fronts.leaves, ...fronts.drawers].flatMap((x) => [...x.own, ...x.along]));
/** 그 가구의 뒤판의 앞면(이은 것은 더한다). 없으면 가구의 뒤 끝 */
export function rearOf(own: readonly Seen[]): number {
  const [lo, hi] = [0, 1].map((e) => [0, 1, 2].map((c) => own.reduce((m, s) => (e ? Math.max(m, s.hi[c]!) : Math.min(m, s.lo[c]!)), e ? -Infinity : Infinity))) as [number[], number[]];
  const flat = own.filter((s) => s.hi[1] - s.lo[1] <= THIN && s.lo[1] > (lo[1]! + hi[1]!) / 2);
  const wide = (s: Seen): number => (s.hi[0] - s.lo[0]) * (s.hi[2] - s.lo[2]);
  return flat.reduce((m, s) => (flat.reduce((n, q) => (Math.abs(q.lo[1] - s.lo[1]) < 1 ? n + wide(q) : n), 0) >= SHARE * (hi[0]! - lo[0]!) * (hi[2]! - lo[2]!) ? Math.min(m, s.lo[1]) : m), hi[1]!);
}
/** 상자 둘의 사이. 겹치면 0 */
const apart = (p: Box, q: Box): number => Math.hypot(...[0, 1, 2].map((c) => Math.max(0, p.lo[c]! - q.hi[c]!, q.lo[c]! - p.hi[c]!)));

export function* lightAll({ model, planks, book, kept }: LightAsk): Generator<void, LightGot> {
  const { solids, units, rooms } = model;
  const moving = units.map(movingIn);
  const goes = new Set(moving.flatMap((m) => [...m]));
  const stills = units.map(({ sight }) => sight.near.filter((k) => !solids[k]!.hard && !rooms[k] && !goes.has(k)));
  const lamps: LampGot[] = [];
  const strips: Strip[] = [];
  // ── 조명마다의 토막 ──
  for (const [n, x] of kept.lamps.entries()) {
    const [profile, tape] = [named(book.profiles, x.profile), named(book.tapes, x.tape)];
    const own = sameOf(planks, x.id, x.all && planks.find((p) => p.id === x.id)?.board.a !== 0);
    const lacks: Lack[] = [];
    if (!own.length) lacks.push('plank');
    if (x.off === null) lacks.push('off');
    if (x.ends.includes(null)) lacks.push('ends');
    if (!profile) lacks.push('profile'); else for (const k of ['w', 'deep', 'cap'] as const) if (profile[k] === null) lacks.push(k);
    if (!tape) lacks.push('tape'); else for (const k of ['step', 'watt', 'volt', 'most'] as const) if (tape[k] === null) lacks.push(k);
    if (book.left === null) lacks.push('left');
    if (x.to < 0) lacks.push('to');
    const got: LampGot = { lacks, planks: own, strips: [], rooms: [], done: false, bad: [], profile, tape };
    lamps.push(got);
    const need: readonly Lack[] = ['plank', 'off', 'ends', 'profile', 'tape', 'w', 'deep', 'cap', 'step'];
    if (lacks.some((k) => need.includes(k))) continue;
    got.done = true;
    const [w, deep, cap, sunk] = [profile!.w!, profile!.deep!, profile!.cap!, profile!.kind === 'sunk'];
    for (const plank of own) {
      const { board, k, unit } = plank;
      const { sight, fronts } = units[unit]!;
      const { a } = board;
      const { r, o } = waysOf(board);
      const off = offHere(x, plank)!;
      const c = x.far ? board.hi[o] - off : board.lo[o] + off;
      const face = x.side ? board.hi[a] : board.lo[a];
      const sign = x.side ? 1 : -1;
      const me = sight.of(k);
      const high = sunk ? FRONT : deep;
      const near = stills[unit]!.filter((j) => j !== k).map((j) => sight.of(j));
      const found = roomsAlong(me, board, x.side, c, w, high, near);
      yield;
      if (!found) { got.bad.push({ why: 'bare' }); continue; }
      if (!found.rooms.length) { got.bad.push({ why: 'none' }); continue; }
      if (!got.rooms.length) got.rooms = found.rooms.map(([p, q]) => q - p);
      for (const [nth, [p, q]] of found.rooms.entries()) {
        if (x.skip.includes(nth)) continue;
        const { whole, cut, tape: long, dark } = lengthsIn(q - p, x.ends as [number, number], cap, tape!.step!);
        const [from, to] = [p + x.ends[0]!, q - x.ends[1]!];
        const box = (z0: number, z1: number, r0 = from, r1 = to): Box => { const lo: V3 = [0, 0, 0]; const hi: V3 = [0, 0, 0]; [lo[r], hi[r], lo[o], hi[o], lo[a], hi[a]] = [r0, r1, c - w / 2, c + w / 2, Math.min(z0, z1), Math.max(z0, z1)]; return { lo, hi }; };
        const body = sunk ? box(face - sign * deep, face) : box(face, face + sign * deep);
        const bad: Clash[] = [];
        const open: [boolean, boolean] = [sunk && from - found.ends[0] < 0.05, sunk && found.ends[1] - to < 0.05];
        const s: Strip = { lamp: n, plank, nth, side: x.side, from, to, o0: c - w / 2, o1: c + w / 2, open, whole, cut, tape: long, dark, watt: (long / 1000) * (tape!.watt ?? 0), body, bad };
        got.strips.push(s);
        strips.push(s);
        if (long <= 0) { bad.push({ why: 'short', by: Math.max(0, cut) }); continue; }
        if (tape!.most !== null && long > tape!.most * (x.feed === 2 ? 2 : 1) + GRAIN) bad.push({ why: 'far', by: tape!.most });
        // ── 남는 살 ──
        if (sunk && book.left !== null) for (const b of leftIn(me, board, x.side, body, book.left, open)) bad.push(b);
        // ── 앞에 있는 철물과 문 · 서랍 ──
        const front = box(face + sign * 0.02, face + sign * high);
        for (const j of sight.near) {
          const { hard } = solids[j]!;
          if (j === k || rooms[j] || (!hard && !goes.has(j)) || !fleshIn(sight.of(j), front)) continue;
          bad.push({ why: hard ? 'iron' : 'front', k: j });
        }
        if (!sunk) for (const d of fronts.drawers) {
          const swept: Box = { lo: [d.lo[0], d.lo[1] - (d.hi[1] - d.lo[1]), d.lo[2]], hi: [d.hi[0], d.lo[1], d.hi[2]] };
          if (touching(shrunk(swept, 0.05), body) && !bad.some((b) => b.why === 'front' && d.own.includes(b.k!))) bad.push({ why: 'pull', k: d.own[0]! });
        }
        yield;
      }
    }
  }
  // ── 조명끼리 ── 일의 양: 토막의 짝
  const { left } = book;
  strips.forEach((s, i) => strips.forEach((t, j) => {
    // 띠가 들어가지 않아 달지 않는 토막은 파지도 붙이지도 않는다
    if (i === j || s.plank.unit !== t.plank.unit || !(s.tape > 0 && t.tape > 0)) return;
    const same = s.plank.k === t.plank.k;
    const gap = apart(s.body, t.body);
    const [p, q] = [s, t].map((x) => lamps[x.lamp]!.profile!.kind === 'sunk') as [boolean, boolean];
    if (same && p && q ? gap < (left ?? 0) - GRAIN || gap < GRAIN : gap <= 0 && touching(shrunk(s.body, 0.05), t.body)) { if (!s.bad.some((b) => b.why === 'twin')) s.bad.push({ why: 'twin', by: gap, k: t.plank.k }); }
  }));
  yield;

  // ── 안정기 ──
  const places = kept.places.map((x, n): PlaceGot => {
    const driver = named(book.drivers, x.driver);
    const plank = planks.find((p) => p.id === x.id) ?? null;
    const lacks: Lack[] = [];
    const bad: Clash[] = [];
    if (!plank || x.x === null || x.y === null) lacks.push('place');
    if (!driver) lacks.push('driver');
    else { if (driver.volt === null) lacks.push('dvolt'); if (driver.watt === null) lacks.push('dwatt'); if (driver.l === null || driver.w === null || driver.h === null) lacks.push('size'); }
    if (book.spare === null) lacks.push('spare');
    const own = strips.flatMap((s, i) => (kept.lamps[s.lamp]!.to === n && s.tape > 0 ? [i] : []));
    const mine = kept.lamps.flatMap((l, i) => (l.to === n ? [i] : []));
    const lit = mine.every((i) => lamps[i]!.done && lamps[i]!.tape!.watt !== null);
    const load = lit ? own.reduce((m, i) => m + strips[i]!.watt, 0) : null;
    const room = driver?.watt != null && book.spare !== null ? driver.watt * (1 - book.spare / 100) : null;
    for (const i of mine) { const v = lamps[i]!.tape?.volt; if (v != null && driver?.volt != null && Math.abs(v - driver.volt) > 1e-9 && !bad.some((b) => b.why === 'volt')) bad.push({ why: 'volt', by: v }); }
    let split: PlaceGot['split'] = null;
    if (load !== null && room !== null && load > room + 1e-9) {
      bad.push({ why: 'over', by: load - room });
      const got = splitLoads(own.map((i) => strips[i]!.watt), room);
      split = got && { ...got, groups: got.groups.map((g) => g.map((i) => own[i]!)) };
    }
    let body: Box | null = null;
    if (plank && !lacks.includes('place') && driver && !lacks.includes('size')) {
      const { a, u, v, lo, hi } = plank.board;
      const at = spotOf(x, plank)!;
      const [du, dv] = x.turn ? [driver.w!, driver.l!] : [driver.l!, driver.w!];
      body = { lo: [0, 0, 0], hi: [0, 0, 0] };
      for (const [c, size] of [[u, du], [v, dv]] as const) [body.lo[c], body.hi[c]] = [at[c]! - size / 2, at[c]! + size / 2];
      [body.lo[a], body.hi[a]] = x.side ? [hi[a], hi[a] + driver.h!] : [lo[a] - driver.h!, lo[a]];
      const past = Math.max(lo[u] - body.lo[u], body.hi[u] - hi[u], lo[v] - body.lo[v], body.hi[v] - hi[v]);
      if (past > GRAIN) bad.push({ why: 'past', by: past });
      const { sight, fronts } = units[plank.unit]!;
      for (const j of sight.near) if (j !== plank.k && !rooms[j] && fleshIn(sight.of(j), body)) { bad.push({ why: 'bump', k: j }); break; }
      for (const d of fronts.drawers) if (touching(shrunk({ lo: [d.lo[0], d.lo[1] - (d.hi[1] - d.lo[1]), d.lo[2]], hi: [d.hi[0], d.lo[1], d.hi[2]] }, 0.05), body)) { bad.push({ why: 'pull', k: d.own[0]! }); break; }
    }
    return { lacks, plank, driver, body, load, room, split, bad };
  });
  places.forEach((p, i) => places.forEach((q, j) => { if (i !== j && p.body && q.body && p.plank!.unit === q.plank!.unit && touching(shrunk(p.body, 0.05), q.body) && !p.bad.some((b) => b.why === 'twin')) p.bad.push({ why: 'twin' }); }));
  for (const s of strips) if (places.some((p) => p.body && p.plank!.unit === s.plank.unit && lamps[s.lamp]!.profile!.kind === 'face' && touching(shrunk(p.body, 0.05), s.body))) s.bad.push({ why: 'bump' });
  yield;

  // ── 전선과 구멍 ──
  const switches: LightGot['switches'] = kept.switches.map((x) => { const plank = planks.find((p) => p.id === x.id) ?? null; return { lacks: [...(!plank || x.x === null || x.y === null ? ['place' as const] : []), ...(x.d === null ? ['d' as const] : []), ...(x.to < 0 ? ['to' as const] : [])], plank, bad: [] }; });
  const lacks: Lack[] = [];
  if (kept.lamps.length && book.hole === null) lacks.push('hole');
  if (kept.lamps.length && book.back === null) lacks.push('back');
  if (kept.lamps.length && book.left === null) lacks.push('left');
  const out: LightGot = { lamps, strips, places, switches, wires: [], holes: [], rears: new Map(), rowOf: [], lacks };
  // 스위치의 구멍은 전선과 상관없이 낸다
  kept.switches.forEach((x, i) => {
    const got = switches[i]!;
    if (got.lacks.some((k) => k !== 'to')) return;
    const at = spotOf(x, got.plank!)!;
    const hole = holeAt(got.plank!.k, got.plank!.unit, got.plank!.board, at, x.d!);
    out.holes.push({ ...hole, n: 0, sw: i });
  });
  if (lacks.length) { yield* judge(model, out, book); return out; }
  yield* routeAll(model, out, book, kept, moving);
  yield* judge(model, out, book);
  return out;
}
const holeAt = (k: number, unit: number, board: Board, at: V3, d: number): Hole => { const mid = [...at] as V3; mid[board.a] = (board.lo[board.a] + board.hi[board.a]) / 2; return { k, unit, board, at: mid, d, n: 1, bad: [] }; };

/** 홈의 둘레에 남는 살이 모자란 데들: 까닭마다 가장 짧은 것 하나씩 */
function leftIn(me: Seen, { a, u, v, lo, hi }: Board, side: Face, body: Box, left: number, open: readonly [boolean, boolean]): Clash[] {
  const { r, o } = waysOf({ a, u, v });
  const face = side ? hi[a] : lo[a];
  const best = new Map<Bad, Clash>();
  const { q } = me;
  const wide: Box = { lo: body.lo.map((x) => x - left) as V3, hi: body.hi.map((x) => x + left) as V3 };
  for (let k = 0; k < q.length; k += 9) {
    const on = (c: Axis): Span => [Math.min(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!), Math.max(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!)];
    if (([0, 1, 2] as const).some((c) => { const [p, s] = on(c); return p > wide.hi[c] || s < wide.lo[c]; })) continue;
    const [h0, h1] = on(a);
    // 홈을 파는 면
    if (Math.max(Math.abs(h0 - face), Math.abs(h1 - face)) < 0.02) continue;
    // 열린 끝: 판의 그 끝의 면은 홈이 지나간다. 끝의 면이 여러 면으로 나뉘었거나 비스듬할 수 있어, 그 평면이 홈의 폭에서 놓인 자리로 견준다
    if (open[0] || open[1]) {
      const at = planeAt(q, k, a, r, o, body.lo[o], body.hi[o]);
      // 넓이가 없는 세모(면을 나누다 생긴 실금)는 이웃한 세모가 그 변을 말한다
      if (at === 'line') continue;
      if (at && ((open[0] && Math.abs(Math.max(at[0], at[1]) - body.lo[r]) < 0.06) || (open[1] && Math.abs(Math.min(at[0], at[1]) - body.hi[r]) < 0.06))) continue;
    }
    const { d, way, at } = gapTo(q, k, shrunk(body, 0.002));
    if (d >= left - GRAIN) continue;
    const main = ([0, 1, 2] as const).reduce<Axis>((m, c) => (Math.abs(way[c]) > Math.abs(way[m]) + 1e-9 ? c : m), a);
    // 반대 면에 닿거나 뚫고 나가는 깊이도 두께에 남는 살이 모자란 것이다
    const back = h1 - h0 < 0.02 && Math.abs(h0 - (side ? lo[a] : hi[a])) < 0.02;
    const why: Bad = back ? 'thick' : d === 0 ? 'cut' : main === a ? 'thick' : main === r ? 'end' : 'side';
    const had = best.get(why);
    if (!had || d < had.by! - 1e-9) best.set(why, { why, by: d, at: at[r] - lo[r] });
  }
  // 구멍과 만나면 그 구멍의 다른 벽까지의 거리는 말하지 않는다. 반대 면까지의 살은 따로다
  const plain = hi[a] - lo[a] - (body.hi[a] - body.lo[a]);
  return [...best.values()].filter((x) => !best.has('cut') || x.why === 'cut' || (x.why === 'thick' && Math.abs(x.by! - Math.max(0, plain)) < 0.05));
}
/** 판의 두께를 따라 서서 축 r 쪽을 보는 면이면, 그 평면이 폭의 두 가(o0 · o1)에서 놓인 r의 자리. 아니면 null, 넓이가 없으면 line */
function planeAt(q: ArrayLike<number>, k: number, a: Axis, r: Axis, o: Axis, o0: number, o1: number): [number, number] | 'line' | null {
  const p = [0, 3, 6].map((v) => [q[k + v]!, q[k + v + 1]!, q[k + v + 2]!] as V3) as [V3, V3, V3];
  const [e, f] = [sub(p[1], p[0]), sub(p[2], p[0])];
  const n: V3 = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
  const long = Math.hypot(...n);
  if (long < 1e-6 * Math.max(Math.hypot(...e), Math.hypot(...f)) ** 2) return 'line';
  if (Math.abs(n[a]) > 1e-3 * long || Math.abs(n[r]) < 0.7 * long) return null;
  const at = (x: number): number => p[0][r] - (n[o] * (x - p[0][o])) / n[r];
  return [at(o0), at(o1)];
}
/** 구멍마다: 판의 다른 면까지 남는 살, 홈과 다른 구멍, 맞은 면을 막은 것 */
function* judge(model: Model, out: LightGot, { left }: LightBook): Generator<void> {
  for (const [i, h] of out.holes.entries()) {
    const { sight } = model.units[h.unit]!;
    const { a, u, v, lo, hi } = h.board;
    const { q } = sight.of(h.k);
    const r = h.d / 2;
    const least = left ?? 0;
    /** 다른 홈이나 구멍과 이보다 가까우면 말한다. 길은 꼭 남길 살만큼(0.005 mm까지) 떨어진 데로도 간다 */
    const close = Math.max(least - GRAIN, GRAIN / 2);
    const [cu, cv] = [h.at[u], h.at[v]];
    const own = h.strip === undefined ? null : out.strips[h.strip]!;
    let best = Infinity;
    let filled = false;
    for (let k = 0; k < q.length; k += 9) {
      const on = (c: Axis): Span => [Math.min(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!), Math.max(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!)];
      const [h0, h1] = on(a);
      const flat = h1 - h0 < 0.02 && (Math.abs(h0 - lo[a]) < 0.02 || Math.abs(h0 - hi[a]) < 0.02);
      const [[p0, p1], [s0, s1]] = [on(u), on(v)];
      if (p0 > cu + r + least || p1 < cu - r - least || s0 > cv + r + least || s1 < cv - r - least) continue;
      if (flat) { filled ||= inTri(q, k, u, v, cu, cv); continue; }
      best = Math.min(best, flatGap(q, k, u, v, cu, cv) - r);
    }
    if (!filled) h.bad.push({ why: 'bare' });
    else if (best < least - GRAIN) h.bad.push(best < GRAIN ? { why: 'cut' } : { why: 'side', by: best });
    for (const s of out.strips) {
      if (s === own || s.plank.k !== h.k || !(s.tape > 0) || out.lamps[s.lamp]!.profile!.kind !== 'sunk') continue;
      const gap = Math.hypot(Math.max(0, s.body.lo[u] - cu, cu - s.body.hi[u]), Math.max(0, s.body.lo[v] - cv, cv - s.body.hi[v])) - r;
      if (gap < close && !h.bad.some((b) => b.why === 'twin')) h.bad.push({ why: 'twin', by: Math.max(0, gap) });
    }
    // 홈 속의 구멍은 홈의 폭보다 작아야 한다: 폭과 같으면 홈의 두 벽을 스친다
    if (own && out.lamps[own.lamp]!.profile!.kind === 'sunk' && h.d > own.o1 - own.o0 - 0.1) h.bad.push({ why: 'wide', by: own.o1 - own.o0 });
    out.holes.forEach((g, j) => { if (j !== i && g.k === h.k && Math.hypot(g.at[u] - cu, g.at[v] - cv) - r - g.d / 2 < close && !h.bad.some((b) => b.why === 'twin')) h.bad.push({ why: 'twin', by: Math.max(0, Math.hypot(g.at[u] - cu, g.at[v] - cv) - r - g.d / 2) }); });
    // 앞뒤에 닿은 다른 것
    const box: Box = { lo: [0, 0, 0], hi: [0, 0, 0] };
    for (const [c, at] of [[u, cu], [v, cv]] as const) [box.lo[c], box.hi[c]] = [at - 0.7 * r, at + 0.7 * r];
    [box.lo[a], box.hi[a]] = [lo[a] - 1, hi[a] + 1];
    for (const j of sight.near) if (j !== h.k && !model.rooms[j] && touching(sight.of(j), box) && !h.bad.some((b) => b.why === 'back') && !out.holes.some((g) => g.k === j && g.board.a === a && Math.hypot(g.at[u] - cu, g.at[v] - cv) < 0.01) && fleshIn(sight.of(j), box)) h.bad.push({ why: 'back', k: j });
    yield;
  }
}
const inTri = (q: ArrayLike<number>, k: number, u: Axis, v: Axis, x: number, y: number): boolean => { let [plus, less] = [false, false]; for (let e = 0; e < 3; e++) { const [i, j] = [k + 3 * e, k + 3 * ((e + 1) % 3)]; const s = (q[j + u]! - q[i + u]!) * (y - q[i + v]!) - (q[j + v]! - q[i + v]!) * (x - q[i + u]!); plus ||= s > 1e-9; less ||= s < -1e-9; } return !(plus && less); };
/** 세모(축 c와 앞뒤에서 본 것)에서 far보다 가까운, 앞뒤가 y인 줄의 구간. 볼록한 것이라 하나다 */
function spanNear(q: ArrayLike<number>, k: number, c: Axis, y: number, far: number): Span | null {
  let [lo, hi] = [Infinity, -Infinity];
  const see = (x: number): void => { lo = Math.min(lo, x); hi = Math.max(hi, x); };
  for (let e = 0; e < 3; e++) {
    const [i, j] = [k + 3 * e, k + 3 * ((e + 1) % 3)];
    const [ax, ay, dx, dy] = [q[i + c]!, q[i + 1]!, q[j + c]! - q[i + c]!, q[j + 1]! - q[i + 1]!];
    if (Math.abs(ay - y) <= far) { const half = Math.sqrt(far * far - (ay - y) ** 2); see(ax - half); see(ax + half); }
    // 변에서 far만큼 떨어진 나란한 두 줄이 그 줄과 만나는 데. 발이 변 안에 있을 때만
    const long = Math.hypot(dx, dy);
    if (Math.abs(dy) < 1e-9 * Math.max(1, long)) continue;
    for (const side of [-far, far]) { const x = ax + (dx * (y - ay) - side * long) / dy; const t = ((x - ax) * dx + (y - ay) * dy) / (long * long); if (t >= 0 && t <= 1) see(x); }
  }
  return lo <= hi ? [lo, hi] : null;
}
/** 두께 쪽에서 본 삼각형까지의 거리 */
function flatGap(q: ArrayLike<number>, k: number, u: Axis, v: Axis, x: number, y: number): number {
  const area = Math.abs((q[k + 3 + u]! - q[k + u]!) * (q[k + 6 + v]! - q[k + v]!) - (q[k + 3 + v]! - q[k + v]!) * (q[k + 6 + u]! - q[k + u]!));
  if (area > 1e-6 && inTri(q, k, u, v, x, y)) return 0;
  let best = Infinity;
  for (let e = 0; e < 3; e++) {
    const [i, j] = [k + 3 * e, k + 3 * ((e + 1) % 3)];
    const [ax, ay, dx, dy] = [q[i + u]!, q[i + v]!, q[j + u]! - q[i + u]!, q[j + v]! - q[i + v]!];
    const l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  }
  return best;
}

/** 전선마다의 길 */
function* routeAll(model: Model, out: LightGot, book: LightBook, kept: KeptLight, moving: readonly Set<number>[]): Generator<void> {
  const r = book.hole! / 2;
  const left = book.left!;
  const { strips, places } = out;
  const { units } = model;
  const stillIn = units.map(({ ask: { own } }, i) => own.filter((k) => !moving[i]!.has(k)));
  const boxes = units.map(({ sight }, i) => { const l = stillIn[i]!.map((k) => sight.of(k)); return { lo: [0, 1, 2].map((c) => l.reduce((m, s) => Math.min(m, s.lo[c]!), Infinity)) as V3, hi: [0, 1, 2].map((c) => l.reduce((m, s) => Math.max(m, s.hi[c]!), -Infinity)) as V3 }; });
  /** 같은 쪽을 보고 옆으로 나란히 닿은 가구들은 한 무리다: 전선이 옆판을 지나 간다. 일의 양: 가구의 수의 제곱 */
  const rowOf = units.map((_, i) => i);
  units.forEach((p, i) => units.forEach((q, j) => {
    if (j <= i || rowOf[i] === rowOf[j] || p.sight.frame.some((v, c) => dot(v as V3, q.sight.frame[c] as V3) < 1 - 1e-9)) return;
    const [a, b] = [boxes[i]!, boxes[j]!];
    if (Math.max(a.lo[0], b.lo[0]) - Math.min(a.hi[0], b.hi[0]) > BESIDE || ([1, 2] as const).some((c) => Math.min(a.hi[c], b.hi[c]) - Math.max(a.lo[c], b.lo[c]) < 100)) return;
    const [to, from] = [rowOf[i]!, rowOf[j]!];
    rowOf.forEach((v, k) => { if (v === from) rowOf[k] = to; });
  }));
  out.rowOf = rowOf;
  /** 무리마다 전선이 지나는 면과 거기 걸린 판들 */
  const made = new Map<number, { y: number; walls: Wall[]; wide: Span }>();
  const planeOf = (unit: number): { y: number; walls: Wall[]; wide: Span } => {
    const had = made.get(rowOf[unit]!);
    if (had) return had;
    const group = units.flatMap((_, i) => (rowOf[i] === rowOf[unit] ? [i] : []));
    const { sight } = units[unit]!;
    const still = group.flatMap((i) => stillIn[i]!);
    const seen = still.map((k) => sight.of(k));
    // 뒤판의 앞면이 저마다 다르면 가장 앞의 것에서 잰다
    const rear = group.reduce((m, i) => Math.min(m, rearOf(stillIn[i]!.map((k) => sight.of(k)))), Infinity);
    const y = rear - book.back!;
    const hits = (lo: number, hi: number): boolean => lo < y + r - GRAIN && hi > y - r + GRAIN;
    const extra = [...new Set([...strips.map((s) => s.plank), ...places.flatMap((p) => p.plank ?? [])].flatMap((p) => (group.includes(p.unit) && !still.includes(p.k) ? [p.k] : [])))];
    const walls = [...still, ...extra].flatMap((k): Wall[] => {
      const s = sight.of(k);
      if (!hits(s.lo[1], s.hi[1])) return [];
      const [w, , t] = [0, 1, 2].map((c) => s.hi[c]! - s.lo[c]!) as V3;
      const way = !s.square && Math.min(w, t) > 60 ? null : t <= w && t <= 60 ? 'up' : w < t && w <= 60 ? 'across' : null;
      const c: Axis = way === 'across' ? 2 : 0;
      const a: Axis = way === 'across' ? 0 : 2;
      // 그 줄에서 구멍의 가운데가 설 수 있는 데: 판의 끝과 구멍 · 홈에서 남길 살까지 떨어진 곳
      let at: Span[] = way ? [[s.lo[c] + r + left, s.hi[c] - r - left]] : [];
      const far = r + left;
      if (way) for (let i = 0; i < s.q.length; i += 9) {
        const on = (e: Axis): Span => [Math.min(s.q[i + e]!, s.q[i + 3 + e]!, s.q[i + 6 + e]!), Math.max(s.q[i + e]!, s.q[i + 3 + e]!, s.q[i + 6 + e]!)];
        const [[h0, h1], [y0, y1]] = [on(a), on(1)];
        if (h1 - h0 < 0.02 && (Math.abs(h0 - s.lo[a]) < 0.02 || Math.abs(h0 - s.hi[a]) < 0.02)) continue;
        // 판의 앞이나 뒤 끝: 구멍마다 따로 말한다
        if (y1 - y0 < 0.02 && (Math.abs(y0 - s.lo[1]) < 0.02 || Math.abs(y0 - s.hi[1]) < 0.02)) continue;
        const cut = spanNear(s.q, i, c, y, far - GRAIN / 2);
        if (cut) at = minus(at, cut);
      }
      /** 네모(q)에서 least보다 가까운 데. 꼭 그만큼 떨어진 데는 된다 */
      const off = (q: Pick<Box, 'lo' | 'hi'>, least: number): void => { const by = least - GRAIN / 2; const d = Math.max(0, q.lo[1] - y, y - q.hi[1]); if (d < by) { const half = Math.sqrt(by * by - d * d); at = minus(at, [q.lo[c] - half, q.hi[c] + half]); } };
      if (way) for (const x of strips) if (x.plank.k === k && x.tape > 0 && out.lamps[x.lamp]!.profile!.kind === 'sunk') off(x.body, far);
      // 조명과 스위치에서 바로 뚫을 구멍
      if (way) for (const h of out.holes) if (h.k === k) off({ lo: h.at, hi: h.at }, h.d / 2 + far);
      // 이미 난 넓은 구멍의 속은 벽에서 멀어도 뚫을 살이 없다: 남은 데마다 두 면에 살이 있는지 한 곳만 본다(살과 빈 데는 벽에서 나뉜다)
      const solid = (v: number): boolean => [s.lo[a], s.hi[a]].every((h0) => { for (let i = 0; i < s.q.length; i += 9) if ([0, 3, 6].every((e) => Math.abs(s.q[i + e + a]! - h0) < 0.02) && inTri(s.q, i, c, 1, v, y)) return true; return false; });
      if (way && at.length > 1) at = at.filter(([p, q]) => solid(p + 0.487 * (q - p)));
      // 판에 붙은 철물
      if (way) for (const j of sight.near) if (model.solids[j]!.hard) { const q = sight.of(j); if (q.lo[a] < s.hi[a] + 2 * r && q.hi[a] > s.lo[a] - 2 * r) off(q, r); }
      return [{ k, box: [s.lo[0], s.hi[0], s.lo[2], s.hi[2]], way, at: at.filter(([p, q]) => q >= p), had: [] }];
    });
    for (const i of group) for (const d of units[i]!.fronts.drawers) if (hits(d.lo[1], d.hi[1])) walls.push({ k: d.own[0]!, box: [d.lo[0], d.hi[0], d.lo[2], d.hi[2]], way: null, at: [], had: [] });
    const got = { y, walls, wide: [seen.reduce((m, s) => Math.min(m, s.lo[0]), Infinity), seen.reduce((m, s) => Math.max(m, s.hi[0]), -Infinity)] as Span };
    made.set(rowOf[unit]!, got);
    for (const i of group) out.rears.set(i, rear);
    return got;
  };
  /** 한 끝에서 안정기까지. at: 판의 면에서의 점, n: 그 면이 보는 쪽 */
  const lead = (wire: Omit<Wire, 'path' | 'long' | 'holes' | 'under' | 'stuck' | 'bad'>, start: V3, a: Axis, way: 1 | -1, first: number[], more: number): void => {
    const w: Wire = { ...wire, path: [], long: 0, holes: first, under: false, stuck: null, bad: [] };
    out.wires.push(w);
    const p = places[wire.to]!;
    const { unit } = wire;
    if (rowOf[p.plank!.unit] !== rowOf[unit]) { w.stuck = 'unit'; return; }
    const plane = planeOf(unit);
    const seat = spotOf(kept.places[wire.to]!, p.plank!)!;
    const { a: b } = p.plank!.board;
    /** 판의 면에서 구멍의 반지름만큼 뜬 점 */
    const lift = (at: V3, c: Axis, d: number): V3 => at.map((v, i) => (i === c ? v + d * r : v)) as V3;
    const [from, to] = [lift(start, a, way), lift(seat, b, kept.places[wire.to]!.side ? 1 : -1)];
    const got = routeIn(plane.walls, r, plane.wide, [from[0], from[2]], [to[0], to[2]]);
    if (typeof got === 'string') { w.stuck = got; return; }
    w.path = [from, ...got.path.map(([x, z]): V3 => [x, plane.y, z]), to];
    w.under = got.path.some(([x, z], i) => {
      const u = (x + (got.path[i + 1]?.[0] ?? x)) / 2;
      const low = plane.walls.reduce((m, { box: [x0, x1, z0] }) => (u > x0 - r && u < x1 + r ? Math.min(m, z0) : m), Infinity);
      return Number.isFinite(low) && Math.min(z, got.path[i + 1]?.[1] ?? z) < low - GRAIN;
    });
    // 두 끝에서 판의 면까지 뜬 만큼도
    w.long = more + 2 * r + Math.abs(from[1] - plane.y) + got.long + Math.abs(to[1] - plane.y);
    for (const { wall, at, fresh } of got.through) {
      const own = plane.walls[wall]!;
      const across = own.way === 'across';
      const s = units[unit]!.sight.of(own.k);
      const spot: V3 = across ? [0, plane.y, at] : [at, plane.y, 0];
      if (fresh) {
        own.had.push(at);
        // 다음 구멍은 이 구멍과도 떨어진다
        own.at = minus(own.at, [at - 2 * r - left, at + 2 * r + left]);
        out.holes.push({ ...holeAt(own.k, unit, { a: across ? 0 : 2, u: across ? 1 : 0, v: across ? 2 : 1, lo: [...s.lo], hi: [...s.hi] }, spot, book.hole!), n: 0 });
      }
      const i = out.holes.findIndex((h) => h.k === own.k && h.strip === undefined && h.sw === undefined && Math.abs(h.at[across ? 2 : 0] - at) < 1e-6);
      out.holes[i]!.n++;
      w.holes = [...w.holes, i];
    }
    // 앞뒤로 가는 길에 선 판
    const { sight } = units[unit]!;
    const own = units.flatMap((_, i) => (rowOf[i] === rowOf[unit] ? stillIn[i]! : []));
    for (const [q, not] of [[from, wire.strip >= 0 ? strips[wire.strip]!.plank.k : out.switches[wire.sw]!.plank!.k], [to, p.plank!.k]] as const) {
      const box: Box = { lo: [q[0] - 0.9 * r, Math.min(q[1], plane.y), q[2] - 0.9 * r], hi: [q[0] + 0.9 * r, Math.max(q[1], plane.y), q[2] + 0.9 * r] };
      if (box.hi[1] - box.lo[1] > 0.2) for (const k of own) if (k !== not && fleshIn(sight.of(k), box)) { w.bad.push({ why: 'back', k }); break; }
    }
  };
  /** 조명의 끝마다 전선이 나가는 자리와, 거기서 판을 뚫었으면 그 구멍. 뚫을 것을 모두 안 다음에 길을 찾는다 */
  const starts: { s: Strip; i: number; end: Face; at: V3; hole: number }[] = [];
  for (const [i, s] of strips.entries()) {
    const x = kept.lamps[s.lamp]!;
    const { profile, lacks } = out.lamps[s.lamp]!;
    if (s.tape <= 0 || x.to < 0 || !places[x.to] || places[x.to]!.lacks.includes('place') || lacks.includes('left')) continue;
    const { board, k, unit } = s.plank;
    const { r: along, o } = waysOf(board);
    for (const end of x.feed === 2 ? ([0, 1] as const) : ([x.feed] as const)) {
      // 끝마개의 바로 안쪽
      const at: V3 = [0, 0, 0];
      at[along] = end ? s.to - profile!.cap! - TUCK - r : s.from + profile!.cap! + TUCK + r;
      at[o] = (s.o0 + s.o1) / 2;
      if (x.through) out.holes.push({ ...holeAt(k, unit, board, at, book.hole!), strip: i });
      starts.push({ s, i, end, at, hole: x.through ? out.holes.length - 1 : -1 });
    }
  }
  yield;
  for (const { s, i, end, at, hole } of starts) {
    const { board: { a, lo, hi }, unit } = s.plank;
    const out_ = hole < 0 ? s.side : s.side ? 0 : 1;
    at[a] = out_ ? hi[a] : lo[a];
    lead({ strip: i, end, sw: -1, to: kept.lamps[s.lamp]!.to, unit }, at, a, out_ ? 1 : -1, hole < 0 ? [] : [hole], hole < 0 ? 0 : hi[a] - lo[a]);
    yield;
  }
  for (const [i, x] of kept.switches.entries()) {
    const { plank, lacks } = out.switches[i]!;
    if (lacks.length || !places[x.to] || places[x.to]!.lacks.includes('place')) continue;
    const own = out.holes.findIndex((h) => h.sw === i);
    if (own >= 0) out.holes[own]!.n++;
    lead({ strip: -1, end: 0, sw: i, to: x.to, unit: plank!.unit }, spotOf(x, plank!)!, plank!.board.a, x.side ? 1 : -1, own < 0 ? [] : [own], 0);
    yield;
  }
}

// ───────────────────────── 내기 ─────────────────────────

/** 팔 홈과 뚫을 구멍(convert/fit.ts). from: 그 하나가 어느 토막이나 구멍의 것인가 */
export function cutsOf(got: LightGot, model: Model): { cuts: FitAsk['cuts']; from: { strip?: number; hole?: number }[] } {
  const cuts: FitAsk['cuts'] = [];
  const from: { strip?: number; hole?: number }[] = [];
  got.strips.forEach((s, i) => {
    if (got.lamps[s.lamp]!.profile!.kind !== 'sunk' || s.tape <= 0) return;
    const { board, k, unit } = s.plank;
    const { frame } = model.units[unit]!.sight;
    const { a } = board;
    const { r, o } = waysOf(board);
    const world = (p: number, q: number): V3 => { const at: V3 = [0, 0, 0]; [at[r], at[o], at[a]] = [p, q, s.side ? board.hi[a] : board.lo[a]]; return [0, 1, 2].map((c) => model.base[c]! * model.mm + frame[0][c]! * at[0] + frame[1][c]! * at[1] + frame[2][c]! * at[2]) as V3; };
    cuts.push({ i: model.aparts[k]![0]!, n: frame[a].map((v) => (s.side ? v : 0 - v)) as V3, ring: [world(s.from, s.o0), world(s.to, s.o0), world(s.to, s.o1), world(s.from, s.o1)], deep: s.body.hi[a] - s.body.lo[a], open: s.open });
    from.push({ strip: i });
  });
  got.holes.forEach((h, i) => {
    const { u, v, lo } = h.board;
    cuts.push(cutOf({ id: '', shape: 'round', x: h.at[u] - lo[u], y: h.at[v] - lo[v], w: h.d, h: null, r: null, far: [false, false], all: false }, h.board, model.aparts[h.k]![0]!, model.units[h.unit]!.sight.frame, model.base, model.mm));
    from.push({ hole: i });
  });
  return { cuts, from };
}
/** 같은 길이끼리(0.05 mm 안에서 이어진 것): 긴 것부터 */
export function groupLengths(l: readonly number[]): { long: number; n: number }[] {
  const out: { long: number; n: number }[] = [];
  for (const v of [...l].sort((a, b) => b - a)) { const last = out.at(-1); if (last && last.long - v < 0.05) last.n++; else out.push({ long: v, n: 1 }); }
  return out;
}
/** 사 올 것 */
export interface Buys {
  /** 프로파일마다: 자를 길이들, 파는 길이에 앉힌 것(파는 길이나 톱날의 폭을 넣지 않았으면 null), 끝마개의 수 */
  profiles: { profile: Profile; pieces: { long: number; n: number }[]; caps: number; lot: BarLot | null }[];
  /** 띠마다: 자를 길이들과 그 합, 한 감에 앉힌 것 */
  tapes: { tape: Tape; pieces: { long: number; n: number }[]; long: number; lot: BarLot | null }[];
  drivers: { driver: Driver; n: number }[];
}
/** 길이들을 파는 길이에 앉힌다. 셈은 각재와 같다(convert/lengths.ts) */
const laidIn = (pieces: readonly { long: number; n: number }[], bar: N, kerf: N): BarLot | null => (bar === null || kerf === null || !pieces.length ? null : (barLots(pieces.map((x) => ({ bar: true as const, size: [x.long, 1, 1] as [number, number, number], mats: [], count: x.n })), bar, kerf)[0] ?? null));
/** 띠를 넣지 못한 토막은 세지 않는다 */
export function buysOf({ strips, lamps, places }: LightGot, { kerf }: Pick<LightBook, 'kerf'>): Buys {
  const by = <K extends object>(of: (s: Strip) => K | null): Map<K, Strip[]> => { const out = new Map<K, Strip[]>(); for (const s of strips) { const k = s.tape > 0 ? of(s) : null; if (k) out.set(k, [...(out.get(k) ?? []), s]); } return out; };
  const drivers = new Map<Driver, number>();
  for (const { driver } of places) if (driver) drivers.set(driver, (drivers.get(driver) ?? 0) + 1);
  return {
    profiles: [...by((s) => lamps[s.lamp]!.profile)].map(([profile, l]) => { const pieces = groupLengths(l.map((s) => s.cut)); return { profile, pieces, caps: profile.cap ? 2 * l.length : 0, lot: laidIn(pieces, profile.bar, kerf) }; }),
    tapes: [...by((s) => lamps[s.lamp]!.tape)].map(([tape, l]) => { const pieces = groupLengths(l.map((s) => s.tape)); return { tape, pieces, long: l.reduce((m, s) => m + s.tape, 0), lot: laidIn(pieces, tape.roll, 0) }; }),
    drivers: [...drivers].map(([driver, n]) => ({ driver, n })),
  };
}
