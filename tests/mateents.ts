/** 571차: 맞닿는 판을 mm로 짓는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다). 판은 모형에 놓일 자세 그대로의 상자이고, 여섯 면 어디에나 둥근 구멍이나 두 끝이 둥근 홈을 낸다 */
import type { PlateList, PlateMouth } from '../src/app/protocol';
import type { EdgeProps, Ents, FaceSpec, Model, V } from './twowriters';

/** at: 구멍을 낸 면의 두 축(축의 차례대로)에서 가운데의 자리(상자의 모퉁이에서), depth가 없으면 뚫린 것, half·along: 홈의 두 반원 가운데 사이의 절반과 뻗은 축(at의 0이나 1) */
export interface Drill {
  on: 'x-' | 'x+' | 'y-' | 'y+' | 'z-' | 'z+';
  at: [number, number];
  r: number;
  depth?: number;
  half?: number;
  along?: 0 | 1;
  n?: number;
  /** 곡선 번호 없이 다각형으로만 */
  plain?: boolean;
}
export function drilled(size: V, drills: readonly Drill[] = [], digits?: number): Ents {
  const pts: V[] = [];
  const put = (p: number[]): number => pts.push(p.map((v) => (digits === undefined ? v / 25.4 : +(v / 25.4).toFixed(digits))) as V) - 1;
  const box = Array.from({ length: 8 }, (_, k) => put([k & 1 ? size[0] : 0, k & 2 ? size[1] : 0, k & 4 ? size[2] : 0]));
  // 바깥에서 보아 반시계
  const sides: Record<Drill['on'], number[][]> = { 'x-': [[0, 4, 6, 2]], 'x+': [[1, 3, 7, 5]], 'y-': [[0, 1, 5, 4]], 'y+': [[2, 6, 7, 3]], 'z-': [[0, 2, 3, 1]], 'z+': [[4, 5, 7, 6]] };
  for (const k in sides) sides[k as Drill['on']] = [sides[k as Drill['on']][0]!.map((v) => box[v]!)];
  const faces: FaceSpec[] = [];
  const props = new Map<string, EdgeProps>();
  const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  let arcs = 0;
  for (const { on, at, r, depth, half = 0, along = 0, n = 24, plain } of drills) {
    const a = 'xyz'.indexOf(on[0]!);
    const up = on[1] === '+';
    const [u, v] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1];
    /** 축 u에서 v로 도는 고리(홈이면 두 반원) */
    const ring = (deep: number): number[] => {
      const m = half ? n + 2 : n;
      const l = Array.from({ length: m }, (_, k) => {
        const last = half > 0 && k > n / 2;
        const t = (2 * Math.PI * (last ? k - 1 : k)) / n - (half ? Math.PI / 2 : 0);
        const p = [0, 0, 0];
        const s = half ? (last ? -half : half) : 0;
        const [x, y] = [s + r * Math.cos(t), r * Math.sin(t)];
        p[u] = at[0] + (along ? -y : x);
        p[v] = at[1] + (along ? x : y);
        p[a] = up ? size[a]! - deep : deep;
        return put(p);
      });
      if (!plain) {
        const ids = half ? [arcs++, arcs++] : [arcs++];
        l.forEach((p, k) => {
          if (!half || (k !== n / 2 && k !== m - 1)) props.set(key(p, l[(k + 1) % m]!), { arc: ids[half && k > n / 2 ? 1 : 0]! });
        });
      }
      return l;
    };
    const [top, end] = [ring(0), ring(depth ?? size[a]!)];
    // u × v가 바깥을 보면 고리는 밖에서 보아 반시계다
    const ccw = (a !== 1) === up;
    const flip = (l: number[], f: boolean): number[] => (f ? [...l].reverse() : l);
    sides[on].push(flip(top, ccw));
    if (depth === undefined) sides[`${on[0]}${up ? '-' : '+'}` as Drill['on']].push(flip(end, !ccw));
    else faces.push({ loops: [flip(end, !ccw)] });
    top.forEach((p, k) => {
      const next = (k + 1) % top.length;
      faces.push({ loops: [flip([p, top[next]!, end[next]!, end[k]!], ccw)] });
      props.set(key(p, end[k]!), { soft: true, smooth: true });
    });
  }
  for (const loops of Object.values(sides)) faces.unshift({ loops });
  const arc = { center: [0, 0, 0] as V, normal: [0, 0, 1] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 };
  return { pts, faces, edge: (p, q) => props.get(key(p, q)) ?? {}, ...(arcs ? { arcs: Array.from({ length: arcs }, () => arc) } : {}) };
}

