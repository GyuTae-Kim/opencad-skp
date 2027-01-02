// @vitest-environment jsdom
/**
 * 244차: 보이는 이름표가 이름에 드는지(WCAG 2.5.3 Label in Name — 말로 조작하는 사용자가 화면에 보이는 낱말로 그 칸을 부를 수 있게).
 * 글이 보이는 누를 칸은 접근 이름(aria-labelledby·aria-label·이름표·이름이 되는 title)이 보이는 글을 담아야 한다. 대소문자·문장부호·기호는 가리지 않고(NFKC·소문자·문장부호와 기호는 빈칸),
 * 아이콘만 있는 칸은 셈 밖, 보이는 글 뒤에 단축키 「(F)」를 붙인 이름은 담는다. 번역층은 보이는 글과 aria-label을 따로 옮기므로 다섯 언어 화면에서 센다.
 * (1) 실제 앱 틀(SkpViewerApp.mount)을 넓은 손가락 화면(1920×1080 — 도구 막대 글이 모두 보이고 측정 띠도 쓰는 꼴, 좁은 화면은 도구 막대·제목 막대 글이 숨어 아이콘만)으로 한 번 붙이고 번역층을 건 뒤,
 *     언어마다(ko → en → ja → zh-CN → de, 공용 언어 메뉴로) 처음 화면·문서(장면 탭·상태 막대)·패널 네 탭(나무 모두 펼침)·측정·고른 것·카메라 띠·새 판 띠·측정값 칸(안내 수 세 꼴)·
 *     앱 설정 메뉴·받기 실패 알림을 차례로 그려, 누를 수 있는 마디(targetsize235 CLICK) 가운데 글이 보이는 것마다 보이는 글(styles.css의 display 규칙으로 숨는 글·svg·aria-hidden은 뺌.
 *     입력은 이름표 글 — 수·칩은 값이라 뺌(172차) — 이나 자리 글)과 이름(aria-labelledby → aria-label → 이름표 → 자리 글 → 글 → title)을 견준다.
 *     줄 번호는 누르는 칸 표(targetsize235 AUDIT·KEYS — .runtime/r235·r239/progress.md)와 같고, 줄마다 이름 꼴(NAMES — .runtime/r244/progress.md 표)에 없는 꼴이면(새로 따로 단 이름) 실패한다.
 * (2) 그리지 않는 칸(측정 도구 조각이 붙이는 고른 것 카드의 안내 버튼 셋, 이름이 파일 글 틀인 칸)은 같은 언어 화면에서 보이는 글 열쇠와 이름 열쇠를 앱 번역(uiText)으로 견준다.
 * (3) src/app에서 이름을 따로 다는 글자 수(파일마다)가 표와 같아야 한다(새 자리는 그 칸의 보이는 글·이름을 표에 더한 뒤 — 그리지 않는 상태의 칸도 놓치지 않게).
 * 244차 고친 것: 측정값 칸 안내 수 ✕(「안내점 3」)는 이름이 풀이(「안내점 3개 지우기」)라 영어·중국어·독일어에서 수 차례가 달라 보이는 글을 품지 않았고, 안내점·안내선이 함께면
 *     다섯 언어 모두 「안내 3」을 품지 않았다 → 이름을 보이는 글로(173차 꼴 — 풀이는 title 설명). 중국어 고른 것 카드 「全部」 버튼 이름 选择所有可见参考对象 → 选择全部可见参考对象.
 * 기다림은 조건과 마감 시간(공용 규칙 13번 — 번역층·다시 그리기는 DOM이 잇달아 조용할 때까지).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { installLocalization, uiText } from '../../src/app/i18n';
import { SkpViewerApp } from '../../src/app/app';
import type { Panel } from '../../src/app/panel';
import type { Vcb } from '../../src/app/vcb';
import { GUIDE_DELETE_TEXT, GUIDE_HIDE_LABEL, GUIDE_HIDE_TEXT, GUIDE_SELECT_ALL_LABEL, GUIDE_SELECT_ALL_TEXT, guideDeleteLabel } from '../../src/app/measure';
import { fastClosest } from './fast-closest';

// 366차(시간만 — 시험·단언 그대로): 이 파일 동안만 jsdom closest를 matches 오르기로 하고 같은 DOM 판 동안 답을 기억한다(다섯 언어로 바꿀 때마다 번역층이
// 글 마디마다 부르는 closest의 선택자 다시 풀기 — 275·276·279차 uilang 꼴, tests/app/fast-closest.ts)
fastClosest({ memo: true });

const CODES = ['ko', 'en', 'ja', 'zh-CN', 'de'] as const;
type Code = (typeof CODES)[number];

// ───────────────────────── styles.css의 display 규칙(넓은 마우스 화면) ─────────────────────────

interface Rule {
  sels: string[];
  body: string;
  media: string[];
}
/** 규칙 목록(targetsize235 readRules — 주석을 뺀 글, @media는 조건을 쌓고 다른 @ 규칙은 건너뜀) */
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
const RULES = readRules(readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''));

/**
 * 넓은 손가락 화면(1920×1080, pointer: coarse — 터치 모니터·큰 태블릿 가로): 도구 막대 글을 숨기는 폭 조건(1,679.98px) 위라 도구 막대·제목 막대 글이 모두 보이고,
 * 측정·고른 것 띠도 보인다(styles.css 1768 — 넓은 마우스 화면은 측정 띠를 쓰지 않음). 마우스에서만 보이는 글은 처음 화면 끌어 놓기 칸 안내 둘(.fine-only — 칸 이름은 글)뿐
 */
const XL = { w: 1920, h: 1080, coarse: true };
function feature(f: string): boolean {
  const q = f.trim().match(/^\(\s*([\w-]+)\s*:\s*([^)]*?)\s*\)$/);
  if (!q) return ['screen', 'all'].includes(f.trim());
  const [, k, v] = q as unknown as [string, string, string];
  if (k === 'pointer') return v === (XL.coarse ? 'coarse' : 'fine');
  if (k === 'max-width') return XL.w <= parseFloat(v);
  if (k === 'min-width') return XL.w >= parseFloat(v);
  if (k === 'max-height') return XL.h <= parseFloat(v);
  if (k === 'min-height') return XL.h >= parseFloat(v);
  return false;
}
const mediaMatch = (q: string): boolean => q.split(',').some((part) => part.split(/\s+and\s+/).every((f) => feature(f)));

