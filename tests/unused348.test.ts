/**
 * 348차 (B): 쓰지 않는 것 감사(NC 334차와 같은 주제) — 다른 파일이 부르지 않는 export(tsc noUnusedLocals가 못 잡음)·쓰지 않는 src 파일·
 * 부르는 곳 없는 npm 스크립트·쓰지 않는 의존이 typecheck·build·시험·npm ci의 읽는 짐을 늘리지 않게.
 * 셈(348차): src 줄 머리 export 1,359줄 · 내보낸 이름 1,335 — 시험 밖이 부름 718 · 시험만 392(둠) · 그 파일 안에서만 223(표 — export 떼기는 판단 거리) ·
 *   아무도 2(지움 — scene-annotations.ts 옛 치수 선분 함수·vffcommon.ts 벡터 유한 검사). 쓰지 않는 src 파일 0/99 · 부르는 곳 없는 스크립트 1/13(표) · 쓰지 않는 의존 0/8.
 * 가져오기 셈: 정적 import·export … from(이름·* as 이름의 멤버·export * 사슬) · 동적 import('…')(그 파일에 이름 낱말이 보이면 쓴 것으로 넉넉히) ·
 *   new URL('…', import.meta.url) 워커 · vi.mock · index.html·도구 쪽 HTML(skp-stl-converter/index.html) 진입점. 그 파일 안 쓰임은 이름 낱말 수(선언 하나 빼고).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');
const walk = (dir: string, re: RegExp): string[] =>
  !existsSync(join(ROOT, dir))
    ? []
    : readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
        e.name === 'node_modules' || e.name.startsWith('.') ? [] : e.isDirectory() ? walk(`${dir}/${e.name}`, re) : re.test(e.name) ? [`${dir}/${e.name}`] : [],
      );
const SRC = walk('src', /\.ts$/);
const OTHER = [
  ...walk('tests', /\.(ts|mjs|js)$/),
  ...walk('scripts', /\.(ts|mjs|js|cjs)$/),
  ...walk('tools', /\.(ts|mjs|js|cjs)$/),
  ...walk('site', /\.(html|mjs|js|ts)$/),
  'vite.config.ts',
  'index.html',
  // 앱 안 도구 쪽 입구 HTML(site/pages.mjs — SKP STL 변환 skp-stl-converter/index.html → src/convert/main.ts)도 index.html처럼 진입점
  'skp-stl-converter/index.html',
].filter((f) => existsSync(join(ROOT, f)));
const ALL = [...SRC, ...OTHER];
const text = new Map(ALL.map((f) => [f, read(f)]));
const isTest = (f: string): boolean => f.startsWith('tests/');
const word = (n: string): RegExp => new RegExp(`(?<![\\w$])${n.replace(/\$/g, '\\$')}(?![\\w$])`, 'g');

function resolveSpec(from: string, spec0: string): string | null {
  const spec = spec0.replace(/\?.*$/, '');
  let base: string;
  if (spec.startsWith('.')) base = relative(ROOT, resolve(ROOT, dirname(from), spec));
  else if (spec.startsWith('/src/')) base = spec.slice(1);
  else if (spec === 'opencad-skp') base = 'src/index';
  else if (spec.startsWith('opencad-skp/')) base = `src/${spec.slice('opencad-skp/'.length)}`;
  else return null;
  for (const c of [base, base.replace(/\.js$/, '.ts'), `${base}.ts`, `${base}/index.ts`]) if (text.has(c)) return c;
  return null;
}

// ── 내보낸 이름(선언·목록) ──
const RE_DECL = /^[ \t]*export\s+(?:declare\s+)?(?:default\s+)?(?:async\s+)?(?:abstract\s+)?(?:function\*?|const|let|var|class|interface|type|enum|namespace)\s+([\w$]+)/gm;
const RE_LIST = /^[ \t]*export\s+(?:type\s+)?\{([^}]*)\}(?!\s*from)/gm;
const exportsOf = new Map<string, Set<string>>();
for (const f of SRC) {
  const t = text.get(f)!;
  const names = new Set<string>();
  for (const x of t.matchAll(RE_DECL)) names.add(x[1]!);
  for (const x of t.matchAll(RE_LIST))
    for (const part of x[1]!.split(',')) {
      const p = part.trim().replace(/^type\s+/, '');
      if (p) names.add(p.split(/\s+as\s+/).pop()!.trim());
    }
  exportsOf.set(f, names);
}

// ── 가져오기 ──
const RE_FROM = /^[ \t]*(?:import|export)\s+(?:type\s+)?((?:[\w$]+\s*,\s*)?(?:\{[^}]*\}|\*\s+as\s+[\w$]+|\*|[\w$]+))\s+from\s+['"]([^'"\n]+)['"]/gm;
const RE_FILE = [/^[ \t]*import\s+['"]([^'"\n]+)['"]/gm, /new URL\(\s*['"]([^'"\n]+)['"]\s*,\s*import\.meta\.url/g, /vi\.(?:mock|doMock|importActual)\(\s*['"]([^'"\n]+)['"]/g, /src=["'](\/src\/[^"']+)["']/g];
const RE_DYN = /import\(\s*['"]([^'"\n]+)['"]\s*\)/g;
const uses = new Map<string, Map<string, Set<string>>>();
const fileUsers = new Map<string, Set<string>>();
const star = new Map<string, Set<string>>();
const add = <K, V>(m: Map<K, Set<V>>, k: K, v: V): void => {
  if (!m.has(k)) m.set(k, new Set());
  m.get(k)!.add(v);
};
const use = (target: string, name: string, by: string): void => {
  if (!uses.has(target)) uses.set(target, new Map());
  add(uses.get(target)!, name, by);
};
for (const f of ALL) {
  const t = text.get(f)!;
  for (const x of t.matchAll(RE_FROM)) {
    const target = resolveSpec(f, x[2]!);
    if (!target) continue;
    add(fileUsers, target, f);
    const clause = x[1]!.trim();
    const ns = /\*\s+as\s+([\w$]+)/.exec(clause);
    if (ns) for (const y of t.matchAll(new RegExp(`(?<![\\w$])${ns[1]}\\.([\\w$]+)`, 'g'))) use(target, y[1]!, f);
    else if (clause === '*') add(star, target, f);
    else {
      const br = /\{([^}]*)\}/.exec(clause);
      if (br)
        for (const part of br[1]!.split(',')) {
          const p = part.trim().replace(/^type\s+/, '');
          if (p) use(target, p.split(/\s+as\s+/)[0]!.trim(), f);
        }
      if (!clause.startsWith('{')) use(target, 'default', f);
    }
  }
  for (const re of RE_FILE)
    for (const x of t.matchAll(re)) {
      const target = resolveSpec(f, x[1]!);
      if (target) add(fileUsers, target, f);
    }
  for (const x of t.matchAll(RE_DYN)) {
    const target = resolveSpec(f, x[1]!);
    if (!target) continue;
    add(fileUsers, target, f);
    for (const name of exportsOf.get(target) ?? []) if (word(name).test(t)) use(target, name, f);
  }
}
// export * 사슬: 재내보낸 파일에서 가져간 이름은 원래 파일의 이름을 쓴 것
for (let pass = 0; pass < 4; pass++)
  for (const [target, vias] of star)
    for (const via of vias) for (const [name, by] of uses.get(via) ?? []) if (exportsOf.get(target)?.has(name)) for (const b of by) use(target, name, b);

describe('348차 (B) 쓰지 않는 것', () => {
  it('(ㄱ) src 내보낸 이름마다 다른 파일이 가져오거나 그 파일 안에서 쓴다 — 아무도 부르지 않는 내보내기 0', () => {
    const counts = { out: 0, test: 0, file: 0 };
    const nobody: string[] = [];
    for (const f of SRC) {
      const t = text.get(f)!;
      for (const name of exportsOf.get(f)!) {
        const by = [...(uses.get(f)?.get(name) ?? [])].filter((b) => b !== f);
        if (by.some((b) => !isTest(b))) counts.out++;
        else if (by.length) counts.test++;
        else if ((t.match(word(name)) ?? []).length > 1) counts.file++;
        else nobody.push(`${f} ${name}`);
      }
    }
    // 셈은 가르는 길이 도는지만 본다(나눔은 바뀔 수 있음 — 348차 718·392·223)
    expect(counts.out > 500 && counts.test > 100 && counts.file > 50, JSON.stringify(counts)).toBe(true);
    expect(nobody, `아무도 부르지 않는 내보내기 — 지우거나(다른 파일이 쓰지 않으면 export 떼기) 쓰는 곳을 확인:\n${nobody.join('\n')}`).toEqual([]);
  });

  it('(ㄴ) 어느 파일도 가져오지 않는 src 파일 0(진입점 src/index.ts·index.html·워커 new URL·동적 import 포함해 셈)', () => {
    const lonely = SRC.filter((f) => f !== 'src/index.ts' && ![...(fileUsers.get(f) ?? [])].some((b) => b !== f));
    expect(SRC.length).toBeGreaterThan(50);
    expect(lonely, `쓰지 않는 src 파일:\n${lonely.join('\n')}`).toEqual([]);
  });

  it('(ㄷ) npm 스크립트는 .github·README·다른 스크립트가 부른다(부르는 곳 없는 것은 표와 같음) · 의존·개발 의존은 가져오거나 실행하는 곳이 있다', () => {
    const pkg = JSON.parse(read('package.json')) as { scripts: Record<string, string>; dependencies: Record<string, string>; devDependencies: Record<string, string> };
    const callers = [...walk('.github', /./), 'README.md', ...walk('scripts', /\.(mjs|js|ts)$/), ...walk('tools', /\.(mjs|js|ts)$/)].filter((f) => existsSync(join(ROOT, f)));
    const callText = [...callers.map(read), ...Object.values(pkg.scripts)].join('\n');
    const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
    const orphan = Object.keys(pkg.scripts).filter((s) => !new RegExp(`npm (?:run(?: -s)? )?${esc(s)}(?![\\w:-])`).test(callText));
    // test:watch — 개발자가 손으로 쓰는 지켜보기(vitest 기본 꼴). 지우지 않음(348차 판단 — package.json은 바꾸지 않음)
    expect(orphan, '부르는 곳 없는 npm 스크립트(표에 없는 것)').toEqual(['test:watch']);
    const tsconfig = JSON.parse(read('tsconfig.json')) as { compilerOptions: { types?: string[] } };
    const unused = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).filter((d) => {
      const spec = new RegExp(`['"]${esc(d)}(?:/[^'"]*)?['"]`);
      if (ALL.some((f) => spec.test(text.get(f)!))) return false;
      if (d.startsWith('@types/') && tsconfig.compilerOptions.types?.includes(d.slice('@types/'.length))) return false;
      // 시험 환경 표시 주석(이 파일이 그 꼴을 품지 않게 낱말을 이어 만든다)
      if (ALL.some((f) => text.get(f)!.includes(`${['@vitest', 'environment'].join('-')} ${d}`))) return false;
      const manifest = join(ROOT, 'node_modules', d, 'package.json');
      const bin = existsSync(manifest) ? (JSON.parse(readFileSync(manifest, 'utf8')) as { bin?: string | Record<string, string> }).bin : undefined;
      const bins = typeof bin === 'string' ? [d.replace(/^@[^/]+\//, '')] : Object.keys(bin ?? {});
      return !bins.some((b) => new RegExp(`(?<![\\w-])${esc(b)}(?![\\w-])`).test(Object.values(pkg.scripts).join('\n')));
    });
    expect(unused, '가져오는·실행하는 곳 없는 의존').toEqual([]);
  });
});
