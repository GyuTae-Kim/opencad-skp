/**
 * 607차: 옆으로 미는 문과 접는 문을 움직여 보는 셈(순수 셈, DOM 없음) — 만들기 전 점검(app/checkjob.ts)이 어디서 걸리는지와 열리는 폭, 겹치는 폭을 적고, 조립 설명서(app/stepview.ts)가 몸통 뒤에 달 문을 고르는 데 쓴다. 문짝을 알아보는 것은 clash.ts frontsOf와 glide.ts다.
 *
 * - 문짝마다 여는 법: 사람이 고른 것이 먼저이고, 그다음 형상에서 읽은 것(미는 문 · 이은 경첩 · 경첩의 쪽)이다. 어느 것도 아니면 달 수 있는 쪽을 모두 본다
 * - 미는 문: 옆으로 가는 줄마다 처음 만나는 것까지 간다. 갈 수 있는 끝은 문짝들이 차지한 폭과 레일의 끝이다. 다른 줄의 문짝은 지나치고, 같은 줄의 문짝과 튀어나온 손잡이에는 걸린다. 처음부터 살이 겹친 것(홈 없이 그린 레일)은 걸리는 것으로 보지 않는다
 * - 열리는 폭: 문짝을 왼쪽에서 k개까지는 왼쪽으로, 나머지는 오른쪽으로 끝까지 밀어 비는 자리. k마다 보고 가장 넓은 것을 적는다. 뒤의 서랍은 어느 k에서도 나오지 못할 때만 걸린다
 * - 접는 문: 몸통에 단 문짝(뿌리)이 여닫이처럼 돌고, 그다음 문짝은 이은 변에 매달려 다른 끝이 뿌리의 축과 같은 줄을 떠나지 않는다(위아래 레일이나 팔이 잡는다. 폭이 같으면 두 문짝이 나란히 접힌다). 셋째는 다시 뿌리처럼 돈다. 이은 변의 축은 심이 있으면 심, 없으면 접히는 안쪽 모서리다. 폭이 다르면 끝이 줄을 떠나는 각에서 더 접히지 않는다
 * - 일의 양: 미는 문은 (문짝 × 곁의 것)의 줄 긋기 한 번씩과 k마다의 덧셈, 접는 문은 여닫이와 같다
 */
import type { Hang } from './assemble';
import { type Drawer, eachRun, type Fronts, type Hinge, type Hit, type Joint, type Leaf, type Motion, motionOf, type Mover, type Open, type P2, posedBy, pullOf, rodOf, type Sight, spanIn, SWING, sweepOf, swung } from './clash';
import { behind, hull, seamOf, shared, wide, X, Y, Z } from './glide';
import { EPS, type Seen } from './unmake';

/** 문을 어떻게 볼지: 읽은 대로(''), 경첩의 쪽, 열지 않음, 옆으로 밂, 그쪽 문짝에 이어 접음 */
export type Way = Hinge | 'still' | 'slide' | `tie-${Hinge}` | '';
/** 뿌리에서 끝까지의 문짝과, 뿌리를 단 쪽 */
export interface Fold {
  leaves: Leaf[];
  side: Hinge;
}
export interface Acts {
  /** 여닫는 문과 볼 쪽들. guess: 읽지도 고르지도 않아 모두 본다 */
  swings: { leaf: Leaf; sides: Hinge[]; guess: boolean }[];
  /** 함께 미는 문짝들(왼쪽부터) */
  slides: Leaf[][];
  /** 접는 문 하나를 볼 법들(뿌리의 쪽을 모르면 둘) */
  folds: { runs: Fold[]; guess: boolean }[];
  /** 고정된 것. lost: 이어 접는다고 골랐지만 그쪽에 문짝이 없다 */
  still: { leaf: Leaf; lost?: true }[];
}
const OPP: Readonly<Record<Hinge, Hinge>> = { left: 'right', right: 'left', up: 'down', down: 'up' };
const axisOf = (side: Hinge): 0 | 2 => (side === 'left' || side === 'right' ? X : Z);
/** 축의 낮은 쪽(왼쪽 · 아래)인가 */
const isLow = (side: Hinge): boolean => side === 'left' || side === 'down';

