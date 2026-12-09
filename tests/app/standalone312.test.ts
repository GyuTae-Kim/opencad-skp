// @vitest-environment jsdom
/**
 * 312차: 설치 앱(홈 화면·독립 창 — display-mode standalone, iOS navigator.standalone) 견딤 감사(NC 298차와 같은 주제).
 * 독립 창에는 주소창·뒤로 단추·새로 고침·탭이 없다.
 * (가) 바깥 링크는 새 창(target=_blank·rel noopener) — 같은 범위 링크(로고 = 처음 화면)만 같은 창, 띠에 기대는 안내 글(새로 고침하세요·주소창) 0,
 * (나) 설치 앱 파일 열기(manifest file_handlers + launchQueue — main.ts): 여럿이면 첫 파일을 열고 끌어 놓기(293차)와 같은 안내, 열린 창에 두 번째 파일이 와도 엇갈리지 않음,
 * (다) 맨 위·아래·옆에 붙은 띠가 안전 영역(env(safe-area-inset-*))을 씀(소스 글),
 * (라) 첫 그림 전 테마 스크립트가 머리 색(theme-color)도 그 테마 값으로(앱을 세운 뒤 applyTheme가 쓰는 값과 같게 — 밝은 테마에서 어두운 머리 색이 번쩍이지 않게),
 *     manifest 색·상태 표시줄 꼴(소스 글),
 * (마) 새 판 알림의 새로 고침 단추, 앱 설정 메뉴의 새로 고침(독립 창만 — 그래픽 장치를 되찾지 못한 채 멈춘 화면 등),
 * (바) 보통 탭(독립 창 아님)의 메뉴·열기는 그대로.
 * (B) CI 실패 진단: SEO·i18n 검사(node:assert)의 실패 까닭을 annotation으로 올리는 문제 맞추개를 검사가 도는 두 작업이 checkout 뒤에 단다.
 * 실제 앱 입구(src/app/main.ts)를 독립 창 가짜(matchMedia display-mode·navigator.standalone·launchQueue)와 함께 불러온다 — 해석 워커는 같은 스레드(embed305 꼴).
 * 어긴 것 목록 전체를 메시지로 내고, 파일 끝에 바꾼 전역·앱을 되돌린다(공용 규칙 18·19번).
 */
import assert from 'node:assert';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { RecentStore, type RecentBackend, type RecentEntry } from '../../src/app/recent';
import { sampleSkpBytes } from '../../src/app/sample';
import type { SkpDoc } from '../../src/app/doc';
import { catchNavigations } from './navigations';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const SAMPLE = sampleSkpBytes();
/** 독립 창에는 브라우저 띠가 없어 따를 수 없는 안내 글 */
const BAR_WORDS = ['새로 고침하세요', '새로고침하세요', '새로 고침해', '주소창', '주소 창', '뒤로 가기를', '뒤로 단추', '탭을 닫', 'F5'];

// ───────────────────────── 해석 워커를 같은 스레드에서(embed305 꼴) ─────────────────────────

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

// ───────────────────────── 독립 창 가짜·되돌리기 ─────────────────────────

const undo: (() => void)[] = [];
/** 전역 칸을 바꾸고 되돌림을 적는다(없던 칸은 지운다) */
function swap(target: object, key: string, desc: PropertyDescriptor): void {
  const before = Object.getOwnPropertyDescriptor(target, key);
  Object.defineProperty(target, key, { configurable: true, ...desc });
  undo.push(() => {
    if (before) Object.defineProperty(target, key, before);
    else Reflect.deleteProperty(target, key);
  });
}
/** 독립 창 꼴: display-mode standalone 질의(Android·데스크톱·iOS 16.4+)와 iOS navigator.standalone */
const mode = { display: false, ios: false as boolean | undefined, dark: false };
const standalone = (display: boolean, ios: boolean | undefined): void => {
  mode.display = display;
  mode.ios = ios;
};
/** main.ts가 단 launchQueue 소비자 */
let consumer: ((p: { files?: { getFile(): Promise<File> }[]; targetURL?: string }) => void) | null = null;
const fileHandle = (name: string): { getFile(): Promise<File> } => ({ getFile: async () => new File([SAMPLE as BlobPart], name) });

