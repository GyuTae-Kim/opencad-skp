/**
 * 622차: 칠할 면의 넓이(src/convert/coats.ts)와 도료의 셈(src/app/paintjob.ts), 사이에 끼운 공정(src/app/leadjob.ts). 답은 상자의 치수에서 손으로 낸 것이다. SKP로 적고 읽은 무작위 판과 견준 것은 README가 말한다. 화면은 tests/app/paintview622.test.ts
 */
import { describe, expect, it } from 'vitest';
import { type LeadPart, type LeadSite, type Shop, slotsOf, tasksOf } from '../src/app/leadjob';
import { doneOf, doneWith } from '../src/app/leadneeds';
import { editLead, freshBook, freshRule, loadLead, resetLead } from '../src/app/leadstore';
import { neededOf, roundsOf } from '../src/app/paintjob';
import { editPaints, loadPaints, packPaint, PAINT_KEY, readPaint, resetPaints } from '../src/app/paintstore';
import { type CoatPiece, coatsOf } from '../src/convert/coats';
import { boxTris, run } from './sizeents';

const LAY = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
/** 상자. flat: 위(z)가 앞면인 판, 아니면 자세를 모르는 것 */
const box = (b: readonly [number, number, number, number, number, number], flat = true): CoatPiece => ({ tris: boxTris(b), lay: flat ? [b[0], b[1], b[5], ...LAY.slice(3)] : null });
const sums = (l: readonly CoatPiece[]) => run(coatsOf(l)).map((c) => c.sums.map((x) => [Math.round(x.area), Math.round(x.hid)]));

describe('622차: 칠할 면', () => {
  it('앞과 뒤, 둘레를 따로 재고 다른 판이 붙은 몫을 뺀다. 둘이 함께 가린 자리는 한 번이고, 얇은 테이프의 바깥 면은 붙은 것이 아니다', () => {
    const board = box([0, 0, 0, 400, 300, 18]);
    // 위에 0.5 mm 판을 놓고 그 위에 같은 자리로 기둥을, 옆에는 0.5 mm 테이프를 붙인다
    const got = sums([board, box([100, 100, 18, 200, 200, 18.5]), box([100, 100, 18.5, 200, 200, 300], false), box([-0.5, 0, 0, 0, 300, 18], false)]);
    expect(got[0]).toEqual([[120000, 10000], [120000, 0], [2 * 700 * 18, 300 * 18], [0, 0]]);
    expect(got[1]!.slice(0, 2)).toEqual([[10000, 10000], [10000, 10000]]);
    // 테이프: 안쪽만 붙었다
    expect(got[3]).toEqual([[0, 0], [0, 0], [2 * (300 * 18 + 300 * 0.5 + 18 * 0.5), 5400], [0, 0]]);
  });
  it('1 mm 안의 틈은 붙은 것이고 그보다 넓으면 아니다. 나란히 선 문짝의 앞면은 한 평면이어도 가리지 않는다', () => {
    const over = (gap: number) => sums([box([0, 0, 0, 400, 300, 18]), box([0, 0, 18 + gap, 18, 300, 300], false)])[0]![0]![1];
    expect([0, 0.9, 1.2, -0.5].map(over)).toEqual([5400, 5400, 0, 5400]);
    expect(sums([box([0, 0, 0, 400, 300, 18]), box([400, 0, 0, 800, 300, 18])])).toEqual([[[120000, 0], [120000, 0], [25200, 5400], [0, 0]], [[120000, 0], [120000, 0], [25200, 5400], [0, 0]]]);
  });
  it('어느 쪽으로 그린 면인지는 보지 않는다. 가려진 데는 도면의 자리로 나온다', () => {
    const turned = box([0, 0, 0, 400, 300, 18]);
    for (let k = 0; k < turned.tris.length; k += 18) for (let c = 0; c < 3; c++) [turned.tris[k + c], turned.tris[k + 3 + c]] = [turned.tris[k + 3 + c]!, turned.tris[k + c]!];
    const [coat] = run(coatsOf([turned, box([100, 50, 18, 150, 80, 90], false)]));
    const at = coat!.marks.flatMap((m) => m.p);
    expect([coat!.sums.map((x) => Math.round(x.hid)), [0, 1].map((c) => [Math.min(...at.map((q) => q[c]!)), Math.max(...at.map((q) => q[c]!))].map(Math.round)), new Set(coat!.marks.map((m) => m.side))]).toEqual([[1500, 0, 0, 0], [[100, 150], [50, 80]], new Set([0])]);
  });
});

