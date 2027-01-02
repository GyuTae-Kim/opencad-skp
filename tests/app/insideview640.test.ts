// @vitest-environment jsdom
/**
 * 640차: 「장 안의 선반 · 서랍 · 칸막이」에서 문을 떼고 서랍으로 나누는 것과 통의 높이를 넣는 화면(src/app/insideview.ts). 셈은 tests/stack640.test.ts. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import type { Kept } from '../../src/app/keep';
import { PlatesView } from '../../src/app/platesview';
import type { PlateAsk } from '../../src/app/protocol';
import { fittedPlates, sceneToPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { chestScene, stacked } from '../chestents';
import { type Scene, scopeOf } from '../finishents';

/** 서랍 둘([2, 181] · [184, 360], 통 120 · 130) 위에 문 하나 [363, 718], 그 뒤에 선반 [500, 518] */
let scene: Scene;
beforeAll(() => { scene = chestScene({ drawers: stacked([179, 176], [120, 130], { grip: true }), rails: 'metal', doors: [{ name: '문', x: [2, 598], z: [363, 718], left: true, cups: [443, 638] }], shelves: [{ name: '선반', z: 500 }] }); });
let view: PlatesView;
afterEach(() => { view.drop(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const wait = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5, timeout: 10_000 });
const put = (q: string, v: string): void => { const x = $<HTMLInputElement | HTMLSelectElement>(q); x.value = v; x.dispatchEvent(new Event('change')); };
const press = async (q: string): Promise<void> => { await wait(() => expect($<HTMLButtonElement>(q).disabled).toBe(false)); $(q).click(); };
const kept = (): Kept | null => (view as unknown as { furn: { kept: Kept | null } }).furn.kept;
/** 위에서 밑으로: 이름과 앞판 · 통의 높이, 곁의 글 */
const rows = (): string[] => [...document.querySelectorAll('.inside-slot')].map((li) => [clean(li.querySelector('.inside-name')!.textContent!), ...[...li.querySelectorAll('input')].map((x) => x.value), clean(li.querySelector(':scope > small')?.textContent ?? '')].join(' | '));
const listed = (title: string): string[] => { const head = [...document.querySelectorAll('.inside .nest-head')].find((x) => x.textContent === title); return head ? [...head.nextElementSibling!.querySelectorAll('li')].map((x) => clean(x.textContent!)) : []; };
const made = (name: string): string[] => (view as unknown as { chain: { view: { list: { rows: { names: string[]; count: number; size: number[] }[] } } }[] }).chain.at(-1)!.view.list.rows.flatMap((r) => (r.names.some((n) => n.startsWith(name)) ? [`${[...r.size].slice(0, 2).map((v) => +v.toFixed(1)).join('×')} ×${r.count}`] : [])).sort();
let docs = 0;
const open = async (now = scene): Promise<void> => {
  const d: SkpDoc = Object.assign(createDoc('문장.skp', 1, { scene: now } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(now);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(9).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...(sceneToPlates(now, 'a.skp', scope) as object) } as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: Partial<PlateAsk>) => { const r = await fittedPlates(now, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } }); return { blob: new Blob([r.data]), name: 'a.dxf', ...(r as object) }; } });
  await view.start();
  $('.plate-inside').click();
  await wait(() => $('.inside .nest-head'));
};

