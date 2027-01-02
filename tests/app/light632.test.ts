// @vitest-environment jsdom
/**
 * 632차: 「가구 속의 조명」의 화면(src/app/lightview.ts · lightpaper.ts) — 표와 자리를 넣고 답을 읽고, 모자라면 까닭을 말하고, 발주에 넣고, CSV를 받고, 홈과 구멍을 낸 가구를 연다. 셈은 tests/light632.test.ts. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetHangs } from '../../src/app/hangstore';
import { mixText } from '../../src/app/i18n';
import type { Kept } from '../../src/app/keep';
import { resetLights } from '../../src/app/lightstore';
import * as partscsv from '../../src/app/partscsv';
import { PlatesView } from '../../src/app/platesview';
import type { FitAsk, PastAsk, SizeAsk } from '../../src/app/protocol';
import { fittedPlates, sceneToPlates, sizedPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { cabinet, kitchen, type Part } from '../deedents';
import { type Scene, scopeOf } from '../finishents';

/** 폭 800 · 깊이 560의 아래장 위, 바닥에서 1400에 폭 800 · 깊이 300 · 높이 600의 벽장. 뒤판(6)의 앞면은 앞에서 276이다 */
const upper: Part[] = [['윗옆판', [0, 0, 0], [18, 300, 600]], ['윗옆판', [782, 0, 0], [18, 300, 600]], ['윗밑판', [18, 0, 0], [764, 300, 18]], ['윗윗판', [18, 0, 582], [764, 300, 18]], ['윗뒤판', [18, 276, 18], [764, 6, 564]]];
let scene: Scene;
beforeAll(() => { scene = kitchen([['아래장', [0, 0, 0], cabinet('A', 800)], ['벽장', [0, 260, 1400], upper]]); });
let view: PlatesView;
afterEach(() => { view.drop(); resetLights(); resetHangs(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const at = <E extends HTMLElement = HTMLInputElement>(k: string): E => $<E>(`[data-light="${k}"]`);
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const type = (k: string, v: string): void => { const x = at(k); x.value = v; x.dispatchEvent(new Event('change')); };
const pick = (k: string, text: RegExp): void => { const x = at<HTMLSelectElement>(k); const i = [...x.options].findIndex((o) => text.test(clean(o.textContent!))); if (i < 0) throw new Error(`없는 것 ${text}: ${[...x.options].map((o) => o.textContent).join(' / ')}`); x.selectedIndex = i; x.dispatchEvent(new Event('change')); };
const kept = (): Kept => (view as unknown as { furn: { kept: Kept } }).furn.kept;
const wait = (f: () => void): Promise<void> => vi.waitFor(f, { interval: 5, timeout: 8000 });
/** 표 하나의 줄들 */
const rows = (name: string): string[][] => [...document.querySelectorAll(`.lights .paint-table[aria-label="${name}"] tbody > tr`)].map((r) => [...r.children].map((x) => clean(x.textContent!)));
const idle = (): Promise<void> => wait(() => expect(texts('.lights [role="status"]').some((s) => s.includes('중…'))).toBe(false));
let docs = 0;
const asks: FitAsk[] = [];
const open = async (): Promise<void> => {
  const d: SkpDoc = Object.assign(createDoc('벽장.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(6).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async (ask: { size: SizeAsk } | { fit: FitAsk; past?: PastAsk[] }) => { if ('fit' in ask) asks.push(ask.fit); return { blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await ('size' in ask ? sizedPlates : fittedPlates)(scene, 'a.skp', { ...scope, plates: { ...scope.plates, ...ask } })) as object) }; } });
  await view.start();
};
/** 표와 자리를 모두 넣는다 */
async function fill(watt = '30'): Promise<void> {
  $('.plate-light').click();
  await wait(() => at('lamp-add'));
  for (const k of ['profiles', 'tapes', 'drivers']) at<HTMLElement>(`${k}-add`).click();
  for (const [k, v] of Object.entries({ 'profiles-0-name': '알루 17', 'profiles-0-w': '17', 'profiles-0-deep': '8', 'profiles-0-cap': '3', 'profiles-0-bar': '2000', 'tapes-0-name': '띠 10', 'tapes-0-watt': '10', 'tapes-0-volt': '24', 'tapes-0-step': '50', 'tapes-0-most': '5000', 'drivers-0-name': '작은 것', 'drivers-0-volt': '24', 'drivers-0-watt': watt, 'drivers-0-l': '160', 'drivers-0-w': '40', 'drivers-0-h': '30', 'rule-spare': '20', 'rule-left': '6', 'rule-hole': '8', 'rule-back': '30', 'rule-slack': '100', 'rule-kerf': '4' })) type(k, v);
  at<HTMLElement>('lamp-add').click();
  await wait(() => at('lamp-0-unit'));
  pick('lamp-0-unit', /^가구 2/);
  await wait(() => pick('lamp-0-plank', /윗밑판/));
  await wait(() => expect(kept().light?.lamps[0]?.side).toBe(0));
  for (const [k, v] of Object.entries({ off: '40', end0: '0', end1: '0' })) type(`lamp-0-${k}`, v);
  pick('lamp-0-through', /뚫고/);
  at<HTMLElement>('place-add').click();
  await wait(() => at('place-0-x'));
  pick('place-0-unit', /^가구 2/);
  await wait(() => pick('place-0-plank', /윗윗판/));
  await wait(() => at('place-0-x'));
  type('place-0-x', '382');
  type('place-0-y', '100');
  await wait(() => expect(kept().light?.places[0]).toMatchObject({ x: 382, y: 100, side: 1 }));
}

it('비운 값을 말하고, 다 넣으면 자를 길이와 전선의 길, 남는 용량을 낸다. 발주와 CSV에 들고, 홈과 구멍을 낸 가구를 연다', async () => {
  await open();
  await fill();
  await idle();
  // 밑판의 온 길이 764: 프로파일 758, 띠 750, 어두운 끝 8, 7.5 W. 30 W의 80%에서 16.5 W가 남는다
  await wait(() => expect(rows('조명마다 자를 길이')).toEqual([[expect.stringMatching(/^조명 1.*윗밑판.*가구 2.* · 아래쪽 면 · 1번째 토막$/), '758', '750', '8', '7.5']]));
  expect(rows('안정기마다')).toEqual([[expect.stringMatching(/^안정기 1 · 작은 것.*윗윗판/), '7.5', '24', '16.5']]);
  // 길 1332에 여분 100. 밑판(홈의 바닥에서)과 윗판을 뚫는다
  expect([rows('전선마다'), rows('뚫을 구멍')]).toEqual([[['조명 1 · 오른쪽안정기 1', '1432', '1, 2']], [[expect.stringMatching(/^1.*윗밑판.*왼쪽 끝에서 754 mm · 앞 끝에서 40 mm$/), '8', '1'], [expect.stringMatching(/^2.*윗윗판.*앞 끝에서 246 mm$/), '8', '1']]]);
  expect(rows('사 올 것')).toEqual([['알루 17', '758', '1', '1'], ['띠 10', '750', '1', '–'], ['작은 것', '–', '–', '1']]);
  expect([document.querySelectorAll('.lights .put-pic svg').length, texts('.lights .hint').some((s) => s.startsWith('밝기와 눈부심'))]).toEqual([3, true]);
  // 발주: 프로파일 한 개, 끝마개 둘, 띠는 1 m 단위, 안정기
  at<HTMLElement>('buy').click();
  await wait(() => expect(kept().light?.buy).toEqual([['알루 17 · 2000 mm', 1], ['알루 17 · 끝마개', 2], ['띠 10 · 1000 mm', 1], ['작은 것', 1]]));
  // 모형에 그리지 않은 것이라 철물 목록에는 따로 적고, 재료비에는 줄마다 값을 넣는다
  $('.plate-goods').click();
  await wait(() => expect(document.body.textContent).toContain('「가구 속의 조명」에서 발주에 넣은 것'));
  $('.plate-cost').click();
  await wait(() => expect(texts('.cost .cost-name').filter((t) => /^(?:알루|띠 10|작은 것)/.test(t))).toHaveLength(4));
  const saved = vi.spyOn(partscsv, 'save').mockImplementation(() => undefined);
  at<HTMLElement>('csv').click();
  const lines = saved.mock.calls[0]![0].replace('\ufeff', '').split('\r\n');
  expect([lines[0], lines[1]!.split(',').slice(4)]).toEqual([expect.stringMatching(/^"조명마다 자를 길이","조명","부품"/), ['"1"', '758', '750', '8', '7.5', '""']]);
  // 낸 가구: 밑판에 764 × 17 × 8의 홈과 지름 8의 구멍
  at<HTMLElement>('open').click();
  await wait(() => expect(texts('.plate-inner, .resize-inner, .lights ~ *, h3').join(' ') + document.body.textContent!).toContain('조명의 홈과 전선 구멍을 낸 가구를 보는 중'));
  interface Row { names: string[]; mills?: { kind: string; len?: number; wide?: number; d?: number; depth: number }[] }
  const inner = (): Row[] => (view as unknown as { chain: { view: { list: { rows: Row[] } } }[] }).chain.at(-1)!.view.list.rows;
  const mills = (name: string): unknown[] => (inner().find((r) => r.names.includes(name))!.mills ?? []).map((m) => [m.kind, m.d ?? [m.len, m.wide], m.depth]).sort();
  expect([mills('윗밑판'), mills('윗윗판')]).toEqual([[['hole', 8, 18], ['pocket', [764, 17], 8]], [['hole', 8, 18]]]);
  expect(asks.at(-1)!.cuts.map((c) => c.deep ?? 0)).toEqual([8, 0, 0]);
  // 633차: 조립 설명서는 전선을 구멍 낸 두 판이 선 다음에 끼우라고 한다. 낸 가구에서도 내기 앞의 가구에서 셈한 길이다
  interface Steps { planOf(u: unknown): Promise<unknown>; cards(p: unknown): { adds: unknown[]; wires: unknown[]; leg: { at: number; group: { steps: unknown[] } } }[]; notes(p: unknown, k: null): unknown[]; edit: unknown }
  interface Inner { getSteps(f: () => void): Promise<Steps>; furn: { units: { no: number }[] }; getSurvey(f: () => void): Promise<{ ready(): Promise<boolean>; rows(): { cells: Record<string, { n: number; finds: unknown[]; blinds: unknown[] }> }[] }>; getLights(f: () => void): Promise<{ pack(a: () => boolean): Promise<HTMLElement | null> }> }
  /** later: 뒤판을 맨 나중에 붙이는 차례로 고친 것 */ const guide = async (v: Inner, later = false): Promise<{ wires: [string, string[]][]; notes: string[] }> => { const s = await v.getSteps(() => undefined); /* 철물을 처음 세는 동안에는 null이다 */ const plan = await vi.waitFor(async () => { const p = await s.planOf(v.furn.units.find((u) => u.no === 2)); expect(p).not.toBeNull(); return p; }, { interval: 5, timeout: 8000 }); if (later) { const back = s.cards(plan).find((c) => c.adds.some((m) => mixText(m as never).includes('윗뒤판')))!; const { steps } = back.leg.group; /* 처음 놓을 것이면 첫 단계다 */ const from = back.adds.some((m) => /^처음.*윗뒤판/.test(clean(mixText(m as never)))) ? 0 : back.leg.at; steps.push(...steps.splice(from, 1)); } return { wires: s.cards(plan).flatMap((c): [string, string[]][] => (c.wires.length ? [[clean(mixText(c.adds[0] as never)), c.wires.map((m) => clean(mixText(m as never)))]] : [])), notes: s.notes(plan, null).map((m) => clean(mixText(m as never))) }; };
  const last = (view as unknown as { chain: { view: Inner }[] }).chain.at(-1)!.view;
  const made = await guide(last);
  expect(made.notes).toEqual([]);
const lamp = expect.stringMatching(/^조명 달기: 조명 1 · 아래쪽 면 · 프로파일 758 mm · 띠 750 mm · 2번$/);
  const wire = '조명 1 · 오른쪽 → 안정기 1 · 1432 mm · 구멍을 지나는 판 2, 3';
  // 앱이 정한 차례는 뒤판을 먼저 붙인다: 마지막 구멍이 있는 윗판을 붙인 다음 앞에서 끼운다. 뒤판을 나중에 붙이게 고치면 그 단계의 앞이다
  expect([made.wires, (await guide(last, true)).wires]).toEqual([[['붙일 것: 3번 윗윗판', [lamp, `뒤를 막은 판이 이미 있으니 이 단계 다음에 앞에서 전선 끼우기: ${wire}`]]], [[expect.stringContaining('윗뒤판'), [lamp, `이 단계의 판으로 막기 전에 전선 끼우기: ${wire}`]]]]);
  // 처음 가구의 설명서는 그 부품들에 홈과 구멍이 없다고 말한다
  expect((await guide(view as unknown as Inner)).notes).toEqual([expect.stringMatching(/^이 부품들에는 조명의 홈과 전선 구멍이 아직 없습니다/)]);
  // 가구마다 확인과 작업 묶음에도 같은 답이 든다: 조명과 안정기가 벽장의 줄에
  const survey = await last.getSurvey(() => undefined);
  await survey.ready();
  expect(survey.rows().map((r) => [r.cells.lamp!.n, r.cells.lamp!.finds.length + r.cells.lamp!.blinds.length])).toEqual([[0, 0], [2, 0]]);
  expect(clean((await (await (view as unknown as Inner).getLights(() => undefined)).pack(() => true))!.textContent!)).toContain('조명마다 자를 길이');
  // 그 벽장을 900으로 넓히면 홈과 구멍을 새 크기에서 다시 셈한다. 조명은 구멍의 뒤, 나누기의 앞이다
  const deeds = (): string[] => texts('.deeds li').map((x) => x.replace(/고치기|빼기|더하기/g, ''));
  expect(deeds()).toEqual(['크기를 바꾼 가구', '이어진 장의 폭 나누기', '장 안의 선반 · 서랍 · 칸막이', '앞판의 줄과 틈 맞추기', '짠 문의 홈과 장부', '현장 벽에 맞추기', '콘센트와 전선 구멍', '위에서 놓는 인덕션과 개수대', '가구 속의 조명완료', '상판을 나누고 잇기']);
  $('[data-deed="더하기 size"]').click();
  const unit = await vi.waitFor(() => $<HTMLSelectElement>('[data-size="unit"]'), { interval: 5, timeout: 8000 });
  unit.selectedIndex = [...unit.options].findIndex((o) => /가구 2|벽장/.test(clean(o.textContent!)));
  unit.dispatchEvent(new Event('change'));
  await wait(() => expect($<HTMLInputElement>('[data-size="to-0"]').placeholder + clean($('.resize').textContent!)).toContain('300'));
  const to = $<HTMLInputElement>('[data-size="to-0"]');
  to.value = '900';
  to.dispatchEvent(new Event('change'));
  $('[data-size="go"]').click();
  await wait(() => $('[data-size="all"]'));
  $('[data-size="all"]').click();
  await wait(() => expect([deeds(), mills('윗밑판')]).toEqual([['크기를 바꾼 가구완료', '이어진 장의 폭 나누기', '장 안의 선반 · 서랍 · 칸막이', '앞판의 줄과 틈 맞추기', '짠 문의 홈과 장부', '현장 벽에 맞추기', '콘센트와 전선 구멍', '위에서 놓는 인덕션과 개수대', '가구 속의 조명완료', '상판을 나누고 잇기'], [['hole', 8, 18], ['pocket', [864, 17], 8]]]));
});
it('모자라거나 부딪히면 까닭을 말하고 열지 않는다. 넣지 않은 칸은 0이 아니다', async () => {
  await open();
  await fill('9');
  await idle();
  const n = asks.length;
  // 9 W의 80%는 7.2 W
  await wait(() => expect(rows('안정기마다')[1]).toEqual(['용량이 0.3 W 모자람한 토막의 용량이 안정기 하나의 몫을 넘어 나눌 수 없음']));
  at<HTMLElement>('open').click();
  expect([texts('.lights .nest-error[role="alert"]').filter(Boolean), asks.length]).toEqual([['부딪히거나 모자란 것을 먼저 고치세요. 버릴 판의 도면이 나가지 않게 열지 않습니다.'], n]);
  type('drivers-0-watt', '');
  await wait(() => expect(texts('.lights .light-lacks li')).toEqual(['안정기 1: 안정기의 용량을 넣지 않음']));
  type('rule-hole', '없음');
  expect([at('rule-hole').getAttribute('aria-invalid'), texts('#light-error')]).toEqual(['true', ['값을 읽지 못했습니다. 0보다 큰 수를 넣으세요.']]);
  // 앞에서 12면 폭 17의 홈 앞에 3.5만 남는다
  type('drivers-0-watt', '30');
  type('lamp-0-off', '12');
  await wait(() => expect(rows('조명마다 자를 길이')[1]).toEqual(['홈의 옆으로 남는 살 3.5 mm: 넣은 값 6 mm보다 얇음']));
  // 637차: 0.02만 모자라면 둘이 같은 글(6 mm)로 보이지 않게 갈리는 자리까지 적는다
  type('lamp-0-off', '14.48');
  await wait(() => expect(rows('조명마다 자를 길이')[1]).toEqual(['홈의 옆으로 남는 살 5.98 mm: 넣은 값 6 mm보다 얇음']));
});
