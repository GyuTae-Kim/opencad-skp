// @vitest-environment jsdom
/**
 * 311차: 빈 상태 견딤 감사(NC 297차와 같은 주제).
 * 기준: 휴대폰 사용자는 앱을 처음 열거나(파일 없음), 형상이 없는 .skp(빈 모형·숨긴 형상만 있는 모형·장면 0·재질 0·구성 요소 0), 0바이트 파일을 열거나,
 * 찾기에서 아무것도 못 찾는 일을 흔히 겪는다. 그때
 * (가) 화면 글(패널 탭 넷·상태 막대·알림·처음 화면)에 뜻 없는 값(NaN·undefined·null·-0·Infinity·0 / 0)이 없고, 머리만 남은 칸·안내 없는 빈 목록이 없으며,
 * (나) 내용이 있어야 하는 일(장면 재생·다음 장면·보기 맞추기·걷기·단면·측정·그림 저장)을 불러도 예외·처리 안 된 거절이 없고 끔(disabled)·숨김이 있으며 카메라 값이 유한하고,
 * (다) 0바이트·빈 모형·숨긴 형상만 있는 모형을 열면 덮개가 닫히고 알림이 「비어 있음」을 알린다(알림 없는 빈 화면·틀린 까닭이 아님),
 * (라) 그 글이 화면 읽기에 닿고(role·aria-live) 네 언어 사전으로 옮겨져 한국어가 남지 않으며,
 * (마) 빈 상태에서 내용 있는 상태로(파일 열기·찾기 글 고침·숨긴 형상 보기) 돌아오면 안내가 사라지고 보통 화면이 되고,
 * (바) 보이는 형상이 있는 모형(예제·숨긴 것이 섞인 모형)에는 빈 상태 알림이 뜨지 않는다.
 * 실제 앱(SkpViewerApp.mount + 번역층 + 실제 코어 뷰어 — 그리기 문맥만 가짜 WebGL2, tests/fakegl)에서 openFile(파일 고르기·끌어 놓기와 같은 길)로 연다.
 * 해석은 실제 해석 워커 코드(src/worker/parse.worker.ts)를 같은 스레드에서 돌린다(brokenfile255 꼴 — jsdom에는 Worker가 없다).
 * 모형은 시험용 쓰기 도구(tests/build — skpFile·modelDat)로 메모리에서 만든다. 경우마다 어긴 것을 모두 모아 한 번에 낸다.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { IDENTITY13, edge, entities, face, instance, modelDat, skpFile, vertex } from '../build';
import { SAMPLE_NAME } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { slotText, type Mixed } from '../../src/app/filetext';
import { nodeDefinition, nodeName } from '../../src/app/tree';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';
import { translate } from '../../site/i18n.mjs';

/** 여는 일·기다림의 위 한도(ms) */
const CASE_MS = 5000;

// ───────────────────────── 해석 워커를 같은 스레드에서(brokenfile255 꼴) ─────────────────────────

