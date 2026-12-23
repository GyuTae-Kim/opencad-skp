/**
 * 573차: 네모난 장부와 장부 구멍의 맞춤(src/convert/tenons.ts · mates.ts) — 넣은 수로만 셈한 답(tests/tenonents.ts)과 견준다.
 * (ㄱ) 구멍이 난 곳마다 폭·두께·깊이의 여유: 여유 · 꼭 맞음(0) · 들어가지 않음(0보다 작음) · 치우쳐 겹침 · 덜 들어감
 * (ㄴ) 끼운 것으로 보지 않는 것: 헐겁게 지나는 판, 끝을 깎은 장부, 입구에 닿기만 한 끝, 둥근 구멍
 * (ㄷ) 무작위: 임의의 자세와 거울, 반올림한 좌표
 */
import { describe, expect, it } from 'vitest';
import type { PlateList } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { scene } from '../mateents';
import { carved } from '../plateents';
import { tenonCase, tenonDiff, tenonParts, type TenonSpec } from '../tenonents';
import { mfcOf, vffOf, type Model } from '../twowriters';

function made(m: Model, of: (m: Model) => Uint8Array = vffOf): PlateList {
  const s = skpToScene(of(m), { name: 'm.skp', outline: true, extras: true, smooth: true });
  const r = sceneToPlates(s, 'm.skp', { ...openingScope(s), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  return r.plates;
}
const FLAT = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
/** 폭×두께×들어간 깊이, 여유 폭/두께/깊이, 뜬 거리, 겹친 폭·두께 */
const say = (l: PlateList): string[] => (l.joins ?? []).map((j) => [j.kind, ...(j.bite ? [`파고듦 ${j.bite}`] : []), ...(j.gap ? [`떨어짐 ${j.gap}`] : []), ...(j.tenons ?? []).map((t) => `${l.rows[j[t.of][0]]!.names[0]} ${[...t.size, t.long].join('×')} 여유 ${t.room.map((v) => v ?? '-').join('/')}${t.up ? ` 뜸 ${t.up}` : ''}${t.over ? ` 겹침 ${t.over.join('/')}` : ''}`)].join(' · '));
const CASES: [name: string, spec: TenonSpec, said: string][] = [
  ['넓은 면의 막힌 구멍', { at: 'face', hole: [50.4, 10.2, 27], tenon: [50, 10, 25], step: [15, 4] }, 'groove · 나 50×10×25 여유 0.4/0.2/2'],
  ['꼭 맞는 것은 여유가 0이고 파고든 것이 아니다', { at: 'face', hole: [50, 10, 25], tenon: [50, 10, 25], step: [15, 4] }, 'groove · 나 50×10×25 여유 0/0/0'],
  ['장부의 폭이 구멍보다 크다', { at: 'face', hole: [50, 10, 25], tenon: [50.6, 10, 25], step: [15, 4] }, 'groove · 파고듦 0.3 · 나 50.6×10×25 여유 -0.6/0/0'],
  ['장부가 구멍보다 길어 바닥을 파고든다', { at: 'face', hole: [50, 10, 25], tenon: [50, 10, 28], step: [15, 4] }, 'groove · 파고듦 3 · 나 50×10×28 여유 0/0/-3'],
  ['장부가 구멍보다 길어 어깨가 뜬다', { at: 'face', hole: [50, 10, 25], tenon: [50, 10, 28], step: [15, 4], up: 3 }, 'groove · 나 50×10×25 여유 0/0/-3 뜸 3'],
  ['크기로는 들어가지만 0.8 치우쳤다', { at: 'face', hole: [51, 10.4, 27], tenon: [50, 10, 25], step: [15, 4], by: [0.8, 0] }, 'groove · 파고듦 0.3 · 나 50×10×25 여유 1/0.4/2 겹침 0.3/0'],
  ['다 넣지 않았다', { at: 'face', hole: [50.4, 10.2, 27], tenon: [50, 10, 25], step: [15, 4], up: 1.5 }, 'groove · 나 50×10×23.5 여유 0.4/0.2/2 뜸 1.5'],
  ['뚫린 구멍을 지나 5 나온 장부', { at: 'through', hole: [50.4, 10.2, 36], tenon: [50, 10, 41], step: [15, 4] }, 'groove · 나 50×10×41 여유 0.4/0.2/-'],
  ['옆면의 구멍', { at: 'edge', hole: [40, 12, 30], tenon: [39.5, 12, 29], step: [5, 3] }, 'groove · 나 39.5×12×29 여유 0.5/0/1'],
  ['끝에서 끝까지 난 홈에 끝을 통째로 끼운 판', { at: 'groove', hole: [90, 18.2, 6], tenon: [90, 18, 5.5], step: [0, 0] }, 'groove · 나 90×18×5.5 여유 -/0.2/0.5'],
  ['넓은 구멍에 헐겁게 지나는 판', { at: 'through', hole: [60, 14, 36], tenon: [50, 10, 50], step: [0, 0] }, ''],
  ['끝을 깎은 장부', { at: 'face', hole: [50.4, 10.2, 27], tenon: [50, 10, 25], step: [0, 0], blunt: 1.5 }, ''],
  ['폭 방향으로만 긴 구멍', { at: 'face', hole: [60, 10, 27], tenon: [50, 10, 25], step: [15, 4] }, 'groove · 나 50×10×25 여유 10/0/2'],
];
describe('573차: 네모난 장부와 장부 구멍의 맞춤', () => {
  it.each(CASES)('%s', (_, spec, want) => {
    expect(say(made(scene(tenonParts(spec, FLAT)))).join()).toBe(want);
  });
  it('장부 둘이 난 판은 저마다, 구멍 없이 닿기만 한 판은 전과 같다', () => {
    const post = carved([500, 90, 36], [[100, 40, 11, 150, 50, 36], [200, 40, 11, 251, 50, 36]]);
    // 폭 170의 판의 끝에 폭 50의 장부 둘(10 떨어진 자리와 110 떨어진 자리)
    const rail = carved([325, 170, 18], [[300, 0, 0, 325, 10, 18], [300, 60, 0, 325, 110, 18], [300, 160, 0, 325, 170, 18], [300, 0, 0, 325, 170, 4], [300, 0, 14, 325, 170, 18]]);
    const onto = (z: number): number[] => [0, 1, 0, 0, 0, -1, -1, 0, 0, 90 / 25.4, 54 / 25.4, (336 + z) / 25.4, 1];
    expect(say(made(scene([['가', post, FLAT.concat(1)], ['나', rail, onto(0)]])))).toEqual(['groove · 나 50×10×25 여유 0/0/0 · 나 50×10×25 여유 1/0/0']);
    const plain = carved([300, 170, 18], []);
    expect(say(made(scene([['가', post, FLAT.concat(1)], ['나', plain, onto(0)]])))).toEqual(['edge']);
  });
  it('무작위로 놓은 장부와 구멍에서 적은 여유와 겹침이 답과 같다', () => {
    let seed = 57302;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const bad: string[] = [];
    const tally: Record<string, number> = {};
    for (let k = 0; k < 60; k++) {
      const c = tenonCase(roll);
      const l = made(scene(c.parts), k % 2 ? mfcOf : vffOf);
      const last = c.tags[c.tags.length - 1]!;
      // 끝을 깎은 장부가 두꺼우면 판으로 보지 않는다
      const why = l.rows.length === 2 ? last : `판이 아님(${last})`;
      tally[why] = (tally[why] ?? 0) + 1;
      const diff = tenonDiff(l.joins ?? [], l.rows, c.want, c.slack);
      if (diff) bad.push(`${k} ${c.tags.join()} ${diff}`);
    }
    expect(bad).toEqual([]);
    expect(tally).toEqual({ 여유: 5, '꼭 맞음': 6, '들어가지 않음': 26, 겹침: 13, '덜 들어감': 4, '끼운 것이 아님': 1, '끝을 깎음': 2, '판이 아님(끝을 깎음)': 3 });
  });
});
