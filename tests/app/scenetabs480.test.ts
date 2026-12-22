// @vitest-environment jsdom
/**
 * 480차 — 장면 재생 중 장면 탭 줄의 키보드 초점(README 322차 「판단으로 둔 것」을 근거로 풂).
 *
 * 근거: WAI-ARIA APG Tabs 패턴 — 고른 탭은 있던 탭의 aria-selected(true/false)와 roving tabindex로 바꾼다.
 * APG Carousel 패턴 — 탭 꼴 회전 판의 장면 고르개는 tab 요소이고 Tabs 패턴의 속성을 그대로 쓴다(자동 회전 중 알림 칸 off는 322차가 함).
 * 전에는 재생 중 장면마다 장면 탭 줄(▶·탭)을 새로 지어, 초점이 ▶·장면 탭에 있으면 같은 자리 새 단추로 초점을 옮겼다 —
 * 초점이 새 마디로 가면 화면 낭독기가 그 단추를 장면마다 다시 읽는다.
 *
 * 진짜 앱(SkpViewerApp + 코어 뷰어 — 캔버스 문맥만 가짜, motion322 틀)·가짜 시계로 장면을 넘기며 초점 마디가 바뀐 수와
 * 장면마다 고른 탭(aria-selected·tabindex)이 지금 장면과 맞는지 센다. 대조: 재생 아닐 때 탭 고르기·멈춘 뒤 ▶.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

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
/** 걸린 그림 틀을 다 돌린다(열 번까지 — 시계 기다림 아님) */
function drain(): number {
  for (let i = 0; i < 10 && frames.size; i++) frame();
  return frames.size;
}
/** 가짜 시계(그림 틀은 손으로 — 위 frame) */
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  sliding: boolean;
  els: { sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  applyPage(index: number, fromSlideshow?: boolean): number;
  startSlideshow(): void;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
const playBtn = (): HTMLButtonElement => a.els.sceneTabs.querySelector<HTMLButtonElement>('.scene-play')!;
const tabs = (): HTMLButtonElement[] => [...a.els.sceneTabs.querySelectorAll<HTMLButtonElement>('.scene-tab')];
const focused = (): string => {
  const f = document.activeElement as HTMLElement | null;
  return f?.classList.contains('scene-play') ? '▶' : f?.classList.contains('scene-tab') ? `탭 ${f.dataset.page}` : (f?.localName ?? '없음');
};

/** 가짜 시계로 250 ms씩(10초까지) 넘겨 장면 하나가 바뀔 때까지 — 바뀌었나 */
function nextScene(): boolean {
  const d = a.doc!;
  const was = d.page;
  for (let i = 0; i < 40 && d.page === was; i++) {
    vi.advanceTimersByTime(250);
    frame();
  }
  return d.page !== was;
}
/** 고른 탭이 지금 장면 하나뿐이고 그 탭만 Tab 차례(roving tabindex) — 어긋나면 글 */
function selectionBad(): string | null {
  const page = a.doc!.page;
  const sel = tabs().filter((b) => b.getAttribute('aria-selected') === 'true').map((b) => b.dataset.page);
  const tab0 = tabs().filter((b) => b.tabIndex === 0).map((b) => b.dataset.page);
  return sel.length === 1 && sel[0] === String(page) && tab0.length === 1 && tab0[0] === String(page) ? null : `장면 ${page}: 고른 탭 [${sel}]·Tab 차례 [${tab0}]`;
}

/** 재생 중 세 장면을 넘기며 초점 마디가 바뀐 수·고른 탭 어긋남 */
function playThree(bad: string[]): void {
  let moved = 0;
  for (let s = 0; s < 3; s++) {
    const before = document.activeElement;
    if (!nextScene()) bad.push(`장면 ${s + 1}: 넘어가지 않음`);
    if (document.activeElement !== before) moved++;
    const sb = selectionBad();
    if (sb) bad.push(sb);
  }
  if (moved) bad.push(`재생 중 세 장면에 초점이 새 마디로 옮김 ${moved}번(같은 자리 새 단추 — 낭독기가 장면마다 다시 읽음)`);
}

/**
 * 540차: 초점 마디에 키 하나를 누른다 — 브라우저 누름까지(크롬에서 본 차례): Enter는 keydown 뒤 그때 초점 마디에 keypress가 가 그 단추를 누르고,
 * Space는 keydown을 받은 마디가 keyup 때도 초점이면 누른다(그 사이 줄을 새로 지으면 누름이 없어진다)
 */
function pressKey(key: string): void {
  const at = document.activeElement as HTMLElement;
  if (!at.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))) return;
  if (key === 'Enter') (document.activeElement as HTMLElement).click();
  if (key === ' ' && document.activeElement === at) at.click();
}
/** ▶로 재생을 켜고 한 장면을 넘긴다 */
function play(bad: string[]): void {
  playBtn().focus();
  playBtn().click();
  if (!nextScene() || !a.sliding) bad.push('시험 틀: 재생 중이 아님');
}

