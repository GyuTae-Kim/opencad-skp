// @vitest-environment jsdom
/**
 * 316차: 이름이 하는 일을 알려 주는지 감사(WCAG 2.4.6 제목과 이름표·4.1.2 이름·역할·값·1.3.1 제목·영역 구조 — NC 302차와 같은 주제).
 * 화면 낭독기·음성 제어 사용자는 단추·링크를 이름으로 찾고(로터 목록·「○○ 누르기」), 제목·영역으로 화면을 건너뛴다. 입력 칸 이름표(250차)·보이는 글과 이름 일치(244차)는 앞 차수 몫.
 * 실제 앱(가짜 WebGL2·가짜 그림 틀 — zoominput283 꼴)을 넓은 손가락 화면(1920×1080 — 도구 막대 글·측정·고른 것·카메라 띠·조이스틱이 모두 보이는 꼴)에 붙이고 번역층을 건 뒤,
 * 다섯 언어(ko → en → ja → zh-CN → de, 공용 언어 메뉴로)마다 화면 상태 열일곱(처음 화면과 최근 문서 — 같은 이름·다른 크기 두 줄, 패널 탭 넷과 나무 모두 펼침, 고른 것·분리해서 보기,
 * 줄자와 최근 측정 둘, 장면 재생 중, 걷기, 메뉴 넷, 단축키 창, 그림 저장 창, 알림 셋)을 차례로 만들어, 보이는(hidden·inert·aria-hidden·닫힌 details 밖) 누를 칸·제목·영역의
 * 접근 이름(aria-labelledby → aria-label → 이름표 → 자리 글 → 글 → title)과 설명(aria-describedby → aria-description → 이름이 아닌 title — 이름과 같으면 없음)을 셈해:
 * (가) 같은 이름·같은 설명인데 하는 일이 다른 칸(같은 명령의 두 길 — 도구 막대 ↔ 메뉴·장면 탭 ↔ 장면 카드·「모두 복사」·「기록 지우기」·「새로 고침」 — 과
 *     그 칸이 든 나무 줄 글까지 같은 파일 글 겹침(이름 없는 같은 정의 인스턴스 — 보는 사람에게도 같은 줄, 나무 차례가 가름)은 둠),
 * (나) 이름이 없거나 글자 없이 기호·아이콘 글자만이거나 클래스·파일 이름 꼴인 칸, 눌림·체크·펼침 상태를 가진 칸의 이름이 상태 따라 바뀜(「멈추기, 눌림」처럼 엇갈려 읽힘 — APG 토글),
 * (다) 제목 차례 뜀(h(n) 다음 h(n+2) 이상)·같은 수준 같은 글 제목·이름 없이 여럿이거나 같은 이름인 영역
 *     (모형 화면이 h1·h2 없이 패널 절 h3로 시작하는 것은 사용자 결정 거리로 고정 — 태그를 바꾸면 CSS·시험이 바뀌고 h3의 aria-level은 ARIA in HTML이 허용하지 않음, NC 302차 판단),
 * (라) 다른 언어 화면의 이름·설명·제목·영역 이름에 남은 한국어(예제 파일 글은 ASCII로 만들어 앱 글만 셈 — 설명이 가리키는 글이 사전 밖이면 여기서 걸린다, NC 302차),
 * (마) 상태가 바뀐 뒤 상태·이름이 따라감(패널 열기·닫기·숨긴 형상 보기·나무 펼치기·분리해서 보기·장면 재생·걷기)
 * 을 어긴 것 목록 전체로 낸다.
 * 고친 것(.runtime/r316/progress.md 표): (가) 최근 문서 ✕(같은 이름 두 줄)·패널 아래 띠 측정 줄 복사·받기 실패 알림의 다시 시도(알림 둘) — 설명(aria-describedby)이 그 줄·그 알림 글,
 * (나) 장면 재생 단추 이름은 「장면 재생」 하나 + 눌림, 패널 아래 띠 분리 단추는 보이는 글이 할 일을 따라가므로 눌림 속성을 뺀다.
 * 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 이 파일이 건 시계·가짜를 모두 되돌린다(공용 규칙 18·19번).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { sampleSkpBytes } from '../../src/app/sample';
import { installLocalization, uiText } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import { loadFail } from '../../src/app/panel';
import { tapeResult } from '../../src/app/measure';
import type { RecentEntry } from '../../src/app/recent';
import { fastClosest } from './fast-closest';

// 323차(CI 시간만 — 단언 그대로): 이 파일 동안 jsdom closest를 matches 오르기로·같은 DOM 판 동안 답을 기억(uilang238 꼴 memo). 다섯 언어마다 번역층이 글 마디마다,
// 이 파일의 칸 훑기가 칸마다 숨김 조상을 closest로 찾는다
fastClosest({ memo: true });

const CODES = ['ko', 'en', 'ja', 'zh-CN', 'de'] as const;
type Code = (typeof CODES)[number];
const HANGUL = /[가-힣]/;
/** 언어마다 만드는 화면 상태 수(pass) */
const STATES = 17;

