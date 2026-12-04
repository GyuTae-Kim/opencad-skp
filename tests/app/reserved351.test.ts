// @vitest-environment jsdom
/**
 * 351차 (A): 브라우저·OS 예약 단축키 충돌 감사(NC 337·STEP 348·DWG 459차와 같은 주제 — topic-nc337).
 * ① 브라우저·OS가 예약해 페이지가 가로챌 수 없는 키(확실: Ctrl/⌘+W·T·N·Q, Ctrl+Tab·Ctrl+Shift+Tab, Ctrl+Shift+N·T·W, Ctrl+PgUp·PgDn, Alt+F4, ⌘+H·M·`)를
 *    도움말이 적었는지 — 앱 단축키 표(SHORTCUTS)에 Ctrl+T(모두 풀기 — SketchUp 키) 하나뿐이고 그 줄 글이 「브라우저가 그 키를 먼저 쓰면 Esc」라 둔다(정적 고정).
 *    jsdom은 브라우저 예약을 흉내 내지 못하므로 ①은 표로만.
 * ② 브라우저 기본 기능 키(찾기·저장·인쇄·북마크 관리자·확대·주소 막대·책갈피·새로 고침·캐럿 탐색·전체 화면·개발 도구·뒤로·앞으로·복사·붙이기·잘라내기)를
 *    도움말에 없는 수식 조합으로 막는지 — 실제 앱(jsdom, 예제 모형)에 키를 보내 기본 동작 막음·앱 일을 본다. 고친 것:
 *    (1) keyAction이 Shift+Ctrl/⌘+O도 열기로 받아 Chrome·Edge Ctrl+Shift+O 북마크 관리자·Firefox Ctrl/⌘+Shift+O 북마크 라이브러리를 막았다(NC 337 꼴) —
 *        Shift+F7(Firefox 스타일 편집기)도 격자로 먹었다. 열기·격자는 Shift 없이만(Caps Lock의 O는 그대로 열기).
 *    (2) 구성 나무 줄(펼치기·접기)·나무 이동(←로 부모)·패널 가르개(화살표·Home·End)가 Alt·⌘·Ctrl과 함께인 키도 받아 Alt+←/→·⌘+←/→(뒤로·앞으로)·Alt+Home을 막았다.
 *    입력 칸(측정값 칸·구성 찾기 칸)의 편집 키(Ctrl/⌘+C·V·X·A·Z·Y·Shift+Z 등)는 앱 일(안내 되돌리기·모두 고르기)이 할 것이 있어도 칸 몫(고치기 전에도 그대로).
 * ③ 수식 키 표시: 도움말의 Ctrl 꼴·⌘ 꼴(안내 두기 Ctrl·Option) 짝(정적).
 * ④ 화면 낭독기 수식 조합: (3) 안내 두기 「그 키만 눌렀다 떼기」가 다른 명령 수정 키를 쥔 채 누른 탭도 받아, Mac VoiceOver VO 키(Ctrl+Option — 낭독기가 글자 키를
 *    가져가 페이지에는 수정 키만 온다)·Windows Alt 먼저 Ctrl(NVDA Ctrl+Alt 명령)·Win+Ctrl(가상 데스크톱) 뒤 떼면 안내 두기가 바뀌었다.
 * 판정 표: .runtime/r351/reserved-table.md. 파일 끝에 이 파일이 건 시계를 모두 끄고(공용 규칙 18번 — 19번 공용 설정과 함께) 가짜를 되돌린다.
 */
import { afterAll, beforeAll, describe, expect, it, vi, type MockInstance } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { keyAction, type KeyInput } from '../../src/app/keys';
import { SHORTCUTS } from '../../src/app/shortcuts';
import { SkpViewerApp } from '../../src/app/app';

/** 확실한 예약 키(topic-nc337 ① — 데스크톱 브라우저·OS가 먼저 가져가 페이지가 막을 수 없다) */
const CERTAIN = ['Ctrl+W', 'Ctrl+T', 'Ctrl+N', 'Ctrl+Q', '⌘+W', '⌘+T', '⌘+N', '⌘+Q', 'Ctrl+Tab', 'Ctrl+Shift+Tab', 'Ctrl+Shift+N', 'Ctrl+Shift+T', 'Ctrl+Shift+W', 'Ctrl+PageUp', 'Ctrl+PageDown', 'Alt+F4', '⌘+H', '⌘+M', '⌘+`'];
/** 둔 것: 예약 키 → 그 줄 글에 있어야 할 대안 키 */
const KEPT: Record<string, string> = { 'Ctrl+T': 'Esc' };

