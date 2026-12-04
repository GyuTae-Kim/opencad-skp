/**
 * 345차 (B) CI: 대소문자·경로 차이 감사(NC 331·STEP 342차와 같은 주제) — 작업자·리드의 로컬은 macOS(APFS가 대소문자를 가리지 않음, core.ignorecase=true),
 * CI 러너는 리눅스(대소문자를 가림): 글로 부르는 파일 이름의 대소문자가 실제와 다르면 로컬은 열리고 CI는 ENOENT(existsSync면 거짓으로 조용히 건너뜀),
 * git은 대소문자만 바꾼 이름 바꿈을 놓친다. import는 TypeScript가 잡는다(forceConsistentCasingInFileNames — TS 5부터 기본 참, tsconfig에 끄는 줄 없음).
 * 정적(저부하) 셋: (1) 추적 파일·폴더 경로 가운데 대소문자만 다른 둘 0(git ls-files — git이 없으면 디스크 훑기),
 * (2) src·tests·scripts·tools·site 모듈·.github·vite 설정·index.html·package.json·tsconfig·웹 앱 목록이 글로 부르는 경로 조각('/'가 든 낱말·아는 확장자로 끝나는 낱말,
 *     주석 줄 밖)이 추적 이름과 소문자로 같으면 대소문자까지 같다(readFileSync·readdirSync·existsSync·vi.mock·new URL·워커·.mjs·워크플로 path·hashFiles·무게표 열쇠 모두 이 꼴),
 * (3) TypeScript 대소문자 검사를 끄지 않는다. 표·셈은 .runtime/r345/path-table.md(어긋남 0 — 고침 없음, 이 시험이 지킨다).
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const SELF = 'tests/pathcase345.test.ts';
/** git이 없을 때 디스크 훑기에서 빼는 폴더(추적 밖 — 의존성·빌드·작업 기록) */
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist', '.runtime', '.claude', 'coverage']);
/** 글로 이름을 부르는 파일의 확장자 */
const TEXT = /\.(?:ts|mts|mjs|js|json|css|html|ya?ml|sh|webmanifest)$/;
const COMMENT = /^\s*(?:\/\/|\*|\/\*|#|<!--)/;
const EXT = 'ts|tsx|mts|cts|mjs|cjs|js|json|css|html|md|ya?ml|sh|txt|svg|png|jpe?g|webmanifest|skp|skb|wasm';
/** 경로 낱말: '/'로 이은 조각들, 또는 아는 확장자로 끝나는 이름 하나 */
const TOKEN = new RegExp(`[\\w@+-][\\w@.+-]*(?:/[\\w@.+-]+)+|[\\w@+-][\\w@.+-]*\\.(?:${EXT})\\b`, 'g');

/** 추적 파일(git ls-files — git이 없으면 디스크 훑기) */
function listed(): { files: string[]; by: string } {
  const r = spawnSync('git', ['ls-files', '-z'], { cwd: ROOT, encoding: 'utf8' });
  if (r.status === 0 && r.stdout) return { files: r.stdout.split('\0').filter(Boolean), by: 'git' };
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) {
        if (!SKIP_DIRS.has(e.name)) walk(join(d, e.name));
      } else files.push(relative(ROOT, join(d, e.name)).split(sep).join('/'));
    }
  };
  walk(ROOT);
  return { files, by: 'disk' };
}

const { files, by } = listed();
/** 이름 조각(폴더·파일 이름): 소문자 → 실제 철자들 */
const SEGS = new Map<string, Set<string>>();
for (const p of files) for (const s of p.split('/')) SEGS.set(s.toLowerCase(), new Set([...(SEGS.get(s.toLowerCase()) ?? []), s]));

