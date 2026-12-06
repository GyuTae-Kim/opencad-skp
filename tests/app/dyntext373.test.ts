/**
 * 373차(리드가 정함 — DWG 475~477차 꼴을 SKP에): 영어·독일어 화면에 한글이 남는 동적 글 셈.
 * 앱이 조각을 이어 만드는 한글 화면 글(템플릿 `…${}…`·mix 틀·`+` 잇기·배열 글자 `.join`)을 부르는 자리마다 갈래로 펼쳐(조건 식 두 쪽·`||`/`??` 두 쪽·
 * 지역·가져온 상수·같은 파일 함수의 돌려주는 식·표 원소(map/forEach/for-of 매개변수·객체 표 [k])·let 다시 넣기 — 자리 따라 이름을 푼다; 모르는 값은 「12」,
 * mix 틀 안이면 파일 글 자리) 사전 번역기(사이트 키트 translate — 번역층·uiText와 같은 함수)로 옮긴다. 셈 도구 .runtime/r373/dyncount.mjs와 같은 길.
 * 셈(373차): src/app·src/worker 65파일 · 자리 146 · 갈래 485 · 옮겨 본 글 968 — 고치기 전 한글 남음 11자리(갈래 en 55·de 55):
 *   진짜 둘 — 상태 막대 `읽기 ${formatMs(d.ms)}`(1초 넘으면 「Read 1.2초」 — 틀 「읽기 {0}」이 formatMs의 「초」·「분」을 그대로 잡음, 번역층은 uiParameters 없음)·
 *   같은 막대의 「단위 모름」(「Unit 모름」 — 단위를 모를 때), 셈 거짓 아홉 자리(아래 FALSE — 조건 짝·빈 갈래·이은 줄 안의 조각, 실제 글은 손으로 옮겨 en·de 한글 0).
 * 곁 셈(코어 src — 읽기만): 그림 저장 실패 알림(app.ts 「그림을 저장하지 못했습니다」 + errorParts)에 드는 코어 오류 글 셋의 크기 꼬리 「(1920×1080)」에
 *   틀 열쇠가 없어 영어·독일어 화면에 원문 한국어 그대로(60차 규칙 — 옮긴 글에 한글이 남으면 원문).
 * 고침(476차 꼴 — 코드 바꿈 0): 사전 넷에 열쇠 여섯 — 「읽기 {0}초」·「읽기 {0}분 {1}초」(틀은 고정 글자 긴 것부터 맞춰 「읽기 {0}」보다 먼저 잡힘)·「단위 모름」·
 *   「그림을 만들지 못했습니다({0}×{1})」·「그림 저장용 2D 캔버스를 만들지 못했습니다({0}×{1} — 기기 한도를 넘었을 수 있습니다)」·「그림 저장용 GPU 버퍼를 만들지 못했습니다({0}×{1})」.
 * 앞 차수 몫(셈 밖 — 그 차수 시험이 고정): 65차 해석기 경고 조합 113(filenames 65차)·59·60·62차 오류 글 조각(errorParts·warningParts 길).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { transformSync } from 'esbuild';
import { parseAst } from 'rollup/parseAst';
import { describe, expect, it } from 'vitest';
import { catalogs, translate } from '../../site/i18n.mjs';
import { formatMs } from '../../src/app/format';

const ROOT = resolve(__dirname, '../..');
const HANGUL = /[가-힣]/;
const LANGS = ['en', 'de'] as const;
const CODES = ['en', 'ja', 'zh-CN', 'de'] as const;

// ── 구문 나무(esbuild로 형을 지운 JS를 rollup parseAst로 — ESTree) ──
// 마디는 느슨한 형으로 둔다(ESTree 마디 갈래가 많아 셈 길만 본다)
type N = any;
type Part = string | { file: string } | { tr: Part[] };

const FILES = ['src/app', 'src/worker'].flatMap((d) => readdirSync(join(ROOT, d)).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`)).sort();
const code = new Map<string, string>();
const kids = (n: N): N[] => {
  const out: N[] = [];
  for (const k of Object.keys(n)) {
    if (k === 'parent' || k === '_f') continue;
    const v = n[k];
    if (Array.isArray(v)) for (const c of v) if (c && typeof c.type === 'string') out.push(c);
    if (v && !Array.isArray(v) && typeof v.type === 'string') out.push(v);
  }
  return out;
};
const asts = FILES.map((f) => {
  const js = transformSync(readFileSync(join(ROOT, f), 'utf8'), { loader: 'ts', charset: 'utf8' }).code;
  code.set(f, js);
  const ast = parseAst(js) as N;
  const link = (n: N, p: N): void => {
    n.parent = p;
    n._f = f;
    for (const c of kids(n)) link(c, n);
  };
  link(ast, null);
  return [f, ast] as const;
});
const text = (n: N): string => code.get(n._f)!.slice(n.start, n.end);
const isFn = (n: N): boolean => !!n && /^(ArrowFunctionExpression|FunctionExpression|FunctionDeclaration)$/.test(n.type);
const unwrap = (e: N): N => (e && e.type === 'ChainExpression' ? unwrap(e.expression) : e);
const memberName = (m: N): string | null => (m?.type === 'MemberExpression' && !m.computed && m.property.type === 'Identifier' ? m.property.name : null);

// 선언 표: 파일마다 메서드(this.이름), 맨 위 이름(가져온 이름 풀기), 가져오기
const methods = new Map<string, Map<string, N>>();
const globals = new Map<string, N[]>();
const imports = new Map<string, Map<string, string>>();
for (const [f, ast] of asts) {
  const m = new Map<string, N>();
  const im = new Map<string, string>();
  methods.set(f, m);
  imports.set(f, im);
  const top = (n: N): boolean => n.parent?.type === 'Program' || (n.parent?.type === 'ExportNamedDeclaration' && n.parent.parent?.type === 'Program');
  const visit = (n: N): void => {
    if (n.type === 'ImportDeclaration') for (const s of n.specifiers) if (s.type === 'ImportSpecifier') im.set(s.local.name, s.imported.name ?? s.imported.value);
    if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.init && top(n.parent)) globals.set(n.id.name, [...(globals.get(n.id.name) ?? []), n.init]);
    if (n.type === 'FunctionDeclaration' && n.id && top(n)) globals.set(n.id.name, [...(globals.get(n.id.name) ?? []), n]);
    if ((n.type === 'MethodDefinition' || n.type === 'PropertyDefinition') && n.key.type === 'Identifier' && n.value) m.set(n.key.name, n.value);
    for (const c of kids(n)) visit(c);
  };
  visit(ast);
}
const bindingHas = (b: N, sym: string): boolean => {
  if (!b) return false;
  if (b.type === 'Identifier') return b.name === sym;
  if (b.type === 'AssignmentPattern') return bindingHas(b.left, sym);
  if (b.type === 'ArrayPattern') return b.elements.some((e: N) => bindingHas(e, sym));
  if (b.type === 'ObjectPattern') return b.properties.some((p: N) => bindingHas(p.value ?? p.argument, sym));
  return false;
};
/** 자리 따라 이름 풀기: 감싼 블록을 거슬러 가장 가까운 선언(let이면 같은 블록의 다시 넣기도), 매개변수·for 변수·구조 분해면 null, 맨 위까지 없으면 가져온 이름 */
function scoped(id: N): N[] | null {
  const name = id.name;
  for (let n = id.parent; n; n = n.parent) {
    if (isFn(n) && n.params.some((p: N) => bindingHas(p, name))) return null;
    if ((n.type === 'ForOfStatement' || n.type === 'ForInStatement') && n.left.type === 'VariableDeclaration' && n.left.declarations.some((x: N) => bindingHas(x.id, name))) return null;
    if (n.type === 'ForStatement' && n.init?.type === 'VariableDeclaration' && n.init.declarations.some((x: N) => bindingHas(x.id, name))) return null;
    if (n.type === 'CatchClause' && n.param && bindingHas(n.param, name)) return null;
    const body: N[] | null = n.type === 'BlockStatement' || n.type === 'Program' || n.type === 'StaticBlock' ? n.body : n.type === 'SwitchCase' ? n.consequent : null;
    for (const st of body ?? []) {
      const d = st.type === 'ExportNamedDeclaration' ? st.declaration : st;
      if (d?.type === 'FunctionDeclaration' && d.id?.name === name) return [d];
      if (d?.type !== 'VariableDeclaration') continue;
      for (const x of d.declarations) {
        if (x.id.type !== 'Identifier') {
          if (bindingHas(x.id, name)) return [];
          continue;
        }
        if (x.id.name !== name) continue;
        const out: N[] = x.init ? [x.init] : [];
        if (d.kind === 'let') {
          const walk = (y: N): void => {
            if (y.type === 'AssignmentExpression' && y.operator === '=' && y.left.type === 'Identifier' && y.left.name === name) out.push(y.right);
            for (const c of kids(y)) walk(c);
          };
          walk(n);
        }
        return out;
      }
    }
  }
  const orig = imports.get(id._f)!.get(name);
  return orig ? (globals.get(orig) ?? []) : [];
}
function returnsOf(fn: N): N[] {
  if (fn.type === 'ArrowFunctionExpression' && fn.body.type !== 'BlockStatement') return [fn.body];
  const out: N[] = [];
  const walk = (n: N): void => {
    if (isFn(n) && n !== fn) return;
    if (n.type === 'ReturnStatement' && n.argument) out.push(n.argument);
    for (const c of kids(n)) walk(c);
  };
  walk(fn.body);
  return out;
}
/** 표 원소(배열 글자 표 · 걸러 낸 표 · Object.entries(객체 표)) */
function tableElements(e: N, depth: number): N[] | null {
  e = unwrap(e);
  if (!e || depth > 4) return null;
  if (e.type === 'ArrayExpression') return e.elements;
  if (e.type === 'Identifier') {
    for (const x of scoped(e) ?? []) {
      const t = tableElements(x, depth + 1);
      if (t) return t;
    }
  }
  if (e.type === 'CallExpression' && ['filter', 'slice'].includes(memberName(e.callee) ?? '')) return tableElements(e.callee.object, depth + 1);
  if (e.type === 'CallExpression' && memberName(e.callee) === 'entries' && text(e.callee.object) === 'Object') {
    let o = unwrap(e.arguments[0]);
    if (o?.type === 'Identifier') o = (scoped(o) ?? []).map(unwrap).find((x) => x.type === 'ObjectExpression');
    if (o?.type === 'ObjectExpression') return o.properties.filter((p: N) => p.type === 'Property').map((p: N) => ({ entry: p }));
  }
  return null;
}
/** 매개변수 이름 → 표 원소에서 그 자리 값 식(map·forEach 등의 첫 매개변수, for-of 변수) */
function paramValues(id: N, depth: number): N[] | null {
  const sym = id.name;
  const pick = (els: N[], b: N): N[] => {
    const out: N[] = [];
    for (const el of els) {
      if (!el) continue;
      if (el.entry) {
        if (b.type === 'ArrayPattern') b.elements.forEach((x: N, i: number) => bindingHas(x, sym) && out.push(i === 0 ? { key: el.entry.key } : el.entry.value));
        continue;
      }
      const v = unwrap(el);
      if (b.type === 'Identifier') out.push(v);
      else if (b.type === 'ArrayPattern' && v.type === 'ArrayExpression') b.elements.forEach((x: N, i: number) => x?.type === 'Identifier' && x.name === sym && v.elements[i] && out.push(v.elements[i]));
      else if (b.type === 'ObjectPattern' && v.type === 'ObjectExpression')
        for (const p of b.properties) {
          if (p.type !== 'Property' || !bindingHas(p.value, sym)) continue;
          const key = p.key.name ?? p.key.value;
          const q = v.properties.find((r: N) => r.type === 'Property' && (r.key.name ?? r.key.value) === key);
          if (q) out.push(q.value);
        }
    }
    return out;
  };
  for (let n = id.parent; n; n = n.parent) {
    if (n.type === 'ArrowFunctionExpression' || n.type === 'FunctionExpression') {
      const hit = n.params.find((p: N) => bindingHas(p, sym));
      if (!hit) continue;
      const call = n.parent;
      if (hit !== n.params[0] || call?.type !== 'CallExpression' || !['map', 'forEach', 'flatMap', 'filter', 'find', 'some'].includes(memberName(call.callee) ?? '')) return null;
      const els = tableElements(call.callee.object, depth);
      return els ? pick(els, hit) : null;
    }
    if (n.type === 'ForOfStatement' && n.left.type === 'VariableDeclaration' && bindingHas(n.left.declarations[0]?.id, sym)) {
      const els = tableElements(n.right, depth);
      return els ? pick(els, n.left.declarations[0].id) : null;
    }
  }
  return null;
}

