// @vitest-environment jsdom
/**
 * 631차: 「벽에 다는 장의 고정」(src/app/hangview.ts · hangjob.ts · hangstore.ts · hangpaper.ts) — 값을 넣고 답과 자리를 읽고, 발주에 넣고, CSV와 DXF를 받고, 「가구마다 확인」과 크기를 바꾼 가구에서 다시 본다. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetSites } from '../../src/app/fitstore';
import { resetHangs } from '../../src/app/hangstore';
import type { Kept } from '../../src/app/keep';
import { matMark } from '../../src/app/loadworld';
import { editHeavy } from '../../src/app/loadstore';
import { PlatesView } from '../../src/app/platesview';
import type { SizeAsk } from '../../src/app/protocol';
import { sceneToPlates, sizedPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { cabinet, kitchen, type Part } from '../deedents';
import { type Scene, scopeOf } from '../finishents';

/**
 * 폭 800 · 깊이 560의 아래장 위, 바닥에서 1400에 폭 800 · 깊이 300 · 높이 600의 벽장. 뒤판(6)은 벽에서 18 떠 있고, 그 뒤에 두께 18 · 높이 100의 가로대가 벽에 닿는다(1882 ~ 1982)
 * 밀도 600이면 11.215 kg: 옆판 3.888 · 밑판과 윗판 4.951 · 가로대 0.825 · 뒤판 1.551
 */
