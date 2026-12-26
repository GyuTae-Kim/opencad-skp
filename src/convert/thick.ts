/**
 * 619차: 판의 두께를 바꾼다(순수 셈, DOM 없음) — 고른 판의 두께가 달라질 때 이웃 판의 폭과 홈의 너비, 구멍의 자리가 함께 맞게 꼭짓점마다 얼마나 옮길지 낸다. 부르는 곳은 resize.ts다.
 * 전에는 만들기 전 점검이 「18 → 22」라고 말해도 사람이 모형에서 판을 다시 그리고 옆판의 홈과 밑판의 폭을 고쳐야 했다.
 *
 * - 가구의 바깥 크기를 그대로 둔다: 옆판은 바깥 면을, 밑판과 선반은 밑면을, 윗판은 윗면을, 칸막이는 가운데를 두고 두꺼워진다. 앞을 덮는 문과 서랍 앞판만 안쪽 면을 둔다(깊이가 달라진다). 어느 면을 둘지 사람이 고칠 수 있다
 * - 옮겨 간 면에 닿았거나 그 면의 홈에 든 부품은 그 끝이 따라간다(밑판이 짧아진다). 그쪽이 두께인 부품과 철물은 통째로 따라가고, 거기 닿은 것까지 잇는다(레일 → 서랍 옆판 → 서랍 밑판)
 * - 판의 면에서 판 구멍과 홈은 깊이를 지킨다. 옆면의 가운데에 있던 구멍과 홈, 내민 촉은 가운데를, 아니면 가까운 면에서의 거리를 지킨다. 이웃 판의 홈은 그 판의 너비대로, 맞댄 구멍은 그 구멍과 함께 옮긴다
 * - 나머지는 모두 제자리다. 옮겨 간 끝에서 60 mm 안의 구멍만 끝을 따라간다(캠과 다보)
 * - 지킬 수 없으면 짓지 않는다: 홈이 얇아진 판을 뚫음(out), 비스듬한 판(tilt), 마이터처럼 각이 달라지는 면(miter)
 * - 일의 양: 고른 판마다 부품의 수, 그 판과 이웃의 꼭짓점의 수 × 구멍의 수, 짧은 것마다 부품의 수
 */
import type { SizeReport, SizeStop, Thick } from '../app/protocol';
import type { V3 } from './remesh';
import { type Body, type Box, boxOf, type Feature, featuresOf, loopsOf, meet, Sets } from './resize';
import { runsAt } from './unmake';

type Axis = 0 | 1 | 2;
type Side = 0 | 1;
/** 닿은 것으로 볼 틈, 레일의 두께로 볼 가장 넓은 틈, 끝을 따라갈 거리, 경첩의 컵으로 볼 지름과 옆판의 안쪽 면까지의 거리(mm) */
const [TOUCH, SLIDE, FOLLOW, CUP, REACH] = [1, 30, 60, [20, 45], 45] as const;
const EPS = 0.01;
const OTHERS = { 0: [1, 2], 1: [2, 0], 2: [0, 1] } as const;

export interface Thickened {
  stops: SizeStop[];
  /** 부품마다 꼭짓점이 옮겨 갈 만큼(그대로면 null) */
  moves: (Float64Array | null)[];
  told: { i: number; axis: Axis; from: number; to: number; keep: 'lo' | 'mid' | 'hi' }[];
  /** 덮는 폭이 달라져 경첩의 자리나 받침을 살필 문(i)과 옆판(by), 그만큼 */
  lids: { i: number; by: number; more: number }[];
  /** 두 쪽에 닿아 모자라거나 남는 철물 */
  short: SizeReport['short'];
}
/** 두께인 쪽. 비스듬하거나 판이 아니면 −1 */
export const thinOf = (b: Body): number => (b.row >= 0 && b.iron < 0 && b.still.filter(Boolean).length === 1 ? b.still.indexOf(true) : -1);

/** 고른 판 하나의 꼭짓점들과, 이웃이 맞출 높이들 */
interface Own {
  by: Float64Array;
  /** 고리로 이어진 구멍마다의 상자와 옮겨 갈 만큼 */
  holes: { box: Box; by: number }[];
  levels: { t: number; by: number }[];
  /** 옆면의 것이 가운데를 지키면 얼마나 옮기나 */
  centre(p: number, q: number): number;
}

