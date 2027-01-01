// @vitest-environment jsdom
/**
 * 603차: 조립 설명서(src/app/stepview.ts)의 화면 · 기억 · 종이와, 작업장의 차례대로 붙이기(src/app/shopview.ts). 차례를 정하는 셈은 tests/assemble603.test.ts
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { DrawView } from '../../src/app/drawview';
import { EdgeView } from '../../src/app/edgeview';
import { FurnView } from '../../src/app/furnview';
import { GoodsView } from '../../src/app/goodsview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { NestView } from '../../src/app/nestview';
import type { PlateList } from '../../src/app/protocol';
import { ShopView } from '../../src/app/shopview';
import { StepView } from '../../src/app/stepview';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type Board, cabinet, drawer, suites } from '../suites';

type Made = { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> };
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const read = (bytes: Uint8Array): Made => {
  const scene = skpToScene(bytes, { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
  return { scene, out: sceneToPlates(scene, '장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }) };
};
/** 같은 서랍장 둘(하나는 90° 돌려 놓음)과 폭이 다른 장 하나 */
const chest = (extra: Board[] = []) => ({ name: '서랍장', boards: [...cabinet('서랍장', 600, 720, 400), ['서랍장-문', [1, -20, 1], [598, 18, 718]] as Board, ...extra], kids: [[{ name: '서랍', boards: drawer('서랍장', 530) }, [35, 24, 60], I, 7] as never] });
let made: Made;
let changed: Made;
beforeAll(() => {
  const all = (first: ReturnType<typeof chest>) => {
    const twin = chest();
    return suites([[first, [0, 0, 0], I, 1], [twin, [3000, 0, 0], [0, -1, 0, 1, 0, 0, 0, 0, 1], 2], [{ name: '낮은장', boards: cabinet('낮은장', 800, 500) }, [5000, 0, 0], I, 3]]);
  };
  made = read(all(chest()));
  changed = read(all(chest([['서랍장-덧판', [0, 0, 720], [600, 500, 18]]])));
});
let i18n: (() => void) | null = null;
afterEach(() => {
  i18n?.();
  i18n = null;
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
});
let docs = 0;
const open = async ({ scene, out }: Made, print = 1, lazy?: HTMLElement) => {
  const list = out.plates as PlateList;
  for (const r of list.rows) delete r.no;
  const d: SkpDoc = Object.assign(createDoc('장.skp', 1, { scene } as never), { id: ++docs });
  const root = (lazy ?? document.body).appendChild(document.createElement('div'));
  const edges = new EdgeView(d);
  const furn = new FurnView({ changed: () => view?.regroup(), show() {}, light() {} }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(print).buffer), d, localStorage));
  const goods = new GoodsView({ track() {}, light() {}, picked() {} }, d, furn);
  edges.set(list, out.shapes!);
  furn.set(list, out.prints ?? null);
  goods.set(list, out.goods);
  let printed = 0;
  const calls: string[] = [];
  const view: StepView = new StepView({ goods: async () => goods, out: () => void printed++, changed: () => calls.push('차례') }, d, furn, edges);
  view.set(list);
  view.open();
  view.render(root);
  const texts = (q: string, at: ParentNode = root): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!);
  const ready = (): Promise<void> => vi.waitFor(() => { expect(root.querySelectorAll('.step-card').length).toBeGreaterThan(0); if (!lazy) expect(root.querySelectorAll('.step-pic:empty').length).toBe(0); }, { interval: 5, timeout: 5_000 });
  await ready();
  const card = (title: string): HTMLElement => [...root.querySelectorAll<HTMLElement>('.step-card')].find((x) => x.querySelector('h4')!.textContent === title)!;
  const press = (el: ParentNode, label: string): void => [...el.querySelectorAll('button')].find((b) => b.textContent === label)!.click();
  /** 단계마다의 붙일 것 */
  const order = (): string[] => [...root.querySelectorAll<HTMLElement>('.step-card')].map((x) => `${x.querySelector('h4')!.textContent}: ${texts('.step-add', x).join(' / ')}`);
  return { d, list, edges, furn, view, root, texts, ready, card, press, order, printed: () => printed, calls };
};
const nameOf = (l: PlateList, no: string): string => l.rows[Number(no) - 1]!.names[0]!;

