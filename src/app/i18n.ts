import { createLanguageMenu } from 'opencad-site-kit/i18n/language-menu';
// 코어 입구·camera가 다시 내보내는 것과 같은 객체(작은 모듈 viewkeys — 첫 화면에 코어 전체를 넣지 않는다, core.ts. 227차: camera는 첫 화면에서 값으로 가져오지 않는다)
import { VIEW_LABELS } from 'opencad-viewer3d/viewkeys';
/** Localize only presentation DOM. CAD data, input values and command keys stay intact. */
import { catalogs, currentLanguage, languages, languageUrl, metadataForLanguage, registerCatalog, sourceMessage, translate } from '../../site/i18n-core.mjs';
import { bidiEdges, bidiText, isAppName, isolateText, rawEnglish, slotText, type Mixed } from './filetext';
import { errorText } from './protocol';

const loaders: Record<string, () => Promise<{default: Record<string,string>}>> = {
  en: () => import('../../site/locales/en.json'), ja: () => import('../../site/locales/ja.json'),
  'zh-CN': () => import('../../site/locales/zh-CN.json'), de: () => import('../../site/locales/de.json'),
};
async function loadLanguage(language: string): Promise<void> { if (loaders[language]) registerCatalog(language,(await loaders[language]()).default); }

/** 지금 화면 언어(사전을 받은 뒤 installLocalization이 정하고 언어를 바꾸면 따라간다 — 그 전과 닫은 뒤는 한국어) */
let active = 'ko';
/**
 * 앱이 쓰는 한국어 화면 글을 지금 언어로 옮긴다(아래 번역층과 같은 translate). 번역층은 글을 넣은 뒤(다음 마이크로태스크) 바꾸므로,
 * 글 크기를 재어 자리를 정하는 곳(측정 툴팁·도구 막대 메뉴)은 넣기 전에 이것으로 옮기고 그 요소에 data-i18n-skip을 둔다
 * (31차 — 번역 전 한국어 크기로 놓여 휴대폰 폭에서 잘렸다). 한국어면 그대로
 */
export function uiText(text: string): string { return translate(text, active); }
/** 첫 화면 언어 사전을 받아 uiText가 그 언어로 옮기게 될 때(53차 — 주소로 바로 연 예제(?sample)는 이것을 기다린 뒤 화면 언어 이름으로 만든다) */
let installed: Promise<void> = Promise.resolve();
export const uiReady = (): Promise<void> => installed.catch(() => undefined);

/**
 * 파일 글이 섞인 글(filetext.ts)을 지금 언어로(52차): 파일 글 자리를 번역기가 보지 않는 사용 영역 글자(U+E000~)로 바꿔 옮긴 뒤 되돌린다
 * (사전 틀의 {0}이 그 글자를 그대로 잡고, 나눔 글로 조각낼 때도 한글이 없는 조각이라 그대로 둔다).
 * 옮긴 글을 넣은 속성은 data-i18n-keep에, 마디를 담은 요소는 data-i18n-skip으로 번역층에서 빼고, 언어를 바꾸면 다시 그린다(app.ts).
 * 앱 글 조각(ui — 59차 해석기 까닭 글)은 틀의 {0}에 든 글도 앱 글로 옮긴다(번역기 uiParameters)
 */
const activeText = (text: string, ui?: boolean): string => translate(text, active, ui);
function mixed(parts: Mixed): [string, string[]] {
  return slotText(parts, activeText);
}
export function mixText(parts: Mixed): string {
  const [text, raw] = mixed(parts);
  // 342차(WCAG 1.3.2): 속성 글은 CSS로 못 가둔다 — 가둘 파일 글은 FSI…PDI로(filetext.ts isolateText — 이름의 U+202E가 뒤 앱 글 「 보이기」까지 뒤집었다)
  const files = raw.map(isolateText);
  return text.replace(/[-]/g, c => files[c.charCodeAt(0) - 0xe000] ?? c);
}
/** 섞은 글 → 화면 마디(파일 글은 translate="no" 묶음 — 조각 언어(FileText.lang)가 있으면 lang도, 252차). 담는 요소에 data-i18n-skip을 둔다 */
export function mixNodes(parts: Mixed): (string | Node)[] {
  const [text, files] = mixed(parts);
  // 자리 글자 차례 = 파일 글 조각 차례(slotText)
  const langs = parts.flatMap(p => typeof p === 'string' ? [] : [p.lang]);
  return text.split(/([-])/).filter(Boolean).map(x => {
    const file = files[x.charCodeAt(0) - 0xe000];
    if (x.length > 1 || file === undefined) return x;
    // 342차(WCAG 1.3.2): 가둠 글자 짝을 맞추고(짝이 안 맞으면 칸의 CSS 가둠을 새어 나가 뒤 앱 글까지 뒤집었다), 가둘 글이면 방향을 그 글에서(dir=auto)
    const el = document.createElement('span'); el.setAttribute('translate', 'no'); el.textContent = bidiEdges(file);
    if (bidiText(file)) el.dir = 'auto';
    const lang = langs[x.charCodeAt(0) - 0xe000];
    if (lang) el.lang = lang;
    return el;
  });
}
/**
 * 상태 막대 고른 것 칸의 title(181차 — 칸은 최대 폭·말줄임이라 잘린 글을 여기서 다시 본다, WCAG 1.4.12·1.4.10): 보이는 글 그대로.
 * 측정 잠금 안내는 번역층이 따로 옮기는 마디라 따로 옮겨 " · "로 잇는다(한 글로 옮기면 통째 열쇠 대신 조각마다 옮겨져 보이는 글과 다르다)
 */
