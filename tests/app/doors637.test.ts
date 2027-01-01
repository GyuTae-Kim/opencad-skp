// @vitest-environment jsdom
/**
 * 637차: 「짠 문의 홈과 장부」의 화면(src/app/doorview.ts) — 보이는 대로만 그린 문의 잘못을 말하고, 홈의 깊이와 여유를 넣으면 자를 크기를 내고 그 가구를 연다. 조립 설명서는 가로 → 알판 → 세로의 차례다. 「앞판의 줄과 틈 맞추기」에서도 짠 문을 맞춘다. 셈의 답은 tests/frames637.test.ts · tests/doors637.test.ts
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import type { Kept } from '../../src/app/keep';
import { PlatesView } from '../../src/app/platesview';
import type { FacesAsk, FitAsk, PastAsk, PlateList } from '../../src/app/protocol';
import { fittedPlates, sceneToPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { type Scene, scopeOf } from '../finishents';
import { type Box, carcass, door, fronted } from '../frontents';

/** 폭 600의 장 셋: 보이는 대로만 그린 문 둘과(둘째는 윗변이 3 낮다), 한 장으로 된 문. 울거미 60 · 두께 20, 알판은 두께 6 */
const butt = (k: string, [u0, u1, z0, z1]: readonly [number, number, number, number], cups: readonly number[]): Box[] => {
  const box = (name: string, x0: number, x1: number, a: number, b: number, y = [-582, -562]): Box => ({ name: `${k}${name}`, lo: [x0, y[0]!, a], hi: [x1, y[1]!, b] });
  return [{ ...box('왼세로', u0, u0 + 60, z0, z1), holes: cups.map((z) => ({ on: 1 as const, at: [u0 + 22.5, z] as [number, number], r: 17.5, deep: 12, hi: true })) }, box('오른세로', u1 - 60, u1, z0, z1), box('아래가로', u0 + 60, u1 - 60, z0, z0 + 60), box('위가로', u0 + 60, u1 - 60, z1 - 60, z1), box('알판', u0 + 60, u1 - 60, z0 + 60, z1 - 60, [-575, -569])];
};
const pins = (...cups: number[]): [number, number][] => cups.flatMap((z): [number, number][] => [[-523, z - 16], [-523, z + 16]]);
let shared: Scene;
beforeAll(() => {
  shared = fronted([
    ['가장', [...carcass('가', 0, 600, [pins(202, 718), []]), ...butt('가', [1.5, 598.5, 102, 818], [202, 718])]],
    ['나장', [...carcass('나', 600, 600, [pins(202, 715), []]), ...butt('나', [601.5, 1198.5, 102, 815], [202, 715])]],
    ['다장', [...carcass('다', 1200, 600, [pins(202, 718), []]), door('다문', [1201.5, 1798.5, 102, 818], 'left', [202, 718])]],
  ]);
});
let view: PlatesView;
afterEach(() => { view.drop(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const at = <E extends HTMLElement = HTMLInputElement>(k: string): E => $<E>(`[data-door="${k}"]`);
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const wait = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5, timeout: 10_000 });
const type = (k: string, v: string): void => { const x = at(k); x.value = v; x.dispatchEvent(new Event('change')); };
const tick = (x: HTMLInputElement): void => { x.checked = !x.checked; x.dispatchEvent(new Event('change')); };
const kept = (): Partial<Kept> => (view as unknown as { furn: { kept: Kept | null } }).furn.kept ?? {};
const inner = (): PlateList => (view as unknown as { inner: { view: { list: PlateList } } }).inner.view.list;
const sizes = (names: RegExp): string[] => inner().rows.flatMap((r) => (r.names.some((n) => names.test(n)) ? [`${[...r.names].sort().join('+')} ${r.size.map((v) => +v.toFixed(1)).join('×')}`] : [])).sort();
let docs = 0;
const open = async (scene = shared): Promise<void> => {
  const d: SkpDoc = Object.assign(createDoc('부엌.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(7).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: { fit: FitAsk | { faces: FacesAsk }; past?: PastAsk[] }) => ({ blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } })) as object) }) });
  await view.start();
  $('.plate-door').click();
  await wait(() => at('deep'));
};

const choose = (k: string, v: string): void => { const x = at<HTMLSelectElement>(k); x.value = v; x.dispatchEvent(new Event('change')); };
const lists = (title: string): string[] => { const h4 = [...document.querySelectorAll('.doors-made h4')].find((x) => x.textContent === title); return h4 ? [...(h4.nextElementSibling?.querySelectorAll('li') ?? [])].map((x) => clean(x.textContent!)) : ['없음']; };
const rows = (): string[] => texts('.doors-made tbody tr').map((x) => x.replace(/\s+/g, ' '));

it('보이는 대로만 그린 문을 꼴마다 보이고, 홈의 깊이와 여유를 넣으면 자를 크기를 내어 그 가구를 연다. 조립은 가로와 알판을 짠 다음 세로다', async () => {
  await open();
  expect([rows(), lists('잘못').length, lists('살필 것').length]).toEqual([['1왼쪽 60 · 오른쪽 60 · 아래 60 · 위 60울거미 477 · 알판 477 × 596 × 6홈을 그리지 않음', '2왼쪽 60 · 오른쪽 60 · 아래 60 · 위 60울거미 477 · 알판 477 × 593 × 6홈을 그리지 않음'], 0, 4]);
  expect([lists('살필 것')[0], at<HTMLButtonElement>('open').disabled]).toEqual(['1. 597 × 716 mm (1짝): 홈을 그리지 않아 알판이 보이는 칸만큼뿐임. 홈의 깊이와 여유를 넣으면 자를 크기를 냅니다', true]);
  type('deep', '10');
  // 여유를 넣지 않았으면 짓지 않는다. 깊이보다 크면 까닭을 말한다
  await wait(() => expect([at<HTMLButtonElement>('open').disabled, kept().doors?.len.deep]).toEqual([true, 10]));
  type('room', '10');
  await wait(() => expect(texts('.doors-made .niche-bad li')).toEqual(['1. 597 × 716 mm (1짝): 여유가 홈의 깊이보다 작아야 알판이 물림', '2. 597 × 713 mm (1짝): 여유가 홈의 깊이보다 작아야 알판이 물림']));
  type('room', '2');
  await wait(() => expect(rows().slice(2, 7)).toEqual(['가왼세로716 × 60 × 20716 × 60 × 20 (홈 파기)', '가오른세로716 × 60 × 20716 × 60 × 20 (홈 파기)', '가아래가로477 × 60 × 20497 × 60 × 20', '가위가로477 × 60 × 20497 × 60 × 20', '가알판596 × 477 × 6612 × 493 × 6']));
  // 둘째 문은 그대로 둔다
  tick(at('on-1'));
  await wait(() => expect(rows().length).toBe(7));
  at<HTMLButtonElement>('open').click();
  await wait(() => $('.plate-back'));
  expect([sizes(/알판|위가로/), kept().deeds, kept().doors?.skip.length]).toEqual([['가알판 612×493×6', '가아래가로+가위가로 497×60×20', '나알판 593×477×6', '나아래가로+나위가로 477×60×20'].sort(), ['door'], 1]);
  // 조립 설명서: 세로 하나에 가로 둘을 끼우고, 트인 쪽에서 알판을 넣은 다음 남은 세로를 댄다. 세로 둘을 먼저 대면 알판을 넣을 수 없다
  $('.plate-steps').click();
  await wait(() => expect(document.querySelectorAll('.step-card').length).toBeGreaterThan(3));
  const added = texts('.step-card').flatMap((x) => { const m = /붙일 것: (.*?)(?:위|아래|왼쪽|오른쪽|앞|뒤)에서/.exec(x.replace(/\s+/g, ' ')); return m && /가(왼세로|오른세로|아래가로|위가로|알판)/.test(x) && x.includes('묶음 A') ? [m[1]!] : []; });
  expect(added).toEqual(['5번 가위가로, 가아래가로 × 2', '13번 가알판', '2번 가오른세로']);
});

it('읽을 수 없는 값은 그 칸에 말하고, 칸에 든 것을 고르면 보지 않은 것이 달라진다. 앞판 맞추기는 짠 문도 맞춘다', async () => {
  await open();
  type('swell', 'x');
  expect([at('swell').getAttribute('aria-invalid'), $('#door-error').hidden]).toEqual(['true', false]);
  type('swell', '');
  expect([$('#door-error').hidden, lists('보지 않은 것')]).toEqual([true, ['컵과 홈 사이에 남길 살을 넣지 않아, 컵이 홈을 뚫는지만 봄', '컵에서 나사까지의 높이를 넣지 않아, 나사가 장부에 걸리는지 보지 않음']]);
  choose('fill-0', 'glass');
  await wait(() => expect(Object.values(kept().doors?.fill ?? {})).toEqual(['glass']));
  choose('fill-0', '');
  await wait(() => expect(kept().doors).toBe(undefined));
  $('.plate-front').click();
  await wait(() => $('[data-front="gap"]'));
  // 둘째 문의 윗변을 3 올린다. 가운데 가로대가 없으므로 그 고르는 칸은 없다
  expect([texts('.facing tbody tr').map((x) => x.replace(/\s+/g, ' ')), document.querySelector('[data-front="middle"]')]).toEqual([['2나알판597 × 713 → 597 × 716 mm경첩 +3 mm'], null]);
  $<HTMLButtonElement>('[data-front="open"]').click();
  await wait(() => $('.plate-back'));
  expect(sizes(/나(왼세로|알판|위가로)/)).toEqual(['가아래가로+가위가로+나아래가로+나위가로 477×60×20', '가알판+나알판 596×477×6', '가왼세로+나왼세로 716×60×20']);
});

it('가운데 가로대가 있는 문에는 아직 홈을 넣지 않는다고 말하고, 앞판을 맞출 때는 가로대가 따라갈 것을 고른다. 가르지 못한 문은 까닭을 말한다', async () => {
  const two = butt('가', [1.5, 598.5, 102, 815], [202, 715]).flatMap((b) => (b.name === '가알판' ? [{ ...b, name: '가아래판', hi: [b.hi[0], b.hi[1], 400] as typeof b.hi }, { ...b, name: '가위판', lo: [b.lo[0], b.lo[1], 440] as typeof b.lo }, { ...b, name: '가가운데', lo: [b.lo[0], -582, 400] as typeof b.lo, hi: [b.hi[0], -562, 440] as typeof b.hi }] : [b]));
  // 오른쪽 장의 문은 윗가로대를 그리지 않았다
  await open(fronted([['가장', [...carcass('가', 0, 600, [pins(202, 715), []]), ...two]], ['나장', [...carcass('나', 600, 600, [pins(202, 718), []]), ...butt('나', [601.5, 1198.5, 102, 818], [202, 718]).filter((b) => b.name !== '나위가로')]], ['다장', [...carcass('다', 1200, 600, [pins(202, 718), []]), door('다문', [1201.5, 1798.5, 102, 818], 'left', [202, 718])]]]));
  expect([rows()[0], lists('울거미를 가르지 못한 문'), texts('.doors-made .nest-lots li').filter((x) => x.includes('아직')), document.querySelector('[data-door="open"]')]).toEqual(['1왼쪽 60 · 오른쪽 60 · 아래 60 · 위 60울거미 477 · 알판 477 × 315 × 6 · 칸 2개홈을 그리지 않음', ['나알판: 세로 울거미 둘과 가로 울거미 둘을 가르지 못함'], ['1. 597 × 713 mm (1짝): 가운데 가로대나 살이 있는 문에는 아직 홈과 장부를 넣지 않음'], null]);
  $('.plate-front').click();
  const middle = (): HTMLSelectElement => $<HTMLSelectElement>('[data-front="middle"]');
  await wait(() => middle());
  const front = (k: string, v: string): void => { const x = $<HTMLSelectElement>(`[data-front="${k}"]`); x.value = v; x.dispatchEvent(new Event('change')); };
  front('ref', '3');
  await wait(() => expect(texts('.facing tbody tr').map((x) => x.replace(/\s+/g, ' '))).toEqual(['1가위판597 × 713 → 597 × 716 mm경첩 +3 mm']));
  front('middle', 'hi');
  await wait(() => expect(kept().front?.middle).toBe('hi'));
  $<HTMLButtonElement>('[data-front="open"]').click();
  await wait(() => $('.plate-back'));
  // 윗변이 3 올라가고, 가로대는 위에서의 거리를 지켜 함께 올라간다: 아래 칸만 238에서 241로
  expect(sizes(/가(위판|아래판|왼세로)/)).toEqual(['가아래판 477×241×6', '가왼세로+나왼세로 716×60×20', '가위판 477×315×6']);
});
