/**
 * 576차: 두 판이 서로 파여 물린 맞춤 — 손가락 장부, 반턱(십자·T자·ㄱ자), 턱에 놓은 판, 따낸 자리에 끼운 판의 꼴과 여유를 셈한다(순수 셈, DOM 없음). mates.ts가 붙은 판을 찾은 뒤, 네모난 장부(tenons.ts)가 없는 짝에만 부른다.
 *
 * - 파인 면: 넓은 면에서 판 홈의 바닥과 벽, 윤곽의 볼록한 테두리보다 안으로 들어간 옆면(손가락 사이의 바닥과 손가락의 옆, 따낸 자리). 그 밖은 판의 본디 면이다.
 * - 물린 방향: 두 판의 파인 면끼리 마주 보는 방향. 그 자리의 한가운데를 지나는 줄에서 두 판의 살이 번갈아 나온다. 번갈아 만나는 데가 둘 이상이면 손가락 장부, 하나면 반턱이다.
 *   손가락 가운데 상대의 어깨가 보이지 않는 구간은 상대보다 넓은 판의 나머지라 세지 않고, 한 판의 손가락 둘이 잇달아 나오면 그 사이는 빈 자리다.
 *   반턱의 꼴은 파인 자리의 벽이 상대 판의 양쪽에 있는지 한쪽에만 있는지로 정한다: 둘 다 양쪽 = 십자, 한 판만 양쪽 = T자, 둘 다 한쪽 = ㄱ자.
 * - 턱: 넓은 면에서 판 자리의 바닥과 벽 하나에 상대 판의 본디 면이 놓인 것. 따낸 자리: 윤곽의 두 벽 사이에 파이지 않은 판이 든 것.
 * - 여유·겹침·어깨의 뜻과 문턱값(SNUG_MM, RISE_MM)은 tenons.ts와 같다. 벽이 양쪽에 있는 쪽만 여유를 말하고, 어깨가 없으면 바닥까지의 거리가 깊이의 여유다.
 * - 한 줄에서만 재지 않고 물린 자리의 네 귀 쪽에서도 재어, 살은 가장 넓은 데와 빈 자리는 가장 좁은 데로 적는다(안쪽 모서리를 둥글게 더 판 것은 여유를 늘리지 않는다).
 * - 넓은 면에서 판 홈이 물린 자리를 지나도(서랍의 밑판 홈) 살이 끝난 것이 아니다: 재는 줄은 홈을 건너가고, 이 하나를 세 높이에서 재어 홈이 없는 데의 값을 쓴다.
 * - 비스듬히 엇갈린 반턱은 상대의 벽을 따라 가며 재고, 폭과 여유는 벽에 직각으로 적는다. 나란한 두 판이 여러 군데에서 물렸으면 모두 같은 꼴일 때만 함께 적는다.
 * - 나란하거나 직각인 두 판만 본다. 한 평면에서 이은 것, 비스듬히 켠 면으로 물린 것(주먹장)처럼 뜻이 하나로 정해지지 않으면 null이고, 붙는 자리는 전처럼 적는다.
 * - 셈의 양: 줄 하나가 그 방향의 면을 차례로 한 번 훑고(면의 차례는 판과 방향마다 한 번만 만든다 — mates.ts의 layers), 손가락 하나마다 짧은 줄이 몇 개 더해진다.
 */
import type { PlateTooth } from '../app/protocol';
import { cross, dot } from './outline';
import type { V3 } from './remesh';
import { RISE_MM, SNUG_MM } from './tenons';

