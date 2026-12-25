/**
 * 603차: 조립 설명서의 차례 — 부품을 무엇부터 어느 쪽에서 붙이나(순수 셈, DOM 없음). stepview.ts가 누를 때 받아 쓴다. 전에는 자른 부품을 어떻게 붙이는지 3D를 돌려 보며 알아내야 했다.
 *
 * - 다 된 모양에서 곧게 빠지는 것을 하나씩 떼고, 뗀 차례를 거꾸로 하면 붙이는 차례다. 그래서 어느 단계에서도 붙일 것이 들어갈 길이 비어 있다. 두 부품이 서로 비키는지는 떨어뜨리기(unmake.ts)와 같은 셈으로 본다
 * - 여럿이 빠질 수 있으면 붙이는 사람이 나중에 할 것부터 뗀다: 남은 것이 둘로 갈라지지 않는 것, 어디에도 닿지 않은 것(띄운 문 · 서랍), 눌러 붙인 자리가 곧게 떨어지는 것(옆으로 스치는 것은 뒤로)의 차례이고, 비슷하면 두꺼운 것, 다른 것을 많이 막는 것, 이웃이 적은 것, 작은 것이다
 * - 똑같은 부품을 같은 쪽에서 잇달아 붙이는 것은 한 단계다. 그 부품들은 서로를 막지 않는다
 * - 따로 맞춰 통째로 붙이는 것(Group): SketchUp의 묶음 가운데 서로 닿은 것(서랍), 다른 것과 닿지 않는 무리, 하나씩은 못 넣어도 함께는 들어가는 것(장부로 물린 탁자의 두 다리와 가로대). 묶음째로는 길이 없으면 풀어서 하나씩 본다
 * - 하나씩도 함께도 뺄 수 없는 것은 처음에 한꺼번에 둔다(steps[0]이 둘 이상). 파일의 형상으로는 차례를 정할 수 없다는 뜻이다
 * - 사람이 고친 차례에서도 단계마다 길을 다시 본다(lookAt). 막혔으면 무엇이 막는지 준다
 * - 철물은 길을 막는 것으로 세지 않지만, 먼저 단 철물이 걸리지 않는 쪽이 있으면 그쪽을 고르고 없으면 무엇이 걸리는지 준다. 철물이 닿는 부품이 모두 놓이는 단계가 그 철물의 단계다
 * - 604차: 가구의 앞(front)을 알면, 앞에서 덮어 닿지 않은 것(서랍)을 가로막은 판은 문이라 그것보다 나중에 붙이고, 닿지 않은 것은 앞뒤가 모두 비었으면 앞에서 넣는다. 전에는 뒤판이 없고 문이 딱 닿은 장에서 문을 먼저 붙이고 서랍을 뒤에서 넣으라고 했다
 * - 607차: 미닫이와 접는 문(Hang)은 레일에 걸거나 들어 올려 끼우므로 곧게 들어갈 길로 차례를 정하지 않는다. 나머지를 다 세운 뒤에 앞에서 단다. 전에는 홈에 든 미닫이를 윗판보다 먼저 넣으라고 했다
 * - 셈의 양: 짝마다의 셈은 unmake.ts와 같다. 차례는 부품의 수 × 부품의 수 × 이웃의 수 × 볼 쪽(6~24)
 */
import type { V3 } from './remesh';
import { EPS, framesOf, lookAlong, type Piece, type Seen, seenIn, TOUCH } from './unmake';

/** 부품 하나나, 따로 맞춘 묶음 */
export type Item = number | Group;
/** steps[0]은 처음에 놓는 것이고, 그다음부터 하나씩 붙인다 */
export interface Group {
  steps: Item[][];
}
/** 붙일 것이 오는 쪽(떼는 쪽)과, 그림에서 떼어 놓을 거리(mm) */
export interface Way {
  dir: V3;
  far: number;
}
/** 단계 하나를 본 것 */
export interface Look {
  /** 그 단계의 것마다 */
  ways: Way[];
  /** 들어갈 길이 막혔으면 막는 부품들 */
  walls: number[];
  /** 서로 물려 있어 한꺼번에 맞춰야 한다 */
  together: boolean;
  /** 먼저 단 철물이 걸린다 */
  hard: number[];
  /** 607차: 본체를 세운 뒤에 거는 문이라 길을 보지 않았다 */
  hang?: true;
}
/** 607차: 본체를 세운 뒤에 다는 문 한 벌. leaves: 다는 차례(접는 문이면 이은 차례)의 문짝마다의 부품들 */
export interface Hang {
  kind: 'slide' | 'fold';
  leaves: number[][];
}

