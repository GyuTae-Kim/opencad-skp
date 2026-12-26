// @vitest-environment jsdom
/**
 * 252차: 문서 제목·페이지 언어·부분 언어(WCAG 2.4.2·3.1.1·3.1.2 — STEP 249·DWG 361·NC 235차와 같은 일).
 * 실제 앱 틀(SkpViewerApp.mount)과 번역층(installLocalization — main.ts처럼 앱 loadFailed를 넘김)을 쪽마다 새로 세운다: 정적 쪽처럼 그 쪽 언어의 html lang·사이트 제목을 먼저 두고
 * (다른 언어 쪽 경로 /en/·주소 인자 ?lang=), 언어를 바꾼 뒤 열기·열기 실패·연 뒤 언어 바꾸기마다 document.title과 html lang이 그 언어인지,
 * 제목 쓰기가 끝나는지(한 걸음에 쓰기 수 — 상한을 넘으면 번역층을 떼어 고리를 끊는다, 시험이 멈추지 않게) 본다.
 * 열기는 앱 setDoc이 쓰는 제목 꼴 그대로 쓴다(3D 보기 없이 — 그 줄이 setDoc의 한 자리임은 아래 소스 글 시험이 본다). 파일 이름은 셈 밖(언어를 알 수 없음 — translate="no").
 * 사전을 받지 못하는 첫 시험은 이 파일 맨 앞(번역기에 그 사전이 아직 없을 때 — 브라우저와 같게, 머리에서 확인)이다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fastClosest } from './fast-closest';

// 366차(시간만 — 시험·단언 그대로): 이 파일 동안만 jsdom closest를 matches 오르기로 하고 같은 DOM 판 동안 답을 기억한다(번역층이 언어를 바꿀 때마다
// 글 마디마다 부르는 closest의 선택자 다시 풀기 — 275·276·279차 uilang 꼴, tests/app/fast-closest.ts)
fastClosest({ memo: true });

type AppModule = typeof import('../../src/app/app');
type I18nModule = typeof import('../../src/app/i18n');
/** 시험에서 보는 앱 안쪽 */
interface Inner {
  els: { notice: HTMLElement };
  openFile(file: File): Promise<void>;
}

const read = (f: string): string => readFileSync(resolve(__dirname, '../..', f), 'utf8');
const META = JSON.parse(read('site/metadata.json')) as { title: string; siteName: string };
const CODES = ['en', 'ja', 'zh-CN', 'de'] as const;
type Code = 'ko' | (typeof CODES)[number];
/** 사전(앱 번역기를 거치지 않고 파일 그대로 — 기대 값) */
const CAT = Object.fromEntries(CODES.map((c) => [c, JSON.parse(read(`site/locales/${c}.json`)) as Record<string, string>])) as Record<(typeof CODES)[number], Record<string, string>>;
const tr = (text: string, code: Code): string => (code === 'ko' ? text : CAT[code][text]!);
/** 그 언어 사이트 제목(정적 쪽 제목 — check:i18n이 쪽마다 견주는 값) */
const siteTitle = (code: Code): string => tr(META.title, code);
/** 파일 이름(셈 밖 — 한글이어도 그대로 남아야 한다) */
const NAME = '집 모형.skp';
/** 그 언어로 연 문서 제목(앱 setDoc 꼴 — 앱 이름만 그 언어) */
const docTitle = (code: Code): string => `${NAME} - ${tr(META.siteName, code)}`;

/** 받는 모듈이 던진다(브라우저가 조각을 받지 못한 꼴의 글 — loadfail228 꼴) */
const fail = (name: string) => (): never => {
  throw new TypeError(`Failed to fetch dynamically imported module: http://x/assets/${name}-x.js`);
};

let mod: AppModule;
let i18n: I18nModule;
let core: typeof import('../../site/i18n-core.mjs');
beforeAll(async () => {
  vi.resetModules();
  // 첫 시험(다른 언어 쪽에서 그 사전을 받지 못함)만 쓰는 가짜 — 그 describe가 끝에 푼다
  vi.doMock('../../site/locales/en.json', fail('en'));
  mod = await import('../../src/app/app');
  i18n = await import('../../src/app/i18n');
  core = await import('../../site/i18n-core.mjs');
});

