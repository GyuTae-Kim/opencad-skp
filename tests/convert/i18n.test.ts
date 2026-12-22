/**
 * SKP STL 변환 쪽의 번역(STEP 변환 쪽 tests/convert/i18n.test.ts 꼴): 쪽 HTML(skp-stl-converter/index.html)의 정적 글(제목·안내·자주 묻는 질문)과
 * 도구 쪽 사이트 정보(site/pages/skp-stl-converter.json), 화면 코드(src/convert)의 글이 네 사전에서 한국어 없이 옮겨진다.
 * 앱 뿌리 첫 화면(index.html)의 「도구:」 줄은 언어 쪽마다 그 언어 도구 주소로, 도구 쪽의 「SKP 뷰어 열기」(상대 주소 ../)는 언어 쪽마다 앱의 그 언어 주소로 간다.
 * - 정적 글은 공용 번역기(localizeHtml — 빌드가 dist/skp-stl-converter/<언어>/index.html을 만드는 것)가 글 마디·속성마다 빈칸을 모은 글을 열쇠로 옮긴다.
 *   check:i18n은 빌드 뒤에만 보므로 빌드 없이 먼저 본다.
 * - 화면 코드의 한국어 글(따옴표·틀 글)은 ${…} 자리에 값을 넣어 옮겼을 때 한국어가 남지 않는다(틀 열쇠 「…{0}…」로 잡힌다).
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { localizeHtml } from 'opencad-site-kit/i18n/localization-plugin';
import { OPENCAD_ANALYTICS, OPENCAD_SITE } from 'opencad-site-kit/presets/opencad';
import metadata from '../../site/metadata.json';
import { translate } from '../../site/i18n.mjs';
import { site } from '../../tools/site.mjs';

const { JSDOM } = createRequire(import.meta.url)('jsdom');
const LANGS = ['en', 'ja', 'zh-CN', 'de'] as const;
const HANGUL = /[가-힣]/;
/** 앱 뿌리 주소(사이트 정보 — 공개 주소를 시험 글에 다시 적지 않는다, 352차) */
const APP = metadata.url;
const PATH = 'skp-stl-converter/';
const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();
const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), 'utf8');
const load = (lang: string): Record<string, string> => JSON.parse(read(`site/locales/${lang}.json`));

/** body의 한글 글 마디와 번역기가 옮기는 속성 값(script 밖) */
function koreanMessages(html: string): string[] {
  const body = new JSDOM(html).window.document.body;
  body.querySelectorAll('script, [data-static-languages]').forEach((el: Element) => el.remove());
  const out: string[] = [];
  const walk = body.ownerDocument.createTreeWalker(body, 4 /* SHOW_TEXT */);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = normalize(n.nodeValue ?? '');
    if (HANGUL.test(t)) out.push(t);
  }
  body.querySelectorAll('*').forEach((el: Element) => {
    for (const a of ['alt', 'title', 'aria-label', 'placeholder']) {
      const v = el.getAttribute(a);
      if (v && HANGUL.test(v)) out.push(normalize(v));
    }
  });
  return out;
}

/** TypeScript 글의 따옴표·틀 글(주석 밖). 틀의 ${…} 자리(안에 든 틀 글까지)는 값 「7」로 바꾸고, 자리 안의 틀·따옴표 글도 따로 모은다 */
function stringsOf(code: string): string[] {
  const out: string[] = [];
  let i = 0;
  const quoted = (q: string): string => {
    let t = '';
    for (i++; i < code.length && code[i] !== q; i++) t += code[i] === '\\' ? code[++i] : code[i];
    i++;
    return t;
  };
  const template = (): string => {
    let t = '';
    for (i++; i < code.length && code[i] !== '`'; i++) {
      if (code[i] === '\\') t += code[++i];
      else if (code[i] === '$' && code[i + 1] === '{') {
        i += 2;
        scan('}');
        t += '7';
      } else t += code[i];
    }
    i++;
    return t;
  };
  function scan(end?: string): void {
    let depth = 0;
    while (i < code.length) {
      const c = code[i]!;
      if (c === '/' && code[i + 1] === '/') i = code.indexOf('\n', i) < 0 ? code.length : code.indexOf('\n', i);
      else if (c === '/' && code[i + 1] === '*') i = code.indexOf('*/', i) + 2;
      else if (c === "'" || c === '"') out.push(quoted(c));
      else if (c === '`') out.push(template());
      else {
        if (c === '{') depth++;
        else if (c === '}' && depth-- === 0 && end === '}') return;
        i++;
      }
    }
  }
  scan();
  return out;
}