/** 가까운 것으로 볼 틈(mm): 문과 몸통의 사이. 옆에 두고 스쳐 나온 것으로 볼 틈: 레일이 드는 서랍의 옆 */
const [NEAR, ASIDE] = [3, 30];
/** 604차: 서랍을 덮은 문의 점수. 닿지 않은 것(1.5)보다 높다 */
const LID = 1.6;
/** 이웃 하나: 이쪽이 k쪽(축 × 2, −쪽이면 + 1)으로 갈 때 걸리나, 떨어지는 넓이, 맞닿은 넓이 */
interface Next {
  j: number;
  bar: Uint8Array;
  area: Float64Array;
  all: number;
  touch: boolean;
  /** 모형에서 서로 파고들었다 */
  bite: boolean;
}
/** 부품들의 사이를 한 번 재어 둔 것. parts부터 뒤는 철물이다 */
export interface Ties {
  parts: number;
  next: Next[][];
  /** k마다의 방향 */
  dirs: V3[];
  /** 틀마다, 부품마다의 상자 */
  boxes: { lo: V3; hi: V3 }[][];
  /** 겉넓이와 가장 얇은 쪽 */
  area: number[];
  thin: number[];
  /** 철물마다 닿는 부품들 */
  holds: number[][];
  /** 604차: 가구의 앞(길이 1). 모르면 없다 */
  front?: V3;
  /** 607차: 본체를 세운 뒤에 다는 문의 부품들 */
  hung?: ReadonlySet<number>;
}
/** 604차: k쪽이 앞(1)인가 뒤(−1)인가 */
const foreOf = ({ front, dirs }: Pick<Ties, 'front' | 'dirs'>, k: number): number => (front ? Math.round(dirs[k]!.reduce((s, v, c) => s + v * front[c]!, 0)) : 0);

export const leavesOf = (l: readonly Item[]): number[] => l.flatMap((x) => (typeof x === 'number' ? [x] : leavesOf(x.steps.flat())));

/** 두 부품씩 서로의 사이를 잰다. parts: 앞의 몇이 부품이고 나머지가 철물인가 */
export function* tiesOf(pieces: readonly Piece[], parts = pieces.length): Generator<void, Ties> {
  const n = pieces.length;
  const every = Array.from({ length: n }, (_, i) => i);
  const frames = framesOf(pieces, every.slice(0, parts));
  const K = 6 * frames.length;
  const seen: Seen[][] = [];
  for (const f of frames) {
    const l: Seen[] = [];
    for (const p of pieces) {
      l.push(seenIn(f, p.tris));
      yield;
    }
    seen.push(l);
  }
  const rels = new Map<number, { exit: Float64Array; area: Float64Array; gap: number; bite: boolean }>();
  let work = 0;
  for (const [g, l] of seen.entries())
    for (let a = 0; a < 3; a++) {
      const [b, c] = [(a + 1) % 3, (a + 2) % 3];
      let live: number[] = [];
      for (const i of [...every].sort((x, y) => l[x]!.lo[b]! - l[y]!.lo[b]!)) {
        const x = l[i]!;
        live = live.filter((j) => l[j]!.hi[b]! > x.lo[b]!);
        for (const j of live) {
          const y = l[j]!;
          if ((i >= parts && j >= parts) || y.lo[c]! >= x.hi[c]! || y.hi[c]! <= x.lo[c]!) continue;
          const [u, v] = i < j ? [i, j] : [j, i];
          const at = lookAlong(l[u]!, l[v]!, a, NEAR);
          if (++work % 8 === 0) yield;
          if (!at || (!at.up && !at.down)) continue;
          let r = rels.get(u * n + v);
          if (!r) rels.set(u * n + v, (r = { exit: new Float64Array(K), area: new Float64Array(K), gap: Infinity, bite: false }));
          const k = 6 * g + 2 * a;
          r.exit[k] = at.up;
          r.exit[k + 1] = at.down;
          r.area[k] = at.upArea;
          r.area[k + 1] = at.downArea;
          r.gap = Math.min(r.gap, at.gap);
          r.bite ||= at.bite;
        }
        live.push(i);
      }
    }
  const next: Next[][] = pieces.map(() => []);
  for (const [key, r] of rels) {
    const [u, v] = [Math.floor(key / n), key % n];
    // 처음부터 파고든 짝은 가장 짧게 빠지는 쪽을 막힌 것으로 보지 않는다
    const free = r.bite ? 1.02 * r.exit.reduce((m, x) => (x > EPS ? Math.min(m, x) : m), Infinity) + EPS : EPS;
    const all = frames.reduce((m, _, g) => Math.max(m, r.area.subarray(6 * g, 6 * g + 6).reduce((s, x) => s + x, 0)), 0);
    const touch = r.bite || (r.gap <= TOUCH && all > 0);
    for (const flip of [0, 1]) next[flip ? v : u]!.push({ j: flip ? u : v, bar: Uint8Array.from({ length: K }, (_, k) => +(r.exit[k ^ flip]! > free)), area: Float64Array.from({ length: K }, (_, k) => r.area[k ^ flip]!), all, touch, bite: r.bite });
  }
  const boxes = seen.map((l) => l.map(({ lo, hi }) => ({ lo, hi })));
  return {
    parts,
    next,
    boxes,
    dirs: Array.from({ length: K }, (_, k) => frames[Math.floor(k / 6)]![(k >> 1) % 3]!.map((v) => (k & 1 ? -v : v)) as V3),
    area: pieces.map(({ tris: t }) => {
      let s = 0;
      for (let k = 0; k < t.length; k += 9) {
        const [p, q] = [3, 6].map((o) => [0, 1, 2].map((c) => t[k + o + c]! - t[k + c]!)) as [V3, V3];
        s += Math.hypot(p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]) / 2;
      }
      return s;
    }),
    thin: every.map((i) => boxes.reduce((m, l) => Math.min(m, l[i]!.hi[0] - l[i]!.lo[0], l[i]!.hi[1] - l[i]!.lo[1], l[i]!.hi[2] - l[i]!.lo[2]), Infinity)),
    holds: next.slice(parts).map((l) => l.filter((x) => x.touch && x.j < parts).map((x) => x.j)),
  };
}

