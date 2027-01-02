/**
 * 634차: 벽을 따라 늘어선 장들의 폭을 함께 바꾼 장면(순수 셈, DOM 없음) — 한 장을 넓히고 옆 장을 그만큼 줄인다. 장마다의 셈은 「크기를 바꾼 가구」의 것(resize.ts turn)을 그대로 부르고, 여기서는 장을 옮기고 함께 쓰는 판(이어진 상판 · 걸레받이 · 뒤를 덮는 판)을 줄의 새 자리에 맞춘다. 누구의 폭을 얼마로 할지는 app/rowjob.ts가 정한다.
 * 전에는 한 장의 폭만 바꿀 수 있어 줄 전체가 길어지거나 짧아졌고, 옆 장과 상판, 구멍은 사람이 다시 그려야 했다.
 *
 * - 줄의 자리마다 얼마나 옮겨 가는지를 하나로 정한다(Line): 장의 판이 선 데는 그 판과 함께, 늘거나 준 칸의 속은 가까운 쪽 판에서의 거리를 지킨다(가운데면 가운데를). 그래서 맞댄 두 상판의 끝은 같은 자리로 간다
 * - 함께 쓰는 판의 두 끝은 그 자리를 따라가고, 두께와 폭은 그대로다. 끝이 이음이면 이음 가까이의 홈(이음 볼트의 자리)도 이음과 함께 간다
 * - 구멍: 밑의 장과 맞댄 작은 구멍은 그 구멍과 함께, 한 칸 위의 큰 구멍들(개수대와 수전)은 가장 큰 것과 함께 한 덩이로 간다. 누운 판의 윤곽에서 따낸 자리는 벽이나 기둥의 것이라 그 자리에 둔다. 사람이 저마다 뒤집을 수 있다(flip)
 * - 636차: 따낸 자리가 누구의 것인지는 끝에서의 거리가 아니라 모양으로 본다(cutsOf). 벽 쪽 변에서 들어갔다 벽 쪽 변으로 나오면 벽의 것, 앞 변에서 그러면 밑의 장의 것이다. 판의 귀를 네모나게 따낸 것은 맞은편 토막에도 같은 깊이의 짝이 있으면 이음에 걸친 기둥이고, 맞은편 토막이 그 자리를 채우면 이음의 것이고, 둘 다 아니면 알 수 없어 짓지 않고 묻는다(post). 전에는 이음에서 40 mm 안의 기둥 자리가 이음을 따라 옮겨 갔다
 * - 지킬 수 없으면 짓지 않는다(stops · halts): 장이 줄어든 만큼 철물이 길다, 비스듬한 판이라 길이를 바꾸지 못한다, 구멍 밑으로 옆판이 들어온다, 구멍이 판의 끝에 걸치거나 서로 겹친다. 일부만 바꾼 것은 내지 않는다
 * - 635차: 폭을 나눈 다음 줄째로 높이나 깊이를 바꾼다(rise). 장마다 turn을 한 번 더 부르고, 함께 쓰는 판은 두 끝이 저마다 얼마나 옮겨 가는지(rowjob.ts raise)를 받아 그대로 옮기거나 늘린다. 상판의 구멍은 앞과 뒤 가운데 가까운 끝에서의 거리를 지키고(가운데면 가운데), 곁의 구멍과 그 속에 놓인 것이 함께 간다
 * - 일의 양: 장마다 turn 한 번(높이와 깊이를 바꾸면 저마다 한 번 더), 함께 쓰는 판마다 구멍의 수의 제곱과 밑의 장의 꼭짓점 한 번
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import type { RowAsk, RowHalt, RowReport, SceneParts } from '../app/protocol';
import type { PlateSheet } from './plates';
import type { V3 } from './remesh';
import { type Body, type Box, boxOf, closing, type Feature, featuresOf, hull, into, loopsOf, readBodies, type Resized, Sets, shiftAll, SLIM, turn, wasOf } from './resize';

const EPS = 0.01;
/** 가운데로 볼 차이, 목록에 적을 구멍, 이음과 큰 구멍에 딸린 것으로 볼 거리, 맞댄 구멍으로 볼 가장 큰 것과 틈, 상판의 밑으로 볼 거리, 구멍의 밑으로 들어온 것으로 볼 만큼, 홈으로 볼 가장 넓은 폭(mm) */
const [MID, WIDE, CLOSE, SMALL, TOUCH, BELOW, GRAIN, GROOVE] = [2, 20, 150, 60, 1, 60, 0.5, 40];