let dispose: (() => void) | undefined;
let counter: MutationObserver | undefined;
let writes = 0;
/** 상한: 한 걸음의 제목 쓰기가 이를 넘으면 고리로 보고 번역층을 뗀다 */
const CAP = 40;
afterEach(() => {
  counter?.disconnect();
  counter = undefined;
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.restoreAllMocks();
});
/** 번역층을 뗀다(고리 끊기 — 뒤 afterEach가 다시 떼지 않게) */
const stop = (): void => {
  const d = dispose;
  dispose = undefined;
  d?.();
};
/** 지난번부터 이 걸음까지의 제목 쓰기 수(document.title을 쓰면 같은 글이어도 <title> 자식 바뀜 기록 하나 — DOM 규칙) */
function take(): number {
  writes += counter!.takeRecords().filter((r) => r.target.nodeName === 'TITLE').length;
  const n = writes;
  writes = 0;
  return n;
}

/** 번역층·다시 그리기를 기다린다: DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초(uilang238 tick 꼴 — 공용 규칙 13번) */
async function tick(): Promise<void> {
  let changed = false;
  const watcher = new MutationObserver(() => {
    changed = true;
  });
  watcher.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watcher.disconnect();
  }
}
/** 조건을 시간으로 기다린 뒤 번역층을 기다린다(마감 5초 — 지나면 던진다) */
async function until(ok: () => boolean, ms = 5000): Promise<void> {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10));
  if (!ok()) throw new Error(`${ms} ms 안에 기다린 일이 일어나지 않음: ${String(ok)}`);
  await tick();
}
/** 공용 언어 메뉴로 바꾼다(사전을 받은 뒤 앱 languagechange까지) */
async function choose(code: Code): Promise<void> {
  document.querySelector<HTMLButtonElement>(`.language-list [data-language="${code}"]`)!.click();
  await until(() => document.documentElement.lang === code);
}
/** 지금 제목·html lang과 이 걸음의 쓰기 수 */
const now = (): [string, string, number] => [document.title, document.documentElement.lang, Math.min(take(), CAP + 1)];

/**
 * 정적 쪽(staticLang 언어의 html lang·사이트 제목 — 빌드한 다섯 언어 쪽) 주소 path에서 앱 틀을 붙이고 main.ts처럼 번역층을 건다.
 * 제목 쓰기 수는 번역층을 걸기 전부터 센다
 */
async function page(path: string, staticLang: Code): Promise<Inner> {
  history.replaceState(null, '', path);
  document.documentElement.lang = staticLang;
  document.title = siteTitle(staticLang);
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new mod.SkpViewerApp(root);
  app.mount();
  writes = 0;
  counter = new MutationObserver((records) => {
    writes += records.filter((r) => r.target.nodeName === 'TITLE').length;
    if (writes > CAP) stop();
  });
  counter.observe(document.head, { subtree: true, childList: true, characterData: true });
  dispose = await i18n.installLocalization(root, (...a) => app.loadFailed(...a));
  await tick();
  return app as unknown as Inner;
}
/** 앱이 문서를 열어 보일 때 쓰는 제목(setDoc — 소스 글 시험이 같은 줄을 본다) */
async function open(): Promise<void> {
  document.title = `${NAME} - ${mod.APP_TITLE}`;
  await tick();
}
/**
 * 열기 실패(해석 워커를 띄우지 못함 — 알림만, 열려 있던 문서는 그대로). 527차: 전에는 이 뷰어가 열지 않던 큰 파일(1.5 GiB 넘음)로 실패시켰다 —
 * 이제 크기로 거절하지 않아 워커를 만들지 못하는 길(client.ts send — 「"이름" 파일을 열지 못했습니다」)로
 */
async function openFails(a: Inner): Promise<void> {
  vi.stubGlobal(
    'Worker',
    class {
      constructor() {
        throw new Error('Worker unavailable');
      }
    },
  );
  try {
    await a.openFile(new File(['x'], '못 여는 파일.skp'));
    await tick();
  } finally {
    vi.unstubAllGlobals();
  }
  expect(a.els.notice.hidden).toBe(false);
}