/** 쪽마다: 막는 부품의 수, 걸리는 철물의 수, 떨어지는 넓이. all: 맞닿은 넓이 */
interface Sum {
  bars: Int32Array;
  hard: Int32Array;
  area: Float64Array;
  all: number;
}
/** 이것들을 뗄 때. there: 남아 있는 부품인가, on: 달려 있는 철물인가 */
function sumOf(t: Ties, own: readonly number[], there: (j: number) => boolean, on: (h: number) => boolean): Sum {
  const K = t.dirs.length;
  const s: Sum = { bars: new Int32Array(K), hard: new Int32Array(K), area: new Float64Array(K), all: 0 };
  for (const i of own)
    for (const { j, bar, area, all, touch } of t.next[i]!) {
      if (j >= t.parts ? !on(j) : !there(j)) continue;
      const to = j >= t.parts ? s.hard : s.bars;
      for (let k = 0; k < K; k++) to[k]! += bar[k]!;
      if (j >= t.parts || !touch) continue;
      s.all += all;
      for (let k = 0; k < K; k++) s.area[k]! += area[k]!;
    }
  return s;
}
/** 옆에 있는 것을 다 벗어나는 데 드는 거리 */
function farOf(t: Ties, own: readonly number[], k: number, there: (j: number) => boolean): number {
  const [boxes, a, b, c] = [t.boxes[Math.floor(k / 6)]!, (k >> 1) % 3, ((k >> 1) + 1) % 3, ((k >> 1) + 2) % 3];
  let far = 0;
  for (const i of own) {
    const x = boxes[i]!;
    for (let j = 0; j < t.parts; j++) {
      if (!there(j)) continue;
      const y = boxes[j]!;
      if (y.lo[b]! > x.hi[b]! + ASIDE || y.hi[b]! < x.lo[b]! - ASIDE || y.lo[c]! > x.hi[c]! + ASIDE || y.hi[c]! < x.lo[c]! - ASIDE) continue;
      far = Math.max(far, k & 1 ? x.hi[a]! - y.lo[a]! : y.hi[a]! - x.lo[a]!);
    }
  }
  return far;
}
/** 닿는 것이 없을 때: 남은 것 모두의 바깥으로 나가는 데 드는 거리. 떨어져 있는 쪽이 온 쪽이다(몸통 앞에 띄워 둔 문은 앞에서) */
function outOf(t: Ties, own: readonly number[], k: number, there: (j: number) => boolean): number {
  const [boxes, a] = [t.boxes[Math.floor(k / 6)]!, (k >> 1) % 3];
  /** 그쪽으로 잰 자리: 앞 끝(far)과 뒤 끝 */
  const side = (i: number, far: boolean): number => (k & 1 ? -(far ? boxes[i]!.lo : boxes[i]!.hi)[a]! : (far ? boxes[i]!.hi : boxes[i]!.lo)[a]!);
  const mine = own.reduce((m, i) => Math.min(m, side(i, false)), Infinity);
  let most = mine;
  for (let j = 0; j < t.parts; j++) if (there(j)) most = Math.max(most, side(j, true));
  return most - mine;
}
/** 빠지는 쪽 가운데 가장 나은 것: 걸리는 철물이 없고, 눌러 붙인 자리가 많이 떨어지고(닿는 것이 없으면 떨어져 있는 쪽), 짧게 비키고, 아래에서 붙이지 않아도 되는 쪽. */
function bestOf(t: Ties, own: readonly number[], s: Sum, there: (j: number) => boolean): { k: number; far: number } | null {
  let best = null as { k: number; far: number; by: readonly number[] } | null;
  for (let k = 0; k < t.dirs.length; k++) {
    if (s.bars[k]) continue;
    const up = t.dirs[k]![2];
    const by = [-Math.min(1, s.hard[k]!), s.all ? Math.round((20 * s.area[k]!) / s.all) : -Math.round(outOf(t, own, k, there)), up < -0.9 ? -1 : 0];
    const more = (l: readonly number[]): number => l.reduce((m, v, i) => m || v - best!.by[i]!, 0);
    // 거리는 모든 부품을 보아야 하므로 앞의 것이 못하지 않을 때만
    if (best && more(by) < 0) continue;
    const far = farOf(t, own, k, there);
    by.push(-Math.round(far), up > 0.9 ? 1 : 0);
    if (!best || more(by) > 0) best = { k, far, by };
  }
  // 604차: 닿지 않은 것이 뒤로도 앞으로도 나오면 앞이다(서랍)
  if (best && !s.all && foreOf(t, best.k) < 0 && !s.bars[best.k ^ 1] && !s.hard[best.k ^ 1]) return { k: best.k ^ 1, far: farOf(t, own, best.k ^ 1, there) };
  return best;
}

