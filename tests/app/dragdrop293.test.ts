// @vitest-environment jsdom
/**
 * 293차: 끌어 놓기(파일 드롭) 견딤 감사 — 270차(dragdrop270 — 끊긴 끌기의 덮개·파일이 아닌 끌기 놓기 막음·엇난 놓기의 앞 문서)가 지킨 것 위에서 남은 빈틈을 본다.
 * (가) 파일이 아닌 끌기 — 앱이 그린 그림(재질 견본·정보 탭 미리보기)은 크롬·파이어폭스가 끌기에 'Files'를 싣는다: 끌기가 시작되면 「놓으면 엽니다」 덮개가 뜨고
 *     놓으면 그 그림을 열려다 오류 알림이 떴다(STEP 290차 머리 줄 그림 꼴). 앱 안 글·링크 끌기는 덮개 없이 놓기를 막는다(270차).
 * (나) 아이 요소를 지날 때 덮개가 깜빡이지 않고(들어옴·나감 어느 차례든 한 작업 안에서 셈이 1 이상으로 끝남), 창 밖·Esc·덮개 밖 요소 놓기에 걷히며,
 *     끄는 동안 앞 열기가 끝나며 초점을 옮겨도 덮개는 그대로(NC 278차 꼴).
 * (다) 여러 파일을 놓으면 무엇을 열었는지 알린다(첫 파일만 연다 — 연 뒤 가벼운 안내 하나).
 * (라) 파일 목록이 빈 끌기(파일 약속)·읽지 못하는 항목은 던지지 않고 앞 모형·덮개·여는 중 표시가 남지 않는다.
 * (마) 메뉴·겹친 것 목록·그림 저장 창을 연 채 놓으면 그 칸이 닫히고 초점은 연 단추·3D 보기로(문서로 빠지지 않음), 닫기 지켜보개(CloseWatcher)도 거둔다.
 *     바로 가기 안내(문서 값 없음)는 그대로, 걷기는 꺼진다.
 * jsdom에는 DataTransfer·DragEvent·CloseWatcher가 없다 — 가짜(types·files·items, 만들기·destroy 셈)를 두고 파일 끝에 지운다(공용 규칙 18·19).
 * 앱은 실제 앱(SkpViewerApp + 번역층 + 실제 코어 뷰어 — 가짜 WebGL2), 가짜 Worker가 실제 해석 워커 모듈과 메시지를 주고받는다(dragdrop270 꼴). 기다림은 조건과 마감 시간(13번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

const STORED = sampleSkpBytes();
const skp = (name: string): File => new File([STORED as BlobPart], name);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...new Uint8Array(17)]);

// ───────────────────────── 해석 워커 흉내(dragdrop270 꼴) ─────────────────────────

interface WorkerScope {
  onmessage: ((ev: MessageEvent) => unknown) | null;
  onmessageerror: ((ev: MessageEvent) => unknown) | null;
  postMessage(data: unknown, transfer?: Transferable[]): void;
  addEventListener(type: string, fn: (ev: MessageEvent) => void): void;
}
let current: FakeParseWorker | null = null;
const scope: WorkerScope = {
  onmessage: null,
  onmessageerror: null,
  postMessage: (data) => {
    const w = current;
    if (w) setTimeout(() => w.deliver(data), 0);
  },
  addEventListener: () => undefined,
};
class FakeParseWorker {
  onmessage: ((ev: MessageEvent) => void) | null = null;
  onerror: ((ev: ErrorEvent) => void) | null = null;
  onmessageerror: ((ev: MessageEvent) => void) | null = null;
  private dead = false;
  constructor(url: URL | string) {
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    current = this;
  }
  postMessage(data: unknown): void {
    if (this.dead) return;
    setTimeout(() => {
      if (!this.dead) void scope.onmessage?.({ data } as MessageEvent);
    }, 0);
  }
  deliver(data: unknown): void {
    if (!this.dead) this.onmessage?.({ data } as MessageEvent);
  }
  terminate(): void {
    this.dead = true;
    if (current === this) current = null;
  }
}

// ───────────────────────── 가짜 CloseWatcher(backbutton290 꼴) ─────────────────────────

class FakeCloseWatcher {
  static live: FakeCloseWatcher[] = [];
  onclose: ((e: Event) => void) | null = null;
  constructor() {
    FakeCloseWatcher.live.push(this);
  }
  destroy(): void {
    const i = FakeCloseWatcher.live.indexOf(this);
    if (i >= 0) FakeCloseWatcher.live.splice(i, 1);
  }
  close(): void {
    const i = FakeCloseWatcher.live.indexOf(this);
    if (i < 0) return;
    FakeCloseWatcher.live.splice(i, 1);
    this.onclose?.(new Event('close'));
  }
}

// ───────────────────────── 끌기 흉내 ─────────────────────────

/** 가짜 dataTransfer(jsdom에 DataTransfer가 없다): types·files·items(getAsFile·webkitGetAsEntry)·dropEffect */
interface FakeTransfer {
  types: string[];
  files: File[];
  items: { kind: string; type: string; getAsFile(): File | null; webkitGetAsEntry(): { isDirectory: boolean; isFile: boolean } | null }[];
  dropEffect: string;
  effectAllowed: string;
}
function transfer(types: string[], files: File[] = []): FakeTransfer {
  return {
    types,
    files,
    items: files.map((f) => ({ kind: 'file', type: f.type, getAsFile: () => f, webkitGetAsEntry: () => ({ isDirectory: false, isFile: true }) })),
    dropEffect: 'none',
    effectAllowed: 'all',
  };
}
const filesOf = (...f: File[]): FakeTransfer => transfer(['Files'], f);
/** 끌기 사건 하나(거품 올림·취소 가능 — 창의 듣기가 받는다). relatedTarget 없음 = 창 밖으로 나감 */
function drag(type: string, dt: FakeTransfer, target: EventTarget = document.body, relatedTarget: EventTarget | null = null): Event {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'dataTransfer', { value: dt });
  Object.defineProperty(ev, 'relatedTarget', { value: relatedTarget });
  target.dispatchEvent(ev);
  return ev;
}
function pointerMove(): void {
  const P = (globalThis as { PointerEvent?: typeof MouseEvent }).PointerEvent ?? MouseEvent;
  document.body.dispatchEvent(new P('pointermove', { bubbles: true, clientX: 40, clientY: 40 }));
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  docPrint: Promise<ArrayBuffer | null> | null;
  viewer: ({ canvas: HTMLCanvasElement; pickCandidates(...x: unknown[]): unknown; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  pickList: { open(x: number, y: number, type: string): boolean; element: HTMLElement | null } | null;
  exportDialog: { isOpen: boolean } | null;
  busy: boolean;
  parsingSeq: number;
  dragDepth: number;
  walking: boolean;
  shortcutsClose: (() => void) | null;
  panel: { show(d: SkpDoc | null): void; el: HTMLElement };
  els: { busy: HTMLElement; busyTitle: HTMLElement; start: HTMLElement; notice: HTMLElement; dropCover: HTMLElement; themeBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setPanelOpen(on: boolean): void;
  setWalk(on: boolean): void;
  openShortcuts(): void;
  closeNotice(): void;
}

let failRead: unknown = null;
const undo: (() => void)[] = [];
const uncaught: string[] = [];
let dispose: (() => void) | undefined;
let a: Inner;
let root: HTMLElement;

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
/** 조건이 설 때까지(마감 5초 — 공용 규칙 13번). 서지 않으면 false */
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

const noticeText = (): string => (a.els.notice.hidden ? '' : (a.els.notice.textContent ?? '').replace(/\s+/g, ' ').trim());
const idle = (): boolean => !a.busy && !a.parsingSeq && a.els.busy.hidden === true;
const coverUp = (): boolean => !a.els.dropCover.hidden;
/** 지금 초점 칸(시험 글) */
const focused = (): string => {
  const el = document.activeElement as HTMLElement | null;
  return !el || el === document.body ? 'body' : `${el.localName}.${el.className}[${el.getAttribute('aria-label') ?? ''}]`;
};
/** 놓은 파일 열기가 끝날 때까지(놓기 듣기는 openFile을 기다리지 않는다) — 열렸으면 true */
async function dropAndOpen(dt: FakeTransfer, name: string, target: EventTarget = document.body): Promise<boolean> {
  drag('dragenter', dt, target);
  drag('dragover', dt, target);
  drag('drop', dt, target);
  const ok = await until(() => idle() && a.doc?.name === name);
  await a.docPrint;
  await settle();
  return ok;
}

describe('293차 실제 앱: 끌어 놓기 견딤 — 파일이 아닌 끌기·덮개 깜빡임·여러 파일·읽지 못하는 항목·열린 칸 위 놓기', () => {
  beforeAll(async () => {
    const desc = Object.getOwnPropertyDescriptor(globalThis, 'self');
    Object.defineProperty(globalThis, 'self', { value: scope, configurable: true, writable: true });
    try {
      await import('../../src/worker/parse.worker');
    } finally {
      if (desc) Object.defineProperty(globalThis, 'self', desc);
      else Reflect.deleteProperty(globalThis, 'self');
    }
    expect(typeof scope.onmessage).toBe('function');
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(공용 규칙 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [
      import('../../src/app/measure'),
      import('../../src/app/dimmarks'),
      import('../../src/app/attrview'),
      import('../../src/app/release'),
      import('../../src/app/exporter'),
      import('../../src/app/shortcuts'),
      import('../../src/app/picklist'),
    ])
      await m;
    vi.stubGlobal('Worker', FakeParseWorker);
    // 가짜 CloseWatcher(파일 끝에 지운다)
    Object.defineProperty(globalThis, 'CloseWatcher', { configurable: true, writable: true, value: FakeCloseWatcher });
    undo.push(() => Reflect.deleteProperty(globalThis, 'CloseWatcher'));
    const abDesc = Object.getOwnPropertyDescriptor(Blob.prototype, 'arrayBuffer');
    const baseAb = abDesc?.value as ((this: Blob) => Promise<ArrayBuffer>) | undefined;
    Blob.prototype.arrayBuffer = function (this: Blob): Promise<ArrayBuffer> {
      if (failRead) {
        const e = failRead;
        failRead = null;
        return Promise.reject(e);
      }
      if (baseAb) return baseAb.call(this);
      return new Promise((ok, fail) => {
        const fr = new FileReader();
        fr.onload = () => ok(fr.result as ArrayBuffer);
        fr.onerror = () => fail(fr.error);
        fr.readAsArrayBuffer(this);
      });
    };
    undo.push(() => (abDesc ? Object.defineProperty(Blob.prototype, 'arrayBuffer', abDesc) : Reflect.deleteProperty(Blob.prototype, 'arrayBuffer')));
    const u = URL as unknown as Record<string, unknown>;
    const urls = [u.createObjectURL, u.revokeObjectURL];
    let urlN = 0;
    u.createObjectURL = (): string => `blob:r293/${++urlN}`;
    u.revokeObjectURL = (): void => undefined;
    undo.push(() => ([u.createObjectURL, u.revokeObjectURL] = urls));
    // 그림 풀기(jsdom에는 없다 — 그림 저장 창이 코어 toBlob 앞에서 읽는다, backbutton290 꼴)
    const hadBitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
    Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: () => Promise.resolve({ width: 1, height: 1, close() {} }) });
    undo.push(() => (hadBitmap ? Object.defineProperty(globalThis, 'createImageBitmap', hadBitmap) : Reflect.deleteProperty(globalThis, 'createImageBitmap')));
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
    root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
    await settle();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    await settle();
    // 앞 모형(예제)을 하나 연다 — 겹친 것 목록 후보는 지금 문서의 첫 그물
    expect(await dropAndOpen(filesOf(skp('base.skp')), 'base.skp')).toBe(true);
    const spy = vi.spyOn(a.viewer!, 'pickCandidates').mockImplementation(() => [{ kind: 'mesh', id: a.doc!.scene.meshes[0]!.id, index: 0, point: [0, 0, 0] }]);
    undo.push(() => spy.mockRestore());
  });
  afterAll(() => {
    a?.shortcutsClose?.();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    dispose?.();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/opencad-skp/');
    vi.unstubAllGlobals();
    failRead = null;
    FakeCloseWatcher.live.splice(0);
    for (const f of undo.splice(0).reverse()) f();
  });

  it('(가) 앱이 그린 그림(재질 견본·정보 탭 미리보기)은 끌기가 시작되지 않는다 — 덮개·열기·오류 알림 없음. 앱 안 글·링크 끌기는 덮개 없이 놓기를 막는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const prev = a.doc;
    a.setPanelOpen(true);
    const canvas = a.viewer!.canvas;
    // 탭마다 그 탭을 보인 채 끈다(탭을 바꾸면 앞 탭 그림은 문서에서 떼어진다)
    for (const [what, tab, sel] of [
      ['재질 견본(태그·재질 탭)', 'tags', 'img.swatch.tex'],
      ['모형 미리보기(정보 탭)', 'info', 'img.model-thumb'],
    ] as const) {
      a.doc!.panelTab = tab;
      a.panel.show(a.doc);
      await settle();
      const img = root.querySelector<HTMLImageElement>(sel);
      if (!img) {
        bad.push(`${what}: 앱 그림을 찾지 못함(시험 틀)`);
        continue;
      }
      // 크롬·파이어폭스의 그림 끌기: 주소·HTML과 함께 그림 파일('Files')을 싣는다
      const dt = transfer(['text/uri-list', 'text/html', 'Files'], [new File([PNG], 'swatch.png', { type: 'image/png' })]);
      const start = drag('dragstart', dt, img);
      if (start.defaultPrevented) continue;
      drag('dragenter', dt, img);
      drag('dragover', dt, canvas);
      const up = coverUp();
      drag('drop', dt, canvas);
      drag('dragend', dt, img);
      await until(() => idle() && (!a.els.notice.hidden || a.doc !== prev));
      await settle();
      bad.push(`${what}: 끌기가 시작됨(그림 파일을 실음) — 덮개 ${up ? '뜸' : '없음'} · 놓은 뒤 알림 「${noticeText()}」 · 문서 ${a.doc === prev ? '그대로' : '바뀜'}`);
      a.closeNotice();
      pointerMove();
    }
    // 앱 안 글(고른 글)·링크 끌기: 끌기는 되고(브라우저 몫) 덮개 없이 놓기를 막는다(270차 — 브라우저가 그 링크로 옮겨 가지 않음)
    for (const [what, types] of [
      ['고른 글', ['text/plain']],
      ['링크', ['text/uri-list', 'text/plain']],
    ] as [string, string[]][]) {
      const dt = transfer(types);
      drag('dragstart', dt, a.panel.el);
      drag('dragenter', dt, a.panel.el);
      const over = drag('dragover', dt, canvas);
      const up = coverUp();
      const drop = drag('drop', dt, canvas);
      if (up || !over.defaultPrevented || !drop.defaultPrevented) bad.push(`${what}: 덮개 ${up ? '뜸' : '없음'} · 위 ${over.defaultPrevented ? '막음' : '기본'} · 놓기 ${drop.defaultPrevented ? '막음' : '기본'}(막아야 앱을 떠나지 않음)`);
    }
    await settle();
    if (a.doc !== prev || noticeText() || coverUp()) bad.push(`끝: 문서 ${a.doc === prev ? '그대로' : '바뀜'} · 알림 「${noticeText()}」 · 덮개 ${coverUp() ? '남음' : '없음'}`);
    a.doc!.panelTab = 'tags';
    a.panel.show(a.doc);
    expect(bad, '(가) 어긴 것').toEqual([]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(나) 아이 요소를 지나도 덮개가 깜빡이지 않고(들어옴·나감 어느 차례든), 창 밖·Esc·덮개 밖 요소 놓기에 걷힌다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const dt = filesOf(skp('walk.skp'));
    const path = [document.body, root, a.els.start.parentElement ?? root, a.viewer!.canvas];
    // 표준 차례: 새 요소에 들어옴 → 앞 요소에서 나감(한 작업 안) — 각 쌍 뒤 덮개 그대로
    drag('dragenter', dt, path[0]);
    for (let i = 1; i < path.length; i++) {
      drag('dragenter', dt, path[i]!);
      drag('dragleave', dt, path[i - 1]!, path[i]!);
      if (!coverUp() || a.dragDepth < 1) bad.push(`들어옴→나감 ${i}: 덮개 ${coverUp() ? '뜸' : '숨음'} · 셈 ${a.dragDepth}`);
    }
    // 반대 차례(나감이 먼저 오는 브라우저): 한 작업 안에서 셈이 1 이상으로 끝나야(그 사이 그림은 그려지지 않는다)
    for (let i = path.length - 1; i > 0; i--) {
      drag('dragleave', dt, path[i]!, path[i - 1]!);
      drag('dragenter', dt, path[i - 1]!);
      if (!coverUp() || a.dragDepth < 1) bad.push(`나감→들어옴 ${i}: 덮개 ${coverUp() ? '뜸' : '숨음'} · 셈 ${a.dragDepth}`);
    }
    // 창 밖으로 나감(마지막 나감 — relatedTarget 없음)
    drag('dragleave', dt, path[0]);
    if (coverUp() || a.dragDepth !== 0) bad.push(`창 밖으로 나감: 덮개 ${coverUp() ? '남음' : '걷힘'} · 셈 ${a.dragDepth}`);
    // Esc로 끌기 그만두기: 브라우저가 지금 요소에 나감을 보낸다(놓기 없음)
    drag('dragenter', dt, path[0]);
    drag('dragenter', dt, path[3]!);
    drag('dragleave', dt, path[0], path[3]!);
    drag('dragleave', dt, path[3]!);
    if (coverUp() || a.dragDepth !== 0) bad.push(`Esc: 덮개 ${coverUp() ? '남음' : '걷힘'} · 셈 ${a.dragDepth}`);
    // 덮개 밖 요소(앱 뿌리 밖 몸에 붙은 칸)에 놓기: 창 듣기가 받아 덮개를 걷고 연다
    const outside = document.body.appendChild(document.createElement('div'));
    try {
      const ok = await dropAndOpen(filesOf(skp('outside.skp')), 'outside.skp', outside);
      if (!ok || coverUp() || a.dragDepth !== 0) bad.push(`덮개 밖 요소에 놓기: 열림 ${ok} · 덮개 ${coverUp() ? '남음' : '걷힘'} · 셈 ${a.dragDepth}`);
    } finally {
      outside.remove();
    }
    expect(bad, '(나) 어긴 것').toEqual([]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(나) 끄는 동안 앞 열기가 끝나며 초점을 옮겨도 덮개는 그대로이고, 놓으면 새 파일이 열린다(NC 278차 꼴)', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const one = filesOf(skp('one.skp'));
    drag('dragenter', one);
    drag('drop', one);
    if (!a.busy) bad.push('첫 놓기 — 여는 중이 아님(시험 틀)');
    // 「취소」에 초점(끝나면 덮개를 숨기는 자리가 초점을 3D 보기로 옮긴다 — 194차)
    a.els.busy.querySelector<HTMLButtonElement>('button')?.focus();
    const before = focused();
    const two = filesOf(skp('two.skp'));
    drag('dragenter', two);
    drag('dragover', two);
    await until(() => idle() && a.doc?.name === 'one.skp');
    await a.docPrint;
    await settle();
    if (focused() === before) bad.push(`앞 열기가 끝나도 초점이 그대로(${before}) — 시험 틀`);
    if (!coverUp() || a.dragDepth < 1) bad.push(`앞 열기가 끝나며 초점이 ${focused()}로 — 덮개 ${coverUp() ? '뜸' : '사라짐'} · 셈 ${a.dragDepth}`);
    drag('dragover', two);
    drag('drop', two);
    if (!(await until(() => idle() && a.doc?.name === 'two.skp'))) bad.push(`두 번째 놓기가 열리지 않음(${a.doc?.name})`);
    await a.docPrint;
    await settle();
    if (coverUp() || a.dragDepth !== 0) bad.push(`놓은 뒤 덮개 ${coverUp() ? '남음' : '걷힘'} · 셈 ${a.dragDepth}`);
    expect(bad, '(나) 어긴 것').toEqual([]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(다) 여러 파일을 놓으면 첫 파일을 열고 연 뒤 「놓은 파일 N개 가운데 "이름"만 열었습니다」를 안내한다 — 하나면 알림 없음, 첫 파일을 열지 못하면 그 파일 이름의 오류', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    a.closeNotice();
    if (!(await dropAndOpen(filesOf(skp('first.skp'), skp('second.skp'), skp('third.skp')), 'first.skp'))) bad.push(`여러 파일: 첫 파일이 열리지 않음(${a.doc?.name})`);
    const want = '놓은 파일 3개 가운데 "first.skp"만 열었습니다';
    const n = a.els.notice;
    const got = [noticeText(), n.className.replace('notice', '').trim(), n.getAttribute('role')];
    if (got[0] !== want || got[1] !== 'info' || got[2] !== 'status') bad.push(`여러 파일: 알림 「${got[0]}」(${got[1]} · ${got[2]}) — 「${want}」(info · status)여야`);
    a.closeNotice();
    if (!(await dropAndOpen(filesOf(skp('single.skp')), 'single.skp'))) bad.push('파일 하나: 열리지 않음');
    if (noticeText()) bad.push(`파일 하나: 알림 「${noticeText()}」 — 없어야`);
    // 첫 파일이 SketchUp 파일이 아니면 그 이름의 오류(무엇을 열려 했는지 보임)·앞 문서 그대로
    const prev = a.doc;
    const dt = filesOf(new File([PNG], 'photo.png', { type: 'image/png' }), skp('model.skp'));
    drag('dragenter', dt);
    drag('drop', dt);
    await until(() => idle() && !n.hidden);
    await settle();
    if (!noticeText().includes('photo.png') || n.getAttribute('role') !== 'alert' || a.doc !== prev) bad.push(`첫 파일이 그림: 알림 「${noticeText()}」 · 문서 ${a.doc === prev ? '그대로' : '바뀜'}`);
    a.closeNotice();
    // 새 원문은 다섯 언어 사전에 함께(틀 — 파일 수 {0}·파일 이름 {1})
    const key = '놓은 파일 {0}개 가운데 "{1}"만 열었습니다';
    for (const code of ['en', 'de', 'ja', 'zh-CN']) {
      const cat = JSON.parse(readFileSync(resolve(__dirname, `../../site/locales/${code}.json`), 'utf8')) as Record<string, string>;
      const v = cat[key];
      if (!v || !v.includes('{0}') || !v.includes('{1}') || /[가-힣]/.test(v)) bad.push(`${code}: 사전에 「${key}」 옮김 없음(${v})`);
    }
    expect(bad, '(다) 어긴 것').toEqual([]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(라) 파일 목록이 빈 끌기(파일 약속)·읽지 못하는 항목(폴더 읽기 거부)은 던지지 않고 앞 모형을 지키며 덮개·여는 중 표시가 남지 않는다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const prev = a.doc;
    const empty = transfer(['Files']);
    drag('dragenter', empty);
    const over = drag('dragover', empty);
    const drop = drag('drop', empty);
    await settle();
    if (!over.defaultPrevented || !drop.defaultPrevented || coverUp() || !idle() || a.doc !== prev) bad.push(`빈 파일 목록: 위 ${over.defaultPrevented} · 놓기 ${drop.defaultPrevented} · 덮개 ${coverUp()} · 여는 중 ${!idle()} · 문서 ${a.doc === prev ? '그대로' : '바뀜'}`);
    // 362차: 빈 파일 목록은 경고 하나(전에는 말없이 끝남 — 자세한 것은 emptydrop362). 다음 놓기의 알림을 기다리기 전에 닫는다
    if (!noticeText().includes('놓은 것에 파일이 없었습니다')) bad.push(`빈 파일 목록: 알림 「${noticeText()}」 — 경고여야`);
    a.closeNotice();
    failRead = new DOMException('A requested file or directory could not be found at the time an operation was processed.', 'NotFoundError');
    const dir = filesOf(new File([new Uint8Array(96)], 'drawings'));
    drag('dragenter', dir);
    drag('drop', dir);
    await until(() => idle() && !a.els.notice.hidden);
    await settle();
    failRead = null;
    if (!noticeText().includes('drawings') || a.doc !== prev || coverUp() || !idle()) bad.push(`읽지 못하는 항목: 알림 「${noticeText()}」 · 문서 ${a.doc === prev ? '그대로' : '바뀜'} · 덮개 ${coverUp()} · 여는 중 ${!idle()}`);
    a.closeNotice();
    expect(bad, '(라) 어긴 것').toEqual([]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(마) 메뉴·겹친 것 목록·그림 저장 창을 연 채 놓으면 그 칸이 닫히고 초점은 연 단추·3D 보기로(문서로 빠지지 않음), 지켜보개를 거둔다 — 바로 가기 안내는 그대로, 걷기는 꺼진다', async () => {
    const errs = uncaught.length;
    const bad: string[] = [];
    const canvas = a.viewer!.canvas;
    const watchers = FakeCloseWatcher.live.length;
    // 메뉴(도구 막대 「앱 설정」): 연 단추로
    a.els.themeBtn.click();
    if (!a.menu || !a.menu.contains(document.activeElement)) bad.push(`메뉴: 열리지 않았거나 초점이 메뉴 밖(${focused()}) — 시험 틀`);
    if (!(await dropAndOpen(filesOf(skp('menu.skp')), 'menu.skp'))) bad.push('메뉴: 놓은 파일이 열리지 않음');
    if (a.menu || document.activeElement !== a.els.themeBtn || FakeCloseWatcher.live.length !== watchers) bad.push(`메뉴: 열림 ${!!a.menu} · 초점 ${focused()}(연 단추여야) · 지켜보개 ${FakeCloseWatcher.live.length - watchers}`);
    // 겹친 것 목록: 3D 보기로
    canvas.focus();
    if (!a.pickList?.open(100, 100, 'mouse') || !a.pickList.element?.contains(document.activeElement)) bad.push(`목록: 열리지 않았거나 초점이 목록 밖(${focused()}) — 시험 틀`);
    if (!(await dropAndOpen(filesOf(skp('list.skp')), 'list.skp'))) bad.push('목록: 놓은 파일이 열리지 않음');
    if (a.pickList?.element || document.activeElement !== canvas || FakeCloseWatcher.live.length !== watchers) bad.push(`목록: 열림 ${!!a.pickList?.element} · 초점 ${focused()}(3D 보기여야) · 지켜보개 ${FakeCloseWatcher.live.length - watchers}`);
    // 그림 저장 창: 연 단추로(창이 연 곳을 기억한다)
    const saveBtn = document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]');
    saveBtn?.focus();
    saveBtn?.click();
    if (!(await until(() => !!a.exportDialog?.isOpen)) || !document.querySelector('.export-dialog')?.contains(document.activeElement)) bad.push(`그림 저장 창: 열리지 않았거나 초점이 창 밖(${focused()}) — 시험 틀`);
    if (!(await dropAndOpen(filesOf(skp('export.skp')), 'export.skp'))) bad.push('그림 저장 창: 놓은 파일이 열리지 않음');
    if (a.exportDialog?.isOpen || document.activeElement !== saveBtn || FakeCloseWatcher.live.length !== watchers) bad.push(`그림 저장 창: 열림 ${!!a.exportDialog?.isOpen} · 초점 ${focused()}(연 단추여야) · 지켜보개 ${FakeCloseWatcher.live.length - watchers}`);
    // 바로 가기 안내(문서 값 없음): 그대로·초점 그대로
    a.openShortcuts();
    if (!(await until(() => !!a.shortcutsClose && !!document.querySelector('.sc-box')?.contains(document.activeElement)))) bad.push(`바로 가기 안내: 열리지 않았거나 초점이 상자 밖(${focused()}) — 시험 틀`);
    const inBox = document.activeElement;
    if (!(await dropAndOpen(filesOf(skp('keys.skp')), 'keys.skp', document.querySelector('.sc-backdrop') ?? document.body))) bad.push('바로 가기 안내: 놓은 파일이 열리지 않음');
    if (!a.shortcutsClose || document.activeElement !== inBox) bad.push(`바로 가기 안내: 열림 ${!!a.shortcutsClose} · 초점 ${focused()}(상자 안 그대로여야)`);
    a.shortcutsClose?.();
    await settle();
    // 걷기 중 놓기: 새 문서면 걷기를 끈다(setDoc)
    a.setWalk(true);
    await settle();
    const walking = a.walking;
    if (!(await dropAndOpen(filesOf(skp('walk2.skp')), 'walk2.skp'))) bad.push('걷기: 놓은 파일이 열리지 않음');
    if (!walking || a.walking) bad.push(`걷기: 놓기 전 ${walking} · 뒤 ${a.walking}(꺼져야)`);
    if (FakeCloseWatcher.live.length !== watchers) bad.push(`끝: 남은 지켜보개 ${FakeCloseWatcher.live.length - watchers}`);
    expect(bad, '(마) 어긴 것').toEqual([]);
    expect(uncaught.slice(errs)).toEqual([]);
  });
});
