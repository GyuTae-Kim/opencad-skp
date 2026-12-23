// @vitest-environment jsdom
/**
 * 281차: 입력 방식 바꿈 견딤 감사 — 노트북 겸 태블릿(2-in-1)·외부 마우스·펜. 쓰는 동안 키보드를 떼거나(태블릿 모드) 마우스를 꽂고 빼면
 * `(pointer: coarse)` 질의 값이 바뀌고, 한 화면에서 손가락·마우스·펜(pointerType touch/mouse/pen)을 섞어 쓴다.
 * (가) 시작할 때 한 번 정한 입력 방식 값이 남아 바뀐 뒤에도 옛 꼴로 동작하지 않는다(파일 고르기 거르기·걷기 조이스틱),
 * (나) 손가락과 마우스·펜을 섞을 때 앞 입력의 상태가 남아 뒤 입력이 잘못 동작하지 않는다(조이스틱·정밀 조준·펜 지우개·겹친 것 목록),
 * (다) 입력 방식에 맞춘 안내 글이 바뀐 방식을 따른다(걷기 안내·측정 안내), (라) 손가락 기기 누름 칸 크기는 CSS 질의라 바뀌면 따라간다(정적).
 * 고친 것(.runtime/r281/progress.md 표 A): G1 파일 칸 거르기(accept)를 앱을 띄울 때 한 번 정함, G2 걷는 동안 입력 방식이 바뀌어도 조이스틱·걷기 안내가
 * 앞 방식 그대로(손가락으로 누른 채 마우스로 바뀌면 걷기도 남음), G3~G5 측정 안내·잠금 안내·고른 안내 글이 다음 측정 동작까지 앞 방식 그대로.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — resize263 꼴: 미디어 질의 흉내는 바꾸며 change를 보낸다), 기다림은 조건과 마감 시간(공용 규칙 13번),
 * 파일 끝에 이 파일이 건 시계를 모두 끈다(공용 규칙 18번).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SKP_ACCEPT } from '../../src/app/format';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

// ───────────────────────── 입력 방식 흉내 ─────────────────────────

/** 지금 화면: 넓은 창(폭 1280·높이 800)에서 손가락 기기인지만 바꾼다(마우스를 꽂고 빼도 창 크기는 그대로) */
const scr = { w: 1280, h: 800, coarse: false };
/** 미디어 질의 한 조각: max-width·max-height·pointer: coarse(움직임 줄이기는 늘 맞음), 나머지는 맞지 않음 */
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
/** matchMedia 흉내: matches는 그때 잰다(브라우저처럼), change는 setInput이 맞음이 바뀐 질의에만 보낸다 */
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
/** 입력 방식을 바꾼다(태블릿 모드 ↔ 노트북 — 창 크기는 그대로라 resize는 없고 질의 change만) */
function setInput(coarse: boolean): void {
  scr.coarse = coarse;
  for (const m of [...mqls]) m.update();
}

