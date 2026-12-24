/**
 * 570차: 서로 이어진 옆면 홈(단이 진 홈, 모퉁이를 돌아 이어진 홈, 홈과 만난 장부 구멍, 홈 바닥에 뚫은 구멍)을 저마다 옆면에서 판 것으로 나눈다(순수 셈).
 * slots.ts가 이어진 면들을 상자 하나로 읽지 못했을 때만 부른다.
 *
 * - 적는 뜻: 나눈 것은 저마다 바깥 옆면에서 곧게 판 것이고 깊이는 모두 그 옆면에서 잰다. 나눈 것을 모두 파내면 모형의 빈 자리와 꼭 같다.
 *   그래서 단이 진 홈은 바깥 겹(넓고 얕은 것)과 안쪽 겹(좁고 깊은 것)이고, 모퉁이를 돌아 이어진 홈은 변마다 하나씩이다. 넓은 면의 단이 진 홈을 깊이마다 겉면에서 잰 것으로 적는 것과 같은 규칙이다.
 * - united(네모뿐인 것): 빈 자리를 면이 놓인 평면으로 나눈 칸에서, 칸마다 세 축으로 갈 수 있는 데까지 뻗은 상자가 모두 비었으면 그 상자가 그 칸이 든 가장 큰 상자 하나뿐이다.
 *   그런 상자들로 빈 자리가 모두 덮이면 나누는 법이 하나로 정해진 것이고, 덮이지 않는 칸이 남으면(답이 여럿이면) 모르는 것으로 둔다.
 *   크기가 저마다 다른 구멍이 수백 개 한 홈에 이어지면 칸이 면 수의 세제곱까지 늘 수 있어, 칸을 보는 수를 면의 수에 비례하게 막고(WORK) 넘으면 모르는 것으로 둔다. 크기가 같은 것은 몇천 개라도 걸리지 않는다.
 * - stacked(둥근 것이 든 것): 한 변에서 들여다보아 바닥이 모두 보이고 벽이 모두 곧게 선 것. 가장 깊은 바닥부터 얕은 쪽으로 더해 가며, 깊이마다 이어진 자리의 테두리가 네모·원·두 끝이나 한 끝이 둥근 홈이어야 한다.
 * - 옆면 아래에서 넓어지는 것(T홈)은 옆면에서 곧게 팔 수 없다. 마구리로 트여 상자로는 나뉘어도 적지 않는다.
 */
import { type Bore, type BoreAsk, eachEdge, mouthOf } from './bores';
import type { P2 } from './dxf';
import { areaOf, edgeKey, type Faces, type Fit, fitCurve, gap, guessRounds, type Net, type Part, push, type Ring, rings, roundOf, type Tols, traced, Weld, without } from './outline';
import type { V3 } from './remesh';
import type { Slot } from './slots';

export type SlotAsk = Pick<BoreAsk, 'wall' | 'inner' | 'outline' | 'flat' | 'high' | 'level' | 'mm' | 'sign' | 'skirt'>;
/** 윤곽에 닿은 변: 두 끝(바깥에서 보아 도는 차례)과 토막 */
export type Mouth = readonly [i: number, j: number, part: number];

/** 윤곽의 한 토막에서 본 자리: 변을 따라간 자리 · 안으로 들어간 거리 · 높이 */
export interface Axes {
  o: P2;
  t: P2;
  /** 토막의 길이 */
  l: number;
}
export function axesOf({ a, b }: Part): Axes {
  const l = gap(a, b);
  return { o: a, t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], l };
}
export const along = ({ o, t }: Axes, p: P2): P2 => [(p[0] - o[0]) * t[0] + (p[1] - o[1]) * t[1], (p[1] - o[1]) * t[0] - (p[0] - o[0]) * t[1]];
export const backTo = ({ o, t }: Axes, s: number, d: number): P2 => [o[0] + t[0] * s - t[1] * d, o[1] + t[1] * s + t[0] * d];

