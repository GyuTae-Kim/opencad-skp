/**
 * 579차: 무작위로 지은 각재를 앱이 적은 가공과 견준다(tests/barents.ts — 앱의 셈을 쓰지 않는다).
 * 저장소에는 작은 수만 둔다. 갈래마다 나온 횟수와, 견주지 않은 수를 까닭마다 단언한다
 */
import { expect, it } from 'vitest';
import type { PlateList } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { barCase, barDiff, barModel } from '../barents';
import { vffOf } from '../twowriters';

it('무작위 각재 72가지: 길이 · 단면 · 여섯 면의 구멍과 홈 · 장부 · 반턱 · 만난 장붓구멍이 지은 것과 같고, 두 자세가 한 줄이다', () => {
  const tally: Record<string, number> = {};
  const bad: string[] = [];
  for (let k = 0; k < 72; k++) {
    let seed = 57900 + 7919 * k;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) roll();
    const c = barCase(roll);
    const { model, solids, slack, tags } = barModel(c, roll);
    const s = skpToScene(vffOf(model), { name: 'a.skp', outline: true, extras: true, smooth: true });
    const l = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}개 · 두께 {1}', guess: true } }).plates as PlateList;
    const r = l.rows[0];
    if (l.rows.length !== 1 || !r?.bar || r.count !== 2) { bad.push(`${k} ${tags.join()} ${l.rows.map((x) => [x.bar, x.size, x.count].join()).join(' / ')} ${l.other.map((x) => x.why).join()}`); continue; }
    for (const t of tags) tally[t] = (tally[t] ?? 0) + 1;
    const d = r.side ? '읽지 못한 옆면' : barDiff(c.size, solids, r, slack);
    if (d) bad.push(`${k} ${tags.join()} ${d}`);
  }
  expect(bad).toEqual([]);
  // 뺀 것 없이 72가지를 모두 견줬다(둘 가운데 하나인 갈래의 합이 저마다 72). 여기에 나오지 않은 「길이를 따라 홈 · 멈춘 턱」은 bars579.test.ts가 손으로 셈한 것과 견준다
  expect(tally).toEqual({
    직사각: 35, 정사각: 37, mm: 45, 인치: 27, 바로: 46, 거울: 26, '제 크기': 42, 늘임: 30, 앞면: 57, '뒤집힌 면': 15, '한 면': 49, '나눈 면': 23, '한 겹': 50, '겹 그룹': 22, 그대로: 44, 반올림: 28,
    '구멍 옆면': 24, '구멍 옆면 관통': 14, '구멍 끝': 7, '홈 옆면': 10, '홈 옆면 관통': 5, '홈 끝': 5, '끝이 둥근 홈 옆면': 14, '끝이 둥근 홈 옆면 관통': 2, '끝이 둥근 홈 끝': 7, '둥근 모퉁이 옆면': 11, '둥근 모퉁이 옆면 관통': 3, '둥근 모퉁이 끝': 6,
    장붓구멍: 21, '뚫린 장붓구멍': 12, '이웃한 장붓구멍': 9, '만나는 장붓구멍': 2, '바닥이 다른 구멍 속인 장붓구멍': 3, '자르지 않고 겹침': 6, '끝의 구멍과 자르지 않고 겹침': 3,
    '장부 어깨 2': 2, '장부 어깨 3': 10, '장부 어깨 4': 3, 반턱: 27, '가름 홈': 19, '끝의 따냄': 16, '길이를 따라 턱': 1,
  });
});
