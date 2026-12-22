// @vitest-environment jsdom
/**
 * 278차: 브라우저 인쇄(Ctrl+P·⌘P·브라우저 메뉴 — 앱 「그림 저장 → 인쇄」 버튼을 거치지 않음) 견딤 감사.
 * 앱 인쇄 버튼은 지금 보기를 그림으로 떠 인쇄 쪽(.print-sheet — 그림과 이름·날짜)을 붙이고 인쇄 창을 연 뒤 afterprint(오지 않는 휴대폰은 60초 뒤)에 걷는다.
 * 사용자가 버튼 대신 브라우저 인쇄를 바로 누르면 인쇄 쪽이 없다. 기준: (가) 빈 쪽이 찍히지 않는다(인쇄 쪽 밖을 숨기는 규칙은 인쇄 쪽이 있을 때만),
 * (나) 한때 떠 있는 것(메뉴·겹친 것 목록·알림·새 판 띠·여는 중 덮개·끌기 덮개·그림 저장 상자·바로 가기 안내·측정 띠 알림·언어 목록)은 종이에 섞이지 않는다,
 * (다) 어두운 테마(기본 토큰)로 인쇄해도 밝은 글이 흰 종이에 남지 않는다(브라우저는 바탕을 찍지 않는 것이 기본), (마) 인쇄 뒤 화면이 그대로이고
 * 앱 인쇄 쪽은 둘이 붙지 않는다(afterprint가 오지 않는 휴대폰에서 60초 안에 다시 인쇄).
 * jsdom은 인쇄·배치를 하지 않으므로 「종이에 찍히는가」는 styles.css 규칙(인쇄 매체 — 쪽 폭 700px·마우스)의 display 겹침(!important·구체성·원문 차례 — labelname244 꼴)을
 * 실제 앱 요소에 맞춰 셈하고, 앱 인쇄 버튼 길은 실제 상자(가짜 WebGL2·가짜 그림 틀 — filetext264 인쇄 꼴)로 누른다.
 * 고친 것(.runtime/r278/progress.md 표 A): B1 `body > *:not(.print-sheet)`가 인쇄 쪽이 없을 때도 body 자식을 모두 숨겨 빈 쪽 → 인쇄 쪽을 body 맨 앞에 붙이고
 * `body > .print-sheet ~ *`로(쪽이 있을 때만), B2 덮개·메뉴 숨김, B4 인쇄 매체의 :root를 밝은 테마 토큰으로, P3 앞 인쇄 쪽을 거둔 뒤 붙임.
 * 기다림은 조건과 마감 시간(공용 규칙 13번).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { CameraState } from 'opencad-viewer3d/camera';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';

// ───────────────────────── styles.css 규칙(241차 읽개 꼴 — 주석 뺌, @media 조건 쌓음) ─────────────────────────

interface Rule {
  sels: string[];
  body: string;
  media: string[];
}
function readRules(src: string, media: string[] = [], out: Rule[] = []): Rule[] {
  for (let i = 0; ; ) {
    const open = src.indexOf('{', i);
    if (open < 0) return out;
    let depth = 1;
    let j = open + 1;
    for (; j < src.length && depth; j++) depth += src[j] === '{' ? 1 : src[j] === '}' ? -1 : 0;
    const head = src.slice(i, open).trim();
    const inner = src.slice(open + 1, j - 1);
    if (head.startsWith('@media')) readRules(inner, [...media, head.slice(6).trim()], out);
    else if (!head.startsWith('@')) out.push({ sels: head.split(',').map((s) => s.trim()), body: inner, media });
    i = j;
  }
}
const CSS = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const RULES = readRules(CSS);

/** 인쇄 매체(A4 쪽 폭 어림 700px · 높이 1000px · 마우스) — 화면(screen)·강제 색·움직임 줄이기 같은 다른 조건은 거짓 */
function printFeature(f: string): boolean {
  const t = f.trim();
  if (t === 'print' || t === 'all') return true;
  const q = t.match(/^\(\s*([\w-]+)\s*:\s*([^)]*?)\s*\)$/);
  if (!q) return false;
  const [, k, v] = q as unknown as [string, string, string];
  if (k === 'pointer') return v === 'fine';
  if (k === 'max-width') return 700 <= parseFloat(v);
  if (k === 'min-width') return 700 >= parseFloat(v);
  if (k === 'max-height') return 1000 <= parseFloat(v);
  if (k === 'min-height') return 1000 >= parseFloat(v);
  return false;
}
const inPrint = (q: string): boolean => q.split(',').some((part) => part.split(/\s+and\s+/).every((f) => printFeature(f)));

