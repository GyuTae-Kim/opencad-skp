/**
 * 354차 (B) CI: 시험 격리·차례 의존 감사(NC 340·STEP 351·DWG 462차와 같은 주제). 시험이 전역(가짜 전역 vi.stubGlobal·가짜 시계·전역 spy·
 * localStorage·전역 대상 Object.defineProperty·process.env)을 바꾸고 되돌리지 않으면 같은 파일의 뒤 시험이 앞 시험에 기대어 통과하거나(거짓 통과)
 * `-t`로 하나만 돌리면 실패한다. vitest는 파일마다 새 환경(isolate 기본)이라 파일 사이로는 새지 않고, 공용 설정은 unstubGlobals·restoreMocks·
 * sequence.shuffle을 켜지 않았다(득실 표만 — 사용자 결정 거리, vite.config 그대로). 셈(.runtime/r354/isolation-table.md — 바꿈/시험마다/파일 끝만/시험 안만/없음):
 * stubGlobal 101/15/86/0/0·useFakeTimers 21/7/0/14/0·전역 spyOn 62/13/15/34/0·localStorage 7/0/2/5/0·전역 defineProperty 52/1/13/38/0·process.env 대입 0,
 * shuffle(seed 354 — 세 파일)·`-t` 둘에서 결과가 바뀐 시험 0. 정적 판정(tests/ 아래 .test.ts, 이 파일 밖 — 주석·글·정규식 리터럴 속을 지우고 센다):
 * ① 짝: stubGlobal이 든 파일엔 unstubAllGlobals, useFakeTimers엔 useRealTimers, 전역·파일 공유 대상 spyOn엔 mockRestore·restoreAllMocks,
 *    localStorage.setItem엔 clear·removeItem, 전역 대상 defineProperty엔 되돌림(Reflect.deleteProperty·delete·저장한 서술자로 다시·끝 고리·finally), process.env 대입엔 delete·끝 고리.
 * ② 시험(it·beforeEach) 안에서 건 stubGlobal·useFakeTimers·전역 spyOn은 같은 시험 안(뒤·finally·되돌리는 도우미를 부름) 또는 afterEach에서 되돌린다 — 아니면 표(ALLOW — 까닭).
 * 때 가름: it·test·beforeEach·afterEach·beforeAll·afterAll의 괄호 범위, 맨 위 도우미(함수·클래스·화살표 상수)는 부르는 자리의 때,
 * 「배열.push(() => …)」 몸은 그 배열을 비우는 자리(splice·pop·for of)의 때.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const SELF = 'tests/isolation354.test.ts';
const FILES = (readdirSync(join(ROOT, 'tests'), { recursive: true }) as string[])
  .filter((f) => f.endsWith('.test.ts'))
  .map((f) => `tests/${f.split(sep).join('/')}`)
  .filter((f) => f !== SELF)
  .sort();

type Cat = 'stubGlobal' | 'fakeTimers' | 'spyOn' | 'storage' | 'defineGlobal' | 'env';

/**
 * ② 표: 시험 안에서 걸고 그 시험·afterEach에서 되돌리지 않는 것(파일 끝 afterAll이 되돌림) — 뒤 시험이 기대지 않는 까닭.
 * 354차에 찾은 넷 모두 이 표(고친 시험 0 — shuffle·`-t`로 결과가 바뀌지 않음)
 */
const ALLOW: Record<string, string> = {
  'tests/app/progress353.test.ts:stubGlobal': '⑤ 공유 시험의 createImageBitmap — 같은 파일 다른 시험은 해석을 흉내(client.open 바꿈)라 그림을 풀지 않는다(shuffle seed 354 통과)',
  'tests/app/rejections289.test.ts:stubGlobal': '실제 앱 시험의 fetch 거절·404 — 같은 파일 다른 시험은 소스 글 정적(fetch를 부르지 않음)',
  'tests/app/swupdate303.test.ts:stubGlobal': '(가)의 fetch — (나)(다)는 받기를 부르지 않는다(`-t` 단독 통과)',
  'tests/app/swupdate303.test.ts:spyOn': 'console.error를 조용히 하기만(단언에 쓰지 않음) — afterAll restoreAllMocks',
};