// ───────────────────────── 넓은 손가락 화면(1920×1080, pointer: coarse — labelname244 꼴) ─────────────────────────

const XL = { w: 1920, h: 1080 };
function feature(f: string): boolean {
  const q = f.trim().match(/^\(\s*([\w-]+)\s*:\s*([^)]*?)\s*\)$/);
  if (!q) return ['screen', 'all'].includes(f.trim());
  const [, k, v] = q as unknown as [string, string, string];
  if (k === 'pointer') return v === 'coarse';
  if (k === 'max-width') return XL.w <= parseFloat(v);
  if (k === 'min-width') return XL.w >= parseFloat(v);
  if (k === 'max-height') return XL.h <= parseFloat(v);
  if (k === 'min-height') return XL.h >= parseFloat(v);
  return false;
}
const mediaMatch = (q: string): boolean => q.split(',').some((part) => part.split(/\s+and\s+/).every((f) => feature(f)));

// ───────────────────────── 가짜 그림 틀·기다림 ─────────────────────────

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
/** 다시 그리기·번역층을 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
/** 조건이 설 때까지(마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 접근 이름·설명(이 앱이 쓰는 갈래) ─────────────────────────

const one = (s: string): string => s.replace(/\s+/g, ' ').trim();
/** 보이는 글 마디(그림·aria-hidden·입력·숨은 요소는 뺌, 요소 사이는 빈칸 — 블록·격자 칸) */
const SKIP = 'svg, [aria-hidden="true"], input, textarea, select, script, style, [hidden]';
function seen(el: Element): string {
  let out = '';
  for (const n of el.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) out += n.nodeValue ?? '';
    else if (n instanceof Element && !n.matches(SKIP)) out += ` ${seen(n)} `;
  }
  return out;
}
const idText = (ids: string): string =>
  ids
    .split(/\s+/)
    .map((id) => {
      const t = document.getElementById(id);
      return t ? seen(t) : '';
    })
    .join(' ');
type Way = 'labelledby' | 'aria-label' | 'label' | 'placeholder' | 'content' | 'title';
const LABELABLE = 'input, textarea, select';
/** 글로 이름을 받지 않는 역할(이름은 aria-label·제목으로만) */
const NO_CONTENT = 'canvas, [role=separator], [role=application], [role=search], [role=group], [role=tree], [role=region], [role=dialog]';
function nameOf(el: Element): [string, Way] {
  const by = el.getAttribute('aria-labelledby');
  if (by) return [one(idText(by)), 'labelledby'];
  const al = one(el.getAttribute('aria-label') ?? '');
  if (al) return [al, 'aria-label'];
  if (el.matches(LABELABLE)) {
    const l = one([...((el as HTMLInputElement).labels ?? [])].map((x) => seen(x)).join(' '));
    if (l) return [l, 'label'];
    const ph = one(el.getAttribute('placeholder') ?? '');
    if (ph) return [ph, 'placeholder'];
  } else if (!el.matches(NO_CONTENT)) {
    const c = one(seen(el));
    if (c) return [c, 'content'];
  }
  return [one(el.getAttribute('title') ?? ''), 'title'];
}
/** 설명: aria-describedby → aria-description → 이름으로 쓰지 않은 title(이름과 같으면 없음 — 브라우저가 거듭 읽지 않는다) */
function descOf(el: Element, name: string, way: Way): string {
  const by = el.getAttribute('aria-describedby');
  const d = one(by ? idText(by) : (el.getAttribute('aria-description') ?? (way === 'title' ? '' : (el.getAttribute('title') ?? ''))));
  return d === name ? '' : d;
}
/** 접근성 트리에 보이는가: hidden·inert·aria-hidden 조상, 줄 안 display 없음, 닫힌 details의 몸(머리 summary 밖) */
function shown(el: Element): boolean {
  if (el.closest('[hidden], [inert], [aria-hidden="true"]')) return false;
  for (let e: Element | null = el; e; e = e.parentElement) {
    if ((e as HTMLElement).style?.display === 'none') return false;
    const d: HTMLElement | null = e.parentElement;
    if (d?.localName === 'details' && !d.hasAttribute('open') && !(e.localName === 'summary' && e === d.querySelector(':scope > summary'))) return false;
  }
  return true;
}

// ───────────────────────── 영역(landmarks182 HTML-AAM 판정 꼴) ─────────────────────────

const SCOPE = 'article, aside, main, nav, section, [role=article], [role=complementary], [role=main], [role=navigation], [role=region]';
const LANDMARKS = new Set(['banner', 'complementary', 'contentinfo', 'form', 'main', 'navigation', 'region', 'search']);
const markName = (el: Element): string => {
  const ids = el.getAttribute('aria-labelledby');
  return one(ids ? idText(ids) : (el.getAttribute('aria-label') ?? ''));
};
function roleOf(el: Element): string | null {
  const own = el.getAttribute('role')?.trim().split(/\s+/)[0];
  if (own) return own;
  const scoped = !el.parentElement?.closest(SCOPE);
  switch (el.localName) {
    case 'header':
      return scoped ? 'banner' : 'generic';
    case 'footer':
      return scoped ? 'contentinfo' : 'generic';
    case 'main':
      return 'main';
    case 'nav':
      return 'navigation';
    case 'search':
      return 'search';
    case 'aside':
      return !el.parentElement?.closest('article, aside, nav, section') || markName(el) ? 'complementary' : 'generic';
    case 'section':
      return markName(el) ? 'region' : 'generic';
    case 'form':
      return markName(el) ? 'form' : 'generic';
    default:
      return null;
  }
}
function landmark(el: Element): string | null {
  const role = roleOf(el);
  if (!role || !LANDMARKS.has(role)) return null;
  const name = markName(el);
  if ((role === 'region' || role === 'form') && !name) return null;
  return `${role}:${name}`;
}