/** 그쪽에 나란히 선 문짝 */
export function neighbor(leaves: readonly Leaf[], x: Leaf, side: Hinge): Leaf | null {
  let best = null as { y: Leaf; gap: number } | null;
  for (const y of leaves) {
    if (y === x) continue;
    const s = seamOf(x, y, 40);
    if (!s || s.axis !== axisOf(side) || (isLow(side) ? s.b : s.a) !== x) continue;
    const gap = s.b.lo[s.axis] - s.a.hi[s.axis];
    if (!best || gap < best.gap) best = { y, gap };
  }
  return best?.y ?? null;
}

/** 문짝마다 여는 법을 정한다 */
export function actsOf({ leaves, joints }: Pick<Fronts, 'leaves' | 'joints'>, wayOf: (x: Leaf) => Way): Acts {
  const out: Acts = { swings: [], slides: [], folds: [], still: [] };
  const way = new Map(leaves.map((x) => [x, wayOf(x)]));
  const slid: Leaf[] = [];
  const lost = new Set<Leaf>();
  /** 이은 변들. 사람이 고른 것과 어긋나는 것은 뺀다 */
  const seams: Pick<Joint, 'a' | 'b' | 'axis'>[] = [];
  for (const x of leaves) {
    const w = way.get(x)!;
    if (!w.startsWith('tie-')) continue;
    const side = w.slice(4) as Hinge;
    const y = neighbor(leaves, x, side);
    if (!y || ['still', 'slide', `tie-${OPP[side]}`].includes(way.get(y)!) || (!way.get(y) && y.still)) lost.add(x);
    else seams.push(isLow(side) ? { a: y, b: x, axis: axisOf(side) } : { a: x, b: y, axis: axisOf(side) });
  }
  for (const j of joints) {
    const [lo, hi]: [Hinge, Hinge] = j.axis === X ? ['left', 'right'] : ['down', 'up'];
    const [p, q] = [way.get(j.a)!, way.get(j.b)!];
    if ([p, q].some((w) => w === 'still' || w === 'slide' || (w && !w.startsWith('tie-') && axisOf(w as Hinge) !== j.axis)) || p === hi || q === lo || lost.has(j.a) || lost.has(j.b)) continue;
    if (!seams.some((s) => s.a === j.a && s.b === j.b)) seams.push(j);
  }
  const taken = new Set<Leaf>();
  const swing = (leaf: Leaf): void => {
    const w = way.get(leaf)!;
    const set = w && !w.startsWith('tie-') ? (w as Hinge) : null;
    out.swings.push({ leaf, sides: set ? [set] : leaf.read ? [leaf.read] : leaf.maybe, guess: !set && !leaf.read });
  };
  for (const first of seams) {
    if (taken.has(first.a) || taken.has(first.b)) continue;
    const { axis } = first;
    const l = [first.a, first.b];
    for (let more = true; more; ) {
      more = false;
      for (const s of seams) if (s.axis === axis && l.includes(s.a) !== l.includes(s.b)) { l.push(l.includes(s.a) ? s.b : s.a); more = true; }
    }
    l.sort((p, q) => p.lo[axis] - q.lo[axis]);
    for (const x of l) taken.add(x);
    const [lo, hi]: [Hinge, Hinge] = axis === X ? ['left', 'right'] : ['down', 'up'];
    const ways = l.map((x) => way.get(x)!);
    // 뿌리: 끝의 문짝을 몸통에 단 쪽. 왼쪽 문짝에 잇는다고 골랐으면 뿌리는 왼쪽이다
    const chosen = ways.some(Boolean);
    const rooted = (k: number, side: Hinge): boolean => ways[k] === side || ways.includes(`tie-${side}`) || (!ways[k] && l[k]!.read === side);
    const [low, high] = [rooted(0, lo), rooted(l.length - 1, hi)];
    if (low && high) {
      // 양쪽에 뿌리가 있으면 둘로 나뉜다: 잇는 쪽이 바뀌는 데나 가운데에서
      const turn = ways.findIndex((w) => w === `tie-${hi}`);
      const last = ways.lastIndexOf(`tie-${lo}`);
      const at = turn > 0 ? turn : last >= 0 ? last + 1 : Math.ceil(l.length / 2);
      for (const [part, side] of [[l.slice(0, at), lo], [l.slice(at).reverse(), hi]] as const) if (part.length > 1) out.folds.push({ runs: [{ leaves: part, side }], guess: false }); else if (part[0]) swing(part[0]);
      continue;
    }
    const can = (k: number, side: Hinge): boolean => axis === Z ? side === 'up' : l[k]!.maybe.includes(side);
    const both = [{ leaves: l, side: lo }, { leaves: [...l].reverse(), side: hi }];
    const some = low ? both.slice(0, 1) : high ? both.slice(1) : both.filter((r) => can(r.side === lo ? 0 : l.length - 1, r.side));
    out.folds.push({ runs: some.length ? some : both, guess: !low && !high && !chosen });
  }
  for (const x of leaves) {
    if (taken.has(x)) continue;
    const w = way.get(x)!;
    if (lost.has(x)) out.still.push({ leaf: x, lost: true });
    else if (w === 'slide' || (!w && x.still === 'slide')) slid.push(x);
    else if (w === 'still' || (!w && x.still)) out.still.push({ leaf: x });
    else swing(x);
  }
  // 함께 미는 것끼리: 같은 높이에서 앞뒤로 가깝고 옆으로 이어진 것
  const left = new Set([...slid].sort((p, q) => p.lo[X] - q.lo[X]));
  for (const x of left) {
    const l = [x];
    left.delete(x);
    for (const p of l) for (const q of left) if (shared(p, q, Z) > 0.5 * Math.min(wide(p, Z), wide(q, Z)) && behind(p, q) < 80 && shared(p, q, X) > -60) { l.push(q); left.delete(q); }
    out.slides.push(l.sort((p, q) => p.lo[X] + p.hi[X] - q.lo[X] - q.hi[X]));
  }
  return out;
}

