/**
 * 357차 (B) CI: 병합 직후 배포 판정 감사(NC 343·STEP 354·DWG 465차와 같은 주제 — 표 .runtime/r357/deploy-table.md).
 * main 배포 시험 조각 첫 단계(315차 — PR이 같은 트리에서 조각 다섯을 통과했으면 받기·설치·vitest를 건너뜀)는 commits/{sha}/pulls(커밋 ↔ PR 연결)로 병합 PR을 찾는데,
 * 스쿼시 병합 직후에는 그 연결이 몇 초 늦게 차 먼저 물은 조각이 빈 목록으로 시험을 다 돌았다(347~356차 main 배포 10 가운데 3 · 조각 50 가운데 5 — 모두
 * 「no pull request merged into main」, push 뒤 3~5초에 물은 조각; deploy가 19~29초 더 기다림). 고친 꼴(NC 343·STEP 347 꼴 대체 길):
 * ① 첫 길이 비면 커밋 글(env HEAD_MESSAGE — run 글에 식으로 넣지 않음, 셸 주입 막기) 첫 줄 끝 (#N)의 숫자만 받아 pulls/N을 읽고,
 * ② 병합됨·기준 main·병합 커밋 = 이 커밋일 때만 그 머리로 같은 판정(트리 같음·조각 다섯 통과)을 잇는다 — 첫 길의 merge_commit_sha 확인(315차)은 그대로,
 * ③ 판정할 수 없으면(글에 (#N) 없음·조건 밖 PR·API 실패) 전처럼 까닭 한 줄과 함께 시험을 다 돈다.
 * 소스 글 + 셸 조각을 가짜 gh(시스템 jq로 --jq 거르개 — a11yprefs315 꼴)로 돌려 본다. 작업 요약·출력·부른 기록은 이 시험이 만든 임시 폴더 안 파일(공용 규칙 26번).
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const FILE = readFileSync(join(ROOT, '.github/workflows/deploy.yml'), 'utf8');
const STEP = 'Check whether a pull request already passed these test shards on this tree';

/** 작업 하나의 글(다음 작업 머리 앞까지 — a11yprefs315 꼴) */
function job(text: string, name: string): string {
  const i = text.indexOf(`\n  ${name}:\n`);
  const rest = i < 0 ? '' : text.slice(i + 1);
  const j = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
  return j < 0 ? rest : rest.slice(0, j + 2);
}
const steps = job(FILE, 'test')
  .split(/\n(?= {6}- (?:name|uses|run):)/)
  .slice(1);
const step = steps.find((s) => s.includes(`- name: ${STEP}\n`)) ?? '';
/** run: | 몸통(10칸 들여 씀을 걷음) */
const script = step
  .split('\n')
  .slice(step.split('\n').findIndex((l) => /^ {8}run: \|$/.test(l)) + 1)
  .filter((l) => /^ {10}/.test(l) || l === '')
  .map((l) => l.slice(10))
  .join('\n');