// ───────────────────────── 화면 셈 ─────────────────────────

/** 누를 칸(역할을 품는 묶음·끌어 놓기 칸 — 이름은 안 칸 — 은 뺌) */
const CLICK = 'button, a[href], input:not([type=hidden]), textarea, select, summary, [role=tab], [role=treeitem], [role^=menuitem], [role=application], [tabindex]:not([tabindex="-1"])';
const NOT_CTL = '[role=region], [role=dialog], [role=group], [role=tabpanel], [role=tree], .dropzone';
/** 상태로 바뀌는 클래스(같은 칸 열쇠에서 뺌) */
const DYN = new Set(['on', 'sel', 'checked', 'open', 'dimmed']);
const sigOf = (el: Element): string => `${el.localName}${[...el.classList].filter((c) => !DYN.has(c)).map((c) => `.${c}`).join('')}`;
/** 눌림·체크·펼침 상태(없으면 null) */
function stateOf(el: Element): string | null {
  const parts = ['aria-pressed', 'aria-checked', 'aria-expanded'].map((k) => el.getAttribute(k));
  const box = el.matches('input[type=checkbox], input[type=radio]') ? String((el as HTMLInputElement).checked) : null;
  return parts.every((p) => p === null) && box === null ? null : `${parts.join('|')}|${box}`;
}
const ids = new WeakMap<Element, number>();
let idn = 0;
const idOf = (el: Element): number => {
  let n = ids.get(el);
  if (n === undefined) ids.set(el, (n = ++idn));
  return n;
};
/** 상태가 바뀌어도 같은 칸을 가리키는 열쇠: id·데이터 열쇠(그 칸·든 나무 줄), 문서에 하나뿐인 꼴, 아니면 그 마디(다시 그리면 새 열쇠 — 짝 없음) */
function keyOf(el: Element, count: Map<string, number>): string {
  const s = sigOf(el);
  if (el.id) return `#${el.id}`;
  const ds = (el as HTMLElement).dataset;
  const row = el.closest<HTMLElement>('[data-node]');
  const tag = ds.key ?? ds.sel ?? ds.tag ?? ds.folder ?? ds.outline ?? ds.page ?? ds.more ?? (row ? `n${row.dataset.node}` : undefined);
  if (tag !== undefined) return `${s}|${tag}`;
  if (count.get(s) === 1) return s;
  return `${s}@${idOf(el)}`;
}
/** 같은 명령의 두 길(원문 — 언어마다 앱 번역으로 견준다). 483차: 「OpenCAD 도구 목록(새 창)」·「GitHub 소스 코드(새 창)」 — 도구 막대 링크와 처음 화면 바닥 링크가 같은 주소를 같은 새 창으로 엶(G201 새 창 예고 이름) */
const SAME = ['모두 복사', '기록 지우기', '새로 고침', 'OpenCAD 도구 목록(새 창)', 'GitHub 소스 코드(새 창)'];
/** 하는 일 열쇠: 장면 탭 ↔ 장면 카드는 그 장면, 같은 명령 이름은 그 이름, 그 밖은 마디마다 다른 일 */
function actOf(el: Element, name: string, same: Set<string>): string {
  if (el.matches('.scene-tab[data-page]')) return `장면 ${(el as HTMLElement).dataset.page}`;
  if (el.matches('.scene-card')) return `장면 ${[...el.parentElement!.children].indexOf(el)}`;
  if (same.has(name)) return `같은 명령 ${name}`;
  return `@${idOf(el)}`;
}

interface Ctl {
  sig: string;
  name: string;
  desc: string;
  act: string;
  /** 든 나무 줄의 보이는 글(없으면 null) */
  row: string | null;
  key: string;
  st: string | null;
  menu: boolean;
  bar: boolean;
}
interface Head {
  level: number;
  text: string;
  panel: boolean;
  dialog: boolean;
}
interface Snap {
  lang: Code;
  state: string;
  ctls: Ctl[];
  heads: Head[];
  marks: string[];
}
const SNAPS: Snap[] = [];
/** (마) 어긴 것 */
const MA: string[] = [];
/** 만들지 못한 상태(시험 틀) */
const MISS: string[] = [];
const see = (what: string, ok: boolean): void => void (ok || MA.push(what));

