/**
 * 606차: 현장에 보낼 묶음의 셈(src/app/loads.ts). 답은 지은 크기와 무게에서 손셈한다. 화면과 종이, 작업장의 「실었음」은 tests/app/loadview606.test.ts, 무작위로 견준 것은 README의 606차
 */
import { describe, expect, it } from 'vitest';
import { freshRules, type Load, type LoadPart, type LoadRules, type LoadWorld, mergeLoads, packLoads, planLoads, readLoads, readRules, type SavedLoad, signOf } from '../src/app/loads';

const run = <T,>(g: Generator<void, T>): T => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
let n = 0;
const part = (no: number, unit: number, size: number[], kg: number | null = 5): LoadPart => ({ key: `k${n++}`, no, unit, size, kg });
const many = (count: number, ...x: Parameters<typeof part>): LoadPart[] => Array.from({ length: count }, () => part(...x));
const world = (parts: LoadPart[], more: Partial<LoadWorld> = {}): LoadWorld => ({ parts, goods: [], units: [{ no: 1, size: [600, 560, 720] }, { no: 2, size: [800, 560, 720] }], sizes: new Map(), per: 1, ...more });
const plan = (w: LoadWorld, r: Partial<LoadRules> = {}, had: readonly Load[] = [], same = true): Load[] => run(planLoads(w, { ...freshRules(), ...r }, had, same));
/** 번호, 갈래, 가구, 부품의 수, 철물의 수 */
const said = (l: readonly Load[]): string[] => l.map((x) => `${x.no} ${x.kind} ${x.unit} ${x.parts.length} ${x.goods.reduce((s, [, c]) => s + c, 0)}${x.on ? ' 실음' : ''}${x.out ? ' 이름표' : ''}`);

