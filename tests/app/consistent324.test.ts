// @vitest-environment jsdom
/**
 * 324차: 일관된 식별 감사(WCAG 3.2.4 — NC 310차와 같은 주제). 인지 장애·화면 낭독기·음성 조작 사용자는 「이 일은 이 이름」으로 익혀 쓴다 —
 * 같은 일이 자리마다 다르게 불리거나 같은 아이콘이 자리마다 다른 일을 하면 헤매고, 음성 조작이 한 자리에서만 된다.
 * (가) 같은 일 · 다른 이름: 앱 안 여러 자리에 나오는 일마다(무리 표 GROUPS) 접근 이름·풀이(title)가 핵심 낱말을, 아이콘이 무리 아이콘을 쓰는지
 * (나) 같은 아이콘 · 다른 일: 아이콘마다 하는 일 낱말(ICON_JOBS) — 뒤로(back)·자물쇠(lock)의 두 일은 이름이 달라 그대로(493차 풀림 — WCAG 3.2.4 Note 2) 고정(늘면 실패)
 * (다) 단축키 안내 꼴: 「X+Y」(빈칸 없음, ⌘도 「⌘+X」 — 운영체제별 칩은 지킴), 같은 언어 안에서 같은 키는 한 낱말(자판 글자 — 독일어 Strg·Umschalt·Entf…, 중국어 空格键).
 *     바로 가기 칩은 번역하지 않아 독일어·중국어에서 칩과 글의 키 낱말이 다르다 — 칩을 번역할지는 사용자 결정 거리(단언하지 않음, 리드 검토 324차 보완)
 * (라) 다섯 언어: 무리 안 같은 한국어 낱말의 번역이 사전 넷에서 같은 낱말(NC 310차가 찾은 꼴 — 3D 보기 띠 ✕의 「끝내기」가 영어 Finish·Stop으로 갈림)
 * 판정 표: .runtime/r324/progress.md. 실제 앱(bypass323 꼴 — 가짜 WebGL2·그림 틀). 파일 끝에 시계·가짜를 되돌린다(공용 규칙 18·19번).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { FakeGL, fake2d } from '../fakegl/fakegl';
import { catalogs } from '../../site/i18n.mjs';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { icon } from '../../src/app/dom';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { SHORTCUTS } from '../../src/app/shortcuts';
import { SkpViewerApp } from '../../src/app/app';
import { installLocalization } from '../../src/app/i18n';

const ROOT = resolve(__dirname, '../..');
const APP_DIR = join(ROOT, 'src/app');
const read = (f: string): string => readFileSync(join(APP_DIR, f), 'utf8');
const LANGS = ['en', 'ja', 'zh-CN', 'de'] as const;
type Lang = (typeof LANGS)[number];

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}
const cat = (lang: Lang): Record<string, string> => catalogs[lang] as Record<string, string>;

// ───────────────────────── (라) 사전 넷 — 무리 안 같은 낱말 ─────────────────────────

const WALK = '끌기: 둘러보기 · W/S·↑/↓: 앞뒤 · A/D: 옆 · ←/→: 돌기 · E/Q: 위아래 · Shift: 빠르게 · 두 번 누르기: 그 자리에 서기 · Esc: 끝내기';
const WALK_NOGRAVITY = '끌기: 둘러보기 · W/S·↑/↓: 앞뒤 · A/D: 옆 · ←/→: 돌기 · Shift: 빠르게 · 두 번 누르기: 그 자리에 서기 · Esc: 끝내기(중력을 끄면 E/Q로 위아래)';
const START = '왼쪽 끌기 돌리기 · 오른쪽 끌기 옮기기 · 휠 확대 · F 전체 보기 · 1~7 표준 뷰 · F7 격자';
const INFO = 'F: 전체 보기 · 1~7: 앞·뒤·왼쪽·오른쪽·위·아래·등각 · F7: 격자 · Ctrl/⌘+O: 열기';
const PLAY_TITLE = '장면 재생: 장면을 전환 시간과 지연 시간마다 차례로 넘깁니다(3D를 누르거나 장면을 고르면 멈춤)';
const PANEL_KEYS = Object.keys(cat('en')).filter((k) => k.includes('패널'));

/**
 * 같은 일 무리의 원문 열쇠(이름·보이는 글·풀이·그 일을 부르는 키 안내 줄)와 언어마다 그 일의 핵심 낱말. 하나뿐인 일(장면 재생 버튼 하나 등)도 이름·풀이가 함께 들면 무리.
 * 셈 밖(progress 표 — 둠): 최근 문서 한 줄 빼기(Remove·削除·移除)와 목록 비우기(Clear all·消去·清除)는 관용 낱말이 다른 두 일, 측정 끄기 키 줄(끄기)·선택 해제(해제)는 한국어 낱말이 다른 설명 글
 */
