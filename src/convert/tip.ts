/**
 * 618차: 가구가 앞으로 넘어지나(순수 셈, DOM 없음) — 바닥을 딛은 앞 끝을 축으로, 문을 열고 서랍을 뺐을 때 무게가 앞으로 넘기는 힘과 뒤에서 버티는 힘을 견준다. 무게와 자세를 모으는 것은 app/bearjob.ts다.
 *
 * - 축은 바닥에 닿은 점들의 볼록한 둘레 가운데 앞을 보는 변이다. 걸레받이가 들어간 장은 앞면이 아니라 그만큼 뒤가 축이다. 변이 여럿이면 가장 넘어가기 쉬운 것을 본다
 * - 홀로 서 있는 것으로 본다: 벽이나 옆 장에 건 것, 바닥의 미끄러짐과 카펫, 여닫을 때의 흔들림은 셈하지 않는다
 * - 벽에 거는 힘은 그 높이에서 곧게 뒤로 당겨 넘기는 힘을 막는 데 드는 만큼이다
 */
import type { V3 } from './remesh';

export const G = 9.80665;
/** 질량(kg)과 놓인 자리(오른쪽 · 뒤 · 위, mm) */
export interface Mass {
  kg: number;
  at: V3;
}
export interface Tip {
  /** 앞으로 넘기는 모멘트와 버티는 모멘트(N·mm) */
  over: number;
  hold: number;
  /** 벽에 걸 힘(N). 넘어지지 않으면 0 */
  pull: number;
}
/** push: 누르는 힘(N, 아래로)과 자리, high: 벽에 거는 높이(바닥에서) */
export function tipOf(foot: readonly (readonly [number, number])[], masses: readonly Mass[], push: { n: number; at: V3 } | null, high: number): Tip | null {
  let worst: Tip | null = null;
  const loads = [...masses.map((m) => ({ n: m.kg * G, at: m.at })), ...(push ? [push] : [])];
  foot.forEach((a, k) => {
    const b = foot[(k + 1) % foot.length]!;
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // 반시계의 바깥은 오른쪽이다
    const [nx, ny] = [(b[1] - a[1]) / long, (a[0] - b[0]) / long];
    if (!(ny < -0.7)) return;
    let [over, hold] = [0, 0];
    for (const { n, at } of loads) { const d = n * ((at[0] - a[0]) * nx + (at[1] - a[1]) * ny); if (d > 0) over += d; else hold -= d; }
    if (!worst || over - hold > worst.over - worst.hold) worst = { over, hold, pull: over > hold && high > 0 ? (over - hold) / high : 0 };
  });
  return worst;
}
