// @vitest-environment jsdom
/**
 * 589차: 조립 그림(src/app/apartview.ts · apartmesh.ts · apartmarks.ts) — 실제 앱(실제 코어 뷰어 + 가짜 WebGL2)과 실제 해석 워커 모듈.
 * 590차: 같은 부품의 몇째까지 붙인 번호와, 가구 전체의 치수 도면(src/app/sizeview.ts)도 같은 앱에서 본다.
 * 591차: 이것들을 한 번에 인쇄하는 작업 묶음(src/app/packview.ts)도. 쪽을 나누는 셈은 tests/app/packlay591.test.ts
 * 592차: 가구가 여럿인 모형을 나눠(src/app/furnview.ts) 가구마다 보고 인쇄하는 것도 같은 앱에 다른 파일을 열어 본다. 나누는 셈은 tests/app/furniture592.test.ts
 * 596차: 작업 묶음에 든 철물 목록과, 켰다고 기억한 남은 부품이 다시 열어도 나오지 않는 것도. 세는 셈은 tests/app/goods596.test.ts
 * 598차: 재료비 셈의 단추와 기억, 작업 묶음의 쪽도. 셈은 tests/app/cost598.test.ts
 * 603차: 조립 설명서의 단추와 작업장의 차례대로 붙이기도. 화면과 기억은 tests/app/steps603.test.ts
 * 599차: 재단 의뢰표의 단추와 가구 칸도. 화면과 기억은 tests/app/orderview599.test.ts
 * 594차: 고친 파일을 열어도 뽑은 부품 번호가 그대로인지도 여기서. 셈은 tests/app/partnos594.test.ts
 * 번호가 가리키는 부품이 목록의 그 부품인지, 번호끼리 겹치지 않는지, 떨어뜨린 부품이 서로 겹치지 않는지, 끄면 처음과 같은지. 답은 지은 모형의 자리와 이름에서 바로 낸다. 떨어뜨리는 셈은 tests/convert/unmake589.test.ts
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Viewer3d } from 'opencad-viewer3d';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';
import { installLocalization } from '../../src/app/i18n';
import { nodeDefinition, nodePath, nodeRanges } from '../../src/app/tree';
import type { PlateList } from '../../src/app/protocol';
import { join, MIRROR, spin, T } from '../plateents';
import { drilled } from '../mateents';
import { cabinet, drawer, type Group, suites } from '../suites';
import { vffOf, type Model, type V } from '../twowriters';

type P3 = [number, number, number];
/** 돌려 놓은 몸통(옆판 둘, 위아래, 뒤판, 선반)과 서랍 묶음, 거울로 놓은 문, 그룹 하나에 함께 그린 두 판, 휜 손잡이 */
const S = 18;
const at = (x: number, y: number, z: number): number[] => T([1, 0, 0, 0, 1, 0, 0, 0, 1], x, y, z);
const plate = (...s: V) => drilled(s);
const FURNITURE: Model = {
  materials: [{ name: '참나무', rgb: [190, 140, 90] }],
  layers: [{ name: 'Layer0' }, { name: '문' }],
  options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
  defs: [
    { name: '옆판', kind: 'component', ents: plate(S, 500, 720) },
    { name: '밑판', kind: 'component', ents: plate(764, 500, S) },
    { name: '뒤판', kind: 'component', ents: plate(764, 6, 684) },
    { name: '선반', kind: 'component', ents: plate(764, 460, S) },
    { name: '문', kind: 'component', ents: plate(396, S, 700) },
    { name: '서랍앞', kind: 'component', ents: plate(700, S, 120) },
    { name: '서랍밑', kind: 'component', ents: plate(700, 400, 9) },
    { name: '서랍', kind: 'group', ents: { insts: [{ kind: 'component', def: 5, m: at(0, 400, 0) }, { kind: 'component', def: 6, m: at(0, 0, 10) }] } },
    { name: '받침', kind: 'group', ents: join([plate(800, S, 80), [0, 0, 0]], [plate(300, 250, 15), [200, 100, 20]]) },
    { name: '손잡이', kind: 'component', ents: drilled([20, 30, 120], [{ on: 'x+', at: [15, 60], r: 8 }]) },
  ],
  root: {
    insts: ([
      [0, at(0, 0, 0)], [0, at(782, 0, 0)], [1, at(S, 0, 0)], [1, at(S, 0, 702)], [2, at(S, 0, S)], [3, at(S, 6, 350)],
      [4, at(2, 502, 0), 1], [4, T(MIRROR, 798, 502, 0), 1], [7, at(50, 20, 60)], [8, at(0, 0, -200)], [9, at(300, 520, 300)],
    ] as [number, number[], number?][]).map(([def, m, layer = 0]) => ({ kind: def === 7 || def === 8 ? 'group' as const : 'component' as const, def, m: turned(m), layer })),
  },
};
/** 모형째 돌려 놓는다(파일의 아홉 수는 줄마다 x · y · z로 가는 몫이다) */
function turned(m: number[]): number[] {
  const r = spin(33);
  return [...Array.from({ length: 9 }, (_, i) => [0, 1, 2].reduce((s, k) => s + r[3 * Math.floor(i / 3) + k]! * m[3 * k + (i % 3)]!, 0)), ...[0, 1, 2].map((i) => [0, 1, 2].reduce((s, k) => s + r[3 * i + k]! * m[9 + k]!, 0)), 1];
}

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frame = (): void => {
  const due = [...frames.values()];
  frames.clear();
  for (const cb of due) cb(performance.now());
};
const until = (ok: () => boolean, what: string): Promise<void> => vi.waitFor(() => { frame(); if (!ok()) throw new Error(what); }, { timeout: 5_000, interval: 5 });
const route = new Map<number, FakeWorker>();
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  onmessageerror: null as unknown,
  postMessage(data: unknown): void {
    const w = route.get((data as { id: number }).id);
    if (w) setTimeout(() => w.terminated || w.onmessage?.({ data } as MessageEvent), 0);
  },
  addEventListener: (): void => undefined,
};
class FakeWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  terminated = false;
  postMessage(data: { id?: number }): void {
    if (typeof data.id === 'number') route.set(data.id, this);
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  terminate(): void {
    this.terminated = true;
  }
}
interface Inner {
  doc: SkpDoc | null;
  viewer: Viewer3d;
  busy: boolean;
  measureTool: { dispose(): void } | null;
  els: { busy: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<boolean>;
  plates(): void;
  toggleMeasure(on?: boolean): void;
  setNodeVisible(node: number, on: boolean): void;
  setTagVisible(name: string, on: boolean): void;
  onPick(p: unknown, e?: unknown): void;
  lastUp: unknown;
}
let a: Inner;
const undo: (() => void)[] = [];
const $ = (q: string): HTMLElement | null => document.querySelector<HTMLElement>(q);
const all = (q: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(q)];

beforeAll(async () => {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    await import('../../src/worker/parse.worker');
  } finally {
    if (desc) Object.defineProperty(globalThis, 'self', desc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/furnview'), import('../../src/app/apartview'), import('../../src/app/sizeview'), import('../../src/app/packview'), import('../../src/app/goodsview')]) await m;
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('ResizeObserver', class { observe(): void {} unobserve(): void {} disconnect(): void {} });
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: media.includes('prefers-reduced-motion'), media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => (frames.set(++frameId, cb), frameId));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  const put = (o: object, k: string, d: PropertyDescriptor): void => {
    const was = Object.getOwnPropertyDescriptor(o, k);
    Object.defineProperty(o, k, { configurable: true, ...d });
    undo.push(() => (was ? Object.defineProperty(o, k, was) : Reflect.deleteProperty(o, k)));
  };
  const gls = new WeakMap<HTMLCanvasElement, unknown>();
  put(HTMLCanvasElement.prototype, 'getContext', { writable: true, value(this: HTMLCanvasElement, type: string) {
    if (type !== 'webgl2') return type === '2d' ? fake2d() : null;
    if (!gls.has(this)) gls.set(this, new FakeGL(this));
    return gls.get(this);
  } });
  put(HTMLCanvasElement.prototype, 'clientWidth', { get: () => 900 });
  put(HTMLCanvasElement.prototype, 'clientHeight', { get: () => 600 });
  put(HTMLElement.prototype, 'getBoundingClientRect', { value: () => ({ left: 0, top: 0, right: 900, bottom: 600, width: 900, height: 600, x: 0, y: 0 }) });
  put(URL, 'createObjectURL', { writable: true, value: () => 'blob:a.test/1' });
  put(URL, 'revokeObjectURL', { writable: true, value: () => undefined });
  if (typeof Blob.prototype.arrayBuffer !== 'function')
    put(Blob.prototype, 'arrayBuffer', { value(this: Blob): Promise<ArrayBuffer> {
      return new Promise((ok, fail) => {
        const fr = new FileReader();
        fr.onload = () => ok(fr.result as ArrayBuffer);
        fr.onerror = () => fail(fr.error ?? new Error('Blob을 읽지 못함'));
        fr.readAsArrayBuffer(this);
      });
    } });
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  void a.openFile(new File([vffOf(FURNITURE) as BlobPart], '장.skp'));
  await until(() => a.doc?.name === '장.skp' && !a.busy && !!a.els.busy.hidden, '여는 중');
  a.plates();
  await until(() => !!$('.plate-apart'), '찾는 중');
}, 30_000);
afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
});

const press = async (): Promise<void> => {
  const was = !!$('.apart');
  $('.plate-apart')!.click();
  await until(() => !!$('.apart') !== was, '펴고 접는 중');
};
const settled = (): Promise<void> => until(() => $('.apart-said')!.textContent!.includes('보이는 번호'), '번호를 놓는 중');
/** 막대를 끌어 놓는다 */
async function slide(v: number): Promise<void> {
  const range = $('.apart-range') as HTMLInputElement;
  range.value = String(v);
  range.dispatchEvent(new Event('input'));
  await until(() => copies().length > 0 === v > 0 || v === 0, '떼는 중');
  range.dispatchEvent(new Event('change'));
  await until(() => !!a.doc!.plates!.raised === v > 0, '떼는 중');
}
const copies = () => a.viewer.scene!.meshes.filter((m) => m.id.startsWith('apart-'));
/** 놓은 번호들: 번호와 화면의 네모 */
const marks = (): { no: string; x: number; y: number; w: number; h: number; lead: boolean; g: Element }[] =>
  all('.apart-no').filter((g) => g.getAttribute('visibility') !== 'hidden').map((g) => {
    const [x, y] = /translate\((\S+) (\S+)\)/.exec(g.getAttribute('transform')!)!.slice(1).map(Number) as [number, number];
    const r = g.querySelector('rect')!;
    return { no: g.querySelector('text')!.textContent!, x, y, w: Number(r.getAttribute('width')), h: Number(r.getAttribute('height')), lead: !!g.querySelector('path'), g };
  });
