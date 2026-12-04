// @vitest-environment jsdom
/**
 * 344차 (A): AltGr·Option 글자 입력 견딤 감사(NC 330·STEP 341차와 같은 주제 — 독일어(앱 다섯 언어 가운데 하나)·폴란드어·프랑스어 자판은 @·{·}·[·]·\·|·€·~를
 * AltGr로 치고, 윈도 브라우저는 AltGr를 ctrlKey + altKey로 보낸다(getModifierState('AltGraph') 참). Mac은 Option(⌥)+글자 — altKey와 그 특수 글자 key).
 * 기준: ① 윈도 AltGr 꼴·② Mac Option 꼴 글자를 글 칸(측정값 칸·구성 찾기 칸 — 이 앱의 글 칸 둘, 이름 칸·명령행 없음)에서 쳐도 앱 단축키를 부르지 않고
 * 기본 동작을 막지 않으며 칸까지 간다. ③ 3D 보기 캔버스·문서 몸·앱 설정 메뉴 초점(도구 끔·줄자 켬)에서 AltGr·Option 글자(단축키 글자 자리 O·Z·A·T·F·L·S·E·1·2·3 포함)가
 * Ctrl+글자(열기·되돌리기·모두 고르기)·한 글자 단축키(T·F·1~7·?·측정값 칸 숫자)를 부르지 않는다 — 윈도 AltGr 누름 차례(Control → AltGraph → 글자 → 뗌)가
 * 줄자 켠 동안 안내 두기(Ctrl 눌렀다 떼기)를 바꾸지 않는다. ④ 키보드 Alt 단축키 0(Mac 안내 두기는 Option 하나 누름·Alt+누르기는 포인터) — 해당 없음.
 * 판정(.runtime/r344/key-table.md): 글자를 맞추는 판정 함수가 모두 Alt가 있으면 넘겨 어김 0 — 고침 없음, 이 시험이 지킨다.
 * 표를 고정하는 범위는 좁게(topic-nc330 위험): src 듣개 줄·거르기 줄을 읽지 않고, 판정 함수 결과와 실제 앱 동작만 본다.
 */
