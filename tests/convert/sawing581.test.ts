/**
 * 581차: 비스듬히 자른 두 끝을 읽는 것(src/convert/bars.ts barMiters)과, 맞대어 놓고 가진 토막부터 쓰는 배치(src/convert/sawing.ts · lengths.ts). 582차: 살 수 있는 길이가 여럿일 때 어느 길이를 몇 개 사는가. 583차: 길이가 하나여도 가장 짧은 줄로 놓는다
 * 곧은 각재만의 셈은 tests/convert/bars579.test.ts, 화면 · CSV · 인쇄는 tests/app/sawing581.test.ts가 본다
 */
import { expect, it, describe } from 'vitest';
import type { PlateMiters, PlateRow } from '../../src/app/protocol';
import { type BarLot, barLots, lengthsOf } from '../../src/convert/lengths';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { moved, scene } from '../mateents';
import { board, carved, I, type P2, T } from '../plateents';
import { best, lessThan, sawCase, type SawCase, sawFaults, type SawRow, scoreOf } from '../sawents';
import { type Ents, vffOf } from '../twowriters';

const MATS = [{ name: '참나무', rgb: [190, 140, 90] }, { name: '흰색', rgb: [240, 240, 240] }] as [{ name: string; rgb: [number, number, number] }, { name: string; rgb: [number, number, number] }];
const rowOf = (e: Ents): PlateRow => {
  const s = skpToScene(vffOf(scene([['부재', e, T(I)]], { materials: MATS })), { name: 'm.skp', outline: true, extras: true, smooth: true });
  const { rows } = sceneToPlates(s, 'm.skp', { ...openingScope(s), plates: { label: '{0}', bar: '{0}', guess: true } }).plates as { rows: PlateRow[] };
  expect(rows.map((r) => !!r.bar)).toEqual([true]);
  return rows[0]!;
};
/** 두 끝에서 위쪽이 a · b만큼 짧은 부재 */
const mitred = (L: number, w: number, h: number, a = w, b = w): Ents => board([[0, 0], [L, 0], [L - b, w], [a, w]] as P2[], h, []);
// 면의 차례: 둘레의 넷(아래 · 오른쪽 끝 · 위 · 왼쪽 끝)과 앞뒤
const painted = (e: Ents, mat: (face: number) => number | undefined): Ents => ({ ...e, faces: e.faces!.map((f, i) => { const m = mat(i); return m === undefined ? f : { ...f, mat: m }; }) });
/** 턱을 낸 액자 몰딩: 단면을 밀고 두 끝을 45°로 */
const molding = (L: number): Ents => moved(board([[0, 0], [25, 0], [25, 12], [19, 12], [19, 20], [0, 20]] as P2[], L, []), ([y, z, x]) => [x < L / 2 ? y : L - y, y, z]);
const top = (by: number): { short: 2; by: number } => ({ short: 2, by });

