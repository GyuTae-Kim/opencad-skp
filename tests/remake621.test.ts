/**
 * 621차: 부품 하나만 다시 만드는 셈(src/app/remakejob.ts)과 그 기록(shopmarks.ts). 답은 창고의 표에서 손으로 낸 것이다. 화면은 tests/app/remakeview621.test.ts
 */
import { describe, expect, it } from 'vitest';
import { boardsFor, extrasOf, fitsOf, type OneBase, redoAt, relaid, seatOne } from '../src/app/remakejob';
import { mergeMarks, mergeRedo, packDone, type Pieces, readDone, type Redo, settledRedo, voided } from '../src/app/shopmarks';
import { barRests } from '../src/app/laidbars';
import { sheetMark } from '../src/app/nestview';
import { emptyStock, ensure, record, type Stock } from '../src/app/stock';

const BOARD = { length: 2440, width: 1220, kerf: 4, trim: 10 };
const base = (o: Partial<OneBase> = {}): OneBase => ({ lot: 'A', thick: 18, mats: ['흰색'], size: [700, 300], turn: false, board: BOARD, typed: [], laid: null, rests: [], ...o });
const put = (stock: Stock, size: [number, number], n = 1, name = '흰색', dims = 18): number => { const { id } = ensure(stock, { kind: 'board', name, dims: [dims], size, off: true }); record(stock, { day: '2026-12-01', why: 'count', site: '', lines: [[id, n]] }); return id; };
const need = { kind: 'board' as const, name: '흰색', dims: [18], mark: 'm' };
const pieces: Pieces = { rows: [{ no: 7, count: 2 }], id: (_, k) => ({ at: `a${k}`, path: `0000000${k}`, own: '' }), unit: () => 3 };
const said = (b: OneBase, stock: Stock): string[] => fitsOf(boardsFor(b, { stock, site: '한강', need }, 'mm').boards, b.size, b.turn, 'mm').map(({ board, seat }) => `${board.from} ${board.length}×${board.width}×${board.n}${seat.turned ? ' 돌림' : ''}`);
const redo = (o: Partial<Redo> = {}): Redo => ({ at: 'a0', path: '00000000', no: 7, nth: 1, why: 0, day: '2026-12-27', t: 100, sheet: 4, from: 1, ...o });

