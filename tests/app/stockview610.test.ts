// @vitest-environment jsdom
/**
 * 610차: 「가진 재료와 발주」의 화면(src/app/stockview.ts) — 살 것의 줄, 샀음 · 들어옴 · 되돌리기, 다 자른 원판을 묻기, 사는 곳마다의 발주서와 표, 장부 CSV. 드는 것은 여기서 지어 준다. 셈은 tests/stock610.test.ts,
 * 실제 파일에서 드는 것을 모으는 것은 tests/app/apart589.test.ts, 모은 현장의 것은 tests/app/poolview609.test.ts
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SkpDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import type { Need, Stock } from '../../src/app/stock';
import type { Cut, Gathered } from '../../src/app/stockneeds';
import { loadStock, resetStock, STOCK_KEY } from '../../src/app/stockstore';
import { StockView } from '../../src/app/stockview';
import { DEFAULT_UNITS } from '../../src/app/units';

const board = (name: string, n: number, o: Partial<Need> = {}): Need => ({ kind: 'board', name, dims: [18], size: [2440, 1220], n, mark: `board|${name}`, cost: '', ...o });
const EDGE: Need = { kind: 'edge', name: '흰색', dims: [0.45], size: [], n: 38000, mark: 'edge|w', cost: '' };
const HINGE: Need = { kind: 'goods', name: '경첩', dims: [], size: [], n: 11, mark: 'goods|h', cost: '', flip: 4 };
const cut = (no: number, state: 1 | 2, rest: number[][] = []): Cut => ({ kind: 'board', no, part: false, cut: state, rest, mark: `board|${no}|2440.0x1220.0|g`, need: board('참나무', 1), stuff: { kind: 'board', name: '참나무', dims: [18] } });
let got: Gathered;
let view: StockView;
let root: HTMLElement;
let site = '한강';
let lent: { size: readonly number[]; n: number }[] = [];
const all = <E extends HTMLElement = HTMLElement>(q: string): E[] => [...document.querySelectorAll<E>(q)];
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const at = <E extends HTMLElement = HTMLInputElement>(id: string): E => { const x = all<E>('[data-stock]').find((y) => y.dataset.stock === id); if (!x) throw new Error(`없음 ${id}`); return x; };
const text = (q: string): string[] => all(q).map((x) => x.textContent!.replaceAll('\u00a0', ' '));
const buys = (): string[] => text('.stock-buy');
const book = (): Stock => loadStock(localStorage).book;
const draw = (): void => { root.replaceChildren(); view.render(root); };
/** 칸을 고친다: 다시 그린 뒤까지 */
const type = async (id: string, v: string): Promise<void> => { const x = at(id); x.value = v; x.dispatchEvent(new Event('change')); await vi.waitFor(() => { if (x.isConnected) throw new Error('다시 그리는 중'); }, { interval: 1 }); };
const open = (id: string): void => { const x = at(`fold-${id}`).parentElement as HTMLDetailsElement; x.open = true; x.dispatchEvent(new Event('toggle')); };
const start = (letter?: (n: number) => string): void => {
  view = new StockView({ id: 's', show: draw, track() {}, site: () => ({ name: site, mine: [site], key: 'k' }), rename: (v) => { site = v; return null; }, gather: () => got, lend: (of) => (lent = of({ mats: ['참나무'], thick: 18 })).length, ...(letter ? { letter } : {}) }, { name: 'a.skp', units: { ...DEFAULT_UNITS, lengthUnit: 'mm' } } as SkpDoc);
  root = document.body.appendChild(document.createElement('div'));
  draw();
};
const table = (name: string, body: string): File => ({ name, arrayBuffer: () => Promise.resolve(new TextEncoder().encode(body).buffer) }) as unknown as File;
const take = (f: File): Promise<void> => (view as unknown as { take(f: File): Promise<void> }).take(f);
beforeEach(() => { site = '한강'; got = { needs: [board('참나무', 3), EDGE, HINGE], boards: [board('참나무', 3)], cuts: [], known: ['board'], missing: [], notes: [] }; });
afterEach(() => { resetStock(); localStorage.clear(); document.body.replaceChildren(); vi.restoreAllMocks(); });

