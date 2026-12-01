// @vitest-environment jsdom
/**
 * 273차: 오래 걸리는 일 그만두기(취소) 견딤 감사(NC 257차와 같은 주제 — 256차 워커 오류·257차 늦은 콜백·261차 재진입·262차 옛 문서 메모리의 짝).
 * 큰 SKP나 느린 기기에서 파일 열기(받기·해석 워커·결과 받은 뒤·화면에 올리기)는 몇 초~몇십 초 걸린다. 기준:
 * (가) 사용자가 그만둘 길(덮개 「취소」·Esc)이 보이고 키보드·화면 읽기로 닿는다, (나) 그만두면 일이 실제로 멈춘다(해석 워커·지문 워커 terminate, 받기 AbortSignal),
 * (다) 그만둔 뒤 앞 상태(앞 문서·측정·지문 — 안내 기억 열쇠)가 그대로이고 덮개가 남지 않으며 초점이 돌아온다,
 * (라) 바로 뒤 다시 하기가 되고(새 해석 워커), 그만둠과 끝남이 겹쳐도 한쪽만 이기며, 연타·누르고 있음도 한 번이다.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 가짜 WebGL2·가짜 그림 틀)에서 해석 워커는 실제 해석 워커 모듈을 같은 스레드에서 돌리고(workerfail256 꼴),
 * 「오래 걸림」은 쥔 약속으로 흉내 낸다(해석 워커가 요청을 쥠·지문 워커는 시험이 답할 때까지·받기는 끊길 때까지 — 진짜 시계로 기다리지 않는다).
 * 고친 것(.runtime/r273/progress.md 표 ㄱ L1·L2·L4·L16)마다 it 하나: 여는 중 Esc 차례, 열린 큰 모형 문서의 지문 워커, 버린 결과의 지문 워커, 주소 받기 끊기.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

// ───────────────────────── 가짜 그림 틀·기다림 ─────────────────────────

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다(keyrepeat272 꼴 — 열기의 「한 프레임 쉼」을 시험이 정한다) */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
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

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번). 그림 틀은 돌리지 않는다 */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 그림 틀을 돌리며 조건이 설 때까지(마감 5초) */
async function pump(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 해석 워커(실제 모듈, 같은 스레드)·지문 워커 흉내 ─────────────────────────

/** 워커 쪽 답은 요청 id로 그 요청을 넘긴 흉내 워커에 */
const route = new Map<number, FakeWorker>();
/** 워커 쪽 self 흉내(해석 워커 모듈이 맨 위에서 const ctx = self로 쥔다) */
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  onmessageerror: null as unknown,
  postMessage(data: unknown): void {
    const w = route.get((data as { id?: number }).id ?? -1);
    if (w) setTimeout(() => w.deliver(data), 0);
  },
  addEventListener: (): void => undefined,
};
/** 다음 열기 요청: 해석 워커가 쥔다(풀 때까지 답하지 않음 — 오래 걸리는 해석) */
let nextHold = false;
/** 다음 열기 요청: 큰 모형처럼(결과에 separatePrint — 지문은 지문 워커가, 시험이 답할 때까지) */
let nextBig = false;
const bigIds = new Set<number>();

