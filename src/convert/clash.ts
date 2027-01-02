/**
 * 604차: 만들기 전 점검의 형상 셈(순수 셈, DOM 없음) — 서로 파고든 부품, 떠 있는 부품, 문을 열고 서랍을 뺄 때 걸리는 것. checkview.ts가 누를 때 받아 쓴다. 구멍과 두께, 원판은 목록에서 읽는다(app/checks.ts).
 *
 * - 파고든 두께: 두 부품을 저마다의 세 축에서 네모 칸마다 줄을 그어(unmake.ts와 같다) 살이 함께 든 구간의 가장 긴 것을 재고, 축들 가운데 가장 작은 것을 적는다. 홈에 든 판처럼 맞물리기만 한 것은 함께 든 살이 없다
 * - 문: 가구의 앞을 막은 얇은 판이나 그 무리(울거미, 겹판). 옆이나 위아래로 몸통에 붙은 것은 문이 아니다. 뒤에 서랍의 통이 붙었으면 그 서랍의 앞판이다. 경첩(문과 몸통에 함께 닿은 철물)이 있으면 붙은 데가 어디든 문이다
 * - 서랍: 몸통에 붙지 않은, 위가 트인 통. 뒤판에만 딱 닿은 것과 절반 넘게 빼 둔 것도 안다(626차). 옆판이나 바닥에 딱 닿아 있으면 SketchUp의 묶음이 통일 때만 안다
 * - 632차: 폭 220 ~ 350, 깊이 130 ~ 240쯤의 좁거나 얕은 통도 서랍이다. 네 쪽에 널이 선 것의 안만 본다(slim)
 * - 문의 축: 경첩이 모인 변. 심(둥근 막대)이 있으면 그 가운데에서 돌고, 없으면 컵 경첩처럼 경첩 쪽 모서리가 옆으로도 뒤로도 나가지 않게 돈다. 경첩이 없으면 축을 달 판이 곁에 있는 변마다 본다
 * - 문이 걸리는 각: 축에 수직으로 자른 단면에서, 문의 단면을 조금씩 돌리며 SWING보다 깊이 겹치는 첫 각을 찾고, 거기서 거꾸로 닿기 시작한 각까지 돌아온다
 * - 서랍이 걸리는 거리: 앞으로 가는 줄마다 처음 만나는 것까지의 거리. 문은 열어 놓은 자리에서 보고, 제 레일은 보지 않는다. 경첩은 문과 함께 도는 컵 쪽을 빼고 본다
 * - 607차: 옆으로 미는 문과 접는 문은 glide.ts가 알아보고 slides.ts가 움직인다. 여기서는 문짝으로 나누고(leaves의 still, joints), 문의 단면이 지나는 자리를 보는 셈(sweepOf)을 함께 쓴다
 * - 627차: 문짝이나 서랍 앞판에만 닿은 것(상자로 그린 긴 손잡이, 덧댄 몰딩, 거울)은 철물이 아니어도 그 문과 함께 돈다. 몸통이나 다른 문짝에도 닿은 것은 딸리지 않는다
 * - 넓이나 부피가 없는 것(두께 없는 벽, 방을 통째로 그린 상자)은 그 면에 닿는지만 본다
 * - 일의 양: 상자가 겹치는 짝마다 축 × 칸 × 그 자리의 삼각형. 문은 그 문이 쓰는 자리에 든 것마다 단면(24까지) × 각(1° 이하) × 두 단면의 변의 곱
 */
import { beside, facing, glidersOf, hull, type Near, joined, seamOf, wide, X, Y, Z } from './glide';
import type { V3 } from './remesh';
import { cellsOf, EPS, type Frame, framesOf, runsAt, type Seen, seenIn, TOUCH } from './unmake';

type Box = readonly [lo: V3, hi: V3];
export type P2 = readonly [number, number];

/** 모형에 놓인 것 하나: 부품이나 철물(조각들을 합친 것) */
export interface Solid {
  /** 삼각형(mm, 아홉 수씩) */
  tris: Float64Array;
  /** 목록의 판이나 각재(닫힌 입체) */
  board: boolean;
  /** 철물 */
  hard: boolean;
  /** 철물의 조각들 */
  bits?: readonly Float64Array[];
}

// ───────────────────────── 두 부품의 사이 ─────────────────────────

