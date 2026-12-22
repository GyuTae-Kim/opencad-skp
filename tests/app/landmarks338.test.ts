// @vitest-environment jsdom
/**
 * 338차 (A): 랜드마크 감사(WCAG 1.3.1·2.4.1 랜드마크 길 — 어기면 고침 · 1.3.6(AAA) 영역 뜻 — 판단 거리, NC 324차와 같은 주제).
 * 화면 낭독기 사용자는 랜드마크 목록(VoiceOver 로터·NVDA D 키)으로 영역을 건너다닌다 — 영역이 랜드마크로 갈리지 않거나 이름 없는 같은 역할이 여럿이면 고를 수 없다.
 * (가) 상태마다 랜드마크 목록(TABLE — HTML-AAM 암묵 역할 포함: 구획 밖 header·footer = banner·contentinfo, body·main 범위 aside = complementary,
 *     이름 있는 section만 region, aria-owns로 품은 칸은 주인 안)과 영역 자리(AREAS — 제목 막대·도구 막대·장면 탭·3D 보기·띠·창이 어느 랜드마크 안인지)
 * (나) 규칙: 모달 밖 main 하나 · banner·contentinfo는 최상위에서 하나까지 · 같은 역할이 둘 넘으면 이름으로 구별 · 모달이 열리면 뒤는 inert라 main 0, 랜드마크는 창 안
 * (다) 보이는 내용(건너뛰기 링크 빼고)이 랜드마크·대화 상자 밖이면 어김 — body에 붙는 팝업 메뉴·끌어 놓기 덮개는 판단 거리(JUDGE)
 * (라) site-kit 언어 단추는 배너 안(방문 통계 상자는 게시 호스트만 — 이름 있는 aside라 표에만) · (마) 다섯 언어 — 이름이 사전 넷에 있고 영어로 바꾸면 따라옴
 * 고친 것 0(시험만 — 182차가 도구 막대를 aria-owns로 배너 안에 넣었다). 판정 표: .runtime/r338/landmarks-table.md.
 * 스스로 확인: 어김을 만든 작은 DOM(banner 둘·이름 없는 nav 둘·밖 글·inert 아닌 모달 뒤)에서 이 판정이 그것을 잡는지 먼저 본다.
 * 실제 앱(location334 꼴 — 가짜 WebGL2·matchMedia·그림 틀). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';
import { fastClosest } from './fast-closest';

// 367차(시간만 — 시험·단언 그대로): 이 파일 동안만 jsdom closest를 matches 오르기로 하고 같은 DOM 판 동안 답을 기억한다(다섯 언어로 바꿀 때 번역층이
// 글 마디마다 부르는 closest의 선택자 다시 풀기 — 275·276·279차 uilang 꼴, tests/app/fast-closest.ts)
fastClosest({ memo: true });

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── 랜드마크 판정(HTML-AAM·WAI-ARIA — 이 앱과 site-kit이 쓰는 요소만) ─────────────────────────

/** header·footer를 banner·contentinfo가 아니게 하는 범위(HTML-AAM — 구획 요소·main 안) */
const SCOPE = 'article, aside, main, nav, section, [role=article], [role=complementary], [role=main], [role=navigation], [role=region]';
const LANDMARKS = ['banner', 'complementary', 'contentinfo', 'form', 'main', 'navigation', 'region', 'search'];

