// @vitest-environment jsdom
/**
 * 483차: 다른 파일을 연 뒤 주소 줄에 남은 `?open=`(304차 판단 거리). 링크(`?open=<파일 주소>`)로 연 뒤 로컬 파일·다른 주소의 파일을 열면
 * 주소는 여전히 링크 파일을 가리켜, 새로 고치면 지금 보던 파일 대신 링크 파일을 다시 받아 열었다(그 링크를 북마크하면 다른 파일).
 * 근거: MDN History API `history.replaceState` — 지금 기록 항목의 주소를 지금 상태에 맞게 바꾼다(새 기록 0). STEP 484·DWG 663차가 같은 갈래(지금 도면을 받은
 * 주소일 때만 `?open=`)를 보기 링크에서 맞췄다. 고침: 문서를 바꿀 때(setDoc) 그 문서가 주소의 `?open=` 링크 파일이 아니면 주소에서 `open` 인자만 뺀다
 * (다른 인자·해시는 쓴 글 그대로 — launch의 `?shared` 지우기 꼴). 같은 링크 파일을 다시 열거나, 다른 파일 열기가 실패해 앞 문서가 남으면 그대로(대조).
 * 실제 앱(openlink304 틀 — SkpViewerApp.mount + 실제 코어 뷰어, 가짜 WebGL2, 해석 워커는 같은 스레드, 가짜 fetch, 메모리 최근 문서).
 * 새로 고침은 main.ts처럼 parseLaunch(location.search, document.baseURI)로 센다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { parseLaunch, type LaunchRequest } from '../../src/app/launch';
import { RecentStore, type RecentBackend, type RecentEntry } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

// ───────────────────────── 해석 워커를 같은 스레드에서(openlink304 꼴) ─────────────────────────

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

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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

interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  recent: RecentStore;
  ensureViewer(): Promise<boolean>;
  launch(req: LaunchRequest): Promise<void>;
  closeNotice(): void;
  openFile(file: File): Promise<boolean>;
  openUrl(url: string, given?: string, crossOrigin?: boolean): Promise<void>;
}

/** 예제 바이트(Blob·File 조각으로 — ArrayBuffer 바탕) */
const SAMPLE = sampleSkpBytes() as Uint8Array<ArrayBuffer>;
const fetched: string[] = [];
/** 실제 망 없음: e503.skp만 503, 그 밖은 예제 바이트 */
async function fakeFetch(input: RequestInfo | URL): Promise<Response> {
  const url = String(input);
  fetched.push(url);
  const bad = url.endsWith('/e503.skp');
  return { ok: !bad, status: bad ? 503 : 200, url, headers: new Headers(), blob: async () => new Blob([bad ? new Uint8Array(0) : SAMPLE]) } as unknown as Response;
}
/** 메모리 최근 문서 바탕(openlink304 꼴) */
function memBackend(): RecentBackend {
  const rows = new Map<string, RecentEntry>();
  const bytes = new Map<string, Blob>();
  return {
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

const where = (): string => location.pathname + location.search + location.hash;
const at = (p: string): string => `${location.origin}/opencad-skp/models/${p}`;
const LINK = '/opencad-skp/?open=/opencad-skp/models/link.skp&x=1#v';

/**
 * [경우, 시작 주소, 시작 뒤 하는 일, 그 뒤 문서 이름, 그 뒤 주소, 새로 고침이 하는 일(parseLaunch 꼴)]
 * 고치기 전: 다른 파일을 연 세 경우 모두 주소가 그대로라 새로 고침이 링크(또는 받지 않는 링크의 오류)를 다시 엶
 */
const CASES: [string, string, (a: Inner) => Promise<unknown>, string, string, string][] = [
  ['링크로 연 뒤 로컬 파일을 열면 — 주소에서 open만 빠짐', LINK, (a) => a.openFile(new File([SAMPLE], 'local.skp')), 'local.skp', '/opencad-skp/?x=1#v', 'none'],
  ['링크로 연 뒤 다른 주소의 파일을 열면 — 주소에서 open만 빠짐', LINK, (a) => a.openUrl(at('other.skp')), 'other.skp', '/opencad-skp/?x=1#v', 'none'],
  ['받지 않는 링크(javascript:) 뒤 로컬 파일을 열면 — 주소에서 open이 빠짐', '/opencad-skp/?open=javascript:alert(1)', (a) => a.openFile(new File([SAMPLE], 'local.skp')), 'local.skp', '/opencad-skp/', 'none'],
  ['대조 — 같은 링크 파일을 다시 열면 주소 그대로', LINK, (a) => a.openUrl(at('link.skp')), 'link.skp', LINK, 'url'],
  ['대조 — 다른 파일 받기가 실패하면(앞 문서 그대로) 주소 그대로', LINK, (a) => a.openUrl(at('e503.skp')), 'link.skp', LINK, 'url'],
];

const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const undo: (() => void)[] = [];
let app: Inner;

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
  u.createObjectURL = () => 'blob:r483';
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
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const made = new SkpViewerApp(root);
  made.mount();
  app = made as unknown as Inner;
  app.recent = new RecentStore(memBackend());
  expect(await app.ensureViewer()).toBe(true);
  await until(() => !!app.measureTool, '측정 도구를 만드는 중');
  await settle();
});
afterAll(() => {
  window.removeEventListener('error', onError);
  window.removeEventListener('unhandledrejection', onError);
  app?.measureTool?.dispose();
  app?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
});

describe('483차 다른 파일을 연 뒤의 주소 줄 `?open=`(MDN replaceState — 주소가 지금 문서를 나타냄)', () => {
  it.each(CASES)('%s', async (_case, start, act, name, after, reload) => {
    history.replaceState(null, '', start);
    app.closeNotice();
    await app.launch(parseLaunch(location.search, document.baseURI));
    await settle();
    // 시작: 받는 링크면 그 파일이 열리고 주소는 그대로
    if (start === LINK) expect([app.doc?.name, where()]).toEqual(['link.skp', LINK]);
    const len = history.length;
    await act(app);
    await settle();
    expect([app.doc?.name, where(), parseLaunch(location.search, document.baseURI).kind]).toEqual([name, after, reload]);
    // 기록 항목을 늘리지 않는다(replaceState — 뒤로 가기 차례 그대로)
    expect(history.length).toBe(len);
    expect(uncaught).toEqual([]);
  });
});
