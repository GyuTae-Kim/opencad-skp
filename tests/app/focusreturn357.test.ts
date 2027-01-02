// @vitest-environment jsdom
/**
 * 357차 (A): 초점 복귀 감사(WCAG 2.4.3·2.4.7 — NC 343·STEP 354·DWG 465차와 같은 주제, 표 .runtime/r357/focus-table.md).
 * 겹쳐 뜨는 것(도구 막대 메뉴 넷·측정 띠 기록·그림 저장 창·바로 가기 안내·겹친 것 목록·알림·여는 중 덮개·카메라 띠·패널)을 키보드로 연 뒤 닫는 길마다 닫으면
 * ① 초점이 연 자리(연 단추)로 — body·떼어진 칸·숨은 칸이 아님, ② 연 단추가 숨었으면 3D 보기로, ③ 이미 다른 곳에 간 초점은 그대로, ④ 연 단추 aria-expanded false,
 * ⑤ 돌려주는 focus는 스크롤 없이(HTMLElement.prototype.focus를 감싸 닫은 뒤 초점 자리로 옮긴 부름의 인수에 preventScroll).
 * 사파리·맥 파이어폭스 꼴: 누름에 버튼 초점을 주지 않으므로 「연 단추 다시 누르기」는 초점을 메뉴 항목·펼친 목록·창 안에 둔 채 click()(jsdom click은 초점을 옮기지 않는다).
 * 357차 고침(코드 판정 — 고치기 전 꼴이면 어김): 메뉴 다시 누르기 넷·측정 띠 기록 다시 누르기 ①, 메뉴 Esc·뒤로 몸짓·Tab·Shift+Tab·바로 가기 안내 닫기 셋 ⑤,
 * 숨은 연 단추의 Esc ②. 어긴 것 목록 전체를 메시지로 낸다. (정적) preventScroll 없이 부르는 .focus()는 여는 자리·화살표 이동·가둔 Tab·셈 밖 표(OPEN)뿐.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀·가짜 CloseWatcher — backbutton290·clipboard284 꼴). 기다림은 조건과 마감 시간(공용 규칙 13번),
 * 파일 끝에 이 파일이 건 시계·spy·가짜를 되돌린다(18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { tapeResult } from '../../src/app/measure';
import { decomment } from '../decomment';

const ROOT = resolve(__dirname, '../..');

// ───────────────────────── 가짜 CloseWatcher(backbutton290 꼴) ─────────────────────────

class FakeCloseWatcher {
  /** 살아 있는 것(만든 차례 — 끝이 맨 위) */
  static live: FakeCloseWatcher[] = [];
  onclose: ((e: Event) => void) | null = null;
  constructor() {
    FakeCloseWatcher.live.push(this);
  }
  private drop(): boolean {
    const i = FakeCloseWatcher.live.indexOf(this);
    if (i < 0) return false;
    FakeCloseWatcher.live.splice(i, 1);
    return true;
  }
  destroy(): void {
    this.drop();
  }
  close(): void {
    if (this.drop()) this.onclose?.(new Event('close'));
  }
}
/** 뒤로 버튼·뒤로 몸짓: 맨 위 살아 있는 지켜보개를 닫는다 */
function back(): void {
  FakeCloseWatcher.live.at(-1)?.close();
}

// ───────────────────────── 그림 틀·기다림 ─────────────────────────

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
      frame();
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
/** keydown을 지금 초점 칸(없으면 몸)에 보낸다 */
function key(k: string, o: KeyboardEventInit = {}): void {
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, composed: true, ...o }));
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; pickCandidates(...x: unknown[]): unknown; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  measureLog: unknown[];
  pickList: { open(x: number, y: number, type: string): boolean; element: HTMLElement | null } | null;
  exportDialog: { isOpen: boolean } | null;
  shortcutsClose: (() => void) | null;
  panel: { el: HTMLElement };
  els: {
    viewBtn: HTMLButtonElement;
    secMenuBtn: HTMLButtonElement;
    moreBtn: HTMLButtonElement;
    themeBtn: HTMLButtonElement;
    panelBtn: HTMLButtonElement;
    measureBar: HTMLElement;
    measureLogBtn: HTMLButtonElement;
    measureLog: HTMLElement;
    camBar: HTMLElement;
    notice: HTMLElement;
    busy: HTMLElement;
  };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  onMeasure(m: unknown): void;
  showNotice(kind: string, title: string, text: string): boolean;
  closeNotice(): void;
  setBusy(name: string | null, fraction?: number): void;
  setPanelOpen(on: boolean): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
/** HTMLElement.prototype.focus 감쌈(부른 인수·대상 — ⑤) */
let focusCalls: { mock: { calls: unknown[][]; contexts: unknown[] } };
/** 측정 띠를 쓰는 화면(좁은 화면·손가락 — app.ts bandQuery)인지: 질의 꼴 `(max-width: …), (pointer: coarse)`만 이 값을 따른다 */
let band = false;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  const f = vi.spyOn(HTMLElement.prototype, 'focus');
  spies.push(f);
  focusCalls = f as unknown as typeof focusCalls;
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — backbutton290이 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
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
  // 가짜 CloseWatcher(파일 끝에 지운다)
  Object.defineProperty(globalThis, 'CloseWatcher', { configurable: true, writable: true, value: FakeCloseWatcher });
  undo.push(() => Reflect.deleteProperty(globalThis, 'CloseWatcher'));
  // 그림 풀기(jsdom에는 없다 — backbutton290 꼴)
  const hadBitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: () => Promise.resolve({ width: 1, height: 1, close() {} }) });
  undo.push(() => (hadBitmap ? Object.defineProperty(globalThis, 'createImageBitmap', hadBitmap) : Reflect.deleteProperty(globalThis, 'createImageBitmap')));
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
  await until(() => !!a.measureTool && !!a.pickList, '측정 도구·겹친 것 목록을 만드는 중');
  await a.setDoc(sampleDoc());
  await settle();
  // 겹친 것 목록 후보(코어 후보 — 예제 첫 그물)
  const d = a.doc!;
  spies.push(vi.spyOn(a.viewer!, 'pickCandidates').mockReturnValue([{ kind: 'mesh', id: d.scene.meshes[0]!.id, index: 0, point: [0, 0, 0] }]));
});
afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
  FakeCloseWatcher.live.splice(0);
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

