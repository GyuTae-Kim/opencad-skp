// @vitest-environment jsdom
/**
 * 314차: 가만히 있을 때 일 감사(배터리·발열 — NC 300차와 같은 주제).
 * 기준: 휴대폰 사용자는 모형을 연 채 휴대폰을 내려놓거나 회의 중 화면을 켜 둔다. 그동안 입력이 없는데 앱이 화면을 다시 그리거나 시계를 돌리면
 * 배터리가 닳고 기기가 뜨거워진다. 그래서
 * (가) 모형이 열린 채 입력이 없을 때 앱의 그림 틀(requestAnimationFrame)·setInterval·되풀이 setTimeout이 멈추고,
 * (나) 앱이 코어에 다시 그리기(코어 invalidate)를 거듭 요청하지 않으며 — 카메라 굴림·장면 전환·장면 재생·걷기(조이스틱·중력)·측정·그림자·단면이 끝난 뒤,
 * (다) 장면 재생을 멈춘 뒤·걷기와 측정을 끈 뒤·알림이 닫힌 뒤 고리·시계가 남지 않고, 재생·걷기 중에도 닫힌 시트(패널)·장면 탭 줄을 틀마다 다시 그리지 않으며,
 * (라) 해석 워커가 일하지 않는다(끝난 뒤 주고받는 메시지 0).
 * (마) 숨은 탭은 286차(hiddentab286) 규칙 그대로 — 여기서 다시 판정하지 않는다. (바) 장면 시간·재생·걷기·알림 시간은 앱 값 그대로 잰다.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 그리기 문맥만 가짜 WebGL2, tests/fakegl)에서 예제 모형을 실제 해석 워커 코드로(같은 스레드 — empty311 꼴) 연다.
 * 일을 한 번씩 한 뒤 끝내고, 가짜 시계로 5초 가라앉힌 다음 60초 동안 새로 예약되는 그림 틀·시계·워커 메시지·코어 invalidate를 센다 — 0이어야 하고
 * 어긴 것은 예약한 자리(소스 파일:줄) 목록 전체를 메시지로 낸다. 고리·시계 자리 표(소스 글)는 .runtime/r314/progress.md 표 A와 같다.
 * (B) deploy.yml 「Confirm the live site serves this build」(소스 글·가짜 curl 셸 — 작업 요약은 이 시험이 만든 임시 폴더 안 파일, 공용 규칙 26번).
 * 파일 끝 정리(공용 규칙 18·19번): 앱·코어 뷰어를 거두고 가짜 시계·그림 틀·전역 가짜·문서를 되돌린다(19번 공용 설정 tests/file-end-timers.ts와 함께).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fillTemplate } from 'opencad-site-kit/pwa/sw-plugin';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { tapeResult } from '../../src/app/measure';
import { slideDurationMs } from '../../src/app/pages';
import type { SkpDoc } from '../../src/app/doc';
import { decomment } from '../decomment';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
/** 주석을 뺀 소스 글(hiddentab286 꼴) */
const code = (p: string): string => decomment(read(p));

/** 일이 끝난 뒤 가라앉히는 시간과 가만히 재는 시간(가짜 시계 ms) */
const SETTLE_MS = 5_000;
const IDLE_MS = 60_000;

// ───────────────────────── 재는 길: 새로 예약되는 것 ─────────────────────────

/** 재는 동안만 적는다 */
let watching = false;
/** 「종류 자리」 — 자리는 스택에서 앱·워커·코어 소스 첫 줄(파일:줄) */
const booked: string[] = [];
function where(): string {
  for (const l of (new Error().stack ?? '').split('\n')) {
    const m = /(src\/(?:app|worker)\/[\w.]+\.ts|opencad-viewer3d\/src\/[\w./]+\.ts):(\d+)/.exec(l);
    if (m) return `${m[1]}:${m[2]}`;
  }
  return '(앱·코어 밖)';
}
const book = (what: string): void => void (watching && booked.push(`${what} ${where()}`));

type TimerFn = (fn: unknown, ms?: number, ...rest: unknown[]) => unknown;
/** 시계 걸기를 센다(재는 동안만 감싸고 되돌린다 — 가짜 시계 위에 얹힘) */
function watchTimers(): () => void {
  const hosts = [...new Set<Record<string, unknown>>([globalThis as unknown as Record<string, unknown>, window as unknown as Record<string, unknown>])];
  const saved = hosts.map((h) => ({ t: h.setTimeout as TimerFn, i: h.setInterval as TimerFn }));
  hosts.forEach((h, k) => {
    const s = saved[k]!;
    h.setTimeout = (fn: unknown, ms?: number, ...rest: unknown[]): unknown => (book(`setTimeout ${ms ?? 0} ms`), s.t(fn, ms, ...rest));
    h.setInterval = (fn: unknown, ms?: number, ...rest: unknown[]): unknown => (book(`setInterval ${ms ?? 0} ms`), s.i(fn, ms, ...rest));
  });
  return () =>
    hosts.forEach((h, k) => {
      h.setTimeout = saved[k]!.t;
      h.setInterval = saved[k]!.i;
    });
}
/** 코어 다시 그리기 요청(뷰어 invalidate — 코어 안 private 메서드, 인스턴스에 얹었다 뗀다)을 센다 */
function watchCore(): () => void {
  const v = a.viewer as unknown as Record<string, unknown>;
  const orig = v.invalidate as (this: unknown) => void;
  v.invalidate = function (this: unknown): void {
    book('코어 invalidate');
    orig.call(this);
  };
  return () => void Reflect.deleteProperty(v, 'invalidate');
}
/** 닫힌 시트·장면 탭 줄 바뀜(take는 그때까지 쌓인 바뀜 수를 돌려주고 비운다) */
function watchDom(els: Element[]): { take(): number; stop(): void } {
  const mo = new MutationObserver(() => {});
  for (const el of els) mo.observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
  return { take: () => mo.takeRecords().length, stop: () => mo.disconnect() };
}