function take(lang: Code, state: string): void {
  frame();
  const same = new Set(SAME.map((k) => uiText(k)));
  const all = [...document.querySelectorAll(CLICK)].filter((el) => !el.matches(NOT_CTL));
  const count = new Map<string, number>();
  for (const el of all) count.set(sigOf(el), (count.get(sigOf(el)) ?? 0) + 1);
  const ctls = all.filter(shown).map((el): Ctl => {
    const [name, way] = nameOf(el);
    const row = el.closest('[role=treeitem]');
    return {
      sig: sigOf(el),
      name,
      desc: descOf(el, name, way),
      act: actOf(el, name, same),
      row: row ? one(seen(row)) : null,
      key: keyOf(el, count),
      st: stateOf(el),
      menu: !!el.closest('[role=menu]'),
      bar: !!el.closest('.toolbar'),
    };
  });
  const heads = [...document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role=heading]')].filter(shown).map(
    (el): Head => ({
      level: el.getAttribute('role') === 'heading' ? Number(el.getAttribute('aria-level') ?? 2) : Number(el.localName[1]),
      text: one(seen(el)),
      // 346차: 측정 띠 기록 머리(role=heading 3단계)도 패널 절 h3과 같은 모형 화면 단계 — 측정 띠는 DOM에서 패널 앞이라 그 상태의 첫 제목
      // 498차: 패널은 aside가 아니라 이름 있는 section(region — APG complementary 최상위, landmarks338)
      panel: !!el.closest('section.panel, .measure-bar'),
      dialog: !!el.closest('[role=dialog]'),
    }),
  );
  const marks = [...document.querySelectorAll('header, footer, main, aside, nav, section, form, search, [role]')]
    .filter(shown)
    .map(landmark)
    .filter((m): m is string => !!m);
  SNAPS.push({ lang, state, ctls, heads, marks });
}

// ───────────────────────── 실제 앱 ─────────────────────────

