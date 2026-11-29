// @vitest-environment jsdom
/**
 * 256차: 워커 오류 길 감사(STEP 254차와 같은 주제 — 기능 쪽 견딤). 기준: 워커에 보낸 요청은 반드시 끝난다.
 * (가) 워커의 모든 처리 길(onmessage의 각 갈래·await 뒤·마지막 postMessage 앞 모든 줄)이 결과 또는 오류 응답을 보낸다 — 처리기가 async라
 *     try 밖 줄이 던지면 워커 안 약속 거부가 되고, 브라우저는 그것을 화면의 Worker onerror로 넘기지 않는다(잡히지 않은 동기 예외만 넘긴다).
 * (나) 워커가 응답 없이 죽거나(onerror) 메시지를 풀지 못하면(messageerror — 화면·워커 양쪽) 화면 쪽이 그 요청을 오류로 끝내고 여는 중 덮개를 닫는다.
 * (다) 끝난 요청의 늦은 응답(취소·다른 파일을 연 뒤 온 옛 응답)은 버린다(요청 id·열기 차례 번호).
 * (라) 오류는 이미 있는 오류 알림 길(알림 상자 role=alert)로 보인다.
 * 워커 쪽은 실제 워커 모듈(parse·print·recolor·inflate)을 self를 흉내 낸 칸으로 불러 처리기를 직접 부르고(가짜 ctx.postMessage — brokenfile255 꼴),
 * 화면 쪽은 손님(ParseClient·recolorJob·pipeInflate)을 가짜 워커로, 해석 워커 길은 실제 앱(SkpViewerApp + 번역층 + 실제 코어 뷰어 — 가짜 WebGL2)에서
 * 가짜 Worker가 실제 해석 워커 모듈과 메시지를 주고받게 하고 messageerror·onerror·응답 없음을 흉내 낸다.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import { ParseClient } from '../../src/app/client';
import { recolorJob } from '../../src/app/release';
import { pipeInflate, type PipeWorker } from '../../src/inflatepipe';
import type { RangeReader } from '../../src/modelstream';
import type { ParseRequest, ParseResult } from '../../src/app/protocol';
import type { SkpDoc } from '../../src/app/doc';

/** 워커 쪽 self 흉내(워커 모듈이 맨 위에서 const ctx = self로 쥔다) */
interface WorkerScope {
  onmessage: ((ev: MessageEvent) => unknown) | null;
  onmessageerror: ((ev: MessageEvent) => unknown) | null;
  postMessage(data: unknown, transfer?: Transferable[]): void;
  addEventListener(type: string, fn: (ev: MessageEvent) => void): void;
}
const makeScope = (post: (data: unknown, transfer?: Transferable[]) => void = () => undefined): WorkerScope => ({
  onmessage: null,
  onmessageerror: null,
  postMessage: post,
  addEventListener: () => undefined,
});
/** 모듈을 불러오는 동안만 self를 흉내 칸으로 */
async function withSelf<T>(s: WorkerScope, load: () => Promise<T>): Promise<T> {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: s, configurable: true, writable: true });
  try {
    return await load();
  } finally {
    if (desc) Object.defineProperty(globalThis, 'self', desc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
}
/** 약속만 비우기(이벤트 고리를 넘기지 않음 — 공용 규칙 13번 예외, client.test 꼴) */
const flush = async (): Promise<void> => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};
const errorEvent = (message: string): ErrorEvent => ({ message, preventDefault: () => undefined }) as unknown as ErrorEvent;
/** 브라우저가 넘길 수 없는 값을 만났을 때의 예외 꼴(postMessage — 이름 DataCloneError) */
const cloneError = (): Error => Object.assign(new Error('#<Object> could not be cloned.'), { name: 'DataCloneError' });

// ───────────────────────── 해석 워커(실제 모듈) — 화면 쪽 가짜 Worker와 잇는다 ─────────────────────────

/** 앱 시험의 해석 워커 흉내가 하는 일 */
type Mode = 'normal' | 'worker-messageerror' | 'main-messageerror' | 'crash' | 'silent';
/** 다음에 만들 해석 워커 흉내의 일 */
let nextMode: Mode = 'normal';
/** 지금 해석 워커 흉내(끝내면 null) — 워커 모듈의 postMessage가 여기로 간다 */
let current: FakeParseWorker | null = null;
const scope = makeScope((data) => {
  const w = current;
  if (w) setTimeout(() => w.deliver(data), 0);
});

