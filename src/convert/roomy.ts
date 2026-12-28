/**
 * 630차: 칸 안의 가장 큰 빈 네모(순수 셈, DOM 없음) — 앞에서 곧게 밀어 넣을 수 있는 자리를 찾고, 변마다 무엇이 막는지와 벽에 뚫린 구멍의 넓이를 잰다. 가전이 들어가는지는 app/nichejob.ts, 화면은 app/nicheview.ts다.
 *
 * - 빈 네모: 앞(y = front)에서 뒤로 곧게 간 네모 가운데 어느 면도 속에 들지 않는 것. 그래서 폭 · 높이 · 깊이는 가장 좁은 데의 것이다: 앞 틀 · 가로대 · 경첩 받침 · 걸레받이 · 기운 옆판이 들어온 만큼이 저절로 빠진다. 몇 줄을 그어 재지 않으므로 다보 구멍이나 판의 틈으로 새지 않는다
 * - 걸린 삼각형 하나는 왼쪽 · 오른쪽 · 아래 · 위 · 뒤 가운데 한 쪽을 줄여야 비킨다. 다섯 갈래를 모자람이 적은 것부터, 같으면 큰 것부터 보므로 처음 나온 답이 가장 낫다(줄일수록 나빠지기만 한다). 기운 면은 지금 네모에 든 만큼으로 줄인다: 답이 조금 작을 수는 있어도 막힌 것을 비었다고 하지는 않는다
 * - need를 주면 그만큼 들어가는 네모를 찾는다. 없으면 모자란 길이의 합이 가장 적은 네모다
 * - 일의 양: 본 네모의 수 × 칸 둘레의 삼각형. 걸린 것 가운데 가장 많이 줄여야 하는 것부터 갈라, 네모난 판으로 두른 칸이면 네모 몇 개에서 끝난다
 */
import type { V3 } from './remesh';
import type { Seen } from './unmake';