/** 홈이 난 변: 셋이 트였으면 막힌 쪽의 맞은편, 아니면 긴 쪽(같으면 긴 변, 그것도 같으면 앞 토막). open: 옆 넷(입구의 변 · 다음 끝 · 안쪽 · 앞 끝)이 트인 토막 */
export function facing(outline: readonly Part[], open: readonly (number | undefined)[], [along, deep]: P2, level: number): number {
  const free = [0, 1, 2, 3].filter((k) => open[k] !== undefined);
  if (free.length === 3) return ([0, 1, 2, 3].find((x) => open[x] === undefined)! + 2) % 4;
  const long = (k: number): number => (k % 2 ? deep : along);
  const edge = (k: number): number => {
    const { a, b } = outline[open[k]!]!;
    return gap(a, b);
  };
  return free.sort((x, y) => (Math.abs(long(x) - long(y)) > level ? long(y) - long(x) : Math.abs(edge(x) - edge(y)) > level ? edge(y) - edge(x) : open[x]! - open[y]!))[0]!;
}
/** 상자의 네 모퉁이를 홈이 난 변(k)에서 본 차례로 */
export function cornersOf(axes: Axes, [s0, d0, s1, d1]: readonly [number, number, number, number], k: number): Pick<Slot, 'a' | 'b' | 'a1' | 'b1'> {
  const corner = ([[s0, d0], [s1, d0], [s1, d1], [s0, d1]] as const).map(([s, d]) => backTo(axes, s, d));
  const c = (n: number): P2 => corner[(k + n) % 4]!;
  return { a: c(0), b: c(1), b1: c(2), a1: c(3) };
}

/** 한쪽 끝만 둥근 고리: 나란한 곧은 줄 둘, 곧은 끝 하나, 바깥으로 볼록한 반원. 반원의 가운데(along, z)와 반지름, 둥근 쪽이 자리가 커지는 쪽인가(dir), 곧은 끝의 자리(flat) */
export function halfOf({ parts, size }: Ring & { size: number }, level: number): { along: number; z: number; r: number; dir: 1 | -1; flat: number } | null {
  const k = parts.findIndex((p) => p.round);
  if (parts.length !== 4 || k < 0 || parts.some((p, i) => i !== k && p.round)) return null;
  const { a, b, round } = parts[k]!;
  const { c, r, sweep } = round!;
  const [x, y, z] = [1, 2, 3].map((n) => parts[(k + n) % 4]!) as [Part, Part, Part];
  const near = (u: number, v: number): boolean => Math.abs(u - v) <= level;
  // 반원이면 두 끝이 가운데의 바로 위아래에 있다. 도는 쪽이 고리와 다르면 안으로 파인 것이다
  if (!near(Math.abs(a[1] - b[1]), 2 * r) || !near(a[0], c[0]) || !near(b[0], c[0]) || sweep * size <= 0) return null;
  if (!near(x.a[1], x.b[1]) || !near(z.a[1], z.b[1]) || !near(y.a[0], y.b[0])) return null;
  return { along: c[0], z: c[1], r, dir: c[0] > y.a[0] ? 1 : -1, flat: y.a[0] };
}

/** 셈한 자리를 다시 셈하지 않는다 */
const once = <A>(f: (i: number) => A): ((i: number) => A) => {
  const m = new Map<number, A>();
  return (i) => {
    let x = m.get(i);
    if (x === undefined) m.set(i, (x = f(i)));
    return x;
  };
};
/** 면이 바깥(빈 자리)을 보는 쪽: 변을 따라 · 안으로 · 위로 */
function looksOf(faces: Faces, { flat, high, sign }: SlotAsk, axes: Axes): (f: number) => V3 {
  return (f) => {
    const [c, n, s] = [faces.c[f]!, faces.n[f]!, sign.get(f)!];
    const e: V3 = [c[0] + n[0], c[1] + n[1], c[2] + n[2]];
    const [p, q] = [along(axes, flat(c)), along(axes, flat(e))];
    return [s * (q[0] - p[0]), s * (q[1] - p[1]), s * (high(e) - high(c))];
  };
}

/** 가까운 값끼리 한 평면으로. 갈라 보기 어렵게 가까운 두 평면이 있으면 null */
function planesOf(values: Iterable<number>, level: number): { at: number[]; no: (v: number) => number } | null {
  const l = [...new Set(values)].sort((a, b) => a - b);
  const from: number[] = [], to: number[] = [];
  for (const v of l) {
    const k = from.length - 1;
    if (k >= 0 && v - from[k]! <= level) to[k] = v;
    else if (k >= 0 && v - to[k]! < 2 * level) return null;
    else {
      from.push(v);
      to.push(v);
    }
  }
  const no = (v: number): number => {
    let [a, b] = [0, from.length - 1];
    while (a < b) {
      const m = (a + b + 1) >> 1;
      if (from[m]! <= v) a = m;
      else b = m - 1;
    }
    return a;
  };
  return { at: from.map((v, k) => (v + to[k]!) / 2), no };
}