const upper: Part[] = [['윗옆판', [0, 0, 0], [18, 300, 600]], ['윗옆판', [782, 0, 0], [18, 300, 600]], ['윗밑판', [18, 0, 0], [764, 300, 18]], ['윗윗판', [18, 0, 582], [764, 300, 18]], ['윗뒤판', [18, 276, 18], [764, 6, 564]], ['가로대', [18, 282, 482], [764, 18, 100]]];
let scene: Scene;
beforeAll(() => { scene = kitchen([['아래장', [0, 0, 0], cabinet('A', 800)], ['벽장', [0, 260, 1400], upper]]); });
let view: PlatesView;
afterEach(() => { view.drop(); resetSites(); resetHangs(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const type = (q: string, v: string): void => { const x = $<HTMLInputElement>(q); x.value = v; x.dispatchEvent(new Event('change')); };
const row = (): string[] => texts('.hangs .paint-table tbody > tr:first-child > *').slice(1);
const is = (want: unknown[]): Promise<void> => vi.waitFor(() => { expect(texts('.hangs [role="status"]').some((s) => s.includes('중…'))).toBe(false); expect(row()).toEqual(want); }, { interval: 5, timeout: 5000 });
let docs = 0;
it('비운 값을 말하고, 넣으면 무게와 힘, 드는 개수와 자리를 낸다. 모자라면 까닭을 말하고 두 줄로 늘린다. 발주와 확인, 크기를 바꾼 가구에도 든다', async () => {
  editHeavy(localStorage, matMark([]), '600');
  const d: SkpDoc = Object.assign(createDoc('벽장.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(5).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: { size: SizeAsk }) => ({ blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await sizedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } })) as object) }) });
  await view.start();
  $('.plate-hang').click();
  // 앱이 벽장만 고른다. 빈 값은 셈하지 않는다
  await is(['값이 비어 셈하지 않음', '11.2 kg', '–', '–', '–']);
  expect([$<HTMLInputElement>('[data-hang="unit-2-on"]').checked, document.querySelector('[data-hang="unit-1-on"]')]).toEqual([true, null]);
  $('[data-hang="fix-add"]').click();
  for (const [k, v] of Object.entries({ name: '나사', hold: '60', pull: '900', gap: '100', edge: '20', thin: '12' })) type(`[data-hang="fix-0-${k}"]`, v);
  type('[data-hang="factor"]', '2');
  type('[data-hang="fix"]', $<HTMLSelectElement>('[data-hang="fix"]').options[1]!.value);
  type('[data-hang="goods"]', '20');
  await vi.waitFor(() => expect(texts('.hangs .hinge-odd')).toEqual(['벽 속의 각재를 넣지 않음']), { interval: 5, timeout: 5000 });
  type('[data-hang="wall-0-how"]', 'even');
  await vi.waitFor(() => $('[data-hang="wall-0-first"]'), { interval: 5 });
  type('[data-hang="wall-0-first"]', '150');
  await vi.waitFor(() => expect((view as unknown as { furn: { kept: Kept | null } }).furn.kept!.hang!.walls[0]![1].first).toBe(150), { interval: 5 });
  type('[data-hang="wall-0-pitch"]', '500');
  // 31.215 kg의 반 15.6 ÷ 60과, 뽑는 힘 31.215 kg의 모멘트 42814 N·mm ÷ (2 × 562) = 38.1 N ÷ 900. 더해 두 배: 60.5%, 올려서 61%
  await is(['넣은 값으로는 듦. 보지 않은 것이 있음', '11.2 kg', '20 kg', '2', '61% · 모두 닫았을 때']);
  $('[data-hang="row0"]').click();
  expect([...document.querySelectorAll('.hangs .hinge-card table tr')].map((x) => [...x.children].map((c) => c.textContent).join(' | '))).toEqual(['몇째 고정 | 기준에서 오른쪽으로(mm) | 바닥에서(mm) | 아래로 끄는 힘(N) | 벽에서 뽑는 힘(N) | 받는 몫(%)', '1 | 150 | 1962 | 153 | 38 | 61', '2 | 650 | 1962 | 153 | 38 | 61']);
  expect(document.querySelectorAll('.hangs .put-pic svg').length).toBe(1);
  // 속에 60을 넣으면 둘로는 모자란다. 두 줄로 놓을 수 있으면 넷
  type('[data-hang="goods"]', '60');
  await vi.waitFor(() => expect(texts('.hangs .hinge-odd')[0]).toMatch(/^놓을 수 있는 데를 모두 견주어도 모자람: 가장 나은 고정 2개에서 받는 몫 139%/), { interval: 5, timeout: 5000 });
  type('[data-hang="fix-0-row"]', '60');
  await vi.waitFor(() => expect(row()[3]).toBe('4'), { interval: 5, timeout: 5000 });
  $('[data-hang="buy"]').click();
  const kept = (): Kept | null => (view as unknown as { furn: { kept: Kept | null } }).furn.kept;
  await vi.waitFor(() => expect(kept()!.hang!.buy).toEqual([['나사', 4]]), { interval: 5 });
  const files: string[] = [];
  const real = URL.createObjectURL;
  URL.createObjectURL = (b: Blob) => { const r = new FileReader(); r.onload = () => { files.push(r.result as string); }; r.readAsText(b); return 'blob:x'; };
  $('[data-hang="csv"]').click();
  await vi.waitFor(() => expect(files.length).toBe(1), { interval: 5 });
  $('[data-hang="dxf"]').click();
  await vi.waitFor(() => expect(files.length).toBe(2), { interval: 5, timeout: 5000 });
  URL.createObjectURL = real;
  expect(files[0]!.trim().split('\n').slice(1).map((l) => l.split(',').slice(-6, -3).join())).toEqual(['1,150,1962', '2,650,1962', '3,150,1902', '4,650,1902']);
  // 먹줄의 수: 위에 150과 650, 왼쪽에 1902와 1962
  for (const s of ['150', '650', '1902', '1962']) expect(files[1]).toContain(`\r\n${s}\r\n`);
  $('.plate-survey').click();
  await vi.waitFor(() => { const l = texts('.survey-table tbody tr'); if (!l.length || l.some((x) => x.includes('…'))) throw new Error('아직'); expect(texts('.survey-table thead th').at(-1)).toBe('벽걸이'); }, { interval: 5, timeout: 5000 });
  // 벽장의 폭을 600으로 줄이면 650의 각재가 밖이다
  $('.plate-resize').click();
  await vi.waitFor(() => $('[data-size="unit"]'), { interval: 5 });
  type('[data-size="unit"]', '2');
  await vi.waitFor(() => expect($<HTMLInputElement>('[data-size="to-0"]').placeholder).toBe('800'), { interval: 5 });
  type('[data-size="to-0"]', '600');
  $('[data-size="go"]').click();
  await vi.waitFor(() => $('[data-size="all"]'), { interval: 5, timeout: 5000 });
  $('[data-size="all"]').click();
  await vi.waitFor(() => $('.deeds'), { interval: 5, timeout: 5000 });
  $('.plate-hang').click();
  await vi.waitFor(() => expect(texts('.hangs .hinge-odd')).toEqual(['장의 폭 600 mm 안에 고정할 수 있는 각재가 하나뿐이라 장이 돎']), { interval: 5, timeout: 5000 });
});
