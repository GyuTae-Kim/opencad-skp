// @vitest-environment jsdom
/**
 * 621차: 작업장의 「다시 만들기」(src/app/remakeview.ts · remakepaper.ts). 장 셋을 지어 원판에 앉힌 다음 한 장을 다시 만들고, 배치 · 표시 · 종이 · 납기 · 재료비를 손셈과 견준다. 고르는 셈은 tests/remake621.test.ts
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { CostView } from '../../src/app/costview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { DrawView } from '../../src/app/drawview';
import { EdgeView } from '../../src/app/edgeview';
import { FurnView } from '../../src/app/furnview';
import { Keep } from '../../src/app/keep';
import { joinMixed } from '../../src/app/filetext';
import type { GoodsView } from '../../src/app/goodsview';
import { installLocalization, mixText } from '../../src/app/i18n';
import { fileNeeds } from '../../src/app/leadneeds';
import { noTextOf } from '../../src/app/partno';
import { NestView } from '../../src/app/nestview';
import type { PlateList } from '../../src/app/protocol';
import { RemakeView } from '../../src/app/remakeview';
import { ShopView } from '../../src/app/shopview';
import { emptyStock, ensure, record, type Stock } from '../../src/app/stock';
import { barNeed, boardNeed } from '../../src/app/stockneeds';
import type { MatchAsk } from '../../src/convert/match';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { cabinet, suites } from '../suites';

let scene: ReturnType<typeof skpToScene>;
let out: ReturnType<typeof sceneToPlates>;
beforeAll(() => {
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const group = (name: string, W: number) => ({ name, boards: cabinet(name, W, 720, 300) });
  scene = skpToScene(suites([[group('가', 600), [0, 0, 0], I, 1], [group('나', 800), [600, 0, 0], I, 2]], 0, '참나무'), { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
  out = sceneToPlates(scene, '장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
});
let off: (() => void) | null = null;
afterEach(() => {
  off?.();
  off = null;
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
});
let docs = 0;
const open = async (book: Stock = emptyStock(), asks: readonly MatchAsk[] = [], goods: ((parts: FurnView['aparts'], list: PlateList) => GoodsView) | null = null) => {
  const list = out.plates as PlateList;
  for (const r of list.rows) delete r.no;
  const d: SkpDoc = Object.assign(createDoc('장.skp', 1, { scene } as never), { id: ++docs });
  const root = document.body.appendChild(document.createElement('div'));
  const edges = new EdgeView(d);
  const furn = new FurnView({ changed() {}, show() {}, light() {} }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(1).buffer), d, localStorage));
  const nest = new NestView({ show() {}, track() {}, owners: () => furn, match: () => ({ asks: () => asks, count: asks.length, render() {}, land() {} }) }, d, edges);
  const draws = new DrawView(d, edges, { picks: () => null, notice: () => [] });
  for (const x of [edges, draws]) x.set(list, out.shapes!);
  nest.set(list, out.shapes!, out.prints ?? null);
  furn.set(list, out.prints ?? null);
  await furn.ready();
  const remake = new RemakeView({ goods: () => Promise.resolve(goods && goods(furn.aparts, list)), stock: () => Promise.resolve({ book: () => book, site: () => '한강', need: boardNeed, bar: barNeed }) }, d, furn, nest, draws, edges);
  remake.set(list, out.shapes!);
  const picked = { at: null as { row: number; nth: number } | null };
  const view: ShopView = new ShopView({ show: () => { root.replaceChildren(); view.render(root); }, refresh() {}, light() {}, reveal() {}, stage: () => null, modal() {}, toNest() {}, remake: () => Promise.resolve(remake), picked: () => picked.at }, d, furn, nest, draws, edges);
  view.set(list);
  view.render(root);
  off = () => view.end();
  const box = (): HTMLElement => document.querySelector<HTMLElement>('.shop')!;
  const $ = <E extends HTMLElement = HTMLElement>(q: string, at: ParentNode = box()): E => { const x = at.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
  const texts = (q: string, at: ParentNode = box()): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
  const row = list.rows.findIndex((r) => r.names.some((n) => n.endsWith('옆판')));
  /** 그 줄의 몇째 한 장의 「다시 만들기」까지 */
  const again = async (r = row, nth = 0): Promise<void> => {
    if (!document.querySelector('.shop')) await view.open();
    $<HTMLInputElement>('.shop-input').value = `${noTextOf(list.rows, r)} (${nth + 1}/${list.rows[r]!.count})`;
    $('form').dispatchEvent(new Event('submit', { cancelable: true }));
    $('.shop-redo-go').click();
    await vi.waitFor(() => { if (!box().querySelector('.shop-redo') || box().querySelector('.shop-redo [role="status"]')) throw new Error('찾는 중'); }, { interval: 1 });
  };
  /** 그 한 장이 놓인 자리들 */
  const seats = (r = row, nth = 0): { no: number; gone?: string; dx: number; dy: number; scrap: boolean }[] => { const id = furn.pieces().id(r, nth).at; return (furn.marked()?.laid?.sheets ?? []).flatMap((x) => x.spots.filter((s) => s.at === id).map((s) => ({ no: x.no, ...(s.gone ? { gone: s.gone } : {}), dx: s.dx, dy: s.dy, scrap: !!x.scrap }))); };
  return { view, d, list, furn, nest, edges, root, box, $, texts, row, again, seats, remake, picked };
};
/** 참나무 18 mm의 토막: 옆판은 720 × 500이다 */
const shelf = (...l: [size: [number, number], n: number, dims?: number, name?: string][]): Stock => {
  const book = emptyStock();
  for (const [size, n, dims = 18, name = '참나무'] of l) record(book, { day: '2026-12-01', why: 'count', site: '', lines: [[ensure(book, { kind: 'board', name, dims: [dims], size, off: true }).id, n]] });
  return book;
};

