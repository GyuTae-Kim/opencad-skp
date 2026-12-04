// @vitest-environment jsdom
/**
 * 320차: 표·묶음·목록 구조 감사(WCAG 1.3.1 정보와 관계 — NC 306차와 같은 주제).
 * 눈으로는 줄·열·띠·들여쓰기로 「이 값은 이 머리의 것」·「이 칸들은 한 묶음」·「목록의 셋째 줄」을 안다 — 화면 낭독기는 그 관계를 표 머리·표 이름,
 * 묶음(fieldset+legend·이름 붙은 group), 목록(ul·ol·list — 더 맞는 tree·menu·tablist), 이름-값 짝(dl 안 dt·dd)으로만 듣는다.
 * (가) 표는 머리(th)와 이름이 있다, (나) 제목 아래 체크·단추 줄 무리는 이름 붙은 묶음(라디오는 fieldset+legend), (다) 글머리표를 지운 ul(CSS list-style: none —
 * WebKit·VoiceOver가 목록 뜻을 뺀다)은 role=list, (라) 이름-값 줄은 dl 안 dt·dd 짝, (마) ARIA 부모-자식 꼴(tablist·tab, menu·menuitem, tree·treeitem, list·listitem),
 * (바) 새 묶음 이름은 보이는 제목을 가리킨다(번역층이 제목을 옮기면 이름도 따라간다 — 새 글 0).
 * 고친 것(320차): 최근 문서·처음 화면 안내 ul에 role=list, 패널 「보기」·단면 평면·태그·재질 절과 정보 탭 장면 절을 제목 이름의 group으로(panel.ts groupSection),
 * 구성 탭 정의 표의 이름(절 제목). 표 전체는 .runtime/r320/progress.md.
 * (B) 워크플로 셋: 모든 작업에 한도, 작업과 한도를 단 단계마다 한도 ≥ 최근 가장 긴 시간 × 2(320차 셈 — 워크플로마다 최근 성공 실행 다섯).
 * 실제 앱(가짜 WebGL2·넓은 마우스 화면 — context319 꼴), 기다림은 조건과 마감 시간(공용 규칙 13번), 파일 끝에 가짜·시계를 되돌린다(공용 규칙 18번).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { skpToScene } from '../../src/index';
import { createDoc, type DocImages, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { LAYOUT_KEY } from '../../src/app/layout';
import type { RecentEntry } from '../../src/app/recent';
import { SkpViewerApp } from '../../src/app/app';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

// ───────────────────────── (A) 구조 셈 ─────────────────────────

/** styles.css에서 글머리표를 지우는 선택자(list-style: none) */
const BULLETLESS = [...read('src/app/styles.css').replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{[^}]*list-style(?:-type)?:\s*none/g)].flatMap((m) =>
  m[1]!
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
);
const matches = (el: Element, sel: string): boolean => {
  try {
    return el.matches(sel);
  } catch {
    return false;
  }
};
const text = (el: Element | null | undefined): string => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const IMPLICIT: Record<string, string> = { ul: 'list', ol: 'list', li: 'listitem', table: 'table', fieldset: 'group' };
const roleOf = (el: Element): string => el.getAttribute('role')?.trim().split(/\s+/)[0] ?? IMPLICIT[el.localName] ?? '';
const sig = (el: Element): string => `${el.localName}${el.classList[0] ? `.${el.classList[0]}` : ''}${el.getAttribute('role') ? `[${el.getAttribute('role')}]` : ''}`;
/** 접근 이름(이 앱이 쓰는 갈래 — aria-labelledby → aria-label → caption·legend) */
function nameOf(el: Element): string {
  const by = el.getAttribute('aria-labelledby');
  if (by) return by.split(/\s+/).map((id) => text(el.ownerDocument.getElementById(id))).join(' ').trim();
  const al = el.getAttribute('aria-label')?.trim();
  if (al) return al;
  if (el.localName === 'table') return text(el.querySelector(':scope > caption'));
  if (el.localName === 'fieldset') return text(el.querySelector(':scope > legend'));
  return '';
}
/** 그 역할이 담을 수 있는 자식 역할(WAI-ARIA 1.2 Required Owned Elements — 이 앱이 쓰는 것) */
const KIDS: Record<string, string[]> = {
  tablist: ['tab'],
  menu: ['menuitem', 'menuitemradio', 'menuitemcheckbox', 'separator', 'group'],
  tree: ['treeitem', 'group'],
  list: ['listitem'],
  listbox: ['option', 'group'],
  radiogroup: ['radio'],
};
/** 그 역할이 놓여야 하는 부모 역할(Required Context Role) */
const PARENT: Record<string, string[]> = {
  tab: ['tablist'],
  menuitem: ['menu', 'menubar', 'group'],
  menuitemradio: ['menu', 'menubar', 'group'],
  menuitemcheckbox: ['menu', 'menubar', 'group'],
  treeitem: ['tree', 'group'],
  listitem: ['list'],
  option: ['listbox', 'group'],
};
/** 이름이 있어야 하는 묶음·위젯 역할 */
const NAMED = new Set(['group', 'radiogroup', 'tablist', 'menu', 'tree', 'toolbar', 'listbox', 'dialog', 'table']);

