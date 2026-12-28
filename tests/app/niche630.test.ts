// @vitest-environment jsdom
/**
 * 630차: 「가전이 들어갈 자리」(src/app/nicheview.ts · nichejob.ts · nichestore.ts) — 가전의 표를 넣고 칸을 골라 답을 읽고, 값을 고치고, 표를 CSV로 주고받고, 「가구마다 확인」과 크기를 바꾼 가구에서 다시 본다. 답은 손으로 셈한 것이다. 많은 꼴은 저장소에 넣지 않은 자가 본다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetSites } from '../../src/app/fitstore';
import type { Kept } from '../../src/app/keep';
import { NICHE_KEY, resetNiches } from '../../src/app/nichestore';
import { PlatesView } from '../../src/app/platesview';
import type { SizeAsk } from '../../src/app/protocol';
import { sceneToPlates, sizedPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { kitchen, type Part } from '../deedents';
import { type Scene, scopeOf } from '../finishents';

/**
 * 폭 636 · 깊이 560의 키 큰 장. 칸은 밑판(300 ~ 318) 위에서 윗판(918) 아래까지 600 × 600이고, 뒤판은 앞에서 540이다.
 * 앞에 20 두께의 틀이 있어 왼쪽을 12 막는다: 가장 좁은 폭은 588, 앞은 틀의 앞이라 깊이는 560이다
 */
