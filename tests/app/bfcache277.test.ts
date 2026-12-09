// @vitest-environment jsdom
/**
 * 277차: 뒤로·앞으로 가기와 페이지 되살림(bfcache) 견딤 감사.
 * 브라우저는 같은 탭에서 다른 페이지로 갔다가 「뒤로」로 돌아오면 페이지를 처음부터 다시 읽지 않고 멈춰 둔 그대로 되살린다 — 떠날 때 pagehide(persisted: true)와 숨음
 * (visibilitychange), 돌아올 때 보임과 pageshow(persisted: true). 그사이 이 문서의 타이머·사건은 멈추고, 떠난 사이 뗀 키·손가락의 떼기(keyup)는 이 문서에 오지 않는다(다른 문서로 간다).
 * 기준: (가) 되살린 뒤 떠날 때의 한때 상태가 거짓으로 남지 않는다(누르고 있음 — 측정 도구 Shift 방향 잠금·안내 두기 키, 코어 걷기 키, 장면 전환 움직임) — 참인 상태(열린 메뉴)는
 * 그대로 쓸 수 있다, (나) 그사이 다른 탭이 바꾼 저장소(패널 크기 묶음·테마·최근 문서)를 되살린 탭이 옛 값으로 덮지 않는다, (다) 앱은 브라우저 기록 항목을 쌓지 않고 뒤로 가기
 * 단축키를 막지 않는다, (라) 떠날 때 하던 일(여는 중 덮개)이 멈춘 시간 때문에 「시간 초과」로 끝나지 않는다, (마) 캐시를 막는 것(unload 듣개·no-store)이 없다.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀, 예제 모형 — timejump266·keyrepeat272 꼴)에서 「상태를 만든다 → 떠남 → (다른 탭 저장소 바꿈·가짜 시계) → 되살림」 차례로 단언한다.
 * 되살림이 아닌 첫 읽기(pageshow persisted: false)는 아무것도 바꾸지 않는다.
 * 고친 것(.runtime/r277/progress.md 표 A G9): 측정 도구가 누르고 있음(Shift 방향 잠금·각도기 평면 고정·안내 두기 키)을 창 blur로만 풀어, 떠날 때 창 blur가 오지 않으면
 * 되살린 뒤 Shift를 뗐는데도 잠금이 남고 늦은 keyup 하나가 안내 두기를 바꿨다 — pagehide에도 같은 풀기(measure.ts).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CameraState } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { RecentStore, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { LAYOUT_KEY } from '../../src/app/layout';
import { THEME_KEY } from '../../src/app/theme';
import { FILE_BACKGROUND_KEY } from '../../src/app/backdrop';
import { SkpViewerApp } from '../../src/app/app';

const TEN_MIN = 10 * 60_000;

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

/** 약속 뒤 코드(코어 flyTo의 then·저장소 약속)를 비운다 — 마이크로태스크만(공용 규칙 13번 예외: 이벤트 고리를 넘기지 않음) */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번 — 진짜 시계에서만) */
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

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번, 진짜 시계에서만) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 탭 보이기·숨기기(문서 visibilityState·hidden과 visibilitychange — 코어가 듣는다) */
let shown = true;
function setVisible(on: boolean): void {
  if (shown === on) return;
  shown = on;
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'visible' : 'hidden') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !on });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** pagehide·pageshow(PageTransitionEvent가 없으면 Event에 persisted를 붙인다) */
function pageEvent(type: 'pagehide' | 'pageshow', persisted: boolean): Event {
  const e = typeof PageTransitionEvent === 'function' ? new PageTransitionEvent(type, { persisted }) : Object.defineProperty(new Event(type), 'persisted', { value: persisted });
  window.dispatchEvent(e);
  return e;
}
/** 같은 탭에서 다른 페이지로 떠남(페이지 되살림 캐시에 넣음): pagehide(persisted) 뒤 숨음 — HTML 「문서 내리기」 차례 */
function leave(): void {
  pageEvent('pagehide', true);
  setVisible(false);
}
/** 뒤로·앞으로 가기로 되살림: 보임 뒤 pageshow(persisted), 그리고 첫 그림 */
function restore(): void {
  setVisible(true);
  pageEvent('pageshow', true);
  frame();
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; getCamera(): CameraState; setCamera(c: CameraState): void; dispose(): void } & Record<string, unknown>) | null;
  measureTool: ({ mode: string | null; guideMode: boolean; setGuideMode(on: boolean): void; dispose(): void } & Record<string, unknown>) | null;
  recent: RecentStore;
  menu: HTMLElement | null;
  busy: boolean;
  flying: boolean;
  fileBg: boolean;
  guideKey: string;
  els: { themeBtn: HTMLButtonElement; busy: HTMLElement; busyStage: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  setWalk(on: boolean): void;
  animateCamera(to: CameraState, ms?: number, done?: () => void): void;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
  stepPanelSize(to?: 'min' | 'max'): void;
  setFileBackground(on: boolean): void;
  keepRecent(file: File, name: string): Promise<void>;
  refreshRecent(): Promise<void>;
  launch(req: { kind: 'none' }): Promise<void>;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서 */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

/** 대상에 keydown을 보낸다(창 캡처 — 앱 창 키 — 를 거쳐 대상까지) */
const press = (target: EventTarget, init: KeyboardEventInit): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
};
const inner = (o: object): Record<string, unknown> => o as unknown as Record<string, unknown>;

