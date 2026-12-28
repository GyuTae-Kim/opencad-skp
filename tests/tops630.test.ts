/**
 * 630차: 가구의 묶음에 든 누운 판 가운데 어느 것이 상판인가(src/app/fittops.ts)와, 크기를 바꾼 가구의 기억(sizestore.ts), 고른 상판의 기억(fitstore.ts). 상자는 손으로 적은 것이고 앞은 −y다. 벽까지 깎인 모양은 tests/app/size630.test.ts와, 저장소에 넣지 않은 자가 본다
 */
import { expect, it } from 'vitest';
import { FIRST_RULES, lastingFit, packFit, readFit } from '../src/app/fitstore';
import { apartTops, topsIn } from '../src/app/fittops';
import type { Thing } from '../src/app/install';
import { type KeptSize, packSize, readSize } from '../src/app/sizestore';
import { mesh } from './boxes';

type B = readonly [name: string, at: readonly [number, number, number], size: readonly [number, number, number]];
const W = 600;
/** 옆판 둘 사이에 밑판 · 선반 · 가로대. 깊이 560(y 0 ~ 560), 높이 720 */
const body: B[] = [['옆', [0, 0, 0], [18, 560, 720]], ['옆', [W - 18, 0, 0], [18, 560, 720]], ['밑', [18, 0, 100], [W - 36, 560, 18]], ['선반', [18, 20, 400], [W - 36, 520, 18]], ['가로대', [18, 0, 702], [W - 36, 100, 18]], ['문', [2, -20, 102], [W - 4, 18, 610]]];
const thing = (l: readonly B[], boards = l.map(() => true)): Thing => ({ key: 'u1', unit: 1, front: [0, -1, 0], parts: l.map(([, at, size], k) => ({ tris: mesh({ boxes: [[...at, at[0] + size[0], at[1] + size[1], at[2] + size[2]]] }), board: boards[k]! })) });
const said = (...more: B[]): string => { const l = [...body, ...more]; return topsIn(thing(l), 0).map((x) => `${l[x.k]![0]} ${x.why ?? '깎음'}`).join(' · '); };
const top: B = ['상판', [0, -20, 720], [W, 580, 30]];

it('밖으로 나온 누운 판은 상판이고, 몸통과 나란하거나 높으면 사람이 고르고, 위나 뒤가 막히면 까닭을 말한다', () => {
  expect([
    ['상판 없음', said()], ['앞으로 나옴', said(top)], ['옆 장까지 덮음', said(['상판', [0, 0, 720], [1800, 560, 30]])],
    ['옆판 사이의 윗판', said(['윗판', [18, 0, 702], [W - 36, 560, 18]])], ['옆판에 덮은 나란한 위판', said(['위판', [0, 0, 720], [W, 560, 18]])],
    ['위에 판이 섬', said(top, ['뒤턱', [0, 540, 750], [W, 18, 100]])], ['뒤에 턱', said(['상판', [0, -20, 720], [W, 480, 30]], ['턱', [0, 470, 0], [W, 90, 800]])],
    ['둘로 나눈 상판', said(['상판', [0, -20, 720], [300, 580, 30]], ['상판', [300, -20, 720], [300, 580, 30]])], ['옆 장 위의 토막', said(top, ['토막', [900, -20, 720], [500, 580, 30]])],
  ]).toEqual([
    ['상판 없음', ''], ['앞으로 나옴', '상판 깎음'], ['옆 장까지 덮음', '상판 깎음'], ['옆판 사이의 윗판', ''], ['옆판에 덮은 나란한 위판', '위판 flush'],
    ['위에 판이 섬', '상판 load'], ['뒤에 턱', '상판 behind'], ['둘로 나눈 상판', '상판 깎음 · 상판 깎음'], ['옆 장 위의 토막', '상판 깎음 · 토막 깎음'],
  ]);
  const tall: B[] = [['옆', [0, 0, 0], [18, 560, 2100]], ['옆', [W - 18, 0, 0], [18, 560, 2100]], ['머리판', [0, -20, 2100], [W, 580, 30]]];
  expect(topsIn(thing(tall), 0)).toEqual([{ k: 2, why: 'high' }]);
});
it('떼어 낸 상판은 놓을 것 하나가 되고, 상판 위의 수전은 가구의 높이가 아니다. 고른 것을 따른다', () => {
  const l = [...body, top, ['수전', [280, 480, 740], [40, 40, 300]] as B];
  const t = thing(l, l.map((x) => x[0] !== '수전'));
  const own = new Map([['u1', l.map((_, k) => 10 + k)]]);
  const run = (pick: [string, boolean][]) => { const g = apartTops([t], own, 0, (i) => `id${i}`, new Map(pick)); let r = g.next(); while (!r.done) r = g.next(); return r.value; };
  const got = run([]);
  expect([got.things.map((x) => [x.key, x.unit, x.parts.length]), got.own.get('u1'), got.own.get('pid16'), got.tops]).toEqual([[['u1', 1, 6], ['pid16', -1, 1]], [10, 11, 12, 13, 14, 15], [16], [{ id: 'id16', unit: 'u1', i: 16, on: true, can: true, why: null }]]);
  const off = run([['id16', false]]);
  expect([off.things[0] === t, off.tops[0]!.on]).toEqual([true, false]);
});
it('기억: 고른 상판과 바꾼 크기를 적고 읽는다. 이 파일에서만 맞는 것은 고친 파일로 잇지 않고, 틀린 값은 버린다', () => {
  const site = { widths: [], corners: [0, 1].map(() => ({ a: 1, b: null, c: null, deep: null, by: null, long: null })), floor: [], ceiling: [], bow: [], things: [] } as never;
  const fit = readFit(JSON.parse(JSON.stringify(packFit({ walls: [{ key: 'u1', name: '', site }], rules: { ...FIRST_RULES }, mat: '', thick: 0, tops: [['0123abcd', false], ['@3/1/0', true]] }))))!;
  expect([fit.tops, lastingFit(fit)!.tops]).toEqual([[['0123abcd', false], ['@3/1/0', true]], [['0123abcd', false]]]);
  const size: KeptSize = { no: 2, to: [700, null, 712.5], split: [{ how: 'one', k: 1 }, { how: 'even' }, { how: 'own', grow: [10, -4] }], parts: { '0 3': 'lo' }, groups: { a: 'mid' }, snap: [4], thick: [['3', 15, 'lo'], ['t18.0', 19, '']] };
  expect(readSize(JSON.parse(JSON.stringify(packSize(size))))).toEqual(size);
  expect([readSize({ n: 1, t: [-1, 'a', 0] }), readSize([]), readSize({ t: [5], s: [['one', -1]], h: [['x', 3]] })]).toEqual([null, null, { no: 0, to: [5, null, null], split: [{ how: 'even' }, { how: 'even' }, { how: 'even' }], parts: {}, groups: {}, snap: [], thick: [] }]);
});