/** 선택자 구체성(id·클래스·속성·가짜 클래스·태그 — :not() 등은 안 선택자로 셈) */
function spec(sel: string): number {
  const s = sel.replace(/:(?:not|is|has)\(([^()]*)\)/g, ' $1 ');
  const ids = s.match(/#[\w-]+/g)?.length ?? 0;
  const cls = s.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g)?.length ?? 0;
  const tags = s.replace(/\[[^\]]*\]/g, '').match(/(?:^|[\s>+~])[a-z][\w-]*/gi)?.length ?? 0;
  return ids * 10_000 + cls * 100 + tags;
}
interface Display {
  sel: string;
  spec: number;
  order: number;
  important: boolean;
  none: boolean;
}
/** 마지막 겹 선택자의 첫 클래스(없으면 태그, 그것도 없으면 *)로 나눈 display 규칙(가짜 요소 규칙은 뺌) */
const DISPLAY = new Map<string, Display[]>();
RULES.forEach((r, order) => {
  if (!r.media.every(mediaMatch)) return;
  const d = [...r.body.matchAll(/(?:^|;)\s*display\s*:\s*([^;]+)/g)].at(-1)?.[1]?.trim();
  if (!d) return;
  for (const sel of r.sels) {
    if (sel.includes('::')) continue;
    const last = sel.replace(/\([^()]*\)/g, '()').trim().split(/\s*[\s>+~]\s*/).pop() ?? '';
    const key = last.match(/\.([\w-]+)/) ? `.${last.match(/\.([\w-]+)/)![1]}` : (last.match(/^[a-z][\w-]*/i)?.[0].toLowerCase() ?? '*');
    const list = DISPLAY.get(key) ?? [];
    DISPLAY.set(key, list);
    list.push({ sel, spec: spec(sel), order, important: d.includes('!important'), none: /^none\b/.test(d) });
  }
});
const beats = (a: Display, b: Display): boolean => (a.important !== b.important ? a.important : a.spec !== b.spec ? a.spec > b.spec : a.order > b.order);
/** 그 요소 자신이 display: none인가(맞는 규칙 가운데 !important·구체성·원문 차례로 이기는 것, 인라인 style) */
function cssNone(el: Element): boolean {
  let best: Display | undefined;
  for (const key of ['*', el.localName, ...[...el.classList].map((c) => `.${c}`)])
    for (const r of DISPLAY.get(key) ?? []) {
      if (best && !beats(r, best)) continue;
      let hit = false;
      try {
        hit = el.matches(r.sel);
      } catch {
        hit = false;
      }
      if (hit) best = r;
    }
  const inline = (el as HTMLElement).style?.display;
  if (inline && !best?.important) return inline === 'none';
  return !!best?.none;
}
let selfCache = new Map<Element, boolean>();
const selfShown = (el: Element): boolean => {
  let v = selfCache.get(el);
  if (v === undefined) selfCache.set(el, (v = !el.hasAttribute('hidden') && !cssNone(el)));
  return v;
};
const shown = (el: Element): boolean => {
  for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) if (!selfShown(e)) return false;
  return true;
};

// ───────────────────────── 보이는 글과 이름 ─────────────────────────

/** 비교 꼴: NFKC·소문자, 문장부호·기호는 빈칸, 빈칸은 하나로 */
const norm = (s: string): string =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\p{P}\p{S}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/** 이름표의 값 칸(수·칩·시야각 값 — 172차: 이름표가 아니라 값) */
const VALUE = '.count, .chip, .fov-value';
/** 보이는 글 마디(숨은 요소·그림·aria-hidden·입력은 뺌) */
function seen(el: Element, skip?: string): string {
  let out = '';
  for (const n of el.childNodes) {
    if (n.nodeType === Node.TEXT_NODE) out += n.nodeValue ?? '';
    else if (n instanceof Element && !n.matches('svg, [aria-hidden="true"], input, textarea, select, script, style') && !(skip && n.matches(skip)) && selfShown(n)) out += seen(n, skip);
  }
  return out;
}
const labelable = (el: Element): el is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement => el.matches('input, textarea, select');
const labelsOf = (el: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, skip?: string): string => [...(el.labels ?? [])].map((l) => seen(l, skip)).join(' ');
/** 보이는 글: 입력은 이름표 글(값 칸 뺌), 없으면 빈 칸의 자리 글. 그 밖은 보이는 글 마디 */
function visible(el: Element): string {
  if (!labelable(el)) return seen(el);
  const l = labelsOf(el, VALUE);
  if (norm(l)) return l;
  const ph = el.getAttribute('placeholder');
  return ph && !el.value ? ph : '';
}
type Way = 'labelledby' | 'aria-label' | 'label' | 'placeholder' | 'content' | 'title';
/** 접근 이름과 그 출처(aria-labelledby → aria-label → 이름표 → 자리 글 → 글 → title — 이 앱이 쓰는 갈래만) */
function nameOf(el: Element): [string, Way] {
  const by = el.getAttribute('aria-labelledby');
  if (by) return [by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' '), 'labelledby'];
  const al = el.getAttribute('aria-label');
  if (al?.trim()) return [al, 'aria-label'];
  if (labelable(el)) {
    const l = labelsOf(el);
    if (norm(l)) return [l, 'label'];
    const ph = el.getAttribute('placeholder');
    if (ph) return [ph, 'placeholder'];
  } else {
    const c = seen(el);
    if (norm(c)) return [c, 'content'];
  }
  return [el.getAttribute('title') ?? '', 'title'];
}

// ───────────────────────── 누르는 칸 표(targetsize235 AUDIT 그대로 — 줄 번호 같음) ─────────────────────────

