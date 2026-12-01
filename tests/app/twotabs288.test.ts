// @vitest-environment jsdom
/**
 * 288차: 같은 앱 두 탭 견딤 감사(같은 SketchUp 파일을 두 탭 — 또는 홈 화면 앱 창과 브라우저 탭 — 에 열고 한쪽에서 안내를 두고 다른 쪽에서 지우거나 설정을 번갈아 바꾸는 사용자).
 * 268차(multitab268 — 패널 크기 묶음·최근 문서 차례)를 잇는다. 기준: (가) 한 탭이 저장 값을 바꾼 뒤 다른 탭이 제 값을 저장해도 앞 탭이 바꾼 값이 옛 값으로 돌아가지 않는다 —
 *     특히 파일별 안내: 같은 파일 X를 두 탭에서 고치면 한쪽이 둔 안내·숨김이 통째로 사라지거나 지운 안내가 되살아나면 어김(전에는 나중에 쓴 탭의 안내 묶음으로 통째로 바뀌었다),
 *     (나) 다른 탭이 바꾼 값을 이 탭이 다시 읽기 전까지 옛 값으로 그리는 것은 둠(표 — 테마도 따라가지 않음),
 *     (다) 최근 문서: 한 탭(서비스 워커의 공유 받기 포함)이 지운·더한 문서를 다른 탭이 옛 목록으로 덮거나 지워진 문서를 열 때 깨지지 않는다,
 *     (라) IndexedDB를 여는 길마다 판 올림(versionchange) 처리 — 서비스 워커의 공유 받기 열기는 닫지 않고 판 올림을 듣지 않았다.
 * 「다른 탭」 흉내: jsdom localStorage에 다른 탭이 쓴 것처럼 값을 바꾸고 StorageEvent(storageArea: localStorage)를 보낸다. IndexedDB는 268차 꼴 작은 가짜(연결 여럿)를
 * RecentStore 둘과 서비스 워커(tools/sw-template.js를 가짜 self로 돌림 — pwa.test 꼴)가 함께 쓴다. 실제 탭을 띄우지 않는다.
 * 시험은 어긴 것을 모두 모아 한 번에 낸다(목록 전체가 메시지).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { fillTemplate } from 'opencad-site-kit/pwa/sw-plugin';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { FILE_BACKGROUND_KEY } from '../../src/app/backdrop';
import { CHAR_KEYS_KEY } from '../../src/app/keys';
import { LAYOUT_KEY } from '../../src/app/layout';
import { THEME_KEY } from '../../src/app/theme';
import { GUIDE_STORE_KEY, loadGuides, readGuideFiles, saveGuides } from '../../src/app/guidestore';
import { GUIDES_SHOWN_KEY } from '../../src/app/measure';
import { RECENT_STORE, RecentStore, idbBackend, recentId } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';
import type { GuideLine } from '../../src/app/snap';

type V3 = [number, number, number];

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

// ───────────────────────── 작은 가짜 IndexedDB(268차 꼴 — 연결 여럿) ─────────────────────────

type Handler = ((ev: Event) => void) | null;
interface FakeReq {
  result: unknown;
  error: unknown;
  onsuccess: Handler;
  onerror: Handler;
  onblocked?: Handler;
  onupgradeneeded?: Handler;
}

class FakeIdb {
  /** 최근 문서 줄(keyPath id)과 파일 바이트(열쇠 = 줄 id·shared:…) */
  readonly rows = new Map<string, unknown>();
  readonly bytes = new Map<string, unknown>();
  readonly stores = new Set<string>();
  /** 연 연결(탭·서비스 워커가 열 때마다 하나) */
  readonly conns: FakeDb[] = [];
  open(): FakeReq {
    const req: FakeReq = { result: undefined, error: null, onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
    setTimeout(() => {
      const fresh = this.stores.size === 0;
      const d = new FakeDb(this);
      this.conns.push(d);
      req.result = d;
      if (fresh) req.onupgradeneeded?.(new Event('upgradeneeded'));
      req.onsuccess?.(new Event('success'));
    }, 0);
    return req;
  }
  /** 다른 탭이 판을 올리려 함: 아직 열린 연결마다 versionchange */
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
  private readonly writes: (() => void)[] = [];
  constructor(private readonly idb: FakeIdb) {
    setTimeout(() => this.check(), 0);
  }
  objectStore(name: string) {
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
      get: (key: string) => ask(() => map.get(key)),
      put: (value: unknown, key?: string) => ask(() => key, () => void map.set(key ?? (value as { id: string }).id, value)),
      delete: (key: string) => ask(() => undefined, () => void map.delete(key)),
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

/** 만든 서비스 워커(tools/sw-template.js)를 가짜 self로 돌려 공유 받기(POST …/share-target)만 부른다 — 보낸 곳(?shared=…)을 돌려준다 */
function serviceWorker(idb: FakeIdb): (name: string, bytes: number) => Promise<string> {
  const listeners = new Map<string, (e: unknown) => void>();
  const self = {
    location: { origin: 'https://x.test' },
    registration: { scope: 'https://x.test/app/', active: {} },
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (t: string, f: (e: unknown) => void) => listeners.set(t, f),
  };
  const src = fillTemplate(readFileSync(resolve(__dirname, '../../tools/sw-template.js'), 'utf8'), { version: '0123456789abcdef', precache: ['./'] });
  new Function('self', 'caches', 'fetch', 'indexedDB', src)(self, {}, async () => new Response(''), idb);
  return async (name, bytes) => {
    let p: Promise<Response> | undefined;
    const file = { name, arrayBuffer: async () => new ArrayBuffer(bytes) };
    listeners.get('fetch')!({
      request: { url: 'https://x.test/app/share-target', method: 'POST', mode: 'navigate', headers: new Headers(), formData: async () => ({ getAll: () => [file] }) },
      respondWith: (x: Promise<Response>) => (p = x),
    });
    return (await p!).headers.get('location') ?? '';
  };
}

// ───────────────────────── 앱 ─────────────────────────

/** 시험에서 부르는 측정 도구 안쪽 */
interface Tool {
  fileKey: string | null;
  guidePts: V3[];
  guideLns: GuideLine[];
  hidGuides: ReadonlySet<unknown>;
  openFile(print: ArrayBuffer | null): void;
  addGuidePoint(p: V3): V3;
  addGuideLine(point: V3, dir: V3): GuideLine;
  setGuides(pts: V3[], lns: GuideLine[], record?: boolean, hid?: ReadonlySet<unknown>): void;
  notifyGuides(): void;
  undo(): boolean;
  dispose(): void;
}
/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  viewer: { dispose(): void } | null;
  measureTool: Tool | null;
  theme: string;
  layout: { panelWidth?: number; sheet?: number };
  ensureViewer(): Promise<boolean>;
  setFileBackground(on: boolean): void;
  setCharKeysAnywhere(on: boolean): void;
  stepPanelSize(to?: 'min' | 'max'): void;
  toggleMeasure(on?: boolean): void;
}

/** 측정 도구에 넘기는 파일 지문(32바이트)과 그 열쇠, 다른 탭이 연 다른 파일의 열쇠 */
const PRINT = new Uint8Array(32).fill(7).buffer;
const KEY = '07'.repeat(32);
const OTHER = 'ab'.repeat(32);

const undo: (() => void)[] = [];
const uncaught: string[] = [];
const apps: Inner[] = [];
/** 이 파일이 시작할 때의 localStorage(파일 끝에 그대로 되돌린다 — 18·19번) */
const lsBefore = new Map<string, string>();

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

/** 다른 탭이 이 저장소에 쓴 것처럼 바꾸고 이 탭에 storage 사건을 보낸다(null이면 지움) */
function otherTab(key: string, value: string | null): void {
  const oldValue = localStorage.getItem(key);
  if (value === null) localStorage.removeItem(key);
  else localStorage.setItem(key, value);
  window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue: value, storageArea: localStorage }));
}

