// @vitest-environment jsdom
/**
 * 614차: 「크기를 바꾼 가구」의 화면(src/app/resizeview.ts)과, 지은 가구를 같은 탭에서 보고 모으는 길(platesview.ts openSized · gatherSized · poolview.ts gather). 셈은 tests/resize614.test.ts
 * 워커 대신 같은 함수(platesjob.ts)를 바로 부른다. 장은 옆판 둘(다보 줄) · 밑판 · 윗판 · 문 둘과 가로지르는 봉(판도 각재도 아닌 것)이다
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Mesh3d } from 'opencad-viewer3d/types';
import { createDoc, pickDeepest, type SkpDoc } from '../../src/app/doc';
import { PlatesView } from '../../src/app/platesview';
import { joinMixed } from '../../src/app/filetext';
import { mixText } from '../../src/app/i18n';
import { kitsIn } from '../../src/app/pool';
import { resetPool } from '../../src/app/poolview';
import type { MeshResult, SizeAsk } from '../../src/app/protocol';
import { rowSaid, sayFor } from '../../src/app/setjob';
import { resetSets, saveSets } from '../../src/app/setstore';
import { DEFAULT_UNITS, mmPerSceneUnit } from '../../src/app/units';
import type { MeshFile } from '../../src/convert/rules';
import { openingScope, sceneToPlates, sizedPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type Drill, drilled } from '../mateents';
import { carved } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';

const [W, H, D] = [600, 700, 400];
type Scene = ReturnType<typeof skpToScene>;
let scene: Scene;
let whole: MeshResult;
const scope = () => ({ ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
const file = (r: MeshResult): MeshFile => ({ blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...(r as object) }) as MeshFile;
beforeAll(() => {
  const side = (on: Drill['on']): Ents => drilled([18, D, H], Array.from({ length: 4 }, (_, k): Drill => ({ on, at: [60, 200 + 32 * k], r: 2.5, depth: 9, n: 12 })));
  const rod: Ents = drilled([W - 36, 30, 30]);
  const parts: [string, V, Ents][] = [['옆판', [0, 0, 0], side('x+')], ['옆판', [W - 18, 0, 0], side('x-')], ['밑판', [18, 0, 0], carved([W - 36, D, 18], [])], ['윗판', [18, 0, H - 18], carved([W - 36, D, 18], [])], ['문', [2, -20, 2], carved([296.5, 18, H - 4], [])], ['문', [301.5, -20, 2], carved([296.5, 18, H - 4], [])], ['봉', [18, 200, 600], rod]];
  const at = (p: V): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, ...p.map((v) => v / 25.4), 1];
  scene = skpToScene(vffOf({ defs: [...parts.map(([name, , ents]) => ({ name, kind: 'component' as const, ents })), { name: '장', kind: 'group', ents: { insts: parts.map(([, p], def) => ({ kind: 'component' as const, def, m: at(p) })) } }], root: { insts: [{ kind: 'group', def: parts.length, m: at([0, 0, 0]) }] }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as Model), { name: '한강 장.skp', outline: true, extras: true, smooth: true, fine: true });
  whole = sceneToPlates(scene, '한강 장.skp', scope());
});
let view: PlatesView;
afterEach(() => { view.drop(); resetPool(); resetSets(); vi.restoreAllMocks(); localStorage.clear(); document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const f = <E extends HTMLElement = HTMLInputElement>(key: string): E => $<E>(`[data-size="${key}"]`);
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
const type = (key: string, v: string): void => { f(key).value = v; f(key).dispatchEvent(new Event('change')); };
const until = (q: string): Promise<void> => vi.waitFor(() => void $(q), { interval: 5, timeout: 5000 });
const status = (): string => texts('.resize > .cmp-status')[0]!;
const settled = (): Promise<void> => vi.waitFor(() => { if (document.querySelector('.resize progress')) throw new Error('짓는 중'); }, { interval: 5, timeout: 5000 });
const asks: SizeAsk[] = [];
const open = async (more: Partial<ConstructorParameters<typeof PlatesView>[0]> = {}): Promise<SkpDoc> => {
  asks.length = 0;
  const d = createDoc('한강 장.skp', 1, { scene } as never);
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(5).buffer), loaded() {}, failed: (name, _, e) => { throw new Error(name, { cause: e }); }, ...more }, d, file(whole));
  d.plates = view;
  Object.assign(view, { makeSized: async (ask: SizeAsk) => { asks.push(structuredClone(ask)); return file(await sizedPlates(scene, '한강 장.skp', { ...scope(), plates: { ...scope().plates, size: ask } })); } });
  await view.start();
  $('.plate-resize').click();
  await vi.waitFor(() => expect(status()).toContain('지금 크기'), { interval: 5, timeout: 5000 });
  return d;
};

describe('614차: 크기를 바꾼 가구의 화면', () => {
  it('폭을 넣어 지으면 달라진 부품을 앞뒤로 보이고, 같은 탭의 목록이 새 치수가 된다. 줄을 누르면 처음 모형의 같은 부품을 강조하고, 돌아가면 처음 목록이다', async () => {
    const d = await open();
    expect(status()).toBe('지금 크기 · 폭 600 · 높이 700 · 깊이 420 mm');
    type('to-0', '넓게');
    expect([f('to-0').getAttribute('aria-invalid'), $('.resize-stops').textContent]).toEqual(['true', '0보다 큰 길이를 넣으세요. 비우면 그대로 둡니다.']);
    type('to-0', '700');
    f('go').click();
    await settled();
    expect([status(), texts('.resize .sum-row'), $('.resize-stops').hidden]).toEqual(['폭 600 → 700 mm', [expect.stringMatching(/문2개폭 296.5 → 346.5 mm$/), expect.stringMatching(/밑판, 윗판2개폭 564 → 664 mm$/), expect.stringMatching(/봉폭 564 → 664 mm$/)], true]);
    expect([...f<HTMLSelectElement>('split-0').options].map((o) => o.text)).toEqual(['고르게(같은 부품은 같게)', '지금 폭에 비례해', '1번째 칸만(18 ~ 298.5 mm)', '2번째 칸만(301.5 ~ 582 mm)', '칸마다 직접']);
    f('open').click();
    await until('.plate-back');
    const sizes = (): string[] => texts('.plate-row small').map((s) => s.split(' · ')[0]!);
    expect([texts('.cmp-status')[0], sizes().includes('664 × 400 × 18 mm'), document.querySelector('.plate-resize')]).toEqual(['한강 장 700 · 폭 600 → 700 mm', true, null]);
    const row = [...document.querySelectorAll<HTMLElement>('.plate-row')].find((x) => x.textContent!.includes('봉'))!;
    row.click();
    expect(d.selection).toMatchObject({ kind: 'node' });
    $('.plate-back').click();
    expect([sizes().includes('664 × 400 × 18 mm'), sizes().includes('564 × 400 × 18 mm'), status()]).toEqual([false, true, '폭 600 → 700 mm']);
  });
  // 615차: 전에는 지은 가구에 조립 그림이 없었다. 3D 보기에는 처음 모형이 있으므로 그것을 가리고 지은 것을 보인다
  it('지은 가구의 조립 그림을 펴면 3D 보기에서 처음 모형을 가리고 새 크기의 부품을 그 자리에 둔다. 사본을 누르면 처음 모형의 같은 부품이고, 돌아가면 사본이 남지 않는다', async () => {
    const meshes = new Map<string, Mesh3d>();
    const seen = new Map<string, boolean>();
    const off = (): null => null;
    const v = { isVisible: (id: string) => seen.get(id) ?? true, setItemVisible: (id: string, on: boolean) => void seen.set(id, on), setMesh: (m: Mesh3d) => void meshes.set(m.id, m), removeMesh: (id: string) => void meshes.delete(id), itemLook: off, setItemLooks: off, setItemMatrices: off, setHiddenRanges: off, highlight: off, highlightRanges: off, setHighlightSegments: off };
    const d = await open({ viewer: () => v as never, refresh: () => { for (const x of [...scene.meshes, ...scene.lines]) v.setItemVisible(x.id, true); view.cover(new Map()); } });
    type('to-0', '700');
    f('go').click();
    await settled();
    f('open').click();
    await until('.plate-back');
    const all = (): boolean[] => [...new Set([...scene.meshes, ...scene.lines].map((x) => v.isVisible(x.id)))];
    expect([meshes.size, all(), view.raised]).toEqual([0, [true], false]);
    $('.plate-apart').click();
    await vi.waitFor(() => expect(view.raised).toBe(true), { interval: 5, timeout: 5000 });
    const wide = (m: Mesh3d): number => { let [lo, hi] = [Infinity, -Infinity]; for (let k = 0; k < m.positions.length; k += 3) [lo, hi] = [Math.min(lo, m.positions[k]!), Math.max(hi, m.positions[k]!)]; return Math.round(10 * (hi - lo) * mmPerSceneUnit(scene.units)) / 10; };
    expect([[...meshes.values()].map(wide).sort((a, b) => a - b), all()]).toEqual([[18, 18, 346.5, 346.5, 664, 664, 664], [false]]);
    const floor = [...meshes.values()].find((m) => wide(m) === 664)!;
    const home = view.home({ kind: 'mesh', id: floor.id, index: 0, point: [0, 0, 0] } as never)!;
    const node = pickDeepest(d, home)!;
    expect([scene.meshes.some((m) => m.id === home.id), ['밑판', '윗판', '봉'].includes(d.tree!.definitionNames[d.tree!.definition[node]!]!)]).toEqual([true, true]);
    $('.plate-back').click();
    expect([meshes.size, all(), view.raised]).toEqual([0, [true], false]);
  });
  it('칸 하나만 늘리거나 부품과 구멍이 지킬 자리를 고치면 다시 짓는다. 지을 수 없으면 까닭을 말하고 아무것도 내지 않는다', async () => {
    await open();
    type('to-0', '700');
    type('to-2', '900');
    f('go').click();
    await settled();
    type('split-0', 'one-1');
    await settled();
    expect([asks.at(-1)!.split[0], texts('.resize .sum-row').filter((s) => s.includes('문'))]).toEqual([{ how: 'one', k: 1 }, [expect.stringMatching(/문높이 696 → 896 mm$/), expect.stringMatching(/문폭 296.5 → 396.5 mm · 높이 696 → 896 mm$/)]]);
    const fold = (key: string): void => { const el = f(`fold-${key}`).parentElement as HTMLDetailsElement; el.open = true; el.dispatchEvent(new Event('toggle')); };
    fold('groups');
    const row = [...document.querySelectorAll<HTMLSelectElement>('[data-size^="group-"]')];
    expect(row.map((x) => [x.closest('label')!.querySelector('small')!.textContent, [...x.options].map((o) => o.text)])).toEqual(Array(2).fill([expect.stringMatching(/^32 mm 간격의 줄 4개.*아래 끝에서의 거리 197.5 mm · 위 끝에서의 거리 401.5 mm$/), ['아래 끝에서의 거리', '가운데를 지킴', '위 끝에서의 거리', '간격을 지키며 더하거나 빼기']]));
    type(row[0]!.dataset.size!, 'fill');
    await settled();
    expect(texts('[data-size^="group-"]').length && $('[data-size^="group-"]').closest('label')!.textContent).toContain('지은 뒤 10개');
    // 늘어난 값이 음수면 두 끝의 거리가 구멍의 자리보다 짧다
    type('to-2', '250');
    type(document.querySelectorAll<HTMLElement>('[data-size^="group-"]')[0]!.dataset.size!, 'lo');
    await settled();
    expect([status(), texts('.resize-stops')[0], document.querySelector('[data-size="open"]')]).toEqual(['지을 수 없습니다', expect.stringMatching(/옆판 · 구멍이나 홈이 판 밖으로 [\d.]+ mm 나갑니다/), null]);
  });
  it('기억한 틀이 있으면 구멍의 묶음을 함께 옮기고, 이 파일을 모을 때 줄마다의 묶음도 담는다', async () => {
    saveSets(localStorage, [{ id: 'p', name: '다보', side: { edge: true, holes: Array.from({ length: 4 }, (_, k) => ({ d: 5, depth: 9, u: 60, v: 32 * k })) }, hand: false, pitch: 32 }]);
    await open();
    type('to-0', '700');
    f('go').click();
    await settled();
    expect(asks[0]!.kits.map((x) => [x.run, x.at.length])).toEqual([[true, 12], [true, 12]]);
    const job = (await view.job())!;
    expect([job.kits!.map((x) => x.name), job.rows.flatMap((r, k) => (r.names[0] === '옆판' ? [mixText(joinMixed(rowSaid(kitsIn(job, k), 0, sayFor(DEFAULT_UNITS))))] : []))]).toEqual([['다보'], ['다보 4/4', '다보 4/4']]);
  });
  it('집마다의 치수를 적으면 벌마다 지어 모은다. 지을 수 없는 줄은 그 줄에 까닭을 적는다. 표 파일로도 넣는다', async () => {
    await open();
    const el = f('fold-many').parentElement as HTMLDetailsElement;
    el.open = true;
    el.dispatchEvent(new Event('toggle'));
    await (view as unknown as { resizer: { load(x: File): Promise<void> } }).resizer.load({ arrayBuffer: () => Promise.resolve(new TextEncoder().encode('이름,폭(mm),높이(mm),깊이(mm),벌 수\r\n101호,650,,,2\r\n102호,20,,,\r\n103호,,750,,\r\n').buffer) } as unknown as File);
    expect([status(), f('line-0-name').value, f('line-2-h').value]).toEqual(['표에서 3줄을 읽었습니다', '101호', '750']);
    f('build-all').click();
    await until('.pool-site');
    await vi.waitFor(() => expect(texts('.pool-site legend').length).toBe(2), { interval: 5, timeout: 5000 });
    expect([texts('.pool-site legend'), texts('.resize-told'), [...document.querySelectorAll<HTMLInputElement>('.pool-site input')].map((x) => x.value).filter((v) => /^\d+$/.test(v))]).toEqual([['가 101호', '나 103호'], ['지었습니다', expect.stringMatching(/^지을 수 없습니다 · 폭/), '지었습니다'], ['2', '1']]);
    expect(asks.map((x) => x.to)).toEqual([[650, null, null], [20, null, null], [null, null, 750]]);
  });
});
