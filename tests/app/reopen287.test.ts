// @vitest-environment jsdom
/**
 * 287차: 문서를 거듭 열고 닫을 때 새는 것 견딤 감사 — 사용자는 한 탭에서 SketchUp 파일을 수십 개 차례로 연다(모형 라이브러리 훑기 — 끌어 놓기·최근 문서·예제).
 * 문서마다 거는 것(창·문서·몸 듣개, 워커 — 해석·지문, 임시 주소 — 재질 견본·미리보기 그림, ResizeObserver·MutationObserver, 시계·그림 틀)을 다음 문서를 열 때 거두지 않으면
 * 열 때마다 쌓여 몇십 번 뒤 느려지거나 탭이 죽고, 옛 문서의 늦은 답이 새 문서 상태를 건드린다. SKP 앱에는 문서 닫기 동작이 없다 — 다음 문서를 열면 앞 문서가 닫힌다.
 * 254차(listeners254)는 setDoc을 바로 불러 듣기·관찰자를 셌다(해석 워커 없음). 이 시험은 실제 열기 길(openFile → 해석 손님 → 해석 워커 — 같은 스레드 흉내, retain262 꼴)로
 * 같은 작은 예제 파일(무늬 셋·그림 아홉 — 재질 견본 주소)을 다섯 번 차례로 열어, 열 때마다 (가) 창·문서·몸 듣개(vi.spyOn으로 감싸 셈) (나) 살아 있는 워커·관찰자·시계·그림 틀
 * (다) 살아 있는 임시 주소 수가 첫 열기 뒤와 같은지 본다(앱 평생 몫은 첫 열기에서만 는다 — 「열기 한 번에 느는 수」가 0).
 * 큰 모형 길(해석 워커가 결과에 separatePrint — 지문은 따로 된 지문 워커가 구한다, 34차)도 다섯 번: (나) 앞 문서의 지문 워커가 다음 문서에서 끝나는지,
 * (라) 늦게 온 앞 문서의 지문이 새 문서의 안내 열쇠를 바꾸지 않는지. 지문 워커 흉내는 시험이 답할 때까지 답하지 않는다(큰 파일의 긴 지문).
 * 고친 것(.runtime/r287/progress.md 표 A): W2 app.ts openBlob — 화면이 새 문서로 바뀌면 앞 문서의 지문을 버린다(지문 워커를 끝냄).
 * 파일 끝에 감싼 듣개·시계(vi.spyOn)와 가짜(워커·임시 주소·관찰자·그림 틀)를 되돌리고 남은 시계를 비운다(공용 규칙 18번 — 19번 공용 설정과 함께).
 * 369차(CI — 실시간 기다림): 앱 시계는 진짜 시간과 함께 흐르는 가짜 시계 — 조용함을 기다릴 때 앱의 1초 안 시계(보기 기록 380 ms 등)를 진짜 시계로 기다리지 않고 넘긴다.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { digestHex } from '../../src/app/guidestore';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
/** 시험 도우미·워커 흉내가 쓰는 시계(아래 시계 장부 밖 — 앱 시계만 센다) */
const realTimeout = setTimeout;

// ───────────────────────── 해석·지문 워커 흉내 ─────────────────────────

