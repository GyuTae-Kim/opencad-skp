/**
 * 625차: 콘센트와 전선 구멍의 셈(순수 셈, DOM 없음) — 판에서 구멍의 자리를 정하고, 그 앞뒤에서 걸리는 부품을 찾고, 뚫을 고리를 낸다. 화면은 holeview.ts, 뚫는 것은 convert/fit.ts(FitAsk.cuts), 기억은 holestore.ts다.
 *
 * - 판의 두 쪽은 가구를 앞에서 본 것이다: 앞을 보는 판(뒤판)은 왼쪽 → 오른쪽과 아래 → 위, 누운 판(상판 · 선반)은 왼쪽 → 오른쪽과 앞 → 뒤, 옆을 보는 판(옆판 · 칸막이)은 앞 → 뒤와 아래 → 위. 자리는 고른 끝에서 구멍의 가운데까지다
 * - 비스듬히 놓인 판은 끝을 말할 수 없어 받지 않는다
 * - 628차: 벽에 맞춰 변이 비스듬하거나 휜 판은, 처음 모형에서 그 판이 놓인 쪽으로 보고 끝은 가장 많이 나온 데다. 자리는 처음 모형의 끝에서 잰 것으로 기억하고, 화면에는 지금의 끝에서 잰 것을 보인다
 * - 628차: 어느 가구에도 들지 않은 판도 고른다. 여러 장에 걸친 상판처럼 누운 판은 밑에 가장 많이 겹친 가구의 앞에서, 필러나 마감판처럼 선 판은 가장 가까운 가구의 앞에서 본다
 * - 걸리는 것: 구멍의 앞이나 뒤 CLEAR 안에 살이 있는 다른 부품. 네모가 아니라 그 자리의 살을 줄을 그어 본다(따낸 자리로 지나가면 걸리지 않는다)
 * - 판의 끝이나 그 판의 다른 구멍 · 홈에 걸치는지는 뚫는 쪽이 보고 까닭을 준다(FitStop)
 * - 일의 양: 구멍마다 상자가 겹치는 부품 × 49 × 그 부품의 삼각형 수
 */
import { boxOfTris } from '../convert/clash';
import type { V3 } from '../convert/remesh';
import { type Frame, runsAt, type Seen, seenIn } from '../convert/unmake';
import type { Model } from './checkjob';
import type { FurnView } from './furnview';
import type { KeptHole } from './holestore';
import type { FitAsk, PlateList } from './protocol';

export type P2 = [number, number];
type Axis = 0 | 1 | 2;
type Box = ReturnType<typeof boxOfTris>;
/** 판 하나: 두께의 축과 그림의 가로 · 세로 축(가구의 틀: 오른쪽 · 뒤 · 위), 그 틀에서의 상자 */
export interface Board {
  a: Axis;
  u: Axis;
  v: Axis;
  lo: V3;
  hi: V3;
}
const ACROSS: Readonly<Record<Axis, readonly [Axis, Axis]>> = { 0: [1, 2], 1: [0, 2], 2: [0, 1] };
/** 구멍의 앞뒤로 비어 있어야 할 거리(mm. 화면에 적는다) */
export const CLEAR = 20;
/** 원과 둥근 귀를 나누는 수(한 바퀴) */
const ROUND = 48;

