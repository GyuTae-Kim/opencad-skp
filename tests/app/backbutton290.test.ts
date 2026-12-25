// @vitest-environment jsdom
/**
 * 290차: 휴대폰 뒤로 가기(안드로이드 뒤로 버튼·뒤로 몸짓) 견딤 — 휴대폰 사용자는 열린 메뉴·목록·상자를 닫거나 열기를 그만두려고 뒤로 버튼을 쓴다.
 * 크롬은 뒤로 버튼(데스크톱은 Esc)을 「닫기 요청」으로 맨 위 CloseWatcher에 주고, 받는 곳이 없으면 앞 쪽으로 가 앱을 떠난다(연 모형·보기가 사라짐).
 * (가) Esc로 닫는 칸(도구 막대 메뉴·겹친 것 목록·바로 가기 안내·그림 저장 창·여는 중 덮개)이 열린 동안 뒤로 버튼은 그 칸을 Esc와 같은 길로 닫는다 —
 *     닫힌 뒤 초점·inert·펼침·덮개·문서·알림·대기 약속이 Esc로 닫을 때와 같고, 칸을 다른 길로 닫으면 지켜보개를 거두고, 겹친 칸은 맨 위부터 닫는다.
 *     CloseWatcher가 없는 브라우저(사파리)는 아무것도 하지 않는다.
 * (나) 측정·걷기 중, (다) 모형만 연 채 뒤로는 둠(290차 판단 — .runtime/r290/progress.md 표 A T1·T2·V1), (라) history 꼴(pushState·popstate)은 쓰지 않는다.
 * 가짜 CloseWatcher(globalThis — jsdom에는 없다): 만든·거둔 수를 세고, back()이 맨 위(나중에 만든) 살아 있는 지켜보개를 닫아 onclose를 부른다(없으면 false — 앱을 떠남).
 * 실제 앱(가짜 WebGL2·가짜 그림 틀). 기다림은 조건과 마감 시간(공용 규칙 13번). 파일 끝에 가짜 CloseWatcher를 지우고 이 파일이 건 시계·spy·가짜를 되돌린다(18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

// ───────────────────────── 가짜 CloseWatcher ─────────────────────────

/** 닫기 요청 지켜보개(크롬 CloseWatcher 꼴 — 만들기·destroy·close·onclose) */
class FakeCloseWatcher {
  /** 살아 있는 것(만든 차례 — 끝이 맨 위) */
  static live: FakeCloseWatcher[] = [];
  static made = 0;
  static destroyed = 0;
  onclose: ((e: Event) => void) | null = null;
  oncancel: ((e: Event) => void) | null = null;
  constructor() {
    FakeCloseWatcher.made++;
    FakeCloseWatcher.live.push(this);
  }
  private drop(): boolean {
    const i = FakeCloseWatcher.live.indexOf(this);
    if (i < 0) return false;
    FakeCloseWatcher.live.splice(i, 1);
    return true;
  }
  destroy(): void {
    if (this.drop()) FakeCloseWatcher.destroyed++;
  }
  close(): void {
    if (this.drop()) this.onclose?.(new Event('close'));
  }
  requestClose(): void {
    this.close();
  }
}
const W = FakeCloseWatcher;
const g = globalThis as { CloseWatcher?: unknown };
/** 뒤로 버튼·뒤로 몸짓: 맨 위 살아 있는 지켜보개를 닫는다. 없으면 false(브라우저가 앞 쪽으로 — 앱을 떠남) */
function back(): boolean {
  const w = W.live.at(-1);
  if (!w) return false;
  w.close();
  return true;
}