describe('606차: 현장에 보낼 묶음', () => {
  it('조립한 가구는 그 철물과 함께 하나, 걸친 상판과 따로 고른 것은 저마다, 남은 철물은 상자 하나다. 하나라도 무게를 모르면 비운다', () => {
    const w = world([...many(2, 1, 1, [720, 560, 18]), part(2, 1, [700, 590, 5], 12), part(3, 2, [900, 560, 18], null), part(4, 0, [1400, 600, 30], 17.14)], { goods: [{ key: 'aaaaaaaa', unit: 1, n: 4 }, { key: 'aaaaaaaa', unit: 0, n: 2 }, { key: 'bbbbbbbb', unit: 2, n: 1 }], sizes: new Map([['bbbbbbbb', [500, 400, 200]]]) });
    const l = plan(w, { solo: ['p2', 'gbbbbbbbb'], kg: 12, size: [800, 0, 0] });
    expect(said(l)).toEqual(['1 whole 1 2 4', '2 whole 2 1 0', '3 flat 0 1 0', '4 solo 1 1 0', '5 solo 2 0 1', '6 goods -1 0 2']);
    expect(l.map((x) => [x.size, x.kg, x.over])).toEqual([[[600, 560, 720], 10, {}], [[800, 560, 720], null, {}], [[1400, 600, 30], 17.14, { kg: true, size: true }], [[700, 590, 5], 12, {}], [[500, 400, 200], null, {}], [null, null, {}]]);
    // 가구 하나만 부품으로
    expect(said(plan(w, { other: [1] }))).toEqual(['1 flat 1 3 0', '2 whole 2 1 1', '3 flat 0 1 0', '4 goods -1 0 6']);
  });
  it('부품은 눕혀 쌓는다: 같은 두께는 한 층에 나란히, 길이가 남으면 이어 놓고, 무게와 크기의 한계에서 가른다. 비슷한 크기끼리는 긴 것과 짧은 것을 섞지 않는다', () => {
    const parts = [...many(3, 1, 1, [800, 500, 18], 6), ...many(4, 2, 1, [400, 250, 18], 1), part(3, 1, [780, 480, 6], 2)];
    const [one, ...none] = plan(world(parts), { how: 'unit' });
    // 큰 판 셋(18씩)과, 400 × 250 넷이 한 층, 얇은 판
    expect([none.length, one!.size, one!.kg, one!.parts.slice(0, 3)]).toEqual([0, [800, 500, 78], 24, parts.slice(0, 3).map((x) => x.key)]);
    // 12.0 kg까지: 6 + 6, 6 + 1 × 4 + 2
    expect(plan(world(parts), { how: 'unit', kg: 12 }).map((x) => [x.parts.length, x.kg, x.size])).toEqual([[2, 12, [800, 500, 36]], [6, 12, [800, 500, 42]]]);
    // 가장 짧은 쪽이 30 mm까지: 18 + 6. 폭은 가장 넓은 판까지라 작은 판도 저마다다
    expect(plan(world(parts), { how: 'unit', size: [0, 0, 30] }).map((x) => x.size![2])).toEqual([24, 18, 18, 18, 18, 18, 18]);
    // 비슷한 것끼리는 가구를 가리지 않는다. 2,400 × 80 걸레받이는 홀로
    const l = plan(world([...parts, part(4, 2, [2400, 80, 18]), part(1, 2, [800, 500, 18], 6)]), { how: 'size' });
    expect([said(l), l[1]!.size]).toEqual([['1 flat -1 1 0', '2 flat -1 5 0', '3 flat -1 4 0'], [800, 500, 78]]);
  });
  it('실은 묶음은 설계를 고쳐도 그대로다. 달라진 가구의 것만 다시 싸고 번호는 쓰던 것부터, 빈 번호는 남기지 않는다', () => {
    const [a, b] = [many(3, 1, 1, [720, 560, 18]), many(2, 2, 2, [900, 560, 18])];
    const goods = [{ key: 'aaaaaaaa', unit: 1, n: 2 }, { key: 'aaaaaaaa', unit: 0, n: 3 }];
    const first = plan(world([...a, ...b, part(9, 0, [1400, 600, 30])], { goods }));
    expect(said(first)).toEqual(['1 whole 1 3 2', '2 whole 2 2 0', '3 flat 0 1 0', '4 goods -1 0 3']);
    const had = first.map((x): Load => ({ ...x, out: true, ...(x.no === 1 || x.no === 4 ? { on: true } : {}) }));
    // 실은 가구 1에 선반을 더하고, 가구 2의 판 하나를 빼고, 상판은 그대로
    const w = world([...a, part(3, 1, [560, 500, 18]), b[0]!, ...[...first[2]!.parts].map((key) => ({ ...part(9, 0, [1400, 600, 30]), key }))], { goods });
    const next = plan(w, {}, had.map((x) => (x.no === 2 ? { ...x, parts: x.parts.slice(0, 1), gone: [[2, 1]] } : x)));
    expect(said(next)).toEqual(['1 whole 1 3 2 실음 이름표', '2 whole 2 1 0', '3 flat 0 1 0 이름표', '4 goods -1 0 3 실음 이름표', '5 flat 1 1 0']);
    // 상판이 없어지면 3번이 비지만, 싣지 않은 뒤의 것이 그 번호를 쓴다
    expect(said(plan(world(w.parts.slice(0, 5), { goods }), {}, next))).toEqual(['1 whole 1 3 2 실음 이름표', '2 whole 2 1 0', '3 flat 1 1 0', '4 goods -1 0 3 실음 이름표']);
    // 가르는 법을 고치면 부품으로 싼 것은 다시 싼다. 조립한 것과 실은 것은 그대로다
    expect([signOf({ ...freshRules(), kg: 3 }) === signOf(freshRules()), said(plan(w, { kg: 3 }, next, false))]).toEqual([false, ['1 whole 1 3 2 실음 이름표', '2 whole 2 1 0', '3 flat 0 1 0', '4 goods -1 0 3 실음 이름표', '5 flat 1 1 0']]);
  });
  it('적은 것은 그대로 읽고 꼴이 다르면 모두 버린다. 두 기기에서 실은 것은 같은 묶음일 때만 모은다', () => {
    const spots = [{ no: 3, at: '12', path: '0123abcd', own: '89abcdef', unit: 2 }];
    const one = (no: number, more: Partial<SavedLoad> = {}): SavedLoad => ({ no, kind: 'whole', unit: 2, spots, goods: [['aaaaaaaa', 2]], size: [600, 560.5, 720], kg: 12.345, ...more });
    const rec = { sign: signOf(freshRules()), loads: [one(1, { on: true, gone: [[4, 1]] }), one(2, { kind: 'goods', unit: -1, spots: [], size: null, kg: null, out: true })] };
    expect(readLoads(JSON.parse(JSON.stringify(packLoads(rec))))).toEqual(rec);
    expect([readLoads(packLoads({ ...rec, loads: [one(1), one(1)] })), readLoads([rec.sign, [[1, 9]]]), readLoads(null), readRules(['whole', [1, -2], ['p3', 'x'], 0, [0, 0, 0]]), readRules(['toString', [], [], 0, [0, 0, 0]])]).toEqual([null, null, null, { ...freshRules(), other: [1], solo: ['p3'] }, null]);
    const theirs = { ...rec, loads: [one(1), { ...rec.loads[1]!, on: true as const }] };
    expect(mergeLoads(rec, theirs)).toEqual({ load: { ...rec, loads: rec.loads.map((x) => ({ ...x, on: true })) }, other: false });
    const apart = { ...rec, loads: [one(7, { on: true })] };
    expect([mergeLoads(rec, apart), mergeLoads({ ...rec, loads: [one(5)] }, apart), mergeLoads(undefined, apart)]).toEqual([{ load: rec, other: true }, { load: apart, other: false }, { load: apart, other: false }]);
  });
});