export const statusTitle = (parts: Mixed, lock?: string | null): string => mixText(parts) + (lock ? ` · ${uiText(lock)}` : '');
/**
 * 240차: 자리 {0} 하나인 앱 글 틀(사전 열쇠 — 「고른 것: {0}」)에 섞은 글 마디를 끼운 마디. 틀은 지금 언어로(쌍점이 그 언어 꼴 — 중국어 「：」),
 * 섞은 글은 mixNodes로 따로 옮긴다(틀째 한 글로 옮기면 틀이 설명 전체를 그대로 잡아 설명의 앱 글이 한국어로 남는다). 담는 요소에 data-i18n-skip을 두고 언어를 바꾸면 다시 그린다
 */
export function frameNodes(frame: string, parts: Mixed): (string | Node)[] {
  const [head = '', tail = ''] = uiText(frame).split('{0}');
  return [head, ...mixNodes(parts), tail].filter((x) => x !== '');
}
/**
 * 이름 칸 글: 앱 자리 글("(이름 없음)" 등)만 지금 언어로, 파일 글은 그대로(번역층이 건너뛰는 칸에 넣을 때).
 * 342차: 가둘 파일 글은 FSI…PDI로(isolateText) — 나무 줄 풀이·찾기 경로(속성 글)와 이름 칸 안 덧글(정의 · 태그)까지 이름의 U+202E가 뒤집지 않게
 */
export const uiName = (name: string): string => isAppName(name) ? uiText(name) : isolateText(name);
/**
 * 실행 중 오류(브라우저·워커·코어가 던진 것 — protocol.ts errorText) → 알림 글(60차): 사전 글이면(지금 언어로 다 옮겨진다 — 사전 열쇠, 틀 자리에 든 까닭 글까지 사전 글)
 * 앱 글 조각(ui — 틀 자리 글도 옮긴다, 59차 해석기 까닭 글과 같은 길)으로 두어 화면 언어를 따르고, 옮긴 글에 한글이 남으면(사전에 없는 한국어 글을 번역기가
 * 나눔 글 조각·틀 머리만 옮긴다) 파일 글로 두어 원문 그대로 보인다. 옮겨지지 않는 글(브라우저의 영어 글·한국어 화면)은 앱 글 조각 — 번역기도 그대로 둔다.
 * 62차: 고르는 때는 그 글을 그릴 때의 화면 언어다(ui를 읽을 때마다 고른다 — 알림을 띄운 채 언어를 바꾸면 알림 띠가 다시 그리며 새 언어로 고른다).
 * 60·61차는 띄울 때 골라, 한국어 화면에서 띄운 알림(앱 글 조각)을 연 채 언어를 바꾸면 사전에 없는 글이 조각마다 옮겨졌다. 번역 함수(slotText·mixNodes)는 그대로다
 */
