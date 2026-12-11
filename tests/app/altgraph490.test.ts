// @vitest-environment jsdom
/**
 * 490차: 장면 재생 중 AltGr(AltGraph)만 눌러도 재생이 멈추던 것(README 344차 판단 거리 — 재생 멈춤의 수정 키 목록에 AltGraph 없음).
 * 근거: W3C UI Events KeyboardEvent key Values §3.2 Modifier Keys 표 — Alt·AltGraph·Control·Meta·Shift가 모두 수정 키
 * (AltGraph = 「The Alternate Graphics (AltGr or AltGraph) key」). 272차부터 수정 키만 누르면 재생을 멈추지 않으므로 AltGraph도 같게 둔다.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀, 예제 모형 — keyrepeat272 꼴)에서 ▶로 재생을 켜고 3D 보기에 키 하나를 새로 누른 뒤 재생 상태를 본다.
 * 대조: Shift·Alt(수정 키 — 그대로), AltGr로 친 글자 「€」·→(새 키 — 멈춤).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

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

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  keyPick: object | null;
  sliding: boolean;
  els: { sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(장면 넷 포함) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

/** 대상에 키 사건을 보낸다(창 캡처 — 앱 창 키 — 를 거쳐 대상까지) */
const send = (target: EventTarget, type: 'keydown' | 'keyup', init: KeyboardEventInit): void => {
  target.dispatchEvent(new KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }));
};

/** [꼴, 새로 누른 키, 누른 뒤에도 재생이 이어지는지] */
const CASES: readonly (readonly [string, KeyboardEventInit, boolean])[] = [
  ['AltGr — AltGraph 하나(리눅스·Mac 꼴)', { key: 'AltGraph', code: 'AltRight' }, true],
  ['AltGr — Ctrl·Alt 깃발과 함께 온 AltGraph(윈도 브라우저 꼴)', { key: 'AltGraph', code: 'AltRight', ctrlKey: true, altKey: true }, true],
  ['대조: Shift(수정 키 — 272차 그대로)', { key: 'Shift', code: 'ShiftLeft', shiftKey: true }, true],
  ['대조: Alt(수정 키 — 그대로)', { key: 'Alt', code: 'AltLeft', altKey: true }, true],
  ['대조: AltGr로 친 글자 €(새 키 — 멈춤)', { key: '€', code: 'KeyE', ctrlKey: true, altKey: true }, false],
  ['대조: →(새 키 — 멈춤)', { key: 'ArrowRight', code: 'ArrowRight' }, false],
];

describe('490차: 실제 앱 — 장면 재생 중 수정 키(AltGraph 포함)만 누르면 재생이 이어진다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음, keyrepeat272와 같은 목록)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter'), import('../../src/app/shortcuts')]) await m;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      matches: media === '(prefers-reduced-motion: reduce)',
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
    await until(() => !!a.measureTool && !!a.keyPick, '측정 도구·키보드 고르기를 만드는 중');
    await a.setDoc(sampleDoc());
    frame();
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
  });

  it.each(CASES)('%s', async (_what, init, keeps) => {
    const play = a.els.sceneTabs.querySelector<HTMLButtonElement>('.scene-play');
    expect(play, '장면 재생 버튼').toBeTruthy();
    const cv = a.viewer!.canvas;
    try {
      play!.focus();
      play!.click();
      expect(a.sliding, '▶ 누름 → 재생').toBe(true);
      send(cv, 'keydown', init);
      expect(a.sliding, keeps ? '수정 키만 눌렀으니 재생 그대로' : '새 키를 눌렀으니 재생 멈춤').toBe(keeps);
    } finally {
      send(cv, 'keyup', init);
      a.stopSlideshow();
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
