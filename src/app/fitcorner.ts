/**
 * 617차: 귀에서 문과 서랍이 열리는 데 드는 폭(순수 셈, DOM 없음) — 이 벽의 끝 가구의 문을 90°까지 열고 서랍을 다 뺄 때, 귀에서 만나는 옆 벽의 가구(손잡이까지)에 닿지 않으려면 두 가구가 얼마나 떨어져야 하나.
 * 전에는 귀의 필러를 몇 mm로 할지 사람이 손잡이의 높이를 재서 정했다.
 *
 * - 619차: 움직이지 않는 몸통도 본다. 전에는 문과 서랍만 보아, 옆 줄에 문이 없으면 귀까지 간 줄의 손잡이가 그 장의 옆판을 파고들게 놓았다
 * - 옆 벽의 가구는 닫힌 자리 그대로 본다. 그쪽의 문과 서랍은 그 벽을 고르면 같은 셈으로 본다
 * - 움직이는 것이 지나는 데 가운데 옆 벽의 부품과 앞뒤와 높이가 겹치는 데만 본다. 문은 STEP도마다 놓아 보고, 그 사이도 지금까지의 답을 넘을 수 있는 데만 FINE도까지 갈라 본다(617차 검토 — 전에는 손잡이의 모서리가 옆 가구 손잡이의 앞에 막 들어서는 순간을 걸음 사이에서 놓쳐, 드는 폭을 몇 mm 좁게 말했다)
 * - 619차: 직각이 아닌 귀에서는 옆 벽의 가구가 이 벽의 틀에서 비스듬하다. 돌려 놓은 네모(quad)의 앞뒤 자리마다의 끝으로 본다: 두 쪽이 모두 곧은 변이라 꺾이는 데만 보면 된다
 * - 일의 양: 움직이는 부품의 삼각형 수 × 각의 수 × 옆 벽의 가구의 부품 수
 */
import { type Fronts, motionOf, posed, type Sight } from '../convert/clash';
import type { Acts } from '../convert/slides';
import type { V3 } from '../convert/remesh';
import type { Box } from './install';