/** 해석 워커 모듈의 self 흉내(같은 스레드 — retain262 꼴): 모듈이 onmessage를 달고 postMessage로 답한다 */
let parser: FakeWorker | null = null;
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = parser;
    if (w) realTimeout(() => w.deliver(data), 0);
  },
};
/** 큰 모형 흉내를 낼 파일 이름: 결과에 separatePrint를 달고 해석 워커의 지문은 보내지 않는다(큰 모형의 워커 꼴 — parse.worker.ts) */
const BIG = 'big-model.skp';
const apart = new Set<number>();
/** 살아 있는 워커(종류마다 — 만들면 넣고 끝내면 뺀다) */
const workers = { parse: new Set<FakeWorker>(), print: new Set<FakeWorker>() };
class FakeWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  readonly kind: 'parse' | 'print';
  /** 지문 워커가 받은 요청 id */
  asked = -1;
  constructor(url: URL | string) {
    const u = String(url);
    // 풀기 워커는 만들지 못한다(해석 워커 모듈이 같은 스레드에서 푼다 — retain262 꼴)
    if (u.includes('parse.worker')) this.kind = 'parse';
    else if (u.includes('print.worker')) this.kind = 'print';
    else throw new Error('이 시험은 해석·지문 워커만 흉내 낸다');
    workers[this.kind].add(this);
    if (this.kind === 'parse') parser = this;
  }
  postMessage(data: unknown): void {
    if (!workers[this.kind].has(this)) return;
    const m = data as { type?: string; id?: number; name?: string };
    // 지문 워커: 큰 파일의 긴 지문 — 시험이 answer로 답할 때까지 답하지 않는다
    if (this.kind === 'print') {
      this.asked = m.id ?? -1;
      return;
    }
    if (m?.type === 'open' && m.name === BIG) apart.add(m.id!);
    realTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  /** 해석 워커 모듈의 답을 화면에(큰 모형 흉내면 결과에 separatePrint, 지문은 보내지 않음) */
  deliver(data: unknown): void {
    if (!workers.parse.has(this)) return;
    const m = data as { type?: string; id?: number; separatePrint?: boolean };
    if (m?.id !== undefined && apart.has(m.id)) {
      if (m.type === 'print') return;
      if (m.type === 'done') m.separatePrint = true;
    }
    this.onmessage?.({ data } as MessageEvent);
  }
  /** 지문 워커의 답(끝낸 워커면 오지 않는다) */
  answer(digest: ArrayBuffer): void {
    if (workers.print.has(this)) this.onmessage?.({ data: { type: 'print', id: this.asked, digest } } as MessageEvent);
  }
  terminate(): void {
    workers[this.kind].delete(this);
    if (parser === this) parser = null;
  }
}

// ───────────────────────── 세는 것: 듣개·주소·관찰자·시계·그림 틀 ─────────────────────────

/** 살아 있는 창·문서·몸 듣개: 「대상 사건(캡처)」 → 처리기(같은 사건·처리기·캡처는 한 번 — DOM 규칙) */
const listeners = new Map<string, Set<unknown>>();
function noteListener(target: string, type: unknown, fn: unknown, opts: unknown, on: boolean): void {
  if (!fn) return;
  const o = typeof opts === 'object' && opts !== null ? (opts as AddEventListenerOptions) : null;
  const key = `${target} ${String(type)}${(typeof opts === 'boolean' ? opts : !!o?.capture) ? ' 캡처' : ''}`;
  let s = listeners.get(key);
  if (!s) listeners.set(key, (s = new Set()));
  if (!on) return void s.delete(fn);
  // 한 번 듣기는 울리면 스스로 떨어진다(셈 밖), { signal }로 단 것은 그 신호가 끊기면 떨어진다
  if (o?.once) return;
  s.add(fn);
  const set = s;
  o?.signal?.addEventListener('abort', () => set.delete(fn), { once: true });
}
/** 살아 있는 임시 주소(만들면 넣고 풀면 뺀다 — jsdom에는 없다) */
const urls = new Set<string>();
/** 살아 있는 관찰자(observe 뒤 disconnect 전) */
const observers = { MutationObserver: new Set<object>(), ResizeObserver: new Set<object>() };
class FakeRO {
  observe(): void {
    observers.ResizeObserver.add(this);
  }
  unobserve(): void {}
  disconnect(): void {
    observers.ResizeObserver.delete(this);
  }
}
/** 앱이 건 시계 장부(울리면·비우면 뺀다): id → 기다림·되풀이 */
const timers = new Map<unknown, { ms: number; repeat: boolean }>();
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

