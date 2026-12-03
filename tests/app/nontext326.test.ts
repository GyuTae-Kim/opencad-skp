// @vitest-environment jsdom
/**
 * 326차: 글 아닌 내용 대체 감사(WCAG 1.1.1 — NC 312차와 같은 주제). 화면 낭독기 사용자는 그림을 볼 수 없다 — 뜻 있는 그림(3D 캔버스·장면 그림·
 * 재질 견본·태그 색)에 대체 글이 없으면 무엇인지 모르고, 꾸밈 그림(단추 안 아이콘)이 숨겨지지 않으면 「그림, 그림…」을 들으며 헤맨다.
 * (가) 꾸밈 아이콘: 아이콘 한 틀(dom.ts icon)이 aria-hidden, 이름 있는 단추·링크·탭·메뉴 항목 안 그림은 모두 숨김(aria-hidden·alt="")
 * (나) 뜻 있는 그림: 태그 색 칸은 그림 역할 + 이름 = 그 색 값(사전 밖 글 없이 — 「태그 색」은 풀이로 남아 설명), 재질 견본은 옆 이름 글
 * (다) 3D 캔버스: 이름(코어 「3D 보기」 — 316차 이름 판정 그대로), 코어 덧그림·뷰 큐브 캔버스는 셈 밖(코어 몫)
 * (라) 장면 그림·정의 미리보기는 alt=""(옆 이름 글), 모형 미리보기는 alt 이름
 * (마) CSS 가상 글·배경 그림으로 뜻을 전하는 곳: 사이 점·고른 언어 ✓(aria-checked)뿐, url( 0
 * (바) 다섯 언어: 쓰는 원문(태그 색·모형 미리보기·3D 보기)이 사전 넷에 있다
 * 판정 표: .runtime/r326/progress.md. 실제 앱(consistent324 꼴 — 가짜 WebGL2·그림 틀). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { catalogs } from '../../site/i18n.mjs';
import { readSkpImages, skpToScene } from '../../src/index';
import { createDoc, docImages, type SkpDoc } from '../../src/app/doc';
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

describe('326차 소스 글 — (가) 아이콘 한 틀, (마) CSS 가상 글·배경 그림, (바) 사전 넷', () => {
  it('아이콘 한 틀은 숨김, CSS 가상 글은 꾸밈 사이 점·고른 언어 ✓뿐이고 배경 그림 0, 쓰는 원문은 사전 넷에 있다', () => {
    const c = checker();
    c.see('(가) dom.ts icon() — svg에 aria-hidden="true" focusable="false"', /<svg class="ico"[^`]*aria-hidden="true" focusable="false">\$\{body\}<\/svg>`/.test(read('src/app/dom.ts')));
    const css = read('src/app/styles.css');
    const said = [...css.matchAll(/([^{}\n]+)\{[^{}]*?content:\s*('[^']*'|"[^"]*")/g)].map((m) => [m[1]!.trim(), m[2]!] as const).filter(([, v]) => v.length > 2);
    c.see(`(마) 빈 글 아닌 CSS 가상 글 ${JSON.stringify(said)}(사이 점·aria-checked ✓뿐)`, JSON.stringify(said) === JSON.stringify([['.mb-fact + .mb-fact::before', "' · '"], ['.language-list button[aria-checked="true"]::after', "'✓'"]]));
    c.see(`(마) CSS 배경 그림 url( ${css.match(/url\(/g)?.length ?? 0}`, !/url\(/.test(css));
    for (const lang of ['en', 'ja', 'zh-CN', 'de'] as const)
      for (const k of ['태그 색', '{0} 모형 미리보기(파일 안 그림)', '3D 보기']) {
        const v = (catalogs[lang] as Record<string, string>)[k];
        c.see(`(바) ${lang} ${k} → ${v}`, !!v && !HANGUL.test(v));
      }
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀(consistent324 꼴) ─────────────────────────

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
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);

/** 그림의 접근 이름(aria-labelledby → aria-label → img alt → svg 안 title) */
function nameOf(el: Element): string {
  const by = el.getAttribute('aria-labelledby');
  if (by) return by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
  const al = el.getAttribute('aria-label')?.trim();
  if (al) return al;
  if (el.localName === 'img') return el.getAttribute('alt')?.trim() ?? '';
  if (el.localName === 'svg') return el.querySelector(':scope > title')?.textContent?.trim() ?? '';
  return '';
}

