// @vitest-environment jsdom
/**
 * 371차(리드가 정함 — STEP 364에서 온 꼴): 번역층 걷기(src/app/i18n.ts update)의 조상 판정.
 * 전에는 글 마디·요소마다 부모에서 closest(SKIP)로 걷기가 지나온 조상 줄을 다시 오르고, 요소마다 matches(SKIP)를 두 번,
 * 번역 안 함 표시 closest로 조상 줄을 한 번 더 올라 언어를 바꿀 때 선택자 맞추기가 마디 수 × 깊이였다
 * (370차 머리 CPU 표본 — 일 시간 가운데 걷기의 SKIP 판정: uilang238 33%(closest 기억 켬)·67%(끔), pagetranslate279 50%, address260 20%).
 * 고친 것: 걷기는 부모를 이미 본 채 내려가고(자식은 조상 줄을 다시 오르지 않음), 감시 부름은 그 부름 안에서 조상 판정을 요소마다 한 번만.
 * 이 시험 — 깊이 12 줄 끝에 SKIP 뿌리 갈래(번역 안 함 표시·태그·이름 칸 클래스)·입력 칸·고리를 둔 한 벌을 다섯 벌:
 * ① 언어를 바꾼 뒤 글·속성이 요소마다 적은 기대(data-w 바로 아래 글·data-a 속성 — 1 옮김·0 둠, 고치기 전 앱으로 맞춤)와 글자까지 같고 한국어로 돌아오면 처음 HTML 그대로
 * ② 걷기 뒤 넣은·바꾼 마디(감시 길)도 같다 ③ 선택자 맞추기 수(matches — fast-closest로 closest도 조상마다 matches): 언어 바꾸기 한 번이 요소마다 넷 안,
 *    글 예순 마디를 한꺼번에 바꾼 뒤 감시 부름(바꾼 것·번역층이 옮겨 쓴 메아리)이 요소마다 둘 안(전에는 깊이만큼 곱), SKIP 뿌리 아래 요소는 0.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { installLocalization } from '../../src/app/i18n';
import { languageUrl, translate } from '../../site/i18n-core.mjs';
import { fastClosest } from './fast-closest';

// 선택자 맞추기를 요소 단위로 센다: closest를 조상마다 matches로 오르게(결과는 jsdom closest와 같다 — 도우미 설명)
fastClosest();

/** 사전에 있고 다른 언어 값이 원문과 다른 짧은 열쇠 — 차례로 돌려 쓴다 */
const KEYS = ['가격', '가구', '각도기', '개수', '건물', '걷기', '격자', '경고', '고리', '곡선', '공유', '관계', '교차점', '구멍', '구성', '그룹', '그림', '길이', '끝점', '나무', '넓이', '단면', '단위', '닫기', '뒤집기', '면'];
const LANGS = ['en', 'de'];
/** 번역층이 옮기는 속성 다섯(고리는 href도) */
const NAMES = ['title', 'aria-label', 'aria-description', 'placeholder', 'alt'];
/** 한 벌(@ 자리에 열쇠). data-w: 그 요소 바로 아래 글 마디를 옮기면 1·두면 0, data-a: 그 요소의 옮기는 속성을 옮기면 1·두면 0 */
const BLOCK = [
  // 보통 칸: 글·속성 모두 옮김
  '<span data-w="1" data-a="1" title="@">@<b data-w="1">@</b></span>',
  '<p><img data-a="1" alt="@"><span data-w="1" data-a="1" aria-description="@">@</span></p>',
  // 번역 안 함 표시 뿌리: 그 아래 모두 둠(속성·입력 칸도)
  '<div translate="no" data-w="0" data-a="0" title="@">@<span data-w="0" data-a="0" title="@">@</span><input data-a="0" title="@"></div>',
  '<div data-i18n-skip="" data-w="0" data-a="0" title="@">@<em data-w="0">@</em></div>',
  '<div data-static-languages="" data-w="0" data-a="0" title="@">@</div>',
  // 태그 뿌리
  '<code data-w="0" data-a="0" title="@">@</code><pre data-w="0">@</pre><font data-w="0">@</font>',
  // 이름 칸(조상과 묶은 클래스): 이름만 두고 곁 칸은 옮김
  '<div class="tree" data-w="1">@<span class="name" data-w="0" data-a="0" title="@">@</span><span class="kind" data-w="1" data-a="1" title="@">@</span></div>',
  '<div class="group-item" data-w="1">@<span class="name" data-w="0">@</span></div><div class="group-item opt"><span class="name" data-w="1">@</span></div>',
  '<div class="scene-tabs"><button class="scene-tab" data-w="0" data-a="0" title="@">@</button><button class="play" data-w="1" data-a="1" title="@">@</button></div>',
  '<span class="file-name" data-w="0">@</span><div class="anno-layer"><span data-w="0" data-a="0" title="@">@</span></div>',
  // 입력 칸: SKIP이지만 속성은 옮김(글은 둠) — 제게 번역 안 함 표시가 있으면 둠, 다른 SKIP 꼴(클래스·정적 언어 표시)이면 옮김
  '<input data-a="1" title="@" placeholder="@"><textarea data-w="0" data-a="1" title="@">@</textarea><canvas data-a="1" aria-label="@"></canvas>',
  '<div contenteditable="true" data-w="0" data-a="1" title="@">@</div><div contenteditable="false" data-w="1" data-a="1" title="@">@</div>',
  '<input translate="no" data-a="0" title="@"><input data-i18n-skip="" data-a="0" title="@"><input class="file-name" data-a="1" title="@"><input data-static-languages="" data-a="1" title="@">',
  // 앱이 옮겨 넣은 속성(data-i18n-keep): 글만 옮김
  '<span data-i18n-keep="title" data-w="1" data-a="0" title="@">@</span>',
  // 고리: 주소는 언어 쪽으로(번역 안 함 표시 안은 그대로)
  '<a href="/opencad-skp/help/" data-w="1" data-a="1" title="@">@</a><span translate="no"><a href="/opencad-skp/help/" data-w="0" data-a="0" title="@">@</a></span>',
].join('');
const DEPTH = 12;
const COPIES = 5;
/** SKIP 뿌리 아래 요소(걷기가 내려가지 않는 곳 — 한 벌에 다섯: 번역 안 함 뿌리 안 span·input, 건너뜀 표시 안 em, 주석 층 안 span, 번역 안 함 안 고리) */
const UNDER = '[translate="no"] *, [data-i18n-skip] *, [data-static-languages] *, .anno-layer *';

