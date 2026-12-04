// @vitest-environment jsdom
/**
 * 349차 (A): 긴 작업 취소 감사(NC 335·STEP 346차와 같은 주제 — 273차 그만두기·341차 겹친 비동기 일의 짝).
 * 사용자를 기다리게 하는 긴 일(큰 SKP 해석·주소 받기·최근 문서·예제·공유 열기·그림 저장·장면 재생)을 사용자가 멈출 수 있고
 * (덮개 「취소」·Esc·안드로이드 뒤로·다른 파일 열기·상자 ✕), 멈추면 일이 실제로 멈추며(① 해석 워커 terminate·받기 끊김 — 끊을 수 없는 그림 만들기는 결과만 버림),
 * 멈춘 뒤 상태가 깨끗한지(② 덮개·바쁨 표시·aria-busy·뒤로 지켜보개가 내려감, ③ 앞 문서·제목·장면·카메라 그대로, ④ 늦게 온 결과는 버림, ⑤ 멈춤 알림 0·초점 갈 곳)
 * 실제 앱에서 본다(표 .runtime/r349/cancel-table.md).
 * 고친 것: 덮개 밖 뒤 열기(예제 열기 단추·최근 문서 줄·주소 다시 시도·넣은 화면 손잡이·공유)가 받거나 읽거나 만드는 동안 앞 해석 워커가 앞 파일을 계속 해석했다
 * (결과만 버림 — 뒤 열기가 해석을 시작할 때에야 멈춤, NC 335차 꼴) → 열기 입구가 차례 번호를 잡는 자리에서 앞 해석을 멈춘다.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 가짜 WebGL2·가짜 그림 틀), 해석 워커는 실제 모듈을 같은 스레드에서(cancel273·race341 꼴 — 끈 뒤에도 답을 넣는 나쁜 꼴),
 * 「오래 걸림」은 쥔 약속으로(쥔 해석 요청·시험이 풀 때까지 끝나지 않는 받기·그림) — 진짜 시계로 기다리지 않는다. 어긴 것 목록 전체를 메시지로.
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 앱이 기다리지 않고 받는 조각은 미리 받고(5번), 파일 끝에 가짜·문서를 되돌린다(18·19번 — 시계는 공용 설정).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { RecentStore, recentId, type RecentData, type RecentEntry } from '../../src/app/recent';

const see = (bad: string[], what: string, ok: boolean): void => void (ok || bad.push(what));

// ───────────────────────── 가짜 그림 틀·기다림 ─────────────────────────

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다 */
const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
}
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지(그림 틀도 돌림), 마감 5초(공용 규칙 13번) */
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
/** 조건이 설 때까지(그림 틀을 돌리며, 마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 해석 워커(실제 모듈, 같은 스레드)·뒤로 지켜보개·저장소 흉내 ─────────────────────────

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
/** 다음 열기 요청을 해석 워커가 쥔다(시험이 풀 때까지 답하지 않음 — 오래 걸리는 해석) */
let nextHold = false;
/** 해석 워커 흉내(같은 스레드 — 실제 해석 워커 모듈). 끈 뒤에도 답을 넣는다(late — 앱이 버려야 한다). 지문·풀기 워커는 만들지 못한다 */
class FakeWorker {
  static all: FakeWorker[] = [];
  /** 받은 열기 요청 수(모든 흉내 워커) */
  static opens = 0;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  terminated = false;
  /** 끈 뒤에 넣은 답 수 */
  late = 0;
  readonly held: unknown[] = [];
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    FakeWorker.all.push(this);
  }
  postMessage(data: unknown): void {
    if (this.terminated) return;
    const type = (data as { type?: string }).type;
    if (type === 'open') FakeWorker.opens++;
    if (type === 'open' && nextHold) {
      nextHold = false;
      return void this.held.push(data);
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
  /** 쥔 요청을 실제 해석 워커 모듈로(끈 뒤면 그 답은 늦은 답) */
  release(): void {
    for (const d of this.held.splice(0)) this.forward(d);
  }
  deliver(data: unknown): void {
    if (this.terminated) this.late++;
    this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.terminated = true;
  }
}
/** 지금 요청을 쥐고 있는 해석 워커 */
const holder = (): FakeWorker | undefined => FakeWorker.all.find((w) => w.held.length > 0 && !w.terminated);

/** 안드로이드 뒤로 버튼·뒤로 몸짓(CloseWatcher — kbd.ts closeWatch): 맨 나중에 만든 살아 있는 지켜보개가 받는다 */
class FakeCloseWatcher {
  static live: FakeCloseWatcher[] = [];
  onclose: (() => void) | null = null;
  constructor() {
    FakeCloseWatcher.live.push(this);
  }
  destroy(): void {
    FakeCloseWatcher.live = FakeCloseWatcher.live.filter((w) => w !== this);
  }
}
const back = (): void => {
  const w = FakeCloseWatcher.live.pop();
  w?.onclose?.();
};

/** 최근 문서 저장소 흉내(jsdom에 IndexedDB가 없다 — race341 꼴) */
class MemBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, Blob>();
  async entries(): Promise<RecentEntry[]> {
    return [...this.rows.values()].map((e) => ({ ...e }));
  }
  async put(entry: RecentEntry, data: RecentData): Promise<void> {
    this.rows.set(entry.id, { ...entry });
    this.bytes.set(entry.id, data instanceof Blob ? data : new Blob([data]));
  }
  async touch(entry: RecentEntry): Promise<void> {
    this.rows.set(entry.id, { ...entry });
  }
  async data(id: string): Promise<Blob | null> {
    return this.bytes.get(id) ?? null;
  }
  async dataKeys(): Promise<string[]> {
    return [...this.bytes.keys()];
  }
  async remove(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.rows.delete(id);
      this.bytes.delete(id);
    }
  }
  async clear(): Promise<void> {
    this.rows.clear();
    this.bytes.clear();
  }
}