/** 지금 살아 있는 것의 수(이름 → 수, 0은 뺀다) */
function snap(): Record<string, number> {
  const out: Record<string, number> = {};
  const put = (k: string, n: number): void => void (n && (out[k] = n));
  for (const [k, s] of listeners) put(`듣개 ${k}`, s.size);
  put('워커 해석', workers.parse.size);
  put('워커 지문', workers.print.size);
  put('관찰자 MutationObserver', observers.MutationObserver.size);
  put('관찰자 ResizeObserver', observers.ResizeObserver.size);
  put('임시 주소', urls.size);
  const all = [...timers.values()];
  put('시계 되풀이', all.filter((t) => t.repeat).length);
  put('시계 1초 넘게 기다림', all.filter((t) => !t.repeat && t.ms > 1_000).length);
  put('시계 1초 안', all.filter((t) => !t.repeat && t.ms <= 1_000).length);
  put('그림 틀', frames.size);
  return out;
}
/** 앞 셈과 다른 것: 「이름 앞 → 뒤」 */
function grew(base: Record<string, number>, now: Record<string, number>, what: string): string[] {
  const out: string[] = [];
  for (const k of new Set([...Object.keys(base), ...Object.keys(now)])) if ((base[k] ?? 0) !== (now[k] ?? 0)) out.push(`${what}: ${k} ${base[k] ?? 0} → ${now[k] ?? 0}`);
  return out;
}

/**
 * 조용해질 때까지: 그림 틀을 돌리며 DOM이 매크로 작업 네 차례 잇달아 바뀌지 않고 앱이 건 1초 안 한 번 시계가 다 울릴 때까지, 마감 5초(공용 규칙 13번).
 * 마감이 지나면 그대로 셈한다(끝나지 않는 짧은 시계 사슬은 셈에 남는다).
 * 369차: 앱 시계는 가짜 시계(beforeAll) — DOM이 조용한데 1초 안 한 번 시계가 남았으면 다음 시계까지 넘긴다(그 사이 울릴 다른 시계도 차례대로 운다 — 진짜 시계로
 * 기다린 것과 같은 차례). 마감 5초는 앱 시계(가짜 performance — 진짜 시간과 넘긴 시간을 함께 셈)로 잰다
 */
