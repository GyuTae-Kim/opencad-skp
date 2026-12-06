// @vitest-environment jsdom
/**
 * 379차: 탭이 숨을 때(앱 바꾸기·탭 바꾸기·화면 끔) 브라우저가 pointercancel·pointerup을 보내지 않으면 손가락 누름 장부가 남았다(286차 「둔 것」의 다음 후보 —
 * 그때는 걷기 조이스틱만 숨김에 뗐다). 측정 도구(줄자·각도기)는 옛 손가락이 장부(presses)에 남아 돌아온 뒤 한 손가락 누르기가 「둘째 손가락」으로 읽혀
 * 모두 무시됐고(손가락은 누를 때마다 새 pointerId라 측정을 끌 때까지), 정밀 조준(길게 누르기)은 떼지 않을 손가락을 기다리며 남거나 조준 시계가 숨은 동안 울렸다.
 * 겹친 것 목록(고르기 도구 길게 누르기·마우스 오른쪽)은 기다리던 길게 누르기 시계가 숨은 동안 울려 돌아오면 부르지 않은 목록이 열려 있었다.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — inputswitch281 꼴)에서 손가락을 누른 채 탭을 숨겼다 보이고 (가) 측정 도구 장부가 비어 다음 한 손가락 누르기가 점을 찍는지,
 * (나) 정밀 조준·조준 시계가 남지 않는지, (다) 겹친 것 목록의 기다리던 누름이 거둬지는지, (라) 지킴 — 보이기만 오면 장부를 건드리지 않고 도구는 켠 채,
 * 측정 도구가 꺼진 채 숨어도 오류가 없는지 본다. 어긴 것 목록 전체를 메시지로 낸다. 기다림은 조건과 마감 시간(공용 규칙 13번),
 * 파일 끝에 이 파일이 건 시계와 바꾼 전역·문서 보임 상태를 모두 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임, timejump266 꼴) */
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

/** 탭 보이기·숨기기(문서 visibilityState·hidden과 visibilitychange — hiddentab286 꼴). 숨을 때 pointercancel·pointerup은 보내지 않는다 */
function setVisible(on: boolean): void {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !on });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'visible' : 'hidden') });
  document.dispatchEvent(new Event('visibilitychange'));
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Tool {
  mode: string | null;
  aiming: boolean;
  presses: Map<number, unknown>;
  cancelTap: boolean;
  aimTimer: unknown;
  cursor: { type: string } | null;
  place(...a: unknown[]): void;
  dispose(): void;
}
interface Picks {
  enabled: boolean;
  element: HTMLElement | null;
  press: unknown;
  right: unknown;
  close(): void;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; pickCandidates(...x: unknown[]): unknown; dispose(): void } & Record<string, unknown>) | null;
  measureTool: Tool | null;
  pickList: Picks | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
  a?.pickList?.close();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  Reflect.deleteProperty(document, 'hidden');
  Reflect.deleteProperty(document, 'visibilityState');
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

