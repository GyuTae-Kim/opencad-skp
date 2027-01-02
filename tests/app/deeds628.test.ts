// @vitest-environment jsdom
/**
 * 628차: 고친 가구를 한 번 더 고치기(src/app/platesview.ts의 deeds · deeds.ts · origins.ts, 워커의 fittedPlates past) — 벽에 맞춘 상판에 콘센트 구멍을 내고 둘로 나눈다. 어느 것부터 눌러도 같은 차례로 하고, 하나만 고치거나 뺄 수 있고, 하지 못하면 그 앞까지만 보이며 까닭을 말한다
 * 워커 대신 같은 함수(platesjob.ts fittedPlates)를 바로 부른다. 답은 손으로 셈한 것이다
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetSites } from '../../src/app/fitstore';
import type { Kept } from '../../src/app/keep';
import { PlatesView } from '../../src/app/platesview';
import type { FitAsk, PlateList } from '../../src/app/protocol';
import { resetTops } from '../../src/app/topstore';
import { fittedPlates, sceneToPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { cabinet, kitchen } from '../deedents';
import { type Scene, scopeOf } from '../finishents';

/** 아래장 둘(폭 600 · 800, 저마다 그룹)과, 두 장에 걸쳐 따로 놓은 상판(1400 × 580 × 30, 앞으로 20 나옴) */
let scene: Scene;
beforeAll(() => { scene = kitchen([['A장', [0, 0, 0], cabinet('A', 600)], ['B장', [600, 0, 0], cabinet('B', 800)]], [['상판', [0, -20, 720], [1400, 580, 30]]]); });
let view: PlatesView;
afterEach(() => { view.drop(); resetSites(); resetTops(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const type = (q: string, v: string): void => { const x = $<HTMLInputElement>(q); x.value = v; x.dispatchEvent(new Event('change')); };
const pick = (q: string, text: RegExp): void => { const x = $<HTMLSelectElement>(q); x.selectedIndex = [...x.options].findIndex((o) => text.test(o.textContent!)); x.dispatchEvent(new Event('change')); };
const until = (what: () => unknown): Promise<void> => vi.waitFor(() => { if (!what()) throw new Error('아직'); }, { interval: 5, timeout: 5000 });
const calls: { past: number }[] = [];
let docs = 0;
const open = async (print = 6): Promise<SkpDoc> => {
  document.body.replaceChildren();
  calls.length = 0;
  const d = Object.assign(createDoc('부엌.skp', 1, { scene } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(scene);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(print).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(scene, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async ({ fit, past = [] }: { fit: FitAsk; past?: FitAsk[] }) => { calls.push({ past: past.length }); return { blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit, past } })) as object) } as unknown as MeshFile; } });
  await view.start();
  return d;
};
interface Inside { list: PlateList; furn: { units: { no: number; own: number[] }[]; aparts: { row: number; nth: number }[]; owner(row: number, nth: number): { no: number } | null; kept: Kept | null } }
const root = (): Inside => view as unknown as Inside;
const inner = (): Inside => (view as unknown as { inner: { view: Inside } }).inner.view;
/** 이름 · 크기 · 구멍의 수. 상판과 필러만 */
const rows = (l = inner().list): string[] => l.rows.flatMap((r) => (r.names.some((n) => /상판|필러/.test(n)) ? [`${r.names.map((n) => n.replace(/\(.*/, '')).sort().join('+')} ×${r.count} ${r.size.map((v) => Math.round(v * 10) / 10).join('×')}${r.holes ? ` 구멍 ${r.holes}` : ''}`] : [])).sort();
/** 첫째(크기 바꾸기 — 630차, size630.test.ts)와 조명(632차, light632.test.ts), 위에서 놓는 기구(633차, drop633.test.ts), 이어진 장의 폭 나누기(634차, row634.test.ts), 앞판의 줄과 틈 맞추기(636차, front636.test.ts)는 빼고 */
const deeds = (): string[] => texts('.deeds li').slice(1).filter((x) => !/^(?:가구 속의 조명|위에서 놓는|이어진 장|장 안의|앞판의 줄|짠 문의)/.test(x)).map((x) => x.replace(/^.*(벽|구멍|잇기)/, '$1').replace(/고치기|빼기|더하기/g, ''));
/** 셋이 차례로 어떤가 */
const state = (...l: string[]): Promise<void> => vi.waitFor(() => expect(deeds()).toEqual(l), { interval: 5, timeout: 5000 });
/** 벽 1450(가구 1400)이 두 끝에서 25씩 남고 곧다 */
const wall = async (w = '1450', l = '50'): Promise<void> => {
  if (!document.querySelector('[data-fit="open"]')) $('.plate-fit').click();
  await until(() => document.querySelector('[data-fit="open"]'));
  const square = { a: '400', b: '600', c: '721.11' };
  for (const k of [0, 1, 2]) { type(`[data-fit="widths-${k}-w"]`, w); type(`[data-fit="widths-${k}-l"]`, l); for (const side of ['back', 'front']) type(`[data-fit="floor-${k}-${side}"]`, '1000'); type(`[data-fit="bow-${k}-out"]`, '0'); }
  for (const k of [0, 1]) for (const [c, v] of Object.entries(square)) type(`[data-fit="corner-${k}-${c}"]`, v);
};
/** 상판에 왼쪽 끝에서 x, 앞 끝에서 200에 지름 60 */
const hole = async (x: string): Promise<void> => {
  $('.plate-hole').click();
  await until(() => document.querySelector('[data-hole="add"]'));
  $('[data-hole="add"]').click();
  pick('[data-hole="0-unit"]', /어느 가구에도/);
  for (const [k, v] of [['w', '60'], ['x', x], ['y', '200']]) type(`[data-hole="0-${k}"]`, v!);
};
/** 상판을 앞 변의 왼쪽 끝에서 s에 끊는다 */
const seam = async (s: string): Promise<void> => {
  $('.plate-top').click();
  const idle = (): unknown => document.querySelector('[data-top="open"]') && !texts('.tops .cmp-status')[0];
  await until(idle);
  pick('[data-top="other"]', /상판/);
  await until(() => idle() && document.querySelector('[data-top="0-add"]'));
  $('[data-top="0-add"]').click();
  type('[data-top="0-s-0"]', s);
};
const [ON, OFF] = ['완료', ''];
const three = (a: string, b: string, c: string): [string, string, string] => [`벽에 맞추기${a}`, `구멍${b}`, `잇기${c}`];