describe('581차 비스듬히 자른 두 끝', () => {
  const CASES: [string, Ents, PlateMiters | undefined][] = [
    ['곧게만 자른 것에는 없다', carved([600, 40, 30], []), undefined],
    ['액자: 두 끝의 위쪽이 폭만큼 짧다', mitred(640, 25, 20), { ends: [[top(25)], [top(25)]] }],
    ['선반 받침: 오른쪽만', mitred(500, 40, 40, 0), { ends: [[], [top(40)]] }],
    ['두 끝의 각이 다른 지붕(45 · 30)', mitred(900, 40, 40, 40, 40 * Math.tan(Math.PI / 6)), { ends: [[top(40)], [top(23.094)]] }],
    ['가새: 두 끝이 나란하다', board([[0, 0], [660, 0], [700, 40], [40, 40]] as P2[], 40, []), { ends: [[top(40)], [{ short: 3, by: 40 }]] }],
    ['두께 쪽으로 기운 거울 틀', moved(carved([600, 30, 25], []), ([x, y, z]) => [x < 300 ? z : 600 - z, y, z]), { ends: [[{ short: 4, by: 25 }], [{ short: 4, by: 25 }]] }],
    ['한 끝이 두 쪽으로 기운 다리', moved(carved([700, 40, 40], []), ([x, y, z]) => [x < 350 ? (6 * y) / 40 + (6 * z) / 40 : x, y, z]), { ends: [[{ short: 2, by: 6 }, { short: 5, by: 6 }], []], fixed: 'both' }],
    ['턱이 끝까지 이어진 몰딩', molding(640), { ends: [[top(25)], [top(25)]], fixed: 'run' }],
    ['모두 한 재질', painted(mitred(640, 25, 20), () => 0), { ends: [[top(25)], [top(25)]] }],
    ['끝만 칠하지 않음', painted(mitred(640, 25, 20), (i) => (i === 1 || i === 3 ? undefined : 0)), { ends: [[top(25)], [top(25)]] }],
    ['끝만 다른 재질', painted(mitred(640, 25, 20), (i) => (i === 1 || i === 3 ? 1 : 0)), { ends: [[top(25)], [top(25)]] }],
    ['앞뒤 가운데 한 면만 다른 재질', painted(mitred(640, 25, 20), (i) => (i === 4 ? 1 : 0)), { ends: [[top(25)], [top(25)]], fixed: 'sides' }],
    ['위아래 가운데 한 면만 다른 재질', painted(mitred(640, 25, 20), (i) => (i === 0 ? 1 : 0)), { ends: [[top(25)], [top(25)]], fixed: 'sides' }],
  ];
  it.each(CASES)('%s', (_, e, want) => {
    const { miters } = rowOf(e);
    // 한 끝이 두 쪽으로 기울면 어느 쪽을 먼저 적든 같다
    expect(miters && { ...miters, ends: miters.ends.map((l) => [...l].sort((a, b) => a.short - b.short)) }).toEqual(want);
  });
});

const bar = (size: SawRow['size'], count: number, ends?: PlateMiters['ends'], fixed?: PlateMiters['fixed']): SawRow => ({ bar: true, size, mats: [], count, ...(ends ? { miters: { ends, ...(fixed ? { fixed } : {}) } } : {}) });
const lotOf = (rows: SawRow[], stock = 3600, kerf = 4, scraps: { long: number; n: number }[] = []): BarLot => {
  const l = barLots(rows, stock, kerf, undefined, () => scraps);
  expect(l).toHaveLength(1);
  return l[0]!;
};
const near = (v: number): unknown => expect.closeTo(v, 2);
/** 45°의 톱날 4 mm는 길이로 5.657 mm */
const K = 4 * Math.SQRT2;

