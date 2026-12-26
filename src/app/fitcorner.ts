/**
 * 617차: 귀에서 문과 서랍이 열리는 데 드는 폭(순수 셈, DOM 없음) — 이 벽의 끝 가구의 문을 90°까지 열고 서랍을 다 뺄 때, 귀에서 만나는 옆 벽의 가구(손잡이까지)에 닿지 않으려면 두 가구가 얼마나 떨어져야 하나.
 * 전에는 귀의 필러를 몇 mm로 할지 사람이 손잡이의 높이를 재서 정했다.
 *
 * - 옆 벽의 가구는 닫힌 자리 그대로 본다. 그쪽의 문과 서랍은 그 벽을 고르면 같은 셈으로 본다
 * - 움직이는 것이 지나는 데 가운데 옆 벽의 부품과 앞뒤와 높이가 겹치는 데만 본다. 문은 STEP도마다 놓아 본다
 * - 일의 양: 움직이는 부품의 삼각형 수 × 각의 수 × 옆 벽의 가구의 부품 수
 */
import { type Fronts, motionOf, posed, type Sight } from '../convert/clash';
import type { Acts } from '../convert/slides';
import type { V3 } from '../convert/remesh';
import type { Box } from './install';

const STEP = 1.5;
/** 스친 것으로 보지 않을 겹침(mm) */
const SKIM = 0.5;
export interface CornerNeed {
  /** 지금보다 더 떨어져야 하는 만큼. 남으면 음수 */
  by: number;
  /** 가장 많이 드는 것: 문이나 서랍의 부품들(solids의 번호)과, 문이면 그 각 */
  own: number[];
  deg: number | null;
  guess: boolean;
}
/** still: 옆 벽의 가구의 부품마다 벽의 틀에서의 상자, side: 1이면 왼쪽 귀, −1이면 오른쪽 귀 */
export function* cornerNeed(sight: Sight, fronts: Pick<Fronts, 'drawers'>, { swings }: Pick<Acts, 'swings'>, still: readonly Box[], wall: { u: V3; n: V3; off: number }, side: 1 | -1): Generator<void, CornerNeed | null> {
  const [fx, fy, fz] = sight.frame as readonly [V3, V3, V3];
  const cast = (d: V3): V3 => [fx, fy, fz].map((f) => f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) as V3;
  const [u, n] = [cast(wall.u), cast(wall.n)];
  let best: CornerNeed | null = null;
  const see = (q: Float64Array, own: number[], deg: number | null, guess: boolean, slide = 0): void => {
    for (let k = 0; k < q.length; k += 9) {
      const l = [0, 3, 6].map((o): [number, number, number] => { const [x, y, z] = [q[k + o]!, q[k + o + 1]!, q[k + o + 2]!]; return [side * (x * u[0] + y * u[1] + z * u[2]), x * n[0] + y * n[1] + z * n[2] - wall.off, z]; });
      const span = (c: 0 | 1 | 2): [number, number] => l.reduce<[number, number]>(([a, b], p) => [Math.min(a, p[c]), Math.max(b, p[c])], [Infinity, -Infinity]);
      const [[v0, v1], [z0, z1]] = [span(1), span(2)];
      for (const s of still) {
        if (Math.min(z1, s.z1) - Math.max(z0, s.z0) < (z1 - z0 > SKIM ? SKIM : 0) || z1 < s.z0 + SKIM || z0 > s.z1 - SKIM || v1 + slide < s.v0 + SKIM || v0 > s.v1 - SKIM) continue;
        // 앞뒤가 겹치는 데에서 가장 귀 쪽
        let least = Infinity;
        if (slide) least = span(0)[0];
        else l.forEach((p, i) => { const r = l[(i + 1) % 3]!; if (p[1] >= s.v0 && p[1] <= s.v1) least = Math.min(least, p[0]); for (const v of [s.v0, s.v1]) if ((p[1] - v) * (r[1] - v) < 0) least = Math.min(least, p[0] + ((r[0] - p[0]) * (v - p[1])) / (r[1] - p[1])); });
        const by = (side > 0 ? s.u1 : 0 - s.u0) - least;
        if (Number.isFinite(by) && (!best || by > best.by + 1e-6)) best = { by, own, deg, guess };
      }
    }
  };
  for (const x of fronts.drawers) {
    const own = [...x.own, ...x.along];
    for (const i of own) see(sight.of(i).q, x.own, null, false, x.hi[1]! - x.lo[1]!);
    yield;
  }
  for (const { leaf, sides, guess } of swings) for (const to of sides) {
    const m = motionOf(sight, leaf, to);
    for (const i of [...leaf.own, ...leaf.along]) for (let deg = 0; deg <= 90; deg += STEP) { see(posed(sight.of(i).q, m, deg), leaf.own, deg, guess); if (deg % 15 === 0) yield; }
  }
  return best;
}