const I18N_GROUPS: { 일: string; keys: string[]; core: Record<Lang, RegExp> }[] = [
  { 일: '닫기(창·패널·알림·띠 ✕, 패널 토글)', keys: ['닫기', '패널 닫기', '알림 닫기', '카메라 띠 닫기', '카메라 띠 닫기(걷기 끝내기)', '패널 열기·닫기'], core: { en: /close/i, ja: /閉/, 'zh-CN': /关闭/, de: /schließen/i } },
  { 일: '끝내기(3D 보기 띠 ✕ — 측정·걷기, 걷기 Esc)', keys: ['측정 끝내기', '걷기 끝내기', '카메라 띠 닫기(걷기 끝내기)', WALK, WALK_NOGRAVITY], core: { en: /\bstop\b/i, ja: /終了/, 'zh-CN': /结束/, de: /beenden/i } },
  { 일: '패널(같은 옆 패널을 부르는 이름)', keys: PANEL_KEYS, core: { en: /panel/i, ja: /パネル/, 'zh-CN': /面板/, de: /Panel/ } },
  { 일: '파일·예제 열기', keys: ['열기', '파일 열기', 'SketchUp 파일 열기 (.skp)', '예제 열기'], core: { en: /open/i, ja: /開/, 'zh-CN': /打开/, de: /öffnen/i } },
  { 일: '전체 보기(F)', keys: ['전체 보기', '전체 보기 (F)', START, INFO], core: { en: /fit[- ]to[- ]view/i, ja: /全体を表示/, 'zh-CN': /适合窗口/, de: /Gesamtansicht/ } },
  { 일: '측정 결과 복사', keys: ['지금 결과 글 복사', '이 결과 글 복사', '눌러서 이 결과 복사', '모두 복사'], core: { en: /copy/i, ja: /コピー/, 'zh-CN': /复制/, de: /kopier/i } },
  { 일: '다시 시도(받기 실패 알림의 단추와 그 안내 글)', keys: ['다시 시도', '인터넷 연결이 끊겼습니다. 연결되면 다시 시도하세요.'], core: { en: /try again/i, ja: /再試行/, 'zh-CN': /重试/, de: /erneut/i } },
  { 일: '되돌리기', keys: ['되돌리기', '방금 바꾼 안내 되돌리기', '안내점·안내선을 두거나 지운 것 되돌리기(100단계)'], core: { en: /undo/i, ja: /元に戻/, 'zh-CN': /撤销/, de: /rückgängig/i } },
  { 일: '숨긴 것 모두 다시 보이기', keys: ['모두 보이기', '숨긴 안내 모두 보이기', '숨긴 그룹·컴포넌트를 모두 다시 보입니다(태그는 그대로)'], core: { en: /show all/i, ja: /表示/, 'zh-CN': /显示/, de: /einblenden/i } },
  { 일: '숨기기', keys: ['숨기기', '고른 안내 숨기기', '고른 것을 보기에서 숨깁니다(파일은 그대로)'], core: { en: /hide/i, ja: /非表示/, 'zh-CN': /隐藏/, de: /ausblend|blendet\b.*\baus\b/i } },
  { 일: '장면 재생(이름·멈출 때 풀이·풀이)', keys: ['장면 재생', '장면 재생 멈추기', PLAY_TITLE], core: { en: /play/i, ja: /再生/, 'zh-CN': /播放/, de: /abspiel/i } },
  {
    일: '고른 안내 지우기',
    keys: ['고른 안내점 지우기', '고른 안내선 지우기', '고른 안내 {0}개 지우기', '고른 안내점 지우기 (Delete)', '고른 안내선 지우기 (Delete)', '고른 안내 {0}개 지우기 (Delete)', '지우기', 'Delete·Backspace로 지우기'],
    core: { en: /delete/i, ja: /消去/, 'zh-CN': /删除/, de: /löschen/i },
  },
  { 일: '이 파일의 안내 모두 지우기', keys: ['안내점 {0}개 지우기', '안내선 {0}개 지우기', '안내점 {0}개와 안내선 {1}개 지우기', '이 파일의 안내 모두 지우기'], core: { en: /clear/i, ja: /消去/, 'zh-CN': /清除/, de: /löschen/i } },
  { 일: '이전 보기', keys: ['이전 보기', '이전 보기(카메라 기록)'], core: { en: /previous view/i, ja: /前のビュー/, 'zh-CN': /上一次视图/, de: /vorherige ansicht/i } },
  { 일: '다음 보기', keys: ['다음 보기', '다음 보기(카메라 기록)'], core: { en: /next view/i, ja: /次のビュー/, 'zh-CN': /下一个视图/, de: /nächste ansicht/i } },
  { 일: '걷기', keys: ['걷기', '걷기(1인칭)', '걷기(1인칭): 눈 자리에서 둘러보고 걷기', '걷기 끝내기', '카메라 띠 닫기(걷기 끝내기)'], core: { en: /walk/i, ja: /ウォーク/, 'zh-CN': /漫游/, de: /gehen/i } },
];