/** 본체를 세운 뒤에 다는 것들(assemble.ts): 미닫이는 뒤 레일의 문짝부터 하나씩, 접는 문은 이어서 한 벌로 */
export const hangsOf = ({ slides, folds }: Acts): Hang[] => [...slides.map((l): Hang => ({ kind: 'slide', leaves: [...l].sort((p, q) => q.lo[Y] - p.lo[Y]).map((x) => x.own) })), ...folds.map(({ runs }): Hang => ({ kind: 'fold', leaves: runs[0]!.leaves.map((x) => x.own) }))];

// ───────────────────────── 여는 자리 ─────────────────────────

/** 옆으로 갈 때(위로 갈 때) 처음 만나는 데까지의 거리. 처음부터 살이 겹친 줄은 보지 않는다 */
function reachOf(a: Seen, s: Seen, axis: 0 | 1 | 2, dir: 1 | -1): number {
  let far = Infinity;
  eachRun(a, s, axis, (r, l) => {
    const edge = dir > 0 ? r.at(-1)! : r[0]!;
    for (let k = 0; k + 1 < l.length; k += 2) {
      const gap = dir > 0 ? l[k]! - edge : edge - l[k + 1]!;
      if (gap > -EPS) far = Math.min(far, Math.max(0, gap));
    }
  });
  return far;
}
/** 그 문짝들이 막은 자리의 두 끝(옆판의 안쪽 면). axis: 옆(0)이나 위아래(2) */
export function openingOf(sight: Sight, fronts: Pick<Fronts, 'leaves' | 'drawers'>, own: readonly number[], some: readonly Leaf[], axis: 0 | 2 = X): [number, number] {
  const other = axis === X ? Z : X;
  const box = hull(some);
  const moving = new Set([...fronts.leaves, ...fronts.drawers].flatMap((x) => x.own));
  const posts = own.filter((i) => !moving.has(i)).map((i) => sight.of(i)).filter((s) => wide(s, axis) <= 120 && shared(s, box, other) > 0.5 * wide(box, other) && s.lo[Y] < box.hi[Y] + 60 && s.hi[Y] > box.lo[Y]);
  const mid = (s: Seen): number => (s.lo[axis] + s.hi[axis]) / 2;
  const end = (side: 1 | -1): number => {
    const edge = side > 0 ? box.hi[axis] : box.lo[axis];
    const l = posts.filter((s) => side * (mid(s) - edge) > -40);
    if (!l.length) return edge;
    // 문짝의 옆까지 나온 것이 있으면 그것에서 멈춘다. 없으면 덧댄 문이라 가장 바깥의 옆판이다
    const stop = l.filter((s) => s.lo[Y] < box.hi[Y] - 1);
    const face = (s: Seen): number => (side > 0 ? s.lo[axis] : s.hi[axis]);
    return stop.length ? stop.reduce((m, s) => side * Math.min(side * m, side * face(s)), side * Infinity) : l.reduce((m, s) => side * Math.max(side * m, side * face(s)), -side * Infinity);
  };
  return [end(-1), end(1)];
}