describe('581차 맞대어 놓기', () => {
  it('액자 하나(640 둘 · 440 둘, 폭 25): 톱질 한 번이 두 끝이 되어 이웃마다 25 − 5.657이 줄고, 위아래가 번갈아 놓인다', () => {
    const lot = lotOf([bar([640, 25, 20], 2, [[top(25)], [top(25)]]), bar([440, 25, 20], 2, [[top(25)], [top(25)]])]);
    const [x] = lot.stocks;
    expect([lot.count, lot.sure, lot.stocks.length]).toEqual([1, true, 1]);
    const order = x!.order!;
    expect(order.map((c) => c.row)).toEqual(expect.arrayContaining([0, 0, 1, 1]));
    order.forEach((c, i) => i && expect(c.from).toBeCloseTo(order[i - 1]!.to - 25 + K, 3));
    // 끝에서 끝까지 2160 − 3 × (25 − 5.657), 마지막 끝을 자르는 데 5.657
    expect(x!.left).toBeCloseTo(3600 - (2160 - 3 * (25 - K)) - K, 3);
    const flip = order[0]!.ends[0][0]!.to;
    expect(order.map((c) => c.ends.map(([e]) => e!.to))).toEqual([0, 1, 2, 3].map((i) => Array(2).fill(i % 2 ? 2 - flip : flip)));
  });
  it('한쪽만 비스듬한 것은 비스듬한 끝끼리, 남는 쪽은 곧게. 각이 다르면 작은 쪽만큼만 겹치고, 두꺼운 톱날로 뗀다', () => {
    const one = lotOf([bar([500, 40, 40], 2, [[], [top(40)]])]).stocks[0]!;
    expect([one.order!.map((c) => c.ends.map((e) => e.length)), one.left]).toEqual([[[0, 1], [1, 0]], near(3600 - (1000 - 40 + K) - 4)]);
    const by30 = 40 * Math.tan(Math.PI / 6);
    // 45°는 45°끼리 맞대고 30°가 두 끝에 남는다
    const roof = lotOf([bar([900, 40, 40], 2, [[top(40)], [top(by30)]])]).stocks[0]!;
    expect(roof.left).toBeCloseTo(3600 - (1800 - 40 + K) - 4 / Math.cos(Math.PI / 6), 3);
    // 45°와 30°를 맞대면 30°만큼 겹치고, 그 사이의 쐐기는 버린다
    const mix = lotOf([bar([500, 40, 40], 1, [[], [top(40)]]), bar([400, 40, 40], 1, [[], [top(by30)]])]).stocks[0]!;
    expect(mix.left).toBeCloseTo(3600 - (900 - by30 + K) - 4, 3);
  });
  it('기운 쪽: 네모 단면은 폭으로 기운 것과 두께로 기운 것을 맞대지 않고, 정사각이면 돌려서 맞댄다', () => {
    const rows = (T: number): SawRow[] => [bar([500, 40, T], 1, [[], [top(40)]]), bar([400, 40, T], 1, [[], [{ short: 4, by: T }]])];
    expect(lotOf(rows(30)).stocks[0]!.left).toBeCloseTo(3600 - (900 + 4) - K, 3);
    expect(lotOf(rows(40)).stocks[0]!.left).toBeCloseTo(3600 - (900 - 40 + K) - 4, 3);
    // 폭이 작은 각재의 폭과 두께는 원재에서 뒤바뀐 것이다: 같은 단면의 큰 변으로 기운 둘
    expect(lotOf([bar([500, 40, 30], 1, [[], [top(40)]]), bar([400, 30, 40], 1, [[], [{ short: 4, by: 40 }]])]).stocks[0]!.left).toBeCloseTo(3600 - (900 - 40 + K) - 4, 3);
  });
  it('뒤집어도 되는지 모르는 것은 전처럼 가장 긴 데의 길이로 세고 놓인 쪽 그대로 두되, 톱날은 길이로 잰 만큼 뺀다', () => {
    for (const fixed of ['sides', 'run', 'both'] as const) {
      const [x] = lotOf([bar([640, 25, 20], 2, [[top(25)], [top(25)]], fixed)]).stocks;
      expect([x!.left, x!.order!.map((c) => c.from)]).toEqual([near(3600 - 1280 - 2 * K), [0, near(640 + K)]]);
      if (fixed !== 'both') expect(x!.order!.map((c) => c.ends.map(([e]) => e!.to))).toEqual([[0, 0], [0, 0]]);
    }
  });
  it('맞대면 원재가 준다: 가장 긴 데로 세면 셋이 드는 것이 둘에', () => {
    const rows = [bar([600, 90, 20], 12, [[top(90)], [top(90)]])];
    expect(lotOf(rows).count).toBe(2);
    expect(lotOf(rows.map((r) => ({ ...r, miters: undefined }))).count).toBe(3);
  });
});

