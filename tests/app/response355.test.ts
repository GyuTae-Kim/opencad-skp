// @vitest-environment jsdom
/**
 * 355차 (A): 주소로 열기 응답 처리 감사(NC 341·STEP 352·DWG 463차와 같은 주제 — 공통 기준 (A)).
 * 받는 길: ?open=(launch.ts parseLaunch → app.openUrl(주소, 주소 끝 이름)) · 자동화 API(main.ts window.opencadApp.openUrl — 이름 없이도) ·
 * 받지 못한 알림의 다시 시도(같은 주소·이름). 공유 받은 파일·최근 문서는 이 브라우저 저장소(받기 아님), 예제·조각 받기는 앱 자원 — 셈 밖.
 * 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 그리기 문맥만 가짜 WebGL2, 해석 워커는 같은 스레드 — openlink304 꼴)에
 * 가짜 fetch가 돌려주는 진짜 Response(갈래마다 시험 안 글·바이트 — 파일 픽스처 0)를 넣고 문서 이름·창 제목·여는 중 덮개 제목·알림·진행 값·해석 요청을 본다.
 * ① 이름: 서버 이름(Content-Disposition filename*=UTF-8''… > filename — 머리 값은 바이트를 latin1 글자로 준 것이라 날 UTF-8은 다시 푼다) > 준 이름 > 주소 끝(%풀기).
 *    마지막 마디만·제어 글자 걷음, 끝이 비면 model.skp, 확장자 없음은 그대로(해석은 확장자를 보지 않는다), 같은 출처 안 넘김은 링크 주소 끝(304차 판단),
 *    UTF-8로 풀리지 않는 filename*는 읽지 않는다(506차 — STEP 352차 꼴: filename, 그것도 없으면 주소 끝), 따옴표 안 이름은 `;`·`\\"`까지 통째로
 * ② 웹 페이지(content-type HTML — 로그인·오류 쪽)는 해석 전에 「받지 못했습니다」·HTTP n text/html, content-type 없는 HTML 몸은 해석기 머리 표지 검사(「SketchUp 파일이 아닙니다」 — 304차 그대로)
 * ③ 받기 진행은 모름 꼴(353차) — gzip 머리와 짧은 Content-Length에도 aria-valuenow 없음, 끊긴 몸은 「받지 못했습니다」
 * ④ 200 아닌 2xx(204·205·206)·304는 「HTTP n」(다 받은 파일이 아니다), 빈 200은 해석기 「파일이 비어 있습니다(0바이트)」(311차), 201·203은 연다
 * ⑤ 다른 출처로 넘김(mode same-origin — 브라우저가 TypeError)은 「받지 못했습니다」와 브라우저 글(앞 차수 판단 그대로)·404는 HTTP 404
 * 어긴 것 목록 전체를 메시지로 낸다. 파일 끝에 주소·전역 가짜를 되돌린다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { parseLaunch, type LaunchRequest } from '../../src/app/launch';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

// ───────────────────────── 해석 워커를 같은 스레드에서(openlink304 꼴) ─────────────────────────

let current: FakeParseWorker | null = null;
/** 해석 요청(type open) 수 — 웹 페이지·200 아닌 2xx는 해석기로 가지 않아야 한다 */
let parses = 0;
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
    if ((data as { type?: string } | null)?.type === 'open') parses++;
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

const uncaught: string[] = [];
const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);

// ───────────────────────── 실제 앱·진짜 Response ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  els: { busy: HTMLElement; busyTitle: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  launch(req: LaunchRequest): Promise<void>;
  openUrl(url: string, name?: string): Promise<void>;
  closeNotice(): void;
}