interface Inner {
  doc: SkpDoc | null;
  viewer: ({ canvas: HTMLCanvasElement; dispose(): void } & Record<string, unknown>) | null;
  measureTool: { dispose(): void } | null;
  measureLog: unknown[];
  sliding: boolean;
  walking: boolean;
  menu: HTMLElement | null;
  exportDialog: { isOpen: boolean; close(): void } | null;
  shortcutsClose: (() => void) | null;
  panel: { el: HTMLElement; logOpen: boolean; show(d: SkpDoc | null): void; rerender(): void; refreshSelection(): void };
  recentList: HTMLElement;
  recentCard: HTMLElement;
  els: { viewBtn: HTMLButtonElement; panelBtn: HTMLButtonElement; walkBtn: HTMLButtonElement; measureLogBtn: HTMLButtonElement; updateBar: HTMLElement; sceneTabs: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  refreshChrome(): void;
  refreshStatus(): void;
  renderSceneTabs(): void;
  recentRow(e: RecentEntry, now: number): HTMLElement;
  select(sel: { kind: 'node'; index: number } | null): void;
  isolateSelection(): void;
  setExpanded(node: number, on: boolean): void;
  setShowHidden(on: boolean): void;
  setPanelOpen(on: boolean): void;
  setMeasureMode(m: 'tape' | 'protractor' | null): void;
  startSlideshow(): void;
  stopSlideshow(): void;
  setWalk(on: boolean): void;
  closeCamBar(): void;
  toggleViewMenu(btn: HTMLButtonElement): void;
  toggleMoreMenu(): void;
  toggleSectionMenu(): void;
  toggleThemeMenu(): void;
  closeMenu(): void;
  openShortcuts(): void;
  savePng(): void;
  loadFailed(name: string, retry: () => unknown, error: unknown): void;
  closeNotice(): void;
}

/** 예제 파일 글(이름·설명·태그·재질·장면)은 ASCII로(앱 글만 한국어 — (라) 셈), 같은 글은 같은 이름(같은 정의 인스턴스 겹침 그대로) */
const fileNames = new Map<string, string>();
const ascii = (s: string): string => {
  if (!HANGUL.test(s)) return s;
  let v = fileNames.get(s);
  if (v === undefined) fileNames.set(s, (v = `f${fileNames.size + 1}`));
  return v;
};
const BYTES = sampleSkpBytes(undefined, ascii);
const DOC_NAME = 'house.skp';
/** 앱 해석 워커처럼 부드러운·숨긴 형상 항목까지(extras — 패널 「보기」 절의 숨긴 형상 보기 체크) */
const sampleDoc = (): SkpDoc => createDoc(DOC_NAME, BYTES.length, { scene: skpToScene(BYTES, { name: DOC_NAME, outline: true, extras: true }), ms: 12 });
/** 줄자 결과 둘(1,000 mm·250 mm) */
const R1 = tapeResult([0, 0, 0], [1000, 0, 0]);
const R2 = tapeResult([0, 0, 0], [0, 250, 0]);
/** 브라우저가 조각을 받지 못한 꼴의 오류 */
const chunkError = (name: string): TypeError => new TypeError(`Failed to fetch dynamically imported module: http://x/assets/${name}-x.js`);

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let dispose: (() => void) | undefined;

/** 공용 언어 메뉴로 바꾼다(사전을 받은 뒤 번역층·앱 languagechange까지) */
async function choose(code: Code): Promise<void> {
  document.querySelector<HTMLButtonElement>(`.language-list [data-language="${code}"]`)!.click();
  await until(() => document.documentElement.lang === code, `${code} 화면`);
  await settle();
}

/** 한 언어의 화면 상태 열일곱(끝에 처음 꼴 — 문서 열림·태그·재질 탭 — 으로 돌아온다). (마)는 한국어에서만 */
async function pass(lang: Code): Promise<void> {
  const ko = lang === 'ko';
  const d = a.doc!;
  // 1. 처음 화면 + 최근 문서(같은 이름·다른 크기 두 줄 — 고쳐 저장한 파일)
  a.doc = null;
  a.refreshChrome();
  a.renderSceneTabs();
  const now = Date.now();
  a.recentList.replaceChildren(
    a.recentRow({ id: `${DOC_NAME}:100`, name: DOC_NAME, size: 100, time: now }, now),
    a.recentRow({ id: `${DOC_NAME}:2048`, name: DOC_NAME, size: 2048, time: now - 3_600_000 }, now),
  );
  a.recentCard.hidden = false;
  await settle();
  take(lang, '처음 화면·최근 문서(같은 이름 두 줄)');
  a.recentList.replaceChildren();
  a.recentCard.hidden = true;
  a.doc = d;
  a.refreshChrome();
  a.renderSceneTabs();
  // 2. 태그·재질 탭
  d.panelTab = 'tags';
  a.panel.show(d);
  await settle();
  take(lang, '모형 열림·태그·재질 탭');
  if (ko) {
    see(`패널 단추 눌림(${a.els.panelBtn.getAttribute('aria-pressed')}) = 열림`, a.els.panelBtn.getAttribute('aria-pressed') === 'true' && !a.panel.el.hidden);
    a.setPanelOpen(false);
    await settle();
    see(`패널을 닫으면 패널 단추 눌림 거짓(${a.els.panelBtn.getAttribute('aria-pressed')})`, a.els.panelBtn.getAttribute('aria-pressed') === 'false' && a.panel.el.hidden === true);
    a.setPanelOpen(true);
    await settle();
    see(`다시 열면 눌림 참(${a.els.panelBtn.getAttribute('aria-pressed')})`, a.els.panelBtn.getAttribute('aria-pressed') === 'true' && !a.panel.el.hidden);
    const box = (): HTMLInputElement | undefined => [...a.panel.el.querySelectorAll<HTMLInputElement>('input[type=checkbox]')].find((x) => x.getAttribute('aria-label') === '숨긴 형상 보기');
    see(`숨긴 형상 보기 체크(${box()?.checked}) = 끔`, box()?.checked === false && !d.showHidden);
    a.setShowHidden(true);
    await settle();
    see(`숨긴 형상 보기를 켜면 체크 참(${box()?.checked})`, box()?.checked === true);
    a.setShowHidden(false);
    await settle();
    see(`숨긴 형상 보기를 끄면 체크 거짓(${box()?.checked})`, box()?.checked === false);
  }
  // 3. 구성 탭(나무)
  d.panelTab = 'outline';
  a.panel.show(d);
  await settle();
  take(lang, '구성 탭(나무)');
  if (ko) {
    const n = Number(a.panel.el.querySelector('.trow .twisty')?.closest<HTMLElement>('[data-node]')?.dataset.node);
    const row = (): HTMLElement | null => a.panel.el.querySelector<HTMLElement>(`.trow[data-node="${n}"]`);
    const twisty = (): string => row()?.querySelector('.twisty')?.getAttribute('aria-label') ?? '';
    see(`펼치기 단추(${twisty()})·줄 펼침(${row()?.getAttribute('aria-expanded')}) = 접힘`, twisty().endsWith('펼치기') && row()?.getAttribute('aria-expanded') === 'false');
    a.setExpanded(n, true);
    await settle();
    see(`펼친 뒤 이름(${twisty()})·줄 펼침(${row()?.getAttribute('aria-expanded')})`, twisty().endsWith('접기') && row()?.getAttribute('aria-expanded') === 'true');
    a.setExpanded(n, false);
    await settle();
  }
  // 4. 나무 모두 펼침
  const t = d.tree!;
  for (let i = 0; i < t.count; i++) if (t.childCount[i]! > 0) d.expanded.add(i);
  a.panel.rerender();
  await settle();
  take(lang, '구성 탭·나무 모두 펼침');
  d.expanded.clear();
  a.panel.rerender();
  // 5. 선택 탭·고른 것 카드
  d.panelTab = 'entity';
  a.panel.show(d);
  a.select({ kind: 'node', index: 0 });
  const iso = (): HTMLButtonElement | null => a.panel.el.querySelector<HTMLButtonElement>('.pfoot [data-key="isolate"]');
  await until(() => !!iso(), '고른 것 아래 띠');
  await settle();
  take(lang, '선택 탭·고른 것 카드');
  // 6. 분리해서 보기
  const before = iso()?.textContent;
  a.isolateSelection();
  await settle();
  take(lang, '선택 탭·분리해서 보기 켬');
  if (ko) see(`분리 단추 이름이 할 일을 따라감(${before} → ${iso()?.textContent})`, before === '분리해서 보기' && iso()?.textContent === '분리 풀기');
  a.isolateSelection();
  await settle();
  if (ko) see(`분리를 풀면 다시 「분리해서 보기」(${iso()?.textContent})`, iso()?.textContent === '분리해서 보기');
  a.select(null);
  // 7. 정보 탭(장면 카드)
  d.panelTab = 'info';
  a.panel.show(d);
  await until(() => !!a.panel.el.querySelector('.scene-card'), '정보 탭 장면 카드');
  await settle();
  take(lang, '정보 탭(장면 카드)');
  // 8. 줄자·최근 측정 둘(측정 띠 기록 펼침·패널 아래 띠 기록 펼침)
  d.panelTab = 'tags';
  a.panel.show(d);
  a.setMeasureMode('tape');
  a.measureLog = [R1, R2];
  a.panel.logOpen = true;
  a.refreshStatus();
  a.panel.refreshSelection();
  await settle();
  a.els.measureLogBtn.click();
  await settle();
  if (a.els.measureLogBtn.getAttribute('aria-expanded') !== 'true') MISS.push(`${lang} 측정 띠 기록 펼침`);
  take(lang, '줄자·최근 측정 둘');
  a.els.measureLogBtn.click();
  a.setMeasureMode(null);
  a.measureLog = [];
  a.panel.logOpen = false;
  a.refreshStatus();
  a.panel.refreshSelection();
  await settle();
  // 9. 장면 재생 중
  const play = (): HTMLButtonElement | null => a.els.sceneTabs.querySelector<HTMLButtonElement>('.scene-play');
  a.startSlideshow();
  await settle();
  if (!a.sliding) MISS.push(`${lang} 장면 재생`);
  take(lang, '장면 재생 중');
  if (ko) see(`재생 중 눌림(${play()?.getAttribute('aria-pressed')})`, a.sliding && play()?.getAttribute('aria-pressed') === 'true');
  a.stopSlideshow();
  await settle();
  if (ko) see(`멈춘 뒤 눌림 거짓(${play()?.getAttribute('aria-pressed')})`, !a.sliding && play()?.getAttribute('aria-pressed') === 'false');
  // 10. 걷기(카메라 띠·조이스틱)
  a.setWalk(true);
  await settle();
  take(lang, '걷기(카메라 띠·조이스틱)');
  if (ko)
    see(
      `걷기 눌림(${a.els.walkBtn.getAttribute('aria-pressed')})·조이스틱 보임`,
      a.walking && a.els.walkBtn.getAttribute('aria-pressed') === 'true' && !document.querySelector('.walk-stick')?.hasAttribute('hidden'),
    );
  a.setWalk(false);
  await settle();
  if (ko) see(`걷기를 끈 뒤 눌림 거짓(${a.els.walkBtn.getAttribute('aria-pressed')})`, !a.walking && a.els.walkBtn.getAttribute('aria-pressed') === 'false');
  a.closeCamBar();
  await settle();
  // 11~14. 메뉴 넷
  const menus: [string, () => void][] = [
    ['표준 뷰 메뉴', () => a.toggleViewMenu(a.els.viewBtn)],
    ['보기 설정 메뉴', () => a.toggleMoreMenu()],
    ['단면 메뉴', () => a.toggleSectionMenu()],
    ['앱 설정 메뉴', () => a.toggleThemeMenu()],
  ];
  for (const [label, open] of menus) {
    open();
    await settle();
    if (!a.menu) MISS.push(`${lang} ${label}`);
    take(lang, label);
    a.closeMenu();
    await settle();
  }
  // 15. 단축키 창(모달 — 뒤는 inert)
  a.openShortcuts();
  await until(() => !!document.querySelector('.sc-box'), '단축키 창');
  await settle();
  take(lang, '단축키 창');
  a.shortcutsClose?.();
  await settle();
  // 16. 그림 저장 창(비모달)
  a.savePng();
  await until(() => !!a.exportDialog?.isOpen, '그림 저장 창');
  await settle();
  take(lang, '그림 저장 창');
  a.exportDialog!.close();
  await settle();
  // 17. 알림 셋: 받기 실패 알림 상자(다시 시도) + 패널 탭 몸통 받기 실패(다시 시도) + 새 판 띠
  const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
  a.loadFailed('키보드 바로 가기', () => undefined, chunkError('shortcuts'));
  quiet.mockRestore();
  const body = a.panel.el.querySelector<HTMLElement>('[role=tabpanel]')!;
  body.replaceChildren(...loadFail(body, () => {}));
  a.els.updateBar.hidden = false;
  await settle();
  take(lang, '알림 셋(받기 실패 둘·새 판 띠)');
  a.closeNotice();
  a.els.updateBar.hidden = true;
  a.panel.rerender();
  await settle();
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — zoominput283이 미리 받는 것과 같은 모듈, 맨 위 곁효과 없음)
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
    matches: mediaMatch(media),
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
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await a.setDoc(sampleDoc());
  frame();
  await settle();
  for (const lang of CODES) {
    if (lang !== 'ko') await choose(lang);
    await pass(lang);
  }
}, 120_000);