describe('357차 (B) 병합 직후 배포 판정 — 연결이 늦으면 커밋 글 (#N)의 PR로 같은 조건을 본다', () => {
  it('소스: 커밋 글은 env로만 · run 글에 식 0 · 첫 길의 merge_commit_sha 확인 그대로 · 대체 길은 병합됨·main·병합 커밋 = 이 커밋 · 판정 실패 길 그대로', () => {
    const bad: string[] = [];
    if (!step || !script) bad.push(`test 작업에 「${STEP}」 단계·셸 몸통 없음`);
    if (!step.includes('          HEAD_MESSAGE: ${{ github.event.head_commit.message }}\n')) bad.push('판정 단계 env에 HEAD_MESSAGE(커밋 글) 없음');
    if (script.includes('${{')) bad.push('run 글에 ${{ }} 식 — 커밋 글 등 바깥 글은 env로만');
    // 커밋 글은 숫자만 뽑는 한 줄에서만 읽는다(따옴표 안 — 글 그대로 셸이 풀지 않음)
    const uses = script.split('\n').filter((l) => l.includes('HEAD_MESSAGE'));
    if (uses.length !== 1 || !uses[0]!.includes(`n=$(printf '%s\\n' "$HEAD_MESSAGE" | sed -n '1s/.*(#\\([0-9][0-9]*\\))$/\\1/p')`)) bad.push(`커밋 글 읽는 줄 ${uses.length}: ${uses.join(' | ')}`);
    // 워크플로 전체에서 커밋 글을 run 글에 식으로 넣는 자리 0 — 이 단계 env 한 줄과 올리기 액션 입력(with: commit_message — 셸 밖)뿐
    const heads = FILE.split('\n').filter((l) => l.includes('head_commit'));
    const keys = heads.map((l) => /^ {10}([A-Za-z_]+): /.exec(l)?.[1] ?? l.trim());
    if (keys.join(' ') !== 'HEAD_MESSAGE commit_message') bad.push(`head_commit 줄 ${heads.length}: ${heads.join(' | ')}`);
    for (const k of [
      '.merge_commit_sha == env.GITHUB_SHA',
      `if [ -z "$head" ]; then`,
      `pr=$(gh api "$api/pulls/$n" --jq '[(.merged_at != null), .base.ref, .merge_commit_sha, .head.sha] | map(tostring) | join(" ")' || true)`,
      `case "$pr" in "true main $GITHUB_SHA "*) head=\${pr##* } ;; esac`,
      'why="no pull request merged into main as $GITHUB_SHA"',
    ])
      if (!script.includes(k)) bad.push(`셸에 「${k}」 없음`);
    // 대체 길은 판정(why) 앞, 까닭이 있으면 proven 없이 끝(시험을 다 돎)
    const at = (s: string): number => script.indexOf(s);
    if (!(at('pulls/$n') < at('why=""') && at('exit 0') < at('echo "proven=true"'))) bad.push('차례: 대체 길 → 판정 → 까닭이면 exit 0 → proven');
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('셸(가짜 gh): 연결이 비어도 (#N) PR이 조건에 맞으면 건너뜀 · 첫 길이 찼으면 PR 글을 읽지 않음 · (#N) 없음·열린 PR·develop·다른 병합 커밋·API 실패는 다 돎 · 커밋 글 속 셸 글은 풀리지 않음', () => {
    const bad: string[] = [];
    const dir = mkdtempSync(join(tmpdir(), 'provenmerge357-'));
    const MAIN = 'a1'.repeat(20);
    const HEAD = 'b2'.repeat(20);
    /** 가짜 gh api: 길에 따라 그 JSON을 시스템 jq로 --jq 거르개에 넣는다(gh --jq처럼 날 글자) — FAIL_ON 조각이 든 길은 실패 */
    const fakes = `
gh() {
  local path="" filter="" body=""
  echo "$*" >> "$CALLS"
  while [ $# -gt 0 ]; do
    case "$1" in
      api) ;;
      --jq) filter="$2"; shift ;;
      *) path="$1" ;;
    esac
    shift
  done
  if [ -n "$FAIL_ON" ]; then
    case "$path" in *"$FAIL_ON"*) echo "gh: HTTP 502" >&2; return 1 ;; esac
  fi
  case "$path" in
    */commits/*/pulls) body="$PULLS" ;;
    */pulls/*) body="$PR" ;;
    */git/commits/"$GITHUB_SHA") body="$TREE_MAIN" ;;
    */git/commits/*) body="$TREE_HEAD" ;;
    */check-runs*) body="$CHECKS" ;;
    *) return 1 ;;
  esac
  printf '%s' "$body" | jq -r "$filter"
}
`;
    const pr = (o: Record<string, unknown> = {}): Record<string, unknown> => ({ number: 403, merged_at: '2026-12-05T00:00:00Z', merge_commit_sha: MAIN, base: { ref: 'main' }, head: { sha: HEAD }, ...o });
    const FIVE = [1, 2, 3, 4, 5].map((k) => ({ name: `test (${k}/5)`, conclusion: 'success' }));
    const runs = (list: { name: string; conclusion: string }[]): string => JSON.stringify({ check_runs: [...list, { name: 'validate-mobile', conclusion: 'success' }] });
    const tree = (sha: string): string => JSON.stringify({ tree: { sha } });
    const MSG = '[🐛 fix] 초점 복귀(357차) (#403)\n\n* 본문 줄(#9)\n\nCo-Authored-By: 누군가';
    let k = 0;
    const run = (env: { pulls: unknown[]; msg: string; pr?: unknown; headTree?: string; checks?: string; failOn?: string }): { code: number | null; out: string; output: string; summary: string; calls: string[] } => {
      const f = (x: string): string => join(dir, `${x}-${++k}`);
      const files = { calls: f('calls'), output: f('output'), summary: f('summary') };
      const r = spawnSync('bash', ['-e', '-o', 'pipefail', '-c', fakes + script], {
        cwd: dir,
        encoding: 'utf8',
        env: {
          PATH: process.env.PATH,
          GITHUB_REPOSITORY: 'owner/repo',
          GITHUB_SHA: MAIN,
          SHARDS: '5',
          HEAD_MESSAGE: env.msg,
          PULLS: JSON.stringify(env.pulls),
          PR: JSON.stringify(env.pr ?? pr()),
          TREE_MAIN: tree('c3'.repeat(20)),
          TREE_HEAD: tree(env.headTree ?? 'c3'.repeat(20)),
          CHECKS: env.checks ?? runs(FIVE),
          FAIL_ON: env.failOn ?? '',
          CALLS: files.calls,
          GITHUB_OUTPUT: files.output,
          GITHUB_STEP_SUMMARY: files.summary,
        },
      });
      const here = new Set(readdirSync(dir));
      const got = (p: string): string => (here.has(p.slice(dir.length + 1)) ? readFileSync(p, 'utf8').trim() : '');
      const calls = got(files.calls);
      return { code: r.status, out: (r.stdout + r.stderr).trim(), output: got(files.output), summary: got(files.summary), calls: calls ? calls.split('\n') : [] };
    };
    const skipped = (r: ReturnType<typeof run>): boolean => r.code === 0 && r.output === 'proven=true' && r.summary.startsWith(`Test shard skipped: pull request head ${HEAD} passed all 5 test shards`);
    const runsAll = (r: ReturnType<typeof run>, why: RegExp): boolean => r.code === 0 && r.output === '' && why.test(r.summary) && r.summary.split('\n').length === 1;
    const say = (what: string, r: ReturnType<typeof run>): string => `${what}: 끝 ${r.code} · 출력 「${r.output}」 · 요약 「${r.summary}」 · 부름 ${r.calls.length}(${r.calls.map((c) => c.replace(/^api repos\/owner\/repo\//, '').replace(/ --jq .*$/, '')).join(', ')}) · ${r.out}`;
    const NONE = /^Test shard runs: no pull request merged into main as /;
    try {
      // 1. 연결이 늦어 빈 목록 — 커밋 글 첫 줄 끝 (#403)의 병합 PR로 잇는다(부름 다섯: 연결·PR·트리 둘·검사)
      let r = run({ pulls: [], msg: MSG });
      if (!skipped(r) || r.calls.length !== 5 || !r.calls[1]!.startsWith('api repos/owner/repo/pulls/403 ')) bad.push(say('대체 길', r));
      // 2. 연결이 찼으면 PR 글을 읽지 않는다(315차 길 그대로 — 부름 넷)
      r = run({ pulls: [pr()], msg: MSG });
      if (!skipped(r) || r.calls.length !== 4 || r.calls.some((c) => c.includes('/pulls/'))) bad.push(say('첫 길', r));
      // 3~4. 커밋 글에서 PR 번호를 읽지 못함(직접 push·첫 줄 끝이 (#N)이 아님 — 본문 줄의 (#9)는 보지 않는다) → 부름 하나, 다 돎
      for (const [what, msg] of [
        ['(#N) 없음', '직접 고친 글'],
        ['첫 줄 끝이 아님', '제목 (#403) 뒤 글\n\n본문 (#9)'],
        ['빈 글', ''],
      ] as const) {
        r = run({ pulls: [], msg });
        if (!runsAll(r, NONE) || r.calls.length !== 1) bad.push(say(what, r));
      }
      // 5~8. PR이 조건 밖·읽기 실패 → 부름 둘, 다 돎(판정 실패면 안전한 쪽 — 시험)
      for (const [what, env] of [
        ['열린 PR', { pr: pr({ merged_at: null }) }],
        ['기준 develop', { pr: pr({ base: { ref: 'develop' } }) }],
        ['다른 커밋으로 병합', { pr: pr({ merge_commit_sha: 'e5'.repeat(20) }) }],
        ['PR 글 읽기 실패(502)', { failOn: '/pulls/403' }],
      ] as const) {
        r = run({ pulls: [], msg: MSG, ...env });
        if (!runsAll(r, NONE) || r.calls.length !== 2) bad.push(say(what, r));
      }
      // 9~10. 대체 길로 찾은 머리도 같은 판정(트리 다름·조각 하나 실패면 다 돎)
      r = run({ pulls: [], msg: MSG, headTree: 'd4'.repeat(20) });
      if (!runsAll(r, /^Test shard runs: tree .* is not the pull request head .* tree /)) bad.push(say('대체 길 · 트리 다름', r));
      r = run({ pulls: [], msg: MSG, checks: runs([...FIVE.slice(0, 4), { name: 'test (5/5)', conclusion: 'failure' }]) });
      if (!runsAll(r, /passed 4 of 5 test shards$/)) bad.push(say('대체 길 · 조각 하나 실패', r));
      // 11. 커밋 글 속 셸 글(명령 치환·백틱·세미콜론)은 풀리지 않는다 — 숫자만 받아 같은 판정, 임시 폴더에 새 파일 0
      const before = readdirSync(dir).length;
      r = run({ pulls: [], msg: '$(touch PWNED) `touch PWNED2`; touch PWNED3 (#403)' });
      const made = readdirSync(dir).filter((x) => x.startsWith('PWNED'));
      if (!skipped(r) || made.length || readdirSync(dir).length - before !== 3) bad.push(`${say('셸 글', r)} · 새 파일 ${made.join(',')}`);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});
