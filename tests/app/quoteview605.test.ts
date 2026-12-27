// @vitest-environment jsdom
/**
 * 605차: 견적서(src/app/quoteview.ts)의 화면 · 고객의 종이에 드러나지 않는 것 · 기억 · 앞 견적. 셈은 tests/quote605.test.ts, 재료비를 가구마다 묻는 것은 tests/app/cost598.test.ts
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CostView, Shares } from '../../src/app/costview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import type { PlateList } from '../../src/app/protocol';
import { QuoteView } from '../../src/app/quoteview';
import { QUOTE_KEY, resetFirm } from '../../src/app/quotestore';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type Board, cabinet, type Group, type Placed, suites } from '../suites';

type Made = { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> };
const box = (name: string, W: number, H = 720): Group => ({ name, boards: cabinet(name, W, H) });
const TOP: Board = ['상판', [0, 0, 0], [1400, 600, 30]];
const read = (...l: Placed[]): Made => {
  const scene = skpToScene(suites(l, 0, '참나무'), { name: '비밀 원가표.skp', outline: true, extras: true, smooth: true, fine: true });
  return { scene, out: sceneToPlates(scene, '비밀 원가표.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }) };
};
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const low = box('아래장', 600);
/** 같은 아래장 둘과 키 큰 장 하나, 여러 장에 걸친 상판. 고친 판은 아래장 하나를 650으로 넓히고 키 큰 장을 빼고 책장을 더했다 */
let made: Made;
let changed: Made;
beforeAll(() => {
  made = read([low, [0, 0, 0], I, 1], [low, [700, 0, 0], I, 2], [box('키큰장', 800, 1800), [1400, 0, 0], I, 3], [TOP, [0, -20, 720], I, 4]);
  changed = read([low, [0, 0, 0], I, 1], [box('아래장', 650), [700, 0, 0], I, 2], [box('책장', 900, 1800), [2400, 0, 0], I, 5], [TOP, [0, -20, 720], I, 4]);
});
let i18n: (() => void) | null = null;
afterEach(() => {
  i18n?.();
  i18n = null;
  vi.restoreAllMocks();
  document.body.replaceChildren();
  document.title = '';
  localStorage.clear();
  resetFirm();
});
let docs = 0;
/** 재료비: 아래장 하나에 100,000, 키 큰 장은 경첩의 값이 없음, 상판은 세지 못함 */
const open = async ({ scene, out }: Made, print = 1, shares?: Partial<Shares>) => {
  const list = out.plates as PlateList;
  for (const r of list.rows) delete r.no;
  const d: SkpDoc = Object.assign(createDoc('비밀 원가표.skp', 1, { scene } as never), { id: ++docs });
  const furn = new FurnView({ changed: () => view?.regroup(), show() {}, light() {}, apply: () => (view?.apply(), 0) }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(print).buffer), d, localStorage));
  furn.set(list, out.prints ?? null);
  const cost = { ready: async () => undefined, forQuote: (): Shares => ({ currency: 'KRW', of: (u) => (!u ? { cost: null, blank: [] } : u.no > 2 ? { cost: 200_000n, blank: [[{ file: '경첩 네 개' }]] } : { cost: 100_000n, blank: [] }), missing: [['원판에 앉히지 못한 부품 1개의 재료']], apart: null, picked: false, ...shares }) } as unknown as CostView;
  const view: QuoteView = new QuoteView({ cost: async () => cost, goods: async () => null, camera: () => null, cuts: () => [], track() {}, finish: () => Promise.resolve(null) }, d, furn);
  const root = document.body.appendChild(document.createElement('div'));
  view.set(list);
  view.open();
  view.render(root);
  const f = (id: string): HTMLInputElement => root.querySelector<HTMLInputElement>(`[data-quote="${id}"]`)!;
  const ready = (): Promise<void> => vi.waitFor(() => { expect(f('print')).not.toBeNull(); expect(root.querySelectorAll('.quote-thumb:not([hidden]):empty').length).toBe(0); }, { interval: 5, timeout: 5_000 });
  await ready();
  const type = (id: string, v: string): void => { const x = f(id); x.value = v; for (const e of ['input', 'change']) x.dispatchEvent(new Event(e)); };
  const texts = (q: string, at: ParentNode = root): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!);
  /** 인쇄한 쪽과 그때의 제목 */
  const paper = async (id: 'print' | 'inner' = 'print'): Promise<{ doc: Document; title: string }> => {
    let got: { doc: Document; title: string } | null = null;
    vi.spyOn(window, 'print').mockImplementation(() => { got = { doc: new DOMParser().parseFromString(document.querySelector('.print-quote')!.outerHTML, 'text/html'), title: document.title }; });
    f(id).click();
    await vi.waitFor(() => expect(got).not.toBeNull(), { interval: 5, timeout: 5_000 });
    window.dispatchEvent(new Event('afterprint'));
    return got!;
  };
  return { d, furn, view, root, f, type, texts, paper, ready };
};
type Open = Awaited<ReturnType<typeof open>>;
/** 품값 2만 원, 이윤 50%, 천 원 단위. 상판은 직접 적는다 */
const fill = (a: Open): void => {
  a.type('wage', '20,000');
  a.type('gain', '50');
  a.type('step', '1000');
  a.type('hours-0', '2');
  a.type('how-2', 'own');
  a.type('price-2', '330000');
};
const cells = (doc: Document): string[][] => [...doc.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((x) => x.textContent!));

