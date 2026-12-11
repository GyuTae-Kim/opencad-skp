// @vitest-environment jsdom
/**
 * 292차: 저장 실패 견딤 감사(STEP 289·NC 277·DWG 400차와 같은 주제 — 258차(막힘·가득 참·깨짐에도 열고·보고·재기)의 다음: 「저장에 실패한 뒤」).
 * 기준: (가) 쓰기가 던져도 앱 밖으로 새지 않고(잡히지 않은 예외·약속 거부 0) 화면 상태는 고른 대로, (나) 사용자가 남았다고 믿는 것(파일별 안내 — 같은 파일을 다시 열면 되살림,
 * 최근 문서 — 방금 연 파일)을 못 썼으면 남은 것처럼 보이지 않고 안내는 한 번 알림, (다) 다음 쓰기에서 다시 해 보고 못 쓴 바꿈(칸)을 그 쓰기에 함께 넣으며 같은 알림은
 * 세션에 한 번(다시 되면 조용히), (라) 저장 실패로 지우는 부름(removeItem·clear·IndexedDB delete·clear)이 없다, (마) 읽기가 던지면 기본값이고 남은 값은 그대로.
 * (ㄱ) 소스 글: 서비스 워커 캐시 넣기의 거절 받기, 저장 모듈의 지우는 자리 표.
 * (ㄴ) 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 문맥만 가짜 WebGL2, storagefail258 꼴)에서 jsdom localStorage의 Storage.prototype.setItem·getItem을
 *     QuotaExceededError·SecurityError로 던지게, 작은 가짜 IndexedDB(258 꼴 — 기록이 끝날 때 한꺼번에 적고 취소되면 버림)의 바이트 쓰기를 바로 던지게
 *     (Blob을 받지 않는 저장소 — DataCloneError)·기록을 취소하게(QuotaExceededError — 작은 줄은 들어가도 큰 파일은 못 넣음) 바꾸고 설정 바꾸기·안내 더하기·최근 문서 넣기를 한다.
 * 어긴 것 목록 전체를 메시지로 낸다. 파일 끝에 바꾼 프로토타입·가짜·전역을 되돌린다(공용 규칙 18·19번 — 남은 시계는 setupFiles도 비운다).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { GUIDE_STORE_KEY } from '../../src/app/guidestore';
import { LAYOUT_KEY } from '../../src/app/layout';
import { THEME_KEY } from '../../src/app/theme';
import { RECENT_STORE } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';

// ───────────────────────── (ㄱ) 소스 글 ─────────────────────────

const ROOT = resolve(__dirname, '../..');
/** 주석 줄을 뺀 코드 줄 */
const codeLines = (f: string): string[] =>
  readFileSync(resolve(ROOT, f), 'utf8')
    .split('\n')
    .filter((l) => !/^\s*(?:\*|\/\*|\/\/)/.test(l));
