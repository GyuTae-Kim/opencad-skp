// @vitest-environment jsdom
/**
 * 297차: 테마(밝음·어두움·고대비)가 열린 채 바뀔 때 견딤 감사(NC 283·DWG 406차와 같은 주제).
 * 사용자는 앱을 연 채 운영 체제 테마를 바꾸거나(해 질 녘 자동 어두움 — prefers-color-scheme change, 고대비 켜기 — forced-colors change),
 * 앱 안에서 테마를 고르거나(setThemeChoice), 다른 탭에서 고른다(storage 사건 — 이 탭은 따라가지 않는다: 268·288차 둠).
 * (가) 바뀐 뒤 3D 보기에 넘긴 테마와 덧그림(측정 점·선의 테두리 — 글자 색과 반대 밝기를 SVG 속성에 박는다)이 새 테마로 —
 *     치수 끝 표시 조각(dimmarks)을 받지 못한 상태에서도(덧그림을 다시 그리는 길이 그 조각의 곁길뿐이면 옛 테두리가 남는다),
 * (나)(다) 메뉴·바로 가기 안내·그림 저장 창을 연 채 테마·고대비가 바뀌어도 닫히지 않고 초점 그대로, 인라인 색은 모형·축 색 칸뿐,
 * (라) 바뀜 한 번에 뷰어 테마·바탕 넘기기 한 번·덧그림 한 번·저장소 쓰기 0, 한 그림 틀 안 여러 바뀜도 다시 그리기 한 번, 문서를 다시 열어도 미디어 질의 듣개 그대로,
 * (마) 이 탭 테마 = 이 탭에서 고른 것 ?? 시스템 — NC 283차 꼴(다른 탭이 고른 저장 값 때문에 시스템 바뀜까지 무시해 옛 테마로 남음)이 없고, 고른 것은 시스템 바뀜이 덮지 않는다.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀·가짜 matchMedia — resize296 꼴). jsdom은 color를 상속하지 않아, 덧그림 측정 묶음(g.measure)의 글자 색을
 * 앱 CSS(styles.css --text: 어두움 #e8ebf0 · 밝음 #1d2530)를 data-theme로 고르는 getComputedStyle 흉내로 준다.
 * 판정 표: .runtime/r297/progress.md(T1~T12 — T2 고침).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { THEME_KEY, readStoredTheme, resolveTheme } from '../../src/app/theme';
import { viewerTheme } from '../../src/app/backdrop';
import { haloFor, tapeResult } from '../../src/app/measure';
import { SkpViewerApp } from '../../src/app/app';

const SRC = resolve(__dirname, '../../src/app');

// ───────────────────────── 시스템 설정 흉내 ─────────────────────────

/** 운영 체제 테마·고대비(넓은 마우스 화면, 움직임 줄이기 — 코어가 장면을 움직이지 않게) */
const sys = { dark: false, forced: false };
const evalQuery = (q: string): boolean =>
  /prefers-color-scheme:\s*dark/.test(q)
    ? sys.dark
    : /prefers-color-scheme:\s*light/.test(q)
      ? !sys.dark
      : /forced-colors:\s*active|prefers-contrast:\s*more/.test(q)
        ? sys.forced
        : /prefers-reduced-motion:\s*reduce/.test(q);

type MqlListener = (e: { matches: boolean; media: string }) => void;
const mqls: FakeMql[] = [];
class FakeMql {
  onchange: MqlListener | null = null;
  private readonly fns = new Set<MqlListener>();
  private last: boolean;
  constructor(readonly media: string) {
    this.last = evalQuery(media);
    mqls.push(this);
  }
  get matches(): boolean {
    return evalQuery(this.media);
  }
  get size(): number {
    return this.fns.size + (this.onchange ? 1 : 0);
  }
  addEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.add(f);
  }
  removeEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.delete(f);
  }
  addListener(f: MqlListener): void {
    this.fns.add(f);
  }
  removeListener(f: MqlListener): void {
    this.fns.delete(f);
  }
  dispatchEvent(): boolean {
    return true;
  }
  update(): void {
    const m = this.matches;
    if (m === this.last) return;
    this.last = m;
    const e = { matches: m, media: this.media };
    for (const f of [...this.fns]) f(e);
    this.onchange?.(e);
  }
}
/** 운영 체제 밝기를 바꾼다(맞음이 바뀐 미디어 질의마다 change) */
function setSystemDark(dark: boolean): void {
  sys.dark = dark;
  for (const m of [...mqls]) m.update();
}
function setForced(on: boolean): void {
  sys.forced = on;
  for (const m of [...mqls]) m.update();
}
/** 미디어 질의마다 change 듣개 수(듣개가 있는 것만) */
function listeners(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of mqls) if (m.size) out[m.media] = (out[m.media] ?? 0) + m.size;
  return out;
}

