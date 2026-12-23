// @vitest-environment jsdom
/**
 * 328차: 동시 입력 방식 감사(WCAG 2.5.6 + 2.1.1 — NC 314차와 같은 주제). 손 떨림·한 손 사용자는 손가락과 마우스·키보드를 섞어 쓰고,
 * 태블릿에 트랙패드·키보드를 붙인 사람·터치 노트북 사용자는 「손가락 기기」로 판정되기 쉽다 — 판정 하나로 마우스·키보드 길을 끄면 쓸 수 없다.
 * (나) 손가락 판정 + 마우스: 3D 보기 끌기·휠·오른쪽 누름(겹친 것 목록)·측정 맴돌기(커서 mouse)가 된다
 * (다) 마우스 판정 + 손가락: 손가락 끌기·길게 누르기(겹친 것 목록 기다림)·측정 누르기(touch 점)가 된다
 * (라) 손가락 판정 + 키보드: 바로 가기 키(T 줄자·Esc)가 듣고, Tab으로 닿는 칸이 마우스 판정과 같다
 * (마) 판정이 바뀔 때(키보드·트랙패드를 이음 — matchMedia change, 창 폭 760 경계): 숨는 칸(측정 띠·고른 것 카드·휴대폰 막대 「안내 모두 고르기」) 안
 *      초점이 문서로 빠지지 않고 3D 보기로, 측정값 칸 초점은 옮긴 칸·3D 보기로(263차 그대로)
 * 소스 글: mousedown·touchstart만 듣는 자리·any-pointer·hover: none 판정 0, 손가락 CSS 덩이 안 초점 테두리 지움 0.
 * 판정 표: .runtime/r328/progress.md. 실제 앱(inputswitch281 꼴 — 가짜 WebGL2·그림 틀·matchMedia). jsdom은 CSS를 쓰지 않으므로 checkVisibility를
 * 앱 CSS 갈래(styles.css 측정 띠·고른 것 카드·손가락 휴대폰 막대·휴대폰 막대 넓은/좁은 전용)로 흉낸다. 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── 화면·입력 방식 흉내 ─────────────────────────

/** 지금 화면(넓은 창 1280×800에서 시작) */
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
/** matchMedia 흉내: matches는 그때 잰다(브라우저처럼), change는 맞음이 바뀐 질의에만 만든 차례대로 보낸다 */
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
/** 화면·입력 방식을 바꾼다(브라우저 차례: 창 크기가 바뀌면 resize 먼저, 그다음 질의 change) */
function setScreen(next: Partial<typeof scr>): void {
  const resized = (next.w !== undefined && next.w !== scr.w) || (next.h !== undefined && next.h !== scr.h);
  Object.assign(scr, next);
  if (resized) window.dispatchEvent(new Event('resize'));
  for (const m of [...mqls]) m.update();
}

/** 앱 CSS 갈래(styles.css): 측정 띠·고른 것 카드(1812 — 카메라 띠 뺌, 고른 안내 카드는 늘), 카드 단추(1823~1838), 손가락 휴대폰 막대(1847), 휴대폰 막대(2142) */
const BAND_MQ = '(max-width: 759.98px), (pointer: coarse)';
const PHONE_MQ = '(max-width: 759.98px), (pointer: coarse) and (max-height: 499.98px)';
const COARSE_PHONE_MQ = '(pointer: coarse) and (max-width: 759.98px), (pointer: coarse) and (max-height: 499.98px)';
/** 그려지는가(브라우저 checkVisibility 흉내) */
function shown(el: Element | null): boolean {
  if (!el || !el.isConnected || el.closest('[hidden]')) return false;
  const bar = el.closest('.measure-bar');
  if (bar && !bar.classList.contains('cam-bar') && !evalQuery(BAND_MQ) && !bar.matches('.sel-bar.is-guide')) return false;
  const guide = !!bar?.classList.contains('is-guide');
  if (el.closest('.sel-bar .sel-all')) return guide && scr.coarse;
  if (el.closest('.sel-bar .sel-del, .sel-bar .sel-hide')) return guide;
  if (guide && el.closest('.sel-more')) return false;
  if (el.closest('.vcb-undo, .vcb-redo') && !bar) return false;
  if (el.closest('.toolbar .tb-selall')) return evalQuery(COARSE_PHONE_MQ);
  if (el.closest(evalQuery(PHONE_MQ) ? '.toolbar .wide-only' : '.toolbar .narrow-only')) return false;
  return !el.closest(scr.coarse ? '.fine-only' : '.coarse-only');
}