describe('581차 가진 토막', () => {
  const legs = [bar([720, 60, 60], 4), bar([1100, 60, 60], 2)];
  it('토막을 적지 않으면 전과 같은 답이고 새 칸도 없다', () => {
    const plain = barLots(legs, 3600, 4);
    expect(barLots(legs, 3600, 4, undefined, () => [])).toEqual(plain);
    expect(barLots(legs, 3600, 4, undefined, () => [{ long: 900, n: 0 }])).toEqual(plain);
    expect([Object.keys(plain[0]!), Object.keys(plain[0]!.stocks[0]!)]).toEqual([['size', 'mats', 'stocks', 'count', 'parts', 'long', 'sure', 'over'], ['cuts', 'times', 'left']]);
  });
  it('토막부터 자르고 모자란 만큼만 새 원재: 1500 둘에 다리 넷, 남은 보 둘은 새 원재 하나에. 700은 쓸 데가 없다', () => {
    const lot = lotOf(legs, 3600, 4, [{ long: 1500, n: 2 }, { long: 700, n: 1 }]);
    expect(lot).toEqual({
      size: [60, 60], mats: [], count: 1, parts: 6, long: 4 * 720 + 2 * 1100, sure: true, over: [],
      scraps: { used: 2, rest: [{ long: 700, n: 1 }], all: true },
      stocks: [{ cuts: [{ row: 0, n: 2 }], times: 2, left: 52, scrap: 1500 }, { cuts: [{ row: 1, n: 2 }], times: 1, left: 1392 }],
    });
  });
  it('고르는 차례: 새 원재의 수가 먼저이고, 그다음은 새 원재에서 쓰는 길이, 그다음은 짧은 토막이다', () => {
    // 토막 1450에 1100을 넣든 720 둘을 넣든 새 원재는 둘이다: 새 원재에서 덜 쓰는 720 둘을
    const lot = lotOf(legs, 3600, 4, [{ long: 1450, n: 1 }]);
    expect([lot.count, lot.stocks[0]!.cuts]).toEqual([2, [{ row: 0, n: 2 }]]);
    // 토막 1810을 가장 많이 채우는 것은 1000 + 800이지만, 그러면 2796 · 2596 · 1700에 새 원재가 저마다 하나씩 든다: 1700 하나만 넣으면 둘로
    const few = lotOf([2796, 2596, 1700, 1000, 800].map((long) => bar([long, 40, 40], 1)), 3600, 4, [{ long: 1810, n: 1 }]);
    expect([few.count, few.stocks.map((x) => x.cuts.map((c) => c.row))]).toEqual([2, [[2], [0, 4], [1, 3]]]);
    // 같은 부재 하나를 어느 토막에서 잘라도 되면 짧은 토막을 쓴다
    expect(lotOf([bar([500, 40, 40], 1)], 3600, 4, [{ long: 900, n: 1 }, { long: 520, n: 1 }]).stocks).toEqual([{ cuts: [{ row: 0, n: 1 }], times: 1, left: 16, scrap: 520 }]);
  });
  it('원재보다 긴 부재도 더 긴 토막에는 들고, 아무 데도 들지 않으면 원재보다 긴 것이다', () => {
    const lot = lotOf([bar([4000, 40, 40], 2)], 3600, 4, [{ long: 4100, n: 1 }]);
    expect([lot.count, lot.scraps!.used, lot.stocks.map((x) => [x.scrap, x.left]), lot.over]).toEqual([0, 1, [[4100, 96]], [{ row: 0, n: 1 }]]);
  });
  it('비스듬한 끝은 토막에서도 맞댄다', () => {
    // 640 + 440 − (25 − 5.657) = 1060.66
    const rows = [bar([640, 25, 20], 1, [[top(25)], [top(25)]]), bar([440, 25, 20], 1, [[top(25)], [top(25)]])];
    expect(lotOf(rows, 3600, 4, [{ long: 1061, n: 1 }])).toMatchObject({ count: 0, scraps: { used: 1 } });
    expect(lotOf(rows, 3600, 4, [{ long: 1060, n: 1 }]).count).toBe(1);
  });
});

