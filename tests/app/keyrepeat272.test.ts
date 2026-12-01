// @vitest-environment jsdom
/**
 * 272차: 키를 누르고 있을 때(자동 반복) 견딤 감사.
 * 키를 누르고 있으면 브라우저는 keydown을 repeat: true로 다시 보낸다(운영 체제 반복 — 처음 약 0.5초 뒤 30 ms 안팎마다). 기준:
 * (가) 켜고 끄기(T 줄자·F7 격자·화살표 방향 잠금·나무 줄 고르기·가르개 크기 단계·버튼 누름)는 되풀이마다 뒤집히지 않는다(손을 뗀 때 상태가 우연에 맡겨지지 않음),
 * (나) 한 번만 할 일(F·1~7 카메라 옮김·Ctrl/⌘+O 고르기 창·Esc 한 단계·3D 보기 Enter 켜기/찍기/고르기·바로 가기 안내)은 되풀이로 다시 돌지 않고, 창·칸을 닫은 키의
 * 되풀이가 뒤 3D 보기로 새지 않는다, (다) 반복이 맞는 일(가상 커서 화살표·장면 넘기기·되돌리기·목록 이동·글 칸 안 글)은 그대로 되풀이된다,
 * (라) 누르고 있음 상태(Shift·안내 두기 키·걷기 키)는 창 blur·탭 숨김으로 풀리고, 입력기 조합 중 되풀이는 단축키로 새지 않는다.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀, 예제 모형 — imekeys265 꼴)에 같은 키를 repeat: true로 여러 번 보낸다(진짜 시계로 기다리지 않는다 — 되풀이는 사건만).
 * 한 번 누름(repeat 없음)이 그대로인지도 함께 본다. 고친 것(.runtime/r272/progress.md 표 ㄱ): 앱 창 키가 켜고 끄기·한 번만 할 일의 키 되풀이를 버림(keys.ts onceKey),
 * 슬라이드쇼를 멈추는 「아무 키」에서 되풀이를 뺌, 측정 도구 화살표 잠금(arrowLock)의 되풀이는 잠금을 바꾸지 않음.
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

interface Lock {
  kind: string;
  axis?: string;
}

interface Viewer {
  canvas: HTMLCanvasElement;
  gridVisible: boolean;
  keyboardCursor: { x: number; y: number } | null;
  fit(): Promise<boolean>;
  setView(n: string): Promise<boolean>;
  dispose(): void;
}

interface Tool {
  mode: string | null;
  pointCount: number;
  inferenceLock: Lock | null;
  guideMode: boolean;
  snapAt(...a: unknown[]): unknown;
  place(x: number, y: number, type: string): void;
  keyPlace(shift: boolean): string;
  undo(): boolean;
  setGuideMode(on: boolean): void;
  dispose(): void;
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: Viewer | null;
  measureTool: Tool | null;
  keyPick: object | null;
  shortcutsClose: (() => void) | null;
  sliding: boolean;
  guideKey: string;
  layout: { panelWidth?: number; sheet?: number };
  vcb: { input: HTMLInputElement; shown: boolean; editing: boolean; begin(first?: string): void; submit(): void };
  els: { themeBtn: HTMLButtonElement; resizer: HTMLElement; sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  chooseFile(): void;
  openShortcuts(): void;
  submitValue(value: number, kind: string): string | null;
  setWalk(on: boolean): void;
  stopSlideshow(): void;
  applyPage(i: number): number;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(구성 나무·장면 넷 포함) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

/** 대상에 keydown을 보낸다(창 캡처 — 앱 창 키 — 를 거쳐 대상까지) */
const press = (target: EventTarget, init: KeyboardEventInit): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
};
/** 누르고 있음: 한 번 누름(repeat 없음) 뒤 되풀이 n번 — 되풀이마다 read()를 적어 돌려준다(대상은 그때 초점이 있는 곳, 없으면 처음 대상) */
function hold<T>(target: Element, init: KeyboardEventInit, n: number, read: () => T): { first: T; repeats: T[]; prevented: boolean[] } {
  // 누르는 곳에 초점(되풀이는 초점이 있는 곳이 받는다 — 앞 일의 초점이 남아 있으면 그쪽으로 갔다)
  if (target instanceof HTMLElement) target.focus();
  press(target, init);
  const first = read();
  const repeats: T[] = [];
  const prevented: boolean[] = [];
  for (let i = 0; i < n; i++) {
    const at = document.activeElement && document.activeElement !== document.body ? document.activeElement : target;
    prevented.push(press(at, { ...init, repeat: true }).defaultPrevented);
    repeats.push(read());
  }
  return { first, repeats, prevented };
}