/** 수·기호만 돌려주는 함수(그 밖 함수는 돌려주는 식을 따라가 푼다 — formatMs의 「초」처럼 한국어 조각을 돌려주는 것을 놓치지 않게) */
const NUM_CALLS = /^(fmtCount|fmtNum|fmtPt|String|Number|Math\.\w+|precisionOf|decimalText|approxMark|.+\.toLocaleString|.+\.toFixed|.+\.padStart|.+\.length)$/;
const FILE_CALLS = /^(fileText|nameText|F|namePath|isolateText|uiName)$/;
const CAP = 96;
const uniq = (list: Part[][]): Part[][] => {
  const seen = new Set<string>();
  const out: Part[][] = [];
  for (const v of list) {
    const k = JSON.stringify(v);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(v);
    if (out.length >= CAP) break;
  }
  return out;
};
const cat = (a: Part[][], b: Part[][]): Part[][] => uniq(a.flatMap((x) => b.map((y) => [...x, ...y])));
interface Ctx {
  mix: boolean;
  stack: Set<string>;
}
const unk = (ctx: Ctx): Part => (ctx.mix ? { file: 'X' } : '12');

/** 값 갈래: 조각 목록(앱 글 · 파일 글 자리 · 미리 옮긴 글)의 목록 */
function vals(e0: N, ctx: Ctx, depth = 0): Part[][] {
  const e = unwrap(e0);
  if (!e) return [[]];
  if (!e.type && e.key) return [[e.key.name ?? String(e.key.value)]];
  if (depth > 7) return [[unk(ctx)]];
  const all = (xs: N[]): Part[][] => uniq(xs.flatMap((x) => vals(x, ctx, depth + 1)));
  switch (e.type) {
    case 'Literal':
      return [[e.value === null ? '' : String(e.value)]];
    case 'TemplateLiteral': {
      let acc: Part[][] = [[e.quasis[0].value.cooked ?? '']];
      e.expressions.forEach((x: N, i: number) => {
        acc = cat(cat(acc, vals(x, ctx, depth + 1)), [[e.quasis[i + 1].value.cooked ?? '']]);
      });
      return acc;
    }
    case 'TaggedTemplateExpression':
      if (text(e.tag) === 'mix') return mixVals(e, ctx, depth);
      return [[unk(ctx)]];
    case 'ConditionalExpression':
      return all([e.consequent, e.alternate]);
    case 'BinaryExpression':
      return e.operator === '+' ? cat(vals(e.left, ctx, depth + 1), vals(e.right, ctx, depth + 1)) : [['12']];
    case 'LogicalExpression':
      return e.operator === '&&' ? uniq([[''], ...vals(e.right, ctx, depth + 1)]) : all([e.left, e.right]);
    case 'CallExpression': {
      const callee = text(e.callee);
      if (callee === 'uiText' || callee === 'translate') return vals(e.arguments[0], ctx, depth + 1).map((v) => [{ tr: v }]);
      if (FILE_CALLS.test(callee)) return [[{ file: 'NAME' }]];
      if (callee === 'icon') return [['']];
      if (NUM_CALLS.test(callee)) return [['12']];
      const mn = memberName(e.callee);
      if (mn === 'join') {
        const els = tableElements(e.callee.object, 0);
        const sep: Part[] = e.arguments[0] ? (vals(e.arguments[0], ctx, depth + 1)[0] ?? [',']) : [','];
        if (els) {
          let acc: Part[][] = [[]];
          els.forEach((x, i) => {
            acc = cat(acc, i ? cat([sep], vals(x, ctx, depth + 1)) : vals(x, ctx, depth + 1));
          });
          return acc;
        }
      }
      if (mn === 'toUpperCase' || mn === 'toLowerCase' || mn === 'trim') return vals(e.callee.object, ctx, depth + 1);
      const name = e.callee.type === 'Identifier' ? e.callee.name : e.callee.type === 'MemberExpression' && e.callee.object.type === 'ThisExpression' && mn ? `this.${mn}` : null;
      if (name && !ctx.stack.has(name)) {
        const decls = e.callee.type === 'Identifier' ? (scoped(e.callee) ?? []) : [methods.get(e._f)!.get(mn!)].filter(Boolean);
        const rets = decls.map(unwrap).filter(isFn).flatMap(returnsOf);
        if (rets.length) {
          ctx.stack.add(name);
          const out = all(rets);
          ctx.stack.delete(name);
          return out;
        }
      }
      return [[unk(ctx)]];
    }
    case 'Identifier': {
      const p = paramValues(e, depth);
      if (p?.length) return all(p);
      const d = (scoped(e) ?? []).map(unwrap).filter((x) => !isFn(x));
      if (d.length && !ctx.stack.has(e.name)) {
        ctx.stack.add(e.name);
        const out = all(d);
        ctx.stack.delete(e.name);
        return out;
      }
      return [[unk(ctx)]];
    }
    case 'MemberExpression': {
      const obj = unwrap(e.object);
      if (e.computed) {
        for (const d of obj.type === 'Identifier' ? (scoped(obj) ?? []).map(unwrap) : [obj]) {
          if (d?.type === 'ObjectExpression') return all(d.properties.filter((p: N) => p.type === 'Property').map((p: N) => p.value));
          if (d?.type === 'ArrayExpression') return all(d.elements);
        }
        return [[unk(ctx)]];
      }
      if (obj.type === 'Identifier') {
        const rows = (paramValues(obj, depth) ?? []).map(unwrap).filter((x) => x?.type === 'ObjectExpression');
        const props = rows.flatMap((x) => x.properties.filter((r: N) => r.type === 'Property' && (r.key.name ?? r.key.value) === e.property.name).map((r: N) => r.value));
        if (props.length) return all(props);
      }
      return [[unk(ctx)]];
    }
  }
  return [[unk(ctx)]];
}
function mixVals(e: N, ctx: Ctx, depth: number): Part[][] {
  const q = e.quasi;
  const inner: Ctx = { ...ctx, mix: true };
  let acc: Part[][] = [[q.quasis[0].value.cooked ?? '']];
  q.expressions.forEach((x0: N, i: number) => {
    const x = unwrap(x0);
    const callee = x.type === 'CallExpression' ? text(x.callee) : '';
    const v: Part[][] = FILE_CALLS.test(callee) ? [[{ file: 'NAME' }]] : NUM_CALLS.test(callee) ? [['12']] : vals(x, inner, depth + 1);
    acc = cat(cat(acc, v), [[q.quasis[i + 1].value.cooked ?? '']]);
  });
  return acc;
}
/** 조각 → 그 언어 화면 글(파일 글 자리는 slotText 꼴 — 번역기가 보지 않는 사용 영역 글자, tr 조각은 미리 옮긴 글) */
function render(parts: Part[], lang: string): string {
  let slot = 0;
  const s = parts.map((p) => (typeof p === 'string' ? p : 'file' in p ? String.fromCharCode(0xe000 + slot++) : render(p.tr, lang))).join('');
  return translate(s, lang);
}
const plain = (parts: Part[]): string => parts.map((p) => (typeof p === 'string' ? p : 'file' in p ? `⟨${p.file}⟩` : plain(p.tr))).join('');

