/**
 * 573차: 원뿔과 비스듬한 벽이 든 가공 — 끝이 뾰족한 구멍, 접시 자리, V홈·주먹장 홈·T홈의 크기(순수 셈). plates.ts가 넓은 면의 비스듬한 면과 가려진 면에, slots.ts가 옆면의 홈에 부른다.
 * 옆면 구멍의 뾰족한 끝과 접시 자리는 bores.ts가 같은 규칙으로 본다.
 *
 * - 원뿔(conesOf): 변으로 이어진 비스듬한 면들의 꼭짓점이 두 높이에만 있고, 겉면에 가까운 쪽의 둘레가 온전한 원 하나이며, 깊은 쪽은 한 점(또는 아주 작은 평평한 끝)이거나 가운데가 같은 더 작은 원인 것.
 *   원으로 볼지는 둥근 구멍과 같은 규칙(traced·guessRounds)이다. 다른 홈이나 판의 끝이 원뿔을 자르면 둘레가 원이 아니므로 여기서 걸린다.
 *   깊은 쪽이 점이면 끝이 뾰족한 구멍이다: 원뿔 위가 곧은 벽이면 곧은 데까지의 깊이가 드릴의 어깨이고, 벽 없이 겉면에서 바로 좁아지면 곧은 데가 0이다. 작은 원이면 접시 자리다(입구와 구멍의 지름).
 * - 고른 단면(sectionOf): 이어진 면이 모두 한 방향으로 늘인 단면 하나의 변 위에 있고, 변마다 넓이가 온전하며, 두 끝은 그 방향에 곧은 벽이거나 트인 것. 단면은 가운데가 맞는 것만 본다 —
 *   바닥이 입구보다 좁으면 V홈(바닥 폭 0이면 뾰족한 것), 넓으면 주먹장 홈, 곧은 목 다음에 넓어지면 T홈이다.
 *   584차: 끝이 비스듬히 트인 것(연귀로 자른 끝, 비스듬히 자른 판)은 트인 끝의 점을 홈의 방향으로 가장 먼 데까지 옮겨 놓고 본다(pullOf). 옮겨도 벽과 바닥은 제 평면에 남으므로,
 *   그렇게 늘인 것이 고른 단면이면 늘이기 전의 것은 그 홈을 바깥 옆면이 비스듬히 자른 것이다. 길이는 입구의 가운데 줄의 것이다.
 *   585차: 단면이 고르지 않은 것 가운데 끝이 둥글거나 서로 만난 V홈은 vees.ts가 줄마다 나눈다.
 * - 읽지 않는 것(부르는 쪽이 지금처럼 「있다」고만 적는다): 한쪽으로 기운 V, 깊이나 각이 다른 홈끼리 만난 것, 속에서 비스듬히 끝난 홈, 다른 가공이 자른 원뿔, 원뿔이 둘 이어진 것, 바닥이 평평한 원뿔.
 */
import { eachEdge } from './bores';
import type { P2 } from './dxf';
import { areaOf, cross, edgeKey, type Faces, type Fit, fitCurve, gap, guessRounds, type Net, type Ring, rings, type Tols, traced } from './outline';
import type { V3 } from './remesh';
import { flatVees } from './flatvees';
import { type End, veesOf } from './vees';

/** 홈의 단면: V홈, 주먹장 홈, T홈 */
export type Form = 'vee' | 'dove' | 'tee';
/** 단면의 크기. foot: 바닥의 폭(뾰족하면 0), neck: T홈에서 곧은 목의 깊이 */
export interface Shape {
  form: Form;
  foot: number;
  neck?: number;
}
/** 원뿔의 가장 깊은 데가 이만큼(지름의 몫) 안쪽인 평면이면 뾰족한 끝이다 */
export const POINT = 0.15;
/** 벌어진 각(도): 깊이 deep 동안 한쪽이 dr만큼 넓어진다 */
export const angleOf = (dr: number, deep: number): number => (360 / Math.PI) * Math.atan2(dr, deep);