describe('603차: 조립 설명서', () => {
  it('똑같은 가구는 한 벌이고, 부품마다 꼭 한 번 나오며, 문이 맨 나중이다. 그림의 번호는 목록의 번호다', async () => {
    const a = await open(made);
    expect([...a.root.querySelectorAll<HTMLOptionElement>('[data-step="unit"] option')].map((o) => o.text)).toEqual(['가구 1, 2 · 서랍장 × 2', '가구 3 · 낮은장']);
    const said = a.order();
    const count = new Map<string, number>();
    for (const [, no, n] of said.join('\n').matchAll(/(?:: |\/ )?(\d+)번 [^/\n]*?(?: × (\d+))?(?= \/|\n|$)/g)) count.set(nameOf(a.list, no!), (count.get(nameOf(a.list, no!)) ?? 0) + Number(n ?? 1));
    // 옆판 둘, 위아래, 뒤판, 선반, 문, 서랍의 다섯
    expect([...count.values()].reduce((s, v) => s + v, 0)).toBe(12);
    expect([said.at(-1), said.filter((s) => s.includes('따로 맞춘 묶음 A')).length, said.filter((s) => /^묶음 A의 \d단계/.test(s)).length]).toEqual([expect.stringContaining('서랍장-문'), 1, 4]);
    // 문은 앞에서 오고, 그림에서 진한 번호는 그 단계에 붙일 것의 번호다
    const last = [...a.root.querySelectorAll<HTMLElement>('.step-card')].at(-1)!;
    expect(a.texts('.step-way', last)).toEqual(['앞에서 붙임']);
    for (const c of a.root.querySelectorAll<HTMLElement>('.step-card')) {
      const want = a.texts('.step-add', c).flatMap((s) => { const m = /: (?:(\d+)번|따로 맞춘 묶음 (\w)).*?(?: × (\d+))?$/.exec(s)!; return Array.from({ length: Number(m[3] ?? 1) }, () => m[1] ?? m[2]!); });
      expect(a.texts('.step-on text', c).sort()).toEqual(want.sort());
    }
  });
  it('옮기고 묶고 나눈 차례를 기억하고, 길이 막히면 무엇이 막는지 말한다. 되돌리고 처음 차례로 돌린다', async () => {
    const a = await open(made);
    const first = a.order();
    const last = first.length;
    const doorAt = first.at(-1)!.split(':')[0]!;
    // 문을 앞으로 옮기면 그 앞의 것(서랍)이 들어갈 길이 막힌다
    a.press(a.card(doorAt), '앞으로 옮기기');
    await a.ready();
    expect(document.activeElement!.closest('.step-card')!.querySelector('h4')!.textContent).toBe(`${Number(doorAt.replace('단계', '')) - 1}단계`);
    const no = String(a.list.rows.findIndex((r) => r.names[0] === '서랍장-문') + 1);
    expect(a.texts('.step-warn')).toEqual([`들어갈 길이 막혀 있습니다. 막는 부품: ${no}`]);
    expect(a.texts('.step-said p')).toEqual([`단계 ${last}개`, `앞으로 옮김: ${doorAt}`, '들어갈 길이 막힌 단계 1개']);
    const moved = a.order();
    // 다시 열어도, 돌려 놓은 똑같은 가구에서도 같은 차례다
    const b = await open(made);
    expect(b.order()).toEqual(moved);
    const plan = (await b.view.planOf(b.furn.units[1]!))!;
    expect([plan.edited, b.view.cards(plan).filter((c) => c.look.walls.length).length]).toEqual([true, 1]);
    b.press(b.root, '처음 차례로');
    await b.ready();
    expect(b.order()).toEqual(first);
    // 605차: 적어 둔 것도 지운다(전에는 남아서, 파일을 다시 열면 고친 차례가 되살아났다)
    await vi.waitFor(() => expect(b.furn.kept!.steps).toBeUndefined(), { interval: 5, timeout: 5_000 });
    const undo = [...b.root.querySelectorAll<HTMLButtonElement>('button')].find((x) => x.textContent === '되돌리기')!;
    undo.focus();
    undo.click();
    await b.ready();
    // 더 되돌릴 것이 없으면 초점은 곁의 단추로
    expect([b.order(), undo.disabled, document.activeElement!.textContent]).toEqual([moved, true, '처음 차례로']);
    // 묶으면 한 단계가 줄고, 나누면 따로 맞춘 묶음이 그 안의 차례로 풀린다
    b.press(b.card(doorAt), '앞 단계와 묶기');
    await b.ready();
    expect(b.order()).toHaveLength(last - 1);
    for (let k = 0; k < 2; k++) {
      b.press(b.card(b.order().find((s) => s.includes('따로 맞춘 묶음 A'))!.split(':')[0]!), '단계 나누기');
      await b.ready();
    }
    expect(b.order().filter((s) => s.includes('묶음'))).toEqual([]);
  });
  it('탭의 그림은 굴리는 칸에서 가까워진 단계만 그린다', async () => {
    const seen: { root: unknown; see: (el: Element) => void; els: Element[]; off: boolean }[] = [];
    vi.stubGlobal('IntersectionObserver', class {
      private readonly own: (typeof seen)[number];
      constructor(back: (l: { isIntersecting: boolean; target: Element }[]) => void, o: { root: unknown }) {
        this.own = { root: o.root, see: (target) => back([{ isIntersecting: true, target }]), els: [], off: false };
        seen.push(this.own);
      }
      observe(el: Element): void { this.own.els.push(el); }
      disconnect(): void { this.own.off = true; }
    });
    const panel = document.body.appendChild(document.createElement('div'));
    panel.style.overflowY = 'auto';
    const a = await open(made, 1, panel);
    const now = seen.at(-1)!;
    const pics = [...a.root.querySelectorAll('.step-pic')];
    expect([now.root === panel, now.els, pics.filter((x) => x.firstChild)]).toEqual([true, pics, []]);
    now.see(pics[2]!);
    await vi.waitFor(() => expect(pics.map((x) => !!x.firstChild)).toEqual(pics.map((_, k) => k === 2)), { interval: 5 });
    a.view.close();
    expect(now.off).toBe(true);
    vi.unstubAllGlobals();
  });
  it('부품이 달라진 파일에서는 고친 차례를 쓰지 않고 그렇다고 말한다', async () => {
    const a = await open(made);
    a.press(a.card(a.order().at(-1)!.split(':')[0]!), '앞으로 옮기기');
    await a.furn.ready();
    const b = await open(changed, 2);
    const [one] = [...b.root.querySelectorAll<HTMLOptionElement>('[data-step="unit"] option')].map((o) => o.text);
    expect(one).toBe('가구 1 · 서랍장');
    expect(b.texts('.step-said p')).toContain('부품이 달라져 앞에 고친 차례를 쓰지 않았습니다.');
    expect(b.texts('.step-warn')).toEqual([]);
  });
  it('인쇄: 다 된 모양과 부품의 표, 단계마다의 그림. 네 언어의 종이에 한국어가 남지 않는다', async () => {
    const a = await open(made);
    let page = '';
    vi.spyOn(window, 'print').mockImplementation(() => { page = document.querySelector('.print-steps')!.outerHTML; });
    const doc = (): Document => new DOMParser().parseFromString(page, 'text/html');
    a.press(a.root, '모든 가구 인쇄');
    await vi.waitFor(() => expect(page).not.toBe(''), { interval: 5, timeout: 5_000 });
    expect([a.printed(), a.texts('.step-doc > h1', doc()), doc().querySelectorAll('.step-doc:first-of-type .step-cell').length]).toEqual([1, ['조립 설명서 · 가구 1, 2 · 서랍장 × 2', '조립 설명서 · 가구 3 · 낮은장'], a.order().length]);
    const rows = [...doc().querySelectorAll('.step-doc:first-of-type tbody tr')].map((r) => [...r.children].map((c) => c.textContent!));
    expect(rows.reduce((n, r) => n + Number(/^(\d+)개$/.exec(r[3]!)![1]), 0)).toBe(12);
    const plan = (await a.view.planOf(a.furn.units[0]!))!;
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      i18n?.();
      history.replaceState(null, '', `/?lang=${lang}`);
      i18n = await installLocalization(document.body);
      const el = await a.view.page(plan, [a.furn.units[0]!, a.furn.units[1]!]);
      // 부품의 이름은 파일의 글이다
      const left = el.textContent!.replaceAll(/(?:서랍장|장)[-.][가-힣a-z]*|서랍장|서랍/g, '');
      expect([lang, /[가-힣]+/.exec(left)?.[0] ?? '']).toEqual([lang, '']);
    }
    history.replaceState(null, '', '/');
  });
});