describe('582차 살 수 있는 길이가 여럿', () => {
  const cut = (long: number, n: number): SawRow => bar([long, 40, 40], n);
  /** 새 원재마다 [길이, 자를 것, 개수, 남는 길이]와, 사는 길이의 합 · 새 원재의 수 · 더 줄일 수 없는가 */
  const buys = (rows: SawRow[], lengths: number[], scraps: { long: number; n: number }[] = []): unknown[] => {
    const [lot] = barLots(rows, () => lengths, 4, undefined, () => scraps);
    expect(sawFaults({ rows, stock: lengths[lengths.length - 1]!, lengths, kerf: 4, scraps, section: [40, 40] }, lot!)).toEqual([]);
    return [lot!.stocks.map((x) => [x.long ?? `토막 ${x.scrap}`, x.cuts.map((c) => `${c.row}×${c.n}`).join(), x.times, x.left]), lot!.buy!.long, lot!.count, lot!.sure];
  };
  it('사는 길이의 합을 가장 먼저 줄인다: 짧은 것 둘이 긴 것 하나보다 나을 때와 그 반대, 섞을 때', () => {
    // 1100 둘: 1200 × 2 = 2400 < 3600
    expect(buys([cut(1100, 2)], [1200, 3600])).toEqual([[[1200, '0×1', 2, 96]], 2400, 2, true]);
    // 700 셋(2108): 2400 하나 < 1200 셋
    expect(buys([cut(700, 3)], [1200, 2400])).toEqual([[[2400, '0×3', 1, 288]], 2400, 1, true]);
    // 다리 720 넷과 보 1100 둘(모두 5100): 3600 둘은 7200, 섞으면 6000
    expect(buys([cut(720, 4), cut(1100, 2)], [2400, 3600])).toEqual([[[3600, '0×4', 1, 704], [2400, '1×2', 1, 192]], 6000, 2, true]);
  });
  it('합이 같으면 원재의 수가 적은 쪽, 그것도 같으면 남는 것이 한 원재에 길게 모이는 쪽', () => {
    // 1150 여섯: 2400 셋(둘씩)과 3600 둘(셋씩)이 모두 7200
    expect(buys([cut(1150, 6)], [2400, 3600])).toEqual([[[3600, '0×3', 2, 138]], 7200, 2, true]);
    // 300을 1900 옆에 두면 1800 쪽이 596 남고, 1800 옆에 두면 496뿐이다
    expect(buys([cut(1900, 1), cut(1800, 1), cut(300, 1)], [2400, 3000])).toEqual([expect.arrayContaining([[2400, '0×1,2×1', 1, 192], [2400, '1×1', 1, 596]]), 4800, 2, true]);
  });
  it('어느 길이에도 들지 않는 것은 원재보다 긴 것이고, 짧은 길이에만 들지 않는 것은 긴 것에서 자른다', () => {
    const rows = [cut(3700, 1), cut(3000, 1), cut(500, 1)];
    expect(barLots(rows, () => [2400, 3600], 4)[0]).toMatchObject({ over: [{ row: 0, n: 1 }], count: 1, stocks: [{ long: 3600, left: 92 }] });
  });
  it('가진 토막부터 쓰고 모자란 만큼만 산다', () => {
    expect(buys([cut(720, 4), cut(1100, 2)], [2400, 3600], [{ long: 1500, n: 2 }])).toEqual([[['토막 1500', '0×2', 2, 52], [2400, '1×2', 1, 192]], 2400, 1, true]);
  });
  it('비스듬한 끝은 어느 길이에서든 맞댄다: 640과 440을 맞대면 1060.7이라 1061 하나에 들고, 1060이면 둘이 든다', () => {
    const rows = [bar([640, 25, 20], 1, [[top(25)], [top(25)]]), bar([440, 25, 20], 1, [[top(25)], [top(25)]])];
    expect([1061, 1060].map((v) => barLots(rows, () => [v, 3600], 4)[0]!.buy!.long)).toEqual([1061, 2120]);
  });
  it('같은 길이는 하나로 세고, 하나뿐이면 길이 하나의 답에 산 길이만 붙는다. 묶음마다 다른 길이도 된다', () => {
    expect(lengthsOf([3600, 2400, 2400.004, 3600])).toEqual([2400, 3600]);
    const rows = [cut(720, 4), cut(1100, 2), bar([900, 60, 40], 3)];
    const plain = barLots(rows, 3600, 4);
    const same = barLots(rows, () => [3600, 3600], 4);
    expect(same.map(({ buy: _, ...x }) => ({ ...x, stocks: x.stocks.map(({ long: __, ...o }) => o) }))).toEqual(plain);
    expect(same.map((x) => x.buy)).toEqual([{ from: [3600], long: 3600, all: true }, { from: [3600], long: 7200, all: true }]);
    expect(barLots(rows, ([row]) => (row === 2 ? [1000] : [2400, 3600]), 4).map((x) => [x.size[0], x.buy!.from, x.buy!.long])).toEqual([[60, [1000], 3000], [40, [2400, 3600], 6000]]);
  });
});

