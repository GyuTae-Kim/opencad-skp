/**
 * 625차: 서랍의 상자가 레일에 맞는지와 레일이 지는 힘의 셈(src/app/railjob.ts · railstore.ts). 화면은 tests/app/railview625.test.ts
 * 답은 손으로 셈한 것이다. 무작위로 지은 서랍 수백 개와 견주는 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import type { Model, Way } from '../src/app/checkjob';
import { matMark } from '../src/app/loadworld';
import type { PlateList } from '../src/app/protocol';
import { alikeOf, type Pulled, railsOf, splitFront, toBuy } from '../src/app/railjob';
import { editRails, freshRails, lastingRails, loadRails, packRails, type Rail, type RailBook, RAIL_KEY, readRails, resetRails } from '../src/app/railstore';
import { frontsOf, sightFor, type Solid } from '../src/convert/clash';
import { G } from '../src/convert/tip';
import { type B, run } from './boxes';
import { boxTris } from './sizeents';

type Row = readonly [name: string, box: B];
const DENSE = 700e-9;
const rail = (long: number, kg: number | null, more: Partial<Rail> = {}): Rail => ({ name: 'A', long, kg, out: long, gap: 13, inner: false, tall: 45, back: 3, ...more });
const RAILS = [rail(400, 30), rail(450, 25), rail(500, 20)];
/** 속 폭 464 · 뒤판까지 494인 장. at: 서랍의 바닥 */
const body = (H = 400): Row[] => [['옆판', [0, 0, 0, 18, 500, H]], ['옆판', [482, 0, 0, 500, 500, H]], ['밑판', [18, 0, 0, 482, 494, 18]], ['윗판', [18, 0, H - 18, 482, 494, H]], ['뒤판', [18, 494, 0, 482, 500, H]]];
/** 두께 15의 통과 밑에 댄 바닥판 9, 덧댄 앞판 18. l · r: 양쪽 틈, deep: 통의 앞뒤, tall: 옆판의 높이 */
const drawer = ({ l = 13, r = 13, deep = 450, tall = 140, z = 60, lid = [5, 495, 20, 380] as readonly number[], out = 0 } = {}): Row[] => {
  const [a, b, y0, y1, top] = [18 + l, 482 - r, 0 - out, deep - out, z + tall];
  return [['통옆', [a, y0, z, a + 15, y1, top]], ['통옆', [b - 15, y0, z, b, y1, top]], ['통앞', [a + 15, y0, z, b - 15, y0 + 15, top]], ['통뒤', [a + 15, y1 - 15, z, b - 15, y1, top]], ['통밑', [a, y0, z - 9, b, y1, z]], ...(lid.length ? [['앞판', [lid[0]!, y0 - 20, lid[2]!, lid[1]!, y0 - 2, lid[3]!]] as Row] : [])];
};
function look(parts: readonly Row[], o: { irons?: readonly (readonly [name: string, box: B, kg: number | null])[]; rails?: readonly Rail[]; book?: Partial<RailBook>; dense?: number | null; goods?: number; way?: Way; group?: readonly (readonly number[])[]; turn?: number } = {}): Pulled[] {
  const irons = o.irons ?? [];
  const lean = (o.turn ?? 0) * (Math.PI / 180);
  const tris = (b: B): Float64Array => { const t = boxTris(b); if (lean) for (let k = 0; k < t.length; k += 3) { const [x, z] = [t[k]!, t[k + 2]!]; t[k] = x * Math.cos(lean) + z * Math.sin(lean); t[k + 2] = z * Math.cos(lean) - x * Math.sin(lean); } return t; };
  const solids: Solid[] = [...parts.map(([, b]): Solid => ({ tris: tris(b), board: true, hard: false })), ...irons.map(([, b]): Solid => ({ tris: tris(b), board: false, hard: true, bits: [tris(b)] }))];
  const at = { right: [1, 0, 0] as [number, number, number], front: [0, -1, 0] as [number, number, number] };
  const ask = { own: parts.map((_, i) => i), hard: irons.map((_, i) => parts.length + i), paths: new Map(parts.map((_, i) => [i, []])), ...at };
  const sight = sightFor(solids, at);
  const fronts = run(frontsOf(sight, ask));
  const model = { solids, aparts: solids.map((_, i) => [i]), irons: new Map(), rooms: solids.map(() => false), units: [{ unit: null, ask, sight, fronts }], doors: fronts.leaves.map((leaf, k) => ({ key: `d${k}`, unit: null, name: [], leaf, tied: false })) } as unknown as Model;
  const list = { rows: parts.map(([, b]) => ({ mats: ['나무'], size: [b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((p, q) => q - p) })) } as unknown as PlateList;
  const e = new Map([[matMark(['나무']), '3000']]);
  return run(railsOf(model, list, { aparts: solids.map((_, i) => ({ row: i < parts.length ? i : -1, nth: 0 })), idOf: (i: number) => `@${i}` } as never, {
    d: new Map([[matMark(['나무']), '700']]), e, x: e, iron: (k) => irons[k - parts.length]![2], way: () => o.way ?? '', goods: () => o.goods ?? null, name: () => null, dense: o.dense === undefined ? 0.5 : o.dense, crossed: () => false, book: { ...freshRails(), rails: [...(o.rails ?? RAILS)], ...o.book },
  }));
}
/** 앞판까지 든 서랍의 무게: 옆 둘 · 앞뒤 둘 · 밑 · 앞판 */
const SELF = (2 * 15 * 450 * 140 + 2 * 408 * 15 * 140 + 438 * 450 * 9 + 490 * 18 * 360) * DENSE;

describe('625차: 서랍과 레일', () => {
  it('상자의 크기와 안치수, 무게, 속 폭과 깊이가 손셈과 같다. 레일의 길이는 앞판이 아니라 장의 앞 끝에서 뒤판까지에서 고르고, 견디는 것을 따로 준다', () => {
    const [x] = look([...body(), ...drawer()]);
    expect([x!.box, x!.room, x!.open, x!.gaps, x!.depth, x!.behind, x!.ajar, x!.drawn, x!.under]).toEqual([[438, 450, 149], [408, 420, 140], 464, [13, 13], 494, 44, 0, null, 'hung']);
    const goods = 408 * 420 * 140 * 0.5e-6;
    expect([x!.self, x!.goods, x!.load]).toEqual([expect.closeTo(SELF, 6), expect.closeTo(goods, 6), expect.closeTo(SELF + goods, 6)]);
    expect([x!.longest?.long, x!.holds?.long, x!.width, x!.spare, x!.flags]).toEqual([450, 450, 438, 0, []]);
    // 두 레일이 반씩 진다. 다 뺐을 때 무게중심이 앞 끝에서 나온 만큼 지렛대가 된다
    const kg = SELF + goods;
    const y = ((2 * 15 * 450 * 140 * 225 + 408 * 15 * 140 * (7.5 + 442.5) + 438 * 450 * 9 * 225 - 490 * 18 * 360 * 11) * DENSE + goods * 225) / kg;
    const over = 450 - y;
    expect(x!.forces).toEqual([expect.closeTo((kg * G) / 2, 4), expect.closeTo((kg * G) / 2, 4)]);
    expect([x!.press!.front, x!.press!.back]).toEqual([expect.closeTo(((kg * G) / 2) * (over + 450) / 450, 4), expect.closeTo(((kg * G) / 2) * over / 450, 4)]);
    // 직접 넣은 무게가 먼저다. 450은 25 kg까지라 400이 견디는 것이다. 서랍의 무게가 들지 않은 표면 물건만 견준다
    const heavy = look([...body(), ...drawer()], { goods: 22 })[0]!;
    expect([heavy.goods, heavy.longest?.long, heavy.holds?.long, heavy.flags]).toEqual([22, 450, 400, ['heavy']]);
    expect(look([...body(), ...drawer()], { goods: 22, book: { gross: false } })[0]!.flags).toEqual([]);
    expect(toBuy([x!, heavy]).map((b) => [b.rail.long, b.sets, b.sure])).toEqual([[450, 1, true], [400, 1, true]]);
  });
  it('627차: 앞판에 붙은 판으로 그린 손잡이도 서랍의 무게에 든다', () => {
    const [x] = look([...body(), ...drawer(), ['손잡이', [170, -50, 180, 330, -20, 192]]]);
    expect([x!.self, x!.bare, x!.d.along.length]).toEqual([expect.closeTo(SELF + 160 * 30 * 12 * DENSE, 6), 0, 1]);
  });
  it('상자가 넓거나 좁은 것, 한쪽으로 쏠린 것, 옆판이 낮은 것을 말하고 봐줄 만큼은 넘어간다. 안쪽에서 재는 레일은 옆판의 두께까지 셈한다', () => {
    const said = (o: Parameters<typeof drawer>[0], more: Parameters<typeof look>[1] = {}): unknown[] => { const [x] = look([...body(), ...drawer(o)], more); return [x!.spare === null ? null : +x!.spare.toFixed(2), x!.flags]; };
    expect([said({ l: 10, r: 10 }), said({ l: 16, r: 13 }), said({ l: 20, r: 6 }), said({ l: 13.5, r: 13 }, { book: { play: 1 } })]).toEqual([[-6, ['wide']], [3, ['narrow']], [0, ['off']], [0.5, []]]);
    expect(said({ tall: 60 }, { rails: [rail(450, 25, { tall: 80 })] })).toEqual([null, ['low']]);
    // 안쪽 폭 464 − 2 × 28 = 408
    expect([said({}, { rails: [rail(450, 25, { gap: 28, inner: true })] }), said({}, { rails: [rail(450, 25, { gap: 26, inner: true })] })]).toEqual([[0, []], [4, ['narrow']]]);
  });
  it('그린 레일은 길이가 맞는 줄과만 견준다: 표에 없는 길이를 사이 값으로 짐작하지 않는다. 들어가는 길이가 없는 것과 뒤가 모자란 것도 말한다', () => {
    const bars = (long: number): readonly (readonly [string, B, number])[] => [['레일', [18, 0, 72, 31, long, 107], 1], ['레일', [469, 0, 72, 482, long, 107], 1]];
    const of = (long: number, o: Parameters<typeof drawer>[0] = {}): unknown[] => { const [x] = look([...body(), ...drawer(o)], { irons: bars(long) }); return [x!.drawn, x!.rail?.long, x!.flags]; };
    expect([of(400), of(425), of(450, { deep: 492 })]).toEqual([[400, 400, []], [425, undefined, ['length']], [450, 450, ['back']]]);
    expect(look([...body(), ...drawer()], { rails: [rail(500, 40)] })[0]!.flags).toEqual(['none']);
    // 넣지 않은 칸은 0이 아니라 견주지 않는 것이다
    const [bare] = look([...body(), ...drawer()], { rails: [rail(450, null, { gap: null, out: null, tall: null, back: null })], dense: null });
    expect([bare!.longest?.long, bare!.width, bare!.load, bare!.forces, bare!.press, bare!.lacks, bare!.flags]).toEqual([450, null, null, null, null, ['goods'], []]);
  });
  it('상자보다 아주 큰 앞판도 서랍의 것이고, 문일 수도 있다고 말한다. 빼 둔 채 그린 서랍은 닫은 자리로 옮겨 본다', () => {
    // 앞판이 상자의 2.2배를 넘으면 문짝으로 보인다: 경첩이 없고 바로 뒤가 서랍 하나면 앞판이다
    const [x] = look([...body(700), ...drawer({ tall: 80, lid: [5, 495, 20, 680] })]);
    expect([x!.guess, x!.front.length, x!.box[2]]).toEqual([true, 1, 89]);
    const [y] = look([...body(), ...drawer({ out: 120 })]);
    expect([y!.ajar, y!.depth, y!.behind, y!.longest?.long]).toEqual([120, 494, 44, 450]);
    // 앞 틀이 옆판보다 20씩 안으로 나오면 상자는 그 사이로 지나야 한다
    const frame: Row[] = [['틀', [0, -20, 0, 38, 0, 400]], ['틀', [462, -20, 0, 500, 0, 400]]];
    const [z] = look([...body(), ...frame, ...drawer({ lid: [] })]);
    expect([z!.open, z!.gaps]).toEqual([424, [-7, -7]]);
  });
  it('기울여 놓은 서랍은 셈하지 않고 그렇게 말한다. 속 칸막이는 바닥판을 받치지 않는다', () => {
    const [x] = look([...body(), ...drawer()], { turn: 4 });
    expect([x!.lacks, x!.flags, x!.open]).toEqual([['tilt'], [], null]);
    const [plain, split] = [look([...body(), ...drawer()])[0]!, look([...body(), ...drawer(), ['칸', [244, 15, 60, 256, 435, 200]]])[0]!];
    expect([split.room, split.sag!.mm / plain.sag!.mm]).toEqual([[408, 420, 140], expect.closeTo(1, 6)]);
    expect(look([...body(), ...drawer()], { book: { least: 1e4 } })[0]!.flags).toEqual(['sag']);
  });
  it('같은 서랍은 끝자리만 달라도 한 줄이다', () => {
    const [a] = look([...body(), ...drawer({ l: 14.05 })]);
    const [b] = look([...body(), ...drawer({ l: 14.0499 })]);
    expect(alikeOf([a!, b!, look([...body(), ...drawer({ l: 15 })])[0]!], () => '').map((x) => x.all.length)).toEqual([2, 1]);
  });
  it('유리를 끼운 앞판은 여러 부품이라도 모두 앞판이고, 옆판을 덮은 통의 앞은 상자의 것이다', () => {
    const at = (l: readonly B[]) => ({ of: (i: number) => { const b = l[i]!; return { lo: [b[0], b[1], b[2]], hi: [b[3], b[4], b[5]] }; } }) as never;
    const tub: B[] = [[0, 0, 0, 15, 400, 100], [385, 0, 0, 400, 400, 100], [15, 385, 0, 385, 400, 100], [0, 0, 0, 400, 400, 9]];
    const glass: B[] = [[-20, -20, -20, 50, 0, 200], [350, -20, -20, 420, 0, 200], [50, -20, -20, 350, 0, 50], [50, -20, 130, 350, 0, 200], [50, -12, 50, 350, -8, 130]];
    const own = (l: readonly B[]): number[] => l.map((_, i) => i);
    expect(splitFront(at([...tub, ...glass]), own([...tub, ...glass])).front.sort()).toEqual([4, 5, 6, 7, 8]);
    const plain: B[] = [...tub, [0, -15, 0, 400, 0, 100]];
    expect(splitFront(at(plain), own(plain)).front).toEqual([]);
  });
});

describe('625차: 레일의 표와 서랍마다의 값의 기억', () => {
  it('읽은 값은 하나씩 확인하고, 새 판이 적은 것은 건드리지 않는다. 파일로 이을 때는 알아볼 수 있는 서랍만 남기고 살 수는 버린다', () => {
    const store = new Map<string, string>();
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } as unknown as Storage;
    resetRails();
    expect(editRails(storage, (b) => { b.rails.push(rail(450, 25, { gap: 0, back: 0 })); b.play = 0.5; b.gross = false; })).toBe(true);
    expect(loadRails(storage)).toEqual({ rails: [rail(450, 25, { gap: 0, back: 0 })], play: 0.5, gross: false, least: null });
    store.set(RAIL_KEY, JSON.stringify({ v: 1, x: 7, r: [['B', -1, 'x', 0, -2, 1, 3e9, 5]], p: -3, s: 0 }));
    expect(loadRails(storage)).toEqual({ rails: [{ name: 'B', long: null, kg: null, out: null, gap: null, inner: true, tall: null, back: 5 }], play: null, gross: true, least: null });
    const newer = JSON.stringify({ v: 2, r: [] });
    store.set(RAIL_KEY, newer);
    expect([editRails(storage, (b) => { b.play = 1; }), store.get(RAIL_KEY)]).toEqual([false, newer]);
    resetRails();
    const kept = { dense: 0.4, pick: '0123abcd', own: [['0123abcd', 0, ''], ['@3/1/0', 12, '0123abcd']] as [string, number | null, string][], buy: [['A', 450, 2]] as [string, number, number][] };
    expect(readRails(JSON.parse(JSON.stringify(packRails(kept))))).toEqual(kept);
    expect(lastingRails(kept)).toEqual({ ...kept, own: [['0123abcd', 0, '']], buy: [] });
    expect([readRails({ d: 0, o: [['x y', 3, ''], ['0123abcd', null, '']], b: [['A', 450, 1.5]] }), readRails([])]).toEqual([null, null]);
  });
});

