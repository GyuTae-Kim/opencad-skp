// @vitest-environment jsdom
/**
 * 265차: 입력기(IME)·자판 배치 키 견딤 감사(한국어 사용자가 먼저 겪는 키 쪽 견딤).
 * 기준: (가) 라틴 밖 자판(한글 두벌식·일본어 かな·러시아어 키릴)을 켠 채 누른 한 글자 단축키 — key가 라틴 밖 글자(ㄹ)이고 code가 KeyF면 라틴 자판의 F와 같은 일,
 * 라틴 자판(AZERTY·Dvorak)은 적힌 글자(key)가 먼저. 바로 가기 안내에 보이는 글자와 실제로 듣는 키가 맞는다.
 * (나) 글 칸(측정값 칸·구성 찾기 칸)에서 입력기 조합 중(isComposing — Safari는 조합을 끝내는 키에서 isComposing false·keyCode 229) 누른 Esc·Enter·Tab·화살표가
 * 앱 동작(입력 그만두기·글 지우기·넣기·단축키)을 하지 않는다. (다) 숫자를 받는 칸(측정값 칸)의 전각 숫자·기호는 반각과 같은 값이거나 이미 있는 오류 글(조용히 NaN·0으로 넣지 않음).
 * (라) input 사건에 바로 반응하는 칸(구성 찾기)은 조합 중에도 칸·초점이 깨지지 않고 조합 끝 값이 남는다.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀, 예제 모형)에 키 사건·조합 사건(compositionstart·input·compositionend)을 보낸다 — jsdom 22는 KeyboardEvent 초기값의 keyCode를 받는다(가짜 속성 없음).
 * 고친 것(.runtime/r265/progress.md 표): 앱 창 키가 라틴 밖 글자를 물리 키 글자로 읽음(T 줄자·F 전체 보기·Ctrl/⌘+O 열기가 한글·키릴·かな 자판에서 아무 일도 하지 않았다),
 * 측정값 칸·구성 찾기 칸의 Esc가 조합 중이면 입력기 몫(전에는 조합을 끝내는 Esc가 입력을 그만두거나 칸을 비워 쓰던 글을 잃었다).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { walkKeyOf } from 'opencad-viewer3d/pointer';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SHORTCUTS } from '../../src/app/shortcuts';
import { guideUndoKey, lockKeyOf, selectAllKey } from '../../src/app/measure';
import { parseAngle, parseLength } from '../../src/app/units';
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
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; fit(): Promise<boolean>; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { mode: string | null; dispose(): void } | null;
  menu: HTMLElement | null;
  shortcutsClose: (() => void) | null;
  vcb: { el: HTMLElement; input: HTMLInputElement; shown: boolean; editing: boolean; begin(first?: string): void; submit(): void };
  els: { themeBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  chooseFile(): void;
  submitValue(value: number, kind: string): string | null;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(구성 나무 포함) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

/** 두벌식 자판: 물리 키(code Key<글자>)가 내는 자모 */
const JAMO: Readonly<Record<string, string>> = {
  Q: 'ㅂ', W: 'ㅈ', E: 'ㄷ', R: 'ㄱ', T: 'ㅅ', Y: 'ㅛ', U: 'ㅕ', I: 'ㅑ', O: 'ㅐ', P: 'ㅔ', A: 'ㅁ', S: 'ㄴ', D: 'ㅇ',
  F: 'ㄹ', G: 'ㅎ', H: 'ㅗ', J: 'ㅓ', K: 'ㅏ', L: 'ㅣ', Z: 'ㅋ', X: 'ㅌ', C: 'ㅊ', V: 'ㅍ', B: 'ㅠ', N: 'ㅜ', M: 'ㅡ',
};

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

/** 패널 탭을 누른다 */
async function tab(k: string): Promise<void> {
  const b = document.querySelector<HTMLButtonElement>(`#ptab-${k}`);
  expect(b, `패널 「${k}」 탭`).toBeTruthy();
  b!.click();
  await settle();
}

/** 조합 중 글을 칸에 넣는다(브라우저 차례: 칸 값이 바뀐 뒤 input — isComposing) */
const composeInput = (input: HTMLInputElement, value: string): void => {
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true, inputType: 'insertCompositionText', data: value.slice(-1) }));
};

