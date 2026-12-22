// @vitest-environment jsdom
/**
 * 523차: 같은 파일을 여는 여러 길이 같은 결과를 내는지 — 실제 앱 입구(src/app/main.ts — 다른 웹페이지 안 틀로 불러 site-kit acceptEmbeddedFiles가 창 message를 듣게, embed305 꼴)로
 * 같은 SKP 바이트를 다섯 길로 연다: 파일 고르기(숨은 파일 칸 change) · 끌어 놓기(창 drop) · 최근 문서 줄 누름 · 공유용 HTML(앱이 내려받게 한 HTML을 풀어 받는 쪽
 * 공용 모듈과 같은 File·같은 글(opencad:open)로 넘김) · 주소로 열기(시작 주소 ?open= — main.ts처럼 parseLaunch → launch).
 * 길마다 문서 이름 · 창 제목 · 장면(이름·처음 장면) · 재질 · 태그 · 처음 카메라 · 단위 · 알림을 적어 파일 고르기와 견준다(이름은 한글·빈칸·「#」·%, 확장자 없음, 대문자 확장자).
 * 해석 워커는 같은 스레드(openlink304 꼴), 가짜 WebGL2, 받기는 가짜 fetch, 최근 문서는 메모리 바탕. 파일 끝에 바꾼 전역·앱을 되돌린다(공용 규칙 18·19번).
 * 524차: ① 주소 끝 이름을 세 길(시작 주소 ?open=·처음 화면 「주소로 열기」·자동화 API openUrl)로 열어 문서 이름·창 제목·그림 저장·공유용 HTML 이름을 견준다(경로 글자·제어 글자·앞뒤 빈칸),
 * ② 두 길을 더한다 — 홈 화면 앱 공유 받기(tools/sw-template.js 서비스 워커가 가짜 IndexedDB에 넣고 보낸 ?shared=, 60 MB 넘는 한 번 쓸 자리 길도)·설치 앱 파일 열기(main.ts launchQueue 소비자).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fillTemplate } from 'opencad-site-kit/pwa/sw-plugin';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { parseLaunch, type LaunchRequest } from '../../src/app/launch';
import { RECENT_STORE, RecentStore, idbBackend, type RecentBackend, type RecentEntry } from '../../src/app/recent';
import type { SkpDoc } from '../../src/app/doc';

const SAMPLE = sampleSkpBytes() as Uint8Array<ArrayBuffer>;

// ───────────────────────── 해석 워커를 같은 스레드에서(openlink304 꼴) ─────────────────────────

let current: FakeParseWorker | null = null;
/**
 * 527차: 크기만 크게 보이게 한 파일(size 칸만 바꿈 — 실제로 큰 메모리를 잡지 않음) → 같은 바이트의 제 크기 파일. 해석 워커에는 제 크기 파일을 넘긴다
 * (워커는 크기로 읽을 자리를 정한다 — 이 묶음이 세는 것은 화면이 워커에 넘기기 전에 크기로 거절하는지)
 */
const realOf = new WeakMap<Blob, Blob>();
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
    const req = data as { file?: Blob } | null;
    const real = req?.file && realOf.get(req.file);
    const msg = real ? { ...req, file: real } : data;
    setTimeout(() => void scope.onmessage?.({ data: msg } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

// ───────────────────────── 기다리기(공용 규칙 13번) ─────────────────────────

/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초 */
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
/** 조건이 설 때까지(마감 5초). 서지 않으면 false */
async function until(ok: () => boolean): Promise<boolean> {
  try {
    await vi.waitFor(
      () => {
        if (!ok()) throw new Error('아직');
      },
      { timeout: 5_000, interval: 5 },
    );
    return true;
  } catch {
    return false;
  }
}

// ───────────────────────── 전역 바꾸기·되돌리기 ─────────────────────────

const undo: (() => void)[] = [];
function swap(target: object, key: string, desc: PropertyDescriptor): () => void {
  const before = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, ...desc });
  const back = (): void => {
    if (before) Object.defineProperty(target, key, before);
    else Reflect.deleteProperty(target, key);
  };
  undo.push(back);
  return back;
}

/** 부모에게 간 답(site-kit이 parent.postMessage로 보냄 — vitest jsdom에서 parent는 이 창) */
const sent: Record<string, unknown>[] = [];
const replies = (id: string): string[] => sent.filter((m) => m.id === id).map((m) => `${String(m.type)}${m.code ? `:${String(m.code)}` : ''}`);