const SAMPLE = sampleSkpBytes();
const enc = new TextEncoder();
/** 머리 값은 브라우저가 바이트를 latin1 글자로 준다 — 날 UTF-8 이름을 그 꼴로(Headers는 0xFF 넘는 글자를 받지 않는다) */
const latin1 = (s: string): string => String.fromCharCode(...enc.encode(s));
const CTRL = String.fromCharCode(1);
const bytes = (u: Uint8Array): BodyInit => u as unknown as BodyInit;
/**
 * 진짜 Response — 몸만 이 창(jsdom)의 Blob으로 다시 담는다(Node Blob은 다른 영역이라 해석기의 `instanceof Blob`이 모른다 — 브라우저는 같은 창의 Blob).
 * 몸 읽기 실패(끊긴 몸)는 그대로 거부, 머리·상태·ok는 진짜 그대로. at: 넘긴 뒤 최종 주소(같은 출처 안 넘김)
 */
function real(body: BodyInit | null, init: ResponseInit = {}, at?: string): Response {
  const r = new Response(body, init);
  const blob = r.blob.bind(r);
  Object.defineProperty(r, 'blob', { value: async () => new Blob([await (await blob()).arrayBuffer()]) });
  if (at) Object.defineProperty(r, 'url', { value: at });
  return r;
}
const HTML = enc.encode('<!DOCTYPE html><html><head><title>Sign in</title></head><body><form></form></body></html>');
/** 한 덩이 뒤 끊기는 몸(망 끊김) */
const cut = (): ReadableStream<Uint8Array> =>
  new ReadableStream({
    start(c) {
      c.enqueue(SAMPLE.slice(0, 16));
      c.error(new TypeError('network error'));
    },
  });

/** 가짜 fetch가 받은 주소·mode와 그때의 여는 중 덮개(제목·진행 막대 aria-valuenow) */
const fetched: { url: string; mode: RequestMode | undefined; title: string; now: string | null }[] = [];
let reply: (init?: RequestInit) => Response = () => real(bytes(SAMPLE));
let app: Inner;
async function fakeFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const bar = app.els.busy.querySelector('[role="progressbar"]');
  fetched.push({ url: String(input), mode: init?.mode, title: app.els.busyTitle.textContent ?? '', now: bar?.getAttribute('aria-valuenow') ?? null });
  return reply(init);
}

/** 앱을 그 주소에 두고 main.ts처럼 시작 물음을 처리한다 */
async function launchAt(path: string): Promise<void> {
  history.replaceState(null, '', `/opencad-skp/?open=${path}`);
  await app.launch(parseLaunch(location.search, document.baseURI));
  history.replaceState(null, '', '/opencad-skp/');
}

interface Got {
  /** 새로 연 문서 이름(앞 문서 그대로면 null) */
  doc: string | null;
  docTitle: boolean;
  busy: string;
  now: string | null;
  notice: string;
  text: string;
  parsed: boolean;
}
interface Case {
  branch: string;
  what: string;
  reply: (init?: RequestInit) => Response;
  open: () => Promise<void>;
  want: Partial<Omit<Got, 'text'>> & { text?: RegExp };
}
const GOT = (n: string): string => `"${n}" 파일을 받지 못했습니다`;
const OPEN = (n: string): string => `"${n}" 파일을 열지 못했습니다`;
const api = (path: string, name?: string) => (): Promise<void> => app.openUrl(path, name);
const link = (path: string) => (): Promise<void> => launchAt(path);
const ok = (headers: Record<string, string> = {}) => (): Response => real(bytes(SAMPLE), { headers });