let current: FakeParseWorker | null = null;
/** 워커 쪽 self 흉내: 워커 모듈이 onmessage를 달고 postMessage로 답한다 */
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
/** 한 변 s인치 상자 요소 묶음(면 여섯·모서리 열둘). flags: 면·모서리 깃발(6 보통 — 7이면 숨김, FLAG_HIDDEN 1) */
function box(s: number, o: { flags?: number; defId?: number; components?: Uint8Array[] } = {}): Uint8Array {
  const P: [number, number, number][] = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]];
  const vid = P.map(() => id());
  const flags = o.flags ?? 6;
  const em = new Map<string, { id: number; a: number }>();
  const edges: Uint8Array[] = [];
  const e = (a: number, b: number): [number, boolean] => {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    let r = em.get(k);
    if (!r) {
      em.set(k, (r = { id: id(), a }));
      edges.push(edge(r.id, vid[a]!, vid[b]!, { flags }));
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
  const faces = quads.map(([q, pl]) => face(id(), pl, [q.map((a, i) => e(a, q[(i + 1) % 4]!))], { flags }));
  return entities(o.defId, { vertices: P.map((p, i) => vertex(vid[i]!, ...p)), edges, faces, ...(o.components ? { components: o.components } : {}) });
}
/** 깨지지 않은 빈 모형(형상 0 — protocol.test 꼴) */
const blankFile = (): Uint8Array => skpFile(modelDat({ root: entities(undefined, {}) }));
/** 형상이 모두 숨긴 형상인 모형(면·모서리 깃발 숨김) */
const hiddenFile = (): Uint8Array => skpFile(modelDat({ root: box(40, { flags: 7 }) }));
/** 보이는 상자 하나뿐 — 장면 0·재질 0·그룹·컴포넌트 0 */
const plainFile = (): Uint8Array => skpFile(modelDat({ root: box(40) }));
/** 보이는 상자와 숨긴 컴포넌트가 섞인 모형((바) — 빈 상태 알림이 뜨지 않아야 한다) */
function mixedFile(): Uint8Array {
  const def = id();
  return skpFile(
    modelDat({
      definitions: [{ name: '숨긴 상자', entities: box(10, { defId: def }) }],
      root: box(40, { components: [instance(id(), def, IDENTITY13, { flags: 7 })] }),
    }),
  );
}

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
  sliding: boolean;
  walking: boolean;
  notice: { kind: string; title: Mixed; text: Mixed } | null;
  panel: { el: HTMLElement; rerender(): void };
  els: {
    busy: HTMLElement;
    start: HTMLElement;
    notice: HTMLElement;
    stMain: HTMLElement;
    sceneTabs: HTMLElement;
    toolbar: HTMLElement;
    measureBar: HTMLElement;
    measureText: HTMLElement;
    measureClear: HTMLButtonElement;
    measureCopy: HTMLButtonElement;
    measureLogBtn: HTMLButtonElement;
  };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<boolean>;
  openSample(): Promise<void>;
  loadFailed(name: string, retry: () => unknown, error: unknown, key?: string): void;
  toggleSlideshow(): void;
  stepPage(delta: 1 | -1): void;
  zoomToSelection(): void;
  savePng(): void;
  setWalk(on: boolean): void;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  toggleMeasure(on?: boolean): void;
  setShowHidden(on: boolean): void;
}

const undo: (() => void)[] = [];
/** 이 파일이 건 시계(공용 규칙 18번 — 파일 끝에 모두 끈다, 19번 공용 설정과 겹쳐도 같은 시계를 비움) */
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
/** 잡히지 않은 예외·약속 거부(process·창) */
const uncaught: string[] = [];
let dispose: (() => void) | undefined;
let a: Inner;

/** 뜻 없는 값(공용 — NaN·undefined·null·Infinity·-0(-0.0)·0 / 0) */
const BAD = /\bNaN\b|\bundefined\b|\bnull\b|Infinity|(?<![\w.,])[-−]0(?:[.,]0+)?(?![\w.,])|\b0 \/ 0\b/;
const HANGUL = /[가-힣]/;
const CODES = ['en', 'de', 'ja', 'zh-CN'];