/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임, timejump266 꼴) */
const ptr = (type: string, init: MouseEventInit & { pointerType: string; pointerId: number }): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId, isPrimary: true });
/** 칸 자리 가짜(jsdom은 늘 0) */
const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;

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
  aiming: boolean;
  presses: Map<number, unknown>;
  cancelTap: boolean;
  cursor: { type: string } | null;
  place(...a: unknown[]): void;
  dispose(): void;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; setWalkInput(i: Walk): void; pickCandidates(...x: unknown[]): unknown; dispose(): void } & Record<string, unknown>) | null;
  measureTool: Tool | null;
  pickList: { element: HTMLElement | null; close(): void } | null;
  measureHint: string | null;
  stick: { el: HTMLElement };
  els: { fileInput: HTMLInputElement; camText: HTMLElement; measureText: HTMLElement; stSel: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setWalk(on: boolean): void;
  toggleMeasure(on?: boolean): void;
  chooseFile(): void;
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
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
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

/** 걷기 입력 기록과 마지막 값 */
function watchWalk(): { last(): Walk | undefined; calls(): number; restore(): void } {
  const s = vi.spyOn(a.viewer!, 'setWalkInput');
  return { last: () => s.mock.calls.at(-1)?.[0] as Walk | undefined, calls: () => s.mock.calls.length, restore: () => s.mockRestore() };
}
const still = (w: Walk | undefined): boolean => !!w && w.forward === 0 && w.right === 0;

describe('281차: 실제 앱 — 쓰는 동안 입력 방식이 바뀌거나 손가락·마우스·펜을 섞어도 앞 방식의 값·상태가 남지 않는다', () => {
  it('(가)(다) 걷기: 마우스로 걷다 손가락으로 바뀌면 조이스틱·손가락 안내가 뜨고, 조이스틱을 누른 채 마우스로 바뀌면 조이스틱이 숨고 걷기가 멈춘다', () => {
    setInput(false);
    a.setWalk(true);
    const stick = a.stick.el;
    stick.getBoundingClientRect = () => rect(20, 500, 112, 112);
    const sub = (): string => a.els.camText.querySelector('.mb-sub')?.textContent ?? '';
    const hid = (): boolean => stick.hidden === true;
    const walk = watchWalk();
    const { see, bad } = checker();
    try {
      see('마우스로 걷기 — 조이스틱 숨음', hid());
      see(`마우스로 걷기 — 키 안내(${sub()})`, sub().includes('W/S'));
      setInput(true);
      see('손가락으로 바뀜 — 조이스틱 보임', !hid());
      see(`손가락으로 바뀜 — 손가락 안내(${sub()})`, sub().includes('조이스틱: 걷기'));
      // 조이스틱 위쪽을 손가락으로 누른 채(앞으로 걷는 중) 마우스로 바뀜
      stick.hidden = false;
      stick.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 5, button: 0, buttons: 1, clientX: 76, clientY: 510 }));
      see('손가락 조이스틱 — 앞으로 걷기', (walk.last()?.forward ?? 0) > 0);
      setInput(false);
      see('마우스로 바뀜 — 조이스틱 숨음', hid());
      see(`마우스로 바뀜 — 걷기 멈춤(${JSON.stringify(walk.last())})`, still(walk.last()));
      see('마우스로 바뀜 — 손잡이 놓음', !stick.classList.contains('on'));
      see(`마우스로 바뀜 — 키 안내(${sub()})`, sub().includes('W/S'));
    } finally {
      walk.restore();
      a.setWalk(false);
    }
    expect(bad, '어긴 것').toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(가) 파일 고르기: 거르기(accept)는 고를 때의 입력 방식으로 — 손가락 기기는 거르지 않고 마우스 기기는 .skp', () => {
    const fi = a.els.fileInput;
    const click = vi.spyOn(fi, 'click').mockImplementation(() => {});
    const { see, bad } = checker();
    try {
      for (const coarse of [false, true, false, true]) {
        setInput(coarse);
        a.chooseFile();
        const got = fi.getAttribute('accept');
        see(`${coarse ? '손가락' : '마우스'}으로 고름 — accept ${got}`, coarse ? got === null : got === SKP_ACCEPT);
      }
      see('고르기 창 넷', click.mock.calls.length === 4);
    } finally {
      click.mockRestore();
      setInput(false);
    }
    expect(bad, '어긴 것').toEqual([]);
  });

  it('(다) 측정 안내: 줄자를 켠 채 입력 방식이 바뀌면 측정 띠·상태 줄의 안내가 바뀐 방식의 글로(다음 측정 동작을 기다리지 않음)', async () => {
    setInput(false);
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자 켜기');
    const bar = (): string => a.els.measureText.querySelector('.mb-hint')?.textContent ?? '';
    const st = (): string => a.els.stSel.textContent ?? '';
    const { see, bad } = checker();
    try {
      const mouse = '모서리를 두 번 누르면';
      const finger = '길게 누르면 정밀 조준';
      see(`마우스 — 안내(${a.measureHint})`, !!a.measureHint?.includes(mouse));
      see(`마우스 — 상태 줄(${st()})`, st().includes(mouse));
      setInput(true);
      see(`손가락으로 바뀜 — 안내(${a.measureHint})`, !!a.measureHint?.includes(finger));
      see(`손가락으로 바뀜 — 측정 띠(${bar()})`, bar().includes(finger));
      see(`손가락으로 바뀜 — 상태 줄(${st()})`, st().includes(finger) && !st().includes(mouse));
      setInput(false);
      see(`마우스로 돌아옴 — 측정 띠(${bar()})`, bar().includes(mouse));
      see(`마우스로 돌아옴 — 상태 줄(${st()})`, st().includes(mouse) && !st().includes(finger));
    } finally {
      a.toggleMeasure(false);
    }
    expect(bad, '어긴 것').toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(나) 걷기 조이스틱: 손가락으로 걷는 동안 3D 보기 마우스 끌기는 걷기를 바꾸지 않고, 놓은 뒤에는 마우스·펜으로 다시 잡으며 남는 손잡이가 없다', () => {
    setInput(true);
    a.setWalk(true);
    const stick = a.stick.el;
    stick.getBoundingClientRect = () => rect(20, 500, 112, 112);
    const cv = a.viewer!.canvas;
    const walk = watchWalk();
    const { see, bad } = checker();
    const on = (): boolean => stick.classList.contains('on');
    try {
      see('손가락 기기 — 조이스틱 보임', !stick.hidden);
      stick.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 5, button: 0, buttons: 1, clientX: 76, clientY: 510 }));
      const n = walk.calls();
      // 손가락을 둔 채 3D 보기를 마우스로 끌기(둘러보기)·조이스틱 위 마우스 움직임
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 600, clientY: 300 }));
      cv.dispatchEvent(ptr('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 1, clientX: 640, clientY: 320 }));
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 640, clientY: 320 }));
      stick.dispatchEvent(ptr('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: 130, clientY: 556 }));
      see('마우스 끌기·움직임 — 걷기 입력 그대로', walk.calls() === n && (walk.last()?.forward ?? 0) > 0 && on());
      stick.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 5, button: 0, clientX: 76, clientY: 510 }));
      see('손가락 뗌 — 멈춤·손잡이 놓음', still(walk.last()) && !on());
      // 마우스로 오른쪽, 펜으로 앞 — 각각 떼거나 취소하면 멈춤
      stick.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 128, clientY: 556 }));
      see('마우스로 잡음 — 오른쪽', (walk.last()?.right ?? 0) > 0 && on());
      stick.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 128, clientY: 556 }));
      see('마우스 뗌 — 멈춤', still(walk.last()) && !on());
      stick.dispatchEvent(ptr('pointerdown', { pointerType: 'pen', pointerId: 9, button: 0, buttons: 1, clientX: 76, clientY: 506 }));
      see('펜으로 잡음 — 앞으로', (walk.last()?.forward ?? 0) > 0 && on());
      stick.dispatchEvent(ptr('pointercancel', { pointerType: 'pen', pointerId: 9, clientX: 76, clientY: 506 }));
      see('펜 취소 — 멈춤', still(walk.last()) && !on());
      stick.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 6, button: 0, buttons: 1, clientX: 30, clientY: 556 }));
      stick.dispatchEvent(ptr('lostpointercapture', { pointerType: 'touch', pointerId: 6, clientX: 30, clientY: 556 }));
      see('손가락 붙잡기 잃음 — 멈춤', still(walk.last()) && !on());
    } finally {
      walk.restore();
      a.setWalk(false);
      setInput(false);
    }
    expect(bad, '어긴 것').toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(나) 줄자: 손가락 길게 누름(정밀 조준) 중 마우스 누름은 조준을 그만두고, 둘 다 뗀 뒤 마우스·펜 누르기는 점 — 펜 지우개는 점이 아니고 떠 있는 펜은 가리킴', async () => {
    setInput(true);
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자 켜기');
    const t = a.measureTool!;
    const cv = a.viewer!.canvas;
    const place = vi.spyOn(t, 'place').mockImplementation(() => {});
    const types = (): unknown[] => place.mock.calls.map((c) => c[2]);
    const { see, bad } = checker();
    try {
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 11, button: 0, buttons: 1, clientX: 100, clientY: 100 }));
      await until(() => t.aiming, '정밀 조준이 시작되기를');
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 300, clientY: 200 }));
      see('조준 중 마우스 누름 — 조준 그만', !t.aiming);
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 11, button: 0, clientX: 100, clientY: 100 }));
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 300, clientY: 200 }));
      see(`둘 다 뗌 — 점 없음(${types().join()})`, place.mock.calls.length === 0);
      see('둘 다 뗌 — 남은 누름·누르기 취소 없음', t.presses.size === 0 && !t.cancelTap);
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, clientX: 300, clientY: 200 }));
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', pointerId: 1, button: 0, clientX: 300, clientY: 200 }));
      see(`다음 마우스 누르기 — 점(${types().join()})`, types().join() === 'mouse');
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'pen', pointerId: 3, button: 0, buttons: 1, clientX: 420, clientY: 260 }));
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'pen', pointerId: 3, button: 0, clientX: 420, clientY: 260 }));
      see(`펜 누르기 — 점(${types().join()})`, types().join() === 'mouse,pen');
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'pen', pointerId: 3, button: 5, buttons: 32, clientX: 500, clientY: 260 }));
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'pen', pointerId: 3, button: 5, clientX: 500, clientY: 260 }));
      see(`펜 지우개 — 점 아님(${types().join()})`, place.mock.calls.length === 2);
      cv.dispatchEvent(ptr('pointermove', { pointerType: 'pen', pointerId: 3, buttons: 0, clientX: 520, clientY: 280 }));
      see(`떠 있는 펜 — 가리킴(${t.cursor?.type})`, t.cursor?.type === 'pen');
      see('남은 누름 없음', t.presses.size === 0 && !t.aiming);
    } finally {
      place.mockRestore();
      a.toggleMeasure(false);
      setInput(false);
    }
    expect(bad, '어긴 것').toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(나) 겹친 것 목록: 마우스 오른쪽으로 연 목록은 손가락 누름(바깥)에 닫히고, 그 뒤 마우스 오른쪽 누르기는 다시 연다', async () => {
    setInput(false);
    const v = a.viewer!;
    const d = a.doc!;
    const cv = v.canvas;
    const picks = vi.spyOn(v, 'pickCandidates').mockReturnValue([{ kind: 'mesh', id: d.scene.meshes[0]!.id, index: 0, point: [0, 0, 0] }]);
    const right = (): void => {
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 2, buttons: 2, clientX: 120, clientY: 120 }));
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', pointerId: 1, button: 2, clientX: 120, clientY: 120 }));
    };
    const { see, bad } = checker();
    try {
      right();
      see('마우스 오른쪽 — 목록 열림', !!a.pickList?.element);
      // 바깥 누르기 닫기는 연 다음 차례에 단다(kbd closeOutside)
      await settle();
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 21, button: 0, buttons: 1, clientX: 600, clientY: 400 }));
      see('손가락 누름(바깥) — 목록 닫힘', !a.pickList?.element);
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 21, button: 0, clientX: 600, clientY: 400 }));
      right();
      see('그 뒤 마우스 오른쪽 — 다시 열림', !!a.pickList?.element);
    } finally {
      a.pickList?.close();
      picks.mockRestore();
    }
    expect(bad, '어긴 것').toEqual([]);
    expect(uncaught).toEqual([]);
  });
});

