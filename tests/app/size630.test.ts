// @vitest-environment jsdom
/**
 * 630차: 「함께 고치는 것」의 크기 바꾸기(src/app/resizeview.ts · sizestore.ts · platesview.ts, 워커의 fittedPlates past)와, 가구의 묶음에 든 상판을 벽까지 깎기(fittops.ts). 워커 대신 같은 함수를 바로 부른다. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetSites } from '../../src/app/fitstore';
import type { Kept } from '../../src/app/keep';
import { PlatesView } from '../../src/app/platesview';
import type { FitAsk, PastAsk, PlateList, SizeAsk } from '../../src/app/protocol';
import { resetTops } from '../../src/app/topstore';
import { fittedPlates, sceneToPlates, sizedPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { cabinet, kitchen, type Part } from '../deedents';
import { type Scene, scopeOf } from '../finishents';

/** 폭 600의 아래장 하나. 상판(600 × 580 × 30, 앞으로 20 나옴)이 장의 묶음 안에 있다. row(631차): 폭 600과 500의 장이 붙어 있고 상판이 저마다의 묶음에 있다 */
let scene: Scene;
let one: Scene;
let row: Scene;
beforeAll(() => { const top = (w: number): Part => ['상판', [0, -20, 720], [w, 580, 30]]; row = kitchen([['A장', [0, 0, 0], [...cabinet('A', 600), top(600)]], ['B장', [600, 0, 0], [...cabinet('B', 500), top(500)]]]); one = kitchen([['A장', [0, 0, 0], [...cabinet('A', 600), ['상판', [0, -20, 720], [600, 580, 30]] as Part]]]); });
let view: PlatesView;
afterEach(() => { view.drop(); resetSites(); resetTops(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const type = (q: string, v: string): void => { const x = $<HTMLInputElement>(q); x.value = v; x.dispatchEvent(new Event('change')); };
const until = (what: () => unknown): Promise<void> => vi.waitFor(() => { if (!what()) throw new Error('아직'); }, { interval: 5, timeout: 5000 });
let docs = 0;
const open = async (now = one): Promise<void> => {
  scene = now;
  document.body.replaceChildren();
  const d: SkpDoc = Object.assign(createDoc('부엌.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(3).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: { size: SizeAsk } | { fit: FitAsk; past?: PastAsk[] }) => ({ blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await ('size' in ask ? sizedPlates : fittedPlates)(scene, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } })) as object) }) });
  await view.start();
};
interface Inside { list: PlateList; furn: { kept: Kept | null } }
const inner = (): Inside => (view as unknown as { inner: { view: Inside } }).inner.view;
const rows = (): string[] => inner().list.rows.flatMap((r) => (r.names.some((n) => /상판|필러|밑판/.test(n)) ? [`${r.names.map((n) => n.replace(/\(.*/, '')).sort().join('+')} ×${r.count} ${r.size.map((v) => Math.round(v * 10) / 10).join('×')}${r.holes ? ` 구멍 ${r.holes}` : ''}`] : [])).sort();
/** 조명(632차, light632.test.ts), 위에서 놓는 기구(633차, drop633.test.ts), 이어진 장의 폭 나누기(634차, row634.test.ts)는 빼고 */
const deeds = (): string[] => texts('.deeds li').filter((x) => !/^(?:가구 속의 조명|위에서 놓는|이어진 장|장 안의|앞판의 줄|짠 문의)/.test(x)).map((x) => x.replace(/고치기|빼기|더하기/g, ''));
const state = (...l: string[]): Promise<void> => vi.waitFor(() => expect(deeds()).toEqual(l.map((x, k) => ['크기를 바꾼 가구', '현장 벽에 맞추기', '콘센트와 전선 구멍', '상판을 나누고 잇기'][k] + x)), { interval: 5, timeout: 5000 });
const size = async (w: string, how = 'open'): Promise<void> => {
  await until(() => document.querySelector('[data-size="to-0"]'));
  type('[data-size="to-0"]', w);
  $('[data-size="go"]').click();
  await until(() => document.querySelector('[data-size="open"]'));
  $(`[data-size="${how}"]`).click();
};

it('크기를 바꾼 가구를 벽에 맞추고 구멍을 낸다. 크기를 고치면 뒤의 것을 새 크기에서 다시 셈하고, 빼면 처음 크기에서 한다', async () => {
  await open();
  $('.plate-resize').click();
  await size('700');
  await state('완료', '', '', '');
  expect(rows()).toEqual(['A밑판 ×1 664×560×18', '상판 ×1 700×580×30']);
  // 벽 750: 두 끝에서 25씩 남는다. 묶음 안의 상판도 벽까지 넓힌다
  $('.plate-fit').click();
  await until(() => document.querySelector('[data-fit="open"]'));
  const square = { a: '400', b: '600', c: '721.11' };
  for (const k of [0, 1, 2]) { type(`[data-fit="widths-${k}-w"]`, '750'); type(`[data-fit="widths-${k}-l"]`, '50'); for (const side of ['back', 'front']) type(`[data-fit="floor-${k}-${side}"]`, '1000'); type(`[data-fit="bow-${k}-x"]`, String(375 * k)); type(`[data-fit="floor-${k}-x"]`, String(375 * k)); type(`[data-fit="bow-${k}-out"]`, '0'); }
  for (const k of [0, 1]) for (const [c, v] of Object.entries(square)) type(`[data-fit="corner-${k}-${c}"]`, v);
  expect($<HTMLInputElement>('[data-fit^="top-"]').checked).toBe(true);
  $('[data-fit="open"]').click();
  await state('완료', '완료', '', '');
  expect(rows()).toEqual(['A밑판 ×1 664×560×18', '상판 ×1 750×580×30', '오른쪽 필러+왼쪽 필러 ×2 720×25×18']);
  // 상판의 오른쪽 끝에서 100에 지름 60
  $('.plate-hole').click();
  await until(() => document.querySelector('[data-hole="add"]'));
  $('[data-hole="add"]').click();
  const pick = (q: string, text: RegExp): void => { const x = $<HTMLSelectElement>(q); x.selectedIndex = [...x.options].findIndex((o) => text.test(clean(o.textContent!))); x.dispatchEvent(new Event('change')); };
  pick('[data-hole="0-plank"]', /상판/);
  pick('[data-hole="0-fx"]', /오른쪽/);
  for (const [k, v] of [['w', '60'], ['x', '100'], ['y', '200']]) type(`[data-hole="0-${k}"]`, v!);
  $('[data-hole="open"]').click();
  await state('완료', '완료', '완료', '');
  expect(rows()).toEqual(['A밑판 ×1 664×560×18', '상판 ×1 750×580×30 구멍 1', '오른쪽 필러+왼쪽 필러 ×2 720×25×18']);
  // 폭을 650으로: 벽까지의 틈이 50씩으로 늘어, 필러와 상판을 다시 셈한다
  $('[data-deed="고치기 size"]').click();
  await until(() => document.querySelector('[data-size="to-0"]'));
  expect($<HTMLInputElement>('[data-size="to-0"]').value).toBe('700');
  await size('650');
  await state('완료', '완료', '완료', '');
  expect(rows()).toEqual(['A밑판 ×1 614×560×18', '상판 ×1 750×580×30 구멍 1', '오른쪽 필러+왼쪽 필러 ×2 720×50×18']);
  $('[data-deed="빼기 size"]').click();
  await vi.waitFor(() => expect(rows()).toEqual(['A밑판 ×1 564×560×18', '상판 ×1 750×580×30 구멍 1', '오른쪽 필러+왼쪽 필러 ×2 720×75×18']), { interval: 5, timeout: 5000 });
  await state('', '완료', '완료', '');
  // 구멍은 바꾼 가구의 끝에서 75(100에서 벽까지 넓힌 25를 뺀 것)를 지킨다: 75 넓힌 지금의 끝에서는 150이다
  $('[data-deed="고치기 hole"]').click();
  await until(() => document.querySelector('[data-hole="0-x"]'));
  expect($<HTMLInputElement>('[data-hole="0-x"]').value).toBe('150');
});

it('632차: 셈이 여러 번 나뉘어 도는 느린 기기에서도, 가구를 다 나눈 다음에 크기의 칸을 펴고 뒤의 구멍까지 다시 낸다', async () => {
  // 시계를 부를 때마다 40 ms씩 가게 하면 시간을 보고 쉬는 셈이 걸음마다 쉰다
  let t = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => (t += 40));
  await open();
  $('.plate-resize').click();
  await size('700');
  await state('완료', '', '', '');
  $('.plate-hole').click();
  await until(() => document.querySelector('[data-hole="add"]'));
  $('[data-hole="add"]').click();
  const plank = $<HTMLSelectElement>('[data-hole="0-plank"]');
  plank.selectedIndex = [...plank.options].findIndex((o) => /상판/.test(clean(o.textContent!)));
  plank.dispatchEvent(new Event('change'));
  for (const [k, v] of [['w', '60'], ['x', '100'], ['y', '200']]) type(`[data-hole="0-${k}"]`, v!);
  $('[data-hole="open"]').click();
  await state('완료', '', '완료', '');
  $('[data-deed="고치기 size"]').click();
  await until(() => document.querySelector('[data-size="to-0"]'));
  await size('650');
  await state('완료', '', '완료', '');
  expect(rows()).toEqual(['A밑판 ×1 614×560×18', '상판 ×1 650×580×30 구멍 1']);
});

it('631차: 가구가 여럿이면 나머지를 그대로 두고 하나만 바꾼 부품표를 연다. 뒤의 고침도 나머지까지 든 채로 하고, 겹치거나 벌어진 옆 장을 말한다', async () => {
  await open(row);
  $('.plate-resize').click();
  await size('700', 'all');
  await state('완료', '', '', '');
  expect(rows()).toEqual(['A밑판 ×1 664×560×18', 'B밑판 ×1 560×464×18', '상판 ×1 580×500×30', '상판 ×1 700×580×30']);
  // 옆 장은 옮기지 않는다: 600에 있던 옆판을 100 파고든다. 되돌아가 500으로 줄이면 100 벌어진다
  $('[data-deed="고치기 size"]').click();
  await until(() => document.querySelector('[data-size="go"]:not(:disabled)'));
  $('[data-size="go"]').click();
  await until(() => document.querySelector('[data-size="all"]'));
  const near = (): string[] => texts('.resize .sum-row').filter((x) => /겹침|벌어짐/.test(x)).map((x) => x.replace(/^.*?:/, ''));
  expect(near()).toEqual([' 이 가구와 오른쪽 끝에서 100 mm 겹침']);
  await size('500', 'all');
  await state('완료', '', '', '');
  // 긴 쪽이 바뀐 판은 처음의 결을 지켜 앉히므로, 크기가 같아도 B장의 것과 따로 센다(615차)
  expect(rows()).toEqual(['A밑판 ×1 560×464×18', 'B밑판 ×1 560×464×18', '상판 ×1 580×500×30', '상판 ×1 580×500×30']);
  // 구멍을 내도 B장이 남는다
  $('.plate-hole').click();
  await until(() => document.querySelector('[data-hole="add"]'));
  $('[data-hole="add"]').click();
  const pick = (q: string, text: RegExp): void => { const x = $<HTMLSelectElement>(q); x.selectedIndex = [...x.options].findIndex((o) => text.test(clean(o.textContent!))); x.dispatchEvent(new Event('change')); };
  pick('[data-hole="0-plank"]', /A밑판/);
  for (const [k, v] of [['w', '60'], ['x', '100'], ['y', '200']]) type(`[data-hole="0-${k}"]`, v!);
  $('[data-hole="open"]').click();
  await state('완료', '', '완료', '');
  expect(rows()).toEqual(['A밑판 ×1 560×464×18 구멍 1', 'B밑판 ×1 560×464×18', '상판 ×1 580×500×30', '상판 ×1 580×500×30']);
  // 이 가구만 보기로 고르면 나머지는 없고, 기억한 것도 그렇다
  $('[data-deed="고치기 size"]').click();
  await until(() => document.querySelector('[data-size="go"]:not(:disabled)'));
  // 고친 다음 다시 짓기 전에는 100 벌어진 것을 말하고 있다
  type('[data-size="to-0"]', '500');
  $('[data-size="go"]').click();
  await until(() => document.querySelector('[data-size="all"]'));
  expect(near()).toEqual([' 이 가구의 오른쪽 끝에서 100 mm 벌어짐']);
  await size('650');
  await state('완료', '', '완료', '');
  expect(rows().map((x) => x.replace(/ 구멍 1$/, ''))).toEqual(['A밑판 ×1 614×560×18', '상판 ×1 650×580×30']);
});
