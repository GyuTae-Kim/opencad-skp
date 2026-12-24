/**
 * 580차: 무작위로 지은 부품의 변을 늘이거나 줄이고, 구멍·홈마다 옮기는 규칙을 골라 앱의 말과 견준다(tests/endsents.ts — 앱의 셈을 쓰지 않는다). 앞뒤 판을 바꿔 넣은 것도.
 * 저장소에는 220가지(앞뒤로 440번 모두 맞음)와, 한 줄에 같은 구멍 둘을 반드시 넣은 160가지(320번 모두 맞음) 가운데 갈래가 고루 나오는 것만 골라 둔다.
 * 갈래마다 나온 횟수를 단언해, 무엇을 견줬고 무엇이 나오지 않았는지 드러낸다
 */
import { expect, it } from 'vitest';
import { endCase, endDiff, endModels, swapped } from '../endsents';
import { compared, type Pair } from '../versusents';

const PICKED = [14, 15, 16, 38, 39, 47, 49, 56, 63, 64, 70, 72, 79, 86, 88, 102, 108, 120, 125, 126, 131, 153, 157, 164, 180, 216];
const TWOS = [0, 1, 2, 3, 4, 5, 9, 10, 13, 14, 19, 20, 22, 35, 38, 44, 53, 78, 82, 85, 128];

/** 고른 것마다 앞뒤로 견준다. seen: 하나를 견준 뒤(갈래, 결과) */
async function both(picked: readonly number[], from: number, two: boolean, seen: (tags: readonly string[], r: Pair) => void): Promise<string[]> {
  const bad: string[] = [];
  for (const k of picked) {
    let seed = from + 7919 * k;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) roll();
    const c = endCase(roll, two ? { two } : {});
    for (const side of [c, swapped(c)]) {
      const m = endModels(side, roll);
      const r = await compared(m.was, m.now);
      const x = r.items[0]!;
      const d = r.items.length === 1 && x.was.length && x.now.length ? endDiff(side, r, x, m.place, m.mirror) : `줄 ${r.items.length}개`;
      if (d) bad.push(`${k} ${m.tags.join()} ${d}`);
      seen(c.tags, r);
    }
  }
  return bad;
}

it('무작위 부품 26가지를 앞뒤로 52번: 달라진 거리 · 지킨 것 · 없어지고 더해진 것이 지은 것과 같다', async () => {
  const how: Record<string, number> = {};
  const add = (k: string): void => void (how[k] = (how[k] ?? 0) + 1);
  let [parts, bars] = [0, 0];
  const bad = await both(PICKED, 58000, false, (_, r) => {
    const x = r.items[0]!;
    parts++;
    if (r.now[0]?.bar) bars++;
    const kind = r.now[0]?.bar ? '각재 ' : '판 ';
    for (const v of x.ends?.moved ?? []) add(`${kind}${v.how}${v.row ? ' 줄' : ''}`);
    for (const v of x.ends?.kept ?? []) for (const h of Object.keys(v)) if (h !== 'axis') add(`${kind}지킴 ${h}`);
    if (x.works?.length || x.bar) add(`${kind}없앰 · 더함`);
  });
  expect(bad).toEqual([]);
  expect([parts, bars, how]).toEqual([52, 22, {
    '각재 deep': 9, '각재 far': 4, '각재 mid': 5, '각재 none': 4, '각재 off': 4, '각재 part': 3, '각재 stop': 4, '각재 없앰 · 더함': 18, '각재 지킴 both': 4, '각재 지킴 high': 13, '각재 지킴 low': 29, '각재 지킴 mid': 4, '각재 지킴 part': 4,
    '판 deep': 3, '판 far': 6, '판 far 줄': 2, '판 mid': 5, '판 none': 4, '판 none 줄': 2, '판 off': 6, '판 part': 5, '판 stop': 2, '판 없앰 · 더함': 16, '판 지킴 both': 6, '판 지킴 high': 18, '판 지킴 low': 22, '판 지킴 mid': 6, '판 지킴 part': 4,
  }]);
});

it('한 줄에 같은 구멍 둘이나 넷(손잡이 · 경첩)을 넣은 21가지를 앞뒤로 42번: 가운데에서의 거리로 말할 것과 끝에서의 거리로 말할 것이 지은 것과 같다', async () => {
  const how: Record<string, [number, number]> = {};
  let bars = 0;
  const bad = await both(TWOS, 59000, true, (tags, r) => {
    if (r.now[0]?.bar) bars++;
    // 갈래마다: 견준 횟수와, 그 가운데 둘 넘는 구멍이 정가운데에서 벗어났거나 정가운데로 왔다고 한 횟수(다른 변에서 그런 것도). 간격이 변의 절반을 넘는 둘은 끝에서의 거리로 말한다
    const at = (how[tags.find((t) => /^(가운데 둘|다른 구멍과 한 줄|손잡이 두 벌|두 끝에 매인 둘): /.test(t))!] ??= [0, 0]);
    at[0]++;
    if (r.items[0]!.ends?.moved?.some((v) => v.how === 'off' && v.n > 1)) at[1]++;
  });
  expect(bad).toEqual([]);
  expect([bars, how]).toEqual([16, {
    '가운데 둘: 맞게': [4, 2], '가운데 둘: 잊음': [4, 2], '가운데 둘: 맞은편 끝에': [4, 2], '가운데 둘: 함께 옮김': [4, 2], '가운데 둘: 한쪽만 옮김': [4, 2],
    '다른 구멍과 한 줄: 맞게': [2, 0], '다른 구멍과 한 줄: 잊음': [2, 2], '다른 구멍과 한 줄: 맞은편 끝에': [2, 0], '다른 구멍과 한 줄: 함께 옮김': [2, 2], '다른 구멍과 한 줄: 한쪽만 옮김': [2, 0],
    '손잡이 두 벌: 맞게': [2, 0], '손잡이 두 벌: 잊음': [4, 2], '두 끝에 매인 둘: 맞게': [2, 0], '두 끝에 매인 둘: 잊음': [2, 0], '두 끝에 매인 둘: 함께 옮김': [2, 0],
  }]);
});