import { afterAll, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { charKeyOutside, isViewKey, keyAction, latinKeyEvent, menuKey, onceKey } from '../../src/app/keys';
import { guideUndoKey, lockKeyOf, selectAllKey } from '../../src/app/measure';
import { vcbStartKey } from '../../src/app/vcb';
import { SkpViewerApp } from '../../src/app/app';

/** 친 글자 하나: key(만든 글자)·code(물리 키)·Shift 함께 */
interface Case {
  key: string;
  code: string;
  shift?: boolean;
}
/** ① 윈도 AltGr — 독일어 자판(topic-nc330 아홉 글자) */
const ALTGR: readonly Case[] = [
  { key: '@', code: 'KeyQ' },
  { key: '{', code: 'Digit7' },
  { key: '[', code: 'Digit8' },
  { key: ']', code: 'Digit9' },
  { key: '}', code: 'Digit0' },
  { key: '\\', code: 'Minus' },
  { key: '€', code: 'KeyE' },
  { key: '|', code: 'IntlBackslash' },
  { key: '~', code: 'BracketRight' },
];
/** ③ 윈도 AltGr — 앱 단축키 글자 자리(폴란드어 ó·ż·ą·ł·ś·ę — 라틴 글자지만 a~z가 아니라 물리 키 code로 떨어지는 판정이 있다, 독일어 ²·³ — 보기 숫자 자리) */
const ALTGR_SHORTCUT: readonly Case[] = [
  { key: 'ó', code: 'KeyO' },
  { key: 'ż', code: 'KeyZ' },
  { key: 'ą', code: 'KeyA' },
  { key: 'ł', code: 'KeyL' },
  { key: 'ś', code: 'KeyS' },
  { key: 'ę', code: 'KeyE' },
  { key: '²', code: 'Digit2' },
  { key: '³', code: 'Digit3' },
];
/** ② Mac Option — 독일어 자판 */
const OPTION: readonly Case[] = [
  { key: '@', code: 'KeyL' },
  { key: '€', code: 'KeyE' },
  { key: '[', code: 'Digit5' },
  { key: ']', code: 'Digit6' },
  { key: '|', code: 'Digit7' },
  { key: '{', code: 'Digit8' },
  { key: '}', code: 'Digit9' },
  { key: '~', code: 'KeyN' },
  { key: '\\', code: 'Digit7', shift: true },
];
/** ③④ Mac Option — 앱 단축키 글자 자리(미국 자판 — Ω는 라틴 밖 글자라 265차 latinKeyEvent가 z로 읽고 수정 키는 그대로 둔다) */
const OPTION_SHORTCUT: readonly Case[] = [
  { key: '†', code: 'KeyT' },
  { key: 'ƒ', code: 'KeyF' },
  { key: 'ø', code: 'KeyO' },
  { key: 'Ω', code: 'KeyZ' },
  { key: 'å', code: 'KeyA' },
  { key: '¡', code: 'Digit1' },
  { key: '™', code: 'Digit2' },
  { key: '¿', code: 'Slash', shift: true },
];
/** 꼴: 윈도 AltGr(ctrlKey + altKey — getModifierState('AltGraph') 참) · Mac Option(altKey) */
const FORMS = [
  { what: '윈도 AltGr', ctrl: true, state: ['AltGraph', 'Control', 'Alt'], cases: [...ALTGR, ...ALTGR_SHORTCUT] },
  { what: 'Mac Option', ctrl: false, state: ['Alt'], cases: [...OPTION, ...OPTION_SHORTCUT] },
] as const;

const init = (f: (typeof FORMS)[number], c: Case): KeyboardEventInit => ({ key: c.key, code: c.code, ctrlKey: f.ctrl, altKey: true, shiftKey: !!c.shift });

/** 키 사건을 만든다 — jsdom의 getModifierState는 AltGraph를 모르므로 그 사건의 수정 키 상태를 돌려주게 덮는다 */
function keyEvent(type: string, i: KeyboardEventInit, state: readonly string[] = []): KeyboardEvent {
  const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, ...i });
  Object.defineProperty(e, 'getModifierState', { configurable: true, value: (k: string) => state.includes(k) });
  return e;
}

/** 대상에 보낸다(창 캡처 — 앱 창 키 — 를 거쳐 대상까지) */
const press = (target: EventTarget, i: KeyboardEventInit, state: readonly string[] = [], type = 'keydown'): KeyboardEvent => {
  const e = keyEvent(type, i, state);
  target.dispatchEvent(e);
  return e;
};

