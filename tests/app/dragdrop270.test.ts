// @vitest-environment jsdom
/**
 * 270차: 파일 끌어 놓기 견딤 감사. 창 어디에나 파일을 끌어 놓아 여는 길(app.ts bindWindow — 들어옴·위·나감·놓기 넷, 덮개 dropCover·dragDepth 셈)이
 * 실제 사용에서 끊기거나 엇나갈 때 — (가) 끌기가 끝난 뒤에도 덮개가 남아 앱을 가리지 않고(나감을 덜 보내는 브라우저·창 밖으로 빨리 나감·Esc·다른 창으로 옮김·탭 숨김
 * 뒤에는 끌기 사건이 더 오지 않는다 — 끌기 동안 오지 않는 포인터 움직임이 끝을 알린다), (나) 파일이 아닌 끌기(다른 페이지의 글·링크·그림)를 입력 칸 밖에 놓아도
 * 브라우저가 그 링크·그림으로 옮겨 가 연 문서를 잃지 않고(놓기 막음 — jsdom은 실제로 옮겨 가지 않으니 defaultPrevented로 본다, 입력 칸은 글 넣기 그대로),
 * (다) 여러 파일·폴더·0바이트·안 여는 종류·여는 중 또 놓기·대화 상자가 열린 채 놓기가 앞 문서를 지키고 이미 있는 알림으로 끝나며, (라) 덮개가 키보드·포인터를 가두지 않는다.
 * jsdom에는 DragEvent·DataTransfer가 없다 — 놓기는 reentry261 꼴(`new Event` + 가짜 dataTransfer)로 흉내 낸다. 앱은 실제 앱(SkpViewerApp + 번역층 + 실제 코어 뷰어 —
 * 가짜 WebGL2)이고, 가짜 Worker가 실제 해석 워커 모듈과 메시지를 주고받는다(lowmem269 꼴). 실제 큰 파일 없음.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { sampleSkpBytes } from '../../src/app/sample';
import { installLocalization } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import type { SkpDoc } from '../../src/app/doc';

/** 「예제 열기」가 쓰는 예제 SKP(메모리에서) */
const STORED = sampleSkpBytes();
const skp = (name: string, bytes: Uint8Array = STORED): File => new File([bytes as BlobPart], name);

// ───────────────────────── 해석 워커 흉내(lowmem269 꼴) ─────────────────────────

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

// ───────────────────────── 끌기 흉내 ─────────────────────────

/** 가짜 dataTransfer(jsdom에 DataTransfer가 없다): types·files·items(webkitGetAsEntry — 폴더면 isDirectory)·dropEffect */
interface FakeTransfer {
  types: string[];
  files: File[];
  items: { kind: string; type: string; webkitGetAsEntry(): { isDirectory: boolean; isFile: boolean } }[];
  dropEffect: string;
  effectAllowed: string;
}
function transfer(types: string[], files: File[] = [], dirs: readonly boolean[] = []): FakeTransfer {
  return {
    types,
    files,
    items: files.map((f, i) => ({ kind: 'file', type: f.type, webkitGetAsEntry: () => ({ isDirectory: !!dirs[i], isFile: !dirs[i] }) })),
    dropEffect: 'none',
    effectAllowed: 'all',
  };
}
const filesOf = (...f: File[]): FakeTransfer => transfer(['Files'], f);
/** 끌기 사건 하나(거품 올림·취소 가능 — 창의 듣기가 받는다). relatedTarget 없음 = 창 밖으로 나감(Chrome·Firefox) */
function drag(type: string, dt: FakeTransfer, target: EventTarget = document.body, relatedTarget: EventTarget | null = null): Event {
  const ev = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(ev, 'dataTransfer', { value: dt });
  Object.defineProperty(ev, 'relatedTarget', { value: relatedTarget });
  target.dispatchEvent(ev);
  return ev;
}
/** 포인터 움직임(jsdom에 PointerEvent가 없으면 같은 이름의 MouseEvent) */
function pointerMove(target: EventTarget = document.body): void {
  const P = (globalThis as { PointerEvent?: typeof MouseEvent }).PointerEvent ?? MouseEvent;
  target.dispatchEvent(new P('pointermove', { bubbles: true, clientX: 40, clientY: 40 }));
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  docPrint: Promise<ArrayBuffer | null> | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  dragDepth: number;
  vcb: { input: HTMLInputElement };
  shortcutsClose: (() => void) | null;
  els: { busy: HTMLElement; busyTitle: HTMLElement; start: HTMLElement; notice: HTMLElement; dropCover: HTMLElement; secRange: HTMLInputElement };
  ensureViewer(): Promise<boolean>;
  openFile(file: File): Promise<void>;
  openShortcuts(): void;
  closeNotice(): void;
}