/** 칸 안 보이는 글과 화면 읽기 글(글 마디·title·aria-label·alt·placeholder·aria-valuetext) */
function textsIn(root: Element): string[] {
  const out: string[] = [];
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const t = (n.nodeValue ?? '').trim();
    if (t) out.push(t);
  }
  for (const el of [root, ...root.querySelectorAll('*')])
    for (const at of ['title', 'aria-label', 'alt', 'placeholder', 'aria-valuetext']) {
      const v = el.getAttribute(at);
      if (v) out.push(v);
    }
  return out;
}
/** (가) 뜻 없는 값·머리만 남은 칸·안내 없는 빈 목록 */
function scan(root: Element, where: string): string[] {
  const bad = textsIn(root)
    .filter((t) => BAD.test(t))
    .map((t) => `${where} (가) 뜻 없는 값: 「${t}」`);
  for (const sec of root.querySelectorAll('section.psec')) {
    const rest = [...sec.children].slice(1);
    if (!rest.some((c) => (c.textContent ?? '').trim() || c.querySelector('input,button,img,table')))
      bad.push(`${where} (가) 칸 「${sec.querySelector('h3')?.textContent ?? ''}」 머리만(내용·안내 없음)`);
  }
  for (const list of root.querySelectorAll('[role=tree], .plist, tbody')) {
    if (list.closest('[hidden]') || list.children.length) continue;
    const sec = list.closest('section') ?? root;
    const hint = [...sec.querySelectorAll<HTMLElement>('p.hint')].some((p) => !p.closest('[hidden]') && (p.textContent ?? '').trim());
    if (!hint) bad.push(`${where} (가) 빈 목록(${list.getAttribute('role') ?? list.className}) 둘레에 안내 글 없음`);
  }
  return bad;
}
/** 값 안의 수 모두 */
const nums = (v: unknown): number[] =>
  typeof v === 'number' ? [v] : v !== null && typeof v === 'object' ? Object.values(v as Record<string, unknown>).flatMap(nums) : [];
/** (나) 카메라·단면 값이 모두 유한한지 */
function finite(where: string): string[] {
  const c = a.viewer!.getCamera();
  const n = nums(c);
  const bad = n.length && n.every(Number.isFinite) ? [] : [`${where} (나) 카메라 값이 유한하지 않음: ${JSON.stringify(c)}`];
  const s = a.viewer!.section;
  if (s && !nums(s).every(Number.isFinite)) bad.push(`${where} (나) 단면 값이 유한하지 않음: ${JSON.stringify(s)}`);
  return bad;
}
/** 지금 보이는 3D 항목 수(그물·선분·점) */
function visibleItems(): number {
  const v = a.viewer!;
  const s = v.scene;
  return s ? [...s.meshes, ...s.lines, ...(s.points ?? [])].filter((x) => v.isVisible(x.id)).length : 0;
}
/** 부르기 — 동기 예외는 어긴 것, 약속 거절은 잡히지 않은 거절 목록으로 */
function call(bad: string[], label: string, f: () => unknown): void {
  try {
    const r = f();
    if (r instanceof Promise) r.catch((e: unknown) => void uncaught.push(`${label}: ${String(e)}`));
  } catch (e) {
    bad.push(`${label} (나) 예외: ${String(e)}`);
  }
}
const press = (el: EventTarget, key: string, code: string): void => void el.dispatchEvent(new KeyboardEvent('keydown', { key, code, bubbles: true, cancelable: true }));
/** 알림 상자 상태 */
function noticeNow(): { shown: boolean; kind: string | null; role: string | null; text: string } {
  const n = a.els.notice;
  return { shown: !n.hidden, kind: a.notice?.kind ?? null, role: n.getAttribute('role'), text: (n.textContent ?? '').replace(/\s+/g, ' ').trim() };
}
/** (라) 섞은 글(알림 제목·글 — 앱이 옮기는 길 slotText 그대로)이 네 언어 사전으로 옮겨져 한국어가 남지 않는지 */
function langBad(where: string, parts: readonly Mixed[]): string[] {
  const bad: string[] = [];
  for (const code of CODES)
    for (const p of parts) {
      const [text, files] = slotText(p, (t, ui) => translate(t, code, ui));
      if (HANGUL.test(text) || files.some((f) => HANGUL.test(f))) bad.push(`${where} (라) ${code}: 한국어가 남음 「${text}」`);
    }
  return bad;
}
/** 덮개·해석 표시가 남지 않음 */
const idle = (where: string): string[] =>
  a.els.busy.hidden && !a.busy && a.parsingSeq === 0 ? [] : [`${where} (다) 여는 중 덮개·해석 표시가 남음(덮개 숨음 ${a.els.busy.hidden}·busy ${a.busy}·parsingSeq ${a.parsingSeq})`];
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
/** 패널 탭 넷을 차례로 그려 (가)를 본다 */
async function panelTabs(where: string): Promise<string[]> {
  const bad: string[] = [];
  for (const k of ['tags', 'outline', 'entity', 'info']) {
    const b = document.querySelector<HTMLButtonElement>(`#ptab-${k}`);
    if (!b) continue;
    b.click();
    await settle();
    bad.push(...scan(document.getElementById('pbody')!, `${where} 패널 ${k}`));
  }
  document.querySelector<HTMLButtonElement>('#ptab-tags')?.click();
  await settle();
  return bad;
}
/** 실패 메시지 — 어긴 것 목록 전체 */
const report = (bad: string[]): string => `어긴 것 ${bad.length}:\n${bad.join('\n')}`;