/** 한 파일 글에서 경로 조각을 훑는다: 어긋남(「파일:줄 조각 → 실제」)과 추적 이름과 맞은 조각 */
function scan(name: string, text: string, hit: Set<string>): string[] {
  const bad: string[] = [];
  text.split('\n').forEach((line, i) => {
    if (COMMENT.test(line)) return;
    for (const m of line.matchAll(TOKEN))
      for (const s of m[0].split('/')) {
        const real = s && s !== '.' && s !== '..' ? SEGS.get(s.toLowerCase()) : undefined;
        if (!real) continue;
        if (real.has(s)) hit.add(s);
        else bad.push(`${name}:${i + 1} 「${s}」 → 실제 ${[...real].join('·')}`);
      }
  });
  return bad;
}

const SCOPE = files.filter(
  (p) =>
    p !== SELF &&
    ((/^(?:src|tests|scripts|tools|\.github)\//.test(p) && TEXT.test(p)) ||
      /^site\/[^/]+\.m?[jt]s$/.test(p) ||
      /^public\/[^/]+\.webmanifest$/.test(p) ||
      ['vite.config.ts', 'index.html', 'package.json', 'tsconfig.json'].includes(p)),
);

describe('345차 (B) 대소문자·경로 차이 — 리눅스 러너에서만 깨지는 이름 0', () => {
  it('(1) 추적 파일·폴더 경로 가운데 대소문자만 다른 둘 0', () => {
    const all = new Set<string>();
    for (const p of files) {
      const seg = p.split('/');
      for (let i = 1; i <= seg.length; i++) all.add(seg.slice(0, i).join('/'));
    }
    const groups = new Map<string, string[]>();
    for (const p of all) groups.set(p.toLowerCase(), [...(groups.get(p.toLowerCase()) ?? []), p]);
    const dup = [...groups.values()].filter((g) => g.length > 1).map((g) => g.join(' = '));
    expect(dup, `${by}: ${dup.join('\n')}`).toEqual([]);
    expect(files.length, `시험 틀 — 추적 파일(${by})`).toBeGreaterThan(300);
  });

  it('(2) 소스·시험·스크립트·설정·워크플로가 글로 부르는 경로 조각은 추적 이름과 대소문자까지 같다', () => {
    const hit = new Set<string>();
    const bad: string[] = [];
    for (const p of SCOPE) {
      let text: string;
      try {
        text = readFileSync(join(ROOT, p), 'utf8');
      } catch {
        continue;
      }
      bad.push(...scan(p, text, hit));
    }
    expect(bad, bad.join('\n')).toEqual([]);
    // 시험 틀: 훑은 파일·맞은 이름이 넉넉하다(대문자가 든 이름 — 사전 zh-CN — 도 맞음)
    expect(SCOPE.length).toBeGreaterThan(300);
    expect(hit.size).toBeGreaterThan(250);
    const upper = [...SEGS.values()].flatMap((s) => [...s]).find((s) => /[A-Z]/.test(s) && s.includes('.'))!;
    expect(upper, '대문자가 든 추적 이름').toBeTruthy();
    // 헛돌지 않게: 실제 이름의 대소문자를 바꾼 글은 잡힌다(대문자 이름을 소문자로·소문자 이름의 첫 글자를 대문자로)
    const lower = 'package.json';
    const bent = [upper.toLowerCase(), lower[0]!.toUpperCase() + lower.slice(1)];
    const caught = scan('견줌', bent.map((b) => `readFileSync(join(ROOT, '${b}'));`).join('\n'), new Set());
    expect(caught, caught.join('\n')).toHaveLength(2);
  });

  it('(3) TypeScript 대소문자 검사(forceConsistentCasingInFileNames)를 끄지 않는다 — TS 5부터 기본 참', () => {
    expect(readFileSync(join(ROOT, 'tsconfig.json'), 'utf8')).not.toMatch(/"forceConsistentCasingInFileNames"\s*:\s*false/);
    const ts = JSON.parse(readFileSync(join(ROOT, 'node_modules/typescript/package.json'), 'utf8')) as { version: string };
    expect(Number(ts.version.split('.')[0])).toBeGreaterThanOrEqual(5);
  });
});
