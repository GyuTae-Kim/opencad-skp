/**
 * 625차: 콘센트와 전선 구멍의 셈(순수 셈, DOM 없음) — 판에서 구멍의 자리를 정하고, 그 앞뒤에서 걸리는 부품을 찾고, 뚫을 고리를 낸다. 화면은 holeview.ts, 뚫는 것은 convert/fit.ts(FitAsk.cuts), 기억은 holestore.ts다.
 *
 * - 판의 두 쪽은 가구를 앞에서 본 것이다: 앞을 보는 판(뒤판)은 왼쪽 → 오른쪽과 아래 → 위, 누운 판(상판 · 선반)은 왼쪽 → 오른쪽과 앞 → 뒤, 옆을 보는 판(옆판 · 칸막이)은 앞 → 뒤와 아래 → 위. 자리는 고른 끝에서 구멍의 가운데까지다
 * - 비스듬히 놓인 판은 끝을 말할 수 없어 받지 않는다
 * - 걸리는 것: 구멍의 앞이나 뒤 CLEAR 안에 살이 있는 다른 부품. 네모가 아니라 그 자리의 살을 줄을 그어 본다(따낸 자리로 지나가면 걸리지 않는다)
 * - 판의 끝이나 그 판의 다른 구멍 · 홈에 걸치는지는 뚫는 쪽이 보고 까닭을 준다(FitStop)
 * - 일의 양: 구멍마다 상자가 겹치는 부품 × 49 × 그 부품의 삼각형 수
 */
import type { V3 } from '../convert/remesh';
import { type Frame, runsAt, type Seen } from '../convert/unmake';
import type { KeptHole } from './holestore';
import type { FitAsk } from './protocol';

export type P2 = [number, number];
type Axis = 0 | 1 | 2;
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
/** 다 넣지 않았거나 맞지 않는 것 */
export type HoleLack = 'size' | 'place' | 'corner';
export function lackOf({ shape, x, y, w, h, r }: KeptHole): HoleLack | null {
  if (!w || (shape !== 'round' && !h)) return 'size';
  if (shape === 'soft' && (!r || r > Math.min(w, h!) / 2 + 1e-6)) return 'corner';
  return x === null || y === null ? 'place' : null;
}
/** 판의 그림(가로 · 세로, 두 처음 끝이 0)에서 구멍의 가운데 */
export const centerOf = ({ x, y, far }: KeptHole, { u, v, lo, hi }: Board): P2 => [far[0] ? hi[u] - lo[u] - x! : x!, far[1] ? hi[v] - lo[v] - y! : y!];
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