/** 씨마다 한 벌씩: 배치가 틀리지 않고, 모든 배치를 해 본 것보다 새 원재를 더 쓰지 않는다 */
function tried(from: number, n: number, opts: Parameters<typeof sawCase>[1]): { bad: string[]; seen: Record<string, number> } {
  const [bad, seen]: [string[], Record<string, number>] = [[], {}];
  const add = (k: string): void => void (seen[k] = (seen[k] ?? 0) + 1);
  for (let t = from; t < from + n; t++) {
    let seed = 7919 * (t + 1) + 13;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) roll();
    const c: SawCase = sawCase(roll, opts);
    const [lot] = barLots(c.rows, c.lengths ? () => c.lengths! : c.stock, c.kerf, undefined, () => c.scraps);
    bad.push(...sawFaults(c, lot!).map((s) => `${t}: ${s}`));
    const [own, ideal] = [scoreOf(c, lot!), best(c)];
    if (lessThan(own, ideal) || lessThan(ideal, own)) bad.push(`${t}: 앱 ${own.map((v) => v.toFixed(2))} · 모두 해 본 답 ${ideal.map((v) => v.toFixed(2))}`);
    if (!lot!.sure) add('어림');
    if (c.lengths) {
      const longs = new Set(lot!.stocks.flatMap((x) => x.long ?? []));
      if (longs.size > 1) add('길이를 섞음');
      if (longs.size && !longs.has(c.stock)) add('가장 긴 것을 쓰지 않음');
      if (!lot!.buy!.all) add('다 보지 않음');
    }
    if (lot!.stocks.some((x) => (x.order?.length ?? 0) > 1)) add('차례 있음');
    if (c.rows.some((r) => r.miters?.fixed)) add('돌리지 못함');
    if (c.rows.some((r) => r.miters && r.miters.ends[0].length !== r.miters.ends[1].length)) add('한쪽만 비스듬');
    if (lot!.scraps?.used) add('토막을 씀');
    if (lot!.over.length) add('원재보다 김');
  }
  return { bad, seen };
}
it('무작위 60벌(부재 일곱까지): 모든 차례 · 자세 · 나누기를 해 본 답과 같다', () => {
  const { bad, seen } = tried(0, 60, {});
  expect(bad).toEqual([]);
  expect(seen).toEqual({ '차례 있음': 52, '돌리지 못함': 18, '한쪽만 비스듬': 44, '원재보다 김': 13 });
});
it('무작위 40벌에 가진 토막을 더해도 같다', () => {
  const { bad, seen } = tried(500, 40, { most: 6, scraps: true });
  expect(bad).toEqual([]);
  expect(seen).toEqual({ '차례 있음': 23, '돌리지 못함': 13, '한쪽만 비스듬': 18, '원재보다 김': 7, '토막을 씀': 37 });
});
it('582차: 살 수 있는 길이가 여럿인 무작위 40벌도 모든 길이 · 차례 · 나누기를 해 본 답과 같다', () => {
  const [a, b] = [tried(900, 24, { most: 6, lengths: true }), tried(2100, 16, { most: 5, lengths: true, scraps: true })];
  expect([a.bad, b.bad]).toEqual([[], []]);
  expect([a.seen, b.seen]).toEqual([
    { '길이를 섞음': 4, '가장 긴 것을 쓰지 않음': 13, '차례 있음': 22, '돌리지 못함': 10, '한쪽만 비스듬': 17, '원재보다 김': 4 },
    { '길이를 섞음': 2, '가장 긴 것을 쓰지 않음': 9, '차례 있음': 7, '돌리지 못함': 2, '한쪽만 비스듬': 9, '원재보다 김': 1, '토막을 씀': 14 },
  ]);
});
it('582차: 부재가 많은 묶음도 틀린 데가 없고, 그 가운데 어느 길이 하나로 산 것보다 길게 사지 않는다', () => {
  const rows = Array.from({ length: 18 }, (_, i): SawRow => bar([260 + 71 * i, 40, 40], 1 + (i % 3), i % 2 ? [[top(40)], []] : undefined));
  const [scraps, lengths] = [[{ long: 900, n: 2 }], [2100, 2700, 3600]];
  const [lot] = barLots(rows, () => lengths, 4, undefined, () => scraps);
  expect(sawFaults({ rows, stock: 3600, lengths, kerf: 4, scraps, section: [40, 40] }, lot!)).toEqual([]);
  expect([lot!.over, lot!.buy!.all]).toEqual([[], false]);
  const alone = lengths.map((v) => barLots(rows, v, 4, undefined, () => scraps)[0]!.count * v);
  expect(lot!.buy!.long).toBeLessThanOrEqual(alone.reduce((m, v) => Math.min(m, v), Infinity));
});
it('부재가 많아도 빠지거나 겹치지 않고, 가장 긴 데로만 센 것보다 원재를 더 쓰지 않는다', () => {
  const rows = Array.from({ length: 24 }, (_, i): SawRow => bar([300 + 53 * i, 40, 40], 1 + (i % 4), [[top([40, 23.094, 16.569][i % 3]!)], i % 5 ? [top(40)] : []]));
  const scraps = [{ long: 900, n: 3 }, { long: 1700, n: 1 }];
  const lot = lotOf(rows, 3600, 4, scraps);
  expect(sawFaults({ rows, stock: 3600, kerf: 4, scraps, section: [40, 40] }, lot)).toEqual([]);
  expect([lot.parts, lot.scraps!.all]).toEqual([rows.reduce((s, r) => s + r.count, 0), false]);
  expect(lot.count).toBeLessThanOrEqual(lotOf(rows.map((r) => ({ ...r, miters: undefined })), 3600, 4, scraps).count);
});
describe('583차 원재의 길이가 하나인 묶음도 가장 짧은 줄로', () => {
  /** 짧은 쪽들과 그만큼 짧은 것 */
  const cut = (...l: [short: 2 | 3 | 4 | 5, by: number][]): PlateMiters['ends'][0] => l.map(([short, by]) => ({ short, by }));
  const checked = (rows: SawRow[], stock: number, kerf: number): BarLot => {
    const [w, h] = [1, 2].map((k) => rows[0]!.size[k]!).sort((a, b) => b - a) as [number, number];
    const [lot] = barLots(rows, stock, kerf);
    const c: SawCase = { rows, stock, kerf, scraps: [], section: [w, h] };
    expect(sawFaults(c, lot!)).toEqual([]);
    if (rows.reduce((s, r) => s + r.count, 0) < 9) {
      const [own, ideal] = [scoreOf(c, lot!), best(c)];
      expect([lessThan(own, ideal), lessThan(ideal, own)]).toEqual([false, false]);
    }
    return lot!;
  };
  /** 원재마다 마지막 부재의 오른쪽 끝 */
  const ends = (lot: BarLot): number[] => lot.stocks.map((x) => x.order!.at(-1)!.to);
  it('어림한 차례로는 원재 하나에 들지 않아 하나를 더 세고도 더 줄일 수 없다고 하던 것', () => {
    // 많이 기운 90 mm 끝끼리 먼저 짝지으면 810.5, 가장 짧은 줄은 790.5다
    const lot = checked([bar([324, 90, 20], 2, [cut([2, 90]), cut([5, 20])]), bar([252.5, 90, 20], 1, [[], cut([3, 90])])], 791, 0);
    expect([lot.count, lot.sure, ends(lot)]).toEqual([1, true, [near(790.5)]]);
  });
  it('셈한 길이와 놓은 줄이 달라 원재보다 길게 놓던 것', () => {
    const five = checked([bar([215, 45, 30], 1, [[], cut([4, 12.426])]), bar([415, 45, 30], 2, [cut([3, 18.64]), []]), bar([384.5, 45, 30], 1, [cut([2, 45]), cut([5, 12.426])])], 1417.43, 6);
    const three = checked([bar([358.5, 45, 30], 1, [[], cut([3, 25.981])]), bar([764, 45, 30], 2, [cut([4, 17.321]), cut([3, 25.981])])], 1843.2, 0);
    expect([five, three].map((l) => [l.count, ends(l)])).toEqual([[1, [near(1417.42)]], [1, [near(1843.198)]]]);
  });
  it('표를 지을 수 없을 만큼 갈래가 많아도 원재보다 길게 놓지 않는다', () => {
    const rows = [bar([587, 60, 40], 1, [cut([3, 60]), cut([3, 60])], 'sides'), bar([269, 40, 60], 1, [cut([5, 60]), []]), bar([475.5, 60, 40], 2, [cut([2, 60]), cut([4, 40])])];
    const many = Array.from({ length: 14 }, (_, i) => bar([1699.73, 60, 40], 1, [cut([2, 1 + i]), cut([2, 1.5 + i])]));
    expect([checked(rows, 1719.73, 3).count, checked([...rows, ...many], 1719.73, 3).count]).toEqual([1, 15]);
  });
  it('원재도 쓰는 길이도 줄지 않으면 전의 배치 그대로다', () => {
    const lot = checked([bar([640, 25, 20], 2, [cut([2, 25]), cut([2, 25])]), bar([440, 25, 20], 2, [cut([2, 25]), cut([2, 25])])], 2200, 3);
    expect([ends(lot), lot.stocks[0]!.order!.map((o) => o.row)]).toEqual([[near(2160 - 3 * 25 + 9 * Math.SQRT2)], [1, 0, 0, 1]]);
  });
});

