// @vitest-environment jsdom
/**
 * 635차: 줄째로 높이를 바꾸고(src/app/rowview.ts) 그 가구를 SketchUp이 여는 파일로 저장하는 화면(src/app/backview.ts · platesview.ts toggleBack). 셈은 tests/rise635.test.ts · tests/back635.test.ts. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import * as exporter from '../../src/app/exporter';
import type { Kept } from '../../src/app/keep';
import { PlatesView } from '../../src/app/platesview';
import type { BackReport, PlateAsk } from '../../src/app/protocol';
import { readDae } from '../../src/convert/daeread';
import { fittedPlates, sceneToPlates, sizedPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { skpToScene } from '../../src/index';
import { cabinet, type Group, kitchenBytes, type Part } from '../deedents';
import { type Scene, scopeOf } from '../finishents';

/** 아래장 600 · 800(A · B)과 이어진 상판(1,400 × 600, 앞으로 20 나옴), 벽장 1,400(P, 밑면 1,400) */
const wall: Part[] = [['P옆판', [0, 0, 0], [18, 330, 700]], ['P옆판', [1382, 0, 0], [18, 330, 700]], ['P밑판', [18, 0, 0], [1364, 330, 18]], ['P뒤판', [18, 310, 18], [1364, 9, 682]]];
const GROUPS: Group[] = [['A장', [0, 0, 0], cabinet('A', 600)], ['B장', [600, 0, 0], cabinet('B', 800)], ['P장', [0, 230, 1400], wall]];
let scene: Scene;
beforeAll(() => { scene = skpToScene(kitchenBytes(GROUPS, [['상판', [0, -20, 720], [1400, 600, 30]]]), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true }); });
let view: PlatesView;
/** 워커의 답에 손대기 */
let bend: (r: BackReport) => void = () => {};
afterEach(() => { view.drop(); bend = () => {}; vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const wait = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5, timeout: 10_000 });
const type = (k: string, v: string): void => { const x = $<HTMLInputElement>(`[data-lineup="${k}"]`); x.value = v; x.dispatchEvent(new Event('change')); };
const press = async (q: string): Promise<void> => { await wait(() => expect($<HTMLButtonElement>(q).disabled).toBe(false)); $(q).click(); };
const saved = (): { name: string; blob: Blob }[] => vi.mocked(exporter.downloadBlob).mock.calls.map(([blob, name]) => ({ name, blob }));
/** jsdom의 Blob에는 text()가 없다 */
const textOf = (b: Blob): Promise<string> => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.readAsText(b); });
let docs = 0;
const open = async (): Promise<void> => {
  const d: SkpDoc = Object.assign(createDoc('우리 부엌.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(9).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: Partial<PlateAsk>) => { const r = await (ask.size ? sizedPlates : fittedPlates)(scene, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } }); if (r.back) bend(r.back); return { blob: new Blob([r.data]), name: 'a.dxf', ...(r as object) }; } });
  vi.spyOn(exporter, 'downloadBlob').mockImplementation(() => {});
  await view.start();
  $('.plate-lineup').click();
  await wait(() => $('[data-lineup="high"]'));
};
const kept = (): Kept => (view as unknown as { furn: { kept: Kept } }).furn.kept;
const sizes = (): string[] => [...document.querySelectorAll('.lineup .row-table')][1] ? [...[...document.querySelectorAll('.lineup .row-table')][1]!.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((td) => clean(td.textContent!)).join(' | ')) : [];

it('줄째로 높이를 넣으면 장마다의 새 높이와 벽장까지의 사이를 보이고, 연 가구를 SketchUp이 여는 파일과 달라진 것의 글로 저장한다', async () => {
  await open();
  expect(texts('.lineup .hint').some((x) => x === '지금 가장 많은 장: 높이 720 mm, 몸통의 깊이 560 mm')).toBe(true);
  type('high', '800');
  await wait(() => expect(sizes()).toEqual(['1 | 가구 1 · A장 | 720 mm → 800 mm | 560 mm', '2 | 가구 3 · B장 | 720 mm → 800 mm | 560 mm']));
  expect(texts('.lineup .paint-live > p')).toEqual(expect.arrayContaining(['이 줄의 윗면(상판)과 위의 벽장 사이: 650 → 570 mm', '문과 서랍의 앞판은 장마다 따로 고르게 늘거나 줄어듭니다. 나뉨이 다른 장끼리는 맞던 줄이 어긋날 수 있으니, 이 줄로 본 다음 「앞판의 줄과 틈 맞추기」에서 맞추세요.']));
  await press('[data-lineup="open"]');
  await press('.plate-dae');
  await press('[data-back="make"]');
  await wait(() => $('[data-back="save"]'));
  // 놓은 부품 열다섯 가운데 옆판은 장마다 둘이 같은 것이다: 열둘
  expect([kept().row?.high, kept().deeds, texts('.back-box > div:last-child > p')[0]]).toEqual([800, ['row'], '다시 읽어 견주었습니다. 놓인 것 18개, 컴포넌트 12가지(여러 번 쓴 것 3가지), 재질 0가지의 자리와 크기, 넓이, 부피, 이름이 화면의 가구와 같습니다.']);
  expect(texts('.back-box .nest-lots li').filter((x) => /A장|상판|A옆판/.test(x))).toEqual(['가구 1 · A장: 높이 720 → 800 mm', 'A옆판 × 2: 720 × 560 × 18 mm → 800 × 560 × 18 mm']);
  await press('[data-back="save"]');
  await press('[data-back="note"]');
  const [file, note] = saved();
  const got = readDae(await textOf(file!.blob));
  const top = got.roots.find((p) => p.name === '상판')!.pts.map((p) => Math.round(p[2] * 25.4));
  // 상판 720 ~ 750이 80 올라간다
  expect([file!.name, note!.name, Math.min(...top), Math.max(...top)]).toEqual(['우리 부엌 · 줄의 높이나 깊이를 바꾼 것.dae', '우리 부엌 · 줄의 높이나 깊이를 바꾼 것-changes.txt', 800, 830]);
  const said = clean(await textOf(note!.blob)).split('\r\n');
  expect([said[1], said.includes('- 가구 3 · B장: 높이 720 → 800 mm')]).toEqual(['한 고침: 이어진 장의 폭 나누기', true]);
});

it('벽장과 겹치는 높이는 어느 것이 얼마인지 말하고 열지 않는다. 다시 읽은 것이 다르면 저장할 것이 없고, 담을 것을 고치면 처음부터 다시 만든다', async () => {
  await open();
  type('high', '1410');
  await wait(() => expect(texts('.lineup .niche-bad li')).toEqual(['1. 가구 1 · A장, 가구 2 · P장: 서로 10 mm 겹침', '2. 가구 3 · B장, 가구 2 · P장: 서로 10 mm 겹침', '상판, 가구 2 · P장: 서로 40 mm 겹침']));
  expect($<HTMLButtonElement>('[data-lineup="open"]').disabled).toBe(true);
  type('high', '');
  type('deep', '600');
  await press('[data-lineup="open"]');
  await press('.plate-dae');
  bend = (r) => { r.wrong = [{ why: 'volume', name: 'A옆판' }]; };
  await press('[data-back="make"]');
  await wait(() => expect(texts('.back-box [role="alert"]')).toEqual(['지은 파일을 다시 읽어 보니 화면의 가구와 달라 저장하지 않습니다: A옆판 부피나 면의 앞뒤가 다름']));
  expect(document.querySelector('[data-back="save"]')).toBeNull();
  bend = () => {};
  // 638차: 무늬 그림을 담으면 압축 파일이고, 원근으로 비튼 무늬의 면을 센다
  bend = (r) => { [r.split, r.images, r.warped] = [3, 2, 1]; };
  $('[data-back="only"]').click();
  expect(texts('.back-box [role="alert"]')).toEqual([]);
  await press('[data-back="make"]');
  await wait(() => $('[data-back="save"]'));
  // 벽장(P장의 부품 넷)은 그대로라 빠진다: 가구 둘과 부품 열, 상판
  expect(texts('.back-box > div:last-child > p')[0]).toContain('놓인 것 13개');
  expect(texts('.back-box .nest-lots li')).toContain('구멍이 있거나 오목한 면 3개: 조각으로 나눠 적습니다. 가져올 때 「Merge Coplanar Faces」를 켜 두세요. 끄면 나눈 선이 남습니다');
  expect(texts('.back-box .nest-lots li')).toContain('원근으로 비튼 무늬가 있는 면 1개: 세모로 나눠 적습니다. 세모 속의 무늬는 조금 달라질 수 있습니다');
  await press('[data-back="save"]');
  expect([saved()[0]!.name, texts('.back-box p').filter((x) => /무늬 그림 2장|textures/.test(x)).length]).toEqual(['우리 부엌 · 줄의 높이나 깊이를 바꾼 것.zip', 2]);
  $('.plate-dae').click();
  expect(document.querySelector('.back-box')).toBeNull();
});
