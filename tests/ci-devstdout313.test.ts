/**
 * 313차 #359 CI 실패 뒤 재발 막기(공용 4번): 시험이 자식 셸(spawnSync·exec)에 넘기는 경로로 표준 입출력 장치 파일(/dev 아래 stdout·stderr·tty)을 쓰지 않는다.
 * offline313 시험이 작업 요약(GITHUB_STEP_SUMMARY)을 표준 출력 장치 파일로 주었더니 로컬 터미널에서는 통과하고 GitHub 러너에서는 vitest가 띄운 자식 셸이
 * 그것을 열지 못해(「No such device or address」 — 러너의 표준 출력은 터미널이 아님) 시험 조각 3/5가 실패했다. 셸 결과는 그 시험이 만든 임시 폴더 안 파일
 * (os.tmpdir() 아래 mkdtemp — 끝에 지움)이나 spawnSync가 돌려주는 stdout·stderr로 받는다.
 * tests/ 아래 글 파일(.ts·.mts·.mjs·.js)을 모두 읽어 그 경로 글자가 있으면 어긴 파일:줄 목록 전체를 메시지로 낸다(이 파일은 글자를 이어 만들어 스스로 걸리지 않는다).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const TESTS = resolve(__dirname);
/** 찾는 경로 글자(이 파일 글에 통째로 두지 않는다) */
const DEVICES = ['stdout', 'stderr', 'tty'].map((d) => `/dev/${d}`);

describe('313차 tests/ 가드 — 자식 셸에 표준 입출력 장치 파일 경로를 넘기지 않는다(GitHub 러너에서 열리지 않음)', () => {
  it('tests/ 아래 글 파일에 /dev 아래 stdout·stderr·tty 경로 글자 0', () => {
    const files = (readdirSync(TESTS, { recursive: true }) as string[]).filter((f) => /\.(ts|mts|mjs|js)$/.test(f)).map((f) => f.split(sep).join('/'));
    const bad: string[] = [];
    for (const f of files) {
      const lines = readFileSync(join(TESTS, f), 'utf8').split('\n');
      lines.forEach((l, i) => {
        for (const d of DEVICES) if (l.includes(d)) bad.push(`tests/${f}:${i + 1}: ${d} — 임시 폴더 안 파일이나 spawnSync의 stdout·stderr로`);
      });
    }
    // 시험 틀: 훑은 파일 수(이 가드와 offline313이 들어 있어야)
    expect(files.filter((f) => /(^|\/)(ci-devstdout313|offline313)\.test\.ts$/.test(f)).length, '훑은 파일에 이 가드·offline313이 없음').toBe(2);
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
