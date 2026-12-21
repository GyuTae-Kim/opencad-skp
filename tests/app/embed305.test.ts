// @vitest-environment jsdom
/**
 * 305차: 다른 웹페이지 안에 넣었을 때(iframe 임베드) 견딤 감사(NC 291차와 같은 주제).
 * 넣는 쪽(남의 사이트)은 iframe에 sandbox(allow-scripts만 — 출처가 불투명 'null'이 되어 저장소가 던지고, 내려받기·새 창·대화 상자가 막힘)·
 * allow 없음(클립보드·전체 화면 막힘)·제3자 저장소 막힘·아주 작은 틀(0×0 숨긴 틀)을 두고, 부모가 파일·이상한 글을 넘긴다.
 * (가) 막힌 틀에서 앱이 잡히지 않은 오류 없이 열리고 막힌 기능은 알아듣는 한 줄 글로 — 불투명 출처에서는 해석 워커를 만들 수 없다(모듈 워커는 같은 출처에서만):
 *     영어 원문 오류(「Failed to construct 'Worker'…」) 대신 사전 글, 알림은 한 칸(쌓이지 않음), 전체 화면·방문 통계 메뉴는 없음, 복사는 「못 했다」를 돌려줌,
 * (나) 부모가 넘긴 파일이 여럿이면 첫 파일을 열고 끌어 놓기(293차)와 같은 안내, 1 GiB 넘는 파일도 크기로 거절하지 않고(앱의 열기가 독립 앱과 같은 길로 — 527차부터 앱도 크기 한도 없음),
 *     0바이트·SKP 아님은 독립 앱 열기와 같은 글, .skp가 아닌 이름은 site-kit이 부모에 unsupported(앱 화면 그대로), 같은 파일 두 번은 최근 문서 한 줄,
 * (다) 이상한 글(다른 창·객체 아님·다른 약속·파일 아닌 값·아주 많은 파일·이름에 `/`)은 site-kit이 버리거나 bad-request — 앱 상태·알림 그대로, 잡히지 않은 오류 0,
 * (라) 크기 0 틀에서 열고 200×150·세로 320×560으로 커져도 카메라·화면 글에 NaN 없음.
 * 실제 앱 입구(src/app/main.ts)를 「틀 안」 전역(self ≠ top)으로 불러와 site-kit acceptEmbeddedFiles가 실제로 창 message를 듣게 하고,
 * 부모 글은 창 사건으로, 부모에게 가는 답은 postMessage를 가로채 모은다. 해석 워커는 같은 스레드(openlink304 꼴) — 불투명 출처에서는
 * Chrome처럼 생성자가 SecurityError를 던진다. 어긴 것 목록 전체를 메시지로 내고, 파일 끝에 바꾼 전역·앱을 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { copyText } from '../../src/app/clipboard';
import { RecentStore, type RecentBackend, type RecentEntry } from '../../src/app/recent';
import { sampleSkpBytes } from '../../src/app/sample';
import type { SkpDoc } from '../../src/app/doc';

/** 넣은 웹페이지가 파일 읽기를 막았을 때의 사전 글(client.ts) */
const BLOCKED = '이 앱을 넣은 웹페이지가 파일 읽기를 막았습니다. 앱을 따로 열어 여세요.';
const SAMPLE = sampleSkpBytes();

// ───────────────────────── 해석 워커를 같은 스레드에서(openlink304 꼴) ─────────────────────────

