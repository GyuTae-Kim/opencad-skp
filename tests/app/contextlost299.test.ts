// @vitest-environment jsdom
/**
 * 299차: 그래픽 문맥(WebGL) 잃음·되찾음 견딤 감사 — 잃은 동안·되찾는 동안 사용자가 하는 일(NC 285·STEP 297차와 같은 주제).
 * 휴대폰이 앱을 뒤로 보냈다 돌아올 때·잠자기에서 깰 때·GPU 드라이버가 다시 시작될 때·탭이 많아 브라우저가 오래된 문맥을 거둘 때 3D 보기 문맥이 사라진다.
 * 27~62·103·261차는 ContextWatch(release.ts) 길을 다뤘다 — 이번에는 그동안 사용자가 하는 일을 훑는다.
 * (가) 잃은 동안 일(고르기·마우스 올림·줄자·측정값 칸·안내선·단면·장면·걷기·카메라·태그·보기 꼴·테마·다른 탭에서 돌아옴·그림 저장·인쇄·새 문서)이
 *     잡히지 않은 오류·남은 바쁨 없이 되고, 코어가 거절하는 그림 저장은 알기 쉬운 알림 하나(잃음 안내와 겹쳐 두 번 말하지 않음), 그 밖에는 잃음 안내가 떠 있다 —
 *     잃은 동안 연 새 문서가 잃음 안내를 닫아 빈 3D 보기에 아무 안내가 없던 것을 299차가 고쳤다(release.ts setSource),
 * (나) 되찾은 뒤 앱 상태(snapshot — 카메라·고른 것·측정·안내선·단면·장면·태그·보기 꼴·테마·라벨 가림)가 그 일 뒤와 같다,
 * (다) 잃고 되찾기를 거듭해도 잃음 안내는 한 번씩·끝에 남지 않고, 그 글은 보이는 마디 하나·알림 영역 하나에만 있다(NC 285차 꼴 — SKP는 알림 칸 하나),
 * (라) 거듭할 때마다 듣개·되풀이 시계·워커·object URL·저장소 쓰기·장면 다시 걸기가 늘지 않는다(놓아 올린 문서는 손질 워커를 차례마다 끝낸다),
 * (마) 메뉴·바로 가기 안내·그림 저장 창을 연 채 잃고 되찾아도 열린 채·초점 그대로.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — theme297 꼴)은 캔버스에 webglcontextlost·webglcontextrestored를 보내 실제 코어가 잃고 되찾게 하고,
 * 놓아 올린 문서의 길은 가짜 뷰어(release.test 꼴)로 본다. 판정 표: .runtime/r299/progress.md(C1~C20).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { ContextRestoreNeed, TextureSource, TextureUpdate } from 'opencad-viewer3d';
import type { Scene3d } from 'opencad-viewer3d/types';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene, type SkpTextureInfo } from '../../src/index';
import { createDoc, type Selection, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { CONTEXT_LOST_TITLE, ContextWatch, RESTORE_TITLE, type ContextUi, type WatchViewer } from '../../src/app/release';
import type { HeldTexture, RecolorRequest, RecolorResult } from '../../src/app/protocol';
import { tapeResult } from '../../src/app/measure';
import { SkpViewerApp } from '../../src/app/app';

/** 그림 저장이 거절됐을 때 앱 알림 제목(app.ts 그림 저장 notify)과 코어 글(0.114.0 — 잃은 동안 toBlob) */
const SAVE_FAIL = '그림을 저장하지 못했습니다';
const NO_GL_TEXT = '3D 보기 문맥이 없어 그림을 만들 수 없습니다';

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
/** 걸린 그림 틀을 다 돌린다(그림 틀이 다음 틀을 걸면 그것도 — 열 번까지, 시계 기다림 아님) */
function drain(): void {
  for (let i = 0; i < 10 && frames.size; i++) {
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

const ptr = (type: string, init: MouseEventInit & { pointerType: string; pointerId: number }): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId, isPrimary: true });

// ───────────────────────── 실제 앱 ─────────────────────────

