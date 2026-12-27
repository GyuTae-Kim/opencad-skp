/**
 * 589차: 조립 그림의 떨어뜨리기 — 부품마다 어느 쪽으로 얼마나, 몇째에 움직이나(순수 셈, DOM 없음). apartview.ts가 누를 때 받아 쓴다.
 * 단계로 나눠 진행하는 꼴(moves의 [단계, x, y, z]와 그 진행 — part)은 같은 주인의 OpenCAD STEP 뷰어 src/app/explode.ts에서 옮겼다. 방향과 거리를 정하는 셈은 이 앱의 것이다.
 *
 * - 가운데에서 사방으로 밀지 않고 조립한 방향으로 뺀다. 맞닿은 데를 가장 많이 떼는 쪽(옆판은 옆으로, 뒤판은 뒤로)으로, 남은 것에 걸리지 않고 끝까지 곧게 빠지는 것부터 차례로 뗀다.
 *   끼운 것(홈에 든 뒤판)은 그것을 막는 판이 빠진 다음 단계에 움직인다. 떼어 놓을 것이 더 없으면 남은 것은 제자리다(옆판이 빠진 선반)
 * - 걸리는지는 모양으로 본다: 보는 쪽에 수직인 네모 칸마다 곧은 줄을 그어 두 부품의 살이 차지한 구간을 견준다. 축에 나란한 모양은 꼭짓점의 자리로 칸을 나누므로 꼭 맞고, 둥글거나 기운 것은 어림이다
 * - 묶음(SketchUp의 그룹)은 먼저 통째로 떼고 그 안을 그다음 단계에 뗀다. 한 묶음 안에서도 서로 닿지 않는 무리(서랍과 몸통)는 따로 묶은 것으로 본다
 * - 거리: 나중에 뗀 것들이 지나는 자리를 모두 감싼 네모보다 바깥에 놓는다. 그래서 어느 진행에서도 두 부품이 새로 겹치지 않는다
 * - 처음부터 서로 파고든 것(구멍 없이 박은 나사)은 가장 짧게 빠지는 쪽으로 뺀다. 서로 물려 곧게 뺄 수 없는 것은 함께 두고 stuck에 적는다
 * - 604차: 만들기 전 점검(clash.ts)이 칸과 구간을 재는 셈(cellsOf · runsAt)을 함께 쓴다
 * - 603차: 두 부품이 서로 비키는 데 드는 거리와 맞닿은 넓이를 재는 셈(framesOf · seenIn · lookAlong)은 조립 설명서의 차례(assemble.ts)가 함께 쓴다
 * - 셈의 양: 한 층에서 짝의 수 × 축 × 칸(축마다 48까지) × 그 자리의 삼각형. 짝은 상자가 겹쳐 보이는 것만이다. 오래 걸릴 수 있어 generator로 나눠 돈다
 */
import type { V3 } from './remesh';

/** 부품 하나: 삼각형(mm, 아홉 수씩)과 든 묶음(바깥부터) */
export interface Piece {
  tris: Float64Array;
  path: readonly number[];
}
export interface Unmade {
  /** 단계의 수 */
  phases: number;
  /** 부품마다 [단계(1부터), x, y, z]를 이은 것(mm) */
  moves: number[][];
  /** 서로 물려 함께 둔 부품들 */
  stuck: number[][];
}

/** 이보다 얕게 겹치거나 좁게 겹쳐 보이는 것은 닿은 것이다(mm) */
export const EPS = 0.3;
/** 맞닿은 것으로 볼 틈(mm) */
export const TOUCH = 1.5;
/** 한 축을 나누는 칸의 수: 꼭짓점의 자리가 이보다 많으면 고르게 나눈다 */
const CELLS = 24;

