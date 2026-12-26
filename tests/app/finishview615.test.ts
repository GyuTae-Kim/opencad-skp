// @vitest-environment jsdom
/**
 * 615차: 「마감 바꿔 보기」의 화면(src/app/finishview.ts · finishstand.ts)과 안마다의 셈(platesview.ts trial), 고객의 제안서(proposalview.ts · proposalpaper.ts). 장면을 다시 칠하는 셈은 tests/finish615.test.ts
 * 워커 대신 같은 함수(platesjob.ts)를 바로 부른다. 금액의 답은 같은 표를 처음부터 그 재질로 지은 모형을 같은 탭에서 연 것이다
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Mesh3d } from 'opencad-viewer3d/types';
import { editBook, resetBook } from '../../src/app/coststore';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetEdges, saveEdge } from '../../src/app/edgestore';
import { resetPics } from '../../src/app/finishpics';
import { resetPaints, savePaints } from '../../src/app/finishstore';
import type { Compared, FinishView } from '../../src/app/finishview';
import { installLocalization, mixText } from '../../src/app/i18n';
import { lotMark } from '../../src/app/neststore';
import { PlatesView } from '../../src/app/platesview';
import type { FinishAsk } from '../../src/app/protocol';
import { editFirm, resetFirm } from '../../src/app/quotestore';
import type { MeshFile } from '../../src/convert/rules';
import { finishedPlates, sceneToPlates } from '../../src/convert/platesjob';
import { type Coat, painted, PARTS, type Scene, scopeOf } from '../finishents';

const plain: Coat = (n, side) => (n === '문' ? (side === 'rim' ? 'ABS White' : 'Oak') : n === '상판' ? 'Walnut' : 'White');
/** 문짝을 처음부터 월넛으로 */
const walnut: Coat = (n, side) => (n === '문' && side !== 'rim' ? 'Walnut' : plain(n, side));
let scene: Scene;
let native: Scene;
beforeAll(() => { scene = painted(plain); native = painted(walnut); });
let view: PlatesView;
let i18n: (() => void) | null = null;
afterEach(() => { resetPics(); view.drop(); i18n?.(); i18n = null; document.documentElement.lang = ''; history.replaceState(null, '', '/'); resetBook(); resetEdges(); resetPaints(); resetFirm(); vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); document.title = ''; document.body.replaceChildren(); });
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const f = <E extends HTMLElement = HTMLInputElement>(key: string): E => $<E>(`[data-finish="${key}"]`);
const clean = (s: string): string => s.replace(/[\u2066-\u2069]/g, '').replaceAll('\u00a0', ' ');
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => clean(x.textContent!));
const until = (q: string): Promise<void> => vi.waitFor(() => void $(q), { interval: 5, timeout: 5000 });
const settled = (): Promise<void> => vi.waitFor(() => { if (document.querySelector('.finish progress')) throw new Error('셈하는 중'); }, { interval: 5, timeout: 5000 });
const type = (key: string, v: string): void => { f(key).value = v; f(key).dispatchEvent(new Event('change')); };
const asks: FinishAsk[] = [];
/** 3D 보기 대신: 올린 그물과 가린 구간, 찍은 것만 적어 둔다 */
const stage = () => {
  const [put, hidden, shots] = [new Map<string, Mesh3d>(), new Map<string, unknown>(), [] as string[][]];
  const off = (): void => undefined;
  const viewer = {
    canvas: document.createElement('canvas'), background: null, gridVisible: false, axesVisible: false, axesStyle: null, getCamera: () => ({ position: [0, 0, 0] }), setCamera: off, setBackground: off, setGridVisible: off, setAxesVisible: off, setAxesStyle: off, setTheme: off, lighting: null, setLighting: off, highlight: off, highlightRanges: off, setHighlightSegments: off, setItemMatrices: off, setItemVisible: off, isVisible: () => true,
    setMesh: (m: Mesh3d) => void put.set(m.id, m), removeMesh: (id: string) => void put.delete(id), setHiddenRanges: (id: string, r: unknown) => void hidden.set(id, r),
    toBlob: () => { shots.push([...put.values()].map((m) => m.color!.map((v) => Math.round(255 * v)).join())); return Promise.resolve(new Blob(['png'])); },
  };
  return { viewer, put, shots };
};
let docs = 0;
const open = async (from: Scene, more: Partial<ConstructorParameters<typeof PlatesView>[0]> = {}, print = 7): Promise<{ d: SkpDoc; fin: () => FinishView }> => {
  document.body.replaceChildren();
  asks.length = 0;
  const d = Object.assign(createDoc('비밀 원가표.skp', 1, { scene: from } as never), { id: ++docs });
  d.panelTab = 'plates';
  const root = document.body.appendChild(document.createElement('div'));
  const none = () => null;
  const scope = scopeOf(from);
  view = new PlatesView({ viewer: none, overlay: none, doc: () => d, select: (sel) => { d.selection = sel; view.paint(sel); }, show: () => { root.replaceChildren(); view.render(root); }, notify() {}, track() {}, refresh() {}, fly() {}, camera: none, theme() {}, measuring: () => false, print: () => Promise.resolve(new Uint8Array(32).fill(print).buffer), loaded() {}, failed: (name, _, e) => { throw new Error(name, { cause: e }); }, ...more }, d, { blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...(sceneToPlates(from, 'a.skp', scope) as object) } as MeshFile);
  d.plates = view;
  Object.assign(view, { makeFinish: async (ask: FinishAsk) => { asks.push(structuredClone(ask)); return { blob: new Blob([]), name: 'a.dxf', triangles: 0, meshes: 0, ...((await finishedPlates(from, 'a.skp', { ...scope, plates: { ...scope.plates, finish: ask } })) as object) } as MeshFile; } });
  await view.start();
  $('.plate-finish').click();
  await until('[data-finish="run"]');
  return { d, fin: () => (view as unknown as { finish: FinishView }).finish };
};
/** 갈래의 그 재질을 무엇으로 */
const pick = (role: string, from: string, to: string): void => {
  if (role) { const el = f('fold-roles').parentElement as HTMLDetailsElement; if (!el.open) { el.open = true; el.dispatchEvent(new Event('toggle')); } }
  const box = [...document.querySelectorAll<HTMLSelectElement>(`[data-finish^="swap-${role}-"]`)].find((x) => clean(x.closest('label')!.querySelector('b')!.textContent!) === from)!;
  box.value = lotMark(to);
  box.dispatchEvent(new Event('change'));
};
const run = async (): Promise<void> => { f('run').click(); await settled(); };
const told = (x: Compared): unknown => [x.trial!.lines.map((l) => [l.key, clean(mixText(l.say)), l.n, l.per, l.price, l.amount]), x.trial!.total, x.price, x.whys.map(mixText)];
/** 열쇠를 아는 모든 재료에 값을 넣는다 */
const priced = (l: readonly Compared[]): void => { editBook(localStorage, (b) => { b.currency = 'KRW' as never; for (const { trial } of l) for (const { key } of trial!.lines) if (!key.startsWith('w|')) b.prices.set(key, String(1000 * (7 + [...key].reduce((s, c) => s + c.charCodeAt(0), 0) % 40))); }); };