const rowName = (no: string): string => all('.plate-row .cmp-name')[Number(no) - 1]!.textContent!;
/** 뷰어와 문서의 지금 모습 */
const look = (): unknown[] => {
  const v = a.viewer;
  const s = v.scene!;
  return [s.meshes.map((m) => m.id), [...s.meshes, ...s.lines, ...(s.points ?? [])].map((m) => [m.id, v.isVisible(m.id), v.hiddenRanges(m.id), v.itemLook(m.id)]), v.getCamera(), v.annotations.length];
};
/** 치수 도면을 펴고 다 그릴 때까지 */
const openSizes = async (): Promise<void> => {
  $('.plate-sizes')!.click();
  await until(() => !!$('.size-show svg'), '치수 도면을 그리는 중');
};
/** 인쇄 단추를 누른 때의 종이 */
const sizePage = (): HTMLElement => {
  $('.size-print')!.click();
  const page = $('.print-size')!.cloneNode(true) as HTMLElement;
  window.dispatchEvent(new Event('afterprint'));
  return page;
};
beforeEach(async () => {
  a.toggleMeasure(false);
  if ($('.apart')) await press();
});

describe('589차 조립 그림', () => {
  it('부품마다 목록과 같은 번호를 그 부품 위에 붙이고, 번호끼리 겹치지 않는다', async () => {
    await press();
    await settled();
    const l = marks();
    expect(l.length).toBeGreaterThan(5);
    const wrong = l.flatMap(({ no, x, y, lead, g }) => {
      const dot = g.querySelector('circle');
      const [u, v] = lead ? [x + Number(dot!.getAttribute('cx')), y + Number(dot!.getAttribute('cy'))] : [x, y];
      const p = a.viewer.pickCandidates(u, v).find((x) => x.kind === 'mesh')!;
      const t = a.doc!.tree!;
      const deep = [...Array(t.count).keys()].filter((n) => [...nodeRanges(t, a.doc!.scene, n)].some(([item, r]) => a.doc!.scene.meshes[item]?.id === p.id && r.some((q) => p.index >= q.start && p.index < q.start + q.count)));
      const names = deep.flatMap((n) => nodePath(t, n)).map((n) => nodeDefinition(t, n) || t.names[n]!);
      return names.some((n) => rowName(no).includes(n)) || (names.includes('받침') && rowName(no).includes('받침')) ? [] : [`${no} ${rowName(no)} ← ${names.join()}`];
    });
    const lapped = l.flatMap((p, i) => l.slice(i + 1).filter((q) => Math.abs(p.x - q.x) < (p.w + q.w) / 2 && Math.abs(p.y - q.y) < (p.h + q.h) / 2).map((q) => `${p.no}×${q.no}`));
    expect([wrong, lapped]).toEqual([[], []]);
    // 그룹 하나에 함께 그린 두 판은 저마다의 번호
    expect(new Set(l.map((m) => rowName(m.no))).size).toBeGreaterThan(4);
  });
  it('떨어뜨리면 부품끼리 떨어지고, 0으로 돌리거나 접으면 뷰어가 처음과 같다', async () => {
    const [scene, was] = [a.viewer.scene!, look()];
    const arrays = scene.meshes.map((m) => [m.positions.slice(), m.indices?.slice()]);
    await press();
    await settled();
    await slide(100);
    expect([$('.apart-range')!.getAttribute('aria-valuetext'), $('.apart-row output')!.textContent]).toEqual(['100%', '100%']);
    expect(a.doc!.scene.meshes.map((m) => a.viewer.isVisible(m.id)).includes(true)).toBe(false);
    // 돌린 틀로 되돌려 부품마다의 상자를 견준다
    const r = spin(33);
    const boxes = new Map<string, [P3, P3]>();
    for (const m of copies()) {
      const by = a.viewer.itemLook(m.id)!.matrix!;
      const key = m.id.replace(/-\d+$/, '');
      const b = boxes.get(key) ?? [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
      boxes.set(key, b);
      for (let k = 0; k < m.positions.length; k += 3) {
        const p = [0, 1, 2].map((c) => m.positions[k + c]! + (m.origin?.[c] ?? 0) + by[12 + c]!);
        for (let c = 0; c < 3; c++) {
          const v = p[0]! * r[c]! + p[1]! * r[3 + c]! + p[2]! * r[6 + c]!;
          b[0][c] = Math.min(b[0][c]!, v);
          b[1][c] = Math.max(b[1][c]!, v);
        }
      }
    }
    const l = [...boxes];
    expect(l.length).toBe(13);
    const met = l.flatMap(([i, p], k) => l.slice(k + 1).filter(([, q]) => [0, 1, 2].every((c) => Math.min(p[1][c]!, q[1][c]!) - Math.max(p[0][c]!, q[0][c]!) > 0.01)).map(([j, q]) => `${i}×${j} ${[0, 1, 2].map((c) => (Math.min(p[1][c]!, q[1][c]!) - Math.max(p[0][c]!, q[0][c]!)).toFixed(2))} ${a.doc!.scene.units}`));
    expect(met).toEqual([]);
    // 제자리를 가리키는 덧그림은 떨어뜨린 동안만 감춘다
    const veiled = (): boolean => $('.overlay')!.classList.contains('is-apart');
    expect(veiled()).toBe(true);
    await slide(0);
    expect([copies().length, veiled(), look()]).toEqual([0, false, was]);
    await slide(60);
    await press();
    expect([look(), $('.apart-marks')]).toEqual([was, null]);
    // 문서의 그물은 같은 배열이고 값도 그대로다
    expect(a.viewer.scene!.meshes.every((m, k) => m === scene.meshes[k] && m.positions.every((v, i) => v === (arrays[k]![0] as Float32Array)[i]) && (m.indices ?? []).every((v, i) => v === arrays[k]![1]![i]))).toBe(true);
  });
  it('번호를 누르면 그 줄로 가고, 떨어뜨린 부품을 누르면 문서의 그 부품이 골라진다', async () => {
    await press();
    await settled();
    await slide(80);
    await settled();
    const m = marks().find((x) => rowName(x.no) === '선반') ?? marks()[0]!;
    a.lastUp = { x: m.x, y: m.y, t: performance.now() };
    a.onPick(null, { clicks: 1, pointerType: 'mouse' });
    expect([$('.plate-row[aria-current]')!.dataset.row, m.g.querySelector('rect')!.getAttribute('fill')]).toEqual([String(Number(m.no) - 1), '#a8360a']);
    a.lastUp = null;
    const c = copies().find((x) => x.id.startsWith('apart-'))!;
    const back = a.doc!.plates!.home({ kind: 'mesh', id: c.id, index: 0, point: [0, 0, 0] })!;
    expect(a.doc!.scene.meshes.some((x) => x.id === back.id)).toBe(true);
    a.onPick({ kind: 'mesh', id: c.id, index: 0, point: [0, 0, 0] }, { clicks: 1, pointerType: 'mouse' });
    const [picked, id] = [a.doc!.selection, a.doc!.pick!.id];
    await slide(0);
    a.onPick({ ...back, point: [0, 0, 0] }, { clicks: 1, pointerType: 'mouse' });
    expect([picked, id]).toEqual([a.doc!.selection, back.id]);
  });
  it('재는 동안에는 제자리이고 끄면 다시 떨어진다. 숨긴 그룹과 끈 태그는 사본도 숨는다', async () => {
    await press();
    await settled();
    await slide(50);
    a.toggleMeasure(true);
    expect([a.doc!.plates!.raised, copies().length, ($('.apart-range') as HTMLInputElement).disabled, $('.apart-said')!.textContent]).toEqual([false, 0, true, expect.stringContaining('재는 동안에는 제자리에 둡니다.')]);
    a.toggleMeasure(false);
    await until(() => a.doc!.plates!.raised, '다시 떼는 중');
    const seen = (): number => copies().filter((m) => a.viewer.isVisible(m.id)).length;
    const [t, full] = [a.doc!.tree!, seen()];
    const shelf = [...Array(t.count).keys()].find((n) => nodeDefinition(t, n) === '선반')!;
    a.setNodeVisible(shelf, false);
    const less = seen();
    a.setTagVisible('문', false);
    expect([less < full, seen() < less]).toEqual([true, true]);
    a.setTagVisible('문', true);
    a.setNodeVisible(shelf, true);
    expect(seen()).toBe(full);
  });
  it('인쇄: 번호를 넣은 그림과 번호 · 이름 · 크기 · 개수의 표. 제자리에서 찍어도 사본이 남지 않고, 네 언어로 옮긴다', async () => {
    await press();
    await settled();
    const was = location.pathname + location.search;
    let dispose: (() => void) | undefined;
    const sheets: HTMLElement[] = [];
    const print = vi.spyOn(window, 'print').mockImplementation(() => void ($('.print-apart') && sheets.push($('.print-apart')!.cloneNode(true) as HTMLElement)));
    const shot = vi.spyOn(a.viewer, 'toBlob').mockResolvedValue(new Blob(['x']));
    try {
      const go = async (): Promise<HTMLElement> => {
        const n = sheets.length;
        $('.apart-print')!.click();
        await until(() => { $('.print-apart img')?.dispatchEvent(new Event('load')); return sheets.length > n; }, '인쇄하는 중');
        window.dispatchEvent(new Event('afterprint'));
        return sheets.at(-1)!;
      };
      const s = await go();
      const cells = [...s.querySelectorAll('tr')].map((r) => [...r.children].map((c) => c.textContent));
      expect(cells[0]).toEqual(['번호', '이름', '크기', '개수']);
      expect(cells.slice(1).map((c) => c[0])).toEqual(all('.plate-row .cmp-what').map((x) => x.textContent));
      expect(cells).toContainEqual([expect.any(String), '선반', '764 × 460 × 18 mm', '1']);
      const drawn = new Set([...s.querySelectorAll('svg text')].map((x) => x.textContent));
      const left = cells.slice(1).map((c) => c[0]!).filter((x) => !drawn.has(x));
      expect([drawn.size > 4, s.textContent!.includes(left.length ? `이 그림에 없는 번호 ${left.join(', ')}` : '번호는 부품 목록')]).toEqual([true, true]);
      expect([copies().length, a.doc!.plates!.raised, shot.mock.calls.length]).toEqual([0, false, 1]);
      const korean: string[] = [];
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        dispose = await installLocalization(document.body);
        // 이름은 사용자의 것이라 옮기지 않는다
        const bare = (x: string): string => x.replace(/옆판|밑판|뒤판|선반|서랍앞|서랍밑|받침|손잡이|장\.skp|문/g, '');
        const text = bare((await go()).textContent!);
        await until(() => !/[가-힣]/.test(bare($('.apart')!.textContent!)), `${lang} 화면에 남은 한국어: ${bare($('.apart')!.textContent!)}`);
        if (/[가-힣]/.test(text)) korean.push(`${lang}: ${text}`);
        // 590차: 치수 도면의 종이와 탭
        if (!$('.sizes')) await openSizes();
        else await until(() => !/[가-힣]/.test(bare($('.sizes')!.textContent!)), `${lang} 치수 도면에 남은 한국어: ${bare($('.sizes')!.textContent!)}`);
        const page = sizePage();
        if (/[가-힣]/.test(bare(page.textContent!))) korean.push(`${lang} 치수 도면: ${page.textContent}`);
        dispose();
      }
      expect(korean).toEqual([]);
    } finally {
      if ($('.sizes')) $('.plate-sizes')!.click();
      dispose?.();
      history.replaceState(null, '', was);
      await installLocalization(document.body).then((f) => f());
      print.mockRestore();
      shot.mockRestore();
    }
  });
});