/** 남은 것들에서 떼면 나머지가 갈라지는 것(닿은 것끼리 이은 그래프의 끊는 점) */
function cutting(next: readonly (readonly number[])[]): Uint8Array {
  const n = next.length;
  const [no, low, out] = [new Int32Array(n), new Int32Array(n), new Uint8Array(n)];
  let at = 0;
  for (let root = 0; root < n; root++) {
    if (no[root]) continue;
    const calls = [{ u: root, from: -1, i: 0, kids: 0 }];
    no[root] = low[root] = ++at;
    while (calls.length) {
      const c = calls.at(-1)!;
      const v = next[c.u]![c.i++];
      if (v !== undefined) {
        if (v === c.from) continue;
        if (no[v]) low[c.u] = Math.min(low[c.u]!, no[v]);
        else {
          c.kids++;
          no[v] = low[v] = ++at;
          calls.push({ u: v, from: c.u, i: 0, kids: 0 });
        }
        continue;
      }
      calls.pop();
      const up = calls.at(-1);
      if (up) {
        low[up.u] = Math.min(low[up.u]!, low[c.u]!);
        if (up.from >= 0 && low[c.u]! >= no[up.u]!) out[up.u] = 1;
      } else if (c.kids > 1) out[c.u] = 1;
    }
  }
  return out;
}
/** 닿은 것끼리의 무리 */
function clusters(t: Ties, items: readonly Item[]): Item[][] {
  const next = touching(t, items);
  const seen = new Uint8Array(items.length);
  return items.flatMap((_, i) => {
    if (seen[i]) return [];
    const l = [i];
    seen[i] = 1;
    for (const u of l) for (const v of next[u]!) if (!seen[v]) l.push(v), (seen[v] = 1);
    return [l.map((u) => items[u]!)];
  });
}
/** 닿은 것끼리의 무리. 다른 무리의 상자 안에 반 넘게 든 것(서랍 속의 서랍)은 그 무리와 함께다. main: 이것 안에 든 것은 따로 둔다(몸통 속의 서랍) */
function packs(t: Ties, items: readonly Item[], main?: (l: readonly Item[]) => boolean): Item[][] {
  const boxes = t.boxes[0]!;
  const sets = clusters(t, items).map((l) => {
    const own = leavesOf(l);
    const [lo, hi] = [0, 1].map((e) => [0, 1, 2].map((c) => own.reduce((m, i) => (e ? Math.max(m, boxes[i]!.hi[c]!) : Math.min(m, boxes[i]!.lo[c]!)), e ? -Infinity : Infinity))) as [number[], number[]];
    return { l, lo, hi, size: hi.reduce((m, v, c) => m * (v - lo[c]!), 1) };
  }).sort((a, b) => a.size - b.size);
  return sets.flatMap((x, k) => {
    const out = sets.slice(k + 1).find((y) => !main?.(y.l) && 2 * y.lo.reduce((m, v, c) => m * Math.max(0, Math.min(y.hi[c]!, x.hi[c]!) - Math.max(v, x.lo[c]!)), 1) > x.size);
    if (!out) return [x.l];
    out.l.push(x.l.length > 1 ? { steps: [x.l] } : x.l[0]!);
    return [];
  });
}
/** 남은 것마다 닿은 다른 것 */
function touching(t: Ties, items: readonly Item[]): number[][] {
  const at = new Map<number, number>();
  items.forEach((x, u) => leavesOf([x]).forEach((i) => at.set(i, u)));
  return items.map((x, u) => {
    const l = new Set<number>();
    for (const i of leavesOf([x])) for (const { j, touch } of t.next[i]!) { const v = at.get(j); if (touch && v !== undefined && v !== u) l.add(v); }
    return [...l];
  });
}
/** 두 묶음이 자리만 옮기면 같은가(mm) */
const SAME = 0.5;
const AXES = [0, 1, 2] as const;
export function alike(t: Ties, a: Item, b: Item, kind: (i: number) => number): boolean {
  if (typeof a === 'number' || typeof b === 'number') return typeof a === 'number' && typeof b === 'number' && kind(a) >= 0 && kind(a) === kind(b);
  const [p, q] = [leavesOf([a]), leavesOf([b])];
  if (p.length !== q.length) return false;
  const boxes = t.boxes[0]!;
  const low = (l: readonly number[]): number[] => [0, 1, 2].map((c) => l.reduce((m, i) => Math.min(m, boxes[i]!.lo[c]!), Infinity));
  const [o, r] = [low(p), low(q)];
  const left = new Set(q);
  return p.every((i) => {
    const x = boxes[i]!;
    for (const j of left) {
      const y = boxes[j]!;
      if (kind(i) < 0 || kind(i) !== kind(j) || AXES.some((c) => Math.abs(x.lo[c]! - o[c]! - y.lo[c]! + r[c]!) > SAME || Math.abs(x.hi[c]! - o[c]! - y.hi[c]! + r[c]!) > SAME)) continue;
      left.delete(j);
      return true;
    }
    return false;
  });
}

