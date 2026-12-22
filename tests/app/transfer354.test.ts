// @vitest-environment jsdom
/**
 * 354차 (A): 창↔워커 큰 자료 복제·옮김 감사(NC 340·STEP 351·DWG 462차와 같은 주제 — 표 .runtime/r354/transfer-table.md).
 * 큰 자료(파일 바이트·풀린 바이트·해석 결과 배열·그림·지문)가 창과 워커 사이를 postMessage로 오갈 때 ① 옮김 목록 없이 복제로 두 벌 생기지 않는지,
 * ② 옮긴(떼어져 byteLength 0) 버퍼를 보낸 쪽이 다시 읽지 않는지(같은 파일 다시 열기·최근 문서 다시 열기가 같은 장면), ③ 같은 큰 자료를 두 번 보내지 않는지 본다.
 * SKP 판정(354차): 창 → 워커는 모두 파일 Blob(손잡이 — 복제해도 바이트 복사 아님), 워커 → 창은 모두 옮김(해석 결과 collectTransfers·지문·손질 그림·풀린 조각) —
 * 고친 것 0. 옮김 목록 판정의 instanceof는 모두 워커 안(받은 메시지는 그 워커 영역으로 풀린다 — 다른 창 배열이 들어올 길 없음, 자동화 API는 바이트를 받지 않음).
 * (가) 소스 표: src의 postMessage 자리(감싼 post·send 포함)마다 옮김 목록 유무가 표와 같다(새 자리는 판정과 함께 표에 더해야 통과).
 * (나) 실제 앱(SkpViewerApp.mount + 실제 코어 뷰어 — 가짜 WebGL2, 해석 워커는 실제 모듈을 같은 스레드에서 — cancel349 꼴): 흉내 postMessage가 메시지 안
 *   ArrayBuffer·형식 배열을 모두 훑어 옮긴 바이트·복제한 바이트를 세고, 옮김 목록의 버퍼는 ArrayBuffer.prototype.transfer로 보낸 쪽에서 떼어 받는 쪽 영역의
 *   생성자로 다시 담는다(NC 340 시험 흠 — 받는 쪽 영역). 큰 버퍼는 만들지 않는다(작은 예제 파일로 파일 바이트당 배수만).
 * (다) 큰 모형 지문 워커·문맥 복구 손질 워커 길(ParseClient·recolorJob + 흉내 워커): 요청은 Blob뿐이고 두 워커에 같은 파일 Blob(손잡이 하나), 지문은 옮김.
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 앱이 기다리지 않고 받는 조각은 미리 받고(5번), 파일 끝에 가짜·문서를 되돌린다(18·19번 — 시계는 공용 설정).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { ParseClient } from '../../src/app/client';
import { collectTransfers } from '../../src/app/protocol';
import { recolorJob } from '../../src/app/release';
import { RecentStore, recentId, type RecentData, type RecentEntry } from '../../src/app/recent';

const ROOT = resolve(__dirname, '../..');

// ───────────────────────── 옮김 흉내·셈 ─────────────────────────

interface Tally {
  msgs: number;
  /** 옮긴 바이트 */
  moved: number;
  /** 복제한 바이트(구조적 복제는 형식 배열의 버퍼 전체를 복사한다) */
  cloned: number;
  /** 실은 Blob 수(손잡이 — 바이트 복사 아님) */
  blobs: Blob[];
  /** 보낸 쪽에서 떼어 낸 버퍼(② — 흉내가 정말 떼었는지) */
  gone: ArrayBuffer[];
  /** 이 길에서 보낸 버퍼(③ 두 번 보냄) */
  sent: Set<ArrayBuffer>;
  bad: string[];
}
const fresh = (): Tally => ({ msgs: 0, moved: 0, cloned: 0, blobs: [], gone: [], sent: new Set(), bad: [] });
let tally = fresh();

