// @vitest-environment jsdom
/**
 * 327차: 링크·단추 목적 감사(WCAG 2.4.4 링크 목적 + 3.2.5 새 창 예고는 AAA 판단 거리 — NC 313차와 같은 주제). 화면 낭독기 사용자는 링크 목록으로
 * 쪽을 훑는다 — 「여기」·「자세히」·「더 보기」처럼 글만으로 어디로 가는지 모르는 링크는 쓸모가 없고, 말없이 새 창으로 가면 길을 잃는다.
 * (가) 링크 글: 앱의 모든 a[href](건너뛰기·로고·제목 막대 둘·시작 화면 바닥 둘)의 접근 이름이 비지 않고 목적 없는 낱말만이 아니다
 * (나) 같은 이름 · 다른 곳 0(상태를 가로질러)
 * (다) target=_blank면 rel에 noopener — 새 창 예고(「(새 창)」)는 AAA라 단언하지 않고 셈만(바닥 두 링크 — 판단 거리, progress.md)
 * (라) href="#"는 쪽 안 옮김인 건너뛰기 링크뿐, javascript:·window.open·location.href 대입 0(링크처럼 쓰는 단추 0)
 * (마) 다섯 언어: 링크 글·이름 원문이 사전 넷에 있고, 번역도 목적 없는 낱말만이 아니며 새 창 예고를 품는다
 * 판정 표: .runtime/r327/progress.md. 실제 앱(nontext326 꼴 — 가짜 WebGL2·그림 틀). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { catalogs } from '../../site/i18n.mjs';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
const HANGUL = /[가-힣]/;

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}

/** 언어마다 글만으로는 목적을 모르는 낱말(새 창 예고 괄호·문장 부호를 뗀 뒤 통째로 맞으면 어김) */
const GENERIC: Record<string, RegExp> = {
  ko: /^(여기|이곳|이것|자세히|자세히 보기|더 보기|더보기|링크|클릭|이동|보기|열기|바로 가기)$/,
  en: /^(here|click here|more|read more|learn more|link|details|this|open)$/i,
  ja: /^(こちら|ここ|詳細|もっと見る|リンク|開く)$/,
  'zh-CN': /^(这里|点击这里|更多|详情|链接|打开)$/,
  de: /^(hier|mehr|weiterlesen|link|details|öffnen)$/i,
};
/** 언어마다 새 창 예고 */
const NEW_WINDOW: Record<string, RegExp> = { ko: /새 창/, en: /new window/i, ja: /新しいウィンドウ/, 'zh-CN': /新窗口/, de: /neues Fenster/i };
const bare = (s: string): string =>
  s
    .replace(/\s*[(（][^()（）]*[)）]\s*$/, '')
    .replace(/[\s·.,:;!?…]+/g, ' ')
    .trim();
const purposeless = (lang: string, s: string): boolean => !/\p{L}/u.test(bare(s)) || GENERIC[lang]!.test(bare(s));

/** 앱 링크 글·이름·풀이 원문과 정적 소개 링크 글(사전 넷에 있어야 한다) */
const LINK_KEYS = [
  '본문으로 건너뛰기',
  'OpenCAD SketchUp 뷰어',
  'SketchUp 뷰어',
  'OpenCAD SketchUp 뷰어 처음 화면',
  'OpenCAD 도구',
  'OpenCAD 도구 목록',
  'OpenCAD 도구 목록(새 창)',
  'GitHub 소스 코드',
  'GitHub 소스 코드(새 창)',
  'OpenCAD 오픈소스 프로젝트(MIT) ·',
  'OpenCAD SketchUp 뷰어 사용법·지원 범위',
  '개발자 포트폴리오',
  '무료 온라인 스케치업 뷰어로 SKP 파일 열기',
  'OpenCAD 무료 DWG·DXF 캐드',
  // SKP STL 변환 쪽: 앱 뿌리 정적 첫 화면의 「도구: SKP STL 변환」 줄(앱 안 도구 쪽 skp-stl-converter/ — 같은 창, 링크 글이 목적지 이름)
  'SKP STL 변환',
];