/** 붙이는 차례. kind: 부품의 종류(같은 줄의 부품은 같다. 모르면 −1), hangs: 본체를 세운 뒤에 달 문들 */
export function* assemble(t: Ties, paths: readonly (readonly number[])[], kind: (i: number) => number, hangs: readonly Hang[] = []): Generator<void, Group> {
  const last = new Set(hangs.flatMap((x) => x.leaves.flat()));
  // 문뿐이면 저희끼리 맞춘다
  if (last.size && last.size < t.parts) t.hung = last;
  /** 하나씩 떼어 붙이는 차례로. 끝까지 떼지 못했으면 첫 단계에 남은 것이 모두 든다 */
  function* takeApart(items: readonly Item[]): Generator<void, Item[][]> {
    let left = [...items];
    const out: Item[][] = [];
    const there = new Set(leavesOf(left));
    const has = (j: number): boolean => there.has(j);
    const drop = (l: readonly Item[]): void => {
      for (const i of leavesOf(l)) there.delete(i);
      left = left.filter((x) => !l.includes(x));
    };
    const thick = left.reduce<number>((m, x) => (typeof x === 'number' ? Math.max(m, t.thin[x]!) : m), 1);
    while (left.length > 1) {
      yield;
      const near = touching(t, left);
      const cuts = cutting(near);
      const got: { u: number; k: number; by: number; thin: number; bars: number; few: number; size: number }[] = [];
      const at = new Map(left.flatMap((x, u) => leavesOf([x]).map((i) => [i, u] as const)));
      for (const [u, x] of left.entries()) {
        const own = leavesOf([x]);
        const mine = new Set(own);
        const s = sumOf(t, own, (j) => has(j) && !mine.has(j), (h) => { const l = t.holds[h - t.parts]!; return l.length > 0 && l.every(has) && !l.some((i) => mine.has(i)); });
        const way = bestOf(t, own, s, (j) => has(j) && !mine.has(j));
        if (u % 16 === 15) yield;
        if (!way) continue;
        const clean = s.all ? s.area[way.k]! / s.all : 1.5;
        const hung = own.some((i) => t.next[i]!.some((y) => y.j >= t.parts && y.touch && t.holds[y.j - t.parts]!.some((v) => !mine.has(v))));
        const thin = typeof x === 'number' ? t.thin[x]! : Infinity;
        /** 떼면 이쪽으로 길이 열릴 것들 */
        const behind = new Set(own.flatMap((i) => t.next[i]!.flatMap(({ j, bar }) => { const v = at.get(j); return v !== undefined && v !== u && bar[way.k ^ 1] ? [v] : []; })));
        // 604차: 닿지 않은 서랍을 앞에서 덮은 판(문)은 그 서랍보다 먼저 뗀다
        const lid = clean > 0.95 && foreOf(t, way.k) > 0 && [...behind].some((v) => !near[v]!.length);
        got.push({
          u, k: way.k, thin, few: near[u]!.length, size: own.reduce((m, i) => m + t.area[i]!, 0),
          by: (cuts[u] ? -10 : 0) + (s.hard[way.k] ? -5 : 0) + (lid ? LID : clean) + (clean <= 0.95 ? 0.4 * Math.max(0, 1 - thin / thick) : hung && clean < 1.5 && !lid ? 0.5 : 0),
          bars: behind.size,
        });
      }
      if (got.length) {
        const most = got.reduce((m, x) => Math.max(m, x.by), -Infinity);
        // 비슷하면 가장 큰 것은 남긴다(서랍에 몸통을 씌우지 않는다). 그다음 두꺼운 것(문은 덧댄 뒤판보다 나중에), 다른 것을 많이 막는 것(문은 서랍보다 나중에), 이웃이 적은 것, 작은 것
        const later = (a: (typeof got)[number], b: (typeof got)[number]): number => (Number.isFinite(a.thin + b.thin) && Math.abs(a.thin - b.thin) > 1 ? b.thin - a.thin : b.bars - a.bars || a.few - b.few || Math.round(a.size - b.size) || b.u - a.u);
        const like = got.filter((x) => x.by > most - 0.05);
        const big = like.reduce((m, x) => Math.max(m, x.size), 0);
        const best = (like.some((x) => x.size < 0.9 * big) ? like.filter((x) => x.size < big) : like).reduce((a, b) => (later(a, b) > 0 ? b : a));
        // 똑같은 것을 같은 쪽으로: 함께 떼어도 나머지가 갈라지지 않는 것까지
        const group = [left[best.u]!];
        for (const x of got) {
          if (group.length + 1 >= left.length) break;
          if (x === best || x.k !== best.k || Math.abs(x.by - best.by) > 0.05 || !alike(t, left[x.u]!, group[0]!, kind)) continue;
          if (clusters(t, left.filter((y) => !group.includes(y) && y !== left[x.u])).length <= clusters(t, left.filter((y) => !group.includes(y))).length) group.push(left[x.u]!);
        }
        drop(group);
        out.push(group);
        continue;
      }
      const lump = lumpOf(t, left);
      if (!lump) break;
      const steps = yield* takeApart(lump);
      drop(lump);
      // 저희끼리도 하나씩 맞출 수 없으면 한꺼번에
      out.push(steps[0]!.length > 1 ? leavesOf(lump) : [{ steps: flat(steps) }]);
    }
    return [left, ...out.reverse()];
  }
  /** 따로 맞추는 무리. 아직 차례를 정하지 않은 속의 무리(steps가 하나)부터 */
  function* apart(l: readonly Item[]): Generator<void, Group> {
    const own: Item[] = [];
    for (const x of l) own.push(typeof x !== 'number' && x.steps.length === 1 && x.steps[0]!.length > 1 ? yield* apart(x.steps[0]!) : x);
    return { steps: flat(yield* takeApart(own)) };
  }
  function* group(items: readonly Item[]): Generator<void, Group> {
    // 다른 것과 닿지 않는 무리(묶지 않은 서랍)는 따로 맞춘다. 가장 큰 무리가 몸통이다
    const size = (l: readonly Item[]): number => leavesOf(l).reduce((s, i) => s + t.area[i]!, 0);
    const first = clusters(t, items).reduce((a, b) => (size(b) > size(a) ? b : a), []);
    const main = (l: readonly Item[]): boolean => l[0] === first[0];
    let tops: Item[] = [];
    for (const l of packs(t, items, main)) tops = tops.concat(main(l) || l.length < 2 ? l : [yield* apart(l)]);
    let steps = yield* takeApart(tops);
    // 묶음째로는 길이 없다: 풀어서 하나씩
    if (steps[0]!.length > 1 && tops.some((x) => typeof x !== 'number')) {
      const loose = yield* takeApart(leavesOf(tops));
      if (loose[0]!.length < leavesOf(steps[0]!).length) steps = loose;
    }
    return { steps: flat(steps) };
  }
  interface Node { kids: Map<number, Node>; own: number[] }
  const root: Node = { kids: new Map(), own: [] };
  for (let i = 0; i < t.parts; i++) {
    if (t.hung?.has(i)) continue;
    let at = root;
    for (const p of paths[i]!) {
      let kid = at.kids.get(p);
      if (!kid) at.kids.set(p, (kid = { kids: new Map(), own: [] }));
      at = kid;
    }
    at.own.push(i);
  }
  function* make(x: Node): Generator<void, Item[]> {
    let items: Item[] = [...x.own];
    // 온 가구를 감싼 묶음 하나
    const whole = x === root && !x.own.length && x.kids.size === 1;
    for (const kid of x.kids.values()) {
      const l = yield* make(kid);
      // 서로 떨어진 것만 모은 묶음(문짝들)은 따로 맞추는 것이 아니다
      items = items.concat(l.length > 1 && !whole && packs(t, l).length === 1 ? [yield* group(l)] : l);
    }
    return items;
  }
  const items = yield* make(root);
  const top: Group = items.length ? yield* group(items) : { steps: [] };
  if (!t.hung) return top;
  const steps = [...top.steps];
  for (const { kind: how, leaves } of hangs) {
    const l: Item[] = [];
    for (const own of leaves) l.push(own.length > 1 ? yield* apart(own) : own[0]!);
    if (how === 'fold' && l.length > 1) steps.push([{ steps: l.map((x) => [x]) }]);
    else for (const x of l) steps.push([x]);
  }
  return { steps };
}
/** 처음에 놓는 것이 따로 맞춘 묶음 하나면 그 차례에서 이어 간다 */
function flat(steps: Item[][]): Item[][] {
  const [first, ...rest] = steps;
  return first?.length === 1 && typeof first[0] !== 'number' ? [...flat(first[0]!.steps), ...rest] : steps;
}
/** 어느 한쪽으로 함께 가면 남은 것에 걸리지 않는 무리: 서로 닿은 것이 먼저, 그다음 작은 것. 없으면 null */
function lumpOf(t: Ties, left: readonly Item[]): Item[] | null {
  const at = new Map<number, number>();
  left.forEach((x, u) => leavesOf([x]).forEach((i) => at.set(i, u)));
  let best = null as { l: number[]; by: number } | null;
  for (let k = 0; k < t.dirs.length; k++) {
    const bars = left.map((x, u) => [...new Set(leavesOf([x]).flatMap((i) => t.next[i]!.flatMap(({ j, bar }) => { const v = at.get(j); return bar[k] && v !== undefined && v !== u ? [v] : []; })))]);
    for (let u = 0; u < left.length; u++) {
      const l = [u];
      const seen = new Set(l);
      for (const v of l) for (const w of bars[v]!) if (!seen.has(w)) seen.add(w), l.push(w);
      if (l.length < 2 || l.length >= left.length || (best && l.length > best.l.length && best.by === 0)) continue;
      const by = clusters(t, l.map((v) => left[v]!)).length > 1 ? 1 : 0;
      if (!best || by < best.by || (by === best.by && l.length < best.l.length)) best = { l, by };
    }
  }
  return best && best.l.map((u) => left[u]!);
}

