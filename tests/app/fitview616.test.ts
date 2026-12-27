// @vitest-environment jsdom
/**
 * 616차: 「현장 벽에 맞추기」의 화면(src/app/fitview.ts · fitlay.ts · fitstore.ts) — 잰 값을 넣으면 들어가는지와 필러의 네 변을 말하고, 필러와 구멍을 더한 가구를 이 탭에서 열고, 이름 붙여 기억하고 파일로 주고받는다. 셈은 tests/fit616.test.ts, 답은 손으로 셈한 것이다
 * 워커 대신 같은 함수(platesjob.ts fittedPlates)를 바로 부른다
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { freshSite, type Site } from '../../src/app/fitjob';
import { type KeptFit, resetSites, saveSites, SITES_KEY } from '../../src/app/fitstore';
import { KEEP_KEY } from '../../src/app/keepkey';
import type { FitView } from '../../src/app/fitview';
import { installLocalization } from '../../src/app/i18n';
import { PlatesView } from '../../src/app/platesview';
import type { FitAsk, PlateList } from '../../src/app/protocol';
import { fittedPlates, sceneToPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { type Coat, painted, type Scene, scopeOf } from '../finishents';
import type { V } from '../twowriters';

type Part = readonly [name: string, at: V, size: V];
/** 옆판이 바닥까지 온 아래장 둘(폭 600 · 800, 밑판의 밑 100)과 상판. 문은 왼쪽 장에 하나 */
const base = (k: string, x: number, w: number): Part[] => [[`${k}옆판`, [x, 0, 0], [18, 560, 820]], [`${k}옆판`, [x + w - 18, 0, 0], [18, 560, 820]], [`${k}밑판`, [x + 18, 0, 100], [w - 36, 560, 18]], [`${k}윗판`, [x + 18, 0, 802], [w - 36, 560, 18]], [`${k}뒤판`, [x + 18, 540, 118], [w - 36, 9, 684]], [`${k}선반`, [x + 18, 20, 400], [w - 36, 500, 18]]];
const coat: Coat = (n) => (n.endsWith('뒤판') ? 'Oak' : 'White');
let scene: Scene;
beforeAll(() => {
  const parts = [...base('A', 0, 600), ...base('B', 600, 800)];
  scene = painted(coat, parts);
});
let view: PlatesView;
let i18n: (() => void) | null = null;
afterEach(() => { view.drop(); i18n?.(); i18n = null; document.documentElement.lang = ''; history.replaceState(null, '', '/'); resetSites(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const f = <E extends HTMLElement = HTMLInputElement>(key: string): E => $<E>(`[data-fit="${key}"]`);
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const type = (key: string, v: string): void => { f(key).value = v; f(key).dispatchEvent(new Event('change')); };
const asks: FitAsk[] = [];
let docs = 0;
const open = async (print = 6): Promise<{ d: SkpDoc; fit: () => FitView }> => {
  document.body.replaceChildren();
  asks.length = 0;
  const d = Object.assign(createDoc('부엌.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(print).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async ({ fit }: { fit: FitAsk }) => { asks.push(structuredClone(fit)); return { blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit } })) as object) } as unknown as MeshFile; } });
  await view.start();
  $('.plate-fit').click();
  await vi.waitFor(() => void $('[data-fit="open"]'), { interval: 5, timeout: 5000 });
  return { d, fit: () => (view as unknown as { fit: FitView }).fit };
};
const list = (): PlateList => (view as unknown as { inner: { view: { list: PlateList } } }).inner.view.list;

describe('616차: 잰 벽에 맞춘 가구의 화면', () => {
  /** 폭 1450 · 1444 · 1440, 왼쪽 벽이 위로 6 들어옴. 왼쪽 귀는 직각(400 · 600의 대각선), 오른쪽 귀는 600에서 6 좁아짐. 바닥은 오른쪽으로 10, 앞으로 2 ~ 4 낮아짐 */
  const WALL: Record<string, string> = { 'widths-0-w': '1450', 'widths-0-l': '50', 'widths-1-w': '1444', 'widths-1-l': '52', 'widths-2-w': '1440', 'widths-2-l': '56', 'corner-0-a': '400', 'corner-0-b': '600', 'corner-0-c': '721.11', 'corner-1-deep': '600', 'corner-1-by': '-6', 'floor-0-back': '1000', 'floor-0-front': '1004', 'floor-1-back': '1006', 'floor-1-front': '1008', 'floor-2-back': '1010', 'floor-2-front': '1012' };
  const fill = (l: Record<string, string>): void => { for (const [k, v] of Object.entries(l)) type(k, v); };
  const outlet = (): void => { f('thing-add').click(); fill({ 'thing-0-x': '300', 'thing-0-z': '600', 'thing-0-w': '80', 'thing-0-h': '80' }); };
  const kept = (): KeptFit | undefined => (view as unknown as { furn: { kept: { fit?: KeptFit } } }).furn.kept?.fit;
  /** 이어질 것이 없는 다른 파일: 적던 것이 다 저장된 다음에 이름 붙여 기억한 것만 남긴다 */
  const other = async (print: number): Promise<void> => { await vi.waitFor(() => expect(localStorage.getItem(KEEP_KEY)).toContain('한강 부엌'), { interval: 5 }); const had = localStorage.getItem(SITES_KEY); localStorage.clear(); if (had) localStorage.setItem(SITES_KEY, had); await open(print); };
  it('비운 칸은 재지 않은 것이라 답을 비우고, 다 넣으면 필러의 네 변과 다리, 구멍을 말한다. 맞춘 가구로 열면 필러와 뚫은 뒤판이 부품표에 있고 처음으로 돌아온다', async () => {
    const { d } = await open();
    expect([texts('.fit-sum'), f<HTMLButtonElement>('open').disabled, texts('.fit-lacks li')[0]]).toEqual([['들어가는지 아직 알 수 없습니다.'], true, '벽과 벽 사이의 폭을 재지 않아 들어가는지 알 수 없습니다.']);
    // 한 높이만 재면 그 높이의 남는 폭만 말한다
    type('widths-0-w', '1450');
    expect([texts('.fit-sum'), texts('.fit-spare li')]).toEqual([['들어가는지 아직 알 수 없습니다.'], ['높이 100 mm에서 폭이 50 mm 남음']]);
    fill(WALL);
    outlet();
    const said = texts('.fit .nest-lots li');
    expect([texts('.fit-sum'), said.filter((x) => /필러|걸레받이|콘센트/.test(x))]).toEqual([['들어갑니다. 두 끝의 가장 좁은 틈을 더하면 39 mm입니다.'], [
      '왼쪽 필러(가구): 아래 변 19.5 mm · 위 변 21 mm · 가구 쪽 변 824.1 mm · 벽 쪽 변 824 mm',
      '오른쪽 필러(가구): 아래 변 25.5 mm · 위 변 19.5 mm · 가구 쪽 변 832.1 mm · 벽 쪽 변 832.3 mm',
      ...said.filter((x) => x.startsWith('걸레받이')), '뒤벽: 콘센트 1 · 가구 · 90 × 90 mm · 가구의 왼쪽 끝에서 274.3 mm · 가구의 밑에서 595 mm · 뚫을 판: 7번 A뒤판',
    ]]);
    f('open').click();
    await vi.waitFor(() => void $('.plate-back'), { interval: 5, timeout: 5000 });
    const rows = list().rows.map((r) => [r.names.join('/'), r.count, r.holes]);
    expect([rows.filter(([n]) => /필러|뒤판/.test(n as string)), asks[0]!.adds.length >= 3, asks[0]!.cuts.length]).toEqual([[['오른쪽 필러(가구)', 1, 0], ['왼쪽 필러(가구)', 1, 0], ['B뒤판', 1, 0], ['A뒤판', 1, 1]], true, 1]);
    $('.plate-back').click();
    await vi.waitFor(() => void $('[data-fit="open"]'), { interval: 5, timeout: 5000 });
    expect([f('widths-0-w').value, (d.plates as unknown as { list: PlateList }).list.rows.length]).toEqual(['1450', 7]);
  });
  it('좁은 벽에서는 얼마가 모자라고 폭을 얼마나 줄이면 되는지 말한다. 잘못 친 칸은 그렇다고 말하고 값을 버리지 않는다. 지운 칸은 0이 아니라 재지 않은 것이다', async () => {
    await open();
    fill({ ...WALL, 'widths-2-w': '1396' });
    const [short, advice] = texts('.fit-shorts li');
    // 높이 820에서 폭은 1450 → 1444(높이 1200)와 100 → 1200 사이다: 높은 데의 좁은 폭은 닿지 않는다
    expect([texts('.fit-sum'), short, advice]).toEqual([['들어갑니다. 두 끝의 가장 좁은 틈을 더하면 39 mm입니다.'], undefined, undefined]);
    fill({ 'widths-0-w': '1390', 'widths-1-w': '1390' });
    expect([texts('.fit-sum'), texts('.fit-shorts li').map((x) => x.replace(/\d+(\.\d+)?/g, '#'))]).toEqual([['들어가지 않습니다.'], ['폭이 # mm 모자랍니다. 왼쪽은 높이 # mm의 벽 쪽, 오른쪽은 높이 # mm의 앞줄에서 가장 좁습니다.', '가구의 폭을 모두 # mm 줄이면 들어갑니다. 「크기를 바꾼 가구」에서 바꿀 수 있습니다.']]);
    type('widths-1-w', '천사백');
    expect([$('#fit-error').textContent, f('widths-1-w').getAttribute('aria-invalid'), f('widths-1-w').value]).toEqual(['길이를 읽지 못했습니다. 재지 않았으면 비워 두세요.', 'true', '천사백']);
    for (const k of [0, 1, 2]) type(`widths-${k}-w`, '');
    expect([texts('.fit-sum'), $('#fit-error').hidden]).toEqual([['들어가는지 아직 알 수 없습니다.'], true]);
    await vi.waitFor(() => expect(kept()?.walls[0]!.site.widths.map((x) => [x.w, x.l])).toEqual([[null, 50], [null, 52], [null, 56]]), { interval: 5 });
  });
  it('값을 넣은 다음 다른 칸을 치는 동안 늦게 끝난 셈이 칸을 바꾸지 않는다: 치던 글과 초점, 누르던 단추가 그대로다', async () => {
    await open();
    fill(WALL);
    const [next, button] = [f('ceiling-0-h'), f<HTMLButtonElement>('open')];
    next.focus();
    next.value = '23';
    const told = (): boolean => texts('.fit .hint').some((x) => x.startsWith('문과 서랍은 90°까지'));
    expect(told()).toBe(false);
    await vi.waitFor(() => expect(told()).toBe(true), { interval: 5, timeout: 5000 });
    expect([document.activeElement === next, next.isConnected, f('ceiling-0-h').value, f<HTMLButtonElement>('open') === button, button.disabled, texts('[data-fit="fold-floor"]')]).toEqual([true, true, '23', true, false, ['바닥의 높이 차 · 잰 데 3곳']]);
  });
  it('618차: 기둥에 걸리는 누운 판은 따낼 자리를 말하고 그만큼 따낸 부품으로 짓는다. 세운 뒤판은 걸린다고만 하고, 끄면 따내지 않는다', async () => {
    await open();
    fill(WALL);
    f('thing-add').click();
    f<HTMLSelectElement & HTMLInputElement>('thing-0-kind').value = 'post';
    f('thing-0-kind').dispatchEvent(new Event('change'));
    fill({ 'thing-0-x': '300', 'thing-0-z': '0', 'thing-0-w': '100', 'thing-0-h': '2300', 'thing-0-d': '60' });
    const told = texts('.fit .nest-lots li').filter((x) => x.includes('폭 1'));
    // 기둥의 둘레로 5 mm씩. 선반은 뒤에서 40 물러나 있다(560 − 520)
    expect(told).toEqual(['튀어나온 기둥이나 보 1: 4번 A밑판 [1/2]: 왼쪽 끝에서 255.4 mm, 폭 110 × 깊이 65 mm · 4번 A윗판 [2/2]: 왼쪽 끝에서 255.4 mm, 폭 110 × 깊이 65 mm · 5번 A선반: 왼쪽 끝에서 255.4 mm, 폭 110 × 깊이 25 mm · 따내지 않는 것: 7번 A뒤판']);
    f('open').click();
    await vi.waitFor(() => void $('.plate-back'), { interval: 5, timeout: 5000 });
    expect([asks.at(-1)!.notches!.length, list().rows.filter((r) => /밑판|윗판/.test(r.names.join())).map((r) => [r.names.join('/'), r.count])]).toEqual([3, [['B밑판/B윗판', 2], ['A밑판/A윗판', 2]]]);
    $('.plate-back').click();
    await vi.waitFor(() => void $('[data-fit="open"]'), { interval: 5, timeout: 5000 });
    f('take-notch').click();
    expect(texts('.fit .nest-lots li').filter((x) => x.includes('폭 1'))).toEqual([]);
  });
  it('이름 붙여 기억한 벽을 다른 파일에서 불러 쓰고, 파일로 옮긴다. CSV와 빈 종이에는 재지 않은 칸이 비어 있다', async () => {
    const saved: Blob[] = [];
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: (b: Blob) => { saved.push(b); return 'blob:x'; }, revokeObjectURL() {} }));
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await open();
    fill(WALL);
    f('remember').click();
    expect(texts('.fit-said')).toEqual(['잰 벽의 이름을 먼저 넣으세요.']);
    type('name', '한강 부엌');
    f('remember').click();
    f('export').click();
    const csv = (view as unknown as { fit: FitView }).fit.csvText();
    expect(csv.split('\n').filter((x) => x.includes('필러(가구)')).map((x) => x.split(',').slice(1, 7).join())).toEqual(['"왼쪽 필러(가구)",19.5,21,824.1,824,19.5', '"오른쪽 필러(가구)",25.5,19.5,832.1,832.3,19.5']);
    await other(9);
    expect([f('widths-0-w').value, texts('[data-fit="recall"] option')]).toEqual(['', ['고르세요', '한강 부엌']]);
    f<HTMLSelectElement & HTMLInputElement>('recall').value = '0';
    f('recall').dispatchEvent(new Event('change'));
    expect([f('name').value, texts('.fit-sum')]).toEqual(['한강 부엌', ['들어갑니다. 두 끝의 가장 좁은 틈을 더하면 39 mm입니다.']]);
    f('forget').click();
    expect(localStorage.getItem(SITES_KEY)).not.toContain('한강');
    // 저장한 파일을 되읽는다: 하나뿐이고 적은 것이 없으면 바로 쓴다
    await other(11);
    await (view as unknown as { fit: { load(f: unknown): Promise<void> } }).fit.load({ text: () => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsText(saved[0]!); }) });
    expect([f('name').value, f('corner-0-c').value, f('ceiling-0-h').value, texts('.fit-said')]).toEqual(['한강 부엌', '721.11', '', ['잰 벽 1개를 더했습니다']]);
    let page: HTMLElement | null = null;
    vi.spyOn(window, 'print').mockImplementation(() => { page = $('.print-sheet').cloneNode(true) as HTMLElement; });
    f('blank').click();
    await vi.waitFor(() => expect(page).not.toBeNull(), { interval: 5 });
    const cells = [...page!.querySelectorAll('.fit-blank')].map((t) => [t.querySelectorAll('tbody tr').length, [...t.querySelectorAll('tbody td')].filter((x) => !x.textContent).length]);
    // 표마다 줄 수와 빈 칸: 폭과 바닥은 다섯 줄에 세 줄을 쟀고, 천장과 뒤벽 · 두 옆벽의 배부름(옆벽은 세 줄 — 625차)은 자리만 적혀 있고, 귀는 한쪽마다 세 칸과 두 칸을 쟀다
    expect(cells).toEqual([[5, 6], [5, 6], [5, 7], [5, 7], [3, 3], [3, 3], [2, 7], [6, 42]]);
  });
  it('네 언어의 화면과 종이, 맞춘 가구의 이름에 한국어가 남지 않는다', async () => {
    const korean: string[] = [];
    // 좁은 벽 · 재지 않은 천장 · 두 콘센트(하나는 자리를 모름) · 기둥 · 옆벽의 길이
    const none = { a: null, b: null, c: null };
    const site: Site = { ...freshSite(), widths: [[100, 1390, 50], [1200, 1444, 52]].map(([z, w, l]) => ({ z: z!, w: w!, l: l! })), corners: [{ ...none, deep: 600, by: -60, long: 1500 }, { ...none, deep: 600, by: 6, long: null }], floor: [[0, 1000, 1004], [1400, 1010, 1012]].map(([x, back, front]) => ({ x: x!, back: back!, front: front! })), bow: [{ x: 0, out: 0 }, { x: 700, out: 6 }, { x: 1400, out: 0 }], things: [{ kind: 'outlet', on: 'back', x: 300, z: 600, w: 80, h: 80, d: null }, { kind: 'vent', on: 'left', x: null, z: null, w: null, h: null, d: null }, { kind: 'post', on: 'back', x: 0, z: 0, w: 90, h: 800, d: 70 }] };
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      history.replaceState(null, '', `/?lang=${lang}`);
      i18n = await installLocalization(document.body);
      saveSites(localStorage, [{ name: '잰 데', site }]);
      await open();
      f('recall').value = '0';
      f('recall').dispatchEvent(new Event('change'));
      type('widths-1-z', '?');
      let page = '';
      vi.spyOn(window, 'print').mockImplementation(() => { page = $('.print-sheet').textContent!; });
      f('print').click();
      await vi.waitFor(() => expect(page).not.toBe(''), { interval: 5 });
      const left = (x: string): string[] => x.replaceAll(/부엌\.skp|부엌|잰 데|[AB](옆판|밑판|윗판|뒤판|선반)/g, '').match(/[^.·:]*[가-힣][^.·:]*/g) ?? [];
      await vi.waitFor(() => expect(left($('.fit').textContent!)).toEqual([]), { interval: 5, timeout: 1500 }).catch(() => korean.push(`${lang}: ${left($('.fit').textContent!).slice(0, 6).join(' | ')}`));
      const labels = [...document.querySelectorAll('.fit [aria-label]')].map((x) => x.getAttribute('aria-label')!).join(' · ');
      for (const [k, x] of Object.entries({ 종이: page, 이름표: labels, CSV: (view as unknown as { fit: FitView }).fit.csvText() })) if (left(x).length) korean.push(`${lang} ${k}: ${left(x).slice(0, 6).join(' | ')}`);
      view.drop();
      i18n?.();
      i18n = null;
      document.body.replaceChildren();
    }
    expect(korean).toEqual([]);
  });
});