const word = (k: string): RegExp => new RegExp(`(^|[^A-Za-z])${k}([^A-Za-z]|$)`);
/**
 * 원문(한국어 열쇠)에 적은 키 이름 → 언어마다 그 키를 부르는 낱말(자판 글자 — 독일어 Strg·Umschalt(taste)·Eingabe·Leertaste·Entf·Rücktaste, 중국어 空格键 —
 * 176·310차가 고른 낱말). 바로 가기 창 칩은 번역하지 않아 독일어·중국어에서 칩(Ctrl·Space)과 글(Strg·空格键)이 다르다 — 칩을 번역할지는 사용자 결정 거리(src·첫 화면 바이트)
 */
const KEY_WORDS: Record<string, Record<string, RegExp>> = {
  Ctrl: { Ctrl: word('Ctrl'), Strg: /Strg/ },
  Shift: { Shift: word('Shift'), Umschalt: /Umschalt/ },
  Enter: { Enter: word('Enter'), Eingabe: /Eingabe(?!feld)/ },
  Space: { Space: word('Space'), Leertaste: /Leertaste/, 空格: /空格/, スペース: /スペース/ },
  Delete: { Delete: word('Delete'), Entf: word('Entf') },
  Backspace: { Backspace: word('Backspace'), Rücktaste: /Rücktaste/ },
};
/**
 * 같은 언어 안에서 한 키를 두 낱말로 부르는 것 — 앞 차수부터 섞였던 독일어 Shift·Umschalt, Enter·Eingabe는 481차가 독일어 자판 낱말(Umschalt·Eingabe)로
 * 맞춤(근거: Microsoft 독일어 바로 가기 표 STRG·UMSCHALT·EINGABETASTE — 바로 가기 창 칩도 shortcuts.ts chipText로 같은 갈래). 이제 섞임 0 — 새로 섞이면 실패
 */
const KEY_MIX: Record<string, string[]> = {};
/** 섞인 단축키 꼴: 「Ctrl + O」(+ 둘레 빈칸)·「⌘O」(⌘에 바로 붙은 글자)·「Ctrl-O」 */
const MIXED = /(?:Ctrl|Shift|Alt|Option|Cmd|⌘|Strg)\s+\+|\+\s+(?:Ctrl|Shift|Alt|Option|⌘)|⌘[A-Za-z0-9]|\b(?:Ctrl|Shift|Alt)-[A-Za-z0-9]/;