function sinkOf(n: N): string {
  for (let p = n.parent, last = n; p; last = p, p = p.parent) {
    if (p.type === 'Property') return `prop:${p.key.name ?? p.key.value}`;
    if (p.type === 'AssignmentExpression' && p.right === last) return `set:${text(p.left).split('.').pop()}`;
    if (['ArrayExpression', 'ConditionalExpression', 'SpreadElement', 'LogicalExpression', 'BinaryExpression', 'TemplateLiteral'].includes(p.type)) continue;
    return p.type;
  }
  return '?';
}
function isCandidate(n: N): boolean {
  if (n.type === 'TemplateLiteral') return n.expressions.length > 0 && n.parent?.type !== 'TaggedTemplateExpression';
  if (n.type === 'TaggedTemplateExpression') return text(n.tag) === 'mix';
  if (n.type === 'BinaryExpression' && n.operator === '+' && !(n.parent?.type === 'BinaryExpression' && n.parent.operator === '+')) {
    const leaves: N[] = [];
    const flat = (x: N): void => {
      if (x.type === 'BinaryExpression' && x.operator === '+') {
        flat(x.left);
        flat(x.right);
      } else leaves.push(x);
    };
    flat(n);
    return leaves.some((x) => (x.type === 'Literal' && typeof x.value === 'string') || x.type === 'TemplateLiteral');
  }
  if (n.type === 'CallExpression' && memberName(n.callee) === 'join') {
    let o = unwrap(n.callee.object);
    if (o.type === 'CallExpression' && memberName(o.callee) === 'filter') o = unwrap(o.callee.object);
    return o.type === 'ArrayExpression';
  }
  return false;
}