describe('603차: 작업장에서 차례대로 붙이기', () => {
  it('단계의 부품을 한꺼번에 「조립함」으로 표시하고, 묶음을 붙이는 단계에는 표시할 것이 없다', async () => {
    const a = await open(made);
    const nest = new NestView({ show() {}, track() {}, owners: () => a.furn }, a.d, a.edges);
    const draws = new DrawView(a.d, a.edges, { picks: () => null, notice: () => [] });
    nest.set(a.list, made.out.shapes!, made.out.prints ?? null);
    draws.set(a.list, made.out.shapes!);
    const shop = new ShopView({ show() {}, refresh() {}, light() {}, reveal() {}, stage: () => null, modal() {}, toNest() {}, steps: async () => a.view }, a.d, a.furn, nest, draws, a.edges);
    shop.set(a.list);
    await shop.open();
    const box = (): HTMLElement => document.querySelector<HTMLElement>('.shop')!;
    const press = (q: string): void => box().querySelector<HTMLElement>(`[data-shop="${q}"]`)!.click();
    press('unit');
    // 돌려 놓은 둘째 가구
    press('build-2');
    await vi.waitFor(() => expect(box().querySelector('.shop-step svg')).not.toBeNull(), { interval: 5, timeout: 5_000 });
    const chips = (): string[] => a.texts('.shop-chip', box());
    const start = chips();
    expect([start.length, start.filter((s) => s.endsWith('–')).length, a.texts('.shop-head p', box())]).toEqual([a.order().length, 1, [`1 / ${start.length}`]]);
    press('shop-all');
    expect([chips()[0], shop.total()[2]![0]]).toEqual([start[0]!.replace(/\d$/, '✓'), 12 + 12 + 5 - Number(start[0]!.slice(-1))]);
    const marked = a.furn.marked()!.list;
    expect(marked.map((x) => x.unit)).toEqual(marked.map(() => 2));
    press('shop-next');
    expect(a.texts('.shop-head p', box())).toEqual([`2 / ${start.length}`]);
    // 되돌리면 그 단계가 다시 남는다
    box().querySelector<HTMLElement>('.shop-undo')!.click();
    expect(chips()[0]).toBe(start[0]);
    press('shop-units-back');
    expect((document.activeElement as HTMLElement).dataset.shop).toBe('build-2');
    shop.end();
  });
  it('608차: 눕혀 그린 장의 비켜 선 두 선반은 앞이 밑판으로 막혀 있어 나중에 다는 문이 아니다', async () => {
    // 등을 바닥에 대고 눕힌 장: 밑판이 앞(y 0), 선반 둘은 옆으로 조금 겹쳐 36 비켜 있다
    const laid: Board[] = [['옆판', [0, 0, 0], [18, 720, 500]], ['옆판', [582, 0, 0], [18, 720, 500]], ['밑판', [18, 0, 0], [564, 18, 500]], ['윗판', [18, 702, 0], [564, 18, 500]], ['뒤판', [18, 18, 0], [564, 684, 6]], ['왼선반', [18, 300, 6], [302, 18, 480]], ['오른선반', [280, 336, 6], [302, 18, 480]]];
    const a = await open(read(suites([[{ name: '눕힌장', boards: laid }, [0, 0, 0], I, 1]], 20)));
    expect([a.order().filter((x) => x.includes('선반')).length > 0, a.texts('.step-card').filter((x) => x.includes('본체를 세운 뒤에'))]).toEqual([true, []]);
  });
  it('635차: 눕혀 그린 장의 밑판이 여닫이로 읽혀도 그 뒤의 선반은 나중에 다는 문이 아니다', async () => {
    // 옆판을 밑판 위에 세운 장을 등을 대고 눕혔다: 밑판이 온 앞(y -24)을 막는다. 오른쪽 칸의 두 선반은 꼭 같은 크기로 포개져, 한쪽으로 밀어 연 미닫이와 꼴이 같다
    const laid: Board[] = [['밑판', [0, -24, 0], [1000, 24, 350]], ['옆판', [0, 0, 0], [24, 1176, 350]], ['옆판', [976, 0, 0], [24, 1176, 350]], ['칸막이', [488, 0, 0], [24, 1152, 350]], ['윗판', [24, 1152, 0], [952, 24, 350]], ['선반', [513, 288, 0], [462, 24, 346]], ['선반', [513, 500, 0], [462, 24, 346]]];
    const a = await open(read(suites([[{ name: '눕힌장', boards: laid }, [0, 0, 0], I, 1]], 20)));
    expect([a.order().filter((x) => x.includes('선반')).length > 0, a.texts('.step-card').filter((x) => x.includes('본체를 세운 뒤에'))]).toEqual([true, []]);
  });
});
