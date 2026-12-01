// @vitest-environment jsdom
/**
 * 286차: 탭 숨김·되돌아옴(백그라운드 탭·절전) 견딤 감사 — 사용자는 큰 파일을 여는 동안 다른 탭·앱으로 갔다 돌아오고, 휴대폰은 화면이 꺼지거나 앱을 바꾸면 탭이 숨는다.
 * 숨은 탭에서는 그림 틀(requestAnimationFrame)이 멈추고 시계는 1초(5분 넘으면 1분) 단위로 늦춰질 뿐 돌며, 숨는 순간 눌려 있던 키·손가락의 keyup·pointerup은 오지 않을 수 있다.
 * (가) 숨기 직전·숨은 동안 뜬 측정 띠 알림(복사하지 못했습니다 등)이 돌아오기 전에 닫히지 않고, 보인 뒤 처음 시간만큼 지나 닫힌다(WCAG 2.2.1·4.1.3) — 알림 상자는 시계가 없다,
 * (나) 걷기 조이스틱·걷기 키를 누른 채 숨으면 뗀 것으로 — 돌아온 뒤 계속 걷거나 한 번에 튀지 않고, 조이스틱은 새 누름을 받는다,
 * (다) 숨은 탭에서 장면 재생이 보이지 않는 장면을 넘기며 돌지 않고, 보이면 그 자리에서 이어 넘긴다,
 * (라) 숨은 동안의 열기 진행·결과(오류 알림)가 돌아온 뒤 옛 상태로 남지 않는다.
 * 고친 것(.runtime/r286/progress.md 표 A): N1 flash.ts 알림 시계, W1 joystick.ts 숨으면 뗌, S1 app.ts 장면 재생 숨은 동안 멈춤.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — 숨은 동안 돌지 않음), 시간은 가짜 시계로 흘리고(5분·15분 — 실제로 기다리지 않음), 진짜 시계 기다림은 조건과 마감 시간(공용 규칙 13번).
 * 파일 끝에 이 파일이 건 시계를 모두 끄고(공용 규칙 18번 — 19번 공용 설정과 함께) 문서 visibilityState·hidden, 클립보드·execCommand를 되돌린다.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { tapeResult } from '../../src/app/measure';
import { slideDurationMs } from '../../src/app/pages';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

// ───────────────────────── 탭 숨김·그림 틀·시계 ─────────────────────────

/** 탭이 보이는가 — 숨은 동안은 그림 틀이 돌지 않는다(브라우저 꼴) */
let shown = true;
/** 탭 보이기·숨기기(문서 visibilityState·hidden과 visibilitychange — timejump266·bfcache277 꼴) */
function setVisible(on: boolean): void {
  if (shown === on) return;
  shown = on;
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'visible' : 'hidden') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !on });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(숨은 동안은 돌리지 않는다 — 던진 것은 모아 끝에 본다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
function frame(): void {
  if (!shown) return;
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

/** 마이크로 작업만 비운다(가짜 시계 동안 — 약속 사슬) */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}
/** 가짜 시계(그림 틀은 손으로 — 위 frame) */
const fake = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
const MIN = 60_000;

/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번 — 진짜 시계에서만) */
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
/** 조건이 설 때까지(마감 5초 — 진짜 시계에서만) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임) */
const ptr = (type: string, init: MouseEventInit & { pointerType: string; pointerId?: number }): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId ?? 1, isPrimary: true });
const rect = (x: number, y: number, w: number, h: number): DOMRect => ({ x, y, left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, toJSON: () => ({}) }) as DOMRect;
/** keydown·keyup을 대상에 보낸다 */
function key(target: EventTarget, type: 'keydown' | 'keyup', init: KeyboardEventInit): void {
  target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }));
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Camera {
  target: number[];
  yaw: number;
  pitch: number;
  distance: number;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; getCamera(): Camera; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { mode: string | null; setResult(r: unknown): void; dispose(): void } | null;
  stick: { el: HTMLElement };
  walking: boolean;
  sliding: boolean;
  notice: { kind: string } | null;
  els: { measureBar: HTMLElement; measureFlash: HTMLElement; notice: HTMLElement; busy: HTMLElement; busyStage: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  openFile(f: File): Promise<unknown>;
  toggleMeasure(on?: boolean): void;
  copyMeasure(which: number | 'all' | 'current'): void;
  setWalk(on: boolean): void;
  applyPage(index: number, fromSlideshow?: boolean): number;
  startSlideshow(): void;
  stopSlideshow(): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
/** 측정 띠 알림이 보이는 시간(앱 코드의 flashMeasure 기본값 — 손으로 세지 않는다) */
const FLASH_MS = Number(/private flashMeasure\(text: string, ms = (\d+)/.exec(read('src/app/app.ts'))?.[1]);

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
/** 클립보드: ok면 writeText가 풀리고, 아니면 거절(탭을 바꿔 문서 초점 없음 — NotAllowedError)·숨긴 글 칸 execCommand도 false */
let clipOk = true;
const camKey = (c: Camera): string => JSON.stringify([...c.target, c.yaw, c.pitch, c.distance].map((n) => Number(n.toFixed(6))));

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께 — 겹쳐도 둘 다 같은 시계를 비움)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — softkeyboard285가 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [
    import('../../src/app/measure'),
    import('../../src/app/dimmarks'),
    import('../../src/app/release'),
    import('../../src/app/attrview'),
    import('../../src/app/exporter'),
    import('../../src/app/shortcuts'),
    import('../../src/app/picklist'),
  ])
    await m;
  const ownClip = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: () => (clipOk ? Promise.resolve() : Promise.reject(new DOMException('Document is not focused.', 'NotAllowedError'))) },
  });
  undo.push(() => (ownClip ? Object.defineProperty(navigator, 'clipboard', ownClip) : Reflect.deleteProperty(navigator, 'clipboard')));
  const ownExec = Object.getOwnPropertyDescriptor(document, 'execCommand');
  Object.defineProperty(document, 'execCommand', { configurable: true, value: () => clipOk });
  undo.push(() => (ownExec ? Object.defineProperty(document, 'execCommand', ownExec) : Reflect.deleteProperty(document, 'execCommand')));
  undo.push(() => {
    Reflect.deleteProperty(document, 'visibilityState');
    Reflect.deleteProperty(document, 'hidden');
    shown = true;
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 손가락 휴대폰: 좁은 화면·손가락 질의가 맞는다(측정 띠·걷기 조이스틱이 보임)
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: /\(pointer: coarse\)|\(max-width: 759\.98px\)/.test(media),
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }));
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
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await a.setDoc(sampleDoc());
  await settle();
});
afterAll(() => {
  vi.useRealTimers();
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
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

describe('286차: 실제 앱 — 탭이 숨었다 돌아옴', () => {
  it('(가) 측정 띠 알림: 숨기 직전·숨은 동안 뜬 알림(복사하지 못했습니다·복사했습니다)은 숨은 15분 동안 남고, 보인 뒤 처음 시간만큼 지나 닫힌다 — 알림 상자는 시계가 없다', async () => {
    const c = checker();
    const errs = uncaught.length;
    expect(FLASH_MS, '알림 시간(앱 코드)').toBeGreaterThan(0);
    a.toggleMeasure(true);
    await settle();
    a.measureTool!.setResult(tapeResult([0, 0, 0], [1000, 0, 0]));
    await until(() => !!a.doc?.measure && !a.els.measureBar.hidden, '측정 띠·지금 결과');
    const note = a.els.measureFlash;
    const at = (what: string): string => `${what}: 알림 ${note.hidden ? '닫힘' : `「${note.textContent}」`}`;
    fake();
    try {
      // 1. 대조(보이는 탭): 복사했습니다는 처음 시간만큼 지나 닫힌다
      clipOk = true;
      a.copyMeasure('current');
      await flush();
      c.see(at('보이는 탭 — 복사 뒤 뜸'), !note.hidden && note.textContent === '복사했습니다');
      vi.advanceTimersByTime(FLASH_MS);
      c.see(at('보이는 탭 — 처음 시간 뒤 닫힘(대조)'), note.hidden === true);
      // 2. 숨은 뒤 풀린 복사 실패(탭을 바꾸면 writeText가 초점 없음으로 거절): 숨은 동안 뜬 오류 알림
      clipOk = false;
      a.copyMeasure('current');
      setVisible(false);
      await flush();
      c.see(at('숨은 동안 뜬 복사 실패'), !note.hidden && note.textContent === '복사하지 못했습니다');
      vi.advanceTimersByTime(15 * MIN);
      c.see(at('숨은 15분 뒤 — 남음'), !note.hidden);
      setVisible(true);
      vi.advanceTimersByTime(FLASH_MS - 1);
      c.see(at('보인 뒤 처음 시간 − 1 ms — 남음'), !note.hidden);
      vi.advanceTimersByTime(1);
      c.see(at('보인 뒤 처음 시간 — 닫힘'), note.hidden === true);
      // 3. 숨기 직전에 뜬 알림(복사하고 곧장 다른 앱으로): 반쯤 지난 때 숨어도 숨은 동안 남고, 보인 뒤 처음 시간을 다시 잰다
      clipOk = true;
      a.copyMeasure('current');
      await flush();
      vi.advanceTimersByTime(FLASH_MS / 2);
      setVisible(false);
      vi.advanceTimersByTime(6 * MIN);
      c.see(at('반쯤 지나 숨은 6분 뒤 — 남음'), !note.hidden);
      setVisible(true);
      vi.advanceTimersByTime(FLASH_MS - 1);
      c.see(at('보인 뒤 처음 시간 − 1 ms — 남음(남은 반이 아니라 처음 시간)'), !note.hidden);
      vi.advanceTimersByTime(1);
      c.see(at('보인 뒤 처음 시간 — 닫힘'), note.hidden === true);
      // 4. 숨었다 곧 돌아와도(알림이 없을 때) 아무것도 띄우지 않는다
      setVisible(false);
      setVisible(true);
      vi.advanceTimersByTime(FLASH_MS);
      c.see(at('알림이 없을 때 숨었다 돌아옴 — 그대로 닫힘'), note.hidden === true);
    } finally {
      clipOk = true;
      setVisible(true);
      vi.useRealTimers();
      a.toggleMeasure(false);
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(나) 걷기: 조이스틱·걷기 키를 누른 채 숨으면 뗀 것으로 — 돌아온 뒤 걷지 않고(한 번에 튀지 않음) 조이스틱은 새 누름을 받는다', async () => {
    const c = checker();
    const errs = uncaught.length;
    const v = a.viewer!;
    const cv = v.canvas;
    const inner = (o: object): Record<string, unknown> => o as unknown as Record<string, unknown>;
    const walkIn = (): number[] => Object.values(inner(v).walkIn as Record<string, number>);
    const keys = (): number => (inner(v).walkKeys as Set<string>).size;
    a.setWalk(true);
    await settle();
    const stick = a.stick.el;
    stick.getBoundingClientRect = () => rect(20, 500, 112, 112);
    const on = (): boolean => stick.classList.contains('on');
    vi.useFakeTimers({ toFake: ['performance'] });
    try {
      c.see('걷기 중·조이스틱 보임', a.walking && !stick.hidden);
      // 1. 조이스틱을 위로 끈 채(앞으로 걷기) 몇 틀 — 걷는다
      stick.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 5, button: 0, buttons: 1, clientX: 76, clientY: 510 }));
      c.see(`조이스틱 누름 — 손잡이 켬·앞으로 입력(${walkIn().join(',')})`, on() && walkIn().some((x) => x !== 0));
      const c0 = camKey(v.getCamera());
      for (let i = 0; i < 3; i++) {
        vi.advanceTimersByTime(16);
        frame();
      }
      c.see('조이스틱 누름 — 걸음(카메라가 움직임)', camKey(v.getCamera()) !== c0);
      // 2. 누른 채 탭이 숨음(pointerup·pointercancel이 오지 않음) → 5분 뒤 돌아옴
      setVisible(false);
      c.see(`숨음 — 조이스틱 뗌(손잡이 ${on() ? '켬' : '끔'}·입력 ${walkIn().join(',')})`, !on() && walkIn().every((x) => x === 0));
      vi.advanceTimersByTime(5 * MIN);
      setVisible(true);
      const back = camKey(v.getCamera());
      for (let i = 0; i < 3; i++) {
        vi.advanceTimersByTime(16);
        frame();
      }
      c.see('돌아온 뒤 세 틀 — 걷지 않음(한 번에 튀지도 않음)', camKey(v.getCamera()) === back);
      // 3. 돌아온 뒤 새 누름을 받는다(앞 누름이 남아 막지 않음) — 떼면 멈춤
      stick.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 8, button: 0, buttons: 1, clientX: 76, clientY: 510 }));
      c.see(`돌아온 뒤 새 누름 — 손잡이 켬·입력(${walkIn().join(',')})`, on() && walkIn().some((x) => x !== 0));
      stick.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 8, button: 0, clientX: 76, clientY: 510 }));
      c.see('새 누름 뗌 — 멈춤', !on() && walkIn().every((x) => x === 0));
      // 4. 걷기 키(W)를 누른 채 숨음 → 돌아옴(코어 몫 — 숨김에 걷기 키를 비움)
      cv.focus();
      key(cv, 'keydown', { key: 'w', code: 'KeyW' });
      c.see(`W 누름 — 걷기 키 ${keys()}`, keys() === 1);
      for (let i = 0; i < 2; i++) {
        vi.advanceTimersByTime(16);
        frame();
      }
      setVisible(false);
      c.see(`숨음 — 걷기 키 뗌(${keys()})`, keys() === 0);
      vi.advanceTimersByTime(5 * MIN);
      setVisible(true);
      const back2 = camKey(v.getCamera());
      for (let i = 0; i < 3; i++) {
        vi.advanceTimersByTime(16);
        frame();
      }
      c.see('W를 누른 채 숨었다 돌아온 뒤 세 틀 — 걷지 않음', camKey(v.getCamera()) === back2);
      // 늦게 온 keyup(다른 탭에서 뗀 것)도 아무 일 없음
      key(window, 'keyup', { key: 'w', code: 'KeyW' });
      c.see('늦은 keyup — 걷기 키 0', keys() === 0);
    } finally {
      setVisible(true);
      vi.useRealTimers();
      a.setWalk(false);
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(다) 장면 재생: 숨은 60분 동안 장면을 넘기지 않고, 보이면 그 자리에서 이어 넘긴다(사슬 하나 — 간격 = 장면 시간)', async () => {
    const c = checker();
    const errs = uncaught.length;
    const d = a.doc!;
    expect(d.pages.length, '예제 모형 장면').toBeGreaterThan(1);
    fake();
    const calls: { t: number; i: number; s: number }[] = [];
    const apply = a.applyPage.bind(a);
    const spy = vi.spyOn(a, 'applyPage').mockImplementation((i: number, from?: boolean) => {
      const s = apply(i, from);
      if (from) calls.push({ t: performance.now(), i, s });
      return s;
    });
    const next = (): number => {
      const last = calls.at(-1)!;
      return last.t + slideDurationMs(d.pages[last.i]!, last.s) - performance.now();
    };
    try {
      a.startSlideshow();
      c.see(`재생 시작 — 첫 장면(${calls.length})`, a.sliding && calls.length === 1);
      vi.advanceTimersByTime(next());
      c.see(`보이는 탭 — 장면 시간 뒤 다음 장면(${calls.length})`, calls.length === 2);
      // 숨은 60분: 넘기지 않는다(그림 틀 멈춤 — 숨은 동안 코어는 카메라를 끝 자리로)
      const hidAt = calls.length;
      const page = d.page;
      setVisible(false);
      vi.advanceTimersByTime(60 * MIN);
      await flush();
      c.see(`숨은 60분 — 넘긴 장면 ${calls.length - hidAt}(장면 ${page} → ${d.page})`, calls.length === hidAt && d.page === page && a.sliding);
      // 보이면 그 자리에서 이어 넘기고, 다음은 다시 장면 시간마다 하나씩
      setVisible(true);
      c.see(`보임 — 이어 넘김 하나(${calls.length - hidAt})`, calls.length === hidAt + 1);
      vi.advanceTimersByTime(next() - 1);
      c.see(`보인 뒤 장면 시간 − 1 ms — 그대로(${calls.length - hidAt})`, calls.length === hidAt + 1);
      vi.advanceTimersByTime(1);
      c.see(`보인 뒤 장면 시간 — 다음 장면(${calls.length - hidAt})`, calls.length === hidAt + 2);
      // 숨었다 곧 돌아와(장면 시간 안) 넘김이 겹치지 않는다
      setVisible(false);
      setVisible(true);
      vi.advanceTimersByTime(next());
      c.see(`장면 시간 안에 숨었다 돌아옴 — 하나씩(${calls.length - hidAt})`, calls.length === hidAt + 3);
      // 숨은 동안 멈추면(다른 파일 열기 등) 돌아와도 넘기지 않는다
      vi.advanceTimersByTime(next() - 1);
      setVisible(false);
      vi.advanceTimersByTime(MIN);
      a.stopSlideshow();
      setVisible(true);
      vi.advanceTimersByTime(MIN);
      c.see(`숨은 동안 멈춤 — 돌아와도 그대로(${calls.length - hidAt})`, calls.length === hidAt + 3 && !a.sliding);
    } finally {
      spy.mockRestore();
      a.stopSlideshow();
      setVisible(true);
      vi.useRealTimers();
    }
    frame();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(라) 숨은 동안 연 파일: 진행 덮개는 숨은 동안에도 받은 값, 돌아오면 이어 올려 새 문서 — 숨은 동안 난 열기 오류 알림은 15분 뒤에도 남는다', async () => {
    const c = checker();
    const errs = uncaught.length;
    const name = 'hidden286.skp';
    // 해석 워커 자리(jsdom에는 Worker가 없다 — status247 꼴): 진행·결과·실패를 시험이 보낸다(워커는 숨은 동안에도 돈다)
    const client = (a as unknown as { client: { open: (name: string, file: Blob, progress?: (fraction: number, stage: string) => void) => Promise<unknown> } }).client;
    const realOpen = client.open;
    const opens: { progress: (fraction: number, stage: string) => void; resolve: (r: unknown) => void; reject: (e: Error) => void }[] = [];
    client.open = (_name, _file, progress) => new Promise((resolve, reject) => void opens.push({ progress: progress!, resolve, reject }));
    setVisible(false);
    try {
      const opening = a.openFile(new File([SAMPLE as BlobPart], name));
      opens[0]!.progress(0.6, '모형 요소 읽는 중');
      c.see(`숨은 동안 해석 진행 — 덮개에 바로(${a.els.busyStage.textContent})`, !a.els.busy.hidden && a.els.busyStage.textContent === '모형 요소 읽는 중 · 60%');
      opens[0]!.resolve({ scene: skpToScene(SAMPLE, { name, outline: true }), ms: 12 });
      await vi.waitFor(
        () => {
          if (!/화면에 올리는 중/.test(a.els.busyStage.textContent ?? '')) throw new Error('숨은 동안 — 화면에 올리는 중');
        },
        { timeout: 5_000, interval: 5 },
      );
      c.see(`숨은 동안 해석 끝 — 덮개·단계 글(${a.els.busyStage.textContent})`, !a.els.busy.hidden);
      setVisible(true);
      await until(() => a.doc?.name === name && a.els.busy.hidden === true, '돌아온 뒤 — 새 문서·덮개 닫힘');
      await opening;
      c.see(`돌아온 뒤 — 새 문서 ${a.doc?.name}·덮개 ${a.els.busy.hidden ? '닫힘' : '열림'}·알림 ${a.els.notice.hidden ? '없음' : '있음'}`, a.doc?.name === name && a.els.busy.hidden === true && a.els.notice.hidden === true);
      // 숨은 동안 열지 못한 파일의 오류 알림: 시계가 없어 15분 뒤에도, 돌아와도 남는다
      setVisible(false);
      const failing = a.openFile(new File([new Uint8Array(16)], 'broken286.skp'));
      opens[1]!.reject(new Error('x'));
      await failing;
      c.see(`숨은 동안 열기 오류 — 알림(${a.notice?.kind})·덮개 ${a.els.busy.hidden ? '닫힘' : '열림'}`, !a.els.notice.hidden && a.notice?.kind === 'error' && a.els.busy.hidden === true);
      fake();
      vi.advanceTimersByTime(15 * MIN);
      vi.useRealTimers();
      setVisible(true);
      c.see('돌아온 뒤 — 오류 알림 그대로', !a.els.notice.hidden && a.notice?.kind === 'error');
      c.see(`돌아온 뒤 — 문서는 앞 것 그대로(${a.doc?.name})`, a.doc?.name === name);
    } finally {
      client.open = realOpen;
      vi.useRealTimers();
      setVisible(true);
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });
});

