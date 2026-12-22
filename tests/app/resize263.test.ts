// @vitest-environment jsdom
/**
 * 263차: 화면 크기 바뀜 견딤 감사(STEP 261차와 같은 주제 — 휴대폰 쪽 기능 견딤).
 * 기준: 작업하는 도중 화면 크기가 바뀌어도(휴대폰을 돌림·창 크기 바꾸기·주소 막대가 숨고 나타남(높이만)·좁은 화면 ↔ 넓은 화면 경계)
 * (가) 잡히지 않은 예외가 없고, (나) 열린 메뉴·겹친 것 목록·그림 저장 창·측정값 칸·조이스틱이 새 크기에 맞게 다시 놓이거나 닫히며(닫히면 초점이 갈 곳이 있음),
 * (다) 3D 보기 캔버스가 새 크기를 따르고 보던 것(문서·고른 것·측정 기록)이 그대로이며, (라) 기억한 패널 크기는 지금 창 안으로 잘리고,
 * (바) 잇단 크기 바뀜·관찰자 알림에도 일이 쌓이지 않는다(덧그림은 한 프레임에 한 번, 장면 맞춤은 같은 종횡비면 아무 일 없음).
 * 실제 앱(가짜 WebGL2·가짜 그림 틀)에서 창 폭·높이(innerWidth·innerHeight)를 바꾸고 resize·미디어 질의 change·ResizeObserver 알림을 보낸다
 * (jsdom은 레이아웃이 없어 자리 셈은 앱이 읽는 값 — getBoundingClientRect·clientWidth·clientHeight·offsetHeight 가짜로).
 * 고친 것(.runtime/r263/progress.md 표): 높이만 바뀌면 열린 메뉴를 버튼 아래 새 창 안으로 다시 놓음(전에는 연 때 높이로 굴림 한도를 두어 낮아진 창 밖으로 잘림),
 * 폭이 바뀌어 닫는 메뉴·창 크기로 닫는 겹친 것 목록의 초점(전에는 닫힌 칸과 함께 문서로), 그림 저장 창의 크기 글(전에는 연 때 크기),
 * 가르개 화살표 키(전에는 창보다 큰 기억 값에서 한 걸음을 세어 몇 번 눌러도 그대로), 측정 띠 경계를 넘을 때 측정값 칸의 초점, 휴대폰을 돌린 뒤 조이스틱 자리(카메라 띠 높이).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { exportSizes } from '../../src/app/exportimage';
import { LAYOUT_KEY, clampPanelWidth, clampSheetFraction } from '../../src/app/layout';
import { NARROW_WIDTH, SkpViewerApp } from '../../src/app/app';
import type { MeasureToolResult } from '../../src/app/measure';
import { paintSceneFrame } from '../../src/app/scenecam';
import { keepViewOnHeightChange } from '../../src/app/view';
import { cameraEye, type CameraState } from 'opencad-viewer3d/camera';

// ───────────────────────── 화면 흉내 ─────────────────────────

interface Screen {
  w: number;
  h: number;
  coarse: boolean;
}
const WIDE: Screen = { w: 1280, h: 800, coarse: false };
/** 휴대폰 세로(좁은 화면)·가로(폭은 760px을 넘고 높이가 낮음) */
const PORTRAIT: Screen = { w: 390, h: 844, coarse: true };
const LANDSCAPE: Screen = { w: 844, h: 390, coarse: true };
let scr: Screen = WIDE;
/** 3D 보기(캔버스) CSS 크기: 창 폭 그대로(555차 시험은 옆 패널을 뺌), 높이는 도구 막대·상태 줄(543차 시험은 아래 시트도)을 뺀 만큼 */
let sheetPx = (): number => 0;
let sidePx = (): number => 0;
const viewW = (): number => scr.w - sidePx();
const viewH = (): number => scr.h - 100 - sheetPx();

/** 움직임 줄이기 선호: 554차 옮기다 멈추는 시험만 끈다 */
let calm = true;
function setCalm(on: boolean): void {
  calm = on;
  for (const m of [...mqls]) m.update();
}
/** 미디어 질의 한 조각: max-width·max-height·pointer: coarse(움직임 줄이기는 calm — 켜져 있으면 코어가 카메라를 바로 옮김), 나머지는 맞지 않음 */
function feature(f: string, s: Screen): boolean {
  const w = /^\(max-width:\s*([\d.]+)px\)$/.exec(f);
  if (w) return s.w <= Number(w[1]);
  const h = /^\(max-height:\s*([\d.]+)px\)$/.exec(f);
  if (h) return s.h <= Number(h[1]);
  if (f === '(pointer: coarse)') return s.coarse;
  return calm && f === '(prefers-reduced-motion: reduce)';
}
const evalQuery = (q: string, s: Screen): boolean => q.split(',').some((alt) => alt.trim().split(/\s+and\s+/).every((f) => feature(f.trim(), s)));

type MqlListener = (e: { matches: boolean; media: string }) => void;
const mqls: FakeMql[] = [];
/** matchMedia 흉내: matches는 지금 화면으로 그때 잰다(브라우저처럼), change는 setScreen이 resize 뒤에 보낸다 */
class FakeMql {
  onchange: MqlListener | null = null;
  private readonly fns = new Set<MqlListener>();
  private last: boolean;
  constructor(readonly media: string) {
    this.last = evalQuery(media, scr);
    mqls.push(this);
  }
  get matches(): boolean {
    return evalQuery(this.media, scr);
  }
  addEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.add(f);
  }
  removeEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.delete(f);
  }
  addListener(f: MqlListener): void {
    this.fns.add(f);
  }
  removeListener(f: MqlListener): void {
    this.fns.delete(f);
  }
  dispatchEvent(): boolean {
    return true;
  }
  /** 지금 화면에서 맞음이 바뀌었으면 change */
  update(): void {
    const m = this.matches;
    if (m === this.last) return;
    this.last = m;
    const e = { matches: m, media: this.media };
    for (const f of [...this.fns]) f(e);
    this.onchange?.(e);
  }
}

