// @vitest-environment jsdom
/**
 * 561차: 앞 판과 견주기의 화면 몫(src/app/compareview.ts). 셈은 tests/compare561.test.ts.
 * (ㄱ) 실제 앱(실제 코어 뷰어 + 가짜 WebGL2)과 실제 해석 워커 모듈: 정보 탭에서 파일을 골라 켜고, 줄을 오가고, 갈래를 끄고, 3D에서 고르고, 끈다.
 *      끄면 켜기 전과 같다(카메라·그리기 방식·숨긴 구간·겉모습·그물 목록·숨긴 것·측정 기록)
 * (ㄴ) 글과 CSV, 견줄 수 없는 파일, 취소, 다른 문서 열기
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Viewer3d } from 'opencad-viewer3d';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { CMP, type CmpLook, type CmpRow } from '../../src/comparetypes';
import { compareCsv, overlayMesh, rowDetails, rowRanges, rowSegments, rowTitle, whatTexts, type CompareView } from '../../src/app/compareview';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';
import { plainText } from '../../src/app/filetext';
import { installLocalization, mixText } from '../../src/app/i18n';
import { DEFAULT_UNITS } from '../../src/app/units';
import { mfcOf, vffOf, type Ents, type Model } from '../twowriters';

// ───────────────────────── 모형 짝(mm로 적고 인치로 넣는다) ─────────────────────────

const inch = (mm: number): number => mm / 25.4;
const RING = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]];
const box = (w: number, d: number, h: number, mat = 0): Ents => {
  const [a, b, c] = [inch(w), inch(d), inch(h)];
  return { pts: [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, c], [a, 0, c], [a, b, c], [0, b, c]], faces: RING.map((l) => ({ loops: [l], mat })) };
};
const T = (x: number, y: number, z: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, inch(x), inch(y), inch(z), 1];
const guid = (n: number): Uint8Array => Uint8Array.from({ length: 16 }, (_, k) => (k * 17 + n * 31 + 7) & 255);
/** 선반을 70 mm 올리고, 손잡이를 빼고, 서랍을 더하고, 문의 재질을 바꾼 장 */
const cabinet = (now: boolean): Model => ({
  materials: [{ name: '흰 판', rgb: [240, 238, 232] }, { name: '참나무', rgb: [190, 140, 90] }, { name: '녹색', rgb: [70, 90, 80] }],
  layers: [{ name: 'Layer0' }],
  options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
  defs: [
    { name: '옆판', kind: 'component', ents: box(18, 560, 720) },
    { name: '선반', kind: 'component', ents: box(564, 540, 18, 1) },
    { name: '문', kind: 'component', ents: box(597, 18, 716, now ? 2 : 0) },
    { name: '손잡이', kind: 'component', ents: box(160, 24, 12, 1) },
    { name: '서랍', kind: 'component', ents: box(540, 500, 140, 1) },
  ],
  root: {
    insts: [
      { kind: 'component', def: 0, m: T(0, 0, 0), name: '왼쪽', guid: guid(1) },
      { kind: 'component', def: 0, m: T(582, 0, 0), name: '오른쪽', guid: guid(2) },
      { kind: 'component', def: 1, m: T(18, 10, now ? 420 : 350), name: '가운데 선반', guid: guid(3) },
      { kind: 'component', def: 2, m: T(0, -20, 0), name: '문짝', guid: guid(4) },
      now ? { kind: 'component', def: 4, m: T(30, 20, 120), name: '새 서랍', guid: guid(5) } : { kind: 'component', def: 3, m: T(220, -44, 640), name: '손잡이', guid: guid(6) },
    ],
  },
});
/** 562차: 주석과 장면이 든 장. 선반을 올리고, 치수 하나가 길어지고, 글을 고치고, 장면을 더하고 카메라를 바꿨다 */
const noted = (now: boolean): Model => {
  const m = cabinet(false);
  if (now) m.root.insts![2]!.m = T(18, 10, 420);
  const cam = (x: number) => ({ eye: [inch(x), inch(-3000), inch(1200)] as [number, number, number], target: [inch(300), inch(280), inch(360)] as [number, number, number], up: [0, 0, 1] as [number, number, number], fov: 35 });
  return {
    ...m,
    layers: [{ name: 'Layer0' }, { name: '설명' }],
    root: {
      ...m.root,
      texts: [{ text: now ? '상부장 A-2' : '상부장 A-1', type: 1, at: [inch(300), 0, inch(720)], leader: [4, -4, 6] }, { text: '도면 제목', type: 0, screen: [0.1, 0.1] }],
      dims: [{ start: [0, 0, 0], end: [inch(now ? 650 : 600), 0, 0], normal: [0, 0, 1], xaxis: [1, 0, 0], alignment: 0, offset: -8 }],
      guides: [{ point: [0, 0, inch(850)], dir: [1, 0, 0] }],
      sections: [{ plane: [0, 1, 0, -inch(280)], name: '정면도', symbol: '1' }],
    },
    pages: [{ name: '정면', camera: cam(300), layers: [] }, { name: '비스듬', camera: cam(now ? 2500 : 1800), layers: now ? [1] : [] }, ...(now ? [{ name: '새 장면', camera: cam(-900) }] : [])],
  };
};
const NOW = vffOf(cabinet(true));
const WAS = vffOf(cabinet(false));
const WAS_OLD = mfcOf(cabinet(false));

