/**
 * 333차: 긴 글 읽기 꼴(WCAG 1.4.8 시각적 표현 — AAA라 어김이 아닌 판단 거리, 한쪽으로 크게 벗어난 것만 고친다).
 * 난독·저시력·인지 장애 사용자는 너무 긴 줄·빽빽한 줄 간격·양쪽 맞춤·문단 사이 틈 없음에서 글을 놓친다.
 * 앱이 보여 주는 글 덩이 21(처음 화면·정적 소개·단축키 창·정보 탭·패널 아래 띠·3D 보기 위 띠·알림 상자·새 판 띠·대화 상자 등)마다
 * 넓은 화면(1920px)에서 그 칸의 최대 너비(px) ÷ 글자 크기(px)와, 다섯 언어 가운데 가장 긴 글의 길이(라틴 0.5em·한글/한자/가나 1em — 40em = 라틴 80자·CJK 40자)를
 * 견줘 한 줄 최대 길이를 어림한다: 40em 넘으면 「줄 김」(판단 거리), 60em 넘으면 고칠 거리(그 글 칸만 max-width: 40em).
 * 글 목록(texts)은 칸이 60em보다 넓은 덩이에만 둔다(그 칸에 뜨는 글 전부 — 사전 넷으로 옮김); 칸이 60em 밑인 덩이는 글이 칸을 꽉 채운다고 본다(가장 나쁜 때).
 * 셈 밖: 코어 안(3D 보기 안 글·뷰 큐브), site-kit 안(언어 메뉴), 사용자 문서 글(구성 요소·태그·장면 이름), 한 줄 단추·표 칸·라벨.
 * 고친 것: 카메라 띠 걷기 안내(.cam-bar .mb-sub) — 독일어 97.5em(195자)이 한 줄이던 것 → max-width 40em.
 * 앱을 띄우지 않는 정적 셈(소스 CSS·index.html·사전·소스 글만 읽음). 표·셈은 .runtime/r333/readable-table.md.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

interface Rule {
  sels: string[];
  body: string;
  media: string[];
}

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

const ROOT = resolve(__dirname, '../..');
const read = (f: string): string => readFileSync(resolve(ROOT, f), 'utf8');
const CSS = read('src/app/styles.css').replace(/\/\*[\s\S]*?\*\//g, '');
const RULES = readRules(CSS);
const HTML = read('index.html');
const LANGS = ['en', 'de', 'ja', 'zh-CN'] as const;
const DICTS = LANGS.map((l) => [l, JSON.parse(read(`site/locales/${l}.json`)) as Record<string, string>] as const);

function declsOf(body: string, out = new Map<string, string>()): Map<string, string> {
  for (const d of body.split(';')) {
    const c = d.indexOf(':');
    if (c > 0) out.set(d.slice(0, c).trim(), d.slice(c + 1).trim());
  }
  return out;
}
/** 넓은 화면(미디어 질의 없는 규칙) 그 선택자의 선언 — 원문 차례로 덮음 */
function base(sel: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const r of RULES) if (!r.media.length && r.sels.includes(sel)) declsOf(r.body, out);
  return out;
}
const BODY = base('body');
const BODY_FONT = /^([\d.]+)px\/([\d.]+)\s/.exec(BODY.get('font') ?? '');
/** 글자 크기(px): 사슬(글 칸 → 조상)에서 처음 정한 값, 없으면 body */
function fontOf(chain: readonly string[]): number {
  for (const s of chain) {
    const d = base(s);
    const v = d.get('font-size') ?? /^([\d.]+px)/.exec(d.get('font') ?? '')?.[1];
    if (v) return parseFloat(v);
  }
  return Number(BODY_FONT?.[1]);
}
/** 줄 간격(배수): 사슬에서 처음 정한 값, 없으면 body */
function lineOf(chain: readonly string[]): number {
  for (const s of chain) {
    const d = base(s);
    const v = d.get('line-height') ?? /^[\d.]+px\/([\d.]+)\s/.exec(d.get('font') ?? '')?.[1];
    if (v) return parseFloat(v);
  }
  return Number(BODY_FONT?.[2]);
}

