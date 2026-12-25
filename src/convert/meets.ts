/**
 * 579차: 각재 속에서 서로 만나는 장붓구멍(다리의 이웃한 두 면에서 파 들어간 것). 순수
 *
 * - 한쪽 면에서만 보면 이웃한 면의 구멍은 옆면 속으로 이어진 모르는 구멍이고, 앞면의 구멍도 바닥이 그 구멍의 폭만큼 다른 깊이로 나뉘어 보인다.
 *   각재는 이웃한 두 옆면에서 저마다 읽으므로(plates.ts), 두 읽기의 네모난 홈을 견줘 저마다 제 면에서 판 네모 자리 하나씩으로 되돌린다
 * - 나뉜 바닥은 모두 이으면 네모이고, 더 깊은 데가 모두 이웃한 면의 네모 자리 안일 때만 하나로 잇는다. 깊이는 가장 얕은 바닥까지다
 * - 둥근 구멍(다보)도 같다. 다른 구멍을 지나 이어지는 옆면 구멍은 벽이 끊긴 데까지만 읽히므로, 그 면에서 읽은 깊이로 바꾼다
 * - 읽지 못한 면의 꼭짓점이 모두 이렇게 찾은 자리 안에 들 때만 쓴다. 하나라도 벗어나면 아무것도 바꾸지 않고, 부르는 쪽이 전처럼 「있다」고만 적는다
 * - 면을 자르지 않고 겹쳐 둔 구멍은 풀 것이 없다. 부르는 쪽(plates.ts의 apart)이 겉면의 구멍과 옆 구멍을 갈라 저마다 읽고, added가 한 판으로 모은다
 * - 모퉁이가 둥근 자리는 네 모퉁이가 같은 것만, 만나서 바닥이 나뉘지 않았을 때 본다
 */
import { type Bore, cornered, partAt } from './bores';
import { depthName, type P2 } from './dxf';
import { roundRing } from './mates';
import { areaOf, dot, fileUnit, gap, type Part, reachOf, type Ring } from './outline';
import type { Mark } from './alike';
import { boreMarks, edgesOf, marksOf, middle, type Plate, slotMarks, walk, weigh } from './plates';
import type { V3 } from './remesh';
import type { Slot } from './slots';

/** 가장 작은 반지름. 하나라도 각졌거나 적힌 것이 없으면 0 */
const least = (l?: readonly number[]): number => (l?.length ? l.reduce((m, v) => Math.min(m, v)) : 0);

type Box = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
/** 앞뒤 면의 네모난 자리(r: 둥근 구멍이면 반지름, box는 감싸는 것. corner: 네 모퉁이의 반지름): rings의 몇째들인지와, 다른 깊이로 나뉘어 있으면 더 깊은 데들 */
interface Pit {
  box: Box;
  r?: number;
  corner?: number;
  up: 1 | -1 | 0;
  own: number[];
  more: Box[];
}
const inside = (a: Box, b: Box, tol: number): boolean => [0, 1, 2].every((k) => a[k]! >= b[k]! - tol && a[k + 3]! <= b[k + 3]! + tol);
type Hole = Pick<Pit, 'box' | 'r' | 'corner'>;
type Axis = 0 | 1 | 2;
/** axis 쪽으로 뚫린 구멍이 축 way로 뚫린 구멍 other에 닿는, 나머지 한 축의 구간. 축: 0 길이, 1 위아래, 2 앞뒤 */
const reach = ({ box, r }: Hole, axis: Axis, other: Hole, way: Axis): P2 => {
  const k = 3 - axis - way;
  const [lo, hi] = [other.box[way]! - box[way + 3]!, box[way]! - other.box[way + 3]!];
  if (r === undefined) return Math.max(lo, hi) < 0 ? [box[k]!, box[k + 3]!] : [0, 0];
  // 둥근 구멍은 가운데에서 벗어난 만큼 좁다
  const off = Math.max(0, lo + r, hi + r);
  const [mid, half] = [(box[k]! + box[k + 3]!) / 2, Math.sqrt(Math.max(0, r * r - off * off))];
  return [mid - half, mid + half];
};
/** 서로 다른 축으로 뚫린 둘이 속에서 만나나 */
const meets = (a: Hole, i: Axis, b: Hole, j: Axis, tol: number): boolean => {
  const [x, y] = [reach(a, i, b, j), reach(b, j, a, i)];
  return i !== j && Math.min(x[1], y[1]) - Math.max(x[0], y[0]) > tol;
};
/** 점이 그 안에 드나 */
const holds = ({ box, r }: Hole, axis: 1 | 2, p: Box, tol: number): boolean => inside(p, box, tol) && (r === undefined || Math.hypot(p[0] - (box[0] + box[3]) / 2, p[3 - axis]! - (box[3 - axis]! + box[6 - axis]!) / 2) <= r + tol);

