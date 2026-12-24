/** 579차: 각재를 mm로 짓고, 앱이 적은 글을 다시 입체로 옮겨 지은 것과 견주는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다) */
import type { PlateBarWork } from '../src/app/protocol';
import { shuffled } from './pegents';
import { type Bite, carved, type P2 } from './plateents';
import type { EdgeProps, Ents, FaceSpec, Model, V } from './twowriters';

export type On = 'x-' | 'x+' | 'y-' | 'y+' | 'z-' | 'z+';
/** 바깥 면에 낸 구멍이나 홈 하나: ring은 그 면의 두 축(차례대로)에서 반시계 방향의 입구, depth가 없으면 뚫린 것 */
export interface Sink {
  on: On;
  ring: P2[];
  depth?: number;
  /** 모퉁이만 둥글거나 온통 둥근 벽(부드러운 선) */
  soft?: boolean;
  /** 입구와 바닥을 곡선 번호가 있는 원으로(없으면 다각형으로만 남은 것) */
  arc?: boolean;
}
export const circle = (x: number, y: number, r: number, n = 24): P2[] => Array.from({ length: n }, (_, k) => [x + r * Math.cos((2 * Math.PI * k) / n), y + r * Math.sin((2 * Math.PI * k) / n)]);
/** 네모(모퉁이의 반지름 r, 0이면 각짐) */
export const box2 = (x0: number, y0: number, x1: number, y1: number, r = 0, n = 6): P2[] =>
  r ? ([[x1 - r, y0 + r, -1], [x1 - r, y1 - r, 0], [x0 + r, y1 - r, 1], [x0 + r, y0 + r, 2]] as const).flatMap(([x, y, k]) => Array.from({ length: n + 1 }, (_, i): P2 => { const a = (Math.PI / 2) * (k + i / n); return [x + r * Math.cos(a), y + r * Math.sin(a)]; }))
  : [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** 여섯 면에 구멍과 홈을 낸 상자. 서로 만나도 면을 자르지 않고 겹쳐 둔다(밀어 넣기만 한 것) */
export function holed(size: V, sinks: readonly Sink[]): Ents {
  const pts: V[] = [];
  const put = (p: number[]): number => pts.push(p.map((v) => v / 25.4) as V) - 1;
  const box = Array.from({ length: 8 }, (_, k) => put([k & 1 ? size[0] : 0, k & 2 ? size[1] : 0, k & 4 ? size[2] : 0]));
  const sides: Record<On, number[][]> = { 'x-': [[0, 4, 6, 2]], 'x+': [[1, 3, 7, 5]], 'y-': [[0, 1, 5, 4]], 'y+': [[2, 6, 7, 3]], 'z-': [[0, 2, 3, 1]], 'z+': [[4, 5, 7, 6]] };
  for (const k in sides) sides[k as On] = [sides[k as On][0]!.map((v) => box[v]!)];
  const faces: FaceSpec[] = [];
  const props = new Map<string, EdgeProps>();
  const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  let arcs = 0;
  for (const { on, ring, depth, soft, arc } of sinks) {
    const a = 'xyz'.indexOf(on[0]!);
    const up = on[1] === '+';
    const [u, v] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1];
    const lay = (deep: number): number[] => ring.map((q) => { const p = [0, 0, 0]; p[u] = q[0]; p[v] = q[1]; p[a] = up ? size[a]! - deep : deep; return put(p); });
    const [top, end] = [lay(0), lay(depth ?? size[a]!)];
    // u × v가 바깥을 보면 고리는 밖에서 보아 반시계다
    const ccw = (a !== 1) === up;
    const flip = (l: number[], f: boolean): number[] => (f ? [...l].reverse() : l);
    sides[on].push(flip(top, ccw));
    if (depth === undefined) sides[`${on[0]}${up ? '-' : '+'}` as On].push(flip(end, !ccw));
    else faces.push({ loops: [flip(end, !ccw)] });
    top.forEach((p, k) => {
      const next = (k + 1) % top.length;
      faces.push({ loops: [flip([p, top[next]!, end[next]!, end[k]!], ccw)] });
      if (soft) props.set(key(p, end[k]!), { soft: true, smooth: true });
      if (arc) for (const [i, l] of [top, end].entries()) props.set(key(l[k]!, l[next]!), { arc: arcs + i });
    });
    if (arc) arcs += 2;
  }
  for (const loops of Object.values(sides)) faces.unshift({ loops });
  const one = { center: [0, 0, 0] as V, normal: [0, 0, 1] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 };
  return { pts, faces, edge: (p, q) => props.get(key(p, q)) ?? {}, ...(arcs ? { arcs: Array.from({ length: arcs }, () => one) } : {}) };
}

