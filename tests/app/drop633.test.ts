// @vitest-environment jsdom
/**
 * 633차: 「위에서 놓는 인덕션과 개수대」의 화면(src/app/dropview.ts · droppaper.ts) — 표와 자리를 넣고 답을 읽고, 걸리면 까닭과 옮길 거리를 말하고, 가로대를 파내고 구멍을 낸 가구를 연다. 셈은 tests/drop633.test.ts. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetDrops } from '../../src/app/dropstore';
import type { Kept } from '../../src/app/keep';
import * as partscsv from '../../src/app/partscsv';
import { PlatesView } from '../../src/app/platesview';
import type { FitAsk, PastAsk } from '../../src/app/protocol';
import { fittedPlates, sceneToPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { cabinet, kitchen } from '../deedents';
import { type Scene, scopeOf } from '../finishents';

/** 폭 800 · 600의 아래장이 나란히 닿았고, 상판은 앞으로 20 나온 1400 × 600 × 30이다. 장마다 앞에 깊이 100의 가로대가 있다 */
let scene: Scene;
beforeAll(() => { scene = kitchen([['왼장', [0, 0, 0], cabinet('A', 800)], ['오른장', [800, 0, 0], cabinet('B', 600)]], [['상판', [0, -20, 720], [1400, 600, 30]]]); });
let view: PlatesView;
afterEach(() => { view.drop(); resetDrops(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const at = <E extends HTMLElement = HTMLInputElement>(k: string): E => $<E>(`[data-drop="${k}"]`);
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const type = (k: string, v: string): void => { const x = at(k); x.value = v; x.dispatchEvent(new Event('change')); };
const pick = (k: string, text: RegExp): void => { const x = at<HTMLSelectElement>(k); const i = [...x.options].findIndex((o) => text.test(clean(o.textContent!))); if (i < 0) throw new Error(`없는 것 ${text}: ${[...x.options].map((o) => o.textContent).join(' / ')}`); x.selectedIndex = i; x.dispatchEvent(new Event('change')); };
const wait = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5, timeout: 8000 });
const kept = (): Kept => (view as unknown as { furn: { kept: Kept } }).furn.kept;
/** 카드 하나의 답: 이름 → 값 */
const card = (i = 0): Record<string, string> => { const c = document.querySelectorAll('.drops .drop-card')[i]!; return Object.fromEntries([['답', clean(c.querySelector('p b')!.textContent!)], ...[...c.querySelectorAll('dt')].map((t) => [clean(t.textContent!), [...t.nextElementSibling!.children].map((p) => clean(p.textContent!)).join(' / ')])]) as Record<string, string>; };
const idle = (): Promise<void> => wait(() => expect(texts('.drops [role="status"]').some((s) => s.includes('중…'))).toBe(false));
/** 셈이 끝나 누를 수 있을 때 누른다 */
const press = async (k: string): Promise<void> => { await wait(() => expect(at<HTMLButtonElement>(k).disabled).toBe(false)); at<HTMLElement>(k).click(); };
let docs = 0;
const open = async (): Promise<void> => {
  const d: SkpDoc = Object.assign(createDoc('부엌.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(7).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: { fit: FitAsk; past?: PastAsk[] }) => ({ blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } })) as object) }) });
  await view.start();
};
const SIZES = { name: '쿡탑 60', w: '540', d: '470', h: '52', c: '560', e: '490', r: '10', f: '600', g: '520', front: '50', back: '40', side: '50', under: '20', air: '0' };
/** 기구 하나를 적고 왼쪽 장의 가운데에 놓는다 */
async function fill(more: Record<string, string> = {}): Promise<void> {
  $('.plate-drop').click();
  await wait(() => at('seat-add'));
  at<HTMLElement>('item-add').click();
  for (const [k, v] of Object.entries({ ...SIZES, ...more })) type(`item-0-${k}`, v);
  at<HTMLElement>('seat-add').click();
  await wait(() => at('seat-0-unit'));
  pick('seat-0-unit', /^가구 1/);
  await idle();
}

it('걸린 것과 겹친 만큼, 파낼 크기를 말하고, 파내기로 하면 구멍과 따낸 자리를 낸 가구를 연다', async () => {
  await open();
  await fill();
  // 장의 가운데 400: 구멍의 왼쪽 변은 120. 본체의 앞(40)이 앞 가로대(0 ~ 100)와 60, 높이로 18 겹친다
  await wait(() => expect(card()).toMatchObject({ 답: '걸리거나 모자란 것이 있음', '상판의 구멍': '560 × 490 mm · 귀의 반지름 10 mm', 본체: '540 × 470 × 52 mm' }));
  expect([card()['구멍의 자리'], card()['상판 끝까지'], card()['살필 것']]).toEqual(['장의 왼쪽 끝에서 구멍의 왼쪽 변까지 120 mm · 상판의 앞 끝에서 구멍의 앞 변까지 50 mm', '앞 50 mm · 뒤 60 mm · 왼쪽 120 mm · 오른쪽 720 mm · 가장 얇은 데 50 mm', expect.stringMatching(/A가로대: 본체와 겹침\. 겹친 만큼은 옆 540 mm, 앞뒤 60 mm, 높이 18 mm · 파내면 540 × 60 mm, 남는 폭 40 mm$/)]);
  // 뒤로는 상판 끝까지 60이라 20만 갈 수 있고, 가로대를 벗어나려면 60이 든다
  expect([card()['옮길 거리'], document.querySelectorAll('.drops .niche-pics svg[aria-hidden]').length]).toEqual(['한 쪽으로 곧게 옮겨서는 모두 비는 자리가 없음', 3]);
  await press('open');
  expect(texts('.drops .nest-error[role="alert"]').filter(Boolean)).toEqual(['걸리거나 모자란 것을 먼저 고치세요. 버릴 상판의 도면이 나가지 않게 열지 않습니다.']);
  // 파내기로 하고 여유를 넣지 않으면 구멍을 내지 않는다
  const dig = at('notch');
  dig.checked = true;
  dig.dispatchEvent(new Event('change'));
  await wait(() => expect(card()['보지 않은 것']).toContain('파낼 자리의 둘레에 둘 여유를 넣지 않음'));
  await press('open');
  expect(texts('.drops .nest-error[role="alert"]').filter(Boolean)).toEqual(['빈 값을 먼저 넣으세요.']);
  type('rule-slack', '5');
  type('rule-keep', '20');
  await wait(() => expect(card()).toMatchObject({ 답: '넣은 값으로 본 것에는 걸리는 것이 없음', '파낼 것': expect.stringMatching(/A가로대: 위에서 보아 따내기 550 × 65 mm, 남는 폭 35 mm$/) }));
  const saved = vi.spyOn(partscsv, 'save').mockImplementation(() => undefined);
  await press('csv');
  expect(saved.mock.calls[0]![0].replace('\ufeff', '').split('\r\n')[1]).toMatch(/^"자리 1 · 쿡탑 60",.*"560 × 490 mm · 귀의 반지름 10 mm","540 × 470 × 52 mm"/);
  await press('buy');
  await wait(() => expect(kept().drop?.buy).toEqual([['쿡탑 60', 1]]));
  await press('open');
  await wait(() => expect(document.body.textContent).toContain('기구의 구멍을 낸 가구를 보는 중'));
  interface Row { names: string[]; size: number[]; holes: number; mills?: { kind: string; len?: number; wide?: number }[] }
  const inner = (): PlatesView => (view as unknown as { chain: { view: PlatesView }[] }).chain.at(-1)!.view;
  const rows = (inner() as unknown as { list: { rows: Row[] } }).list.rows;
  const shapes = (inner() as unknown as { shapes: { layer: string; segs: unknown[] }[][] }).shapes;
  const of = (name: string): number => rows.findIndex((r) => r.names.includes(name));
  // 상판에는 구멍 하나, 파낸 가로대는 윤곽의 점이 넷 는다(오른쪽 장의 것은 그대로)
  const outline = (name: string): number => shapes[of(name)]!.find((l) => l.layer === 'OUTLINE')!.segs.length;
  expect([shapes[of('상판')]!.filter((l) => l.layer !== 'OUTLINE').length, outline('A가로대'), outline('B가로대')]).toEqual([1, 8, 4]);
  expect(texts('.deeds li').map((x) => x.replace(/고치기|빼기|더하기/g, ''))).toEqual(['크기를 바꾼 가구', '이어진 장의 폭 나누기', '장 안의 선반 · 서랍 · 칸막이', '앞판의 줄과 틈 맞추기', '짠 문의 홈과 장부', '현장 벽에 맞추기', '콘센트와 전선 구멍', '위에서 놓는 인덕션과 개수대완료', '가구 속의 조명', '상판을 나누고 잇기']);
  // 낸 가구의 「가구마다 확인」도 내기 앞의 가구에서 본 답이다: 제가 낸 구멍에 걸린다고 하지 않는다. 셋째 줄은 어느 가구에도 들지 않은 상판이다
  const survey = await (inner() as unknown as { getSurvey(f: () => void): Promise<{ ready(): Promise<boolean>; rows(): { unit: { no: number } | null; cells: Record<string, { n: number; finds: unknown[]; blinds: unknown[] }> }[] }> }).getSurvey(() => undefined);
  await survey.ready();
  expect(survey.rows().map((r) => [r.cells.drop!.n, r.cells.drop!.finds.length, r.cells.drop!.blinds.length])).toEqual([[1, 0, 0], [0, 0, 0], [0, 0, 0]]);
});
it('끝에서 잰 자리로 옮기고, 비운 값은 0이 아니라 보지 않은 것이다. 설치도의 표에 배수구의 자리가 든다', async () => {
  await open();
  await fill({ h: '', under: '' });
  await wait(() => expect(card()).toMatchObject({ 답: '넣은 값으로 본 것에는 걸리는 것이 없으나 보지 않은 것이 있음' }));
  expect(card()['보지 않은 것']).toBe('본체의 크기를 모두 넣지 않아 밑의 것과 부딪히는지 보지 않음 / 본체의 밑에 비울 높이를 넣지 않음. 비우지 않아도 되면 0을 넣으세요');
  type('item-0-h', '-3');
  expect([at('item-0-h').getAttribute('aria-invalid'), texts('#drop-error')]).toEqual(['true', ['값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.']]);
  // 두께 30의 상판에 깊이 28: 밑으로 나오지 않는다. 개수대로 바꾸고 배수구를 본체의 왼쪽에서 270, 앞에서 235에
  type('item-0-h', '28');
  type('item-0-under', '0');
  pick('item-0-kind', /개수대/);
  for (const [k, v] of Object.entries({ px: '270', py: '235', pd: '100', ph: '150' })) type(`item-0-${k}`, v);
  pick('seat-0-how', /끝에서 잰 자리/);
  await wait(() => at('seat-0-x'));
  type('seat-0-x', '350');
  // 구멍의 왼쪽 변은 350 − 280. 배수구는 본체의 왼쪽(80)에서 270: 350. 바닥에서 750 − 28
  await wait(() => expect(card()).toMatchObject({ 답: '넣은 값으로 본 것에는 걸리는 것이 없음', '배수구와 전선': '배수구: 장의 왼쪽 끝에서 350 mm, 상판의 뒤 끝에서 305 mm, 바닥에서 본체의 밑까지 722 mm' }));
  expect(card()['구멍의 자리']).toContain('70 mm');
  const brief = await (view as unknown as { dropBrief(c: string): Promise<HTMLElement> }).dropBrief('x');
  expect(clean(brief.querySelector('tbody')!.textContent!)).toContain('배수구: 장의 왼쪽 끝에서 350 mm');
});