describe('621차: 어느 판에서 다시 켜나', () => {
  it('넓이가 가장 작은 것부터이고 새 원판은 끝이다. 여유를 빼고 딱 맞아 남는 것이 없는 토막도 든다. 결을 지키면 돌려야 드는 것은 뺀다', () => {
    const stock = emptyStock();
    for (const size of [[1500, 800], [720, 320], [719, 320], [320, 720], [900, 340]] as [number, number][]) put(stock, size);
    expect(said(base(), stock)).toEqual(['book 720×320×1', 'book 900×340×1', 'book 1500×800×1', 'new 2440×1220×1']);
    // 돌려도 되면 더 크게 남는 쪽으로 놓는다: 1500 × 800에서 바로 놓으면 1480 × 476이, 돌리면 1176 × 780이 남는다
    expect(said(base({ turn: true }), stock)).toEqual(['book 720×320×1', 'book 320×720×1 돌림', 'book 900×340×1', 'book 1500×800×1 돌림', 'new 2440×1220×1 돌림']);
    expect(said(base({ turn: 'cross' }), stock)).toEqual(['book 320×720×1 돌림', 'book 1500×800×1 돌림', 'new 2440×1220×1 돌림']);
  });
  it('두께나 이름이 다른 것, 다른 데 쓰기로 한 것은 빼고 몇 장인지 말한다. 장부에서 이미 뺀 장은 두 번 빼지 않는다', () => {
    const stock = emptyStock();
    put(stock, [800, 400], 2, '흰색', 15);
    put(stock, [800, 400], 1, '흰색 무광');
    put(stock, [800, 400], 1, '흰색', 18.05);
    const id = put(stock, [1000, 500], 3);
    stock.holds.set('다른 집', new Map([[id, 1]]));
    const sheet = (no: number) => ({ no, lot: 'A', thick: 18, board: BOARD, scrap: { length: 1000, width: 500 }, spots: [], cuts: [], rest: [] });
    const laid = { sheets: [sheet(1), sheet(2)] };
    record(stock, { day: '2026-12-02', why: 'cut', site: '한강', lines: [[id, -1]], no: 2, mark: `board|${sheetMark(2, [1000, 500], [])}` });
    const got = boardsFor(base({ laid }), { stock, site: '한강', need }, 'mm');
    // 셋 가운데 하나는 켜서 뺐고, 하나는 1번 장에, 하나는 다른 집에 쓴다
    expect([got.boards.map((x) => [x.from, x.length, x.n]), got.passed]).toEqual([[['book', 800, 1], ['book', 1000, 0], ['new', 2440, 1]], { thick: 2, spoken: 2, tight: 0, small: 0 }]);
  });
  it('켜는 법 넷 가운데 다시 쓸 토막이 가장 크게 남는 것을 쓴다. 톱날 폭만큼 떨어진다', () => {
    const seat = seatOne([700, 300], true, { length: 1220, width: 820, kerf: 4, trim: 10 }, 'mm')!;
    // 돌려 세로로 먼저 켜면 896 × 800이, 바로 놓고 가로로 먼저 켜면 1200 × 496이 남는다
    expect([seat.turned, seat.rest.map((r) => r.slice(2)).sort((a, b) => b[0]! * b[1]! - a[0]! * a[1]!)[0], seat.spare]).toEqual([true, [896, 800], 896 * 800]);
  });
  it('새 자리는 굳은 장으로 들고 앞의 자리는 못 쓰는 자리가 된다. 자르던 원판에 남은 네모면 그 장에 놓는다', () => {
    const old = { no: 3, lot: 'A', thick: 18, board: BOARD, spots: [{ at: 'a0', path: '', own: '', no: 7, unit: 3, x: 10, y: 10, dx: 700, dy: 300 }], cuts: [], rest: [[800, 10, 900, 600]] as [number, number, number, number][] };
    const b = base({ laid: { sheets: [old], out: ['a0', 'z'] }, rests: [{ no: 3, rest: 0, length: 900, width: 600, kerf: 4, over: false }] });
    const fits = fitsOf(boardsFor(b, null, 'mm').boards, b.size, b.turn, 'mm');
    const [desk, fresh] = fits.map((f) => relaid(b, f, [{ row: 0, nth: 0 }], pieces));
    expect([desk!.no, desk!.laid.sheets.map((x) => x.spots.map((s) => [s.gone ?? '', s.x, s.y])), desk!.laid.sheets[0]!.rest, desk!.laid.out]).toEqual([3, [[['bad', 10, 10], ['', 800, 10]]], [[1504, 10, 196, 300], [800, 314, 900, 296]], ['z']]);
    expect([fresh!.no, fresh!.laid.sheets.map((x) => [x.no, x.hand ?? '', x.spots.map((s) => [s.gone ?? '', s.x, s.dx])])]).toEqual([4, [[3, '', [['bad', 10, 700]]], [4, 'on', [['', 10, 700]]]]]);
  });
});

