// @vitest-environment jsdom
/**
 * 617차: 「우리 장으로 벽 채우기」의 화면(src/app/runview.ts) — 열린 파일의 장을 보관하고, 벽의 폭과 차례를 넣어 나누고, 지은 부엌을 이 탭에서 연다. 셈은 tests/run617.test.ts
 * 워커 대신 같은 함수(convert/cabs.ts)를 바로 부른다. 앱 하나를 차례대로 쓴다
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { resetCabs } from '../../src/app/cabstore';
import { copiesOf } from '../../src/app/apartmesh';
import { createDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import { PlatesView } from '../../src/app/platesview';
import type { KeepAsk, PlateList, RunAsk } from '../../src/app/protocol';
import { keepPlates, runPlates } from '../../src/convert/cabs';
import * as job from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { type Coat, painted, scopeOf } from '../finishents';
import type { V } from '../twowriters';

type Part = readonly [name: string, at: V, size: V];
const parts: Part[] = [['옆판', [0, 0, 100], [18, 560, 720]], ['옆판', [582, 0, 100], [18, 560, 720]], ['밑판', [18, 0, 100], [564, 560, 18]], ['윗판', [18, 0, 802], [564, 560, 18]], ['뒤판', [18, 551, 118], [564, 9, 684]], ['문', [2, -20, 102], [596, 18, 716]]];
const coat: Coat = (n) => (n === '문' ? 'Oak' : 'White');
/** 열쇠와 값만 두는 저장소 */
const store = new Map<string, unknown>();
const ask = <T,>(result: T): object => { const r: Record<string, unknown> = { result }; queueMicrotask(() => (r.onsuccess as (() => void) | undefined)?.()); return r; };
const box = { put: (v: unknown, k: string) => { store.set(k, structuredClone(v)); return ask(k); }, delete: (k: string) => { store.delete(k); return ask(undefined); }, getAll: () => ask([...store.values()].map((v) => structuredClone(v))), getAllKeys: () => ask([...store.keys()]) };
const idb = { open: () => ask({ transaction: () => { const t: Record<string, unknown> = { objectStore: () => box }; queueMicrotask(() => (t.oncomplete as (() => void) | undefined)?.()); return t; }, close() {} }) };

let view: PlatesView;
let i18n: (() => void) | null = null;
const root = document.createElement('div');
const scene = painted(coat, parts);
const none = (): null => null;
const got = (r: object): MeshFile => ({ blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...r }) as unknown as MeshFile;
const $ = <E extends HTMLElement = HTMLInputElement>(q: string): E => { const x = root.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const r = <E extends HTMLElement = HTMLInputElement>(key: string): E => $<E>(`[data-run="${key}"]`);
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...root.querySelectorAll(q)].map((x) => clean(x.textContent!));
const type = (key: string, v: string): void => { r(key).value = v; r(key).dispatchEvent(new Event('change')); };
const wait = (f: () => unknown): Promise<unknown> => vi.waitFor(() => { if (!f()) throw new Error('아직'); }, { interval: 5, timeout: 5000 });
/** 보관한 장의 수(채우던 벽을 적은 것은 빼고) */
const kept = (): number => [...store.keys()].filter((k) => !k.startsWith('#')).length;
const asks: RunAsk[] = [];
const start = async (): Promise<void> => {
  const d = Object.assign(createDoc('본보기.skp', 1, { scene } as never), { id: 1, panelTab: 'plates' as const });
  const own = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(7).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, got(job.sceneToPlates(scene, 'a.skp', own)));
  d.plates = view;
  Object.assign(view, { makeAs: async (x: { keep?: KeepAsk; run?: RunAsk }) => { if (x.keep) return got(keepPlates(scene, { ...own, plates: { ...own.plates, keep: x.keep } })); asks.push(x.run!); return got(await runPlates(x.run!, 'a.skp', { ...own, plates: { ...own.plates, run: x.run! } }, job)); } });
  await view.start();
  $('.plate-run').click();
  await wait(() => root.querySelector('[data-run="form-name"]'));
};
beforeAll(async () => { document.body.append(root); vi.stubGlobal('indexedDB', idb); await start(); });
afterAll(() => { view.drop(); i18n?.(); document.documentElement.lang = ''; history.replaceState(null, '', '/'); resetCabs(); vi.unstubAllGlobals(); localStorage.clear(); document.body.replaceChildren(); });

