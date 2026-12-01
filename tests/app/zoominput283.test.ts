// @vitest-environment jsdom
/**
 * 283차: 확대 입력 견딤 감사 — 사용자는 글자·화면을 키우려고 브라우저 확대(Ctrl/⌘ + 휠·Ctrl/⌘ + `+`/`-`/`0`·트랙패드 두 손가락 벌리기 —
 * 브라우저에는 ctrlKey가 실린 wheel로 온다·휴대폰 두 손가락 벌리기)를 쓴다(WCAG 1.4.4 글자 200%·1.4.10 리플로 400%). 휠 사건은 브라우저·기기마다 꼴이 다르다:
 * Firefox 마우스 휠은 줄 단위(deltaMode 1 — deltaY 3 꼴), 쪽 단위(deltaMode 2), Shift+휠은 가로, 트랙패드 관성은 작은 delta 수십 번, 고해상도 휠은 아주 큰 delta 한 번.
 * (가) 앱이 브라우저 확대를 막지 않는다 — 처음 화면·제목 막대·도구 막대·패널·상태 막대·메뉴 위 Ctrl/⌘ + 휠과 Ctrl/⌘ + `+`/`=`/`-`/`0`(숫자판 포함)의 기본 동작 그대로
 *     (3D 보기 캔버스 위 휠은 코어의 확대 몫이라 기본 동작은 셈 밖), 그리고 확대 입력이 앱 동작으로 새지 않는다,
 * (나) 앱은 휠 delta를 화소로 읽는 자리가 없다(굴림은 브라우저 몫 — 정적), (다) 휠 꼴이 무엇이든 앱 상태가 깨지지 않는다(둘러보기·걷기·줄자, 3D 보기와 패널),
 * (라) 휴대폰 확대를 viewport·touch-action·몸짓 듣개가 막지 않는다(정적).
 * 고친 것(.runtime/r283/progress.md 표 A Z2): 측정 도구가 「안내 두기 키(Ctrl·Option)를 누른 채 휠을 돌렸으면 눌렀다 떼기가 아님」을 3D 보기 캔버스 휠로만 보아,
 * 줄자·각도기를 켠 채 패널·도구 막대·상태 막대 위에서 Ctrl+휠로 화면을 키우고 Ctrl을 떼면 안내 두기가 켜지고 꺼졌다 — 창 캡처 휠로 본다(measure.ts).
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — bfcache277·inputswitch281 꼴), 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 이 파일이 건 시계를 모두 끈다(공용 규칙 18번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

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

// ───────────────────────── 입력 ─────────────────────────

/** 휠 사건을 대상에 보낸다(창 캡처를 거쳐 대상까지 — 거품) */
function wheel(target: EventTarget, init: WheelEventInit): WheelEvent {
  const e = new WheelEvent('wheel', { bubbles: true, cancelable: true, composed: true, clientX: 40, clientY: 40, ...init });
  target.dispatchEvent(e);
  return e;
}
/** keydown·keyup을 대상에 보낸다 */
function key(target: EventTarget, type: 'keydown' | 'keyup', init: KeyboardEventInit): KeyboardEvent {
  const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
}

/** 휠 꼴: 화소·줄(Firefox 마우스 휠)·쪽 단위, Shift+휠 가로, 가로 휠, 아주 큰·아주 작은·0 delta */
const SHAPES: readonly (readonly [string, WheelEventInit])[] = [
  ['화소 100', { deltaY: 100, deltaMode: 0 }],
  ['화소 −100', { deltaY: -100, deltaMode: 0 }],
  ['줄 3(Firefox 휠)', { deltaY: 3, deltaMode: 1 }],
  ['줄 −3', { deltaY: -3, deltaMode: 1 }],
  ['쪽 1', { deltaY: 1, deltaMode: 2 }],
  ['쪽 −1', { deltaY: -1, deltaMode: 2 }],
  ['Shift+휠(가로로 옮겨 옴)', { deltaX: 100, shiftKey: true }],
  ['Shift+휠(세로 그대로)', { deltaY: 100, shiftKey: true }],
  ['가로 휠', { deltaX: -40 }],
  ['아주 큰 1e6', { deltaY: 1e6 }],
  ['아주 큰 −1e6', { deltaY: -1e6 }],
  ['끝 값 1e300', { deltaY: 1e300, deltaX: -1e300, deltaZ: 1e300 }],
  ['0', { deltaY: 0 }],
  ['아주 작은 1e−9', { deltaY: 1e-9 }],
];
/** 트랙패드 관성(작은 delta 60번 — 점점 작아짐) */
const inertia = (extra: WheelEventInit = {}): WheelEventInit[] => Array.from({ length: 60 }, (_, i) => ({ deltaY: 4 * 0.94 ** i, deltaMode: 0, ...extra }));
/** 브라우저 확대 키(미국 배열·숫자판) */
const ZOOM_KEYS: readonly KeyboardEventInit[] = [
  { key: '+', code: 'Equal', shiftKey: true },
  { key: '=', code: 'Equal' },
  { key: '-', code: 'Minus' },
  { key: '_', code: 'Minus', shiftKey: true },
  { key: '0', code: 'Digit0' },
  { key: '+', code: 'NumpadAdd' },
  { key: '-', code: 'NumpadSubtract' },
  { key: '0', code: 'Numpad0' },
];
/** 브라우저 확대 수정 키(Windows·리눅스 Ctrl, Mac ⌘) */
const MODS: readonly (readonly [string, KeyboardEventInit & WheelEventInit])[] = [
  ['Ctrl', { ctrlKey: true }],
  ['⌘', { metaKey: true }],
];
const keyName = (k: KeyboardEventInit): string => `${k.key}(${k.code})`;