describe('252차: 다른 언어 쪽에서 그 사전을 받지 못하면(한국어로 세움 — 228차 길)', () => {
  afterAll(() => {
    vi.doUnmock('../../site/locales/en.json');
  });

  it('제목도 한국어 사이트 제목(전에는 정적 쪽 영어 제목이 남고, 뒤에 고른 일본어에도 영어로 남았다), 알림의 언어 원어 이름 조각에 그 언어(lang) — 받으면 그 언어 제목', async () => {
    // 번역기에 영어 사전이 아직 없다(정적 쪽 영어 제목을 거꾸로 찾을 사전이 없는 브라우저와 같게 — 이 파일 첫 시험)
    expect(core.catalogs.en).toBeUndefined();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const a = await page('/opencad-skp/en/', 'en');
    expect(now()).toEqual([siteTitle('ko'), 'ko', 1]);
    // 「English을(를) 불러오지 못했습니다.」 — 원어 이름(영어)은 그 언어로 읽게
    const part = (): HTMLElement => a.els.notice.querySelector<HTMLElement>('.notice-text b [translate="no"]')!;
    expect(a.els.notice.hidden).toBe(false);
    expect([part().textContent, part().lang]).toEqual(['English', 'en']);
    vi.doUnmock('../../site/locales/en.json');
    // 다른 언어를 고르면 그 언어 제목(알림은 영어 사전 몫이라 떠 있고 일본어 틀로 다시 그려도 이름 조각은 영어)
    await choose('ja');
    expect(now()).toEqual([siteTitle('ja'), 'ja', 1]);
    expect(a.els.notice.hidden).toBe(false);
    expect(a.els.notice.querySelector('.notice-text b')!.textContent).not.toMatch(/[가-힣]/);
    expect([part().textContent, part().lang]).toEqual(['English', 'en']);
    // 그 언어를 받으면 그 언어 제목(떠 있던 실패 알림은 닫힘 — 229차)
    await choose('en');
    expect(now()).toEqual([siteTitle('en'), 'en', 1]);
    expect(a.els.notice.hidden).toBe(true);
    await choose('ko');
    expect(now()).toEqual([siteTitle('ko'), 'ko', 1]);
  });
});

describe('252차: 쪽마다 언어를 바꾼 뒤 열기·열기 실패·연 뒤 언어 바꾸기 — 제목·html lang이 그 언어, 쓰기는 걸음마다 끝난다', () => {
  // [주소, 정적 쪽 언어, 처음 화면 언어, 연 앞에 고를 언어, 연 뒤에 고를 언어]
  const PAGES: [string, Code, Code, Code, Code][] = [
    ['/opencad-skp/', 'ko', 'ko', 'en', 'ja'],
    ['/opencad-skp/en/', 'en', 'en', 'de', 'zh-CN'],
    ['/opencad-skp/?lang=ja', 'ko', 'ja', 'ko', 'de'],
  ];
  it.each(PAGES)('%s(정적 쪽 %s): 처음 %s → %s로 바꾼 뒤 열기·열기 실패 → %s로 바꾸기 → 처음 언어로', async (path, staticLang, first, before, after) => {
    const a = await page(path, staticLang);
    const [t0, l0, w0] = now();
    expect([t0, l0]).toEqual([siteTitle(first), first]);
    expect(w0).toBeLessThanOrEqual(2);
    // 언어 메뉴 항목은 원어 이름에 그 언어(site-kit — 통과를 지킴)
    expect([...document.querySelectorAll<HTMLElement>('.language-list [data-language]')].map((b) => [b.dataset.language, b.lang])).toEqual(
      ['ko', ...CODES].map((c) => [c, c]),
    );
    await choose(before);
    expect(now()).toEqual([siteTitle(before), before, 1]);
    // 언어를 바꾼 뒤 연 문서: 파일 이름 그대로, 앱 이름은 그 언어
    await open();
    expect(now()).toEqual([docTitle(before), before, 2]);
    // 열기 실패: 제목을 쓰지 않는다(열려 있던 문서가 그대로 보인다)
    await openFails(a);
    expect(now()).toEqual([docTitle(before), before, 0]);
    // 연 뒤 바꾼 언어
    await choose(after);
    expect(now()).toEqual([docTitle(after), after, 2]);
    await choose(first);
    expect(now()).toEqual([docTitle(first), first, 2]);
  });

  it('문서 없이 열기 실패: 처음 제목(그 언어 사이트 제목 — 앱 이름) 그대로', async () => {
    const a = await page('/opencad-skp/de/', 'de');
    expect(now()).toEqual([siteTitle('de'), 'de', 1]);
    await openFails(a);
    expect(now()).toEqual([siteTitle('de'), 'de', 0]);
  });
});