/** 지은 것 하나: 살을 없앤 자리(장부는 남은 살)의 상자 [x0,y0,z0,x1,y1,z1]과 그 종류. r: 둥근 구멍의 반지름이나 모퉁이의 반지름 */
export interface Solid {
  kind: 'hole' | 'slot' | 'tenon';
  box: number[];
  r?: number;
  /** 뚫린 것의 축(0~2), 둥근 구멍은 늘 */
  axis?: number;
  /** 다른 면의 것과 속에서 만났나(모퉁이의 둥근 데에 따라 갈리면 없다) */
  joined?: boolean;
}
/** 두 구멍이 살 속에서 함께 비우는 데가 있나: 겹친 상자를 잘게 나눠 두 구멍에 모두 드는 점을 찾는다. 둥근 모퉁이를 네모로 볼 때와 뺄 때의 답이 다르면 undefined */
function struck(a: Solid, b: Solid): boolean | undefined {
  const [lo, hi] = [0, 1].map((k) => [0, 1, 2].map((i) => (k ? Math.min(a.box[i + 3]!, b.box[i + 3]!) : Math.max(a.box[i]!, b.box[i]!)))) as [number[], number[]];
  if (a.kind === 'tenon' || b.kind === 'tenon' || lo.some((v, k) => hi[k]! - v < 0.15)) return false;
  const holds = ({ kind, box, r = 0, axis }: Solid, p: number[], full: boolean): boolean => {
    if (kind === 'hole') return [0, 1, 2].filter((k) => k !== axis).reduce((s, k) => s + (p[k]! - (box[k]! + box[k + 3]!) / 2) ** 2, 0) < r * r;
    // 어느 면에서 팠는지 모르므로 모퉁이에서는 두 축씩 세 번 모두 본다
    return full || [[0, 1], [0, 2], [1, 2]].every((l) => { const [u, v] = l.map((k) => Math.max(0, box[k]! + r - p[k]!, p[k]! - box[k + 3]! + r)) as [number, number]; return Math.hypot(u, v) <= r; });
  };
  const N = 16;
  const any = (full: boolean): boolean => {
    for (let i = 0; i < N ** 3; i++) {
      const p = [i % N, Math.floor(i / N) % N, Math.floor(i / N / N)].map((v, k) => lo[k]! + ((v + 0.5) / N) * (hi[k]! - lo[k]!));
      if (holds(a, p, full) && holds(b, p, full)) return true;
    }
    return false;
  };
  const [yes, no] = [any(true), !any(false)];
  return yes && no ? undefined : yes;
}
const linked = (l: Solid[]): Solid[] => l.map((a) => {
  const all = l.map((b) => a !== b && struck(a, b));
  return all.includes(true) ? { ...a, joined: true } : all.includes(undefined) ? a : { ...a, joined: false };
});
/** 앱이 적은 글(가공)을 길이·높이·앞쪽의 입체로 옮긴다. size: 앱이 적은 길이 × 폭 × 두께 */
export function solidOf(w: PlateBarWork, [L, W, T]: readonly number[]): Solid | string {
  const { face, kind, at: [a, b], len = 0, wide = 0, thick = 0, depth = 0, d = 0, corner, sunk = 0, through, open } = w;
  if (kind !== 'hole' && kind !== 'slot' && kind !== 'tenon') return kind;
  const size = [L!, W!, T!];
  // 그 면의 축과, 자리 둘이 놓인 축. 앞면에서의 거리는 앞쪽을 +로 두면 뒤집힌다
  const axis = face < 2 ? 0 : face < 4 ? 1 : 2;
  const far = face === 1 || face === 2 || face === 4;
  const [u, v] = axis === 0 ? [1, 2] : axis === 1 ? [0, 2] : [0, 1];
  const lo = [0, 0, 0], hi = [0, 0, 0];
  const span = (k: number, from: number, long: number): void => {
    [lo[k], hi[k]] = k === 2 && axis !== 2 ? [T! - from - long, T! - from] : [from, from + long];
  };
  const deep = kind === 'tenon' ? len : depth;
  [lo[axis], hi[axis]] = far ? [size[axis]! - sunk - deep, size[axis]! - sunk] : [sunk, sunk + deep];
  if (kind === 'hole') {
    span(u, a - d / 2, d);
    span(v, b - d / 2, d);
  } else if (kind === 'tenon') {
    span(1, a, wide);
    span(2, b, thick);
  } else {
    span(u, open === 3 && axis === 0 ? 0 : a, len);
    span(v, b, wide);
  }
  if (corner?.some) return 'corner';
  return { kind, box: [...lo, ...hi], ...(kind === 'hole' ? { r: d / 2, axis } : corner ? { r: corner.r } : w.round === true ? { r: Math.min(len, wide) / 2 } : {}), ...(through ? { axis } : {}), joined: !!w.joined };
}
/** 길이 축을 길이에 두는 여덟 돌림(거울 없음): 지은 것의 축이 앱의 몇째 축에 어느 쪽으로 놓이나 */
const TURNS = ([[0, 1, 2], [0, 2, 1]] as const).flatMap((to) => [1, -1].flatMap((x) => [1, -1].flatMap((y) => { const even = to[1] === 1 ? 1 : -1; return [{ to, way: [x, y, x * y * even] }]; })));
/** 지은 것과 앱이 적은 것이 다른 데(없으면 ''). 어느 쪽을 앞면으로 삼아도 좋다 */
export function barDiff(size: V, solids: readonly Solid[], row: { size: readonly number[]; works?: readonly PlateBarWork[] }, near: number): string {
  const got = (row.works ?? []).map((w) => solidOf(w, row.size));
  const odd = got.filter((x): x is string => typeof x === 'string');
  if (odd.length) return `다른 말: ${odd.join()}`;
  const said = got as Solid[];
  const like = (a: number, b: number): boolean => Math.abs(a - b) <= near;
  let best = '크기가 다름';
  let least = Infinity;
  for (const { to, way } of TURNS) {
    if (!size.every((v, k) => like(v, row.size[to[k]!]!))) continue;
    const want = solids.map((s): Solid => {
      const box = [0, 0, 0, 0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const [a, b] = [s.box[k]!, s.box[k + 3]!];
        [box[to[k]!], box[to[k]! + 3]] = way[k]! > 0 ? [a, b] : [size[k]! - b, size[k]! - a];
      }
      return { ...s, box, ...(s.axis === undefined ? {} : { axis: to[s.axis]! }) };
    });
    const left = [...said];
    const miss = want.filter((s) => {
      const i = left.findIndex((g) => g.kind === s.kind && g.axis === s.axis && like(g.r ?? 0, s.r ?? 0) && (s.joined === undefined || s.joined === g.joined) && g.box.every((v, k) => like(v, s.box[k]!)));
      if (i >= 0) left.splice(i, 1);
      return i < 0;
    });
    if (!miss.length && !left.length) return '';
    if (miss.length + left.length < least) {
      least = miss.length + left.length;
      best = `빠짐 ${JSON.stringify(miss)} · 더함 ${JSON.stringify(left)}`;
    }
  }
  return best;
}