/** 넓은 면의 원뿔 하나(높이는 아래 겉면에서). r이 큰 쪽(높이 z0), r1이 깊은 쪽(z1 — 뾰족하면 0) */
export interface Cone {
  up: 1 | -1;
  c: P2;
  r: number;
  r1: number;
  z0: number;
  z1: number;
  angle: number;
}
/** 넓은 면의 단면이 고른 홈 하나: 입구의 가운데 줄의 두 끝과 폭·깊이. 585차 — ends: 끝이 둥글거나 다른 홈과 만난 V홈의 두 끝(둥근 끝은 a·b에서 폭의 절반만큼 더 간다 — vees.ts), across: 두 끝이 모두 판의 끝으로 트였다 */
export interface Trench extends Shape {
  up: 1 | -1;
  a: P2;
  b: P2;
  wide: number;
  deep: number;
  ends?: [End, End];
  across?: true;
}

/** 깊이 t에서의 폭 */
export function widthAt({ wide, foot, neck, deep }: Omit<Shape, 'form'> & { wide: number; deep: number }, t: number): number {
  return neck === undefined ? wide + ((foot - wide) * t) / deep : t < neck ? wide : foot;
}

export interface CarveAsk {
  /** 겉면(앞 1, 뒤 −1), 곧게 선 면, 겉면에 나란한 면 */
  skin: ReadonlyMap<number, 1 | -1>;
  wall: ReadonlySet<number>;
  /** 겉면에 나란한 면이 보는 쪽 */
  level: ReadonlyMap<number, 1 | -1>;
  /** 면이 앞을 보나 */
  up: (f: number) => boolean;
  /** 평면 좌표와 아래 겉면에서의 높이 */
  flat: (i: number) => P2;
  high: (i: number) => number;
  thick: number;
  /** 그 변이 놓인 바깥 윤곽의 토막(아니면 -1) */
  outer: (i: number, j: number) => number;
  /** 584차: 비스듬한 바깥 옆면 → 바깥 윤곽의 토막 */
  skirt: ReadonlyMap<number, number>;
  /** 다른 가공이 쓴 면 */
  taken: (f: number) => boolean;
  /** 한 자리로 볼 거리 */
  near: number;
  mm: number;
}

/** 면들의 삼각형을 평면에 눌러 이은 고리와, 그 고리가 온전한 원이면 그 원 */
function loopsOf(faces: Faces, net: Net, list: Iterable<number>, q: (i: number) => P2, on: (i: number) => boolean, mm: number, { tol, roundTol }: Tols): { loop: number[]; ring: Ring; area: number; round: { c: P2; r: number } | null }[] {
  const tri: number[] = [];
  for (const f of list) for (let t = faces.start[f]!; t < faces.start[f]! + faces.count[f]!; t++) for (const p of faces.tri(faces.item[f]!, t)) tri.push(net.weld.id(p, false));
  const fits = new Map<number, Fit>();
  const fit = (c: number | undefined): Fit | undefined => {
    if (c === undefined) return undefined;
    let x = fits.get(c);
    if (!x) fits.set(c, (x = fitCurve(net.curves[c]!, on, q, roundTol)));
    return x;
  };
  return (rings(tri, q, tol) ?? []).map((loop) => {
    const ring = traced(loop, q, (i, j) => net.curve.get(edgeKey(i, j)), fit, { tol, roundTol });
    const copy = { ...ring };
    guessRounds([copy], mm, roundTol);
    const round = copy.parts.length === 1 ? copy.parts[0]!.round : undefined;
    return { loop, ring, area: areaOf(loop.map(q)), round: round ? { c: round.c, r: round.r } : null };
  });
}

/**
 * 비스듬한 면(seeds) 가운데 원뿔인 것. faces: 그 면들, caps: 뾰족한 끝을 막은 아주 작은 평면(홈의 바닥이 아니다),
 * ring: 끝이 뾰족한 구멍의 곧은 벽의 고리(벽이 없으면 null — 돌려 맞추기 전의 평면 좌표)
 */