/** 한 화면 상태의 표·묶음·목록·이름-값·ARIA 꼴을 본다 — 본 구조 수를 돌려준다 */
function audit(state: string, root: ParentNode, c: ReturnType<typeof checker>): number {
  let n = 0;
  // (가) 표: 머리·이름·줄 칸 수
  for (const t of root.querySelectorAll('table')) {
    n++;
    const heads = [...t.querySelectorAll('th')];
    const cols = t.querySelectorAll('thead th').length;
    c.see(`${state} 표 「${nameOf(t)}」: 머리(th) 없음`, heads.length > 0);
    c.see(`${state} 표(머리 「${heads.map(text).join('·')}」): 표 이름(caption·aria-labelledby) 없음`, !!nameOf(t));
    for (const th of heads) c.see(`${state} 표 머리 「${text(th)}」가 thead 밖인데 scope 없음`, !!th.closest('thead') || th.hasAttribute('scope'));
    for (const tr of t.querySelectorAll('tbody tr')) c.see(`${state} 표 줄 칸 ${tr.children.length}개 ≠ 머리 ${cols}개`, tr.children.length === cols);
  }
  // (라) 이름-값 짝: dl 안은 dt·dd(또는 그 짝을 담은 div), 짝마다 dt 다음 dd
  for (const dl of root.querySelectorAll('dl')) {
    n++;
    const seq = [...dl.children].flatMap((ch) => (ch.localName === 'div' ? [...ch.children] : [ch])).map((x) => x.localName);
    c.see(`${state} dl(${sig(dl.closest('section') ?? dl)}): 이름-값 짝 꼴이 아님(${seq.join(' ')})`, seq.length > 0 && /^(dt( dt)* dd( dd)* ?)+$/.test(`${seq.join(' ')} `));
    for (const div of [...dl.children].filter((x) => x.localName === 'div')) {
      const k = [...div.children].map((x) => x.localName).join('+');
      c.see(`${state} dl 줄 칸(${k})이 dt·dd 한 짝이 아님`, /^dt(\+dt)*(\+dd)+$/.test(k));
    }
  }
  // (다) 목록: 글머리표를 지운 ul·ol은 role=list(WebKit), 자식은 li
  for (const ul of root.querySelectorAll('ul, ol')) {
    n++;
    const bare = BULLETLESS.filter((s) => matches(ul, s));
    c.see(`${state} ${sig(ul)}: 글머리표를 지운 목록(${bare.join(', ')} — list-style: none)인데 role=list 없음`, !bare.length || ul.getAttribute('role') === 'list');
    c.see(`${state} ${sig(ul)}: li 밖 자식(${[...ul.children].filter((x) => x.localName !== 'li').map(sig).join(', ')})`, [...ul.children].every((x) => x.localName === 'li'));
  }
  // (마) ARIA 부모-자식 꼴·묶음 이름
  for (const el of root.querySelectorAll('[role], fieldset')) {
    const r = roleOf(el);
    const kids = KIDS[r];
    if (kids) {
      n++;
      const odd = [...el.children].filter((ch) => !kids.includes(roleOf(ch)));
      c.see(`${state} ${sig(el)} 「${nameOf(el)}」 안 맞지 않는 자식: ${odd.map(sig).join(', ')}`, odd.length === 0);
    }
    const up = PARENT[r];
    if (up) {
      const p = el.parentElement;
      c.see(`${state} ${sig(el)} 「${text(el).slice(0, 30)}」: 부모 역할 ${p ? roleOf(p) || p.localName : '없음'}(${up.join('·')}이어야)`, !!p && up.includes(roleOf(p)));
    }
    if (NAMED.has(r) && el.localName !== 'table') c.see(`${state} ${sig(el)}: 이름 없음`, !!nameOf(el));
  }
  // (나) 라디오는 이름 붙은 fieldset·radiogroup 안
  for (const r of root.querySelectorAll('input[type=radio]')) {
    n++;
    const box = r.closest('fieldset, [role=radiogroup]');
    c.see(`${state} 라디오 「${text(r.closest('label'))}」: 이름 붙은 fieldset·radiogroup 밖`, !!box && !!nameOf(box));
  }
  // (나)(다) 제목 아래 체크·단추 줄 무리(이미 이름 붙은 나무·메뉴·표·묶음 안은 뺌)는 그 절이 제목 이름의 group
  for (const sec of root.querySelectorAll('section')) {
    const items = [...sec.querySelectorAll('input[type=checkbox], input[type=radio], .plist > *, .scene-grid > *')].filter(
      (x) => !x.parentElement!.closest('[role=tree], [role=menu], table, fieldset') && x.parentElement!.closest('section, [role=group]') !== null && (x.parentElement!.closest('section, [role=group]:not(section)') === sec || x.closest('section') === sec),
    );
    const inner = items.filter((x) => !x.closest('[role=group]:not(section), [role=tree]'));
    if (inner.length < 2) continue;
    n++;
    const head = sec.querySelector(':scope > h2, :scope > h3');
    const why = `${state} 절 「${text(head)}」(체크·줄 ${inner.length}개)`;
    c.see(`${why}: 묶음 역할 없음(${roleOf(sec) || 'section — 이름 없으면 generic'})`, roleOf(sec) === 'group' || roleOf(sec) === 'region');
    c.see(`${why}: 묶음 이름 「${nameOf(sec)}」이 보이는 제목과 다름`, !!head && nameOf(sec) === text(head));
    // (바) 이름은 보이는 제목을 가리킨다(따로 단 글 없음 — 번역층이 제목을 옮기면 이름도 따라감)
    c.see(`${why}: 이름이 보이는 제목을 가리키지 않음(따로 단 글이면 다른 언어에서 남는다)`, !sec.hasAttribute('aria-label') && !!head?.id && sec.getAttribute('aria-labelledby') === head.id && !head.closest('[data-i18n-skip]'));
  }
  return n;
}