export interface BarCase {
  size: V;
  ents: Ents;
  solids: Solid[];
  tags: string[];
}
/** 각재 하나를 무작위로: 여섯 면의 구멍·홈(둥근 모퉁이도)이거나, 장부·반턱·따냄·만나는 장붓구멍을 네모로 깎은 것 */
export function barCase(roll: () => number): BarCase {
  const pick = <X>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const near = (lo: number, hi: number, step = 0.5): number => lo + Math.round((roll() * (hi - lo)) / step) * step;
  const t = near(24, 60, 1);
  const w = roll() < 0.5 ? t : Math.min(300, Math.round(t * (1 + roll() * 0.45) * 10) / 10);
  const size: V = [near(Math.ceil(Math.max(w, t) * 1.7), 900, 1), ...(roll() < 0.5 ? [w, t] : [t, w]) as [number, number]];
  const tags = [w === t ? '정사각' : '직사각'];
  const solids: Solid[] = [];
  const apart = (a: readonly number[], b: readonly number[], gap: number): boolean => [0, 1, 2].some((k) => a[k]! > b[k + 3]! + gap || b[k]! > a[k + 3]! + gap);
  const [L, W, T] = size;
  if (roll() < 0.55) {
    const sinks: Sink[] = [];
    const count = 1 + Math.floor(roll() * 5);
    /** 다른 면의 구멍과 자르지 않은 채 겹쳐도 되나 */
    const cross = roll() < 0.35;
    for (let tries = 0; sinks.length < count && tries < 40; tries++) {
      const on = pick(['x-', 'x+', 'y-', 'y+', 'y-', 'y+', 'z-', 'z+', 'z-', 'z+'] as const);
      const a = 'xyz'.indexOf(on[0]!);
      const [u, v] = a === 0 ? [1, 2] : a === 1 ? [0, 2] : [0, 1];
      const through = a > 0 && roll() < 0.25;
      const deep = through ? size[a]! : near(3, a ? size[a]! - 4 : 60);
      const kind = pick(['hole', 'hole', 'slot', 'round', 'domino'] as const);
      const [lu, lv] = [kind === 'hole' ? near(3, 12) : near(6, a ? 60 : size[u]! - 6), kind === 'hole' ? 0 : near(4, size[v]! - 6)];
      const [su, sv] = kind === 'hole' ? [lu, lu] : [lu, lv];
      if (su > size[u]! - 4 || sv > size[v]! - 4) continue;
      const [free, q] = [near(2, size[u]! - su - 2), near(2, size[v]! - sv - 2)];
      const by = cross && a && solids.length && roll() < 0.7 ? pick(solids).box[0]! + near(-8, 8) : free;
      const p = Math.min(Math.max(2, by), size[u]! - su - 2);
      const box = [0, 0, 0, 0, 0, 0];
      [box[u], box[u + 3], box[v], box[v + 3]] = [p, p + su, q, q + sv];
      [box[a], box[a + 3]] = on[1] === '+' ? [size[a]! - deep, size[a]!] : [0, deep];
      const hit = solids.filter((s) => !apart(s.box, box, 1.5));
      const half = cross ? hit.map((s) => 'xyz'.indexOf(sinks[solids.indexOf(s)]!.on[0]!)) : [];
      if (hit.length && (!cross || half.includes(a) || hit.some((s) => [0, 1, 2].some((k) => Math.min(s.box[k + 3]!, box[k + 3]!) - Math.max(s.box[k]!, box[k]!) < 0.5)))) continue;
      // 곧은 데가 반원의 한 토막(24각형의 한 변)만 하면 곡선 번호 없이는 원인지 가릴 수 없다: 앱은 「네모나지 않은 홈」이라 하고 감싸는 크기를 적는다
      if (kind === 'domino' && (Math.abs(su - sv) < 1.5 || Math.abs(Math.abs(su - sv) - 0.131 * Math.min(su, sv)) < 0.75)) continue;
      const r = kind === 'round' ? Math.min(near(1, 5), su / 2 - 0.5, sv / 2 - 0.5) : kind === 'domino' ? Math.min(su, sv) / 2 : 0;
      if (kind === 'round' && r < 0.75) continue;
      solids.push({ kind: kind === 'hole' ? 'hole' : 'slot', box, ...(kind === 'hole' ? { r: su / 2 } : r ? { r } : {}), ...(through || kind === 'hole' ? { axis: a } : {}) });
      sinks.push({ on, ring: kind === 'hole' ? circle(p + su / 2, q + su / 2, su / 2) : box2(p, q, p + su, q + sv, r), ...(through ? {} : { depth: deep }), soft: kind !== 'slot' });
      tags.push(`${kind === 'hole' ? '구멍' : kind === 'slot' ? '홈' : kind === 'domino' ? '끝이 둥근 홈' : '둥근 모퉁이'} ${a ? '옆면' : '끝'}${through ? ' 관통' : ''}`);
      if (hit.length) tags.push(a && !half.includes(0) ? '자르지 않고 겹침' : '끝의 구멍과 자르지 않고 겹침');
    }
    return { size, ents: holed(size, sinks), solids: linked(solids), tags };
  }
  const bites: Bite[] = [];
  if (roll() < 0.2) {
    // 길이를 따라 판 홈과 턱: 끝에서 끝까지거나 한쪽에서 멈춘 것 하나나, 마주 보는 두 면의 둘
    const c = pick([1, 2] as const);
    for (const low of roll() < 0.4 ? [true, false] : [roll() < 0.5]) {
      const [o, box] = [3 - c, [0, 0, 0, L, 0, 0]];
      if (roll() < 0.4) box[roll() < 0.5 ? 0 : 3] = near(L * 0.3, L * 0.7);
      const wide = near(3, size[o]! / 3);
      const rim = roll() < 0.35;
      const from = rim ? (roll() < 0.5 ? 0 : size[o]! - wide) : near(3, size[o]! - wide - 3);
      const deep = near(3, size[c]! / 3);
      [box[o], box[o + 3]] = [from, from + wide];
      [box[c], box[c + 3]] = low ? [0, deep] : [size[c]! - deep, size[c]!];
      bites.push(box as Bite);
      solids.push({ kind: 'slot', box });
      tags.push(`길이를 따라 ${rim ? '턱' : '홈'}${box[3]! - box[0]! < L ? ' 멈춤' : ''}`);
    }
    return { size, ents: carved(size, bites), solids: linked(solids), tags };
  }
  /** 끝에 닿은 자리(장부·따냄)가 차지한 길이 */
  const busy = [0, 0];
  for (const end of [0, 1]) {
    const x = (from: number, to: number): [number, number] => (end ? [L - to, L - from] : [from, to]);
    const kind = pick(['none', 'tenon', 'notch', 'bridle'] as const);
    const long = near(8, 40);
    const [a, b] = x(0, long);
    if (kind === 'none') continue;
    busy[end] = long;
    if (kind === 'tenon') {
      // 네 어깨 가운데 마주 보는 한 쌍은 꼭 있다
      const [y0, y1, z0, z1] = [0, 0, 0, 0].map(() => (roll() < 0.35 ? 0 : near(3, Math.min(W, T) / 3)));
      const [p, q] = !(y0 && y1) && !(z0 && z1) ? [z0 || 5, z1 || 6] : [z0!, z1!];
      for (const c of [[a, 0, 0, b, y0!, T], [a, W - y1!, 0, b, W, T], [a, 0, 0, b, W, p], [a, 0, T - q, b, W, T]] as Bite[]) if (c[3] > c[0] && c[4] > c[1] && c[5] > c[2]) bites.push(c);
      solids.push({ kind: 'tenon', box: [a, y0!, p, b, W - y1!, T - q] });
      tags.push(`장부 어깨 ${[y0, y1, p, q].filter(Boolean).length}`);
    } else {
      // 한쪽 면이 따인 반턱이나, 끝을 가른 홈
      const c = roll() < 0.5 ? 1 : 2;
      const [lo, hi] = kind === 'notch' ? (roll() < 0.5 ? [0, near(4, size[c]! * 0.6)] : [size[c]! - near(4, size[c]! * 0.6), size[c]!]) : [near(5, size[c]! / 3), size[c]! - near(5, size[c]! / 3)];
      const box = [a, 0, 0, b, W, T];
      [box[c], box[c + 3]] = [lo!, hi!];
      bites.push(box as Bite);
      solids.push({ kind: 'slot', box });
      tags.push(kind === 'notch' ? '끝의 따냄' : '가름 홈');
    }
  }
  const room = (): [number, number] | null => {
    const long = near(5, 60);
    const from = near(busy[0]! + 4, Math.max(busy[0]! + 4, L - busy[1]! - long - 4));
    return from + long + 3 < L - busy[1]! && solids.every((s) => s.kind === 'tenon' || s.box[0]! > from + long + 3 || s.box[3]! < from - 3 || s.box[0] === 0 || s.box[3] === L) ? [from, from + long] : null;
  };
  for (let k = 0; k < 3; k++) {
    const at = room();
    if (!at) continue;
    const kind = pick(['lap', 'cross', 'mortise'] as const);
    if (kind === 'lap') {
      const c = roll() < 0.5 ? 1 : 2;
      const deep = near(4, size[c]! * 0.6);
      const box = [at[0], 0, 0, at[1], W, T];
      [box[c], box[c + 3]] = roll() < 0.5 ? [0, deep] : [size[c]! - deep, size[c]!];
      bites.push(box as Bite);
      solids.push({ kind: 'slot', box });
      tags.push('반턱');
      continue;
    }
    const hole = (c: 1 | 2, x0: number, x1: number, deep: number): number[] => {
      const o = 3 - c;
      const wide = near(4, size[o]! / 3);
      const from = near(size[o]! / 3 - 2, (2 * size[o]!) / 3 - wide + 2);
      const box = [x0, 0, 0, x1, 0, 0];
      [box[o], box[o + 3]] = [from, from + wide];
      [box[c], box[c + 3]] = roll() < 0.5 ? [0, deep] : [size[c]! - deep, size[c]!];
      return box;
    };
    const both = kind === 'cross' ? ([1, 2] as const) : [pick([1, 2] as const)];
    const made = both.map((c) => {
      const all = kind === 'mortise' && roll() < 0.3;
      const [x0, x1] = kind === 'cross' && at[1] - at[0] > 12 && roll() < 0.5 ? (roll() < 0.5 ? [at[0] + 4, at[1]] : [at[0], at[1] - 5]) : at;
      return { ...(all ? { axis: c } : {}), kind: 'slot' as const, box: hole(c, x0, x1, all ? size[c]! : near(4, size[c]! - 4)) };
    });
    // 만난 것은 살이 한 점이나 한 줄로 닿지 않게: 겹침이 뚜렷하거나 뚜렷이 떨어진 것만
    if (made.length > 1) {
      const over = [0, 1, 2].map((i) => Math.min(made[0]!.box[i + 3]!, made[1]!.box[i + 3]!) - Math.max(made[0]!.box[i]!, made[1]!.box[i]!));
      if (over.some((v) => Math.abs(v) < 1)) continue;
      const cross = over.every((v) => v > 0);
      // 바닥이 통째로 다른 구멍 속에 있으면 바닥이 없다: 맞은편 벽까지가 깊이다
      const grown = made.map(({ box }, i) => {
        const o = made[1 - i]!.box;
        const c = both[i]!;
        const low = box[c] === 0;
        const end = low ? box[c + 3]! : box[c]!;
        const inside = cross && [0, 3 - c].every((k) => box[k]! >= o[k]! && box[k + 3]! <= o[k + 3]!) && end > o[c]! && end < o[c + 3]!;
        return inside ? box.map((v, k) => (k === (low ? c + 3 : c) ? o[k]! : v)) : null;
      });
      grown.forEach((b, i) => { if (b) made[i]!.box = b; });
      tags.push(!cross ? '이웃한 장붓구멍' : grown.some(Boolean) ? '바닥이 다른 구멍 속인 장붓구멍' : '만나는 장붓구멍');
    } else tags.push(made[0]!.axis ? '뚫린 장붓구멍' : '장붓구멍');
    for (const s of made) { bites.push(s.box as Bite); solids.push(s); }
  }
  return { size, ents: carved(size, bites), solids: linked(solids), tags };
}