/** 높이가 그대로인 것 */
const STAY: [number, number] = [0, 0];
/** 줄 하나에 선 것: 처음 차지한 자리와, 세운 판(옆판 · 칸막이)마다 옮겨 간 만큼. 두 끝도 하나씩 든다 */
interface Stand { k: number; lo: number; hi: number; posts: { lo: number; hi: number; by: number }[] }
/** 줄의 자리 → 옮겨 갈 만큼과, 어느 것의 어느 칸인가(같은 칸이면 같은 글). 세운 판 위면 그 판과 함께, 판 사이면 가까운 쪽 판에서의 거리를 지킨다(가운데면 가운데를) */
class Line {
  constructor(private readonly l: readonly Stand[], /** 636차: 귀에서 옆 벽의 줄이 차지한 데. 거기는 그 끝과 함께다 */ private readonly corners: NonNullable<RowAsk['corners']> = []) {}
  on(x: number): number {
    return this.l.find((s) => x > s.lo - EPS && x < s.hi + EPS)?.k ?? -1;
  }
  at(x: number): { by: number; cell: string } {
    const { l } = this;
    for (const { end, deep } of l.length ? this.corners : []) { const s = l.at(end ? -1 : 0)!; const far = Math.min(deep, s.hi - s.lo - 1); if (end ? x > s.hi - far : x < s.lo + far) return { by: s.posts.at(end ? -1 : 0)!.by, cell: `귀 ${end}` }; }
    const near = (x0: number, x1: number, p: number, q: number, cell: string): { by: number; cell: string } => { const d = x - x0 - (x1 - x); return { by: Math.abs(d) <= MID ? (p + q) / 2 : d < 0 ? p : q, cell }; };
    const own = l.find((s) => x > s.lo - EPS && x < s.hi + EPS);
    if (own) {
      const n = own.posts.findIndex((p) => x < p.hi + EPS);
      const p = own.posts[n] ?? own.posts.at(-1)!;
      return x > p.lo - EPS || n < 1 ? { by: p.by, cell: `${own.k} ${n} 판` } : near(own.posts[n - 1]!.hi, p.lo, own.posts[n - 1]!.by, p.by, `${own.k} ${n}`);
    }
    const [left, right] = [l.filter((s) => s.hi <= x).at(-1), l.find((s) => s.lo >= x)];
    if (left && right) return near(left.hi, right.lo, left.posts.at(-1)!.by, right.posts[0]!.by, `${left.k}~${right.k}`);
    return left ? { by: left.posts.at(-1)!.by, cell: `${left.k}~` } : { by: right?.posts[0]!.by ?? 0, cell: '~' };
  }
}
/** 누운 판의 변을 따낸 자리. ids: 함께 옮길 꼭짓점, rim: 그 바닥이 판의 끝 변과 만나는 꼭짓점(귀를 따낸 것에만), box: 위에서 본 네모, back: 벽 쪽 변에서 들어간 것, end: 귀를 따낸 것이면 그 끝 */
interface Cut { ids: number[]; rim: number[]; box: Box; back: boolean; end: -1 | 0 | 1 }
/** 곧은 변으로 볼 어긋남과, 귀를 네모나게 따낸 것으로 볼 기울기(mm) */
const SQUARE = 0.5;
/** 세운 벽의 가로 변을 따라 앞이나 벽 쪽 변에서 안으로 들어갔다 나오는 길을 찾는다. 위와 밑에 모두 있는 꼭짓점만 본다: 밑에서 판 홈이나 이음 볼트의 자리는 따낸 자리가 아니다 */
function cutsOf(b: Body, box: Box): Cut[] {
  const out: Cut[] = [];
  /** 위에서 본 자리마다의 꼭짓점들 */
  const spots: { x: number; y: number; ids: number[] }[] = [];
  const cells = new Map<string, number[]>();
  const spotOf = (p: V3): number => { const [i, j] = [Math.round(p[0] / 0.1), Math.round(p[1] / 0.1)]; for (const a of [0, -1, 1]) for (const e of [0, -1, 1]) { const k = cells.get(`${i + a} ${j + e}`)?.find((n) => Math.hypot(spots[n]!.x - p[0], spots[n]!.y - p[1]) < 0.05); if (k !== undefined) return k; } const n = spots.push({ x: p[0], y: p[1], ids: [] }) - 1; cells.set(`${i} ${j}`, [...(cells.get(`${i} ${j}`) ?? []), n]); return n; };
  const at = b.pts.map(spotOf);
  b.pts.forEach((_, i) => spots[at[i]!]!.ids.push(i));
  const through = spots.map(({ ids }) => [0, 1].every((e) => ids.some((i) => Math.abs(b.pts[i]![2] - box[e]![2]) < SQUARE)));
  for (const e of [1, 0] as const) {
    const next = spots.map(() => new Set<number>());
    for (const f of b.faces) if (!f.raw && Math.abs(f.n[2]) < 0.01) for (const l of f.loops) l.forEach((p, k) => { const q = l[(k + 1) % l.length]!; if ([p, q].every((i) => Math.abs(b.pts[i]![2] - box[e][2]) < SQUARE) && at[p] !== at[q]) { next[at[p]!]!.add(at[q]!); next[at[q]!]!.add(at[p]!); } });
    const side = (n: number): -1 | 0 | 1 => (spots[n]!.x < box[0][0] + EPS ? 0 : spots[n]!.x > box[1][0] - EPS ? 1 : -1);
    for (const back of [true, false]) {
      const edge = (n: number): boolean => Math.abs(spots[n]!.y - box[+back]![1]) < SQUARE;
      for (const [n] of spots.entries()) {
        if (!edge(n) || side(n) >= 0 || !through[n]) continue;
        for (const first of next[n]!) {
          if (edge(first)) continue;
          const path = [n, first];
          while (path.length <= spots.length) { const k = path.at(-1)!; if (edge(k) || side(k) >= 0) break; const more = [...next[k]!].filter((q) => q !== path.at(-2)); if (more.length !== 1) break; path.push(more[0]!); }
          const last = path.at(-1)!;
          const [whole, end] = [edge(last) && side(last) < 0, side(last)];
          if (path.length < 3 || !path.every((k) => through[k]) || (!whole && (end < 0 || edge(last)))) continue;
          // 귀는 네모나게 따낸 것만: 깎거나 굴린 귀는 그 판의 끝의 것이다
          if (!whole && path.some((k, q) => q > 0 && Math.min(Math.abs(spots[k]!.x - spots[path[q - 1]!]!.x), Math.abs(spots[k]!.y - spots[path[q - 1]!]!.y)) > SQUARE)) continue;
          const own = whole ? path : path.slice(0, -1);
          const ids = own.flatMap((k) => spots[k]!.ids);
          if (out.some((c) => c.ids.includes(ids[0]!) || c.ids.includes(ids.at(-1)!))) continue;
          const seen = path.map((k): V3 => [spots[k]!.x, spots[k]!.y, box[0][2]]);
          out.push({ ids, rim: whole ? [] : [...spots[last]!.ids], box: hull([boxOf(seen), boxOf([[seen[0]![0], seen[0]![1], box[1][2]]])]), back, end: whole ? -1 : end });
        }
      }
    }
  }
  return out;
}
const mid = (b: Box, c: 0 | 1 | 2): number => (b[0][c] + b[1][c]) / 2;
const long = (b: Box, c: 0 | 1 | 2): number => b[1][c] - b[0][c];