/** jsdom 가상 콘솔(탐색 — location.reload — 은 「Not implemented: navigation」으로 알린다 — swupdate303 꼴) */
interface VirtualConsoleLike {
  on(e: 'jsdomError', f: (err: Error) => void): void;
  off(e: 'jsdomError', f: (err: Error) => void): void;
}
const vc = (globalThis as unknown as { jsdom: { virtualConsole: VirtualConsoleLike } }).jsdom.virtualConsole;
let navigations = 0;
const onJsdomError = (e: Error): void => {
  if (/navigation/.test(e.message)) navigations++;
};
const uncaught: string[] = [];

// ───────────────────────── 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  busy: boolean;
  parsingSeq: number;
  recent: RecentStore;
  els: { busy: HTMLElement; notice: HTMLElement; updateBar: HTMLElement };
  ctxWatch: { lost(): void; restored(need: { meshes: unknown[]; textures: unknown[] }): void; done(): void } | null;
  ensureViewer(): Promise<boolean>;
  closeNotice(): void;
  closeMenu(): void;
  openSample(): Promise<void>;
  toggleThemeMenu(): void;
  offerUpdate(apply: () => void): void;
}
let app: Inner;

const notice = (): { shown: boolean; title: string; text: string } => {
  const n = app.els.notice;
  return { shown: !n.hidden, title: n.querySelector('.notice-text > b')?.textContent ?? '', text: n.querySelector('.notice-text > span')?.textContent ?? '' };
};
const idle = (): boolean => app.els.busy.hidden && !app.busy && app.parsingSeq === 0;
const menuItems = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.menu .menu-item')];
const menuLabels = (): string[] => menuItems().map((el) => el.querySelector('.menu-label')?.textContent ?? '');
/** 앱 설정 메뉴(테마 단추)를 열어 항목 글을 모으고 닫는다 */
function settingsLabels(): string[] {
  app.toggleThemeMenu();
  const out = menuLabels();
  app.closeMenu();
  return out;
}

/** 메모리 최근 문서 바탕(embed305 꼴) */
function memBackend(): RecentBackend {
  const rows = new Map<string, RecentEntry>();
  const bytes = new Map<string, Blob>();
  return {
    entries: async () => [...rows.values()].map((e) => ({ ...e })),
    put: async (e: RecentEntry, d: Blob | ArrayBuffer) => {
      rows.set(e.id, { ...e });
      bytes.set(e.id, d instanceof Blob ? d : new Blob([d]));
    },
    touch: async (e: RecentEntry) => void rows.set(e.id, { ...e }),
    data: async (id: string) => bytes.get(id) ?? null,
    dataKeys: async () => [...bytes.keys()],
    remove: async (ids: string[]) => {
      for (const id of ids) {
        rows.delete(id);
        bytes.delete(id);
      }
    },
    clear: async () => {
      rows.clear();
      bytes.clear();
    },
  } as RecentBackend;
}

/** applyTheme(app.ts)가 머리 색에 쓰는 두 값(어두움·밝음) */
function appThemeColors(): { dark: string; light: string } {
  const m = /querySelector\('meta\[name="theme-color"\]'\)\?\.setAttribute\('content', this\.theme === 'dark' \? '(#[0-9a-f]{6})' : '(#[0-9a-f]{6})'\);/.exec(read('src/app/app.ts'));
  expect(m, 'app.ts applyTheme의 theme-color 줄').not.toBeNull();
  return { dark: m![1]!, light: m![2]! };
}