describe('583차 돌리지 못하는 가새', () => {
  /** 놓인 그대로 두 끝이 나란하다: 왼쪽 끝은 위쪽이, 오른쪽 끝은 아래쪽이 짧다 */
  const brace = (long: number, n: number, right = 40, fixed: PlateMiters['fixed'] = 'run'): SawRow => bar([long, 40, 40], n, [[top(40)], [{ short: 3, by: right }]], fixed);
  it('같은 부재끼리는 돌리지 않고 이어 맞댄다: 셋이면 40 − 5.657씩 두 번 줄고, 모두 같은 쪽으로 놓인다', () => {
    const [x] = lotOf([brace(700, 3)]).stocks;
    expect([x!.left, x!.order!.map((c) => [c.from, c.ends.map(([e]) => e!.to)])]).toEqual([near(3600 - (2100 - 2 * (40 - K)) - K), [0, 1, 2].map((i) => [near(i * (700 - 40 + K)), [0, 2]])]);
    // 두 끝의 각이 다르면 작은 쪽만큼만
    expect(lotOf([brace(700, 2, 23.094, 'sides')]).stocks[0]!.left).toBeCloseTo(3600 - (1400 - 23.094 + K) - 4 / Math.cos(Math.PI / 6), 3);
  });
  it('다른 부재와는 맞대지 않고, 나란하지 않거나 한 끝이 두 쪽으로 기운 것은 전처럼 가장 긴 데로 센다', () => {
    expect(lotOf([brace(700, 1), brace(500, 1)]).stocks[0]!.left).toBeCloseTo(3600 - 1200 - 2 * K, 3);
    expect(lotOf([bar([700, 40, 40], 2, [[top(40)], [top(40)]], 'run')]).stocks[0]!.left).toBeCloseTo(3600 - 1400 - 2 * K, 3);
    expect(lotOf([bar([700, 40, 40], 2, [[top(6), { short: 5, by: 6 }], [{ short: 3, by: 6 }]], 'both')]).stocks[0]!.order![1]!.from).toBeGreaterThan(700);
  });
  it('맞대면 원재가 준다: 가장 긴 데로 세면 셋이 드는 것이 둘에', () => {
    const rows = [bar([600, 90, 20], 12, [[top(90)], [{ short: 3, by: 90 }]], 'run')];
    expect([lotOf(rows).count, lotOf(rows).sure]).toEqual([2, true]);
  });
  it('무작위 40벌: 모든 차례 · 자세 · 나누기를 해 본 답과 같다', () => {
    const { bad, seen } = tried(3000, 40, { most: 6, braces: true });
    expect(bad).toEqual([]);
    expect(seen['돌리지 못함']).toBeGreaterThan(25);
  });
});