afterAll(() => {
  a?.shortcutsClose?.();
  a?.exportDialog?.close();
  a?.closeMenu();
  dispose?.();
  dispose = undefined;
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  frames.clear();
  for (const s of spies.splice(0)) {
    for (const r of s.mock.results)
      if (r.type === 'return') {
        clearTimeout(r.value as ReturnType<typeof setTimeout>);
        clearInterval(r.value as ReturnType<typeof setInterval>);
      }
    s.mockRestore();
  }
});

const total = (): string => `본 칸 ${SNAPS.reduce((n, s) => n + s.ctls.length, 0)}·제목 ${SNAPS.reduce((n, s) => n + s.heads.length, 0)}·영역 ${SNAPS.reduce((n, s) => n + s.marks.length, 0)} — 상태 ${STATES} × 언어 ${CODES.length}`;
/** 어긴 것 목록: 언어마다 같은 자리의 어김은 한 줄(처음 본 언어의 글 + 언어들) — 목록 전체를 짧게 낸다 */
function merged(): { add(key: string, lang: Code, line: string): void; list(): string[] } {
  const m = new Map<string, { line: string; langs: Code[] }>();
  return {
    add: (key, lang, line) => {
      const v = m.get(key);
      if (!v) m.set(key, { line, langs: [lang] });
      else if (!v.langs.includes(lang)) v.langs.push(lang);
    },
    list: () => [...m.values()].map((v) => `${v.line} [${v.langs.join('·')}]`),
  };
}