interface Bad {
  file: string;
  lang: string;
  src: string;
  out: string;
}
const count = { sites: 0, variants: 0, checked: 0 };
const bad: Bad[] = [];
for (const [f, ast] of asts) {
  const walk = (n: N, inside: boolean): void => {
    const cand = !inside && isCandidate(n);
    if (cand && HANGUL.test(text(n))) {
      const variants = vals(n, { mix: n.type === 'TaggedTemplateExpression', stack: new Set() });
      const html = /^(prop:html|set:innerHTML)$/.test(sinkOf(n));
      if (variants.some((v) => HANGUL.test(plain(v)))) count.sites++;
      count.variants += variants.length;
      for (const lang of LANGS)
        for (const v of variants) {
          if (!HANGUL.test(plain(v))) continue;
          // html 속성·innerHTML은 태그 사이 글 조각마다(화면 마디마다 따로 옮겨진다)
          const pieces: Part[][] = html ? plain(v.filter((p) => typeof p === 'string')).split(/<[^>]*>/).filter((x) => HANGUL.test(x)).map((x) => [x]) : [v];
          for (const pc of pieces) {
            count.checked++;
            const out = render(pc, lang);
            if (HANGUL.test(out)) bad.push({ file: f, lang, src: plain(pc), out });
          }
        }
    }
    for (const c of kids(n)) walk(c, inside || cand);
  };
  walk(ast, false);
}