export type Frame = readonly [V3, V3, V3];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** 부품들의 면이 보는 쪽(넓은 것부터)으로 세운 직교 틀. 기울여 놓은 것이 섞였으면 그 쪽의 틀을 셋까지 더 */
export function framesOf(pieces: readonly Piece[], own: readonly number[]): Frame[] {
  const bins = new Map<string, { n: V3; area: number }>();
  let all = 0;
  for (const i of own) {
    const { tris: t } = pieces[i]!;
    for (let k = 0; k < t.length; k += 9) {
      const n = cross([t[k + 3]! - t[k]!, t[k + 4]! - t[k + 1]!, t[k + 5]! - t[k + 2]!], [t[k + 6]! - t[k]!, t[k + 7]! - t[k + 1]!, t[k + 8]! - t[k + 2]!]);
      const area = Math.hypot(n[0], n[1], n[2]);
      if (!area) continue;
      all += area;
      const big = Math.abs(n[0]) > 0.5 * area ? 0 : Math.abs(n[1]) > 0.5 * area ? 1 : 2;
      const s = n[big]! < 0 ? -1 : 1;
      const key = n.map((v) => Math.round((100 * s * v) / area)).join();
      const b = bins.get(key);
      if (b) {
        for (let c = 0; c < 3; c++) b.n[c]! += s * n[c]!;
        b.area += area;
      } else bins.set(key, { n: [s * n[0], s * n[1], s * n[2]], area });
    }
  }
  const dirs: { n: V3; area: number }[] = [];
  for (const b of [...bins.values()].sort((x, y) => y.area - x.area).slice(0, 64)) {
    const n = unit(b.n);
    const same = dirs.find((d) => Math.abs(dot(d.n, n)) > 0.9998);
    if (same) same.area += b.area;
    else dirs.push({ n, area: b.area });
  }
  const frame = (x: V3): Frame => {
    const y0 = dirs.find((d) => Math.abs(dot(d.n, x)) < 0.02)?.n ?? (Math.abs(x[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]);
    const z = unit(cross(x, y0 as V3));
    return [x, cross(z, x), z];
  };
  if (!dirs.length) return [[[1, 0, 0], [0, 1, 0], [0, 0, 1]]];
  const out = [frame(dirs[0]!.n)];
  for (const d of dirs) if (out.length < 4 && d.area > 0.04 * all && out.every((f) => f.every((a) => Math.abs(dot(a, d.n)) < 0.9998))) out.push(frame(d.n));
  return out;
}

/** 한 틀에서 본 부품: 꼭짓점의 자리, 상자, 축마다 꼭짓점이 놓인 자리들, 모든 면이 축에 나란한가 */
export interface Seen {
  q: Float64Array;
  lo: V3;
  hi: V3;
  cuts: number[][];
  square: boolean;
}
export function seenIn(f: Frame, t: Float64Array): Seen {
  const q = new Float64Array(t.length);
  const [lo, hi]: [V3, V3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let k = 0; k < t.length; k += 3)
    for (let a = 0; a < 3; a++) {
      const v = (q[k + a] = t[k]! * f[a]![0] + t[k + 1]! * f[a]![1] + t[k + 2]! * f[a]![2]);
      if (v < lo[a]!) lo[a] = v;
      if (v > hi[a]!) hi[a] = v;
    }
  let square = true;
  for (let k = 0; k < q.length && square; k += 9) {
    const n = cross([q[k + 3]! - q[k]!, q[k + 4]! - q[k + 1]!, q[k + 5]! - q[k + 2]!], [q[k + 6]! - q[k]!, q[k + 7]! - q[k + 1]!, q[k + 8]! - q[k + 2]!]);
    const l = Math.hypot(n[0], n[1], n[2]);
    square = l < 1e-3 || Math.max(Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])) > 0.99999 * l;
  }
  const cuts = [0, 1, 2].map((a) => {
    const l = Float64Array.from({ length: q.length / 3 }, (_, k) => q[3 * k + a]!).sort((x, y) => x - y);
    const out: number[] = [];
    for (const v of l) if (!out.length || v - out.at(-1)! > 0.05) out.push(v);
    return out;
  });
  return { q, lo, hi, cuts, square };
}