/** 다음 Blob.arrayBuffer 부름을 이 오류로 거부한다(실제 브라우저의 폴더 읽기 — 해석 워커가 읽는다) */
let failRead: unknown = null;
const undo: (() => void)[] = [];
const uncaught: string[] = [];
let dispose: (() => void) | undefined;
let inner: Inner | null = null;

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

const noticeText = (a: Inner): string => (a.els.notice.hidden ? '' : (a.els.notice.textContent ?? '').replace(/\s+/g, ' ').trim());
/** 여는 일이 끝남(여는 중 덮개·해석 표시 없음) */
const idle = (a: Inner): boolean => !a.busy && !a.parsingSeq && a.els.busy.hidden === true;

/** 놓은 파일 열기가 끝날 때까지(놓기 듣기는 openFile을 기다리지 않는다): 끝나면 지문 읽기·번역층도 기다린다 */
async function dropAndWait(a: Inner, dt: FakeTransfer, done: () => boolean, what: string, target: EventTarget = document.body): Promise<Event> {
  const ev = drag('drop', dt, target);
  await until(() => idle(a) && done(), what);
  await a.docPrint;
  await settle();
  return ev;
}

describe('270차 실제 앱: 창 어디에나 파일을 끌어 놓기 — 끌기가 끊겨도 덮개가 남지 않고, 파일이 아닌 끌기는 문서를 떠나지 않으며, 엇난 놓기는 앞 문서를 지킨다', () => {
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
    // 앱이 기다리지 않고 받는 조각(탭 몸통·측정 도구·치수 끝 표시·속성 보기·놓기·그림 저장·바로 가기)을 미리 받아 둔다(공용 규칙 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [
      import('../../src/app/measure'),
      import('../../src/app/dimmarks'),
      import('../../src/app/attrview'),
      import('../../src/app/release'),
      import('../../src/app/exporter'),
      import('../../src/app/shortcuts'),
    ])
      await m;
    vi.stubGlobal('Worker', FakeParseWorker);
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
    u.createObjectURL = (): string => `blob:r270/${++urlN}`;
    u.revokeObjectURL = (): void => undefined;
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
    dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
    await settle();
    inner = app as unknown as Inner;
    expect(await inner.ensureViewer()).toBe(true);
    await settle();
  });
  afterAll(() => {
    const a = inner;
    a?.shortcutsClose?.();
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    dispose?.();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/opencad-skp/');
    vi.unstubAllGlobals();
    failRead = null;
    for (const f of undo.splice(0).reverse()) f();
  });

  it('(지킴) 보통 끌어 놓기 — 들어오면 덮개, 안 요소를 지나도(들어옴이 먼저·나감이 뒤) 그대로, 놓으면 덮개가 사라지고 그 파일이 열린다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const cover = a.els.dropCover;
    const dt = filesOf(skp('a.skp'));
    expect([cover.hidden, a.dragDepth], '끌기 전').toEqual([true, 0]);
    expect(drag('dragenter', dt).defaultPrevented, '들어옴 받음').toBe(true);
    expect([cover.hidden, a.dragDepth], '들어옴 — 덮개').toEqual([false, 1]);
    // 안 요소로: 들어옴(새 요소)이 먼저, 나감(앞 요소)이 뒤(HTML 끌어 놓기 차례)
    drag('dragenter', dt, a.els.start);
    drag('dragleave', dt, document.body, a.els.start);
    const over = drag('dragover', dt, a.els.start);
    expect([over.defaultPrevented, dt.dropEffect, cover.hidden, a.dragDepth], '위 — 놓기 받음(복사)·덮개 그대로').toEqual([true, 'copy', false, 1]);
    const drop = await dropAndWait(a, dt, () => a.doc?.name === 'a.skp', '놓은 파일 열기', a.els.start);
    expect([drop.defaultPrevented, cover.hidden, a.dragDepth], '놓기 — 덮개 사라짐').toEqual([true, true, 0]);
    expect([a.doc?.name, noticeText(a)], '열림·알림 없음').toEqual(['a.skp', '']);
    // 창 밖으로 나감(마지막 나감 — relatedTarget 없음)·Esc 취소(브라우저가 지금 요소에 나감을 보낸다): 덮개가 사라진다
    drag('dragenter', dt);
    drag('dragleave', dt);
    expect([cover.hidden, a.dragDepth], '창 밖으로 나감·Esc').toEqual([true, 0]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(가) 나감이 모자란 끌기(Safari처럼 안 요소의 나감을 덜 보냄·창 밖으로 빨리 나감·⌘/Alt+Tab·탭 숨김 — 그 뒤 끌기 사건이 오지 않음)는 끌기 뒤 첫 포인터 움직임에 덮개를 걷는다', () => {
    const a = inner!;
    const cover = a.els.dropCover;
    const dt = filesOf(skp('b.skp'));
    const cases: [string, () => void][] = [
      [
        '안 요소의 나감을 덜 보냄',
        () => {
          drag('dragenter', dt);
          drag('dragenter', dt, a.els.start);
          drag('dragleave', dt, a.els.start);
        },
      ],
      ['들어온 뒤 끌기 사건 없음(창 밖으로 빨리 나감·Esc·다른 창으로·탭 숨김)', () => drag('dragenter', dt)],
    ];
    const got: string[] = [];
    for (const [what, run] of cases) {
      run();
      expect([cover.hidden, a.dragDepth > 0], `${what} — 끌기 사건으로는 끝을 모름(덮개가 떠 있음)`).toEqual([false, true]);
      pointerMove();
      got.push(`${what}: ${cover.hidden ? '걷음' : '남음'} · ${a.dragDepth}`);
    }
    expect(got, '(가) 끌기 뒤 첫 포인터 움직임에 덮개를 걷고 셈을 0으로').toEqual(cases.map(([what]) => `${what}: 걷음 · 0`));
    // 다음 끌기는 새 셈으로: 들어오고 나가면 덮개가 사라진다(전에 남은 셈이 덮개를 붙잡지 않음)
    drag('dragenter', dt);
    drag('dragleave', dt);
    expect([cover.hidden, a.dragDepth], '다음 끌기').toEqual([true, 0]);
    // 끌기 동안 포인터 움직임이 섞여 와도(브라우저가 보낸다면) 다음 위(dragover)가 덮개를 다시 띄운다 — 놓기는 그대로 받는다
    drag('dragenter', dt);
    pointerMove();
    const over = drag('dragover', dt);
    expect([over.defaultPrevented, cover.hidden, a.dragDepth], '움직임 뒤 위 — 덮개 다시').toEqual([true, false, 1]);
    drag('dragleave', dt);
    expect([cover.hidden, a.dragDepth], '나감').toEqual([true, 0]);
  });

  it('(가) 덮개는 포인터를 받지 않는다(styles.css pointer-events: none — 덮개가 떠도 포인터 밑 요소가 바뀌지 않아 들어옴·나감 셈이 어긋나지 않고, 눌러도 앱이 받는다)', () => {
    const css = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8');
    const block = /\n\.dropcover \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(block, '.dropcover 꼴').toContain('position: fixed;');
    expect(block).toContain('pointer-events: none;');
  });

  it('(나) 파일이 아닌 끌기(다른 페이지의 글·링크·그림 — types에 Files 없음)는 덮개를 띄우지 않고 입력 칸 밖에서는 놓기를 막는다 — 입력 칸에는 글 넣기 그대로', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const cover = a.els.dropCover;
    const prev = a.doc;
    expect(prev, '앞 문서').toBeTruthy();
    const kinds: [string, string[]][] = [
      ['링크', ['text/uri-list', 'text/plain']],
      ['글', ['text/plain']],
      ['그림(다른 페이지)', ['text/html', 'text/uri-list']],
    ];
    const blocked: string[] = [];
    for (const [what, types] of kinds) {
      const dt = transfer(types);
      // 덮개·셈은 바뀌지 않는다(앞 경우가 남긴 꼴과 견줌 — 이 경우만 따로 본다)
      const was = [cover.hidden, a.dragDepth];
      drag('dragenter', dt);
      expect([cover.hidden, a.dragDepth], `${what} — 덮개를 띄우지 않음`).toEqual(was);
      const over = drag('dragover', dt);
      const drop = drag('drop', dt);
      blocked.push(`${what}: 위 ${over.defaultPrevented ? '막음' : '기본'}(${dt.dropEffect}) · 놓기 ${drop.defaultPrevented ? '막음' : '기본'}`);
      // 입력 칸(측정값 칸 글 칸)에서는 브라우저의 글 넣기 그대로
      const t = transfer(types);
      const inOver = drag('dragover', t, a.vcb.input);
      const inDrop = drag('drop', t, a.vcb.input);
      expect([inOver.defaultPrevented, inDrop.defaultPrevented], `${what} — 입력 칸은 기본 동작(글 넣기)`).toEqual([false, false]);
    }
    expect(blocked, '(나) 입력 칸 밖 — 놓을 수 없음(none)으로 막아 브라우저가 링크·그림으로 옮겨 가지 않음').toEqual(kinds.map(([what]) => `${what}: 위 막음(none) · 놓기 막음`));
    // 글 칸이 아닌 입력(단면 위치 밀대 — range)도 입력 칸 밖으로 센다
    const r = drag('drop', transfer(['text/uri-list']), a.els.secRange);
    expect(r.defaultPrevented, '밀대 위 놓기도 막음').toBe(true);
    await settle();
    expect([a.doc, noticeText(a)], '앞 문서 그대로·알림 없음').toEqual([prev, '']);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(다) 여러 파일을 놓으면 첫 파일을 열고 그 이름이 여는 중 덮개·문서 이름에 보인다 — 293차부터 연 뒤 첫 파일만 열었다고 안내한다(dragdrop293)', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const dt = filesOf(skp('first.skp'), skp('second.skp'));
    drag('dragenter', dt);
    drag('drop', dt);
    const head = a.els.busyTitle.textContent ?? '';
    await until(() => idle(a) && a.doc?.name === 'first.skp', '여러 파일 놓기');
    await a.docPrint;
    await settle();
    expect([head.includes('first.skp'), head.includes('second.skp'), a.doc?.name, noticeText(a)], '첫 파일만 — 여는 중 제목·문서 이름·안내').toEqual([true, false, 'first.skp', '놓은 파일 2개 가운데 "first.skp"만 열었습니다']);
    a.closeNotice();
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(다) 폴더·0바이트·안 여는 종류(.png·.zip·.dwg)를 놓으면 알림 상자로 끝나고 앞 문서는 그대로 — 여는 중 덮개·해석 표시가 남지 않는다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, ...new Uint8Array(17)]);
    const zip = new Uint8Array([0x50, 0x4b, 0x05, 0x06, ...new Uint8Array(18)]);
    const dwg = new Uint8Array([...new TextEncoder().encode('AC1032'), ...new Uint8Array(122)]);
    const cases: [string, FakeTransfer, unknown][] = [
      ['폴더(크기 0·종류 빈 글 — jsdom 꼴)', transfer(['Files'], [new File([], 'models')], [true]), null],
      ['폴더(실제 브라우저 — 읽기 거부)', transfer(['Files'], [new File([new Uint8Array(96)], 'drawings')], [true]), new DOMException('A requested file or directory could not be found at the time an operation was processed.', 'NotFoundError')],
      ['0바이트', filesOf(new File([], 'empty.skp')), null],
      ['그림', filesOf(new File([png], 'photo.png', { type: 'image/png' })), null],
      ['ZIP', filesOf(new File([zip], 'archive.zip', { type: 'application/zip' })), null],
      ['DWG', filesOf(new File([dwg], 'plan.dwg')), null],
    ];
    const seen: string[] = [];
    for (const [what, dt, readError] of cases) {
      const prev = a.doc;
      const file = dt.files[0]!.name;
      failRead = readError;
      drag('dragenter', dt);
      await dropAndWait(a, dt, () => !a.els.notice.hidden, `${what} 놓기`);
      failRead = null;
      const n = a.els.notice;
      const kind = n.className.replace('notice', '').trim();
      const text = noticeText(a);
      seen.push(`${what}: ${kind} 「${text}」`);
      expect.soft([n.getAttribute('role'), ['error', 'warn'].includes(kind), text.includes(file)], `${what} 알림 상자(오류·경고, 파일 이름)`).toEqual(['alert', true, true]);
      expect.soft(a.doc, `${what} 앞 문서 그대로`).toBe(prev);
      expect.soft([idle(a), a.els.dropCover.hidden], `${what} 여는 중 덮개·끌기 덮개 없음`).toEqual([true, true]);
      a.closeNotice();
    }
    // 차수 기록용(R270_REPORT에 W 안 .runtime 경로를 줄 때만 — CI는 쓰지 않음, listeners254 꼴)
    const out = process.env.R270_REPORT;
    if (out) writeFileSync(out, `${seen.join('\n')}\n`);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(다) 여는 중에 또 놓으면 나중 것이 이기고(261차 차례 번호), 덮개·여는 중 표시가 남지 않는다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const one = filesOf(skp('one.skp'));
    const two = filesOf(skp('two.skp'));
    drag('dragenter', one);
    drag('drop', one);
    expect(a.busy, '첫 놓기 — 여는 중').toBe(true);
    drag('dragenter', two);
    await dropAndWait(a, two, () => a.doc?.name === 'two.skp', '여는 중 또 놓기');
    expect([a.doc?.name, noticeText(a), a.els.dropCover.hidden, a.dragDepth], '나중 것만 — 알림 없음').toEqual(['two.skp', '', true, 0]);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(다) 그림 저장 상자를 연 채 놓으면 새 문서를 열며 상자를 닫고(옛 문서 크기 글로 남지 않음), 바로 가기 상자(문서 값 없음)는 연 채 새 문서가 열린다', async () => {
    const a = inner!;
    const errs = uncaught.length;
    const btn = document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]');
    expect(btn, '도구 막대 「그림 저장」 버튼').toBeTruthy();
    btn!.click();
    await until(() => !!document.querySelector('.export-dialog'), '그림 저장 상자가 열리기를');
    const dt = filesOf(skp('with-export.skp'));
    drag('dragenter', dt);
    await dropAndWait(a, dt, () => a.doc?.name === 'with-export.skp', '그림 저장 상자를 연 채 놓기');
    expect([a.doc?.name, document.querySelector('.export-dialog')], '새 문서 — 상자 닫힘').toEqual(['with-export.skp', null]);
    // 바로 가기 상자: 상자 밖은 inert지만 창의 놓기 듣기는 받는다
    a.openShortcuts();
    await until(() => !!a.shortcutsClose && !!document.querySelector('.sc-box'), '바로 가기 상자가 열리기를');
    const box = document.querySelector('.sc-box')!;
    const was = box.textContent;
    const dt2 = filesOf(skp('with-keys.skp'));
    drag('dragenter', dt2, document.querySelector('.sc-backdrop')!);
    await dropAndWait(a, dt2, () => a.doc?.name === 'with-keys.skp', '바로 가기 상자를 연 채 놓기', document.querySelector('.sc-backdrop')!);
    expect([a.doc?.name, box.isConnected, box.textContent === was, a.els.dropCover.hidden], '새 문서 — 상자 그대로(같은 글)').toEqual(['with-keys.skp', true, true, true]);
    a.shortcutsClose!();
    expect(document.getElementById('app')!.hasAttribute('inert'), '닫으면 앱 inert 풀림').toBe(false);
    expect(uncaught.slice(errs)).toEqual([]);
  });

  it('(라) 덮개는 키보드 초점을 받을 칸이 없고(버튼·링크·입력·tabindex) 끌기가 끝나면 숨는다 — 갇힘 없음', () => {
    const a = inner!;
    const cover = a.els.dropCover;
    expect(cover.querySelectorAll('a, button, input, select, textarea, [tabindex], [contenteditable]').length, '초점 받을 칸').toBe(0);
    const before = document.activeElement;
    const dt = filesOf(skp('c.skp'));
    drag('dragenter', dt);
    expect([cover.hidden, document.activeElement === before], '뜬 동안 초점 그대로').toEqual([false, true]);
    drag('dragleave', dt);
    expect(cover.hidden).toBe(true);
  });
});