/** 옆 넷의 축과 쪽: 입구의 변(안으로 −) · 다음 끝(변을 따라 +) · 안쪽 · 앞 끝 */
const SIDE = [[1, 0], [0, 1], [1, 1], [0, 0]] as const;

/** 면 하나에 칸을 보는 수. 넘으면 나누지 않는다 */
const WORK = 3000;
/** 한 변에서 들여다볼 때 윤곽에 닿은 변의 수: 홈이 난 변 · 두 끝 · 맞은편(여러 토막일 수 있다). 더 많으면 곧은 홈들이 아니다 */
const SIDES = 12;
/** 네모뿐인 빈 자리를 저마다 옆면에서 판 상자들로 */
function united(faces: Faces, net: Net, body: readonly number[], mouth: readonly Mouth[], ask: SlotAsk, xy: (i: number) => P2): Slot[] | null {
  const { outline, high, level } = ask;
  const axes = axesOf(outline[mouth[0]![2]]!);
  const at = once((i): V3 => [...along(axes, xy(i)), high(net.weld.p[i]!)]);
  const verts = new Set<number>();
  for (const f of body) for (const v of net.rim.get(f)!) verts.add(v);
  const planes = [0, 1, 2].map((a) => planesOf([...verts].map((v) => at(v)[a]!), level));
  if (planes.some((p) => !p || p.at.length < 2)) return null;
  const no = once((v) => at(v).map((x, a) => planes[a]!.no(x)) as V3);
  const n = planes.map((p) => p!.at.length - 1) as V3;
  const key = (c: V3): number => c[0] + n[0] * (c[1] + n[1] * c[2]);
  const cellOf = (k: number): V3 => [k % n[0], Math.floor(k / n[0]) % n[1], Math.floor(k / (n[0] * n[1]))];
  /** 빈 칸의 막힌 쪽(축마다 −쪽 · +쪽 비트)과, 윤곽으로 트인 쪽의 토막 */
  const shut = new Map<number, number>();
  const open = new Map<number, number>();
  const looks = looksOf(faces, ask, axes);
  let left = WORK * (body.length + 8);
  /** 평면(축 a, 번호 p) 위의 변들로 두른 칸마다. 변은 모두 축에 나란해야 한다 */
  const fill = (a: number, p: number, up: boolean, edges: Iterable<readonly [number, number]>, see: (cell: V3) => void, b = (a + 1) % 3): boolean => {
    const c = 3 - a - b;
    const row = up ? p : p - 1;
    if (row < 0 || row >= n[a]!) return false;
    const cols = new Map<number, number[]>();
    for (const [i, j] of edges) {
      const [x, y] = [no(i), no(j)];
      if (x[a] !== p || y[a] !== p || (x[b] !== y[b] && x[c] !== y[c])) return false;
      for (let k = Math.min(x[b]!, y[b]!); k < Math.max(x[b]!, y[b]!); k++) push(cols, k, x[c]!);
    }
    for (const [k, l] of cols) {
      if (l.length % 2) return false;
      l.sort((x, y) => x - y);
      for (let i = 0; i < l.length; i += 2)
        for (let z = l[i]!; z < l[i + 1]!; z++) {
          if (--left < 0) return false;
          const cell: V3 = [0, 0, 0];
          [cell[a], cell[b], cell[c]] = [row, k, z];
          see(cell);
        }
    }
    return true;
  };
  for (const f of body) {
    const rim = net.rim.get(f)!;
    const first = no(rim[0]!);
    const flat = [0, 1, 2].filter((a) => rim.every((v) => no(v)[a] === first[a]));
    if (flat.length !== 1) return null;
    const a = flat[0]!;
    const up = looks(f)[a]! > 0;
    const edges = Array.from({ length: rim.length / 2 }, (_, k) => [rim[2 * k]!, rim[2 * k + 1]!] as const);
    if (!fill(a, first[a]!, up, edges, (c) => void shut.set(key(c), (shut.get(key(c)) ?? 0) | (1 << (2 * a + (up ? 0 : 1)))))) return null;
  }
  const by = new Map<number, [number, number][]>();
  for (const [i, j, part] of mouth) {
    const l = by.get(part);
    if (l) l.push([i, j]);
    else by.set(part, [[i, j]]);
  }
  for (const [part, edges] of by) {
    const { a: p, b: q } = outline[part]!;
    const [u, v] = [along(axes, p), along(axes, q)];
    // 안쪽은 윤곽이 도는 쪽의 왼쪽이다
    const a = Math.abs(v[0] - u[0]) > Math.abs(v[1] - u[1]) ? 1 : 0;
    const inward = a ? v[0] > u[0] : v[1] < u[1];
    const side = SIDE.findIndex(([x, up]) => x === a && up === (inward ? 0 : 1));
    if (!fill(a, no(edges[0]![0])[a]!, inward, edges, (c) => void open.set(4 * key(c) + side, part), 1 - a)) return null;
  }
  // 빈 칸을 모두 찾는다
  const cells = new Set(shut.keys());
  for (const k of open.keys()) cells.add(Math.floor(k / 4));
  /** 그쪽의 이웃한 빈 칸(막혔거나 윤곽 밖이면 -1, 새면 -2) */
  const next = (k: number, a: number, up: number): number => {
    if ((shut.get(k) ?? 0) >> (2 * a + up) & 1) return -1;
    if (a < 2 && open.has(4 * k + SIDE.findIndex(([x, y]) => x === a && y === up))) return -1;
    const c = cellOf(k);
    c[a] += up ? 1 : -1;
    return c[a]! < 0 || c[a]! >= n[a]! ? -2 : key(c);
  };
  for (const k of cells) {
    if (--left < 0) return null;
    for (let a = 0; a < 3; a++)
      for (const up of [0, 1]) {
        const g = next(k, a, up);
        if (g === -2) return null;
        if (g >= 0) cells.add(g);
      }
  }
  /** 칸마다 축마다 뻗을 수 있는 처음과 끝 */
  const reach = new Map<number, [number, number][]>([...cells].map((k) => [k, []]));
  for (let a = 0; a < 3; a++)
    for (const k of cells) {
      if (next(k, a, 0) >= 0) continue;
      const run = [k];
      for (let g = next(k, a, 1); g >= 0; g = next(g, a, 1)) run.push(g);
      const span: [number, number] = [cellOf(k)[a]!, cellOf(run[run.length - 1]!)[a]!];
      for (const g of run) reach.get(g)![a] = span;
    }
  const boxes: { span: [number, number][]; own: number[] }[] = [];
  const cover = new Map<number, number>();
  const tried = new Set<string>();
  for (const k of cells) {
    const span = reach.get(k)!;
    const id = span.join();
    if (tried.has(id)) continue;
    tried.add(id);
    const own: number[] = [];
    let whole = true;
    for (let x = span[0]![0]; whole && x <= span[0]![1]; x++)
      for (let y = span[1]![0]; whole && y <= span[1]![1]; y++)
        for (let z = span[2]![0]; whole && z <= span[2]![1]; z++) {
          const c = key([x, y, z]);
          if (--left < 0) return null;
          if (cells.has(c)) own.push(c);
          else whole = false;
        }
    if (!whole) continue;
    boxes.push({ span, own });
    for (const c of own) cover.set(c, (cover.get(c) ?? 0) + 1);
  }
  if (cover.size !== cells.size) return null;
  const out: Slot[] = [];
  for (const { span, own } of boxes) {
    const [s0, d0, z0] = span.map(([v], a) => planes[a]!.at[v]!) as V3;
    const [s1, d1, z1] = span.map(([, v], a) => planes[a]!.at[v + 1]!) as V3;
    const parts: (number | undefined)[] = [];
    const rims = SIDE.map(([a, up]) => own.filter((c) => cellOf(c)[a] === span[a]![up]));
    for (const [k, l] of rims.entries()) {
      const on = new Set(l.map((c) => open.get(4 * c + k)));
      // 한 쪽의 일부만 트였거나 두 토막에 걸쳤다
      if (on.size > 1) return null;
      parts[k] = [...on][0];
    }
    const free = parts.filter((p) => p !== undefined).length;
    if (!free || free === 4) return null;
    const size: P2 = [s1 - s0, d1 - d0];
    const k = facing(outline, parts, size, level);
    const through = free === 2 && parts[(k + 2) % 4] !== undefined;
    // 깊이가 제 바닥까지인가(다른 홈을 지나 그 너머의 벽까지 뻗은 것이면 깊이라고 할 수 없다)
    if (!through && !rims[(k + 2) % 4]!.some((c) => cover.get(c) === 1)) return null;
    // 깊이가 길이보다 긴데 깊이 방향 내내 옆으로 다른 홈과 통했으면 그 홈의 밑에서 넓어진 것(T홈)이다
    const [a] = SIDE[k]!;
    if (size[a]! - size[1 - a]! > level)
      for (const m of [(k + 1) % 4, (k + 3) % 4]) {
        const met = new Set(rims[m]!.filter((c) => next(c, SIDE[m]![0], SIDE[m]![1]) >= 0).map((c) => cellOf(c)[a]));
        if (parts[m] === undefined && met.size === span[a]![1] - span[a]![0] + 1) return null;
      }
    out.push({ ...cornersOf(axes, [s0, d0, s1, d1], k), lo: z0, hi: z1, part: parts[k]!, open: [parts[(k + 3) % 4] !== undefined, parts[(k + 1) % 4] !== undefined], through });
  }
  return out;
}