export function thicken(bodies: Body[], asks: readonly Thick[], a: Axis): Thickened {
  const out: Thickened = { stops: [], moves: bodies.map(() => null), told: [], lids: [], short: [] };
  const boxes = bodies.map((b) => boxOf(b.pts));
  const [b, c] = OTHERS[a];
  const wood = [...bodies.keys()].filter((k) => bodies[k]!.iron < 0);
  const over = (i: number, j: number): boolean => [b, c].every((x) => Math.min(boxes[i]![1][x], boxes[j]![1][x]) - Math.max(boxes[i]![0][x], boxes[j]![0][x]) > 0.5);
  /** j의 끝이 k의 그 면에 닿았거나 그 면으로 들어갔나. 꿰뚫고 지나간 것은 아니다 */
  const ends = (j: number, k: number, side: Side): boolean => {
    const [p, q] = [boxes[j]!, boxes[k]!];
    return over(j, k) && (side ? p[1][a] > q[1][a] + EPS && p[0][a] <= q[1][a] + TOUCH && p[0][a] > q[0][a] + 0.05 : p[0][a] < q[0][a] - EPS && p[1][a] >= q[0][a] - TOUCH && p[1][a] < q[1][a] - 0.05);
  };
  const board = (j: number): boolean => bodies[j]!.row >= 0 && bodies[j]!.iron < 0;
  /** 나란한 판이 그 면에 붙었나 */
  const flush = (k: number, side: Side): boolean => wood.some((j) => j !== k && board(j) && bodies[j]!.still[a] && over(j, k) && Math.abs(boxes[j]![1 - side]![a] - boxes[k]![side]![a]) <= TOUCH);
  const joints = (k: number, side: Side): boolean => wood.some((j) => j !== k && board(j) && !bodies[j]!.still[a] && ends(j, k, side));
  const all = boxOf(wood.flatMap((k) => boxes[k]!));
  function keepOf(k: number): 'lo' | 'mid' | 'hi' {
    const at = boxes[k]!;
    const [out0, out1] = [at[0][a] <= all[0][a] + TOUCH, at[1][a] >= all[1][a] - TOUCH];
    const [f0, f1] = [flush(k, 0), flush(k, 1)];
    const [j0, j1] = [joints(k, 0), joints(k, 1)];
    if (a === 1) {
      // 앞을 덮는 문 · 앞판: 뒤에 판들의 앞 끝이 있고, 앞에는 닿은 것이 없다
      const covers = wood.some((j) => j !== k && !bodies[j]!.still[a] && over(j, k) && boxes[j]![0][a] >= at[1][a] - TOUCH && boxes[j]![0][a] <= at[1][a] + 5);
      // 안에 든 문: 옆판의 앞 끝과 문의 앞면이 한 줄이다
      const inset = wood.some((j) => j !== k && !bodies[j]!.still[a] && Math.abs(boxes[j]![0][a] - at[0][a]) <= 3 && boxes[j]![1][a] > at[1][a] && [b, c].every((x) => boxes[j]![0][x] < at[1][x] + 5 && boxes[j]![1][x] > at[0][x] - 5));
      if (covers && !inset && !j0) return 'hi';
      return f0 !== f1 ? (f0 ? 'lo' : 'hi') : out1 && !out0 ? 'hi' : 'lo';
    }
    if (f0 !== f1) return f0 ? 'lo' : 'hi';
    if (a === 0) return j0 !== j1 ? (j1 ? 'lo' : 'hi') : j0 ? 'mid' : out0 !== out1 ? (out0 ? 'lo' : 'hi') : 'mid';
    // 윗판: 위에 아무 판도 없다
    const under = wood.some((j) => j !== k && board(j) && over(j, k) && boxes[j]![0][a] >= at[1][a] - TOUCH);
    return out1 || (j0 && !under) ? 'hi' : 'lo';
  }
  // ── 고른 판의 두 면 ──
  const lo = new Float64Array(bodies.length);
  const hi = new Float64Array(bodies.length);
  const picked = new Map<number, Own | null>();
  for (const { own, to, keep } of asks) for (const i of own) {
    const k = bodies.findIndex((x) => x.i === i);
    if (k < 0 || thinOf(bodies[k]!) !== a || picked.has(k)) continue;
    const from = boxes[k]![1][a] - boxes[k]![0][a];
    const d = to - from;
    if (Math.abs(d) < 0.005) continue;
    const how = keep ?? keepOf(k);
    [lo[k], hi[k]] = how === 'lo' ? [0, d] : how === 'hi' ? [0 - d, 0] : [0 - d / 2, d / 2];
    picked.set(k, null);
    out.told.push({ i, axis: a, from, to, keep: how });
  }
  if (!picked.size) return out;
  // ── 옮겨 간 면에 닿은 것들 ──
  const rigid = new Set<number>();
  const fixed = [new Set<number>(), new Set<number>()] as const;
  const queue: [k: number, side: Side, by: number][] = [...picked.keys()].flatMap((k) => ([[k, 0, lo[k]!], [k, 1, hi[k]!]] as [number, Side, number][]).filter((x) => x[2]));
  for (let n = 0; n < queue.length; n++) {
    const [k, side, by] = queue[n]!;
    const metal = bodies[k]!.iron >= 0;
    bodies.forEach((x, j) => {
      if (j === k || picked.has(j) || (metal && (x.iron >= 0 || !x.still[a]))) return;
      const near = side ? boxes[j]![0][a] - boxes[k]![1][a] : boxes[k]![0][a] - boxes[j]![1][a];
      const slides = a === 0 && x.row >= 0 && x.iron < 0 && x.still[a] && near > TOUCH && near <= SLIDE && over(j, k);
      if (!ends(j, k, side) && !slides) return;
      if (x.skew[a]) return void out.stops.push({ why: 'skew', axis: a, i: x.i });
      if (x.still[a]) {
        if (rigid.has(j)) { if (x.iron >= 0 && Math.abs(by - lo[j]!) > EPS && !out.short.some((q) => q.own.includes(x.i))) out.short.push({ own: bodies.flatMap((y) => (y.iron === x.iron ? [y.i] : [])), axis: a, by: side ? lo[j]! - by : by - lo[j]! }); return; }
        for (const m of x.iron < 0 ? [j] : bodies.flatMap((y, q) => (y.iron === x.iron ? [q] : []))) { rigid.add(m); lo[m] = hi[m] = by; queue.push([m, side, by]); }
      } else if (!fixed[side ? 0 : 1].has(j)) {
        fixed[side ? 0 : 1].add(j);
        (side ? lo : hi)[j] = by;
      }
    });
  }
  // 선반 받침과 나무 다보처럼 짧은 것은 길이를 지키고 닿은 쪽을 따라 통째로 옮긴다. 다른 끝이 옮겨 가지 않는 판에 닿은 받침목만 길이가 달라진다
  for (const side of [0, 1] as const) for (const j of fixed[side]) {
    const by = (side ? hi : lo)[j]!;
    if (fixed[1 - side]!.has(j) || boxes[j]![1][a] - boxes[j]![0][a] > FOLLOW) continue;
    const far = side ? 1 : 0;
    if (wood.some((k) => k !== j && ends(j, k, far) && Math.abs((far ? hi : lo)[k]! - by) > EPS)) continue;
    rigid.add(j);
    lo[j] = hi[j] = by;
  }
  // ── 꼭짓점마다 ──
  for (const k of picked.keys()) picked.set(k, ownOf(bodies[k]!, a, boxes[k]!, [lo[k]!, hi[k]!], out.stops));
  // 고른 판의 구멍에 든 다보와 캠은 그 구멍과 함께
  bodies.forEach((x, j) => {
    if (picked.has(j) || rigid.has(j)) return;
    for (const [k, own] of picked) {
      const [p, q] = [boxes[j]!, boxes[k]!];
      if (p[0][a] < q[0][a] - EPS || p[1][a] > q[1][a] + EPS || !meet(p, q, 0)) continue;
      const by = own!.holes.find((h) => p[0][a] >= h.box[0][a] - TOUCH && p[1][a] <= h.box[1][a] + TOUCH && [b, c].every((e) => Math.min(p[1][e], h.box[1][e]) - Math.max(p[0][e], h.box[0][e]) > 0.5))?.by;
      if (!by) continue;
      for (const m of x.iron < 0 ? [j] : bodies.flatMap((y, i) => (y.iron === x.iron ? [i] : []))) { rigid.add(m); lo[m] = hi[m] = by; }
      return;
    }
  });
  // 철물에 맞춘 구멍은 그대로 둔다: 경첩의 컵은 문에서의 자리가 정해져 있다(lids로 말한다)
  const gone = [...picked.keys(), ...rigid].filter((k) => bodies[k]!.iron < 0 && (lo[k] || hi[k]));
  bodies.forEach((x, j) => {
    if (picked.has(j)) return void (out.moves[j] = picked.get(j)!.by);
    if (rigid.has(j)) return void (out.moves[j] = new Float64Array(x.pts.length).fill(lo[j]!));
    const met = gone.filter((k) => meet(boxes[j]!, boxes[k]!, TOUCH));
    if (x.iron >= 0 || x.row < 0 || x.still[a] || (!met.length && !lo[j] && !hi[j])) return;
    const [from, to] = [boxes[j]![0][a], boxes[j]![1][a]];
    if (to + hi[j]! - from - lo[j]! < 1) return void out.stops.push({ why: 'part', axis: a, i: x.i });
    loopsOf(x);
    out.moves[j] = neighbour(x, j, met);
  });
  // ── 문이 덮는 폭 ──
  if (a !== 1) for (const { i } of out.told) {
    const k = bodies.findIndex((x) => x.i === i);
    for (const side of [0, 1] as const) {
      const by = side ? hi[k]! : lo[k]!;
      if (!by) continue;
      const face = boxes[k]![side]![a];
      for (const j of wood) {
        const x = bodies[j]!;
        if (j === k || !board(j) || !x.still[1] || boxes[j]![1][1] > boxes[k]![0][1] + TOUCH || boxes[j]![1][1] < boxes[k]![0][1] - 8 || boxes[j]![0][a] > boxes[k]![1][a] || boxes[j]![1][a] < boxes[k]![0][a]) continue;
        loopsOf(x);
        const cup = featuresOf(x, j, a, [boxes[j]![0][a], boxes[j]![1][a]]).some((f) => { const w = f.box[1][a] - f.box[0][a]; const at = (f.box[0][a] + f.box[1][a]) / 2; const deep = f.box[1][1] - f.box[0][1]; return !f.main && w >= CUP[0] && w <= CUP[1] && Math.abs(w - (f.box[1][a === 0 ? 2 : 0] - f.box[0][a === 0 ? 2 : 0])) < 1 && deep < boxes[j]![1][1] - boxes[j]![0][1] - 0.1 && (side ? at - face : face - at) > 0 - TOUCH && Math.abs(at - face) <= REACH; });
        if (cup && !out.lids.some((l) => l.i === x.i && l.by === i)) out.lids.push({ i: x.i, by: i, more: side ? by : 0 - by });
      }
    }
  }
  return out;

  /** 고르지 않은 판 하나: 두 끝과, 옮겨 간 판에 맞춘 홈과 구멍 */
  function neighbour(x: Body, j: number, met: readonly number[]): Float64Array {
    const [from, to] = [boxes[j]![0][a], boxes[j]![1][a]];
    const by = new Float64Array(x.pts.length);
    x.pts.forEach((p, i) => { by[i] = p[a] <= from + EPS ? lo[j]! : p[a] >= to - EPS ? hi[j]! : 0; });
    const list = featuresOf(x, j, a, [from, to]);
    const inside = (p: V3, k: number): boolean => [0, 1, 2].every((q) => p[q]! >= boxes[k]![0][q]! - TOUCH && p[q]! <= boxes[k]![1][q]! + TOUCH);
    const looks = (f: Feature): string => [0, 1, 2].map((q) => (f.box[1][q]! - f.box[0][q]!).toFixed(1)).concat([b, c].map((q) => (f.box[0][q] + f.box[1][q]).toFixed(1))).join();
    const many = new Map<string, number>();
    for (const f of list) if (!f.main) many.set(looks(f), (many.get(looks(f)) ?? 0) + 1);
    for (const f of list) {
      const free = f.ids.filter((i) => x.pts[i]![a] > from + EPS && x.pts[i]![a] < to - EPS);
      if (!f.main && f.end >= 0) { for (const i of f.ids) by[i] = f.end ? hi[j]! : lo[j]!; continue; }
      let left = free;
      for (const k of met) {
        const mine = f.main ? left.filter((i) => inside(x.pts[i]!, k)) : meet(f.box, boxes[k]!, TOUCH) ? left : [];
        if (!mine.length) continue;
        const [p, q] = [mine.reduce((m, i) => Math.min(m, x.pts[i]![a]), Infinity), mine.reduce((m, i) => Math.max(m, x.pts[i]![a]), -Infinity)];
        const [t0, t1] = [boxes[k]![0][a], boxes[k]![1][a]];
        if (p < t0 - TOUCH || q > t1 + TOUCH) continue;
        const own = picked.get(k);
        left = left.filter((i) => !mine.includes(i));
        // 그 판이 꼭 든 홈은 그 판의 너비대로. 한쪽 끝에 붙은 턱이면 한 줄뿐이다
        const wide = Math.abs(p - t0) <= TOUCH || Math.abs(q - t1) <= TOUCH;
        const hole = own?.holes.find((h) => Math.abs(h.box[0][a] + h.box[1][a] - p - q) <= 2 * TOUCH && meet(h.box, f.box, TOUCH));
        for (const i of mine) {
          const t = x.pts[i]![a];
          by[i] = !own ? lo[k]! : !f.main && hole ? hole.by : (f.main || wide) && Math.abs(t - t0) <= TOUCH ? lo[k]! : (f.main || wide) && Math.abs(t - t1) <= TOUCH ? hi[k]! : ((f.main || q - p < 0.1 ? levelAt(own, t) : undefined) ?? own.centre(p, q));
        }
      }
      if (!left.length) continue;
      if (f.main && f.end >= 0) { for (const i of left) by[i] = f.end ? hi[j]! : lo[j]!; continue; }
      // 옮겨 간 끝 곁의 캠과 다보. 늘어선 줄과, 움직이지 않는 판에 맞댄 것은 그대로다
      const end = lo[j] && f.box[0][a] - from <= FOLLOW ? lo[j]! : hi[j] && to - f.box[1][a] <= FOLLOW ? hi[j]! : 0;
      if (!end || (many.get(looks(f)) ?? 0) > 2) continue;
      // 면을 나눈 선까지 함께 든 것은 판의 변에 닿은 점을 빼고 본다
      const long = boxes[j]![1][b] - boxes[j]![0][b] > boxes[j]![1][c] - boxes[j]![0][c] ? b : c;
      const core = f.main ? f.ids.filter((i) => x.pts[i]![long] > boxes[j]![0][long] + EPS && x.pts[i]![long] < boxes[j]![1][long] - EPS) : [];
      const at = core.length ? boxOf(core.map((i) => x.pts[i]!)) : f.box;
      if (wood.some((k) => k !== j && !met.includes(k) && meet(at, boxes[k]!, TOUCH))) continue;
      for (const i of left) by[i] = end;
    }
    // 홈은 그 판보다 길 수 있고(뒤판의 뒤까지 켠 선반의 홈), 다른 홈이 벽을 끊기도 한다: 벽마다 그 판과 겹치나 보고, 한 줄로 이어진 벽을 함께 옮긴다
    const walls = x.faces.flatMap((f) => {
      const t = x.pts[f.tri[0]!]![a];
      return f.raw || Math.abs(f.n[a]) < 0.9999 || t <= from + EPS || t >= to - EPS ? [] : [{ t, ids: f.loops.flat(), box: boxOf(f.tri.map((i) => x.pts[i]!)), by: NaN }];
    });
    for (const w of walls) for (const k of met) {
      const [t0, t1] = [boxes[k]![0][a], boxes[k]![1][a]];
      // 막힌 홈의 끝처럼 그 판의 옆에 닿기만 한 벽도 그 판의 것이다
      const laps = [b, c].map((q) => Math.min(w.box[1][q], boxes[k]![1][q]) - Math.max(w.box[0][q], boxes[k]![0][q]));
      if (w.t < t0 - TOUCH || w.t > t1 + TOUCH || laps.some((v) => v < 0 - TOUCH) || laps.every((v) => v <= 0.5)) continue;
      const own = picked.get(k);
      w.by = !own ? lo[k]! : Math.abs(w.t - t0) <= TOUCH ? lo[k]! : Math.abs(w.t - t1) <= TOUCH ? hi[k]! : (levelAt(own, w.t) ?? own.centre(w.t, w.t));
      break;
    }
    const next = (p: Box, q: Box): boolean => ([[b, c], [c, b]] as const).some(([u, v]) => Math.min(p[1][u], q[1][u]) - Math.max(p[0][u], q[0][u]) > 0.5 && Math.max(p[0][v], q[0][v]) - Math.min(p[1][v], q[1][v]) <= FOLLOW);
    const done = walls.filter((w) => !Number.isNaN(w.by));
    for (const w of done) for (const v of walls) if (Number.isNaN(v.by) && Math.abs(v.t - w.t) < 0.05 && next(v.box, w.box)) { v.by = w.by; done.push(v); }
    for (const w of done) for (const i of w.ids) by[i] = w.by;
    return by;
  }
}

