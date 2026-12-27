/**
 * 618차: 누운 판을 무엇이 받치나, 가구가 어디를 딛고 서나(순수 셈, DOM 없음) — 만들기 전 점검의 처짐(sag.ts)과 넘어짐(tip.ts)이 쓴다. 좌표는 가구를 앞에서 본 틀(오른쪽 · 뒤 · 위)이다.
 *
 * - 밑에서 받친 것(rest: 다보 · 받침목 · 칸막이 · 옆판의 위), 홈에 든 것(slot), 구멍을 맞춰 옆에 댄 것(pinned), 옆에 닿기만 한 것(touch), 사이가 뜬 옆판(near)을 가른다. 앞의 것이 있으면 뒤의 것은 보지 않는다: 딱 맞게 그린 선반도 다보에 얹혔으면 다보 넷이 받친다
 * - 서랍의 밑판은 통의 밑에 대고 박기도 한다: 위에서 그 서랍의 판이 닿은 데가 받침이다(hung). 몸통의 판에서는 위에 선 것이 받치지 않는다
 * - 뒤와 앞은 홈에 들었거나 구멍을 맞췄거나 밑에서 받친 때만 받침이다. 뒤판에 닿기만 한 것은 세지 않고 그렇다고 준다(shy)
 * - 판을 따라 붙인 좁은 것(앞 띠, 밑에 댄 보)은 받침이 아니라 판을 뻣뻣하게 하는 것이다(ribs). 뒤판에 댄 받침목은 받침이다
 * - 받침의 자리는 받치는 것의 안쪽 끝이다. 가운데의 칸막이는 그 가운데다
 * - 문과 서랍은 아무것도 받치지 않는다. 서랍의 판은 그 서랍의 것만 받친다. 바닥에도 다른 것에도 닿지 않고 매달린 것은 받치지 않는다
 * - 일의 양: 누운 판의 수 × 상자가 닿는 부품의 삼각형 수
 */
import type { Fronts, Sight } from './clash';
import type { Hold } from './sag';
import type { V3 } from './remesh';
import { cellsOf, runsAt, seenIn } from './unmake';

export type Why = 'slot' | 'rest' | 'pinned' | 'hung' | 'touch' | 'near';
export type Edge = 'left' | 'right' | 'back' | 'front' | 'mid';
export interface Bear {
  edge: Edge;
  why: Why;
  /** 받치는 것들(solids의 번호) */
  by: number[];
  hold: Hold;
}
/** 판을 따라 붙은 것: 판의 앞에서의 자리와 두 끝, 폭과 높이, 판의 가운데에서 그 가운데까지의 높이 */
export interface Band {
  by: number;
  y: number;
  x0: number;
  x1: number;
  wide: number;
  tall: number;
  off: number;
}
export interface Lying {
  k: number;
  /** 서랍의 몇째의 판인가(아니면 −1) */
  drawer: number;
  /** 가로 · 앞뒤 · 두께와 왼쪽 앞 아래의 귀 */
  size: V3;
  lo: V3;
  bears: Bear[];
  bands: Band[];
  /** 뒤나 앞에 닿기만 해 받침으로 보지 않은 것이 있다 */
  shy: boolean;
  /** 살이 네모의 이만큼이다: 따내거나 뚫은 데가 있으면 1보다 작다 */
  full: number;
}
type Rect = [x0: number, x1: number, y0: number, y1: number];
type Seen = ReturnType<Sight['of']>;
/** 맞닿은 것으로 볼 틈, 밑에서 받친 것으로 볼 틈, 떠 있어도 옆판에 얹힌 것으로 볼 틈(mm) */
const [CLOSE, UNDER, NEAR] = [0.4, 1, 10];
/** 누운 판으로 볼 가장 두꺼운 것과 가장 좁은 폭, 작은 받침으로 볼 크기, 띠로 볼 가장 두껍고 높은 것(mm) */
const [THICK, NARROW, SMALL, SLIM, TALL] = [80, 150, 60, 60, 200];
const [X, Y, Z] = [0, 1, 2] as const;
type Axis = 0 | 1 | 2;

