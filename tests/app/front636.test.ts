// @vitest-environment jsdom
/**
 * 636차: 「앞판의 줄과 틈 맞추기」의 화면(src/app/frontview.ts · frontstore.ts) — 어긋난 줄과 섞인 틈을 보이고, 맞출 장과 틈을 고르면 경첩과 레일까지 옮긴 가구를 연다. 셈의 답은 tests/fronts636.test.ts
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import type { Kept } from '../../src/app/keep';
import { PlatesView } from '../../src/app/platesview';
import type { FacesAsk, FitAsk, PastAsk, PlateList } from '../../src/app/protocol';
import { fittedPlates, sceneToPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { type Scene, scopeOf } from '../finishents';
import { carcass, door, fronted } from '../frontents';

/** 문 하나짜리 장 넷. 둘째는 윗변이 3 낮고, 셋째는 위아래로 나뉘어 사이가 40 높고, 넷째는 그 줄의 기준이다 */
const pins = (...cups: number[]): [number, number][] => cups.flatMap((z): [number, number][] => [[-523, z - 16], [-523, z + 16]]);
let scene: Scene;
beforeAll(() => {
  scene = fronted([
    ['가장', [...carcass('가', 0, 600, [pins(202, 718), []]), door('가문', [1.5, 598.5, 102, 818], 'left', [202, 718])]],
    ['나장', [...carcass('나', 600, 600, [pins(202, 715), []]), door('나문', [601.5, 1198.5, 102, 815], 'left', [202, 715])]],
    ['다장', [...carcass('다', 1200, 600, [pins(202, 440, 642, 718), []]), door('다아래문', [1201.5, 1798.5, 102, 538], 'left', [202, 440]), door('다위문', [1201.5, 1798.5, 542, 818], 'left', [642, 718])]],
    ['라장', [...carcass('라', 1800, 600, [pins(202, 400, 602, 718), []]), door('라아래문', [1801.5, 2398.5, 102, 498], 'left', [202, 400]), door('라위문', [1801.5, 2398.5, 502, 818], 'left', [602, 718])]],
  ]);
});
let view: PlatesView;
afterEach(() => { view.drop(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const at = <E extends HTMLElement = HTMLInputElement>(k: string): E => $<E>(`[data-front="${k}"]`);
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const wait = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5, timeout: 10_000 });
const type = (k: string, v: string): void => { const x = at(k); x.value = v; x.dispatchEvent(new Event('change')); };
const tick = (x: HTMLInputElement): void => { x.checked = !x.checked; x.dispatchEvent(new Event('change')); };
const kept = (): Partial<Kept> => (view as unknown as { furn: { kept: Kept | null } }).furn.kept ?? {};
const inner = (): PlateList => (view as unknown as { inner: { view: { list: PlateList } } }).inner.view.list;
const sizes = (names: RegExp): string[] => inner().rows.flatMap((r) => (r.names.some((n) => names.test(n)) ? [`${[...r.names].sort().join('+')} ${r.size.map((v) => +v.toFixed(1)).join('×')}`] : [])).sort();
let docs = 0;
const open = async (): Promise<void> => {
  const d: SkpDoc = Object.assign(createDoc('부엌.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(7).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: { fit: FitAsk | { faces: FacesAsk }; past?: PastAsk[] }) => ({ blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } })) as object) }) });
  await view.start();
  $('.plate-front').click();
  await wait(() => at('gap'));
};

it('조금 어긋난 줄만 저절로 맞추고, 일부러 다른 줄은 켤 때 맞춘다. 틈을 넣어 맞춘 가구를 연다', async () => {
  await open();
  const lines = (): string[] => texts('.facing .row-holes li > div > span');
  expect([lines(), texts('.facing h4 + p')[0]]).toEqual([['가구 2 · 나장 · 가로 줄 · 2. 나문 · −3 mm', '3. 다아래문, 4. 다위문 · 옆 장의 줄보다 40 mm 높음'], '3 mm (5곳) · 4 mm (2곳) → 3 mm (5곳) · 4 mm (2곳)']);
  expect(texts('.facing tbody tr').map((x) => x.replace(/\s+/g, ' '))).toEqual(['2나문597 × 713 → 597 × 716 mm경첩 +3 mm']);
  tick([...document.querySelectorAll<HTMLInputElement>('.facing .row-holes input')].at(-1)!);
  await wait(() => expect(document.querySelectorAll('.facing tbody tr').length).toBe(3));
  type('gap', '3');
  await wait(() => expect(texts('.facing h4 + p')[0]).toBe('3 mm (5곳) · 4 mm (2곳) → 3 mm (7곳)'));
  at<HTMLButtonElement>('open').click();
  await wait(() => $('.plate-back'));
  // 사이 [498, 502]를 3으로: 아래 문의 윗변 498.5, 위 문의 아랫변 501.5
  expect([sizes(/문/), kept().deeds, kept().front?.gap, kept().front?.turn.length]).toEqual([['가문+나문 716×597×18', '다아래문+라아래문 597×396.5×18', '다위문+라위문 597×316.5×18'], ['front'], 3, 2]);
});

it('안 되면 까닭을 말하고 열지 않는다. 읽을 수 없는 값은 그 칸에 말한다', async () => {
  await open();
  const names = [...at<HTMLSelectElement>('ref').options].map((o) => o.textContent);
  expect(names.slice(0, 2)).toEqual(['가장 길게 이어진 줄', '가구 1 · 가장']);
  type('gap', 'x');
  expect([at('gap').getAttribute('aria-invalid'), $('#front-error').hidden]).toEqual(['true', false]);
  type('gap', '30');
  // 틈 30은 나란한 두 문을 13.5씩 줄여, 옆판의 반(18 가운데 16.5)을 덮던 것이 3만 덮는다
  type('lap', '5');
  await wait(() => expect(texts('.facing .niche-bad li')[0]).toBe('1. 가문: 몸통을 덮는 폭이 2 mm 모자람'));
  expect([at<HTMLButtonElement>('open').disabled, at<HTMLButtonElement>('try').disabled]).toEqual([true, true]);
  // 경첩과 레일을 그대로 두면 문만 커지고 경첩은 적히지 않는다. 넣은 것이 없어도 지으면 함께 고치는 것에 든다
  type('gap', '');
  type('lap', '');
  tick(at('hold'));
  await wait(() => expect(texts('.facing tbody tr').map((x) => x.replace(/\s+/g, ' '))).toEqual(['2나문597 × 713 → 597 × 716 mm']));
  tick(at('hold'));
  await wait(() => expect(kept().front).toBe(undefined));
  at<HTMLButtonElement>('open').click();
  await wait(() => $('.plate-back'));
  expect([kept().deeds, kept().front?.limit, sizes(/나문/)]).toEqual([['front'], 5, ['가문+나문 716×597×18']]);
});