// ───────────────────────── 그림 틀·기다림 ─────────────────────────

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
const frameErrors: unknown[] = [];
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due)
    try {
      cb(t);
    } catch (e) {
      frameErrors.push(e);
    }
}
/** 다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
/** 조건이 설 때까지(마감 5초) — 섰으면 true */
async function until(ok: () => boolean): Promise<boolean> {
  for (const end = Date.now() + 5_000; Date.now() < end; ) {
    if (ok()) return true;
    await new Promise((r) => setTimeout(r, 5));
    frame();
  }
  return ok();
}
/** keydown을 지금 초점 칸(없으면 몸)에 보낸다 */
function key(k: string): void {
  (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, composed: true }));
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; pickCandidates(...x: unknown[]): unknown; toBlob(type?: string): Promise<Blob | null>; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { active: boolean; dispose(): void } | null;
  menu: HTMLElement | null;
  pickList: { open(x: number, y: number, type: string): boolean; element: HTMLElement | null } | null;
  exportDialog: { isOpen: boolean } | null;
  shortcutsClose: (() => void) | null;
  busy: boolean;
  walking: boolean;
  els: { themeBtn: HTMLButtonElement; busy: HTMLElement; notice: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  savePng(): void;
  openShortcuts(): void;
  openUrl(url: string): Promise<void>;
  toggleMeasure(on?: boolean): void;
  setWalk(on: boolean): void;
  closeNotice(): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
/** 주소 받기(fetch) — 끊길 때까지 기다리고, 끊기면 AbortError로 거절(여는 중 덮개를 띄워 둔다) */
let aborted = 0;

/** 지금 초점 칸(시험 글) */
const focused = (): string => {
  const el = document.activeElement as HTMLElement | null;
  return !el || el === document.body ? 'body' : `${el.localName}.${el.className}[${el.getAttribute('aria-label') ?? ''}]`;
};
const noticeTitle = (): string => (a.els.notice.hidden ? '' : (a.els.notice.querySelector('.notice-text b')?.textContent ?? ''));
/** 닫힌 뒤 견줄 앱 상태(Esc로 닫을 때와 뒤로 버튼으로 닫을 때가 같아야 한다) */
const snap = (): Record<string, unknown> => ({
  메뉴: a.menu?.getAttribute('aria-label') ?? '',
  목록: !!a.pickList?.element,
  안내: [!!document.querySelector('.sc-backdrop'), !!a.shortcutsClose],
  그림저장: !!document.querySelector('.export-dialog'),
  덮개: [a.busy, a.els.busy.hidden],
  초점: focused(),
  inert: document.querySelectorAll('[inert]').length,
  펼침: document.querySelectorAll('[aria-expanded="true"]').length,
  알림: noticeTitle(),
  문서: a.doc?.name ?? '',
  끊김: aborted,
  지켜보개: W.live.length,
});
/** 칸을 열기 전 자리: 알림을 닫고 3D 보기에 초점, 끊긴 받기 수는 0부터(견주는 값은 이 길에서 끊긴 수) */
async function start(): Promise<void> {
  aborted = 0;
  a.closeNotice();
  a.viewer!.canvas.focus();
  await settle();
}

/** 칸 하나: 열기(열릴 때까지)·열렸나·다른 길로 닫기·(있으면) 열기가 띄운 대기 약속이 끝났나 */
interface Kan {
  name: string;
  open(): Promise<boolean>;
  isOpen(): boolean;
  other(): void;
  settled?(): boolean;
}
const themeMenu = (): HTMLElement | null => (a.menu?.getAttribute('aria-label') === '앱 설정' ? a.menu : null);
const viewBtn = (): HTMLButtonElement => document.querySelector<HTMLButtonElement>('button[aria-label="표준 뷰 메뉴"]')!;
let opening: Promise<void> | null = null;
let openDone = true;
const KANS: Kan[] = [
  {
    name: 'K1 앱 설정 메뉴(도구 막대 메뉴)',
    open: async () => (a.els.themeBtn.click(), !!themeMenu()),
    isOpen: () => !!themeMenu(),
    other: () => a.els.themeBtn.click(),
  },
  {
    name: 'K1 표준 뷰 메뉴(도구 막대 메뉴)',
    open: async () => (viewBtn().click(), a.menu?.getAttribute('aria-label') === '표준 뷰'),
    isOpen: () => a.menu?.getAttribute('aria-label') === '표준 뷰',
    // 항목 고르기(닫고 그 보기로)
    other: () => a.menu!.querySelector<HTMLButtonElement>('.menu-item')!.click(),
  },
  {
    name: 'K2 겹친 것 고르기 목록',
    open: async () => a.pickList!.open(100, 100, 'mouse') && !!a.pickList!.element,
    isOpen: () => !!a.pickList?.element,
    // 줄 고르기(닫고 고름)
    other: () => a.pickList!.element!.querySelector<HTMLButtonElement>('.menu-item')!.click(),
  },
  {
    name: 'K3 바로 가기 안내',
    open: async () => (a.openShortcuts(), await until(() => !!a.shortcutsClose)),
    isOpen: () => !!a.shortcutsClose,
    other: () => document.querySelector<HTMLButtonElement>('.sc-head button')!.click(),
  },
  {
    name: 'K4 그림 저장 창',
    open: async () => (a.savePng(), await until(() => !!a.exportDialog?.isOpen)),
    isOpen: () => !!a.exportDialog?.isOpen,
    other: () => document.querySelector<HTMLButtonElement>('.export-dialog .ex-head button')!.click(),
  },
  {
    name: 'K5 여는 중 덮개(주소 파일 받는 중)',
    open: async () => {
      openDone = false;
      opening = a.openUrl('/models/slow.skp').finally(() => (openDone = true));
      return await until(() => a.busy && !a.els.busy.hidden);
    },
    isOpen: () => a.busy,
    // 「취소」 버튼
    other: () => a.els.busy.querySelector<HTMLButtonElement>('.mini-btn')!.click(),
    settled: () => openDone,
  },
];

/** 칸 하나를 세 길로: Esc(기준) · 뒤로 버튼(Esc와 같아야) · 다른 길(지켜보개를 거둬야). 어긴 것을 bad에 */
async function runKan(k: Kan, bad: string[]): Promise<void> {
  // 1. Esc(기준)
  await start();
  if (!(await k.open())) {
    bad.push(`${k.name}: 열리지 않음(시험 틀)`);
    return;
  }
  key('Escape');
  await settle();
  if (k.settled && !(await until(k.settled))) bad.push(`${k.name}: Esc 뒤 대기 약속이 끝나지 않음`);
  await settle();
  const byEsc = snap();
  if (k.isOpen()) {
    bad.push(`${k.name}: Esc로 닫히지 않음(시험 틀)`);
    return;
  }
  // 2. 뒤로 버튼: 열 때 지켜보개 하나, 뒤로가 그 칸을 Esc와 같은 길로 닫음
  await start();
  const made = W.made;
  await k.open();
  if (W.made - made !== 1) bad.push(`${k.name}: (가) 열 때 만든 지켜보개 ${W.made - made}개 — 하나여야(CloseWatcher가 있는 브라우저에서 뒤로 버튼을 받는 곳)`);
  const caught = back();
  await settle();
  if (!caught) bad.push(`${k.name}: (가) 열린 동안 뒤로 버튼을 받는 곳이 없어 앱을 떠남(연 모형·보기가 사라짐)`);
  if (k.isOpen()) {
    bad.push(`${k.name}: (가) 뒤로 버튼 뒤에도 열림`);
    key('Escape');
    await settle();
  }
  if (k.settled && !(await until(k.settled))) bad.push(`${k.name}: 뒤로 뒤 대기 약속이 끝나지 않음`);
  await settle();
  if (caught) {
    const byBack = snap();
    for (const f of Object.keys(byEsc))
      if (JSON.stringify(byEsc[f]) !== JSON.stringify(byBack[f])) bad.push(`${k.name}: (가) 뒤로 뒤 ${f} ${JSON.stringify(byBack[f])} — Esc로 닫을 때 ${JSON.stringify(byEsc[f])}와 달라야 하지 않음`);
  }
  // 3. 다른 길로 닫음: 지켜보개를 거둔다(남으면 다음 뒤로 버튼이 닫힌 칸에 먹혀 아무 일도 하지 않는다)
  await start();
  const gone = W.destroyed;
  await k.open();
  const had = W.live.length;
  k.other();
  await settle();
  if (k.settled && !(await until(k.settled))) bad.push(`${k.name}: 다른 길로 닫은 뒤 대기 약속이 끝나지 않음`);
  if (k.isOpen()) {
    bad.push(`${k.name}: 다른 길로 닫히지 않음(시험 틀)`);
    key('Escape');
    await settle();
  }
  if (had && W.destroyed - gone !== had) bad.push(`${k.name}: (가) 다른 길로 닫았는데 거둔 지켜보개 ${W.destroyed - gone} — ${had}여야`);
  if (W.live.length) bad.push(`${k.name}: 닫은 뒤 남은 지켜보개 ${W.live.length}`);
  W.live.splice(0);
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — hiddentab286이 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [
    import('../../src/app/measure'),
    import('../../src/app/dimmarks'),
    import('../../src/app/release'),
    import('../../src/app/attrview'),
    import('../../src/app/exporter'),
    import('../../src/app/shortcuts'),
    import('../../src/app/picklist'),
  ])
    await m;
  // 가짜 CloseWatcher(파일 끝에 지운다)
  Object.defineProperty(globalThis, 'CloseWatcher', { configurable: true, writable: true, value: FakeCloseWatcher });
  undo.push(() => Reflect.deleteProperty(globalThis, 'CloseWatcher'));
  // 그림 풀기(jsdom에는 없다 — 그림 저장이 코어 toBlob 앞에서 이름을 읽는다, rejections289 꼴)
  const hadBitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
  Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: () => Promise.resolve({ width: 1, height: 1, close() {} }) });
  undo.push(() => (hadBitmap ? Object.defineProperty(globalThis, 'createImageBitmap', hadBitmap) : Reflect.deleteProperty(globalThis, 'createImageBitmap')));
  vi.stubGlobal(
    'fetch',
    (_url: string, init?: RequestInit) =>
      new Promise<never>((_ok, fail) =>
        init?.signal?.addEventListener('abort', () => {
          aborted++;
          fail(new DOMException('The operation was aborted.', 'AbortError'));
        }),
      ),
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: false, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => true }));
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
  window.addEventListener('error', onError);
  window.addEventListener('unhandledrejection', onError);
  undo.push(() => {
    window.removeEventListener('error', onError);
    window.removeEventListener('unhandledrejection', onError);
  });
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  expect(await until(() => !!a.measureTool && !!a.pickList)).toBe(true);
  await a.setDoc(sampleDoc());
  await settle();
  // 겹친 것 목록 후보(코어 후보 — 예제 첫 그물)
  const d = a.doc!;
  spies.push(vi.spyOn(a.viewer!, 'pickCandidates').mockReturnValue([{ kind: 'mesh', id: d.scene.meshes[0]!.id, index: 0, point: [0, 0, 0] }]));
});
afterAll(() => {
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
  W.live.splice(0);
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

/** src/app에서 Escape를 읽는 줄 수(290차 셈 19 — progress 표 A). 새 Esc 자리면 칸인지 판정하고 이 표에 */
// 유입 ④-1: 파일 주소 창(openurl.ts — 상자 keydown Esc 1, closeWatch로 뒤로 버튼도 「취소」)·앱 창 키의 그 창 밖 Esc(app.ts +1)
// 559차: 3D 파일 저장 창(exportmesh.ts — 상자 keydown Esc 1, closeWatch로 뒤로 버튼도)
// 601차: 작업장 화면(app.ts +1 — 상자 밖 초점의 Esc도 그 상자 것, shopview.ts — 상자 keydown Esc 1: 부품 하나를 보는 중이면 목록으로, 아니면 닫는다. closeWatch로 뒤로 버튼은 닫는다)
const ESC_LINES: Record<string, number> = { 'app.ts': 6, 'exporter.ts': 1, 'exportmesh.ts': 1, 'infotab.ts': 1, 'keypick.ts': 2, 'keys.ts': 4, 'measure.ts': 3, 'openurl.ts': 1, 'picklist.ts': 2, 'shopview.ts': 1, 'shortcuts.ts': 1, 'vcb.ts': 1 };

describe('290차: 휴대폰 뒤로 가기 — 열린 칸은 뒤로 버튼에 Esc와 같이 닫히고, 측정·걷기·모형만은 둠, history 꼴 없음', { timeout: 60_000 }, () => {
  it('정적: 칸을 띄우는 파일은 모두 닫기 요청을 받고(closeWatch·closeOutside), 여는 중 덮개도 · Esc 줄 셈 · history 꼴 0', () => {
    const bad: string[] = [];
    const files = readdirSync(join(ROOT, 'src/app')).filter((f) => f.endsWith('.ts'));
    const kanRole = /role: '(?:dialog|menu)'|'role', '(?:dialog|menu)'/;
    for (const f of files) {
      const src = read(`src/app/${f}`);
      if (kanRole.test(src) && !/closeWatch\(|closeOutside\(/.test(src)) bad.push(`src/app/${f}: 칸(role=dialog·menu)을 띄우는데 닫기 요청(closeWatch·closeOutside)을 받지 않음`);
      const esc = src.split('\n').filter((l) => l.includes('Escape')).length;
      if (esc !== (ESC_LINES[f] ?? 0)) bad.push(`src/app/${f}: Escape 줄 ${esc} — 표 ${ESC_LINES[f] ?? 0}(새 Esc 자리면 칸인지 판정하고 뒤로 버튼도)`);
      // (라) history 꼴(pushState·popstate)은 쓰지 않는다 — 사파리 뒤로 몸짓은 다음 후보(주석 줄은 뺀 코드에서)
      const code = src
        .split('\n')
        .filter((l) => !/^\s*(?:\/\/|\/\*|\*)/.test(l))
        .join('\n');
      if (/pushState|popstate/.test(code)) bad.push(`src/app/${f}: history 꼴(pushState·popstate) — 290차 판단 쓰지 않음`);
    }
    const kbd = read('src/app/kbd.ts');
    const outside = /export function closeOutside\([^]*?\n\}/.exec(kbd)?.[0] ?? '';
    if (!/closeWatch\(/.test(outside)) bad.push('kbd.ts closeOutside(메뉴·목록 공용 여닫기 길)가 닫기 요청(closeWatch)을 받지 않음');
    if (!/CloseWatcher/.test(kbd)) bad.push('kbd.ts: CloseWatcher 쓰는 곳 없음');
    const busy = /private setBusy\([^]*?\n {2}\}/.exec(read('src/app/app.ts'))?.[0] ?? '';
    if (!/closeWatch\(/.test(busy)) bad.push('app.ts setBusy(여는 중 덮개 한 자리)가 닫기 요청(closeWatch)을 받지 않음');
    expect(bad, `어긴 것:\n${bad.join('\n')}`).toEqual([]);
  });

  it('실제 앱: 칸마다 뒤로 버튼이 Esc와 같은 길로 닫고(초점·inert·펼침·덮개·문서·대기 약속), 다른 길로 닫으면 거두며, 겹친 칸은 맨 위부터', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    for (const k of KANS) await runKan(k, bad);
    await opening;

    // 그림을 만드는 동안 닫음: 대기 약속(run)이 Esc로 닫을 때와 같이 끝난다 — 내보내지 않고 바쁨이 풀려 다시 연 창의 PNG를 누를 수 있다
    const png = (): HTMLButtonElement | undefined => [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((b) => (b.textContent ?? '').includes('PNG 저장'));
    const during: Record<string, unknown>[] = [];
    for (const how of ['Esc', '뒤로'] as const) {
      await start();
      let fail: (e: unknown) => void = () => {};
      const shot = vi.spyOn(a.viewer!, 'toBlob').mockImplementation(() => new Promise<Blob | null>((_ok, no) => (fail = no)));
      try {
        a.savePng();
        if (!(await until(() => !!a.exportDialog?.isOpen))) bad.push(`그림 만드는 중(${how}): 창이 열리지 않음`);
        png()?.click();
        if (!(await until(() => shot.mock.calls.length === 1))) bad.push(`그림 만드는 중(${how}): 코어 toBlob까지 닿지 않음(시험 틀)`);
        if (how === 'Esc') key('Escape');
        else if (!back()) bad.push('그림 만드는 중: (가) 뒤로 버튼을 받는 곳이 없어 앱을 떠남');
        await settle();
        if (a.exportDialog?.isOpen) {
          bad.push(`그림 만드는 중(${how}): 닫히지 않음`);
          a.savePng();
        }
        fail(new Error('3D 보기 문맥이 없어 그림을 만들 수 없습니다'));
        await settle();
        const after = { ...snap(), 다시누름: '' };
        // 다시 연 창의 PNG: 바쁨(261차 깃발)이 풀렸으면 코어 toBlob까지 다시 닿는다
        a.closeNotice();
        a.savePng();
        expect(await until(() => !!a.exportDialog?.isOpen)).toBe(true);
        png()?.click();
        after.다시누름 = (await until(() => shot.mock.calls.length === 2)) ? '그림을 다시 만듦' : '바쁨이 남아 거절';
        fail(new Error('3D 보기 문맥이 없어 그림을 만들 수 없습니다'));
        await settle();
        a.closeNotice();
        if (a.exportDialog?.isOpen) a.savePng();
        await settle();
        during.push(after);
      } finally {
        shot.mockRestore();
      }
    }
    if (JSON.stringify(during[0]) !== JSON.stringify(during[1])) bad.push(`그림 만드는 중 닫음: 뒤로 ${JSON.stringify(during[1])} — Esc ${JSON.stringify(during[0])}와 같아야`);
    for (const [i, how] of ['Esc', '뒤로'].entries()) if (during[i]?.다시누름 !== '그림을 다시 만듦') bad.push(`그림 만드는 중 ${how}로 닫은 뒤 다시 연 창 PNG: ${String(during[i]?.다시누름)}(대기 약속이 바쁨을 풀어야)`);

    // 겹친 칸: 그림 저장 창 위에 앱 설정 메뉴 — 뒤로는 맨 위(메뉴)부터, 다음 뒤로가 창, 그다음은 앱을 떠남(칸 없음)
    await start();
    a.savePng();
    expect(await until(() => !!a.exportDialog?.isOpen)).toBe(true);
    a.els.themeBtn.click();
    const two = W.live.length;
    const first = back();
    await settle();
    const step1 = [!!themeMenu(), !!a.exportDialog?.isOpen];
    const second = back();
    await settle();
    const step2 = [!!themeMenu(), !!a.exportDialog?.isOpen];
    const third = back();
    if (two !== 2 || !first || !second || third || JSON.stringify(step1) !== '[false,true]' || JSON.stringify(step2) !== '[false,false]')
      bad.push(`겹친 칸(그림 저장 창 + 메뉴): 지켜보개 ${two}·첫 뒤로 ${first} → [메뉴, 창] ${JSON.stringify(step1)}·둘째 ${second} → ${JSON.stringify(step2)}·셋째 ${third} — 2·true → [false,true]·true → [false,false]·false여야(맨 위부터)`);
    if (themeMenu()) key('Escape');
    if (a.exportDialog?.isOpen) a.savePng();
    await settle();
    W.live.splice(0);

    expect(bad, `어긴 것:\n${bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)]).toEqual([[], []]);
  });

  it('둠(290차 판단): (나) 측정·걷기 중 (다) 모형만 연 채 뒤로는 앱 몫이 아님(지켜보개 0) · CloseWatcher가 없는 브라우저(사파리)는 칸을 열어도 아무 일 없음', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    await start();
    // (다) 모형만 — 칸·도구 없음
    if (W.live.length) bad.push(`(다) 모형만 연 채 지켜보개 ${W.live.length} — 290차 판단 둠(바꾸면 판정표 V1부터)`);
    // (나) 측정 중
    a.toggleMeasure(true);
    await settle();
    if (!a.measureTool?.active) bad.push('측정이 켜지지 않음(시험 틀)');
    if (W.live.length) bad.push(`(나) 측정 중 지켜보개 ${W.live.length} — 290차 판단 둠(Esc가 여러 단계 — 판정표 T1)`);
    a.toggleMeasure(false);
    await settle();
    // (나) 걷기 중
    a.setWalk(true);
    if (!a.walking) bad.push('걷기가 켜지지 않음(시험 틀)');
    if (W.live.length) bad.push(`(나) 걷기 중 지켜보개 ${W.live.length} — 290차 판단 둠(판정표 T2)`);
    a.setWalk(false);
    await settle();

    // CloseWatcher가 없는 브라우저: 칸을 열어도 지켜보개를 만들지 않고 던지지 않으며, 뒤로(받는 곳 없음)는 칸을 바꾸지 않는다
    const own = Object.getOwnPropertyDescriptor(globalThis, 'CloseWatcher');
    Reflect.deleteProperty(globalThis, 'CloseWatcher');
    try {
      if (g.CloseWatcher !== undefined) bad.push('CloseWatcher를 지우지 못함(시험 틀)');
      for (const k of KANS) {
        await start();
        const made = W.made;
        if (!(await k.open())) {
          bad.push(`CloseWatcher 없음 — ${k.name}: 열리지 않음`);
          continue;
        }
        if (W.made !== made) bad.push(`CloseWatcher 없음 — ${k.name}: 지켜보개를 만듦`);
        if (back()) bad.push(`CloseWatcher 없음 — ${k.name}: 뒤로를 받음`);
        if (!k.isOpen()) bad.push(`CloseWatcher 없음 — ${k.name}: 칸이 닫힘(아무 일 없어야)`);
        key('Escape');
        await settle();
        if (k.settled) expect(await until(k.settled)).toBe(true);
        if (k.isOpen()) bad.push(`CloseWatcher 없음 — ${k.name}: Esc로 닫히지 않음`);
      }
      await opening;
    } finally {
      if (own) Object.defineProperty(globalThis, 'CloseWatcher', own);
    }
    expect(bad, `어긴 것:\n${bad.join('\n')}`).toEqual([]);
    expect([frameErrors, uncaught.slice(errs)]).toEqual([[], []]);
  });
});