/** ResizeObserver 흉내: notifyRO가 관찰하는 칸마다 알린다(코어는 contentRect를 읽는다 — 3D 보기 크기) */
const ros = new Set<FakeRO>();
class FakeRO {
  readonly targets = new Set<Element>();
  constructor(readonly cb: ResizeObserverCallback) {
    ros.add(this);
  }
  observe(t: Element): void {
    this.targets.add(t);
  }
  unobserve(t: Element): void {
    this.targets.delete(t);
  }
  disconnect(): void {
    this.targets.clear();
    ros.delete(this);
  }
}
function notifyRO(): void {
  for (const ro of [...ros]) {
    const entries = [...ro.targets].map((target) => ({ target, contentRect: { width: viewW(), height: viewH() } }));
    if (entries.length) ro.cb(entries as unknown as ResizeObserverEntry[], ro as unknown as ResizeObserver);
  }
}

/** 화면을 바꾼다: 창 크기 → resize → 맞음이 바뀐 미디어 질의 change(브라우저 그림 틀 차례 — resize 단계가 미디어 질의 알림보다 먼저) */
function setScreen(next: Screen): void {
  scr = next;
  window.dispatchEvent(new Event('resize'));
  for (const m of [...mqls]) m.update();
}

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(던진 것은 모아 끝에 본다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due)
    try {
      cb(t);
    } catch (e) {
      frameErrors.push(e);
    }
}

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
async function settle(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 칸 자리 가짜(jsdom은 늘 0) */
const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;

// ───────────────────────── 실제 앱 ─────────────────────────

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; getCamera(): object; setCamera(c: object): void; pickCandidates(...x: unknown[]): unknown; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { mode: string | null; dispose(): void } | null;
  measureLog: readonly MeasureToolResult[];
  menu: HTMLElement | null;
  pickList: { open(x: number, y: number, type: string): boolean; element: HTMLElement | null } | null;
  exportDialog: { isOpen: boolean } | null;
  overlay: { paintNow(): void } | null;
  layout: { panelWidth?: number; sheet?: number };
  root: HTMLElement;
  vcb: { el: HTMLElement; shown: boolean };
  stick: { el: HTMLElement };
  els: { themeBtn: HTMLButtonElement; resizer: HTMLElement; workspace: HTMLElement; camBar: HTMLElement; sceneTabs: HTMLElement; viewHost: HTMLElement };
  panelOpen: boolean;
  flying: boolean;
  walkGravity: boolean;
  setPanelOpen(on: boolean): void;
  applyPage(index: number): number;
  setFov(deg: number): void;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  applyLayout(): void;
  savePng(): void;
  toggleMeasure(on?: boolean): void;
  setWalk(on: boolean): void;
  startSlideshow(): void;
  stopSlideshow(): void;
  closeCamBar(): void;
  refitScene(): void;
  viewBack(): void;
  viewForward(): void;
  viewTouched(moved: boolean): void;
  setView(v: string): void;
  history: { size: number; index: number; canForward(): boolean; canBack(): boolean };
  readonly sceneFit: Parameters<typeof paintSceneFrame>[1];
  onPick(p: unknown): void;
  onMeasure(m: MeasureToolResult | null): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서 */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

/** 지금 초점 칸(시험 글 — 버튼·칸 이름) */
const focused = (): string => {
  const el = document.activeElement as HTMLElement | null;
  return !el || el === document.body ? 'body' : `${el.localName}.${el.className}`;
};
const named = (el: Element | null | undefined): string => (!el ? 'body' : `${el.localName}.${(el as HTMLElement).className}`);

describe('263차: 실제 앱 — 작업하는 도중 화면 크기가 바뀌어도 열린 것이 새 크기에 맞고 초점·보던 것이 남는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·속성 사전 칸·그림 저장)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
    localStorage.removeItem(LAYOUT_KEY);
    for (const k of ['innerWidth', 'innerHeight'] as const) {
      const own = Object.getOwnPropertyDescriptor(window, k);
      Object.defineProperty(window, k, { configurable: true, get: () => (k === 'innerWidth' ? scr.w : scr.h) });
      undo.push(() => (own ? Object.defineProperty(window, k, own) : Reflect.deleteProperty(window, k)));
    }
    vi.stubGlobal('ResizeObserver', FakeRO);
    vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.set(++frameId, cb);
      return frameId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
    const gls = new WeakMap<HTMLCanvasElement, unknown>();
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string) {
      if (type === 'webgl2') {
        if (!gls.has(this)) gls.set(this, new FakeGL(this));
        return gls.get(this);
      }
      return type === '2d' ? fake2d() : null;
    } as typeof getContext;
    undo.push(() => (HTMLCanvasElement.prototype.getContext = getContext));
    if (typeof Element.prototype.scrollIntoView !== 'function') {
      Element.prototype.scrollIntoView = () => {};
      undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
    }
    window.addEventListener('error', onError);
    window.addEventListener('unhandledrejection', onError);
    undo.push(() => {
      window.removeEventListener('error', onError);
      window.removeEventListener('unhandledrejection', onError);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool && !!a.pickList, '측정 도구·겹친 것 목록을 만드는 중');
    // 3D 보기 캔버스 CSS 크기(앱이 종횡비·그림 크기를 읽는다)
    const cv = a.viewer!.canvas;
    Object.defineProperty(cv, 'clientWidth', { configurable: true, get: viewW });
    Object.defineProperty(cv, 'clientHeight', { configurable: true, get: viewH });
    await a.setDoc(sampleDoc());
    notifyRO();
    frame();
    await settle();
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    localStorage.removeItem(LAYOUT_KEY);
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
    mqls.length = 0;
    ros.clear();
    scr = WIDE;
  });

  it('메뉴: 높이만 바뀌면(주소 막대) 열린 메뉴를 버튼 아래 새 창 안으로 다시 놓고, 폭이 바뀌면(휴대폰을 돌림) 닫고 초점은 메뉴 버튼으로', () => {
    setScreen(WIDE);
    const btn = a.els.themeBtn;
    btn.getBoundingClientRect = () => rect(1000, 8, 40, 40);
    btn.click();
    const menu = a.menu!;
    expect(menu, '앱 설정 메뉴').not.toBeNull();
    expect(menu.contains(document.activeElement), '연 메뉴 안 초점').toBe(true);
    // 굴림 한도: 버튼 아래 4px부터 창 아래 12px까지(openMenu)
    const room = (): string => `${Math.max(120, scr.h - btn.getBoundingClientRect().bottom - 12)}px`;
    expect(menu.style.maxHeight).toBe(room());
    setScreen({ ...WIDE, h: 600 });
    expect(a.menu, '높이만 바뀌면 닫지 않음').toBe(menu);
    expect.soft(menu.style.maxHeight, '낮아진 창 안으로 다시 놓음').toBe(room());
    expect.soft(menu.contains(document.activeElement), '초점은 메뉴 안 그대로').toBe(true);
    setScreen({ ...WIDE, w: 1000, h: 600 });
    expect(a.menu, '폭이 바뀌면 닫음').toBeNull();
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect.soft(focused(), '닫힌 메뉴의 초점은 메뉴 버튼으로').toBe(named(btn));
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('겹친 것 목록: 창 크기가 바뀌면 닫고 초점은 3D 보기로(Esc·Tab으로 닫을 때와 같은 곳)', () => {
    setScreen(WIDE);
    const v = a.viewer!;
    const d = a.doc!;
    const picks = vi.spyOn(v, 'pickCandidates').mockReturnValue([{ kind: 'mesh', id: d.scene.meshes[0]!.id, index: 0, point: [0, 0, 0] }]);
    try {
      expect(a.pickList!.open(100, 100, 'mouse')).toBe(true);
      const list = a.pickList!.element!;
      expect(list.contains(document.activeElement), '연 목록 안 초점').toBe(true);
      setScreen({ ...WIDE, h: 700 });
      expect(a.pickList!.element, '창 크기가 바뀌면 닫음').toBeNull();
      expect.soft(focused(), '닫힌 목록의 초점은 3D 보기로').toBe(named(v.canvas));
    } finally {
      picks.mockRestore();
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('그림 저장 창: 연 동안 3D 보기 크기가 바뀌면 크기 글이 지금 크기(만들 그림 크기)를 따르고 창·초점은 그대로', async () => {
    setScreen(WIDE);
    a.savePng();
    await until(() => !!a.exportDialog?.isOpen, '그림 저장 창이 열리기를');
    const dlg = document.querySelector<HTMLElement>('.export-dialog')!;
    const shown = (): (string | null)[] => [...dlg.querySelectorAll('.ex-opt small')].map((s) => s.textContent);
    const want = (): string[] => exportSizes(viewW(), viewH(), window.devicePixelRatio || 1).map((s) => `${s.width} × ${s.height}`);
    expect(shown()).toEqual(want());
    const at = document.activeElement;
    expect(dlg.contains(at), '창 안 초점').toBe(true);
    setScreen({ w: 1000, h: 640, coarse: false });
    expect.soft(shown(), '크기 글이 지금 크기').toEqual(want());
    expect([a.exportDialog!.isOpen, document.activeElement === at]).toEqual([true, true]);
    a.savePng();
    expect(a.exportDialog!.isOpen).toBe(false);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('가르개: 기억한 패널 폭·시트 높이가 지금 창보다 크면 창 안으로 보이고(값·CSS 변수), 화살표 키 한 번이 곧바로 한 걸음 줄인다', () => {
    const r = a.els.resizer;
    const now = (): number => Number(r.getAttribute('aria-valuenow'));
    const key = (k: string): void => void r.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    try {
      // 넓은 화면: 720px 패널(이 창에서 끌어 둔 값) → 창이 800px로 줄면 560px로 보임 → → 한 번에 16px 줄어듦
      setScreen(WIDE);
      a.layout.panelWidth = 720;
      a.applyLayout();
      expect(now()).toBe(clampPanelWidth(720, WIDE.w));
      setScreen({ w: 800, h: 800, coarse: false });
      const w0 = clampPanelWidth(720, 800);
      expect([now(), a.root.style.getPropertyValue('--panel-w')], '지금 창 안으로').toEqual([w0, `${w0}px`]);
      key('ArrowRight');
      expect.soft(now(), '→ 한 번에 한 걸음(16px)').toBe(clampPanelWidth(w0 - 16, 800));
      // 좁은 화면: 85% 시트 → 작업 영역이 300px로 낮아지면 3D 보기 80px를 남기는 높이로 보임 → ↓ 한 번에 16px 줄어듦
      const ws = a.els.workspace;
      ws.getBoundingClientRect = () => rect(0, 50, 700, 300);
      Object.defineProperty(ws, 'clientHeight', { configurable: true, get: () => 300 });
      a.layout.sheet = 0.85;
      setScreen({ w: 700, h: 400, coarse: false });
      const f0 = clampSheetFraction(0.85, 300);
      expect(now(), '지금 창 안으로').toBe(Math.round(f0 * 100));
      key('ArrowDown');
      expect.soft(now(), '↓ 한 번에 한 걸음(16px)').toBe(Math.round(clampSheetFraction((f0 * 300 - 16) / 300, 300) * 100));
    } finally {
      delete a.layout.panelWidth;
      delete a.layout.sheet;
      Reflect.deleteProperty(a.els.workspace, 'getBoundingClientRect');
      Reflect.deleteProperty(a.els.workspace, 'clientHeight');
      setScreen(WIDE);
      localStorage.removeItem(LAYOUT_KEY);
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('측정값 칸: 창 폭이 측정 띠 경계를 넘을 때 칸에 있던 초점은 옮긴 칸(숨으면 3D 보기)으로', async () => {
    setScreen(WIDE);
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자를 켜는 중');
    const vcb = a.vcb;
    const input = vcb.el.querySelector('input')!;
    expect(vcb.shown, '넓은 화면 측정값 칸').toBe(true);
    input.focus();
    expect(document.activeElement).toBe(input);
    setScreen({ w: 700, h: 800, coarse: false });
    expect(vcb.el.closest('.measure-bar'), '측정 띠 안으로 옮김').not.toBeNull();
    expect.soft(focused(), '초점은 칸(숨었으면 3D 보기)').toBe(named(vcb.shown ? input : a.viewer!.canvas));
    setScreen(WIDE);
    expect(vcb.el.closest('.measure-bar'), '띠 밖으로 돌아옴').toBeNull();
    a.toggleMeasure(false);
    await until(() => !a.measureTool?.mode, '줄자를 끄는 중');
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('조이스틱: 걷는 동안 휴대폰을 돌리면 카메라 띠 높이(폭에 따라 글 줄 수가 다름)를 다시 재어 띠 위에 둔다', () => {
    const bar = a.els.camBar;
    // 세로 화면은 띠 글이 세 줄(120px), 가로는 한 줄(60px)
    Object.defineProperty(bar, 'offsetHeight', { configurable: true, get: () => (scr.w < NARROW_WIDTH ? 120 : 60) });
    try {
      setScreen(LANDSCAPE);
      a.setWalk(true);
      const stick = a.stick.el;
      expect([stick.hidden, bar.hidden], '걷는 동안 조이스틱·카메라 띠').toEqual([false, false]);
      const above = (): string => `${bar.offsetHeight + 22}px`;
      expect(stick.style.bottom).toBe(above());
      setScreen(PORTRAIT);
      expect.soft(stick.style.bottom, '돌린 뒤 띠 위').toBe(above());
      setScreen(LANDSCAPE);
      expect.soft(stick.style.bottom, '다시 돌린 뒤 띠 위').toBe(above());
    } finally {
      a.setWalk(false);
      a.closeCamBar();
      Reflect.deleteProperty(bar, 'offsetHeight');
      setScreen(WIDE);
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('544차 조이스틱: 장면 탭을 덮지 않는다 — 가로는 띠 왼쪽 옆, 좁은 화면은 안내 글을 접고 줄이며, 자리가 없으면 숨었다가 시트를 내리면 다시 보인다', () => {
    const { camBar: bar, sceneTabs: tabs } = a.els;
    const stage = a.stick.el.parentElement!;
    // 3D 보기 칸 [폭, 높이], 장면 탭은 위 8~52px, 띠는 164px(안내 글을 접으면 122px, 조이스틱 옆이면 120px)
    let box = [844, 269];
    const fake: [HTMLElement, string, () => number][] = [
      [stage, 'clientWidth', () => box[0]!],
      [stage, 'clientHeight', () => box[1]!],
      [tabs, 'offsetTop', () => 8],
      [tabs, 'offsetHeight', () => 44],
      [bar, 'offsetHeight', () => (bar.classList.contains('tight') ? 122 : bar.classList.contains('beside') ? 120 : 164)],
    ];
    for (const [el, k, get] of fake) Object.defineProperty(el, k, { configurable: true, get });
    const wasHidden = tabs.hidden;
    tabs.hidden = false;
    /** 꼴: 띠 표시 · 아래에서 · 지름(숨으면 「숨음」) — 보이면 조이스틱 위 끝이 탭 아래 8px보다 낮아야 한다 */
    const look = (): string => {
      const el = a.stick.el;
      if (el.hidden) return `${[...bar.classList].filter((c) => c === 'beside' || c === 'tight').join('')} 숨음`;
      const [bottom, size] = [parseFloat(el.style.bottom), parseFloat(el.style.height)];
      expect.soft(box[1]! - bottom - size, '조이스틱 위 끝 ≥ 장면 탭 아래 + 8px').toBeGreaterThanOrEqual(60);
      expect.soft(el.style.width).toBe(el.style.height);
      return `${[...bar.classList].filter((c) => c === 'beside' || c === 'tight').join('') || '띠 위'} ${bottom} ${size}`;
    };
    const sheet = (h: number): string => {
      box = [390, h];
      a.applyLayout();
      return look();
    };
    try {
      setScreen(LANDSCAPE);
      a.setWalk(true);
      expect(look(), '휴대폰 가로').toBe('beside 10 112');
      setScreen(PORTRAIT);
      expect([725, 392, 330, 280, 150].map(sheet), '시트를 올림').toEqual(['띠 위 186 112', '띠 위 186 112', 'tight 144 112', 'tight 144 76', 'tight 숨음']);
      // 545차: 접은 띠(122px)까지 장면 탭(52px까지)을 덮는 높이면 띠도 숨는다 — 122 + 아래 10 + 52 = 184부터 보인다
      expect([184, 183, 109].map((h) => (sheet(h), bar.classList.contains('away'))), '시트를 끝까지').toEqual([false, true, true]);
      expect([280, 725].map(sheet), '시트를 내림').toEqual(['tight 144 76', '띠 위 186 112']);
      // 숨은 동안 걷기를 끄면 시트를 내려도 다시 나오지 않는다
      sheet(150);
      a.setWalk(false);
      sheet(725);
      expect([a.stick.el.hidden, bar.className]).toEqual([true, 'measure-bar cam-bar']);
    } finally {
      a.setWalk(false);
      a.closeCamBar();
      tabs.hidden = wasHidden;
      for (const [el, k] of fake) Reflect.deleteProperty(el, k);
      setScreen(WIDE);
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('잇달아 돌리고 늘려도 보던 것(문서·고른 것·측정 기록)이 그대로, 3D 보기 캔버스는 새 크기, 덧그림은 한 프레임에 한 번, 장면 맞춤은 다시 해도 같음', () => {
    setScreen(WIDE);
    const v = a.viewer!;
    const d = a.doc!;
    a.onPick({ kind: 'mesh', id: d.scene.meshes[0]!.id, index: 0, point: [0, 0, 0] });
    const sel = d.selection;
    expect(sel, '고른 것').not.toBeNull();
    const tape: MeasureToolResult = { kind: 'tape', a: [0, 0, 0], b: [1000, 0, 0], distance: 1000, dx: 1000, dy: 0, dz: 0 };
    a.onMeasure(tape);
    const log = [...a.measureLog];
    frame();
    // 돌리는 동안 여러 번(폭·높이·경계를 넘나듦) — 그림 틀 없이 잇달아, 관찰자 알림도 여러 번
    const paint = vi.spyOn(a.overlay!, 'paintNow');
    for (const s of [PORTRAIT, LANDSCAPE, PORTRAIT, { ...PORTRAIT, h: 780 }, PORTRAIT]) {
      setScreen(s);
      notifyRO();
    }
    frame();
    expect(paint, '덧그림은 한 프레임에 한 번').toHaveBeenCalledTimes(1);
    paint.mockRestore();
    frame();
    // 같은 종횡비로 다시 맞춰도 카메라가 그대로(멱등 — 쌓인 맞춤이 여러 번 돌아도 같은 결과)
    const cam = v.getCamera();
    const set = vi.spyOn(v, 'setCamera');
    a.refitScene();
    expect(set).not.toHaveBeenCalled();
    set.mockRestore();
    expect(v.getCamera()).toEqual(cam);
    expect([v.canvas.width, v.canvas.height], '3D 보기 캔버스가 새 크기(화소 비율 1)').toEqual([viewW() * (window.devicePixelRatio || 1), viewH() * (window.devicePixelRatio || 1)]);
    expect([a.doc === d, d.selection, a.measureLog], '보던 것 그대로').toEqual([true, sel, log]);
    setScreen(WIDE);
    notifyRO();
    frame();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  describe('543차: 휴대폰 아래 시트·걷기와 장면 보기', () => {
    const cam = (): CameraState => a.viewer!.getCamera() as CameraState;
    const landed = (): Promise<void> => until(() => !a.flying, '장면으로 옮기는 중');
    const near = (x: readonly number[], y: readonly number[], what: string): void => x.forEach((n, i) => expect.soft(n, what).toBeCloseTo(y[i]!, 4));
    /** 휴대폰 세로에서 예제를 새로 연다(시트 닫힘) — 시트는 작업 영역 높이의 기억한 몫(기본 46%) */
    async function open(): Promise<void> {
      setScreen(PORTRAIT);
      a.setPanelOpen(false);
      const room = PORTRAIT.h - 100;
      a.els.workspace.getBoundingClientRect = () => rect(0, 50, PORTRAIT.w, room);
      Object.defineProperty(a.els.workspace, 'clientHeight', { configurable: true, get: () => room });
      Object.defineProperty(a.els.viewHost, 'clientHeight', { configurable: true, get: viewH });
      sheetPx = () => (a.panelOpen ? Math.round(room * (a.layout.sheet ?? 0.46)) : 0);
      await a.setDoc(sampleDoc());
      frame();
    }
    function done(): void {
      a.setWalk(false);
      a.closeCamBar();
      delete a.layout.sheet;
      sheetPx = () => 0;
      for (const [el, k] of [[a.els.workspace, 'getBoundingClientRect'], [a.els.workspace, 'clientHeight'], [a.els.viewHost, 'clientHeight']] as const) Reflect.deleteProperty(el, k);
      setScreen(WIDE);
      a.setPanelOpen(true);
      localStorage.removeItem(LAYOUT_KEY);
    }

    it('장면을 보는 동안 시트를 열고 끌고 닫으면 눈 자리·방향은 그대로, 시야각만 새 크기에 맞는다(전에는 눈이 떠올라 지붕을 내려다봤다) — 연 채 고른 장면도 닫으면 닫은 채 고른 것과 같다', async () => {
      try {
        await open();
        const c0 = cam();
        const eye = cameraEye(c0);
        a.setPanelOpen(true);
        const c1 = cam();
        near(cameraEye(c1), eye, '시트를 연 뒤 눈 자리');
        expect.soft([c1.yaw, c1.pitch]).toEqual([c0.yaw, c0.pitch]);
        // 세로로 길던 보기(390×744)가 거의 정사각(390×402)이 되어 넓힌 시야각이 줄어든다
        expect.soft(c1.fovY).toBeLessThan(c0.fovY - 0.3);
        // 가르개로 시트를 더 올려도
        a.els.resizer.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', shiftKey: true, bubbles: true, cancelable: true }));
        expect(a.layout.sheet!).toBeGreaterThan(0.5);
        near(cameraEye(cam()), eye, '시트를 끈 뒤 눈 자리');
        a.setPanelOpen(false);
        expect.soft(cam().fovY).toBeCloseTo(c0.fovY, 9);
        near(cam().target, c0.target, '닫은 뒤 대상점');
        // 장면을 고르는 때가 시트를 연 채든 닫은 채든 닫힌 보기는 같다(옮기는 중에 닫으면 다 옮긴 뒤 맞춘다)
        a.applyPage(1);
        await landed();
        const p1 = cam();
        a.applyPage(0);
        await landed();
        a.setPanelOpen(true);
        a.applyPage(1);
        expect(a.flying, '아직 옮기는 중').toBe(true);
        a.setPanelOpen(false);
        await landed();
        expect.soft(cam().fovY).toBeCloseTo(p1.fovY, 9);
        near(cameraEye(cam()), cameraEye(p1), '연 채 고른 장면의 눈 자리');
        // 장면을 따르지 않는 보기(시야각을 바꿈)는 전처럼 위쪽에 보이던 것을 지킨다
        a.setFov(40);
        const free = cam();
        const h0 = viewH();
        a.setPanelOpen(true);
        expect.soft(cam()).toEqual(keepViewOnHeightChange(free, h0, viewH()));
      } finally {
        done();
      }
      expect([frameErrors, uncaught]).toEqual([[], []]);
    });

    it('554차: 시야각이 다른 장면으로 옮기다 재생을 멈춘 뒤 시트를 열거나 휴대폰을 돌려도(멈추기 전에 돌렸어도) 눈은 그 자리다(전에는 세 배 뒤로 물러났다)', async () => {
      const wide = sampleDoc();
      const pages = (wide.scene.meta as unknown as { pages: { camera: { fovY?: number }; transition?: number }[] }).pages;
      pages[1]!.camera.fovY = 70;
      pages[1]!.transition = 4;
      /** 첫 장면에 닿은 뒤 ▶, 둘째 장면으로 가는 도중 시야각이 바뀌기 시작할 때까지 */
      const half = async (): Promise<void> => {
        setCalm(true);
        a.applyPage(0);
        await until(() => (frame(), !a.flying), '첫 장면으로 옮기는 중');
        const c0 = cam();
        setCalm(false);
        a.startSlideshow();
        await until(() => (frame(), Math.abs(cam().fovY - c0.fovY) > 1e-3), '옮기기 시작');
        expect(a.flying, '아직 옮기는 중').toBe(true);
      };
      try {
        await open();
        await a.setDoc(createDoc(SAMPLE_NAME, SAMPLE.length, { scene: wide.scene, ms: 12 }));
        frame();
        await half();
        a.stopSlideshow();
        const mid = cam();
        expect(a.flying).toBe(false);
        a.setPanelOpen(true);
        near(cameraEye(cam()), cameraEye(mid), '시트를 연 뒤 눈 자리');
        expect.soft(cam().fovY, '시야각은 새 크기로').toBeLessThan(mid.fovY - 0.05);
        a.setPanelOpen(false);
        near(cameraEye(cam()), cameraEye(mid), '시트를 닫은 뒤 눈 자리');
        // 옮기는 동안 시트를 열고 멈춤 → 멈춘 자리에서 새 크기로
        await half();
        a.setPanelOpen(true);
        const tall = cam();
        a.stopSlideshow();
        near(cameraEye(cam()), cameraEye(tall), '옮기는 중 연 시트 — 멈춘 뒤 눈 자리');
        expect.soft(cam().fovY, '멈춘 뒤 새 크기로 맞춤').toBeLessThan(tall.fovY - 0.05);
      } finally {
        a.stopSlideshow();
        setCalm(true);
        done();
      }
      expect([frameErrors, uncaught]).toEqual([[], []]);
    });

    describe('555차: 이전·다음 보기로 옮기는 사이', () => {
      /** 기록이 지금 카메라까지 적힐 때까지 */
      const kept = async (n: number): Promise<void> => until(() => (frame(), a.history.size === n && a.history.index === n - 1), `보기 기록 ${n}칸`);
      const at = async (yaw: number, n: number): Promise<CameraState> => {
        a.viewer!.setCamera({ ...cam(), yaw, pitch: 0.3 });
        a.viewTouched(true);
        await kept(n);
        return cam();
      };
      /** 이전 보기를 부르고 카메라가 떠난 뒤(도중)에 멈춘다 */
      const leave = async (go: () => void): Promise<void> => {
        const c0 = cam();
        setCalm(false);
        go();
        await until(() => (frame(), Math.abs(cam().yaw - c0.yaw) + Math.abs(cam().fovY - c0.fovY) > 1e-3), '옮기기 시작');
        expect(a.flying, '아직 옮기는 중').toBe(true);
      };
      const arrive = (): Promise<void> => until(() => (frame(), !a.flying), '이전 보기로 옮기는 중');

      it('기록 끝 칸으로 옮기는 중에 한 번 더 눌러도 끝까지 간다(전에는 두 보기 사이에 멈춰 남았다)', async () => {
        try {
          await open();
          await kept(1);
          a.setFov(40);
          await kept(2);
          const first = await at(0.5, 3);
          const second = await at(1.5, 4);
          await leave(() => a.viewBack());
          a.viewBack();
          a.viewBack();
          a.viewBack();
          a.viewBack();
          await arrive();
          expect(a.history.index, '처음 칸').toBe(0);
          expect(a.history.canBack()).toBe(false);
          await leave(() => a.viewForward());
          a.viewForward();
          a.viewForward();
          await leave(() => a.viewForward());
          a.viewForward();
          await arrive();
          expect.soft(cam()).toEqual(second);
          a.viewBack();
          await arrive();
          expect.soft(cam()).toEqual(first);
        } finally {
          setCalm(true);
          done();
        }
        expect([frameErrors, uncaught]).toEqual([[], []]);
      });

      it('옮기는 중에 시트를 열어도 다 옮긴 뒤 연 것과 같고, 시트를 여닫아도 「다음 보기」가 남는다(전에는 반쯤 돌다 만 보기로 남고 다음 보기가 사라졌다)', async () => {
        try {
          await open();
          await kept(1);
          a.setFov(40);
          await kept(2);
          const first = await at(0.5, 3);
          await at(1.5, 4);
          const h0 = viewH();
          await leave(() => a.viewBack());
          a.setPanelOpen(true);
          await arrive();
          expect.soft(cam()).toEqual(keepViewOnHeightChange(first, h0, viewH()));
          await settle();
          frame();
          a.setPanelOpen(false);
          frame();
          await settle();
          expect.soft([a.history.size, a.history.index, a.history.canForward()], '시트를 여닫은 것은 새 칸이 아니다').toEqual([4, 2, true]);
          // 표준 뷰로 도는 중에 열어도(움직이지 않은 보기 — 시트 뒤 전체 보기) 그 방향이다
          setCalm(true);
          a.setView('front');
          frame();
          const front = [cam().yaw, cam().pitch];
          await kept(4);
          await at(1.5, 5);
          setCalm(false);
          a.setView('front');
          await until(() => (frame(), Math.abs(cam().yaw - 1.5) > 1e-3), '돌기 시작');
          a.setPanelOpen(true);
          // 시트 뒤 전체 보기는 두 그림 뒤
          frame();
          frame();
          expect.soft([cam().yaw, cam().pitch]).toEqual(front);
        } finally {
          setCalm(true);
          done();
        }
        expect([frameErrors, uncaught]).toEqual([[], []]);
      });

      it('평행 장면을 이전 보기로 돌아와 휴대폰을 돌려도 「다음 보기」가 남고, 옮기다 걷기를 켜 멈춘 뒤 시트를 열어도 눈은 그 자리다', async () => {
        const flat = sampleDoc();
        const pages = (flat.scene.meta as unknown as { pages: { camera: Record<string, unknown> }[] }).pages;
        pages[0]!.camera = { ...pages[0]!.camera, perspective: false, height: 300 };
        pages[1]!.camera.fovY = 70;
        try {
          await open();
          await a.setDoc(createDoc(SAMPLE_NAME, SAMPLE.length, { scene: flat.scene, ms: 12 }));
          await kept(1);
          a.applyPage(0);
          await kept(2);
          a.applyPage(1);
          await kept(3);
          a.viewBack();
          await arrive();
          expect(cam().projection).toBe('orthographic');
          const tall = cam().distance;
          setScreen(LANDSCAPE);
          frame();
          frame();
          expect(cam().distance, '가로에서는 화면 높이가 줄어든다').toBeLessThan(tall / 2);
          expect.soft([a.history.size, a.history.canForward()]).toEqual([3, true]);
          setScreen(PORTRAIT);
          frame();
          frame();
          expect.soft(cam().distance).toBeCloseTo(tall, 6);
          expect.soft([a.history.size, a.history.canForward()]).toEqual([3, true]);
          // 원근 장면 둘 사이: 시야각이 바뀌는 도중 걷기를 켜 멈춘다
          await a.setDoc(createDoc(SAMPLE_NAME, SAMPLE.length, { scene: flat.scene, ms: 12 }));
          await kept(1);
          a.applyPage(1);
          await kept(2);
          await leave(() => a.viewBack());
          a.walkGravity = false;
          a.setWalk(true);
          const eye = cameraEye(cam());
          a.setPanelOpen(true);
          near(cameraEye(cam()), eye, '걷기로 멈춘 뒤 시트를 연 눈 자리');
        } finally {
          a.walkGravity = true;
          setCalm(true);
          done();
        }
        expect([frameErrors, uncaught]).toEqual([[], []]);
      });
    });

    it('555차: 넓은 화면에서 옆 패널이 3D 보기 폭을 바꿔도 종횡비를 고정한 장면의 틀 가로가 모두 보인다 — 파일을 열며 패널이 나타날 때, 여닫을 때, 가르개로 끌 때(전에는 양옆이 잘렸다)', async () => {
      const d = sampleDoc();
      const camera = (d.scene.meta as unknown as { camera: { aspect?: number } }).camera;
      camera.aspect = 2.35;
      const side = document.getElementById('side-panel')!;
      const r = a.els.resizer;
      const key = (k: string, shiftKey = false): void => void r.dispatchEvent(new KeyboardEvent('keydown', { key: k, shiftKey, bubbles: true, cancelable: true }));
      /** 틀의 가로 ÷ 3D 보기 폭(띠를 그리지 않으면 null) */
      const wide = (): number | null => {
        frame();
        frame();
        const el = document.querySelector<HTMLElement>('.scene-frame');
        return el && +(((Number.parseFloat(el.style.height) / 100) * viewH() * Number(el.style.aspectRatio)) / viewW()).toFixed(3);
      };
      try {
        setScreen(WIDE);
        a.setPanelOpen(true);
        sidePx = () => (side.hidden ? 0 : clampPanelWidth(a.layout.panelWidth ?? 330, scr.w));
        a.els.workspace.getBoundingClientRect = () => rect(0, 50, scr.w, viewH());
        side.hidden = true; // 처음 화면에는 패널이 없다 — 문서를 열면 나타난다
        await a.setDoc(createDoc(SAMPLE_NAME, SAMPLE.length, { scene: d.scene, ms: 12 }));
        const eye = cameraEye(cam());
        expect(viewW()).toBe(950);
        expect.soft(wide(), '파일을 연 때').toBe(1);
        a.setPanelOpen(false);
        expect.soft(wide(), '패널을 닫은 때').toBe(1);
        a.setPanelOpen(true);
        expect.soft(wide(), '패널을 연 때').toBe(1);
        for (const [k, shift] of [['ArrowLeft', true], ['ArrowLeft', false], ['End', false], ['Home', false], ['Enter', false]] as const) {
          const w0 = viewW();
          key(k, shift);
          expect(viewW(), `${k} — 폭이 바뀜`).not.toBe(w0);
          expect.soft(wide(), `가르개 ${k}`).toBe(1);
        }
        near(cameraEye(cam()), eye, '눈 자리는 그대로');
        expect.soft([a.history.size, a.history.index], '폭에 맞춘 것은 새 칸이 아니다').toEqual([1, 0]);
        // 고정하지 않은 장면은 보기가 가로로 긴 동안 전과 같이 그대로고, 패널이 넓어 세로로 길어지면 그 폭에서 고른 것과 같다
        a.applyPage(1);
        await landed();
        const free = cam();
        key('ArrowLeft');
        a.setPanelOpen(false);
        a.setPanelOpen(true);
        expect.soft(wide()).toBeNull();
        expect.soft(cam()).toEqual(free);
        key('End');
        expect(viewW()).toBeLessThan(viewH());
        const tall = cam().fovY;
        a.applyPage(0);
        await landed();
        a.applyPage(1);
        await landed();
        expect.soft(tall).toBeCloseTo(cam().fovY, 9);
        expect.soft(tall).toBeGreaterThan(free.fovY);
      } finally {
        sidePx = () => 0;
        Reflect.deleteProperty(a.els.workspace, 'getBoundingClientRect');
        delete a.layout.panelWidth;
        a.applyLayout();
        localStorage.removeItem(LAYOUT_KEY);
      }
      expect([frameErrors, uncaught]).toEqual([[], []]);
    });

    it('555차: 종횡비를 고정한 장면은 틀 밖을 옅은 띠로 가린다 — 그 장면 보기 그대로인 동안만, 휴대폰을 돌리면 새 크기로, 돌리거나 확대하면 사라지고 이전 보기로 돌아오면 다시', async () => {
      const d = sampleDoc();
      const pages = (d.scene.meta as unknown as { pages: { camera: { aspect?: number; fovY?: number } }[] }).pages;
      pages[0]!.camera.aspect = 1.5;
      const band = (): HTMLElement | null => document.querySelector<HTMLElement>('.scene-frame');
      const frames2 = (): void => (frame(), frame());
      /** 띠 안 틀의 화면 크기(CSS 화소) */
      const size = (): number[] | null => {
        const el = band();
        if (!el) return null;
        const h = (Number.parseFloat(el.style.height) / 100) * viewH();
        return [Math.round(h * Number(el.style.aspectRatio)), Math.round(h)];
      };
      try {
        await open();
        await a.setDoc(createDoc(SAMPLE_NAME, SAMPLE.length, { scene: d.scene, ms: 12 }));
        frames2();
        expect(size(), '처음 카메라는 고정하지 않았다').toBeNull();
        a.applyPage(0);
        await landed();
        frames2();
        // 세로 390×744: 시야각이 90° 한도 안이면 틀의 가로가 화면 폭과 같다
        const [w, h] = size()!;
        expect.soft([w, h]).toEqual([390, 260]);
        expect.soft(band()!.nextElementSibling?.className, '뷰 큐브 바로 아래 층').toBe('v3d-cube');
        expect.soft(band()!.getAttribute('aria-hidden')).toBe('true');
        const v = a.viewer as unknown as Parameters<typeof paintSceneFrame>[0];
        const el = band();
        paintSceneFrame(v, a.sceneFit);
        expect.soft([band() === el, document.querySelectorAll('.scene-frame').length], '다시 그려도 그 요소 하나').toEqual([true, 1]);
        paintSceneFrame(v, null);
        expect.soft(band(), '맞춤이 없으면 지움').toBeNull();
        paintSceneFrame(v, a.sceneFit);
        expect.soft(size()).toEqual([390, 260]);
        setScreen(LANDSCAPE);
        frames2();
        // 가로 844×290은 틀(1.5:1)보다 넓다 — 높이를 다 채우고 양옆이 띠
        expect.soft(size()).toEqual([435, 290]);
        setScreen(PORTRAIT);
        frames2();
        a.setPanelOpen(true);
        frames2();
        expect.soft(size()![0], '시트를 연 뒤에도 틀의 가로가 화면 폭').toBe(390);
        a.setPanelOpen(false);
        frames2();
        await until(() => (frame(), a.history.size === 2), '장면이 기록에');
        a.viewer!.setCamera({ ...cam(), yaw: cam().yaw + 0.01 });
        frames2();
        expect.soft(size(), '돌리면 사라짐').toBeNull();
        await until(() => (frame(), a.history.size === 3), '돌린 보기가 기록에');
        a.viewBack();
        await landed();
        frames2();
        expect.soft(size(), '이전 보기로 돌아오면 다시').toEqual([390, 260]);
        a.setFov(50);
        frames2();
        expect.soft(size(), '시야각을 바꾸면 사라짐').toBeNull();
        a.applyPage(0);
        await landed();
        frames2();
        expect.soft(size()).toEqual([390, 260]);
        a.applyPage(1);
        await landed();
        frames2();
        expect.soft(size(), '종횡비를 고정하지 않은 장면').toBeNull();
      } finally {
        done();
      }
      expect([frameErrors, uncaught]).toEqual([[], []]);
    });

    it('556차: 그림 저장 창의 「장면 틀 안만」 — 틀이 보일 때만 보이고, 고르면 크기 글이 자른 크기, 휴대폰을 돌리면 새 크기로, 보기를 돌리면 사라지고 초점은 저장 버튼으로', async () => {
      const d = sampleDoc();
      const pages = (d.scene.meta as unknown as { pages: { camera: { aspect?: number } }[] }).pages;
      pages[0]!.camera.aspect = 1.5;
      const box = (): HTMLElement => document.querySelector<HTMLElement>('.export-dialog .ex-frame')!;
      const input = (): HTMLInputElement => box().querySelector('input')!;
      const frames2 = (): void => (frame(), frame());
      const text = (): string | null => document.querySelector('.export-dialog .ex-opt small')!.textContent;
      const whole = (): string => exportSizes(viewW(), viewH(), window.devicePixelRatio || 1).map((s) => `${s.width} × ${s.height}`)[0]!;
      const k = Math.min(2, window.devicePixelRatio || 1);
      try {
        await open();
        await a.setDoc(createDoc(SAMPLE_NAME, SAMPLE.length, { scene: d.scene, ms: 12 }));
        frames2();
        a.savePng();
        await until(() => !!a.exportDialog?.isOpen, '그림 저장 창이 열리기를');
        expect.soft([box().hidden, input().checked, text()], '종횡비를 고정하지 않은 보기').toEqual([true, false, whole()]);
        a.applyPage(0);
        await landed();
        frames2();
        expect.soft([box().hidden, input().checked, text()], '고정한 장면 — 처음에는 화면 그대로').toEqual([false, false, whole()]);
        input().focus();
        input().click();
        expect.soft(text()).toBe(`${390 * k} × ${260 * k}`);
        setScreen(LANDSCAPE);
        frames2();
        // 435×290: 양쪽을 같은 화소 수로 자르므로 짝수 화면에서는 짝수로(한 화소 넓거나 좁다)
        expect.soft(text()).toMatch(k === 1 ? /^43[46] × 290$/ : /^870 × 580$/);
        setScreen(PORTRAIT);
        frames2();
        expect.soft([text(), document.activeElement === input()]).toEqual([`${390 * k} × ${260 * k}`, true]);
        a.viewer!.setCamera({ ...cam(), yaw: cam().yaw + 0.01 });
        frames2();
        expect.soft([box().hidden, text(), document.activeElement?.classList.contains('primary')], '돌리면 온 화면').toEqual([true, whole(), true]);
        a.applyPage(0);
        await landed();
        frames2();
        expect.soft([box().hidden, input().checked, text()], '그 장면으로 돌아오면 고른 대로').toEqual([false, true, `${390 * k} × ${260 * k}`]);
        a.savePng();
        expect(a.exportDialog!.isOpen).toBe(false);
        frames2();
      } finally {
        if (a.exportDialog?.isOpen) a.savePng();
        done();
      }
      expect([frameErrors, uncaught]).toEqual([[], []]);
    });

    it('장면에서 걷기를 켜면 눈 자리가 그대로다(전에는 넓힌 시야각을 되돌리느라 뒤로 물러나 집 안 장면이면 벽 밖에 섰다) — 걷는 동안 시트를 열어도', async () => {
      try {
        await open();
        a.walkGravity = false;
        const c0 = cam();
        a.setWalk(true);
        near(cameraEye(cam()), cameraEye(c0), '걷기를 켠 뒤 눈 자리');
        expect.soft(cam().fovY, '넓힌 시야각 그대로').toBeCloseTo(c0.fovY, 9);
        a.setPanelOpen(true);
        near(cameraEye(cam()), cameraEye(c0), '걷는 동안 시트를 연 뒤 눈 자리');
        a.setPanelOpen(false);
        // 시야각을 바꿔 장면을 따르지 않아도 걷는 동안은 눈을 옮기지 않는다
        a.setFov(60);
        a.setPanelOpen(true);
        near(cameraEye(cam()), cameraEye(c0), '시야각을 바꾼 뒤 눈 자리');
      } finally {
        a.walkGravity = true;
        done();
      }
      expect([frameErrors, uncaught]).toEqual([[], []]);
    });
  });
});