/** 패널 탭을 누른다 */
async function tab(k: string): Promise<void> {
  const b = document.querySelector<HTMLButtonElement>(`#ptab-${k}`);
  expect(b, `패널 「${k}」 탭`).toBeTruthy();
  b!.click();
  await settle();
}

/** 줄자를 새로 켜고 시작점 하나를 찍는다(화면 고르기 대신 추정을 준다 — extreme267 꼴). 방향을 잡는 중(directing) */
async function tapeWithStart(): Promise<Tool> {
  a.toggleMeasure(false);
  a.toggleMeasure(true);
  await until(() => a.measureTool?.mode === 'tape', '줄자');
  const tool = a.measureTool!;
  const snap = vi.spyOn(tool, 'snapAt').mockImplementation(() => ({ kind: 'endpoint', point: [1000, 1000, 0], label: '끝점' }));
  try {
    tool.place(400, 300, 'mouse');
  } finally {
    snap.mockRestore();
  }
  expect(tool.pointCount, '줄자 시작점').toBe(1);
  return tool;
}

const lockName = (l: Lock | null): string => (l ? `${l.kind}:${l.axis ?? ''}` : '없음');

describe('272차: 실제 앱 — 키를 누르고 있을 때(자동 반복)', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·속성 사전 칸·그림 저장·바로 가기 안내)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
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
    // 3D 보기 크기(jsdom 캔버스는 0 — 측정 도구 덧그림 틀이 없으면 찍지 않는다, extreme267 꼴)
    const cv = a.viewer!.canvas;
    Object.defineProperty(cv, 'clientWidth', { configurable: true, get: () => 800 });
    Object.defineProperty(cv, 'clientHeight', { configurable: true, get: () => 600 });
    undo.push(() => {
      Reflect.deleteProperty(cv, 'clientWidth');
      Reflect.deleteProperty(cv, 'clientHeight');
    });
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

  it('(가) T 줄자·F7 격자: 누르고 있어도 한 번만 켜고 끈다(입력기 Process·한글 ㅅ 되풀이도) — 다시 누르면 끈다', () => {
    const cv = a.viewer!.canvas;
    const tape = (): boolean => a.measureTool!.mode === 'tape';
    const grid = (): boolean => a.viewer!.gridVisible;
    try {
      for (const [init, what] of [
        [{ key: 't', code: 'KeyT' }, 'T'],
        [{ key: 'ㅅ', code: 'KeyT' }, '한글 ㅅ(KeyT)'],
        [{ key: 'Process', code: 'KeyT' }, '입력기 Process(KeyT)'],
      ] as const) {
        const h = hold(cv, init, 3, tape);
        expect.soft([h.first, h.repeats, h.prevented], `${what} 누르고 있음 → 켜진 채(되풀이 셋은 막기만)`).toEqual([true, [true, true, true], [true, true, true]]);
        press(cv, init);
        expect.soft(tape(), `${what} 다시 누름 → 끔`).toBe(false);
      }
      const g0 = grid();
      const h = hold(cv, { key: 'F7', code: 'F7' }, 3, grid);
      expect.soft([h.first, h.repeats, h.prevented], 'F7 누르고 있음 → 한 번 바뀐 채').toEqual([!g0, [!g0, !g0, !g0], [true, true, true]]);
      press(cv, { key: 'F7', code: 'F7' });
      expect.soft(grid(), 'F7 다시 누름 → 처음대로').toBe(g0);
    } finally {
      a.toggleMeasure(false);
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) F 전체 보기·1~7 표준 뷰: 누르고 있어도 카메라 옮김은 한 번만 시작한다(되풀이마다 다시 시작하지 않음) — 다시 누르면 또', () => {
    const v = a.viewer!;
    const cv = v.canvas;
    const fit = vi.spyOn(v, 'fit').mockImplementation(() => Promise.resolve(true));
    const view = vi.spyOn(v, 'setView').mockImplementation(() => Promise.resolve(true));
    try {
      const f = hold(cv, { key: 'f', code: 'KeyF' }, 4, () => fit.mock.calls.length);
      expect.soft([f.first, f.repeats, f.prevented], 'F 누르고 있음 → 전체 보기 한 번').toEqual([1, [1, 1, 1, 1], [true, true, true, true]]);
      press(cv, { key: 'f', code: 'KeyF' });
      expect.soft(fit.mock.calls.length, 'F 다시 누름 → 또 한 번').toBe(2);
      for (const k of ['1', '5', '7']) {
        const n0 = view.mock.calls.length;
        const h = hold(cv, { key: k, code: `Digit${k}` }, 3, () => view.mock.calls.length - n0);
        expect.soft([h.first, h.repeats], `${k} 누르고 있음 → 표준 뷰 한 번`).toEqual([1, [1, 1, 1]]);
      }
    } finally {
      fit.mockRestore();
      view.mockRestore();
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) Ctrl/⌘+O: 누르고 있어도 고르기 창은 한 번 · ? 바로 가기 안내는 하나만 열린다', async () => {
    const cv = a.viewer!.canvas;
    const open = vi.spyOn(a, 'chooseFile').mockImplementation(() => {});
    try {
      for (const mod of [{ ctrlKey: true }, { metaKey: true }]) {
        const n0 = open.mock.calls.length;
        const h = hold(cv, { key: 'o', code: 'KeyO', ...mod }, 4, () => open.mock.calls.length - n0);
        expect.soft([h.first, h.repeats], `${mod.ctrlKey ? 'Ctrl' : '⌘'}+O 누르고 있음 → 고르기 창 한 번`).toEqual([1, [1, 1, 1, 1]]);
      }
      const n0 = open.mock.calls.length;
      hold(cv, { key: 'ㅐ', code: 'KeyO', ctrlKey: true }, 2, () => 0);
      expect.soft(open.mock.calls.length - n0, 'Ctrl+ㅐ(KeyO) 누르고 있음 → 한 번').toBe(1);
    } finally {
      open.mockRestore();
    }
    // ?: 받는 동안·열린 동안 다시 열지 않는다(261차 꼴 — 이미 지킴)
    cv.focus();
    hold(cv, { key: '?', code: 'Slash', shiftKey: true }, 3, () => 0);
    await until(() => !!a.shortcutsClose, '바로 가기 안내');
    hold(document.activeElement!, { key: '?', code: 'Slash', shiftKey: true }, 2, () => 0);
    expect.soft(document.querySelectorAll('[aria-modal="true"]').length, '안내 상자 하나').toBe(1);
    a.shortcutsClose!();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) Esc는 한 번에 한 단계: 측정값 칸·바로 가기 안내를 Esc로 닫은 채 누르고 있어도 되풀이가 3D 보기로 새어 측정 점·줄자를 지우지 않는다', async () => {
    const cv = a.viewer!.canvas;
    try {
      // 측정값 칸: Esc가 입력을 그만두고 초점을 3D 보기로 — 되풀이는 3D 보기가 받는다
      let tool = await tapeWithStart();
      a.vcb.begin('1');
      expect(document.activeElement, '측정값 칸에 초점').toBe(a.vcb.input);
      const h = hold(a.vcb.input, { key: 'Escape', code: 'Escape' }, 3, () => [a.vcb.editing, tool.pointCount, a.measureTool!.mode]);
      expect.soft(h.first, '칸 Esc → 입력만 그만둠').toEqual([false, 1, 'tape']);
      expect.soft(h.repeats, '칸 Esc 누르고 있음 → 측정 점·줄자 그대로').toEqual([
        [false, 1, 'tape'],
        [false, 1, 'tape'],
        [false, 1, 'tape'],
      ]);
      // 바로 가기 안내: Esc가 상자를 닫고 연 곳(3D 보기)으로 — 되풀이는 3D 보기가 받는다
      tool = await tapeWithStart();
      cv.focus();
      press(cv, { key: '?', code: 'Slash', shiftKey: true });
      await until(() => !!a.shortcutsClose, '바로 가기 안내');
      const s = hold(document.activeElement!, { key: 'Escape', code: 'Escape' }, 3, () => [!!a.shortcutsClose, tool.pointCount, a.measureTool!.mode]);
      expect.soft(s.first, '안내 Esc → 닫음').toEqual([false, 1, 'tape']);
      expect.soft(s.repeats, '안내 Esc 누르고 있음 → 측정 점·줄자 그대로').toEqual([
        [false, 1, 'tape'],
        [false, 1, 'tape'],
        [false, 1, 'tape'],
      ]);
      // 한 번씩 누르면 예전 차례 그대로: 측정 점 지우기 → 줄자 끄기
      press(cv, { key: 'Escape', code: 'Escape' });
      expect.soft([tool.pointCount, a.measureTool!.mode], 'Esc 한 번 → 측정 점 지움').toEqual([0, 'tape']);
      // 그다음 Esc들(끌어온 점 지우기 등 — 남은 단계 수는 모형에 따름)도 한 번에 한 단계, 다섯 번 안에 줄자 끔
      let n = 0;
      while (a.measureTool!.mode && n < 5) {
        press(cv, { key: 'Escape', code: 'Escape' });
        n++;
      }
      expect.soft([a.measureTool!.mode, n > 0], `Esc 한 번씩 ${n}번 → 줄자 끔`).toEqual([null, true]);
    } finally {
      a.shortcutsClose?.();
      a.toggleMeasure(false);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) 3D 보기 Enter: 가상 커서를 켠 Enter를 누르고 있어도 곧 고르거나 찍지 않고, 측정값 칸 Enter 넣기의 되풀이가 3D 보기에서 커서를 켜지 않는다', async () => {
    const v = a.viewer!;
    const cv = v.canvas;
    const commit = vi.spyOn(v as unknown as { keyCommit(e: KeyboardEvent): void }, 'keyCommit').mockImplementation(() => {});
    try {
      // 고르기(도구를 끈 동안): 켜기 뒤 되풀이가 고르기(keyCommit)로 가지 않는다
      cv.focus();
      const h = hold(cv, { key: 'Enter', code: 'Enter' }, 3, () => [!!v.keyboardCursor, commit.mock.calls.length]);
      expect.soft([h.first, h.repeats], 'Enter 누르고 있음 → 커서만 켬').toEqual([
        [true, 0],
        [
          [true, 0],
          [true, 0],
          [true, 0],
        ],
      ]);
      press(cv, { key: 'Enter', code: 'Enter' });
      expect.soft(commit.mock.calls.length, 'Enter 다시 누름 → 고르기 한 번').toBe(1);
      press(cv, { key: 'Escape', code: 'Escape' });
      expect(v.keyboardCursor, 'Esc → 커서 끔').toBeNull();
    } finally {
      commit.mockRestore();
    }
    // 줄자: 켜기 뒤 되풀이가 점 찍기(keyPlace)로 가지 않는다
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자');
    const tool = a.measureTool!;
    const place = vi.spyOn(tool, 'keyPlace').mockImplementation(() => '');
    const submit = vi.spyOn(a, 'submitValue').mockImplementation(() => null);
    try {
      cv.focus();
      const h = hold(cv, { key: 'Enter', code: 'Enter' }, 3, () => [!!v.keyboardCursor, place.mock.calls.length]);
      expect.soft([h.first, h.repeats], '줄자 Enter 누르고 있음 → 커서만 켬').toEqual([
        [true, 0],
        [
          [true, 0],
          [true, 0],
          [true, 0],
        ],
      ]);
      press(cv, { key: 'Enter', code: 'Enter' });
      expect.soft(place.mock.calls.length, '줄자 Enter 다시 누름 → 찍기 한 번').toBe(1);
      press(cv, { key: 'Escape', code: 'Escape' });
      expect(v.keyboardCursor, 'Esc → 커서 끔').toBeNull();
      // 측정값 칸 Enter 넣기(브라우저 암묵 제출 — 여기서는 submit을 부른다) 뒤 초점이 3D 보기로 → 되풀이 Enter
      a.vcb.begin('1');
      a.vcb.submit();
      expect.soft([submit.mock.calls.length, document.activeElement === cv], '넣기 → 3D 보기로 초점').toEqual([1, true]);
      const r = hold(cv, { key: 'Enter', code: 'Enter', repeat: true }, 2, () => [!!v.keyboardCursor, place.mock.calls.length]);
      expect.soft([r.first, r.repeats], '넣기 Enter의 되풀이 → 3D 보기에서 커서를 켜지 않음·찍지 않음').toEqual([
        [false, 1],
        [
          [false, 1],
          [false, 1],
        ],
      ]);
    } finally {
      place.mockRestore();
      submit.mockRestore();
      a.toggleMeasure(false);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(가)(나) 버튼·나무 줄·패널 가르개: Enter·Space를 누르고 있어도 한 번만 — 되풀이는 기본 동작(브라우저 누름)을 막고 그 칸 키 처리로 가지 않는다', async () => {
    // 버튼(도구 막대·장면 탭): 브라우저는 Enter 되풀이마다 누른다 — jsdom은 누르지 않으므로 막음과 칸 키 처리 수로 본다. 한 번 누름은 막지 않는다(브라우저 누름 그대로)
    const btns = [a.els.themeBtn, a.els.sceneTabs.querySelector<HTMLElement>('.scene-tab')!];
    expect(btns[1], '장면 탭').toBeTruthy();
    for (const b of btns) {
      let got = 0;
      const count = (): void => void got++;
      b.addEventListener('keydown', count);
      try {
        b.focus();
        const first = press(b, { key: 'Enter', code: 'Enter' }).defaultPrevented;
        const rep = [1, 2, 3].map(() => press(b, { key: 'Enter', code: 'Enter', repeat: true }).defaultPrevented);
        expect.soft([first, rep, got], `${b.className} Enter 누르고 있음 → 한 번 누름은 그대로, 되풀이는 막음`).toEqual([false, [true, true, true], 1]);
      } finally {
        b.removeEventListener('keydown', count);
      }
    }
    // 구성 나무 줄: Enter·Space는 고르기(같은 줄이면 풂) — 되풀이마다 뒤집히지 않는다
    await tab('outline');
    const item = document.querySelector<HTMLElement>('[role="tree"] [role="treeitem"]');
    expect(item, '나무 줄').toBeTruthy();
    const d = a.doc!;
    d.selection = null;
    for (const [key, code] of [
      ['Enter', 'Enter'],
      [' ', 'Space'],
    ] as const) {
      const row = document.querySelector<HTMLElement>('[role="tree"] [role="treeitem"]')!;
      row.focus();
      const was = a.doc!.selection !== null;
      const h = hold(row, { key, code }, 3, () => a.doc!.selection !== null);
      // 되풀이는 다시 그린 뒤 초점이 간 줄이 받는다(앞 줄이 떼어졌으면 사건이 창에 닿지 않아 판정이 비게 된다)
      expect(document.activeElement?.getAttribute('role'), '되풀이를 받는 곳이 나무 줄').toBe('treeitem');
      expect.soft([h.first, h.repeats], `나무 줄 ${code} 누르고 있음 → 한 번 바뀐 채`).toEqual([!was, [!was, !was, !was]]);
      await settle();
    }
    // 패널 가르개: Enter·Space는 다음 크기 단계 — 되풀이마다 넘기지 않는다
    const rz = a.els.resizer;
    for (const [key, code] of [
      ['Enter', 'Enter'],
      [' ', 'Space'],
    ] as const) {
      const w0 = a.layout.panelWidth;
      const h = hold(rz, { key, code }, 2, () => a.layout.panelWidth);
      expect.soft(h.first, `가르개 ${code} → 다음 단계`).not.toBe(w0);
      expect.soft(h.repeats, `가르개 ${code} 누르고 있음 → 그 단계 그대로`).toEqual([h.first, h.first]);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(가) 장면 재생: Enter로 ▶를 누른 채면 되풀이가 곧 재생을 멈추지 않는다 — 다른 키를 새로 누르면 멈춤', async () => {
    const play = a.els.sceneTabs.querySelector<HTMLButtonElement>('.scene-play')!;
    expect(play, '장면 재생 버튼').toBeTruthy();
    try {
      play.focus();
      press(play, { key: 'Enter', code: 'Enter' });
      // 브라우저 누름(keydown Enter의 기본 동작) — jsdom은 하지 않으므로 누른다
      play.click();
      expect(a.sliding, '재생').toBe(true);
      const at = (): Element => (document.activeElement && document.activeElement !== document.body ? document.activeElement : play);
      const rep = [1, 2, 3].map(() => {
        press(at(), { key: 'Enter', code: 'Enter', repeat: true });
        return a.sliding;
      });
      expect.soft(rep, 'Enter 누르고 있음 → 재생 그대로').toEqual([true, true, true]);
      press(a.viewer!.canvas, { key: 'Shift', code: 'ShiftLeft', shiftKey: true });
      expect.soft(a.sliding, 'Shift(수정 키)는 멈추지 않음 — 예전 그대로').toBe(true);
      press(a.viewer!.canvas, { key: 'ArrowRight', code: 'ArrowRight' });
      expect.soft(a.sliding, '다른 키 새 누름 → 멈춤').toBe(false);
    } finally {
      a.stopSlideshow();
      press(a.viewer!.canvas, { key: 'Escape', code: 'Escape' });
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(가) 줄자 방향 잠금 화살표: 누르고 있어도 잠금이 뒤집히지 않는다(받은 키로 막기만) — 다시 누르면 풂', async () => {
    const cv = a.viewer!.canvas;
    try {
      const tool = await tapeWithStart();
      cv.focus();
      for (const [key, what] of [
        ['ArrowRight', '→ 빨강'],
        ['ArrowLeft', '← 녹색'],
        ['ArrowUp', '↑ 파랑'],
      ] as const) {
        const h = hold(cv, { key, code: key }, 3, () => lockName(tool.inferenceLock));
        expect.soft(h.first, `${what} → 축 잠금`).toMatch(/^axis:/);
        expect.soft([h.repeats, h.prevented], `${what} 누르고 있음 → 잠근 채(막기만)`).toEqual([[h.first, h.first, h.first], [true, true, true]]);
        press(cv, { key, code: key });
        expect.soft(lockName(tool.inferenceLock), `${what} 다시 누름 → 풂`).toBe('없음');
      }
    } finally {
      a.toggleMeasure(false);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(다) 반복이 맞는 일은 그대로 되풀이: 가상 커서 화살표·장면 넘기기·되돌리기·나무 이동·글 칸 안 글', async () => {
    const v = a.viewer!;
    const cv = v.canvas;
    a.toggleMeasure(false);
    // 가상 커서(고르기): 첫 → 는 켜기, 되풀이마다 한 걸음(옮길 때마다 그 자리 후보를 다시 구한다 — keyRecompute; jsdom 캔버스는 크기 0이라 자리 대신 걸음 수)
    const step = vi.spyOn(v as unknown as { keyRecompute(keep?: boolean): void }, 'keyRecompute');
    try {
      cv.focus();
      const m = hold(cv, { key: 'ArrowRight', code: 'ArrowRight' }, 3, () => [!!v.keyboardCursor, step.mock.calls.length]);
      const n0 = m.first[1] as number;
      expect.soft([m.first[0], m.repeats], '가상 커서 → 켜고, 되풀이마다 한 걸음').toEqual([
        true,
        [
          [true, n0 + 1],
          [true, n0 + 2],
          [true, n0 + 3],
        ],
      ]);
    } finally {
      step.mockRestore();
    }
    press(cv, { key: 'Escape', code: 'Escape' });
    expect(v.keyboardCursor, 'Esc → 커서 끔').toBeNull();
    // 장면 넘기기: 되풀이마다 다음 장면
    a.applyPage(0);
    const p = hold(cv, { key: 'PageDown', code: 'PageDown' }, 2, () => a.doc!.page);
    expect.soft([p.first, p.repeats], 'PageDown 누르고 있음 → 장면마다').toEqual([1, [2, 3]]);
    // 되돌리기: 되풀이마다 한 단계
    const u = vi.spyOn(a.measureTool!, 'undo').mockImplementation(() => true);
    try {
      const h = hold(cv, { key: 'z', code: 'KeyZ', ctrlKey: true }, 3, () => u.mock.calls.length);
      expect.soft([h.first, h.repeats], 'Ctrl+Z 누르고 있음 → 되풀이마다 되돌리기').toEqual([1, [2, 3, 4]]);
    } finally {
      u.mockRestore();
    }
    // 구성 나무: ↓ 되풀이마다 다음 줄
    await tab('outline');
    const items = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="tree"] [role="treeitem"]')];
    expect(items().length, '나무 줄 넷 이상').toBeGreaterThan(3);
    items()[0]!.focus();
    const t = hold(items()[0]!, { key: 'ArrowDown', code: 'ArrowDown' }, 2, () => items().indexOf(document.activeElement as HTMLElement));
    expect.soft([t.first, t.repeats], '나무 ↓ 누르고 있음 → 줄마다').toEqual([1, [2, 3]]);
    // 측정값 칸 안: 글자·Backspace·Enter 밖 키 되풀이는 칸 것(막지 않음 — 창 키가 손대지 않는다)
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자');
    try {
      a.vcb.begin('1');
      const input = a.vcb.input;
      for (const [key, code] of [
        ['1', 'Digit1'],
        ['t', 'KeyT'],
        ['f', 'KeyF'],
        ['Backspace', 'Backspace'],
      ] as const) {
        const e = press(input, { key, code, repeat: true });
        expect.soft([e.defaultPrevented, a.measureTool!.mode, a.vcb.editing, document.activeElement === input], `칸 안 ${key} 되풀이 → 칸 것`).toEqual([false, 'tape', true, true]);
      }
      press(input, { key: 'Escape', code: 'Escape' });
    } finally {
      a.toggleMeasure(false);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(라) 누르고 있음 상태는 창 blur·탭 숨김으로 풀리고, 입력기 조합 중 되풀이는 단축키로 새지 않는다', async () => {
    const v = a.viewer!;
    const cv = v.canvas;
    const inner = (o: object): Record<string, unknown> => o as unknown as Record<string, unknown>;
    // Shift(방향 잠금 — 누르는 동안): 되풀이는 멱등, keyup 없이 창 blur면 뗀 것으로
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자');
    const tool = a.measureTool!;
    try {
      cv.focus();
      const s = hold(cv, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }, 3, () => inner(tool).shiftDown);
      expect.soft([s.first, s.repeats], 'Shift 누르고 있음').toEqual([true, [true, true, true]]);
      window.dispatchEvent(new Event('blur'));
      expect.soft(inner(tool).shiftDown, '창 blur → Shift 뗌').toBe(false);
      // 안내 두기 키(눌렀다 떼기): 누른 채 창을 떠나 keyup만 돌아오면 안내 두기를 바꾸지 않는다
      const gk = a.guideKey;
      const g0 = tool.guideMode;
      hold(cv, { key: gk, code: gk === 'Alt' ? 'AltLeft' : 'ControlLeft', ctrlKey: gk === 'Control', altKey: gk === 'Alt' }, 3, () => 0);
      window.dispatchEvent(new Event('blur'));
      cv.dispatchEvent(new KeyboardEvent('keyup', { key: gk, code: gk === 'Alt' ? 'AltLeft' : 'ControlLeft', bubbles: true, cancelable: true }));
      expect.soft(tool.guideMode, `${gk} 누른 채 창 blur 뒤 keyup → 안내 두기 그대로`).toBe(g0);
      // 대조: 창을 떠나지 않은 눌렀다 떼기는 바꾼다
      press(cv, { key: gk, code: gk === 'Alt' ? 'AltLeft' : 'ControlLeft' });
      cv.dispatchEvent(new KeyboardEvent('keyup', { key: gk, code: gk === 'Alt' ? 'AltLeft' : 'ControlLeft', bubbles: true, cancelable: true }));
      expect.soft(tool.guideMode, `${gk} 눌렀다 떼기 → 안내 두기 바뀜`).toBe(!g0);
      // 입력기 조합 중 되풀이(측정값 칸): 칸 것 — 줄자·칸 그대로
      a.vcb.begin('');
      const input = a.vcb.input;
      for (const init of [
        { key: 'Process', code: 'KeyT', isComposing: true, keyCode: 229 },
        { key: 'Enter', code: 'Enter', isComposing: true, keyCode: 229 },
        { key: 'Escape', code: 'Escape', isComposing: false, keyCode: 229 },
      ]) {
        const e = press(input, { ...init, repeat: true });
        expect.soft([e.defaultPrevented, a.measureTool!.mode, a.vcb.editing, document.activeElement === input], `조합 중 ${init.key} 되풀이 → 칸 것`).toEqual([false, 'tape', true, true]);
      }
    } finally {
      tool.setGuideMode(false);
      a.vcb.input.blur();
      a.toggleMeasure(false);
    }
    // 걷기 키(코어 — 누르는 동안): 되풀이는 하나, 창 blur·탭 숨김이면 뗀 것으로(코어 몫 근거)
    a.setWalk(true);
    const keys = (): number => (inner(v).walkKeys as Set<string>).size;
    try {
      cv.focus();
      const w = hold(cv, { key: 'w', code: 'KeyW' }, 3, keys);
      expect.soft([w.first, w.repeats], '걷기 W 누르고 있음').toEqual([1, [1, 1, 1]]);
      window.dispatchEvent(new Event('blur'));
      expect.soft(keys(), '창 blur → 걷기 키 뗌').toBe(0);
      press(cv, { key: 'w', code: 'KeyW' });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      try {
        document.dispatchEvent(new Event('visibilitychange'));
      } finally {
        Reflect.deleteProperty(document, 'visibilityState');
      }
      expect.soft(keys(), '탭 숨김 → 걷기 키 뗌').toBe(0);
    } finally {
      a.setWalk(false);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