describe('617차: 보관한 장으로 벽을 채우는 화면', () => {
  it('열린 파일의 장을 한계와 함께 보관하고, 잘못 넣은 한계는 보관하지 않는다', async () => {
    expect([r('form-name').value, r('form-kind').value, r('form-0-lo').value, r('form-0-hi').value, r('form-2-lo').value]).toEqual(['본보기', 'base', '400', '800', '720']);
    type('form-0-lo', '900');
    r('keep').click();
    await wait(() => texts('.run .nest-error')[0]);
    expect([texts('.run .nest-error'), kept()]).toEqual([['가장 크게는 가장 작게보다 작을 수 없습니다.'], 0]);
    type('form-0-lo', '400');
    type('form-name', '기본 아래장');
    r('keep').click();
    await wait(() => root.querySelector('[data-run="cab-0-edit"]'));
    expect([texts('.run .fit-said'), texts('.run .nest-turns .nest-lots li > span'), kept()]).toEqual([['기본 아래장: 보관했습니다'], ['기본 아래장 · 아래장 · 600 × 720 × 580 mm · 폭 400 ~ 800 mm'], 1]);
  });
  it('폭과 차례를 넣으면 나눈 법을 보이고, 들어가지 않으면 모자란 mm를 말한다. 빈 자리에는 폭이 있어야 한다', () => {
    for (let k = 0; k < 3; k++) r('low-add').click();
    expect([texts('.run-ways label'), r<HTMLButtonElement>('open').disabled]).toEqual([[], true]);
    type('long-wide', '1200');
    expect(texts('.run .fit-shorts li')).toEqual(['모두 가장 좁게 해도 20 mm 모자랍니다 · 1. 기본 아래장, 2. 기본 아래장, 3. 기본 아래장']);
    type('low-1-cab', '-');
    expect(texts('.run .fit-shorts li')).toEqual(['빈 자리에는 폭을 넣으세요.']);
    type('low-1-wide', '600');
    type('long-wide', '1930');
    // 1930 − 600 = 1330: 650 둘과 양쪽 15, 보관한 600 둘과 양쪽 65
    expect([texts('.run-ways label'), r<HTMLButtonElement>('open').disabled]).toEqual([['폭을 고르게: 650 + (600) + 650 · 왼쪽 끝에 15 · 오른쪽 끝에 15 mm', '보관한 폭에 가깝게: 600 + (600) + 600 · 왼쪽 끝에 65 · 오른쪽 끝에 65 mm'], false]);
    expect(root.querySelectorAll('.run .put-pic svg').length).toBe(1);
  });
  it('부엌으로 열면 늘인 장과 한 판의 상판, 이어진 걸레받이가 부품표에 있다. 3D에 올릴 좌표는 32비트다. 돌아오면 넣은 것이 그대로다', async () => {
    type('mat', 'White');
    r('open').click();
    await wait(() => root.querySelector('.plate-back'));
    const inner = (view as unknown as { inner: { view: { d: Parameters<typeof copiesOf>[0]; list: PlateList; furn: { units: { own: number[] }[]; aparts: Parameters<typeof copiesOf>[1][] } } } }).inner.view;
    expect(inner.list.rows.map((x) => `${x.names[0]} ${x.count} ${x.size.map((v) => +v.toFixed(1)).join('×')}`).filter((s) => /상판|걸레|필러|문/.test(s)).sort()).toEqual(['걸레받이(기본 아래장 650) 1 1930×100×18', '문 2 716×646×18', '상판 1 1930×600×30', '왼쪽 필러(기본 아래장 650) 2 820×18×15']);
    expect([asks[0]!.top!.spans, inner.furn.units.length]).toEqual([[[0, 1930, 820, 600]], 2]);
    const wide = inner.furn.aparts.flatMap((a, i) => copiesOf(inner.d, a, i)).filter((c) => !(c.mesh.positions instanceof Float32Array));
    expect(wide).toEqual([]);
    $('.plate-back').click();
    await wait(() => root.querySelector('[data-run="long-wide"]'));
    expect([r('long-wide').value, texts('.run-ways label').length]).toEqual(['1930', 2]);
  });
  it('618차: 옆 벽을 더하면 귀에서 문이 열릴 만큼 띄워 다시 나누고, 옆 줄에 가린 문은 한 번 말한 다음 연다. 장마다 앞은 제 벽에서 방을 본다', async () => {
    // 2분의 1로 나누던 벽은 그대로 두고, 옆 벽에 뒤집은 장 하나. 앞면까지 580, 필러 10과 10이면 600이 든다
    r('on-two').checked = true;
    r('on-two').dispatchEvent(new Event('change'));
    type('b-long-wide', '1230');
    r('b-low-add').click();
    r('b-low-0-flip').checked = true;
    r('b-low-0-flip').dispatchEvent(new Event('change'));
    expect(texts('.run-ways').at(-1)).toContain('폭을 고르게: 600 · 왼쪽 끝에 10 · 오른쪽 끝에 40 mm');
    expect(texts('.run figcaption')).toEqual(['채운 벽의 정면', '옆 벽의 정면', '두 벽을 위에서 본 모양']);
    const before = asks.length;
    r('open').click();
    await wait(() => texts('.run .nest-error').some((s) => s.startsWith('옆 벽의 장에 가려')));
    // 첫 벽의 끝 장은 문이 온 폭이라 옆 줄 뒤에 숨는다
    expect(texts('.run .run-notes li').map((s) => s.split(' · ')[0])).toEqual(['아래 줄의 귀: 필러 10 mm', expect.stringMatching(/^기본 아래장 650: 문이나 서랍이 옆 벽의 장에 .* mm 가립니다$/)]);
    r('open').click();
    await wait(() => root.querySelector('.plate-back'));
    const ask = asks.at(-1)!;
    expect([asks.length > before + 1, ask.items.map((x) => [x.wall ?? 0, !!x.flip]), ask.corner!.low]).toEqual([true, [[0, false], [0, false], [1, true]], { own: 0, ell: null }]);
    const inner = (view as unknown as { inner: { view: { furn: { units: { own: number[] }[]; sideOf(u: unknown): number } } } }).inner.view;
    expect(inner.furn.units.map((u) => inner.furn.sideOf(u)).sort()).toEqual([0, 0, 3]);
    $('.plate-back').click();
    await wait(() => root.querySelector('[data-run="long-wide"]'));
  });
  it('다시 열면 보관한 장과 채우던 벽이 남아 있고, 네 언어의 화면에 한국어는 사람이 붙인 이름뿐이다', async () => {
    view.drop();
    await start();
    await wait(() => root.querySelector('[data-run="cab-0-edit"]'));
    expect([r('long-wide').value, r('low-1-cab').value, texts('.run-ways label').length, r('b-long-wide').value, r('b-low-0-flip').checked]).toEqual(['1930', '-', 3, '1230', true]);
    r('fold-things').click();
    r('thing-add').click();
    const left = (): string[] => [...new Set([...root.querySelectorAll('.run *')].flatMap((x) => [x.children.length ? '' : x.textContent!, x.getAttribute('aria-label') ?? '']).map((x) => clean(x).replaceAll('기본 아래장', '').replaceAll('본보기', '')))].filter((s) => /[가-힣]/.test(s));
    const bad: string[] = [];
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      i18n?.();
      history.replaceState(null, '', `/?lang=${lang}`);
      i18n = await installLocalization(document.body);
      (view as unknown as { runs: { draw(): void } }).runs.draw();
      // 붙박이 글은 화면이 바뀐 다음 옮겨진다
      await vi.waitFor(() => expect(left()).toEqual([]), { interval: 5, timeout: 1000 }).catch(() => bad.push(`${lang} ${left().slice(0, 8).join(' | ')}`));
    }
    expect(bad).toEqual([]);
  });
});
