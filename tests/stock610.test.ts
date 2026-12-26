/**
 * 610차: 장부와 살 것의 셈(src/app/stock.ts) — 실제로 발주를 잘못하는 일마다 하나씩, 답은 손으로 셌다. 화면은 tests/app/stockview610.test.ts, 모은 현장에서 드는 것은 tests/pool609.test.ts
 */
import { describe, expect, it } from 'vitest';
import { amounts, arrive, buy, countTo, cutOne, dropItem, emptyStock, ensure, enter, freshItem, hold, itemFor, type Kind, link, type Need, packStock, readStock, readStockFile, record, rename, rowsOf, type Stock, stockFile, undo } from '../src/app/stock';

const DAY = '2026-12-26';
const board = (name: string, n: number, o: Partial<Need> = {}): Need => ({ kind: 'board', name, dims: [18], size: [2440, 1220], n, mark: `board|18|${name}`, cost: '', ...o });
const edge = (name: string, mm: number, thick = 0.45): Need => ({ kind: 'edge', name, dims: [thick], size: [], n: mm, mark: `edge|${thick}|${name}`, cost: '' });
const good = (name: string, n: number): Need => ({ kind: 'goods', name, dims: [], size: [], n, mark: `goods|${name}`, cost: '' });
/** 재료와 가진 수 */
const own = (book: Stock, need: Need, n: number, set: Partial<{ pack: number; waste: number }> = {}): number => { const x = itemFor(book, need); Object.assign(x, set); if (n) record(book, { day: DAY, why: 'count', site: '', lines: [[x.id, n]] }); return x.id; };
const units = (book: Stock, needs: Need[], site = '가', pend: Need[] = []): (number | null)[] => rowsOf(book, needs, new Set([site]), pend).map((x) => x.units);
const have = (book: Stock, id: number): number[] => { const { have: a, wait } = amounts(book).get(id)!; return [a, wait]; };

