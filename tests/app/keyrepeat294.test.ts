// @vitest-environment jsdom
/**
 * 294차: 키를 누르고 있을 때(자동 반복) 견딤 감사 둘째 — 272차(켜고 끄기·한 번만 할 일의 되풀이 버리기) 뒤의 무거운 일·떼기·입력 칸·기본 동작.
 * 운영 체제는 키를 누른 지 약 0.5초 뒤부터 초당 약 30번 keydown을 repeat: true로 거듭 보내고 뗄 때 keyup 한 번. 기준(.runtime/r294/progress.md 표 ㄱ):
 * (가) 한 번 할 일 — 한 줄 칸 Enter(브라우저 암묵 제출)도 되풀이로 거듭 넣지 않는다,
 * (나) 이어서 할 일(가르개 화살표·안내 되돌리기·3D 보기 가상 커서·걷기·나무·장면 넘기기·찾기 칸 글)은 걸음이 보이게 keydown마다 하나이되,
 *      저장소 쓰기·읽힐 알림 칸 글 바꿈은 되풀이마다가 아니라 1초에 한 번 꼴(첫 누름과 되풀이가 멈춘 뒤), 그리기는 그림 틀마다 한 번 안,
 * (다) 키를 떼지 못한 채 창이 초점을 잃거나(blur) 탭이 숨거나(visibilitychange) 떠나면(pagehide) 누름 상태·미룬 저장·끈 알림이 남지 않는다,
 * (라) 입력 칸에서 누른 채 둔 키는 칸 것(앱 단축키로 새지 않음), (마) 앱이 받은 되풀이는 기본 동작(쪽 굴림·목록 고름)을 막는다.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀, 예제 모형 — keyrepeat272 꼴)에 가짜 시계로 1초 누르고 있기(한 번 누름 + 33 ms마다 되풀이 30번 + 떼기 + 1.5초)를 보내
 * 실행 수·그리기 수·저장소 쓰기(Storage.prototype.setItem 감시)·읽힐 알림 칸 바뀜(MutationObserver — 숨김·aria-live off 칸은 뺌, liveregion291 꼴)을 센다.
 * jsdom이 하지 않는 브라우저 기본 동작(버튼 Enter 누름·한 줄 칸 Enter 암묵 제출·글 칸 글자 넣기)은 막히지 않은 키마다 흉내 낸다. 어긴 것은 목록 전체를 메시지로
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { GUIDE_STORE_KEY } from '../../src/app/guidestore';
import { LAYOUT_KEY } from '../../src/app/layout';

/** 가짜 그림 틀(keyrepeat272 꼴): 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(던진 것은 모아 끝에 본다) */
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

/** 번역층·다시 그리기를 기다린다(진짜 시계): DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

/** 조건이 설 때까지(진짜 시계 — 마감 5초, 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

interface Viewer {
  canvas: HTMLCanvasElement;
  keyboardCursor: { x: number; y: number } | null;
  fit(): Promise<boolean>;
  dispose(): void;
}

interface Tool {
  mode: string | null;
  pointCount: number;
  fileKey: string | null;
  guidePts: number[][];
  snapAt(...a: unknown[]): unknown;
  place(x: number, y: number, type: string): void;
  keyHover(x: number, y: number): string;
  openFile(print: ArrayBuffer | null): void;
  addGuidePoint(p: [number, number, number]): unknown;
  dispose(): void;
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: Viewer | null;
  measureTool: Tool | null;
  keyPick: object | null;
  shortcutsClose: (() => void) | null;
  layout: { panelWidth?: number; sheet?: number };
  vcb: { input: HTMLInputElement; begin(first?: string): void; submit(): void };
  els: { resizer: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  toggleMeasure(on?: boolean): void;
  setWalk(on: boolean): void;
  applyPage(i: number): number;
  applyLayout(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형 문서(구성 나무·장면 넷 포함) */
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
/** 파일 내용 지문(SHA-256 바이트 흉내 — storagefail292 꼴)과 그 열쇠 */
const PRINT = new Uint8Array(32).fill(9).buffer;
const KEY = '09'.repeat(32);

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;

/** 가짜 시계(앱이 거는 시계만 — 그림 틀은 위 가짜). 진짜 시계로 기다리는 일(settle·until)은 이것을 걸기 전·푼 뒤에만 */
const fakeClock = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });

const REGION = '[aria-live], [role="status"], [role="alert"], [role="log"]';
/** 읽힐 칸인가: 붙어 있고, 자신·조상에 숨김(hidden·aria-hidden·display none)이 없고, aria-live off가 아님(liveregion291 꼴) */
function heard(el: Element): boolean {
  if (!el.isConnected || el.getAttribute('aria-live') === 'off') return false;
  for (let e: Element | null = el; e; e = e.parentElement)
    if (e.hasAttribute('hidden') || e.getAttribute('aria-hidden') === 'true' || (e as HTMLElement).style?.display === 'none') return false;
  return true;
}
const cellName = (el: Element): string => `${el.localName}.${[...el.classList].join('.')}`;