export function conesOf(faces: Faces, net: Net, seeds: readonly number[], ask: CarveAsk, tols: Tols): { cone: Cone; faces: number[]; caps: number[]; ring: Ring | null }[] {
  const { skin, wall, level, up, flat, high, thick, near, mm } = ask;
  const mine = new Set(seeds);
  const seen = new Set<number>();
  const out: ReturnType<typeof conesOf> = [];
  for (const seed of seeds) {
    if (seen.has(seed)) continue;
    const got = new Set([seed]);
    for (const f of got) eachEdge(net, f, (_i, _j, _key, g) => void (mine.has(g) && got.add(g)));
    for (const f of got) seen.add(f);
    const verts = new Set([...got].flatMap((f) => net.rim.get(f)!));
    let [lo, hi] = [Infinity, -Infinity];
    for (const v of verts) [lo, hi] = [Math.min(lo, high(v)), Math.max(hi, high(v))];
    const over = up(seed) ? 1 : -1;
    const [z0, z1] = over > 0 ? [hi, lo] : [lo, hi];
    const at = (v: number): 0 | 1 | -1 => (Math.abs(high(v) - z0) <= near ? 0 : Math.abs(high(v) - z1) <= near ? 1 : -1);
    if (hi - lo <= 2 * near || [...verts].some((v) => at(v) < 0)) continue;
    const loops = loopsOf(faces, net, got, flat, (v) => at(v) === 0 || at(v) === 1, mm, tols);
    const [outer, inner] = [loops.filter((l) => l.area > 0), loops.filter((l) => l.area < 0)];
    const big = outer.length === 1 ? outer[0]! : null;
    if (!big?.round || inner.length > 1 || big.loop.some((v) => at(v) !== 0) || inner.some((l) => l.loop.some((v) => at(v) !== 1))) continue;
    const { c, r } = big.round;
    const small = [...verts].reduce((m, v) => (at(v) ? Math.max(m, gap(flat(v), c)) : m), 0);
    if (small >= r - near) continue;
    /** 큰 원과 작은 원 너머의 면 */
    const [rim, end] = [new Set<number>(), new Set<number>()];
    let ok = true;
    for (const f of got)
      eachEdge(net, f, (i, j, _key, g) => {
        if (got.has(g)) return;
        if (g < 0 || at(i) !== at(j)) ok = false;
        else (at(i) ? end : rim).add(g);
      });
    if (!ok) continue;
    const point = small <= Math.max(near, POINT * r) && [...end].every((g) => level.get(g) === over && net.rim.get(g)!.every((v) => at(v) === 1 && gap(flat(v), c) <= small + near));
    // 접시 자리는 곧은 구멍으로 이어지거나 맞은편 겉면까지 뚫린 것만(바닥이 평평한 것은 구멍의 지름이 없다)
    if (!point && !(inner[0]?.round && gap(inner[0].round.c, c) <= near && [...end].every((g) => wall.has(g) || skin.get(g) === -over))) continue;
    const from = [...rim];
    const face = from.every((g) => skin.get(g) === over);
    /** 원뿔 위로 곧게 선 벽 */
    const stands = from.every((g) => wall.has(g) && net.rim.get(g)!.every((v) => (high(v) - z0) * over >= -near) && net.rim.get(g)!.some((v) => (high(v) - z0) * over > near));
    // 뾰족한 끝은 겉면이나 곧은 벽에서, 접시 자리는 겉면이나 더 넓게 판 자리의 바닥에서 시작한다
    if (!face && !(point ? stands : from.every((g) => level.get(g) === over))) continue;
    const r1 = point ? 0 : inner[0]!.round!.r;
    out.push({
      cone: { up: over, c, r, r1, z0: face ? (over > 0 ? thick : 0) : z0, z1, angle: angleOf(r - (point ? small : r1), hi - lo) },
      faces: [...got],
      caps: point ? [...end] : [],
      ring: point && stands ? big.ring : null,
    });
  }
  return out;
}