/** 놓인 판에서 여기서 쓰는 것(mates.ts의 Body). n: 판의 두께 방향 */
export interface Slab {
  readonly n: V3;
  readonly level: number;
  /** way와 나란한 면들을 way 쪽 높이의 차례로. out: way 쪽을 보면 1 */
  layers(way: V3): readonly Layer[];
}
export interface Layer {
  h: number;
  out: 1 | -1;
  on(q: V3): boolean;
}
/** 마주 보는 두 면의 자리(가까운 것과 겹친 것). n: 첫째 판의 면이 보는 쪽, dug: 파인 면인가, sunk: 넓은 면에서 판 자리의 면인가, away: 떨어진 거리(−는 겹침), mid: 첫째 면 위의 점 */
export interface Contact {
  n: V3;
  dug: readonly [boolean, boolean];
  sunk: readonly [boolean, boolean];
  away: number;
  area: number;
  mid: V3;
}
export interface Lap {
  kind: 'finger' | 'cross' | 'tee' | 'corner' | 'rabbet' | 'notch';
  /** 0: 첫째 판, 1: 둘째 판 */
  teeth: (Omit<PlateTooth, 'of'> & { of: 0 | 1 })[];
  /** 상대의 손가락이 없는 빈 자리의 수(판마다) */
  bare?: [number, number];
  /** 끼운 쪽·놓인 판 */
  first?: 0 | 1;
  /** 물린 자리를 감싸는 네모의 네 모퉁이 */
  box?: V3[];
}
const add = (o: V3, ...by: [number, V3][]): V3 => [0, 1, 2].map((k) => by.reduce((s, [t, v]) => s + t * v[k]!, o[k]!)) as V3;
/** 여러 데서 잰 것 가운데 살이 가장 넓은 데와 벽이 가장 가까운 데 */
const tightest = (l: readonly (Sides | null)[]): Sides => {
  const some = l.filter((s) => s !== null);
  const of = (k: 'own' | 'wall', e: 0 | 1): number => some.reduce((m, s) => (k === 'own' ? Math.max : Math.min)(m, s[k][e]), k === 'own' ? 0 : Infinity);
  return { own: [of('own', 0), of('own', 1)], wall: [of('wall', 0), of('wall', 1)] };
};
const flip = (v: V3): V3 => [-v[0], -v[1], -v[2]];
/** 587차: 넓은 자리부터. 셈의 끝자리만 다른 넓이(손가락의 양쪽)는 비긴 것이다 — 그것으로 차례를 정하면 옮겨 놓은 같은 짝을 다르게 적는다 */
export const wider = (x: { area: number }, y: { area: number }): number => (Math.abs(x.area - y.area) > 1e-6 * x.area ? y.area - x.area : 0);
const way = (l: readonly V3[], k: 1 | 3): V3 => [0, 1, 2].map((i) => l[k]![i]! - l[0]![i]!) as V3;
/** 네모(기울어도 된다)의 두 변을 따라 잰 자리: 안이면 둘 다 0~1. 네모의 평면에서 떨어진 것은 보지 않는다 */
function spot(l: readonly V3[], q: V3): [number, number] {
  const [x, y, o] = [way(l, 1), way(l, 3), [0, 1, 2].map((i) => q[i]! - l[0]![i]!) as V3];
  const [a, b, c] = [dot(x, x), dot(x, y), dot(y, y)];
  const [p, r, s] = [dot(x, o), dot(y, o), a * c - b * b];
  return [(p * c - r * b) / s, (r * a - p * b) / s];
}
const within = (l: readonly V3[], q: V3, more: number): boolean => spot(l, q).every((v, k) => Math.abs(v - 0.5) <= 0.5 + more / Math.hypot(...way(l, k ? 3 : 1)));
/** 첫 네모와 나란히, 네모들을 모두 감싸는 네모 */
function around(l: readonly (readonly V3[])[]): V3[] {
  const [first, lo, hi] = [l[0]!, [0, 0], [1, 1]];
  for (const box of l)
    for (const q of box) for (const [k, v] of spot(first, q).entries()) [lo[k], hi[k]] = [Math.min(lo[k]!, v), Math.max(hi[k]!, v)];
  return ([[lo[0]!, lo[1]!], [hi[0]!, lo[1]!], [hi[0]!, hi[1]!], [lo[0]!, hi[1]!]] as const).map(([u, v]) => add(first[0]!, [u, way(first, 1)], [v, way(first, 3)]));
}
/** 줄 위의 살 하나 */
interface Run {
  of: 0 | 1;
  lo: number;
  hi: number;
}