const STEP = 1.5;
const FINE = 0.05;
/** 스친 것으로 볼 겹침(mm): 반올림만큼. 모서리가 비스듬히 지나가면 앞뒤 0.5 mm가 폭으로는 2 mm다 */
const SKIM = 0.02;
/** 이만큼 넘게 더 들 수 있는 데만 갈라 본다(mm) */
const SLACK = 0.1;
const EVEN = 1e-9;
/** 옆 벽의 부품 하나: 이 벽의 틀에서의 상자와, 비스듬하면 위에서 본 네모(폭 · 앞뒤) */
export type Still = Box & { quad?: readonly (readonly [u: number, v: number])[] };
export interface CornerNeed {
  /** 지금보다 더 떨어져야 하는 만큼. 남으면 음수 */
  by: number;
  /** 가장 많이 드는 것: 문이나 서랍의 부품들(solids의 번호)과, 문이면 그 각 */
  own: number[];
  deg: number | null;
  guess: boolean;
  /** 619차: 닫은 채로도 이만큼 든다: 몸통과 옆 줄의 손잡이 */
  shut?: true;
}
/** still: 옆 벽의 가구의 부품마다 벽의 틀에서의 상자, side: 1이면 왼쪽 귀, −1이면 오른쪽 귀 */
/** body: 움직이지 않는 부품들(solids의 번호) */
export function* cornerNeed(sight: Sight, fronts: Pick<Fronts, 'drawers'>, { swings }: Pick<Acts, 'swings'>, still: readonly Still[], wall: { u: V3; n: V3; off: number }, side: 1 | -1, body: readonly number[] = []): Generator<void, CornerNeed | null> {
  const [fx, fy, fz] = sight.frame as readonly [V3, V3, V3];
  const cast = (d: V3): V3 => [fx, fy, fz].map((f) => f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) as V3;
  const [u, n] = [cast(wall.u), cast(wall.n)];
  let best: CornerNeed | null = null;
  /** 앞뒤가 v인 줄에서 고리의 폭 쪽 끝들 */
  const slice = (l: readonly (readonly [number, number])[], v: number): number[] => l.flatMap((p, i) => { const q = l[(i + 1) % l.length]!; return [...(Math.abs(p[1] - v) < 1e-9 ? [p[0]] : []), ...((p[1] - v) * (q[1] - v) < 0 ? [p[0] + ((q[0] - p[0]) * (v - p[1])) / (q[1] - p[1])] : [])]; });
  /** 비스듬한 부품이 이 삼각형보다 귀에서 얼마나 더 나왔나. slide: 앞으로 뺀 만큼 쓸고 간다 */
  const over = (quad: NonNullable<Still['quad']>, l: readonly [number, number, number][], slide: number, pad: number): number => {
    const own = quad.map(([x, v]): [number, number] => [side * x, v]);
    const tri = l.map((p): [number, number] => [p[0], p[1]]);
    const ends = (q: readonly (readonly [number, number])[]): [number, number] => q.reduce<[number, number]>(([a, b], p) => [Math.min(a, p[1]), Math.max(b, p[1])], [Infinity, -Infinity]);
    const [[a0, a1], [b0, b1]] = [ends(own), ends(tri)];
    const [lo, hi] = [Math.max(a0, b0 - pad), Math.min(a1, b1 + slide + pad)];
    if (lo > hi) return -Infinity;
    const at = [lo, hi, ...own.map((p) => p[1]), ...tri.map((p) => p[1])].filter((v) => v >= lo && v <= hi);
    const [flat, bound] = [tri.reduce((m, p) => Math.min(m, p[0]), Infinity), pad > 0 || slide > 0];
    const far = at.map((v) => slice(own, v).reduce((m, x) => Math.max(m, x), -Infinity));
    if (bound) return far.reduce((m, x) => Math.max(m, x), -Infinity) - flat + pad;
    return at.reduce((m, v, i) => { const near = slice(tri, v).reduce((n, x) => Math.min(n, x), Infinity); return Number.isFinite(near) ? Math.max(m, far[i]! - near) : m; }, -Infinity);
  };
  /** 부품마다 귀 쪽에서 가장 나온 자리 */
  const reach = still.map((s) => (s.quad ? s.quad.reduce((m, [x]) => Math.max(m, side * x), -Infinity) : side > 0 ? s.u1 : 0 - s.u0));
  /**
   * 그 자리에서 드는 폭. pad: 거기에서 그만큼까지 움직인 자리의 것도 넘지 못할 값을 준다. floor: 이보다 크지 않으면 floor를 준다(부르는 쪽이 넘는 것만 본다).
   * 620차: 부품이 가장 나온 자리에서 삼각형의 가장 귀 쪽을 뺀 것이 앞의 답을 넘지 못하면 자르지 않는다: 자른 자리는 모두 두 변의 사이라 그보다 클 수 없다(EVEN은 셈의 끝자리)
   */
  const most = (q: Float64Array, slide: number, pad: number, floor = -Infinity): number => {
    let top = floor;
    for (let k = 0; k < q.length; k += 9) {
      const l = [0, 3, 6].map((o): [number, number, number] => { const [x, y, z] = [q[k + o]!, q[k + o + 1]!, q[k + o + 2]!]; return [side * (x * u[0] + y * u[1] + z * u[2]), x * n[0] + y * n[1] + z * n[2] - wall.off, z]; });
      const span = (c: 0 | 1 | 2): [number, number] => l.reduce<[number, number]>(([a, b], p) => [Math.min(a, p[c]), Math.max(b, p[c])], [Infinity, -Infinity]);
      const [[v0, v1], [z0, z1]] = [span(1), span(2)];
      const ahead = Math.min(l[0]![0], l[1]![0], l[2]![0]) - pad - EVEN;
      for (const [i, s] of still.entries()) {
        if (reach[i]! - ahead <= top) continue;
        if (pad ? z1 < s.z0 - pad || z0 > s.z1 + pad || v1 + slide < s.v0 - pad || v0 > s.v1 + pad : Math.min(z1, s.z1) - Math.max(z0, s.z0) < (z1 - z0 > SKIM ? SKIM : 0) || z1 < s.z0 + SKIM || z0 > s.z1 - SKIM || v1 + slide < s.v0 + SKIM || v0 > s.v1 - SKIM) continue;
        if (s.quad) { top = Math.max(top, over(s.quad, l, slide, pad)); continue; }
        // 앞뒤가 겹치는 데에서 가장 귀 쪽
        let least = Infinity;
        const [near, far] = [s.v0 - pad, s.v1 + pad];
        if (slide) least = span(0)[0];
        else l.forEach((p, i) => { const r = l[(i + 1) % 3]!; if (p[1] >= near && p[1] <= far) least = Math.min(least, p[0]); for (const v of [near, far]) if ((p[1] - v) * (r[1] - v) < 0) least = Math.min(least, p[0] + ((r[0] - p[0]) * (v - p[1])) / (r[1] - p[1])); });
        if (Number.isFinite(least)) top = Math.max(top, (side > 0 ? s.u1 : 0 - s.u0) - least + pad);
      }
    }
    return top;
  };
  const top = (): number => best?.by ?? -Infinity;
  const see = (q: Float64Array, own: number[], deg: number | null, guess: boolean, slide = 0): void => { const by = most(q, slide, 0, top()); if (by > top() + 1e-6) best = { by, own, deg, guess }; };
  for (const i of body) { const by = most(sight.of(i).q, 0, 0, top()); if (by > top() + 1e-6) best = { by, own: [i], deg: null, guess: false, shut: true }; }
  yield;
  for (const x of fronts.drawers) {
    const own = [...x.own, ...x.along];
    for (const i of own) see(sight.of(i).q, x.own, null, false, x.hi[1]! - x.lo[1]!);
    yield;
  }
  for (const { leaf, sides, guess } of swings) for (const to of sides) {
    const m = motionOf(sight, leaf, to);
    for (const i of [...leaf.own, ...leaf.along]) {
      const { q } = sight.of(i);
      for (let deg = 0; deg <= 90; deg += STEP) { see(posed(q, m, deg), leaf.own, deg, guess); if (deg % 15 === 0) yield; }
      // 1라디안에 가장 멀리 가는 점의 길: 축에서의 거리와, 여는 동안 비켜나는 두께
      const pin = m.pin;
      let far = 0;
      for (let k = 0; k < q.length; k += 3) far = Math.max(far, Math.hypot(m.s * (q[k + m.a]! - m.u0) - (pin ? pin[0] : 0), q[k + 1]! - m.v0 - (pin ? pin[1] : 0)));
      const speed = ((far + m.thick) * Math.PI) / 180;
      const halves: [number, number][] = [];
      for (let deg = 0; deg < 90; deg += STEP) halves.push([deg, Math.min(90, deg + STEP)]);
      for (let k = 0; halves.length; k++) {
        const [a, b] = halves.pop()!;
        const mid = (a + b) / 2;
        const at = posed(q, m, mid);
        if (!(most(at, 0, (speed * (b - a)) / 2, top() + SLACK) > top() + SLACK)) continue;
        see(at, leaf.own, mid, guess);
        if (b - a > FINE) halves.push([a, mid], [mid, b]);
        if (k % 16 === 15) yield;
      }
    }
  }
  return best;
}