describe('344차 (가) 판정 함수 — Alt가 있는 글자는 단축키가 아니다(같은 물리 키의 수정 키 없는·Ctrl만 꼴은 그대로 단축키)', () => {
  it('AltGr·Option 글자 34개: keyAction·isViewKey·onceKey·charKeyOutside·menuKey·vcbStartKey·selectAllKey·guideUndoKey 모두 넘김(앱 창 키처럼 latinKeyEvent 뒤)', () => {
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    const item = menu.appendChild(document.createElement('button'));
    const bad: string[] = [];
    for (const f of FORMS)
      for (const c of f.cases) {
        const e = latinKeyEvent(keyEvent('keydown', init(f, c), f.state));
        const k = { key: e.key, ctrl: e.ctrlKey, meta: e.metaKey, alt: e.altKey };
        const got: Record<string, unknown> = {
          keyAction: keyAction({ ...k, hasDoc: true, hasPages: true, measureMode: true }),
          isViewKey: isViewKey(k),
          onceKey: onceKey(e),
          charKeyOutside: charKeyOutside(e, null),
          menuKey: menuKey(item, e.key, e.ctrlKey || e.metaKey || e.altKey),
          vcbStartKey: vcbStartKey(e),
          selectAllKey: selectAllKey(e, 'Control'),
          guideUndoKey: guideUndoKey(e),
        };
        for (const [n, v] of Object.entries(got)) if (v !== null && v !== false) bad.push(`${f.what} ${c.key}(${c.code}): ${n} → ${JSON.stringify(v)}`);
      }
    expect(bad, bad.join('\n')).toEqual([]);
    // 헛돌지 않게 — 같은 판정이 수정 키 없는·Ctrl만 꼴은 받는다. 특히 code로 떨어지는 셋(라틴 글자지만 a~z가 아닌 ą·ż·ł)은 Alt 거르기가 막는 것
    expect([
      keyAction({ key: 't', hasDoc: true })?.kind,
      keyAction({ key: 'o', ctrl: true })?.kind,
      keyAction({ key: '?' })?.kind,
      isViewKey({ key: '2' }),
      vcbStartKey({ key: '2', ctrlKey: false, metaKey: false, altKey: false }),
      selectAllKey({ key: 'ą', code: 'KeyA', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }),
      guideUndoKey({ key: 'ż', code: 'KeyZ', ctrlKey: true, metaKey: false, altKey: false, shiftKey: false }),
      lockKeyOf({ key: 'ł', code: 'KeyL' }),
      latinKeyEvent(keyEvent('keydown', { key: 'Ω', code: 'KeyZ', altKey: true })).key,
    ]).toEqual(['tape', 'open', 'help', true, true, 'all', 'undo', 'l', 'z']);
  });
});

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
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; dispose(): void } & Record<string, unknown>) | null;
  measureTool: ({ mode: string | null; guideMode: boolean; setGuideMode(on: boolean): void; dispose(): void } & Record<string, unknown>) | null;
  menu: HTMLElement | null;
  shortcutsClose: (() => void) | null;
  vcb: { input: HTMLInputElement; shown: boolean; editing: boolean; begin(first?: string): void };
  els: { themeBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(구성 나무 포함) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const timerSpies: MockInstance[] = [];
let a: Inner;

/** 앱 창 키(app.ts onKey)가 부르는 할 일 — 열기·안내·취소·격자·장면 넘기기·줄자·걷기·측정 끄기·고른 것 지우기·넓힌 시야 되돌리기 */
const APP_ACTS = ['openShortcuts', 'chooseFile', 'cancelOpen', 'toggleGrid', 'stepPage', 'toggleMeasure', 'setWalk', 'setMeasureMode', 'applySelection', 'unwidenScene'];
/** 측정 도구 키 — 안내 되돌리기·다시 하기·모두 고르기·모두 풀기·안내 두기·고른 안내 지우기 */
const TOOL_ACTS = ['undo', 'redo', 'selectAllGuides', 'selectNone', 'setGuideMode', 'deleteSelectedGuide'];

/** 키 하나 동안 불린 할 일(이름)을 지켜본다: 앱·측정값 칸 열기·측정 도구·코어(전체 보기·표준 뷰, 코어 키가 받음 = handleKey true) */
function watcher(): { called(): string[]; clear(): void; restore(): void } {
  type Host = Record<string, (...args: unknown[]) => unknown>;
  const spies: [string, MockInstance][] = [];
  const on = (host: object, who: string, names: readonly string[]): void => {
    for (const n of names) spies.push([`${who}.${n}`, vi.spyOn(host as Host, n)]);
  };
  on(a, 'app', APP_ACTS);
  on(a.vcb, 'vcb', ['begin']);
  on(a.measureTool!, 'tool', TOOL_ACTS);
  on(a.viewer!, 'viewer', ['fit', 'setView']);
  const key = vi.spyOn(a.viewer! as unknown as Host, 'handleKey');
  return {
    called: () => [
      ...spies.filter(([, s]) => s.mock.calls.length > 0).map(([n]) => n),
      ...(key.mock.results.some((r) => r.type === 'return' && r.value === true) ? ['viewer.handleKey(받음)'] : []),
    ],
    clear: () => {
      for (const [, s] of spies) s.mockClear();
      key.mockClear();
    },
    restore: () => {
      for (const [, s] of spies) s.mockRestore();
      key.mockRestore();
    },
  };
}

/** 패널 탭을 누른다 */
async function tab(k: string): Promise<void> {
  const b = document.querySelector<HTMLButtonElement>(`#ptab-${k}`);
  expect(b, `패널 「${k}」 탭`).toBeTruthy();
  b!.click();
  await settle();
}

/**
 * 초점 자리 하나에서 두 꼴 34글자를 친다: 불린 할 일·기본 동작 막음·대상까지 갔는지·초점·줄자·안내 두기·안내 상자·메뉴가 그대로인지.
 * 어긴 것은 「자리 · 꼴 글자(code) · 까닭」으로 모은다
 */
function typeAll(where: string, target: HTMLElement, extra: () => unknown = () => null): string[] {
  const bad: string[] = [];
  const t = a.measureTool!;
  const before = (): unknown[] => [document.activeElement, t.mode, t.guideMode, a.shortcutsClose, a.menu, extra()];
  const w = watcher();
  let reached = 0;
  const hear = (): void => void reached++;
  target.addEventListener('keydown', hear);
  try {
    for (const f of FORMS)
      for (const c of f.cases) {
        const was = before();
        w.clear();
        reached = 0;
        const e = press(target, init(f, c), f.state);
        const why = [
          ...w.called(),
          ...(e.defaultPrevented ? ['기본 동작 막음'] : []),
          ...(reached !== 1 ? [`대상까지 감 ${reached}`] : []),
          ...before()
            .map((v, i) => (v === was[i] ? '' : ['초점', '측정 도구', '안내 두기', '바로 가기 안내', '메뉴', '칸 값'][i]! + ' 바뀜'))
            .filter(Boolean),
        ];
        if (why.length) bad.push(`${where} · ${f.what} ${c.key}(${c.code}${c.shift ? '+Shift' : ''}): ${why.join(', ')}`);
      }
  } finally {
    target.removeEventListener('keydown', hear);
    w.restore();
  }
  return bad;
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 앱 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) timerSpies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·속성 사전 칸·그림 저장)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: false, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
  for (const s of timerSpies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

describe('344차 (나) 실제 앱', { timeout: 30_000 }, () => {
  it('①② 글 칸 둘(측정값 칸·구성 찾기 칸): 윈도 AltGr·Mac Option 글자 34개가 앱 단축키를 부르지 않고 막지 않으며 칸까지 간다', async () => {
    const bad: string[] = [];
    // 측정값 칸: 줄자를 켜면 보이고, 넣기 시작하면 칸에 초점(넣는 중 그대로)
    a.toggleMeasure(true);
    await settle();
    expect(a.vcb.shown, '줄자를 켜면 측정값 칸').toBe(true);
    const vcb = a.vcb.input;
    a.vcb.begin('');
    expect(document.activeElement, '측정값 칸에 초점').toBe(vcb);
    bad.push(...typeAll('측정값 칸', vcb, () => `${vcb.value}|${a.vcb.editing}`));
    press(vcb, { key: 'Escape', code: 'Escape' });
    a.toggleMeasure(false);
    await settle();
    // 구성 찾기 칸
    await tab('outline');
    const find = document.querySelector<HTMLInputElement>('#outline-search');
    expect(find, '구성 찾기 칸').toBeTruthy();
    find!.focus();
    expect(document.activeElement, '찾기 칸에 초점').toBe(find);
    bad.push(...typeAll('구성 찾기 칸', find!, () => `${find!.value}|${a.doc!.outlineQuery}`));
    expect(bad, bad.join('\n')).toEqual([]);
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('③ 3D 보기 캔버스·문서 몸·앱 설정 메뉴 초점(도구 끔·줄자 켬): AltGr·Option 글자가 Ctrl+글자·한 글자 단축키를 부르지 않는다', async () => {
    const bad: string[] = [];
    const cv = a.viewer!.canvas;
    cv.focus();
    // 헛돌지 않게 — 같은 자리 수정 키 없는 T(줄자)는 지켜보는 할 일에 잡힌다(다시 눌러 끔)
    const w = watcher();
    try {
      press(cv, { key: 't', code: 'KeyT' });
      expect(w.called(), '견줌: T → 줄자').toEqual(expect.arrayContaining(['app.toggleMeasure']));
      expect(a.measureTool!.mode).toBe('tape');
    } finally {
      w.restore();
      a.toggleMeasure(false);
    }
    bad.push(...typeAll('3D 보기(도구 끔)', cv));
    (document.activeElement as HTMLElement | null)?.blur();
    bad.push(...typeAll('문서 몸(도구 끔)', document.body));
    a.toggleMeasure(true);
    await settle();
    expect(a.measureTool!.mode, '줄자 켬').toBe('tape');
    cv.focus();
    bad.push(...typeAll('3D 보기(줄자 켬)', cv));
    a.toggleMeasure(false);
    await settle();
    // 앱 설정 메뉴(role=menu — 164차 menuKey: 수정 키가 있는 글자는 메뉴 몫이 아니어도 앱 단축키가 되지 않는다)
    a.els.themeBtn.click();
    const menu = a.menu;
    expect(menu, '앱 설정 메뉴').not.toBeNull();
    bad.push(...typeAll('앱 설정 메뉴', document.activeElement as HTMLElement));
    press(document.activeElement!, { key: 'Escape', code: 'Escape' });
    expect(a.menu, '메뉴 닫음').toBeNull();
    expect(bad, bad.join('\n')).toEqual([]);
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('③ 줄자 켠 동안 윈도 AltGr 누름 차례(Control → AltGraph → 글자 → 뗌)·AltGr만 눌렀다 떼기는 안내 두기(Ctrl 눌렀다 떼기)를 바꾸지 않는다', async () => {
    a.toggleMeasure(true);
    await settle();
    const t = a.measureTool!;
    const cv = a.viewer!.canvas;
    cv.focus();
    const g0 = t.guideMode;
    const WIN = ['AltGraph', 'Control', 'Alt'];
    try {
      // 헛돌지 않게 — Ctrl만 눌렀다 떼면 안내 두기가 바뀐다(두 번이면 제자리)
      press(cv, { key: 'Control', code: 'ControlLeft', ctrlKey: true }, ['Control']);
      press(cv, { key: 'Control', code: 'ControlLeft' }, [], 'keyup');
      expect(t.guideMode, 'Ctrl 눌렀다 떼기 → 안내 두기 바뀜').toBe(!g0);
      press(cv, { key: 'Control', code: 'ControlLeft', ctrlKey: true }, ['Control']);
      press(cv, { key: 'Control', code: 'ControlLeft' }, [], 'keyup');
      expect(t.guideMode, '한 번 더 → 제자리').toBe(g0);
      // Chrome 윈도의 AltGr 차례: Control 누름 → AltGraph 누름 → 글자 → 글자 뗌 → AltGraph 뗌 → Control 뗌
      const seq = (c: Case | null): void => {
        press(cv, { key: 'Control', code: 'ControlLeft', ctrlKey: true }, ['Control']);
        press(cv, { key: 'AltGraph', code: 'AltRight', ctrlKey: true, altKey: true }, WIN);
        if (c) {
          press(cv, { key: c.key, code: c.code, ctrlKey: true, altKey: true }, WIN);
          press(cv, { key: c.key, code: c.code, ctrlKey: true, altKey: true }, WIN, 'keyup');
        }
        press(cv, { key: 'AltGraph', code: 'AltRight', ctrlKey: true }, ['Control'], 'keyup');
        press(cv, { key: 'Control', code: 'ControlLeft' }, [], 'keyup');
      };
      const bad: string[] = [];
      for (const c of [null, ...ALTGR, ...ALTGR_SHORTCUT]) {
        seq(c);
        if (t.guideMode !== g0) {
          bad.push(c ? `AltGr+${c.code} ${c.key}` : 'AltGr만');
          t.setGuideMode?.(g0);
        }
      }
      expect(bad, `안내 두기가 바뀜: ${bad.join(', ')}`).toEqual([]);
      expect(t.mode, '줄자 그대로').toBe('tape');
    } finally {
      a.toggleMeasure(false);
    }
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
