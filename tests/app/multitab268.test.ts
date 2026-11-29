// @vitest-environment jsdom
/**
 * 268차: 같은 앱을 여러 탭에서 열기 견딤 감사(탭 둘·창 둘·홈 화면 앱과 브라우저 탭을 함께 연 사용자 — 같은 기기라 localStorage·IndexedDB를 함께 쓴다).
 * 기준: (가) 설정·기억을 한 탭에서 바꾼 뒤 다른 탭이 제 일을 저장할 때 옛 값으로 통째로 덮어써 앞 탭이 쓴 것을 지우지 않는다(쓰기 직전에 저장소를 다시 읽어 합치면 통과 —
 *     다른 탭의 변경을 storage 사건으로 따라가지 않는 것 자체는 어김이 아님), (나) 최근 문서(IndexedDB)는 두 탭이 거의 같은 때 남겨도 넘침 정리가 다른 탭이 방금 남긴 기록·바이트를
 *     지우지 않고, 다른 탭이 지운 기록을 이 탭이 열면 「찾지 못했습니다」로 끝나며, 다른 탭이 판을 올리려 해(versionchange) 닫힌 뒤 쓰기가 실패해도 앱은 그대로고 다음 부름이 다시 연다,
 *     (다) 공유 받은 사본 정리는 다른 탭이 꺼내 연 사본을 깨지 않는다(여는 탭이 곧바로 꺼내 지운다 — 열다 멈춘 탭의 10분 넘은 사본만 지움, 그 탭은 「찾지 못했습니다」),
 *     (라)(마) 서비스 워커가 바뀐 뒤 옛 코드의 조각 받기 실패는 이미 있는 안내로, 저장(그림 저장·예제 쓰기)은 저장소 열쇠를 쓰지 않는다(셈 밖 근거).
 * 「다른 탭」 흉내: localStorage는 이 탭이 일하는 사이 시험이 직접 바꾸고(storage 사건은 보내 봄 — 앱에 듣개 없음), IndexedDB는 258차 작은 가짜에 연결 여럿·versionchange를 더해
 * 같은 가짜 저장을 두 RecentStore(연결 둘)가 함께 쓰게 한다. 실제 탭을 띄우지 않는다.
 * 고친 것(.runtime/r268/progress.md 표): 패널 크기 기억(패널 폭·시트 높이 한 묶음)을 바꿀 때 이 창의 묶음을 통째로 써, 다른 탭이 그 사이 바꾼 다른 크기를 이 창의 옛 값으로 지우던 것.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { FILE_BACKGROUND_KEY } from '../../src/app/backdrop';
import { CHAR_KEYS_KEY } from '../../src/app/keys';
import { LAYOUT_KEY } from '../../src/app/layout';
import { THEME_KEY } from '../../src/app/theme';
import { readGuideFiles, saveGuides } from '../../src/app/guidestore';
import { GUIDES_SHOWN_KEY } from '../../src/app/measure';
import { RECENT_MAX, RECENT_STORE, RecentStore, idbBackend, recentId } from '../../src/app/recent';
import { chunkFailText } from '../../src/app/core';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

// ───────────────────────── 해석 워커를 같은 스레드에서(storagefail258 꼴) ─────────────────────────

/** 지금 해석 워커(ParseClient가 만든 것 — 끝내면 null) */
let current: FakeParseWorker | null = null;
/** 워커 쪽 self 흉내: 워커 모듈이 onmessage를 달고 postMessage로 답한다 */
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
/** 해석 워커 흉내(같은 스레드). 풀기·지문 워커는 만들지 못한다(해석기가 같은 스레드에서 푼다) */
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

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 저장소 가짜(두 탭이 함께 씀) ─────────────────────────

type Handler = ((ev: Event) => void) | null;
interface FakeReq {
  result: unknown;
  error: unknown;
  onsuccess: Handler;
  onerror: Handler;
  onblocked?: Handler;
  onupgradeneeded?: Handler;
}
interface FakeStore {
  getAll(): FakeReq;
  getAllKeys(): FakeReq;
  get(key: string): FakeReq;
  put(value: unknown, key?: string): FakeReq;
  delete(key: string): FakeReq;
  clear(): FakeReq;
}
type OpenEnd = 'error' | 'ok';