const AUDIT: readonly (readonly [sel: string, row: number])[] = [
  ['.trow .twisty', 15],
  [".prow.pick > input[type='checkbox']", 16],
  ['.fov-range', 25],
  ['.sec-range', 6],
  ['label input', 17],
  ['label.vcb-label', 24],
  ['label.fov', 25],
  ['label.prow', 14],
  ['.prow.pick', 14],
  ['.ml-copy-btn', 12],
  ['.mini-btn', 11],
  ['.seg-btn', 13],
  ['.resizer', 36],
  ['.ptab', 9],
  ['.scene-tab', 7],
  ['.scene-play', 8],
  ['.icon-btn', 10],
  ['.language-trigger', 3],
  ['.language-list button', 4],
  ['.menu-item', 30],
  ['.titlebar .tbtn', 1],
  ['.tbtn', 5],
  ['a.brand', 2],
  ['.mb-btn', 23],
  ['.vcb-btn, .vcb-input', 24],
  ['.st-warn', 26],
  ['.btn, .dropzone', 27],
  ['.start .foot a', 28],
  ['.recent-open, .recent-del, .recent-clear', 29],
  ['.search-input', 18],
  ['.measure-history > summary', 19],
  ['.attr-dict > summary', 20],
  ['tr.pick, button.def-cell', 21],
  ['button.scene-card', 22],
  ['.ex-opt', 31],
  ['.ml-row', 32],
  ['.walk-stick', 33],
  ['textarea.attr-full', 35],
  ["input[type='file'][hidden], .sc-body", 37],
  // 323차: 건너뛰기 링크
  ['a.skip-link', 38],
  // 유입 ④-1: 처음 화면 「주소로 열기」
  ['.dz-url', 39],
];
const CLICK =
  'button, a[href], input, textarea, select, summary, label, [role=separator][tabindex], [role=tab], [role=treeitem], [role^=menuitem], [role=application], [tabindex]:not([tabindex="-1"]), tr.pick, .dropzone';
/** 칸을 품는 역할(이름은 제목·탭 — 누를 칸이 아님): 조이스틱 application·바로 가기 본문 region·창·무리·탭 몸통 */
const CONTAINER = '[role=application], [role=region], [role=dialog], [role=group], [role=tabpanel]';
const sig = (el: Element): string => `${el.localName}${[...el.classList].map((c) => `.${c}`).join('')}`;

/**
 * 이름 꼴 표(.runtime/r244/progress.md 표 — 줄마다 글이 보이는 마디가 이름을 얻는 길). 빈 목록은 글이 보이는 마디가 없는 줄(아이콘만·글 없음·셈 밖 역할).
 * 그린 마디의 꼴이 그 줄 목록에 없으면 실패(새로 따로 단 이름은 이 표와 progress.md 표에 보이는 글·이름을 더한 뒤)
 */
const NAMES: Readonly<Record<number, { ways: readonly Way[]; why: string }>> = {
  1: { ways: ['aria-label'], why: '제목 막대 열기·예제 열기·OpenCAD 도구·GitHub — 이름은 보이는 글(173차) 또는 보이는 글을 품는 풀이(176차), 테마는 아이콘만' },
  2: { ways: ['content'], why: 'a.brand — 보이는 글(title은 풀이)' },
  3: { ways: [], why: '언어 버튼 — 아이콘만(이름 「언어 선택」)' },
  4: { ways: ['content'], why: '언어 목록 — 원어 이름' },
  5: { ways: ['aria-label'], why: '도구 막대 글 보이는 버튼 23 — 보이는 글을 품는 풀이·「표준 뷰 메뉴」·「{0}축 단면」·보이는 글(그림 저장), 이전·다음 보기·단면 끔·뒤집기·채우기·좁은 화면 메뉴 버튼는 아이콘만' },
  6: { ways: [], why: '단면 위치 막대 — 보이는 이름표 없음(172차)' },
  7: { ways: ['content'], why: '장면 탭 — 장면 이름(파일 글)' },
  8: { ways: [], why: '장면 재생 — 아이콘만' },
  9: { ways: ['content'], why: '패널 탭' },
  10: { ways: [], why: '닫기 — 아이콘만' },
  11: { ways: ['content'], why: 'mini-btn(알림 다시 시도·새 판 띠·패널 아래 띠 등)' },
  12: { ways: [], why: '줄 복사 — 아이콘만' },
  13: { ways: ['content'], why: '3D 누르기 방식' },
  14: { ways: ['content'], why: '패널 줄(나무·윗단계·찾기 treeitem·단면·재질 button — 라벨 줄은 안 입력 17번)' },
  15: { ways: [], why: '펼치기 — 아이콘만' },
  16: { ways: [], why: '나무 줄 보이기 체크 — 이름표 없음(줄 이름은 treeitem 이름, 체크 이름 「{0} 보이기」가 줄 이름을 품음 — 사전 짝)' },
  17: { ways: ['aria-label', 'label'], why: '라벨 안 입력 — 태그·보기 켜기·태그 폴더 체크(이름 「태그 {0} 보이기」·보이는 글과 같은 열쇠 — 수·칩은 값), 그림 저장 선택(라벨 글)' },
  18: { ways: ['label'], why: '찾기 칸 — 이름은 칸 앞 보이는 이름표(for — 250차, 글은 172차에 자리 글·이름으로 맞춘 같은 열쇠)' },
  19: { ways: ['content'], why: 'summary' },
  20: { ways: ['content'], why: 'summary' },
  21: { ways: ['content'], why: '정의 표 줄·이름 버튼' },
  22: { ways: ['content'], why: '장면 카드' },
  23: { ways: ['content', 'aria-label'], why: '측정·고른 것·카메라 띠 — 다시 재기(이름과 보이는 글이 같은 열쇠), 그 밖은 보이는 글이나 아이콘만. 고른 안내 셋은 측정 도구 조각 — 사전 짝' },
  24: { ways: ['label', 'content'], why: '측정값 칸 — 입력은 이름표(for), 안내 수 ✕는 보이는 글(244차 — 전에는 풀이가 이름), 들어가기·되돌리기·다시 하기·휴지통은 아이콘만' },
  25: { ways: ['aria-label'], why: '시야각 막대 — 이름 「시야각(도)」이 이름표 「시야각」을 품음' },
  26: { ways: ['content'], why: '상태 막대 경고' },
  27: { ways: ['content'], why: '처음 화면 버튼·끌어 놓기 칸' },
  28: { ways: ['aria-label'], why: '처음 화면 끝 링크 — 483차: 새 창이라 이름은 보이는 글을 품는 「…(새 창)」(WCAG G201 — 제목 막대 1번 줄과 같은 원문, 영어·독일어 보이는 글 번역을 맞춤)' },
  29: { ways: ['content'], why: '최근 문서(지우기 ✕는 아이콘만)' },
  30: { ways: ['content'], why: '메뉴 항목' },
  31: { ways: [], why: '그림 저장 선택 라벨 — 셈은 안 입력(17번)' },
  32: { ways: ['content'], why: '최근 측정 줄' },
  33: { ways: [], why: '걷기 조이스틱 — 글 없음(셈 밖 역할)' },
  34: { ways: [], why: '3D 보기 캔버스 — 코어(jsdom에 그리지 않음)' },
  35: { ways: ['aria-label'], why: '긴 값 글 칸 — 그리지 않음, 이름 「{0} 전체 값」이 이웃 열쇠(파일 글)를 품음 — 사전 짝' },
  36: { ways: [], why: '창 가르개 — 글 없음' },
  37: { ways: [], why: '숨긴 파일 입력·바로 가기 본문(region — 이름은 제목 labelledby)' },
  38: { ways: ['content'], why: '건너뛰기 링크 — 보이는 글(초점이 든 동안만 보임 — 323차)' },
  39: { ways: ['content'], why: '처음 화면 「주소로 열기」 — 보이는 글(유입 ④-1)' },
};