// ───────────────────────── 닫는 길 하나 보기 ─────────────────────────

/** 요소를 짧게 이른다(초점 자리 메시지) */
const desc = (el: Element | null): string =>
  el ? `${el.localName}${el.className && typeof el.className === 'string' ? `.${el.className.split(' ')[0]}` : ''}[${el.getAttribute('aria-label') ?? el.textContent?.trim().slice(0, 12) ?? ''}]` : 'null';
interface Want {
  /** 닫힌 뒤 초점이 있어야 할 곳 */
  to: HTMLElement;
  /** 닫힌 뒤 aria-expanded가 false여야 할 연 단추 */
  expanded?: HTMLElement;
  /** 아직 열려 있으면 true(시험 틀 — 닫는 길이 닫지 못함) */
  open?: () => boolean;
  /** 닫는 길 안에서 시험이 스스로 초점을 옮김(⑤ 셈 밖) */
  own?: boolean;
}
/** close를 부르고 ① 사라짐·자리 ④ aria-expanded ⑤ preventScroll을 본다(어긴 것을 bad에) */
async function closeBy(bad: string[], what: string, close: () => unknown, w: Want): Promise<void> {
  const n0 = focusCalls.mock.calls.length;
  await close();
  await settle();
  const act = document.activeElement as HTMLElement | null;
  if (w.open?.()) bad.push(`${what}: 닫히지 않음(시험 틀)`);
  if (!act || act === document.body || !act.isConnected || act.closest('[hidden]')) bad.push(`${what}: ①② 초점이 ${desc(act)} — 사라짐(body·떼어짐·숨은 칸), ${desc(w.to)}여야`);
  else if (act !== w.to) bad.push(`${what}: 초점이 ${desc(act)} — ${desc(w.to)}여야`);
  if (w.expanded && w.expanded.getAttribute('aria-expanded') !== 'false') bad.push(`${what}: ④ ${desc(w.expanded)} aria-expanded ${w.expanded.getAttribute('aria-expanded')}`);
  if (!w.own)
    focusCalls.mock.calls.slice(n0).forEach((args, i) => {
      if (focusCalls.mock.contexts[n0 + i] === w.to && (args[0] as FocusOptions | undefined)?.preventScroll !== true) bad.push(`${what}: ⑤ ${desc(w.to)}로 돌려주는 focus에 preventScroll 없음`);
    });
}
/** 키보드로 연 단추에 초점 → 누름으로 연다(메뉴는 첫 항목에 초점) */
async function openBy(btn: HTMLElement): Promise<void> {
  btn.focus();
  btn.click();
  await settle();
}