/** 작은 가짜 IndexedDB(258차 꼴 + 연결 여럿): 열 때마다 새 연결, versionchange()는 다른 탭이 판을 올리려 할 때처럼 열린 연결마다 알린다 */
class FakeIdb {
  /** 최근 문서 줄(keyPath id) */
  readonly rows = new Map<string, unknown>();
  /** 파일 바이트(열쇠 = 줄 id·shared:…) */
  readonly bytes = new Map<string, unknown>();
  readonly stores = new Set<string>();
  /** 열기마다 앞에서 꺼내 쓰는 끝 꼴(비면 열림) */
  plan: OpenEnd[] = [];
  readonly opens: OpenEnd[] = [];
  /** 연 연결(탭마다·다시 열 때마다 하나) */
  readonly conns: FakeDb[] = [];
  open(): FakeReq {
    const req: FakeReq = { result: undefined, error: null, onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
    const end = this.plan.shift() ?? 'ok';
    this.opens.push(end);
    setTimeout(() => {
      if (end === 'error') {
        // 다른 탭이 판을 올리는 중(이 판으로는 열 수 없음)
        req.error = new DOMException('다른 탭이 판을 올리는 중', 'VersionError');
        req.onerror?.(new Event('error'));
        return;
      }
      const fresh = this.stores.size === 0;
      const d = new FakeDb(this);
      this.conns.push(d);
      req.result = d;
      if (fresh) req.onupgradeneeded?.(new Event('upgradeneeded'));
      req.onsuccess?.(new Event('success'));
    }, 0);
    return req;
  }
  /** 다른 탭이 판을 올리거나 지우려 함: 아직 열린 연결마다 versionchange */
  versionchange(): void {
    for (const d of this.conns) if (!d.closed) d.onversionchange?.(new Event('versionchange'));
  }
}
class FakeDb {
  onversionchange: Handler = null;
  closed = false;
  readonly objectStoreNames: { contains(name: string): boolean };
  constructor(private readonly idb: FakeIdb) {
    this.objectStoreNames = { contains: (name) => idb.stores.has(name) };
  }
  createObjectStore(name: string): void {
    this.idb.stores.add(name);
  }
  transaction(): FakeTx {
    if (this.closed) throw new DOMException('닫힌 연결', 'InvalidStateError');
    return new FakeTx(this.idb);
  }
  close(): void {
    this.closed = true;
  }
}
class FakeTx {
  oncomplete: Handler = null;
  onerror: Handler = null;
  onabort: Handler = null;
  error: unknown = null;
  private left = 0;
  private over = false;
  /** 끝날 때 한꺼번에 적는 쓰기 */
  private readonly writes: (() => void)[] = [];
  constructor(private readonly idb: FakeIdb) {
    setTimeout(() => this.check(), 0);
  }
  objectStore(name: string): FakeStore {
    const map = name === RECENT_STORE ? this.idb.rows : this.idb.bytes;
    const ask = (read: () => unknown, write?: () => void): FakeReq => {
      const r: FakeReq = { result: undefined, error: null, onsuccess: null, onerror: null };
      this.left++;
      setTimeout(() => {
        if (this.over) return;
        r.result = read();
        if (write) this.writes.push(write);
        r.onsuccess?.(new Event('success'));
        this.left--;
        this.check();
      }, 0);
      return r;
    };
    return {
      getAll: () => ask(() => [...map.values()]),
      getAllKeys: () => ask(() => [...map.keys()]),
      get: (key) => ask(() => map.get(key)),
      put: (value, key) => ask(() => key, () => void map.set(key ?? (value as { id: string }).id, value)),
      delete: (key) => ask(() => undefined, () => void map.delete(key)),
      clear: () => ask(() => undefined, () => map.clear()),
    };
  }
  private check(): void {
    if (this.over || this.left) return;
    this.over = true;
    for (const w of this.writes) w();
    this.oncomplete?.(new Event('complete'));
  }
}

/** localStorage 흉내(두 탭이 함께 쓰는 한 저장소) */
class MemStorage {
  readonly map = new Map<string, string>();
  get length(): number {
    return this.map.size;
  }
  key(i: number): string | null {
    return [...this.map.keys()][i] ?? null;
  }
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, String(v));
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
  clear(): void {
    this.map.clear();
  }
}