// ───────────────────────── 앱을 세우는 틀(cancel349와 같은 꼴) ─────────────────────────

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
    if (data.type === 'compare' && FakeWorker.hold) return;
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
  renderMode: string;
  measureLog: unknown[];
  measureTool: { dispose(): void } | null;
  hiddenRanges: Map<number, unknown>;
  els: { notice: HTMLElement; busy: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<boolean>;
  compare(file: File): void;
  showInfoTab(): void;
  setRenderMode(m: string): void;
  setNodeVisible(n: number, on: boolean): void;
  onPick(p: unknown): void;
}
let a: Inner;
const undo: (() => void)[] = [];
/** 저장한 파일: 이름과 내용 */
const saved: [string, Blob][] = [];
let lastBlob: Blob | null = null;

const view = (): CompareView | undefined => a.doc?.compare;
const $ = (q: string): HTMLElement | null => document.querySelector<HTMLElement>(q);
const rows = (): string[] => [...document.querySelectorAll<HTMLElement>('.cmp-row')].map((b) => `${b.querySelector('.cmp-what')!.textContent} ${b.querySelector('.cmp-name')!.textContent}`);
const row = (name: string): HTMLButtonElement => [...document.querySelectorAll<HTMLButtonElement>('.cmp-row')].find((b) => b.querySelector('.cmp-name')!.textContent === name)!;
const file = (bytes: Uint8Array, name: string): File => new File([bytes as BlobPart], name);
const ids = (): string[] => a.viewer.scene!.meshes.map((m) => m.id);
const looks = (): string => JSON.stringify([...a.doc!.scene.meshes, ...a.doc!.scene.lines].map((m) => a.viewer.itemLook(m.id)));
/** 켜기 전후에 같아야 하는 것 */
const state = (): string =>
  JSON.stringify([a.viewer.getCamera(), a.renderMode, a.viewer.getRenderMode(), ids(), looks(), [...a.hiddenRanges], [...a.doc!.hiddenNodes], a.doc!.selection, a.measureLog.length, a.viewer.fitBounds]);

async function open(bytes: Uint8Array, name: string): Promise<void> {
  void a.openFile(file(bytes, name));
  await until(() => a.doc?.name === name && !a.busy && !!a.els.busy.hidden, `${name} 여는 중`);
}
async function start(bytes: Uint8Array = WAS, name = 'was.skp'): Promise<void> {
  const old = view();
  a.compare(file(bytes, name));
  await until(() => view() !== old && !!$('.cmp-other'), '견주는 중');
}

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
  await open(NOW, 'now.skp');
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

