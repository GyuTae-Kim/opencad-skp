// @vitest-environment jsdom
/**
 * 639차: 「장 안의 선반 · 서랍 · 칸막이」에서 쌓인 서랍을 바꾸는 화면(src/app/insideview.ts). 셈은 tests/stack639.test.ts. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import type { Kept } from '../../src/app/keep';
import { PlatesView } from '../../src/app/platesview';
import type { PlateAsk } from '../../src/app/protocol';
import { fittedPlates, sceneToPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { chestScene, stacked } from '../chestents';
import { type Scene, scopeOf } from '../finishents';

/** 600 × 720의 장에 앞판 270 · 220 · 220(틈 3), 통 120 · 120 · 120. 곁의 장에는 통이 90인 서랍 */
let scene: Scene;
beforeAll(() => { scene = chestScene({ drawers: stacked([270, 220, 220], 120, { grip: true }), rails: 'metal' }, { drawers: stacked([176.5, 176.5, 177, 177], 90, { grip: true }), rails: 'metal', at: [900, 0, 0] }); });
let view: PlatesView;
afterEach(() => { view.drop(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const wait = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5, timeout: 10_000 });
const put = (q: string, v: string): void => { const x = $<HTMLInputElement | HTMLSelectElement>(q); x.value = v; x.dispatchEvent(new Event('change')); };
const press = async (q: string): Promise<void> => { await wait(() => expect($<HTMLButtonElement>(q).disabled).toBe(false)); $(q).click(); };
const kept = (): Kept => (view as unknown as { furn: { kept: Kept } }).furn.kept;
let docs = 0;
/** 언어를 바꾸면 앱은 탭을 다시 그린다 */
const draw = (): void => { const root = document.body.firstElementChild!; root.replaceChildren(); view.render(root as HTMLElement); };
const open = async (now = scene, /** 서랍이 보이나 */ seen = true): Promise<void> => {
  const d: SkpDoc = Object.assign(createDoc('서랍장.skp', 1, { scene: now } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(now);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(9).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...(sceneToPlates(now, 'a.skp', scope) as object) } as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: Partial<PlateAsk>) => { const r = await fittedPlates(now, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } }); return { blob: new Blob([r.data]), name: 'a.dxf', ...(r as object) }; } });
  await view.start();
  $('.plate-inside').click();
  await wait(() => (seen ? $('[data-inside="stack-add-0"]') : expect(texts('.inside .hint').join()).toContain('빠진 서랍이 있으면')));
};
/** 위에서 밑으로: 이름과 높이, 곁의 글 */
const rows = (): string[] => [...document.querySelectorAll('.inside-slot')].map((li) => [clean(li.querySelector('.inside-name')!.textContent!), li.querySelector('input')?.value, clean(li.querySelector('small:not(.inside-z small)')?.textContent ?? '')].join(' | '));
const listed = (title: string): string[] => { const head = [...document.querySelectorAll('.inside .nest-head')].find((x) => x.textContent === title); return head ? [...head.nextElementSibling!.querySelectorAll('li')].map((x) => clean(x.textContent!)) : []; };

/** 바꾼 가구의 부품: 그 이름의 크기마다 몇 개 */
const made = (name: string): string[] => (view as unknown as { chain: { view: { list: { rows: { names: string[]; count: number; size: number[] }[] } } }[] }).chain.at(-1)!.view.list.rows.flatMap((r) => (r.names.some((n) => n.startsWith(name)) ? [`${[...r.size].slice(0, 2).map((v) => +v.toFixed(1)).join('×')} ×${r.count}`] : [])).sort();