/** 접근 이름(aria-labelledby → aria-label — 랜드마크·창이 쓰는 것만) */
function nameOf(el: Element): string {
  const ids = el.getAttribute('aria-labelledby');
  if (ids) return ids.split(/\s+/).map((id) => el.ownerDocument.getElementById(id)?.textContent ?? '').join(' ').replace(/\s+/g, ' ').trim();
  return (el.getAttribute('aria-label') ?? '').trim();
}
/** 역할: 쓴 role이 먼저, 없으면 요소 이름의 암묵 역할(랜드마크·창에 드는 것만 — 나머지 null) */
function roleOf(el: Element): string | null {
  const own = el.getAttribute('role')?.trim().split(/\s+/)[0];
  if (own) return own;
  const top = !el.parentElement?.closest(SCOPE);
  switch (el.localName) {
    case 'header':
      return top ? 'banner' : null;
    case 'footer':
      return top ? 'contentinfo' : null;
    case 'main':
      return 'main';
    case 'nav':
      return 'navigation';
    case 'search':
      return 'search';
    case 'aside':
      return !el.parentElement?.closest('article, aside, nav, section') || nameOf(el) ? 'complementary' : null;
    case 'section':
      return nameOf(el) ? 'region' : null;
    case 'form':
      return nameOf(el) ? 'form' : null;
    case 'dialog':
      return 'dialog';
    default:
      return null;
  }
}
const isMark = (el: Element): boolean => {
  const r = roleOf(el);
  return !!r && LANDMARKS.includes(r) && ((r !== 'region' && r !== 'form') || !!nameOf(el));
};
const isDialog = (el: Element): boolean => roleOf(el) === 'dialog' || roleOf(el) === 'alertdialog';
const label = (el: Element): string => {
  const n = nameOf(el);
  return n ? `${roleOf(el)}:${n}` : roleOf(el)!;
};
/** 접근성 트리에 드는지(숨김·inert·aria-hidden 조상 없음) */
const exposed = (el: Element): boolean => !el.closest('[hidden], [inert], [aria-hidden="true"]');
/** aria-owns로 품은 요소 → 주인(판정마다 한 번 모은다 — 칸마다 문서를 다시 훑지 않게) */
let owners = new Map<Element, Element>();
function indexOwners(doc: Document): void {
  owners = new Map();
  for (const o of doc.querySelectorAll('[aria-owns]'))
    for (const id of (o.getAttribute('aria-owns') ?? '').split(/\s+/).filter(Boolean)) {
      const t = doc.getElementById(id);
      if (t) owners.set(t, o);
    }
}
/** 접근성 트리의 부모(aria-owns로 품은 요소는 그 주인 — WAI-ARIA aria-owns) */
const a11yParent = (el: Element): Element | null => owners.get(el) ?? el.parentElement;
/** 이 요소를 품은 랜드마크·대화 상자(바깥부터) */
function holders(el: Element): Element[] {
  const out: Element[] = [];
  for (let e = a11yParent(el); e; e = a11yParent(e)) if (isMark(e) || isDialog(e)) out.unshift(e);
  return out;
}
/** 접근성 트리 차례로 훑은 요소(DOM 자식 가운데 이 요소가 부모인 것 → 품은 요소) */
function a11yWalk(el: Element, out: Element[] = []): Element[] {
  out.push(el);
  const owned = (el.getAttribute('aria-owns') ?? '').split(/\s+/).filter(Boolean).map((id) => el.ownerDocument.getElementById(id));
  for (const c of [...[...el.children].filter((x) => a11yParent(x) === el), ...owned]) if (c) a11yWalk(c, out);
  return out;
}
const FOCUS = 'button, a[href], input, select, textarea, canvas, [tabindex]';
/** 보이는 내용: 숨김 조상이 없는 글 마디의 부모와 초점 받는 칸 */
function visibleContent(root: Element): Element[] {
  const out = new Set<Element>();
  const walk = root.ownerDocument.createTreeWalker(root, 0x1 | 0x4);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.nodeType === 1 ? (n as Element) : n.parentElement;
    if (!el || !exposed(el) || el.closest('script, style, noscript')) continue;
    if (n.nodeType === 1 ? el.matches(FOCUS) : !!n.textContent?.trim()) out.add(el);
  }
  return [...out];
}
const brief = (el: Element): string => `${el.localName} 「${(el.textContent?.trim() || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').slice(0, 24)}」`;

