// @vitest-environment jsdom
/**
 * 598차: 「판 부품」 탭의 재료비 셈 — 돈의 정수 셈(src/app/money.ts), 값을 기억하는 곳(coststore.ts · keep.ts), 원판 배치 · 각재 자르기 · 엣지 · 철물 · 가공이 센 것에 값을 곱해 가구마다 나누는 것(costs.ts · costview.ts).
 * 답은 지은 표에서 손으로 낸 것이다. 무작위 가구와 견준 것은 README가 말한다. 앱에 이은 것은 tests/app/apart589.test.ts
 */
import { webcrypto } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { apartsOf } from '../../src/app/apartmesh';
import { type BarSeats, barsCsv, BarView, resetBars } from '../../src/app/barview';
import { bookFile, COST_KEY, editBook, loadBook, readBook, resetBook } from '../../src/app/coststore';
import { CostView } from '../../src/app/costview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetEdges, saveEdge } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { FurnView, Keep } from '../../src/app/furnview';
import { GoodsView } from '../../src/app/goodsview';
import { installLocalization, mixText } from '../../src/app/i18n';
import { amountOf, markHint, moneyText, priceTyped, readPrice, split } from '../../src/app/money';
import { NestView } from '../../src/app/nestview';
import type { PlateList } from '../../src/app/protocol';
import type { Picks } from '../../src/app/recut';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { drilled } from '../mateents';
import { I, spin, T } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';

describe('598차: 돈의 셈', () => {
  it('천 단위 구분은 세 자리씩일 때만 읽고, 소수점은 화면 언어의 것이다', () => {
    const plain: [string, string | null][] = [['62,000', '62000'], ['₩62,000', '62000'], ['62 000원', '62000'], ['６２０００', '62000'], ['1,234.50', '1234.5'], ['0', '0'], ['007', '7'], ['1,5', null], ['1,2345', null], ['1.23456', null], ['-5', null], ['1e5', null], ['', null]];
    expect(plain.map(([s]) => readPrice(s, false))).toEqual(plain.map((x) => x[1]));
    expect([readPrice('62.000', true), readPrice('12,5', true), readPrice('1.5', true), readPrice('-50,000', false, true)]).toEqual(['62000', '12.5', null, '-50000']);
    // 613차: 소수점을 다른 언어의 꼴로 친 것은 고쳐 칠 글을 준다. 읽은 값이나 수가 아닌 글에는 없다
    expect([markHint('0.09', true), markHint(' 1.2 kg', true), markHint('0,5%', false), markHint('0,09', true), markHint('1.500', true), markHint('무게', true), markHint('0', false)]).toEqual([
      '지금 언어에서는 소수점이 쉼표입니다. 「0,09」처럼 넣으세요.', '지금 언어에서는 소수점이 쉼표입니다. 「1,2 kg」처럼 넣으세요.', '지금 언어에서는 소수점이 점입니다. 「0.5%」처럼 넣으세요.', '', '', '', '',
    ]);
  });
  it('0.5는 올리고, 나눈 것을 더하면 늘 처음의 금액이다. 끝수는 버린 몫이 큰 쪽부터', () => {
    expect([amountOf('350.5', 1235, 100, 'KRW'), amountOf('0.005', 1, 1, 'USD'), amountOf('0.1', 3, 1, 'USD'), amountOf('-50000', 1, 1, 'KRW')]).toEqual([4329n, 1n, 30n, -50000n]);
    expect([split(100n, [1, 1, 1]), split(62000n, [68, 48]), split(5n, [0, 3]), split(5n, [0, 0])]).toEqual([[34n, 33n, 33n], [36345n, 25655n], [0n, 5n], [0n, 0n]]);
  });
  it('금액은 화면 언어의 자릿수 구분과 소수점, 기호의 자리로 적는다', () => {
    const said = (lang: string): string[] => [moneyText(1234567n, 'KRW', lang), moneyText(1250n, 'EUR', lang), moneyText(-100050n, '', lang), moneyText(100000n, '', lang), priceTyped('62000.5', lang)].map((s) => s.replace(/\u00a0/g, ' '));
    expect([said('ko'), said('de')]).toEqual([['₩1,234,567', '€12.50', '−1,000.50', '1,000', '62,000.5'], ['1.234.567 ₩', '12,50 €', '−1.000,50', '1.000', '62.000,5']]);
  });
});