/** Tab으로 닿는 칸(꺼짐·tabindex -1·inert·그려지지 않음 뺌) */
function tabStops(): string[] {
  const out: string[] = [];
  for (const el of document.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')) {
    if ((el as HTMLButtonElement).disabled || el.getAttribute('tabindex') === '-1' || el.closest('[inert]') || !shown(el)) continue;
    out.push(`${el.localName}.${String(el.className).split(' ')[0]}:${el.getAttribute('aria-label') ?? el.title ?? ''}`);
  }
  return out;
}

/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임, inputswitch281 꼴) */
const ptr = (type: string, init: MouseEventInit & { pointerType: string; pointerId: number }): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId, isPrimary: true });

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

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; pickCandidates(...x: unknown[]): unknown; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { mode: string | null; cursor: { type: string } | null; place(...a: unknown[]): void; dispose(): void } | null;
  pickList: { element: HTMLElement | null; press: unknown; close(): void } | null;
  els: { measureBar: HTMLElement; selBar: HTMLElement; toolbar: HTMLElement };
  vcb: { input: HTMLInputElement; shown: boolean };
  panelOpen: boolean;
  userMoved: boolean;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  select(sel: unknown): void;
  stopSlideshow(): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — inputswitch281과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist')]) await m;
  for (const k of ['innerWidth', 'innerHeight'] as const) {
    const own = Object.getOwnPropertyDescriptor(window, k);
    Object.defineProperty(window, k, { configurable: true, get: () => (k === 'innerWidth' ? scr.w : scr.h) });
    undo.push(() => (own ? Object.defineProperty(window, k, own) : Reflect.deleteProperty(window, k)));
  }
  const ownCheck = Object.getOwnPropertyDescriptor(Element.prototype, 'checkVisibility');
  Element.prototype.checkVisibility = function (this: Element): boolean {
    return shown(this);
  };
  undo.push(() => (ownCheck ? Object.defineProperty(Element.prototype, 'checkVisibility', ownCheck) : Reflect.deleteProperty(Element.prototype, 'checkVisibility')));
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
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
  mqls.length = 0;
  Object.assign(scr, { w: 1280, h: 800, coarse: false });
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

const canvas = (): HTMLCanvasElement => a.viewer!.canvas;
const drag = (type: string, id: number): void => {
  const cv = canvas();
  cv.dispatchEvent(ptr('pointerdown', { pointerType: type, pointerId: id, button: 0, buttons: 1, clientX: 300, clientY: 300 }));
  cv.dispatchEvent(ptr('pointermove', { pointerType: type, pointerId: id, buttons: 1, clientX: 340, clientY: 330 }));
  cv.dispatchEvent(ptr('pointerup', { pointerType: type, pointerId: id, button: 0, clientX: 340, clientY: 330 }));
};
const key = (k: string): void => void canvas().dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