/** 한 변(p)에서 들여다보아 바닥이 모두 보이는 빈 자리를 겹마다. thin: 자리를 더할 때 변 위의 점으로 볼 거리 */
function stacked(faces: Faces, net: Net, body: readonly number[], by: ReadonlyMap<number, readonly Mouth[]>, p: number, ask: SlotAsk, xy: (i: number) => P2, { tol, roundTol }: Tols, thin: number): { slots: Slot[]; bores: Bore[] } | null {
  const { outline, high, level, mm } = ask;
  const axes = axesOf(outline[p]!);
  const at = once((i): V3 => [...along(axes, xy(i)), high(net.weld.p[i]!)]);
  const near = (x: number, y: number): boolean => Math.abs(x - y) <= level;
  const looks = looksOf(faces, ask, axes);
  const floors: { d: number; f: number }[] = [];
  for (const f of body) {
    const lean = looks(f)[1];
    let [lo, hi] = [Infinity, -Infinity];
    for (const v of net.rim.get(f)!) [lo, hi] = [Math.min(lo, at(v)[1]), Math.max(hi, at(v)[1])];
    if (hi - lo <= level && Math.abs(lean) > 0.7) {
      if (lean > 0) return null;
      floors.push({ d: (lo + hi) / 2, f });
    } else if (Math.abs(lean) * (hi - lo) > level) return null;
  }
  const weld = new Weld(thin);
  const q = (i: number): P2 => weld.p[i] as unknown as P2;
  const id = once((v) => weld.id([at(v)[0], at(v)[2], 0]));
  /** 맞은편으로 뚫린 자리의 깊이와 변, 트인 끝 */
  const exits: { d: number; edges: readonly Mouth[] }[] = [];
  const ends: [number | undefined, number | undefined] = [undefined, undefined];
  for (const [part, edges] of by) {
    if (part === p) continue;
    const [s, d] = at(edges[0]![0]);
    const all = (a: 0 | 1, v: number): boolean => edges.every(([i, j]) => near(at(i)[a], v) && near(at(j)[a], v));
    if (all(1, d)) exits.push({ d, edges });
    else if (all(0, s) && (near(s, 0) || near(s, axes.l))) ends[near(s, 0) ? 0 : 1] = part;
    else return null;
  }
  // 원·호 번호는 깊이마다의 변을 한 평면에 눌러 다시 찾는다
  const curve = new Map<number, number>();
  const segs = new Map<number, number[]>();
  for (const f of body)
    eachEdge(net, f, (i, j, k) => {
      const c = net.curve.get(k);
      const [a, b] = [id(i), id(j)];
      if (c === undefined || !near(at(i)[1], at(j)[1]) || a === b || curve.has(edgeKey(a, b))) return;
      curve.set(edgeKey(a, b), c);
      push(segs, c, a);
      push(segs, c, b);
    });
  const fits = new Map<number, Fit>();
  const fit = (c: number | undefined): Fit | undefined => {
    if (c === undefined) return undefined;
    let x = fits.get(c);
    if (!x) fits.set(c, (x = fitCurve(segs.get(c)!, () => true, q, roundTol)));
    return x;
  };
  // 깊은 것부터
  const levels: { d: number; loops: number[][]; exit?: number }[] = [];
  floors.sort((a, b) => b.d - a.d);
  for (let k = 0; k < floors.length; ) {
    const { d } = floors[k]!;
    const tri: number[] = [];
    for (; k < floors.length && d - floors[k]!.d <= level; k++) {
      const { f } = floors[k]!;
      for (let t = faces.start[f]!; t < faces.start[f]! + faces.count[f]!; t++) for (const x of faces.tri(faces.item[f]!, t)) tri.push(id(net.weld.id(x, false)));
    }
    if ((floors[k]?.d ?? 0) > d - 3 * level) return null;
    const loops = rings(tri, q, thin);
    if (!loops?.length) return null;
    levels.push({ d, loops });
  }
  for (const { d, edges } of exits) {
    const loops = chained(edges.map(([i, j]): [number, number] => [id(i), id(j)]));
    if (!loops || levels.some((x) => Math.abs(x.d - d) < 3 * level)) return null;
    levels.push({ d, loops: loops.map((l) => (areaOf(l.map(q)) < 0 ? l.reverse() : l)), exit: edges[0]![2] });
  }
  levels.sort((a, b) => b.d - a.d);
  const slots: Slot[] = [];
  const bores: Bore[] = [];
  /** 지금까지 더한 자리들의 테두리와, 꼭짓점 → 그 자리 */
  const seen = new Set<number[]>();
  const of = new Map<number, number[]>();
  for (const { d, loops, exit } of levels) {
    const through = exit !== undefined;
    const met = new Set<number[]>();
    for (const l of loops) for (const v of l) if (of.has(v)) met.add(of.get(v)!);
    const sum = met.size ? without([...loops, ...met], [], q, thin) : loops;
    if (!sum) return null;
    for (const l of met) {
      seen.delete(l);
      for (const v of l) of.delete(v);
    }
    for (const l of sum) {
      const ring = traced(l, q, (i, j) => curve.get(edgeKey(i, j)), fit, { tol, roundTol });
      // 가운데 남은 섬
      if (ring.size <= 0) return null;
      guessRounds([ring], mm, roundTol);
      seen.add(l);
      for (const v of l) of.set(v, l);
      const round = mouthOf(ring.parts, level);
      if (round && round.c === round.e) {
        const { c, r } = round;
        bores.push({ a: backTo(axes, c[0], 0), b: backTo(axes, c[0], d), r, z: c[1], part: p, through, again: false });
        continue;
      }
      const half = halfOf(ring, level);
      let [s0, s1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const { a, b } of ring.parts)
        for (const [s, z] of [a, b]) {
          [s0, s1] = [Math.min(s0, s), Math.max(s1, s)];
          [z0, z1] = [Math.min(z0, z), Math.max(z1, z)];
        }
      if (round) [s0, s1] = [round.c[0] - round.r, round.e[0] + round.r];
      else if (half) [s0, s1] = half.dir > 0 ? [half.flat, half.along + half.r] : [half.along - half.r, half.flat];
      else if (ring.parts.length !== 4 || ring.parts.some(({ a, b, round }) => round || (!near(a[0], b[0]) && !near(a[1], b[1])))) return null;
      if (s1 - s0 < 3 * level || z1 - z0 < 3 * level) return null;
      const open: [boolean, boolean] = [ends[0] !== undefined && near(s0, 0), ends[1] !== undefined && near(s1, axes.l)];
      if ((round && (open[0] || open[1])) || (half && open[half.dir > 0 ? 1 : 0])) return null;
      const kind: Pick<Slot, 'round' | 'tip'> = round ? { round: true } : half ? { round: 'end', ...(open[0] || open[1] ? {} : { tip: half.dir > 0 ? 1 : 0 }) } : {};
      // 둥근 것은 그 모양이 보이는 변의 것이고, 네모는 상자 하나일 때(slots.ts)와 같은 규칙으로 변을 고른다
      const parts = [p, open[1] ? ends[1] : undefined, exit, open[0] ? ends[0] : undefined];
      if (!parts.includes(undefined)) return null;
      const k = round || half ? 0 : facing(outline, parts, [s1 - s0, d], level);
      slots.push({ ...cornersOf(axes, [s0, 0, s1, d], k), lo: z0, hi: z1, part: parts[k]!, open: [parts[(k + 3) % 4] !== undefined, parts[(k + 1) % 4] !== undefined], through: through && k % 2 === 0, ...kind });
    }
  }
  // 꼭짓점은 나누지 않아도 변이 맞닿은 두 자리는 이어진 것이다: 입구의 줄이 테두리의 수(두 끝이 트인 것은 둘)만큼 있어야 한다
  const lines = new Map<number, number[]>();
  for (const [i, j] of by.get(p)!) {
    push(lines, id(i), id(j));
    push(lines, id(j), id(i));
  }
  let count = 0;
  const went = new Set<number>();
  for (const v of lines.keys()) {
    if (went.has(v)) continue;
    count++;
    const line = new Set([v]);
    for (const x of line) {
      went.add(x);
      for (const y of lines.get(x)!) line.add(y);
    }
  }
  for (const l of seen) {
    const s = l.map((v) => q(v)[0]);
    const tips = [s.some((x) => ends[0] !== undefined && near(x, 0)), s.some((x) => ends[1] !== undefined && near(x, axes.l))];
    count -= tips[0] && tips[1] ? 2 : 1;
  }
  if (count) return null;
  // 남은 테두리들이 입구와 같은가(넓이로)
  const [area, around] = [...seen].reduce(([s, l], x) => [s + areaOf(x.map(q)), l + roundOf(x.map(q))], [0, 0]);
  const mouth = by.get(p)!.reduce((s, [i, j]) => s + ((at(j)[0] - at(i)[0]) * (at(i)[2] + at(j)[2])) / 2, 0);
  return Math.abs(Math.abs(mouth) - area) <= level * around ? { slots, bores } : null;
}
/** 변들을 고리로 잇는다. 닫히지 않으면 null */
function chained(edges: readonly [number, number][]): number[][] | null {
  const next = new Map<number, number[]>();
  for (const [a, b] of edges) {
    push(next, a, b);
    push(next, b, a);
  }
  if ([...next.values()].some((l) => l.length !== 2)) return null;
  const out: number[][] = [];
  const done = new Set<number>();
  for (const v of next.keys()) {
    if (done.has(v)) continue;
    const loop: number[] = [];
    for (let x: number | undefined = v; x !== undefined; x = next.get(x)!.find((y) => !done.has(y))) {
      done.add(x);
      loop.push(x);
    }
    out.push(loop);
  }
  return out;
}