/** 상자(lo ~ hi)에 든 그 부품의 살을 두른 상자. 살이 없으면 null */
function fleshIn({ q }: Seen, lo: V3, hi: V3): [V3, V3] | null {
  const [low, high]: [V3, V3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  const see = (p: readonly number[]): void => { for (let c = 0; c < 3; c++) { if (p[c]! < low[c]!) low[c] = p[c]!; if (p[c]! > high[c]!) high[c] = p[c]!; } };
  const near: number[] = [];
  for (let k = 0; k < q.length; k += 9) {
    if ([0, 1, 2].some((c) => Math.max(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!) < lo[c]! || Math.min(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!) > hi[c]!)) continue;
    near.push(k);
    // 면을 상자의 여섯 면으로 자른다
    let l: number[][] = [0, 3, 6].map((v) => [q[k + v]!, q[k + v + 1]!, q[k + v + 2]!]);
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
    l.forEach(see);
  }
  // 살이 상자의 모퉁이를 품었으면 거기까지다
  const all = Array.from({ length: q.length / 9 }, (_, k) => 9 * k);
  for (let m = 0; m < 8; m++) {
    const p = [0, 1, 2].map((c) => { const by = Math.min(0.01, (hi[c]! - lo[c]!) / 4); return m & (1 << c) ? hi[c]! - by : lo[c]! + by; });
    const r = runsAt(q, all, X, Y, Z, p[Y]!, p[Z]!);
    for (let k = 0; k + 1 < r.length; k += 2) if (r[k]! <= p[X]! && r[k + 1]! >= p[X]!) see([0, 1, 2].map((c) => (m & (1 << c) ? hi[c]! : lo[c]!)));
  }
  return low[0] > high[0] ? null : [low, high];
}
/**
 * 622차: 두 부품의 살이 함께 들 수 있는 상자. 기운 것은 두른 상자가 커서, 칸(가장 촘촘해도 그 폭의 1/12쯤)이 귀에서 비스듬히 스친 좁은 자리를 건너뛰었다: 47°로 놓인 판이 밑판의 귀를 15 mm 파고든 것을 보지 못했다.
 * 네모로만 된 것은 변의 자리에서 칸을 나누므로 그대로 둔다
 */
function sharedBox(i: Seen, j: Seen): [V3, V3] | null {
  let box: [V3, V3] | null = [[0, 1, 2].map((c) => Math.max(i.lo[c]!, j.lo[c]!)) as V3, [0, 1, 2].map((c) => Math.min(i.hi[c]!, j.hi[c]!)) as V3];
  for (const s of [i, j, i, j]) if (!s.square && box && [0, 1, 2].every((c) => box![0][c]! < box![1][c]!)) box = fleshIn(s, ...box);
  return box;
}
/** 겹쳐 보이는 칸마다 두 부품의 살이 차지한 구간을 준다. box: 이 안에서만 본다 */
export function eachRun(i: Seen, j: Seen, a: number, see: (r: readonly number[], s: readonly number[], x: number, y: number) => void, box?: readonly [V3, V3]): void {
  const [b, c] = [(a + 1) % 3, (a + 2) % 3];
  const [b0, b1, c0, c1] = box ? [box[0][b]!, box[1][b]!, box[0][c]!, box[1][c]!] : [Math.max(i.lo[b]!, j.lo[b]!), Math.min(i.hi[b]!, j.hi[b]!), Math.max(i.lo[c]!, j.lo[c]!), Math.min(i.hi[c]!, j.hi[c]!)];
  if (b1 - b0 <= EPS || c1 - c0 <= EPS) return;
  const fine = !i.square || !j.square;
  const near = ({ q }: Seen): number[] => {
    const l: number[] = [];
    for (let k = 0; k < q.length; k += 9)
      if (Math.min(q[k + b]!, q[k + 3 + b]!, q[k + 6 + b]!) < b1 && Math.max(q[k + b]!, q[k + 3 + b]!, q[k + 6 + b]!) > b0 && Math.min(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!) < c1 && Math.max(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!) > c0) l.push(k);
    return l;
  };
  const at = ({ q }: Seen, l: readonly number[], x: number): number[] => l.filter((k) => Math.min(q[k + b]!, q[k + 3 + b]!, q[k + 6 + b]!) <= x && Math.max(q[k + b]!, q[k + 3 + b]!, q[k + 6 + b]!) >= x);
  const [ti, tj] = [near(i), near(j)];
  const ys = cellsOf(c0, c1, [i.cuts[c]!, j.cuts[c]!], fine, 0.4219);
  for (const [x] of cellsOf(b0, b1, [i.cuts[b]!, j.cuts[b]!], fine)) {
    const [ci, cj] = [at(i, ti, x), at(j, tj, x)];
    if (!ci.length || !cj.length) continue;
    for (const [y] of ys) {
      const r = runsAt(i.q, ci, a, b, c, x, y);
      const s = r.length ? runsAt(j.q, cj, a, b, c, x, y) : r;
      if (s.length) see(r, s, x, y);
    }
  }
}
/**
 * 한 틀에서 두 부품의 살이 함께 든 두께(세 축 가운데 가장 작은 것)와 그 가운데. 겹치지 않으면 null
 * 638차: 가늘고 긴 것이 비스듬히 지나가면 한 축의 칸은 그 가운데마다 비껴가, 상자를 뚫고 지나간 18 mm 각재를 겹치지 않는다고 했다. 다른 축이나 다른 틀(from)에서 함께 든 자리를 찾았으면 그 자리에서 다시 본다
 */
function overIn(f: Frame, i: Seen, j: Seen, from: V3 | null = null): { deep: number; at: V3 } | null {
  const slant = !(i.square && j.square);
  const box = slant ? sharedBox(i, j) : undefined;
  if (box === null) return null;
  const every = slant ? ([i, j].map(({ q }) => Array.from({ length: q.length / 9 }, (_, k) => 9 * k)) as [number[], number[]]) : null;
  /** 축마다 가장 두꺼운 데와 그 자리(이 틀의 좌표) */
  const found: { deep: number; spot: V3 }[] = [];
  const look = (a: number, seeds: readonly V3[]): { deep: number; spot: V3 } => {
    const [b, c] = [(a + 1) % 3, (a + 2) % 3] as [number, number];
    let deep = 0;
    const spot: V3 = [0, 0, 0];
    const see = (r: readonly number[], s: readonly number[], x: number, y: number): void => {
      for (let m = 0; m + 1 < r.length; m += 2) for (let n = 0; n + 1 < s.length; n += 2) {
        const [lo, hi] = [Math.max(r[m]!, s[n]!), Math.min(r[m + 1]!, s[n + 1]!)];
        if (hi - lo > deep) { deep = hi - lo; spot[a] = (lo + hi) / 2; spot[b] = x; spot[c] = y; }
      }
    };
    const line = (x: number, y: number): void => see(runsAt(i.q, every![0], a, b, c, x, y), runsAt(j.q, every![1], a, b, c, x, y), x, y);
    if (seeds.length) for (const p of seeds) line(p[b]!, p[c]!);
    else eachRun(i, j, a, see, box);
    if (deep && slant) {
      // 둥글거나 기운 것은 칸의 가운데가 가장 깊은 데가 아니다: 가장 깊은 줄의 둘레를 반씩 좁혀 본다
      let step = [b, c].reduce((m, k) => Math.max(m, Math.min(i.hi[k]!, j.hi[k]!) - Math.max(i.lo[k]!, j.lo[k]!)), 0) / 12;
      for (; step > 0.05; step /= 2) for (const [u, v] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) line(spot[b]! + u, spot[c]! + v);
    }
    return { deep, spot };
  };
  for (const a of [X, Y, Z]) {
    found.push(look(a, []));
    // 네모로만 된 것은 변의 자리에서 칸을 나누어 비껴가지 않는다
    if (!slant && found[a]!.deep <= EPS) return null;
  }
  const seeds = [...found.flatMap((x) => (x.deep > EPS ? [x.spot] : [])), ...(from ? [f.map((v) => v[0] * from[0] + v[1] * from[1] + v[2] * from[2]) as V3] : [])];
  let best = null as { deep: number; spot: V3 } | null;
  for (const a of [X, Y, Z]) {
    if (found[a]!.deep <= EPS) {
      if (!seeds.length) return null;
      found[a] = look(a, seeds);
      if (found[a]!.deep <= EPS) return null;
    }
    if (!best || found[a]!.deep < best.deep) best = found[a]!;
  }
  const at: V3 = [0, 0, 0];
  best!.spot.forEach((v, k) => f[k]!.forEach((w, c) => (at[c]! += v * w)));
  return { deep: best!.deep, at };
}
/** 두 부품이 파고든 두께와 자리(모형의 좌표) */
export function overlap(p: Float64Array, q: Float64Array): { deep: number; at: V3 } | null {
  let best = null as { deep: number; at: V3 } | null;
  const missed: [Frame, Seen, Seen][] = [];
  for (const f of framesOf([{ tris: p, path: [] }, { tris: q, path: [] }], [0, 1])) {
    const [i, j] = [seenIn(f, p), seenIn(f, q)];
    const got = overIn(f, i, j);
    if (!got) { if (i.square && j.square) return null; missed.push([f, i, j]); } else if (!best || got.deep < best.deep) best = got;
  }
  if (best) for (const [f, i, j] of missed) {
    const got = overIn(f, i, j, best.at);
    if (!got) return null;
    if (got.deep < best.deep) best = got;
  }
  return best;
}
/** 마주 보는 데가 있으면 그 사이의 가장 가까운 거리(파고들었으면 0). 없으면 Infinity */
export function between(p: Float64Array, q: Float64Array): number {
  let gap = Infinity;
  for (const f of framesOf([{ tris: p, path: [] }, { tris: q, path: [] }], [0, 1])) {
    const [i, j] = [seenIn(f, p), seenIn(f, q)];
    for (const a of [X, Y, Z]) gap = Math.min(gap, gapAlong(i, j, a));
  }
  return gap;
}
function gapAlong(i: Seen, j: Seen, a: number): number {
  let gap = Infinity;
  eachRun(i, j, a, (r, s) => {
    for (let m = 0; m < r.length; m += 2) for (let n = 0; n < s.length; n += 2) gap = Math.min(gap, Math.max(0, r[m]! - s[Math.min(n + 1, s.length - 1)]!, s[n]! - r[Math.min(m + 1, r.length - 1)]!));
  });
  return gap;
}

/** 한쪽의 살이 다른 쪽의 앞뒤를 함께 막았나(홈에 헐겁게 든 판). only: 첫째가 둘째를 물었을 때만 */
function clasped(i: Seen, j: Seen, a: number, only = false): boolean {
  let on = false;
  const holds = (r: readonly number[], s: readonly number[]): boolean => { for (let k = 0; k + 1 < r.length; k += 2) if (s.some((v) => v < r[k]! + EPS && v > r[k]! - 3) && s.some((v) => v > r[k + 1]! - EPS && v < r[k + 1]! + 3)) return true; return false; };
  eachRun(i, j, a, (r, s) => { on ||= (!only && holds(r, s)) || holds(s, r); });
  return on;
}

export const boxOfTris = (t: Float64Array): Box => {
  const [lo, hi]: [V3, V3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let k = 0; k < t.length; k++) {
    const c = k % 3;
    if (t[k]! < lo[c]!) lo[c] = t[k]!;
    if (t[k]! > hi[c]!) hi[c] = t[k]!;
  }
  return [lo, hi];
};
/** 상자가 slack 안에서 겹치는 짝마다 */
function* pairs(boxes: readonly Box[], slack: number): Generator<[number, number]> {
  let live: number[] = [];
  for (const i of [...boxes.keys()].sort((a, b) => boxes[a]![0][0] - boxes[b]![0][0])) {
    const [lo, hi] = boxes[i]!;
    live = live.filter((j) => boxes[j]![1][0] + slack > lo[0]);
    for (const j of live) if ([1, 2].every((c) => boxes[j]![0][c]! < hi[c]! + slack && boxes[j]![1][c]! + slack > lo[c]!)) yield i < j ? [i, j] : [j, i];
    live.push(i);
  }
}

export interface Bite {
  a: number;
  b: number;
  deep: number;
  at: V3;
}
/** 어디에도 닿지 않은 무리와 가장 가까운 것(none이면 마주 보는 것이 없다) */
export interface Afloat {
  own: number[];
  to: number;
  gap: number;
}
/** 방으로 볼 가장 좁은 쪽(mm) */
const ROOM = 300;
/** 방을 통째로 그린 상자처럼 다른 것 셋이 넘게 통째로 든, 부품이 아닌 것 */
export function roomsOf(l: readonly Solid[], boxes: readonly Box[]): boolean[] {
  return l.map((s, i) => {
    if (s.board || boxes.reduce((n, [lo, hi], j) => n + (j !== i && [0, 1, 2].every((c) => boxes[i]![0][c]! <= lo[c]! && boxes[i]![1][c]! >= hi[c]!) ? 1 : 0), 0) < 3) return false;
    // 비스듬히 선 벽 하나의 상자도 다른 것을 두른다: 제 축으로 잰 세 쪽이 모두 넓어야 방이다
    const own = seenIn(framesOf([{ tris: s.tris, path: [] }], [0])[0]!, s.tris);
    return [X, Y, Z].every((a) => wide(own, a) >= ROOM);
  });
}
/** 온 모형에서 서로 파고든 부품과, loose보다 멀리 떨어진 것끼리의 무리들. 철물은 파고든 것으로 세지 않지만 닿은 것으로는 센다. moving: 문과 서랍은 다른 것을 받치지 않는다 */
export function* meetAll(l: readonly Solid[], loose: number, moving: ReadonlySet<number> = new Set()): Generator<void, { bites: Bite[]; groups: number[][]; pairs: number }> {
  const boxes = l.map((s) => boxOfTris(s.tris));
  const rooms = roomsOf(l, boxes);
  yield;
  const up = [...l.keys()];
  const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  const bites: Bite[] = [];
  let seen = 0;
  for (const [a, b] of pairs(boxes, loose)) {
    const [p, q] = [l[a]!, l[b]!];
    if (rooms[a] || rooms[b]) continue;
    if (++seen % 4 === 0) yield;
    const solid = !p.hard && !q.hard && (p.board || q.board);
    const got = solid ? overlap(p.tris, q.tris) : null;
    if (got) bites.push({ a, b, ...got });
    if (!moving.has(a) && !moving.has(b) && top(a) !== top(b) && (got || between(p.tris, q.tris) <= loose)) up[top(a)] = top(b);
  }
  const by = new Map<number, number[]>();
  l.forEach((_, i) => { if (!rooms[i]) by.set(top(i), [...(by.get(top(i)) ?? []), i]); });
  return { bites, groups: [...by.values()], pairs: seen };
}
/** 그 무리에서 가장 가까운 다른 것까지의 거리. moving: 문과 서랍은 받치는 것이 아니라 재지 않는다(620차 검토 — 레일에 닿은 서랍까지 0이라고 했다) */
export function nearest(l: readonly Solid[], own: readonly number[], moving: ReadonlySet<number> = new Set()): Omit<Afloat, 'own'> {
  const mine = new Set(own);
  let best = { to: -1, gap: Infinity };
  const boxes = l.map((s) => boxOfTris(s.tris));
  const rooms = roomsOf(l, boxes);
  for (const i of own) for (const [j, q] of l.entries()) {
    if (mine.has(j) || q.hard || rooms[j] || moving.has(j)) continue;
    const apart = Math.hypot(...[0, 1, 2].map((c) => Math.max(0, boxes[i]![0][c]! - boxes[j]![1][c]!, boxes[j]![0][c]! - boxes[i]![1][c]!)));
    if (apart >= best.gap) continue;
    const gap = between(l[i]!.tris, q.tris);
    if (gap < best.gap) best = { to: j, gap };
  }
  return best;
}

// ───────────────────────── 문과 서랍 ─────────────────────────

export type Hinge = 'left' | 'right' | 'up' | 'down';
/** 문 하나(함께 도는 것) */
export interface Leaf {
  /** 든 부품. 첫째가 가장 넓은 판 */
  own: number[];
  /** 함께 도는 것(손잡이 같은 철물과, 627차부터 문에만 닿은 부품)과, 몸통에 단 경첩 */
  along: number[];
  irons: number[];
  /** 경첩이나 컵 자리에서 읽은 축의 쪽 */
  read: Hinge | null;
  /** 읽지 못했으면 볼 쪽들 */
  maybe: Hinge[];
  /** 돌지 않는 것으로 본 까닭: 겹쳐 미는 문, 낮고 긴 판(걸레받이)이나 홈에 갇힌 앞판(608차) */
  still: 'slide' | 'low' | null;
  lo: V3;
  hi: V3;
}
export interface Drawer {
  own: number[];
  along: number[];
  /** 레일처럼 서랍과 몸통 사이에 있는 철물 */
  rails: number[];
  lo: V3;
  hi: V3;
}
/** 607차: 경첩으로 이은 두 문짝. a가 왼쪽이나 아래, axis: 나란한 축, irons: 이은 경첩(컵 자리만 있으면 없다) */
export interface Joint {
  a: Leaf;
  b: Leaf;
  axis: 0 | 2;
  irons: number[];
}
/** 가구 하나를 앞에서 본 틀(오른쪽 · 뒤 · 위)과 거기 든 문과 서랍 */
export interface Fronts {
  frame: Frame;
  leaves: Leaf[];
  drawers: Drawer[];
  joints: Joint[];
}
/** 문으로 볼 가장 두꺼운 것, 문짝 하나로 볼 가장 좁은 판(이보다 좁은 것은 울거미의 살일 수 있다), 경첩이 없을 때 문으로 볼 가장 좁은 것, 붙은 것으로 볼 틈(mm) */
const [THICK, WIDE, NARROW, CLOSE] = [60, 120, 90, 0.4];
/** 레일로 볼 가장 짧은 철물(mm) */
const RUNNER = 150;
/** 627차: 문에 붙은 것으로 볼 끝(mm): 앞면에서 튀어나온 것, 뒷면에서 들어간 것, 문의 변 밖으로 나간 것, 뒷면의 것이 옆의 몸통과 떨어져야 하는 것 */
const [JUT, SINK, PAST, SHY] = [120, 60, 30, 10];
/** 626차: 빼 둔 서랍의 뒤 끝이 이만큼은 몸통 안에 남았다(mm). 전에는 통의 가운데가 몸통 안에 있어야 해서, 절반 넘게 빼 둔 채 그린 서랍을 보지 못했다 */
const LEFT = 20;
/** 경첩의 심으로 볼 반지름 */
const PIN = [2, 12] as const;
/** 겉넓이와 부피 */
function bulk(t: Float64Array): [area: number, volume: number] {
  let [area, volume] = [0, 0];
  for (let k = 0; k < t.length; k += 9) {
    const [ax, ay, az, bx, by, bz] = [t[k + 3]! - t[k]!, t[k + 4]! - t[k + 1]!, t[k + 5]! - t[k + 2]!, t[k + 6]! - t[k]!, t[k + 7]! - t[k + 1]!, t[k + 8]! - t[k + 2]!];
    const n = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    area += Math.hypot(n[0]!, n[1]!, n[2]!) / 2;
    volume += (n[0]! * (t[k]! - t[0]!) + n[1]! * (t[k + 1]! - t[1]!) + n[2]! * (t[k + 2]! - t[2]!)) / 6;
  }
  return [area, Math.abs(volume)];
}
/** 위가 트인 통인가: 위에서 내려다본 줄의 여섯에 넷 넘게가 아래쪽까지 내려간다. 632차: 좁거나 얕은 통은 네 쪽의 널 안에서만 본다(slim) */
function tray(l: readonly Seen[], /** 좁거나 얕은 통이면 더 볼 것 */ and: () => boolean = () => true): boolean {
  const { lo, hi } = hull(l);
  const [w, d, h] = [0, 1, 2].map((c) => hi[c]! - lo[c]!) as V3;
  // 637차: 꼭 그 크기인 통은 돌려 놓으면 끝자리가 모자란다(깊이 100이 99.9999999). 전에는 돌린 장에서만 서랍이 말없이 빠졌다
  if (w < 60 - 0.01 || d < 100 - 0.01 || h < 30 - 0.01) return false;
  const [open, floor] = lookDown(l, lo[0], lo[1], w, d, lo[2] + 0.5 * h);
  return (open >= 0.6 * LINES ** 2 && floor >= 0.5 * LINES ** 2) || (slim(l, lo, hi) && and());
}
/** 위에서 내려다보는 줄의 수(한 쪽) */
const LINES = 7;
/** 그 자리에 줄들을 내려, 처음 닿는 살이 level보다 낮은 것(트임)과 살이 있는 것(바닥)의 수 */
function lookDown(l: readonly Seen[], x0: number, y0: number, w: number, d: number, level: number): [open: number, floor: number] {
  let [open, floor] = [0, 0];
  for (let i = 0; i < LINES; i++) for (let j = 0; j < LINES; j++) {
    const most = topAt(l, x0 + (w * (i + 0.47)) / LINES, y0 + (d * (j + 0.53)) / LINES);
    if (most > -Infinity) floor++;
    if (most < level) open++;
  }
  return [open, floor];
}
/** 그 자리의 살의 위 끝. 살이 없으면 -Infinity */
function topAt(l: readonly Seen[], x: number, y: number): number {
  let most = -Infinity;
  for (const { q, lo: a, hi: b } of l) {
    if (a[0] > x || b[0] < x || a[1] > y || b[1] < y) continue;
    const at: number[] = [];
    for (let k = 0; k < q.length; k += 9) if (Math.min(q[k]!, q[k + 3]!, q[k + 6]!) <= x && Math.max(q[k]!, q[k + 3]!, q[k + 6]!) >= x) at.push(k);
    for (const v of runsAt(q, at, Z, X, Y, x, y)) most = Math.max(most, v);
  }
  return most;
}
/** 통의 널로 볼 가장 두꺼운 것(앞은 통의 앞 널에 덧댄 앞판까지), 앞판이 통의 옆으로 나온 것 · 뒤 널이 옆 널의 끝에서 들어간 것, 통의 속의 가장 좁은 쪽(mm) */
const [SLAT, FACED, SPILL, ROOMY] = [40, 90, 60, 40] as const;
/**
 * 632차: 좁거나 얕은 통. 위에서 보면 절반 가까이가 널이라 트인 자리의 몫만 보면 통이 아니었다(폭 220 ~ 350 · 깊이 130 ~ 240쯤): 점검과 「서랍과 레일」에서 그 서랍이 말없이 빠졌다.
 * 옆으로 줄을 그어 네 쪽에 선 얇은 널을 찾고, 그 안만 내려다본다. 앞이 트였거나(칸막이로 나눈 칸), 앞의 가로대가 낮거나(가전의 틀), 바닥이 없거나(받침 틀), 위가 덮인 것은 통이 아니다
 * 일의 양: 줄 백쯤 × 그 줄에 걸린 부품의 삼각형
 */
function slim(l: readonly Seen[], lo: V3, hi: V3): boolean {
  /** 축 a를 따라 그은 줄에서, 두 끝에 선 널의 안쪽 자리. 널이 없으면 null */
  const between = (a: 0 | 1, at: number, z: number): [number, number] | null => {
    const o = a === X ? Y : X;
    const runs = l.flatMap(({ q, lo: p, hi: r }) => {
      if (p[o] > at || r[o] < at || p[Z] > z || r[Z] < z) return [];
      const near: number[] = [];
      for (let k = 0; k < q.length; k += 9) if (Math.min(q[k + o]!, q[k + 3 + o]!, q[k + 6 + o]!) <= at && Math.max(q[k + o]!, q[k + 3 + o]!, q[k + 6 + o]!) >= at) near.push(k);
      const got = runsAt(q, near, a, o, Z, at, z);
      return Array.from({ length: got.length >> 1 }, (_, k) => [got[2 * k]!, got[2 * k + 1]!] as [number, number]);
    }).sort((p, q) => p[0] - q[0]);
    const joined: [number, number][] = [];
    for (const r of runs) { const last = joined.at(-1); if (last && r[0] < last[1] + 3) last[1] = Math.max(last[1], r[1]); else joined.push([...r]); }
    const [first, last] = [joined[0], joined.at(-1)];
    if (!first || !last || first === last || first[0] > lo[a] + SPILL || last[1] < hi[a] - SPILL || first[1] - first[0] > (a === Y ? FACED : SLAT) || last[1] - last[0] > SLAT) return null;
    return [first[1], last[0]];
  };
  /** 그 줄들 가운데 least 넘게에 널이 있으면 가장 안쪽의 두 자리 */
  const across = (a: 0 | 1, from: number, to: number, z: number, least: number): [number, number] | null => {
    const got = Array.from({ length: LINES }, (_, k) => between(a, from + ((to - from) * (k + 0.51)) / LINES, z)).filter((v) => v !== null);
    if (got.length < least) return null;
    const own = got.reduce(([p, q], [r, s]) => [Math.max(p, r), Math.min(q, s)]);
    return own[1] - own[0] >= ROOMY ? own : null;
  };
  return [0.5, 0.35, 0.65].some((part) => {
    const z = lo[Z] + part * (hi[Z] - lo[Z]);
    // 앞판이 통보다 넓어 가의 줄은 앞판만 지나고, 앞뒤로 선 속 칸막이에 든 줄은 온통 살이다
    const deep = across(Y, lo[X], hi[X], z, 3);
    const wide_ = deep && across(X, deep[0], deep[1], z, LINES - 1);
    if (!deep || !wide_) return false;
    const my = (deep[0] + deep[1]) / 2;
    // 양옆 널의 절반 높이에서 앞뒤에도 널이 온 폭에 서 있나
    const sides = Math.min(topAt(l, wide_[0] - 1, my), topAt(l, wide_[1] + 1, my));
    const floors = [0.13, 0.37, 0.61, 0.87].map((k) => topAt(l, wide_[0] + k * (wide_[1] - wide_[0]), my + 0.21 * (deep[1] - my))).filter((v) => v < sides - 20);
    if (!floors.length) return false;
    const half = (floors.reduce((m, v) => Math.min(m, v)) + sides) / 2;
    if (!Number.isFinite(half) || !across(Y, wide_[0], wide_[1], half, LINES - 1)) return false;
    const [open, floor] = lookDown(l, wide_[0], deep[0], wide_[1] - wide_[0], deep[1] - deep[0], half);
    return open >= 0.6 * LINES ** 2 && floor >= 0.9 * LINES ** 2;
  });
}
/** 둥근 막대면 축 c에 수직인 단면의 가운데와 반지름 */
export function rodOf(t: Float64Array, f: Frame, c: number): { p: P2; r: number } | null {
  const s = seenIn(f, t);
  const [a, b] = c === Z ? [X, Y] : [Z, Y];
  const [w, h] = [wide(s, a), wide(s, b)];
  if (Math.abs(w - h) > 0.08 * w || wide(s, c) < 1.2 * w) return null;
  const p: P2 = [(s.lo[a]! + s.hi[a]!) / 2, (s.lo[b]! + s.hi[b]!) / 2];
  const around = new Set<number>();
  for (let k = 0; k < s.q.length; k += 3) {
    const [u, v] = [s.q[k + a]! - p[0], s.q[k + b]! - p[1]];
    const d = Math.hypot(u, v);
    // 뚜껑의 가운데 점은 세지 않는다
    if (d < 0.1 * w) continue;
    if (Math.abs(d - w / 2) > 0.06 * w) return null;
    around.add(Math.round((Math.atan2(v, u) * 18) / Math.PI));
  }
  return around.size > 6 && w / 2 >= PIN[0] && w / 2 <= PIN[1] ? { p, r: w / 2 } : null;
}

export interface FrontAsk {
  /** 그 가구의 부품과 철물(solids의 번호) */
  own: readonly number[];
  hard: readonly number[];
  /** 부품마다 든 묶음(바깥부터) */
  paths: ReadonlyMap<number, readonly number[]>;
  right: V3;
  front: V3;
}
/** 한 틀에서 본 것들을 한 번씩만 셈해 둔다 */
export class Sight {
  private readonly made = new Map<number, Seen>();
  constructor(
    readonly frame: Frame,
    readonly solids: readonly Solid[],
    /** 문과 서랍이 닿을 수 있는 데 있는 것들 */
    readonly near: readonly number[],
  ) {}
  of(i: number): Seen {
    let s = this.made.get(i);
    if (!s) this.made.set(i, (s = seenIn(this.frame, this.solids[i]!.tris)));
    return s;
  }
}
/** boxes와 own을 주면, 그 가구의 상자에서 가구의 가장 긴 쪽 안에 있는 것만 견준다: 문과 서랍은 그보다 멀리 가지 않는다. 가구마다 온 모형을 제 틀로 옮기면 일이 가구 수의 제곱이다 */
export function sightFor(solids: readonly Solid[], { right, front }: Pick<FrontAsk, 'right' | 'front'>, boxes?: readonly Box[], own: readonly number[] = []): Sight {
  let near = [...solids.keys()];
  if (boxes) {
    const [lo, hi] = [0, 1].map((e) => [0, 1, 2].map((c) => own.reduce((m, i) => (e ? Math.max(m, boxes[i]![1][c]!) : Math.min(m, boxes[i]![0][c]!)), e ? -Infinity : Infinity))) as [number[], number[]];
    const far = Math.hypot(...lo.map((v, c) => hi[c]! - v));
    near = near.filter((i) => [0, 1, 2].every((c) => boxes[i]![0][c]! < hi[c]! + far && boxes[i]![1][c]! > lo[c]! - far));
  }
  return new Sight([right, front.map((v) => -v) as V3, [0, 0, 1]], solids, near);
}

/** 문의 앞에서 이보다 떨어진 것은 그 가구의 속이 아니다(mm). 607차: 이보다 얕은 것은 장이 아니라 문틀이다 */
const [AISLE, FRAME] = [100, 250];
/** 그 가구의 문과 서랍 */
export function* frontsOf(sight: Sight, { own, hard, paths }: FrontAsk): Generator<void, Fronts> {
  const { frame, solids } = sight;
  const none: Fronts = { frame, leaves: [], drawers: [], joints: [] };
  if (own.length < 2) return none;
  for (const [k, i] of [...own, ...hard].entries()) { sight.of(i); if (k % 32 === 31) yield; }
  const S = (i: number): Seen => sight.of(i);
  const all = hull(own.map(S));
  const slab = (i: number): boolean => wide(S(i), Y) <= THICK && Math.min(wide(S(i), X), wide(S(i), Z)) >= 20 && 2 * wide(S(i), Y) < Math.max(wide(S(i), X), wide(S(i), Z));
  const big = (i: number): boolean => slab(i) && Math.min(wide(S(i), X), wide(S(i), Z)) >= WIDE;
  const mid = (s: Pick<Seen, 'lo' | 'hi'>): number => (s.lo[Y] + s.hi[Y]) / 2;
  const list = [...own, ...hard];
  /** 이웃: 축마다 딱 닿았나, 파고들었나, 가장 가까운 틈, 홈에 든 것인가 */
  const next = new Map<number, Near[]>(list.map((i) => [i, []]));
  let work = 0;
  for (const [a, b] of pairs(list.map((i): Box => [S(i).lo, S(i).hi]), TOUCH)) {
    const [i, j] = [list[a]!, list[b]!];
    if (solids[i]!.hard && solids[j]!.hard) continue;
    if (++work % 8 === 0) yield;
    const gaps = [X, Y, Z].map((c) => gapAlong(S(i), S(j), c));
    const gap = gaps.reduce((m, v) => Math.min(m, v), Infinity);
    if (gap > TOUCH) continue;
    const bite = gap === 0 && !!overIn(frame, S(i), S(j));
    const x = { on: gaps.map((v) => !bite && v <= CLOSE), bite, gap, held: !bite && [X, Y, Z].some((c) => gaps[c]! <= TOUCH && clasped(S(i), S(j), c)) };
    next.get(i)!.push({ j, ...x });
    next.get(j)!.push({ j: i, ...x });
  }
  /** 경첩일 수 있는 철물이 단 앞판: 함께 닿은 것 가운데 가장 앞의 얇은 판 */
  const hung = new Set<number>();
  for (const h of hard) {
    const l = next.get(h)!.map((x) => x.j);
    if (l.length < 2) continue;
    // 607차: 앞뒤 두 줄의 문짝에 닿은 긴 것은 경첩이 아니라 레일이다
    const tall = wide(S(h), X) >= 300 ? l.map(S).filter((s) => wide(s, Y) <= THICK && wide(s, Z) >= 200) : [];
    if (tall.some((a) => tall.some((b) => b.lo[Y] >= a.hi[Y] - 0.5))) continue;
    const first = l.reduce((m, i) => Math.min(m, mid(S(i))), Infinity);
    // 639차: 앞뒤로 긴 철물이 얇은 판의 밑변에만 닿았으면 통의 밑에 단 레일이다. 전에는 그 앞널을 경첩으로 단 문으로 보아, 통에서 앞널과 앞판이 떨어져 나갔다
    const under = new Set(wide(S(h), Y) >= RUNNER && wide(S(h), Y) >= Math.max(wide(S(h), X), wide(S(h), Z)) ? next.get(h)!.filter((x) => !x.bite && x.on[Z] && !x.on[Y]).map((x) => x.j) : []);
    const doors = l.filter((i) => slab(i) && !under.has(i) && mid(S(i)) < first + 5);
    // 앞 틀(울거미)에 단 문이면 넓은 쪽이 문이다
    if (doors.length < l.length || doors.some((i) => !big(i))) { const door = doors.find(big) ?? (doors.length < l.length ? doors[0] : undefined); if (door !== undefined) hung.add(door); }
  }

  // 경첩을 그리지 않고 컵 자리만 판 문
  for (const i of own) if (big(i) && !hung.has(i) && cupsIn(S(i)).length) hung.add(i);

  // ── 서랍일 묶음: 위가 트인 통 ──
  const sizes = new Map(own.map((i) => [i, bulk(solids[i]!.tris)] as const));
  const total = own.reduce((s, i) => s + sizes.get(i)![0], 0);
  const box = new Map<number, number>();
  const folders = new Map<number, number[]>();
  for (const i of own) for (const n of paths.get(i) ?? []) folders.set(n, [...(folders.get(n) ?? []), i]);
  for (const [n, l] of [...folders].sort((p, q) => q[1].length - p[1].length)) {
    if (l.length < 3 || l.some((i) => box.has(i) || hung.has(i)) || 2 * l.reduce((s, i) => s + sizes.get(i)![0], 0) > total) continue;
    // 덧댄 앞판은 통의 높이를 넘는다
    const inner = l.filter((i) => !(big(i) && l.every((j) => j === i || S(j).lo[Y] > S(i).lo[Y] - 0.1)));
    // 632차: 위에 선반이나 윗판이 얹힌 좁은 칸은 서랍이 아니라 칸막이다
    const bears = (): boolean => { const { lo, hi } = hull(inner.map(S)); const mine = new Set(l); return own.some((j) => !mine.has(j) && wide(S(j), Z) <= THICK && Math.abs(S(j).lo[Z] - hi[Z]) < 1.5 && [X, Y].reduce<number>((m, a) => m * Math.max(0, Math.min(S(j).hi[a]!, hi[a]!) - Math.max(S(j).lo[a]!, lo[a]!)), 1) > 0.3 * (hi[X] - lo[X]) * (hi[Y] - lo[Y])); };
    if (inner.length > 2 && tray(inner.map(S), () => !bears())) for (const i of l) box.set(i, n);
    yield;
  }

  // ── 서로 붙은 것끼리 ──
  const up = new Map(own.map((i) => [i, i]));
  const top = (i: number): number => { while (up.get(i) !== i) i = up.get(i)!; return i; };
  /** 앞판이 몸통의 앞면으로 조금 들어가 그려졌다: 붙은 것이 아니라 덧댄 것이다 */
  const sunk = (i: number, j: number): boolean => big(i) && S(i).lo[Y] < S(j).lo[Y] - 3 && S(i).hi[Y] - S(j).lo[Y] < 0.5 * wide(S(i), Y);
  /** 627차: 작은 것이 넓은 판의 앞면에 조금 박혀 그려졌다(손잡이 · 몰딩). 전에는 한 덩이가 되어, 얇지 않다고 문이 몸통의 것이 되었다 */
  const nailed = (i: number, j: number): boolean => !big(i) && big(j) && S(i).lo[Y] < S(j).lo[Y] - 3 && S(i).lo[Y] > S(j).lo[Y] - JUT && S(i).hi[Y] < mid(S(j)) && facing(S(i), S(j)) > 0.9 * wide(S(i), X) * wide(S(i), Z);
  /** j가 문짝 i를 두른 울거미의 살인가: 문의 두께 안에 든 좁은 것 */
  const stile = (i: number, j: number): boolean => slab(j) && !big(j) && S(j).lo[Y] < S(i).hi[Y] && S(j).hi[Y] > S(i).lo[Y] && Math.max(wide(S(j), X), wide(S(j), Z)) <= spread(i) + 2 * WIDE;
  /** 문짝의 긴 쪽. 623차: 경첩이 세로 살에만 닿은 넓고 낮은 문이면 그 살이 끼운 널이나 유리의 긴 쪽이다. 전에는 살의 길이로 견줘, 위로 여는 유리문의 긴 가로 살이 몸통의 것이 되고 문이 살 하나와 나머지로 갈렸다 */
  const spread = (i: number): number => {
    const long = (k: number): number => Math.max(wide(S(k), X), wide(S(k), Z));
    return big(i) ? long(i) : next.get(i)!.reduce((m, { j }) => (big(j) && S(j).lo[Y] > S(i).lo[Y] - 1 && S(j).hi[Y] < S(i).hi[Y] + 1 ? Math.max(m, long(j)) : m), long(i));
  };
  /** 나란한 두 앞판: 앞뒤로 어긋난 것이 두께의 4분의 1(18 mm면 4.5 mm)까지다. 615차까지는 3 mm보다 작을 때만이라, 앞면이 3 mm 어긋난 두 장의 앞판이 틈 없이 닿으면 한 문짝이 되었다 */
  const level = (i: number, j: number): boolean => { const most = Math.max(3, Math.min(wide(S(i), Y), wide(S(j), Y)) / 4); return Math.abs(S(i).lo[Y] - S(j).lo[Y]) < most && Math.abs(S(i).hi[Y] - S(j).hi[Y]) < most; };
  const flush = (i: number, j: number): boolean => big(i) && big(j) && level(i, j);
  /**
   * 620차 검토: 나란한 두 앞판이 좁은 것의 짧은 끝으로만 닿았나. 울거미의 살은 긴 변으로 널에 닿거나, 끝이 다른 살의 긴 변에 닿는다.
   * 전에는 좁으면(WIDE) 모두 살로 보아, 틈 없이 그린 옆 장의 낮은 서랍 앞판이 이쪽 앞판과 한 문짝이 되었다
   */
  const ended = (i: number, j: number, on: Near['on']): boolean => {
    const [along, across]: (0 | 2)[] = on[X] ? [X, Z] : [Z, X];
    const side = (k: number): boolean => !big(k) && wide(S(k), across!) >= 0.99 * wide(S(k), along!);
    return slab(i) && slab(j) && !(big(i) && big(j)) && level(i, j) && !side(i) && !side(j) && !(big(i) !== big(j) && (woven(big(i) ? j : i, X) || woven(big(i) ? j : i, Z)));
  };
  /**
   * 621차: 좁은 판의 두 끝이 넓은 널에 닿았는데, 그 이음의 바로 뒤에 선 판이 없으면 널로 짠 문의 가로 살이다. 옆 장의 낮은 앞판이면 두 이음의 뒤에 그 장의 옆판이 있다.
   * 620차에는 끝으로만 닿으면 모두 갈라, 넓은 널 둘을 가로 살로 이은 문이 널마다 한 짝이 되었다. 뒤에 몸통이 없으면 알 수 없으므로 가른 채로 둔다
   * 637차: 제 긴 쪽의 두 끝이면 한 끝이 좁은 살이어도 그렇다. 가로가 지나가고 아래 가로만 높은 문(WIDE를 넘음)이 셋으로 갈렸다
   */
  const wove = new Map<string, boolean>();
  const woven = (i: number, a: 0 | 2): boolean => {
    const key = `${i} ${a}`;
    let yes = wove.get(key);
    if (yes === undefined) {
      const [s, c] = [S(i), a === X ? Z : X] as const;
      const ends = ([['lo', 'hi'], ['hi', 'lo']] as const).map(([k, o]) => next.get(i)!.some(({ j, on, bite }) => !bite && on[a] && (big(j) || (slab(j) && wide(s, a) > wide(s, c))) && level(i, j) && Math.abs(S(j)[o][a] - s[k][a]) <= 1));
      const back = own.filter((j) => j !== i && S(j).hi[Y] > s.hi[Y] + 30 && S(j).lo[c] < s.hi[c] && S(j).hi[c] > s.lo[c]);
      const stands = (at: number): boolean => back.some((j) => wide(S(j), a) <= THICK && S(j).lo[Y] < s.hi[Y] + 30 && S(j).lo[a] <= at + 3 && S(j).hi[a] >= at - 3 && Math.min(S(j).hi[c], s.hi[c]) - Math.max(S(j).lo[c], s.lo[c]) > 0.5 * wide(s, c));
      wove.set(key, (yes = ends.every(Boolean) && back.length > 0 && !(stands(s.lo[a]) && stands(s.hi[a]))));
    }
    return yes;
  };
  /** 문의 뒤에 있고 옆판 사이에 거의 꼭 맞나: 붙인 거울이나 겹판이 아니라 떠 있는 가로대나 선반이다(627차). face: 문의 뒷면 */
  const snug = ({ lo, hi }: Pick<Seen, 'lo' | 'hi'>, face: number, not: (k: number) => boolean): boolean => hi[Y] > face + 1 && own.some((k) => { if (not(k)) return false; const s = S(k); return s.lo[Y] < hi[Y] && s.hi[Y] > face + 1 && [X, Z].every((a) => s.lo[a] < hi[a] + SHY && s.hi[a] > lo[a] - SHY); });
  const tied = (i: number, j: number, { on, bite, held }: Near): boolean => {
    const [p, q] = [box.get(i), box.get(j)];
    if (p !== undefined && p === q) return true;
    if (p !== undefined || q !== undefined || (bite && (sunk(i, j) || sunk(j, i) || nailed(i, j) || nailed(j, i)))) return false;
    const sides = +on[X]! + +on[Z]!;
    // 앞뒤로 겹쳐 댄 두 앞판(겹판 문)
    if (!bite && !sides && !held) { const [f, b] = mid(S(i)) < mid(S(j)) ? [i, j] : [j, i]; if (on[Y] && slab(b) && big(f) && facing(S(f), S(b)) < 0.5 * wide(S(f), X) * wide(S(f), Z) && snug(S(b), S(f).hi[Y], (k) => k === i || k === j)) return false; }
    if (!bite && !sides && !held) return on[Y]! && slab(i) && slab(j) && facing(S(i), S(j)) > 0.5 * Math.min(wide(S(i), X) * wide(S(i), Z), wide(S(j), X) * wide(S(j), Z)) && Math.max(S(i).hi[Y], S(j).hi[Y]) - Math.min(S(i).lo[Y], S(j).lo[Y]) <= THICK;
    // 나란히 딱 닿은(겹친) 두 짝
    if (sides < 2 && (flush(i, j) || (sides && ended(i, j, on)))) return false;
    // 경첩으로 단 문이 몸통의 사이에 딱 든 것. 문의 울거미는 함께다
    return !((hung.has(i) && !stile(i, j)) || (hung.has(j) && !stile(j, i)));
  };
  // 607차: 위아래가 홈이나 레일에 들었어도 앞뒤로 비켜 선 두 문짝은 몸통에 붙은 것이 아니다
  const glide = glidersOf({ slabs: own.filter((i) => slab(i) && !box.has(i)), hard, S, next, tied, grips: (i, j) => clasped(S(i), S(j), Y, true), cups: (i) => cupsIn(S(i)), own: own.filter((i) => !box.has(i)), across: (i, x, z) => { const { q } = S(i); return runsAt(q, Array.from({ length: q.length / 9 }, (_, k) => 9 * k), Y, Z, X, z, x); } });
  const bonds = own.flatMap((i) => next.get(i)!.flatMap((x) => (x.j > i && !solids[x.j]!.hard && glide.of.get(i) === glide.of.get(x.j) && tied(i, x.j, x) ? [{ i, ...x }] : [])));
  const gathered = (l: readonly (typeof bonds)[number][]): number[][] => { for (const i of own) up.set(i, i); for (const { i, j } of l) up.set(top(i), top(j)); const by = new Map<number, number[]>(); for (const i of own) by.set(top(i), [...(by.get(top(i)) ?? []), i]); return [...by.values()]; };
  // 626차: 뒤 끝이 뒤판에 딱 닿기만 한 통은 서랍이다. 앞뒤로 맞댄 데를 빼고 이어 떨어져 나온 것이 위가 트인 통이고, 뒤로는 선 판에, 앞으로는 앞판에 닿기만 했으면 뒤의 자리를 끊는다. 전에는 통이 몸통의 것이 되어 서랍이 없다고 했다
  const butt = (b: (typeof bonds)[number]): boolean => !b.bite && !b.held && b.on[Y]! && !b.on[X] && !b.on[Z];
  const cut = new Set<(typeof bonds)[number]>();
  if (bonds.some(butt)) for (const l of gathered(bonds.filter((b) => !butt(b)))) {
    if (l.length < 3 || l.length > own.length - 3 || !tray(l.map(S))) continue;
    const { lo, hi } = hull(l.map(S));
    const mine = new Set(l);
    const off = bonds.filter((b) => mine.has(b.i) !== mine.has(b.j)).map((b) => ({ b, s: S(mine.has(b.i) ? b.j : b.i) }));
    if (off.every(({ s }) => s.lo[Y] > hi[Y] - 1 || s.hi[Y] < lo[Y] + 1)) for (const { b, s } of off) if (s.lo[Y] > hi[Y] - 1) cut.add(b);
    yield;
  }
  yield;
  const sets = gathered(bonds.filter((b) => !cut.has(b)));
  // 637차: 뒤가 트인 턱에 놓은 유리와 그것을 누르는 쫄대는 울거미에 앞뒤로만 닿는다. 얇은 틀의 두께와 둘레 안에 통째로 들었으면 그 문의 것이다. 전에는 큰 유리가 따로 문 한 짝이 되어, 문 하나를 둘로 셌다. 틈을 두고 앞틀 안에 든 문과 서랍 앞판은 닿지 않으므로 그것이 아니다
  const rings = sets.flatMap((l) => { const { lo, hi } = hull(l.map(S)); return l.length > 3 && hi[Y] - lo[Y] <= THICK && l.filter(slab).length > 3 ? [{ l, lo, hi }] : []; });
  for (const r of rings) for (let more = true; more;) {
    more = false;
    for (let n = sets.length - 1; n >= 0; n--) {
      const l = sets[n]!;
      if (l === r.l || rings.some((x) => x.l === l) || l.some((i) => box.has(i) || hung.has(i))) continue;
      const { lo, hi } = hull(l.map(S));
      if (lo[Y] < r.lo[Y] - 0.5 || hi[Y] > r.hi[Y] + 0.5 || [X, Z].some((a) => lo[a] < r.lo[a] + 5 || hi[a] > r.hi[a] - 5) || !l.some((i) => next.get(i)!.some(({ j, on }) => on[Y] && r.l.includes(j)))) continue;
      for (const i of l) r.l.push(i);
      sets.splice(n, 1);
      more = true;
    }
  }
  const comps = sets.map((l) => ({ l, area: l.reduce((s, i) => s + sizes.get(i)![0], 0), ...hull(l.map(S)) })).sort((a, b) => b.area - a.area);
  // 621차: 넓은 널의 두께 안에 든 토막은 문의 것이다. 널 사이가 좁아 가로 살이 두께의 두 배보다 짧으면 판으로 보이지 않아, 문이 통째로 몸통의 것이 되었다
  // 637차: 울거미의 두께 안에 든 살도 그렇다. 18 mm 살은 폭이 좁아 판으로 보이지 않아, 살을 넣은 유리문을 문으로 보지 않았다. 칸이 비어 있으면 문이 아니라 몸통의 앞틀이다
  const filled = (c: (typeof comps)[number]): boolean => c.l.reduce((m, i) => m + wide(S(i), X) * wide(S(i), Z), 0) > 0.7 * (c.hi[X] - c.lo[X]) * (c.hi[Z] - c.lo[Z]);
  const flat = (c: (typeof comps)[number]): boolean => c.hi[Y] - c.lo[Y] <= THICK && c.l.every((i) => slab(i) || c.l.some((j) => (big(j) || (slab(j) && filled(c))) && S(i).lo[Y] > S(j).lo[Y] - 1 && S(i).hi[Y] < S(j).hi[Y] + 1));
  const bodies = comps.filter((c) => !flat(c));

  /** 통이 몸통 안에 사방 5 mm 넘게 들어앉았나: 뒷판 없는 장에 큰 서랍 하나면 통의 판 넓이가 몸통보다 넓다(616차 검토 — 전에는 그 앞판을 문짝으로 봤다) */
  const seated = (b: (typeof comps)[number], c: (typeof comps)[number]): boolean => b !== c && [X, Z].every((a) => c.lo[a] > b.lo[a] + 5 && c.hi[a] < b.hi[a] - 5);
  const trays = bodies.filter((c) => (c.l.every((i) => box.has(i)) || ((c.l.length > 2 || c.l.every((i) => sizes.get(i)![1] < 0.6 * [0, 1, 2].reduce((m, a) => m * wide(S(i), a), 1))) && tray(c.l.map(S)))) && bodies.some((b) => (b.area > c.area || seated(b, c)) && [X, Z].every((a) => c.lo[a] > b.lo[a] - 1 && c.hi[a] < b.hi[a] + 1) && c.hi[Y] > b.lo[Y] + LEFT && mid(c) < b.hi[Y]));
  const drawers: Drawer[] = trays.map((c) => ({ own: [...c.l], along: [], rails: [], lo: c.lo, hi: c.hi }));

  // ── 627차: 문짝이나 앞판에만 닿은 것(상자로 그린 손잡이, 덧댄 몰딩, 거울) ──
  // 전에는 철물로 읽은 것만 문과 함께 돌아, 판으로 읽힌 손잡이가 떠 있는 부품이면서 문을 0°에서 막는 것이 되었다. 손잡이의 두 발만 철물이면 그 발을 경첩으로 세었다
  const home = new Map(comps.flatMap((c) => c.l.map((i) => [i, c] as const)));
  /** r에서 c를 지나지 않고 이어지는 것들. 문의 둘레를 벗어나면(몸통, 옆 문짝) 딸린 것이 아니다 */
  const rank = new Map(comps.map((c, k) => [c, k] as const));
  const hangers = (c: (typeof comps)[number], r: number, drawn: boolean): number[] | null => {
    const mine = new Set(c.l);
    const got = new Set([r]);
    for (const i of got) {
      const s = S(i);
      if (s.lo[Y] < c.lo[Y] - JUT || s.hi[Y] > (drawn ? c.lo[Y] : c.hi[Y]) + SINK || [X, Z].some((a) => s.lo[a] < c.lo[a] - PAST || s.hi[a] > c.hi[a] + PAST)) return null;
      const own = home.get(i);
      // 628차: 넓은 것이 문이다. 몸통에서 2 mm 띄운 문에 얇은 겹판을 1 mm 띄워 덧대면 서로가 서로에게 딸려, 문이 없다고 했다
      if (!drawn && own && rank.get(own)! < rank.get(c)!) return null;
      for (const j of own?.l ?? []) got.add(j);
      // 문에 단 경첩은 거울에 닿아도 문의 것이다
      for (const { j } of next.get(i)!) if (!mine.has(j) && !(solids[j]!.hard && !solids[r]!.hard && next.get(j)!.some((x) => mine.has(x.j)))) got.add(j);
    }
    const l = [...got];
    // 앞뒤로 마주 닿은 것만: 문의 옆에 닿은 필러는 문과 돌지 않는다
    if (l.every((i) => solids[i]!.hard) || !l.some((i) => next.get(i)!.some((x) => mine.has(x.j) && facing(S(i), S(x.j)) > 1))) return null;
    const { lo, hi } = hull(l.map(S));
    return !drawn && snug({ lo, hi }, c.hi[Y], (k) => mine.has(k) || got.has(k)) ? null : l;
  };
  /** 판 c가 바로 뒤의 서랍 통 d에 붙은 앞판인가 */
  const fronted = (d: Pick<Seen, 'lo' | 'hi'>, c: Pick<Seen, 'lo' | 'hi'>): boolean => { const face = wide(d, X) * wide(d, Z); return d.lo[Y] > c.lo[Y] && d.lo[Y] - c.hi[Y] <= 3 && facing(d, c) >= 0.6 * face && wide(c, X) * wide(c, Z) < 2.2 * face; };
  const rides = new Map<(typeof comps)[number], Set<number>>();
  for (const c of comps) {
    const drawn = trays.includes(c);
    if (!drawn && !flat(c)) continue;
    const on = new Set<number>();
    const seen = new Set<number>();
    for (const { j } of c.l.flatMap((i) => next.get(i)!)) {
      if (seen.has(j) || on.has(j) || home.get(j) === c) continue;
      seen.add(j);
      // 632차: 통보다 사방으로 조금만(30 mm 안) 넓은 앞판은 통에 딸린 것이 아니라 그 서랍의 앞판이다. 전에는 통의 앞이 앞판뿐인 서랍을 빼 둔 채 그리면 상자의 속과 빼 둔 거리를 읽지 못했다
      // 639차: 120 mm보다 낮은 앞판도 그렇다. 통의 앞을 거의 다 가리는 얇은 판이므로(fronted) 손잡이나 몰딩이 아니다
      const own = home.get(j);
      if (drawn && own && flat(own) && own.l.some((i) => slab(i)) && !own.l.some((i) => hung.has(i)) && fronted(c, own)) continue;
      for (const i of hangers(c, j, drawn) ?? []) on.add(i);
    }
    if (on.size) rides.set(c, on);
    yield;
  }
  // 두 문짝에 걸쳐 앞에 덧댄 것(틈막이): 한쪽 문과 한 묶음이면 그 문에, 아니면 더 넓게 닿은 문에 딸린다. 똑같으면 어느 문의 것인지 모르므로 딸리지 않은 채로 두되, 두 문은 그대로 문이다. 전에는 앞에 무엇이 닿았다고 두 짝 모두 문으로 보지 않았다. 628차: 앞뒤는 문짝의 널에서 본다. 두꺼운 손잡이까지 든 덩이의 가운데로 보아, 틈막이가 문의 앞에 있지 않다고 했다
  const astride = new Set<number>();
  for (const c of comps) {
    if (rides.has(c) || c.l.some((i) => big(i))) continue;
    const near = c.l.flatMap((i) => next.get(i)!.filter(({ j }) => home.get(j) !== c).map(({ j }) => j));
    const [a, b, ...rest] = new Set(near.map((j) => home.get(j)));
    if (!a || !b || rest.length || near.some((j) => solids[j]!.hard) || ![a, b].every((x) => flat(x) && x.l.some((i) => big(i) && c.hi[Y] < mid(S(i))) && c.lo[Y] > x.lo[Y] - JUT && facing(c, x) > 1)) continue;
    for (const i of c.l) astride.add(i);
    const kin = (x: typeof c): number => c.l.reduce((m, i) => Math.max(m, x.l.reduce((n, j) => { const [p, q] = [paths.get(i) ?? [], paths.get(j) ?? []]; let k = 0; while (k < p.length && p[k] === q[k]) k++; return Math.max(n, k); }, 0)), 0);
    const by = kin(a) - kin(b) || (Math.abs(facing(c, a) - facing(c, b)) > 0.02 * facing(c, c) ? facing(c, a) - facing(c, b) : 0);
    if (by) { const to = by > 0 ? a : b; rides.set(to, new Set([...(rides.get(to) ?? []), ...c.l])); }
  }
  /** 나란한 옆 문짝에 붙어 이쪽까지 걸친 것인가 */
  const coplanar = (c: (typeof comps)[number], j: number): boolean => { const o = home.get(j)!; return flat(o) && o.l.some((i) => big(i) && Math.min(S(i).hi[Y], c.hi[Y]) - Math.max(S(i).lo[Y], c.lo[Y]) > 0.5 * wide(S(i), Y)); };
  /** 문짝이나 앞판이 된 것에 딸린 것들 */
  const ridden = new Set<number>();
  const carry = (c: (typeof comps)[number]): number[] => { const l = [...(rides.get(c) ?? [])]; for (const i of l) ridden.add(i); return l; };
  trays.forEach((c, k) => { drawers[k]!.along = carry(c); });
  /** 다른 문짝에 딸린 것은 문짝이 아니다 */
  const guests = new Set([...rides.values()].flatMap((l) => [...l]));
  const leaves: Leaf[] = [];
  /** 607차: 문짝마다 막은 몸통의 상자 */
  const rooms = new Map<Leaf, { lo: V3; hi: V3 }>();
  /** 607차: 제 폭보다 긴 레일의 끝에 매달렸거나 얹힌 판이면 그 레일들 */
  const barsOf = (x: { lo: V3; hi: V3 }): Seen[] => hard.map(S).filter((s) => wide(s, X) >= 1.5 * wide(x, X) && wide(s, Z) <= 120 && s.lo[X] < x.lo[X] + 30 && s.hi[X] > x.hi[X] - 30 && s.lo[Y] < x.hi[Y] + 60 && s.hi[Y] > x.lo[Y] - 60 && Math.min(Math.abs((s.lo[Z] + s.hi[Z]) / 2 - x.hi[Z]), Math.abs((s.lo[Z] + s.hi[Z]) / 2 - x.lo[Z])) < 90);
  for (const c of comps) {
    if (!flat(c) || guests.has(c.l[0]!)) continue;
    const [w, h] = [c.hi[X] - c.lo[X], c.hi[Z] - c.lo[Z]];
    const door = c.l.some((i) => hung.has(i));
    /** 바로 뒤의 서랍 통에 붙은 앞판 */
    const back = door ? undefined : drawers.filter((d) => fronted(d, c)).sort((p, q) => facing(q, c) - facing(p, c))[0];
    if (back) {
      back.own = [...back.own, ...c.l];
      back.along = [...back.along, ...carry(c)];
      Object.assign(back, hull([back, c]));
      continue;
    }
    // 앞 틀의 세로대처럼 좁은 것은 경첩이 있을 때만 문이다
    if (Math.max(w, h) < 100 || Math.min(w, h) < (door ? 40 : NARROW)) continue;
    /** 이 판이 앞을 막은 몸통 */
    const slid = c.l.every((i) => glide.of.has(i));
    /** 문짝의 뒤에서 몸통까지: 미닫이는 레일만큼 떠 있다 */
    const reach = slid ? 160 : barsOf(c).length ? 80 : 30;
    const body = bodies.filter((b) => {
      // 곁의 벽이 앞으로 더 나와 몸통과 한 무리일 수 있어, 뒤에 있는 부품들만으로 본다
      const behind = b.l.map(S).filter((s) => s.hi[Y] > c.hi[Y] + 30 && mid(s) > mid(c));
      return behind.some((s) => s.lo[Y] <= c.hi[Y] + reach) && facing(hull(behind), c) > 0.3 * w * h;
    }).sort((p, q) => q.area - p.area)[0];
    // 607차: 문틀은 문짝의 뒤로 나오지 않기도 한다. 장의 뒤쪽에 겹쳐 이은 두 판은 뒤판이다
    const round = slid && !body ? comps.find((b) => b !== c && !b.l.some((i) => glide.of.has(i)) && facing(b, c) > 0.5 * w * h && b.lo[Y] < c.hi[Y] && b.hi[Y] > c.lo[Y] && (wide(b, Y) <= FRAME || mid(c) < mid(b))) : undefined;
    if (!body && !door && !round) continue;
    if (slid && body && mid(c) > mid(body) && wide(body, Y) > FRAME) continue;
    // 바로 앞에 다른 몸통이 있거나 앞에서 무엇이 닿아 있으면 문이 아니다(속의 칸막이, 섬의 옆판). 떨어져 있는 것은 옆 벽으로 이어졌을 뿐인 앞의 섬이다. 607차: 미닫이의 앞에 닿은 것은 홈의 벽이나 앞 줄의 문짝이다
    if (!door && ((body ?? round)!.l.some((i) => S(i).lo[Y] < c.lo[Y] - 1 && S(i).hi[Y] > c.lo[Y] - AISLE && facing(S(i), c) > 0.1 * w * h) || (!slid && c.l.some((i) => next.get(i)!.some(({ j, on }) => on[Y] && !c.l.includes(j) && !solids[j]!.hard && !rides.get(c)?.has(j) && !astride.has(j) && !coplanar(c, j) && mid(S(j)) < mid(c)))))) continue;
    /** 바닥에 붙은 낮고 긴 판(걸레받이) */
    const low = !door && h < 150 && w > 2.5 * h && c.lo[Z] < all.lo[Z] + 0.15 * (all.hi[Z] - all.lo[Z]) && !c.l.some((i) => next.get(i)!.some((x) => solids[x.j]!.hard));
    const [first] = [...c.l].sort((p, q) => sizes.get(q)![0] - sizes.get(p)![0]);
    leaves.push({ own: [first!, ...c.l.filter((i) => i !== first)], along: carry(c), irons: [], read: null, maybe: [], still: slid ? 'slide' : low || (!door && c.l.some((i) => glide.stuck.has(i))) ? 'low' : null, lo: c.lo, hi: c.hi });
    if (body) rooms.set(leaves.at(-1)!, hull(body.l.map(S)));
  }
  yield;
  // 앞뒤로 비켜 일부만 겹친 두 문은 미닫이다. 607차: 문 앞을 조금 가린 낮은 판(앞치마)은 아니다
  for (const a of leaves) for (const b of leaves) if (a !== b) {
    const over = facing(a, b);
    const least = Math.min((a.hi[X] - a.lo[X]) * (a.hi[Z] - a.lo[Z]), (b.hi[X] - b.lo[X]) * (b.hi[Z] - b.lo[Z]));
    const like = (c: number): number => Math.min(wide(a, c), wide(b, c)) / Math.max(wide(a, c), wide(b, c));
    if (over < 0.005 * least || (a.lo[Y] < b.hi[Y] - 0.5 && b.lo[Y] < a.hi[Y] - 0.5) || [...a.own, ...b.own].some((i) => hung.has(i)) || like(Z) < 0.5) continue;
    // 밀어 연 채 그린 것: 거의 포개졌는데 옆이 문짝만큼 비었다. 온 폭을 둘 다 막으면 안문과 겉문이다
    const [room, both] = [rooms.get(a) ?? rooms.get(b), hull([a, b])];
    const bare = room ? Math.max(both.lo[X] - room.lo[X], room.hi[X] - both.hi[X]) : 0;
    if (over < 0.6 * least || (beside(a, b) || (like(X) > 0.8 && like(Z) > 0.9 && bare > 0.6 * Math.min(wide(a, X), wide(b, X))))) a.still = b.still = 'slide';
  }

  // ── 철물이 어디에 붙었나 ──
  for (const h of hard) {
    const l = next.get(h)!.map((x) => x.j);
    if (!l.length || ridden.has(h)) continue;
    const at = leaves.filter((x) => x.own.some((i) => l.includes(i)));
    const [leaf] = at;
    const out = drawers.find((d) => d.own.some((i) => l.includes(i)));
    if (leaf && l.every((i) => leaf.own.includes(i) || leaf.along.includes(i))) leaf.along.push(h);
    // 서랍의 레일은 앞뒤로 길다. 곁의 서랍에 닿을 만큼 가까운 경첩은 경첩이다
    else if (leaf && at.length === 1 && !(out && wide(S(h), Y) > 150)) leaf.irons.push(h);
    else if (out) (l.every((i) => out.own.includes(i) || out.along.includes(i)) ? out.along : out.rails).push(h);
  }
  // 607차: 반쯤만 막은 한 짝이 제 폭보다 긴 레일의 끝에 매달렸으면 미닫이다
  for (const x of leaves) {
    const bars = barsOf(x);
    if (x.still || wide(x, X) < 200 || !bars.length || sideOf(x, x.irons.filter((i) => !bars.includes(S(i))).map(S)) || x.own.some((i) => cupsIn(S(i)).length)) continue;
    const bar = bars[0]!;
    const shut = leaves.reduce((n, y) => n + (y.hi[Z] > x.lo[Z] + 0.5 * wide(x, Z) && y.lo[Z] < x.hi[Z] - 0.5 * wide(x, Z) ? Math.max(0, Math.min(y.hi[X], bar.hi[X]) - Math.max(y.lo[X], bar.lo[X])) : 0), 0);
    if (shut <= 0.8 * wide(bar, X)) x.still = 'slide';
  }
  // ── 607차: 문짝끼리 이은 경첩 ──
  const joints: Joint[] = [];
  const cupped = new Map(leaves.map((x) => [x, x.still ? [] : x.own.flatMap((i) => cupsIn(S(i)))]));
  for (const [k, p] of leaves.entries()) for (const q of leaves.slice(k + 1)) {
    if (p.still || q.still) continue;
    const seam = seamOf(p, q);
    if (!seam) continue;
    const { a, b, axis, at } = seam;
    /** 이은 변의 뒤에 선 판인가: 거기에 단 경첩은 문짝끼리 이은 것이 아니다 */
    const across = axis === X ? Z : X;
    const stands = (i: number): boolean => { const s = S(i); return !ridden.has(i) && !a.own.includes(i) && !b.own.includes(i) && s.lo[axis] < at + 25 && s.hi[axis] > at - 25 && wide(s, axis) <= THICK && Math.min(s.hi[across], a.hi[across]) - Math.max(s.lo[across], a.lo[across]) > 0.5 * wide(a, across); };
    const irons = hard.filter((h) => { const l = next.get(h)!.map((x) => x.j); return l.some((i) => a.own.includes(i)) && l.some((i) => b.own.includes(i)) && !l.some(stands); });
    const other = axis === X ? 'z' : 'x';
    const near = (x: Leaf): Cup[] => cupped.get(x)!.filter((c) => Math.abs((axis === X ? c.x : c.z) - at) < 60);
    const pairs = near(a).filter((c) => near(b).some((d) => Math.abs(d[other] - c[other]) < 5));
    /** 이은 변의 바로 뒤에 경첩을 달 판이 있나 */
    const post = own.some((i) => stands(i) && S(i).lo[Y] < a.hi[Y] + 40 && S(i).hi[Y] > a.hi[Y] + 20);
    if (!joined(irons.map(S), a, b, axis) && (pairs.length < 2 || post)) continue;
    joints.push({ a, b, axis, irons });
    if (pairs.length > 1 && !post) for (const x of [a, b]) cupped.set(x, cupped.get(x)!.filter((c) => !near(x).includes(c)));
  }
  for (const x of leaves) {
    yield;
    const h = x.hi[Z] - x.lo[Z];
    const votes: Record<Hinge, number> = { left: 0, right: 0, up: 0, down: 0 };
    let high = 0;
    // 경첩을 그리지 않았으면 문의 뒷면에 판 컵 자리에서
    const spots = x.irons.length ? x.irons.map((i) => { const s = S(i); return [(s.lo[X] + s.hi[X]) / 2, (s.lo[Z] + s.hi[Z]) / 2] as const; }) : cupped.get(x)!.map((c) => [c.x, c.z] as const);
    for (const [cx, cz] of spots) {
      const off: [Hinge, number][] = [['left', cx - x.lo[X]], ['right', x.hi[X] - cx], ['up', x.hi[Z] - cz], ['down', cz - x.lo[Z]]];
      const [side] = off.sort((p, q) => p[1] - q[1])[0]!;
      votes[side]++;
      high += cz - (x.lo[Z] + x.hi[Z]) / 2;
    }
    const [most, second] = (Object.entries(votes) as [Hinge, number][]).sort((p, q) => q[1] - p[1]);
    // 양옆에 같은 수면 위나 아래로 여는 문의 들어 올리는 철물이다
    if (spots.length) x.read = votes.left && votes.left === votes.right ? (Math.abs(high / spots.length) > 0.15 * h ? (high > 0 ? 'up' : 'down') : null) : most![1] > second![1] ? most![0] : null;
    if (!x.read) {
      /** 그쪽 변의 뒤나 곁에 축을 달 세운 판이 있나 */
      const carried = (edge: number): boolean => own.some((i) => {
        const s = S(i);
        return !ridden.has(i) && !x.own.includes(i) && !drawers.some((d) => d.own.includes(i)) && wide(s, X) <= THICK && s.lo[X] < edge + 25 && s.hi[X] > edge - 25 && Math.min(s.hi[Z], x.hi[Z]) - Math.max(s.lo[Z], x.lo[Z]) > 0.5 * h && s.hi[Y] > x.lo[Y] + 1 && !leaves.some((y) => y.own.includes(i));
      });
      const l = ([['left', x.lo[X]], ['right', x.hi[X]]] as const).filter(([, e]) => carried(e)).map(([s]): Hinge => s);
      x.maybe = l.length ? l : ['left', 'right'];
    }
  }
  return { frame, leaves, drawers, joints };
}
/** 607차: 철물이 문짝의 옆 변에 달렸나(레일에 매단 롤러는 위나 아래에 있다) */
function sideOf(x: Leaf, irons: readonly Seen[]): boolean {
  return irons.some((s) => { const [u, v] = [(s.lo[X] + s.hi[X]) / 2, (s.lo[Z] + s.hi[Z]) / 2]; return Math.min(u - x.lo[X], x.hi[X] - u) < Math.min(v - x.lo[Z], x.hi[Z] - v); });
}

// ───────────────────────── 문을 여는 셈 ─────────────────────────

/** 문을 여는 법: 단면의 가로 u(경첩 쪽 변에서 문 쪽으로) · 세로 v(문의 뒷면에서 뒤로)와 축을 따라간 자리 */
export interface Motion {
  side: Hinge;
  /** 틀의 어느 축에 수직으로 자르나 */
  axis: 0 | 2;
  /** 가로의 축과 방향, 0인 자리 */
  a: 0 | 2;
  s: 1 | -1;
  u0: number;
  v0: number;
  thick: number;
  /** 심이 있으면 그 가운데(u, v) */
  pin: P2 | null;
}
export function motionOf(sight: Sight, x: Leaf, side: Hinge): Motion {
  const flat = side === 'left' || side === 'right';
  const [axis, a] = flat ? ([Z, X] as const) : ([X, Z] as const);
  const s = side === 'left' || side === 'down' ? 1 : -1;
  const u0 = s > 0 ? x.lo[a] : x.hi[a];
  // 627차: 두께는 축을 단 변의 것이다: 문의 널과, 그 변을 따라 덧댄 몰딩. 전에는 가운데에 붙여 그린 손잡이까지 두께로 보아, 18 mm 문이 53 mm인 것처럼 옆으로 비켜 돌았다
  const { lo: [, front], hi: [, back] } = hull([...x.own, ...x.along.filter((i) => !sight.solids[i]!.hard)].flatMap((i, k) => { const q = sight.of(i); return !k || (Math.abs((s > 0 ? q.lo[a] : q.hi[a]) - u0) < 3 && wide(q, axis) > 0.5 * wide(x, axis)) ? [q] : []; }));
  let pin: P2 | null = null;
  for (const i of side === x.read ? x.irons : []) for (const t of sight.solids[i]!.bits ?? [sight.solids[i]!.tris]) {
    const rod = rodOf(t, sight.frame, axis);
    // 문의 변에 가까이 있는 것만
    if (rod && Math.abs(rod.p[0] - u0) < 40) pin ??= [s * (rod.p[0] - u0), rod.p[1] - back];
  }
  return { side, axis, a, s, u0, v0: back, thick: back - front, pin };
}
/** 단면의 점이 deg만큼 열었을 때 놓이는 데 */
export function swung({ pin, thick }: Motion, deg: number): (u: number, v: number) => P2 {
  const t = (deg * Math.PI) / 180;
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const [pu, pv, du, dv] = pin ? [pin[0], pin[1], pin[0], pin[1]] : [0, 0, thick * s, Math.min(0, thick * c)];
  return (u, v) => [(u - pu) * c + (v - pv) * s + du, -(u - pu) * s + (v - pv) * c + dv];
}
/** deg만큼 연 자리의 삼각형(그 틀의 좌표) */
export const posed = (q: Float64Array, m: Motion, deg: number): Float64Array => posedBy(q, m, swung(m, deg));
export function posedBy(q: Float64Array, m: Motion, go: (u: number, v: number) => P2): Float64Array {
  const out = Float64Array.from(q);
  for (let k = 0; k < q.length; k += 3) {
    const [u, v] = go(m.s * (q[k + m.a]! - m.u0), q[k + 1]! - m.v0);
    out[k + m.a] = m.u0 + m.s * u;
    out[k + 1] = v + m.v0;
  }
  return out;
}
/** 축의 자리 w에서 자른 단면의 변들(u0, v0, u1, v1씩) */
function section({ q }: Pick<Seen, 'q'>, m: Motion, w: number): Float64Array {
  const out: number[] = [];
  for (let k = 0; k < q.length; k += 9) {
    const p: number[] = [];
    for (let e = 0; e < 3; e++) {
      const [i, j] = [k + 3 * e, k + 3 * ((e + 1) % 3)];
      const [a, b] = [q[i + m.axis]! - w, q[j + m.axis]! - w];
      if (a > 0 === b > 0) continue;
      const t = a / (a - b);
      p.push(m.s * (q[i + m.a]! + t * (q[j + m.a]! - q[i + m.a]!) - m.u0), q[i + 1]! + t * (q[j + 1]! - q[i + 1]!) - m.v0);
    }
    if (p.length === 4 && Math.hypot(p[2]! - p[0]!, p[3]! - p[1]!) > 1e-6) out.push(p[0]!, p[1]!, p[2]!, p[3]!);
  }
  return Float64Array.from(out);
}
/** 점이 변들로 두른 안에 있나 */
function inside(l: Float64Array, x: number, y: number): boolean {
  let on = false;
  for (let k = 0; k < l.length; k += 4) if (l[k + 1]! > y !== l[k + 3]! > y && x < l[k]! + ((l[k + 2]! - l[k]!) * (y - l[k + 1]!)) / (l[k + 3]! - l[k + 1]!)) on = !on;
  return on;
}
function awayFrom(l: Float64Array, x: number, y: number): number {
  let best = Infinity;
  for (let k = 0; k < l.length; k += 4) {
    const [dx, dy] = [l[k + 2]! - l[k]!, l[k + 3]! - l[k + 1]!];
    const t = Math.max(0, Math.min(1, ((x - l[k]!) * dx + (y - l[k + 1]!) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(l[k]! + t * dx - x, l[k + 1]! + t * dy - y));
  }
  return best;
}
const spanOf = (l: Float64Array): [number, number, number, number] => {
  const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let k = 0; k < l.length; k += 2) {
    b[0] = Math.min(b[0], l[k]!);
    b[1] = Math.min(b[1], l[k + 1]!);
    b[2] = Math.max(b[2], l[k]!);
    b[3] = Math.max(b[3], l[k + 1]!);
  }
  return b;
};
/** b의 변 가운데 a의 안으로 tol보다 깊이 든 데가 있나 */
function digs(a: Float64Array, b: Float64Array, tol: number): boolean {
  const box = spanOf(a);
  for (let k = 0; k < b.length; k += 4) {
    const [x0, y0, x1, y1] = [b[k]!, b[k + 1]!, b[k + 2]!, b[k + 3]!];
    if (Math.max(x0, x1) < box[0] + tol || Math.min(x0, x1) > box[2] - tol || Math.max(y0, y1) < box[1] + tol || Math.min(y0, y1) > box[3] - tol) continue;
    const at = [0, 1];
    for (let e = 0; e < a.length; e += 4) {
      const [px, py, qx, qy] = [a[e]!, a[e + 1]!, a[e + 2]!, a[e + 3]!];
      const d = (x1 - x0) * (qy - py) - (y1 - y0) * (qx - px);
      if (!d) continue;
      const t = ((px - x0) * (qy - py) - (py - y0) * (qx - px)) / d;
      const r = ((px - x0) * (y1 - y0) - (py - y0) * (x1 - x0)) / d;
      if (t > 0 && t < 1 && r >= 0 && r <= 1) at.push(t);
    }
    at.sort((p, q) => p - q);
    for (let i = 0; i + 1 < at.length; i++) {
      const [from, to] = [at[i]!, at[i + 1]!];
      const p = (t: number): P2 => [x0 + t * (x1 - x0), y0 + t * (y1 - y0)];
      const [mx, my] = p((from + to) / 2);
      if (to - from < 1e-9 || !inside(a, mx, my)) continue;
      // 끝이 안에 든 변은 그 끝이 가장 깊을 수 있다
      if ([0.5, 0, 1, 0.25, 0.75].some((f) => { const [x, y] = p(from + (to - from) * f); return awayFrom(a, x, y) > tol; })) return true;
    }
  }
  return false;
}
const turned = (l: Float64Array, go: (u: number, v: number) => P2): Float64Array => {
  const out = new Float64Array(l.length);
  for (let k = 0; k < l.length; k += 2) [out[k], out[k + 1]] = go(l[k]!, l[k + 1]!) as [number, number];
  return out;
};
/** 문을 열 때 이보다 얕게 스치는 것은 세지 않는다(mm): 컵 경첩은 축이 하나가 아니라 그만큼은 어림이다 */
export const SWING = 1.5;

export interface Hit {
  /** 걸리는 것(solids의 번호)과, 문에서 걸리는 것(문이나 손잡이) */
  to: number;
  by: number;
  /** 문이 열린 각(도)이나 서랍이 나온 거리(mm) */
  at: number;
}
/** 607차: 함께 도는 것 하나와 deg에서의 자세. 그 자세가 없으면(더 접히지 않으면) null */
export interface Mover {
  i: number;
  go: (deg: number) => ((u: number, v: number) => P2) | null;
}
/** 문을 most도까지 열 때 처음 걸리는 것. rooms: 면에 닿는지만 볼 것 */
export function* swingOf(sight: Sight, x: Leaf, m: Motion, most: number, rooms: readonly boolean[]): Generator<void, Hit | null> {
  const mine = [...x.own, ...x.along];
  // 심이 없으면 문의 뒷면의 경첩 쪽 변에서 잰다
  const pu = m.pin ? m.pin[0] : 0;
  const pv = m.pin ? m.pin[1] : 0;
  const reach = mine.reduce((r, i) => { const [u0, v0, u1, v1] = spanIn(sight, m, i); return Math.max(r, Math.hypot(Math.max(Math.abs(u0 - pu), Math.abs(u1 - pu)), Math.max(Math.abs(v0 - pv), Math.abs(v1 - pv)))); }, 1) + (m.pin ? 0 : m.thick);
  // 문이 지나는 데(앞쪽의 부채꼴)에 들지 않는 것
  // 문의 뒷면보다 뒤로 넘어가는 만큼: 경첩 쪽 변에 덧댄 몰딩은 90°를 넘기면 옆 장의 앞을 친다(627차)
  let back = 0;
  for (let deg = 90; deg <= most; deg++) { const go = swung(m, deg); for (const i of mine) { const [u0, v0, u1, v1] = spanIn(sight, m, i); for (const [u, v] of [[u0, v0], [u1, v0], [u0, v1], [u1, v1]] as const) back = Math.max(back, go(u, v)[1]); } }
  const off = ([u0, v0, u1, v1]: Range): boolean => v0 > back - SWING || u1 < pu - reach || u0 > pu + reach || Math.hypot(Math.max(0, u0 - pu, pu - u1), Math.max(0, v0 - pv, pv - v1)) > reach;
  return yield* sweepOf(sight, m, mine.map((i): Mover => ({ i, go: (deg) => swung(m, deg) })), { skip: new Set([...mine, ...x.irons]), off, step: Math.min(1, (90 * m.thick) / (Math.PI * reach)), most, rooms });
}
type Range = readonly [u0: number, v0: number, u1: number, v1: number];
/** 단면에서 차지한 자리 */
export function spanIn(sight: Sight, m: Motion, i: number): Range {
  const { lo, hi } = sight.of(i);
  const l = [m.s * (lo[m.a] - m.u0), m.s * (hi[m.a] - m.u0)].sort((p, q) => p - q);
  return [l[0]!, lo[Y] - m.v0, l[1]!, hi[Y] - m.v0];
}
/** 함께 도는 것들이 처음 걸리는 것. off: 지나는 자리에 들지 않는 것, twos: 함께 움직이며 서로 견줄 짝(접는 문의 손잡이) */
export function* sweepOf(sight: Sight, m: Motion, movers: readonly Mover[], o: { skip: ReadonlySet<number>; off: (r: Range) => boolean; step: number; most: number; rooms: readonly boolean[]; twos?: readonly (readonly [Mover, Mover])[] }): Generator<void, Hit | null> {
  const { solids } = sight;
  const { step, most, rooms } = o;
  let best = null as Hit | null;
  /** 628차: 지금까지 찾은 것이 SWING보다 깊이 든 각. 그 앞까지는 다른 것도 본다: 먼저 닿았지만 천천히 드는 귀(문에 두른 몰딩의 세로 살)를, 늦게 닿은 것의 닿은 각에서 그쳐 놓쳤다 */
  let deep = most;
  let work = 0;
  const pairs = function* (): Generator<readonly [Mover, number, Mover['go'] | null]> {
    for (const j of sight.near) if (!o.skip.has(j) && !o.off(spanIn(sight, m, j))) for (const x of movers) yield [x, j, null];
    for (const [x, y] of o.twos ?? []) yield [x, y.i, y.go];
  };
  for (const [{ i, go }, j, too] of pairs()) {
    const [a, s] = [sight.of(i), sight.of(j)];
    const closed = solids[j]!.board && !rooms[j];
    const [w0, w1] = [Math.max(a.lo[m.axis], s.lo[m.axis]), Math.min(a.hi[m.axis], s.hi[m.axis])];
    if (w1 - w0 <= SWING) continue;
    for (const [w] of cellsOf(w0, w1, [a.cuts[m.axis]!, s.cuts[m.axis]!], !a.square || !s.square)) {
      const [door, wall] = [section(a, m, w), section(s, m, w)];
      if (!door.length || !wall.length) continue;
      const hit = (deg: number, tol: number): boolean => {
        const [p, q] = [go(deg), too?.(deg)];
        if (!p || (too && !q)) return false;
        const now = turned(door, p);
        const there = q ? turned(wall, q) : wall;
        return digs(now, there, tol) || (closed && digs(there, now, tol));
      };
      if (++work % 4 === 0) yield;
      // 처음부터 파고든 것은 따로 적는다
      if (hit(0, SWING)) continue;
      for (let deg = 0; deg < deep; ) {
        const to = Math.min(deep, deg + step);
        if (!hit(to, SWING)) { deg = to; continue; }
        // 닿기 시작한 각까지 되돌아간다
        let [lo, hi] = [0, to];
        for (let back = to; back > 0; back -= step / 4) if (!hit(back, 0.02)) { [lo, hi] = [back, Math.min(to, back + step / 4)]; break; }
        for (let k = 0; k < 12; k++) { const mid = (lo + hi) / 2; if (hit(mid, 0.02)) hi = mid; else lo = mid; }
        if (!best || hi < best.at) best = { to: j, by: i, at: hi };
        deep = to;
        break;
      }
    }
  }
  return best;
}

// ───────────────────────── 서랍을 빼는 셈 ─────────────────────────

/** 이미 그 틀의 좌표인 것 */
const UNIT: Frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/** 앞으로 갈 때 처음 만나는 데까지의 거리. behind: 이보다 뒤에 있는 데만 본다(문과 함께 도는 경첩의 컵을 빼려고) */
function aheadOf(a: Seen, s: Seen, behind = -Infinity): number {
  let far = Infinity;
  let spot: [number, number] | null = null;
  const see = (r: readonly number[], l: readonly number[], x: number, y: number): void => {
    for (const v of l) if (v <= r[0]! + EPS && v >= behind && r[0]! - v < far) [far, spot] = [Math.max(0, r[0]! - v), [x, y]];
  };
  eachRun(a, s, Y, see);
  if (far > 0 && spot && !(a.square && s.square)) {
    // 거의 다 열린 문에는 서랍의 모서리가 먼저 닿는다. 칸의 가운데에서만 재면 1 mm 옆이 6 mm 늦다: 가장 가까운 줄의 둘레를 반씩 좁혀 본다
    const every = [a, s].map(({ q }) => Array.from({ length: q.length / 9 }, (_, k) => 9 * k)) as [number[], number[]];
    let step = [X, Z].reduce<number>((m, k) => Math.max(m, Math.min(a.hi[k]!, s.hi[k]!) - Math.max(a.lo[k]!, s.lo[k]!)), 0) / 12;
    for (; step > 0.004; step /= 2) for (const [u, v] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) {
      const [x, y]: [number, number] = [spot[0] + u, spot[1] + v];
      const r = runsAt(a.q, every[0], Y, Z, X, x, y);
      if (r.length) see(r, runsAt(s.q, every[1], Y, Z, X, x, y), x, y);
    }
  }
  return far;
}
/** 열어 놓은 문. go(607차): 밀거나 접어 놓은 자세(그 틀의 좌표). 있으면 m과 deg를 쓰지 않는다 */
export interface Open {
  leaf: Leaf;
  m: Motion;
  deg: number;
  go?: (q: Float64Array) => Float64Array;
}
/** 서랍을 앞으로 뺄 때 처음 걸리는 것. doors: 열어 놓은 문들, away: 없는 것으로 볼 문들, only: 그 문들에만 견준다 */
export function* pullOf(sight: Sight, d: Drawer, leaves: readonly Leaf[], doors: readonly Open[], rooms: readonly boolean[] = [], away: readonly Leaf[] = [], only = false): Generator<void, Hit | null> {
  const mine = [...d.own, ...d.along];
  const long = d.hi[Y] - d.lo[Y];
  /** 620차 검토: 손잡이까지 감싼 상자. 전에는 통과 앞판만으로 걸러, 튀어나온 손잡이만 닿는 앞의 섬을 보지 않았다 */
  const span = hull(mine.map((i) => sight.of(i)));
  const skip = new Set([...mine, ...d.rails, ...[...away, ...doors.map((x) => x.leaf)].flatMap((leaf) => [...leaf.own, ...leaf.along])]);
  /** 문의 경첩: 문의 뒷면에서 이만큼 뒤만 멈춰 있다 */
  const cups = new Map(leaves.flatMap((l) => l.irons.map((i) => [i, l.hi[Y] + 3] as const)));
  let best = null as Hit | null;
  let work = 0;
  const see = function* (s: Seen, to: number, behind?: number): Generator<void> {
    if (s.lo[Y] >= span.hi[Y] || s.hi[Y] <= span.lo[Y] - long || s.lo[X] >= span.hi[X] || s.hi[X] <= span.lo[X] || s.lo[Z] >= span.hi[Z] || s.hi[Z] <= span.lo[Z]) return;
    /** 닫힌 때부터 서랍에 파고든 것은 따로 적는다. 둘러싼 방은 그 면에 닿는지만 본다 */
    let free: boolean | undefined;
    for (const i of mine) {
      if (++work % 4 === 0) yield;
      const a = sight.of(i);
      if (s.lo[Y] >= a.lo[Y] + EPS) continue;
      const at = aheadOf(a, s, behind);
      if (at < long - 1 && (!best || at < best.at - 0.01) && (rooms[to] || (free ??= !mine.some((k) => overIn(UNIT, sight.of(k), s))))) best = { to, by: i, at };
    }
  };
  if (!only) for (const j of sight.near) if (!skip.has(j)) yield* see(sight.of(j), j, cups.get(j));
  for (const { leaf, m, deg, go } of doors) for (const i of [...leaf.own, ...leaf.along]) yield* see(seenIn(UNIT, go ? go(sight.of(i).q) : posed(sight.of(i).q, m, deg)), i);
  return best;
}
/** 서랍의 앞을 막는 문들(닫힌 자리에서) */
export const doorsOver = (d: Drawer, leaves: readonly Leaf[]): Leaf[] => leaves.filter((l) => l.hi[Y] <= d.lo[Y] + 1 && facing(l, d) > 1);
/** 한 판으로 볼 틈(mm) */
export const SEAM = 3;
/**
 * 625차(626차부터 점검과 경첩도 함께 쓴다): 상자보다 아주 큰 앞판은 frontsOf가 문짝으로 본다. 경첩도 컵 자리도 없고, 뒤에 서랍이 하나뿐이고, 그 상자에 닿을 만큼 가까우면 그 서랍의 앞판이다. 몸통에서 떨어지게 빼 둔 서랍의 앞판은 문짝으로도 보이지 않는다: 그 서랍의 바로 앞에 선 판이다.
 * 전에는 레일의 화면만 그렇게 보아, 같은 판을 점검과 경첩의 화면은 문으로 셌다. chosen: 사람이 여는 법을 고른 문짝은 문이다. lids: 앞판을 받은 서랍 → 받기 전의 것(열쇠를 짓는 데 쓴다)과, 경첩을 그리지 않은 문일 수도 있나(guess)
 */
export function lidded({ ask: { own, hard }, sight, fronts }: { ask: Pick<FrontAsk, 'own' | 'hard'>; sight: Sight; fronts: Fronts }, chosen: (x: Leaf) => boolean): { fronts: Fronts; lids: Map<Drawer, { seen: Drawer; lid: Leaf | null }> } {
  const S = (i: number): Seen => sight.of(i);
  const lids = new Map<Drawer, { seen: Drawer; lid: Leaf | null }>();
  if (!fronts.drawers.length) return { fronts, lids };
  const moving = new Set([...fronts.leaves, ...fronts.drawers].flatMap((x) => [...x.own, ...x.along]));
  const body = own.filter((i) => !moving.has(i));
  /** 통의 앞 끝. 앞판의 홈에 든 바닥판은 빼고 */
  const nose = (d: Drawer): number => d.own.map(S).reduce((m, s) => (wide(s, Z) < Math.min(wide(s, X), wide(s, Y)) ? m : Math.min(m, s.lo[Y])), Infinity);
  const by = new Map<Drawer, { own: number[]; along: number[]; lo: V3; hi: V3; lid: Leaf | null }>();
  for (const x of fronts.leaves) {
    // 하나만 빼 둔 앞판은 앞뒤로 어긋나 미닫이로, 바닥 가까이의 낮은 앞판은 걸레받이로 보인다(still): 바로 뒤가 서랍이면 앞판이다
    if (x.irons.length || x.read || fronts.joints.some((j) => j.a === x || j.b === x) || chosen(x)) continue;
    const held = fronts.drawers.filter((d) => Math.min(d.hi[X], x.hi[X]) - Math.max(d.lo[X], x.lo[X]) > 0.5 * wide(d, X) && Math.min(d.hi[Z], x.hi[Z]) - Math.max(d.lo[Z], x.lo[Z]) > 0.5 * wide(d, Z) && nose(d) > x.lo[Y]);
    const [d] = held;
    if (held.length === 1 && nose(d!) - x.hi[Y] <= SEAM + 1e-6 && nose(d!) > x.hi[Y] - 1 && x.lo[X] < d!.lo[X] + 5 && x.hi[X] > d!.hi[X] - 5) by.set(d!, { own: x.own, along: x.along, lo: x.lo, hi: x.hi, lid: x });
  }
  for (const d of fronts.drawers) if (!by.has(d)) {
    const i = body.find((k) => { const s = S(k); return wide(s, Y) <= 60 && wide(s, Y) < 0.5 * Math.min(wide(s, X), wide(s, Z)) && nose(d) - s.hi[Y] <= SEAM + 1e-6 && nose(d) > s.hi[Y] - 1 && s.lo[X] < d.lo[X] + 5 && s.hi[X] > d.hi[X] - 5 && Math.min(s.hi[Z], d.hi[Z]) - Math.max(s.lo[Z], d.lo[Z]) > 0.5 * wide(d, Z); });
    if (i === undefined) continue;
    const s = S(i);
    const grips = hard.filter((k) => { const q = S(k); return !moving.has(k) && Math.abs(q.hi[Y] - s.lo[Y]) < 1 && q.lo[X] > s.lo[X] - 1 && q.hi[X] < s.hi[X] + 1 && q.lo[Z] > s.lo[Z] - 1 && q.hi[Z] < s.hi[Z] + 1; });
    by.set(d, { own: [i], along: grips, lo: s.lo, hi: s.hi, lid: null });
    body.splice(body.indexOf(i), 1);
  }
  if (!by.size) return { fronts, lids };
  const gone = new Set([...by.values()].map((x) => x.lid));
  const drawers = fronts.drawers.map((seen): Drawer => {
    const x = by.get(seen);
    if (!x) return seen;
    const d: Drawer = { ...seen, own: [...seen.own, ...x.own], along: [...seen.along, ...x.along], ...hull([seen, x]) };
    lids.set(d, { seen, lid: x.lid });
    return d;
  });
  return { fronts: { ...fronts, drawers, leaves: fronts.leaves.filter((x) => !gone.has(x)) }, lids };
}

// ───────────────────────── 경첩과 컵 ─────────────────────────

/** 문의 뒷면에 판 컵 자리(그 틀의 좌표): 가운데와 반지름, 남은 두께 */
export interface Cup {
  x: number;
  z: number;
  r: number;
  left: number;
}
export function cupsIn({ q, lo, hi }: Seen): Cup[] {
  const out: Cup[] = [];
  /** 바닥: 뒤를 보는, 두께의 안에 있는 삼각형을 꼭짓점으로 이어 모은 것 */
  const sets: { keys: Set<string>; area: number; box: [number, number, number, number]; y: number }[] = [];
  for (let k = 0; k < q.length; k += 9) {
    const y = q[k + 1]!;
    if (Math.abs(q[k + 4]! - y) > 0.02 || Math.abs(q[k + 7]! - y) > 0.02 || y < lo[Y] + 0.05 || y > hi[Y] - 3) continue;
    const area = Math.abs((q[k + 3]! - q[k]!) * (q[k + 8]! - q[k + 2]!) - (q[k + 5]! - q[k + 2]!) * (q[k + 6]! - q[k]!)) / 2;
    const p = [0, 3, 6].map((o) => [q[k + o]!, q[k + o + 2]!] as const);
    const keys = p.map(([a, b]) => `${Math.round(20 * a)} ${Math.round(20 * b)} ${Math.round(20 * y)}`);
    const met = sets.filter((s) => keys.some((v) => s.keys.has(v)));
    const one = met[0] ?? sets[sets.push({ keys: new Set(), area: 0, box: [Infinity, Infinity, -Infinity, -Infinity], y }) - 1]!;
    for (const s of met.slice(1)) {
      s.keys.forEach((v) => one.keys.add(v));
      one.area += s.area;
      one.box = [Math.min(one.box[0], s.box[0]), Math.min(one.box[1], s.box[1]), Math.max(one.box[2], s.box[2]), Math.max(one.box[3], s.box[3])];
      sets.splice(sets.indexOf(s), 1);
    }
    keys.forEach((v) => one.keys.add(v));
    one.area += area;
    for (const [a, b] of p) one.box = [Math.min(one.box[0], a), Math.min(one.box[1], b), Math.max(one.box[2], a), Math.max(one.box[3], b)];
  }
  for (const { box: [x0, z0, x1, z1], area, y } of sets) {
    const [w, h] = [x1 - x0, z1 - z0];
    if (w >= 24 && w <= 42 && Math.abs(w - h) < 0.05 * w && Math.abs(area - (Math.PI / 4) * w * h) < 0.06 * w * h) {
      const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
      const on: number[] = [];
      for (let k = 0; k < q.length; k += 9) if (Math.min(q[k]!, q[k + 3]!, q[k + 6]!) <= cx && Math.max(q[k]!, q[k + 3]!, q[k + 6]!) >= cx) on.push(k);
      // 뒤로 트였나: 가운데를 지나는 줄에서 살이 바닥에서 끝난다
      if (Math.abs((runsAt(q, on, Y, Z, X, cz + 0.013, cx + 0.017).at(-1) ?? Infinity) - y) < 0.05) out.push({ x: cx, z: cz, r: w / 2, left: y - lo[Y] });
    }
  }
  return out;
}
/** 경첩이 드는 깊이(문의 뒷면에서)와, 팔이 옆판까지 가는 자리의 높이의 절반(컵의 반지름) */
const ARM = 60;
/** 문 하나의 경첩에 걸리는 부품들. over: 겹친 두께, cup이면 경첩을 그리지 않아 컵 자리의 높이로만 본 것. left: 경첩이 문의 앞면까지 남긴 두께(0보다 작으면 앞으로 나옴) */
export interface Snag {
  iron: number;
  part: number;
  over?: number;
  cup?: true;
  left?: number;
}
export function* snagsOf(sight: Sight, x: Leaf, drawers: readonly Drawer[], own: readonly number[], thin: number): Generator<void, Snag[]> {
  const { solids } = sight;
  const out: Snag[] = [];
  const mine = new Set(x.own);
  const rides = new Set(x.along);
  const inner = new Set(drawers.flatMap((d) => d.own));
  const [flat, tall] = x.read === 'up' || x.read === 'down' ? [Z, X] : [X, Z];
  /** 문의 축을 따라 선 판 */
  const stands = (i: number): boolean => wide(sight.of(i), flat) <= THICK && wide(sight.of(i), tall) > 2 * wide(sight.of(i), flat);
  for (const h of x.irons) {
    const s = sight.of(h);
    /** 경첩을 단 판: 그 높이에 선 판 가운데 가장 가까운 것 */
    let [holder, least] = [-1, Infinity];
    for (const i of own) {
      const b = sight.of(i);
      if (mine.has(i) || rides.has(i) || inner.has(i) || !stands(i) || b.lo[tall] > s.hi[tall] || b.hi[tall] < s.lo[tall]) continue;
      const d = Math.max(0, b.lo[flat] - s.hi[flat], s.lo[flat] - b.hi[flat]) + Math.max(0, b.lo[Y] - s.hi[Y]);
      if (d < least) [holder, least] = [i, d];
    }
    for (const i of own) {
      const b = sight.of(i);
      if (![0, 1, 2].every((c) => b.lo[c]! < s.hi[c]! && b.hi[c]! > s.lo[c]!)) continue;
      yield;
      const got = overlap(solids[h]!.tris, solids[i]!.tris);
      if (!got) continue;
      if (mine.has(i)) {
        const left = s.lo[Y] - b.lo[Y];
        if (left < thin - 0.01) out.push({ iron: h, part: i, left });
        // 옆판에 박은 나사와 받침은 걸리는 것이 아니다
      } else if (got.deep > (i === holder ? 5 : 0.5)) out.push({ iron: h, part: i, over: got.deep });
    }
  }
  for (const c of x.own.flatMap((i) => cupsIn(sight.of(i)))) {
    // 경첩을 그렸으면 그것으로 보았다
    if (x.irons.some((h) => { const s = sight.of(h); return s.lo[X] < c.x + c.r && s.hi[X] > c.x - c.r && s.lo[Z] < c.z + c.r && s.hi[Z] > c.z - c.r; })) continue;
    for (const i of own) {
      if (mine.has(i) || rides.has(i) || !solids[i]!.board) continue;
      const b = sight.of(i);
      // 문의 뒤에 가로로 놓인 것만: 세운 판은 경첩을 다는 판이다
      if (stands(i) || b.lo[Y] > x.hi[Y] + ARM || b.hi[Y] <= x.hi[Y] || b.lo[X] > c.x + c.r || b.hi[X] < c.x - c.r) continue;
      const over = Math.min(b.hi[Z], c.z + c.r) - Math.max(b.lo[Z], c.z - c.r);
      if (over > 0.5) out.push({ iron: -1, part: i, over, cup: true });
    }
  }
  return out;
}