/** shown: 찾은 범위. 나머지 부품은 처음 그대로 둔 온 장면을 짓는다 */
export function rowScene(scene: Scene3d, sheet: PlateSheet, ask: RowAsk, shown: SceneParts): Omit<Resized, 'report'> & { report: RowReport } {
  const irons = ask.members.flatMap((m) => m.irons);
  const read = readBodies(scene, sheet, { own: [...ask.members.flatMap((m) => m.own), ...ask.shared.map((s) => s.i)], irons, right: ask.right, front: ask.front });
  const { bodies, sight } = read;
  const first = hull(bodies.filter((b) => b.iron < 0).map((b) => boxOf(b.pts)));
  const report: RowReport = { size: [long(first, 0), long(first, 1), long(first, 2)], now: [0, 0, 0], axes: [], parts: [], groups: [], short: [], off: [], parted: [], opened: [], perched: [], flips: [], worse: [], stops: [], lines: new Float32Array(0), halts: [], holes: [] };
  const was = wasOf(scene, bodies, sight);
  const before = bodies.map((b) => b.pts);
  /** 앞의 쪽을 옮기기 앞의 꼭짓점 */
  let last = before;
  const at = new Map(bodies.map((b, k) => [b.i, k] as const));
  const world = ask.kits.map(({ at: l }) => Array.from({ length: l.length / 3 }, (_, k): V3 => into(sight, [l[3 * k]! / sight.mm, l[3 * k + 1]! / sight.mm, l[3 * k + 2]! / sight.mm])));
  // ── 줄에 선 것마다: 제 폭을 바꾸고 제자리로 ──
  const stands: (Stand & { tier: number })[] = [];
  ask.members.forEach((m, k) => {
    const own = [...new Set([...m.own, ...m.irons.flat()])].flatMap((i) => { const b = bodies[at.get(i) ?? -1]; return b ? [b] : []; });
    const wood = own.filter((b) => b.iron < 0);
    const [lo, hi] = ((b: Box): [number, number] => [b[0][0], b[1][0]])(hull((wood.some((b) => b.row >= 0) ? wood.filter((b) => b.row >= 0) : own).map((b) => boxOf(b.pts))));
    const all = wood.length ? hull(wood.map((b) => boxOf(b.pts))) : null;
    if (Math.abs(m.by) > EPS && all && !m.plate) {
      const got = turn(own, { to: [long(all, 0) + m.by, null, null], split: [m.split, { how: 'even' }, { how: 'even' }], parts: {}, groups: {}, kits: ask.kits }, 0, sight, world, undefined, m.arm ? (m.arm.end ? [all[1][0] - m.arm.deep, all[1][0]] : [all[0][0], all[0][0] + m.arm.deep]) : null);
      for (const q of ['parts', 'groups', 'short', 'off', 'parted', 'opened', 'stops'] as const) report[q] = [...report[q], ...got[q]] as never;
    }
    if (Math.abs(m.at) > EPS && !m.plate) for (const b of own) b.pts = b.pts.map(([x, y, z]) => [x + m.at, y, z]);
    // 문 사이의 틈이나 서랍 통의 옆은 자리를 정하지 않는다: 높이가 반 넘는 세운 판만
    const tall = all ? long(all, 2) : 0;
    const posts = wood.flatMap((b) => { const box = boxOf(before[at.get(b.i)!]!); return b.row >= 0 && b.still[0] && long(box, 0) <= SLIM && long(box, 2) >= 0.5 * tall ? [{ lo: box[0][0], hi: box[1][0], by: b.pts[0]![0] - before[at.get(b.i)!]![0]![0] }] : []; });
    stands.push({ k, lo, hi, posts: [{ lo, hi: lo, by: m.at }, ...posts, { lo: hi, hi, by: m.at + m.by }].sort((p, q) => p.lo - q.lo || p.hi - q.hi), tier: m.tier });
  });
  const lines = new Map([...new Set([...stands, ...ask.shared].map((s) => s.tier))].map((t) => [t, new Line(stands.filter((s) => s.tier === t).sort((a, b) => a.lo - b.lo), t ? [] : ask.corners)] as const));
  // ── 함께 쓰는 것 ──
  const pieces = [...ask.shared.filter((x) => x.set === undefined).map(({ i, tier }) => ({ i, line: lines.get(tier)! })), ...ask.members.flatMap((m, k) => (m.plate ? m.own.map((i) => ({ i, line: new Line([stands[k]!]) })) : []))]
    .flatMap(({ i, line }) => { const k = at.get(i); return k === undefined ? [] : [{ k, b: bodies[k]!, line, box: boxOf(bodies[k]!.pts) }]; });
  const loose = new Set([...pieces.map((p) => p.k), ...ask.shared.flatMap((x) => (x.set === undefined ? [] : [at.get(x.i) ?? -1]))]);
  const standing = bodies.flatMap((b, k) => (loose.has(k) ? [] : [{ b, was: before[k]!, box: boxOf(before[k]!) }]));
  // 늘리지 않은 철물이나 판이 아닌 것이 옆판 · 칸막이로 들어가나: 줄어든 칸보다 길다
  const jam = (c: 0 | 1 | 2, held: readonly { b: Body; was: V3[]; box: Box }[], narrow: ReadonlySet<number>): void => {
    const others = ([0, 1, 2] as const).filter((x) => x !== c);
    const walls = held.filter(({ b }) => b.iron < 0 && b.row >= 0 && b.still[c]).map((w) => ({ ...w, to: boxOf(w.b.pts) }));
    for (const { b, box } of held) {
      if ((b.row >= 0 && b.iron < 0) || !narrow.has(b.i)) continue;
      const to = boxOf(b.pts);
      const deep = walls.reduce((m, w) => { if (others.some((x) => Math.min(box[1][x], w.box[1][x]) - Math.max(box[0][x], w.box[0][x]) <= GRAIN)) return m; const over = (p: Box, q: Box): number => Math.max(0, Math.min(p[1][c], q[1][c]) - Math.max(p[0][c], q[0][c])); const more = over(to, w.to) - over(box, w.box); return Math.max(m, more); }, 0);
      if (deep > GRAIN) report.halts.push({ why: 'iron', i: b.i, by: deep, ...(c ? { axis: c } : {}) });
    }
  };
  jam(0, standing, new Set(ask.members.flatMap((m) => (m.by < -EPS ? [...m.own, ...m.irons.flat()] : []))));
  /** 밑의 장에 난 같은 자리의 구멍이 옮겨 간 만큼 */
  const mate = (f: Box): number | null => {
    let got: number | null = null;
    let n = 0;
    for (const { b, was: l, box } of standing) {
      if (([0, 1, 2] as const).some((c) => box[0][c] > f[1][c] + TOUCH || box[1][c] < f[0][c] - TOUCH)) continue;
      for (const [q, p] of l.entries()) {
        if (([0, 1, 2] as const).some((c) => p[c] < f[0][c] - TOUCH || p[c] > f[1][c] + TOUCH)) continue;
        const by = b.pts[q]![0] - p[0];
        if (got !== null && Math.abs(got - by) > EPS) return null;
        got = by;
        n++;
      }
    }
    return n >= 6 ? got : null;
  };
  /** 그 끝에 맞닿은 다른 판이 있나: 이음이다 */
  const seam = (k: number, x: number, box: Box): boolean => pieces.some((p) => p.k !== k && [p.box[0][0], p.box[1][0]].some((v) => Math.abs(v - x) <= 3) && ([1, 2] as const).every((c) => p.box[0][c] < box[1][c] - 1 && p.box[1][c] > box[0][c] + 1));
  /** 이음에 걸친 기둥인가: 맞닿은 토막의 그쪽 귀에도 같은 깊이로 따낸 자리가 있다 */
  const twinned = (k: number, c: Cut, box: Box): boolean => {
    const x = box[c.end as 0 | 1][0];
    return pieces.some((p) => p.k !== k && p.b.still[2] && Math.abs(p.box[1 - c.end]![0] - x) <= 3 && Math.min(p.box[1][2], box[1][2]) > Math.max(p.box[0][2], box[0][2]) && cutsOf((loopsOf(p.b), p.b), p.box).some((q) => q.end === 1 - c.end && Math.abs(q.box[0][1] - c.box[0][1]) <= 1));
  };
  /** 맞닿은 토막의 살이 그 귀를 채우나: 혀와 홈처럼 이음에 딸린 모양이다. 5 mm보다 좁은 것도 끝의 것으로 본다 */
  const filled = (k: number, c: Cut, box: Box): boolean => {
    const x = c.box[c.end ? 0 : 1][0];
    return long(c.box, 0) <= 5 || pieces.some((p) => p.k !== k && p.b.pts.some((q) => Math.abs(q[0] - x) <= 5 && q[1] >= c.box[0][1] - 5 && q[1] <= c.box[1][1] + 5 && q[2] > box[0][2] - 1 && q[2] < box[1][2] + 1));
  };
  const moves = new Map<Body, Float64Array>();
  /** 누운 판에 난 큰 구멍들: 그 속에 놓인 것(개수대의 그릇 · 수전)이 따라간다 */
  const wells: { box: Box; top: Box; by: number }[] = [];
  /** 구멍 속을 지나는 밑의 장의 철물이나 판이 아닌 것이 옮겨 간 만큼 */
  const bowl = (f: Box, top: Box): { b: Body; by: number } | null => {
    for (const { b, was: l, box } of standing) {
      if (b.row >= 0 || box[1][2] < top[0][2] + 1 || box[0][2] > top[1][2] - 1 || ([0, 1] as const).some((c) => box[0][c] < f[0][c] - 2 || box[1][c] > f[1][c] + 2)) continue;
      return { b, by: b.pts[0]![0] - l[0]![0] };
    }
    return null;
  };
  for (const { k, b, line, box } of pieces) {
    const [lo, hi] = [box[0][0], box[1][0]];
    const [e0, e1] = [line.at(lo).by, line.at(hi).by];
    const rigid = (by: number): void => void moves.set(b, new Float64Array(b.pts.length).fill(by));
    const grows = b.row >= 0 && !b.still[0] && !b.skew[0];
    if (!grows) {
      if (hi - lo <= SLIM || (b.row >= 0 && b.still[0])) rigid(line.at((lo + hi) / 2).by);
      else if (Math.abs(e0 - e1) <= EPS) rigid(e0);
      else if (b.row < 0 && ask.cut) { rigid(e0); report.short.push({ own: [b.i], axis: 0, by: e1 - e0 }); }
      else report.halts.push({ why: 'stiff', i: b.i, by: e1 - e0 });
      continue;
    }
    loopsOf(b);
    const lying = b.still[2];
    // 벽 쪽이나 앞에서 따낸 자리는 제 덩이로 가른다: 끝에서 가까우면 featuresOf는 끝의 것으로 묶는다
    const all = lying ? cutsOf(b, box) : [];
    /** 맞은편 토막이 채우는 귀: 이음에 딸린 모양이라 그 끝과 함께다 */
    const joints = new Set(all.filter((c) => c.end >= 0 && filled(k, c, box)));
    // 앞쪽 귀가 비었으면 기둥이 아니다: ㄱ자 상판의 안쪽 귀나 깊이가 다른 상판의 턱이다
    const cuts = all.filter((c) => c.end < 0 || c.back || joints.has(c));
    const cutOf = new Map(cuts.flatMap((c) => c.ids.map((p) => [p, c] as const)));
    const feats = featuresOf(b, k, 0, [lo, hi]).flatMap((f): Feature[] => { const ids = f.main ? f.ids.filter((p) => !cutOf.has(p)) : f.ids; return ids.length === f.ids.length ? [f] : ids.length ? [{ ...f, ids, box: boxOf(ids.map((p) => b.pts[p]!)) }] : []; });
    const carved = new Map(cuts.map((c) => [feats.push({ body: k, ids: c.ids, box: boxOf(c.ids.map((p) => b.pts[p]!)), main: true, end: -1, comp: -1, mouth: '' }) - 1, c] as const));
    const by = new Float64Array(feats.length).fill(NaN);
    const across = lying ? 1 : 2;
    const ends = [seam(k, lo, box), seam(k, hi, box)] as const;
    // 윤곽에서 따낸 자리: 밑변으로 이어진 두 벽이 하나다
    const sets = new Sets(feats.length);
    const of = new Map(feats.flatMap((f, n) => (f.main ? f.ids.map((p) => [p, n] as const) : [])));
    for (const f of b.faces) for (const l of f.raw ? [] : f.loops) l.forEach((p, q) => {
      const [m, n] = [of.get(p), of.get(l[(q + 1) % l.length]!)];
      if (m === undefined || n === undefined || m === n || carved.has(m) || carved.has(n)) return;
      const v = b.pts[p]![across];
      const [x, y] = [b.pts[p]![0], b.pts[l[(q + 1) % l.length]!]![0]];
      // 판의 바깥 변은 따낸 자리의 밑변이 아니다
      if (Math.abs(b.pts[l[(q + 1) % l.length]!]![across] - v) < EPS && v > box[0][across] + EPS && v < box[1][across] - EPS && line.at(x).cell.split(' ')[0] === line.at(y).cell.split(' ')[0]) sets.join(m, n);
    });
    // 누운 판의 넓은 구멍은 토막 상판을 거의 다 차지해도 크기를 지킨다(유리를 끼울 문의 틀이 아니다)
    if (lying) feats.forEach((f, n) => feats.forEach((g, o) => { if (o > n && !f.main && !g.main && f.comp === g.comp && Math.max(f.box[1][1], g.box[1][1]) - Math.min(f.box[0][1], g.box[0][1]) > GROOVE) sets.join(n, o); }));
    const groups = new Map<number, number[]>();
    feats.forEach((_, n) => { const r = sets.find(n); groups.set(r, [...(groups.get(r) ?? []), n]); });
    interface Hole { list: number[]; box: Box; cut: boolean; small: boolean; by: number; stay: boolean; cell: string; /** 636차: 모양으로 가른 따낸 자리 */ how?: Cut }
    const holes: Hole[] = [];
    /** 폭이 좁아 윤곽의 두 변이 한 덩이로 묶인 것(필러): 점마다 가까운 끝을 따라간다 */
    const both = new Set(feats.flatMap((f, n) => (f.main && f.box[0][0] <= lo + EPS && f.box[1][0] >= hi - EPS ? [n] : [])));
    for (const all of groups.values()) {
      const list = all.filter((n) => !both.has(n));
      if (!list.length) continue;
      const joint = carved.get(list[0]!);
      if (joint && joints.has(joint)) { for (const n of list) by[n] = joint.end ? e1 : e0; continue; }
      const end = list.find((n) => feats[n]!.end >= 0);
      // 판의 두 끝에서의 거리를 지키고 늘어나는 긴 홈: 두 끝이 저마다의 덩이로 온다(resize.ts featuresOf)
      const twin = list.length === 1 && !feats[list[0]!]!.main ? feats.findIndex((f, n) => n !== list[0] && !f.main && f.comp === feats[list[0]!]!.comp) : -1;
      if (twin >= 0) { by[list[0]!] = mid(feats[list[0]!]!.box, 0) < mid(feats[twin]!.box, 0) ? e0 : e1; continue; }
      const how = carved.get(list[0]!);
      const box2 = how?.box ?? hull(list.map((n) => feats[n]!.box));
      if (end !== undefined) { for (const n of list) { const f = feats[n]!; by[n] = f.end >= 0 ? (f.end ? e1 : e0) : feats[end]!.end ? e1 : e0; } continue; }
      holes.push({ list, box: box2, cut: feats[list[0]!]!.main, small: !how && Math.max(long(box2, 0), long(box2, across)) < WIDE, by: NaN, stay: false, cell: '', ...(how ? { how } : {}) });
    }
    // 긴 홈의 두 끝처럼 한 고리의 것이 두 끝을 따라가면 저마다다. 나머지는 왼쪽부터
    holes.sort((p, q) => mid(p.box, 0) - mid(q.box, 0) || mid(p.box, across) - mid(q.box, across));
    let nth = -1;
    for (const h of holes) {
      const x = line.at(mid(h.box, 0));
      [h.by, h.cell] = [x.by, x.cell];
      if (h.small) continue;
      nth++;
      // 셋째 수가 있으면 사람이 고른 답이고, 없으면(634 · 635차에 적은 것) 그때 정한 것과 반대로 한 것이다
      const said = ask.flip.find(([i, n]) => i === b.i && n === nth);
      h.stay = said ? (said[2] === undefined ? !(h.cut && lying) : said[2] === 1) : h.cut && lying && h.how?.back !== false;
      // ㄱ자 상판의 안쪽 귀처럼 폭이 없는 턱은 따낸 자리가 아니다: 그 자리에 두고 목록에 적지 않는다
      if (h.cut && !h.how && long(h.box, 0) < 1) continue;
      report.holes.push({ i: b.i, nth, at: mid(h.box, 0) - lo, by: 0, size: [long(h.box, 0), long(h.box, across)], ...(h.cut ? { cut: true as const } : {}), ...(h.stay ? { stay: true as const } : {}), on: line.on(mid(h.box, 0)) });
    }
    // 한 장 위에서 가까이 있거나 한 칸에 든 것은 한 덩이다(개수대와 수전)
    const big = holes.filter((h) => !h.small && !h.stay);
    const near = (p: Hole, q: Hole): number => ([0, across] as const).reduce((m, c) => Math.max(m, q.box[0][c] - p.box[1][c], p.box[0][c] - q.box[1][c]), -Infinity);
    const flock = new Sets(big.length);
    big.forEach((p, i) => big.forEach((q, j) => { if (j > i && line.on(mid(p.box, 0)) === line.on(mid(q.box, 0)) && (p.cell === q.cell || near(p, q) <= CLOSE)) flock.join(i, j); }));
    const area = (h: Hole): number => long(h.box, 0) * long(h.box, across);
    for (const [i, h] of big.entries()) { const lead = big.reduce((m, q, j) => (flock.find(i) === flock.find(j) && area(q) > area(m) ? q : m), h); h.by = (lying ? bowl(lead.box, box)?.by : undefined) ?? line.at(mid(lead.box, 0)).by; }
    /** 뚫리지 않은 것: 이음 볼트의 자리일 수 있다 */
    const blind = (h: Hole): boolean => { const c = lying ? 2 : 1; return long(h.box, c) < long(box, c) - 1; };
    for (const h of holes) {
      if (h.stay) {
        h.by = 0;
        // 귀를 따낸 자리: 이음이나 끝이 옮겨 가면 맞은편 토막의 짝과 함께일 때만 그 자리에 둘 수 있다
        const e = h.how && h.how.end >= 0 ? ends[h.how.end as 0 | 1] && twinned(k, h.how, box) ? 0 : h.how.end ? e1 : e0 : 0;
        if (Math.abs(e) > EPS) report.halts.push({ why: 'post', i: b.i, by: e });
        continue;
      }
      if (h.how && h.how.end >= 0) { h.by = h.how.end ? e1 : e0; continue; }
      const tied = Math.max(long(h.box, 0), long(h.box, across)) <= SMALL ? mate(h.box) : null;
      if (tied !== null) h.by = tied;
      else if (ends[0] && blind(h) && h.box[1][0] - lo <= CLOSE) h.by = e0;
      else if (ends[1] && blind(h) && hi - h.box[0][0] <= CLOSE) h.by = e1;
      else if (h.small) {
        // 큰 구멍의 둘레에 모인 것(고정 집게의 구멍)은 그 구멍과 함께
        const host = holes.filter((q) => !q.small && near(h, q) <= CLOSE).sort((p, q) => near(h, p) - near(h, q))[0];
        if (host) h.by = host.stay ? 0 : host.by;
      }
    }
    let n2 = -1;
    for (const h of holes) { for (const n of h.list) by[n] = h.by; if (!h.small) { n2++; const told = report.holes.find((x) => x.i === b.i && x.nth === n2); if (told) told.by = h.by; } }
    // ── 지킬 수 있나 ──
    const now = (f: Feature, n: number): [number, number] => [f.box[0][0] + by[n]!, f.box[1][0] + by[n]!];
    if (hi + e1 - lo - e0 < 1) report.stops.push({ why: 'part', axis: 0, i: b.i });
    feats.forEach((f, n) => {
      if (both.has(n)) return;
      const [p, q] = now(f, n);
      const [m0, m1] = [f.box[0][0] - lo, hi - f.box[1][0]];
      if (f.end < 0) { const less = Math.max(lo + e0 + Math.min(m0, 1) - p, q + Math.min(m1, 1) - hi - e1); if (less > EPS) report.halts.push({ why: 'out', i: b.i, by: less }); }
      for (let o = n + 1; o < feats.length; o++) {
        const g = feats[o]!;
        const d = by[o]! - by[n]!;
        if (both.has(o) || Math.abs(d) <= EPS || ([1, 2] as const).some((c) => f.box[0][c] > g.box[1][c] - EPS || g.box[0][c] > f.box[1][c] - EPS)) continue;
        const [r, s] = now(g, o);
        // 저마다의 구멍은 서로 지나쳐도 된다(resize.ts와 같음): 새 자리에서 겹치지만 않으면 된다. 윤곽을 지나치거나 한 홈의 두 끝이 뒤바뀌면 안 된다
        if (!f.main && !g.main && f.comp !== g.comp) { const over = Math.min(q, s) - Math.max(p, r); if (over > EPS) report.halts.push({ why: 'hit', i: b.i, by: over }); continue; }
        const order = mid(f.box, 0) <= mid(g.box, 0);
        if (order ? q > r + EPS && (f.box[1][0] <= g.box[0][0] + EPS || q > s) : s > p + EPS && (g.box[1][0] <= f.box[0][0] + EPS || s > q)) report.halts.push({ why: 'hit', i: b.i, by: order ? q - r : s - p });
      }
    });
    const out = new Float64Array(b.pts.length);
    b.pts.forEach((p, q) => { out[q] = p[0] - lo < hi - p[0] ? e0 : e1; });
    feats.forEach((f, n) => { if (!both.has(n)) for (const p of f.ids) out[p] = by[n]!; });
    moves.set(b, out);
    // 구멍의 밑으로 옆판이나 칸막이가 새로 들어오나
    if (lying) for (const h of holes) {
      if (h.cut || h.small || long(h.box, 2) < long(box, 2) - 1) continue;
      wells.push({ box: h.box, top: box, by: h.by });
      const sunk = bowl(h.box, box);
      if (sunk && Math.abs(sunk.by - h.by) > GRAIN) report.halts.push({ why: 'under', i: b.i, j: sunk.b.i, by: Math.abs(sunk.by - h.by) });
      for (const s of standing) {
        if (s.b.iron < 0 && !(s.b.row >= 0 && s.b.still[0])) continue;
        if (s.box[1][2] > box[0][2] + 1 || s.box[1][2] < box[0][2] - BELOW || Math.min(s.box[1][1], h.box[1][1]) - Math.max(s.box[0][1], h.box[0][1]) <= GRAIN) continue;
        const to = boxOf(s.b.pts);
        const over = (q: Box, d: number): number => Math.min(q[1][0], h.box[1][0] + d) - Math.max(q[0][0], h.box[0][0] + d);
        const [old, less] = [Math.max(0, over(s.box, 0)), over(to, h.by)];
        if (less > old + GRAIN) report.halts.push({ why: 'under', i: b.i, j: s.b.i, by: less });
      }
    }
  }
  // 늘리지 않고 통째로 옮기는 것: 구멍 속에 놓였으면 그 구멍과, 아니면 밑의 자리와 함께
  const stood = ask.shared.some((x) => x.set !== undefined) ? standing.map((s) => ({ ...s, to: boxOf(s.b.pts) })) : [];
  for (const set of new Set(ask.shared.flatMap((x) => (x.set === undefined ? [] : [x.set])))) {
    const own = ask.shared.filter((x) => x.set === set);
    const l = own.flatMap(({ i }) => { const b = bodies[at.get(i) ?? -1]; return b ? [b] : []; });
    if (!l.length) continue;
    const box = hull(l.map((b) => boxOf(b.pts)));
    const well = wells.find((w) => ([0, 1] as const).every((c) => mid(box, c) > w.box[0][c] - 1 && mid(box, c) < w.box[1][c] + 1) && box[1][2] > w.top[0][2] - 1 && box[0][2] < w.top[1][2] + 50);
    const line = lines.get(own[0]!.tier)!;
    const [e0, e1] = [line.at(box[0][0]).by, line.at(box[1][0]).by];
    // 여러 장에 걸쳐 놓였는데 두 끝이 달리 가면 통째로 옮겨서는 맞지 않는다
    if (!well && line.on(box[0][0] + 1) !== line.on(box[1][0] - 1) && line.on(box[0][0] + 1) >= 0 && line.on(box[1][0] - 1) >= 0 && Math.abs(e0 - e1) > EPS) {
      if (ask.cut) report.short.push({ own: l.map((b) => b.i), axis: 0, by: e1 - e0 });
      else { report.halts.push({ why: 'stiff', i: l[0]!.i, by: e1 - e0 }); continue; }
    }
    const by = well?.by ?? line.at(mid(box, 0)).by;
    for (const b of l) moves.set(b, new Float64Array(b.pts.length).fill(by));
    // 좁아진 자리에 놓인 가전: 둘레의 장에 새로 파고들면 들어가지 않는다
    let worst: RowHalt | null = null;
    for (const b of l) {
      const from = boxOf(b.pts);
      for (const s of stood) {
        const bite = (p: Box, by: number): number => ([0, 1, 2] as const).reduce((m, c) => Math.min(m, Math.min(p[1][c], from[1][c] + (c ? 0 : by)) - Math.max(p[0][c], from[0][c] + (c ? 0 : by))), Infinity);
        const now = bite(s.to, by);
        if (now > Math.max(0, bite(s.box, 0)) + GRAIN && now > (worst?.by ?? 0)) worst = { why: 'bite', i: b.i, j: s.b.i, by: now };
      }
    }
    if (worst) report.halts.push(worst);
  }
  const fine = (): boolean => !report.stops.length && !report.halts.length;
  const dropped = (): void => { if (ask.cut) report.halts = report.halts.filter((x) => x.why !== 'iron'); };
  dropped();
  if (fine()) shiftAll([...moves.keys()], [...moves.values()], 0, report.stops);
  // ── 635차: 높이(2)와 깊이(1) ──
  for (const c of [2, 1] as const) {
    if (!fine() || ![...ask.members, ...ask.shared].some((m) => (c === 2 ? m.up : m.out))) continue;
    rise(c);
    dropped();
  }
  // 줄의 두 끝이 그대로여도 속이 옮겨 갔다: 둘레와의 사이를 늘 본다
  if (report.halts.length && !report.stops.length) return { report, checks: [] };
  return { ...closing(scene, sheet, read, was, report, shown, [0, ...([1, 2] as const).filter((c) => [...ask.members, ...ask.shared].some((m) => (c === 2 ? m.up : m.out)))]), report };

  /** 줄째로 한 쪽을 바꾼다. c: 1 깊이(앞이 0, 뒤가 +), 2 높이 */
  function rise(c: 1 | 2): void {
    const start = bodies.map((b) => b.pts);
    const boxes = start.map((p) => boxOf(p));
    // 틀의 구멍도 앞의 쪽에서 옮긴 자리로: 가장 가까운 꼭짓점과 함께
    for (const l of world) for (const p of l) { let [best, by]: [number, V3] = [Infinity, [0, 0, 0]]; last.forEach((pts, k) => pts.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < best) { const r = start[k]![i]!; [best, by] = [d, [r[0] - q[0], r[1] - q[1], r[2] - q[2]]]; } })); for (const x of [0, 1, 2] as const) p[x] += by[x]; }
    last = start;
    const slide = (b: Body, by: number): void => { if (Math.abs(by) > EPS) b.pts = b.pts.map((p) => { const q: V3 = [...p]; q[c] += by; return q; }); };
    /** 처음 끝(앞 · 밑)과 맞은 끝(뒤 · 위)이 옮겨 갈 만큼 */
    const ends = (m: { up?: [number, number]; out?: number | [number, number] }): [number, number] => (c === 2 ? (m.up ?? STAY) : Array.isArray(m.out) ? [0 - m.out[1], 0 - m.out[0]] : [0 - (m.out ?? 0), 0]);
    const loose: { k: number; e: [number, number] }[] = [];
    const sets = new Map<number, { ks: number[]; by: number }>();
    const narrow = new Set<number>();
    for (const m of ask.members) {
      const [e0, e1] = ends(m);
      // 필러는 앞을 보고 선 얇은 판이라 깊이를 바꾸면 통째로 나온다
      if (m.plate) { for (const i of m.own) { const k = at.get(i); if (k !== undefined) loose.push({ k, e: [e0, c === 1 ? e0 : e1] }); } continue; }
      const own = [...new Set([...m.own, ...m.irons.flat()])].flatMap((i) => { const b = bodies[at.get(i) ?? -1]; return b ? [b] : []; });
      const wood = own.filter((b) => b.iron < 0);
      if (!wood.length) continue;
      if (Math.abs(e1 - e0) > EPS) {
        const to: [number | null, number | null, number | null] = [null, null, null];
        to[c] = long(hull(wood.map((b) => boxOf(b.pts))), c) + e1 - e0;
        const got = turn(own, { to, split: [{ how: 'even' }, m.split, m.split], parts: {}, groups: {}, kits: ask.kits }, c, sight, world);
        for (const q of ['parts', 'groups', 'short', 'off', 'parted', 'opened', 'stops'] as const) report[q] = [...report[q], ...got[q]] as never;
        if (e1 < e0) for (const i of [...m.own, ...m.irons.flat()]) narrow.add(i);
      }
      for (const b of own) slide(b, e0);
    }
    for (const x of ask.shared) {
      const k = at.get(x.i);
      if (k === undefined) continue;
      const e = ends(x);
      if (x.set === undefined) loose.push({ k, e }); else { const had = sets.get(x.set); if (had) had.ks.push(k); else sets.set(x.set, { ks: [k], by: e[0] }); }
    }
    const taken = new Set([...loose.map((x) => x.k), ...[...sets.values()].flatMap((x) => x.ks)]);
    const held = bodies.flatMap((b, k) => (taken.has(k) ? [] : [{ b, was: start[k]!, box: boxes[k]! }]));
    jam(c, held, narrow);
    /** 밑의 장에 난 같은 자리의 구멍이 옮겨 간 만큼 */
    const tied = (f: Box): number | null => {
      let [got, n]: [number | null, number] = [null, 0];
      for (const { b, was: l, box } of held) {
        if (([0, 1, 2] as const).some((x) => box[0][x] > f[1][x] + TOUCH || box[1][x] < f[0][x] - TOUCH)) continue;
        for (const [q, p] of l.entries()) {
          if (([0, 1, 2] as const).some((x) => p[x] < f[0][x] - TOUCH || p[x] > f[1][x] + TOUCH)) continue;
          const by = b.pts[q]![c] - p[c];
          if (got !== null && Math.abs(got - by) > EPS) return null;
          [got, n] = [by, n + 1];
        }
      }
      return n >= 6 ? got : null;
    };
    /** 누운 판의 큰 구멍이 옮겨 간 만큼: 그 속에 놓인 것이 따라간다 */
    const wells: { box: Box; top: Box; by: number; i: number }[] = [];
    const moved = new Map<Body, Float64Array>();
    for (const { k, e: [e0, e1] } of loose) {
      const b = bodies[k]!;
      const box = boxes[k]!;
      const [lo, hi] = [box[0][c], box[1][c]];
      const lying = b.still[2];
      if (Math.abs(e0 - e1) <= EPS) {
        if (Math.abs(e0) > EPS) moved.set(b, new Float64Array(b.pts.length).fill(e0));
      } else if (b.row < 0 || b.still[c] || b.skew[c]) { report.halts.push({ why: 'stiff', i: b.i, by: e1 - e0 }); continue; }
      else if (hi + e1 - lo - e0 < 1) { report.stops.push({ why: 'part', axis: c, i: b.i }); continue; }
      const feats = (loopsOf(b), featuresOf(b, k, c, [lo, hi]));
      const by = new Float64Array(feats.length).fill(e0);
      // 벽에서 따낸 자리는 깊이가 달라져도 벽에서의 깊이를 지킨다(반보다 깊은 기둥도). 앞에서 따낸 자리는 앞과 함께다
      const cuts = c === 1 && lying && Math.abs(e0 - e1) > EPS ? cutsOf(b, box) : [];
      const sunk = new Map(cuts.flatMap((q) => [...q.ids, ...q.rim].map((p) => [p, q.back ? e1 : e0] as const)));
      if (Math.abs(e0 - e1) > EPS) {
        const nearer = (f: Box): number => { const [m0, m1] = [f[0][c] - lo, hi - f[1][c]]; return Math.abs(m0 - m1) <= MID ? (e0 + e1) / 2 : m0 < m1 ? e0 : e1; };
        // 가까이 있는 구멍은 가장 큰 것과 한 덩이다(개수대와 수전)
        const holes = feats.flatMap((f, n) => (f.main || f.end >= 0 ? [] : [n]));
        const flock = new Sets(feats.length);
        const apart = (p: Box, q: Box): number => ([0, lying ? 1 : 2] as const).reduce((m, x) => Math.max(m, q[0][x] - p[1][x], p[0][x] - q[1][x]), -Infinity);
        for (const [x, n] of holes.entries()) for (const o of holes.slice(x + 1)) if (feats[n]!.comp === feats[o]!.comp ? long(feats[n]!.box, 0) > GROOVE : lying && apart(feats[n]!.box, feats[o]!.box) <= CLOSE) flock.join(n, o);
        // 넓은 구멍은 앞과 뒤의 두 덩이로 오기도 한다: 고리마다 두른 네모로 견준다
        const around = (n: number): Box => hull(holes.filter((o) => feats[o]!.comp === feats[n]!.comp).map((o) => feats[o]!.box));
        const size = (n: number): number => { const q = around(n); return long(q, 0) * long(q, lying ? 1 : 2); };
        feats.forEach((f, n) => {
          if (f.end >= 0) { by[n] = f.end ? e1 : e0; return; }
          if (f.main) { by[n] = nearer(f.box); return; }
          const all = holes.filter((o) => flock.find(o) === flock.find(n));
          by[n] = (Math.max(long(f.box, 0), long(f.box, lying ? 1 : 2)) <= SMALL ? tied(f.box) : null) ?? nearer(around(all.reduce((m, q) => (size(q) > size(m) ? q : m))));
        });
        // 지킬 수 있나: 구멍이 판의 끝에 걸치거나 서로 겹치면 짓지 않는다
        feats.forEach((f, n) => {
          const [p, q] = [f.box[0][c] + by[n]!, f.box[1][c] + by[n]!];
          const [m0, m1] = [f.box[0][c] - lo, hi - f.box[1][c]];
          if (f.end < 0) { const less = Math.max(lo + e0 + Math.min(m0, 1) - p, q + Math.min(m1, 1) - hi - e1); if (less > EPS) report.halts.push({ why: 'out', i: b.i, by: less }); }
          for (let o = n + 1; o < feats.length; o++) {
            const g = feats[o]!;
            if (Math.abs(by[o]! - by[n]!) <= EPS || ([0, 1, 2] as const).some((x) => x !== c && (f.box[0][x] > g.box[1][x] - EPS || g.box[0][x] > f.box[1][x] - EPS))) continue;
            const over = Math.min(q, g.box[1][c] + by[o]!) - Math.max(p, g.box[0][c] + by[o]!);
            if (over > EPS && over > Math.min(f.box[1][c], g.box[1][c]) - Math.max(f.box[0][c], g.box[0][c]) + EPS) report.halts.push({ why: 'hit', i: b.i, by: over });
          }
        });
        const to = new Float64Array(b.pts.length);
        b.pts.forEach((p, q) => { to[q] = p[c] - lo < hi - p[c] ? e0 : e1; });
        feats.forEach((f, n) => { for (const p of f.ids) to[p] = by[n]!; });
        for (const [p, v] of sunk) to[p] = v;
        for (const q of cuts) { const left = q.back ? q.box[0][1] + e1 - lo - e0 : hi + e1 - q.box[1][1] - e0; if (left < 1) report.halts.push({ why: 'out', i: b.i, by: 1 - left }); }
        moved.set(b, to);
      }
      // 넓은 구멍은 앞과 뒤의 두 덩이로 오기도 한다: 고리마다 하나로 본다
      if (lying) feats.forEach((f, n) => { if (f.main || feats.findIndex((g) => g.comp === f.comp) !== n) return; const q = hull(feats.filter((g) => g.comp === f.comp).map((g) => g.box)); if (Math.max(long(q, 0), long(q, 1)) >= WIDE && long(q, 2) >= long(box, 2) - 1) wells.push({ box: q, top: box, by: by[n]!, i: b.i }); });
    }
    const inWell = (b: Box): (typeof wells)[number] | undefined => wells.find((w) => ([0, 1] as const).every((x) => mid(b, x) > w.box[0][x] - 1 && mid(b, x) < w.box[1][x] + 1) && b[1][2] > w.top[0][2] - 1 && b[0][2] < w.top[1][2] + 50);
    for (const { ks, by } of sets.values()) {
      const to = inWell(hull(ks.map((k) => boxes[k]!)))?.by ?? by;
      for (const k of ks) moved.set(bodies[k]!, new Float64Array(bodies[k]!.pts.length).fill(to));
    }
    // 장의 묶음에 든 개수대의 그릇도 구멍을 따라간다
    for (const { b, was: l, box } of held) { if (b.row >= 0 && b.iron < 0) continue; const w = inWell(box); if (!w || box[1][0] > w.box[1][0] + 2 || box[0][0] < w.box[0][0] - 2) continue; const now = b.pts[0]![c] - l[0]![c]; slide(b, w.by - now); }
    // 구멍의 밑으로 옆판이나 가로대가 새로 들어오나
    for (const w of wells) for (const { b, box } of held) {
      if (b.iron < 0 && !(b.row >= 0 && (b.still[c] || long(box, 1) <= SLIM))) continue;
      if (inWell(box) || box[1][2] > w.top[0][2] + 1 || box[1][2] < w.top[0][2] - BELOW || Math.min(box[1][0], w.box[1][0]) - Math.max(box[0][0], w.box[0][0]) <= GRAIN) continue;
      const over = (q: Box, d: number): number => Math.min(q[1][1], w.box[1][1] + d) - Math.max(q[0][1], w.box[0][1] + d);
      const [old, now] = [Math.max(0, over(box, 0)), c === 1 ? over(boxOf(b.pts), w.by) : 0];
      if (now > old + GRAIN) report.halts.push({ why: 'under', i: w.i, j: b.i, by: now });
    }
    if (fine()) shiftAll([...moved.keys()], [...moved.values()], c, report.stops);
    // 놓인 자리가 얕아지거나 낮아져 가전이 둘레의 판으로 파고들면 들어가지 않는다
    if (fine()) for (const { ks } of sets.values()) for (const k of ks) {
      const now = boxOf(bodies[k]!.pts);
      for (const o of bodies.keys()) {
        if (ks.includes(o) || bodies[o]!.row < 0) continue;
        const bite = (p: Box, q: Box): number => ([0, 1, 2] as const).reduce((m, x) => Math.min(m, Math.min(p[1][x], q[1][x]) - Math.max(p[0][x], q[0][x])), Infinity);
        const more = bite(now, boxOf(bodies[o]!.pts));
        if (more > Math.max(0, bite(boxes[k]!, boxes[o]!)) + GRAIN) { report.halts.push({ why: 'bite', i: bodies[k]!.i, j: bodies[o]!.i, by: more }); break; }
      }
    }
  }
}