/** 선택자 구체성(labelname244 꼴 — :not()·:is()·:has() 안은 안 선택자로 셈) */
function spec(sel: string): number {
  const s = sel.replace(/:(?:not|is|has)\(([^()]*)\)/g, ' $1 ');
  const ids = s.match(/#[\w-]+/g)?.length ?? 0;
  const cls = s.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g)?.length ?? 0;
  const tags = s.replace(/\[[^\]]*\]/g, '').match(/(?:^|[\s>+~])[a-z][\w-]*/gi)?.length ?? 0;
  return ids * 10_000 + cls * 100 + tags;
}
interface Display {
  sel: string;
  spec: number;
  order: number;
  important: boolean;
  none: boolean;
}
/** 인쇄 매체에서 듣는 display 규칙(가짜 요소 규칙은 뺌) */
const PRINT_DISPLAY: Display[] = [];
RULES.forEach((r, order) => {
  if (!r.media.every(inPrint)) return;
  const d = [...r.body.matchAll(/(?:^|;)\s*display\s*:\s*([^;]+)/g)].at(-1)?.[1]?.trim();
  if (!d) return;
  for (const sel of r.sels) if (!sel.includes('::')) PRINT_DISPLAY.push({ sel, spec: spec(sel), order, important: d.includes('!important'), none: /^none\b/.test(d) });
});
const beats = (a: Display, b: Display): boolean => (a.important !== b.important ? a.important : a.spec !== b.spec ? a.spec > b.spec : a.order > b.order);
/** 인쇄에서 그 요소 자신이 display: none인가(맞는 규칙 가운데 이기는 것) */
function printNone(el: Element): boolean {
  let best: Display | undefined;
  for (const r of PRINT_DISPLAY) {
    if (best && !beats(r, best)) continue;
    let hit = false;
    try {
      hit = el.matches(r.sel);
    } catch {
      hit = false;
    }
    if (hit) best = r;
  }
  return !!best?.none;
}
/** 종이에 찍히는가(자신과 조상 모두 인쇄에서 display: none이 아님) */
const printed = (el: Element): boolean => {
  for (let e: Element | null = el; e; e = e.parentElement) if (printNone(e)) return false;
  return true;
};

/** 색 토큰(a11y.test tokens 꼴 — 블록 첫 줄 정규식부터 다음 줄 머리 }까지) */
function tokens(head: RegExp): Record<string, string> {
  const m = head.exec(CSS);
  if (!m) throw new Error(`no block ${head}`);
  const body = CSS.slice(m.index + m[0].length, CSS.indexOf('\n}', m.index));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((t) => [t[1]!, t[2]!.trim()]));
}