/** 가로챈 내려받기(공유용 HTML) */
const saved: [string, Blob][] = [];
const blobs = new Map<string, Blob>();
let blobSeq = 0;
/** 받은 주소 */
const fetched: string[] = [];
async function fakeFetch(input: RequestInfo | URL): Promise<Response> {
  const url = String(input);
  fetched.push(url);
  return { ok: true, status: 200, url, headers: new Headers(), blob: async () => new Blob([SAMPLE]) } as unknown as Response;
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

const uncaught: string[] = [];

// ───────────────────────── 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; getCamera(): Record<string, unknown>; dispose(): void; sections: readonly unknown[]; isVisible(id: string): boolean } | null;
  isolatedOn: boolean;
  ghostOn: boolean;
  walking: boolean;
  twoPointOn: boolean;
  colorByTag: boolean;
  renderMode: string;
  projection: string;
  measureLog: unknown[];
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  select(sel: { kind: 'outline'; index: number } | null): void;
  isolateSelection(): void;
  setTagVisible(name: string, on: boolean): void;
  applyPage(index: number): number;
  setShowHidden(on: boolean, objects?: boolean): void;
  setShowSoft(on: boolean): void;
  setColorByTag(on: boolean): void;
  setRenderMode(m: string): void;
  setProjection(p: string): void;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  recent: RecentStore;
  root: HTMLElement;
  els: { busy: HTMLElement; notice: HTMLElement; fileInput: HTMLInputElement };
  ensureViewer(): Promise<boolean>;
  closeNotice(): void;
  launch(req: LaunchRequest): Promise<void>;
  saveShareHtml(): void;
  refreshRecent(): Promise<void>;
}
let app: Inner;

const idle = (): boolean => app.els.busy.hidden && !app.busy && app.parsingSeq === 0;
const notice = (): string => {
  const n = app.els.notice;
  return n.hidden ? '' : `${n.querySelector('.notice-text > b')?.textContent ?? ''} | ${n.querySelector('.notice-text > span')?.textContent ?? ''}`;
};
const round = (v: unknown): unknown => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);

/** 연 결과 한 벌: 문서 이름 · 창 제목 · 장면 · 처음 장면 · 재질 · 태그 · 처음 카메라 · 단위 · 알림 */
function look(): Record<string, unknown> {
  const d = app.doc;
  if (!d) return { doc: null, notice: notice() };
  return {
    name: d.name,
    title: document.title,
    pages: d.pages.map((p) => p.name).join('·'),
    page: d.page,
    materials: d.materials.length,
    tags: d.tags.length,
    camera: JSON.stringify(round(app.viewer?.getCamera())),
    units: JSON.stringify(d.units),
    notice: notice(),
  };
}

/** 문서 상태 한 벌(②): 단면 · 고른 것 · 분리 · 숨김 · 장면 · 보기 설정 · 측정 기록 · 보이는 그물 수 */
function state(): Record<string, unknown> {
  const d = app.doc!;
  const v = app.viewer!;
  const tab = app.root.querySelector('[role="tab"][aria-selected="true"]');
  return {
    sections: v.sections.length,
    selection: JSON.stringify(d.selection),
    selText: app.root.querySelector('.st-sel')?.textContent ?? '',
    isolated: app.isolatedOn,
    ghost: app.ghostOn,
    hiddenTags: [...d.hiddenTags].sort().join('·'),
    hiddenOutline: d.hiddenOutline.size,
    hiddenNodes: d.hiddenNodes.size,
    showHidden: d.showHidden,
    showHiddenObjects: d.showHiddenObjects,
    showSoft: d.showSoft,
    page: d.page,
    tab: tab?.textContent ?? '',
    colorByTag: app.colorByTag,
    walking: app.walking,
    twoPoint: app.twoPointOn,
    renderMode: app.renderMode,
    projection: app.projection,
    measureLog: app.measureLog.length,
    visible: d.scene.meshes.filter((m) => v.isVisible(m.id)).length,
  };
}

/** 앞 문서에 사용자가 만든 상태(②): 다른 장면(시야각 35°) · 단면 켬 · 고름 · 분리 · 태그 숨김 · 숨긴 형상·부드러운 모서리 보기 · 태그 색 · 그리기 방식 · 평행 투영 */
function dirty(): void {
  app.applyPage(2);
  app.setSectionAxis('x');
  app.select({ kind: 'outline', index: 0 });
  app.isolateSelection();
  app.setTagVisible('지붕', false);
  app.setShowHidden(true);
  app.setShowHidden(true, true);
  app.setShowSoft(true);
  app.setColorByTag(true);
  app.setRenderMode('wireframe');
  app.setProjection('orthographic');
}

/** 한 길로 열고 그 길이 끝나기(덮개 걷힘·문서 바뀜 또는 부모 답)까지 기다린다 */
async function opened(start: () => unknown, done: () => boolean = () => true): Promise<void> {
  const before = app.doc;
  app.closeNotice();
  await start();
  await until(() => idle() && (app.doc !== before || done()));
  await settle();
}

/** ① 파일 고르기: 숨은 파일 칸에 그 파일을 두고 change(브라우저가 고른 뒤 보내는 사건) */
const pick = (f: File): Promise<void> =>
  opened(() => {
    const fi = app.els.fileInput;
    Object.defineProperty(fi, 'files', { value: [f], configurable: true });
    fi.dispatchEvent(new Event('change'));
  });
/** ② 끌어 놓기: 창에 Files 꼴 drop */
const drop = (f: File): Promise<void> =>
  opened(() => {
    const ev = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(ev, 'dataTransfer', { value: { types: ['Files'], files: [f], dropEffect: 'none' } });
    document.body.dispatchEvent(ev);
  });