async function run(c: Case, bad: string[]): Promise<void> {
  app.closeNotice();
  fetched.length = 0;
  reply = c.reply;
  const before = app.doc;
  const p0 = parses;
  await c.open();
  await settle();
  const n = app.els.notice;
  const doc = app.doc !== before ? (app.doc?.name ?? null) : null;
  const got: Got = {
    doc,
    docTitle: doc === null || document.title.startsWith(`${doc} - `),
    busy: fetched[0]?.title ?? '',
    now: fetched[0]?.now ?? null,
    notice: n.hidden ? '' : (n.querySelector('.notice-text > b')?.textContent ?? ''),
    text: n.hidden ? '' : (n.querySelector('.notice-text > span')?.textContent ?? ''),
    parsed: parses > p0,
  };
  const tag = `${c.branch} ${c.what}`;
  for (const [k, w] of Object.entries(c.want)) {
    const g = got[k as keyof Got];
    const pass = w instanceof RegExp ? w.test(String(g)) : g === w;
    if (!pass) bad.push(`${tag}: ${k} ${JSON.stringify(g)} — 기대 ${w instanceof RegExp ? String(w) : JSON.stringify(w)}`);
  }
  if (!got.docTitle) bad.push(`${tag}: 창 제목 「${document.title}」 — 문서 이름 「${doc}」로 시작해야`);
  if (!(app.els.busy.hidden && !app.busy && app.parsingSeq === 0)) bad.push(`${tag}: 여는 중 덮개·해석 표시가 남음`);
  if (fetched.length !== 1 || fetched[0]!.mode !== 'same-origin') bad.push(`${tag}: 받기 ${fetched.length}번·mode ${fetched[0]?.mode} — 한 번·same-origin이어야`);
}

const undo: (() => void)[] = [];

beforeAll(async () => {
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  window.addEventListener('error', onWinError);
  window.addEventListener('unhandledrejection', onWinRejection);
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
      return new Promise((done, fail) => {
        const fr = new FileReader();
        fr.onload = () => done(fr.result as ArrayBuffer);
        fr.onerror = () => fail(fr.error);
        fr.readAsArrayBuffer(this);
      });
    };
    undo.push(() => Reflect.deleteProperty(Blob.prototype, 'arrayBuffer'));
  }
  const u = URL as unknown as Record<string, unknown>;
  const urls = [u.createObjectURL, u.revokeObjectURL];
  u.createObjectURL = () => 'blob:r355';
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
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  process.off('unhandledRejection', onRejection);
  process.off('uncaughtException', onException);
  window.removeEventListener('error', onWinError);
  window.removeEventListener('unhandledrejection', onWinRejection);
});