describe('357차 (A) 실제 앱 — 겹쳐 뜨는 것을 닫는 길마다 초점이 연 자리로(사파리 꼴 다시 누르기 포함)', { timeout: 60_000 }, () => {
  it('도구 막대 메뉴 넷 × 닫는 길 일곱(다시 누르기·Esc·뒤로 몸짓·Tab·Shift+Tab·항목 고르기·초점 나감) + 숨은 연 단추의 Esc', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const canvas = a.viewer!.canvas;
    const fit = document.querySelector<HTMLElement>('button[title="전체 보기 (F)"]')!;
    const menus: [string, HTMLButtonElement][] = [
      ['표준 뷰', a.els.viewBtn],
      ['단면', a.els.secMenuBtn],
      ['보기 설정', a.els.moreBtn],
      ['앱 설정', a.els.themeBtn],
    ];
    const isOpen = (): boolean => !!a.menu;
    for (const [name, btn] of menus) {
      const ways: [string, () => unknown, HTMLElement, boolean][] = [
        ['연 단추 다시 누르기(사파리 꼴 — 초점은 항목에)', () => btn.click(), btn, false],
        ['Esc', () => key('Escape'), btn, false],
        ['뒤로 몸짓', () => back(), btn, false],
        ['Tab', () => key('Tab'), btn, false],
        ['Shift+Tab', () => key('Tab', { shiftKey: true }), btn, false],
        ['항목 고르기', () => (document.activeElement as HTMLElement).click(), btn, false],
        // ③ 초점이 밖(도구 막대 다른 단추)으로 나가 닫히면 그 자리 그대로 — 빼앗아 오지 않는다
        ['초점 나감(③)', () => fit.focus(), fit, true],
      ];
      for (const [way, close, to, own] of ways) {
        await openBy(btn);
        if (!a.menu?.contains(document.activeElement) || btn.getAttribute('aria-expanded') !== 'true') {
          bad.push(`${name} 메뉴: 열리지 않음·초점이 항목에 없음(시험 틀 — ${way})`);
          continue;
        }
        await closeBy(bad, `${name} 메뉴 · ${way}`, close, { to, expanded: btn, open: isOpen, own });
      }
    }
    // ② 연 단추가 그 사이 숨었으면(좁은 화면 전용 단추 등) Esc는 3D 보기로 — 숨은 단추에 맡기지 않는다
    const more = a.els.moreBtn;
    await openBy(more);
    more.hidden = true;
    await closeBy(bad, '보기 설정 메뉴 · 연 단추가 숨은 뒤 Esc(②)', () => key('Escape'), { to: canvas, open: isOpen });
    more.hidden = false;
    await settle();
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외·처리하지 않은 거절 없음').toEqual([[], []]);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('측정 띠 「최근 측정 기록」: 목록 안 초점에서 다시 누르기(사파리 꼴)는 기록 버튼으로 · 밖(3D 보기) 초점은 그대로', async () => {
    const bad: string[] = [];
    const canvas = a.viewer!.canvas;
    band = true;
    try {
      a.toggleMeasure(true);
      await settle();
      a.onMeasure(tapeResult([0, 0, 0], [0, 250, 0]));
      a.onMeasure(tapeResult([0, 0, 0], [1000, 0, 0]));
      await settle();
      const lb = a.els.measureLogBtn;
      expect([a.els.measureBar.hidden, lb.disabled, a.measureLog.length], '측정 띠·기록 버튼·기록 둘').toEqual([false, false, 2]);
      await openBy(lb);
      expect([a.els.measureLog.hidden, lb.getAttribute('aria-expanded')], '기록 펼침').toEqual([false, 'true']);
      a.els.measureLog.querySelector<HTMLElement>('.ml-row')!.focus();
      await closeBy(bad, '측정 기록 · 다시 누르기(사파리 꼴 — 초점은 기록 줄에)', () => lb.click(), { to: lb, expanded: lb, open: () => !a.els.measureLog.hidden });
      await openBy(lb);
      canvas.focus();
      await closeBy(bad, '측정 기록 · 다시 누르기(초점은 3D 보기 — ③)', () => lb.click(), { to: canvas, expanded: lb, open: () => !a.els.measureLog.hidden });
    } finally {
      a.toggleMeasure(false);
      band = false;
      a.measureLog = [];
      await settle();
    }
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('앞 차수 길(대조 — 바뀌지 않음): 그림 저장 창·바로 가기 안내·겹친 것 목록·알림·여는 중 덮개·카메라 띠·패널', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const canvas = a.viewer!.canvas;
    // 그림 저장 창(비모달 — 넓은 화면 그림 저장 단추): 다시 누르기·Esc·뒤로 몸짓·✕ → 그림 저장 단추
    const png = document.querySelector<HTMLElement>('button.tbtn[aria-label="그림 저장"]')!;
    const exportOpen = (): boolean => !!a.exportDialog?.isOpen;
    for (const [way, close] of [
      ['다시 누르기(사파리 꼴)', () => png.click()],
      ['Esc', () => key('Escape')],
      ['뒤로 몸짓', () => back()],
      ['✕', () => document.querySelector<HTMLElement>('.export-dialog .ex-head button')!.click()],
    ] as const) {
      await openBy(png);
      await until(exportOpen, '그림 저장 창');
      await settle();
      await closeBy(bad, `그림 저장 창 · ${way}`, close, { to: png, open: exportOpen });
    }
    // 바로 가기 안내(앱 설정 메뉴 항목으로 엶 — 모달): Esc·✕·뒤로 몸짓 → 앱 설정 단추
    const theme = a.els.themeBtn;
    for (const [way, close] of [
      ['Esc', () => key('Escape')],
      ['✕', () => document.querySelector<HTMLElement>('.sc-head button')!.click()],
      ['뒤로 몸짓', () => back()],
    ] as const) {
      await openBy(theme);
      [...(a.menu?.querySelectorAll<HTMLElement>('.menu-item') ?? [])].find((b) => b.textContent?.includes('키보드 바로 가기'))?.click();
      await until(() => !!a.shortcutsClose, '바로 가기 안내');
      await settle();
      await closeBy(bad, `바로 가기 안내 · ${way}`, close, { to: theme, open: () => !!a.shortcutsClose });
    }
    // 겹친 것 목록(3D 보기에서 엶): Esc·Tab·뒤로 몸짓·줄 고르기 → 3D 보기
    for (const [way, close] of [
      ['Esc', () => key('Escape')],
      ['Tab', () => key('Tab')],
      ['뒤로 몸짓', () => back()],
      ['줄 고르기', () => (document.activeElement as HTMLElement).click()],
    ] as const) {
      canvas.focus();
      a.pickList!.open(100, 100, 'mouse');
      await settle();
      await closeBy(bad, `겹친 것 목록 · ${way}`, close, { to: canvas, open: () => !!a.pickList?.element });
    }
    // 알림 ✕ → 3D 보기(332차)
    a.showNotice('error', '시험 알림', '글');
    await settle();
    a.els.notice.querySelector<HTMLElement>('button[aria-label="알림 닫기"]')!.focus();
    await closeBy(bad, '알림 · ✕(사파리 꼴)', () => a.els.notice.querySelector<HTMLElement>('button[aria-label="알림 닫기"]')!.click(), { to: canvas, open: () => !a.els.notice.hidden });
    // 여는 중 덮개 「취소」에 초점이 있는 채 다 열림 → 3D 보기(194차)
    a.setBusy('시험.skp', 0.5);
    await settle();
    a.els.busy.querySelector<HTMLElement>('.mini-btn')!.focus();
    await closeBy(bad, '여는 중 덮개 · 다 열림', () => a.setBusy(null), { to: canvas, open: () => !a.els.busy.hidden });
    // 카메라 띠(보기 설정 메뉴 항목으로 엶 — 시야각 막대에 초점) ✕ → 보기 설정 단추
    const more = a.els.moreBtn;
    await openBy(more);
    [...(a.menu?.querySelectorAll<HTMLElement>('.menu-item') ?? [])].find((b) => b.textContent?.includes('시야각·카메라 띠'))?.click();
    await settle();
    const camClose = a.els.camBar.querySelector<HTMLElement>('button[aria-label="카메라 띠 닫기"]')!;
    await closeBy(bad, '카메라 띠 · ✕(사파리 꼴 — 초점은 시야각 막대에)', () => camClose.click(), { to: more, open: () => !a.els.camBar.hidden });
    // 패널(패널 단추 다시 누르기 — 초점은 패널 탭에) → 패널 단추(44차), 다시 연다
    a.setPanelOpen(true);
    await settle();
    a.panel.el.querySelector<HTMLElement>('[role=tab]')!.focus();
    await closeBy(bad, '패널 · 패널 단추 다시 누르기(사파리 꼴)', () => a.els.panelBtn.click(), { to: a.els.panelBtn, open: () => !a.panel.el.hidden });
    a.setPanelOpen(true);
    await settle();
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외·처리하지 않은 거절 없음').toEqual([[], []]);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});

// ───────────────────────── (정적) preventScroll 없이 부르는 focus ─────────────────────────

/** preventScroll 없이 .focus()를 부르는 자리(파일 → [줄 앞부분, 까닭]) — 돌려주는 초점이 아닌 자리뿐 */
const OPEN: Record<string, [code: RegExp, why: string][]> = {
  'app/app.ts': [
    [/\[cancelBtn, start\.querySelector\('button'\), sceneTabs\.querySelector\('button'\), this\.viewer\?\.canvas\]\.find\(/, '여는 자리 — 「본문으로 건너뛰기」가 본문 첫 칸으로(건너뛰기 링크는 그 칸을 보이게 하는 것이 맞다)'],
    [/\(\(menu\.querySelector\('\.menu-item\.checked'\) \?\? menu\.querySelector\('\.menu-item:not\(:disabled\)'\)\) as HTMLElement \| null\)\?\.focus\(\);/, '여는 자리 — 연 메뉴의 고른·첫 항목(연 단추 바로 아래)'],
  ],
  'app/attrview.ts': [[/^\s*box\.focus\(\);$/, '여는 자리 — 「전체 값 보기」가 연 글 칸'] ],
  'app/exporter.ts': [[/el\.querySelector<HTMLElement>\('button\.primary'\)\?\.focus\(\);/, '여는 자리 — 그림 저장 창의 PNG 저장']],
  // 624차: 공구를 더하면 그 첫 칸으로
  'app/routeview.ts': [[/-d"\]`\)\?\.focus\(\);$/, '여는 자리 — 더한 공구의 지름 칸(누른 단추의 바로 위에 생긴다)']],
  // 559차: 3D 파일 저장 창 — 만들기·취소 뒤 옮기는 초점은 preventScroll
  'app/exportmesh.ts': [[/^\s*save\.focus\(\);$/, '여는 자리 — 3D 파일 저장 창의 「저장」']],
  // 561차: 축척 글을 읽지 못한 채 「인쇄」를 누르면 고칠 칸으로(3.3.1 — 칸이 보이게 굴린다)
  'app/printscale.ts': [[/^\s*this\.own\.focus\(\);$/, '고칠 칸으로 — 읽지 못한 축척 칸(인쇄를 누른 때)']],
  'app/kbd.ts': [
    [/^\s*items\[j\]!\.focus\(\);$/, '화살표 이동(listKeys — 목록 안 다음 칸을 보이게)'],
    [/^\s*items\[j\]!\.focus\(\);$/, '화살표 이동(treeKeys — 나무 안 다음 줄을 보이게)'],
  ],
  // 565차: 재단 배치 — 잘못 친 칸으로(3.3.1), 묶음을 펴면 첫 칸으로
  // 569차: 토막 줄을 더하면 그 첫 칸으로, 지우면 다음 줄의 단추로(누른 단추가 없어진다)
  // 570차: 남는 토막을 옮겨 적으면 적은 칸이 있는 묶음의 머리로(누른 단추는 없어진다)
  'app/nestview.ts': [
    [/^\s*this\.body\?\.querySelector<HTMLElement>\('\.nest-scraps > summary'\)\?\.focus\(\);$/, '여는 자리 — 「남는 토막을 옮겨 적기」로 펴진 「남은 토막부터 쓰기」의 머리'],
    [/^\s*input\.focus\(\);$/, '고칠 칸으로 — 쓸 수 없는 원판 크기·톱날 폭·여유·토막(배치하기를 누른 때)'],
    [/^\s*\(rows\.children\[i\]\?\.querySelector<HTMLElement>\('\.nest-del'\) \?\? plus\)\.focus\(\);$/, '지운 자리 — 다음 토막의 「지우기」, 없으면 「토막 더하기」(바로 곁)'],
    [/^\s*rows\.lastElementChild!\.querySelector\('input'\)!\.focus\(\);$/, '여는 자리 — 「토막 더하기」로 생긴 줄의 첫 칸'],
  ],
  // 571차: 이름표 인쇄 — 잘못 친 칸으로, 묶음을 펴면 첫 칸으로
  // 618차 검토: 만들기 전 점검에서 읽지 못한 칸이 있는 채 인쇄나 CSV를 누르면 그 칸으로(까닭은 그 위에 있다)
  'app/checkview.ts': [[/\?\.focus\(\); return null; \}$/, '고칠 칸으로 — 읽지 못한 값(인쇄를 누른 때)']],
  'app/labelview.ts': [[/^\s*input\.focus\(\);$/, '고칠 칸으로 — 쓸 수 없는 이름표 용지의 값(인쇄를 누른 때)']],
  // 588차: 가공 도면 인쇄 — 잘못 친 칸으로, 묶음을 펴면 첫 칸으로
  'app/drawview.ts': [[/^\s*input\.focus\(\);$/, '고칠 칸으로 — 부품 목록에 없는 번호(인쇄를 누른 때)']],
  // 579차: 각재 자르기 — 잘못 친 칸으로, 묶음을 펴면 첫 칸으로
  // 581차: 가진 토막 — 더한 줄의 첫 칸으로, 지운 자리의 다음 단추로
  'app/barview.ts': [
    [/^\s*input\.focus\(\);$/, '고칠 칸으로 — 쓸 수 없는 원재 길이와 톱날 폭, 토막의 길이와 개수(원재 셈하기를 누른 때)'],
    [/^\s*\(rows\.children\[i\]\?\.querySelector<HTMLElement>\('\.nest-del'\) \?\? plus\)\.focus\(\);$/, '지운 줄의 자리에 온 다음 줄의 지우기로, 없으면 「토막 더하기」로'],
    [/^\s*rows\.lastElementChild!\.querySelector\('input'\)!\.focus\(\);$/, '여는 자리 — 「토막 더하기」로 더한 줄의 첫 칸으로'],
  ],
  // 599차: 재단 의뢰표 — 더한 칸의 고르는 데로
  'app/orderview.ts': [[/^\s*this\.body!\.querySelector<HTMLElement>\(`\[data-order="what-\$\{this\.form\.cols\.length - 1\}"\]`\)!\.focus\(\);$/, '여는 자리 — 「칸 더하기」로 더한 칸의 넣을 것으로']],
  // 598차: 재료비 셈 — 더한 비용의 첫 칸으로, Enter로 다음 값의 칸으로
  'app/costview.ts': [
    [/^\s*if \(next\) next\.focus\(\);$/, '다음 칸으로 — 자판의 Enter(칸이 보이게 굴린다)'],
    [/^\s*this\.body!\.querySelector<HTMLElement>\(`\[data-cost="name-\$\{more\.length - 1\}"\]`\)!\.focus\(\);$/, '여는 자리 — 「비용 더하기」로 더한 줄의 첫 칸으로'],
  ],
  // 605차: 견적서 — 더한 줄의 첫 칸으로
  'app/quoteview.ts': [[/^\s*this\.body!\.querySelector<HTMLElement>\(`\[data-quote="what-\$\{kept\.more\.length - 1\}"\]`\)!\.focus\(\);$/, '여는 자리 — 「줄 더하기」로 더한 줄의 첫 칸으로']],
  'app/platesview.ts': [
    [/^\s*this\.body\?\.querySelector<HTMLElement>\('\.nest-input'\)\?\.focus\(\);$/, '여는 자리 — 「원판에 앉히기」를 펴거나 「고른 부품만 원판에 앉히기」(578차)를 누르면 첫 칸으로'],
    [/^\s*this\.body\?\.querySelector<HTMLElement>\('\.label-form \.nest-input'\)\?\.focus\(\);$/, '여는 자리 — 「고른 부품의 이름표만 인쇄」(595차)를 누르면 이름표의 첫 칸으로'],
    [/if \(this\.barring\) this\.body\?\.querySelector<HTMLElement>\('\.bar-form \.nest-input'\)\?\.focus\(\);/, '여는 자리 — 「각재 자르기」를 펴면 첫 칸으로'],
    [/if \(this\.labeling\) this\.body\?\.querySelector<HTMLElement>\('\.label-form \.nest-input'\)\?\.focus\(\);/, '여는 자리 — 「이름표 인쇄」를 펴면 첫 칸으로'],
    [/if \(this\.drawing\) this\.body\?\.querySelector<HTMLElement>\('\.draw-form \.nest-input'\)\?\.focus\(\);/, '여는 자리 — 「가공 도면 인쇄」를 펴면 첫 칸으로'],
  ],
  // 유입 ④-1: 파일 주소 창(openurl.ts) — 닫을 때 연 곳으로 돌려주는 초점은 preventScroll
  'app/openurl.ts': [
    [/^\s*first\.focus\(\);$/, '여는 자리 — 파일 주소 창의 첫 칸(다른 사이트 확인 창 「취소」·「주소로 열기」 창 주소 칸)'],
    [/^\s*input\.focus\(\);$/, '받지 않는 주소 — 까닭 글을 단 주소 칸으로(창 안, 고칠 칸)'],
  ],
  'app/panel.ts': [[/retryButton\(\(\) => \(failShown\.delete\(body\), tab\.focus\(\), again\(\)\)\)/, '셈 밖 — 겹쳐 뜨는 것이 아님(패널 받기 실패 「다시 시도」가 그 탭으로 — 탭 줄은 패널 머리)']],
  'app/shortcuts.ts': [
    [/list\[\(i \+ \(e\.shiftKey \? list\.length - 1 : 1\)\) % list\.length\]!\.focus\(\);/, '가둔 Tab(모달 안 닫기 단추 ↔ 본문)'],
    [/^\s*closeBtn\.focus\(\);$/, '여는 자리 — 바로 가기 안내의 닫기 단추'],
  ],
};

describe('357차 (A) 정적 — 돌려주는 focus는 preventScroll', () => {
  it('src/app의 인수 없는 .focus()는 표(OPEN — 여는 자리·화살표 이동·가둔 Tab·셈 밖)뿐, 그 밖의 .focus(…)는 모두 { preventScroll: true }', () => {
    const SRC = join(ROOT, 'src/app');
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => `app/${f.split(sep).join('/')}`);
    expect(files.length).toBeGreaterThan(40);
    const bad: string[] = [];
    let calls = 0;
    for (const f of files) {
      const lines = decomment(readFileSync(join(ROOT, 'src', f), 'utf8')).split('\n');
      const bare = lines.filter((l) => /\.focus\(\)/.test(l));
      const want = OPEN[f] ?? [];
      if (bare.length !== want.length) bad.push(`${f}: 인수 없는 .focus() ${bare.length} — 표 ${want.length}(새 자리면 돌려주는 초점인지 보고 preventScroll 또는 표에 까닭)`);
      else bare.forEach((l, i) => void (want[i]![0].test(l) || bad.push(`${f}: 표 ${i + 1}번 줄과 다름 — ${l.trim().slice(0, 100)}`)));
      for (const l of lines)
        for (const m of l.matchAll(/\.focus\(([^)]*)\)/g)) {
          calls++;
          if (m[1] && m[1] !== '{ preventScroll: true }') bad.push(`${f}: .focus(${m[1]}) — { preventScroll: true }가 아님`);
        }
    }
    expect(bad, bad.join('\n')).toEqual([]);
    // 셈(357차): src/app의 .focus( 부름 29(357차 앞 31 — 메뉴 Esc·뒤로 몸짓의 btn.focus() 둘이 menuBack으로) — 인수 없는 9(표) · preventScroll 20.
    // 유입 ④-1 파일 주소 창(openurl.ts) +3 — 인수 없는 2(표) · preventScroll 1
    // 505차 속성 사전 「… n개 더 보기」(attrview.ts — 새로 보인 첫 칸으로) +1 — preventScroll
    // 548차 장면 탭에서 누른 PageUp·PageDown 뒤 고른 탭으로(app.ts) +1 — preventScroll
    // 556차 그림 저장 창에서 초점이 있던 「장면 틀 안만」 칸이 숨을 때 저장 버튼으로(exporter.ts refit) +1 — preventScroll
    // 559차 3D 파일 저장 창(exportmesh.ts) +2 — 여는 자리(표) 1 · 만드는 동안 숨는 단추 대신 「취소」·「저장」으로 1(preventScroll)
    // 561차 축척이 있는 인쇄(printscale.ts·exporter.ts) +3 — 읽지 못한 축척 칸으로(표) 1 · 「들어가는 축척으로」 단추가 사라질 때 축척 칸으로, 축척을 고를 수 없게 막힐 때 저장 버튼으로 2(preventScroll)
    // 565차 재단 배치(nestview.ts·platesview.ts) +2 — 고칠 칸으로·펴면 첫 칸으로(표)
    // 569차 남은 토막(nestview.ts) +2 — 더한 줄의 첫 칸으로·지운 자리의 다음 단추로(표)
    // 570차 남는 토막 옮겨 적기(nestview.ts) +1 — 펴진 묶음의 머리로(표)
    // 571차 이름표 인쇄(labelview.ts·platesview.ts) +2 — 고칠 칸으로·펴면 첫 칸으로(표)
    // 572차 앞 판의 부품과 견주기(versusview.ts) +1 — 「견준 것 닫기」를 누르면 견주기 단추로(preventScroll)
    // 574차 옆면 재질과 엣지(platesview.ts) +1 — 재질을 고르면 목록을 다시 그린 뒤 그 칸으로(preventScroll)
    // 578차 다시 자를 부품만 앉히기(recut.ts) +2 — 갈래를 바꾸면 다시 그린 그 칸으로 · 「모든 부품으로 바꾸기」 뒤 「고른 부품만…」 단추로(preventScroll)
    // 579차 각재 자르기(barview.ts·platesview.ts) +3 — 고칠 칸으로·펴면 첫 칸으로(표) 2 · 셈하고 다시 그린 「원재 셈하기」 단추로 1(preventScroll)
    // 581차 각재 자르기의 가진 토막(barview.ts) +2 — 더한 줄의 첫 칸으로·지운 자리의 다음 단추로(표)
    // 586차 가공 합계(platesview.ts) +1 — 펴고 접은 뒤 다시 그린 그 단추로(preventScroll)
    // 588차 가공 도면 인쇄(drawview.ts·platesview.ts) +2 — 고칠 칸으로·펴면 첫 칸으로(표)
    // 589차 조립 그림(platesview.ts) +1 — 펴면 막대로, 접으면 그 단추로(preventScroll)
    // 590차 치수 도면(platesview.ts) +1 — 펴면 첫 칸으로, 접으면 그 단추로(preventScroll)
    // 591차 작업 묶음(platesview.ts) +1 — 〃
    // 592차 가구 나누기(platesview.ts 펴고 접기, furnview.ts 안을 나누기·처음 나눈 대로) +3 — 〃
    // 593차 이 파일에서 고친 것(furnview.ts) +2 — 지우면 그 자리에 생기는 「되돌리기」로, 되돌리면 「지우고 처음대로」로(preventScroll)
    // 594차 앞 판의 번호 이어 쓰기(platesview.ts) +1 — 누른 단추가 없어지므로 그 옆의 「견준 것 닫기」로(preventScroll)
    // 595차 고른 부품의 이름표(platesview.ts) +1 — 펴면 첫 칸으로(표), 남은 부품 모두 고르기(nestview.ts) +1 — 다시 그린 그 단추로(preventScroll)
    // 596차 이 배치로 켰습니다와 되돌리기(nestview.ts) +2 — 누른 단추가 없어지므로 그 옆의 단추로(preventScroll), 철물 목록(platesview.ts) +1 — 펴고 접은 그 단추로(preventScroll)
    // 597차 철물 목록(goodsview.ts) +1 — 다시 그린 뒤 고치던 칸으로, 다시 넣기 · 빼기 단추(platesview.ts) +1과 지우기 · 되돌리기(furnview.ts) +2 — 다시 그린 그 단추로(preventScroll)
    // 598차 재료비 셈(costview.ts) +6 — 다시 그린 뒤 치던 칸, 기억한 값으로 바꾼 칸, 지운 줄의 다음, 가져오기와 되돌리기(preventScroll), 그것을 펴고 접는 단추(platesview.ts) +1, 각재 자르기의 남은 각재(barview.ts) +4 — 모두 고르기 · 되돌리기 · 켰습니다 뒤의 단추로(preventScroll)
    // 599차 재단 의뢰표(orderview.ts) +2 — 더한 칸으로(표)와 land(옮기고 지우고 되돌린 뒤의 단추, 다시 그린 뒤 치던 칸 — preventScroll), 그것을 펴고 접는 단추(platesview.ts) +1
    // 600차 도면 한 벌(sheetsview.ts) +1 — land(옮긴 뒤의 단추, 다시 그린 뒤 치던 칸 — preventScroll)
    // 601차 작업장 화면(shopview.ts) +10 — 여는 자리(닫기 단추, 부품의 「목록으로」, 3D의 「작업장 화면으로」), 다시 그린 뒤 누른 단추, 없는 번호의 칸, 닫으면 연 단추나 3D 보기로(모두 preventScroll), 그것을 연 단추(platesview.ts) +1
    // 602차 굳히는 단추(nestview.ts) +1 — 다시 그린 그 단추로(preventScroll)
    // 603차 조립 설명서(stepview.ts) +2 — 옮긴 단계의 단추로, 마지막으로 되돌려 누른 단추를 쓸 수 없으면 곁의 단추로, 그것을 펴고 접는 단추(platesview.ts) +1, 작업장의 차례대로 붙이기(shopview.ts) +2 — 열면 「가구 목록으로」, 돌아오면 누른 단추로(모두 preventScroll)
    // 604차 만들기 전 점검: 3D의 띠에서 「목록으로」면 그 줄로, 「모두 보이기」면 3D 보기로(checkview.ts) +2, 휴대폰에서 패널이 닫히면 띠의 「다음 것」으로 +1, 펴고 접는 단추(platesview.ts) +1(모두 preventScroll)
    // 605차 견적서(quoteview.ts) +4 — 더한 줄의 첫 칸으로(표), 지운 줄의 다음 단추 · 로고를 바꾼 뒤의 단추 · 뺀 뒤의 단추 · 다시 그린 뒤 치던 칸(preventScroll), 그것을 펴고 접는 단추(platesview.ts) +1
    // 606차 포장과 출고: 다시 그린 뒤 고치던 칸(loadview.ts — preventScroll) +1, 그것을 펴고 접는 단추(platesview.ts) +1
    // 608차 설치도: 다시 그린 뒤 고치던 칸이나 옮긴 단추(installview.ts — preventScroll) +1, 그것을 펴고 접는 단추(platesview.ts) +1
    // 609차 여러 현장 함께 재단: 다시 그린 뒤 고치던 칸이나 누른 단추(poolview.ts land — preventScroll) +1, 작업장에서 원판의 칸으로 +1, 그것을 펴고 접는 단추(platesview.ts) +1
    // 610차 가진 재료와 발주: 다시 그린 뒤 고치던 칸이나 누른 단추(stockview.ts land)와 더하는 칸의 잘못 친 칸(preventScroll 뒤 밀어 보임) +2, 그것을 펴고 접는 단추(platesview.ts) +1
    // 611차 나란한 문짝의 무늬 잇기: 다시 그린 뒤 고치던 칸이나 누른 단추, 없어졌으면 「이을 만한 것」(matchview.ts aim — preventScroll) +1
    // 612차 원판을 켜는 차례: 톱의 한계를 고치면 다시 그린 뒤 그 칸(nestview.ts) +1, 작업장의 켜는 차례대로 — 열면 「켰음」, 배치도로 돌아오면 연 단추(shopview.ts) +2(모두 preventScroll)
    // 613차 철물 구멍의 틀: 단추로 펴면 그 단추(platesview.ts), 더한 틀의 이름 칸 · 지운 뒤 되돌리기 · 뺀 뒤 이웃한 단추 · 다시 그린 뒤 고치던 칸(setsview.ts) +5(모두 preventScroll)
    // 614차 크기를 바꾼 가구: 단추로 펴고 접으면 첫 칸이나 그 단추, 지은 가구로 옮기면 「처음 모형으로 돌아가기」, 돌아오면 「이 가구로 보기」(platesview.ts), 다시 그린 뒤 고치던 칸 둘(resizeview.ts) +5(모두 preventScroll)
    // 615차 마감 바꿔 보기: 단추로 펴고 접으면 그 단추(platesview.ts), 다시 그린 뒤 고치던 칸(finishview.ts) +2(모두 preventScroll)
    // 616차 현장 벽에 맞추기: 단추로 펴고 접으면 그 단추(platesview.ts), 다시 그린 뒤 고치던 칸(fitview.ts) +2(모두 preventScroll)
    // 617차 우리 장으로 벽 채우기: 펴고 접으면 그 단추, 지은 부엌을 열면 「처음 모형으로 돌아가기」(platesview.ts), 다시 그린 뒤 고치던 칸(runview.ts) +4(모두 preventScroll). 주석 지우기를 고쳐 다시 보인 견적서의 로고 빼기가 그 하나다
    // 618차 검토: 읽지 못한 칸으로(checkview.ts — 표) +1
    // 619차 작업장의 QR로 찾기와 단계 더하기(shopview.ts) +6 — 읽는 자리의 제목으로, 그만두면 「QR로 찾기」, 「번호를 치기」면 번호의 칸, 한 장의 「다음 할 일」, 못 받은 이름의 칸, 단계를 더하거나 뺀 다음의 칸. 사진에 이름표가 여럿이면 그 첫째(scan.ts) +1(모두 preventScroll)
    // 619차 누르는 중에 미룬 그리기(press.ts) +1 — 새로 그린 데의 같은 칸으로(preventScroll)
    // 620차 공정 시간과 납기: 펴고 접으면 그 단추(platesview.ts), 답을 다시 그린 뒤 보던 단추나 날 · 날짜의 줄을 더하거나 뺀 다음의 칸 · 걸린 시간을 적은 다음의 칸(leadview.ts) +4(모두 preventScroll)
    // 621차 다시 만들기: 다시 그린 뒤 보던 칸 · 잘못된 칸 · 다 된 다음의 인쇄 단추(remakeview.ts), 여는 제목과 돌아온 단추 · 기록을 뺀 다음(shopview.ts) +6(모두 preventScroll)
    // 622차 칠하기와 사이에 끼울 공정: 펴고 접으면 그 단추(platesview.ts), 고친 묶음 · 답을 다시 그린 뒤 보던 칸(paintview.ts) 둘, 끼운 공정을 다시 그린 뒤의 칸(leadview.ts) +4(모두 preventScroll)
    // 623차 문의 경첩과 쇼바: 펴고 접으면 그 단추, 구멍의 틀을 열면 그 첫 칸(platesview.ts), 표를 다시 그린 뒤 보던 칸 · 더한 줄의 첫 칸 · 답을 다시 그린 뒤 보던 칸(hingeview.ts) +5(모두 preventScroll)
    // 624차 라우터 프로그램: 공구를 더하면 그 지름 칸(표), 칸 묶음을 다시 그린 뒤 보던 칸 · 공구를 지운 다음의 단추 · 답을 다시 그린 뒤 보던 단추(routeview.ts) +4
    // 625차 콘센트와 전선 구멍, 서랍과 레일: 펴고 접으면 그 단추 둘(platesview.ts), 다시 그린 뒤 보던 칸(holeview.ts), 표를 다시 그린 뒤 보던 칸 · 더한 줄이나 산 레일의 단추 · 답을 다시 그린 뒤 보던 칸(railview.ts) +6(모두 preventScroll)
    // 626차 가구마다 확인: 펴고 접으면 그 단추와 눌러 간 화면의 단추(platesview.ts), 눌러 간 줄이나 칸(checkview.ts 둘 · hingeview.ts 둘 · railview.ts 둘 · fitview.ts), 다시 그린 뒤 보던 단추(surveyview.ts) +10(모두 preventScroll)
    // 627차 상판을 나누고 잇기: 펴고 접으면 그 단추(platesview.ts), 다시 그린 뒤 보던 칸(topview.ts) +2(모두 preventScroll)
    // 628차 고친 가구를 한 번 더 고치기: 하나를 뺀 다음의 단추, 고칠 절을 연 그 단추(platesview.ts) +2(모두 preventScroll)
    // 630차 가전이 들어갈 자리: 펴고 접으면 그 단추(platesview.ts), 접는 묶음을 다시 그린 뒤 보던 칸 · 더하거나 뺀 다음의 칸 · 답을 다시 그린 뒤 보던 단추 · 눌러 간 줄(nicheview.ts) +5(모두 preventScroll)
    // 631차 벽에 다는 장의 고정: 펴고 접으면 그 단추(platesview.ts), 접는 묶음을 다시 그린 뒤 보던 칸 · 더하거나 뺀 다음의 칸 · 답을 다시 그린 뒤 보던 단추 · 눌러 간 줄(hangview.ts) +5(모두 preventScroll)
    // 632차 가구 속의 조명: 펴고 접으면 그 단추(platesview.ts), 접는 묶음을 다시 그린 뒤 보던 칸 · 더하거나 뺀 다음의 칸 · 답을 다시 그린 뒤 보던 단추(lightview.ts) +4(모두 preventScroll)
    // 633차 위에서 놓는 인덕션과 개수대: 펴고 접으면 그 단추(platesview.ts), 접는 묶음을 다시 그린 뒤 보던 칸 · 더하거나 뺀 다음의 칸 · 답을 다시 그린 뒤 보던 단추 · 누른 줄의 칸(dropview.ts) +5, 가구마다 확인에서 온 조명의 칸(lightview.ts) +1(모두 preventScroll)
    // 634차 이어진 장의 폭 나누기: 펴고 접으면 그 단추(platesview.ts), 다시 그린 뒤 보던 칸이나 단추 · 지어 본 다음의 여는 단추(rowview.ts의 land 한 자리) +2(모두 preventScroll)
    // 635차 SketchUp으로 되돌리기: 펴고 접으면 그 단추(platesview.ts), 만든 다음의 저장 단추 · 다시 그린 뒤 보던 단추(backview.ts) +4(모두 preventScroll)
    // 636차 앞판의 줄과 틈 맞추기: 펴고 접으면 그 단추(platesview.ts), 다시 그린 뒤 보던 칸이나 단추 · 지어 본 다음의 여는 단추(frontview.ts의 land 한 자리) +2(모두 preventScroll)
    // 638차 장 안의 선반 · 서랍 · 칸막이: 펴고 접으면 그 단추(platesview.ts), 다시 그린 뒤 보던 칸이나 단추(insideview.ts의 land 한 자리) +2(모두 preventScroll)
    // 637차 짠 문의 홈과 장부: 펴고 접으면 그 단추(platesview.ts), 다시 그린 뒤 보던 칸이나 단추 · 지어 본 다음의 여는 단추(doorview.ts의 land 한 자리) +2(모두 preventScroll)
    expect(calls).toBe(234);
    for (const rows of Object.values(OPEN)) for (const [, why] of rows) expect(why.length).toBeGreaterThan(8);
  });
});