/** 해석 워커 흉내(같은 스레드 — 실제 해석 워커 모듈과 메시지를 주고받는다). 풀기·지문 워커는 만들지 못한다(해석기가 같은 스레드에서 푼다) */
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  onmessageerror: ((ev: MessageEvent) => void) | null = null;
  readonly mode: Mode = nextMode;
  /** silent: 화면으로 보내지 않고 쥔 응답(늦은 응답으로 나중에 넣는다) */
  readonly held: { type: string }[] = [];
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    setTimeout(() => {
      if (this.dead) return;
      const open = (data as { type?: string } | null)?.type === 'open';
      if (open && this.mode === 'crash') {
        // 워커가 응답 없이 죽음(메모리 부족 등) — 화면 Worker의 error 사건(글 없음)
        this.onerror?.(errorEvent(''));
        return;
      }
      if (open && this.mode === 'worker-messageerror') {
        // 브라우저: 워커가 받은 메시지를 풀지 못하면 onmessage 대신 워커 전역의 messageerror. 그 처리기가 던진 잡히지 않은 동기 예외는 화면 Worker의 error 사건으로 넘어간다
        try {
          scope.onmessageerror?.(new MessageEvent('messageerror'));
        } catch (e) {
          this.onerror?.(errorEvent(`Uncaught ${String(e)}`));
        }
        return;
      }
      void scope.onmessage?.({ data } as MessageEvent);
    }, 0);
  }
  /** 워커 → 화면 */
  deliver(data: unknown): void {
    if (this.dead) return;
    const type = (data as { type: string }).type;
    if (this.mode === 'silent') {
      this.held.push(data as { type: string });
      return;
    }
    // 브라우저: 화면이 워커의 메시지를 풀지 못하면 onmessage 대신 Worker의 messageerror(그 응답은 오지 않는다)
    if (this.mode === 'main-messageerror' && type === 'done') {
      this.onmessageerror?.(new MessageEvent('messageerror'));
      return;
    }
    this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

/** 시험 예제(「예제 열기」가 쓰는 예제 SKP — 저장 방식 꼴, 메모리에서) */
const STORED = sampleSkpBytes();
const undo: (() => void)[] = [];

beforeAll(async () => {
  await withSelf(scope, () => import('../../src/worker/parse.worker'));
  expect(typeof scope.onmessage).toBe('function');
  // jsdom Blob에는 arrayBuffer가 없다(해석기·지문이 blob.slice().arrayBuffer()로 읽는다 — attrlong 시험 꼴로 FileReader)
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
  u.createObjectURL = () => 'blob:r256';
  u.revokeObjectURL = () => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
});
afterAll(() => {
  for (const f of undo.splice(0).reverse()) f();
});

// ───────────────────────── 워커 쪽·손님(가짜 워커) ─────────────────────────

/** 손님 시험의 가짜 Worker(client.test 꼴 + messageerror) */
class UnitWorker {
  static all: UnitWorker[] = [];
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  onmessageerror: ((ev: MessageEvent) => void) | null = null;
  posted: unknown[] = [];
  terminated = false;
  constructor() {
    UnitWorker.all.push(this);
  }
  postMessage(msg: unknown): void {
    this.posted.push(msg);
  }
  terminate(): void {
    this.terminated = true;
  }
  emit(data: unknown): void {
    this.onmessage?.({ data } as MessageEvent);
  }
}
const result = (): ParseResult => ({ scene: { name: 's', units: 'mm', meshes: [], lines: [] }, ms: 1 });
const STOPPED = '해석 워커가 멈췄습니다(메모리가 모자랄 수 있습니다)';

/** 지문·다시 칠하기·풀기 워커 모듈의 self 흉내(보낸 것을 모은다) */
const sent: Record<'print' | 'recolor', unknown[]> = { print: [], recolor: [] };
const printScope = makeScope((d) => void sent.print.push(d));
const recolorScope = makeScope((d) => void sent.recolor.push(d));
const inflateScope = makeScope();

describe('256차 워커 쪽: 처리 길마다 응답을 보내고, 받은 메시지를 풀지 못하면 화면의 오류 길로 넘긴다', () => {
  beforeAll(async () => {
    await withSelf(printScope, () => import('../../src/worker/print.worker'));
    await withSelf(recolorScope, () => import('../../src/worker/recolor.worker'));
    await withSelf(inflateScope, () => import('../../src/worker/inflate.worker'));
  });

  it('해석 워커가 결과를 보내지 못하면(이전도 복사도 DataCloneError) 같은 id로 오류를 답한다 — 이전만 막히면 복사로 결과와 지문(parse.worker.ts onmessage)', async () => {
    const keep = scope.postMessage;
    const got: { type: string; id: number; message?: string }[] = [];
    try {
      scope.postMessage = (data) => {
        const m = data as { type: string; id: number };
        // 결과(done)는 이전으로도 복사로도 보내지 못한다
        if (m.type === 'done') throw cloneError();
        if (m.type !== 'progress') got.push(m);
      };
      const run = scope.onmessage!({ data: { id: 41, type: 'open', name: 'clone.skp', file: new Blob([STORED as BlobPart]) } satisfies ParseRequest } as MessageEvent);
      // 처리기 약속이 거부로 끝나지 않고(워커 안 잡히지 않은 거부 — 화면으로 가지 않는다) 오류 응답을 보낸다
      await expect(Promise.resolve(run)).resolves.toBeUndefined();
      expect(got).toEqual([{ id: 41, type: 'error', message: '#<Object> could not be cloned.' }]);
      // 이전만 막히면(이전 목록 문제) 예전처럼 복사로 결과를 보내고 지문이 뒤따른다
      got.length = 0;
      scope.postMessage = (data, transfer = []) => {
        const m = data as { type: string; id: number };
        if (m.type === 'done' && transfer.length) throw cloneError();
        if (m.type !== 'progress') got.push({ type: m.type, id: m.id });
      };
      await scope.onmessage!({ data: { id: 42, type: 'open', name: 'copy.skp', file: new Blob([STORED as BlobPart]) } satisfies ParseRequest } as MessageEvent);
      expect(got).toEqual([
        { type: 'done', id: 42 },
        { type: 'print', id: 42 },
      ]);
    } finally {
      scope.postMessage = keep;
    }
  });

  it('화면이 보낸 메시지를 풀지 못하면(messageerror — 요청 id를 알 수 없고 onmessage가 불리지 않는다) 네 워커 모두 던진다(잡히지 않은 동기 예외는 브라우저가 화면 Worker의 error 사건으로 넘긴다)', () => {
    const scopes: [string, WorkerScope][] = [
      ['parse.worker', scope],
      ['print.worker', printScope],
      ['recolor.worker', recolorScope],
      ['inflate.worker', inflateScope],
    ];
    for (const [name, s] of scopes) {
      expect.soft(typeof s.onmessageerror, `${name} onmessageerror`).toBe('function');
      if (typeof s.onmessageerror === 'function') expect.soft(() => s.onmessageerror!(new MessageEvent('messageerror')), name).toThrow('messageerror');
    }
  });

  it('(지킴) 지문 워커는 지문을 못 구해도 null로 답하고, 다시 칠하기 워커는 손질이 던지면 같은 id로 오류를 답한다 — try 밖에 던질 줄이 없다', async () => {
    await printScope.onmessage!({ data: { id: 5, type: 'print', file: undefined } } as MessageEvent);
    expect(sent.print).toEqual([{ id: 5, type: 'print', digest: null }]);
    await recolorScope.onmessage!({ data: { id: 6, type: 'recolor', textures: null } } as MessageEvent);
    expect(sent.recolor).toEqual([expect.objectContaining({ id: 6, type: 'error' })]);
  });
});

describe('256차 화면 쪽 손님: 워커가 보낸 메시지를 풀지 못하면(messageerror) 죽었을 때(onerror)와 같은 길로 끝낸다', () => {
  beforeEach(() => {
    UnitWorker.all = [];
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('해석 워커(client.ts): 기다리던 요청을 오류로 끝내고 워커를 끈다 — 끈 워커의 늦은 결과는 버리고, 다음 열기는 새 워커', async () => {
    vi.stubGlobal('Worker', UnitWorker);
    const c = new ParseClient();
    const a = c.open('a.skp', new Blob([]));
    const w = UnitWorker.all[0]!;
    let state = 'pending';
    a.then(
      () => (state = 'ok'),
      (e: Error) => (state = e.message),
    );
    w.onmessageerror?.(new MessageEvent('messageerror'));
    await flush();
    expect(state).toBe(STOPPED);
    expect(w.terminated).toBe(true);
    w.emit({ id: (w.posted[0] as ParseRequest).id, type: 'done', result: result() });
    await flush();
    expect(state).toBe(STOPPED);
    void c.open('b.skp', new Blob([])).catch(() => undefined);
    expect(UnitWorker.all).toHaveLength(2);
  });

  it('지문 워커(client.ts printApart): 지문은 null로 끝나고 지문 워커를 끈다', async () => {
    vi.stubGlobal('Worker', UnitWorker);
    const c = new ParseClient();
    const a = c.open('big.skp', new Blob([new Uint8Array([9])]));
    const w = UnitWorker.all[0]!;
    w.emit({ id: (w.posted[0] as ParseRequest).id, type: 'done', result: result(), separatePrint: true });
    const ra = await a;
    const pw = UnitWorker.all[1]!;
    let got: ArrayBuffer | null | 'pending' = 'pending';
    void ra.print!.then((d) => (got = d));
    pw.onmessageerror?.(new MessageEvent('messageerror'));
    await flush();
    expect(got).toBeNull();
    expect(pw.terminated).toBe(true);
  });

  it('다시 칠하기 워커(release.ts recolorJob): 거부로 끝나 이미 있는 실패 길(ContextWatch.recolor — 화면에서 한 번 더)로 가고 워커를 끈다', async () => {
    // 만들기 함수 안에서 채운다(선언 꼴로 좁히지 않게 as)
    let w = null as UnitWorker | null;
    const job = recolorJob(() => (w = new UnitWorker()) as unknown as Worker, { textures: [] });
    let state = 'pending';
    job.done.then(
      () => (state = 'ok'),
      (e: Error) => (state = e.message),
    );
    w!.onmessageerror?.(new MessageEvent('messageerror'));
    await flush();
    expect(state).toBe('recolor worker stopped');
    expect(w!.terminated).toBe(true);
  });

  it('풀기 워커(inflatepipe.ts pipeInflate): 조각을 받기 전이면 같은 스레드에서 처음부터, 받은 뒤면 false(부르는 쪽이 다른 길로 읽는다) — 풀기 워커를 끈다', async () => {
    const run = async (chunks: number): Promise<[string, number, boolean]> => {
      const on = new Map<string, ((e: MessageEvent) => void)[]>();
      const w = {
        terminated: false,
        postMessage: (): void => undefined,
        addEventListener: (t: string, fn: (e: MessageEvent) => void): void => void on.set(t, [...(on.get(t) ?? []), fn]),
        terminate: (): void => void (w.terminated = true),
      };
      const fallback = vi.fn(async (): Promise<boolean> => true);
      const data: RangeReader = { length: 3, read: async () => new Uint8Array(3), file: { blob: new Blob([new Uint8Array(3)]), start: 0 } };
      let state = 'pending';
      void pipeInflate(() => w as PipeWorker, fallback)(data, () => true).then((ok) => (state = String(ok)));
      for (let i = 0; i < chunks; i++) for (const f of on.get('message') ?? []) f({ data: { type: 'chunk', bytes: new Uint8Array(2) } } as MessageEvent);
      for (const f of on.get('messageerror') ?? []) f(new MessageEvent('messageerror'));
      await flush();
      return [state, fallback.mock.calls.length, w.terminated];
    };
    expect(await run(0)).toEqual(['true', 1, true]);
    expect(await run(1)).toEqual(['false', 0, true]);
  });
});

// ───────────────────────── 실제 앱 ─────────────────────────

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  els: { busy: HTMLElement; start: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  cancelOpen(): void;
}

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(listeners254 꼴 — 공용 규칙 13번) */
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

/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let dispose: (() => void) | undefined;
let inner: Inner | null = null;
/** 끝날 때까지 기다리는 위 한도(ms — 지나면 (가) 실패, 응답이 오지 않던 고치기 전) */
const CASE_MS = 2000;

/** 파일을 고른 것처럼 열고(덮개 안 「취소」에 초점) 끝날 때까지 기다린다. 끝나지 않으면 다음 경우를 위해 취소한다 */
async function openCase(a: Inner, file: string): Promise<{ state: 'pending' | 'ok' | 'rejected'; prev: SkpDoc | null }> {
  const prev = a.doc;
  let state = 'pending' as 'pending' | 'ok' | 'rejected';
  void a.openFile(new File([STORED as BlobPart], file)).then(
    () => void (state = 'ok'),
    () => void (state = 'rejected'),
  );
  expect(a.els.busy.hidden, `${file} — 여는 중 덮개가 뜸`).toBe(false);
  a.els.busy.querySelector<HTMLButtonElement>('.mini-btn')?.focus();
  try {
    await vi.waitFor(
      () => {
        if (state === 'pending') throw new Error('아직 여는 중');
      },
      { timeout: CASE_MS, interval: 5 },
    );
  } catch {
    /* 아래 단언이 잡는다 */
  }
  const ended = state;
  if (ended === 'pending') a.cancelOpen();
  await settle();
  return { state: ended, prev };
}

/** 열지 못한 경우: (가)(나) 풀림, (라) 오류 알림 상자에 파일 이름과 글, 앞 문서 그대로, 덮개·해석 표시가 남지 않고 덮개 안 초점은 처음 화면 첫 버튼으로 */
function expectFailed(a: Inner, r: { state: string; prev: SkpDoc | null }, file: string, detail: string, errs: number): void {
  expect(r.state, `${file} (가)(나) ${CASE_MS} ms 안에 openFile이 풀림`).toBe('ok');
  const n = a.els.notice;
  const text = (n.textContent ?? '').replace(/\s+/g, ' ').trim();
  expect([n.hidden, n.getAttribute('role'), n.className.replace('notice', '').trim()], `${file} (라) 오류 알림 상자`).toEqual([false, 'alert', 'error']);
  expect(text, `${file} (라) 알림 글`).toContain(`"${file}" 파일을 열지 못했습니다`);
  expect(text, `${file} (라) 알림 글 — 까닭`).toContain(detail);
  expect(a.doc, `${file} 앞 문서 그대로`).toBe(r.prev);
  expect([a.els.busy.hidden, a.busy, a.parsingSeq], `${file} (나) 여는 중 덮개·해석 표시가 남지 않음`).toEqual([true, false, 0]);
  expect(document.activeElement, `${file} 초점이 처음 화면 첫 버튼으로`).toBe(a.els.start.querySelector('button'));
  expect(uncaught.slice(errs), `${file} 잡히지 않은 예외·약속 거부`).toEqual([]);
}

/** silent 해석 워커로 열기를 시작해 워커가 모든 응답(지문까지)을 쥘 때까지 기다린다 */
async function startSilent(a: Inner, file: string): Promise<{ worker: FakeParseWorker; ended: () => string }> {
  nextMode = 'silent';
  let state = 'pending';
  void a.openFile(new File([STORED as BlobPart], file)).then(
    () => void (state = 'ok'),
    () => void (state = 'rejected'),
  );
  const worker = current!;
  nextMode = 'normal';
  expect(worker.mode).toBe('silent');
  await vi.waitFor(
    () => {
      if (!worker.held.some((m) => m.type === 'print')) throw new Error('워커가 아직 해석 중');
    },
    { timeout: 5000, interval: 5 },
  );
  expect(worker.held.map((m) => m.type)).toContain('done');
  return { worker, ended: () => state };
}

describe('256차 실제 앱: 해석 워커 요청이 어떤 길로 끝나도 여는 중 덮개가 닫히고 오류는 알림 상자로, 늦은 응답은 버린다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·속성 보기)을 미리 받아 둔다(공용 규칙 5 — 모두 맨 위 곁효과 없음, release·sample은 위에서 받음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/attrview')]) await m;
    vi.stubGlobal('Worker', FakeParseWorker);
    // ResizeObserver·matchMedia(jsdom에 없다 — 코어 뷰어·덧그림 층·앱 미디어 질의)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
    // 캔버스 그리기 문맥: webgl2는 가짜 WebGL2(캔버스마다 하나), 2d는 가짜 2D(뷰 큐브)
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
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
    await settle();
    inner = app as unknown as Inner;
    expect(await inner.ensureViewer()).toBe(true);
    await settle();
    expect(inner.doc).toBeNull();
  });
  afterAll(() => {
    const a = inner;
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    dispose?.();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/opencad-skp/');
    vi.unstubAllGlobals();
  });
  afterEach(() => {
    nextMode = 'normal';
  });

  it('(지킴) 워커가 응답 없이 죽으면(onerror) 그 요청이 오류로 끝나고 덮개가 닫힌다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    nextMode = 'crash';
    const r = await openCase(a, 'crash.skp');
    expectFailed(a, r, 'crash.skp', STOPPED, errs);
  });

  it('워커가 받은 메시지를 풀지 못하면(워커 쪽 messageerror) 화면 Worker의 오류 길로 그 요청이 오류로 끝나고 덮개가 닫힌다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    nextMode = 'worker-messageerror';
    const r = await openCase(a, 'worker-messageerror.skp');
    // 까닭 글은 브라우저가 넘긴 오류 사건 글(워커가 던진 「messageerror」 — 흉내는 Chrome 꼴 「Uncaught …」)
    expectFailed(a, r, 'worker-messageerror.skp', 'Uncaught Error: messageerror', errs);
  });

  it('화면이 워커의 결과를 풀지 못하면(화면 쪽 messageerror) 그 요청이 오류로 끝나고 덮개가 닫힌다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    nextMode = 'main-messageerror';
    const r = await openCase(a, 'main-messageerror.skp');
    expectFailed(a, r, 'main-messageerror.skp', STOPPED, errs);
  });

  it('(지킴) 응답이 오지 않으면 덮개 안 「취소」 버튼으로 끝나고(초점은 처음 화면 첫 버튼), 끈 워커의 늦은 응답(진행·결과·지문)은 버린다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const noticeBefore = a.els.notice.textContent;
    const { worker, ended } = await startSilent(a, 'silent-a.skp');
    expect(a.els.busy.hidden).toBe(false);
    const cancel = a.els.busy.querySelector<HTMLButtonElement>('.mini-btn')!;
    expect((cancel.textContent ?? '').trim()).toBe('취소');
    cancel.focus();
    cancel.click();
    await vi.waitFor(
      () => {
        if (ended() === 'pending') throw new Error('아직 여는 중');
      },
      { timeout: CASE_MS, interval: 5 },
    );
    await settle();
    expect(ended()).toBe('ok');
    expect([a.els.busy.hidden, a.busy, a.parsingSeq, a.doc]).toEqual([true, false, 0, null]);
    expect(document.activeElement).toBe(a.els.start.querySelector('button'));
    expect(a.els.notice.textContent).toBe(noticeBefore);
    // 늦은 응답: 끈 워커가 이미 보낸 메시지(끄기 전에 길에 있던 것)가 이제 온다 — 요청 id가 기다리는 목록에 없어 버린다(덮개를 다시 띄우지 않는다)
    for (const m of worker.held) worker.onmessage?.({ data: m } as MessageEvent);
    await settle();
    expect([a.els.busy.hidden, a.busy, a.doc]).toEqual([true, false, null]);
    expect(a.els.notice.textContent).toBe(noticeBefore);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(지킴) 다른 파일을 연 뒤 온 옛 응답은 버린다 — 새 파일이 열린 그대로', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const { worker, ended } = await startSilent(a, 'silent-b.skp');
    // 앞 파일이 응답하지 않는 동안 다른 파일을 연다(앞 해석은 멈추고 새 워커로)
    const r = await openCase(a, 'next.skp');
    expect(r.state).toBe('ok');
    expect(ended()).toBe('ok');
    const doc = a.doc;
    expect(doc?.name).toBe('next.skp');
    expect(worker).not.toBe(current);
    for (const m of worker.held) worker.onmessage?.({ data: m } as MessageEvent);
    await settle();
    expect(a.doc).toBe(doc);
    expect([a.els.busy.hidden, a.busy, a.parsingSeq]).toEqual([true, false, 0]);
    expect(a.els.notice.hidden).toBe(true);
    expect(document.activeElement).toBe(a.viewer!.canvas);
    expect(uncaught.slice(errs)).toEqual([]);
  });
});
