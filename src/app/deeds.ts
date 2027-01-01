/**
 * 628차: 한 가구에 함께 할 수 있는 고침과 하는 차례(platesview.ts) — 크기 바꾸기 → 이어진 장의 폭 나누기(634차) → 벽에 맞추기 → 콘센트와 전선 구멍 → 위에서 놓는 기구 → 가구 속의 조명 → 상판 나누기. 구멍의 자리는 벽에 맞춰 옮겨진 끝에서 재고, 이음은 낸 구멍을 피하므로 늘 이 차례다(632차: 조명의 홈과 전선도 낸 구멍을 피한다. 633차: 기구의 구멍도 벽에 맞춰 옮겨진 끝에서 재고, 이음과 전선이 그 구멍을 피한다): 어느 것을 먼저 눌러도 답이 같다.
 630차: 크기를 먼저 바꾼다. 부품이 늘면 벽까지의 틈과 구멍, 이음을 모두 그 크기에서 다시 셈한다.
 */
export const DEEDS = ['size', 'row', 'fit', 'hole', 'drop', 'light', 'top'] as const;
export type Deed = (typeof DEEDS)[number];
export const rank = (k: Deed): number => DEEDS.indexOf(k);