// ───────────────────────── 앱 ─────────────────────────

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: { name: string; pages: unknown[]; page: unknown } | null;
  viewer: ({ canvas: HTMLCanvasElement; scene: unknown; getCamera(): unknown; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  sliding: boolean;
  slideTimer: number;
  client: { pending: Map<number, unknown> };
  recent: unknown;
  panel: { foot: HTMLElement };
  exportDialog: { isOpen: boolean; busy: boolean } | null;
  els: { busy: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<boolean>;
  openUrl(url: string, name?: string): Promise<void>;
  openSample(): Promise<void>;
  openRecent(e: { id: string; name: string }): Promise<void>;
  openShared(key: string): Promise<void>;
  savePng(): void;
  startSlideshow(): void;
  toggleSlideshow(): void;
  closeNotice(): void;
}

const SAMPLE = sampleSkpBytes();
const mem = new MemBackend();
const undo: (() => void)[] = [];
const uncaught: string[] = [];
/** 내려받기(a[download] 누르기 — jsdom은 옮겨 가지 못한다) */
const downloads: string[] = [];
/** 주소 받기 흉내: 받기 시작을 적고 시험이 풀 때까지 — 끊겨도 늦게 끝난다(브라우저보다 나쁜 꼴) */
let fetchCall: { signal: AbortSignal | undefined; done: (r: Response) => void } | null = null;
let a: Inner;

const okResponse = (): Response => ({ ok: true, status: 200, blob: async () => new Blob([SAMPLE as BlobPart]) }) as unknown as Response;
const notice = (): string => (a.els.notice.hidden ? '' : (a.els.notice.textContent ?? ''));
const idle = (): boolean => a.els.busy.hidden && !a.busy && a.parsingSeq === 0;
const busyMarks = (): number => document.querySelectorAll('[aria-busy="true"]').length;
const cancelBtn = (): HTMLButtonElement => a.els.busy.querySelector<HTMLButtonElement>('.mini-btn')!;
const tag = (el: Element | null): string => (el ? `${el.tagName.toLowerCase()}${el.className ? `.${String(el.className).split(' ')[0]}` : ''}` : 'null');
/** 대상에 keydown을 보낸다(창 캡처 — 앱 창 키 — 를 거쳐 대상까지) */
const press = (target: EventTarget, init: KeyboardEventInit): KeyboardEvent => {
  const e = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, composed: true, ...init });
  target.dispatchEvent(e);
  return e;
};

interface Snap {
  doc: Inner['doc'];
  title: string;
  scene: unknown;
  cam: string;
}
const snap = (): Snap => ({ doc: a.doc, title: document.title, scene: a.viewer?.scene, cam: JSON.stringify(a.viewer?.getCamera()) });
/** ③ 앞 문서·제목·3D 보기 장면·카메라 그대로 */
function same(b: Snap, label: string): string[] {
  const now = snap();
  const out: string[] = [];
  if (now.doc !== b.doc) out.push(`${label} ③: 문서가 바뀜(${b.doc?.name} → ${now.doc?.name})`);
  if (now.title !== b.title) out.push(`${label} ③: 제목 ${now.title} — ${b.title}`);
  if (now.scene !== b.scene) out.push(`${label} ③: 3D 보기 장면이 바뀜`);
  if (now.cam !== b.cam) out.push(`${label} ③: 카메라가 바뀜`);
  return out;
}