// ───────────────────────── 정적: 질의를 읽는 자리 ─────────────────────────

describe('281차 감사 표 — 손가락 기기 질의를 읽는 자리(소스 글)', () => {
  it('(가)(라) coarse 질의는 change를 듣고, JS가 읽는 자리는 모두 그때그때이며, 누름 칸 크기는 CSS 질의뿐이다', () => {
    const app = read('src/app/app.ts');
    const css = read('src/app/styles.css');
    const { see, bad } = checker();
    // 질의 change: 입력 방식이 바뀌면 조이스틱·걷기 안내(refreshCamBar)·측정 안내(refreshHint)·상태 줄과 측정 띠(refreshStatus)를 다시
    const at = app.indexOf("this.coarseQuery?.addEventListener('change', () => {");
    const body = at < 0 ? '' : app.slice(at, app.indexOf('});', at));
    see('coarseQuery change 듣기', at >= 0);
    for (const call of ['this.refreshCamBar();', 'this.measureTool?.refreshHint();', 'this.refreshStatus();']) see(`change에서 ${call}`, body.includes(call));
    // 파일 칸은 만들 때 거르기를 정하지 않고, 고를 때(chooseFile) 지금 질의로
    see('파일 칸을 만들 때 accept를 정하지 않음', !/h\('input', \{ type: 'file'[^\n]*accept/.test(app));
    const choose = app.slice(app.indexOf('  chooseFile(): void {'), app.indexOf('  chooseFile(): void {') + 600);
    see('고를 때 지금 질의로 accept', /this\.coarseQuery\?\.matches/.test(choose.split('\n  }')[0]!));
    // JS가 coarse 질의를 읽는 자리(표 A G1~G7): 모두 함수 안에서 그때(필드 초기값·만들 때 한 번이 아님)
    const reads = app.split('\n').filter((l) => l.includes('coarseQuery?.matches'));
    see(`coarse 읽는 자리 일곱(${reads.length})`, reads.length === 7);
    // (라) JS는 손가락 여부로 크기·class를 달지 않는다(누름 칸 크기는 CSS 질의 — 브라우저가 바뀔 때 다시 맞춘다)
    for (const f of ['src/app/app.ts', 'src/app/measure.ts', 'src/app/shortcuts.ts', 'src/app/joystick.ts', 'src/app/picklist.ts'])
      for (const l of read(f).split('\n')) if (/coarse|touch\(\)/i.test(l) && /\.style\.(?:width|height|min|padding)|classList\.(?:add|toggle)\('(?:touch|coarse)/.test(l)) see(`${f}: 손가락 여부로 크기·class — ${l.trim()}`, false);
    const coarseCss = css.split('\n').filter((l) => l.includes('pointer: coarse'));
    // 325차: 휴대폰 가로 덩이(패널째 굴림·몸통 최소 96px — orientation325) 한 줄을 더해 열일곱
    // 561차: 그림 저장 창의 「인쇄 크기」 칸 한 덩이를 더해 열여덟
    // 565차: 재단 배치 칸 한 덩이를 더해 열아홉
    see(`CSS coarse 질의 열아홉 줄(${coarseCss.length})`, coarseCss.length === 19);
    for (const l of coarseCss) see(`CSS coarse는 @media 질의 — ${l.trim()}`, l.startsWith('@media '));
    // matchMedia(…).matches를 바로 읽는 자리는 무늬 한도(시작 한 번 — 기기 메모리 어림, 263차 판정)와 테마 처음 값뿐
    const direct: string[] = [];
    for (const f of ['src/app/app.ts', 'src/app/texlimits.ts', 'src/app/theme.ts', 'src/app/measure.ts']) for (const l of read(f).split('\n')) if (/matchMedia\('[^']*'\)\.matches/.test(l)) direct.push(`${f.slice(8)}: ${l.trim()}`);
    see(`바로 읽는 자리(${direct.join(' | ')})`, direct.length === 3 && direct.every((x) => x.startsWith('texlimits.ts') || x.startsWith('theme.ts')));
    expect(bad, '어긴 것').toEqual([]);
  });
});