describe('316차: 이름이 하는 일을 알려 준다(WCAG 2.4.6·4.1.2·1.3.1 — 실제 앱 다섯 언어 화면 상태 열일곱)', () => {
  it('시험 틀: 언어마다 상태 열일곱을 모두 그렸고(메뉴·재생·띠 기록이 열림), 잡히지 않은 예외·처리하지 않은 거절이 없다', () => {
    expect(SNAPS.length).toBe(STATES * CODES.length);
    // 단축키 창은 모달(뒤 inert) — 보이는 누를 칸은 닫기 하나(본문은 영역이라 칸 셈 밖)
    expect(SNAPS.filter((s) => s.ctls.length < (s.state === '단축키 창' ? 1 : 10)).map((s) => `${s.lang} ${s.state}: ${s.ctls.length}`)).toEqual([]);
    expect(MISS).toEqual([]);
    expect([frameErrors, uncaught]).toEqual([[], []]);
  });

  it('(가) 같은 화면에 같은 이름·같은 설명인데 하는 일이 다른 단추·링크·칸이 없다(같은 명령의 두 길·같은 파일 글 나무 줄은 둠)', () => {
    const bad = merged();
    for (const s of SNAPS) {
      const groups = new Map<string, Ctl[]>();
      for (const c of s.ctls) {
        const k = JSON.stringify([c.name, c.desc]);
        groups.set(k, [...(groups.get(k) ?? []), c]);
      }
      for (const [k, g] of groups) {
        if (new Set(g.map((c) => c.act)).size < 2) continue;
        // 그 칸이 든 나무 줄 글까지 같다: 이름 없는 같은 정의 인스턴스(파일 글) — 보는 사람에게도 같은 줄, 나무 차례·단계가 가른다
        if (g.every((c) => c.row !== null) && new Set(g.map((c) => c.row)).size === 1) continue;
        // 같은 명령의 도구 막대 ↔ 메뉴 두 길
        if (g.length === 2 && g.some((c) => c.menu) && g.some((c) => c.bar)) continue;
        const [name, desc] = JSON.parse(k) as [string, string];
        bad.add(`${s.state}|${g.map((c) => c.sig).join(', ')}`, s.lang, `${s.state}: 「${name}」${desc ? `(설명 「${desc}」)` : '(설명 없음)'} ${g.length}개 — ${g.map((c) => c.sig).join(', ')}`);
      }
    }
    expect(bad.list(), `어긴 것(${total()})`).toEqual([]);
  });

  it('(나) 이름이 없거나 기호·아이콘 글자·클래스·파일 이름 꼴만인 칸이 없고, 눌림·체크·펼침 상태 칸의 이름은 상태가 바뀌어도 같다(상태는 속성이 말한다)', () => {
    const bad = merged();
    for (const s of SNAPS)
      for (const c of s.ctls) {
        if (!/\p{L}/u.test(c.name)) bad.add(`${s.state}|${c.sig}|0`, s.lang, `${s.state} ${c.sig}: 이름 「${c.name}」 — 글자 없음`);
        else if (/^[a-z]+(?:[-_][a-z0-9]+)+$/.test(c.name) || /^\S+\.(?:png|jpe?g|svg|js|css)$/i.test(c.name)) bad.add(`${s.state}|${c.sig}|1`, s.lang, `${s.state} ${c.sig}: 이름 「${c.name}」 — 클래스·파일 이름 꼴`);
      }
    for (const lang of CODES) {
      const obs = new Map<string, { st: string | null; name: string; state: string }[]>();
      for (const s of SNAPS.filter((x) => x.lang === lang)) for (const c of s.ctls) obs.set(c.key, [...(obs.get(c.key) ?? []), { st: c.st, name: c.name, state: s.state }]);
      for (const [key, list] of obs) {
        if (list.every((o) => o.st === null)) continue;
        if (new Set(list.map((o) => o.name)).size > 1 && new Set(list.map((o) => o.st)).size > 1)
          bad.add(key.replace(/@\d+$/, ''), lang, `${key}: 상태에 따라 이름이 바뀜 — ${[...new Map(list.map((o) => [`${o.st}␞${o.name}`, o])).values()].map((o) => `「${o.name}」(${o.st ?? '상태 속성 없음'})`).join(' / ')}`);
      }
    }
    expect(bad.list(), `어긴 것(${total()})`).toEqual([]);
  });

  it('(다) 제목 차례가 뛰지 않고 같은 수준 같은 글 제목이 없으며, 영역은 종류마다 이름이 다르다 — 모형 화면이 패널 절 h3로 시작하는 것만 사용자 결정 거리', () => {
    const bad = merged();
    const panelStart = new Set<string>();
    for (const s of SNAPS) {
      s.heads.forEach((h, i) => {
        const p = s.heads[i - 1];
        if (p && h.level > p.level + 1) bad.add(`${s.state}|뜀|${i}`, s.lang, `${s.state}: 제목 차례 뜀 h${p.level} 「${p.text}」 → h${h.level} 「${h.text}」`);
      });
      const first = s.heads[0];
      // 모달 창(뒤 inert) 안 첫 제목은 창의 제목(수준은 창 몫)
      if (first && first.level > 1 && !first.dialog) {
        if (first.panel && first.level === 3) panelStart.add(s.state);
        else bad.add(`${s.state}|첫`, s.lang, `${s.state}: 첫 제목이 h${first.level} 「${first.text}」(h1 없음)`);
      }
      const level = new Map<string, number>();
      for (const h of s.heads) level.set(`h${h.level} 「${h.text}」`, (level.get(`h${h.level} 「${h.text}」`) ?? 0) + 1);
      for (const [k, n] of level) if (n > 1) bad.add(`${s.state}|같은 제목|${k.slice(0, 2)}`, s.lang, `${s.state}: 같은 수준 같은 글 제목 ${k} ${n}개`);
      const byRole = new Map<string, string[]>();
      for (const m of s.marks) {
        const [role, ...rest] = m.split(':');
        byRole.set(role!, [...(byRole.get(role!) ?? []), rest.join(':')]);
      }
      for (const [role, names] of byRole)
        if (names.length > 1 && (names.some((n) => !n) || new Set(names).size < names.length))
          bad.add(`${s.state}|영역|${role}`, s.lang, `${s.state}: 영역 ${role} ${names.length}개 — ${names.map((n) => `「${n}」`).join(', ')}`);
    }
    expect(bad.list(), `어긴 것(${total()})`).toEqual([]);
    // 사용자 결정 거리(둠): 처음 화면이 숨은 모형 화면은 h1·h2 없이 패널 절 h3(346차부터 측정 띠 기록 머리 h3도)로 시작 — 상태가 있다는 것만 고정(늘거나 다른 꼴이면 위에서 걸린다)
    expect(panelStart.size, [...panelStart].join(', ')).toBeGreaterThan(0);
    expect(panelStart.has('처음 화면·최근 문서(같은 이름 두 줄)')).toBe(false);
  });

  it('(라) 다른 언어 화면의 이름·설명·제목·영역 이름에 한국어가 남지 않는다(예제 파일 글은 ASCII — 앱 글만)', () => {
    const bad = merged();
    for (const s of SNAPS) {
      if (s.lang === 'ko') continue;
      // 같은 칸은 상태마다 거듭 걸리므로 칸 꼴·글로 한 줄(처음 본 상태)
      for (const c of s.ctls) if (HANGUL.test(c.name) || HANGUL.test(c.desc)) bad.add(`${c.sig}|${c.name}|${c.desc}`, s.lang, `${s.state} ${c.sig}: 「${c.name}」${c.desc ? ` / 설명 「${c.desc}」` : ''}`);
      for (const h of s.heads) if (HANGUL.test(h.text)) bad.add(`제목|${h.text}`, s.lang, `${s.state} 제목 h${h.level}: 「${h.text}」`);
      for (const m of s.marks) if (HANGUL.test(m)) bad.add(`영역|${m}`, s.lang, `${s.state} 영역 ${m}`);
    }
    expect(bad.list(), '어긴 것').toEqual([]);
  });

  it('(마) 상태가 바뀌면 상태 속성·이름이 따라간다(패널 열기·닫기·숨긴 형상 보기·나무 펼치기·분리해서 보기·장면 재생·걷기 — 한국어 화면)', () => {
    expect(MA, `어긴 것 ${MA.length}:\n${MA.join('\n')}`).toEqual([]);
  });
});
