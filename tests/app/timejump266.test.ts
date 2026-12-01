// @vitest-environment jsdom
/**
 * 266차: 탭 숨김·잠자기 뒤 시간 뜀 견딤 감사(휴대폰에서 자주 겪는 「다른 앱 갔다 돌아옴·화면 꺼짐」 쪽 견딤).
 * 기준: (가) 시간에 기대는 움직임(이전·다음 보기·장면 전환 카메라)이 큰 시간 차이에도 NaN·끝 넘침 없이 끝 자리로 가고, 숨긴 사이 끝났어야 할 일(done — 보기 기록 풀기·도구 막대)은
 * 돌아왔을 때 한 번만 돈다. (나) 짧은 간격 판정(두 번 누름·누름 뒤 click 거르기·누른 자리 1초·보기 기록 가라앉기)은 벽시계를 하루 앞·뒤로 돌려도 같고, 숨긴 5분 뒤 첫 누름은
 * 숨기 전 누름과 잇지 않는다. (다) 최근 문서·파일별 안내 기억은 시계를 앞·뒤로 돌려도 「-3분 전」·NaN 없이 보이고 방금 연·쓴 것을 지우지 않는다.
 * (라) 장면 재생 사슬은 깨어난 뒤 한 단계씩이고, 밀린 타이머를 몰아 돌려도 사슬 하나(간격 = 장면 시간). (마) 워커가 잰 읽은 시간·진행은 음수·NaN·깨진 글 없이.
 * 가짜 시계는 setTimeout·clearTimeout·Date·performance(vitest 4 — 첫 it이 실행으로 확인), 그림 틀(requestAnimationFrame)은 손으로 돌린다.
 * 숨김 = 그림 틀이 멈추고 타이머·단조 시계는 흐름(vi.advanceTimersByTime), 잠자기 = 벽시계만 뜀(vi.setSystemTime — 단조 시계·타이머 자리는 그대로, macOS·Android 꼴).
 * 고친 것(.runtime/r266/progress.md 표): 시계를 뒤로 돌린 뒤 찬 최근 문서 목록에서 방금 연 파일이 곧바로 지워지고 다시 연 파일이 맨 뒤로 가던 것,
 * 같은 때 쓴 다른 파일의 안내가 진짜 오래된 파일보다 먼저 버려지던 것(지금 뒤로 적힌 다른 항목을 지금 바로 앞으로 고정), 읽은 시간 「1분 60초」.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CameraState } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { HISTORY_SETTLE_MS } from '../../src/app/history';
import { nextSlide, slideDurationMs, slideshowOrder } from '../../src/app/pages';
import { RecentStore, recentId, recentTimeText, type RecentBackend, type RecentData, type RecentEntry } from '../../src/app/recent';
import { GUIDE_FILES_MAX, loadGuides, readGuideFiles, saveGuides, type GuideStorage } from '../../src/app/guidestore';
import { formatMs } from '../../src/app/format';
import { progressFor } from '../../src/worker/progress';
import { SkpViewerApp } from '../../src/app/app';

const DAY = 86_400_000;
const FIVE_MIN = 5 * 60_000;

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(부르지 않는 동안 = 숨긴 탭). 시각은 그때의 performance.now(가짜 시계면 가짜) */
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

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번 — 진짜 시계에서만) */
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

/** 가짜 시계(그림 틀은 손으로 — 위 frame) */
const fake = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });

/** 탭 보이기·숨기기(문서 visibilityState·hidden과 visibilitychange — 코어가 듣는다) */
let shown = true;
function setVisible(on: boolean): void {
  if (shown === on) return;
  shown = on;
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'visible' : 'hidden') });
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !on });
  document.dispatchEvent(new Event('visibilitychange'));
}

