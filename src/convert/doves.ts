/**
 * 584차: 주먹장 홈과 거기 끼운 혀의 맞춤(순수 셈, DOM 없음). 곧은 홈에 끼운 판의 여유는 tenons.ts가 말한다. mates.ts가 붙은 판을 찾은 뒤 부른다.
 *
 * - 홈: 넓은 면(Plate.trenches)과 옆면(Plate.slots)의 단면이 고른 주먹장 홈. 단면은 입구의 폭 · 바닥의 폭 · 깊이로 정해져 있다(carves.ts).
 * - 혀: 끼운 판에서 입구보다 깊이 든 살. 홈에 직각인 평면이 아니라 깊이마다의 평면으로 자른 자리의 두 옆을 본다. 깊이 셋에서 두 옆이 저마다 한 줄이고 셋이 곧게 이어져야 혀 하나로 읽는다
 *   (끝으로 갈수록 좁아지는 혀, 옆이 휜 것은 말하지 않는다).
 * - 여유: 지금 놓인 깊이에서 홈의 폭 − 혀의 폭. 벽의 각이 다르면 입구 쪽과 혀의 끝 쪽이 다르므로 둘을 저마다 적는다. 깊이의 여유는 혀의 끝에서 바닥까지다.
 *   폭이 들어가도 놓인 자리가 치우쳐 한쪽 벽을 넘었으면 겹친 것이고, 어깨가 입구에서 떠 있으면(RISE_MM 안) 덜 들어간 것이다.
 * - 혀의 끝이 홈의 입구보다 넓지 않으면 걸리는 데가 없어 곧게 빠진다. 곧은 판을 주먹장 홈에 끼운 것도 여기서 걸린다.
 * - 여유가 두 쪽 모두 SNUG_MM(2 mm)보다 크면 끼운 것이 아니라 지나는 판이다.
 */
import type { PlateDove } from '../app/protocol';
import { widthAt } from './carves';
import { cross, dot, gap, unit } from './outline';
import { PAD_MM, type Plate } from './plates';
import type { V3 } from './remesh';
import { RISE_MM, SNUG_MM } from './tenons';

/** 주먹장 홈 하나. o: 한쪽 끝에서 입구의 가운데, e: 홈의 방향, w: 폭의 방향, n: 밖을 보는 쪽 */
export interface Channel {
  o: V3;
  e: V3;
  w: V3;
  n: V3;
  long: number;
  wide: number;
  foot: number;
  deep: number;
}
/** 판의 주먹장 홈들. out: 판의 좌표 → 장면 */
export function channelsOf(p: Pick<Plate, 'trenches' | 'slots' | 'size'>, out: (x: number, y: number, z: number) => V3): Channel[] {
  const way = (a: V3, b: V3): V3 => unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const made = (a: V3, b: V3, under: V3, long: number, wide: number, foot: number, deep: number): Channel => {
    const [e, n] = [way(a, b), way(under, a)];
    return { o: a, e, w: cross(n, e), n, long, wide, foot, deep };
  };
  const wide = p.trenches.flatMap((x) => {
    if (x.form !== 'dove') return [];
    const [z, z1] = x.up > 0 ? [p.size[2], p.size[2] - x.deep] : [0, x.deep];
    return [made(out(...x.a, z), out(...x.b, z), out(...x.a, z1), gap(x.a, x.b), x.wide, x.foot, x.deep)];
  });
  const side = p.slots.flatMap((x) => {
    if (x.form !== 'dove') return [];
    const z = (x.lo + x.hi) / 2;
    return [made(out(...x.a, z), out(...x.b, z), out(...x.a1, z), gap(x.a, x.b), x.hi - x.lo, x.foot!, gap(x.a, x.a1))];
  });
  return [...wide, ...side];
}