/** 저장된 그 파일 기억의 안내점·안내선(글)과 숨긴 것(글) */
function stored(key: string): { p: string[]; l: string[]; hidden: string[] } {
  const e = readGuideFiles(localStorage)[key];
  const p = (e?.p ?? []).map((x) => x.join());
  const l = (e?.l ?? []).map((x) => x.join());
  return { p, l, hidden: [...(e?.hp ?? []).map((i) => `점 ${p[i]}`), ...(e?.hl ?? []).map((i) => `선 ${l[i]}`)] };
}
/** 다른 탭(같은 파일을 연 탭)이 그 파일 기억을 쓴 것처럼(그 탭이 저장할 글 꼴 그대로 — 지금 판 v 1) */
function otherTabGuides(key: string, p: number[][], l: number[][], hp?: number[]): void {
  const raw = localStorage.getItem(GUIDE_STORE_KEY);
  const data = raw ? (JSON.parse(raw) as { v: number; files: Record<string, unknown> }) : { v: 1, files: {} };
  data.files[key] = { t: Date.now(), p, l, ...(hp ? { hp } : {}) };
  otherTab(GUIDE_STORE_KEY, JSON.stringify(data));
}
const sorted = (a: string[]): string[] => [...a].sort();

describe('288차: 같은 앱 두 탭 — 같은 파일의 안내·설정을 번갈아 바꿔도 다른 탭이 바꾼 것을 지우지 않는다', { timeout: 30_000 }, () => {
  beforeAll(async () => {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      lsBefore.set(k, localStorage.getItem(k)!);
    }
    localStorage.clear();
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·예제·속성 사전 칸)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
    // 워커는 쓰지 않는다(이 시험은 파일을 해석하지 않는다 — 측정 도구에 지문만 넘김)
    vi.stubGlobal(
      'Worker',
      class {
        onmessage = null;
        onerror = null;
        postMessage(): void {}
        terminate(): void {}
      },
    );
    const u = URL as unknown as Record<string, unknown>;
    const urls = [u.createObjectURL, u.revokeObjectURL];
    u.createObjectURL = () => 'blob:r288';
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
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: false,
      media,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => true,
    }));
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
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWinError);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWinError);
    });
  });
  afterAll(() => {
    for (const a of apps) {
      a.measureTool?.dispose();
      a.viewer?.dispose();
    }
    localStorage.clear();
    for (const [k, v] of lsBefore) localStorage.setItem(k, v);
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('(가) 실제 앱: 같은 파일 X를 연 다른 탭이 안내를 더하고·지우고·숨긴 사이 이 탭이 안내를 고쳐도 두 탭의 바뀜이 모두 남고, 설정·다른 파일 기억도 남는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const want = (ok: boolean, what: string): void => void (ok || bad.push(what));
    const { a, root } = await mountApp();
    try {
      const t = a.measureTool!;
      a.toggleMeasure(true);
      await settle();
      t.openFile(PRINT);
      await until(() => t.fileKey === KEY, '지문을 받는 중');
      // ① 이 탭이 안내점 P1
      t.addGuidePoint([1, 2, 3]);
      t.notifyGuides();
      // ② 다른 탭(같은 파일을 P1을 본 뒤 연 탭): 안내점 P2를 더하고, 다른 파일 Y에 안내를 두고, 테마·패널 시트 높이·안내 보이기를 바꾼다
      otherTabGuides(KEY, [[1, 2, 3], [4, 5, 6]], []);
      otherTabGuides(OTHER, [[9, 9, 9]], []);
      otherTab(THEME_KEY, 'dark');
      otherTab(LAYOUT_KEY, JSON.stringify({ sheet: 0.7 }));
      otherTab(GUIDES_SHOWN_KEY, '1');
      // ③ 이 탭: 안내점 P3, 파일 배경 끔, 한 글자 단축키 끔, 패널 폭 다음 단계
      t.addGuidePoint([7, 8, 9]);
      t.notifyGuides();
      a.setFileBackground(false);
      a.setCharKeysAnywhere(false);
      a.stepPanelSize();
      let s = stored(KEY);
      want(sorted(s.p).join(' | ') === sorted(['1,2,3', '4,5,6', '7,8,9']).join(' | '), `③ 같은 파일 X 안내점 — 이 탭 P1·P3과 다른 탭 P2가 모두 남아야 함(저장: ${s.p.join(' | ')})`);
      want(stored(OTHER).p.join() === '9,9,9', `③ 다른 파일 Y 기억(저장: ${stored(OTHER).p.join(' | ')})`);
      const settings = [THEME_KEY, GUIDES_SHOWN_KEY, FILE_BACKGROUND_KEY, CHAR_KEYS_KEY].map((k) => localStorage.getItem(k)).join();
      want(settings === 'dark,1,0,0', `③ 값 하나 설정 — 다른 탭 테마·안내 보이기와 이 탭 배경·단축키(저장: ${settings})`);
      want(localStorage.getItem(LAYOUT_KEY) === JSON.stringify({ sheet: 0.7, panelWidth: 480 }), `③ 패널 크기 — 다른 탭 시트 높이와 이 탭 폭(저장: ${localStorage.getItem(LAYOUT_KEY)})`);

      // ④ 다른 탭: P1을 지우고, P2를 숨기고, 안내선 L1을 둔다(그 탭이 본 것 = ③ 저장 값)
      const now3 = stored(KEY).p.map((x) => x.split(',').map(Number));
      const keep = now3.filter((x) => x.join() !== '1,2,3');
      otherTabGuides(KEY, keep, [[0, 0, 0, 1, 0, 0]], [keep.findIndex((x) => x.join() === '4,5,6')]);
      // ⑤ 이 탭: 안내선 L2를 두고 P3을 숨긴다(이 탭 화면에는 P1이 아직 있고 P2·L1은 없다 — 따라가지 않음, (나) 둠)
      const l2 = t.addGuideLine([0, 0, 5], [0, 1, 0]);
      t.notifyGuides();
      const p3 = t.guidePts.find((g) => g.join() === '7,8,9')!;
      t.setGuides(t.guidePts, t.guideLns, true, new Set([...t.hidGuides, p3]));
      t.notifyGuides();
      want(!!l2 && t.guidePts.some((g) => g.join() === '1,2,3'), '⑤ 이 탭 화면은 제 안내 그대로(P1 있음)');
      s = stored(KEY);
      want(sorted(s.p).join(' | ') === sorted(['4,5,6', '7,8,9']).join(' | '), `⑤ 안내점 — 다른 탭이 지운 P1은 되살아나지 않고 다른 탭의 P2·이 탭의 P3이 남아야 함(저장: ${s.p.join(' | ')})`);
      want(sorted(s.l).join(' | ') === sorted(['0,0,0,1,0,0', '0,0,5,0,1,0']).join(' | '), `⑤ 안내선 — 다른 탭 L1·이 탭 L2가 모두 남아야 함(저장: ${s.l.join(' | ')})`);
      want(sorted(s.hidden).join(' | ') === sorted(['점 4,5,6', '점 7,8,9']).join(' | '), `⑤ 숨김 — 다른 탭이 숨긴 P2·이 탭이 숨긴 P3(저장: ${s.hidden.join(' | ')})`);

      // ⑥ 이 탭 되돌리기(P3 숨김 풂): 다른 탭이 둔 것은 그대로, P3만 보임
      want(t.undo(), '⑥ 되돌리기');
      s = stored(KEY);
      want(sorted(s.hidden).join() === '점 4,5,6' && s.p.length === 2 && s.l.length === 2, `⑥ 되돌린 뒤 — P2 숨김·안내 넷 그대로(저장: 점 ${s.p.join(' | ')} · 선 ${s.l.join(' | ')} · 숨김 ${s.hidden.join(' | ')})`);

      // ⑦ 이 탭이 같은 파일을 다시 연다(다시 읽기): 두 탭의 안내가 모두 되살아남
      t.openFile(PRINT);
      await until(() => t.fileKey === KEY, '다시 연 지문');
      const back = [...t.guidePts.map((g) => `점 ${g.join()}${t.hidGuides.has(g) ? ' 숨김' : ''}`), ...t.guideLns.map((g) => `선 ${[...g.point, ...g.dir].join()}`)];
      want(sorted(back).join(' | ') === sorted(['점 4,5,6 숨김', '점 7,8,9', '선 0,0,0,1,0,0', '선 0,0,5,0,1,0']).join(' | '), `⑦ 다시 열면 두 탭의 안내(되살림: ${back.join(' | ')})`);
      // (나) 둠: 이 탭 테마·패널 크기는 다른 탭 값을 따라가지 않는다(다시 열 때 읽음)
      want(a.theme === 'light' && a.layout.sheet === undefined, `(나) 이 탭 화면 설정은 제 것(테마 ${a.theme}·시트 ${a.layout.sheet})`);
      a.toggleMeasure(false);
      await settle();
    } finally {
      root.remove();
    }
    expect(bad, '(가) 어긴 것').toEqual([]);
    expect(uncaught.slice(errs), '(가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('(가) 파일별 안내 저장 세 갈래 합치기: 다른 탭이 쓰지 않았으면 이 탭 안내 그대로(차례까지), 쓴 것은 더한 것·지운 것·숨김을 따르고, 기억이 버려졌으면 이 탭 것을 쓴다', () => {
    const bad: string[] = [];
    const want = (ok: boolean, what: string): void => void (ok || bad.push(what));
    const st = new Map<string, string>();
    const box = { getItem: (k: string) => st.get(k) ?? null, setItem: (k: string, v: string) => void st.set(k, v), removeItem: (k: string) => void st.delete(k) };
    const pts = (s: { p: number[][] } | undefined): string => (s?.p ?? []).map((x) => x.join()).join(' | ');
    const entry = (): { p: number[][]; l: number[][]; hp?: number[] } | undefined => readGuideFiles(box)[KEY];
    const T = 1_000_000;
    // 다른 탭이 쓰지 않음(탭 하나): 더하기 둘 → 가운데 지우기 → 되돌려 가운데로 → 숨기기, 바탕 = 지난번 쓴 배열 — 저장은 늘 이 탭 배열 그대로
    const A: V3 = [1, 0, 0], B: V3 = [2, 0, 0], C: V3 = [3, 0, 0];
    const steps: [V3[], Set<unknown>][] = [[[A], new Set()], [[A, B], new Set()], [[A, B, C], new Set()], [[A, C], new Set()], [[A, B, C], new Set()], [[A, B, C], new Set([B])]];
    let base: { pts: V3[]; lns: GuideLine[]; hid: ReadonlySet<unknown> } | null = null;
    steps.forEach(([p, h], i) => {
      saveGuides(box, KEY, p, [], T + i, h, base);
      base = { pts: p, lns: [], hid: h };
      want(pts(entry()) === p.map((x) => x.join()).join(' | ') && (entry()?.hp ?? []).join() === p.flatMap((x, j) => (h.has(x) ? [j] : [])).join(), `탭 하나 ${i + 1}번째 — 이 탭 배열 그대로(저장: ${pts(entry())} · 숨김 ${entry()?.hp?.join()})`);
    });
    // 다른 탭이 그 사이: C를 지우고 D를 더하고 A를 숨김 → 이 탭(바탕 A·B·C, B 숨김)은 E를 더하고 B 숨김을 풂
    const D: V3 = [4, 0, 0], E: V3 = [5, 0, 0];
    st.set(GUIDE_STORE_KEY, JSON.stringify({ v: 1, files: { [KEY]: { t: T + 10, p: [A, B, D], l: [], hp: [0, 1] } } }));
    saveGuides(box, KEY, [A, B, C, E], [], T + 11, new Set(), base);
    want(pts(entry()) === '1,0,0 | 2,0,0 | 5,0,0 | 4,0,0', `다른 탭이 쓴 뒤 — C는 다른 탭이 지워 빠지고 이 탭 E·다른 탭 D가 남음(저장: ${pts(entry())})`);
    want((entry()?.hp ?? []).join() === '0', `다른 탭이 쓴 뒤 — 숨김은 다른 탭이 숨긴 A만(이 탭이 B 숨김을 풂)(저장 번호: ${entry()?.hp?.join()})`);
    // 이 탭이 지운 것: 바탕(A·B·C·E)에 있던 B를 지우면 빠지고, 그 사이 다른 탭이 둔 것(D)은 남음
    saveGuides(box, KEY, [A, C, E], [], T + 12, new Set(), { pts: [A, B, C, E], lns: [], hid: new Set() });
    want(pts(entry()) === '1,0,0 | 5,0,0 | 4,0,0', `이 탭이 지운 B는 빠지고 다른 탭 D는 남음(저장: ${pts(entry())})`);
    // 기억이 버려짐(다른 탭이 다른 파일 40개를 써 넘침·사이트 자료 지움 — 「모두 지움」과 가를 수 없다): 이 탭 안내를 통째로 쓴다(지우지 않음)
    st.clear();
    saveGuides(box, KEY, [A, C], [], T + 13, null, { pts: [A, C, E], lns: [], hid: new Set() });
    want(pts(entry()) === '1,0,0 | 3,0,0', `기억이 버려진 뒤 — 이 탭 안내 그대로(저장: ${pts(entry())})`);
    // 합친 수는 새것 쪽 50개까지(되살릴 때와 같은 한도)
    const many = Array.from({ length: 50 }, (_, i) => [i, 1, 0] as V3);
    st.set(GUIDE_STORE_KEY, JSON.stringify({ v: 1, files: { [KEY]: { t: T, p: [...many, [99, 9, 9]], l: [] } } }));
    saveGuides(box, KEY, many, [], T + 14, null, { pts: many, lns: [], hid: new Set() });
    want(entry()?.p.length === 50 && entry()?.p.at(-1)?.join() === '99,9,9' && loadGuides(box, KEY)?.pts.length === 50, `50개 한도 — 다른 탭이 더한 것까지 새것 쪽 50(저장 ${entry()?.p.length}개, 끝 ${entry()?.p.at(-1)?.join()})`);
    // 바탕 없이(앞 판의 부름·파일을 열어 되살린 첫 쓰기) — 전처럼 이 탭 안내로 바꿈
    saveGuides(box, KEY, [A], [], T + 15);
    want(pts(entry()) === '1,0,0', `바탕 없음 — 이 탭 안내로 바꿈(저장: ${pts(entry())})`);
    expect(bad, '세 갈래 합치기 어긴 것').toEqual([]);
  });

  it('(다)(라) 최근 문서 두 탭과 서비스 워커의 공유 받기: 다른 쪽이 더한·지운 문서를 옛 목록으로 덮지 않고, 지운 문서 열기는 null, 서비스 워커는 판 올림에 닫고 공유 하나를 넣으면 닫는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const want = (ok: boolean, what: string): void => void (ok || bad.push(what));
    const idb = new FakeIdb();
    const factory = idb as unknown as IDBFactory;
    const A = new RecentStore(idbBackend(factory));
    const B = new RecentStore(idbBackend(factory));
    const blob = (n: number): Blob => new Blob([new Uint8Array(n)]);
    const T = Date.now();
    want(await A.add('a.skp', blob(10), T), 'A 남김');
    const stale = await A.list();
    want(await B.add('b.skp', blob(11), T + 1), 'B 남김');
    await B.remove(recentId('a.skp', 10));
    // A의 옛 목록(a만)에서: a 열기는 null(다른 탭이 지움 — 앱은 「찾지 못했습니다」), 그 뒤 A가 새 문서를 남겨도 B가 더한 b는 남고 지운 a는 되살아나지 않음
    want(stale.length === 1 && (await A.open(stale[0]!.id)) === null, 'A가 옛 목록에서 지워진 a 열기 → null');
    want(await A.add('c.skp', blob(12), T + 2), 'A 새 문서');
    let names = (await B.list()).map((e) => e.name).join();
    want(names === 'c.skp,b.skp' && !idb.rows.has(recentId('a.skp', 10)) && !idb.bytes.has(recentId('a.skp', 10)), `두 탭 목록 — b 남고 a 되살아나지 않음(목록: ${names})`);
    // 서비스 워커가 공유 받은 파일을 넣는 사이 탭이 남김 — 둘 다 남음
    const share = serviceWorker(idb);
    const [to] = await Promise.all([share('s.skp', 13), A.add('d.skp', blob(14), T + 3)]);
    names = (await A.list()).map((e) => e.name).sort().join();
    want(to.includes('?shared=') && names === 'b.skp,c.skp,d.skp,s.skp', `공유 받기와 탭 남기기가 겹쳐도 둘 다 남음(보낸 곳 ${to} · 목록 ${names})`);
    // (라) 서비스 워커가 연 연결: 판 올림을 듣고, 공유 하나를 다 넣으면 닫는다(앱 탭 연결은 다음 부름에 다시 쓰므로 열린 채 — recent.ts가 판 올림에 닫음)
    const swConns = idb.conns.slice(2);
    want(swConns.length === 1, `서비스 워커 연결 수 ${swConns.length}`);
    want(swConns.every((d) => d.closed), `서비스 워커 연결 — 공유를 넣은 뒤 닫힘(${swConns.map((d) => d.closed).join()})`);
    want(swConns.every((d) => typeof d.onversionchange === 'function'), '서비스 워커 연결 — 판 올림(versionchange)을 들음');
    for (const d of swConns) {
      d.closed = false;
      d.onversionchange?.(new Event('versionchange'));
      want(d.closed, '서비스 워커 연결 — 판 올림에 닫음');
    }
    idb.versionchange();
    want(idb.conns.every((d) => d.closed), `판 올림 뒤 열린 연결 0(${idb.conns.map((d) => d.closed).join()})`);
    want((await B.list()).length === 4, '판 올림 뒤 다음 부름이 다시 엶');
    expect(bad, '(다)(라) 어긴 것').toEqual([]);
    expect(uncaught.slice(errs), '(다)(라) 잡히지 않은 예외·약속 거부').toEqual([]);
  });
});