// 한 글자 폭 어림: 한글·한자·가나·전각 1em, 그 밖 0.5em
const CJK = /[ᄀ-ᇿ⺀-⿟　-ヿ㄰-㆏㐀-䶿一-鿿가-힯豈-﫿＀-￯]/u;
const em = (s: string): number => [...s].reduce((a, c) => a + (CJK.test(c) ? 1 : 0.5), 0);
/** 다섯 언어 가운데 가장 긴 글(em)과 그 언어. 틀 열쇠의 {n}은 세 자리 수로 */
function longest(texts: readonly string[], missing: string[]): [number, string] {
  let best: [number, string] = [0, ''];
  for (const t of texts) {
    const ko = em(t.replace(/\{\d+\}/g, '999'));
    if (ko > best[0]) best = [ko, 'ko'];
    for (const [l, d] of DICTS) {
      const v = d[t];
      if (v === undefined) {
        missing.push(`${l}: ${t}`);
        continue;
      }
      const e = em(v.replace(/\{\d+\}/g, '999'));
      if (e > best[0]) best = [e, l];
    }
  }
  return best;
}
/** 원문이 소스에 그대로 있는지(틀 열쇠는 {n} 자리에 ${…}) */
function srcHas(file: string, key: string): boolean {
  const s = read(file);
  if (!/\{\d+\}/.test(key)) return s.includes(key);
  const re = key.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\\?\{\d+\\?\}/g, '\\$\\{[^}]+\\}');
  return new RegExp(re).test(s);
}

type Verdict = '지킴' | '줄 김' | '고침';
interface Block {
  id: string;
  what: string;
  /** 글 덩이를 만드는 소스 줄 조각(글자 그대로) */
  at: readonly [file: string, marker: string];
  /** 글 칸 → 조상 선택자(글자 크기·줄 간격·제 max-width를 읽음). 첫째가 글 칸 */
  chain: readonly string[];
  font: number;
  lh: number;
  /** 넓은 화면(1920px)에서 칸의 최대 너비(px)와 그 근거 */
  cap: number;
  capWhy: string;
  /** 문단 사이 틈(px), null = 한 문단 */
  gap: number | null;
  /** 칸이 60em보다 넓을 때만: 그 칸에 뜨는 원문 전부와 그 원문이 있는 파일 */
  texts?: readonly string[];
  textsAt?: string;
  verdict: Verdict;
  why: string;
}

const STAGE = 1920; // 처음 화면·패널을 닫은 3D 보기(패널 기본 330이면 1589)
const PANEL_MAX = 720; // layout.ts PANEL_WIDTH_MAX(1920 × 0.7보다 작음)

const CAM_TEXTS = [
  '한 손가락 끌기: 둘러보기 · 조이스틱: 걷기 · 두 손가락: 벌려 앞으로·끌어 옆/위아래 · 두 번 누르기: 그 자리에 서기',
  '끌기: 둘러보기 · W/S·↑/↓: 앞뒤 · A/D: 옆 · ←/→: 돌기 · Shift: 빠르게 · 두 번 누르기: 그 자리에 서기 · Esc: 끝내기(중력을 끄면 E/Q로 위아래)',
  '끌기: 둘러보기 · W/S·↑/↓: 앞뒤 · A/D: 옆 · ←/→: 돌기 · E/Q: 위아래 · Shift: 빠르게 · 두 번 누르기: 그 자리에 서기 · Esc: 끝내기',
  '시야각을 바꾸거나 걷기·2점 투시를 켭니다',
  '평행 투영에서는 시야각을 쓰지 않습니다',
];
// 넓은 화면의 측정 띠는 손가락 기기(pointer: coarse)에서만 보이고 측정 도구 touch = coarse라 손가락 안내만(measureHint의 touch 쪽 글 11)
const TOUCH_HINTS = [
  '줄자: 모서리와 나란한 안내선을 둘 곳을 누르세요',
  '줄자: 안내점을 둘 곳을 누르세요',
  '줄자: 끝점을 누르세요',
  '줄자: 다시 누르면 새로 잽니다',
  '줄자: 안내를 둘 시작점을 누르세요 · 길게 누르면 정밀 조준',
  '줄자: 잴 시작점을 누르세요 · 길게 누르면 정밀 조준',
  '각도기: 기준 방향의 점을 누르세요',
  '각도기: 안내선을 둘 방향의 점을 누르세요',
  '각도기: 잴 방향의 점을 누르세요',
  '각도기: 다시 누르면 새로 잽니다',
  '각도기: 중심점을 누르세요 · 길게 누르면 정밀 조준',
];