/** 파일을 고른 것처럼 열기 시작한다(끝났는지를 돌려준다) */
function startOpen(name: string, hold = false): () => boolean {
  nextHold = hold;
  let done = false;
  a.openFile(new File([SAMPLE as BlobPart], name)).then(
    () => void (done = true),
    (e: unknown) => void uncaught.push(`openFile 거부: ${String(e)}`),
  );
  return () => done;
}
async function openDone(name: string): Promise<void> {
  const ended = startOpen(name);
  await until(() => ended() && a.doc?.name === name && idle(), `${name} 여는 중`);
  await settle();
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

beforeAll(async () => {
  await withSelf(() => import('../../src/worker/parse.worker'));
  expect(typeof scope.onmessage).toBe('function');
  // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·속성 사전 칸·그림 저장·단축키)을 미리 받아 둔다(공용 규칙 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  await import('../../src/app/measure');
  await import('../../src/app/dimmarks');
  await import('../../src/app/release');
  await import('../../src/app/attrview');
  await import('../../src/app/exporter');
  await import('../../src/app/shortcuts');
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('CloseWatcher', FakeCloseWatcher);
  vi.stubGlobal('fetch', (_url: string, init?: RequestInit) => new Promise<Response>((done) => (fetchCall = { signal: init?.signal ?? undefined, done })));
  // 그림 풀기(jsdom에 없다 — exportfail259 꼴)
  vi.stubGlobal('createImageBitmap', async () => ({ width: 4, height: 3, close() {} }));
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
  // 합친 그림 캔버스 toBlob(jsdom에는 없다 — 그림 바이트)
  const toBlob = HTMLCanvasElement.prototype.toBlob;
  HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback) {
    setTimeout(() => cb(new Blob([new Uint8Array(8)], { type: 'image/png' })), 0);
  } as typeof toBlob;
  undo.push(() => (HTMLCanvasElement.prototype.toBlob = toBlob));
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.download) downloads.push(this.download);
    else click.call(this);
  };
  undo.push(() => (HTMLAnchorElement.prototype.click = click));
  if (typeof Element.prototype.scrollIntoView !== 'function') {
    Element.prototype.scrollIntoView = () => {};
    undo.push(() => Reflect.deleteProperty(Element.prototype, 'scrollIntoView'));
  }
  // jsdom Blob에는 arrayBuffer가 없다(해석기가 blob.slice().arrayBuffer()로 읽는다 — FileReader로)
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
  u.createObjectURL = () => 'blob:r349';
  u.revokeObjectURL = () => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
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
  a.recent = new RecentStore(mem);
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await settle();
  await openDone('base349.skp');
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