/** 단면이 고른 홈: 길이 방향의 두 끝(s)과 트였는지, 단면의 가운데(mid)와 입구의 폭·깊이 */
export interface Section extends Shape {
  s: P2;
  open: [boolean, boolean];
  mid: number;
  wide: number;
  deep: number;
}
/** 바깥 옆면으로 트인 변: 두 끝과 바깥 윤곽의 토막, 그 변이 난 홈의 면 */
export type Way = readonly [i: number, j: number, part: number, f?: number];
/**
 * 584차: 트인 끝의 점을 홈의 방향(s)으로 가장 먼 데까지 옮긴 자리. 끝마다 바깥 윤곽의 한 토막이어야 한다. 옮길 것이 없으면(직각으로 트였거나 막혔으면) 빈 표, 정할 수 없으면 null
 */
export function pullOf(ways: readonly Way[], s: (v: number) => number, mid: number, near: number): Map<number, number> | null {
  const ends = [new Set<number>(), new Set<number>()] as const;
  const part: [number, number] = [-1, -1];
  for (const [i, j, p] of ways) {
    const k = s(i) + s(j) > 2 * mid ? 1 : 0;
    if (part[k] >= 0 && part[k] !== p) return null;
    part[k] = p;
    ends[k].add(i).add(j);
  }
  const out = new Map<number, number>();
  ends.forEach((l, k) => {
    const all = [...l].map(s);
    const [lo, hi] = [all.reduce((m, v) => Math.min(m, v), Infinity), all.reduce((m, v) => Math.max(m, v), -Infinity)];
    if (hi - lo > near) for (const v of l) out.set(v, k ? hi : lo);
  });
  return out;
}
/** 584차: 점을 옮긴 면의 넓이 */
export const sizeOf = (faces: Faces, net: Net, at: (v: number) => readonly [number, number, number]) => (f: number): number => {
  let sum = 0;
  for (let t = faces.start[f]!; t < faces.start[f]! + faces.count[f]!; t++) {
    const [p, q, r] = faces.tri(faces.item[f]!, t).map((v) => at(net.weld.id(v, false))) as [V3, V3, V3];
    sum += Math.hypot(...cross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]])) / 2;
  }
  return sum;
};
/** 이어진 면(body)이 단면이 고른 홈 하나를 이루나. at: 점의 [길이 방향의 자리, 입구에서의 깊이, 폭 방향의 자리], size: 면의 넓이 */
export function sectionOf(faces: Faces, net: Net, body: Iterable<number>, at: (v: number) => readonly [number, number, number], near: number, size = (f: number): number => faces.area[f]!): Section | null {
  const list = [...body];
  const verts = [...new Set(list.flatMap((f) => net.rim.get(f)!))].map(at);
  let [s0, s1, top, deep] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [s, t] of verts) [s0, s1, top, deep] = [Math.min(s0, s), Math.max(s1, s), Math.min(top, t), Math.max(deep, t)];
  if (top < -near || s1 - s0 < 3 * near || deep < 3 * near) return null;
  const across = (t: number): P2 => verts.reduce(([a, b], v): P2 => (Math.abs(v[1] - t) <= near ? [Math.min(a, v[2]), Math.max(b, v[2])] : [a, b]), [Infinity, -Infinity]);
  const [m0, m1] = across(0);
  let [b0, b1] = across(deep);
  const [wide, mid] = [m1 - m0, (m0 + m1) / 2];
  if (!(wide >= 3 * near) || Math.abs(b0 + b1 - 2 * mid) > 2 * near) return null;
  if (b1 - b0 <= near) b0 = b1 = mid;
  const foot = b1 - b0;
  if (Math.abs(foot - wide) <= 2 * near) return null;
  /** 바닥의 폭이 시작하는 깊이: 바닥뿐이면 곧게 벌어진 것이고, 그보다 얕으면 목이 있다 */
  const from = foot > wide ? verts.reduce((m, [, t, w]) => (Math.min(Math.abs(w - b0), Math.abs(w - b1)) <= near ? Math.min(m, t) : m), deep) : deep;
  const neck = deep - from > 2 * near ? from : undefined;
  if (neck !== undefined && neck < 2 * near) return null;
  type Line = readonly [a: P2, b: P2];
  const half = ([m, b]: P2): Line[] => (neck === undefined ? [[[0, m], [deep, b]]] : [[[0, m], [neck, m]], [[neck, m], [neck, b]], [[neck, b], [deep, b]]]);
  const lines: Line[] = [...half([m0, b0]), ...half([m1, b1]), ...(foot ? [[[deep, b0], [deep, b1]] as Line] : [])];
  /** 점이 놓인 단면의 변들과 두 끝(비트) */
  const bits = ([s, t, w]: readonly [number, number, number]): number => {
    let m = (Math.abs(s - s0) <= near ? 1 : 0) | (Math.abs(s - s1) <= near ? 2 : 0);
    lines.forEach(([a, b], k) => {
      const l = gap(a, b);
      const u = Math.max(0, Math.min(1, ((t - a[0]) * (b[0] - a[0]) + (w - a[1]) * (b[1] - a[1])) / (l * l)));
      if (Math.hypot(a[0] + u * (b[0] - a[0]) - t, a[1] + u * (b[1] - a[1]) - w) <= near) m |= 4 << k;
    });
    return m;
  };
  const area = [0, 0, ...lines.map(() => 0)];
  for (const f of list) {
    const m = net.rim.get(f)!.reduce((x, v) => x & bits(at(v)), -1);
    if (!m) return null;
    area[31 - Math.clz32(m & -m)]! += size(f);
  }
  // 변마다 끝에서 끝까지 빈틈이 없고, 두 끝은 통째로 막혔거나 통째로 트였다
  const long = s1 - s0;
  if (lines.some(([a, b], k) => Math.abs(area[k + 2]! - gap(a, b) * long) > 2 * near * (gap(a, b) + long))) return null;
  const own = neck === undefined ? (deep * (wide + foot)) / 2 : neck * wide + (deep - neck) * foot;
  const slack = 2 * near * (deep + Math.max(wide, foot));
  const ends = [area[0]!, area[1]!];
  if (ends.some((v) => v && Math.abs(v - own) > slack)) return null;
  return { s: [s0, s1], open: [!ends[0], !ends[1]], mid, wide, deep, foot, form: foot < wide ? 'vee' : neck === undefined ? 'dove' : 'tee', ...(neck === undefined ? {} : { neck }) };
}

