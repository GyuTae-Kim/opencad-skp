// @vitest-environment jsdom
/**
 * 323차: 블록 건너뛰기 감사(WCAG 2.4.1 — NC 309차와 같은 주제). 키보드·스위치 사용자는 Tab마다 한 칸씩 지나간다 — 문서를 열 때마다
 * 제목 막대(머리 띠)·보기 도구 막대 단추 수십 개를 지나야 본문(장면 탭·3D 보기·처음 화면)에 닿으면 크게 지친다.
 * (가) 쪽 처음부터 본문(main) 첫 Tab 칸까지 Tab 수 — 넓은·좁은 화면(styles.css가 그 너비에서 숨기는 도구 막대 칸을 뺌), 처음 화면·문서를 연 화면,
 * (나) 건너뛰기 길: 영역(landmarks182 — banner·main·contentinfo, 문서가 있으면 complementary 「모형 패널」)은 화면 낭독기 길뿐이라 키보드만 쓰는 사람에게는
 *     건너뛰기 링크나 키가 있어야 지킴(G1·ARIA11) — 고치기 전에는 링크도 영역 사이 키(F6 꼴)도 없었다,
 * (다) 고친 것: 제목 막대 맨 앞 「본문으로 건너뛰기」 링크 — 쪽 첫 Tab 칸, 누르면 주소 그대로 본문 첫 칸으로(여는 중 「취소」 → 처음 화면 「파일 열기」 →
 *     장면 재생 ▶ → 3D 보기 가운데 보이는 첫 칸), 초점이 없을 때는 알림 칸 1화소 자름 꼴(keypick.ts)·초점이 오면 제목 막대 왼쪽 위에 보이고 z는 덮개·창·알림 상자·메뉴 밑,
 * (마) 원문은 218차에 지운 사전 열쇠를 옛 번역 그대로 되살림, (사) 보이는 화면·마우스 흐름 그대로(절대 위치 — 흐름 밖, 자른 동안 누르는 자리 없음).
 * 판정 표: .runtime/r323/progress.md. 실제 앱(가짜 WebGL2·가짜 그림 틀 — motion322 꼴). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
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

const ROOT = resolve(__dirname, '../..');
const APP_DIR = join(ROOT, 'src/app');
const SKIP_TEXT = '본문으로 건너뛰기';

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── 소스 글: CSS 꼴·z 순서·사전 ─────────────────────────

interface Rule {
  sels: string[];
  body: Map<string, string>;
  media: string[];
}
/** styles.css 규칙(주석 뺌, @media 조건 쌓음 — obscure243 꼴) */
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
    else if (!head.startsWith('@')) out.push({ sels: head.split(',').map((s) => s.trim()), body: declsOf(inner), media });
    i = j;
  }
}
function declsOf(body: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const d of body.split(';')) {
    const c = d.indexOf(':');
    if (c > 0) out.set(d.slice(0, c).trim(), d.slice(c + 1).trim());
  }
  return out;
}
const RULES = readRules(readFileSync(join(APP_DIR, 'styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));
/** 미디어 밖 그 선택자 하나뿐인 규칙의 선언 */
const plain = (sel: string): Map<string, string> | undefined => RULES.find((r) => !r.media.length && r.sels.length === 1 && r.sels[0] === sel)?.body;
/** 그 선택자가 든 미디어 밖 규칙의 z-index */
const zOf = (sel: string): number => Number(RULES.find((r) => !r.media.length && r.sels.includes(sel) && r.body.has('z-index'))?.body.get('z-index'));

describe('323차 소스 글 — 건너뛰기 링크 꼴(다)(마)(사)', () => {
  it('(다)(사) 초점이 없을 때는 알림 칸 1화소 자름 꼴(keypick.ts와 같은 선언 — 누르는 자리 없음), 초점이 오면 바탕 규칙으로 보이고(흐름 밖 절대 위치), z는 덮개·창·알림 상자·메뉴 밑', () => {
    const c = checker();
    const base = plain('.skip-link');
    const hidden = plain('.skip-link:not(:focus)');
    c.see(`바탕 규칙 .skip-link(${base ? [...base.keys()].join(',') : '없음'})`, !!base);
    c.see(`숨김 규칙 .skip-link:not(:focus)(${hidden ? [...hidden.keys()].join(',') : '없음'})`, !!hidden);
    // 건너뛰기 링크를 고르는 규칙은 이 둘뿐(다른 규칙이 덮어 숨기거나 옮기지 않게)
    const others = RULES.filter((r) => r.sels.some((s) => s.includes('skip-link'))).map((r) => `${r.media.join(' · ')} ${r.sels.join(', ')}`.trim());
    c.see(`.skip-link 규칙 ${others.length}(둘이어야): ${others.join(' / ')}`, others.length === 2);
    if (base) {
      c.see(`바탕: position ${base.get('position')}(absolute — 흐름 밖이라 제목 막대·grid 칸 그대로)`, base.get('position') === 'absolute');
      for (const p of ['display', 'visibility', 'opacity', 'width', 'height']) c.see(`바탕에 ${p}: ${base.get(p)}(초점이 왔을 때 글이 다 보여야)`, !base.has(p));
      c.see(`바탕: 위·왼쪽 자리(${base.get('top')} · ${base.get('left')})`, !!base.get('top') && !!base.get('left'));
    }
    // 알림 칸 1화소 자름(keypick.ts 가상 커서 알림 칸 — position은 바탕 규칙이 준다)
    const kp = /el\.style\.cssText = '([^']*)'/.exec(readFileSync(join(APP_DIR, 'keypick.ts'), 'utf8'))?.[1] ?? '';
    const want = [...declsOf(kp)].filter(([k]) => k !== 'position').map(([k, v]) => `${k}:${v}`).sort();
    c.see(`시험 틀: keypick.ts 자름 꼴 ${want.length}(여덟)`, want.length === 8);
    const got = hidden ? [...hidden].map(([k, v]) => `${k}:${v}`).sort() : [];
    c.see(`숨김 규칙 ${got.join(';')} — keypick.ts ${want.join(';')}`, JSON.stringify(got) === JSON.stringify(want));
    // z: 제목 막대 글(위치 없음) 위, 3D 보기 위 덮개·창·알림 상자(알림·그림 저장 창 6·진행 7·새 판 띠 8·초점 든 칸 9 — 494차)와 사용자가 연 층(메뉴 50·바로 가기 안내 60·끌기 덮개 100·언어 목록) 밑
    const z = Number(base?.get('z-index'));
    const covers = ['.notice', '.export-dialog', '.busy', '.update-bar', '.stage > .notice:has(:focus-visible)', '.menu', '.sc-backdrop', '.dropcover', '.language-list'].map((s) => [s, zOf(s)] as const);
    c.see(`시험 틀: 덮개 z ${covers.map(([s, v]) => `${s} ${v}`).join(', ')}`, covers.every(([, v]) => Number.isFinite(v) && v > 0));
    c.see(`건너뛰기 링크 z ${z}(0보다 크고 덮개 가장 낮은 ${Math.min(...covers.map(([, v]) => v))}보다 작아야)`, z > 0 && covers.every(([, v]) => z < v));
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });

  it('(나)(마) 영역 사이 키(F6 꼴)는 없고 건너뛰기 링크가 길, 원문 「본문으로 건너뛰기」는 네 사전에 218차 옛 번역 그대로(한글 없음)', () => {
    const c = checker();
    const app = readFileSync(join(APP_DIR, 'app.ts'), 'utf8');
    const f6 = readdirSync(APP_DIR)
      .filter((f) => f.endsWith('.ts'))
      .filter((f) => /['"]F6['"]/.test(readFileSync(join(APP_DIR, f), 'utf8')));
    c.see(`F6 처리 ${f6.join(',') || '0'}(지금 길은 건너뛰기 링크 — 키를 새로 두지 않음)`, f6.length === 0);
    c.see('app.ts 건너뛰기 링크(제목 막대 맨 앞 a href="#")', app.includes(`h('a', { class: 'skip-link', href: '#' }, '${SKIP_TEXT}')`));
    const want: Record<string, string> = { en: 'Skip to content', ja: '本文へスキップ', 'zh-CN': '跳转到正文', de: 'Zum Inhalt springen' };
    for (const [lang, v] of Object.entries(want)) {
      const cat = JSON.parse(readFileSync(join(ROOT, 'site/locales', `${lang}.json`), 'utf8')) as Record<string, string>;
      c.see(`${lang}: 「${SKIP_TEXT}」 = ${cat[SKIP_TEXT]}(${v})`, cat[SKIP_TEXT] === v && !/[가-힣]/.test(v));
    }
    // 첫 화면 JS 자리(사): 좁은 화면 단면 메뉴 항목은 장면 카메라 조각이 만든다(문서·뷰어가 있을 때만 열림 — 318차 표준 뷰 메뉴 꼴)
    c.see('app.ts 단면 메뉴 = 장면 카메라 조각 sectionMenu', app.includes(`this.openMenu(btn, '단면 보기', sceneCamera!.sectionMenu(this));`));
    c.see('scenecam.ts sectionMenu', /export function sectionMenu\(/.test(readFileSync(join(APP_DIR, 'scenecam.ts'), 'utf8')));
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀 ─────────────────────────

/** 가짜 그림 틀: 쌓아 두고 frame()이 그때 쌓인 것을 한 번씩 돌린다 */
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
  measureTool: { dispose(): void } | null;
  els: { sceneTabs: HTMLElement; start: HTMLElement; busy: HTMLElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setBusy(name: string | null, fraction?: number, stage?: string): void;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);
/** 예제 모형(장면 넷). bare면 장면 없는 문서(장면 탭 줄이 숨음) */
function sampleDoc(bare = false): SkpDoc {
  const scene = skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
  if (bare) (scene.meta as unknown as { pages: unknown[] }).pages = [];
  return createDoc(SAMPLE_NAME, SAMPLE.length, { scene, ms: 12 });
}

type Form = 'wide' | 'narrow';
const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]';
/**
 * Tab 차례(쪽 처음부터, 양수 tabindex 없음): 초점 받는 칸 가운데 꺼짐·숨김(hidden·inert 조상)·tabindex −1이 아닌 것. 너비 꼴은 styles.css가 그 너비에서 숨기는
 * 도구 막대 칸을 뺀다 — 넓은 화면 `.toolbar .narrow-only`, 좁은 화면(760px 밑) `.toolbar .wide-only`·단면을 끈 동안 단면 위치·뒤집기와 채우기
 */
function tabOrder(form: Form): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => {
    if (el.tabIndex < 0 || (el as HTMLButtonElement).disabled || el.closest('[hidden], [inert]')) return false;
    if (form === 'wide') return !el.closest('.toolbar .narrow-only');
    return !el.closest('.toolbar .wide-only') && !el.matches('.sec-group:not(.sec-on) .sec-range, .sec-group:not(.sec-on) .sec-flip, .sec-group .sec-fill');
  });
}
const sig = (el: Element | null | undefined): string =>
  el ? `${el.localName}${[...el.classList].map((x) => `.${x}`).join('')}「${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 20)}」` : '없음';
/** 본문(main) 첫 Tab 칸과 그 칸까지 Tab 수(쪽 처음부터) */
function toMain(form: Form): { n: number; el: HTMLElement | undefined; first: HTMLElement | undefined } {
  const order = tabOrder(form);
  const i = order.findIndex((el) => !!el.closest('main'));
  return { n: i + 1, el: order[i], first: order[0] };
}

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let root: HTMLElement;
let dispose: (() => void) | undefined;
/** 건너뛰기 링크를 누른다(키보드 Enter·화면 낭독기 두 번 두드림도 click) — 기본 동작(주소 #)을 막았는지 */
function pressSkip(): { prevented: boolean; href: string } {
  const link = document.querySelector<HTMLAnchorElement>('a.skip-link');
  const href = location.href;
  if (!link) return { prevented: false, href };
  link.focus();
  const ev = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 0 });
  link.dispatchEvent(ev);
  return { prevented: ev.defaultPrevented, href: location.href === href ? '그대로' : location.href };
}
/** HTML-AAM 영역(landmarks182 꼴 — 이 앱이 쓰는 요소만): 보이는 것만 「역할」·「역할:이름」 */
function landmarks(): string[] {
  const out: string[] = [];
  for (const el of root.querySelectorAll('header, main, footer, aside, nav, section, [role=search], [role=region]')) {
    if (el.closest('[hidden]')) continue;
    const name = el.getAttribute('aria-label') ?? (el.getAttribute('aria-labelledby') ? document.getElementById(el.getAttribute('aria-labelledby')!)?.textContent?.trim() : '') ?? '';
    const own = el.getAttribute('role');
    const role = own ?? ({ header: 'banner', main: 'main', footer: 'contentinfo', aside: 'complementary', nav: 'navigation', section: name ? 'region' : '' } as Record<string, string>)[el.localName];
    if (role && !(own === 'group')) out.push(name && role !== 'main' ? `${role}:${name}` : role);
  }
  return out;
}

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — motion322과 같은 모듈, 맨 위 곁효과 없음)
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
  // 넓은 마우스 화면(어느 질의도 맞지 않음) — 좁은 화면 Tab 수는 tabOrder가 styles.css의 숨김 규칙으로 센다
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
  // 번역층이 언어 단추(site-kit)를 제목 막대 끝에 붙인다 — Tab 차례에 든다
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

describe('323차 실제 앱 — 건너뛰기 링크(가)(나)(다)', () => {
  it('처음 화면(문서 없음): 쪽 첫 Tab 칸은 제목 막대(배너) 맨 앞 건너뛰기 링크 — 누르면 주소 그대로 본문 첫 칸 「파일 열기」, 넓은·좁은 화면 모두', async () => {
    const c = checker();
    const errs = uncaught.length;
    const start = a.els.start.querySelector('button');
    c.see(`시험 틀: 처음 화면 보임·첫 버튼 ${sig(start)}`, !a.els.start.hidden && !!start);
    for (const form of ['wide', 'narrow'] as const) {
      const t = toMain(form);
      c.see(`${form}: 쪽 첫 Tab 칸 ${sig(t.first)}(건너뛰기 링크여야) — 본문 첫 칸 ${sig(t.el)}까지 Tab ${t.n}`, !!t.first?.matches('header.titlebar > a.skip-link:first-child'));
      c.see(`${form}: 본문 첫 칸 ${sig(t.el)}(처음 화면 「파일 열기」)`, t.el === start);
    }
    // href는 앱 원문 '#'(위 소스 글 시험) — 번역층이 링크 주소를 지금 언어 쪽 주소로 옮겨 적으므로 여기서는 같은 쪽 빈 조각인지만 본다
    const link = document.querySelector('a.skip-link');
    const href = new URL(link?.getAttribute('href') ?? 'x:', document.baseURI);
    c.see(`링크 글 「${link?.textContent}」·href ${link?.getAttribute('href')}(같은 쪽 #)`, link?.textContent === SKIP_TEXT && href.pathname === location.pathname && /#$/.test(href.href));
    const r = pressSkip();
    c.see(`누름: 기본 동작 막음 ${r.prevented}·주소 ${r.href}`, r.prevented && r.href === '그대로');
    c.see(`누른 뒤 초점 ${sig(document.activeElement)}(「파일 열기」)`, document.activeElement === start);
    c.see(`영역 ${landmarks().join(', ')}(banner·main·contentinfo)`, JSON.stringify(landmarks()) === JSON.stringify(['banner', 'main', 'contentinfo']));
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });

  it('읽는 중(여는 덮개): 누르면 초점이 덮개의 「취소」(덮개 밑 처음 화면 칸이 아니라)', async () => {
    const c = checker();
    const errs = uncaught.length;
    a.setBusy('집.skp', 0.3, '읽는 중');
    try {
      const cancel = a.els.busy.querySelector('button');
      c.see(`시험 틀: 덮개 보임·취소 ${sig(cancel)}`, !a.els.busy.hidden && !!cancel);
      const r = pressSkip();
      c.see(`누름: 기본 동작 막음 ${r.prevented}·주소 ${r.href}`, r.prevented && r.href === '그대로');
      c.see(`누른 뒤 초점 ${sig(document.activeElement)}(「취소」)`, document.activeElement === cancel);
    } finally {
      a.setBusy(null);
    }
    await settle();
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });

  it('문서를 연 화면: 본문 첫 칸은 장면 재생 ▶(장면이 없으면 3D 보기) — 건너뛰기 링크가 쪽 첫 칸이고 누르면 그리로, 넓은·좁은 화면 Tab 수', async () => {
    const c = checker();
    const errs = uncaught.length;
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    await a.setDoc(sampleDoc());
    await settle();
    const play = a.els.sceneTabs.querySelector('button');
    c.see(`시험 틀: 문서·장면 ${a.doc?.pages.length}·재생 ${sig(play)}`, !!a.doc && a.doc.pages.length > 1 && !!play && !a.els.sceneTabs.hidden);
    const counts: string[] = [];
    for (const form of ['wide', 'narrow'] as const) {
      const t = toMain(form);
      counts.push(`${form} ${t.n}`);
      c.see(`${form}: 쪽 첫 Tab 칸 ${sig(t.first)}(건너뛰기 링크여야) — 본문 첫 칸 ${sig(t.el)}까지 Tab ${t.n}`, !!t.first?.matches('a.skip-link'));
      c.see(`${form}: 본문 첫 칸 ${sig(t.el)}(장면 재생)`, t.el === play);
    }
    // 건너뛰지 않으면 넓은 화면은 도구 막대 단추를 다 지난다(건너뛰기가 필요한 까닭 — 표 (가))
    const wide = toMain('wide').n;
    const narrow = toMain('narrow').n;
    c.see(`Tab 수 ${counts.join(' · ')} — 넓은 화면이 좁은 화면보다 많고 열을 넘음`, wide > narrow && wide > 10);
    let r = pressSkip();
    c.see(`누름: 기본 동작 막음 ${r.prevented}·주소 ${r.href}`, r.prevented && r.href === '그대로');
    c.see(`누른 뒤 초점 ${sig(document.activeElement)}(장면 재생)`, document.activeElement === play);
    // 498차: 패널은 main 안 이름 있는 section(region — APG complementary 최상위, landmarks338)
    c.see(`영역 ${landmarks().join(', ')}(banner·main·region 「모형 패널」·contentinfo)`, landmarks().join() === 'banner,main,region:모형 패널,contentinfo' || landmarks().join() === 'banner,main,region:모형 패널,search:그룹·컴포넌트 찾기(이름·정의·태그),contentinfo');
    // 장면 없는 문서: 장면 탭 줄이 숨어 본문 첫 칸은 3D 보기
    await a.setDoc(sampleDoc(true));
    await settle();
    const cv = a.viewer?.canvas;
    c.see(`시험 틀: 장면 없는 문서(장면 ${a.doc?.pages.length}·탭 줄 숨김 ${a.els.sceneTabs.hidden})`, a.doc?.pages.length === 0 && a.els.sceneTabs.hidden === true);
    c.see(`장면 없음: 본문 첫 칸 ${sig(toMain('wide').el)}(3D 보기)`, toMain('wide').el === cv);
    r = pressSkip();
    c.see(`장면 없음: 누른 뒤 초점 ${sig(document.activeElement)}(3D 보기)`, r.prevented && document.activeElement === cv);
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