/** ③ 최근 문서 줄 누름(그 이름의 줄) */
async function recentRow(name: string): Promise<void> {
  const row = (): HTMLButtonElement | undefined => [...app.root.querySelectorAll<HTMLButtonElement>('.recent-open')].find((x) => x.querySelector('.recent-name')?.textContent === name);
  // 최근 문서 넣기는 연 뒤 기다리지 않고 돈다 — 줄이 그려질 때까지(마감 5초)
  for (let end = Date.now() + 5_000; !row() && Date.now() < end; ) {
    await app.refreshRecent();
    await new Promise((r) => setTimeout(r, 5));
  }
  const b = row();
  if (!b) throw new Error(`최근 문서 줄 없음: ${name}`);
  await opened(() => b.click());
}
/** ④ 공유용 HTML: 지금 문서를 「공유용 HTML로 저장」해 받은 HTML을 풀고, 받는 쪽(공용 모듈 해독 글 + <opencad-viewer>.open)과 같은 File·글로 이 앱(틀 안)에 넘긴다 */
let shareSeq = 0;
async function share(): Promise<string> {
  saved.length = 0;
  app.saveShareHtml();
  if (!(await until(() => saved.length === 1))) throw new Error('공유용 HTML을 내려받지 않음');
  const text = await new Promise<string>((ok, fail) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => fail(r.error);
    r.readAsText(saved[0]![1]);
  });
  const box = new DOMParser().parseFromString(text, 'text/html').getElementById('opencad-file')!;
  const bin = atob(box.textContent!.trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  // 받는 쪽 해독 글: new File([blob], box.dataset.name) → viewer.open(file) — 요소는 이름을 file.name.trim()(빈 이름은 'file')으로 넘긴다(opencad-embed.js open)
  const file = new File([bytes], box.dataset.name!, { type: 'application/octet-stream' });
  const id = `s${++shareSeq}`;
  const ev = new Event('message');
  Object.defineProperties(ev, {
    data: { value: { type: 'opencad:open', protocol: 1, id, files: [{ name: file.name.trim() || 'file', data: file }] } },
    origin: { value: 'null' },
    source: { value: globalThis },
  });
  await opened(
    () => window.dispatchEvent(ev),
    () => replies(id).length > 0,
  );
  return replies(id).join(',');
}
/** ⑤ 주소로 열기: 시작 주소 ?open=<파일 주소>(main.ts처럼 parseLaunch → launch) */
const byUrl = (path: string): Promise<void> =>
  opened(async () => {
    history.replaceState(null, '', `/opencad-skp/?open=${encodeURIComponent(path)}`);
    await app.launch(parseLaunch(location.search, document.baseURI));
  });

// ───────────────────────── 524차: 홈 화면 앱 공유 받기(?shared=)·설치 앱 파일 열기(launchQueue) ─────────────────────────

/** main.ts가 단 launchQueue 소비자(설치 앱 file_handlers — 524차) */
type LaunchConsumer = (p: { files?: { getFile(): Promise<File> }[]; targetURL?: string }) => void;
let launchConsumer: LaunchConsumer | null = null;