describe('610차: 가진 재료와 살 것', () => {
  it('같은 판인지: 결의 방향, 앞뒤 색, 두께, 이름이 다른 것은 섞지 않는다. 사람이 이은 것과 돌려도 되는 것만 함께 센다', () => {
    const book = emptyStock();
    own(book, board('참나무', 0), 2);
    const turned = board('참나무', 2, { size: [1220, 2440] });
    // 결이 폭 방향인 판은 다른 판이고, 돌려도 되면 같은 판이다
    expect([units(book, [board('참나무', 3)]), units(book, [turned]), units(book, [{ ...turned, turn: true }])]).toEqual([[1], [2], [0]]);
    expect([units(book, [board('참나무', 1, { dims: [18.05] })]), units(book, [board('참나무', 1, { dims: [17.8], mark: 'x' })]), units(book, [board('참나무 / 흰색', 1)])]).toEqual([[0], [1], [1]]);
    // 모형마다 다르게 부른 같은 판은 이으면 한 번만 뺀다: 가진 두 장을 두 줄이 저마다 쓰지 않는다
    const color = board('Color_H05', 2);
    expect(units(book, [board('참나무', 2), color])).toEqual([0, 2]);
    link(book, color, { name: '참나무', dims: [18] });
    expect(rowsOf(book, [board('참나무', 2), color], new Set(['가'])).map((x) => [x.total, x.have, x.units])).toEqual([[4, 2, 2]]);
    // 재질을 칠하지 않은 것은 이름이 없는 재료를 만들지 않는다
    const bare = board('', 1, { mark: 'board|18|~가', bare: true });
    expect([units(book, [bare]), buy(book, { needs: [bare] }, 1, '가', DAY), cutOne(book, bare, bare, [[600, 400]], { site: '가', day: DAY, no: 1, mark: 'm' })?.lines, book.items.length]).toEqual([[1], null, [], 1]);
  });
  it('롤과 봉: 모두 더하고 여유를 붙이고 가진 것을 뺀 다음 한 번만 올린다. 테이프의 두께가 다르면 다른 롤이다', () => {
    const book = emptyStock();
    // 38 m에 10 % → 41.8 m, 가진 5 m를 빼면 36.8 m: 20 m 롤 두 개, 3.2 m 남는다
    own(book, edge('흰색', 0), 5000, { pack: 20000, waste: 100 });
    expect(rowsOf(book, [edge('흰색', 38000)], new Set(['가'])).map((x) => [x.want, x.short, x.units, x.over])).toEqual([[41800, 36800, 2, 3200]]);
    // 롤의 길이를 모르면 몇 롤인지 말하지 않는다
    expect(units(book, [edge('흰색', 1000, 0.5)])).toEqual([null]);
    // 두 정의의 경첩 6 + 5개를 한 재료로: 봉 10개들이 둘(줄마다 올리면 둘이지만 가진 3개를 빼면 하나)
    own(book, good('경첩', 0), 3, { pack: 10 });
    const other = good('Hinge', 5);
    link(book, other, { name: '경첩', dims: [] });
    expect(rowsOf(book, [good('경첩', 6), other], new Set(['가'])).map((x) => [x.short, x.units, x.over])).toEqual([[8, 1, 2]]);
  });
  it('이미 산 것은 다음 목록에서 빠지고, 두 현장이 같은 재고를 저마다 있는 것으로 세지 않는다. 반품하면 도로 나온다', () => {
    const book = emptyStock();
    const id = own(book, board('참나무', 0), 1);
    const row = (n: number, site: string): number | null => units(book, [board('참나무', n)], site)[0]!;
    expect(row(3, '가')).toBe(2);
    const bought = buy(book, { needs: [board('참나무', 3)] }, 2, '가', DAY)!;
    hold(book, '가', rowsOf(book, [board('참나무', 3)], new Set(['가'])));
    // 남산에는 없는 것이다. 설계가 바뀌어 넉 장이 되면 한 장만 더
    expect([row(3, '가'), row(1, '나'), row(4, '가'), have(book, id)]).toEqual([0, 1, 1, [1, 2]]);
    // 오는 중에 창고를 세어 고쳐도 또 사지 않는다
    countTo(book, id, 1, DAY);
    expect([row(3, '가'), have(book, id)]).toEqual([0, [1, 2]]);
    arrive(book, bought.id);
    expect(have(book, id)).toEqual([3, 0]);
    record(book, { day: DAY, why: 'back', site: '', lines: [[id, -1]] });
    expect([row(3, '가'), record(book, { day: DAY, why: 'drop', site: '', lines: [[id, -3]] }), have(book, id)]).toEqual([1, null, [2, 0]]);
    // 산 것을 되돌리면 가진 것이 0보다 적어진다: 되돌리지 않는다
    record(book, { day: DAY, why: 'drop', site: '', lines: [[id, -1]] });
    expect([undo(book, bought.id), have(book, id)]).toEqual([false, [1, 0]]);
  });
  it('자른 원판: 빼기 전에도 있는 것으로 세지 않고, 빼면 토막이 생기고, 되돌리면 함께 돌아온다. 장부에 없던 원판이면 토막만 더한다', () => {
    const book = emptyStock();
    const b = board('참나무', 1);
    const id = own(book, b, 2);
    // 자르기 시작한 한 장: 남은 한 장으로 두 장을 자를 수 없다. 가진 것이 없으면 뺄 것도 없다
    expect([units(book, [board('참나무', 2)], '가', [b]), units(emptyStock(), [board('참나무', 2)], '가', [b])]).toEqual([[1], [2]]);
    hold(book, '가', rowsOf(book, [board('참나무', 2)], new Set(['가'])));
    const m = cutOne(book, b, b, [[1200, 600], [500, 300]], { site: '가', day: DAY, no: 1, mark: 'board|1' })!;
    const offs = book.items.filter((x) => x.off);
    expect([have(book, id), offs.map((x) => [x.size, ...have(book, x.id)]), book.holds.get('가')!.get(id)]).toEqual([[1, 0], [[[1200, 600], 1, 0], [[500, 300], 1, 0]], 1]);
    // 토막은 사는 것이 아니고, 같은 크기의 원판으로 세지 않는다
    expect(rowsOf(book, [board('참나무', 2, { off: true, size: [1200, 600] }), board('참나무', 1, { size: [1200, 600] })], new Set(['가'])).map((x) => [x.have, x.short, x.units])).toEqual([[1, 1, 0], [0, 1, 1]]);
    // 토막을 다른 데 썼으면 되돌리지 못한다
    const used = cutOne(book, board('참나무', 1, { off: true, size: [500, 300] }), b, [], { site: '나', day: DAY, no: 1, mark: 'board|x' })!;
    expect([undo(book, m.id), undo(book, used.id), undo(book, m.id), have(book, id), offs.map((x) => have(book, x.id)[0]), book.holds.get('가')!.get(id)]).toEqual([false, true, true, [2, 0], [0, 0], 2]);
    const none = cutOne(emptyStock(), b, b, [[900, 400]], { site: '가', day: DAY, no: 3, mark: 'q' })!;
    expect(none.lines.map(([, n]) => n)).toEqual([1]);
  });
  it('쓴 엣지와 철물은 드는 것에서 빠진다. 되돌리면 도로 드는 것이다. 여유는 남은 것에만 붙는다', () => {
    const book = emptyStock();
    const id = own(book, edge('흰색', 0), 50000, { pack: 50000, waste: 100 });
    const m = record(book, { day: DAY, why: 'use', site: '가', lines: [[id, -40000]] })!;
    const at = (site: string): number[] => rowsOf(book, [edge('흰색', 40000)], new Set([site])).flatMap((x) => [x.used, x.want, x.units!]);
    expect([at('가'), at('나'), rowsOf(book, [edge('흰색', 60000)], new Set(['가'])).map((x) => [x.want, x.units])]).toEqual([[40000, 0, 0], [0, 44000, 1], [[22000, 1]]]);
    // 고른 부품만 셀 때는 앞의 부품에 쓴 것을 빼지 않는다: 새로 만들 5 m가 있는 것으로 보이면 일이 멈춘다
    expect([false, true].map((some) => rowsOf(book, [edge('흰색', 5000)], new Set(['가']), [], some)[0]!.want)).toEqual([0, 5500]);
    undo(book, m.id);
    expect(at('가')).toEqual([0, 44000, 0]);
    // 614차: 잡아 둔 몫을 다 쓴 다음 적었다 읽어도, 되돌리면 몫이 돌아온다. 전에는 0이 된 몫을 잃어 다른 현장이 덜 샀다
    hold(book, '가', rowsOf(book, [edge('흰색', 40000)], new Set(['가'])));
    const used = record(book, { day: DAY, why: 'use', site: '가', lines: [[id, -44000]] })!;
    const back = readStock(JSON.parse(JSON.stringify(packStock(book))))!;
    undo(back, used.id);
    expect([back.holds.get('가')!.get(id), rowsOf(back, [edge('흰색', 40000)], new Set(['나'])).map((x) => x.units)]).toEqual([44000, [1]]);
  });
  it('이름을 고치거나 합쳐도 가진 수가 그대로이고, 적었다 읽어도 같다. 어긋난 장부는 몇 줄만 읽지 않고 거절한다', () => {
    const book = emptyStock();
    const [a, b] = [own(book, board('H05', 0), 2), own(book, board('참나무', 0), 3)];
    cutOne(book, board('H05', 1), board('H05', 1), [[800, 500]], { site: '가', day: DAY, no: 1, mark: 'z' });
    hold(book, '가', rowsOf(book, [board('H05', 1), board('참나무', 1)], new Set(['가'])));
    rename(book, { kind: 'board', name: 'H05', dims: [18] }, { name: '참나무', dims: [18] });
    // 앞의 이름으로 칠한 다른 파일도 이어진다
    expect(units(book, [board('H05', 5)], '나')).toEqual([3]);
    // 원판은 합쳐지고 토막의 이름도 함께 바뀐다
    expect([book.items.map((x) => [x.name, !!x.off, have(book, x.id)[0]]), book.items.some((x) => x.id === a), book.holds.get('가')!.get(b)]).toEqual([[['참나무', false, 4], ['참나무', true, 1]], false, 2]);
    const text = stockFile(book);
    const back = readStockFile(text)!;
    expect([stockFile(back), dropItem(back, b), readStockFile('{"app":"opencad-skp","type":"prices","v":1}')]).toEqual([text, false, null]);
    const broken = packStock(book) as { i: unknown[][]; m: unknown[][] };
    expect([readStock({ ...broken, i: broken.i.slice(1) }), readStock({ ...broken, m: [...broken.m, [99, DAY, 'drop', '', [[b, -50]], 0]] })]).toEqual([null, null]);
  });
  it('표로 넣기: 가진 것의 칸은 세어 본 수이고, 빈 칸은 고치지 않는다. 같은 재료의 두 줄은 더하고, 없는 재료는 그대로 둔다', () => {
    const book = emptyStock();
    const [a, c] = [own(book, board('참나무', 0), 5), own(book, good('경첩', 0), 7, { pack: 10 })];
    const item = (kind: Kind, name: string): ReturnType<typeof freshItem> => freshItem(kind === 'board' ? { kind, name, dims: [18], size: [2440, 1220] } : { kind, name, dims: [], size: [] });
    const got = enter(book, [{ item: item('board', '참나무'), have: 2, set: { shop: '목재상' } }, { item: item('board', '참나무'), have: 1, set: {} }, { item: item('goods', '레일'), have: null, set: { pack: 2, price: '3500' } }], DAY);
    const rail = ensure(book, item('goods', '레일'));
    expect([got, have(book, a), have(book, c), have(book, rail.id), rail.pack, rail.price, book.items[0]!.shop]).toEqual([{ fresh: 1, changed: 1 }, [3, 0], [7, 0], [0, 0], 2, '3500', '목재상']);
  });
});