/** 겉면에서 깎은, 단면이 고른 홈들. seeds의 면에서 겉면과 바깥 윤곽에 닿기까지 이어진 면을 모아 본다. seen: 이미 본 면(부르는 쪽이 나눠 부르는 동안 들고 있는다) */
export function trenchesOf(faces: Faces, net: Net, seeds: readonly number[], ask: CarveAsk, seen: Set<number>): { trench: Trench; faces: number[]; /** 586차: 같은 날이 반쪽만 지나간 바깥 옆면(flatvees.ts) */ beside?: number[] }[] {
  const { skin, wall, flat, high, thick, outer, skirt, taken, near } = ask;
  const out: ReturnType<typeof trenchesOf> = [];
  for (const seed of seeds) {
    if (seen.has(seed)) continue;
    seen.add(seed);
    const body = new Set([seed]);
    const mouth: [number, number][] = [];
    const ways: Way[] = [];
    /** 비스듬한 바깥 옆면의 토막 */
    const lean = new Set<number>();
    let side = 0;
    let ok = true;
    // 이어진 면을 끝까지 모은다(중간에 틀린 것을 알아도 — 다른 면에서 다시 모으지 않게)
    for (const f of body)
      eachEdge(net, f, (i, j, _key, g) => {
        if (body.has(g)) return;
        const s = skin.get(g);
        const part = skirt.get(g) ?? (wall.has(g) ? outer(i, j) : -1);
        if (skirt.has(g)) lean.add(part);
        if (g < 0 || taken(g)) ok = false;
        else if (s) {
          if (side && side !== s) ok = false;
          side = s;
          mouth.push([i, j]);
        } else if (part >= 0) ways.push([i, j, part, f]);
        else if (seen.has(g)) ok = false;
        else {
          seen.add(g);
          body.add(g);
        }
      });
    if (!ok || !side) continue;
    // 길이 방향: 입구의 가장 긴 변이거나 그 직각(폭보다 짧은 홈)
    const [i, j] = mouth.reduce((m, e) => (gap(flat(e[0]), flat(e[1])) > gap(flat(m[0]), flat(m[1])) ? e : m));
    const [o, p] = [flat(i), flat(j)];
    const l = gap(o, p);
    if (!l) continue;
    const e: P2 = [(p[0] - o[0]) / l, (p[1] - o[1]) / l];
    const deepAt = (v: number): number => (side > 0 ? thick - high(v) : high(v));
    const first = out.length;
    for (const [x, y] of [e, [-e[1], e[0]] as P2]) {
      const real = (v: number): [number, number, number] => {
        const q = flat(v);
        const d: P2 = [q[0] - o[0], q[1] - o[1]];
        return [d[0] * x + d[1] * y, deepAt(v), d[1] * x - d[0] * y];
      };
      const all = [...body].flatMap((f) => net.rim.get(f)!.map((v) => real(v)[0]));
      const pull = pullOf(ways, (v) => real(v)[0], (all.reduce((m, v) => Math.min(m, v)) + all.reduce((m, v) => Math.max(m, v))) / 2, near);
      if (!pull) continue;
      const at = (v: number): [number, number, number] => {
        const p = real(v);
        return [pull.get(v) ?? p[0], p[1], p[2]];
      };
      const got = sectionOf(faces, net, body, at, near, pull.size ? sizeOf(faces, net, at) : undefined);
      if (!got) continue;
      const { s, open, mid, ...rest } = got;
      const back = (u: number): P2 => [o[0] + x * u - y * mid, o[1] + y * u + x * mid];
      /** 비스듬히 트인 끝: 입구의 두 모퉁이의 가운데 */
      const tip = (k: 0 | 1): number => {
        const l = [...pull].filter(([v, to]) => Math.abs(to - s[k]) <= near && real(v)[1] <= near).map(([v]) => real(v)[0]);
        return l.length ? (l.reduce((m, v) => Math.min(m, v)) + l.reduce((m, v) => Math.max(m, v))) / 2 : s[k];
      };
      out.push({ trench: { ...rest, up: side as 1 | -1, a: back(tip(0)), b: back(tip(1)), ...(open[0] && open[1] ? { across: true } : {}) }, faces: [...body] });
      break;
    }
    if (out.length > first) continue;
    const own = { flat, deepAt, near, ways, lean };
    const sharp = veesOf(faces, net, body, own);
    const met = sharp ? { ...sharp, foot: 0, faces: [...body], beside: [] } : flatVees(faces, net, body, own);
    met?.lines.forEach(({ a, b, ends, across }, k) => out.push({ trench: { form: 'vee', foot: met.foot, up: side as 1 | -1, a, b, wide: met.wide, deep: met.deep, ends, ...(across ? { across } : {}) }, faces: k ? [] : met.faces, ...(k || !met.beside.length ? {} : { beside: met.beside }) }));
  }
  return out;
}
/** 줄 a–b를 도는 네모의 네 모퉁이. wide: 다른 폭에서 */
export function cornersAt({ a, b, wide }: Pick<Trench, 'a' | 'b' | 'wide'>, across = wide): [P2, P2, P2, P2] {
  const l = gap(a, b);
  const [x, y] = [((a[1] - b[1]) / l) * (across / 2), ((b[0] - a[0]) / l) * (across / 2)];
  return [[a[0] - x, a[1] - y], [b[0] - x, b[1] - y], [b[0] + x, b[1] + y], [a[0] + x, a[1] + y]];
}