describe('590차 조립 그림의 몇째와 치수 도면', () => {
  it('몇째까지 고르면 같은 부품마다 목록의 차례(이름표의 몇째)가 붙고, 하나뿐인 것은 그대로다', async () => {
    await press();
    await settled();
    const box = $('[data-apart="each"]') as HTMLInputElement;
    expect([box.checked, marks().some((m) => m.no.includes('-'))]).toEqual([false, false]);
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    await until(() => marks().some((m) => m.no.includes('-')), '번호를 다시 놓는 중');
    const { rows } = (a.doc!.plates as unknown as { list: PlateList }).list;
    const t = a.doc!.tree!;
    const wrong = marks().flatMap(({ no, x, y, lead, g }) => {
      const [row, nth] = no.split('-').map((v) => Number(v) - 1) as [number, number | undefined];
      const { count, nodes } = rows[row]!;
      if (count === 1 || nth === undefined) return count === 1 && nth === undefined ? [] : [`${no}: 모두 ${count}개`];
      const dot = g.querySelector('circle');
      const [u, v] = lead ? [x + Number(dot!.getAttribute('cx')), y + Number(dot!.getAttribute('cy'))] : [x, y];
      const p = a.viewer.pickCandidates(u, v).find((q) => q.kind === 'mesh')!;
      // 그 자리의 삼각형이 줄의 nth번째 노드의 것인가
      return [...nodeRanges(t, a.doc!.scene, nodes[nth]!)].some(([item, r]) => a.doc!.scene.meshes[item]?.id === p.id && r.some((q) => p.index >= q.start && p.index < q.start + q.count)) ? [] : [no];
    });
    expect([wrong, new Set(marks().map((m) => m.no)).size]).toEqual([[], marks().length]);
    ($('[data-apart="each"]') as HTMLInputElement).click();
  });
  it('치수 도면: 돌려 놓인 가구를 바로 놓고 재고, 숨기면 다시 그리고, 떨어뜨린 동안에도 제자리로 그린다', async () => {
    await openSizes();
    const said = (): string => $('.size-said')!.textContent!;
    const becomes = (x: string): Promise<void> => until(() => said().includes(x), `${x} 인데 ${said()}`);
    await becomes('폭 800 × 깊이 550 × 높이 920 mm');
    const texts = (): string[] => all('.size-show text').map((x) => x.textContent!);
    // 전체와 옆판 사이(손잡이도 각재로 세어 깊이는 하나다)
    expect(['800', '550', '920', '764'].filter((x) => !texts().includes(x))).toEqual([]);
    await press();
    await settled();
    await slide(50);
    expect([a.doc!.plates!.raised, said().includes('깊이 550')]).toEqual([true, true]);
    const t = a.doc!.tree!;
    const pull = [...Array(t.count).keys()].find((k) => nodeDefinition(t, k) === '손잡이')!;
    a.setNodeVisible(pull, false);
    await becomes('폭 800 × 깊이 520 × 높이 920 mm');
    a.setTagVisible('문', false);
    await becomes('폭 800 × 깊이 500 × 높이 920 mm');
    a.setTagVisible('문', true);
    a.setNodeVisible(pull, true);
    await becomes('깊이 550');
    await press();
    // 오른쪽을 앞으로 보면 폭과 깊이가 바뀐다
    const front = $('[data-size="front"]') as HTMLSelectElement;
    front.value = '1';
    front.dispatchEvent(new Event('change'));
    await becomes('폭 550 × 깊이 800 × 높이 920 mm');
    const align = $('[data-size="align"]') as HTMLInputElement;
    expect(align.closest<HTMLElement>('label')!.hidden).toBe(false);
    align.click();
    await until(() => !said().includes('폭 550') && !!$('.size-show svg'), '다시 그리는 중');
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const save = vi.spyOn(URL, 'createObjectURL');
    const link = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      expect(sizePage().textContent).toMatch(/이 방향에서 비스듬히 놓여 줄어 보이는 부품 \d+개/);
      align.click();
      front.value = '0';
      front.dispatchEvent(new Event('change'));
      await becomes('폭 800');
      const page = sizePage();
      expect([page.querySelectorAll('svg path').length, page.textContent!.includes('모형에 33° 돌려 놓인 것을 바로 놓고 그렸습니다.'), /판 두께: 18 mm\(1/.test(page.textContent!)]).toEqual([3, true, true]);
      $('.size-dxf')!.click();
      await until(() => save.mock.calls.length > 0, 'DXF를 적는 중');
      const dxf = new TextDecoder().decode(await (save.mock.calls[0]![0] as Blob).arrayBuffer());
      expect(['VISIBLE', 'HIDDEN', 'DIM', 'TEXT'].filter((x) => !dxf.includes(`\r\n  8\r\n${x}\r\n`))).toEqual([]);
      await until(() => said().includes('장-views.dxf'), '저장한 이름');
    } finally {
      print.mockRestore();
      save.mockRestore();
      link.mockRestore();
      $('.plate-sizes')!.click();
    }
    expect($('.sizes')).toBe(null);
  });
});

describe('591차 작업 묶음 인쇄', () => {
  /** 이름은 사용자의 것이라 옮기지 않는다 */
  const bare = (x: string): string => x.replace(/옆판|밑판|뒤판|선반|서랍앞|서랍밑|받침|손잡이|참나무|장\.skp|문/g, '');
  let sheets: HTMLElement[] = [];
  const mocks: { mockRestore(): void }[] = [];
  beforeAll(async () => {
    mocks.push(
      vi.spyOn(window, 'print').mockImplementation(() => void sheets.push(document.body.querySelector(':scope > .print-sheet')!.cloneNode(true) as HTMLElement)),
      vi.spyOn(a.viewer, 'toBlob').mockResolvedValue(new Blob(['x'])),
    );
    $('.plate-pack')!.click();
    await until(() => !!$('.pack'), '작업 묶음을 펴는 중');
  });
  afterAll(() => {
    if ($('.pack')) $('.plate-pack')!.click();
    for (const m of mocks) m.mockRestore();
  });
  /** 누르고 인쇄 창이 뜰 때까지 */
  const print = async (q: string): Promise<HTMLElement> => {
    const n = sheets.length;
    $(q)!.click();
    await until(() => { $('.print-sheet img')?.dispatchEvent(new Event('load')); return sheets.length > n; }, `${q} 인쇄하는 중: ${$('.pack-said')?.textContent}`);
    window.dispatchEvent(new Event('afterprint'));
    return sheets.at(-1)!;
  };
  const text = (l: Iterable<Element>): string => [...l].map((x) => x.textContent).join('');
  const drop = (x: HTMLElement): HTMLElement => { x.querySelectorAll('style, .draw-doc').forEach((e) => e.remove()); return x; };

  it('고른 것을 늘 같은 차례로 묶고, 첫 쪽의 차례와 쪽마다의 번호가 맞고, 저마다의 단추로 낸 것과 같은 글과 그림이다', async () => {
    expect(all('.pack-why').filter((x) => !x.hidden).map((x) => x.dataset.why)).toEqual(['niche', 'hang', 'drop', 'light', 'nest', 'bars']);
    const pack = await print('.pack-go');
    const pages = [...pack.querySelectorAll<HTMLElement>(':scope > .pack-page')];
    const heads = pages.map((x) => x.querySelector('.pack-top b')!.textContent!);
    const { rows } = (a.doc!.plates as unknown as { list: PlateList }).list;
    const names = ['', '치수 도면 · ', '조립 그림 · ', '부품표 · ', ...rows.map(() => '가공 도면 · '), '가공 합계 · '];
    expect(heads).toEqual(names.map((x, i) => `${x}${i + 1} / ${names.length}`));
    expect([...pack.querySelectorAll('.print-cover tbody tr, .print-cover li')].map((x) => [...(x.children.length > 1 ? x.children : [x])].map((c) => c.textContent))).toEqual([['치수 도면', '2'], ['조립 그림', '3'], ['부품표', '4'], ['가공 도면', `5~${4 + rows.length}`], ['가공 합계', String(5 + rows.length)], ['철물 목록 · 셀 철물이 없음'], ['원판 배치 · 원판에 앉히지 않음'], ['각재 자르기 · 각재를 자르는 셈을 하지 않음']]);
    expect([pages.every((x) => x.querySelector('.pack-top span')!.textContent!.startsWith('장.skp · ')), pack.querySelectorAll('style').length, $('.pack-frame'), $('.pack-said')!.textContent]).toEqual([true, 1, null, `모두 ${names.length}쪽철물 목록 · 셀 철물이 없음원판 배치 · 원판에 앉히지 않음각재 자르기 · 각재를 자르는 셈을 하지 않음`]);
    // 저마다의 단추로
    await openSizes();
    const size = drop(await print('.size-print'));
    $('.plate-sizes')!.click();
    await press();
    await settled();
    const apart = drop(await print('.apart-print'));
    $('.plate-draws')!.click();
    const draws = drop(await print('.draw-go'));
    $('.plate-draws')!.click();
    const html = (x: Element): string => x.innerHTML;
    expect(html(pack.querySelector('.print-size')!)).toBe(html(size));
    expect(html(pack.querySelector('.print-apart')!)).toBe(html(apart));
    expect([...pack.querySelectorAll('.print-draws')].map(html)).toEqual([...draws.querySelectorAll('table')].map((x) => x.outerHTML));
    expect(text(pack.querySelectorAll('.print-table td:first-child')).split('').sort()).toEqual(rows.map((_, i) => String(i + 1)).join('').split('').sort());
  });
  it('고르지 않은 것은 넣지도 말하지도 않고, 종이는 모든 쪽이 따른다. 떨어뜨려 놓았으면 떨어뜨린 그림이다', async () => {
    const box = (key: string): HTMLInputElement => $(`[data-pack="${key}"]`) as HTMLInputElement;
    const paper = $('select[data-pack="paper"]') as HTMLSelectElement;
    for (const key of ['size', 'parts', 'goods', 'draw', 'nest', 'bars', 'sums']) box(key).click();
    paper.value = 'a3l';
    paper.dispatchEvent(new Event('change'));
    const near = await print('.pack-go');
    await press();
    await settled();
    await slide(70);
    const far = await print('.pack-go');
    expect([near.querySelectorAll('.pack-page').length, near.querySelectorAll('li').length, near.querySelector('style')!.textContent]).toEqual([2, 0, '@page{size:420mm 297mm;margin:12mm}']);
    expect([a.doc!.plates!.raised, copies().length > 0, near.querySelector('.apart-fig')!.outerHTML === far.querySelector('.apart-fig')!.outerHTML]).toEqual([true, true, false]);
    box('apart').click();
    expect([($('.pack-go') as HTMLButtonElement).disabled, $('.pack .nest-error')!.textContent]).toEqual([true, '넣을 것을 하나 이상 고르세요.']);
    for (const key of ['size', 'apart', 'parts', 'goods', 'draw', 'nest', 'bars', 'sums']) box(key).click();
  });
  it('608차: 점검은 맨 앞에, 조립 설명서는 조립 그림 다음에. 저마다의 단추로 낸 것과 같은 글과 그림이고, 처음에는 고르지 않은 채다', async () => {
    const box = (key: string): HTMLInputElement => $(`[data-pack="${key}"]`) as HTMLInputElement;
    const others = ['size', 'parts', 'goods', 'draw', 'nest', 'bars', 'sums'];
    expect([box('check').checked, box('steps').checked]).toEqual([false, false]);
    for (const key of [...others, 'check', 'steps']) box(key).click();
    const pack = await print('.pack-go');
    const names = [...pack.querySelectorAll('.pack-top b')].map((x) => x.textContent!.replace(/\d+ \/ \d+$/, '')).filter((x, i, l) => x !== l[i - 1]);
    expect([names, a.doc!.plates!.watching]).toEqual([['', '만들기 전 점검 · ', '조립 그림 · ', '조립 설명서 · '], false]);
    // 펴 두지 않은 것도 넣고, 다시 열어도 고른 채다
    expect([$('.checks'), $('.steps'), localStorage.getItem('opencad-skp.by-file')?.includes('"m":["check","steps"]')]).toEqual([null, null, true]);
    const own = async (open: string, ready: string, go: string): Promise<string> => {
      $(open)!.click();
      await until(() => !!$(ready), `${open} 펴는 중`);
      const doc = drop(await print(go)).querySelector('.step-doc')!.innerHTML;
      $(open)!.click();
      return doc;
    };
    const doc = (name: string): string => [...pack.querySelectorAll('.pack-page')].filter((x) => x.querySelector('.pack-top b')!.textContent!.startsWith(name)).map((x) => x.querySelector('.step-doc')!.innerHTML).join('');
    expect(doc('만들기 전 점검')).toBe(await own('.plate-checks', '.check-print:not(:disabled)', '.check-print'));
    expect(doc('조립 설명서')).toBe(await own('.plate-steps', '.step-print:not(:disabled)', '.step-print'));
    for (const key of [...others, 'check', 'steps']) box(key).click();
  });
  it('만드는 동안 숨긴 것이 있으면 인쇄하지 않고 까닭을 적는다. 취소하거나 접으면 멈춘다', async () => {
    const n = sheets.length;
    const go = (): string => $('.pack-go')!.textContent!;
    $('.pack-go')!.click();
    expect([go(), ($('[data-pack="size"]') as HTMLInputElement).disabled]).toEqual(['취소', true]);
    a.setTagVisible('문', false);
    await until(() => go() === '인쇄', '멈추는 중');
    expect([sheets.length, $('.pack .nest-error')!.textContent, $('.pack-frame')]).toEqual([n, '만드는 동안 바뀐 것이 있어 인쇄하지 않았습니다. 다시 누르세요.', null]);
    a.setTagVisible('문', true);
    $('.pack-go')!.click();
    $('.pack-go')!.click();
    expect([go(), $('.pack progress')!.hidden]).toEqual(['인쇄', true]);
    $('.pack-go')!.click();
    $('.plate-pack')!.click();
    await until(() => !$('.pack'), '접는 중');
    $('.plate-pack')!.click();
    await until(() => !!$('.pack'), '펴는 중');
    // 멈춘 것이 뒤늦게 인쇄하지 않는다: 다시 만든 것 하나뿐이다
    await print('.pack-go');
    expect([sheets.length, copies().length]).toEqual([n + 1, 0]);
  });
  it('네 언어의 탭과 쪽에 한국어가 남지 않는다', async () => {
    const was = location.pathname + location.search;
    const korean: string[] = [];
    let dispose: (() => void) | undefined;
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        dispose = await installLocalization(document.body);
        for (const x of (await print('.pack-go')).querySelectorAll('.pack-page')) if (/[가-힣]/.test(bare(x.textContent!))) korean.push(`${lang}: ${bare(x.textContent!)}`);
        await until(() => !/[가-힣]/.test(bare($('.pack')!.textContent!)), `${lang} 탭에 남은 한국어: ${bare($('.pack')!.textContent!)}`);
        dispose();
      }
      expect(korean).toEqual([]);
    } finally {
      dispose?.();
      history.replaceState(null, '', was);
      await installLocalization(document.body).then((f) => f());
    }
  });
});