type Handler = ((ev: Event) => void) | null;
interface FakeReq {
  result: unknown;
  error: unknown;
  onsuccess: Handler;
  onerror: Handler;
  onblocked?: Handler;
  onupgradeneeded?: Handler;
}
/** 작은 가짜 IndexedDB(twotabs288 꼴) — 서비스 워커(tools/sw-template.js)가 넣고 앱 최근 문서(idbBackend)가 읽는 한 저장소. 줄(keyPath id)과 바이트(열쇠 = 줄 id·shared:…) */
class FakeIdb {
  readonly rows = new Map<string, unknown>();
  readonly bytes = new Map<string, unknown>();
  readonly stores = new Set<string>();
  open(): FakeReq {
    const req: FakeReq = { result: undefined, error: null, onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
    setTimeout(() => {
      const fresh = this.stores.size === 0;
      req.result = {
        onversionchange: null,
        objectStoreNames: { contains: (n: string) => this.stores.has(n) },
        createObjectStore: (n: string) => void this.stores.add(n),
        transaction: () => this.tx(),
        close() {},
      };
      if (fresh) req.onupgradeneeded?.(new Event('upgradeneeded'));
      req.onsuccess?.(new Event('success'));
    }, 0);
    return req;
  }
  /** 기록 하나: 물음은 매크로 작업마다 풀고, 모두 풀리면 쓰기를 적고 끝(complete) */
  private tx(): Record<string, unknown> {
    let left = 0;
    let over = false;
    const writes: (() => void)[] = [];
    const t: Record<string, unknown> & { oncomplete?: Handler } = { oncomplete: null, onerror: null, onabort: null, error: null, abort: () => void (over = true) };
    const check = (): void => {
      if (over || left) return;
      over = true;
      for (const w of writes) w();
      t.oncomplete?.(new Event('complete'));
    };
    setTimeout(check, 0);
    t.objectStore = (name: string) => {
      const map = name === RECENT_STORE ? this.rows : this.bytes;
      const ask = (read: () => unknown, write?: () => void): FakeReq => {
        const r: FakeReq = { result: undefined, error: null, onsuccess: null, onerror: null };
        left++;
        setTimeout(() => {
          if (over) return;
          r.result = read();
          if (write) writes.push(write);
          r.onsuccess?.(new Event('success'));
          left--;
          check();
        }, 0);
        return r;
      };
      return {
        getAll: () => ask(() => [...map.values()]),
        getAllKeys: () => ask(() => [...map.keys()]),
        get: (key: string) => ask(() => map.get(key)),
        put: (value: unknown, key?: string) => ask(() => key, () => void map.set(key ?? (value as { id: string }).id, value)),
        delete: (key: string) => ask(() => undefined, () => void map.delete(key)),
        clear: () => ask(() => undefined, () => map.clear()),
      };
    };
    return t;
  }
}

/**
 * 만든 서비스 워커(tools/sw-template.js — 판·미리 담을 목록만 채움)를 가짜 self로 돌려 공유 받기(POST …/share-target)를 부른다 — 보낸 곳(?shared=…)을 돌려준다(twotabs288 꼴).
 * big이면 최근 목록 한도(60 MB)를 0으로 바꿔 넣어 작은 예제 바이트도 한 번 쓸 자리(shared:…) 길로 간다(그 밖의 워커 글은 그대로)
 */
function serviceWorker(idb: FakeIdb, big: boolean): (...files: File[]) => Promise<string> {
  const listeners = new Map<string, (e: unknown) => void>();
  const self = {
    location: { origin: 'https://x.test' },
    registration: { scope: 'https://x.test/opencad-skp/', active: {} },
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (t: string, f: (e: unknown) => void) => listeners.set(t, f),
  };
  let src = fillTemplate(readFileSync(resolve(__dirname, '../../tools/sw-template.js'), 'utf8'), { version: '0123456789abcdef', precache: ['./'] });
  const LIMIT = 'const RECENT_MAX_BYTES = 60 * 1024 * 1024;';
  expect(src.includes(LIMIT), '서비스 워커 최근 목록 한도 줄').toBe(true);
  if (big) src = src.replace(LIMIT, 'const RECENT_MAX_BYTES = 0;');
  new Function('self', 'caches', 'fetch', 'indexedDB', src)(self, {}, async () => new Response(''), idb);
  // 526차: 한 번에 공유한 파일 여럿(같은 이름 file — 받는 쪽 formData.getAll)
  return async (...files) => {
    let p: Promise<Response> | undefined;
    listeners.get('fetch')!({
      request: { url: 'https://x.test/opencad-skp/share-target', method: 'POST', mode: 'navigate', headers: new Headers(), formData: async () => ({ getAll: () => files }) },
      respondWith: (x: Promise<Response>) => (p = x),
    });
    return (await p!).headers.get('location') ?? '';
  };
}
/** ⑥ 홈 화면 앱 공유 받기: 서비스 워커가 최근 문서에 넣고 보낸 주소(?shared=<열쇠>)로 앱을 시작(main.ts처럼 parseLaunch → launch) */
const homeShare = (sw: (...files: File[]) => Promise<string>, ...f: File[]): Promise<void> =>
  opened(async () => {
    const to = new URL(await sw(...f));
    history.replaceState(null, '', `/opencad-skp/${to.search}`);
    await app.launch(parseLaunch(location.search, document.baseURI));
  });
/** ⑦ 설치 앱 파일 열기: 브라우저가 launchQueue 소비자에 파일 손잡이를 넘김(파일 읽기는 소비자 안에서 늦게 — 문서가 바뀔 때까지 기다린다) */
const launched = (...f: File[]): Promise<void> =>
  opened(
    () => launchConsumer!({ files: f.map((x) => ({ getFile: async () => x })), targetURL: 'https://x.test/opencad-skp/' }),
    () => false,
  );

beforeAll(async () => {
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/sharehtml')]) await m;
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
  // 공유용 HTML을 압축 없는 꼴로(품은 바이트를 base64만 풀어 넘긴다 — 받는 쪽 풀기는 공용 모듈 시험 몫)
  vi.stubGlobal('CompressionStream', undefined);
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
  u.createObjectURL = (b: Blob): string => {
    const id = `blob:r523/${++blobSeq}`;
    blobs.set(id, b);
    return id;
  };
  u.revokeObjectURL = () => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    if (this.download) saved.push([this.download, blobs.get(this.getAttribute('href') ?? '')!]);
  };
  undo.push(() => (HTMLAnchorElement.prototype.click = click));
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
  const onWinError = (e: ErrorEvent): void => void uncaught.push(`창 오류: ${String(e.error ?? e.message)}`);
  const onWinRejection = (e: PromiseRejectionEvent): void => void uncaught.push(`창 약속 거부: ${String(e.reason)}`);
  window.addEventListener('error', onWinError);
  window.addEventListener('unhandledrejection', onWinRejection);
  undo.push(() => {
    window.removeEventListener('error', onWinError);
    window.removeEventListener('unhandledrejection', onWinRejection);
  });
  const postMessage = globalThis.postMessage;
  globalThis.postMessage = ((message: unknown) => void sent.push(message as Record<string, unknown>)) as typeof globalThis.postMessage;
  undo.push(() => (globalThis.postMessage = postMessage));
  // 실제 앱 입구를 틀 안으로 불러온다(맨 위 창이 아님 — site-kit이 부모 글을 듣는다. 공유용 HTML 받는 쪽은 이 틀 안 앱)
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  // 524차: 설치 앱 파일 열기 — main.ts가 다는 launchQueue 소비자를 쥔다(standalone312 꼴)
  swap(globalThis, 'launchQueue', { value: { setConsumer: (fn: LaunchConsumer) => void (launchConsumer = fn) }, writable: true });
  const framed = swap(globalThis, 'self', { value: { frame: true }, writable: true });
  try {
    await import('../../src/app/main');
  } finally {
    framed();
  }
  const handle = (globalThis as { opencadApp?: { app: unknown } }).opencadApp;
  expect(handle, 'main.ts가 앱을 세우지 않음').toBeTruthy();
  app = handle!.app as Inner;
  app.recent = new RecentStore(memBackend());
  expect(await app.ensureViewer()).toBe(true);
  expect(await until(() => !!app.measureTool), '측정 도구를 만드는 중').toBe(true);
  await settle();
});
afterAll(() => {
  app?.measureTool?.dispose();
  app?.viewer?.dispose();
  Reflect.deleteProperty(globalThis, 'opencadApp');
  document.body.innerHTML = '';
  document.documentElement.removeAttribute('data-embedded');
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
});

