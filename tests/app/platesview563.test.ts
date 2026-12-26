// @vitest-environment jsdom
/**
 * 563차: 「판 부품」 탭(src/app/platesview.ts). 셈은 tests/convert/plates563.test.ts.
 * (ㄱ) 실제 앱(실제 코어 뷰어 + 가짜 WebGL2)과 실제 해석 워커 모듈: 정보 탭에서 열고, 줄을 누르고, 3D에서 고르고, 범위를 바꾸고, 저장하고, 취소하고, 닫는다
 * (ㄴ) 줄의 글과 CSV
 * (ㄷ) 564차: 옆면 구멍의 글·CSV 칸·안내, 한 그룹 안의 떨어진 판과 그룹에 넣지 않은 판을 구간으로 강조하고 고른 면으로 그 줄을 찾는 것(셈은 plates564.test.ts)
 * (ㄹ) 565차: 「원판에 앉히기」(src/app/nestview.ts) — 배치의 셈과 DXF는 tests/convert/nest565.test.ts
 * (ㅂ) 568차: 속이 막힌 빈 데의 벽은 부품으로 세지 않고 따로 알린다(셈은 shells568.test.ts), 부품마다 90° 돌리기(셈은 nest568.test.ts)
 * (ㅅ) 572차: 앞 판의 부품과 견주기(src/app/versusview.ts) — 글과 CSV는 versusview572.test.ts, 셈은 tests/convert/versus572.test.ts
 * (ㅇ) 574차: 엣지로 셀 옆면 재질 고르기(src/app/edgeview.ts)와 비치는 강조 — 글·CSV·DXF는 edges574.test.ts, 셈은 tests/convert/rims574.test.ts
 * (ㅁ) 566차: 옆면 홈의 글·CSV 칸·안내(셈은 slots566.test.ts), 묶음마다 다른 원판(셈은 nest566.test.ts)과 쓴 값 기억하기(neststore566.test.ts)
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Viewer3d } from 'opencad-viewer3d';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';
import { plainText } from '../../src/app/filetext';
import { installLocalization, mixText } from '../../src/app/i18n';
import { resetEdges } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { resetLabels } from '../../src/app/labelview';
import { nestCsv, NestView, sheetSvg } from '../../src/app/nestview';
import { KEEP_KEY } from '../../src/app/keepkey';
import { NEST_KEY } from '../../src/app/neststore';
import { boreTexts, carveTexts, plateDetails, platesCsv, slotTexts, type PlatesView } from '../../src/app/platesview';
import type { PlateBore, PlateCarve, PlateRow, PlateSlot } from '../../src/app/protocol';
import { nodeDefinition } from '../../src/app/tree';
import { DEFAULT_UNITS } from '../../src/app/units';
import { readDxf } from '../dxfread';
import { drilled, scene } from '../mateents';
import { carving, drill, sunk, vee } from '../carveents';
import { board, carved, domino, halfslot, join, rect } from '../plateents';
import { panelEnts } from '../riments';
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
  // 배치에 쓴 값은 기억된다(566차). 파일마다의 것도(593차), 저장하거나 인쇄한 부품 번호도(594차)
  localStorage.removeItem(NEST_KEY);
  localStorage.removeItem(KEEP_KEY);
});

describe('563차 판 부품 탭 — 실제 앱', () => {
  it('정보 탭의 단추로 열고, 줄을 누르면 그 부품을 모두 강조하고, 닫으면 없어진다', async () => {
    a.showInfoTab();
    btn('판 부품 목록…').click();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    expect($('.ptab.on')!.textContent).toBe('판 부품');
    expect($('.cmp-status')!.textContent).toBe('판 부품 4종, 모두 5개 · 각재 1종, 모두 2개');
    expect(rows()).toEqual([
      '1 | 옆판 | 2개 | 720 × 560 × 18 mm · 재질 참나무 · 태그 몸통',
      '2 | 선반 | 1개 | 564 × 540 × 18 mm · 재질 참나무',
      '3 | 앞판 | 1개 | 540 × 140 × 18 mm · 재질 참나무',
      '4 | 밑판 | 1개 | 520 × 400 × 9 mm',
      '5 | 다리 | 2개 | 100 × 40 × 40 mm',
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
      // 각재도 눌러 어디인지 본다(579차 앞에는 판이 아닌 것의 줄이었다)
      const faces = (): string[] => [...document.querySelectorAll('.bar-faces text')].map((x) => x.textContent!);
      expect(faces()).toEqual([]);
      expect(press(4).length).toBeGreaterThanOrEqual(1);
      expect(faces()).toEqual(['앞쪽 면', '위쪽 면', '왼쪽 끝면']);
      expect(a.doc!.selection).toBeNull();
      expect(JSON.stringify(a.viewer.getCamera())).toBe(camera);
      // 고른 것을 놓으면 표시도 없다
      a.applySelection(null, false);
      expect([$('.plate-row[aria-current]'), faces()]).toEqual([null, []]);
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
    expect(dxf.rings.filter((r) => r.layer === 'OUTLINE').map((r) => Math.round(r.area)).sort((x, y) => x - y)).toEqual([4000, 75600, 208000, 304560, 403200]);
    expect(dxf.texts.map((t) => t.text).slice(0, 2)).toEqual(['1. 옆판', '2개 · 두께 18 mm']);
    // 579차: 각재는 판 뒤에, 두께 대신 단면으로
    expect(dxf.texts.map((t) => t.text).slice(-2)).toEqual(['5. 다리', '2개 · 단면 40 × 40 mm']);
    expect(texts[1]!.split('\r\n').slice(0, 2)).toEqual([
      '\ufeff"번호","이름","개수","길이","폭","두께","단위","재질","옆면 재질","태그","관통 구멍","홈 깊이","비고"',
      '1,"옆판",2,720,560,18,"mm","참나무","","몸통",0,"",""',
    ]);
    expect($('.plate-said')!.textContent).toBe('장-panels.csv');
  });
  it('579차: 「각재 자르기」를 펴면 첫 칸에 초점이 가고, 셈하고, 접으면 없어진다', async () => {
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    const cut = $('.plate-bars')!;
    expect([cut.textContent, cut.getAttribute('aria-expanded')]).toEqual(['각재 자르기', 'false']);
    cut.click();
    expect([$('.plate-bars')!.getAttribute('aria-expanded'), document.activeElement === $('[data-bar="length"]')]).toEqual(['true', true]);
    $('.bar-go')!.click();
    // 다리 100 mm 둘
    expect([$('.bar-sum')!.textContent, document.activeElement === $('.bar-go')]).toEqual(['원재 1개에서 각재 2개', true]);
    saved.length = 0;
    $('.bar-csv')!.click();
    expect([saved.map(([n]) => n), $('.nest-said')!.textContent]).toEqual([['장-bars.csv'], '장-bars.csv']);
    $('.plate-bars')!.click();
    expect([$('.plate-bars')!.getAttribute('aria-expanded'), $('.bar-form')]).toEqual(['false', null]);
  });
  it('586차: 「가공 합계」를 펴면 보이는 부품의 합계가 나오고, 접으면 없어진다. 초점은 단추에 남는다', async () => {
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    const open = (): [string | null, boolean, number] => [$('.plate-sums')!.getAttribute('aria-expanded'), document.activeElement === $('.plate-sums'), document.querySelectorAll('.sums').length];
    expect(open().slice(0, 1)).toEqual(['false']);
    $('.plate-sums')!.click();
    expect(open()).toEqual(['true', true, 1]);
    const parts = rows().reduce((n, r) => n + Number(/(\d+)개/.exec(r)![1]), 0);
    expect($('.sums .cmp-status')!.textContent).toContain(`${parts}개의 가공을 더했습니다.`);
    $('.plate-sums')!.click();
    expect(open()).toEqual(['false', true, 0]);
  });
  it('587차: 가공 합계의 줄을 누르면 3D 보기에서 그 부품들을 강조하고, 다시 누르거나 합계를 접으면 푼다', async () => {
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    $('.plate-sums')!.click();
    const sums = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>('button.sum-row')];
    const contour = (): HTMLButtonElement => sums().find((b) => b.textContent!.startsWith('바깥 윤곽'))!;
    const [ids, runs] = [vi.spyOn(a.viewer, 'highlight'), vi.spyOn(a.viewer, 'highlightRanges')];
    /** 강조한 것이 있나, 눌린 줄의 수, 표시한 부품 줄의 수 */
    const state = (): [boolean, number, number] => [!!ids.mock.lastCall![0]?.length || !!runs.mock.lastCall![0]?.size, sums().filter((b) => b.getAttribute('aria-pressed') === 'true').length, document.querySelectorAll('.plate-row[aria-current]').length];
    try {
      contour().focus();
      contour().click();
      expect([state(), document.activeElement === contour()]).toEqual([[true, 1, 0], true]);
      contour().click();
      expect(state()).toEqual([false, 0, 0]);
      // 부품 줄을 누르면 합계의 줄은 풀린다. 거꾸로도
      contour().click();
      document.querySelector<HTMLElement>('.plate-row')!.click();
      expect(state()).toEqual([true, 0, 1]);
      contour().click();
      expect(state()).toEqual([true, 1, 0]);
      // 3D 보기에서 다른 것을 고르면
      a.applySelection({ kind: 'node', index: a.doc!.tree!.names.indexOf('서랍') }, false);
      expect(state().slice(1, 2)).toEqual([0]);
      contour().click();
      $('.plate-sums')!.click();
      expect(state()).toEqual([false, 0, 0]);
      // 목록을 닫을 때도
      $('.plate-sums')!.click();
      contour().click();
      btn('목록 닫기').click();
      expect(state()).toEqual([false, 0, 0]);
    } finally {
      ids.mockRestore();
      runs.mockRestore();
    }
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