describe('328차: 실제 앱 — 판정 하나로 마우스·손가락·키보드 길이 꺼지지 않는다', () => {
  it('(나) 손가락 판정 + 마우스: 끌기·휠이 3D 보기에 닿고, 오른쪽 누름이 겹친 것 목록을 열며, 줄자 맴돌기가 마우스 커서다', async () => {
    setScreen({ w: 1280, h: 800, coarse: true });
    const cv = canvas();
    const v = a.viewer!;
    const picks = vi.spyOn(v, 'pickCandidates').mockReturnValue([{ kind: 'mesh', id: a.doc!.scene.meshes[0]!.id, index: 0, point: [0, 0, 0] }]);
    const { see, bad } = checker();
    try {
      a.userMoved = false;
      drag('mouse', 1);
      see('마우스 끌기 — 3D 보기가 받음', a.userMoved);
      a.userMoved = false;
      cv.dispatchEvent(new WheelEvent('wheel', { deltaY: 120, bubbles: true, cancelable: true, clientX: 300, clientY: 300 }));
      see('휠 — 3D 보기가 받음', a.userMoved);
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 2, buttons: 2, clientX: 120, clientY: 120 }));
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', pointerId: 1, button: 2, clientX: 120, clientY: 120 }));
      see('오른쪽 누름 — 겹친 것 목록', !!a.pickList?.element);
      a.pickList?.close();
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape', '줄자 켜기');
      cv.dispatchEvent(ptr('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: 420, clientY: 260 }));
      see(`줄자 맴돌기 — 커서 ${a.measureTool?.cursor?.type}`, a.measureTool?.cursor?.type === 'mouse');
    } finally {
      a.pickList?.close();
      a.toggleMeasure(false);
      picks.mockRestore();
    }
    expect(bad, '어긴 것').toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(다) 마우스 판정 + 손가락: 손가락 끌기가 3D 보기에 닿고, 길게 누르기를 기다리며(겹친 것 목록), 줄자 누르기가 손가락 점이다', async () => {
    setScreen({ w: 1280, h: 800, coarse: false });
    const cv = canvas();
    const { see, bad } = checker();
    a.userMoved = false;
    drag('touch', 21);
    see('손가락 끌기 — 3D 보기가 받음', a.userMoved);
    cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 22, button: 0, buttons: 1, clientX: 200, clientY: 200 }));
    see('손가락 누름 — 길게 누르기 기다림(겹친 것 목록)', !!a.pickList?.press);
    cv.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 22, button: 0, clientX: 200, clientY: 200 }));
    see('손가락 뗌 — 기다림 거둠', !a.pickList?.press);
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자 켜기');
    const t = a.measureTool!;
    const place = vi.spyOn(t, 'place').mockImplementation(() => {});
    try {
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 23, button: 0, buttons: 1, clientX: 260, clientY: 240 }));
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 23, button: 0, clientX: 260, clientY: 240 }));
      see(`줄자 손가락 누르기 — 점(${place.mock.calls.map((c) => c[2]).join()})`, place.mock.calls.map((c) => c[2]).join() === 'touch');
    } finally {
      place.mockRestore();
      a.toggleMeasure(false);
    }
    expect(bad, '어긴 것').toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(라) 손가락 판정 + 키보드: T·Esc 바로 가기가 듣고, Tab으로 닿는 칸이 마우스 판정과 같다', async () => {
    const { see, bad } = checker();
    setScreen({ w: 1280, h: 800, coarse: false });
    await settle();
    const fine = tabStops();
    setScreen({ coarse: true });
    await settle();
    const coarse = tabStops();
    see(`Tab 칸 ${fine.length} → ${coarse.length}: 빠짐 ${fine.filter((x) => !coarse.includes(x)).join(' | ')}`, fine.every((x) => coarse.includes(x)));
    canvas().focus();
    key('t');
    see(`T — 줄자(${a.measureTool?.mode})`, a.measureTool?.mode === 'tape');
    key('Escape');
    see(`Esc — 끔(${a.measureTool?.mode})`, !a.measureTool?.mode);
    setScreen({ coarse: false });
    expect(bad, '어긴 것').toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(마) 판정이 바뀔 때: 숨는 띠·카드·막대 단추 안 초점은 3D 보기로, 측정값 칸 초점은 옮긴 칸·3D 보기로(문서로 빠지지 않음)', async () => {
    const { see, bad } = checker();
    const cv = canvas();
    const landed = (what: string, want?: Element | null): void => {
      const el = document.activeElement;
      see(`${what} — 초점 ${el?.localName}.${String((el as HTMLElement | null)?.className ?? '').split(' ')[0]}(그려짐 ${shown(el)})`, shown(el) && el !== document.body && (want === undefined || el === want));
    };
    const closeOf = (bar: HTMLElement): HTMLButtonElement => bar.querySelector<HTMLButtonElement>('.mb-acts')!.lastElementChild as HTMLButtonElement;
    try {
      // ① 넓은 화면 태블릿(손가락) → 트랙패드를 이어 마우스 판정: 측정 띠가 숨는다
      setScreen({ w: 1280, h: 800, coarse: true });
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape' && !a.els.measureBar.hidden, '줄자 켜기');
      const close = closeOf(a.els.measureBar);
      close.focus();
      see('① 띠 ✕ 초점(손가락 — 보임)', document.activeElement === close && shown(close));
      setScreen({ coarse: false });
      landed('① 마우스 판정 — 숨은 측정 띠 안 초점', cv);
      a.toggleMeasure(false);

      // ② 고른 것 카드(손가락 — 패널 닫힘) → 마우스 판정: 카드가 숨는다
      setScreen({ coarse: true });
      a.panelOpen = false;
      a.select({ kind: 'material', name: a.doc!.materials[0]!.name });
      await until(() => !a.els.selBar.hidden, '고른 것 카드');
      const selClose = closeOf(a.els.selBar);
      selClose.focus();
      see('② 카드 ✕ 초점(손가락 — 보임)', document.activeElement === selClose && shown(selClose));
      setScreen({ coarse: false });
      landed('② 마우스 판정 — 숨은 카드 안 초점', cv);
      a.select(null);
      a.panelOpen = true;

      // ③ 마우스 기기 좁은 창(띠 화면) → 창 폭 760 넘음(창 넓힘·확대 되돌림): 측정 띠가 숨는다
      setScreen({ w: 700, coarse: false });
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape' && !a.els.measureBar.hidden, '줄자 켜기(좁은 창)');
      const close3 = closeOf(a.els.measureBar);
      close3.focus();
      see('③ 띠 ✕ 초점(좁은 창 — 보임)', document.activeElement === close3 && shown(close3));
      setScreen({ w: 1280 });
      landed('③ 넓은 창 — 숨은 측정 띠 안 초점', cv);
      a.toggleMeasure(false);

      // ④ 손가락 휴대폰(좁은 창) → 마우스 판정: 띠 화면은 그대로인데 손가락 휴대폰 막대 「안내 모두 고르기」가 숨는다
      setScreen({ w: 390, h: 844, coarse: true });
      await settle();
      const all = a.els.toolbar.querySelector<HTMLButtonElement>('.tb-selall');
      see('④ 휴대폰 막대 「안내 모두 고르기」 단추', !!all);
      if (all) {
        all.hidden = false;
        all.disabled = false;
        all.focus();
        see('④ 막대 단추 초점(손가락 휴대폰 — 보임)', document.activeElement === all && shown(all));
        setScreen({ coarse: false });
        landed('④ 마우스 판정(좁은 창) — 숨은 막대 단추 초점', cv);
        all.hidden = true;
      }
      setScreen({ w: 1280, h: 800, coarse: false });
      await settle();

      // ⑤ 측정값 칸(넓은 화면 — 3D 보기 오른쪽 아래) → 손가락 판정: 칸이 띠 안으로 옮겨 숨으면 3D 보기(263차 그대로)
      a.toggleMeasure(true);
      await until(() => a.measureTool?.mode === 'tape' && a.vcb.shown, '줄자 켜기(측정값 칸)');
      a.vcb.input.focus();
      see('⑤ 측정값 칸 초점', document.activeElement === a.vcb.input);
      setScreen({ coarse: true });
      landed('⑤ 손가락 판정 — 측정값 칸 초점', a.vcb.shown ? a.vcb.input : cv);
    } finally {
      a.select(null);
      a.toggleMeasure(false);
      a.panelOpen = true;
      setScreen({ w: 1280, h: 800, coarse: false });
    }
    expect(bad, '어긴 것').toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