interface NoticeSnap {
  kind: string;
  title: string;
  text: string;
}
interface Inner {
  doc: SkpDoc | null;
  busy: boolean;
  viewer: ({ canvas: HTMLCanvasElement; getCamera(): { target: readonly number[] }; setScene(...x: unknown[]): void; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { mode: string | null; setResult(r: unknown): void; dispose(): void } | null;
  ctxWatch: ContextWatch | null;
  menu: HTMLElement | null;
  exportDialog: { isOpen: boolean; close(): void } | null;
  shortcutsClose: (() => void) | null;
  vcb: { input: HTMLInputElement; submit(): void };
  els: { themeBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  snapshot(): object;
  select(s: Selection | null): void;
  toggleMeasure(on?: boolean): void;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  applyPage(i: number): number;
  setWalk(on: boolean): void;
  setView(v: string): void;
  setTagVisible(name: string, on: boolean): void;
  setRenderMode(m: string): void;
  setThemeChoice(c: 'system' | 'light' | 'dark'): void;
  savePng(): void;
  openShortcuts(): void;
  closeNotice(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const onWinError = (e: Event): void => void uncaught.push(`창 오류: ${String((e as ErrorEvent).error ?? (e as ErrorEvent).message)}`);
const onWinRejection = (e: Event): void => void uncaught.push(`창 약속 거부: ${String((e as PromiseRejectionEvent).reason)}`);
const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
let a: Inner;
let workersMade = 0;
let urlsMade = 0;

const named = (el: Element | null | undefined): string => (!el || el === document.body ? 'body' : `${el.localName}.${(el as HTMLElement).className}`);
const glCanvas = (): HTMLCanvasElement => a.viewer!.canvas;
/** 브라우저가 3D 보기 문맥을 거둔다·되돌려 준다(실제 코어 viewer.ts의 캔버스 듣개가 받는다) */
const loseGl = (): boolean => glCanvas().dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
const regainGl = (): boolean => glCanvas().dispatchEvent(new Event('webglcontextrestored'));
const noticeNow = (): NoticeSnap | null => (a.snapshot() as { notice: NoticeSnap | null }).notice;
const graphicsNow = (): string => (a.snapshot() as { graphics: string }).graphics;
/** 되찾기와 함께 바뀌는 것(알림·문맥 상태·다시 준 기록)을 뺀 앱 상태 — 칸마다 JSON 글 */
const VOLATILE = new Set(['notice', 'graphics', 'restore']);
function stateOf(): Record<string, string> {
  return Object.fromEntries(
    Object.entries(a.snapshot())
      .filter(([k]) => !VOLATILE.has(k))
      .map(([k, v]): [string, string] => [k, JSON.stringify(v)]),
  );
}
function stateDiff(was: Record<string, string>, now: Record<string, string>): string[] {
  return [...new Set([...Object.keys(was), ...Object.keys(now)])].filter((k) => was[k] !== now[k]).map((k) => `${k} ${was[k]} → ${now[k]}`);
}
/** 이 글을 바로 든 보이는 마디(숨김·aria-hidden 밖) 수와 그 마디가 든 알림 영역 수 — 화면 읽기가 이 글을 몇 번 만나는지 */
function readable(text: string): { shown: number; live: number } {
  const els = [...document.body.querySelectorAll('*')].filter(
    (el) => [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').includes(text)) && !el.closest('[hidden], [aria-hidden="true"]'),
  );
  const live = new Set(els.map((el) => el.closest('[aria-live]:not([aria-live="off"]), [role="status"], [role="alert"], [role="log"]')).filter((x) => !!x));
  return { shown: els.length, live: live.size };
}
/** ContextWatch가 앱에 띄우라 한 안내(제목) — 앱 ContextUi 객체(app.ts watchContext)를 감싼다 */
function watchUi(): { shows: string[]; hides: () => number; stop: () => void } {
  const ui = (a.ctxWatch as unknown as { ui: ContextUi }).ui;
  const real = ui.show.bind(ui);
  const shows: string[] = [];
  const show = vi.spyOn(ui, 'show').mockImplementation((kind, title, text) => {
    shows.push(title);
    real(kind, title, text);
  });
  const hide = vi.spyOn(ui, 'hide');
  return {
    shows,
    hides: () => hide.mock.calls.length,
    stop: () => {
      show.mockRestore();
      hide.mockRestore();
    },
  };
}

describe('299차: 실제 앱 — 3D 보기 문맥을 잃은 동안·되찾은 뒤 사용자가 하는 일', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/dimmarks'), import('../../src/app/attrview'), import('../../src/app/exporter'), import('../../src/app/shortcuts')]) await m;
    vi.stubGlobal('ResizeObserver', class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    });
    // 움직임 줄이기만 맞음(코어가 장면을 움직이지 않게 — 카메라 바꿈이 곧바로 끝 자리)
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: /prefers-reduced-motion:\s*reduce/.test(media), media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      frames.set(++frameId, cb);
      return frameId;
    });
    vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
    // (라) 워커·임시 주소를 만든 수(이 앱 길에서 문맥 잃음·되찾음은 만들지 않아야 — 놓아 올린 문서의 손질 워커는 아래 가짜 뷰어 쪽)
    vi.stubGlobal(
      'Worker',
      class {
        constructor() {
          workersMade++;
        }
        postMessage(): void {}
        terminate(): void {}
        addEventListener(): void {}
        removeEventListener(): void {}
      },
    );
    const u = URL as unknown as Record<string, unknown>;
    const saved = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = (): string => `blob:r299/${++urlsMade}`;
    u.revokeObjectURL = (): void => undefined;
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = saved));
    // 그림 풀기(jsdom에 없다 — 그림 저장은 `createImageBitmap(await shot())`이라 이름을 먼저 찾아 코어 거절 전에 ReferenceError가 났다; 브라우저에는 늘 있다)
    const bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
    Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: async () => ({ width: 4, height: 3, close() {} }) });
    undo.push(() => (bitmap ? Object.defineProperty(globalThis, 'createImageBitmap', bitmap) : Reflect.deleteProperty(globalThis, 'createImageBitmap')));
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
    window.addEventListener('error', onWinError);
    window.addEventListener('unhandledrejection', onWinRejection);
    process.on('unhandledRejection', onRejection);
    undo.push(() => {
      window.removeEventListener('error', onWinError);
      window.removeEventListener('unhandledrejection', onWinRejection);
      process.off('unhandledRejection', onRejection);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool && !!a.ctxWatch, '측정 도구·문맥 잃음 지켜보기 조각');
    const cv = glCanvas();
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
    localStorage.clear();
    delete document.documentElement.dataset.theme;
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    frames.clear();
  });

  it('(가)(나) 잃은 동안 일마다 — 오류·남은 바쁨 없이 되고 안내가 맞으며(그림 저장은 알기 쉬운 거절 알림 하나), 되찾은 뒤 상태가 그 일 뒤와 같다', async () => {
    const bad: string[] = [];
    const d = a.doc!;
    const tag = d.tags.find((t) => t.name !== 'Layer0')?.name ?? d.tags[0]!.name;
    /** 그림 저장 창의 단추(PNG 저장 — 첫째, 인쇄 — 끝)를 누르고 거절 알림·단추 풀림을 기다린다 */
    const saveVia = async (which: 'png' | 'print'): Promise<void> => {
      if (!a.exportDialog?.isOpen) a.savePng();
      await until(() => !!a.exportDialog?.isOpen, '그림 저장 창이 열리기를');
      const btns = [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')];
      const b = which === 'png' ? btns[0]! : btns.at(-1)!;
      b.click();
      await until(() => noticeNow()?.title === SAVE_FAIL && !b.disabled, `그림 저장(${which}) 거절 알림·단추 풀림`);
    };
    const tabBack = (): void => {
      let state: DocumentVisibilityState = 'hidden';
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => state === 'hidden' });
      try {
        document.dispatchEvent(new Event('visibilitychange'));
        state = 'visible';
        document.dispatchEvent(new Event('visibilitychange'));
      } finally {
        Reflect.deleteProperty(document, 'visibilityState');
        Reflect.deleteProperty(document, 'hidden');
      }
    };
    const acts: [string, () => unknown, ('save' | 'doc')?][] = [
      ['고르기(모형 나무 줄)', () => a.select({ kind: 'outline', index: Math.min(1, d.outline.length - 1) })],
      ['마우스 올림 강조', () => glCanvas().dispatchEvent(ptr('pointermove', { pointerType: 'mouse', pointerId: 1, buttons: 0, clientX: 512, clientY: 330 }))],
      [
        '줄자 — 재기',
        async () => {
          a.toggleMeasure(true);
          await until(() => a.measureTool?.mode === 'tape', '줄자를 켜는 중');
          const t = a.viewer!.getCamera().target;
          a.measureTool!.setResult(tapeResult([t[0]!, t[1]!, t[2]!], [t[0]! + 10, t[1]!, t[2]!]));
        },
      ],
      [
        '측정값 칸 입력(1500)',
        () => {
          a.vcb.input.value = '1500';
          a.vcb.submit();
        },
      ],
      ['안내선 하나', () => (a.measureTool as unknown as { setGuides(p: number[][], l: unknown[]): void }).setGuides([[100, 200, 0]], [])],
      ['단면(Z)', () => a.setSectionAxis('z')],
      ['장면 재생(셋째 장면)', () => a.applyPage(2)],
      ['걷기 켬', () => a.setWalk(true)],
      ['걷기 끔', () => a.setWalk(false)],
      ['카메라 바꿈(위)', () => a.setView('top')],
      ['태그 숨김', () => a.setTagVisible(tag, false)],
      ['보기 꼴(선만)', () => a.setRenderMode('wireframe')],
      ['테마(밝음)', () => a.setThemeChoice('light')],
      ['다른 탭에서 돌아옴', tabBack],
      ['그림 저장 — PNG', () => saveVia('png'), 'save'],
      ['그림 저장 창 — 인쇄', () => saveVia('print'), 'save'],
      ['새 문서 열기(끌어 놓기·예제 열기·파일 고르기와 같은 setDoc 길)', () => a.setDoc(sampleDoc()), 'doc'],
    ];
    const log = watchUi();
    try {
      for (const [name, run, kind] of acts) {
        a.closeNotice();
        const shows0 = log.shows.length;
        const errs = uncaught.length;
        loseGl();
        drain();
        await settle();
        if (graphicsNow() !== 'lost') bad.push(`${name}: 시험 틀 — 잃지 않음(${graphicsNow()})`);
        await run();
        drain();
        await settle();
        drain();
        // 잃은 동안
        const n = noticeNow();
        const seen = readable(CONTEXT_LOST_TITLE);
        if (kind === 'save') {
          if (n?.kind !== 'error' || n.title !== SAVE_FAIL || !n.text.includes(NO_GL_TEXT)) bad.push(`${name}: 잃은 동안 거절 알림 ${JSON.stringify(n)} — 「${SAVE_FAIL}」 + 코어 글이어야`);
          if (seen.shown || seen.live) bad.push(`${name}: 거절 알림과 잃음 안내가 함께 읽힘(보이는 ${seen.shown}·알림 영역 ${seen.live})`);
          if (!a.exportDialog?.isOpen) bad.push(`${name}: 거절 뒤 그림 저장 창이 닫힘(다시 누를 곳을 잃음)`);
        } else {
          if (n?.title !== CONTEXT_LOST_TITLE) bad.push(`${name}: 잃은 동안 알림 ${JSON.stringify(n)} — 잃음 안내 「${CONTEXT_LOST_TITLE}」가 떠 있어야(빈 3D 보기에 안내 없음)`);
          else if (seen.shown !== 1 || seen.live !== 1) bad.push(`${name}: 잃음 안내 글 — 보이는 마디 ${seen.shown}·알림 영역 ${seen.live}(하나씩이어야)`);
        }
        if (a.busy) bad.push(`${name}: 잃은 동안 여는 중 덮개가 남음`);
        const during = stateOf();
        // 되찾음(코어가 다시 올린 뒤 끝 알림까지)
        regainGl();
        drain();
        await settle();
        drain();
        await settle();
        const after = stateOf();
        const changed = stateDiff(during, after);
        if (changed.length) bad.push(`${name}: 되찾은 뒤 상태가 바뀜 — ${changed.join(' · ')}`);
        if (graphicsNow() !== 'ok') bad.push(`${name}: 되찾은 뒤 문맥 상태 ${graphicsNow()}`);
        const m = noticeNow();
        if (kind === 'save' ? m?.title !== SAVE_FAIL : m !== null) bad.push(`${name}: 되찾은 뒤 알림 ${JSON.stringify(m)}${kind === 'save' ? ' — 거절 알림은 그대로(사용자가 닫는다)' : ' — 없어야(안내가 남음)'}`);
        const lostShows = log.shows.slice(shows0).filter((t) => t === CONTEXT_LOST_TITLE).length;
        // 새 문서는 앱이 앞 문서의 알림을 닫으므로 잃음 안내를 한 번 더 띄운다
        const want = kind === 'doc' ? 2 : 1;
        if (lostShows !== want) bad.push(`${name}: 잃음 안내 ${lostShows}번(${want}번이어야)`);
        if (log.shows.slice(shows0).includes(RESTORE_TITLE)) bad.push(`${name}: 놓아 올리지 않은 문서에 무늬 다시 준비 안내`);
        if (uncaught.length > errs) bad.push(`${name}: 잡히지 않은 오류 ${uncaught.slice(errs).join(' / ')}`);
      }
    } finally {
      log.stop();
      a.exportDialog?.close();
      a.closeNotice();
      a.setThemeChoice('system');
      a.setRenderMode('shaded');
      a.toggleMeasure(false);
      drain();
      await settle();
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
    expect(bad).toEqual([]);
  });

  it('(다)(라) 잃고 되찾기 세 번·한꺼번에 세 번: 잃음 안내는 한 번씩·끝에 남지 않고, 듣개·되풀이 시계·워커·object URL·저장소 쓰기·장면 다시 걸기가 늘지 않는다', async () => {
    const bad: string[] = [];
    const log = watchUi();
    const adds = [vi.spyOn(window, 'addEventListener'), vi.spyOn(document, 'addEventListener'), vi.spyOn(document.body, 'addEventListener')];
    const intervals = vi.spyOn(globalThis, 'setInterval');
    const timeouts = vi.spyOn(globalThis, 'setTimeout');
    const writes = [vi.spyOn(Storage.prototype, 'setItem'), vi.spyOn(Storage.prototype, 'removeItem')];
    const scenes = vi.spyOn(a.viewer!, 'setScene');
    const count = (): Record<string, number> => ({
      듣개: adds.reduce((s, x) => s + x.mock.calls.length, 0),
      되풀이시계: intervals.mock.calls.length,
      늦은시계: timeouts.mock.calls.filter((c) => (c[1] ?? 0) > 0).length,
      워커: workersMade,
      주소: urlsMade,
      저장소쓰기: writes.reduce((s, x) => s + x.mock.calls.length, 0),
      장면다시걸기: scenes.mock.calls.length,
    });
    const per: Record<string, number>[] = [];
    try {
      a.closeNotice();
      for (let i = 0; i < 3; i++) {
        const c0 = count();
        const s0 = log.shows.length;
        const h0 = log.hides();
        loseGl();
        drain();
        await settle();
        const seen = readable(CONTEXT_LOST_TITLE);
        if (seen.shown !== 1 || seen.live !== 1) bad.push(`${i + 1}번째 잃음: 안내 글 — 보이는 마디 ${seen.shown}·알림 영역 ${seen.live}(하나씩이어야 — 보이는 안내와 알림 영역이 같은 글이면 두 번 읽힌다)`);
        regainGl();
        drain();
        await settle();
        const c1 = count();
        per.push(Object.fromEntries(Object.entries(c1).map(([k, v]) => [k, v - c0[k]!])));
        const shown = log.shows.slice(s0);
        if (JSON.stringify(shown) !== JSON.stringify([CONTEXT_LOST_TITLE]) || log.hides() - h0 !== 1) bad.push(`${i + 1}번째: 안내 ${JSON.stringify(shown)}·거둠 ${log.hides() - h0}번(잃음 안내 한 번·거둠 한 번이어야)`);
        if (noticeNow() !== null || graphicsNow() !== 'ok') bad.push(`${i + 1}번째 되찾은 뒤: 알림 ${JSON.stringify(noticeNow())}·문맥 ${graphicsNow()}`);
      }
      // 한꺼번에(그림 틀·매크로 작업 없이) 잃고 되찾기 세 번
      const s0 = log.shows.length;
      for (let i = 0; i < 3; i++) {
        loseGl();
        regainGl();
      }
      drain();
      await settle();
      const shown = log.shows.slice(s0);
      if (shown.length !== 3 || shown.some((t) => t !== CONTEXT_LOST_TITLE)) bad.push(`한꺼번에 세 번: 안내 ${JSON.stringify(shown)}(잃음 안내 세 번이어야)`);
      if (noticeNow() !== null || graphicsNow() !== 'ok') bad.push(`한꺼번에 세 번 뒤: 알림 ${JSON.stringify(noticeNow())}·문맥 ${graphicsNow()} — 안내가 남음`);
    } finally {
      log.stop();
      for (const s of [...adds, intervals, timeouts, ...writes, scenes]) s.mockRestore();
    }
    for (const [i, c] of per.entries())
      for (const k of ['듣개', '되풀이시계', '워커', '주소', '저장소쓰기', '장면다시걸기']) if (c[k]) bad.push(`${i + 1}번째: ${k} ${c[k]}(0이어야)`);
    if (per.some((c) => c['늦은시계'] !== per[0]!['늦은시계'])) bad.push(`늦은 시계가 차례마다 다름 ${per.map((c) => c['늦은시계']).join('·')}(쌓임)`);
    expect([frameErrors, uncaught]).toEqual([[], []]);
    expect(bad).toEqual([]);
  });

  it('(마) 앱 설정 메뉴·바로 가기 안내·그림 저장 창을 연 채 잃고 되찾아도 열린 채·초점 그대로(안내가 초점을 가로채지 않음)', async () => {
    const bad: string[] = [];
    const through = async (what: string, open: () => boolean): Promise<void> => {
      const f = document.activeElement;
      for (const [step, run] of [
        ['잃음', loseGl],
        ['되찾음', regainGl],
      ] as const) {
        run();
        drain();
        await settle();
        if (!open()) bad.push(`${what} · ${step}: 닫힘`);
        if (document.activeElement !== f) bad.push(`${what} · ${step}: 초점 ${named(f)} → ${named(document.activeElement)}`);
      }
      if (noticeNow() !== null) bad.push(`${what}: 되찾은 뒤 알림 ${JSON.stringify(noticeNow())}`);
    };
    a.closeNotice();
    const btn = a.els.themeBtn;
    btn.focus();
    btn.click();
    const menu = a.menu;
    if (!menu || !menu.contains(document.activeElement)) bad.push('시험 틀: 앱 설정 메뉴가 열리지 않음·메뉴 안 초점 아님');
    else await through('앱 설정 메뉴', () => a.menu === menu && menu.isConnected);
    if (a.menu) btn.click();
    a.openShortcuts();
    await until(() => !!a.shortcutsClose, '바로 가기 안내가 열리기를');
    const box = document.querySelector<HTMLElement>('.sc-box');
    if (!box || !box.contains(document.activeElement)) bad.push(`시험 틀: 바로 가기 안내 안 초점 아님(${named(document.activeElement)})`);
    else await through('바로 가기 안내', () => !!a.shortcutsClose && box.isConnected);
    a.shortcutsClose?.();
    a.savePng();
    await until(() => !!a.exportDialog?.isOpen, '그림 저장 창이 열리기를');
    const dlg = document.querySelector<HTMLElement>('.export-dialog');
    if (!dlg || !dlg.contains(document.activeElement)) bad.push(`시험 틀: 그림 저장 창 안 초점 아님(${named(document.activeElement)})`);
    else await through('그림 저장 창', () => !!a.exportDialog?.isOpen && dlg.isConnected);
    a.exportDialog?.close();
    expect([frameErrors, uncaught]).toEqual([[], []]);
    expect(bad).toEqual([]);
  });
});