const KW = /^(?:return|typeof|case|in|of|new|delete|void|throw|else|do|await|yield|instanceof)$/;
const WORD = /[\w$]/;

/** 주석·글·정규식 리터럴 속을 빈칸으로(줄바꿈은 둔다). 템플릿의 ${} 안 코드는 둔다 */
function mask(src: string): string {
  const out = src.split('');
  const n = src.length;
  const blank = (a: number, b: number): void => {
    for (let k = a; k < b && k < n; k++) if (out[k] !== '\n') out[k] = ' ';
  };
  let prev = '';
  let word = '';
  const regexOk = (): boolean => prev === '' || (prev === 'w' ? KW.test(word) : !')]}x'.includes(prev));
  const tpl = (start: number): number => {
    let i = start;
    while (i < n) {
      const c = src[i];
      if (c === '\\') {
        blank(i, i + 2);
        i += 2;
      } else if (c === '`') return i + 1;
      else if (c === '$' && src[i + 1] === '{') {
        prev = '';
        i = code(i + 2, true);
      } else {
        if (c !== '\n') out[i] = ' ';
        i++;
      }
    }
    return i;
  };
  const code = (start: number, untilBrace: boolean): number => {
    let i = start;
    let depth = 0;
    while (i < n) {
      const c = src[i]!;
      const d = src[i + 1];
      if (c === '/' && (d === '/' || d === '*')) {
        const e = d === '/' ? src.indexOf('\n', i) : src.indexOf('*/', i + 2);
        const end = e < 0 ? n : d === '/' ? e : e + 2;
        blank(i, end);
        i = end;
      } else if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < n && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
        blank(i + 1, j);
        i = j + 1;
        prev = 'x';
      } else if (c === '`') {
        i = tpl(i + 1);
        prev = 'x';
      } else if (c === '/' && regexOk()) {
        let j = i + 1;
        let cls = false;
        while (j < n && src[j] !== '\n' && (cls || src[j] !== '/')) {
          if (src[j] === '\\') j++;
          else if (src[j] === '[') cls = true;
          else if (src[j] === ']') cls = false;
          j++;
        }
        blank(i + 1, j);
        i = j + 1;
        while (i < n && /[a-z]/i.test(src[i]!)) i++;
        prev = 'x';
      } else if (WORD.test(c)) {
        let j = i;
        while (j < n && WORD.test(src[j]!)) j++;
        word = src.slice(i, j);
        prev = 'w';
        i = j;
      } else {
        if (c === '{') depth++;
        else if (c === '}') {
          if (depth === 0 && untilBrace) return i + 1;
          depth--;
        }
        if (!/\s/.test(c)) prev = c;
        i++;
      }
    }
    return i;
  };
  code(0, false);
  return out.join('');
}

/** open 자리 괄호의 짝 */
function match(t: string, open: number): number {
  const o = t[open];
  const c = o === '(' ? ')' : o === '{' ? '}' : ']';
  let depth = 0;
  for (let i = open; i < t.length; i++) {
    if (t[i] === o) depth++;
    else if (t[i] === c && --depth === 0) return i;
  }
  return t.length;
}

