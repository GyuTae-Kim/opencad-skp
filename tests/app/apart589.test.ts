// @vitest-environment jsdom
/**
 * 589차: 조립 그림(src/app/apartview.ts · apartmesh.ts · apartmarks.ts) — 실제 앱(실제 코어 뷰어 + 가짜 WebGL2)과 실제 해석 워커 모듈.
 * 590차: 같은 부품의 몇째까지 붙인 번호와, 가구 전체의 치수 도면(src/app/sizeview.ts)도 같은 앱에서 본다.
 * 591차: 이것들을 한 번에 인쇄하는 작업 묶음(src/app/packview.ts)도. 쪽을 나누는 셈은 tests/app/packlay591.test.ts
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
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/apartview'), import('../../src/app/sizeview'), import('../../src/app/packview')]) await m;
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
    expect(all('.pack-why').filter((x) => !x.hidden).map((x) => x.dataset.why)).toEqual(['nest', 'bars']);
    const pack = await print('.pack-go');
    const pages = [...pack.querySelectorAll<HTMLElement>(':scope > .pack-page')];
    const heads = pages.map((x) => x.querySelector('.pack-top b')!.textContent!);
    const { rows } = (a.doc!.plates as unknown as { list: PlateList }).list;
    const names = ['', '치수 도면 · ', '조립 그림 · ', '부품표 · ', ...rows.map(() => '가공 도면 · '), '가공 합계 · '];
    expect(heads).toEqual(names.map((x, i) => `${x}${i + 1} / ${names.length}`));
    expect([...pack.querySelectorAll('.print-cover tbody tr, .print-cover li')].map((x) => [...(x.children.length > 1 ? x.children : [x])].map((c) => c.textContent))).toEqual([['치수 도면', '2'], ['조립 그림', '3'], ['부품표', '4'], ['가공 도면', `5~${4 + rows.length}`], ['가공 합계', String(5 + rows.length)], ['원판 배치 · 원판에 앉히지 않음'], ['각재 자르기 · 각재를 자르는 셈을 하지 않음']]);
    expect([pages.every((x) => x.querySelector('.pack-top span')!.textContent!.startsWith('장.skp · ')), pack.querySelectorAll('style').length, $('.pack-frame'), $('.pack-said')!.textContent]).toEqual([true, 1, null, `모두 ${names.length}쪽원판 배치 · 원판에 앉히지 않음각재 자르기 · 각재를 자르는 셈을 하지 않음`]);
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
    for (const key of ['size', 'parts', 'draw', 'nest', 'bars', 'sums']) box(key).click();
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
    for (const key of ['size', 'apart', 'parts', 'draw', 'nest', 'bars', 'sums']) box(key).click();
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