/** 그리지 않는 칸: [칸, 보이는 글 열쇠, 이름 열쇠](측정 도구 조각 measure.ts mountGuideDelete, 파일 글 틀 — {0}은 파일 글이 그대로 든다) */
const PAIRS: readonly (readonly [cell: string, shown: string, name: string])[] = [
  ['고른 것 카드 안내 모두 고르기 .sel-all(손가락)', GUIDE_SELECT_ALL_TEXT, GUIDE_SELECT_ALL_LABEL],
  ['고른 것 카드 고른 안내 숨기기 .sel-hide', GUIDE_HIDE_TEXT, GUIDE_HIDE_LABEL],
  ['고른 것 카드 지우기 .sel-del(안내점 하나)', GUIDE_DELETE_TEXT, guideDeleteLabel(1, 0)],
  ['고른 것 카드 지우기 .sel-del(안내선 하나)', GUIDE_DELETE_TEXT, guideDeleteLabel(0, 1)],
  ['고른 것 카드 지우기 .sel-del(여럿)', GUIDE_DELETE_TEXT, guideDeleteLabel(2, 1)],
  ['나무·윗단계·찾기 줄 보이기 체크(이웃 줄 이름)', '{0}', '{0} 보이기'],
  ['태그 줄 보이기 체크', '{0}', '태그 {0} 보이기'],
  ['태그 폴더 줄 보이기 체크', '{0}', '태그 폴더 {0} 보이기'],
  ['긴 값 글 칸(이웃 열쇠)', '{0}', '{0} 전체 값'],
  // 484차: 다른 사이트 받기 실패 알림에만 그리는 링크 — 새 창이라 이름은 보이는 글을 품는 「…(새 창)」(WCAG G201, sourcelink484)
  ['받기 실패 알림 원래 주소 열기 .notice-link(새 창)', '원래 주소 열기', '원래 주소 열기(새 창)'],
];

/** 측정값 칸 안내 수 ✕를 그리는 수(안내점·안내선)와 언어마다 보이는 글·풀이(title — 244차: 이름은 보이는 글) */
const GUIDES = [
  [3, 0],
  [0, 2],
  [1, 2],
] as const;
const CLEAR: Record<Code, readonly (readonly [shown: string, title: string])[]> = {
  ko: [
    ['안내점 3', '안내점 3개 지우기'],
    ['안내선 2', '안내선 2개 지우기'],
    ['안내 3', '안내점 1개와 안내선 2개 지우기'],
  ],
  // 347차: 영어·독일어 풀이는 수와 상관없는 「이름: 수」 꼴(전에는 「Clear 1 guide points」·「1 Hilfspunkte」 — tests/plural347.test.ts)
  en: [
    ['Guide points 3', 'Clear guide points: 3'],
    ['Guide lines 2', 'Clear guide lines: 2'],
    ['Guides 3', 'Clear guide points: 1, guide lines: 2'],
  ],
  ja: [
    ['ガイド点 3', 'ガイド点 3 個を消去'],
    ['ガイド線 2', 'ガイド線 2 本を消去'],
    ['ガイド 3', 'ガイド点 1 個とガイド線 2 本を消去'],
  ],
  'zh-CN': [
    ['参考点 3', '清除 3 个参考点'],
    ['参考线 2', '清除 2 条参考线'],
    ['参考对象 3', '清除 1 个参考点和 2 条参考线'],
  ],
  de: [
    ['Hilfspunkte 3', 'Hilfspunkte löschen: 3'],
    ['Hilfslinien 2', 'Hilfslinien löschen: 2'],
    ['Hilfselemente 3', 'Löschen – Hilfspunkte: 1, Hilfslinien: 2'],
  ],
};

// ───────────────────────── 다섯 언어로 그리기 ─────────────────────────

/** 시험에서 부르는 앱 안쪽 */
interface Inner {
  doc: SkpDoc | null;
  panel: Panel;
  vcb: Vcb;
  els: { notice: HTMLElement; measureBar: HTMLElement; selBar: HTMLElement; camBar: HTMLElement; updateBar: HTMLElement };
  refreshChrome(): void;
  renderSceneTabs(): void;
  toggleThemeMenu(): void;
  closeMenu(): void;
}

/** DOM이 매크로 작업 세 차례 잇달아 조용할 때까지(MutationObserver — 공용 규칙 13번, 마감 5초) */
async function tick(): Promise<void> {
  let changed = false;
  const watch = new MutationObserver(() => {
    changed = true;
  });
  watch.observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  try {
    for (let quiet = 0, end = Date.now() + 5_000; quiet < 3 && Date.now() < end; ) {
      changed = false;
      await new Promise((r) => setTimeout(r, 0));
      quiet = changed ? 0 : quiet + 1;
    }
  } finally {
    watch.disconnect();
  }
}
/** 조건을 시간으로 기다린 뒤 번역층을 기다린다(마감 — 지나면 던진다) */
async function until(ok: () => boolean, ms = 5000): Promise<void> {
  for (const end = Date.now() + ms; !ok() && Date.now() < end; ) await new Promise((r) => setTimeout(r, 10));
  if (!ok()) throw new Error(`${ms} ms 안에 기다린 일이 일어나지 않음: ${String(ok)}`);
  await tick();
}
/** 공용 언어 메뉴로 바꾼다(사전을 받은 뒤 번역층·앱 languagechange까지) */
async function choose(code: Code): Promise<void> {
  document.querySelector<HTMLButtonElement>(`.language-list [data-language="${code}"]`)!.click();
  await until(() => document.documentElement.lang === code);
}
/** 브라우저가 조각을 받지 못한 꼴의 오류(core.ts isChunkLoadError가 알아본다) */
const chunkError = (name: string): TypeError => new TypeError(`Failed to fetch dynamically imported module: http://x/assets/${name}-x.js`);