type Verdict = '숨김' | '꾸밈' | '이름' | '옆 글' | '코어' | '어김';
/** 그림 하나의 판정과 근거 */
function judge(el: Element): [Verdict, string] {
  // 코어 덧그림·뷰 큐브 캔버스(코어 몫 — 앱이 주는 이름·설명만 앱 몫)
  if (el.closest('.v3d') && !el.matches('canvas.v3d-gl')) return ['코어', el.getAttribute('class') ?? ''];
  if (el.closest('[aria-hidden="true"]')) return ['숨김', ''];
  const role = el.getAttribute('role');
  if (role === 'presentation' || role === 'none') return ['숨김', role];
  // (나) 태그 색 칸: 그림 역할 + 이름 = 칠한 색 값, 풀이 「태그 색」(설명)
  if (el.matches('.swatch.tag')) {
    const name = nameOf(el);
    const ok = role === 'img' && !!name && el.getAttribute('style') === `background:${name}` && el.getAttribute('title') === '태그 색';
    return ok ? ['이름', name] : ['어김', `태그 색 칸 — 역할 ${role}·이름 「${name}」·칠 ${el.getAttribute('style')}(색 값이 글로 없음)`];
  }
  if (el.localName === 'img' && el.getAttribute('alt') === '') return ['꾸밈', 'alt=""'];
  const n = nameOf(el);
  if (n) return ['이름', n];
  // 재질 색 견본(역할 없는 빈 span — 읽히지 않음)은 옆 재질 이름 글이 그 견본의 뜻(선택 탭에 「색 RGB …」 글)
  if (el.matches('span.swatch:not([role])')) {
    const t = el.parentElement?.querySelector(':scope > .name')?.textContent?.trim();
    if (t) return ['옆 글', t];
  }
  return ['어김', `이름도 숨김도 없음 — ${el.localName}.${el.getAttribute('class') ?? ''}`];
}

/** 이름이 있는 누를 칸(단추·링크·탭·메뉴 항목·나무 줄) */
const NAMED = 'button, a[href], [role=tab], [role^=menuitem], [role=treeitem]';
const PICS = 'svg, img, canvas, [role=img], .swatch';
/** 그림 자리 글(그림 꼴 · 가장 가까운 SVG 밖 class 있는 조상) */
const where = (el: Element): string => {
  let host = el.parentElement;
  while (host && (host.closest('svg') || !host.getAttribute('class'))) host = host.parentElement;
  return `${el.localName}.${el.getAttribute('class') ?? ''}${host ? ` in .${host.getAttribute('class')!.split(/\s+/)[0]}` : ''}`;
};

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let dispose: (() => void) | undefined;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — consistent324와 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [import('../../src/app/measure'), import('../../src/app/dimmarks'), import('../../src/app/release'), import('../../src/app/attrview'), import('../../src/app/picklist'), import('../../src/app/scenecam')]) await m;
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
  // 문서 그림 주소는 가짜(그림을 받지 않는다), 거두기는 아무것도 안 함
  const u = URL as unknown as Record<string, unknown>;
  const urls = [u.revokeObjectURL];
  u.revokeObjectURL = (): void => undefined;
  undo.push(() => ([u.revokeObjectURL] = urls));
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

