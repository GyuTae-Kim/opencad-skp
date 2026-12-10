// @vitest-environment jsdom
/**
 * 479차: 빈 모형(깨지지 않은 SketchUp 파일 — 형상 0)을 열면 SketchUp처럼 그 모형이 문서가 된다(앞 문서를 바꾼다).
 * 근거: SketchUp 포럼(forums.sketchup.com/t/opening-more-files-at-a-time/63245) — Windows SketchUp은 한 번에 파일 하나만 열고,
 * File > Open으로 다른 파일을 열면 열려 있던 모형이 닫히고 새로 고른 파일만 남는다. 빈 모형도 SketchUp은 빈 화면(형상 없는 모형 창)으로 연다
 * (src/worker/notice.ts emptySceneNotice 머리글 — 53차). 전에는(255·311차) 빈 모형을 「열지 못함」처럼 다뤄 앞 문서를 그대로 두고 안내만 띄웠다 —
 * 화면 제목·3D 보기는 앞 모형인데 안내는 「"blank.skp" 모형이 비어 있습니다」라 어느 문서인지 어긋났다.
 * 열지 못한 파일(0바이트·깨진 파일 — 오류 알림)은 255차 규칙 그대로 앞 문서를 둔다(대조).
 * 실제 앱(SkpViewerApp.mount + 번역층 + 실제 코어 뷰어 — 그리기 문맥만 가짜 WebGL2)에서 openFile(고르기·끌어 놓기 길)로 차례로 연다.
 * 해석은 실제 해석 워커 코드를 같은 스레드에서 돌린다(empty311 꼴). 모형은 시험용 쓰기 도구(tests/build)로 메모리에서 만든다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { edge, entities, face, modelDat, skpFile, vertex } from '../build';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

/** 여는 일·기다림의 위 한도(ms) */
const CASE_MS = 5000;

// ───────────────────────── 해석 워커를 같은 스레드에서(empty311 꼴) ─────────────────────────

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

// ───────────────────────── 모형(메모리에서) ─────────────────────────

let nid = 100;
const id = (): number => ++nid;
/** 한 변 s인치 상자(면 여섯·모서리 열둘 — 보이는 형상) */
function box(s: number): Uint8Array {
  const P: [number, number, number][] = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]];
  const vid = P.map(() => id());
  const em = new Map<string, { id: number; a: number }>();
  const edges: Uint8Array[] = [];
  const e = (a: number, b: number): [number, boolean] => {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    let r = em.get(k);
    if (!r) {
      em.set(k, (r = { id: id(), a }));
      edges.push(edge(r.id, vid[a]!, vid[b]!, { flags: 6 }));
    }
    return [r.id, r.a !== a];
  };
  const quads: [number[], [number, number, number, number]][] = [
    [[0, 3, 2, 1], [0, 0, -1, 0]],
    [[4, 5, 6, 7], [0, 0, 1, -s]],
    [[0, 1, 5, 4], [0, -1, 0, 0]],
    [[1, 2, 6, 5], [1, 0, 0, -s]],
    [[2, 3, 7, 6], [0, 1, 0, -s]],
    [[3, 0, 4, 7], [-1, 0, 0, 0]],
  ];
  const faces = quads.map(([q, pl]) => face(id(), pl, [q.map((a, i) => e(a, q[(i + 1) % 4]!))], { flags: 6 }));
  return entities(undefined, { vertices: P.map((p, i) => vertex(vid[i]!, ...p)), edges, faces });
}
/** 깨지지 않은 빈 모형(형상 0 — empty311·protocol.test 꼴) */
const blankFile = (): Uint8Array => skpFile(modelDat({ root: entities(undefined, {}) }));
/** 보이는 상자 하나뿐인 모형 */
const plainFile = (): Uint8Array => skpFile(modelDat({ root: box(40) }));
/** 0바이트(덜 받은 파일 꼴 — 열지 못함) */
const zeroFile = (): Uint8Array => new Uint8Array(0);