describe('592차 가구마다', () => {
  /** 선반이 치우친 장 A 둘(하나는 돌려 놓음)과 서랍을 따로 묶어 넣은 장 B, 세 장에 걸친 상판 */
  const A: Group = { name: 'A', boards: cabinet('A', 600, 720, 300) };
  /** 안에 둔 꼭지 둘은 판도 각재도 아니다 */
  const B: Group = { name: 'B', boards: [...cabinet('B', 800), ...[300, 500].map((x): [string, V, V] => ['꼭지', [x, 100, 350], [28, 25, 28]])] };
  const box: Group = { name: '서랍', boards: drawer('서랍', 740) };
  /** 이름은 사용자의 것이라 옮기지 않는다 */
  const bare = (x: string): string => x.replace(/옆판|밑판|뒤판|윗판|선반|서랍(옆|뒤|밑|앞)?|상판|꼭지|참나무|주방\.skp/g, '');
  const sheets: HTMLElement[] = [];
  const mocks: { mockRestore(): void }[] = [];
  const list = (): PlateList => (a.doc!.plates as unknown as { list: PlateList }).list;
  const print = async (q: string): Promise<HTMLElement> => {
    const n = sheets.length;
    $(q)!.click();
    await until(() => { $('.print-sheet img')?.dispatchEvent(new Event('load')); return sheets.length > n; }, `${q} 인쇄하는 중: ${$('.pack-said')?.textContent}`);
    window.dispatchEvent(new Event('afterprint'));
    return sheets.at(-1)!;
  };
  const pick = (q: string, value: string): void => {
    const el = $(q) as HTMLSelectElement;
    el.value = value;
    el.dispatchEvent(new Event('change'));
  };
  const cells = (x: ParentNode, q: string): string[][] => [...x.querySelectorAll(`${q} tbody tr`)].map((r) => [...r.children].map((c) => c.textContent!));
  const said = (): string => $('.furn-said')!.textContent!;
  /** 줄마다의 번호와 이름 */
  const lines = (): string[] => all('.furn-line').map((x) => `${x.querySelector('input')!.value || '-'} ${x.querySelector('.cmp-name')!.textContent}`).sort();
  beforeAll(async () => {
    mocks.push(
      vi.spyOn(window, 'print').mockImplementation(() => void sheets.push(document.body.querySelector(':scope > .print-sheet')!.cloneNode(true) as HTMLElement)),
      vi.spyOn(a.viewer, 'toBlob').mockResolvedValue(new Blob(['x'])),
    );
    const file = suites([[A], [B, [600, 0, 0]], [box, [630, 10, 40]], [box, [630, 10, 240]], [A, [2000, 500, 0], spin(180)], [['상판', [0, 0, 0], [2000, 560, 30]], [0, -40, 720]]], 0, '참나무');
    void a.openFile(new File([file as BlobPart], '주방.skp'));
    await until(() => a.doc?.name === '주방.skp' && !a.busy && !!a.els.busy.hidden, '여는 중');
    a.plates();
    await until(() => !!$('.plate-furn'), '찾는 중');
  });
  afterAll(() => {
    for (const m of mocks) m.mockRestore();
  });

  it('맨 위의 묶음마다 번호를 붙이고, 줄을 누르면 강조한다. 번호를 고쳐 합치고 빼며, 틀린 번호는 받지 않는다', async () => {
    $('.plate-furn')!.click();
    await until(() => !!$('.furn-line'), '나누는 중');
    const first = ['- 상판', '1 A', '2 B', '2 서랍', '2 서랍', '3 A'];
    // 번호의 차례로 놓고 들지 않은 것은 끝에
    expect(all('.furn-no').map((x) => (x as HTMLInputElement).value)).toEqual(['1', '2', '2', '2', '3', '']);
    expect([lines(), said(), document.activeElement?.className]).toEqual([first, '가구 3개로 나눔어느 가구에도 들지 않은 부품 1개', 'nest-input furn-no']);
    const lit = vi.spyOn(a.viewer, 'highlightRanges');
    const b = all('.furn-row').find((x) => x.textContent!.startsWith('B'))!;
    b.click();
    expect([b.getAttribute('aria-pressed'), a.doc!.selection?.kind]).toEqual(['true', 'outline']);
    b.click();
    expect([b.getAttribute('aria-pressed'), a.doc!.selection]).toEqual(['false', null]);
    lit.mockRestore();
    const type = (name: string, v: string): void => {
      const x = all('.furn-line').find((l) => l.querySelector('.cmp-name')!.textContent === name)!.querySelector('input')!;
      x.value = v;
      x.dispatchEvent(new Event('change'));
    };
    type('상판', '2');
    expect(said()).toBe('가구 3개로 나눔');
    type('상판', '0');
    expect([$('.furn .nest-error')!.hidden, $('.furn .nest-error')!.id, $('.furn-no[aria-invalid]')!.getAttribute('aria-describedby'), said()]).toEqual([false, 'furn-error', 'furn-error', '가구 3개로 나눔']);
    type('상판', '');
    expect([$('.furn .nest-error')!.hidden, $('.furn-no[aria-invalid]'), said().includes('들지 않은 부품 1개')]).toEqual([true, null, true]);
    type('상판', '7');
    $('.furn-home')!.click();
    expect(lines()).toEqual(first);
  });
  it('치수 도면과 조립 그림은 고른 가구 하나만. 모두 함께로 돌리면 뷰어가 처음과 같다', async () => {
    const was = look();
    await openSizes();
    const whole = $('.size-said')!.textContent!;
    expect([whole.includes('폭 2000 × 깊이 560 × 높이 750 mm'), [...($('[data-size="unit"]') as HTMLSelectElement).options].map((o) => o.text)]).toEqual([true, ['모두 함께', '가구 1 · A', '가구 2 · B', '가구 3 · A']]);
    pick('[data-size="unit"]', '2');
    await until(() => $('.size-said')!.textContent!.includes('폭 800 × 깊이 508 × 높이 720 mm'), `가구 2를 그리는 중: ${$('.size-said')!.textContent}`);
    // 돌려 놓은 장은 제 앞에서 본다. 판 두께의 번호는 그 가구의 것만
    pick('[data-size="unit"]', '3');
    await until(() => $('.size-said')!.textContent!.includes('폭 600') && ($('[data-size="front"]') as HTMLSelectElement).value === '2', '가구 3을 그리는 중');
    const page = sizePage();
    const own = new Set(list().rows.flatMap((r, i) => (r.names.some((x) => x.startsWith('A-')) ? [String(i + 1)] : [])));
    expect([page.querySelector('.unit-name')!.textContent, [...page.textContent!.matchAll(/mm\(([\d, ]+)번\)/g)].flatMap((m) => m[1]!.split(', ')).sort()]).toEqual(['가구 3 · A', [...own].sort()]);
    $('.plate-sizes')!.click();

    await press();
    await settled();
    pick('[data-apart="unit"]', '2');
    await until(() => a.doc!.plates!.raised && new Set(copies().map((m) => m.id.replace(/-\d+$/, ''))).size === 17, `가구 2의 부품만: ${copies().length}`);
    expect(a.doc!.scene.meshes.some((m) => a.viewer.isVisible(m.id))).toBe(false);
    await slide(100);
    const s = await print('.apart-print');
    expect([s.querySelector('.unit-name')!.textContent, cells(s, '.apart-tables').reduce((n, r) => n + Number(r[3]), 0)]).toEqual(['가구 2 · B', 15]);
    pick('[data-apart="unit"]', '');
    await until(() => copies().length > 0 && new Set(copies().map((m) => m.id.replace(/-\d+$/, ''))).size === 30, '모두 다시 떼는 중');
    await press();
    expect(look()).toEqual(was);
  });
  it('작업 묶음: 가구마다 세 쪽, 똑같은 가구는 한 번, 가구의 개수를 더하면 온 모형의 개수다. 끝나면 뷰어가 처음과 같고 네 언어로 옮긴다', async () => {
    const was = look();
    $('.plate-pack')!.click();
    await until(() => !!$('.pack-split') && !$('.pack-split')!.hidden, '펴는 중');
    for (const key of ['draw', 'nest', 'sums']) $(`[data-pack="${key}"]`)!.click();
    const pack = await print('.pack-go');
    const names = [...pack.querySelectorAll('.print-cover tbody tr')].map((r) => [...r.children].map((c) => c.textContent));
    expect(names).toEqual([['치수 도면', '2'], ['가구 배치', '3'], ['가구 1, 3 · A × 2', '4~6'], ['가구 2 · B', '7~9'], ['어느 가구에도 들지 않은 부품', '10'], ['부품표', '11'], ['철물 목록', '12']]);
    // 596차: 철물은 가구마다의 부품표 아래에, 온 모형의 것은 한 쪽에
    expect([...pack.querySelectorAll('td')].filter((x) => x.textContent === '꼭지').map((x) => [x.closest('.print-table')!.querySelector('h1')!.textContent, [...x.parentElement!.children].slice(1).map((c) => c.textContent).join(' ')])).toEqual([['가구 2 · B · 부품표', '28 × 25 × 28 mm 2개 재질 참나무'], ['철물 목록', '28 × 25 × 28 mm 2개 가구 2에 2개 재질 참나무']]);
    expect(look()).toEqual(was);
    const tables = [...pack.querySelectorAll('.print-table')];
    const count = (x: Element): Map<string, number> => new Map(cells(x, 'table:first-of-type').map((r) => [r[0]!, parseInt(r[3]!, 10)]));
    const [one, two, rest, sum] = tables.map(count) as [Map<string, number>, Map<string, number>, Map<string, number>, Map<string, number>];
    const wrong = [...sum].filter(([no, n]) => 2 * (one.get(no) ?? 0) + (two.get(no) ?? 0) + (rest.get(no) ?? 0) !== n);
    expect([wrong, [one, two, rest, sum].map((m) => [...m.values()].reduce((x, y) => x + y, 0)), list().rows.length === sum.size]).toEqual([[], [6, 15, 1, 28], true]);
    // 조립 그림의 표도 그 가구의 것이고, 가구 배치에는 부품이 아니라 가구가 있다
    const aparts = [...pack.querySelectorAll('.print-apart')];
    expect([cells(aparts[0]!, '.apart-tables').map((r) => r.join()), cells(aparts[1]!, '.apart-tables').map((r) => [r[0], Number(r[3])])]).toEqual([['1,A,6', '2,B,15', '3,A,6'], [...one].map((x) => x)]);
    // 몇째까지 붙이면 번호가 저마다 달라 똑같은 가구도 따로. 번호로 고른 가구만
    const asked = $('[data-pack="units"]') as HTMLInputElement;
    const ask = (v: string): void => { asked.value = v; asked.dispatchEvent(new Event('input')); };
    ask('4');
    expect([($('.pack-go') as HTMLButtonElement).disabled, $('.pack .nest-error')!.textContent, asked.getAttribute('aria-invalid')]).toEqual([true, '나눈 가구에 있는 번호를 「1, 3~5」처럼 넣으세요.', 'true']);
    ask('2');
    expect((await print('.pack-go')).querySelectorAll('.pack-page').length).toBe(9);
    ask('');
    const back = location.pathname + location.search;
    const korean: string[] = [];
    let dispose: (() => void) | undefined;
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        dispose = await installLocalization(document.body);
        for (const x of (await print('.pack-go')).querySelectorAll('.pack-page')) if (/[가-힣]/.test(bare(x.textContent!))) korean.push(`${lang}: ${bare(x.textContent!)}`);
        // 옮겨 적는 상태 줄은 다시 그릴 때 바뀐다
        $('.furn-home')!.click();
        await until(() => !/[가-힣]/.test(bare($('.pack')!.textContent! + $('.furn')!.textContent!)), `${lang} 탭에 남은 한국어: ${bare($('.pack')!.textContent! + $('.furn')!.textContent!)}`);
        dispose();
      }
      expect(korean).toEqual([]);
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
      await installLocalization(document.body).then((f) => f());
    }
    // 나누지 않으면 전과 같은 차례다
    $('[data-pack="split"]')!.click();
    expect([...(await print('.pack-go')).querySelectorAll('.print-cover tbody td:first-child')].map((x) => x.textContent)).toEqual(['치수 도면', '조립 그림', '부품표', '철물 목록']);
  });
  it('593차: 이름표와 원판 배치의 부품마다 어느 가구의 것인지. 가구마다의 수가 서로 같고, 번호를 고치면 따라 바뀐다', async () => {
    const tally = (l: readonly string[]): Record<string, number> => l.reduce<Record<string, number>>((o, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {});
    $('.plate-labels')!.click();
    await until(() => !$('.label-units')!.hidden, '가구를 나누는 중');
    pick('[data-label="order"]', 'unit');
    const labels = await print('.label-go');
    const units = [...labels.querySelectorAll('.label-page .label-unit')].map((x) => x.textContent!);
    expect([tally(units), units.indexOf('가구 2 · B'), $('.label-sum')!.textContent!.startsWith('이름표 28장')]).toEqual([{ '가구 1 · A': 6, '가구 2 · B': 15, '가구 3 · A': 6, '어느 가구에도 들지 않음': 1 }, 6, true]);
    // 번호를 적은 이름표를 뽑았으면 고치지 않았어도 그 번호를 기억한다
    const kept = `이 브라우저에 기억한 것: 가구 번호 · 작업 묶음에 넣을 것 · 뽑은 부품 번호 ${list().rows.length}개`;
    await until(() => $('.keep-said')!.textContent === kept, '기억하는 중');
    $('[data-label="unit"]')!.click();
    expect((await print('.label-go')).querySelector('.label-unit')).toBe(null);
    $('[data-label="unit"]')!.click();
    $('.plate-nest')!.click();
    ($('.nest-go') as HTMLButtonElement).click();
    await until(() => !!$('.nest-sheets'), '앉히는 중');
    /** 그림 아래의 글에서: 번호 하나가 부품 하나 */
    const seated = (): Record<string, number> => tally(all('.nest-parts').flatMap((x) => [...x.textContent!.matchAll(/\((?:가구 ([\d, ]+))?(?: · )?(어느 가구에도 들지 않음)?\)/g)].flatMap((m) => [...(m[1]?.split(', ') ?? []), ...(m[2] ? ['-'] : [])])));
    expect([seated(), all('.nest-sheets .nest-unit').length > 20]).toEqual([{ 1: 6, 2: 15, 3: 6, '-': 1 }, true]);
    const line = all('.furn-line').find((x) => x.querySelector('.cmp-name')!.textContent === '상판')!.querySelector('input')!;
    line.value = '12';
    line.dispatchEvent(new Event('change'));
    expect([seated(), $('.keep-said')!.textContent]).toEqual([{ 1: 6, 2: 15, 3: 6, 12: 1 }, kept]);
  });
  it('593차: 같은 파일을 다시 열면 고친 번호와 앞, 돌리기, 작업 묶음에 넣을 것이 그대로다. 지우고 되돌릴 수 있고 네 언어로 옮긴다', async () => {
    pick('[data-nest="part-0"]', '1');
    $('.plate-sizes')!.click();
    await until(() => !!$('.size-show svg'), '그리는 중');
    pick('[data-size="unit"]', '3');
    await until(() => ($('[data-size="front"]') as HTMLSelectElement).value === '2', '가구 3을 그리는 중');
    pick('[data-size="front"]', '1');
    const kept = `이 브라우저에 기억한 것: 가구 번호 · 앞으로 볼 쪽 1개 · 부품마다 90° 돌리기 1개 · 작업 묶음에 넣을 것 · 뽑은 부품 번호 ${list().rows.length}개`;
    await until(() => $('.keep-said')!.textContent === kept, `기억하는 중: ${$('.keep-said')!.textContent}`);
    // 저장한 글에 파일과 부품의 이름이 없다
    expect(Object.keys(localStorage).filter((k) => /주방|옆판|서랍|상판/.test(localStorage.getItem(k)!))).toEqual([]);
    const { source } = a.doc! as unknown as { source: Blob };
    void a.openFile(new File([source], '다시.skp'));
    await until(() => a.doc?.name === '다시.skp' && !a.busy && !!a.els.busy.hidden, '여는 중');
    a.plates();
    // 아무것도 펴지 않아도 되살린 것을 말한다
    await until(() => $('.keep-said')?.textContent === kept, '되살리는 중');
    $('.plate-furn')!.click();
    await until(() => !!$('.furn-line'), '펴는 중');
    $('.plate-pack')!.click();
    await until(() => !!$('.pack-go'), '펴는 중');
    $('.plate-nest')!.click();
    const now = (): unknown[] => [lines().filter((x) => x.endsWith('상판')), ($('[data-pack="draw"]') as HTMLInputElement).checked, ($('[data-nest="part-0"]') as HTMLSelectElement).value];
    expect(now()).toEqual([['12 상판'], false, '1']);
    $('.keep-drop')!.click();
    expect([now(), $('.keep-said')!.textContent, document.activeElement?.className]).toEqual([[['- 상판'], true, ''], '기억한 것을 지우고 처음대로 돌렸습니다.', 'mini-btn keep-undo']);
    $('.keep-undo')!.click();
    await until(() => $('.keep-said')!.textContent === kept, '되돌리는 중');
    expect([now(), document.activeElement?.className]).toEqual([[['12 상판'], false, '1'], 'mini-btn keep-drop']);
    $('.plate-labels')!.click();
    ($('.nest-go') as HTMLButtonElement).click();
    await until(() => !!$('.nest-sheets'), '앉히는 중');
    const back = location.pathname + location.search;
    let dispose: (() => void) | undefined;
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        dispose = await installLocalization(document.body);
        // 앱에서는 언어를 바꾸면 탭을 다시 그린다
        (a.doc!.plates as unknown as { host: { show(): void } }).host.show();
        const left = (): string => ['.keep', '.labels', '.nest-out', '.furn'].map((q) => bare($(q)!.textContent!)).join(' ');
        await until(() => !/[가-힣]/.test(left()), `${lang}에 남은 한국어: ${left().match(/[^ ]*[가-힣][^.]*/)?.[0]}`);
        dispose();
      }
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
      await installLocalization(document.body).then((f) => f());
    }
  });
  it('594차: 고친 파일을 열어도 뽑은 부품 번호가 그대로다. 목록 · CSV · DXF · 이름표 · 가공 도면 · 원판 배치 · 작업 묶음이 모두 같은 번호이고, 달라진 것을 네 언어로 말한다', async () => {
    localStorage.clear();
    const blobs: Blob[] = [];
    const url = vi.spyOn(URL, 'createObjectURL').mockImplementation((x) => (blobs.push(x as Blob), 'blob:a.test/2'));
    const text = async (x: Blob): Promise<string> => new TextDecoder().decode(await x.arrayBuffer());
    let dispose: (() => void) | undefined;
    const back = location.pathname + location.search;
    try {
      const load = async (groups: Parameters<typeof suites>[0], name: string): Promise<Record<string, string>> => {
        void a.openFile(new File([suites(groups, 0, '참나무') as BlobPart], name));
        await until(() => a.doc?.name === name && !a.busy && !!a.els.busy.hidden, '여는 중');
        a.plates();
        await until(() => !!$('.plate-csv'), '찾는 중');
        return Object.fromEntries(all('.plate-row').slice(0, list().rows.length).map((x) => [/^[\d ×.]+/.exec(x.querySelector('small')!.textContent!)![0].trim(), x.querySelector('.cmp-what')!.textContent!]));
      };
      const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      const was = await load([[A, [0, 0, 0], I, 1], [B, [600, 0, 0], I, 2]], '앞.skp');
      expect($('.keep')).toBe(null);
      $('.plate-csv')!.click();
      await until(() => $('.keep-said')?.textContent === `이 브라우저에 기억한 것: 뽑은 부품 번호 ${Object.keys(was).length}개`, '번호를 기억하는 중');
      // 두꺼운 상판이 맨 앞에 오고, B를 넓혔다
      const now = await load([[['상판', [0, 0, 0], [2000, 560, 30]], [0, 0, 720], I, 9], [A, [0, 0, 0], I, 1], [{ name: 'B', boards: cabinet('B', 850) }, [600, 0, 0], I, 2]], '고침.skp');
      const same = Object.keys(now).filter((k) => k in was);
      const fresh = Object.keys(now).filter((k) => !(k in was)).map((k) => Number(now[k]));
      const most = Object.keys(was).length;
      expect([same.length > 2, same.map((k) => now[k]), fresh.sort((x, y) => x - y), Object.values(now)[0]]).toEqual([true, same.map((k) => was[k]), fresh.map((_, i) => most + 1 + i), String(most + 1)]);
      expect($('.keep-said')!.textContent).toBe(`이 브라우저에 기억한 것: 뽑은 부품 번호 ${most}개이미 뽑은 이름표와 도면의 부품 번호를 이어 씁니다. 그대로인 부품 ${same.length}종은 번호가 같습니다.`);
      expect(all('.keep-missed li').map((x) => x.textContent!.split(':')[0])).toEqual(['달라졌거나 새로 생겨 새 번호를 붙인 부품', '지금 목록에 없는 부품 번호']);
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        dispose = await installLocalization(document.body);
        (a.doc!.plates as unknown as { host: { show(): void } }).host.show();
        await until(() => !/[가-힣]/.test($('.keep')!.textContent!), `${lang}에 남은 한국어: ${$('.keep')!.textContent}`);
        dispose();
      }
      history.replaceState(null, '', back);
      dispose = await installLocalization(document.body);
      (a.doc!.plates as unknown as { host: { show(): void } }).host.show();
      const size = (s: string): string => /[\d.]+ × [\d.]+ × [\d.]+/.exec(s)![0];
      const want = (l: readonly (readonly [no: string, size: string])[]): string[] => [...new Set(l.filter(([no, s]) => now[size(s)] !== no).map(([no, s]) => `${no}: ${s}`))];
      blobs.length = 0;
      $('.plate-csv')!.click();
      $('.plate-dxf')!.click();
      await until(() => blobs.length === 2, '저장하는 중');
      const csv = (await text(blobs[0]!)).trim().split('\r\n').slice(1).map((x) => x.split(','));
      const dxf = (await text(blobs[1]!)).split(/\r?\n/).flatMap((x) => /^(\d+)\. \S/.exec(x)?.[1] ?? []);
      expect([csv.map((c) => c[0]), want(csv.map((c) => [c[0]!, `${c[3]} × ${c[4]} × ${c[5]}`])), dxf]).toEqual([Object.values(now), [], Object.values(now)]);
      if (!$('.label-go')) $('.plate-labels')!.click();
      await until(() => !!$('.label-go'), '펴는 중');
      const tags = [...(await print('.label-go')).querySelectorAll('.label-page .label')].map((x) => [x.querySelector('.label-no b')!.textContent!, x.querySelector('.label-size')!.textContent!] as const);
      $('.plate-nest')!.click();
      await until(() => !!$('.nest-go'), '펴는 중');
      ($('.nest-go') as HTMLButtonElement).click();
      await until(() => !!$('.nest-sheets'), '앉히는 중');
      const laid = new Set(all('.nest-parts').flatMap((x) => [...x.textContent!.matchAll(/(\d+)\. /g)].map((m) => m[1]!)));
      expect([tags.length, want(tags), [...laid].sort()]).toEqual([list().rows.reduce((n, r) => n + r.count, 0), [], Object.values(now).sort()]);
      $('.plate-pack')!.click();
      await until(() => !!$('.pack-go'), '펴는 중');
      const pack = await print('.pack-go');
      const page = (q: string): (readonly [string, string])[] => [...pack.querySelectorAll(q)].filter((x) => /× .* ×/.test(x.children[2]?.textContent ?? '')).map((x) => [x.children[0]!.textContent!, x.children[2]!.textContent!] as const);
      const draws = [...pack.querySelectorAll('.draw-part')].map((x) => [x.querySelector('.draw-name b')!.textContent!, x.querySelector('.draw-size')!.textContent!] as const);
      const [table, apart] = [page('.print-table tbody tr'), page('.print-apart tbody tr, .apart-tables tbody tr')];
      const thick = [...pack.textContent!.matchAll(/mm\(([\d, ]+)번\)/g)].flatMap((m) => m[1]!.split(', '));
      expect([want(table), want(apart), want(draws), new Set(table.map((x) => x[0])).size, apart.length > 0, draws.length > 0, thick.filter((x) => !Object.values(now).includes(x))]).toEqual([[], [], [], Object.keys(now).length, true, true, []]);
      // 앞 판과 견주면 앞 판의 번호도 그때 뽑은 것이고, 「그대로인 부품」은 두 번호가 같다
      const view = a.doc!.plates as unknown as { versus: { start(file: File, scope: unknown, guess: boolean): Promise<void> }; scope: unknown };
      await view.versus.start(new File([suites([[A, [0, 0, 0], I, 1], [B, [600, 0, 0], I, 2]], 0, '참나무') as BlobPart], '앞.skp'), view.scope, false);
      await until(() => !!$('.ver-row'), '견주는 중');
      const pairs = all('.ver-row').map((x) => x.querySelector('.cmp-what')!.textContent!.split('→').map((v) => v.trim()));
      expect([pairs.flatMap(([p]) => (p ? [p] : [])).sort(), pairs.filter(([p, q]) => p === q).map(([p]) => p).sort()]).toEqual([Object.values(was).sort(), same.map((k) => was[k]).sort()]);
      expect($('.ver-carry')).toBe(null);
      // 앞 판의 이름표를 다른 기기에서 뽑아 여기에는 기억이 없으면, 견준 다음 그 번호를 이어 쓰게 한다
      localStorage.clear();
      const alone = await load([[['상판', [0, 0, 0], [2000, 560, 30]], [0, 0, 720], I, 9], [A, [0, 0, 0], I, 1], [{ name: 'B', boards: cabinet('B', 850) }, [600, 0, 0], I, 2]], '처음.skp');
      expect(Object.values(alone)).toEqual(Object.keys(now).map((_, i) => String(i + 1)));
      const later = a.doc!.plates as unknown as typeof view;
      await later.versus.start(new File([suites([[A, [0, 0, 0], I, 1], [B, [600, 0, 0], I, 2]], 0, '참나무') as BlobPart], '앞.skp'), later.scope, false);
      await until(() => !!$('.ver-carry'), '견주는 중');
      $('.ver-carry')!.click();
      await until(() => !!$('.ver-row') && !$('.ver-carry'), '번호를 이어 쓰는 중');
      expect([list().rows.map((r) => String(r.no)), all('.plate-row .cmp-what').slice(0, list().rows.length).map((x) => x.textContent), $('.keep-missed')!.children.length, document.activeElement?.className]).toEqual([Object.values(now), Object.values(now), 2, 'mini-btn ver-off']);
    } finally {
      dispose?.();
      url.mockRestore();
      history.replaceState(null, '', back);
      await installLocalization(document.body).then((f) => f());
    }
  });
  it('595차: 앞 판의 파일 없이 새로 자를 것만 앉히고 이름표를 뽑는다. 뽑고 다시 열어도 그대로이고, 남은 부품을 켜서 쓴다. 앞 판과 견주는 동안에는 그 구역에서 고른다', async () => {
    localStorage.clear();
    const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const file = (W: number, name: string): File => new File([suites([[A, [0, 0, 0], I, 1], [{ name: 'B', boards: cabinet('B', W) }, [600, 0, 0], I, 2]], 0, '참나무') as BlobPart], name);
    const load = async (W: number, name: string): Promise<void> => {
      void a.openFile(file(W, name));
      await until(() => a.doc?.name === name && !a.busy && !!a.els.busy.hidden, '여는 중');
      a.plates();
      await until(() => !!$('.plate-csv'), '찾는 중');
    };
    const picks = (): string[] => all('.recut .prow').map((x) => x.textContent!);
    await load(850, '앞.skp');
    expect($('.recut')).toBe(null);
    $('.plate-csv')!.click();
    await until(() => !!$('.keep-said'), '번호를 기억하는 중');
    // 폭 850의 장을 800으로: 밑판과 윗판, 뒤판을 새로 자른다
    await load(800, '고침.skp');
    const want = ['달라졌거나 새로 생긴 부품3개'];
    expect([picks(), $('.recut')!.closest('.plate-piece')!.previousElementSibling!.querySelector('.keep') !== null]).toEqual([want, true]);
    $('.recut-labels')!.click();
    await until(() => !!$('.label-go') && $('.label-sum')!.textContent!.startsWith('이름표 3장'), '펴는 중');
    expect([!!document.activeElement!.closest('.label-form'), (await print('.label-go')).querySelectorAll('.label-page .label').length]).toEqual([true, 3]);
    // 이름표를 뽑으면 이 파일의 번호로 기억하지만, 새로 자를 것은 앞 판과 견준 그대로다
    await load(800, '고침.skp');
    expect([picks(), $('.keep-missed')]).toEqual([want, null]);
    $('.recut-go')!.click();
    await until(() => all('.nest-spare').length === 2, '펴는 중');
    expect(all('.nest-spare .name').map((x) => /· 가구 [\d, ]+/.exec(x.textContent!)?.[0])).toEqual(['· 가구 2814 ', '· 가구 2814 ']);
    $('.nest-spare-all')!.click();
    expect(document.activeElement!.className).toContain('nest-spare-all');
    ($('.nest-go') as HTMLButtonElement).click();
    await until(() => !!$('.nest-sheets'), '앉히는 중');
    expect($('.nest-form + .cmp-status')!.textContent).toMatch(/^남은 부품 3장과 새 원판 0장에 부품 3개/);
    if (!$('.label-go')) $('.plate-labels')!.click();
    await until(() => !!$('.label-show .label-mats'), '펴는 중');
    expect($('.label-show .label-mats')!.textContent).toMatch(/^참나무 · 남은 부품 \d번\(가구 2\)에서$/);
    // 596차: 켰다고 하면 배치는 그대로 두고 기억한다. 다시 열면 고를 수 없고, 되돌리면 다시 나온다
    $('.nest-burn')!.click();
    expect([all('.nest-sheets > li').length, all('.nest-spare .count').map((x) => x.textContent), !!$('.nest-burn'), $('.nest-said')!.textContent]).toEqual([3, ['모두 씀', '모두 씀'], false, expect.stringMatching(/^재료로 쓴 남은 부품 3장을 기억했습니다/)]);
    await load(800, '고침.skp');
    $('.recut-go')!.click();
    await until(() => all('.nest-spare').length === 2, '펴는 중');
    expect([picks(), all('.nest-spare .count').map((x) => x.textContent), all('.nest-burnt li > span').map((x) => x.textContent!.split(' · ')[1])]).toEqual([want, ['모두 씀', '모두 씀'], expect.arrayContaining(['1개', '2개'])]);
    $('.nest-unburn')!.click();
    $('.nest-unburn')!.click();
    expect([all('.nest-spare .count').map((x) => x.textContent).sort(), $('.nest-burnt')]).toEqual([['1개', '2개'], null]);
    const view = a.doc!.plates as unknown as { versus: { start(file: File, scope: unknown, guess: boolean): Promise<void> }; scope: unknown };
    await view.versus.start(file(850, '앞.skp'), view.scope, false);
    await until(() => !!$('.ver-row'), '견주는 중');
    expect([all('.recut').length, picks(), $('.nest-spare')]).toEqual([1, ['다시 자를 부품3개'], null]);
    $('.ver-off')!.click();
    expect(picks()).toEqual(want);
  });
  it('598차: 재료비 셈을 펴고 넣은 값은 배치를 따라 다시 셈하고, 다시 열어도 남는다. 작업 묶음에는 고른 때만 들어간다', async () => {
    localStorage.clear();
    const file = suites([[A], [B, [600, 0, 0]]], 0, '참나무') as BlobPart;
    const load = async (name: string): Promise<void> => {
      void a.openFile(new File([file], name));
      await until(() => a.doc?.name === name && !a.busy && !!a.els.busy.hidden, '여는 중');
      a.plates();
      await until(() => !!$('.plate-cost'), '찾는 중');
      $('.plate-cost')!.click();
      await until(() => !!$('[data-cost^="g|"]'), '철물을 세는 중');
    };
    const sum = (): string => $('.cost-sum')!.textContent!;
    const type = (q: string, v: string): void => { const x = $(q) as HTMLInputElement; x.value = v; for (const e of ['input', 'change']) x.dispatchEvent(new Event(e)); };
    await load('견적.skp');
    type('[data-cost^="g|"]', '1,500');
    expect([sum(), $('.cost-missing')!.textContent, document.activeElement?.className]).toEqual(['값이 있는 것만 더한 합 3,000', expect.stringMatching(/^원판: /), 'mini-btn plate-cost']);
    $('.plate-nest')!.click();
    ($('.nest-go') as HTMLButtonElement).click();
    await until(() => !!$('.nest-sheets'), '앉히는 중');
    const boards = all('[data-cost^="b|"]').length;
    expect([boards > 0, $('.cost-missing'), $('.cost-less')!.textContent]).toEqual([true, null, `다 된 합이 아닙니다. 값이 없는 줄 ${boards}개는 들지 않았습니다.`]);
    await until(() => /재료비에 넣은 값 1개/.test($('.keep-said')?.textContent ?? ''), '기억하는 중');
    await load('다시 연 견적.skp');
    expect([($('[data-cost^="g|"]') as HTMLInputElement).value, sum()]).toEqual(['1,500', '값이 있는 것만 더한 합 3,000']);
    // 작업장에 주는 종이에는 고른 때만
    $('.plate-pack')!.click();
    await until(() => !!$('.pack-go'), '펴는 중');
    const boxes = [...document.querySelectorAll<HTMLInputElement>('.pack [data-pack][type="checkbox"]')].filter((x) => !['worked', 'split'].includes(x.dataset.pack!));
    // 608차: 점검과 조립 설명서, 609차: 설치도, 623차: 문의 경첩과 쇼바, 625차: 서랍과 레일, 626차: 가구마다 확인, 630차: 가전이 들어갈 자리, 631차: 벽에 다는 장의 고정, 633차: 위에서 놓는 기구와 가구 속의 조명도 고른 때만
    expect(boxes.filter((x) => !x.checked).map((x) => x.dataset.pack)).toEqual(['survey', 'check', 'hinge', 'rail', 'niche', 'hang', 'drop', 'light', 'steps', 'puts', 'cost']);
    for (const x of boxes) if (!['survey', 'check', 'hinge', 'steps', 'puts'].includes(x.dataset.pack!)) x.click();
    const pack = await print('.pack-go');
    expect([cells(pack, '.print-cover').map((x) => x[0]), pack.querySelector('.print-cost .draw-size')!.textContent]).toEqual([['재료비'], sum()]);
    // 지우고 처음대로 돌리면 이 파일에 넣은 것만 지운다: 기억한 값은 남는다
    $('.keep-drop')!.click();
    expect([$('.cost-from')!.textContent, sum()]).toEqual([expect.stringContaining('기억한 값'), '값이 있는 것만 더한 합 3,000']);
  });
  it('608차: 철물을 아직 세지 않은 파일에서 점검과 조립 설명서, 설치도(609차)만 골라도 첫 인쇄에 나온다', async () => {
    localStorage.clear();
    void a.openFile(new File([suites([[B]], 0, '참나무') as BlobPart], '처음.skp'));
    await until(() => a.doc?.name === '처음.skp' && !a.busy && !!a.els.busy.hidden, '여는 중');
    a.plates();
    await until(() => !!$('.plate-pack'), '찾는 중');
    $('.plate-pack')!.click();
    await until(() => !!$('.pack-go'), '펴는 중');
    for (const x of document.querySelectorAll<HTMLInputElement>('.pack [data-pack][type="checkbox"]')) if (!['worked', 'split'].includes(x.dataset.pack!) && x.checked !== ['check', 'steps', 'puts'].includes(x.dataset.pack!)) x.click();
    const pack = await print('.pack-go');
    expect([$('.pack .nest-error')?.textContent ?? '', cells(pack, '.print-cover').map((x) => x[0])]).toEqual(['', ['만들기 전 점검', '조립 설명서', '설치도']]);
    // 차례의 표, 평면, 벽마다의 입면. 온 가구의 것이라고 적는다
    const own = [...pack.querySelectorAll('.pack-page')].filter((x) => x.querySelector('.pack-top b')!.textContent!.startsWith('설치도'));
    expect([own.map((x) => x.querySelector('h1')!.textContent!.replace(/1:[\d.]+$/, '1:n')), own.map((x) => x.querySelectorAll('.step-fig svg').length), own[0]!.querySelectorAll('.load-doc tbody tr').length]).toEqual([['설치도', '설치도 · 평면 · 축척 1:n', '설치도 · 벽 A · 입면 · 축척 1:n'], [0, 1, 1], 1]);
  });
  it('609차: 다른 SKP를 화면에 띄우지 않고 읽어 모으고, 자른 표시가 연 문서와 그 파일을 열었을 때의 작업장에 이어진다. 연 문서는 그대로다', async () => {
    localStorage.clear();
    const bytes = { 한강: suites([[B]], 0, '참나무'), 남산: suites([[{ name: 'C', boards: cabinet('C', 450, 600, 200) }]], 0, '참나무') };
    const open = async (name: keyof typeof bytes): Promise<void> => {
      void a.openFile(new File([bytes[name] as BlobPart], `${name}.skp`));
      await until(() => a.doc?.name === `${name}.skp` && !a.busy && !!a.els.busy.hidden, '여는 중');
      a.plates();
      await until(() => !!$('.plate-pool') && !$('.plate-off')!.textContent!.includes('취소'), '찾는 중');
    };
    await open('한강');
    const was = [a.doc, a.doc!.scene.meshes.length];
    $('.plate-pool')!.click();
    await until(() => !!$('[data-pool="mine"]'), '펴는 중');
    $('[data-pool="mine"]')!.click();
    await until(() => all('.pool-site').length === 1, '넣는 중');
    $('[data-pool="more"]')!.click();
    const input = document.querySelector<HTMLInputElement>('input[type="file"][hidden]')!;
    Object.defineProperty(input, 'files', { value: [new File([bytes.남산 as BlobPart], '남산.skp')] });
    input.dispatchEvent(new Event('change'));
    await until(() => all('.pool-site').length === 2, '읽는 중');
    // C장의 판은 옆판 둘, 밑판, 윗판, 뒤판, 선반이다
    expect([all('.pool-site legend').map((x) => x.textContent), all('.pool-site > .hint').at(-1)!.textContent, a.doc === was[0], a.doc!.scene.meshes.length]).toEqual([['가 한강.skp', '나 남산.skp'], '앉힐 부품 6개', true, was[1]]);
    $('.pool .nest-go')!.click();
    await until(() => !!$('.pool .nest-sheets'), '앉히는 중');
    $('[data-pool="shop"]')!.click();
    await until(() => !!$('.shop-pieces'), '작업장을 여는 중');
    $('.shop-tab:nth-child(2)')!.click();
    for (const no of ['가-1', '나-1']) all('.shop-row').find((x) => x.querySelector('.shop-open b')!.textContent === no)!.querySelector<HTMLElement>('.shop-plus')!.click();
    $('.shop-close')!.click();
    const cut = async (): Promise<string[]> => {
      $('.plate-shop')!.click();
      await until(() => !!$('.shop'), '작업장을 여는 중');
      $('.shop-tab:nth-child(2)')!.click();
      const got = all('.shop-row').filter((x) => !x.querySelector('.shop-n')!.textContent!.startsWith('0')).map((x) => `${x.querySelector('.shop-open b')!.textContent} ${x.querySelector('.shop-n')!.textContent!.split(' ')[0]}`);
      $('.shop-close')!.click();
      return got;
    };
    expect(await cut()).toEqual(['1 1']);
    await open('남산');
    expect(await cut()).toEqual(['1 1']);
    // 문서를 바꿔 열어도 모음은 남고, 이 파일을 다시 넣으면 현장이 늘지 않는다
    $('.plate-pool')!.click();
    await until(() => all('.pool-site').length === 2, '펴는 중');
    $('[data-pool="mine"]')!.click();
    await until(() => $('.pool-said')!.textContent!.startsWith('남산: 이미 모은 파일'), '다시 넣는 중');
    expect([all('.pool-site').length, all('.pool-site > .hint').at(-1)!.textContent]).toEqual([2, '앉힐 부품 6개']);
    $('[data-pool="clear"]')!.click();
    $('.plate-pool')!.click();
  });
  it('610차: 살 것은 배치한 원판과 철물에서 바로 나오고, 다 자른 원판을 장부에서 뺄지 묻는다. 다시 연 파일에서는 또 묻지 않는다. 모은 현장의 도면은 그 파일의 도면과 같다', async () => {
    localStorage.clear();
    const bytes = suites([[B]], 0, '참나무') as BlobPart;
    const open = async (): Promise<void> => {
      void a.openFile(new File([bytes], '장부.skp'));
      await until(() => a.doc?.name === '장부.skp' && !a.busy && !!a.els.busy.hidden, '여는 중');
      a.plates();
      await until(() => !!$('.plate-stock') && !$('.plate-off')!.textContent!.includes('취소'), '찾는 중');
    };
    const buys = (): string[] => all('.stock-buy strong').map((x) => x.textContent!);
    const have = (): number[] => { const { i, m } = JSON.parse(localStorage.getItem('opencad-skp.stock')!) as { i: unknown[][]; m: [number, string, string, string, [number, number][], number][] }; return i.map(([id]) => m.reduce((n, x) => n + (x[5] ? 0 : x[4].reduce((k, [y, v]) => k + (y === id ? v : 0), 0)), 0)); };
    await open();
    // 모은 현장의 도면: 번호와 머리만 다르다
    const drawn = async (button: string): Promise<string> => {
      $(button)!.click();
      await until(() => !!$('.shop'), '작업장을 여는 중');
      $('.shop-tab:nth-child(2)')!.click();
      $('.shop-row .shop-open')!.click();
      const page = $('.shop-draw .draw-part')!.textContent!;
      $('.shop-close')!.click();
      return page.replace(/^(가-)?1 /, '');
    };
    const mine = await drawn('.plate-shop');
    $('.plate-pool')!.click();
    await until(() => !!$('[data-pool="mine"]'), '펴는 중');
    $('[data-pool="mine"]')!.click();
    await until(() => all('.pool-site').length === 1, '넣는 중');
    expect([mine.includes('× 18 mm'), await drawn('[data-pool="shop"]')]).toEqual([true, mine]);
    // 두 곳에서 세면 두 번 산다고 말한다
    $('.plate-stock')!.click();
    await until(() => !!$('[data-stock="site"]'), '펴는 중');
    expect($('.stock > .pool-ask')!.textContent).toContain('두 곳에서 세면');
    $('[data-pool="clear"]')!.click();
    $('.plate-pool')!.click();
    expect($('.stock > .pool-ask')).toBeNull();
    $('.plate-stock')!.click();
    $('.plate-stock')!.click();
    await until(() => !!$('[data-stock="site"]'), '펴는 중');
    expect([($('[data-stock="site"]') as HTMLInputElement).value, $('.stock .nest-left')!.textContent, document.activeElement === $('.plate-stock')]).toEqual(['장부', expect.stringMatching(/^원판: 아직/), true]);
    const before = buys().length;
    $('.plate-nest')!.click();
    ($('.nest-go') as HTMLButtonElement).click();
    await until(() => !!$('.nest-sheets'), '앉히는 중');
    const sheets = all('.nest-sheets > li').length;
    // 두께마다 한 줄이고, 더하면 배치한 장수다
    expect([$('.stock .nest-left'), buys().slice(0, buys().length - before).reduce((n, x) => n + Number(/(\d+)장/.exec(x)![1]), 0)]).toEqual([null, sheets]);
    $('[data-stock^="buy-board"]')!.click();
    $('[data-stock^="came-"]')!.click();
    const [bought] = have();
    $('.plate-stock')!.click();
    $('.plate-shop')!.click();
    await until(() => !!$('.shop'), '작업장을 여는 중');
    $('.shop-tab')!.click();
    for (let k = 0, n = document.querySelectorAll('.shop-piece').length; k < n; k++) document.querySelectorAll<HTMLElement>('.shop-piece')[k]!.click();
    $('.shop-close')!.click();
    await until(() => !!$('.pool-ask'), '묻는 중');
    expect($('.pool-ask li')!.textContent).toMatch(/^1번 원판 · 참나무 · 두께 \d+ mm · 2440 × 1220 mm · 장부에서 하나 뺌/);
    $('[data-stock="cut-yes"]')!.click();
    expect([have()[0], $('.pool-ask')]).toEqual([bought! - 1, null]);
    await open();
    $('.plate-stock')!.click();
    await until(() => !!$('[data-stock="site"]'), '펴는 중');
    expect([$('.stock .pool-ask'), have()[0]]).toEqual([null, bought! - 1]);
  });
  it('611차: 나란한 문 둘을 묶어 앉히면 배치도와 작업장, 이름표에 차례가 나오고, 다시 연 파일에도 묶음이 남는다', async () => {
    localStorage.clear();
    const door = (x: number): [string, V, V] => ['문', [x, -20, 2], [398, 18, 716]];
    const bytes = suites([[{ name: '장', boards: [...cabinet('장', 800, 720), door(1), door(401)] }]], 0, '참나무') as BlobPart;
    const open = async (): Promise<void> => {
      void a.openFile(new File([bytes], '무늬.skp'));
      await until(() => a.doc?.name === '무늬.skp' && !a.busy && !!a.els.busy.hidden, '여는 중');
      a.plates();
      await until(() => !!$('.plate-nest') && !$('.plate-off')!.textContent!.includes('취소'), '찾는 중');
    };
    const unfold = async (): Promise<void> => {
      $('.plate-nest')!.click();
      const box = $('.nest-match') as HTMLDetailsElement;
      if (!box.open) { box.open = true; box.dispatchEvent(new Event('toggle')); }
      await until(() => !!$('[data-match="head"]'), '문짝을 찾는 중');
    };
    await open();
    await unfold();
    expect($('[data-match="head"]')!.textContent).toBe('이을 만한 것 1묶음');
    $('[data-match="offer-0"]')!.click();
    ($('.nest-go') as HTMLButtonElement).click();
    await until(() => !!$('.nest-run'), '앉히는 중');
    $('.plate-shop')!.click();
    await until(() => !!$('.shop-pieces'), '작업장을 여는 중');
    const tags = (): string[] => [...new Set($('.shop')!.textContent!.match(/무늬 A \d\/\d/g) ?? [])].sort();
    expect(tags()).toEqual(['무늬 A 1/2', '무늬 A 2/2']);
    $('.shop-close')!.click();
    // 다시 연 파일: 배치하기 전에 묶음부터 있다
    await open();
    await until(() => !!$('.plate-nest'), '여는 중');
    await unfold();
    expect(all('.match-group legend').map((x) => x.textContent)).toEqual(['무늬 A · 부품 2개']);
  });
  it('599차: 재단 의뢰표를 펴면 초점은 단추에 남고, 가구를 나눈 것을 표에 적는다. 다시 찾아도 펴 둔 채다', async () => {
    localStorage.clear();
    void a.openFile(new File([suites([[A], [B, [600, 0, 0]]], 0, '참나무') as BlobPart], '의뢰.skp'));
    await until(() => a.doc?.name === '의뢰.skp' && !a.busy && !!a.els.busy.hidden, '여는 중');
    a.plates();
    await until(() => !!$('.plate-order'), '찾는 중');
    $('.plate-order')!.click();
    await until(() => !!$('.order-table'), '펴는 중');
    expect([$('.plate-order')!.getAttribute('aria-expanded'), document.activeElement === $('.plate-order')]).toEqual(['true', true]);
    const what = $('[data-order="what-1"]') as HTMLSelectElement;
    what.value = 'furn';
    what.dispatchEvent(new Event('change'));
    await until(() => all('.order-table tbody td:nth-child(2)').some((x) => /\d/.test(x.textContent!)), '가구를 나누는 중');
    const count = (): string => $('.order-sum')!.textContent!.split('부품 ')[1]!;
    expect($('.cmp-status[role="status"]')!.textContent).toContain(count());
    $('.plate-again')!.click();
    await until(() => !!$('.order-table') && !!$('.plate-order'), '다시 찾는 중');
    expect(($('[data-order="what-1"]') as HTMLSelectElement).value).toBe('furn');
  });
  it('603차: 조립 설명서를 펴면 가구의 단계가 그림과 함께 나오고, 다시 찾아도 펴 둔 채다. 작업장에서도 같은 단계를 본다', async () => {
    const titles = (): (string | null)[] => all('.step-card h4').map((x) => x.textContent);
    await until(() => !!$('.plate-steps'), '찾는 중');
    $('.plate-steps')!.click();
    await until(() => all('.step-pic svg').length > 0 && all('.step-pic svg').length === titles().length, '차례를 정하는 중');
    const first = titles();
    expect([$('.plate-steps')!.getAttribute('aria-expanded'), document.activeElement === $('[data-step="paper"]'), first[0]]).toEqual(['true', true, '1단계']);
    $('.plate-again')!.click();
    await until(() => titles().length === first.length && !!$('.plate-shop'), '다시 찾는 중');
    $('.plate-shop')!.click();
    await until(() => !!$('.shop'), '작업장을 여는 중');
    ([...document.querySelectorAll<HTMLElement>('.shop-tab')].at(-1)!).click();
    $('.shop-build')!.click();
    await until(() => !!$('.shop-step svg'), '차례를 정하는 중');
    expect(all('.shop-chip b').map((x) => x.textContent)).toHaveLength(first.length);
    $('.shop-close')!.click();
    $('.plate-steps')!.click();
    expect([$('.plate-steps')!.getAttribute('aria-expanded'), titles()]).toEqual(['false', []]);
  });
  it('601차: 작업장 화면은 단추로 열고, 표시한 파일을 다시 열면 남은 수부터 보인다. 3D에는 남은 것만 보이고, 네 언어에 한국어가 남지 않는다', async () => {
    const open = async (): Promise<void> => {
      a.plates();
      await until(() => !!$('.plate-shop') && !$('.plate-off')!.textContent!.includes('취소'), '찾는 중');
    };
    await open();
    $('.plate-shop')!.click();
    await until(() => !!$('.shop'), '작업장을 여는 중');
    const total = list().rows.reduce((n, r) => n + r.count, 0);
    $('.shop-tab:nth-child(2)')!.click();
    $('.shop-row .shop-plus')!.click();
    // 앱의 바로 가기 키는 뒤의 3D 보기에 가지 않는다
    const keys = vi.spyOn(a.viewer, 'fit');
    $('.shop-close')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    expect([$('.shop-stage small')!.textContent, keys.mock.calls.length, $('#app, .app')!.closest('[inert]') !== null]).toEqual([`${total - 1}개 남음`, 0, true]);
    keys.mockRestore();
    const back = location.pathname + location.search;
    let dispose: (() => void) | undefined;
    const plates = a.doc!.plates as unknown as { host: { show(): void }; shop: { regroup(): void } };
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        dispose = await installLocalization(document.body);
        for (const k of [1, 2, 3]) {
          plates.shop.regroup();
          $(`.shop-tab:nth-child(${k})`)!.click();
          if (k === 2) $('.shop-open')!.click();
          const left = (): string => bare([$('.shop')!, ...document.querySelectorAll('.shop [aria-label]')].map((x) => `${x.getAttribute('aria-label') ?? ''} ${x === $('.shop') ? x.textContent : ''}`).join(' '));
          await until(() => !/[가-힣]/.test(left()), `${lang} ${k}에 남은 한국어`);
        }
        dispose();
      }
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
      await installLocalization(document.body).then((f) => f());
    }
    $('.shop-close')!.click();
    expect([$('.shop'), $('#app, .app')!.closest('[inert]')]).toEqual([null, null]);
    // 3D에는 남은 것만
    const hid = (): number => a.doc!.scene.meshes.reduce((n, m) => n + a.viewer.hiddenRanges(m.id).reduce((s, x) => s + x.count, 0), 0);
    const was = hid();
    ($('.shop-hide') as HTMLInputElement).click();
    expect(hid() - was).toBe(12);
    ($('.shop-hide') as HTMLInputElement).click();
    expect(hid()).toBe(was);
    // 다시 찾아도(같은 파일) 조각을 받아 둔 채로 남은 수가 먼저 보인다
    $('.plate-again')!.click();
    await until(() => !!$('.shop-go'), '다시 찾는 중');
    expect($('.shop-go')!.closest('.cmp-list')!.querySelector('.nest-lots li')!.textContent).toBe(`자를 것 ${total - 1}개 남음 · 모두 ${total}개`);
  });
});