/** 탭 숨김(visibilitychange hidden — 272차 꼴: 사건 동안만 hidden) */
function hide(): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
  try {
    document.dispatchEvent(new Event('visibilitychange'));
  } finally {
    Reflect.deleteProperty(document, 'visibilityState');
  }
}

/**
 * keydown 하나와 jsdom이 하지 않는 브라우저 기본 동작(막히지 않았을 때만): 버튼 Enter 누름, 한 줄 칸 Enter 암묵 제출(form), 글 칸 글자·Backspace 넣기.
 * 막혔으면 true
 */
function browse(t: HTMLElement, init: KeyboardEventInit, repeat: boolean): boolean {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init, repeat });
  t.dispatchEvent(e);
  if (e.defaultPrevented) return true;
  const k = e.key;
  if (k === 'Enter' && t instanceof HTMLButtonElement) t.click();
  else if (t instanceof HTMLInputElement && (t.type === 'text' || t.type === 'search')) {
    if (k === 'Enter') t.form?.requestSubmit();
    else if (k === 'Backspace' || (k.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey)) {
      t.value = k === 'Backspace' ? t.value.slice(0, -1) : t.value + k;
      t.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }
  return false;
}

/** 1초 누르고 있기의 셈 */
interface Held {
  /** 앱이 한 일 수(count()가 늘어난 만큼) */
  runs: number;
  /** 되풀이 가운데 기본 동작을 막은 수(되풀이 30) */
  prevented: number;
  /** 저장소 쓰기 수(열쇠마다) */
  writes: Map<string, number>;
  /** 읽힐 알림 칸마다 글이 바뀐 걸음 수(걸음 = 되풀이 사이 33 ms·뗀 뒤 100 ms) */
  said: Map<string, number>;
  /** 알림 칸 글이 바뀌었지만 읽히지 않은 걸음 수(숨김·aria-live off·빈 글 — 잰 값 근거) */
  muted: Map<string, number>;
  /** 코어 그리기 수 · 그림 틀 수 */
  draws: number;
  frames: number;
}
const REPEATS = 30;

/**
 * 가짜 시계로 키를 1초 누르고 있는다: 한 번 누름 + 33 ms마다 되풀이 30번(대상은 그때 초점이 있는 곳, 없으면 처음 대상) + 떼기(release — keyup,
 * 또는 떼지 못한 채 창 blur·탭 숨김·떠남) + 1.5초(100 ms마다). 걸음마다 그림 틀 하나를 돌리고 읽힐 알림 칸 바뀜을 센다. atRelease = 떼기 바로 뒤(시계를 돌리기 전) 볼 것
 */
async function holdKey(target: HTMLElement, init: KeyboardEventInit, count: () => number, release: 'keyup' | 'blur' | 'hidden' | 'pagehide' = 'keyup', atRelease?: () => void): Promise<Held> {
  const v = a.viewer!;
  const draw = vi.spyOn(v as unknown as { draw(t: number): void }, 'draw');
  const set = vi.spyOn(Storage.prototype, 'setItem');
  // 기록은 마이크로 작업(시계를 돌리는 await)에 부름 함수로도 오므로 거기서도 모은다(takeRecords만 보면 그 사이 온 바뀜을 놓친다)
  const got: MutationRecord[] = [];
  const obs = new MutationObserver((rs) => void got.push(...rs));
  const said = new Map<string, number>();
  const muted = new Map<string, number>();
  const step = (): void => {
    const cells = new Set<Element>();
    const quiet = new Set<Element>();
    for (const r of [...got.splice(0), ...obs.takeRecords()]) {
      const t = r.target instanceof Element ? r.target : r.target.parentElement;
      const c = t?.closest(REGION);
      if (c && heard(c) && (c.textContent ?? '').trim()) cells.add(c);
      else if (c) quiet.add(c);
    }
    for (const c of cells) said.set(cellName(c), (said.get(cellName(c)) ?? 0) + 1);
    for (const c of quiet) if (!cells.has(c)) muted.set(cellName(c), (muted.get(cellName(c)) ?? 0) + 1);
  };
  let ticks = 0;
  const tick = async (ms: number): Promise<void> => {
    await vi.advanceTimersByTimeAsync(ms);
    frame();
    ticks++;
    step();
  };
  try {
    target.focus();
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
    const at = (): HTMLElement => (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : target);
    const n0 = count();
    browse(at(), init, false);
    await tick(33);
    let prevented = 0;
    for (let i = 0; i < REPEATS; i++) {
      if (browse(at(), init, true)) prevented++;
      await tick(33);
    }
    if (release === 'keyup') at().dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, cancelable: true, composed: true, ...init }));
    else if (release === 'blur') window.dispatchEvent(new Event('blur'));
    else if (release === 'hidden') hide();
    else window.dispatchEvent(new Event('pagehide'));
    atRelease?.();
    for (let i = 0; i < 15; i++) await tick(100);
    const writes = new Map<string, number>();
    for (const c of set.mock.calls) writes.set(String(c[0]), (writes.get(String(c[0])) ?? 0) + 1);
    return { runs: count() - n0, prevented, writes, said, muted, draws: draw.mock.calls.length, frames: ticks };
  } finally {
    obs.disconnect();
    set.mockRestore();
    draw.mockRestore();
  }
}