describe('327차 소스 글 — (라) 링크처럼 쓰는 단추 0, 정적 소개 링크, (마) 사전 넷', () => {
  it('src/app에 window.open·javascript:·location.href 대입 0, 정적 소개 링크는 목적 글·같은 창, 링크 원문 번역은 목적·새 창 예고를 지킨다', () => {
    const c = checker();
    for (const f of readdirSync(join(ROOT, 'src/app')).filter((n) => n.endsWith('.ts'))) {
      const src = read(`src/app/${f}`);
      for (const [what, re] of [
        ['window.open(', /window\.open\(/g],
        ['javascript:', /javascript:/g],
        ['location.href 대입', /location\.href\s*=[^=]/g],
      ] as const)
        c.see(`(라) src/app/${f}: ${what} ${src.match(re)?.length}`, !re.test(src));
    }
    const page = new DOMParser().parseFromString(read('index.html'), 'text/html');
    const intro = [...page.querySelectorAll<HTMLAnchorElement>('a[href]')];
    // SKP STL 변환 쪽: 「도구:」 줄 링크 하나를 더해 6 → 7
    c.see(`시험 틀: 정적 소개 링크 ${intro.length}(일곱)`, intro.length === 7);
    for (const l of intro) {
      const t = l.textContent?.trim() ?? '';
      c.see(`(가) index.html 링크 「${t}」 목적 없는 글`, !purposeless('ko', t));
      c.see(`(가) index.html 링크 「${t}」 원문이 LINK_KEYS 밖`, LINK_KEYS.includes(t) || !HANGUL.test(t));
      c.see(`(다) index.html 링크 「${t}」 target=${l.target} rel=${l.rel}`, l.target !== '_blank' || /\bnoopener\b/.test(l.rel));
    }
    for (const lang of ['en', 'ja', 'zh-CN', 'de'] as const)
      for (const k of LINK_KEYS) {
        const v = (catalogs[lang] as Record<string, string>)[k];
        c.see(`(마) ${lang} ${k} → ${v}`, !!v && !HANGUL.test(v) && !purposeless(lang, v));
        if (NEW_WINDOW.ko!.test(k)) c.see(`(마) ${lang} ${k} → ${v} — 새 창 예고 빠짐`, !!v && NEW_WINDOW[lang]!.test(v));
      }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀(nontext326 꼴) ─────────────────────────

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
  panel: { el: HTMLElement; show(d: SkpDoc | null): void };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  setPanelOpen(on: boolean): void;
  stopSlideshow(): void;
  openShortcuts(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);

/** 숨긴 갈래(aria-hidden)를 뺀 글 */
function textOf(el: Element): string {
  let out = '';
  for (const n of el.childNodes) {
    if (n.nodeType === 3) out += n.textContent ?? '';
    else if (n.nodeType === 1 && (n as Element).getAttribute('aria-hidden') !== 'true') out += textOf(n as Element);
  }
  return out;
}
/** 링크의 접근 이름(aria-labelledby → aria-label → 글 → title) */
function nameOf(el: Element): string {
  const by = el.getAttribute('aria-labelledby');
  if (by) return by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
  return el.getAttribute('aria-label')?.trim() || textOf(el).replace(/\s+/g, ' ').trim() || el.getAttribute('title')?.trim() || '';
}
/** 보이는(hidden·inert·aria-hidden 밖) 것 */
const shown = (el: Element): boolean => !el.closest('[hidden], [inert], [aria-hidden="true"]');

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let dispose: (() => void) | undefined;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — nontext326과 같은 모듈 + 바로 가기 창, 맨 위 곁효과 없음)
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
  // 넓은 마우스 화면(어느 질의도 맞지 않음)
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
  const root = document.body.appendChild(document.createElement('div'));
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

describe('327차 실제 앱 — 모든 a[href]의 이름이 목적을 말하고, 새 창이면 noopener, 같은 이름은 같은 곳', () => {
  it('첫 화면 · 문서를 연 화면 · 바로 가기 창 · 정보 탭', async () => {
    const c = checker();
    const errs = uncaught.length;
    const tally: string[] = [];
    /** 이름 → 가는 곳(상태를 가로질러 — (나)) */
    const where = new Map<string, Set<string>>();
    const take = (state: string): HTMLAnchorElement[] => {
      const all = [...document.body.querySelectorAll<HTMLAnchorElement>('a[href]')];
      const seen = all.filter(shown);
      let blank = 0;
      let told = 0;
      for (const l of all) {
        const name = nameOf(l);
        const href = l.getAttribute('href') ?? '';
        const at = `${state}: 링크 「${name}」(${l.className || 'class 없음'}) → ${href}`;
        c.see(`${at} — (가) 이름 없음·목적 없는 낱말만`, !!name && !purposeless('ko', name));
        c.see(`${at} — (라) javascript: 주소`, !/^\s*javascript:/i.test(href));
        c.see(`${at} — (라) href="#"는 쪽 안 옮김 건너뛰기 링크만`, href !== '#' || l.classList.contains('skip-link'));
        if (l.target === '_blank') {
          blank++;
          if (NEW_WINDOW.ko!.test(name)) told++;
          c.see(`${at} — (다) 새 창인데 rel 「${l.rel}」에 noopener 없음`, /\bnoopener\b/.test(l.rel));
        }
        if (name) where.set(name, (where.get(name) ?? new Set()).add(l.href));
      }
      // (라) 링크 역할을 단 다른 요소·주소 없는 a(단추처럼 쓰는 링크) 0
      c.see(`${state}: role=link 요소 ${document.body.querySelectorAll('[role="link"]').length}`, !document.body.querySelector('[role="link"]'));
      c.see(`${state}: href 없는 a ${document.body.querySelectorAll('a:not([href])').length}`, !document.body.querySelector('a:not([href])'));
      tally.push(`${state} 링크 ${all.length}(보임 ${seen.length})·새 창 ${blank}(예고 ${told})`);
      return seen;
    };

    // 1. 첫 화면(문서 없음): 건너뛰기·로고·제목 막대 둘·시작 화면 바닥 둘
    const first = take('첫 화면');
    c.see(`시험 틀: 첫 화면 보이는 링크 ${first.length}(여섯) ${first.map(nameOf).join(' | ')}`, first.length === 6);

    // 2. 문서를 연 화면
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    const d = createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    await a.setDoc(d);
    a.setPanelOpen(true);
    d.panelTab = 'tags';
    a.panel.show(d);
    await settle();
    const doc = take('문서를 연 화면');
    c.see(`시험 틀: 문서 화면 보이는 링크 ${doc.length}(넷 넘게 — 건너뛰기·로고·제목 막대 둘)`, doc.length >= 4);

    // 3. 바로 가기 창(문서 위): 열어 세고 ✕로 닫는다
    a.openShortcuts();
    await until(() => !!document.querySelector('.sc-box'), '바로 가기 창');
    take('바로 가기 창');
    (document.querySelector('.sc-box .sc-head .icon-btn') as HTMLButtonElement | null)?.click();
    await settle();
    c.see(`시험 틀: 바로 가기 창 닫힘 ${!document.querySelector('.sc-box')}`, !document.querySelector('.sc-box'));

    // 4. 정보 탭
    d.panelTab = 'info';
    a.panel.show(d);
    await settle();
    take('정보 탭');
    c.see(`시험 틀: 정보 탭 장면 칸 ${!!a.panel.el.querySelector('.scene-grid')}`, !!a.panel.el.querySelector('.scene-grid'));

    // (나) 같은 이름 · 다른 곳 0
    for (const [name, hrefs] of where) c.see(`(나) 이름 「${name}」이 다른 곳 ${hrefs.size}: ${[...hrefs].join(' · ')}`, hrefs.size === 1);

    expect(c.bad, `어긴 것 ${c.bad.length} · 셈 ${tally.join(' / ')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