const tagOf = (v: unknown): string => Object.prototype.toString.call(v).slice(8, -1);
type ViewCtor = new (b: ArrayBuffer, offset: number, length: number) => ArrayBufferView;
const detached = (b: ArrayBuffer): boolean => (b as unknown as { detached: boolean }).detached;

/**
 * postMessage 흉내: 받는 쪽에 줄 값을 만든다(옮김 목록의 버퍼는 보낸 쪽에서 떼어 옮기고, 그 밖 버퍼는 복사 — 브라우저의 구조적 복제처럼).
 * 형식 배열은 받는 쪽(이 시험 영역)의 생성자로 다시 담는다. Blob·그 밖 객체는 그대로(손잡이)
 */
function carry(data: unknown, transfer: readonly unknown[], what: string): unknown {
  tally.msgs++;
  const list = new Set<unknown>(transfer);
  for (const x of transfer) if (tagOf(x) !== 'ArrayBuffer' && tagOf(x) !== 'ImageBitmap') tally.bad.push(`${what}: 옮김 목록에 ${tagOf(x)}(브라우저는 DataCloneError)`);
  const done = new Map<ArrayBuffer, ArrayBuffer>();
  const buf = (b: ArrayBuffer): ArrayBuffer => {
    let out = done.get(b);
    if (out) return out;
    if (tally.sent.has(b)) tally.bad.push(`${what} ③: 같은 버퍼(${b.byteLength} B)를 두 번 보냄`);
    tally.sent.add(b);
    if (detached(b)) tally.bad.push(`${what} ②: 떼어진 버퍼를 다시 보냄`);
    if (list.has(b)) {
      tally.moved += b.byteLength;
      out = (b as unknown as { transfer(): ArrayBuffer }).transfer();
      tally.gone.push(b);
    } else {
      tally.cloned += b.byteLength;
      if (b.byteLength) tally.bad.push(`${what} ①: 옮김 목록 밖 버퍼 ${b.byteLength} B를 복제`);
      out = b.slice(0);
    }
    done.set(b, out);
    return out;
  };
  const seen = new Map<object, unknown>();
  const copy = (v: unknown): unknown => {
    if (v === null || typeof v !== 'object') return v;
    if (seen.has(v)) return seen.get(v);
    const tag = tagOf(v);
    if (tag === 'ArrayBuffer') return buf(v as ArrayBuffer);
    if (ArrayBuffer.isView(v)) {
      const C = (globalThis as unknown as Record<string, ViewCtor>)[tag]!;
      // 자리·길이는 떼기 전에 읽는다(떼어진 버퍼의 보기는 둘 다 0)
      const at = v.byteOffset;
      const len = tag === 'DataView' ? v.byteLength : (v as Uint8Array).length;
      const out = new C(buf(v.buffer as ArrayBuffer), at, len);
      seen.set(v, out);
      return out;
    }
    if (v instanceof Blob) {
      tally.blobs.push(v);
      return v;
    }
    if (Array.isArray(v)) {
      const out: unknown[] = [];
      seen.set(v, out);
      for (const x of v) out.push(copy(x));
      return out;
    }
    const proto: unknown = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) return v;
    const out: Record<string, unknown> = {};
    seen.set(v, out);
    for (const [k, x] of Object.entries(v)) out[k] = copy(x);
    return out;
  };
  const out = copy(data);
  // 목록에 있는데 메시지에 없는 버퍼도 떼어진다
  for (const x of transfer) if (tagOf(x) === 'ArrayBuffer' && !done.has(x as ArrayBuffer)) buf(x as ArrayBuffer);
  return out;
}

/** 값 안의 떼어진 버퍼 수(창이 쥔 문서 — 0이어야) */
function detachedIn(v: unknown, seen = new Set<object>()): number {
  if (v === null || typeof v !== 'object' || seen.has(v)) return 0;
  seen.add(v);
  if (tagOf(v) === 'ArrayBuffer') return detached(v as ArrayBuffer) ? 1 : 0;
  if (ArrayBuffer.isView(v)) return detachedIn(v.buffer, seen);
  if (v instanceof Blob) return 0;
  let n = 0;
  for (const x of Array.isArray(v) ? v : Object.values(v)) n += detachedIn(x, seen);
  return n;
}