// ───────────────────────── 소스 글: 판정 자리 ─────────────────────────

describe('328차 감사 표 — 한 입력 길만 듣거나 입력 판정으로 길을 끄는 자리(소스 글)', () => {
  it('mousedown·touchstart만 듣는 자리·any-pointer·any-hover·hover: none·ontouchstart·maxTouchPoints 판정 0, 손가락 CSS 덩이 안 초점 테두리 지움 0', () => {
    const { see, bad } = checker();
    const files = readdirSync(join(ROOT, 'src/app')).filter((n) => /\.(ts|css)$/.test(n));
    for (const f of files) {
      const src = read(`src/app/${f}`);
      for (const [what, re] of [
        ['mousedown', /['"]mousedown['"]/g],
        ['mouseup', /['"]mouseup['"]/g],
        ['touchstart', /['"]touchstart['"]/g],
        ['touchend', /['"]touchend['"]/g],
        ['ontouchstart', /ontouchstart/g],
        ['maxTouchPoints', /maxTouchPoints/g],
        ['any-pointer', /any-pointer/g],
        ['any-hover', /any-hover/g],
        ['hover: none', /hover:\s*none/g],
      ] as const)
        see(`src/app/${f}: ${what} ${src.match(re)?.length}`, !re.test(src));
    }
    // 손가락 덩이(@media … pointer: coarse … { … 0열 }) 안에 초점 테두리를 지우는 줄이 없다(손가락 판정 + 키보드 — 초점 보임)
    const css = read('src/app/styles.css').split('\n');
    let blocks = 0;
    for (let i = 0; i < css.length; i++) {
      if (!/^@media[^{]*pointer: coarse/.test(css[i]!)) continue;
      blocks++;
      for (let j = i + 1; j < css.length && css[j] !== '}'; j++) see(`styles.css:${j + 1} 손가락 덩이 안 초점 테두리 지움 — ${css[j]!.trim()}`, !/outline:\s*(none|0)\b/.test(css[j]!));
    }
    // 덩이 수는 inputswitch281의 CSS coarse 열일곱 줄 가운데 @media 머리(325차 가로 덩이 포함), 561차 그림 저장 창의 「인쇄 크기」 칸(44px·16px), 565차 재단 배치 칸(44px·16px)까지 19
    see(`손가락 덩이 ${blocks}`, blocks === 19);
    expect(bad, '어긴 것').toEqual([]);
  });
});