describe('622차: 도료의 셈', () => {
  it('버리는 몫은 통에서 나간 것 가운데의 몫이라 나누고, 통은 올려서 센다. 넣지 않은 값이 있으면 셈하지 않는다', () => {
    const paint = { name: '', coats: 2, cover: 10, loss: 20, can: 0.5 };
    expect(neededOf(4e6, paint)).toEqual({ litres: 1, cans: 2 });
    expect(neededOf(4.01e6, paint).cans).toBe(3);
    expect([neededOf(4e6, { ...paint, loss: null }), neededOf(4e6, { ...paint, can: null }), neededOf(4e6, { ...paint, coats: null }).litres]).toEqual([{ litres: null, cans: null }, { litres: 1, cans: null }, null]);
  });
  it('한 번에 놓을 자리로 나눈다. 큰 것은 세지 않고, 그보다 적을 수 없는 횟수를 함께 준다', () => {
    expect([roundsOf([6, 5, 4, 3, 2], 10), roundsOf([6, 6, 6], 10), roundsOf([12, 3], 10), roundsOf([5, 5, 4, 3, 3], 10)]).toEqual([{ n: 2, least: 2, over: 0 }, { n: 3, least: 3, over: 0 }, { n: 1, least: 1, over: 1 }, { n: 2, least: 2, over: 0 }]);
  });
  it('적었다 읽어도 같고, 모르는 값과 이 앱보다 새 판이 적은 것은 읽지 않는다', () => {
    resetPaints();
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) } as unknown as Storage;
    expect(editPaints(storage, (b) => { b.paints.push({ name: '상도', coats: 2, cover: 11.5, loss: 0, can: 4 }); b.room = 3e6; })).toBe(true);
    expect(loadPaints(storage)).toEqual({ paints: [{ name: '상도', coats: 2, cover: 11.5, loss: 0, can: 4 }], room: 3e6 });
    map.set(PAINT_KEY, JSON.stringify({ v: 1, l: [['하도', 0, -1, 100, 'x'], 3], r: 0 }));
    expect(loadPaints(storage)).toEqual({ paints: [{ name: '하도', coats: null, cover: null, loss: null, can: null }], room: null });
    map.set(PAINT_KEY, '{"v":2,"l":[]}');
    expect([editPaints(storage, (b) => { b.room = 1; }), map.get(PAINT_KEY)]).toEqual([false, '{"v":2,"l":[]}']);
    resetPaints();
    const kept = { mats: ['', '0123abcd'], unit: 2, faces: 7, glue: true, rows: [['0123abcd', 3]] as [string, number][] };
    expect([readPaint(JSON.parse(JSON.stringify(packPaint(kept)))), readPaint([[], null, 7, 0, []]), readPaint('x'), readPaint([['', 'zz'], -1, 99, 0, [['0123abcd', 16]]])]).toEqual([kept, null, null, { mats: [''], unit: null, faces: 0, glue: false, rows: [] }]);
  });
});

describe('622차: 사이에 끼운 공정', () => {
  const shop = (o: Partial<Shop> = {}): Shop => { const s = freshBook().shop; for (const k of ['cut', 'edge', 'drill', 'build', 'pack', 'put'] as const) s.steps[k].rates.part = s.steps[k].rates.unit = 10; return { ...s, ...o }; };
  const paint = (o: object = {}) => ({ ...freshRule(), id: 'x1', name: '칠하기', after: 'drill' as const, times: 2, paint: true, rates: { m2: 10 }, wait: 4, ...o });
  const part = (o: Partial<LeadPart> = {}): LeadPart => ({ unit: 0, edge: 0, run: 0, holes: 1, done: 0, ...o });
  const plan = (parts: LeadPart[], s: Shop) => { const { tasks, lack } = tasksOf([{ parts, units: 1 } as LeadSite], s); const slots = slotsOf(s); return { lack, tasks: tasks.filter((x) => x.step >= 0).map((x) => `${slots[x.step]!.key} ${x.secs / 60}`) }; };
  it('조립 앞이면 칠할 부품마다, 뒤집어 칠하면 한 번을 앞뒤로 나눠 두 번이다. 조립 뒤면 가구마다 하나다', () => {
    const parts = [part({ area: 2e6, flip: true }), part({ area: 1e6 }), part()];
    expect(plan(parts, shop({ added: [paint()] })).tasks).toEqual(['cut 10', 'drill 10', 'x1 10', 'x1 10', 'x1 10', 'x1 10', 'cut 10', 'drill 10', 'x1 10', 'x1 10', 'cut 10', 'drill 10', 'build 40', 'pack 40', 'put 10']);
    expect(plan(parts, shop({ added: [paint({ after: 'build' })] })).tasks).toEqual(['cut 10', 'drill 10', 'cut 10', 'drill 10', 'cut 10', 'drill 10', 'build 40', 'x1 30', 'x1 30', 'pack 40', 'put 10']);
    // 시간을 넣지 않았으면 무엇이 없는지 말하고, 칠할 것이 없으면 없는 공정이다
    expect([plan(parts, shop({ added: [paint({ rates: {} })] })).lack, plan([part()], shop({ added: [paint({ rates: {} })] })).lack]).toEqual([[{ why: 'rate', step: 'x1' }], []]);
  });
  it('작업장에 이름이 같은 단계를 표시했거나 뒤의 공정을 했으면 한 것이다. 기억하고 되읽는다', () => {
    const added = [paint({ id: 'x1', after: 'edge', name: '사포질' }), paint({ id: 'x2' })];
    const extra = [{ id: 4 as const, name: '칠하기' }];
    // 4번 단계(비트 3): 칠하기까지 했으니 엣지 · 구멍과 앞에 끼운 사포질도 한 것이다
    expect([doneWith(doneOf(0b1001, extra), 0b1001, extra, added), doneWith(doneOf(1), 1, extra, added), doneWith(doneOf(0b111), 0b111, [], added)]).toEqual([0b11000111, 1, 0b11001111]);
    resetLead();
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) } as unknown as Storage;
    editLead(storage, (b) => { b.shop.added = [paint({ seats: 2 })]; });
    expect(loadLead(storage).shop.added).toEqual([paint({ seats: 2 })]);
    resetLead();
  });
});