// ───────────────────────── (가) 소스 표 ─────────────────────────

type Kind = '옮김' | '빈 목록' | '없음' | '꼴';
interface Site {
  file: string;
  /** 그 줄에 든 글 */
  at: string;
  kind: Kind;
  /** 같은 글 줄 수(기본 1) */
  n?: number;
  why: string;
}
/** postMessage 자리(감싼 post·send 포함) — 판정과 까닭(.runtime/r354/transfer-table.md) */
const TABLE: Site[] = [
  { file: 'src/inflatepipe.ts', at: 'postMessage(message: unknown, transfer: Transferable[]): void', kind: '꼴', why: 'PipePort 꼴 — 늘 옮김 목록을 받는다' },
  { file: 'src/inflatepipe.ts', at: "port.postMessage({ type: 'chunk', bytes }", kind: '옮김', why: '풀린 조각(PIPE_BLOCK) — 보낸 뒤 새 버퍼를 잡는다(끝 조각은 그 버퍼째 옮김 — 복사 아님)' },
  { file: 'src/inflatepipe.ts', at: "port.postMessage({ type: 'end', ok }", kind: '빈 목록', why: '끝 알림(작음)' },
  { file: 'src/inflatepipe.ts', at: "worker.postMessage({ type: 'credit', n: 1 }", kind: '빈 목록', why: '흐름 조절(작음)' },
  { file: 'src/inflatepipe.ts', at: "worker.postMessage({ type: 'start', blob: file.blob", kind: '빈 목록', why: '파일 Blob과 자리 — Blob은 복제해도 바이트 복사 아님' },
  { file: 'src/inflatepipe.ts', at: 'await send(buf);', kind: '옮김', why: 'send가 [bytes.buffer]로 옮긴다' },
  { file: 'src/inflatepipe.ts', at: 'await send(buf.subarray(0, n));', kind: '옮김', why: '끝 조각(send)' },
  { file: 'src/app/client.ts', at: 'w.postMessage(req);', kind: '없음', why: 'ParseRequest·MeshRequest(SKP STL 변환 쪽 — open과 한 길 send) — 파일 Blob·File(워커가 필요한 자리만 읽는다)' },
  { file: 'src/app/client.ts', at: "w.postMessage({ type: 'defer' }", kind: '없음', why: 'DeferNotice(작음)' },
  { file: 'src/app/client.ts', at: 'pw.postMessage(req);', kind: '없음', why: 'PrintRequest — 해석 워커에 준 것과 같은 파일 Blob(손잡이 하나)' },
  { file: 'src/app/release.ts', at: 'w.postMessage(msg);', kind: '없음', why: 'RecolorRequest — 쥔 무늬 Blob(prepareRelease가 바이트를 Blob으로 바꾸고 지움 — 두 벌 아님)' },
  { file: 'src/worker/recolor.worker.ts', at: 'ctx.postMessage(msg, transfer)', kind: '옮김', why: 'post 감싸개' },
  { file: 'src/worker/recolor.worker.ts', at: "post({ id: req.id, type: 'recolored', result }, moved)", kind: '옮김', why: '손질 ImageBitmap·견본 PNG 버퍼' },
  { file: 'src/worker/recolor.worker.ts', at: "post({ id: req.id, type: 'error'", kind: '없음', why: '오류 글' },
  { file: 'src/worker/parse.worker.ts', at: 'ctx.postMessage(msg, transfer);', kind: '옮김', why: 'post 감싸개' },
  // SKP STL 변환 쪽 'mesh' 요청: 진행·오류는 열기와 같은 꼴(둘째 자리), 결과는 STL·OBJ 바이트 하나를 옮긴다(장면·그림은 보내지 않는다)
  { file: 'src/worker/parse.worker.ts', at: "post({ id: req.id, type: 'progress'", kind: '없음', n: 3, why: '진행(작음 — 같은 단계 글은 40 ms마다)' },
  { file: 'src/worker/parse.worker.ts', at: "post({ id: req.id, type: 'error', message: failText(e) });", kind: '없음', n: 4, why: '오류 글' },
  // 561차 앞 판과 견주기: 결과는 달라진 줄과 덧그림의 좌표 배열 — 배열은 옮긴다(두 파일의 장면·그림은 보내지 않는다)
  { file: 'src/worker/parse.worker.ts', at: "post({ id: req.id, type: 'compare', result }, collectTransfers(result));", kind: '옮김', why: '덧그림 그물·선의 좌표와 자리 번호 버퍼' },
  { file: 'src/worker/parse.worker.ts', at: "post({ id: req.id, type: 'mesh', result }", kind: '옮김', why: '삼각형 파일 — STL·OBJ 바이트 버퍼를 옮긴다(넣을 삼각형이 없으면 빈 버퍼라 목록도 빈다)' },
  { file: 'src/worker/parse.worker.ts', at: 'post(done, collectTransfers(result));', kind: '옮김', why: '해석 결과 — 장면 배열·그림 모두(보내기 전에 isBigScene을 가름)' },
  { file: 'src/worker/parse.worker.ts', at: 'post(done);', kind: '없음', why: '옮김이 막힐 때만 복제로(드묾 — 그때는 두 벌, 결과를 잃지 않으려고 둠)' },
  { file: 'src/worker/parse.worker.ts', at: "post({ id: req.id, type: 'print', digest }", kind: '옮김', why: '지문 32 B' },
  { file: 'src/worker/print.worker.ts', at: 'ctx.postMessage(msg, digest ? [digest] : [])', kind: '옮김', why: '지문 32 B' },
];
const SRC = (readdirSync(join(ROOT, 'src'), { recursive: true }) as string[])
  .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
  .map((f) => `src/${f.split(sep).join('/')}`)
  .sort();
