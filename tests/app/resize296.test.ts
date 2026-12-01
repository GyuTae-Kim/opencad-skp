// @vitest-environment jsdom
/**
 * 296차: 창 크기·화면 방향 바뀜 견딤 감사(NC 281·STEP 293·DWG 404차와 같은 주제 — 263차 크기 바뀜·285차 화면 자판을 잇는다) + (A2) 두 번 누름(NC 282차 꼴).
 * 기준: 사용자는 무언가를 하는 도중 창 크기를 바꾸거나(창 끌기·분할 화면·브라우저 확대) 휴대폰·태블릿을 돌리고(resize·orientationchange), 화면 자판이 뜨고 내린다(visualViewport resize).
 * (가) 열린 메뉴·그림 저장 창이 닫히면 초점은 보이는 곳으로(연 버튼이 그 폭에서 숨으면 3D 보기 — 숨은 버튼에 맡기면 문서로 빠진다),
 * (나) 끌기(패널 가르개·걷기 조이스틱) 도중 크기가 바뀌어도 값이 튀거나 다른 방향 크기를 저장하지 않고,
 * (다) 창 끌기 1초(그림 틀 60번 — 틀마다 resize 한 번)에 저장소 쓰기·알림 칸 바뀜 0, 장면 맞춤·덧그림은 틀마다 한 번 아래,
 * (마) 화면 자판(가짜 visualViewport)·창 높이만 줄어도 측정값 칸·찾기 칸의 초점·친 글·측정 상태가 그대로,
 * (A2) 최근 문서 ✕를 마우스로 두 번 누르면(같은 자리 detail 1 → 2) 그 줄 하나만 지운다(다시 그린 목록의 다음 줄 ✕가 둘째 누름을 받으면 저장한 문서 둘이 지워진다).
 * 실제 앱(가짜 WebGL2·가짜 그림 틀·가짜 matchMedia·ResizeObserver·visualViewport — resize263 꼴). jsdom은 CSS를 쓰지 않으므로 checkVisibility를
 * 앱 CSS 꼴(styles.css — 휴대폰 질의에서 `.toolbar .wide-only` 숨김, 그 밖에서 `.toolbar .narrow-only` 숨김)로 흉낸다.
 * 고친 것·둔 것: .runtime/r296/progress.md 표(R1·R2·R7·R9·(A2) 고침, R13 크기 예산으로 넣지 않음).
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { LAYOUT_KEY } from '../../src/app/layout';
import { tapeResult } from '../../src/app/measure';
import { RecentStore, recentId, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');

// ───────────────────────── 화면 흉내 ─────────────────────────

interface Screen {
  w: number;
  h: number;
  coarse: boolean;
}
const WIDE: Screen = { w: 1280, h: 800, coarse: false };
/** 좁은 창(마우스 — 분할 화면·창 끌기·확대) */
const NARROW: Screen = { w: 700, h: 800, coarse: false };
/** 태블릿 가로(손가락 — 측정 띠 화면, 넓은 화면) */
const TABLET: Screen = { w: 1024, h: 768, coarse: true };
/** 휴대폰 세로·가로 */
const PORTRAIT: Screen = { w: 390, h: 844, coarse: true };
const LANDSCAPE: Screen = { w: 844, h: 390, coarse: true };
let scr: Screen = WIDE;

/** 앱 CSS의 휴대폰 질의(styles.css — 넓은 화면 전용 단추를 숨기고 좁은 화면 전용 단추를 보임) */
const PHONE_MQ = '(max-width: 759.98px), (pointer: coarse) and (max-height: 499.98px)';

function feature(f: string, s: Screen): boolean {
  const w = /^\(max-width:\s*([\d.]+)px\)$/.exec(f);
  if (w) return s.w <= Number(w[1]);
  const h = /^\(max-height:\s*([\d.]+)px\)$/.exec(f);
  if (h) return s.h <= Number(h[1]);
  if (f === '(pointer: coarse)') return s.coarse;
  return f === '(prefers-reduced-motion: reduce)';
}
const evalQuery = (q: string, s: Screen): boolean => q.split(',').some((alt) => alt.trim().split(/\s+and\s+/).every((f) => feature(f.trim(), s)));