/** 두 부품을 한 축을 따라 본 것: 첫째가 +쪽(up)과 −쪽(down)으로 둘째를 벗어나는 데 드는 거리, 그쪽으로 떼면 떨어지는 맞닿은 넓이, 가장 가까운 틈, 서로 파고들었나 */
export interface Look {
  up: number;
  down: number;
  upArea: number;
  downArea: number;
  gap: number;
  bite: boolean;
}
/** 겹쳐 보이는 자리의 칸들의 가운데(에서 조금 비킨 자리)와 너비. fine: 둥글거나 기운 것이 있으면 더 잘게 */
export function cellsOf(lo: number, hi: number, cuts: readonly (readonly number[])[], fine: boolean, at = 0.4871): [at: number, wide: number][] {
  let l = [lo, ...cuts.flatMap((c) => c.filter((v) => v > lo && v < hi)), hi].sort((x, y) => x - y);
  // 604차: 겹쳐 보이는 데가 1~4 mm로 좁으면 칸이 EPS보다 좁아져 모두 버려졌다(둥근 자리를 판 문짝끼리 파고든 것을 못 봄)
  const most = Math.max(1, Math.min(CELLS, Math.floor((hi - lo) / EPS)));
  if (l.length > CELLS + 1) l = Array.from({ length: most + 1 }, (_, k) => lo + ((hi - lo) * k) / most);
  else if (fine) {
    const step = Math.max(EPS, (hi - lo) / (CELLS / 2));
    l = l.flatMap((v, k) => {
      const n = k + 1 < l.length ? Math.max(1, Math.ceil((l[k + 1]! - v) / step - 1e-9)) : 1;
      return Array.from({ length: n }, (_, j) => v + ((l[k + 1] ?? v) - v) * (j / n));
    });
  }
  const out: [number, number][] = [];
  // 꼭 가운데는 네모를 나눈 금 위일 수 있다. 603차: 가로와 세로의 비율도 달라야 한다. 같으면 네모의 대각선 위다
  for (let k = 0; k + 1 < l.length; k++) if (l[k + 1]! - l[k]! > EPS / 2) out.push([l[k]! + (l[k + 1]! - l[k]!) * (at + 0.0137 * (k % 3)), l[k + 1]! - l[k]!]);
  return out;
}
/** 줄 하나가 부품의 살을 지나는 구간들. 닫히지 않은 것은 처음부터 끝까지 */
export function runsAt(q: Float64Array, l: readonly number[], a: number, b: number, c: number, x: number, y: number): number[] {
  const out: number[] = [];
  for (let t = 0; t < l.length; t++) {
    const k = l[t]!;
    const y0 = q[k + c]!, y1 = q[k + 3 + c]!, y2 = q[k + 6 + c]!;
    if (y0 < y ? y1 < y && y2 < y : y0 > y && y1 > y && y2 > y) continue;
    const x0 = q[k + b]!, x1 = q[k + 3 + b]!, x2 = q[k + 6 + b]!;
    if (x0 < x ? x1 < x && x2 < x : x0 > x && x1 > x && x2 > x) continue;
    const e0 = (x1 - x0) * (y - y0) - (y1 - y0) * (x - x0), e1 = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1), e2 = (x0 - x2) * (y - y2) - (y0 - y2) * (x - x2);
    const s = e0 + e1 + e2;
    if (!s) continue;
    // 603차: 두 삼각형이 나눠 가진 변 위의 점은 한쪽만 센다. 둘 다 세면 짝이 어긋나 살이 없는 것이 된다
    const up = s > 0;
    if ((e0 ? e0 > 0 : y1 > y0 || (y1 === y0 && x1 < x0)) !== up || (e1 ? e1 > 0 : y2 > y1 || (y2 === y1 && x2 < x1)) !== up || (e2 ? e2 > 0 : y0 > y2 || (y0 === y2 && x0 < x2)) !== up) continue;
    out.push((e1 * q[k + a]! + e2 * q[k + 3 + a]! + e0 * q[k + 6 + a]!) / s);
  }
  if (out.length > 1) out.sort((p, r) => p - r);
  return out.length % 2 ? [out[0]!, out.at(-1)!] : out;
}
export function lookAlong(i: Seen, j: Seen, a: number, near: number): Look | null {
  const [b, c] = [(a + 1) % 3, (a + 2) % 3];
  const [b0, b1, c0, c1] = [Math.max(i.lo[b]!, j.lo[b]!), Math.min(i.hi[b]!, j.hi[b]!), Math.max(i.lo[c]!, j.lo[c]!), Math.min(i.hi[c]!, j.hi[c]!)];
  if (b1 - b0 <= EPS || c1 - c0 <= EPS) return null;
  const out: Look = { up: 0, down: 0, upArea: 0, downArea: 0, gap: Infinity, bite: false };
  // 멀리 떨어진 것은 가로막는지만 본다
  const far = i.lo[a]! - j.hi[a]! > near || j.lo[a]! - i.hi[a]! > near;
  const fine = !i.square || !j.square;
  const pick = ({ q }: Seen, x?: number, from?: readonly number[]): number[] => {
    const l: number[] = [];
    const see = (k: number): void => {
      const [p, r, s] = [q[k + b]!, q[k + 3 + b]!, q[k + 6 + b]!];
      if (x !== undefined) {
        if (Math.min(p, r, s) <= x && Math.max(p, r, s) >= x) l.push(k);
      } else if (Math.min(p, r, s) < b1 && Math.max(p, r, s) > b0 && Math.min(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!) < c1 && Math.max(q[k + c]!, q[k + 3 + c]!, q[k + 6 + c]!) > c0) l.push(k);
    };
    if (from) for (const k of from) see(k);
    else for (let k = 0; k < q.length; k += 9) see(k);
    return l;
  };
  const [ti, tj] = [pick(i), pick(j)];
  const ys = cellsOf(c0, c1, [i.cuts[c]!, j.cuts[c]!], fine, 0.4219);
  for (const [x, w] of cellsOf(b0, b1, [i.cuts[b]!, j.cuts[b]!], fine)) {
    const [ci, cj] = [pick(i, x, ti), pick(j, x, tj)];
    if (!ci.length || !cj.length) continue;
    for (const [y, h] of ys) {
      const r = runsAt(i.q, ci, a, b, c, x, y);
      const s = r.length ? runsAt(j.q, cj, a, b, c, x, y) : r;
      if (!s.length) continue;
      out.up = Math.max(out.up, s.at(-1)! - r[0]!);
      out.down = Math.max(out.down, r.at(-1)! - s[0]!);
      if (far) return out;
      let [above, below] = [Infinity, Infinity];
      for (let m = 0; m < r.length; m += 2)
        for (let n = 0; n < s.length; n += 2) {
          const [over, under] = [r[m]! - s[n + 1]!, s[n]! - r[m + 1]!];
          if (over > -2 * TOUCH) above = Math.min(above, Math.max(0, over));
          if (under > -2 * TOUCH) below = Math.min(below, Math.max(0, under));
          if (over < -EPS && under < -EPS) out.bite = true;
        }
      if (above <= near) out.upArea += w * h * (1 - above / near);
      if (below <= near) out.downArea += w * h * (1 - below / near);
      out.gap = Math.min(out.gap, above, below);
    }
  }
  return out;
}

