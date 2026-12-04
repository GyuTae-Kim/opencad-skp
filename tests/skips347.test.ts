/**
 * 347차 (B): 건너뛰는 시험 감사(NC 333차와 같은 주제) — CI가 초록인데 실제로는 돌지 않은 시험이 없게.
 * 346차 PR 실행(47289251941) 조각 다섯: Test Files 48씩 = 240 = 추적 시험 파일 240, Tests 2,057 passed · skipped 1(inp302 큰 모형 재기 — 아래 표) · todo 0.
 * 정적 판정(tests/ 아래 .ts — 글 안 낱말은 빼고 줄로 셈):
 * ① 집중 실행 표시(only) 0 — vitest 4.1 기본 allowOnly는 !isCI라 CI에서는 실패하지만 로컬 끝 묶음은 조용히 나머지를 건너뛴다(설정에 allowOnly를 두지 않는다).
 * ② 건너뛰기·조건 실행·할 일·실패 기대 표시는 아래 표와 같다(파일·표시·조건·까닭).
 * ③ 시험 몸 바로 안의 조건부 이른 return은 바로 앞 세 줄에 같은 이름의 expect가 있는 형 좁힘뿐(조건이 거짓이면 조용히 통과하는 갈래 0 — NC offline299 꼴).
 * ④ 파일 있음·환경 조건 안에만 단언이 든 줄은 바로 앞 두 줄에 그 있음을 단언한 것뿐.
 * ⑤ it 없는 시험 파일·describe 0(uilang214·214b는 uilang214.cases.ts 함수가 it을 등록), ⑥ vite 설정 include 밖 시험 꼴 파일 0.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
/** tests/ 아래 .ts 파일(경로 — tests/…) */
function files(dir = 'tests'): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(`${dir}/${e.name}`) : /\.[cm]?[jt]sx?$/.test(e.name) ? [`${dir}/${e.name}`] : [],
  );
}
const ALL = files();
const TESTS = ALL.filter((f) => f.endsWith('.test.ts'));
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');
/** 줄의 글 조각(따옴표·백틱 안)을 비운다 — 글 안 낱말(「… return;」·표시 이름)을 줄로 세지 않게 */
const code = (line: string): string => line.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''");
const comment = (line: string): boolean => /^\s*(\/\/|\*|\/\*)/.test(line);
const indent = (line: string): number => /^\s*/.exec(line)![0].length;
const MARK = /\b(it|test|describe|bench)\.(skip|todo|only|skipIf|runIf|fails)\b/;

/** ② 건너뛰기·조건 실행 표: 파일 · 표시 · 조건 · 까닭 */
const MARKED: [file: string, mark: string, cond: string, why: string][] = [
  ['tests/app/inp302.test.ts', ['describe', 'runIf'].join('.'), 'BIG = !!process.env.INP302_BIG', '큰 모형 입력 시간 재기(콘솔 표) — 저부하로 CI·끝 묶음은 건너뛴다(302차)'],
];