class FakeWorker {
  static parse: FakeWorker[] = [];
  static print: FakeWorker[] = [];
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  onmessageerror: ((ev: MessageEvent) => void) | null = null;
  terminated = false;
  /** 끈 뒤에 온 답(늦은 답 — 버렸다) */
  dropped = 0;
  /** 지문 워커가 받은 요청(시험이 답한다) */
  readonly posted: { id: number; type: string }[] = [];
  /** 해석 워커가 쥔 요청 */
  readonly held: unknown[] = [];
  readonly kind: 'parse' | 'print';
  constructor(url: URL | string) {
    const u = String(url);
    if (u.includes('parse.worker')) this.kind = 'parse';
    else if (u.includes('print.worker')) this.kind = 'print';
    // 풀기 워커는 만들지 않는다(해석기가 같은 스레드에서 푼다 — parse.worker inflateWorker가 null로 받는다)
    else throw new Error('이 시험은 해석·지문 워커만 흉내 낸다');
    (this.kind === 'parse' ? FakeWorker.parse : FakeWorker.print).push(this);
  }
  postMessage(data: unknown): void {
    if (this.terminated) return;
    const m = data as { id: number; type: string };
    if (this.kind === 'print') return void this.posted.push(m);
    if (m.type === 'open') {
      if (nextBig) bigIds.add(m.id);
      const hold = nextHold;
      nextHold = nextBig = false;
      if (hold) return void this.held.push(data);
    }
    // 쥔 요청 뒤의 알림(놓기 조각 — defer)도 차례대로 쥔다
    if (this.held.length) return void this.held.push(data);
    this.forward(data);
  }
  private forward(data: unknown): void {
    const id = (data as { id?: number }).id;
    if (typeof id === 'number') route.set(id, this);
    setTimeout(() => void scope.onmessage?.({ data } as MessageEvent), 0);
  }
  /** 쥔 요청을 실제 해석 워커 모듈로 보낸다(끈 뒤면 그 답은 늦은 답으로 버려진다) */
  release(): void {
    for (const d of this.held.splice(0)) this.forward(d);
  }
  /** 워커 → 화면 */
  deliver(data: unknown): void {
    if (this.terminated) return void this.dropped++;
    let m = data as { id: number; type: string };
    if (bigIds.has(m.id)) {
      // 큰 모형의 지문은 해석 워커가 보내지 않는다(지문 워커 몫)
      if (m.type === 'print') return;
      if (m.type === 'done') m = { ...m, separatePrint: true } as typeof m;
    }
    this.onmessage?.({ data: m } as MessageEvent);
  }
  terminate(): void {
    this.terminated = true;
  }
}
/** 지금 요청을 쥐고 있는 해석 워커 */
const holder = (): FakeWorker | undefined => FakeWorker.parse.find((w) => w.held.length > 0 && !w.terminated);

// ───────────────────────── 앱 ─────────────────────────

interface Tool {
  mode: string | null;
  pointCount: number;
  fileKey: string | null;
  snapAt(...a: unknown[]): unknown;
  place(x: number, y: number, type: string): void;
  dispose(): void;
}

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: Tool | null;
  keyPick: object | null;
  busy: boolean;
  parsingSeq: number;
  docPrint: Promise<ArrayBuffer | null> | null;
  els: { busy: HTMLElement; busyTitle: HTMLElement; busyStage: HTMLElement; notice: HTMLElement; start: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  openUrl(url: string, name?: string): Promise<void>;
  toggleMeasure(on?: boolean): void;
  closeNotice(): void;
}

/** 시험 예제(「예제 열기」가 쓰는 예제 SKP — 저장 방식 꼴, 메모리에서) */
const STORED = sampleSkpBytes();
const undo: (() => void)[] = [];
const uncaught: string[] = [];
let a: Inner;

const cancelBtn = (): HTMLButtonElement => a.els.busy.querySelector<HTMLButtonElement>('.mini-btn')!;
/** 대상에 keydown을 보낸다(창 캡처 — 앱 창 키 — 를 거쳐 대상까지) */
const press = (target: EventTarget, init: KeyboardEventInit): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
};

/** 파일을 고른 것처럼 열기 시작한다(끝났는지를 돌려준다) */
function startOpen(name: string, o: { hold?: boolean; big?: boolean } = {}): () => boolean {
  nextHold = !!o.hold;
  nextBig = !!o.big;
  let done = false;
  a.openFile(new File([STORED as BlobPart], name)).then(
    () => void (done = true),
    (e: unknown) => void uncaught.push(`openFile 거부: ${String(e)}`),
  );
  return () => done;
}