/** 잰 값 모음(KEYREPEAT294_LOG가 있으면 파일 끝에 찍는다 — 표 ㄱ 근거, CI에서는 조용) */
const report: string[] = [];
/** 잰 값 한 줄(어긴 것 메시지 끝에도 함께) */
function brief(what: string, h: Held): string {
  const s = `${what}: 실행 ${h.runs} · 막음 ${h.prevented}/${REPEATS} · 쓰기 ${[...h.writes].map(([k, n]) => `${k} ${n}`).join(', ') || 0} · 알림 ${[...h.said].map(([k, n]) => `${k} ${n}`).join(', ') || 0} · 안 읽힌 바뀜 ${[...h.muted].map(([k, n]) => `${k} ${n}`).join(', ') || 0} · 그리기 ${h.draws}/틀 ${h.frames}`;
  report.push(s);
  return s;
}
/** 1초 누르고 있기의 기준: 읽힐 알림 칸마다 바뀜 2 안(첫 누름 + 멈춘 뒤), 저장소 쓰기 열쇠마다 2 안, 그리기는 그림 틀 수 안 */
function calm(what: string, h: Held, bad: string[]): void {
  for (const [cell, n] of h.said) if (n > 2) bad.push(`(나) ${what}: 알림 칸 ${cell} 글이 1초 누르고 있기에 ${n}번 바뀜(되풀이마다 — 1초에 한 번 꼴이어야)`);
  for (const [key, n] of h.writes) if (n > 2) bad.push(`(나) ${what}: 저장소 ${key} 쓰기 ${n}번(되풀이마다 — 멈춘 뒤 한 번이어야)`);
  if (h.draws > h.frames) bad.push(`(나) ${what}: 그리기 ${h.draws}번 > 그림 틀 ${h.frames}(틀마다 한 번 안이어야)`);
}

