/**
 * 580차: 무작위로 지은 부품의 변을 늘이거나 줄이고, 구멍·홈마다 옮기는 규칙을 골라 앱의 말과 견준다(tests/endsents.ts — 앱의 셈을 쓰지 않는다). 앞뒤 판을 바꿔 넣은 것도.
 * 저장소에는 220가지(앞뒤로 440번 모두 맞음) 가운데 갈래가 고루 나오는 것만 골라 둔다. 갈래마다 나온 횟수를 단언해, 무엇을 견줬고 무엇이 나오지 않았는지 드러낸다
 */
import { expect, it } from 'vitest';
import { endCase, endDiff, endModels, swapped } from '../endsents';
import { compared } from '../versusents';

const PICKED = [14, 15, 16, 38, 39, 47, 49, 56, 63, 64, 70, 72, 79, 86, 88, 102, 108, 120, 125, 126, 131, 153, 157, 164, 180, 216];

it('무작위 부품 26가지를 앞뒤로 52번: 달라진 거리 · 지킨 것 · 없어지고 더해진 것이 지은 것과 같다', async () => {
  const bad: string[] = [];
  const how: Record<string, number> = {};
  const add = (k: string): void => void (how[k] = (how[k] ?? 0) + 1);
  let [parts, bars] = [0, 0];
  for (const k of PICKED) {
    let seed = 58000 + 7919 * k;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) roll();
    const c = endCase(roll);
    for (const side of [c, swapped(c)]) {
      const m = endModels(side, roll);
      const r = await compared(m.was, m.now);
      const x = r.items[0]!;
      parts++;
      if (r.now[0]?.bar) bars++;
      const d = r.items.length === 1 && x.was.length && x.now.length ? endDiff(side, r, x, m.place, m.mirror) : `줄 ${r.items.length}개`;
      if (d) bad.push(`${k} ${m.tags.join()} ${d}`);
      const kind = r.now[0]?.bar ? '각재 ' : '판 ';
      for (const v of x.ends?.moved ?? []) add(`${kind}${v.how}${v.row ? ' 줄' : ''}`);
      for (const v of x.ends?.kept ?? []) for (const h of Object.keys(v)) if (h !== 'axis') add(`${kind}지킴 ${h}`);
      if (x.works?.length || x.bar) add(`${kind}없앰 · 더함`);
    }
  }
  expect(bad).toEqual([]);
  expect([parts, bars, how]).toEqual([52, 22, {
    '각재 deep': 9, '각재 far': 4, '각재 mid': 5, '각재 none': 4, '각재 off': 4, '각재 part': 3, '각재 stop': 4, '각재 없앰 · 더함': 18, '각재 지킴 both': 4, '각재 지킴 high': 13, '각재 지킴 low': 29, '각재 지킴 mid': 4, '각재 지킴 part': 4,
    '판 deep': 3, '판 far': 6, '판 far 줄': 2, '판 mid': 5, '판 none': 4, '판 none 줄': 2, '판 off': 6, '판 part': 5, '판 stop': 2, '판 없앰 · 더함': 16, '판 지킴 both': 6, '판 지킴 high': 18, '판 지킴 low': 22, '판 지킴 mid': 6, '판 지킴 part': 4,
  }]);
});