const [X, Y, Z] = [0, 1, 2] as const;
/** 좌표의 끝자리로 볼 거리와, 칸으로 볼 가장 좁은 폭(mm) */
const [EPS, LEAST] = [0.05, 50];
/** 다섯 변: 왼쪽 · 오른쪽 · 아래 · 위 · 뒤 */
export const FACES = ['left', 'right', 'low', 'top', 'back'] as const;
export type Face = (typeof FACES)[number];
export interface Room {
  lo: V3;
  hi: V3;
  /** 변마다 막은 것(준 목록의 번호). 살필 데의 끝까지 비었으면 null */
  by: Record<Face, number | null>;
}
export interface Obstacle {
  id: number;
  seen: Pick<Seen, 'q' | 'lo' | 'hi'>;
}
interface Tri {
  id: number;
  p: readonly number[];
  lo: V3;
  hi: V3;
}
/** 상자와 겹치는 삼각형들 */
export function trisIn(l: readonly Obstacle[], lo: V3, hi: V3): Tri[] {
  const out: Tri[] = [];
  for (const { id, seen: { q, lo: a, hi: b } } of l) {
    if ([X, Y, Z].some((c) => a[c] > hi[c] - EPS || b[c] < lo[c] + EPS)) continue;
    for (let k = 0; k < q.length; k += 9) {
      const [m, n] = [[0, 0, 0], [0, 0, 0]] as [V3, V3];
      for (const c of [X, Y, Z]) { m[c] = Math.min(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!); n[c] = Math.max(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!); }
      if ([X, Y, Z].every((c) => m[c] < hi[c] - EPS && n[c] > lo[c] + EPS)) out.push({ id, p: Array.from(q.subarray(k, k + 9)), lo: m, hi: n });
    }
  }
  return out;
}
/** 네모의 속에 든 삼각형의 자락. 들지 않으면 null */
export function within(t: Tri, lo: V3, hi: V3): [V3, V3] | null {
  for (const c of [X, Y, Z]) if (t.lo[c] >= hi[c] - EPS || t.hi[c] <= lo[c] + EPS) return null;
  if ([X, Y, Z].every((c) => t.lo[c] >= lo[c] && t.hi[c] <= hi[c])) return [t.lo, t.hi];
  let l: number[][] = [t.p.slice(0, 3), t.p.slice(3, 6), t.p.slice(6, 9)] as number[][];
  for (const c of [X, Y, Z]) for (const [at, way] of [[lo[c] + EPS, 1], [hi[c] - EPS, -1]] as const) {
    const next: number[][] = [];
    for (let k = 0; k < l.length; k++) {
      const [p, r] = [l[k]!, l[(k + 1) % l.length]!];
      const [s, u] = [way * (p[c]! - at), way * (r[c]! - at)];
      if (s >= 0) next.push(p);
      if (s * u < 0) next.push(p.map((v, m) => v + ((r[m]! - v) * s) / (s - u)));
    }
    l = next;
    if (!l.length) return null;
  }
  const [a, b] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]] as [V3, V3];
  for (const p of l) for (const c of [X, Y, Z]) { a[c] = Math.min(a[c], p[c]!); b[c] = Math.max(b[c], p[c]!); }
  return [a, b];
}
export interface RoomAsk {
  /** 살필 데. y의 처음부터 뒤까지 비어야 한다 */
  lo: V3;
  hi: V3;
  /** 깊이를 재는 앞(이보다 앞은 비어 있기만 하면 된다) */
  front: number;
  need?: V3 | null;
  /** 반드시 품을 자리(위에서 본 가로와 높이) */
  keep?: readonly [x: number, z: number] | null;
}
/** 가장 큰(need가 있으면 가장 덜 모자란) 빈 네모. 폭 · 높이 · 깊이가 모두 LEAST보다 넓은 것이 없으면 null */
export function* roomIn(all: readonly Obstacle[], { lo, hi, front, need = null, keep = null }: RoomAsk): Generator<void, Room | null> {
  const tris = trisIn(all, lo, hi);
  interface Node { b: [x0: number, x1: number, z0: number, z1: number, y1: number]; by: (number | null)[]; short: number; big: number }
  const made = (b: Node['b'], by: Node['by']): Node | null => {
    const [w, h, d] = [b[1] - b[0], b[3] - b[2], b[4] - front];
    if (Math.min(w, h, d) < LEAST || (keep && (keep[0] < b[0] || keep[0] > b[1] || keep[1] < b[2] || keep[1] > b[3]))) return null;
    return { b, by, short: need ? Math.max(0, need[0] - w) + Math.max(0, need[1] - d) + Math.max(0, need[2] - h) : 0, big: w * h * d };
  };
  const better = (p: Node, q: Node): boolean => p.short < q.short - 1e-6 || (p.short < q.short + 1e-6 && p.big > q.big);
  const heap: Node[] = [];
  const push = (n: Node): void => { heap.push(n); for (let k = heap.length - 1; k > 0;) { const up = (k - 1) >> 1; if (!better(heap[k]!, heap[up]!)) break; [heap[k], heap[up]] = [heap[up]!, heap[k]!]; k = up; } };
  const pop = (): Node => { const top = heap[0]!; const last = heap.pop()!; if (heap.length) { heap[0] = last; for (let k = 0;;) { let m = k; for (const c of [2 * k + 1, 2 * k + 2]) if (c < heap.length && better(heap[c]!, heap[m]!)) m = c; if (m === k) break; [heap[k], heap[m]] = [heap[m]!, heap[k]!]; k = m; } } return top; };
  const first = made([lo[X], hi[X], lo[Z], hi[Z], hi[Y]], [null, null, null, null, null]);
  if (first) push(first);
  const seen = new Set<string>();
  let work = 0;
  while (heap.length) {
    const n = pop();
    const [x0, x1, z0, z1, y1] = n.b;
    if (++work % 8 === 0) yield;
    const [a, b]: [V3, V3] = [[x0, lo[Y], z0], [x1, y1, z1]];
    /** 가르면 가장 많이 나빠지는 것 */
    let worst: { kids: Node[]; best: Node | null } | null = null;
    for (const t of tris) {
      const got = within(t, a, b);
      if (!got) continue;
      const [p, q] = got;
      const cut = (k: number, v: number): Node | null => { const c = [...n.b] as Node['b']; c[k] = v; const by = [...n.by]; by[k] = t.id; return made(c, by); };
      const kids = [cut(0, q[X]), cut(1, p[X]), cut(2, q[Z]), cut(3, p[Z]), p[Y] > front ? cut(4, p[Y]) : null].filter((v): v is Node => !!v);
      const best = kids.reduce<Node | null>((m, v) => (!m || better(v, m) ? v : m), null);
      if (!worst || (worst.best && (!best || better(worst.best, best)))) worst = { kids, best };
      if (!best) break;
    }
    if (!worst) return { lo: [x0, front, z0], hi: [x1, y1, z1], by: Object.fromEntries(FACES.map((f, k) => [f, n.by[k]!])) as Room['by'] };
    for (const v of worst.kids) { const key = v.b.map((x) => x.toFixed(2)).join(); if (!seen.has(key)) { seen.add(key); push(v); } }
  }
  return null;
}