describe('561차 앞 판과 견주기 — 실제 앱', () => {
  it('정보 탭에서 파일을 고르면 견주기 탭과 덧그림이 켜지고, 끄면 켜기 전과 같다', async () => {
    a.showInfoTab();
    a.setRenderMode('monochrome');
    const before = state();
    const click = vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
    try {
      [...document.querySelectorAll<HTMLButtonElement>('.file-acts button')].find((b) => b.textContent === '앞 판과 견주기…')!.click();
      expect(click).toHaveBeenCalledTimes(1);
      const input = click.mock.contexts[0] as HTMLInputElement;
      expect([input.type, input.isConnected]).toEqual(['file', true]);
      Object.defineProperty(input, 'files', { value: [file(WAS, 'was.skp')] });
      input.dispatchEvent(new Event('change'));
      expect(input.isConnected).toBe(false);
    } finally {
      click.mockRestore();
    }
    await until(() => !!$('.cmp-row'), '견주는 중');
    expect($('.ptab.on')!.textContent).toBe('견주기');
    expect(rows()).toEqual(['더해짐 새 서랍', '빠짐 손잡이', '옮김 가운데 선반', '재질 바뀜 문짝']);
    expect($('.cmp-status')!.textContent).toBe('차이 4건 · 그대로인 그룹·컴포넌트 2개');
    // 색이 보이지 않는 방식(단색)은 견주는 동안만 바꾼다
    expect(a.renderMode).toBe('shadedEdges');
    expect(ids().slice(-4)).toEqual(['cmp-add', 'cmp-rem', 'cmp-chg', 'cmp-old']);
    expect(a.viewer.itemLook(a.doc!.scene.meshes[0]!.id)?.opacity).toBeLessThan(0.5);
    // 덧그림이 대신 그리는 서랍·선반은 문서 쪽을 가린다(옆판·문은 그대로 — 문은 면만 덧칠한다)
    expect(a.hiddenRanges.size).toBeGreaterThan(0);
    const cam = JSON.stringify(a.viewer.getCamera());
    $('.cmp-next')!.click();
    $('.cmp-next')!.click();
    frame();
    expect(JSON.stringify(a.viewer.getCamera())).not.toBe(cam);
    // 다 쓴 워커는 끝낸다
    expect(FakeWorker.all.filter((w) => w.asked.includes('compare')).every((w) => w.terminated)).toBe(true);
    $('.cmp-off')!.click();
    frame();
    expect(view()).toBeUndefined();
    expect($('.ptab.on')!.textContent).toBe('정보');
    expect(state()).toBe(before);
    a.setRenderMode('shadedEdges');
  });

  it('줄을 누르면 문서에서 그 그룹을 고르고 세부를 보인다. 빠진 것은 고르지 않고 강조만 한다', async () => {
    await start();
    const lit = vi.spyOn(a.viewer, 'setHighlightSegments');
    try {
      row('가운데 선반').click();
      expect(a.doc!.selection).not.toBeNull();
      expect($('.cmp-here')!.textContent).toContain('옮긴 거리 70 mm (X 0, Y 0, Z 70)');
      expect(row('가운데 선반').getAttribute('aria-current')).toBe('true');
      expect($('.cmp-at')!.textContent).toBe('3 / 4');
      expect(lit.mock.lastCall![0]!.length).toBeGreaterThan(0);
      row('손잡이').click();
      expect(a.doc!.selection).toBeNull();
      expect(lit.mock.lastCall![0]!.length).toBeGreaterThan(0);
      // 재질만 바뀐 면은 모서리가 없어 면의 테두리를 강조한다
      row('문짝').click();
      expect($('.cmp-here')!.textContent).toContain('재질 흰 판 → 녹색');
      expect(lit.mock.lastCall![0]!.length).toBe(6 * 24);
    } finally {
      lit.mockRestore();
    }
  });

  it('3D에서 덧그림을 누르면 그 차이로 가고, 다른 것을 고르면 지금 차이를 놓는다', async () => {
    await start();
    a.showInfoTab();
    const pick = (id: string, index: number): void => a.onPick({ kind: 'mesh', id, index, raw: index, point: [0, 0, 0] });
    pick('cmp-rem', 0);
    expect($('.ptab.on')!.textContent).toBe('견주기');
    expect(row('손잡이').getAttribute('aria-current')).toBe('true');
    pick(a.doc!.scene.meshes[0]!.id, 0);
    expect(document.querySelector('.cmp-row[aria-current]')).toBeNull();
    expect($('.cmp-at')!.textContent).toBe('– / 4');
  });

  it('갈래를 끄면 목록과 덧그림에서 빠지고 문서의 그 그룹이 다시 보인다. 문서에서 숨긴 그룹의 덧그림도 숨는다', async () => {
    await start();
    const hide = vi.spyOn(a.viewer, 'setHiddenRanges');
    const last = (id: string): unknown => hide.mock.calls.filter(([x]) => x === id).at(-1)?.[1] ?? null;
    try {
      const covered = JSON.stringify([...a.hiddenRanges]);
      const add = document.querySelector<HTMLInputElement>('input[aria-label="더해짐"]')!;
      add.click();
      expect(rows()).toEqual(['빠짐 손잡이', '옮김 가운데 선반', '재질 바뀜 문짝']);
      expect(last('cmp-add')).toMatchObject({ prims: [{ start: 0, count: 12 }], edges: [{ start: 0, count: 12 }] });
      expect(JSON.stringify([...a.hiddenRanges]).length).toBeLessThan(covered.length);
      add.click();
      expect(last('cmp-add')).toBeNull();
      expect(JSON.stringify([...a.hiddenRanges])).toBe(covered);
      // 숨기기: 새 서랍 노드
      const t = a.doc!.tree!;
      const n = t.names.indexOf('새 서랍');
      expect(n).toBeGreaterThanOrEqual(0);
      a.setNodeVisible(n, false);
      expect(last('cmp-add')).toMatchObject({ prims: [{ start: 0, count: 12 }] });
      a.setNodeVisible(n, true);
      expect(last('cmp-add')).toBeNull();
    } finally {
      hide.mockRestore();
    }
  });

  it('같은 파일이면 달라진 것이 없고 3D 보기를 바꾸지 않는다. 2020 이하로 적은 앞 판과도 같은 답이다', async () => {
    const before = state();
    await start(NOW, 'same.skp');
    expect($('.cmp-status')!.textContent).toBe('달라진 것이 없습니다.');
    expect(state()).toBe(before);
    await start(WAS_OLD, 'was-old.skp');
    expect(rows()).toEqual(['더해짐 새 서랍', '빠짐 손잡이', '옮김 가운데 선반', '재질 바뀜 문짝']);
  });

  it('SketchUp 파일이 아니면 까닭을 알리고, 견주는 동안 그만두면 워커를 끝낸다', async () => {
    const before = state();
    await start(new TextEncoder().encode('이것은 글 파일입니다'), 'memo.skp');
    expect($('.cmp-status')!.getAttribute('role')).toBe('alert');
    expect($('.cmp-status')!.textContent).toContain('memo.skp');
    FakeWorker.hold = true;
    a.compare(file(WAS, 'slow.skp'));
    await until(() => !!document.querySelector('.pbody progress'), '진행 막대');
    const w = FakeWorker.all.at(-1)!;
    expect([$('.cmp-off')!.textContent, w.terminated]).toEqual(['취소', false]);
    $('.cmp-off')!.click();
    expect([w.terminated, view()]).toEqual([true, undefined]);
    expect(state()).toBe(before);
  });

  it('견주는 동안 다른 문서를 열면 견주기는 끝나고 새 문서에는 덧그림이 없다', async () => {
    await start();
    FakeWorker.hold = true;
    a.compare(file(WAS, 'slow.skp'));
    await until(() => FakeWorker.all.at(-1)!.asked.includes('compare'), '견주기 시작');
    const w = FakeWorker.all.at(-1)!;
    FakeWorker.hold = false;
    await open(NOW, 'next.skp');
    expect(w.terminated).toBe(true);
    expect(view()).toBeUndefined();
    expect(ids().some((id) => id.startsWith('cmp-'))).toBe(false);
    expect($('#ptab-cmp')).toBeNull();
  });

  it('CSV: 줄마다 달라진 것·옮긴 거리·재질 앞뒤, 파일 이름은 지금 문서에서', async () => {
    await start();
    saved.length = 0;
    $('.cmp-csv')!.click();
    expect(saved.map(([n]) => n)).toEqual([`${a.doc!.name.replace(/\.skp$/, '')}-compare.csv`]);
    const lines = new TextDecoder('utf-8', { ignoreBOM: true }).decode(await saved[0]![1].arrayBuffer()).split('\r\n');
    expect(lines[0]!.startsWith('\ufeff"달라진 것","이름","정의"')).toBe(true);
    expect(lines).toHaveLength(6);
    expect(lines[3]).toContain('"옮김","가운데 선반","선반","",1,70,0,0,70');
    expect(lines[4]).toContain('"흰 판","녹색"');
    expect(new Set(lines.slice(0, 5).map((l) => l.split(',').length)).size).toBe(1);
  });
});