/** 놓인 판. size: 목록의 긴 쪽 · 짧은 쪽 · 두께. 비스듬하면 null */
export function boardOf({ lo, hi }: Pick<Seen, 'lo' | 'hi'>, size: readonly number[]): Board | null {
  const wide = [0, 1, 2].map((c) => hi[c]! - lo[c]!);
  for (const a of [0, 1, 2] as const) {
    const [u, v] = ACROSS[a];
    if (Math.abs(wide[a]! - size[2]!) > 0.1) continue;
    const [p, q] = [Math.max(wide[u]!, wide[v]!), Math.min(wide[u]!, wide[v]!)];
    if (Math.abs(p - size[0]!) < 0.2 && Math.abs(q - size[1]!) < 0.2) return { a, u, v, lo: [...lo], hi: [...hi] };
  }
  return null;
}
/** 고를 수 있는 판 하나 */
export interface Plank {
  k: number;
  /** 그 판을 보는 가구(model.units의 몇째). loose: 그 가구에 든 것은 아니다 */
  unit: number;
  loose?: true;
  id: string;
  row: number;
  board: Board;
  /** 628차: 처음 모형의 끝보다 밖으로 나간 만큼(깎였으면 0보다 작다): 가로의 처음 · 맞은 끝, 세로의 처음 · 맞은 끝 */
  out: [number, number, number, number];
  /** 같은 판을 가리는 것: 처음 모형의 줄과 가로의 길이 */
  like: [row: number, long: number];
}
/** 이만큼까지는 좌표의 끝자리다(mm) */
const GRAIN = 0.01;
/** 가구에 들지 않은 선 판을 그 앞에서 볼 가구까지의 가장 먼 거리(mm) */
const BESIDE = 300;
/** 구멍을 낼 수 있는 판들과, 비스듬해 고를 수 없는 것의 수 */
export function planksOf(model: Model, list: PlateList, furn: Pick<FurnView, 'aparts' | 'markOf' | 'before'>): { planks: Plank[]; tilted: number } {
  const planks: Plank[] = [];
  let tilted = 0;
  const ids = new Map<string, number>();
  const taken = new Set(model.units.flatMap(({ ask }) => ask.own));
  const first = new Map<number, ReturnType<FurnView['before']>>();
  const was = (k: number): ReturnType<FurnView['before']> => { let x = first.get(k); if (x === undefined) first.set(k, (x = furn.before(model.aparts[k]![0]!, model.base))); return x; };
  const put = (k: number, unit: number, loose: boolean): void => {
    const i = model.aparts[k]![0]!;
    const r = list.rows[furn.aparts[i]!.row]!;
    if (r.bar) return;
    const { sight } = model.units[unit]!;
    const now = sight.of(k);
    const old = was(k);
    const from = old && seenIn(sight.frame, old.tris);
    const seat = from ? boardOf(from, old.size) : boardOf(now, r.size);
    // 곁의 가구와 비스듬히 놓인 것은 그 앞에서 볼 수 없다
    if (loose && !seat) return;
    const own = furn.markOf(i);
    const twin = ids.get(own) ?? 0;
    ids.set(own, twin + 1);
    if (!seat) { tilted++; return; }
    const { a, u, v } = seat;
    const board: Board = { a, u, v, lo: [...now.lo], hi: [...now.hi] };
    const off = (d: number): number => (Math.abs(d) < GRAIN ? 0 : d);
    const out: Plank['out'] = from ? [off(from.lo[u] - now.lo[u]), off(now.hi[u] - from.hi[u]), off(from.lo[v] - now.lo[v]), off(now.hi[v] - from.hi[v])] : [0, 0, 0, 0];
    planks.push({ k, unit, ...(loose ? { loose } : {}), id: twin ? `${own}~${twin}` : own, row: furn.aparts[i]!.row, board, out, like: old ? [old.row, seat.hi[u] - seat.lo[u]] : [-1 - furn.aparts[i]!.row, now.hi[u] - now.lo[u]] });
  };
  // 이름이 같은 것의 몇째는 처음 모형의 차례다: 크기가 바뀌어 목록의 차례가 밀려도 같은 판이다
  const order = (l: readonly number[]): number[] => l.filter((k) => model.solids[k]!.board).map((k) => [was(k)?.at ?? 1e9 + k, k] as const).sort((p, q) => p[0] - q[0]).map((x) => x[1]);
  for (const [unit, { ask }] of model.units.entries()) for (const k of order(ask.own)) put(k, unit, false);
  // 어느 가구에도 들지 않은 판. 일의 양: 그런 판 × 가구의 상자, 겹친 가구에서만 든 부품
  const over = (p: Box, q: Box): number => ([0, 1] as const).reduce<number>((m, c) => m * Math.max(0, Math.min(p[1][c]!, q[1][c]!) - Math.max(p[0][c]!, q[0][c]!)), 1);
  const lone = model.solids.flatMap((s, k): (readonly [number, Box])[] => { const i = model.aparts[k]![0]!; const r = s.board && !taken.has(k) && !model.rooms[k] ? list.rows[furn.aparts[i]!.row] : undefined; if (!r) return []; return [[k, boxOfTris(s.tris)]]; });
  if (lone.length && model.units.length) {
    const at = new Map(lone);
    const boxes = model.units.map(({ ask }) => ask.own.map((j) => boxOfTris(model.solids[j]!.tris)));
    const halls = boxes.map((l): Box => [0, 1].map((e) => [0, 1, 2].map((c) => l.reduce((m, b) => (e ? Math.max(m, b[1][c]!) : Math.min(m, b[0][c]!)), e ? -Infinity : Infinity))) as unknown as Box);
    for (const k of order(lone.map((x) => x[0]))) {
      const b = at.get(k)!;
      let [best, most] = [-1, 0];
      if (Math.abs(b[1][2]! - b[0][2]! - list.rows[furn.aparts[model.aparts[k]![0]!]!.row]!.size[2]) < 0.2) halls.forEach((h, n) => { if (h[0][2]! > b[0][2]! || !over(h, b)) return; const lap = boxes[n]!.reduce((m, o) => (o[0][2]! > b[0][2]! ? m : Math.max(m, over(o, b))), 0); if (lap > most) [best, most] = [n, lap]; });
      if (best < 0) best = halls.reduce((m, h, n): { n: number; gap: number } => { const gap = Math.hypot(...[0, 1, 2].map((c) => Math.max(0, h[0][c]! - b[1][c]!, b[0][c]! - h[1][c]!))); return gap < m.gap ? { n, gap } : m; }, { n: -1, gap: BESIDE }).n;
      if (best >= 0) put(k, best, true);
    }
  }
  return { planks, tilted };
}
/** 그 판. all이면 처음 모형의 같은 줄에서 같은 쪽으로 놓인 것 모두: 한 장만 벽에 맞춰 깎였어도 함께다 */
export function sameOf(planks: readonly Plank[], id: string, all: boolean): Plank[] {
  const one = planks.find((p) => p.id === id);
  if (!one) return [];
  return all ? planks.filter((p) => p === one || (p.like[0] === one.like[0] && p.board.a === one.board.a && Math.abs(p.like[1] - one.like[1]) < 0.2)) : [one];
}
/** 628차: 기억하는 자리(처음 모형의 끝에서) → 지금의 끝에서 */
export const here = (x: KeptHole, { out }: Pick<Plank, 'out'>): KeptHole => ({ ...x, x: x.x === null ? null : x.x + out[x.far[0] ? 1 : 0], y: x.y === null ? null : x.y + out[x.far[1] ? 3 : 2] });
/** 다 넣지 않았거나 맞지 않는 것 */
export type HoleLack = 'size' | 'place' | 'corner';
export function lackOf({ shape, x, y, w, h, r }: KeptHole): HoleLack | null {
  if (!w || (shape !== 'round' && !h)) return 'size';
  if (shape === 'soft' && (!r || r > Math.min(w, h!) / 2 + 1e-6)) return 'corner';
  return x === null || y === null ? 'place' : null;
}
/** 판의 그림(가로 · 세로, 두 처음 끝이 0)에서 구멍의 가운데 */
export const centerOf = ({ x, y, far }: KeptHole, { u, v, lo, hi }: Board): P2 => [far[0] ? hi[u] - lo[u] - x! : x!, far[1] ? hi[v] - lo[v] - y! : y!];
/**
 * 628차: 구멍의 가운데와 같은 줄에서 그 끝까지(가로와 세로 저마다. 가장 많이 나온 데에서 잰 것과 같으면 null). 끝이 비스듬하거나 휘거나 ㄱ자인 판에서는 줄자를 댄 자리의 수가 다르다. 그 자리에 살이 없으면 'bare'
 */
