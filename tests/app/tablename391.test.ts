/**
 * 391차(리드가 좁힘 — DWG 491·492차 꼴): 한국어 이름 표 값을 uiText 없이 템플릿에 끼워 영어·독일어 화면에 한글이 남는지(먼저 실제 표시 길로 셈).
 * - 셈(.runtime r391 셈 도구 둘): src 모두(.ts)에서 한국어 이름 표(한글 값 둘 이상, 또는 이름이 NAMES·LABELS·TEXT로 끝남)·이름 함수(짧은 몸 — 한글 든 템플릿 없음)·
 *   한국어 상수 값을 uiText 밖에서 끼운 템플릿 자리 37(리드 grep 8줄 — snap.ts 다섯·measure.ts·doc.ts·scene.ts — 을 품고, 변수 따라가기·함수 반환 treeKindLabel 더함).
 *   값마다 통째 번역에 한글이 남는 16자리를 그 글이 화면에 닿는 길로 옮겨 봤다 — 스냅 이름(측정 툴팁 uiText 통째 → 「 · 」 조각마다, Tab 돌리기, 가상 커서 자리 글)·
 *   고른 것 설명(mix → slotText — 파일 글 자리 U+E000~ 뒤 통째): 글 3,384 × 영어·독일어 한글 남음 0. 나머지는 값에 한글 없음·통째 열쇠 마디·화면 밖·
 *   앞 차수 시험이 덮은 조건 짝(dyntext373·filenames). 고침 없음(사전·코드 바꿈 0).
 * - 가드(DWG askname491·formname492 꼴): 이름 표 값을 날로 끼운 자리는 KNOWN(실제 길·까닭)에만, 길마다 값으로 실제 번역을 본다.
 *   새 자리는 uiText로 옮겨 끼우거나(한국어 화면은 그대로), 실제 길과 함께 표에 더한다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { metadataForLanguage, translate } from '../../site/i18n.mjs';
import { KIND_LABEL, treeKindLabel } from '../../src/app/doc';
import { fileText, joinMixed, mix, nameText, namePath, slotText, type Mixed } from '../../src/app/filetext';
import { GUIDE_KEY_NAMES, LOCKED_LABEL, cycleTipLabel, guideKeyHint, joinTip, keyAtText, snapTipLabel } from '../../src/app/measure';
import {
  AXIS_LABELS,
  FACE_PERPENDICULAR_LABEL,
  GUIDE_LINE_LABEL,
  GUIDE_POINT_LABEL,
  SNAP_LABELS,
  TRACK_ALIGN_LABEL,
  TRACK_AXIS_LABELS,
  TRACK_PAIR_LABELS,
} from '../../src/app/snap';

const ROOT = resolve(__dirname, '../..');
const SRC = join(ROOT, 'src');
const HANGUL = /[가-힣]/;
const LANGS = ['en', 'de'] as const;
const FILES: Record<string, string> = Object.fromEntries(
  (readdirSync(SRC, { recursive: true }) as string[])
    .map((f) => f.split(sep).join('/'))
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
    .sort()
    .map((f) => [f, readFileSync(join(SRC, f), 'utf8')]),
);
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');

// ---------------------------------------------------------------- 훑개(DWG 492 nameSlots 꼴 — 템플릿 글과 ${…} 자리)
function blockEnd(text: string, open: number): number {
  const pairs: Record<string, string> = { '{': '}', '[': ']', '(': ')' };
  const stack: string[] = [];
  for (let i = open; i < text.length; i++) {
    const c = text[i]!;
    if (c === "'" || c === '"' || c === '`') {
      for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++;
      continue;
    }
    if (pairs[c]) stack.push(pairs[c]!);
    else if (c === stack[stack.length - 1]) {
      stack.pop();
      if (!stack.length) return i + 1;
    }
  }
  return text.length;
}

interface Tpl {
  start: number;
  lits: string[];
  slots: string[];
  at: number[];
}
function templates(text: string): Tpl[] {
  const out: Tpl[] = [];
  const n = text.length;
  let i = 0;
  const prev = (): [string, string] => {
    let j = i - 1;
    while (j >= 0 && /\s/.test(text[j]!)) j--;
    const c = j < 0 ? '' : text[j]!;
    let w = '';
    while (j >= 0 && /\w/.test(text[j]!)) w = text[j--]! + w;
    return [c, w];
  };
  const skipString = (q: string): void => {
    i++;
    while (i < n && text[i] !== q && text[i] !== '\n') i += text[i] === '\\' ? 2 : 1;
    i++;
  };
  const skipRegex = (): void => {
    i++;
    let cls = false;
    while (i < n && text[i] !== '\n') {
      const c = text[i];
      if (c === '\\') {
        i += 2;
        continue;
      }
      if (c === '[') cls = true;
      else if (c === ']') cls = false;
      else if (c === '/' && !cls) break;
      i++;
    }
    i++;
    while (/[a-z]/.test(text[i] ?? '')) i++;
  };
  const scanTemplate = (): void => {
    const t: Tpl = { start: i, lits: [], slots: [], at: [] };
    i++;
    let lit = '';
    while (i < n) {
      const c = text[i]!;
      if (c === '\\') {
        lit += text.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (c === '`') {
        i++;
        break;
      }
      if (c === '$' && text[i + 1] === '{') {
        t.lits.push(lit);
        lit = '';
        i += 2;
        const s = i;
        scanCode('}');
        t.slots.push(text.slice(s, i));
        t.at.push(s);
        i++;
        continue;
      }
      lit += c;
      i++;
    }
    t.lits.push(lit);
    out.push(t);
  };
  const scanCode = (close: string | null): void => {
    let depth = 0;
    while (i < n) {
      const c = text[i]!;
      if (c === '/' && text[i + 1] === '/') {
        while (i < n && text[i] !== '\n') i++;
        continue;
      }
      if (c === '/' && text[i + 1] === '*') {
        const e = text.indexOf('*/', i + 2);
        i = e < 0 ? n : e + 2;
        continue;
      }
      if (c === '/') {
        const [p, w] = prev();
        if (p === '' || '(,=:[!&|?{};+-*%<>~^'.includes(p) || ['return', 'typeof', 'case', 'of', 'in'].includes(w)) {
          skipRegex();
          continue;
        }
      }
      if (c === "'" || c === '"') {
        skipString(c);
        continue;
      }
      if (c === '`') {
        scanTemplate();
        continue;
      }
      if (c === '{' || c === '(' || c === '[') depth++;
      else if (c === '}' || c === ')' || c === ']') {
        if (depth === 0 && c === close) return;
        depth--;
      }
      i++;
    }
  };
  scanCode(null);
  return out;
}