/** 앞뒤 면에 난 네모난 자리와 뚫린 네모 구멍들 */
function pitsOf(p: Plate, mm: number, tol: number): Pit[] {
  const T = p.size[2];
  const holes = p.rings.length - p.cuts.length;
  const all = p.rings.flatMap((r, i) => {
    const cut = p.cuts[i - holes];
    if (r.layer === 'OUTLINE' || cut?.own || cut?.cone !== undefined) return [];
    const [x0, y0, x1, y1] = reachOf([r]);
    return [{ i, up: cut ? cut.up : (0 as const), z: cut ? cut.z : 0, x0, y0, x1, y1, area: Math.abs(areaOf(walk(r))) }];
  }).sort((a, b) => a.x0 - b.x0);
  // 변을 맞댄 같은 쪽의 홈끼리 한 무리로. 왼쪽부터 보며 아직 끝나지 않은 것하고만 견준다
  const root = all.map((_, k) => k);
  const find = (k: number): number => (root[k] === k ? k : (root[k] = find(root[k]!)));
  let live: number[] = [];
  all.forEach((a, k) => {
    live = live.filter((j) => all[j]!.x1 >= a.x0 - tol);
    for (const j of live) {
      const b = all[j]!;
      const [w, h] = [Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)];
      if (a.up && a.up === b.up && Math.min(w, h) >= -tol && Math.max(w, h) > tol) root[find(k)] = find(j);
    }
    live.push(k);
  });
  const packs = new Map<number, typeof all>();
  all.forEach((a, k) => {
    const l = packs.get(find(k));
    if (l) l.push(a);
    else packs.set(find(k), [a]);
  });
  return [...packs.values()].flatMap((l): Pit[] => {
    const [x0, y0, x1, y1] = l.reduce((m, a) => [Math.min(m[0]!, a.x0), Math.min(m[1]!, a.y0), Math.max(m[2]!, a.x1), Math.max(m[3]!, a.y1)], [Infinity, Infinity, -Infinity, -Infinity]) as [number, number, number, number];
    const full = (x1 - x0) * (y1 - y0);
    const { up } = l[0]!;
    const hole = l.length === 1 ? roundRing(p.rings[l[0]!.i]!, mm, p.tol) : null;
    if (hole && !hole.half) {
      const { c, r } = hole;
      return [{ box: [c[0] - r, c[1] - r, up > 0 ? l[0]!.z : 0, c[0] + r, c[1] + r, up < 0 ? l[0]!.z : T], r, up, own: [l[0]!.i], more: [] }];
    }
    const mark = hole ? (hole.way!.some((v) => Math.abs(v) < 1e-3) ? hole.r : 0) : l.length === 1 ? least(cornered(p.rings[l[0]!.i]!.parts, tol)?.r) : 0;
    if (mark) return [{ box: [x0, y0, up > 0 ? l[0]!.z : 0, x1, y1, up < 0 ? l[0]!.z : T], corner: mark, up, own: [l[0]!.i], more: [] }];
    // 변이 모두 두 축에 나란한 것만: 모퉁이가 둥근 자리는 넓이만으로는 각진 네모와 가릴 수 없다
    if (l.some((a) => p.rings[a.i]!.parts.some(({ a: s, b: e, round }) => !!round || Math.min(Math.abs(s[0] - e[0]), Math.abs(s[1] - e[1])) > tol))) return [];
    if (Math.abs(l.reduce((s, a) => s + a.area, 0) - full) > 2 * tol * (x1 - x0 + y1 - y0)) return [];
    // 바닥의 높이: 앞에서 판 것은 높은 것이 얕다
    const z = l.reduce((m, a) => (up > 0 ? Math.max(m, a.z) : Math.min(m, a.z)), l[0]!.z);
    const span = (from: number): P2 => (up > 0 ? [from, T] : [0, up ? from : T]);
    return [{ box: [x0, y0, span(z)[0], x1, y1, span(z)[1]], up, own: l.map((a) => a.i), more: l.flatMap((a): Box[] => (Math.abs(a.z - z) > tol ? [[a.x0, a.y0, Math.min(a.z, z), a.x1, a.y1, Math.max(a.z, z)]] : [])) }];
  });
}