beforeAll(async () => {
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·문맥 복구·예제 만들기·속성 칸)을 미리 받아 둔다(ci-guard 5 — brokenfile255와 같은 모듈, 맨 위 곁효과 없음)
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
  u.createObjectURL = () => 'blob:r311';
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
  // 3D 보기 크기(jsdom 캔버스는 0 — 앱의 화면 맞춤 계산이 0 폭으로 돌지 않게, shortcuts310 꼴)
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

describe('311차: 빈 상태(파일 없음·0바이트·빈 모형·숨긴 형상만·장면·재질·구성 0·찾기 0)에서 화면이 무엇이 없는지 알리고 일이 멈추지 않는다', () => {
  it('파일 없음(첫 화면): 뜻 없는 값 없음, 내용이 있어야 하는 단추는 끔·숨김, 키와 명령을 불러도 예외 없음·카메라 유한', async () => {
    const bad: string[] = [];
    const where = '파일 없음';
    const errs = uncaught.length;
    if (a.doc !== null || a.els.start.hidden) bad.push(`${where}: 처음 화면이 아님(문서 ${String(a.doc?.name)}·처음 화면 숨음 ${a.els.start.hidden})`);
    bad.push(...scan(a.els.start, `${where} 처음 화면`));
    const st = (a.els.stMain.textContent ?? '').trim();
    if (!st || BAD.test(st)) bad.push(`${where} (가) 상태 막대 글: 「${st}」`);
    // (나) 끔·숨김: 도구 막대 단추 모두 끔, 장면 탭 줄·패널·측정 띠 숨김
    const live = [...a.els.toolbar.querySelectorAll('button')].filter((b) => !b.disabled).map((b) => b.getAttribute('aria-label') ?? b.textContent);
    if (live.length) bad.push(`${where} (나) 문서 없이 켜진 도구 막대 단추: ${live.join(' · ')}`);
    if (!a.els.sceneTabs.hidden || !a.panel.el.hidden || !a.els.measureBar.hidden) bad.push(`${where} (나) 장면 탭 ${a.els.sceneTabs.hidden}·패널 ${a.panel.el.hidden}·측정 띠 ${a.els.measureBar.hidden} 숨음이어야`);
    // (나) 내용이 있어야 하는 키(F·1·PageDown·T·F7)와 명령 — 예외 없이 아무것도 바뀌지 않음
    const cv = a.viewer!.canvas;
    for (const [key, code] of [['f', 'KeyF'], ['1', 'Digit1'], ['PageDown', 'PageDown'], ['t', 'KeyT'], ['F7', 'F7']] as const) call(bad, `${where} 키 ${key}`, () => press(cv, key, code));
    call(bad, `${where} 장면 재생`, () => a.toggleSlideshow());
    call(bad, `${where} 다음 장면`, () => a.stepPage(1));
    call(bad, `${where} 맞춰 보기`, () => a.zoomToSelection());
    call(bad, `${where} 그림 저장`, () => a.savePng());
    call(bad, `${where} 걷기`, () => a.setWalk(true));
    call(bad, `${where} 단면`, () => a.setSectionAxis('x'));
    call(bad, `${where} 줄자`, () => a.toggleMeasure(true));
    await settle();
    if (a.doc !== null || a.sliding || a.walking || !a.els.measureBar.hidden || a.viewer!.section) bad.push(`${where} (나) 문서 없이 상태가 바뀜(재생 ${a.sliding}·걷기 ${a.walking}·측정 띠 숨음 ${a.els.measureBar.hidden}·단면 ${JSON.stringify(a.viewer!.section)})`);
    bad.push(...finite(where), ...langBad(where, [[st]]));
    bad.push(...uncaught.slice(errs).map((x) => `${where} (나) 잡히지 않은 예외·거절: ${x}`));
    expect(bad, report(bad)).toEqual([]);
  });

  it('0바이트 파일·빈 모형(처음 화면에서): 덮개가 닫히고 알림이 「비어 있음」을 알리며(0바이트는 열지 못함 — 오류, 빈 모형은 안내) 화면 읽기에 닿고 네 언어로 옮겨진다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    // 0바이트(덜 받은 클라우드 파일·끊긴 복사 꼴)
    await open('zero.skp', new Uint8Array(0));
    let n = noticeNow();
    bad.push(...idle('0바이트'));
    if (a.doc !== null || a.els.start.hidden) bad.push('0바이트 (다) 처음 화면이 그대로가 아님');
    if (!n.shown || n.kind !== 'error' || n.role !== 'alert' || !n.text.includes('zero.skp')) bad.push(`0바이트 (다)(라) 오류 알림(role=alert·파일 이름)이 아님: ${JSON.stringify(n)}`);
    if (!n.text.includes('비어 있습니다') || n.text.includes('SketchUp 파일이 아닙니다')) bad.push(`0바이트 (다) 까닭 글이 「비어 있음」이 아님(빈 파일을 다른 형식처럼 알림): 「${n.text}」`);
    if (BAD.test(n.text)) bad.push(`0바이트 (가) 알림 글: 「${n.text}」`);
    if (a.notice) bad.push(...langBad('0바이트 알림', [a.notice.title, a.notice.text]));
    // 빈 모형(깨지지 않은 SketchUp 파일 — 형상 0): 오류가 아니라 안내
    await open('blank.skp', blankFile());
    n = noticeNow();
    bad.push(...idle('빈 모형'));
    // 479차: 깨지지 않은 빈 모형은 SketchUp처럼 그 모형을 문서로 연다(빈 3D 보기 + 안내 — tests/app/emptyopen479). 전에는 처음 화면 그대로였다
    if (a.doc?.name !== 'blank.skp' || !a.els.start.hidden) bad.push('빈 모형 (다) 빈 모형이 문서로 열리지 않음(479차)');
    if (!n.shown || n.kind !== 'info' || n.role !== 'status' || !n.text.includes('blank.skp') || !n.text.includes('모형이 비어 있습니다')) bad.push(`빈 모형 (다)(라) 「비어 있음」 안내(role=status)가 아님: ${JSON.stringify(n)}`);
    if (BAD.test(n.text)) bad.push(`빈 모형 (가) 알림 글: 「${n.text}」`);
    if (a.notice) bad.push(...langBad('빈 모형 알림', [a.notice.title, a.notice.text]));
    bad.push(...scan(a.els.start, '빈 모형 뒤 처음 화면'), ...finite('빈 모형'));
    bad.push(...uncaught.slice(errs).map((x) => `0바이트·빈 모형 (나) 잡히지 않은 예외·거절: ${x}`));
    expect(bad, report(bad)).toEqual([]);
  });

  it('(마) 빈 상태 알림에서 예제를 열면 알림이 닫히고 보통 화면 — 찾기 0은 「찾은 항목이 없습니다.」(aria-live), 찾는 글을 고치면 목록이 돌아온다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const prev = a.doc;
    void a.openSample();
    await vi.waitFor(
      () => {
        if (a.doc === prev || a.busy) throw new Error('예제를 여는 중');
      },
      { timeout: CASE_MS, interval: 5 },
    );
    await settle();
    const n = noticeNow();
    if (a.doc?.name !== SAMPLE_NAME || !a.els.start.hidden || n.shown) bad.push(`예제 (마) 보통 화면이 아님(문서 ${String(a.doc?.name)}·처음 화면 숨음 ${a.els.start.hidden}·알림 ${JSON.stringify(n)})`);
    bad.push(...idle('예제'), ...finite('예제'));
    // 찾기 0 → 맞는 글 → Esc
    document.querySelector<HTMLButtonElement>('#ptab-outline')!.click();
    await settle();
    const t = a.doc!.tree!;
    const q = nodeDefinition(t, 0) || nodeName(t, 0);
    const input = (): HTMLInputElement => document.querySelector<HTMLInputElement>('#outline-search')!;
    const note = (): HTMLElement => document.querySelector<HTMLElement>('#pbody .search-note')!;
    const rows = (): number => document.querySelectorAll('#pbody [role=tree] [role=treeitem]').length;
    const type = async (text: string, want: (s: string) => boolean): Promise<void> => {
      input().value = text;
      input().dispatchEvent(new Event('input', { bubbles: true }));
      await vi.waitFor(
        () => {
          if (note().hidden || !want(note().textContent ?? '')) throw new Error(`찾기 「${text}」 기다림`);
        },
        { timeout: CASE_MS, interval: 10 },
      );
      await settle();
    };
    await type('없는-이름-r311', (s) => s.includes('찾은 항목이 없습니다'));
    if (rows() !== 0 || !note().hasAttribute('aria-live') || note().closest('[hidden]')) bad.push(`찾기 0 (가)(라) 줄 ${rows()}·aria-live ${note().getAttribute('aria-live')}`);
    bad.push(...scan(document.getElementById('pbody')!, '찾기 0'), ...langBad('찾기 0', [[note().textContent ?? '']]));
    await type(q, (s) => /찾은 항목 \d/.test(s));
    if (!rows()) bad.push(`찾기 「${q}」 (마) 줄이 돌아오지 않음 — 「${note().textContent}」`);
    press(input(), 'Escape', 'Escape');
    await settle();
    if (input().value || !note().hidden || !rows()) bad.push(`찾기 Esc (마) 나무로 돌아오지 않음(칸 「${input().value}」·안내 숨음 ${note().hidden}·줄 ${rows()})`);
    document.querySelector<HTMLButtonElement>('#ptab-tags')!.click();
    await settle();
    bad.push(...uncaught.slice(errs).map((x) => `예제·찾기 (나) 잡히지 않은 예외·거절: ${x}`));
    expect(bad, report(bad)).toEqual([]);
  });

  // 479차: 전에는 「안내만 뜨고 앞 문서 그대로(255차 규칙)」를 기대로 굳혔다 — SketchUp은 열기가 열린 모형을 바꾸고(포럼 근거) 빈 모형도 빈 화면으로 열므로
  // 빈 모형도 앞 문서를 바꾼다(열지 못한 파일만 255차 규칙 그대로 — tests/app/emptyopen479)
  it('빈 모형을 문서가 열린 채 열면 그 모형이 문서가 되고 안내가 뜬다(479차) — 보이는 형상이 섞인 모형에는 빈 상태 알림이 없다((바))', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const prev = a.doc;
    await open('blank.skp', blankFile());
    const n = noticeNow();
    if (a.doc === prev || a.doc?.name !== 'blank.skp' || visibleItems() || !n.shown || n.kind !== 'info' || !n.text.includes('모형이 비어 있습니다'))
      bad.push(`문서가 열린 채 빈 모형 (다) 문서·안내: 문서 ${String(a.doc?.name)}·보이는 항목 ${visibleItems()}·${JSON.stringify(n)}`);
    bad.push(...idle('문서가 열린 채 빈 모형'));
    await open('mixed.skp', mixedFile());
    const m = noticeNow();
    if (a.doc?.name !== 'mixed.skp' || m.shown || !visibleItems()) bad.push(`섞인 모형 (바) 문서 ${String(a.doc?.name)}·보이는 항목 ${visibleItems()}·알림 ${JSON.stringify(m)}(빈 상태 알림이 뜨면 안 됨)`);
    bad.push(...idle('섞인 모형'), ...finite('섞인 모형'));
    bad.push(...uncaught.slice(errs).map((x) => `빈 모형·섞인 모형 (나) 잡히지 않은 예외·거절: ${x}`));
    expect(bad, report(bad)).toEqual([]);
  });

  it('숨긴 형상만 있는 모형: 빈 3D 보기에 「모두 숨겨져 있음」 안내(role=status)와 「숨긴 형상 보기」 — 맞춰 보기·걷기·단면이 유한하고, 숨긴 형상 보기를 켜면 형상이 보인다', async () => {
    const bad: string[] = [];
    const where = '숨긴 형상만';
    const errs = uncaught.length;
    await open('hidden-only.skp', hiddenFile());
    bad.push(...idle(where));
    if (a.doc?.name !== 'hidden-only.skp') bad.push(`${where}: 문서가 열리지 않음(${String(a.doc?.name)})`);
    const shown = visibleItems();
    if (shown) bad.push(`${where}: 처음부터 보이는 항목 ${shown}(시험 틀 — 형상이 모두 숨긴 형상이어야)`);
    const n = noticeNow();
    if (!n.shown || n.kind !== 'info' || n.role !== 'status' || !n.text.includes('hidden-only.skp') || !n.text.includes('숨긴 형상 보기'))
      bad.push(`${where} (다)(라) 빈 3D 보기에 「숨긴 형상 보기」 안내(role=status)가 없음 — 알림 ${JSON.stringify(n)}`);
    if (a.notice && n.shown) bad.push(...langBad(`${where} 알림`, [a.notice.title, a.notice.text]));
    bad.push(...finite(`${where} 열기`));
    // (나) 보기 맞추기(F)·걷기·단면 — 보이는 것이 없어도 값이 유한
    const cv = a.viewer!.canvas;
    call(bad, `${where} 키 F`, () => press(cv, 'f', 'KeyF'));
    await settle();
    bad.push(...finite(`${where} F`));
    call(bad, `${where} 걷기`, () => a.setWalk(true));
    await settle();
    bad.push(...finite(`${where} 걷기`));
    call(bad, `${where} 걷기 끝`, () => a.setWalk(false));
    call(bad, `${where} 단면 X`, () => a.setSectionAxis('x'));
    await settle();
    bad.push(...finite(`${where} 단면`));
    call(bad, `${where} 단면 끔`, () => a.setSectionAxis(null));
    await settle();
    // (가) 패널 탭 넷, 태그·재질 탭의 「숨긴 형상 보기」 칸이 켜 있음(켤 수 있음)
    bad.push(...(await panelTabs(where)));
    const toggle = [...document.querySelectorAll<HTMLInputElement>('#pbody input[type=checkbox]')].find((c) => c.getAttribute('aria-label') === '숨긴 형상 보기');
    if (!toggle || toggle.disabled) bad.push(`${where} (다) 「숨긴 형상 보기」 칸이 없거나 꺼짐`);
    // (마) 숨긴 형상 보기를 켜면 형상이 보인다
    call(bad, `${where} 숨긴 형상 보기`, () => a.setShowHidden(true));
    await settle();
    if (!visibleItems()) bad.push(`${where} (마) 숨긴 형상 보기를 켜도 보이는 항목 0`);
    bad.push(...finite(`${where} 숨긴 형상 보기`));
    call(bad, `${where} 숨긴 형상 끄기`, () => a.setShowHidden(false));
    await settle();
    bad.push(...uncaught.slice(errs).map((x) => `${where} (나) 잡히지 않은 예외·거절: ${x}`));
    expect(bad, report(bad)).toEqual([]);
  });

  it('장면 0·재질 0·그룹·컴포넌트 0인 모형: 알림 없이 열리고 장면 탭 줄 숨김, PageDown·장면 재생·측정이 예외 없이 끔 꼴, 패널 탭 넷에 뜻 없는 값·머리만 남은 칸 없음, 태그·재질 0은 「없습니다」', async () => {
    const bad: string[] = [];
    const where = '장면·재질·구성 0';
    const errs = uncaught.length;
    await open('plain.skp', plainFile());
    bad.push(...idle(where));
    const d = a.doc!;
    const n = noticeNow();
    if (d.name !== 'plain.skp' || n.shown || !visibleItems()) bad.push(`${where} (바) 보통 화면이 아님(문서 ${d.name}·보이는 항목 ${visibleItems()}·알림 ${JSON.stringify(n)})`);
    if (d.pages.length || !a.els.sceneTabs.hidden) bad.push(`${where} (나) 장면 ${d.pages.length}개·장면 탭 줄 숨음 ${a.els.sceneTabs.hidden}`);
    // (나) 다음·이전 장면 키, 장면 재생, 다음 장면 명령 — 바뀌는 것 없음·예외 없음
    const cv = a.viewer!.canvas;
    call(bad, `${where} PageDown`, () => press(cv, 'PageDown', 'PageDown'));
    call(bad, `${where} PageUp`, () => press(cv, 'PageUp', 'PageUp'));
    call(bad, `${where} 장면 재생`, () => a.toggleSlideshow());
    call(bad, `${where} 다음 장면`, () => a.stepPage(1));
    call(bad, `${where} 맞춰 보기(고른 것 없음)`, () => a.zoomToSelection());
    call(bad, `${where} 키 F`, () => press(cv, 'f', 'KeyF'));
    await settle();
    if (d.page !== null || a.sliding) bad.push(`${where} (나) 장면 없이 장면 ${String(d.page)}·재생 ${a.sliding}`);
    bad.push(...finite(where));
    // (나) 측정: 결과·기록이 없으면 다시 재기·복사·기록 단추가 꺼지고 안내 글이 있다
    call(bad, `${where} 줄자 켜기`, () => a.toggleMeasure(true));
    await settle();
    const mt = (a.els.measureText.textContent ?? '').trim();
    if (a.els.measureBar.hidden || !mt || BAD.test(mt) || !a.els.measureClear.disabled || !a.els.measureCopy.disabled || !a.els.measureLogBtn.disabled)
      bad.push(`${where} (가)(나) 측정 띠: 숨음 ${a.els.measureBar.hidden}·글 「${mt}」·다시 재기 끔 ${a.els.measureClear.disabled}·복사 끔 ${a.els.measureCopy.disabled}·기록 끔 ${a.els.measureLogBtn.disabled}`);
    call(bad, `${where} 줄자 끄기`, () => a.toggleMeasure(false));
    await settle();
    // (가) 패널 탭 넷·상태 막대
    bad.push(...(await panelTabs(where)), ...scan(a.els.stMain, `${where} 상태 막대`));
    // 태그·재질 0: 형상이 있는 파일은 기본 태그 줄이 늘 있어(doc.ts tagRows) 목록을 비운 문서로 그 탭을 다시 그린다
    const tags = d.tags;
    const mats = d.materials;
    const dd = d as unknown as { tags: unknown[]; materials: unknown[] };
    dd.tags = [];
    dd.materials = [];
    try {
      a.panel.rerender();
      await settle();
      const body = document.getElementById('pbody')!;
      const txt = (body.textContent ?? '').replace(/\s+/g, ' ');
      for (const want of ['태그 0개', '태그가 없습니다.', '재질 0개', '재질이 없습니다.']) if (!txt.includes(want)) bad.push(`${where} 태그·재질 0 (가) 「${want}」가 없음`);
      bad.push(...scan(body, `${where} 태그·재질 0`), ...langBad('태그·재질 0', [['태그가 없습니다.'], ['재질이 없습니다.'], ['해석기가 남긴 경고가 없습니다.']]));
    } finally {
      dd.tags = tags as unknown[];
      dd.materials = mats as unknown[];
      a.panel.rerender();
      await settle();
    }
    bad.push(...uncaught.slice(errs).map((x) => `${where} (나) 잡히지 않은 예외·거절: ${x}`));
    expect(bad, report(bad)).toEqual([]);
  });
});