describe('SKP STL 변환 쪽 번역', () => {
  const PAGE = site.pages.find((p) => p.path === PATH)!;
  const HTML = read(`${PATH}index.html`);
  const messages = koreanMessages(HTML);
  const own = JSON.parse(read('site/pages/skp-stl-converter.json'));
  /** 도구 쪽 사이트 정보의 한국어 글(제목·설명·이동 경로 끝·구조화 자료 — 앱에서 이어받은 것 포함) */
  const metaTexts = [PAGE.metadata.title, PAGE.metadata.description, PAGE.name, ...JSON.stringify(PAGE.metadata).match(/"(?:[^"\\]|\\.)*"/g)!.map((q) => JSON.parse(q) as string)].filter((t) => HANGUL.test(t));

  it('정적 글 마디·속성과 도구 쪽 사이트 정보의 글은 빈칸을 모은 글 그대로 네 사전의 열쇠다(틀·조각 나누기에 기대지 않는다)', () => {
    expect(messages.length).toBeGreaterThan(50);
    for (const m of ['스케치업 STL 변환', '저장 형식', 'SKP와 STL·OBJ의 차이', '3D 프린팅에 쓰기', '단위와 축', 'GLB에 들어가는 것', 'STL·OBJ에 들어가지 않는 것', '자주 묻는 질문', '이동 경로', '사이트 이동', 'SKP 뷰어 열기'])
      expect(messages).toContain(m);
    // 자주 묻는 질문 여덟, 곡면 품질 고르기는 없다(저장 형식 하나)
    const doc = new JSDOM(HTML).window.document;
    expect(doc.querySelectorAll('.cv-guide details').length).toBe(8);
    expect(doc.querySelectorAll('fieldset').length).toBe(1);
    // 검색어가 제목에, 쪽이 바꾼 열쇠는 제목·설명·구조화 자료(공유 그림·작성자는 앱 것), 이동 경로 끝 이름은 「SKP STL 변환」
    expect(PAGE.metadata.title).toMatch(/스케치업 STL 변환.*SKP 파일을 STL·OBJ·GLB로/);
    expect(Object.keys(own).sort()).toEqual(['application', 'description', 'title']);
    expect([PAGE.url, PAGE.name, PAGE.metadata.breadcrumbs.at(-1)]).toEqual([`${APP}${PATH}`, 'SKP STL 변환', { '@type': 'ListItem', position: 4, name: 'SKP STL 변환', item: `${APP}${PATH}` }]);
    expect(metaTexts.length).toBeGreaterThan(8);
    const missing = LANGS.flatMap((l) => [...messages, ...metaTexts].filter((m) => !load(l)[normalize(m)]).map((m) => `${l}: ${m}`));
    expect(missing).toEqual([]);
  });

  it('공용 번역기로 옮긴 다른 언어 쪽 body에 한국어가 남지 않고, 머리 정보와 「SKP 뷰어 열기」(상대 ../)는 그 언어 — 앱 밖 사이트 뿌리로 새지 않음', () => {
    const built = HTML.replace('<!-- site-metadata -->', `<!-- localized-metadata:start -->${site.renderMetadata('ko', PAGE)}<!-- localized-metadata:end -->`);
    // 한국어 쪽은 상대 주소 그대로(도구 폴더의 ../ = 앱 뿌리)
    const ko = new JSDOM(localizeHtml(built, 'ko', site, PAGE)).window.document;
    expect([...ko.querySelectorAll('.cv-brand, .cv-viewer-link, footer nav a:first-child')].map((a: Element) => a.getAttribute('href'))).toEqual(['../', '../', '../']);
    for (const l of LANGS) {
      const doc = new JSDOM(localizeHtml(built, l, site, PAGE)).window.document;
      expect([...doc.querySelectorAll('main > [data-static-languages] a')].map((a: Element) => a.getAttribute('href')), l).toEqual(['ko', ...LANGS].map((c) => (c === 'ko' ? PAGE.url : `${PAGE.url}${c}/`)));
      // 머리·끝 줄의 SKP 뷰어 링크는 그 언어의 앱 뿌리
      const viewer = [...doc.querySelectorAll('.cv-brand, .cv-viewer-link, footer nav a:first-child')].map((a: Element) => a.getAttribute('href'));
      expect(viewer, l).toEqual([`${APP}${l}/`, `${APP}${l}/`, `${APP}${l}/`]);
      const body = doc.body;
      body.querySelectorAll('script, noscript, [data-static-languages]').forEach((el: Element) => el.remove());
      const left = [body.textContent ?? '', ...[...body.querySelectorAll('[aria-label]')].map((el: Element) => el.getAttribute('aria-label') ?? '')].join('\n').split('\n').filter((line) => HANGUL.test(line));
      expect(left, l).toEqual([]);
      expect(doc.title, l).not.toMatch(HANGUL);
      expect(doc.querySelector('meta[name="description"]')!.getAttribute('content'), l).not.toMatch(HANGUL);
      expect(doc.querySelector('link[rel="canonical"]')!.getAttribute('href'), l).toBe(`${PAGE.url}${l}/`);
      expect(doc.querySelector('script[type="application/ld+json"]')!.textContent, l).not.toMatch(HANGUL);
    }
  });

  it('휴대폰 머리(542차): 이동 경로는 줄을 바꿔 긴 앱 이름이 「SKP 뷰어 열기」 버튼 밑으로 들어가지 않는다(Chrome으로 셈 — 일본어·중국어가 겹쳤음)', () => {
    const css = read('src/convert/convert.css').replace(/\/\*[\s\S]*?\*\//g, '');
    const phone = css.slice(css.indexOf('@media (max-width: 600px)'), css.indexOf('@media (max-width: 340px)'));
    expect(phone).toMatch(/\.cv-crumbs \{[^}]*flex-wrap: wrap/);
    expect(phone).toMatch(/\.cv-brand \{[^}]*white-space: normal/);
    // 버튼은 줄지 않고(글이 잘리지 않게) 이동 경로가 남은 폭을 쓴다
    expect(css).toMatch(/\.cv-viewer-link \{ flex: none/);
    expect(css).toMatch(/\.cv-crumbs \{[^}]*flex: 1; min-width: 0/);
  });

  it('화면 코드(src/convert)의 한국어 글은 값을 끼워 옮겨도 한국어가 남지 않는다', () => {
    const files = ['page.ts', 'rules.ts', 'queue.ts', 'main.ts', 'tool.ts', 'zip.ts', 'make.ts', 'meshjob.ts', 'meshfile.ts', 'glb.ts', 'glbjob.ts'].map((f) => `src/convert/${f}`);
    const literals = files.flatMap((f) => stringsOf(read(f))).filter((t) => HANGUL.test(t));
    expect(literals.length).toBeGreaterThan(20);
    const left = LANGS.flatMap((l) => literals.filter((s) => HANGUL.test(translate(s, l))).map((s) => `${l}: ${s}`));
    expect(left).toEqual([]);
  });

  it('결과 줄 요약(「삼각형 · 단위 mm · 모형 단위」)은 조각마다 옮겨 한국어가 남지 않는다', () => {
    for (const l of LANGS) {
      const out = translate('삼각형 1,234 · 단위 mm · 모형 단위 cm', l);
      expect(out, l).not.toMatch(HANGUL);
      expect(out, l).toContain('1,234');
      expect(out, l).toContain('cm');
    }
  });

  it('동의 상자 광고 안내·개인정보 처리 안내·광고 이름표(opencad-site-kit 0.4.0 뒤 공용 문구)가 네 사전에 있다', () => {
    const src = read('node_modules/opencad-site-kit/analytics/analytics.ts');
    const ads = /adsMessage: '([^']+)'/.exec(src)![1]!;
    const privacy = /privacy: '([^']+)'/.exec(src)![1]!;
    expect(read('node_modules/opencad-site-kit/analytics/ads.ts')).toContain("'광고'");
    for (const l of LANGS) for (const k of [ads, privacy, '광고']) expect(load(l)[k], `${l}: ${k}`).toMatch(/\S/);
  });
});