/** 단계 하나를 본다: 앞에 놓인 것(placed)에 이것들을 붙일 길 */
export function lookAt(t: Ties, step: readonly Item[], placed: readonly number[]): Look {
  const there = new Set(placed);
  const has = (j: number): boolean => there.has(j);
  const on = (h: number): boolean => { const l = t.holds[h - t.parts]!; return l.length > 0 && l.every(has); };
  const hardOf = (own: readonly number[], k: number): number[] => [...new Set(own.flatMap((i) => t.next[i]!.flatMap(({ j, bar }) => (j >= t.parts && on(j) && bar[k] ? [j] : []))))];
  /** 하나씩 넣는 차례와 쪽. 넣지 못한 것이 남으면 rest */
  const each = (): { ways: Map<Item, Way>; rest: Item[]; hard: number[] } => {
    const ways = new Map<Item, Way>();
    const hard = new Set<number>();
    let rest = [...step];
    for (let more = true; more; ) {
      more = false;
      for (const x of rest) {
        const own = leavesOf([x]);
        const way = bestOf(t, own, sumOf(t, own, has, on), has);
        if (!way) continue;
        ways.set(x, { dir: t.dirs[way.k]!, far: way.far });
        for (const v of hardOf(own, way.k)) hard.add(v);
        for (const i of own) there.add(i);
        more = true;
      }
      rest = rest.filter((x) => !ways.has(x));
    }
    for (const i of leavesOf(step)) there.delete(i);
    return { ways, rest, hard: [...hard] };
  };
  const all = leavesOf(step);
  if (t.hung && all.every((i) => t.hung!.has(i)) && placed.some((i) => !t.hung!.has(i))) {
    const k = t.dirs.findIndex((_, d) => foreOf(t, d) > 0);
    if (k >= 0) { const w: Way = { dir: t.dirs[k]!, far: farOf(t, all, k, has) }; return { ways: step.map(() => w), walls: [], together: false, hard: [], hang: true }; }
  }
  const s = sumOf(t, all, has, on);
  const way = placed.length ? bestOf(t, all, s, has) : null;
  const one = step.length > 1 ? each() : null;
  if (way) {
    const w: Way = { dir: t.dirs[way.k]!, far: way.far };
    return { ways: step.map(() => w), walls: [], together: !!one?.rest.length, hard: hardOf(all, way.k) };
  }
  if (one && !one.rest.length) return { ways: step.map((x) => one.ways.get(x)!), walls: [], together: false, hard: one.hard };
  const none: Way = { dir: [0, 0, 1], far: 0 };
  // 처음에 놓는 것이 둘 이상이면 서로 물린 것이다
  if (!placed.length) return { ways: step.map(() => none), walls: [], together: step.length > 1, hard: [] };
  // 막힌 쪽 가운데 가장 나중까지 비어 있던 쪽: 그 부품보다 먼저 붙이면 된다
  const when = new Map(placed.map((j, at) => [j, at]));
  const wallsOf = (k: number): number[] => [...new Set(all.flatMap((i) => t.next[i]!.flatMap(({ j, bar }) => (bar[k] && has(j) ? [j] : []))))];
  let least = { k: 0, open: -1, walls: [] as number[] };
  for (let k = 0; k < t.dirs.length; k++) {
    const walls = wallsOf(k);
    const open = walls.reduce((m, j) => Math.min(m, when.get(j)!), Infinity);
    if (open > least.open) least = { k, open, walls };
  }
  const w: Way = { dir: t.dirs[least.k]!, far: farOf(t, all, least.k, has) };
  return { ways: step.map(() => w), walls: least.walls.sort((a, b) => a - b), together: false, hard: [] };
}

/** 그 부품들이 놓여 있을 때 철물 h를 곧게 넣을 길이 있는가 */
export function reachable(t: Ties, h: number, placed: readonly number[]): boolean {
  const there = new Set(placed);
  return sumOf(t, [h], (j) => there.has(j), () => false).bars.some((v) => !v);
}
/** 철물마다 어느 묶음의 몇째 단계인가: 닿는 부품이 모두 놓이는 때. 닿는 것이 없으면 null */
export function hardAt(t: Ties, top: Group): ({ group: Group; step: number } | null)[] {
  return t.holds.map((own) => {
    if (!own.length) return null;
    for (let g = top; ; ) {
      const at = own.map((i) => g.steps.findIndex((l) => leavesOf(l).includes(i)));
      const last = at.reduce((m, v) => Math.max(m, v), 0);
      const inside = g.steps[last]!.find((x): x is Group => typeof x !== 'number' && own.every((i) => leavesOf([x]).includes(i)));
      if (!inside) return { group: g, step: last };
      g = inside;
    }
  });
}
