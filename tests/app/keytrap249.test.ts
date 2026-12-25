/**
 * 249차: 키보드 함정(WCAG 2.1.2 No Keyboard Trap) — 키보드로 초점이 들어간 칸에서는 키보드만으로 나올 수 있어야 한다.
 * 보통 키(Tab·Shift+Tab, 대화 상자·메뉴·목록은 Esc)로 나오거나, 보통 키가 아니면 그 길을 화면 안내 글에 알려 둔다.
 * 셈 밖: 마우스로만 여는 것, 키를 가로채지 않는 보통 입력란, 코어 패키지 안 키 처리(보고만 — .runtime/r249/progress.md), 듣기 떼기.
 * 감사 표(TRAP — 줄 번호는 .runtime/r249/progress.md 표)와 src의 세 자리를 소스 글(주석 뺌 — pointercancel248 꼴)로 대 보고 — 표 밖에 새 자리가 생기면(없어지면) 실패한다:
 *   (ㄱ) Tab·Shift+Tab을 가로채는 자리, (ㄴ) 초점을 잃거나 밖으로 갈 때 듣는 자리(blur·focusout·focusin — 초점을 도로 가져오면 덫), (ㄷ) 모달·inert 자리.
 * 줄마다 판정 근거(나오는 키가 막히지 않음, 돌리기는 Esc로 풀고 그 길이 안내 글에 있음, 초점 사건 몸통에 초점 옮김 없음, 모달은 Esc·닫기 버튼이 inert를 풂)를 소스 글로 본다.
 * 249차는 나올 수 없는 자리가 없어 고친 것이 없다(나오는 길의 실제 키 동작은 measure·keypick·kbd·menukey·picklist·shortcuts·modalkey 시험이 본다).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

// ───────────────────────── 감사 표 ─────────────────────────

/** 나오는 길: 보통 키 · 다른 키(Esc — 그 길이 안내 글에 있음) · 모달 가두기(Esc·닫기 버튼으로 나옴) · 초점 사건이 초점을 옮기지 않음 */
type Exit = '보통 키' | '다른 키(안내 있음)' | '가두기(Esc·닫기)' | '초점 그대로';
type Group = 'tab' | 'focus' | 'modal';
interface Row {
  group: Group;
  what: string;
  /** 받는 키·사건 */
  key: string;
  /** 나오는 길 — 셈 밖이면 null */
  exit: Exit | null;
  /** 셈 밖이면 까닭 */
  out?: string;
  /** 소스 글에서 그 자리 줄 */
  code: RegExp;
}