let current: FakeParseWorker | null = null;
const scope = {
  onmessage: null as ((ev: MessageEvent) => unknown) | null,
  postMessage(data: unknown): void {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
};
/** 만든 해석 워커 수(불투명 출처에서 만들려 한 수 포함) */
let workerTries = 0;
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    workerTries++;
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    // 불투명 출처(sandbox에 allow-same-origin 없음): 모듈 워커는 같은 출처에서만 받는다 — Chrome·Safari는 생성자가 바로 던진다
    if (globalThis.origin === 'null') throw new DOMException(`Failed to construct 'Worker': Script at '${String(url)}' cannot be accessed from origin 'null'.`, 'SecurityError');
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

// ───────────────────────── 기다리기(공용 규칙 13번) ─────────────────────────

/** 다시 그리기·번역층을 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초 */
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
/** 전역 칸을 바꾸고 되돌림을 적는다(없던 칸은 지운다) */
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
const blocked = (what: string) => (): never => {
  throw new DOMException(`${what}: The document is sandboxed and lacks the 'allow-same-origin' flag.`, 'SecurityError');
};

/** 부모에게 간 답(site-kit이 parent.postMessage로 보냄 — vitest jsdom에서 parent는 이 창) */
const sent: { message: Record<string, unknown>; origin: string }[] = [];
const replies = (id: string): string[] => sent.filter((s) => s.message.id === id).map((s) => `${String(s.message.type)}${s.message.code ? `:${String(s.message.code)}` : ''}`);
/** 부모 글: 바로 위 창(이 창 — parent)에서 온 message 사건 */
function post(data: unknown, source: unknown = globalThis, origin = 'https://blog.example'): void {
  const ev = new Event('message');
  Object.defineProperties(ev, { data: { value: data }, origin: { value: origin }, source: { value: source } });
  window.dispatchEvent(ev);
}
const open = (id: string, files: { name: string; data: unknown }[]): void => post({ type: 'opencad:open', protocol: 1, id, files });

const uncaught: string[] = [];

// ───────────────────────── 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; getCamera(): unknown; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  recent: RecentStore;
  root: HTMLElement;
  els: { busy: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  closeNotice(): void;
  closeMenu(): void;
  openSample(): Promise<void>;
  openFile(file: File): Promise<boolean>;
  toggleThemeMenu(): void;
  toggleMoreMenu(): void;
}
let app: Inner;
/** 틀 안으로 보이게(self ≠ top — site-kit isFramed) 하는 동안 */
let framed: (() => void) | null = null;
const frame = (): void => {
  framed = swap(globalThis, 'self', { value: { frame: true }, writable: true });
};
const unframe = (): void => {
  framed?.();
  framed = null;
};

const notice = (): { shown: boolean; title: string; text: string } => {
  const n = app.els.notice;
  return { shown: !n.hidden, title: n.querySelector('.notice-text > b')?.textContent ?? '', text: n.querySelector('.notice-text > span')?.textContent ?? '' };
};
const idle = (): boolean => app.els.busy.hidden && !app.busy && app.parsingSeq === 0;
const menuLabels = (): string[] => [...document.querySelectorAll('.menu .menu-label')].map((el) => el.textContent ?? '');
/** 숫자가 모두 유한한지(카메라 — 배열·객체 안까지) */
const finite = (v: unknown): boolean => (typeof v === 'number' ? Number.isFinite(v) : Array.isArray(v) ? v.every(finite) : v && typeof v === 'object' ? Object.values(v).every(finite) : true);

/** 메모리 최근 문서 바탕(줄과 바이트를 따로 — openlink304 꼴): 지우는 부름 수를 센다 */
function memBackend(): RecentBackend & { removes: number } {
  const rows = new Map<string, RecentEntry>();
  const bytes = new Map<string, Blob>();
  const m = {
    removes: 0,
    entries: async () => [...rows.values()].map((e) => ({ ...e })),
    put: async (e: RecentEntry, d: Blob | ArrayBuffer) => {
      rows.set(e.id, { ...e });
      bytes.set(e.id, d instanceof Blob ? d : new Blob([d]));
    },
    touch: async (e: RecentEntry) => void rows.set(e.id, { ...e }),
    data: async (id: string) => bytes.get(id) ?? null,
    dataKeys: async () => [...bytes.keys()],
    remove: async (ids: string[]) => {
      m.removes++;
      for (const id of ids) {
        rows.delete(id);
        bytes.delete(id);
      }
    },
    clear: async () => {
      m.removes++;
      rows.clear();
      bytes.clear();
    },
  };
  return m as RecentBackend & { removes: number };
}

describe('305차: 다른 웹페이지 안(iframe)에 넣은 앱 — 막힌 틀·부모가 넘기는 파일·이상한 글·크기 0 틀', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(공용 규칙 5번 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview')]) await m;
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
    u.createObjectURL = () => 'blob:r305';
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
    // 잡히지 않은 예외·약속 거부(process·창)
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
    // 막힌 틀: sandbox(allow-scripts만) — 불투명 출처, 저장소는 읽기만 해도 던짐, IndexedDB도. allow 없음 — 클립보드(jsdom에 없음)·전체 화면 없음.
    // allow-popups 없음 — window.open은 null. 숨긴 틀 — 창 크기 0
    swap(globalThis, 'origin', { get: () => 'null' });
    swap(globalThis, 'localStorage', { get: blocked('localStorage') });
    swap(globalThis, 'indexedDB', { get: blocked('indexedDB') });
    swap(document, 'fullscreenEnabled', { get: () => false });
    swap(globalThis, 'open', { value: () => null, writable: true });
    swap(globalThis, 'innerWidth', { value: 0, writable: true });
    swap(globalThis, 'innerHeight', { value: 0, writable: true });
    const postMessage = globalThis.postMessage;
    globalThis.postMessage = ((message: unknown, origin: string) => void sent.push({ message: message as Record<string, unknown>, origin })) as typeof globalThis.postMessage;
    undo.push(() => (globalThis.postMessage = postMessage));
    // 실제 앱 입구를 틀 안으로 불러온다(맨 위 창이 아님 — site-kit이 부모 글을 듣는다)
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    frame();
    try {
      await import('../../src/app/main');
    } finally {
      unframe();
    }
    const handle = (globalThis as { opencadApp?: { app: unknown } }).opencadApp;
    expect(handle, 'main.ts가 앱을 세우지 않음').toBeTruthy();
    app = handle!.app as Inner;
    expect(await app.ensureViewer()).toBe(true);
    expect(await until(() => !!app.measureTool), '측정 도구를 만드는 중').toBe(true);
    await settle();
  });
  afterAll(() => {
    unframe();
    app?.measureTool?.dispose();
    app?.viewer?.dispose();
    Reflect.deleteProperty(globalThis, 'opencadApp');
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-embedded');
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('(가) sandbox(allow-scripts만 — 불투명 출처)·저장소 막힘·allow 없음 틀: 오류 없이 열리고, 파일 열기는 영어 원문 대신 사전 글 한 칸, 전체 화면·방문 통계 메뉴 없음, 복사는 못 했다고 돌려줌', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    if (uncaught.length) bad.push(`(가) 앱을 세우는 동안 잡히지 않은 오류: ${uncaught.join(' | ')}`);
    if (!document.documentElement.hasAttribute('data-embedded')) bad.push('넣은 화면 표시(data-embedded)가 없음');
    const ready = sent.find((s) => s.message.type === 'opencad:ready');
    if (JSON.stringify(ready) !== JSON.stringify({ message: { type: 'opencad:ready', protocol: 1, accept: ['.skp'] }, origin: '*' })) bad.push(`부모에 ready ${JSON.stringify(ready)}`);
    // 넣은 화면의 메뉴: 방문 통계 설정·전체 화면(allow에 fullscreen 없음)은 두지 않는다
    frame();
    try {
      app.toggleThemeMenu();
      if (menuLabels().some((l) => l.includes('방문 통계'))) bad.push(`(가) 넣은 화면 앱 설정 메뉴에 방문 통계 설정: ${menuLabels().join(' · ')}`);
      app.closeMenu();
    } finally {
      unframe();
    }
    // 부모가 넘긴 파일: 불투명 출처라 해석 워커를 만들 수 없다 — 알아듣는 사전 글(영어 원문·새 버전 안내가 아님), 부모에는 done(앱 화면이 알림)
    open('a', [{ name: 'a.skp', data: SAMPLE.slice().buffer }]);
    if (!(await until(() => replies('a').length > 0 && idle()))) bad.push(`부모 열기 a: 답 ${JSON.stringify(replies('a'))}·덮개 ${idle()}`);
    await settle();
    const want = { shown: true, title: '"a.skp" 파일을 열지 못했습니다', text: BLOCKED };
    if (JSON.stringify(notice()) !== JSON.stringify(want)) bad.push(`(가) 불투명 출처에서 부모가 넘긴 파일: 알림 ${JSON.stringify(notice())} — 기대 ${JSON.stringify(want)}`);
    if (JSON.stringify(replies('a')) !== JSON.stringify(['opencad:done'])) bad.push(`부모에 간 답 a ${JSON.stringify(replies('a'))}`);
    // 예제 열기도 같은 글(한 칸 — 쌓이지 않음)
    await app.openSample();
    await settle();
    if (notice().text !== BLOCKED) bad.push(`(가) 불투명 출처에서 예제 열기: 알림 ${JSON.stringify(notice())}`);
    const boxes = document.querySelectorAll('.notice:not([hidden])').length;
    if (boxes !== 1) bad.push(`(가) 떠 있는 알림 상자 ${boxes}개(한 칸이어야)`);
    if (app.doc) bad.push(`문서가 열림 ${app.doc.name}`);
    // 클립보드 막힘(writeText 없음·execCommand 없음): 던지지 않고 false — 앱은 「복사하지 못했습니다」, 숨긴 글 칸이 남지 않는다
    const btn = document.body.appendChild(document.createElement('button'));
    btn.focus();
    if ((await copyText('12 mm')) !== false) bad.push('(가) 막힌 클립보드 복사가 true');
    if (document.querySelector('textarea[readonly]')) bad.push('(가) 복사용 숨긴 글 칸이 남음');
    if (document.activeElement !== btn) bad.push('(가) 복사 뒤 초점이 누른 버튼에 없음');
    btn.remove();
    app.closeNotice();
    bad.push(...uncaught.slice(errs).map((e) => `(가) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(나)(바) allow-same-origin 틀(저장소는 막힘): 여럿은 첫 파일과 끌어 놓기 같은 안내, 1 GiB 넘어도 거절하지 않음, 0바이트는 독립 앱과 같은 글, .skp 아닌 이름은 site-kit 몫, 같은 파일 두 번은 최근 문서 한 줄', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    // 같은 출처 틀(allow-same-origin)로 — 해석 워커를 만들 수 있다. 저장소는 그대로 막힘(제3자 저장소 막힘): 최근 문서는 메모리 바탕으로 본다
    swap(globalThis, 'origin', { get: () => location.origin });
    workerTries = 0;
    const mem = memBackend();
    const saved = app.recent;
    app.recent = new RecentStore(mem);
    try {
      // 여럿: 첫 파일을 열고 293차 끌어 놓기와 같은 가벼운 안내
      open('m', [
        { name: 'one.skp', data: new Blob([SAMPLE as BlobPart]) },
        { name: 'two.skp', data: SAMPLE.slice().buffer },
        { name: 'three.SKP', data: new Blob([SAMPLE as BlobPart]) },
      ]);
      if (!(await until(() => replies('m').length > 0 && idle()))) bad.push(`여럿: 답 ${JSON.stringify(replies('m'))}`);
      await settle();
      if (app.doc?.name !== 'one.skp') bad.push(`(나) 여럿: 연 문서 ${app.doc?.name} — one.skp여야`);
      const many = { shown: true, title: '놓은 파일 3개 가운데 "one.skp"만 열었습니다', text: '' };
      if (JSON.stringify(notice()) !== JSON.stringify(many)) bad.push(`(나) 여럿: 알림 ${JSON.stringify(notice())} — 기대 ${JSON.stringify(many)}(나머지를 말없이 버림)`);
      if (JSON.stringify(replies('m')) !== JSON.stringify(['opencad:done'])) bad.push(`여럿: 부모 답 ${JSON.stringify(replies('m'))}`);
      app.closeNotice();
      // 전체 화면이 막힌 틀(allow에 fullscreen 없음 — fullscreenEnabled false): 보기 설정 메뉴에 「전체 화면」이 없다(누를 것이 없음)
      app.toggleMoreMenu();
      const more = menuLabels();
      if (!more.length || more.includes('전체 화면')) bad.push(`(가) 전체 화면이 막힌 틀의 보기 설정 메뉴: ${more.join(' · ')}`);
      app.closeMenu();
      // 아주 큼(합 1.2 GiB — site-kit 기본 상한 1 GiB 위): 크기로 거절하지 않고 연다(527차부터 앱도 크기 한도 없음)
      const big = new Blob([SAMPLE as BlobPart]);
      Object.defineProperty(big, 'size', { value: 1.2 * 1024 ** 3 });
      open('g', [{ name: 'big.skp', data: big }]);
      if (!(await until(() => replies('g').length > 0 && idle()))) bad.push(`아주 큼: 답 ${JSON.stringify(replies('g'))}`);
      await settle();
      if (app.doc?.name !== 'big.skp' || JSON.stringify(replies('g')) !== JSON.stringify(['opencad:done']))
        bad.push(`(나) 1.2 GiB: 문서 ${app.doc?.name}·부모 답 ${JSON.stringify(replies('g'))} — 크기로 말없이 거절(독립 앱은 엶)`);
      // 0바이트 .skp: 독립 앱 열기(openFile)와 같은 제목·글
      open('z', [{ name: 'zero.skp', data: new ArrayBuffer(0) }]);
      if (!(await until(() => replies('z').length > 0 && idle()))) bad.push(`0바이트: 답 ${JSON.stringify(replies('z'))}`);
      await settle();
      const fromParent = notice();
      app.closeNotice();
      await app.openFile(new File([], 'zero.skp'));
      await settle();
      const direct = notice();
      // 311차: 0바이트 까닭 글은 「파일이 비어 있습니다(0바이트)」(빈 상태 견딤 감사 — 전에는 「SketchUp 파일이 아닙니다」)
      if (!fromParent.shown || JSON.stringify(fromParent) !== JSON.stringify(direct) || !fromParent.text.includes('파일이 비어 있습니다(0바이트)'))
        bad.push(`(나) 0바이트: 부모 ${JSON.stringify(fromParent)} — 독립 열기 ${JSON.stringify(direct)}`);
      app.closeNotice();
      // .skp가 아닌 이름: site-kit이 거르고 부모에 unsupported(앱 화면·문서 그대로 — site-kit 몫)
      const before = app.doc;
      open('d', [{ name: 'plan.dwg', data: new ArrayBuffer(8) }]);
      await settle();
      if (JSON.stringify(replies('d')) !== JSON.stringify(['opencad:error:unsupported']) || app.doc !== before || notice().shown)
        bad.push(`.skp 아닌 이름: 답 ${JSON.stringify(replies('d'))}·문서 ${app.doc?.name}·알림 ${notice().shown}`);
      // 같은 파일 거듭(빠르게 두 번): 뒤 것이 앞 것을 밀고 열며 둘 다 done, 최근 문서는 한 줄(지우는 부름 0)
      open('t1', [{ name: 'twice.skp', data: new Blob([SAMPLE as BlobPart]) }]);
      open('t2', [{ name: 'twice.skp', data: new Blob([SAMPLE as BlobPart]) }]);
      if (!(await until(() => replies('t1').length > 0 && replies('t2').length > 0 && idle()))) bad.push(`두 번: 답 ${JSON.stringify([replies('t1'), replies('t2')])}`);
      await settle();
      // 최근 문서 넣기는 연 뒤 기다리지 않고 돈다 — 들어올 때까지(마감 5초)
      let rows: string[] = [];
      await vi
        .waitFor(
          async () => {
            rows = (await mem.entries()).map((e) => e.name);
            if (!rows.includes('twice.skp')) throw new Error('아직');
          },
          { timeout: 5_000, interval: 5 },
        )
        .catch(() => undefined);
      if (app.doc?.name !== 'twice.skp' || rows.filter((n) => n === 'twice.skp').length !== 1) bad.push(`(나)(바) 같은 파일 두 번: 문서 ${app.doc?.name}·최근 문서 ${JSON.stringify(rows)}`);
      if (mem.removes) bad.push(`(바) 최근 문서 지우는 부름 ${mem.removes}`);
      if (notice().shown) bad.push(`같은 파일 두 번: 알림 ${JSON.stringify(notice())}`);
    } finally {
      app.recent = saved;
    }
    bad.push(...uncaught.slice(errs).map((e) => `(나) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(다) 이상한 글(다른 창·객체 아님·다른 약속·id 없음·파일 아닌 값·빈·아주 많은 파일·이름에 경로 글자·아주 긴 이름): 앱은 그대로, 부모에는 site-kit의 bad-request, ping에는 ready', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    const doc = app.doc;
    const n0 = sent.length;
    const sk = (name: string, data: unknown = new ArrayBuffer(4)): { name: string; data: unknown } => ({ name, data });
    // 다른 창에서 온 것·객체 아님·opencad가 아닌 글은 답 없이 버린다
    post({ type: 'opencad:open', protocol: 1, id: 'x1', files: [sk('a.skp')] }, { other: true });
    for (const data of [null, 'opencad:open', 42, [], { type: 1 }, { type: 'hello' }, { type: 'opencad:done', protocol: 1, id: 'x2' }]) post(data);
    // 약속이 맞지 않으면 bad-request(앱에 넘기지 않음)
    const cases: [string, unknown][] = [
      ['p2', { type: 'opencad:open', protocol: 2, id: 'p2', files: [sk('a.skp')] }],
      ['noid', { type: 'opencad:open', protocol: 1, files: [sk('a.skp')] }],
      ['nf', { type: 'opencad:open', protocol: 1, id: 'nf', files: 'a.skp' }],
      ['empty', { type: 'opencad:open', protocol: 1, id: 'empty', files: [] }],
      ['many', { type: 'opencad:open', protocol: 1, id: 'many', files: Array.from({ length: 33 }, (_, i) => sk(`m${i}.skp`)) }],
      ['slash', { type: 'opencad:open', protocol: 1, id: 'slash', files: [sk('../a.skp')] }],
      ['blank', { type: 'opencad:open', protocol: 1, id: 'blank', files: [sk('   ')] }],
      ['long', { type: 'opencad:open', protocol: 1, id: 'long', files: [sk(`${'a'.repeat(300)}.skp`)] }],
      ['str', { type: 'opencad:open', protocol: 1, id: 'str', files: [sk('a.skp', 'SketchUp Model')] }],
      ['num', { type: 'opencad:open', protocol: 1, id: 'num', files: [sk('a.skp', 7)] }],
      ['nul', { type: 'opencad:open', protocol: 1, id: 'nul', files: [null] }],
    ];
    for (const [, data] of cases) post(data);
    post({ type: 'opencad:ping', protocol: 1 });
    await settle();
    const got = sent.slice(n0).map((s) => `${String(s.message.type)}${s.message.code ? `:${String(s.message.code)}` : ''}@${s.message.id === undefined ? '' : String(s.message.id)}`);
    const want = [...cases.map(([id]) => `opencad:error:bad-request@${id === 'noid' ? 'null' : id}`), 'opencad:ready@'];
    if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`(다) 부모에 간 답 ${JSON.stringify(got)} — 기대 ${JSON.stringify(want)}`);
    if (app.doc !== doc) bad.push(`(다) 이상한 글이 문서를 바꿈: ${app.doc?.name}`);
    if (notice().shown) bad.push(`(다) 이상한 글에 알림 ${JSON.stringify(notice())}`);
    if (!idle()) bad.push('(다) 이상한 글 뒤 여는 중 덮개가 남음');
    bad.push(...uncaught.slice(errs).map((e) => `(다) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(라) 크기 0 틀(숨긴 틀)에서 연 뒤 200×150·세로 320×560으로 커져도 카메라·화면 글·가르개 값에 NaN이 없고 오류가 없다', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    await app.openSample();
    await settle();
    const v = app.viewer!;
    if (!app.doc) bad.push('크기 0 틀에서 예제가 열리지 않음');
    const check = (when: string): void => {
      if (!finite(v.getCamera())) bad.push(`(라) ${when}: 카메라에 유한하지 않은 값 ${JSON.stringify(v.getCamera())}`);
      if (document.body.innerHTML.includes('NaN')) bad.push(`(라) ${when}: 화면 글·속성에 NaN — ${(/[^<>]{0,40}NaN[^<>]{0,40}/.exec(document.body.innerHTML) ?? [''])[0]}`);
    };
    check('크기 0');
    const cv = v.canvas;
    for (const [w, h, cw, ch] of [
      [200, 150, 200, 60],
      [320, 560, 320, 400],
    ] as const) {
      swap(globalThis, 'innerWidth', { value: w, writable: true });
      swap(globalThis, 'innerHeight', { value: h, writable: true });
      swap(cv, 'clientWidth', { get: () => cw });
      swap(cv, 'clientHeight', { get: () => ch });
      window.dispatchEvent(new Event('resize'));
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      await settle();
      check(`${w}×${h}`);
    }
    bad.push(...uncaught.slice(errs).map((e) => `(라) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
