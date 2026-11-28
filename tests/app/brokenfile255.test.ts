// @vitest-environment jsdom
/**
 * 255차: 망가진·잘린 파일 견딤 감사(STEP 253차와 같은 주제 — 기능 쪽 견딤).
 * 기준: 사용자가 연 SKP 파일이 망가졌거나(잘림·쓰레기 바이트·빈 파일·다른 형식·이름만 .skp·셈 칸이 터무니없이 큰 머리) 이상해도 앱은
 * (가) 정해진 시간 안에 끝나고(끝없는 고리·멈춘 약속 없음), (나) 잡히지 않은 예외·약속 거부가 없고,
 * (다) 알림 상자(role=alert)에 사용자가 알아볼 글을 보이며(앞부분만 읽어 일부를 보이면 그 경고 — 해석기가 깨졌다고 적은 장면은 「일부만 보입니다」 알림,
 *     경고만 남긴 장면은 상태 막대 「경고 N」), (라) 그 뒤에도 쓸 수 있다(여는 중 덮개가 남지 않고, 덮개 안 「취소」에 있던 초점이 처음 화면 첫 버튼·3D 보기로 가고,
 *     「예제 열기」로 예제를 연다 — 열려 있던 문서는 그대로).
 * 실제 앱(SkpViewerApp.mount + 번역층 + 실제 코어 뷰어 — 캔버스 그리기 문맥만 가짜 WebGL2, tests/fakegl)에서 openFile(파일 고르기·끌어 놓기와 같은 길)로 연다.
 * 해석은 실제 해석 워커 코드(src/worker/parse.worker.ts)를 같은 스레드에서 돌린다: jsdom에는 Worker가 없어, 워커 쪽 self를 흉내 낸 칸으로 그 모듈을 불러
 * 앱 ParseClient와 메시지(open·defer → progress·done·print·error)를 그대로 주고받는다(다른 워커 — 풀기·지문 — 는 만들지 못해 해석기가 같은 스레드로 간다).
 * 경우는 예제(「예제 열기」가 만드는 createSampleSkp 꼴 — model.dat만 DEFLATE, 압축은 node zlib)와 그것을 바꾼 꼴로 메모리에서 만든다(디스크에 쓰지 않는다):
 * ① 빈 파일 ② 머리(판 표시)만 ③ 앞 10·50·90%에서 자름 ④ 가운데 1 KB(파일 가운데·model.dat 가운데)를 0바이트·임의 바이트로 덮음
 * ⑤ 셈 칸을 아주 큰 값으로(머리 판 문자열 길이·ZIP 항목 수·model.dat 원래 크기·압축 크기·model.dat 뿌리 TLV 길이 — 해석기가 그만큼 잡지 않는지)
 * ⑥ 다른 형식(PNG 머리·STEP 글·「hello」)을 .skp 이름으로 ⑦ 모르는 판(앞으로 나올 99).
 */
import { writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { nodeDeflate } from '../build';
import { SAMPLE_NAME, SAMPLE_VERSION, sampleModelDat, sampleSkpBytes } from '../../src/app/sample';
import { findZipEnd, readZipDirectory, type ZipItem } from '../../src/zip';
import { readSkpHeader, readUtf16String } from '../../src/header';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

/** 경우마다 끝날 때까지 기다리는 위 한도(ms — 지나면 (가) 실패) */
const CASE_MS = 5000;

// ───────────────────────── 해석 워커를 같은 스레드에서 ─────────────────────────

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
/** 해석 워커 흉내(같은 스레드). 풀기·지문 워커는 만들지 못한다(해석기가 같은 스레드에서 푼다 — parse.worker.ts inflateWorker) */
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

// ───────────────────────── 경우 만들기(메모리에서) ─────────────────────────

const u16 = (b: Uint8Array, o: number): number => b[o]! | (b[o + 1]! << 8);
const put16 = (b: Uint8Array, o: number, v: number): void => {
  b[o] = v & 0xff;
  b[o + 1] = (v >>> 8) & 0xff;
};
const put32 = (b: Uint8Array, o: number, v: number): void => {
  for (let i = 0; i < 4; i++) b[o + i] = (v >>> (8 * i)) & 0xff;
};
const same = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const ascii = (s: string): Uint8Array => new TextEncoder().encode(s);
const utf16 = (s: string): Uint8Array => {
  const o = new Uint8Array(2 * s.length);
  for (let i = 0; i < s.length; i++) put16(o, 2 * i, s.charCodeAt(i));
  return o;
};
/** 정해진 차례로 도는 임의 바이트(xorshift32 — 늘 같게) */
function noise(n: number, seed = 255): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed >>> 0 || 1;
  for (let i = 0; i < n; i++) {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    out[i] = x & 0xff;
  }
  return out;
}
/** 사본의 at부터 fill로 덮는다(파일 끝을 넘지 않게) */
const over = (b: Uint8Array, at: number, fill: Uint8Array): Uint8Array => {
  const c = b.slice();
  c.set(fill.subarray(0, Math.max(0, Math.min(fill.length, c.length - at))), at);
  return c;
};
/** 고친 사본 */
const patched = (b: Uint8Array, fn: (c: Uint8Array) => void): Uint8Array => {
  const c = b.slice();
  fn(c);
  return c;
};
/** 항목 내용 시작(지역 머리 30바이트 + 이름 + 덧붙임) */
const dataStart = (b: Uint8Array, it: ZipItem): number => it.localOffset + 30 + u16(b, it.localOffset + 26) + u16(b, it.localOffset + 28);
/** 끝 레코드 자리(zip.ts findZipEnd처럼 뒤에서 찾는다) */
function eocdAt(b: Uint8Array): number {
  for (let p = b.length - 22; p >= 0; p--) if (b[p] === 0x50 && b[p + 1] === 0x4b && b[p + 2] === 0x05 && b[p + 3] === 0x06) return p;
  throw new Error('끝 레코드가 없다');
}
/** 중앙 목록에서 그 항목 기록의 자리 */
function centralAt(b: Uint8Array, name: string): number {
  const end = findZipEnd(b)!;
  let p = end.cdStart;
  for (let i = 0; i < end.count; i++) {
    const n = u16(b, p + 28);
    if (new TextDecoder().decode(b.subarray(p + 46, p + 46 + n)) === name) return p;
    p += 46 + n + u16(b, p + 30) + u16(b, p + 32);
  }
  throw new Error(`중앙 목록에 ${name}이 없다`);
}
/** [at, at+len)이 덮는 파일 자리 이름(차수 기록용 — 머리·항목·중앙 목록·끝 레코드) */
function spansOf(b: Uint8Array, at: number, len: number): string[] {
  const head = readSkpHeader(b)!;
  const dir = readZipDirectory(b)!;
  const end = findZipEnd(b)!;
  const eocd = eocdAt(b);
  const spans: [string, number, number][] = [['머리', 0, head.bodyOffset], ...dir.map((it): [string, number, number] => [it.name, it.localOffset, dataStart(b, it) + it.compressedSize]), ['중앙 목록', end.cdStart, eocd], ['끝 레코드', eocd, b.length]];
  return spans.filter(([, s, e]) => s < at + len && at < e).map(([n]) => n);
}

// ───────────────────────── 앱 ─────────────────────────

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  els: { busy: HTMLElement; start: HTMLElement; notice: HTMLElement; stWarn: HTMLElement; viewHost: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
}

/** 경우 한 줄(차수 기록 — R255_REPORT) */
interface Row {
  경우: string;
  파일: string;
  바이트: number;
  덮는곳?: string[];
  ms: number;
  끝남: string;
  예외: string[];
  알림: string | null;
  알림글: string;
  열림: boolean;
  손상: boolean;
  경고: string[];
  상태경고: string | null;
  덮개숨음: boolean;
  처음화면: boolean;
  초점: string;
}