describe('562차 주석과 장면 — 실제 앱', () => {
  const ALL = ['옮김 가운데 선반', '글 바뀜 문자 상부장 A-2', '잰 값 바뀜 · 옮김 치수', '더해짐 장면 새 장면', '카메라 바뀜 · 보이는 태그 바뀜 장면 비스듬'];
  const box = (label: string): HTMLInputElement | null => document.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);

  it('같은 모형은 2020 이하로 적은 것과도 줄이 없고, 달라진 주석과 장면은 형상 줄 뒤에 온다', async () => {
    await open(vffOf(noted(true)), 'noted.skp');
    await start(vffOf(noted(true)), 'same.skp');
    expect($('.cmp-status')!.textContent).toBe('달라진 것이 없습니다.');
    await start(mfcOf(noted(true)), 'same-old.skp');
    expect(rows()).toEqual([]);
    await start(vffOf(noted(false)));
    expect(rows()).toEqual(ALL);
    await start(mfcOf(noted(false)));
    expect(rows()).toEqual(ALL);
  });

  it('갈래째 끄면 그 줄과 덧그림만 빠지고, 문서의 그룹은 그대로다', async () => {
    await start(vffOf(noted(false)));
    const covered = JSON.stringify([...a.hiddenRanges]);
    const hide = vi.spyOn(a.viewer, 'setHiddenRanges');
    try {
      box('문자·치수·단면·보조선')!.click();
      expect(rows()).toEqual([ALL[0], ALL[3], ALL[4]]);
      expect((hide.mock.calls.filter(([x]) => x === 'cmp-chg').at(-1)?.[1] as { edges: unknown[] }).edges).toHaveLength(1);
      expect(JSON.stringify([...a.hiddenRanges])).toBe(covered);
      box('장면·스타일')!.click();
      expect(rows()).toEqual([ALL[0]]);
      box('그룹·형상·재질')!.click();
      expect(rows()).toEqual([]);
      // 형상을 끄면 문서의 선반이 다시 보인다
      expect(JSON.stringify([...a.hiddenRanges]).length).toBeLessThan(covered.length);
      for (const l of ['문자·치수·단면·보조선', '장면·스타일', '그룹·형상·재질']) box(l)!.click();
      expect(rows()).toEqual(ALL);
      expect(JSON.stringify([...a.hiddenRanges])).toBe(covered);
    } finally {
      hide.mockRestore();
    }
  });

  it('문자 줄은 세부와 강조만(그룹을 고르지 않는다), 장면 줄은 그 장면의 카메라로 가고 끄면 돌아온다', async () => {
    const before = state();
    await start(vffOf(noted(false)));
    const seg = vi.spyOn(a.viewer, 'setHighlightSegments');
    try {
      row('문자 상부장 A-2').click();
      expect($('.cmp-here')!.textContent).toContain('글 상부장 A-1 → 상부장 A-2');
      expect(a.doc!.selection).toBeNull();
      expect((seg.mock.calls.at(-1)![0] as Float32Array).length).toBeGreaterThan(0);
      row('치수').click();
      expect($('.cmp-here')!.textContent).toContain('잰 값 600 mm → 650 mm');
      row('장면 비스듬').click();
      expect($('.cmp-here')!.textContent).toContain('새로 숨긴 태그 설명');
      const tags = [...a.doc!.hiddenTags];
      const b = a.viewer.getCamera();
      row('장면 새 장면').click();
      const c = a.viewer.getCamera();
      expect(c.yaw).not.toBeCloseTo(b.yaw, 2);
      // 장면을 켜는 것이 아니라 카메라만 본다
      expect([...a.doc!.hiddenTags]).toEqual(tags);
    } finally {
      seg.mockRestore();
    }
    view()!.stop();
    expect(state()).toBe(before);
  });

  it('장면만 바뀌었으면 문서를 옅게 하지 않는다. 갈래가 하나면 고르는 칸도 없다', async () => {
    const was = noted(true);
    was.pages!.pop();
    await start(vffOf(was));
    expect(rows()).toEqual(['더해짐 장면 새 장면']);
    expect([box('장면·스타일'), box('더해짐')?.checked]).toEqual([null, true]);
    expect(a.viewer.itemLook(a.doc!.scene.meshes[0]!.id)?.opacity ?? null).toBeNull();
    expect(a.viewer.scene!.meshes.some((m) => m.id.startsWith('cmp-'))).toBe(false);
  });
});