// ───────────────────────── 미는 문 ─────────────────────────

/** 문짝마다 양옆으로 갈 수 있는 거리와 거기서 만나는 것. early: 끝에 닿기 전에 걸렸다 */
export interface Run {
  leaf: Leaf;
  dir: 1 | -1;
  at: number;
  hit: Hit | null;
  early: boolean;
}
/** 끝까지 민 자세: 문짝마다 옮긴 거리(오른쪽이 +)와 비는 자리 */
export interface Pushed {
  moves: number[];
  from: number;
  to: number;
}
export interface Track {
  leaves: Leaf[];
  runs: Run[];
  pushed: Pushed[];
  /** 가장 넓게 열린 폭(0보다 작지 않다) */
  pass: number;
  /** 이웃한 두 문짝이 겹친 폭(앞뒤로 비킨 것끼리. 0보다 작으면 틈) */
  laps: { a: Leaf; b: Leaf; by: number }[];
  /** 레일이나 홈까지의 가장 작은 틈: 위 · 아래 · 앞뒤. 재지 못했으면 null */
  play: [up: number | null, down: number | null, side: number | null];
}
/** 끝에 닿은 것으로 볼 차이, 레일까지로 볼 틈(mm) */
const [END, RAIL] = [5, 60];

export function* trackOf(sight: Sight, fronts: Fronts, own: readonly number[], leaves: Leaf[], rooms: readonly boolean[]): Generator<void, Track> {
  const box = hull(leaves);
  const mine = (x: Leaf): number[] => [...x.own, ...x.along];
  const skip = new Set(leaves.flatMap((x) => [...mine(x), ...x.irons]));
  const [op0, op1] = openingOf(sight, fronts, own, leaves);
  // 레일은 문짝의 위나 아래에 길게 놓인 것이다
  const rails = sight.near.filter((i) => !skip.has(i)).map((i) => sight.of(i)).filter((s) => wide(s, X) > 0.9 * wide(box, X) && wide(s, Z) <= 120 && wide(s, Y) <= 200 && s.lo[Y] < box.hi[Y] + 60 && s.hi[Y] > box.lo[Y] - 60 && (Math.abs((s.lo[Z] + s.hi[Z]) / 2 - box.hi[Z]) < 90 || Math.abs((s.lo[Z] + s.hi[Z]) / 2 - box.lo[Z]) < 90));
  const ends = [rails.reduce((m, s) => Math.min(m, s.lo[X]), Math.min(box.lo[X], op0)), rails.reduce((m, s) => Math.max(m, s.hi[X]), Math.max(box.hi[X], op1))] as const;
  /** 서로 만날 때까지의 거리: d[i][j][방향] */
  const n = leaves.length;
  const meet = (i: number, j: number, dir: 1 | -1): Hit | null => {
    let best = null as Hit | null;
    for (const p of mine(leaves[i]!)) for (const q of mine(leaves[j]!)) { const at = reachOf(sight.of(p), sight.of(q), X, dir); if (at < (best?.at ?? Infinity)) best = { by: p, to: q, at }; }
    return best;
  };
  const between = leaves.map((_, i) => leaves.map((_, j) => (i === j ? [null, null] : [meet(i, j, -1), meet(i, j, 1)])));
  yield;
  const runs: Run[] = [];
  /** 멈춰 있는 것이나 레일의 끝까지 */
  const still: [number, number][] = [];
  for (const [i, leaf] of leaves.entries()) {
    const far: number[] = [];
    for (const dir of [-1, 1] as const) {
      const room = Math.max(0, dir < 0 ? leaf.lo[X] - ends[0] : ends[1] - leaf.hi[X]);
      let hit = null as Hit | null;
      for (const p of mine(leaf)) {
        const a = sight.of(p);
        for (const j of sight.near) {
          if (skip.has(j) || rooms[j]) continue;
          const s = sight.of(j);
          if (shared(a, s, Y) <= EPS || shared(a, s, Z) <= EPS || (dir < 0 ? s.lo[X] > a.lo[X] : s.hi[X] < a.hi[X])) continue;
          const at = reachOf(a, s, X, dir);
          if (at < (hit?.at ?? room)) hit = { by: p, to: j, at };
        }
        yield;
      }
      far.push(hit?.at ?? room);
      for (const [j] of leaves.entries()) { const m = i === j ? null : between[i]![j]![dir < 0 ? 0 : 1]!; if (m && m.at < (hit?.at ?? room)) hit = m; }
      const at = hit?.at ?? room;
      const lead = dir < 0 ? leaf.lo[X] - at : leaf.hi[X] + at;
      const done = dir < 0 ? lead <= Math.max(ends[0], op0) + END : lead >= Math.min(ends[1], op1) - END;
      // 같은 줄의 문짝끼리 만나는 것은 걸린 것이 아니다
      const twin = !!hit && leaves.some((x) => x.own.includes(hit.to)) && leaf.own.includes(hit.by);
      runs.push({ leaf, dir, at, hit, early: !!hit && !done && !twin });
    }
    still.push(far as [number, number]);
  }
  const pushed: Pushed[] = [];
  for (let k = 0; k <= n; k++) {
    const moves = leaves.map((_, i) => (i < k ? still[i]![0] : still[i]![1]));
    // 함께 가는 것은 앞의 것이 간 만큼 더 가고, 반대로 가는 것에는 처음 자리에서 걸린다
    for (let pass = 0; pass < n; pass++) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const m = between[i]![j]![i < k ? 0 : 1];
      if (m) moves[i] = Math.min(moves[i]!, m.at + (i < k === j < k ? moves[j]! : 0));
    }
    const from = leaves.reduce((m, x, i) => (i < k ? Math.max(m, x.hi[X] - moves[i]!) : m), op0);
    const to = leaves.reduce((m, x, i) => (i < k ? m : Math.min(m, x.lo[X] + moves[i]!)), op1);
    pushed.push({ moves: moves.map((v, i) => (i < k ? -v : v)), from, to: Math.max(from, to) });
  }
  const laps = leaves.slice(1).flatMap((x, i) => (behind(leaves[i]!, x) > -0.5 ? [{ a: leaves[i]!, b: x, by: shared(leaves[i]!, x, X) }] : []));
  const play: Track['play'] = [null, null, null];
  const least = (k: 0 | 1 | 2, v: number): void => { if (v <= RAIL && v < (play[k] ?? Infinity)) play[k] = v; };
  for (const x of leaves) for (const i of x.own) {
    const a = sight.of(i);
    /** 레일의 앞쪽 벽과 뒤쪽 벽까지. 둘 다 있어야 홈에 든 것이다 */
    const walls: [number, number] = [Infinity, Infinity];
    for (const j of sight.near) {
      if (skip.has(j) || rooms[j]) continue;
      const s = sight.of(j);
      // 문짝의 위 끝이나 아래 끝에만 걸친 것: 레일이나 홈을 판 판
      if (s.hi[Y] < a.lo[Y] - 30 || s.lo[Y] > a.hi[Y] + 30 || shared(s, x, X) < 0.5 * wide(x, X) || shared(s, x, Z) > 40 || shared(s, x, Z) < -RAIL) continue;
      least(0, a.hi[Z] < x.hi[Z] - 1 ? Infinity : reachOf(a, s, Z, 1));
      least(1, a.lo[Z] > x.lo[Z] + 1 ? Infinity : reachOf(a, s, Z, -1));
      if (shared(s, a, Z) > EPS) [1, -1].forEach((dir, k) => (walls[k] = Math.min(walls[k]!, reachOf(a, s, Y, dir as 1 | -1))));
    }
    if (walls[0] <= 20 && walls[1] <= 20) least(2, Math.min(walls[0], walls[1]));
    yield;
  }
  return { leaves, runs, pushed, pass: pushed.reduce((m, p) => Math.max(m, p.to - p.from), 0), laps, play };
}
const shift = (by: number) => (q: Float64Array): Float64Array => q.map((v, k) => (k % 3 === X ? v + by : v));
/** 끝까지 민 문짝들 */
export const pushedAt = (t: Track, p: Pushed): Open[] => t.leaves.map((leaf, i) => ({ leaf, m: null as unknown as Motion, deg: 0, go: shift(p.moves[i]!) }));
export { shift as slideBy };
/** 미는 문 뒤의 서랍: 어느 쪽으로 밀어도 걸리면 가장 많이 나온 것. 나오면 null */
export function* pullBehind(sight: Sight, d: Drawer, leaves: readonly Leaf[], t: Track, rooms: readonly boolean[]): Generator<void, { hit: Hit; at: Pushed } | null> {
  let best = null as { hit: Hit; at: Pushed } | null;
  // 넓게 열리는 것부터
  for (const at of [...t.pushed].sort((p, q) => q.to - q.from - p.to + p.from)) {
    const hit = yield* pullOf(sight, d, leaves, pushedAt(t, at), rooms, [], true);
    if (!hit) return null;
    if (!best || hit.at > best.hit.at + 0.01) best = { hit, at };
  }
  return best;
}