/** 이어진 면들(body)을 저마다 옆면에서 판 홈과 구멍으로. 답이 하나로 정해지지 않으면 null */
export function joinedOf(faces: Faces, net: Net, body: readonly number[], mouth: readonly Mouth[], ask: SlotAsk, xy: (i: number) => P2, tols: Tols): { slots: Slot[]; bores: Bore[] } | null {
  const boxes = united(faces, net, body, mouth, ask, xy);
  let got = boxes && { slots: boxes, bores: [] as Bore[] };
  if (!got) {
    const by = new Map<number, Mouth[]>();
    for (const m of mouth) {
      const l = by.get(m[2]);
      if (l) l.push(m);
      else by.set(m[2], [m]);
    }
    const long = new Map([...by].map(([p, l]) => [p, l.reduce((s, [i, j]) => s + gap(xy(i), xy(j)), 0)]));
    // 폭이 홈과 같은 둥근 구멍은 벽에 닿는 데의 토막이 벽과 거의 겹친다(반지름 3 mm를 96토막으로 나누면 0.006 mm). 그런 점을 벽 위의 점으로 보면 벽이 패므로, 안 되면 더 촘촘히 가른다
    if (by.size <= SIDES)
      for (const p of [...by.keys()].sort((a, b) => long.get(b)! - long.get(a)! || a - b)) {
        got = stacked(faces, net, body, by, p, ask, xy, tols, tols.tol) ?? stacked(faces, net, body, by, p, ask, xy, tols, tols.tol / 10);
        if (got) break;
      }
  }
  if (!got) return null;
  if (got.slots.length + got.bores.length > 1) for (const l of [got.slots, got.bores]) for (const x of l) x.joined = true;
  return got;
}