/** progress.md 표 1~18줄(자리마다 한 줄 — 19는 .runtime/r285/progress.md 표 A F1, 20~23은 유입 ④-1 파일 주소 창) */
const TRAP: Record<number, Row> = {
  1: {
    group: 'tab',
    what: '앱 메뉴 항목(menuTab — 도구 막대 메뉴·보기 설정·앱 설정)',
    key: 'Tab·Shift+Tab — 메뉴를 닫고 메뉴 버튼으로(Tab은 기본 동작 그대로 다음 칸)',
    exit: '보통 키',
    code: /^\s*if \(e\.key !== 'Tab'\) return false;$/,
  },
  2: {
    group: 'tab',
    what: '줄자·각도기 가상 커서(keypick — Tab·Esc를 측정 도구에 먼저)',
    key: 'Tab·Shift+Tab — 커서 자리 후보가 둘 이상일 때만 돌림, 아니면 지나감',
    exit: '다른 키(안내 있음)',
    code: /^\s*if \(e\.key === 'Tab' \|\| e\.key === 'Escape'\) \{$/,
  },
  3: {
    group: 'tab',
    what: '가상 커서 자리 후보 돌리기(keyCycle)',
    key: 'Tab·Shift+Tab — 3D 보기가 받은 키·후보 둘 이상',
    exit: '다른 키(안내 있음)',
    code: /^\s*if \(e\.key === 'Tab'\) t = this\.cycleKey\(e, true\) \? this\.keyText\(this\.hover, true\) : null;$/,
  },
  4: {
    group: 'tab',
    what: '마우스·펜 커서 자리 후보 돌리기(takeKey — 124차)',
    key: 'Tab·Shift+Tab — 3D 보기에 초점·커서가 3D 보기 위·후보 둘 이상',
    exit: '다른 키(안내 있음)',
    code: /^\s*if \(e\.key === 'Tab'\) return this\.cycleKey\(e\);$/,
  },
  5: {
    group: 'tab',
    what: '겹친 것 목록(role=menu)',
    key: 'Tab·Shift+Tab·Esc — 고르지 않고 닫고 3D 보기로',
    exit: '보통 키',
    code: /^\s*if \(e\.key === 'Escape' \|\| e\.key === 'Tab'\) \{$/,
  },
  6: {
    group: 'tab',
    what: '바로 가기 안내(모달)',
    key: 'Tab·Shift+Tab — 닫기 버튼·본문 사이에서만 돎',
    exit: '가두기(Esc·닫기)',
    code: /^\s*if \(e\.key === 'Tab'\) \{$/,
  },
  7: {
    group: 'focus',
    what: '측정 띠 잠깐 알림(246차 — 띄운 버튼에서 초점이 떠남)',
    key: 'focusout — 시간을 다시 잼',
    exit: '초점 그대로',
    code: /^\s*el\.ownerDocument\.addEventListener\('focusout', \(e\) => \{$/,
  },
  8: {
    group: 'focus',
    what: '나무 상자(초점이 간 줄을 Tab 차례로)',
    key: 'focusin — rove(tabindex만)',
    exit: '초점 그대로',
    code: /^\s*box\.addEventListener\('focusin', \(e\) => \{$/,
  },
  9: {
    group: 'focus',
    what: '바깥 누르기·밖 초점 닫기(closeOutside — 앱 메뉴·겹친 것 목록, 162차)',
    key: 'focusin(창 캡처) — 메뉴·목록 닫기',
    exit: '초점 그대로',
    code: /^\s*window\.addEventListener\('focusin', away, true\);$/,
  },
  10: {
    group: 'focus',
    what: '같은 듣기 떼기',
    key: '—',
    exit: null,
    out: '사건을 듣지 않는 자리(듣기 떼기)',
    code: /^\s*window\.removeEventListener\('focusin', away, true\);$/,
  },
  11: {
    group: 'focus',
    what: '측정 도구 창 blur(Shift를 뗀 것으로)',
    key: 'blur — 안내 두기 키·Shift 잠금·평면 고정 풂',
    exit: '초점 그대로',
    code: /^\s*on\(window, 'blur', \(\) => \{$/,
  },
  12: {
    group: 'focus',
    what: '측정값 칸(VCB) blur',
    key: 'blur — 친 것 없이 나가면 지금 값·알림 거둠(245차)',
    exit: '초점 그대로',
    code: /^\s*this\.input\.addEventListener\('blur', \(\) => \{$/,
  },
  13: {
    group: 'modal',
    what: '그림 저장 창(aria-modal=false — 비모달)',
    key: 'Esc — 창 안에서 닫고 연 곳으로(Tab은 가두지 않음)',
    exit: '보통 키',
    code: /'aria-modal': 'false' \},$/,
  },
  14: {
    group: 'modal',
    what: '모달 안 키인지(inModal — 앱 창 키가 상자 밖 초점의 키를 거름)',
    key: '모든 키 — 상자 밖 초점은 전파만 막음(기본 동작 그대로, Esc는 닫기)',
    exit: '보통 키',
    code: /^\s*return !!el && typeof el\.closest === 'function' && !!el\.closest\('\[aria-modal="true"\]'\);$/,
  },
  15: {
    group: 'modal',
    what: '바로 가기 안내 상자 aria-modal=true',
    key: '6의 상자',
    exit: '가두기(Esc·닫기)',
    code: /^\s*const box = h\('div', \{ class: 'sc-box', role: 'dialog', 'aria-modal': 'true',/,
  },
  16: {
    group: 'modal',
    what: '이미 inert인 뒤 칸은 건드리지 않음(165차)',
    key: '—',
    exit: '가두기(Esc·닫기)',
    code: /^\s*const back = \[\.\.\.parent\.children\]\.filter\(\(el\) => !el\.hasAttribute\('inert'\)\);$/,
  },
  17: {
    group: 'modal',
    what: '열린 동안 뒤 칸 inert',
    key: '—',
    exit: '가두기(Esc·닫기)',
    code: /^\s*for \(const el of back\) el\.setAttribute\('inert', ''\);$/,
  },
  18: {
    group: 'modal',
    what: '닫을 때 inert 풂(연 곳에 초점을 돌려주기 전)',
    key: '—',
    exit: '가두기(Esc·닫기)',
    code: /^\s*for \(const el of back\) el\.removeAttribute\('inert'\);$/,
  },
  // 285차: 측정값 칸이 화면 자판을 따라 올라가게 칸의 focusin(보이는 화면 resize·scroll과 한 고리)에서 3D 보기 --kb-lift만 다시 센다
  19: {
    group: 'focus',
    what: '측정값 칸 focusin(화면 자판 올림 — 285차)',
    key: 'focusin — 3D 보기 --kb-lift만 셈',
    exit: '초점 그대로',
    code: /^\s*const ons: \[EventTarget, string\]\[\] = \[\[vv, 'resize'\], \[vv, 'scroll'\], \[host, 'focusin'\]\];$/,
  },
  // 유입 ④-1: 파일 주소 창(openurl.ts — 다른 사이트 확인 창·「주소로 열기」 창)은 바로 가기 안내(15~18)와 같은 모달 꼴. Tab은 가두지 않는다(inert가 뒤 칸을 막음)
  20: {
    group: 'modal',
    what: '파일 주소 창 상자 aria-modal=true',
    key: 'Esc·「취소」·뒤로 버튼 — 닫고 연 곳으로(Tab은 기본 동작, 바깥 누르기로는 닫지 않음)',
    exit: '가두기(Esc·닫기)',
    code: /^\s*const box = h\('div', \{ class: 'sc-box ou-box', role: 'dialog', 'aria-modal': 'true',/,
  },
  21: {
    group: 'modal',
    what: '파일 주소 창 — 이미 inert인 뒤 칸은 건드리지 않음',
    key: '—',
    exit: '가두기(Esc·닫기)',
    code: /^\s*const back = \[\.\.\.parent\.children\]\.filter\(\(el\) => !el\.hasAttribute\('inert'\)\);$/,
  },
  22: {
    group: 'modal',
    what: '파일 주소 창 — 열린 동안 뒤 칸 inert',
    key: '—',
    exit: '가두기(Esc·닫기)',
    code: /^\s*for \(const el of back\) el\.setAttribute\('inert', ''\);$/,
  },
  23: {
    group: 'modal',
    what: '파일 주소 창 — 닫을 때 inert 풂(연 곳에 초점을 돌려주기 전)',
    key: '—',
    exit: '가두기(Esc·닫기)',
    code: /^\s*for \(const el of back\) el\.removeAttribute\('inert'\);$/,
  },
  // 559차: 3D 파일 저장 창 — 그림 저장 창(13)과 같은 비모달
  24: {
    group: 'modal',
    what: '3D 파일 저장 창(aria-modal=false — 비모달)',
    key: 'Esc — 창 안에서 닫고 연 곳으로(Tab은 가두지 않음)',
    exit: '보통 키',
    code: /'aria-modal': 'false' \},$/,
  },
  // 601차: 작업장 화면 — 파일 주소 창(20~23)과 같은 모달 꼴(Tab은 가두지 않고 inert가 뒤 칸을 막는다)
  25: {
    group: 'modal',
    what: '작업장 화면의 상자 aria-modal=true',
    key: 'Esc·「닫기」·뒤로 버튼 — 닫고 연 곳으로(부품 하나를 보는 중의 Esc는 목록으로)',
    exit: '가두기(Esc·닫기)',
    code: /^\s*const box = h\('div', \{ class: 'shop', role: 'dialog', 'aria-modal': 'true',/,
  },
  26: {
    group: 'modal',
    what: '작업장 화면 — 이미 inert인 뒤 칸은 건드리지 않음',
    key: '—',
    exit: '가두기(Esc·닫기)',
    code: /^\s*const back = \[\.\.\.document\.body\.children\]\.filter\(\(el\) => !el\.hasAttribute\('inert'\)\);$/,
  },
  27: {
    group: 'modal',
    what: '작업장 화면 — 열린 동안 뒤 칸 inert',
    key: '—',
    exit: '가두기(Esc·닫기)',
    code: /^\s*for \(const el of back\) el\.setAttribute\('inert', ''\);$/,
  },
  28: {
    group: 'modal',
    what: '작업장 화면 — 닫을 때 inert 풂(연 곳에 초점을 돌려주기 전)',
    key: '—',
    exit: '가두기(Esc·닫기)',
    code: /^\s*for \(const el of back\) el\.removeAttribute\('inert'\);$/,
  },
};

/** src의 자리 — 무리 → 파일(src 기준) → 표 줄(파일 안 차례) */
const FILES: Record<Group, Record<string, number[]>> = {
  tab: { 'app/kbd.ts': [1], 'app/keypick.ts': [2], 'app/measure.ts': [3, 4], 'app/picklist.ts': [5], 'app/shortcuts.ts': [6] },
  focus: { 'app/flash.ts': [7], 'app/infotab.ts': [8], 'app/kbd.ts': [9, 10], 'app/measure.ts': [11, 19], 'app/vcb.ts': [12] },
  modal: { 'app/exporter.ts': [13], 'app/exportmesh.ts': [24], 'app/keys.ts': [14], 'app/openurl.ts': [20, 21, 22, 23], 'app/shopview.ts': [25, 26, 27, 28], 'app/shortcuts.ts': [15, 16, 17, 18] },
};

const SRC = resolve(__dirname, '../../src');
const ROWS = Array.from({ length: 28 }, (_, i) => i + 1);
/** (ㄱ) Tab 키와 견주는 글(따옴표·백틱 안 Tab — 견줌·case·괄호 인수). 바로 가기 안내 자료의 `['Tab', …]`(키를 받지 않음)는 잡지 않는다 */
const TAB = /(?:[!=]==?\s*|case\s+|\()(['"`])Tab\1|(['"`])Tab\2\s*(?:\)|[!=]==?)/;
/** (ㄴ) 초점 사건 글 */
const FOCUS = /(['"`])(?:blur|focusout|focusin)\1/;
/** (ㄴ) 사건 속성 꼴 */
const PROP = /\bon(?:blur|focusout|focusin)\b/g;
/** (ㄷ) 모달·inert(지시문 grep 꼴 — JS 정규식이라 \b가 낱말 경계: macOS git grep -E는 \b를 낱말 경계로 읽지 않아 inert만 든 줄을 놓친다) */
const MODAL = /\binert\b|aria-modal|showModal/;
const PATTERN: Record<Group, RegExp> = { tab: TAB, focus: FOCUS, modal: MODAL };
/** 주석을 뺀 소스 글(줄 차례는 그대로 — pointercancel248·status247 꼴) */
const code = (s: string): string => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, '')).replace(/(^|\s)\/\/.*$/gm, '$1');
const read = (f: string): string => code(readFileSync(resolve(SRC, f), 'utf8'));
/** marker(그대로의 글) 뒤 첫 「{」부터 짝 「}」까지의 몸통 */
const body = (src: string, marker: string): string => {
  const at = src.indexOf(marker);
  expect(at, marker).toBeGreaterThanOrEqual(0);
  const open = src.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(open, i + 1);
  }
  return '';
};

describe('249차 감사 표 — 키보드 함정 자리(소스 글)', () => {
  it('src의 Tab 처리·초점 사건·모달·inert 자리가 모두 표(FILES)에 들고 그 줄이 판정을 가진다 — 새 자리는 표에 더해야 통과, 사건 속성 꼴은 없다', () => {
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.ts')).map((f) => f.split(sep).join('/'));
    expect(files.length).toBeGreaterThan(40);
    const src = Object.fromEntries(files.map((f) => [f, read(f)]));
    for (const g of ['tab', 'focus', 'modal'] as const) {
      const found: Record<string, string[]> = {};
      for (const f of files) {
        const lines = src[f]!.split('\n').filter((l) => PATTERN[g].test(l));
        if (lines.length) found[f] = lines;
      }
      expect(Object.fromEntries(Object.entries(found).map(([f, l]) => [f, l.length])), g).toEqual(Object.fromEntries(Object.entries(FILES[g]).map(([f, rows]) => [f, rows.length])));
      for (const [f, rows] of Object.entries(FILES[g])) rows.forEach((n, i) => expect(found[f]?.[i], `표 ${n}번 줄 — ${f}`).toMatch(TRAP[n]!.code));
      for (const rows of Object.values(FILES[g])) for (const n of rows) expect(TRAP[n]!.group, `표 ${n}번 줄`).toBe(g);
    }
    expect(files.flatMap((f) => [...src[f]!.matchAll(PROP)].map((m) => `${f}: ${m[0]}`))).toEqual([]);
    // 표 줄: 1~18이 자리마다 하나씩, 나오는 길이 있거나 셈 밖 까닭
    expect(Object.keys(TRAP).map(Number)).toEqual(ROWS);
    expect(
      Object.values(FILES)
        .flatMap((g) => Object.values(g).flat())
        .sort((a, b) => a - b),
    ).toEqual(ROWS);
    for (const [n, r] of Object.entries(TRAP)) expect(!!r.what && !!r.key && !!r.exit !== !!r.out, n).toBe(true);
    // 셈: 자리 19(Tab 6·초점 사건 7·모달·inert 6 — 285차 측정값 칸 focusin 하나) = 통과 18·셈 밖 1·실패 0 — 보통 키 4·다른 키(안내 있음) 3·가두기 5·초점 그대로 6
    const rows = Object.values(TRAP);
    // 유입 ④-1: 파일 주소 창 모달 넷(20~23) — 자리 23 = 통과 22·셈 밖 1, 가두기 9
    // 559차: 3D 파일 저장 창(24) — 자리 24 = 통과 23·셈 밖 1, 보통 키 5
    expect((['tab', 'focus', 'modal'] as const).map((g) => rows.filter((r) => r.group === g).length)).toEqual([6, 7, 15]);
    expect([rows.filter((r) => r.exit).length, rows.filter((r) => r.out).length]).toEqual([27, 1]);
    const by = (x: Exit): number[] =>
      Object.entries(TRAP)
        .filter(([, r]) => r.exit === x)
        .map(([n]) => Number(n));
    expect([by('보통 키'), by('다른 키(안내 있음)'), by('가두기(Esc·닫기)'), by('초점 그대로')]).toEqual([
      [1, 5, 13, 14, 24],
      [2, 3, 4],
      [6, 15, 16, 17, 18, 20, 21, 22, 23, 25, 26, 27, 28],
      [7, 8, 9, 11, 12, 19],
    ]);
    // 셈이 비지 않는 대조: 견주는 Tab 글(따옴표 셋·case·괄호 인수)은 잡고, 안내 자료의 키 목록·주석 속 낱말·inert가 든 다른 낱말은 잡지 않는다
    for (const s of [`if (e.key == "Tab")`, 'switch (k) { case `Tab`: }', `keys.includes('Tab')`, `'Tab' !== e.key`]) expect(TAB.test(s), s).toBe(true);
    expect(TAB.test(`{ keys: ['Tab', 'Shift+Tab'], label: '' }`)).toBe(false);
    expect(code("// 키 'Tab' 막지 않음\nconst a = 1;")).not.toMatch(TAB);
    expect(FOCUS.test(`on(w, "blur", f)`) && FOCUS.test('x.addEventListener(`focusin`, f)')).toBe(true);
    expect([...code('a.onblur = f; // b.onfocusout').matchAll(PROP)].map((m) => m[0])).toEqual(['onblur']);
    expect(MODAL.test(`el.toggleAttribute('inert')`) && !MODAL.test('const inertia = 1;') && !MODAL.test(code('// 뒤 칸 inert'))).toBe(true);
  });

  it('판정 근거: Tab을 가로채는 자리는 보통 키로 나오거나 Esc로 풀고 그 길이 안내 글에 있으며, 초점 사건은 초점을 옮기지 않고, 모달은 Esc·닫기가 inert를 푼다', () => {
    const app = read('app/app.ts');
    const kbd = read('app/kbd.ts');
    const keypick = read('app/keypick.ts');
    const measure = read('app/measure.ts');
    const pick = read('app/picklist.ts');
    const sc = read('app/shortcuts.ts');
    const vcb = read('app/vcb.ts');
    const ex = read('app/exporter.ts');
    // 1 메뉴 항목: Tab은 막지 않고(버튼 다음 칸), Shift+Tab만 막고 버튼에 머묾 — 메뉴는 닫는다. 메뉴 keydown이 먼저 부른다
    const tab = body(kbd, 'export function menuTab(e: KeyboardEvent, btn: HTMLElement | null, close: () => void): boolean {');
    expect(tab.match(/preventDefault/g)).toHaveLength(1);
    expect(tab).toContain('if (e.shiftKey && btn) e.preventDefault();');
    // 357차: 돌려주는 초점은 스크롤 없이(preventScroll — NC 343 ⑤ 꼴)
    expect(tab).toMatch(/close\(\);\s*btn\?\.focus\(\{ preventScroll: true \}\);\s*return true;/);
    expect(app).toContain(`if (!menuTab(e, this.menuBtn, () => this.closeMenu())) listKeys(`);
    // 2·3 가상 커서: 측정 도구가 받은 Tab만(글이 있을 때) 다루고, 아니면 지나간다(코어도 pickCycle false라 넘김 — keypick 시험)
    const kp = body(keypick, '  handleKey(e: KeyboardEvent): boolean {');
    expect(kp.match(/'Tab'/g)).toHaveLength(1);
    expect(kp).toMatch(/const t = h\.keyCycle\(e\);\s*if \(t !== null\) \{\s*this\.write\(t\);\s*return true;\s*\}/);
    const kc = body(measure, '  keyCycle(e: KeyboardEvent): string | null {');
    expect(kc).toContain('this.cycleEsc(e)) t = this.keyText(this.freshHover());');
    // 2·3·4 돌리기: 후보 둘 이상일 때만 받고, Esc로 푼 자리(cycleOff)는 받지 않는다 — 기본 동작은 돌릴 때만 막는다
    const ck = body(measure, '  private cycleKey(e: KeyboardEvent, key = false): boolean {');
    expect(ck).toContain('if (list.length < 2) return false;');
    expect(ck).toContain('if (off && Math.hypot(c.x - off.x, c.y - off.y) <= tapSlopPx(c.type)) return false;');
    expect(ck).toContain(`: (!e.target || e.target === v.canvas) && (c.type === 'mouse' || c.type === 'pen') && !v.keyboardCursor;`);
    expect(ck.match(/preventDefault/g)).toHaveLength(1);
    const esc = body(measure, '  private cycleEsc(e: KeyboardEvent): boolean {');
    expect(esc).toMatch(/this\.cycle = null;\s*this\.cycleOff = \{ x: c\.x, y: c\.y \};/);
    expect(body(measure, '  private takeKey(e: KeyboardEvent): boolean {')).toContain('if (this.cycleEsc(e)) return true;');
    // 2·3·4 안내 글: 바로 가기 안내의 두 돌리기 줄(가상 커서·마우스)이 Esc와 그 뒤 초점 이동을 말하고, 가상 커서를 켤 때 알림이 「끄기 Esc」(측정·고르기 모두 — 코어 고르기 돌리기도)
    expect(sc.match(/Esc는 돌리기만 풀기 — 그 밖에는 초점 이동\)'/g)).toHaveLength(2);
    expect(sc).toContain(`{ keys: ['Esc'], label: '가상 커서 끄기(그 뒤 Tab은 초점 이동, 한 번 더 누르면 고른 것 지우기)' },`);
    expect(keypick).toContain(`hintExit: '끄기 Esc',`);
    expect(keypick).toMatch(/export const KEY_MEASURE_HINT = \[[^\]]*'끄기 Esc'\] as const;/);
    // 5 겹친 것 목록: Tab·Esc는 닫고 3D 보기로
    expect(body(pick, `    menu.addEventListener('keydown', (e) => {`)).toMatch(/if \(e\.key === 'Escape' \|\| e\.key === 'Tab'\) \{\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*this\.dismiss\(\);/);
    expect(body(pick, '  dismiss(): void {')).toMatch(/this\.close\(\);\s*this\.v\.canvas\.focus\(\{ preventScroll: true \}\);/);
    // 6·15~18 바로 가기 안내: Esc·닫기 버튼이 같은 close — 뒤 칸 inert를 풀고 연 곳으로, 상자를 떼는 곳은 close 하나
    const box = body(sc, `  box.addEventListener('keydown', (e) => {`);
    expect(box).toMatch(/if \(e\.key === 'Escape'\) \{\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*close\(\);/);
    expect(box).toContain('const list: HTMLElement[] = [closeBtn, body];');
    expect(sc).toContain(`closeBtn.addEventListener('click', close);`);
    const close = body(sc, '  const close = (): void => {');
    expect(close.indexOf(`el.removeAttribute('inert')`)).toBeGreaterThan(-1);
    expect(close.indexOf(`el.removeAttribute('inert')`)).toBeLessThan(close.indexOf('opener.focus({ preventScroll: true })'));
    expect(sc.match(/backdrop\.remove\(\)/g)).toHaveLength(1);
    // 20~23 파일 주소 창(유입 ④-1): Esc·「취소」·뒤로 버튼이 같은 close — 뒤 칸 inert를 풀고 연 곳으로, 상자를 떼는 곳은 close 하나
    const ou = read('app/openurl.ts');
    expect(body(ou, `  box.addEventListener('keydown', (e) => {`)).toMatch(/if \(e\.key !== 'Escape'\) return;\s*e\.preventDefault\(\);\s*e\.stopPropagation\(\);\s*close\(false\);/);
    const ouClose = body(ou, '  const close = (ok: boolean): void => {');
    expect(ouClose.indexOf(`el.removeAttribute('inert')`)).toBeGreaterThan(-1);
    expect(ouClose.indexOf(`el.removeAttribute('inert')`)).toBeLessThan(ouClose.indexOf('opener.focus({ preventScroll: true })'));
    expect(ou.match(/backdrop\.remove\(\)/g)).toHaveLength(1);
    expect(ou).not.toMatch(TAB);
    const ouKey = body(app, '    if (this.urlDialog) {');
    expect(ouKey).toMatch(/if \(!inModal\(ev\.target\)\) \{\s*ev\.stopPropagation\(\);\s*if \(ev\.key === 'Escape'\) \{\s*ev\.preventDefault\(\);\s*this\.urlDialog\(\);/);
    // 14 앱 창 키: 모달이 열린 동안 상자 밖 초점의 키는 전파만 막고(Tab 기본 동작 그대로) Esc만 막고 닫는다
    const modal = body(app, '    if (this.shortcutsClose) {');
    expect(modal).toMatch(/if \(!inModal\(ev\.target\)\) \{\s*ev\.stopPropagation\(\);\s*if \(ev\.key === 'Escape'\) \{\s*ev\.preventDefault\(\);\s*this\.shortcutsClose\(\);/);
    expect(modal.match(/preventDefault/g)).toHaveLength(1);
    // 13 그림 저장 창: 비모달 — Tab을 다루지 않고 Esc만 닫음
    const exKey = body(ex, `    el.addEventListener('keydown', (e) => {`);
    expect(exKey).toMatch(/if \(e\.key === 'Escape'\) \{\s*e\.stopPropagation\(\);\s*this\.close\(\);/);
    expect(ex).not.toMatch(TAB);
    // 7·8·9·11·12 초점 사건: 몸통(과 부르는 닫기·거두기 함수)에 초점 옮김이 없다 — 측정값 칸 keydown은 Esc만
    const flash = read('app/flash.ts');
    const info = read('app/infotab.ts');
    const focusBodies = [
      body(flash, `    el.ownerDocument.addEventListener('focusout', (e) => {`),
      body(info, `  box.addEventListener('focusin', (e) => {`),
      body(kbd, '  const away = (e: Event): void => {'),
      body(app, '  private closeMenu(): void {'),
      body(pick, '  close(): void {'),
      body(measure, `      on(window, 'blur', () => {`),
      // 285차(19): 측정값 칸 focusin이 부르는 올림 셈 — 3D 보기 --kb-lift만
      body(measure, '    const lift = (): void => {'),
      body(vcb, `    this.input.addEventListener('blur', () => {`),
      body(vcb, '  private stopEditing(): void {'),
      body(vcb, '  private setMessage(text: string | null, again = false): void {'),
    ];
    for (const b of focusBodies) expect(b).not.toMatch(/\.focus\(/);
    expect(info).toMatch(/box\.addEventListener\('focusin', \(e\) => \{\s*const it = [^\n]*\n\s*if \(it\) rove\(/);
    const calls: string[] = [];
    for (const f of ['app/app.ts', 'app/picklist.ts']) for (const m of read(f).matchAll(/closeOutside\(\[[^\n]*/g)) calls.push(`${f}: ${m[0]}`);
    // 290차: 셋째 인자(뒤로 버튼 — Esc와 같은 길)만 초점을 연 곳으로 — 바깥 누르기·초점 나감 닫기(둘째)는 그대로 초점을 옮기지 않는다(357차: 셋째는 menuBack)
    expect(calls).toEqual(['app/app.ts: closeOutside([menu, btn], () => this.closeMenu(), () => this.menuBack());', 'app/picklist.ts: closeOutside([menu], () => this.close(), () => this.dismiss());']);
    // 265차: 측정값 칸 Esc는 입력기 조합 중이 아닐 때만(keys.ts composing) — Esc 밖의 키(Tab 등)는 여전히 받지 않는다
    expect(body(vcb, `    this.input.addEventListener('keydown', (e) => {`)).toMatch(/^\{\s*if \(e\.key !== 'Escape' \|\| composing\(e\)\) return;/);
  });
});