/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임) */
const ptr = (type: string, init: MouseEventInit & { pointerType: string; pointerId?: number }): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId ?? 1, isPrimary: true });

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; host: HTMLElement; getCamera(): CameraState; setCamera(c: CameraState): void; fit(): Promise<boolean>; dispose(): void } & Record<string, unknown>) | null;
  measureTool: ({ mode: string | null; dispose(): void; pickGuide(...a: unknown[]): unknown; place(...a: unknown[]): void } & Record<string, unknown>) | null;
  history: { size: number; index: number; canBack(): boolean; done(): void };
  recent: RecentStore;
  flying: boolean;
  sliding: boolean;
  els: { busyStage: HTMLElement; busyBar: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  viewBack(): void;
  viewForward(): void;
  applyPage(index: number, fromSlideshow?: boolean): number;
  startSlideshow(): void;
  stopSlideshow(): void;
  keepRecent(file: File, name: string): Promise<void>;
  refreshRecent(): Promise<void>;
  onPick(p: unknown, e?: unknown): void;
  unwidenScene(): void;
  toggleMeasureLock(): void;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(장면 넷) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

/** 카메라가 유한한 수이고 want와 같은 자리(대상점·거리·방위각·앙각)인지 */
function same(c: CameraState, want: CameraState, what: string): void {
  const nums = (x: CameraState): number[] => [x.yaw, x.pitch, x.distance, ...x.target].map((n) => Number(n.toFixed(6)));
  expect.soft(nums(c).every(Number.isFinite), `${what} — 유한한 수`).toBe(true);
  expect.soft(nums(c), what).toEqual(nums(want));
}

/** 최근 문서 저장소 바탕(메모리) */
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

/** 처음 화면 최근 문서 줄(이름·시간 글) */
const rows = (): { name: string; time: string }[] =>
  [...document.querySelectorAll('.recent-row')].map((li) => ({ name: li.querySelector('.recent-name')?.textContent ?? '', time: li.querySelector('.recent-meta span')?.textContent ?? '' }));
/** 시간 글 꼴(「-N분 전」·NaN·Infinity 아님) */
const TIME_TEXT = /^(방금|[1-9]\d*분 전|[1-9]\d*시간 전|\d{4}-\d{2}-\d{2})$/;

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

describe('266차: 실제 앱 — 탭 숨김·잠자기 뒤 시간 뜀(가짜 시계)', () => {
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
    // 움직임 줄이기 선호 없음(카메라가 실제로 옮겨 간다 — 코어 animate 'auto')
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
    // 처음 카메라가 보기 기록 첫 칸으로 가라앉을 때까지(HISTORY_SETTLE_MS + 30 — 진짜 시계)
    await until(() => a.history.size >= 1, '처음 카메라 기록');
    await settle();
  });
  afterAll(() => {
    vi.useRealTimers();
    a?.stopSlideshow();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
  });

  it('가짜 시계 확인(vitest 4 — 실행으로): setSystemTime은 벽시계만 뛰고 단조 시계·타이머 자리는 그대로, advanceTimersByTime은 둘 다 흐르고 타이머가 돈다(window.setTimeout도)', () => {
    fake();
    try {
      const d0 = Date.now();
      const p0 = performance.now();
      let fired = 0;
      window.setTimeout(() => fired++, 1000);
      vi.setSystemTime(d0 + DAY);
      expect([Date.now() - d0, performance.now() - p0, fired], '잠자기·시계 바꿈 흉내').toEqual([DAY, 0, 0]);
      vi.setSystemTime(d0 - DAY);
      expect([Date.now() - d0, performance.now() - p0, fired], '시계를 뒤로').toEqual([-DAY, 0, 0]);
      vi.advanceTimersByTime(1000);
      expect([Date.now() - d0, performance.now() - p0, fired], '숨김 흉내(시간이 흐름)').toEqual([1000 - DAY, 1000, 1]);
    } finally {
      vi.useRealTimers();
    }
  });

  it('(가) 이전·다음 보기 카메라: 숨긴 5분 뒤 첫 그림·숨김 사건·잠자기(벽시계만 뜀) 모두 끝 자리로(넘침·NaN 없음), 끝 할 일(보기 기록 풀기)은 한 번', async () => {
    const v = a.viewer!;
    fake();
    const done = vi.spyOn(a.history, 'done');
    try {
      const c0 = v.getCamera();
      const cA: CameraState = { ...c0, target: [...c0.target] as CameraState['target'], yaw: c0.yaw + 0.5 };
      const cB: CameraState = { ...c0, target: [...c0.target] as CameraState['target'], yaw: c0.yaw + 1, distance: c0.distance * 1.25 };
      // 두 칸을 적는다(카메라를 두고 가라앉기 — HISTORY_SETTLE_MS + 30 뒤 타이머)
      for (const c of [cA, cB]) {
        v.setCamera(c);
        frame();
        vi.advanceTimersByTime(HISTORY_SETTLE_MS + 30);
      }
      const n = a.history.size;
      expect(a.history.canBack(), '이전 보기 칸').toBe(true);

      // ① 이전 보기를 시작한 채 탭을 떠남(그림 틀 멈춤 — 타이머·단조 시계는 흐름) 5분 → 돌아온 첫 그림
      a.viewBack();
      vi.advanceTimersByTime(FIVE_MIN);
      await flush();
      expect([a.flying, done.mock.calls.length], '그림 틀이 멈춘 동안은 옮기는 중').toEqual([true, 0]);
      frame();
      await flush();
      expect.soft([a.flying, done.mock.calls.length], '돌아온 첫 그림에 끝 — done 한 번').toEqual([false, 1]);
      same(v.getCamera(), cA, '① 끝 자리 = 이전 칸');
      frame();
      await flush();
      expect.soft(done.mock.calls.length, '① 뒤 그림에 다시 부르지 않음').toBe(1);

      // ② 다음 보기를 시작한 채 탭을 숨김(visibilitychange — 코어가 끝 자리로 마침) → 숨긴 5분 → 돌아온 그림
      a.viewForward();
      setVisible(false);
      await flush();
      expect.soft([a.flying, done.mock.calls.length], '숨김 사건에 끝 — done 한 번').toEqual([false, 2]);
      vi.advanceTimersByTime(FIVE_MIN);
      setVisible(true);
      frame();
      await flush();
      expect.soft(done.mock.calls.length, '② 돌아와도 다시 없음').toBe(2);
      same(v.getCamera(), cB, '② 끝 자리 = 다음 칸');

      // ③ 잠자기: 이전 보기 중 벽시계만 5분 뜀(단조 시계가 멈춤) → 깬 그림은 이어 옮기고, 끝에서 한 번
      a.viewBack();
      vi.setSystemTime(Date.now() + FIVE_MIN);
      frame();
      await flush();
      expect.soft([a.flying, done.mock.calls.length], '③ 깬 첫 그림 — 이어 옮기는 중').toEqual([true, 2]);
      const mid = v.getCamera();
      expect.soft([mid.yaw, mid.distance].every(Number.isFinite), '③ 옮기는 중 카메라 — 유한한 수').toBe(true);
      vi.advanceTimersByTime(300);
      frame();
      await flush();
      expect.soft([a.flying, done.mock.calls.length], '③ 끝 — done 한 번').toEqual([false, 3]);
      same(v.getCamera(), cA, '③ 끝 자리 = 이전 칸');
      expect.soft(a.history.size, '옮기는 동안 기록 칸이 늘지 않음').toBe(n);
    } finally {
      done.mockRestore();
      setVisible(true);
      vi.useRealTimers();
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나) 짧은 간격 판정은 단조 시계 — 벽시계를 하루 앞·뒤로 돌려도 같은 판정, 숨긴 5분 뒤 첫 누름은 숨기 전 누름과 잇지 않는다', async () => {
    const v = a.viewer!;
    const cv = v.canvas;
    fake();
    const fit = vi.spyOn(v, 'fit').mockImplementation(() => Promise.resolve(true));
    const unwiden = vi.spyOn(a, 'unwidenScene').mockImplementation(() => {});
    const lock = vi.spyOn(a, 'toggleMeasureLock').mockImplementation(() => {});
    const guide = vi.spyOn(a.measureTool!, 'pickGuide').mockImplementation(() => null);
    try {
      // 가운데 단추 두 번 누름(420 ms·8화소 — 코어와 같은 문턱, 앱은 넓힌 시야각을 먼저 되돌림)
      const middle = (): void => {
        cv.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', button: 1, buttons: 4, clientX: 10, clientY: 10 }));
        cv.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', button: 1, clientX: 10, clientY: 10 }));
      };
      middle();
      vi.setSystemTime(Date.now() - DAY);
      vi.advanceTimersByTime(100);
      middle();
      expect.soft(unwiden.mock.calls.length, '가운데 두 번 — 하루 뒤로 돌린 사이 100 ms').toBe(1);
      middle();
      vi.setSystemTime(Date.now() + 2 * DAY);
      vi.advanceTimersByTime(100);
      middle();
      expect.soft(unwiden.mock.calls.length, '가운데 두 번 — 이틀 앞으로 돌린 사이 100 ms').toBe(2);
      middle();
      vi.advanceTimersByTime(FIVE_MIN);
      middle();
      expect.soft(unwiden.mock.calls.length, '가운데 — 숨긴 5분 뒤는 첫 누름').toBe(2);

      // 방향 잠금 버튼: 손가락 누름이 바꾸고 같은 누름의 click(1초 안)은 거름 — 하루 뒤로 돌린 사이 200 ms도 거름, 숨긴 5분 뒤 마우스 click은 바꿈
      const lockBtn = document.querySelector<HTMLButtonElement>('.mb-lock');
      expect(lockBtn, '방향 잠금 버튼').toBeTruthy();
      lockBtn!.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', button: 0 }));
      lockBtn!.click();
      vi.setSystemTime(Date.now() - DAY);
      vi.advanceTimersByTime(200);
      lockBtn!.click();
      expect.soft(lock.mock.calls.length, '잠금 — 누름 한 번(뒤 click 둘은 거름)').toBe(1);
      vi.advanceTimersByTime(FIVE_MIN);
      lockBtn!.click();
      expect.soft(lock.mock.calls.length, '잠금 — 숨긴 5분 뒤 click은 바꿈').toBe(2);

      // 누른 자리(lastUp — 1초 안이면 3D 고르기가 그 자리의 안내를 고름)
      cv.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', button: 0, clientX: 30, clientY: 40 }));
      guide.mockClear();
      vi.setSystemTime(Date.now() - DAY);
      vi.advanceTimersByTime(100);
      a.onPick(null, { pointerType: 'mouse' });
      expect.soft(guide.mock.calls.map((c) => [c[0], c[1]]), '누른 자리 — 하루 뒤로 돌린 사이 100 ms').toEqual([[30, 40]]);
      vi.advanceTimersByTime(FIVE_MIN);
      a.onPick(null, { pointerType: 'mouse' });
      expect.soft(guide.mock.calls.length, '누른 자리 — 숨긴 5분 뒤는 옛 자리를 쓰지 않음').toBe(1);

      // 보기 기록 가라앉기(HISTORY_SETTLE_MS + 30): 벽시계를 하루 뒤로 돌린 채로도 한 칸
      const at = a.history.index;
      const c = v.getCamera();
      v.setCamera({ ...c, target: [...c.target] as CameraState['target'], yaw: c.yaw - 0.7 });
      frame();
      vi.setSystemTime(Date.now() - DAY);
      vi.advanceTimersByTime(HISTORY_SETTLE_MS + 30);
      expect.soft(a.history.index, '보기 기록 — 하루 뒤로 돌려도 가라앉아 한 칸').toBe(at + 1);

      // 측정 두 번 누르기(코어 clickCount 문턱 — 측정 도구 now()): 첫 · 숨긴 5분 뒤(첫) · 하루 뒤로 돌린 사이 100 ms(두 번)
      a.toggleMeasure(true);
      const place = vi.spyOn(a.measureTool!, 'place').mockImplementation(() => {});
      try {
        const tap = (): void => {
          cv.dispatchEvent(ptr('pointerdown', { pointerType: 'mouse', button: 0, buttons: 1, clientX: 60, clientY: 60, pointerId: 5 }));
          cv.dispatchEvent(ptr('pointerup', { pointerType: 'mouse', button: 0, clientX: 60, clientY: 60, pointerId: 5 }));
        };
        tap();
        vi.advanceTimersByTime(FIVE_MIN);
        tap();
        vi.setSystemTime(Date.now() - DAY);
        vi.advanceTimersByTime(100);
        tap();
        expect.soft(place.mock.calls.map((x) => x[4]), '측정 누르기 — 첫 · 5분 뒤 첫 · 100 ms 뒤 두 번').toEqual([1, 1, 2]);
      } finally {
        place.mockRestore();
        a.toggleMeasure(false);
      }
    } finally {
      guide.mockRestore();
      lock.mockRestore();
      unwiden.mockRestore();
      fit.mockRestore();
      vi.useRealTimers();
    }
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(다) 최근 문서: 시계를 하루 뒤로 돌린 뒤 찬 목록에서 방금 연 파일·다시 연 파일이 맨 앞에 남고, 앞으로 돌려도 지우지 않으며, 시간 글은 「-N분 전」·NaN 없음', async () => {
    const mem = memoryRecent();
    const store = new RecentStore(mem);
    const old = a.recent;
    a.recent = store;
    fake();
    try {
      const D = Date.UTC(2026, 10, 29, 3, 0, 0);
      for (let i = 0; i < 8; i++) {
        vi.setSystemTime(D + i * 60_000);
        await a.keepRecent(new File([new Uint8Array(10 + i)], `f${i}.skp`), `f${i}.skp`);
      }
      expect(rows().map((r) => r.name), '여덟 개(새것부터)').toEqual(['f7.skp', 'f6.skp', 'f5.skp', 'f4.skp', 'f3.skp', 'f2.skp', 'f1.skp', 'f0.skp']);
      // 시계를 하루 뒤로 돌린 뒤 새 파일을 연다(목록이 찼다 — 넘친 것은 가장 오래 쓰지 않은 f0)
      vi.setSystemTime(D + 8 * 60_000 - DAY);
      await a.keepRecent(new File([new Uint8Array(30)], 'new.skp'), 'new.skp');
      expect.soft(rows().map((r) => r.name), '방금 연 새 파일이 맨 앞 · 넘친 것은 f0').toEqual(['new.skp', 'f7.skp', 'f6.skp', 'f5.skp', 'f4.skp', 'f3.skp', 'f2.skp', 'f1.skp']);
      expect.soft([mem.bytes.has(recentId('new.skp', 30)), mem.bytes.has(recentId('f0.skp', 10))], '새 파일 바이트는 남고 f0 바이트는 지움').toEqual([true, false]);
      expect.soft(rows().filter((r) => !TIME_TEXT.test(r.time)), '하루 뒤로 — 시간 글 꼴').toEqual([]);
      // 1분 뒤 f3을 다시 연다 → 맨 앞
      vi.setSystemTime(Date.now() + 60_000);
      expect((await store.open(recentId('f3.skp', 13)))?.entry.name).toBe('f3.skp');
      await a.refreshRecent();
      expect.soft(rows()[0]?.name, '다시 연 f3이 맨 앞').toBe('f3.skp');
      // 시계를 이틀 앞으로: 아무것도 지우지 않고 시간 글은 날짜·시간
      vi.setSystemTime(D + 2 * DAY);
      await a.refreshRecent();
      expect.soft([rows().length, mem.rows.size, [...mem.rows.keys()].every((id) => mem.bytes.has(id))], '앞으로 돌려도 여덟 개·바이트 그대로').toEqual([8, 8, true]);
      expect.soft(rows().filter((r) => !TIME_TEXT.test(r.time)), '이틀 앞으로 — 시간 글 꼴').toEqual([]);
      // 한 번 쓸 사본 쓸기(앱을 열 때): 지금 여는 사본(keep)은 시각이 이틀 앞서도 둔다 · 최근 문서 바이트도 그대로
      const opening = `shared:${D}:open.skp`;
      mem.bytes.set(opening, new Blob([new Uint8Array(4)]));
      await store.sweepShared(opening);
      expect.soft([mem.bytes.has(opening), [...mem.rows.keys()].every((id) => mem.bytes.has(id))], '여는 사본·최근 문서 바이트 그대로').toEqual([true, true]);
      // 시간 글 낱낱: 뒤로 돌린 시계의 미래 시각 · 아주 먼 미래 · 지난 3분 · 수가 아님 · 날짜 범위 밖 · 지금이 무한
      expect.soft([recentTimeText(D + FIVE_MIN, D), recentTimeText(D + 400 * DAY, D), recentTimeText(D - 3 * 60_000, D), recentTimeText(Number.NaN, D), recentTimeText(-1e20, D), recentTimeText(D, Number.POSITIVE_INFINITY)]).toEqual([
        '방금',
        '방금',
        '3분 전',
        '',
        '',
        '',
      ]);
    } finally {
      vi.useRealTimers();
      a.recent = old;
      await a.refreshRecent();
    }
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(다) 파일별 안내 기억: 시계를 하루 뒤로 돌린 뒤 쓴 파일의 안내가 다음 파일에서 먼저 버려지지 않는다(가장 오래 쓰지 않은 파일부터)', () => {
    const box = new Map<string, string>();
    const st: GuideStorage = {
      getItem: (k) => box.get(k) ?? null,
      setItem: (k, v) => void box.set(k, v),
      removeItem: (k) => void box.delete(k),
    };
    const key = (i: number): string => i.toString(16).padStart(64, '0');
    const D = Date.UTC(2026, 10, 29, 3, 0, 0);
    for (let i = 0; i < GUIDE_FILES_MAX; i++) expect(saveGuides(st, key(i), [[i, 0, 0]], [], D + i * 1000)).toBe(true);
    const A = 'a'.repeat(64);
    const B = 'b'.repeat(64);
    // 시계를 하루 뒤로: A를 쓰고(41번째 — 가장 오래된 key 0을 버림) 1분 뒤 B를 쓴다(다음으로 오래된 key 1을 버림)
    expect(saveGuides(st, A, [[1, 1, 1]], [], D - DAY)).toBe(true);
    expect(saveGuides(st, B, [[2, 2, 2]], [], D - DAY + 60_000)).toBe(true);
    const files = readGuideFiles(st);
    expect.soft([A in files, B in files, key(0) in files, key(1) in files, key(2) in files, Object.keys(files).length], 'A·B는 남고 key 0·1을 버림 · 40개').toEqual([true, true, false, false, true, GUIDE_FILES_MAX]);
    expect.soft(loadGuides(st, A)?.pts, '방금 쓴 A의 안내').toEqual([[1, 1, 1]]);
  });

  it('(라) 장면 재생: 잠자기(벽시계 5분) 뒤 깨면 한 단계씩, 숨긴 60초의 밀린 타이머를 몰아 돌려도 넘기지 않고(286차) 돌아오면 한 단계 — 사슬 하나(간격 = 장면 시간)·마지막 장면과 카메라가 맞다', async () => {
    const v = a.viewer!;
    const d = a.doc!;
    const order = slideshowOrder(d.pages);
    expect(order.length, '예제 모형 장면').toBeGreaterThan(1);
    const loop = (d.scene.meta as { animation?: { loop?: boolean } } | undefined)?.animation?.loop !== false;
    fake();
    const calls: { t: number; i: number; s: number }[] = [];
    const apply = a.applyPage.bind(a);
    const spy = vi.spyOn(a, 'applyPage').mockImplementation((i: number, from?: boolean) => {
      const s = apply(i, from);
      if (from) calls.push({ t: performance.now(), i, s });
      return s;
    });
    try {
      a.startSlideshow();
      expect([a.sliding, calls.length], '재생 시작 — 첫 장면').toEqual([true, 1]);
      // 잠자기 둘: 벽시계만 5분 뛴 뒤 다음 장면 때까지 — 한 단계씩
      for (let w = 1; w <= 2; w++) {
        const last = calls.at(-1)!;
        const n = calls.length;
        vi.setSystemTime(Date.now() + FIVE_MIN);
        vi.advanceTimersByTime(last.t + slideDurationMs(d.pages[last.i]!, last.s) - performance.now());
        expect.soft(calls.length, `깨어남 ${w} — 한 단계`).toBe(n + 1);
      }
      // 탭을 숨긴 채 60초: 밀린 타이머를 한 번에 몰아 돌린다(그림 틀은 멈춤 — 숨은 동안 코어는 카메라를 바로 끝 자리로).
      // 286차부터 숨은 동안은 넘기지 않고(전에는 숨긴 동안에도 넘겨 보이지 않는 장면을 적용했다) 돌아오면 그 자리에서 한 단계(hiddentab286)
      const hid = calls.length;
      setVisible(false);
      await flush();
      vi.advanceTimersByTime(60_000);
      await flush();
      expect.soft(calls.length, '숨긴 동안 넘기지 않음(286차)').toBe(hid);
      const tabs = [...document.querySelectorAll('.scene-list [aria-selected]')];
      expect.soft([d.page, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'), a.flying, a.sliding], '마지막 장면·고른 탭·옮김 끝·재생 중').toEqual([calls.at(-1)!.i, calls.at(-1)!.i, false, true]);
      same(v.getCamera(), v.getCamera(), '숨긴 동안 카메라');
      setVisible(true);
      frame();
      await flush();
      expect.soft(calls.length, '돌아오면 그 자리에서 한 단계(286차)').toBe(hid + 1);
      for (let k = 1; k < calls.length; k++) {
        const p = calls[k - 1]!;
        // 숨기 전 사슬은 간격 = 장면 시간, 돌아온 단계는 숨은 시간 뒤(간격 셈 밖)
        if (k < hid) expect.soft(calls[k]!.t - p.t, `${k}번째 간격 = 장면 시간(사슬 하나)`).toBe(slideDurationMs(d.pages[p.i]!, p.s));
        expect.soft(calls[k]!.i, `${k}번째 장면 차례`).toBe(nextSlide(order, p.i, loop, k));
      }
    } finally {
      spy.mockRestore();
      a.stopSlideshow();
      setVisible(true);
      vi.useRealTimers();
    }
    frame();
    await settle();
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(마) 워커가 잰 읽은 시간·진행: 큰 시간 차이·거꾸로 간 시각에도 음수·NaN·깨진 글 없이, 덮개는 받은 마지막 값(그림 틀을 기다리지 않음)', () => {
    expect.soft([formatMs(119_600), formatMs(FIVE_MIN), formatMs(59_400), formatMs(65_000), formatMs(-1), formatMs(Number.NaN), formatMs(Number.POSITIVE_INFINITY)], '읽은 시간 글').toEqual([
      '2분 0초',
      '5분 0초',
      '59.4초',
      '1분 5초',
      '—',
      '—',
      '—',
    ]);
    // 진행 거르기(같은 단계 40 ms): 5분 차이는 곧 보내고, 거꾸로 간 시각에도 비율은 0~1·뒤로 가지 않음
    let t = 0;
    const sent: number[] = [];
    const send = progressFor(
      (f) => sent.push(f),
      () => t,
    );
    for (const [at, f] of [
      [0, 0.1],
      [10, 0.2],
      [FIVE_MIN, 0.3],
      [FIVE_MIN - 1000, 0.25],
      [FIVE_MIN + 100, 0.2],
      [FIVE_MIN + 200, 1.5],
    ] as const) {
      t = at;
      send(f, '모형 요소 읽는 중');
    }
    expect.soft(sent, '보낸 비율').toEqual([0.1, 0.3, 0.3, 1]);
    // 화면: 숨긴 동안 온 워커 알림도 곧 덮개에(그림 틀을 기다리지 않음 — 돌아오면 마지막 값)
    a.setBusy('x.skp', 0.3, '모형 요소 읽는 중');
    a.setBusy('x.skp', 0.42, '모형 요소 읽는 중');
    expect.soft([a.els.busyStage.textContent, a.els.busyBar.parentElement?.getAttribute('aria-valuenow')], '덮개 — 마지막 값').toEqual(['모형 요소 읽는 중 · 42%', '42']);
    a.setBusy(null);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });
});