const HAN = '%ED%95%9C%EA%B8%80%20%EC%A7%91.skp';
const NAMES: Case[] = [
  { branch: '①', what: 'API 이름 없이 — %인코딩 경로', reply: ok(), open: api(`/opencad-skp/models/${HAN}`), want: { doc: '한글 집.skp', busy: '한글 집.skp 여는 중…', notice: '' } },
  { branch: '①', what: '?open= — %인코딩 경로', reply: ok(), open: link(`/opencad-skp/models/${HAN}`), want: { doc: '한글 집.skp', busy: '한글 집.skp 여는 중…', notice: '' } },
  { branch: '①', what: 'API — %25 꼴 경로(풀면 글자 그대로 %)', reply: ok(), open: api('/opencad-skp/m%25E0%25A4%25A.skp'), want: { doc: 'm%E0%A4%A.skp' } },
  { branch: '①', what: 'API — 풀 수 없는 경로는 그대로', reply: ok(), open: api('/opencad-skp/bad%E0%A4%A.skp'), want: { doc: 'bad%E0%A4%A.skp' } },
  { branch: '①', what: "Content-Disposition filename*=UTF-8''", reply: ok({ 'content-disposition': "attachment; filename*=UTF-8''%ED%95%9C%EA%B8%80.skp" }), open: api('/opencad-skp/dl/1'), want: { doc: '한글.skp' } },
  { branch: '①', what: 'Content-Disposition 날 UTF-8 filename(latin1 꼴 머리)', reply: ok({ 'content-disposition': `attachment; filename="${latin1('도면 2.skp')}"` }), open: link('/opencad-skp/dl/2'), want: { doc: '도면 2.skp' } },
  { branch: '①', what: 'filename*가 filename보다 앞', reply: ok({ 'content-disposition': "attachment; filename=\"fallback.skp\"; filename*=utf-8''%EC%A7%91.skp" }), open: api('/opencad-skp/dl/3'), want: { doc: '집.skp' } },
  { branch: '①', what: '경로 나눔·제어 글자가 든 filename은 마지막 마디·제어 글자 걷음', reply: ok({ 'content-disposition': `attachment; filename="..\\\\x/b${CTRL}c.skp"` }), open: api('/opencad-skp/dl/4'), want: { doc: 'bc.skp' } },
  { branch: '①', what: '서버 이름이 API가 준 이름보다 앞', reply: ok({ 'content-disposition': 'attachment; filename="server.skp"' }), open: api('/opencad-skp/dl/5', 'given.skp'), want: { doc: 'server.skp' } },
  { branch: '①', what: '서버 이름이 없으면 준 이름', reply: ok(), open: api('/opencad-skp/dl/6', 'given.skp'), want: { doc: 'given.skp' } },
  { branch: '①', what: 'UTF-8로 풀리지 않는 filename*는 읽지 않음(주소 끝)', reply: ok({ 'content-disposition': "attachment; filename*=iso-8859-1''caf%E9.skp" }), open: api('/opencad-skp/dl/k.skp'), want: { doc: 'k.skp' } },
  // 506차: STEP 352차·NC 341차와 같은 꼴 — 전에는 따옴표 안 `;`에서 이름이 잘리고, 깨진 filename*가 %꼴 그대로 문서 이름이 됐다
  { branch: '①', what: '따옴표 안 ;이 든 filename은 통째로', reply: ok({ 'content-disposition': 'attachment; filename="A동;1층.skp"'.replace(/[^\x00-\x7f]+/g, latin1) }), open: api('/opencad-skp/dl/6'), want: { doc: 'A동;1층.skp' } },
  { branch: '①', what: '따옴표 안 \\"(이스케이프한 따옴표)는 따옴표로', reply: ok({ 'content-disposition': 'attachment; filename="12\\" door.skp"; size=9' }), open: api('/opencad-skp/dl/7'), want: { doc: '12" door.skp' } },
  { branch: '①', what: '깨진 filename*는 filename으로', reply: ok({ 'content-disposition': "attachment; filename*=UTF-8''%ED%95%zz.skp; filename=\"plain.skp\"" }), open: api('/opencad-skp/dl/8'), want: { doc: 'plain.skp' } },
  { branch: '①', what: '끝이 빈 경로는 model.skp', reply: ok(), open: api('/opencad-skp/dl/'), want: { doc: 'model.skp' } },
  { branch: '①', what: '확장자 없음은 그대로', reply: ok(), open: api('/opencad-skp/dl/house'), want: { doc: 'house' } },
  {
    branch: '①',
    what: '같은 출처 안 넘김은 링크 주소 끝(304차)',
    reply: () => real(bytes(SAMPLE), {}, `${location.origin}/opencad-skp/models/new.skp`),
    open: link('/opencad-skp/models/old.skp'),
    want: { doc: 'old.skp' },
  },
];
const RESPONSES: Case[] = [
  { branch: '②', what: 'content-type text/html(로그인 쪽)', reply: () => real(bytes(HTML), { headers: { 'content-type': 'text/html' } }), open: link('/opencad-skp/models/page.skp'), want: { doc: null, notice: GOT('page.skp'), text: /^HTTP 200 text\/html$/, parsed: false } },
  { branch: '②', what: 'text/html; charset', reply: () => real(bytes(HTML), { headers: { 'content-type': 'text/html; charset=utf-8' } }), open: api('/opencad-skp/login.skp'), want: { doc: null, notice: GOT('login.skp'), text: /^HTTP 200 text\/html$/, parsed: false } },
  { branch: '②', what: 'content-type 없는 HTML 몸 — 해석기 머리 표지', reply: () => real(bytes(HTML)), open: api('/opencad-skp/plain.skp'), want: { doc: null, notice: OPEN('plain.skp'), text: /SketchUp 파일이 아닙니다/, parsed: true } },
  { branch: '③', what: 'gzip 머리와 짧은 Content-Length — 받는 동안 모름 꼴', reply: ok({ 'content-encoding': 'gzip', 'content-length': '10' }), open: api('/opencad-skp/gz.skp'), want: { doc: 'gz.skp', now: null, notice: '' } },
  { branch: '③', what: '끊긴 몸', reply: () => real(cut()), open: api('/opencad-skp/cut.skp'), want: { doc: null, notice: GOT('cut.skp'), text: /./, parsed: false } },
  { branch: '④', what: '204 빈 몸', reply: () => real(null, { status: 204 }), open: api('/opencad-skp/s204.skp'), want: { doc: null, notice: GOT('s204.skp'), text: /^HTTP 204$/, parsed: false } },
  { branch: '④', what: '205', reply: () => real(null, { status: 205 }), open: api('/opencad-skp/s205.skp'), want: { doc: null, notice: GOT('s205.skp'), text: /^HTTP 205$/, parsed: false } },
  {
    branch: '④',
    what: '206 부분 몸',
    reply: () => real(bytes(SAMPLE.slice(0, SAMPLE.length >> 1)), { status: 206, headers: { 'content-range': `bytes 0-${(SAMPLE.length >> 1) - 1}/${SAMPLE.length}` } }),
    open: link('/opencad-skp/models/part.skp'),
    want: { doc: null, notice: GOT('part.skp'), text: /^HTTP 206$/, parsed: false },
  },
  { branch: '④', what: '빈 200 — 해석기 0바이트 안내', reply: () => real(bytes(new Uint8Array(0))), open: api('/opencad-skp/zero.skp'), want: { doc: null, notice: OPEN('zero.skp'), text: /^파일이 비어 있습니다\(0바이트\)\. /, parsed: true } },
  { branch: '④', what: '304', reply: () => real(null, { status: 304 }), open: api('/opencad-skp/s304.skp'), want: { doc: null, notice: GOT('s304.skp'), text: /^HTTP 304$/, parsed: false } },
  { branch: '④', what: '201은 연다', reply: () => real(bytes(SAMPLE), { status: 201 }), open: api('/opencad-skp/s201.skp'), want: { doc: 's201.skp', notice: '' } },
  { branch: '④', what: '203은 연다', reply: () => real(bytes(SAMPLE), { status: 203 }), open: api('/opencad-skp/s203.skp'), want: { doc: 's203.skp', notice: '' } },
  {
    branch: '⑤',
    what: '다른 출처로 넘김(mode same-origin — 브라우저 TypeError)',
    reply: (init) => {
      if (init?.mode === 'same-origin') throw new TypeError('Failed to fetch');
      return real(bytes(SAMPLE));
    },
    open: link('/opencad-skp/models/hop.skp'),
    want: { doc: null, notice: GOT('hop.skp'), text: /^Failed to fetch$/, parsed: false },
  },
  { branch: '⑤', what: '404', reply: () => real(bytes(enc.encode('Not Found')), { status: 404 }), open: api('/opencad-skp/missing.skp'), want: { doc: null, notice: GOT('missing.skp'), text: /^HTTP 404$/, parsed: false } },
];

describe('355차 (A) 주소로 열기 응답 — 실제 앱·진짜 Response', () => {
  it('① 받은 파일 이름: 서버 이름(filename* > filename, latin1 꼴 머리 다시 풀기·마지막 마디·제어 글자 걷음) > 준 이름 > 주소 끝 %풀기 — 문서 이름·창 제목·여는 중 덮개', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    for (const c of NAMES) await run(c, bad);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('②~⑤ 응답 꼴: 웹 페이지·200 아닌 2xx·304는 해석 전에 「받지 못했습니다」, 끊긴 몸·다른 출처 넘김도 — 앞 문서 그대로·덮개 닫힘·받는 동안 모름 꼴', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    for (const c of RESPONSES) await run(c, bad);
    expect(bad, `어긴 것 ${bad.length}:\n${bad.join('\n')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외·약속 거부').toEqual([]);
  });
});
