// @vitest-environment jsdom
/**
 * 488차: 3D 보기 contextmenu — 오른쪽 누름 없이 온 마우스·펜 문맥 메뉴(Mac Ctrl+누르기·Windows 펜 누르고 있기)를 어디에 여는지(STEP 494차가 고친 꼴을 이 앱에서 셈).
 * 근거: W3C Pointer Events 4 §3.3.12(STEP 494차 인용 — 주소는 .runtime/r488/progress.md): contextmenu는 PointerEvent이고 pointerType은 그 메뉴를 부른 누름의 것,
 * 키로 냈으면 빈 글. STEP은 키·포인터를 시간으로만 갈라 포인터 문맥 메뉴를 키 자리에 열었다. 이 앱 겹친 것 목록(src/app/picklist.ts onContext)은 포인터 종류로 가른다 —
 * 포인터에서 온 contextmenu는 열지 않고(마우스 오른쪽 떼기·펜 옆 버튼 떼기·길게 누르기가 누른 자리에 엶 — 300·479차), 키로 낸 것(빈 글)만 키 자리(3D 보기 가운데)에 연다.
 * Mac Ctrl+누르기는 고르기(앞 차수 설계 — 열지 않음). 실제 앱(가짜 WebGL2·예제 모형)에서 목록 열기(open)를 가로채 어디에·무슨 종류로 열려 했는지 센다(후보 셈은 코어 몫 — 셈 밖).
 * 셈 0이면 가드 — 포인터 contextmenu는 키 자리로 열리지 않음 · 대조: 키 contextmenu는 키 자리 · 마우스 오른쪽·펜 옆 버튼 떼기는 누른 자리.
 */
import { afterAll, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { LAYOUT_KEY } from '../../src/app/layout';
import { SkpViewerApp } from '../../src/app/app';

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

type PtrInit = MouseEventInit & { pointerType: string; pointerId: number };
/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임, buttons300 꼴). contextmenu도 브라우저처럼 포인터 종류를 싣는다(키로 낸 것은 빈 글) */
const ptr = (type: string, init: PtrInit): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId, isPrimary: true });
const rect = (left: number, top: number, width: number, height: number): DOMRect =>
  ({ left, top, width, height, x: left, y: top, right: left + width, bottom: top + height, toJSON: () => ({}) }) as DOMRect;

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  pickList: { open(x: number, y: number, pointerType: string): boolean } | null;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;
let open: MockInstance<(x: number, y: number, pointerType: string) => boolean>;
/** 누른 자리(3D 보기 안) — 3D 보기는 (0, 50)에서 1000×700, 가운데(키 자리)는 (500, 400) */
const AT = { clientX: 300, clientY: 200 };
const fire = (type: string, init: PtrInit): boolean => a.viewer!.canvas.dispatchEvent(ptr(type, init));
const mouse = (button: number, buttons: number, ctrlKey = false): PtrInit => ({ pointerType: 'mouse', pointerId: 1, button, buttons, ctrlKey, ...AT });
const pen = (button: number, buttons: number): PtrInit => ({ pointerType: 'pen', pointerId: 9, button, buttons, ...AT });

/** [이름, 할 일, 바라는 열기 [x, y, 종류] 목록] */
const CASES: [string, () => void, [number, number, string][]][] = [
  ['대조: 키로 낸 contextmenu(포인터 종류 빈 글) — 키 자리(3D 보기 가운데)', () => fire('contextmenu', { pointerType: '', pointerId: 0, button: 0, clientX: 0, clientY: 0 }), [[500, 400, 'keyboard']]],
  [
    'Mac Ctrl+누르기(마우스 주 버튼 + Ctrl, 오른쪽 누름 없음) — 키 자리로 열지 않음(그 누르기는 고르기)',
    () => {
      fire('pointerdown', mouse(0, 1, true));
      fire('contextmenu', mouse(0, 0, true));
      fire('pointerup', mouse(0, 0, true));
    },
    [],
  ],
  ['오른쪽 누름 없이 온 마우스 contextmenu(Ctrl 없음) — 키 자리로 열지 않음', () => fire('contextmenu', mouse(0, 0)), []],
  [
    'Windows 펜 누르고 있기(옆 버튼 없음) — 그 contextmenu로 키 자리에 열지 않음(길게 누르기 시계가 누른 자리에 엶 — 300차)',
    () => {
      fire('pointerdown', pen(0, 1));
      fire('contextmenu', pen(0, 1));
      fire('pointerup', pen(0, 0));
    },
    [],
  ],
  ['누름 없이 온 펜 contextmenu — 키 자리로 열지 않음', () => fire('contextmenu', pen(0, 0)), []],
  [
    '대조: 마우스 오른쪽 누르고 떼기 — 누른 자리(57·300차)',
    () => {
      fire('pointerdown', mouse(2, 2));
      fire('contextmenu', mouse(2, 2));
      fire('pointerup', mouse(2, 0));
    },
    [[300, 200, 'mouse']],
  ],
  [
    '대조: 펜 옆 버튼 누르고 떼기 — 누른 자리(479차)',
    () => {
      fire('pointerdown', pen(2, 2));
      fire('contextmenu', pen(2, 2));
      fire('pointerup', pen(2, 0));
    },
    [[300, 200, 'mouse']],
  ],
];

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist')]) await m;
  for (const k of ['innerWidth', 'innerHeight'] as const) {
    const own = Object.getOwnPropertyDescriptor(window, k);
    Object.defineProperty(window, k, { configurable: true, get: () => (k === 'innerWidth' ? 1280 : 800) });
    undo.push(() => (own ? Object.defineProperty(window, k, own) : Reflect.deleteProperty(window, k)));
  }
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q === '(prefers-reduced-motion: reduce)',
    media: q,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});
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
  a.viewer!.canvas.getBoundingClientRect = () => rect(0, 50, 1000, 700);
  open = vi.spyOn(a.pickList!, 'open').mockImplementation(() => false);
});

afterAll(() => {
  open?.mockRestore();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  localStorage.removeItem(LAYOUT_KEY);
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
});

describe('488차 실제 앱 — 3D 보기 contextmenu는 포인터 종류로 가른다(근거 Pointer Events 4 §3.3.12)', () => {
  it.each(CASES)('%s', (_name, act, want) => {
    open.mockClear();
    act();
    expect(open.mock.calls.map(([x, y, t]) => [x, y, t])).toEqual(want);
  });

  it('잡히지 않은 예외 0', () => {
    expect(uncaught).toEqual([]);
  });
});