/** 564차: 그림자·축·켜진 단면·스타일·글꼴이 든 모형. now면 넷을 다 바꾸고 글꼴을 한꺼번에 바꾼다 */
const styled = (now: boolean): Model => {
  const m = noted(true);
  const render = { background: (now ? [40, 44, 52] : [255, 255, 255]) as [number, number, number], foreground: [0, 0, 0] as [number, number, number], front: [255, 255, 255] as [number, number, number], back: [160, 170, 180] as [number, number, number] };
  const shadow = { time: Date.UTC(2026, 5, 21, now ? 17 : 13, 30) / 1000, city: '', country: '', lon: 126.978, lat: 37.5665, tz: 9, north: [0, 1, 0] as [number, number, number], light: 80, dark: 45, display: true };
  return {
    ...m,
    fonts: [{ face: 'Arial', points: 12 }, { face: 'Malgun Gothic', points: 14, bold: true }],
    textDefaults: { font: now ? 1 : 0, color: [0, 0, 0], leaderColor: [0, 0, 0], leaderType: 2, arrow: 2 },
    // 2020 이하 꼴의 쓰개는 치수 색을 늘 적으므로 두 꼴이 같은 것을 적게 한다
    dimDefaults: { color: [0, 0, 0], arrow: 3, aligned: false, textPos: 1 },
    root: { ...m.root, sections: [...m.root.sections!, { plane: [0, 0, 1, -inch(400)], name: '평면도', symbol: '2' }] },
    render: { ...render, background: [255, 255, 255] },
    pages: [{ name: '정면', camera: m.pages![0]!.camera!, render, shadow, axes: [now ? inch(600) : 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], sections: [{ index: now ? 1 : 0 }] }],
  };
};
describe('564차 그림자·축·켜진 단면·스타일·글꼴 — 실제 앱', () => {
  it('장면 한 줄에 달라진 것을 모두 적고, 글꼴이 똑같이 바뀐 글은 한 줄로 묶는다. 두 꼴의 앞 판에서 같은 답이다', async () => {
    await open(vffOf(styled(true)), 'styled.skp');
    for (const was of [vffOf(styled(false)), mfcOf(styled(false))]) {
      await start(was);
      expect(rows()).toEqual(['글꼴 바뀜 문자 2개', '그림자 바뀜 · 그리기 축 바뀜 · 켜진 단면 바뀜 · 스타일 바뀜 장면 정면']);
      row('장면 정면').click();
      expect([...document.querySelectorAll('.cmp-here li')].map((x) => x.textContent)).toEqual(['그림자 날짜·시각 2026-06-21 13:30 → 2026-06-21 17:30', '그리기 축 원점 (0, 0, 0) mm → (600, 0, 0) mm', '켜진 단면 정면도 → 평면도', '배경 #ffffff → #282c34']);
      row('문자 2개').click();
      expect($('.cmp-here')!.textContent).toContain('글꼴 Arial 12 pt → Malgun Gothic 14 pt 굵게');
      expect($('.psec')!.textContent).not.toContain('견주지 못한 것');
    }
  });

  it('그룹이 하나도 없는 모형에는 모형이 커서 구성 나무가 없다고 하지 않는다', async () => {
    const flat = (w: number): Uint8Array => vffOf({ materials: [{ name: '흰 판', rgb: [240, 238, 232] }], options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]], defs: [], root: box(w, 300, 18) });
    await open(flat(600), 'flat.skp');
    expect(a.doc!.tree).toBeNull();
    await start(flat(500));
    expect(rows()).toHaveLength(1);
    const said = (): boolean => [...document.querySelectorAll('.psec .hint')].some((x) => x.textContent!.startsWith('모형이 커서 구성 나무가 없어'));
    expect(said()).toBe(false);
    a.doc!.outlineSkipped = 600_000;
    await start(flat(500));
    expect(said()).toBe(true);
    await open(vffOf(styled(true)), 'styled.skp');
  });

  it('한쪽 파일에 값이 없어 견주지 못한 것은 줄이 아니라 안내로 알린다', async () => {
    const bare = styled(true);
    delete bare.textDefaults;
    delete bare.fonts;
    delete bare.render;
    await start(vffOf(bare), 'bare.skp');
    expect(rows()).toEqual([]);
    expect($('.cmp-status')!.textContent).toBe('달라진 것이 없습니다.');
    expect([...document.querySelectorAll('.psec .hint')].map((x) => x.textContent)).toContain('한쪽 파일에 값이 없어 견주지 못한 것: 글꼴 2 · 색 2 · 스타일 1');
  });
});