/** 앱 CSS 글자 색(styles.css :root --text — 어두움 #e8ebf0, 밝음 #1d2530) */
const INK = { dark: 'rgb(232, 235, 240)', light: 'rgb(29, 37, 48)' } as const;
const pageTheme = (): 'dark' | 'light' => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark');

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
/** 걸린 그림 틀을 다 돌린다(그림 틀이 다음 틀을 걸면 그것도 — 열 번까지, 시계 기다림 아님) */
function drain(): void {
  for (let i = 0; i < 10 && frames.size; i++) frame();
}

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 실제 앱 ─────────────────────────

type Theme = 'light' | 'dark';
interface Inner {
  doc: SkpDoc | null;
  theme: Theme;
  themeStored: Theme | null;
  backdrop: Parameters<typeof viewerTheme>[1];
  viewer: ({ canvas: HTMLCanvasElement; getCamera(): { target: readonly number[] }; setTheme(t?: unknown): void; setBackground(b: unknown): void; dispose(): void } & Record<string, unknown>) | null;
  overlay: { paintNow(): void; invalidate(): void } | null;
  marks: unknown;
  measureTool: { mode: string | null; setResult(r: unknown): void; dispose(): void } | null;
  menu: HTMLElement | null;
  exportDialog: { isOpen: boolean } | null;
  shortcutsClose: (() => void) | null;
  els: { themeBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setThemeChoice(c: 'system' | Theme): void;
  toggleMeasure(on?: boolean): void;
  openShortcuts(): void;
  savePng(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

const named = (el: Element | null | undefined): string => (!el || el === document.body ? 'body' : `${el.localName}.${(el as HTMLElement).className}`);
/** 측정 점 테두리(글자 색과 반대 밝기 — SVG stroke 속성에 박힌 색) */
const pointHalos = (): string[] => [...document.querySelectorAll('g.measure circle.measure-point')].map((c) => c.getAttribute('stroke') ?? '');
/** 인라인 style로 박은 색(모형 색 견본·잠글 방향 축 색 점·파일 글 색 라벨은 그대로가 맞다 — T5) */
const inlineColors = (): string[] =>
  [...document.body.querySelectorAll<HTMLElement>('[style]')]
    .filter((el) => /(?:^|;)\s*(?:color|background(?:-color)?|border(?:-[a-z]+)?-color|fill|stroke)\s*:/i.test(el.getAttribute('style') ?? '') && !el.closest('.swatch, .mb-lockswatch, .anno-label'))
    .map((el) => `${named(el)}「${el.getAttribute('style')}」`);

describe('297차: 실제 앱 — 테마·고대비가 열린 채 바뀌어도 그린 색·열린 것·따르는 것이 어긋나지 않는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [
      import('../../src/app/measure'),
      import('../../src/app/dimmarks'),
      import('../../src/app/release'),
      import('../../src/app/attrview'),
      import('../../src/app/exporter'),
      import('../../src/app/shortcuts'),
    ])
      await m;
    localStorage.removeItem(THEME_KEY);
    vi.stubGlobal('ResizeObserver', class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    });
    vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.set(++frameId, cb);
      return frameId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
    // 덧그림 측정 묶음의 글자 색만 앱 CSS 꼴로(그 밖은 jsdom 그대로 — jsdom 22에는 SVGGElement가 없어 요소 이름·클래스 속성으로 가린다)
    const realStyle = globalThis.getComputedStyle;
    vi.stubGlobal('getComputedStyle', (el: Element, p?: string | null): CSSStyleDeclaration =>
      el.localName === 'g' && el.getAttribute('class') === 'measure' ? ({ color: INK[pageTheme()] } as CSSStyleDeclaration) : realStyle(el, p),
    );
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
    const ownSIV = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Element.prototype.scrollIntoView = () => {};
    undo.push(() => (ownSIV ? Object.defineProperty(Element.prototype, 'scrollIntoView', ownSIV) : Reflect.deleteProperty(Element.prototype, 'scrollIntoView')));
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
    await until(() => !!a.measureTool && !!a.marks, '측정 도구·치수 끝 표시 조각');
    const cv = a.viewer!.canvas;
    Object.defineProperty(cv, 'clientWidth', { configurable: true, get: () => 1024 });
    Object.defineProperty(cv, 'clientHeight', { configurable: true, get: () => 668 });
    await a.setDoc(sampleDoc());
    drain();
    await settle();
    drain();
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    localStorage.removeItem(THEME_KEY);
    delete document.documentElement.dataset.theme;
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    frames.clear();
    mqls.length = 0;
    sys.dark = false;
    sys.forced = false;
  });

  it('(가) 시스템 바뀜·앱에서 고름 뒤 3D 보기에 넘긴 테마와 측정 점 테두리가 새 테마로 — 치수 끝 표시 조각을 받지 못한 상태에서도', async () => {
    const bad: string[] = [];
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자를 켜는 중');
    const t = a.viewer!.getCamera().target;
    a.measureTool!.setResult(tapeResult([t[0]!, t[1]!, t[2]!], [t[0]! + 10, t[1]!, t[2]!]));
    drain();
    if (!pointHalos().length) bad.push('시험 틀: 측정 점이 그려지지 않음');
    const st = vi.spyOn(a.viewer!, 'setTheme');
    // 차례마다 테마가 바뀐다: 시스템 밝음·고른 것 없음에서 시작
    const steps: [string, () => void][] = [
      ['시스템 어두움', () => setSystemDark(true)],
      ['앱에서 밝음 고름', () => a.setThemeChoice('light')],
      ['앱에서 시스템 따르기 고름', () => a.setThemeChoice('system')],
      ['시스템 밝음', () => setSystemDark(false)],
    ];
    const marks = a.marks;
    try {
      for (const withMarks of [true, false]) {
        const tag = withMarks ? '치수 끝 표시 조각 있음' : '치수 끝 표시 조각을 받지 못함';
        a.marks = withMarks ? marks : null;
        for (const [name, run] of steps) {
          const was = a.theme;
          st.mockClear();
          run();
          drain();
          const at = `${tag} · ${name}`;
          if (a.theme === was) bad.push(`${at}: 시험 틀 — 테마가 바뀌지 않음(${was})`);
          if (pageTheme() !== a.theme) bad.push(`${at}: data-theme ${document.documentElement.dataset.theme} — ${a.theme}이어야`);
          const sent = st.mock.calls.at(-1)?.[0];
          if (JSON.stringify(sent) !== JSON.stringify(viewerTheme(a.theme, a.backdrop))) bad.push(`${at}: 뷰어에 넘긴 테마 ${JSON.stringify(sent)}`);
          const want = haloFor(INK[a.theme]);
          const got = pointHalos();
          if (!got.length || got.some((s) => s !== want)) bad.push(`${at}: 측정 점 테두리 ${got.join(',') || '없음'} — ${want}이어야(${a.theme} 테마 글자 색의 반대 밝기 — 옛 테마 테두리가 남음)`);
          if (a.measureTool?.mode !== 'tape') bad.push(`${at}: 테마 바뀜에 측정이 꺼짐(${a.measureTool?.mode})`);
        }
      }
    } finally {
      a.marks = marks;
      st.mockRestore();
      a.toggleMeasure(false);
      drain();
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
    expect(bad).toEqual([]);
  });

  it('(나)(다) 앱 설정 메뉴·바로 가기 안내·그림 저장 창을 연 채 테마·고대비가 바뀌어도 닫히지 않고 초점 그대로, 인라인 색은 모형·축 색 칸뿐', async () => {
    const bad: string[] = [];
    const changes: [string, () => void][] = [
      ['시스템 어두움', () => setSystemDark(true)],
      ['고대비 켬', () => setForced(true)],
      ['고대비 끔', () => setForced(false)],
      ['시스템 밝음', () => setSystemDark(false)],
    ];
    const through = (what: string, open: () => boolean): void => {
      const f = document.activeElement;
      for (const [name, run] of changes) {
        run();
        drain();
        const at = `${what} · ${name}`;
        if (!open()) bad.push(`${at}: 닫힘`);
        if (document.activeElement !== f) bad.push(`${at}: 초점 ${named(f)} → ${named(document.activeElement)}`);
        const ink = inlineColors();
        if (ink.length) bad.push(`${at}: 인라인 색 ${ink.join(' · ')}`);
      }
    };
    // 앱 설정 메뉴(테마 고르기가 든 메뉴)
    const btn = a.els.themeBtn;
    btn.focus();
    btn.click();
    const menu = a.menu;
    if (!menu || !menu.contains(document.activeElement)) bad.push('시험 틀: 앱 설정 메뉴가 열리지 않음·메뉴 안 초점 아님');
    else through('앱 설정 메뉴', () => a.menu === menu && menu.isConnected);
    if (a.menu) btn.click();
    // 바로 가기 안내
    a.openShortcuts();
    await until(() => !!a.shortcutsClose, '바로 가기 안내가 열리기를');
    const box = document.querySelector<HTMLElement>('.sc-box');
    if (!box || !box.contains(document.activeElement)) bad.push(`시험 틀: 바로 가기 안내 안 초점 아님(${named(document.activeElement)})`);
    else through('바로 가기 안내', () => !!a.shortcutsClose && box.isConnected);
    a.shortcutsClose?.();
    // 그림 저장 창
    a.savePng();
    await until(() => !!a.exportDialog?.isOpen, '그림 저장 창이 열리기를');
    const dlg = document.querySelector<HTMLElement>('.export-dialog');
    if (!dlg || !dlg.contains(document.activeElement)) bad.push(`시험 틀: 그림 저장 창 안 초점 아님(${named(document.activeElement)})`);
    else through('그림 저장 창', () => !!a.exportDialog?.isOpen && dlg.isConnected);
    dlg?.querySelector<HTMLButtonElement>('.ex-head button')?.click();
    expect([frameErrors, uncaught]).toEqual([[], []]);
    expect(bad).toEqual([]);
  });

  it('(라) 바뀜 한 번에 뷰어 테마·바탕 한 번·덧그림 한 번·저장소 쓰기 0, 한 그림 틀 안 열 번 바뀜도 다시 그리기 한 번, 문서를 세 번 다시 열어도 미디어 질의 듣개 그대로', async () => {
    const bad: string[] = [];
    drain();
    const ov = a.overlay!;
    const paint = ov.paintNow.bind(ov);
    let paints = 0;
    ov.paintNow = () => {
      paints++;
      paint();
    };
    const st = vi.spyOn(a.viewer!, 'setTheme');
    const sb = vi.spyOn(a.viewer!, 'setBackground');
    const si = vi.spyOn(Storage.prototype, 'setItem');
    const ri = vi.spyOn(Storage.prototype, 'removeItem');
    try {
      const r0 = frameId;
      setSystemDark(!sys.dark);
      const one = frameId - r0;
      const calls = [st.mock.calls.length, sb.mock.calls.length];
      drain();
      if (calls[0] !== 1 || calls[1] !== 1) bad.push(`바뀜 한 번에 뷰어 setTheme ${calls[0]}·setBackground ${calls[1]}번(한 번씩이어야)`);
      if (paints !== 1) bad.push(`바뀜 한 번 뒤 덧그림 ${paints}번(한 번이어야)`);
      paints = 0;
      const r1 = frameId;
      for (let i = 0; i < 10; i++) setSystemDark(!sys.dark);
      const ten = frameId - r1;
      drain();
      if (ten > one) bad.push(`한 그림 틀 안 바뀜 열 번에 그림 틀 요청 ${ten}(한 번 바뀜은 ${one} — 모이지 않음)`);
      if (paints !== 1) bad.push(`한 그림 틀 안 바뀜 열 번 뒤 덧그림 ${paints}번(한 번이어야)`);
      const writes = si.mock.calls.length + ri.mock.calls.length;
      if (writes) bad.push(`시스템 테마 바뀜에 저장소 쓰기 ${writes}번`);
    } finally {
      Reflect.deleteProperty(ov, 'paintNow');
      for (const s of [st, sb, si, ri]) s.mockRestore();
    }
    if (sys.dark) setSystemDark(false);
    drain();
    // 거듭 열기: 문서를 세 번 다시 열어도 미디어 질의 change 듣개가 늘지 않는다(시스템 테마 듣개는 앱 평생 하나)
    const before = listeners();
    for (let i = 0; i < 3; i++) {
      await a.setDoc(sampleDoc());
      drain();
    }
    await settle();
    drain();
    const after = listeners();
    if (JSON.stringify(after) !== JSON.stringify(before)) bad.push(`다시 열기 세 번 뒤 듣개 ${JSON.stringify(after)} — 전 ${JSON.stringify(before)}`);
    if (after['(prefers-color-scheme: dark)'] !== 1) bad.push(`시스템 테마 듣개 ${after['(prefers-color-scheme: dark)'] ?? 0}개(하나여야)`);
    expect([frameErrors, uncaught]).toEqual([[], []]);
    expect(bad).toEqual([]);
  });

  it('(마) 이 탭 테마 = 이 탭에서 고른 것 ?? 시스템 — 다른 탭이 고른 저장 값 때문에 시스템 바뀜을 무시하지 않고(NC 283차 꼴), 고른 것은 시스템 바뀜·막힌 저장소에도 그대로', () => {
    const bad: string[] = [];
    let mine: Theme | null = null;
    const check = (at: string): void => {
      const want = mine ?? (sys.dark ? 'dark' : 'light');
      if (a.theme !== want || pageTheme() !== want) bad.push(`${at}: 이 탭 테마 ${a.theme}(data-theme ${document.documentElement.dataset.theme}) — ${want}이어야(이 탭에서 고른 것 ${mine ?? '없음'} · 시스템 ${sys.dark ? '어두움' : '밝음'})`);
    };
    /** 다른 탭이 테마를 고른다(저장소를 바꾸고 이 탭에 storage 사건 — 앱은 듣지 않는다) */
    const otherTab = (v: Theme | null): void => {
      const old = localStorage.getItem(THEME_KEY);
      if (v) localStorage.setItem(THEME_KEY, v);
      else localStorage.removeItem(THEME_KEY);
      window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, oldValue: old, newValue: v, storageArea: localStorage }));
    };
    a.setThemeChoice('system');
    if (sys.dark) setSystemDark(false);
    check('시작(시스템 밝음·고른 것 없음)');
    // NC 283차 꼴: 다른 탭이 어두움을 고른 뒤 시스템도 어두움 → 이 탭은 어두움(새로 고친 뒤와 같다)
    otherTab('dark');
    check('다른 탭이 어두움을 고름(따라가지 않음 — 268·288차 둠)');
    setSystemDark(true);
    check('그 뒤 시스템 어두움');
    const reload = resolveTheme(readStoredTheme(), sys.dark);
    if (a.theme !== reload) bad.push(`그 뒤 시스템 어두움: 이 탭 ${a.theme} — 새로 고치면 ${reload}(NC 283차 꼴 — 시스템도 고른 것도 아닌 옛 테마)`);
    setSystemDark(false);
    check('다시 시스템 밝음(이 탭은 시스템 — 다른 탭 고름은 다시 열 때 읽음)');
    // 이 탭에서 고른 것: 시스템 바뀜이 덮지 않고 그때 일(뷰어 테마 넘기기·저장소 쓰기)도 없다
    a.setThemeChoice('dark');
    mine = 'dark';
    check('이 탭에서 어두움 고름');
    const st = vi.spyOn(a.viewer!, 'setTheme');
    const si = vi.spyOn(Storage.prototype, 'setItem');
    const ri = vi.spyOn(Storage.prototype, 'removeItem');
    try {
      setSystemDark(true);
      setSystemDark(false);
      check('고른 뒤 시스템 어두움 → 밝음');
      if (st.mock.calls.length || si.mock.calls.length || ri.mock.calls.length) bad.push(`고른 뒤 시스템 바뀜에 뷰어 테마 ${st.mock.calls.length}·저장소 쓰기 ${si.mock.calls.length + ri.mock.calls.length}번(0이어야)`);
    } finally {
      for (const s of [st, si, ri]) s.mockRestore();
    }
    otherTab(null);
    setSystemDark(true);
    check('다른 탭이 시스템 따르기를 고른 뒤 시스템 어두움(이 탭에서 고른 것 그대로)');
    setSystemDark(false);
    // 저장소가 막혀도(쓰기가 던짐) 이 탭에서 고른 것은 이 탭에서 그대로
    const fail = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    try {
      a.setThemeChoice('light');
      mine = 'light';
    } finally {
      fail.mockRestore();
    }
    setSystemDark(true);
    check('저장소가 막힌 채 밝음을 고른 뒤 시스템 어두움');
    setSystemDark(false);
    a.setThemeChoice('system');
    mine = null;
    check('끝 — 시스템 따르기');
    drain();
    expect([frameErrors, uncaught]).toEqual([[], []]);
    expect(bad).toEqual([]);
  });
});

