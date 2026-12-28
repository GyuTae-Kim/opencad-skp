// @vitest-environment jsdom
/**
 * 629차: 귀에서 만나는 두 벽에 함께 맞추기(src/app/fitview.ts · fitwalls.ts · fitgather.ts) — ㄱ자 부엌에서 벽마다 잰 값을 넣어 쌓고, 하나만 빼고, 상판을 그 위에서 뚫는다. 워커 대신 같은 함수를 바로 부른다. 답은 손으로 셈한 것이다
 * 귀는 92°, 두 벽은 곧다. 뒤벽의 가구가 길어 기준이고, 왼쪽 벽은 앞으로 갈수록 왼쪽으로 물러난다: 1640 앞에서 1640 × tan 2° = 57.3
 */
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetSites } from '../../src/app/fitstore';
import type { Kept } from '../../src/app/keep';
import { PlatesView } from '../../src/app/platesview';
import type { FitAsk, PlateList } from '../../src/app/protocol';
import { resetTops } from '../../src/app/topstore';
import { fittedPlates, sceneToPlates } from '../../src/convert/platesjob';
import type { MeshFile } from '../../src/convert/rules';
import { cornered, ell } from '../deedents';
import { type Scene, scopeOf } from '../finishents';

let scene: Scene;
let round: Scene;
let view: PlatesView;
beforeAll(() => { [scene, round] = [ell(), cornered()]; });
afterEach(() => { view.drop(); resetSites(); resetTops(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => x.textContent!.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' '));
const type = (q: string, v: string): void => { const x = $<HTMLInputElement>(q); x.value = v; x.dispatchEvent(new Event('change')); };
const until = (what: () => unknown): Promise<void> => vi.waitFor(() => { if (!what()) throw new Error('아직'); }, { interval: 5, timeout: 5000 });
let asks: FitAsk[] = [];
let docs = 0;
async function open(own = scene): Promise<void> {
  asks = [];
  const d: SkpDoc = Object.assign(createDoc('부엌.skp', 1, { scene: own } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(own);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select() {}, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(9).buffer), loaded() {}, failed: (_, __, e) => { throw e; } }, d, { blob: new Blob([]), name: 'a.dxf', ...sceneToPlates(own, 'a.skp', scope) } as unknown as MeshFile);
  d.plates = view;
  Object.assign(view, { makeAs: async ({ fit, past = [] }: { fit: FitAsk; past?: FitAsk[] }) => { asks.push(fit); return { blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await fittedPlates(own, 'a.skp', { ...scope, plates: { ...scope.plates, fit, past } })) as object) } as unknown as MeshFile; } });
  await view.start();
  $('.plate-fit').click();
  await until(() => document.querySelector('.fit-walls li'));
}
const walls = (): string[] => texts('.fit-walls ol li').map((x) => x.replace(/고치기|빼기|더하기/g, ''));
const inner = (): { list: PlateList; furn: { kept: Kept | null } } => (view as unknown as { inner: { view: { list: PlateList; furn: { kept: Kept | null } } } }).inner.view;
const rows = (): string[] => inner().list.rows.flatMap((r) => (r.names.some((n) => /상판|필러/.test(n)) ? [`${r.names.join('+').replace(/\u2068|\u2069/g, '')} ${r.size.map((v) => Math.round(v * 10) / 10).join('×')}${r.holes ? ` 구멍 ${r.holes}` : ''}`] : [])).sort();
/** 그 벽의 칸을 채운다. 폭은 세 높이가 같고, 귀는 앞으로 500에서 벌어진 만큼 */
function wall(k: number, w: string, ears: readonly [string, string], bow: readonly string[] = ['0', '0', '0']): void {
  $(`[data-fit="edit-${k}"]`).click();
  for (const i of [0, 1, 2]) { type(`[data-fit="widths-${i}-w"]`, w); type(`[data-fit="widths-${i}-l"]`, '50'); type(`[data-fit="floor-${i}-x"]`, String((Number(w) * i) / 2)); for (const side of ['back', 'front']) type(`[data-fit="floor-${i}-${side}"]`, '1000'); type(`[data-fit="bow-${i}-x"]`, String((Number(w) * i) / 2)); type(`[data-fit="bow-${i}-out"]`, bow[i]!); }
  ears.forEach((by, e) => { if (!by) return; type(`[data-fit="corner-${e}-deep"]`, '500'); type(`[data-fit="corner-${e}-by"]`, by); });
}
/** 500 앞에서 92°는 17.46 벌어진다 */
const OPEN = '17.46';
it('두 벽을 쌓으면 한 상판이 두 벽의 줄로 함께 깎이고 필러는 벽마다 든다. 넣은 차례가 달라도 같고, 하나만 뺄 수 있다', async () => {
  const made: string[][] = [];
  for (const order of [[1, 0], [0, 1]]) {
    await open();
    expect(walls()).toEqual(['벽 A · 가구 1재지 않음', '벽 B · 가구 2, 3재지 않음']);
    // 재지 않은 벽은 더하지 못한다. 재면 그 자리에서 켜진다
    const add = $<HTMLButtonElement>('[data-fit="wall-0"]');
    expect(add.disabled).toBe(true);
    type('[data-fit="widths-0-w"]', '2000');
    expect([add.disabled, walls()[0]]).toEqual([false, '벽 A · 가구 1맞추지 않음']);
    // 벽 A(왼쪽 벽): 앞쪽 끝은 열렸다. 귀에서 2000까지 재었다. 벽 B(뒤벽): 폭 1730, 오른쪽 끝에 직각인 벽
    const fill = [() => wall(0, '2000', ['', OPEN]), () => wall(1, '1730', [OPEN, '0'])];
    fill[order[0]!]!();
    fill[order[1]!]!();
    for (const k of order) $(`[data-fit="wall-${k}"]`).click();
    expect(walls()).toEqual(['벽 A · 가구 1함께 맞춤', '벽 B · 가구 2, 3함께 맞춤']);
    expect(texts('.fit-together li')).toEqual(['벽 A · 벽 B: 귀의 각 92°', '벽 A: 가구의 뒤가 벽에서 떨어진 거리: 왼쪽 끝 57.3 mm, 오른쪽 끝 22.3 mm · 나란히 놓은 벽: 벽 B']);
    expect(texts('.fit-sum')).toEqual(['함께 맞추는 벽들 안에 들어갑니다.']);
    $('[data-fit="open"]').click();
    await until(() => document.querySelector('.plate-back'));
    made.push(rows());
    view.drop();
    document.body.replaceChildren();
    localStorage.clear();
  }
  // 상판: 오른쪽 벽까지 30, 왼쪽은 앞 끝에서 57.3 나간다. 필러: 오른쪽 끝 30, 왼쪽 벽의 장과 뒤벽의 장 사이 80
  expect(made[0]).toEqual(['상판 1787.3×1640×30', '오른쪽 귀 필러(가구 1) 720×80×18', '오른쪽 필러(가구 3) 720×30×18']);
  expect(made[1]).toEqual(made[0]);
}, 30000);
it('두 벽에 적은 귀의 각이 다르거나 배부름을 재지 않으면 까닭을 말하고 짓지 않는다. 하나를 빼면 나머지 벽에만 맞춘다', async () => {
  await open();
  wall(0, '2000', ['', '0']);
  wall(1, '1730', [OPEN, '0']);
  for (const k of [0, 1]) $(`[data-fit="wall-${k}"]`).click();
  const why = (): string[] => texts('.fit-together .nest-error');
  const off = (): boolean => $<HTMLButtonElement>('[data-fit="open"]').disabled;
  expect([why(), off(), texts('.fit-sum')]).toEqual([['벽 A · 벽 B: 두 벽에 적은 각이 서로 달라 어느 것이 맞는지 모릅니다(90°, 92°). 다시 재어 맞추세요.'], true, ['함께 맞추지 못했습니다. 까닭은 「맞추는 벽」에 있습니다.']]);
  // 0.2°까지는 가운데로
  $('[data-fit="edit-0"]').click();
  type('[data-fit="corner-1-by"]', '18.4');
  expect([why(), off(), texts('.fit-together li')[0]]).toEqual([[], false, '벽 A · 벽 B: 귀의 각 92.1° · 두 벽에 적은 92.1°, 92°의 가운데']);
  // 앞 끝의 벽에서 40 나온 기둥: 모형의 상판(벽에서 60쯤 뜬다)에는 닿지 않지만, 벽까지 넓힌 상판에는 걸린다
  $('[data-fit="thing-add"]').click();
  const kind = $<HTMLSelectElement>('[data-fit="thing-0-kind"]');
  kind.value = 'post';
  kind.dispatchEvent(new Event('change'));
  for (const [k, v] of [['x', '450'], ['z', '0'], ['w', '100'], ['h', '2300'], ['d', '40']]) type(`[data-fit="thing-0-${k}"]`, v!);
  $('[data-fit="open"]').click();
  await until(() => document.querySelector('.plate-back'));
  expect(asks.at(-1)!.notches!.length).toBe(1);
  $('.plate-back').click();
  for (const i of [0, 1, 2]) type(`[data-fit="bow-${i}-out"]`, '');
  expect([why(), off()]).toEqual([['벽 A: 뒤벽의 배부름을 재지 않아 함께 맞출 수 없습니다.'], true]);
  // 벽 A를 빼면 벽 B 하나에만
  $('[data-fit="wall-0"]').click();
  $('[data-fit="edit-1"]').click();
  expect([walls(), why(), off()]).toEqual([['벽 A · 가구 1맞추지 않음', '벽 B · 가구 2, 3함께 맞춤'], [], false]);
  $('[data-fit="open"]').click();
  await until(() => document.querySelector('.plate-back'));
  expect(asks.at(-1)!.adds.map((x) => x.name.replace(/[\u2066-\u2069]/g, ''))).toEqual(['왼쪽 필러(가구 2)', '오른쪽 필러(가구 3)', '걸레받이(가구 2)', '걸레받이(가구 3)']);
}, 30000);
it('45°로 나뉜 상판의 바깥 귀는 두 토막에서 같은 점으로 간다. 귀의 ㄱ자 장은 한 벽의 것이고, 다른 벽의 걸레받이가 그 다리의 밑까지 와 귀에서 만난다', async () => {
  await open(round);
  // 두 벽의 가운데가 5 · 8 나와 있어 귀에서는 그만큼 뜬다. 각은 직각
  wall(0, '1700', ['', '0'], ['0', '8', '0']);
  wall(1, '1700', ['0', '0'], ['0', '5', '0']);
  for (const k of [0, 1]) $(`[data-fit="wall-${k}"]`).click();
  const kicks = async (): Promise<string[]> => { $('[data-fit="open"]').click(); await until(() => document.querySelector('.plate-back')); const l = asks.at(-1)!.adds.filter((x) => x.name.startsWith('걸레받이')).map((x) => { const [u, y] = [0, 1].map((c) => { const v = x.ring.map((p) => p[c]!); return [Math.min(...v), Math.max(...v)].map((q) => Math.round(q)); }) as [number[], number[]]; return `${u} ${y}`; }).sort(); $('.plate-back').click(); return l; };
  const first = await kicks();
  // 상판의 두 토막: 바깥 귀의 점
  const { trims } = asks.at(-1)!;
  // 뒤벽의 토막은 뒤벽 · 오른쪽 벽 · 귀의 점, 왼쪽 벽의 토막은 왼쪽 벽 · 귀의 점
  expect(trims!.map((x) => x.sides!.length).sort()).toEqual([2, 3]);
  const got = await fittedPlates(round, 'a.skp', { ...scopeOf(round), plates: { ...scopeOf(round).plates, fit: asks.at(-1)! } });
  const pts = got.made!.meshes.filter((m) => m.id.includes('~fit')).flatMap((m) => Array.from({ length: m.positions.length / 3 }, (_, k) => [0, 1, 2].map((c) => m.positions[3 * k + c]! + (m.origin?.[c] ?? 0)))).filter((p) => p[2]! > 740 && p[0]! < 30 && p[1]! > -30);
  // 모형의 귀(0, 0)에서 왼쪽으로 8, 뒤로 5. 두 토막의 모든 점이 거기에 모인다
  expect([pts.length > 3, pts.every((p) => Math.abs(p[0]! + 8) < 0.02 && Math.abs(p[1]! - 5) < 0.02)]).toEqual([true, true]);
  // 귀의 두 걸레받이: 앞줄(560)에서 50 들어간 510에서 만나고, 왼쪽 귀의 것이 두께 18만큼 더 가 끝을 덮는다
  expect(first.filter((x) => /^492,|^510,.*-510/.test(x))).toEqual(['492,882 -510,-510', '510,510 -882,-510']);
  // 장을 다른 벽의 것으로 골라도 두 걸레받이는 같다
  const pick = $<HTMLSelectElement>('[data-fit="corner-0"]');
  pick.selectedIndex = 1 - pick.selectedIndex;
  pick.dispatchEvent(new Event('change'));
  expect(texts('.fit-together .nest-error')).toEqual([]);
  expect(await kicks()).toEqual(first);
}, 30000);