/** 줄의 call( 자리 인자들(맨 위 쉼표로 나눔 — 이 저장소의 자리는 모두 한 줄) */
function args(line: string, at: number): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  let quote = '';
  for (let i = line.indexOf('(', at) + 1; i < line.length; i++) {
    const c = line[i]!;
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '(' || c === '[' || c === '{') depth++;
    else if (c === ')' || c === ']' || c === '}') {
      if (depth === 0) break;
      depth--;
    } else if (c === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += c;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function kindOf(line: string, at: number, wrapper: string): Kind {
  if (wrapper === 'send') return '옮김';
  if (/\(\s*message:\s*unknown/.test(line)) return '꼴';
  const a = args(line, at);
  return a.length < 2 ? '없음' : a[1] === '[]' ? '빈 목록' : '옮김';
}

// ───────────────────────── 실제 앱 흉내(해석 워커는 실제 모듈 — 같은 스레드) ─────────────────────────

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
}
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지(그림 틀도 돌림), 마감 5초(공용 규칙 13번) */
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
      frame();
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

/** 워커 쪽 답은 요청 id로 그 요청을 넘긴 흉내 워커에 */
const route = new Map<number, FakeWorker>();
/** 워커 쪽 self 흉내(해석 워커 모듈이 맨 위에서 const ctx = self로 쥔다) — 답은 옮김 흉내를 거친다 */
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  onmessageerror: null as unknown,
  postMessage(data: unknown, transfer: readonly unknown[] = []): void {
    const moved = carry(data, transfer, `해석→창 ${(data as { type?: string }).type}`);
    const w = route.get((data as { id?: number }).id ?? -1);
    if (w) setTimeout(() => w.deliver(moved), 0);
  },
  addEventListener: (): void => undefined,
};
/** 흉내 워커: 보통은 해석 워커(실제 모듈)로 넘기고, script가 있으면(다) 그 각본이 답한다. 풀기 워커는 만들지 못한다(같은 스레드로 푼다) */
class FakeWorker {
  static script: ((w: FakeWorker, data: unknown) => void) | null = null;
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  onmessageerror: ((ev: Event) => void) | null = null;
  terminated = false;
  readonly url: string;
  constructor(url: URL | string) {
    this.url = String(url);
    if (!FakeWorker.script && !this.url.includes('parse.worker')) throw new Error('이 시험의 앱 길은 해석 워커만 흉내 낸다');
  }
  postMessage(data: unknown, transfer: readonly unknown[] = []): void {
    if (this.terminated) return;
    const moved = carry(data, transfer, `창→${this.url.replace(/^.*\/(\w+)\.worker.*$/, '$1')} ${(data as { type?: string }).type}`);
    if (FakeWorker.script) return FakeWorker.script(this, moved);
    const id = (moved as { id?: number }).id;
    if (typeof id === 'number') route.set(id, this);
    setTimeout(() => void scope.onmessage?.({ data: moved } as MessageEvent), 0);
  }
  deliver(data: unknown): void {
    if (!this.terminated) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.terminated = true;
  }
}