// ───────────────────────── 해석 워커를 같은 스레드에서(empty311 꼴) ─────────────────────────

let current: FakeParseWorker | null = null;
/** 만든 해석 워커 수(시험 틀 — 열기가 워커 길을 지났는지) */
let workers = 0;
const kind = (d: unknown): string => String((d as { type?: unknown } | null)?.type ?? '?');
/** 워커 쪽 self 흉내: 워커 모듈이 onmessage를 달고 postMessage로 답한다 */
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    book(`워커 → 앱 postMessage ${kind(data)}`);
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  onmessageerror: ((ev: MessageEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
    workers++;
  }
  postMessage(data: unknown): void {
    book(`앱 → 워커 postMessage ${kind(data)}`);
    if (this.dead) return;
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

// ───────────────────────── 그림 틀·시계 ─────────────────────────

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
/** 마이크로 작업만 비운다(가짜 시계 동안 — 약속 사슬; 공용 규칙 13번 예외 꼴) */
async function flush(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}
/** 가짜 시계(그림 틀은 손으로 — 위 frame) */
const fake = (): void => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date', 'performance'] });
/** 가짜 시계로 ms만큼 step씩 흘리며 그림 틀을 돌린다 — dom을 주면 바뀐 틀 수를 돌려준다 */
async function run(ms: number, step = 32, dom?: { take(): number }): Promise<number> {
  let changed = 0;
  for (let t = 0; t < ms; t += step) {
    vi.advanceTimersByTime(Math.min(step, ms - t));
    frame();
    await flush();
    if (dom?.take()) changed++;
  }
  return changed;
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
/** 조건이 설 때까지(마감 5초 — 진짜 시계에서만) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 포인터 사건(jsdom — 마우스 사건에 포인터 칸을 붙임) */
const ptr = (type: string, init: MouseEventInit & { pointerType: string; pointerId?: number }): MouseEvent =>
  Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, composed: true, ...init }), { pointerType: init.pointerType, pointerId: init.pointerId ?? 1, isPrimary: true });
const rect = (x: number, y: number, w: number, h: number): DOMRect => ({ x, y, left: x, top: y, right: x + w, bottom: y + h, width: w, height: h, toJSON: () => ({}) }) as DOMRect;

// ───────────────────────── 실제 앱 ─────────────────────────