/** 그려지는가(브라우저 checkVisibility 흉내 — 숨김 속성·앱 CSS의 좁은/넓은 화면 전용 단추) */
function shown(el: Element | null): boolean {
  if (!el || !el.isConnected || el.closest('[hidden]')) return false;
  return !el.closest(evalQuery(PHONE_MQ, scr) ? '.toolbar .wide-only' : '.toolbar .narrow-only');
}

type MqlListener = (e: { matches: boolean; media: string }) => void;
const mqls: FakeMql[] = [];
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
  update(): void {
    const m = this.matches;
    if (m === this.last) return;
    this.last = m;
    const e = { matches: m, media: this.media };
    for (const f of [...this.fns]) f(e);
    this.onchange?.(e);
  }
}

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
const viewW = (): number => scr.w;
const viewH = (): number => scr.h - 100;
function notifyRO(): void {
  for (const ro of [...ros]) {
    const entries = [...ro.targets].map((target) => ({ target, contentRect: { width: viewW(), height: viewH() } }));
    if (entries.length) ro.cb(entries as unknown as ResizeObserverEntry[], ro as unknown as ResizeObserver);
  }
}

/** 보이는 화면(visualViewport) 흉내 — 화면 자판은 높이만 줄인다 */
class FakeVV extends EventTarget {
  width = WIDE.w;
  height = WIDE.h;
  offsetTop = 0;
  offsetLeft = 0;
  pageTop = 0;
  pageLeft = 0;
  scale = 1;
}
const vv = new FakeVV();

/** 화면을 바꾼다: 창 크기 → resize(방향이 바뀌면 orientationchange도) → 보이는 화면 resize → 맞음이 바뀐 미디어 질의 change */
function setScreen(next: Screen): void {
  const turned = next.w > next.h !== scr.w > scr.h;
  scr = next;
  window.dispatchEvent(new Event('resize'));
  if (turned) window.dispatchEvent(new Event('orientationchange'));
  vv.width = next.w;
  vv.height = next.h;
  vv.dispatchEvent(new Event('resize'));
  for (const m of [...mqls]) m.update();
}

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

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;

/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임, inputswitch281 꼴) */
const ptr = (type: string, init: MouseEventInit & { pointerType: string; pointerId: number }): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId, isPrimary: true });