describe('572차 앞 판의 부품과 견주기 — 실제 앱', () => {
  // 앞 판: 선반이 짧고, 옆판이 하나뿐이고, 칸막이가 있다. 인치 파일이다
  const OLD: Model = {
    ...CABINET,
    options: [['UnitsOptions', [['LengthUnit', { i32: 0 }]]]],
    defs: [...CABINET.defs!.map((d) => (d.name === '선반' ? { ...d, ents: box(500, 540, 18, 0) } : d)), { name: '칸막이', kind: 'component', ents: box(300, 18, 200, 0) }],
    root: { insts: [...CABINET.root!.insts!.filter((_, i) => i !== 2), { kind: 'component', def: 6, m: T(100, 200, 500) }] },
  };
  const choose = (bytes: Uint8Array, name: string): void => {
    $('.plate-versus')!.click();
    const input = document.querySelector<HTMLInputElement>('input[type="file"][hidden]')!;
    Object.defineProperty(input, 'files', { value: [file(bytes, name)] });
    input.dispatchEvent(new Event('change'));
  };
  const said = (): string[] => [...document.querySelectorAll<HTMLElement>('.ver-row')].map((b) => [...b.children].slice(0, 3).map((x) => x.textContent).join(' | '));
  const listed = async (): Promise<void> => {
    a.applySelection(null, false);
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
  };
  it('앞 판을 고르면 견준 줄이 나오고, 줄을 누르면 지금 부품을 강조하고 앞 판의 부품을 점선으로 그린다', async () => {
    await listed();
    choose(vffOf(OLD), '앞.skp');
    expect([$('.ver-file')!.textContent, !!$('.ver-bar')]).toEqual(['앞 판: 앞.skp', true]);
    await until(() => !!$('.ver-row'), '견주는 중');
    expect([...document.querySelectorAll('.ver-sum li')].map((x) => x.textContent)).toEqual(['다시 자를 부품: 1종, 모두 1개', '없어진 부품: 1종, 모두 1개', '개수만 다른 부품: 1종, 모두 1 → 2개', '그대로인 부품: 3종, 모두 4개']);
    expect(said()).toEqual(['2 → 2 | 선반 | 1개', '4 → | 칸막이 | 1개', '1 → 1 | 옆판 | 1 → 2개', '3 → 3 | 앞판 | 1개', '5 → 4 | 밑판 | 1개', '6 → 5 | 다리 | 2개']);
    expect($('.ver-row small')!.textContent).toBe('540 × 500 × 18 → 564 × 540 × 18 mm · 이름과 자리로 짝을 지음');
    const [lit, seg] = [vi.spyOn(a.viewer, 'highlight'), vi.spyOn(a.viewer, 'setHighlightSegments')];
    const camera = JSON.stringify(a.viewer.getCamera());
    try {
      const press = (k: number): [boolean, boolean] => {
        document.querySelectorAll<HTMLElement>('.ver-row')[k]!.click();
        const [p, o] = seg.mock.lastCall!;
        return [!!lit.mock.lastCall![0]?.length, !!p?.length && o!.color?.[0] === 0.92];
      };
      const now = (): string => [...document.querySelectorAll<HTMLElement>('[aria-current]')].filter((x) => x.matches('.ver-row, .plate-row')).map((x) => x.className.split(' ')[1]).join();
      expect(press(0)).toEqual([true, true]);
      // 없어진 것은 지금 문서에 없으므로 선만
      expect([press(1), a.doc!.selection]).toEqual([[false, true], null]);
      expect(press(3)).toEqual([true, false]);
      expect([now(), JSON.stringify(a.viewer.getCamera())]).toEqual(['ver-row', camera]);
      // 부품 목록의 줄을 누르거나 고른 것을 놓으면 점선도 표시도 걷힌다
      press(1);
      document.querySelector<HTMLElement>('.plate-row')!.click();
      expect([now(), !!seg.mock.lastCall![0]?.length && seg.mock.lastCall![1]!.color?.[0] === 0.92]).toEqual(['plate-row', false]);
      press(1);
      a.applySelection(null, false);
      expect([now(), seg.mock.lastCall![0]]).toEqual(['', null]);
      press(1);
      btn('견준 것 닫기').click();
      expect([$('.ver-row'), seg.mock.lastCall![0], document.activeElement!.className, rows().length]).toEqual([null, null, 'mini-btn plate-versus', 5]);
    } finally {
      lit.mockRestore();
      seg.mockRestore();
    }
  });
  it('580차: 크기가 바뀐 부품에서 옮기는 것을 잊은 구멍은 줄에 「살필 것」이 붙고, 줄을 누르면 그 거리를 치수선으로 그었다가 걷는다', async () => {
    const holes = (w: number, l: number[]): Model => scene([['측판', drilled([w, 400, 18], l.map((x) => ({ on: 'z+', at: [x, 37], r: 2.5, depth: 13 }))), [0, 0, 0]], ['선반', drilled([500, 300, 18]), [0, 0, 300]]]);
    await open(vffOf(holes(650, [37, 563])), '늘림.skp');
    await listed();
    choose(vffOf(holes(600, [37, 563])), '앞.skp');
    await until(() => !!$('.ver-row'), '견주는 중');
    expect([...document.querySelectorAll('.ver-row')].map((b) => [...b.children].slice(1, -1).map((x) => x.textContent))).toEqual([['측판', '살필 것', '1개'], ['선반', '1개']]);
    const marks = (): string[] => [...document.querySelectorAll('.ver-marks text')].map((x) => x.textContent!);
    const press = (k: number): string[] => (document.querySelectorAll<HTMLElement>('.ver-row')[k]!.click(), marks());
    const said = ['오른쪽 끝에서의 거리 37 → 87 mm'];
    expect([marks(), press(0), press(1), press(0)]).toEqual([[], said, [], said]);
    a.applySelection(null, false);
    expect(marks()).toEqual([]);
    expect(press(0)).toEqual(said);
    btn('견준 것 닫기').click();
    expect(marks()).toEqual([]);
    await open(vffOf(CABINET), '장.skp');
  });
  it('578차: 다시 자를 부품만 원판에 앉히고 이름표를 만든다. 번호는 지금 목록의 것이고, 견준 것을 닫으면 모든 부품으로 돌아간다', async () => {
    await listed();
    choose(vffOf(OLD), '앞.skp');
    await until(() => !!$('.ver-row'), '견주는 중');
    expect([[...document.querySelectorAll('.recut .prow')].map((x) => x.textContent), $('.nest')]).toEqual([['다시 자를 부품1개', '개수가 늘어난 만큼1개'], null]);
    btn('고른 부품만 원판에 앉히기').click();
    expect([btn('원판에 앉히기').getAttribute('aria-expanded'), (document.activeElement as HTMLElement).dataset.nest]).toEqual(['true', 'length']);
    btn('이름표 인쇄').click();
    expect([$('.label-sum')!.textContent, $('.label-show .label-no')!.textContent]).toEqual(['이름표 2장 · 종이 1장', '1 2/2']);
    $('.nest-go')!.click();
    await until(() => !!$('.nest-dxf'), '앉히는 중');
    // 옆판은 둘 가운데 새로 놓인 하나, 선반은 길어진 것
    expect([...document.querySelectorAll('.nest-parts')].map((x) => x.textContent)).toEqual(['1. 옆판 × 1, 2. 선반 × 1']);
    const doc = a.doc!.name.replace('.skp', '');
    saved.length = 0;
    btn('배치 CSV 받기').click();
    btn('배치 DXF 저장').click();
    await until(() => saved.length > 1, '배치 DXF를 만드는 중');
    expect(saved.map(([n]) => n)).toEqual([`${doc}-recut-sheets.csv`, `${doc}-recut-sheets.dxf`]);
    const texts = readDxf(new TextDecoder().decode(await saved[1]![1].arrayBuffer())).texts.map((t) => t.text);
    expect(texts.filter((t) => /^[1-5]\b/.test(t)).sort()).toEqual(['1. 옆판', '2. 선반']);
    btn('견준 것 닫기').click();
    expect([$('.nest-dxf'), $('.recut'), $('.recut-all'), $('.label-sum')!.textContent]).toEqual([null, null, null, '이름표 7장 · 종이 1장']);
  });
  it('CSV를 받고 인쇄한다. 다시 찾으면 견준 것은 없어진다', async () => {
    await listed();
    choose(vffOf(CABINET), '같은.skp');
    await until(() => !!$('.ver-row'), '견주는 중');
    expect([$('.ver-sum'), [...document.querySelectorAll('.cmp-status:not([hidden])')].at(-1)!.textContent]).toEqual([null, '다른 부품이 없습니다. 5종 모두 그대로입니다.']);
    const doc = a.doc!.name.replace('.skp', '');
    saved.length = 0;
    btn('견준 표 CSV 받기').click();
    expect([saved.map(([n]) => n), $('.ver-said')!.textContent]).toEqual([[`${doc}-changes.csv`], `${doc}-changes.csv`]);
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    undo.push(() => print.mockRestore());
    btn('견준 표 인쇄').click();
    expect([print.mock.calls.length, $('body > .print-parts p')!.textContent!.startsWith(`앞 판: 같은.skp지금: ${doc}.skp`)]).toEqual([1, true]);
    dispatchEvent(new Event('afterprint'));
    expect($('.print-parts')).toBeNull();
    btn('다시 찾기').click();
    await found();
    expect($('.ver-row')).toBeNull();
  });
  it('읽을 수 없는 앞 판이면 까닭을 알리고, 견주는 동안 취소할 수 있고, 고른 것만 찾은 목록은 견주지 않는다', async () => {
    await listed();
    choose(new TextEncoder().encode('SKP가 아닌 파일'), '글.skp');
    await until(() => !!$('.cmp-status[role="alert"]'), '알림을 기다리는 중');
    expect([$('.cmp-status[role="alert"]')!.textContent!.length > 5, $('.ver-row'), rows().length]).toEqual([true, null, 5]);
    FakeWorker.hold = true;
    choose(vffOf(OLD), '앞.skp');
    const w = FakeWorker.all.at(-1)!;
    btn('견주기 취소').click();
    expect([w.terminated, $('.ver-bar'), rows().length]).toEqual([true, null, 5]);
    FakeWorker.hold = false;
    a.applySelection({ kind: 'node', index: a.doc!.tree!.names.indexOf('서랍') }, false);
    [...document.querySelectorAll('label')].find((l) => l.textContent === '고른 것만')!.querySelector('input')!.click();
    await found();
    choose(vffOf(OLD), '앞.skp');
    expect($('.cmp-status[role="alert"]')!.textContent).toBe('고른 것만 찾은 목록은 견주지 않습니다. 「화면에 보이는 것만」으로 바꾼 뒤 다시 고르세요.');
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
  it('566차 옆면 홈: 목록의 세부와 안내, CSV의 끝 칸, DXF의 도면층', async () => {
    await open(vffOf({ options: CABINET.options, defs: [{ name: '뒤판 홈', kind: 'component', ents: carved([500, 300, 18], [[0, 0, 5, 500, 8, 9]]) }], root: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0) }] } }), '홈.skp');
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    expect(rows()).toEqual(['1 | 뒤판 홈 | 1개 | 500 × 300 × 18 mm · 아래쪽 변 홈 1개: 끝에서 끝까지, 폭 4, 깊이 8, 앞면에서 홈까지 9 mm']);
    expect([...document.querySelectorAll('.cmp-list > .hint')].map((x) => x.textContent!.slice(0, 11))).toEqual(['줄을 누르면 3D 보', '옆면 홈과 네모난 구']);
    saved.length = 0;
    btn('CSV 받기').click();
    btn('DXF 저장').click();
    const texts = await Promise.all(saved.map(async ([, b]) => new TextDecoder().decode(await b.arrayBuffer())));
    expect(texts[0]!.trimEnd().split('\r\n').at(-1)!.endsWith(',"","아래쪽 변 홈 1개: 끝에서 끝까지, 폭 4, 깊이 8, 앞면에서 홈까지 9 mm"')).toBe(true);
    expect(readDxf(texts[1]!).layers).toContain('SLOT_9_W4');
  });
  it('569차 한쪽 끝만 둥근 홈: 목록의 세부와 안내, CSV의 끝 칸, DXF의 도면층과 색', async () => {
    await open(vffOf({ options: CABINET.options, defs: [{ name: '멈춘 홈 판', kind: 'component', ents: halfslot([500, 300, 18], 60, 5, 8, 20) }], root: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0) }] } }), '멈춘 홈.skp');
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    expect(rows()).toEqual(['1 | 멈춘 홈 판 | 1개 | 500 × 300 × 18 mm · 아래쪽 변 한쪽 끝만 둥근 홈 1개: 왼쪽 끝부터 길이 60, 폭 8, 깊이 20, 앞면에서 홈까지 5 mm']);
    expect([...document.querySelectorAll('.cmp-list > .hint')].map((x) => x.textContent!.match(/^.{9}|도면층 [A-Z]+/g))).toEqual([['줄을 누르면 3D'], ['한쪽 끝만 둥근 ', '도면층 HALFROUND']]);
    saved.length = 0;
    btn('CSV 받기').click();
    btn('DXF 저장').click();
    const texts = await Promise.all(saved.map(async ([, b]) => new TextDecoder().decode(await b.arrayBuffer())));
    expect(texts[0]).toContain(',"","아래쪽 변 한쪽 끝만 둥근 홈 1개: 왼쪽 끝부터 길이 60, 폭 8, 깊이 20, 앞면에서 홈까지 5 mm"\r\n');
    expect(readDxf(texts[1]!).layers.filter((l) => /_/.test(l))).toEqual(['HALFROUND_5_W8']);
    expect(texts[1]!.replace(/\r/g, '')).toMatch(/\n  2\nHALFROUND_5_W8\n 70\n0\n 62\n94\n/);
  });
  it('567차 끝이 둥근 홈과 판 속에 가려진 홈: 목록의 세부와 안내, CSV의 끝 칸, DXF의 도면층', async () => {
    const defs = [['도미노 판', domino([500, 300, 18], 250, 9, 28, 8, 20)], ['막힌 ㄱ자 홈 판', carved([400, 300, 18], [[100, 100, 10, 300, 110, 18], [100, 95, 6, 300, 110, 10]])]] as const;
    await open(vffOf({ options: CABINET.options, defs: defs.map(([name, ents]) => ({ name, kind: 'component', ents })), root: { insts: defs.map((_, def) => ({ kind: 'component', def, m: T(0, 0, 100 * def) })) } }), '도미노.skp');
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    expect(rows().sort()).toEqual([
      '1 | 도미노 판 | 1개 | 500 × 300 × 18 mm · 아래쪽 변 끝이 둥근 홈 1개: 길이 28, 폭 8, 깊이 20, 앞면에서 홈까지 5, 왼쪽 끝에서 홈까지 236 mm',
      '2 | 막힌 ㄱ자 홈 판 | 1개 | 400 × 300 × 18 mm · 넓은 면 홈 1개: 길이 200, 폭 10, 깊이 12 mm · 판 속에 가려진 홈이 있음(윤곽에 없음)',
    ]);
    // 네모난 홈이 없으니 SLOT의 안내는 없다(뒤의 묶음은 571차의 붙는 자리 — 두 판이 떨어져 있어 끝 구멍만 나온다)
    expect([...$('.cmp-list')!.querySelectorAll(':scope > .hint')].map((x) => x.textContent!.match(/^.{9}|도면층 [A-Z]+/g))).toEqual([['줄을 누르면 3D'], ['끝이 둥근 홈(도', '도면층 OBLONG']]);
    saved.length = 0;
    btn('CSV 받기').click();
    btn('DXF 저장').click();
    const texts = await Promise.all(saved.map(async ([, b]) => new TextDecoder().decode(await b.arrayBuffer())));
    expect(texts[0]).toContain(',"","아래쪽 변 끝이 둥근 홈 1개: 길이 28, 폭 8, 깊이 20, 앞면에서 홈까지 5, 왼쪽 끝에서 홈까지 236 mm",""\r\n');
    expect(texts[0]).toContain(',"판 속에 가려진 홈이 있음(윤곽에 없음)","","넓은 면 홈 1개: 길이 200, 폭 10, 깊이 12 mm"\r\n');
    expect(readDxf(texts[1]!).layers.filter((l) => /_/.test(l)).sort()).toEqual(['OBLONG_5_W8', 'POCKET_12']);
  });
  it('573차 끝이 뾰족한 구멍·접시 자리·V홈: 목록의 세부와 안내, CSV의 끝 칸, DXF의 도면층', async () => {
    const both = carving([500, 300, 18], [{ on: 'top', at: [100, 120], prof: drill(5, 6, 118) }, { on: 'top', at: [200, 120], prof: sunk(8, 4, 90, 18), through: true }, { on: 'y-', at: [100, 9], prof: drill(4, 30, 118) }], [{ on: 'y+', along: 'u', s: [0, 500], prof: vee(9, 8, 0, 4) }]);
    await open(vffOf(scene([['깎은 판', both, [0, 0, 0]], ['민판', box(400, 200, 18), [0, 0, 100]]])), '깎은판.skp');
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    const said = ['끝이 뾰족한 구멍 1개: 지름 10, 깊이 6(곧은 데까지, 뾰족한 끝까지는 9, 끝의 각 118°) mm · 접시 자리 1개: 입구 지름 16, 구멍 지름 8, 깊이 4 mm, 각 90°', '아래쪽 변 구멍 1개: 지름 8, 깊이 30(곧은 데까지, 뾰족한 끝까지는 32.4, 끝의 각 118°), 앞면에서 9, 왼쪽 끝에서 100 mm', '위쪽 변 홈 1개: 끝에서 끝까지, 폭 8(V홈, 각 90°), 깊이 4, 앞면에서 홈까지 5 mm'];
    expect(rows()).toEqual([`1 | 깎은 판 | 1개 | 500 × 300 × 18 mm · 넓은 면 관통 구멍 1개: 지름 8 mm · ${said.join(' · ')}`, '2 | 민판 | 1개 | 400 × 200 × 18 mm']);
    const hints = [...$('.cmp-list')!.querySelectorAll(':scope > .hint')].map((x) => x.textContent!);
    expect(['끝이 뾰족한 구멍은 드릴의 곧은 데까지의', '접시 자리는 입구의 원을 DXF 도면층 SINK에', 'V홈·주먹장 홈·T홈의 폭은 입구의 폭입니다.'].map((s) => hints.filter((x) => x.startsWith(s)).length)).toEqual([1, 1, 1]);
    saved.length = 0;
    btn('CSV 받기').click();
    btn('DXF 저장').click();
    const texts = await Promise.all(saved.map(async ([, b]) => new TextDecoder().decode(await b.arrayBuffer())));
    const lines = texts[0]!.split('\r\n');
    expect(lines[0]!.split(',').slice(-4)).toEqual(['"비고"', '"옆면 구멍"', '"옆면 홈"', '"넓은 면 가공"']);
    expect([lines[1]!.endsWith(`,"${said[1]}","${said[2]}","넓은 면 관통 구멍 1개: 지름 8 mm · ${said[0]}"`), lines[2]!.endsWith(',"","","",""')]).toEqual([true, true]);
    expect(readDxf(texts[1]!).layers.filter((l) => /_/.test(l)).sort()).toEqual(['DRILL_6_TIP_9', 'SIDE_9', 'SINK_4_A90', 'SLOTVEE_5_W8']);
  });
  it('568차 속이 막힌 빈 데: 세부와 CSV의 비고, 판이 아닌 것의 줄과 안내, DXF에는 바깥만', async () => {
    const turned = (w: number, d: number, h: number): Ents => {
      const e = box(w, d, h);
      return { ...e, edge: () => ({}), faces: e.faces!.map((f) => ({ loops: f.loops.map((l) => [...l].reverse()) })) };
    };
    const solid = (w: number, d: number, h: number): Ents => ({ ...box(w, d, h), edge: () => ({}) });
    const door = join([solid(600, 400, 36), [0, 0, 0]], [turned(520, 320, 28), [40, 40, 4]]);
    const crate = join([solid(600, 500, 120), [0, 0, 0]], [turned(576, 476, 96), [12, 12, 12]]);
    await open(vffOf({ options: CABINET.options, defs: [{ name: '빈 문짝', kind: 'component', ents: door }, { name: '빈 상자', kind: 'component', ents: crate }], root: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0) }, { kind: 'component', def: 1, m: T(0, 0, 200) }] } }), '빈 데.skp');
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    expect(rows()).toEqual(['1 | 빈 문짝 | 1개 | 600 × 400 × 36 mm · 속에 막힌 빈 데가 있음(크기는 바깥, 윤곽에 없음)', '막힌 빈 데의 안쪽 벽 | 2개', '덩어리나 네모나지 않은 막대 | 1개']);
    expect([...document.querySelectorAll('.cmp-list > .hint')].map((x) => x.textContent!.slice(0, 12))).toEqual(['줄을 누르면 3D 보기', '막힌 빈 데의 안쪽 벽']);
    // 문짝을 고르면 빈 데의 줄이 아니라 문짝의 줄이다
    const { tree } = a.doc!;
    a.applySelection({ kind: 'node', index: tree!.names.findIndex((_, k) => nodeDefinition(tree!, k) === '빈 문짝') }, false);
    expect([...document.querySelectorAll('.plate-row')].findIndex((b) => b.hasAttribute('aria-current'))).toBe(0);
    a.applySelection(null, false);
    saved.length = 0;
    btn('CSV 받기').click();
    btn('DXF 저장').click();
    const texts = await Promise.all(saved.map(async ([, b]) => new TextDecoder().decode(await b.arrayBuffer())));
    const lines = texts[0]!.trimEnd().split('\r\n');
    expect([lines.length, lines[1]!.includes('"속에 막힌 빈 데가 있음(크기는 바깥, 윤곽에 없음)"')]).toEqual([2, true]);
    expect(readDxf(texts[1]!).rings.map((x) => [x.layer, Math.round(x.area)])).toEqual([['OUTLINE', 240_000]]);
  });

  it('옆면 구멍의 글: 변과 크기가 같은 것끼리, 짧은 변은 길이와 함께, 많으면 줄인다', () => {
    const at = (o: Partial<PlateBore>): PlateBore => ({ on: [0, 1], side: 0, edge: 300, at: 50, z: 9, d: 8, depth: 30, ...o });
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

describe('571차 맞닿는 판과 이름표 — 실제 앱', () => {
  const side = (): Ents => drilled([18, 300, 700], [{ on: 'x+', at: [40, 309], r: 4, depth: 12 }]);
  const shelf = (own: boolean): Ents => drilled([600, 290, 18], own ? [{ on: 'x-', at: [35, 10], r: 4, depth: 30 }] : []);
  /** 그룹마다 하나인 옆판·선반과, 한 그룹 안에 함께 그린 옆판·선반 */
  const m = scene([['옆판', side(), [0, 0, 0]], ['선반', shelf(true), [18, 5, 300]], ['한 그룹', join([side(), [0, 0, 0]], [shelf(false), [18, 5, 300]]), [0, 900, 0]]]);
  it('줄을 누르면 두 판을 강조하고 붙는 자리를 덧그린다. 다른 줄이나 다른 것을 고르거나 목록을 닫으면 걷는다', async () => {
    await open(vffOf(m), '맞춤.skp');
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    const joins = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.join-row')];
    expect(joins().map((b) => [...b.children].map((x) => x.textContent).join(' | '))).toEqual([
      '1 | 2. 선반 → 1. 옆판 [1/2] | 살필 것 | 옆면을 넓은 면에 댐 · 290 × 18 mm · 어긋난 구멍 1쌍(지름 8 mm): 긴 쪽(Y축) 0, 짧은 쪽(Z축) 1 mm',
      '2 | 3. 한 그룹 → 1. 한 그룹 [2/2] | 살필 것 | 옆면을 넓은 면에 댐 · 290 × 18 mm · 짝이 없는 구멍 1개(지름 8 mm): 1. 한 그룹 [2/2]에만 있음',
    ]);
    const marks = (): number => document.querySelectorAll('.overlay-svg > .join-marks').length;
    const now = (q: string): number => [...document.querySelectorAll(q)].findIndex((b) => b.hasAttribute('aria-current'));
    const lit = vi.spyOn(a.viewer, 'highlight');
    const parts = vi.spyOn(a.viewer, 'highlightRanges');
    try {
      joins()[0]!.click();
      expect([lit.mock.lastCall![0]!.length >= 2, marks(), now('.join-row'), now('.plate-row'), a.doc!.selection]).toEqual([true, 1, 0, -1, null]);
      // 한 그룹 안의 두 판은 삼각형으로
      joins()[1]!.click();
      const runs = [...(parts.mock.lastCall![0] as Map<string, { start: number; count: number }[]>)];
      const whole = (id: string): number => { const g = a.doc!.scene.meshes.find((x) => x.id === id)!; return (g.indices ?? g.positions).length / (g.indices ? 3 : 9); };
      expect([lit.mock.lastCall![0], runs.map(([id, l]) => l.reduce((n, x) => n + x.count, 0) - whole(id)), marks(), now('.join-row')]).toEqual([null, [0], 1, 1]);
      document.querySelectorAll<HTMLElement>('.plate-row')[0]!.click();
      expect([marks(), now('.join-row'), now('.plate-row')]).toEqual([0, -1, 0]);
      joins()[0]!.click();
      a.applySelection({ kind: 'node', index: a.doc!.tree!.names.findIndex((_, k) => nodeDefinition(a.doc!.tree!, k) === '선반') }, false);
      expect([marks(), now('.join-row'), now('.plate-row')]).toEqual([0, -1, 1]);
      joins()[0]!.click();
      lit.mockClear();
      btn('목록 닫기').click();
      expect([marks(), lit.mock.lastCall![0], $('.join-row')]).toEqual([0, null, null]);
    } finally {
      lit.mockRestore();
      parts.mockRestore();
    }
  });
  it('이름표 인쇄를 펴고 접는다. 결은 재단 배치에서 돌려도 되게 한 부품에는 적지 않는다', async () => {
    await open(vffOf(m), '맞춤.skp');
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    btn('이름표 인쇄').click();
    expect([btn('이름표 인쇄').getAttribute('aria-expanded'), (document.activeElement as HTMLElement).dataset.label, $('.label-sum')!.textContent, $('.label-show .label')!.textContent]).toEqual(['true', 'paper', '이름표 4장 · 종이 1장', '1 1/2옆판700 × 300 × 18 mm← 결 →']);
    btn('원판에 앉히기').click();
    const turn = [...document.querySelectorAll('.nest-form label')].find((l) => l.textContent!.startsWith('부품을 90°'))!.querySelector('input')!;
    turn.click();
    btn('이름표 인쇄').click();
    expect([$('.label-form'), btn('이름표 인쇄').getAttribute('aria-expanded')]).toEqual([null, 'false']);
    btn('이름표 인쇄').click();
    expect($('.label-show .label')!.textContent).toBe('1 1/2옆판700 × 300 × 18 mm');
  });
});

describe('574차 옆면 재질과 엣지, 비치는 강조 — 실제 앱', () => {
  const NAMES = ['Oak', 'White', 'Black'];
  /** 옆면을 칠한 선반 둘과 칠하지 않은 옆판 */
  const side = (w: number, d: number, sides: (number | undefined)[]): Ents => panelEnts({ outline: rect(w, d), levels: [{ z: 0 }, { z: 18 }], paint: sides.map((out) => [{ out }]), top: { out: 0 }, bottom: { out: 0 } });
  const TAPED = (long = 900): Model => scene([['선반', side(long, 400, [1, 2, 1, undefined]), [0, 0, 0], [0, 0, 300]], ['옆판', side(700, 300, [undefined, undefined, undefined, undefined]), [2000, 0, 0]]], { materials: NAMES.map((name) => ({ name, rgb: [180, 150, 100] })) });
  const tick = (k: number): HTMLInputElement => {
    const x = $(`[data-edge="${k}"]`) as HTMLInputElement;
    x.focus();
    x.click();
    return $(`[data-edge="${k}"]`) as HTMLInputElement;
  };
  const read = async (k: number): Promise<string> => new TextDecoder().decode(await saved.at(k)![1].arrayBuffer());
  const small = (): string[] => [...document.querySelectorAll('.plate-row small')].map((x) => x.textContent!);
  const start = async (m: Model, name: string): Promise<void> => {
    await open(vffOf(m), name);
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
  };
  beforeEach(() => {
    localStorage.clear();
    resetEdges();
    resetLabels();
  });
  it('재질을 고르면 목록이 「엣지」로 바뀌고 그 칸에 초점이 남는다. DXF·CSV·이름표·배치 DXF·다시 찾은 목록이 따른다', async () => {
    await start(TAPED(), '선반.skp');
    expect([small(), [...document.querySelectorAll('.edge-row .name')].map((x) => x.textContent)]).toEqual([
      ['900 × 400 × 18 mm · 재질 Oak · 옆면 재질 White: 위쪽 변 900, 아래쪽 변 900 mm · 옆면 재질 Black: 오른쪽 변 400 mm', '700 × 300 × 18 mm · 재질 Oak'],
      ['White부품 2개 · 길이의 합 3600 mm', 'Black부품 2개 · 길이의 합 800 mm'],
    ]);
    // 고른 것이 없으면 워커가 만든 파일 그대로
    saved.length = 0;
    btn('DXF 저장').click();
    expect([saved.length, /EDGE/.test(await read(0))]).toEqual([1, false]);
    const box = tick(0);
    expect([box.checked, document.activeElement === box, small()[0]]).toEqual([true, true, '900 × 400 × 18 mm · 재질 Oak · 엣지 White: 위쪽 변 900, 아래쪽 변 900 mm · 옆면 재질 Black: 오른쪽 변 400 mm']);
    saved.length = 0;
    btn('DXF 저장').click();
    btn('DXF 저장').click();
    await until(() => saved.length > 0, 'DXF를 만드는 중');
    const dxf = readDxf(await read(0));
    expect([saved.map((x) => x[0]), dxf.layers.filter((x) => x.startsWith('EDGE')), dxf.open.length, dxf.texts.at(-1)!.text]).toEqual([['선반-panels.dxf'], ['EDGE_1'], 2, 'EDGE_1 = White']);
    expect($('.plate-said')!.textContent).toMatch(/^선반-panels\.dxf/);
    btn('CSV 받기').click();
    expect(await read(-1)).toMatch(/"옆면 재질의 변","엣지 길이\(1개\)","엣지 길이\(모두\)"\r\n[^]*,1800,3600\r\n[^]*"엣지 길이의 합"[^\r]*"White"[^\r]*,3600\r\n$/);
    btn('이름표 인쇄').click();
    expect([$('.label-mats')!.textContent, document.querySelectorAll('.label-show symbol path').length, [...document.querySelectorAll('.labels .hint')].some((x) => x.textContent!.startsWith('굵은 선은'))]).toEqual(['Oak · 엣지 White', 2, true]);
    btn('원판에 앉히기').click();
    $('.nest-go')!.click();
    await until(() => !!btn('배치 DXF 저장'), '앉히는 중');
    saved.length = 0;
    btn('배치 DXF 저장').click();
    await until(() => saved.length > 0, '배치 DXF를 만드는 중');
    const nest = readDxf(await read(0));
    expect([nest.open.length, nest.texts.at(-1)!.text]).toEqual([4, 'EDGE_1 = White']);
    // 다시 찾아도, 끄면 전으로
    btn('다시 찾기').click();
    await found();
    expect(small()[0]).toContain('엣지 White');
    expect([tick(0).checked, small()[0]!.includes('엣지')]).toEqual([false, false]);
  });
  it('575차: 테이프의 두께를 치면 그 칸은 그대로 두고 목록·이름표·배치만 다시 그린다. 앞 배치는 버리고, DXF와 CSV는 재단 크기를 말한다', async () => {
    await start(TAPED(), '선반3.skp');
    tick(0);
    btn('이름표 인쇄').click();
    btn('원판에 앉히기').click();
    $('.nest-go')!.click();
    await until(() => !!btn('배치 DXF 저장'), '앉히는 중');
    const field = $('[data-thick="0"]') as HTMLInputElement;
    const rows = $('.plate-row')!;
    field.focus();
    field.value = '1.5';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    expect([field.isConnected, document.activeElement === field, rows.isConnected, small()[0]]).toEqual([true, true, false, '마감 900 × 400 × 18 mm · 재단 900 × 397 × 18 mm · 재질 Oak · 엣지 White: 위쪽 변 900, 아래쪽 변 900 mm · 옆면 재질 Black: 오른쪽 변 400 mm']);
    expect([$('.nest-sheets'), $('.label-size')!.textContent, $('.edge-cuts')!.textContent]).toEqual([null, '재단 900 × 397 × 18 mm', '재단 크기를 셈한 부품 2종']);
    // 다시 그린 줄도 눌린다
    ($('.plate-row') as HTMLElement).click();
    expect($('.plate-row')!.getAttribute('aria-current')).toBe('true');
    saved.length = 0;
    btn('DXF 저장').click();
    await until(() => saved.length > 0, 'DXF를 만드는 중');
    const cut = readDxf(await read(0)).rings.find((r) => r.layer === 'OUTLINE')!.pts!;
    expect([0, 1].map((k) => Math.max(...cut.map((p) => p[k]!)) - Math.min(...cut.map((p) => p[k]!)))).toEqual([900, 397]);
    btn('CSV 받기').click();
    expect(await read(-1)).toMatch(/"마감 길이","마감 폭","재단 길이","재단 폭","두께"[^\r]*\r\n1,"선반",2,900,400,900,397,18,"mm"/);
  });
  it('583차: 변의 일부에만 있는 엣지를 「그 변 모두」로 고르면 그 칸에 초점이 남고, 목록과 앞 판과 견준 줄이 함께 바뀐다. 누른 줄과 고른 배치는 그대로다', async () => {
    const some = (to: number): Ents => panelEnts({ outline: [[0, 0], [to, 0], [900, 0], [900, 400], [0, 400]], levels: [{ z: 0 }, { z: 18 }], paint: [1, undefined, 2, undefined, undefined].map((out) => [{ out }]), top: { out: 0 }, bottom: { out: 0 } });
    const model = (to: number, long: number): Model => scene([['선반', some(to), [0, 0, 0]], ['옆판', side(long, 300, [undefined, undefined, undefined, undefined]), [2000, 0, 0]]], { materials: NAMES.map((name) => ({ name, rgb: [180, 150, 100] })) });
    await start(model(600, 700), '선반4.skp');
    tick(0);
    $('.plate-versus')!.click();
    const input = document.querySelector<HTMLInputElement>('input[type="file"][hidden]')!;
    Object.defineProperty(input, 'files', { value: [file(vffOf(model(500, 650)), '앞.skp')] });
    input.dispatchEvent(new Event('change'));
    await until(() => !!$('.ver-row'), '견주는 중');
    const kinds = (): string[] => [...document.querySelectorAll('.ver-sum li')].map((x) => x.textContent!);
    const cur = (): (string | null | undefined)[] => [...document.querySelectorAll('.ver-row[aria-current]')].map((x) => x.querySelector('.cmp-name')!.textContent);
    expect([kinds(), document.querySelectorAll('[data-recut="edge"]').length, small()[0]!.replace(/위쪽|아래쪽/, '긴')]).toEqual([['다시 자를 부품: 1종, 모두 1개', '옆면 재질만 다른 부품: 1종, 모두 1개'], 1, expect.stringContaining('엣지 White: 긴 변 900 가운데 600')]);
    btn('고른 부품만 원판에 앉히기').click();
    $('.nest-go')!.click();
    await until(() => !!btn('배치 DXF 저장'), '앉히는 중');
    document.querySelectorAll<HTMLElement>('.ver-row')[1]!.click();
    expect(cur()).toEqual(['선반']);
    const whole = (): HTMLInputElement => $('[data-whole="0"]') as HTMLInputElement;
    whole().focus();
    whole().click();
    expect([whole().checked, document.activeElement === whole(), small()[0]!.replace(/위쪽|아래쪽/, '긴')]).toEqual([true, true, expect.stringContaining('엣지 White: 긴 변 900 mm')]);
    expect([kinds(), cur(), document.querySelectorAll('[data-recut="edge"]').length, !!btn('배치 DXF 저장')]).toEqual([['다시 자를 부품: 1종, 모두 1개', '그대로인 부품: 1종, 모두 1개'], ['선반'], 0, true]);
    expect([...document.querySelectorAll('.hint')].some((x) => x.textContent!.startsWith('「그 변 모두」로 정한 엣지는'))).toBe(true);
    whole().click();
    expect([whole().checked, kinds()[1], cur(), small()[0]!.includes('900 가운데 600')]).toEqual([false, '옆면 재질만 다른 부품: 1종, 모두 1개', ['선반'], true]);
  });
  it('줄을 누르면 그 부품들의 모서리를 비치는 선으로 덧그린다. 숨긴 것은 그리지 않고, 놓으면 걷는다', async () => {
    await start(TAPED(), '선반2.skp');
    const seg = vi.spyOn(a.viewer, 'setHighlightSegments');
    const seen = vi.spyOn(a.viewer, 'isVisible');
    try {
      const press = (k: number): [number, unknown] => {
        document.querySelectorAll<HTMLElement>('.plate-row')[k]!.click();
        const [p, o] = seg.mock.lastCall!;
        return [(p?.length ?? 0) / 6, o && { width: o.width, hidden: o.hidden, color: o.color }];
      };
      expect(press(0)).toEqual([24, { width: 2, hidden: 0.5, color: undefined }]);
      a.applySelection(null, false);
      expect(seg.mock.lastCall![0]).toBeNull();
      expect(press(1)[0]).toBe(12);
      a.applySelection(null, false);
      const n = seg.mock.calls.length;
      seen.mockReturnValue(false);
      press(0);
      expect(seg.mock.calls.slice(n).every(([p]) => p === null)).toBe(true);
    } finally {
      seg.mockRestore();
      seen.mockRestore();
      a.applySelection(null, false);
    }
  });
});

describe('565차 원판에 앉히기 — 실제 앱', () => {
  const FIELDS = ['length', 'width', 'kerf', 'trim'];
  const field = (name: string): HTMLInputElement => document.querySelector<HTMLInputElement>(`[data-nest=${name}]`)!;
  const type = (name: string, v: string): void => {
    field(name).value = v;
    field(name).dispatchEvent(new Event('input', { bubbles: true }));
  };
  const said = (): string => $('.nest .cmp-status')!.textContent!;
  const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => x.textContent!);
  /** 570차: 자르고 남는 토막을 적은 줄을 뺀 CSV의 줄들 */
  const noRest = (lines: string[]): string[] => lines.filter((l) => !l.includes('"부품이 아님"'));
  const read = async ([, b]: [string, Blob]): Promise<string> => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await b.arrayBuffer());
  async function openNest(m: Model, name: string): Promise<void> {
    await open(vffOf(m), name);
    a.plates();
    await until(() => !!view(), '조각을 받는 중');
    await found();
    $('.plate-nest')!.click();
  }
  /** 옆판만 n개 */
  const many = (n: number): Model => ({ ...CABINET, root: { insts: Array.from({ length: n }, (_, k) => ({ kind: 'component' as const, def: 0, m: T(100 * k, 0, 0) })) } });
  const lay = async (): Promise<void> => {
    $('.nest-go')!.click();
    await until(() => !!$('.nest-go') && said() !== '', '앉히는 중');
  };

  it('펴서 앉히면 장수와 그림이 나오고 DXF와 CSV로 저장한다. 앞 단추의 DXF와 CSV는 그대로다', async () => {
    await openNest(CABINET, '장.skp');
    expect([$('.plate-nest')!.getAttribute('aria-expanded'), document.activeElement === field('length')]).toEqual(['true', true]);
    expect(FIELDS.map((f) => [field(f).closest('label')!.textContent, field(f).value])).toEqual([['원판 길이(mm)', '2440'], ['원판 폭(mm)', '1220'], ['톱날 폭(mm)', '4'], ['가장자리 여유(mm)', '10']]);
    saved.length = 0;
    btn('DXF 저장').click();
    btn('CSV 받기').click();
    // 칸에서 Enter: 초점은 그 칸에 남는다
    field('kerf').focus();
    field('kerf').form!.requestSubmit();
    await until(() => said() !== '', '앉히는 중');
    expect(document.activeElement).toBe(field('kerf'));
    // 18 mm 네 개(720 × 560 둘, 564 × 540, 540 × 140)가 한 장, 재질이 없는 9 mm는 따로
    expect(said()).toBe('원판 2장에 부품 5개 · 쓴 넓이 23 %');
    expect(texts('.nest-lots li')).toEqual(['두께 18 mm · 재질 참나무 · 원판 1장', '두께 9 mm · 원판 1장']);
    expect(texts('.nest-sheets h4')).toEqual(['1번 원판 · 두께 18 mm · 재질 참나무', '2번 원판 · 두께 9 mm']);
    expect(texts('.nest-parts')).toEqual(['1. 옆판 × 2, 2. 선반 × 1, 3. 앞판 × 1', '4. 밑판 × 1']);
    // 570차: 자르고 남는 토막
    expect(texts('.nest-rests')).toEqual(['자르고 남는 토막: 1696 × 560, 1128 × 396, 584 × 140 mm', '자르고 남는 토막: 2420 × 796, 1896 × 400 mm']);
    expect([...document.querySelectorAll('.nest-sheets [role=img]')].map((x) => [x.getAttribute('aria-label'), x.querySelector('.nest-part')!.getAttribute('d')!.split('z').length - 1, [...x.querySelectorAll('text:not(.nest-rest-size)')].map((t) => t.textContent).sort().join('')])).toEqual([['1번 원판의 배치도', 4, '1123'], ['2번 원판의 배치도', 1, '4']]);
    expect($('.nest-left')).toBeNull();
    btn('배치 CSV 받기').click();
    btn('배치 DXF 저장').click();
    await until(() => saved.length === 4, '저장하는 중');
    btn('DXF 저장').click();
    btn('CSV 받기').click();
    expect(saved.map(([n]) => n)).toEqual(['장-panels.dxf', '장-panels.csv', '장-sheets.csv', '장-sheets.dxf', '장-panels.dxf', '장-panels.csv']);
    expect($('.nest-said')!.textContent).toMatch(/^장-sheets\.dxf · /);
    const all: string[] = [];
    for (const x of saved) all.push(await read(x));
    expect([all[4], all[5]]).toEqual([all[0], all[1]]);
    const lines = all[2]!.trimEnd().split('\r\n');
    expect([lines[0], lines.length]).toEqual(['\ufeff"원판","번호","이름","개수","왼쪽에서","아래에서","가로","세로","두께","단위","재질","비고"', 11]);
    expect(lines[5]).toBe('2,4,"밑판",1,10,10,520,400,9,"mm","",""');
    // CSV에 적은 자리에 DXF의 부품이 있다(원판의 왼쪽 아래에서)
    const dxf = readDxf(all[3]!);
    const corner = (l: { pts?: [number, number][] }): number[] => [0, 1].map((k) => Math.min(...l.pts!.map((q) => q[k as 0])));
    const far = (l: { pts?: [number, number][] }): number[] => [0, 1].map((k) => Math.max(...l.pts!.map((q) => q[k as 0])));
    const of = (layer: string) => dxf.rings.filter((x) => x.layer === layer);
    const at = of('SHEET').sort((x, y) => corner(x)[0]! - corner(y)[0]! || corner(y)[1]! - corner(x)[1]!).flatMap((s, i) => {
      const [x, y] = corner(s) as [number, number];
      const [u, v] = far(s) as [number, number];
      return of('OUTLINE').filter((o) => corner(o)[0]! >= x && corner(o)[1]! >= y && far(o)[0]! <= u && far(o)[1]! <= v).map((o) => [i + 1, Math.round(corner(o)[0]! - x), Math.round(corner(o)[1]! - y)].join());
    });
    expect(at.sort()).toEqual(noRest(lines).slice(1).map((l) => l.split(',')).map((c) => [c[0], c[4], c[5]].join()).sort());
    // 다시 찾으면 배치는 버리고 친 값은 남는다. 접으면 없어진다
    type('trim', '12');
    btn('다시 찾기').click();
    await found();
    expect([$('.nest-out'), field('trim').value]).toEqual([null, '12']);
    $('.plate-nest')!.click();
    expect([$('.nest-form'), $('.plate-nest')!.getAttribute('aria-expanded')]).toEqual([null, 'false']);
  });

  it('앞뒤 재질이 뒤바뀐 부품은 같은 원판에 놓고, 뒤집어 놓았다고 그림 아래와 CSV에 적는다', async () => {
    /** 아랫면과 윗면의 재질을 따로 칠한 판 */
    const two = (w: number, d: number, under: number, top: number): Ents => {
      const e = box(w, d, 18, under);
      e.faces![1] = { ...e.faces![1]!, mat: top };
      return e;
    };
    const m: Model = {
      materials: [{ name: '참나무', rgb: [190, 140, 90] }, { name: '흰색', rgb: [250, 250, 250] }],
      options: CABINET.options,
      defs: [{ name: '문', kind: 'component', ents: two(700, 500, 1, 0) }, { name: '옆판', kind: 'component', ents: two(600, 400, 0, 1) }],
      root: { insts: [0, 1].flatMap((d) => [0, 1].map((k) => ({ kind: 'component' as const, def: d, m: T(1000 * k, 1000 * d, 0) }))) },
    };
    await openNest(m, '문.skp');
    await lay();
    expect([texts('.nest-lots li').length, texts('.nest-parts')]).toEqual([1, ['1. 문 × 2, 2. 옆판 × 2']]);
    const [note] = texts('.nest-over');
    expect(note).toMatch(/^뒤집어 놓은 부품: [12]$/);
    saved.length = 0;
    btn('배치 CSV 받기').click();
    const flipped = (await read(saved[0]!)).trimEnd().split('\r\n').slice(1).map((l) => l.split(',')).filter((c) => c.at(-1) === '"뒤집어 놓음"').map((c) => c[1]);
    expect(flipped).toEqual([note!.slice(-1), note!.slice(-1)]);
  });

  it('잘못 친 칸은 까닭과 함께 초점을 받고, 고쳐 치면 거둔다', async () => {
    await openNest(CABINET, '장.skp');
    const error = (): [string | undefined, string[]] => [$('.nest-error:not([hidden])')?.textContent ?? undefined, FIELDS.filter((f) => field(f).getAttribute('aria-invalid') === 'true' && field(f).getAttribute('aria-describedby') === 'nest-error')];
    for (const [f, v, why] of [
      ['length', '', '0보다 큰 길이를 넣으세요.'],
      ['length', '0', '0보다 큰 길이를 넣으세요.'],
      ['width', '가나', '0보다 큰 길이를 넣으세요.'],
      ['kerf', '-1', '0이거나 0보다 큰 길이를 넣으세요.'],
      ['trim', '610', '가장자리 여유를 빼면 원판에 남는 자리가 없습니다.'],
    ] as const) {
      const was = field(f).value;
      type(f, v);
      $('.nest-go')!.click();
      expect([...error(), document.activeElement === field(f), said()]).toEqual([why, [f], true, '']);
      type(f, was);
      expect(error()).toEqual([undefined, []]);
    }
    // 단위를 붙여 칠 수 있다
    type('length', '2.44 m');
    type('kerf', '0');
    await lay();
    expect(said()).toMatch(/^원판 2장에 부품 5개/);
  });

  it('앉히지 못한 부품과 까닭을 적고, 돌려도 되면 앉힌다', async () => {
    await openNest(CABINET, '장.skp');
    type('length', '600');
    type('width', '760');
    await lay();
    expect(said()).toMatch(/^원판 2장에 부품 3개/);
    expect(texts('.nest-out > h4, .nest-out > h4 + .hint')).toEqual(['앉히지 못한 부품 2개', '가장자리 여유를 뺀 자리는 580 × 740 mm입니다.']);
    expect(texts('.nest-left li')).toEqual(['1. 옆판 · 2개 · 720 × 560 mm · 돌리면 들어가지만 결 방향을 지켜야 함']);
    saved.length = 0;
    btn('배치 CSV 받기').click();
    expect(noRest((await read(saved[0]!)).trimEnd().split('\r\n')).at(-1)).toBe(',1,"옆판",2,,,720,560,18,"mm","참나무","앉히지 못함 · 돌리면 들어가지만 결 방향을 지켜야 함"');
    const turn = [...document.querySelectorAll('.nest label')].find((l) => l.textContent === '부품을 90° 돌려도 됨(결이 없는 판)')!.querySelector('input')!;
    turn.click();
    await lay();
    expect([said().startsWith('원판 4장에 부품 5개'), $('.nest-left')]).toEqual([true, null]);
    saved.length = 0;
    btn('배치 CSV 받기').click();
    expect((await read(saved[0]!)).match(/90° 돌림/g)).toHaveLength(2);
    // 아무것도 들지 않는 원판: 저장할 것이 없다
    type('length', '100');
    await lay();
    expect([said(), btn('배치 DXF 저장'), texts('.nest-left li')[0]]).toEqual(['원판에 앉힐 수 있는 부품이 없습니다.', undefined, '1. 옆판 · 2개 · 720 × 560 mm · 원판에 들어가지 않음']);
  });

  it('오래 걸리면 기다리는 글과 취소를 보이고, 취소하거나 다른 문서를 열면 그만둔다', async () => {
    // 배치는 부품 256개마다 화면에 돌려준다
    await openNest(many(300), '장.skp');
    // 한 번 물을 때마다 시계가 20 ms씩 간다: 한 몫에 끝나지 않는다
    let now = 0;
    const clock = vi.spyOn(performance, 'now').mockImplementation(() => (now += 20));
    try {
      const go = $('.nest-go')!;
      go.focus();
      go.click();
      expect([said(), $('.nest-go'), $('.nest-stop')!.textContent, document.activeElement === $('.nest-stop'), field('length').readOnly]).toEqual(['원판에 앉히는 중…', null, '취소', true, true]);
      $('.nest-stop')!.click();
      expect([said(), document.activeElement === $('.nest-go'), field('length').readOnly]).toEqual(['', true, false]);
      await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => setTimeout(r, 0));
      expect([said(), $('.nest-out')]).toEqual(['', null]);
      await lay();
      expect(said()).toMatch(/^원판 50장에 부품 300개/);
      // DXF를 만드는 동안에도: 배치는 남고 저장은 없다
      saved.length = 0;
      btn('배치 DXF 저장').click();
      expect([said(), !!$('.nest-out')]).toEqual(['배치 DXF를 만드는 중…', true]);
      $('.nest-stop')!.click();
      expect(said()).toMatch(/^원판 50장에 부품 300개/);
      btn('배치 DXF 저장').click();
      await until(() => saved.length === 1, '저장하는 중');
      expect([saved.map(([n]) => n), !!$('.nest-go'), $('.nest-said')!.textContent!.startsWith('장-sheets.dxf')]).toEqual([['장-sheets.dxf'], true, true]);
      $('.nest-go')!.click();
      expect(said()).toBe('원판에 앉히는 중…');
    } finally {
      clock.mockRestore();
    }
    await open(vffOf(CABINET), '둘째.skp');
    expect([view(), $('.nest')]).toEqual([undefined, null]);
  });

  it('그룹이 없고 판이 하나뿐이고 재질이 없는 인치 모형: 인치로 묻고 적는다', async () => {
    const one = board(rect(508, 254), 25.4, []);
    await openNest({ options: [['UnitsOptions', [['LengthUnit', { i32: 0 }], ['LengthFormat', { i32: 0 }]]]], defs: [], root: { ...one } }, '한장.skp');
    expect(FIELDS.map((f) => [field(f).closest('label')!.textContent, field(f).value])).toEqual([['원판 길이(in)', '96'], ['원판 폭(in)', '48'], ['톱날 폭(in)', '1/8'], ['가장자리 여유(in)', '1/4']]);
    await lay();
    expect(said()).toBe('원판 1장에 부품 1개 · 쓴 넓이 4 %');
    expect(texts('.nest-lots li')).toEqual(['두께 1 in · 원판 1장']);
    expect(texts('.nest-parts')).toEqual(['1. 모형에 바로 놓인 형상 × 1']);
    saved.length = 0;
    btn('배치 CSV 받기').click();
    expect((await read(saved[0]!)).trimEnd().split('\r\n').slice(1)).toEqual(['1,1,"모형에 바로 놓인 형상",1,0.25,0.25,20,10,1,"in","",""', '1,,"자르고 남는 토막",,0.25,10.375,95.5,37.375,1,"in","","부품이 아님"', '1,,"자르고 남는 토막",,20.375,0.25,75.375,10,1,"in","","부품이 아님"']);
    expect(texts('.nest-out .hint').filter((x) => /12 in/.test(x))).toEqual(['자르고 남는 토막이 2장 있습니다. 크기는 톱날 폭과 가장자리 여유를 뺀 것이고 앞의 수가 결 방향입니다. 짧은 쪽이 4 in보다 작거나 긴 쪽이 12 in보다 작은 것은 적지 않습니다.']);
  });

  it('장이 많으면 열 장씩 끝까지 보이고, 다시 그려도 편 만큼 남는다', async () => {
    await openNest(CABINET, '장.skp');
    type('length', '740');
    type('width', '580');
    await lay();
    const sheets = (): number => document.querySelectorAll('.nest-sheets > li').length;
    const more = (): HTMLButtonElement | undefined => document.querySelector<HTMLButtonElement>('.nest-out .more-btn') ?? undefined;
    expect([said().startsWith('원판 5장'), sheets(), more()]).toEqual([true, 5, undefined]);
    await openNest(many(23), '많음.skp');
    type('length', '740');
    type('width', '580');
    await lay();
    expect([said().startsWith('원판 23장에 부품 23개'), sheets()]).toEqual([true, 10]);
    more()!.click();
    expect(sheets()).toBe(20);
    a.applySelection(null, false);
    view()!.render(document.createElement('div'));
    (a as unknown as { panel: { show(d: SkpDoc): void } }).panel.show(a.doc!);
    expect(sheets()).toBe(20);
    more()!.click();
    expect([sheets(), more()]).toEqual([23, undefined]);
  });

  // ───────────────────────── 566차 ─────────────────────────
  const lots = (): string[] => texts('.nest-own .nest-lot legend');
  const summary = (): string | undefined => $('.nest-own > summary')?.textContent ?? undefined;
  const own = (): HTMLDetailsElement => document.querySelector<HTMLDetailsElement>('.nest-own')!;
  const pick = (k: number, v: string): void => {
    const s = document.querySelector<HTMLSelectElement>(`[data-nest=turn-${k}]`)!;
    s.value = v;
    s.dispatchEvent(new Event('change', { bubbles: true }));
  };
  it('566차 묶음마다 다른 원판: 비워 둔 칸은 위의 값을 따르고, 따로 준 것이 있을 때만 원판 크기를 적는다', async () => {
    await openNest(CABINET, '장.skp');
    expect([summary(), $('.nest-own')!.hasAttribute('open'), lots()]).toEqual(['묶음마다 다른 원판', false, ['두께 18 mm · 재질 참나무', '두께 9 mm']]);
    expect([...document.querySelectorAll<HTMLInputElement>('.nest-own .nest-lot input')].map((x) => [x.closest('label')!.textContent, x.value, x.placeholder])).toEqual([0, 1].flatMap(() => [['원판 길이(mm)', '', '2440'], ['원판 폭(mm)', '', '1220'], ['톱날 폭(mm)', '', '4'], ['가장자리 여유(mm)', '', '10']]));
    type('width', '1250');
    expect(field('width-1').placeholder).toBe('1250');
    type('width', '1220');
    await lay();
    expect(texts('.nest-lots li')[1]).toBe('두께 9 mm · 원판 1장');
    // 9 mm 밑판(520 × 400)만 540 × 420 원판에
    type('length-1', '540');
    type('width-1', '420');
    expect(summary()).toBe('묶음마다 다른 원판 · 1개 고침');
    await lay();
    expect(said()).toMatch(/^원판 2장에 부품 5개 · 쓴 넓이 /);
    expect(texts('.nest-lots li')).toEqual(['두께 18 mm · 재질 참나무 · 원판 1장 · 2440 × 1220 mm', '두께 9 mm · 원판 1장 · 540 × 420 mm']);
    expect(texts('.nest-sheets h4')).toEqual(['1번 원판 · 두께 18 mm · 재질 참나무 · 2440 × 1220 mm', '2번 원판 · 두께 9 mm · 540 × 420 mm']);
    expect([...document.querySelectorAll('.nest-sheets svg')].map((x) => x.getAttribute('viewBox'))).toEqual(['0 0 2440 1220', '0 0 540 420']);
    // 520 × 400 / (540 × 420)
    expect(texts('.nest-sheets .hint')[1]).toBe('부품 1개 · 쓴 넓이 92 %');
    saved.length = 0;
    btn('배치 CSV 받기').click();
    btn('배치 DXF 저장').click();
    await until(() => saved.length === 2, '저장하는 중');
    const [csv, dxf] = [await read(saved[0]!), readDxf(await read(saved[1]!))];
    const lines = noRest(csv.trimEnd().split('\r\n'));
    expect([lines[0]!.split(',').at(-1), lines[1]!.split(',').at(-1), lines.at(-1)]).toEqual(['"원판 크기"', '"2440 × 1220"', '2,4,"밑판",1,10,10,520,400,9,"mm","","","540 × 420"']);
    expect(dxf.rings.filter((x) => x.layer === 'SHEET').map((x) => Math.round(x.area)).sort((x, y) => x - y)).toEqual([540 * 420, 2440 * 1220]);
    expect(dxf.texts.map((t) => t.text).filter((t) => /원판/.test(t))).toEqual(['원판 1/2 · 두께 18 mm · 참나무 · 2440 × 1220 mm', '원판 2/2 · 두께 9 mm · 540 × 420 mm']);
    // 한 묶음만 들지 않는다: 자리가 묶음마다 다르면 줄마다 적는다
    type('length-1', '500');
    type('length-0', '700');
    await lay();
    expect(texts('.nest-left li')).toEqual(['1. 옆판 · 2개 · 720 × 560 mm · 돌리면 들어가지만 결 방향을 지켜야 함 · 쓸 자리 680 × 1200 mm', '4. 밑판 · 1개 · 520 × 400 mm · 원판에 들어가지 않음 · 쓸 자리 480 × 400 mm']);
    expect(texts('.nest-out > h4 + .hint')).toEqual([]);
    // 그 묶음만 돌려도 되게
    pick(0, '1');
    await lay();
    expect([texts('.nest-left li').length, texts('.nest-out > h4 + .hint')]).toEqual([1, ['가장자리 여유를 뺀 자리는 480 × 400 mm입니다.']]);
  });

  it('566차 묶음의 칸을 잘못 치면 접힌 것을 펴고 그 칸으로 간다. 셈한 뒤에도 편 채로 있다', async () => {
    await openNest(CABINET, '장.skp');
    const error = (): [string | undefined, string[]] => [$('.nest-error:not([hidden])')?.textContent ?? undefined, [...document.querySelectorAll('[aria-invalid]')].map((x) => x.getAttribute('data-nest')!)];
    for (const [f, v, why] of [['length-1', '0', '0보다 큰 길이를 넣으세요.'], ['width-0', '가', '0보다 큰 길이를 넣으세요.'], ['width-1', '20', '가장자리 여유를 빼면 원판에 남는 자리가 없습니다.']] as const) {
      type(f, v);
      own().open = false;
      $('.nest-go')!.click();
      expect([...error(), document.activeElement === field(f), own().open, said()]).toEqual([why, [f], true, true, '']);
      type(f, '');
      expect(error()).toEqual([undefined, []]);
    }
    field('width-1').focus();
    await lay();
    expect([own().open, summary()]).toEqual([true, '묶음마다 다른 원판']);
  });

  it('566차 묶음이 많으면 나눠 보이고, 묶음이 하나면 칸이 없다', async () => {
    const thick = (n: number): Model => ({ options: CABINET.options, defs: Array.from({ length: n }, (_, k) => ({ name: `판${k}`, kind: 'component' as const, ents: box(400, 300, 5 + k) })), root: { insts: Array.from({ length: n }, (_, k) => ({ kind: 'component' as const, def: k, m: T(500 * k, 0, 0) })) } });
    await openNest(thick(1), '하나.skp');
    expect($('.nest-own')).toBeNull();
    await openNest(thick(30), '많음.skp');
    expect(lots()).toHaveLength(12);
    const more = (): HTMLElement | null => $('.nest-own > .more-btn');
    more()!.click();
    expect([lots().length, new Set(lots()).size, $('.nest-own')!.lastElementChild === more()]).toEqual([24, 24, true]);
    await lay();
    expect(lots()).toHaveLength(24);
    more()!.click();
    expect([lots().length, more()]).toEqual([30, null]);
  });

  it('566차 배치에 쓴 값은 기억해 다른 파일에서도 쓰고, 배치하지 않은 값과 잘못된 값은 기억하지 않는다', async () => {
    await openNest(CABINET, '장.skp');
    const turn = (): HTMLInputElement => document.querySelector<HTMLInputElement>('.nest-form .opt input')!;
    type('length', '2.8 m');
    type('kerf', '3,2');
    turn().click();
    type('width-1', '1000');
    pick(1, '0');
    expect(localStorage.getItem(NEST_KEY)).toBeNull();
    await lay();
    expect(localStorage.getItem(NEST_KEY)).not.toMatch(/참나무|밑판|장/);
    type('trim', '9999');
    $('.nest-go')!.click();
    // 다시 연 파일: 9 mm 묶음의 것도 돌아온다
    await openNest(CABINET, '다시.skp');
    expect([FIELDS.map((f) => field(f).value), turn().checked, field('width-0').value, field('width-1').value, field('turn-1').value, summary()]).toEqual([['2.8 m', '1220', '3,2', '10'], true, '', '1000', '0', '묶음마다 다른 원판 · 1개 고침']);
    // 인치 모형은 처음 값 그대로
    await openNest({ options: [['UnitsOptions', [['LengthUnit', { i32: 0 }]]]], defs: [], root: { ...board(rect(508, 254), 25.4, []) } }, '인치.skp');
    expect(FIELDS.map((f) => field(f).value)).toEqual(['96', '48', '1/8', '1/4']);
    // 깨진 값이면 처음 값
    localStorage.setItem(NEST_KEY, '{"v":1,"mm":{"f":["x"');
    await openNest(CABINET, '깨짐.skp');
    expect([FIELDS.map((f) => field(f).value), turn().checked, summary()]).toEqual([['2440', '1220', '4', '10'], false, '묶음마다 다른 원판']);
  });

  it('567차 「처음 값으로」: 칸과 묶음을 처음 값으로 되돌리고, 기억한 값은 배치할 때 바뀐다', async () => {
    const all = (): unknown[] => [FIELDS.map((f) => field(f).value), document.querySelector<HTMLInputElement>('.nest-form .opt input')!.checked, field('width-1').value, field('turn-1').value, summary()];
    const first = [['2440', '1220', '4', '10'], false, '', '', '묶음마다 다른 원판'];
    await openNest(CABINET, '장.skp');
    type('length', '2800');
    type('kerf', '3');
    document.querySelector<HTMLInputElement>('.nest-form .opt input')!.click();
    type('width-1', '1000');
    pick(1, '0');
    await lay();
    const kept = localStorage.getItem(NEST_KEY);
    const mine = [['2800', '1220', '3', '10'], true, '1000', '0', '묶음마다 다른 원판 · 1개 고침'];
    expect([all(), document.querySelectorAll('.nest-out').length]).toEqual([mine, 1]);
    btn('처음 값으로').focus();
    btn('처음 값으로').click();
    // 앞 배치는 거두고, 초점은 그 단추에 남는다. 배치하지 않았으니 기억한 값은 그대로다
    expect([all(), document.querySelectorAll('.nest-out').length, said(), document.activeElement === btn('처음 값으로'), localStorage.getItem(NEST_KEY) === kept]).toEqual([first, 0, '처음 값으로 되돌렸습니다. 배치하면 이 값을 기억합니다.', true, true]);
    await openNest(CABINET, '다시.skp');
    expect(all()).toEqual(mine);
    btn('처음 값으로').click();
    await lay();
    expect(said()).toMatch(/^원판 \d+장에 부품/);
    await openNest(CABINET, '또.skp');
    expect(all()).toEqual(first);
    // 잘못 친 칸도 거둔다
    type('trim', '9999');
    $('.nest-go')!.click();
    btn('처음 값으로').click();
    expect([field('trim').value, field('trim').getAttribute('aria-invalid'), document.querySelector<HTMLElement>('.nest-error')!.hidden]).toEqual(['10', null, true]);
  });

  it('568차 부품마다 90° 돌리기: 고른 줄만 돌리고, 까닭·CSV·DXF가 따른다. 593차: 그 파일의 것으로만 기억한다', async () => {
    const free = (k: number, v?: string): string => {
      const s = document.querySelector<HTMLSelectElement>(`[data-nest=part-${k}]`)!;
      if (v !== undefined) {
        s.value = v;
        s.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return s.value;
    };
    const head = (): string => $('.nest-turns > summary')!.textContent!;
    await openNest(CABINET, '장.skp');
    expect([head(), $('.nest-turns')!.hasAttribute('open')]).toEqual(['부품마다 90° 돌리기', false]);
    expect(texts('.nest-turn > span')).toEqual(['1. 옆판 · 720 × 560 mm', '2. 선반 · 564 × 540 mm', '3. 앞판 · 540 × 140 mm', '4. 밑판 · 520 × 400 mm']);
    expect([...$('.nest-turn select')!.children].map((o) => o.textContent)).toEqual(['위와 같음', '돌려도 됨', '결을 지킴', '짧은 쪽을 결에 맞춤']);
    // 옆판(720 × 560)과 선반(564 × 540)은 돌려야만 든다: 옆판만 풀어 준다
    type('length', '580');
    type('width', '780');
    $('.nest-turns')!.setAttribute('open', '');
    $('.nest-turns')!.dispatchEvent(new Event('toggle'));
    free(0, '1');
    expect(head()).toBe('부품마다 90° 돌리기 · 1개 고침');
    await lay();
    expect([texts('.nest-left li'), head(), free(0), free(1), $('.nest-turns')!.hasAttribute('open')]).toEqual([['2. 선반 · 1개 · 564 × 540 mm · 돌리면 들어가지만 결 방향을 지켜야 함'], '부품마다 90° 돌리기 · 1개 고침', '1', '', true]);
    saved.length = 0;
    btn('배치 CSV 받기').click();
    btn('배치 DXF 저장').click();
    await until(() => saved.length === 2, '저장하는 중');
    const [csv, dxf] = [await read(saved[0]!), readDxf(await read(saved[1]!))];
    expect(csv.split('\r\n').filter((l) => l.includes('90° 돌림')).map((l) => l.split(',')[2])).toEqual(['"옆판"', '"옆판"']);
    const span = (pts: readonly (readonly [number, number])[], c: 0 | 1): number => Math.round(Math.max(...pts.map((p) => p[c])) - Math.min(...pts.map((p) => p[c])));
    expect(dxf.rings.filter((x) => x.layer === 'OUTLINE').map(({ pts }) => [span(pts!, 0), span(pts!, 1)]).filter(([x]) => x === 560)).toEqual([[560, 720], [560, 720]]);
    // 모두 돌려도 되는데 선반만 결을 지킴
    [...document.querySelectorAll('.nest label')].find((l) => l.textContent === '부품을 90° 돌려도 됨(결이 없는 판)')!.querySelector('input')!.click();
    free(0, '');
    free(1, '0');
    await lay();
    expect(texts('.nest-left li')).toEqual(['2. 선반 · 1개 · 564 × 540 mm · 돌리면 들어가지만 결 방향을 지켜야 함']);
    // 같은 파일에서 다시 찾으면 남고, 어디서나 쓰는 값에는 넣지 않는다
    btn('다시 찾기').click();
    await found();
    expect([free(1), head(), localStorage.getItem(NEST_KEY)!.includes('선반')]).toEqual(['0', '부품마다 90° 돌리기 · 1개 고침', false]);
    btn('처음 값으로').click();
    expect([free(1), head()]).toEqual(['', '부품마다 90° 돌리기']);
    free(1, '0');
    // 593차: 같은 파일을 다시 열면 되살린다. 이름과 크기가 같은 부품이 든 다른 파일은 돌리지 않는다(568차의 까닭)
    const settled = (): Promise<void> => until(() => (a.doc!.plates as unknown as { soon: unknown }).soon === null, '되살리는 중');
    await until(() => $('.keep-said')?.textContent === '이 브라우저에 기억한 것: 부품마다 90° 돌리기 1개 · 뽑은 부품 번호 5개', '기억하는 중');
    await openNest(CABINET, '다시.skp');
    await settled();
    expect([free(1), head()]).toEqual(['0', '부품마다 90° 돌리기 · 1개 고침']);
    await openNest({ ...CABINET, root: { insts: CABINET.root.insts!.slice(1) } }, '다른 집.skp');
    await settled();
    expect([free(1), head(), $('.keep')]).toEqual(['', '부품마다 90° 돌리기', null]);
  });

  it('568차 부품이 많으면 돌리기를 나눠 보이고, 부품이 하나면 칸이 없다', async () => {
    const wide = (n: number): Model => ({ options: CABINET.options, defs: Array.from({ length: n }, (_, k) => ({ name: '판', kind: 'component' as const, ents: box(400 + k, 300, 18) })), root: { insts: Array.from({ length: n }, (_, k) => ({ kind: 'component' as const, def: k, m: T(500 * k, 0, 0) })) } });
    await openNest(wide(1), '하나.skp');
    expect($('.nest-turns')).toBeNull();
    await openNest(wide(35), '많음.skp');
    const [count, more] = [(): number => document.querySelectorAll('.nest-turn').length, (): HTMLElement | null => $('.nest-turns > .more-btn')];
    expect(count()).toBe(30);
    more()!.click();
    expect([count(), more(), texts('.nest-turn > span').at(-1)]).toEqual([35, null, '35. 판 · 400 × 300 mm']);
    await lay();
    expect(count()).toBe(35);
  });

  it('569차 묶음마다의 톱날 폭과 가장자리 여유: 그 묶음에만 걸리고 기억하고, 0이어도 된다', async () => {
    await openNest(CABINET, '장.skp');
    // 9 mm 밑판 520 × 400: 여유 10이면 540 × 420에 들고 11이면 들지 않는다
    type('length-1', '540');
    type('width-1', '420');
    type('trim-1', '11');
    await lay();
    expect([texts('.nest-left li'), texts('.nest-out > h4 + .hint')]).toEqual([['4. 밑판 · 1개 · 520 × 400 mm · 원판에 들어가지 않음'], ['가장자리 여유를 뺀 자리는 518 × 398 mm입니다.']]);
    type('trim-1', '0');
    type('kerf-0', '3,2');
    expect(summary()).toBe('묶음마다 다른 원판 · 2개 고침');
    await lay();
    saved.length = 0;
    btn('배치 CSV 받기').click();
    // 여유 0은 원판의 모서리부터. 18 mm 묶음은 위의 여유 10 그대로
    const lines = noRest((await read(saved[0]!)).trimEnd().split('\r\n')).slice(1).map((l) => l.split(','));
    expect([texts('.nest-left li'), lines.at(-1)!.slice(4, 6), lines[0]!.slice(4, 6)]).toEqual([[], ['0', '0'], ['10', '10']]);
    await openNest(CABINET, '다시.skp');
    expect(['length-1', 'width-1', 'kerf-1', 'trim-1', 'kerf-0'].map((f) => field(f).value)).toEqual(['540', '420', '', '0', '3,2']);
    for (const [f, v, why] of [['kerf-0', '-1', '0이거나 0보다 큰 길이를 넣으세요.'], ['trim-1', '210', '가장자리 여유를 빼면 원판에 남는 자리가 없습니다.']] as const) {
      type(f, v);
      $('.nest-go')!.click();
      expect([$('.nest-error:not([hidden])')?.textContent, document.activeElement === field(f), own().open]).toEqual([why, true, true]);
      type(f, '');
    }
  });

  describe('569차 남은 토막부터 쓰기', () => {
    const boxes = (): HTMLDetailsElement => document.querySelector<HTMLDetailsElement>('.nest-scraps')!;
    const head = (): string => boxes().querySelector('summary')!.textContent!;
    const rowsOf = (lot: number): HTMLElement[] => [...boxes().querySelectorAll('fieldset')[lot]!.querySelectorAll<HTMLElement>('.nest-scrap-row')];
    const plus = (lot: number): HTMLButtonElement => boxes().querySelectorAll('fieldset')[lot]!.querySelector<HTMLButtonElement>('.nest-more')!;
    /** 그 묶음에 토막 한 줄을 더해 적는다 */
    const put = (lot: number, length: string, width: string, count?: string): void => {
      const k = rowsOf(lot).length;
      plus(lot).click();
      type(`scrap-length-${lot}-${k}`, length);
      type(`scrap-width-${lot}-${k}`, width);
      if (count !== undefined) type(`scrap-count-${lot}-${k}`, count);
    };

    it('적은 토막부터 앉히고, 화면·CSV·DXF에서 새 원판과 갈라 적는다', async () => {
      await openNest(CABINET, '장.skp');
      expect([head(), boxes().open, [...boxes().querySelectorAll('legend')].map((x) => x.textContent), rowsOf(0).length]).toEqual(['남은 토막부터 쓰기', false, ['두께 18 mm · 재질 참나무', '두께 9 mm'], 0]);
      // 토막을 적지 않은 배치
      await lay();
      const plain = $('.nest-out')!.innerHTML;
      saved.length = 0;
      btn('배치 CSV 받기').click();
      const before = await read(saved[0]!);
      expect(plain).not.toMatch(/남은 토막|nest-scrap/);
      // 더한 줄의 첫 칸으로 간다. 장수는 1로 시작한다
      plus(1).click();
      expect([document.activeElement === field('scrap-length-1-0'), [...rowsOf(1)[0]!.querySelectorAll('label')].map((x) => [x.textContent, x.querySelector('input')!.value]), rowsOf(1)[0]!.getAttribute('aria-label'), head()]).toEqual([true, [['길이(mm)', ''], ['폭(mm)', ''], ['장수', '1']], '토막 1', '남은 토막부터 쓰기']);
      type('scrap-length-1-0', '540');
      type('scrap-width-1-0', '420');
      put(0, '600', '760', '2');
      put(0, '740', '580');
      expect(head()).toBe('남은 토막부터 쓰기 · 3갈래');
      await lay();
      // 옆판 720 × 560 하나가 740 × 580에, 선반 564 × 540이 600 × 760에(그 위에 앞판 540 × 140), 밑판이 540 × 420에
      expect(said()).toMatch(/^남은 토막 3장과 새 원판 1장에 부품 5개 · 쓴 넓이 \d+ %$/);
      expect(texts('.nest-lots li')).toEqual(['두께 18 mm · 재질 참나무 · 남은 토막 2장 · 새 원판 1장 · 2440 × 1220 mm', '두께 9 mm · 남은 토막 1장']);
      expect(texts('.nest-sheets h4')).toEqual(['1번 남은 토막 · 두께 18 mm · 재질 참나무 · 600 × 760 mm', '2번 남은 토막 · 두께 18 mm · 재질 참나무 · 740 × 580 mm', '3번 원판 · 두께 18 mm · 재질 참나무 · 2440 × 1220 mm', '4번 남은 토막 · 두께 9 mm · 540 × 420 mm']);
      expect([...document.querySelectorAll('.nest-sheets [role=img]')].map((x) => [x.getAttribute('aria-label'), x.querySelector('svg')!.getAttribute('viewBox'), !!x.querySelector('.nest-scrap')])).toEqual([['1번 남은 토막의 배치도', '0 0 600 760', true], ['2번 남은 토막의 배치도', '0 0 740 580', true], ['3번 원판의 배치도', '0 0 2440 1220', false], ['4번 남은 토막의 배치도', '0 0 540 420', true]]);
      // 520 × 400 / (540 × 420)
      expect(texts('.nest-sheets .hint').at(-1)).toBe('부품 1개 · 쓴 넓이 92 %');
      expect([texts('.nest-out .hint').filter((x) => x.includes('SCRAP')).length, texts('.nest-out .hint').filter((x) => x.startsWith('폭이 길이보다 긴')).map((x) => x.slice(0, 12)), head(), boxes().open]).toEqual([1, ['폭이 길이보다 긴 토막'], '남은 토막부터 쓰기 · 3갈래', false]);
      saved.length = 0;
      btn('배치 CSV 받기').click();
      btn('배치 DXF 저장').click();
      await until(() => saved.length === 2, '저장하는 중');
      const [csv, dxf] = [await read(saved[0]!), readDxf(await read(saved[1]!))];
      const lines = noRest(csv.trimEnd().split('\r\n')).map((l) => l.split(','));
      expect(lines.map((c) => [c[0], c[2], ...c.slice(-2)])).toEqual([['\ufeff"원판"', '"이름"', '"비고"', '"원판 크기"'], ['1', '"선반"', '"남은 토막"', '"600 × 760"'], ['1', '"앞판"', '"남은 토막"', '"600 × 760"'], ['2', '"옆판"', '"남은 토막"', '"740 × 580"'], ['3', '"옆판"', '""', '"2440 × 1220"'], ['4', '"밑판"', '"남은 토막"', '"540 × 420"']]);
      const sizes = (layer: string): number[] => dxf.rings.filter((x) => x.layer === layer).map((x) => Math.round(x.area)).sort((x, y) => x - y);
      expect([sizes('SCRAP'), sizes('SHEET')]).toEqual([[540 * 420, 740 * 580, 600 * 760], [2440 * 1220]]);
      expect(dxf.texts.map((t) => t.text).filter((t) => /남은 토막|원판/.test(t))).toEqual(['남은 토막 1/4 · 두께 18 mm · 참나무 · 600 × 760 mm', '남은 토막 2/4 · 두께 18 mm · 참나무 · 740 × 580 mm', '원판 3/4 · 두께 18 mm · 참나무 · 2440 × 1220 mm', '남은 토막 4/4 · 두께 9 mm · 540 × 420 mm']);
      // 줄을 지우면 다음 줄의 단추로, 없으면 더하는 단추로. 모두 지우면 적지 않은 때와 같다
      const del = (lot: number, k: number): HTMLElement => rowsOf(lot)[k]!.querySelector<HTMLElement>('.nest-del')!;
      expect(del(0, 1).getAttribute('aria-label')).toBe('토막 2 지우기');
      del(0, 0).click();
      expect([rowsOf(0).length, field('scrap-length-0-0').value, document.activeElement === del(0, 0), head()]).toEqual([1, '740', true, '남은 토막부터 쓰기 · 2갈래']);
      del(0, 0).click();
      expect(document.activeElement).toBe(plus(0));
      del(1, 0).click();
      await lay();
      expect($('.nest-out')!.innerHTML).toBe(plain);
      saved.length = 0;
      btn('배치 CSV 받기').click();
      expect([(await read(saved[0]!)) === before, head()]).toEqual([true, '남은 토막부터 쓰기']);
    });

    it('드는 부품이 없는 토막은 쓰지 않았다고 알린다. 다시 찾아도 남고, 처음 값으로 되돌리거나 다른 파일을 열면 없어진다', async () => {
      await openNest(CABINET, '장.skp');
      put(0, '100', '100', '3');
      await lay();
      expect([said(), texts('.nest-out .hint').filter((x) => x.startsWith('적은 토막은 쓰지 않았습니다.')).length, $('.nest-scrap')]).toEqual(['원판 2장에 부품 5개 · 쓴 넓이 23 %', 1, null]);
      btn('다시 찾기').click();
      await found();
      expect([rowsOf(0).length, field('scrap-count-0-0').value, localStorage.getItem(NEST_KEY)!.includes('100')]).toEqual([1, '3', false]);
      btn('처음 값으로').click();
      expect([rowsOf(0).length, head()]).toEqual([0, '남은 토막부터 쓰기']);
      put(0, '800', '600');
      await openNest(CABINET, '다시.skp');
      expect([rowsOf(0).length, head()]).toEqual([0, '남은 토막부터 쓰기']);
    });

    it('잘못 친 칸은 접힌 것을 펴고 그 칸으로 간다. 크기를 비워 둔 줄은 없는 것으로 본다', async () => {
      await openNest(CABINET, '장.skp');
      put(1, '', '', '');
      put(1, '540', '420', '2');
      const error = (): unknown[] => [$('.nest-error:not([hidden])')?.textContent, [...document.querySelectorAll('[aria-invalid]')].map((x) => x.getAttribute('data-nest'))];
      const [L, W, N] = ['length', 'width', 'count'].map((f) => `scrap-${f}-1-1`) as [string, string, string];
      const [above, whole, room] = ['0보다 큰 길이를 넣으세요.', '1 이상의 정수를 넣으세요.', '가장자리 여유를 빼면 토막에 남는 자리가 없습니다.'];
      for (const [f, v, why, good] of [[W, '', above, '420'], [L, '가', above, '540'], [N, '', whole, '2'], [N, '0', whole, '2'], [N, '1.5', whole, '2'], [N, '-1', whole, ' ２ '], [L, '20', room, '540'], [W, '20', room, '420']] as const) {
        type(f, v);
        boxes().open = false;
        $('.nest-go')!.click();
        expect([...error(), document.activeElement === field(f), boxes().open, said()], `${f} ${v}`).toEqual([why, [f], true, true, '']);
        type(f, good);
        expect(error()).toEqual([undefined, []]);
      }
      // 여유는 그 묶음의 것으로 본다
      type('trim-1', '210');
      type('length-1', '1000');
      type('width-1', '1000');
      $('.nest-go')!.click();
      expect(error()).toEqual([room, [W]]);
      type('trim-1', '');
      await lay();
      expect(said()).toMatch(/^남은 토막 1장과 새 원판 1장에 부품 5개/);
    });

    it('570차 남는 토막을 옮겨 적기: 쓴 토막은 빼고 새로 남는 것을 더한다. 저절로 넣지 않고, 한 배치에서 한 번만', async () => {
      await openNest(CABINET, '장.skp');
      const cells = (lot: number): string[] => rowsOf(lot).map((row) => [...row.querySelectorAll('input')].map((x) => x.value).join(' '));
      // 여유 없이: 밑판 520 × 400은 540 × 420 토막 셋 가운데 하나에 들고, 남는 띠는 작아서 적지 않는다
      type('trim', '0');
      put(1, '540', '420', '3');
      put(1, '900.5', '', '1');
      type('scrap-width-1-1', '100');
      await lay();
      expect([cells(0), cells(1)]).toEqual([[], ['540 420 3', '900.5 100 1']]);
      // 톱날 4: 1716 = 2440 − 720 − 4, 1148 = 1716 − 564 − 4, 396 = 540 − 140 − 4, 604 = 1148 − 540 − 4
      expect(texts('.nest-rests')).toEqual(['자르고 남는 토막: 1716 × 560, 1148 × 396, 604 × 140 mm']);
      const keep = (): HTMLElement | null => $('.nest-keep');
      keep()!.click();
      expect([cells(0), cells(1)]).toEqual([['1716 560 1', '1148 396 1', '604 140 1'], ['540 420 2', '900.5 100 1']]);
      expect([keep(), boxes().open, document.activeElement === boxes().querySelector('summary'), $('.nest-said')!.textContent, said().startsWith('남은 토막 1장과')]).toEqual([null, true, true, '토막 3장을 「남은 토막부터 쓰기」에 적었습니다. 이 배치대로 자른 다음, 다른 부품을 앉힐 때 쓰세요.', true]);
      // 옮겨 적은 것으로 다시 앉힐 수 있다: 같은 크기는 한 줄에 장수를 더한다
      type('scrap-count-1-0', '하나');
      $('.nest-go')!.click();
      expect($('.nest-error:not([hidden])')?.textContent).toBe('1 이상의 정수를 넣으세요.');
      type('scrap-count-1-0', '2');
      await lay();
      expect(said()).toMatch(/^남은 토막 \d장/);
      const was = cells(0);
      // 배치한 뒤에 장수를 잘못 고쳐 두어도 옮겨 적기가 깨지지 않는다
      type('scrap-count-1-0', 'x');
      keep()?.click();
      expect([cells(0).join().includes('NaN'), cells(1)]).toEqual([false, ['900.5 100 1']]);
      expect(cells(0)).not.toEqual(was);
    });

    it('묶음이 많으면 나눠 보이고, 편 만큼 남는다', async () => {
      await openNest({ options: CABINET.options, defs: Array.from({ length: 15 }, (_, k) => ({ name: `판${k}`, kind: 'component' as const, ents: box(400, 300, 5 + k) })), root: { insts: Array.from({ length: 15 }, (_, k) => ({ kind: 'component' as const, def: k, m: T(500 * k, 0, 0) })) } }, '많음.skp');
      const lots = (): number => boxes().querySelectorAll('fieldset').length;
      expect(lots()).toBe(12);
      boxes().querySelector<HTMLElement>(':scope > .more-btn')!.click();
      expect([lots(), boxes().querySelector(':scope > .more-btn')]).toEqual([15, null]);
      put(14, '420', '320');
      await lay();
      expect([lots(), said().startsWith('남은 토막 1장과 새 원판 14장에 부품 15개'), rowsOf(14).length]).toEqual([15, true, 1]);
    });
  });

  it('566차 폭이 길이보다 긴 원판이면 결이 어느 쪽인지 알린다', async () => {
    await openNest(CABINET, '장.skp');
    const note = (): boolean => texts('.nest-out .hint').some((x) => x.startsWith('폭이 길이보다 긴 원판이'));
    await lay();
    expect(note()).toBe(false);
    type('length', '1220');
    type('width', '2440');
    await lay();
    expect([note(), $('.nest-sheets svg')!.getAttribute('viewBox'), said().startsWith('원판 2장에 부품 5개')]).toEqual([true, '0 0 1220 2440', true]);
  });
});

