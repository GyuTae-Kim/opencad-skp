// @vitest-environment jsdom
/**
 * 638차: 「장 안의 선반 · 서랍 · 칸막이」의 화면(src/app/insideview.ts · platesview.ts toggleInside). 셈은 tests/inside638.test.ts. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import type { Kept } from '../../src/app/keep';
import { PlatesView } from '../../src/app/platesview';
import type { PlateAsk } from '../../src/app/protocol';
import { fittedPlates, sceneToPlates, sizedPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { type Scene, scopeOf } from '../finishents';
import { closetScene } from '../insideents';

/** 900 × 400 × 1000의 장을 441의 칸막이로 나눔. 왼쪽 칸(423 × 964)에 줄 구멍(310 + 32k)의 선반 하나(408.5), 오른쪽 칸에 나사로 박은 선반 하나(250) */
let scene: Scene;
beforeAll(() => { scene = closetScene({ post: 441, rows: true, shelves: [{ name: '줄 선반', cell: 0, z: 408.5, how: 'row' }, { name: '고정 선반', cell: 1, z: 250, how: 'screw' }] }); });
let view: PlatesView;
afterEach(() => { view.drop(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const wait = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5, timeout: 10_000 });
const type = async (q: string, v: string): Promise<void> => { const x = $<HTMLInputElement>(q); x.value = v; x.dispatchEvent(new Event('change')); await wait(() => expect(kept().inside).toBeDefined()); };
const press = async (q: string): Promise<void> => { await wait(() => expect($<HTMLButtonElement>(q).disabled).toBe(false)); $(q).click(); };
const kept = (): Kept => (view as unknown as { furn: { kept: Kept } }).furn.kept;
const asked = vi.fn<(ask: Partial<PlateAsk>) => void>();
let docs = 0;
const open = async (): Promise<void> => {
  const d: SkpDoc = Object.assign(createDoc('옷장.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(9).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...(sceneToPlates(scene, 'a.skp', scope) as object) } as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: Partial<PlateAsk>) => { asked(ask); const r = await (ask.size ? sizedPlates : fittedPlates)(scene, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } }); return { blob: new Blob([r.data]), name: 'a.dxf', ...(r as object) }; } });
  await view.start();
  $('.plate-inside').click();
  await wait(() => $('[data-inside="add-0"]'));
};
/** 칸마다 위에서 밑으로: 열린 높이와 선반의 높이 */
const cells = (): string[][] => [...document.querySelectorAll('.inside-cell')].map((c) => [...c.querySelectorAll('.inside-slots > li')].map((li) => { const x = li.querySelector('input'); return x ? `${clean(li.querySelector('.inside-name')!.textContent!)} ${x.value}` : clean(li.textContent!); }));
const listed = (title: string): string[] => { const head = [...document.querySelectorAll('.inside .nest-head')].find((x) => x.textContent === title); return head ? [...head.nextElementSibling!.querySelectorAll('li')].map((x) => clean(x.textContent!)) : []; };

it('칸마다 선반과 열린 높이를 보이고, 더하고 고르게 나눈 대로 지은 가구를 연다. 줄 구멍에 얹은 선반은 구멍에 맞춘다', async () => {
  await open();
  expect([texts('.inside-cell h4'), cells()]).toEqual([['1번 칸 · 423 × 964 mm', '2번 칸 · 423 × 964 mm'], [['열린 높이 555.5 mm', '줄 선반 390.5', '열린 높이 390.5 mm'], ['열린 높이 714 mm', '고정 선반 232', '열린 높이 232 mm']]]);
  await press('[data-inside="add-0"]');
  // 가장 넓은 데(426.5 ~ 982)의 가운데 695.25에 가까운 구멍은 598(밑면 600.5)이다. 줄이 거기서 끝난다
  await wait(() => expect(cells()[0]).toEqual(['열린 높이 363.5 mm', '줄 선반 (더한 것) 582.5', '열린 높이 174 mm', '줄 선반 390.5', '열린 높이 390.5 mm']));
  await press('[data-inside="even-0"]');
  // (964 − 36) ÷ 3 = 309.3: 밑면 327.3과 645.3에 가까운 312.5와 600.5
  await wait(() => expect(cells()[0]).toEqual(['열린 높이 363.5 mm', '줄 선반 (더한 것) 582.5', '열린 높이 270 mm', '줄 선반 294.5', '열린 높이 294.5 mm']));
  expect(listed('바꿀 것')).toEqual(['줄 선반 (1번 칸): 높이 390.5 → 294.5 mm', '더함: 줄 선반, 1번 칸, 높이 582.5 mm']);
  await press('[data-inside="try"]');
  await wait(() => expect(texts('.inside b')).toEqual(['지을 수 있습니다.']));
  await press('[data-inside="open"]');
  await wait(() => expect([...document.querySelectorAll('.inner-bar, h3, h4, strong')].some((x) => x.textContent!.includes('장 안을 바꾼'))).toBe(true));
  const shelves = (): [string, number][] => (view as unknown as { chain: { view: { list: { rows: { names: string[]; count: number; size: number[] }[] } } }[] }).chain.at(-1)!.view.list.rows.flatMap((r): [string, number][] => (r.names.some((n) => n.includes('선반')) ? [[`${r.names.join('+')} ${r.size.map((v) => +v.toFixed(1)).join('×')}`, r.count]] : []));
  expect([shelves(), kept().deeds]).toEqual([[['줄 선반 423×400×18', 2], ['고정 선반 423×400×18', 1]], ['inside']]);
  // 그 장을 1000으로 넓히면 두 칸이 473이 되고, 넣은 선반은 새 크기에서 다시 짓는다
  $('[data-deed="더하기 size"]').click();
  await wait(() => expect($<HTMLInputElement>('[data-size="to-0"]').placeholder).toContain('900'));
  const to = $<HTMLInputElement>('[data-size="to-0"]');
  to.value = '1000';
  to.dispatchEvent(new Event('change'));
  await press('[data-size="go"]');
  await wait(() => $('[data-size="open"]'));
  await press('[data-size="open"]');
  await wait(() => expect([shelves(), kept().deeds, texts('.deeds li').filter((x) => x.includes('완료')).length]).toEqual([[['줄 선반 473×400×18', 2], ['고정 선반 473×400×18', 1]], ['size', 'inside'], 2]));
});
it('줄 구멍에서 벗어난 높이는 가까운 자리를 말하고, 함께 쓰는 구멍이나 걸리는 것은 지어 본 다음에 말한다. 칸막이는 왼쪽 칸의 폭으로 옮기고 처음대로 되돌린다', async () => {
  await open();
  const shelf = document.querySelector<HTMLInputElement>('.inside-slot input')!.dataset.inside!;
  await type(`[data-inside="${shelf}"]`, '400');
  await wait(() => expect(texts('.inside-slot small.fit-no')).toEqual(['줄 구멍에서 벗어남. 가까운 자리: 390.5 · 422.5']));
  expect([texts('.inside .niche-bad li'), $<HTMLButtonElement>('[data-inside="try"]').disabled]).toEqual([['1번 칸 · 줄 선반: 줄 구멍에 맞지 않는 높이입니다'], true]);
  await press('[data-inside="reset"]');
  await wait(() => expect(listed('바꿀 것')).toEqual([]));
  const post = document.querySelector<HTMLInputElement>('.inside-post input')!;
  expect([post.value, texts('.inside-post .hint')]).toEqual(['423', ['처음 423 · 오른쪽 칸의 폭 423 mm']]);
  await type('.inside-post input', '363');
  await wait(() => expect([listed('바꿀 것'), texts('.inside-post .hint')]).toEqual([['칸막이: 왼쪽으로 60 mm'], ['처음 423 · 오른쪽 칸의 폭 483 mm']]));
  await press('[data-inside="try"]');
  await wait(() => expect(listed('함께 바뀌는 것')).toEqual(expect.arrayContaining(['줄 선반: 길이 423 → 363 mm', '고정 선반: 길이 423 → 483 mm', '밑판: 옮긴 구멍과 홈 2곳', '윗판: 옮긴 구멍과 홈 2곳'])));
  // 넣을 것을 고치면 지은 것은 낡는다
  await type('.inside-post input', '가나');
  expect([$('#inside-error').textContent, document.querySelector('.inside-post input')!.getAttribute('aria-invalid')]).toEqual(['값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.', 'true']);
});