describe('297차 소스 글 — 색을 읽는 자리와 테마 바뀜 길', () => {
  const files = readdirSync(SRC).filter((f) => f.endsWith('.ts'));
  const text = (f: string): string => readFileSync(join(SRC, f), 'utf8');
  const count = (re: RegExp): Record<string, number> =>
    Object.fromEntries(files.map((f): [string, number] => [f, text(f).match(re)?.length ?? 0]).filter(([, n]) => n > 0));
  it('getComputedStyle은 표에 든 아홉 자리뿐(그림 저장 넷 — 저장하는 때 읽음, 537차부터 라벨 대체 글꼴 --font도, 측정 둘 — 열 간격·덧그림 테두리), 측정 테두리 캐시는 그리기마다 비우고, 고대비·대비를 JS가 쥐지 않으며, 시스템 테마 듣개는 한 줄', () => {
    // 새 자리를 더하면 테마가 바뀐 뒤 그 값을 다시 읽는지 판정해 이 표와 progress 표(T1~T12)에 더한다
    // 561차 +2: 견주기 탭의 오가는 줄이 붙어 있는지(색 아님), 축척이 있는 인쇄의 글꼴 --font(인쇄하는 때 읽음)
    // 603차 +1: 조립 설명서의 단계를 굴리는 칸 찾기(overflow-y — 색 아님)
    expect(count(/getComputedStyle\(/g)).toEqual({ 'compareview.ts': 1, 'exporter.ts': 4, 'measure.ts': 2, 'printscale.ts': 1, 'stepview.ts': 1 });
    const m = text('measure.ts');
    expect(m.match(/this\.haloNow \?\?=/g)?.length).toBe(1);
    expect(m).toMatch(/private paint\(f: ViewFrame\): void \{\n\s*this\.haloNow = null;/);
    // 고대비(forced-colors)·대비 바뀜은 styles.css 고대비 덩이(274차)가 맡는다 — JS가 상태를 쥐면 바뀜 도중 어긋난다
    expect(count(/forced-colors|prefers-contrast/g)).toEqual({});
    expect(count(/prefers-color-scheme: dark\)'\)\?\.addEventListener\('change'/g)).toEqual({ 'app.ts': 1 });
  });
});