// ───────────────────────── 앱 ─────────────────────────

interface Viewer {
  canvas: HTMLCanvasElement;
  scene: { meshes: { id: string }[]; lines: { id: string }[]; points?: { id: string }[] } | null;
  section: unknown;
  getCamera(): unknown;
  isVisible(id: string): boolean;
  dispose(): void;
}
/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  viewer: Viewer | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  notice: { kind: string } | null;
  els: { busy: HTMLElement; start: HTMLElement; notice: HTMLElement; docName: HTMLElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<boolean>;
  loadFailed(name: string, retry: () => unknown, error: unknown, key?: string): void;
}

const undo: (() => void)[] = [];
/** 이 파일이 건 시계(공용 규칙 18번 — 파일 끝에 모두 끈다) */
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let dispose: (() => void) | undefined;
let a: Inner;

/** 값 안의 수를 모두(카메라·단면) */
function nums(v: unknown, out: number[] = []): number[] {
  if (typeof v === 'number') out.push(v);
  else if (Array.isArray(v) || ArrayBuffer.isView(v)) for (const x of Array.from(v as unknown as ArrayLike<unknown>)) nums(x, out);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) nums(x, out);
  return out;
}
function finite(where: string): string[] {
  const c = a.viewer!.getCamera();
  const n = nums(c);
  const bad = n.length && n.every(Number.isFinite) ? [] : [`${where}: 카메라 값이 유한하지 않음 ${JSON.stringify(c)}`];
  const s = a.viewer!.section;
  if (s && !nums(s).every(Number.isFinite)) bad.push(`${where}: 단면 값이 유한하지 않음 ${JSON.stringify(s)}`);
  return bad;
}
/** 지금 보이는 3D 항목 수(그물·선분·점) */
function visibleItems(): number {
  const v = a.viewer!;
  const s = v.scene;
  return s ? [...s.meshes, ...s.lines, ...(s.points ?? [])].filter((x) => v.isVisible(x.id)).length : 0;
}
/** 알림 상자 상태 */
function noticeNow(): { shown: boolean; kind: string | null; role: string | null; text: string } {
  const n = a.els.notice;
  return { shown: !n.hidden, kind: a.notice?.kind ?? null, role: n.getAttribute('role'), text: (n.textContent ?? '').replace(/\s+/g, ' ').trim() };
}
/** 덮개·해석 표시가 남지 않음 */
const idle = (where: string): string[] =>
  a.els.busy.hidden && !a.busy && a.parsingSeq === 0 ? [] : [`${where}: 여는 중 덮개·해석 표시가 남음(덮개 숨음 ${a.els.busy.hidden}·busy ${a.busy}·parsingSeq ${a.parsingSeq})`];
/** 파일을 연다(고르기·끌어 놓기 길) — 끝날 때까지(위 한도 CASE_MS) */
async function open(name: string, bytes: Uint8Array): Promise<void> {
  let done = false;
  void a.openFile(new File([bytes as BlobPart], name)).finally(() => (done = true));
  await vi.waitFor(
    () => {
      if (!done) throw new Error(`${name} 여는 중`);
    },
    { timeout: CASE_MS, interval: 5 },
  );
  await settle();
}
/** 실패 메시지 — 어긴 것 목록 전체 */
const report = (bad: string[]): string => `어긴 것 ${bad.length}:\n${bad.join('\n')}`;

beforeAll(async () => {
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — empty311과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/sample'), import('../../src/app/attrview')]) await m;
  // 해석 워커 모듈: 맨 위에서 self를 쥐므로 불러오는 동안만 self를 흉내 칸으로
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
  u.createObjectURL = () => 'blob:r479';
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
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
  await settle();
  expect(await a.ensureViewer()).toBe(true);
  // 3D 보기 크기(jsdom 캔버스는 0 — 화면 맞춤 계산이 0 폭으로 돌지 않게, empty311 꼴)
  const cv = a.viewer!.canvas;
  Object.defineProperty(cv, 'clientWidth', { configurable: true, get: () => 800 });
  Object.defineProperty(cv, 'clientHeight', { configurable: true, get: () => 600 });
  undo.push(() => {
    Reflect.deleteProperty(cv, 'clientWidth');
    Reflect.deleteProperty(cv, 'clientHeight');
  });
  await vi.waitFor(
    () => {
      if (!a.measureTool) throw new Error('측정 도구를 만드는 중');
    },
    { timeout: CASE_MS, interval: 5 },
  );
  await settle();
});
afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: Worker·matchMedia·ResizeObserver 가짜를 되돌린다
  vi.unstubAllGlobals();
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

