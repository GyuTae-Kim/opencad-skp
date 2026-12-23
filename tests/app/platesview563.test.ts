// @vitest-environment jsdom
/**
 * 563차: 「판 부품」 탭(src/app/platesview.ts). 셈은 tests/convert/plates563.test.ts.
 * (ㄱ) 실제 앱(실제 코어 뷰어 + 가짜 WebGL2)과 실제 해석 워커 모듈: 정보 탭에서 열고, 줄을 누르고, 3D에서 고르고, 범위를 바꾸고, 저장하고, 취소하고, 닫는다
 * (ㄴ) 줄의 글과 CSV
 * (ㄷ) 564차: 옆면 구멍의 글·CSV 칸·안내, 한 그룹 안의 떨어진 판과 그룹에 넣지 않은 판을 구간으로 강조하고 고른 면으로 그 줄을 찾는 것(셈은 plates564.test.ts)
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Viewer3d } from 'opencad-viewer3d';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';
import { plainText } from '../../src/app/filetext';
import { installLocalization, mixText } from '../../src/app/i18n';
import { boreTexts, plateDetails, platesCsv, type PlatesView } from '../../src/app/platesview';
import type { PlateBore, PlateRow } from '../../src/app/protocol';
import { nodeDefinition } from '../../src/app/tree';
import { DEFAULT_UNITS } from '../../src/app/units';
import { readDxf } from '../dxfread';
import { board, join, rect } from '../plateents';
import { vffOf, type Ents, type Model } from '../twowriters';

// ───────────────────────── 모형(mm로 적고 인치로 넣는다) ─────────────────────────

const inch = (mm: number): number => mm / 25.4;
const RING = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
const box = (w: number, d: number, h: number, mat?: number): Ents => {
  const [a, b, c] = [inch(w), inch(d), inch(h)];
  return { pts: [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, c], [a, 0, c], [a, b, c], [0, b, c]], faces: RING.map((l) => ({ loops: [l], ...(mat === undefined ? {} : { mat }) })) };
};
const T = (x: number, y: number, z: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, inch(x), inch(y), inch(z), 1];
/** 옆판 둘, 선반 하나, 서랍(안에 앞판·밑판), 다리 둘 */
const CABINET: Model = {
  materials: [{ name: '참나무', rgb: [190, 140, 90] }],
  layers: [{ name: 'Layer0' }, { name: '몸통' }],
  options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
  defs: [
    { name: '옆판', kind: 'component', ents: box(18, 560, 720, 0) },
    { name: '선반', kind: 'component', ents: box(564, 540, 18, 0) },
    { name: '다리', kind: 'component', ents: box(40, 40, 100) },
    { name: '앞판', kind: 'component', ents: box(540, 18, 140, 0) },
    { name: '밑판', kind: 'component', ents: box(520, 400, 9) },
    { name: '서랍', kind: 'group', ents: { insts: [{ kind: 'component', def: 3, m: T(0, 0, 0) }, { kind: 'component', def: 4, m: T(10, 18, 5) }] } },
  ],
  root: {
    insts: [
      { kind: 'group', def: 5, m: T(30, 20, 400), name: '서랍' },
      { kind: 'component', def: 0, m: T(0, 0, 0), layer: 1 },
      { kind: 'component', def: 0, m: T(582, 0, 0), layer: 1 },
      { kind: 'component', def: 1, m: T(18, 10, 350) },
      { kind: 'component', def: 2, m: T(0, 0, -100) },
      { kind: 'component', def: 2, m: T(500, 0, -100) },
    ],
  },
};