// ───────────────────────── 글과 그물 ─────────────────────────

const ROW: CmpRow = { what: 0, kind: 'component', name: '', def: '문', path: [], placed: 1, nodes: [] };
const said = (r: Partial<CmpRow>, u = DEFAULT_UNITS): string[] => rowDetails({ ...ROW, ...r }, u).map(plainText);

describe('561차 견준 줄의 글', () => {
  it('길이는 문서 단위로, 0.1 mm까지 보이게 적는다', () => {
    expect(said({ moved: 0.36, shift: [0.36, 0, 0] })[0]).toBe('옮긴 거리 0.4 mm (X 0.4, Y 0, Z 0)');
    expect(said({ moved: 12.7, shift: [12.7, 0, 0] }, { ...DEFAULT_UNITS, lengthUnit: 'inch' })[0]).toBe('옮긴 거리 0.5 in (X 0.5, Y 0, Z 0)');
    expect(said({ size: [[600, 18, 720], [700, 18, 720]] })).toEqual(['크기 600 × 18 × 720 mm → 700 × 18 × 720 mm']);
    expect(said({ turn: 90, axis: 'Z', mirror: true })).toEqual(['돌린 각 90° (Z)', '뒤집힘(거울상)']);
  });
  it('이름이 없는 것·재질 없음·태그 없음은 앱 글로, 파일이 적은 이름은 그대로', () => {
    expect(plainText(rowTitle({ ...ROW, def: '' }))).toBe('(이름 없음)');
    expect(rowTitle({ ...ROW, name: '재질 바뀜' })).toEqual([{ file: '재질 바뀜' }]);
    expect(said({ mat: ['', '참나무'], tag: ['문', ''] })).toEqual(['재질 기본 재질 → 참나무', '태그 문 → 태그 없음']);
    expect(said({ name: '문 1', placed: 3, path: ['장', '문'] })).toEqual(['정의 문', '놓인 것 3', '감싼 그룹 장 › 문']);
    expect(whatTexts({ ...ROW, what: CMP.MOVED | CMP.TAG | CMP.HIDDEN, hidden: [false, true] })).toEqual(['옮김', '태그 바뀜', '숨김']);
    expect(plainText(rowTitle({ ...ROW, kind: 'tags', rename: ['가', '나'] }))).toBe('태그 나');
  });
  it('562차: 주석과 장면의 이름과 세부', () => {
    const title = (r: Partial<CmpRow>): string => plainText(rowTitle({ ...ROW, def: '', ...r }));
    expect([title({ kind: 'text', name: '싱크대' }), title({ kind: 'text' }), title({ kind: 'dim' }), title({ kind: 'dim', name: '약 1 m' }), title({ kind: 'section', name: 'A' }), title({ kind: 'guide' }), title({ kind: 'scene', name: '정면' })]).toEqual(['문자 싱크대', '문자 (이름 없음)', '치수', '치수 약 1 m', '단면 A', '보조선', '장면 정면']);
    expect(said({ kind: 'dim', def: '', value: [600, 650.25] })).toEqual(['잰 값 600 mm → 650.3 mm']);
    expect(said({ kind: 'dim', def: '', value: [600] })).toEqual(['잰 값 600 mm']);
    expect(said({ kind: 'dim', def: '', text: ['', '약 1 m'] })).toEqual(['글 없음 → 약 1 m']);
    expect(said({ kind: 'scene', def: '', seen: ['벽', ''], unseen: ['가구'] })).toEqual(['새로 보이는 태그 벽, 태그 없음', '새로 숨긴 태그 가구']);
    expect(whatTexts({ ...ROW, kind: 'dim', what: CMP.SIZE | CMP.TEXT })).toEqual(['잰 값 바뀜', '글 바뀜']);
    const line = compareCsv({ rows: [{ ...ROW, def: '', kind: 'text', what: CMP.TEXT, name: '=뒤', text: ['앞', '=뒤'] }] }, DEFAULT_UNITS, 'ko').split('\r\n')[1]!;
    expect(line).toContain('"글 바뀜","문자 =뒤"');
    expect(line).toContain('"글 앞 → =뒤"');
  });
  it('564차: 바뀐 겉모습의 글', () => {
    const see = (looks: CmpRow['looks'], u = DEFAULT_UNITS): string[] => said({ kind: 'scene', def: '', looks }, u);
    expect(see([['shadow', false, true], ['sun', true, false], ['light', [80, 45], [60, 45]], ['place', [37.5665, 126.978], [-35, -70]], ['tz', 9, -3.5], ['north', 0, 30.25]])).toEqual(['그림자 보이기 끔 → 켬', '해로 음영 칠하기 켬 → 끔', '밝음·어둠 80·45 → 60·45', '위도·경도 37.5665° N, 126.9780° E → 35.0000° S, 70.0000° W', '시간대 UTC+9 → UTC−3:30', '북쪽 각 0° → 30.25°']);
    expect(see([['keepShadow', false, true], ['keepAxes', true, false], ['turn', null, 45], ['cut', [], ['', 'A']]])).toEqual(['그림자 설정 기억 안 함 → 기억함', '그리기 축 기억함 → 기억 안 함', '그리기 축을 돌린 각 45°', '켜진 단면 없음 → (이름 없음), A']);
    expect(see([['origin', [0, 0, 0], [25.4, 0, 12.7]]], { ...DEFAULT_UNITS, lengthUnit: 'inch' })).toEqual(['그리기 축 원점 (0, 0, 0) in → (1, 0, 0.5) in']);
    expect(see([['style', '가', '나'], ['faceStyle', 'textured', 'hiddenLine'], ['edgeColorMode', 'same', 'material'], ['sky', null, '#6496ff'], ['profileWidth', 3, 5], ['fogColor', null, '#c8c8d2'], ['fogRange', [-1, -1], [1000, 5000]]])).toEqual(['스타일 가 → 나', '면 스타일 음영 → 숨은 선', '모서리 색 방식 모두 같게 → 재질별', '하늘 끔 → #6496ff', '외곽선 굵기 3 → 5', '안개 색 배경 → #c8c8d2', '안개 거리 자동 ~ 자동 mm → 1000 ~ 5000 mm']);
    expect([plainText(rowTitle({ ...ROW, kind: 'style', def: '', name: '밤' })), plainText(rowTitle({ ...ROW, kind: 'dim', def: '', count: 1200 }))]).toEqual(['모형 스타일', '치수 1,200개']);
    const font = { face: 'Arial', bold: false, italic: true, height: 50.8 };
    const line = compareCsv({ rows: [{ ...ROW, def: '', kind: 'text', what: CMP.FONT | CMP.COLOR, name: '문', font: [font, { ...font, italic: false }], color: ['#000000', '#ff0000'] }] }, DEFAULT_UNITS, 'ko').split('\r\n')[1]!;
    expect(line).toContain('"글꼴 바뀜 · 색 바뀜","문자 문"');
    expect(line).toContain('"색 #000000 → #ff0000 · 글꼴 Arial 50.8 mm 기울임 → Arial 50.8 mm"');
  });
  it('572차: 지시선 · 화살표 · 치수 글 놓기, 보이는 면·모서리와 음영', () => {
    const say = (r: Partial<CmpRow>): string[] => rowDetails({ ...ROW, def: '', ...r }, DEFAULT_UNITS).map(mixText);
    expect(say({ kind: 'text', what: CMP.MARK, leader: [true, false] })[0]).toBe('지시선 있음 → 없음');
    expect(say({ kind: 'dim', what: CMP.MARK | CMP.PLACE, arrow: ['closed', 'slash'], place: ['screen', 'above'] }).slice(0, 2)).toEqual(['화살표 닫힌 화살표 → 사선', '치수 글 놓기 화면에 맞춤 → 치수선 위']);
    const r = { what: CMP.DRAWN | CMP.SHADE, drawn: { faces: [0, 1], edges: [12, 0] } as CmpRow['drawn'], shaded: 3 };
    expect([say(r).slice(0, 3), whatTexts({ ...ROW, ...r })]).toEqual([['안 보이게 된 모서리 12', '보이게 된 면 1', '음영이 달라진 면 3'], ['보이는 면·모서리 바뀜', '음영 바뀜']]);
    expect(compareCsv({ rows: [{ ...ROW, ...r }] }, DEFAULT_UNITS, 'ko')).toContain('안 보이게 된 모서리 12 · 보이게 된 면 1 · 음영이 달라진 면 3');
  });
  it('CSV: 수식으로 읽힐 이름을 막고, 독일어는 소수 쉼표와 쌍반점', () => {
    const r: CmpRow = { ...ROW, name: '=1+1', what: CMP.MOVED, moved: 1.5, shift: [1.5, 0, 0] };
    const line = (lang: string): string => compareCsv({ rows: [r] }, DEFAULT_UNITS, lang).split('\r\n')[1]!;
    expect(line('ko')).toContain('"\'=1+1","문","",1,1.5,1.5,0,0');
    expect(line('de')).toContain('"\'=1+1";"문";"";1;1,5;1,5;0;0');
  });
});

