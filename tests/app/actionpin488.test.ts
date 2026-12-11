/**
 * 488차: 워크플로의 제3자 액션을 커밋 SHA로 고정(STEP 494차와 같은 꼴) — GitHub 문서 「Secure use reference」(주소는 .runtime/r488/progress.md):
 * 「Pin references to actions to a commit SHA in your workflow files」. 판 태그(@v4)는 옮겨질 수 있어 같은 워크플로가 다른 코드를 돌릴 수 있다.
 * .github/workflows 아래 모든 워크플로의 `uses:` 가운데 GitHub이 만든 `actions/*`와 저장소 안 액션(`./`)을 뺀 제3자는 40자 커밋 SHA와 `# v판` 덧말만 둔다.
 * 대조: 제3자 uses가 하나 이상 있다(셈이 비어 통과하지 않게 — 배포의 gh-pages 올리기). `actions/*`는 범위 밖(판 태그 그대로).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIR = resolve(__dirname, '../../.github/workflows');
const FILES = readdirSync(DIR)
  .filter((f) => /\.ya?ml$/.test(f))
  .sort();
/** [파일, 줄 번호, uses 값(덧말 포함)] */
const USES: [string, number, string][] = FILES.flatMap((f) =>
  readFileSync(join(DIR, f), 'utf8')
    .split('\n')
    .flatMap((line, i): [string, number, string][] => {
      const m = /^\s*(?:-\s+)?uses:\s*(.+?)\s*$/.exec(line);
      return m ? [[f, i + 1, m[1]!]] : [];
    }),
);
/** 제3자 uses(GitHub의 actions/*·저장소 안 ./ 빼고) */
const THIRD = USES.filter(([, , u]) => !u.startsWith('actions/') && !u.startsWith('./'));
/** 소유자/저장소(/경로)@40자 커밋 SHA # v판 */
const PINNED = /^[\w.-]+\/[\w.-]+(?:\/[\w./-]+)?@[0-9a-f]{40} # v\d+\.\d+\.\d+$/;

describe('488차 워크플로 제3자 액션 — 커밋 SHA 고정(판 덧말)', () => {
  it('대조: 제3자 uses가 있다 — 배포의 gh-pages 올리기 하나', () => {
    expect(THIRD.map(([f, , u]) => `${f} ${u.split('@')[0]}`)).toEqual(['deploy.yml peaceiris/actions-gh-pages']);
  });

  it.each(THIRD)('%s:%i %s — 40자 커밋 SHA와 판 덧말', (_f, _n, u) => {
    expect(u).toMatch(PINNED);
  });

  it('배포 올리기는 v4.1.0 태그의 커밋(gh api로 확인한 값)', () => {
    expect(THIRD.find(([, , u]) => u.startsWith('peaceiris/'))?.[2]).toBe('peaceiris/actions-gh-pages@84c30a85c19949d7eee79c4ff27748b70285e453 # v4.1.0');
  });
});