describe('379차: 실제 앱 — 손가락을 누른 채 탭이 숨으면(떼기·취소 사건 없이) 돌아온 뒤 누름 장부가 남지 않는다', () => {
  it('(가) 줄자: 손가락을 누른 채 숨었다 돌아오면 장부가 비고, 다음 한 손가락 누르기가 점을 찍는다', async () => {
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자 켜기');
    const t = a.measureTool!;
    const cv = a.viewer!.canvas;
    const place = vi.spyOn(t, 'place').mockImplementation(() => {});
    const { see, bad } = checker();
    try {
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 21, button: 0, buttons: 1, clientX: 100, clientY: 100 }));
      see('시험 틀 — 누른 손가락 하나', t.presses.size === 1);
      setVisible(false);
      setVisible(true);
      await settle();
      see(`돌아온 뒤 남은 누름 ${t.presses.size}(0이어야)`, t.presses.size === 0);
      see('돌아온 뒤 누르기 취소 표시 없음', !t.cancelTap);
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 22, button: 0, buttons: 1, clientX: 300, clientY: 200 }));
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 22, button: 0, clientX: 300, clientY: 200 }));
      see(`돌아온 뒤 한 손가락 누르기 — 점 ${place.mock.calls.length}번(1번이어야 — 옛 손가락이 남으면 둘째 손가락으로 읽혀 0)`, place.mock.calls.length === 1 && place.mock.calls[0]?.[2] === 'touch');
      see(`그 뒤 남은 누름 ${t.presses.size}`, t.presses.size === 0);
    } finally {
      place.mockRestore();
      a.toggleMeasure(false);
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(나) 줄자 정밀 조준: 조준 중 숨으면 돌아와도 조준·십자선이 남지 않고, 조준 시계를 기다리던 중 숨으면 그 시계를 거둔다', async () => {
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자 켜기');
    const t = a.measureTool!;
    const cv = a.viewer!.canvas;
    const place = vi.spyOn(t, 'place').mockImplementation(() => {});
    const { see, bad } = checker();
    try {
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 31, button: 0, buttons: 1, clientX: 120, clientY: 110 }));
      await until(() => t.aiming, '정밀 조준이 시작되기를');
      setVisible(false);
      setVisible(true);
      await settle();
      see('조준 중 숨었다 돌아옴 — 조준 그만', !t.aiming);
      see(`조준 중 숨었다 돌아옴 — 십자선 커서 ${t.cursor?.type ?? '없음'}(aim이 아니어야)`, t.cursor?.type !== 'aim');
      see(`조준 중 숨었다 돌아옴 — 남은 누름 ${t.presses.size}`, t.presses.size === 0);
      see(`조준 중 숨었다 돌아옴 — 점 ${place.mock.calls.length}번(찍지 않음)`, place.mock.calls.length === 0);
      // 조준 시계를 기다리는 동안 숨음(숨은 동안 시계가 울리면 떼지 않을 손가락으로 조준이 시작된다)
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 32, button: 0, buttons: 1, clientX: 140, clientY: 120 }));
      see('시험 틀 — 조준 시계가 걸림', t.aimTimer !== null);
      setVisible(false);
      see('조준 시계를 기다리던 중 숨음 — 시계를 거둠', t.aimTimer === null);
      setVisible(true);
      await settle();
      see('조준 시계를 기다리던 중 숨었다 돌아옴 — 조준 없음', !t.aiming);
    } finally {
      place.mockRestore();
      a.toggleMeasure(false);
    }
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(다) 겹친 것 목록: 손가락 길게 누르기·마우스 오른쪽 누름을 기다리던 중 숨으면 거둬 숨은 동안 목록이 열리지 않는다', async () => {
    const pl = a.pickList!;
    const cv = a.viewer!.canvas;
    const { see, bad } = checker();
    see('시험 틀 — 고르기 도구(목록 켬)', pl.enabled);
    cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 41, button: 0, buttons: 1, clientX: 200, clientY: 150 }));
    see('시험 틀 — 길게 누르기를 기다림', pl.press !== null);
    setVisible(false);
    see('길게 누르기를 기다리던 중 숨음 — 기다림을 거둠', pl.press === null);
    setVisible(true);
    await settle();
    see('돌아온 뒤 열린 목록 없음', pl.element === null);
    cv.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', pointerId: 1, button: 2, buttons: 2, clientX: 220, clientY: 160 }));
    see('시험 틀 — 오른쪽 누름을 쥠', pl.right !== null);
    setVisible(false);
    see('오른쪽 누름을 쥔 채 숨음 — 거둠', pl.right === null);
    setVisible(true);
    await settle();
    pl.close();
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });

  it('(라) 지킴: 보이기 사건만 오면 장부를 건드리지 않고, 숨었다 돌아와도 도구는 켠 그대로, 측정 도구가 꺼진 채 숨어도 오류가 없다', async () => {
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자 켜기');
    const t = a.measureTool!;
    const cv = a.viewer!.canvas;
    const { see, bad } = checker();
    try {
      cv.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 51, button: 0, buttons: 1, clientX: 160, clientY: 130 }));
      setVisible(true);
      see(`보이기만 옴 — 누름 ${t.presses.size}(1 그대로여야)`, t.presses.size === 1);
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 51, button: 0, clientX: 160, clientY: 130 }));
      setVisible(false);
      setVisible(true);
      await settle();
      see(`숨었다 돌아옴 — 도구 ${t.mode}(tape 그대로여야)`, t.mode === 'tape');
    } finally {
      a.toggleMeasure(false);
    }
    setVisible(false);
    setVisible(true);
    await settle();
    see(`측정 도구가 꺼진 채 숨었다 돌아옴 — 도구 ${t.mode ?? '꺼짐'}`, !t.mode);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught).toEqual([]);
  });
});