const LS = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
const IDB = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
function useStorage(local: MemStorage, idb: FakeIdb): void {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => local });
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get: () => idb });
}
/** 다른 시험에 새지 않게 원래대로 */
function restoreStorage(): void {
  for (const [key, d] of [
    ['localStorage', LS],
    ['indexedDB', IDB],
  ] as const) {
    if (d) Object.defineProperty(globalThis, key, d);
    else Reflect.deleteProperty(globalThis, key);
  }
}

/** 다른 탭이 이 저장소에 쓴 것처럼 바꾸고 이 탭에 storage 사건을 보낸다(앱은 듣지 않는다 — 따라가지 않아도 어김이 아님) */
function otherTabWrites(ls: MemStorage, key: string, value: string): void {
  const oldValue = ls.getItem(key);
  ls.setItem(key, value);
  window.dispatchEvent(typeof StorageEvent === 'function' ? new StorageEvent('storage', { key, oldValue, newValue: value }) : new Event('storage'));
}

// ───────────────────────── 앱 ─────────────────────────

/** 시험에서 부르는 측정 도구 안쪽 */
interface Tool {
  fileKey: string | null;
  guidePts: number[][];
  openFile(print: ArrayBuffer | null): void;
  addGuidePoint(p: [number, number, number]): unknown;
  notifyGuides(): void;
  dispose(): void;
}
/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: Tool | null;
  busy: boolean;
  parsingSeq: number;
  theme: string;
  themeStored: string | null;
  layout: { panelWidth?: number; sheet?: number };
  els: { busy: HTMLElement; start: HTMLElement; notice: HTMLElement; resizer: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  openShared(key: string): Promise<void>;
  refreshRecent(): Promise<void>;
  setThemeChoice(choice: 'system' | 'light' | 'dark'): void;
  setFileBackground(on: boolean): void;
  setCharKeysAnywhere(on: boolean): void;
  stepPanelSize(to?: 'min' | 'max'): void;
  toggleMeasure(on?: boolean): void;
}

const SAMPLE = sampleSkpBytes();
/** 측정 도구에 넘기는 파일 지문(32바이트)과 그 열쇠, 다른 탭이 연 다른 파일의 열쇠 */
const PRINT = new Uint8Array(32).fill(7).buffer;
const KEY = '07'.repeat(32);
const OTHER = 'ab'.repeat(32);
/** 좁은 화면 미디어 질의(max-width)가 맞는지 — 시험이 바꾼다 */
let narrowNow = false;

const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
const apps: Inner[] = [];

async function mountApp(): Promise<{ a: Inner; root: HTMLElement }> {
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  const a = app as unknown as Inner;
  apps.push(a);
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await settle();
  return { a, root };
}

const rowNames = (a: Inner): string[] => [...a.els.start.querySelectorAll('.recent-row .recent-name')].map((n) => n.textContent ?? '');

/** 여는 중 덮개·해석 표시가 남지 않음 */
const idle = (a: Inner, what: string): void => void expect.soft([a.els.busy.hidden, a.busy, a.parsingSeq], `${what} — 여는 중 덮개·해석 표시가 남지 않음`).toEqual([true, false, 0]);

/** 고른 파일 열기(파일 고르기·끌어 놓기와 같은 길 — 잘 열면 최근 문서에 남긴다) */
async function openModel(a: Inner, name: string, label: string): Promise<void> {
  await a.openFile(new File([SAMPLE as BlobPart], name));
  await settle();
  expect.soft([a.doc?.name, a.els.notice.hidden], `${label} 파일 열기 — 알림 없음`).toEqual([name, true]);
  idle(a, `${label} 파일 열기`);
}