/**
 * 셈 거짓(373차 손 확인 — 실제로 화면에 오는 글은 trcheck로 옮겨 en·de 한글 0): [파일, 갈래 원문 꼴, 까닭].
 * 셈 길은 조건 짝(같은 조건으로 함께 갈리는 두 자리)을 모르고 모든 짝을 펼친다 — DWG 475차 셈도 같은 거짓을 손으로 걸렀다
 */
const FALSE: [file: string, src: RegExp, why: string][] = [
  ['src/app/app.ts', /^(밝은|어두운) 테마\(지금 (어두움|밝음)\)$/, '테마 메뉴 — 「(지금 …)」은 시스템 따르기 항목에만(「시스템 설정 따르기(지금 어두움)」 en·de 한글 0)'],
  ['src/app/app.ts', /^앱 설정 · 테마: 12\(지금 (어두움|밝음)\) — 눌러서 바꾸기$/, '테마 단추 title — 모르는 자리 12는 표 찾기(THEME_CHOICES.find().label), 실제 이름을 넣으면 en·de 한글 0'],
  ['src/app/app.ts', /^단위 (in|12) · 좌표 (mm|in|12)$/, '상태 막대 조각 — 「  |  」·「 · 」로 이은 한 줄로만 옮겨 그 안에서 「단위 …」·「좌표 …」가 따로 옮겨짐(uilang214 상태 막대 시험)'],
  ['src/app/doc.ts', /^(in|12) · 좌표 $/, 'unitSummary — 좌표 단위가 빈 글이면 이 갈래로 오지 않음'],
  ['src/app/doc.ts', /^모서리 · 길이 $/, '고른 것 설명 — formatLength의 빈 글은 유한하지 않은 수일 때뿐(길이는 늘 유한)'],
  ['src/app/doc.ts', /^거리 $/, '측정 결과 글 — 같은 빈 갈래'],
  ['src/app/entity.ts', /^(입체 그룹|입체 컴포넌트|그룹|그림|형상|면|모서리|문자|치수|단면|모형|여러 종류|고른 것) 12개$/, '고른 것 제목 — 수가 2 이상은 정의 고르기(「컴포넌트 N개」 — en·de 한글 0)뿐'],
  ['src/app/units.ts', /^(인치|피트|야드|mm|cm|m) · (건축\(피트·인치·분수\)|공학\(소수 피트\)|분수 인치) · 소수 12자리$/, 'unitsLabel — 이 갈래는 십진 형식만(「인치 · 십진 · 소수 2자리」 en·de 한글 0)'],
  ['src/app/units.ts', /^(십진|건축\(피트·인치·분수\)|분수 인치) · 소수 12자리$/, 'unitsLabel — 이 갈래는 공학 형식만(「공학(소수 피트) · 소수 2자리」 en·de 한글 0)'],
  ['src/worker/notice.ts', /^아직 읽지 못하는 판입니다: SketchUp (2012|12) \(알 수 없음\)$/, '옛 판 알림 제목 — 판 번호가 있으면 「알 수 없음」이 아님(없을 때 「SketchUp (알 수 없음)」은 214차 열쇠)'],
];