it('서랍을 하나 더하면 앞판을 고르게 다시 나누고, 더한 부품과 철물을 세어 보인다. 연 가구의 크기를 바꿔도 넣은 단수대로 다시 짓는다', async () => {
  await open();
  // 서랍이 다 보이면 레일을 철물로 고르라는 말은 없다
  expect(texts('.inside .hint').some((x) => x.startsWith('빠진 서랍이'))).toBe(false);
  expect([texts('.inside h4'), rows(), texts('[data-inside="sample-0"] option')]).toEqual([['서랍 · 596 × 716 mm'], ['앞판 c (밑에서 3번째) | 220 | ', '앞판 b (밑에서 2번째) | 220 | ', '앞판 a (밑에서 1번째) | 270 | '], expect.arrayContaining(['통의 높이 120 mm · 앞판의 밑에서 24 mm · 앞판 a', '통의 높이 90 mm · 앞판의 밑에서 24 mm · 가구 2 · 장 2 · 앞판 a'])]);
  await press('[data-inside="stack-add-0"]');
  // (716 − 9) ÷ 4 = 176.75: 0.1씩 버린 끝수는 밑에서부터 돌려준다. 통의 위 끝은 앞판의 밑에서 132(맨 아래는 144)
  await wait(() => expect(rows()).toEqual(['앞판 c (더한 것) | 176.7 | ', '앞판 c (밑에서 3번째) | 176.7 | 통 위로 남는 높이 47.7 mm · 처음 220 mm', '앞판 b (밑에서 2번째) | 176.8 | 통 위로 남는 높이 47.8 mm · 처음 220 mm', '앞판 a (밑에서 1번째) | 176.8 | 통 위로 남는 높이 35.8 mm · 처음 270 mm']));
  expect(listed('바꿀 것')[0]).toBe('서랍을 더함: 앞판 c (더한 것), 앞판의 높이 176.7 mm');
  await press('[data-inside="try"]');
  await wait(() => expect([texts('.inside b'), listed('함께 바뀌는 것'), listed('더한 부품과 철물')]).toEqual([['지을 수 있습니다.'], ['왼옆판', '오른옆판'].map((n) => `${n}: 옮긴 구멍과 홈 4곳, 새로 낸 구멍과 홈 2곳`), expect.arrayContaining(['앞판 c ×1', '통옆 c ×2', '바깥 ×2', '안 ×2', '손잡이 ×1'])]));
  // 옮긴 것과 새로 낸 것이 한 줄에 이어져도 다른 언어에 한국어가 남지 않는다
  const was = location.pathname;
  history.replaceState(null, '', '/opencad-skp/ja/');
  const back = await installLocalization(document.body);
  try {
    draw();
    await wait(() => expect(listed('一緒に変わるもの')).toEqual(['왼옆판: 動かした穴と溝 4か所, 新しい穴と溝 2か所', '오른옆판: 動かした穴と溝 4か所, 新しい穴と溝 2か所']));
  } finally {
    back();
    history.replaceState(null, '', was);
    await installLocalization(document.body).then((f) => f());
    draw();
  }
  await press('[data-inside="open"]');
  await wait(() => expect([...document.querySelectorAll('.inner-bar, h3, h4, strong')].some((x) => x.textContent!.includes('장 안을 바꾼'))).toBe(true));
  // 곁의 장의 것(통옆 90 여덟)은 그대로다
  await wait(() => expect([made('통옆'), made('손잡이'), kept().deeds]).toEqual([['400×120 ×8', '400×90 ×8'], ['108×30 ×8'], ['inside']]));
});
it('넣은 높이의 합이 남거나 통이 들어가지 않으면 몇 mm인지 말하고 짓지 않는다. 다른 가구의 낮은 통을 본보기로 고르면 들어간다', async () => {
  await open();
  const [top, mid, low] = [...document.querySelectorAll<HTMLInputElement>('.inside-slot input[data-inside^="tall"]')].map((x) => `[data-inside="${x.dataset.inside}"]`) as [string, string, string];
  put(top, '220');
  put(mid, '220');
  put(low, '300');
  await wait(() => expect(texts('.inside .niche-bad li')).toEqual(['서랍: 넣은 높이를 모두 더하면 30 mm 넘칩니다']));
  // 맨 위를 125로: 나머지 둘이 (710 − 125) ÷ 2. 그 밑의 통은 들어간다. 가운데를 125로 하면 통의 위 끝 132가 위 앞판의 밑 128을 4 넘는다
  put(low, '');
  put(top, '');
  put(mid, '125');
  await wait(() => expect(texts('.inside .niche-bad li')).toEqual(['앞판 b (밑에서 2번째): 통이 들어가려면 모자란 높이 4 mm']));
  expect($<HTMLButtonElement>('[data-inside="try"]').disabled).toBe(true);
  // 그 서랍을 빼고 곁의 장의 낮은 통(90)을 그 자리에
  await press('.inside-slot:nth-child(2) button:not(.inside-name)');
  await wait(() => expect(rows()[1]).toBe('앞판 b (밑에서 2번째) | 220 | 뺀 서랍'));
  const other = [...document.querySelectorAll<HTMLOptionElement>('[data-inside="sample-0"] option')].find((x) => x.textContent!.includes('장 2') && x.textContent!.includes('b'))!;
  put('[data-inside="sample-0"]', other.value);
  put('[data-inside="spot-0"]', [...$<HTMLSelectElement>('[data-inside="spot-0"]').options].find((x) => x.textContent!.includes('밑에서 1번째'))!.value);
  await press('[data-inside="stack-add-0"]');
  await wait(() => expect(rows()).toHaveLength(4));
  // 통의 위 끝은 102, 위 앞판의 밑은 108. 나머지 둘은 302.5라 손잡이가 앞널보다 위로 가고, 앞널의 구멍은 메운다
  put('[data-inside="tall-new-0-0"]', '105');
  await wait(() => expect([texts('.inside .niche-bad li'), rows()[2]]).toEqual([[], '앞판 b (더한 것) | 105 | 통 위로 남는 높이 6 mm']));
  await press('[data-inside="try"]');
  await wait(() => expect([texts('.inside b'), listed('뺀 부품과 철물').includes('통옆 b ×2'), listed('더한 부품과 철물').includes('통옆 b ×2'), listed('함께 바뀌는 것').includes('앞널 a: 메운 구멍과 홈 2곳')]).toEqual([['지을 수 있습니다.'], true, true, true]));
  await press('[data-inside="reset"]');
  await wait(() => expect([(kept() as Kept | null)?.inside, listed('바꿀 것')]).toEqual([undefined, []]));
});