describe('605차: 견적서', () => {
  it('같은 가구는 한 줄에 수량으로, 여러 장에 걸친 상판도 한 줄로 적는다. 고객의 종이에는 재료비도 품도 이윤도 모형의 이름도 없다', async () => {
    document.title = '비밀 원가표.skp - 앱';
    const a = await open(made);
    expect(a.texts('.quote-line .name')).toEqual(['가구 1, 2 · 아래장 × 2', '가구 3 · 키큰장', '어느 가구에도 들지 않음']);
    // 재료비를 모르는 상판에 값이 없으면 인쇄하지 않는다
    expect([a.f('print').disabled, a.texts('#quote-error')]).toEqual([true, ['하나의 값이 없는 가구가 있습니다. 재료비를 셈하거나 값을 직접 적거나 견적에서 빼세요.']]);
    fill(a);
    a.type('name-1', '냉장고 옆 수납장');
    a.f('plus').click();
    a.type('what-0', '할인');
    a.type('cost-0', '-10%');
    // (100,000 + 2 × 20,000) × 1.5 = 210,000, 200,000 × 1.5 = 300,000, 모두 1,050,000에서 105,000을 뺌
    expect(a.texts('.quote-line .cost-amount')).toEqual(['₩210,000 × 2 = ₩420,000', '₩300,000', '₩330,000']);
    a.type('tax', 'added');
    expect([a.f('print').disabled, a.texts('#quote-error')]).toEqual([true, ['부가세의 비율을 넣으세요.']]);
    a.type('rate', '10');
    expect([a.f('print').disabled, a.texts('.quote-sum-now')[0], a.texts('.quote-tax')[0]]).toEqual([false, '합계 ₩1,039,500 · 가구 3개 · 더하는 줄 1개', '공급가액 ₩945,000 · 부가세 ₩94,500']);
    // 재료비를 다 셈하지 못한 것은 만드는 사람에게만
    expect([a.texts('.quote-lacks li'), a.texts('.quote-lack:not([hidden])')]).toEqual([['원판에 앉히지 못한 부품 1개의 재료'], ['값을 넣지 않은 재료: 경첩 네 개']]);
    a.type('to', '홍길동 님');
    a.type('no', 'Q-1');
    const { doc, title } = await a.paper();
    expect([title, document.title]).toEqual(['견적서 Q-1 홍길동 님', '비밀 원가표.skp - OpenCAD SketchUp 뷰어']);
    expect(cells(doc)).toEqual([
      ['1', '', '아래장폭 × 깊이 × 높이 600 × 500 × 720 mm참나무', '2', '₩210,000', '₩420,000'],
      ['2', '', '냉장고 옆 수납장폭 × 깊이 × 높이 800 × 500 × 1800 mm참나무', '1', '₩300,000', '₩300,000'],
      ['3', '', '상판폭 × 깊이 × 높이 1400 × 600 × 30 mm참나무', '1', '₩330,000', '₩330,000'],
      ['4', '할인가구 합의 -10%', '', '', '−₩105,000'],
      ['공급가액', '₩945,000'], ['부가세 10%', '₩94,500'], ['합계', '₩1,039,500'],
    ]);
    expect(doc.querySelectorAll('.quote-pic .step-dark')).toHaveLength(3);
    const html = doc.body.innerHTML;
    expect(['재료', '이윤', '품값', '원가', '경첩', '옆판', '비밀', '키큰장', '100,000', '200,000', '20,000'].filter((s) => html.replaceAll('₩420,000', '').includes(s))).toEqual([]);
    // 속셈에는 모두 있다. 재료비를 모르는 상판은 남는 것도 모른다
    const inner = cells((await a.paper('inner')).doc);
    expect(inner.map((x) => x.slice(1, 6))).toEqual([['2', '₩200,000', '₩80,000', '₩140,000', '50%'], ['1', '₩200,000', '₩0', '₩100,000', '50%'], ['1', '알 수 없음', '₩0', '알 수 없음', ''], ['', '알 수 없음', '₩80,000', '알 수 없음', '']]);
  });
  it('적은 것과 낸 견적을 기억하고, 고친 파일에서 무엇이 달라졌는지 말한다. 장면의 그림이나 그림 없이도 낸다', async () => {
    const a = await open(made);
    fill(a);
    a.type('name-0', '싱크대 아래장');
    a.type('firm', '나무공방');
    a.type('pic-0', '-');
    await a.paper();
    await vi.waitFor(() => expect(a.furn.kept?.quote?.sent).toHaveLength(1), { interval: 5, timeout: 5_000 });
    expect(a.texts('.quote-diff li')).toEqual(['달라진 것이 없습니다.']);
    // 이 브라우저에 파일에서 온 이름은 두지 않는다
    expect([JSON.stringify(localStorage).includes('키큰장'), JSON.parse(localStorage.getItem(QUOTE_KEY)!).a]).toEqual([false, '나무공방']);
    const b = await open(changed, 2);
    expect([b.f('name-0').value, b.f('name-1').value, b.f('firm').value, b.f('gain').value]).toEqual(['싱크대 아래장', '싱크대 아래장', '나무공방', '50']);
    await vi.waitFor(() => expect(b.texts('.quote-diff li')).toEqual([
      '크기가 바뀜: 싱크대 아래장: 600 × 500 × 720 → 650 × 500 × 720 mm',
      '더해진 것: 책장 · 900 × 500 × 1800 mm',
      '없어진 것: 가구 3 · 800 × 500 × 1800 mm',
    ]), { interval: 5, timeout: 5_000 });
    // 하나의 이름만 고치면 나머지는 그대로다
    b.type('name-1', '넓은 아래장');
    b.type('price-3', '300000');
    b.f('tell').checked = true;
    b.f('tell').dispatchEvent(new Event('change'));
    const { doc } = await b.paper();
    expect([b.f('name-0').value, b.texts('h4', doc), b.texts('.quote-doc li', doc).slice(1)]).toEqual(['싱크대 아래장', ['앞 견적과 달라진 것'], ['더해진 것: 책장 · 900 × 500 × 1800 mm', '단가가 바뀜: 상판: ₩330,000 → ₩300,000', '없어진 것: 가구 3 · 800 × 500 × 1800 mm', '합계: ₩1,050,000 → ₩1,020,000']]);
    expect([b.f('against').querySelectorAll('option').length, b.f('against').value]).toEqual([2, '1']);
    // 견적에서 빼면 그 줄이 빠진다
    b.f('on-3').checked = false;
    b.f('on-3').dispatchEvent(new Event('change'));
    expect([b.texts('.quote-line .cost-amount')[3], b.root.querySelector('[data-quote="price-3"]')]).toEqual(['견적에 넣지 않음', null]);
  });
  it('읽지 못한 값은 남겨 두고 말한다. 비운 값은 「별도」다. 네 언어에 한국어가 남지 않는다', async () => {
    const a = await open(made);
    fill(a);
    a.type('gain', '삼십');
    expect([a.f('gain').getAttribute('aria-invalid'), a.f('print').disabled, a.texts('#quote-error')]).toEqual(['true', true, ['값을 읽지 못했습니다. 0이거나 0보다 큰 수를 넣으세요.']]);
    a.type('gain', '50');
    a.f('plus').click();
    a.type('what-0', 'Lieferung');
    a.type('tax', 'within');
    a.type('rate', '19');
    a.type('name-0', 'A');
    a.type('name-1', 'B');
    a.type('name-2', 'C');
    for (const k of [0, 1, 2]) a.type(`mat-${k}`, 'Oak');
    a.f('plus').click();
    a.type('what-1', 'Rabatt');
    a.type('cost-1', '-5%');
    const [none, cut] = a.texts('.quote-extra .cost-amount');
    expect([none, cut!.split(' · ')[0]]).toEqual(['별도', '가구 합의 -5%']);
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      i18n?.();
      history.replaceState(null, '', `/?lang=${lang}`);
      i18n = await installLocalization(document.body);
      a.root.replaceChildren();
      a.view.render(a.root);
      await a.ready();
      if (lang === 'en') expect(a.texts('.quote-extra .cost-amount')).toEqual(['Quoted separately', `-5% of the furniture total · ${cut!.split(' · ')[1]!}`]);
      const doc = (await a.paper()).doc;
      const inner = (await a.paper('inner')).doc;
      await vi.waitFor(() => expect(a.root.querySelector('.quote-diff li')).not.toBeNull(), { interval: 5, timeout: 5_000 });
      const left = `${a.root.textContent}${doc.body.textContent}${inner.body.textContent}`.replaceAll(/아래장|키큰장|비밀 원가표\.skp|참나무|경첩 네 개/g, '');
      expect([lang, /[가-힣][^\n]{0,40}/.exec(left)?.[0] ?? '']).toEqual([lang, '']);
    }
    history.replaceState(null, '', '/');
  });
});