const strings = (s: string): string[] => [...s.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"/g)].map((m) => m[1] ?? m[2]!);
/** 화면 언어로 옮기는 부름(그 안 값은 이미 옮겨 끼운다) */
const UI = /\b(?:uiText|uiName|translate|activeText|tr|localize)\(/;
const dropUi = (s: string): string => {
  let out = s;
  for (let m = UI.exec(out); m; m = UI.exec(out)) out = out.slice(0, m.index) + 'W' + out.slice(blockEnd(out, m.index + m[0].length - 1));
  return out;
};
const lineOf = (text: string, pos: number): number => text.slice(0, pos).split('\n').length;

/** 이름 표 값을 날로 끼운 템플릿 자리 */
interface NameSlot {
  file: string;
  line: number;
  template: string;
  slot: number;
  /** 'table 이름'·'fn 이름'·'const 이름' */
  source: string;
  values: string[];
}
interface Entry {
  file: string;
  values: string[];
  refs: string;
}
const TABLE_RE = /(?:^|\n)\s*(?:export\s+)?(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;\n]+(?:=>[^=;\n]+)?)?=\s*(?:Object\.freeze\(|new Map(?:<[^>]*>)?\()?\s*([{[])/g;
const CONST_RE = /(?:^|\n)\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::\s*string\s*)?=\s*'((?:[^'\\\n]|\\.)*)'\s*;/g;
const FN_RE = /(?:^|\n)\s*(?:export\s+)?function\s+([A-Za-z_$][\w$]*)\s*(?:<[^>(]*>)?\(/g;
const ARROW_RE = /(?:^|\n)\s*(?:export\s+)?const\s+([A-Za-z_$][\w$]*)\s*(?::[^=;\n]+)?=\s*\(([^)]*)\)\s*(?::\s*[\w<>[\]| ]+)?\s*=>\s*/g;

/** 한국어 이름 표·이름 함수(짧은 몸, 한글 든 템플릿 없음)·한국어 상수 값을 uiText 밖에서 끼운 자리(파일 사이 가져오기·변수 따라가기 — 391차 셈 도구와 같은 길) */
function nameSlots(files: Readonly<Record<string, string>>): NameSlot[] {
  const tables: Record<string, Map<string, Entry>> = {};
  const fns: Record<string, Map<string, Entry>> = {};
  const consts: Record<string, Map<string, Entry>> = {};
  const imports: Record<string, Map<string, { file: string; orig: string }>> = {};
  for (const [f, text] of Object.entries(files)) {
    const own = new Map<string, Entry>();
    for (const m of text.matchAll(TABLE_RE)) {
      const open = m.index! + m[0].length - 1;
      const body = text.slice(open, blockEnd(text, open));
      if (/=>|function\b/.test(body.slice(0, 400))) continue;
      const ko = strings(dropUi(body)).filter((s) => HANGUL.test(s));
      if ((ko.length >= 2 && ko.length * 2 >= strings(body).length) || /(?:NAMES?|LABELS?|TEXT)$/.test(m[1]!)) own.set(m[1]!, { file: f, values: ko, refs: '' });
    }
    tables[f] = own;
    const cs = new Map<string, Entry>();
    for (const m of text.matchAll(CONST_RE)) if (HANGUL.test(m[2]!)) cs.set(m[1]!, { file: f, values: [m[2]!], refs: '' });
    consts[f] = cs;
    const fs = new Map<string, Entry>();
    const fnBody = (name: string, body: string): void => {
      if (body.length > 600 || templates(body).some((t) => HANGUL.test(t.lits.join(''))) || !/\breturn\b|^[^{]/.test(body)) return;
      fs.set(name, { file: f, values: strings(dropUi(body)).filter((s) => HANGUL.test(s)), refs: body });
    };
    for (const m of text.matchAll(FN_RE)) {
      const open = text.indexOf('{', blockEnd(text, m.index! + m[0].length - 1));
      if (open >= 0) fnBody(m[1]!, text.slice(open, blockEnd(text, open)));
    }
    for (const m of text.matchAll(ARROW_RE)) {
      const s = m.index! + m[0].length;
      fnBody(m[1]!, text[s] === '{' ? text.slice(s, blockEnd(text, s)) : text.slice(s, text.indexOf('\n', s)));
    }
    fns[f] = fs;
    const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/') + 1) : '';
    const map = new Map<string, { file: string; orig: string }>();
    for (const m of text.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*'(\.{1,2}\/[^']+)'/g)) {
      const parts: string[] = [];
      for (const p of `${dir}${m[2]}`.split('/')) {
        if (p === '..') parts.pop();
        else if (p && p !== '.') parts.push(p);
      }
      for (const x of m[1]!.split(',')) {
        const name = x.trim().replace(/^type\s+/, '').split(/\s+as\s+/);
        if (name[0]) map.set((name[1] ?? name[0]).trim(), { file: `${parts.join('/')}.ts`, orig: name[0].trim() });
      }
    }
    imports[f] = map;
  }
  const look = (store: Record<string, Map<string, Entry>>, f: string, name: string): (Entry & { name: string }) | null => {
    const own = store[f]?.get(name);
    if (own) return { ...own, name };
    const im = imports[f]?.get(name);
    const v = im && store[im.file]?.get(im.orig);
    return v ? { ...v, name: im.orig } : null;
  };
  const fnValues = (fn: Entry): string[] => {
    const vals = new Set(fn.values);
    for (const m of fn.refs.matchAll(/(?<![\w$.])([A-Z_$][\w$]*)\b/g)) for (const v of look(tables, fn.file, m[1]!)?.values ?? []) vals.add(v);
    return [...vals];
  };
  const refIn = (f: string, s: string): { source: string; values: string[] } | null => {
    for (const m of dropUi(s).matchAll(/(?<![\w$.'"])([A-Za-z_$][\w$]*)(?=\s*(\[|\.|\?\.|\(|$|\s*[?:|&}]))/g)) {
      const name = m[1]!;
      if (m[2] === '(') {
        const fn = look(fns, f, name);
        const values = fn ? fnValues(fn) : [];
        if (fn && values.length) return { source: `fn ${fn.name}`, values };
        continue;
      }
      const t = look(tables, f, name);
      if (t) return { source: `table ${t.name}`, values: t.values };
      const c = look(consts, f, name);
      if (c) return { source: `const ${c.name}`, values: c.values };
    }
    return null;
  };
  const out: NameSlot[] = [];
  for (const [f, text] of Object.entries(files))
    for (const t of templates(text))
      t.slots.forEach((raw, k) => {
        const expr = raw.trim();
        if (/^(?:uiText|uiName|translate|activeText|tr|localize)\(/.test(expr)) return;
        let hit = refIn(f, expr);
        const v = /^\s*([A-Za-z_$][\w$]*)(?:!?(?:\.[\w$]+|\[[^\]]*\]))*!?\s*$/.exec(expr);
        if (!hit && v) {
          const base = v[1]!.replace(/\$/g, '\\$');
          const before = text.slice(Math.max(0, t.start - 4000), t.start);
          const defs = [
            ...before.matchAll(new RegExp(`(?:const|let)\\s+${base}\\s*(?::[^=;\\n]+)?=\\s*([^;\\n]+)`, 'g')),
            ...before.matchAll(new RegExp(`for\\s*\\(\\s*const\\s+(?:${base}|\\[[^\\]]*\\b${base}\\b[^\\]]*\\])\\s+of\\s+([^)\\n]+)\\)`, 'g')),
            ...before.matchAll(new RegExp(`([A-Za-z_$][\\w$.\\[\\]]*)\\.(?:map|forEach|find|filter|some|flatMap)\\(\\s*\\(?\\s*(?:${base}|\\[[^\\]]*\\b${base}\\b[^\\]]*\\])\\s*[,):]`, 'g')),
          ].sort((a, b) => a.index! - b.index!);
          const d = defs[defs.length - 1]?.[1];
          if (d && !UI.test(d)) hit = refIn(f, d);
        }
        if (!hit) return;
        const template = t.lits
          .map((l, j) => (j ? `{${j - 1}}` : '') + l)
          .join('')
          .replace(/\s+/g, ' ');
        out.push({ file: f, line: lineOf(text, t.at[k]!), template, slot: k, source: hit.source, values: hit.values });
      });
  return out;
}
const keyOf = (s: { file: string; template: string; slot: number; source: string }): string => `${s.file} | ${s.template} | {${s.slot}}=${s.source}`;
/** 끼운 자리 하나를 값 v로, 다른 자리는 '1'로 채운 글 */
const fill = (s: NameSlot, v: string): string => s.template.replace(/\{(\d+)\}/g, (_m, n: string) => (Number(n) === s.slot ? v : '1'));

// ---------------------------------------------------------------- 실제 길 표(391차 셈)
/**
 * tip — 스냅 이름: 측정 툴팁(measure.ts tooltip — localize = app.ts uiText)이 joinTip(snapTipLabel, 값)을 통째로 옮기고(틀이 맞지 않으면 「 · 」 조각마다),
 *   Tab 돌리기(cycleTipLabel)·가상 커서 자리 글(keyAtText)도 같은 translate — 아래 셋째 it이 템플릿 여덟 × 값으로 본다.
 * mix — 고른 것 설명(doc.ts selectionParts): mix로 앱 글에 이어 i18n.ts mixText·mixNodes = slotText(파일 글 자리 U+E000~ 뒤 통째) — 넷째 it.
 * whole — 통째 번역 그대로 닿는 글(번역층 글 마디·속성·uiText): 값마다(다른 자리 '1') 한글 0 — 둘째 it.
 * span — innerHTML에서 제 span 글 마디 하나({0}은 svg): 번역층이 값 통째 열쇠로 — 둘째 it.
 * nohangul — 값에 한글 없음(키 이름) · title — 문서 제목 끝 앱 이름(번역층 titleObserver가 사이트 이름을 옮김) · code — id(화면 글 아님) ·
 * off — 화면 밖 · prev — 앞 차수 시험이 덮은 조건 짝(cover 파일에 그 판정 줄) — 다섯째 it.
 */
type Path = 'tip' | 'mix' | 'whole' | 'span' | 'nohangul' | 'title' | 'code' | 'off' | 'prev';
interface Known {
  file: string;
  template: string;
  slot: number;
  source: string;
  path: Path;
  why: string;
  count?: number;
  cover?: [file: string, snippet: string];
}
const SNAP_PAIR = '{0} · {1}';
const KNOWN: readonly Known[] = [
  { file: 'app/app.ts', template: '{0} 처음 화면', slot: 0, source: 'const APP_TITLE', path: 'whole', why: '처음 화면 제목 — 틀 「{0} 처음 화면」은 앱 이름을 그대로 잡지만 앱 이름(OpenCAD SketchUp 뷰어) 통째 값이 한글 없음' },
  { file: 'app/app.ts', template: '{0} - {1}', slot: 1, source: 'const APP_TITLE', path: 'title', why: '문서 제목 「이름 - 앱 이름」 — 번역층 titleObserver가 끝의 사이트 이름을 화면 언어로(파일 이름은 그대로)' },
  { file: 'app/compareview.ts', template: '{0} {1}', slot: 0, source: 'table LOOKS', path: 'prev', why: '견주기 바뀐 값 이름(564차) — app() 조각이라 따로 옮겨 끼움', cover: ['tests/app/compareview561.test.ts', "describe('564차 바뀐 겉모습의 글 — 네 언어'"] },
  { file: 'app/compareview.ts', template: '{0} {1} → {2}', slot: 0, source: 'table LOOKS', path: 'prev', why: '견주기 바뀐 값 이름(564차) — app() 조각이라 따로 옮겨 끼움', cover: ['tests/app/compareview561.test.ts', "describe('564차 바뀐 겉모습의 글 — 네 언어'"] },
  { file: 'app/compareview.ts', template: '{0} {1}', slot: 0, source: 'table BLINDS', path: 'prev', why: '견주지 못한 것의 이름(564차) — app() 조각이라 따로 옮겨 끼움', cover: ['tests/app/compareview561.test.ts', "describe('564차 바뀐 겉모습의 글 — 네 언어'"] },
  { file: 'app/compareview.ts', template: '{0} {1} → {2}', slot: 1, source: 'table ARROWS', path: 'prev', why: '화살표 이름(572차) — app() 조각이라 따로 옮겨 끼움', cover: ['tests/app/compareview561.test.ts', "describe('564차 바뀐 겉모습의 글 — 네 언어'"] },
  { file: 'app/compareview.ts', template: '{0} {1} → {2}', slot: 2, source: 'table ARROWS', path: 'prev', why: '화살표 이름(572차) — app() 조각이라 따로 옮겨 끼움', cover: ['tests/app/compareview561.test.ts', "describe('564차 바뀐 겉모습의 글 — 네 언어'"] },
  { file: 'app/compareview.ts', template: '{0} {1} → {2}', slot: 1, source: 'table PLACES', path: 'prev', why: '치수 글을 놓는 법(572차) — app() 조각이라 따로 옮겨 끼움', cover: ['tests/app/compareview561.test.ts', "describe('564차 바뀐 겉모습의 글 — 네 언어'"] },
  { file: 'app/compareview.ts', template: '{0} {1} → {2}', slot: 2, source: 'table PLACES', path: 'prev', why: '치수 글을 놓는 법(572차) — app() 조각이라 따로 옮겨 끼움', cover: ['tests/app/compareview561.test.ts', "describe('564차 바뀐 겉모습의 글 — 네 언어'"] },
  { file: 'app/platetext.ts', template: '{0}(길이 {1})', slot: 0, source: 'table SIDES', path: 'prev', why: '옆면 구멍의 변 이름(564차) — app() 조각', cover: ['tests/app/platesview563.test.ts', "describe('564차 옆면 구멍의 글 — 네 언어'"] },
  { file: 'app/platetext.ts', template: '{0}({1} 들어간 데)', slot: 0, source: 'fn faceName', path: 'prev', why: '각재의 면 이름(579차) — faceName이 uiText로 옮겨 끼움', cover: ['tests/app/bars579.test.ts', "describe('579차 각재의 글 — 네 언어'"] },
  { file: 'app/rowpaper.ts', template: '{0} · {1}', slot: 0, source: 'table HEADS', path: 'prev', why: '인쇄하는 쪽의 파일 이름과 날(634차) — 이름 표의 값이 아니라 문서의 이름(title)이 같은 글자의 칸으로 잡힘', cover: ['tests/app/row634.test.ts', "it('"] },
  { file: 'app/backview.ts', template: '{0} {1}', slot: 1, source: 'table WRONG', path: 'prev', why: '다시 읽은 파일이 어디가 다른가(635차) — mix의 조각이라 따로 옮겨 끼움', cover: ['tests/app/back635.test.ts', "it('"] },
  { file: 'app/backview.ts', template: '지은 파일을 다시 읽어 보니 화면의 가구와 달라 저장하지 않습니다: {0}', slot: 0, source: 'table WRONG', path: 'prev', why: '〃(이름과 까닭을 이은 것)', cover: ['tests/app/back635.test.ts', "it('"] },
  { file: 'app/backview.ts', template: '{0}: {1}', slot: 0, source: 'fn whole', path: 'prev', why: '달라진 가구의 이름(635차) — 파일의 이름이거나, 이름이 없으면 조각으로 옮기는 「가구」', cover: ['tests/app/back635.test.ts', "it('"] },
  { file: 'app/resizeview.ts', template: '{0} {1}', slot: 0, source: 'table NAME', path: 'prev', why: '폭 · 높이 · 깊이(614차) — mix의 조각이라 따로 옮겨 끼움', cover: ['tests/app/resizeview614.test.ts', "describe('614차: 크기를 바꾼 가구의 화면'"] },
  { file: 'app/resizeview.ts', template: '{0} {1} → {2}', slot: 0, source: 'table NAME', path: 'prev', count: 2, why: '〃 — 지은 크기의 줄과 달라진 부품의 줄', cover: ['tests/app/resizeview614.test.ts', "describe('614차: 크기를 바꾼 가구의 화면'"] },
  { file: 'app/sizetext.ts', template: '{0}: 따낸 자리가 판과 함께 달라졌습니다({1} {2}). 그대로 두려면 「구멍과 홈이 지키는 자리」에서 그 두 끝을 「가운데를 지킴」으로 고르세요.', slot: 1, source: 'table NAME', path: 'prev', why: '〃 — 넓게 따낸 자리가 함께 달라진 것', cover: ['tests/app/resizeview614.test.ts', "describe('614차: 크기를 바꾼 가구의 화면'"] },
  { file: 'app/resizeview.ts', template: '{0}번째 줄 {1}', slot: 1, source: 'table HEAD', path: 'prev', why: '표의 머리 줄의 이름(614차) — mix의 조각이라 따로 옮겨 끼움', cover: ['tests/app/resizeview614.test.ts', "describe('614차: 크기를 바꾼 가구의 화면'"] },
  { file: 'app/platetext.ts', template: '{0} 비스듬히 자름: 직각에서 {1}°, 짧은 쪽은 {2}', slot: 2, source: 'fn faceName', path: 'prev', why: '각재의 면 이름(579차) — faceName이 uiText로 옮겨 끼움', cover: ['tests/app/bars579.test.ts', "describe('579차 각재의 글 — 네 언어'"] },
  { file: 'app/checkjob.ts', template: '받침 {0}', slot: 0, source: 'fn propped', path: 'prev', why: '받치는 변과 까닭(618차) — propped가 uiText로 옮겨 끼움', cover: ['tests/app/checks604.test.ts', "it('618차: 넣은 하중과 탄성 계수로"] },
  { file: 'app/checkjob.ts', template: '탄성 계수를 넣지 않아 셈하지 않은 재질: {0}', slot: 0, source: 'fn blanks', path: 'prev', why: '재질의 이름(618차) — 파일 글이고, 없으면 앱 글 조각이라 joinMixed가 옮김', cover: ['tests/app/checks604.test.ts', "it('618차: 넣은 하중과 탄성 계수로"] },
  { file: 'convert/platelay.ts', template: '{0}. {1}{2}', slot: 1, source: 'const LOOSE', path: 'prev', why: 'DXF 부품 글(564차) — LOOSE는 견주는 데만 쓰고 넣는 글은 앱이 화면 언어로 넘긴 이름(loose)', cover: ['tests/convert/plates564.test.ts', "expect.stringContaining('1. Loose')"] },
  { file: 'app/doc.ts', template: '{0} {1}{2}', slot: 0, source: 'table KIND_LABEL', path: 'mix', why: '고른 것 설명 첫 조각(outline — loose 「형상」은 이름만 갈래)' },
  { file: 'app/doc.ts', template: '{0} {1}{2}', slot: 0, source: 'fn treeKindLabel', path: 'mix', why: '고른 것 설명 첫 조각(나무 노드 — 함수 반환, 리드 grep 밖)' },
  { file: 'app/entity.ts', template: '{0} {1}개', slot: 0, source: 'table ENTITY_KIND_LABEL', path: 'prev', why: '고른 것 제목 — 수 2 이상은 정의 고르기 「컴포넌트 N개」뿐(373차 셈 거짓)', cover: ['tests/app/dyntext373.test.ts', "['src/app/entity.ts',"] },
  { file: 'app/measure.ts', template: '{0}: {1}', slot: 0, source: 'table GUIDE_KEY_NAMES', path: 'nohangul', why: '안내 두기 키 이름 Ctrl·Option — 틀 「{0}: 안내 두기」가 키 이름을 그대로' },
  { file: 'app/measure.ts', template: '{0} · {1}', slot: 0, source: 'table LOCK_HINTS', path: 'whole', why: '잠금 안내 · 풂 안내(상태 줄·측정 띠)' },
  { file: 'app/measure.ts', template: '{0} · {1}', slot: 1, source: 'const LOCK_NONE_HINT', path: 'whole', why: '잠금 안내 · 풂 안내' },
  { file: 'app/measure.ts', template: '{0} · {1}', slot: 0, source: 'fn lockHint', path: 'whole', why: '잠금 안내(변수 따라감) · 측정 안내' },
  { file: 'app/measure.ts', template: '{0} · {1}', slot: 1, source: 'const GUIDE_DELETE_KEY_HINT', path: 'whole', why: '고른 안내 지우기 이름표 · Delete 키 안내' },
  { file: 'app/measure.ts', template: '{0}<span>{1}</span>', slot: 1, source: 'const GUIDE_SELECT_ALL_TEXT', path: 'span', why: '측정 띠 「모두」 단추 글 마디' },
  { file: 'app/measure.ts', template: '{0}<span>{1}</span>', slot: 1, source: 'const GUIDE_HIDE_TEXT', path: 'span', why: '측정 띠 숨기기 단추 글 마디' },
  { file: 'app/measure.ts', template: '{0}<span>{1}</span>', slot: 1, source: 'const GUIDE_DELETE_TEXT', path: 'span', why: '측정 띠 지우기 단추 글 마디' },
  { file: 'app/measure.ts', template: '{0}<span class="lbl">{1}</span>', slot: 1, source: 'const GUIDE_SELECT_ALL_TEXT', path: 'span', why: '휴대폰 도구 막대 「모두」 단추 글 마디' },
  { file: 'app/panel.ts', template: 'ptab-{0}', slot: 0, source: 'fn panelTabs', path: 'code', why: '패널 탭 id(변수 따라감 — 탭 열쇠)' },
  { file: 'app/snap.ts', template: SNAP_PAIR, slot: 0, source: 'table AXIS_LABELS', path: 'tip', why: '시작점 축 · 줄 맞춤/안내선·모서리/면', count: 3 },
  { file: 'app/snap.ts', template: SNAP_PAIR, slot: 0, source: 'table TRACK_AXIS_LABELS', path: 'tip', why: '끌어온 점의 축 · 면/안내선·모서리', count: 2 },
  { file: 'app/snap.ts', template: SNAP_PAIR, slot: 1, source: 'table TRACK_AXIS_LABELS', path: 'tip', why: '잠근 방향 · 끌어온 점의 축(없으면 줄 맞춤)' },
  { file: 'app/snap.ts', template: SNAP_PAIR, slot: 1, source: 'table SNAP_LABELS', path: 'tip', why: '잠근 방향·축·끌어온 축 · 면에', count: 3 },
  { file: 'app/snap.ts', template: SNAP_PAIR, slot: 1, source: 'const GUIDE_LINE_LABEL', path: 'tip', why: '잠근 방향·축·끌어온 축 · 안내선에(아니면 모서리에)', count: 3 },
  { file: 'app/snap.ts', template: SNAP_PAIR, slot: 1, source: 'const TRACK_ALIGN_LABEL', path: 'tip', why: '시작점 축 · 끌어온 점과 줄 맞춤' },
  { file: 'app/units.ts', template: '{0} · {1} · 소수 {2}자리', slot: 0, source: 'table name', path: 'prev', why: 'unitsLabel 십진 갈래(373차 셈 거짓 — 조건 짝)', cover: ['tests/app/dyntext373.test.ts', "['src/app/units.ts', /^(인치|피트|야드|mm|cm|m) · "] },
  { file: 'app/units.ts', template: '{0} · {1} · 소수 {2}자리', slot: 1, source: 'table fmt', path: 'prev', why: 'unitsLabel 십진 갈래(373차 셈 거짓 — 조건 짝)', cover: ['tests/app/dyntext373.test.ts', "['src/app/units.ts', /^(인치|피트|야드|mm|cm|m) · "] },
  { file: 'app/units.ts', template: '{0} · 소수 {1}자리', slot: 0, source: 'table fmt', path: 'prev', why: 'unitsLabel 공학 갈래(373차 셈 거짓 — 조건 짝)', cover: ['tests/app/dyntext373.test.ts', "['src/app/units.ts', /^(십진|"] },
  { file: 'app/units.ts', template: '{0} · 1/{1}"', slot: 0, source: 'table fmt', path: 'whole', why: 'unitsLabel 분수 갈래' },
  { file: 'model.ts', template: '{0} 깨져 뒷부분을 읽지 못했습니다', slot: 0, source: 'fn iga', path: 'prev', why: '해석기 경고 — 조사 붙은 목록 이름(값 「이」·「가」는 조사뿐) 조합은 filenames 시험이 네 언어로', cover: ['tests/app/filenames.test.ts', '이 깨져 뒷부분을 읽지 못했습니다`'] },
  { file: 'model.ts', template: '깨진 {0} 건너뛰었습니다', slot: 0, source: 'fn eul', path: 'prev', why: '해석기 경고 — 조사 붙은 항목 이름 조합은 filenames 시험이 네 언어로', cover: ['tests/app/filenames.test.ts', '`깨진 ${i} 건너뛰었습니다`'] },
  { file: 'model.ts', template: '{0} 읽지 못했습니다', slot: 0, source: 'fn eul', path: 'prev', why: '해석기 경고 — 조사 붙은 이름 조합은 filenames 시험이 네 언어로', cover: ['tests/app/filenames.test.ts', '읽지 못했습니다'] },
  { file: 'scene.ts', template: '{0}{1} · {2}', slot: 1, source: 'table ANNOTATION_LABEL', path: 'off', why: '주석 선 묶음 이름(LineSet3d name) — 앱은 선 묶음 이름을 보이지 않고, 코어는 가상 커서 이름의 기본값에만 쓰는데 앱 pickName이 늘 이름(없으면 id)을 준다' },
  { file: 'worker/notice.ts', template: '아직 읽지 못하는 판입니다: {0} ({1})', slot: 1, source: 'fn unsupportedVersion', path: 'prev', why: '옛 판 알림 제목 — 판 번호가 있으면 「알 수 없음」이 아님(373차 셈 거짓)', cover: ['tests/app/dyntext373.test.ts', "['src/worker/notice.ts',"] },
];

// 스냅 이름: 잠근 방향 이름(axisInferenceLock·parallelInferenceLock·면에 수직)과 템플릿 여덟의 짝(snap.ts — 가운데 「 · 」)
const AX = Object.values(AXIS_LABELS);
const TAX = Object.values(TRACK_AXIS_LABELS);
const LOCK = [...AX, SNAP_LABELS.parallel, SNAP_LABELS.perpendicular, FACE_PERPENDICULAR_LABEL];
const EDGE = [GUIDE_LINE_LABEL, SNAP_LABELS.onEdge];
const SNAP_PAIRS: [where: string, a: readonly string[], b: readonly string[]][] = [
  ['잠금 · 끌어온 축/줄 맞춤', LOCK, [...TAX, TRACK_ALIGN_LABEL]],
  ['잠금 · 안내선/모서리', LOCK, EDGE],
  ['잠금 · 면', LOCK, [SNAP_LABELS.onFace]],
  ['축 · 줄 맞춤', AX, [TRACK_ALIGN_LABEL]],
  ['축 · 안내선/모서리', AX, EDGE],
  ['축 · 면', AX, [SNAP_LABELS.onFace]],
  ['끌어온 축 · 면', TAX, [SNAP_LABELS.onFace]],
  ['끌어온 축 · 안내선/모서리', TAX, EDGE],
];
const SNAP_SINGLE = [...Object.values(SNAP_LABELS).filter(Boolean), ...AX, ...TAX, ...Object.values(TRACK_PAIR_LABELS), GUIDE_LINE_LABEL, GUIDE_POINT_LABEL, FACE_PERPENDICULAR_LABEL, '단면에'];

describe('391차 이름 표 값을 끼운 템플릿 자리 — 실제 표시 길', () => {
  const all = nameSlots(FILES);

  it('가드: 날 이름 표 값을 끼운 자리는 KNOWN에만(새 자리 0·없어진 자리 0·수 같음) — 새 자리는 uiText로 옮겨 끼우거나 실제 길과 함께 표에', () => {
    const want = new Map(KNOWN.map((k) => [keyOf(k), k.count ?? 1]));
    const got = new Map<string, NameSlot[]>();
    for (const s of all) got.set(keyOf(s), [...(got.get(keyOf(s)) ?? []), s]);
    const bad = [...got].filter(([k]) => !want.has(k)).flatMap(([, ss]) => ss.map((s) => `${s.file}:${s.line} {${s.slot}}=${s.source} — ${s.template}`));
    const stale = [...want].filter(([k, n]) => (got.get(k)?.length ?? 0) !== n).map(([k, n]) => `${k} — 자리 ${got.get(k)?.length ?? 0}(표 ${n})`);
    expect(bad, `표 밖 자리 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
    expect(stale, `수가 다른 KNOWN 자리 ${stale.length}\n${stale.join('\n')}`).toEqual([]);
    // 391차 셈: 자리 37(리드 grep 줄 8의 자리 13 포함) + 564차 일곱(견주기 셋·옆면 구멍 셋·DXF 부품 글). 566차: 구멍 글 둘은 변의 이름을 sideName이 조각으로 넘겨 자리가 아니게 됨(홈도 같음) −2
    // 572차: 견주기의 화살표 이름과 치수 글을 놓는 법(앞 → 지금) +4
    // 579차: 각재의 면 이름(들어간 데, 비스듬히 자른 끝의 짧은 쪽) +2
    // 614차: 크기를 바꾼 가구의 폭 · 높이 · 깊이 넷과 표의 칸 이름 +5
    // 634차: 인쇄하는 쪽의 이름과 날 +1(까닭의 글은 resizeview.ts에서 sizetext.ts로 옮김)
    // 635차: SketchUp으로 되돌리기의 다른 까닭 둘과 달라진 가구의 이름 +3
    expect(all.length).toBe(59);
    expect(FILES['app/measure.ts']?.includes('export function snapTipLabel')).toBe(true);
  });

  it('whole·span 자리: 값마다(다른 자리 1) 영어·독일어 통째 번역에 한글 0 — span은 값 마디가 제 span 하나', () => {
    const left: string[] = [];
    let texts = 0;
    for (const k of KNOWN.filter((x) => x.path === 'whole' || x.path === 'span')) {
      const ss = all.filter((s) => keyOf(s) === keyOf(k));
      expect(ss.length, keyOf(k)).toBeGreaterThan(0);
      for (const s of ss) {
        expect(s.values.length, keyOf(k)).toBeGreaterThan(0);
        if (k.path === 'span') expect(s.template, keyOf(k)).toMatch(/<span(?: class="\w+")?>\{1\}<\/span>$/);
        for (const v of s.values)
          for (const l of LANGS) {
            const text = k.path === 'span' ? v : fill(s, v);
            texts++;
            if (HANGUL.test(translate(text, l))) left.push(`${l} ${s.file}:${s.line} ${JSON.stringify(text)} → ${JSON.stringify(translate(text, l))}`);
          }
      }
    }
    expect(left, `한글이 남은 글 ${left.length}\n${left.join('\n')}`).toEqual([]);
    expect(texts).toBeGreaterThan(20);
  });

  it('스냅 이름(tip): 템플릿 여덟 · 홑 이름 × 잠금 × 값 — 측정 툴팁·Tab 돌리기·가상 커서 자리 글 길에서 영어·독일어 한글 0', () => {
    // 길 닻: 툴팁은 uiText로 통째 옮긴다(app.ts localize: uiText → measure.ts tooltip)
    expect(FILES['app/app.ts']?.includes('localize: uiText,')).toBe(true);
    expect(FILES['app/measure.ts']?.includes('const said = this.opts.localize ? this.opts.localize(text) : text;')).toBe(true);
    const labels = [...SNAP_SINGLE, ...SNAP_PAIRS.flatMap(([, a, b]) => a.flatMap((x) => b.map((y) => `${x} · ${y}`)))];
    const left: string[] = [];
    let texts = 0;
    for (const label of labels)
      for (const locked of [false, true])
        for (const value of [null, '1,200 mm', '45.0°'])
          for (const l of LANGS) {
            const tr = (s: string): string => translate(s, l);
            const name = snapTipLabel({ label, locked });
            const tip = joinTip(name, value);
            const shown = [tr(tip), tr(joinTip(cycleTipLabel(name, 1, 4, tr), value)), keyAtText(tip, ['0 mm', '50 mm', '0 mm'], tr)];
            texts += shown.length;
            for (const s of shown) if (HANGUL.test(s)) left.push(`${l} ${JSON.stringify(tip)} → ${JSON.stringify(s)}`);
          }
    expect(left, `한글이 남은 글 ${left.length}\n${left.slice(0, 20).join('\n')}`).toEqual([]);
    // 391차 셈: 이름 84(홑 21 + 짝 63) × 잠금 둘 × 값 셋 × 세 길 × 두 언어 = 3,024
    expect(labels.length).toBe(84);
    expect(texts).toBe(3024);
    expect(snapTipLabel({ label: AX[0]!, locked: true })).toBe(`${AX[0]} · ${LOCKED_LABEL}`);
  });

  it('고른 것 설명(mix): KIND_LABEL·treeKindLabel 값 × 정의 · 꼬리 · 면 — slotText 길(mixText·mixNodes)에서 영어·독일어 한글 0, 한국어는 그대로', () => {
    const kinds = [...new Set([...Object.entries(KIND_LABEL).filter(([k]) => k !== 'loose').map(([, v]) => v), ...[0, 1, 2].map(treeKindLabel)])];
    expect(kinds.sort()).toEqual(['그룹', '그림', '컴포넌트']);
    const tails: Mixed[] = [[], mix`태그 ${fileText('Layer0')}`, [nameText('기본 재질')], mix`재질 ${fileText('Wood')}`, mix`위치 ${namePath(['집', '(이름 없음)'])}`];
    const left: string[] = [];
    let texts = 0;
    for (const k of kinds)
      for (const name of ['벽', '(이름 없음)'])
        for (const def of [null, '정의'])
          for (const tail of tails)
            for (const faces of [[], ['면 12'], ['면 1,234']] as Mixed[]) {
              const head = mix`${k} ${nameText(name)}${def ? mix` (${fileText(def)})` : []}`;
              const parts = joinMixed([head, ...(tail.length ? [tail] : []), ...(faces.length ? [faces] : [])]);
              expect(slotText(parts, (t) => t)[0].startsWith(`${k} `)).toBe(true);
              for (const l of LANGS) {
                const [text, files] = slotText(parts, (t, ui) => translate(t, l, ui));
                texts++;
                // 앱 자리 이름(isAppName — 앱 글 조각)은 옮겨져 끼므로 원문 그대로 남으면 잘못
                const ui = files.filter((x) => ['(이름 없음)', '기본 재질'].includes(x));
                if (HANGUL.test(text) || ui.length) left.push(`${l} ${JSON.stringify(slotText(parts, (t) => t)[0])} → ${JSON.stringify(text)} ${ui.join(',')}`);
              }
            }
    expect(left, `한글이 남은 글 ${left.length}\n${left.slice(0, 20).join('\n')}`).toEqual([]);
    expect(texts).toBe(3 * 2 * 2 * 5 * 3 * 2);
  });

  it('nohangul·title·code·off·prev 자리: 까닭이 그대로(값에 한글 없음·문서 제목 길·id·화면 밖·앞 차수 시험의 판정 줄)', () => {
    const by = (p: Path): Known[] => KNOWN.filter((k) => k.path === p);
    // nohangul: 키 이름 값에 한글 없음 — 실제 글 「Ctrl: 안내 두기」 꼴은 통째 번역에 한글 0
    for (const k of by('nohangul')) for (const s of all.filter((x) => keyOf(x) === keyOf(k))) expect(s.values, keyOf(k)).toEqual([]);
    const keyHints = (Object.keys(GUIDE_KEY_NAMES) as (keyof typeof GUIDE_KEY_NAMES)[]).flatMap((key) =>
      [false, true].map((guide) => guideKeyHint('tape', 0, guide, key)!),
    );
    expect(keyHints).toHaveLength(4);
    for (const l of LANGS) expect(keyHints.map((t) => translate(t, l)).filter((t) => HANGUL.test(t))).toEqual([]);
    // title: 문서 제목 끝 앱 이름 = 사이트 이름(번역층 titleObserver가 그 끝을 화면 언어 사이트 이름으로)
    const appTitle = /export const APP_TITLE = '([^']+)'/.exec(FILES['app/app.ts'] ?? '')?.[1];
    expect(appTitle).toBe(metadataForLanguage('ko').siteName);
    for (const l of LANGS) expect(translate(appTitle!, l)).not.toMatch(HANGUL);
    expect(FILES['app/i18n.ts']?.includes('if (current.endsWith(originalName)) document.title=current.slice(0,-originalName.length)+translatedName;')).toBe(true);
    // code: id 글(화면 글 아님)
    for (const k of by('code')) expect(k.template).toMatch(/^[a-z]+-\{0\}$/);
    // off: 주석 선 묶음 이름 — 앱은 선 묶음 name을 읽지 않고, 가상 커서 이름은 늘 앱 pickName(없으면 id)
    const appText = Object.entries(FILES).filter(([f]) => f.startsWith('app/'));
    expect(appText.filter(([, t]) => /\b(?:line|lines\[[^\]]+\]|l)\??\.name\b/.test(t)).map(([f]) => f)).toEqual([]);
    expect(FILES['app/keypick.ts']?.includes('return mixText(i < 0 ? parts : parts.slice(0, i)) || p.id;')).toBe(true);
    expect(by('off').map((k) => k.file)).toEqual(['scene.ts']);
    // prev: 덮는 시험의 판정 줄
    for (const k of by('prev')) expect(read(k.cover![0]).includes(k.cover![1]), keyOf(k)).toBe(true);
    expect(KNOWN.every((k) => k.why.length > 4 && (k.path === 'prev') === !!k.cover)).toBe(true);
  });

  it('가드 자체: 날 표 값·이름 함수·변수로 끼운 자리는 잡고 uiText로 옮긴 자리는 넘긴다 — 날 꼴은 실제로 영어에 한국어를 남긴다', () => {
    const fake = nameSlots({
      'app/x.ts': [
        "const KIND: Record<string, string> = { group: '그룹', component: '컴포넌트' };",
        'const a = (k: string): string => `고른 것: ${KIND[k]}`;',
        'const b = (k: string): string => `고른 것: ${uiText(KIND[k]!)}`;',
        'function kindName(k: number): string {',
        "  return k ? '그룹' : '컴포넌트';",
        '}',
        'const c = (k: number): string => `고른 것: ${kindName(k)}`;',
        'const d = (k: string): string => {',
        '  const label = KIND[k];',
        '  return `${label} 정렬`;',
        '};',
      ].join('\n'),
    });
    expect(fake.map((s) => `${s.source} ${s.template} ${s.line}`).sort()).toEqual(['fn kindName 고른 것: {0} 7', 'table KIND 고른 것: {0} 2', 'table KIND {0} 정렬 10'].sort());
    expect(fake.find((s) => s.source === 'fn kindName')!.values).toEqual(['그룹', '컴포넌트']);
    // 틀 「고른 것: {0}」은 잡은 값을 그대로 끼운다 — 날 값은 한국어로 남고, 옮겨 끼우면 0
    expect(translate('고른 것: 그룹', 'en')).toMatch(HANGUL);
    expect(translate(`고른 것: ${translate('그룹', 'en')}`, 'en')).not.toMatch(HANGUL);
  });
});