const BLOCKS: readonly Block[] = [
  { id: 'R1', what: '처음 화면 소개', at: ['src/app/app.ts', "h('p', { class: 'lead' }"], chain: ['.start .lead'], font: 14, lh: 1.45, cap: 640, capWhy: '.start-card max-width 640px', gap: 18, verdict: '줄 김', why: '45.7em(독일어 79.5em 글이 칸을 채움) — 40~60em 판단 거리' },
  { id: 'R2', what: '처음 화면 사실 목록', at: ['src/app/app.ts', "{ class: 'facts', role: 'list' }"], chain: ['.facts li', '.facts'], font: 13, lh: 1.45, cap: 616, capWhy: '640 − li 안쪽 여백 12+12', gap: 26, verdict: '줄 김', why: '47.4em(일본어 56.5em) — 판단 거리' },
  { id: 'R3', what: '처음 화면 바로 가기 줄', at: ['src/app/app.ts', "h('p', { class: 'keys fine-only' }"], chain: ['.start .keys'], font: 12, lh: 1.45, cap: 640, capWhy: '.start-card 640px', gap: 16, verdict: '줄 김', why: '53.3em(독일어 77em) — 판단 거리(NC 319차 63em은 칸이 넓었음)' },
  { id: 'R4', what: '처음 화면 바닥 글(라이선스·상표)', at: ['src/app/app.ts', "{ class: 'foot' }"], chain: ['.start .foot'], font: 12, lh: 1.7, cap: 640, capWhy: '.start-card 640px', gap: 14, verdict: '줄 김', why: '칸 53.3em(글은 독일어 44em) — 판단 거리' },
  { id: 'R5', what: '최근 문서 안내', at: ['src/app/app.ts', "h('p', { class: 'recent-note' }"], chain: ['.recent-note', '.recent'], font: 12, lh: 1.45, cap: 614, capWhy: '640 − .recent 안쪽 여백 24 − 테두리 2', gap: 6, verdict: '줄 김', why: '칸 51.2em(글은 독일어 49.5em) — 판단 거리' },
  { id: 'R6', what: '정적 소개(JavaScript 전·없음)', at: ['index.html', '<main class="site-intro">'], chain: [], font: 16, lh: 1.7, cap: 728, capWhy: 'index.html .site-intro max-width 760 − 안쪽 여백 16+16', gap: 16, verdict: '줄 김', why: '45.5em — 판단 거리(줄 간격 1.7)' },
  { id: 'R7', what: '단축키 창 설명 칸', at: ['src/app/shortcuts.ts', "h('dd', {}, it.label)"], chain: ['.sc-list dd'], font: 13, lh: 1.5, cap: 312, capWhy: '창 560 − 테두리 2 − 안쪽 여백 32 − 키 칸 200 − 틈 14', gap: 4, verdict: '지킴', why: '24em' },
  { id: 'R8', what: '단축키 창 안내', at: ['src/app/shortcuts.ts', "h('p', { class: 'sc-note fine-only' }"], chain: ['.sc-note'], font: 12, lh: 1.5, cap: 526, capWhy: '창 560 − 테두리 2 − 안쪽 여백 32', gap: 12, verdict: '줄 김', why: '43.8em(독일어 98em 글이 칸을 채움) — 판단 거리' },
  { id: 'R9', what: '정보 탭·패널 풀이 글', at: ['src/app/panel.ts', "export const hint = (text: string): HTMLElement => h('p', { class: 'hint' }, text);"], chain: ['.hint'], font: 12, lh: 1.45, cap: PANEL_MAX - 25, capWhy: '패널 최대 720 − 테두리 1 − .psec 여백 20 − 바깥 여백 4(기본 330이면 25.4em)', gap: 4, verdict: '줄 김', why: '패널을 가장 넓히면 57.9em — 판단 거리' },
  { id: 'R10', what: '정보 탭 도움말·경고 목록', at: ['src/app/infotab.ts', "{ class: 'help' }"], chain: ['.help li', '.help'], font: 13, lh: 1.45, cap: PANEL_MAX - 39, capWhy: '패널 최대 720 − 1 − 20 − 목록 들여쓰기 18', gap: 3, verdict: '줄 김', why: '패널을 가장 넓히면 52.4em — 판단 거리' },
  { id: 'R11', what: '패널 아래 띠(측정 결과·고른 것)', at: ['src/app/panel.ts', "this.foot = h('div', { class: 'pfoot'"], chain: ['.pfoot'], font: 12, lh: 1.55, cap: PANEL_MAX - 21, capWhy: '패널 최대 720 − 1 − 안쪽 여백 20', gap: null, verdict: '줄 김', why: '패널을 가장 넓히면 58.3em — 판단 거리' },
  {
    id: 'R12',
    what: '고른 것 카드(넓은 화면은 고른 안내)',
    at: ['src/app/app.ts', "const selText = h('div', { class: 'mb-text', 'aria-live': 'polite' });"],
    chain: ['.mb-text', '.measure-bar'],
    font: 13,
    lh: 1.3,
    cap: STAGE - 36 - 226,
    capWhy: '3D 보기 1920 − 띠 여백·테두리 36 − 단추 묶음·틈 약 226',
    gap: null,
    texts: ['안내점 {0}개', '안내선 {0}개', '안내점 {0}개·안내선 {1}개'],
    textsAt: 'src/app/measure.ts',
    verdict: '지킴',
    why: '17em(독일어) — 손가락 넓은 화면의 물체 카드는 칸 이름·수 셋과 파일 글(셈 밖)',
  },
  {
    id: 'R13',
    what: '측정 띠 안내(넓은 화면 = 손가락 기기)',
    at: ['src/app/app.ts', "const hint = h('span', { class: 'mb-hint' }, this.measureHint ?? '');"],
    chain: ['.mb-hint', '.mb-text', '.measure-bar'],
    font: 13.5,
    lh: 1.3,
    cap: STAGE - 36 - 282,
    capWhy: '3D 보기 1920 − 36 − 단추 다섯·틈 약 282',
    gap: null,
    texts: TOUCH_HINTS,
    textsAt: 'src/app/measure.ts',
    verdict: '줄 김',
    why: '43em(독일어) — 판단 거리; 키보드 안내(독일어 63em)는 폭 760 밑 창에서만 띠에(32.7em)',
  },
  {
    id: 'R14',
    what: '카메라 띠 안내(걷기·시야각)',
    at: ['src/app/app.ts', "const camText = h('div', { class: 'mb-text cam-text' });"],
    chain: ['.cam-bar .mb-sub', '.mb-sub', '.mb-text', '.measure-bar'],
    font: 12,
    lh: 1.3,
    cap: STAGE - 36,
    capWhy: '3D 보기 1920 − 띠 여백·테두리 36(글이 띠 한 줄을 다 씀 — flex-basis 100%)',
    gap: null,
    texts: CAM_TEXTS,
    textsAt: 'src/app/app.ts',
    verdict: '고침',
    why: '걷기 키 안내 독일어 97.5em(195자)·영어 86.5em·한국어 69.5em이 한 줄 → 글 칸만 max-width 40em',
  },
  { id: 'R15', what: '알림 상자(경고·오류·안내 본문)', at: ['src/app/app.ts', "const box = h('div', { class: 'notice-text', 'data-i18n-skip': '' }"], chain: ['.notice-text', '.notice'], font: 13, lh: 1.45, cap: 568, capWhy: '상자 660 − 테두리 2 − 안쪽 여백 22 − 아이콘 18 − 틈 20 − ✕ 30', gap: 3, verdict: '줄 김', why: '43.7em(독일어 0바이트 안내 63em이 칸을 채움) — 판단 거리(공용 칸)' },
  { id: 'R16', what: '오류 본문(패널 조각 받기 실패 글)', at: ['src/app/panel.ts', "const p = h('p', { class: 'hint', id, role:"], chain: ['.hint'], font: 12, lh: 1.45, cap: PANEL_MAX - 25, capWhy: 'R9와 같은 칸', gap: 4, verdict: '줄 김', why: '57.9em(패널 최대) — 판단 거리' },
  {
    id: 'R17',
    what: '새 판 띠',
    at: ['src/app/app.ts', "{ class: 'update-bar', role: 'status', hidden: true }"],
    chain: ['.update-bar'],
    font: 13,
    lh: 1.45,
    cap: STAGE / 2 - 26,
    capWhy: 'left 50% → 3D 보기 반 960 − 안쪽 여백 24 − 테두리 2(문서 화면 패널 기본이면 59.1em)',
    gap: null,
    texts: ['새 버전이 있습니다. 새로 고치면 열어 둔 파일은 최근 문서에서 다시 엽니다.'],
    textsAt: 'src/app/app.ts',
    verdict: '줄 김',
    why: '53.5em(독일어) — 판단 거리',
  },
  {
    id: 'R18',
    what: '측정 띠 잠깐 알림',
    at: ['src/app/app.ts', "const measureFlash = h('div', { class: 'measure-flash', role: 'status', hidden: true });"],
    chain: ['.measure-flash'],
    font: 12,
    lh: 1.45,
    cap: 1920 - 32 - 20,
    capWhy: 'max-width 100vw − 32 − 안쪽 여백 20',
    gap: null,
    texts: ['안내 두기 켬: 누르면 안내점·안내선을 둡니다', '안내 두기 끔: 재기만 합니다', '복사했습니다', '복사하지 못했습니다'],
    textsAt: 'src/app/app.ts',
    verdict: '지킴',
    why: '36em(영어) — 가운데 맞춤은 1.4.8 기준(양쪽 맞춤) 밖',
  },
  { id: 'R19', what: '그림 저장 창 상태 글', at: ['src/app/exporter.ts', "const status = h('p', { class: 'ex-status', 'aria-live': 'polite' });"], chain: ['.ex-status'], font: 12, lh: 1.45, cap: 294, capWhy: '창 320 − 안쪽 여백 24 − 테두리 2', gap: null, verdict: '지킴', why: '24.5em' },
  { id: 'R20', what: '측정값 칸 말풍선(읽지 못한 값)', at: ['src/app/vcb.ts', "class: 'vcb-msg', role: 'status'"], chain: ['.vcb-msg'], font: 12.5, lh: 1.45, cap: 260, capWhy: 'max-width 280 − 안쪽 여백 18 − 테두리 2', gap: null, verdict: '지킴', why: '20.8em' },
  { id: 'R21', what: '여는 중 단계 글', at: ['src/app/app.ts', "const busyStage = h('div', { class: 'busy-stage' });"], chain: ['.busy-stage'], font: 12, lh: 1.45, cap: 284, capWhy: '카드 380 − 안쪽 여백 36 − 취소 단추·틈 약 60', gap: null, verdict: '지킴', why: '23.7em' },
];