describe('565차 배치의 글 — 다섯 언어', () => {
  const row = (o: Partial<PlateRow> = {}): PlateRow => ({ names: ['A'], count: 1, size: [500.5, 300, 18], mats: [], edges: [], tags: [], nodes: [1], holes: 0, depths: [], ...o });
  const board = { length: 2440, width: 1220, turn: true };
  const plan = {
    setup: { length: 2440, width: 1220, kerf: 4, trim: 10, turn: true },
    own: false,
    groups: [{ board, thick: 18, mats: [], over: new Set([0]), sheets: [{ pieces: [{ row: 0, x: 10, y: 10, dx: 300, dy: 500.5, turned: true }], cuts: [[10, 510.5, 2430, 510.5] as [number, number, number, number]], area: 150150, rest: [[10, 514.5, 2420, 695.5] as [number, number, number, number], [314, 10, 90, 500.5] as [number, number, number, number]] }] }],
    left: [{ row: 1, count: 2, why: 'big' as const, board }, { row: 1, count: 1, why: 'grain' as const, board }],
    sheets: 1,
    count: 1,
    share: 0.05,
  };
  it.each([
    ['en', 'Rotated 90° · Flipped over', 'Remaining offcut', 'Not a part'],
    ['de', 'Um 90° gedreht · Gewendet', 'Verbleibendes Reststück', 'Kein Teil'],
    ['ja', '90°回転 · 裏返して配置', '切った後に残る端材', '部品ではない'],
    ['zh-CN', '已旋转 90° · 已翻面', '裁切后剩下的余料', '不是部件'],
  ])('%s', async (code, note, rest, not) => {
    const was = location.pathname + location.search;
    const root = document.body.appendChild(document.createElement('div'));
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const csv = nestCsv(plan, [row(), row({ names: ['=B'] })], DEFAULT_UNITS, code);
      expect(csv).not.toMatch(/[가-힣]/);
      const lines = csv.trimEnd().split('\r\n');
      expect(lines).toHaveLength(5);
      // 570차: 자르고 남는 토막은 끝에, 번호와 개수 없이. 폭 90 mm인 것은 적지 않는다
      expect(lines[4]).toBe(code === 'de' ? `1;;"${rest}";;10;514,5;2420;695,5;18;"mm";"";"${not}"` : `1,,"${rest}",,10,514.5,2420,695.5,18,"mm","","${not}"`);
      expect(lines[1]).toBe(code === 'de' ? `1;1;"A";1;10;10;300;500,5;18;"mm";"";"${note}"` : `1,1,"A",1,10,10,300,500.5,18,"mm","","${note}"`);
      expect(lines[2]).toContain(`"'=B"`);
      const v = new NestView({ show: () => undefined, track: () => undefined }, { units: DEFAULT_UNITS, name: 'a.skp' } as SkpDoc, new EdgeView({ units: DEFAULT_UNITS }));
      const list = { rows: [row({ mats: ['Oak', 'White'], count: 3 }), row({ size: [3000, 1300, 18] }), row({ size: [1000, 100, 18] }), row({ mats: ['White', 'Oak'] }), row({ size: [700, 598, 9], count: 2 })], other: [], unit: 'mm' } as unknown as Parameters<NestView['set']>[0];
      v.set(list);
      const box = root.appendChild(document.createElement('div'));
      v.render(box);
      // 566차: 묶음의 칸(폭이 긴 원판, 자리가 묶음마다 다른 것)
      const lot = box.querySelector<HTMLInputElement>('[data-nest=width-0]')!;
      lot.value = '3000';
      lot.dispatchEvent(new Event('input', { bubbles: true }));
      // 569차: 토막 하나(폭이 긴 것) — 네 부품 가운데 하나가 든다
      const plus = box.querySelector<HTMLElement>('.nest-more')!;
      plus.click();
      for (const [f, x] of [['length', '520.5'], ['width', '1000']] as const) {
        const cell = box.querySelector<HTMLInputElement>(`[data-nest=scrap-${f}-0-0]`)!;
        cell.value = code === 'de' ? x.replace('.', ',') : x;
        cell.dispatchEvent(new Event('input', { bubbles: true }));
      }
      box.querySelector<HTMLFormElement>('form')!.requestSubmit();
      await until(() => !!(v as unknown as { plan: unknown }).plan, '앉히는 중');
      box.replaceChildren();
      v.render(box);
      await until(() => !/[가-힣]/.test(box.innerHTML), '옮기는 중');
      expect([box.querySelectorAll('.nest-sheets > li').length, box.querySelectorAll('.nest-sheets .nest-scrap').length]).toEqual([4, 1]);
      // 570차 리드 검토: 크기가 같은 토막이 둘이면 장수를 붙인다. 틀 안의 글이라 따로 옮기지 않으면 「2장」이 한국어로 남는다
      expect([...box.querySelectorAll('.nest-rests')].map((x) => x.textContent!).filter((x) => /598/.test(x))).toEqual([expect.stringMatching(/598 ?[(（](2.+|Qty 2)[)）] mm$/)]);
      expect([...box.querySelectorAll('.nest-over')].map((x) => x.textContent)).toEqual([expect.stringMatching(/ ?4$/)]);
    } finally {
      dispose?.();
      root.remove();
      history.replaceState(null, '', was);
    }
  });
  it('그림: 위아래를 뒤집어 그리고, 작은 부품에는 번호를 적지 않는다', () => {
    const svg = sheetSvg({ pieces: [{ row: 0, x: 0, y: 0, dx: 1000, dy: 500, turned: false }, { row: 11, x: 1000, y: 0, dx: 30, dy: 30, turned: false }], cuts: [[1000, 0, 1000, 1220]], area: 0, rest: [] }, 2440, 1220);
    const box = document.createElement('div');
    box.innerHTML = svg;
    expect(box.querySelector('.nest-part')!.getAttribute('d')).toBe('M0 720h1000v500h-1000zM1000 1190h30v30h-30z');
    expect([[...box.querySelectorAll('text')].map((x) => x.textContent), box.querySelector('.nest-cut')!.getAttribute('d')]).toEqual([['1'], 'M1000 1220L1000 0']);
    // 570차: 남는 토막은 부품과 다른 길로 그리고 크기를 적는다. 글이 들지 않는 토막은 네모만
    box.innerHTML = sheetSvg({ pieces: [{ row: 0, x: 0, y: 0, dx: 1000, dy: 500, turned: false }], cuts: [], area: 0, rest: [] }, 2440, 1220, [{ x: 1004, y: 0, length: 1436, width: 1220, text: '1436 × 1220' }, { x: 0, y: 504, length: 1000, width: 30, text: '좁음' }]);
    expect([box.querySelectorAll('.nest-part').length, box.querySelector('.nest-part')!.getAttribute('d'), box.querySelector('.nest-rest')!.getAttribute('d')]).toEqual([1, 'M0 720h1000v500h-1000z', 'M1004 0h1436v1220h-1436zM0 686h1000v30h-1000z']);
    expect([...box.querySelectorAll('text')].map((x) => [x.getAttribute('class'), x.textContent])).toEqual([[null, '1'], ['nest-rest-size', '1436 × 1220']]);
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

describe('573차 넓은 면 가공의 글', () => {
  const ALL: PlateCarve[] = [
    { kind: 'tip', d: 10, depth: 6, tip: 9.004, angle: 118 }, { kind: 'tip', d: 10, depth: 6, tip: 9.01, angle: 118 }, { kind: 'tip', back: true, d: 10, depth: 6, tip: 9, angle: 118 }, { kind: 'tip', d: 6, depth: 0, tip: 3, angle: 90 },
    { kind: 'sink', d: 16, hole: 8, depth: 4, angle: 90 }, { kind: 'sink', d: 16, hole: 8, from: 3, depth: 7, angle: 90 },
    { kind: 'groove', len: 300, wide: 10, depth: 5, shape: { form: 'vee', foot: 0, angle: 90 } }, { kind: 'groove', len: 300, wide: 10, depth: 5, shape: { form: 'vee', foot: 4, angle: 62 } },
    { kind: 'groove', len: 300, wide: 12, depth: 8, shape: { form: 'dove', foot: 20 } }, { kind: 'groove', len: 300, wide: 10, depth: 10, shape: { form: 'tee', foot: 20, neck: 5 } },
  ];
  const n = (v: number): string => String(+v.toFixed(1));
  it('크기와 난 면이 같은 것끼리 한 마디로, 곧은 데까지와 뾰족한 끝까지를 갈라 적는다', () => {
    expect(carveTexts(ALL, n, 'mm').map(plainText)).toEqual([
      '끝이 뾰족한 구멍 2개: 지름 10, 깊이 6(곧은 데까지, 뾰족한 끝까지는 9, 끝의 각 118°) mm',
      '끝이 뾰족한 구멍 1개: 지름 10, 깊이 6(곧은 데까지, 뾰족한 끝까지는 9, 끝의 각 118°) mm(뒷면)',
      '끝이 뾰족한 구멍 1개: 지름 6, 깊이 3(곧은 데 없이 뾰족한 끝까지, 끝의 각 90°) mm',
      '접시 자리 1개: 입구 지름 16, 구멍 지름 8, 깊이 4 mm, 각 90°',
      '접시 자리 1개: 입구 지름 16, 구멍 지름 8, 깊이 7(3부터) mm, 각 90°',
      '넓은 면 홈 1개: 길이 300, 폭 10(V홈, 각 90°), 깊이 5 mm',
      '넓은 면 홈 1개: 길이 300, 폭 10(V홈, 바닥의 폭 4, 각 62°), 깊이 5 mm',
      '넓은 면 홈 1개: 길이 300, 폭 12(주먹장 홈, 바닥의 폭 20), 깊이 8 mm',
      '넓은 면 홈 1개: 길이 300, 폭 10(T홈, 속의 폭 20, 속은 깊이 5부터), 깊이 10 mm',
    ]);
    const r: PlateRow = { names: ['가'], count: 1, size: [500, 300, 18], mats: [], edges: [], tags: [], nodes: [1], holes: 0, depths: [], tilt: true };
    // 읽지 못한 것이 함께 있으면 그 밖에 더 있다는 말로, 여섯 갈래가 넘으면 줄인다
    expect(plateDetails(r, DEFAULT_UNITS).map(plainText).slice(-1)).toEqual(['넓은 면에 비스듬히 깎인 데가 있음(윤곽에 없음)']);
    expect(plateDetails({ ...r, carves: ALL }, DEFAULT_UNITS).map(plainText).slice(-2)).toEqual(['넓은 면 가공 3갈래 더', '그 밖에 넓은 면에 비스듬히 깎인 데가 더 있음(윤곽에 없음)']);
    // CSV는 줄이지 않고, 자릿수가 더 촘촘해 9.004와 9.01도 갈린다
    expect(platesCsv({ rows: [{ ...r, carves: ALL }] }, DEFAULT_UNITS, 'ko').split('\r\n')[1]!.split(' · ')).toHaveLength(10);
  });
  it.each([
    ['en', 'Holes with a pointed end: 2 – diameter 10, depth 6 (to the shoulder; 9 to the point, point angle 118°) mm'],
    ['de', 'Bohrungen mit spitzem Ende: 2 – Durchmesser 10, Tiefe 6 (bis zur Schulter; bis zur Spitze 9, Spitzenwinkel 118°) mm'],
    ['ja', '先のとがった穴 2個: 直径 10、深さ 6（まっすぐな部分まで、先端まで 9、先端角 118°） mm'],
    ['zh-CN', '尖底孔 2 个：直径 10，深 6（至直壁末端，至尖端 9，尖角 118°） mm'],
  ])('네 언어 %s: 한국어가 남지 않는다', async (code, first) => {
    const was = location.pathname + location.search;
    const root = document.body.appendChild(document.createElement('div'));
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const said = carveTexts(ALL, n, 'mm').map(mixText);
      expect([said[0], said.filter((x) => /[가-힣]/.test(x))]).toEqual([first, []]);
      const bore: PlateBore = { on: [0, 1], side: 0, edge: 300, at: 50, z: 9, d: 8, depth: 30, tip: { depth: 32.4, angle: 118 }, sink: { d: 16, angle: 90 } };
      const slot: PlateSlot = { on: [0, 1], side: 0, edge: 300, at: 40, len: 60, wide: 10, depth: 30, z: 4 };
      const more = [...boreTexts({ size: [500, 300, 18] }, [bore, { ...bore, joined: true }], n, 'mm'), ...slotTexts({ size: [500, 300, 18] }, ALL.slice(6).map((x) => ({ ...slot, shape: x.shape! })), n, 'mm')].map(mixText);
      expect([more.length, more.filter((x) => /[가-힣]/.test(x))]).toEqual([6, []]);
    } finally {
      dispose?.();
      root.remove();
      history.replaceState(null, '', was);
    }
  });
});

describe('566차 옆면 홈의 글', () => {
  const at = (o: Partial<PlateSlot>): PlateSlot => ({ on: [0, 1], side: 0, edge: 300, at: 40, len: 60, wide: 10, depth: 30, z: 4, ...o });
  const n = (v: number): string => String(+v.toFixed(1));
  const ALL: PlateSlot[] = [
    at({}), at({ at: 200 }), at({ side: 1, edge: 300, at: 0, len: 300, open: 3 }), at({ side: 3, edge: 500, at: 0, len: 180, open: 1 }), at({ side: 2, edge: 500, at: 300, len: 200, open: 2 }),
    at({ side: 0, at: 0, open: 1 }), at({ side: 0, at: 240, open: 2 }), at({ side: 3, edge: 500, depth: 300, through: true }), at({ side: 1, edge: 200 }), at({ side: 4, edge: 141.42 }),
  ];
  it('변과 크기가 같은 것끼리, 트인 끝은 그 끝부터의 길이로', () => {
    expect(slotTexts({ size: [500, 300, 18] }, ALL, n, 'mm').map(plainText)).toEqual([
      '왼쪽 변 홈 2개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 아래 끝에서 홈까지 40, 200 mm',
      '오른쪽 변 홈 1개: 끝에서 끝까지, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
      '아래쪽 변 홈 1개: 왼쪽 끝부터 길이 180, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
      '위쪽 변 홈 1개: 오른쪽 끝부터 길이 200, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
      '왼쪽 변 홈 1개: 아래 끝부터 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
      '왼쪽 변 홈 1개: 위 끝부터 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
      '아래쪽 변 홈 1개: 길이 60, 폭 10, 깊이 300(관통), 앞면에서 홈까지 4, 왼쪽 끝에서 홈까지 40 mm',
      '오른쪽 변(길이 200) 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 아래 끝에서 홈까지 40 mm',
      '비스듬한 변(길이 141.4) 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 왼쪽 끝에서 홈까지 40 mm',
    ]);
  });
  const ROUND: PlateSlot[] = [at({ round: true }), at({ round: true, at: 200 }), at({}), at({ side: 2, edge: 500, round: true, depth: 300, through: true })];
  const HALF: PlateSlot[] = [at({ side: 3, edge: 500, at: 0, open: 1, round: 'end' }), at({ side: 3, edge: 500, at: 440, open: 2, round: 'end' }), at({ side: 3, edge: 500, at: 0, open: 1 }), at({ side: 0, at: 0, open: 1, round: 'end' })];
  it('569차 한쪽 끝만 둥근 것은 트인 끝부터의 길이로, 네모난 것·두 끝이 둥근 것과 다른 마디로 적는다', () => {
    expect(slotTexts({ size: [500, 300, 18] }, HALF, n, 'mm').map(plainText)).toEqual([
      '아래쪽 변 한쪽 끝만 둥근 홈 1개: 왼쪽 끝부터 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
      '아래쪽 변 한쪽 끝만 둥근 홈 1개: 오른쪽 끝부터 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
      '아래쪽 변 홈 1개: 왼쪽 끝부터 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
      '왼쪽 변 한쪽 끝만 둥근 홈 1개: 아래 끝부터 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
    ]);
  });
  const MORE: PlateSlot[] = [
    at({ side: 3, edge: 500, round: 'end', tip: 1 }), at({ side: 3, edge: 500, round: 'end', tip: 2 }), at({ round: 'end', tip: 1 }), at({ round: 'end', tip: 2 }),
    at({ round: 'floor' }), at({ side: 2, edge: 500, round: 'floor' }), at({ side: 2, edge: 500, at: 0, len: 500, open: 3, round: 'floor' }),
    at({ joined: true }), at({ at: 200, joined: true }), at({ side: 3, edge: 500, at: 0, len: 500, open: 3, joined: true }),
  ];
  it('570차 두 끝이 막힌 채 한쪽만 둥근 것은 둥근 쪽을, 바닥이 둥근 것은 다른 마디로, 이어진 것은 끝에 「(이어짐)」을 적는다', () => {
    expect(slotTexts({ size: [500, 300, 18] }, [...MORE, at({})], n, 'mm').map(plainText)).toEqual([
      '아래쪽 변 한쪽 끝만 둥근 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 왼쪽 끝에서 홈까지 40 mm, 둥근 쪽은 왼쪽 끝',
      '아래쪽 변 한쪽 끝만 둥근 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 왼쪽 끝에서 홈까지 40 mm, 둥근 쪽은 오른쪽 끝',
      '왼쪽 변 한쪽 끝만 둥근 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 아래 끝에서 홈까지 40 mm, 둥근 쪽은 아래쪽 끝',
      '왼쪽 변 한쪽 끝만 둥근 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 아래 끝에서 홈까지 40 mm, 둥근 쪽은 위쪽 끝',
      '왼쪽 변 바닥이 둥근 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 아래 끝에서 홈까지 40 mm',
      '위쪽 변 바닥이 둥근 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 왼쪽 끝에서 홈까지 40 mm',
      '위쪽 변 바닥이 둥근 홈 1개: 끝에서 끝까지, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm',
      '왼쪽 변 홈 2개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 아래 끝에서 홈까지 40, 200 mm(이어짐)',
      '아래쪽 변 홈 1개: 끝에서 끝까지, 폭 10, 깊이 30, 앞면에서 홈까지 4 mm(이어짐)',
      '왼쪽 변 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 아래 끝에서 홈까지 40 mm',
    ]);
    // 이어진 것이 있을 때만 재는 법을 세부와 CSV의 비고에 적는다
    const note = '이어진 옆면 홈·구멍은 저마다 옆면에서 잰 깊이로 나눠 적음';
    const r: PlateRow = { names: ['가'], count: 1, size: [500, 300, 18], mats: [], edges: [], tags: [], nodes: [1], holes: 0, depths: [] };
    const bore: PlateBore = { on: [0, 1], side: 0, edge: 300, at: 50, z: 9, d: 8, depth: 30 };
    const cases: [Partial<PlateRow>, boolean][] = [[{ slots: [at({})] }, false], [{ slots: [at({ joined: true })] }, true], [{ bores: [bore] }, false], [{ bores: [{ ...bore, joined: true }] }, true]];
    for (const [x, on] of cases) expect([plateDetails({ ...r, ...x }, DEFAULT_UNITS).map(plainText).includes(note), platesCsv({ rows: [{ ...r, ...x }] }, DEFAULT_UNITS, 'ko').includes(note)]).toEqual([on, on]);
    expect(boreTexts({ size: [500, 300, 18] }, [bore, { ...bore, joined: true }], n, 'mm').map(plainText)).toEqual([0, 1].map((k) => `왼쪽 변 구멍 1개: 지름 8, 깊이 30, 앞면에서 9, 아래 끝에서 50 mm${k ? '(이어짐)' : ''}`));
  });
  it('567차 끝이 둥근 것은 네모난 것과 다른 마디로 적는다', () => {
    expect(slotTexts({ size: [500, 300, 18] }, ROUND, n, 'mm').map(plainText)).toEqual([
      '왼쪽 변 끝이 둥근 홈 2개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 아래 끝에서 홈까지 40, 200 mm',
      '왼쪽 변 홈 1개: 길이 60, 폭 10, 깊이 30, 앞면에서 홈까지 4, 아래 끝에서 홈까지 40 mm',
      '위쪽 변 끝이 둥근 홈 1개: 길이 60, 폭 10, 깊이 300(관통), 앞면에서 홈까지 4, 왼쪽 끝에서 홈까지 40 mm',
    ]);
  });
  it('세부는 여섯 갈래까지, CSV는 홈이 있는 목록에만 끝 칸으로 모두', () => {
    const r: PlateRow = { names: ['가'], count: 1, size: [500, 300, 18], mats: [], edges: [], tags: [], nodes: [1], holes: 0, depths: [], slots: ALL, side: true };
    expect(plateDetails(r, DEFAULT_UNITS).map(plainText).slice(-2)).toEqual(['옆면 홈 3갈래 더', '그 밖에 옆면에 구멍이나 홈이 더 있음(윤곽에 없음)']);
    const { slots, ...plain } = r;
    const head = (rows: PlateRow[]): string[] => platesCsv({ rows }, DEFAULT_UNITS, 'ko').split('\r\n')[0]!.split(',').slice(-3);
    const bores: PlateBore[] = [{ on: [0, 1], side: 0, edge: 300, at: 50, z: 9, d: 8, depth: 30 }];
    expect([head([plain]), head([r]), head([{ ...plain, bores }, r])]).toEqual([['"관통 구멍"', '"홈 깊이"', '"비고"'], ['"홈 깊이"', '"비고"', '"옆면 홈"'], ['"비고"', '"옆면 구멍"', '"옆면 홈"']]);
    const cell = platesCsv({ rows: [r] }, DEFAULT_UNITS, 'ko').split('\r\n')[1]!;
    expect([cell.match(/ 변/g)!.length, cell.includes('아래 끝에서 홈까지 40 / 200 mm')]).toEqual([9, true]);
    expect(slots).toHaveLength(10);
  });
  it.each([
    ['en', 'Left edge, slots: 2 – length 60, width 10, depth 30, front face to slot: 4, bottom end to slot: 40, 200 mm'],
    ['de', 'Linke Kante, Nuten: 2 – Länge 60, Breite 10, Tiefe 30, Vorderseite bis Nut: 4, unteres Ende bis Nut: 40, 200 mm'],
    ['ja', '左の辺の溝 2か所: 長さ 60、幅 10、深さ 30、表面から溝まで 4、下端から溝まで 40, 200 mm'],
    ['zh-CN', '左边槽 2 个：长 60，宽 10，深 30，正面到槽 4，下端到槽 40, 200 mm'],
  ])('%s', async (code, first) => {
    const was = location.pathname + location.search;
    const root = document.body.appendChild(document.createElement('div'));
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const said = slotTexts({ size: [500, 300, 18] }, ALL, n, 'mm').map(mixText);
      expect([said.length, said.filter((x) => /[가-힣]/.test(x)), said[0]]).toEqual([9, [], first]);
      // 567차: 끝이 둥근 것도 옮기고, 네모난 것과 다른 말이다
      const round = slotTexts({ size: [500, 300, 18] }, ROUND, n, 'mm').map(mixText);
      expect([round.length, round.filter((x) => /[가-힣]/.test(x)), new Set(round).size, said.includes(round[0]!)]).toEqual([3, [], 3, false]);
      const half = slotTexts({ size: [500, 300, 18] }, HALF, n, 'mm').map(mixText);
      expect([half.length, half.filter((x) => /[가-힣]/.test(x)), new Set([...half, ...round]).size]).toEqual([4, [], 7]);
      // 570차: 둥근 쪽·바닥이 둥근 것·이어진 것
      const more = slotTexts({ size: [500, 300, 18] }, MORE, n, 'mm').map(mixText);
      expect([more.length, more.filter((x) => /[가-힣]/.test(x)), new Set([...more, ...half, ...round, ...said]).size]).toEqual([9, [], 25]);
      const hid = [{}, { slots: ALL }].map((x) => mixText(plateDetails({ names: ['a'], count: 1, size: [500, 300, 18], mats: [], edges: [], tags: [], nodes: [1], holes: 0, depths: [], side: true, hidden: true, ...x }, DEFAULT_UNITS).at(-1)!));
      expect([hid.filter((x) => /[가-힣]/.test(x)), new Set(hid).size]).toEqual([[], 2]);
      const cut = [{ slope: true }, { tilt: true }].map((x) => mixText(plateDetails({ names: ['a'], count: 1, size: [500, 300, 18], mats: [], edges: [], tags: [], nodes: [1], holes: 0, depths: [], ...x }, DEFAULT_UNITS).at(-1)!));
      expect([cut.filter((x) => /[가-힣]/.test(x)), new Set(cut).size]).toEqual([[], 2]);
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
  it('567차: 넓은 면에서 비스듬히 깎은 데는 옆면과 갈라 적는다(세부 · CSV의 비고)', () => {
    const { slope: _, ...cut } = { ...r, tilt: true };
    expect(plateDetails(cut, DEFAULT_UNITS).map(plainText).slice(-2)).toEqual(['옆면에 구멍이나 홈이 있음(윤곽에 없음)', '넓은 면에 비스듬히 깎인 데가 있음(윤곽에 없음)']);
    const line = (x: PlateRow): string => platesCsv({ rows: [x] }, DEFAULT_UNITS, 'ko').split('\r\n')[1]!;
    expect(line(cut)).toContain('옆면에 구멍이나 홈이 있음(윤곽에 없음) · 넓은 면에 비스듬히 깎인 데가 있음(윤곽에 없음)');
    expect(line({ ...r, tilt: true })).toContain('옆면이 비스듬함(가장 바깥이 윤곽) · 넓은 면에 비스듬히 깎인 데가 있음(윤곽에 없음)');
    expect(line(r)).not.toContain('비스듬히 깎인');
  });
  it('568차: 속이 막힌 빈 데(세부 · CSV의 비고)', () => {
    const { slope: _, side: __, ...door } = { ...r, cavity: true };
    expect(plateDetails(door, DEFAULT_UNITS).map(plainText).slice(-2)).toEqual(['4번과 거울 모양', '속에 막힌 빈 데가 있음(크기는 바깥, 윤곽에 없음)']);
    const line = (x: PlateRow): string => platesCsv({ rows: [x] }, DEFAULT_UNITS, 'ko').split('\r\n')[1]!;
    expect(line(door)).toContain('"4번과 거울 모양 · 속에 막힌 빈 데가 있음(크기는 바깥, 윤곽에 없음)"');
    expect(line(r)).not.toContain('빈 데');
  });
  it('CSV: 독일어는 소수점 쉼표와 `;`, 수식으로 읽힐 이름은 막는다', () => {
    const line = (lang: string, names = r.names): string => platesCsv({ rows: [{ ...r, names }] }, { ...DEFAULT_UNITS, lengthUnit: 'cm' }, lang).split('\r\n')[1]!;
    expect(line('de', ['=나'])).toMatch(/^1;"'=나";5;72,025;56;1,81;"cm";/);
    expect(line('ko')).toContain('"가 / =나 / 다 / 라 / 마",5,72.025,56,1.81,"cm"');
    expect(line('ko')).toContain('"0.8 / 1.27"');
  });
});