export function errorParts(e: unknown): Mixed {
  const t = errorText(e);
  // 359차(오류 글 날 원문 감사 ② — NC 345 꼴): 글이 아닌 값(「[object Object]」·「undefined」·「null」·빈 글)과 글 없이 이름만 남은 오류(「TypeError」·DOMException 이름 —
  // 워커가 글로 넘긴 것도)는 읽을 까닭이 아니다 — 알림은 원문 제목만(여섯 자리 모두 제목이 앞선다 — plain339), 값은 콘솔에(228차 「까닭은 콘솔에」 꼴)
  if (/^(?:\[object \w*\]|undefined|null|\w*(?:Error|Exception)|\s*)$/.test(t)) {
    console.error(e);
    return [];
  }
  // 339차(WCAG 3.1.2 부분 언어): 날 영어 글(브라우저·JS 엔진·GL 드라이버 — filetext.ts rawEnglish)은 지우지 않고 lang="en" 조각으로 — 글 통째,
  // 또는 「: 」 없는 한 마디 한국어 머리 뒤(코어 사전 틀 「3D 셰이더 컴파일 실패: {0}」 — 머리는 앱 글이라 틀로 옮긴다). 두 겹 머리·한글 든 까닭은 아래 한 조각
  const m = /^([^:]*[가-힣][^:]*: )(.*)$/s.exec(t);
  const raw = m ? m[2]! : t;
  if (rawEnglish(raw)) return [...(m ? [m[1]!] : []), { file: raw, ui: true, lang: 'en' }];
  return [{ file: t, get ui() { const s = activeText(t, true); return s === t || !/[가-힣]/.test(s); } }];
}

/**
 * 뷰 큐브 면 글(코어 viewcube의 CUBE_FACES — 코어가 그 객체의 label로 그린다). 54차: 코어 0.44.0부터 viewcube 모듈이 커져(손가락 큐브)
 * 첫 화면에서 바로 가져오지 않고 코어 조각과 함께 받는다(core.ts loadViewerCore). 받으면 지금 언어로 옮기고, 언어를 바꾸거나 번역층을 닫으면 따라간다
 */
let cubeFaces: readonly { label: string }[] = [];
let cubeOriginal: string[] = [];
export function localizeCubeFaces(faces: readonly { label: string }[]): void {
  if (faces === cubeFaces) return;
  cubeFaces = faces;
  cubeOriginal = faces.map(face => face.label);
  faces.forEach((face,index) => { face.label=translate(cubeOriginal[index]!,active); });
}

type RecordValue = { source: string; rendered: string };
// Scene names come from the model; playback controls beside them are authored UI.
// 279차: font는 브라우저 쪽 번역(Chrome·Edge)이 넣은 번역 글 — 앱은 font를 만들지 않는다. 그 안 글을 거꾸로 찾아 되옮기면 번역기가 다시 옮겨 서로 다시 불렀다
const SKIP = '[data-static-languages], [translate="no"], [data-i18n-skip], script, style, [contenteditable]:not([contenteditable="false"]), textarea, input, code, pre, canvas, svg, .anno-layer, .pmi-layer, .docname, .doc-name, .code-list, .cmd-input, .file-name, .tree .name, .tree-name, .boot-recent-list button, .plist .name, .def-cell, .scene-tabs .scene-tab, .scene-cap, .group-item:not(.opt) .name, font';
/**
 * onFail(228차 — main.ts가 앱 loadFailed를 넘긴다): 사전을 받지 못함(오프라인에서 새 판 등 — WCAG 3.3.1·4.1.3). 앱이 바꾸기 전 화면 언어로 「{0}을(를) 불러오지 못했습니다.」
 * ({0} 언어 원어 이름 — 언어 메뉴 글과 같게)와 다시 시도(그 언어를 다시 받는다)를 알린다 — 까닭 글(브라우저 오류)은 콘솔에만.
 * 첫 사전이면 한국어로 세운다(언어 메뉴는 둔다 — NC 212차 꼴, 전에는 번역층이 서지 않아 메뉴도 없었다).
 * 229차: 넷째 인자는 언어 코드(다시 시도 셈·실패 알림의 열쇠 — 다른 길(언어 메뉴)로 받으면 languagechange의 코드로 앱이 그 알림을 닫는다)
 * options.page: 앱 안 도구 쪽(opencad-site-kit 「도구 쪽」 — resolvePages가 다듬은 쪽, SKP STL 변환 skp-stl-converter/). 언어를 바꿀 때 머리 정보(제목·설명·대표 주소·og·구조화 자료)를
 * 앱 뿌리가 아니라 그 쪽의 것으로 쓰고, 개발 서버에서도 주소를 그 쪽 언어 주소(languageUrl — 번역기가 개발 서버의 /skp-stl-converter/en/도 안다)로 둔다
 */