/** 그 각재를 임의의 각으로 두 번 놓은 모형: 거울 · 늘임 · 뒤집힌 면 · 나눈 면 · 겹 그룹 · 인치 · 반올림한 좌표. 거울에 비춘 것은 답도 비춘다 */
export function barModel(c: BarCase, roll: () => number): { model: Model; solids: Solid[]; slack: number; tags: string[] } {
  const pick = <X>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const [mirror, flip, split, nested] = [roll() < 0.3, roll() < 0.3, roll() < 0.3, roll() < 0.3];
  const digits = pick([undefined, undefined, 4]);
  const tall = roll() < 0.3 ? pick<V>([[2, 1, 1], [0.5, 0.5, 0.5], [1, 0.8, 1.25]]) : null;
  const unit = pick([2, 2, 0]);
  const e = shuffled(c.ents, roll, { flip, split });
  const ents: Ents = { ...e, pts: e.pts!.map((v) => v.map((x, k) => { const z = x / (tall?.[k] ?? 1); return digits === undefined ? z : +z.toFixed(digits); }) as V) };
  const put = (straight: boolean): number[] => {
    const [a, b, g] = straight ? [0, 0, 0] : [0, 0, 0].map(() => 2 * Math.PI * roll());
    const [p, q, k, s, x, y] = [Math.cos(a!), Math.sin(a!), Math.cos(b!), Math.sin(b!), Math.cos(g!), Math.sin(g!)];
    const m = [p * k, q * k, -s, p * s * y - q * x, q * s * y + p * x, k * y, p * s * x + q * y, q * s * x - p * y, k * x];
    // 자세는 행부터 적는다: 열 j가 부재의 축 j가 놓이는 쪽
    return [...m.map((_, i) => m[3 * (i % 3) + Math.floor(i / 3)]! * (tall?.[i % 3] ?? 1) * (mirror && !(i % 3) ? -1 : 1)), 60 * roll(), 60 * roll(), 60 * roll(), 1];
  };
  const at = [put(roll() < 0.4), put(false)];
  const model: Model = {
    defs: [{ name: '각재', kind: 'component', ents }, ...(nested ? [{ name: '겹', kind: 'group' as const, ents: { insts: [{ kind: 'component' as const, def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }] } }] : [])],
    root: { insts: at.map((m) => ({ kind: nested ? ('group' as const) : ('component' as const), def: nested ? 1 : 0, m })) },
    options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]],
  };
  const solids = mirror ? c.solids.map((s) => ({ ...s, box: s.box.map((_, k) => (k % 3 ? s.box[k]! : c.size[0] - s.box[k ? 0 : 3]!)) })) : c.solids;
  return { model, solids, slack: digits ? 0.03 : 0.015, tags: [...c.tags, mirror ? '거울' : '바로', tall ? '늘임' : '제 크기', flip ? '뒤집힌 면' : '앞면', split ? '나눈 면' : '한 면', nested ? '겹 그룹' : '한 겹', unit ? 'mm' : '인치', digits ? '반올림' : '그대로'] };
}

