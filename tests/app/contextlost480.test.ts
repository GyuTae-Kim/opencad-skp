// @vitest-environment jsdom
/**
 * 480차 — 3D 보기 문맥을 끝내 되찾지 못할 때의 할 일 안내(README 299차 판단 거리를 근거로 풂).
 *
 * 근거: WebGL 규격(Khronos registry — 문맥 되돌림 단계 「Await a restorable drawing buffer」)은 되돌려 줄 때까지 기한을 두지 않는다 —
 * 브라우저가 끝내 되돌려 주지 않을 수 있고, 그때 사용자가 할 수 있는 일은 페이지를 새로 고치는 것뿐이다(브라우저 자신의 GPU 오류 띠도 「다시 읽기」를 준다).
 * 전에는 잃음 안내 「되찾는 대로 모형을 다시 그립니다」가 끝까지 남아 할 일 안내가 없었다. 이제 잃은 뒤 10초 안에 되찾지 못하면 같은 안내 글을
 * 할 일(새로 고친 뒤 파일 다시 열기)로 바꾼다(release.ts ContextWatch — 되찾거나 없애면 시계를 거둠, 잃을 때마다 새로).
 *
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — contextlost299 틀)은 캔버스에 webglcontextlost·webglcontextrestored를 보내 실제 코어가 잃고 되찾게 하고,
 * 가짜 시계로 시간을 넘긴다. 대조: 2초 안에 되찾음·문턱 밑(5초)·거듭 잃음(시계는 잃을 때마다 새로).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { CONTEXT_LOST_TEXT, CONTEXT_LOST_TITLE, type ContextUi, type ContextWatch } from '../../src/app/release';
import { SkpViewerApp } from '../../src/app/app';

/** 할 일(새로 고침) 안내 — 새 원문의 낱말 */
const STUCK = /새로 고친/;

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
/** 걸린 그림 틀을 다 돌린다(열 번까지 — 시계 기다림 아님) */
function drain(): void {
  for (let i = 0; i < 10 && frames.size; i++) {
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
}
/** 가짜 시계(그림 틀은 손으로 — 위 drain) */
const fake = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번 — 진짜 시계에서만) */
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