// ───────────────────────── 놓아 올린 문서(가짜 뷰어 — release.test 꼴) ─────────────────────────

class RecolorFake {
  static all: RecolorFake[] = [];
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  posted: RecolorRequest[] = [];
  terminated = false;
  constructor() {
    RecolorFake.all.push(this);
  }
  postMessage(msg: RecolorRequest): void {
    this.posted.push(msg);
  }
  terminate(): void {
    this.terminated = true;
  }
  answer(result: RecolorResult): void {
    this.onmessage?.({ data: { id: 1, type: 'recolored', result } } as MessageEvent);
  }
}

/** 가짜 뷰어: 기다리는 무늬를 들고 받은 것을 지운다. 잃음·되찾음·끝 알림(기다리는 무늬가 없을 때)을 코어 차례대로 */
class GlFake implements WatchViewer {
  scene: Scene3d | null = null;
  missTex = new Set<string>();
  given: string[] = [];
  pending = false;
  private lostCb: (() => void) | null = null;
  private restoreCb: ((need: ContextRestoreNeed) => unknown) | null = null;
  private doneCb: (() => void) | null = null;
  get restoreNeed(): ContextRestoreNeed | null {
    return this.missTex.size ? { meshes: [], textures: [...this.missTex] } : null;
  }
  get restorePending(): boolean {
    return this.pending;
  }
  onContextLost(cb: () => void): () => void {
    this.lostCb = cb;
    return () => (this.lostCb = null);
  }
  onContextRestore(cb: (need: ContextRestoreNeed) => unknown): () => void {
    this.restoreCb = cb;
    return () => (this.restoreCb = null);
  }
  onContextRestoreDone(cb: () => void): () => void {
    this.doneCb = cb;
    return () => (this.doneCb = null);
  }
  restoreTexture(id: string, _src: TextureSource): Promise<boolean> {
    if (!this.missTex.delete(id)) return Promise.resolve(false);
    this.given.push(id);
    return Promise.resolve().then(() => {
      this.check();
      return true;
    });
  }
  setTexture(id: string, src: TextureUpdate): Promise<boolean> {
    return this.restoreTexture(id, src as TextureSource);
  }
  lose(): void {
    this.pending = true;
    this.missTex.clear();
    this.lostCb?.();
  }
  restore(wait: string[]): void {
    this.pending = true;
    for (const id of wait) this.missTex.add(id);
    void this.restoreCb?.({ meshes: [], textures: [...this.missTex] });
    this.check();
  }
  private check(): void {
    if (!this.pending || this.missTex.size) return;
    this.pending = false;
    this.doneCb?.();
  }
}