// ───────────────────────── 앱을 세우는 틀(compareview561과 같은 꼴) ─────────────────────────

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  for (const cb of due) cb(performance.now());
}
const until = (ok: () => boolean, what: string): Promise<void> =>
  vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );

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
  static all: FakeWorker[] = [];
  static hold = false;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  terminated = false;
  asked: string[] = [];
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    FakeWorker.all.push(this);
  }
  postMessage(data: { id?: number; type: string }): void {
    this.asked.push(data.type);
    if (typeof data.id === 'number') route.set(data.id, this);
    if (data.type === 'mesh' && FakeWorker.hold) return;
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
  els: { notice: HTMLElement; busy: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<boolean>;
  plates(): void;
  showInfoTab(): void;
  applySelection(sel: unknown, reveal: boolean): void;
}
let a: Inner;
const undo: (() => void)[] = [];
/** 저장한 파일: 이름과 내용 */
const saved: [string, Blob][] = [];
let lastBlob: Blob | null = null;

const view = (): PlatesView | undefined => a.doc?.plates;
const $ = (q: string): HTMLElement | null => document.querySelector<HTMLElement>(q);
const rows = (): string[] => [...document.querySelectorAll<HTMLElement>('.plate-row')].map((b) => [...b.children].map((x) => x.textContent).join(' | '));
const btn = (label: string): HTMLButtonElement => [...document.querySelectorAll<HTMLButtonElement>('#app button')].find((b) => b.textContent === label)!;
const file = (bytes: Uint8Array, name: string): File => new File([bytes as BlobPart], name);
async function open(bytes: Uint8Array, name: string): Promise<void> {
  void a.openFile(file(bytes, name));
  await until(() => a.doc?.name === name && !a.busy && !!a.els.busy.hidden, `${name} 여는 중`);
}
const found = (): Promise<void> => until(() => !!$('.plate-again'), '찾는 중');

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
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview')]) await m;
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('ResizeObserver', class { observe(): void {} unobserve(): void {} disconnect(): void {} });
  // 움직임 줄이기: 카메라가 곧바로 끝 자리로(그림 틀을 세지 않게)
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: media.includes('prefers-reduced-motion'), media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++frameId, cb);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
  const gls = new WeakMap<HTMLCanvasElement, unknown>();
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
    if (type !== 'webgl2') return type === '2d' ? fake2d() : null;
    if (!gls.has(this)) gls.set(this, new FakeGL(this));
    return gls.get(this);
  } as typeof getContext;
  undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.download && lastBlob) saved.push([this.download, lastBlob]);
  };
  undo.push(() => (HTMLAnchorElement.prototype.click = click));
  const make = URL.createObjectURL;
  const drop = URL.revokeObjectURL;
  URL.createObjectURL = (b) => ((lastBlob = b as Blob), 'blob:a.test/1');
  URL.revokeObjectURL = () => undefined;
  undo.push(() => ((URL.createObjectURL = make), (URL.revokeObjectURL = drop)));
  if (typeof Blob.prototype.arrayBuffer !== 'function') {
    Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
      return new Promise((ok, fail) => {
        const fr = new FileReader();
        fr.onload = () => ok(fr.result as ArrayBuffer);
        fr.onerror = () => fail(fr.error ?? new Error('Blob을 읽지 못함'));
        fr.readAsArrayBuffer(this);
      });
    };
    undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
  }
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await open(vffOf(CABINET), '장.skp');
}, 30_000);
afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
});
beforeEach(() => {
  FakeWorker.hold = false;
  view()?.stop();
});