interface NoticeSnap {
  kind: string;
  title: string;
  text: string;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  ctxWatch: ContextWatch | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  snapshot(): object;
  closeNotice(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

const glCanvas = (): HTMLCanvasElement => a.viewer!.canvas;
/** 브라우저가 3D 보기 문맥을 거둔다·되돌려 준다(실제 코어 viewer.ts의 캔버스 듣개가 받는다) */
const loseGl = (): boolean => glCanvas().dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
const regainGl = (): boolean => glCanvas().dispatchEvent(new Event('webglcontextrestored'));
const noticeNow = (): NoticeSnap | null => (a.snapshot() as { notice: NoticeSnap | null }).notice;
const graphicsNow = (): string => (a.snapshot() as { graphics: string }).graphics;
/** 이 글을 바로 든 보이는 마디(숨김·aria-hidden 밖) 수와 그 마디가 든 알림 영역 수(contextlost299 꼴) */
function readable(text: string): { shown: number; live: number } {
  const els = [...document.body.querySelectorAll('*')].filter(
    (el) => [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').includes(text)) && !el.closest('[hidden], [aria-hidden="true"]'),
  );
  const live = new Set(els.map((el) => el.closest('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]')).filter((x) => !!x));
  return { shown: els.length, live: live.size };
}
/** ContextWatch가 앱에 띄우라 한 안내 글 — 앱 ContextUi 객체(app.ts watchContext)를 감싼다 */
function watchTexts(): { texts: string[]; stop: () => void } {
  const ui = (a.ctxWatch as unknown as { ui: ContextUi }).ui;
  const real = ui.show.bind(ui);
  const texts: string[] = [];
  const show = vi.spyOn(ui, 'show').mockImplementation((kind, title, text) => {
    texts.push(text);
    real(kind, title, text);
  });
  return { texts, stop: () => show.mockRestore() };
}
/** 지금 안내가 잃음 안내면 그 글(아니면 빈 글) */
const lostText = (): string => (noticeNow()?.title === CONTEXT_LOST_TITLE ? noticeNow()!.text : '');

interface Case {
  name: string;
  run(bad: string[]): Promise<void>;
}
const CASES: Case[] = [
  {
    name: '잃고 10초 넘게 못 되찾음: 잃음 안내가 할 일(새로 고침 뒤 다시 열기) 안내로 바뀌고 화면 읽기에 한 번',
    async run(bad) {
      fake();
      loseGl();
      if (lostText() !== CONTEXT_LOST_TEXT) bad.push(`잃자마자 안내 「${lostText()}」`);
      vi.advanceTimersByTime(11_000);
      const t = lostText();
      if (!STUCK.test(t)) bad.push(`11초 뒤 잃음 안내 「${t}」(할 일 안내 없음)`);
      else {
        const r = readable(t);
        if (r.shown !== 1 || r.live !== 1) bad.push(`할 일 안내 보이는 마디 ${r.shown}·알림 영역 ${r.live}(하나씩이어야)`);
      }
    },
  },
  {
    name: '못 되찾은 채 새 문서를 열어도 새 문서의 잃음 안내는 할 일 안내',
    async run(bad) {
      fake();
      loseGl();
      vi.advanceTimersByTime(11_000);
      vi.useRealTimers();
      await a.setDoc(sampleDoc());
      drain();
      await settle();
      const t = lostText();
      if (!STUCK.test(t)) bad.push(`새 문서 뒤 잃음 안내 「${t}」`);
    },
  },
  {
    name: '대조: 잃고 2초 안에 되찾음 — 그 뒤 30초에도 할 일 안내 0',
    async run(bad) {
      const w = watchTexts();
      try {
        fake();
        loseGl();
        vi.advanceTimersByTime(2_000);
        regainGl();
        drain();
        if (graphicsNow() === 'lost') bad.push('되찾음 사건 뒤에도 잃은 상태');
        vi.advanceTimersByTime(30_000);
        drain();
        const n = w.texts.filter((x) => STUCK.test(x)).length;
        if (n) bad.push(`되찾은 뒤 할 일 안내 ${n}번`);
      } finally {
        w.stop();
      }
    },
  },
  {
    name: '대조: 잃은 지 5초(문턱 밑) — 잃음 안내 글 그대로',
    async run(bad) {
      fake();
      loseGl();
      vi.advanceTimersByTime(5_000);
      if (lostText() !== CONTEXT_LOST_TEXT) bad.push(`5초 뒤 안내 「${lostText()}」`);
    },
  },
  {
    name: '거듭 잃음: 8초 뒤 되찾고 다시 잃으면 시계는 새로 — 다시 잃은 지 8초는 그대로, 11초는 할 일 안내',
    async run(bad) {
      fake();
      loseGl();
      vi.advanceTimersByTime(8_000);
      regainGl();
      drain();
      vi.advanceTimersByTime(100);
      loseGl();
      vi.advanceTimersByTime(8_000);
      if (STUCK.test(lostText())) bad.push('다시 잃은 지 8초에 할 일 안내(앞 잃음의 시계)');
      vi.advanceTimersByTime(3_000);
      if (!STUCK.test(lostText())) bad.push(`다시 잃은 지 11초 안내 「${lostText()}」`);
    },
  },
];

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — contextlost299와 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/dimmarks'), import('../../src/app/attrview'), import('../../src/app/exporter'), import('../../src/app/shortcuts'), import('../../src/app/release')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 움직임 줄이기만 맞음(코어가 장면을 움직이지 않게)
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: /prefers-reduced-motion:\s*reduce/.test(media),
    media,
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
  await until(() => !!a.measureTool && !!a.ctxWatch, '측정 도구·문맥 잃음 지켜보기 조각');
  const cv = glCanvas();
  Object.defineProperty(cv, 'clientWidth', { configurable: true, get: () => 1024 });
  Object.defineProperty(cv, 'clientHeight', { configurable: true, get: () => 668 });
  await a.setDoc(sampleDoc());
  drain();
  await settle();
  drain();
});
afterAll(() => {
  vi.useRealTimers();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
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

describe('480차 실제 앱 — 문맥을 끝내 되찾지 못할 때 할 일 안내(WebGL 규격 — 되돌림에 기한 없음)', () => {
  it('시험 틀: 문서가 열렸고 문맥은 그대로', () => {
    expect(a.doc).not.toBeNull();
    expect(graphicsNow()).toBe('ok');
  });

  it.each(CASES)('$name', async ({ run }) => {
    const errs = uncaught.length;
    const bad: string[] = [];
    try {
      await run(bad);
    } finally {
      vi.useRealTimers();
      if (graphicsNow() === 'lost') regainGl();
      drain();
      await settle();
      a.closeNotice();
    }
    expect(bad, `어긴 것 ${bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });
});