const report: Record<string, unknown> = {};
const undo: (() => void)[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let dispose: (() => void) | undefined;
let inner: Inner | null = null;

beforeAll(async () => {
  // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·예제 만들기)을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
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
  // jsdom Blob에는 arrayBuffer가 없다(해석기·지문이 blob.slice().arrayBuffer()로 읽는다 — attrlong 시험 꼴로 FileReader)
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
  u.createObjectURL = () => 'blob:r255';
  u.revokeObjectURL = () => {};
  undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
  // ResizeObserver·matchMedia(jsdom에 없다 — 코어 뷰어·덧그림 층·앱 미디어 질의)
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
  const a = inner;
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
});

/** 보이는 「예제 열기」 버튼(box 안 — 처음 화면 또는 제목 막대) */
const sampleButton = (box: Element | null): HTMLButtonElement | undefined => [...(box?.querySelectorAll('button') ?? [])].find((b) => (b.textContent ?? '').trim() === '예제 열기');
/** 초점 자리 글(기록용) */
function focusName(el: Element | null, a: Inner): string {
  if (!el || el === document.body) return '문서(body)';
  if (el === a.viewer?.canvas) return '3D 보기';
  if (a.els.start.contains(el)) return `처음 화면 「${(el.textContent ?? '').trim()}」`;
  if (a.els.busy.contains(el)) return `여는 중 덮개 「${(el.textContent ?? '').trim()}」`;
  return `${el.tagName.toLowerCase()} 「${(el.textContent ?? '').trim().slice(0, 20)}」`;
}

/** 한 경우를 연다: 끝날 때까지(위 한도 CASE_MS) 기다리고 (가)~(라)를 본다(expect.soft — 모든 경우를 돌리고 실패를 모은다) */
async function openCase(a: Inner, label: string, file: string, bytes: Uint8Array, cover?: string[]): Promise<Row> {
  const prev = a.doc;
  const errs = uncaught.length;
  // 끝 알림 칸(약속 처리기가 고친다 — 선언 꼴로 좁히지 않게 as)
  let state = 'pending' as 'pending' | 'ok' | 'rejected';
  let why: unknown;
  const t0 = performance.now();
  void a.openFile(new File([bytes as BlobPart], file)).then(
    () => void (state = 'ok'),
    (e: unknown) => {
      state = 'rejected';
      why = e;
    },
  );
  // 여는 중 덮개는 곧바로 뜬다(openBlob 첫 줄 setBusy) — 키보드 사용자처럼 덮개 안 「취소」에 초점을 둔다(194차: 덮개를 숨기면 초점이 갈 곳)
  expect.soft(a.els.busy.hidden, `${label} — 여는 중 덮개가 뜸`).toBe(false);
  a.els.busy.querySelector<HTMLButtonElement>('.mini-btn')?.focus();
  try {
    await vi.waitFor(
      () => {
        if (state === 'pending') throw new Error('아직 여는 중');
      },
      { timeout: CASE_MS, interval: 5 },
    );
  } catch {
    /* 아래 (가)가 잡는다 */
  }
  const ms = Math.round(performance.now() - t0);
  await settle();
  const n = a.els.notice;
  const shown = !n.hidden;
  const kind = shown ? n.className.replace('notice', '').trim() : null;
  const text = shown ? (n.textContent ?? '').replace(/\s+/g, ' ').trim() : '';
  const doc = a.doc;
  const opened = doc !== null && doc !== prev;
  const damaged = opened && (doc!.scene.meta as { damaged?: boolean } | undefined)?.damaged === true;
  const warns = opened ? (doc!.scene.warnings ?? []) : [];
  const target = a.viewer && a.doc ? a.viewer.canvas : a.els.start.querySelector('button');
  const row: Row = {
    경우: label,
    파일: file,
    바이트: bytes.length,
    ...(cover ? { 덮는곳: cover } : {}),
    ms,
    끝남: state === 'rejected' ? `거부: ${String(why)}` : state,
    예외: uncaught.slice(errs),
    알림: kind,
    알림글: text,
    열림: opened,
    손상: damaged,
    경고: warns.map((w) => w.slice(0, 160)),
    상태경고: a.els.stWarn.hidden ? null : (a.els.stWarn.textContent ?? ''),
    덮개숨음: a.els.busy.hidden === true,
    처음화면: !a.els.start.hidden,
    초점: focusName(document.activeElement, a),
  };
  // (가) 정해진 시간 안에 끝남
  expect.soft(state, `${label} (가) ${CASE_MS} ms 안에 끝남`).not.toBe('pending');
  // (나) 잡히지 않은 예외·약속 거부 없음(openFile도 풀림)
  expect.soft(state, `${label} (나) openFile이 풀림`).toBe('ok');
  expect.soft(row.예외, `${label} (나) 잡히지 않은 예외·약속 거부`).toEqual([]);
  // (다) 사용자가 알아볼 글
  if (!opened) {
    expect.soft(doc, `${label} (다) 열지 못하면 앞 문서 그대로`).toBe(prev);
    expect.soft(shown, `${label} (다) 알림 상자가 뜸`).toBe(true);
    expect.soft(n.getAttribute('role'), `${label} (다) 알림 상자 role`).toBe('alert');
    expect.soft(['error', 'warn'], `${label} (다) 알림 갈래(오류·경고 — 안내 아님)`).toContain(kind);
    expect.soft(text, `${label} (다) 알림 글에 파일 이름`).toContain(file);
  } else {
    expect.soft(doc!.name, `${label} (다) 연 문서 이름`).toBe(file);
    // 해석기가 깨졌다고 적은 장면은 「일부만 보입니다」(또는 고쳐 읽음) 경고 알림, 경고를 남긴 장면은 상태 막대 「경고 N」
    if (damaged) {
      expect.soft([shown, kind], `${label} (다) 일부만 읽은 장면의 경고 알림`).toEqual([true, 'warn']);
      expect.soft(text, `${label} (다) 경고 알림에 파일 이름`).toContain(file);
    }
    if (warns.length) expect.soft(row.상태경고, `${label} (다) 상태 막대 경고`).toBe(`경고 ${warns.length + doc!.coreIssues.length}`);
  }
  // (라) 덮개가 남지 않고, 덮개 안 초점은 처음 화면 첫 버튼(문서 전)·3D 보기로, 문서가 없으면 처음 화면의 「예제 열기」가 쓸 수 있다
  expect.soft([a.els.busy.hidden, a.busy, a.parsingSeq], `${label} (라) 여는 중 덮개·해석 표시가 남지 않음`).toEqual([true, false, 0]);
  expect.soft(document.activeElement, `${label} (라) 초점이 갈 곳(${row.초점})`).toBe(target);
  if (!a.doc) {
    const b = sampleButton(a.els.start);
    expect.soft(row.처음화면, `${label} (라) 처음 화면이 보임`).toBe(true);
    expect.soft(!!b && !b.disabled && !b.closest('[hidden]'), `${label} (라) 처음 화면 「예제 열기」를 누를 수 있음`).toBe(true);
  }
  return row;
}

/**
 * 「예제 열기」 버튼을 눌러 예제가 열리는지(초점을 그 버튼에 두고 누른다). 초점은 처음 화면 버튼이면 숨는 처음 화면 대신 3D 보기로(44차 refreshChrome),
 * 제목 막대 버튼이면 그 버튼에 그대로(stay)
 */
async function openSampleBy(a: Inner, b: HTMLButtonElement | undefined, what: string, stay: boolean): Promise<Record<string, unknown>> {
  const prev = a.doc;
  expect(b, `${what} 「예제 열기」 버튼`).toBeTruthy();
  b!.focus();
  const t0 = performance.now();
  b!.click();
  await vi.waitFor(
    () => {
      if (a.doc === prev || a.busy) throw new Error('예제를 여는 중');
    },
    { timeout: CASE_MS, interval: 5 },
  );
  const ms = Math.round(performance.now() - t0);
  await settle();
  expect(a.doc?.name).toBe(SAMPLE_NAME);
  expect(a.doc).not.toBe(prev);
  // 새 문서를 올리면 앞 경우의 알림을 닫는다(setDoc) — 예제는 깨지지 않아 새 알림이 없다
  expect(a.els.notice.hidden).toBe(true);
  expect([a.els.busy.hidden, a.busy, a.parsingSeq]).toEqual([true, false, 0]);
  expect(document.activeElement).toBe(stay ? b : a.viewer!.canvas);
  return { 버튼: what, ms, 문서: a.doc?.name, 초점: focusName(document.activeElement, a) };
}

describe('255차: 망가진·잘린 파일을 열어도 앱이 멈추지 않고 알리며 그 뒤에도 쓸 수 있다', () => {
  it('① 빈 파일 ② 머리만 ③ 자른 것 ④ 가운데를 덮은 것 ⑤ 셈 칸이 아주 큰 것 ⑥ 다른 형식 ⑦ 모르는 판 — 경우마다 끝남·예외 없음·알림 상자 글·덮개 없음과 초점·「예제 열기」', async () => {
    // 예제(「예제 열기」 꼴 — createSampleSkp처럼 model.dat만 DEFLATE)와 저장 방식 예제(model.dat 뿌리를 그대로 고칠 때)
    const model = sampleModelDat();
    const packed = nodeDeflate(model);
    const BASE = sampleSkpBytes((d) => (same(d, model) ? packed : null));
    const STORED = sampleSkpBytes();
    const head = readSkpHeader(BASE)!;
    const dir = readZipDirectory(BASE)!;
    const dat = dir.find((d) => d.name === 'model.dat')!;
    expect([head.version, head.container, dat.method]).toEqual([SAMPLE_VERSION, 'zip', 8]);
    const datAt = dataStart(BASE, dat);
    const sdat = readZipDirectory(STORED)!.find((d) => d.name === 'model.dat')!;
    expect(sdat.method).toBe(0);
    const sdatAt = dataStart(STORED, sdat);
    // ⑤ 머리 판 문자열: 길이 1바이트 → FF·u16 FFFF·u32 꼴(header.ts readUtf16String)로 아주 길게
    const verAt = readUtf16String(BASE, 0)![1];
    // ⑦ 모르는 판: 「{26.1.194}」의 주 판만 99로(같은 길이 — 제자리)
    const future = `99${SAMPLE_VERSION.slice(SAMPLE_VERSION.indexOf('.'))}`;
    expect(future.length).toBe(SAMPLE_VERSION.length);
    const verText = utf16(`{${SAMPLE_VERSION}}`);
    const verPos = BASE.findIndex((_, i) => same(BASE.subarray(i, i + verText.length), verText));
    expect(verPos).toBeGreaterThan(0);
    const futureBytes = over(BASE, verPos, utf16(`{${future}}`));
    expect(readSkpHeader(futureBytes)?.major).toBe(99);
    const mid = Math.floor(BASE.length / 2) - 512;
    const datLen = Math.min(1024, dat.compressedSize);
    const datMid = datAt + Math.floor((dat.compressedSize - datLen) / 2);
    const cut = (p: number): Uint8Array => BASE.slice(0, Math.floor(BASE.length * p));
    report['예제'] = { 바이트: BASE.length, 'model.dat': { 압축: dat.compressedSize, 원래: dat.size, 자리: datAt }, 항목: dir.length };

    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
    await settle();
    const a = app as unknown as Inner;
    inner = a;
    expect(await a.ensureViewer()).toBe(true);
    await settle();
    expect(a.doc).toBeNull();

    const rows: Row[] = [];
    try {
      // 문서 전(처음 화면): 머리·꾸러미가 없어 열 것이 없는 파일 — 열지 못하고 처음 화면이 그대로
      const first: [string, string, Uint8Array][] = [
        ['① 빈 파일', 'empty.skp', new Uint8Array(0)],
        ['② 머리(판 표시)만', 'header-only.skp', BASE.slice(0, head.bodyOffset)],
        ['⑥ PNG 머리', 'png-as.skp', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...new Uint8Array(17)])],
        ['⑥ STEP 글', 'step-as.skp', ascii("ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION((''),'2;1');\nENDSEC;\nDATA;\nENDSEC;\nEND-ISO-10303-21;\n")],
        ['⑥ 글자 hello', 'hello.skp', ascii('hello')],
        ['⑤ 머리 판 문자열 길이 u32 0x7FFFFFF0', 'header-strlen.skp', patched(BASE, (c) => (c.set([0xff, 0xff, 0xff], verAt + 3), put32(c, verAt + 6, 0x7ffffff0)))],
      ];
      for (const [label, file, bytes] of first) rows.push(await openCase(a, label, file, bytes));
      // (라) 처음 화면 「예제 열기」로 예제를 연다(앞 경우들의 알림은 새 문서가 닫는다)
      expect(a.doc).toBeNull();
      report['처음 화면 「예제 열기」'] = await openSampleBy(a, sampleButton(a.els.start), '처음 화면', false);

      // 문서가 열린 뒤: 꾸러미가 있어 일부를 읽을 수 있는 파일 — 열면 새 문서(일부만이면 경고), 열지 못하면 앞 문서 그대로
      const eocd = eocdAt(BASE);
      const cdat = centralAt(BASE, 'model.dat');
      const second: [string, string, Uint8Array, string[]?][] = [
        ['⑤ ZIP 항목 수 0xFFFE', 'zip-count.skp', patched(BASE, (c) => put16(c, eocd + 10, 0xfffe))],
        ['⑤ model.dat 원래 크기 0xFFFFFFF0', 'zip-size.skp', patched(BASE, (c) => put32(c, cdat + 24, 0xfffffff0))],
        ['⑤ model.dat 압축 크기 0xFFFFFFF0', 'zip-csize.skp', patched(BASE, (c) => put32(c, cdat + 20, 0xfffffff0))],
        ['⑤ model.dat 뿌리 TLV 길이 0xFFFFFFF0(저장 방식 예제)', 'tlv-root.skp', patched(STORED, (c) => put32(c, sdatAt + 2, 0xfffffff0))],
        ['⑦ 모르는 판 99', 'future-99.skp', futureBytes],
        ['③ 앞 10%', 'cut-10.skp', cut(0.1), spansOf(BASE, Math.floor(BASE.length * 0.1), 1)],
        ['③ 앞 50%', 'cut-50.skp', cut(0.5), spansOf(BASE, Math.floor(BASE.length * 0.5), 1)],
        ['③ 앞 90%', 'cut-90.skp', cut(0.9), spansOf(BASE, Math.floor(BASE.length * 0.9), 1)],
        ['④ 파일 가운데 1 KB 0바이트', 'mid-zero.skp', over(BASE, mid, new Uint8Array(1024)), spansOf(BASE, mid, 1024)],
        ['④ 파일 가운데 1 KB 임의 바이트', 'mid-noise.skp', over(BASE, mid, noise(1024)), spansOf(BASE, mid, 1024)],
        ['④ model.dat 가운데 1 KB 0바이트', 'dat-zero.skp', over(BASE, datMid, new Uint8Array(datLen)), spansOf(BASE, datMid, datLen)],
        ['④ model.dat 가운데 1 KB 임의 바이트', 'dat-noise.skp', over(BASE, datMid, noise(datLen)), spansOf(BASE, datMid, datLen)],
      ];
      for (const [label, file, bytes, cover] of second) rows.push(await openCase(a, label, file, bytes, cover));
      // (라) 제목 막대 「예제 열기」로 예제를 다시 연다
      report['제목 막대 「예제 열기」'] = await openSampleBy(a, sampleButton(root.querySelector('header.titlebar')), '제목 막대', true);
    } finally {
      report['경우'] = rows;
      report['잡히지 않은 예외(모두)'] = uncaught;
      // 차수 기록용(R255_REPORT에 W 안 .runtime 경로를 줄 때만 — CI는 쓰지 않음)
      const out = process.env.R255_REPORT;
      if (out) writeFileSync(out, `${JSON.stringify(report, null, 1)}\n`);
    }
  });
});