describe('286차: 소스 글 — 숨김 듣기 자리(정적)', () => {
  /** 주석을 뺀 소스 글 */
  const code = (p: string): string => read(p).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  it('숨김 듣기는 알림 칸 하나(flash.ts)·조이스틱(joystick.ts)·장면 재생 기다림(app.ts) 한 자리씩이고, 되풀이 시계(setInterval)는 없다', () => {
    const count = (p: string): number => code(p).split("addEventListener('visibilitychange'").length - 1;
    expect([count('src/app/flash.ts'), count('src/app/joystick.ts'), count('src/app/app.ts')], 'flash·joystick·app').toEqual([1, 1, 1]);
    // 알림 칸 하나에 듣기 하나 — FlashNote 만들기 안(알림 칸 el의 문서)
    const flash = code('src/app/flash.ts');
    const ctor = flash.slice(flash.indexOf('constructor(el: HTMLElement)'), flash.indexOf('show(text: string'));
    expect(ctor).toContain("el.ownerDocument.addEventListener('visibilitychange'");
    // 장면 재생 기다림은 한 번 듣기(once — 쌓이지 않음)
    expect(code('src/app/app.ts')).toMatch(/addEventListener\('visibilitychange', \(\) => this\.slideNext\(\), \{ once: true \}\)/);
    for (const p of ['src/app/flash.ts', 'src/app/joystick.ts', 'src/app/app.ts']) expect(code(p), p).not.toMatch(/setInterval\(/);
  });
});