describe('615차: 마감 바꿔 보기의 화면', () => {
  it('값을 모르면 금액을 적지 않고 무엇이 없는지 말한다. 값을 다 넣으면 장수와 엣지, 재료비와 고객의 금액이 처음부터 그 재질로 지은 모형과 같다', async () => {
    saveEdge(localStorage, 'ABS White', true);
    editFirm(localStorage, { rules: { wage: '20000', gain: '30', tax: 'added', rate: '10', step: 100, round: 'near' } });
    const { fin } = await open(scene);
    pick('door', 'Oak', 'Walnut');
    await run();
    const first = fin().compared()!;
    expect([first.map((x) => [x.price, x.whys.length > 0]), document.querySelectorAll('[data-finish^="price-"]').length > 1, asks.length, texts('.finish-edges')]).toEqual([[[null, true], [null, true]], true, 1, ['바꾼 부품의 옆면 재질은 그대로 둡니다: ABS White. 엣지도 바꾸려면 위에서 그 재질을 고르세요.']]);
    priced(first);
    await run();
    const got = fin().compared()!;
    view.drop();
    const answer = await open(native);
    await run();
    const want = answer.fin().compared()![0]!;
    expect([told(got[1]!), got[1]!.price! > 0n, got[1]!.trial!.total !== got[0]!.trial!.total]).toEqual([told(want), true, true]);
  });
  it('안과 갈래를 고친 것, 파일에 없는 재질은 다시 열어도 남고, 기억에는 파일의 재질 이름이 없다', async () => {
    savePaints(localStorage, [{ name: '새 마감', color: '#102030' }]);
    await open(scene);
    type('name', '진한 색');
    pick('', 'Oak', '새 마감');
    f('add').click();
    pick('', 'White', 'Walnut');
    const el = f('fold-kinds').parentElement as HTMLDetailsElement;
    el.open = true;
    el.dispatchEvent(new Event('toggle'));
    const top = [...document.querySelectorAll<HTMLSelectElement>('[data-finish^="kind-"]')].find((x) => x.value === 'top')!;
    top.value = 'body';
    top.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(Object.values(localStorage).join()).toContain('진한 색'), { interval: 5, timeout: 5000 });
    const kept = Object.keys(localStorage).map((k) => localStorage.getItem(k)).join();
    view.drop();
    const { fin } = await open(scene);
    await vi.waitFor(() => expect([...f<HTMLSelectElement>('option').options].map((o) => o.text)).toEqual(['진한 색', '안 2']), { interval: 5, timeout: 5000 });
    expect([['Oak', 'Walnut', '비밀'].filter((s) => kept.includes(s)), fin().painted().swaps, fin().painted().parts.some((p) => p.role === 'top')]).toEqual([[], [[{ role: '', from: 'Oak', to: '새 마감' }], [{ role: '', from: 'White', to: 'Walnut' }]], false]);
  });
  it('3D 보기에는 바뀐 면만 새 색으로 덮고 문서의 그 면을 가린다. 나란히 보면 안마다 온 가구를 세우고, 닫으면 모두 거둔다', async () => {
    const { viewer, put } = stage();
    await open(scene, { viewer: () => viewer as never });
    pick('door', 'Oak', 'Walnut');
    const see = (v: string): void => { f<HTMLSelectElement>('mode').value = v; f('mode').dispatchEvent(new Event('change')); };
    const tris = (): number => [...put.values()].reduce((s, m) => s + (m.indices?.length ?? m.positions.length / 3) / 3, 0);
    see('one');
    const veil = new Map<number, { start: number; count: number }[]>();
    view.cover(veil);
    const one = [tris(), new Set([...put.values()].map((m) => m.color!.map((v) => Math.round(255 * v)).slice(0, 3).join())), [...veil.values()].flat().reduce((s, r) => s + r.count, 0)];
    see('side');
    const all = scene.meshes.reduce((s, m) => s + m.indices!.length / 3, 0);
    await vi.waitFor(() => expect(tris()).toBe(all), { interval: 5, timeout: 5000 });
    $('.plate-finish').click();
    // 문 둘의 앞뒤 면: 네모 넷 = 삼각형 여덟
    expect([one, put.size]).toEqual([[8, new Set(['90,60,40']), 8], 0]);
  });
  it('파일의 무늬 재질로 바꾸면 처음부터 그 무늬를 칠한 것과 같은 무늬가 같은 방향과 크기로 입혀진다', async () => {
    const { viewer, put } = stage();
    await open(painted(plain, PARTS, 'Walnut'), { viewer: () => viewer as never });
    pick('door', 'Oak', 'Walnut');
    f<HTMLSelectElement>('mode').value = 'one';
    f('mode').dispatchEvent(new Event('change'));
    /** 삼각형마다 자리와, 첫 꼭짓점에서 잰 무늬의 자리(면마다 정수만큼 옮겨 있을 수 있다). 문의 넓은 면(y가 한 값)만 */
    const told = (l: readonly Mesh3d[]): string[] => l.flatMap((m) => {
      const [P, o, uv, I] = [m.positions, m.origin ?? [0, 0, 0], m.uvs!, m.indices ?? Uint32Array.from({ length: m.positions.length / 3 }, (_, i) => i)];
      const n = uv.length / (P.length / 3);
      const at = (i: number): number[] => [0, 1, 2].map((c) => P[3 * i + c]! + o[c]!);
      return Array.from({ length: I.length / 3 }, (_, t) => [0, 1, 2].map((k) => I[3 * t + k]!)).flatMap((v) => {
        const p = v.map(at);
        const key = p.map((q) => q.map((x) => x.toFixed(2)).join()).sort().join(' ');
        const first = v[p.findIndex((q) => q.map((x) => x.toFixed(2)).join() === key.split(' ')[0])]!;
        const by = v.map((i) => [at(i).map((x) => x.toFixed(2)).join(), ...[0, 1].map((c) => (uv[n * i + c]! - uv[n * first + c]! + 0).toFixed(3).replace('-0.000', '0.000'))].join('|')).sort();
        return [[key, ...by].join(' ')];
      });
    }).sort();
    const from = painted(walnut, PARTS, 'Walnut');
    const own = new Set((from.meta!.materialStats as { name: string; meshIds: string[] }[]).find((s) => s.name === 'Walnut')!.meshIds);
    const want = told(from.meshes.filter((m) => own.has(m.id)));
    const got = told([...put.values()]);
    expect([got.length, got.filter((x) => !want.includes(x)), new Set([...put.values()].map((m) => m.texture === undefined))]).toEqual([8, [], new Set([false])]);
  });
  it('616차: 파일에 없는 재질에 그림을 넣으면 결을 부품의 긴 쪽에 맞춰 입힌다. 짧은 쪽이 결인 부품과 그림의 결을 가로로 고친 것도 따르고, 빼거나 닫으면 문서에 남지 않는다', async () => {
    savePaints(localStorage, [{ name: '새 무늬', color: '#806040' }]);
    const src = `data:image/png;base64,${btoa('가짜'.replace(/./g, 'x'))}`;
    const { viewer, put } = stage();
    const { d, fin } = await open(scene, { viewer: () => viewer as never });
    const { setPic } = fin() as unknown as { setPic: (name: string, pic: unknown) => void };
    const pic = (p: unknown): void => setPic.call(fin(), '새 무늬', p);
    pick('door', 'Oak', '새 무늬');
    f<HTMLSelectElement>('mode').value = 'one';
    f('mode').dispatchEvent(new Event('change'));
    const had = d.scene.textures?.length ?? 0;
    pic({ src, w: 200, h: 400 });
    /** 왼쪽 문(297 × 716, 아래 끝 z 2)의 앞면에서, 아래에서 위까지와 왼쪽에서 오른쪽까지 가는 동안 무늬가 옮겨 간 장수 */
    const slid = (): number[] => {
      const spots = [...put.values()].flatMap((m) => Array.from({ length: m.positions.length / 3 }, (_, i) => ({ p: [0, 1, 2].map((c) => m.positions[3 * i + c]! + (m.origin?.[c] ?? 0)), uv: [m.uvs![2 * i]!, m.uvs![2 * i + 1]!] })));
      const at = (...to: number[]): number[] => spots.find(({ p }) => p.every((v, c) => Math.abs(v - to[c]!) < 0.01))!.uv;
      const [a, b, c] = [at(2, -18, 2), at(2, -18, 718), at(299, -18, 2)] as [number[], number[], number[]];
      return [b[0]! - a[0]!, b[1]! - a[1]!, c[0]! - a[0]!, c[1]! - a[1]!].map((v) => Math.abs(+v.toFixed(3)) + 0);
    };
    const up = slid();
    pic({ src, w: 200, h: 400, side: true });
    const across = slid();
    (view as unknown as { nest: { grainOf: () => string } }).nest.grainOf = () => 'cross';
    pic({ src, w: 200, h: 400 });
    const short = slid();
    // 716 ÷ 400 = 1.79, 297 ÷ 200 = 1.485 · 가로 결이면 716 ÷ 200, 297 ÷ 400
    expect([up, across, short, d.scene.textures!.length - had]).toEqual([[0, 1.79, 1.485, 0], [3.58, 0, 0, 0.743], [3.58, 0, 0, 0.743], 1]);
    pic(null);
    expect([d.scene.textures!.length - had, [...put.values()].every((m) => m.texture === undefined)]).toEqual([0, true]);
  });
  it('「이 안으로 보기」는 같은 탭에서 새 재질의 목록을 보이고 처음으로 돌아온다. 앞의 엣지 고르기는 새 재질로 이어진다', async () => {
    saveEdge(localStorage, 'ABS White', true);
    await open(scene);
    pick('', 'ABS White', 'Walnut');
    f('open').click();
    await until('.plate-back');
    const inside = texts('.plate-row').filter((s) => s.includes('문'));
    $('.plate-back').click();
    expect([inside.length > 0, document.querySelector('.plate-back'), texts('.nest-field').some((s) => s.startsWith('볼 안')), JSON.parse(localStorage.getItem('opencad-skp.edges')!).m.length]).toEqual([true, null, true, 1]);
  });
});