// ───────────────────────── 실제 앱 ─────────────────────────

interface Tool {
  mode: string | null;
  guideMode: boolean;
  setGuideMode(on: boolean): void;
  dispose(): void;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; dispose(): void } & Record<string, unknown>) | null;
  measureTool: Tool | null;
  menu: HTMLElement | null;
  walking: boolean;
  userMoved: boolean;
  guideKey: string;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setMeasureMode(m: 'tape' | 'protractor' | null): void;
  setWalk(on: boolean): void;
  closeMenu(): void;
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
/** 문서를 연다(처음 한 번) */
async function openDoc(): Promise<void> {
  if (a.doc) return;
  await a.setDoc(sampleDoc());
  frame();
  await settle();
}
/** 3D 보기 밖 칸(있는 것만 — 이름과 칸) */
function outside(): [string, Element][] {
  const pick: [string, string][] = [
    ['문서 몸', 'body'],
    ['제목 막대', '.titlebar'],
    ['도구 막대 버튼', '.toolbar button'],
    ['패널', '.panel'],
    ['패널 탭', '.panel [role=tab]'],
    ['패널 크기 손잡이', '.resizer'],
    ['상태 막대', '.statusbar'],
    ['장면 탭 줄', '.scene-tabs:not([hidden])'],
  ];
  return pick.flatMap(([n, s]) => {
    const el = document.querySelector(s);
    return el ? [[n, el] as [string, Element]] : [];
  });
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — bfcache277·inputswitch281이 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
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
  // 넓은 마우스 화면(질의는 늘 맞지 않음)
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
});
afterAll(() => {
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

describe('283차: 실제 앱 — 확대 입력(브라우저 확대·휠 꼴)', () => {
  it('(가) 처음 화면(문서 없음): Ctrl/⌘ + 휠·Ctrl/⌘ + `+`/`=`/`-`/`0`의 브라우저 확대를 막지 않고 앱 상태도 그대로', () => {
    const c = checker();
    expect(a.doc, '처음 화면').toBeNull();
    const start = document.querySelector('.start');
    expect(start, '처음 화면 칸').not.toBeNull();
    const targets: [string, Element][] = [
      ['문서 몸', document.body],
      ['처음 화면', start!],
      ['처음 화면 카드', document.querySelector('.start-card') ?? start!],
      ['처음 화면 버튼', start!.querySelector('button') ?? start!],
      ['제목 막대', document.querySelector('.titlebar') ?? document.body],
    ];
    for (const [name, el] of targets)
      for (const [mn, mod] of MODS) {
        for (const [sn, shape] of SHAPES) c.see(`${name} ${mn}+휠 ${sn}: 기본 동작(브라우저 확대) 막음`, !wheel(el, { ...shape, ...mod }).defaultPrevented);
        for (const k of ZOOM_KEYS) c.see(`${name} ${mn}+${keyName(k)}: 기본 동작 막음`, !key(el, 'keydown', { ...k, ...mod }).defaultPrevented);
      }
    // 트랙패드 두 손가락 벌리기(ctrlKey 휠 — 수정 키 누름 없이)
    for (const init of inertia({ ctrlKey: true, deltaY: -2 })) c.see('처음 화면 두 손가락 벌리기: 기본 동작 막음', !wheel(start!, init).defaultPrevented);
    c.see('처음 화면 그대로(문서·메뉴 없음)', a.doc === null && a.menu === null && !document.querySelector('[role=dialog]'));
    expect(c.bad, `어긴 것 ${c.bad.length}:\n${[...new Set(c.bad)].join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(가) 문서 화면: 둘러보기·줄자·걷기·열린 메뉴에서 3D 보기 밖 칸의 Ctrl/⌘ + 휠과 3D 보기 안팎의 확대 키를 막지 않고 도구·걷기·메뉴 상태도 그대로', async () => {
    await openDoc();
    const c = checker();
    const cv = a.viewer!.canvas;
    const states = ['둘러보기', '줄자', '걷기'] as const;
    for (const st of states) {
      if (st === '줄자') {
        a.setMeasureMode('tape');
        await until(() => a.measureTool?.mode === 'tape', '줄자');
      }
      if (st === '걷기') {
        a.setMeasureMode(null);
        a.setWalk(true);
      }
      const before = { mode: a.measureTool?.mode ?? null, guide: !!a.measureTool?.guideMode, walking: a.walking };
      for (const [name, el] of outside())
        for (const [mn, mod] of MODS) {
          for (const [sn, shape] of SHAPES) c.see(`${st} ${name} ${mn}+휠 ${sn}: 기본 동작(브라우저 확대) 막음`, !wheel(el, { ...shape, ...mod }).defaultPrevented);
          for (const k of ZOOM_KEYS) c.see(`${st} ${name} ${mn}+${keyName(k)}: 기본 동작 막음`, !key(el, 'keydown', { ...k, ...mod }).defaultPrevented);
        }
      // 3D 보기에 초점이 있을 때의 확대 키(코어는 Ctrl·Meta·Alt 키를 받지 않는다 — 앱 창 키도 넘기지 않는다)
      cv.focus();
      for (const [mn, mod] of MODS) for (const k of ZOOM_KEYS) c.see(`${st} 3D 보기 ${mn}+${keyName(k)}: 기본 동작 막음`, !key(cv, 'keydown', { ...k, ...mod }).defaultPrevented);
      frame();
      const after = { mode: a.measureTool?.mode ?? null, guide: !!a.measureTool?.guideMode, walking: a.walking };
      c.see(`${st}: 확대 입력 뒤 도구·안내 두기·걷기 그대로 ${JSON.stringify(before)} → ${JSON.stringify(after)}`, JSON.stringify(after) === JSON.stringify(before));
    }
    a.setWalk(false);
    // 열린 메뉴(표준 뷰 메뉴) 항목 위: 확대 입력은 메뉴를 닫거나 항목을 옮기지 않고 막지도 않는다
    const btn = document.querySelector<HTMLButtonElement>('.toolbar button[aria-haspopup=menu]');
    expect(btn, '메뉴 버튼').not.toBeNull();
    btn!.click();
    await until(() => !!a.menu, '메뉴 열림');
    const item = document.activeElement as HTMLElement;
    for (const [mn, mod] of MODS) {
      for (const k of ZOOM_KEYS) c.see(`메뉴 항목 ${mn}+${keyName(k)}: 기본 동작 막음`, !key(item, 'keydown', { ...k, ...mod }).defaultPrevented);
      for (const [sn, shape] of SHAPES) c.see(`메뉴 항목 ${mn}+휠 ${sn}: 기본 동작 막음`, !wheel(item, { ...shape, ...mod }).defaultPrevented);
    }
    c.see('메뉴: 확대 입력 뒤 열린 채·초점 그대로', !!a.menu && document.activeElement === item);
    a.closeMenu();
    expect(c.bad, `어긴 것 ${c.bad.length}:\n${[...new Set(c.bad)].join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(가) 확대 입력이 앱 동작으로 새지 않음: 줄자·각도기를 켠 채 안내 두기 키(Ctrl·Option)를 누른 채 3D 보기 밖에서 휠(브라우저 확대)을 돌리고 떼도 안내 두기 그대로 — 휠 없는 눌렀다 떼기는 바꿈', async () => {
    await openDoc();
    const c = checker();
    const gk = a.guideKey;
    const gkInit: KeyboardEventInit = { key: gk, code: gk === 'Alt' ? 'AltLeft' : 'ControlLeft', ctrlKey: gk === 'Control', altKey: gk === 'Alt' };
    const held: WheelEventInit = { ctrlKey: gk === 'Control', altKey: gk === 'Alt' };
    const cv = a.viewer!.canvas;
    for (const mode of ['tape', 'protractor'] as const) {
      a.setMeasureMode(mode);
      await until(() => a.measureTool?.mode === mode, mode);
      const tool = a.measureTool!;
      tool.setGuideMode(false);
      // 대조: 휠 없이 눌렀다 떼면 안내 두기가 바뀐다(이 시험의 누르기·떼기가 도구에 닿는다)
      for (const [name, el] of [['3D 보기', cv] as [string, Element], ...outside()]) {
        key(el, 'keydown', gkInit);
        key(el, 'keyup', { key: gk, code: gkInit.code });
        c.see(`${mode} ${name}: ${gk} 눌렀다 떼기(대조) → 안내 두기 바뀜`, tool.guideMode);
        tool.setGuideMode(false);
      }
      for (const [name, el] of [['3D 보기', cv] as [string, Element], ...outside()])
        for (const [sn, shape] of [SHAPES[2]!, SHAPES[0]!, SHAPES[4]!, SHAPES[6]!]) {
          key(el, 'keydown', gkInit);
          wheel(el, { ...shape, ...held });
          key(el, 'keyup', { key: gk, code: gkInit.code });
          c.see(`${mode} ${name}: ${gk} 누른 채 휠 ${sn} 뒤 떼기 → 안내 두기 그대로`, !tool.guideMode);
          tool.setGuideMode(false);
        }
      // 키보드 확대(Ctrl + `+`·`-`·`0`)도 누르기가 아니다(전에도 키가 끊음 — 대조)
      for (const [name, el] of outside())
        for (const k of ZOOM_KEYS) {
          key(el, 'keydown', gkInit);
          key(el, 'keydown', { ...k, ...held });
          key(el, 'keyup', { key: gk, code: gkInit.code });
          c.see(`${mode} ${name}: ${gk}+${keyName(k)} 뒤 떼기 → 안내 두기 그대로`, !tool.guideMode);
          tool.setGuideMode(false);
        }
      // 트랙패드 두 손가락 벌리기(수정 키 누름 없이 ctrlKey 휠 60번)는 안내 두기를 바꾸지 않고, 그 뒤 눌렀다 떼기는 그대로 바꾼다
      const panel = document.querySelector('.panel') ?? document.body;
      for (const init of inertia({ ctrlKey: true, deltaY: -2 })) wheel(panel, init);
      c.see(`${mode} 패널 두 손가락 벌리기 → 안내 두기 그대로`, !tool.guideMode);
      key(cv, 'keydown', gkInit);
      key(cv, 'keyup', { key: gk, code: gkInit.code });
      c.see(`${mode} 두 손가락 벌리기 뒤 ${gk} 눌렀다 떼기 → 안내 두기 바뀜`, tool.guideMode);
      tool.setGuideMode(false);
    }
    a.setMeasureMode(null);
    expect(c.bad, `어긴 것 ${c.bad.length}:\n${[...new Set(c.bad)].join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(다) 휠 꼴(화소·줄·쪽 단위, Shift 가로, 가로 휠, 아주 큰·끝·아주 작은·0 delta, 트랙패드 관성 60번)에도 앱 상태가 깨지지 않음 — 둘러보기·걷기·줄자에서 3D 보기와 패널', async () => {
    await openDoc();
    const c = checker();
    const cv = a.viewer!.canvas;
    const panel = document.querySelector('.panel') ?? document.body;
    const all: [string, WheelEventInit][] = [...SHAPES.map(([n, s]) => [n, s] as [string, WheelEventInit]), ...inertia().map((s, i) => [`관성 ${i + 1}`, s] as [string, WheelEventInit]), ...inertia({ ctrlKey: true, deltaY: -2 }).map((s, i) => [`두 손가락 벌리기 ${i + 1}`, s] as [string, WheelEventInit])];
    for (const st of ['둘러보기', '걷기', '줄자'] as const) {
      if (st === '걷기') a.setWalk(true);
      if (st === '줄자') {
        a.setMeasureMode('tape');
        await until(() => a.measureTool?.mode === 'tape', '줄자');
      }
      const before = { mode: a.measureTool?.mode ?? null, guide: !!a.measureTool?.guideMode, walking: a.walking };
      for (const [name, init] of all) {
        a.userMoved = false;
        wheel(panel, init);
        c.see(`${st} 패널 휠 ${name}: 3D 보기를 움직인 것으로 봄`, !a.userMoved);
        wheel(cv, init);
        c.see(`${st} 3D 보기 휠 ${name}: 보기를 움직인 것으로 보지 않음`, a.userMoved);
      }
      frame();
      await settle();
      const after = { mode: a.measureTool?.mode ?? null, guide: !!a.measureTool?.guideMode, walking: a.walking };
      c.see(`${st}: 휠 뒤 도구·안내 두기·걷기 그대로 ${JSON.stringify(before)} → ${JSON.stringify(after)}`, JSON.stringify(after) === JSON.stringify(before));
      // 앱 글(상태 막대·도구 막대·패널·측정 띠)에 깨진 수가 나오지 않는다
      const text = document.body.textContent ?? '';
      c.see(`${st}: 화면 글에 NaN·Infinity`, !/NaN|Infinity/.test(text));
      if (st === '걷기') a.setWalk(false);
    }
    a.setMeasureMode(null);
    expect(c.bad, `어긴 것 ${c.bad.length}:\n${[...new Set(c.bad)].join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});

describe('283차: 소스 글 — 휠 delta·확대 키·휴대폰 확대(정적)', () => {
  const SRC = resolve(ROOT, 'src');
  const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => /\.(ts|css)$/.test(f)).map((f) => f.split(sep).join('/'));
  /** 주석을 뺀 글(줄 차례 그대로) */
  const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/(^|\s)\/\/.*$/gm, '$1');
  const src = Object.fromEntries(files.map((f) => [f, code(readFileSync(resolve(SRC, f), 'utf8'))]));
  const hits = (re: RegExp, only?: RegExp): string[] =>
    files.filter((f) => !only || only.test(f)).flatMap((f) => src[f]!.split('\n').flatMap((l, i) => (re.test(l) ? [`${f}:${i + 1}: ${l.trim()}`] : [])));

  it('(가)(나) 앱의 휠 듣개는 모두 passive(막지 않음)이고 delta·deltaMode를 읽지 않는다 — 굴림·확대는 브라우저와 코어 몫. 확대 키 이름(Equal·Minus·숫자판)을 받는 곳이 없다', () => {
    // 듣개 부름 하나 전체(여는 괄호와 짝인 닫는 괄호까지 — app.ts는 처리기 몸통 뒤 `}, { passive: true })`)
    const wheels = files
      .filter((f) => f.endsWith('.ts'))
      .flatMap((f) => {
        const s = src[f]!;
        return [...s.matchAll(/addEventListener\(\s*'wheel'/g)].map((m) => {
          let j = m.index + m[0].indexOf('(');
          for (let d = 0; j < s.length; j++) if (s[j] === '(') d++;
          else if (s[j] === ')' && --d === 0) break;
          return { at: `${f}:${s.slice(0, m.index).split('\n').length}`, call: s.slice(m.index, j + 1) };
        });
      });
    expect(wheels.length, '휠 듣개 자리(app 3D 보기 재생 멈춤·측정 도구 안내 두기)').toBe(2);
    expect(wheels.filter((w) => !/\{[^{}]*passive: true[^{}]*\}\)$/.test(w.call)).map((w) => w.at), '막을 수 있는 휠 듣개').toEqual([]);
    expect(hits(/\b(?:deltaX|deltaY|deltaZ|deltaMode|wheelDelta)\b/, /\.ts$/), '휠 delta를 읽는 자리').toEqual([]);
    expect(hits(/'(?:Equal|Minus|NumpadAdd|NumpadSubtract|Numpad0|Digit0)'|key === '[-+=0]'/, /\.ts$/), '확대 키를 받는 자리').toEqual([]);
    expect(hits(/'(?:gesturestart|gesturechange|gestureend|touchstart|touchmove)'/, /\.ts$/), '몸짓·손가락 움직임 듣개(확대를 막을 수 있음)').toEqual([]);
  });

  it('(라) 휴대폰 두 손가락 확대: viewport가 확대를 막지 않고, touch-action: none은 패널 크기 손잡이와 걷기 조이스틱에만', () => {
    const meta = /<meta\s+name="viewport"\s+content="([^"]*)"/.exec(read('index.html'));
    expect(meta, 'index.html viewport').not.toBeNull();
    expect(meta![1]).not.toMatch(/user-scalable\s*=\s*(?:no|0)|maximum-scale|minimum-scale/i);
    const css = src['app/styles.css']!;
    const none: string[] = [];
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/touch-action\s*:\s*none/.test(m[2]!)) none.push(m[1]!.trim());
    expect(none.sort()).toEqual(['.resizer', '.walk-stick']);
    // 확대를 막는 다른 CSS(글자 크기 조정 끄기·문서 전체 touch-action)도 없다
    expect(css).not.toMatch(/text-size-adjust\s*:\s*none/);
    expect(hits(/touch-action/, /\.css$/).filter((l) => !/touch-action: none;$/.test(l))).toEqual([]);
  });
});