it('레일이 판으로 읽혀 서랍이 보이지 않으면, 「철물 목록」에서 레일을 고르라고 한다', async () => {
  // 앞판 뒤의 통을 철물로 세지 않은 각재 레일이 두 옆판에 이었다
  await open(chestScene({ drawers: stacked([157, 157, 125, 124, 138], [88, 120, 60, 60, 60], { grip: true }), rails: 'box', beams: true, loose: 2 }), false);
  expect(document.querySelector('[data-inside="stack-add-0"]')).toBe(null);
  // 640차: 통과 옆판 사이에 낀 것이 레일인지 묻고, 그렇다고 하면 철물로 세어 서랍 다섯이 나온다
  expect(texts('.inside h4')).toContain('이것이 서랍의 레일입니까?');
  expect(texts('.inside .hint').find((x) => x.startsWith('레일'))).toBe('레일 ×10: 통의 옆널과 몸통의 판 사이에 낀 얇고 긴 것입니다. 레일이면 그 서랍이 몸통에 붙은 것으로 보여 여기 나오지 않습니다.');
  await press('[data-inside="rails-yes"]');
  await wait(() => expect([rows().filter((x) => x.startsWith('앞판')).length, texts('.inside h4').includes('이것이 서랍의 레일입니까?'), kept().aside?.shut?.length]).toEqual([5, false, 1]));
});
