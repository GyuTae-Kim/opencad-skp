/**
 * 374차(리드가 정함 — 373차 셈의 다음 몫): 같은 셈을 일본어·중국어 화면과 틀 밖 자리로.
 * (가) 373차 셈(dyntext373 — 영어·독일어)을 일본어·중국어까지: 앱이 조각을 이어 만드는 한글 화면 글을 부르는 자리마다 갈래로 펼쳐 네 언어로 옮긴다.
 *   셈(374차): src/app·src/worker 65파일 · 자리 146 · 갈래 485 · 옮겨 본 글 1936 — 한글 남는 자리 10(네 언어 모두 같은 열 자리, 갈래 언어마다 52).
 *   열 자리 모두 373차 셈 거짓(조건 짝·빈 갈래·이은 줄 안 조각) — 일본어·중국어에서만 남는 자리 0. 셈 거짓 자리의 실제 글 29개는 네 언어 한글 0(②).
 * (나) 틀 밖 자리: 한국어 단위를 돌려주는 함수(돌려주는 갈래에 「수 + 단위·셈 낱말」 — formatMs의 「12초」 꼴) 12개를 부르는 자리 16의 값이 가는 곳을
 *   tr(번역층·앱이 통째로 옮김 — 글 마디·title·aria-label…·uiText·mixText) · raw(번역층 밖 — data·aria-valuetext·value·download·dataset·지킴 속성·
 *   클립보드·공유·캔버스 글·Blob·File) · ret(돌려줌) · var · other로 가르고(③), 번역층 밖 자리 187을 거꾸로(자리 → 값) 훑어 날 한글을 센다(④).
 *   374차: 번역층 밖으로 가는 단위 함수 값 0 · 번역층 밖 자리의 날 한글 0. 손으로 본 자리(other·var·따라가지 않은 ret)는 REVIEWED 표.
 * 어김 0 — 사전·코드 바꿈 0. 이 시험은 셈 결과를 고정하는 가드: 새 단위 함수 값이 번역층 밖으로 가거나, 셈 거짓 밖 한글이 남거나, 손으로 보지 않은 자리가 생기면 실패.
 * ⑤ 되보기: 단위 함수 값·단위 틀을 번역층 밖 자리에 넣은 가짜 파일을 두 셈이 모두 잡는다. 셈 도구 .runtime/r374/dyncount.mjs와 같은 길(형 지우기만 esbuild).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { transformSync } from 'esbuild';
import { parseAst } from 'rollup/parseAst';
import { describe, expect, it } from 'vitest';
import { translate } from '../../site/i18n.mjs';

const ROOT = resolve(__dirname, '../..');
const HANGUL = /[가-힣]/;
const CODES = ['en', 'de', 'ja', 'zh-CN'] as const;

// 마디는 느슨한 형으로 둔다(ESTree 마디 갈래가 많아 셈 길만 본다)
type N = any;
type Part = string | { file: string } | { tr: Part[] };
interface Bad {
  file: string;
  lang: string;
  src: string;
  out: string;
}
interface Sink {
  kind: string;
  where: string;
  fn?: N;
}
interface CallRow {
  fn: string;
  file: string;
  inTemplate: boolean;
  sinks: { kind: string; where: string; followed: boolean; bad: Bad[] }[];
}
interface RawRow {
  file: string;
  where: string;
  leak: string[];
}

/** 수·기호만 돌려주는 함수(그 밖 함수는 돌려주는 식을 따라가 푼다) */
const NUM_CALLS = /^(fmtCount|fmtNum|fmtPt|String|Number|Math\.\w+|precisionOf|decimalText|approxMark|.+\.toLocaleString|.+\.toFixed|.+\.padStart|.+\.length)$/;
const FILE_CALLS = /^(fileText|nameText|F|namePath|isolateText|uiName)$/;
const TR_CALLS = /^(uiText|translate)$/;
/** (나)만: 섞은 글을 앱이 옮기는 함수(i18n.ts — 그 값은 이미 화면 언어) */
const TRX_CALLS = /^(mixText|statusTitle|frameNodes|mixNodes)$/;
/** 번역층이 옮기는 속성(i18n.ts attrs) */
const TR_ATTR = new Set(['title', 'aria-label', 'aria-description', 'placeholder', 'alt']);
const RAW_SET = /^(value|download|ariaValueText|ariaRoleDescription|ariaPlaceholder|ariaKeyShortcuts)$/;
const TR_SET = /^(textContent|title|ariaLabel|ariaDescription|placeholder|alt|nodeValue|innerText|innerHTML)$/;
const PASS = new Set(['ArrayExpression', 'ConditionalExpression', 'SpreadElement', 'LogicalExpression', 'BinaryExpression', 'TemplateLiteral', 'TaggedTemplateExpression', 'ChainExpression']);
/** 수(「12」) 또는 모르는 값(「⁇」) 바로 뒤 한국어 단위·셈 낱말 — 이름 뒤 한글(「12 보이기」)은 모르는 값 표시로 가른다 */
const UNIT = /(?:12|⁇) ?(?:초|분|시간|개|자리|도|장|쪽|줄|번|배|층|일|곳|가지|점|겹|단계|글자|칸|면|명|건|회|대|쌍|군데|묶음)(?![가-힣])/;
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
const plain = (parts: Part[]): string => parts.map((p) => (typeof p === 'string' ? p : 'file' in p ? `⟨${p.file}⟩` : plain(p.tr))).join('');
/** 조각 → 그 언어 화면 글(파일 글 자리는 slotText 꼴 — 번역기가 보지 않는 사용 영역 글자, tr 조각은 미리 옮긴 글) */
function render(parts: Part[], lang: string, ui = false): string {
  let slot = 0;
  const s = parts.map((p) => (typeof p === 'string' ? p : 'file' in p ? String.fromCharCode(0xe000 + slot++) : render(p.tr, lang))).join('');
  return translate(s, lang, ui);
}
const rawHangul = (parts: Part[]): boolean => parts.some((p) => typeof p === 'string' && HANGUL.test(p));
const htmlChunks = (v: Part[]): Part[][] => plain(v.filter((p) => typeof p === 'string')).split(/<[^>]*>/).filter((x) => HANGUL.test(x)).map((x) => [x]);
const isFn = (n: N): boolean => !!n && /^(ArrowFunctionExpression|FunctionExpression|FunctionDeclaration)$/.test(n.type);
const unwrap = (e: N): N => (e && e.type === 'ChainExpression' ? unwrap(e.expression) : e);
const memberName = (m: N): string | null => (m?.type === 'MemberExpression' && !m.computed && m.property.type === 'Identifier' ? m.property.name : null);
const bindingHas = (b: N, sym: string): boolean => {
  if (!b) return false;
  if (b.type === 'Identifier') return b.name === sym;
  if (b.type === 'AssignmentPattern') return bindingHas(b.left, sym);
  if (b.type === 'ArrayPattern') return b.elements.some((e: N) => bindingHas(e, sym));
  if (b.type === 'ObjectPattern') return b.properties.some((p: N) => bindingHas(p.value ?? p.argument, sym));
  return false;
};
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
const returnsOf = (fn: N): N[] => {
  if (fn.type === 'ArrowFunctionExpression' && fn.body.type !== 'BlockStatement') return [fn.body];
  const out: N[] = [];
  const walk = (n: N): void => {
    if (isFn(n) && n !== fn) return;
    if (n.type === 'ReturnStatement' && n.argument) out.push(n.argument);
    for (const c of kids(n)) walk(c);
  };
  walk(fn.body);
  return out;
};