describe('공용 설정(opencad-site-kit 프리셋)과 시작 화면 도구 줄', () => {
  it('도구 쪽이 방문 통계 쪽(주소·「OpenCAD | 쪽 이름」 — 앱 skp로 센다)과 번역기의 주소 규칙 뿌리에 있다', () => {
    const roots = site.pages.map((p) => new URL(p.url).pathname);
    expect(roots).toEqual(['/opencad-skp/skp-stl-converter/']);
    expect(OPENCAD_ANALYTICS.apps.skp!.pages).toEqual(site.pages.map((p) => ({ path: new URL(p.url).pathname, title: `OpenCAD | ${p.name}` })));
    for (const r of roots) expect(OPENCAD_SITE.routes.apps, r).toContain(r);
  });

  it('앱 뿌리 첫 화면(index.html — 앱이 서기 전·검색 로봇이 읽는 소개)의 「도구:」 줄은 언어 쪽마다 그 언어 도구 주소로, 글은 네 언어로', () => {
    const html = read('index.html');
    const built = html.replace('<!-- site-metadata -->', `<!-- localized-metadata:start -->${site.renderMetadata('ko')}<!-- localized-metadata:end -->`);
    for (const l of ['ko', ...LANGS]) {
      const doc = new JSDOM(localizeHtml(built, l, site)).window.document;
      const link = doc.querySelector(`main a[href*="/${PATH}"]`)!;
      expect(link.getAttribute('href'), l).toBe(`${APP}${PATH}${l === 'ko' ? '' : `${l}/`}`);
      if (l !== 'ko') expect(link.parentElement!.textContent, l).not.toMatch(HANGUL);
    }
  });
});