describe('622차: 각재와 설계가 바뀌어 남은 부품', () => {
  const bar = (o: Partial<OneBase> = {}): OneBase => ({ lot: 'B', thick: 45, mats: ['미송'], size: [700, 0], turn: false, board: { length: 3600, width: 0, kerf: 4, trim: 0 }, bar: { ends: [[], []], side: 30 }, typed: [], laid: null, rests: [], ...o });
  const needs = { kind: 'bar' as const, name: '미송', dims: [45, 30], mark: 'b' };
  const stick = (stock: Stock, long: number, n = 1, dims = [45, 30]): number => { const { id } = ensure(stock, { kind: 'bar', name: '미송', dims, size: [long], off: true }); record(stock, { day: '2026-12-01', why: 'count', site: '', lines: [[id, n]] }); return id; };
  it('각재는 드는 토막 가운데 가장 짧은 것부터다. 길이가 꼭 맞으면 톱날 폭이 없어도 든다. 단면이 다르거나 배치에 든 것은 뺀다', () => {
    const stock = emptyStock();
    for (const long of [1500, 700, 699, 2400]) stick(stock, long);
    stick(stock, 900, 2, [45, 45]);
    const laid = { sheets: [], bars: [{ no: 2, lot: 'B', thick: 45, board: { length: 2400, width: 30, kerf: 4, trim: 0 }, scrap: { length: 2400, width: 0 }, spots: [], cuts: [], rest: [] }] };
    const { boards, passed } = boardsFor(bar({ laid }), { stock, site: '한강', need: needs }, 'mm');
    const fits = fitsOf(boards, [700, 0], false, 'mm');
    expect([fits.map(({ board: b, seat }) => [b.from, b.length, seat.spare]), passed]).toEqual([[['book', 700, 0], ['book', 1500, 796], ['new', 3600, 2896]], { thick: 2, spoken: 1, tight: 0, small: 1 }]);
  });
  it('각재의 새 자리는 배치의 원재 쪽에 굳은 원재로 들고 원판은 그대로다. 자르던 원재에 남은 데면 톱날 폭 뒤에 놓는다', () => {
    const sheets = [{ no: 1, lot: 'A', thick: 18, board: BOARD, spots: [], cuts: [], rest: [] }];
    const old = { no: 5, lot: 'B', thick: 45, board: { length: 3600, width: 30, kerf: 4, trim: 0 }, spots: [{ at: 'a0', path: '', own: '', no: 7, unit: 3, x: 0, y: 0, dx: 700, dy: 0 }], cuts: [], rest: [] };
    const b = bar({ laid: { sheets, bars: [old], barsOut: ['a0', 'z'] }, rests: [{ no: 5, rest: 0, x: 704, length: 2896, width: 0, kerf: 4, over: false }] });
    const [desk, fresh] = fitsOf(boardsFor(b, null, 'mm').boards, b.size, b.turn, 'mm').map((f) => relaid(b, f, [{ row: 0, nth: 0 }], pieces));
    expect([desk!.no, desk!.laid.bars!.map((x) => x.spots.map((s) => [s.gone ?? '', s.x, s.dx])), desk!.laid.barsOut, desk!.laid.sheets]).toEqual([5, [[['bad', 0, 700], ['', 704, 700]]], ['z'], sheets]);
    expect([fresh!.no, fresh!.laid.bars!.map((x) => [x.no, x.hand ?? '', x.board.length, x.spots.map((s) => [s.gone ?? '', s.x])])]).toEqual([6, [[5, '', 3600, [['bad', 0]]], [6, 'on', 3600, [['', 0]]]]]);
    expect(barRests({ ...old, spots: [...old.spots, { ...old.spots[0]!, x: 1500, dx: 500 }, { ...old.spots[0]!, x: 2100, dx: 700, gone: 'free' }] })).toEqual([[704, 792], [2004, 92], [2804, 796]]);
  });
  it('남은 부품은 성한 네모에만 앉히고 여유를 빼지 않는다. 몇 번의 것인지 배치에 적어 다시 고르지 않게 한다', () => {
    const part = { no: 12, unit: 2, size: [900, 500, 18], room: [100, 0, 760, 500] as const, tape: 0, n: 2, spoken: 1 };
    const b = base({ parts: [part], size: [760, 300] });
    const { boards, passed } = boardsFor(b, null, 'mm');
    const [fit] = fitsOf(boards, b.size, b.turn, 'mm');
    const { laid } = relaid(b, fit!, [{ row: 0, nth: 1 }], pieces);
    expect([fit!.board.from, passed.spoken, laid.sheets.map((x) => [x.scrap, x.from, x.spots.map((s) => [s.at, s.x, s.y]), x.rest])]).toEqual(['part', 1, [[{ length: 900, width: 500, room: [100, 0, 760, 500] }, { no: 12, unit: 2 }, [['a1', 100, 0]], [[100, 304, 760, 196]]]]]);
    // 왼쪽 끝에서 오른쪽 끝까지 켜는 줄까지: 성한 네모의 두 옆과 부품의 위
    expect(laid.sheets[0]!.cuts).toEqual([[96, 0, 96, 500], [860, 0, 860, 500], [100, 300, 860, 300]]);
  });
});