/** q에서 way로 가며 처음 만나는 면까지의 거리. out: 1이면 살에서 나가는 면, -1이면 살로 들어가는 면. 없으면 Infinity. by: 비스듬히 가는 길(way로 1만큼 가는 동안 움직이는 것) */
function cast(x: Slab, q: V3, way: V3, out: 1 | -1, by = way): number {
  const l = x.layers(way);
  const from = dot(way, q);
  let [lo, hi] = [0, l.length];
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (l[m]!.h < from) lo = m + 1;
    else hi = m;
  }
  for (; lo < l.length; lo++) if (l[lo]!.out === out && l[lo]!.on(by === way ? q : add(q, [l[lo]!.h - from, by]))) return l[lo]!.h - from;
  return Infinity;
}
/** q가 살 속인가: way로 가며 처음 만나는 것이 나가는 면이다 */
const inside = (x: Slab, q: V3, way: V3, by = way): boolean => cast(x, q, way, 1, by) < cast(x, q, way, -1, by);
/** 줄(점 c를 지나 m 쪽) 위에서 살이 있는 구간들. 들고 나는 차례가 맞지 않으면 null */
function runs(x: Slab, of: 0 | 1, c: V3, m: V3): Run[] | null {
  const out: Run[] = [];
  let lo: number | null = null;
  for (const l of x.layers(m)) {
    if (!l.on(c)) continue;
    if ((lo === null) === l.out > 0) return null;
    if (lo === null) lo = l.h;
    else {
      out.push({ of, lo, hi: l.h });
      lo = null;
    }
  }
  return lo === null ? out : null;
}
/** 살 밖의 q가 넓은 면에서 판 자리의 속인가(두께 방향으로 제 살이 있다). 두께를 다 뚫은 자리에는 없다. m: 재는 줄. q가 꼭 홈의 바닥이나 끝일 수도 있어 조금 옮긴 데서도 본다 */
const scooped = (x: Slab, q: V3, m: V3): boolean => {
  const side = cross(x.n, m);
  return [0, 3, -3].some((t) => [x.n, flip(x.n)].some((w) => cast(x, add(q, [t * x.level, side], [-2 * x.level, w]), w, -1) < Infinity));
};
/** 넓은 면에서 판 홈이 가른 살은 한 구간이다. 그 사이에 상대의 살이 있으면 파인 자리다 */
const spliced = (x: Slab, own: readonly Run[], other: readonly Run[], c: V3, m: V3): Run[] =>
  own.reduce((l: Run[], r) => {
    const last = l.at(-1);
    const on = last ? (last.hi + r.lo) / 2 : 0;
    if (last && Math.abs(dot(x.n, m)) < 0.01 && !other.some((o) => o.lo < r.lo && o.hi > last.hi) && scooped(x, add(c, [on - dot(m, c), m]), m)) last.hi = r.hi;
    else l.push({ ...r });
    return l;
  }, []);
/** 살 속의 q에서 way로 가며 살이 끝나는 데까지. 넓은 면에서 판 홈은 건너간다 */
function ending(x: Slab, q: V3, way: V3): number {
  let d = cast(x, q, way, 1);
  while (d < Infinity && Math.abs(dot(x.n, way)) < 0.01) {
    const past = d + x.level;
    const again = past + cast(x, add(q, [past, way]), way, -1);
    if (!(again < Infinity) || !scooped(x, add(q, [(d + again) / 2, way]), way)) break;
    d = again + x.level + cast(x, add(q, [again + x.level, way]), way, 1);
  }
  return d;
}
/** 이 q가 든 판 x의 두 겉면과, 상대 y의 파인 자리의 두 벽: k 쪽과 그 반대쪽. 벽이 없으면 Infinity */
interface Sides {
  own: [number, number];
  wall: [number, number];
}
const sidesAt = (x: Slab, y: Slab, q: V3, k: V3, by = k): Sides => {
  const [back, off] = [flip(k), by === k ? undefined : flip(by)];
  return { own: [cast(x, q, k, 1, by), cast(x, q, back, 1, off)], wall: [cast(y, q, k, -1, by), cast(y, q, back, -1, off)] };
};

/**
 * a·b: 두 판, near: 마주 보는 자리들(RISE_MM까지 떨어진 것), fuzz: 같은 크기로 볼 차이(장면 단위), mm: 장면 단위 하나의 mm
 */