/** 두 덩이의 사이. exit[k]: 앞의 것이 k쪽(축 × 2, −쪽이면 + 1)으로 벗어나는 거리, area[k]: 그쪽으로 떼면 떨어지는 넓이 */
interface Rel {
  exit: Float64Array;
  area: Float64Array;
  gap: number;
  bite: boolean;
  need: boolean;
}
/** 함께 움직이는 덩이: 든 부품들과 안에서 쓰는 단계의 수 */
interface Unit {
  own: number[];
  phases: number;
}
interface Box {
  lo: number[];
  hi: number[];
}
interface Node {
  kids: Map<number, Node>;
  own: number[];
}

export function* unmake(pieces: readonly Piece[]): Generator<void, Unmade> {
  const moves: number[][] = pieces.map(() => []);
  const stuck: number[][] = [];

  /** 한 층: 덩이들을 서로 떼고 하나의 덩이로 돌려준다. joined: 서로 닿은 무리로 이미 나눈 것, flat: 물린 덩이를 이미 낱개로 푼 것 */
  function* level(units: readonly Unit[], joined = false, flat = false): Generator<void, Unit> {
    const n = units.length;
    const own = units.flatMap((u) => u.own);
    if (n < 2) return units[0] ?? { own, phases: 0 };
    const frames = framesOf(pieces, own);
    const of = new Map<number, number>();
    units.forEach((u, k) => u.own.forEach((i) => of.set(i, k)));
    const seen: Map<number, Seen>[] = [];
    for (const f of frames) {
      const m = new Map<number, Seen>();
      for (const i of own) {
        m.set(i, seenIn(f, pieces[i]!.tris));
        yield;
      }
      seen.push(m);
    }
    const K = 6 * frames.length;
    const axis = (k: number): V3 => frames[Math.floor(k / 6)]![(k >> 1) % 3]!;
    const way = (k: number): V3 => axis(k).map((v) => (k & 1 ? -v : v)) as V3;
    /** 안에서 떼는 동안 지나는 데까지 감싼 상자(home: 떼기 전) */
    const boxes = (home: boolean): Box[][] => units.map((u) => frames.map((f, g) => {
      const b: Box = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
      for (const i of u.own) {
        const { lo, hi } = seen[g]!.get(i)!;
        const at: V3 = [0, 0, 0];
        for (let k = -4; k < (home ? 0 : moves[i]!.length); k += 4) {
          if (k >= 0) for (let c = 0; c < 3; c++) at[c]! += moves[i]![k + 1 + c]!;
          for (let a = 0; a < 3; a++) {
            const by = dot(at, f[a]!);
            b.lo[a] = Math.min(b.lo[a]!, lo[a]! + by);
            b.hi[a] = Math.max(b.hi[a]!, hi[a]! + by);
          }
        }
      }
      return b;
    }));
    const home = boxes(true);
    let wide = boxes(false);
    const whole = [0, 1, 2].map((a) => home.reduce((m, [b]) => Math.max(m, b!.hi[a]!), -Infinity) - home.reduce((m, [b]) => Math.min(m, b!.lo[a]!), Infinity));
    const longest = home.reduce((s, [b]) => s + Math.max(b!.hi[0]! - b!.lo[0]!, b!.hi[1]! - b!.lo[1]!, b!.hi[2]! - b!.lo[2]!), 0) / n;
    const space = Math.max(1, Math.min(0.08 * Math.hypot(whole[0]!, whole[1]!, whole[2]!), 0.35 * longest));
    const near = Math.max(TOUCH, 0.35 * space);

    // ── 짝마다의 사이 ──
    const rels = new Map<number, Rel>();
    const rel = (u: number, v: number): Rel => {
      const key = u * n + v;
      let r = rels.get(key);
      if (!r) rels.set(key, (r = { exit: new Float64Array(K), area: new Float64Array(K), gap: Infinity, bite: false, need: false }));
      return r;
    };
    let work = 0;
    for (let g = 0; g < frames.length; g++)
      for (let a = 0; a < 3; a++) {
        const [b, c] = [(a + 1) % 3, (a + 2) % 3];
        const sorted = [...own].sort((i, j) => seen[g]!.get(i)!.lo[b]! - seen[g]!.get(j)!.lo[b]!);
        let live: number[] = [];
        for (const i of sorted) {
          const x = seen[g]!.get(i)!;
          live = live.filter((j) => seen[g]!.get(j)!.hi[b]! > x.lo[b]!);
          for (const j of live) {
            const y = seen[g]!.get(j)!;
            const [u, v] = [of.get(i)!, of.get(j)!];
            if (u === v || y.lo[c]! >= x.hi[c]! || y.hi[c]! <= x.lo[c]!) continue;
            const l = u < v ? lookAlong(x, y, a, near) : lookAlong(y, x, a, near);
            if (++work % 8 === 0) yield;
            if (!l || (!l.up && !l.down)) continue;
            const r = rel(Math.min(u, v), Math.max(u, v));
            const k = 6 * g + 2 * a;
            r.exit[k] = Math.max(r.exit[k]!, l.up);
            r.exit[k + 1] = Math.max(r.exit[k + 1]!, l.down);
            r.area[k]! += l.upArea;
            r.area[k + 1]! += l.downArea;
            r.gap = Math.min(r.gap, l.gap);
            r.bite ||= l.bite;
          }
          live.push(i);
        }
      }

    // ── 서로 닿은 무리로 ──
    if (!joined) {
      const up = Array.from({ length: n }, (_, k) => k);
      const top = (k: number): number => (up[k] === k ? k : (up[k] = top(up[k]!)));
      for (const [key, r] of rels) if (r.gap <= TOUCH || r.bite) up[top(Math.floor(key / n))] = top(key % n);
      const sets = new Map<number, Unit[]>();
      units.forEach((u, k) => sets.set(top(k), [...(sets.get(top(k)) ?? []), u]));
      if (sets.size > 1 && sets.size < n) {
        const l: Unit[] = [];
        for (const s of sets.values()) l.push(yield* level(s, true));
        return yield* level(l, true);
      }
    }

    // ── 떼는 차례 ──
    // 안을 떼면 서로 닿을 덩이들도 떼어야 한다
    for (let u = 0; u < n; u++)
      for (let v = u + 1; v < n; v++) {
        const [p, q] = [wide[u]![0]!, wide[v]![0]!];
        const apart = p.lo.some((x, a) => x - q.hi[a]! > near || q.lo[a]! - p.hi[a]! > near);
        if (apart || !(units[u]!.phases + units[v]!.phases)) continue;
        const r = rel(u, v);
        r.need = true;
        if (r.area.some((x) => x > 0)) continue;
        for (let a = 0; a < 3; a++) {
          const [x, y] = [home[u]![0]!, home[v]![0]!];
          const seenArea = [1, 2].reduce((s, d) => s * Math.max(1, Math.min(x.hi[(a + d) % 3]!, y.hi[(a + d) % 3]!) - Math.max(x.lo[(a + d) % 3]!, y.lo[(a + d) % 3]!)), 1e-3);
          if (x.lo[a]! >= y.hi[a]! - EPS) r.area[2 * a] = seenArea;
          if (y.lo[a]! >= x.hi[a]! - EPS) r.area[2 * a + 1] = seenArea;
        }
      }
    /** 덩이마다 이웃: 그 덩이가 k쪽으로 갈 때의 거리와 넓이는 flip이면 k ^ 1의 것 */
    const around: { v: number; r: Rel; flip: number; bar: Uint8Array }[][] = units.map(() => []);
    for (const [key, r] of rels) {
      const [u, v] = [Math.floor(key / n), key % n];
      r.need ||= r.bite || r.area.some((x) => x > 0);
      // 처음부터 파고든 짝은 가장 짧게 빠지는 쪽을 막힌 것으로 보지 않는다
      const free = r.bite ? 1.02 * r.exit.reduce((m, x) => Math.min(m, x), Infinity) + EPS : EPS;
      const bars = [0, 1].map((flip) => Uint8Array.from({ length: K }, (_, k) => (r.exit[k ^ flip]! > free ? 1 : 0)));
      around[u]!.push({ v, r, flip: 0, bar: bars[0]! });
      around[v]!.push({ v: u, r, flip: 1, bar: bars[1]! });
    }
    const [bars, score] = [new Int32Array(n * K), new Float64Array(n * K)];
    const needs = new Int32Array(n);
    const tell = (u: number, by: 1 | -1): void => {
      for (const { v, r, flip, bar } of around[u]!) {
        needs[v]! += by * +r.need;
        for (let k = 0; k < K; k++) {
          bars[v * K + k]! += by * bar[k ^ 1]!;
          score[v * K + k]! += by * r.area[k ^ flip ^ 1]!;
        }
      }
    };
    for (let u = 0; u < n; u++) tell(u, 1);
    const [first, firstBars] = [score.slice(), bars.slice()];
    const area = units.map((u) => u.own.reduce((s, i) => {
      const { tris: t } = pieces[i]!;
      let all = 0;
      for (let k = 0; k < t.length; k += 9) {
        const x = cross([t[k + 3]! - t[k]!, t[k + 4]! - t[k + 1]!, t[k + 5]! - t[k + 2]!], [t[k + 6]! - t[k]!, t[k + 7]! - t[k + 1]!, t[k + 8]! - t[k + 2]!]);
        all += Math.hypot(x[0], x[1], x[2]);
      }
      return s + all;
    }, 1));
    // 처음에 막던 것이 제 크기에 견줘 클수록 덜 좋은 쪽이다(문을 막는 손잡이는 거의 세지 않고, 위판을 막는 옆판은 센다)
    for (let u = 0; u < n; u++)
      for (let k = 0; k < K; k++) if (firstBars[u * K + k]) first[u * K + k]! /= (1 + around[u]!.reduce((s, { v, bar }) => s + (bar[k] ? area[v]! : 0), 0) / area[u]!) ** 2;
    const left = new Set(units.keys());
    const order: { u: number; k: number }[] = [];
    /** 그쪽으로 떼면 떨어지는 것이 남아 있고, 남은 것 하나가 앞뒤로 두르고 있지 않다 */
    const live = (u: number, k: number): boolean => score[u * K + k]! > 1e-9 * area[u]! && !around[u]!.some(({ v, bar }) => bar[k] && bar[k ^ 1] && left.has(v));
    /** 제 크기에 견줘 얼마나 떼나. 옆으로 스치며 멀리 가야 비키는 것은 덜 */
    const worth = (u: number, k: number): number => {
      const [g, a] = [Math.floor(k / 6), (k >> 1) % 3];
      const mine = home[u]![g]!;
      let far = 0;
      for (const { v, r, flip } of around[u]!) if (left.has(v) && r.need && !r.area[k ^ flip]) far = Math.max(far, k & 1 ? mine.hi[a]! - home[v]![g]!.lo[a]! : home[v]![g]!.hi[a]! - mine.lo[a]!);
      return ((score[u * K + k]! / area[u]!) * space) / (space + far);
    };
    const next = (): { u: number; k: number } | null => {
      let best = null as { u: number; k: number; by: number } | null;
      const see = (u: number, k: number, by: number): void => {
        if (!best || by > best.by + 1e-12) best = { u, k, by };
      };
      // 가장 넓게 떼는 쪽이 트인 것(막혔으면 그쪽이 트일 때까지 기다린다). 제 크기에 견줘 많이 떼는 것부터: 문이 몸통에서 빠지지 몸통이 문에서 빠지지 않는다
      for (const u of left) {
        if (!needs[u]) continue;
        let most = 0;
        for (let k = 0; k < K; k++) if (live(u, k)) most = Math.max(most, first[u * K + k]!);
        for (let k = 0; k < K; k++) if (live(u, k) && !bars[u * K + k] && first[u * K + k]! > 0.9 * most) see(u, k, worth(u, k));
      }
      if (best) return best;
      for (const u of left) if (needs[u]) for (let k = 0; k < K; k++) if (live(u, k) && !bars[u * K + k]) see(u, k, worth(u, k));
      if (best) return best;
      // 떼는 넓이는 없지만 미끄러져 나오는 것(두 홈에 든 선반): 처음에 막던 것이 적은 쪽, 그다음 짧은 쪽
      for (const u of left)
        if (needs[u])
          for (let k = 0; k < K; k++) {
            const b = home[u]![Math.floor(k / 6)]!;
            const a = (k >> 1) % 3;
            if (!bars[u * K + k]) see(u, k, -firstBars[u * K + k]! - (b.hi[a]! - b.lo[a]!) * 1e-7);
          }
      if (best) return best;
      // 막는 것이 처음부터 서로 파고든 것뿐
      for (const u of left)
        if (needs[u])
          for (let k = 0; k < K; k++) {
            const l = around[u]!.filter((x) => left.has(x.v) && x.bar[k]);
            if (l.every((x) => x.r.bite)) see(u, k, -l.reduce((m, x) => Math.max(m, x.r.exit[k ^ x.flip]!), 0));
          }
      return best;
    };
    for (;;) {
      const x = next();
      if (x) {
        order.push(x);
        left.delete(x.u);
        tell(x.u, -1);
        continue;
      }
      const s = lump(left, around, K);
      if (!s) break;
      // 하나씩은 못 빼도 함께는 빠지는 것들: 하나로 보고 처음부터
      const one = yield* level(s.map((u) => units[u]!), true);
      return yield* level([...units.filter((_, u) => !s.includes(u)), one], true, flat);
    }
    const held = [...left].filter((u) => needs[u]);
    if (held.length) {
      const l = held.flatMap((u) => units[u]!.own);
      for (const i of l) moves[i] = [];
      // 묶음째 물렸으면 낱개로 풀어 한 번 더: 그 안에는 빠지는 것이 있다
      if (!flat && l.length > held.length) return yield* level([...units.filter((_, u) => !held.includes(u)), ...l.map((i): Unit => ({ own: [i], phases: 0 }))], true, true);
      stuck.push(l);
      wide = boxes(false);
    }

    // ── 거리: 나중에 뗀 것부터, 그것들이 지나는 자리의 바깥에 ──
    const by: V3[] = units.map(() => [0, 0, 0]);
    const placed = [...left];
    /** 떼는 동안 지나는 데까지 감싼 상자 */
    const swept = (v: number, g: number): Box => {
      const b = wide[v]![g]!;
      const at = frames[g]!.map((a) => dot(a, by[v]!));
      return { lo: b.lo.map((x, a) => x + Math.min(0, at[a]!)), hi: b.hi.map((x, a) => x + Math.max(0, at[a]!)) };
    };
    const over = (p: Box, q: Box, a: number): number => Math.min(p.hi[a]!, q.hi[a]!) - Math.max(p.lo[a]!, q.lo[a]!);
    /** x가 처음부터 y보다 j쪽에 있다 */
    const ahead = (x: number, y: number, j: number): boolean => {
      const [i, c] = [Math.floor(j / 6), (j >> 1) % 3];
      return j & 1 ? home[y]![i]!.lo[c]! >= home[x]![i]!.hi[c]! - EPS : home[x]![i]!.lo[c]! >= home[y]![i]!.hi[c]! - EPS;
    };
    const dirOf = new Map(order.map(({ u, k }) => [u, k]));
    for (const { u, k } of [...order].reverse()) {
      const [g, a] = [Math.floor(k / 6), (k >> 1) % 3];
      const mine = wide[u]![g]!;
      let far = 0;
      for (const v of placed) {
        const r = rels.get(Math.min(u, v) * n + Math.max(u, v));
        const its = swept(v, g);
        const o = dirOf.get(v);
        // 저것이 이것에서 곧게 멀어지면 이미 떨어진다
        if (o !== undefined && Math.abs(dot(way(o), way(k))) < 1e-6 && ahead(v, u, o)) {
          const [h, c] = [Math.floor(o / 6), (o >> 1) % 3];
          const go = dot(by[v]!, way(o));
          const [p, q] = [wide[v]![h]!, wide[u]![h]!];
          if (go + (o & 1 ? q.lo[c]! - p.hi[c]! : p.lo[c]! - q.hi[c]!) > 0.9 * space) continue;
        }
        // 나란히 가는 것은 처음에 닿아 있었을 때만 떼어 놓는다(두 짝 문은 나란히 둔다)
        const slack = r?.need && (o !== k || r.gap <= TOUCH) ? -near : EPS;
        if (over(mine, its, (a + 1) % 3) <= slack || over(mine, its, (a + 2) % 3) <= slack) continue;
        far = Math.max(far, space + (k & 1 ? mine.hi[a]! - its.lo[a]! : its.hi[a]! - mine.lo[a]!));
      }
      by[u] = way(k).map((v) => v * far) as V3;
      placed.push(u);
    }

    // ── 단계: 먼저 뗀 것이 비켜야 움직일 수 있는 것은 다음 단계에 ──
    const at = new Map<number, number>();
    let phases = 0;
    order.forEach(({ u, k }, m) => {
      let mine = 1;
      for (let e = 0; e < m; e++) {
        const o = order[e]!;
        const [g, a] = [Math.floor(o.k / 6), (o.k >> 1) % 3];
        const [p, q] = [wide[o.u]![g]!, swept(u, g)];
        if (over(p, q, (a + 1) % 3) <= EPS || over(p, q, (a + 2) % 3) <= EPS) continue;
        const [d, f] = [way(o.k), way(k)];
        const calm = Math.abs(dot(d, f)) > 0.99999 || ahead(o.u, u, o.k) || (Math.abs(dot(d, f)) < 1e-6 && ahead(u, o.u, k));
        mine = Math.max(mine, at.get(o.u)! + (calm ? 0 : 1));
      }
      at.set(u, mine);
      phases = Math.max(phases, mine);
    });
    let deep = 0;
    units.forEach((x, u) => {
      for (const i of x.own) {
        const l = moves[i]!;
        for (let k = 0; k < l.length; k += 4) deep = Math.max(deep, (l[k]! += phases));
        if (at.has(u) && by[u]!.some((v) => v)) l.unshift(at.get(u)!, ...by[u]!);
      }
    });
    return { own, phases: Math.max(phases, deep) };
  }

  const root: Node = { kids: new Map(), own: [] };
  pieces.forEach(({ path }, i) => {
    let at = root;
    for (const p of path) {
      let kid = at.kids.get(p);
      if (!kid) at.kids.set(p, (kid = { kids: new Map(), own: [] }));
      at = kid;
    }
    at.own.push(i);
  });
  function* solve(x: Node): Generator<void, Unit> {
    const units: Unit[] = x.own.map((i) => ({ own: [i], phases: 0 }));
    for (const kid of x.kids.values()) units.push(yield* solve(kid));
    return yield* level(units);
  }
  const { phases } = yield* solve(root);
  return { phases, moves, stuck };
}

