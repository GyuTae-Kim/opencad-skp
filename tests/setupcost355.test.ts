/**
 * 355차 (B) CI: 시험 안 무거운 준비 되풀이 감사(NC 341·STEP 352·DWG 463차와 같은 주제 — 공통 기준 (B)).
 * 시험 파일이 시험마다(시험 몸·beforeEach) 같은 읽기 전용 준비(소스 글 읽기·예제 바이트·해석 결과)를 되풀이하면 파일 시간이 는다.
 * 셈(.runtime/r355/setup-table.md): 무게표 파일 250·상위 20이 합의 41.4%. 시험마다 놓인 읽기 전용 준비가 있는 파일 2 — kbd(src 글 읽기 —
 * 로컬 되풀이 몫 18 ms, 시험 시간 3.70 s의 0.5%)·filenames(0.7 ms) — 둘 다 파일 시간 −10% 밑이라 고친 파일 0·무게표 바꿈 0.
 * 시간은 시험 대상이 쥔다: kbd 나무 「더 보기」 4,000줄 3.0 s, mfc 잘라 읽기 퍼즈 셋 2.17 s(해석은 시험마다 다른 명세), sweep CLI 자식,
 * uilang 꼴은 앱·번역층(바뀌는 상태 — 354차 격리대로 시험마다 새로)·언어마다 다른 예제 바이트.
 * 지키는 것(재발 막기): 무게표 상위 20 파일마다 시험마다 도는 덩이(시험 몸·beforeEach) 안에서 src·site 글을 readFileSync로 읽는 자리 수가 표(SEEN) 이하 —
 * 늘면 읽기 전용 글은 모듈 위·beforeAll에서 한 번 읽고(단언·기대 값·시험 수 그대로), 표에 없는 파일은 0. 상위 20 안 표 줄이 지금 셈과 다르면 표를 고친다.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const weights = JSON.parse(readFileSync(join(ROOT, 'tests/shard-weights.json'), 'utf8')) as Record<string, number>;
/** 무게표 상위 20(같은 무게는 이름 차례) */
const TOP = Object.entries(weights)
  .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
  .slice(0, 20)
  .map(([f]) => f);
/**
 * 355차 셈: 시험마다 도는 덩이 안 src·site 글 읽기 자리. kbd·filenames는 시험마다 다른 소스 줄을 보는 정적 시험(되풀이 몫 파일 시간 1% 밑 — 둠),
 * sweep·biglist352는 한 시험 한 자리(되풀이 아님). 370차 무게표로 상위 20에 든 measure는 시험마다 다른 app.ts·measure.ts 줄을 보는 정적 시험 셋(250 KB 안팎 읽기 셋 — 파일 시간 1% 밑 — 둠)
 */
const SEEN: Record<string, number> = {
  'tests/app/kbd.test.ts': 20,
  'tests/app/filenames.test.ts': 3,
  'tests/app/measure.test.ts': 3,
  'tests/sweep.test.ts': 1,
  'tests/app/biglist352.test.ts': 1,
};

/** 시험마다 도는 덩이(시험 몸·beforeEach — 줄 끝 여는 괄호부터 같은 들여쓰기의 닫는 괄호까지) 안에서 src·site 글을 readFileSync로 읽는 줄 수(주석 줄 빼고) */
function perTestReads(text: string): number {
  const open: string[] = [];
  let n = 0;
  for (const line of text.split('\n')) {
    while (open.length && line.startsWith(`${open.at(-1)}}`)) open.pop();
    const t = line.trim();
    if (open.length && !/^(\/\/|\*|\/\*)/.test(t) && /readFileSync\([^)]*['"`](?:\.\.\/)*(?:src|site)\//.test(line)) n++;
    const m = /^(\s*)(?:if \([^)]*\) )?(?:(?:it|test)(?:\.\w+)*(?:\([^)]*\))?|beforeEach)\(/.exec(line);
    if (m && /\{\s*$/.test(line.replace(/\s*\/\/.*$/, ''))) open.push(m[1]!);
  }
  return n;
}

describe('355차 (B) 시험 안 무거운 준비 되풀이', () => {
  it('무게표 상위 20 — 시험마다 도는 덩이 안 src·site 글 읽기 자리가 표 이하(표 밖 파일 0), 상위 20 안 표 줄은 지금 셈 그대로', () => {
    const bad: string[] = [];
    const got: Record<string, number> = {};
    for (const f of TOP) {
      const n = perTestReads(readFileSync(join(ROOT, f), 'utf8'));
      if (n) got[f] = n;
      if (n > (SEEN[f] ?? 0)) bad.push(`${f}: 시험마다 src·site 글 읽기 ${n}자리 — 표 ${SEEN[f] ?? 0}(읽기 전용 글은 모듈 위·beforeAll에서 한 번)`);
    }
    for (const [f, n] of Object.entries(SEEN)) if (TOP.includes(f) && got[f] !== n) bad.push(`표의 ${f} ${n} — 지금 ${got[f] ?? 0}(표를 고친다)`);
    expect(TOP).toHaveLength(20);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('셈 틀 확인: 시험 몸·beforeEach 안 읽기는 세고, 모듈 위·beforeAll·describe 몸·주석·한 줄 시험은 세지 않는다', () => {
    const R = "readFileSync(resolve(__dirname, '../../src/app/app.ts'), 'utf8')";
    const sample = [
      `const top = ${R};`,
      'beforeAll(() => {',
      `  once = ${R};`,
      '});',
      'beforeEach(() => {',
      `  each = ${R};`,
      '});',
      "describe('d', () => {",
      `  const css = ${R};`,
      "  it('a', () => {",
      `    const app = ${R};`,
      `    // ${R}`,
      '    expect(app).toBeTruthy();',
      '  });',
      `  it('b', () => expect(${R}).toBeTruthy());`,
      `  const after = ${R};`,
      '});',
    ].join('\n');
    expect(perTestReads(sample)).toBe(2);
  });
});