/** 번역층이 다시 옮기기를 마칠 때까지(공용 규칙 13번 — i18n-collide174 꼴): done()이 참이고 DOM이 매크로 작업 네 차례 잇달아 조용할 때까지, 마감 5초 */
const tick = async (done: () => boolean = () => true): Promise<void> => {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 4 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = done() && !changed ? quiet + 1 : 0;
    }
  } finally {
    watch.disconnect();
  }
};

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

/** 원문 장부: 글 마디 → 원문, 요소 → (속성 → 원문) — 넣은 그때 적는다(번역층은 다음 마이크로태스크에 옮긴다) */
const texts = new Map<Text, string>();
const attrs = new Map<Element, Map<string, string>>();
let next = 0;
const key = (): string => KEYS[next++ % KEYS.length]!;
const fill = (html: string): string => html.replace(/@/g, () => key());

function note(root: Node): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  for (let n: Node | null = walker.currentNode; n; n = walker.nextNode()) {
    if (n instanceof Text) texts.set(n, n.data);
    else if (n instanceof Element) {
      const m = new Map<string, string>();
      for (const name of [...NAMES, ...(n instanceof HTMLAnchorElement ? ['href'] : [])]) if (n.hasAttribute(name)) m.set(name, n.getAttribute(name)!);
      if (m.size) attrs.set(n, m);
    }
  }
}

/** 깊이 12 줄 다섯 벌을 세우고 번역층을 깐다(한국어) — 벌들을 담은 칸 */
async function mount(): Promise<HTMLElement> {
  texts.clear();
  attrs.clear();
  next = 0;
  history.replaceState(null, '', '/');
  const chain = (inner: string): string => `${'<div>'.repeat(DEPTH - 1)}<div data-deep="">${inner}</div>${'</div>'.repeat(DEPTH - 1)}`;
  document.body.innerHTML = `<div id="app"><header class="titlebar"></header><div id="blocks">${Array.from({ length: COPIES }, () => chain(fill(BLOCK))).join('')}</div></div>`;
  const blocks = document.getElementById('blocks')!;
  note(blocks);
  dispose = await installLocalization(document.getElementById('app')!);
  await tick();
  return blocks;
}

/** 원문 장부와 지금 DOM의 어긋남(lang) — data-w·data-a가 1이면 그 언어 값(고리 주소는 그 언어 쪽), 0이면 원문 그대로 */
function wrong(lang: string): string[] {
  const bad: string[] = [];
  for (const [t, src] of texts) {
    const w = t.parentElement?.getAttribute('data-w');
    const want = w === '1' ? translate(src, lang) : src;
    if (w !== '1' && w !== '0') bad.push(`기대 없는 글 「${src}」`);
    else if (!t.isConnected || t.data !== want) bad.push(`${lang} 글 ${t.parentElement!.outerHTML.slice(0, 80)} 「${t.data}」 → 「${want}」`);
  }
  for (const [el, m] of attrs) {
    const a = el.getAttribute('data-a');
    if (a !== '1' && a !== '0') bad.push(`기대 없는 속성 ${el.outerHTML.slice(0, 80)}`);
    for (const [name, src] of m) {
      const want = a !== '1' ? src : name === 'href' ? languageUrl(new URL(src, document.baseURI).href, lang) : translate(src, lang);
      if (el.getAttribute(name) !== want) bad.push(`${lang} ${el.outerHTML.slice(0, 80)} ${name} 「${el.getAttribute(name)}」 → 「${want}」`);
    }
  }
  return bad;
}

