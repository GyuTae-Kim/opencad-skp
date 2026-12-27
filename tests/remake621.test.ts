/**
 * 621차: 부품 하나만 다시 만드는 셈(src/app/remakejob.ts)과 그 기록(shopmarks.ts). 답은 창고의 표에서 손으로 낸 것이다. 화면은 tests/app/remakeview621.test.ts
 */
import { describe, expect, it } from 'vitest';
import { boardsFor, extrasOf, fitsOf, type OneBase, redoAt, relaid, seatOne } from '../src/app/remakejob';
import { mergeMarks, mergeRedo, packDone, type Pieces, readDone, type Redo, voided } from '../src/app/shopmarks';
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

describe('621차: 다시 만든 기록', () => {
  it('적었다 읽어도 그대로이고 못 읽을 줄은 버린다. 두 기기의 것은 한 번씩만 모은다. 고친 파일에서는 GUID의 길로 찾는다', () => {
    const l = [redo({ goods: [['abc', 2]] }), redo({ t: 200, nth: 2, at: 'a1', path: '00000001', why: 3 })];
    const file = JSON.parse(JSON.stringify(packDone({ list: [], redo: l }))) as { r: unknown[] };
    expect(readDone(file)!.redo).toEqual(l);
    expect(readDone({ ...file, r: [...file.r, ['a', '', 7, 1, 9, '2026-12-27', 1, 1, 1, []], ['a', '', 7, 1, 1, '어제', 1, 1, 1, []], 3] })!.redo).toEqual(l);
    expect(mergeRedo([l[1]!], [l[0]!, l[1]!]).map((x) => x.t)).toEqual([100, 200]);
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