/** 구멍과 홈의 가운데가 판의 가운데 c에서 떨어진 거리(평균과 가장 먼 것) */
function farOf({ rings, bores, slots, cones, trenches }: Pick<Plate, 'rings' | 'bores' | 'slots' | 'cones' | 'trenches'>, c: P2): [number, number] {
  const away = [...rings.filter((r) => r.layer !== 'OUTLINE').map(middle), ...bores.map((x) => x.a), ...slots.map((x): P2 => [(x.a[0] + x.b1[0]) / 2, (x.a[1] + x.b1[1]) / 2]), ...cones.map((x) => x.c), ...trenches.map((x): P2 => [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2])].map((x) => gap(x, c));
  return away.length ? [away.reduce((s, d) => s + d, 0) / away.length, away.reduce((m, d) => Math.max(m, d), 0)] : [0, 0];
}
/** 견줄 자리는 판의 가운데에서 잰다 */
const centerOf = (p: Plate): P2 => weigh(p.rings.slice(0, p.rings.length - p.cuts.length)).c;
const placer = ({ u, v, n, o, at }: Plate['pose']) => (s: V3): V3 => {
  const d: V3 = [s[0] - o[0], s[1] - o[1], s[2] - o[2]];
  return [dot(u, d) + at[0], dot(v, d) + at[1], dot(n, d) + at[2]];
};
const slotBox = ({ a, b, a1, b1, lo, hi }: Slot): Box => {
  const [x, y] = [0, 1].map((k) => [a[k]!, b[k]!, a1[k]!, b1[k]!]) as [number[], number[]];
  const [least, most] = [(l: number[]) => l.reduce((m, v) => Math.min(m, v)), (l: number[]) => l.reduce((m, v) => Math.max(m, v))];
  return [least(x), least(y), lo, most(x), most(y), hi];
};
const boreBox = ({ a, b, r, z }: Bore): Box => {
  const [dx, dy] = [0, 1].map((k) => (Math.abs(a[k]! - b[k]!) > Math.abs(a[1 - k]! - b[1 - k]!) ? 0 : r)) as [number, number];
  return [Math.min(a[0], b[0]) - dx, Math.min(a[1], b[1]) - dy, z - r, Math.max(a[0], b[0]) + dx, Math.max(a[1], b[1]) + dy, z + r];
};
/** 옆면에서 들어간 쪽 */
const wayOf = ([a, b]: readonly [P2, P2]): 0 | 1 => (Math.abs(a[0] - b[0]) > Math.abs(a[1] - b[1]) ? 0 : 1);

/** 읽지 못한 면들(가운데와 둘레의 점)이 더 있다고 적은 것 */
export function unread(p: Plate, faces: readonly { c: V3; rim: readonly V3[] }[]): Plate {
  const [local, c] = [placer(p.pose), centerOf(p)];
  const marks = faces.map((f): Mark => {
    const [x, y, z] = local(f.c);
    return { p: [x - c[0], y - c[1]], z, kind: 'side', size: 0, up: 0, weak: false };
  });
  return { ...p, side: true, marks: [...p.marks, ...marks], dark: [...p.dark, ...faces.flatMap((f) => f.rim)] };
}
/**
 * 같은 쪽에서 옆 구멍만 남기고 읽은 q의 구멍과 홈을 p에 더한 것. 입구가 p의 윤곽에 있지 않으면 null
 */