interface Case {
  name: string;
  run(bad: string[]): void;
}
const CASES: Case[] = [
  {
    name: '548차: 탭을 누른 뒤(초점이 탭) PageDown·PageUp은 다음·이전 장면이고 초점은 고른 탭을 따라감 · ▶에서는 ▶에 그대로 · Ctrl과 함께면 브라우저 것',
    run(bad) {
      tabs()[1]!.focus();
      tabs()[1]!.click();
      const see = (key: string, want: number, at: string): void => {
        pressKey(key);
        if (a.doc!.page !== want || focused() !== at) bad.push(`${key}: 장면 ${a.doc!.page}·초점 ${focused()} (바랄 값 ${want}·${at})`);
        const sb = selectionBad();
        if (sb) bad.push(sb);
      };
      see('PageDown', 2, '탭 2');
      see('PageUp', 1, '탭 1');
      see('PageUp', 0, '탭 0');
      playBtn().focus();
      see('PageDown', 1, '▶');
      const ctrl = new KeyboardEvent('keydown', { key: 'PageDown', ctrlKey: true, bubbles: true, cancelable: true });
      playBtn().dispatchEvent(ctrl);
      if (ctrl.defaultPrevented || a.doc!.page !== 1) bad.push('Ctrl+PageDown을 가져감');
      // 재생 중이면 그 누름이 재생을 멈추고 한 장면만 넘긴다
      play(bad);
      const was = a.doc!.page!;
      pressKey('PageDown');
      if (a.sliding || a.doc!.page !== was + 1) bad.push(`재생 중 PageDown: 재생 ${a.sliding}·장면 ${was} → ${a.doc!.page}`);
    },
  },
  {
    name: '▶에 초점 — ▶로 재생을 켠 뒤 세 장면: 초점은 그 ▶ 마디에 그대로·고른 탭은 장면마다 맞음',
    run(bad) {
      playBtn().focus();
      playBtn().click();
      if (!a.sliding) bad.push('▶로 재생이 켜지지 않음');
      if (focused() !== '▶') bad.push(`켠 뒤 초점 ${focused()}`);
      playThree(bad);
      if (focused() !== '▶') bad.push(`세 장면 뒤 초점 ${focused()}`);
    },
  },
  {
    name: '고른 탭에 초점 — 다른 길(재생 시작)로 켠 뒤 세 장면: 초점은 그 탭 마디에 그대로·고른 탭은 장면마다 맞음',
    run(bad) {
      tabs()[0]!.focus();
      a.startSlideshow();
      if (!a.sliding) bad.push('재생이 켜지지 않음');
      const at = focused();
      if (!at.startsWith('탭')) bad.push(`켠 뒤 초점 ${at}`);
      playThree(bad);
      if (focused() !== at) bad.push(`세 장면 뒤 초점 ${at} → ${focused()}`);
    },
  },
  {
    name: '대조: 재생 아님 — 탭에 초점을 두고 눌러 장면 고르기: 초점은 고른 탭·고른 탭 맞음',
    run(bad) {
      const b = tabs()[2]!;
      b.focus();
      b.click();
      if (a.sliding) bad.push('재생이 켜짐');
      if (focused() !== '탭 2') bad.push(`고른 뒤 초점 ${focused()}`);
      const sb = selectionBad();
      if (sb) bad.push(sb);
    },
  },
  {
    name: '대조: 멈춤 — ▶로 켜고 한 장면 뒤 ▶로 멈춤: 눌림 false·초점 ▶·고른 탭 맞음',
    run(bad) {
      playBtn().focus();
      playBtn().click();
      if (!nextScene()) bad.push('장면이 넘어가지 않음');
      playBtn().click();
      if (a.sliding) bad.push('멈추지 않음');
      if (playBtn().getAttribute('aria-pressed') !== 'false') bad.push(`멈춘 뒤 눌림 ${playBtn().getAttribute('aria-pressed')}`);
      if (focused() !== '▶') bad.push(`멈춘 뒤 초점 ${focused()}`);
      const sb = selectionBad();
      if (sb) bad.push(sb);
    },
  },
  // 540차: 재생 중 이 줄의 키 — 창 키가 먼저 멈추며 줄을 새로 지어 누름이 새 단추로 가거나 없어졌다
  ...['Enter', ' '].map((key) => ({
    name: `540차: 재생 중 ■에 초점을 두고 ${key === ' ' ? 'Space' : key} — 멈춘 채(다시 재생하지 않음)·눌림 false·초점 ▶, 한 번 더 누르면 재생`,
    run(bad: string[]) {
      play(bad);
      pressKey(key);
      if (a.sliding || playBtn().getAttribute('aria-pressed') !== 'false') bad.push(`누른 뒤 재생 ${a.sliding}·눌림 ${playBtn().getAttribute('aria-pressed')}`);
      if (focused() !== '▶') bad.push(`누른 뒤 초점 ${focused()}`);
      if (nextScene()) bad.push('멈춘 뒤 장면이 넘어감');
      pressKey(key);
      if (!a.sliding) bad.push('한 번 더 눌러도 재생하지 않음');
    },
  })),
  ...['Enter', ' '].map((key) => ({
    name: `540차: 재생 중 넷째 탭에 초점을 두고 ${key === ' ' ? 'Space' : key} — 재생을 멈추고 그 장면을 고름·초점 그 탭`,
    run(bad: string[]) {
      play(bad);
      tabs()[3]!.focus();
      pressKey(key);
      if (a.sliding || a.doc!.page !== 3) bad.push(`누른 뒤 재생 ${a.sliding}·장면 ${a.doc!.page}`);
      if (focused() !== '탭 3') bad.push(`누른 뒤 초점 ${focused()}`);
      const sb = selectionBad();
      if (sb) bad.push(sb);
    },
  })),
  {
    name: '540차: 재생 중 탭에서 →·←·End·Home — 재생을 멈추고 초점은 그 탭으로(장면은 그대로)',
    run(bad) {
      for (const [from, key, to] of [
        [1, 'ArrowRight', 2],
        [2, 'ArrowLeft', 1],
        [1, 'End', a.doc!.pages.length - 1],
        [2, 'Home', 0],
      ] as const) {
        play(bad);
        const page = a.doc!.page;
        tabs()[from]!.focus();
        pressKey(key);
        if (a.sliding || a.doc!.page !== page) bad.push(`${key}: 재생 ${a.sliding}·장면 ${page} → ${a.doc!.page}`);
        if (focused() !== `탭 ${to}`) bad.push(`${key}: 초점 탭 ${from} → ${focused()}(탭 ${to}이어야)`);
      }
    },
  },
  {
    name: '540차 대조: 이 줄이 쓰지 않는 키(▶의 →·탭의 Esc·Ctrl+→)는 전처럼 재생만 멈춤',
    run(bad) {
      for (const [what, at, init] of [
        ['▶의 →', () => playBtn(), { key: 'ArrowRight' }],
        ['탭의 Esc', () => tabs()[1]!, { key: 'Escape' }],
        ['탭의 Ctrl+→', () => tabs()[1]!, { key: 'ArrowRight', ctrlKey: true }],
      ] as [string, () => HTMLElement, KeyboardEventInit][]) {
        play(bad);
        at().focus();
        const was = focused();
        at().dispatchEvent(new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true }));
        if (a.sliding || focused() !== was) bad.push(`${what}: 재생 ${a.sliding}·초점 ${was} → ${focused()}`);
      }
    },
  },
];

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — motion322와 같은 모듈, 맨 위 곁효과 없음)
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
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 넓은 마우스 화면(어느 질의도 맞지 않음)
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: false,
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
  await a.setDoc(createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 }));
  drain();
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