/** 칸 너비 근거 선언(이 값이 바뀌면 표의 cap을 다시 센다) */
const CAP_DECLS: readonly (readonly [string, string, string])[] = [
  ['.start-card', 'max-width', '640px'],
  ['.facts li', 'padding', '9px 12px'],
  ['.facts', 'gap', '8px'],
  ['.recent', 'padding', '10px 12px 8px'],
  ['.sc-box', 'width', 'min(560px, 100%)'],
  ['.sc-body', 'padding', '6px 16px 14px'],
  ['.sc-list', 'grid-template-columns', '200px 1fr'],
  ['.sc-list', 'gap', '4px 14px'],
  ['.psec', 'padding', '8px 10px 4px'],
  ['.hint', 'margin', '4px 2px'],
  ['.help', 'padding-left', '18px'],
  ['.pfoot', 'padding', '8px 10px'],
  ['.measure-bar', 'width', 'max-content'],
  ['.measure-bar', 'max-width', 'calc(100% - 16px)'],
  ['.measure-bar', 'padding', '6px 6px 6px 12px'],
  ['.cam-bar .cam-text', 'flex-basis', '100%'],
  ['.notice', 'width', 'min(660px, calc(100% - 24px))'],
  ['.notice', 'padding', '12px 8px 12px 14px'],
  ['.notice', 'gap', '10px'],
  ['.notice-text', 'gap', '3px'],
  ['.icon-btn', 'width', '30px'],
  ['.update-bar', 'left', '50%'],
  ['.update-bar', 'padding', '8px 10px 8px 14px'],
  ['.measure-flash', 'width', 'max-content'],
  ['.measure-flash', 'max-width', 'calc(100vw - 32px)'],
  ['.measure-flash', 'text-align', 'center'],
  ['.export-dialog', 'width', 'min(320px, calc(100% - 24px))'],
  ['.vcb-msg', 'max-width', 'min(280px, 80vw)'],
  ['.busy-card', 'width', 'min(380px, calc(100% - 32px))'],
  ['.start .lead', 'margin', '0 0 18px'],
  ['.start .keys', 'margin', '16px 0 0'],
  ['.start .foot', 'margin', '14px 0 0'],
  ['.recent-note', 'margin', '6px 0 0'],
  ['.sc-note', 'margin', '12px 0 0'],
  ['.help li', 'margin', '3px 0'],
];

