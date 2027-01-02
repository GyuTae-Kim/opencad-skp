// @vitest-environment jsdom
/**
 * 332차: (A) 일관된 차례 감사(WCAG 3.2.3 일관된 탐색 — AA, NC 318차와 같은 주제)와 보이는 차례 = DOM 차례(1.3.2·2.4.3).
 * 인지 장애·저시력(확대해 한 부분만 보는)·화면 낭독기 사용자는 「늘 같은 자리에 있는」 단추 차례를 외워 쓴다 — 상태·폭·언어가 바뀌어 차례가 뒤섞이면 다른 단추를 누른다.
 * (가)~(다)·(마) 실제 앱(가짜 WebGL2·matchMedia·그림 틀 — concurrent328 꼴)에서 묶음(제목 막대·도구 막대·도구 막대 메뉴 넷·패널 머리·장면 탭 줄·3D 보기 칸의 Tab 칸·
 * 측정 띠·고른 것 카드·카메라 띠·측정값 칸·바로 가기 창)의 항목 열쇠(번역 전 원문 aria-label·title·글, id·data-page — 언어를 바꿔도 같은 요소는 같은 열쇠)를 DOM 차례로 뽑아
 * 상태(시작 화면·모형·패널 열림·측정 중·측정과 카메라 띠·걷기·장면 재생·섹션 평면·오류 알림) × 폭(넓은·좁은·휴대폰 세로·가로·넓은 화면 다시)·장면 없는 모형·영어에서
 * 남은 항목끼리 상대 차례가 같은지(숨거나 더해지는 것은 지킴), 넓은 화면 도구 막대 ↔ 휴대폰 보기 설정 메뉴(옮겨 담는 명령)·단면 단추 ↔ 단면 메뉴의 차례가 같은지.
 * (라) styles.css의 order·-reverse·grid 자리 규칙 표와 3D 보기 칸(stage)에 붙이는 차례가 보이는 위아래와 같은지(소스 글 — position 표는 sensory253·obscure243).
 * 셈 밖: 코어 안(뷰 큐브), site-kit 언어 메뉴(자리만), 사용자 문서 안 목록(장면 이름·구성 요소·겹친 것 목록 줄 — 문서 차례). 사용자가 바꾸는 차례는 없다(바).
 * 어긴 것 목록 전체를 메시지로. 파일 끝에 이 파일이 건 시계·가짜를 되돌린다(공용 규칙 18·19번). 기다림은 조건과 마감 시간(13번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';
import { translate } from '../../site/i18n.mjs';
import { fastClosest } from './fast-closest';
import { decomment } from '../decomment';

// 367차(시간만 — 시험·단언 그대로): 이 파일 동안만 jsdom closest를 matches 오르기로 하고 같은 DOM 판 동안 답을 기억한다(영어로 바꿀 때 번역층이
// 글 마디마다 부르는 closest의 선택자 다시 풀기 — 275·276·279차 uilang 꼴, tests/app/fast-closest.ts)
fastClosest({ memo: true });

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── (라) 소스 글 ─────────────────────────

interface Rule {
  sels: string[];
  body: string;
  media: string[];
}
/** styles.css 규칙 읽기(sensory253 꼴 — 주석 뺌, @media 조건 쌓음) */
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
const RULES = readRules(read('src/app/styles.css').replace(/\/\*[\s\S]*?\*\//g, ''));
const declsOf = (body: string): [string, string][] =>
  body
    .split(';')
    .map((d) => [d.slice(0, d.indexOf(':')).trim(), d.slice(d.indexOf(':') + 1).trim()] as [string, string])
    .filter(([n]) => n.length > 0);
/** 바탕 규칙(미디어 밖, 그 선택자 하나만)의 선언 — 뒤 선언이 앞을 덮는다 */
const base = (sel: string): Map<string, string> => new Map(RULES.filter((r) => !r.media.length && r.sels.length === 1 && r.sels[0] === sel).flatMap((r) => declsOf(r.body)));

/** 차례를 바꾸는 선언(position은 sensory253·obscure243 표가 본다 — 여기서는 order·-reverse·grid 자리) */
const REORDERS = (n: string, v: string): boolean => n === 'order' || /-reverse/.test(v) || /^grid-(area|row|column)(-start|-end)?$/.test(n) || n === 'grid-template-areas';
/** styles.css 차례 규칙 표 — [규칙, 판정과 까닭] */
const ORDER_RULES: [rule: string, why: string][] = [['@media (max-width: 400px) .recent-meta { grid-column: 2 }', '지킴 — 최근 문서 줄: 아이콘 → 이름 → 크기·시간(좁으면 이름 아래 줄 둘째 칸, 같은 차례)'],
  // 560차: 낮은 화면(휴대폰 가로)의 3D 파일 저장 창 두 칸 — 형식·모서리 선(왼쪽) → 담을 것·자르기(오른쪽) → 저장·공유(오른쪽 아래)로 DOM 차례 그대로
  // 561차 줄은 표 끝
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > * { grid-column: 1 / -1 }', '지킴 — 제목·안내·진행 막대·상태 줄은 두 칸을 다 씀 — 위아래 차례 = DOM(안내 글만 단추 아래)'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-side { grid-column: 1 }', '지킴 — 형식·모서리 선이 왼쪽 — DOM에서도 먼저'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-side { grid-row: 2 / span 2 }', '지킴 — 같은 자리'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-side + .ex-side { grid-column: 2 }', '지킴 — 담을 것·자르기가 오른쪽 — DOM에서도 형식 다음'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-side + .ex-side { grid-row: 2 }', '지킴 — 같은 자리'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-acts { grid-column: 2 }', '지킴 — 저장·공유는 담을 것 아래 — Tab 차례도 그 다음'],
  ['@media (max-height: 499.98px) and (min-width: 520px) .ex-mesh > .ex-acts { grid-row: 3 }', '지킴 — 같은 자리'],
  ['.ver-row > .cmp-name:first-child { grid-column: 1 / 3 }', '지킴 — 짝을 정하지 못한 부품의 줄: 번호 없이 까닭이 첫 두 칸 → 개수(같은 차례 — 572차)'],
  ['.plate-row > .cmp-name:first-child { grid-column: 1 / 3 }', '지킴 — 판이 아닌 것의 줄: 번호 없이 까닭이 첫 두 칸 → 개수(같은 차례 — 563차)'],
  ['.cost-line > small { grid-column: 1 / -1 }', '지킴 — 재료비의 가구마다의 줄: 이름 → 금액 → 갈래마다의 금액(아래 줄 전체, 같은 차례 — 598차)'],
  ['.quote-line > .cost-name { grid-column: 1 / 3 }', '지킴 — 견적서의 가구 한 줄: 넣을지와 이름 → 금액(같은 차례 — 605차)'],
  ['.quote-about { grid-column: 2 / -1 }', '지킴 — 〃: 그림 → 크기와 개수'],
  ['.quote-line > .nest-fields, .quote-lack { grid-column: 1 / -1 }', '지킴 — 〃: 고치는 칸들 → 값을 넣지 않은 재료(아래 줄 전체)'],
  ['.nest-scrap-row.quote-extra > .cost-amount { grid-column: 1 / 4 }', '지킴 — 견적서의 더하는 줄: 칸 넷 → 금액 → 지우기(같은 차례)'],
  ['.cmp-row small { grid-column: 2 / -1 }', '지킴 — 견주기 목록 줄: 견본 → 무엇이 → 이름 → 바뀐 값(아래 줄 둘째 칸부터, 같은 차례 — 561차)'],
  ['.sum-row small { grid-column: 1 / -1 }', '지킴 — 가공 합계의 줄: 규격 → 개수 → 길이의 합과 부품 번호(아래 줄 전체, 같은 차례 — 587차)'],
  ['.inside-slot > .nest-fields > :has(> select) { grid-column: 1 / -1 }', '지킴 — 서랍 한 줄의 칸들: 앞판의 높이 → 통의 높이 → 본보기(아래 줄 전체, 같은 차례 — 640차)'],
];

type Band = '위' | '3D 보기' | '아래' | '덮개';
/** 3D 보기 칸(stage) 자식 — 보이는 띠와 근거(바탕 규칙의 top·bottom·inset) */
const STAGE_BAND: Record<string, [sel: string, band: Band]> = {
  sceneTabs: ['.scene-tabs', '위'],
  notice: ['.notice', '위'],
  updateBar: ['.update-bar', '위'],
  viewHost: ['.view-host', '3D 보기'],
  measureBar: ['.measure-bar', '아래'],
  selBar: ['.measure-bar', '아래'],
  camBar: ['.measure-bar', '아래'],
  'this.vcb.el': ['.vcb', '아래'],
  'this.stick.el': ['.walk-stick', '아래'],
  start: ['.start', '덮개'],
  busy: ['.busy', '덮개'],
};
/**
 * 결정 거리였던 것(332차): 새 판 띠는 위 띠인데 DOM은 덮개 뒤였다(같은 z 7인 여는 중 덮개보다 앞에 붙이면 그 밑에 그려짐).
 * 494차 고침(WCAG 기법 C27 — 소스 차례 = 보이는 차례): 알림 상자 바로 뒤에 붙이고 z를 덮개보다 하나 크게(8 — 243차 초점 올림은 9) — 보이는 쌓임은 그대로.
 */
const DECIDE_STAGE: string[] = [];

describe('332차 (라) 소스 글 — 차례를 바꾸는 CSS 규칙 표, 3D 보기 칸 붙이는 차례 = 보이는 위아래', () => {
  it('styles.css order·-reverse·grid 자리 규칙은 표 하나(같은 차례), .ts가 넣는 차례 바꿈 0, stage 자식은 위 → 3D 보기 → 아래(덮개·결정 거리 뺌)', () => {
    const c = checker();
    const found = RULES.flatMap((r) =>
      declsOf(r.body)
        .filter(([n, v]) => REORDERS(n, v))
        .map(([n, v]) => `${r.media.length ? `@media ${r.media.join(' · ')} ` : ''}${r.sels.join(', ')} { ${n}: ${v} }`),
    );
    c.see(`styles.css 차례 규칙 ${found.join(' / ') || '없음'} — 표 ${ORDER_RULES.map(([r]) => r).join(' / ')}`, found.join('\n') === ORDER_RULES.map(([r]) => r).join('\n'));
    for (const [r, why] of ORDER_RULES) c.see(`표 ${r}: 까닭 빔`, why.length > 0);
    // .ts가 넣는 차례 바꿈(주석 밖 style.order·flexDirection·-reverse·gridArea)
    const files = (readdirSync(join(ROOT, 'src/app')) as string[]).filter((f) => f.endsWith('.ts'));
    for (const f of files) {
      const code = decomment(read(`src/app/${f}`));
      if (/style\.order|flexDirection|-reverse|gridArea|gridRow|gridColumn/.test(code)) c.see(`src/app/${f}: 차례를 바꾸는 인라인 꼴`, false);
    }
    // stage 자식 차례(app.ts)와 보이는 띠
    const line = /const stage = h\('div', \{ class: 'stage' \}, ([^)]*)\);/.exec(read('src/app/app.ts'))?.[1]?.split(', ') ?? [];
    c.see(`stage 자식 ${line.join(', ')} — 표 ${Object.keys(STAGE_BAND).length}`, line.length === Object.keys(STAGE_BAND).length && line.every((n) => n in STAGE_BAND));
    for (const [n, [sel, band]] of Object.entries(STAGE_BAND)) {
      const d = base(sel);
      const ok = band === '위' ? /^\d/.test(d.get('top') ?? '') && !d.has('bottom') : band === '아래' ? d.has('bottom') && !d.has('top') : d.get('inset') === '0';
      c.see(`근거: ${n}(${sel}) 띠 ${band} — top ${d.get('top')}·bottom ${d.get('bottom')}·inset ${d.get('inset')}`, ok && d.get('position') === 'absolute');
    }
    const rank: Record<Band, number> = { 위: 0, '3D 보기': 1, 아래: 2, 덮개: 3 };
    const seq = line.filter((n) => n in STAGE_BAND && STAGE_BAND[n]![1] !== '덮개' && !DECIDE_STAGE.includes(n));
    seq.forEach((n, j) => {
      const before = seq.slice(0, j).filter((m) => rank[STAGE_BAND[m]![1]] > rank[STAGE_BAND[n]![1]]);
      if (before.length) c.see(`(라) stage: ${n}(${STAGE_BAND[n]![1]} 띠)가 ${before.join('·')}(아래 띠·3D 보기) 뒤에 붙음 — 보이는 위아래와 Tab·읽는 차례가 갈림`, false);
    });
    // 494차: 새 판 띠는 알림 상자 바로 뒤(위 띠끼리 — 332차 알림 상자 꼴)이고 z가 여는 중 덮개보다 커 DOM 앞이어도 덮개 위(보이는 쌓임 그대로)
    const z = (sel: string): number => Number(base(sel).get('z-index'));
    c.see(`494차: stage의 updateBar 자리 ${line.indexOf('updateBar')}(알림 상자 ${line.indexOf('notice')} 바로 뒤여야)`, line.indexOf('updateBar') === line.indexOf('notice') + 1);
    c.see(`494차: .update-bar z ${z('.update-bar')} > .busy z ${z('.busy')}(덮개 위 그대로)`, z('.update-bar') > z('.busy'));
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀(concurrent328 꼴) ─────────────────────────

interface Scr {
  w: number;
  h: number;
  coarse: boolean;
}
const WIDE: Scr = { w: 1280, h: 800, coarse: false };
const NARROW: Scr = { w: 700, h: 800, coarse: false };
const PORTRAIT: Scr = { w: 390, h: 844, coarse: true };
const LANDSCAPE: Scr = { w: 844, h: 390, coarse: true };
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
/** 화면을 바꾼다(창 크기가 바뀌면 resize 먼저, 그다음 질의 change) */
function setScreen(next: Scr): void {
  const resized = next.w !== scr.w || next.h !== scr.h;
  Object.assign(scr, next);
  if (resized) window.dispatchEvent(new Event('resize'));
  for (const m of [...mqls]) m.update();
}

/** 앱 CSS 갈래(styles.css): 측정 띠·고른 것 카드(카메라 띠 뺌 — 띠 화면에서만, 고른 안내 카드는 늘), 휴대폰 막대 넓은/좁은 전용, 손가락·마우스 전용 */
const BAND_MQ = '(max-width: 759.98px), (pointer: coarse)';
const PHONE_MQ = '(max-width: 759.98px), (pointer: coarse) and (max-height: 499.98px)';
/** 그려지는가(브라우저 checkVisibility 흉내) */
function shown(el: Element | null): boolean {
  if (!el || !el.isConnected || el.closest('[hidden]')) return false;
  const bar = el.closest('.measure-bar');
  if (bar && !bar.classList.contains('cam-bar') && !evalQuery(BAND_MQ) && !bar.matches('.sel-bar.is-guide')) return false;
  if (el.closest(evalQuery(PHONE_MQ) ? '.toolbar .wide-only' : '.toolbar .narrow-only')) return false;
  return !el.closest(scr.coarse ? '.fine-only' : '.coarse-only');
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
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  els: { viewBtn: HTMLButtonElement; secMenuBtn: HTMLButtonElement; moreBtn: HTMLButtonElement; themeBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  toggleMeasure(on?: boolean): void;
  openCamBar(): void;
  closeCamBar(): void;
  setWalk(on: boolean): void;
  startSlideshow(): void;
  stopSlideshow(): void;
  setSectionAxis(axis: 'x' | 'y' | 'z' | null): void;
  showNotice(kind: 'error', title: string, text: string): boolean;
  closeNotice(): void;
  closeMenu(): void;
  openShortcuts(): void;
  shortcutsClose: (() => void) | null;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
function sampleDoc(bare = false): SkpDoc {
  const scene = skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
  if (bare) (scene.meta as unknown as { pages: unknown[] }).pages = [];
  return createDoc(SAMPLE_NAME, SAMPLE.length, { scene, ms: 12 });
}

const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]';
/** 항목 열쇠: 처음 본 때(한국어)의 원문 — 같은 요소는 언어를 바꿔도 같은 열쇠. 다시 만드는 칸은 id·data-page·이름표 class */
const KEYS = new WeakMap<Element, string>();
function keyOf(el: Element): string {
  let k = KEYS.get(el);
  if (k === undefined) {
    const page = el.getAttribute('data-page');
    k = el.id
      ? `#${el.id}`
      : page !== null
        ? `장면 ${page}`
        : el.classList.contains('scene-play')
          ? '장면 재생 ▶'
          : el.getAttribute('aria-label') || el.getAttribute('title') || (el.textContent ?? '').trim() || `${el.localName}.${String(el.className).split(' ')[0]}`;
    KEYS.set(el, k);
  }
  return k;
}
/** 열쇠 차례(같은 열쇠가 거듭 나오면 #n을 붙인다) */
function keys(els: Element[]): string[] {
  const seen = new Map<string, number>();
  return els.map((el) => {
    const k = keyOf(el);
    const n = (seen.get(k) ?? 0) + 1;
    seen.set(k, n);
    return n > 1 ? `${k}#${n}` : k;
  });
}
const inside = (scope: string, sel = FOCUSABLE): Element[] => [...document.querySelectorAll(scope)].flatMap((s) => [...s.querySelectorAll(sel)]).filter(shown);
/** 묶음: 이름 → 그 안 칸(보이는 것만, DOM 차례) */
const GROUPS: Record<string, () => Element[]> = {
  '제목 막대': () => inside('.titlebar').filter((el) => !el.closest('[class*="language"]')),
  '도구 막대': () => inside('.toolbar'),
  // 붙인 차례(숨은 칸 포함): 띠·칸이 보일 때의 Tab·읽는 차례를 정한다 — 폭이 바뀌며 칸을 옮겨 붙이면 다음에 함께 보일 때 차례가 바뀐다
  '3D 보기 칸 자식': () => [...document.querySelectorAll('.stage > *')],
  '3D 보기 칸 Tab 칸': () => inside('.stage'),
  '장면 탭 줄': () => inside('.scene-tabs', 'button'),
  '패널 머리': () => inside('.phead', 'button'),
  '측정 띠': () => inside('.measure-bar[aria-label="측정"]'),
  '고른 것 카드': () => inside('.sel-bar'),
  '카메라 띠': () => inside('.cam-bar'),
  '측정값 칸': () => inside('.vcb'),
};
/** 3D 보기 칸 자식의 열쇠는 첫 class(띠 셋은 이름) */
const stageKey = (el: Element): string => el.getAttribute('aria-label') ?? String(el.className).split(' ')[0] ?? el.localName;

interface Snap {
  label: string;
  groups: Record<string, string[]>;
  menus: Record<string, string[]>;
}

let a: Inner;
let root: HTMLElement;
let dispose: (() => void) | undefined;
const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];

/** 도구 막대 메뉴 넷: 보이고 켜진 단추로 열어 항목 글을 적고 닫는다 */
function menus(): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const [name, btn] of [
    ['표준 뷰', a.els.viewBtn],
    ['단면', a.els.secMenuBtn],
    ['보기 설정', a.els.moreBtn],
    ['앱 설정', a.els.themeBtn],
  ] as const) {
    if (!shown(btn) || btn.disabled) continue;
    a.closeMenu();
    btn.click();
    if (a.menu) out[name] = [...a.menu.querySelectorAll('.menu-item .menu-label')].map((e) => (e.textContent ?? '').trim());
    a.closeMenu();
  }
  return out;
}
function snap(label: string): Snap {
  const groups: Record<string, string[]> = {};
  for (const [g, pick] of Object.entries(GROUPS)) groups[g] = g === '3D 보기 칸 자식' ? pick().map(stageKey) : keys(pick());
  return { label, groups, menus: menus() };
}

/** 남은 항목끼리 상대 차례가 다른 짝 — 처음 갈린 자리 하나씩(같은 짝은 한 번) */
function orderBad(what: string, seqs: [label: string, seq: string[]][], out: Map<string, string>): void {
  for (let i = 0; i < seqs.length; i++)
    for (let j = i + 1; j < seqs.length; j++) {
      const [la, A] = seqs[i]!;
      const [lb, B] = seqs[j]!;
      const ca = A.filter((x) => B.includes(x));
      const cb = B.filter((x) => A.includes(x));
      const k = ca.findIndex((x, n) => x !== cb[n]);
      if (k < 0) continue;
      const pair = `${what}: ${[ca[k], cb[k]].sort().join(' ↔ ')}`;
      if (!out.has(pair)) out.set(pair, `${pair} — ${la} […${ca.slice(Math.max(0, k - 1), k + 2).join(', ')}…] · ${lb} […${cb.slice(Math.max(0, k - 1), k + 2).join(', ')}…]`);
    }
}

/** 넓은 화면 도구 막대 단추(이름) → 휴대폰 보기 설정 메뉴 항목(옮겨 담는 명령, 모양 차례 그대로여야) */
function toMoreMenu(k: string): string | null {
  if (k.startsWith('그리기: ')) return k.slice(5);
  const map: Record<string, string> = {
    '이전 보기(카메라 기록)': '이전 보기',
    '다음 보기(카메라 기록)': '다음 보기',
    '원근 투영': '원근 투영',
    '평행 투영': '평행 투영',
    '바닥 격자 (F7)': '격자',
    '뷰 큐브 보이기': '뷰 큐브',
    '좌표축 보이기': '좌표축',
    '파일 스타일의 배경 색·하늘·지면으로 보기(끄면 앱 테마 배경)': '파일 배경 색',
    '그림 저장': '그림 저장…',
  };
  return map[k] ?? null;
}
/** 넓은 화면 단면 단추(이름) → 좁은 화면 단면 메뉴 항목 */
function toSectionMenu(k: string): string | null {
  const axis = /^([XYZ])축 단면$/.exec(k);
  if (axis) return `${axis[1]}축에 수직인 단면(+${axis[1]} 쪽을 잘라 냄)`;
  const map: Record<string, string> = { '단면 보기 끄기': '단면 보기 끄기', '자르는 쪽 뒤집기': '자르는 쪽 뒤집기', '잘린 면 채우기(닫힌 입체 — 파일 스타일의 단면 채우기를 따름)': '잘린 면 채우기' };
  return map[k] ?? null;
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — consistent324와 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam'), import('../../src/app/shortcuts')]) await m;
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

/** 문서 상태: [이름, 들어가기, 나오기] */
const STATES: [name: string, enter: () => void, leave: () => void][] = [
  ['모형', () => {}, () => {}],
  ['패널 열림', () => a.setPanelOpen(true), () => a.setPanelOpen(false)],
  ['측정 중', () => a.toggleMeasure(true), () => a.toggleMeasure(false)],
  [
    '측정·카메라 띠',
    () => {
      a.toggleMeasure(true);
      a.openCamBar();
    },
    () => {
      a.closeCamBar();
      a.toggleMeasure(false);
    },
  ],
  [
    '걷기',
    () => a.setWalk(true),
    () => {
      a.setWalk(false);
      a.closeCamBar();
    },
  ],
  ['장면 재생', () => a.startSlideshow(), () => a.stopSlideshow()],
  ['섹션 평면', () => a.setSectionAxis('x'), () => a.setSectionAxis(null)],
  ['오류 알림', () => void a.showNotice('error', '그림을 저장하지 못했습니다', ''), () => a.closeNotice()],
];
const PASSES: [name: string, s: Scr][] = [
  ['넓은 화면', WIDE],
  ['좁은 화면', NARROW],
  ['휴대폰 세로', PORTRAIT],
  ['휴대폰 가로', LANDSCAPE],
  ['넓은 화면 다시', WIDE],
];

describe('332차 실제 앱 — 묶음마다 남은 항목끼리 상대 차례가 상태·폭·모형·언어에서 같다', () => {
  it('(가)~(다)·(마): 시작 화면 넷·문서 상태 여덟 × 폭 다섯·장면 없는 모형·영어, 넓은 화면 도구 막대 ↔ 휴대폰 보기 설정 메뉴·단면 단추 ↔ 단면 메뉴', async () => {
    const c = checker();
    const errs = uncaught.length;
    const snaps: Snap[] = [];
    // 시작 화면(문서 없음) — 폭 넷
    for (const [w, s] of PASSES.slice(0, 4)) {
      setScreen(s);
      await settle();
      snaps.push(snap(`${w} · 시작 화면`));
    }
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    await a.setDoc(sampleDoc());
    await settle();
    c.see(`시험 틀: 문서 ${a.doc?.name}·장면 ${a.doc?.pages.length}`, !!a.doc && (a.doc.pages.length ?? 0) > 1);
    for (const [w, s] of PASSES) {
      setScreen(s);
      for (const [name, enter, leave] of STATES) {
        // 앞 상태에서 나온 뒤 곧 다음 상태로(그 사이 다시 그리기는 아래 기다림이 함께 — 시험 시간)
        enter();
        await settle();
        snaps.push(snap(`${w} · ${name}`));
        leave();
      }
    }
    await settle();
    // 대조(셈이 비지 않는지): 331차까지의 측정값 칸 옮겨 붙이기 꼴(넓은 화면으로 돌아오면 측정 띠 바로 뒤)로 옮기면 붙인 차례 셈이 잡는다 — 셈 뒤 제자리로
    const stage = document.querySelector('.stage')!;
    const vcb = stage.querySelector(':scope > .vcb');
    const tail = vcb?.nextSibling ?? null;
    if (vcb) stage.insertBefore(vcb, stage.querySelector(':scope > .measure-bar')!.nextSibling);
    const old = snap('대조 · 옛 옮겨 붙이기');
    if (vcb) stage.insertBefore(vcb, tail);
    const probe = new Map<string, string>();
    orderBad('대조', [[snaps[0]!.label, snaps[0]!.groups['3D 보기 칸 자식']!], [old.label, old.groups['3D 보기 칸 자식']!]], probe);
    c.see(`대조: 옛 꼴 셈 ${[...probe.keys()].join(' / ') || '없음'}(측정값 칸이 고른 것 카드·카메라 띠 앞으로 — 잡혀야)`, !!vcb && probe.size === 1 && /측정값/.test([...probe.keys()][0]!));
    // 바로 가기 창(넓은 화면·휴대폰 세로): 묶음 제목·줄 차례
    const sc: [string, string[]][] = [];
    for (const [w, s] of [PASSES[0]!, PASSES[2]!]) {
      setScreen(s);
      await settle();
      a.openShortcuts();
      await until(() => !!document.querySelector('.sc-box'), '바로 가기 창');
      sc.push([w, [...document.querySelectorAll('.sc-box h3, .sc-box dd, .sc-box .sc-note')].filter(shown).map((e) => (e.textContent ?? '').trim())]);
      a.shortcutsClose?.();
      await settle();
    }
    // 장면 없는 모형(넓은 화면)
    setScreen(WIDE);
    await a.setDoc(sampleDoc(true));
    await settle();
    c.see(`시험 틀: 장면 없는 모형 장면 ${a.doc?.pages.length}`, a.doc?.pages.length === 0);
    snaps.push(snap('넓은 화면 · 장면 없는 모형'));
    // (마) 영어(공용 언어 메뉴) — 같은 요소는 같은 열쇠, 메뉴 항목은 한국어 원문의 번역 차례
    await a.setDoc(sampleDoc());
    await settle();
    (document.querySelector('.language-list [data-language="en"]') as HTMLButtonElement).click();
    await until(() => document.documentElement.lang === 'en', '영어로 바뀜');
    await settle();
    const en: Snap[] = [];
    for (const [w, s] of [PASSES[0]!, PASSES[2]!]) {
      setScreen(s);
      await settle();
      en.push(snap(`영어 ${w} · 모형`));
    }

    const found = new Map<string, string>();
    for (const g of Object.keys(GROUPS)) orderBad(g, [...snaps, ...en].map((s): [string, string[]] => [s.label, s.groups[g] ?? []]), found);
    for (const m of ['표준 뷰', '단면', '보기 설정', '앱 설정'])
      orderBad(
        `메뉴 「${m}」`,
        snaps.filter((s) => s.menus[m]).map((s): [string, string[]] => [s.label, s.menus[m]!]),
        found,
      );
    orderBad('바로 가기 창', sc, found);
    // 넓은 화면 도구 막대(+ 그 막대 끝 보기 설정 메뉴) ↔ 휴대폰 보기 설정 메뉴 — 옮겨 담는 명령의 차례
    const wide = snaps.find((s) => s.label === '넓은 화면 · 모형')!;
    const wideMore = [...wide.groups['도구 막대']!.map(toMoreMenu).filter((x): x is string => !!x), ...(wide.menus['보기 설정'] ?? [])];
    const wideSec = wide.groups['도구 막대']!.map(toSectionMenu).filter((x): x is string => !!x);
    c.see(`시험 틀: 넓은 화면 옮겨 담는 명령 ${wideMore.length}·단면 단추 ${wideSec.length}`, wideMore.length > 25 && wideSec.length === 6);
    for (const w of ['좁은 화면', '휴대폰 세로', '휴대폰 가로']) {
      const s = snaps.find((x) => x.label === `${w} · 모형`)!;
      c.see(`시험 틀: ${w} 보기 설정 메뉴 ${s.menus['보기 설정']?.length}·단면 메뉴 ${s.menus['단면']?.length}`, (s.menus['보기 설정']?.length ?? 0) > wide.menus['보기 설정']!.length && s.menus['단면']?.length === 6);
      orderBad(`넓은 화면 도구 막대 ↔ ${w} 보기 설정 메뉴`, [['넓은 화면(도구 막대 + 보기 설정 메뉴)', wideMore], [`${w} 보기 설정 메뉴`, s.menus['보기 설정'] ?? []]], found);
      orderBad(`넓은 화면 단면 단추 ↔ ${w} 단면 메뉴`, [['넓은 화면 단면 단추', wideSec], [`${w} 단면 메뉴`, s.menus['단면'] ?? []]], found);
    }
    // (마) 영어 메뉴: 한국어 같은 자리 메뉴 원문의 번역 차례와 같다(앱 설정 메뉴의 「지금 …」 틀 글은 수만)
    for (const s of en) {
      const ko = snaps.find((x) => x.label === s.label.replace('영어 ', ''))!;
      for (const [m, items] of Object.entries(s.menus)) {
        const want = (ko.menus[m] ?? []).map((k) => translate(k, 'en'));
        const same = m === '앱 설정' ? items.length === want.length : JSON.stringify(items) === JSON.stringify(want);
        c.see(`(마) ${s.label} 메뉴 「${m}」 ${items.join(' | ')} — 한국어 차례의 번역 ${want.join(' | ')}`, same);
      }
    }
    c.see(`시험 틀: 사진 ${snaps.length}(시작 4 + 상태 ${STATES.length} × 폭 ${PASSES.length} + 장면 없음 1)·영어 ${en.length}`, snaps.length === 4 + STATES.length * PASSES.length + 1 && en.length === 2);
    for (const msg of found.values()) c.see(msg, false);
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