interface Audit {
  /** 랜드마크(품은 랜드마크·창 > … > 이것), 접근성 트리 차례 */
  marks: string[];
  /** (나) 규칙 어김 */
  bad: string[];
  /** (다) 랜드마크·창 밖 보이는 내용 */
  outside: Element[];
}
/** body 아래 랜드마크 목록과 (나)·(다) 판정 */
function audit(body: HTMLElement, state: string): Audit {
  indexOwners(body.ownerDocument);
  const tree = a11yWalk(body).filter((e) => e !== body && exposed(e));
  const marks = tree.filter(isMark);
  const bad: string[] = [];
  const of = (r: string): Element[] => marks.filter((e) => roleOf(e) === r);
  const modal = tree.filter((e) => isDialog(e) && e.getAttribute('aria-modal') === 'true');
  if (modal.length) {
    if (of('main').length) bad.push(`${state}: 모달이 열렸는데 main ${of('main').length}(뒤가 inert가 아님)`);
    for (const e of marks) if (!holders(e).some((x) => modal.includes(x))) bad.push(`${state}: 모달 밖 랜드마크 ${label(e)}`);
  } else if (of('main').length !== 1) bad.push(`${state}: main ${of('main').length}(하나여야)`);
  for (const r of ['banner', 'contentinfo']) {
    if (of(r).length > 1) bad.push(`${state}: ${r} ${of(r).length}(하나까지)`);
    for (const e of of(r)) if (holders(e).some(isMark)) bad.push(`${state}: ${r}가 최상위가 아님(${holders(e).map(label).join(' > ')})`);
  }
  // 498차(WAI-ARIA APG Landmark Regions — 「complementary landmarks should be top level landmarks (e.g. not contained within any other landmarks)」):
  // complementary도 다른 랜드마크 안에 두지 않는다(338차는 main 안 complementary 「모형 패널」을 판단 거리로 두었다 — 498차가 이름 있는 section(region)으로 고침)
  for (const e of of('complementary')) if (holders(e).some(isMark)) bad.push(`${state}: complementary가 최상위가 아님(${holders(e).map(label).join(' > ')})`);
  for (const r of LANDMARKS) {
    const names = of(r).map(nameOf);
    if (names.length < 2) continue;
    if (names.some((n) => !n)) bad.push(`${state}: ${r} ${names.length} 가운데 이름 없음 ${names.filter((n) => !n).length}`);
    else if (new Set(names).size !== names.length) bad.push(`${state}: ${r} 이름 겹침 ${names.join(' · ')}`);
  }
  const outside = visibleContent(body).filter((el) => !el.closest('.skip-link') && !isMark(el) && !isDialog(el) && !holders(el).length);
  return { marks: marks.map((e) => [...holders(e), e].map(label).join(' > ')), bad, outside };
}
/** 그 칸을 품은 가장 가까운 랜드마크·창(그 칸이 랜드마크면 자신 — 창이면 창을 품은 것), 없으면 「밖」 */
function where(el: Element | null): string {
  if (!el) return '없음';
  indexOwners(el.ownerDocument);
  const h = [...holders(el), ...(isMark(el) ? [el] : [])];
  return h.length ? label(h[h.length - 1]!) : '밖';
}