describe('347차 (B) 건너뛰는 시험', () => {
  it('① only 0 · ② 건너뛰기·조건 실행 표시는 표와 같다 · vite 설정에 allowOnly 없음', () => {
    const marks = TESTS.flatMap((f) =>
      read(f)
        .split('\n')
        .flatMap((l) => (comment(l) ? [] : [...code(l).matchAll(new RegExp(MARK.source, 'g'))].map((m) => [f, m[0]!] as const))),
    );
    expect(marks.filter(([, m]) => m.endsWith('.only'))).toEqual([]);
    expect(marks.map(([f, m]) => `${f} ${m}`)).toEqual(MARKED.map(([f, m]) => `${f} ${m}`));
    for (const [f, , cond] of MARKED) expect(read(f), f).toContain(cond);
    expect(read('vite.config.ts')).not.toMatch(/allowOnly/);
  });

  it('③ 시험 몸 바로 안 조건부 이른 return은 바로 앞 expect의 형 좁힘뿐 · ④ 있음·환경 조건 안 단언은 앞에서 있음을 단언', () => {
    const bad: string[] = [];
    let narrowed = 0;
    for (const f of TESTS) {
      const lines = read(f).split('\n');
      lines.forEach((l, i) => {
        const c = code(l);
        if (!comment(l) && /^\s*if \(.*\)\s*return\b/.test(c)) {
          // 감싼 블록 여는 줄(if·for·while·else·try는 더 위로)
          let ind = indent(l);
          let opener = '';
          for (let j = i - 1; j >= 0; j--) {
            const t = lines[j]!;
            if (!t.trim() || indent(t) >= ind) continue;
            if (/^\s*(\}\s*)?(if|for|while|else|try|catch)\b/.test(t)) {
              ind = indent(t);
              continue;
            }
            opener = t;
            break;
          }
          if (/^\s*(it|test)(\.\w+)?\(/.test(opener)) {
            const v = /if \(\s*!?\(?([\w$]+)/.exec(c)?.[1];
            const prev = lines.slice(Math.max(0, i - 3), i).join('\n');
            if (v && prev.includes('expect(') && prev.includes(v)) narrowed++;
            else bad.push(`③ ${f}:${i + 1} ${l.trim().slice(0, 100)}`);
          }
        }
        const cond = /^\s*if \((existsSync\(([^)]*)\)|process\.env\.\w+)/.exec(c);
        if (!comment(l) && cond && /expect\(|\.see\(/.test(lines.slice(i, i + 3).join('\n'))) {
          const prev = lines.slice(Math.max(0, i - 2), i).join('\n');
          if (!(cond[2] && prev.includes(`existsSync(${cond[2]})`) && /expect\(|\.see\(/.test(prev))) bad.push(`④ ${f}:${i + 1} ${l.trim().slice(0, 100)}`);
        }
      });
    }
    expect(bad).toEqual([]);
    // 347차 셈: measure.test의 expect(res?.kind).toBe(…) 뒤 형 좁힘 12(줄면 표를 다시 본다 — 늘면 새 좁힘도 앞에서 단언하는지 이 셈이 본다)
    expect(narrowed).toBeGreaterThanOrEqual(12);
  });

  it('⑤ it 없는 시험 파일·describe 0 · ⑥ include 밖 시험 꼴 파일 0(추적 시험 파일 수 = CI 조각 합)', () => {
    const bad: string[] = [];
    for (const f of TESTS) {
      const text = read(f);
      const lines = text.split('\n');
      const registers = /^\s*(it|test)(\.\w+)?(\.each\([^)]*\))?\(/m.test(text) || /\b(it|test)\.each\(/.test(text);
      const viaCases = /from '\.\/[\w-]+\.cases'/.test(text);
      if (!registers && !viaCases) bad.push(`⑤ it 없음 ${f}`);
      lines.forEach((l, i) => {
        if (comment(l) || !/^\s*describe(\.\w+)?(\([^)]*\))?\(/.test(l)) return;
        let j = i + 1;
        while (j < lines.length && !(indent(lines[j]!) === indent(l) && /^\s*\}\)/.test(lines[j]!))) j++;
        if (!/^\s*(it|test)(\.\w+)?(\([^)]*\))?\(/m.test(lines.slice(i + 1, j).join('\n'))) bad.push(`⑤ it 없는 describe ${f}:${i + 1}`);
      });
    }
    // 시험 꼴 이름(.test·.spec)은 모두 include 「tests/**/*.test.ts」에 든다
    expect(read('vite.config.ts')).toContain("include: ['tests/**/*.test.ts'],");
    for (const f of ALL) if (/\.(test|spec)\.[cm]?[jt]sx?$/.test(f) && !f.endsWith('.test.ts')) bad.push(`⑥ include 밖 ${f}`);
    expect(bad).toEqual([]);
    // 346차 CI 조각 합 240(48 × 5) — 시험 파일이 늘면 같이 는다(셈이 줄면 조각이 파일을 잃은 것인지 본다)
    expect(TESTS.length).toBeGreaterThanOrEqual(240);
  });
});