/** 파일 [이름, TS 글] 묶음을 셈한다 — (가) 조각 잇기 자리 × 네 언어, (나) 단위 함수·부르는 자리·번역층 밖 자리 */
function analyze(srcs: (readonly [string, string])[]) {
  const code = new Map<string, string>();
  const asts = srcs.map(([f, ts]) => {
    const js = transformSync(ts, { loader: 'ts', charset: 'utf8' }).code;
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

  // 선언 표: 파일마다 메서드(this.이름), 맨 위 이름(가져온 이름 풀기), 가져오기, 이름 있는 함수(단위 함수 찾기)
  const methods = new Map<string, Map<string, N>>();
  const globals = new Map<string, N[]>();
  const imports = new Map<string, Map<string, string>>();
  const fnDecls: { name: string; node: N }[] = [];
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
      if (n.type === 'FunctionDeclaration' && n.id) fnDecls.push({ name: n.id.name, node: n });
      if (n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && isFn(unwrap(n.init))) fnDecls.push({ name: n.id.name, node: unwrap(n.init) });
      if ((n.type === 'MethodDefinition' || n.type === 'PropertyDefinition') && n.key.type === 'Identifier' && isFn(n.value)) fnDecls.push({ name: `this.${n.key.name}`, node: n.value });
      for (const c of kids(n)) visit(c);
    };
    visit(ast);
  }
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

  interface Ctx {
    mix: boolean;
    stack: Set<string>;
    trx: boolean;
    unk: string;
  }
  const unk = (ctx: Ctx): Part => (ctx.mix ? { file: 'X' } : ctx.unk);
  const ctxOf = (mix: boolean, trx: boolean, unkText = '12'): Ctx => ({ mix, stack: new Set(), trx, unk: unkText });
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
        if (TR_CALLS.test(callee) || (ctx.trx && TRX_CALLS.test(callee))) return vals(e.arguments[0], ctx, depth + 1).map((v) => [{ tr: v }]);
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

  // ── (가) 조각 잇기 자리 × 네 언어 ──
  const count = { sites: 0, variants: 0, checked: 0 };
  const bad: Bad[] = [];
  for (const [f, ast] of asts) {
    const walk = (n: N, inside: boolean): void => {
      const cand = !inside && isCandidate(n);
      if (cand && HANGUL.test(text(n))) {
        const variants = vals(n, ctxOf(n.type === 'TaggedTemplateExpression', false));
        const html = /^(prop:html|set:innerHTML)$/.test(sinkOf(n));
        if (variants.some((v) => HANGUL.test(plain(v)))) count.sites++;
        count.variants += variants.length;
        for (const lang of CODES)
          for (const v of variants) {
            if (!HANGUL.test(plain(v))) continue;
            for (const pc of html ? htmlChunks(v) : [v]) {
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

  // ── (나) 틀 밖 자리 ──
  const fnName = (q: N): string => {
    while (q && !['FunctionDeclaration', 'VariableDeclarator', 'MethodDefinition', 'Property', 'PropertyDefinition'].includes(q.type)) q = q.parent;
    return q ? text(q.id ?? q.key) : '?';
  };
  const enclosingFn = (n: N): N => {
    for (let q = n; q; q = q.parent) if (isFn(q)) return q;
    return null;
  };
  /** 지킴(data-i18n-keep — 앱이 옮겨 넣는 속성): 같은 속성 꾸러미의 data-i18n-keep, 또는 keep(h(…), '이름') */
  function keptIn(prop: N, key: string): boolean {
    const obj = prop.parent;
    if (obj?.type !== 'ObjectExpression') return false;
    const k = obj.properties.find((q: N) => q.type === 'Property' && (q.key.name ?? q.key.value) === 'data-i18n-keep');
    if (k && unwrap(k.value).type === 'Literal' && String(unwrap(k.value).value).split(' ').includes(key)) return true;
    const call = obj.parent;
    const outer = call?.parent;
    if (call?.type === 'CallExpression' && outer?.type === 'CallExpression' && text(outer.callee) === 'keep' && outer.arguments[0] === call) {
      const a = outer.arguments[1];
      return (a ? (a.type === 'Literal' ? String(a.value) : '?') : 'title').split(' ').includes(key);
    }
    return false;
  }
  /** 값이 가는 곳(셈 도구 sinkInfo와 같은 꼴) */
  function sinkInfo(n: N, depth = 0): Sink[] {
    let p = n.parent;
    let last = n;
    while (p && PASS.has(p.type)) {
      last = p;
      p = p.parent;
    }
    if (!p) return [{ kind: 'other', where: '?' }];
    if (p.type === 'Property' && p.value === last) {
      const key = String(p.key.name ?? p.key.value);
      if (TR_ATTR.has(key) || key === 'html') return [{ kind: keptIn(p, key) ? 'raw' : 'tr', where: `prop:${key}` }];
      if (/^(data-|aria-)/.test(key) || key === 'download') return [{ kind: 'raw', where: `prop:${key}` }];
      return [{ kind: 'other', where: `prop:${key}` }];
    }
    if (p.type === 'AssignmentExpression' && p.right === last) {
      const left = text(p.left);
      const prop = left.split('.').pop()!;
      if (/\.dataset\./.test(left) || RAW_SET.test(prop)) return [{ kind: 'raw', where: `set:${prop}` }];
      if (TR_SET.test(prop) || left === 'document.title') return [{ kind: 'tr', where: `set:${prop}` }];
      if (p.left.type === 'Identifier' && depth < 3) return follow(p.left.name, p, depth) ?? [{ kind: 'var', where: `set:${left}` }];
      return [{ kind: 'other', where: `set:${left}` }];
    }
    if (p.type === 'CallExpression' || p.type === 'NewExpression') {
      if (p.callee === last) return [{ kind: 'other', where: 'callee' }];
      const callee = text(p.callee).replace(/^this\./, '').replace(/\s+/g, '');
      const mn = memberName(p.callee) ?? callee;
      if (mn === 'setAttribute') {
        const a = unwrap(p.arguments[0]);
        const name = a?.type === 'Literal' ? String(a.value) : '?';
        return [{ kind: TR_ATTR.has(name) ? 'tr' : name === '?' ? 'other' : 'raw', where: `attr:${name}` }];
      }
      if (TR_CALLS.test(mn) || TRX_CALLS.test(mn)) return [{ kind: 'tr', where: `call:${mn}` }];
      if (/^(copyText|writeText|fillText|strokeText|share)$/.test(mn) || /^console\./.test(callee) || (p.type === 'NewExpression' && /^(Blob|File)$/.test(callee))) return [{ kind: 'raw', where: `call:${callee}` }];
      if (p.type === 'NewExpression' && /Error$/.test(callee)) return [{ kind: 'err', where: `new:${callee}` }];
      if (/^(append|prepend|replaceChildren|before|after|replaceWith|createTextNode|putLive)$/.test(mn) || (callee === 'h' && p.arguments.indexOf(last) >= 2)) return [{ kind: 'tr', where: `call:${mn}` }];
      return [{ kind: 'other', where: `call:${callee.slice(0, 40)}#${p.arguments.indexOf(last)}` }];
    }
    if (p.type === 'ReturnStatement' || (p.type === 'ArrowFunctionExpression' && p.body === last)) return [{ kind: 'ret', where: `return:${fnName(p)}`, fn: enclosingFn(p) }];
    if (p.type === 'VariableDeclarator' && p.id.type === 'Identifier') return (depth < 3 && follow(p.id.name, p, depth)) || [{ kind: 'var', where: `var:${p.id.name}` }];
    return [{ kind: 'other', where: p.type }];
  }
  /** 변수를 따라 그 이름을 읽는 자리(선언을 품은 블록 안 — 선언 뒤)의 가는 곳 */
  function follow(name: string, decl: N, depth: number): Sink[] | null {
    let scope = decl.parent;
    while (scope && !['BlockStatement', 'Program', 'StaticBlock'].includes(scope.type)) scope = scope.parent;
    if (!scope) return null;
    const out: Sink[] = [];
    const walk = (x: N): void => {
      const pa = x.parent;
      const ref =
        x.type === 'Identifier' &&
        x.name === name &&
        x !== decl.id &&
        x.start > decl.start &&
        !(pa?.type === 'MemberExpression' && pa.property === x && !pa.computed) &&
        !(pa?.type === 'Property' && pa.key === x && !pa.shorthand) &&
        !(pa?.type === 'AssignmentExpression' && pa.left === x);
      if (ref) out.push(...sinkInfo(x, depth + 1).map((s) => ({ ...s, where: `${name}→${s.where}` })));
      for (const c of kids(x)) walk(c);
    };
    walk(scope);
    return out.length ? out : null;
  }
  /** 갈래를 그 자리 꼴로 판정 — tr: 통째로 옮겨 한글이 남는가(html은 태그 사이 조각마다), err: 앱 글 조각 길(ui), raw: 옮기지 않으니 날 한글이 있는가 */
  function judge(file: string, variants: Part[][], kind: string, where: string): Bad[] {
    const out: Bad[] = [];
    for (const lang of CODES)
      for (const v of variants) {
        if (!HANGUL.test(plain(v))) continue;
        if (kind === 'raw') {
          if (rawHangul(v)) out.push({ file, lang, src: plain(v), out: plain(v) });
          continue;
        }
        for (const pc of /^(prop:html|set:innerHTML)$/.test(where) ? htmlChunks(v) : [v]) {
          const t = render(pc, lang, kind === 'err');
          if (HANGUL.test(t)) out.push({ file, lang, src: plain(pc), out: t });
        }
      }
    return out;
  }
  const unitFns = new Map<N, string>();
  for (const d of fnDecls) {
    const ctx = ctxOf(false, true, '⁇');
    ctx.stack.add(d.name);
    if (uniq(returnsOf(d.node).flatMap((r) => vals(r, ctx))).some((v) => UNIT.test(plain(v)))) unitFns.set(d.node, d.name);
  }
  const calleeFn = (call: N): N => {
    const c = unwrap(call.callee);
    if (c.type === 'Identifier') return (scoped(c) ?? []).map(unwrap).find((x) => unitFns.has(x)) ?? null;
    const mn = memberName(c);
    const m = mn && unwrap(c.object).type === 'ThisExpression' ? methods.get(call._f)!.get(mn) : null;
    return m && unitFns.has(m) ? m : null;
  };
  const calls: CallRow[] = [];
  const raws: RawRow[] = [];
  for (const [f, ast] of asts) {
    const walk = (n: N): void => {
      // 단위 함수를 부르는 자리
      const fn = n.type === 'CallExpression' ? calleeFn(n) : null;
      if (fn) {
        let cand: N = null;
        for (let q = n.parent; q && !isFn(q) && !/(Statement|Declaration)$/.test(q.type); q = q.parent) if (isCandidate(q)) cand = q;
        const at = cand ?? n;
        const variants = vals(at, ctxOf(at.type === 'TaggedTemplateExpression', true));
        const sinks = sinkInfo(at).map((s) => ({
          kind: s.kind,
          where: s.where,
          followed: s.kind === 'ret' && !!s.fn && unitFns.has(s.fn),
          bad: ['tr', 'raw', 'err'].includes(s.kind) ? judge(f, variants, s.kind, s.where) : [],
        }));
        calls.push({ fn: unitFns.get(fn)!, file: f, inTemplate: !!cand, sinks });
      }
      // 번역층 밖 자리(거꾸로 — 자리 → 값)
      let expr: N = null;
      let where = '';
      if (n.type === 'Property' && n.parent?.type === 'ObjectExpression' && n.parent.parent?.type === 'CallExpression') {
        const key = String(n.key.name ?? n.key.value);
        if ((/^(data-|aria-)/.test(key) && !TR_ATTR.has(key) && !/^data-i18n-/.test(key)) || key === 'download' || (TR_ATTR.has(key) && keptIn(n, key))) {
          expr = n.value;
          where = `prop:${key}`;
        }
      }
      if (n.type === 'AssignmentExpression' && n.left.type === 'MemberExpression') {
        const left = text(n.left);
        if (/\.dataset\./.test(left) || RAW_SET.test(left.split('.').pop()!)) {
          expr = n.right;
          where = `set:${left.replace(/^this\./, '').slice(0, 40)}`;
        }
      }
      if (n.type === 'CallExpression' && memberName(n.callee) === 'setAttribute') {
        const a = unwrap(n.arguments[0]);
        const name = a?.type === 'Literal' ? String(a.value) : '?';
        if (!TR_ATTR.has(name) && !/^data-i18n-/.test(name) && name !== 'href') {
          expr = n.arguments[1];
          where = `attr:${name}`;
        }
      }
      if (n.type === 'CallExpression' || n.type === 'NewExpression') {
        const callee = text(n.callee).replace(/^this\./, '').replace(/\s+/g, '');
        const mn = memberName(n.callee) ?? callee;
        if (/^(copyText|writeText|fillText|strokeText|share)$/.test(mn)) {
          expr = n.arguments[0];
          where = `call:${mn}`;
        }
        if (n.type === 'NewExpression' && /^(Blob|File)$/.test(callee)) {
          expr = n.arguments[callee === 'File' ? 1 : 0];
          where = `new:${callee}`;
        }
      }
      if (expr) {
        const e = unwrap(expr);
        // 공유 꾸러미·Blob 배열은 그 안 값마다
        const parts: N[] = e?.type === 'ObjectExpression' ? e.properties.filter((p: N) => p.type === 'Property').map((p: N) => p.value) : e?.type === 'ArrayExpression' ? e.elements : [e];
        const ctx = ctxOf(false, true);
        raws.push({ file: f, where, leak: uniq(parts.flatMap((x) => vals(x, ctx))).filter(rawHangul).map(plain) });
      }
      for (const c of kids(n)) walk(c);
    };
    walk(ast);
  }
  return { count, bad, units: [...unitFns.values()], calls, raws };
}

const FILES = ['src/app', 'src/worker'].flatMap((d) => readdirSync(join(ROOT, d)).filter((f) => f.endsWith('.ts')).map((f) => `${d}/${f}`)).sort();
const real = analyze(FILES.map((f) => [f, readFileSync(join(ROOT, f), 'utf8')] as const));

/**
 * 셈 거짓(373차 표 그대로 — 374차에 일본어·중국어도 같은 열 자리만 남음): [파일, 갈래 원문 꼴, 까닭].
 * 셈 길은 조건 짝(같은 조건으로 함께 갈리는 두 자리)을 모르고 모든 짝을 펼친다 — 실제 글은 ②가 네 언어로 옮겨 한글 0
 */
const FALSE: [file: string, src: RegExp, why: string][] = [
  ['src/app/app.ts', /^(밝은|어두운) 테마\(지금 (어두움|밝음)\)$/, '테마 메뉴 — 「(지금 …)」은 시스템 따르기 항목에만'],
  ['src/app/app.ts', /^앱 설정 · 테마: 12\(지금 (어두움|밝음)\) — 눌러서 바꾸기$/, '테마 단추 title — 모르는 자리 12는 표 찾기(THEME_CHOICES.find().label)'],
  ['src/app/app.ts', /^단위 (in|12) · 좌표 (mm|in|12)$/, '상태 막대 조각 — 「  |  」·「 · 」로 이은 한 줄로만 옮겨짐(dyntext373 ②가 네 언어로 고정)'],
  ['src/app/doc.ts', /^(in|12) · 좌표 $/, 'unitSummary — 좌표 단위가 빈 글이면 이 갈래로 오지 않음'],
  ['src/app/doc.ts', /^모서리 · 길이 $/, '고른 것 설명 — formatLength의 빈 글은 유한하지 않은 수일 때뿐'],
  ['src/app/doc.ts', /^거리 $/, '측정 결과 글 — 같은 빈 갈래'],
  ['src/app/entity.ts', /^(입체 그룹|입체 컴포넌트|그룹|그림|형상|면|모서리|문자|치수|단면|모형|여러 종류|고른 것) 12개$/, '고른 것 제목 — 수가 2 이상은 정의 고르기(「컴포넌트 N개」)뿐'],
  ['src/app/units.ts', /^(인치|피트|야드|mm|cm|m) · (건축\(피트·인치·분수\)|공학\(소수 피트\)|분수 인치) · 소수 12자리$/, 'unitsLabel — 이 갈래는 십진 형식만'],
  ['src/app/units.ts', /^(십진|건축\(피트·인치·분수\)|분수 인치) · 소수 12자리$/, 'unitsLabel — 이 갈래는 공학 형식만'],
  ['src/worker/notice.ts', /^아직 읽지 못하는 판입니다: SketchUp (2012|12) \(알 수 없음\)$/, '옛 판 알림 제목 — 판 번호가 있으면 「알 수 없음」이 아님'],
];
const isFalse = (b: Bad): boolean => FALSE.some(([f, re]) => f === b.file && re.test(b.src));

/**
 * (나) 손으로 본 자리(other·var·따라가지 않은 ret — 「파일 함수 갈래:가는 곳」): 모두 번역층·앱이 옮기는 자리이거나 화면에 보이지 않는 자리.
 * 새 자리가 생기면 그 값이 어디로 가는지 보고 이 표에 까닭과 함께 더한다(번역층 밖이면 uiText로 옮겨 넣고 data-i18n-keep)
 */
const REVIEWED: [key: string, why: string][] = [
  ['src/app/app.ts selectionParts var:set:picked', '상태 막대 고른 것 — picked는 frameNodes(틀·섞은 글을 앱이 옮김)·statusTitle(mixText)로만'],
  // 382차: 최근 문서 줄 시각 글을 바뀌는 때에 고쳐 쓰는 tickRecent — 쓴 한국어 글을 줄마다 기억해 견주기만, 화면에는 같은 값을 그 칸 글(h span·textContent)로 넣어 번역층이 옮김
  ['src/app/app.ts recentTimeText other:when→call:recentTimes.push#0', '최근 문서 줄 시각 글 기억(382차 — 견줌용, 화면에는 같은 값을 그 칸 h(span)으로 넣어 번역층이 옮김)'],
  ['src/app/app.ts recentTimeText other:s→IfStatement', '최근 문서 줄 시각 글 바뀜 견줌(382차 — 기억한 한국어 글과 견주기만, 값을 보이지 않음)'],
  ['src/app/app.ts recentTimeText other:s→set:r[2]', '최근 문서 줄 시각 글 기억 고침(382차 — 같은 줄에서 그 칸 textContent로 넣어 번역층이 옮김)'],
  // 570차: 옆면 홈의 글에 「(이어짐)」을 붙이는 자리
  ['src/app/platetext.ts say other:call:tied#1', '옆면 홈 한 마디 — tied는 앱 글 조각 그대로 두거나 「{0}(이어짐)」 틀에 끼워 돌려줌(번역층이 옮김, platesview563 네 언어)'],
  // 573차: 넓은 면의 뾰족한 구멍·접시 자리·V홈 등의 한 마디 — 「{0}(뒷면)」 틀에 끼우거나 그대로 돌려줌
  ['src/app/platetext.ts say other:m→call:put#0', '넓은 면 가공 한 마디 — put(mixText)으로 옮겨 「{0}(뒷면)」 틀에 끼움(platesview563 네 언어)'],
  ['src/app/platetext.ts say ret:m→said→return:carveTexts', '넓은 면 가공 한 마디 — 부르는 쪽이 세부는 mixNodes, CSV는 mixText로만'],
  // 577차: 재단한 판에서의 값을 뒤에 붙이는 자리
  ['src/app/platetext.ts say other:m→said→call:sawn#0', '넓은 면 가공 한 마디 — sawn이 put(mixText)으로 옮겨 「{0}(재단한 판에서는 {1})」 틀에 끼우거나 그대로 돌려줌(sawn577 네 언어)'],
  // 572차: 두 판의 부품 이름 — 앱 글 조각(names)을 줄의 이름 칸에 넣거나 「{0} → {1}」 틀에 끼움(mixNodes·mixText가 옮김, versusview572 네 언어)
  ['src/app/versusview.ts names other:prop:name', '견준 줄의 이름 칸 — mixNodes·mixText로만'],
  ['src/app/versusview.ts names other:VariableDeclarator', '앞 판 이름과 지금 이름 — 같으면 하나, 다르면 틀에 끼워 이름 칸으로'],
  // 583차: 일부만 칠한 변의 줄 — put(mixText)으로 옮겨 번호 뒤에 이음
  ['src/app/edgeview.ts names other:call:put#0', '「그 변 모두」 줄의 부품 이름 — put(mixText)으로만(edges574 네 언어)'],
  // 634차: 이어진 장의 폭 나누기 — 부품의 이름
  ['src/app/rowview.ts this.part ret:return:part', '까닭과 살필 것의 부품 이름 — sizetext.ts가 put(mixText)으로 옮겨 틀에 끼움(row634)'],
  ['src/app/rowview.ts this.part ret:return:iron', '〃(철물로 묶이지 않은 것의 이름)'],
  ['src/app/rowview.ts this.part other:call:put#0', '걸린 판과 겹친 판의 이름 — put(mixText)으로만(row634)'],
  ['src/app/rowview.ts this.part other:call:joinMixed#0', '구멍의 줄의 판 이름 — mixText로만(row634)'],
  // 636차: 앞판의 줄과 틈 맞추기 — 부품의 이름(rowview.ts와 같은 꼴)
  ['src/app/frontview.ts this.part ret:return:part', '까닭과 살필 것의 부품 이름 — sizetext.ts가 put(mixText)으로 옮겨 틀에 끼움(front636)'],
  ['src/app/frontview.ts this.part ret:return:iron', '〃(철물로 묶이지 않은 것의 이름)'],
  ['src/app/frontview.ts this.part other:call:put#0', '번호를 붙인 앞판과 걸린 판의 이름 — put(mixText)으로만(front636)'],
  ['src/app/frontview.ts this.part other:call:joinMixed#0', '함께 옮긴 구멍의 줄의 판 이름 — mixNodes로만(front636)'],
  // 638차: 장 안의 선반 · 서랍 · 칸막이 — 부품의 이름(〃)
  ['src/app/insideview.ts this.part ret:return:part', '까닭과 살필 것의 부품 이름 — sizetext.ts가 put(mixText)으로 옮겨 틀에 끼움(insideview638)'],
  ['src/app/insideview.ts this.part ret:return:iron', '〃(철물로 묶이지 않은 것의 이름)'],
  ['src/app/insideview.ts this.part other:call:put#0', '선반과 칸막이, 걸리는 것의 이름 — put(mixText)으로만(insideview638)'],
  ['src/app/insideview.ts this.part other:name→call:put#0', '〃(칸막이의 이름)'],
  ['src/app/insideview.ts this.slotName other:name→call:put#0', '〃(더한 선반은 본보기의 이름과 「더한 것」)'],
  // 639차: 더한 부품과 뺀 부품 — 이름이 같은 것끼리 세고 put(mixText)으로 옮겨 적는다
  ['src/app/insideview.ts this.part other:m→Property', '더하고 뺀 부품의 이름 — put(mixText)으로만(insideview639)'],
  ['src/app/insideview.ts this.part other:m→prop:m', '〃'],
  ['src/app/insideview.ts this.part other:call:joinMixed#0', '본보기로 쓸 서랍의 이름 — 고르는 칸이 mixText로 옮긴다(insideview639)'],
  // 640차: 뗄 문의 이름(양문이면 둘) — put(mixText)으로만
  ['src/app/insideview.ts this.part ret:return:doorName', '문의 이름 — put(mixText)으로 옮겨 적는다(insideview640)'],
  // 637차: 짠 문의 홈과 장부 — 부품의 이름(frontview.ts와 같은 꼴)
  ['src/app/doorview.ts this.part ret:return:part', '까닭과 살필 것의 부품 이름 — sizetext.ts가 put(mixText)으로 옮겨 틀에 끼움(doors637)'],
  ['src/app/doorview.ts this.part ret:return:iron', '〃(철물로 묶이지 않은 것의 이름)'],
  ['src/app/doorview.ts this.part other:call:put#0', '지을 수 없는 울거미와 가르지 못한 문의 이름 — put(mixText)으로만(doors637)'],
  // 588차: 넓은 면에 곧게 판 구멍과 홈의 한 마디 — 그대로 돌려주거나 「{0}(재단한 판에서는 {1})」 틀에 끼움
  ['src/app/platetext.ts say other:VariableDeclarator', '넓은 면 가공 한 마디(millTexts) — 부르는 쪽이 세부는 mixNodes, CSV는 mixText로만(draws588 네 언어)'],
  // 588차: 같은 간격의 줄 — 이미 옮긴 글(uiText)을 돌려준다
  ['src/app/drawlay.ts stretch other:call:out.push#0', '늘어선 구멍의 첫 자리 · 끝 자리 · 간격 — stretch가 uiText로 옮긴 글을 쉼표로 이어 파일 글 조각(F)으로(draws588 네 언어)'],
  ['src/app/drawview.ts stretch other:call:F#0', '늘어선 구멍의 자리 — stretch가 uiText로 옮긴 글을 파일 글 조각으로(draws588 네 언어)'],
  // 580차: 각재의 가공 한 마디 — 목록의 줄과 자리가 달라진 구멍·홈이 함께 쓴다
  // 591차: 둥근 끝과 이어짐을 붙이는 자리(barTail)를 가공 도면과 나눠 씀 — 장부는 그대로, 나머지는 put(mixText)으로 「{0}, 둥근 쪽은 {1}」·「{0}(이어짐)」 틀에
  ['src/app/platetext.ts barLine other:call:barTail#1', '각재의 가공 한 마디 — 부르는 쪽이 세부는 mixNodes, CSV는 mixText로만(barjoins579 네 언어)'],
  ['src/app/platetext.ts barWork other:call:barTail#1', '각재의 가공 도면의 한 마디 — mixNodes로만(packlay591 · apart589 네 언어)'],
  // 591차: 남는 토막의 글을 탭과 인쇄할 쪽이 나눠 씀
  ['src/app/nestview.ts this.restSaid other:call:hint#0', '남는 토막의 안내 — 탭은 번역층이, 인쇄할 쪽은 inked(uiText)가 글 마디째 옮김(apart589 네 언어)'],
  // 595차: 남은 부품을 쓴 배치의 안내(〃)와, 켤 남은 부품의 이름
  ['src/app/nestview.ts this.savedSaid other:call:hint#0', '남은 부품을 써서 줄어든 원판의 수 — 탭은 번역층이, 인쇄할 쪽은 inked(uiText)가 글 마디째 옮김(redo595 네 언어)'],
  // 602차: 굳은 장은 번호와 가구만 적어 두고 그때그때 같은 함수로 적는다
  ['src/app/spares.ts spareName ret:return:names', '켤 남은 부품의 이름 — spareName이 uiText로 옮긴 글을 파일 글 조각(F)이나 CSV · DXF · 이름표의 글로(redo595 네 언어)'],
  ['src/app/nestview.ts spareName ret:return:of', '굳은 원판을 켠 남은 부품의 이름(〃 — laid602)'],
  ['src/app/barview.ts spareName ret:return:of', '굳은 원재를 켠 남은 부품의 이름(〃)'],
  // 622차: 다시 만들 판으로 권한 남은 부품과 켤 남은 부품(〃), 칠할 부품의 그림의 이름
  ['src/app/remakeview.ts spareName other:call:F#0', '다시 만들기에서 권한 남은 부품의 이름(〃 — remake621)'],
  ['src/app/paintview.ts title other:prop:name', '인쇄하는 쪽의 그림의 이름 — mixText로 옮긴 부품의 이름을 번호와 몇째 사이에(paintview622)'],
  // 623차: 표에 드는 경첩의 수(「3개」 · 「표에 없음」) — uiText로 옮긴 글
  ['src/app/hingeview.ts this.needText other:call:td#0', '표의 칸 — uiText로 옮긴 글(hingeview623)'],
  ['src/app/hingeview.ts this.needText other:prop:need', '종이와 CSV의 칸(〃)'],
  // 601차: 작업장 화면의 부품 이름(names의 「{0} 외 {1}개」)
  ['src/app/shopview.ts this.title other:call:joinMixed#0', '작업장 화면의 부품의 이름 — mixNodes로만(shopview601)'],
  // 596차: 철물의 이름(그룹이면 names의 「{0} 외 {1}개」)
  // 598차: 재료비 셈에 줄 철물의 이름과, 남은 각재를 써서 줄어든 것(notes의 한 줄 — hint와 인쇄의 uiText로만)
  ['src/app/goodsview.ts title other:call:joinMixed#0', '재료비 셈의 줄 이름 — mixNodes와 mixText로만(cost598 네 언어)'],
  ['src/app/barview.ts this.savedSaid ret:return:notes', '각재 자르기의 안내 줄 — hint와 uiText로만(sparebars598 네 언어)'],
  // 626차: 나무 조각인지 철물인지 모르는 작은 것의 이름 — 가구마다 확인의 낱낱에 mixText로만
  ['src/app/goodsview.ts title other:prop:name', '가구마다 확인의 낱낱에서 무엇이 — mixText로만(survey626 네 언어)'],
  ['src/app/goodsview.ts title other:call:td#1', '철물 목록의 이름 칸 — mixNodes로만(goods596 네 언어)'],
  ['src/app/stockview.ts name other:call:joinMixed#0', '다 자른 원판이나 원재의 번호 — mixNodes로만(stockview610 네 언어)'],
  // 592차: 조립 그림의 표의 줄과 가구의 이름 — 앱 글 조각(names·판이 아닌 것)을 이름 칸이나 「가구 {0}」 뒤에
  ['src/app/installview.ts names other:call:joinMixed#0', '어느 가구에도 들지 않은 것(상판)의 이름 — mixNodes와 옮겨 끼운 글로만(installview608 네 언어)'],
  ['src/app/loadview.ts names other:call:joinMixed#0', '따로 싼 부품과 따로 쌀 것의 이름 — mixNodes와 옮겨 끼운 글로만(loadview606 네 언어)'],
  ['src/app/quoteview.ts names ret:return:more', '견적서에서 어느 가구에도 들지 않은 부품의 이름 — mixNodes와 옮겨 끼운 글로만(quoteview605 네 언어)'],
  ['src/app/leadview.ts this.hm other:call:F#0', '620차 공정에 드는 시간 — hm이 uiText로 옮긴 글을 파일 글 조각(F)으로(leadview620, 네 언어의 화면은 사진으로)'],
  ['src/app/apartview.ts names ret:return:rows', '조립 그림의 표의 이름 칸 — mixNodes로만(apart589 네 언어)'],
  ['src/app/furnview.ts this.name other:prop:name', '가구의 이름 — mixNodes·mixText로만(apart589 네 언어)'],
  ['src/app/endsview.ts barWork other:what→row→call:put#0', '거리가 달라진 각재의 구멍·홈 — put(mixText)으로 옮겨 줄에 이음(ends580 네 언어)'],
  ['src/app/endsview.ts barWork other:what→call:put#0', '거리가 달라진 각재의 구멍·홈 — put(mixText)으로 옮겨 「{0}, {1}개씩 간격 {2} {3}」 틀에 끼움(ends580 네 언어)'],
  ['src/app/doc.ts selectionParts other:call:plainText#0', 'selectionText — app.ts snapshot()(자동 확인용, 화면 밖)만 부름'],
  ['src/app/infotab.ts unitsLabel other:call:row#1', '정보 탭 「단위 형식」 — panel.ts row: dd 글 마디 + 같은 값 title(번역층이 통째로, 실제 꼴 네 언어 한글 0 — ②)'],
  ['src/app/infotab.ts formatMs other:call:row#1', '정보 탭 「읽은 시간」 — 같은 row(「1.2초」·「1분 5초」 네 언어 한글 0 — ②)'],
  ['src/app/infotab.ts foundText other:call:putFound#1', '찾은 수 글 — putFound가 textContent로(번역층)'],
  ['src/app/keypick.ts selectionParts other:parts→MemberExpression', 'keyPickName — parts.indexOf·slice(값을 보이지 않음), 보이는 값은 mixText'],
  ['src/app/keypick.ts keyPickName ret:return:pickName', 'keyPickName은 mixText 값(이미 화면 언어)을 돌려줌'],
  ['src/app/measure.ts guideCountText other:t→UnaryExpression', '안내 수 글이 있는지 보는 !t(값을 보이지 않음), 보이는 값은 guidePickText로 돌려줌(따라감)'],
  ['src/app/panel.ts selectionParts other:text→MemberExpression', '고른 것 설명 — text.length 셈(값을 보이지 않음), 보이는 값은 mixNodes'],
  ['src/app/picklist.ts keyPickName other:prop:name', '겹친 것 고르기 목록 이름 — keyPickName은 mixText 값(이미 화면 언어)'],
];

describe('374차: 일본어·중국어 화면과 틀 밖 자리에 한글이 남는 동적 글', () => {
  it('(가) 네 언어 — 셈이 돌고(파일·자리·갈래), 한글이 남는 갈래는 셈 거짓 표뿐 — 표 줄마다 언어마다 한 번 이상(낡은 줄 0)', () => {
    expect(FILES.length).toBeGreaterThan(60);
    expect(real.count.sites).toBeGreaterThan(120);
    expect(real.count.checked).toBeGreaterThan(1600);
    expect(real.bad.filter((b) => !isFalse(b)).map((b) => `${b.file} ${b.lang}: ${b.src} → ${b.out}`)).toEqual([]);
    const stale = CODES.flatMap((l) => FALSE.filter(([f, re]) => !real.bad.some((b) => b.lang === l && b.file === f && re.test(b.src))).map(([f, re]) => `${l} ${f} ${re}`));
    expect(stale).toEqual([]);
  });

  it('셈 거짓 자리의 실제 글(테마 메뉴·단추 title·「컴포넌트 N개」·unitsLabel 실제 꼴·옛 판 알림 제목·단위 요약·formatMs·측정 설명)은 네 언어 한글 0', () => {
    const shown = [
      '시스템 설정 따르기(지금 어두움)',
      '시스템 설정 따르기(지금 밝음)',
      '밝은 테마',
      '어두운 테마',
      '앱 설정 · 테마: 시스템 설정 따르기(지금 어두움) — 눌러서 바꾸기',
      '앱 설정 · 테마: 시스템 설정 따르기(지금 밝음) — 눌러서 바꾸기',
      '앱 설정 · 테마: 밝은 테마 — 눌러서 바꾸기',
      '앱 설정 · 테마: 어두운 테마 — 눌러서 바꾸기',
      '컴포넌트 3개',
      '컴포넌트 1,234개',
      '인치 · 십진 · 소수 2자리',
      '피트 · 십진 · 소수 0자리',
      '야드 · 십진 · 소수 3자리',
      'mm · 십진 · 소수 0자리',
      'cm · 십진 · 소수 1자리',
      'm · 십진 · 소수 3자리',
      '공학(소수 피트) · 소수 2자리',
      '건축(피트·인치·분수) · 1/8"',
      '분수 인치 · 1/16"',
      '아직 읽지 못하는 판입니다: SketchUp (알 수 없음)',
      '아직 읽지 못하는 판입니다: SketchUp 2 (2.0.1234)',
      'cm · 좌표 mm',
      'in',
      '모름',
      '1.2초',
      '1분 5초',
      '45 ms',
      '모서리 · 길이 12 mm',
      '거리 12 mm',
    ];
    expect(shown).toHaveLength(29);
    expect(shown.flatMap((s) => CODES.filter((l) => HANGUL.test(translate(s, l))).map((l) => `${l}: ${s} → ${translate(s, l)}`))).toEqual([]);
  });

  it('(나) 한국어 단위 함수를 부르는 자리 — 값은 번역층·앱이 옮기는 자리로만(번역층 밖 0), 옮긴 글에 남는 한글은 셈 거짓 표뿐, 손으로 본 자리는 표 그대로', () => {
    expect(real.units).toContain('formatMs');
    expect(real.units.length).toBeGreaterThanOrEqual(10);
    expect(real.calls.length).toBeGreaterThanOrEqual(14);
    const issues: string[] = [];
    const seen = new Set<string>();
    for (const r of real.calls) {
      for (const s of r.sinks) {
        const key = `${r.file} ${r.fn} ${s.kind}:${s.where}`;
        if (s.kind === 'raw') issues.push(`번역층 밖: ${key}`);
        for (const b of s.bad) if (!isFalse(b)) issues.push(`${key} ${b.lang}: ${b.src} → ${b.out}`);
        // 틀 안 값의 번역층 길은 (가) 셈이 덮는다(상태 막대 「읽기 {formatMs}」 — dyntext373 ②) — 번역층 밖으로 가는지만 본다
        if (r.inTemplate || s.kind === 'tr' || s.kind === 'err' || s.kind === 'raw' || (s.kind === 'ret' && s.followed)) continue;
        if (REVIEWED.some(([k]) => k === key)) seen.add(key);
        else issues.push(`손으로 보지 않은 자리: ${key}`);
      }
    }
    expect(issues).toEqual([]);
    expect(REVIEWED.filter(([k]) => !seen.has(k)).map(([k]) => k)).toEqual([]);
  });

  it('(나) 번역층 밖 자리(거꾸로 — data·aria(옮기는 둘 빼고)·지킴 속성·value·download·dataset·setAttribute·클립보드·공유·캔버스 글·Blob·File)의 값에 날 한글 0', () => {
    expect(real.raws.length).toBeGreaterThan(150);
    expect(real.raws.filter((r) => r.leak.length).map((r) => `${r.file} ${r.where}: ${r.leak.join(' ; ')}`)).toEqual([]);
  });

  it('되보기: 단위 함수 값·단위 틀을 번역층 밖 자리(aria-valuetext·dataset·클립보드)에 넣은 가짜 파일은 (나) 두 셈이 모두 잡는다', () => {
    const probe = [
      "import { formatMs } from './format';",
      'export function probe(el: HTMLElement, ms: number, n: number): void {',
      "  el.setAttribute('aria-valuetext', formatMs(ms));",
      '  el.dataset.took = `${n}초`;',
      '  void navigator.clipboard.writeText(`읽기 ${formatMs(ms)}`);',
      '}',
    ].join('\n');
    const got = analyze([
      ['src/app/format.ts', readFileSync(join(ROOT, 'src/app/format.ts'), 'utf8')],
      ['src/app/probe.ts', probe],
    ]);
    expect(got.units).toContain('formatMs');
    // 바로 넣은 값과 틀 안 값(틀째 클립보드로) 둘 다 — 네 언어 모두 날 한글
    const raw = got.calls.filter((r) => r.file === 'src/app/probe.ts' && r.sinks.some((s) => s.kind === 'raw'));
    expect(raw.map((r) => `${r.inTemplate ? '틀 안 ' : ''}${r.sinks.map((s) => `${s.kind}:${s.where}`).join()}`)).toEqual(['raw:attr:aria-valuetext', '틀 안 raw:call:navigator.clipboard.writeText']);
    expect(raw.flatMap((r) => CODES.filter((l) => !r.sinks[0]!.bad.some((b) => b.lang === l)))).toEqual([]);
    expect(got.raws.filter((r) => r.leak.length).map((r) => r.where).sort()).toEqual(['attr:aria-valuetext', 'call:writeText', 'set:el.dataset.took']);
  });
});