describe('338차 스스로 확인 — 어김을 만든 작은 DOM에서 (나)·(다) 판정이 잡는다', () => {
  it('banner 둘·이름 없는 nav 둘·밖 글 · inert 아닌 모달 뒤 main · 고친 꼴은 0 · 구획 안 header는 banner 아님', () => {
    const d = document.implementation.createHTMLDocument('작은 DOM');
    d.body.innerHTML = '<header>머리 하나</header><header>머리 둘</header><nav><a href="#a">가</a></nav><nav><a href="#b">나</a></nav><main><p>본문</p></main><p>밖 글</p>';
    const r = audit(d.body, '작은 DOM');
    expect(r.marks).toEqual(['banner', 'banner', 'navigation', 'navigation', 'main']);
    expect(r.bad).toEqual(['작은 DOM: banner 2(하나까지)', '작은 DOM: banner 2 가운데 이름 없음 2', '작은 DOM: navigation 2 가운데 이름 없음 2']);
    expect(r.outside.map(brief)).toEqual(['p 「밖 글」']);
    d.body.innerHTML = '<main><p>본문</p></main><div role="dialog" aria-modal="true" aria-label="창"><section aria-label="창 본문"><p>창 글</p></section></div>';
    expect(audit(d.body, '모달').bad).toEqual(['모달: 모달이 열렸는데 main 1(뒤가 inert가 아님)', '모달: 모달 밖 랜드마크 main']);
    d.body.firstElementChild!.setAttribute('inert', '');
    expect(audit(d.body, '모달')).toEqual({ marks: ['dialog:창 > region:창 본문'], bad: [], outside: [] });
    d.body.innerHTML =
      '<header>머리</header><nav aria-label="쪽 차례"><a href="#a">가</a></nav><nav aria-label="언어"><a href="#b">나</a></nav><main><section aria-label="절"><header>절 머리</header></section><p>밖 글</p></main><footer>꼬리</footer>';
    expect(audit(d.body, '고친 꼴')).toEqual({ marks: ['banner', 'navigation:쪽 차례', 'navigation:언어', 'main', 'main > region:절', 'contentinfo'], bad: [], outside: [] });
  });
});

// ───────────────────────── 실제 앱 틀(location334 꼴) ─────────────────────────

interface Scr {
  w: number;
  h: number;
  coarse: boolean;
}
const WIDE: Scr = { w: 1280, h: 800, coarse: false };
const PORTRAIT: Scr = { w: 390, h: 844, coarse: true };
const scr: Scr = { ...WIDE };
function feature(f: string): boolean {
  const w = /^\(max-width:\s*([\d.]+)px\)$/.exec(f);
  if (w) return scr.w <= Number(w[1]);
  const h = /^\(max-height:\s*([\d.]+)px\)$/.exec(f);
  if (h) return scr.h <= Number(h[1]);
  if (f === '(pointer: coarse)') return scr.coarse;
  return false;
}
const evalQuery = (q: string): boolean => q.split(',').some((alt) => alt.trim().split(/\s+and\s+/).every((f) => feature(f.trim())));
type MqlListener = (e: { matches: boolean; media: string }) => void;
const mqls: FakeMql[] = [];
/** matchMedia 흉내: matches는 그때 잰다, change는 맞음이 바뀐 질의에만 */
class FakeMql {
  onchange: MqlListener | null = null;
  private readonly fns = new Set<MqlListener>();
  private last: boolean;
  constructor(readonly media: string) {
    this.last = evalQuery(media);
    mqls.push(this);
  }
  get matches(): boolean {
    return evalQuery(this.media);
  }
  addEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.add(f);
  }
  removeEventListener(t: string, f: MqlListener): void {
    if (t === 'change') this.fns.delete(f);
  }
  addListener(f: MqlListener): void {
    this.fns.add(f);
  }
  removeListener(f: MqlListener): void {
    this.fns.delete(f);
  }
  dispatchEvent(): boolean {
    return true;
  }
  update(): void {
    const m = this.matches;
    if (m === this.last) return;
    this.last = m;
    const e = { matches: m, media: this.media };
    for (const f of [...this.fns]) f(e);
    this.onchange?.(e);
  }
}
function setScreen(next: Scr): void {
  const resized = next.w !== scr.w || next.h !== scr.h;
  Object.assign(scr, next);
  if (resized) window.dispatchEvent(new Event('resize'));
  for (const m of [...mqls]) m.update();
}

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
function frame(): void {
  const due = [...frames.values()];
  frames.clear();
  const t = performance.now();
  for (const cb of due) cb(t);
}
/** DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(공용 규칙 13번) */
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
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      frame();
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

interface Inner {
  doc: SkpDoc | null;
  viewer: { canvas: HTMLCanvasElement; dispose(): void } | null;
  measureTool: { active: boolean; dispose(): void } | null;
  menu: HTMLElement | null;
  recentCard: HTMLElement;
  shortcutsClose: (() => void) | null;
  els: { viewBtn: HTMLButtonElement; camBar: HTMLElement; updateBar: HTMLElement };
  panel: { el: HTMLElement; show(d: SkpDoc | null): void };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  toggleMeasure(on?: boolean): void;
  setMeasureMode(m: null): void;
  openCamBar(): void;
  closeCamBar(): void;
  setWalk(on: boolean): void;
  savePng(): void;
  openShortcuts(): void;
  closeMenu(): void;
  offerUpdate(apply: () => void): void;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);