class UiLog implements ContextUi {
  shown: string[] = [];
  open: string | null = null;
  show(_kind: 'info' | 'warn', title: string): void {
    this.shown.push(title);
    this.open = title;
  }
  hide(): void {
    this.open = null;
  }
  refresh(): void {}
}

const texInfo = (id: string): SkpTextureInfo => ({ id, material: id, folder: id, path: `${id}.png`, tile: [1, 1], alphaPossible: false, colorize: { type: 'shift', color: [1, 2, 3] } });
const heldTex = (id: string): HeldTexture => ({ id, blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }), info: texInfo(id) });
const meshScene = (name: string): Scene3d => ({ name, units: 'mm', meshes: [{ id: `${name}-m`, positions: new Float32Array(9), color: [1, 1, 1, 1] }], lines: [] });
const recolored = (...ids: string[]): RecolorResult => ({ textures: ids.map((id) => ({ id, bitmap: { width: 2, height: 2, close: vi.fn() } as unknown as ImageBitmap, width: 2, height: 2 })), ms: 1 });
/** 약속만 비운다(이벤트 고리를 넘기지 않음 — 공용 규칙 13번 예외) */
const flushJobs = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve();
};

describe('299차: 놓아 올린 문서 — 잃은 동안 새 문서·끝 알림 전에 또 잃기·세 번 되풀이(가짜 뷰어)', () => {
  it('잃은 동안 연 새 문서에 앞 문서의 무늬·손질을 주지 않고 잃음 안내를 다시 띄우며, 손질 워커는 차례마다 하나 만들어 모두 끝낸다', async () => {
    const bad: string[] = [];
    RecolorFake.all = [];
    const v = new GlFake();
    const ui = new UiLog();
    const w = new ContextWatch(v, ui, () => new RecolorFake() as unknown as Worker, () => Promise.reject(new Error('화면 손질 없음')));
    const sA = meshScene('A');
    v.scene = sA;
    w.setSource({ scene: sA, textures: [heldTex('a1'), heldTex('a2')], textureLimit: 1024 });
    // A를 되찾아 무늬를 다시 준비하는 동안(손질 워커가 돎) 또 잃는다
    v.restore(['a1', 'a2']);
    if (ui.open !== RESTORE_TITLE || RecolorFake.all.length !== 1) bad.push(`시험 틀: A 되찾음 — 안내 ${ui.open}·워커 ${RecolorFake.all.length}`);
    v.lose();
    // 잃은 동안 새 문서 B(app.ts setDoc 차례: 알림 닫기 → 앞 문서 거두기 setSource(null) → setScene → 놓아 올린 B setSource)
    ui.hide();
    w.setSource(null);
    const sB = meshScene('B');
    v.scene = sB;
    w.setSource({ scene: sB, textures: [heldTex('b1')], textureLimit: 1024 });
    if (!RecolorFake.all[0]!.terminated) bad.push('잃은 동안 새 문서: A 손질 워커가 끝나지 않음');
    if (ui.open !== CONTEXT_LOST_TITLE) bad.push(`잃은 동안 새 문서: 알림 ${ui.open} — 잃음 안내가 다시 떠야(앱이 앞 문서 알림을 닫았다)`);
    if (ui.shown.filter((t) => t === CONTEXT_LOST_TITLE).length !== 2) bad.push(`잃은 동안 새 문서: 잃음 안내 ${ui.shown.filter((t) => t === CONTEXT_LOST_TITLE).length}번(잃음·새 문서 한 번씩이어야 — 놓아 올린 문서의 둘째 부름은 다시 띄우지 않음)`);
    // A 워커의 늦은 답은 B에 가지 않는다
    const lateA = recolored('a1', 'a2');
    RecolorFake.all[0]!.answer(lateA);
    await flushJobs();
    if (v.given.length) bad.push(`A 워커의 늦은 답이 B에 감: ${v.given.join(',')}`);
    // B를 되찾음 — B의 무늬만 손질
    v.restore(['b1']);
    const wB = RecolorFake.all[1];
    if (!wB || JSON.stringify(wB.posted.map((m) => m.textures.map((t) => t.id))) !== '[["b1"]]') bad.push(`B 되찾음: 손질 요청 ${JSON.stringify(wB?.posted.map((m) => m.textures.map((t) => t.id)))}(b1만이어야)`);
    // 끝 알림 전에 또 잃었다 되찾음(손질이 아직 돎 — 새 워커 없이 그 결과를 준다)
    v.lose();
    v.restore(['b1']);
    if (RecolorFake.all.length !== 2) bad.push(`끝 알림 전에 또 잃기: 워커 ${RecolorFake.all.length}개(돌던 손질을 이어 써야)`);
    wB?.answer(recolored('b1'));
    await flushJobs();
    if (ui.open !== null || w.state !== 'ok') bad.push(`끝 알림 전에 또 잃기 뒤: 안내 ${ui.open}·상태 ${w.state}(거둬야)`);
    // 세 번 되풀이: 차례마다 워커 하나, 모두 끝냄, 잃음·다시 준비 안내 한 번씩
    for (let i = 0; i < 3; i++) {
      const s0 = ui.shown.length;
      v.lose();
      v.restore(['b1']);
      RecolorFake.all.at(-1)!.answer(recolored('b1'));
      await flushJobs();
      const shown = ui.shown.slice(s0);
      if (JSON.stringify(shown) !== JSON.stringify([CONTEXT_LOST_TITLE, RESTORE_TITLE]) || ui.open !== null) bad.push(`${i + 1}번째 되풀이: 안내 ${JSON.stringify(shown)}·끝 ${ui.open}`);
    }
    if (RecolorFake.all.length !== 5) bad.push(`워커 ${RecolorFake.all.length}개(A 하나·B 넷이어야 — 차례마다 하나)`);
    const alive = RecolorFake.all.filter((x) => !x.terminated).length;
    if (alive) bad.push(`끝나지 않은 손질 워커 ${alive}개`);
    if (v.given.some((id) => !id.startsWith('b'))) bad.push(`B에 준 무늬 ${v.given.join(',')} — 앞 문서 무늬가 섞임`);
    // 끝낸 워커는 답을 보낼 수 없다 — 앱이 그 워커의 받기 듣개도 뗐는지(떼지 않으면 늦은 답이 B에 갈 길이 남는다)
    const hooked = RecolorFake.all.filter((x) => x.onmessage || x.onerror || x.onmessageerror).length;
    if (hooked) bad.push(`끝낸 손질 워커 ${hooked}개에 받기 듣개가 남음`);
    w.dispose();
    expect(bad).toEqual([]);
  });
});