const MATS = [['참나무', 190], ['띠', 90]].map(([name, v]) => ({ name: name as string, rgb: [v, v, v] as V }));
/** 상자 하나. tape: 폭 쪽(y = 0)의 변에 띠를 붙인다 */
const box = (size: V, tape = false): Ents => {
  const e = drilled(size);
  return { ...e, faces: e.faces!.map((f) => ({ ...f, mat: tape && f.loops[0]!.every((v) => Math.abs(e.pts![v]![1]) < 1e-9) ? 1 : 0 })) };
};
/** 가: 옆판 둘과 띠를 붙인 선반, 다리 하나. 나: 옆판 둘과 다리 셋, 꼭지 둘 */
const FILE = ((): Uint8Array => {
  const defs: NonNullable<Model['defs']> = [['옆판', box([600, 400, 18])], ['선반', box([500, 400, 18], true)], ['다리', box([700, 45, 45])], ['꼭지', drilled([28, 25, 28])]].map(([name, ents]) => ({ name: name as string, kind: 'component' as const, ents: ents as Ents }));
  const stand = [0, 0, 1, 0, 1, 0, -1, 0, 0];
  const put = (def: number, m: number[]) => ({ kind: 'component' as const, def, m });
  const [A, B] = [[put(0, T(stand)), put(0, T(stand, 518)), put(1, T(I, 18, 0, 300)), put(2, T(I, 0, 500))], [put(0, T(stand)), put(0, T(stand, 518)), ...[0, 60, 120].map((y) => put(2, T(I, 0, 500 + y))), ...[100, 300].map((x) => put(3, T(I, x, -40, 200)))]];
  for (const [name, insts] of [['가', A], ['나', B]] as const) defs.push({ name, kind: 'group', ents: { insts: insts! } });
  return vffOf({ materials: MATS, defs, root: { insts: [{ kind: 'group', def: 4, m: T(spin(20)) }, { kind: 'group', def: 5, m: T(spin(110), 2000, 300) }] }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as unknown as Model);
})();
const READ = ((): (() => { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> }) => {
  let got: { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> } | null = null;
  return () => {
    if (!got) {
      const scene = skpToScene(FILE, { name: '견적.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
      got = { scene, out: sceneToPlates(scene, '견적.skp', { ...openingScope(scene), plates: { label: '{0}', guess: false } }) };
    }
    return got;
  };
})();

describe('598차: 재료비', () => {
  afterEach(() => {
    document.body.replaceChildren();
    localStorage.clear();
    resetEdges();
    resetBars();
    resetBook();
  });
  const open = async (picks: Picks | null = null, print = 1) => {
    const { scene, out } = READ();
    const d = createDoc('견적.skp', 1, { scene } as never) as SkpDoc;
    const [list, recut] = [out.plates as PlateList, { picks: () => picks, notice: () => [], spares: () => [] }];
    saveEdge(localStorage, '띠', true);
    const root = document.body.appendChild(document.createElement('div'));
    const [a, b, c] = [0, 1, 2].map(() => root.appendChild(document.createElement('div'))) as [HTMLDivElement, HTMLDivElement, HTMLDivElement];
    const show = (): void => { for (const [el, v] of [[a, nest], [b, bars], [c, cost]] as const) { el.replaceChildren(); v.render(el); } };
    const key = await webcrypto.subtle.digest('SHA-256', new Uint8Array([print]));
    const furn: FurnView = new FurnView({ changed: () => cost?.regroup(), show, light: () => undefined, apply: (kept) => { cost?.apply(kept?.costs ?? null); return 0; } }, d, new Keep(Promise.resolve(key), { id: print, name: `${print}.skp` }));
    const edges = new EdgeView(d);
    const nest: NestView = new NestView({ show, track: () => undefined, owners: () => furn }, d, edges, recut);
    const bars: BarView = new BarView({ overlay: () => null, show, track: () => undefined, owners: () => furn }, d, recut);
    const goods: GoodsView = new GoodsView({ track: () => undefined, light: () => undefined, picked: () => cost?.regroup() }, d, furn);
    const cost: CostView = new CostView({ nest, bars, goods: async () => goods, track: () => undefined, changed: () => undefined }, d, edges, recut, furn);
    edges.set(list, out.shapes!);
    nest.set(list, out.shapes!, out.prints);
    bars.set(list, out.prints!);
    furn.set(list, out.prints!);
    goods.set(list, out.goods);
    cost.set(list);
    show();
    await cost.ready();
    const $ = <E extends HTMLElement = HTMLElement>(q: string): E | null => c.querySelector<E>(q);
    const all = (q: string): string[] => [...c.querySelectorAll(q)].map((x) => x.textContent!);
    const line = (name: string): HTMLElement => [...c.querySelectorAll<HTMLElement>('.cost-line[data-line]')].find((x) => x.querySelector('.cost-name')!.textContent!.includes(name))!;
    const type = (el: HTMLInputElement, v: string): void => { el.value = v; for (const e of ['input', 'change']) el.dispatchEvent(new Event(e)); };
    const price = (name: string, v: string): void => type(line(name).querySelector('input')!, v);
    const lay = async (length = '2440'): Promise<void> => {
      const x = a.querySelector<HTMLInputElement>('[data-nest="length"]')!;
      x.value = length;
      x.dispatchEvent(new Event('input'));
      a.querySelector('form')!.requestSubmit();
      await vi.waitFor(() => { if (!nest.now()) throw new Error('앉히는 중'); }, { timeout: 2000, interval: 5 });
    };
    const saw = (): void => b.querySelector('form')!.requestSubmit();
    const amounts = (): Record<string, string> => Object.fromEntries([...c.querySelectorAll('.cost-line[data-line]')].map((x) => [x.querySelector('.cost-name')!.textContent!.replace(/ · 재질 참나무| · 단면.*(?= · 길이)/g, ''), x.querySelector('.cost-amount')!.textContent!]));
    return { list, d, root, c, $, all, line, type, price, lay, saw, amounts, cost, goods, furn, nest, bars, show, aparts: apartsOf(d, list) };
  };
  const fill = (t: Awaited<ReturnType<typeof open>>): void => {
    const pick = t.$<HTMLSelectElement>('[data-cost="currency"]')!;
    pick.value = 'KRW';
    pick.dispatchEvent(new Event('change'));
    for (const [name, v] of [['두께 18', '62,000'], ['단면 45', '9,000'], ['띠', '850'], ['꼭지', '1200']] as const) if (t.line(name)) t.price(name, v);
  };

  it('세지 않은 것과 값이 없는 줄을 합의 곁에 적고, 모두 넣으면 표에서 손셈한 합과 가구마다의 몫이다. 인쇄와 CSV도 같은 수다', async () => {
    const t = await open();
    const { $, all } = t;
    expect([$('.cost-sum')!.textContent, all('.cost-missing li').map((x) => x.split(':')[0]), Object.values(t.amounts())]).toEqual(['넣은 값이 없습니다.', ['원판', '각재'], ['값 없음', '값 없음', '넣지 않음']]);
    t.price('꼭지', '1200');
    expect([$('.cost-sum')!.textContent, $('.cost-less')!.textContent]).toEqual(['값이 있는 것만 더한 합 2,400', '다 된 합이 아닙니다. 값이 없는 줄 1개와 아래에 적은 세지 않은 것은 들지 않았습니다.']);
    await t.lay();
    t.saw();
    expect($('.cost-less')!.textContent).toBe('다 된 합이 아닙니다. 값이 없는 줄 3개는 들지 않았습니다.');
    // 각재 자르기에도 어느 가구의 다리인지: 화면과 인쇄, CSV
    const legs = `${t.list.rows.findIndex((r) => r.names[0] === '다리') + 1}. 다리 × 4 (가구 1, 2, 2, 2), 남는 길이 784 mm`;
    const made = t.bars.now()!;
    expect([t.root.querySelector('.bar-stocks .nest-parts')!.textContent, t.bars.pack()!.querySelector('.nest-sheets p')!.textContent, barsCsv(made.lots, made.rows, t.d.units, 'ko', made.stock, undefined, (t.bars as unknown as { seat(m: typeof made): BarSeats }).seat(made)).trim().split('\r\n').map((x) => x.split(/,(?=")/).at(-1))]).toEqual([legs, legs, ['"가구 번호"', '"1, 2, 2, 2"']]);
    fill(t);
    // 원판 한 장 62,000을 넓이 68 : 48로, 각재 한 개를 길이 1 : 3으로. 띠는 500 mm
    expect(t.amounts()).toMatchObject({ '두께 18 mm · 2440 × 1220 mm · 원판 1장': '₩62,000', '단면 45 × 45 mm · 길이 3600 mm · 1개': '₩9,000', '띠 · 0.50 m': '₩425', '꼭지 · 28 × 25 × 28 mm · 2개': '₩2,400' });
    $('.cost-more')!.click();
    expect(document.activeElement).toBe($('[data-cost="name-0"]'));
    t.type($('[data-cost="name-0"]') as HTMLInputElement, '=배송');
    t.type($('[data-cost="more-0"]') as HTMLInputElement, '30,000');
    const units = [['가구 1 · 가', '₩39,020', '원판 ₩36,345 · 각재 ₩2,250 · 엣지 ₩425'], ['가구 2 · 나', '₩34,805', '원판 ₩25,655 · 각재 ₩6,750 · 철물 ₩2,400'], ['가구로 나누지 않음', '₩30,000', '그 밖의 비용']];
    expect([$('.cost-sum')!.textContent, $('.cost-less')!.hidden, [...t.c.querySelectorAll('.cost-units .cost-line')].map((x) => [...x.children].map((y) => y.textContent!))]).toEqual(['모두 ₩103,825', true, units]);
    const page = t.cost.pack()!;
    expect([page.querySelector('.draw-size')!.textContent, [...page.querySelectorAll('.cost-shares tbody tr')].map((x) => [...x.children].map((y) => y.textContent!))]).toEqual(['모두 ₩103,825', units]);
    const csv = t.cost.csv().trim().split('\r\n').map((x) => x.split(','));
    expect(csv.slice(1).map((x) => [x[5], ...x.slice(8)].map(Number))).toEqual([[62000, 36345, 25655, 0], [9000, 2250, 6750, 0], [425, 425, 0, 0], [2400, 0, 2400, 0], [30000, 0, 0, 30000], [103825, 39020, 34805, 30000]]);
    // 605차: 견적서가 가구마다 묻는 답도 같다. 그 가구에 든 재료의 값을 지우면 이름을 말하고, 그것뿐이던 가구는 0원이 아니라 모른다
    const ask = (): (readonly [string, string[]])[] => t.furn.units.map((u) => { const x = t.cost.forQuote()!.of(u); return [String(x.cost), x.blank.map((m) => mixText(m).split(' · ')[0]!)]; });
    expect([ask(), t.cost.forQuote()!.apart, t.cost.forQuote()!.missing]).toEqual([[['39020', []], ['34805', []]], 30_000n, []]);
    t.price('꼭지', '');
    t.price('두께 18', '');
    expect(ask()).toEqual([['2675', ['두께 18 mm']], ['6750', ['두께 18 mm', '꼭지']]]);
    t.price('단면 45', '');
    t.price('띠', '');
    expect(ask().map((x) => x[0])).toEqual(['null', 'null']);
    // 이름이 수식으로 읽히지 않고, 고르지 않은 가공은 적지 않는다
    expect([csv[5]![1], csv.some((x) => x[0] === '"가공"')]).toEqual([`"'=배송"`, false]);
  });
  it('원판의 크기를 바꾸거나 철물을 끄면 줄과 합이 따라 바뀐다. 값은 크기마다 따로다', async () => {
    const t = await open();
    await t.lay();
    fill(t);
    expect(t.$('.cost-sum')!.textContent).toBe('값이 있는 것만 더한 합 ₩64,825');
    // 가장자리를 빼면 980 × 1200이라, 폭 400이 톱날까지 두 줄뿐이다: 다섯 판에 세 장
    await t.lay('1000');
    expect(t.amounts()).toMatchObject({ '두께 18 mm · 1000 × 1220 mm · 원판 3장': '값 없음' });
    t.price('두께 18', '30,000');
    expect(t.$('.cost-sum')!.textContent).toBe('값이 있는 것만 더한 합 ₩92,825');
    (t.goods as unknown as { pick(l: unknown, on: boolean): void }).pick(t.goods.kinds, false);
    expect([t.$('.cost-sum')!.textContent, t.line('꼭지')]).toEqual(['값이 있는 것만 더한 합 ₩90,425', undefined]);
    // 먼저 크기로 돌아오면 그 값이 남아 있다
    await t.lay();
    expect(t.amounts()).toMatchObject({ '두께 18 mm · 2440 × 1220 mm · 원판 1장': '₩62,000' });
  });
  it('고른 부품만 쓰는 중이면 그 부품의 재료만이고, 철물은 넣지 않았다고 적는다', async () => {
    const { rows } = READ().out.plates as PlateList;
    const t = await open(new Map([[rows.findIndex((r) => r.names[0] === '선반'), [0]]]));
    await t.lay();
    expect([Object.keys(t.amounts()).filter((x) => !x.startsWith('윤곽') && !x.startsWith('원판을')), t.all('.cost-missing li').map((x) => x.split(':')[0])]).toEqual([['두께 18 mm · 2440 × 1220 mm · 원판 1장', '띠 · 0.50 m'], ['철물']]);
  });
  it('이 파일에 넣은 값은 다른 파일에서 값이 바뀌어도 그대로이고, 기억한 값으로 바꿀 수 있다. 이름은 저장하지 않는다', async () => {
    let t = await open();
    await t.lay();
    fill(t);
    t.$('.cost-more')!.click();
    t.type(t.$('[data-cost="name-0"]') as HTMLInputElement, '인건비');
    t.type(t.$('[data-cost="more-0"]') as HTMLInputElement, '-1000');
    await t.furn.ready();
    await vi.waitFor(() => expect(t.furn.kept?.costs?.more).toEqual([['인건비', '-1000']]), { timeout: 1000, interval: 5 });
    expect(Object.keys(localStorage).filter((k) => /참나무|띠|꼭지/.test(localStorage.getItem(k)!))).toEqual([]);
    // 다른 파일에서는 기억한 값이 나오고, 거기서 고친다
    t = await open(null, 2);
    const from = (): string => t.line('띠').querySelector('.cost-from small')!.textContent!;
    expect([t.line('띠').querySelector('input')!.value, from(), t.$('.cost-other'), t.furn.kept?.costs]).toEqual(['850', '기억한 값', null, undefined]);
    t.price('띠', '900');
    expect(from()).toBe('이 파일에 넣은 값');
    // 먼저 파일을 다시 연다
    t = await open();
    expect([t.line('띠').querySelector('input')!.value, from(), t.$<HTMLInputElement>('[data-cost="more-0"]')!.value]).toEqual(['850', '이 파일에 넣은 값입니다. 지금 기억한 값은 ₩900', '-1,000']);
    const back = t.line('띠').querySelector<HTMLButtonElement>('.cost-back')!;
    expect(back.hidden).toBe(false);
    back.click();
    expect([t.line('띠').querySelector('input')!.value, from(), back.hidden]).toEqual(['900', '기억한 값', true]);
    // 되살리기 전에 넣은 값은 되살린 것에 덮이지 않고, 되살린 다른 값도 지우지 않는다
    t = await open(null, 3);
    t.price('띠', '700');
    const [tape, hinge] = ['띠', '꼭지'].map((x) => t.line(x).dataset.line!) as [string, string];
    t.cost.apply({ own: [[tape, '1'], [hinge, '1300']], more: [['배송', '5']] });
    await vi.waitFor(() => expect(t.furn.kept?.costs).toEqual({ own: [[tape, '700'], [hinge, '1300']], more: [['배송', '5']] }), { timeout: 1000, interval: 5 });
    expect([t.line('띠'), t.line('꼭지')].map((x) => x.querySelector('input')!.value)).toEqual(['700', '1,300']);
  });
  it('잘못 친 값은 더하지 않고 알린다. Enter로 다음 칸에 가고, 지운 값은 다시 나오지 않는다', async () => {
    const t = await open();
    const [hinge, tape] = [t.line('꼭지').querySelector('input')!, t.line('띠').querySelector('input')!];
    tape.focus();
    tape.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(document.activeElement).toBe(hinge);
    t.type(hinge, '1,2');
    expect([t.line('꼭지').querySelector('.cost-amount')!.textContent, t.$('#cost-error')!.textContent, hinge.getAttribute('aria-invalid'), loadBook(localStorage).prices.size]).toEqual(['값 없음', '지금 언어에서는 소수점이 점입니다. 「1.2」처럼 넣으세요.', 'true', 0]);
    // 다시 그려도 친 글이 남는다
    t.show();
    const now = t.line('꼭지').querySelector('input')!;
    expect(now.value).toBe('1,2');
    t.type(now, '0');
    expect([t.line('꼭지').querySelector('.cost-amount')!.textContent, t.$('#cost-error')!.hidden, [...loadBook(localStorage).prices.values()]]).toEqual(['0', true, ['0']]);
    t.type(now, '');
    t.show();
    expect([t.line('꼭지').querySelector('input')!.value, loadBook(localStorage).prices.size]).toEqual(['', 0]);
  });
  it('값 파일로 다른 기기에 옮긴다. 이 파일에 넣은 값은 두고, 되돌릴 수 있고, 통화가 다르면 섞지 않는다', async () => {
    const t = await open();
    fill(t);
    const take = (s: string): Promise<void> => (t.cost as unknown as { take(f: File): Promise<void> }).take({ size: s.length, text: async () => s } as File);
    const book = loadBook(localStorage);
    const key = t.line('띠').dataset.line!;
    await take(bookFile({ currency: 'KRW', prices: new Map([...book.prices, [key, '777'], ['w|hole', '50']]) }));
    expect([t.all('.cost-said p'), loadBook(localStorage).prices.get(key), t.line('띠').querySelector('input')!.value, document.activeElement]).toEqual([['값 3개를 가져왔습니다. 새로 넣은 것 1개, 달라진 것 1개.', '이 파일에 이미 넣은 값은 그대로 두었습니다.'], '777', '850', t.$('.cost-undo')]);
    t.$('.cost-undo')!.click();
    expect([[...loadBook(localStorage).prices], t.$('.cost-undo')!.hidden]).toEqual([[...book.prices], true]);
    await take(bookFile({ currency: 'USD', prices: new Map([[key, '1']]) }));
    expect([t.all('.cost-said p')[0], loadBook(localStorage)]).toEqual(['값 파일의 통화(USD)가 지금 통화(KRW)와 달라 가져오지 않았습니다. 통화를 맞춘 뒤 다시 가져오세요.', book]);
    for (const bad of ['', '[]', '{"app":"opencad-skp","type":"prices","v":2,"p":[["w|hole","1"]]}', '{"app":"opencad-skp","type":"prices","v":1,"p":[["__proto__","1"],["w|hole","-1"]]}']) expect(readBook(bad)).toBe(null);
    // 새 판의 앱이 적은 것은 건드리지 않고, 이 창에서만 쓴다
    localStorage.setItem(COST_KEY, '{"v":2,"x":1}');
    expect([editBook(localStorage, (b) => void b.prices.set('w|hole', '5')), localStorage.getItem(COST_KEY), loadBook(localStorage).prices.get('w|hole')]).toEqual([false, '{"v":2,"x":1}', '5']);
  });
  it.each(['en', 'de', 'ja', 'zh-CN'] as const)('%s: 화면과 종이, CSV에 한국어가 남지 않는다', async (code) => {
    const back = location.pathname + location.search;
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      const t = await open();
      const own = /참나무|띠|꼭지|견적|가(?=\s|"|$)|나(?=\s|"|$)|· [가나](?=[^가-힣])/g;
      const left = (): string | undefined => `${t.c.textContent} ${[...t.c.querySelectorAll('[aria-label]')].map((x) => x.getAttribute('aria-label')).join(' ')} ${t.cost.pack()?.textContent} ${t.cost.csv()}`.replace(own, '').match(/[^.]{0,30}[가-힣]+/)?.[0];
      await vi.waitFor(() => expect(left()).toBe(undefined), { timeout: 1000, interval: 5 });
      await t.lay();
      t.saw();
      const line = (name: string): HTMLElement => [...t.c.querySelectorAll<HTMLElement>('.cost-line[data-line]')].find((el) => el.dataset.line!.startsWith({ 두: 'b|', 단: 'r|', 띠: 'e|', 꼭: 'g|' }[name[0]!]!))!;
      fill({ ...t, line, price: (name, v) => t.type(line(name).querySelector('input')!, code === 'de' ? v.replace(',', '.') : v) });
      t.$('.cost-more')!.click();
      await vi.waitFor(() => expect(left()).toBe(undefined), { timeout: 1000, interval: 5 });
      expect(t.$('.cost-sum')!.textContent).toMatch(code === 'de' ? /73\.825\s₩$/ : /₩73,825$/);
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
    }
  });
});