describe('563차 판 부품 탭 — 실제 앱', () => {
  it('정보 탭의 단추로 열고, 줄을 누르면 그 부품을 모두 강조하고, 닫으면 없어진다', async () => {
    a.showInfoTab();
    btn('판 부품 목록…').click();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    expect($('.ptab.on')!.textContent).toBe('판 부품');
    expect($('.cmp-status')!.textContent).toBe('판 부품 4종, 모두 5개');
    expect(rows()).toEqual([
      '1 | 옆판 | 2개 | 720 × 560 × 18 mm · 재질 참나무 · 태그 몸통',
      '2 | 선반 | 1개 | 564 × 540 × 18 mm · 재질 참나무',
      '3 | 앞판 | 1개 | 540 × 140 × 18 mm · 재질 참나무',
      '4 | 밑판 | 1개 | 520 × 400 × 9 mm',
      '막대나 덩어리 | 2개',
    ]);
    const lit = vi.spyOn(a.viewer, 'highlight');
    const parts = vi.spyOn(a.viewer, 'highlightRanges');
    const camera = JSON.stringify(a.viewer.getCamera());
    try {
      const press = (k: number): string[] => {
        lit.mockClear();
        parts.mockClear();
        document.querySelectorAll<HTMLButtonElement>('.plate-row')[k]!.click();
        const [i, r] = [lit.mock.lastCall![0] ?? [], parts.mock.lastCall![0] ?? new Map()];
        return [...i, ...(r as Map<string, unknown>).keys()];
      };
      // 둘 놓인 옆판: 두 부품의 항목이 모두
      const both = press(0);
      const nodes = [...document.querySelectorAll('.plate-row')].findIndex((b) => b.hasAttribute('aria-current'));
      expect([nodes, a.doc!.selection]).toEqual([0, null]);
      expect(both.length).toBeGreaterThanOrEqual(2);
      // 하나뿐인 선반은 그대로 고른 것이 된다
      press(1);
      expect(a.doc!.selection).not.toBeNull();
      expect(rows()[[...document.querySelectorAll('.plate-row')].findIndex((b) => b.hasAttribute('aria-current'))]).toContain('선반');
      // 판이 아닌 것도 눌러 어디인지 본다
      expect(press(4).length).toBeGreaterThanOrEqual(1);
      expect(a.doc!.selection).toBeNull();
      expect(JSON.stringify(a.viewer.getCamera())).toBe(camera);
      // 고른 것을 놓으면 표시도 없다
      a.applySelection(null, false);
      expect($('.plate-row[aria-current]')).toBeNull();
      // 3D에서 고르면 그 줄
      const n = a.doc!.tree!.names.findIndex((_, k) => nodeDefinition(a.doc!.tree!, k) === '옆판');
      a.applySelection({ kind: 'node', index: n }, false);
      expect(rows()[[...document.querySelectorAll('.plate-row')].findIndex((b) => b.hasAttribute('aria-current'))]).toContain('옆판');
    } finally {
      lit.mockRestore();
      parts.mockRestore();
    }
    btn('목록 닫기').click();
    expect([view(), $('.ptab.on')!.textContent, $('.plate-row')]).toEqual([undefined, '정보', null]);
  });
  it('DXF와 CSV로 저장한다', async () => {
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    saved.length = 0;
    btn('DXF 저장').click();
    btn('CSV 받기').click();
    expect(saved.map(([n]) => n)).toEqual(['장-panels.dxf', '장-panels.csv']);
    const texts = await Promise.all(saved.map(async ([, b]) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await b.arrayBuffer())));
    const dxf = readDxf(texts[0]!);
    expect(dxf.rings.filter((r) => r.layer === 'OUTLINE').map((r) => Math.round(r.area)).sort((x, y) => x - y)).toEqual([75600, 208000, 304560, 403200]);
    expect(dxf.texts.map((t) => t.text).slice(0, 2)).toEqual(['1. 옆판', '2개 · 두께 18 mm']);
    expect(texts[1]!.split('\r\n').slice(0, 2)).toEqual([
      '\ufeff"번호","이름","개수","길이","폭","두께","단위","재질","옆면 재질","태그","관통 구멍","홈 깊이","비고"',
      '1,"옆판",2,720,560,18,"mm","참나무","","몸통",0,"",""',
    ]);
    expect($('.plate-said')!.textContent).toBe('장-panels.csv');
  });
  it('고른 것만 찾고, 고른 것이 없으면 알린다', async () => {
    a.applySelection(null, false);
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    const radio = (label: string): HTMLInputElement => [...document.querySelectorAll('label')].find((l) => l.textContent === label)!.querySelector('input')!;
    radio('고른 것만').click();
    expect($('.cmp-status[role="alert"]')!.textContent).toBe('고른 것이 없습니다. 3D 보기나 구성 탭에서 고른 뒤 다시 누르세요.');
    // 서랍(안에 앞판과 밑판)
    a.applySelection({ kind: 'node', index: a.doc!.tree!.names.indexOf('서랍') }, false);
    btn('다시 찾기').click();
    await found();
    expect(rows().map((r) => r.split(' | ')[1])).toEqual(['앞판', '밑판']);
    // 다각형 칸을 바꿔 다시 찾아도 범위는 그대로
    a.applySelection(null, false);
    radio('원처럼 그려진 다각형을 원·호로').click();
    await found();
    expect(rows()).toHaveLength(2);
  });
  it('취소하면 워커를 끝내고, 다른 문서를 열면 놓는다', async () => {
    FakeWorker.hold = true;
    a.plates();
    await until(() => !!$('.plate-off') && !!$('progress'), '찾는 중');
    const w = FakeWorker.all.at(-1)!;
    expect(w.asked).toEqual(['mesh']);
    expect($('.plate-off')!.textContent).toBe('취소');
    $('.plate-off')!.click();
    expect([w.terminated, view()]).toEqual([true, undefined]);
    a.plates();
    await until(() => FakeWorker.all.at(-1) !== w && FakeWorker.all.at(-1)!.asked.includes('mesh'), '다시 찾는 중');
    const again = FakeWorker.all.at(-1)!;
    FakeWorker.hold = false;
    await open(vffOf(CABINET), '둘째.skp');
    expect([again.terminated, view(), document.querySelectorAll('.ptab')]).toEqual([true, undefined, expect.objectContaining({ length: 4 })]);
  });
});