describe('610차: 가진 재료와 발주', () => {
  it('사는 곳과 단위를 적으면 롤과 봉으로 올리고, 샀음으로 표시하면 목록에서 빠진다. 들어온 다음 되돌리지 못하면 까닭을 말한다', async () => {
    start();
    expect(buys()).toEqual(['살 것 3장 · 값 없음', '살 것 38 m · 값 없음', '살 것 11개 · 값 없음']);
    ['line-board|참나무|2440x1220', 'line-edge|w', 'line-goods|h'].forEach(open);
    await type('pack-edge|w', '20');
    await type('waste-edge|w', '10');
    await type('price-edge|w', '12,000');
    await type('pack-goods|h', '열');
    expect([$('.nest-error').textContent, at('pack-goods|h').value, at('pack-goods|h').getAttribute('aria-describedby')]).toEqual(['1 이상의 정수를 넣으세요.', '열', 's-error']);
    await type('pack-goods|h', '10');
    await type('shop-goods|h', '철물점');
    // 38 m에 10 %: 41.8 m → 20 m 롤 셋, 18.2 m 남는다. 경첩 11개 → 10개들이 둘
    expect([buys(), text('.stock-shop')]).toEqual([['살 것 2봉 · 올림으로 남는 것 9개 · 값 없음', '살 것 3장 · 값 없음', '살 것 3롤 · 올림으로 남는 것 18.2 m · 36,000'], ['철물점', '사는 곳을 정하지 않음']]);
    at('units-edge|w').value = '4';
    at('buy-edge|w').click();
    expect([buys().length, text('.stock-said'), document.activeElement === at('coming')]).toEqual([2, ['흰색 · 두께 0.45 mm: 산 것으로 적었습니다. 오면 「들어옴」을 누르세요.'], true]);
    const [move] = book().moves;
    expect([move!.lines[0]![1], move!.wait, book().holds.get('한강')!.get(move!.lines[0]![0])]).toEqual([80000, true, 41800]);
    at(`came-${move!.id}`).click();
    at('used').click();
    // 80 m에서 38 m를 썼다. 들어온 80 m를 되돌리면 모자란다
    open('moves');
    expect(text('.stock-moves > li > span')).toEqual([expect.stringMatching(/ · 썼음 · 한강 · 흰색 · 두께 0\.45 mm −38 m$/), expect.stringMatching(/ · 샀음 · 한강 · 흰색 · 두께 0\.45 mm \+80 m$/)]);
    expect([all('.stock-moves > li button').length, buys().length]).toEqual([1, 2]);
    at(`undo-${book().moves[1]!.id}`).click();
    expect([text('.stock-moves > .is-undone').length, all('.stock-moves > li button').length, book().moves[1]!.undone]).toEqual([1, 1, true]);
  });
  it('다 자른 원판만 묻는다. 적으면 원판을 빼고 토막을 더하고, 표시를 풀면 장부도 되돌릴지 묻는다. 자르는 중인 것은 있는 것으로 세지 않는다', async () => {
    got = { ...got, needs: [board('참나무', 1)], cuts: [cut(1, 2, [[1200, 600]]), cut(2, 1)] };
    localStorage.setItem(STOCK_KEY, JSON.stringify({ v: 1, i: [[1, 'board', '참나무', [18], [2440, 1220], 0, '목재상', 'P-1', 1, 0, '50000']], m: [[2, '2026-12-01', 'count', '', [[1, 3]], 0]], n: 3 }));
    start();
    expect([text('.pool-ask li'), text('.stock-sum')]).toEqual([['1번 원판 · 참나무 · 두께 18 mm · 2440 × 1220 mm · 장부에서 하나 뺌 · 토막 더함: 1200 × 600 mm'], ['살 것이 없습니다.']]);
    at('cut-yes').click();
    open('book');
    // 셋에서 하나를 뺐고, 자르는 중인 둘째가 하나 더 쓰고 있다
    expect([all('.pool-ask').length, text('.stock-line .hint').filter((x) => x.startsWith('가진'))]).toEqual([0, ['가진 것 2장 · 목재상', '가진 것 1장']]);
    // 그 토막을 배치에 쓰게 한다. 앉히기 전에도
    got = { ...got, needs: [] };
    draw();
    at('lend').click();
    expect(lent).toEqual([{ size: [1200, 600], n: 1 }]);
    got = { ...got, needs: [board('참나무', 2)], cuts: [cut(2, 1)] };
    draw();
    expect([buys(), text('.pool-ask p')]).toEqual([['살 것 1장 · 50,000'], ['장부에서 뺐지만 지금은 다 잘랐다고 표시되어 있지 않은 장입니다. 잘못 표시한 것이면 장부도 되돌리세요.']]);
    at(`back-${book().moves[1]!.id}`).click();
    expect([all('.pool-ask').length, book().moves[1]!.undone, buys().length]).toEqual([0, true, 0]);
    // 배치를 아직 보이지 않으면 표시를 풀었는지 모른다
    got = { ...got, cuts: [cut(1, 2)] };
    draw();
    at('cut-no').click();
    expect([book().moves.at(-1)!.lines, all('.pool-ask').length]).toEqual([[], 0]);
    // 자른 원판의 빈 자리에 새 부품을 앉혔다: 지문은 달라졌지만 같은 장이라, 표시를 풀었다고 하지도 또 빼지도 않는다
    const sheet = (no: number, state: 1 | 2, geo: string): Cut => ({ ...cut(no, state), mark: `board|${no}|2440.0x1220.0|${geo}` });
    got = { ...got, needs: [board('참나무', 3)], cuts: [sheet(5, 2, 'a')] };
    draw();
    at('cut-yes').click();
    const left = buys();
    got = { ...got, cuts: [sheet(5, 1, 'b')] };
    draw();
    expect([left, buys(), all('.pool-ask').length]).toEqual([['살 것 1장 · 50,000'], ['살 것 1장 · 50,000'], 0]);
    got = { ...got, cuts: [sheet(5, 2, 'b')] };
    draw();
    expect(text('.pool-ask li')).toEqual([expect.stringMatching(/앞에 이미 답한 번호임/)]);
  });
  it('발주서는 사는 곳마다 한 쪽이고, 표와 엑셀 파일도 같은 수다. 세지 못한 것과 현장마다의 몫을 적는다', async () => {
    got = { ...got, needs: [board('참나무', 3, { by: [[1, 2], [2, 1]] }), { ...HINGE, by: [[1, 6], [2, 5]] }], missing: [['각재: 아직 셈하지 않았습니다. 「각재 자르기」에서 셈하면 셉니다.']] };
    start((n) => '가나'[n - 1]!);
    expect(text('.stock-line .hint').filter((x) => x.startsWith('현장마다'))).toEqual(['현장마다: 가 2장 · 나 1장', '현장마다: 가 6개 · 나 5개']);
    ['line-board|참나무|2440x1220', 'line-goods|h', 'order'].forEach(open);
    await type('shop-board|참나무|2440x1220', '=목재상');
    await type('price-board|참나무|2440x1220', '50000');
    await type('code-goods|h', 'H-1');
    await type('to-0', '김 대리');
    await type('me', '공방');
    let pages: string[][] = [];
    vi.spyOn(window, 'print').mockImplementation(() => { pages = all('.print-order').map((x) => [...x.querySelectorAll('p, tbody td')].map((y) => y.textContent!.replaceAll('\u00a0', ' '))); });
    at('print').click();
    window.dispatchEvent(new Event('afterprint'));
    const day = new Date().toLocaleDateString('ko');
    expect(pages.map((x) => x.filter((y) => y && !y.endsWith(day)))).toEqual([
      ['받는 사람 김 대리', '보내는 이 공방', '현장 한강', '=목재상', '두께 18 mm · 2440 × 1220 mm'].flatMap((x) => (x === '=목재상' ? ['참나무'] : [x])).concat(['3', '장', '50,000', '150,000', '살 것 1가지 · 모두 150,000', '아직 세지 않은 것 · 각재: 아직 셈하지 않았습니다. 「각재 자르기」에서 셈하면 셉니다.']),
      ['보내는 이 공방', '현장 한강', 'H-1', '경첩', '11', '개', '값 없음', '살 것 1가지 · 값을 모르는 것 1가지', '사는 곳을 정하지 않음', '아직 세지 않은 것 · 각재: 아직 셈하지 않았습니다. 「각재 자르기」에서 셈하면 셉니다.'],
    ]);
    const lines = view.csv().trim().split('\r\n');
    expect([lines[0]!.split(',').slice(-2), lines[1]!.includes('각재: 아직'), lines[2]]).toEqual([['"가"', '"나"'], true, `"'=목재상","","원판","참나무","두께 18 mm · 2440 × 1220 mm",3,0,0,0,0,3,"장",3,"장",0,50000,150000.00,"","2장","1장"`]);
    expect(view.sheets().map((x) => [x.name, x.rows.length, x.rows.find((r) => r.includes('참나무') || r.includes('경첩'))])).toEqual([['=목재상', 6, ['', '참나무', '두께 18 mm · 2440 × 1220 mm', 3, '장', 50000, 150000, '']], ['사는 곳을 정하지 않음', 5, ['H-1', '경첩', '', 11, '개', '', '', '']]]);
  });
  it('손으로 더한 재료를 모형의 재질에 잇고, 장부 CSV로 고친다. 읽지 못한 줄이 있으면 아무것도 바꾸지 않고, 넣은 것은 되돌린다', async () => {
    got = { ...got, needs: [board('Color_H05', 2)] };
    start();
    open('book');
    for (const [id, v] of [['name', '자작'], ['dim-0', '1.8 cm'], ['size-0', '2440'], ['size-1', '천']] as const) { at(`add-${id}`).value = v; at(`add-${id}`).dispatchEvent(new Event('input')); }
    at('add').click();
    expect([$('.nest-error').textContent, at('add-name').value, document.activeElement === at('add-size-1')]).toEqual(['0보다 큰 길이를 넣으세요.', '자작', true]);
    at('add-size-1').value = '1220';
    at('add-have').value = '1';
    at('add').click();
    open('line-board|Color_H05|2440x1220');
    const pick = at<HTMLSelectElement>('link-board|Color_H05|2440x1220');
    pick.value = '0';
    pick.dispatchEvent(new Event('change'));
    expect([buys(), text('.stock-line > .cost-name')[0], text('.stock-line .hint').filter((x) => x.startsWith('모형'))]).toEqual([['살 것 1장 · 값 없음'], '자작 · 두께 18 mm · 2440 × 1220 mm', ['모형의 이름: Color_H05']]);
    const csv = view.ledgerCsv();
    expect(csv.trim().split('\r\n')[1]).toBe('"원판","자작",18,1220,2440,"mm","",1,"장","","",1,,');
    await take(table('a.csv', csv.replace('"mm","",1,', '"mm","",많이,')));
    expect([$('.nest-error').textContent, buys().length]).toEqual(['읽지 못한 줄이 있어 아무것도 바꾸지 않았습니다. 표의 줄 번호: 2', 1]);
    await take(table('a.csv', csv.replace('"mm","",1,', '"mm","",7,')));
    expect([text('.stock-said'), buys()]).toEqual([['새로 넣은 재료 0가지, 고친 재료 1가지'], []]);
    at('undo').click();
    expect(buys()).toEqual(['살 것 1장 · 값 없음']);
    await take(table('b.csv', 'x,y\r\n1,2\r\n'));
    expect($('.nest-error').textContent).toBe('장부의 표가 아닙니다. 「장부 CSV 받기」로 받은 표의 첫 줄을 그대로 두고 고치세요.');
  });
  it('네 언어의 화면과 종이에 한국어가 남지 않는다', async () => {
    const was = location.pathname + location.search;
    const korean: string[] = [];
    const left = (x: string): string[] => x.replace(/한강|참나무|흰색|경첩|목재상|공방|한국어/g, '').match(/[^.·:]*[가-힣][^.·:]*/g) ?? [];
    got = { needs: [board('참나무', 3, { by: [[1, 2], [2, 1]] }), board('', 1, { bare: true, mark: 'bare' }), board('참나무', 2, { off: true, size: [800, 300] }), EDGE, HINGE], boards: [board('참나무', 3)], cuts: [cut(1, 2, [[1200, 600]])], known: ['board'], missing: [['각재: 아직 셈하지 않았습니다. 「각재 자르기」에서 셈하면 셉니다.']], notes: [] };
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        const dispose = await installLocalization(document.body);
        localStorage.setItem(STOCK_KEY, JSON.stringify({ v: 1, i: [[1, 'board', '참나무', [18], [2440, 1220], 0, '목재상', 'P-1', 1, 0, ''], [5, 'edge', '흰색', [0.45], [], 0, '', '', 20000, 100, '9'], [6, 'goods', '경첩', [], [], 0, '목재상', '', 10, 0, ''], [7, 'board', '참나무', [18], [800, 400], 1, '', '', 1, 0, '']], m: [[2, '2026-12-01', 'count', '', [[1, 3], [5, 2000], [6, 1], [7, 1]], 0], [3, '2026-12-02', 'buy', '남산', [[6, 10]], 1], [4, '2026-12-02', 'cut', '한강', [[1, -1]], 0, 9, 'board|9']], n: 8, h: [['남산', [[1, 2]]]] }));
        start((n) => 'AB'[n - 1]!);
        // 접은 칸 안의 접은 칸까지
        for (let more = all('details:not([open])'); more.length; more = all('details:not([open])')) for (const x of more as HTMLDetailsElement[]) { x.open = true; x.dispatchEvent(new Event('toggle')); }
        let page = '';
        vi.spyOn(window, 'print').mockImplementation(() => { page = document.querySelector('.print-sheet')!.textContent!; });
        at('print').click();
        window.dispatchEvent(new Event('afterprint'));
        const seen = (): string => root.textContent!.replaceAll('남산', '');
        await vi.waitFor(() => expect(left(seen())).toEqual([]), { interval: 5, timeout: 1_500 }).catch(() => korean.push(`${lang}: ${[...new Set(left(seen()))].join(' | ')}`));
        if (left(page).length) korean.push(`${lang} 종이: ${left(page).join(' | ')}`);
        const sheet = left([view.csv(), view.ledgerCsv(), JSON.stringify(view.sheets())].join('\n').replaceAll('남산', ''));
        if (sheet.length) korean.push(`${lang} 표: ${sheet.join(' | ')}`);
        dispose();
        resetStock();
        localStorage.clear();
        document.body.replaceChildren();
      }
    } finally {
      history.replaceState(null, '', was);
    }
    expect(korean).toEqual([]);
  });
});