/** fn 동안 Element.prototype.matches를 부른 요소(fast-closest의 closest도 조상마다 이것을 부른다) */
async function matchesDuring(fn: () => Promise<void>): Promise<Element[]> {
  const orig = Element.prototype.matches;
  const calls: Element[] = [];
  Element.prototype.matches = function (this: Element, selectors: string): boolean {
    calls.push(this);
    return orig.call(this, selectors);
  } as typeof orig;
  try {
    await fn();
  } finally {
    Element.prototype.matches = orig;
  }
  return calls;
}

async function switchTo(code: string): Promise<void> {
  (document.querySelector(`.language-list [data-language="${code}"]`) as HTMLButtonElement).click();
  await tick(() => document.documentElement.lang === code);
}

describe('371차 번역층 걷기 — 조상 판정을 물려받아도 옮긴 글·건너뛴 자리는 그대로, 맞추기는 요소마다 몇 번', () => {
  it('① 언어를 바꾸면 기대 그대로 옮기고 한국어로 돌아오면 처음 HTML — 언어 바꾸기 한 번의 matches는 요소마다 넷 안, SKIP 뿌리 아래 0', async ({ annotate }) => {
    const blocks = await mount();
    expect(wrong('ko')).toEqual([]);
    const start = blocks.innerHTML;
    const under = new Set(blocks.querySelectorAll(UNDER));
    expect(under.size).toBe(COPIES * 5);
    expect([texts.size, attrs.size]).toEqual([COPIES * 27, COPIES * 26]);
    const elements = document.body.querySelectorAll('*').length + 2;
    for (const lang of LANGS) {
      const calls = await matchesDuring(() => switchTo(lang));
      expect(KEYS.filter((k) => translate(k, lang) === k), lang).toEqual([]);
      expect(wrong(lang), lang).toEqual([]);
      // 셈은 soft — 어겨도 뒤 결과 단언(다른 언어·되돌리기)까지 본다. 셈은 보고에도 남긴다(annotate)
      await annotate(`${lang} 언어 바꾸기 matches ${calls.length} · 요소 ${elements}`);
      expect.soft(calls.length, `${lang} matches ${calls.length} · 요소 ${elements}`).toBeLessThanOrEqual(4 * elements);
      expect.soft(calls.filter((el) => under.has(el)).length, lang).toBe(0);
    }
    await switchTo('ko');
    expect(wrong('ko')).toEqual([]);
    expect(blocks.innerHTML).toBe(start);
  });

  it('② 걷기 뒤 앱이 넣은·바꾼 마디(감시 길)도 기대 그대로 — 글 마디를 한꺼번에 바꾼 뒤 감시 부름의 matches는 요소마다 둘 안', async ({ annotate }) => {
    const blocks = await mount();
    await switchTo('en');
    expect(wrong('en')).toEqual([]);
    // (가) 글 값만 한꺼번에 바꿈(앱이 다시 그린 꼴 — 감시 부름 하나): 옮기는 글 모두와 code 안 글(둠)
    const elements = document.body.querySelectorAll('*').length + 2;
    const changed = [...texts.keys()].filter((t) => t.parentElement?.getAttribute('data-w') === '1' || t.parentElement?.tagName === 'CODE');
    const calls = await matchesDuring(async () => {
      for (const t of changed) texts.set(t, (t.data = key()));
      await tick();
    });
    expect(changed.length).toBe(COPIES * 12);
    expect(wrong('en')).toEqual([]);
    // 감시 부름 둘(앱이 바꾼 글 · 번역층이 옮겨 쓴 글의 메아리)이 저마다 요소마다 한 번 안
    await annotate(`글 ${changed.length} 마디 바꾼 뒤 감시 matches ${calls.length} · 요소 ${elements}`);
    expect.soft(calls.length, `matches ${calls.length} · 바꾼 글 ${changed.length} · 요소 ${elements}`).toBeLessThanOrEqual(2 * elements);
    // (나) 마디 넣기·속성 바꾸기(감시 길 — 넣은 자리의 조상으로 판정)
    const deep = blocks.querySelector('[data-deep]')!;
    const add = (parent: Element, html: string): void => {
      const box = document.createElement('template');
      box.innerHTML = fill(html);
      const nodes = [...box.content.childNodes];
      parent.append(...nodes);
      for (const n of nodes) note(n);
    };
    add(deep, '<span data-w="1" data-a="1" title="@">@<i data-w="1">@</i></span>');
    add(deep.querySelector('[translate="no"]')!, '<span data-w="0" data-a="0" title="@">@</span>');
    add(deep.querySelector('.tree')!, '<span class="name" data-w="0">@</span><span class="kind" data-w="1">@</span>');
    add(deep.querySelector('.scene-tabs')!, '<button class="scene-tab" data-w="0">@</button>');
    for (const el of [deep.querySelector('code')!, deep.querySelector('b')!]) {
      const t = document.createTextNode(key());
      el.append(t);
      texts.set(t, t.data);
    }
    for (const el of [deep.querySelector('.kind')!, deep.querySelector('[translate="no"] span')!]) {
      const v = key();
      el.setAttribute('title', v);
      attrs.get(el)!.set('title', v);
    }
    await tick();
    expect(wrong('en')).toEqual([]);
    await switchTo('ko');
    expect(wrong('ko')).toEqual([]);
  });
});