describe('615차: 제안서', () => {
  /** 인쇄한 종이의 글 */
  const printed = async (): Promise<{ text: string; title: string; pages: number; pics: number }> => {
    let got = { text: '', title: '', pages: 0, pics: 0 };
    vi.stubGlobal('print', () => { const x = $('.print-sheet'); got = { text: clean([...x.querySelectorAll('.pack-page')].map((p) => p.textContent).join('\n')), title: document.title, pages: x.querySelectorAll('.pack-page').length, pics: x.querySelectorAll('img').length }; });
    f('pitch-print').click();
    await vi.waitFor(() => { if (!got.pages) throw new Error('아직'); }, { interval: 5, timeout: 5000 });
    window.dispatchEvent(new Event('afterprint'));
    return got;
  };
  const setUp = async (): Promise<{ fin: () => FinishView; shots: string[][] }> => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:a.test/1', revokeObjectURL() {} }));
    const { viewer, shots } = stage();
    editFirm(localStorage, { name: '한빛 목공', contact: '02-000-0000', terms: '견적은 30일 동안 유효합니다.', rules: { wage: '21234', gain: '37', tax: 'added', rate: '10', step: 1, round: 'near' } });
    const { fin } = await open(scene, { viewer: () => viewer as never });
    pick('door', 'Oak', 'Walnut');
    type('name', '월넛 문');
    await run();
    priced(fin().compared()!);
    await run();
    f('pitch').click();
    await until('[data-finish="pitch-print"]');
    return { fin, shots };
  };
  it('금액은 고객이 낼 합계뿐이고 재료비와 품, 이윤, 부품과 파일의 이름은 종이에 없다. 무엇이 들고 빠지는지를 내기 전에 보인다', async () => {
    const { fin, shots } = await setUp();
    // 한 방향은 표지에, 나머지는 「모습」에. 그림을 받는 사이에 친 제목은 다시 그려도 남는다
    f('pitch-view').click();
    await until('[data-finish="pitch-del-0"]');
    f('pitch-view').click();
    f('pitch-title').value = '부엌 제안';
    f('pitch-title').dispatchEvent(new Event('input'));
    await until('[data-finish="pitch-del-1"]');
    type('pitch-title', f('pitch-title').value);
    const lists = [texts('.pitch-in')[0]!, texts('.pitch-out')[0]!];
    const { text, title, pages, pics } = await printed();
    const [base, one] = fin().compared() as [Compared, Compared];
    const won = (n: bigint): string => Number(n).toLocaleString('ko-KR');
    const secret = [...[base, one].flatMap(({ trial }) => [won(trial!.total), ...trial!.lines.flatMap((l) => (l.amount === null ? [] : [won(l.amount)]))]), '21,234', '21234', '37', '재료비', '이윤', '품값', '비밀', '원가', 'A-옆판', 'A-밑판', '엣지', '원판'];
    const wanted = ['부엌 제안', '한빛 목공', '02-000-0000', '월넛 문', won(base.price!), won(one.price!), won(one.price! > base.price! ? one.price! - base.price! : base.price! - one.price!), '부가세 포함', 'Oak → Walnut', '폭 640', '문짝', '상판', '몸통', '견적은 30일 동안 유효합니다.'];
    expect({ missing: wanted.filter((s) => !text.includes(s)), leaks: secret.filter((s) => text.includes(s)), title, pages: pages > 4, pics, shots: shots.map((l) => l.length), lists: [lists[0]!.includes('안마다의 금액'), lists[1]!.includes('재료비와 재료마다의 값'), lists[1]!.includes('모형 파일의 이름')] })
      .toEqual({ missing: [], leaks: [], title: '부엌 제안', pages: true, pics: 4, shots: [0, 0, 0, 0, 2], lists: [true, true, true] });
  });
  it('값이 빠진 안은 금액을 적지 않고 까닭을 내기 전에 말한다. 고객이 볼 재질의 이름과 뺀 것이 종이에 그대로 간다', async () => {
    const { fin } = await setUp();
    // 다른 묶음에서 값을 고치면 보인 것과 다른 종이를 내지 않는다
    editFirm(localStorage, { rules: { wage: '1', gain: '1', tax: 'added', rate: '10', step: 1, round: 'near' } });
    f('pitch-print').click();
    const stop = [texts('.pitch .nest-error'), document.querySelector('.print-sheet'), fin().old];
    const key = fin().compared()![1]!.trial!.lines.find((l) => l.group === 'board' && !fin().compared()![0]!.trial!.lines.some((x) => x.key === l.key))!.key;
    editBook(localStorage, (b) => { b.prices.delete(key); });
    await run();
    const whys = texts('.pitch-whys li');
    const el = f('pitch-labels').parentElement as HTMLDetailsElement;
    el.open = true;
    const label = [...document.querySelectorAll<HTMLInputElement>('[data-finish^="pitch-label-"]')].find((x) => clean(x.placeholder) === 'Walnut')!;
    label.value = '호두나무 무늬';
    label.dispatchEvent(new Event('change'));
    f('pitch-plan').click();
    const { text } = await printed();
    const [base] = fin().compared()!;
    expect([stop, whys.length, whys[0]!.startsWith('월넛 문: 금액을 적지 않습니다.'), text.includes(Number(base!.price!).toLocaleString('ko-KR')), text.split('부가세 포함').length - 1, text.includes('호두나무 무늬'), text.includes('Walnut'), text.includes('폭 640')]).toEqual([[['값이나 원판을 고쳤습니다. 「셈하기」를 누르면 다시 셈합니다.'], null, true], 1, true, true, 1, true, false, false]);
  });
  it('다른 언어의 화면과 종이에 한국어가 남지 않는다', async () => {
    history.replaceState(null, '', '/?lang=de');
    i18n = await installLocalization(document.body);
    await setUp();
    const { text } = await printed();
    // 번역은 바뀐 것을 본 다음에 한다
    await vi.waitFor(() => expect(f('run').textContent).toBe('Berechnen'), { interval: 5, timeout: 5000 });
    const left = `${$('.finish').textContent!}\n${text}`.replaceAll(/월넛 문|한빛 목공|견적은 30일 동안 유효합니다\./g, '');
    expect(left.match(/[가-힣][^\n]{0,40}/g) ?? []).toEqual([]);
  });
});
