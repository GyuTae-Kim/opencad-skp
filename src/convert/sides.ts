/** 599차: 곧은 토막이 부품의 어느 쪽 변인가(PlateBore.side의 차례: 왼쪽 · 오른쪽 · 위쪽 · 아래쪽, 비스듬하면 4). 바깥 윤곽은 반시계로 돈다. 옆면 재질(rims.ts)과 재단 의뢰표(app/orderview.ts)가 같은 것을 쓴다 */
import type { P2 } from './dxf';

export function lineSide(a: P2, b: P2): 0 | 1 | 2 | 3 | 4 {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return Math.abs(dx) < 2e-3 ? (dy < 0 ? 0 : 1) : Math.abs(dy) < 2e-3 ? (dx < 0 ? 2 : 3) : 4;
}