// ───────────────────────── 접는 문 ─────────────────────────

/** 접는 법: 문짝마다 deg에서의 자세. 더 접히지 않으면 null */
export interface Folding {
  fold: Fold;
  m: Motion;
  poses: ((deg: number) => ((u: number, v: number) => P2) | null)[];
}
const turn = (deg: number, [ju, jv]: P2, [tu, tv]: P2) => (u: number, v: number): P2 => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return [(u - ju) * c + (v - jv) * s + tu, -(u - ju) * s + (v - jv) * c + tv];
};
export function foldingOf(sight: Sight, fold: Fold, joints: readonly Joint[]): Folding {
  const [root] = fold.leaves;
  const m = motionOf(sight, root!, fold.side);
  const span = fold.leaves.map((x) => { const l = [m.s * (x.lo[m.a] - m.u0), m.s * (x.hi[m.a] - m.u0)].sort((p, q) => p - q); return [l[0]!, l[1]!] as const; });
  /** 앞의 문짝과 이은 축: 심이 있으면 그 가운데, 없으면 앞으로 나오는 이음은 뒤의, 줄에 남는 이음은 앞의 모서리 */
  const axis = fold.leaves.map((x, k): P2 => {
    if (!k) return [0, 0];
    const u = (span[k - 1]![1] + span[k]![0]) / 2;
    const irons = joints.find((j) => [j.a, j.b].includes(x) && [j.a, j.b].includes(fold.leaves[k - 1]!))?.irons ?? [];
    for (const i of irons) for (const t of sight.solids[i]!.bits ?? [sight.solids[i]!.tris]) {
      const rod = rodOf(t, sight.frame, m.axis);
      if (rod) { const p: P2 = [m.s * (rod.p[0] - m.u0), rod.p[1] - m.v0]; if (Math.abs(p[0] - u) < 20) return p; }
    }
    return [u, k % 2 ? 0 : -m.thick];
  });
  const poses: Folding['poses'] = [(deg) => swung(m, deg)];
  for (let k = 1; k < fold.leaves.length; k++) {
    const [before, j] = [poses[k - 1]!, axis[k]!];
    if (k % 2 === 0) {
      poses.push((deg) => { const p = before(deg); return p && turn(deg, j, p(j[0], j[1])); });
      continue;
    }
    // 끝을 잡는 자리: 뿌리의 축이 문의 변에서 떨어진 만큼 이 문짝의 끝에서 떨어진 데
    const [pu, line] = [m.pin ? m.pin[0] : 0, m.pin ? m.pin[1] : 0];
    const [du, dv] = [span[k]![1] - pu - j[0], line - j[1]];
    const [len, lean] = [Math.hypot(du, dv), Math.atan2(dv, du)];
    poses.push((deg) => {
      const p = before(deg);
      if (!p) return null;
      const to = p(j[0], j[1]);
      const rise = (line - to[1]) / len;
      return rise > 1 + 1e-9 ? null : turn((-(Math.asin(Math.min(1, rise)) - lean) * 180) / Math.PI, j, to);
    });
  }
  return { fold, m, poses };
}
/** 폭이 달라 더 접히지 않는 각. most까지 접히면 null */
export function boundOf({ poses }: Folding, most: number): number | null {
  const last = poses.at(-1)!;
  if (last(most)) return null;
  let [lo, hi] = [0, most];
  for (let k = 0; k < 24; k++) { const mid = (lo + hi) / 2; if (last(mid)) lo = mid; else hi = mid; }
  return lo;
}
/** 접다가 처음 걸리는 것. bound: 폭이 달라 더 접히지 않는 각 */
export function* foldOf(sight: Sight, f: Folding, most: number, rooms: readonly boolean[]): Generator<void, { hit: Hit | null; bound: number | null; deg: number }> {
  const { fold, m, poses } = f;
  const mine = (x: Leaf): number[] => [...x.own, ...x.along];
  const bound = boundOf(f, most);
  const movers = fold.leaves.map((x, k) => mine(x).map((i): Mover => ({ i, go: poses[k]! })));
  const spans = fold.leaves.flatMap(mine).map((i) => spanIn(sight, m, i));
  const [u0, u1, front] = [spans.reduce((a, s) => Math.min(a, s[0]), 0), spans.reduce((a, s) => Math.max(a, s[2]), 0), spans.reduce((a, s) => Math.min(a, s[1]), 0)];
  const deep = fold.leaves.reduce((n, x) => Math.max(n, wide(x, m.a)), 0) - front + m.thick;
  const twos: [Mover, Mover][] = [];
  // 손잡이는 이웃한 문짝과 그 손잡이에 부딪칠 수 있다. 문짝끼리는 접히는 면이 만날 뿐이다
  for (const [k, l] of movers.entries()) for (const n of movers.slice(k + 1)) for (const p of l) for (const q of n) if (fold.leaves.some((x) => x.along.includes(p.i) || x.along.includes(q.i))) twos.push([p, q]);
  const irons = fold.leaves.flatMap((x) => x.irons);
  const skip = new Set([...fold.leaves.flatMap(mine), ...irons, ...sight.near.filter((i) => sight.solids[i]!.hard && fold.leaves.some((x, k) => k > 0 && seamIron(sight.of(i), fold.leaves[k - 1]!, x, m.a)))]);
  const end = bound ?? most;
  const hit = yield* sweepOf(sight, m, movers.flat(), { skip, off: ([a, b, c, d]) => b > -SWING || d < -deep || c < u0 - deep || a > u1 + 1, step: Math.min(1, (90 * m.thick) / (Math.PI * deep)), most: end, rooms, twos });
  return { hit, bound, deg: Math.min(end, hit?.at ?? end) };
}
/** 두 문짝의 이은 변에 놓인 경첩인가: 문짝과 함께 돌므로 걸리는 것으로 보지 않는다 */
function seamIron(s: Seen, p: Leaf, q: Leaf, a: 0 | 2): boolean {
  const at = Math.max(p.lo[a], q.lo[a]);
  return wide(s, a) < 120 && s.lo[a] < at + 5 && s.hi[a] > at - 5 && s.lo[Y] < p.hi[Y] + 30 && s.hi[Y] > p.lo[Y] - 30;
}
/** deg만큼 접어 놓은 문짝들 */
export const foldedAt = (f: Folding, deg: number): Open[] => f.fold.leaves.map((leaf, k) => ({ leaf, m: f.m, deg, go: (q) => posedBy(q, f.m, f.poses[k]!(deg) ?? ((u, v) => [u, v])) }));
/** deg만큼 접었을 때: 뿌리 쪽 변에서 차지한 폭과, 닫힌 문의 앞면에서 나온 깊이 */
export function stackOf(sight: Sight, f: Folding, deg: number): { edge: number; out: number } {
  let [far, front] = [0, 0];
  for (const o of foldedAt(f, deg)) for (const i of [...o.leaf.own, ...o.leaf.along]) {
    const q = o.go!(sight.of(i).q);
    for (let k = 0; k < q.length; k += 3) {
      if (o.leaf.own.includes(i)) far = Math.max(far, f.m.s * (q[k + f.m.a]! - f.m.u0));
      front = Math.max(front, f.m.v0 - f.m.thick - q[k + 1]!);
    }
  }
  return { edge: f.m.u0 + f.m.s * far, out: front };
}