describe('480차 실제 앱 — 장면 재생 중 장면 탭 줄 초점(APG Tabs·Carousel)', () => {
  it('548차: 가로로 굴리는 것은 탭 줄(.scene-list)이고 멈춤(■) 단추를 담은 띠가 아니다 — 좁은 화면 재생 중 고른 탭을 따라 ■까지 밀려 나갔다', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/app/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const scrolls = (sel: string): boolean => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].some(([, s, body]) => s!.split(',').some((x) => x.trim() === sel) && /overflow(-x)?:\s*(auto|scroll)/.test(body!));
    expect([scrolls('.scene-tabs'), scrolls('.scene-list')]).toEqual([false, true]);
    expect([playBtn().parentElement, tabs()[0]!.parentElement!.className]).toEqual([a.els.sceneTabs, 'scene-list']);
  });

  it('시험 틀: 예제 모형 장면 넷(셋 넘게)·재생 아님', () => {
    expect(a.doc!.pages.length).toBeGreaterThan(3);
    expect(a.sliding).toBe(false);
  });

  it.each(CASES)('$name', async ({ run }) => {
    const errs = uncaught.length;
    a.applyPage(0);
    drain();
    const bad: string[] = [];
    fake();
    try {
      run(bad);
    } finally {
      a.stopSlideshow();
      vi.useRealTimers();
    }
    drain();
    await settle();
    expect(bad, `어긴 것 ${bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });
});
