// @vitest-environment jsdom
/**
 * 481차: 독일어 바로 가기 창의 칩과 풀이 글 키 이름을 한 갈래로(480차가 넘긴 거리 — README 남은 일 324차 (2)).
 * 근거: Microsoft 독일어 바로 가기 표(Teams 「STRG+LEERTASTE」·「STRG+EINGABETASTE」, Windows 접근성 「STRG+E」·「ALT+UMSCHALT+DRUCK」) — 독일어는
 * 키 이름을 독일어 자판 낱말로 쓴다. 고치기 전: 칩은 번역층 밖(translate no)이라 늘 Ctrl·Shift·Enter·Delete·Backspace였고, 같은 창 풀이 글(de 사전)은
 * Strg·Umschalt·Eingabe·Entf에 남은 Shift·Enter가 섞였다. 다른 언어(en·ja·zh-CN·원문)는 칩과 글이 이미 같은 라틴 이름(중국어 空格键은 Space 칩이 없음) — 그대로인지 함께 본다.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SHORTCUTS, openShortcutsDialog } from '../../src/app/shortcuts';

const ROOT = resolve(__dirname, '../..');
const DE: Record<string, unknown> = JSON.parse(readFileSync(join(ROOT, 'site/locales/de.json'), 'utf8'));
/** 영어 키 이름 → 독일어 자판 낱말 */
const DE_NAME: Record<string, string> = { Ctrl: 'Strg', Shift: 'Umschalt', Enter: 'Eingabe', Delete: 'Entf', Backspace: 'Rücktaste' };
const ENGLISH = Object.keys(DE_NAME);
const word = (k: string): RegExp => new RegExp(`(^|[^A-Za-z])${k}([^A-Za-z]|$)`);
const TABLE_CHIPS = SHORTCUTS.flatMap((g) => g.items.flatMap((it) => it.keys));
const toGerman = (chip: string): string => chip.split('+').map((p) => DE_NAME[p] ?? p).join('+');

/** 화면 언어를 두고 창을 열어 칩 글(kbd)을 차례대로 */
function chipsIn(lang: string): string[] {
  document.documentElement.lang = lang;
  const close = openShortcutsDialog(document.body, () => {});
  const out = [...document.querySelectorAll('.sc-keys kbd')].map((k) => k.textContent ?? '');
  close();
  return out;
}

const LANG_CASES: { lang: string; name: string; want: string[] }[] = [
  { lang: 'de', name: '독일어 — 칩도 독일어 자판 낱말(Strg·Umschalt·Eingabe·Entf·Rücktaste)', want: TABLE_CHIPS.map(toGerman) },
  { lang: 'en', name: '영어 — 칩 그대로', want: TABLE_CHIPS },
  { lang: 'ja', name: '일본어 — 칩 그대로(사전도 라틴 Ctrl·Shift·Enter)', want: TABLE_CHIPS },
  { lang: 'zh-CN', name: '중국어 — 칩 그대로(Space 칩이 없어 空格键 글과 어긋남 0)', want: TABLE_CHIPS },
  { lang: 'ko', name: '원문 — 칩 그대로', want: TABLE_CHIPS },
];

describe('481차 독일어 바로 가기 키 이름 한 갈래', () => {
  afterEach(() => {
    document.documentElement.lang = '';
    document.body.innerHTML = '';
  });

  it.each(LANG_CASES)('$name', ({ lang, want }) => {
    expect(chipsIn(lang)).toEqual(want);
  });

  it('독일어 칩에 영어 키 이름 0 — 시험 틀: 바꿀 칩이 열 넘게 있음', () => {
    const parts = TABLE_CHIPS.flatMap((k) => k.split('+'));
    expect(parts.filter((p) => ENGLISH.includes(p)).length).toBeGreaterThan(10);
    expect(chipsIn('de').flatMap((k) => k.split('+')).filter((p) => ENGLISH.includes(p))).toEqual([]);
  });

  it('de 사전: 원문에 영어 키 이름이 든 열쇠의 값은 독일어 자판 낱말만(같은 창 풀이 글·측정 띠 글 모두)', () => {
    const bad: string[] = [];
    let seen = 0;
    for (const [k, v] of Object.entries(DE)) {
      if (typeof v !== 'string') continue;
      for (const name of ENGLISH) {
        if (!word(name).test(k)) continue;
        seen++;
        if (word(name).test(v) || !v.includes(DE_NAME[name]!)) bad.push(`${name}: ${k.slice(0, 30)} → ${v.slice(0, 50)}`);
      }
    }
    expect(seen, '시험 틀: 영어 키 이름이 든 원문 열쇠').toBeGreaterThan(20);
    expect(bad).toEqual([]);
  });

  it('바로 가기 창 밖의 kbd(app.ts 한 곳)는 키 이름 칩이 아님 — 번역층 밖 칩은 바로 가기 창 표 하나(소스 글)', () => {
    const lines = readFileSync(join(ROOT, 'src/app/app.ts'), 'utf8')
      .split('\n')
      .filter((l) => l.includes("h('kbd'"));
    expect(lines.length).toBe(1);
    expect(lines.filter((l) => ENGLISH.some((n) => word(n).test(l)))).toEqual([]);
  });
});