/** 열어 다 보일 때까지(큰 모형이 아니면 지문까지 — 다음 경우가 앞 지문에 기대지 않게) */
async function openDone(name: string, o: { big?: boolean } = {}): Promise<void> {
  const ended = startOpen(name, o);
  await pump(() => ended() && a.doc?.name === name, `${name} 여는 중`);
  if (!o.big) expect(await a.docPrint, `${name} 지문`).not.toBeNull();
  await settle();
}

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

/** 모듈을 불러오는 동안만 self를 흉내 칸으로 */
async function withSelf<T>(load: () => Promise<T>): Promise<T> {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    return await load();
  } finally {
    if (desc) Object.defineProperty(globalThis, 'self', desc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
}

describe('273차: 실제 앱 — 오래 걸리는 열기를 그만두기', () => {
  beforeAll(async () => {
    await withSelf(() => import('../../src/worker/parse.worker'));
    expect(typeof scope.onmessage).toBe('function');
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·속성 사전 칸)을 미리 받아 둔다(공용 규칙 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview')]) await m;
    // jsdom Blob에는 arrayBuffer가 없다(해석기·지문이 blob.slice().arrayBuffer()로 읽는다 — workerfail256 꼴로 FileReader)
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
    // 그림 주소(jsdom에 없다 — 문서의 견본·미리보기)
    const u = URL as unknown as Record<string, unknown>;
    const urls = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = () => 'blob:r273';
    u.revokeObjectURL = () => {};
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
    vi.stubGlobal('Worker', FakeWorker);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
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
    const onWin = (e: Event): void => void uncaught.push(`창: ${String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e)}`);
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWin);
    window.addEventListener('unhandledrejection', onWin);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWin);
      window.removeEventListener('unhandledrejection', onWin);
    });
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    // 3D 보기 크기(jsdom 캔버스는 0 — 측정 도구 덧그림 틀이 없으면 찍지 않는다, keyrepeat272 꼴)
    const cv = a.viewer!.canvas;
    Object.defineProperty(cv, 'clientWidth', { configurable: true, get: () => 800 });
    Object.defineProperty(cv, 'clientHeight', { configurable: true, get: () => 600 });
    undo.push(() => {
      Reflect.deleteProperty(cv, 'clientWidth');
      Reflect.deleteProperty(cv, 'clientHeight');
    });
    await until(() => !!a.measureTool && !!a.keyPick, '측정 도구·키보드 고르기를 만드는 중');
    await settle();
  });
  afterEach(async () => {
    // 고치기 전에는 그만두지 못한 채 끝난 경우가 있다 — 다음 경우를 위해 덮개 「취소」로 끝낸다
    if (!a.els.busy.hidden) cancelBtn().click();
    nextHold = nextBig = false;
    a.toggleMeasure(false);
    a.closeNotice();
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

  it('(지킴) 그만두지 않은 보통 열기: 덮개가 뜨고(「취소」·「… 여는 중…」) 다 열리면 걷히며 문서·지문이 선다', async () => {
    const errs = uncaught.length;
    const ended = startOpen('plain.skp');
    expect([a.els.busy.hidden, a.busy, (cancelBtn().textContent ?? '').trim()], '여는 중 덮개와 「취소」').toEqual([false, true, '취소']);
    await pump(() => ended() && a.doc?.name === 'plain.skp', '여는 중');
    await settle();
    expect([a.els.busy.hidden, a.busy, a.parsingSeq, a.els.notice.hidden], '덮개·해석 표시가 남지 않음·알림 없음').toEqual([true, false, 0, true]);
    expect(await a.docPrint, '지문').not.toBeNull();
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(가)(다) 여는 중 Esc는 맨 먼저 그만 열기 — 앞 문서의 줄자 시작점은 그대로이고, 덮개가 걷힌 뒤 Esc는 보통 차례(점 지우기)', async () => {
    const errs = uncaught.length;
    await openDone('esc-a.skp');
    const prev = a.doc;
    const tool = await tapeWithStart();
    const ended = startOpen('esc-b.skp', { hold: true });
    await until(() => !a.els.busy.hidden && !!holder(), '새 파일을 여는 중(해석 워커가 요청을 쥠)');
    const w = holder()!;
    const cv = a.viewer!.canvas;
    cv.focus();
    const e = press(cv, { key: 'Escape', code: 'Escape' });
    await settle();
    // 고치기 전: 측정 도구(키 고르기 338 → takeKey)가 먼저 받아 앞 문서의 시작점을 지우고 덮개·해석은 그대로였다(두 번째 Esc에야 그만 열기)
    expect.soft([a.els.busy.hidden, a.busy, w.terminated, e.defaultPrevented], '(가) 첫 Esc — 그만 열기(덮개 숨김·해석 워커 끝냄)').toEqual([true, false, true, true]);
    expect.soft([tool.pointCount, a.measureTool?.mode, a.doc === prev], '(다) 앞 문서의 줄자 시작점·도구·문서 그대로').toEqual([1, 'tape', true]);
    expect.soft(document.activeElement, '(다) 초점은 3D 보기 그대로').toBe(cv);
    // 덮개가 걷힌 뒤의 Esc는 보통 차례(측정 점 지우기 — keys.ts)
    press(cv, { key: 'Escape', code: 'Escape' });
    expect.soft(tool.pointCount, '그 뒤 Esc — 점 지움').toBe(0);
    if (!a.els.busy.hidden) cancelBtn().click();
    await pump(ended, '그만둔 열기가 끝남');
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(다) 새 파일을 여는 중 「취소」는 열린 큰 모형 문서의 지문 워커를 끝내지 않는다 — 그 문서의 지문이 와서 안내 기억 열쇠가 선다', async () => {
    const errs = uncaught.length;
    await openDone('print-a.skp', { big: true });
    const prev = a.doc;
    const pw = FakeWorker.print.at(-1)!;
    expect(pw.posted.map((m) => m.type), '지문 워커가 열린 문서의 지문을 구하는 중').toEqual(['print']);
    const mine = a.docPrint;
    const ended = startOpen('print-b.skp', { hold: true });
    await until(() => !a.els.busy.hidden && !!holder(), '새 파일을 여는 중');
    const w = holder()!;
    cancelBtn().click();
    await pump(ended, '그만둔 열기가 끝남');
    await settle();
    expect.soft([a.els.busy.hidden, w.terminated, a.doc === prev, a.docPrint === mine], '그만 열기 — 해석 워커 끝냄·앞 문서 그대로').toEqual([true, true, true, true]);
    // 고치기 전: 「취소」(client.cancel → dispose)가 기다리던 요청을 모두 끝내 열린 문서의 지문 워커까지 끝내고 그 지문은 null이었다
    expect.soft(pw.terminated, '(다) 열린 문서의 지문 워커는 그대로').toBe(false);
    const d = new Uint8Array(32).fill(7).buffer;
    pw.onmessage?.({ data: { id: pw.posted[0]!.id, type: 'print', digest: d } } as MessageEvent);
    expect.soft(await mine, '(다) 열린 문서의 지문이 옴').toBe(d);
    await settle();
    expect.soft(a.measureTool?.fileKey ?? null, '(다) 그 문서의 안내 기억 열쇠').not.toBeNull();
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(나) 결과를 받은 뒤(화면에 올리기 앞 한 프레임) 「취소」하면 그 파일의 지문 워커도 끝낸다 — 그만둔 큰 파일의 지문을 끝까지 구하지 않는다', async () => {
    const errs = uncaught.length;
    await openDone('drop-a.skp');
    const prev = a.doc;
    const n = FakeWorker.print.length;
    const ended = startOpen('drop-b.skp', { big: true });
    await until(() => FakeWorker.print.length > n && (a.els.busyStage.textContent ?? '').includes('화면에 올리는 중'), '결과를 받고 화면에 올리기 앞(한 프레임 쉼)');
    const pw = FakeWorker.print.at(-1)!;
    expect(pw.terminated, '그만두기 전 — 지문 워커가 그 파일 지문을 구하는 중').toBe(false);
    cancelBtn().click();
    await pump(ended, '그만둔 열기가 끝남');
    await settle();
    expect.soft([a.els.busy.hidden, a.busy, a.parsingSeq, a.doc === prev], '그만 열기 — 앞 문서 그대로').toEqual([true, false, 0, true]);
    // 고치기 전: client.cancel은 해석 중인 요청이 있을 때만 일해 결과를 받은 요청의 지문 워커는 끝까지 돌았다
    expect.soft(pw.terminated, '(나) 버린 결과의 지문 워커를 끝냄').toBe(true);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(나) 주소 열기(?open=): 받는 중 「취소」는 받기를 끊고, 받는 사이 다른 파일을 열면 그 열기가 받기를 끊는다(알림 없음)', async () => {
    const errs = uncaught.length;
    await openDone('url-a.skp');
    const prev = a.doc;
    const signals: (AbortSignal | null)[] = [];
    const real = globalThis.fetch;
    globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
      if (!String(input).includes('cancel273')) return real(input, init);
      const s = init?.signal ?? null;
      signals.push(s);
      // 오래 걸리는 받기: 끊길 때까지 끝나지 않는다(끊기면 브라우저처럼 AbortError로 거부)
      return new Promise<Response>((_, fail) => s?.addEventListener('abort', () => fail(Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' }))));
    }) as typeof fetch;
    try {
      let first = false;
      void a.openUrl('/opencad-skp/cancel273-a.skp').then(() => void (first = true));
      await until(() => !a.els.busy.hidden && signals.length === 1, '주소의 파일을 받는 중');
      cancelBtn().click();
      await settle();
      // 고치기 전: 받기에 신호가 없어 그만둔 뒤에도 파일을 끝까지 받았다
      expect.soft(signals.map((s) => s?.aborted ?? null), '(나) 「취소」 — 받기를 끊음').toEqual([true]);
      expect.soft([first, a.els.busy.hidden, a.els.notice.hidden, a.doc === prev], '그만 열기 — 알림 없이 끝나고 앞 문서 그대로').toEqual([true, true, true, true]);
      // 받는 사이 다른 파일을 열면(뒤 열기가 앞 열기를 밀어냄) 그 열기가 덮개를 띄우는 자리에서 받기를 끊는다
      void a.openUrl('/opencad-skp/cancel273-b.skp');
      await until(() => signals.length === 2, '둘째 주소를 받는 중');
      const ended = startOpen('url-c.skp');
      expect.soft(signals[1]?.aborted ?? null, '(나) 뒤 열기 — 앞 받기를 끊음').toBe(true);
      await pump(() => ended() && a.doc?.name === 'url-c.skp', '뒤 열기');
      await settle();
      expect.soft([a.els.busy.hidden, a.els.notice.hidden], '뒤 열기가 열림 — 끊긴 받기의 알림 없음').toEqual([true, true]);
    } finally {
      globalThis.fetch = real;
    }
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(지킴)(라) 그만둔 바로 뒤 같은 파일을 다시 열면 새 해석 워커로 열리고, 결과가 온 바로 뒤 「취소」는 결과를 버리며, 끈 워커의 늦은 답은 버린다', async () => {
    const errs = uncaught.length;
    await openDone('again-a.skp');
    // 그만두기
    const ended = startOpen('again-b.skp', { hold: true });
    await until(() => !a.els.busy.hidden && !!holder(), '여는 중');
    const old = holder()!;
    cancelBtn().click();
    await pump(ended, '그만둔 열기');
    expect(old.terminated, '해석 워커를 끝냄').toBe(true);
    // 바로 뒤 같은 파일 다시 열기 — 죽은 워커를 다시 쓰지 않는다
    const before = FakeWorker.parse.length;
    await openDone('again-b.skp');
    expect([FakeWorker.parse.length > before, FakeWorker.parse.at(-1) !== old, a.doc?.name], '새 해석 워커로 열림').toEqual([true, true, 'again-b.skp']);
    const shown = a.doc;
    // 그만둠과 끝남이 겹침: 결과가 온 바로 뒤(화면에 올리기 앞 한 프레임) 「취소」 — 결과를 버리고 앞 문서 그대로
    const race = startOpen('race-c.skp');
    await until(() => (a.els.busyStage.textContent ?? '').includes('화면에 올리는 중'), '결과를 받음');
    cancelBtn().click();
    await pump(race, '겹친 열기');
    await settle();
    expect([a.doc === shown, a.els.busy.hidden, a.busy, a.parsingSeq, a.els.notice.hidden], '그만둠이 이김 — 앞 문서 그대로·덮개·알림 없음').toEqual([true, true, false, 0, true]);
    // 끈 워커의 늦은 답(쥐었던 요청의 진행·결과·지문)은 버린다
    old.release();
    await until(() => old.dropped >= 2, '끈 워커의 늦은 답');
    await settle();
    expect([a.doc === shown, a.els.busy.hidden, a.els.notice.hidden], '늦은 답 뒤에도 그대로').toEqual([true, true, true]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(지킴)(가)(라) 「취소」는 이름 있는 버튼으로 닿고(제목 알림 칸), 두 번 눌러도·Esc를 누르고 있어도 한 번 — 초점은 3D 보기로', async () => {
    const errs = uncaught.length;
    await openDone('tap-a.skp');
    const prev = a.doc;
    const ended = startOpen('tap-b.skp', { hold: true });
    await until(() => !a.els.busy.hidden && !!holder(), '여는 중');
    const w = holder()!;
    const c = cancelBtn();
    expect(
      [c.tagName, (c.textContent ?? '').trim(), c.disabled, c.tabIndex, !!c.closest('[aria-hidden="true"],[inert]'), a.els.busyTitle.getAttribute('aria-live'), (a.els.busyTitle.textContent ?? '').includes('tap-b.skp 여는 중')],
      '(가) 「취소」 버튼(Tab으로 닿음)·여는 중 제목 알림 칸',
    ).toEqual(['BUTTON', '취소', false, 0, false, 'polite', true]);
    c.focus();
    c.click();
    c.click();
    await pump(ended, '그만둔 열기');
    await settle();
    expect([a.els.busy.hidden, a.busy, w.terminated, a.doc === prev, a.els.notice.hidden, document.activeElement === a.viewer!.canvas], '두 번 눌러도 한 번 — 초점은 3D 보기로(194차)').toEqual([
      true,
      false,
      true,
      true,
      true,
      true,
    ]);
    // Esc를 누르고 있음: 첫 누름이 그만 열기, 되풀이는 버림(272차 onceKey)
    const again = startOpen('tap-c.skp', { hold: true });
    await until(() => !a.els.busy.hidden && !!holder(), '여는 중');
    const cv = a.viewer!.canvas;
    cv.focus();
    press(cv, { key: 'Escape', code: 'Escape' });
    const repeats = [0, 1, 2].map(() => press(cv, { key: 'Escape', code: 'Escape', repeat: true }).defaultPrevented);
    await pump(again, '그만둔 열기');
    await settle();
    expect([a.els.busy.hidden, a.doc === prev, repeats], 'Esc 누르고 있음 — 한 번 그만 열고 되풀이는 버림').toEqual([true, true, [true, true, true]]);
    expect(uncaught.slice(errs)).toEqual([]);
  });
});