describe('621차: 다시 만든 기록', () => {
  it('622차: 한쪽에서 뺀 기록은 합쳐도 되살아나지 않는다. 그 뒤에 되돌렸으면 남고, 고친 파일로 이어 자리를 비운 것도 같은 기록이다', () => {
    const [a, b] = [redo(), redo({ t: 200, nth: 2, at: 'a1', path: '00000001' })];
    const both = { redo: [a, b] };
    const less = settledRedo(both, { redo: [b] }, 300);
    expect(less).toEqual({ redo: [b], unredo: [{ t: 100, no: 7, nth: 1, off: 300 }] });
    for (const got of [mergeRedo(less, both), mergeRedo(both, less), mergeRedo({ redo: [{ ...a, at: '' }, b] }, less)]) expect(got).toEqual(less);
    const back = settledRedo(less, both, 300);
    expect([back, mergeRedo(less, back), mergeRedo(back, less)]).toEqual([{ redo: [{ ...a, back: 301 }, b] }, { redo: [{ ...a, back: 301 }, b] }, { redo: [{ ...a, back: 301 }, b] }]);
    // 되돌린 것을 다시 뺀다
    expect(mergeRedo(back, settledRedo(back, {}, 290)).redo).toBeUndefined();
    // 만들자마자 같은 때에 되돌린 것도 뺀 것이다
    expect(mergeRedo({ redo: [a] }, settledRedo({ redo: [a] }, {}, 100))).toEqual({ unredo: [{ t: 100, no: 7, nth: 1, off: 100 }] });
    const file = JSON.parse(JSON.stringify(packDone({ list: [], ...back, unredo: less.unredo! }))) as unknown;
    expect([readDone(file)!.redo, readDone(file)!.unredo]).toEqual([back.redo, less.unredo]);
  });
  it('적었다 읽어도 그대로이고 못 읽을 줄은 버린다. 두 기기의 것은 한 번씩만 모은다. 고친 파일에서는 GUID의 길로 찾는다', () => {
    const l = [redo({ goods: [['abc', 2]] }), redo({ t: 200, nth: 2, at: 'a1', path: '00000001', why: 3 })];
    const file = JSON.parse(JSON.stringify(packDone({ list: [], redo: l }))) as { r: unknown[] };
    expect(readDone(file)!.redo).toEqual(l);
    expect(readDone({ ...file, r: [...file.r, ['a', '', 7, 1, 9, '2026-12-27', 1, 1, 1, []], ['a', '', 7, 1, 1, '어제', 1, 1, 1, []], 3] })!.redo).toEqual(l);
    expect(mergeRedo({ redo: [l[1]!] }, { redo: [l[0]!, l[1]!] }).redo!.map((x) => x.t)).toEqual([100, 200]);
    expect(redoAt([redo({ at: '' }), redo({ at: '', path: '0000000f' })], pieces)).toEqual([{ row: 0, nth: 0 }, null]);
  });
  it('다른 기기에서 앞의 판에 한 표시는 합쳐도 새 판에 붙지 않는다. 다시 만든 뒤에 한 표시는 남는다', () => {
    const when = (l: ReturnType<typeof voided>) => new Map(l.map((x) => [x.at, x.t]));
    const theirs = { of: new Map([['a0', 7]]), when: new Map([['a0', [50, 60, 70]]]) };
    const mine = { of: new Map<string, number>(), when: when(voided(undefined, [{ at: 'a0', path: '' }], 100)) };
    expect([mergeMarks(mine, theirs).of.get('a0'), mergeMarks(theirs, mine).of.get('a0')]).toEqual([undefined, undefined]);
    // 새 판을 자르기만 했다: 앞의 판에 한 가공과 조립은 새 판의 것이 아니다
    const recut = { of: new Map([['a0', 1]]), when: new Map([['a0', [120, -100, -100, -100, -100, -100, -100, -100]]]) };
    expect(mergeMarks(recut, theirs).of.get('a0')).toBe(1);
  });
  it('한 장을 두 번 다시 만들었으면 엣지도 철물도 두 번 든다. 목록에 없는 것은 셈하지 못했다고 한다', () => {
    const list = { unit: 'mm', rows: [{ names: ['판'], size: [700, 300, 18], count: 2, nodes: [], mats: ['흰색'], holes: 0, depths: [], rims: [{ mat: '테이프', len: 1400, all: 2800, spans: [] }] }] } as never;
    const edges = { chosen: new Set(['테이프']), cut: () => null, cutLoops: () => [] };
    const x = extrasOf([redo({ goods: [['g', 2]] }), redo({ t: 200, from: 0, goods: [['g', 1]] }), redo({ t: 300, at: 'z' })], pieces, list, edges);
    expect([[...x.edge], [...x.goods], x.fresh, x.lost]).toEqual([[['테이프', 2800]], [['g', 3]], 1, 1]);
  });
});