describe('626차: 뒤판에 딱 닿은 통과 빼 둔 서랍', () => {
  it('뒤판에 딱 닿은 통도 서랍이다: 뒤에 남는 거리가 0이라고 말한다', () => {
    const [x, ...rest] = look([...body(), ...drawer({ deep: 494 })]);
    expect([rest.length, x!.box, x!.behind, x!.flags]).toEqual([0, [438, 494, 149], 0, ['back']]);
    // 옆판에 딱 닿아 있으면 묶음이 있어야 안다(전과 같다). 위가 막힌 상자는 서랍이 아니다
    expect(look([...body(), ...drawer({ deep: 494, l: 0 })]).length).toBe(0);
    expect(look([...body(), ...drawer({ deep: 494 }), ['통덮개', [46, 15, 185, 454, 479, 200]]]).length).toBe(0);
  });
  it('절반 넘게 빼 둔 채 그려도 속 폭과 깊이를 닫은 자리에서 잰다. 몸통에 남은 것이 없으면 서랍으로 보지 않는다', () => {
    const [x] = look([...body(), ...drawer({ out: 400 })]);
    expect([x!.open, x!.gaps, x!.depth, x!.behind, x!.ajar, x!.longest?.long, x!.flags]).toEqual([464, [13, 13], 494, 44, 400, 450, []]);
    expect(look([...body(), ...drawer({ out: 460 })]).length).toBe(0);
  });
});