interface Seen {
  lang: Code;
  state: string;
  row: number | null;
  sig: string;
  shown: string;
  name: string;
  way: Way;
  title: string;
}
const SEEN: Seen[] = [];
const PAIRED: { lang: Code; cell: string; shown: string; name: string }[] = [];
const one = (s: string): string => s.replace(/\s+/g, ' ').trim();

let dispose: (() => void) | undefined;
beforeAll(async () => {
  // 패널이 기다리지 않고 받는 조각(탭 몸통·속성 사전)을 미리(ci-guard 5 — uilang214·targetsize235 꼴)
  await (await import('../../src/app/panel')).loadPanelTabs();
  await import('../../src/app/attrview');
  if (typeof Element.prototype.scrollIntoView !== 'function') Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: mediaMatch(q), media: q, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }));
  history.replaceState(null, '', '/opencad-skp/');
  const root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  const a = app as unknown as Inner;
  dispose = await installLocalization(root, (...x) => app.loadFailed(...x));
  await tick();
  const bytes = sampleSkpBytes(undefined, (s) => s);
  const d = createDoc(SAMPLE_NAME, bytes.length, { scene: skpToScene(bytes, { name: SAMPLE_NAME, outline: true }), ms: 12 });
  for (const lang of CODES) {
    if (lang !== 'ko') await choose(lang);
    // 언어마다 마디의 글·이름이 앞에서 본 것과 같으면 다시 세지 않는다(도구 막대처럼 상태가 바뀌어도 그대로인 마디)
    const done = new WeakMap<Element, string>();
    const take = (state: string): void => {
      selfCache = new Map();
      for (const el of document.querySelectorAll(CLICK)) {
        if (el.matches('label') || el.matches(CONTAINER) || !shown(el)) continue;
        const key = `${el.textContent}|${el.getAttribute('aria-label')}|${el.getAttribute('title')}|${labelable(el) ? labelsOf(el) : ''}`;
        if (done.get(el) === key) continue;
        const v = visible(el);
        if (!norm(v)) continue;
        done.set(el, key);
        const [name, way] = nameOf(el);
        SEEN.push({ lang, state, row: AUDIT.find(([s]) => el.matches(s))?.[1] ?? null, sig: sig(el), shown: one(v), name: one(name), way, title: el.getAttribute('title') ?? '' });
      }
    };
    // 처음 화면(문서 없음)
    a.doc = null;
    a.refreshChrome();
    a.renderSceneTabs();
    await tick();
    take('처음 화면');
    // 문서: 장면 탭·상태 막대, 패널 태그·구성·정보 탭
    a.doc = d;
    a.refreshChrome();
    a.renderSceneTabs();
    for (const tab of ['tags', 'outline', 'info'] as const) {
      d.panelTab = tab;
      a.panel.show(d);
      await (tab === 'info' ? until(() => !!a.panel.el.querySelector('.scene-card')) : tick());
      take(`패널 ${tab}`);
    }
    d.panelTab = 'outline';
    for (let i = 0; i < (d.tree?.count ?? 0); i++) d.expanded.add(i);
    a.panel.rerender();
    await tick();
    take('나무 모두 펼침');
    d.panelTab = 'entity';
    d.selection = { kind: 'node', index: 0 };
    a.panel.rerender();
    await until(() => !a.panel.el.querySelector('.pbody > div:empty'), 2000);
    take('선택 탭');
    d.selection = null;
    // 측정·고른 것·카메라 띠·새 판 띠·측정값 칸(측정·고르기·걷기·새 판에서 보이는 칸 — hidden만 풂), 측정값 칸 안내 수 세 꼴
    const bars = [a.els.measureBar, a.els.selBar, a.els.camBar, a.els.updateBar, a.vcb.el];
    for (const b of bars) b.hidden = false;
    for (const [p, l] of GUIDES) {
      a.vcb.setGuides(p, l);
      await tick();
      take(`띠·측정값 칸 안내 ${p}·${l}`);
    }
    a.vcb.setGuides(0, 0);
    for (const b of bars) b.hidden = true;
    // 앱 설정 메뉴, 받기 실패 알림(다시 시도)
    a.toggleThemeMenu();
    await tick();
    take('앱 설정 메뉴');
    a.closeMenu();
    // 앱은 받지 못한 까닭을 콘솔에 적는다(시험 출력에 다섯 번 남지 않게 그동안만 막음)
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    app.loadFailed('키보드 바로 가기', () => undefined, chunkError('shortcuts'));
    quiet.mockRestore();
    await tick();
    take('받기 실패 알림');
    (a.els.notice.lastElementChild as HTMLElement).click();
    await tick();
    // 그리지 않는 칸: 같은 언어 화면의 앱 번역
    for (const [cell, v, n] of PAIRS) PAIRED.push({ lang, cell, shown: uiText(v), name: uiText(n) });
  }
}, 60_000);
afterAll(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('244차: 보이는 이름표가 이름에 든다(WCAG 2.5.3 — 다섯 언어 화면)', () => {
  it('다섯 언어 모두 그렸고, 글이 보이는 누를 칸은 모두 누르는 칸 표의 한 줄에 들며 이름 꼴이 그 줄의 꼴이다(따로 단 이름이 있는 줄은 언어마다 같다)', () => {
    for (const lang of CODES) expect(SEEN.filter((s) => s.lang === lang).length, lang).toBeGreaterThan(40);
    expect(SEEN.filter((s) => s.row === null).map((s) => s.sig)).toEqual([]);
    const off = new Set(SEEN.filter((s) => !NAMES[s.row!]!.ways.includes(s.way)).map((s) => `${s.sig} — 표 ${s.row}번 줄: ${s.way}`));
    expect([...off].sort()).toEqual([]);
    for (const lang of CODES) {
      const rows = [...new Set(SEEN.filter((s) => s.lang === lang && (s.way === 'aria-label' || s.way === 'labelledby')).map((s) => s.row!))].sort((x, y) => x - y);
      // 250차: 찾기 칸(18)은 이름표가 이름이라 따로 단 이름이 없다. 483차: 처음 화면 끝 새 창 링크(28)는 「…(새 창)」 이름(G201 — 보이는 글을 품음)
      expect(rows, lang).toEqual([1, 5, 17, 23, 25, 28]);
    }
  });

  it('제목 막대·도구 막대 글 보이는 버튼 27개(176차 셈과 같음)는 다섯 언어 화면 모두 이름이 보이는 글을 담는다', () => {
    for (const lang of CODES) {
      const bar = SEEN.filter((s) => s.lang === lang && (s.row === 1 || s.row === 5));
      expect(bar.length, lang).toBe(27);
      expect(bar.filter((s) => !norm(s.name).includes(norm(s.shown))).map((s) => `${s.shown} ↔ ${s.name}`), lang).toEqual([]);
    }
  });

  it('그린 칸: 다섯 언어 화면에서 이름이 보이는 글을 담는다', () => {
    const miss = SEEN.filter((s) => !norm(s.name).includes(norm(s.shown))).map((s) => `${s.lang} ${s.state} ${s.sig}: 「${s.shown}」 ↔ 「${s.name}」`);
    expect(miss).toEqual([]);
  });

  it('고친 것: 측정값 칸 안내 수 ✕는 이름이 보이는 글이고(따로 단 이름 없음) 무엇을 하는지는 풀이(title) — 다섯 언어', () => {
    for (const lang of CODES) {
      const got = SEEN.filter((s) => s.lang === lang && s.sig === 'button.vcb-btn.vcb-clear').map((s) => [s.way, s.shown, s.name, s.title]);
      expect(got, lang).toEqual(CLEAR[lang].map(([shown, title]) => ['content', shown, shown, title]));
    }
  });

  it('그리지 않는 칸(측정 도구 조각의 고른 안내 셋·파일 글 틀 이름): 같은 언어 화면의 번역에서 이름이 보이는 글을 담는다', () => {
    expect(PAIRED.length).toBe(CODES.length * PAIRS.length);
    expect(PAIRED.filter((p) => !norm(p.name).includes(norm(p.shown))).map((p) => `${p.lang} ${p.cell}: 「${p.shown}」 ↔ 「${p.name}」`)).toEqual([]);
    // 고친 값(중국어 — 보이는 글 「全部」 낱말로, 같은 사전에 겹치는 값 없음)
    expect(PAIRED.find((p) => p.lang === 'zh-CN' && p.cell.includes('.sel-all'))?.name).toBe('选择全部可见参考对象');
  });

  it('src/app에서 이름을 따로 다는 글자(aria-label·aria-labelledby) 수는 파일마다 표와 같다 — 새 자리는 그 칸의 보이는 글·이름을 표에 더한 뒤(그리지 않는 상태의 칸도)', () => {
    const dir = resolve(__dirname, '../../src/app');
    const got = Object.fromEntries(
      readdirSync(dir)
        .filter((f) => f.endsWith('.ts'))
        .sort()
        .map((f) => [f, readFileSync(resolve(dir, f), 'utf8').match(/aria-label/g)?.length ?? 0] as const)
        .filter(([, n]) => n > 0),
    );
    // 244차: vcb.ts 5 → 4(안내 수 ✕의 이름 달기를 지움). 250차: infotab.ts 12 → 11(찾기 칸의 이름 달기를 지우고 보이는 이름표로)
    // 320차: panel.ts 14 → 15(묶음 절 이름 = 보이는 제목), infotab.ts 11 → 12(정의 표 이름 = 절 제목) — 누를 칸이 아닌 절·표라 이름 꼴 표 밖
    // 326차: panel.ts 15 → 16(태그 색 칸 그림 역할의 이름 = 색 값 — WCAG 1.1.1, nontext326) — 보이는 글 없는 그림이라 이름 꼴 표 밖
    // 유입 ④-1: openurl.ts 1(파일 주소 창 이름 = 보이는 제목 aria-labelledby — 누를 칸이 아닌 상자라 이름 꼴 표 밖)
    // 483차: app.ts 32 → 34(처음 화면 끝 새 창 링크 둘의 이름 = 보이는 글을 품는 「…(새 창)」 — WCAG G201, newwindow483; 이름 꼴 표 28번 줄)
    // 484차: app.ts 34 → 35(받기 실패 알림 「원래 주소 열기」의 이름 = 「원래 주소 열기(새 창)」 — G201, sourcelink484; 그리지 않는 칸 짝 표 PAIRS 끝 줄)
    // 559차: exportmesh.ts 3(3D 파일 저장 창 이름 = 보이는 제목·닫기 = 풀이와 같은 글·진행 막대 — 앞 둘은 그림 저장 창과 같은 꼴, 막대는 보이는 글 없음)
    // 561차: compareview.ts 4(진행 막대 = 보이는 단추 글·보일 것 체크 = 감싼 글·이전/다음 차이 = 풀이와 같은 글·오가는 줄 묶음), printscale.ts 3(축척·직접 넣기·종이 — 보이는 이름표는 묶음 「인쇄 크기」, 칸 안은 고른 값)
    // 565차: nestview.ts 1(원판 배치 그림 role=img — 누를 칸이 아니고, 바로 위 보이는 제목 「n번 원판」이 이름에 든다)
    // 569차: nestview.ts 1 → 3(토막 줄의 묶음 이름 「토막 n」 — 누를 칸이 아니고, 「지우기」 단추의 「토막 n 지우기」는 보이는 글을 품는다 — 네 언어도)
    // 575차: edgeview.ts 2(테이프 두께 묶음의 이름 = 바로 위에 보이는 재질의 이름, 그 이름을 옮기지 않게 하는 표시 — 칸의 이름은 감싼 글). 583차 +1: 「그 변 모두」 묶음의 이름 「변의 일부에만 있는 엣지」 — 누를 칸이 아니다
    // 572차: versusview.ts 1(진행 막대 = 곁의 상태 줄과 같은 글)
    // 595차: spares.ts 1(남은 부품을 고르는 칸들의 묶음 이름 — 누를 칸이 아니고, 칸마다의 이름은 감싼 글)
    // 592차: furnview.ts 1(줄마다의 가구 번호 칸 — 보이는 이름표가 없어 칸의 이름으로만, 곁의 글은 그 줄의 묶음 이름)
    // 591차: platesview.ts +1(단추 묶음의 이름 = 그 앞에 보이는 글) · packview.ts 2(넣을 것의 묶음 = 그 안 체크의 감싼 글이 이름, 진행 막대 = 곁의 상태 줄과 같은 글)
    // 563차: platesview.ts 2(범위 묶음 「담을 것」 = 그 안 라디오의 감싼 글이 이름·진행 막대 = 곁의 상태 줄과 같은 글)
    // 579차: barview.ts 1(원재의 배치도 role=img — 누를 칸이 아니고, 바로 위 보이는 제목 「n번 원재」가 이름에 든다). 581차 +2: 가진 토막의 줄(role=group 「토막 n」)과 그 지우기 단추(「토막 n 지우기」 — 보이는 「지우기」가 든다)
    // 589차: apartview.ts 1(떨어뜨리기 막대 — 이름이 보이는 글과 같다. 감싼 이름표에 든 「40%」까지 이름이 되지 않게 따로 단다)
    // 596차: goodsview.ts 1(셀 종류를 고르는 칸 — 보이는 이름표가 없고 곁의 줄 단추가 이름이다), spares.ts +1(「되돌리기」 — 「남은 부품 N번 되돌리기」로 보이는 글을 품는다)
    // 599차: orderview.ts 4(「칸 N 위로 · 아래로 · 지우기」 — 보이는 「위로」 · 「아래로」 · 「지우기」를 품는다, 굴리는 표의 이름)
    // 600차: ordersample.ts 1(견본의 묶음 = 그 안의 제목과 같은 글) · sheetsview.ts 5(「평면도 위로 · 아래로」 — 보이는 「위로」 · 「아래로」를 품는다, data-i18n-keep의 속성 이름 둘, 진행 막대 = 곁의 상태 줄과 같은 글)
    // 601차: shopview.ts 8(상자의 제목, 고르는 칸의 묶음 넷, 원판을 고르는 단추 「1번 원판 · 자를 것 4개 남음」 — 보이는 번호 「1」을 품는다, 하나씩 표시하는 「+」 · 「−」의 이름과 data-i18n-keep의 속성 이름)
    // 605차: quoteview.ts 2(더하는 줄 하나를 묶은 자리의 이름과, 그 줄의 「지우기」 — 「더하는 줄 2 지우기」로 보이는 글이 든다)
    // 604차: checkview.ts 2(3D 위의 띠와 볼 것들을 묶은 자리의 이름 — 단추와 체크의 이름은 보이는 글 그대로다)
    // 603차: shopview.ts +5(가구마다의 「차례대로 붙이기」 — 보이는 글을 뒤에 품고 앞에 가구의 이름을 단다, 단계를 고르는 묶음과 그 단추 「3단계 · 조립할 것 2개 남음」 — 보이는 「3」을 품는다, data-i18n-keep의 속성 이름 둘), stepview.ts 2(단계의 단추 「3단계 · 앞으로 옮기기」 — 보이는 글을 품는다, 그 묶음 「3단계의 차례 고치기」)
    // 602차: barview.ts +1 · nestview.ts +2(굳은 원판과 원재의 빈 자리의 묶음 = 그 안의 안내와 같은 말, 원판마다의 굳히는 단추 「N번 원판 굳히기」 — 보이는 「굳히기」를 품고, 눌린 때의 「굳힌 것 풀기」는 aria-pressed로도 안다)
    // 598차: costview.ts 2(「비용 N 지우기」 — 보이는 「지우기」를 품는다, 비용 한 줄의 묶음 이름)
    // 608차: installview.ts 2(차례를 앞뒤로 옮기는 단추들 — 보이는 「앞으로 옮기기」를 뒤에 품고 앞에 놓을 것의 이름을 단다)
    // 609차: poolview.ts 5(현장마다의 단추 — 보이는 글을 뒤에 품고 앞에 현장의 이름을 단다 — 두 자리 · 읽는 중의 막대 · 묻는 상자 둘의 이름)
    // 611차: matchview.ts 3(줄마다의 단추 — 보이는 글을 뒤에 품고 앞에 부품이나 묶음의 이름을 단다 — 와 data-i18n-keep의 속성 이름, 앞에서 본 모양의 이름)
    // 613차: nestview.ts +1(굳은 원판의 남는 토막의 묶음 — 누를 칸이 아니다), setsview.ts 3(표의 칸과 data-i18n-keep의 속성 이름 — 보이는 이름표는 머리 줄에 있고 이름이 그 글을 품는다, 「지우기」 단추의 「n번 구멍을 틀에서 빼기」는 아래의 감사가 아니라 표에서 본다)
    // 614차: resizeview.ts 5(표의 칸 「n번째 줄 폭」 — 보이는 이름표는 머리 줄에 있고 이름이 그 글을 품는다, 이름표가 감싼 고르는 칸에 덧붙인 이름, 진행 막대와 data-i18n-keep의 속성 이름)
    // 618차: runview.ts +2(줄마다의 「좌우 뒤집기」 — 「{줄} {번호}: 좌우 뒤집기」로 머리 줄에 보이는 글이 든다 — 과 data-i18n-keep의 속성 이름)
    // 620차: leadview.ts 7(표를 묶은 자리의 이름, 할 일을 볼 날, 수와 날짜의 칸 — 「{공정}: {보이는 이름}」으로 보이는 글이 든다 — 과 data-i18n-keep의 속성 이름)
    // 619차: resizeview.ts +2(새 두께와 그대로 둘 면 — 줄의 이름을 앞에 품는다), scan.ts 1(카메라로 보는 모습), shopview.ts +5(몇째 장의 묶음과 단추 · 한 장의 단계의 묶음 · 단계마다의 「+」 「−」 — 보이는 글을 품는다 — 과 data-i18n-keep의 속성 이름)
    // 617차: runview.ts 8(길이의 칸 · 고르는 칸 · 줄과 장마다의 단추 — 「{줄} {번호}: {보이는 이름}」으로 보이는 글이 든다 — 과 data-i18n-keep의 속성 이름, 나눈 법의 묶음, 진행 막대)
    // 616차: finishview.ts +2(그림이 덮는 폭과 높이 · 그림을 넣고 빼는 단추 — 「{재질}: 그림 빼기」로 보이는 글이 든다), fitview.ts 7(표의 칸 · 귀 · 기둥의 칸과 빼기 단추, 고르는 칸 — 「{표} {줄}: {보이는 이름}」으로 보이는 글이 든다 — 과 data-i18n-keep의 속성 이름, 진행 막대)
    // 615차: finishview.ts 5(적어 둔 재질의 색 칸과 「지우기」 — 「{재질} 지우기」로 보이는 글이 든다 — 과 data-i18n-keep의 속성 이름, 진행 막대), proposalview.ts 2(제안서를 묶은 자리의 이름과 「빼기」 — 「방향 1 빼기」로 보이는 글이 든다)
    // 610차: stockview.ts 4(줄마다의 단추 — 보이는 글을 뒤에 품고 앞에 재료의 이름을 단다 — 와 data-i18n-keep의 속성 이름, 묻는 상자 둘의 이름)
    // 622차: paintview.ts 10(도료의 수와 부품마다 고치는 칸 · 그 면의 묶음 · 빼기 — 보이는 글 앞에 도료나 부품의 이름을 붙인 것, 표와 3D의 색의 목록 — 보이는 머리글과 같은 글), leadview.ts +4(끼울 공정의 어디에 끼우나 · 앞으로 옮기기 · 빼기 — 보이는 글 앞에 공정의 이름)
    // 621차: remakeview.ts 2(까닭의 단추를 묶은 자리의 이름 — 보이는 머리글과 같은 글, 다시 살 수의 칸 — 보이는 글이 없다)
    // 623차: hingeview.ts 11(표의 칸과 빼기 — 줄 번호와 열 머리글, 붙여넣을 표 · 표의 묶음 — 보이는 머리글과 같은 글)
    // 624차: routeview.ts 6(공구를 지우는 단추와 프로그램을 받는 단추 — 이름이 보이는 글을 품고 어느 것인지 덧붙인다, 공구의 길 그림 role=img — 누를 칸이 아니다. data-i18n-keep의 속성 이름까지)
    // 626차: surveyview.ts 3(답의 기호와 수에 말로 적은 답을 붙인다 — 보이는 기호는 읽히지 않는다, 표의 묶음)
    // 625차: holeview.ts 3(빼기 · 3D에서 보기 — 이름이 보이는 글을 품고 어느 구멍인지 앞에 붙인다, 진행 막대), railview.ts 11(표의 칸과 빼기 — 줄 번호와 열 머리글, 붙여넣을 표 · 표의 묶음 — 보이는 머리글과 같은 글)
    // 627차: topview.ts 4(빼기 — 이름이 보이는 글을 품고 어느 원판과 이음인지 앞에 붙인다, 이음의 칸 묶음 — 보이는 글과 같은 말, 진행 막대), poolview.ts +3(가구마다의 답: 표와 기호 — 기호의 말, 칸의 이름을 옮기지 않는다는 표시)
    // 628차: platesview.ts +2(함께 고치는 것의 고치기 · 빼기 · 더하기 — 이름이 보이는 글을 품고 무엇인지 앞에 붙인다. data-i18n-keep의 속성 이름까지)
    // 630차: nicheview.ts 3(빼기 — 이름이 보이는 글을 품고 몇째 넣을 곳인지 앞에 붙인다, 답의 표의 묶음 — 보이는 머리글과 같은 글. data-i18n-keep의 속성 이름까지)
    // 631차: hangview.ts 4(표의 칸 — 가구의 이름과 머리글을 함께 말한다. 거는 장의 체크 — 보이는 이름표를 품는다. 표 셋의 묶음 — 보이는 머리글과 같은 글. data-i18n-keep의 속성 이름까지)
    // 632차: lightview.ts 10(빼기 단추 셋 — 어느 조명이나 물건인지와 보이는 글을 함께 말한다. 표와 토막마다 달기의 묶음 — 보이는 머리글과 같은 글. data-i18n-keep의 속성 이름까지)
    // 633차: dropview.ts 7(맞추기와 빼기 단추 셋 — 어느 자리나 기구인지와 보이는 글을 함께 말한다, 짓는 진행 막대. data-i18n-keep의 속성 이름까지)
    // 634차: rowview.ts 5(칸과 체크 — 어느 장의 것인지와 보이는 글을 함께 말한다, 짓는 진행 막대. data-i18n-keep의 속성 이름까지)
    // 635차: backview.ts 2(담을 것의 묶음 이름, 만드는 진행 막대)
    // 636차: frontview.ts 4(줄마다의 체크 — 어느 줄의 것인지와 보이는 글을 함께 말한다, 표의 번호 단추 — 번호와 이름, 짓는 진행 막대)
    // 640차: insideview.ts +2(서랍마다의 본보기를 고르는 칸 — 서랍 이름과 「본보기로 쓸 서랍」. 다는 줄과 그대로 두는 표시)
    // 639차: insideview.ts +2(서랍의 빼기와 되돌리기 — 서랍 이름과 단추의 글)
    // 638차: insideview.ts 7(선반의 높이의 칸 — 곁의 선반 이름이 이름의 앞에 든다, 빼기와 되돌리기 — 선반 이름과 단추의 글, 짓는 진행 막대)
    // 637차: doorview.ts 2(표의 번호 단추 — 번호와 크기와 몇 짝인가, 짓는 진행 막대)
    expect(got).toEqual({ 'insideview.ts': 11, 'doorview.ts': 2, 'frontview.ts': 4, 'backview.ts': 2, 'rowview.ts': 5, 'dropview.ts': 7, 'lightview.ts': 10, 'hangview.ts': 4, 'nicheview.ts': 3, 'topview.ts': 4, 'surveyview.ts': 3, 'holeview.ts': 3, 'railview.ts': 11, 'hingeview.ts': 11, 'routeview.ts': 6, 'paintview.ts': 10, 'remakeview.ts': 2, 'apartview.ts': 1, 'app.ts': 35, 'attrview.ts': 2, 'barview.ts': 4, 'checkview.ts': 2, 'compareview.ts': 4, 'costview.ts': 2, 'edgeview.ts': 3, 'exporter.ts': 2, 'exportmesh.ts': 3, 'finishview.ts': 7, 'fitview.ts': 7, 'furnview.ts': 1, 'goodsview.ts': 1, 'i18n.ts': 4, 'installview.ts': 2, 'infotab.ts': 12,'joystick.ts': 1, 'leadview.ts': 11, 'matchview.ts': 3, 'measure.ts': 6, 'nestview.ts': 6, 'openurl.ts': 1, 'ordersample.ts': 1, 'orderview.ts': 4, 'packview.ts': 2, 'panel.ts': 16, 'picklist.ts': 2, 'platesview.ts': 5, 'poolview.ts': 8, 'printscale.ts': 3, 'proposalview.ts': 2, 'runview.ts': 10, 'quoteview.ts': 2, 'resizeview.ts': 7, 'scan.ts': 1, 'setsview.ts': 3, 'sheetsview.ts': 5, 'shopview.ts': 21, 'shortcuts.ts': 3, 'spares.ts': 2, 'stepview.ts': 2, 'stockview.ts': 4, 'vcb.ts': 4, 'versusview.ts': 1 });
  });
});