describe('326차 실제 앱 — 모든 svg·img·canvas·그림 역할·견본은 숨김이거나 이름(옆 글)이 있고, 이름 있는 칸 안 그림은 숨김', () => {
  it('첫 화면 · 문서(태그·재질 탭·장면 탭 띠·3D 캔버스) · 정보 탭(모형·장면 그림) · 구성 탭(정의 미리보기)', async () => {
    const c = checker();
    const errs = uncaught.length;
    const tally: string[] = [];
    const take = (state: string): Map<string, number> => {
      const count = new Map<string, number>();
      for (const el of document.body.querySelectorAll(PICS)) {
        const [v, why] = judge(el);
        count.set(v, (count.get(v) ?? 0) + 1);
        const kind = el.matches('.swatch') ? '견본' : el.localName;
        count.set(kind, (count.get(kind) ?? 0) + 1);
        c.see(`${state}: ${where(el)} — ${why}`, v !== '어김');
      }
      // 이름 있는 칸 안 그림은 숨김(꾸밈) — 이름에 그림 이름이 섞이거나 「그림」을 따로 듣지 않게
      for (const btn of document.body.querySelectorAll(NAMED)) {
        const name = (btn.getAttribute('aria-label') || btn.textContent || btn.getAttribute('title') || '').trim();
        if (!name) continue;
        for (const pic of btn.querySelectorAll('svg, img, canvas, [role=img]')) {
          const [v] = judge(pic);
          c.see(`${state}: 이름 있는 칸 「${name.slice(0, 30)}」 안 ${where(pic)} — 숨김 아님(${v})`, v === '숨김' || v === '꾸밈');
        }
      }
      tally.push(`${state} ${[...count].map(([k, n]) => `${k} ${n}`).join('·')}`);
      return count;
    };

    // 1. 첫 화면(문서 없음)
    const first = take('첫 화면');
    c.see(`시험 틀: 첫 화면 svg ${first.get('svg') ?? 0}(열 넘게)`, (first.get('svg') ?? 0) > 10);

    // 2. 문서를 연 화면 — 그림(모형 미리보기·무늬·정의·장면 그림)은 꾸러미에서 가짜 주소로(앱의 Blob 주소 대신)
    expect(await a.ensureViewer()).toBe(true);
    await until(() => !!a.measureTool, '측정 도구를 만드는 중');
    let n = 0;
    const images = readSkpImages(SAMPLE);
    const d = createDoc(SAMPLE_NAME, SAMPLE.length, { scene: skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true }), ms: 12 });
    await a.setDoc(d);
    d.images = docImages(images, () => `blob:r326/${++n}`);
    a.setPanelOpen(true);
    d.panelTab = 'tags';
    a.panel.show(d);
    await settle();
    const doc = take('문서·태그·재질 탭');
    const tags = [...a.panel.el.querySelectorAll('.swatch.tag')];
    c.see(`시험 틀: 태그 색 칸 ${tags.length}(다섯)·무늬 견본 ${a.panel.el.querySelectorAll('img.swatch.tex').length}·색 견본 ${a.panel.el.querySelectorAll('span.swatch:not(.tag):not(.sec)').length}·장면 탭 ${document.querySelectorAll('.scene-tab').length}`, tags.length === 5 && a.panel.el.querySelectorAll('img.swatch.tex').length > 0 && a.panel.el.querySelectorAll('span.swatch:not(.tag):not(.sec)').length > 0 && document.querySelectorAll('.scene-tab').length === 4);
    const cv = a.viewer!.canvas;
    c.see(`(다) 3D 캔버스 이름 「${nameOf(cv)}」·판정 ${judge(cv).join(' ')}`, cv.matches('canvas.v3d-gl') && judge(cv)[0] === '이름' && nameOf(cv) === '3D 보기');
    c.see(`시험 틀: 문서 화면 캔버스 ${doc.get('canvas') ?? 0}(3D·코어 덧그림·뷰 큐브)`, (doc.get('canvas') ?? 0) >= 2);

    // 3. 정보 탭 — 모형 미리보기(alt 이름)·장면 그림(alt="" — 카드 글이 장면 이름)
    d.panelTab = 'info';
    a.panel.show(d);
    await settle();
    take('정보 탭');
    const thumb = a.panel.el.querySelector('img.model-thumb');
    const cards = [...a.panel.el.querySelectorAll('.scene-card img')];
    c.see(`(라) 모형 미리보기 alt 「${thumb?.getAttribute('alt')}」`, thumb?.getAttribute('alt') === `${SAMPLE_NAME} 모형 미리보기(파일 안 그림)`);
    c.see(`(라) 장면 그림 ${cards.length}(둘) — 모두 alt=""·카드 글 장면 이름`, cards.length === 2 && cards.every((i) => i.getAttribute('alt') === '' && !!i.closest('.scene-card')?.querySelector('.scene-name')?.textContent?.trim()));

    // 4. 구성 탭 — 정의 미리보기(alt="" — 단추 글이 정의 이름)
    d.panelTab = 'outline';
    a.panel.show(d);
    await settle();
    take('구성 탭');
    const defs = [...a.panel.el.querySelectorAll('.def-cell img.thumb')];
    c.see(`(라) 정의 미리보기 ${defs.length}(하나 넘게) — alt=""·단추 글 정의 이름`, defs.length > 0 && defs.every((i) => i.getAttribute('alt') === '' && !!i.closest('.def-cell')?.textContent?.trim()));

    expect(c.bad, `어긴 것 ${c.bad.length} · 셈 ${tally.join(' / ')}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