const SITE_INTRO = /\.site-intro \{ max-width: (\d+)px; margin: 0 auto; padding: 32px (\d+)px; font: (\d+)px\/([\d.]+) /.exec(HTML);
/** 제 max-width(em) — 고친 글 칸 */
const ownEm = (b: Block): number | null => {
  const v = b.chain.length ? base(b.chain[0]!).get('max-width') : undefined;
  const m = v ? /^([\d.]+)em$/.exec(v) : null;
  return m ? Number(m[1]) : null;
};
const r1 = (n: number): number => Math.round(n * 10) / 10;
/** 그 덩이의 넓은 화면 한 줄 최대 길이(em): 글 길이·칸 너비·제 max-width 가운데 작은 것 */
function lineEm(b: Block, missing: string[]): { line: number; without: number; lang: string } {
  const capEm = b.cap / b.font;
  const [textEm, lang] = b.texts ? longest(b.texts, missing) : [Infinity, '칸을 채움'];
  const without = Math.min(textEm, capEm);
  const own = ownEm(b);
  return { line: r1(Math.min(without, own ?? Infinity)), without: r1(without), lang };
}
const judge = (line: number): Verdict | '어김' => (line <= 40 ? '지킴' : line <= 60 ? '줄 김' : '어김');

describe('333차: 긴 글 읽기 꼴(WCAG 1.4.8) — 글 덩이 21의 넓은 화면 줄 길이·줄 간격·문단 틈·맞춤·줄 바꿈', () => {
  it('표의 자리·글자 크기·줄 간격·칸 너비 근거가 소스와 같다', () => {
    const bad: string[] = [];
    for (const b of BLOCKS) {
      if (!read(b.at[0]).includes(b.at[1])) bad.push(`${b.id} ${b.what}: 소스 자리 없음 ${b.at.join(' ')}`);
      if (b.chain.length) {
        if (!RULES.some((r) => !r.media.length && r.sels.includes(b.chain[0]!))) bad.push(`${b.id}: 글 칸 규칙 ${b.chain[0]} 없음`);
        if (fontOf(b.chain) !== b.font) bad.push(`${b.id}: 글자 크기 ${fontOf(b.chain)} ≠ 표 ${b.font}`);
        if (lineOf(b.chain) !== b.lh) bad.push(`${b.id}: 줄 간격 ${lineOf(b.chain)} ≠ 표 ${b.lh}`);
      } else if (!SITE_INTRO || Number(SITE_INTRO[3]) !== b.font || Number(SITE_INTRO[4]) !== b.lh || Number(SITE_INTRO[1]) - 2 * Number(SITE_INTRO[2]) !== b.cap) {
        bad.push(`${b.id}: index.html .site-intro 꼴이 표와 다름`);
      }
      for (const t of b.texts ?? []) if (!srcHas(b.textsAt!, t)) bad.push(`${b.id}: 원문이 ${b.textsAt}에 없음 — ${t}`);
    }
    for (const [sel, prop, v] of CAP_DECLS) if (base(sel).get(prop) !== v) bad.push(`근거 ${sel} { ${prop}: ${base(sel).get(prop)} } ≠ ${v}`);
    if (BODY.get('font') !== '13px/1.45 var(--font)') bad.push(`body font ${BODY.get('font')}`);
    // 측정 띠 안내 글은 measureHint의 원문 21(손가락 11·키보드 10) — 새 안내가 생기면 표(TOUCH_HINTS)를 다시 본다
    const fn = read('src/app/measure.ts').split('export function measureHint(')[1]?.split('\n}\n')[0] ?? '';
    const lits = [...fn.matchAll(/'([^']*: [^']*)'/g)].map((m) => m[1]!);
    if (lits.length !== 21) bad.push(`measureHint 원문 ${lits.length} ≠ 21`);
    for (const t of TOUCH_HINTS) if (!lits.includes(t)) bad.push(`손가락 안내가 measureHint에 없음 — ${t}`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('넓은 화면(1920px) 한 줄 최대 길이 60em 넘는 덩이 0 — 40em 넘음 15(판단 거리)·고침 1(카메라 띠 걷기 안내 → 40em)', () => {
    const missing: string[] = [];
    const over: string[] = [];
    const wrong: string[] = [];
    const rows: string[] = [];
    for (const b of BLOCKS) {
      const { line, without, lang } = lineEm(b, missing);
      const j = judge(line);
      if (j === '어김') over.push(`${b.id} ${b.what}: ${line}em(${lang}) > 60em — 그 글 칸에 max-width: 40em`);
      const got: Verdict | '어김' = j !== '어김' && without > 60 && ownEm(b) !== null ? '고침' : j;
      if (got !== b.verdict) wrong.push(`${b.id} ${b.what}: 셈 ${got}(${line}em, 제 폭 없으면 ${without}em) ≠ 표 ${b.verdict}`);
      rows.push(`${b.id} ${line}`);
    }
    expect(missing, `사전에 없는 원문:\n${missing.join('\n')}`).toEqual([]);
    expect(over, `60em 넘는 글 덩이:\n${over.join('\n')}`).toEqual([]);
    expect(wrong, wrong.join('\n')).toEqual([]);
    expect(BLOCKS.length).toBe(21);
    expect(BLOCKS.filter((b) => b.verdict !== '지킴').length).toBe(15);
    expect(BLOCKS.filter((b) => b.verdict === '고침').map((b) => `${b.id} ${b.chain[0]} max-width ${ownEm(b)}em`)).toEqual(['R14 .cam-bar .mb-sub max-width 40em']);
  });

  it('줄 간격 1.3 밑 0(1.5 밑 16 — 앱 기본 1.45, 결정 거리)·문단 틈 1.5배 밑 12·양쪽 맞춤 0·글 덩이 줄 바꿈 금지 0', () => {
    const bad: string[] = [];
    for (const b of BLOCKS) if (b.lh < 1.3) bad.push(`${b.id} ${b.what}: 줄 간격 ${b.lh} < 1.3`);
    expect(bad, bad.join('\n')).toEqual([]);
    expect(BLOCKS.filter((b) => b.lh < 1.5).map((b) => b.id)).toEqual(['R1', 'R2', 'R3', 'R5', 'R9', 'R10', 'R12', 'R13', 'R14', 'R15', 'R16', 'R17', 'R18', 'R19', 'R20', 'R21']);
    // 문단 틈(px)이 줄 간격(글자 크기 × 줄 간격)의 1.5배 밑 — 앱 기본 문단 틈(결정 거리)
    const tight = BLOCKS.filter((b) => b.gap !== null && b.gap < 1.5 * b.font * b.lh).map((b) => b.id);
    expect(tight).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R15', 'R16']);
    // (라) 양쪽 맞춤 — 앱 스타일·정적 소개 어디에도 없음
    const justify = [...CSS.matchAll(/text-align:\s*justify|text-justify/g)].length + [...HTML.matchAll(/text-align:\s*justify/g)].length;
    expect(justify).toBe(0);
    // (마) 글 덩이 칸이 줄 바꿈 금지·고정 너비로 가로로 밀리는 자리(어느 미디어 질의든)
    const nowrap: string[] = [];
    for (const b of BLOCKS) {
      const sel = b.chain[0];
      if (!sel) continue;
      for (const r of RULES) if (r.sels.includes(sel) && /white-space:\s*(nowrap|pre)\b|(^|[;\s])width:\s*[\d.]+px/.test(r.body)) nowrap.push(`${b.id} ${[...r.media, sel].join(' ')}`);
    }
    expect(nowrap, nowrap.join('\n')).toEqual([]);
  });
});