interface Camera {
  target: number[];
  yaw: number;
  pitch: number;
  distance: number;
}
interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; getCamera(): Camera; orbitBy(dYaw: number, dPitch: number): void; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { mode: string | null; setResult(r: unknown): void; dispose(): void } | null;
  panel: { el: HTMLElement };
  stick: { el: HTMLElement };
  walking: boolean;
  sliding: boolean;
  els: { measureBar: HTMLElement; measureFlash: HTMLElement; busy: HTMLElement; sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(f: File): Promise<unknown>;
  toggleMeasure(on?: boolean): void;
  copyMeasure(which: number | 'all' | 'current'): void;
  setWalk(on: boolean): void;
  viewBack(): void;
  applyPage(index: number, fromSlideshow?: boolean): number;
  startSlideshow(): void;
  stopSlideshow(): void;
  setShadows(on: boolean): void;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 측정 띠 알림이 보이는 시간(앱 코드의 flashMeasure 기본값 — 손으로 세지 않는다) */
const FLASH_MS = Number(/private flashMeasure\(text: string, ms = (\d+)/.exec(read('src/app/app.ts'))?.[1]);
const camKey = (c: Camera): string => JSON.stringify([...c.target, c.yaw, c.pitch, c.distance].map((n) => Number(n.toFixed(6))));

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께 — 겹쳐도 둘 다 같은 시계를 비움)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — hiddentab286·empty311이 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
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
  // 해석 워커 모듈: 맨 위에서 self를 쥐므로 불러오는 동안만 self를 흉내 칸으로(empty311 꼴)
  const selfDesc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    await import('../../src/worker/parse.worker');
  } finally {
    if (selfDesc) Object.defineProperty(globalThis, 'self', selfDesc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
  expect(typeof scope.onmessage).toBe('function');
  vi.stubGlobal('Worker', FakeParseWorker);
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
  const u = URL as unknown as Record<string, unknown>;
  const urls = [u.createObjectURL, u.revokeObjectURL];
  u.createObjectURL = () => 'blob:r314';
  u.revokeObjectURL = () => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
  const ownClip = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.resolve() } });
  undo.push(() => (ownClip ? Object.defineProperty(navigator, 'clipboard', ownClip) : Reflect.deleteProperty(navigator, 'clipboard')));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  // 손가락 휴대폰: 좁은 화면·손가락 질의가 맞는다(시트 닫힘·측정 띠·걷기 조이스틱)
  vi.stubGlobal('matchMedia', (media: string) => ({
    media,
    matches: /\(pointer: coarse\)|\(max-width: 759\.98px\)/.test(media),
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    book('requestAnimationFrame');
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
  // 예제 모형을 파일 열기 길(해석 워커)로 연다
  let opened = false;
  void a.openFile(new File([SAMPLE as BlobPart], SAMPLE_NAME)).finally(() => (opened = true));
  await until(() => opened && a.doc?.name === SAMPLE_NAME && a.els.busy.hidden === true, '예제 모형을 여는 중');
  await settle();
});
afterAll(() => {
  watching = false;
  vi.useRealTimers();
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  current?.terminate();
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

describe('314차 실제 앱 — 모형을 연 채 가만히 있을 때', () => {
  it('(가)~(라) 일을 한 번씩 하고 끝낸 뒤 가만히 60초: 새 그림 틀·시계·워커 메시지·코어 다시 그리기 0, 재생·걷기 중에도 닫힌 시트·장면 탭 줄을 틀마다 다시 그리지 않는다', async () => {
    const c = checker();
    const errs = uncaught.length;
    const d = a.doc!;
    const v = a.viewer!;
    const sheet = a.panel.el;
    c.see(`시험 틀 — 예제 모형을 해석 워커로 엶(${d.name} · 워커 ${workers}) · 장면 ${d.pages.length}`, d.name === SAMPLE_NAME && workers >= 1 && d.pages.length > 1);
    c.see('시험 틀 — 휴대폰: 시트(패널)가 닫힘', sheet.hidden === true);
    c.see(`시험 틀 — 코어 뷰어 invalidate(${typeof v.invalidate})`, typeof v.invalidate === 'function' && !Object.prototype.hasOwnProperty.call(v, 'invalidate'));
    const dom = watchDom([sheet, a.els.sceneTabs]);
    fake();
    const calls: { t: number; i: number; s: number }[] = [];
    const apply = a.applyPage.bind(a);
    const spy = vi.spyOn(a, 'applyPage').mockImplementation((i: number, from?: boolean) => {
      const s = apply(i, from);
      if (from) calls.push({ t: performance.now(), i, s });
      return s;
    });
    const next = (): number => {
      const last = calls.at(-1)!;
      return last.t + slideDurationMs(d.pages[last.i]!, last.s) - performance.now();
    };
    try {
      // 0. 시험 틀: 재는 길이 실제로 센다 — 카메라를 굴리는 동안은 그림 틀·코어 다시 그리기가 자리 이름과 함께 적힌다
      {
        const un = [watchTimers(), watchCore()];
        watching = true;
        v.orbitBy(0.3, 0.1);
        await run(64);
        watching = false;
        for (const f of un) f();
        const kinds = new Set(booked.map((b) => b.split(' ')[0]));
        c.see(
          `시험 틀 — 굴리는 동안 센 것 ${booked.length}(그림 틀·코어 invalidate와 자리가 있어야): ${[...new Set(booked)].slice(0, 6).join(' / ')}`,
          kinds.has('requestAnimationFrame') && kinds.has('코어') && booked.some((b) => !b.endsWith('(앱·코어 밖)')),
        );
        booked.length = 0;
      }
      // 1. 카메라: 굴린 것이 보기 기록에 가라앉은 뒤 이전 보기(앱 animateCamera → 코어 flyTo)
      await run(800);
      a.viewBack();
      await run(800);
      // 2. 장면 전환(장면 탭 — 재생 밖)
      a.applyPage(1);
      await run(2_000);
      // 3. 장면 재생: 장면 시간마다 하나씩(바 — 앱 값 그대로), 다음 장면 전 전환 틀 동안 닫힌 시트·장면 탭 줄은 그대로 — 그 뒤 멈춤
      a.startSlideshow();
      c.see(`장면 재생 시작(넘긴 장면 ${calls.length})`, a.sliding && calls.length === 1);
      dom.take();
      for (let k = 1; k <= 2; k++) {
        const n = calls.length;
        const moving = await run(next() - 1, 32, dom);
        c.see(`(다) 장면 재생 ${k} — 다음 장면 전 틀 동안 닫힌 시트·장면 탭 줄이 바뀐 틀 ${moving}`, moving === 0);
        c.see(`(바) 장면 재생 ${k} — 장면 시간 − 1 ms까지 그대로(넘김 ${calls.length - n})`, calls.length === n);
        await run(1, 1);
        c.see(`(바) 장면 재생 ${k} — 장면 시간에 다음 장면(넘김 ${calls.length - n})`, calls.length === n + 1);
        dom.take();
      }
      a.stopSlideshow();
      c.see('장면 재생 멈춤', !a.sliding);
      await run(2_000);
      // 4. 걷기(중력 켬 — 처음 값): 조이스틱을 앞으로 끈 채 걷는 틀 동안 닫힌 시트·장면 탭 줄은 그대로 — 떼고 끈다
      a.setWalk(true);
      await run(100);
      const stick = a.stick.el;
      stick.getBoundingClientRect = () => rect(20, 500, 112, 112);
      c.see('걷기 — 조이스틱 보임(시험 틀)', a.walking && !stick.hidden);
      dom.take();
      const c0 = camKey(v.getCamera());
      stick.dispatchEvent(ptr('pointerdown', { pointerType: 'touch', pointerId: 5, button: 0, buttons: 1, clientX: 76, clientY: 510 }));
      const walked = await run(400, 16, dom);
      c.see('걷기 — 카메라가 움직임(시험 틀)', camKey(v.getCamera()) !== c0);
      c.see(`(다) 걷는 틀 동안 닫힌 시트·장면 탭 줄이 바뀐 틀 ${walked}`, walked === 0);
      stick.dispatchEvent(ptr('pointerup', { pointerType: 'touch', pointerId: 5, button: 0, clientX: 76, clientY: 510 }));
      await run(200);
      a.setWalk(false);
      await run(200);
      // 5. 측정: 결과·복사(측정 띠 알림 — 알림 시간 뒤 닫힘)·끔
      a.toggleMeasure(true);
      await run(200);
      a.measureTool!.setResult(tapeResult([0, 0, 0], [1000, 0, 0]));
      await run(200);
      const note = a.els.measureFlash;
      a.copyMeasure('current');
      await flush();
      c.see(`측정 띠 알림이 뜸(시험 틀 — 「${note.textContent}」)`, !note.hidden);
      await run(FLASH_MS + 100);
      c.see('(다) 측정 띠 알림이 알림 시간 뒤 닫힘', note.hidden === true);
      a.toggleMeasure(false);
      await run(200);
      // 6. 그림자(파일의 해 시각 — 켠 채 둔다)·단면(축 — 켰다 끔)
      a.setShadows(true);
      await run(200);
      a.setSectionAxis('z');
      await run(200);
      a.setSectionAxis(null);
      await run(200);
      // 7. 가라앉힘: 한 번 걸린 시계(보기 기록·가림 판정·풍선 글 등)가 끝나도록
      await run(SETTLE_MS, 100);
      // 8. 가만히 60초: 새로 예약되는 것을 모두 센다
      dom.take();
      booked.length = 0;
      const un = [watchTimers(), watchCore()];
      watching = true;
      let idleChanged = 0;
      try {
        for (let t = 0; t < IDLE_MS; t += 250) {
          vi.advanceTimersByTime(250);
          frame();
          await flush();
          if (dom.take()) idleChanged++;
        }
      } finally {
        watching = false;
        for (const f of un) f();
      }
      const sites = [...new Set(booked)];
      c.see(`(가)(나)(라) 가만히 60초 동안 새로 예약된 것 ${booked.length}(자리 ${sites.length}): ${sites.join(' / ')}`, booked.length === 0);
      c.see(`(가) 가만히 끝 — 기다리는 그림 틀 ${frames.size} · 가짜 시계 ${vi.getTimerCount()}`, frames.size === 0 && vi.getTimerCount() === 0);
      c.see(`(다) 가만히 — 닫힌 시트·장면 탭 줄이 바뀐 때 ${idleChanged}`, idleChanged === 0);
    } finally {
      watching = false;
      spy.mockRestore();
      a.stopSlideshow();
      if (a.walking) a.setWalk(false);
      a.setShadows(false);
      vi.useRealTimers();
      dom.stop();
    }
    frame();
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}:\n${c.bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)], '잡히지 않은 예외 없음').toEqual([[], []]);
  });
});