// ───────────────────────── 넓은 마우스 화면 흉내(context319 꼴) ─────────────────────────

const scr = { w: 1280, h: 800 };
function feature(f: string): boolean {
  const w = /^\(max-width:\s*([\d.]+)px\)$/.exec(f);
  if (w) return scr.w <= Number(w[1]);
  const h = /^\(max-height:\s*([\d.]+)px\)$/.exec(f);
  if (h) return scr.h <= Number(h[1]);
  return f === '(prefers-reduced-motion: reduce)';
}
const evalQuery = (q: string): boolean => q.split(',').some((alt) => alt.trim().split(/\s+and\s+/).every((f) => feature(f.trim())));
const fakeMql = (media: string): MediaQueryList =>
  ({
    media,
    get matches() {
      return evalQuery(media);
    },
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => true,
  }) as unknown as MediaQueryList;

const frames = new Map<number, FrameRequestCallback>();
let frameId = 0;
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
/** 조건이 설 때까지(마감 5초) */
async function until(ok: () => boolean, what: string): Promise<void> {
  await vi.waitFor(
    () => {
      if (!ok()) throw new Error(what);
    },
    { timeout: 5_000, interval: 5 },
  );
}

// ───────────────────────── 실제 앱 ─────────────────────────

type Tab = 'tags' | 'outline' | 'entity' | 'info';
interface Inner {
  doc: SkpDoc | null;
  viewer: { dispose(): void } | null;
  measureTool: { dispose(): void } | null;
  menu: HTMLElement | null;
  exportDialog: { isOpen: boolean; close(): void } | null;
  shortcutsClose: (() => void) | null;
  panel: { el: HTMLElement; show(d: SkpDoc | null): void };
  recentList: HTMLElement;
  recentCard: HTMLElement;
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  recentRow(e: RecentEntry, now: number): HTMLElement;
  toggleMoreMenu(): void;
  toggleThemeMenu(): void;
  closeMenu(): void;
  openShortcuts(): void;
  savePng(): void;
}
const SAMPLE = sampleSkpBytes(undefined, (s) => s);
const sampleDoc = (): SkpDoc => createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true, extras: true }), ms: 12 });

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;

