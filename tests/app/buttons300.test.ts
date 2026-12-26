// @vitest-environment jsdom
/**
 * 300차: 오른쪽·가운데 버튼·길게 누르기·펜 옆 버튼·문맥 메뉴 키 견딤 감사(NC 286·STEP 298·DWG 409차와 같은 주제).
 * 사용자는 주 버튼(왼쪽)만 쓰지 않는다 — 마우스 오른쪽 버튼으로 메뉴를 찾거나 잘못 누르고(Mac은 메뉴가 누름에 떠 떼기(pointerup)를 가져가고,
 * Ctrl+누르기는 주 버튼 누름 + 브라우저 메뉴), 가운데 버튼(휠 누름)으로 끌고, 펜 옆 버튼(오른쪽 누름)·손가락 길게 누르기·키보드 메뉴 키(ContextMenu·Shift+F10)를 쓴다.
 * (가) 끌기 손잡이(패널 가르개·걷기 조이스틱)는 주 버튼으로만 끌기를 시작하고, 브라우저 메뉴가 떼기를 가져가 남은 끌기는 버튼 없는 다음 움직임에서 끝난다,
 * (나) 오른쪽·가운데·펜 옆 누름은 한 번만 할 일(방향 잠금·잠글 방향 고르기·뷰 큐브의 「보기를 움직였음」 지우기·측정 점·고르기)을 하지 않는다
 *      (마우스 오른쪽 떼기의 겹친 것 목록은 앱 문맥 메뉴 — 57차 설계),
 * (다) 길게 누르기는 3D 보기에서 앱 목록 한 번(브라우저 메뉴는 코어가 막음), 조이스틱·가르개는 끌기가 이어지고 취소·붙잡기 잃음에 끝난다,
 * (라) 가운데 누름은 링크에서 막지 않고(새 탭) 도구 막대 버튼에 앱 일이 없다, (마) 메뉴 키는 3D 보기에서 고르기 도구면 앱 목록, 줄자·각도기면 브라우저 메뉴를 막는다.
 * 고친 것: .runtime/r300/progress.md 표 P1·P3·P5·P6·P10. 실제 앱(가짜 WebGL2·가짜 미디어 질의 — inputswitch281 꼴), 길게 누르기는 가짜 시계,
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜·감시·시계를 되돌린다(공용 규칙 18번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { LAYOUT_KEY } from '../../src/app/layout';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

// ───────────────────────── 입력 방식 흉내(inputswitch281 꼴) ─────────────────────────

/** 지금 화면: 넓은 창(폭 1280·높이 800)에서 손가락 기기인지만 바꾼다 */
const scr = { w: 1280, h: 800, coarse: false };
function feature(f: string): boolean {
  const w = /^\(max-width:\s*([\d.]+)px\)$/.exec(f);
  if (w) return scr.w <= Number(w[1]);
  const h = /^\(max-height:\s*([\d.]+)px\)$/.exec(f);
  if (h) return scr.h <= Number(h[1]);
  if (f === '(pointer: coarse)') return scr.coarse;
  return f === '(prefers-reduced-motion: reduce)';
}
const evalQuery = (q: string): boolean => q.split(',').some((alt) => alt.trim().split(/\s+and\s+/).every((f) => feature(f.trim())));

type MqlListener = (e: { matches: boolean; media: string }) => void;
const mqls: FakeMql[] = [];
class FakeMql {
  onchange: MqlListener | null = null;
  private readonly fns = new Set<MqlListener>();
  private last: boolean;
  constructor(readonly media: string) {
    this.last = evalQuery(media);
    mqls.push(this);
  }
  get matches(): boolean {
    return evalQuery(this.media);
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
/** 입력 방식을 바꾼다(손가락 기기 ↔ 마우스 — 질의 change만) */
function setInput(coarse: boolean): void {
  scr.coarse = coarse;
  for (const m of [...mqls]) m.update();
}

type PtrInit = MouseEventInit & { pointerType: string; pointerId: number };
/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임). contextmenu도 브라우저처럼 포인터 종류를 싣는다(키로 낸 것은 빈 글) */
const ptr = (type: string, init: PtrInit): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId, isPrimary: true });
const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;