/** 최근 문서 저장소 흉내(jsdom에 IndexedDB가 없다 — cancel349 꼴) */
class MemBackend {
  rows = new Map<string, RecentEntry>();
  bytes = new Map<string, Blob>();
  async entries(): Promise<RecentEntry[]> {
    return [...this.rows.values()].map((e) => ({ ...e }));
  }
  async put(entry: RecentEntry, data: RecentData): Promise<void> {
    this.rows.set(entry.id, { ...entry });
    this.bytes.set(entry.id, data instanceof Blob ? data : new Blob([data]));
  }
  async touch(entry: RecentEntry): Promise<void> {
    this.rows.set(entry.id, { ...entry });
  }
  async data(id: string): Promise<Blob | null> {
    return this.bytes.get(id) ?? null;
  }
  async dataKeys(): Promise<string[]> {
    return [...this.bytes.keys()];
  }
  async remove(ids: readonly string[]): Promise<void> {
    for (const id of ids) {
      this.rows.delete(id);
      this.bytes.delete(id);
    }
  }
  async clear(): Promise<void> {
    this.rows.clear();
    this.bytes.clear();
  }
}

interface Scene {
  meshes: { positions: ArrayLike<number> }[];
  lines: unknown[];
}
interface Inner {
  doc: { name: string; scene: Scene } | null;
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  docPrint: Promise<ArrayBuffer | null> | null;
  recent: unknown;
  els: { busy: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<boolean>;
  openFirst(files: Iterable<File>): Promise<boolean>;
  openRecent(e: { id: string; name: string }): Promise<void>;
}

const SAMPLE = sampleSkpBytes();
const mem = new MemBackend();
const undo: (() => void)[] = [];
const uncaught: string[] = [];
let a: Inner;
let baseShape = '';
const idle = (): boolean => a.els.busy.hidden && !a.busy && a.parsingSeq === 0;
const shape = (): string => {
  const s = a.doc!.scene;
  return `그물 ${s.meshes.length}·선 ${s.lines.length}·정점 값 ${s.meshes.reduce((n, m) => n + m.positions.length, 0)}`;
};

/** 모듈을 불러오는 동안만 self를 흉내 칸으로 */
async function withSelf<T>(load: () => Promise<T>): Promise<T> {
  const desc = Object.getOwnPropertyDescriptor(globalThis, 'self');
  Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
  try {
    return await load();
  } finally {
    if (desc) Object.defineProperty(globalThis, 'self', desc);
    else Reflect.deleteProperty(globalThis, 'self');
  }
}

/** 열기 하나를 끝까지(문서·덮개·지문까지) */
async function openDone(start: () => Promise<unknown>, name: string): Promise<void> {
  let ended = false;
  start().then(
    () => void (ended = true),
    (e: unknown) => void uncaught.push(`열기 거부: ${String(e)}`),
  );
  try {
    await until(() => ended && a.doc?.name === name && idle(), `${name} 여는 중`);
  } catch (e) {
    const notice = (a.els as unknown as { notice: HTMLElement }).notice.textContent ?? '';
    throw new Error(`${String(e)} — 끝남 ${ended}·문서 ${a.doc?.name}·알림 「${notice}」·흉내 어김 ${tally.bad.join(' / ')}·예외 ${uncaught.join(' / ')}`);
  }
  await a.docPrint;
  await settle();
}

beforeAll(async () => {
  await withSelf(() => import('../../src/worker/parse.worker'));
  expect(typeof scope.onmessage).toBe('function');
  // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·속성 사전 칸·그림 저장·단축키)을 미리 받아 둔다(공용 규칙 5 — 모두 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  await import('../../src/app/measure');
  await import('../../src/app/dimmarks');
  await import('../../src/app/attrview');
  await import('../../src/app/exporter');
  await import('../../src/app/shortcuts');
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (media: string) => ({ matches: false, media, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++frameId, cb);
    return frameId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => void frames.delete(id));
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
  // jsdom Blob에는 arrayBuffer가 없다(해석기가 blob.slice().arrayBuffer()로 읽는다 — FileReader로)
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
  u.createObjectURL = () => 'blob:r354';
  u.revokeObjectURL = () => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
  const onRejection = (r: unknown): void => void uncaught.push(`약속 거부: ${String(r)}`);
  const onException = (e: unknown): void => void uncaught.push(`예외: ${String(e)}`);
  const onWin = (e: Event): void => void uncaught.push(`창: ${String((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e)}`);
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);
  window.addEventListener('error', onWin);
  window.addEventListener('unhandledrejection', onWin);
  undo.push(() => {
    process.off('unhandledRejection', onRejection);
    process.off('uncaughtException', onException);
    window.removeEventListener('error', onWin);
    window.removeEventListener('unhandledrejection', onWin);
  });
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  a.recent = new RecentStore(mem);
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await settle();
  await openDone(() => a.openFile(new File([SAMPLE as BlobPart], 'base354.skp')), 'base354.skp');
  baseShape = shape();
});
afterAll(() => {
  FakeWorker.script = null;
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
});