/** 차례로 여는 파일: [경우, 파일 이름, 만들기, 문서가 바뀌는지(opens) 앞 문서 그대로인지(keeps), 뜨는 알림 갈래(null — 알림 없음)] */
const STEPS: readonly [label: string, name: string, make: () => Uint8Array, want: 'opens' | 'keeps', kind: 'info' | 'error' | null][] = [
  ['처음 화면에서 빈 모형 — 그 모형이 문서가 됨(빈 3D 보기 + 「비어 있음」 안내)', 'blank.skp', blankFile, 'opens', 'info'],
  ['빈 모형 다음 보통 모형(대조 — 빈 아닌 모형은 앞 문서를 바꾸고 알림 없음)', 'box.skp', plainFile, 'opens', null],
  ['보통 모형이 열린 채 0바이트(대조 — 열지 못한 파일은 앞 문서 그대로, 255차)', 'zero.skp', zeroFile, 'keeps', 'error'],
  ['보통 모형이 열린 채 빈 모형 — 앞 문서를 바꿈(SketchUp 열기와 같음, 앞 형상이 남지 않음)', 'blank2.skp', blankFile, 'opens', 'info'],
  ['빈 모형 다음 보통 모형 — 안내가 닫히고 보통 화면', 'box2.skp', plainFile, 'opens', null],
];

describe('479차: 빈 모형을 열면 SketchUp처럼 그 모형이 문서가 된다(앞 문서를 바꿈) — 열지 못한 파일만 앞 문서 그대로', () => {
  it.each(STEPS)('%s', async (label, name, make, want, kind) => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const prev = a.doc;
    await open(name, make());
    const doc = a.doc;
    const n = noticeNow();
    if (want === 'opens') {
      if (doc?.name !== name || doc === prev) bad.push(`문서가 ${name}(으)로 바뀌지 않음 — 지금 ${String(doc?.name)}(앞 ${String(prev?.name)})`);
      if (!a.els.start.hidden) bad.push('처음 화면이 남음');
      if (a.els.docName.textContent !== name) bad.push(`문서 이름 칸 「${a.els.docName.textContent}」`);
      const vis = visibleItems();
      const blank = kind === 'info';
      if (blank ? vis !== 0 : vis === 0) bad.push(`보이는 3D 항목 ${vis}(${blank ? '빈 모형은 0 — 앞 모형 형상이 남으면 안 됨' : '보통 모형은 1 이상'})`);
    } else if (doc !== prev) bad.push(`앞 문서가 바뀜 — ${String(prev?.name)} → ${String(doc?.name)}`);
    if (kind === null) {
      if (n.shown) bad.push(`알림이 뜸 ${JSON.stringify(n)}`);
    } else if (!n.shown || n.kind !== kind || !n.text.includes(name)) bad.push(`알림이 ${kind}(${name})가 아님 ${JSON.stringify(n)}`);
    if (kind === 'info' && (n.role !== 'status' || !n.text.includes('모형이 비어 있습니다'))) bad.push(`빈 모형 안내(role=status·「모형이 비어 있습니다」)가 아님 ${JSON.stringify(n)}`);
    bad.push(...idle(label), ...finite(label));
    bad.push(...uncaught.slice(errs).map((x) => `${label}: 잡히지 않은 예외·거절 ${x}`));
    expect(bad, report(bad)).toEqual([]);
  });
});