describe('373차: 영어·독일어 화면에 한글이 남는 동적 글', () => {
  it('셈이 돌고(파일·자리·갈래), 영어·독일어에 한글이 남는 갈래는 셈 거짓 표뿐 — 표 줄마다 한 번 이상 걸린다(낡은 줄 0)', () => {
    expect(FILES.length).toBeGreaterThan(60);
    expect(count.sites).toBeGreaterThan(120);
    expect(count.checked).toBeGreaterThan(800);
    const left = bad.filter((b) => !FALSE.some(([f, re]) => f === b.file && re.test(b.src)));
    expect(left.map((b) => `${b.file} ${b.lang}: ${b.src} → ${b.out}`)).toEqual([]);
    expect(FALSE.filter(([f, re]) => !bad.some((b) => b.file === f && re.test(b.src))).map(([f, re]) => `${f} ${re}`)).toEqual([]);
  });

  it('상태 막대 읽은 시간·단위: formatMs 꼴(1초 밑 ms·초·분 초)과 「단위 모름」을 이은 한 줄(「  |  」·「 · 」)로 옮기면 네 언어 한글 0', () => {
    const app = readFileSync(join(ROOT, 'src/app/app.ts'), 'utf8');
    // 상태 막대 조각(app.ts refreshStatus) — 이 꼴이 바뀌면 이 시험도 함께 본다
    for (const piece of ['`단위 ${unitSummary(info, d.scene.units)}`', '`읽기 ${formatMs(d.ms)}`', "e.stMain.textContent = parts.join('  |  ');", "e.stMain.title = parts.join(' · ');"]) expect(app).toContain(piece);
    const left: string[] = [];
    for (const ms of [12, 999, 1000, 1234, 9_999, 59_940, 60_000, 65_432, 3_599_000])
      for (const unit of ['cm · 좌표 mm', 'in', '모름']) {
        const parts = ['SketchUp 2026 · 26.1.194', `단위 ${unit}`, '113 KB', '면 117 · 모서리 267', `읽기 ${formatMs(ms)}`];
        for (const line of [parts.join('  |  '), parts.join(' · ')]) for (const l of CODES) if (HANGUL.test(translate(line, l))) left.push(`${l}: ${translate(line, l)}`);
      }
    expect(left).toEqual([]);
  });

  it('그림 저장 실패 알림에 드는 코어 오류 글(크기 꼬리) — 코어 src 글 그대로 앱 글 조각 길(errorParts — 틀 자리도 옮김)로 네 언어 한글 0', () => {
    const viewer = readFileSync(join(ROOT, 'node_modules/opencad-viewer3d/src/viewer.ts'), 'utf8');
    const found = [...viewer.matchAll(/new Error\(`(그림[^`]*×[^`]*)`\)/g)].map((m) => m[1]!.replace(/\$\{[^}]*\}/g, (_, i: number) => (i < m[1]!.indexOf('×') ? '1920' : '1080')));
    // 셋: 화면 밖 그림 toBlob 실패 · 그림 저장용 2D 캔버스 · GPU 버퍼(코어가 더하면 여기서 함께 본다)
    expect(found).toHaveLength(3);
    const left = found.flatMap((t) => CODES.filter((l) => HANGUL.test(translate(t, l, true))).map((l) => `${l}: ${translate(t, l, true)}`));
    expect(left).toEqual([]);
    for (const l of CODES) expect(catalogs[l]!['그림을 만들지 못했습니다'], l).toBeTruthy();
  });
});