/** 최근 문서 저장소 흉내(IndexedDB 대신 — reentry261 꼴) */
class MemBackend implements RecentBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, Blob>();
  async entries(): Promise<RecentEntry[]> {
    return [...this.rows.values()].map((e) => ({ ...e }));
  }
  async put(entry: RecentEntry, data: RecentData): Promise<void> {
    this.rows.set(entry.id, { ...entry });
    this.bytes.set(entry.id, data instanceof Blob ? data : new Blob([data]));
  }
  async touch(entry: RecentEntry): Promise<void> {
    this.rows.set(entry.id, { ...entry });
  }
  async data(id: string): Promise<Blob | null> {
    return this.bytes.get(id) ?? null;
  }
  async dataKeys(): Promise<string[]> {
    return [...this.bytes.keys()];
  }
  async remove(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.rows.delete(id);
      this.bytes.delete(id);
    }
  }
  async clear(): Promise<void> {
    this.rows.clear();
    this.bytes.clear();
  }
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Walk {
  forward: number;
  right: number;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; setWalkInput(i: Walk): void; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { mode: string | null; setResult(r: unknown): void; dispose(): void } | null;
  menu: HTMLElement | null;
  exportDialog: { isOpen: boolean } | null;
  overlay: { paintNow(): void } | null;
  layout: { panelWidth?: number; sheet?: number };
  recent: RecentStore;
  vcb: { el: HTMLElement; shown: boolean };
  stick: { el: HTMLElement };
  panel: { el: HTMLElement; rerender(): void };
  els: {
    themeBtn: HTMLButtonElement;
    viewBtn: HTMLButtonElement;
    secMenuBtn: HTMLButtonElement;
    moreBtn: HTMLButtonElement;
    toolbar: HTMLElement;
    resizer: HTMLElement;
    workspace: HTMLElement;
    camBar: HTMLElement;
  };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  applyLayout(): void;
  savePng(): void;
  toggleMeasure(on?: boolean): void;
  setWalk(on: boolean): void;
  openCamBar(): void;
  closeCamBar(): void;
  setPanelOpen(on: boolean): void;
  refitScene(): void;
  refreshRecent(): Promise<void>;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

const named = (el: Element | null | undefined): string => (!el || el === document.body ? 'body' : `${el.localName}.${(el as HTMLElement).className}`);

describe('296차: 실제 앱 — 창 크기·화면 방향이 바뀌어도 열린 것·끌기·초점·저장이 어긋나지 않는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
    localStorage.removeItem(LAYOUT_KEY);
    for (const k of ['innerWidth', 'innerHeight'] as const) {
      const own = Object.getOwnPropertyDescriptor(window, k);
      Object.defineProperty(window, k, { configurable: true, get: () => (k === 'innerWidth' ? scr.w : scr.h) });
      undo.push(() => (own ? Object.defineProperty(window, k, own) : Reflect.deleteProperty(window, k)));
    }
    const ownVV = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    Object.defineProperty(window, 'visualViewport', { configurable: true, get: () => vv });
    undo.push(() => (ownVV ? Object.defineProperty(window, 'visualViewport', ownVV) : Reflect.deleteProperty(window, 'visualViewport')));
    // jsdom 22에는 checkVisibility가 없다 — 앱 CSS 꼴로(브라우저처럼 그때 화면으로 잰다)
    const ownCV = Object.getOwnPropertyDescriptor(Element.prototype, 'checkVisibility');
    Object.defineProperty(Element.prototype, 'checkVisibility', {
      configurable: true,
      writable: true,
      value(this: Element) {
        return shown(this);
      },
    });
    undo.push(() => (ownCV ? Object.defineProperty(Element.prototype, 'checkVisibility', ownCV) : Reflect.deleteProperty(Element.prototype, 'checkVisibility')));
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
    const ownSIV = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Element.prototype.scrollIntoView = () => {};
    undo.push(() => (ownSIV ? Object.defineProperty(Element.prototype, 'scrollIntoView', ownSIV) : Reflect.deleteProperty(Element.prototype, 'scrollIntoView')));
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
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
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
    vi.restoreAllMocks();
    frames.clear();
    mqls.length = 0;
    ros.clear();
    scr = WIDE;
  });

  it('(가) 메뉴 넷·그림 저장 창: 높이만 바뀌면 창 안으로 다시 놓고, 폭이 바뀌어 닫히면 초점은 보이는 곳(연 버튼 — 그 폭에서 숨으면 3D 보기)', async () => {
    const bad: string[] = [];
    const cv = a.viewer!.canvas;
    // 넓은 화면에서 여는 메뉴 셋, 좁은 창에서 여는 단면 메뉴(좁은 화면 전용 버튼) — 폭을 바꿔 경계를 넘긴다
    const cases: [string, Screen, () => HTMLButtonElement, Screen][] = [
      ['보기', WIDE, () => a.els.viewBtn, NARROW],
      ['보기 설정', WIDE, () => a.els.moreBtn, NARROW],
      ['앱 설정', WIDE, () => a.els.themeBtn, NARROW],
      ['단면(좁은 화면 전용 버튼)', NARROW, () => a.els.secMenuBtn, WIDE],
    ];
    for (const [name, from, btnOf, to] of cases) {
      setScreen(from);
      const btn = btnOf();
      btn.getBoundingClientRect = () => rect(Math.min(600, scr.w - 60), 8, 40, 40);
      try {
        btn.focus();
        btn.click();
        const menu = a.menu;
        if (!menu || !menu.contains(document.activeElement)) {
          bad.push(`${name}: 메뉴가 열리지 않음·메뉴 안 초점 아님`);
          continue;
        }
        // 높이만(주소 막대·자판이 창을 줄이는 브라우저): 닫지 않고 새 창 안으로
        setScreen({ ...from, h: from.h - 200 });
        const top = parseFloat(menu.style.top);
        const maxH = parseFloat(menu.style.maxHeight);
        const left = parseFloat(menu.style.left);
        if (a.menu !== menu) bad.push(`${name}: 높이만 바뀌었는데 닫힘`);
        if (!(top + maxH <= scr.h - 8 && left >= 8 && left + menu.offsetWidth <= scr.w - 8)) bad.push(`${name}: 낮아진 창 밖으로 놓임(top ${top}·max-height ${maxH}·left ${left})`);
        if (!menu.contains(document.activeElement)) bad.push(`${name}: 높이만 바뀌었는데 초점이 메뉴 밖(${named(document.activeElement)})`);
        // 폭이 바뀌면(돌림·창 끌기·확대) 닫고 초점은 연 버튼 — 그 폭에서 숨으면 3D 보기
        setScreen({ ...to });
        const want = shown(btn) ? btn : cv;
        if (a.menu) bad.push(`${name}: 폭이 바뀌었는데 열린 채`);
        if (btn.getAttribute('aria-expanded') !== 'false') bad.push(`${name}: aria-expanded ${btn.getAttribute('aria-expanded')}`);
        if (document.activeElement !== want || !shown(document.activeElement))
          bad.push(`${name}: 닫힌 뒤 초점 ${named(document.activeElement)}(보임 ${shown(document.activeElement)}) — ${named(want)}이어야`);
      } finally {
        Reflect.deleteProperty(btn, 'getBoundingClientRect');
        if (a.menu) btn.click();
      }
    }
    // 그림 저장 창: 넓은 화면 전용 그림 저장 버튼으로 열고, 좁은 창이 된 뒤 ✕로 닫음 → 숨은 버튼 대신 3D 보기
    setScreen(WIDE);
    const png = [...a.els.toolbar.querySelectorAll<HTMLButtonElement>('button.wide-only')].find((b) => b.getAttribute('aria-label') === '그림 저장')!;
    expect(png, '그림 저장 버튼').toBeTruthy();
    png.focus();
    png.click();
    await until(() => !!a.exportDialog?.isOpen, '그림 저장 창이 열리기를');
    const dlg = document.querySelector<HTMLElement>('.export-dialog')!;
    if (!dlg.contains(document.activeElement)) bad.push(`그림 저장 창: 연 창 안 초점 아님(${named(document.activeElement)})`);
    setScreen(NARROW);
    if (!a.exportDialog?.isOpen) bad.push('그림 저장 창: 폭이 바뀌었는데 닫힘');
    dlg.querySelector<HTMLButtonElement>('.ex-head button')!.click();
    if (a.exportDialog?.isOpen) bad.push('그림 저장 창: ✕로 닫히지 않음');
    if (document.activeElement !== cv) bad.push(`그림 저장 창: 연 버튼이 숨었는데 닫힌 뒤 초점 ${named(document.activeElement)}(보임 ${shown(document.activeElement)}) — 3D 보기여야`);
    setScreen(WIDE);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) 패널 가르개를 끄는 사이 넓은 ↔ 좁은 화면이 바뀌면 끌기를 끝내고, 끈 크기를 시작한 꼴 칸에 한 번 쓴다(다른 방향으로 튀거나 끈 크기를 빠뜨리지 않음)', () => {
    const bad: string[] = [];
    const r = a.els.resizer;
    const ws = a.els.workspace;
    ws.getBoundingClientRect = () => rect(0, 50, scr.w, scr.h - 50);
    Object.defineProperty(ws, 'clientHeight', { configurable: true, get: () => scr.h - 50 });
    const set = vi.spyOn(Storage.prototype, 'setItem');
    const writes = (from: number): number => set.mock.calls.slice(from).filter(([k]) => k === LAYOUT_KEY).length;
    const stored = (): Record<string, number> => JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as Record<string, number>;
    const at = (type: string, x: number, y: number): void => void r.dispatchEvent(ptr(type, { pointerType: 'mouse', pointerId: 1, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: y }));
    try {
      // ① 넓은 화면에서 패널 폭을 끌다가(380px) 좁은 창이 됨(확대·창 끌기) → 손 자리 그대로 움직이고 뗌
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({ sheet: 0.3 }));
      a.layout.sheet = 0.3;
      delete a.layout.panelWidth;
      setScreen(WIDE);
      a.applyLayout();
      const n1 = set.mock.calls.length;
      at('pointerdown', 950, 400);
      at('pointermove', 900, 400);
      const w = a.layout.panelWidth;
      if (w !== 380) bad.push(`①: 끈 폭 ${w}(380이어야 — 시험 틀)`);
      setScreen(NARROW);
      at('pointermove', 300, 420);
      if (a.layout.sheet !== 0.3) bad.push(`①: 꼴이 바뀐 뒤 움직임에 시트 높이가 손 자리로 튐 0.3 → ${a.layout.sheet}`);
      if (r.classList.contains('dragging')) bad.push('①: 꼴이 바뀐 뒤 움직였는데 끄는 중(dragging) 그대로');
      at('pointerup', 300, 420);
      if (writes(n1) !== 1) bad.push(`①: 크기 쓰기 ${writes(n1)}번(한 번이어야)`);
      if (stored().panelWidth !== w || stored().sheet !== 0.3) bad.push(`①: 저장 ${JSON.stringify(stored())} — panelWidth ${w}·sheet 0.3이어야(끈 폭이 빠지거나 시트가 바뀜)`);
      // ② 좁은 창에서 시트 높이를 끌다가 넓은 화면이 됨 → 움직이지 않고 뗌
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({ panelWidth: 500 }));
      a.layout.panelWidth = 500;
      delete a.layout.sheet;
      setScreen(NARROW);
      a.applyLayout();
      const n2 = set.mock.calls.length;
      at('pointerdown', 350, 430);
      at('pointermove', 350, 380);
      const f = a.layout.sheet;
      if (!(typeof f === 'number' && Math.abs(f - 0.56) < 1e-9)) bad.push(`②: 끈 시트 ${f}(0.56이어야 — 시험 틀)`);
      setScreen(WIDE);
      at('pointerup', 350, 380);
      if (r.classList.contains('dragging')) bad.push('②: 뗀 뒤에도 끄는 중');
      if (writes(n2) !== 1) bad.push(`②: 크기 쓰기 ${writes(n2)}번(한 번이어야)`);
      if (stored().sheet !== f || stored().panelWidth !== 500) bad.push(`②: 저장 ${JSON.stringify(stored())} — sheet ${f}·panelWidth 500이어야(끈 시트 높이가 빠짐)`);
    } finally {
      set.mockRestore();
      delete a.layout.panelWidth;
      delete a.layout.sheet;
      Reflect.deleteProperty(ws, 'getBoundingClientRect');
      Reflect.deleteProperty(ws, 'clientHeight');
      localStorage.removeItem(LAYOUT_KEY);
      setScreen(WIDE);
      a.applyLayout();
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) 걷기 조이스틱을 누른 채 휴대폰을 돌리면 뗀 것으로 — 새 자리에서 센 걸음으로 튀지 않는다', () => {
    const bad: string[] = [];
    const s = vi.spyOn(a.viewer!, 'setWalkInput');
    const stick = a.stick.el;
    // 조이스틱은 화면 왼쪽 아래(카메라 띠 위) — 돌리면 새 화면 구석으로 옮는다
    stick.getBoundingClientRect = () => rect(20, scr.h - 200, 112, 112);
    const last = (): Walk => s.mock.calls.at(-1)?.[0] ?? { forward: 0, right: 0 };
    const mag = (i: Walk): number => Math.hypot(i.forward, i.right);
    const y = LANDSCAPE.h - 200 + 56 - 30;
    try {
      setScreen(LANDSCAPE);
      a.setWalk(true);
      if (stick.hidden) bad.push('걷는 동안 조이스틱이 숨음(시험 틀)');
      stick.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 7, button: 0, buttons: 1, clientX: 76, clientY: y }));
      const first = last();
      if (!(first.forward > 0)) bad.push(`누름: 앞으로 ${first.forward}(시험 틀)`);
      setScreen(PORTRAIT);
      if (stick.classList.contains('on')) bad.push('돌린 뒤에도 조이스틱을 잡은 채(on)');
      if (mag(last()) !== 0) bad.push(`돌린 뒤에도 걸음 입력 ${JSON.stringify(last())}(멈춰야)`);
      // 손가락은 그대로(같은 화면 자리) 조금 움직임 — 조이스틱 가운데는 새 화면 아래로 옮았다
      stick.dispatchEvent(ptr('pointermove', { pointerType: 'touch', pointerId: 7, buttons: 1, clientX: 77, clientY: y }));
      if (mag(last()) !== 0) bad.push(`돌린 뒤 움직임에 걸음 입력 ${JSON.stringify(last())} — 앞 ${mag(first).toFixed(2)}에서 튐`);
      stick.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 7, buttons: 0, clientX: 77, clientY: y }));
    } finally {
      s.mockRestore();
      a.setWalk(false);
      a.closeCamBar();
      Reflect.deleteProperty(stick, 'getBoundingClientRect');
      setScreen(WIDE);
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(다) 창 끌기 1초(그림 틀 60번 — 틀마다 resize 한 번, 좁은 화면 경계를 넘음)에 저장소 쓰기·알림 칸 바뀜 0, 장면 맞춤·덧그림은 틀마다 한 번 아래', async () => {
    setScreen(WIDE);
    a.openCamBar();
    a.savePng();
    await until(() => !!a.exportDialog?.isOpen, '그림 저장 창이 열리기를');
    frame();
    await settle();
    const set = vi.spyOn(Storage.prototype, 'setItem');
    const refit = vi.spyOn(a, 'refitScene');
    const paint = vi.spyOn(a.overlay!, 'paintNow');
    let live = 0;
    const mo = new MutationObserver((rs) => void (live += rs.length));
    for (const el of document.querySelectorAll('[aria-live],[role=status],[role=alert]')) mo.observe(el, { subtree: true, childList: true, characterData: true });
    const id0 = frameId;
    let most = 0;
    try {
      for (let i = 1; i <= 60; i++) {
        setScreen({ w: WIDE.w - 10 * i, h: WIDE.h, coarse: false });
        notifyRO();
        most = Math.max(most, frames.size);
        frame();
      }
      await settle();
      live += mo.takeRecords().length;
      const n = { setItem: set.mock.calls.length, live, refitScene: refit.mock.calls.length, paintNow: paint.mock.calls.length, rafs: frameId - id0, mostPerFrame: most };
      // 잰 값(RESIZE296_LOG = 적을 파일 — 표 R11 근거, CI는 적지 않음)
      if (process.env.RESIZE296_LOG) writeFileSync(process.env.RESIZE296_LOG, `resize296 창 끌기 1초: ${JSON.stringify(n)}\n`);
      const bad: string[] = [];
      if (n.setItem) bad.push(`저장소 쓰기 ${n.setItem}번(0이어야 — 기억한 크기는 그대로, 보이는 값만 창 안으로)`);
      if (n.live) bad.push(`알림 칸 바뀜 ${n.live}번(0이어야)`);
      if (n.refitScene > 60) bad.push(`장면 맞춤 ${n.refitScene}번(그림 틀 60번보다 많음)`);
      if (n.paintNow > 60) bad.push(`덧그림 ${n.paintNow}번(그림 틀 60번보다 많음)`);
      expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    } finally {
      mo.disconnect();
      set.mockRestore();
      refit.mockRestore();
      paint.mockRestore();
      if (a.exportDialog?.isOpen) a.savePng();
      a.closeCamBar();
      setScreen(WIDE);
      notifyRO();
      frame();
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(마) 화면 자판이 뜨고 내려도(보이는 화면만 줄어듦·창 높이만 줄어듦) 측정값 칸·찾기 칸의 초점·친 글·측정 상태가 그대로', async () => {
    const bad: string[] = [];
    setScreen(TABLET);
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자를 켜는 중');
    // 손가락 기기 측정 띠의 측정값 칸은 결과·안내가 있을 때만 보인다(softkeyboard285 꼴 — 다 잰 결과를 둔다)
    a.measureTool!.setResult(tapeResult([0, 0, 0], [1000, 0, 0]));
    await until(() => a.vcb.shown, '측정 띠 안 측정값 칸');
    const input = a.vcb.el.querySelector('input')!;
    input.focus();
    input.value = '1200';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const same = (what: string): void => {
      if (document.activeElement !== input) bad.push(`${what}: 측정값 칸 초점이 ${named(document.activeElement)}로`);
      if (input.value !== '1200') bad.push(`${what}: 친 글 「${input.value}」`);
      if (a.measureTool?.mode !== 'tape' || !a.vcb.shown) bad.push(`${what}: 측정 ${a.measureTool?.mode}·칸 보임 ${a.vcb.shown}`);
    };
    // iOS 꼴: 보이는 화면만 자판만큼 줄어듦(창 resize 없음)
    vv.height = 420;
    vv.dispatchEvent(new Event('resize'));
    same('보이는 화면만');
    // 창 높이도 줄이는 브라우저(resizes-content): 창 resize — 폭은 그대로
    setScreen({ ...TABLET, h: 420 });
    same('창 높이만');
    setScreen(TABLET);
    same('자판 내림');
    a.toggleMeasure(false);
    await until(() => !a.measureTool?.mode, '줄자를 끄는 중');
    // 구성 탭 찾기 칸
    a.setPanelOpen(true);
    a.doc!.panelTab = 'outline';
    a.panel.rerender();
    await settle();
    const find = a.panel.el.querySelector<HTMLInputElement>('input[type=search]');
    if (!find) bad.push('구성 탭 찾기 칸 없음(시험 틀)');
    else {
      find.focus();
      vv.height = 420;
      vv.dispatchEvent(new Event('resize'));
      setScreen({ ...TABLET, h: 420 });
      if (document.activeElement !== find) bad.push(`찾기 칸: 자판에 초점이 ${named(document.activeElement)}로`);
      setScreen(TABLET);
    }
    a.doc!.panelTab = 'tags';
    a.panel.rerender();
    setScreen(WIDE);
    await settle();
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(A2) 최근 문서 ✕를 마우스로 두 번 누르면(같은 자리 detail 1 → 2) 그 줄 하나만 지운다 — 다시 그린 목록의 다음 줄 ✕가 둘째 누름을 받지 않음', async () => {
    const bad: string[] = [];
    const mem = new MemBackend();
    const saved = a.recent;
    a.recent = new RecentStore(mem);
    const rows = (): string[] => [...document.querySelectorAll('.recent-list .recent-name')].map((x) => x.textContent ?? '');
    const keep = (name: string, ago: number): Promise<void> => mem.put({ id: recentId(name, 10), name, size: 10, time: Date.now() - ago }, new Blob([new Uint8Array(10)]));
    // 같은 자리 = 다시 그린 목록의 같은 차례 줄(jsdom은 자리 셈이 없다 — 지운 줄 자리로 아래 줄이 올라온다)
    const clickX = (i: number, detail: number): void =>
      void document.querySelectorAll<HTMLButtonElement>('.recent-list .recent-del')[i]?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
    try {
      await keep('r1.skp', 0);
      await keep('r2.skp', 60_000);
      await keep('r3.skp', 120_000);
      await a.refreshRecent();
      expect(rows(), '시험 틀').toEqual(['r1.skp', 'r2.skp', 'r3.skp']);
      clickX(0, 1);
      await until(() => rows().length === 2, '첫 누름이 지우고 다시 그리기를');
      clickX(0, 2);
      await settle();
      if (rows().join() !== 'r2.skp,r3.skp' || mem.rows.size !== 2) bad.push(`두 번 누름: 남은 줄 [${rows().join(', ')}]·저장 ${mem.rows.size} — r2·r3 둘이 남아야(둘째 누름이 다음 줄 문서를 지움)`);
      // 세 번 누름(detail 3)도 첫 누름만
      clickX(0, 3);
      await settle();
      if (rows().length !== 2) bad.push(`세 번째 누름(detail 3)이 또 지움 [${rows().join(', ')}]`);
      // 키보드 Enter·Space(·코드 click)는 detail 0 — 누를 때마다 한 줄씩 그대로(앞에서 줄을 더 지웠으면 남은 줄로)
      const left = rows().length;
      if (!left) bad.push('키보드 누름: 지울 줄이 남지 않음(앞 누름들이 다 지움)');
      else {
        clickX(0, 0);
        await until(() => rows().length === left - 1, '키보드 누름이 지우기를');
        if (mem.rows.size !== left - 1) bad.push(`키보드 누름: 저장 ${mem.rows.size}(${left - 1}이어야)`);
      }
    } finally {
      a.recent = saved;
      await a.refreshRecent();
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('정적: 크기 바뀜 듣개는 그대로(창 resize 앱 평생 하나·겹친 것 목록 열 때 하나, orientationchange 0) — 고침은 있는 듣개 안', () => {
    const src = (p: string): string => readFileSync(join(ROOT, 'src/app', p), 'utf8');
    const count = (s: string, re: RegExp): number => s.match(re)?.length ?? 0;
    expect([count(src('app.ts'), /addEventListener\('resize'/g), count(src('picklist.ts'), /addEventListener\('resize'/g)]).toEqual([1, 1]);
    const files = readdirSync(join(ROOT, 'src/app')).filter((f) => f.endsWith('.ts'));
    expect(files.filter((f) => /orientationchange/.test(src(f)))).toEqual([]);
  });
});