it('문을 떼고 서랍 둘로 나누면 메울 구멍과 빠지는 부품을 말하고, 연 가구에 서랍이 넷이다. 되돌리면 문이 그대로다', async () => {
  await open();
  await wait(() => expect(texts('.inside .hint').some((x) => x.includes('메울 경첩 받침의 구멍 4곳'))).toBe(true));
  expect([texts('.inside h4').includes('문 · 596 × 355 mm'), texts('.inside .hint').includes('서랍이 달린 칸을 문으로 바꾸는 것은 아직 하지 못합니다.')]).toEqual([true, true]);
  put('[data-inside="door-many-0"]', '2');
  put('[data-inside="door-like-0"]', [...$<HTMLSelectElement>('[data-inside="door-like-0"]').options].find((x) => x.textContent!.includes('앞판 b'))!.value);
  await press('[data-inside="door-swap-0"]');
  // (355 − 3) ÷ 2 = 176, 틈은 밑의 두 서랍의 것. 통의 위 끝은 앞판의 밑에서 142
  await wait(() => expect(rows().slice(-2)).toEqual(['새 서랍 2(밑에서부터) | 176 | 130 | ', '새 서랍 1(밑에서부터) | 176 | 130 | 통 위로 남는 높이 37 mm']));
  expect(listed('바꿀 것')[0]).toBe('문을 떼고 서랍 2단으로: 문');
  // 되돌리면 넣은 것이 없어지고 초점은 그 자리의 단추로. 고른 단수와 본보기는 남는다
  await press('[data-inside="door-back-0"]');
  await wait(() => expect([kept()?.inside, document.querySelector('[data-inside="door-swap-0"]') !== null]).toEqual([undefined, true]));
  expect([document.activeElement, rows().length]).toEqual([$('[data-inside="door-swap-0"]'), 3]);
  await press('[data-inside="door-swap-0"]');
  await wait(() => expect(rows()).toHaveLength(5));
  await press('[data-inside="try"]');
  await wait(() => expect([texts('.inside b'), listed('이미 깎은 판이면 메울 구멍')]).toEqual([['지을 수 있습니다.'], ['왼옆판: 앞에서 37, 아래에서 427 · 459 · 622 · 654, 지름 5 mm, 깊이 10 mm', '왼옆판: 앞에서 70, 아래에서 497.5, 지름 5 mm, 깊이 8 mm', '왼옆판: 앞에서 370, 아래에서 497.5, 지름 5 mm, 깊이 8 mm', '오른옆판: 앞에서 70, 아래에서 497.5, 지름 5 mm, 깊이 8 mm', '오른옆판: 앞에서 370, 아래에서 497.5, 지름 5 mm, 깊이 8 mm']]));
  expect(listed('뺀 부품과 철물').sort()).toEqual(['문 ×1', '선반 ×1']);
  await press('[data-inside="open"]');
  await wait(() => expect([made('앞판'), made('문'), made('선반')]).toEqual([['596×176 ×3', '596×179 ×1'], [], []]));
});
it('통의 높이를 넣으면 들어갈 높이가 달라지고, 위쪽 구멍이 걸리면 어느 널인지 말한다', async () => {
  await open();
  // 밑에서 첫째 줄의 통의 칸
  await wait(() => expect(document.querySelectorAll('.inside-slot input').length).toBe(5));
  const low = [...document.querySelectorAll<HTMLInputElement>('.inside-slot input[data-inside^="box"]')].at(-1)!.dataset.inside!;
  const box = (): string => `[data-inside="${low}"]`;
  // 밑의 서랍: 앞판 179, 통의 위 끝 144(24 + 120). 150으로 높이면 174라 위 앞판의 밑 182보다 8 낮다
  put(box(), '150');
  await wait(() => expect([rows().find((x) => x.includes('앞판 a')), listed('바꿀 것')]).toEqual(['앞판 a (밑에서 1번째) | 179 | 150 | 통의 높이는 처음 120 mm · 통 위로 남는 높이 8 mm', ['앞판 a (밑에서 1번째): 통의 높이 120 → 150 mm']]));
  put(box(), '165');
  await wait(() => expect(texts('.inside .niche-bad li')).toEqual(['앞판 a (밑에서 1번째): 통이 들어가려면 모자란 높이 7 mm']));
  // 손잡이의 구멍(통의 밑에서 65.5, 반지름 2.5)이 위 끝 66에 걸친다: 1 mm가 남아야 하므로 3 모자란다
  put(box(), '66');
  await press('[data-inside="try"]');
  await wait(() => expect(texts('.inside .niche-bad li')).toEqual(['앞널 a: 구멍이나 홈이 판 밖으로 3 mm 나갑니다']));
  put(box(), '90');
  await press('[data-inside="try"]');
  await wait(() => expect([texts('.inside b'), listed('함께 바뀌는 것')]).toEqual([['지을 수 있습니다.'], ['앞판 a: 통의 높이 120 → 90 mm · 위 끝에서 가장 가까운 구멍까지 22 mm']]));
  put(box(), '');
  await wait(() => expect(kept()?.inside).toBe(undefined));
});