describe('628차: 고친 가구를 한 번 더 고치기', () => {
  it('벽에 맞춰 두 끝이 25씩 나간 상판에 구멍을 내고 나눈다. 자리는 지금의 끝에서 넣고, 기억은 처음 모형의 끝에서 잰 것이다. 토막과 필러를 두 번 세지 않는다. 벽맞춤만 빼도 구멍과 이음은 가구의 같은 자리다', async () => {
    await open();
    const all = root().list.rows.reduce((n, r) => n + r.count, 0);
    await wall();
    $('[data-fit="open"]').click();
    await state(...three(ON, OFF, OFF));
    expect(rows()).toEqual(['상판 ×1 1450×580×30', '오른쪽 필러+왼쪽 필러 ×2 720×25×18']);
    await hole('500');
    expect(texts('.hole-said li')[0]).toMatch(/왼쪽 끝에서 500 mm · 앞 끝에서 200 mm/);
    $('[data-hole="open"]').click();
    await state(...three(ON, ON, OFF));
    await seam('900');
    // 구멍은 끝에서 470 ~ 530이다
    expect(texts('.top-said li')[0]).toMatch(/왼쪽 끝에서 900 mm · 구멍이나 따낸 자리까지 370 mm/);
    $('[data-top="open"]').click();
    await state(...three(ON, ON, ON));
    expect(rows()).toEqual(['상판 1/2 ×1 900×580×30 구멍 1', '상판 2/2 ×1 580×550×30', '오른쪽 필러+왼쪽 필러 ×2 720×25×18']);
    // 처음 상판 대신 토막 둘, 필러 둘, 걸레받이 둘
    expect([inner().list.rows.reduce((n, r) => n + r.count, 0) - all, calls.map((x) => x.past), root().furn.kept?.holes?.map((x) => [x.x, x.y].map((v) => Math.round(v! * 100) / 100)), root().furn.kept?.tops?.[0]!.seams?.map((x) => ('leg' in x ? Math.round(100 * x.s) / 100 : x)), root().furn.kept?.deeds]).toEqual([5, [0, 1, 2], [[475, 200]], [875], ['fit', 'hole', 'top']]);
    $('[data-deed="빼기 fit"]').click();
    await state(...three(OFF, ON, ON));
    expect([rows(), root().furn.kept?.deeds, !!root().furn.kept?.fit?.walls.length]).toEqual([['상판 1/2 ×1 875×580×30 구멍 1', '상판 2/2 ×1 580×525×30'], ['hole', 'top'], true]);
  });
  it('이음과 구멍을 먼저 넣고 벽을 나중에 재도 같은 가구가 된다. 다른 날 다시 열어도 함께 고칠 것이 남아 있고, 누르면 차례로 한다', async () => {
    // 632차: 느린 기기처럼. 시계를 부를 때마다 40 ms씩 가면 시간을 보고 쉬는 셈이 걸음마다 쉰다. 전에는 그사이 다시 시작한 셈을 기다리지 않아 까닭 없이 「하지 못함」이 되었다
    let t = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => (t += 40));
    await open(7);
    await seam('875');
    $('[data-top="open"]').click();
    await state(...three(OFF, OFF, ON));
    $('[data-deed="더하기 hole"]').click();
    await until(() => document.querySelector('[data-hole="add"]'));
    $('.plate-hole').click();
    await hole('475');
    // 뒤의 이음까지 이어서 한다
    $('[data-hole="open"]').click();
    await state(...three(OFF, ON, ON));
    expect(rows()).toEqual(['상판 1/2 ×1 875×580×30 구멍 1', '상판 2/2 ×1 580×525×30']);
    $('[data-deed="더하기 fit"]').click();
    await until(() => document.querySelector('[data-fit="open"]'));
    await wall();
    $('[data-fit="open"]').click();
    await state(...three(ON, ON, ON));
    const first = rows();
    expect(first).toEqual(['상판 1/2 ×1 900×580×30 구멍 1', '상판 2/2 ×1 580×550×30', '오른쪽 필러+왼쪽 필러 ×2 720×25×18']);
    view.drop();
    await open(7);
    const wait = '아직 하지 않음';
    await state(...three(wait, wait, wait));
    $('[data-deed="all"]').click();
    await state(...three(ON, ON, ON));
    expect(rows()).toEqual(first);
    // 벽을 다시 쟀다: 왼쪽으로 5 더 넓다. 구멍과 이음은 그대로이고 첫 토막만 길어진다
    $('[data-deed="고치기 fit"]').click();
    await until(() => document.querySelector('[data-fit="open"]') && !document.querySelector('.plate-back'));
    pick('[data-fit="place"]', /오른/);
    await wall('1460', '60');
    $('[data-fit="open"]').click();
    await state(...three(ON, ON, ON));
    const [one, two] = rows().map((x) => Number(/×1 ([\d.]+)×/.exec(x)?.[1]));
    expect([one! + rows()[1]!.split('×').map(Number)[2]!, two]).toEqual([1460, 580]);
  });
  it('뒤의 것이 맞지 않으면 그 앞까지만 짓고 까닭을 말하며, 넣은 것은 지우지 않는다. 고치면 나머지까지 이어서 한다', async () => {
    await open(8);
    await seam('700');
    $('[data-top="open"]').click();
    await state(...three(OFF, OFF, ON));
    $('[data-deed="더하기 hole"]').click();
    await until(() => document.querySelector('[data-hole="add"]'));
    $('.plate-hole').click();
    await hole('710');
    $('[data-hole="open"]').click();
    await state(...three(OFF, ON, '하지 못함'));
    expect([rows(), texts('#top-error'), texts('.deeds [role="alert"]').length, root().furn.kept?.tops?.[0]!.seams]).toEqual([['상판 ×1 1400×580×30 구멍 1'], ['상판: 구멍을 지나거나 귀 하나에 둘인 이음이 있어 나눌 수 없습니다. 이음을 옮기세요'], 1, [{ leg: 0, s: 700 }]]);
    type('[data-top="0-s-0"]', '900');
    $('[data-top="open"]').click();
    await state(...three(OFF, ON, ON));
    expect(rows()).toEqual(['상판 1/2 ×1 900×580×30 구멍 1', '상판 2/2 ×1 580×500×30']);
  });
  it('필러에 낸 구멍은 벽맞춤을 빼면 다른 판에 나지 않고, 낼 판이 없다고 말한다', async () => {
    await open(9);
    await wall('1520', '85');
    $('[data-fit="open"]').click();
    await state(...three(ON, OFF, OFF));
    $('.plate-hole').click();
    await until(() => document.querySelector('[data-hole="add"]'));
    $('[data-hole="add"]').click();
    pick('[data-hole="0-unit"]', /어느 가구에도/);
    pick('[data-hole="0-plank"]', /왼쪽 필러/);
    // 폭 60인 필러의 앞을 본다
    for (const [k, v] of [['w', '30'], ['x', '30'], ['y', '300']]) type(`[data-hole="0-${k}"]`, v!);
    $('[data-hole="open"]').click();
    await state(...three(ON, ON, OFF));
    expect(rows().filter((x) => /필러/.test(x))).toEqual(['오른쪽 필러 ×1 720×60×18', '왼쪽 필러 ×1 720×60×18 구멍 1']);
    $('[data-deed="빼기 fit"]').click();
    await state(...three(OFF, '하지 못함', OFF));
    expect([texts('#hole-error'), root().furn.kept?.holes?.length, !!document.querySelector('.plate-back')]).toEqual([['구멍 1: 적어 둔 판이 지금의 가구에 없습니다. 낼 판을 다시 고르거나 이 구멍을 빼세요'], 1, false]);
  });
});
