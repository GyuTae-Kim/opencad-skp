// @vitest-environment jsdom
/**
 * 606차: 「포장과 출고」의 화면과 종이(src/app/loadview.ts), 작업장의 「실었음」(shopview.ts), 기억과 고친 파일로 잇기. 셈은 tests/loads606.test.ts
 * 장 둘(폭 600 · 800)과 걸친 상판. 크기와 무게는 지은 판에서 손셈한다
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import type { GoodsView } from '../../src/app/goodsview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { KEEP_KEY } from '../../src/app/keepkey';
import { resetHeavy } from '../../src/app/loadstore';
import { LoadView } from '../../src/app/loadview';
import type { PlateList } from '../../src/app/protocol';
import { ShopView } from '../../src/app/shopview';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type Board, cabinet, type Placed, suites } from '../suites';

type Made = { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> };
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const TOP: Board = ['상판', [0, 0, 0], [1400, 600, 30]];
const read = (...l: Placed[]): Made => {
  const scene = skpToScene(suites(l, 0, '참나무'), { name: '현장.skp', outline: true, extras: true, smooth: true, fine: true });
  return { scene, out: sceneToPlates(scene, '현장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }) };
};
let made: Made;
let changed: Made;
beforeAll(() => {
  const [low, side] = [{ name: '아래장', boards: cabinet('아래장', 600) }, { name: '옆장', boards: cabinet('옆장', 800) }];
  made = read([low, [0, 0, 0], I, 1], [side, [600, 0, 0], I, 2], [TOP, [0, -20, 720], I, 3]);
  // 옆장에 선반을 하나 더함
  changed = read([low, [0, 0, 0], I, 1], [{ name: '옆장', boards: cabinet('옆장', 800, 720, 300) }, [600, 0, 0], I, 2], [TOP, [0, -20, 720], I, 3]);
});
let off: (() => void)[] = [];
afterEach(() => {
  for (const f of off) f();
  off = [];
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
  resetHeavy();
});
let docs = 0;
const open = async ({ scene, out }: Made, print = 1) => {
  const list = out.plates as PlateList;
  for (const r of list.rows) delete r.no;
  const d: SkpDoc = Object.assign(createDoc('현장.skp', 1, { scene } as never), { id: ++docs });
  const furn = new FurnView({ changed: () => at.view?.regroup(), show() {}, light() {}, apply: () => (at.view?.apply(), 0) }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(print).buffer), d, localStorage));
  const at: { view?: LoadView } = {};
  // 앱에서처럼 가구를 되살리는 동안 묶음을 편다
  furn.set(list, out.prints ?? null);
  /** 경첩 셋: 가구마다 하나와, 어느 가구의 것도 아닌 것 */
  const goods = { ready: async () => true, loads: () => [{ key: 'aaaaaaaa', name: [{ file: '경첩' }], size: [60, 50, 40], items: [0, 1, 2].map((unit) => ({ unit, own: [] })) }] } as unknown as GoodsView;
  const view = (at.view = new LoadView({ goods: async () => goods, changed: () => shop.repack() }, d, furn));
  const none = { boardsOf: () => null, round: 0, record: () => null, touch() {}, loosen() {}, follow: () => false, restore: () => false };
  const shop: ShopView = new ShopView({ show() {}, refresh() {}, light() {}, reveal() {}, stage: () => null, modal() {}, toNest() {}, loads: async () => view }, d, furn, none as never, { works: () => false } as never, { cut: () => null } as never);
  view.set(list, out.shapes!);
  shop.set(list);
  off.push(() => shop.end());
  const root = document.body.appendChild(document.createElement('div'));
  view.open();
  view.render(root);
  const ready = (): Promise<void> => vi.waitFor(() => expect(root.querySelector('.load-line')).not.toBeNull(), { interval: 5, timeout: 5_000 });
  await ready();
  const texts = (q: string, from: ParentNode = root): string[] => [...from.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
  const f = (id: string): HTMLInputElement => root.querySelector<HTMLInputElement>(`[data-load="${id}"]`)!;
  const type = async (id: string, v: string): Promise<void> => { f(id).value = v; f(id).dispatchEvent(new Event('change')); await view.ready(); await ready(); };
  /** 참나무의 밀도 */
  const oak = (v: string): Promise<void> => type(root.querySelector<HTMLElement>('.load-heavy input')!.dataset.load!, v);
  const paper = (id: 'labels' | 'page'): Document => {
    let got: Document | null = null;
    vi.spyOn(window, 'print').mockImplementation(() => { got = new DOMParser().parseFromString(document.querySelector('.print-sheet')!.outerHTML, 'text/html'); });
    f(id).click();
    window.dispatchEvent(new Event('afterprint'));
    return got!;
  };
  return { list, furn, view, shop, root, texts, f, type, oak, paper, ready };
};
/** 700 kg/m³에서 폭 W인 장의 무게: 옆판 둘, 밑판과 윗판, 6 mm 뒤판 */
const kg = (W: number): string => `${Math.round(((2 * 18 * 500 * 720 + 2 * (W - 36) * 500 * 18 + (W - 36) * 6 * 684) * 700) / 1e8) / 10} kg`;

