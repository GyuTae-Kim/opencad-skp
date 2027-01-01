/**
 * 632차: 판의 한 면에 홈을 파는 셈(src/convert/groove.ts). 답은 손으로 낸 부피와, 닫힌 입체는 변마다 거꾸로 지나는 이웃이 꼭 하나라는 것이다
 */
import { describe, expect, it } from 'vitest';
import { grooveOf, type Grooved } from '../src/convert/groove';
import type { NotchFace } from '../src/convert/notch';
import type { V3 } from '../src/convert/remesh';

const N: V3 = [0, 0, 1];
/** 위에서 본 윤곽(반시계)을 두께 t로 세운 판 */
const slab = (ring: readonly (readonly [number, number])[], t: number): NotchFace[] => {
  const at = (z: number): V3[] => ring.map(([x, y]) => [x, y, z]);
  const [top, low] = [at(t), at(0)];
  return [{ loops: [top], m: N }, { loops: [[...low].reverse()], m: [0, 0, -1] }, ...ring.map(([x, y], k): NotchFace => { const j = (k + 1) % ring.length; const [p, q] = ring[j]!; const l = Math.hypot(p - x, q - y); return { loops: [[low[k]!, low[j]!, top[j]!, top[k]!]], m: [(q - y) / l, (x - p) / l, 0] }; })];
};
const BOX = [[0, 0], [600, 0], [600, 300], [0, 300]] as const;
const ring = (x0: number, x1: number, y0: number, y1: number, z = 18): V3[] => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
/** 홈을 판 다음의 면들 */
const after = (faces: NotchFace[], g: Grooved): NotchFace[] => { const by = new Map(g.faces.map((x) => [x.k, x.parts])); return [...faces.flatMap((f, k) => by.get(k)?.map((loops) => ({ ...f, loops })) ?? [f]), ...g.fresh.map(({ loop, m }) => ({ loops: [loop], m }))]; };
/** 부피와, 짝이 없는 변의 수, 면의 쪽과 고리의 차례가 어긋난 면의 수 */
function solid(faces: readonly NotchFace[]): { volume: number; odd: number; turned: number } {
  let [volume, turned] = [0, 0];
  const edges = new Map<string, number>();
  const key = (p: V3): string => p.map((v) => Math.round(v * 1e4) + 0).join();
  for (const { loops, m } of faces) {
    const area: V3 = [0, 0, 0];
    for (const l of loops) l.forEach((a, k) => {
      const b = l[(k + 1) % l.length]!;
      const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      c.forEach((v, i) => (area[i]! += v / 2));
      const [p, q] = [key(a), key(b)];
      if (p < q) edges.set(`${p} ${q}`, (edges.get(`${p} ${q}`) ?? 0) + 1); else edges.set(`${q} ${p}`, (edges.get(`${q} ${p}`) ?? 0) - 1);
    });
    const [p] = loops[0]!;
    volume += (p![0] * area[0] + p![1] * area[1] + p![2] * area[2]) / 3;
    if (area[0] * m[0] + area[1] * m[1] + area[2] * m[2] <= 0) turned++;
  }
  return { volume, odd: [...edges.values()].filter(Boolean).length, turned };
}
const cut = (faces: NotchFace[], r: V3[], deep: number, open: [boolean, boolean]): NotchFace[] | string => { const g = grooveOf(faces, r, N, deep, open, 0.01); return typeof g === 'string' ? g : after(faces, g); };
const told = (x: NotchFace[] | string): unknown => (typeof x === 'string' ? x : { ...solid(x), volume: Math.round(solid(x).volume) });

describe('632차: 판의 한 면에 홈을 판다', () => {
  const whole = 600 * 300 * 18;
  const own = (x0: number, x1: number, y0: number, y1: number, deep: number, open: [boolean, boolean]): unknown => told(cut(slab(BOX, 18), ring(x0, x1, y0, y1), deep, open));
  it('막힌 홈과 한쪽 · 두 끝이 열린 홈의 부피가 맞고, 닫힌 입체로 남는다', () => {
    const left = (long: number, wide: number, deep: number): unknown => ({ volume: whole - long * wide * deep, odd: 0, turned: 0 });
    expect([own(50, 550, 40, 57, 8, [false, false]), own(0, 550, 40, 57, 8, [true, false]), own(50, 600, 40, 57, 8, [false, true]), own(0, 600, 40, 57, 8, [true, true])]).toEqual([left(500, 17, 8), left(550, 17, 8), left(550, 17, 8), left(600, 17, 8)]);
  });
  it('비스듬한 끝으로 열린 홈은 그 변까지 판다', () => {
    // 오른쪽 변이 x = 600(y = 0)에서 540(y = 300)으로 눕는다. y 100 ~ 120에서 580 ~ 576까지: 가운데 578
    const tilted = [[0, 0], [600, 0], [540, 300], [0, 300]] as const;
    expect(told(cut(slab(tilted, 18), ring(0, 560, 100, 120), 10, [true, true]))).toEqual({ volume: (600 + 540) * 150 * 18 - 578 * 20 * 10, odd: 0, turned: 0 });
  });
  it('앞서 판 홈과 나란히 또 파고, 만나면 파지 않는다', () => {
    const once = cut(slab(BOX, 18), ring(0, 600, 40, 57), 8, [true, true]) as NotchFace[];
    expect([told(cut(once, ring(0, 600, 200, 212), 6, [true, true])), told(cut(once, ring(100, 500, 50, 70), 8, [false, false]))]).toEqual([{ volume: whole - 600 * 17 * 8 - 600 * 12 * 6, odd: 0, turned: 0 }, 'edge']);
  });
  it('관통한 구멍 · 반대 면에서 파고든 자리 · 판의 밖이면 파지 않고 까닭을 준다', () => {
    const bored = slab(BOX, 18);
    const hole = (z: number): V3[] => [[300, 45, z], [310, 45, z], [310, 55, z], [300, 55, z]];
    bored[0]!.loops.push([...hole(18)].reverse());
    bored[1]!.loops.push(hole(0));
    hole(0).forEach((p, k) => { const q = hole(0)[(k + 1) % 4]!; const [a, b]: [V3, V3] = [[p[0], p[1], 18], [q[0], q[1], 18]]; bored.push({ loops: [[a, b, q, p]], m: [p[1] - q[1], q[0] - p[0], 0].map((v) => v / 10) as V3 }); });
    // 밑에서 12 깊이로 판 자리는 위에서 8을 파면 만나고, 5를 파면 1이 남는다
    const under = after(slab(BOX, 18), grooveOf(slab(BOX, 18), [[200, 60, 0], [400, 60, 0], [400, 30, 0], [200, 30, 0]], [0, 0, -1], 12, [false, false], 0.01) as Grooved);
    expect([solid(bored).odd, told(cut(bored, ring(50, 550, 40, 57), 8, [false, false])), told(cut(under, ring(50, 550, 40, 57), 8, [false, false])), told(cut(under, ring(50, 550, 40, 57), 5, [false, false])), own(700, 900, 40, 57, 8, [false, false]), own(-20, 550, 40, 57, 8, [false, false])])
      .toEqual([0, 'hit', 'hit', { volume: whole - 200 * 30 * 12 - 500 * 17 * 5, odd: 0, turned: 0 }, 'miss', 'edge']);
  });
});