/** 점을 옮긴 사본(어그러뜨려도 된다 — 연귀) */
export const moved = (e: Ents, f: (p: V) => V): Ents => ({ ...e, pts: e.pts!.map((p) => f(p.map((v) => v * 25.4) as V).map((v) => v / 25.4) as V) });

/** 판마다 정의 하나. at: 놓은 자리들(mm로 옮기거나, 열여섯 수의 자세) */
export const scene = (parts: readonly [name: string, ents: Ents, ...at: (V | number[])[]][], o: Partial<Model> = {}, unit = 2): Model => ({
  defs: parts.map(([name, ents]) => ({ name, kind: 'component', ents })),
  root: { insts: parts.flatMap(([, , ...at], def) => at.map((p) => ({ kind: 'component' as const, def, m: p.length === 3 ? [1, 0, 0, 0, 1, 0, 0, 0, 1, ...p.map((v) => v / 25.4), 1] : p }))) },
  options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]],
  ...o,
});

/** 짝 하나: 무엇, 가의 지름·깊이, 나의 지름·깊이(없으면 0), 어긋난 두 거리(작은 것부터) */
export interface PairWant { what: string; a: number[]; b: number[]; by: number[] }
export interface MateWant { kind: string; name: string; size: number[]; gap: number; bite: number; pairs: PairWant[] }
/**
 * 무작위 모형: 넓은 판 「나」(x가 두께, 오른쪽 겉면이 x = 0)의 오른쪽에 선반을, 왼쪽에 덧댄 판을 붙인다. 답은 넣은 수로만 셈한다.
 * 떨어짐 · 파고듦 · 어긋남은 저마다의 허용치 앞뒤에서 고르고(edge: 반올림한 좌표면 넉넉히), 판마다 여러 번 놓기 · 거울 · 돌림 · 늘임 · 그룹 속의 그룹 · 인치가 섞인다
 */