describe('314차 소스 글 — 고리·시계 자리 표(자리마다 멈춤 길)', () => {
  /**
   * 파일마다 주석 밖 부름 수 [requestAnimationFrame(, setTimeout(, setInterval(] — 314차 표 A(28자리: 그림 틀 9·시계 22·setInterval 0).
   * 모두 한 번 울리는 자리이거나(멈춤 = 한 번), 되풀이는 아래 둘(장면 재생 사슬·측정 띠 알림 시계)과 덧그림 그림 틀(카메라가 바뀔 때만)뿐이다.
   * 새 자리를 더하면 이 표와 그 자리의 멈춤 길을 함께 본다
   */
  const TABLE: Record<string, [number, number, number]> = {
    // 554차 +1 setTimeout: 무늬 그림이 풀리는 동안 치수선 토막 색을 0.16초 뒤 다시 고름 — 다 풀리면(많아야 20번) 끝, 그림 틀이 멈춘 탭에서는 다음 것을 걸지 않음
    'src/app/annotations.ts': [0, 2, 0],
    // 317차 +1 setTimeout: 최근 문서 되돌리기 1초 셈 — 최근 문서를 지운 뒤 10초(알림에 올림·초점 동안은 더)만 돌고 되돌리기 단추를 떼며 끝
    // (499차: 같은 자리가 24시간 한 번 시계 — 되풀이 아님, 알림이 닫히거나 덮이면 clearTimeout. 수 그대로)
    // 382차 +1 setTimeout: 처음 화면 최근 문서 줄 시각 글이 바뀌는 때에 한 번(tickRecent) — 문서가 열려 처음 화면이 숨거나 탭이 숨으면 걸지 않고, 하루 넘은 줄만이면 0
    'src/app/app.ts': [6, 6, 0],
    'src/app/dimmarks.ts': [0, 1, 0],
    'src/app/exporter.ts': [0, 2, 0],
    'src/app/flash.ts': [1, 2, 0],
    'src/app/infotab.ts': [0, 2, 0],
    'src/app/kbd.ts': [0, 1, 0],
    'src/app/keypick.ts': [0, 1, 0],
    'src/app/measure.ts': [1, 6, 0],
    'src/app/overlay.ts': [1, 0, 0],
    'src/app/picklist.ts': [0, 1, 0],
    // 480차 +1 setTimeout: 문맥을 잃은 뒤 10초에 한 번 할 일 안내로 바꾸고 끝(되찾음·없앰·다시 잃음에 clearTimeout — 고리 아님)
    'src/app/release.ts': [0, 1, 0],
    // 561차 +1 setTimeout: 그림 저장 창을 연 채 카메라를 돌리면 멈춘 뒤 한 번 고를 수 있는 보기인지 살핌(움직이면 다시, 창을 닫으면 clearTimeout — 고리 아님)
    'src/app/printscale.ts': [0, 1, 0],
    // 565차 +1 setTimeout: 재단 배치를 12 ms씩 나눠 셈하며 화면에 돌려줌 — 셈이 끝나거나 취소·다시 찾기·다른 문서면 끝(고리지만 일이 있는 동안만)
    'src/app/nestview.ts': [0, 1, 0],
    // 574차 +1 setTimeout: 엣지로 고른 변을 더한 DXF를 12 ms씩 나눠 적으며 화면에 돌려줌 — 다 적거나 목록이 바뀌면 끝(고리지만 일이 있는 동안만)
    'src/app/platesview.ts': [0, 1, 0],
    // 589차 +2 setTimeout: 조립 그림의 셈을 10 ms씩 나눠 돌며 화면에 돌려줌(끝나거나 접거나 다시 찾기·다른 문서면 끝)·카메라가 멈춘 뒤 한 번 번호를 다시 놓음(움직이면 다시, 접으면 clearTimeout — 고리 아님)
    // 590차: 나눠 도는 것은 치수 도면(접거나 다시 그리기 시작하면 끝)도 함께 써 apartmesh.ts로 옮김
    'src/app/apartmesh.ts': [0, 1, 0],
    'src/app/apartview.ts': [0, 1, 0],
    // 610차 +2 setTimeout: 발주 목록의 칸을 고친 다음 한 번 다시 그림(누르는 중이면 손을 뗀 다음 한 번) — 고리 아님, 칸이 없어졌으면 아무 일 없음
    'src/app/stockview.ts': [0, 2, 0],
    // 619차 +1 setTimeout: 카메라에서 QR을 읽는 사이의 쉼 — 읽거나 그만두거나 화면을 닫으면 끝나고, 그때 카메라도 끈다
    'src/app/scan.ts': [0, 1, 0],
    // 619차 +2 setTimeout: 누르는 중에 부른 그리기를 손을 뗀 다음 한 번(미룬 것이 있을 때만) · 손가락을 뗀 다음 click을 기다리는 한 번
    'src/app/press.ts': [0, 2, 0],
    // SKP STL 변환 쪽 +1 setTimeout: 내려받기 주소를 4초 뒤 한 번 풀고 끝(앱 exporter.ts와 같은 길 — 고리 아님)
    'src/convert/tool.ts': [0, 1, 0],
    'src/worker/textures.ts': [0, 1, 0],
  };
  it('src 전체: setInterval 0, requestAnimationFrame·setTimeout 부름은 표의 파일·수 그대로', () => {
    const files = (readdirSync(join(ROOT, 'src'), { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => `src/${f.split(sep).join('/')}`);
    const got: Record<string, [number, number, number]> = {};
    for (const f of files.sort()) {
      const s = code(f);
      const n = (re: RegExp): number => s.match(re)?.length ?? 0;
      const row: [number, number, number] = [n(/\brequestAnimationFrame\(/g), n(/\bsetTimeout\(/g), n(/\bsetInterval\(/g)];
      if (row.some((x) => x > 0)) got[f] = row;
    }
    expect(files.length, '시험 틀 — src .ts 파일').toBeGreaterThan(40);
    expect(got).toEqual(TABLE);
  });

  it('되풀이하는 자리마다 멈춤 길: 장면 재생 사슬·측정 띠 알림 시계·덧그림 그림 틀·가림 판정·걷기 조이스틱', () => {
    const bad: string[] = [];
    /** 클래스 메서드 몸(머리부터 두 칸 들여 쓴 닫는 괄호까지) */
    const body = (s: string, head: string): string => {
      const i = s.indexOf(head);
      return i < 0 ? '' : s.slice(i, s.indexOf('\n  }\n', i) + 4);
    };
    const app = code('src/app/app.ts');
    // 장면 재생: 사슬은 slideNext 한 자리, 재생 중·문서가 있을 때만 걸고, 숨은 탭은 한 번 듣기(286차), stopSlideshow가 지운다
    if (app.split('this.slideTimer = window.setTimeout(() => this.slideNext(),').length - 1 !== 1) bad.push('장면 재생 사슬이 한 자리가 아님');
    const slide = body(app, 'private slideNext(): void {');
    if (!slide.includes('if (!this.sliding || !d) return;')) bad.push('slideNext가 재생 중이 아니어도 건다');
    if (!slide.includes("document.addEventListener('visibilitychange', () => this.slideNext(), { once: true });")) bad.push('숨은 탭 장면 재생 기다림이 한 번 듣기가 아님');
    if (!body(app, 'stopSlideshow(): void {').includes('clearTimeout(this.slideTimer);')) bad.push('stopSlideshow가 사슬 시계를 지우지 않음');
    // 측정 띠 알림: 닫을 때·포인터를 올릴 때 지우고, 숨은 동안은 걸지 않는다(286차) — 닫힌 뒤 남는 시계 없음
    const flash = code('src/app/flash.ts');
    if (!body(flash, 'private hide(): void {').includes('this.stopTimer();')) bad.push('알림 닫기가 시계를 지우지 않음');
    if (!body(flash, 'private stopTimer(): void {').includes('clearTimeout(this.timer);')) bad.push('stopTimer가 clearTimeout을 하지 않음');
    if (!body(flash, 'private arm(): void {').includes("visibilityState === 'hidden') return;")) bad.push('숨은 동안 알림 시계를 건다');
    // 덧그림: 그림 틀 하나(있으면 다시 걸지 않음)·거둘 때 cancelAnimationFrame, 그리기 안에서 다시 걸지 않는다(고리 아님 — 카메라·크기·set만 건다)
    const ov = code('src/app/overlay.ts');
    if (!body(ov, 'invalidate(): void {').includes('if (this.raf ||')) bad.push('덧그림 그림 틀이 겹쳐 걸림');
    if (!body(ov, 'dispose(): void {').includes('cancelAnimationFrame(this.raf)')) bad.push('덧그림 거두기가 그림 틀을 거두지 않음');
    if (/invalidate\(/.test(body(ov, 'paintNow(): void {'))) bad.push('덧그림이 그리는 안에서 다시 그림 틀을 건다(고리)');
    // 가림 판정: 판정한 열쇠와 같으면 다시 걸지 않는다(판정 뒤 다시 그림 → 다시 판정 고리 아님)
    for (const f of ['src/app/annotations.ts', 'src/app/dimmarks.ts']) if (!code(f).includes('if (key !== this.occKey) this.scheduleOcclusion(f, key);')) bad.push(`${f}: 가림 판정이 같은 열쇠에도 다시 걸림`);
    // 걷기 조이스틱: 뗌·취소·붙잡음 잃음·숨김이 입력 0을 보낸다(코어 걷기 걸음은 입력이 0이면 멈춘다)
    const js = code('src/app/joystick.ts');
    if (!body(js, 'release(): void {').includes('this.onInput({ forward: 0, right: 0 });')) bad.push('조이스틱 뗌이 입력 0을 보내지 않음');
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) if (!js.includes(`this.el.addEventListener('${ev}', end);`)) bad.push(`조이스틱 ${ev} 뗌 없음`);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── (B) 워크플로 ─────────────────────────

describe('314차 (B) main 배포가 실제 사이트에 이 빌드가 보일 때까지 본다 — deploy 작업 맨 끝 단계(소스 글·가짜 curl 셸)', () => {
  const STEP = 'Confirm the live site serves this build';
  const FILE = read('.github/workflows/deploy.yml');
  /** 작업 하나의 글(다음 작업 머리 앞까지 — liveregion291 꼴) */
  const job = (text: string, name: string): string => {
    const i = text.indexOf(`\n  ${name}:\n`);
    if (i < 0) return '';
    const rest = text.slice(i + 1);
    const j = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
    return j < 0 ? rest : rest.slice(0, j + 2);
  };
  const deploy = job(FILE, 'deploy');
  const steps = deploy.split(/\n(?= {6}- (?:name|uses|run):)/);
  const step = steps.find((s) => s.includes(`- name: ${STEP}\n`)) ?? '';
  /** run: | 몸통(10칸 들여 씀을 걷음) */
  const script = step
    .split('\n')
    .slice(step.split('\n').findIndex((l) => /^ {8}run: \|$/.test(l)) + 1)
    .filter((l) => /^ {10}/.test(l) || l === '')
    .map((l) => l.slice(10))
    .join('\n');

  it('올리기 뒤 맨 끝 단계 하나 — 이 빌드 sw.js 판 값을 실제 주소에서 3초마다, CDN 수명 600 + 60초 안에 안 보이면 실패(끊기·작업 시간은 그보다 넉넉히)', () => {
    const bad: string[] = [];
    if (!step) bad.push(`deploy 작업에 「${STEP}」 단계 없음`);
    else {
      if (steps.at(-1) !== step) bad.push('확인 단계가 deploy 작업 맨 끝이 아님');
      // 488차: 올리기 액션이 판 태그(@v4)에서 커밋 SHA 고정(@84c30a85… # v4.1.0)으로 바뀜 — 판 글자 없이 액션 이름까지만 찾는다
      const pub = deploy.indexOf('uses: peaceiris/actions-gh-pages@');
      if (pub < 0 || pub > deploy.indexOf(`- name: ${STEP}`)) bad.push('확인 단계가 올리기 뒤가 아님');
      if (/\n {8}continue-on-error:/.test(step)) bad.push('확인 단계에 continue-on-error — 실패가 배포 실행을 실패로 만들어야(313차 경고 단계가 다음 PR에 알림)');
      const stepMin = Number(/\n {8}timeout-minutes: (\d+)\n/.exec(step)?.[1] ?? 0);
      const jobMin = Number(/\n {4}timeout-minutes: (\d+)\n/.exec(deploy)?.[1] ?? 0);
      if (!(stepMin * 60 >= 660 + 60 && jobMin > stepMin)) bad.push(`끊기 단계 ${stepMin}분·작업 ${jobMin}분 — 끝 시간 660초보다 넉넉히, 작업은 단계보다 길게`);
      for (const k of ['dist/sw.js', 'site/metadata.json', 'curl --fail --silent --max-time 10', 'sleep 3', '-ge 660', '::error title=Live site still old::', '>> "$GITHUB_STEP_SUMMARY"'])
        if (!script.includes(k)) bad.push(`셸에 「${k}」 없음`);
    }
    // 그대로 둘 것: 뒤 배포가 앞 실행(이 확인 포함)을 끊는다 — 뒤 판 때문에 앞 확인이 거짓 실패하지 않는다. deploy 작업은 위 권한(contents: write)만
    if (!/\nconcurrency:\n {2}group: pages\n {2}cancel-in-progress: true\n/.test(FILE)) bad.push('concurrency(pages·cancel-in-progress)가 바뀜');
    if (/\n {4}permissions:/.test(deploy)) bad.push('deploy 작업에 권한 블록(위 contents: write만 받아야 — liveregion291)');
    // 판 값의 꼴: 틀 줄 그대로 — site-kit이 따옴표째 JSON 문자열로 채운다(아래 셸 시험이 채운 sw.js로 본다). 실제 주소는 사이트 정보 url(끝 /)
    if (!read('tools/sw-template.js').includes("\nconst VERSION = '__VERSION__';\n")) bad.push('tools/sw-template.js VERSION 줄이 바뀜');
    const url = (JSON.parse(read('site/metadata.json')) as { url?: unknown }).url;
    if (typeof url !== 'string' || !/^https:\/\/\S+\/$/.test(url)) bad.push(`site/metadata.json url ${String(url)}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('셸: 이 빌드 판이 보이면 걸린 초를 작업 요약에 적고 0, 끝내 옛 판·받기 실패·판 값 없음이면 ::error와 요약 한 줄로 1(가짜 curl·시계)', () => {
    const bad: string[] = [];
    // 작업 요약·가짜 시계·받은 횟수는 이 시험이 만든 임시 폴더 안 파일로(끝에 지움 — 공용 규칙 26번)
    const dir = mkdtempSync(join(tmpdir(), 'idle314-'));
    const version = '314a5e3c0ffee000';
    const live = 'https://example.test/app/';
    /** 가짜: date는 시계 파일, sleep은 받은 초를 적고 시계를 STEP만큼, curl은 n째 받기에 SERVE(쉼표 — new·old·longer·fail, 끝 것을 되풀이)대로 답한다 */
    const fakes = String.raw`
date() { cat "$CLOCK"; }
sleep() { echo "$1" > "$SLEPT"; echo $(( $(cat "$CLOCK") + STEP )) > "$CLOCK"; }
curl() {
  local t w
  t=$(( $(cat "$TRIES") + 1 ))
  echo "$t" > "$TRIES"
  echo "$*" > "$ARGS"
  w=$(printf '%s\n' "$SERVE" | tr ',' '\n' | sed -n "$t"p)
  [ -n "$w" ] || w=$(printf '%s\n' "$SERVE" | tr ',' '\n' | tail -n 1)
  case "$w" in
    new) printf '/* VERSION is filled by the build */\nconst VERSION = "%s";\n' "$V" ;;
    old) printf 'const VERSION = "%s";\n' 0123456789abcdef ;;
    longer) printf 'const VERSION = "%sx";\n' "$V" ;;
    *) return 22 ;;
  esac
}
`;
    let n = 0;
    const run = (cwd: string, serve: string, stepS: number): { out: string; summary: string; code: number | null; tries: number; waited: number; args: string; slept: string } => {
      const k = ++n;
      const f = (x: string): string => join(dir, `${x}-${k}`);
      writeFileSync(f('clock'), '1000');
      writeFileSync(f('tries'), '0');
      const r = spawnSync('bash', ['-e', '-c', fakes + script], {
        cwd,
        encoding: 'utf8',
        env: { PATH: process.env.PATH, CLOCK: f('clock'), TRIES: f('tries'), ARGS: f('args'), SLEPT: f('slept'), SERVE: serve, STEP: String(stepS), V: version, GITHUB_STEP_SUMMARY: f('summary') },
      });
      const got = (x: string): string => (existsSync(f(x)) ? readFileSync(f(x), 'utf8').trim() : '');
      return { out: r.stdout + r.stderr, summary: got('summary'), code: r.status, tries: Number(got('tries')), waited: Number(got('clock')) - 1000, args: got('args'), slept: got('slept') };
    };
    try {
      if (!script) bad.push('셸 몸통 없음');
      else {
        // 이 빌드의 sw.js(틀을 site-kit이 채운 꼴 그대로)와 사이트 정보
        const site = join(dir, 'site-ok');
        mkdirSync(join(site, 'dist'), { recursive: true });
        mkdirSync(join(site, 'site'), { recursive: true });
        writeFileSync(join(site, 'dist/sw.js'), fillTemplate(read('tools/sw-template.js'), { version, precache: ['./'], assets: [] }));
        writeFileSync(join(site, 'site/metadata.json'), JSON.stringify({ url: live }));
        // 1. 받기 실패·옛 판 둘 뒤 넷째에 새 판 — 3초씩 세 번 쉬고 0, 요약에 걸린 초
        let r = run(site, 'fail,old,old,new', 3);
        if (r.code !== 0 || r.tries !== 4 || r.waited !== 9 || r.out.includes('::error')) bad.push(`넷째에 새 판: 끝 ${r.code} · 받기 ${r.tries} · ${r.waited}초 · ${r.out.trim()}`);
        if (r.summary !== `Live site serves ${version} after 9 s: ${live}sw.js`) bad.push(`넷째에 새 판 — 작업 요약 「${r.summary}」`);
        if (r.args !== `--fail --silent --max-time 10 ${live}sw.js` || r.slept !== '3') bad.push(`받기 인자 「${r.args}」 · 쉼 「${r.slept}」`);
        // 2. 첫 받기에 새 판(판 값이 같은 배포 — 담는 파일이 그대로) — 쉬지 않고 0
        r = run(site, 'new', 3);
        if (r.code !== 0 || r.tries !== 1 || r.waited !== 0) bad.push(`첫 받기에 새 판: 끝 ${r.code} · 받기 ${r.tries} · ${r.waited}초`);
        // 3. 끝내 옛 판 — 660초 뒤 ::error 한 줄·요약 한 줄·1(시계는 쉼마다 60초씩 흘려 받기 12번)
        r = run(site, 'old', 60);
        if (r.code !== 1 || r.tries !== 12 || r.waited !== 660 || r.out.split('::error title=Live site still old::').length - 1 !== 1) bad.push(`끝내 옛 판: 끝 ${r.code} · 받기 ${r.tries} · ${r.waited}초 · ${r.out.trim()}`);
        if (r.summary.split('Live site still old:').length - 1 !== 1 || !r.summary.includes(version)) bad.push(`끝내 옛 판 — 작업 요약 「${r.summary}」`);
        // 4. 판 값 뒤에 글자가 더 붙은 판·받기 실패만 — 같은 판이 아니다(거짓 통과 없음)
        for (const serve of ['longer', 'fail']) {
          r = run(site, serve, 110);
          if (r.code !== 1 || r.tries !== 7 || r.waited !== 660 || !r.out.includes('::error title=Live site still old::')) bad.push(`${serve}: 끝 ${r.code} · 받기 ${r.tries} · ${r.waited}초 · ${r.out.trim()}`);
        }
        // 5. 빌드가 판 값을 채우지 않은 sw.js(틀 그대로) — 받지 않고 ::error·1
        const raw = join(dir, 'site-raw');
        mkdirSync(join(raw, 'dist'), { recursive: true });
        mkdirSync(join(raw, 'site'), { recursive: true });
        writeFileSync(join(raw, 'dist/sw.js'), read('tools/sw-template.js'));
        writeFileSync(join(raw, 'site/metadata.json'), JSON.stringify({ url: live }));
        r = run(raw, 'new', 3);
        if (r.code !== 1 || r.tries !== 0 || !r.out.includes('::error')) bad.push(`판 값 없는 sw.js: 끝 ${r.code} · 받기 ${r.tries} · ${r.out.trim()}`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