/** 최근 문서를 열지 못하면 이미 있는 알림 「"…" 파일을 찾지 못했습니다」(그 까닭 글), 덮개 없음 */
function expectNotFound(a: Inner, name: string, why: string, label: string): void {
  const n = a.els.notice;
  const text = n.textContent ?? '';
  expect.soft([n.hidden, n.getAttribute('role')], `${label} 알림 상자`).toEqual([false, 'alert']);
  expect.soft([text.includes(name), text.includes('파일을 찾지 못했습니다'), text.includes(why)], `${label} 알림 글(${text})`).toEqual([true, true, true]);
  idle(a, label);
}

/** 가르개 두 번 누르기(처음 크기) */
const dblResizer = (a: Inner): boolean => a.els.resizer.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

describe('268차: 같은 앱을 여러 탭에서 — 함께 쓰는 저장소를 다른 탭이 바꿔도 지우지 않고 멈추지 않는다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·예제 만들기·속성 사전 칸)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
    // 해석 워커 모듈: 맨 위에서 self를 쥐므로(const ctx = self) 불러오는 동안만 self를 흉내 칸으로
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
    // jsdom Blob에는 arrayBuffer가 없다(해석기·최근 문서 남기기가 읽는다 — FileReader로)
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
    u.createObjectURL = () => 'blob:r268';
    u.revokeObjectURL = () => {};
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
    // ResizeObserver·matchMedia(jsdom에 없다 — 시스템 설정은 밝게, 좁은 화면 질의는 narrowNow를 그때그때 읽는다)
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({
      get matches(): boolean {
        return narrowNow && media.includes('max-width');
      },
      media,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => true,
    }));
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
    // 잡히지 않은 예외·약속 거부를 모은다(vitest도 따로 잡아 실행을 실패로 한다)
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
  });
  afterAll(() => {
    for (const a of apps) {
      a.measureTool?.dispose();
      a.viewer?.dispose();
    }
    restoreStorage();
    narrowNow = false;
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('(가) 설정·기억: 다른 탭이 그 사이 쓴 값을 이 탭이 제 일을 저장할 때 옛 값으로 덮지 않는다 — 패널 크기 묶음(폭·시트 높이)·파일별 안내 기억 묶음·값 하나 설정, 탭 하나는 그대로', async () => {
    const errs = uncaught.length;
    const ls = new MemStorage();
    useStorage(ls, new FakeIdb());
    let root: HTMLElement | undefined;
    try {
      const m = await mountApp();
      const a = m.a;
      root = m.root;
      const layout = (): unknown => JSON.parse(ls.getItem(LAYOUT_KEY) ?? 'null');
      // 탭 하나(보통 경우): 다음 단계는 그 폭을 기억하고, 두 번 누르기는 기억을 지운다
      a.stepPanelSize();
      expect.soft(layout(), '탭 하나 — 패널 폭 다음 단계').toEqual({ panelWidth: 480 });
      dblResizer(a);
      expect.soft([layout(), a.layout], '탭 하나 — 두 번 누르기로 처음 크기').toEqual([{}, {}]);
      // 다른 탭(좁은 창)이 시트 높이를 바꾼 뒤 이 탭(넓은 창)이 패널 폭을 바꾼다
      otherTabWrites(ls, LAYOUT_KEY, JSON.stringify({ sheet: 0.7 }));
      a.stepPanelSize();
      expect.soft(layout(), '넓은 창에서 폭을 바꿔도 다른 탭이 바꾼 시트 높이를 둔다').toEqual({ sheet: 0.7, panelWidth: 480 });
      // 다른 탭이 둘 다 바꾼 뒤 이 탭이 좁아져 시트 높이를 바꾸고(이 탭 값 — 기본에서 다음 단계), 두 번 눌러 시트 높이만 지운다
      otherTabWrites(ls, LAYOUT_KEY, JSON.stringify({ sheet: 0.3, panelWidth: 600 }));
      narrowNow = true;
      try {
        a.stepPanelSize();
        expect.soft(layout(), '좁은 창에서 시트 높이를 바꿔도 다른 탭이 바꾼 폭을 둔다').toEqual({ sheet: 0.7, panelWidth: 600 });
        dblResizer(a);
        expect.soft(layout(), '좁은 창 두 번 누르기 — 시트 높이만 지우고 다른 탭의 폭은 둔다').toEqual({ panelWidth: 600 });
      } finally {
        narrowNow = false;
      }
      // 이 탭이 보는 크기는 제 것 그대로(storage 사건을 따라가지 않음 — 어김 아님)
      expect.soft([a.layout, root.style.getPropertyValue('--panel-w')], '이 탭이 보는 크기').toEqual([{ panelWidth: 480 }, '480px']);

      // 값 하나 설정: 다른 탭이 테마·안내 보이기를 바꾼 뒤 이 탭이 다른 설정을 바꿔도 그 값은 그대로, 같은 설정은 이 탭이 나중에 고른 값
      otherTabWrites(ls, THEME_KEY, 'dark');
      otherTabWrites(ls, GUIDES_SHOWN_KEY, '0');
      a.setFileBackground(false);
      a.setCharKeysAnywhere(false);
      expect.soft([THEME_KEY, GUIDES_SHOWN_KEY, FILE_BACKGROUND_KEY, CHAR_KEYS_KEY].map((k) => ls.getItem(k)), '값 하나 설정 — 다른 탭 값은 그대로, 이 탭 값은 씀').toEqual(['dark', '0', '0', '0']);
      expect.soft([a.theme, a.themeStored], '이 탭 테마는 제 것 그대로(따라가지 않음)').toEqual(['light', null]);
      a.setThemeChoice('light');
      expect.soft(ls.getItem(THEME_KEY), '같은 설정은 이 탭이 나중에 고른 값').toBe('light');

      // 파일별 안내 기억 묶음: 이 탭이 파일을 여는 사이 다른 탭이 다른 파일에 안내를 두고(그 탭의 saveGuides — 같은 저장소), 이 탭이 안내를 둔다
      const t = a.measureTool!;
      a.toggleMeasure(true);
      await settle();
      t.openFile(PRINT);
      await until(() => t.fileKey === KEY, '지문을 받는 중');
      expect(saveGuides(ls, OTHER, [[9, 9, 9]], [], Date.now())).toBe(true);
      t.addGuidePoint([1, 2, 3]);
      t.notifyGuides();
      const files = readGuideFiles(ls);
      expect.soft([Object.keys(files).sort(), files[OTHER]?.p, files[KEY]?.p], '안내 기억 — 다른 탭이 더한 파일 기억이 남음').toEqual([[KEY, OTHER].sort(), [[9, 9, 9]], [[1, 2, 3]]]);
      a.toggleMeasure(false);
      await settle();
    } finally {
      restoreStorage();
      root?.remove();
    }
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(나)(다) 최근 문서 IndexedDB를 두 탭(RecentStore 둘 — 같은 가짜 저장, 연결 둘)이 차례를 섞어 쓴다: 넘침 정리가 다른 탭이 방금 남긴 기록·바이트를 지우지 않고, versionchange로 닫힌 뒤 다시 열며, 공유 사본 정리가 다른 탭이 꺼낸 사본을 깨지 않는다', async () => {
    const errs = uncaught.length;
    const idb = new FakeIdb();
    const factory = idb as unknown as IDBFactory;
    const A = new RecentStore(idbBackend(factory));
    const B = new RecentStore(idbBackend(factory));
    const blob = (n: number): Blob => new Blob([new Uint8Array(n)]);
    const names = async (s: RecentStore): Promise<string[]> => (await s.list()).map((e) => e.name);
    const kept = (...ns: [string, number][]): boolean[] => ns.map(([n, size]) => idb.rows.has(recentId(n, size)) && idb.bytes.has(recentId(n, size)));
    const T = Date.now();
    // 탭 하나(보통 경우): 8개를 채운다(오래된 것부터 f0)
    for (let i = 0; i < RECENT_MAX; i++) expect(await A.add(`f${i}.skp`, blob(10 + i), T + i)).toBe(true);
    const all8 = Array.from({ length: RECENT_MAX }, (_, i) => `f${RECENT_MAX - 1 - i}.skp`);
    expect.soft([await names(A), await names(B), idb.conns.length], '탭 하나 — 8개, 다른 탭도 같은 목록(연결 둘)').toEqual([all8, all8, 2]);

    // ① 두 탭이 거의 같은 때 남김(차례가 섞임): 둘 다 남고 넘친 것은 가장 오래된 둘
    expect.soft(await Promise.all([A.add('a.skp', blob(100), T + 20), B.add('b.skp', blob(101), T + 21)]), '① 둘 다 남김').toEqual([true, true]);
    expect.soft([kept(['a.skp', 100], ['b.skp', 101]), kept(['f0.skp', 10], ['f1.skp', 11]), idb.rows.size, idb.bytes.size], '① 방금 남긴 둘의 기록·바이트는 남고 넘친 둘만 지움').toEqual([[true, true], [false, false], RECENT_MAX, RECENT_MAX]);

    // ② 이 탭이 목록을 읽은 뒤·지우기 전에 다른 탭이 남김(갈고리): 지우기 직전에 읽은 목록이라 다른 탭의 새 기록을 지우지 않는다
    const ba = idbBackend(factory)!;
    let hook: (() => Promise<unknown>) | null = () => B.add('c.skp', blob(102), T + 31);
    const C = new RecentStore({
      ...ba,
      entries: async () => {
        const list = await ba.entries();
        const h = hook;
        hook = null;
        if (h) await h();
        return list;
      },
    });
    expect.soft(await C.add('d.skp', blob(103), T + 30), '② 이 탭 남김').toBe(true);
    expect.soft([kept(['c.skp', 102], ['d.skp', 103]), idb.rows.size, idb.bytes.size], '② 다른 탭이 그 사이 남긴 c도 이 탭의 d도 남음 · 8개').toEqual([[true, true], RECENT_MAX, RECENT_MAX]);

    // ③ 다른 탭이 판을 올리려 함(versionchange): 열린 연결을 모두 닫고, 다시 연 열기가 막히면 이번 남기기만 false(앱은 그대로), 다음 부름이 다시 연다
    idb.versionchange();
    expect.soft(idb.conns.map((d) => d.closed), '③ 연결 셋 모두 닫음').toEqual([true, true, true]);
    idb.plan = ['error', 'error'];
    expect.soft(await B.add('e.skp', blob(104), T + 40), '③ 막힌 동안 남기기 — false(파일 바이트로 한 번 더 해 봄)').toBe(false);
    expect.soft([(await names(B)).length, idb.opens.slice(-3)], '③ 다음 부름이 다시 열어 읽음').toEqual([RECENT_MAX, ['error', 'error', 'ok']]);
    expect.soft(await B.add('e.skp', blob(104), T + 41), '③ 다시 연 뒤 남기기').toBe(true);
    // 닫는 바로 그때 쓰기(이 탭 연결이 열린 채 기록을 열려는 순간 닫힘 — 닫힌 연결에 기록을 열면 InvalidStateError): 다시 열어 바이트로 한 번 더 — 남음
    expect.soft((await names(A)).length, '③ 이 탭도 다시 열어 읽음').toBe(RECENT_MAX);
    const p = A.add('g.skp', blob(105), T + 50);
    idb.versionchange();
    expect.soft(await p, '③ 닫는 그때 쓰기 — 다시 열어 남김').toBe(true);
    expect.soft((await names(B)).slice(0, 2), '③ 다른 탭에서도 새것부터').toEqual(['g.skp', 'e.skp']);

    // ④ 공유 받은 큰 파일 사본(서비스 워커가 넣음 — shared:시각:이름): 여는 탭(B)은 지금 열 것을 keep으로 두고 곧바로 꺼내 지운다.
    //    같은 때 앱을 연 다른 탭(A — keep 없음)의 정리는 10분 안 사본을 두고, 꺼낸 뒤 10분이 지나도 지울 것이 없어 B가 쥔 바이트는 그대로
    const stale = `shared:${T - 11 * 60_000}:stale.skp`;
    const fresh = `shared:${T}:big.skp`;
    const stalled = `shared:${T}:stalled.skp`;
    idb.bytes.set(stale, new ArrayBuffer(3));
    idb.bytes.set(fresh, new ArrayBuffer(5));
    idb.bytes.set(stalled, new ArrayBuffer(7));
    const [, taken] = await Promise.all([B.sweepShared(fresh, T + 1_000), B.take(fresh), A.sweepShared(null, T + 2_000)]);
    expect.soft([taken?.size, idb.bytes.has(stale), idb.bytes.has(fresh), idb.bytes.has(stalled)], '④ 꺼낸 사본 5바이트 · 10분 넘은 것만 지움 · 꺼낸 것은 없음 · 열다 멈춘 탭의 10분 안 사본은 둠').toEqual([5, false, false, true]);
    expect.soft(await A.sweepShared(null, T + 11 * 60_000), '④ 10분 뒤 다른 탭의 정리 — 열다 멈춘 탭의 사본 하나만').toBe(1);
    expect.soft([(await taken!.arrayBuffer()).byteLength, await B.take(stalled)], '④ 꺼내 연 바이트는 그대로 · 10분 넘게 열다 멈춘 탭은 없음(앱은 「찾지 못했습니다」)').toEqual([5, null]);
    expect.soft([idb.rows.size, [...idb.rows.keys()].every((id) => idb.bytes.has(id))], '④ 최근 문서 기록·바이트 그대로').toEqual([RECENT_MAX, true]);
    expect(uncaught.slice(errs), '(나)(다) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(나)(다) 실제 앱: 다른 탭이 남기고·지우고·판을 올리고·공유 사본을 정리해도 이 탭은 「찾지 못했습니다」로 끝나고 덮개가 남지 않으며 연 문서는 그대로', async () => {
    const errs = uncaught.length;
    const idb = new FakeIdb();
    useStorage(new MemStorage(), idb);
    let root: HTMLElement | undefined;
    try {
      const m = await mountApp();
      const a = m.a;
      root = m.root;
      const other = new RecentStore(idbBackend(idb as unknown as IDBFactory));
      await openModel(a, 'model.skp', '이 탭');
      await until(() => rowNames(a)[0] === 'model.skp', '최근 문서 남기기');
      // 다른 탭이 남긴 파일: 이 탭 목록은 다시 그릴 때 보인다(따라가지 않음 — 어김 아님)
      expect(await other.add('other.skp', new Blob([SAMPLE as BlobPart]))).toBe(true);
      expect.soft(rowNames(a), '다른 탭이 남긴 것은 다시 그리기 전에는 없음').toEqual(['model.skp']);
      await a.refreshRecent();
      expect.soft(rowNames(a), '다시 그리면 둘').toEqual(['other.skp', 'model.skp']);
      // 다른 탭이 지운 기록을 이 탭의 옛 줄에서 연다: 이미 있는 알림, 덮개 없음, 다시 그린 목록에서 빠짐, 연 문서 그대로
      await other.remove(recentId('model.skp', SAMPLE.length));
      const row = [...a.els.start.querySelectorAll<HTMLElement>('.recent-row')].find((li) => li.querySelector('.recent-name')?.textContent === 'model.skp');
      row!.querySelector<HTMLButtonElement>('.recent-open')!.click();
      await until(() => !a.els.notice.hidden && !a.busy, '지운 기록 열기');
      await settle();
      expectNotFound(a, 'model.skp', '저장해 둔 사본이 지워졌습니다', '다른 탭이 지운 기록');
      expect.soft([rowNames(a), a.doc?.name], '다른 탭이 지운 줄이 빠지고 연 문서 그대로').toEqual([['other.skp'], 'model.skp']);
      // 다른 탭이 판을 올리려 함: 닫고, 다시 연 열기가 막혀 남기기가 실패해도 연 문서·알림 없음, 다음 열기에 다시 연다
      idb.versionchange();
      idb.plan = ['error', 'error'];
      await openModel(a, 'model2.skp', '막힌 동안');
      await until(() => idb.plan.length === 0, '막힌 열기 둘');
      await settle();
      expect.soft([a.doc?.name, a.els.notice.hidden, rowNames(a)], '막힌 동안 — 연 문서 그대로·알림 없음·목록 그대로').toEqual(['model2.skp', true, ['other.skp']]);
      await openModel(a, 'model2.skp', '다시 연 뒤');
      await until(() => rowNames(a)[0] === 'model2.skp', '다시 연 뒤 남기기');
      expect.soft(rowNames(a), '다시 연 뒤 남김').toEqual(['model2.skp', 'other.skp']);
      // 공유 받은 큰 파일 사본: 다른 탭이 앱을 열며 정리해도 10분 안 사본은 두고, 이 탭이 꺼내 열면 그 뒤 정리는 이 탭 문서를 깨지 않는다
      const stale = `shared:${Date.now() - 11 * 60_000}:stale.skp`;
      const fresh = `shared:${Date.now()}:big.skp`;
      idb.bytes.set(stale, SAMPLE.slice().buffer);
      idb.bytes.set(fresh, SAMPLE.slice().buffer);
      expect.soft(await other.sweepShared(null), '다른 탭 정리 — 10분 넘은 사본 하나').toBe(1);
      await a.openShared(fresh);
      await settle();
      expect.soft([a.doc?.name, a.els.notice.hidden, idb.bytes.has(fresh)], '공유 사본 열기 — 꺼내 지움').toEqual(['big.skp', true, false]);
      idle(a, '공유 사본 열기');
      expect.soft(await other.sweepShared(null, Date.now() + 11 * 60_000), '10분 뒤 다른 탭 정리 — 지울 것 없음').toBe(0);
      // 다른 탭이 지운(열다 멈춘) 사본을 이 탭이 열면 이미 있는 알림, 연 문서 그대로
      await a.openShared(stale);
      await settle();
      expectNotFound(a, 'stale.skp', '공유 받은 사본이 지워졌습니다', '다른 탭이 지운 공유 사본');
      expect.soft(a.doc?.name, '연 문서 그대로').toBe('big.skp');
    } finally {
      restoreStorage();
      root?.remove();
    }
    expect(uncaught.slice(errs), '실제 앱 (가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(라)(마) 셈 밖 근거와 되풀이 막기: 새 판 뒤 옛 코드의 조각 받기 실패는 이미 있는 「새 버전」 안내, 저장(그림 저장·예제 쓰기)은 저장소를 쓰지 않고, 묶음 통째로 쓰기·storage 듣개·BroadcastChannel 0', () => {
    expect.soft(chunkFailText('viewer', true), '(라) 3D 보기 조각').toContain('새 버전');
    expect.soft(chunkFailText('measure', true), '(라) 측정 도구 조각').toContain('새로 고친 뒤');
    const SRC = resolve(__dirname, '../../src');
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    const text = (f: string): string => readFileSync(resolve(SRC, f), 'utf8');
    expect.soft(['app/skpwrite.ts', 'app/exporter.ts'].filter((f) => /localStorage|sessionStorage|indexedDB|safeStorage|RecentStore/.test(text(f))), '(마) 저장은 저장소 열쇠를 쓰지 않음').toEqual([]);
    expect.soft(files.filter((f) => /addEventListener\('storage'|BroadcastChannel/.test(text(f))), 'storage 사건 듣개·BroadcastChannel 없음(따라가지 않음)').toEqual([]);
    // 패널 크기는 바꾼 칸만 저장소 값에 합쳐 쓴다(이 창의 묶음을 통째로 쓰지 않는다)
    expect.soft(text('app/app.ts').match(/storeLayout\(this\.layout\)/g), '묶음 통째로 쓰기 0').toBeNull();
  });
});
