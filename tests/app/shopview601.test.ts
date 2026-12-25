// @vitest-environment jsdom
/**
 * 601차: 작업장 화면(src/app/shopview.ts). 장 셋(가운데 장만 폭이 다름)을 짓고, 남은 수가 원판 · 부품 · 가구 어디에서나 손셈과 같은지 본다. 셈과 고친 파일로 잇는 것은 tests/app/shopmarks601.test.ts
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { apartsOf } from '../../src/app/apartmesh';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { DrawView } from '../../src/app/drawview';
import { EdgeView } from '../../src/app/edgeview';
import { FurnView } from '../../src/app/furnview';
import { Keep } from '../../src/app/keep';
import { NestView } from '../../src/app/nestview';
import type { PlateList } from '../../src/app/protocol';
import { ShopView } from '../../src/app/shopview';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { cabinet, suites } from '../suites';

type Made = ReturnType<typeof sceneToPlates>;
let scene: ReturnType<typeof skpToScene>;
let out: Made;
beforeAll(() => {
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const group = (name: string, W: number) => ({ name, boards: cabinet(name, W, 720, 300) });
  scene = skpToScene(suites([[group('가', 600), [0, 0, 0], I, 1], [group('나', 800), [600, 0, 0], I, 2], [group('다', 600), [1400, 0, 0], I, 3]]), { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
  out = sceneToPlates(scene, '장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
});
let off: (() => void) | null = null;
afterEach(() => {
  off?.();
  off = null;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.replaceChildren();
  localStorage.clear();
});
let docs = 0;
const open = async (print = 1) => {
  const list = out.plates as PlateList;
  for (const r of list.rows) delete r.no;
  const d: SkpDoc = Object.assign(createDoc('장.skp', 1, { scene } as never), { id: ++docs });
  const root = document.body.appendChild(document.createElement('div'));
  const stage = document.body.appendChild(document.createElement('div'));
  const calls: string[] = [];
  const edges = new EdgeView(d);
  const keep = new Keep(Promise.resolve(new Uint8Array(32).fill(print).buffer), d, localStorage);
  const furn = new FurnView({ changed() {}, show() {}, light() {} }, d, keep);
  const nest = new NestView({ show() {}, track() {}, owners: () => furn }, d, edges);
  const draws = new DrawView(d, edges, { picks: () => null, notice: () => [] });
  edges.set(list, out.shapes!);
  nest.set(list, out.shapes!, out.prints ?? null);
  draws.set(list, out.shapes!);
  furn.set(list, out.prints ?? null);
  await furn.ready();
  const show = (): void => { root.replaceChildren(); view.render(root); };
  const view: ShopView = new ShopView({ show, refresh: () => calls.push('3D'), light: (row) => calls.push(`강조 ${row}`), reveal: () => calls.push('패널 닫음'), stage: () => stage, modal: () => {}, toNest: () => calls.push('칸') }, d, furn, nest, draws, edges);
  view.set(list);
  show();
  off = () => view.end();
  const box = (): HTMLElement => document.querySelector<HTMLElement>('.shop')!;
  const press = (q: string, k = 0): void => [...box().querySelectorAll<HTMLElement>(q)][k]!.click();
  const texts = (q: string, at: ParentNode = box()): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!);
  const find = (no: string): void => { box().querySelector<HTMLInputElement>('.shop-input')!.value = no; box().querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true })); };
  /** 단계마다의 남은 수 */
  const left = (): string[] => texts('.shop-stage small');
  return { view, d, list, furn, nest, root, stage, calls, box, press, texts, find, left };
};
/** 장 하나는 판 여섯이고 모두 구멍이 없다. 옆판 셋 쌍은 크기가 같다 */
const ALL = 18;