describe('564차 떨어진 판과 옆면 구멍 — 실제 앱', () => {
  const A = board(rect(500, 300), 18, [{ edge: 3, at: 100, z: 9, r: 4, depth: 30 }, { edge: 3, at: 250, z: 9, r: 4, depth: 30 }]);
  const B = board(rect(200, 100), 18, []);
  const LOOSE: Model = {
    options: CABINET.options!,
    defs: [{ name: '책장', kind: 'component', ents: join([A, [0, 0, 0]], [B, [0, 500, 0]]) }],
    root: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0) }], ...A, pts: A.pts!.map(([x, y, z]) => [x, y + inch(1000), z]) },
  };
  it('그룹이 하나도 없는 모형도 단추로 열어 찾는다. 그룹이 너무 많아 나무가 없는 모형에는 단추가 없다', async () => {
    await open(vffOf({ options: CABINET.options!, defs: [], root: { ...join([A, [0, 0, 0]], [B, [0, 500, 0]]) } }), '한장.skp');
    expect(a.doc!.tree).toBeNull();
    a.showInfoTab();
    btn('판 부품 목록…').click();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    expect($('.cmp-status')!.textContent).toBe('판 부품 2종, 모두 2개');
    expect(rows().map((r) => r.split(' · ')[0])).toEqual(['1 | 모형에 바로 놓인 형상 | 1개 | 500 × 300 × 18 mm', '2 | 모형에 바로 놓인 형상 | 1개 | 200 × 100 × 18 mm']);
    const parts = vi.spyOn(a.viewer, 'highlightRanges');
    try {
      document.querySelectorAll<HTMLButtonElement>('.plate-row')[1]!.click();
      expect([...(parts.mock.lastCall![0] as Map<string, { count: number }[]>).values()].flat().reduce((n, r) => n + r.count, 0)).toBe(12);
    } finally {
      parts.mockRestore();
    }
    view()!.stop();
    a.doc!.outlineSkipped = 600_000;
    a.showInfoTab();
    expect(btn('판 부품 목록…')).toBeUndefined();
  });
  it('줄마다 제 판의 삼각형만 강조하고, 3D에서 고른 면으로 그 줄을 찾는다', async () => {
    await open(vffOf(LOOSE), '책장.skp');
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    expect($('.cmp-status')!.textContent).toBe('판 부품 2종, 모두 3개');
    expect(rows()).toEqual([
      '1 | 모형에 바로 놓인 형상, 책장 | 2개 | 500 × 300 × 18 mm · 왼쪽 변 구멍 2개: 지름 8, 깊이 30, 앞면에서 9, 아래 끝에서 50, 200 mm',
      '2 | 책장 | 1개 | 200 × 100 × 18 mm',
    ]);
    const hints = (): string[] => [...document.querySelectorAll('.cmp-list .hint')].map((x) => x.textContent!);
    expect(hints().some((x) => x.startsWith('옆면 구멍의 변과 끝은'))).toBe(true);
    const lit = vi.spyOn(a.viewer, 'highlight');
    const parts = vi.spyOn(a.viewer, 'highlightRanges');
    try {
      const press = (k: number): Map<string, { start: number; count: number }[]> => {
        document.querySelectorAll<HTMLButtonElement>('.plate-row')[k]!.click();
        expect(lit.mock.lastCall![0]).toBeNull();
        return parts.mock.lastCall![0] as Map<string, { start: number; count: number }[]>;
      };
      /** 강조한 삼각형들의 Y 자리(mm, 20 단위로) */
      const ys = (m: Map<string, { start: number; count: number }[]>): number[] => {
        const out = new Set<number>();
        for (const [id, l] of m) {
          const g = a.doc!.scene.meshes.find((x) => x.id === id)!;
          for (const { start, count } of l) for (let j = 3 * start; j < 3 * (start + count); j++) out.add(Math.round(((g.positions[3 * (g.indices ? g.indices[j]! : j) + 1]! + (g.origin?.[1] ?? 0)) * (a.doc!.scene.units === 'inch' ? 25.4 : 1)) / 100) * 100);
        }
        return [...out].sort((x, y) => x - y);
      };
      expect(ys(press(0))).toEqual([0, 100, 200, 300, 1000, 1100, 1200, 1300]);
      const one = press(1);
      expect(ys(one)).toEqual([500, 600]);
      expect(a.doc!.selection).toBeNull();
      const now = (): number => [...document.querySelectorAll('.plate-row')].findIndex((b) => b.hasAttribute('aria-current'));
      expect(now()).toBe(1);
      // 여러 줄에 걸친 그룹을 고르면 어느 줄인지 알 수 없어 표시하지 않고, 면을 고르면 그 면이 든 줄
      a.applySelection({ kind: 'node', index: a.doc!.tree!.names.findIndex((_, k) => nodeDefinition(a.doc!.tree!, k) === '책장') }, false);
      expect(now()).toBe(-1);
      const [id, [run]] = [...one][0]! as [string, [{ start: number; count: number }]];
      a.applySelection({ kind: 'face', item: a.doc!.scene.meshes.findIndex((m) => m.id === id), start: run.start, count: 1 }, false);
      expect(now()).toBe(1);
    } finally {
      lit.mockRestore();
      parts.mockRestore();
    }
    saved.length = 0;
    btn('CSV 받기').click();
    btn('DXF 저장').click();
    const texts = await Promise.all(saved.map(async ([, b]) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await b.arrayBuffer())));
    expect(texts[0]!.split('\r\n').slice(0, 3)).toEqual([
      '\ufeff"번호","이름","개수","길이","폭","두께","단위","재질","옆면 재질","태그","관통 구멍","홈 깊이","비고","옆면 구멍"',
      '1,"모형에 바로 놓인 형상 / 책장",2,500,300,18,"mm","","","Layer0",0,"","","왼쪽 변 구멍 2개: 지름 8, 깊이 30, 앞면에서 9, 아래 끝에서 50 / 200 mm"',
      '2,"책장",1,200,100,18,"mm","","","Layer0",0,"","",""',
    ]);
    expect(readDxf(texts[1]!).layers).toContain('SIDE_9');
  });
  it('옆면 구멍의 글: 변과 크기가 같은 것끼리, 짧은 변은 길이와 함께, 많으면 줄인다', () => {
    const at = (o: Partial<PlateBore>): PlateBore => ({ side: 0, edge: 300, at: 50, z: 9, d: 8, depth: 30, ...o });
    const n = (v: number): string => String(+v.toFixed(1));
    const say = (l: PlateBore[]): string[] => boreTexts({ size: [500, 300, 18] }, l, n, 'mm').map(plainText);
    expect(say([at({}), at({ at: 250.04 }), at({ side: 1, edge: 200, d: 5 }), at({ side: 2, edge: 500 }), at({ side: 3, edge: 500, depth: 300, through: true }), at({ side: 4, edge: 141.42 })])).toEqual([
      '왼쪽 변 구멍 2개: 지름 8, 깊이 30, 앞면에서 9, 아래 끝에서 50, 250 mm',
      '오른쪽 변(길이 200) 구멍 1개: 지름 5, 깊이 30, 앞면에서 9, 아래 끝에서 50 mm',
      '위쪽 변 구멍 1개: 지름 8, 깊이 30, 앞면에서 9, 왼쪽 끝에서 50 mm',
      '아래쪽 변 구멍 1개: 지름 8, 깊이 300(관통), 앞면에서 9, 왼쪽 끝에서 50 mm',
      '비스듬한 변(길이 141.4) 구멍 1개: 지름 8, 깊이 30, 앞면에서 9, 왼쪽 끝에서 50 mm',
    ]);
    const many: PlateRow = { names: ['가'], count: 1, size: [500, 300, 18], mats: [], edges: [], tags: [], nodes: [1], holes: 0, depths: [], bores: Array.from({ length: 8 }, (_, k) => at({ d: 5 + k })), side: true };
    expect(plateDetails(many, DEFAULT_UNITS).map(plainText).slice(6)).toEqual(['왼쪽 변 구멍 1개: 지름 10, 깊이 30, 앞면에서 9, 아래 끝에서 50 mm', '옆면 구멍 2갈래 더', '그 밖에 옆면에 구멍이나 홈이 더 있음(윤곽에 없음)']);
    expect(platesCsv({ rows: [many] }, DEFAULT_UNITS, 'de').split('\r\n')[1]!.match(/지름/g)).toHaveLength(8);
  });
});