/** 앱을 띄운 뒤 처음 연 문서(고르기)의 결과·상태 — 길마다 이것과 견준다(카메라·상태는 이름과 상관없음) */
let first: { look: Record<string, unknown>; state: Record<string, unknown> };
beforeAll(async () => {
  await pick(new File([SAMPLE], 'first.skp'));
  first = { look: look(), state: state() };
});

/**
 * [꼴, 파일 이름(고르기·끌어 놓기·최근 문서·주소 끝), 공유용 HTML 받는 쪽 문서 이름(shareName), 주소로 연 문서 이름].
 * 524차: 주소 끝 이름은 앞뒤 빈칸을 걷는다(format.ts downloadName — 자동화 API·서버 이름과 한 규칙, RFC 6266 §4.3 — 아래 524차 ①). 전에는 고른 파일처럼 그대로
 */
const NAMES: [string, string, string, string][] = [
  ['한글·빈칸·「#」·%', '작은 집 #2 100%.skp', '작은 집 #2 100%.skp', '작은 집 #2 100%.skp'],
  ['대문자 확장자', 'Model.SKP', 'Model.SKP', 'Model.SKP'],
  ['확장자 없음(주소 끝 이름·휴대폰 고르기)', 'download', 'download.skp', 'download'],
  ['SketchUp 백업 확장자', 'backup.skb', 'backup.skp', 'backup.skb'],
  ['앞 빈칸(받는 쪽 공용 모듈이 다듬음)', ' 앞 빈칸.skp', '앞 빈칸.skp', '앞 빈칸.skp'],
];

/** 한 길의 결과를 처음 연 문서와 견준다(이름·창 제목은 그 길이 연 이름) */
function compare(bad: string[], path: string, name: string, before: unknown, extra: unknown, dirtied: Record<string, unknown>): void {
  const tail = extra ? ` (부모에 간 답 ${String(extra)})` : '';
  if (app.doc === before) {
    bad.push(`${path}: 새 문서가 열리지 않음 — 앞 문서 ${String((before as SkpDoc | null)?.name)} 그대로${tail}`);
    return;
  }
  if (extra !== undefined && extra !== 'opencad:done') bad.push(`${path}: 부모에 간 답 ${String(extra)}`);
  const got = look();
  // 창 제목은 브라우저가 빈칸을 모으고 앞뒤를 다듬는다(document.title)
  const want: Record<string, unknown> = { ...first.look, name, title: String(first.look.title).replace('first.skp', name).replace(/\s+/g, ' ').trim() };
  for (const k of Object.keys(want)) if (got[k] !== want[k]) bad.push(`${path}: ${k} ${JSON.stringify(got[k])} — 처음 연 문서 ${JSON.stringify(want[k])}${tail}`);
  const now = state();
  for (const k of Object.keys(first.state))
    if (now[k] !== first.state[k]) bad.push(`② ${path}: 앞 문서 상태가 남음 — ${k} ${JSON.stringify(now[k])}(앞 문서 ${JSON.stringify(dirtied[k])}) — 처음 연 문서 ${JSON.stringify(first.state[k])}`);
}