const GLOBAL_ROOTS = new Set(['globalThis', 'window', 'self', 'document', 'navigator', 'screen', 'location', 'history', 'Intl', 'console', 'Math', 'Date', 'performance', 'URL', 'crypto', 'localStorage', 'sessionStorage', 'JSON', 'Object', 'Reflect', 'Promise', 'process', 'HTMLElement', 'HTMLCanvasElement', 'Element', 'Node', 'Blob', 'Event', 'EventTarget', 'Array', 'Number', 'String']);
const G = '(?:globalThis|window|self|document|navigator|screen|location|Intl|[A-Z]\\w*\\s*\\.\\s*prototype)';
const CATS: Record<Cat, { set: RegExp; undo: RegExp; undoSet?: RegExp; inTest: boolean }> = {
  stubGlobal: { set: /\bvi\s*\.\s*stubGlobal\s*\(/g, undo: /\bvi\s*\.\s*unstubAllGlobals\s*\(/g, inTest: true },
  fakeTimers: { set: /\bvi\s*\.\s*useFakeTimers\s*\(/g, undo: /\bvi\s*\.\s*useRealTimers\s*\(/g, inTest: true },
  spyOn: { set: /\bvi\s*\.\s*spyOn\s*\(/g, undo: /\.\s*mockRestore\s*\(|\bvi\s*\.\s*restoreAllMocks\s*\(/g, inTest: true },
  storage: { set: /\b(?:localStorage|sessionStorage)\s*\.\s*setItem\s*\(/g, undo: /\b(?:localStorage|sessionStorage)\s*\.\s*(?:clear|removeItem)\s*\(/g, inTest: false },
  defineGlobal: {
    set: new RegExp(`\\bObject\\s*\\.\\s*defineProperty\\s*\\(\\s*(?:globalThis|window|self|document(?:\\s*\\.\\s*(?:documentElement|body))?|navigator|screen|location|Intl|[A-Z]\\w*\\s*\\.\\s*prototype)\\s*,`, 'g'),
    undo: new RegExp(`\\bReflect\\s*\\.\\s*deleteProperty\\s*\\(\\s*${G}|\\bdelete\\s+\\(?\\s*(?:globalThis|window|self|navigator|document)\\b`, 'g'),
    undoSet: /^\s*Object\s*\.\s*defineProperty\s*\(\s*[^,]+,\s*[^,]+,\s*[A-Za-z_$][\w$.]*\s*!?\s*(?:as\s+[\w.]+\s*)?\)/,
    inTest: false,
  },
  env: { set: /\bprocess\s*\.\s*env\s*(?:\.\s*\w+|\[[^\]]+\])\s*=(?!=)/g, undo: /\bdelete\s+process\s*\.\s*env\b/g, inTest: false },
};

interface Range {
  kind: string;
  name?: string;
  a: number;
  b: number;
}
interface Found {
  /** ① 짝이 없는 갈래 */
  unpaired: Cat[];
  /** ② 시험 안에서 걸고 되돌리지 않는 갈래 → 줄 */
  leaks: Map<Cat, number[]>;
  /** 바꾸는 갈래 */
  cats: Cat[];
}

function scan(file: string): Found {
  const src = readFileSync(join(ROOT, file), 'utf8');
  const t = mask(src);
  const dep = new Int32Array(t.length + 1);
  for (let i = 0, k = 0; i < t.length; i++) {
    dep[i] = k;
    const c = t[i];
    if (c === '{' || c === '(' || c === '[') k++;
    else if (c === '}' || c === ')' || c === ']') k--;
  }
  const lineOf = (p: number): number => src.slice(0, p).split('\n').length;
  const hooks: Range[] = [];
  for (const m of t.matchAll(/\b(describe|it|test|beforeAll|beforeEach|afterAll|afterEach|onTestFinished)\b((?:\s*\.\s*[A-Za-z]+)*)\s*\(/g)) {
    if (m.index > 0 && /[.\w$]/.test(t[m.index - 1]!)) continue;
    let open = m.index + m[0].length - 1;
    let close = match(t, open);
    const again = /each|skipIf|runIf|for/.test(m[2]!) ? /^\s*\(/.exec(t.slice(close + 1)) : null;
    if (again) {
      open = close + again[0].length;
      close = match(t, open);
    }
    hooks.push({ kind: m[1] === 'test' ? 'it' : m[1]!, a: open, b: close });
  }
  const steps = hooks.filter((r) => r.kind !== 'describe');
  const tests = hooks.filter((r) => r.kind === 'it' || r.kind === 'beforeEach');
  const helpers: Range[] = [];
  for (const m of t.matchAll(/\b(?:async\s+)?function\s*\*?\s*([A-Za-z_$][\w$]*)\s*[<(]/g)) {
    if (dep[m.index] !== 0) continue;
    const close = match(t, t.indexOf('(', m.index + m[0].length - 1));
    helpers.push({ kind: 'fn', name: m[1]!, a: m.index, b: match(t, t.indexOf('{', close)) });
  }
  for (const m of t.matchAll(/\bclass\s+([A-Za-z_$][\w$]*)[^{]*\{/g)) if (dep[m.index] === 0) helpers.push({ kind: 'fn', name: m[1]!, a: m.index, b: match(t, m.index + m[0].length - 1) });
  for (const m of t.matchAll(/\b(?:const|let)\s+([A-Za-z_$][\w$]*)\s*(?::[^=;]+)?=/g)) {
    if (dep[m.index] !== 0) continue;
    let end = m.index + m[0].length;
    while (end < t.length && !(t[end] === ';' && dep[end] === 0)) end++;
    if (/=>|\bfunction\b/.test(t.slice(m.index + m[0].length, end))) helpers.push({ kind: 'fn', name: m[1]!, a: m.index, b: end });
  }
  const finals: Range[] = [...t.matchAll(/\bfinally\s*\{/g)].map((m) => ({ kind: 'finally', a: m.index + m[0].length - 1, b: match(t, m.index + m[0].length - 1) }));
  const deferred: Range[] = [...t.matchAll(/\b([A-Za-z_$][\w$]*)\s*\.\s*(?:push|unshift)\s*\(\s*(?:async\s*)?\(\s*\)\s*=>/g)].map((m) => {
    const open = t.indexOf('(', m.index + m[1]!.length);
    return { kind: 'deferred', name: m[1]!, a: open, b: match(t, open) };
  });
  const inner = (p: number, list: readonly Range[]): Range | null => {
    let best: Range | null = null;
    for (const r of list) if (r.a < p && p < r.b && (!best || r.b - r.a < best.b - best.a)) best = r;
    return best;
  };
  const esc = (s: string): string => s.replace(/\$/g, '\\$');
  const callsOf = (f: Range): number[] =>
    [...t.matchAll(new RegExp(`(?<![\\w$.])${esc(f.name!)}\\s*\\(`, 'g'))].map((x) => x.index).filter((p) => p < f.a || p > f.b);
  /** 자리 p가 도는 때(it·beforeAll·beforeEach·afterEach·afterAll·onTestFinished·top·none) */
  const when = (p: number, seen = new Set<string>()): string[] => {
    const d = inner(p, deferred);
    if (d) {
      const flush = [...t.matchAll(new RegExp(`\\b${esc(d.name!)}\\s*\\.\\s*(?:splice|pop|shift|forEach|reverse)\\b|\\bof\\s+${esc(d.name!)}\\b`, 'g'))].flatMap((x) => when(x.index, seen));
      return flush.length ? flush : ['none'];
    }
    const h = inner(p, steps);
    if (h) return [h.kind];
    const f = inner(p, helpers);
    if (f && !seen.has(f.name!)) {
      seen.add(f.name!);
      const uses = [...t.matchAll(new RegExp(`(?<![\\w$.])${esc(f.name!)}\\s*[(<.]|\\bnew\\s+${esc(f.name!)}\\b|\\b${esc(f.name!)}\\b(?=\\s*[),])`, 'g'))]
        .map((x) => x.index)
        .filter((q) => q < f.a || q > f.b);
      const out = uses.flatMap((q) => when(q, seen));
      return out.length ? out : ['top'];
    }
    return ['top'];
  };
  const shared = new Set<string>();
  for (const m of t.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) if (dep[m.index] === 0) shared.add(m[1]!);
  for (const m of t.matchAll(/\bimport\s+\*\s+as\s+([A-Za-z_$][\w$]*)/g)) shared.add(m[1]!);
  for (const m of t.matchAll(/\bimport\s*\{([^}]*)\}/g))
    for (const x of m[1]!.split(',')) {
      const name = x.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, '');
      if (name) shared.add(name);
    }
  /** 전역·파일 공유 대상 spy인지(시험 안 지역 객체 spy는 그 시험과 함께 버려진다) */
  const sharedSpy = (p: number): boolean => {
    const m = /^\s*vi\s*\.\s*spyOn\s*\(\s*([A-Za-z_$][\w$]*)/.exec(t.slice(p));
    return !!m && (GLOBAL_ROOTS.has(m[1]!) || shared.has(m[1]!));
  };
  const found: Found = { unpaired: [], leaks: new Map(), cats: [] };
  for (const [cat, c] of Object.entries(CATS) as [Cat, (typeof CATS)[Cat]][]) {
    const sets: { p: number; w: string[] }[] = [];
    const undos: { p: number; w: string[] }[] = [];
    for (const m of t.matchAll(c.set)) {
      if (cat === 'spyOn' && !sharedSpy(m.index)) continue;
      const w = when(m.index);
      const isUndo = !!c.undoSet?.test(t.slice(m.index)) || !!inner(m.index, finals) || w.every((x) => x === 'afterEach' || x === 'afterAll' || x === 'onTestFinished');
      (isUndo ? undos : sets).push({ p: m.index, w });
    }
    for (const m of t.matchAll(c.undo)) undos.push({ p: m.index, w: when(m.index) });
    if (!sets.length) continue;
    found.cats.push(cat);
    if (!undos.length) found.unpaired.push(cat);
    if (!c.inTest || undos.some((u) => u.w.some((x) => x === 'afterEach' || x === 'beforeEach' || x === 'onTestFinished'))) continue;
    // 되돌림 자리 + 되돌림이 든 도우미를 부르는 자리(두 단계)
    let undoAt = undos.map((u) => u.p);
    for (let k = 0; k < 2; k++) undoAt = [...new Set([...undoAt, ...helpers.filter((f) => undoAt.some((p) => p > f.a && p < f.b)).flatMap(callsOf)])];
    const local = (p: number): boolean => {
      const own = inner(p, tests);
      if (own) return undoAt.some((q) => q > p && q < own.b);
      const f = inner(p, helpers);
      if (!f) return false;
      if (undoAt.some((q) => q > p && q < f.b)) return true;
      const calls = callsOf(f).filter((q) => inner(q, tests));
      return calls.length > 0 && calls.every((q) => undoAt.some((u) => u > q && u < inner(q, tests)!.b));
    };
    const leak = sets.filter((s) => s.w.some((x) => x === 'it' || x === 'beforeEach') && !local(s.p)).map((s) => lineOf(s.p));
    if (leak.length) found.leaks.set(cat, leak);
  }
  return found;
}

const RESULTS = new Map(FILES.map((f) => [f, scan(f)] as const));

describe('354차 (B) 시험 격리 — 바꾼 전역을 되돌리는 짝(정적)', () => {
  it('셈 틀 확인: 시험 파일 240개 넘게 읽고, 갈래마다 바꾸는 파일이 있다(stubGlobal 90·useFakeTimers 15·전역 spyOn 50·전역 defineProperty 40 넘게)', () => {
    const count = (cat: Cat): number => [...RESULTS.values()].filter((r) => r.cats.includes(cat)).length;
    expect(FILES.length).toBeGreaterThan(240);
    expect([count('stubGlobal') > 90, count('fakeTimers') > 15, count('spyOn') > 50, count('defineGlobal') > 40]).toEqual([true, true, true, true]);
  });

  it('① stubGlobal↔unstubAllGlobals·useFakeTimers↔useRealTimers·전역 spyOn↔mockRestore/restoreAllMocks·localStorage.setItem↔clear/removeItem·전역 defineProperty↔되돌림·process.env 대입↔delete — 짝이 없는 파일 0', () => {
    const bad = [...RESULTS].flatMap(([f, r]) => r.unpaired.map((c) => `${f}: ${c} 짝 없음`));
    expect(bad, `짝이 없는 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('② 시험 안에서 건 stubGlobal·useFakeTimers·전역 spyOn은 같은 시험 안이나 afterEach에서 되돌린다 — 아니면 표(ALLOW)에 까닭과 함께, 표에 낡은 줄 0', () => {
    const seen = new Set<string>();
    const bad: string[] = [];
    for (const [f, r] of RESULTS)
      for (const [cat, lines] of r.leaks) {
        const key = `${f}:${cat}`;
        seen.add(key);
        if (!ALLOW[key]) bad.push(`${key} 줄 ${lines.join('·')} — 시험 안에서 걸고 afterAll에만 되돌림(뒤 시험이 기댈 수 있음)`);
      }
    for (const key of Object.keys(ALLOW)) if (!seen.has(key)) bad.push(`${key} — 표에 있는데 더는 새지 않음(표에서 뺄 것)`);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});
