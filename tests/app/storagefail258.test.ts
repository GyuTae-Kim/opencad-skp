// @vitest-environment jsdom
/**
 * 258차: 저장소 실패 견딤 감사(STEP 256·DWG 369차와 같은 주제 — 기능 쪽 견딤).
 * 기준: 브라우저 저장소가 막히거나(사생활 보호 창·저장소 끔·iframe 안 — localStorage·indexedDB에 닿기만 해도 SecurityError, IndexedDB 열기가 onerror·onblocked·versionchange),
 * 가득 차거나(QuotaExceededError — 설정 쓰기·파일별 안내 기억·최근 문서 남기기), 깨져도(JSON이 아님·옛 판 꼴·범위 밖 수·다른 꼴의 기록) 앱은
 * (가) 잡히지 않은 예외·약속 거부가 없고, (나) 파일 열기·예제 열기·보기·측정이 그대로 되며(잘 연 뒤 최근 문서 남기기가 실패해도 그 문서는 열림),
 * (다) 설정(테마·파일 배경·한 글자 단축키·패널 크기·안내 보이기)은 기본값으로 쓰이고 바꾸면 그 창에서는 듣고,
 * (라) 최근 문서가 실패하면 이미 있는 알림(「… 파일을 찾지 못했습니다」) 또는 조용한 빈 목록이며 여는 중 덮개가 남지 않고, (마) 깨진 값은 기본값으로 바꾸고 멈추지 않는다.
 * (ㄱ) 소스 글: src에서 저장소에 닿는 코드 줄(localStorage·indexedDB·getItem·setItem·removeItem·IndexedDB 열기)을 파일마다 표(.runtime/r258/progress.md)와 견주고
 *     줄마다 바로 위에 try가 있는지, 최근 문서 저장소(RecentStore)의 부름마다 try·catch가 있는지 본다(표 밖에 새 자리가 생기면 실패).
 * (ㄴ) 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 캔버스 그리기 문맥만 가짜 WebGL2, 해석 워커는 같은 스레드 — brokenfile255 꼴)을 저장소 가짜 셋으로 세운다:
 *     막힘(localStorage·indexedDB에 닿으면 던짐), 가득 참(setItem이 QuotaExceededError, IndexedDB 열기가 onerror·onblocked로 끝난 뒤 기록이 QuotaExceededError로 취소·versionchange),
 *     깨짐(설정·안내 기억 값이 다른 꼴, 최근 문서 기록이 다른 꼴·범위 밖 시각·바이트가 다른 꼴·옛 판 바이트(ArrayBuffer)).
 *     fake-indexeddb는 dev 의존성에 없어 recent.ts가 쓰는 만큼의 작은 가짜 IndexedDB를 둔다. 경우마다 끝나면 localStorage·indexedDB를 원래대로 돌린다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { FILE_BACKGROUND_KEY } from '../../src/app/backdrop';
import { CHAR_KEYS_KEY } from '../../src/app/keys';
import { LAYOUT_KEY } from '../../src/app/layout';
import { THEME_KEY } from '../../src/app/theme';
import { GUIDE_STORE_KEY } from '../../src/app/guidestore';
import { GUIDES_SHOWN_KEY } from '../../src/app/measure';
import { RECENT_DATA_STORE, RECENT_STORE, recentId } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

// ───────────────────────── (ㄱ) 소스 글 ─────────────────────────

const SRC = resolve(__dirname, '../../src');
/** 저장소에 닿는 줄(접근·읽기·쓰기·지우기·IndexedDB 열기) */
const TOUCH = /localStorage|sessionStorage|indexedDB|\.(?:getItem|setItem|removeItem)\(|idb\.open\(/;
/** progress.md 표의 자리: 파일마다 저장소에 닿는 코드 줄 수(주석 줄 빼고) */
const TOUCHES: Record<string, number> = {
  // 접근(safeStorage — 측정 도구·앱이 씀)·파일 배경 읽기·쓰기
  'app/backdrop.ts': 3,
  // 574차 엣지로 고른 재질·이름표 용지의 값 읽기·쓰기, 583차 「그 변 모두」 쓰기
  'app/edgestore.ts': 3,
  // 파일별 안내 기억 읽기·쓰기·지우기(removeItem이 없으면 빈 글)
  'app/guidestore.ts': 4,
  // 3D 보기 밖 한 글자 단축키 읽기·쓰기
  'app/keys.ts': 2,
  // 593차 +1: 이름표에 가구를 넣을지와 찍는 차례 쓰기
  'app/labelstore.ts': 3,
  // 접근·패널 크기 읽기·쓰기
  'app/layout.ts': 3,
  // 안내 보이기 읽기·쓰기
  'app/measure.ts': 2,
  // 593차 각재 자르기에 쓴 값, 도면의 종이, 파일마다 고친 것 읽기·쓰기와 그것이 있는지 보기(막힌 저장소의 예외는 모두 try 안이고, 이 창에서만 남는다)
  'app/barstore.ts': 2,
  // 598차: 재료의 값 읽기·쓰기
  'app/coststore.ts': 2,
  // 599차: 재단 의뢰표의 서식 읽기·쓰기
  'app/orderstore.ts': 2,
  // 600차: 도면 한 벌에서 고른 것 읽기·쓰기
  'app/sheetstore.ts': 2,
  'app/paperstore.ts': 2,
  // 609차: 모아 둔 현장들(IndexedDB — 여는 줄은 부르는 쪽의 try 안)과 같은 판으로 고른 짝 읽기·쓰기
  'app/poolstore.ts': 3,
  // 610차: 장부 읽기·쓰기와 그것이 있는지 보기
  'app/stockstore.ts': 2,
  'app/stockkey.ts': 1,
  // 606차: 재질의 밀도 읽기·쓰기
  'app/loadstore.ts': 2,
  // 612차: 톱의 한계와 고른 것 읽기·쓰기
  'app/sawstore.ts': 2,
  // 615차: 파일에 없는 재질의 이름과 색 읽기 · 쓰기
  'app/finishstore.ts': 2,
  // 616차: 이름 붙인 잰 벽 읽기 · 쓰기, 재질의 그림 DB 열기
  'app/fitstore.ts': 2,
  'app/finishpics.ts': 1,
  // 617차: 장의 보관함 DB 열기(여는 줄은 부르는 쪽의 try 안)
  'app/cabstore.ts': 1,
  // 613차: 틀을 기억해 두었는지, 틀 읽기·쓰기
  'app/setkey.ts': 1,
  'app/setstore.ts': 2,
  // 605차: 견적서의 업체와 값을 정하는 법 읽기·쓰기
  'app/quotestore.ts': 2,
  // 620차: 공정마다의 시간과 일하는 날 읽기·쓰기
  'app/leadstore.ts': 2,
  // 622차: 도료와 말릴 자리 읽기·쓰기
  'app/paintstore.ts': 2,
  // 623차: 경첩과 쇼바의 표 읽기·쓰기
  'app/hingestore.ts': 2,
  // 624차: 라우터의 공구 읽기·쓰기
  'app/routestore.ts': 2,
  // 625차: 레일의 표 읽기·쓰기
  'app/railstore.ts': 2,
  // 631차: 고정하는 법의 표 읽기·쓰기
  'app/hangstore.ts': 2,
  // 632차: 프로파일 · 띠 · 안정기의 표 읽기·쓰기
  'app/lightstore.ts': 2,
  // 633차: 위에서 놓는 기구의 표 읽기·쓰기
  'app/dropstore.ts': 2,
  // 630차: 가전의 표 읽기·쓰기
  'app/nichestore.ts': 2,
  // 627차: 원판과 이음의 한도 읽기·쓰기
  'app/topstore.ts': 2,
  // 604차: 만들기 전 점검의 값과 끈 것 읽기·쓰기
  'app/checkview.ts': 2,
  'app/keep.ts': 2,
  'app/keepkey.ts': 1,
  // 566차 재단 배치에 쓴 값 읽기·쓰기
  'app/neststore.ts': 2,
  // IndexedDB 접근·열기
  'app/recent.ts': 2,
  // 접근·테마 읽기·쓰기·지우기
  'app/theme.ts': 4,
};
const isComment = (t: string): boolean => t.startsWith('*') || t.startsWith('/*') || t.startsWith('//');
/** 그 줄 바로 위(3줄 안)에 `try {`가 있고 그 사이에 블록을 닫는 줄이 없다 */
function insideTry(lines: readonly string[], i: number): boolean {
  for (let j = i - 1; j >= Math.max(0, i - 3); j--) {
    const t = lines[j]!.trim();
    if (t.startsWith('}')) return false;
    if (/(^|[\s;{])try \{$/.test(t)) return true;
  }
  return false;
}

describe('258차: 저장소에 닿는 자리(소스 글)', () => {
  it('저장소에 닿는 코드 줄은 표의 파일·수 그대로이고 줄마다 바로 위에 try가 있다(첫 그림 전 테마 — index.html — 도)', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    const found: Record<string, number> = {};
    const bare: string[] = [];
    for (const f of files) {
      const lines = readFileSync(resolve(SRC, f), 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (isComment(line.trim()) || !TOUCH.test(line)) return;
        found[f] = (found[f] ?? 0) + 1;
        if (!insideTry(lines, i)) bare.push(`${f}:${i + 1} ${line.trim()}`);
      });
    }
    expect(found).toEqual(TOUCHES);
    expect(bare).toEqual([]);
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf8').split('\n');
    const at = html.flatMap((l, i) => (l.includes('localStorage') && !isComment(l.trim()) ? [i] : []));
    expect(at.length).toBe(1);
    expect(at.filter((i) => !insideTry(html, i))).toEqual([]);
  });

  it('최근 문서 저장소(RecentStore)의 부름은 모두 try·catch 안이다(IndexedDB가 실패하면 빈 목록·false·null·0 — 약속 거부를 앱으로 넘기지 않는다)', () => {
    const src = readFileSync(resolve(SRC, 'app/recent.ts'), 'utf8');
    const body = src.slice(src.indexOf('export class RecentStore'), src.indexOf('const done = <T>'));
    const methods = body.split(/\n {2}(?=async \w+\()/).slice(1);
    // 317차: 지우기 전 되돌릴 줄·바이트 쥐기(hold — 돌려주는 되돌리기도 안에 try·catch)도 try·catch 안(못 읽으면 null — 되돌리기 없이 지금처럼, 못 넣으면 그대로)
    // 364차: 「모두 지우기」의 누를 때 모습 읽기(snapshot — 못 읽으면 null)·그것만 지우기(clearSeen — 못 지우면 그대로)도 try·catch 안
    expect(methods.map((m) => /^async (\w+)/.exec(m)?.[1])).toEqual(['list', 'add', 'open', 'take', 'sweepShared', 'remove', 'clear', 'snapshot', 'clearSeen', 'hold']);
    expect(methods.filter((m) => !(m.includes('try {') && m.includes('} catch'))).map((m) => m.slice(0, 40))).toEqual([]);
  });
});

// ───────────────────────── 해석 워커를 같은 스레드에서(brokenfile255 꼴) ─────────────────────────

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

/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 저장소 가짜 ─────────────────────────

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
type OpenEnd = 'error' | 'blocked' | 'ok';

/** 작은 가짜 IndexedDB(recent.ts가 쓰는 만큼): 열기 요청(onupgradeneeded·onsuccess·onerror·onblocked), 연결(versionchange·close), 기록(oncomplete·onerror·onabort), 저장소 둘 */
class FakeIdb {
  /** 최근 문서 줄(keyPath id) */
  readonly rows = new Map<string, unknown>();
  /** 파일 바이트(열쇠 = 줄 id) */
  readonly bytes = new Map<string, unknown>();
  readonly stores = new Set<string>();
  /** 열기마다 앞에서 꺼내 쓰는 끝 꼴(비면 열림) */
  plan: OpenEnd[] = [];
  /** 쓰기(put·delete·clear)가 QuotaExceededError로 기록을 취소함 */
  quota = false;
  readonly opens: OpenEnd[] = [];
  readonly aborts: string[] = [];
  /** 줄 목록 읽기(getAll) 수 */
  reads = 0;
  db: FakeDb | null = null;
  open(): FakeReq {
    const req: FakeReq = { result: undefined, error: null, onsuccess: null, onerror: null, onblocked: null, onupgradeneeded: null };
    const end = this.plan.shift() ?? 'ok';
    this.opens.push(end);
    setTimeout(() => {
      if (end === 'error') {
        req.error = new DOMException('이 창에서는 IndexedDB를 열 수 없다', 'InvalidStateError');
        req.onerror?.(new Event('error'));
      } else if (end === 'blocked') req.onblocked?.(new Event('blocked'));
      else {
        const fresh = this.stores.size === 0;
        req.result = this.db = new FakeDb(this);
        if (fresh) req.onupgradeneeded?.(new Event('upgradeneeded'));
        req.onsuccess?.(new Event('success'));
      }
    }, 0);
    return req;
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
  /** 끝날 때 한꺼번에 적는 쓰기(취소되면 아무것도 적지 않는다) */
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
        if (write && this.idb.quota) return this.abort(r, new DOMException('저장 공간이 모자란다', 'QuotaExceededError'));
        r.result = read();
        if (write) this.writes.push(write);
        r.onsuccess?.(new Event('success'));
        this.left--;
        this.check();
      }, 0);
      return r;
    };
    return {
      getAll: () =>
        ask(() => {
          this.idb.reads++;
          return [...map.values()];
        }),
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
  private abort(r: FakeReq, e: DOMException): void {
    this.over = true;
    r.error = e;
    r.onerror?.(new Event('error'));
    this.error = e;
    this.idb.aborts.push(e.name);
    this.onerror?.(new Event('error'));
    this.onabort?.(new Event('abort'));
  }
}

/** localStorage 흉내(full이면 setItem이 QuotaExceededError) — 쓰기 시도 수를 센다 */
class MemStorage {
  readonly map: Map<string, string>;
  sets = 0;
  constructor(
    init: Record<string, string> = {},
    private readonly full = false,
  ) {
    this.map = new Map(Object.entries(init));
  }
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
    this.sets++;
    if (this.full) throw new DOMException('저장 공간이 모자란다', 'QuotaExceededError');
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
/** 막힌 저장소에 닿은 수(던짐을 받은 수) */
const touched = { local: 0, idb: 0 };
const blockedProp = (what: 'local' | 'idb'): PropertyDescriptor => ({
  configurable: true,
  get(): never {
    touched[what]++;
    throw new DOMException('이 창은 저장소를 막았다', 'SecurityError');
  },
});
function useStorage(local: MemStorage | 'blocked', idb: FakeIdb | 'blocked'): void {
  Object.defineProperty(globalThis, 'localStorage', local === 'blocked' ? blockedProp('local') : { configurable: true, get: () => local });
  Object.defineProperty(globalThis, 'indexedDB', idb === 'blocked' ? blockedProp('idb') : { configurable: true, get: () => idb });
}
/** 다른 경우·다른 시험에 새지 않게 원래대로 */
function restoreStorage(): void {
  for (const [key, d] of [
    ['localStorage', LS],
    ['indexedDB', IDB],
  ] as const) {
    if (d) Object.defineProperty(globalThis, key, d);
    else Reflect.deleteProperty(globalThis, key);
  }
}

// ───────────────────────── 앱 ─────────────────────────

/** 시험에서 부르는 측정 도구 안쪽 */
interface Tool {
  mode: string | null;
  guidesShown: boolean;
  fileKey: string | null;
  guidePts: number[][];
  setGuidesShown(on: boolean): void;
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
  fileBg: boolean;
  charKeysAnywhere: boolean;
  layout: { panelWidth?: number; sheet?: number };
  els: { busy: HTMLElement; start: HTMLElement; notice: HTMLElement; measureBar: HTMLElement; bgBtn: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  openRecent(e: { id: string; name: string }): Promise<void>;
  refreshRecent(): Promise<void>;
  setThemeChoice(choice: 'system' | 'light' | 'dark'): void;
  setFileBackground(on: boolean): void;
  setCharKeysAnywhere(on: boolean): void;
  stepPanelSize(to?: 'min' | 'max'): void;
  toggleMeasure(on?: boolean): void;
}

const SAMPLE = sampleSkpBytes();
/** 측정 도구에 넘기는 파일 지문(32바이트)과 그 열쇠 */
const PRINT = new Uint8Array(32).fill(7).buffer;
const KEY = '07'.repeat(32);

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

/** 최근 문서 카드와 줄(처음 화면) */
const recentCard = (a: Inner): HTMLElement => a.els.start.querySelector<HTMLElement>('section.recent')!;
const recentRows = (a: Inner): { name: string; meta: string; open: HTMLButtonElement }[] =>
  [...a.els.start.querySelectorAll('.recent-row')].map((li) => ({
    name: li.querySelector('.recent-name')?.textContent ?? '',
    meta: li.querySelector('.recent-meta')?.textContent ?? '',
    open: li.querySelector<HTMLButtonElement>('.recent-open')!,
  }));

/** (라) 여는 중 덮개·해석 표시가 남지 않음 */
const idle = (a: Inner, what: string): void => void expect.soft([a.els.busy.hidden, a.busy, a.parsingSeq], `${what} — 여는 중 덮개·해석 표시가 남지 않음`).toEqual([true, false, 0]);

/** (다)·(마) 기본값: 테마는 시스템 설정(흉내 matchMedia — 밝게), 파일 배경·한 글자 단축키·안내 보이기는 켬, 패널 크기는 기억 없음 */
function expectDefaults(a: Inner, root: HTMLElement, label: string): void {
  expect.soft([a.themeStored, a.theme, document.documentElement.dataset.theme], `${label} (다) 테마 기본값`).toEqual([null, 'light', 'light']);
  expect.soft([a.fileBg, a.charKeysAnywhere, a.measureTool?.guidesShown], `${label} (다) 파일 배경·한 글자 단축키·안내 보이기 기본값`).toEqual([true, true, true]);
  expect.soft([a.layout, root.style.getPropertyValue('--panel-w')], `${label} (다) 패널 크기 기본값`).toEqual([{}, '']);
}

/** (다) 설정을 바꾸면 그 창에서는 듣는다(저장소가 막히거나 가득 차도) */
function changeSettings(a: Inner, root: HTMLElement, label: string): void {
  a.setThemeChoice('dark');
  expect.soft([a.themeStored, a.theme, document.documentElement.dataset.theme], `${label} (다) 테마 바꾸기`).toEqual(['dark', 'dark', 'dark']);
  a.setFileBackground(false);
  expect.soft([a.fileBg, a.els.bgBtn.getAttribute('aria-pressed')], `${label} (다) 파일 배경 끄기`).toEqual([false, 'false']);
  a.setCharKeysAnywhere(false);
  expect.soft(a.charKeysAnywhere, `${label} (다) 한 글자 단축키 끄기`).toBe(false);
  a.stepPanelSize();
  expect.soft([a.layout.panelWidth, root.style.getPropertyValue('--panel-w')], `${label} (다) 패널 폭 다음 단계`).toEqual([480, '480px']);
}

/** 「예제 열기」 버튼(box 안 — 처음 화면 또는 제목 막대)을 눌러 예제를 연다 */
async function clickSample(a: Inner, box: Element | null, label: string): Promise<void> {
  const b = [...(box?.querySelectorAll('button') ?? [])].find((x) => (x.textContent ?? '').trim() === '예제 열기');
  expect(b, `${label} 「예제 열기」 버튼`).toBeTruthy();
  const prev = a.doc;
  b!.click();
  await until(() => a.doc !== prev && !a.busy, `${label} 예제를 여는 중`);
  await settle();
  expect.soft([a.doc?.name, a.els.notice.hidden], `${label} (나) 예제 열기 — 알림 없음`).toEqual([SAMPLE_NAME, true]);
  idle(a, `${label} 예제 열기`);
}

/** 고른 파일 열기(파일 고르기·끌어 놓기와 같은 길 — 잘 열면 최근 문서에 남긴다) */
async function openModel(a: Inner, label: string): Promise<void> {
  await a.openFile(new File([SAMPLE as BlobPart], 'model.skp'));
  await settle();
  expect.soft([a.doc?.name, a.els.notice.hidden], `${label} (나) 파일 열기 — 알림 없음`).toEqual(['model.skp', true]);
  idle(a, `${label} 파일 열기`);
}

/** 최근 문서 줄을 눌러 연다(끝날 때까지) */
async function clickRecent(a: Inner, name: string, label: string): Promise<void> {
  const row = recentRows(a).find((r) => r.name === name);
  expect(row, `${label} 최근 문서 줄 ${name}`).toBeTruthy();
  const prev = a.doc;
  row!.open.click();
  await until(() => !a.busy && (a.doc !== prev || !a.els.notice.hidden), `${label} 최근 문서를 여는 중`);
  await settle();
}

/** (라) 최근 문서를 열지 못하면 이미 있는 알림 「"…" 파일을 찾지 못했습니다」, 덮개 없음 */
function expectNotFound(a: Inner, name: string, label: string): void {
  const n = a.els.notice;
  const text = n.textContent ?? '';
  expect.soft([n.hidden, n.getAttribute('role')], `${label} (라) 알림 상자`).toEqual([false, 'alert']);
  expect.soft([text.includes(name), text.includes('파일을 찾지 못했습니다')], `${label} (라) 알림 글(${text})`).toEqual([true, true]);
  idle(a, `${label} 최근 문서 열기`);
}

/** (나)·(다) 줄자 켜고 끄기와 파일별 안내 기억(지문을 받으면 되살리고, 안내를 두면 그 지문으로 기억). 되살린 안내를 돌려준다 */
async function measureAndGuides(a: Inner, label: string): Promise<number[][]> {
  const t = a.measureTool!;
  a.toggleMeasure(true);
  await settle();
  expect.soft([t.mode, a.els.measureBar.hidden], `${label} (나) 줄자 켜기`).toEqual(['tape', false]);
  t.setGuidesShown(false);
  expect.soft(t.guidesShown, `${label} (다) 안내 보이기 끄기`).toBe(false);
  // 파일 지문을 받으면 그 지문으로 기억한 안내를 되살리고 그 열쇠로 기억하기 시작한다(앱은 열 때 해석 워커가 구한 지문을 넘긴다)
  t.openFile(PRINT);
  await until(() => t.fileKey === KEY, `${label} 지문을 받는 중`);
  const restored = t.guidePts.map((p) => [...p]);
  // 안내점 두기(두기 끝 — 더한 뒤 알림이 이 파일 열쇠로 기억한다)
  t.addGuidePoint([1, 2, 3]);
  t.notifyGuides();
  expect.soft([t.guidePts.length - restored.length, t.guidesShown], `${label} (나) 안내점 두기(두면 안내 보이기가 켜짐)`).toEqual([1, true]);
  a.toggleMeasure(false);
  await settle();
  expect.soft(t.mode, `${label} (나) 줄자 끄기`).toBeNull();
  return restored;
}

describe('258차: 실제 앱 — 저장소가 막히거나 가득 차거나 깨져도 열고·보고·재고·설정을 바꾼다', () => {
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
    u.createObjectURL = () => 'blob:r258';
    u.revokeObjectURL = () => {};
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
    // ResizeObserver·matchMedia(jsdom에 없다 — 코어 뷰어·덧그림 층·앱 미디어 질의; 시스템 설정은 밝게)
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
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('막힘(사생활 보호 창·iframe 안 — localStorage·indexedDB에 닿기만 해도 SecurityError): 기본값으로 서고, 최근 문서는 조용한 빈 목록·열기는 알림, 예제·파일 열기·측정·설정 바꾸기', async () => {
    const errs = uncaught.length;
    touched.local = touched.idb = 0;
    useStorage('blocked', 'blocked');
    let root: HTMLElement | undefined;
    try {
      const m = await mountApp();
      const a = m.a;
      root = m.root;
      expect.soft([touched.local > 0, touched.idb > 0], '막힘 — 앱이 두 저장소에 닿아 던짐을 받음').toEqual([true, true]);
      expectDefaults(a, root, '막힘');
      expect.soft([recentCard(a).hidden, recentRows(a).length], '막힘 (라) 최근 문서 — 조용한 빈 목록').toEqual([true, 0]);
      // 최근 문서 열기(공유 받은 파일 주소 ?shared=이름:크기도 같은 길)
      await a.openRecent({ id: recentId('model.skp', SAMPLE.length), name: 'model.skp' });
      await settle();
      expectNotFound(a, 'model.skp', '막힘');
      await clickSample(a, a.els.start, '막힘 처음 화면');
      await openModel(a, '막힘');
      expect.soft([recentCard(a).hidden, recentRows(a).length], '막힘 (라) 남기지 못해도 조용한 빈 목록').toEqual([true, 0]);
      changeSettings(a, root, '막힘');
      expect.soft(await measureAndGuides(a, '막힘'), '막힘 — 되살린 안내 없음').toEqual([]);
    } finally {
      restoreStorage();
      root?.remove();
    }
    expect(uncaught.slice(errs), '막힘 (가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('가득 참(QuotaExceededError — 설정·안내 기억 쓰기, 최근 문서 남기기)과 IndexedDB 열기 onerror·onblocked·versionchange: 잘 연 파일은 그대로 열리고 덮개·알림이 남지 않는다', async () => {
    const errs = uncaught.length;
    const ls = new MemStorage({}, true);
    const idb = new FakeIdb();
    // 첫 열기(처음 화면 목록)는 onerror, 둘째(남기기)는 onblocked — 그 뒤는 열리지만 기록은 저장 공간이 모자라 취소됨
    idb.plan = ['error', 'blocked'];
    idb.quota = true;
    useStorage(ls, idb);
    let root: HTMLElement | undefined;
    try {
      const m = await mountApp();
      const a = m.a;
      root = m.root;
      await until(() => idb.opens.length === 1, '가득 참 — 처음 목록');
      await settle();
      expectDefaults(a, root, '가득 참');
      expect.soft([recentCard(a).hidden, recentRows(a).length], '가득 참 (라) 열지 못한 목록 — 조용한 빈 목록').toEqual([true, 0]);
      await clickSample(a, a.els.start, '가득 참 처음 화면');
      await openModel(a, '가득 참');
      // 남기기: 열기 onblocked → 바이트로 한 번 더 → 열림 → 기록이 QuotaExceededError로 취소 — 연 문서는 그대로
      await until(() => idb.aborts.length === 1, '가득 참 — 최근 문서 남기기');
      await settle();
      expect.soft([idb.opens, idb.aborts], '가득 참 — IndexedDB 열기 셋·취소된 기록 하나').toEqual([['error', 'blocked', 'ok'], ['QuotaExceededError']]);
      expect.soft([a.doc?.name, a.els.notice.hidden, recentCard(a).hidden, idb.rows.size, idb.bytes.size], '가득 참 (나) 남기지 못해도 연 문서 그대로·알림 없음·빈 목록').toEqual(['model.skp', true, true, 0, 0]);
      idle(a, '가득 참 남기기');
      // 다른 탭이 판을 올리면(versionchange) 연결을 닫고 다음 부름이 다시 연다
      idb.db!.onversionchange?.(new Event('versionchange'));
      expect.soft(idb.db!.closed, '가득 참 — versionchange에 연결을 닫음').toBe(true);
      await a.refreshRecent();
      expect.soft([idb.opens.length, recentCard(a).hidden], '가득 참 — 다시 열고 빈 목록').toEqual([4, true]);
      await a.openRecent({ id: recentId('model.skp', SAMPLE.length), name: 'model.skp' });
      await settle();
      expectNotFound(a, 'model.skp', '가득 참');
      expect.soft(a.doc?.name, '가득 참 (라) 열지 못한 최근 문서 — 연 문서 그대로').toBe('model.skp');
      const sets = ls.sets;
      changeSettings(a, root, '가득 참');
      expect.soft(await measureAndGuides(a, '가득 참'), '가득 참 — 되살린 안내 없음').toEqual([]);
      expect.soft([ls.sets > sets, ls.map.size], '가득 참 — 쓰기를 해 봤고(모두 QuotaExceededError) 남은 값 없음').toEqual([true, 0]);
    } finally {
      restoreStorage();
      root?.remove();
    }
    expect(uncaught.slice(errs), '가득 참 (가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });

  it('깨짐(설정·안내 기억이 다른 꼴, 최근 문서 기록이 다른 꼴·범위 밖 시각·바이트가 다른 꼴·옛 판 바이트): 기본값으로 쓰고 쓸 수 있는 것만 보이며 깨진 줄은 지운다', async () => {
    const errs = uncaught.length;
    const ls = new MemStorage({
      [THEME_KEY]: 'purple',
      [FILE_BACKGROUND_KEY]: 'maybe',
      [CHAR_KEYS_KEY]: '{}',
      // JSON이 아님(잘림)
      [LAYOUT_KEY]: '{"panelWidth": 480, "sheet":',
      [GUIDES_SHOWN_KEY]: 'null',
      // 그 지문 항목: 수가 아닌 좌표·길이 0 방향·숨긴 번호가 다른 꼴, 다른 항목: 열쇠 꼴이 아님·시각이 수가 아님
      [GUIDE_STORE_KEY]: JSON.stringify({
        v: 1,
        files: { [KEY]: { t: 1, p: [[1, 'x', 3], [4, 5, 6]], l: [[0, 0, 0, 0, 0, 0]], hp: 'bad' }, short: { t: 2, p: [], l: [] }, ['f'.repeat(64)]: { t: 'old', p: [], l: [] } },
      }),
    });
    const idb = new FakeIdb();
    idb.stores.add(RECENT_STORE).add(RECENT_DATA_STORE);
    const now = Date.now();
    const n = SAMPLE.length;
    const keep = (id: string, row: Record<string, unknown>, data: unknown): void => {
      idb.rows.set(id, { id, ...row });
      idb.bytes.set(id, data);
    };
    // 옛 판 꼴(바이트 — ArrayBuffer), 바이트가 다른 꼴(글), 범위 밖 시각(날짜로 나타낼 수 없음), 꼴이 다른 줄 셋(이름·크기·시각)
    keep(recentId('old.skp', n), { name: 'old.skp', size: n, time: now - 5 * 60_000 }, SAMPLE.slice().buffer);
    keep(recentId('gone.skp', 10), { name: 'gone.skp', size: 10, time: now - 3_600_000 }, 'not bytes');
    keep(recentId('far.skp', n), { name: 'far.skp', size: n, time: -1e20 }, new Blob([SAMPLE as BlobPart]));
    keep('bad-name', { name: 5, size: 1, time: now }, new Blob(['x']));
    keep('bad-size', { name: 'bad-size.skp', size: 'big', time: now }, new Blob(['x']));
    keep('bad-time', { name: 'bad-time.skp', size: 1, time: Number.NaN }, new Blob(['x']));
    useStorage(ls, idb);
    let root: HTMLElement | undefined;
    try {
      const m = await mountApp();
      const a = m.a;
      root = m.root;
      await until(() => idb.reads >= 1, '깨짐 — 처음 목록');
      await settle();
      expectDefaults(a, root, '깨짐');
      // (마) 꼴이 다른 줄은 빼고, 범위 밖 시각은 빈 시각 글(「NaN」이 아님)
      const rows = recentRows(a);
      expect.soft(rows.map((r) => r.name), '깨짐 (마) 쓸 수 있는 줄만').toEqual(['old.skp', 'gone.skp', 'far.skp']);
      expect.soft(rows.filter((r) => /NaN|Invalid/.test(r.meta)).map((r) => `${r.name}: ${r.meta}`), '깨짐 (마) 범위 밖 시각').toEqual([]);
      // 바이트가 다른 꼴인 줄: 이미 있는 알림, 덮개 없음, 다시 그린 목록에서 그 줄이 빠진다(깨진 기록은 없음으로)
      const reads = idb.reads;
      await clickRecent(a, 'gone.skp', '깨짐');
      expectNotFound(a, 'gone.skp', '깨짐');
      await until(() => idb.reads >= reads + 2, '깨짐 — 목록 다시 그리기');
      await settle();
      expect.soft([recentRows(a).map((r) => r.name), idb.rows.has(recentId('gone.skp', 10))], '깨짐 (마) 바이트가 없는 줄은 지움').toEqual([['old.skp', 'far.skp'], false]);
      // 옛 판 꼴(바이트로 둔 줄)은 연다
      await clickRecent(a, 'old.skp', '깨짐');
      expect.soft([a.doc?.name, a.els.notice.hidden], '깨짐 (나) 옛 판 꼴 최근 문서 열기').toEqual(['old.skp', true]);
      idle(a, '깨짐 최근 문서 열기');
      await clickSample(a, root.querySelector('header.titlebar'), '깨짐 제목 막대');
      await openModel(a, '깨짐');
      await until(() => recentRows(a)[0]?.name === 'model.skp', '깨짐 — 최근 문서 남기기');
      expect.soft(recentRows(a).map((r) => r.name), '깨짐 (나) 깨진 줄 곁에서도 남김').toEqual(['model.skp', 'old.skp', 'far.skp']);
      changeSettings(a, root, '깨짐');
      // (마) 깨진 안내 기억: 꼴이 맞는 안내만 되살리고(수가 아닌 좌표·길이 0 방향은 뺌), 다시 쓸 때 꼴이 다른 항목은 버린다
      expect.soft(await measureAndGuides(a, '깨짐'), '깨짐 (마) 되살린 안내').toEqual([[4, 5, 6]]);
      const saved = JSON.parse(ls.map.get(GUIDE_STORE_KEY) ?? 'null') as { v: number; files: Record<string, { p: number[][]; l: number[][] }> } | null;
      expect.soft([saved?.v, Object.keys(saved?.files ?? {}), saved?.files[KEY]?.p, saved?.files[KEY]?.l], '깨짐 (마) 다시 쓴 안내 기억').toEqual([1, [KEY], [[4, 5, 6], [1, 2, 3]], []]);
      // 바꾼 설정은 바른 꼴로 다시 쓴다(깨진 값 대신)
      expect.soft([THEME_KEY, FILE_BACKGROUND_KEY, CHAR_KEYS_KEY, LAYOUT_KEY].map((k) => ls.map.get(k)), '깨짐 (마) 설정을 바른 꼴로 다시 씀').toEqual(['dark', '0', '0', JSON.stringify({ panelWidth: 480 })]);
    } finally {
      restoreStorage();
      root?.remove();
    }
    expect(uncaught.slice(errs), '깨짐 (가) 잡히지 않은 예외·약속 거부').toEqual([]);
  });
});
