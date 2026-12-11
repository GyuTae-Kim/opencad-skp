// @vitest-environment jsdom
/**
 * 484차: 다른 파일을 연 뒤 주소 줄에 남은 `?sample`(483차가 `?open=`만 고친 같은 갈래 — 리드 결정 12-11 「같은 꼴 `?sample`도」).
 * `?sample`로 예제를 연 뒤 로컬 파일·다른 주소의 파일을 열면 주소는 여전히 예제를 가리켜, 새로 고치면 지금 보던 파일 대신 예제를 다시 만들어 열었다.
 * 근거: MDN History API `history.replaceState` — 지금 기록 항목의 주소를 지금 상태에 맞게 바꾼다(새 기록 0; 483차가 읽음 — 주소는 지금 상태를 나타냄).
 * 고침: 483차와 같은 한 곳(setDoc)에서, 그 문서가 예제 열기로 연 것이 아니면 주소에서 `sample` 인자도 뺀다(같은 지우기 함수 — 다른 인자·해시는 쓴 글 그대로,
 * 이름은 대소문자를 가리지 않음). 예제를 보는 동안·같은 예제를 다시 열 때·다른 파일 열기가 실패해 예제가 남을 때는 그대로(대조).
 * 실제 앱(openaddr483 틀 — SkpViewerApp.mount + 실제 코어 뷰어, 가짜 WebGL2, 해석 워커는 같은 스레드, 가짜 fetch, 메모리 최근 문서).
 * 새로 고침은 main.ts처럼 parseLaunch(location.search, document.baseURI)로 센다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { parseLaunch, type LaunchRequest } from '../../src/app/launch';
import { RecentStore, type RecentBackend, type RecentEntry } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

// ───────────────────────── 해석 워커를 같은 스레드에서(openaddr483 꼴) ─────────────────────────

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
  openSample(): Promise<void>;
}

/** 예제 바이트(Blob·File 조각으로 — ArrayBuffer 바탕) */
const SAMPLE = sampleSkpBytes() as Uint8Array<ArrayBuffer>;
/** 실제 망 없음: e503.skp만 503, 그 밖은 예제 바이트 */
async function fakeFetch(input: RequestInfo | URL): Promise<Response> {
  const url = String(input);
  const bad = url.endsWith('/e503.skp');
  return { ok: !bad, status: bad ? 503 : 200, url, headers: new Headers(), blob: async () => new Blob([bad ? new Uint8Array(0) : SAMPLE]) } as unknown as Response;
}
/** 메모리 최근 문서 바탕(openaddr483 꼴) */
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
const START = '/opencad-skp/?sample&x=1#v';
const LINK_AND_SAMPLE = '/opencad-skp/?open=/opencad-skp/models/link.skp&sample';

/**
 * [경우, 시작 주소, 시작 뒤 연 문서, 시작 뒤 하는 일, 그 뒤 문서 이름, 그 뒤 주소, 새로 고침이 하는 일(parseLaunch 꼴)]
 * 고치기 전: 다른 파일을 연 경우 모두 주소에 sample이 남아 새로 고침이 예제를 다시 엶
 */
const CASES: [string, string, string, (a: Inner) => Promise<unknown>, string, string, string][] = [
  ['예제를 연 뒤 로컬 파일을 열면 — 주소에서 sample만 빠짐', START, SAMPLE_NAME, (a) => a.openFile(new File([SAMPLE], 'local.skp')), 'local.skp', '/opencad-skp/?x=1#v', 'none'],
  ['예제를 연 뒤 다른 주소의 파일을 열면 — 주소에서 sample만 빠짐', START, SAMPLE_NAME, (a) => a.openUrl(at('other.skp')), 'other.skp', '/opencad-skp/?x=1#v', 'none'],
  ['대문자 ?SAMPLE로 연 뒤 로컬 파일을 열면 — 이름은 대소문자를 가리지 않고 빠짐', '/opencad-skp/?SAMPLE', SAMPLE_NAME, (a) => a.openFile(new File([SAMPLE], 'local.skp')), 'local.skp', '/opencad-skp/', 'none'],
  ['링크와 sample이 함께인 주소로 연 뒤 로컬 파일을 열면 — open·sample 둘 다 빠짐', LINK_AND_SAMPLE, 'link.skp', (a) => a.openFile(new File([SAMPLE], 'local.skp')), 'local.skp', '/opencad-skp/', 'none'],
  ['대조 — 같은 예제를 다시 열면 주소 그대로', START, SAMPLE_NAME, (a) => a.openSample(), SAMPLE_NAME, START, 'sample'],
  ['대조 — 다른 파일 받기가 실패하면(예제 그대로) 주소 그대로', START, SAMPLE_NAME, (a) => a.openUrl(at('e503.skp')), SAMPLE_NAME, START, 'sample'],
];

const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const undo: (() => void)[] = [];
let app: Inner;

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/sample')]) await m;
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
  u.createObjectURL = () => 'blob:r484';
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

describe('484차 다른 파일을 연 뒤의 주소 줄 `?sample`(MDN replaceState — 주소가 지금 문서를 나타냄)', () => {
  it.each(CASES)('%s', async (_case, start, first, act, name, after, reload) => {
    history.replaceState(null, '', start);
    app.closeNotice();
    await app.launch(parseLaunch(location.search, document.baseURI));
    await settle();
    // 시작: 주소가 가리키는 문서가 열림(예제면 주소 그대로)
    expect(app.doc?.name).toBe(first);
    if (first === SAMPLE_NAME) expect(where()).toBe(start);
    const len = history.length;
    await act(app);
    await settle();
    expect([app.doc?.name, where(), parseLaunch(location.search, document.baseURI).kind]).toEqual([name, after, reload]);
    // 기록 항목을 늘리지 않는다(replaceState — 뒤로 가기 차례 그대로)
    expect(history.length).toBe(len);
    expect(uncaught).toEqual([]);
  });
});