/** 어느 한쪽으로 함께 가면 남은 것에 걸리지 않는 가장 작은 무리(둘 이상, 남은 것과 떼어야 하는 것). 없으면 null */
function lump(left: ReadonlySet<number>, around: readonly { v: number; r: Rel; bar: Uint8Array }[][], K: number): number[] | null {
  let best: number[] | null = null;
  for (let k = 0; k < K; k++) {
    // Tarjan: 막는 쪽으로 가는 화살의 강한 묶음. 먼저 닫히는 묶음이 밖의 것에 걸리지 않는지 본다
    const [no, low, on] = [new Map<number, number>(), new Map<number, number>(), new Set<number>()];
    const stack: number[] = [];
    for (const start of left) {
      if (no.has(start)) continue;
      const calls: { u: number; next: number }[] = [{ u: start, next: 0 }];
      no.set(start, no.size);
      low.set(start, no.get(start)!);
      stack.push(start);
      on.add(start);
      while (calls.length) {
        const c = calls.at(-1)!;
        const x = around[c.u]![c.next++];
        if (x) {
          if (!left.has(x.v) || !x.bar[k]) continue;
          if (!no.has(x.v)) {
            no.set(x.v, no.size);
            low.set(x.v, no.get(x.v)!);
            stack.push(x.v);
            on.add(x.v);
            calls.push({ u: x.v, next: 0 });
          } else if (on.has(x.v)) low.set(c.u, Math.min(low.get(c.u)!, no.get(x.v)!));
          continue;
        }
        calls.pop();
        const up = calls.at(-1);
        if (up) low.set(up.u, Math.min(low.get(up.u)!, low.get(c.u)!));
        if (low.get(c.u) !== no.get(c.u)) continue;
        const s = stack.splice(stack.indexOf(c.u));
        for (const u of s) on.delete(u);
        const inside = new Set(s);
        if (s.length > 1 && s.length < left.size && (!best || s.length < best.length) && s.every((u) => around[u]!.every((y) => inside.has(y.v) || !left.has(y.v) || !y.bar[k])) && s.some((u) => around[u]!.some((y) => left.has(y.v) && !inside.has(y.v) && y.r.need))) best = s;
      }
    }
  }
  return best;
}

/** 진행 t(0~1)에서 그 부품이 옮겨 간 거리. 단계마다 고르게 나눈 구간에서 곧게 간다 */
export function part(moves: readonly number[], phases: number, t: number): V3 {
  const out: V3 = [0, 0, 0];
  const s = Math.max(0, Math.min(1, t)) * phases;
  for (let k = 0; k < moves.length; k += 4) {
    const f = Math.max(0, Math.min(1, s - (moves[k]! - 1)));
    for (let c = 0; c < 3; c++) out[c]! += f * moves[k + 1 + c]!;
  }
  return out;
}