/** 그 판에서 그 높이의 것이 옮겨 가는 만큼 */
const levelAt = ({ levels }: Own, t: number): number | undefined => levels.reduce<{ t: number; by: number } | undefined>((m, l) => (Math.abs(l.t - t) <= 0.6 && (!m || Math.abs(l.t - t) < Math.abs(m.t - t)) ? l : m), undefined)?.by;
/** 고른 판의 꼭짓점들 */
function ownOf(x: Body, a: Axis, box: Box, [s0, s1]: readonly [number, number], stops: SizeStop[]): Own {
  const [b, c] = OTHERS[a];
  const [lo, hi] = [box[0][a], box[1][a]];
  loopsOf(x);
  const { pts } = x;
  const by = new Float64Array(pts.length);
  const near = (t: number): number => (t - lo < hi - t ? s0 : s1);
  const centre = (p: number, q: number): number => (Math.abs(p + q - lo - hi) <= 1.2 ? (s0 + s1) / 2 : near((p + q) / 2));
  const sets = new Sets(pts.length);
  const used = new Set<number>();
  for (const f of x.faces) for (const l of f.raw ? [f.tri] : f.loops) for (const i of l) { used.add(i); sets.join(l[0]!, i); }
  const comps = new Map<number, number[]>();
  for (const i of used) { const k = sets.find(i); const l = comps.get(k); if (l) l.push(i); else comps.set(k, [i]); }
  const list = [...comps.values()].map((ids) => { const at = boxOf(ids.map((i) => pts[i]!)); return { ids, at, lo: at[0][a] <= lo + EPS, hi: at[1][a] >= hi - EPS }; });
  const size = (q: Box): number => (q[1][b] - q[0][b]) + (q[1][c] - q[0][c]);
  const main = list.reduce((m, y) => (size(y.at) > size(m.at) ? y : m));
  const soup = (move: ArrayLike<number> | null): Float64Array => Float64Array.from(x.faces.flatMap((f) => f.tri.flatMap((i) => { const p: V3 = [...pts[i]!]; if (move) p[a] += move[i]!; return p; })));
  const q = soup(null);
  const every = Array.from({ length: q.length / 9 }, (_, k) => 9 * k);
  // ── 판의 면과 나란한 안쪽 면: 어느 쪽이 살인가 ──
  const inner = new Map<number, number>();
  const spots: [number, number][] = [];
  for (const f of x.faces) {
    if (Math.abs(f.n[a]) < 0.9999) continue;
    const t = pts[f.tri[0]!]![a];
    if (t <= lo + EPS || t >= hi - EPS) continue;
    // 가장 큰 삼각형의 가운데에서 조금 비킨 자리
    let [best, spot] = [-1, [0, 0] as [number, number]];
    for (let k = 0; k < f.tri.length; k += 3) {
      const [u, v, w] = [0, 1, 2].map((e) => pts[f.tri[k + e]!]!) as [V3, V3, V3];
      const area = Math.abs((v[b] - u[b]) * (w[c] - u[c]) - (v[c] - u[c]) * (w[b] - u[b]));
      if (area > best) [best, spot] = [area, [0.341 * u[b] + 0.352 * v[b] + 0.307 * w[b], 0.341 * u[c] + 0.352 * v[c] + 0.307 * w[c]]];
    }
    const r = runsAt(q, every, a, b, c, ...spot);
    const i = r.findIndex((v) => Math.abs(v - t) < 0.02);
    const own = comps.get(sets.find(f.loops[0]?.[0] ?? f.tri[0]!))!;
    const comp = list.find((y) => y.ids === own)!;
    let s = near(t);
    if (i >= 0) {
      const up = i % 2 === 1;
      const next = up ? r[i + 1] : r[i - 1];
      const past = up ? r[i - 1]! : r[i + 1]!;
      const at = boxOf(f.tri.map((k) => pts[k]!));
      /** 판의 한쪽 끝에만 닿은 좁은 것: 촉 */
      const tongue = ([[b, c], [c, b]] as const).some(([u, v]) => (at[0][u] <= box[0][u] + EPS) !== (at[1][u] >= box[1][u] - EPS) && at[1][u] - at[0][u] < at[1][v] - at[0][v]);
      if (comp !== main && comp.lo !== comp.hi) s = comp.hi ? s1 : s0;
      else if (next !== undefined) s = centre(Math.min(t, next), Math.max(t, next));
      else if (tongue && (up ? past > lo + EPS : past < hi - EPS)) s = centre(Math.min(t, past), Math.max(t, past));
      else s = up ? s1 : s0;
      spots.push(spot);
    }
    for (const k of f.raw ? f.tri : f.loops.flat()) inner.set(k, s);
  }
  const holes: Own['holes'] = [];
  for (const y of list) {
    const own = y === main ? null : y.lo !== y.hi ? (y.hi ? s1 : s0) : y.lo ? null : centre(y.at[0][a], y.at[1][a]);
    for (const i of y.ids) { const t = pts[i]![a]; by[i] = t <= lo + EPS ? s0 : t >= hi - EPS ? s1 : (inner.get(i) ?? own ?? near(t)); }
    if (own !== null && y !== main) holes.push({ box: y.at, by: own });
  }
  const levels = new Map<string, { t: number; by: number }>();
  for (const i of used) { const t = pts[i]![a]; levels.set(`${t.toFixed(2)} ${by[i]!.toFixed(3)}`, { t, by: by[i]! }); }
  // ── 지킬 수 있나 ──
  for (const f of x.faces) if (Math.abs(f.n[a]) > 0.01 && Math.abs(f.n[a]) < 0.9999 && f.tri.some((i) => Math.abs(by[i]! - by[f.tri[0]!]!) > 1e-6)) { stops.push({ why: 'miter', axis: a, i: x.i }); break; }
  const [n0, n1] = [lo + s0, hi + s1];
  let gone = 0;
  for (const i of used) { const t = pts[i]![a]; if (t <= lo + EPS || t >= hi - EPS) continue; const now = t + by[i]!; gone = Math.max(gone, n0 + Math.min(t - lo, 1) - now, now - n1 + Math.min(hi - t, 1)); }
  if (gone > EPS) stops.push({ why: 'out', axis: a, i: x.i, by: gone });
  else if (spots.length) {
    const next = soup(by);
    for (const spot of spots) {
      const [was, now] = [runsAt(q, every, a, b, c, ...spot), runsAt(next, every, a, b, c, ...spot)];
      if (was.length === now.length && now.every((v, k) => !k || v - now[k - 1]! > Math.min(0.1, (was[k]! - was[k - 1]!) / 2))) continue;
      stops.push({ why: 'hit', axis: a, i: x.i });
      break;
    }
  }
  return { by, holes, levels: [...levels.values()], centre };
}
