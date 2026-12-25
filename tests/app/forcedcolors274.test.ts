/**
 * 고대비(강제 색 모드 — Windows 대비 테마·forced-colors: active) 다시 감사(274차 — WCAG 1.4.11·4.1.2·2.4.7·1.4.1).
 * 강제 색에서 브라우저는 글·바탕·테두리·outline 색을 시스템 색으로 바꾸고(바탕은 알파만 남김, 투명 테두리·outline은 보이게 된다 —
 * 그래서 테두리 「색」만 바꾸는 상태는 기본 테두리와 같아진다) box-shadow·text-shadow·url 아닌 background-image를 지운다.
 * 굵기·기울임·반투명·돎·글(content)·자리·테두리 굵기는 그대로다. jsdom은 강제 색을 그리지 않으니 styles.css 글로 판정한다(47차 a11y 고대비 덩이 꼴):
 * - 상태 선택자(코드가 붙이는 .on·.sel·.dragging·.is-*·… · [aria-*] · :disabled)마다 그 상태 묶음 규칙에 남는 표시가 있거나
 *   고대비 덩이에 그 상태(또는 그 칸의 forced-color-adjust: none)가 있어야 한다 — 새 상태 선택자를 바탕·그림자·색만으로 더하면 여기서 잡힌다.
 * - 초점 선택자마다 마지막 outline이 none이 아니거나(없으면 전역 :focus-visible outline) 고대비 덩이에 그 칸이 있어야 한다.
 * - 바탕 색만으로 그린 그림(진척 막대 채움·조이스틱 손잡이), 색이 곧 뜻인 점(잠글 방향 축 색), 3D 보기 위 HTML 글(문자·치수 라벨).
 * 자리마다 판정 표는 README 개발 274차.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

type Rule = { media: string[]; sels: string[]; body: Map<string, string> };

/** 규칙(@media 조건 쌓음 — 235·241차 꼴). 본문은 속성 → 값 */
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
    else if (!head.startsWith('@')) {
      const body = new Map<string, string>();
      for (const d of inner.split(';')) {
        const c = d.indexOf(':');
        if (c > 0) body.set(d.slice(0, c).trim(), d.slice(c + 1).trim());
      }
      out.push({ media, sels: head.split(',').map((s) => s.trim()), body });
    }
    i = j;
  }
}

const RULES = readRules(css);
const FORCED = RULES.filter((r) => r.media.some((m) => m.includes('forced-colors: active')));
/** 보통 화면 규칙(고대비 덩이·인쇄 밖) */
const NORMAL = RULES.filter((r) => !r.media.some((m) => m.includes('forced-colors') || m.includes('print')));

/** 상태 꼴: 코드가 붙이는 클래스(칸에 붙은 것만 — .busy 덮개 같은 칸 이름은 아님)·aria 상태 속성·상태 가짜 클래스 */
const STATE_PART =
  '\\.(on|sel|active|pressed|drag|dragging|busy|open|checked|current|off|dimmed|empty|no-play|model-hidden|sec-on|panel-open|is-[\\w-]+|has-[\\w-]+)(?![\\w-])' +
  '|\\[aria-(pressed|selected|checked|current|expanded|invalid|busy)[^\\]]*\\]|:(disabled|checked|indeterminate)(?![\\w-])';
const STATE = new RegExp(`[\\w\\])*-](${STATE_PART})`);
const STATE_ALL = new RegExp(STATE_PART, 'g');
/** 상태 묶음 열쇠에서 뺄 것: 마우스·초점 가짜 클래스와 가짜 요소(그 상태의 꾸밈 규칙을 한 묶음으로) */
const PSEUDO = /::?(hover|focus-visible|focus|after|before)(?![\w-])/g;

/** 선택자의 상태 묶음 열쇠: 상태 꼴이 든 조각까지(:not(…) 안은 상태가 아님). 상태가 없으면 '' */
function stateKey(sel: string): string {
  const parts = sel.replace(/:not\([^()]*\)/g, '').split(/(\s*[\s>+~]\s*)/);
  let acc = '';
  for (const p of parts) {
    acc += p;
    if (STATE.test(p)) return acc.replace(PSEUDO, '').trim();
  }
  return '';
}

/** 강제 색이 시스템 색으로 바꾸거나 지우는 속성 — 이것만으로 나타낸 상태는 끈 것과 같아진다 */
const ERASED =
  /^(color|background|background-color|background-image|box-shadow|text-shadow|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?-color|outline-color|fill|stroke|accent-color|caret-color|text-decoration-color|column-rule-color)$/;
/** 보이는 표시가 아닌 것 */
const NEUTRAL = /^(cursor|transition|animation|pointer-events|touch-action|z-index|position)$/;
const SYSTEM = /^(Highlight|HighlightText|ButtonText|ButtonFace|ButtonBorder|CanvasText|Canvas|LinkText|GrayText|Mark|MarkText|AccentColor|AccentColorText|SelectedItem|SelectedItemText|Field|FieldText)$/;

/** 바탕·그림자·색만이지만 같은 뜻이 글로 있는 상태(판정 근거 — 274차 표) */
const BY_TEXT: Record<string, string> = {
  '.vcb-input[aria-invalid]': '읽지 못한 값 — 말풍선 글(.vcb-msg)이 있을 때만 aria-invalid(vcb.ts)',
  '.nest-input[aria-invalid]': '쓸 수 없는 원판 값 — 까닭 글(.nest-error)이 있을 때만 aria-invalid(565차 nestview.ts)',
  '.shop-input[aria-invalid]': '없는 번호 — 까닭 글(.nest-error)이 있을 때만 aria-invalid(601차 shopview.ts)',
  '.language-trigger[aria-expanded="true"]': '언어 메뉴 펼침 — 펼친 목록이 보임(site-kit 몫)',
};