describe('265차: 실제 앱 — 라틴 밖 자판의 글자 단축키·입력기 조합 중 키·전각 숫자', () => {
  beforeAll(async () => {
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
  });

  it('(가) 라틴 밖 자판의 글자 단축키는 물리 키(code) 글자로 — T 줄자·F 전체 보기·Ctrl/⌘+O 열기, 라틴 자판(Dvorak·AZERTY)은 적힌 글자 먼저', async () => {
    const v = a.viewer!;
    const cv = v.canvas;
    const tape = (): boolean => a.measureTool!.mode === 'tape';
    expect(tape()).toBe(false);
    // T: 한글 ㅅ·키릴 е·かな か·입력기 Process(219차 꼴) — 누르면 켜고 다시 누르면 끈다. 받은 키는 라틴 T처럼 기본 동작을 막는다
    for (const [key, what] of [['ㅅ', '한글'], ['е', '키릴'], ['か', 'かな'], ['Process', '입력기 Process']] as const) {
      const on = press(cv, { key, code: 'KeyT' });
      expect.soft([tape(), on.defaultPrevented], `${what} ${key}(KeyT) → 줄자 켬`).toEqual([true, true]);
      press(cv, { key, code: 'KeyT' });
      expect.soft(tape(), `${what} ${key}(KeyT) 다시 → 끔`).toBe(false);
    }
    a.toggleMeasure(false);
    // 라틴 자판은 적힌 글자: Dvorak의 code KeyT는 y(줄자 아님), Dvorak T는 code KeyK
    press(cv, { key: 'y', code: 'KeyT' });
    expect.soft(tape(), 'Dvorak y(KeyT) → 줄자 아님').toBe(false);
    press(cv, { key: 't', code: 'KeyK' });
    expect.soft(tape(), 'Dvorak t(KeyK) → 줄자').toBe(true);
    a.toggleMeasure(false);

    // F 전체 보기(코어 규칙 — 앱이 F로 읽어 넘긴다): 한글 ㄹ·키릴 а·かな は, Dvorak u(KeyF)는 아님·Dvorak f(KeyY)는 F
    const fit = vi.spyOn(v, 'fit').mockImplementation(() => Promise.resolve(true));
    try {
      let n = 0;
      for (const [key, code, took, what] of [
        ['ㄹ', 'KeyF', true, '한글 ㄹ'],
        ['а', 'KeyF', true, '키릴 а'],
        ['は', 'KeyF', true, 'かな は'],
        ['u', 'KeyF', false, 'Dvorak u(KeyF) — 전체 보기 아님'],
        ['f', 'KeyY', true, 'Dvorak f(KeyY)'],
      ] as const) {
        const e = press(cv, { key, code });
        if (took) n++;
        // 받은 키는 라틴 F처럼 기본 동작을 막는다(코어 stopKey가 원래 사건에)
        expect.soft([fit.mock.calls.length, e.defaultPrevented], `${what} → 전체 보기 ${n}번 · 막음 ${took}`).toEqual([n, took]);
      }
    } finally {
      fit.mockRestore();
    }

    // Ctrl·⌘+O 열기: 한글 ㅐ(KeyO), Dvorak r(KeyO)는 아님·Dvorak o(KeyS)는 열기
    const open = vi.spyOn(a, 'chooseFile').mockImplementation(() => {});
    try {
      press(cv, { key: 'ㅐ', code: 'KeyO', ctrlKey: true });
      expect.soft(open.mock.calls.length, 'Ctrl+ㅐ(KeyO) → 열기').toBe(1);
      press(cv, { key: 'ㅐ', code: 'KeyO', metaKey: true });
      expect.soft(open.mock.calls.length, '⌘+ㅐ(KeyO) → 열기').toBe(2);
      press(cv, { key: 'r', code: 'KeyO', ctrlKey: true });
      expect.soft(open.mock.calls.length, 'Dvorak Ctrl+r(KeyO) → 열기 아님').toBe(2);
      press(cv, { key: 'o', code: 'KeyS', ctrlKey: true });
      expect.soft(open.mock.calls.length, 'Dvorak Ctrl+o(KeyS) → 열기').toBe(3);
    } finally {
      open.mockRestore();
    }

    // AZERTY의 ?(Shift + code KeyM)는 적힌 글자 ? 그대로 — 바로 가기 안내(물리 키로 읽으면 M이 된다)
    press(cv, { key: '?', code: 'KeyM', shiftKey: true });
    // 안내 글은 열 때 받는다(app.ts openShortcuts — 조각은 위 가져오기로 이미 받음)
    await until(() => !!a.shortcutsClose, 'AZERTY ?(KeyM) → 바로 가기 안내');
    press(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
    expect(a.shortcutsClose, '안내 닫음').toBeNull();
    // 숫자 줄은 적힌 글자: AZERTY &(Digit1)는 앞 보기가 아님(Shift+& = 1이 앞 보기 — 둠)
    const view = vi.spyOn(v as unknown as { setView(n: string): Promise<boolean> }, 'setView').mockImplementation(() => Promise.resolve(true));
    try {
      press(cv, { key: '&', code: 'Digit1' });
      press(cv, { key: '1', code: 'Digit1', shiftKey: true });
      expect.soft(view.mock.calls.map((c) => c[0]), 'AZERTY &(Digit1)는 아님 · Shift+&(1)은 앞').toEqual(['front']);
    } finally {
      view.mockRestore();
    }

    // 메뉴 안의 라틴 밖 글자도 메뉴 것(164차 menuKey — 줄자로 가지 않고 메뉴는 열린 채)
    a.els.themeBtn.click();
    const menu = a.menu!;
    expect(menu, '앱 설정 메뉴').not.toBeNull();
    press(document.activeElement!, { key: 'ㅅ', code: 'KeyT' });
    expect.soft([a.menu === menu, tape()], '메뉴 안 ㅅ(KeyT) → 메뉴는 열린 채·줄자 아님').toEqual([true, false]);
    press(document.activeElement!, { key: 'Escape', code: 'Escape' });
    expect(a.menu).toBeNull();
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(가) 바로 가기 안내에 보이는 글자 키마다 한글 자판(code)에서도 같은 일 — 앱 창 키·측정 도구·코어 걷기', () => {
    const v = a.viewer!;
    const cv = v.canvas;
    // 안내 글자(한 글자 · 수정 키 + 글자)를 모은다
    const single = new Set<string>();
    const combo = new Set<string>();
    for (const g of SHORTCUTS)
      for (const it of g.items)
        for (const k of it.keys) {
          if (/^[A-Z]$/.test(k)) single.add(k);
          else if (/^(Ctrl|⌘)\+(Shift\+)?[A-Z]$/.test(k)) combo.add(k);
        }
    // 한 글자: F·T는 앱 창 키(위 it), X·Y·Z·L은 측정 잠금(lockKeyOf), W·A·S·D·E·Q는 코어 걷기(walkKeyOf — 물리 키 먼저, 코어 몫)
    const app = ['F', 'T'];
    const lock = ['X', 'Y', 'Z', 'L'];
    const walk = ['W', 'A', 'S', 'D', 'E', 'Q'];
    expect([...single].sort(), '안내의 한 글자 키 = 시험이 맞춰 보는 키').toEqual([...app, ...lock, ...walk].sort());
    for (const L of lock) expect.soft(lockKeyOf({ key: JAMO[L]!, code: `Key${L}` }), `${JAMO[L]}(Key${L})`).toBe(L.toLowerCase());
    for (const L of walk) expect.soft(walkKeyOf({ key: JAMO[L]!, code: `Key${L}` }), `${JAMO[L]}(Key${L})`).toBe(L.toLowerCase());
    // 앱 창 키는 F·T를 실제로 눌러 본다(한글 자판 — 위 it과 같은 길)
    const fit = vi.spyOn(v, 'fit').mockImplementation(() => Promise.resolve(true));
    try {
      press(cv, { key: JAMO.F!, code: 'KeyF' });
      press(cv, { key: JAMO.T!, code: 'KeyT' });
      expect.soft([fit.mock.calls.length, a.measureTool!.mode], 'ㄹ → 전체 보기 · ㅅ → 줄자').toEqual([1, 'tape']);
    } finally {
      fit.mockRestore();
      a.toggleMeasure(false);
    }
    // 수정 키 + 글자: O는 앱(위 it), A·T·Z·Y는 안내 고르기·되돌리기(selectAllKey·guideUndoKey — Mac은 ⌘)
    const ev = (k: string): Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'> => {
      const m = /^(Ctrl|⌘)\+(Shift\+)?([A-Z])$/.exec(k)!;
      return { key: JAMO[m[3]!]!, code: `Key${m[3]}`, ctrlKey: m[1] === 'Ctrl', metaKey: m[1] === '⌘', altKey: false, shiftKey: !!m[2] };
    };
    const want: Record<string, string | null> = {
      'Ctrl+A': 'all',
      '⌘+A': 'all',
      'Ctrl+T': 'none',
      '⌘+Shift+A': 'none',
      'Ctrl+Z': 'undo',
      '⌘+Z': 'undo',
      'Ctrl+Y': 'redo',
      'Ctrl+Shift+Z': 'redo',
      '⌘+Shift+Z': 'redo',
    };
    expect([...combo].sort(), '안내의 수정 키 + 글자 = 시험이 맞춰 보는 키').toEqual([...Object.keys(want), 'Ctrl+O', '⌘+O'].sort());
    for (const [k, w] of Object.entries(want)) {
      const e = ev(k);
      const got = /[AT]$/.test(k) ? selectAllKey(e, e.metaKey ? 'Alt' : 'Control') : guideUndoKey(e);
      expect.soft(got, `${k} — 한글 ${e.key}(${e.code})`).toBe(w);
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) 측정값 칸: 입력기 조합 중 Esc·Enter·Tab·화살표·글자 키는 입력을 그만두거나 넣거나 단축키가 되지 않고(Chrome isComposing · Safari keyCode 229), 조합이 끝난 뒤 Esc는 그만둔다', async () => {
    a.toggleMeasure(true);
    await settle();
    expect(a.vcb.shown, '줄자를 켜면 측정값 칸').toBe(true);
    const input = a.vcb.input;
    const submit = vi.spyOn(a, 'submitValue');
    try {
      a.vcb.begin('1');
      expect(document.activeElement, '칸에 초점').toBe(input);
      input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
      composeInput(input, '12ㅡ');
      const cases: (KeyboardEventInit & { what: string })[] = [
        { key: 'Escape', code: 'Escape', isComposing: true, keyCode: 229, what: 'Chrome·Firefox 조합 중 Esc' },
        { key: 'Escape', code: 'Escape', isComposing: false, keyCode: 229, what: 'Safari 조합을 끝내는 Esc(isComposing false · keyCode 229)' },
        { key: 'Enter', code: 'Enter', isComposing: true, keyCode: 229, what: '조합 중 Enter' },
        { key: 'Enter', code: 'Enter', isComposing: false, keyCode: 229, what: 'Safari 조합을 끝내는 Enter' },
        { key: 'Tab', code: 'Tab', isComposing: true, keyCode: 229, what: '조합 중 Tab' },
        { key: 'ArrowLeft', code: 'ArrowLeft', isComposing: true, keyCode: 229, what: '조합 중 ←' },
        { key: 'Process', code: 'KeyT', isComposing: true, keyCode: 229, what: '조합 중 T 자리 글자(Process)' },
        { key: 'ㅅ', code: 'KeyT', isComposing: true, keyCode: 229, what: '조합 중 ㅅ(KeyT)' },
      ];
      for (const { what, ...init } of cases) {
        const e = press(input, init);
        expect(e.keyCode, 'jsdom이 초기값의 keyCode를 받음').toBe(init.keyCode);
        expect.soft([input.value, document.activeElement === input, a.vcb.editing, a.measureTool!.mode, submit.mock.calls.length], what).toEqual(['12ㅡ', true, true, 'tape', 0]);
      }
      // 조합이 끝난 뒤(compositionend) Esc는 입력을 그만둔다(지금 값으로 돌아가고 칸에서 초점을 뺀다)
      input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: 'ㅡ' }));
      press(input, { key: 'Escape', code: 'Escape', keyCode: 27 });
      expect.soft([a.vcb.editing, input.value === '12ㅡ', a.measureTool!.mode], '조합이 끝난 Esc → 입력 그만두기(줄자는 그대로)').toEqual([false, false, 'tape']);
    } finally {
      submit.mockRestore();
      a.toggleMeasure(false);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나)(라) 구성 찾기 칸: 조합 중에도 거르기가 칸·초점을 깨지 않고, 조합 중 Esc는 글을 지우지 않으며, 조합 끝 값이 목록에 남는다', async () => {
    await tab('outline');
    const input = document.querySelector<HTMLInputElement>('#outline-search')!;
    expect(input, '찾기 칸').toBeTruthy();
    const d = a.doc!;
    const note = (): HTMLElement | null => document.querySelector<HTMLElement>('.search-note');
    const names = (): string[] => [...document.querySelectorAll('.search-row .name')].map((n) => n.firstChild?.textContent ?? '');
    input.focus();
    input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true, data: '' }));
    for (const v of ['ㅇ', '의', '의ㅈ']) composeInput(input, v);
    // 조합 중 거르기(마지막 input 120 ms 뒤 목록만 다시 그림)가 돈 뒤: 같은 칸·초점·글
    await until(() => note()?.hidden === false, '조합 중 거르기');
    expect.soft([document.querySelector('#outline-search') === input, document.activeElement === input, input.value, d.outlineQuery], '조합 중 거르기 뒤 칸·초점·글 그대로').toEqual([true, true, '의ㅈ', '의ㅈ']);
    // 조합 중 Esc(Chrome isComposing · Safari keyCode 229)는 입력기 몫 — 글을 지우지 않는다
    press(input, { key: 'Escape', code: 'Escape', isComposing: true, keyCode: 229 });
    press(input, { key: 'Escape', code: 'Escape', isComposing: false, keyCode: 229 });
    expect.soft([input.value, d.outlineQuery], '조합 중 Esc → 글 그대로').toEqual(['의ㅈ', '의ㅈ']);
    // 조합 끝 값이 목록에 남는다
    composeInput(input, '의자');
    input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '의자' }));
    await until(() => names().length > 0, '조합 끝 값으로 거른 목록');
    expect.soft(names().some((n) => n.includes('의자')), `거른 줄 ${names().join(', ')}`).toBe(true);
    expect.soft([document.querySelector('#outline-search') === input, document.activeElement === input, d.outlineQuery], '조합 끝 뒤 칸·초점·글').toEqual([true, true, '의자']);
    // 조합이 끝난 뒤 Esc는 찾기를 지운다(예전 그대로)
    press(input, { key: 'Escape', code: 'Escape', keyCode: 27 });
    expect.soft([input.value, d.outlineQuery, names().length], '조합이 끝난 Esc → 찾기 지움').toEqual(['', '', 0]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(다) 측정값 칸: 전각 숫자·기호는 반각과 같은 값이거나 이미 있는 오류 글(조용히 NaN·0으로 넣지 않음)', async () => {
    a.toggleMeasure(true);
    await settle();
    const input = a.vcb.input;
    const msg = a.vcb.el.querySelector<HTMLElement>('.vcb-msg')!;
    const submit = vi.spyOn(a, 'submitValue');
    const put = (s: string): { value: number | null; msg: string } => {
      submit.mockClear();
      a.vcb.begin('');
      input.value = s;
      a.vcb.submit();
      return { value: (submit.mock.calls[0]?.[0] as number | undefined) ?? null, msg: msg.hidden ? '' : (msg.textContent ?? '') };
    };
    try {
      // 못 읽은 값의 글(코드에서 — 받는 꼴의 예시를 드는 오류 글)
      const bad = put('abc');
      expect([bad.value, bad.msg.length > 0], '못 읽은 값 → 오류 글').toEqual([null, true]);
      const pairs: [string, string][] = [
        ['１２.５', '12.5'],
        ['１２．５', '12.5'],
        ['－３', '-3'],
        ['＋１２', '+12'],
        ['１２ｍｍ', '12mm'],
        ['12　mm', '12 mm'],
        ['　12', '12'],
      ];
      for (const [fw, half] of pairs) {
        const h = put(half);
        const f = put(fw);
        expect(h.value, `반각 ${half}`).not.toBeNull();
        expect.soft(f.value === null ? f.msg : f.value, `전각 ${fw} → 반각과 같은 값이거나 못 읽은 값 오류 글`).toBe(f.value === null ? bad.msg : h.value);
        expect.soft(Number.isNaN(f.value ?? 0), `전각 ${fw} → NaN 아님`).toBe(false);
        // 각도기·길이 읽기 함수도 같은 꼴(null 또는 같은 값)
        for (const [p, w] of [
          [parseLength(fw), parseLength(half)],
          [parseAngle(fw), parseAngle(half)],
        ] as const)
          expect.soft(p === null || p === w, `읽기 ${fw}`).toBe(true);
      }
    } finally {
      submit.mockRestore();
      a.vcb.begin('');
      press(input, { key: 'Escape', code: 'Escape', keyCode: 27 });
      a.toggleMeasure(false);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
