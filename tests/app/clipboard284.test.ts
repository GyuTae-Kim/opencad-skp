// @vitest-environment jsdom
/**
 * 284차: 클립보드 견딤 감사 — 사용자는 측정 결과·속성 값을 복사해 메신저·문서에 붙인다. 클립보드는 브라우저·맥락마다 다르다:
 * `navigator.clipboard`가 없음(http·오래된 브라우저·일부 내장 웹뷰), `writeText`가 거절(NotAllowedError — 창 초점 없음·권한 막힘), 늦게 풀림,
 * 숨긴 글 칸 `execCommand('copy')`가 false.
 * (가) 복사가 되지 않았는데 「복사했습니다」가 뜨거나 아무 알림 없이 끝나지 않는다(처리하지 않은 거절 0) — 복사 버튼 다섯(측정 띠 지금 결과·띠 기록 줄·띠 「모두 복사」,
 *     패널 줄·패널 「모두 복사」)이 모두 같은 길(copyMeasure → copyText),
 * (나) writeText는 누른 click 안에서(앞 기다림 없이) 부르고, 숨긴 글 칸 길이 누른 버튼의 초점을 빼앗아 복사 뒤 초점이 문서 처음(body)으로 떨어지지 않는다(WCAG 2.4.3),
 * (다) 글 칸(측정값 칸·구성 찾기 칸·속성 전체 값 칸)과 패널에 골라 둔 글에서 Ctrl/⌘ + C·X·V·A·Z를 앱이 막거나 앱 단축키로 쓰지 않는다
 *     (3D 보기에 초점이 있을 때·골라 둔 글이 없을 때 Ctrl+A 안내 모두 고르기는 26차 그대로 앱 몫 — 대조),
 * (라) 복사하고 싶은 값이 `user-select: none` 아래에 있지 않다(정적 글 + 실제 앱 DOM).
 * 고친 것(.runtime/r284/progress.md 표 A): C6 — 실제 브라우저의 글 칸 select()는 그 칸에 초점을 주는데(jsdom은 주지 않아 시험이 흉내), 숨긴 글 칸을 지우면
 * 초점이 body로 떨어졌다 — 고르기 전 초점 자리로 되돌린다(clipboard.ts). K2 — 패널·측정 띠 글을 골라 둔 채 Ctrl+A가 안내 모두 고르기로 먹혔다 —
 * 3D 보기 밖 초점이고 골라 둔 글이 있으면 브라우저 몫(measure.ts selectKey).
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — zoominput283 꼴), 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 이 파일이 건 시계를 모두 끄고(공용 규칙 18번 —
 * 19번 공용 설정과 함께) 바꾼 클립보드·execCommand·select를 되돌린다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { tapeResult } from '../../src/app/measure';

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

// ───────────────────────── 실제 앱 ─────────────────────────

interface Tool {
  mode: string | null;
  guideMode: boolean;
  guidePts: number[][];
  selectedGuideCount: number;
  canUndo: boolean;
  addGuidePoint(p: number[]): unknown;
  clearGuides(forget?: boolean): void;
  select(r: null): void;
  dispose(): void;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; dispose(): void } & Record<string, unknown>) | null;
  measureTool: Tool | null;
  measureLog: unknown[];
  walking: boolean;
  vcb: { input: HTMLInputElement; shown: boolean };
  panel: { refreshSelection(): void };
  els: {
    notice: HTMLElement;
    measureFlash: HTMLElement;
    measureBar: HTMLElement;
    measureCopy: HTMLButtonElement;
    measureLog: HTMLElement;
    measureLogBtn: HTMLButtonElement;
    measureText: HTMLElement;
    viewHost: HTMLElement;
  };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  setWalk(on: boolean): void;
  onMeasure(m: unknown): void;
  closeNotice(): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
/** 측정 띠를 쓰는 화면(좁은 화면·손가락 — app.ts bandQuery)인지: 질의 꼴 `(max-width: …), (pointer: coarse)`만 이 값을 따른다 */
let band = false;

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
/** 요소를 짧게 이른다(초점 자리 메시지) */
const desc = (el: Element | null): string => (el ? `${el.localName}${el.className ? `.${String(el.className).split(' ')[0]}` : ''}` : 'null');
/** 이 파일이 쓰는 결과 둘(줄자 1,000 mm·250 mm) */
const R1 = tapeResult([0, 0, 0], [1000, 0, 0]);
const R2 = tapeResult([0, 0, 0], [0, 250, 0]);