const tall: Part[] = [['옆판', [0, 0, 0], [18, 560, 936]], ['옆판', [618, 0, 0], [18, 560, 936]], ['밑판', [18, 0, 300], [600, 540, 18]], ['윗판', [18, 0, 918], [600, 560, 18]], ['뒤판', [18, 540, 318], [600, 6, 600]], ['틀', [0, -20, 0], [30, 20, 936]], ['틀', [618, -20, 0], [18, 20, 936]]];
let scene: Scene;
beforeAll(() => { scene = kitchen([['키큰장', [0, 0, 0], tall]]); });
let view: PlatesView;
afterEach(() => { view.drop(); resetSites(); resetNiches(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const type = (q: string, v: string): void => { const x = $<HTMLInputElement>(q); x.value = v; x.dispatchEvent(new Event('change')); };
const idle = (): Promise<void> => vi.waitFor(() => { if (!document.querySelector('.niches .paint-table') || texts('.niches [role="status"]').some((s) => s.includes('중…'))) throw new Error('아직'); }, { interval: 5, timeout: 5000 });
let docs = 0;
async function open(): Promise<void> {
  const d: SkpDoc = Object.assign(createDoc('장.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(4).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: { size: SizeAsk }) => ({ blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await sizedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } })) as object) }) });
  await view.start();
  $('.plate-niche').click();
  await vi.waitFor(() => { if (!document.querySelector('[data-niche="seat-add"]:not(:disabled)')) throw new Error('아직'); }, { interval: 5, timeout: 5000 });
}
const item = (values: Record<string, string>, swing = 'none', plug = 'any'): void => {
  $('[data-niche="item-add"]').click();
  for (const [k, v] of Object.entries(values)) type(`[data-niche="item-0-${k}"]`, v);
  type('[data-niche="item-0-swing"]', swing);
  type('[data-niche="item-0-plug"]', plug);
};
const row = (): string[] => texts('.niches .paint-table tbody > tr:first-child > *').slice(1);

it('칸은 가장 좁은 데로 재고, 모자라면 무엇이 막는지, 넣지 않은 값은 보지 않았다고 말한다. 값을 다 넣어야 살필 것이 없다', async () => {
  await open();
  item({ name: '오븐', w: '590', h: '595', d: '545' });
  $('[data-niche="seat-add"]').click();
  await idle();
  expect(texts('[data-niche="seat-0-at"] option')).toEqual(['가구: 칸 1 · 588 × 300 × 트임 mm', '가구: 칸 2 · 588 × 600 × 560 mm']);
  // 안쪽 폭 600에는 들지만 앞 틀 사이 588에는 2가 모자란다
  expect(row().slice(1, 2)).toEqual(['맞지 않음']);
  expect([texts('.niches .hinge-odd'), row()[2]]).toEqual([['폭이 2 mm 모자람'], '왼쪽 -1, 오른쪽 -1, 위 5, 뒤 15 mm']);
  $('[data-niche="row0"]').click();
  expect(texts('.niches .niche-bad li')[0]).toMatch(/^폭이 2 mm 모자람 · 필요한 길이 590 mm · 막는 것: .*틀.* · .*틀.*: 이것을 치우면 들어감$/);
  type('[data-niche="item-0-w"]', '580');
  await vi.waitFor(() => expect(row().slice(1)).toEqual(['들어감. 보지 않은 것이 있음', '왼쪽 4, 오른쪽 4, 위 5, 뒤 15 mm']), { interval: 5, timeout: 5000 });
  for (const [k, v] of Object.entries({ side: '2', top: '5', back: '10', thick: '20', vtop: '0', vlow: '0', vback: '0', kg: '30' })) type(`[data-niche="item-0-${k}"]`, v);
  await idle();
  // 바닥판의 탄성 계수를 넣지 않아 처짐만 보지 못했다
  await vi.waitFor(() => expect(texts('.niches .paint-open .nest-lots').at(-1)).toMatch(/^바닥판의 탄성 계수를 넣지 않았거나/), { interval: 5, timeout: 5000 });
  expect(document.querySelectorAll('.niches .niche-pic svg').length).toBe(3);
  // 위에 5를 넘게 띄워야 하면 모자란다
  type('[data-niche="item-0-top"]', '9');
  await vi.waitFor(() => expect(row()[1]).toBe('맞지 않음'), { interval: 5, timeout: 5000 });
  expect(texts('.niches .niche-bad li')[0]).toMatch(/^높이가 4 mm 모자람 · 필요한 길이 604 mm/);
});
it('표는 이 브라우저에, 칸은 파일에 기억한다. CSV로 내고 읽으면 같은 표이고, 가구마다 확인에 답이 들며, 크기를 바꾼 가구에서는 그 칸으로 다시 본다', async () => {
  await open();
  item({ name: '오븐', w: '580', h: '595', d: '545' });
  $('[data-niche="seat-add"]').click();
  await idle();
  const kept = (): Kept | null => (view as unknown as { furn: { kept: Kept | null } }).furn.kept;
  expect(kept()!.niches!.map((x) => [x.item.length, x.at.u, x.at.own])).toEqual([[8, 0, undefined]]);
  let csv = '';
  const real = URL.createObjectURL;
  URL.createObjectURL = (b: Blob) => { const r = new FileReader(); r.onload = () => { csv = r.result as string; }; r.readAsText(b); return 'blob:x'; };
  $('[data-niche="table"]').click();
  await vi.waitFor(() => { if (!csv) throw new Error('아직'); }, { interval: 5 });
  URL.createObjectURL = real;
  const was = localStorage.getItem(NICHE_KEY);
  expect(csv).toContain('"오븐"');
  await (view as unknown as { niches: { load(f: File): Promise<void> } }).niches.load({ name: 'a.csv', arrayBuffer: () => Promise.resolve(new TextEncoder().encode(csv.replace('580', '570')).buffer) } as unknown as File);
  expect([JSON.parse(was!).l[0][3], JSON.parse(localStorage.getItem(NICHE_KEY)!).l.map((x: unknown[]) => x[3])]).toEqual([580, [570]]);
  await idle();
  $('.plate-survey').click();
  await vi.waitFor(() => { const l = texts('.survey-table tbody tr:first-child td'); if (l.length < 9 || l.includes('…')) throw new Error('아직'); expect(l[8]).toMatch(/^\?\d+$/); }, { interval: 5, timeout: 5000 });
  // 폭을 536으로 줄이면 칸은 488이라 570이 들지 않는다
  $('.plate-resize').click();
  await vi.waitFor(() => { if (!document.querySelector('[data-size="to-0"]')) throw new Error('아직'); }, { interval: 5 });
  type('[data-size="to-0"]', '536');
  $('[data-size="go"]').click();
  await vi.waitFor(() => { if (!document.querySelector('[data-size="open"]')) throw new Error('아직'); }, { interval: 5, timeout: 5000 });
  $('[data-size="open"]').click();
  await vi.waitFor(() => { if (!document.querySelector('.deeds')) throw new Error('아직'); }, { interval: 5, timeout: 5000 });
  $('.plate-niche').click();
  await idle();
  expect(texts('.niches .hinge-odd')[0]).toBe('폭이 82 mm 모자람');
});
