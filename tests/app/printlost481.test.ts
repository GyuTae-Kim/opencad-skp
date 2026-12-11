// @vitest-environment jsdom
/**
 * 481차 — 3D 보기 문맥을 잃은 동안 브라우저 인쇄의 빈 3D 칸에 까닭 한 줄(480차가 넘긴 거리 — README 299차 판단 거리 (a)).
 *
 * 근거: MDN beforeprint 「allow pages to change their content before printing starts (perhaps to remove a banner, for example)」·「you should prefer the use of
 * a @media print CSS at-rule」 — 종이에 낼 것은 인쇄 미디어 규칙으로 바꾼다. 278차가 알림(.notice)을 종이에서 뺐으므로 문맥을 잃은 동안 인쇄하면 캔버스가
 * 비어 까닭 없는 빈 칸만 찍혔다. 이제 잃은 동안만 캔버스 바로 앞에 인쇄용 한 줄(.gl-print-note — 잃음 안내 글 그대로, 10초 뒤에는 할 일 안내 글; 새 원문 0)을 두고,
 * 화면에서는 숨기며 인쇄 미디어에서만 그 줄을 보이고 빈 캔버스를 숨긴다(release.ts ContextWatch — 되찾거나 없애면 거둠).
 *
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — contextlost480 틀)은 캔버스에 webglcontextlost·webglcontextrestored를 보내 실제 코어가 잃고 되찾게 하고,
 * 가짜 시계로 시간을 넘긴다. 인쇄 규칙은 jsdom이 미디어를 셈하지 않아 styles.css 글에서 화면 규칙·@media print 덩이를 떼어 본다.
 * 대조: 잃지 않음(줄 0)·되찾음(줄 거둠).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { CONTEXT_LOST_TEXT, type ContextWatch } from '../../src/app/release';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
/** 할 일(새로 고침) 안내 — 480차 원문의 낱말 */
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
const loseGl = (): boolean => glCanvas().dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
const regainGl = (): boolean => glCanvas().dispatchEvent(new Event('webglcontextrestored'));
const graphicsNow = (): string => (a.snapshot() as { graphics: string }).graphics;
/** 인쇄용 줄(문서 전체 수와 캔버스 바로 앞 형제의 글) */
function printNotes(): { count: number; beforeCanvas: string | null } {
  const prev = glCanvas().previousElementSibling;
  return {
    count: document.querySelectorAll('.gl-print-note').length,
    beforeCanvas: prev?.classList.contains('gl-print-note') ? (prev.textContent ?? '') : null,
  };
}

interface Case {
  name: string;
  run(bad: string[]): Promise<void>;
}
const CASES: Case[] = [
  {
    name: '잃은 동안: 캔버스 바로 앞에 인쇄용 줄 하나 — 잃음 안내 글 그대로(새 원문 0)',
    async run(bad) {
      fake();
      loseGl();
      const n = printNotes();
      if (n.count !== 1 || n.beforeCanvas !== CONTEXT_LOST_TEXT) bad.push(`잃은 뒤 인쇄용 줄 ${n.count}·캔버스 앞 글 「${n.beforeCanvas}」`);
    },
  },
  {
    name: '잃고 10초 넘게 못 되찾음: 인쇄용 줄도 할 일(새로 고침 뒤 다시 열기) 안내 글',
    async run(bad) {
      fake();
      loseGl();
      vi.advanceTimersByTime(11_000);
      const n = printNotes();
      if (n.count !== 1 || !STUCK.test(n.beforeCanvas ?? '')) bad.push(`11초 뒤 인쇄용 줄 ${n.count}·글 「${n.beforeCanvas}」`);
    },
  },
  {
    name: '잃은 채 새 문서를 열어도 인쇄용 줄은 하나(겹치지 않음)',
    async run(bad) {
      fake();
      loseGl();
      vi.useRealTimers();
      await a.setDoc(sampleDoc());
      drain();
      await settle();
      const n = printNotes();
      if (n.count !== 1 || n.beforeCanvas !== CONTEXT_LOST_TEXT) bad.push(`새 문서 뒤 인쇄용 줄 ${n.count}·글 「${n.beforeCanvas}」`);
    },
  },
  {
    name: '대조: 되찾으면 인쇄용 줄을 거둠',
    async run(bad) {
      fake();
      loseGl();
      vi.advanceTimersByTime(2_000);
      regainGl();
      drain();
      if (graphicsNow() === 'lost') bad.push('되찾음 사건 뒤에도 잃은 상태');
      const n = printNotes();
      if (n.count !== 0) bad.push(`되찾은 뒤 인쇄용 줄 ${n.count}`);
    },
  },
  {
    name: '대조: 잃지 않으면 인쇄용 줄 0',
    async run(bad) {
      const n = printNotes();
      if (n.count !== 0) bad.push(`잃지 않은 문서의 인쇄용 줄 ${n.count}`);
    },
  },
];

/** styles.css의 @media print 덩이 글(괄호 짝으로 뗌)과 그 밖의 글 */
function cssParts(): { print: string; screen: string } {
  const css = readFileSync(join(ROOT, 'src/app/styles.css'), 'utf8');
  const at = css.indexOf('@media print {');
  if (at < 0) return { print: '', screen: css };
  let depth = 0;
  let end = at;
  for (let i = css.indexOf('{', at); i < css.length; i++) {
    if (css[i] === '{') depth++;
    else if (css[i] === '}' && --depth === 0) {
      end = i + 1;
      break;
    }
  }
  return { print: css.slice(at, end), screen: css.slice(0, at) + css.slice(end) };
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — contextlost480과 같은 모듈, 맨 위 곁효과 없음)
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

describe('481차 실제 앱 — 문맥 잃은 동안 인쇄의 3D 칸 까닭 한 줄(MDN — 인쇄에 낼 것은 @media print로)', () => {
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

  it('인쇄 규칙: 화면에서는 인쇄용 줄을 숨기고, @media print에서만 그 줄을 보이며 그 뒤 빈 캔버스를 숨김', () => {
    const { print, screen } = cssParts();
    // 맞지 않을 때 styles.css 전체를 메시지에 쏟지 않게 참·거짓으로 본다
    const RULES: [string, boolean][] = [
      ['시험 틀: @media print 덩이에 278차 알림 숨김', /\.notice/.test(print)],
      ['화면: .gl-print-note { display: none }', /(^|\n)\.gl-print-note\s*\{\s*display:\s*none;?\s*\}/.test(screen)],
      ['인쇄: .gl-print-note 보임(display: block)', /\.gl-print-note\s*\{[^}]*display:\s*block/.test(print)],
      ['인쇄: .gl-print-note ~ canvas 숨김', /\.gl-print-note\s*~\s*canvas\s*\{[^}]*display:\s*none/.test(print)],
    ];
    expect(RULES.filter(([, ok]) => !ok).map(([what]) => what)).toEqual([]);
  });
});