describe('564차 바뀐 겉모습의 글 — 네 언어', () => {
  it.each(['en', 'de', 'ja', 'zh-CN'])('%s: 값의 이름과 값에 한국어가 남지 않는다', async (code) => {
    const was = location.pathname + location.search;
    const root = document.body.appendChild(document.createElement('div'));
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const onOff = (['keepShadow', 'shadow', 'sun', 'onFaces', 'onGround', 'keepAxes', 'keepCut', 'keepStyle', 'xray', 'edges', 'profiles', 'backEdges', 'hiddenGeometry', 'hiddenObjects', 'axes', 'texts', 'dimensions', 'guides', 'sectionPlanes', 'sectionCuts', 'sectionFill', 'colorByTag', 'fog'] as const).map((k): CmpLook => [k, false, true]);
      const looks: CmpLook[] = [
        ...onOff, ['time', 1782048600, 1798761600], ['light', [80, 45], [60, 45]], ['place', [37.5665, 126.978], [-35, -70]], ['tz', 9, -3.5], ['north', 0, 30.25], ['origin', [0, 0, 0], [600, 0, 0]], ['turn', null, 45],
        ['cut', [], ['', 'A']], ['style', 'A', 'B'], ['profileWidth', 3, 5], ['edgeColor', '#000000', '#ff0000'], ['background', '#ffffff', '#000000'], ['sky', null, '#6496ff'], ['ground', null, '#6496ff'], ['front', '#ffffff', '#000000'], ['back', '#ffffff', '#000000'],
        ['fogColor', null, '#c8c8d2'], ['fogRange', [-1, -1], [1000, 5000]],
        ...['wireframe', 'hiddenLine', 'monochrome', 'shaded', 'textured'].map((v): CmpLook => ['faceStyle', v, 'textured']), ...['material', 'axis'].map((v): CmpLook => ['edgeColorMode', v, 'same']),
      ];
      const font = { face: 'Arial', bold: true, italic: true, size: 12 };
      const rows: CmpRow[] = [{ ...ROW, kind: 'scene', name: '', def: '', what: -1 & ~(CMP.ADDED | CMP.REMOVED), looks }, { ...ROW, kind: 'text', name: 'A', def: '', what: CMP.FONT | CMP.COLOR, font: [font, { ...font, bold: false }], color: ['#000000', '#ff0000'] }, { ...ROW, kind: 'style', name: 'A', def: '' }, { ...ROW, kind: 'dim', name: '', def: '', count: 3 }, ...(['none', 'slash', 'dot', 'closed', 'open'] as const).map((v): CmpRow => ({ ...ROW, kind: 'text', name: 'A', def: '', what: CMP.MARK, leader: [v === 'dot', v !== 'dot'], arrow: [v, 'dot'] })), ...(['screen', 'center', 'above', 'outside'] as const).map((v): CmpRow => ({ ...ROW, kind: 'dim', name: 'A', def: '', what: CMP.PLACE, place: [v, 'above'] })), { ...ROW, name: 'A', def: '', what: CMP.DRAWN | CMP.SHADE, drawn: { faces: [1, 2], edges: [3, 4] }, shaded: 5 }];
      const said = rows.flatMap((r) => [mixText(rowTitle(r)), ...whatTexts(r).map((x) => mixText([x])), ...rowDetails(r, DEFAULT_UNITS).map(mixText)]);
      expect(said.length).toBeGreaterThan(looks.length);
      expect(said.filter((x) => /[가-힣]/.test(x))).toEqual([]);
    } finally {
      dispose?.();
      root.remove();
      history.replaceState(null, '', was);
    }
  });
});