/** (가) 랜드마크 이름 원문(사전 넷에 있어야 — (마)) */
const PANEL_NAME = '모형 패널';
const SEARCH_NAME = '그룹·컴포넌트 찾기(이름·정의·태그·재질·속성)';
const NAMES = [PANEL_NAME, SEARCH_NAME, '최근 문서', '키보드 바로 가기', '그림 저장', '보기 도구'];
const BASE = ['banner', 'main', 'contentinfo'];
/** 498차: 패널은 main 안 이름 있는 region(전에는 complementary — APG 「top level」과 어긋남, 위 audit 규칙) */
const panelMarks = (panel: string, search?: string): string[] => [
  'banner',
  'main',
  `main > region:${panel}`,
  ...(search ? [`main > region:${panel} > search:${search}`] : []),
  'contentinfo',
];
/** (가) 상태별 랜드마크 표(접근성 트리 차례) — 바뀌면 .runtime 판정 표와 함께 고친다 */
const TABLE: [state: string, marks: string[]][] = [
  ['시작 화면', BASE],
  ['시작 화면 · 최근 문서 카드', ['banner', 'main', 'main > region:최근 문서', 'contentinfo']],
  ['모형 연 화면 · 장면 탭 줄', BASE],
  ['패널 · 태그·재질 탭', panelMarks(PANEL_NAME)],
  ['패널 · 구성 탭', panelMarks(PANEL_NAME, SEARCH_NAME)],
  ['패널 · 선택 탭', panelMarks(PANEL_NAME)],
  ['패널 · 정보 탭', panelMarks(PANEL_NAME)],
  ['측정 띠 · 측정값 칸', BASE],
  ['카메라 띠', BASE],
  ['그림 저장 창(모달 아님)', BASE],
  ['보기 메뉴 열림', BASE],
  ['단축키 창(모달)', ['dialog:키보드 바로 가기 > region:키보드 바로 가기']],
  ['새 판 띠', BASE],
  ['끌어 놓기 덮개', BASE],
  ['휴대폰 · 걷기 조이스틱', BASE],
  ['휴대폰 · 아래 시트(패널)', panelMarks(PANEL_NAME)],
];
/** (가) 영역 자리: 상태 → [칸 선택자, 품은 랜드마크·창] */
const AREAS: Record<string, [sel: string, holder: string][]> = {
  '시작 화면': [
    ['.titlebar', 'banner'],
    ['.language-trigger', 'banner'],
    ['#view-tools', 'banner'],
    ['.stage .start', 'main'],
    ['.statusbar', 'contentinfo'],
  ],
  '모형 연 화면 · 장면 탭 줄': [
    ['.scene-tabs', 'main'],
    ['.view-host canvas', 'main'],
  ],
  '패널 · 구성 탭': [['.ptabs', `region:${PANEL_NAME}`]],
  '측정 띠 · 측정값 칸': [
    ['.measure-bar[aria-label="측정"]', 'main'],
    ['form.vcb', 'main'],
  ],
  '카메라 띠': [['.cam-bar', 'main']],
  '그림 저장 창(모달 아님)': [['.export-dialog', 'main']],
  '단축키 창(모달)': [['.sc-body', 'region:키보드 바로 가기']],
  '새 판 띠': [['.update-bar', 'main']],
  '끌어 놓기 덮개': [['.dropcover', '밖']],
  '휴대폰 · 걷기 조이스틱': [['.walk-stick', 'main']],
  '휴대폰 · 아래 시트(패널)': [['.panel', `region:${PANEL_NAME}`]],
};
/** 판단 거리(1.3.1 어김 아님 — 고치려면 DOM 짜임을 바꿔야 해 둠): 상태 → 랜드마크 밖 보이는 내용을 품은 칸, 까닭 */
const JUDGE: Record<string, [sel: string, why: string]> = {
  '보기 메뉴 열림': ['body > .menu[role="menu"]', '팝업 메뉴는 body 끝에 붙는다(열린 동안만·초점이 그 안으로 — APG 메뉴 단추, 연 단추는 배너 안)'],
  '끌어 놓기 덮개': ['#app > .dropcover', '파일을 끄는 동안만 보이는 덮개(#app 직속 — 마우스 끌기, 놓으면 사라짐)'],
};

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let root: HTMLElement;
let dispose: (() => void) | undefined;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — location334·inputs337과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam'), import('../../src/app/shortcuts'), import('../../src/app/exporter')]) await m;
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', (q: string) => new FakeMql(q));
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
  dispose = await installLocalization(root);
  await settle();
});
afterAll(() => {
  a?.shortcutsClose?.();
  a?.stopSlideshow();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  dispose?.();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  for (const f of undo.splice(0).reverse()) f();
  // 공용 규칙 19번: matchMedia·그림 틀·ResizeObserver 가짜를 되돌린다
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

describe('338차 실제 앱 — 상태마다 랜드마크 목록·규칙·랜드마크 밖 내용·다섯 언어', () => {
  it('시작 화면 · 최근 문서 · 모형(장면 탭) · 패널 탭 넷 · 측정·카메라 띠 · 그림 저장·단축키 창 · 보기 메뉴 · 새 판 띠 · 끌어 놓기 · 휴대폰 조이스틱·아래 시트 · 영어', async () => {
    const c = checker();
    const errs = uncaught.length;
    const seen: string[] = [];
    const want = new Map(TABLE);
    /** 상태 하나: 표와 같은 랜드마크 목록 · (나) 어김 0 · (다) 밖 내용은 그 상태의 판단 거리만 · 영역 자리 */
    const take = (state: string, marks = want.get(state)): void => {
      seen.push(state);
      const r = audit(document.body, state);
      c.see(`${state}: 랜드마크 ${JSON.stringify(r.marks)} — 표 ${JSON.stringify(marks)}`, JSON.stringify(r.marks) === JSON.stringify(marks));
      for (const b of r.bad) c.see(b, false);
      const judged = JUDGE[state];
      const free = r.outside.filter((el) => !(judged && el.closest(judged[0])));
      c.see(`${state}: (다) 랜드마크 밖 ${free.map(brief).join(' · ')}`, free.length === 0);
      if (judged) c.see(`${state}: 판단 거리 「${judged[0]}」 밖 내용 0 — 판단 표를 고친다`, r.outside.length > 0);
      for (const [sel, holder] of AREAS[state] ?? []) c.see(`${state}: ${sel} 자리 ${where(document.querySelector(sel))} — 표 ${holder}`, where(document.querySelector(sel)) === holder);
    };

    // 1. 시작 화면(문서 없음) · 최근 문서 카드(목록이 있을 때 보임 — jsdom엔 IndexedDB가 없어 hidden을 풀어 흉내)
    setScreen(WIDE);
    take('시작 화면');
    a.recentCard.hidden = false;
    take('시작 화면 · 최근 문서 카드');
    a.recentCard.hidden = true;

    // 2. 예제 모형(장면 여럿) — 패널 닫힘
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    const d = createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    await a.setDoc(d);
    a.setPanelOpen(false);
    await settle();
    c.see(`시험 틀: 장면 탭 줄 보임(장면 ${d.pages.length})`, d.pages.length > 1 && !document.querySelector('.scene-tabs')?.closest('[hidden]'));
    take('모형 연 화면 · 장면 탭 줄');

    // 3. 패널 탭 넷(태그·재질 · 구성 · 선택 · 정보)
    a.setPanelOpen(true);
    for (const [tab, state] of [
      ['tags', '패널 · 태그·재질 탭'],
      ['outline', '패널 · 구성 탭'],
      ['entity', '패널 · 선택 탭'],
      ['info', '패널 · 정보 탭'],
    ] as const) {
      d.panelTab = tab;
      a.panel.show(d);
      await settle();
      c.see(`시험 틀: ${state} 고름`, document.querySelector('.ptabs [aria-selected="true"]')?.id === `ptab-${tab}`);
      take(state);
    }
    a.setPanelOpen(false);
    await settle();

    // 4. 측정 띠(측정값 칸) · 카메라 띠
    a.toggleMeasure(true);
    await until(() => !!a.measureTool?.active && !document.querySelector<HTMLElement>('form.vcb')!.hidden, '줄자 켜기 — 측정 띠·측정값 칸');
    take('측정 띠 · 측정값 칸');
    a.setMeasureMode(null);
    a.openCamBar();
    await settle();
    c.see('시험 틀: 카메라 띠 열림', !a.els.camBar.hidden);
    take('카메라 띠');
    a.closeCamBar();
    await settle();

    // 5. 그림 저장 창(aria-modal=false — 3D 보기 안 stage에 붙음) · 보기 메뉴(body에 붙는 팝업) · 단축키 창(모달 — 뒤 body 자식 inert)
    a.savePng();
    await until(() => !!document.querySelector('.export-dialog'), '그림 저장 창');
    await settle();
    take('그림 저장 창(모달 아님)');
    a.savePng();
    await settle();
    a.els.viewBtn.click();
    await until(() => !!a.menu, '보기 메뉴');
    take('보기 메뉴 열림');
    a.closeMenu();
    await settle();
    a.openShortcuts();
    await until(() => !!document.querySelector('.sc-box'), '단축키 창');
    await settle();
    take('단축키 창(모달)');
    a.shortcutsClose?.();
    await settle();

    // 6. 새 판 띠 · 끌어 놓기 덮개(끄는 동안 보임 — hidden을 풀어 흉내)
    a.offerUpdate(() => {});
    await settle();
    take('새 판 띠');
    a.els.updateBar.hidden = true;
    const drop = document.querySelector<HTMLElement>('.dropcover')!;
    drop.hidden = false;
    take('끌어 놓기 덮개');
    drop.hidden = true;

    // 7. 휴대폰(세로·손가락): 걷기 조이스틱 · 아래 시트(패널)
    setScreen(PORTRAIT);
    await settle();
    a.setWalk(true);
    await settle();
    c.see('시험 틀: 걷기 조이스틱 보임', !document.querySelector('.walk-stick')?.closest('[hidden]'));
    take('휴대폰 · 걷기 조이스틱');
    a.setWalk(false);
    a.closeCamBar();
    a.setPanelOpen(true);
    d.panelTab = 'tags';
    a.panel.show(d);
    await settle();
    take('휴대폰 · 아래 시트(패널)');

    // 8. (마) 영어 — 랜드마크 이름이 사전 값으로 따라옴(넓은 화면 구성 탭), 사전 넷에 이름 원문
    setScreen(WIDE);
    d.panelTab = 'outline';
    a.panel.show(d);
    await settle();
    (document.querySelector('.language-list [data-language="en"]') as HTMLButtonElement).click();
    await until(() => document.documentElement.lang === 'en', '영어로 바뀜');
    await settle();
    const en = JSON.parse(read('site/locales/en.json')) as Record<string, string>;
    take('영어 · 구성 탭', panelMarks(en[PANEL_NAME]!, en[SEARCH_NAME]!));
    for (const lang of ['en', 'ja', 'zh-CN', 'de']) {
      const dict = JSON.parse(read(`site/locales/${lang}.json`)) as Record<string, string>;
      for (const k of NAMES) c.see(`(마) ${lang} 사전에 「${k}」 없음`, typeof dict[k] === 'string' && dict[k]!.length > 0 && dict[k] !== k);
    }

    c.see(`시험 틀: 본 상태 ${seen.length}(표 ${TABLE.length} + 영어)`, seen.length === TABLE.length + 1 && TABLE.every(([s]) => seen.includes(s)));
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