export function mateCase(roll: () => number): { m: Model; want: MateWant[]; lone: number[][]; tags: string[] } {
  const ri = (a: number, b: number): number => a + Math.floor(roll() * (b - a + 1));
  const pick = <X,>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const digits = pick([undefined, undefined, 4, 3]);
  const e = digits === 3 ? 0.07 : digits === 4 ? 0.02 : 0.005;
  const tags = new Set<string>([digits ? `소수 ${digits}자리` : '그대로 적은 좌표']);
  const [D, H, T] = [ri(300, 500), ri(500, 800), pick([15, 18, 25])];
  const holes: Drill[] = [];
  const want: MateWant[] = [];
  const lone: number[][] = [];
  const defs: { name: string; ents: Ents }[] = [];
  const insts: { def: number; m: number[] }[] = [];
  /** 구멍의 짝 하나를 고른다: 가의 구멍(가의 자리), 나의 구멍 */
  const drillPair = (blindA: number, blindB: number, max: number): { a?: { r: number; depth?: number }; b?: { r: number; depth?: number }; what: string; d: number } => {
    const [da, db] = [ri(8, blindA), ri(5, blindB)];
    const r = pick([2.5, 4, 4]);
    const what = pick(['same', 'same', 'same', 'size', 'screw', 'a', 'b']);
    const d = pick([0, 0, 0.2 - e, 0.2 + e, 1, 4, 10 - e, 10 + e, 15]);
    if (d > max) return { a: { r, depth: da }, b: { r, depth: db }, what: 'same', d: 0 };
    return what === 'same' ? { a: { r, depth: da }, b: { r, depth: db }, what, d } : what === 'size' ? { a: { r, depth: da }, b: { r: r + 1, depth: db }, what, d } : what === 'screw' ? { a: { r: 1.5, depth: da }, b: { r: pick([2, 2.5, 3]) }, what, d } : what === 'a' ? { a: { r, depth: da }, what, d: 0 } : { b: { r, depth: db }, what, d: 0 };
  };
  const wanted = (x: ReturnType<typeof drillPair>, by: number[], inA: boolean, inB: boolean, thruB: number): PairWant[] => {
    const [a, b] = [x.a ? [2 * x.a.r, x.a.depth!] : [], x.b ? [2 * x.b.r, x.b.depth ?? thruB] : []];
    if (x.a && x.b && x.d <= 10 && (inA || inB)) return [{ what: x.d > 0.2 ? 'off' : x.what === 'same' ? 'fit' : x.what, a, b, by: x.d > 0.2 ? [...by].sort((p, q) => p - q) : [] }];
    return [...(x.a && inA ? [{ what: 'only', a, b: [], by: [] }] : []), ...(x.b && inB ? [{ what: 'only', a: [], b, by: [] }] : [])];
  };
  // 오른쪽: 선반들(아래에서 위로, 적어도 70 mm씩 띄운다)
  let z = ri(20, 60);
  for (let k = ri(1, 3); k > 0 && z < H - 60; k--) {
    const [L, W, t] = [ri(200, 450) * 2, ri(150, D - 20), pick([12, 18, 18, 22])];
    const name = `선반${defs.length}`;
    const twice = z < H - 180 && roll() < 0.4;
    const stretch = roll() < 0.3;
    if (twice) tags.add('같은 정의를 두 번');
    if (stretch) tags.add('늘여 놓음');
    // 앞으로 내민 선반: 끝의 구멍은 나의 밖일 수 있다
    const y0 = pick([ri(0, D - W), ri(0, D - W), D - W + 60]);
    if (y0 + W > D) tags.add('옆으로 내밈');
    const spots = Array.from({ length: ri(0, 4) }, (_, i) => 25 + i * ri(32, 36)).filter((y) => y < W - 20);
    const mine: Drill[] = [];
    const far = roll() < 0.3 ? 14 : 0;
    if (far) mine.push({ on: 'x+', at: [W / 2, t / 2], r: 2.5, depth: far });
    const list = spots.map((y) => {
      const x = drillPair(30, T - 4, 15);
      const r = Math.max(x.a?.r ?? 0, x.b?.r ?? 0);
      const v = t / 2 + pick([0, 0, 1, -1]) * Math.max(0, Math.min(1.5, t / 2 - r - 1));
      const way = pick([0, 1, 2]);
      const by = way === 0 ? [x.d, 0] : way === 1 ? [0, x.d] : [x.d * 0.6, x.d * 0.8];
      const sign = [pick([1, -1]), pick([1, -1])];
      if (x.a) mine.push({ on: 'x-', at: [y, v], r: x.a.r, depth: x.a.depth! / (stretch ? 2 : 1) });
      return { x, y, v, by, sign };
    });
    const def = defs.push({ name, ents: drilled([stretch ? L / 2 : L, W, t], mine.map((m) => (m.on === 'x+' && stretch ? { ...m, depth: far / 2 } : m)), digits) }) - 1;
    for (let copy = 0; copy < (twice ? 2 : 1); copy++) {
      const d = pick([0, 0, 0, 0.2 - e, 0.2 + e, 0.6, 1 - e, 1 + e, 5, -(0.2 - e), -(0.2 + e), -4]);
      insts.push({ def, m: [stretch ? 2 : 1, 0, 0, 0, 1, 0, 0, 0, 1, d / 25.4, y0 / 25.4, z / 25.4, 1] });
      const met = d <= 1;
      const pairs: PairWant[] = [];
      for (const { x, y, v, by, sign } of list) {
        const [ya, za] = [y0 + y, z + v];
        const [yb, zb] = [ya + by[0]! * sign[0]!, za + by[1]! * sign[1]!];
        const drawn = !!x.b && yb > x.b.r + 1 && yb < D - x.b.r - 1;
        const real = drawn ? x : { ...x, b: undefined };
        if (drawn) holes.push({ on: 'x+', at: [yb, zb], r: x.b!.r, ...(x.b!.depth ? { depth: x.b!.depth } : {}) });
        const inA = ya <= D;
        const inB = yb >= y0 && yb <= y0 + W && zb >= z && zb <= z + t;
        if (met) pairs.push(...wanted(real as typeof x, by, inA, inB, T));
        if (x.a && !(met && (inA || (drawn && x.d <= 10 && inB)))) lone.push([2 * x.a.r, x.a.depth!]);
      }
      if (far) lone.push([5, far]);
      if (met) want.push({ kind: 'edge', name, size: [Math.min(D, y0 + W) - y0, t], gap: d > 0.2 ? d : 0, bite: d < -0.2 ? -d : 0, pairs });
      tags.add(d > 1 ? '붙지 않음' : d > 0.2 ? '떨어짐' : d < -0.2 ? '파고듦' : '맞닿음');
      z += t + ri(70, 110);
    }
  }
  // 왼쪽: 덧댄 판 하나(넓은 면끼리)
  if (roll() < 0.5) {
    const [w, h, t] = [ri(120, D - 40), ri(200, H - 60), pick([9, 12])];
    const [y0, z0] = [ri(5, D - w - 5), ri(5, H - h - 5)];
    const d = pick([0, 0, 0.2 - e, 0.2 + e, 1 - e, 1 + e]);
    const mine: Drill[] = [];
    const pairs: PairWant[] = [];
    // 오른쪽의 뚫린 구멍이 왼쪽으로도 나오므로 여기서는 그런 구멍이 있으면 짝을 새로 내지 않고 센다
    for (const x of holes) if (x.depth === undefined && x.at[0] >= y0 && x.at[0] <= y0 + w && x.at[1] >= z0 && x.at[1] <= z0 + h && d <= 1) pairs.push({ what: 'only', a: [], b: [2 * x.r, T], by: [] });
    defs.push({ name: '덧댐', ents: drilled([t, w, h], mine, digits) });
    insts.push({ def: defs.length - 1, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, (-T - t - d) / 25.4, y0 / 25.4, z0 / 25.4, 1] });
    if (d <= 1) want.push({ kind: 'faces', name: '덧댐', size: [Math.max(w, h), Math.min(w, h)], gap: d > 0.2 ? d : 0, bite: 0, pairs });
    tags.add('넓은 면끼리');
  }
  defs.push({ name: '나', ents: drilled([T, D, H], holes, digits) });
  insts.push({ def: defs.length - 1, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, -T / 25.4, 0, 0, 1] });
  // 온 모형의 자세: 아무렇게나 돌리고, 때로 뒤집고, 그룹 속의 그룹에 넣는다
  const q = Array.from({ length: 4 }, () => roll() - 0.5);
  const l = Math.hypot(...q);
  const [a, b, c, g] = q.map((v) => v / l) as [number, number, number, number];
  const still = roll() < 0.3;
  const flip = roll() < 0.3 ? -1 : 1;
  const pose = still
    ? [flip, 0, 0, 0, 1, 0, 0, 0, 1]
    : [flip * (1 - 2 * (c * c + g * g)), flip * 2 * (b * c + a * g), flip * 2 * (b * g - a * c), 2 * (b * c - a * g), 1 - 2 * (b * b + g * g), 2 * (c * g + a * b), 2 * (b * g + a * c), 2 * (c * g - a * b), 1 - 2 * (b * b + c * c)];
  tags.add(still ? '바로 놓음' : '아무렇게나 돌림');
  if (flip < 0) tags.add('거울');
  const inch = roll() < 0.3;
  if (inch) tags.add('인치');
  const all = [...defs.map(({ name, ents }) => ({ name, kind: 'component' as const, ents })), { name: '속', kind: 'group' as const, ents: { insts: insts.map((x) => ({ kind: 'component' as const, ...x })) } as Ents }];
  const m: Model = {
    defs: [...all, { name: '겉', kind: 'group' as const, ents: { insts: [{ kind: 'group' as const, def: all.length - 1, m: [0, 1, 0, -1, 0, 0, 0, 0, 1, ri(-20, 20), 3, 0, 1] }] } as Ents }],
    root: { insts: [{ kind: 'group' as const, def: all.length, m: [...pose, ri(-50, 50), ri(-50, 50), 0, 1] }] },
    options: [['UnitsOptions', [['LengthUnit', { i32: inch ? 0 : 2 }]]]],
  };
  return { m, want, lone, tags: [...tags] };
}
/** 목록에서 같은 꼴로 */
export function mateSaid(l: PlateList): { want: MateWant[]; lone: number[][]; dim: number } {
  const name = ([r, k]: readonly [number, number]): string => l.rows[r]!.names[l.rows[r]!.who?.[k] ?? 0]!;
  const two = (m?: PlateMouth): number[] => (m ? [m.d, m.depth] : []);
  return {
    want: (l.joins ?? []).map((j) => {
      const swap = name(j.a) === '나';
      return { kind: j.kind, name: name(swap ? j.b : j.a), size: j.size, gap: j.gap ?? 0, bite: j.bite ?? 0, pairs: j.pairs.map((p) => ({ what: p.what, a: two(swap ? p.b : p.a), b: two(swap ? p.a : p.b), by: [...(p.by ?? [])].sort((x, y) => x - y) })) };
    }),
    lone: (l.lone ?? []).flatMap((x) => x.holes.map(two)),
    dim: (l.joins ?? []).filter((j) => j.dim).length,
  };
}
/** 두 무리가 수의 차 near 안에서 같은 것끼리 짝지어지나. 다르면 첫 다름 */
export function mateDiff(a: Pick<ReturnType<typeof mateSaid>, 'want' | 'lone'>, b: Pick<ReturnType<typeof mateSaid>, 'want' | 'lone'>, near: number): string {
  const same = (x: unknown, y: unknown): boolean =>
    typeof x === 'number' ? Math.abs(x - (y as number)) <= near : Array.isArray(x) ? Array.isArray(y) && bag(x, y) : x && typeof x === 'object' ? Object.keys(x).every((k) => same(x[k as never], (y as never)[k])) : x === y;
  // 수의 줄은 차례대로, 나머지는 차례 없이
  const bag = (x: unknown[], y: unknown[]): boolean => {
    if (x.length !== y.length) return false;
    if (x.every((v) => typeof v === 'number')) return x.every((v, k) => same(v, y[k]));
    const left = [...y];
    return x.every((v) => { const k = left.findIndex((w) => same(v, w)); if (k < 0) return false; left.splice(k, 1); return true; });
  };
  if (!bag(a.want, b.want)) return `붙음 ${JSON.stringify(a.want.filter((x) => !b.want.some((y) => same(x, y))))} ≠ ${JSON.stringify(b.want.filter((x) => !a.want.some((y) => same(x, y))))}`;
  return bag(a.lone, b.lone) ? '' : `남은 구멍 ${JSON.stringify(a.lone)} ≠ ${JSON.stringify(b.lone)}`;
}