describe('564차 옆면 구멍의 글 — 네 언어', () => {
  // 짧은 변의 길이와 관통은 틀 안에 끼우는 조각이라, 먼저 옮기지 않으면 다른 언어에서 한국어로 남는다
  it.each([
    ['en', 'Right edge (length 200), holes: 1 – diameter 8, depth 300 (through), 9 from front face, from bottom end: 50 mm'],
    ['de', 'Rechte Kante (Länge 200), Bohrungen: 1 – Durchmesser 8, Tiefe 300 (durchgehend), 9 ab Vorderseite, ab unterem Ende: 50 mm'],
    ['ja', '右の辺（長さ 200）の穴 1個: 直径 8、深さ 300（貫通）、表面から 9、下端から 50 mm'],
    ['zh-CN', '右边（长 200）孔 1 个：直径 8，深 300（贯通），距正面 9，距下端 50 mm'],
  ])('%s', async (code, first) => {
    const was = location.pathname + location.search;
    const root = document.body.appendChild(document.createElement('div'));
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const bores: PlateBore[] = [0, 1, 2, 3, 4].flatMap((side) => [200, 300, 500].flatMap((edge) => [true, false].map((through) => ({ side, edge, at: 50, z: 9, d: 8, depth: 300, ...(through ? { through } : {}) }) as PlateBore)));
      const said = boreTexts({ size: [500, 300, 18] }, bores, String, 'mm').map(mixText);
      expect(said).toHaveLength(30);
      expect(said.filter((x) => /[가-힣]/.test(x))).toEqual([]);
      expect(said[6]).toBe(first);
    } finally {
      dispose?.();
      root.remove();
      history.replaceState(null, '', was);
    }
  });
});