/** 삼각형을 네모로 자른 것의 상자와 넓이 */
function clipped(t: [number, number][], r: Rect): { box: Rect; area: number; mid: [number, number] } | null {
  let l = t;
  for (const [c, v, s] of [[0, r[0], 1], [0, r[1], -1], [1, r[2], 1], [1, r[3], -1]] as const) {
    const at = (p: [number, number]): number => s * (p[c] - v);
    l = l.flatMap((p, i) => { const q = l[(i + 1) % l.length]!; const [a, b] = [at(p), at(q)]; const cut: [number, number][] = a * b < 0 ? [[p[0] + ((q[0] - p[0]) * a) / (a - b), p[1] + ((q[1] - p[1]) * a) / (a - b)]] : []; return [...(a >= 0 ? [p] : []), ...cut]; });
    if (l.length < 3) return null;
  }
  const area = Math.abs(l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  const [xs, ys] = [l.map((p) => p[0]), l.map((p) => p[1])];
  const span = (v: number[]): [number, number] => [v.reduce((m, x) => Math.min(m, x), Infinity), v.reduce((m, x) => Math.max(m, x), -Infinity)];
  // 네모의 대각선 위에 놓이지 않게 가운데에서 조금 비킨다
  const mid = ([0, 1] as const).map((c) => l.reduce((m, p, i) => m + p[c] * (1 + 0.07 * (i % 3)), 0) / l.reduce((m, _, i) => m + 1 + 0.07 * (i % 3), 0)) as [number, number];
  return area > 1e-6 ? { box: [...span(xs), ...span(ys)], area, mid } : null;
}
/** 부품이 축 a를 따라 그쪽(sign)을 보는 면 가운데 자리 lo ~ hi에 있고 네모 r에 든 데. 나머지 두 축의 상자. 앞뒤가 뒤집힌 면이 있으므로 어느 쪽에 살이 있는지로 가른다 */
function facing(s: Seen, a: Axis, sign: 1 | -1, lo: number, hi: number, r: Rect): { box: Rect; area: number } | null {
  const [b, c] = a === X ? [Y, Z] : a === Y ? [X, Z] : [X, Y];
  let out: { box: Rect; area: number } | null = null;
  const { q } = s;
  let every: number[] | null = null;
  for (let k = 0; k < q.length; k += 9) {
    const at = q[k + a]!;
    if (at < lo || at > hi || Math.abs(q[k + 3 + a]! - at) > 0.02 || Math.abs(q[k + 6 + a]! - at) > 0.02) continue;
    const got = clipped([0, 3, 6].map((o): [number, number] => [q[k + o + b]!, q[k + o + c]!]), r);
    if (!got) continue;
    every ??= Array.from({ length: q.length / 9 }, (_, i) => 9 * i);
    // 그 자리를 지나는 줄의 살이 이 면에서 끝나나(sign이 +면 위 끝, −면 아래 끝)
    const runs = runsAt(q, every, a, b, c, got.mid[0], got.mid[1]);
    if (!runs.some((v, i) => i % 2 === +(sign > 0) && Math.abs(v - at) < 0.05)) continue;
    out = out ? { box: [Math.min(out.box[0], got.box[0]), Math.max(out.box[1], got.box[1]), Math.min(out.box[2], got.box[2]), Math.max(out.box[3], got.box[3])], area: out.area + got.area } : got;
  }
  return out;
}
const wide = (s: Pick<Seen, 'lo' | 'hi'>, a: Axis): number => s.hi[a] - s.lo[a];
const PLAIN = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as [V3, V3, V3];
/**
 * 623차: 면의 앞뒤를 고르지 않고 부피와 무게중심을 바르게. 이웃한 삼각형은 함께 쓰는 변을 서로 거꾸로 돌아야 하므로, 하나에서 이어 가며 뒤집힌 것을 바로 센다. 변마다 삼각형이 둘이 아니면(닫히지 않았거나 겹침) null.
 * 전에는 컵 자리의 바닥만 뒤집힌 문에서 자리의 부피를 빼지 않고 더해, 3%까지 무겁게 셌다. 떨어진 껍데기는 다른 것의 속에 들었으면 빈 데다. 일의 양: 삼각형의 수, 껍데기가 여럿이면 껍데기 × 삼각형
 */
function shellMass(t: Float64Array): { volume: number; at: V3 } | null {
  const n = t.length / 9;
  const ids = new Map<string, number>();
  const at = (k: number): number => { const key = `${Math.round(t[k]! * 1e3)} ${Math.round(t[k + 1]! * 1e3)} ${Math.round(t[k + 2]! * 1e3)}`; let i = ids.get(key); if (i === undefined) ids.set(key, (i = ids.size)); return i; };
  const corner = Int32Array.from({ length: 3 * n }, (_, i) => at(3 * i));
  const flat = (f: number): boolean => { const [a, b, c] = [corner[3 * f]!, corner[3 * f + 1]!, corner[3 * f + 2]!]; return a === b || b === c || a === c; };
  /** 변 → 거기 닿은 삼각형과 도는 쪽 */
  const edges = new Map<number, number[]>();
  for (let f = 0; f < n; f++) if (!flat(f)) for (let e = 0; e < 3; e++) {
    const [a, b] = [corner[3 * f + e]!, corner[3 * f + ((e + 1) % 3)]!];
    const key = Math.min(a, b) * ids.size + Math.max(a, b);
    const l = edges.get(key);
    const me = 2 * f + +(a < b);
    if (l) l.push(me); else edges.set(key, [me]);
  }
  for (const l of edges.values()) if (l.length !== 2) return null;
  const [side, shell] = [new Int8Array(n), new Int32Array(n).fill(-1)];
  const next = Array.from({ length: n }, (): number[] => []);
  for (const [p, q] of edges.values() as Iterable<[number, number]>) { const same = (p & 1) === (q & 1) ? 1 : 0; next[p >> 1]!.push(2 * (q >> 1) + same); next[q >> 1]!.push(2 * (p >> 1) + same); }
  const sums: { v: number; m: V3; list: number[] }[] = [];
  const o = [t[0]!, t[1]!, t[2]!];
  for (let from = 0; from < n; from++) {
    if (shell[from]! >= 0 || flat(from)) continue;
    const one = { v: 0, m: [0, 0, 0] as V3, list: [from] };
    [shell[from], side[from]] = [sums.length, 1];
    for (const f of one.list) {
      const [a, b, c] = [0, 3, 6].map((e) => [0, 1, 2].map((i) => t[9 * f + e + i]! - o[i]!)) as [number[], number[], number[]];
      const v = (side[f]! * (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) + a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!))) / 6;
      one.v += v;
      for (let i = 0; i < 3; i++) one.m[i]! += (v * (a[i]! + b[i]! + c[i]!)) / 4;
      for (const x of next[f]!) {
        const [g, want] = [x >> 1, x & 1 ? 0 - side[f]! : side[f]!];
        if (shell[g]! < 0) { [shell[g], side[g]] = [sums.length, want]; one.list.push(g); } else if (side[g] !== want) return null;
      }
    }
    sums.push(one);
  }
  if (!sums.length) return null;
  let volume = 0;
  const mid: V3 = [0, 0, 0];
  for (const x of sums) {
    // 껍데기의 한 점에서 위로 그은 줄이 다른 껍데기들을 몇 번 지나나
    const k = 9 * x.list[0]!;
    const p = [0, 1, 2].map((c) => 0.41 * t[k + c]! + 0.33 * t[k + 3 + c]! + 0.26 * t[k + 6 + c]!);
    let deep = 0;
    for (const y of sums) if (y !== x) deep += +(runsAt(t, y.list.map((f) => 9 * f), Z, X, Y, p[0]!, p[1]!).filter((z) => z > p[2]!).length % 2 === 1);
    const s = Math.sign(x.v) * (deep % 2 ? -1 : 1);
    volume += s * x.v;
    for (let i = 0; i < 3; i++) mid[i]! += s * x.m[i]!;
  }
  return volume > 0 ? { volume, at: mid.map((v, i) => v / volume + o[i]!) as V3 } : null;
}
/** 닫힌 입체의 부피와 무게중심. 닫히지 않은 것은 면으로 셈한 것과 위에서 내린 줄마다의 살로 셈한 것을 견줘, 다르면 살의 것을 쓴다 */
export function massOf(t: Float64Array): { volume: number; at: V3 } {
  const whole = shellMass(t);
  if (whole) return whole;
  let volume = 0;
  const at: V3 = [0, 0, 0];
  const o = [t[0]!, t[1]!, t[2]!];
  for (let k = 0; k < t.length; k += 9) {
    const [a, b, c] = [0, 3, 6].map((e) => [0, 1, 2].map((i) => t[k + e + i]! - o[i]!)) as [number[], number[], number[]];
    const v = (a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) + a[1]! * (b[2]! * c[0]! - b[0]! * c[2]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!)) / 6;
    volume += v;
    for (let i = 0; i < 3; i++) at[i]! += (v * (a[i]! + b[i]! + c[i]!)) / 4;
  }
  const s = seenIn(PLAIN, t);
  const every = Array.from({ length: t.length / 9 }, (_, i) => 9 * i);
  let sum = 0;
  const mid: V3 = [0, 0, 0];
  // 줄은 칸의 한가운데에서 조금 비켜 긋지만 살은 칸에 고르게 있다
  const cells = (c: 0 | 1): [line: number, mid: number, wide: number][] => { let from = s.lo[c]!; return cellsOf(from, s.hi[c]!, [s.cuts[c]!], !s.square, c ? 0.4219 : undefined).map(([at, w]) => { from += w; return [at, from - w / 2, w]; }); };
  const ys = cells(1);
  for (const [x, cx, w] of cells(0)) for (const [y, cy, d] of ys) {
    const r = runsAt(s.q, every, Z, X, Y, x, y);
    for (let i = 0; i + 1 < r.length; i += 2) { const v = w * d * (r[i + 1]! - r[i]!); sum += v; [cx, cy, (r[i]! + r[i + 1]!) / 2].forEach((p, c) => (mid[c]! += v * p)); }
  }
  const own = { volume: Math.abs(volume), at: at.map((v, i) => (volume ? v / volume : 0) + o[i]!) as V3 };
  if (!sum) return own;
  const seen = mid.map((v) => v / sum) as V3;
  // 뒤집힌 면이 있어도 부피는 우연히 맞을 수 있다: 가운데도 견준다
  const off = own.at.some((v, c) => Math.abs(v - seen[c]!) > 0.02 * (s.hi[c]! - s.lo[c]!) + 0.05);
  return off || Math.abs(own.volume - sum) > 0.03 * sum ? { volume: sum, at: seen } : own;
}