export function added(p: Plate, q: Plate, mm: number): Plate | null {
  const level = Math.max(0.1 / mm, 4 * p.tol);
  const [local, { u, v, n, o, at }] = [placer(p.pose), q.pose];
  const over = ([x, y]: P2, z: number): V3 => local([0, 1, 2].map((i) => o[i]! + u[i]! * (x - at[0]) + v[i]! * (y - at[1]) + n[i]! * (z - at[2])) as V3);
  const flat = (s: P2): P2 => { const [x, y] = over(s, 0); return [x, y]; };
  const high = (z: number): number => over([0, 0], z)[2];
  const on = partAt(edgesOf(p), level);
  const bores = q.bores.map((x): Bore => ({ ...x, a: flat(x.a), b: flat(x.b), z: high(x.z), part: on(flat(x.a)) }));
  const slots = q.slots.map((x): Slot => ({ ...x, a: flat(x.a), b: flat(x.b), a1: flat(x.a1), b1: flat(x.b1), lo: high(x.lo), hi: high(x.hi), part: on(flat([(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2])) }));
  if ([...bores, ...slots].some((x) => x.part < 0)) return null;
  const [c, c0] = [centerOf(p), centerOf(q)];
  const near = (l: readonly Mark[]): Mark[] => l.map((m) => ({ ...m, p: [m.p[0] - c[0], m.p[1] - c[1]] }));
  const dim = q.marks.flatMap((m): Mark[] => (m.kind === 'side' ? near([{ ...m, p: flat([m.p[0] + c0[0], m.p[1] + c0[1]]), z: high(m.z) }]) : []));
  const all = { ...p, bores: [...p.bores, ...bores], slots: [...p.slots, ...slots] };
  return {
    ...all,
    marks: [...p.marks, ...near([...bores.flatMap(boreMarks), ...slots.flatMap(slotMarks)]), ...dim],
    side: p.side || q.side, hidden: p.hidden || q.hidden, dark: [...p.dark, ...q.dark], far: farOf(all, c),
  };
}

/** p의 모르는 구멍을 이웃한 옆면에서 읽은 q로 푼 것. 풀리지 않으면 null */
export function met(p: Plate, q: Plate, mm: number): Plate | null {
  if (!p.side || p.cavity || !p.dark.length) return null;
  const level = Math.max(0.1 / mm, 4 * p.tol);
  const local = placer(p.pose);
  const mine = pitsOf(p, mm, level);
  const theirs = pitsOf(q, mm, level).map((x): Pit => {
    const { u: a, v: b, n: c, o: from, at: zero } = q.pose;
    const over = (box: Box): Box => {
      const l = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => {
        const [x, y, z] = [box[k & 1 ? 3 : 0]! - zero[0], box[k & 2 ? 4 : 1]! - zero[1], box[k & 4 ? 5 : 2]! - zero[2]];
        return local([0, 1, 2].map((i) => from[i]! + a[i]! * x + b[i]! * y + c[i]! * z) as V3);
      });
      return [0, 1, 2, 3, 4, 5].map((k) => l.reduce((m, r) => (k < 3 ? Math.min(m, r[k]!) : Math.max(m, r[k - 3]!)), k < 3 ? Infinity : -Infinity)) as Box;
    };
    return { ...x, box: over(x.box), more: x.more.map(over) };
  });
  const [X0, Y0, X1, Y1] = reachOf(p.rings.filter((r) => r.layer === 'OUTLINE'));
  const T = p.size[2];
  const parts = edgesOf(p);
  const on = partAt(parts, level);
  /** 이미 읽은 옆면의 홈과 구멍 */
  const known: (Hole & { slot?: Slot; bore?: Bore })[] = [
    ...p.slots.map((slot) => {
      const l = [slot.a, slot.b, slot.a1, slot.b1];
      const [x0, y0, x1, y1] = l.reduce((m, c) => [Math.min(m[0]!, c[0]), Math.min(m[1]!, c[1]), Math.max(m[2]!, c[0]), Math.max(m[3]!, c[1])], [Infinity, Infinity, -Infinity, -Infinity]) as [number, number, number, number];
      const corner = slot.round === true ? (slot.hi - slot.lo) / 2 : least(slot.corners);
      return { box: [x0, y0, slot.lo, x1, y1, slot.hi] as Box, corner, slot };
    }),
    ...p.bores.flatMap((bore) => (Math.abs(bore.a[0] - bore.b[0]) > level ? [] : [{ box: [bore.a[0] - bore.r, Math.min(bore.a[1], bore.b[1]), bore.z - bore.r, bore.a[0] + bore.r, Math.max(bore.a[1], bore.b[1]), bore.z + bore.r] as Box, r: bore.r, bore }])),
  ];
  /** 입구가 같은 것(깊이만 다를 수 있다) */
  const twin = (a: Hole, b: Hole): boolean => (a.r === undefined) === (b.r === undefined) && Math.abs((a.corner ?? 0) - (b.corner ?? 0)) <= level && [0, 2, 3, 5].every((k) => Math.abs(a.box[k]! - b.box[k]!) <= level) && (inside(a.box, b.box, level) || inside(b.box, a.box, level));
  /** 그 입구가 놓인 윤곽의 토막들(없으면 이쪽에서 윤곽으로 보이는 것 — 장부의 어깨 등) */
  const mouths = ({ box }: Hole): number[] => {
    const mid = (box[0] + box[3]) / 2;
    return [...(box[1] <= Y0 + level ? [on([mid, Y0])] : []), ...(box[4] >= Y1 - level ? [on([mid, Y1])] : [])];
  };
  // 앞면이나 뒷면으로도 트인 것은 이쪽에서 이미 보인다
  const fresh = theirs.filter((x) => x.box[2] > level && x.box[5] < T - level && !known.some((k) => twin(k, x) && inside(x.box, k.box, level)) && !mouths(x).includes(-1));
  if (!fresh.length) return null;
  const old = new Set<unknown>(known.flatMap((k) => (fresh.some((x) => twin(k, x)) ? [k.slot ?? k.bore] : [])));
  const kept = known.filter((k) => !old.has(k.slot ?? k.bore));
  const square = (l: readonly Hole[]): Box[] => l.flatMap((x) => (x.r === undefined ? [x.box] : []));
  const [our, his] = [square(mine), square([...kept, ...theirs])];
  if (mine.some((x) => x.more.some((m) => !his.some((b) => inside(m, b, level)))) || fresh.some((x) => x.more.some((m) => !our.some((b) => inside(m, b, level))))) return null;
  const across = [...kept, ...fresh];
  for (const s of p.dark) {
    const [x, y, z] = local(s);
    const at: Box = [x, y, z, x, y, z];
    if (!mine.some((b) => holds(b, 2, at, level)) && !across.some((b) => holds(b, 1, at, level))) return null;
  }
  const slots: Slot[] = [];
  const bores: Bore[] = [];
  for (const { box: [x0, y0, z0, x1, y1, z1], box, r, corner } of fresh) {
    // 위쪽 변은 왼쪽으로, 아래쪽 변은 오른쪽으로 돈다
    const [low, high] = [y0 <= Y0 + level, y1 >= Y1 - level];
    if (!low && !high) return null;
    const mid = (x0 + x1) / 2;
    const part = mouths({ box }).reduce((m, k) => Math.min(m, k));
    const over = parts[part]!.b[0] < parts[part]!.a[0];
    const [from, to, y, deep] = over ? [x1, x0, Y1, y0] : [x0, x1, Y0, y1];
    const free = (x: number): boolean => x <= X0 + level || x >= X1 - level;
    const more = { part, through: low && high };
    if (r !== undefined) {
      const bore: Bore = { a: [mid, y], b: [mid, deep], r, z: (z0 + z1) / 2, again: false, ...more };
      bores.push(bore);
      // 뚫린 구멍은 맞은편에서 본 것도 함께 둔다(bores.ts와 같다)
      if (low && high) bores.push({ ...bore, a: bore.b, b: bore.a, part: mouths({ box }).reduce((m, k) => Math.max(m, k)), again: true });
    }
    else {
      // 길이 쪽으로 누운 끝이 둥근 홈은 bores.ts와 같은 꼴로 적는다
      const lying = !!corner && Math.abs(2 * corner - (z1 - z0)) <= level && x1 - x0 > z1 - z0 + level;
      slots.push({ a: [from, y], b: [to, y], a1: [from, deep], b1: [to, deep], lo: z0, hi: z1, open: [free(from), free(to)], ...(lying ? { round: true as const } : corner ? { corners: [corner, corner, corner, corner] } : {}), ...more });
    }
  }

  // 나뉜 바닥을 하나로 잇고, 견줄 자리도 바꾼다
  const holes = p.rings.length - p.cuts.length;
  const { c } = weigh(p.rings.slice(0, holes));
  const { unit, scale } = fileUnit(mm);
  const gone = new Set(mine.flatMap((x) => (x.own.length > 1 ? x.own : [])));
  const key = (m: Mark): string => `${m.p.join()},${m.z},${m.kind},${m.up}`;
  const near = (l: readonly Mark[]): Mark[] => l.map((m) => ({ ...m, p: [m.p[0] - c[0], m.p[1] - c[1]] }));
  const seen = (r: Ring, z: number, up: 1 | -1): Mark[] => near(marksOf([r], z, up, 0.05 / mm, 0.2 / mm));
  const drop = new Set([...gone].flatMap((i) => seen(p.rings[i]!, p.cuts[i - holes]!.z, p.cuts[i - holes]!.up).map(key)));
  for (const x of p.bores) if (old.has(x)) for (const m of near(boreMarks(x))) drop.add(key(m));
  for (const x of p.slots) if (old.has(x)) for (const m of near(slotMarks(x))) drop.add(key(m));
  const marks = p.marks.filter((m) => m.kind !== 'side' && !drop.has(key(m)));
  const rings = p.rings.filter((_, i) => !gone.has(i));
  const cuts = p.cuts.filter((_, i) => !gone.has(i + holes));
  for (const { box: [x0, y0, z0, x1, y1, z1], up, own } of mine) {
    if (own.length < 2 || !up) continue;
    const l: P2[] = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    const z = up > 0 ? z0 : z1;
    const ring: Ring = { parts: l.map((a, k): Part => ({ a, b: l[(k + 1) % 4]! })), layer: `${up > 0 ? 'POCKET' : 'BACK'}_${depthName((z1 - z0) * scale, unit)}` };
    rings.push(ring);
    cuts.push({ z, up });
    for (const m of seen(ring, z, up)) marks.push(m);
  }
  for (const x of slots) for (const m of near(slotMarks(x))) marks.push(m);
  for (const x of bores) for (const m of near(boreMarks(x))) marks.push(m);
  const all = { slots: [...p.slots.filter((x) => !old.has(x)), ...slots], bores: [...p.bores.filter((x) => !old.has(x)), ...bores] };
  return { ...p, rings, cuts, marks, ...all, side: false, hidden: false, dark: [], far: farOf({ ...p, rings, ...all }, c) };
}