describe('523차 ①② 같은 파일을 여는 다섯 길 — 같은 결과, 앞 문서 상태 없음', () => {
  it.each(NAMES)('%s', async (_form, name, shared, addressed) => {
    const bad: string[] = [];
    const errs = uncaught.length;
    // [길, 앞서 연 문서(같은 문서가 그대로 남은 것을 연 것으로 세지 않게 — 공유용 HTML은 그 이름 문서를 공유하므로 그 문서), 여는 일, 연 문서 이름]
    const paths: [string, string, () => Promise<unknown>, string][] = [
      ['파일 고르기', 'between.skp', () => pick(new File([SAMPLE], name)), name],
      ['끌어 놓기', 'between.skp', () => drop(new File([SAMPLE], name)), name],
      ['최근 문서', 'between.skp', () => recentRow(name), name],
      ['공유용 HTML', name, () => share(), shared],
      ['주소로 열기', 'between.skp', () => byUrl(`/opencad-skp/models/${encodeURIComponent(name)}`), addressed],
    ];
    for (const [path, prev, go, opens] of paths) {
      await pick(new File([SAMPLE], prev));
      // ② 앞 문서에 상태를 만들어 둔다(새로 연 문서는 처음 연 문서와 같아야 — 깨끗함)
      dirty();
      await settle();
      const dirtied = state();
      const before = app.doc;
      const extra = await go();
      compare(bad, path, opens, before, extra, dirtied);
    }
    bad.push(...uncaught.slice(errs));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('대조 — 3D 보기에 크기가 있으면 파일 카메라(원근·파일 시야각)로 엶: 앞 문서의 장면·평행 투영·그리기 방식 뒤에도 처음 연 때와 같음', async () => {
    // jsdom의 3D 보기는 0×0이라 위 길들은 파일 카메라를 쓰지 않는 전체 보기 길이다(파일 카메라가 모형을 못 보이는 꼴과 같은 길) — 크기를 주어 파일 카메라 길도 본다
    const c = app.viewer!.canvas;
    const back = [swap(c, 'clientWidth', { get: () => 800 }), swap(c, 'clientHeight', { get: () => 500 })];
    try {
      await pick(new File([SAMPLE], 'sized.skp'));
      const want = [look().camera, state().projection, state().renderMode];
      // 파일 카메라의 시야각(SketchUp 기본 35°)이지 코어 기본(40°)이 아님 — 새 문서 바탕이 파일 카메라를 덮지 않는다
      expect(JSON.parse(String(want[0])).fovY).toBeCloseTo((35 * Math.PI) / 180, 6);
      dirty();
      await settle();
      await recentRow('sized.skp');
      expect([look().camera, state().projection, state().renderMode]).toEqual(want);
    } finally {
      for (const f of back) f();
    }
  });

  it('주소 끝 경로 글자(?open=…a%252Fb.skp): 공유용 HTML 받는 쪽이 마지막 마디 이름으로 엶', async () => {
    const bad: string[] = [];
    await byUrl('/opencad-skp/models/a%2Fb.skp');
    // 524차: 주소로 연 문서 이름도 마지막 마디(304차~523차는 a/b.skp — 아래 524차 ①)
    if (app.doc?.name !== 'b.skp') bad.push(`주소로 연 문서 이름 ${String(app.doc?.name)}(524차: b.skp)`);
    const before = app.doc;
    const extra = await share();
    compare(bad, '공유용 HTML', 'b.skp', before, extra, state());
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

describe('524차 ② 홈 화면 앱 공유 받기(?shared=)·설치 앱 파일 열기(launchQueue) — 다른 다섯 길과 같은 결과, 앞 문서 상태 없음', () => {
  // 서비스 워커와 앱 최근 문서가 함께 쓰는 가짜 IndexedDB(메모리 바탕은 이 묶음 동안 비켜 둔다)
  const idb = new FakeIdb();
  let mem: RecentStore;
  beforeAll(() => {
    mem = app.recent;
    app.recent = new RecentStore(idbBackend(idb as unknown as IDBFactory));
  });
  afterAll(() => {
    app.recent = mem;
  });

  it.each(NAMES)('%s', async (_form, name) => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const small = serviceWorker(idb, false);
    const big = serviceWorker(idb, true);
    const paths: [string, () => Promise<unknown>][] = [
      ['홈 화면 앱 공유 받기(?shared=<최근 문서 id>)', () => homeShare(small, new File([SAMPLE], name))],
      ['홈 화면 앱 공유 받기 — 60 MB 넘음(?shared=shared:…)', () => homeShare(big, new File([SAMPLE], name))],
      ['설치 앱 파일 열기(launchQueue)', () => launched(new File([SAMPLE], name))],
    ];
    for (const [path, go] of paths) {
      await pick(new File([SAMPLE], 'between.skp'));
      dirty();
      await settle();
      const dirtied = state();
      const before = app.doc;
      await go();
      compare(bad, path, name, before, undefined, dirtied);
      if (/shared/i.test(location.search)) bad.push(`${path}: 주소에 ?shared가 남음 — ${location.search}`);
    }
    bad.push(...uncaught.slice(errs));
    expect(bad, bad.join('\n')).toEqual([]);
  });
});


describe('526차 파일 여럿을 한 번에 — 홈 화면 앱 공유 받기도 설치 앱 파일 열기(launchQueue)·끌어 놓기처럼 첫 파일을 연 뒤 알림(전에는 말없이 첫 파일만)', () => {
  const idb = new FakeIdb();
  let mem: RecentStore;
  beforeAll(() => {
    mem = app.recent;
    app.recent = new RecentStore(idbBackend(idb as unknown as IDBFactory));
  });
  afterAll(() => {
    app.recent = mem;
  });

  it.each([
    ['둘', ['첫 집.skp', '둘째.skp']],
    ['셋(둘째가 SketchUp 파일이 아님)', ['a #1.skp', 'b.jpg', 'c.skp']],
  ] as const)('%s', async (_what, names) => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const files = (): File[] => names.map((n) => new File([SAMPLE], n));
    const first = names[0];
    const want = `놓은 파일 ${names.length}개 가운데 "${first}"만 열었습니다 | `;
    const paths: [string, () => Promise<unknown>][] = [
      ['설치 앱 파일 열기(launchQueue — 312차 기준)', () => launched(...files())],
      ['끌어 놓기(293차 기준)', () =>
        opened(() => {
          const ev = new Event('drop', { bubbles: true, cancelable: true });
          Object.defineProperty(ev, 'dataTransfer', { value: { types: ['Files'], files: files(), dropEffect: 'none' } });
          document.body.dispatchEvent(ev);
        })],
      ['홈 화면 앱 공유 받기(?shared=<최근 문서 id>)', () => homeShare(serviceWorker(idb, false), ...files())],
      ['홈 화면 앱 공유 받기 — 60 MB 넘음(?shared=shared:…)', () => homeShare(serviceWorker(idb, true), ...files())],
    ];
    for (const [path, go] of paths) {
      await pick(new File([SAMPLE], 'between.skp'));
      const before = app.doc;
      await go();
      if (app.doc === before) bad.push(`${path}: 새 문서가 열리지 않음 — ${notice()}`);
      else if (app.doc?.name !== first) bad.push(`${path}: 연 문서 ${String(app.doc?.name)} — 첫 파일 ${first}`);
      if (notice() !== want) bad.push(`${path}: 알림 ${JSON.stringify(notice())} — ${JSON.stringify(want)}`);
      if (/shared|files/i.test(location.search)) bad.push(`${path}: 주소에 공유 인자가 남음 — ${location.search}`);
    }
    bad.push(...uncaught.slice(errs));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('하나만 공유하면 알림 없음 · 공유 받은 첫 파일을 열지 못하면(지워진 사본) 「놓은 파일 …」 대신 그 오류 알림만', async () => {
    const bad: string[] = [];
    await pick(new File([SAMPLE], 'between.skp'));
    await homeShare(serviceWorker(idb, false), new File([SAMPLE], 'one.skp'));
    if (app.doc?.name !== 'one.skp' || notice() !== '') bad.push(`하나: ${String(app.doc?.name)} · 알림 ${JSON.stringify(notice())}`);
    // 서비스 워커가 보낸 주소를 앱이 열기 전에 한 번 쓸 자리가 지워진 경우(다른 탭이 꺼냄 — 268차 꼴)
    const big = serviceWorker(idb, true);
    await opened(async () => {
      const to = new URL(await big(new File([SAMPLE], 'gone.skp'), new File([SAMPLE], 'x.skp')));
      idb.bytes.delete(new URLSearchParams(to.search).get('shared')!);
      history.replaceState(null, '', `/opencad-skp/${to.search}`);
      await app.launch(parseLaunch(location.search, document.baseURI));
    });
    if (!notice().startsWith('"gone.skp" 파일을 찾지 못했습니다')) bad.push(`지워진 사본: 알림 ${JSON.stringify(notice())}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

describe('527차 크기로 거절하지 않음 — 1.5 GiB 넘게 보이는 파일도 고르기·끌어 놓기·설치 앱 파일 열기가 해석 워커에 넘겨 연다(주소·최근 문서·공유 받기처럼)', () => {
  /** 크기만 1.5 GiB + 1바이트로 보이는 예제 파일(전 한도 `MAX_FILE_BYTES` 1536 MiB 바로 위 — 실제 바이트는 예제 그대로) */
  const huge = (name: string): File => {
    const f = new File([SAMPLE], name);
    realOf.set(f, new File([SAMPLE], name));
    Object.defineProperty(f, 'size', { value: 1536 * 1024 * 1024 + 1 });
    return f;
  };
  it('세 길 모두 새 문서가 열리고 알림이 없다(전에는 「파일이 너무 큽니다 — 이 뷰어는 1.5 GB까지 엽니다.」로 워커에 넘기지 않음)', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const paths: [string, (f: File) => Promise<unknown>][] = [
      ['파일 고르기', pick],
      ['끌어 놓기', drop],
      ['설치 앱 파일 열기(launchQueue)', (f) => launched(f)],
    ];
    for (const [path, go] of paths) {
      await pick(new File([SAMPLE], 'between.skp'));
      const before = app.doc;
      const name = `큰 ${path}.skp`;
      await go(huge(name));
      if (app.doc === before) bad.push(`${path}: 새 문서가 열리지 않음 — ${notice()}`);
      else if (app.doc?.name !== name || notice() !== '') bad.push(`${path}: 문서 ${String(app.doc?.name)} · 알림 ${JSON.stringify(notice())}`);
      // 처음 연 예제와 같은 결과(재질·태그·장면·단위)
      else
        for (const k of ['pages', 'materials', 'tags', 'units'] as const)
          if (JSON.stringify(look()[k]) !== JSON.stringify(first.look[k])) bad.push(`${path}: ${k} ${JSON.stringify(look()[k])} — ${JSON.stringify(first.look[k])}`);
    }
    bad.push(...uncaught.slice(errs));
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

describe('524차 ① 주소 끝 이름 — 시작 주소 ?open= · 처음 화면 「주소로 열기」 · 자동화 API가 같은 문서 이름, 내보내기 이름도 그 이름으로', () => {
  /**
   * [꼴, 주소 끝 마디(날 — 퍼센트 그대로), 문서 이름, 그림 저장 이름, 공유용 HTML 받기 이름]. 이름 규칙은 format.ts downloadName(355차 — 서버 이름·자동화 API):
   * 끝 마디를 푼 뒤 경로 나눔 앞은 떼고 제어 글자·앞뒤 빈칸을 걷는다(RFC 6266 §4.3). 전에는 시작 주소·「주소로 열기」만 떼고 나서 풀어 경로 글자·제어 글자·앞 빈칸이 이름에 남았다
   */
  const URL_FORMS: [string, string, string, string, string][] = [
    ['경로 글자 %2F(Firebase·GCS 받기 주소 꼴 …/o/models%2Fhouse.skp)', 'models%2Fhouse.skp', 'house.skp', 'house.png', 'house.skp.html'],
    ['역 빗금 %5C', 'a%5Cb.skp', 'b.skp', 'b.png', 'b.skp.html'],
    ['제어 글자 %0A·%09', 'a%0Ab%09c.skp', 'abc.skp', 'abc.png', 'abc.skp.html'],
    ['앞뒤 빈칸', '%20%20a.skp%20', 'a.skp', 'a.png', 'a.skp.html'],
    ['한글·「#」·%(대조 — 그대로)', encodeURIComponent('작은 집 #2 100%.skp'), '작은 집 #2 100%.skp', '작은 집 #2 100%.png', '작은 집 #2 100%.skp.html'],
    ['깨진 퍼센트(대조 — 풀지 않음)', '100%.skp', '100%.skp', '100%.png', '100%.skp.html'],
  ];
  /** 처음 화면 「주소로 열기」 창에 주소를 넣고 「열기」(openurl.ts askOpenAddress — 받는 일은 창을 닫은 뒤 돈다) */
  const byAddress = (url: string): Promise<void> =>
    opened(
      () => {
        (app as unknown as { openAddress(): void }).openAddress();
        const input = document.querySelector<HTMLInputElement>('.ou-input')!;
        input.value = url;
        input.form!.dispatchEvent(new Event('submit', { cancelable: true }));
      },
      () => false,
    );
  /** 자동화 API(main.ts opencadApp.openUrl — 이름 없이 주소만) */
  const byApi = (url: string): Promise<void> => opened(() => (globalThis as unknown as { opencadApp: { openUrl(u: string): Promise<void> } }).opencadApp.openUrl(url));

  it.each(URL_FORMS)('%s', async (_form, tail, name, png, html) => {
    const { exportFileName } = await import('../../src/app/exportimage');
    const bad: string[] = [];
    const errs = uncaught.length;
    const path = `/opencad-skp/models/${tail}`;
    const abs = new URL(path, location.href).href;
    const paths: [string, () => Promise<void>][] = [
      ['시작 주소 ?open=', () => byUrl(path)],
      ['처음 화면 「주소로 열기」', () => byAddress(abs)],
      ['자동화 API openUrl', () => byApi(abs)],
    ];
    for (const [how, go] of paths) {
      await pick(new File([SAMPLE], 'between.skp'));
      const before = app.doc;
      await go();
      if (app.doc === before) {
        bad.push(`${how}: 새 문서가 열리지 않음 — ${notice()}`);
        continue;
      }
      const got = app.doc!.name;
      if (got !== name) bad.push(`${how}: 문서 이름 ${JSON.stringify(got)} — ${JSON.stringify(name)}`);
      const title = name.replace(/\s+/g, ' ').trim();
      if (!document.title.startsWith(`${title} - `)) bad.push(`${how}: 창 제목 ${JSON.stringify(document.title)}`);
      // 그림 저장 이름(exporter.ts가 문서 이름으로 짓는 꼴)·공유용 HTML 받기 이름(실제 「공유용 HTML로 저장」)
      if (exportFileName(got, false, false) !== png) bad.push(`${how}: 그림 저장 이름 ${exportFileName(got, false, false)} — ${png}`);
      saved.length = 0;
      app.saveShareHtml();
      if (!(await until(() => saved.length === 1))) bad.push(`${how}: 공유용 HTML을 내려받지 않음`);
      else if (saved[0]![0] !== html) bad.push(`${how}: 공유용 HTML 받기 이름 ${saved[0]![0]} — ${html}`);
      await until(() => !(app as unknown as { shareSaving: boolean }).shareSaving);
    }
    bad.push(...uncaught.slice(errs));
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