async function quiet(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let calm = 0, end = performance.now() + 5_000; calm < 4 && performance.now() < end; ) {
      changed = false;
      await new Promise((r) => realTimeout(r, 0));
      frame();
      const short = [...timers.values()].some((t) => !t.repeat && t.ms <= 1_000);
      if (short && !changed) vi.advanceTimersToNextTimer();
      calm = changed || short ? 0 : calm + 1;
    }
  } finally {
    watch.disconnect();
  }
}
/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  els: { busy: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  loadFailed(name: string, retry: () => unknown, error: unknown, key?: string): void;
}
const SAMPLE = sampleSkpBytes();
const undo: (() => void)[] = [];
const spies: { mockRestore(): void }[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let a: Inner;
let dispose: (() => void) | null = null;
/** 측정 도구의 안내 열쇠(지금 문서의 파일 내용 지문 16진 — 받기 전 null) */
const fileKey = (): string | null => (a.measureTool as unknown as { fileKey: string | null }).fileKey;

/** 같은 바이트의 파일을 열어 화면에 올리고 조용해질 때까지 — 새 문서를 돌려준다 */
async function open(name: string): Promise<SkpDoc> {
  const before = a.doc;
  // 기다리지 않고 연다 — 열기는 그림 틀 한 번을 기다리고(화면에 올리는 중), 그림 틀은 아래 기다림이 돌린다
  const going = a.openFile(new File([SAMPLE as BlobPart], name));
  await until(() => !!a.doc && a.doc !== before && a.els.busy.hidden === true, `${name}을(를) 여는 중`);
  await going;
  await quiet();
  return a.doc!;
}

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — retain262·hiddentab286이 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter')]) await m;
  // 해석 워커 모듈: 맨 위에서 self를 쥐므로(const ctx = self) 불러오는 동안만 self를 흉내 칸으로(retain262 꼴)
  const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    await import('../../src/worker/parse.worker');
  } finally {
    if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
  expect(typeof scope.onmessage).toBe('function');
  vi.stubGlobal('Worker', FakeWorker);
  // jsdom Blob에는 arrayBuffer가 없다(해석기가 읽는다 — FileReader로)
  if (typeof Blob.prototype.arrayBuffer !== 'function') {
    Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
      return new Promise((ok, fail) => {
        const fr = new FileReader();
        fr.onload = () => ok(fr.result as ArrayBuffer);
        fr.onerror = () => fail(fr.error);
        fr.readAsArrayBuffer(this);
      });
    };
    undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
  }
  // 임시 주소(jsdom에 없다): 만든 것·푼 것을 센다
  const u = URL as unknown as Record<string, unknown>;
  const savedUrl = [u.createObjectURL, u.revokeObjectURL];
  let n = 0;
  u.createObjectURL = (): string => {
    const s = `blob:r287/${++n}`;
    urls.add(s);
    return s;
  };
  u.revokeObjectURL = (s: string): void => void urls.delete(s);
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = savedUrl));
  // 관찰자: MutationObserver는 jsdom 것을 그대로 쓰고 observe·disconnect만 센다(listeners254 꼴), ResizeObserver는 흉내
  const mo = MutationObserver.prototype;
  const observe = mo.observe;
  const disconnect = mo.disconnect;
  mo.observe = function (this: MutationObserver, t: Node, o?: MutationObserverInit) {
    observers.MutationObserver.add(this);
    return observe.call(this, t, o);
  };
  mo.disconnect = function (this: MutationObserver) {
    observers.MutationObserver.delete(this);
    return disconnect.call(this);
  };
  undo.push(() => {
    mo.observe = observe;
    mo.disconnect = disconnect;
  });
  vi.stubGlobal('ResizeObserver', FakeRO);
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
  const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
  const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
  const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
  const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  window.addEventListener('error', onWinError);
  window.addEventListener('unhandledrejection', onWinRejection);
  undo.push(() => {
    process.off('unhandledRejection', onRejection);
    process.off('uncaughtException', onException);
    window.removeEventListener('error', onWinError);
    window.removeEventListener('unhandledrejection', onWinRejection);
  });
  // 창·문서·몸 듣개를 감싸 센다(vi.spyOn — 창은 jsdom 창에 묶인 함수를 돌려주는 전역 getter라 spyOn이 getter째 감싼다). 시험이 위에서 단 것은 셈 밖
  for (const [name, t] of [
    ['창', window as EventTarget],
    ['문서', document as EventTarget],
    ['몸', document.body as EventTarget],
  ] as const) {
    const add = t.addEventListener;
    const remove = t.removeEventListener;
    spies.push(
      vi.spyOn(t, 'addEventListener').mockImplementation(function (this: unknown, type: string, fn: EventListenerOrEventListenerObject | null, opts?: boolean | AddEventListenerOptions) {
        noteListener(name, type, fn, opts, true);
        return add.call(this ?? t, type, fn, opts);
      }),
      vi.spyOn(t, 'removeEventListener').mockImplementation(function (this: unknown, type: string, fn: EventListenerOrEventListenerObject | null, opts?: boolean | EventListenerOptions) {
        noteListener(name, type, fn, opts, false);
        return remove.call(this ?? t, type, fn, opts);
      }),
    );
  }
  // 369차(CI — 실시간 기다림): 앱 시계는 가짜 시계 위에서 돈다 — 진짜 시간과 함께 1 ms씩 흐르고(shouldAdvanceTime: 0 ms·해석·열기 사슬은 그대로 돈다),
  // quiet()가 DOM이 조용한데 앱이 건 1초 안 한 번 시계(열 때마다 보기 기록 HISTORY_SETTLE_MS + 30 = 380 ms 등)만 남으면 다음 시계까지 넘긴다(전에는 그 시간을
  // 진짜 시계로 돌며 기다렸다 — 열기 열하나). performance도 같은 가짜 시계(앱의 시간 견줌 — 기록 settle 등 — 이 넘긴 시간을 본다). 세는 것·단언은 그대로. 파일 끝에 되돌린다
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'], shouldAdvanceTime: true, advanceTimeDelta: 1 });
  // 앱 시계 장부(vi.spyOn — 공용 규칙 18번: 파일 끝에 남은 것을 비운다). 울리면·비우면 뺀다 — 가짜 시계 위(369차)
  const setT = globalThis.setTimeout;
  const setI = globalThis.setInterval;
  const clearT = globalThis.clearTimeout;
  const clearI = globalThis.clearInterval;
  const arm = (real: typeof setTimeout, repeat: boolean) =>
    function (fn: unknown, ms?: number, ...args: unknown[]) {
      if (typeof fn !== 'function') return real(fn as never, ms);
      const id = real(() => {
        if (!repeat) timers.delete(id);
        (fn as (...x: unknown[]) => unknown)(...args);
      }, ms);
      timers.set(id, { ms: Number(ms) || 0, repeat });
      return id;
    } as typeof setTimeout;
  const disarm = (real: typeof clearTimeout) =>
    function (id?: unknown) {
      timers.delete(id);
      real(id as never);
    };
  spies.push(
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(arm(setT, false)),
    vi.spyOn(globalThis, 'setInterval').mockImplementation(arm(setI as unknown as typeof setTimeout, true) as unknown as typeof setInterval),
    vi.spyOn(globalThis, 'clearTimeout').mockImplementation(disarm(clearT)),
    vi.spyOn(globalThis, 'clearInterval').mockImplementation(disarm(clearI as unknown as typeof clearTimeout)),
  );
  undo.push(() => {
    for (const id of timers.keys()) {
      clearT(id as never);
      clearI(id as never);
    }
    timers.clear();
  });
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  dispose = await installLocalization(root, (...x) => a.loadFailed(...x));
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await quiet();
});
afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  frames.clear();
  for (const s of spies.splice(0).reverse()) s.mockRestore();
  for (const f of undo.splice(0).reverse()) f();
  // 369차: 시계 장부를 비운 뒤 가짜 시계를 거둔다(남은 가짜 시계는 울리지 않는다 — 파일 끝)
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('287차: 실제 앱 — 같은 파일을 다섯 번 차례로 열어도 문서마다 거는 것이 쌓이지 않는다', { timeout: 30_000 }, () => {
  it('(가)·(나)·(다) 작은 문서(무늬·견본 그림): 창·문서·몸 듣개, 해석·지문 워커, 관찰자, 시계·그림 틀, 임시 주소가 둘째~다섯째 열기 뒤 첫 열기 뒤와 같다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const seen: Record<string, number>[] = [];
    const docs: SkpDoc[] = [];
    const docUrls: number[] = [];
    for (let i = 1; i <= 5; i++) {
      docs.push(await open('model.skp'));
      docUrls.push(a.doc?.images?.urls.length ?? 0);
      seen.push(snap());
      if (i > 1) bad.push(...grew(seen[0]!, seen[i - 1]!, `열기 ${i}`));
    }
    // 시험이 뜻이 있으려면: 문서에 그림 주소(견본·미리보기)가 있고, 해석 워커 하나를 다시 쓰며, 문서는 매번 새것이다
    expect.soft(docUrls[0], '그림 주소(예제)').toBeGreaterThan(0);
    expect.soft(new Set(docs).size).toBe(5);
    expect.soft(seen.map((s) => s['임시 주소'] ?? 0), '열 때마다 살아 있는 임시 주소 = 지금 문서의 주소').toEqual(docUrls);
    expect.soft(seen[0]!['워커 해석'], '해석 워커 하나를 다시 쓴다').toBe(1);
    // 감싸기가 센다: 앱 평생 창·문서 듣개(bindWindow·측정 도구·번역층)와 관찰자(덧그림·번역층)가 셈에 있다
    expect.soft(['듣개 창', '듣개 문서', '관찰자'].filter((p) => !Object.keys(seen[0]!).some((k) => k.startsWith(p))), '세지 못한 무리').toEqual([]);
    console.info(`[287차] 첫 열기 뒤 셈: ${JSON.stringify(seen[0])}`);
    expect(bad, `열기 한 번에 는 것:\n${bad.join('\n')}`).toEqual([]);
    expect(frameErrors).toEqual([]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(나)·(라) 큰 모형 길(지문 워커를 따로): 앞 문서의 지문 워커는 다음 문서가 화면에 오면 끝나고, 늦게 온 앞 문서의 지문은 새 문서의 안내 열쇠를 바꾸지 않는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const seen: Record<string, number>[] = [];
    // 한 번 먼저 연다(작은 문서 뒤 첫 큰 문서 — 앞 지문이 없어 해석 워커를 곧바로 끝낸다). 그 뒤 다섯 번은 앞 문서의 지문이 아직 오지 않은 채 다음 문서를 연다
    await open(BIG);
    let prev = [...workers.print].at(-1) ?? null;
    expect(prev, '첫 큰 문서의 지문 워커').not.toBeNull();
    for (let i = 1; i <= 5; i++) {
      await open(BIG);
      const mine = [...workers.print].find((w) => w.asked > (prev?.asked ?? -1)) ?? null;
      if (!mine) bad.push(`열기 ${i}: 이 문서의 지문 워커가 없음`);
      // (나) 다음 문서가 화면에 오면 앞 문서의 지문 워커는 끝난다 — 살아 있는 것은 지금 문서의 것 하나
      const others = [...workers.print].filter((w) => w !== mine);
      if (others.length) bad.push(`열기 ${i}: 앞 문서의 지문 워커가 살아 있음 ${others.length}(요청 ${others.map((w) => w.asked).join('·')})`);
      seen.push(snap());
      if (i > 1) bad.push(...grew(seen[0]!, seen[i - 1]!, `열기 ${i}`));
      // (라) 앞 문서의 지문이 이제야 온다(끝낸 워커면 오지 않음) — 지금 문서의 안내 열쇠는 그대로(아직 받지 못함 null)
      prev?.answer(new Uint8Array([i, 0xaa]).buffer);
      await quiet();
      if (fileKey() !== null) bad.push(`열기 ${i}: 늦게 온 앞 문서의 지문이 지금 문서의 안내 열쇠가 됨(${fileKey()})`);
      prev = mine;
    }
    // 마지막 문서의 지문은 받는다 — 그 뒤 살아 있는 지문 워커는 없다(앞 문서들의 것도)
    const digest = new Uint8Array([7, 0xbb]).buffer;
    prev?.answer(digest);
    await quiet();
    if (fileKey() !== digestHex(digest)) bad.push(`마지막 문서의 지문을 받은 뒤 안내 열쇠 ${fileKey()} — ${digestHex(digest)}여야 함`);
    if (workers.print.size) bad.push(`다섯 번 연 뒤 마지막 지문을 받았는데 살아 있는 지문 워커 ${workers.print.size}`);
    expect(bad, `어긴 것:\n${bad.join('\n')}`).toEqual([]);
    expect(frameErrors).toEqual([]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('정적: 창·문서 듣개는 앱 평생 한 번 거는 자리(bindWindow)와 한 번 듣기(once)뿐이고, openBlob은 새 문서를 화면에 올린 뒤 앞 문서의 지문을 버린다', () => {
    const app = read('src/app/app.ts');
    const lines = app.split('\n');
    const bad: string[] = [];
    let fn = '';
    lines.forEach((l, i) => {
      const m = /^ {2}(?:private |async |static )*([A-Za-z_]+)\(.*\{$/.exec(l);
      if (m) fn = m[1]!;
      if (/(?:window|document|document\.body)\.addEventListener\(/.test(l) && fn !== 'bindWindow' && !l.includes('once: true')) bad.push(`app.ts:${i + 1} ${fn} — ${l.trim()}`);
    });
    expect(bad, `문서·동작마다 거는 창·문서 듣개:\n${bad.join('\n')}`).toEqual([]);
    const body = app.slice(app.indexOf('  private async openBlob('), app.indexOf('  private setDoc('));
    const set = body.indexOf('const uploaded = this.setDoc(');
    const drop = body.indexOf('this.dropPrint?.()');
    expect(set, 'openBlob의 setDoc 부름').toBeGreaterThan(0);
    expect(drop > set, 'setDoc 뒤에 앞 문서의 지문 버리기').toBe(true);
  });
});