/** joined: 두 부품이 홈에 들었거나(groove) 구멍을 맞춘 자리(pins)가 있나. floor: 가구가 딛은 높이 */
export function* lyingIn(sight: Sight, own: readonly number[], hard: readonly number[], fronts: Pick<Fronts, 'leaves' | 'drawers'>, floor: number, joined: (a: number, b: number) => { groove: boolean; pins: boolean }): Generator<void, Lying[]> {
  const S = (i: number): Seen => sight.of(i);
  const doors = new Set(fronts.leaves.flatMap((x) => [...x.own, ...x.along]));
  const box = new Map(fronts.drawers.flatMap((x, d) => [...x.own, ...x.along].map((i) => [i, d] as const)));
  const all = [...own, ...hard].filter((i) => !doors.has(i));
  const near = (a: Seen, b: Seen, by: number): boolean => ([X, Y, Z] as const).every((c) => a.lo[c] < b.hi[c] + by && a.hi[c] > b.lo[c] - by);
  /** 매달린 것이 아니라 딛고 선 것인가: 바닥이나 다른 것의 위에 있거나, 세운 판의 옆에 붙었다 */
  const stands = (i: number, but: number): boolean => {
    const s = S(i);
    if (s.lo[Z] <= floor + 20) return true;
    return all.some((j) => {
      if (j === i || j === but || box.get(j) !== box.get(i) || !near(s, S(j), UNDER)) return false;
      const t = S(j);
      if (Math.abs(t.hi[Z] - s.lo[Z]) < UNDER && facing(t, Z, 1, s.lo[Z] - UNDER, s.lo[Z] + CLOSE, [s.lo[X], s.hi[X], s.lo[Y], s.hi[Y]])) return true;
      return wide(t, Z) > wide(s, Z) && ([X, Y] as const).some((c) => t.lo[c] < s.hi[c] + CLOSE && t.hi[c] > s.lo[c] - CLOSE && (t.hi[c] < s.lo[c] + CLOSE + wide(s, c) / 2 || t.lo[c] > s.hi[c] - CLOSE - wide(s, c) / 2));
    });
  };
  const out: Lying[] = [];
  for (const k of own) {
    const s = S(k);
    const [L, D, T] = ([X, Y, Z] as const).map((c) => wide(s, c)) as V3;
    if (doors.has(k) || !sight.solids[k]!.board || T > THICK || Math.min(L, D) < NARROW || T > 0.25 * Math.min(L, D)) continue;
    const { volume } = massOf(s.q);
    // 기운 판은 상자가 두께보다 높다
    const top = facing(s, Z, 1, s.hi[Z] - 0.05, s.hi[Z] + 0.05, [s.lo[X], s.hi[X], s.lo[Y], s.hi[Y]]);
    if (!top || top.area < 0.3 * L * D) continue;
    yield;
    const drawer = box.get(k) ?? -1;
    const [bears, bands]: [Bear[], Band[]] = [[], []];
    let shy = false;
    const local = (r: Rect): Rect => [r[0] - s.lo[X], r[1] - s.lo[X], r[2] - s.lo[Y], r[3] - s.lo[Y]];
    const flat: Rect = [s.lo[X], s.hi[X], s.lo[Y], s.hi[Y]];
    const others = all.filter((i) => i !== k && (box.get(i) ?? -1) === drawer && near(s, S(i), NEAR));
    /** 뒤판처럼 벽을 따라 선 것에 닿았나 */
    const backed = (p: Seen): boolean => all.some((j) => { const b = S(j); return b !== p && wide(b, Y) < 0.25 * wide(b, X) && wide(b, Z) > TALL && Math.abs(b.lo[Y] - p.hi[Y]) < UNDER && Math.min(b.hi[X], p.hi[X]) - Math.max(b.lo[X], p.lo[X]) > 0.5 * wide(p, X); });
    const strip = (p: Seen, r: Rect): boolean => r[1] - r[0] >= 0.85 * L && wide(p, Y) <= SLIM && wide(p, Z) <= TALL && p.lo[Z] > floor + 20 && !backed(p);
    const band = (i: number, p: Seen, r: Rect): void => void bands.push({ by: i, y: Math.max(0, Math.min(D, (p.lo[Y] + p.hi[Y]) / 2 - s.lo[Y])), x0: r[0], x1: r[1], wide: wide(p, Y), tall: wide(p, Z), off: Math.abs((p.lo[Z] + p.hi[Z]) / 2 - (s.lo[Z] + s.hi[Z]) / 2) });
    for (const i of others) {
      const p = S(i);
      const small = Math.max(wide(p, X), wide(p, Y)) <= SMALL;
      // ── 밑에서 ──
      let r = facing(p, Z, 1, s.lo[Z] - UNDER, s.lo[Z] + CLOSE, flat)?.box ?? null;
      // 둥근 다보나 받침쇠는 평평한 윗면이 없다
      if (!r && small && p.hi[Z] > s.lo[Z] - UNDER && p.hi[Z] < s.lo[Z] + UNDER) r = [Math.max(p.lo[X], s.lo[X]), Math.min(p.hi[X], s.hi[X]), Math.max(p.lo[Y], s.lo[Y]), Math.min(p.hi[Y], s.hi[Y])];
      if (r && r[1] - r[0] > 0.2 && r[3] - r[2] > 0.2) {
        const q = local(r);
        const [w, d] = [q[1] - q[0], q[3] - q[2]];
        if (strip(p, q)) { band(i, p, q); continue; }
        /** 홈: 위에도 닿는다 */
        const slot = !!facing(p, Z, -1, s.hi[Z] - CLOSE, s.hi[Z] + 1.5, flat);
        if (!slot && !stands(i, k)) continue;
        const why: Why = slot ? 'slot' : 'rest';
        const mark = slot ? {} : { loose: true as const };
        const inner = (a: number, b: number, long: number): number => ((a + b) / 2 < 0.2 * long ? b : (a + b) / 2 > 0.8 * long ? a : (a + b) / 2);
        const [cx, cy] = [(q[0] + q[1]) / 2, (q[2] + q[3]) / 2];
        const sideways: Edge = cx < 0.2 * L ? 'left' : cx > 0.8 * L ? 'right' : 'mid';
        if (w > 0.6 * L && d > 0.6 * D) bears.push({ edge: 'mid', why, by: [i], hold: { x0: q[0], x1: q[1], y0: q[2], y1: q[3], ...mark } });
        else if (w > 0.5 * L && w > 2 * d) { const y = inner(q[2], q[3], D); bears.push({ edge: cy < 0.2 * D ? 'front' : cy > 0.8 * D ? 'back' : 'mid', why, by: [i], hold: { x0: q[0], x1: q[1], y0: y, y1: y, ...mark } }); }
        else { const x = inner(q[0], q[1], L); bears.push({ edge: sideways, why, by: [i], hold: { x0: x, x1: x, ...(d > SMALL ? { y0: q[2], y1: q[3] } : { y0: cy, y1: cy }), ...mark } }); }
        continue;
      }
      // ── 위에서: 통의 밑에 박은 서랍 밑판 ──
      const top_ = drawer < 0 ? null : (facing(p, Z, -1, s.hi[Z] - CLOSE, s.hi[Z] + CLOSE, flat)?.box ?? null);
      if (top_) {
        const q = local(top_);
        const [w, d] = [q[1] - q[0], q[3] - q[2]];
        const wideX = w > d;
        const [cx, cy] = [(q[0] + q[1]) / 2, (q[2] + q[3]) / 2];
        // 625차: 가운데에 선 속 칸막이는 바닥판에 얹힌 것이지 받치는 것이 아니다. 전에는 거기서도 받친다고 보아 처짐이 몇 분의 1로 나왔다
        if (wideX ? cy > 0.2 * D && cy < 0.8 * D : cx > 0.2 * L && cx < 0.8 * L) continue;
        // 박은 자리의 안쪽 끝
        const v = wideX ? (cy < D / 2 ? q[3] : q[2]) : cx < L / 2 ? q[1] : q[0];
        bears.push({ edge: wideX ? (cy < D / 2 ? 'front' : 'back') : cx < L / 2 ? 'left' : 'right', why: 'hung', by: [i], hold: wideX ? { x0: q[0], x1: q[1], y0: v, y1: v } : { x0: v, x1: v, y0: q[2], y1: q[3] } });
        continue;
      }
      // ── 옆에서 ──
      for (const [a, sign, edge] of [[X, 1, 'left'], [X, -1, 'right'], [Y, -1, 'back'], [Y, 1, 'front']] as const) {
        const end = sign > 0 ? s.lo[a] : s.hi[a];
        const other = a === X ? Y : X;
        const f = facing(p, a, sign, end - (sign > 0 ? NEAR : CLOSE), end + (sign > 0 ? CLOSE : NEAR), [s.lo[other], s.hi[other], s.lo[Z], s.hi[Z]]);
        const run = f ? f.box[1] - f.box[0] : 0;
        if (!f || f.box[3] - f.box[2] < 0.4 * T || run < 0.2 * wide(s, other)) continue;
        const gap = sign > 0 ? end - p.hi[a] : p.lo[a] - end;
        const met = !!facing(p, a, sign, end - CLOSE, end + CLOSE, [s.lo[other], s.hi[other], s.lo[Z], s.hi[Z]]);
        const { groove, pins } = joined(k, i);
        const q: Rect = a === X ? [sign > 0 ? 0 : L, sign > 0 ? 0 : L, f.box[0] - s.lo[Y], f.box[1] - s.lo[Y]] : [f.box[0] - s.lo[X], f.box[1] - s.lo[X], sign > 0 ? 0 : D, sign > 0 ? 0 : D];
        const hold: Hold = { x0: q[0], x1: q[1], y0: q[2], y1: q[3] };
        if (a === Y && strip(p, local([p.lo[X], p.hi[X], 0, 0]))) { if (met) band(i, p, local([Math.max(p.lo[X], s.lo[X]), Math.min(p.hi[X], s.hi[X]), 0, 0])); continue; }
        if (met && (groove || pins)) bears.push({ edge, why: groove ? 'slot' : 'pinned', by: [i], hold });
        else if (a === X && sight.solids[i]!.board && wide(p, Z) > 2 * T) bears.push({ edge, why: met ? 'touch' : 'near', by: [i], hold: { ...hold, ...(met ? {} : { loose: true as const }) } });
        else if (a === Y && met && gap < CLOSE) shy = true;
      }
    }
    // 끝마다 앞선 것만: 홈, 밑에서 받친 것, 구멍을 맞춘 것, 닿은 것, 뜬 것
    const kept = (['left', 'right', 'back', 'front', 'mid'] as const).flatMap((edge) => { const l = bears.filter((b) => b.edge === edge); const best = (['slot', 'pinned', 'hung', 'rest', 'touch', 'near'] as const).find((w) => l.some((b) => b.why === w)); return l.filter((b) => b.why === best || (b.why === 'rest' && best === 'pinned')); });
    // 이미 받친 줄에 붙은 띠는 더하는 것이 없다
    const free = bands.filter((b) => !kept.some(({ hold: h }) => h.y0 === h.y1 && Math.abs(h.y0 - b.y) < SLIM && h.x1 - h.x0 > 0.8 * L));
    out.push({ k, drawer, size: [L, D, T], lo: [...s.lo] as V3, bears: kept, bands: free, shy, full: Math.min(1, volume / (L * D * T)) });
  }
  return out;
}

/** 바닥에 닿은 점들의 볼록한 둘레(틀의 가로 · 앞뒤, 반시계). 판도 다리도 없으면 빈 목록 */
export function footOf(sight: Sight, all: readonly number[], floor: number): [number, number][] {
  const pts: [number, number][] = [];
  for (const i of all) { const { q } = sight.of(i); for (let k = 0; k < q.length; k += 3) if (q[k + 2]! <= floor + UNDER) pts.push([q[k]!, q[k + 1]!]); }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (l: readonly [number, number][]): [number, number][] => { const h: [number, number][] = []; for (const p of l) { while (h.length > 1) { const [a, b] = [h.at(-2)!, h.at(-1)!]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break; h.pop(); } h.push(p); } return h.slice(0, -1); };
  return pts.length < 3 ? [] : [...half(pts), ...half([...pts].reverse())];
}