describe('621차: 부품 하나만 다시 만들기', () => {
  it('다른 언어의 화면에는 부품과 가구의 이름 말고 한국어가 남지 않는다. 문장을 이어 말하는 자리(표시를 합친 결과)도', async () => {
    const path = location.href;
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        document.documentElement.lang = lang;
        const drop = await installLocalization(document.body);
        const a = await open(shelf([[900, 700], 1]));
        await a.again();
        const seen = (): string[] => [...a.box().querySelectorAll('.shop-redo *')].flatMap((x) => (x.children.length ? [] : [x.textContent!])).filter((x) => /[가-힣]/.test(x.replace(/가-옆판|가$/g, '')));
        await vi.waitFor(() => expect(seen()).toEqual([]), { interval: 5 });
        a.$('[data-redo="why-0"]').click();
        a.$('[data-redo="go"]').click();
        await vi.waitFor(() => expect(seen()).toEqual([]), { interval: 5 });
        expect(mixText(joinMixed([['표시 3개를 읽었습니다.'], ['이 기기에 새로 더해진 부품 2개. 둘이 다르면 단계마다 늦게 누른 쪽입니다.']], '\n'))).not.toMatch(/[가-힣]/);
        a.view.end();
        drop();
        document.body.replaceChildren();
        localStorage.clear();
      }
    } finally {
      history.replaceState(null, '', path);
      document.documentElement.lang = 'ko';
    }
  });
  it('드는 토막 가운데 가장 작은 것을 먼저 고르고, 누르면 앞의 자리는 못 쓰게 되고 표시는 처음부터다. 되돌리면 모두 그대로다', async () => {
    const a = await open(shelf([[1500, 900], 1], [[800, 600], 2], [[740, 520], 1, 15], [[725, 505], 1], [[600, 800], 1]));
    await a.view.open();
    a.$('.shop-seat').click();
    await vi.waitFor(() => { a.$('.shop-sheet'); }, { interval: 1 });
    a.$('.shop-piece').click();
    a.$('.shop-all').click();
    const [was] = a.seats();
    await a.again();
    // 가장자리 여유 10 mm를 빼면 725 × 505에는 들지 않고, 600 × 800은 결이 돌아간다
    expect([a.texts('.redo-pic text').includes('다시'), a.texts('.shop-loads .shop-piece > span > span'), a.texts('.shop-redo .hint').filter((x) => x.startsWith('뺀'))]).toEqual([true, ['장부의 남은 토막 · 800 × 600 mm · 2장 있음', '장부의 남은 토막 · 1500 × 900 mm', '새 원판 · 2440 × 1220 mm'], [expect.stringMatching(/^뺀 토막: 이름이 같고 두께가 다른 토막 1장, 가장자리 여유를 빼면 모자라는 토막 1장, 작거나 결이 맞지 않는 토막 \d장$/)]]);
    a.$('[data-redo="go"]').click();
    expect([a.$('.shop-redo .nest-error').textContent, a.furn.marked()!.redo]).toEqual(['왜 다시 만드는지 고르세요.', undefined]);
    a.$('[data-redo="why-1"]').click();
    a.$('[data-redo="go"]').click();
    const now = a.furn.marked()!;
    const id = a.furn.pieces().id(a.row, 0).at;
    expect([now.list.some((x) => x.at === id), now.redo!.map((x) => [x.why, x.nth, x.from]), a.seats()]).toEqual([false, [[1, 1, 1]], [{ ...was, gone: 'bad' }, { no: now.redo![0]!.sheet, dx: 720, dy: 500, scrap: true }]]);
    // 다시 앉혀도 그 자리 그대로이고, 다른 부품은 저마다 한 번씩이다
    await a.nest.begin();
    const all = a.nest.boardsOf()!.sheets.flatMap((x) => x.pieces.map((p) => `${p.row} ${p.nth}`));
    expect([all.length, new Set(all).size, a.nest.boardsOf()!.sheets.find((x) => x.pieces.some((p) => p.row === a.row && p.nth === 0))!.size]).toEqual([12, 12, [800, 600]]);
    a.$('[data-redo="back"]').click();
    expect(a.texts('.shop-one-go')).toEqual(['다음 할 일 표시: 잘랐음']);
  });
  it('되돌리면 표시와 자리, 기록이 함께 돌아온다. 앉힌 적이 없으면 새 원판을 적어 두기만 하고, 다음에 앉힐 때 함께 든다', async () => {
    const a = await open();
    await a.again(a.row, 2);
    a.$('[data-redo="why-3"]').click();
    a.$('[data-redo="go"]').click();
    const made = [a.nest.boardsOf(), a.seats(a.row, 2).map((x) => x.scrap), a.furn.marked()!.redo!.length];
    a.$('.shop-undo').click();
    expect([made, a.furn.marked()!.redo, a.seats(a.row, 2)]).toEqual([[null, [false], 1], undefined, []]);
    expect(a.box().querySelector('.shop-redo')).toBeNull();
    await a.again(a.row, 2);
    a.$('[data-redo="why-3"]').click();
    a.$('[data-redo="go"]').click();
    await a.nest.begin();
    expect([a.nest.boardsOf()!.sheets.reduce((n, x) => n + x.pieces.length, 0), a.seats(a.row, 2).length]).toEqual([12, 1]);
  });
  it('작업 종이에는 켤 자리와 재단 크기, 도면, 「다시 만든 것」이라고 적은 이름표가 있다. 탭에는 까닭마다의 수와 줄마다의 종이가 있고, 3D에서 고른 부품으로도 연다', async () => {
    const a = await open(shelf([[900, 700], 1]));
    a.$('.shop-redo-3d', a.root).click();
    expect(a.texts('.shop-told p', a.root)).toEqual(['3D에서 부품 하나를 먼저 고르세요.']);
    a.picked.at = { row: a.row, nth: 1 };
    a.$('.shop-redo-3d', a.root).click();
    await vi.waitFor(() => { a.$('[data-redo="go"]'); }, { interval: 1 });
    a.$('[data-redo="why-0"]').click();
    a.$('[data-redo="go"]').click();
    let page: string[] = [];
    vi.spyOn(window, 'print').mockImplementation(() => { page = a.texts('.redo-top h1, .redo-top li, .redo-top .label-unit, .redo-top .label-no, .redo-page .draw-name', document.body); page.push(`${document.querySelectorAll('.redo-page .draw-part svg, .redo-page .label-qr svg, .redo-pic svg').length}`); });
    a.$('[data-redo="print"]').click();
    window.dispatchEvent(new Event('afterprint'));
    const no = noTextOf(a.list.rows, a.row);
    expect(page).toEqual([`다시 만들기: ${no}번 2/4 · 가-옆판`, '1번 장 · 남은 토막 · 900 × 700 mm', '크기 720 × 500 × 18 mm', '재질 참나무', '결 방향으로 720 mm, 폭으로 500 mm', '톱날 폭 4 mm', `${no} 2/4`, '다시 만든 것 · 가구 1 · 가', `${no} 가-옆판, 나-옆판 · 부품 1개(모두 4개 가운데)`, '3']);
    a.root.replaceChildren();
    a.view.render(a.root);
    expect([a.texts('.shop-redos summary', a.root), a.texts('.shop-redo-list li > span', a.root).map((x) => x.split(' · ').slice(1).join(' · '))]).toEqual([['다시 만든 부품 1장 · 찍힘 1'], [`${no}번 2/4 · 찍힘 · 1번 장`]]);
  });
  it('화면을 편 사이에 고른 토막을 다른 데 썼으면 적지 않고 다시 고르게 한다. 앉히는 중이면 열지 않는다', async () => {
    const book = shelf([[800, 600], 1], [[1500, 900], 1]);
    const a = await open(book);
    await a.again();
    a.$('[data-redo="why-0"]').click();
    record(book, { day: '2026-12-02', why: 'drop', site: '', lines: [[book.items[0]!.id, -1]] });
    a.$('[data-redo="go"]').click();
    expect([a.$('.shop-redo .nest-error').textContent, a.furn.marked()?.redo, a.texts('.shop-loads .shop-piece > span > span')[0]]).toEqual(['그사이 배치가 달라져 고른 판을 쓸 수 없습니다. 다시 고르세요.', undefined, '장부의 남은 토막 · 1500 × 900 mm']);
    a.$('[data-redo="go"]').click();
    expect(a.furn.marked()!.redo!.length).toBe(1);
    // 앉히는 셈이 도는 중(작은 배치는 한 걸음에 끝나 그 사이를 볼 수 없다)
    (a.nest as unknown as { job: object | null }).job = {};
    expect(a.nest.oneOf(a.row)).toEqual({ why: '원판에 앉히는 중입니다. 끝난 뒤 다시 여세요.' });
  });
  it('닿은 철물만 보이고 고른 수를 적는다. 수를 잘못 치면 그 칸으로 간다', async () => {
    // 철물 하나는 이 옆판에 붙은 밑판의 자리에, 하나는 다른 장의 뒤판의 자리에 있는 것으로 친다
    const fake = (parts: FurnView['aparts'], list: PlateList): GoodsView => { const at = (name: string): number => parts.findIndex((p) => list.rows[p.row]!.names[list.rows[p.row]!.who?.[p.nth] ?? 0] === name); return { known: true, ready: () => Promise.resolve(), loads: () => [{ key: 'cup', name: ['경첩'], size: [], items: [{ unit: 0, own: [at('가-밑판')] }, { unit: 0, own: [at('가-윗판')] }] }, { key: 'far', name: ['레일'], size: [], items: [{ unit: 0, own: [at('나-선반')] }] }] } as never; };
    const a = await open(emptyStock(), [], fake);
    await a.again();
    expect([a.texts('.redo-goods .name'), a.$<HTMLInputElement>('.redo-goods .nest-input').value]).toEqual([['경첩'], '2']);
    a.$('[data-redo="iron-0"]').click();
    const n = a.$<HTMLInputElement>('[data-redo="iron-n-0"]');
    n.value = '두 개';
    n.dispatchEvent(new Event('input'));
    a.$('[data-redo="why-0"]').click();
    a.$('[data-redo="go"]').click();
    expect([a.$('.shop-redo .nest-error').textContent, (document.activeElement as HTMLElement).dataset.redo]).toEqual(['다시 살 수는 1부터 9999까지 넣으세요.', 'iron-n-0']);
    const again = a.$<HTMLInputElement>('[data-redo="iron-n-0"]');
    again.value = '１';
    again.dispatchEvent(new Event('input'));
    a.$('[data-redo="go"]').click();
    expect(a.furn.marked()!.redo!.map((x) => x.goods)).toEqual([[['cup', 1]]]);
  });
  it('무늬를 이은 판이면 그렇다고 말하고, 짝까지 고르면 덩이 하나로 앉혀 둘 다 처음부터 다시 만든다', async () => {
    const row = (out.plates as PlateList).rows.findIndex((r) => r.names.some((n) => n.endsWith('옆판')));
    const ask: MatchAsk = { name: 'A', grain: 'h', join: 'kerf', pieces: [0, 1].map((nth) => ({ row, nth, at: [724 * nth, 0], way: 0, seen: true })) };
    const a = await open(shelf([[800, 600], 1], [[1500, 560], 1]), [ask]);
    await a.nest.begin();
    await a.again();
    const boards = (): string[] => a.texts('.shop-loads .shop-piece > span > span');
    const alone = boards();
    expect([a.texts('.shop-redo .shop-warn p'), alone[0]]).toEqual([['무늬 A 1/2: 이 판만 다시 만들면 무늬가 이어지지 않습니다.'], '장부의 남은 토막 · 800 × 600 mm']);
    const both = a.$<HTMLInputElement>('[data-redo="both"]');
    both.checked = true;
    both.dispatchEvent(new Event('change'));
    // 720 둘과 톱날 4 mm: 1444 × 500
    expect(boards()).toEqual(['장부의 남은 토막 · 1500 × 560 mm', '새 원판 · 2440 × 1220 mm']);
    a.$('[data-redo="why-0"]').click();
    a.$('[data-redo="go"]').click();
    const live = [0, 1].map((k) => a.seats(row, k).filter((x) => !x.gone));
    expect([live.map((l) => l.length), live[0]![0]!.no === live[1]![0]!.no, a.furn.marked()!.redo!.map((x) => x.nth)]).toEqual([[1, 1], true, [1, 2]]);
  });
  it('공정 시간에는 새 장과 모든 단계가 다시 들고, 재료비는 합을 바꾸지 않고 더 든 것을 따로 보인다', async () => {
    const a = await open();
    await a.nest.begin();
    a.furn.tick({ list: a.list.rows.flatMap((r, row) => Array.from({ length: r.count }, (_, k) => ({ ...a.furn.pieces().id(row, k), no: row + 1, unit: a.furn.pieces().unit(row, k), mask: 7 }))), laid: a.nest.record()! });
    const lead = () => { const { sites: [s], loose } = fileNeeds({ name: [], list: a.list, edges: a.edges, picks: null, furn: a.furn, boards: a.nest.boardsOf()!.sheets, dates: {} }); const left = s!.parts.filter((p) => !(p.done & 1)); return { left: left.length, sheets: new Set(left.map((p) => p.sheet)).size, loose }; };
    const cost = new CostView({ nest: a.nest, bars: { usage: () => null } as never, goods: () => Promise.resolve(null), track() {}, changed() {} }, a.d, a.edges, { picks: () => null, notice: () => [] }, a.furn);
    cost.set(a.list);
    const sheets = (): number => cost.tally()!.lines.filter((x) => x.group === 'board').reduce((n, x) => n + x.n, 0);
    const [idle, first] = [lead(), sheets()];
    await a.again();
    a.$('[data-redo="why-2"]').click();
    a.$('[data-redo="go"]').click();
    expect([idle, lead(), sheets() - first]).toEqual([{ left: 0, sheets: 0, loose: 0 }, { left: 1, sheets: 1, loose: 0 }, 1]);
    const el = document.body.appendChild(document.createElement('div'));
    cost.render(el);
    expect(a.texts('.cost-again li', el)).toEqual(['새 원판 1장: 배치에 들어 있어 위의 원판에 이미 셈']);
  });
});