describe('349차 (A) 실제 앱 — 긴 일을 멈추면 일이 실제로 멈추고 멈춘 뒤 상태가 깨끗하다', () => {
  it('(가) 해석 중 멈추는 세 길(「취소」·Esc·뒤로): ① 해석 워커 끝냄·기다리는 요청 0 ② 덮개·바쁨·뒤로 지켜보개 내려감 ③ 앞 문서·제목·장면·카메라 그대로 ④ 끈 워커의 늦은 답 버림 ⑤ 알림 0·초점은 3D 보기', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const cv = a.viewer!.canvas;
    for (const [i, way] of (['취소', 'Esc', '뒤로'] as const).entries()) {
      const before = snap();
      const watchers = FakeCloseWatcher.live.length;
      const ended = startOpen(`stop${i}-349.skp`, true);
      await until(() => !!holder() && a.busy && !a.els.busy.hidden, `${way}: 여는 중`);
      const w = holder()!;
      see(bad, `${way}: 여는 동안 뒤로 지켜보개 ${FakeCloseWatcher.live.length - watchers}개 — 하나`, FakeCloseWatcher.live.length === watchers + 1);
      if (way === 'Esc') {
        cv.focus();
        press(cv, { key: 'Escape', code: 'Escape' });
      } else {
        cancelBtn().focus();
        if (way === '취소') cancelBtn().click();
        else back();
      }
      await until(ended, `${way}: 그만둔 열기가 끝남`);
      await settle();
      see(bad, `${way} ①: 해석 워커를 끝내지 않음`, w.terminated);
      see(bad, `${way} ①: 기다리는 요청 ${a.client.pending.size} — 0`, a.client.pending.size === 0);
      see(bad, `${way} ②: 여는 중 표시가 남음(덮개 숨음 ${a.els.busy.hidden}·busy ${a.busy}·해석 ${a.parsingSeq})`, idle());
      see(bad, `${way} ②: aria-busy ${busyMarks()} — 0`, busyMarks() === 0);
      see(bad, `${way} ②: 뒤로 지켜보개 ${FakeCloseWatcher.live.length - watchers}개 남음`, FakeCloseWatcher.live.length === watchers);
      bad.push(...same(before, way));
      see(bad, `${way} ⑤: 알림 「${notice()}」`, notice() === '');
      see(bad, `${way} ⑤: 초점 ${tag(document.activeElement)} — 3D 보기`, document.activeElement === cv);
      // ④ 끈 워커의 늦은 답(진행·결과·지문)
      w.release();
      await until(() => w.late >= 2, `${way}: 늦은 답`);
      await settle();
      bad.push(...same(before, `${way} ④`));
      see(bad, `${way} ④: 늦은 답 뒤 알림 「${notice()}」·여는 중 표시 ${!idle()}`, notice() === '' && idle());
    }
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('(나) 해석 중 덮개 밖 뒤 열기 다섯(파일·예제·주소·최근 문서·공유): ① 뒤 열기가 시작하는 자리에서 앞 해석 워커를 끝냄(받거나 읽거나 만드는 동안 앞 파일을 계속 해석하지 않음) ②③ 뒤 파일이 열리고 덮개가 걷힘 ④ 앞 파일의 늦은 답 버림 ⑤ 알림 0', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const recentName = 'n-recent349.skp';
    const recentKey = recentId(recentName, SAMPLE.length);
    await mem.put({ id: recentKey, name: recentName, size: SAMPLE.length, time: Date.now() }, new Blob([SAMPLE as BlobPart]));
    const sharedName = 'n-shared349.skp';
    const sharedKey = `shared:${Date.now()}:${sharedName}`;
    mem.bytes.set(sharedKey, new Blob([SAMPLE as BlobPart]));
    for (const kind of ['파일', '예제', '주소', '최근 문서', '공유'] as const) {
      const doneA = startOpen('front349.skp', true);
      await until(() => !!holder() && a.busy, `${kind}: 앞 파일 해석을 쥠`);
      const A = holder()!;
      let finished = false;
      const fin = (p: Promise<unknown>): void =>
        void p.then(
          () => void (finished = true),
          (e: unknown) => void uncaught.push(`${kind} 거부: ${String(e)}`),
        );
      let name: string;
      if (kind === '파일') {
        name = 'n-file349.skp';
        fin(a.openFile(new File([SAMPLE as BlobPart], name)));
      } else if (kind === '예제') {
        name = SAMPLE_NAME;
        fin(a.openSample());
      } else if (kind === '주소') {
        name = 'n-url349.skp';
        fin(a.openUrl(`/opencad-skp/models/${name}`));
      } else if (kind === '최근 문서') {
        name = recentName;
        fin(a.openRecent({ id: recentKey, name }));
      } else {
        name = sharedName;
        fin(a.openShared(sharedKey));
      }
      if (kind === '주소') {
        await until(() => !!fetchCall, '주소 받기 시작');
        see(bad, `${kind} ①: 받는 동안 앞 해석 워커가 앞 파일을 계속 해석함`, A.terminated);
        const call = fetchCall!;
        fetchCall = null;
        call.done(okResponse());
      } else see(bad, `${kind} ①: 뒤 열기를 시작한 자리에서 앞 해석 워커를 끝내지 않음${kind === '파일' ? '' : '(읽기·만들기가 끝나 해석을 시작할 때까지 앞 파일을 계속 해석함)'}`, A.terminated);
      await until(() => finished && a.doc?.name === name && idle(), `${kind}: 뒤 파일 열림`);
      await settle();
      see(bad, `${kind} ①: 뒤 파일이 열린 뒤에도 앞 해석 워커가 돎`, A.terminated);
      see(bad, `${kind} ①: 앞 열기가 끝나지 않음`, doneA());
      see(bad, `${kind} ②③: 문서 ${a.doc?.name}·제목 ${document.title}·여는 중 표시 ${!idle()}`, a.doc?.name === name && document.title.includes(name) && idle());
      see(bad, `${kind} ②: aria-busy ${busyMarks()} — 0`, busyMarks() === 0);
      see(bad, `${kind} ⑤: 알림 「${notice()}」`, notice() === '');
      if (kind === '주소') {
        // ④ 앞 파일의 늦은 답(받는 동안 끈 워커)
        const shown = a.doc;
        A.release();
        await until(() => A.late >= 2, `${kind}: 앞 파일 늦은 답`);
        await settle();
        see(bad, `${kind} ④: 앞 파일의 늦은 답 뒤 문서 ${a.doc?.name}·알림 「${notice()}」·여는 중 표시 ${!idle()}`, a.doc === shown && notice() === '' && idle());
      }
    }
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('(다) 주소 받는 중 멈추는 네 길(「취소」·Esc·뒤로·다른 파일): ① 받기를 끊음 ② 덮개·바쁨·뒤로 지켜보개 내려감 ③ 앞 문서 그대로(다른 파일이면 그 파일) ④ 끊긴 뒤 늦게 끝난 받기는 열지 않음 ⑤ 알림 0·초점', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const cv = a.viewer!.canvas;
    for (const [i, way] of (['취소', 'Esc', '뒤로', '다른 파일'] as const).entries()) {
      const before = snap();
      const watchers = FakeCloseWatcher.live.length;
      let fin = false;
      const p = a.openUrl(`/opencad-skp/models/slow${i}-349.skp`).then(() => void (fin = true));
      await until(() => !!fetchCall && a.busy, `${way}: 주소 받는 중`);
      const call = fetchCall!;
      fetchCall = null;
      let other: (() => boolean) | null = null;
      if (way === 'Esc') {
        cv.focus();
        press(cv, { key: 'Escape', code: 'Escape' });
      } else if (way === '다른 파일') other = startOpen('other349.skp');
      else {
        cancelBtn().focus();
        if (way === '취소') cancelBtn().click();
        else back();
      }
      see(bad, `${way} ①: 받기를 끊지 않음`, !!call.signal?.aborted);
      if (other) {
        const o = other;
        await until(() => o() && a.doc?.name === 'other349.skp' && idle(), `${way}: 다른 파일 열림`);
      }
      await settle();
      see(bad, `${way} ②: 여는 중 표시가 남음(덮개 숨음 ${a.els.busy.hidden}·busy ${a.busy}·해석 ${a.parsingSeq})`, idle());
      see(bad, `${way} ②: aria-busy ${busyMarks()} — 0`, busyMarks() === 0);
      see(bad, `${way} ②: 뒤로 지켜보개 ${FakeCloseWatcher.live.length - watchers}개 남음`, FakeCloseWatcher.live.length === watchers);
      see(bad, `${way} ⑤: 알림 「${notice()}」`, notice() === '');
      if (!other) {
        bad.push(...same(before, way));
        see(bad, `${way} ⑤: 초점 ${tag(document.activeElement)} — 3D 보기`, document.activeElement === cv);
      } else see(bad, `${way} ③: 문서 ${a.doc?.name} — other349.skp`, a.doc?.name === 'other349.skp');
      // ④ 끊긴 받기가 늦게 끝남(브라우저보다 나쁜 꼴): 열지 않는다
      const opens = FakeWorker.opens;
      const shown = a.doc;
      call.done(okResponse());
      await p;
      await settle();
      see(bad, `${way} ④: 끊긴 받기가 늦게 끝나 열림(열기 요청 ${FakeWorker.opens - opens}·문서 ${a.doc?.name})`, fin && FakeWorker.opens === opens && a.doc === shown);
      see(bad, `${way} ④: 늦게 끝난 받기 뒤 알림 「${notice()}」·여는 중 표시 ${!idle()}`, notice() === '' && idle());
    }
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('(라) 그림 저장 중 상자를 닫는 세 길(✕·Esc·뒤로): ① 그리기는 끊을 수 없어 결과만 버림(내려받기 0) ② 바쁨 깃발·뒤로 지켜보개가 내려가 다시 연 상자의 저장이 됨 ③ 문서 그대로 ⑤ 알림 0·초점은 연 단추로', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const v = a.viewer!;
    const openBtn = document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]');
    see(bad, '도구 막대 「그림 저장」 단추 없음', !!openBtn);
    const dialog = (): HTMLElement | null => document.querySelector<HTMLElement>('.export-dialog');
    const pngBtn = (): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((x) => (x.textContent ?? '').includes('PNG 저장'));
    /** 코어 그림(toBlob)을 시험이 풀 때까지 쥔다 */
    const shots: ((b: Blob) => void)[] = [];
    v.toBlob = () => new Promise<Blob>((ok) => void shots.push(ok));
    const png = (): Blob => new Blob([new Uint8Array(8)], { type: 'image/png' });
    try {
      for (const way of ['✕', 'Esc', '뒤로'] as const) {
        const before = snap();
        const watchers = FakeCloseWatcher.live.length;
        openBtn?.focus();
        a.savePng();
        await until(() => !!dialog() && !!pngBtn(), `${way}: 그림 저장 창`);
        const n = shots.length;
        pngBtn()!.click();
        await until(() => shots.length > n, `${way}: 그리기 시작`);
        if (way === '✕') dialog()!.querySelector<HTMLButtonElement>('.ex-head button')!.click();
        else if (way === 'Esc') press(dialog()!, { key: 'Escape', code: 'Escape' });
        else back();
        see(bad, `${way}: 상자가 닫히지 않음`, !dialog() && !a.exportDialog?.isOpen);
        // 그리기가 늦게 끝남(닫은 뒤)
        shots.at(-1)!(png());
        await until(() => a.exportDialog?.busy === false, `${way}: 그리기 끝`);
        await settle();
        see(bad, `${way} ①④: 닫은 상자의 그림을 내려받음(${downloads.join(', ')})`, downloads.length === 0);
        see(bad, `${way} ②: 뒤로 지켜보개 ${FakeCloseWatcher.live.length - watchers}개 남음`, FakeCloseWatcher.live.length === watchers);
        bad.push(...same(before, way));
        see(bad, `${way} ⑤: 알림 「${notice()}」`, notice() === '');
        see(bad, `${way} ⑤: 초점 ${tag(document.activeElement)} — 연 단추`, document.activeElement === openBtn);
      }
      // 대조: 열린 상자의 저장은 한 번 내려받는다(바쁨 깃발이 내려가 다시 누를 수 있음 — 내려받기를 셀 수 있는 틀)
      a.savePng();
      await until(() => !!dialog() && !!pngBtn(), '대조: 그림 저장 창');
      const n = shots.length;
      pngBtn()!.click();
      await until(() => shots.length > n, '대조: 그리기 시작');
      shots.at(-1)!(png());
      await until(() => downloads.length > 0 || notice() !== '', '대조: 내려받기');
      await settle();
      see(bad, `대조: 열린 상자의 저장 — 내려받기 ${downloads.length}·상자 ${!!dialog()}·알림 「${notice()}」`, downloads.length === 1 && !dialog() && notice() === '');
    } catch (e) {
      bad.push(`멈춤: ${String(e)} — 그리기 ${shots.length}·내려받기 ${downloads.length}·알림 ${notice()}`);
    } finally {
      for (const ok of shots.splice(0)) ok(png());
      if (dialog()) dialog()!.querySelector<HTMLButtonElement>('.ex-head button')?.click();
      delete v.toBlob;
      a.closeNotice();
      await settle();
    }
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('(마) 장면 재생 중 멈춤(Esc·■ 단추): 넘기기 시계를 거두고 지금 장면에 머물며 패널 아래 띠의 알림을 다시 켠다 — 알림 0', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const cv = a.viewer!.canvas;
    see(bad, `장면 ${a.doc?.pages.length} — 둘 이상(예제 넷)`, (a.doc?.pages.length ?? 0) >= 2);
    for (const way of ['Esc', '■'] as const) {
      a.startSlideshow();
      await settle();
      see(bad, `${way}: 재생이 시작되지 않음(sliding ${a.sliding}·시계 ${a.slideTimer})`, a.sliding && a.slideTimer > 0);
      const page = a.doc?.page;
      if (way === 'Esc') {
        cv.focus();
        press(cv, { key: 'Escape', code: 'Escape' });
      } else a.toggleSlideshow();
      see(bad, `${way} ①②: 재생이 멈추지 않음(sliding ${a.sliding}·시계 ${a.slideTimer})`, !a.sliding && a.slideTimer === 0);
      await settle();
      see(bad, `${way} ③: 멈춘 뒤 장면이 넘어감 ${String(page)} → ${String(a.doc?.page)}`, a.doc?.page === page);
      see(bad, `${way} ②: 패널 아래 띠 aria-live ${a.panel.foot.getAttribute('aria-live')} — polite`, a.panel.foot.getAttribute('aria-live') === 'polite');
      see(bad, `${way} ⑤: 알림 「${notice()}」`, notice() === '');
    }
    see(bad, `잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`, uncaught.length === errs);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});