describe('601차: 작업장 화면', () => {
  it('원판 · 부품 · 가구 어디에서 표시해도 같은 수가 줄고, 되돌리면 방금 전으로 돌아간다', async () => {
    const a = await open();
    await a.view.open();
    expect([a.left(), a.texts('.shop-note')]).toEqual([[`${ALL}개 남음`, '없음', `${ALL}개 남음`], ['아직 원판에 앉히지 않았습니다. 앉히면 원판마다 남은 부품이 보입니다.']]);
    a.press('.shop-seat');
    await vi.waitFor(() => expect(a.box().querySelector('.shop-sheet')).not.toBeNull(), { interval: 5 });
    const chips = (): number[] => a.texts('.shop-chip small').map((s) => (s === '✓' ? 0 : Number(s)));
    const first = chips();
    expect(first.reduce((n, v) => n + v, 0)).toBe(ALL);
    // 원판의 부품 하나 → 그 장과 모두가 하나씩
    a.press('.shop-piece');
    expect([a.left()[0], chips()[0], a.box().querySelector('.shop-piece')!.getAttribute('aria-pressed'), a.box().querySelector('.shop-done')!.getAttribute('d')]).toEqual([`${ALL - 1}개 남음`, first[0]! - 1, 'true', expect.stringMatching(/z$/)]);
    // 그 장 모두
    a.press('.shop-all');
    expect([a.left()[0], chips()[0]]).toEqual([`${ALL - first[0]!}개 남음`, 0]);
    a.press('.shop-undo');
    expect([a.left()[0], a.texts('.shop-said')]).toEqual([`${ALL - 1}개 남음`, [`되돌렸습니다 · 부품 ${first[0]! - 1}개 · 잘랐음`]]);
    a.press('.shop-piece');
    expect([a.left()[0], a.box().querySelector('.shop-done')!.getAttribute('d')]).toEqual([`${ALL}개 남음`, '']);
    // 부품: 옆판 줄은 여섯. 하나씩 더하고 뺀다
    a.press('.shop-tab', 1);
    const side = a.list.rows.findIndex((r) => r.count === 6);
    const row = (): string => a.box().querySelector(`[data-shop="row-${side}"]`)!.parentElement!.querySelector('.shop-n')!.textContent!;
    const by = (what: string): void => a.box().querySelector<HTMLElement>(`[data-shop="${what}-${side}-1"]`)!.click();
    by('plus');
    by('plus');
    expect(row()).toBe('2 / 6');
    by('less');
    expect([row(), a.left()[0]]).toEqual(['1 / 6', `${ALL - 1}개 남음`]);
    // 조립한 부품은 이미 잘랐다: 가구에서 그 가구의 것만
    a.press('.shop-stage', 2);
    a.press('.shop-tab', 2);
    expect(a.texts('.shop-unit > b')).toEqual(['가구 1 · 가', '가구 2 · 나', '가구 3 · 다']);
    a.press('.shop-unit', 1);
    expect(a.texts('.shop-head p')).toEqual(['조립할 것 6개 남음 · 모두 6개']);
    for (let k = 0; k < 6; k++) a.press('.shop-plus:not([disabled])');
    expect([a.texts('.shop-head p'), a.left()[2]]).toEqual([['모두 조립함 · 모두 6개'], `${ALL - 6}개 남음`]);
    a.press('.shop-tab', 2);
    expect(a.texts('.shop-unit', a.box())[1]).toBe('가구 2 · 나모두 잘랐음가공할 것 없음모두 조립함');
    // 가구마다 남은 자를 것의 합이 모두와 같다
    const cut = a.texts('.shop-unit > span:nth-of-type(1)').map((s) => Number(/\d+/.exec(s)?.[0] ?? 0));
    expect(`${cut.reduce((n, v) => n + v, 0)}개 남음`).toBe(a.left()[0]);
  });
  it('번호를 치면 그 부품의 도면과 남은 수, 든 가구가 나오고, 3D에서 보면 돌아올 단추가 뜬다. 없는 번호는 말한다', async () => {
    const a = await open();
    await a.view.open();
    a.find('99');
    expect([a.box().querySelector<HTMLElement>('.nest-error')!.hidden, a.box().querySelector('.shop-input')!.getAttribute('aria-invalid')]).toEqual([false, 'true']);
    const no = a.list.rows.findIndex((r) => r.count === 6) + 1;
    a.find(` ${no} (3/6)`);
    expect([a.texts('.shop-head h3')[0]!.split(' · ')[0], a.texts('.shop-n'), a.texts('.shop-where'), a.box().querySelectorAll('.shop-draw svg').length]).toEqual([`${no}번`, ['0 / 6', '가공할 것 없음', '0 / 6'], ['든 가구 가구 1 · 가 × 2, 가구 2 · 나 × 2, 가구 3 · 다 × 2'], 1]);
    // 축척은 종이의 것이라 화면에는 적지 않는다
    expect(a.texts('.draw-cap').join()).not.toContain('축척');
    a.press('.shop-3d');
    expect([document.querySelector('.shop'), a.calls, a.stage.querySelector('.shop-return')]).toEqual([null, ['패널 닫음', `강조 ${no - 1}`], document.activeElement]);
    a.stage.querySelector<HTMLElement>('.shop-return')!.click();
    await vi.waitFor(() => expect(document.querySelector('.shop')).not.toBeNull(), { interval: 5 });
    expect([a.stage.childElementCount, a.texts('.shop-draw .draw-name').length]).toEqual([0, 1]);
    // Esc는 부품에서 목록으로, 한 번 더면 닫는다
    const esc = (): boolean => a.box().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    esc();
    expect(a.box().querySelector('.shop-draw')).toBeNull();
    esc();
    expect([document.querySelector('.shop'), a.root.hasAttribute('inert')]).toEqual([null, false]);
  });
  it('3D에는 남은 것만: 표시한 부품의 면을 숨기고 끄면 되돌린다. 목록에 없는 것은 숨기지 않는다', async () => {
    const a = await open();
    await a.view.open();
    a.press('.shop-tab', 1);
    a.press('.shop-plus');
    a.press('.shop-close');
    const only = a.root.querySelector<HTMLInputElement>('.shop-hide')!;
    const hid = (): number => { const m = new Map<number, { start: number; count: number }[]>(); a.view.cover(m); return [...m].reduce((n, [item, l]) => n + (item < scene.meshes.length ? l.reduce((s, x) => s + x.count, 0) : 0), 0); };
    expect([hid(), a.view.hiding]).toEqual([0, false]);
    only.click();
    // 네모난 판 하나는 삼각형 열둘
    expect([hid(), a.view.hiding, a.calls]).toEqual([12, true, ['3D']]);
    expect(apartsOf(a.d, a.list)).toHaveLength(ALL);
    only.click();
    expect(hid()).toBe(0);
  });
  it('다시 열면 표시가 남아 있고, 파일로 옮겨 읽거나 모두 지우고 되돌린다. 화면이 꺼지지 않게 하지 못하면 말한다', async () => {
    const a = await open();
    await a.view.open();
    await vi.waitFor(() => expect(a.texts('.shop-awake')[0]).toContain('꺼지지 않게 할 수 없습니다'), { interval: 5 });
    a.press('.shop-tab', 1);
    a.press('.shop-plus');
    a.press('.shop-plus');
    a.press('.shop-close');
    a.view.end();
    let released = 0;
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator) as object, { wakeLock: { request: () => Promise.resolve({ release: () => (released++, Promise.resolve()) }) } }));
    const b = await open();
    expect([b.view.any, b.texts('.nest-lots li', b.root)[0]]).toEqual([true, `자를 것 ${ALL - 2}개 남음 · 모두 ${ALL}개`]);
    await b.view.open();
    await vi.waitFor(() => expect(b.texts('.shop-awake')[0]).toBe('이 화면을 보는 동안에는 화면이 꺼지지 않습니다.'), { interval: 5 });
    b.press('.shop-close');
    expect(released).toBe(1);
    const text = b.furn.workText()!;
    b.root.querySelector<HTMLElement>('.shop-clear')!.click();
    expect([b.view.any, document.activeElement!.className]).toEqual([false, 'mini-btn shop-undo-tab']);
    b.root.querySelector<HTMLElement>('.shop-undo-tab')!.click();
    expect(b.view.any).toBe(true);
    b.view.end();
    // 다른 기기(기억한 것이 없음)에서 읽는다
    localStorage.clear();
    const c = await open();
    expect(c.view.any).toBe(false);
    const read = async (text: string): Promise<string[]> => { await (c.view as unknown as { read(f: { text(): Promise<string> }): Promise<void> }).read({ text: () => Promise.resolve(text) }); return c.texts('.shop-told p', c.root); };
    expect(await read('{"app":"다른 것"}')).toEqual(['작업장의 표시를 저장한 파일이 아닙니다.']);
    expect(await read(text)).toEqual(['표시 2개를 읽었습니다. 부품 번호와 가구 번호도 그 기기의 것을 씁니다.']);
    expect(c.texts('.nest-lots li', c.root)[0]).toBe(`자를 것 ${ALL - 2}개 남음 · 모두 ${ALL}개`);
  });
});