// ───────────────────────── 클립보드 꼴 ─────────────────────────

/** api: 없음·곧 풀림·곧 거절·늦게 풀림·늦게 거절, exec: 숨긴 글 칸 execCommand('copy')가 돌려줄 값, ok: 복사가 된 것인지 */
interface Mode {
  name: string;
  api: 'none' | 'ok' | 'reject' | 'late-ok' | 'late-reject';
  exec: boolean;
  ok: boolean;
}
const MODES: readonly Mode[] = [
  { name: '클립보드 API', api: 'ok', exec: false, ok: true },
  { name: 'API 늦게 풀림', api: 'late-ok', exec: false, ok: true },
  { name: 'API 없음·execCommand 참', api: 'none', exec: true, ok: true },
  { name: 'API 없음·execCommand 거짓', api: 'none', exec: false, ok: false },
  { name: 'writeText 거절·execCommand 참', api: 'reject', exec: true, ok: true },
  { name: 'writeText 거절·execCommand 거짓', api: 'reject', exec: false, ok: false },
  { name: 'writeText 늦게 거절·execCommand 거짓', api: 'late-reject', exec: false, ok: false },
];
const nav = navigator as unknown as Record<string, unknown>;
const docRec = document as unknown as Record<string, unknown>;
let writes = 0;
let release: () => void = () => {};
/** 이 꼴의 클립보드 API·execCommand를 세운다 */
function arrange(m: Mode): void {
  writes = 0;
  release = () => {};
  if (m.api === 'none') Reflect.deleteProperty(nav, 'clipboard');
  else
    Object.defineProperty(nav, 'clipboard', {
      configurable: true,
      value: {
        writeText: (): Promise<void> => {
          writes++;
          if (m.api === 'ok') return Promise.resolve();
          if (m.api === 'reject') return Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError'));
          return new Promise<void>((done, fail) => {
            release = m.api === 'late-ok' ? () => done() : () => fail(new DOMException('Document is not focused.', 'NotAllowedError'));
          });
        },
      },
    });
  docRec.execCommand = (): boolean => m.exec;
}
/** 지금 보이는 복사 결과 글: 알림 상자(제목·글)가 떠 있으면 그것, 아니면 측정 띠 잠깐 알림 */
function shown(): string {
  const n = a.els.notice;
  if (!n.hidden) return (n.querySelector('.notice-text')?.textContent ?? '').trim();
  const f = a.els.measureFlash;
  return f.hidden ? '' : (f.textContent ?? '').trim();
}

/** 버튼에 초점을 두고 누른 뒤 (가)·(나)를 본다 */
async function press(b: HTMLButtonElement, m: Mode, what: string, c: ReturnType<typeof checker>): Promise<void> {
  arrange(m);
  a.closeNotice();
  a.els.measureFlash.hidden = true;
  a.els.measureFlash.textContent = '';
  b.focus();
  const had = document.activeElement === b;
  c.see(`${what}: 누르기 전 초점(${desc(document.activeElement)})`, had);
  b.click();
  // (나) writeText는 누른 click 안에서(앞 기다림 없이 — Safari·Firefox의 일시 활성) 부른다
  if (m.api !== 'none') c.see(`${what}: writeText를 click 안에서 부름(부른 수 ${writes})`, writes === 1);
  if (m.api === 'late-ok' || m.api === 'late-reject') {
    await settle();
    c.see(`${what}: 풀리기 전에는 알림 없음(「${shown()}」)`, shown() === '');
    release();
  }
  await until(() => {
    frame();
    return shown() !== '';
  }, `${what} 복사 결과 알림`);
  const t = shown();
  c.see(`${what}: (가) 알림 「${t}」`, t === (m.ok ? '복사했습니다' : '복사하지 못했습니다'));
  c.see(`${what}: (나) 복사 뒤 초점이 누른 버튼에(${desc(document.activeElement)})`, document.activeElement === b);
  c.see(`${what}: 숨긴 글 칸이 남지 않음`, document.querySelectorAll('textarea:not(.attr-full)').length === 0);
}