const SIDE = ['왼끝', '오른끝', '위', '아래', '앞', '뒤', '빗면'] as const;
/** 가공 하나를 짧은 글로: 면 · 갈래 · 크기 · @자리 */
export function workSaid(w: PlateBarWork): string {
  const n = (v = 0): number => +v.toFixed(2);
  const at = `@${n(w.at[0])},${n(w.at[1])}`;
  const face = `${SIDE[w.face]}${w.sunk ? `(${n(w.sunk)} 들어감)` : ''}`;
  const tail = `${w.through ? ' 관통' : ''}${w.joined ? ' 이어짐' : ''}`;
  if (w.kind === 'shape') return '윤곽에 더 있음';
  if (w.kind === 'miter') return `${face} ${n(w.angle)}° 짧은 쪽 ${SIDE[w.short ?? 6]}`;
  if (w.kind === 'hole') return `${face} 구멍 ${n(w.d)}×${n(w.depth)}${w.tip ? ' 뾰족' : ''}${w.sink ? ` 접시 ${n(w.sink.d)}` : ''} ${at}${tail}`;
  if (w.kind === 'sink') return `${face} 접시 ${n(w.d)}/${n(w.hole)} ${at}`;
  if (w.kind === 'tenon') return `${face} 장부 ${n(w.wide)}×${n(w.thick)}×${n(w.len)} ${at}`;
  const how = w.kind === 'odd' ? '모름' : w.round === true ? '타원' : w.round === 'end' ? '한쪽 둥긂' : w.round === 'floor' ? '바닥 둥긂' : '홈';
  return `${face} ${how} ${n(w.len)}×${n(w.wide)}×${n(w.depth)}${w.corner ? ` R${n(w.corner.r)}` : ''}${w.open ? ` 트임${w.open}` : ''}${w.full ? ' 온폭' : ''} ${at}${tail}`;
}