async function showTab(tab: Tab): Promise<void> {
  const d = a.doc!;
  d.panelTab = tab;
  a.panel.show(d);
  await settle();
}
/** 패널의 묶음 절 이름(차례대로) */
const groups = (): string[] => [...a.panel.el.querySelectorAll('section[role=group]')].map(nameOf);

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — names316이 미리 받는 것과 같은 모듈, 모두 맨 위 곁효과 없음)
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
  for (const k of ['innerWidth', 'innerHeight'] as const) {
    const own = Object.getOwnPropertyDescriptor(window, k);
    Object.defineProperty(window, k, { configurable: true, get: () => (k === 'innerWidth' ? scr.w : scr.h) });
    undo.push(() => (own ? Object.defineProperty(window, k, own) : Reflect.deleteProperty(window, k)));
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  vi.stubGlobal('matchMedia', fakeMql);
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
  localStorage.removeItem(LAYOUT_KEY);
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  await settle();
});
afterAll(() => {
  a?.closeMenu();
  a?.measureTool?.dispose();
  a?.viewer?.dispose();
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  localStorage.removeItem(LAYOUT_KEY);
  for (const f of undo.splice(0).reverse()) f();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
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

describe('320차 (A) 실제 앱 — 표·묶음·목록·이름-값 줄의 역할·머리·이름과 ARIA 부모-자식 꼴', () => {
  it('처음 화면(최근 문서 둘)·모형 열림(태그·구성·정보·선택 탭)·장면 그림·메뉴 둘·단축키 창·그림 저장 창', async () => {
    const c = checker();
    const seen: Record<string, number> = {};
    c.see(`styles.css 글머리표를 지우는 선택자가 없음(시험 틀 — ${BULLETLESS.join(', ')})`, BULLETLESS.includes('.recent-list') && BULLETLESS.includes('.facts'));
    // 1. 처음 화면 + 최근 문서 두 줄(names316 꼴 — 저장소 없이 줄만)
    const now = Date.now();
    a.recentList.replaceChildren(a.recentRow({ id: 'a.skp:100', name: 'a.skp', size: 100, time: now }, now), a.recentRow({ id: 'b.skp:2048', name: 'b.skp', size: 2048, time: now - 60_000 }, now));
    a.recentCard.hidden = false;
    await settle();
    seen['처음 화면'] = audit('처음 화면', document, c);
    c.see(`처음 화면: 최근 문서·안내 목록이 role=list가 아님(${[...document.querySelectorAll('.start ul')].map(sig).join(', ')})`, [...document.querySelectorAll('.start ul')].map(sig).join(' ') === 'ul.recent-list[list] ul.facts[list]');
    a.recentList.replaceChildren();
    a.recentCard.hidden = true;
    // 2. 모형 열림 — 패널 탭 넷
    await a.setDoc(sampleDoc());
    await settle();
    a.setPanelOpen(true);
    const d = a.doc!;
    for (const tab of ['tags', 'outline', 'info', 'entity'] as const) {
      await showTab(tab);
      seen[`${tab} 탭`] = audit(`${tab} 탭`, document, c);
      if (tab === 'tags') {
        const want = [/^보기$/, /^단면 평면 \d+개$/, /^태그 \d+개$/, /^재질 \d+개$/];
        c.see(`태그·재질 탭 묶음 절(${groups().join(' | ')})이 보기·단면 평면·태그·재질 넷이 아님`, groups().length === want.length && want.every((re, i) => re.test(groups()[i] ?? '')));
      }
      if (tab === 'outline') {
        const t = a.panel.el.querySelector('table.ptable');
        c.see(`구성 탭 정의 표 이름(${t ? nameOf(t) : '표 없음'})이 절 제목이 아님`, !!t && /^컴포넌트 정의별 개수/.test(nameOf(t)) && nameOf(t) === text(t.closest('section')?.querySelector('h3')));
      }
      if (tab === 'info') c.see(`정보 탭 묶음 절(${groups().join(' | ')})에 장면 절이 없음`, groups().some((g) => /^장면 \d+개$/.test(g)) && d.pages.length >= 2);
    }
    // 3. 장면 목록을 읽지 못한 파일의 장면 그림 절(정보 탭 조각을 그 꼴 문서로 — 이 시험의 예제 문서는 꾸러미 그림을 풀지 않아 장면 그림 둘을 넣는다)
    const { infoSections } = await import('../../src/app/infotab');
    const host = document.body.appendChild(document.createElement('div'));
    const scenes = ['앞마당', '식탁'].map((name) => ({ name, url: 'data:,', path: `scene_thumbnails/${name}.png` }));
    const images: DocImages = { model: null, materials: new Map(), components: new Map(), scenes, skipped: 0, urls: [] };
    host.append(...infoSections({ ...d, pages: [], images }, () => {}));
    const pics = [...host.querySelectorAll('section[role=group]')].map(nameOf);
    c.see(`장면 그림 절(${pics.join(' | ')})이 묶음이 아님`, pics.some((g) => /^장면 그림 \d+개$/.test(g)) && host.querySelectorAll('figure.scene-card').length >= 2);
    seen['장면 그림'] = audit('장면 그림', host, c);
    host.remove();
    await showTab('tags');
    // 4. 메뉴 둘(보기 설정 — 켜고 끄기·하나 고르기 무리, 앱 설정 — 테마 라디오)
    for (const [label, open] of [
      ['보기 설정 메뉴', () => a.toggleMoreMenu()],
      ['앱 설정 메뉴', () => a.toggleThemeMenu()],
    ] as const) {
      open();
      await settle();
      c.see(`${label}가 열리지 않음`, !!a.menu);
      seen[label] = audit(label, document, c);
      a.closeMenu();
      await settle();
    }
    // 5. 단축키 창(dl — 키 ↔ 하는 일)·그림 저장 창(fieldset 크기 라디오)
    a.openShortcuts();
    await until(() => !!document.querySelector('.sc-box'), '단축키 창');
    await settle();
    seen['단축키 창'] = audit('단축키 창', document, c);
    c.see('단축키 창 dl이 없음', document.querySelectorAll('.sc-box dl').length >= 3);
    a.shortcutsClose?.();
    await settle();
    a.savePng();
    await until(() => !!a.exportDialog?.isOpen, '그림 저장 창');
    await settle();
    seen['그림 저장 창'] = audit('그림 저장 창', document, c);
    c.see('그림 저장 창 크기 라디오가 없음', document.querySelectorAll('.export-dialog fieldset input[type=radio]').length >= 1);
    a.exportDialog!.close();
    await settle();
    // 시험 틀: 상태마다 본 구조 수(너무 적으면 화면을 못 그린 것)
    for (const [k, v] of Object.entries(seen)) c.see(`${k}: 본 구조가 너무 적음(${v})`, v >= 3);
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
    expect(uncaught, '잡히지 않은 오류').toEqual([]);
  });
});

// ───────────────────────── (B) 워크플로 작업·단계 시간 한도 ─────────────────────────

/**
 * 320차 셈: 워크플로마다 최근 성공 실행 다섯(gh run list --status success --limit 5 · gh run view --json jobs)의 가장 긴 시간(초).
 * ci 47127752078·47123370138·47118017884·47109917166·47099730561 / deploy 47129249328·47123819984·47118295703·47110133193·47099917871 /
 * mobile 47127752379·47123370114·47118018267·47109916930·47099730672. deploy test는 PR 조각이 같은 트리에서 통과했으면 시험을 건너뛰어(315차) 최근 11초 —
 * 증명이 서지 않으면 PR 조각과 같은 시험을 돌리므로 PR 조각 가장 긴 51초로 셈한다. 새 작업·한도 단 단계는 이 표에 잰 값을 더한 뒤.
 * 340차 triage(조각 가르기 — 조각이 실패·취소된 실행에서만, 지난 30일 ci 실행 361에 실패 3)는 아직 돈 적이 없어 가장 긴 꼴로 어림: 작업 준비 약 5초 + 작업 목록 넷·쉼 셋
 * (RETRY_PAUSE 15초 × 3 = 45초) ≈ 60초 — 한도 5분(×5). 돈 뒤에는 잰 값으로 고친다.
 */
const RECENT: Record<string, { jobs: Record<string, number>; steps: Record<string, number> }> = {
  'ci.yml': { jobs: { test: 51, triage: 60 }, steps: { 'Note a failed main deploy': 3, 'Audit app bundle packages': 1 } },
  'deploy.yml': {
    jobs: { build: 23, test: 51, deploy: 41, 'baseline-reports': 78 },
    steps: {
      'Check whether a pull request already passed these test shards on this tree': 5,
      'Confirm the live site serves this build': 34,
      'Wait for mobile audit tools (Korean glyphs, lighthouse)': 37,
      'Measure the baseline cold mobile loads (three rounds)': 24,
    },
  },
  'mobile-validation.yml': { jobs: { 'validate-mobile': 70 }, steps: { 'Wait for mobile audit tools (Korean glyphs, lighthouse)': 9, 'Compare cold mobile loads': 23 } },
};

/** 워크플로 작업(jobs: 밑 두 칸 들여 쓴 이름)과 그 글 — shortcuts310 꼴 */
function jobs(src: string): { name: string; body: string }[] {
  const at = src.indexOf('\njobs:\n');
  const out: { name: string; body: string }[] = [];
  if (at < 0) return out;
  for (const line of src.slice(at + 7).split('\n')) {
    const m = /^ {2}([a-z][\w-]*):\s*$/.exec(line);
    if (m) out.push({ name: m[1]!, body: '' });
    else if (out.length) out[out.length - 1]!.body += `${line}\n`;
  }
  return out;
}

describe('320차 (B) 워크플로 셋 — 작업·단계 시간 한도 ≥ 최근 가장 긴 시간 × 2', () => {
  it('모든 작업에 한도가 있고, 작업과 한도를 단 단계마다 한도가 최근 가장 긴 시간의 두 배 이상이다(새 작업·단계는 표에 잰 값부터)', () => {
    const c = checker();
    let nj = 0;
    let ns = 0;
    for (const [f, want] of Object.entries(RECENT)) {
      const list = jobs(read(`.github/workflows/${f}`));
      c.see(`${f}: 표의 작업(${Object.keys(want.jobs).join('·')})과 워크플로 작업(${list.map((j) => j.name).join('·')})이 다름`, list.map((j) => j.name).join(' ') === Object.keys(want.jobs).join(' '));
      const named = new Set<string>();
      for (const j of list) {
        nj++;
        const lim = Number(/^ {4}timeout-minutes: (\d+)\s*$/m.exec(j.body)?.[1] ?? 0);
        const max = want.jobs[j.name];
        c.see(`${f} ${j.name}: 작업 한도 없음(기본 360분)`, lim > 0);
        c.see(`${f} ${j.name}: 표에 최근 가장 긴 시간이 없음`, max !== undefined);
        if (lim && max !== undefined) c.see(`${f} ${j.name}: 한도 ${lim}분 < 최근 가장 긴 ${max}초 × 2`, lim * 60 >= 2 * max);
        for (const step of j.body.split(/^ {6}- /m).slice(1)) {
          const sl = Number(/^ {8}timeout-minutes: (\d+)\s*$/m.exec(step)?.[1] ?? 0);
          if (!sl) continue;
          ns++;
          const name = /^name: (.+)$/m.exec(step)?.[1]?.trim() ?? step.split('\n')[0]!.trim();
          named.add(name);
          const sm = want.steps[name];
          c.see(`${f} ${j.name} 「${name}」: 한도 단 단계인데 표에 최근 가장 긴 시간이 없음`, sm !== undefined);
          if (sm !== undefined) c.see(`${f} ${j.name} 「${name}」: 단계 한도 ${sl}분 < 최근 가장 긴 ${sm}초 × 2`, sl * 60 >= 2 * sm);
          if (lim) c.see(`${f} ${j.name} 「${name}」: 단계 한도 ${sl}분이 작업 한도 ${lim}분 이상`, sl < lim);
        }
      }
      for (const s of Object.keys(want.steps)) c.see(`${f}: 표의 단계 「${s}」에 한도가 없거나 이름이 바뀜`, named.has(s));
    }
    c.see(`시험 틀: 작업 ${nj}개(ci 2·deploy 4·mobile 1 — 일곱이어야, 340차 triage)·한도 단 단계 ${ns}개(여덟이어야)`, nj === 7 && ns === 8);
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
  });
});