describe('252차: 제목 감시 고리 — 다른 언어 쪽에서 연 처음 제목(한글 없는 다른 언어 사전 값)을 제목에 다시 써도 끝난다', () => {
  it('영어 쪽에서 연 뒤 일본어·한국어로 바꾸고 처음 제목(영어 사이트 제목)·일본어 사이트 제목을 다시 쓰면 그 화면 언어 사이트 제목으로 한 번 고쳐 쓰고 끝난다(전에는 같은 글을 끝없이 다시 썼다 — 탭 멈춤)', async () => {
    await page('/opencad-skp/en/', 'en');
    expect(now()).toEqual([siteTitle('en'), 'en', 1]);
    await choose('ja');
    expect(now()).toEqual([siteTitle('ja'), 'ja', 1]);
    document.title = siteTitle('en');
    await tick();
    expect(now()).toEqual([siteTitle('ja'), 'ja', 2]);
    await choose('ko');
    expect(now()).toEqual([siteTitle('ko'), 'ko', 1]);
    for (const shown of [siteTitle('en'), siteTitle('ja')]) {
      document.title = shown;
      await tick();
      expect(now(), shown).toEqual([siteTitle('ko'), 'ko', 2]);
    }
  });
});

describe('252차 소스 글: 제목·html lang을 쓰는 자리', () => {
  const SRC = resolve(__dirname, '../../src');
  /** 주석을 뺀 소스 글(inputlabel250 꼴) */
  const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
  const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
  const count = (re: RegExp): Record<string, number> =>
    Object.fromEntries(files.map((f) => [f, code(readFileSync(resolve(SRC, f), 'utf8')).match(re)?.length ?? 0]).filter(([, n]) => n));

  it('제목은 앱 setDoc 한 곳(한국어 앱 이름 — 감시의 원문 이름으로 끝남)과 번역층 넷(언어 바꿈 둘·감시 둘), html lang은 번역층 하나 — 감시는 다시 쓸 때 거꾸로 찾은 원문을 옮긴다', () => {
    // 605차: 견적서를 인쇄하는 동안만 PDF의 이름이 되는 제목(모형 파일의 이름이 고객에게 가지 않게) — 끝나면 setDoc과 같은 한국어 원문으로 되돌려 감시가 옮긴다
    expect(count(/document\.title\s*=(?!=)/g)).toEqual({ 'app/app.ts': 1, 'app/i18n.ts': 4, 'app/proposalview.ts': 2, 'app/quoteview.ts': 2 });
    // 615차: 제안서도 같다
    expect(read('src/app/proposalview.ts')).toContain("document.title = `${isolateText(d.name)} - ${metadataForLanguage('ko').siteName}`; }");
    expect(read('src/app/quoteview.ts')).toContain("document.title = `${isolateText(d.name)} - ${metadataForLanguage('ko').siteName}`; }");
    expect(count(/documentElement\.lang\s*=(?!=)/g)).toEqual({ 'app/i18n.ts': 1 });
    const app = read('src/app/app.ts');
    const setDoc = app.slice(app.indexOf('  private setDoc('), app.indexOf('  private async ensureViewer('));
    // 342차: 가둘 이름은 FSI…PDI로(filetext.ts isolateText — 왼쪽 글자 이름은 그대로라 감시가 보는 끝 「 - 앱 이름」은 같다, bidi342)
    expect(setDoc).toContain('    document.title = `${isolateText(d.name)} - ${APP_TITLE}`;\n');
    expect(app).toContain("export const APP_TITLE = 'OpenCAD SketchUp 뷰어';");
    expect(META.siteName).toBe('OpenCAD SketchUp 뷰어');
    const src = read('src/app/i18n.ts');
    expect(src).toContain('    else document.title=translate(titleSource,language);\n');
    expect(src).not.toContain('translate(current,language)');
  });
});
