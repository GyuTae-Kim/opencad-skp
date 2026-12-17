// @vitest-environment jsdom
/**
 * 304차: 링크로 여는 길 견딤 감사(NC 290차와 같은 주제) — 사용자는 앱을 링크로 연다: 남이 보낸 ?open=<같은 사이트 모형 주소>,
 * 홈 화면 공유 받기가 만든 ?shared=<id>, ?sample, 언어 쪽 주소(/en/ 등), 그 링크를 손으로 고치거나(오타·대소문자·잘림·깨진 퍼센트)
 * 두 탭·새로 고침·뒤로 가기로 다시 연다. 260차(address260 — 빈 값·다른 출처·javascript:·404·TypeError·남이 만든 이름·1 MiB 물음)에 더해
 * (가) 이상한 인자(대소문자 다른 이름·두 번·open과 shared가 함께·모르는 인자·값의 깨진 퍼센트·아주 긴 값)는 열거나 사전 글로 알리고 — 말없이 아무 일도 안 하지 않고,
 * (나) ?open= 받기가 404·5xx·다른 출처로 넘김(리다이렉트)·HTML·0바이트·도중 끊김이면 까닭 글을 남기며 다른 출처 바이트를 열지 않고,
 *     느리면 덮개·단계 글·「취소」(받기를 끊음)가 있고, 언어 쪽(`<base href="../">` — 앱 뿌리)의 상대 ?open=은 한국어 쪽과 같은 파일을 받으며,
 * (다) ?shared가 없는 id·지워진 기록·이미 쓴 한 번 쓸 자리(두 번째 탭·옛 주소)면 사전 글, (라) ?shared는 이름 대소문자와 상관없이 쓴 뒤 주소에서 지우고,
 * (마) 주소 끝 이름의 경로 글자는 그림 저장 이름에서 걸러지며, (바) 링크로 연 파일·같은 ?shared 두 번이 최근 문서 줄을 늘리지 않는다.
 * (ㄱ) 순수 함수 표(parseLaunch — 경우마다 기대 값)와 소스 글(main.ts가 쪽의 기준 주소를, openUrl 받기가 mode 'same-origin'을 넘긴다).
 * (ㄴ) 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 그리기 문맥만 가짜 WebGL2, 해석 워커는 같은 스레드 — address260 꼴)을 그 주소에 두고
 *     main.ts처럼 launch(parseLaunch(location.search, document.baseURI))를 부른다. 받기는 가짜 fetch(상태·넘김·몸통은 ReadableStream — 느린 몸통·끊김),
 *     최근 문서는 메모리 바탕(RecentStore). 어긴 것 목록 전체를 메시지로 내고, 파일 끝에 주소·전역 가짜를 되돌린다.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { parseLaunch, type LaunchRequest } from '../../src/app/launch';
import { RecentStore, type RecentBackend, type RecentEntry } from '../../src/app/recent';
import { exportFileName } from '../../src/app/exportimage';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

const SRC = resolve(__dirname, '../../src');
const read = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
const REPLACEMENT = String.fromCharCode(0xfffd);

// ───────────────────────── (ㄱ) 순수 함수 표·소스 글 ─────────────────────────

const BASE = 'https://gyutae-kim.github.io/opencad-skp/';
const ROOT = 'https://gyutae-kim.github.io/';
/** 유입 ④-1: http·https 밖 주소의 까닭 글(공용 규칙 scheme — 전에는 「같은 출처(이 사이트)의 주소만 …」) */
const SCHEME = ['http·https 주소의 파일만 열 수 있습니다.'];
/** [경우, 물음, 기준 주소, 기대 값] */
const CASES: [string, string, string, LaunchRequest][] = [
  // (가) 대소문자 다른 이름(손으로 고친 링크·휴대폰 자동 대문자) — 같은 인자로 읽는다
  ['?Open=', '?Open=/m.skp', BASE, { kind: 'url', url: `${ROOT}m.skp`, name: 'm.skp' }],
  ['?OPEN= 상대 주소', '?OPEN=samples/%EC%A7%91.skp', BASE, { kind: 'url', url: `${BASE}samples/%EC%A7%91.skp`, name: '집.skp' }],
  ['?SAMPLE', '?SAMPLE', BASE, { kind: 'sample' }],
  ['?Sample=1', '?Sample=1', BASE, { kind: 'sample' }],
  ['?Shared=', '?Shared=%EC%A7%91.skp%3A120', BASE, { kind: 'shared', key: '집.skp:120' }],
  ['?SHARED= 빈 값', '?SHARED=', BASE, { kind: 'error', message: ['공유 받은 파일을 찾지 못했습니다.'] }],
  ['?OPEN=javascript:', '?OPEN=javascript:alert(1)', BASE, { kind: 'error', message: SCHEME }],
  ['풀어 쓴 이름(op%65n)', '?op%65n=/m.skp', BASE, { kind: 'url', url: `${ROOT}m.skp`, name: 'm.skp' }],
  // (가) 두 번 나온 인자 — 첫 값
  ['?open 두 번', '?open=/a.skp&open=/b.skp', BASE, { kind: 'url', url: `${ROOT}a.skp`, name: 'a.skp' }],
  ['?shared 두 번', '?shared=a.skp%3A1&shared=b.skp%3A2', BASE, { kind: 'shared', key: 'a.skp:1' }],
  // (가) open과 shared가 함께 — open이 앞선다(주소의 ?shared 조각은 launch가 지운다), shared는 sample보다 앞선다
  ['shared + open', '?shared=a.skp%3A1&open=/m.skp', BASE, { kind: 'url', url: `${ROOT}m.skp`, name: 'm.skp' }],
  ['sample + shared', '?sample&shared=a.skp%3A1', BASE, { kind: 'shared', key: 'a.skp:1' }],
  // (가) 모르는 인자(공유 링크에 남이 붙이는 인자)는 보지 않는다
  ['모르는 인자', '?fbclid=x&utm_source=y&theme=dark', BASE, { kind: 'none' }],
  // (가) 값 자체의 깨진 퍼센트(%E0%A4%A): URLSearchParams가 U+FFFD로 풀고, 주소 끝 이름은 풀 수 없어 그대로
  ['?open= 깨진 퍼센트', '?open=%E0%A4%A', BASE, { kind: 'url', url: `${BASE}%EF%BF%BD%A`, name: '%EF%BF%BD%A' }],
  ['?shared= 깨진 퍼센트', '?shared=%E0%A4%A', BASE, { kind: 'shared', key: `${REPLACEMENT}%A` }],
  // (마) 주소 끝 이름의 경로 글자: 풀어 쓴 이름(문서 이름 — 글로만, 그림 저장 이름은 exportFileName이 거른다).
  // 524차: 푼 뒤 마지막 마디(format.ts downloadName — 자동화 API·서버 이름과 한 규칙, openpaths523 524차 ①). 전에는 a/b\c.skp
  ['주소 끝 경로 글자', '?open=/a%252Fb%255Cc.skp', BASE, { kind: 'url', url: `${ROOT}a%2Fb%5Cc.skp`, name: 'c.skp' }],
  // (나) 언어 쪽: 쪽의 기준 주소(언어 쪽 HTML은 <base href="../"> — document.baseURI = 앱 뿌리)로 풀면 한국어 쪽과 같은 파일,
  // 지금 주소(location.href — /en/)로 풀면 /en/ 아래 없는 파일(main.ts는 앞의 것을 넘겨야 한다 — 아래 소스 글)
  ['언어 쪽 — 쪽 기준 주소', '?open=samples/a.skp', BASE, { kind: 'url', url: `${BASE}samples/a.skp`, name: 'a.skp' }],
  ['언어 쪽 — 지금 주소', '?open=samples/a.skp', `${BASE}en/?open=samples/a.skp`, { kind: 'url', url: `${BASE}en/samples/a.skp`, name: 'a.skp' }],
];