/** 카메라가 유한한 수이고 want와 같은 자리(대상점·거리·방위각·앙각)인지 */
function same(c: CameraState, want: CameraState, what: string): void {
  const nums = (x: CameraState): number[] => [x.yaw, x.pitch, x.distance, ...x.target].map((n) => Number(n.toFixed(6)));
  expect.soft(nums(c).every(Number.isFinite), `${what} — 유한한 수`).toBe(true);
  expect.soft(nums(c), what).toEqual(nums(want));
}

/** 최근 문서 저장소 바탕(메모리 — 두 탭의 RecentStore가 함께 쓴다) */
function memoryRecent(): RecentBackend & { rows: Map<string, RecentEntry>; bytes: Map<string, RecentData> } {
  const rows = new Map<string, RecentEntry>();
  const bytes = new Map<string, RecentData>();
  return {
    rows,
    bytes,
    entries: async () => [...rows.values()].map((e) => ({ ...e })),
    put: async (e, d) => {
      rows.set(e.id, { ...e });
      bytes.set(e.id, d);
    },
    touch: async (e) => void rows.set(e.id, { ...e }),
    data: async (id) => {
      const v = bytes.get(id);
      return v instanceof Blob ? v : v ? new Blob([v]) : null;
    },
    dataKeys: async () => [...bytes.keys()],
    remove: async (ids) => {
      for (const id of ids) {
        rows.delete(id);
        bytes.delete(id);
      }
    },
    clear: async () => {
      rows.clear();
      bytes.clear();
    },
  };
}
/** 처음 화면 최근 문서 줄 이름 */
const rowNames = (): string[] => [...document.querySelectorAll('.recent-row .recent-name')].map((n) => n.textContent ?? '');

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