/** 지우는 부름(저장소 열쇠 지우기·IndexedDB 지우기·최근 문서 지우기·저장 글에서 파일 빼기·옛 판 캐시 지우기) */
const DELETES = /\.removeItem\(|\.delete\(|\.clear\(\)|\.remove\(|delete files\[|caches\.delete/;
/** 저장 모듈마다 지우는 자리 수(292차 감사 표 — .runtime/r292/progress.md): 새로 생기면 실패 */
const DELETE_SITES: Record<string, number> = {
  // 최근 문서: 넘친 것·깨진 줄·한 번 쓸 자리 꺼내기·남은 한 번 쓸 자리·사용자 ✕·「모두 지우기」 + IndexedDB 바탕 지우기 둘·비우기 둘
  // 364차 +2: 「모두 지우기」가 누를 때 있던 것만 지우기(clearSeen — 그 사이 바뀐 것이 있으면 골라 지우기, 없으면 지금처럼 비우기)
  // 484차 +1: 저장 공간 넘침이면 가장 오래된 최근 문서부터 새 파일 크기만큼 지우고 한 번 더 넣기(MDN QuotaExceededError·LRU — quotatrim484)
  'src/app/recent.ts': 13,
  // 파일별 안내: 모두 지운 파일 빼기·열쇠 지우기, 파일 수·글 길이 한도 넘침, 저장이 막힐 때 오래된 절반(있던 길 — 사용자 결정 거리)
  'src/app/guidestore.ts': 5,
  // 「시스템 설정 따르기」를 고르면 테마 기억 지우기
  'src/app/theme.ts': 1,
  'src/app/layout.ts': 0,
  'src/app/backdrop.ts': 0,
  'src/app/keys.ts': 0,
  // 옛 판 캐시 지우기, 공유 받은 파일 넘친 것 지우기 둘
  'tools/sw-template.js': 3,
};

describe('292차: 소스 글 — 서비스 워커 캐시 넣기·지우는 자리', () => {
  it('서비스 워커의 캐시 넣기(cache.put)는 모두 거절을 받고(쪽 받기는 캐시에 못 넣어도 받은 쪽을 낸다), 저장 모듈의 지우는 자리는 표 그대로', () => {
    const bad: string[] = [];
    const puts = codeLines('tools/sw-template.js').filter((l) => l.includes('cache.put('));
    if (puts.length !== 2) bad.push(`서비스 워커 cache.put 자리 ${puts.length}(쪽·빌드 결과 둘이어야)`);
    for (const l of puts) if (!/cache\.put\([^;]*\)\.catch\(/.test(l)) bad.push(`(가) 거절을 받지 않는 캐시 넣기(못 넣으면 받은 쪽 대신 캐시·오류): ${l.trim()}`);
    for (const [f, n] of Object.entries(DELETE_SITES)) {
      const got = codeLines(f).filter((l) => DELETES.test(l)).length;
      if (got !== n) bad.push(`(라) ${f} 지우는 자리 ${got}(표 ${n})`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

// ───────────────────────── 기다리기(공용 규칙 13번) ─────────────────────────

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(storagefail258 꼴) */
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

// ───────────────────────── 저장소 가짜 ─────────────────────────

/** localStorage 쓰기·읽기가 던질 것(null이면 그대로) */
let setFail: (() => DOMException) | null = null;
let getFail: (() => DOMException) | null = null;
const quota = (): DOMException => new DOMException('저장 공간이 모자란다', 'QuotaExceededError');
const security = (): DOMException => new DOMException('이 창은 저장소를 막았다', 'SecurityError');
/** 던진 쓰기 수·지우는 부름(removeItem·clear) */
const storeLog = { failedSets: 0, removes: [] as string[] };

type Handler = ((ev: Event) => void) | null;
interface Req {
  result: unknown;
  error: unknown;
  onsuccess: Handler;
  onerror: Handler;
  onupgradeneeded?: Handler;
  onblocked?: Handler;
}
/** 바이트 값(최근 문서 파일 — Blob·ArrayBuffer) */
const isBytes = (v: unknown): boolean => v instanceof Blob || v instanceof ArrayBuffer;

/** 작은 가짜 IndexedDB(recent.ts가 쓰는 만큼 — 258 꼴): 열기, 연결, 기록(끝날 때 한꺼번에 적음 — 취소되면 버림), 저장소 둘 */
class Idb {
  readonly rows = new Map<string, unknown>();
  readonly bytes = new Map<string, unknown>();
  readonly stores = new Set<string>();
  /** 바이트 쓰기에 Blob이 오면 바로 던진다(DataCloneError — Blob을 받지 않는 저장소) */
  noBlob = false;
  /** 바이트 쓰기가 기록을 취소한다(QuotaExceededError) */
  full = false;
  /** 지우는 부름(delete·clear) 수 */
  deletes = 0;
  open(): Req {
    const req: Req = { result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
    setTimeout(() => {
      const fresh = this.stores.size === 0;
      req.result = new Db(this);
      if (fresh) req.onupgradeneeded?.(new Event('upgradeneeded'));
      req.onsuccess?.(new Event('success'));
    }, 0);
    return req;
  }
}
class Db {
  onversionchange: Handler = null;
  readonly objectStoreNames: { contains(name: string): boolean };
  constructor(private readonly idb: Idb) {
    this.objectStoreNames = { contains: (name) => idb.stores.has(name) };
  }
  createObjectStore(name: string): void {
    this.idb.stores.add(name);
  }
  transaction(): Tx {
    return new Tx(this.idb);
  }
  close(): void {}
}
class Tx {
  oncomplete: Handler = null;
  onerror: Handler = null;
  onabort: Handler = null;
  error: unknown = null;
  private left = 0;
  private over = false;
  private readonly writes: (() => void)[] = [];
  constructor(private readonly idb: Idb) {
    // 요청이 없으면 다음 차례에 끝난다(요청이 남았으면 마지막 요청 뒤 — 기록은 저절로 끝난다)
    setTimeout(() => this.check(), 0);
  }
  objectStore(name: string): Record<'getAll' | 'getAllKeys' | 'get' | 'put' | 'delete' | 'clear', (...a: never[]) => Req> {
    const map = name === RECENT_STORE ? this.idb.rows : this.idb.bytes;
    const ask = (read: () => unknown, write?: () => void, value?: unknown): Req => {
      if (this.over) throw new DOMException('끝난 기록', 'TransactionInactiveError');
      const r: Req = { result: undefined, error: null, onsuccess: null, onerror: null };
      this.left++;
      setTimeout(() => {
        if (this.over) return;
        if (write && this.idb.full && isBytes(value)) return this.fail(r, quota());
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
      get: (key: string) => ask(() => map.get(key)),
      put: (value: unknown, key?: string): Req => {
        if (this.idb.noBlob && value instanceof Blob) throw new DOMException('이 저장소는 Blob을 받지 않는다', 'DataCloneError');
        return ask(
          () => key,
          () => void map.set(key ?? (value as { id: string }).id, value),
          value,
        );
      },
      delete: (key: string) => {
        this.idb.deletes++;
        return ask(
          () => undefined,
          () => void map.delete(key),
        );
      },
      clear: () => {
        this.idb.deletes++;
        return ask(
          () => undefined,
          () => map.clear(),
        );
      },
    };
  }
  /** 기록 취소(아직 적지 않은 쓰기는 버린다) */
  abort(): void {
    if (this.over) throw new DOMException('끝난 기록', 'InvalidStateError');
    this.over = true;
    this.onabort?.(new Event('abort'));
  }
  private check(): void {
    if (this.over || this.left) return;
    this.over = true;
    for (const w of this.writes) w();
    this.oncomplete?.(new Event('complete'));
  }
  private fail(r: Req, e: DOMException): void {
    this.over = true;
    r.error = e;
    r.onerror?.(new Event('error'));
    this.error = e;
    this.onerror?.(new Event('error'));
    this.onabort?.(new Event('abort'));
  }
}

// ───────────────────────── 앱 ─────────────────────────

/** 시험에서 부르는 측정 도구 안쪽 */
interface Tool {
  fileKey: string | null;
  guidePts: number[][];
  guidesShown: boolean;
  setGuidesShown(on: boolean): void;
  openFile(print: ArrayBuffer | null): void;
  addGuidePoint(p: [number, number, number]): unknown;
  notifyGuides(): void;
  dispose(): void;
}
/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { dispose(): void } | null;
  measureTool: Tool | null;
  theme: string;
  themeStored: string | null;
  fileBg: boolean;
  charKeysAnywhere: boolean;
  layout: { panelWidth?: number; sheet?: number };
  narrowQuery: { matches: boolean } | null;
  els: { start: HTMLElement; notice: HTMLElement; bgBtn: HTMLElement };
  ensureViewer(): Promise<boolean>;
  keepRecent(file: File, name: string): Promise<void>;
  refreshRecent(): Promise<void>;
  setThemeChoice(choice: 'system' | 'light' | 'dark'): void;
  setFileBackground(on: boolean): void;
  setCharKeysAnywhere(on: boolean): void;
  stepPanelSize(to?: 'min' | 'max'): void;
  showNotice(kind: string, title: unknown, text: unknown, light?: boolean): boolean;
}

/** 측정 도구에 넘기는 파일 지문(32바이트)과 그 열쇠, 다른 파일 둘 */
const PRINT = new Uint8Array(32).fill(7).buffer;
const KEY = '07'.repeat(32);
const PRINT2 = new Uint8Array(32).fill(8).buffer;
const KEY2 = '08'.repeat(32);
const OTHER = 'ab'.repeat(32);

const idb = new Idb();
const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
const apps: Inner[] = [];
let A: Inner;

async function mountApp(): Promise<Inner> {
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  const a = app as unknown as Inner;
  apps.push(a);
  expect(await a.ensureViewer()).toBe(true);
  expect(await until(() => !!a.measureTool), '측정 도구를 만드는 중').toBe(true);
  await settle();
  return a;
}

/** 최근 문서 카드·줄 이름(처음 화면) */
const recentCard = (a: Inner): HTMLElement => a.els.start.querySelector<HTMLElement>('section.recent')!;
const recentNames = (a: Inner): string[] => [...a.els.start.querySelectorAll('.recent-row .recent-name')].map((el) => el.textContent ?? '');
/** 저장된 그 파일의 안내점 */
const storedPts = (k: string): number[][] | undefined => (JSON.parse(localStorage.getItem(GUIDE_STORE_KEY) ?? 'null') as { files?: Record<string, { p: number[][] }> } | null)?.files?.[k]?.p;
const J = (v: unknown): string => JSON.stringify(v);

describe('292차: 실제 앱 — 저장에 실패해도 고른 대로 보이고, 남지 않은 것을 남은 것처럼 보이지 않으며, 다음 쓰기에서 못 쓴 것까지 쓴다', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·예제·속성 사전 칸)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
    // jsdom Blob에는 arrayBuffer가 없을 수 있다(최근 문서 바이트로 한 번 더 — FileReader로)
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
    u.createObjectURL = () => 'blob:r292';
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
    // jsdom localStorage: 쓰기·읽기를 던지게 바꿀 수 있게(Storage.prototype), 지우는 부름을 센다
    localStorage.clear();
    const proto = Object.getPrototypeOf(localStorage) as Storage;
    const orig = { setItem: proto.setItem, getItem: proto.getItem, removeItem: proto.removeItem, clear: proto.clear };
    proto.setItem = function (this: Storage, k: string, v: string): void {
      if (setFail) {
        storeLog.failedSets++;
        throw setFail();
      }
      orig.setItem.call(this, k, v);
    };
    proto.getItem = function (this: Storage, k: string): string | null {
      if (getFail) throw getFail();
      return orig.getItem.call(this, k);
    };
    proto.removeItem = function (this: Storage, k: string): void {
      storeLog.removes.push(k);
      orig.removeItem.call(this, k);
    };
    proto.clear = function (this: Storage): void {
      storeLog.removes.push('(clear)');
      orig.clear.call(this);
    };
    undo.push(() => {
      Object.assign(proto, orig);
      localStorage.clear();
    });
    const IDB = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
    Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get: () => idb });
    undo.push(() => (IDB ? Object.defineProperty(globalThis, 'indexedDB', IDB) : Reflect.deleteProperty(globalThis, 'indexedDB')));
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
    A = await mountApp();
  });
  afterAll(() => {
    setFail = getFail = null;
    for (const a of apps) {
      a.measureTool?.dispose();
      a.viewer?.dispose();
    }
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('설정 쓰기가 QuotaExceededError로 던져도 화면은 고른 대로(가), 다시 쓸 수 있게 되면 못 쓴 패널 폭을 다음 크기 쓰기(시트 높이)에 함께 쓴다(다)', () => {
    const a = A;
    const bad: string[] = [];
    const errs = uncaught.length;
    const sets = storeLog.failedSets;
    setFail = quota;
    try {
      a.setThemeChoice('dark');
      a.setFileBackground(false);
      a.setCharKeysAnywhere(false);
      a.measureTool!.setGuidesShown(false);
      a.stepPanelSize();
    } finally {
      setFail = null;
    }
    const shown = [a.themeStored, a.theme, document.documentElement.dataset.theme, a.fileBg, a.els.bgBtn.getAttribute('aria-pressed'), a.charKeysAnywhere, a.measureTool!.guidesShown, a.layout.panelWidth];
    if (J(shown) !== J(['dark', 'dark', 'dark', false, 'false', false, false, 480])) bad.push(`(가) 쓰기가 던진 뒤 화면 상태(테마·배경·한 글자 키·안내 보이기·패널 폭) ${J(shown)}`);
    if (storeLog.failedSets - sets < 5) bad.push(`설정 쓰기를 해 본 수 ${storeLog.failedSets - sets}(다섯 이상이어야)`);
    // 다시 쓸 수 있게 된 뒤 좁은 화면(시트 높이)으로 바꾸면: 그 쓰기에 못 쓴 넓은 화면 패널 폭도 함께(268차 — 바꾼 칸만 합쳐 쓰는 꼴이라 따로 두면 빠진다)
    const nq = a.narrowQuery;
    a.narrowQuery = { matches: true };
    try {
      a.stepPanelSize();
    } finally {
      a.narrowQuery = nq;
    }
    const saved = JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? 'null') as { panelWidth?: number; sheet?: number } | null;
    if (saved?.panelWidth !== 480 || typeof saved?.sheet !== 'number') bad.push(`(다) 다시 쓸 수 있게 된 뒤 쓴 크기 ${J(saved)} — 못 쓴 패널 폭 480이 빠짐`);
    bad.push(...uncaught.slice(errs).map((e) => `(가) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('파일별 안내를 못 쓰면 한 번 알리고(나) 화면 안내는 그대로(가), 다시 쓸 수 있게 되면 못 쓴 안내까지 쓰며 다른 파일을 열기 전에도 한 번 더 해 보고 알림은 거듭하지 않는다(다), 다른 파일 안내는 그대로(라)', async () => {
    const a = A;
    const t = a.measureTool!;
    const bad: string[] = [];
    const errs = uncaught.length;
    localStorage.setItem(GUIDE_STORE_KEY, J({ v: 1, files: { [KEY]: { t: 1, p: [[9, 9, 9]], l: [] }, [OTHER]: { t: 2, p: [[5, 5, 5]], l: [] } } }));
    const removes = storeLog.removes.length;
    const shows = vi.spyOn(a as unknown as Pick<Inner, 'showNotice'>, 'showNotice');
    const told = (): number => shows.mock.calls.filter((c) => String(c[1]).includes('기억하지 못했습니다')).length;
    try {
      t.openFile(PRINT);
      if (!(await until(() => t.fileKey === KEY))) bad.push('지문을 받지 못함');
      if (J(t.guidePts) !== J([[9, 9, 9]])) bad.push(`되살린 안내 ${J(t.guidePts)}`);
      setFail = quota;
      t.addGuidePoint([1, 0, 0]);
      t.notifyGuides();
      t.addGuidePoint([2, 0, 0]);
      t.notifyGuides();
      setFail = null;
      if (told() !== 1) bad.push(`(나) 안내를 기억하지 못한 알림 ${told()}번(두 번 못 써도 한 번이어야)`);
      const n = a.els.notice;
      if (n.hidden || !(n.textContent ?? '').includes('안내점·안내선을 기억하지 못했습니다')) bad.push(`(나) 알림 상자 ${n.hidden ? '숨음' : J(n.textContent)}`);
      if (J(t.guidePts) !== J([[9, 9, 9], [1, 0, 0], [2, 0, 0]])) bad.push(`(가) 못 써도 화면의 안내 ${J(t.guidePts)}`);
      if (J(storedPts(KEY)) !== J([[9, 9, 9]])) bad.push(`못 쓴 동안 저장 값 ${J(storedPts(KEY))}`);
      // 다시 쓸 수 있게 된 뒤 다음 바꿈: 못 쓴 안내 둘까지(전에는 지난번 쓰려던 것을 바탕으로 견주어 「다른 탭이 지운 것」으로 빠졌다)
      t.addGuidePoint([3, 0, 0]);
      t.notifyGuides();
      const want = [[9, 9, 9], [1, 0, 0], [2, 0, 0], [3, 0, 0]];
      if (J(storedPts(KEY)) !== J(want)) bad.push(`(다) 다시 쓸 수 있게 된 뒤 쓴 안내 ${J(storedPts(KEY))} — ${J(want)}이어야(못 쓴 안내가 빠짐)`);
      if (told() !== 1) bad.push(`(다) 다시 된 뒤 알림 ${told()}번(조용히 — 1번 그대로)`);
      // 못 쓴 채 다른 파일을 열면: 옮기기 전에 그 파일 안내를 한 번 더 해 본다
      setFail = quota;
      t.addGuidePoint([4, 0, 0]);
      t.notifyGuides();
      setFail = null;
      t.openFile(PRINT2);
      if (!(await until(() => t.fileKey === KEY2))) bad.push('다른 파일 지문을 받지 못함');
      if (J(storedPts(KEY)) !== J([...want, [4, 0, 0]])) bad.push(`(다) 다른 파일을 열기 전 못 쓴 안내 ${J(storedPts(KEY))} — [4,0,0]까지여야`);
      if (told() !== 1) bad.push(`(다) 같은 실패 알림 ${told()}번(세션에 한 번)`);
      if (J(storedPts(OTHER)) !== J([[5, 5, 5]])) bad.push(`(라) 다른 파일 안내 ${J(storedPts(OTHER))}`);
      if (storeLog.removes.length !== removes) bad.push(`(라) 지우는 부름 ${storeLog.removes.slice(removes).join(', ')}`);
    } finally {
      setFail = null;
      shows.mockRestore();
    }
    bad.push(...uncaught.slice(errs).map((e) => `(가) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('최근 문서 넣기가 실패하면(파일 바이트 쓰기가 바로 던지고 — DataCloneError, 바이트로 한 번 더는 기록 취소 — QuotaExceededError) 저장소에도 목록에도 남은 것처럼 보이지 않고(나), 다시 되면 다음 넣기에서 넣으며(다) 지우는 부름이 없다(라)', async () => {
    const a = A;
    const bad: string[] = [];
    const errs = uncaught.length;
    const deletes = idb.deletes;
    const file = new File([new Uint8Array(64).fill(1)], 'model.skp');
    idb.noBlob = true;
    idb.full = true;
    try {
      await a.keepRecent(file, 'model.skp');
      await a.refreshRecent();
      await settle();
    } finally {
      idb.noBlob = false;
      idb.full = false;
    }
    if (idb.rows.size || idb.bytes.size) bad.push(`(나) 못 넣은 최근 문서가 저장소에 남음 — 줄 ${J([...idb.rows.keys()])} · 바이트 ${J([...idb.bytes.keys()])}`);
    if (recentNames(a).length || !recentCard(a).hidden) bad.push(`(나) 못 넣은 최근 문서가 목록에 보임 — ${J(recentNames(a))}`);
    await a.keepRecent(file, 'model.skp');
    if (!(await until(() => recentNames(a)[0] === 'model.skp'))) bad.push(`(다) 다시 된 뒤 넣기 — 목록 ${J(recentNames(a))}`);
    if (idb.deletes !== deletes) bad.push(`(라) 지우는 부름 ${idb.deletes - deletes}`);
    bad.push(...uncaught.slice(errs).map((e) => `(가) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('읽기·쓰기가 SecurityError로 던지는 창에서 새로 열어도 기본값으로 서고(마) 안내를 두어도 앱 밖으로 새지 않으며, 저장소에 남은 값은 그대로다(라)', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const keys = [THEME_KEY, LAYOUT_KEY, GUIDE_STORE_KEY];
    const before = keys.map((k) => localStorage.getItem(k));
    const removes = storeLog.removes.length;
    getFail = security;
    setFail = security;
    try {
      const b = await mountApp();
      const st = [b.themeStored, b.theme, b.fileBg, b.charKeysAnywhere, b.layout, b.measureTool!.guidesShown];
      if (J(st) !== J([null, 'light', true, true, {}, true])) bad.push(`(마) 읽기가 던진 창의 기본값 ${J(st)}`);
      const t = b.measureTool!;
      t.openFile(PRINT);
      if (!(await until(() => t.fileKey === KEY))) bad.push('지문을 받지 못함');
      if (t.guidePts.length) bad.push(`(마) 읽지 못했는데 되살린 안내 ${J(t.guidePts)}`);
      t.addGuidePoint([7, 0, 0]);
      t.notifyGuides();
      b.setThemeChoice('dark');
      if (b.theme !== 'dark') bad.push(`(가) 테마 ${b.theme}`);
    } finally {
      getFail = null;
      setFail = null;
    }
    const after = keys.map((k) => localStorage.getItem(k));
    if (J(after) !== J(before)) bad.push(`(라) 읽지 못한 창이 저장소 값을 바꿈 — ${J(before)} → ${J(after)}`);
    if (storeLog.removes.length !== removes) bad.push(`(라) 지우는 부름 ${storeLog.removes.slice(removes).join(', ')}`);
    bad.push(...uncaught.slice(errs).map((e) => `(가) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