describe('561차 덧그림의 구간', () => {
  it('줄마다 구간을 모으고 이웃한 구간은 잇는다', () => {
    const list = Uint32Array.of(0, 5, 4, 2, 10, 5, 12, 7);
    expect(rowRanges(list, 20, (k) => k === 5)).toEqual([{ start: 0, count: 4 }, { start: 10, count: 2 }]);
    expect(rowRanges(list, 20, (k) => k !== 5)).toEqual([{ start: 4, count: 6 }, { start: 12, count: 8 }]);
    expect(rowRanges(new Uint32Array(0), 0, () => true)).toEqual([]);
  });
  it('면이 없는 갈래는 선만 그리되 범위는 선의 상자다', () => {
    const none = { positions: new Float32Array(0), indices: new Uint32Array(0), tris: new Uint32Array(0) };
    const m = overlayMesh('old', { ...none, edges: Float32Array.of(0, 0, 0, 1, 2, 3), segs: Uint32Array.of(0, 0) }, [10, 0, 0])!;
    expect([[...m.positions], [...m.indices!], m.origin]).toEqual([[0, 0, 0, 1, 2, 3], [0, 1, 1], [10, 0, 0]]);
    expect(overlayMesh('rem', { ...none, edges: new Float32Array(0), segs: new Uint32Array(0) }, [0, 0, 0])).toBeNull();
  });
  it('모서리가 없는 줄은 면의 바깥 테두리(함께 쓰는 변은 뺀다)', () => {
    const empty = { positions: new Float32Array(0), indices: new Uint32Array(0), edges: new Float32Array(0), tris: new Uint32Array(0), segs: new Uint32Array(0) };
    const quad = { ...empty, positions: Float32Array.of(0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0), indices: Uint32Array.of(0, 1, 2, 0, 2, 3), tris: Uint32Array.of(0, 0) };
    expect(rowSegments({ layers: { add: empty, rem: empty, chg: quad, old: empty, off: empty } }, 0)).toHaveLength(6 * 4);
  });
});