describe('277차: 실제 앱 — 뒤로·앞으로 가기와 페이지 되살림(bfcache)', () => {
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
    // 움직임 줄이기 선호 없음(카메라가 실제로 옮겨 간다 — 코어 animate 'auto'), 넓은 화면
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
    undo.push(() => {
      Reflect.deleteProperty(document, 'visibilityState');
      Reflect.deleteProperty(document, 'hidden');
      shown = true;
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
    await a.setDoc(sampleDoc());
    frame();
    await settle();
  });
  afterAll(() => {
    vi.useRealTimers();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
  });

  it('흉내 확인: pagehide·pageshow는 persisted를 실어 창에 가고, 숨음·보임은 문서 visibilityState를 바꾼다', () => {
    const got: [string, boolean][] = [];
    const take = (e: Event): void => void got.push([e.type, (e as PageTransitionEvent).persisted]);
    window.addEventListener('pagehide', take);
    window.addEventListener('pageshow', take);
    try {
      leave();
      expect.soft(document.visibilityState, '떠남 — 숨음').toBe('hidden');
      restore();
      pageEvent('pageshow', false);
    } finally {
      window.removeEventListener('pagehide', take);
      window.removeEventListener('pageshow', take);
    }
    expect(got).toEqual([
      ['pagehide', true],
      ['pageshow', true],
      ['pageshow', false],
    ]);
    expect(document.visibilityState).toBe('visible');
  });

  it('(가) 누르고 있음: Shift(방향 잠금)·안내 두기 키를 누른 채 떠나면 되살린 뒤 뗀 것으로(늦은 keyup이 안내 두기를 바꾸지 않음), 코어 걷기 키도 — 첫 읽기 pageshow는 그대로', async () => {
    const v = a.viewer!;
    const cv = v.canvas;
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자');
    const tool = a.measureTool!;
    const gk = a.guideKey;
    const gkInit = { key: gk, code: gk === 'Alt' ? 'AltLeft' : 'ControlLeft', ctrlKey: gk === 'Control', altKey: gk === 'Alt' };
    const keyup = (init: KeyboardEventInit): void => void cv.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, cancelable: true, composed: true, ...init }));
    try {
      cv.focus();
      press(cv, { key: 'Shift', code: 'ShiftLeft', shiftKey: true });
      expect(inner(tool).shiftDown, 'Shift 누름').toBe(true);
      // 되살림이 아닌 첫 읽기의 pageshow(persisted: false)는 아무것도 바꾸지 않는다(아직 누르고 있다)
      pageEvent('pageshow', false);
      expect.soft(inner(tool).shiftDown, '첫 읽기 pageshow — Shift 그대로').toBe(true);
      // Shift를 누른 채 떠남 → 그사이 뗌(keyup은 다른 문서로) → 되살림
      leave();
      restore();
      expect.soft(inner(tool).shiftDown, '되살린 뒤 — Shift 뗀 것으로(방향 잠금 풂)').toBe(false);
      // 안내 두기 키(눌렀다 떼기): 누른 채 떠났다 되살린 뒤 늦게 온 keyup 하나는 안내 두기를 바꾸지 않는다
      const g0 = tool.guideMode;
      press(cv, gkInit);
      leave();
      restore();
      keyup({ key: gk, code: gkInit.code });
      expect.soft(tool.guideMode, `${gk} 누른 채 떠났다 되살린 뒤 keyup → 안내 두기 그대로`).toBe(g0);
      // 대조: 떠나지 않은 눌렀다 떼기는 바꾼다
      press(cv, gkInit);
      keyup({ key: gk, code: gkInit.code });
      expect.soft(tool.guideMode, `${gk} 눌렀다 떼기 → 안내 두기 바뀜`).toBe(!g0);
    } finally {
      tool.setGuideMode(false);
      keyup({ key: 'Shift', code: 'ShiftLeft' });
      a.toggleMeasure(false);
    }
    // 코어 걷기 키(누르는 동안): 누른 채 떠나면 숨음에 코어가 뗀다 — 되살린 뒤 혼자 걷지 않는다(코어 몫 근거)
    a.setWalk(true);
    const keys = (): number => (inner(v).walkKeys as Set<string>).size;
    try {
      cv.focus();
      press(cv, { key: 'w', code: 'KeyW' });
      expect(keys(), '걷기 W 누름').toBe(1);
      leave();
      restore();
      expect.soft(keys(), '되살린 뒤 — 걷기 키 뗀 것으로').toBe(0);
    } finally {
      a.setWalk(false);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(가)(라) 한때 상태: 장면 전환 움직임은 떠날 때 끝 자리로 마쳐 되살린 뒤 건너뛰지 않고, 열린 메뉴는 열린 채 쓸 수 있으며, 여는 중 덮개는 10분 멈춰도 시간 초과로 끝나지 않는다', async () => {
    const v = a.viewer!;
    // 장면 전환·이전·다음 보기 움직임(코어 flyTo): 옮기는 중 떠남 → 끝 자리·done 한 번 → 되살린 뒤 그림에 카메라 그대로
    const c0 = v.getCamera();
    const to: CameraState = { ...c0, target: [...c0.target] as CameraState['target'], yaw: c0.yaw + 0.3, distance: c0.distance * 1.1 };
    let done = 0;
    a.animateCamera(to, 320, () => done++);
    expect([a.flying, done], '옮기는 중').toEqual([true, 0]);
    leave();
    await flush();
    expect.soft([a.flying, done], '떠날 때(숨음) 끝 — done 한 번').toEqual([false, 1]);
    same(v.getCamera(), to, '떠날 때 끝 자리');
    restore();
    await flush();
    frame();
    await flush();
    expect.soft(done, '되살린 뒤 다시 부르지 않음').toBe(1);
    same(v.getCamera(), to, '되살린 뒤 카메라 그대로(건너뜀·몰아 그림 없음)');

    // 열린 메뉴(테마): 참인 상태 — 떠났다 되살려도 열린 채이고 Esc로 닫혀 초점이 메뉴 버튼으로
    const btn = a.els.themeBtn;
    btn.click();
    await settle();
    expect(!!a.menu && btn.getAttribute('aria-expanded') === 'true', '테마 메뉴 열림').toBe(true);
    pageEvent('pageshow', false);
    expect.soft(!!a.menu, '첫 읽기 pageshow — 메뉴 그대로').toBe(true);
    leave();
    restore();
    await settle();
    expect.soft([!!a.menu, btn.getAttribute('aria-expanded')], '되살린 뒤 — 열린 채').toEqual([true, 'true']);
    press(document.activeElement ?? document.body, { key: 'Escape', code: 'Escape' });
    expect.soft([!!a.menu, btn.getAttribute('aria-expanded'), document.activeElement === btn], 'Esc — 닫고 메뉴 버튼으로').toEqual([false, 'false', true]);

    // 여는 중 덮개(열기 길에 시간 한도 없음): 떠난 채 10분(가짜 시계 — 밀린 타이머가 모두 돈다) → 되살린 뒤에도 덮개·진척 그대로, 알림 없음 → 다 열면 걷힘
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
    try {
      const n0 = a.els.notice.hidden;
      a.setBusy('big.skp', 0.4, 'stage');
      const stage = a.els.busyStage.textContent;
      leave();
      vi.advanceTimersByTime(TEN_MIN);
      restore();
      await flush();
      expect.soft([a.busy, a.els.busy.hidden, a.els.busyStage.textContent, a.els.notice.hidden], '되살린 뒤 — 여는 중 그대로·새 알림 없음').toEqual([true, false, stage, n0]);
      a.setBusy(null);
      expect.soft([a.busy, a.els.busy.hidden], '다 열림 — 덮개 걷힘').toEqual([false, true]);
    } finally {
      vi.useRealTimers();
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) 저장소: 그사이 다른 탭이 쓴 패널 크기 묶음의 다른 칸·테마·최근 문서를 되살린 탭이 제 일을 저장할 때 지우지 않는다', async () => {
    const mem = memoryRecent();
    const old = a.recent;
    a.recent = new RecentStore(mem);
    const keys = [LAYOUT_KEY, THEME_KEY, FILE_BACKGROUND_KEY];
    const before = keys.map((k) => localStorage.getItem(k));
    const bg0 = a.fileBg;
    const D = Date.UTC(2026, 11, 1, 3, 0, 0);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(D);
      await a.keepRecent(new File([new Uint8Array(10)], 'mine1.skp'), 'mine1.skp');
      a.stepPanelSize();
      expect(JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}').sheet, '이 탭은 시트 높이를 쓰지 않았다').toBeUndefined();
      leave();
      // 그사이 다른 탭: 좁은 창의 시트 높이·넓은 창 폭, 테마, 최근 문서 하나
      localStorage.setItem(LAYOUT_KEY, JSON.stringify({ panelWidth: 555, sheet: 0.6 }));
      localStorage.setItem(THEME_KEY, 'dark');
      await new RecentStore(mem).add('other.skp', new File([new Uint8Array(20)], 'other.skp'), D + 60_000);
      vi.setSystemTime(D + TEN_MIN);
      restore();
      // 되살린 탭이 제 일을 저장한다: 패널 크기 단계·파일 배경 끄고 켜기·새 파일 열기
      a.stepPanelSize();
      const lay = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}') as { panelWidth?: number; sheet?: number };
      expect.soft([lay.sheet, typeof lay.panelWidth], '패널 크기 — 다른 탭의 시트 높이 그대로, 폭은 이 탭 것').toEqual([0.6, 'number']);
      a.setFileBackground(!bg0);
      expect.soft([localStorage.getItem(THEME_KEY), localStorage.getItem(FILE_BACKGROUND_KEY)], '테마는 다른 탭 것 그대로, 파일 배경은 이 탭 것').toEqual(['dark', bg0 ? '0' : '1']);
      await a.keepRecent(new File([new Uint8Array(30)], 'mine2.skp'), 'mine2.skp');
      expect.soft(rowNames(), '최근 문서 — 다른 탭이 남긴 것 그대로').toEqual(['mine2.skp', 'other.skp', 'mine1.skp']);
      expect.soft([...mem.rows.values()].map((r) => r.name).sort(), '저장소').toEqual(['mine1.skp', 'mine2.skp', 'other.skp']);
    } finally {
      vi.useRealTimers();
      a.setFileBackground(bg0);
      keys.forEach((k, i) => (before[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, before[i]!)));
      a.recent = old;
      await a.refreshRecent();
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(다)(마) 주소·기록과 캐시를 막는 것: 기록 항목을 쌓지 않고 뒤로 가기 단축키를 막지 않으며, unload 듣개·no-store가 없고 새 창 링크는 opener를 끊는다', async () => {
    // 한 번 쓰는 ?shared 지우기는 기록을 바꿔 쓴다(뒤로 가기 한 번에 앱을 떠남 — 다른 인자·해시는 그대로)
    history.replaceState(null, '', '/opencad-skp/?shared=k1&x=1#h');
    const n0 = history.length;
    await a.launch({ kind: 'none' });
    expect.soft([location.pathname + location.search + location.hash, history.length], '?shared 지우기 — 기록 항목 그대로').toEqual(['/opencad-skp/?x=1#h', n0]);
    history.replaceState(null, '', '/opencad-skp/');
    // 브라우저 뒤로 가기 단축키(Alt+←·⌘+←·⌘+[)는 앱·코어가 막지 않는다(3D 보기에 초점, 문서 열림)
    const cv = a.viewer!.canvas;
    cv.focus();
    const back = [
      { key: 'ArrowLeft', code: 'ArrowLeft', altKey: true },
      { key: 'ArrowLeft', code: 'ArrowLeft', metaKey: true },
      { key: '[', code: 'BracketLeft', metaKey: true },
    ].map((init) => press(cv, init).defaultPrevented);
    expect.soft(back, '뒤로 가기 단축키 — 막지 않음').toEqual([false, false, false]);
    // 새 창 링크는 opener 관계를 끊는다(캐시를 막지 않게 — 도구 막대·처음 화면)
    const blank = [...document.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]')];
    expect(blank.length, '새 창 링크').toBeGreaterThan(0);
    expect.soft(blank.filter((l) => !/noopener/.test(l.rel)).map((l) => l.href), 'rel noopener 없는 새 창 링크').toEqual([]);

    // 소스 글(주석 뺌): 기록을 쌓는 pushState·popstate·hashchange 0, replaceState는 둘(한 번 쓰는 인자·언어), unload·beforeunload 0, 떠날 때 푸는 자리는 측정 도구 하나
    const SRC = resolve(__dirname, '../../src');
    const strip = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    const src = files.map((f) => [f, strip(readFileSync(resolve(SRC, f), 'utf8'))] as const);
    const where = (re: RegExp): string[] => src.flatMap(([f, s]) => s.split('\n').filter((l) => re.test(l)).map(() => f));
    expect.soft(where(/history\.pushState\(|['"`](?:popstate|hashchange)['"`]/), '기록을 쌓는 자리').toEqual([]);
    // 유입 ④-1: 다른 사이트 확인 창 「취소」의 ?open 지우기(한 번 쓰는 인자 — ?shared 지우기와 같은 꼴) +1
    expect.soft(where(/history\.replaceState\(/).sort(), '기록을 바꿔 쓰는 자리').toEqual(['app/app.ts', 'app/app.ts', 'app/i18n.ts']);
    expect.soft(where(/['"`](?:unload|beforeunload)['"`]|\bonunload\b|\bonbeforeunload\b/), 'unload 듣개').toEqual([]);
    expect.soft(where(/['"`](?:pagehide|pageshow)['"`]/), '떠남·되살림 듣개').toEqual(['app/measure.ts']);
    const root = resolve(__dirname, '../..');
    for (const f of ['index.html', 'tools/sw-template.js']) {
      const s = readFileSync(resolve(root, f), 'utf8');
      expect.soft([/no-store/i.test(s), /['"`](?:unload|beforeunload)['"`]|\bonunload\b/.test(s)], `${f} — no-store·unload`).toEqual([false, false]);
    }
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