export async function installLocalization(
  root: HTMLElement,
  onFail?: (name: string, retry: () => unknown, error: unknown, key: string) => void,
  options: { page?: { metadata: { url: string } } } = {},
): Promise<() => void> {
  let language = currentLanguage(location.href);
  // 257차: 언어 바꾸기 차례(changeLanguage) — 사전을 받는 사이 다른 언어를 다시 받으면(알림 상자 다시 시도) 늦게 온 앞 사전은 받음·받지 못함 모두 버린다
  let turn = 0;
  const fail = (code: string, error: unknown): void => onFail?.(languages.find(l => l.code === code)!.label, () => changeLanguage(code), error, code);
  await (installed = loadLanguage(language).then(() => { active = language; }, (e: unknown) => { fail(language, e); language = 'ko'; }));
  const originalViews = Object.entries(VIEW_LABELS);
  function canvasLabels(): void {
    for (const [view,label] of originalViews) VIEW_LABELS[view as keyof typeof VIEW_LABELS] = translate(label,language);
    cubeFaces.forEach((face,index) => { face.label=translate(cubeOriginal[index]!,language); });
  }
  canvasLabels();
  const presentationRoot = document.body;
  const texts = new WeakMap<Node, RecordValue>();
  const attributes = new WeakMap<Element, Map<string, RecordValue>>();
  const control = createLanguageMenu(languages, language, changeLanguage);
  /**
   * 한국어(원문) 화면이고 받은 사전이 없는 동안: 옮길 글도 되찾을 원문도 없다(sourceMessage와 translate가 받은 글을 그대로 준다). 링크의 주소만 본다 — 전에는 바뀐 요소마다
   * 속성 여섯과 글 마디를 모두 훑어, 큰 목록을 다시 그릴 때마다 그 시간이 들었다. 처음 다른 언어로 바꾸는 훑기(changeLanguage)에서는 화면의 글이 모두 원문이다
   */
  let plain = language === 'ko' && !Object.keys(catalogs).length;
  function value(current: string, record?: RecordValue): RecordValue {
    const source = record && current === record.rendered ? record.source : plain ? current : sourceMessage(current);
    const rendered = translate(source, language);
    // Keep spacing around split text nodes and inline elements.
    return { source, rendered: rendered === source ? source : (source.match(/^\s*/)?.[0] ?? '') + rendered + (source.match(/\s*$/)?.[0] ?? '') };
  }
  // 371차: 조상은 부른 update가 이미 봤다(SKIP 밖 — 아래 두 선택자를 SKIP이 품는다) — 번역 안 함 표시는 제 것만 본다(전에는 closest로 조상 줄을 다시 오름)
  function element(el: Element): void {
    if ((el.matches(SKIP) && !el.matches('input, textarea, canvas, [contenteditable]')) || el.matches('[translate="no"], [data-i18n-skip]')) return;
    attrs(el);
  }
  // 371차: 속성 옮기기 몸통 — SKIP 밖 요소는 update가 위 거르개 없이 곧바로 부른다(그 요소엔 거르개가 늘 통과)
  function attrs(el: Element): void {
    const records = attributes.get(el) ?? new Map<string, RecordValue>(); attributes.set(el, records);
    // data-i18n-keep: 파일 글이거나 앱이 이미 옮겨 넣은 속성(mixText — 52차)
    const keep = el.getAttribute('data-i18n-keep')?.split(' ');
    for (const name of ['title','aria-label','aria-description','placeholder','alt']) {
      if (!el.hasAttribute(name) || keep?.includes(name)) continue;
      const record = value(el.getAttribute(name)!, records.get(name)); records.set(name, record);
      if (el.getAttribute(name) !== record.rendered) el.setAttribute(name, record.rendered);
    }
    if (el instanceof HTMLAnchorElement && el.hasAttribute('href')) {
      const current = el.getAttribute('href')!; const old = records.get('href');
      const source = old && current === old.rendered ? old.source : current;
      const rendered = languageUrl(new URL(source, document.baseURI).href, language);
      records.set('href',{source,rendered}); if (el.getAttribute('href') !== rendered) el.setAttribute('href',rendered);
    }
  }
  // 371차: 조상 줄 판정(부모부터 위로 SKIP인 요소가 있는가). 걷기는 부모를 이미 본 채 자식으로 내려가 자식마다 조상 줄을 다시 오르지 않고(inside),
  // 감시 부름은 그 부름 안에서 요소마다 한 번만 본다(observer) — 전에는 글 마디·요소마다 closest(SKIP)로 지나온 조상 줄을 다시 올랐다(마디 수 × 깊이)
  const climb = (el: Element | null): boolean => !!el?.closest(SKIP);
  const inside = (): boolean => false;
  function update(node: Node, skipped = climb): void {
    if (node.nodeType === Node.TEXT_NODE) {
      if (!node.parentElement || skipped(node.parentElement)) return;
      const record = value(node.nodeValue ?? '', texts.get(node)); texts.set(node, record);
      if (node.nodeValue !== record.rendered) node.nodeValue = record.rendered;
      return;
    }
    if (!(node instanceof Element) || skipped(node.parentElement)) return;
    if (node.matches(SKIP)) { if (node.matches('input, textarea, canvas, [contenteditable]')) element(node); return; }
    attrs(node);
    for (const child of Array.from(node.childNodes)) update(child, inside);
  }
  /** 원문 화면에서 바뀐 것(plain). deep이 아니면 그 요소만(속성이나 글이 바뀐 것) */
  function links(node: Node, deep = true): void {
    if (!(node instanceof Element)) return;
    if (node.localName === 'a') update(node);
    else if (deep) for (const a of node.querySelectorAll('a')) update(a);
  }
  function mountSelector(): void {
    // The shared widget preserves native language names with translate="no".
    // Its own accessible name still follows the selected UI language.
    const label = translate('언어 선택', language);
    const trigger = control.element.querySelector('button');
    const menu = document.getElementById(trigger?.getAttribute('aria-controls') ?? '');
    for (const el of [trigger, menu]) if (el && el.getAttribute('aria-label') !== label) el.setAttribute('aria-label', label);
    if (trigger && trigger.title !== label) trigger.title = label;
    const host = root.querySelector('.titlebar, .topbar, header');
    if (host) { control.element.classList.remove('language-control-floating'); if (control.element.parentNode !== host) host.append(control.element); }
    if (!control.element.isConnected) { control.element.classList.add('language-control-floating'); root.append(control.element); }
  }
  // 252차(WCAG 2.4.2): 다른 언어 쪽(처음 제목 = 그 언어 사이트 제목)의 사전을 받지 못해 한국어로 세우면 그 제목의 원문을 거꾸로 찾지 못해,
  // 한국어 화면에도 뒤에 고른 언어에도 그 언어 제목이 남았다 — 한글 없는 처음 제목은 사이트 제목 원문으로(앱이 쓰는 제목은 늘 한국어 앱 이름으로 끝난다)
  const shown = sourceMessage(document.title);
  let titleSource = language !== currentLanguage(location.href) && !/[가-힣]/.test(shown) ? metadataForLanguage('ko', options.page?.metadata).title : shown;
  function metadata(): void {
    const data = metadataForLanguage(language, options.page?.metadata);
    document.documentElement.lang = language;
    const previous = titleSource;
    document.title = translate(previous,language);
    const originalName = metadataForLanguage('ko').siteName;
    if (previous.endsWith(originalName)) document.title = previous.slice(0,-originalName.length) + translate(originalName,language);
    const fields: [string,string][] = [
      ['meta[name="description"]',data.description],['meta[name="author"]',data.author.name],['meta[property="og:locale"]',data.locale],
      ['meta[property="og:title"]',data.title],['meta[property="og:description"]',data.description],['meta[property="og:url"]',data.url],
      ['meta[property="og:site_name"]',data.siteName],['meta[property="og:image"]',data.image.url],['meta[property="og:image:secure_url"]',data.image.url],['meta[property="og:image:alt"]',data.image.alt],
      ['meta[name="twitter:title"]',data.title],['meta[name="twitter:description"]',data.description],['meta[name="twitter:image"]',data.image.url],['meta[name="twitter:image:alt"]',data.image.alt],
    ];
    for (const [query,content] of fields) document.querySelector(query)?.setAttribute('content',content);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href',data.url);
    const graph = document.querySelector('script[type="application/ld+json"]');
    if (graph?.textContent) {
      const existing = JSON.parse(graph.textContent);
      for (const item of existing['@graph'] ?? []) {
        if (item['@type'] === 'WebApplication') Object.assign(item,{...data.application,'@id':data.url+'#app',url:data.url,description:data.description,inLanguage:language,image:data.image.url,author:data.author});
        if (item['@type'] === 'BreadcrumbList') item.itemListElement=data.breadcrumbs;
      }
      graph.textContent=JSON.stringify(existing).replace(/</g,'\\u003c');
    }
  }
  async function changeLanguage(next: string): Promise<void> {
    const mine = ++turn;
    try { await loadLanguage(next); } catch (e) { if (mine === turn) fail(next, e); return; }
    if (mine !== turn) return;
    const url = new URL(languageUrl(location.href,next));
    // Dev servers use /en/; published apps use /opencad-<format>/en/. 도구 쪽은 번역기가 개발 서버 주소(/skp-stl-converter/en/)도 알아 languageUrl 그대로
    if (!options.page && (location.hostname === '127.0.0.1' || location.hostname === 'localhost')) {
      const base = location.pathname.match(/^\/(?:2dcad-viewer|opencad-(?:dwgdxf|skp|step|nc))\//)?.[0] ?? '/';
      url.pathname = base + (next === 'ko' ? '' : next + '/');
    }
    language = next;
    active = next;
    control.setLanguage(language);
    // 260차: 주소를 바꾸지 못하는 창(사이트 틀 sandbox 등 — SecurityError)이면 주소는 그대로 두고 화면을 바꾼다(전에는 던져 화면 언어가 반만 바뀌고 메뉴 누름이 잡히지 않은 거부)
    try { history.replaceState(history.state,'',url.pathname+url.search+url.hash); } catch { /* 주소를 못 바꾸면 그대로 */ }
    metadata(); canvasLabels(); update(presentationRoot); plain &&= next === 'ko';
    mountSelector();
    root.dispatchEvent(new CustomEvent('languagechange',{detail:language}));
  }
  const observer = new MutationObserver(records => {
    if (plain) {
      for (const record of records) {
        if (record.type === 'childList') for (const node of Array.from(record.addedNodes)) links(node);
        else links(record.target, false);
      }
      mountSelector();
      return;
    }
    // 371차: 이 부름 동안 트리와 SKIP이 보는 속성은 그대로다(update는 글 값과 위 속성 여섯만 바꾼다) — 조상 판정을 요소마다 한 번 기억
    const seen = new Map<Element, boolean>();
    const skipped = (el: Element | null): boolean => {
      if (!el) return false;
      let hit = seen.get(el);
      if (hit === undefined) seen.set(el, (hit = el.matches(SKIP) || skipped(el.parentElement)));
      return hit;
    };
    for (const record of records) {
      if (record.type === 'childList') for (const node of Array.from(record.addedNodes)) update(node, skipped);
      else update(record.target, skipped);
    }
    mountSelector();
  });
  metadata(); if (plain) links(presentationRoot); else update(presentationRoot); mountSelector();
  // 처음 알림(languagechange)에 앱이 다시 그린 글도 옮기게 보기 시작한 뒤에 알린다(214차 — 보기 전에 알려 처음 화면 상태 막대 글이 다른 언어에서 한국어로 남았다, STEP 꼴)
  observer.observe(presentationRoot,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['title','aria-label','aria-description','placeholder','alt','href']});
  root.dispatchEvent(new CustomEvent('languagechange',{detail:language}));
  const title = document.querySelector('title');
  const titleObserver = new MutationObserver(() => {
    const current = document.title;
    const originalName = metadataForLanguage('ko').siteName;
    const translatedName = translate(originalName,language);
    if (current === translate(titleSource,language) || (titleSource.endsWith(originalName) && current === titleSource.slice(0,-originalName.length)+translatedName)) return;
    titleSource=sourceMessage(current);
    // 279차: 브라우저 쪽 번역이 켜진 동안(번역기 font가 있음) 번역기가 바꾼 제목을 다시 쓰지 않는다(원문만 적어 둔다 — 다시 쓰면 번역기가 다시 옮겨 서로 다시 불렀다)
    if (document.querySelector('font')) return;
    if (current.endsWith(originalName)) document.title=current.slice(0,-originalName.length)+translatedName;
    // 252차: 거꾸로 찾은 원문을 옮긴다 — 지금 글을 옮기면 한글 없는 다른 언어 사전 값(다른 언어 쪽의 처음 제목)은 그대로 돌아와 같은 글을 다시 쓰고,
    // 쓰면 같은 글이어도 바뀜 기록이 생겨 이 감시가 다시 불려 끝없이 돌았다(탭 멈춤 — STEP 249차 꼴. SKP 앱은 그 글을 쓰지 않아 번역층 길에서만)
    else document.title=translate(titleSource,language);
  });
  if (title) titleObserver.observe(title,{childList:true,subtree:true,characterData:true});
  return () => {
    active = 'ko';
    observer.disconnect(); titleObserver.disconnect(); control.dispose();
    for (const [view,label] of originalViews) VIEW_LABELS[view as keyof typeof VIEW_LABELS]=label;
    cubeFaces.forEach((face,index) => { face.label=cubeOriginal[index]!; });
  };
}