describe('563차 판 부품의 글', () => {
  const r: PlateRow = { names: ['가', '=나', '다', '라', '마'], count: 5, size: [720.25, 560, 18.1], mats: ['참나무'], edges: ['기본 재질'], tags: ['Layer0'], nodes: [1, 2, 3, 4, 5], holes: 2, depths: [8, 12.7], side: true, slope: true, twin: 3 };
  it('줄의 세부', () => {
    expect(plateDetails(r, DEFAULT_UNITS).map(plainText)).toEqual(['720.3 × 560 × 18.1 mm', '재질 참나무', '옆면 재질 기본 재질', '구멍 2개', '홈 깊이 8, 12.7 mm', '4번과 거울 모양', '옆면에 구멍이나 홈이 있음(윤곽에 없음)', '옆면이 비스듬함(가장 바깥이 윤곽)']);
  });
  it('CSV: 독일어는 소수점 쉼표와 `;`, 수식으로 읽힐 이름은 막는다', () => {
    const line = (lang: string, names = r.names): string => platesCsv({ rows: [{ ...r, names }] }, { ...DEFAULT_UNITS, lengthUnit: 'cm' }, lang).split('\r\n')[1]!;
    expect(line('de', ['=나'])).toMatch(/^1;"'=나";5;72,025;56;1,81;"cm";/);
    expect(line('ko')).toContain('"가 / =나 / 다 / 라 / 마",5,72.025,56,1.81,"cm"');
    expect(line('ko')).toContain('"0.8 / 1.27"');
  });
});