/** 보통 규칙의 상태 묶음: 열쇠 → 속성 이름들 */
function stateGroups(): Map<string, string[]> {
  const g = new Map<string, string[]>();
  for (const r of NORMAL)
    for (const s of r.sels) {
      const k = stateKey(s);
      if (k) g.set(k, [...(g.get(k) ?? []), ...r.body.keys()]);
    }
  return g;
}

const forcedBody = (sel: string): Map<string, string> => {
  const out = new Map<string, string>();
  for (const r of FORCED) if (r.sels.includes(sel)) for (const [k, v] of r.body) out.set(k, v);
  return out;
};
const normalBody = (sel: string): Map<string, string> => {
  const out = new Map<string, string>();
  for (const r of NORMAL) if (r.sels.includes(sel) && r.media.length === 0) for (const [k, v] of r.body) out.set(k, v);
  return out;
};

describe('고대비(274차 — forced-colors 다시 감사)', () => {
  it('표: 상태 선택자마다 강제 색에서 남는 표시(굵게·기울임·반투명·돎·글·자리)가 있거나 고대비 덩이에 있다 — 바탕·그림자·색만이면 끈 것과 같아진다(1.4.11·4.1.2)', () => {
    const forcedKeys = new Set(FORCED.flatMap((r) => r.sels.map(stateKey)).filter(Boolean));
    const keptWhole = new Set(FORCED.filter((r) => r.body.get('forced-color-adjust') === 'none').flatMap((r) => r.sels));
    const groups = stateGroups();
    const bad: string[] = [];
    for (const [key, props] of groups) {
      const erased = props.some((p) => ERASED.test(p));
      const stays = props.some((p) => !ERASED.test(p) && !NEUTRAL.test(p));
      if (!erased || stays || BY_TEXT[key]) continue;
      if (forcedKeys.has(key) || keptWhole.has(key.replace(STATE_ALL, '').trim())) continue;
      bad.push(key);
    }
    expect(bad).toEqual([]);
    // 글로 남는다고 둔 상태가 아직 있고(낡은 표 0), 고대비 덩이의 선택자도 보통 화면에 있다(낡은 선택자 0)
    expect(Object.keys(BY_TEXT).filter((k) => !groups.has(k))).toEqual([]);
    const normalSels = new Set(NORMAL.flatMap((r) => r.sels));
    expect(FORCED.flatMap((r) => r.sels).filter((s) => !normalSels.has(s) && !normalSels.has(s.replace(/ \*$/, '')))).toEqual([]);
  });

  it('초점 선택자마다 마지막 outline이 none이 아니거나(없으면 전역 :focus-visible outline) 고대비 덩이에 그 칸이 있다 — box-shadow·바탕 초점은 지워진다(2.4.7)', () => {
    const last = new Map<string, string>();
    for (const r of NORMAL)
      for (const s of r.sels) {
        if (!s.includes(':focus') || s.includes(':has(')) continue;
        const o = r.body.get('outline') ?? r.body.get('outline-style');
        if (o !== undefined) last.set(s, o);
        else if (!last.has(s)) last.set(s, '');
      }
    const forcedSels = FORCED.flatMap((r) => r.sels);
    const bad = [...last].filter(([s, o]) => /^(none|0)(\s|$)/.test(o) && !forcedSels.some((f) => f === s || f.startsWith(`${s}::`))).map(([s]) => s);
    expect(bad).toEqual([]);
    expect(last.get(':focus-visible')).toMatch(/^2px solid/);
  });

  it('(가) 진척 막대 채움은 바탕 색만이라(막대·채움 모두 Canvas) 고대비에서 시스템 강조색 — 글 「단계 · N%」와 함께', () => {
    expect(normalBody('.bar i').get('background')).toBe('var(--accent)');
    expect(forcedBody('.bar i').get('background')).toMatch(SYSTEM);
  });

  it('(가) 걷기 조이스틱 손잡이는 테두리 없는 바탕 색이라(민 방향이 안 보임) 고대비에서 시스템 강조색', () => {
    expect(normalBody('.stick-knob').get('background')).toBe('var(--accent)');
    expect(normalBody('.stick-knob').has('border')).toBe(false);
    expect(forcedBody('.stick-knob').get('background')).toMatch(SYSTEM);
  });

  it('(다) 잠글 방향 축 색 점은 색이 곧 뜻이라 태그·재질 견본처럼 그대로(forced-color-adjust: none — 글 「빨강 축으로 잠그기」와 3D 축 색에 맞게)', () => {
    expect(forcedBody('.swatch').get('forced-color-adjust')).toBe('none');
    expect(forcedBody('.mb-lockswatch').get('forced-color-adjust')).toBe('none');
    // 561차: 견주기 갈래의 선 견본(3D 덧그림과 같은 색)
    expect(forcedBody('.cmp-key').get('forced-color-adjust')).toBe('none');
  });

  it('(라) 3D 보기 위 HTML 글: 문자·치수 라벨은 파일 색·테(text-shadow)를 그대로(바뀌지 않는 캔버스 위), 툴팁·결과 글·잠깐 알림·말풍선은 제 바탕 위', () => {
    expect(normalBody('.anno-label').has('text-shadow')).toBe(true);
    expect(forcedBody('.anno-label').get('forced-color-adjust')).toBe('none');
    for (const s of ['.measure-tip', '.measure-label', '.measure-flash', '.vcb-msg']) expect(normalBody(s).get('background'), s).toMatch(/^(#|var\()/);
  });
});