export function aslant(x: KeptHole, { a, u, v, lo, hi }: Board, { q }: Pick<Seen, 'q'>): [number | null, number | null] | 'bare' {
  const [cx, cy] = centerOf(x, { a, u, v, lo, hi });
  const all = Array.from({ length: q.length / 9 }, (_, k) => 9 * k);
  const mid = lo[a] + (hi[a] - lo[a]) * 0.487;
  const [pu, pv] = [lo[u] + cx, lo[v] + cy];
  /** 그 쪽으로 그은 줄에서 가운데(at)가 살 속이면 두 끝까지 */
  const ends = (axis: Axis, cross: Axis, at: number, line: number): [number, number] | null => { const l = runsAt(q, all, axis, a, cross, mid, line + 0.0037); return l.some((p, k) => k % 2 === 0 && p <= at && l[k + 1]! >= at) ? [at - l[0]!, l.at(-1)! - at] : null; };
  const [across, along] = [ends(u, v, pu, pv), ends(v, u, pv, pu)];
  if (!across || !along) return 'bare';
  const told = (l: [number, number], far: boolean, own: number): number | null => { const d = l[far ? 1 : 0]; return Math.abs(d - own) > 0.3 ? d : null; };
  return [told(across, x.far[0], x.x!), told(along, x.far[1], x.y!)];
}
/** 구멍의 고리(가로 · 세로, 반시계)와, 토막마다 든 호의 번호(곧은 변이면 0) */
export function ringOf(x: KeptHole, [cx, cy]: P2): { ring: P2[]; arcs: number[] } {
  if (x.shape === 'round') return { ring: Array.from({ length: ROUND }, (_, k): P2 => { const t = (2 * Math.PI * k) / ROUND; return [cx + (x.w! / 2) * Math.cos(t), cy + (x.w! / 2) * Math.sin(t)]; }), arcs: Array.from({ length: ROUND }, () => 1) };
  const [w, h] = [x.w! / 2, x.h! / 2];
  if (x.shape === 'box') return { ring: [[cx - w, cy - h], [cx + w, cy - h], [cx + w, cy + h], [cx - w, cy + h]], arcs: [0, 0, 0, 0] };
  const r = Math.min(x.r!, w, h);
  const n = ROUND / 4;
  const [ring, arcs]: [P2[], number[]] = [[], []];
  ([[1, -1], [1, 1], [-1, 1], [-1, -1]] as const).forEach(([sx, sy], q) => {
    for (let k = 0; k <= n; k++) {
      const t = (Math.PI / 2) * (q - 1 + k / n);
      const p: P2 = [cx + sx * (w - r) + r * Math.cos(t), cy + sy * (h - r) + r * Math.sin(t)];
      const last = ring.at(-1);
      // 반원인 끝은 두 호가 한 점에서 만난다
      if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < 1e-6) { arcs[arcs.length - 1] = q + 1; continue; }
      ring.push(p);
      arcs.push(k < n ? q + 1 : 0);
    }
  });
  const [a, b] = [ring[0]!, ring.at(-1)!];
  if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6) { ring.pop(); arcs.pop(); }
  return { ring, arcs };
}
/** 그 점이 구멍의 안인가. 가운데에서 잰 것 */
export function insideHole({ shape, w, h, r }: KeptHole, dx: number, dy: number): boolean {
  if (shape === 'round') return Math.hypot(dx, dy) < w! / 2;
  const [p, q] = [Math.abs(dx), Math.abs(dy)];
  if (p >= w! / 2 || q >= h! / 2) return false;
  const c = shape === 'soft' ? Math.min(r!, w! / 2, h! / 2) : 0;
  const [ex, ey] = [p - (w! / 2 - c), q - (h! / 2 - c)];
  return ex <= 0 || ey <= 0 || Math.hypot(ex, ey) < c;
}
/** 뚫을 고리(FitAsk.cuts): 가구의 틀(frame: 오른쪽 · 뒤 · 위)에서 장면의 좌표 × mm로. base: 그 틀의 0이 놓인 장면의 자리 */
export function cutOf(x: KeptHole, board: Board, i: number, frame: Frame, base: readonly number[], mm: number): FitAsk['cuts'][number] {
  const { a, u, v, lo } = board;
  const { ring, arcs } = ringOf(x, centerOf(x, board));
  const world = ([p, q]: P2): V3 => { const at: V3 = [0, 0, 0]; [at[a], at[u], at[v]] = [lo[a], lo[u] + p, lo[v] + q]; return [0, 1, 2].map((c) => base[c]! * mm + frame[0][c]! * at[0] + frame[1][c]! * at[1] + frame[2][c]! * at[2]) as V3; };
  return { i, n: [...frame[a]] as V3, ring: ring.map(world), ...(x.shape === 'round' ? { round: true as const } : { arcs }) };
}
export interface Blocked {
  /** 걸리는 것(부르는 쪽의 번호)과, 판에서 떨어진 거리(닿았으면 0), 축의 처음 쪽(왼쪽 · 앞 · 아래)인가 */
  k: number;
  gap: number;
  near: boolean;
}
/** 구멍의 앞뒤에서 걸리는 것. at: 판의 그림에서 구멍의 가운데 */
export function blocksOf(x: KeptHole, { a, u, v, lo, hi }: Board, at: P2, others: Iterable<readonly [number, Seen]>): Blocked[] {
  const out: Blocked[] = [];
  const [cx, cy] = [lo[u] + at[0], lo[v] + at[1]];
  const [w, h] = [x.w! / 2, (x.shape === 'round' ? x.w! : x.h!) / 2];
  for (const [k, s] of others) {
    if (s.lo[a] > hi[a] + CLEAR || s.hi[a] < lo[a] - CLEAR) continue;
    const [u0, u1, v0, v1] = [Math.max(cx - w, s.lo[u]), Math.min(cx + w, s.hi[u]), Math.max(cy - h, s.lo[v]), Math.min(cy + h, s.hi[v])];
    if (u1 - u0 < 0.05 || v1 - v0 < 0.05) continue;
    const all = Array.from({ length: s.q.length / 9 }, (_, i) => 9 * i);
    let best: Blocked | null = null;
    for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
      // 꼭 가운데와 끝은 삼각형의 변 위일 수 있다
      const [pu, pv] = [u0 + (u1 - u0) * (0.013 + (0.974 * i) / 6), v0 + (v1 - v0) * (0.017 + (0.966 * j) / 6)];
      if (!insideHole(x, pu - cx, pv - cy)) continue;
      const runs = runsAt(s.q, all, a, u, v, pu, pv);
      for (let n = 0; n + 1 < runs.length; n += 2) {
        const [p, q] = [runs[n]!, runs[n + 1]!];
        if (q - p < 0.01) continue;
        const near = (p + q) / 2 < (lo[a] + hi[a]) / 2;
        const gap = near ? lo[a] - q : p - hi[a];
        if (gap < CLEAR && (!best || gap < best.gap)) best = { k, gap: Math.max(0, gap), near };
      }
    }
    if (best) out.push(best);
  }
  return out.sort((p, q) => p.gap - q.gap);
}