/** 주 버튼이 아닌 누름: [이름, 포인터 종류, button, buttons](가운데는 buttons 4, 펜 옆 버튼은 오른쪽과 같은 2) */
const OTHER: [string, string, number, number][] = [
  ['마우스 오른쪽', 'mouse', 2, 2],
  ['마우스 가운데', 'mouse', 1, 4],
  ['펜 옆 버튼', 'pen', 2, 2],
];
const idOf = (pointerType: string): number => (pointerType === 'mouse' ? 1 : 9);

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
/** 조건이 설 때까지(마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 실제 앱 ─────────────────────────

type Walk = { forward: number; right: number };
interface Tool {
  mode: string | null;
  presses: Map<number, unknown>;
  place(...a: unknown[]): void;
  lockTo(c: string): boolean;
  dispose(): void;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; host: HTMLElement; setWalkInput(i: Walk): void; pickCandidates(...x: unknown[]): unknown; dispose(): void } & Record<string, unknown>) | null;
  measureTool: Tool | null;
  pickList: { element: HTMLElement | null; close(): void } | null;
  stick: { el: HTMLElement };
  menu: HTMLElement | null;
  userMoved: boolean;
  layout: { panelWidth?: number; sheet?: number };
  els: { resizer: HTMLElement; workspace: HTMLElement; measureLock: HTMLButtonElement; toolbar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setWalk(on: boolean): void;
  toggleMeasure(on?: boolean): void;
  applyLayout(): void;
  toggleMeasureLock(): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}
const still = (w: Walk | undefined): boolean => !w || (w.forward === 0 && w.right === 0);
/** 겹친 것 목록 후보 하나(코어 고르기 대신 — inputswitch281 꼴) */
const onePick = (d: SkpDoc): unknown[] => [{ kind: 'mesh', id: d.scene.meshes[0]!.id, index: 0, point: [0, 0, 0] }];

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist')]) await m;
  for (const k of ['innerWidth', 'innerHeight'] as const) {
    const own = Object.getOwnPropertyDescriptor(window, k);
    Object.defineProperty(window, k, { configurable: true, get: () => (k === 'innerWidth' ? scr.w : scr.h) });
    undo.push(() => (own ? Object.defineProperty(window, k, own) : Reflect.deleteProperty(window, k)));
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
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
  localStorage.removeItem(LAYOUT_KEY);
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool && !!a.pickList, '측정 도구·겹친 것 목록을 만드는 중');
  await a.setDoc(sampleDoc());
  await settle();
});
afterAll(() => {
  vi.useRealTimers();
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
  scr.coarse = false;
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

describe('300차: 실제 앱 — 주 버튼이 아닌 누름·길게 누르기·메뉴 키가 끌기를 남기거나 한 번만 할 일을 하지 않는다', () => {
  it('(가) 패널 가르개: 오른쪽·가운데·펜 옆 버튼은 끌기를 시작하지 않고, 브라우저 메뉴(Mac Ctrl+누르기)에 떼기를 잃은 주 버튼 끌기는 버튼 없는 다음 움직임에서 끝난다', () => {
    setInput(false);
    const r = a.els.resizer;
    const ws = a.els.workspace;
    ws.getBoundingClientRect = () => rect(0, 50, scr.w, scr.h - 50);
    const set = vi.spyOn(Storage.prototype, 'setItem');
    const writes = (): number => set.mock.calls.filter(([k]) => k === LAYOUT_KEY).length;
    const fire = (type: string, init: PtrInit): boolean => r.dispatchEvent(ptr(type, init));
    const dragging = (): boolean => r.classList.contains('dragging');
    const { see, bad } = checker();
    try {
      delete a.layout.panelWidth;
      a.applyLayout();
      for (const [name, pointerType, button, buttons] of OTHER) {
        const pointerId = idOf(pointerType);
        const w0 = writes();
        fire('pointerdown', { pointerType, pointerId, button, buttons, clientX: 950, clientY: 400 });
        fire('contextmenu', { pointerType, pointerId, button, clientX: 950, clientY: 400 });
        fire('pointermove', { pointerType, pointerId, buttons, clientX: 800, clientY: 400 });
        see(`${name}: 누른 채 움직임에 끌기 시작(dragging ${dragging()} · 폭 ${a.layout.panelWidth})`, !dragging() && a.layout.panelWidth === undefined);
        // 메뉴가 떼기를 가져감(Mac) — 손을 뗀 뒤 버튼 없이 지나감
        fire('pointermove', { pointerType, pointerId, buttons: 0, clientX: 700, clientY: 400 });
        see(`${name}: 메뉴 뒤 버튼 없는 움직임에 폭이 따라옴(${a.layout.panelWidth})`, a.layout.panelWidth === undefined);
        see(`${name}: 크기 쓰기 ${writes() - w0}번(0이어야)`, writes() === w0);
      }
      // Mac Ctrl+누르기: 주 버튼 누름(끌기 시작 — 그대로) + 브라우저 메뉴가 떼기를 가져감 → 버튼 없는 다음 움직임에서 끝, 폭은 그대로
      fire('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, ctrlKey: true, clientX: 950, clientY: 400 });
      see('Ctrl+누르기: 주 버튼 누름은 끌기 시작(시험 틀)', dragging());
      fire('contextmenu', { pointerType: 'mouse', pointerId: 1, button: 0, ctrlKey: true, clientX: 950, clientY: 400 });
      fire('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: 700, clientY: 400 });
      see('Ctrl+누르기: 메뉴를 닫은 뒤 버튼 없이 지나가도 끄는 중(dragging)', !dragging());
      see(`Ctrl+누르기: 메뉴 뒤 버튼 없는 움직임에 폭이 손을 따라옴(${a.layout.panelWidth})`, a.layout.panelWidth === undefined);
      fire('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: 600, clientY: 400 });
      see(`Ctrl+누르기: 둘째 움직임에도 폭이 따라옴(${a.layout.panelWidth})`, a.layout.panelWidth === undefined);
      const st = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as { panelWidth?: number };
      see(`Ctrl+누르기: 저장된 폭 ${st.panelWidth}(없어야)`, st.panelWidth === undefined);
      // 옛 길에서 남은 끌기를 거둔다(고친 뒤에는 아무 일 없음)
      fire('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 0, clientX: 600, clientY: 400 });
      delete a.layout.panelWidth;
      // 주 버튼 끌기는 그대로: 누름 → 버튼 든 움직임(폭 380) → 뗌
      fire('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 950, clientY: 400 });
      fire('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 1, clientX: 900, clientY: 400 });
      see(`주 버튼 끌기: 폭 ${a.layout.panelWidth}(380이어야)`, a.layout.panelWidth === 380);
      fire('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 0, clientX: 900, clientY: 400 });
      see('주 버튼 끌기: 뗀 뒤에도 끄는 중', !dragging());
    } finally {
      set.mockRestore();
      delete a.layout.panelWidth;
      Reflect.deleteProperty(ws, 'getBoundingClientRect');
      localStorage.removeItem(LAYOUT_KEY);
      a.applyLayout();
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(가) 걷기 조이스틱: 오른쪽·가운데·펜 옆 버튼은 걷기를 시작하지 않고, 브라우저 메뉴에 떼기를 잃은 주 버튼 누름은 버튼 없는 다음 움직임에서 멈춘다(손잡이 가운데)', () => {
    setInput(true);
    a.setWalk(true);
    const stick = a.stick.el;
    const knob = stick.querySelector<HTMLElement>('.stick-knob')!;
    stick.getBoundingClientRect = () => rect(20, 500, 112, 112);
    const walk = vi.spyOn(a.viewer!, 'setWalkInput');
    const moving = (): Walk[] => walk.mock.calls.map((c) => c[0] as Walk).filter((w) => w.forward !== 0 || w.right !== 0);
    const last = (): Walk | undefined => walk.mock.calls.at(-1)?.[0] as Walk | undefined;
    const on = (): boolean => stick.classList.contains('on');
    const fire = (type: string, init: PtrInit): boolean => stick.dispatchEvent(ptr(type, init));
    const { see, bad } = checker();
    try {
      see('손가락 기기 걷기 — 조이스틱 보임(시험 틀)', !stick.hidden);
      for (const [name, pointerType, button, buttons] of OTHER) {
        const pointerId = idOf(pointerType);
        walk.mockClear();
        fire('pointerdown', { pointerType, pointerId, button, buttons, clientX: 76, clientY: 510 });
        fire('contextmenu', { pointerType, pointerId, button, clientX: 76, clientY: 510 });
        // 메뉴가 떼기를 가져감 — 손을 뗀 뒤 버튼 없이 지나감
        fire('pointermove', { pointerType, pointerId, buttons: 0, clientX: 128, clientY: 556 });
        see(`${name}: 걸음 입력 ${moving().length}번(${JSON.stringify(moving()[0] ?? null)}) — 걷기를 시작하면 안 됨`, moving().length === 0);
        see(`${name}: 손잡이를 잡은 채(on ${on()})·손잡이 자리 ${knob.style.transform || '가운데'}`, !on() && !knob.style.transform);
        // 옛 길에서 잡은 손잡이를 거둔다(고친 뒤에는 아무 일 없음)
        fire('pointerup', { pointerType, pointerId, button, buttons: 0, clientX: 128, clientY: 556 });
      }
      // Mac Ctrl+누르기(주 버튼 — 걷기 시작은 그대로) + 브라우저 메뉴가 떼기를 가져감 → 버튼 없는 다음 움직임에서 멈춤
      walk.mockClear();
      fire('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, ctrlKey: true, clientX: 76, clientY: 510 });
      see('Ctrl+누르기: 주 버튼 누름은 걷기(시험 틀)', moving().length > 0 && on());
      fire('contextmenu', { pointerType: 'mouse', pointerId: 1, button: 0, ctrlKey: true, clientX: 76, clientY: 510 });
      fire('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: 128, clientY: 556 });
      see(`Ctrl+누르기: 메뉴 뒤 버튼 없는 움직임에도 걸음 입력 ${JSON.stringify(last())}(멈춰야)`, still(last()));
      see(`Ctrl+누르기: 메뉴 뒤에도 손잡이를 잡은 채(on ${on()} · ${knob.style.transform || '가운데'})`, !on() && !knob.style.transform);
      fire('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 0, clientX: 128, clientY: 556 });
      // 주 버튼(손가락·마우스)은 그대로 걷고 떼면 멈춤
      fire('pointerdown', { pointerType: 'touch', pointerId: 5, button: 0, buttons: 1, clientX: 76, clientY: 510 });
      fire('pointermove', { pointerType: 'touch', pointerId: 5, buttons: 1, clientX: 77, clientY: 506 });
      see(`손가락: 앞으로 걷기(${JSON.stringify(last())})`, (last()?.forward ?? 0) > 0 && on());
      fire('pointerup', { pointerType: 'touch', pointerId: 5, button: 0, buttons: 0, clientX: 77, clientY: 506 });
      see('손가락 뗌: 멈춤', still(last()) && !on());
      fire('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 128, clientY: 556 });
      fire('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 1, clientX: 126, clientY: 556 });
      see(`마우스 주 버튼: 오른쪽으로 걷기(${JSON.stringify(last())})`, (last()?.right ?? 0) > 0 && on());
      fire('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 0, clientX: 126, clientY: 556 });
      see('마우스 뗌: 멈춤', still(last()) && !on());
    } finally {
      walk.mockRestore();
      a.setWalk(false);
      Reflect.deleteProperty(stick, 'getBoundingClientRect');
      setInput(false);
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(나) 펜 옆 버튼·오른쪽·가운데 누름은 방향 잠금·잠글 방향 고르기·뷰 큐브 깃발·측정 점·고르기를 하지 않는다(마우스 오른쪽 떼기의 겹친 것 목록은 앱 문맥 메뉴)', async () => {
    setInput(false);
    const v = a.viewer!;
    const cv = v.canvas;
    const d = a.doc!;
    const { see, bad } = checker();
    const press = (el: Element, pointerType: string, button: number, buttons: number, x = 300, y = 200): void => {
      const pointerId = idOf(pointerType);
      el.dispatchEvent(ptr('pointerdown', { pointerType, pointerId, button, buttons, clientX: x, clientY: y }));
      if (button === 2) el.dispatchEvent(ptr('contextmenu', { pointerType, pointerId, button, clientX: x, clientY: y }));
      el.dispatchEvent(ptr('pointerup', { pointerType, pointerId, button, buttons: 0, clientX: x, clientY: y }));
      if (button === 1) el.dispatchEvent(ptr('auxclick', { pointerType, pointerId, button, clientX: x, clientY: y }));
    };
    // 1 측정 띠 방향 잠금 버튼(손가락·펜은 누르는 순간 — 141차; 마우스는 click)
    const lock = vi.spyOn(a, 'toggleMeasureLock').mockImplementation(() => {});
    try {
      for (const [name, pointerType, button, buttons] of OTHER) {
        lock.mockClear();
        press(a.els.measureLock, pointerType, button, buttons);
        see(`방향 잠금 버튼 — ${name}: 잠금을 ${lock.mock.calls.length}번 바꿈(0이어야)`, lock.mock.calls.length === 0);
      }
      lock.mockClear();
      a.els.measureLock.dispatchEvent(ptr('pointerdown', { pointerType: 'pen', pointerId: 9, button: 0, buttons: 1, clientX: 5, clientY: 5 }));
      see(`방향 잠금 버튼 — 펜 끝: ${lock.mock.calls.length}번(한 번 — 시험 틀)`, lock.mock.calls.length === 1);
    } finally {
      lock.mockRestore();
    }
    // 3 뷰 큐브: 코어는 큐브에 주 버튼만 받는다 — 앱의 「보기를 움직였음」 깃발도 주 버튼만 지운다(지우면 시트 높이가 바뀔 때 확대해 둔 보기를 전체 보기로 덮음)
    const cube = v.host.querySelector<HTMLElement>('.v3d-cube');
    see('뷰 큐브(시험 틀)', !!cube);
    const moved0 = a.userMoved;
    for (const [name, pointerType, button, buttons] of OTHER) {
      a.userMoved = true;
      if (cube) press(cube, pointerType, button, buttons, 5, 5);
      see(`뷰 큐브 — ${name}: 「보기를 움직였음」을 지움(코어는 그 누름에 보기를 바꾸지 않는다)`, a.userMoved);
    }
    a.userMoved = moved0;
    // 10 잠글 방향 고르기 줄·9 측정 점(줄자)
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자 켜기');
    const t = a.measureTool!;
    const menu = document.getElementById('measure-lockmenu');
    see('잠글 방향 줄(시험 틀)', !!menu);
    // 줄의 방향 버튼은 방향을 잡는 동안만 채워진다 — 같은 꼴(data-lock) 버튼 하나를 두고 고르기는 lockTo 감시로 센다
    const pick = document.createElement('button');
    pick.setAttribute('data-lock', 'x');
    menu?.append(pick);
    const lockTo = vi.spyOn(t, 'lockTo').mockReturnValue(false);
    const place = vi.spyOn(t, 'place').mockImplementation(() => {});
    try {
      for (const [name, pointerType, button, buttons] of OTHER) {
        lockTo.mockClear();
        pick.dispatchEvent(ptr('pointerdown', { pointerType, pointerId: idOf(pointerType), button, buttons, clientX: 5, clientY: 5 }));
        see(`잠글 방향 줄 — ${name}: 방향 잠금 ${lockTo.mock.calls.length}번(0이어야)`, lockTo.mock.calls.length === 0);
        // 옛 길이 건 1초 닫기 시계를 거둔다(취소 — 고친 뒤에는 아무 일 없음)
        pick.dispatchEvent(ptr('pointercancel', { pointerType, pointerId: idOf(pointerType), clientX: 5, clientY: 5 }));
      }
      lockTo.mockClear();
      pick.dispatchEvent(ptr('pointerdown', { pointerType: 'pen', pointerId: 9, button: 0, buttons: 1, clientX: 5, clientY: 5 }));
      see(`잠글 방향 줄 — 펜 끝: ${lockTo.mock.calls.length}번(한 번 — 시험 틀)`, lockTo.mock.calls.length === 1);
      pick.dispatchEvent(ptr('pointercancel', { pointerType: 'pen', pointerId: 9, clientX: 5, clientY: 5 }));
      for (const [name, pointerType, button, buttons] of OTHER) {
        place.mockClear();
        press(cv, pointerType, button, buttons);
        see(`줄자 — ${name}: 점 ${place.mock.calls.length}개(0이어야)`, place.mock.calls.length === 0);
        see(`줄자 — ${name}: 남은 누름 ${t.presses.size}`, t.presses.size === 0);
      }
      place.mockClear();
      press(cv, 'mouse', 0, 1);
      see(`줄자 — 마우스 주 버튼: 점 ${place.mock.calls.length}개(하나 — 시험 틀)`, place.mock.calls.length === 1);
    } finally {
      lockTo.mockRestore();
      place.mockRestore();
      pick.remove();
      a.toggleMeasure(false);
    }
    // 11 고르기 도구: 고른 것은 그대로, 겹친 것 목록은 마우스 오른쪽 떼기만(앱 문맥 메뉴 — 설계)
    const picks = vi.spyOn(v, 'pickCandidates').mockReturnValue(onePick(d));
    try {
      const sel0 = d.selection;
      for (const [name, pointerType, button, buttons] of OTHER) {
        // 줄자 누름과 다른 자리(가운데 두 번 누르기 — 코어 전체 보기 — 로 이어지지 않게)
        press(cv, pointerType, button, buttons, 420, 260);
        const list = !!a.pickList?.element;
        // 479차: 펜 옆 버튼도 마우스 오른쪽처럼 겹친 것 목록(Pointer Events — 옆 버튼은 오른쪽 버튼·문맥 메뉴에 맞춘 것, button·buttons 2). 전에는 마우스만이었다
        if (name === '마우스 오른쪽' || name === '펜 옆 버튼') see(`고르기 — ${name}: 겹친 것 목록(앱 문맥 메뉴)이 열리지 않음`, list);
        else see(`고르기 — ${name}: 겹친 것 목록이 열림`, !list);
        see(`고르기 — ${name}: 고른 것이 바뀜`, d.selection === sel0);
        a.pickList?.close();
      }
    } finally {
      picks.mockRestore();
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(다) 길게 누르기(가짜 시계): 3D 보기는 앱 목록 한 번·브라우저 메뉴는 막힘, 조이스틱·가르개는 길게 눌러도 끌기가 이어지고 취소·붙잡기 잃음에 끝난다', () => {
    setInput(true);
    const v = a.viewer!;
    const cv = v.canvas;
    const d = a.doc!;
    const { see, bad } = checker();
    const stick = a.stick.el;
    const r = a.els.resizer;
    const ws = a.els.workspace;
    const picks = vi.spyOn(v, 'pickCandidates').mockReturnValue(onePick(d));
    const walk = vi.spyOn(v, 'setWalkInput');
    const set = vi.spyOn(Storage.prototype, 'setItem');
    const last = (): Walk | undefined => walk.mock.calls.at(-1)?.[0] as Walk | undefined;
    const on = (): boolean => stick.classList.contains('on');
    const touch = (el: Element, type: string, pointerId: number, x: number, y: number, buttons = 1): boolean => el.dispatchEvent(ptr(type, { pointerType: 'touch', pointerId, button: 0, buttons, clientX: x, clientY: y }));
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      // 3D 보기(고르기 도구): 손가락을 500 ms 두면 겹친 것 목록 — 브라우저 길게 누르기 메뉴(contextmenu)는 코어가 막고 앱이 둘째 목록을 열지 않음
      touch(cv, 'pointerdown', 31, 200, 150);
      vi.advanceTimersByTime(600);
      const list = a.pickList?.element ?? null;
      see('3D 보기 길게 누르기 — 겹친 것 목록(시험 틀)', !!list);
      const ctx = ptr('contextmenu', { pointerType: 'touch', pointerId: 31, button: 0, clientX: 200, clientY: 150 });
      cv.dispatchEvent(ctx);
      see('3D 보기 길게 누르기 — 브라우저 메뉴를 막지 않음(코어)', ctx.defaultPrevented);
      see(`3D 보기 길게 누르기 — 목록이 바뀌거나 늘어남(${document.querySelectorAll('.pick-list').length})`, a.pickList?.element === list && document.querySelectorAll('.pick-list').length === 1);
      touch(cv, 'pointerup', 31, 200, 150, 0);
      a.pickList?.close();
      // 걷기 조이스틱: 길게 눌러도 걷기가 이어지고(앱이 끊지 않음), 브라우저가 취소(pointercancel)·붙잡기 잃음을 보내면 멈춘다
      a.setWalk(true);
      stick.getBoundingClientRect = () => rect(20, 500, 112, 112);
      see(`조이스틱에 고를 글이 없음(길게 누르기 글 고르기·말풍선 — 「${stick.textContent?.trim()}」)`, !stick.textContent?.trim());
      touch(stick, 'pointerdown', 41, 76, 510);
      vi.advanceTimersByTime(800);
      stick.dispatchEvent(ptr('contextmenu', { pointerType: 'touch', pointerId: 41, button: 0, clientX: 76, clientY: 510 }));
      see(`조이스틱 길게 누르기 — 걷기가 끊김(${JSON.stringify(last())} · on ${on()})`, (last()?.forward ?? 0) > 0 && on());
      touch(stick, 'pointermove', 41, 78, 508);
      see(`조이스틱 길게 누른 뒤 움직임 — 걷기가 이어지지 않음(${JSON.stringify(last())})`, (last()?.forward ?? 0) > 0 && on());
      touch(stick, 'pointercancel', 41, 78, 508, 0);
      see(`조이스틱 취소 — 멈추지 않음(${JSON.stringify(last())} · on ${on()})`, still(last()) && !on());
      touch(stick, 'pointerdown', 42, 76, 510);
      vi.advanceTimersByTime(800);
      touch(stick, 'lostpointercapture', 42, 76, 510, 0);
      see(`조이스틱 붙잡기 잃음 — 멈추지 않음(${JSON.stringify(last())} · on ${on()})`, still(last()) && !on());
      a.setWalk(false);
      // 패널 가르개(넓은 화면 손가락 기기 — 태블릿): 길게 눌러도 끌기가 이어지고, 취소에 끝나며 크기를 한 번 쓴다
      ws.getBoundingClientRect = () => rect(0, 50, scr.w, scr.h - 50);
      delete a.layout.panelWidth;
      a.applyLayout();
      see(`가르개에 고를 글이 없음(「${r.textContent?.trim()}」)`, !r.textContent?.trim());
      const w0 = set.mock.calls.filter(([k]) => k === LAYOUT_KEY).length;
      touch(r, 'pointerdown', 51, 950, 400);
      vi.advanceTimersByTime(800);
      r.dispatchEvent(ptr('contextmenu', { pointerType: 'touch', pointerId: 51, button: 0, clientX: 950, clientY: 400 }));
      touch(r, 'pointermove', 51, 900, 400);
      see(`가르개 길게 누른 뒤 끌기 — 폭 ${a.layout.panelWidth}(380이어야)·dragging ${r.classList.contains('dragging')}`, a.layout.panelWidth === 380 && r.classList.contains('dragging'));
      touch(r, 'pointercancel', 51, 900, 400, 0);
      const w1 = set.mock.calls.filter(([k]) => k === LAYOUT_KEY).length - w0;
      see(`가르개 취소 — 끄는 중 남음(${r.classList.contains('dragging')})·크기 쓰기 ${w1}번(한 번이어야)`, !r.classList.contains('dragging') && w1 === 1);
    } finally {
      vi.useRealTimers();
      picks.mockRestore();
      walk.mockRestore();
      set.mockRestore();
      a.pickList?.close();
      a.setWalk(false);
      Reflect.deleteProperty(stick, 'getBoundingClientRect');
      Reflect.deleteProperty(ws, 'getBoundingClientRect');
      delete a.layout.panelWidth;
      localStorage.removeItem(LAYOUT_KEY);
      a.applyLayout();
      setInput(false);
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(라)(마) 가운데 누름은 링크에서 막지 않고 도구 막대 버튼에 앱 일이 없으며, 메뉴 키는 3D 보기에서 고르기 도구면 앱 목록·줄자면 브라우저 메뉴를 막는다', async () => {
    setInput(false);
    await settle();
    const v = a.viewer!;
    const cv = v.canvas;
    const d = a.doc!;
    const { see, bad } = checker();
    // (라) 링크: 가운데 누름(auxclick)은 브라우저 새 탭 — 앱이 막지 않는다
    const links = [...document.querySelectorAll<HTMLAnchorElement>('a[href]')];
    see(`링크(시험 틀 — ${links.length}개)`, links.length >= 2);
    for (const l of links) {
      const e = ptr('auxclick', { pointerType: 'mouse', pointerId: 1, button: 1, clientX: 5, clientY: 5 });
      l.dispatchEvent(e);
      see(`링크 ${l.getAttribute('href')}: 가운데 누름(새 탭)을 막음`, !e.defaultPrevented);
    }
    // 도구 막대 버튼: 가운데 누름(누름·뗌·auxclick — click은 오지 않는다)에 메뉴·눌림·펼침·도구가 그대로
    const btns = [...a.els.toolbar.querySelectorAll<HTMLButtonElement>('button')];
    const state = (): string => btns.map((b) => `${b.getAttribute('aria-pressed')}|${b.getAttribute('aria-expanded')}`).join();
    const s0 = state();
    for (const b of btns) {
      b.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 4, clientX: 5, clientY: 5 }));
      b.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 0, clientX: 5, clientY: 5 }));
      b.dispatchEvent(ptr('auxclick', { pointerType: 'mouse', pointerId: 1, button: 1, clientX: 5, clientY: 5 }));
    }
    see(`도구 막대 버튼 ${btns.length}개 가운데 누름 — 메뉴가 열림`, !a.menu);
    see('도구 막대 가운데 누름 — 눌림·펼침 상태가 바뀜', state() === s0);
    see(`도구 막대 가운데 누름 — 측정 도구가 켜짐(${a.measureTool?.mode})`, !a.measureTool?.mode);
    // (마) 메뉴 키: 3D 보기에 초점 — 고르기 도구면 겹친 것 목록(앱 문맥 메뉴), 줄자·각도기면 앱 일 없이 브라우저 메뉴를 코어가 막음
    const picks = vi.spyOn(v, 'pickCandidates').mockReturnValue(onePick(d));
    const keys: [string, KeyboardEventInit][] = [
      ['메뉴 키', { key: 'ContextMenu' }],
      ['Shift+F10', { key: 'F10', shiftKey: true }],
    ];
    try {
      for (const [name, init] of keys) {
        cv.focus();
        const k = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true });
        cv.dispatchEvent(k);
        see(`고르기 도구 3D 보기 ${name}: 앱 목록이 열리지 않음(막음 ${k.defaultPrevented})`, !!a.pickList?.element && k.defaultPrevented);
        a.pickList?.close();
      }
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape', '줄자 켜기');
      for (const [name, init] of keys) {
        cv.focus();
        cv.dispatchEvent(new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true }));
        // 키로 낸 contextmenu — 포인터 종류가 빈 글
        const c = ptr('contextmenu', { pointerType: '', pointerId: 0, button: 0, clientX: 0, clientY: 0 });
        cv.dispatchEvent(c);
        see(`줄자 중 3D 보기 ${name}: 앱 목록이 열림`, !a.pickList?.element);
        see(`줄자 중 3D 보기 ${name}: 브라우저 메뉴가 3D 보기를 가림(막지 않음)`, c.defaultPrevented);
      }
    } finally {
      picks.mockRestore();
      a.pickList?.close();
      a.toggleMeasure(false);
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

// ───────────────────────── 정적: 버튼 검사 자리(소스 글) ─────────────────────────

/** 주석을 뺀 소스 글(줄 차례는 그대로 — pointercancel248 꼴) */
const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/(^|\s)\/\/.*$/gm, '$1');
/** marker(그대로의 글) 뒤 첫 「{」부터 짝 「}」까지의 몸통(없으면 빈 글) */
const body = (src: string, marker: string): string => {
  const at = src.indexOf(marker);
  if (at < 0) return '';
  const open = src.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return '';
};

describe('300차 감사 표 — 끌기·누르는 순간 하는 일의 버튼 검사(소스 글)', () => {
  it('끌기 시작은 주 버튼만, 끌기 움직임은 마우스 주 버튼이 떼어졌으면 같은 끝내기로, 누르는 순간 하는 일은 주 버튼만 — 듣개 수·길게 누르기 CSS 그대로', () => {
    const app = code(read('src/app/app.ts'));
    const stick = code(read('src/app/joystick.ts'));
    const measure = code(read('src/app/measure.ts'));
    const css = read('src/app/styles.css');
    const { see, bad } = checker();
    const has = (what: string, src: string, marker: string, line: string): void => see(`${what}: ${line}`, body(src, marker).includes(line));
    const RELEASED = "if (e.pointerType === 'mouse' && !(e.buttons & 1))";
    // P5 가르개·P6 조이스틱(끌기 손잡이)
    has('P5 가르개 누름 — 주 버튼만', app, `    el.addEventListener('pointerdown', (e) => {`, 'if (e.button !== 0) return;');
    has('P5 가르개 움직임 — 메뉴에 떼기를 잃은 끌기는 end로', app, `    el.addEventListener('pointermove', (e) => {`, `${RELEASED} return end(e);`);
    has('P6 조이스틱 누름 — 주 버튼만', stick, `    this.el.addEventListener('pointerdown', (e) => {`, 'if (e.button !== 0) return;');
    has('P6 조이스틱 움직임 — 메뉴에 떼기를 잃은 누름은 release로', stick, `    this.el.addEventListener('pointermove', (e) => {`, `${RELEASED} return this.release();`);
    // P1·P10 누르는 순간 잠금(손가락·펜), P3 뷰 큐브 깃발
    has('P1 방향 잠금 버튼 — 주 버튼만', app, `    measureLock.addEventListener('pointerdown', (e) => {`, 'if (e.button !== 0) return;');
    has('P10 잠글 방향 줄 — 주 버튼만', measure, `    m.addEventListener('pointerdown', (e) => {`, 'if (e.button !== 0) return;');
    // 508차: 깃발은 뗄 때 보기 바탕의 듣개 하나가 적는다(누르기·끌기를 가름 — 큐브 누름 듣개 하나를 뺌)
    has('P3 뷰 큐브 — 주 버튼 누름만 봄', app, `        if (cube && cube.contains(e.target as Node)) {`, 'cubeDown = e.button === 0 ? { x: e.clientX, y: e.clientY } : null;');
    // 610차 +1: 발주 목록의 칸에서 손을 떼기 전까지 다시 그리지 않게 하는 것(누르는 순간 하는 일이 없다)
    // 듣개 수(src/app — 주석 뺌): 누름 12·contextmenu 2(겹친 것 목록)·auxclick 0·mousedown 0·lostpointercapture 1(조이스틱) — 새 듣개 0
    const files = readdirSync(join(ROOT, 'src/app')).filter((f) => f.endsWith('.ts'));
    const count = (re: RegExp): string[] => files.flatMap((f) => code(read(`src/app/${f}`)).split('\n').filter((l) => re.test(l)).map((l) => `${f}: ${l.trim()}`));
    const downs = count(/'pointerdown'/);
    see(`누름 듣개 ${downs.length}(12이어야):\n  ${downs.join('\n  ')}`, downs.length === 12);
    const menus = count(/addEventListener\('contextmenu'/);
    see(`contextmenu 듣개 ${menus.length}(겹친 것 목록 둘이어야):\n  ${menus.join('\n  ')}`, menus.length === 2 && menus.every((l) => l.startsWith('picklist.ts')));
    see(`auxclick·mousedown 듣개 0(${count(/'(auxclick|mousedown)'/).join(' | ')})`, count(/'(auxclick|mousedown)'/).length === 0);
    const lost = count(/'lostpointercapture'/);
    see(`lostpointercapture 듣개 하나(조이스틱 — ${lost.join(' | ')})`, lost.length === 1 && lost[0]!.startsWith('joystick.ts'));
    // (다) 길게 누르기 CSS: 3D 보기는 iOS 확대경·말풍선·글 고르기를 막고, 끌기 손잡이는 브라우저 몸짓을 막는다(글 없음 — 실제 앱 시험)
    /** 맨 위 단계의 그 고르개 규칙 모두(같은 고르개가 여러 곳 — .view-host 셋)의 몸통 */
    const rule = (sel: string): string =>
      css
        .split(`\n${sel} {`)
        .slice(1)
        .map((s) => s.slice(0, s.indexOf('}')))
        .join('\n');
    for (const p of ['-webkit-touch-callout: none;', 'user-select: none;']) see(`.view-host ${p}`, rule('.view-host').includes(p));
    for (const sel of ['.resizer', '.walk-stick']) see(`${sel} touch-action: none;`, rule(sel).includes('touch-action: none;'));
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
  });
});