describe('324차 사전·바로 가기 자료 — (라) 무리 안 같은 낱말, (다) 키 이름·꼴', () => {
  it('(라) 같은 일 무리의 원문 열쇠는 사전 넷 모두 그 언어의 같은 핵심 낱말로 옮긴다', () => {
    const c = checker();
    c.see(`시험 틀: 패널 열쇠 ${PANEL_KEYS.length}(열 넘게)`, PANEL_KEYS.length > 10);
    for (const g of I18N_GROUPS)
      for (const k of g.keys)
        for (const lang of LANGS) {
          const v = cat(lang)[k];
          if (v === undefined) c.see(`${g.일} — ${lang} 열쇠 없음: ${k}`, false);
          else c.see(`${g.일} — ${lang} ${k.slice(0, 30)} → ${v.slice(0, 70)}(핵심 ${g.core[lang]})`, g.core[lang].test(v));
        }
    // 독일어 패널은 한 낱말(Panel) — 도구 막대 Bedienfeld·선택 탭 풀이 Bereich가 패널 ✕·영역 이름 Panel과 갈렸다
    for (const k of PANEL_KEYS) c.see(`de ${k.slice(0, 30)} → ${cat('de')[k]}(Bedienfeld·Bereich 없이)`, !/Bedienfeld|Bereich/.test(cat('de')[k] ?? ''));
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });

  it('(다) 같은 언어 안에서 같은 키는 한 낱말(자판 글자 — 번역도 그 키를 부름), 단축키 꼴은 「X+Y」 하나', () => {
    const c = checker();
    const used = new Map<string, Set<string>>();
    for (const lang of LANGS)
      for (const [k, v] of Object.entries(cat(lang))) {
        if (typeof v !== 'string') continue;
        for (const [name, words] of Object.entries(KEY_WORDS)) {
          if (!words[name]!.test(k)) continue;
          const got = Object.entries(words).filter(([, re]) => re.test(v)).map(([w]) => w);
          c.see(`${lang} [${name}] ${k.slice(0, 40)} → ${v.slice(0, 80)}(그 키를 부르는 낱말 없음)`, got.length > 0);
          for (const w of got) used.set(`${lang} ${name}`, (used.get(`${lang} ${name}`) ?? new Set<string>()).add(w));
        }
        c.see(`${lang} 섞인 단축키 꼴: ${k.slice(0, 40)} → ${v.slice(0, 60)}`, !MIXED.test(k) && !MIXED.test(v));
      }
    for (const [at, words] of used) {
      const got = [...words].sort();
      const known = KEY_MIX[at];
      c.see(`${at}: ${got.join('·')}(한 낱말${known ? ` — 앞 차수부터 섞임 ${known.join('·')}, 결정 거리` : ''})`, known ? JSON.stringify(got) === JSON.stringify(known) : got.length === 1);
    }
    for (const at of Object.keys(KEY_MIX)) c.see(`시험 틀: ${at} 셈 있음`, used.has(at));
    // 바로 가기 창 칩: 조합은 빈칸 없는 「X+Y」, ⌘는 「⌘+X」(운영체제별 칩을 따로 두는 것은 지킴)
    const chips = SHORTCUTS.flatMap((g) => g.items.flatMap((it) => it.keys));
    c.see(`시험 틀: 칩 ${chips.length}`, chips.length > 40);
    for (const k of chips) c.see(`칩 「${k}」`, !/\s/.test(k) && !MIXED.test(k) && (!k.includes('+') || /^[^+]+(\+[^+]+)+$/.test(k)));
    c.see('Ctrl+O·⌘+O 칩 둘(운영체제별)', chips.includes('Ctrl+O') && chips.includes('⌘+O'));
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });

  it('(가) 소스 글 — 실제 앱 시험 밖 자리(그림 저장 창·최근 문서 줄·패널 아래 띠·측정 기록 줄·보기 설정 안내 항목)의 이름·아이콘', () => {
    const c = checker();
    const SRC: [자리: string, file: string, re: RegExp][] = [
      ['그림 저장 창 ✕ 「닫기」', 'exporter.ts', /'aria-label': '닫기', html: icon\('close'\)/],
      // 342차: 이름은 가둘 글이면 FSI…PDI로(isolateText — bidi342)
      ['최근 문서 줄 ✕ 「최근 문서에서 지우기: 이름」(목록에서 빼기 — ✕)', 'app.ts', /'aria-label': `최근 문서에서 지우기: \$\{isolateText\(e\.name\)\}`[^\n]*html: icon\('close', 16\)/],
      ['패널 아래 띠 「숨기기」(hide)', 'panel.ts', /act\('숨기기', 'hide', /],
      ['패널 아래 띠 「모두 보이기」(show)', 'panel.ts', /act\('모두 보이기', 'show', /],
      ['패널 아래 띠 측정 기록 줄 복사(copy)', 'panel.ts', /'aria-label': '이 결과 글 복사'[^\n]*html: icon\('copy', 13\)/],
      ['측정 띠 기록 줄(누르면 복사 — copy)', 'app.ts', /title: '눌러서 이 결과 복사' \}[^\n]*icon\('copy', 14\)/],
      ['보기 설정 메뉴 「숨긴 안내 모두 보이기」(show)', 'measure.ts', /\{ label: GUIDE_UNHIDE_LABEL, icon: 'show'/],
      ['보기 설정 메뉴 「이 파일의 안내 모두 지우기」(trash)', 'measure.ts', /\{ label: GUIDE_CLEAR_FILE_LABEL, icon: 'trash'/],
    ];
    for (const [where, file, re] of SRC) c.see(`${where} — ${file}`, re.test(read(file)));
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
  });
});

// ───────────────────────── 실제 앱 틀(bypass323 꼴) ─────────────────────────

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
  vcb: { setGuides(points: number, lines?: number): void; setSelected(kind: 'point' | 'line' | null): void };
  els: { moreBtn: HTMLButtonElement; themeBtn: HTMLButtonElement };
  ensureViewer(): Promise<boolean>;
  setDoc(d: SkpDoc): Promise<void>;
  showNotice(kind: 'info', title: string, text: string): boolean;
  closeNotice(): void;
  openShortcuts(): void;
  stopSlideshow(): void;
}

const SAMPLE = sampleSkpBytes(undefined, (s) => s);

/** dom.ts 아이콘 이름 → 그 SVG 속(같은 파서로 옮긴 글). 그림이 같은 이름들은 「가=나」 한 그림(표준 뷰 views = 그리기 숨은 선 hiddenLine — 결정 거리) */
const ICON_NAMES = [...(/const ICONS[^=]*= \{([\s\S]*?)\n\};/.exec(read('dom.ts'))?.[1] ?? '').matchAll(/^ {2}(\w+):/gm)].map((m) => m[1]!);
const ICON_OF = new Map<string, string>();
for (const n of ICON_NAMES) {
  const t = document.createElement('template');
  t.innerHTML = icon(n);
  const body = t.content.querySelector('svg')!.innerHTML;
  ICON_OF.set(body, ICON_OF.has(body) ? `${ICON_OF.get(body)}=${n}` : n);
}

/** 단추·메뉴 항목 하나: 접근 이름(aria-label → 글), 풀이(title), 아이콘 이름(메뉴 체크 표시 밖 첫 아이콘 — 모르는 그림은 「그 밖」) */
interface Item {
  name: string;
  title: string;
  icon: string | null;
}
function item(el: Element | null | undefined): Item | null {
  if (!el) return null;
  const label = el.querySelector('.menu-label');
  const name = (el.getAttribute('aria-label') || (label ?? el).textContent || '').trim();
  const svg = [...el.querySelectorAll('svg.ico')].find((s) => !s.closest('.menu-check'));
  return { name, title: el.getAttribute('title') ?? '', icon: svg ? (ICON_OF.get(svg.innerHTML) ?? '그 밖') : null };
}
const q = (sel: string): Item | null => item(document.querySelector(sel));
const byName = (scope: string, name: string): Item | null =>
  item([...document.querySelectorAll(`${scope} button`)].find((b) => (b.getAttribute('aria-label') || b.textContent || '').trim() === name));
/** 바로 가기 창 표 줄(그 키 칩이 든 줄의 할 일 글) */
const sc = (group: string, key: string): Item | null => {
  const it = SHORTCUTS.find((g) => g.title === group)?.items.find((i) => i.keys.includes(key));
  return it ? { name: it.label, title: '', icon: null } : null;
};

/**
 * (나) 아이콘마다 하는 일 낱말(접근 이름·풀이). ✕(close)는 「이 자리에서 걷어 냄」 한 뜻(닫기·끝내기·선택 해제·목록에서 빼기)이고 지우기(안내 지우기)는 휴지통.
 * 뒤로(back)·자물쇠(lock)는 두 일(이전 보기·다시 재기 / 방향 잠금·방문 통계 설정), 표준 뷰 메뉴(views)와 그리기 「숨은 선」(hiddenLine)은 같은 그림(넓은 화면 도구 막대에 함께 —
 * 보이는 글로 가름) — 493차 풀림(WCAG 3.2.4 Understanding Note 2: 한 그림이 여러 일을 하면 이름을 달리 — 이름이 서로 다름)이라 그 둘로 고정(늘면 실패)
 */
const ICON_JOBS: Record<string, RegExp> = {
  close: /닫기|끝내기|선택 해제|최근 문서에서 지우기/,
  trash: /지우기/,
  open: /열기/,
  sample: /예제 열기/,
  copy: /복사/,
  hide: /숨기기/,
  show: /보이기/,
  fit: /전체 보기/,
  forward: /다음 보기/,
  walk: /걷기/,
  panel: /패널/,
  section: /단면/,
  flip: /뒤집기/,
  play: /장면 재생/,
  keyboard: /바로 가기/,
  guide: /안내/,
};
const SHARED: Record<string, string[]> = { back: ['다시 재기', '이전 보기(카메라 기록)'], lock: ['방문 통계 설정', '방향 잠금'], 'views=hiddenLine': ['그리기: 숨은 선', '표준 뷰 메뉴'] };

const undo: (() => void)[] = [];
const uncaught: unknown[] = [];
const onError = (e: Event): void => void uncaught.push((e as ErrorEvent).error ?? (e as PromiseRejectionEvent).reason ?? e);
const spies: { mock: { results: { type: string; value: unknown }[] }; mockRestore(): void }[] = [];
let a: Inner;
let root: HTMLElement;
let dispose: (() => void) | undefined;

beforeAll(async () => {
  // 공용 규칙 18번: 이 파일이 건 시계를 끝에 모두 끈다(19번 공용 설정과 함께)
  for (const host of new Set<object>([globalThis, window])) spies.push(vi.spyOn(host as typeof globalThis, 'setTimeout'), vi.spyOn(host as typeof globalThis, 'setInterval'));
  // 앱이 기다리지 않고 받는 조각을 미리 받아 둔다(ci-guard 5 — bypass323과 같은 모듈, 맨 위 곁효과 없음)
  await (await import('../../src/app/panel')).loadPanelTabs();
  for (const m of [
    import('../../src/app/measure'),
    import('../../src/app/dimmarks'),
    import('../../src/app/release'),
    import('../../src/app/attrview'),
    import('../../src/app/exporter'),
    import('../../src/app/picklist'),
    import('../../src/app/scenecam'),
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
  root = document.body.appendChild(document.createElement('div'));
  root.id = 'app';
  const app = new SkpViewerApp(root);
  app.mount();
  a = app as unknown as Inner;
  dispose = await installLocalization(root);
  await settle();
  expect(await a.ensureViewer()).toBe(true);
  await until(() => !!a.measureTool, '측정 도구를 만드는 중');
  const scene = skpToScene(SAMPLE, { name: SAMPLE_NAME, outline: true });
  await a.setDoc(createDoc(SAMPLE_NAME, SAMPLE.length, { scene, ms: 12 }));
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

describe('324차 실제 앱 — (가) 같은 일 무리의 이름·아이콘, (나) 아이콘마다 하는 일', () => {
  it('문서를 연 화면(측정값 칸 안내 셋·고른 안내 하나·알림·두 메뉴·바로 가기 창): 무리마다 핵심 낱말·아이콘이 같고 아이콘마다 한 일', async () => {
    const c = checker();
    const errs = uncaught.length;
    const same = [...ICON_OF.values()].filter((v) => v.includes('='));
    c.see(`시험 틀: 문서 ${a.doc?.name ?? '없음'}·아이콘 이름 ${ICON_NAMES.length}·그림 ${ICON_OF.size}·같은 그림 ${same.join(',')}`, !!a.doc && ICON_NAMES.length > 40 && same.join() === 'views=hiddenLine');
    // 측정값 칸: 안내점 셋(모두 지우기 단추)·고른 안내점(그 하나 지우기 단추)
    a.vcb.setGuides(3);
    a.vcb.setSelected('point');
    // 알림 상자(사전 안 원문)
    a.showNotice('info', '복사했습니다', '최근 문서에서 지웠습니다');
    const noticeClose = q('.notice .icon-btn');
    a.closeNotice();
    // 메뉴 둘: 열어 항목을 적고 같은 단추로 닫는다
    const menuItems = (btn: HTMLButtonElement): Item[] => {
      btn.click();
      const items = [...document.querySelectorAll('.menu .menu-item')].map((el) => item(el)!);
      btn.click();
      return items;
    };
    const more = menuItems(a.els.moreBtn);
    const theme = menuItems(a.els.themeBtn);
    const inMenu = (list: Item[], name: string): Item | null => list.find((i) => i.name === name) ?? null;
    c.see(`시험 틀: 보기 설정 메뉴 ${more.length}·앱 설정 메뉴 ${theme.length}·메뉴 닫힘 ${!document.querySelector('.menu')}`, more.length > 8 && theme.length > 3 && !document.querySelector('.menu'));
    // 바로 가기 창: 열어 ✕·제목을 적고 ✕로 닫는다
    a.openShortcuts();
    await until(() => !!document.querySelector('.sc-box'), '바로 가기 창');
    const scClose = q('.sc-box .sc-head .icon-btn');
    const scTitle = document.querySelector('#sc-title')?.textContent ?? '';
    (document.querySelector('.sc-box .sc-head .icon-btn') as HTMLButtonElement | null)?.click();
    await settle();
    c.see(`시험 틀: 바로 가기 창 닫힘 ${!document.querySelector('.sc-box')}·제목 ${scTitle}`, !document.querySelector('.sc-box') && !!scTitle);
    const camClose = q('.cam-bar .mb-acts > .mb-btn.icon');

    // (가) 같은 일 무리: [자리, 그 자리의 단추·줄, 그 자리 아이콘(글 줄은 null)]
    const GROUPS: { 일: string; core: RegExp; places: [자리: string, it: Item | null, icon: string | null][] }[] = [
      {
        일: '닫기(창·패널·알림·띠 ✕)',
        core: /닫기/,
        places: [
          ['패널 머리 ✕', q('.panel .phead .icon-btn'), 'close'],
          ['알림 상자 ✕', noticeClose, 'close'],
          ['카메라 띠 ✕', camClose, 'close'],
          ['바로 가기 창 ✕', scClose, 'close'],
          ['도구 막대 「패널」(열고 닫는 토글)', byName('.toolbar', '패널 열기·닫기'), 'panel'],
        ],
      },
      {
        일: '끝내기(3D 보기 띠의 측정·걷기 끝)',
        core: /끝내기/,
        places: [
          ['측정 띠 ✕', byName('.measure-bar', '측정 끝내기'), 'close'],
          ['카메라 띠 ✕(풀이)', camClose, 'close'],
          ['바로 가기 창 걷기 Esc 줄', sc('걷기(1인칭)', 'Esc'), null],
        ],
      },
      {
        일: '파일 열기',
        core: /파일 열기/,
        places: [
          ['제목 막대 「열기」', q('header .tbtn.primary'), 'open'],
          ['처음 화면 「파일 열기」', q('.start .btn.primary'), 'open'],
          ['바로 가기 창 Ctrl+O 줄', sc('파일·도구', 'Ctrl+O'), null],
        ],
      },
      {
        일: '예제 열기',
        core: /예제 열기/,
        places: [
          ['제목 막대', byName('header', '예제 열기'), 'sample'],
          ['처음 화면', q('.start .dz-actions .btn:not(.primary)'), 'sample'],
        ],
      },
      {
        일: '전체 보기',
        core: /전체 보기/,
        places: [
          ['도구 막대', byName('.toolbar', '전체 보기 (F)'), 'fit'],
          ['바로 가기 창 F 줄', sc('보기', 'F'), null],
        ],
      },
      {
        일: '이 파일의 안내 모두 지우기',
        core: /안내.*지우기/,
        places: [
          ['측정값 칸 「안내점 N」(풀이)', q('.vcb-clear'), 'trash'],
          ['보기 설정 메뉴', inMenu(more, '이 파일의 안내 모두 지우기'), 'trash'],
        ],
      },
      {
        일: '고른 안내 지우기',
        core: /고른 안내.*지우기/,
        places: [
          ['측정값 칸 휴지통', q('.vcb-del'), 'trash'],
          ['고른 것 카드', q('.sel-del'), 'trash'],
        ],
      },
      {
        일: '걷기',
        core: /걷기/,
        places: [
          ['카메라 띠 「걷기」', byName('.cam-bar', '걷기'), 'walk'],
          ['보기 설정 메뉴', inMenu(more, '걷기(1인칭)'), 'walk'],
        ],
      },
      { 일: '이전 보기', core: /이전 보기/, places: [['도구 막대', byName('.toolbar', '이전 보기(카메라 기록)'), 'back']] },
      { 일: '다음 보기', core: /다음 보기/, places: [['도구 막대', byName('.toolbar', '다음 보기(카메라 기록)'), 'forward']] },
      { 일: '측정 결과 복사', core: /복사/, places: [['측정 띠 지금 결과', byName('.measure-bar', '지금 결과 글 복사'), 'copy']] },
      { 일: '안내 숨기기', core: /숨기기/, places: [['고른 것 카드', q('.sel-hide'), 'hide']] },
      { 일: '장면 재생', core: /장면 재생/, places: [['장면 탭 띠 ▶', q('.scene-tabs button'), 'play']] },
      {
        일: '키보드 바로 가기',
        core: /키보드 바로 가기/,
        places: [
          ['앱 설정 메뉴', inMenu(theme, '키보드 바로 가기'), 'keyboard'],
          ['창 제목', { name: scTitle, title: '', icon: null }, null],
        ],
      },
      { 일: '단면 보기 끄기', core: /단면 보기 끄기/, places: [['도구 막대 「단면 끔」', byName('.toolbar', '단면 보기 끄기'), 'section']] },
    ];
    for (const g of GROUPS)
      for (const [where, it, ico] of g.places) {
        if (!it) {
          c.see(`${g.일} — ${where}: 자리 없음`, false);
          continue;
        }
        c.see(`${g.일} — ${where}: 이름 「${it.name}」·풀이 「${it.title}」(핵심 ${g.core})`, g.core.test(`${it.name} ${it.title}`));
        if (ico) c.see(`${g.일} — ${where}: 아이콘 ${it.icon}(${ico})`, it.icon === ico);
      }

    // (나) 아이콘마다 하는 일: 문서 안 모든 단추(숨은 띠·칸 포함)와 두 메뉴 항목·알림·창 ✕
    const all = [...document.querySelectorAll('button, a.tbtn')].map((el) => item(el)!);
    const items = [...all, ...more, ...theme, noticeClose, scClose].filter((i): i is Item => !!i && !!i.icon);
    const shared = new Map<string, Set<string>>();
    for (const it of items) {
      const re = ICON_JOBS[it.icon!];
      if (re) c.see(`아이콘 ${it.icon} — 「${it.name}」·풀이 「${it.title}」(하는 일 ${re})`, re.test(`${it.name} ${it.title}`));
      if (SHARED[it.icon!]) shared.set(it.icon!, (shared.get(it.icon!) ?? new Set()).add(it.name));
    }
    for (const [ico, names] of Object.entries(SHARED)) c.see(`아이콘 ${ico}의 일 ${[...(shared.get(ico) ?? [])].sort().join('·')}(사용자 결정 거리 둘 — ${names.join('·')})`, JSON.stringify([...(shared.get(ico) ?? [])].sort()) === JSON.stringify(names));
    c.see(`시험 틀: 아이콘 든 단추·항목 ${items.length}`, items.length > 40);
    expect(c.bad, `어긴 것 ${c.bad.length}`).toEqual([]);
    expect(uncaught.slice(errs), '잡히지 않은 예외 없음').toEqual([]);
  });
});