describe('351차 (가) 표·판정 함수', () => {
  it('① 앱 단축키 표의 확실한 예약 키는 Ctrl+T 하나(줄 글에 Esc 대안) · ③ Ctrl 꼴 줄마다 ⌘ 꼴, Ctrl 칩 줄마다 Option 칩', () => {
    const rows = SHORTCUTS.flatMap((g) => g.items);
    const hit = rows.flatMap((r) => r.keys.filter((k) => CERTAIN.includes(k)).map((k) => ({ k, label: r.label })));
    expect(hit.map((x) => x.k)).toEqual(Object.keys(KEPT));
    for (const x of hit) expect(x.label, `${x.k} 줄 글의 대안`).toContain(KEPT[x.k]);
    const has = (r: (typeof rows)[number], p: string): boolean => r.keys.some((k) => k.startsWith(p));
    const unpaired = rows.filter((r) => has(r, 'Ctrl+') !== has(r, '⌘+') || r.keys.includes('Ctrl') !== r.keys.includes('Option')).map((r) => r.keys.join(' '));
    expect(unpaired, 'Ctrl 꼴만·⌘ 꼴만인 줄').toEqual([]);
    expect(rows.filter((r) => has(r, 'Ctrl+')).length, 'Ctrl/⌘ 조합 줄(열기·모두 고르기·모두 풀기·되돌리기·다시 하기)').toBe(5);
  });

  it('(1) keyAction: 열기는 Ctrl/⌘+O(Caps Lock의 O 포함)만 — Shift가 함께면 브라우저 몫(북마크 관리자), 격자 F7도 Shift 없이만', () => {
    const k = (key: string, o: Partial<KeyInput> = {}): string | null => keyAction({ key, hasDoc: true, ...o })?.kind ?? null;
    expect([
      k('o', { ctrl: true }),
      k('O', { ctrl: true }),
      k('o', { meta: true }),
      k('O', { meta: true }),
      k('O', { ctrl: true, shift: true }),
      k('o', { ctrl: true, shift: true }),
      k('O', { meta: true, shift: true }),
      k('O', { ctrl: true, shift: true, hasDoc: false }),
      k('F7'),
      k('F7', { shift: true }),
      k('F7', { ctrl: true }),
    ]).toEqual(['open', 'open', 'open', 'open', null, null, null, null, 'grid', 'viewer', null]);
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
  vcb: { input: HTMLInputElement; shown: boolean; begin(first?: string): void };
  els: { resizer: HTMLElement };
  narrow: boolean;
  layout: { panelWidth?: number; sheet?: number };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
}
const inner = (o: object): Record<string, unknown> => o as unknown as Record<string, unknown>;

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(구성 나무 포함) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const timerSpies: MockInstance[] = [];
let a: Inner;

/** 대상에 키 사건을 보낸다(창 캡처 — 앱 창 키 — 를 거쳐 대상까지) */
const press = (target: EventTarget, init: KeyboardEventInit, type = 'keydown'): KeyboardEvent => {
  const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
};

/** 앱 창 키(app.ts onKey)가 부르는 할 일 — 열기·안내·취소·격자·장면 넘기기·줄자·걷기·측정 끄기·고른 것 지우기·넓힌 시야 되돌리기 */
const APP_ACTS = ['openShortcuts', 'chooseFile', 'cancelOpen', 'toggleGrid', 'stepPage', 'toggleMeasure', 'setWalk', 'setMeasureMode', 'applySelection', 'unwidenScene'];
/** 측정 도구 키 — 안내 되돌리기·다시 하기·모두 고르기·모두 풀기·안내 두기·고른 안내 지우기 */
const TOOL_ACTS = ['undo', 'redo', 'selectAllGuides', 'selectNone', 'setGuideMode', 'deleteSelectedGuide'];

/** 키 하나 동안 불린 할 일(이름)을 지켜본다(열기 상자는 열지 않는다): 앱·측정 도구·코어(전체 보기·표준 뷰, 코어 키가 받음 = handleKey true) */
function watcher(): { called(): string[]; clear(): void; restore(): void } {
  type Host = Record<string, (...args: unknown[]) => unknown>;
  const spies: [string, MockInstance][] = [];
  const on = (host: object, who: string, names: readonly string[]): void => {
    for (const n of names) {
      const s = vi.spyOn(host as Host, n);
      if (n === 'chooseFile') s.mockImplementation(() => undefined);
      spies.push([`${who}.${n}`, s]);
    }
  };
  on(a, 'app', APP_ACTS);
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

/** 키 이름과 사건 꼴 */
interface Key {
  name: string;
  init: KeyboardEventInit;
}
const CTRL = { ctrlKey: true };
const CMD = { metaKey: true };
const ALT = { altKey: true };
const SH = { shiftKey: true };
const key = (name: string, k: string, code: string, mods: KeyboardEventInit = {}): Key => ({ name, init: { key: k, code, ...mods } });

/** ② 브라우저 기능 키(Ctrl·⌘ 두 꼴) — 앱 도움말에 없는 조합 */
const BROWSER: readonly Key[] = [
  ...([
    ['Ctrl', CTRL],
    ['⌘', CMD],
  ] as const).flatMap(([p, m]) => [
    key(`${p}+F 찾기`, 'f', 'KeyF', m),
    key(`${p}+G 다음 찾기`, 'g', 'KeyG', m),
    key(`${p}+Shift+G 앞 찾기`, 'G', 'KeyG', { ...m, ...SH }),
    key(`${p}+S 저장`, 's', 'KeyS', m),
    key(`${p}+P 인쇄`, 'p', 'KeyP', m),
    key(`${p}+Shift+O 북마크 관리자`, 'O', 'KeyO', { ...m, ...SH }),
    key(`${p}+Shift+o 북마크 관리자(소문자 key)`, 'o', 'KeyO', { ...m, ...SH }),
    key(`${p}+= 확대`, '=', 'Equal', m),
    key(`${p}+- 축소`, '-', 'Minus', m),
    key(`${p}+0 원래 크기`, '0', 'Digit0', m),
    key(`${p}+L 주소 막대`, 'l', 'KeyL', m),
    key(`${p}+D 책갈피`, 'd', 'KeyD', m),
    key(`${p}+R 새로 고침`, 'r', 'KeyR', m),
    key(`${p}+C 복사`, 'c', 'KeyC', m),
    key(`${p}+V 붙이기`, 'v', 'KeyV', m),
    key(`${p}+X 잘라내기`, 'x', 'KeyX', m),
  ]),
  key('⌘+Y 방문 기록(Mac)', 'y', 'KeyY', CMD),
  key('⌘+[ 뒤로', '[', 'BracketLeft', CMD),
  key('⌘+] 앞으로', ']', 'BracketRight', CMD),
  key('⌘+← 뒤로', 'ArrowLeft', 'ArrowLeft', CMD),
  key('⌘+→ 앞으로', 'ArrowRight', 'ArrowRight', CMD),
  key('Alt+← 뒤로', 'ArrowLeft', 'ArrowLeft', ALT),
  key('Alt+→ 앞으로', 'ArrowRight', 'ArrowRight', ALT),
  key('Alt+Home 첫 페이지', 'Home', 'Home', ALT),
  key('Ctrl+Shift+I 개발 도구', 'I', 'KeyI', { ...CTRL, ...SH }),
  key('F5 새로 고침', 'F5', 'F5'),
  key('Shift+F7 스타일 편집기(Firefox)', 'F7', 'F7', SH),
  key('F11 전체 화면', 'F11', 'F11'),
  key('F12 개발 도구', 'F12', 'F12'),
];

/** 측정 도구 일 넷(안내 되돌리기·다시 하기·모두 고르기·모두 풀기)이 할 것이 있다고 답하게 한다(지켜보는 흉내 위에 — 지켜보기를 거두면 함께 돌아온다) */
const armTool = (): void => {
  const t = a.measureTool! as unknown as Record<string, (...args: unknown[]) => unknown>;
  for (const n of ['undo', 'redo', 'selectAllGuides', 'selectNone']) vi.mocked(t[n]!).mockReturnValue(true);
};

/** 초점 자리 하나에서 키 목록을 보낸다: 기본 동작을 막거나 앱 일을 부른 키를 「자리 · 키: 까닭」으로 모은다. armed면 측정 도구 일이 할 것이 있다고 답한다 */
function sendAll(where: string, target: HTMLElement, keys: readonly Key[], armed = false): string[] {
  const bad: string[] = [];
  const w = watcher();
  if (armed) armTool();
  try {
    for (const k of keys) {
      w.clear();
      const e = press(target, k.init);
      const why = [...w.called(), ...(e.defaultPrevented ? ['기본 동작 막음'] : [])];
      if (why.length) bad.push(`${where} · ${k.name}: ${why.join(', ')}`);
    }
  } finally {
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

describe('351차 (나) 실제 앱', { timeout: 30_000 }, () => {
  it('② 브라우저 기능 키(도움말에 없는 조합) — 3D 보기·문서 몸(도구 끔)·3D 보기(줄자 켬)에서 막지 않고 앱 일을 부르지 않는다', async () => {
    const bad: string[] = [];
    const cv = a.viewer!.canvas;
    cv.focus();
    bad.push(...sendAll('3D 보기(도구 끔)', cv, BROWSER));
    (document.activeElement as HTMLElement | null)?.blur();
    bad.push(...sendAll('문서 몸(도구 끔)', document.body, BROWSER));
    a.toggleMeasure(true);
    await settle();
    expect(a.measureTool!.mode, '줄자 켬').toBe('tape');
    cv.focus();
    bad.push(...sendAll('3D 보기(줄자 켬)', cv, BROWSER));
    a.toggleMeasure(false);
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('② 도움말에 있는 앱 뜻은 그대로: Ctrl/⌘+O 열기·F7 격자(막음), Ctrl/⌘+A·Z·Y·Shift+Z·Ctrl+T는 할 것이 있을 때만 막고 없으면 브라우저 몫', async () => {
    const cv = a.viewer!.canvas;
    cv.focus();
    const w = watcher();
    const seen: string[] = [];
    try {
      const doc: readonly [string, Key, string][] = [
        ['Ctrl+O', key('', 'o', 'KeyO', CTRL), 'app.chooseFile'],
        ['⌘+O', key('', 'o', 'KeyO', CMD), 'app.chooseFile'],
        ['Caps Lock Ctrl+O', key('', 'O', 'KeyO', CTRL), 'app.chooseFile'],
        ['F7', key('', 'F7', 'F7'), 'app.toggleGrid'],
        ['F7(되돌림)', key('', 'F7', 'F7'), 'app.toggleGrid'],
      ];
      for (const [n, k, act] of doc) {
        w.clear();
        const e = press(cv, k.init);
        seen.push(`${n}: ${e.defaultPrevented ? '막음' : '안 막음'} ${w.called().includes(act) ? act : '-'}`);
      }
      const edit: readonly [string, Key, string][] = [
        ['Ctrl+A', key('', 'a', 'KeyA', CTRL), 'tool.selectAllGuides'],
        ['⌘+A', key('', 'a', 'KeyA', CMD), '-'],
        ['Ctrl+T', key('', 't', 'KeyT', CTRL), 'tool.selectNone'],
        ['Ctrl+Z', key('', 'z', 'KeyZ', CTRL), 'tool.undo'],
        ['⌘+Z', key('', 'z', 'KeyZ', CMD), 'tool.undo'],
        ['Ctrl+Y', key('', 'y', 'KeyY', CTRL), 'tool.redo'],
        ['Ctrl+Shift+Z', key('', 'Z', 'KeyZ', { ...CTRL, ...SH }), 'tool.redo'],
      ];
      // 할 것이 없음(예제 모형 — 안내 없음·되돌릴 것 없음): 막지 않는다(브라우저 몫)
      for (const [n, k] of edit) {
        w.clear();
        const e = press(cv, k.init);
        seen.push(`없음 ${n}: ${e.defaultPrevented ? '막음' : '안 막음'}`);
      }
      // 할 것이 있음(측정 도구 일이 true): 그 판의 키만 앱 일(Windows·Linux 판 — ⌘+A는 Mac 키라 브라우저 몫)
      armTool();
      for (const [n, k, act] of edit) {
        w.clear();
        const e = press(cv, k.init);
        seen.push(`있음 ${n}: ${e.defaultPrevented ? '막음' : '안 막음'} ${act === '-' ? '-' : w.called().includes(act) ? act : '부르지 않음'}`);
      }
    } finally {
      w.restore();
    }
    expect(seen).toEqual([
      'Ctrl+O: 막음 app.chooseFile',
      '⌘+O: 막음 app.chooseFile',
      'Caps Lock Ctrl+O: 막음 app.chooseFile',
      'F7: 막음 app.toggleGrid',
      'F7(되돌림): 막음 app.toggleGrid',
      '없음 Ctrl+A: 안 막음',
      '없음 ⌘+A: 안 막음',
      '없음 Ctrl+T: 안 막음',
      '없음 Ctrl+Z: 안 막음',
      '없음 ⌘+Z: 안 막음',
      '없음 Ctrl+Y: 안 막음',
      '없음 Ctrl+Shift+Z: 안 막음',
      '있음 Ctrl+A: 막음 tool.selectAllGuides',
      '있음 ⌘+A: 안 막음 -',
      '있음 Ctrl+T: 막음 tool.selectNone',
      '있음 Ctrl+Z: 막음 tool.undo',
      '있음 ⌘+Z: 막음 tool.undo',
      '있음 Ctrl+Y: 막음 tool.redo',
      '있음 Ctrl+Shift+Z: 막음 tool.redo',
    ]);
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('입력 칸(측정값 칸·구성 찾기 칸): 편집 키는 앱 일(안내 되돌리기·모두 고르기 — 할 것이 있게 둠)이 받지 않고 막지 않으며 칸까지 간다', async () => {
    const EDIT: Key[] = [
      ...([
        ['Ctrl', CTRL],
        ['⌘', CMD],
      ] as const).flatMap(([p, m]) => [
        key(`${p}+C`, 'c', 'KeyC', m),
        key(`${p}+V`, 'v', 'KeyV', m),
        key(`${p}+X`, 'x', 'KeyX', m),
        key(`${p}+A`, 'a', 'KeyA', m),
        key(`${p}+Z`, 'z', 'KeyZ', m),
        key(`${p}+Shift+Z`, 'Z', 'KeyZ', { ...m, ...SH }),
        key(`${p}+←`, 'ArrowLeft', 'ArrowLeft', m),
        key(`${p}+Backspace`, 'Backspace', 'Backspace', m),
      ]),
      key('Ctrl+Y', 'y', 'KeyY', CTRL),
      key('Ctrl+T', 't', 'KeyT', CTRL),
      key('Shift+Home', 'Home', 'Home', SH),
      key('Alt+←', 'ArrowLeft', 'ArrowLeft', ALT),
    ];
    const typeIn = (where: string, field: HTMLInputElement): string[] => {
      let reached = 0;
      const hear = (): void => void reached++;
      field.addEventListener('keydown', hear);
      const bad: string[] = [];
      try {
        bad.push(...sendAll(where, field, EDIT, true));
        if (reached !== EDIT.length) bad.push(`${where}: 칸까지 간 키 ${reached}/${EDIT.length}`);
        if (document.activeElement !== field) bad.push(`${where}: 초점이 칸을 떠남`);
      } finally {
        field.removeEventListener('keydown', hear);
      }
      return bad;
    };
    const bad: string[] = [];
    a.toggleMeasure(true);
    await settle();
    expect(a.vcb.shown, '줄자를 켜면 측정값 칸').toBe(true);
    a.vcb.begin('');
    expect(document.activeElement, '측정값 칸에 초점').toBe(a.vcb.input);
    bad.push(...typeIn('측정값 칸', a.vcb.input));
    press(a.vcb.input, { key: 'Escape', code: 'Escape' });
    a.toggleMeasure(false);
    await settle();
    await tab('outline');
    const find = document.querySelector<HTMLInputElement>('#outline-search');
    expect(find, '구성 찾기 칸').toBeTruthy();
    find!.focus();
    bad.push(...typeIn('구성 찾기 칸', find!));
    find!.blur();
    expect(bad, bad.join('\n')).toEqual([]);
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(2) 구성 나무 줄·나무 이동·패널 가르개: Alt·⌘·Ctrl과 함께인 화살표·Home·End(뒤로·앞으로·첫 페이지)는 브라우저 몫 — 수정 키 없는 키는 그대로', async () => {
    const bad: string[] = [];
    const MODS = [
      ['Alt', ALT],
      ['⌘', CMD],
      ['Ctrl', CTRL],
    ] as const;
    await tab('outline');
    const row = (n: string): HTMLElement => document.querySelector<HTMLElement>(`[role="treeitem"][data-node="${n}"]`)!;
    const parent = document.querySelector<HTMLElement>('[role="tree"] [role="treeitem"][aria-expanded="false"]');
    expect(parent, '접힌 그룹·컴포넌트 줄').toBeTruthy();
    const n = parent!.dataset.node!;
    row(n).focus();
    for (const [p, m] of MODS) {
      const e = press(row(n), { key: 'ArrowRight', code: 'ArrowRight', ...m });
      await settle();
      if (e.defaultPrevented || row(n).getAttribute('aria-expanded') !== 'false') bad.push(`접힌 줄 ${p}+→: 막음 ${e.defaultPrevented}·펼침 ${row(n).getAttribute('aria-expanded')}`);
    }
    // 대조: 수정 키 없는 →는 펼친다
    const open = press(row(n), { key: 'ArrowRight', code: 'ArrowRight' });
    await settle();
    expect([open.defaultPrevented, row(n).getAttribute('aria-expanded')], '→ 펼침(대조)').toEqual([true, 'true']);
    row(n).focus();
    for (const [p, m] of MODS) {
      const e = press(row(n), { key: 'ArrowLeft', code: 'ArrowLeft', ...m });
      await settle();
      if (e.defaultPrevented || row(n).getAttribute('aria-expanded') !== 'true') bad.push(`펼친 줄 ${p}+←: 막음 ${e.defaultPrevented}·펼침 ${row(n).getAttribute('aria-expanded')}`);
    }
    // 펼친 줄의 첫 아이(한 단계 아래): 수정 키와 함께인 ←는 부모로 옮기지 않는다
    const items = [...document.querySelectorAll<HTMLElement>('[role="tree"] [role="treeitem"]')];
    const child = items[items.indexOf(row(n)) + 1]!;
    expect(Number(child.getAttribute('aria-level')), '첫 아이 단계').toBe(Number(row(n).getAttribute('aria-level')) + 1);
    child.focus();
    for (const [p, m] of MODS) {
      const e = press(child, { key: 'ArrowLeft', code: 'ArrowLeft', ...m });
      if (e.defaultPrevented || document.activeElement !== child) bad.push(`아이 줄 ${p}+←: 막음 ${e.defaultPrevented}·초점 옮김 ${document.activeElement !== child}`);
      child.focus();
    }
    // 대조: 수정 키 없는 ←는 부모로, 부모에서 한 번 더 ←는 접는다
    press(child, { key: 'ArrowLeft', code: 'ArrowLeft' });
    expect(document.activeElement, '← 부모로(대조)').toBe(row(n));
    press(row(n), { key: 'ArrowLeft', code: 'ArrowLeft' });
    await settle();
    expect(row(n).getAttribute('aria-expanded'), '← 접음(대조)').toBe('false');

    // 패널 가르개(넓은 화면은 ←→, 좁은 화면은 ↑↓)
    const rz = a.els.resizer;
    rz.focus();
    const [less, more] = a.narrow ? ['ArrowDown', 'ArrowUp'] : ['ArrowLeft', 'ArrowRight'];
    const { panelWidth: w0, sheet: h0 } = a.layout;
    const size = (): string => `${a.layout.panelWidth}/${a.layout.sheet}`;
    const s0 = size();
    for (const [p, m] of MODS)
      for (const k of [less, more, 'Home', 'End']) {
        const e = press(rz, { key: k, code: k, ...m });
        if (e.defaultPrevented || size() !== s0) bad.push(`가르개 ${p}+${k}: 막음 ${e.defaultPrevented}·크기 ${size()}(전 ${s0})`);
      }
    // 대조: 수정 키 없는 화살표는 가르개가 받는다(크기는 되돌려 둔다)
    const moved = press(rz, { key: less, code: less });
    expect(moved.defaultPrevented, `가르개 ${less}(대조)`).toBe(true);
    if (w0 === undefined) delete a.layout.panelWidth;
    else a.layout.panelWidth = w0;
    if (h0 === undefined) delete a.layout.sheet;
    else a.layout.sheet = h0;
    expect(bad, bad.join('\n')).toEqual([]);
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('④(3) 안내 두기(그 키만 눌렀다 떼기): 다른 명령 수정 키를 쥔 채 누른 탭 — Mac VoiceOver Ctrl+Option·⌘+Option, Windows Alt+Ctrl·Win+Ctrl — 은 바꾸지 않는다', async () => {
    a.toggleMeasure(true);
    await settle();
    const t = a.measureTool!;
    const cv = a.viewer!.canvas;
    cv.focus();
    const g0 = t.guideMode;
    const seen: string[] = [];
    /** 판 흉내(shortcuts310 꼴): 앱 guideKey(창 keyup 판정)·측정 도구 opts.guideKey를 그 판 값으로 */
    const platform = (mac: boolean): (() => void) => {
      const opts = inner(t).opts as { guideKey?: string };
      const was = [inner(a).guideKey, opts.guideKey];
      inner(a).guideKey = mac ? 'Alt' : 'Control';
      opts.guideKey = mac ? 'Alt' : 'Control';
      return () => {
        inner(a).guideKey = was[0];
        opts.guideKey = was[1] as string | undefined;
      };
    };
    /** 누름 차례: held 수정 키를 누른 채 안내 두기 키를 눌렀다 떼고, held를 뗀다. 안내 두기가 바뀌었는지 */
    const tap = (gk: 'Control' | 'Alt', held: ('Control' | 'Alt' | 'Meta')[]): boolean => {
      const g = t.guideMode;
      const flag = (k: string): KeyboardEventInit => (k === 'Control' ? CTRL : k === 'Alt' ? ALT : CMD);
      const down: KeyboardEventInit = {};
      for (const h of held) {
        Object.assign(down, flag(h));
        press(cv, { key: h, code: `${h}Left`, ...down });
      }
      press(cv, { key: gk, code: `${gk}Left`, ...down, ...flag(gk) });
      press(cv, { key: gk, code: `${gk}Left`, ...down }, 'keyup');
      for (const h of [...held].reverse()) {
        delete (down as Record<string, unknown>)[h === 'Control' ? 'ctrlKey' : h === 'Alt' ? 'altKey' : 'metaKey'];
        press(cv, { key: h, code: `${h}Left`, ...down }, 'keyup');
      }
      const changed = t.guideMode !== g;
      if (changed) t.setGuideMode(g);
      return changed;
    };
    try {
      for (const mac of [false, true]) {
        const back = platform(mac);
        try {
          const gk = mac ? 'Alt' : 'Control';
          const others: ('Control' | 'Alt' | 'Meta')[][] = mac ? [['Control'], ['Meta']] : [['Alt'], ['Meta']];
          seen.push(`${mac ? 'Mac' : 'Windows'} ${gk}만: ${tap(gk, [])}`);
          for (const held of others) seen.push(`${mac ? 'Mac' : 'Windows'} ${held.join('+')} 쥔 채 ${gk}: ${tap(gk, held)}`);
        } finally {
          back();
        }
      }
    } finally {
      t.setGuideMode(g0);
      a.toggleMeasure(false);
    }
    expect(seen).toEqual([
      'Windows Control만: true',
      'Windows Alt 쥔 채 Control: false',
      'Windows Meta 쥔 채 Control: false',
      'Mac Alt만: true',
      'Mac Control 쥔 채 Alt: false',
      'Mac Meta 쥔 채 Alt: false',
    ]);
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