// ───────────────────────── 실제 앱(가짜 WebGL2·가짜 그림 틀 — bfcache277 꼴) ─────────────────────────

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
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

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; getCamera(): CameraState; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  shortcutsClose: (() => void) | null;
  els: { themeBtn: HTMLButtonElement; busy: HTMLElement; notice: HTMLElement; dropCover: HTMLElement; measureFlash: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  closeMenu(): void;
  openShortcuts(): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
let a: Inner;
let root: HTMLElement;

/** 화면 꼴(body 자식·뿌리 자식의 태그·클래스·숨김 — 인쇄 앞뒤로 견준다) */
const screenShape = (): string[] =>
  [...document.body.children, ...root.children].map((e) => `${e.tagName}.${e.className}${(e as HTMLElement).hidden ? '[hidden]' : ''}`);
/** 화면의 큰 칸(브라우저 인쇄에서 찍혀야 하는 것) */
const pageParts = (): [string, Element | null][] => [
  ['앱 뿌리 #app', root],
  ['제목 막대', document.querySelector('.titlebar')],
  ['도구 막대', document.querySelector('.toolbar')],
  ['3D 보기 칸', document.querySelector('.stage')],
  ['3D 보기 캔버스', a.viewer?.canvas ?? null],
  ['상태 막대', document.querySelector('.statusbar')],
];

describe('278차: 브라우저 인쇄 견딤 — 실제 앱', () => {
  beforeAll(async () => {
    // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — 모두 맨 위 곁효과 없음)
    await (await import('../../src/app/panel')).loadPanelTabs();
    for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/exporter'), import('../../src/app/shortcuts')]) await m;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    vi.stubGlobal('matchMedia', (media: string) => ({
      media,
      matches: false,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => true,
    }));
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
    root = document.body.appendChild(document.createElement('div'));
    root.id = 'app';
    const app = new SkpViewerApp(root);
    app.mount();
    a = app as unknown as Inner;
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    await a.setDoc(sampleDoc());
    frame();
    await settle();
  });
  afterAll(() => {
    a?.measureTool?.dispose();
    a?.viewer?.dispose();
    document.body.innerHTML = '';
    history.replaceState(null, '', '/');
    for (const f of undo.splice(0).reverse()) f();
    vi.unstubAllGlobals();
    frames.clear();
  });

  it('(가)(나)(마) 브라우저 인쇄(앱 인쇄 쪽 없음): 화면의 큰 칸은 찍히고 떠 있는 덮개·메뉴·알림·상자는 빠지며, beforeprint·afterprint 뒤 화면이 그대로다', async () => {
    const bad: string[] = [];
    // (가) 큰 칸: 고치기 전에는 body > *:not(.print-sheet)가 앱 뿌리까지 숨겨 빈 쪽
    for (const [what, el] of pageParts()) {
      if (!el) bad.push(`(가) ${what} — 없음`);
      else if (!printed(el)) bad.push(`(가) ${what} — 인쇄에서 숨음(빈 쪽)`);
    }
    // (나) 한때 떠 있는 것: 실제 앱에서 띄우거나(메뉴·그림 저장 상자·바로 가기 안내) 앱이 보일 때처럼 숨김을 푼다(알림·여는 중 덮개·새 판 띠·끌기 덮개·측정 띠 알림), 언어 목록은 site-kit 꼴로
    const overlay = async (what: string, show: () => Promise<Element | null> | Element | null, hide: (el: Element) => void): Promise<void> => {
      const el = await show();
      if (!el) {
        bad.push(`(나) ${what} — 띄우지 못함`);
        return;
      }
      if (printed(el)) bad.push(`(나) ${what} — 인쇄에 섞임`);
      hide(el);
      await settle();
    };
    const unhide = (el: HTMLElement): HTMLElement => ((el.hidden = false), el);
    await overlay('도구 막대 메뉴(테마)', async () => (a.els.themeBtn.click(), await settle(), a.menu), () => a.closeMenu());
    await overlay('알림', () => unhide(a.els.notice), (el) => ((el as HTMLElement).hidden = true));
    await overlay('여는 중 덮개', () => unhide(a.els.busy), (el) => ((el as HTMLElement).hidden = true));
    await overlay('새 판 띠', () => unhide(document.querySelector<HTMLElement>('.update-bar')!), (el) => ((el as HTMLElement).hidden = true));
    await overlay('끌기 덮개', () => unhide(a.els.dropCover), (el) => ((el as HTMLElement).hidden = true));
    await overlay('측정 띠 알림', () => unhide(a.els.measureFlash), (el) => ((el as HTMLElement).hidden = true));
    await overlay(
      '그림 저장 상자',
      async () => {
        document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]')!.click();
        await until(() => !!document.querySelector('.export-dialog'), '그림 저장 상자가 열리기를');
        return document.querySelector('.export-dialog');
      },
      (el) => el.querySelector<HTMLButtonElement>('.ex-head .icon-btn')!.click(),
    );
    await overlay(
      '바로 가기 안내',
      async () => {
        a.openShortcuts();
        await until(() => !!document.querySelector('.sc-backdrop'), '바로 가기 안내가 열리기를');
        return document.querySelector('.sc-backdrop');
      },
      () => a.shortcutsClose?.(),
    );
    await overlay(
      '언어 목록(site-kit — 열린 꼴)',
      () => document.body.appendChild(Object.assign(document.createElement('div'), { className: 'language-list' })),
      (el) => el.remove(),
    );
    expect.soft([document.querySelector('.export-dialog'), document.querySelector('.sc-backdrop'), document.querySelector('.language-list'), a.menu], '(나) 띄운 것을 모두 닫음').toEqual([null, null, null, null]);

    // (마) 브라우저 인쇄 차례(앱 버튼 없이): 메뉴를 연 채 beforeprint → afterprint — 인쇄 쪽을 만들지 않고, 화면 꼴·열린 메뉴가 그대로, 잡히지 않은 오류 없음
    a.els.themeBtn.click();
    await settle();
    const before = screenShape();
    const menu = a.menu;
    window.dispatchEvent(new Event('beforeprint'));
    expect.soft(document.querySelectorAll('.print-sheet').length, '(마) beforeprint — 인쇄 쪽을 만들지 않음').toBe(0);
    if (menu && printed(menu)) bad.push('(나) 인쇄 중 열린 메뉴 — 인쇄에 섞임');
    window.dispatchEvent(new Event('afterprint'));
    await settle();
    expect.soft(screenShape(), '(마) afterprint 뒤 화면 꼴 그대로').toEqual(before);
    expect.soft(a.menu === menu && !!menu?.isConnected, '(마) 열린 메뉴 그대로').toBe(true);
    a.closeMenu();
    await settle();
    expect.soft(uncaught, '(마) 잡히지 않은 오류').toEqual([]);
    expect(bad, '어긴 것 목록').toEqual([]);
  });

  it('(다) 인쇄 매체의 색 토큰은 어두운 테마(기본 :root)에서도 밝은 테마 토큰과 같다 — 바탕을 찍지 않는 기본 인쇄에서 밝은 글이 흰 종이에 남지 않고, 바탕을 찍어도 글·바탕이 맞는다', () => {
    const dark = tokens(/^:root \{/m);
    const light = { ...dark, ...tokens(/^:root\[data-theme='light'\] \{/m) };
    // 인쇄 매체에서만 듣는 :root 규칙(어두운 :root보다 뒤 — 같은 구체성이라 덮는다. 밝은 테마는 구체성이 높아 그대로)
    const printRoot: Record<string, string> = {};
    for (const r of RULES) if (r.media.length && r.media.every(inPrint) && r.sels.includes(':root')) for (const t of r.body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) printRoot[t[1]!] = t[2]!.trim();
    const onPaper = { ...dark, ...printRoot };
    const differ = Object.keys(light).filter((k) => onPaper[k] !== light[k]).map((k) => `${k}: ${onPaper[k]} (밝은 테마 ${light[k]})`);
    expect.soft(Object.keys(light).length, '토큰을 읽음').toBeGreaterThan(20);
    // 인쇄 쪽 머리는 제 색(#333) 그대로
    const cap = RULES.find((r) => r.media.some((q) => q.trim() === 'print') && r.sels.includes('.print-cap'));
    expect.soft(cap?.body, '인쇄 쪽 머리 색').toMatch(/color:\s*#333;/);
    // 544차: 배경까지 찍을 때 인쇄 쪽의 빈자리는 앱 바탕색이 아니라 흰 종이(인쇄 쪽이 있을 때만 — 브라우저 인쇄는 화면 그대로)
    const paper = RULES.find((r) => r.media.some((q) => q.trim() === 'print') && r.sels.includes('body:has(> .print-sheet)'));
    expect.soft([paper?.sels, paper?.body.trim()], '인쇄 쪽 바탕').toEqual([['html:has(> body > .print-sheet)', 'body:has(> .print-sheet)'], 'background: #fff;']);
    expect(differ, '(다) 인쇄에서 밝은 테마와 다른 토큰').toEqual([]);
  });

  it('(마) 앱 인쇄 버튼 길: 인쇄 쪽이 있으면 쪽만 찍히고 afterprint에 걷힘 — afterprint가 오지 않는 휴대폰에서 60초 안에 다시 인쇄해도 쪽은 하나(새 그림)이고 60초 뒤 걷힘', async () => {
    const v = a.viewer!;
    v.toBlob = () => Promise.resolve(new Blob([new Uint8Array(8)], { type: 'image/png' }));
    const bitmap = Object.getOwnPropertyDescriptor(globalThis, 'createImageBitmap');
    Object.defineProperty(globalThis, 'createImageBitmap', { configurable: true, writable: true, value: async () => ({ width: 4, height: 3, close() {} }) });
    const toBlob = HTMLCanvasElement.prototype.toBlob;
    HTMLCanvasElement.prototype.toBlob = function (this: HTMLCanvasElement, cb: BlobCallback) {
      setTimeout(() => cb(new Blob([new Uint8Array(8)], { type: 'image/png' })), 0);
    } as typeof toBlob;
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const later = vi.spyOn(globalThis, 'setTimeout');
    const sheets = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('.print-sheet')];
    const srcOf = (s: HTMLElement | undefined): string => s?.querySelector('img')?.getAttribute('src') ?? '';
    /** 「그림 저장 → 인쇄」를 누르고 새 인쇄 쪽(앞 쪽들과 다른 그림)이 붙을 때까지 — 그림을 다 받으면 인쇄 창을 연다(img load → window.print) */
    const printViaApp = async (): Promise<HTMLElement> => {
      const old = new Set(sheets().map(srcOf));
      const calls = print.mock.calls.length;
      document.querySelector<HTMLButtonElement>('button.tbtn[aria-label="그림 저장"]')!.click();
      await until(() => !!document.querySelector('.export-dialog'), '그림 저장 상자가 열리기를');
      [...document.querySelectorAll<HTMLButtonElement>('.export-dialog .ex-acts button')].find((x) => (x.textContent ?? '').includes('인쇄'))!.click();
      await until(() => sheets().some((s) => !old.has(srcOf(s))), '새 인쇄 쪽을');
      const sheet = sheets().find((s) => !old.has(srcOf(s)))!;
      const img = sheet.querySelector('img')!;
      if (!img.complete) img.dispatchEvent(new Event('load'));
      expect.soft(print.mock.calls.length, '인쇄 창을 엶').toBe(calls + 1);
      await settle();
      return sheet;
    };
    const bad: string[] = [];
    try {
      const before = screenShape().filter((s) => !s.includes('print-sheet'));
      // ① 쪽이 있으면 쪽만 찍힘(앱 버튼 길 그대로) → afterprint(취소에도 옴)에 걷힘, 화면 꼴 그대로
      const first = await printViaApp();
      if (!printed(first)) bad.push('① 인쇄 쪽이 인쇄에서 숨음');
      for (const [what, el] of pageParts()) if (el && printed(el)) bad.push(`① ${what} — 인쇄 쪽과 함께 찍힘`);
      window.dispatchEvent(new Event('afterprint'));
      expect.soft(sheets().length, '① afterprint에 걷힘').toBe(0);
      expect.soft(screenShape(), '① 화면 꼴 그대로(상자는 인쇄 뒤 닫힘)').toEqual(before);
      // ② afterprint가 오지 않는 휴대폰: 60초 안에 다시 인쇄 — 쪽은 하나(새 그림), 찍히는 것도 새 쪽만
      const second = await printViaApp();
      const third = await printViaApp();
      const now = sheets();
      if (now.length !== 1) bad.push(`② 인쇄 쪽 ${now.length}개(앞 쪽이 남아 그림 ${now.length}장이 함께 찍힘)`);
      if (!now.includes(third)) bad.push('② 남은 쪽이 새 인쇄 쪽이 아님');
      if (!printed(third)) bad.push('② 새 인쇄 쪽이 인쇄에서 숨음');
      if (second.isConnected && printed(second)) bad.push('② 앞 인쇄 쪽도 찍힘');
      for (const [what, el] of pageParts()) if (el && printed(el)) bad.push(`② ${what} — 인쇄 쪽과 함께 찍힘`);
      // 60초 대체 거두기(진짜 시계 — 기다리지 않고 부르고 타이머는 끈다): 모두 걷히고 오류 없음
      for (const [i, c] of later.mock.calls.entries())
        if (c[1] === 60_000) {
          clearTimeout(later.mock.results[i]!.value as ReturnType<typeof setTimeout>);
          (c[0] as unknown as () => void)();
        }
      expect.soft(sheets().length, '② 60초 뒤 걷힘').toBe(0);
      await settle();
      expect.soft(screenShape(), '② 화면 꼴 그대로').toEqual(before);
      expect.soft(uncaught, '잡히지 않은 오류').toEqual([]);
    } finally {
      later.mockRestore();
      print.mockRestore();
      HTMLCanvasElement.prototype.toBlob = toBlob;
      if (bitmap) Object.defineProperty(globalThis, 'createImageBitmap', bitmap);
      else Reflect.deleteProperty(globalThis, 'createImageBitmap');
      delete (v as Record<string, unknown>).toBlob;
      for (const s of sheets()) s.remove();
    }
    expect(bad, '어긴 것 목록').toEqual([]);
  });
});