describe('312차: 설치 앱(독립 창) — 바깥 링크·파일 열기·안전 영역·머리 색·앱 안 새로 고침', () => {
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
    u.createObjectURL = () => 'blob:r312';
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
    // 독립 창 질의와 시스템 색 모드만 변수로, 그 밖 질의는 맞지 않음(넓은 마우스 화면)
    vi.stubGlobal('matchMedia', (media: string) => ({
      get matches(): boolean {
        if (media === '(display-mode: standalone)') return mode.display;
        if (media === '(prefers-color-scheme: dark)') return mode.dark;
        return false;
      },
      media,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => true,
    }));
    swap(navigator, 'standalone', { get: () => mode.ios });
    swap(globalThis, 'launchQueue', { value: { setConsumer: (fn: typeof consumer) => void (consumer = fn) }, writable: true });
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
    process.on('unhandledRejection', onRejection);
    process.on('uncaughtException', onException);
    window.addEventListener('error', onWinError);
    // 346차: 탐색 알림은 이 파일이 받는다(기본 전달이 CI 로그에 쌓인 호출 줄을 남기지 않게 — 수는 듣개 navigations로 단언). 듣개는 그 뒤에 단다
    const nav = catchNavigations();
    vc.on('jsdomError', onJsdomError);
    undo.push(() => {
      process.off('unhandledRejection', onRejection);
      process.off('uncaughtException', onException);
      window.removeEventListener('error', onWinError);
      vc.off('jsdomError', onJsdomError);
      nav.restore();
    });
    // index.html처럼 머리 색 메타(정적 어두운 값)를 둔다 — 앱이 세운 뒤 applyTheme가 테마 값으로 바꾼다
    const meta = document.head.appendChild(document.createElement('meta'));
    meta.name = 'theme-color';
    meta.content = '#1b2027';
    undo.push(() => meta.remove());
    // 실제 앱 입구를 독립 창으로 불러온다(홈 화면 앱 — 앱 뿌리 주소)
    standalone(true, true);
    history.replaceState(null, '', '/opencad-skp/');
    const root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    await import('../../src/app/main');
    const handle = (globalThis as { opencadApp?: { app: unknown } }).opencadApp;
    expect(handle, 'main.ts가 앱을 세우지 않음').toBeTruthy();
    app = handle!.app as Inner;
    app.recent = new RecentStore(memBackend());
    expect(consumer, 'main.ts가 launchQueue 소비자를 달지 않음').toBeTypeOf('function');
    expect(await app.ensureViewer()).toBe(true);
    expect(await until(() => !!app.measureTool), '측정 도구를 만드는 중').toBe(true);
    await settle();
  });
  afterAll(() => {
    app?.closeMenu();
    app?.measureTool?.dispose();
    app?.viewer?.dispose();
    Reflect.deleteProperty(globalThis, 'opencadApp');
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-theme');
    history.replaceState(null, '', '/');
    consumer = null;
    standalone(false, undefined);
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
  });

  it('(가)(마)(바) 독립 창: 범위 밖 링크는 모두 새 창, 띠에 기대는 안내 글 0, 새 판 알림·앱 설정 메뉴에 앱 안 새로 고침 — 보통 탭 메뉴는 그대로', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    standalone(true, true);
    const scopePath = new URL('./', location.href).pathname;
    const links = (when: string): string[] => {
      const same: string[] = [];
      for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
        const url = new URL(a.getAttribute('href')!, document.baseURI);
        const inside = url.origin === location.origin && url.pathname.startsWith(scopePath);
        if (inside) {
          same.push(`${a.className || a.textContent?.trim()} → ${url.pathname}`);
          continue;
        }
        if (a.target !== '_blank' || !/\bnoopener\b/.test(a.rel)) bad.push(`(가) ${when}: 범위 밖 링크가 같은 창(독립 창 안에서 열려 돌아올 길 없음) — ${a.textContent?.trim()} ${url.href} target=${a.target} rel=${a.rel}`);
      }
      return same;
    };
    // 처음 화면: 같은 범위 링크는 건너뛰기 링크(323차 — 쪽 안 이동, 누르면 주소 그대로 본문 첫 칸으로)와 로고(처음 화면)뿐
    const start = links('처음 화면');
    if (JSON.stringify(start) !== JSON.stringify(['skip-link → /opencad-skp/', 'brand → /opencad-skp/'])) bad.push(`(가) 처음 화면 같은 범위 링크 ${JSON.stringify(start)} — 건너뛰기 링크·로고 둘이어야`);
    const outside = [...document.querySelectorAll<HTMLAnchorElement>('a[target="_blank"]')].length;
    if (outside !== 4) bad.push(`(가) 처음 화면 새 창 링크 ${outside}개(제목 막대 둘·처음 화면 둘이어야 — 시험 틀)`);
    // 문서를 연 뒤도
    await app.openSample();
    await settle();
    if (!app.doc) bad.push('예제가 열리지 않음');
    links('문서 연 뒤');
    // 띠에 기대는 안내 글: 화면 글·사전 원문 모두 0
    for (const w of BAR_WORDS) if ((document.body.textContent ?? '').includes(w)) bad.push(`(가) 화면 글에 「${w}」(독립 창에는 브라우저 띠가 없다)`);
    const keys = Object.keys(JSON.parse(read('site/locales/en.json')) as Record<string, string>);
    for (const w of BAR_WORDS) for (const k of keys.filter((x) => x.includes(w))) bad.push(`(가) 사전 원문에 「${w}」: ${k}`);
    // (마) 새 판 알림: 앱 안 「새로 고침」 단추(서비스 워커가 없는 jsdom — 누르면 apply)
    let applied = 0;
    app.offerUpdate(() => void applied++);
    await settle();
    const bar = app.els.updateBar;
    const upd = bar.querySelector<HTMLButtonElement>('.upd-apply');
    if (bar.hidden || upd?.textContent !== '새로 고침' || upd.disabled) bad.push(`(마) 새 판 알림 단추 ${upd?.textContent ?? '없음'}·띠 숨김 ${bar.hidden}`);
    upd?.click();
    if (applied !== 1) bad.push(`(마) 새 판 알림 새로 고침을 눌러도 바꾸지 않음(apply ${applied})`);
    bar.hidden = true;
    // (마) 앱 설정 메뉴: 독립 창에서만 「새로 고침」 — 그래픽 장치를 되찾지 못해 잃음 안내가 남은 화면에서도 앱 안에서 다시 읽을 길
    const ctx = app.ctxWatch;
    if (!ctx) bad.push('그래픽 문맥 지켜보기가 없음(놓기 조각 — 시험 틀)');
    ctx?.lost();
    await settle();
    if (!notice().title.includes('3D 그래픽을 다시 준비하는 중')) bad.push(`그래픽 잃음 안내가 뜨지 않음(시험 틀): ${JSON.stringify(notice())}`);
    const inApp = settingsLabels();
    if (!inApp.includes('새로 고침')) bad.push(`(마) 독립 창 앱 설정 메뉴에 새로 고침 없음 — 그래픽 잃음 안내가 남아도 앱 안에서 다시 읽을 길이 없다(메뉴 ${inApp.join(' · ')})`);
    // 누르면 이 쪽을 다시 읽는다(jsdom 탐색 알림 하나)
    app.toggleThemeMenu();
    const item = menuItems().find((el) => el.querySelector('.menu-label')?.textContent === '새로 고침');
    const nav0 = navigations;
    item?.click();
    if (item && navigations - nav0 !== 1) bad.push(`(마) 메뉴 새로 고침을 눌러 다시 읽은 수 ${navigations - nav0}`);
    app.closeMenu();
    ctx?.restored({ meshes: [], textures: [] });
    ctx?.done();
    app.closeNotice();
    // iOS 16.4 앞(navigator.standalone만)·Android·데스크톱(display-mode만)도
    standalone(false, true);
    if (!settingsLabels().includes('새로 고침')) bad.push('(마) iOS 홈 화면 앱(navigator.standalone만)에 새로 고침 없음');
    standalone(true, undefined);
    if (!settingsLabels().includes('새로 고침')) bad.push('(마) display-mode standalone(Android·데스크톱 설치 앱)에 새로 고침 없음');
    // (바) 보통 탭: 그 항목이 없고 나머지는 같다
    standalone(false, undefined);
    const tab = settingsLabels();
    standalone(true, true);
    const app2 = settingsLabels();
    if (tab.includes('새로 고침')) bad.push(`(바) 보통 탭 앱 설정 메뉴에 새로 고침(브라우저 띠에 있다): ${tab.join(' · ')}`);
    if (JSON.stringify(app2.filter((l) => l !== '새로 고침')) !== JSON.stringify(tab)) bad.push(`(바) 독립 창과 보통 탭 메뉴가 새로 고침 밖에서 다름: ${JSON.stringify([tab, app2])}`);
    bad.push(...uncaught.slice(errs).map((e) => `(가)(마) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(나) 설치 앱 파일 열기(launchQueue): 여럿은 첫 파일과 끌어 놓기 같은 안내, 열린 문서에 두 번째 파일·빠른 두 번은 뒤 것으로 엇갈리지 않음, 주소만 온 시작은 그대로', async () => {
    const bad: string[] = [];
    const errs = uncaught.length;
    app.closeNotice();
    // 여러 .skp를 함께 「이 앱으로 열기」
    consumer!({ files: [fileHandle('one.skp'), fileHandle('two.skp'), fileHandle('three.skp')] });
    if (!(await until(() => app.doc?.name === 'one.skp' && idle()))) bad.push(`(나) 여럿: 연 문서 ${app.doc?.name}`);
    await settle();
    const many = { shown: true, title: '놓은 파일 3개 가운데 "one.skp"만 열었습니다', text: '' };
    if (JSON.stringify(notice()) !== JSON.stringify(many)) bad.push(`(나) 여럿: 알림 ${JSON.stringify(notice())} — 기대 ${JSON.stringify(many)}(나머지를 말없이 버림 — 끌어 놓기·넣은 화면은 안내)`);
    app.closeNotice();
    // 열린 문서에 두 번째 파일(launch_handler focus-existing — 같은 창의 소비자가 다시 불림)
    consumer!({ files: [fileHandle('second.skp')] });
    if (!(await until(() => app.doc?.name === 'second.skp' && idle()))) bad.push(`(나) 열린 창에 두 번째 파일: 문서 ${app.doc?.name}·덮개 ${idle()}`);
    await settle();
    if (notice().shown) bad.push(`(나) 하나만 열었는데 알림 ${JSON.stringify(notice())}`);
    if (document.querySelector('.docname')?.textContent !== 'second.skp') bad.push(`(나) 제목 막대 문서 이름 ${document.querySelector('.docname')?.textContent}`);
    // 빠르게 두 번: 뒤 것만 남고 앞 열기는 버린다(덮개·알림이 남지 않음)
    consumer!({ files: [fileHandle('fast-a.skp')] });
    consumer!({ files: [fileHandle('fast-b.skp')] });
    if (!(await until(() => app.doc?.name === 'fast-b.skp' && idle()))) bad.push(`(나) 빠른 두 번: 문서 ${app.doc?.name}·덮개 ${idle()}`);
    await settle();
    if (app.doc?.name !== 'fast-b.skp' || notice().shown) bad.push(`(나) 빠른 두 번 뒤: 문서 ${app.doc?.name}·알림 ${JSON.stringify(notice())}`);
    // 파일 없이 주소만(앱 아이콘으로 다시 켬 등): 문서·알림 그대로(링크로 온 ?open=을 열린 창에 넘기는 길은 사용자 결정 거리 — progress.md)
    const doc = app.doc;
    consumer!({ targetURL: `${location.origin}/opencad-skp/` });
    await settle();
    if (app.doc !== doc || notice().shown || !idle()) bad.push(`(나) 주소만 온 시작이 화면을 바꿈: 문서 ${app.doc?.name}·알림 ${JSON.stringify(notice())}`);
    bad.push(...uncaught.slice(errs).map((e) => `(나) ${e}`));
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(라) 첫 그림 전 테마 스크립트(index.html)가 머리 색도 그 테마 값으로 — 앱을 세운 뒤 applyTheme 값과 같아 밝은 테마에서 어두운 머리 색이 번쩍이지 않음, manifest·상태 표시줄 꼴', () => {
    const bad: string[] = [];
    const html = read('index.html');
    const colors = appThemeColors();
    // 앱이 세운 뒤(시스템 밝음 — 가짜 matchMedia): 메타가 밝은 값
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
    if (meta.content !== colors.light) bad.push(`앱을 세운 뒤 머리 색 ${meta.content} — applyTheme 밝은 값 ${colors.light}(시험 틀)`);
    const inline = /<script>\s*([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '';
    if (!inline.includes("setAttribute('data-theme', t)")) bad.push('index.html 첫 그림 전 테마 스크립트를 찾지 못함(시험 틀)');
    const was = { theme: document.documentElement.getAttribute('data-theme'), meta: meta.content, stored: localStorage.getItem('opencad-skp.theme'), dark: mode.dark };
    try {
      for (const [stored, dark] of [
        [null, true],
        [null, false],
        ['light', true],
        ['dark', false],
      ] as const) {
        if (stored) localStorage.setItem('opencad-skp.theme', stored);
        else localStorage.removeItem('opencad-skp.theme');
        mode.dark = dark;
        meta.content = '#1b2027';
        new Function(inline)();
        const theme = document.documentElement.getAttribute('data-theme');
        const want = theme === 'dark' ? colors.dark : colors.light;
        if (meta.content !== want) bad.push(`(라) 기억 ${stored ?? '없음'}·시스템 ${dark ? '어두움' : '밝음'} → 테마 ${theme}인데 첫 그림 머리 색 ${meta.content}(앱을 세우면 ${want}로 바뀜 — 번쩍임)`);
      }
    } finally {
      if (was.stored === null) localStorage.removeItem('opencad-skp.theme');
      else localStorage.setItem('opencad-skp.theme', was.stored);
      mode.dark = was.dark;
      meta.content = was.meta;
      if (was.theme === null) document.documentElement.removeAttribute('data-theme');
      else document.documentElement.setAttribute('data-theme', was.theme);
    }
    // 정적 메타 값 = 어두운 값(스크립트가 돌지 않을 때 기본 테마), manifest 머리·바탕 색 = 어두운 테마 바탕(스플래시 — 색 모드별 값은 manifest가 받지 않는다)
    const staticMeta = /<meta name="theme-color" content="(#[0-9a-f]{6})" \/>/.exec(html)?.[1];
    if (staticMeta !== colors.dark) bad.push(`index.html 정적 theme-color ${staticMeta} — 어두운 값 ${colors.dark}`);
    const manifest = JSON.parse(read('public/manifest.webmanifest')) as Record<string, unknown>;
    const bg = /:root \{\n {2}--bg: (#[0-9a-f]{6});/.exec(read('src/app/styles.css'))?.[1];
    if (manifest.display !== 'standalone' || manifest.theme_color !== colors.dark || manifest.background_color !== bg || bg !== colors.dark)
      bad.push(`manifest display ${String(manifest.display)}·theme ${String(manifest.theme_color)}·background ${String(manifest.background_color)}·어두운 --bg ${bg}`);
    // iOS: 상태 표시줄은 흰 글 반투명(black-translucent) — 밝은 테마에서는 standalone CSS가 그 띠만 어둡게 칠한다
    for (const tag of ['<meta name="apple-mobile-web-app-capable" content="yes" />', '<meta name="mobile-web-app-capable" content="yes" />', '<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />'])
      if (!html.includes(tag)) bad.push(`index.html에 ${tag} 없음`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('(다)(가) 소스 글: 붙은 띠의 안전 영역, standalone 블록이 좁은 화면 제목 막대 덮어쓰기 뒤, viewport-fit=cover, 앱 링크마다 target·rel', () => {
    const bad: string[] = [];
    const css = read('src/app/styles.css');
    const rule = (sel: string): string => {
      const i = css.indexOf(`\n${sel} {\n`);
      return i < 0 ? '' : css.slice(i, css.indexOf('\n}\n', i));
    };
    if (!/padding-left: env\(safe-area-inset-left, 0px\);\n {2}padding-right: env\(safe-area-inset-right, 0px\);/.test(rule('.app'))) bad.push('(다) .app 옆 안전 영역(가로 노치)');
    if (!rule('.titlebar').includes('padding-top: env(safe-area-inset-top, 0px);')) bad.push('(다) .titlebar 위 안전 영역');
    if (!rule('.statusbar').includes('padding-bottom: env(safe-area-inset-bottom, 0px);')) bad.push('(다) .statusbar 아래 안전 영역(홈 표시줄)');
    const sa = css.indexOf('@media (display-mode: standalone) {');
    const block = sa < 0 ? '' : css.slice(sa, css.indexOf('\n}\n', sa));
    if (!block.includes('padding-top: env(safe-area-inset-top, 0px);') || !block.includes('--statusbar-bg')) bad.push('(다)(라) standalone 블록 — 제목 막대 위 안전 영역·상태 표시줄 띠 색');
    // 좁은 화면 제목 막대는 padding을 통째로 덮어 위 안전 영역을 0으로 한다 — standalone 블록이 그 뒤여야 다시 산다
    const narrow = css.indexOf('\n  .titlebar {\n    height: 44px;\n    padding: 0 4px 0 6px;\n  }');
    if (narrow < 0 || sa < narrow) bad.push(`(다) standalone 블록(${sa})이 좁은 화면 .titlebar padding 덮어쓰기(${narrow}) 뒤가 아님`);
    if (!read('index.html').includes('content="width=device-width, initial-scale=1, viewport-fit=cover"')) bad.push('(다) viewport-fit=cover');
    // (가) 앱이 만드는 링크(h('a', …)): 같은 범위(./)가 아니면 새 창·noopener
    const appDir = join(ROOT, 'src/app');
    let n = 0;
    for (const f of readdirSync(appDir).filter((x) => x.endsWith('.ts')))
      readFileSync(join(appDir, f), 'utf8')
        .split('\n')
        .forEach((line, i) => {
          if (!line.includes("h('a'")) return;
          n++;
          // 323차: 건너뛰기 링크(href '#' — 쪽 안, 누르면 주소 그대로 본문 첫 칸으로)도 로고처럼 같은 범위
          if (line.includes("href: './'") || line.includes("href: '#'")) return;
          if (!line.includes("target: '_blank'") || !/rel: '[^']*\bnoopener\b/.test(line)) bad.push(`(가) src/app/${f}:${i + 1} 링크에 target·rel 없음 — ${line.trim()}`);
        });
    // 유입 ④-1: 다른 사이트 받기 실패 알림의 「원래 주소 열기」(새 창·noopener) +1
    if (n !== 6) bad.push(`(가) 앱 링크 자리 ${n}곳(제목 막대 도우미·건너뛰기·로고·처음 화면 둘·받기 실패 알림 「원래 주소 열기」 — 여섯이어야, 새 자리는 표에)`);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});

describe('312차 (B) CI 실패 진단 — SEO·i18n 검사(node:assert) 까닭을 annotation으로', () => {
  const MATCHER = '.github/check-failure-matcher.json';
  /** 워크플로 작업 하나의 글(다음 작업 머리 앞까지 — liveregion291 꼴) */
  const job = (text: string, name: string): string => {
    const i = text.indexOf(`\n  ${name}:\n`);
    if (i < 0) return '';
    const rest = text.slice(i + 1);
    const j = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
    return j < 0 ? rest : rest.slice(0, j + 2);
  };
  it('문제 맞추개가 node:assert 실패 첫 줄을 잡고(vitest·tsc·통과 줄은 아님), 검사가 도는 두 작업(validate-mobile·배포 build)이 checkout 바로 뒤·npm ci 앞에 단다', () => {
    const bad: string[] = [];
    let pattern: { regexp: string; message: number } | undefined;
    try {
      const m = JSON.parse(read(MATCHER)) as { problemMatcher: { owner: string; pattern: { regexp: string; message: number }[] }[] };
      if (m.problemMatcher.length !== 1 || m.problemMatcher[0]!.pattern.length !== 1) bad.push(`맞추개 ${m.problemMatcher.length}개 — 하나·한 줄 꼴이어야`);
      pattern = m.problemMatcher[0]?.pattern[0];
    } catch (e) {
      bad.push(`${MATCHER} 없음·JSON 아님 — 검사 실패 까닭이 「exit code 1」뿐(${String(e).slice(0, 80)})`);
    }
    if (pattern) {
      const re = new RegExp(pattern.regexp);
      // 검사가 잡히지 않은 채 던진 node:assert 오류 — node가 찍는 첫 줄(스택 머리) 그대로
      let head = '';
      try {
        assert.equal('', 'x', 'en: untranslated static introduction');
      } catch (e) {
        head = String((e as Error).stack).split('\n')[0]!;
      }
      const got = re.exec(head)?.[pattern.message];
      if (got !== 'AssertionError [ERR_ASSERTION]: en: untranslated static introduction') bad.push(`node:assert 실패 첫 줄 「${head}」을 잡은 글 ${got}`);
      // test:seo(node:test): spec 보고(들여 쓴 오류 머리)·TAP 보고(not ok 줄 — 시험 이름)
      for (const [line, want] of [
        ['  AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:', 'AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:'],
        ['not ok 2 - the recorded content date is a past UTC time', 'not ok 2 - the recorded content date is a past UTC time'],
      ] as const)
        if (re.exec(line)?.[pattern.message] !== want) bad.push(`맞추개가 test:seo 실패 줄 「${line}」을 잡지 않음(${re.exec(line)?.[pattern.message]})`);
      for (const line of [
        'ok 1 - one configuration supplies search, sharing and application descriptions and date',
        'AssertionError: expected 1 to be 2 // Object.is equality',
        "src/app/app.ts(12,3): error TS2322: Type 'number' is not assignable to type 'string'.",
        'SEO check passed: 5 pages, sitemap, robots and content dates.',
        'i18n check passed: five static language pages, reciprocal alternatives, relative assets, home-screen manifests, offline pages and 1151 catalog messages.',
        '    at Object.<anonymous> (file:///home/runner/work/x/node_modules/opencad-site-kit/i18n/check-i18n.mjs:56:12)',
      ])
        if (re.test(line)) bad.push(`맞추개가 실패가 아닌·다른 도구 줄을 잡음: ${line}`);
    }
    const step = `run: echo "::add-matcher::${MATCHER}"`;
    for (const [file, name] of [
      ['mobile-validation.yml', 'validate-mobile'],
      ['deploy.yml', 'build'],
    ] as const) {
      const t = job(read(`.github/workflows/${file}`), name);
      const at = t.indexOf(step);
      const co = t.indexOf('uses: actions/checkout@v5');
      const ci = t.indexOf('- run: npm ci');
      if (at < 0) bad.push(`${file} ${name}: 문제 맞추개를 달지 않음(${step})`);
      else if (!(co >= 0 && co < at && at < ci)) bad.push(`${file} ${name}: 맞추개 단계가 checkout 뒤·npm ci 앞이 아님(${co}·${at}·${ci})`);
      if (t.split(step).length - 1 > 1) bad.push(`${file} ${name}: 맞추개 단계가 둘 이상`);
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