describe('304차: 시작 물음 풀기(순수 함수 표)·소스 글', () => {
  it('(가)(마) parseLaunch — 대소문자 다른 이름·두 번·함께·모르는 인자·깨진 퍼센트·경로 글자·언어 쪽 기준 주소, 그림 저장 이름은 경로 글자를 거른다', () => {
    const bad: string[] = [];
    for (const [what, q, base, want] of CASES) {
      const got = parseLaunch(q, base);
      if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what} ${q}: ${JSON.stringify(got)} — 기대 ${JSON.stringify(want)}`);
    }
    // (마) 주소 끝에서 풀어 쓴 이름(경로 글자·아주 긴 이름)도 그림 저장 이름 규칙(282차)을 탄다
    for (const name of ['a/b\\c.skp', `${'긴'.repeat(400)}.skp`]) {
      const file = exportFileName(name, false, false);
      if (/[\\/]/.test(file) || new TextEncoder().encode(file).length > 255) bad.push(`그림 저장 이름 ${name.slice(0, 20)}…: ${file.slice(0, 40)}… — 경로 글자 없이 255바이트 안`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(나) 소스 글: main.ts는 쪽의 기준 주소(document.baseURI)로 풀고, openUrl 받기는 같은 출처만(mode same-origin — 다른 출처로 넘기는 요청을 브라우저가 막음)', () => {
    const bad: string[] = [];
    if (!/parseLaunch\(location\.search, document\.baseURI\)/.test(read('app/main.ts')))
      bad.push('main.ts: parseLaunch의 기준 주소가 document.baseURI가 아님 — 언어 쪽(<base href="../">)의 상대 ?open=이 /en/ 아래를 받는다');
    const app = read('app/app.ts');
    const open = app.slice(app.indexOf('  async openUrl('), app.indexOf('  async openSample('));
    if (!/fetch\(url, \{[^}]*mode: 'same-origin'/.test(open)) bad.push("app.ts openUrl: fetch에 mode: 'same-origin'이 없음 — 같은 출처 검사가 첫 주소에만 걸려 다른 출처로 넘긴 응답을 연다");
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── 해석 워커를 같은 스레드에서(address260 꼴) ─────────────────────────

let current: FakeParseWorker | null = null;
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
  }
  postMessage(data: unknown): void {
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

/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

const norm = (path: string): string => {
  const u = new URL(path, location.origin);
  return u.pathname + u.search + u.hash;
};
const where = (): string => location.pathname + location.search + location.hash;

const uncaught: string[] = [];
const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
beforeAll(() => {
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  window.addEventListener('error', onWinError);
  window.addEventListener('unhandledrejection', onWinRejection);
});
afterAll(() => {
  process.off('unhandledRejection', onRejection);
  process.off('uncaughtException', onException);
  window.removeEventListener('error', onWinError);
  window.removeEventListener('unhandledrejection', onWinRejection);
  history.replaceState(null, '', '/');
});

// ───────────────────────── (ㄴ) 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  recent: RecentStore;
  els: { busy: HTMLElement; busyTitle: HTMLElement; busyStage: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  launch(req: LaunchRequest): Promise<void>;
  closeNotice(): void;
}

const SAMPLE = sampleSkpBytes();
const enc = new TextEncoder();

/** 가짜 fetch가 받은 주소·mode·끊는 신호 */
const fetched: { url: string; mode: RequestMode | undefined; signal: AbortSignal | null }[] = [];
let app: Inner;

const abortError = (): Error => Object.assign(new Error('The operation was aborted.'), { name: 'AbortError' });
/** 다 오는 몸통 */
const whole = (bytes: Uint8Array): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(c) {
      if (bytes.length) c.enqueue(bytes);
      c.close();
    },
  });
/** 한 덩이 뒤 끊기는 몸통(망 끊김) */
const cut = (): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(16));
      c.error(new TypeError('network error'));
    },
  });
/** 한 덩이 뒤 끝나지 않는 몸통(아주 느린 망) */
const stall = (): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(c) {
      c.enqueue(new Uint8Array(16));
    },
  });

/** 몸통을 읽는 가짜 응답: blob()은 몸통을 끝까지 읽고, 받기가 끊기면(signal) 브라우저처럼 AbortError로 거부 */
function reply(body: ReadableStream<Uint8Array>, at: string, signal: AbortSignal | null, status = 200, redirected = false): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    url: at,
    redirected,
    body,
    async blob(): Promise<Blob> {
      if (signal?.aborted) throw abortError();
      const reader = body.getReader();
      const aborted = new Promise<never>((_, fail) => signal?.addEventListener('abort', () => fail(abortError()), { once: true }));
      // 다 받은 뒤의 끊기(덮개 숨김 — 273차)는 아무 일 없음: 거부를 받아 둔다
      aborted.catch(() => undefined);
      const parts: Uint8Array[] = [];
      for (;;) {
        const { done, value } = await Promise.race([reader.read(), aborted]);
        if (done) break;
        parts.push(value);
      }
      return new Blob(parts as BlobPart[]);
    },
  } as unknown as Response;
}

/** 끝 이름으로 갈래(경로 끝): 실제 네트워크 없음 */
async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = String(input);
  const signal = init?.signal ?? null;
  fetched.push({ url, mode: init?.mode, signal });
  const end = url.slice(url.lastIndexOf('/') + 1);
  if (url.length > 100_000) return reply(whole(enc.encode('URI Too Long')), url, signal, 414);
  switch (end) {
    case 'hop.skp':
      // 같은 출처 주소가 다른 출처로 넘김(그 서버는 CORS를 연다 — 브라우저가 따라가 읽을 수 있다).
      // mode 'same-origin'이면 브라우저는 넘기는 요청을 보내기 전에 막는다(Fetch 표준 main fetch — 네트워크 오류 TypeError)
      if (init?.mode === 'same-origin') throw new TypeError('Failed to fetch');
      return reply(whole(SAMPLE), 'https://evil.example/m.skp', signal, 200, true);
    case 'moved.skp':
      // 같은 출처 안 넘김은 그대로 받는다
      return reply(whole(SAMPLE), `${location.origin}/opencad-skp/models/moved-here.skp`, signal, 200, true);
    case 'e503.skp':
      return reply(whole(enc.encode('Service Unavailable')), url, signal, 503);
    case 'page.skp':
      // 없는 주소에 사이트의 404 쪽(HTML)이 200으로 오는 꼴
      return reply(whole(enc.encode('<!DOCTYPE html><html><head><title>Page not found</title></head><body><h1>404</h1></body></html>')), url, signal);
    case 'zero.skp':
      return reply(whole(new Uint8Array(0)), url, signal);
    case 'cut.skp':
      return reply(cut(), url, signal);
    case 'slow.skp':
      return reply(stall(), url, signal);
  }
  return reply(whole(SAMPLE), url, signal);
}

/** 메모리 최근 문서 바탕(서비스 워커가 넣는 꼴 — 줄과 바이트를 따로) */
function memBackend(): RecentBackend & { bytes: Map<string, Blob> } {
  const rows = new Map<string, RecentEntry>();
  const bytes = new Map<string, Blob>();
  return {
    bytes,
    entries: async () => [...rows.values()].map((e) => ({ ...e })),
    put: async (e, d) => {
      rows.set(e.id, { ...e });
      bytes.set(e.id, d instanceof Blob ? d : new Blob([d]));
    },
    touch: async (e) => void rows.set(e.id, { ...e }),
    data: async (id) => bytes.get(id) ?? null,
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

/** 앱을 그 주소에 두고 main.ts처럼 시작 물음을 처리한다(끝날 때까지). 걸린 시간(ms) */
async function launchAt(path: string): Promise<number> {
  history.replaceState(null, '', path);
  app.closeNotice();
  fetched.length = 0;
  const t = performance.now();
  await app.launch(parseLaunch(location.search, document.baseURI));
  const ms = performance.now() - t;
  await settle();
  return ms;
}
const notice = (): { shown: boolean; title: string; text: string } => {
  const n = app.els.notice;
  return { shown: !n.hidden, title: n.querySelector('.notice-text > b')?.textContent ?? '', text: n.querySelector('.notice-text > span')?.textContent ?? '' };
};
/** 여는 중 덮개·해석 표시가 남지 않음 */
const idle = (): boolean => app.els.busy.hidden && !app.busy && app.parsingSeq === 0;
/** 견줌: 다르면 어긴 것 목록에 */
function same(bad: string[], what: string, got: unknown, want: unknown): void {
  if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)?.slice(0, 300)} — 기대 ${JSON.stringify(want)?.slice(0, 300)}`);
}

const undo: (() => void)[] = [];

describe('304차: 실제 앱 — 링크로 열기', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview')]) await m;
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
    vi.stubGlobal('fetch', fakeFetch);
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
    u.createObjectURL = () => 'blob:r304';
    u.revokeObjectURL = () => {};
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const made = new SkpViewerApp(root);
    made.mount();
    app = made as unknown as Inner;
    expect(await app.ensureViewer()).toBe(true);
    await until(() => !!app.measureTool, '측정 도구를 만드는 중');
    await settle();
  });
  afterAll(() => {
    app?.measureTool?.dispose();
    app?.viewer?.dispose();
    document.body.innerHTML = '';
    document.querySelectorAll('base').forEach((b) => b.remove());
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('(나) ?open= 받기: 다른 출처로 넘김은 열지 않고, 같은 출처 안 넘김은 열며, 503·HTML·0바이트·도중 끊김·아주 긴 주소는 까닭 글을 남기고 덮개를 닫는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    await launchAt('/opencad-skp/?open=/opencad-skp/models/first.skp');
    same(bad, '처음 링크 열기', app.doc?.name, 'first.skp');
    const GOT = (n: string): string => `"${n}" 파일을 받지 못했습니다`;
    const OPEN = (n: string): string => `"${n}" 파일을 열지 못했습니다`;
    const NOT_SKP = 'SketchUp 파일이 아닙니다';
    const cases: [string, string, string, RegExp][] = [
      ['다른 출처로 넘김', 'hop.skp', GOT('hop.skp'), /./],
      ['503', 'e503.skp', GOT('e503.skp'), /^HTTP 503$/],
      ['HTML 200(사이트 404 쪽)', 'page.skp', OPEN('page.skp'), new RegExp(NOT_SKP)],
      // 311차: 0바이트는 다른 형식이 아니라 비어 있다고(빈 상태 견딤 감사 — 해석기 까닭 글, 제목은 그대로 「열지 못했습니다」)
      ['0바이트', 'zero.skp', OPEN('zero.skp'), /^파일이 비어 있습니다\(0바이트\)\. /],
      ['도중 끊김', 'cut.skp', GOT('cut.skp'), /^network error$/],
    ];
    for (const [what, file, title, text] of cases) {
      const prev = app.doc;
      await launchAt(`/opencad-skp/?open=/opencad-skp/models/${file}`);
      const n = notice();
      if (!n.shown || n.title !== title || !text.test(n.text)) bad.push(`${what}: 알림 ${JSON.stringify(n)} — 기대 「${title}」·${text}`);
      if (app.doc !== prev) bad.push(`${what}: 문서가 ${app.doc?.name}(으)로 바뀜 — 앞 문서 그대로여야 함`);
      if (!idle()) bad.push(`${what}: 여는 중 덮개·해석 표시가 남음`);
      if (fetched.some((f) => f.mode !== 'same-origin')) bad.push(`${what}: 받기 mode ${fetched.map((f) => f.mode)} — same-origin이어야 함`);
    }
    // 같은 출처 안 넘김: 연다(이름은 링크 주소 끝)
    await launchAt('/opencad-skp/?open=/opencad-skp/models/moved.skp');
    same(bad, '같은 출처 안 넘김 — 엶', [app.doc?.name, notice().shown, idle()], ['moved.skp', false, true]);
    // 아주 긴 주소(경로 256 KiB — 서버 414): 멈추지 않고 까닭 글
    const long = 'y'.repeat(1 << 18);
    const ms = await launchAt(`/opencad-skp/?open=/opencad-skp/${long}.skp`);
    const n = notice();
    if (!(ms < 5_000) || !n.shown || n.title !== GOT(`${long}.skp`) || n.text !== 'HTTP 414' || !idle()) bad.push(`아주 긴 주소: ${Math.round(ms)} ms·알림 ${n.shown}·${n.title.length}자 제목·${n.text}`);
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(나) 느린 받기: 덮개·단계 글(파일 받는 중)·「취소」가 있고, 「취소」는 받기를 끊고 알림 없이 앞 문서로 돌아간다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    await launchAt('/opencad-skp/?open=/opencad-skp/models/before-slow.skp');
    const prev = app.doc;
    history.replaceState(null, '', '/opencad-skp/?open=/opencad-skp/models/slow.skp');
    app.closeNotice();
    fetched.length = 0;
    let ended = false;
    const opening = app.launch(parseLaunch(location.search, document.baseURI)).then(() => void (ended = true));
    await until(() => !app.els.busy.hidden && fetched.length === 1, '느린 주소를 받는 중');
    await settle();
    const cancel = app.els.busy.querySelector<HTMLButtonElement>('.mini-btn');
    // 353차: 받는 동안은 길이를 모르는 단계 — 정해진 % 없이 단계 글만(진행 막대 aria-valuenow 없음, progress353)
    same(bad, '받는 중 덮개', [app.els.busyTitle.textContent, /^파일 받는 중$/.test(app.els.busyStage.textContent ?? ''), !!cancel && !cancel.hidden, ended], ['slow.skp 여는 중…', true, true, false]);
    cancel?.click();
    await opening;
    await settle();
    same(bad, '「취소」 뒤', [fetched[0]?.signal?.aborted, idle(), notice().shown, app.doc === prev], [true, true, false, true]);
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(가)(나)(라) 대소문자 다른 이름(?Open=·?SAMPLE·?Shared=)은 같은 인자로 읽고 ?Shared는 주소에서 지우며, 언어 쪽(<base href="../">)의 상대 ?open=은 앱 뿌리의 파일을 받는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    await launchAt('/opencad-skp/?Open=/opencad-skp/models/upper.skp#v');
    same(bad, '?Open=', [fetched.map((f) => f.url), app.doc?.name, notice().shown, where()], [[`${location.origin}/opencad-skp/models/upper.skp`], 'upper.skp', false, norm('/opencad-skp/?Open=/opencad-skp/models/upper.skp#v')]);
    await launchAt('/opencad-skp/?SAMPLE');
    same(bad, '?SAMPLE', [app.doc?.name, notice().shown], [SAMPLE_NAME, false]);
    const prev = app.doc;
    await launchAt('/opencad-skp/?q=1&Shared=nope.skp%3A1#h');
    same(bad, '?Shared= 알림·주소', [notice(), where(), app.doc === prev], [
      { shown: true, title: '"nope.skp" 파일을 찾지 못했습니다', text: '이 브라우저에 저장해 둔 사본이 지워졌습니다. 파일을 다시 골라 여세요.' },
      norm('/opencad-skp/?q=1#h'),
      true,
    ]);
    // 언어 쪽 HTML은 <base href="../">를 품는다(dist/en/index.html — 쪽의 상대 주소는 앱 뿌리 기준)
    const base = document.head.appendChild(document.createElement('base'));
    base.setAttribute('href', '../');
    try {
      await launchAt('/opencad-skp/en/?open=models/lang.skp');
      same(bad, '언어 쪽 상대 ?open=', [document.baseURI, fetched.map((f) => f.url), app.doc?.name], [`${location.origin}/opencad-skp/`, [`${location.origin}/opencad-skp/models/lang.skp`], 'lang.skp']);
    } finally {
      base.remove();
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(다)(라)(바) ?shared: 한 번 쓸 자리는 두 번째(다른 탭·옛 주소)에 사전 글, 지워진 기록·아주 긴 열쇠도 사전 글, 같은 ?shared·같은 ?open= 두 번은 최근 문서 줄을 늘리지 않는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const mem = memBackend();
    const saved = app.recent;
    app.recent = new RecentStore(mem);
    try {
      const sample = new Blob([SAMPLE as BlobPart]);
      const slot = `shared:${Date.now()}:big.skp`;
      mem.bytes.set(slot, sample);
      await mem.put({ id: `kept.skp:${sample.size}`, name: 'kept.skp', size: sample.size, time: Date.now() - 60_000 }, sample);
      await mem.put({ id: 'gone.skp:5', name: 'gone.skp', size: 5, time: Date.now() - 120_000 }, new Blob([new Uint8Array(5)]));
      mem.bytes.delete('gone.skp:5');
      const q = `?shared=${encodeURIComponent(slot)}`;
      await launchAt(`/opencad-skp/${q}`);
      same(bad, '한 번 쓸 자리 첫 열기', [app.doc?.name, notice().shown, where(), mem.bytes.has(slot)], ['big.skp', false, '/opencad-skp/', false]);
      const big = app.doc;
      // 둘째 탭(같은 주소)·지우기 전 주소를 다시 엶: 이미 쓴 자리
      await launchAt(`/opencad-skp/${q}`);
      same(bad, '이미 쓴 한 번 쓸 자리', [notice(), where(), app.doc === big], [
        { shown: true, title: '"big.skp" 파일을 찾지 못했습니다', text: '공유 받은 사본이 지워졌습니다. 다시 공유하거나 "열기"로 골라 주세요.' },
        '/opencad-skp/',
        true,
      ]);
      // 지워진 기록(줄은 있고 바이트 없음)
      await launchAt('/opencad-skp/?shared=gone.skp%3A5');
      same(bad, '지워진 기록', [notice().title, notice().text, where()], ['"gone.skp" 파일을 찾지 못했습니다', '이 브라우저에 저장해 둔 사본이 지워졌습니다. 파일을 다시 골라 여세요.', '/opencad-skp/']);
      // 아주 긴 열쇠(256 KiB): 멈추지 않고 사전 글
      const ms = await launchAt(`/opencad-skp/?shared=${'k'.repeat(1 << 18)}`);
      const n = notice();
      if (!(ms < 5_000) || !n.shown || !n.title.endsWith('" 파일을 찾지 못했습니다') || where() !== '/opencad-skp/' || !idle()) bad.push(`아주 긴 열쇠: ${Math.round(ms)} ms·알림 ${n.shown}·주소 ${where().slice(0, 40)}`);
      // 같은 ?shared=<최근 문서 id> 두 번·같은 ?open= 두 번: 최근 문서 줄 수가 늘지 않음 — 485차: 링크로 연 파일은 한 줄로 넣는다
      // (SketchUp 처음 화면 최근 목록 — 어디서 온 파일이든 연 파일; 같은 링크 두 번은 같은 id라 한 줄 — tests/app/urlopen485.test.ts)
      const rows = async (): Promise<string[]> => (await mem.entries()).map((e) => e.id).sort();
      const before = await rows();
      for (let i = 0; i < 2; i++) {
        await launchAt(`/opencad-skp/?shared=${encodeURIComponent(`kept.skp:${sample.size}`)}`);
        same(bad, `최근 문서 id ${i + 1}번째`, [app.doc?.name, notice().shown], ['kept.skp', false]);
      }
      for (let i = 0; i < 2; i++) await launchAt('/opencad-skp/?open=/opencad-skp/models/linked.skp');
      same(bad, '(바) 최근 문서 줄', await rows(), [...before, `linked.skp:${sample.size}`].sort());
      same(bad, '마지막 링크 열기', app.doc?.name, 'linked.skp');
    } finally {
      app.recent = saved;
    }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외·약속 거부').toEqual([]);
  });
});