const storedLayout = (): { panelWidth?: number } => (JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null') ?? {}) as { panelWidth?: number };
const storedGuides = (): number => ((JSON.parse(localStorage.getItem(GUIDE_STORE_KEY) ?? 'null') as { files?: Record<string, { p: unknown[] }> } | null)?.files?.[KEY]?.p ?? []).length;

/** 줄자를 새로 켜고 시작점 하나를 찍는다(화면 고르기 대신 추정을 준다 — keyrepeat272 꼴) */
async function tapeWithStart(): Promise<Tool> {
  a.toggleMeasure(false);
  a.toggleMeasure(true);
  await until(() => a.measureTool?.mode === 'tape', '줄자');
  const tool = a.measureTool!;
  const snap = vi.spyOn(tool, 'snapAt').mockImplementation(() => ({ kind: 'endpoint', point: [1000, 1000, 0], label: '끝점' }));
  try {
    tool.place(400, 300, 'mouse');
  } finally {
    snap.mockRestore();
  }
  expect(tool.pointCount, '줄자 시작점').toBe(1);
  return tool;
}

/** 패널 탭을 누른다(진짜 시계) */
async function tab(k: string): Promise<void> {
  const b = document.querySelector<HTMLButtonElement>(`#ptab-${k}`);
  expect(b, `패널 「${k}」 탭`).toBeTruthy();
  b!.click();
  await settle();
}

/**
 * 350차(공용 규칙 13번 — 고정 200 ms 대신): 찾기 칸 input 뒤 미룬 다시 그리기(infotab.ts searchBox 120 ms)가 돌 때까지(진짜 시계, 마감 3초).
 * 다시 그리기(fill)는 늘 찾은 수 칸(.search-note)의 aria-live를 다시 쓰고 칸 글이 있으면 보이고 비면 숨기므로, 그 칸의 aria-live 바뀜 가운데 숨김이 지금 칸 글과
 * 맞는 것을 본다(찾은 수 알림 시계 — 1초 — 는 aria-live만 바꿔 숨김이 맞지 않으면 건너뜀). 부하로 늦어도 그 시계를 다음 it으로 넘기지 않는다.
 * input을 보낸 바로 뒤(같은 차례)에 부른다
 */
function refilled(box: HTMLInputElement): Promise<void> {
  const note = box.closest('.search-box')?.parentElement?.querySelector<HTMLElement>('.search-note');
  expect(note, '찾은 수 칸').toBeTruthy();
  return new Promise((done, fail) => {
    const watch = new MutationObserver(() => {
      if (note!.hidden !== !box.value) return;
      clearTimeout(end);
      watch.disconnect();
      done();
    });
    const end = setTimeout(() => {
      watch.disconnect();
      fail(new Error('찾기 칸 미룬 다시 그리기가 3초 안에 돌지 않음'));
    }, 3_000);
    watch.observe(note!, { attributes: true, attributeFilter: ['aria-live'] });
  });
}

describe('294차: 실제 앱 — 키를 누르고 있을 때(무거운 일·떼기·입력 칸·기본 동작)', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음, keyrepeat272와 같은 목록)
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
    localStorage.clear();
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    // 3D 보기 크기(jsdom 캔버스는 0 — 측정 도구 덧그림 틀이 없으면 찍지 않는다, extreme267·keyrepeat272 꼴)
    const cv = a.viewer!.canvas;
    Object.defineProperty(cv, 'clientWidth', { configurable: true, get: () => 800 });
    Object.defineProperty(cv, 'clientHeight', { configurable: true, get: () => 600 });
    undo.push(() => {
      Reflect.deleteProperty(cv, 'clientWidth');
      Reflect.deleteProperty(cv, 'clientHeight');
    });
    await until(() => !!a.measureTool && !!a.keyPick, '측정 도구·키보드 고르기를 만드는 중');
    await a.setDoc(sampleDoc());
    frame();
    await settle();
  });
  afterAll(() => {
    if (process.env.KEYREPEAT294_LOG) console.log(report.join('\n'));
    // 파일 끝 정리(ci-guard 18·19): 가짜 시계·감시를 되돌리고 측정 도구·뷰어를 거두고 문서·저장소를 비운다
    vi.useRealTimers();
    vi.restoreAllMocks();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    localStorage.clear();
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
  });

  it('(나) 저장소 쓰기는 되풀이마다가 아니라 멈춘 뒤 한 번: 패널 가르개 ←·Home, 안내 되돌리기 Ctrl+Z — 크기 옮김·되돌리기는 걸음마다 그대로', async () => {
    const bad: string[] = [];
    const seen: string[] = [];
    const tool = a.measureTool!;
    // 파일별 안내: 지문을 받아(storagefail292 꼴) 안내 마흔을 둔다(두기마다 쓰기 — 셈 밖)
    tool.openFile(PRINT);
    await until(() => tool.fileKey === KEY, '지문');
    for (let i = 0; i < 40; i++) tool.addGuidePoint([i * 10, 0, 0]);
    const lay = vi.spyOn(a, 'applyLayout');
    fakeClock();
    try {
      const rz = a.els.resizer;
      const arrow = await holdKey(rz, { key: 'ArrowLeft', code: 'ArrowLeft' }, () => lay.mock.calls.length);
      seen.push(brief('가르개 ←', arrow));
      calm('가르개 ← 누르고 있음', arrow, bad);
      if (arrow.runs !== REPEATS + 1) bad.push(`(나) 가르개 ← 누르고 있음: 크기 옮김 ${arrow.runs}번 — 걸음마다(${REPEATS + 1}) 옮겨야`);
      if (arrow.prevented !== REPEATS) bad.push(`(마) 가르개 ← 되풀이의 기본 동작을 막음 ${arrow.prevented}/${REPEATS}`);
      if (storedLayout().panelWidth !== a.layout.panelWidth) bad.push(`(나) 가르개 ← 멈춘 뒤 저장된 폭 ${storedLayout().panelWidth} ≠ 화면 ${a.layout.panelWidth}`);
      const home = await holdKey(rz, { key: 'Home', code: 'Home' }, () => lay.mock.calls.length);
      seen.push(brief('가르개 Home', home));
      calm('가르개 Home 누르고 있음', home, bad);
      if (home.prevented !== REPEATS) bad.push(`(마) 가르개 Home 되풀이의 기본 동작을 막음 ${home.prevented}/${REPEATS}`);
      if (storedLayout().panelWidth !== a.layout.panelWidth) bad.push(`(나) 가르개 Home 뒤 저장된 폭 ${storedLayout().panelWidth} ≠ 화면 ${a.layout.panelWidth}`);
      const cv = a.viewer!.canvas;
      const n0 = tool.guidePts.length;
      const z = await holdKey(cv, { key: 'z', code: 'KeyZ', ctrlKey: true }, () => n0 - tool.guidePts.length);
      seen.push(brief('Ctrl+Z', z));
      calm('안내 되돌리기 Ctrl+Z 누르고 있음', z, bad);
      if (z.runs !== REPEATS + 1) bad.push(`(나) Ctrl+Z 누르고 있음: 되돌린 단계 ${z.runs} — 되풀이마다 한 단계(${REPEATS + 1})여야`);
      if (z.prevented !== REPEATS) bad.push(`(마) Ctrl+Z 되풀이의 기본 동작을 막음 ${z.prevented}/${REPEATS}`);
      if (storedGuides() !== tool.guidePts.length) bad.push(`(나) Ctrl+Z 멈춘 뒤 저장된 안내 ${storedGuides()} ≠ 화면 ${tool.guidePts.length}`);
    } finally {
      vi.useRealTimers();
      lay.mockRestore();
    }
    await settle();
    expect(bad, [...bad, '— 잰 값 —', ...seen].join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(가)(나) 알림 칸은 1초에 한 번 꼴: 3D 보기 가상 커서 화살표(고르기·줄자)를 누르고 있어도, 못 넣는 측정값 칸에서 Enter를 누르고 있어도 되풀이마다 알리지 않는다', async () => {
    const bad: string[] = [];
    const seen: string[] = [];
    const v = a.viewer!;
    const cv = v.canvas;
    a.toggleMeasure(false);
    const step = vi.spyOn(v as unknown as { keyRecompute(keep?: boolean): void }, 'keyRecompute');
    fakeClock();
    try {
      // 고르기: → 로 커서를 켠 뒤 Shift+← 큰 걸음으로 누르고 있음(곧 왼쪽 끝에 닿는다 — 223차 끝 닿음 다시 알림)
      cv.focus();
      browse(cv, { key: 'ArrowRight', code: 'ArrowRight' }, false);
      await vi.advanceTimersByTimeAsync(400);
      frame();
      if (!v.keyboardCursor) bad.push('가상 커서를 켜지 못함');
      const pick = await holdKey(cv, { key: 'ArrowLeft', code: 'ArrowLeft', shiftKey: true }, () => step.mock.calls.length);
      seen.push(brief('고르기 가상 커서 Shift+←', pick));
      calm('고르기 가상 커서 Shift+← 누르고 있음', pick, bad);
      if (pick.runs !== REPEATS + 1) bad.push(`(나) 고르기 가상 커서: 걸음 ${pick.runs} — 되풀이마다(${REPEATS + 1})여야`);
      if (pick.prevented !== REPEATS) bad.push(`(마) 고르기 가상 커서 되풀이의 기본 동작을 막음 ${pick.prevented}/${REPEATS}`);
      browse(cv, { key: 'Escape', code: 'Escape' }, false);
    } finally {
      vi.useRealTimers();
    }
    // 줄자: Enter로 커서를 켠 뒤 →를 누르고 있음 — 자리 글이 걸음마다 다르다(모서리·면을 지나는 꼴 — keyHover 글을 걸음마다 바꿈)
    a.toggleMeasure(true);
    await until(() => a.measureTool?.mode === 'tape', '줄자');
    const tool = a.measureTool!;
    let n = 0;
    const hover = vi.spyOn(tool, 'keyHover').mockImplementation(() => `끝점 ${++n}`);
    fakeClock();
    try {
      cv.focus();
      browse(cv, { key: 'Enter', code: 'Enter' }, false);
      await vi.advanceTimersByTimeAsync(400);
      frame();
      if (!v.keyboardCursor) bad.push('줄자 가상 커서를 켜지 못함');
      const tape = await holdKey(cv, { key: 'ArrowRight', code: 'ArrowRight' }, () => step.mock.calls.length);
      seen.push(brief('줄자 가상 커서 →', tape));
      calm('줄자 가상 커서 → 누르고 있음', tape, bad);
      if (tape.runs !== REPEATS + 1) bad.push(`(나) 줄자 가상 커서: 걸음 ${tape.runs} — 되풀이마다(${REPEATS + 1})여야`);
      if (tape.prevented !== REPEATS) bad.push(`(마) 줄자 가상 커서 되풀이의 기본 동작을 막음 ${tape.prevented}/${REPEATS}`);
      const live = document.querySelector('.kp-live');
      seen.push(`줄자 가상 커서 알림 칸: 「${live?.textContent ?? ''}」 · 자리 글 ${n}번`);
      if (live?.getAttribute('aria-live') === 'off') bad.push('(다) 뗀 뒤 1.5초에도 가상 커서 알림 칸이 꺼진 채(aria-live off)');
      if (!/끝점 \d+/.test(live?.textContent ?? '')) bad.push(`(나) 뗀 뒤 가상 커서 알림 칸 글이 마지막 자리 글이 아님: 「${live?.textContent ?? ''}」`);
      browse(cv, { key: 'Escape', code: 'Escape' }, false);
    } finally {
      vi.useRealTimers();
      hover.mockRestore();
      step.mockRestore();
    }
    // 측정값 칸: 넣지 못하는 글로 Enter를 누르고 있음(브라우저 암묵 제출을 흉내 — 막히지 않은 Enter마다 form 제출)
    await tapeWithStart();
    a.vcb.begin('');
    const input = a.vcb.input;
    input.value = 'abc';
    const submit = vi.spyOn(a.vcb, 'submit');
    fakeClock();
    try {
      const enter = await holdKey(input, { key: 'Enter', code: 'Enter' }, () => submit.mock.calls.length);
      seen.push(brief('측정값 칸 Enter(못 넣는 글)', enter));
      calm('못 넣는 측정값 칸 Enter 누르고 있음', enter, bad);
      if (enter.runs !== 1) bad.push(`(가) 측정값 칸 Enter 누르고 있음: 넣기 ${enter.runs}번 — 한 번이어야(브라우저 암묵 제출이 되풀이마다 다시 넣음)`);
      if (enter.prevented !== REPEATS) bad.push(`(가) 측정값 칸 Enter 되풀이의 기본 동작(암묵 제출)을 막음 ${enter.prevented}/${REPEATS}`);
      if (document.activeElement !== input) bad.push('(라) 측정값 칸 Enter 되풀이 뒤 초점이 칸을 떠남');
    } finally {
      vi.useRealTimers();
      submit.mockRestore();
      browse(input, { key: 'Escape', code: 'Escape' }, false);
      a.toggleMeasure(false);
    }
    await settle();
    expect(bad, [...bad, '— 잰 값 —', ...seen].join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(나)(마) 걸음이 보이는 이어서 할 일은 keydown마다 하나 그대로: 걷기 W·나무 ↓·장면 PageDown·찾기 칸 Backspace — 저장소 쓰기 0·알림 1초에 한 번 꼴·그리기는 틀마다 한 번 안', async () => {
    const bad: string[] = [];
    const seen: string[] = [];
    const v = a.viewer!;
    const cv = v.canvas;
    const inner = v as unknown as { walkKeys: Set<string> };
    a.setWalk(true);
    fakeClock();
    try {
      const walk = await holdKey(cv, { key: 'w', code: 'KeyW' }, () => 0);
      seen.push(brief('걷기 W', walk));
      calm('걷기 W 누르고 있음', walk, bad);
      if (walk.writes.size) bad.push(`(나) 걷기 W: 저장소 쓰기 ${[...walk.writes.keys()].join(', ')}`);
      if (inner.walkKeys.size) bad.push(`(다) 걷기 W를 뗀 뒤에도 누른 걷기 키 ${inner.walkKeys.size}`);
    } finally {
      vi.useRealTimers();
      a.setWalk(false);
    }
    // 장면 넘기기: 되풀이마다 다음 장면(272차 (다) 그대로 — 마지막 장면에서 멈춤)
    a.applyPage(0);
    fakeClock();
    try {
      const page = await holdKey(cv, { key: 'PageDown', code: 'PageDown' }, () => a.doc!.page ?? 0);
      seen.push(brief('장면 PageDown', page));
      calm('장면 PageDown 누르고 있음', page, bad);
      if (page.runs !== 3) bad.push(`(나) PageDown 누르고 있음: 넘긴 장면 ${page.runs} — 장면 넷이면 셋`);
      if (page.prevented !== REPEATS) bad.push(`(마) PageDown 되풀이의 기본 동작(쪽 굴림)을 막음 ${page.prevented}/${REPEATS}`);
    } finally {
      vi.useRealTimers();
    }
    // 구성 나무 ↓: 되풀이마다 다음 줄(초점만 — 고르기는 Enter·Space)
    await tab('outline');
    const items = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="tree"] [role="treeitem"]')];
    expect(items().length, '나무 줄 넷 이상').toBeGreaterThan(3);
    const rows = items().length;
    const sel0 = a.doc!.selection;
    fakeClock();
    try {
      const tree = await holdKey(items()[0]!, { key: 'ArrowDown', code: 'ArrowDown' }, () => Math.max(0, items().indexOf(document.activeElement as HTMLElement)));
      seen.push(brief('나무 ↓', tree));
      calm('나무 ↓ 누르고 있음', tree, bad);
      if (tree.runs !== Math.min(REPEATS + 1, rows - 1)) bad.push(`(나) 나무 ↓ 누르고 있음: 옮긴 줄 ${tree.runs} — 줄마다(${Math.min(REPEATS + 1, rows - 1)})여야`);
      if (tree.prevented !== REPEATS) bad.push(`(마) 나무 ↓ 되풀이의 기본 동작(쪽 굴림)을 막음 ${tree.prevented}/${REPEATS}`);
      if (a.doc!.selection !== sel0) bad.push('(마) 나무 ↓ 누르고 있음이 고른 것을 바꿈');
    } finally {
      vi.useRealTimers();
    }
    // 찾기 칸 Backspace: 칸 것(글자마다 지움) — 목록 다시 그리기는 칠 때 120 ms 미룸, 찾은 수 알림은 멈춘 뒤 한 번(291차)
    const find = document.querySelector<HTMLInputElement>('#outline-search');
    expect(find, '구성 찾기 칸').toBeTruthy();
    find!.focus();
    find!.value = 'x'.repeat(40);
    find!.dispatchEvent(new Event('input', { bubbles: true }));
    await refilled(find!);
    await settle();
    let cleared: Promise<void> | undefined;
    fakeClock();
    try {
      const len0 = find!.value.length;
      const back = await holdKey(find!, { key: 'Backspace', code: 'Backspace' }, () => len0 - (document.querySelector<HTMLInputElement>('#outline-search')?.value.length ?? len0));
      seen.push(brief('찾기 칸 Backspace', back));
      calm('찾기 칸 Backspace 누르고 있음', back, bad);
      if (back.runs !== REPEATS + 1) bad.push(`(라) 찾기 칸 Backspace 누르고 있음: 지운 글자 ${back.runs} — 되풀이마다(${REPEATS + 1})여야`);
      if (back.prevented) bad.push(`(라) 찾기 칸 Backspace 되풀이를 앱이 막음 ${back.prevented}`);
    } finally {
      vi.useRealTimers();
      const f = document.querySelector<HTMLInputElement>('#outline-search');
      if (f) {
        f.value = '';
        f.dispatchEvent(new Event('input', { bubbles: true }));
        cleared = refilled(f);
      }
    }
    await cleared;
    await settle();
    expect(bad, [...bad, '— 잰 값 —', ...seen].join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(다) 키를 떼지 못한 채 창이 초점을 잃거나·탭이 숨거나·떠나도 누름 상태·미룬 저장·끈 알림이 남지 않는다', async () => {
    const bad: string[] = [];
    const v = a.viewer!;
    const cv = v.canvas;
    const keys = (): number => (v as unknown as { walkKeys: Set<string> }).walkKeys.size;
    // 걷기 키(코어 몫 — 앱은 키를 넘김): blur·숨김이면 뗀 것으로
    for (const how of ['blur', 'hidden'] as const) {
      a.setWalk(true);
      fakeClock();
      try {
        await holdKey(cv, { key: 'w', code: 'KeyW' }, () => 0, how, () => {
          if (keys()) bad.push(`(다) 걷기 W 누른 채 ${how} → 누른 걷기 키 ${keys()}`);
        });
      } finally {
        vi.useRealTimers();
        a.setWalk(false);
      }
    }
    // Shift 방향 잠금(측정 도구): blur·떠남(pagehide)이면 뗀 것으로(숨김만 오는 길은 창에 초점이 없어 누른 키가 없다 — 286차 판정)
    const tool = await tapeWithStart();
    for (const how of ['blur', 'pagehide'] as const) {
      fakeClock();
      try {
        await holdKey(cv, { key: 'Shift', code: 'ShiftLeft', shiftKey: true }, () => 0, how, () => {
          if ((tool as unknown as { shiftDown: boolean }).shiftDown) bad.push(`(다) Shift 누른 채 ${how} → 방향 잠금 누름이 남음`);
        });
      } finally {
        vi.useRealTimers();
      }
    }
    a.toggleMeasure(false);
    // 미룬 저장(가르개 크기·파일별 안내): 떼지 못해도 남지 않는다 — 안내는 떠날 때(pagehide) 곧바로
    for (const how of ['blur', 'hidden', 'pagehide'] as const) {
      fakeClock();
      try {
        await holdKey(a.els.resizer, { key: 'ArrowRight', code: 'ArrowRight' }, () => 0, how);
      } finally {
        vi.useRealTimers();
      }
      if (storedLayout().panelWidth !== a.layout.panelWidth) bad.push(`(다) 가르개 → 누른 채 ${how} 뒤 저장된 폭 ${storedLayout().panelWidth} ≠ 화면 ${a.layout.panelWidth}`);
    }
    const t = a.measureTool!;
    for (const how of ['blur', 'hidden', 'pagehide'] as const) {
      // 누르고 있는 동안 내내 되돌릴 것이 있게 안내 마흔을 새로 둔다(두기마다 쓰기 — 셈 밖)
      for (let i = 0; i < 40; i++) t.addGuidePoint([i * 10, how.length * 10, 0]);
      fakeClock();
      try {
        await holdKey(cv, { key: 'z', code: 'KeyZ', ctrlKey: true }, () => 0, how, () => {
          if (how === 'pagehide' && storedGuides() !== t.guidePts.length) bad.push(`(다) Ctrl+Z 누른 채 떠남(pagehide) → 그때 저장된 안내 ${storedGuides()} ≠ 화면 ${t.guidePts.length}`);
        });
      } finally {
        vi.useRealTimers();
      }
      if (storedGuides() !== t.guidePts.length) bad.push(`(다) Ctrl+Z 누른 채 ${how} 뒤 저장된 안내 ${storedGuides()} ≠ 화면 ${t.guidePts.length}`);
    }
    // 끈 알림(가상 커서 알림 칸): 떼지 못해도 다시 켠다
    for (const how of ['blur', 'hidden'] as const) {
      cv.focus();
      fakeClock();
      try {
        browse(cv, { key: 'ArrowRight', code: 'ArrowRight' }, false);
        await vi.advanceTimersByTimeAsync(400);
        frame();
        await holdKey(cv, { key: 'ArrowLeft', code: 'ArrowLeft', shiftKey: true }, () => 0, how);
        if (document.querySelector('.kp-live')?.getAttribute('aria-live') === 'off') bad.push(`(다) 가상 커서 화살표 누른 채 ${how} 뒤 알림 칸이 꺼진 채`);
        browse(cv, { key: 'Escape', code: 'Escape' }, false);
      } finally {
        vi.useRealTimers();
      }
    }
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(라) 입력 칸에서 누른 채 둔 글자 키는 칸 것 — 줄자·전체 보기·바로 가기 안내로 새지 않는다', async () => {
    const bad: string[] = [];
    await tab('outline');
    // 찾기 칸은 목록을 다시 그릴 때 새로 만들어질 수 있어 늘 다시 찾는다(초점은 같은 칸으로 — refocus)
    const box = (): HTMLInputElement => document.querySelector<HTMLInputElement>('#outline-search')!;
    expect(box(), '구성 찾기 칸').toBeTruthy();
    const fit = vi.spyOn(a.viewer!, 'fit').mockImplementation(() => Promise.resolve(true));
    let cleared: Promise<void> | undefined;
    fakeClock();
    try {
      for (const [key, code] of [
        ['t', 'KeyT'],
        ['f', 'KeyF'],
        ['?', 'Slash'],
        ['1', 'Digit1'],
      ] as const) {
        box().value = '';
        const h = await holdKey(box(), { key, code, shiftKey: key === '?' }, () => box().value.length);
        if (h.runs !== REPEATS + 1) bad.push(`(라) 찾기 칸 ${key} 누르고 있음: 칸에 든 글자 ${h.runs} — ${REPEATS + 1}이어야`);
        if (h.prevented) bad.push(`(라) 찾기 칸 ${key} 되풀이를 앱이 막음 ${h.prevented}`);
        if (a.measureTool?.mode || fit.mock.calls.length || a.shortcutsClose) bad.push(`(라) 찾기 칸 ${key} 누르고 있음이 앱 단축키로 샘(줄자 ${a.measureTool?.mode} · 전체 보기 ${fit.mock.calls.length} · 안내 ${!!a.shortcutsClose})`);
      }
    } finally {
      vi.useRealTimers();
      fit.mockRestore();
      box().value = '';
      box().dispatchEvent(new Event('input', { bubbles: true }));
      cleared = refilled(box());
    }
    await cleared;
    await settle();
    expect(bad, bad.join('\n')).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(정적) 앱 키 듣개 자리는 294차 감사 표(progress.md 표 ㄱ)와 같다 — 새 keydown·keyup 듣개는 되풀이 판정을 표에 더한 뒤 이 셈을 고친다', () => {
    const dir = join(__dirname, '../../src/app');
    // 주석을 뺀 글로 센다(주석 안 낱말을 세지 않게)
    const code = (f: string): string =>
      readFileSync(join(dir, f), 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
    const seen: Record<string, number> = {};
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.ts')).sort()) {
      const n = (code(f).match(/addEventListener\(\s*'key(?:down|up)'|capture<KeyboardEvent>\(\s*\w+,\s*'keydown'/g) ?? []).length;
      if (n) seen[f] = n;
    }
    // app 6(도구 막대·창 keydown·창 keyup·장면 탭·가르개·메뉴), exporter 1, infotab 3(나무·나무 줄·찾기 칸), measure 1(창 캡처 — Shift+Tab 되돌리기 버림), panel 1, picklist 2, shortcuts 1, vcb 1,
    // openurl 1(유입 ④-1 파일 주소 창 상자 — Esc만 「취소」, 되풀이 Esc도 한 번 닫으면 끝: close는 한 번만)
    // exportmesh 1(559차 3D 파일 저장 창 상자 — Esc만 「닫기」, 되풀이 Esc도 한 번 닫으면 끝. Enter 되풀이는 앱 창 키가 막는다)
    // costview 1(598차 재료비의 값의 칸 — Enter로 다음 칸, 되풀이 Enter는 막기만 하고 넘기지 않는다: 누르고 있으면 여러 칸을 지나친다)
    // matchview 1(611차 무늬를 이을 묶음에 더할 번호의 칸 — Enter가 곁의 「더하기」를 하고 바깥의 「배치하기」를 부르지 않는다. 되풀이 Enter는 이미 비운 칸이라 아무 일 없다)
    // shopview 1(601차 작업장 화면의 상자 — Esc만: 부품 하나를 보는 중이면 목록으로, 아니면 닫기. 되풀이 Esc는 목록을 거쳐 닫히고 끝)
    expect(seen).toEqual({ 'app.ts': 6, 'costview.ts': 1, 'exporter.ts': 1, 'exportmesh.ts': 1, 'infotab.ts': 3, 'matchview.ts': 1, 'measure.ts': 1, 'openurl.ts': 1, 'panel.ts': 1, 'picklist.ts': 2, 'shopview.ts': 1, 'shortcuts.ts': 1, 'vcb.ts': 1 });
  });
});