/** edges: 끼운 판의 변들(두 끝), solid: 그 판의 속인가, near: 한 자리로 볼 거리, fuzz: 같은 크기로 볼 차이(모두 장면 단위) */
export function doveIn(c: Channel, edges: Iterable<readonly [V3, V3]>, solid: (q: V3) => boolean, near: number, fuzz: number, mm: number): Omit<PlateDove, 'of'> | null {
  const base = [c.e, c.w, c.n].map((v) => dot(v, c.o)) as V3;
  /** 홈에서 본 자리: 길이 방향 · 폭 방향 · 깊이 */
  const at = (q: V3): V3 => [dot(c.e, q) - base[0], dot(c.w, q) - base[1], base[2] - dot(c.n, q)];
  const reach = Math.max(c.wide, c.foot) / 2 + SNUG_MM / mm;
  const lines: (readonly [V3, V3])[] = [];
  let high = 0;
  const heights: number[] = [];
  for (const [p, q] of edges) {
    const [a, b] = [at(p), at(q)];
    if (Math.max(a[2], b[2]) < -RISE_MM / mm || Math.min(a[0], b[0]) > c.long + near || Math.max(a[0], b[0]) < -near) continue;
    lines.push([a, b]);
    for (const [, w, d] of [a, b]) {
      if (d > near && Math.abs(w) <= reach) high = Math.max(high, d);
      if (d <= 0 && d >= -RISE_MM / mm) heights.push(-d);
    }
  }
  if (high < (0.98 * PAD_MM) / mm) return null;
  /** 그 깊이에서 자른 자리의 두 옆과 길이 방향의 가운데 */
  const cut = (t: number): [lo: number, hi: number, mid: number] | null => {
    const l = lines.flatMap(([a, b]) => {
      if (a[2] > t === b[2] > t) return [];
      const k = (t - a[2]) / (b[2] - a[2]);
      const [s, w] = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      return Math.abs(w) <= reach ? [[s, w] as const] : [];
    });
    if (l.length < 4) return null;
    const least = (k: 0 | 1, sign: 1 | -1): number => sign * l.reduce((m, p) => Math.min(m, sign * p[k]), Infinity);
    const [lo, hi, s0, s1] = [least(1, 1), least(1, -1), least(0, 1), least(0, -1)];
    return l.every((p) => p[1] - lo <= near || hi - p[1] <= near) ? [lo, hi, (Math.max(0, s0) + Math.min(c.long, s1)) / 2] : null;
  };
  const [x, m, y] = [0.1, 0.5, 0.9].map((k) => cut(k * high)) as [ReturnType<typeof cut>, ReturnType<typeof cut>, ReturnType<typeof cut>];
  if (!x || !m || !y) return null;
  if (Math.abs(x[0] + y[0] - 2 * m[0]) > near || Math.abs(x[1] + y[1] - 2 * m[1]) > near) return null;
  /** 옆을 곧게 이은 줄에서 깊이 t의 자리 */
  const side = (k: 0 | 1, t: number): number => m[k] + ((y[k] - x[k]) * (t - high / 2)) / (0.8 * high);
  const spot = (w: number, t: number): V3 => [0, 1, 2].map((i) => c.o[i]! + m[2] * c.e[i]! + w * c.w[i]! - t * c.n[i]!) as V3;
  if (!solid(spot((m[0] + m[1]) / 2, high / 2))) return null;
  const flat = (v: number): number => (Math.abs(v) <= fuzz ? 0 : v);
  const deep = Math.min(high, c.deep);
  /** 입구와 혀의 끝에서 두 벽까지 */
  const gaps = [0, deep].map((t) => { const half = widthAt(c, t) / 2; return [half + side(0, t), half - side(1, t)] as const; });
  const room = gaps.map(([a, b]) => flat(a + b)) as [number, number];
  const least = Math.min(room[0], room[1]);
  if (least > SNUG_MM / mm + fuzz || least < -Math.max(SNUG_MM / mm, c.wide / 2)) return null;
  const over = least < 0 ? 0 : gaps.flat().reduce((m, v) => Math.max(m, -flat(v)), 0);
  // 어깨: 혀의 바로 옆이 살이 되기 시작하는 높이
  const more = 2 * near;
  const up = heights.sort((a, b) => a - b).find((h) => [side(0, -h - more) - more, side(1, -h - more) + more].some((w) => solid(spot(w, -h - more))));
  const fine = (v: number): number => Number((v * mm).toFixed(3)) || 0;
  const [neck, end] = [side(1, 0) - side(0, 0), side(1, high) - side(0, high)];
  return {
    size: [fine(neck), fine(end), fine(high)],
    room: [fine(room[0]), fine(room[1]), fine(flat(c.deep - high - (up ?? 0)))],
    ...(flat(up ?? 0) > 0 ? { up: fine(up!) } : {}),
    ...(over ? { over: fine(over) } : {}),
    ...(end <= c.wide + fuzz ? { free: true as const } : {}),
  };
}