describe('354차 (A) 창↔워커 큰 자료 — 복제 대신 옮김', () => {
  it('(가) 소스 표: src의 postMessage 자리(감싼 post·send 포함)마다 옮김 목록 유무가 표와 같고, 옮김 목록을 만드는 collectTransfers는 워커 안에서만, Worker를 만드는 파일은 셋', () => {
    const bad: string[] = [];
    const hits = new Map<Site, number>();
    const workers: string[] = [];
    const collectors: string[] = [];
    for (const file of SRC) {
      const lines = readFileSync(join(ROOT, file), 'utf8').split('\n');
      if (lines.some((l) => /\bnew Worker\(/.test(l))) workers.push(file);
      if (file !== 'src/app/protocol.ts' && lines.some((l) => /\bcollectTransfers\b/.test(l) && !/^\s*(?:\/\/|\*)/.test(l))) collectors.push(file);
      lines.forEach((line, i) => {
        if (/^\s*(?:\/\/|\*|\/\*)/.test(line)) return;
        const found: { at: number; wrapper: string }[] = [];
        for (const m of line.matchAll(/\bpostMessage\(/g)) found.push({ at: m.index, wrapper: 'postMessage' });
        if (/worker\/(?:parse|recolor)\.worker\.ts$/.test(file)) for (const m of line.matchAll(/(?<![\w$.])post\(/g)) if (!/function\s+$/.test(line.slice(0, m.index))) found.push({ at: m.index, wrapper: 'post' });
        if (file === 'src/inflatepipe.ts') for (const m of line.matchAll(/(?<![\w$.])send\(/g)) found.push({ at: m.index, wrapper: 'send' });
        for (const f of found) {
          // 가장 긴 글이 맞는 줄(「w.postMessage(req);」는 「pw.postMessage(req);」 안에도 있다)
          const site = TABLE.filter((s) => s.file === file && line.includes(s.at)).sort((x, y) => y.at.length - x.at.length)[0];
          if (!site) {
            bad.push(`${file}:${i + 1} 표에 없는 자리 「${line.trim()}」 — 무엇을 싣는지·옮김 목록을 판정해 표에`);
            continue;
          }
          hits.set(site, (hits.get(site) ?? 0) + 1);
          const kind = kindOf(line, f.at, f.wrapper);
          if (kind !== site.kind) bad.push(`${file}:${i + 1} 옮김 목록 「${kind}」 — 표는 「${site.kind}」(${site.why})`);
        }
      });
    }
    for (const s of TABLE) if ((hits.get(s) ?? 0) !== (s.n ?? 1)) bad.push(`${s.file} 「${s.at}」 ${hits.get(s) ?? 0}자리 — 표는 ${s.n ?? 1}`);
    if (workers.join(' ') !== 'src/app/client.ts src/app/release.ts src/worker/parse.worker.ts') bad.push(`Worker를 만드는 파일 ${workers.join(' ')} — 새 워커는 이 표에 옮김 판정과 함께`);
    if (collectors.some((f) => !f.startsWith('src/worker/'))) bad.push(`collectTransfers를 워커 밖에서 씀(${collectors.join(' ')}) — 다른 창 배열이면 instanceof ArrayBuffer가 놓친다(ArrayBuffer.isView·태그로)`);
    // send는 늘 옮긴다(감싼 자리 판정의 근거)
    const pipe = readFileSync(join(ROOT, 'src/inflatepipe.ts'), 'utf8');
    if (!/const send = async \(bytes: Uint8Array\)[^]*?postMessage\(\{ type: 'chunk', bytes \}[^)]*\[bytes\.buffer as ArrayBuffer\]\)/.test(pipe)) bad.push('inflatepipe send가 조각 버퍼를 옮기지 않음');
    console.info(`옮김354 | 소스 자리 ${TABLE.reduce((n, s) => n + (s.n ?? 1), 0)} — ${(['옮김', '빈 목록', '없음', '꼴'] as const).map((k) => `${k} ${TABLE.filter((s) => s.kind === k).reduce((n, s) => n + (s.n ?? 1), 0)}`).join('·')}`);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('(나) 실제 앱 — 파일 열기·여러 파일 놓기·같은 파일 다시 열기·최근 문서 다시 열기: ① 복제 바이트 0(창→워커는 Blob뿐) ② 보낸 쪽 버퍼를 떼어도 다시 열기가 같은 장면·창의 문서 배열은 온전 ③ 같은 버퍼 두 번 0', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const file = new File([SAMPLE as BlobPart], 'a354.skp');
    const paths: [string, () => Promise<unknown>, string][] = [
      ['파일 열기', () => a.openFile(file), 'a354.skp'],
      ['여러 파일 놓기', () => a.openFirst([new File([SAMPLE as BlobPart], 'b354.skp'), new File([SAMPLE as BlobPart], 'c354.skp')]), 'b354.skp'],
      ['같은 파일 다시 열기', () => a.openFile(file), 'a354.skp'],
      ['최근 문서 다시 열기', () => a.openRecent({ id: recentId('a354.skp', SAMPLE.length), name: 'a354.skp' }), 'a354.skp'],
    ];
    for (const [job, start, name] of paths) {
      if (job === '최근 문서 다시 열기') await until(() => mem.bytes.has(recentId('a354.skp', SAMPLE.length)), '최근 문서에 넣음');
      tally = fresh();
      await openDone(start, name);
      const t = tally;
      bad.push(...t.bad.map((b) => `${job}: ${b}`));
      if (!t.moved) bad.push(`${job}: 옮긴 바이트 0 — 해석 결과가 오지 않음`);
      if (!t.blobs.length) bad.push(`${job}: 창→해석 요청에 파일 Blob 없음`);
      if (t.gone.some((b) => !detached(b))) bad.push(`${job}: 흉내가 보낸 쪽 버퍼를 떼지 못함(시험 틀)`);
      const left = detachedIn(a.doc?.scene);
      if (left) bad.push(`${job} ②: 창이 쥔 문서에 떼어진 버퍼 ${left}개`);
      if (shape() !== baseShape) bad.push(`${job} ②: 장면 ${shape()} — 처음 ${baseShape}`);
      console.info(`옮김354 | ${job} | 메시지 ${t.msgs} | 옮김 ${t.moved} B(파일 ${SAMPLE.length} B의 ${(t.moved / SAMPLE.length).toFixed(2)}배) | 복제 ${t.cloned} B | Blob ${t.blobs.length}`);
    }
    if (uncaught.length > errs) bad.push(`잡히지 않은 예외 ${uncaught.slice(errs).join(' / ')}`);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('(다) 큰 모형 지문 워커·문맥 복구 손질 워커: 요청은 Blob뿐(바이트 복제 0)이고 해석·지문 두 워커에 같은 파일 Blob 하나, 지문은 옮김', async () => {
    const bad: string[] = [];
    const got: { url: string; data: { id?: number; type?: string; file?: Blob; textures?: { blob: Blob }[] } }[] = [];
    const blob = new Blob([SAMPLE as BlobPart]);
    FakeWorker.script = (w, data) => {
      const d = data as (typeof got)[number]['data'];
      got.push({ url: w.url, data: d });
      if (d.type === 'open') {
        const result = { scene: { meshes: [{ positions: new Float32Array(9) }], lines: [] }, ms: 1 };
        const done = carry({ id: d.id, type: 'done', result, separatePrint: true }, collectTransfers(result), '해석→창 done');
        setTimeout(() => w.deliver(done), 0);
      } else if (d.type === 'print') {
        const digest = new Uint8Array(32).buffer;
        const msg = carry({ id: d.id, type: 'print', digest }, [digest], '지문→창 print');
        setTimeout(() => w.deliver(msg), 0);
      } else if (d.type === 'recolor') setTimeout(() => w.deliver({ id: 1, type: 'recolored', result: { textures: [], ms: 1 } }), 0);
    };
    try {
      tally = fresh();
      const client = new ParseClient();
      const res = await client.open('big354.skp', blob);
      const digest = await res.print;
      client.dispose();
      const files = got.filter((g) => g.data.file).map((g) => `${g.url.replace(/^.*\/(\w+)\.worker.*$/, '$1')}:${g.data.file === blob ? '같은 Blob' : '다른 것'}`);
      if (files.join(' ') !== 'parse:같은 Blob print:같은 Blob') bad.push(`큰 모형 ③: 워커에 넘긴 파일 ${files.join(' ')} — 해석·지문에 같은 Blob 하나`);
      if (digest?.byteLength !== 32) bad.push(`지문 ${digest?.byteLength} B — 옮겨 받은 32 B`);
      const held = { id: 't', blob: new Blob([new Uint8Array(16)]), info: {} as never };
      const job = recolorJob(() => new FakeWorker('../worker/recolor.worker.ts') as unknown as Worker, { textures: [held], textureLimit: 1024, swatches: true });
      await job.done;
      const rq = got.find((g) => g.data.type === 'recolor');
      if (rq?.data.textures?.[0]?.blob !== held.blob) bad.push('손질 요청에 쥔 무늬 Blob이 그대로 가지 않음');
      bad.push(...tally.bad);
      if (tally.cloned) bad.push(`복제 ${tally.cloned} B — 0이어야`);
      console.info(`옮김354 | 큰 모형 지문·손질 | 메시지 ${tally.msgs} | 옮김 ${tally.moved} B | 복제 ${tally.cloned} B | Blob ${tally.blobs.length}`);
    } finally {
      FakeWorker.script = null;
    }
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});