// ───────────────────────── 키 ─────────────────────────

/** keydown·keyup을 대상에 보낸다 */
function key(target: EventTarget, type: 'keydown' | 'keyup', init: KeyboardEventInit): KeyboardEvent {
  const e = new KeyboardEvent(type, { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
}
const LETTERS = ['c', 'x', 'v', 'a', 'z'] as const;
const MODS = [
  ['Ctrl', { key: 'Control', code: 'ControlLeft' }, { ctrlKey: true }],
  ['⌘', { key: 'Meta', code: 'MetaLeft' }, { metaKey: true }],
] as const;
/** 수정 키 누름 → 글자 누름·뗌 → 수정 키 뗌(브라우저 차례). 막힌 사건 이름 목록을 돌려준다 */
function chord(t: EventTarget, letter: string, mod: (typeof MODS)[number]): string[] {
  const [, mk, flags] = mod;
  const code = `Key${letter.toUpperCase()}`;
  const evs: [string, KeyboardEvent][] = [
    [`${mk.key} 누름`, key(t, 'keydown', { ...mk, ...flags })],
    [`${letter} 누름`, key(t, 'keydown', { key: letter, code, ...flags })],
    [`${letter} 뗌`, key(t, 'keyup', { key: letter, code, ...flags })],
    [`${mk.key} 뗌`, key(t, 'keyup', { ...mk })],
  ];
  return evs.filter(([, e]) => e.defaultPrevented).map(([n]) => n);
}
/** 앱 상태(키가 앱 동작으로 새면 바뀌는 것) */
function state(): string {
  const t = a.measureTool!;
  const find = document.querySelector<HTMLInputElement>('#outline-search');
  return JSON.stringify({
    도구: t.mode,
    안내두기: t.guideMode,
    걷기: a.walking,
    안내: t.guidePts.length,
    고른안내: t.selectedGuideCount,
    되돌리기: t.canUndo,
    결과: !!a.doc?.measure,
    기록: a.measureLog.length,
    탭: a.doc?.panelTab,
    측정값칸: a.vcb.input.value,
    찾기칸: find?.value ?? null,
    안내창: !!document.querySelector('[aria-modal="true"]'),
    골라둔글: document.getSelection()?.toString().length ?? 0,
  });
}
/** 패널 아래 띠 글을 골라 둔다(끌어 고르기 — 초점은 그대로) */
function pickPanelText(): number {
  const foot = document.querySelector<HTMLElement>('.pfoot');
  const sel = document.getSelection()!;
  sel.removeAllRanges();
  if (foot) sel.selectAllChildren(foot);
  return sel.toString().length;
}
/** 대상마다 C·X·V·A·Z × Ctrl·⌘: 막힌 사건 0·앱 상태 그대로(prep — 키마다 먼저: 패널 글을 다시 골라 둠 — 앞 키가 고름을 풀어도 뒤 키가 고름 없이 돌지 않게) */
function noAppKeys(targets: [string, HTMLElement][], c: ReturnType<typeof checker>, prep: () => void = () => {}): void {
  for (const [name, el] of targets)
    for (const mod of MODS)
      for (const letter of LETTERS) {
        prep();
        if (el !== document.body) el.focus();
        else (document.activeElement as HTMLElement | null)?.blur?.();
        const before = state();
        const blocked = chord(el, letter, mod);
        const after = state();
        c.see(`${name} ${mod[0]}+${letter.toUpperCase()}: 막힘 [${blocked.join(', ')}]`, blocked.length === 0);
        c.see(`${name} ${mod[0]}+${letter.toUpperCase()}: 앱 상태 ${before} → ${after}`, before === after);
      }
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께 — 겹쳐도 둘 다 같은 시계를 비움)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — zoominput283이 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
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
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    get matches() {
      return band && media.endsWith(', (pointer: coarse)');
    },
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
  // 실제 브라우저(Chromium TextControlElement::select·Gecko·WebKit)의 글 칸 select()는 그 칸에 초점을 준다 — jsdom 22는 고르기만 해 흉내 낸다
  const select = HTMLTextAreaElement.prototype.select;
  HTMLTextAreaElement.prototype.select = function (this: HTMLTextAreaElement): void {
    this.focus();
    select.call(this);
  };
  undo.push(() => (HTMLTextAreaElement.prototype.select = select));
  // 파일 끝: 바꾼 클립보드 API·execCommand를 지운다(jsdom에는 둘 다 없다)
  undo.push(() => {
    Reflect.deleteProperty(nav, 'clipboard');
    Reflect.deleteProperty(docRec, 'execCommand');
  });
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
  await openDoc();
});
afterAll(() => {
  document.getSelection()?.removeAllRanges();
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

describe('284차: 실제 앱 — 복사 버튼 다섯 × 클립보드 꼴 일곱', () => {
  it('(가)(나) 넓은 마우스 화면(측정 끔 — 알림 상자): 패널 줄 복사·패널 「모두 복사」', async () => {
    const c = checker();
    const errs = uncaught.length;
    band = false;
    a.measureLog = [R1, R2];
    a.panel.refreshSelection();
    await settle();
    const buttons: [string, () => HTMLButtonElement | null][] = [
      ['패널 줄 복사', () => document.querySelector<HTMLButtonElement>('.pfoot .ml-copy-btn')],
      ['패널 「모두 복사」', () => [...document.querySelectorAll<HTMLButtonElement>('details.measure-history .pbar button')].find((x) => x.textContent === '모두 복사') ?? null],
    ];
    try {
      for (const [name, find] of buttons)
        for (const m of MODES) {
          const b = find();
          expect(b, `${name} 버튼`).toBeTruthy();
          await press(b!, m, `${name} · ${m.name}`, c);
        }
    } finally {
      a.closeNotice();
      a.measureLog = [];
      a.panel.refreshSelection();
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '(가) 잡히지 않은 예외·처리하지 않은 거절 없음').toEqual([[], []]);
  });

  it('(가)(나) 측정 띠 화면(좁은 화면·손가락 — 띠 잠깐 알림): 띠 지금 결과·띠 기록 줄·띠 「모두 복사」·패널 줄 복사', async () => {
    const c = checker();
    const errs = uncaught.length;
    band = true;
    try {
      a.toggleMeasure(true);
      await settle();
      a.onMeasure(R2);
      a.onMeasure(R1);
      await settle();
      expect([a.measureTool!.mode, a.els.measureBar.hidden, a.els.measureCopy.disabled, a.measureLog.length], '줄자·띠·지금 결과').toEqual(['tape', false, false, 2]);
      a.els.measureLogBtn.click();
      await settle();
      expect(a.els.measureLog.hidden, '띠 기록 펼침').toBe(false);
      const buttons: [string, () => HTMLButtonElement | null][] = [
        ['띠 지금 결과 복사', () => a.els.measureCopy],
        ['띠 기록 줄', () => a.els.measureLog.querySelector<HTMLButtonElement>('.ml-row')],
        ['띠 「모두 복사」', () => [...a.els.measureLog.querySelectorAll<HTMLButtonElement>('.ml-acts button')].find((x) => x.textContent === '모두 복사') ?? null],
        ['패널 줄 복사(측정 중)', () => document.querySelector<HTMLButtonElement>('.pfoot .ml-copy-btn')],
      ];
      for (const [name, find] of buttons)
        for (const m of MODES) {
          const b = find();
          expect(b, `${name} 버튼`).toBeTruthy();
          await press(b!, m, `${name} · ${m.name}`, c);
        }
    } finally {
      a.toggleMeasure(false);
      band = false;
      a.measureLog = [];
      a.panel.refreshSelection();
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '(가) 잡히지 않은 예외·처리하지 않은 거절 없음').toEqual([[], []]);
  });
});

describe('284차: 실제 앱 — 글 칸·패널에 골라 둔 글의 Ctrl/⌘ + C·X·V·A·Z', () => {
  it('(다) 막지 않고 앱 단축키로 쓰지 않는다 — 3D 보기 초점·골라 둔 글 없음의 Ctrl+A 안내 모두 고르기는 앱 몫 그대로(대조)', async () => {
    const c = checker();
    const errs = uncaught.length;
    const t = a.measureTool!;
    const outlineTab = document.querySelector<HTMLButtonElement>('#ptab-outline');
    try {
      // 1. 줄자를 끈 동안 보이는 안내 둘(되돌릴 것 없음 — 안내 모두 고르기가 받을 수 있는 상태) + 패널 아래 띠 기록
      Object.assign(t, { guidePts: [[0, 0, 0], [1000, 0, 0]] });
      a.measureLog = [R1];
      a.panel.refreshSelection();
      outlineTab?.click();
      await settle();
      expect([t.mode, t.guidePts.length, t.canUndo, t.selectedGuideCount], '줄자 끔·안내 둘·되돌릴 것 없음').toEqual([null, 2, false, 0]);
      const fields: [string, HTMLElement | null][] = [
        ['구성 찾기 칸', document.querySelector<HTMLElement>('#outline-search')],
        ['속성 전체 값 칸', document.querySelector<HTMLElement>('textarea.attr-full')],
      ];
      noAppKeys(fields.filter((f): f is [string, HTMLElement] => !!f[1]), c);
      c.see('구성 찾기 칸이 있음', !!fields[0]![1]);
      // 패널 글을 골라 둔 채: 문서 몸(끌어 고르면 초점은 body)·패널 탭 버튼
      expect(pickPanelText(), '패널 아래 띠 글을 골라 둠').toBeGreaterThan(0);
      const tab = document.querySelector<HTMLElement>('.panel [role=tab]')!;
      const repick = (): void => void pickPanelText();
      noAppKeys([['문서 몸(패널 글 골라 둠)', document.body], ['패널 탭(패널 글 골라 둠)', tab]], c, repick);
      // 걷는 중에도(걷기 A·Z 등 한 글자 키가 Ctrl/⌘과 함께 켜지지 않음)
      a.setWalk(true);
      await settle();
      expect(a.walking, '걷기').toBe(true);
      noAppKeys([['걷는 중 문서 몸(패널 글 골라 둠)', document.body]], c, repick);
      a.setWalk(false);
      await settle();
      // 대조(26차 그대로): 3D 보기 초점이면 골라 둔 글이 있어도, 3D 보기 밖이라도 골라 둔 글이 없으면 Ctrl+A는 안내 모두 고르기(막음)
      pickPanelText();
      a.viewer!.canvas.focus();
      const viewA = chord(a.viewer!.canvas, 'a', MODS[0]);
      c.see(`대조 3D 보기 초점 Ctrl+A: 안내 모두 고르기(막힘 [${viewA.join(', ')}], 고른 안내 ${t.selectedGuideCount})`, viewA.join() === 'a 누름' && t.selectedGuideCount === 2);
      t.select(null);
      document.getSelection()!.removeAllRanges();
      (document.activeElement as HTMLElement | null)?.blur?.();
      const bodyA = chord(document.body, 'a', MODS[0]);
      c.see(`대조 골라 둔 글 없음 Ctrl+A: 안내 모두 고르기(막힘 [${bodyA.join(', ')}], 고른 안내 ${t.selectedGuideCount})`, bodyA.join() === 'a 누름' && t.selectedGuideCount === 2);
      t.select(null);
      // 2. 줄자를 켠 동안(안내 두기 키 Ctrl 눌렀다 떼기·X·Y·Z 방향 잠금이 있는 상태) + 되돌릴 안내가 있음: 측정값 칸
      a.toggleMeasure(true);
      await settle();
      (t as unknown as { addGuidePoint(p: number[]): unknown }).addGuidePoint([0, 0, 500]);
      expect([t.mode, a.vcb.shown, t.canUndo], '줄자·측정값 칸·되돌릴 안내').toEqual(['tape', true, true]);
      noAppKeys([['측정값 칸', a.vcb.input]], c);
    } finally {
      document.getSelection()?.removeAllRanges();
      if (a.walking) a.setWalk(false);
      a.toggleMeasure(false);
      t.clearGuides(true);
      a.measureLog = [];
      a.panel.refreshSelection();
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });

  it('(라) 복사하고 싶은 값을 담는 칸(알림 상자·측정 띠 글·띠 기록·패널·상태 막대·처음 화면·측정값 칸)은 user-select: none인 3D 보기 밖', () => {
    const holders: [string, Element | null][] = [
      ['알림 상자', a.els.notice],
      ['측정 띠 글', a.els.measureText],
      ['측정 띠 기록', a.els.measureLog],
      ['패널', document.querySelector('.panel')],
      ['상태 막대', document.querySelector('.statusbar')],
      ['처음 화면', document.querySelector('.start')],
      ['측정값 칸', a.vcb.input],
    ];
    const bad = holders.filter(([, el]) => !el || a.els.viewHost.contains(el) || !!el.closest('.anno-label')).map(([n]) => n);
    expect(bad, '3D 보기 안이거나 없는 칸').toEqual([]);
  });
});

describe('284차: 정적 글', () => {
  it('(나) copyText는 writeText 앞에 기다림이 없고, 부르는 자리는 copyMeasure·copyLink(유입 ④-1 정보 탭 「링크 복사」) 두 곳(기다림 없이 그 click 안)', () => {
    const clip = read('src/app/clipboard.ts');
    const body = clip.slice(clip.indexOf('export async function copyText'));
    expect(body.indexOf('await '), '첫 기다림이 writeText').toBe(body.indexOf('await navigator.clipboard.writeText(text);'));
    const app = read('src/app/app.ts');
    expect(app.match(/copyText\(/g), 'copyText를 부르는 자리').toHaveLength(2);
    const copy = app.slice(app.indexOf('  copyMeasure(which'), app.indexOf('void copyText(text)'));
    expect(copy.length, 'copyMeasure 안').toBeGreaterThan(0);
    expect(copy, 'copyMeasure에서 copyText 앞 기다림').not.toMatch(/await /);
    // 유입 ④-1: 링크 복사도 정보 탭 단추 click 안에서 기다림 없이(패널이 host.copyLink를 곧바로 부름)
    const link = app.slice(app.indexOf('  copyLink(): void {'), app.indexOf('void copyText(openUrlLink(location.href, url))'));
    expect(link.length, 'copyLink 안').toBeGreaterThan(0);
    expect(link, 'copyLink에서 copyText 앞 기다림').not.toMatch(/await /);
  });

  it('(다)(라) copy·cut·paste·selectstart 듣개 0, user-select: none은 3D 보기 둘(.view-host·.anno-label)뿐이고 패널 아래 띠는 text', () => {
    const files = readdirSync(join(ROOT, 'src/app')).filter((f) => f.endsWith('.ts'));
    const hits = files.flatMap((f) => (read(`src/app/${f}`).match(/addEventListener\(\s*'(?:copy|cut|paste|selectstart|beforecopy)'/g) ?? []).map((m) => `${f}: ${m}`));
    expect(hits, '클립보드·고르기 사건 듣개').toEqual([]);
    const css = read('src/app/styles.css');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((r) => ({ sel: r[1]!.replace(/\/\*[\s\S]*?\*\//g, '').trim(), body: r[2]! }));
    const none = rules.filter((r) => /(?:^|[^-])user-select:\s*none/.test(r.body)).map((r) => r.sel);
    expect(none, 'user-select: none').toEqual(['.view-host', '.anno-label']);
    expect(rules.filter((r) => /(?:^|[^-])user-select:\s*text/.test(r.body)).map((r) => r.sel), 'user-select: text').toEqual(['.pfoot']);
  });
});