/** 각재의 구멍과 홈 가운데 다른 면의 것과 속에서 만난 것에 이어졌다고 적은 것. 길이를 따라 훑으며 아직 끝나지 않은 것하고만 견준다 */
export function linked(p: Plate, mm: number): Plate {
  const level = Math.max(0.1 / mm, 4 * p.tol);
  const pits = pitsOf(p, mm, level);
  const all: { hole: Hole; way: Axis; of: unknown }[] = [
    ...pits.map((x) => ({ hole: x, way: 2 as const, of: x })),
    ...p.bores.map((x) => ({ hole: { box: boreBox(x), r: x.r }, way: wayOf([x.a, x.b]), of: x })),
    ...p.slots.map((x) => ({ hole: { box: slotBox(x) }, way: wayOf([x.a, x.a1]), of: x })),
  ].sort((a, b) => a.hole.box[0] - b.hole.box[0]);
  const tied = new Set<unknown>();
  let live: typeof all = [];
  for (const x of all) {
    live = live.filter((y) => y.hole.box[3] > x.hole.box[0]);
    for (const y of live) if (meets(x.hole, x.way, y.hole, y.way, level)) tied.add(x.of).add(y.of);
    live.push(x);
  }
  if (!tied.size) return p;
  const holes = p.rings.length - p.cuts.length;
  const own = new Set(pits.flatMap((x) => (tied.has(x) ? x.own : [])));
  const tie = <X extends { joined?: true }>(x: X): X => (tied.has(x) ? { ...x, joined: true } : x);
  // 부피는 면을 서로 잘랐나에 따라 겹친 데를 한 번이나 두 번 뺀 것이라, 같은 부품을 찾을 때 견주지 않는다
  return { ...p, deep: p.size[2], bores: p.bores.map(tie), slots: p.slots.map(tie), cuts: p.cuts.map((x, i) => (own.has(i + holes) ? { ...x, joined: true as const } : x)), crossed: new Set(p.rings.filter((_, i) => i < holes && own.has(i))) };
}