describe('606차: 포장과 출고', () => {
  it('묶음마다 든 부품과 크기, 무게를 말하고, 이름표와 출고 목록이 같은 수다. 밀도를 넣지 않으면 무게를 비우고, 한계를 넘으면 말한다', async () => {
    const a = await open(made);
    expect([a.texts('.load-sum'), a.texts('.load-lacks li')]).toEqual([['모두 4묶음 · 0.53 m³'], ['밀도를 넣지 않아 무게를 모르는 재질: 참나무', '무게를 넣지 않아 묶음의 무게에 들지 않은 철물 1종: 경첩', '철물 상자의 크기는 모형에서 알 수 없어 넣지 않았습니다.']]);
    await a.oak('700');
    await a.type('kg', '18');
    expect(a.texts('.load-line').map((s) => s.replace('이 가구는 부품으로 싸기', ''))).toEqual([
      `1 / 4 가구 1 · 아래장조립한 채 · 부품 5개: 3, 5 × 2, 6 × 2 · 경첩 × 1 · 600 × 500 × 720 mm · ${kg(600)} + 무게 모르는 철물 1종`,
      `2 / 4 가구 2 · 옆장조립한 채 · 부품 5개: 2, 4 × 2, 5 × 2 · 경첩 × 1 · 800 × 500 × 720 mm · ${kg(800)} + 무게 모르는 철물 1종무게가 한계(18 kg)를 넘습니다.`,
      '3 / 4 어느 가구에도 들지 않음부품으로 · 부품 1개: 1 · 1400 × 600 × 30 mm · 17.6 kg',
      '4 / 4 철물 상자경첩 × 1 · ____ kg',
    ].map((s, i) => (i < 2 ? s.replace(/부품 5개: [^·]+ · /, `부품 5개: ${/부품 5개: ([^·]+) · /.exec(a.texts('.load-line')[i]!)![1]!} · `) : s)));
    // 번호는 부품 목록의 것이고 모두 더하면 열하나다
    const counts = a.texts('.load-line').flatMap((s) => [...(/부품 \d개: ([\d ×,]+)/.exec(s)?.[1] ?? '').matchAll(/(\d+)(?: × (\d+))?/g)].map((m) => [Number(m[1]), Number(m[2] ?? 1)] as const));
    const by = new Map<number, number>();
    for (const [no, n] of counts) by.set(no, (by.get(no) ?? 0) + n);
    expect([...by].sort((x, y) => x[0] - y[0])).toEqual(a.list.rows.map((r, i) => [i + 1, r.count]));
    const labels = a.texts('.label', a.paper('labels'));
    expect([labels.length, labels[2]]).toEqual([4, '3 / 417.6 kg현장.skp어느 가구에도 들지 않음1400 × 600 × 30 mm부품으로 · 부품 1개: 1']);
    // 가구 하나만 부품으로 싸고, 상판은 따로
    a.f('flat-2').click();
    a.f('solo-p1').click();
    await a.view.ready();
    await a.ready();
    const rows = [...a.paper('page').querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((x) => x.textContent!));
    expect(rows.map((r) => [r[0], r[1]!.split(/조립한 채|부품으로|따로/)[0], r[2], r[4], r[5]])).toEqual([['1', '가구 1 · 아래장', '600 × 500 × 720 mm', '', ''], ['2', '가구 2 · 옆장', expect.stringMatching(/^764 × 684 × \d+ mm$/), '', ''], ['3', '1번 · 상판', '1400 × 600 × 30 mm', '', ''], ['4', '철물 상자경첩 × 2', '', '', ''], ['5', '가구 2 · 옆장', expect.stringMatching(/ mm$/), '', '']]);
    // 이름표를 뽑은 뒤 달라진 것만 다시 뽑으라고 한다
    expect(a.texts('.load-lacks li').find((s) => s.startsWith('이름표'))).toBe('이름표를 새로 인쇄할 묶음: 2, 3, 4, 5');
    // 고친 파일에서 크기가 달라져 새 번호가 된 부품은 따로 고른 것이 풀렸다고 말한다
    a.view.rules.solo.push('p99');
    a.view.marked();
    expect([a.texts('.load-lacks li').includes('따로 쌀 것으로 골랐지만 지금 목록에 없는 부품: 99'), a.texts('[data-load="fold-solo"]')]).toEqual([true, ['따로 쌀 것 1종']]);
    await a.type('size-0', '없음');
    expect([a.f('size-0').getAttribute('aria-invalid'), a.texts('#load-error')]).toEqual(['true', ['크기는 0보다 큰 길이로 넣으세요.']]);
  });
  it('612차: 철물마다 하나의 무게를 넣으면 묶음과 합, 한계에 든다. 넣지 않은 것은 몇 종인지 말하고, 앞 판에서 실은 묶음의 무게에는 철물이 없다', async () => {
    const a = await open(made);
    await a.oak('700');
    const iron = 'iron-aaaaaaaa';
    const said = (): string[] => a.texts('.load-line').map((s) => /([\d.]+|____) kg.*$/.exec(s)![0]);
    // 앞 판(611차까지)에서 실은 것
    a.furn.tick({ list: [], load: a.view.toggled(1) });
    const old = JSON.parse(localStorage.getItem(KEEP_KEY)!) as { files: Record<string, { d: { w: [string, unknown[][]] } }> };
    const saved = Object.values(old.files)[0]!.d.w[1];
    expect(saved.map((x) => x.slice(8))).toEqual([[[], 1], [[], 1], [], [[], 1]]);
    // 단위를 붙이지 않으면 g이다. 2 kg짜리 경첩이면 묶음마다 하나씩이라 그만큼 는다
    await a.type(iron, '2000');
    const more = (W: number): string => `${Math.round(10 * (Number(kg(W).split(' ')[0]) + 2)) / 10} kg`;
    expect([said(), a.f(iron).value]).toEqual([[`${kg(600)} + 무게 모르는 철물 1종`, more(800), '17.6 kg', '2 kg'], '2,000']);
    const sum = said().reduce((n, s) => n + Number(s.split(' ')[0]), 0);
    expect([a.texts('.load-sum')[0], a.texts('.load-lacks li').some((s) => s.includes('무게를 넣지 않아'))]).toEqual([`모두 4묶음 · 무게를 아는 것만 ${Math.round(10 * sum) / 10} kg · 0.53 m³`, false]);
    await a.type(iron, '0.11 kg');
    expect([a.f(iron).value, said()[3], a.texts('[data-load="fold-iron"]')[0]]).toEqual(['110', '0.1 kg', '철물의 무게(1종 가운데 1종을 넣음)']);
    // 한계도 철물까지 잰 것이다
    await a.type('kg', String(Number(kg(800).split(' ')[0]) + 1));
    expect(a.texts('.load-line')[1]).not.toContain('한계');
    await a.type(iron, '2 kg');
    expect(a.texts('.load-line')[1]).toContain('한계');
    await a.type(iron, '무거움');
    expect([a.f(iron).getAttribute('aria-invalid'), a.texts('#load-error')]).toEqual(['true', ['철물의 무게는 0보다 큰 수로 넣으세요.']]);
    await a.type(iron, '');
    expect(said()[3]).toBe('____ kg');
  });
  it('607차: 현장의 이름은 이름표와 출고 목록에 함께 적고, 손으로 옮긴 부품은 고친 파일에서도 그 묶음에 든다. CSV는 묶음마다 한 줄이다', async () => {
    const a = await open(made);
    await a.oak('700');
    const site = (): string[] => a.texts('.load-site', a.paper('labels'));
    // 비우면 견적서의 받는 사람의 첫 줄, 그것도 없으면 파일 이름
    expect([site(), a.f('site').placeholder]).toEqual([Array(4).fill('현장.skp'), '현장.skp']);
    await a.furn.remember(() => ({ quote: { lines: [], more: [], to: '\n김고객 귀하\n한강로 1', no: '', date: '', until: '', sent: [] } }));
    a.view.marked();
    expect([a.f('site').placeholder, a.texts('.load-lacks li').find((s) => s.startsWith('이름표'))]).toEqual(['김고객 귀하', '이름표를 새로 인쇄할 묶음: 1, 2, 3, 4']);
    // 견적서의 것으로 뽑아도 표시를 옮기는 글에는 남지 않는다
    expect([site(), a.furn.workText()!.includes('김고객')]).toEqual([Array(4).fill('김고객 귀하'), false]);
    await a.type('site', ' 한강 현장 ');
    expect([site(), a.texts('.load-lacks li').some((s) => s.startsWith('이름표'))]).toEqual([Array(4).fill('한강 현장'), false]);
    const page = a.paper('page');
    expect([a.texts('.pack-top > span', page), a.texts('.load-doc h1 ~ p', page).slice(0, 2)]).toEqual([['출고 목록 · 한강 현장'], ['한강 현장', '현장.skp']]);
    // 옆장의 옆판 하나를 상판의 묶음으로, 그다음 새 묶음으로
    const pick = async (id: string, v: string): Promise<void> => { a.f(id).value = v; a.f(id).dispatchEvent(new Event('change')); await a.ready(); };
    const goods = (): string[] => a.view.loads.map((x) => `${x.no} ${x.kind} ${x.parts.length}${x.moved ? ` 옮김 ${x.moved.length}` : ''}`);
    await a.type('kg', '20');
    await pick('from', '2');
    const side = [...a.root.querySelectorAll<HTMLOptionElement>('[data-load="part"] option')].find((o) => o.textContent!.includes('옆판'))!.value;
    await pick('part', side);
    await pick('to', '3');
    expect(a.texts('[data-load="count"] option')).toEqual(['1', '2']);
    a.f('move').click();
    await a.view.ready();
    await a.ready();
    // 상판 17.6 kg과 옆판 4.5 kg, 옆판 하나가 없는 옆장은 18 mm 좁다
    expect([goods(), a.texts('.load-said'), a.view.loads[1]!.size![0], a.texts('.load-line')[2]]).toEqual([['1 whole 5', '2 whole 4', '3 flat 2 옮김 1', '4 goods 0'], [`3번 묶음으로 옮김: ${side} · 무게가 한계(20 kg)를 넘습니다.`], expect.closeTo(782, 1), expect.stringMatching(new RegExp(`22\\.2 kg.*넘습니다\\.다른 묶음에서 옮긴 부품: ${side}$`))]);
    const rows = a.view.csv('ko').trim().split('\r\n').map((l) => l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/));
    expect([rows.length, rows[0]!.length, rows[3]!.slice(0, 4), rows[3]!.slice(5, 13)]).toEqual([5, 15, ['3', '4', '"한강 현장"', '"어느 가구에도 들지 않음"'], ['1400', '600', '48', '"mm"', '22.2', '"kg"', '0.04', '"m³"']]);
    // 다시 열고, 옆장에 선반을 더한 파일에서도 그 묶음이다. 표시를 옮기는 글에는 넣은 이름이 담긴다
    const b = await open(changed, 2);
    expect([b.view.loads.map((x) => x.moved?.length ?? 0), b.f('site').value, b.furn.workText()!.includes('한강 현장')]).toEqual([[0, 0, 1, 0], '한강 현장', true]);
    b.f('unmove').click();
    await b.view.ready();
    await b.ready();
    expect(b.view.loads.map((x) => `${x.no} ${x.parts.length}`)).toEqual(['1 5', '2 6', '3 1', '4 0']);
    // 따로 쌀 것으로 고르면 옮긴 것이 풀리고, 싸는 법을 바꾸면 모두 돌아간다
    await pick('to', '0');
    a.f(`solo-p${side}`).click();
    await a.view.ready();
    await a.ready();
    expect(a.view.loads.filter((x) => x.moved)).toEqual([]);
  });
  it('작업장에서 묶음을 누르면 실은 것이고, 자르지 않은 부품을 말한다. 되돌리고, 다시 열고, 설계를 고쳐도 실은 묶음은 그대로다', async () => {
    const a = await open(made);
    await a.type('kg', '500');
    await a.shop.open();
    const box = (): HTMLElement => document.querySelector<HTMLElement>('.shop')!;
    const go = (id: string): void => box().querySelector<HTMLElement>(`[data-shop="${id}"]`)!.click();
    const stage = (): string => box().querySelector('[data-shop="stage-load"] small')!.textContent!;
    // 가구 1의 부품 하나를 잘랐다고 표시한 뒤 1번을 싣는다
    go('unit');
    go('unit-1');
    box().querySelector<HTMLElement>('.shop-plus')!.click();
    go('stage-load');
    await vi.waitFor(() => expect(stage()).toBe('4개 남음'), { interval: 5, timeout: 5_000 });
    expect([a.texts('.shop-head p', box()), a.texts('.shop-loads .load-note', box())[2]]).toEqual([['실을 묶음 4개 남음 · 모두 4개'], '든 부품을 하나도 자르지 않음']);
    go('load-1');
    expect([stage(), a.texts('.shop-said', box())[0], box().querySelector('[data-shop="load-1"]')!.getAttribute('aria-pressed')]).toEqual(['3개 남음', expect.stringMatching(/^1번 묶음 · 실었음 · 자르지 않음: /), 'true']);
    go('load-2');
    box().querySelector<HTMLElement>('.shop-undo')!.click();
    expect([stage(), a.view.loads.map((x) => !!x.on)]).toEqual(['3개 남음', [true, false, false, false]]);
    go('shop-todo');
    expect(box().querySelectorAll('.shop-loads > li')).toHaveLength(3);
    expect(a.texts('.load-left')).toEqual(['싣지 않은 것: 모두 3묶음 · 0.31 m³']);
    a.paper('labels');
    a.shop.end();
    // 같은 파일을 다시 연 것과, 옆장에 선반을 더한 파일
    const on = (x: typeof a): string[] => x.view.loads.map((l) => `${l.no} ${l.kind} ${l.parts.length}${l.on ? ' 실음' : ''}${l.out ? '' : ' 새 이름표'}`);
    expect(on(await open(made))).toEqual(['1 whole 5 실음', '2 whole 5', '3 flat 1', '4 goods 0']);
    const b = await open(changed, 2);
    // 싸는 법과 한계도 이어받는다
    expect(b.f('kg').value).toBe('500');
    expect([on(b), b.texts('.load-lacks li').filter((s) => s.startsWith('이름표'))]).toEqual([['1 whole 5 실음', '2 whole 6 새 이름표', '3 flat 1', '4 goods 0'], ['이름표를 새로 인쇄할 묶음: 2']]);
    // 표시를 옮기는 글에 파일에서 온 이름은 없다
    expect([/아래장|참나무|경첩/.test(b.furn.workText()!), b.furn.workText()!.includes('"w":')]).toEqual([false, true]);
  });
  it('네 언어의 화면과 종이에 한국어가 남지 않는다', async () => {
    const a = await open(made);
    await a.oak('700');
    await a.type('kg', '1');
    await a.shop.open();
    document.querySelector<HTMLElement>('[data-shop="stage-load"]')!.click();
    await vi.waitFor(() => expect(document.querySelector('[data-shop="load-3"]')).not.toBeNull(), { interval: 5, timeout: 5_000 });
    document.querySelector<HTMLElement>('[data-shop="load-3"]')!.click();
    a.f('move').click();
    await a.view.ready();
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      history.replaceState(null, '', `/?lang=${lang}`);
      const drop = await installLocalization(document.body);
      a.root.replaceChildren();
      a.view.render(a.root);
      a.shop.repack();
      const papers = `${a.paper('labels').body.textContent} ${a.paper('page').body.textContent} ${a.view.csv(lang)}`;
      a.shop.repack();
      await vi.waitFor(() => expect(document.querySelector('.shop-loads')!.parentElement!.textContent).not.toMatch(/누르면/), { interval: 5, timeout: 5_000 });
      const left = `${a.root.textContent}${document.querySelector('.shop')!.textContent}${papers}`.replaceAll(/아래장|옆장|상판|[옆밑윗뒤]판|현장\.skp|참나무|경첩/g, '');
      expect([lang, /[가-힣][^\n]{0,40}/.exec(left)?.[0] ?? '']).toEqual([lang, '']);
      drop();
    }
    history.replaceState(null, '', '/');
  });
});