export function lapOf(a: Slab, b: Slab, near: readonly Contact[], fuzz: number, mm: number): Lap | null {
  const two = [a, b] as const;
  const [snug, rise] = [SNUG_MM / mm + fuzz, RISE_MM / mm];
  const flat = (v: number): number => (Math.abs(v) <= fuzz ? 0 : v);
  const fine = (v: number): number => Number((v * mm).toFixed(3)) || 0;
  const say = (v: number | null): number | null => (v === null ? null : fine(v));
  /** 어깨까지 남은 거리: 살에 든 것은 0, 너무 먼 것은 어깨가 아니다 */
  const rest = (v: number): number => (v <= rise ? Math.max(0, flat(v)) : 0);
  /** 옆 여유와 한쪽이 겹친 길이. 벽이 하나면 여유는 없다 */
  const across = ({ own, wall }: Sides): { room: number | null; over: number } => {
    const away = ([0, 1] as const).map((k) => (wall[k] === Infinity ? null : flat(wall[k] - own[k])));
    const room = away[0] === null || away[1] === null ? null : flat(wall[0] + wall[1] - own[0] - own[1]);
    return { room, over: room !== null && room < 0 ? 0 : -Math.min(0, ...away.map((v) => v ?? 0)) };
  };
  /** 끼우기에는 너무 많이 겹쳤다(tenons.ts와 같은 한도) */
  const crushed = (room: number | null, wide: number, over = 0): boolean => Math.max(-(room ?? 0), over) > Math.max(snug, wide / 2);
  const tooth = (of: 0 | 1, size: [number, number], room: [number | null, number | null], up: number, over: number, wall?: number): Lap['teeth'][number] => ({
    of,
    size: [fine(size[0]), fine(size[1])],
    room: [say(room[0]), say(room[1])],
    ...(up ? { up: fine(up) } : {}),
    ...(over ? { over: fine(over) } : {}),
    ...(wall === undefined ? {} : { wall: fine(wall) }),
  });
  const byGap = (x: Contact, y: Contact): number => Math.round(100 * mm * (Math.abs(x.away) - Math.abs(y.away))) || wider(x, y);

  // 두 판의 파인 면끼리 만나는 방향마다
  const met = near.filter((c) => c.dug[0] && c.dug[1]).sort(byGap);
  const tried: V3[] = [];
  for (const c of met) {
    if (tried.some((v) => Math.abs(dot(v, c.n)) > 0.9999)) continue;
    tried.push(c.n);
    const lap = meshed(c);
    if (!lap) continue;
    // 같은 방향으로 만난 다른 자리(두 군데에서 물린 넓은 판). 하나라도 다른 꼴이면 뜻이 하나가 아니다
    const all = [lap];
    for (const o of met) {
      if (Math.abs(dot(o.n, c.n)) < 0.9999 || all.some((l) => within(l.box!, o.mid, fuzz))) continue;
      const more = meshed(o);
      if (!more || more.kind !== lap.kind || more.first !== lap.first || more.kind === 'finger') return null;
      all.push(more);
    }
    return all.length > 1 ? { ...lap, teeth: all.flatMap((l) => l.teeth), box: around(all.map((l) => l.box!)) } : lap;
  }
  return seated();

  function meshed({ n: m, mid, away }: Contact): Lap | null {
    const lean = Math.abs(dot(a.n, b.n));
    /** ways[k]: 판 k의 파인 자리의 벽이 보는 방향 */
    let ways: [V3, V3];
    /** 두께 방향으로 물린 판이 있으면 바닥끼리 만난 자리가 네모다 */
    const laid = two.some((x) => Math.abs(dot(x.n, m)) > 0.9999);
    if (lean < 0.01) {
      // 파인 면은 제 판의 두께 방향과 나란하거나 직각이라 m도 두 판에 그렇다. 벽은 상대의 겉면과 나란하다. 눕힌 판에 세운 판이 걸터앉았으면 눕힌 판의 옆면과
      const side = laid ? cross(a.n, b.n) : m;
      ways = [Math.abs(dot(b.n, m)) > 0.5 ? side : b.n, Math.abs(dot(a.n, m)) > 0.5 ? side : a.n];
    } else if (lean > 0.9999 && Math.abs(dot(a.n, m)) > 0.9999) {
      const [ka, kb] = [0, 1].map((k) => near.filter((c) => c.dug[k as 0] && !c.dug[1 - k as 0] && Math.abs(dot(c.n, m)) < 0.01).sort((x, y) => y.area - x.area)[0]?.n);
      if (!ka && !kb) return null;
      ways = [ka ?? cross(m, kb!), kb ?? cross(m, ka!)];
      // 두 벽이 나란하면 끝과 끝을 반씩 겹쳐 이은 것이다
      if (Math.abs(dot(ways[0], ways[1])) > 0.9999) return null;
    } else return null;
    // 비스듬히 엇갈렸으면 상대의 벽을 따라 가며 잰다(판의 끝이 비스듬해도 자리를 벗어나지 않는다)
    const t = dot(ways[0], ways[1]);
    const along = Math.abs(t) < 1e-6 ? ways : ([0, 1].map((k) => add([0, 0, 0], [1 / (1 - t * t), ways[k as 0]], [-t / (1 - t * t), ways[1 - k as 0]])) as [V3, V3]);
    // 줄이 꼭 홈의 바닥을 지나면(두께의 반까지 판 홈) 들고 나는 차례가 맞지 않는다: 조금 옮긴다
    const step = 3 * Math.max(a.level, b.level);
    const spots = [0, step, -step].map((d) => add(mid, [away / 2, m], [d, ways[0]], [d, ways[1]]));
    const c = spots.find((q) => two.every((x, k) => runs(x, k as 0 | 1, q, m))) ?? spots[0]!;
    /** 줄 위에 있는 그대로의 살과, 홈을 건너 이은 살 */
    const bits = two.map((x, k) => runs(x, k as 0 | 1, c, m));
    const lines = two.map((x, k) => bits[k] && spliced(x, bits[k], bits[1 - k] ?? [], c, m));
    const base = dot(m, c);
    const at = (h: number): V3 => add(c, [h - base, m]);
    /** 이 하나에서 잴 높이들: 가운데와 두 끝 쪽(홈의 끝과 겹치지 않게 어중간한 데로). 홈이 지나는 데는 빼되 모두 그러면 가운데 */
    const levels = ({ of, lo, hi }: Run): number[] => {
      const l = [0.51, 0.13, 0.88].map((t) => lo + t * (hi - lo));
      // 줄이 꼭 홈의 바닥에 놓였으면 살인 것 같아도 겉면이 보이지 않는다
      const [k, by] = [ways[1 - of as 0], along[1 - of as 0]];
      const seen = (h: number): boolean => cast(two[of], at(h), k, 1, by) < Infinity && cast(two[of], at(h), flip(k), 1, by === k ? undefined : flip(by)) < Infinity;
      const on = l.filter((h) => bits[of]!.some((r) => r.lo < h && r.hi > h) && seen(h));
      return on.length ? on : l.slice(0, 1);
    };
    /** 높이 h에서 본, 상대의 파인 자리의 두 벽. 벽이 없으면 null. off: 벽을 따라 옮긴 거리 */
    const look = ({ of }: Run, h: number, off = 0): Sides | null => {
      const q = off ? add(at(h), [off, along[of]]) : at(h);
      const s = sidesAt(two[of], two[1 - of as 0], q, ways[1 - of as 0], along[1 - of as 0]);
      return inside(two[of], q, ways[1 - of as 0], along[1 - of as 0]) && s.own[1] < Infinity && s.wall.some((v) => v < Infinity) ? s : null;
    };
    /** 이의 가운데에서 본 두 벽. 있으면 두 끝 쪽에서도 재어 살은 넓은 데, 벽은 가까운 데로. 가운데의 벽이 상대의 홈에 가려졌으면 있는 것이다 */
    const face = (r: Run): Sides | null => {
      const l = levels(r).map((h) => ({ h, s: look(r, h) }));
      const some = l.find((x) => x.s)?.s;
      if (!some) return null;
      const [other, e] = [two[1 - r.of as 0], some.wall[0] < Infinity ? 0 : 1];
      const by = e ? flip(along[1 - r.of as 0]) : along[1 - r.of as 0];
      if (!l[0]!.s && (Math.abs(dot(other.n, m)) > 0.01 || !scooped(other, add(at(l[0]!.h), [some.wall[e] + 2 * other.level, by]), m))) return null;
      return tightest(l.map((x) => x.s));
    };
    const start = [0, 1].map((k) => lines[k]?.find((r) => Math.abs((k ? r.lo : r.hi) - dot(m, mid) - (k ? away : 0)) <= 2 * two[k as 0].level));
    if (!start[0] || !start[1]) return null;
    // 이 자리의 것: 상대의 어깨나 벽이 RISE_MM 안에 있는 구간과 그 곁의 상대 구간(한 판의 어깨만 멀 수 있다), 상대의 어깨가 그것과 같은 거리에 있는 구간, 그 곁에서 상대보다 넓은 판의 나머지
    const all = lines.flatMap((l) => l!).sort((x, y) => x.lo + x.hi - y.lo - y.hi);
    const rises = all.map((r) => {
      const s = face(r);
      return s ? Math.min(s.wall[0] - s.own[0], s.wall[1] - s.own[1]) : Infinity;
    });
    const beside = (i: number, on: (j: number) => boolean): boolean => [i - 1, i + 1].some((j) => j in all && on(j) && all[j]!.of !== all[i]!.of && Math.max(all[j]!.lo - all[i]!.hi, all[i]!.lo - all[j]!.hi) <= rise);
    const held = all.map((r, i) => start.includes(r) || rises[i]! <= rise || beside(i, (j) => rises[j]! <= rise));
    const same = ([0, 1] as const).map((of) => all.flatMap((r, i) => (held[i] && r.of === of && rises[i]! < Infinity ? [rises[i]!] : [])));
    const kept = all.map((r, i) => held[i]! || same[r.of]!.some((v) => Math.abs(v - rises[i]!) <= snug));
    const seq = all.filter((_, i) => kept[i] || (rises[i] === Infinity && beside(i, (j) => kept[j]!)));
    const swaps = seq.filter((r, k) => k && r.of !== seq[k - 1]!.of).length;
    return swaps > 1 ? (laid ? null : fingers(seq)) : seq.length === 2 ? halved() : null;

    function halved(): Lap | null {
      const [x, y] = [start[0]!, start[1]!];
      const depth = flat(y.lo - x.hi);
      // 첫째 판의 이는 둘째 판의 파인 자리에, 둘째 판의 이는 첫째 판의 파인 자리에. 끝의 바로 안쪽(겹쳤으면 상대의 바닥 바로 앞)에서 보고, 거기에 홈이 지나 살이나 상대의 벽이 없으면 더 안쪽에서 본다
      const short = Math.max(0, -depth) + 2 * Math.max(a.level, b.level);
      const inner = (r: Run): { h: number; s: Sides } | null => {
        const l = [0, 0.13, 0.31, 0.51, 0.69, 0.87].flatMap((t) => {
          const back = Math.max(short, t * (r.hi - r.lo));
          const h = r === x ? r.hi - back : r.lo + back;
          const s = look(r, h);
          return s ? [{ h, s, wall: Math.min(s.wall[0], s.wall[1]) }] : [];
        });
        const wall = l.reduce((m, q) => Math.min(m, q.wall), Infinity);
        return l.find((q) => q.wall <= wall + rise) ?? null;
      };
      const [p, q] = [inner(x), inner(y)];
      if (!p || !q) return null;
      const got = [p, q].map(({ h, s: first }, of) => {
        const other = two[1 - of as 0];
        const tip = of ? y.lo : x.hi;
        const cross = (of ? p : q).s.own;
        // 상대의 입: 벽 바로 안쪽의 살이 끝나는 데까지. 끝의 한쪽을 턱으로 깎은 판이 있어 두께의 세 군데에서 보고 가장 먼 데로
        const mouth = (k: 0 | 1): number => {
          if (first.wall[k] === Infinity) return Infinity;
          const by = k ? flip(along[1 - of as 0]) : along[1 - of as 0];
          const way = of ? m : flip(m);
          const l = [1.5 * other.level, -0.8 * cross[1], 0.8 * cross[0]].flatMap((v) => {
            const q = add(at(h), [first.wall[k] + 2 * other.level, by], [v, along[of as 0]]);
            return inside(other, q, way) ? [ending(other, q, way)] : [];
          });
          return l.length ? l.reduce((m, v) => Math.max(m, v)) + Math.abs(tip - h) : Infinity;
        };
        const long = Math.min(mouth(0), mouth(1));
        const s = tightest([first, ...[0.5, 0.9].flatMap((t) => [-0.8 * cross[1], 0, 0.8 * cross[0]].map((v) => look(of ? y : x, tip + (of ? 1 : -1) * Math.max(short, t * long), v)))]);
        const { room, over } = across(s);
        const wide = s.own[0] + s.own[1];
        const walls = s.wall.filter((v) => v < Infinity).length;
        const k = s.wall[0] < Infinity ? 0 : 1;
        return { sides: s, room, over, wide, long, walls, away: s.wall[k] - s.own[k] };
      }) as [Half, Half];
      const [mine, yours] = got;
      if (got.some((s) => crushed(s.room, s.wide, s.over) || !(s.long < Infinity)) || crushed(depth, Math.min(mine.long, yours.long))) return null;
      const both = got.filter((s) => s.walls === 2).length;
      if (both ? !got.some((s) => s.room !== null && Math.abs(s.room) <= snug) : depth > snug || !got.some((s) => s.away <= rise)) return null;
      // 벽이 하나인 파인 자리의 벽은 그 판의 어깨다
      const make = (of: 0 | 1): Lap['teeth'][number] => {
        const [s, own] = [got[of], got[1 - of as 0]];
        return tooth(of, [s.wide, s.long], [s.room, depth], own.walls === 1 ? rest(own.away) : 0, s.over);
      };
      const box = laid ? spread(x.hi + depth / 2, mine.sides, yours.sides) : column(x.hi - mine.long, y.lo + yours.long, mine.sides, yours.sides);
      // 양쪽 벽 사이에 든 이가 끼운 쪽이다
      if (both === 1) {
        const first = mine.walls === 2 ? 0 : 1;
        return { kind: 'tee', teeth: [make(first)], first, box };
      }
      return { kind: both ? 'cross' : 'corner', teeth: [make(0), make(1)], box };
    }

    function fingers(line: readonly Run[]): Lap | null {
      // 두 판의 어깨가 모두 멀면 물린 것이 아니다
      if (!all.some((_, i) => rises[i]! <= rise)) return null;
      // 상대의 어깨가 없는 구간은 손가락이 아니라 상대보다 넓은 판의 나머지다. 곁의 손가락의 여유에만 쓴다
      const seen = line.map(face);
      /** 이 하나가 way로 뻗은 끝까지 */
      const tipOf = (r: Run, way: V3): number => {
        const l = levels(r).map((h) => cast(two[r.of], at(h), way, 1)).filter((v) => v < Infinity);
        return l.length ? l.reduce((m, v) => Math.max(m, v)) : Infinity;
      };
      /** 두 판의 살이 함께 있는 자리의 귀 쪽: 가운데 줄에서 ways[k]를 따라 옮길 거리 */
      const reach = ([0, 1] as const).map((k) => ([1, -1] as const).map((e) => 0.8 * e * line.reduce((m, r, i) => (seen[i] ? Math.min(m, tipOf(r, e > 0 ? ways[k] : flip(ways[k]))) : m), Infinity)));
      const corners = reach[0]!.flatMap((u) => reach[1]!.flatMap((v) => (Math.abs(u) + Math.abs(v) < Infinity ? [add(c, [u, ways[0]], [v, ways[1]])] : [])));
      const more = corners.map((q) => two.map((x, k) => runs(x, k as 0 | 1, q, m) ?? []));
      const seq = line.map((r): Run => {
        const on = (r.lo + r.hi) / 2;
        const same = more.flatMap((l) => l[r.of]!.filter((x) => x.lo < on && x.hi > on));
        return { of: r.of, lo: same.reduce((m, x) => Math.min(m, x.lo), r.lo), hi: same.reduce((m, x) => Math.max(m, x.hi), r.hi) };
      });
      /** 판마다 어깨가 있는 쪽: 상대의 손가락에서 본 제 바닥의 방향 */
      const back = ([0, 1] as const).map((k) => {
        const s = seq.flatMap((r, i) => (r.of !== k && seen[i] ? [seen[i]!] : []));
        const n = [0, 1].map((e) => s.filter((x) => x.wall[e as 0] < Infinity).length);
        return n[0]! && n[1]! ? null : n[0] ? 0 : n[1] ? 1 : null;
      });
      if (back[0] === null || back[1] === null) return null;
      const teeth: Lap['teeth'] = [];
      const bare: [number, number] = [0, 0];
      let close = false;
      for (const [i, r] of seq.entries()) {
        const [prev, next] = [seq[i - 1], seq[i + 1]];
        if (!seen[i]) continue;
        if (next && next.of === r.of && seen[i + 1]) bare[r.of]++;
        const mates = [prev, next].map((o) => (o && o.of !== r.of ? o : null));
        const away = [mates[0] && flat(r.lo - mates[0].hi), mates[1] && flat(mates[1].lo - r.hi)];
        const wide = r.hi - r.lo;
        const room = away[0] === null || away[1] === null ? null : flat(mates[1]!.lo - mates[0]!.hi - wide);
        const over = room !== null && room < 0 ? 0 : -Math.min(0, away[0] ?? 0, away[1] ?? 0);
        if (crushed(room, wide, over)) return null;
        close ||= room !== null && Math.abs(room) <= snug;
        const e = back[r.of]!;
        const way = e ? flip(ways[r.of]) : ways[r.of];
        // 들어간 깊이: 상대 판의 안쪽 겉면에서 손가락 끝까지, 어깨: 제 바닥에서 상대의 안쪽 겉면까지
        const by = [-1, 1].flatMap((d) => {
          let j = i + d;
          while (seq[j] && (seq[j]!.of === r.of || !seen[j])) j += d;
          return seq[j] ? [seen[j]!] : [];
        });
        const long = tipOf(r, flip(way)) + by.reduce((m, s) => Math.max(m, s.own[e]), -Infinity);
        if (!(long < Infinity)) return null;
        const up = by.reduce((m, s) => Math.min(m, s.wall[e] - s.own[e]), Infinity);
        teeth.push(tooth(r.of, [wide, long], [room, null], rest(up), over));
      }
      if (!close) return null;
      const held = seq.filter((_, i) => seen[i]);
      const ends = [held[0], held.at(-1)];
      const one = (of: 0 | 1): Sides => seen[seq.findIndex((r, i) => r.of === of && seen[i])]!;
      return { kind: 'finger', teeth, ...(bare[0] || bare[1] ? { bare } : {}), box: column(ends[0]!.lo, ends[1]!.hi, one(0), one(1)) };
    }

    /** 직각으로 만난 두 판: 물린 방향의 lo~hi에 걸친, 첫째 판의 겉면 위의 띠(둘째 판의 두께가 폭) */
    function column(lo: number, hi: number, p: Sides, q: Sides): V3[] {
      const e = p.wall[0] < Infinity ? 0 : 1;
      const face: [number, V3] = [e ? -p.own[1] : p.own[0], ways[1]];
      return ([[lo, 0], [hi, 0], [hi, 1], [lo, 1]] as const).map(([h, k]) => add(at(h), face, [k ? -q.own[1] : q.own[0], ways[0]]));
    }
    /** 나란한 두 판: 바닥끼리 만난 자리. 비스듬히 엇갈렸으면 기운 네모다 */
    function spread(h: number, p: Sides, q: Sides): V3[] {
      // ways[1] 쪽으로 u, ways[0] 쪽으로 v인 점
      const put = (u: number, v: number): V3 => add(at(h), [u, along[1]], [v, along[0]]);
      return [put(p.own[0], q.own[0]), put(-p.own[1], q.own[0]), put(-p.own[1], -q.own[1]), put(p.own[0], -q.own[1])];
    }
  }

  /** 한 판만 파인 것: 턱에 놓은 판, 따낸 자리에 끼운 판 */
  function seated(): Lap | null {
    for (const k of [0, 1] as const) {
      const [x, y] = [two[k], two[1 - k as 0]];
      const z = 1 - k as 0 | 1;
      /** x의 파인 면이 보는 쪽 */
      const facing = (c: Contact): V3 => (k ? flip(c.n) : c.n);
      const mine = near.filter((c) => c.dug[k]);
      const floor = mine.filter((c) => c.sunk[k] && !c.dug[z] && Math.abs(dot(c.n, x.n)) > 0.9999).sort(byGap)[0];
      const wall = mine.filter((c) => c.sunk[k] && Math.abs(dot(c.n, x.n)) < 0.01).sort((p, q) => q.area - p.area || p.away - q.away)[0];
      if (floor && wall && !near.some((c) => c.dug[0] && c.dug[1] && Math.abs(dot(c.n, wall.n)) < 0.9999)) {
        const [up, way] = [facing(floor), facing(wall)];
        // 바닥에 닿은 자리의 한가운데에서 벽의 높이를 재어, 그 절반에서 본다
        const foot = k ? add(floor.mid, [floor.away, floor.n]) : floor.mid;
        const lift = 2 * Math.max(x.level, y.level) + Math.max(0, floor.away);
        const q = add(foot, [lift, up]);
        const s = sidesAt(y, x, q, way);
        // 턱을 따라서도 두 벽 사이거나 위가 막혔으면 홈이나 구멍이다(헐거워 장부로 보지 않은 것, 양 끝이 둥근 자리)
        const shut = cast(x, q, up, -1) < Infinity || sidesAt(y, x, q, cross(up, way)).wall.every((v) => v < Infinity);
        if (!shut && s.wall[0] === Infinity && s.wall[1] < Infinity && s.own.every((v) => v < Infinity)) {
          const more = 2 * x.level;
          const deep = cast(x, add(q, [-s.wall[1] - more, way]), up, 1) + lift;
          const wide = cast(x, add(foot, [-more, up]), way, 1) + s.wall[1];
          const gap = flat(s.wall[1] - s.own[1]);
          // 상대에도 턱이 있으면 그 어깨가 이 판의 본디 면에서 뜬 거리
          const lip = near.filter((c) => c.dug[z] && !c.dug[k] && Math.abs(dot(c.n, up)) > 0.9999).sort(byGap)[0];
          if (deep < Infinity && wide < Infinity && gap <= rise) return { kind: 'rabbet', first: z, teeth: [tooth(z, [wide, deep], [null, flat(floor.away)], lip ? rest(lip.away) : 0, -Math.min(0, gap), Math.max(0, gap))] };
        }
      }
      if (near.some((c) => c.dug[z])) continue;
      for (const c of mine.filter((c) => !c.sunk[k]).sort((p, q) => q.area - p.area)) {
        const way = facing(c);
        const deepest = cast(y, add(k ? add(c.mid, [c.away, c.n]) : c.mid, [2 * y.level + Math.max(0, c.away), way]), way, 1);
        if (!(deepest < Infinity)) continue;
        const q = add(k ? add(c.mid, [c.away, c.n]) : c.mid, [2 * y.level + Math.max(0, c.away) + deepest / 2, way]);
        const { room, over } = across(sidesAt(y, x, q, way));
        const wide = cast(y, q, way, 1) + cast(y, q, flip(way), 1);
        if (room === null || Math.abs(room) > snug || !(wide < Infinity)) continue;
        // 바닥과 트인 쪽
        const down = cross(x.n, way);
        const s = sidesAt(y, x, q, down);
        const e = s.wall[0] < Infinity ? 0 : 1;
        if ((s.wall[0] < Infinity) === (s.wall[1] < Infinity) || !(s.own[e] < Infinity)) continue;
        const open = e ? down : flip(down);
        const mouth = cast(x, add(q, [-cast(x, q, flip(way), -1) - 2 * x.level, way]), open, 1);
        if (!(mouth < Infinity)) continue;
        return { kind: 'notch', first: z, teeth: [tooth(z, [wide, mouth + s.own[e]], [room, flat(s.wall[e] - s.own[e])], 0, over)] };
      }
    }
    return null;
  }
}
/** 반턱의 이 하나: 든 자리의 옆 여유와 겹침, 폭, 들어간 깊이, 그 자리의 벽의 수, 벽이 하나일 때 거기까지의 거리 */
interface Half {
  sides: Sides;
  room: number | null;
  over: number;
  wide: number;
  long: number;
  walls: number;
  away: number;
}