/**
 * 네모의 한 변 너머 deep까지에 막은 것이 없는 넓이(mm²)와 그 변의 넓이. 막은 것들을 그 변에 비춘 그림자를 합쳐 뺀다: 둥글거나 비스듬한 구멍도 꼭 맞는다
 * 일의 양: 꼭짓점이 놓인 줄의 수 × 그 둘레의 삼각형
 */
export function openIn(all: readonly Obstacle[], room: Pick<Room, 'lo' | 'hi'>, face: 'low' | 'top' | 'back' | 'front', deep: number): { open: number; whole: number } {
  const n = face === 'back' || face === 'front' ? Y : Z;
  const [u, v] = [X, n === Y ? Z : Y] as const;
  const [lo, hi]: [V3, V3] = [[...room.lo], [...room.hi]];
  if (face === 'low' || face === 'front') [lo[n], hi[n]] = [room.lo[n] - deep, room.lo[n]]; else [lo[n], hi[n]] = [room.hi[n], room.hi[n] + deep];
  const whole = (hi[u] - lo[u]) * (hi[v] - lo[v]);
  // 막는 판의 앞면은 네모의 변 위에 있다: 그 면까지 센다
  const [a, b]: [V3, V3] = [[...lo], [...hi]];
  a[n] -= 2 * EPS; b[n] += 2 * EPS;
  const tris = trisIn(all, a, b);
  const cuts = new Set<number>([lo[u], hi[u]]);
  /** 두 선분이 겹쳐 보이는 자리도 줄이다: 그 사이에서는 그림자의 끝이 곧다 */
  for (const t of tris) for (const k of [0, 3, 6]) { const x = t.p[k + u]!; if (x > lo[u] && x < hi[u]) cuts.add(x); }
  const l = [...cuts].sort((p, q) => p - q);
  const free = (x: number): number => {
    const spans: [number, number][] = [];
    for (const t of tris) {
      if (t.lo[u] > x || t.hi[u] < x) continue;
      const pts: number[] = [];
      for (let e = 0; e < 3; e++) {
        const [i, j] = [3 * e, 3 * ((e + 1) % 3)];
        const [p, q] = [t.p[i + u]! - x, t.p[j + u]! - x];
        if (p > 0 === q > 0) continue;
        const r = p / (p - q);
        pts.push(t.p[i + n]! + r * (t.p[j + n]! - t.p[i + n]!), t.p[i + v]! + r * (t.p[j + v]! - t.p[i + v]!));
      }
      if (pts.length < 4) continue;
      // 두께 쪽으로 살필 데에 든 몫만
      let [n0, v0, n1, v1] = pts as [number, number, number, number];
      if (n0 > n1) [n0, v0, n1, v1] = [n1, v1, n0, v0];
      if (n1 < a[n] || n0 > b[n]) continue;
      const at = (d: number): number => (n1 - n0 < 1e-9 ? v0 : v0 + ((v1 - v0) * (d - n0)) / (n1 - n0));
      const [c, d] = [n0 < a[n] ? at(a[n]) : v0, n1 > b[n] ? at(b[n]) : v1];
      spans.push([Math.max(lo[v], Math.min(c, d)), Math.min(hi[v], Math.max(c, d))]);
    }
    spans.sort((p, q) => p[0] - q[0]);
    let [end, left] = [lo[v], 0];
    for (const [p, q] of spans) { if (q <= p) continue; if (p > end) left += p - end; end = Math.max(end, q); }
    return left + Math.max(0, hi[v] - end);
  };
  let open = 0;
  for (let k = 0; k + 1 < l.length; k++) {
    const [p, q] = [l[k]!, l[k + 1]!];
    if (q - p < 1e-6) continue;
    // 가우스 두 점: 끝이 곧게 움직이면 꼭 맞고, 두 그림자가 엇갈리는 칸에서도 어긋남이 작다
    const [m, r] = [(p + q) / 2, (q - p) / (2 * Math.sqrt(3))];
    open += ((q - p) * (free(m - r) + free(m + r))) / 2;
  }
  return { open, whole };
}
