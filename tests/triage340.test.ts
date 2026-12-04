/**
 * 340차 (B) CI: 러너 잃음·배정 없음 가르기(NC 326차 꼴 — ci.yml `triage` 작업 「sort failed shards」).
 * 시험 조각이 러너를 받지 못하거나(러너 이름 빔) 러너가 보고를 멈춰(실패한 단계 없이 끊김) 끝나면 335차 「Note a cancelled test shard」(그 작업 안 단계)는 돌지 못해
 * 실행 요약이 빈다 — 리드가 작업 목록을 손으로 열어 「코드 무관 → 실패한 조각만 다시」를 판단해야 했다(12-04 NC #370).
 * 그래서 조각 뒤 작업 하나가 실패·취소된 조각만 갈라 실행 요약에 한 줄씩 적는다: no runner(러너 이름 빔)·setup(준비 단계)·cancelled(시간 제한·실행 취소)·
 * test(시험 단계)·runner lost(실패·취소 단계 없음)·steps not listed yet(끝내 단계 0)·other. no runner·runner lost·setup만 경고(코드 무관 — 실패한 조각만 다시).
 * 12-04 리드 바로잡음·덧고침(NC 8d267cb): 작업 목록 API는 끝난 작업의 단계와 단계 결론을 늦게 채운다 — 단계 0(러너 이름 있음)이나 실패 단계 없음(runner lost)이면
 * RETRY_PAUSE초 두고 두 번까지 더 받는다(늘 유한). 끝내 단계 0이면 steps not listed yet(경고·「not the code」·「re-run」 없음), 끝내 runner lost면 그때 경고.
 * (ㄱ) 워크플로 글: 작업 차례·needs·if 세 조건·러너·제한·권한(actions: read만)·체크아웃·npm·uses 없음·단계 하나(continue-on-error)·준비·알림 단계 이름이 ci.yml 시험 작업의 실제 단계 이름.
 * (ㄴ) run: 블록을 꺼내 가짜 gh(셸 함수 — 부를 때마다 F_JOBS_n 응답을 시스템 jq로 --jq 거름, 502 흉내)·가짜 sleep으로 실제 셸을 돌려 갈래·경고 수·부른 수·쉼 수를 본다.
 * 작업 요약은 이 시험이 만든 임시 폴더 안 파일로(끝에 지움 — 공용 26번). 지난 실행 표: .runtime/r340/runs-table.md.
 * 341차(NC 327차 (ㄹ)): npm ci에 `--no-audit --no-fund`를 달아 단계 이름이 「Run npm ci --no-audit --no-fund」 — 준비 단계 판정을 글자 같음(IN)에서 앞부분 맞춤
 * (startswith("Run npm ci"))으로 바꿨다(깃발 단 이름·옛 이름 모두 setup). 워크플로 npm ci 자리는 tests/npmci341.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8');

/** 어긴 것 목록(시험이 어긴 것 전체를 메시지로 낸다) */
function checker(): { see(what: string, ok: boolean): void; bad: string[] } {
  const bad: string[] = [];
  return { bad, see: (what, ok) => void (ok || bad.push(what)) };
}
/** 작업 하나의 글(다음 작업 머리 앞까지 — offline313 꼴) */
const job = (text: string, name: string): string => {
  const i = text.indexOf(`\n  ${name}:\n`);
  if (i < 0) return '';
  const rest = text.slice(i + 1);
  const j = rest.slice(1).search(/\n {2}[a-z][\w-]*:\n/);
  return j < 0 ? rest : rest.slice(0, j + 2);
};
/** 작업 글 → 단계 글(「      - 」 머리마다) */
const stepsOf = (t: string): string[] => t.split(/\n(?= {6}- )/).slice(1);
/** 단계 글 → GitHub 작업 목록의 단계 이름(name을 두면 그 이름, 없으면 「Run <uses·한 줄 run>」 — 조각 번호 식은 N) */
const apiName = (s: string): string => {
  const name = /^ {6}- name: (.+)$|^ {8}name: (.+)$/m.exec(s);
  if (name) return (name[1] ?? name[2])!.trim();
  const cmd = /^ {6}- (?:uses|run): (.+)$/m.exec(s)?.[1]?.trim() ?? '?';
  return `Run ${cmd.replace('${{ matrix.shard }}', 'N')}`;
};

const ci = read('.github/workflows/ci.yml');
const test = job(ci, 'test');
const triage = job(ci, 'triage');
const tsteps = stepsOf(triage);
const step = tsteps[0] ?? '';
/** run: | 몸통(10칸 들여 씀을 걷음) */
const script = step
  .split('\n')
  .slice(step.split('\n').findIndex((l) => /^ {8}run: \|$/.test(l)) + 1)
  .filter((l) => /^ {10}/.test(l) || l === '')
  .map((l) => l.slice(10))
  .join('\n');
const envOf = (k: string): string | null => new RegExp(`\\n {10}${k}: ([^\\n]+)\\n`).exec(`${step}\n`)?.[1]?.trim() ?? null;
/** 거르개 안 IN(...) 이름 목록(첫 이름으로 고른다) */
const inList = (first: string): string[] => {
  const m = new RegExp(`IN\\(("${first}"[^)]*)\\)`).exec(script);
  return m ? [...m[1]!.matchAll(/"([^"]+)"/g)].map((x) => x[1]!) : [];
};

describe('340차 (B) ci.yml triage — 워크플로 글', () => {
  it('시험 조각 뒤 작업 하나·needs test·if 세 조건·ubuntu-latest·5분·actions: read만·체크아웃·npm·uses 없음·단계 하나(continue-on-error)·작업 목록 받기', () => {
    const c = checker();
    c.see('ci.yml에 triage 작업 없음', !!triage);
    c.see('triage가 test 뒤가 아님', ci.indexOf('\n  test:\n') >= 0 && ci.indexOf('\n  test:\n') < ci.indexOf('\n  triage:\n'));
    c.see('작업 이름이 sort failed shards가 아님', /\n {4}name: sort failed shards\n/.test(triage));
    c.see('needs: test가 아님', /\n {4}needs: test\n/.test(triage));
    // 모두 통과면 contains 둘 다 거짓 → 건너뜀(러너 0초) · 새 push·사람이 실행 전체를 취소하면 cancelled() 참 → 돌지 않음 · 조각 실패나 그 조각만 끊김이면 돈다
    c.see('if 세 조건이 아님', triage.includes("\n    if: ${{ !cancelled() && (contains(needs.*.result, 'failure') || contains(needs.*.result, 'cancelled')) }}\n"));
    c.see('runs-on: ubuntu-latest가 아님', /\n {4}runs-on: ubuntu-latest\n/.test(triage));
    c.see('작업 timeout-minutes 5가 아님', /\n {4}timeout-minutes: 5\n/.test(triage));
    c.see('권한이 actions: read 하나가 아님', /\n {4}permissions:\n {6}actions: read\n {4}steps:\n/.test(triage) && (triage.match(/^ {6}[a-z-]+: (?:read|write|none)$/gm)?.length ?? 0) === 1);
    // 셸 몸통 밖(작업·단계 열쇠 — 주석 빼고)에 체크아웃·npm·uses 없음, 셸 몸통은 단계 이름을 거르기만 하고 npm·npx·git을 부르지 않는다
    const keys = triage
      .split('\n')
      .filter((l) => !/^ {10}/.test(l) && !/^\s*#/.test(l))
      .join('\n');
    c.see('체크아웃·setup-node·npm·npx·uses가 있음', !/uses:|checkout|setup-node|\bnpm\b|\bnpx\b/.test(keys) && !/^\s*(?:npm|npx|git) /m.test(script));
    c.see(`단계 ${tsteps.length}(하나여야)`, tsteps.length === 1);
    c.see('단계 이름이 Sort the failed test shards가 아님', /^ {6}- name: Sort the failed test shards$/m.test(step));
    c.see('continue-on-error: true 없음(늘 성공 — 알리기만)', /\n {8}continue-on-error: true\n/.test(step));
    c.see('GH_TOKEN 없음', /\n {10}GH_TOKEN: \$\{\{ github\.token \}\}\n/.test(step));
    const pause = Number(envOf('RETRY_PAUSE'));
    c.see(`RETRY_PAUSE ${envOf('RETRY_PAUSE')}(10~20초 — 쉼 셋까지 45초 안팎으로 5분 안)`, pause >= 10 && pause <= 20);
    c.see('이 실행·이 시도의 작업 목록 받기 없음', script.includes('url="repos/$GITHUB_REPOSITORY/actions/runs/$GITHUB_RUN_ID/attempts/$GITHUB_RUN_ATTEMPT/jobs?per_page=100"') && script.includes('gh api "$url" --jq "$sort"'));
    c.see(`gh 부르는 줄 ${script.split(/\bgh api /).length - 1}(처음·한 번 더·늦게 찬 목록 — 셋)`, script.split(/\bgh api /).length - 1 === 3);
    c.see('${{ }} 식이 셸 안에 있음(값은 env로)', !/\$\{\{/.test(script));
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
  });

  it('조각 이름 꼴·준비 단계·알림 단계(continue-on-error)·시험 단계 이름이 ci.yml 시험 작업의 실제 단계 이름과 같다', () => {
    const c = checker();
    const names = stepsOf(test).map(apiName);
    const quiet = stepsOf(test)
      .filter((s) => /\n {8}continue-on-error: true\n/.test(`${s}\n`))
      .map(apiName);
    c.see('조각 이름이 「test (」로 시작하지 않음', /\n {4}name: test \(\$\{\{ matrix\.shard \}\}\/\d\)\n/.test(test) && script.includes('startswith("test (")'));
    // 341차(NC 327차 (ㄹ)): npm ci에 깃발을 달아 단계 이름이 「Run npm ci --no-audit --no-fund」 — 글자 같음(IN)이면 npm ci 실패가 other로 갈려, npm ci는 앞부분 맞춤
    const setup = inList('Set up job');
    c.see(`준비 단계 ${JSON.stringify(setup)}`, JSON.stringify(setup) === JSON.stringify(['Set up job', 'Runner info', 'Run actions/checkout@v5', 'Run actions/setup-node@v5']));
    c.see('npm ci 준비 단계가 앞부분 맞춤(startswith("Run npm ci"))이 아님', /IN\("Set up job"[^)]*\) or startswith\("Run npm ci"\)\) then "setup"/.test(script));
    const vitest = names.findIndex((n) => n.startsWith('Run npx vitest run --shard=N/'));
    c.see(`시험 단계 이름 없음(${JSON.stringify(names)})`, vitest >= 0 && script.includes('startswith("Run npx vitest run")'));
    for (const s of setup.slice(1)) c.see(`준비 단계 「${s}」가 시험 작업에 없거나 시험 단계 뒤`, names.includes(s) && names.indexOf(s) < vitest);
    const npmci = names.filter((n) => n.startsWith('Run npm ci'));
    c.see(`npm ci 단계 ${JSON.stringify(npmci)} — 하나·시험 단계 앞`, npmci.length === 1 && names.indexOf(npmci[0]!) < vitest);
    const skip = inList('Note a failed main deploy');
    c.see(`알림 단계(셈 밖) ${JSON.stringify(skip)} — 시험 작업의 continue-on-error 단계 ${JSON.stringify(quiet)}`, JSON.stringify(skip) === JSON.stringify(quiet) && quiet.length === 3);
    c.see(`셸 가짜 단계 차례가 시험 작업과 다름 ${JSON.stringify(names)}`, JSON.stringify(NAMES(1).slice(1, -3)) === JSON.stringify(names.map((n) => n.replace('N/', '1/'))));
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
  });
});

// ───────────────────────── (ㄴ) 셸 ─────────────────────────

/** GitHub 작업 목록의 조각 단계 이름(Set up job·ci.yml 단계·뒤처리) */
const NAMES = (n: number): string[] => [
  'Set up job',
  'Runner info',
  'Note a failed main deploy',
  'Run actions/checkout@v5',
  'Run actions/setup-node@v5',
  'Audit app bundle packages',
  'Run npm ci --no-audit --no-fund',
  'Run npm run typecheck',
  `Run npx vitest run --shard=${n}/5`,
  'Run npm run test:seo',
  'Run npm run build',
  'Note a cancelled test shard',
  'Post Run actions/setup-node@v5',
  'Post Run actions/checkout@v5',
  'Complete job',
];
type Concl = 'success' | 'failure' | 'cancelled' | 'skipped' | null;
/**
 * 조각 작업 하나: stop 단계 앞은 success, stop은 how, 뒤는 after(끝난 단계는 skipped, 늦게 찬·끊긴 단계는 null). stop이 null이면 단계 0.
 * over는 그 이름 단계만 다른 결론(알림 단계 실패 — continue-on-error)
 */
function shard(n: number, conclusion: 'success' | 'failure' | 'cancelled', stop: string | null, how: Concl, after: Concl = 'skipped', runner = 'GitHub Actions 1000000001', over: Record<string, Concl> = {}): object {
  const names = NAMES(n);
  const at = stop === null ? -1 : names.indexOf(stop.replace('{n}', String(n)));
  const steps =
    stop === null
      ? []
      : names.map((name, i) => {
          const c: Concl = name in over ? over[name]! : i < at ? 'success' : i === at ? how : after;
          return { name, status: c === null ? 'in_progress' : 'completed', conclusion: c, number: i + 1 };
        });
  return { name: `test (${n}/5)`, status: 'completed', conclusion, runner_name: runner, steps };
}
const VITEST = 'Run npx vitest run --shard={n}/5';
const passed = (n: number): object => shard(n, 'success', 'Complete job', 'success');
/** 341차: 조각 작업의 단계 이름 하나를 바꾼다(깃발 전 커밋을 다시 돌린 실행의 옛 단계 이름 「Run npm ci」) */
const renamed = (job: object, from: string, to: string): object => {
  const j = job as { steps: { name: string }[] };
  return { ...j, steps: j.steps.map((s) => (s.name === from ? { ...s, name: to } : s)) };
};
const list = (...jobs: object[]): string => JSON.stringify({ total_count: jobs.length + 1, jobs: [...jobs, { name: 'sort failed shards', status: 'in_progress', conclusion: null, runner_name: 'GitHub Actions 2', steps: [] }] });

/** 가짜 gh(부를 때마다 F_JOBS_n — 없으면 F_JOBS — 응답을 시스템 jq로 --jq 거름, 502면 실패)·가짜 sleep(쉰 초를 적음) */
const FAKE = String.raw`
gh() {
  echo "$1 $2 $3" >> "$CALLS"
  n=$(wc -l < "$CALLS" | tr -d ' ')
  filter=""
  while [ $# -gt 0 ]; do
    case "$1" in --jq) filter="$2"; shift ;; esac
    shift
  done
  body=$(printenv "F_JOBS_$n") || body=$F_JOBS
  if [ "$body" = 502 ]; then echo 'HTTP 502: Bad Gateway' >&2; return 1; fi
  printf '%s' "$body" | jq -r "$filter"
}
sleep() { echo "$1" >> "$SLEPT"; }
`;

describe('340차 (B) ci.yml triage — 셸(가짜 gh·sleep)', () => {
  it('갈래(test·setup·cancelled·no runner·runner lost·steps not listed yet·other)·늦게 찬 단계·결론·502·경고 수·부른 수·쉼 수, 늘 0으로 끝난다', () => {
    const c = checker();
    const dir = mkdtempSync(join(tmpdir(), 'triage340-'));
    let k = 0;
    const run = (responses: string[]): { code: number | null; summary: string; warnings: string[]; calls: string[]; slept: string[]; err: string } => {
      k++;
      const f = (x: string): string => join(dir, `${x}-${k}.txt`);
      const env: Record<string, string> = { PATH: process.env.PATH ?? '', GITHUB_REPOSITORY: 'owner/repo', GITHUB_RUN_ID: '42', GITHUB_RUN_ATTEMPT: '1', GITHUB_STEP_SUMMARY: f('summary'), CALLS: f('calls'), SLEPT: f('slept'), RETRY_PAUSE: envOf('RETRY_PAUSE') ?? '' };
      responses.forEach((r, i) => (env[`F_JOBS_${i + 1}`] = r));
      env.F_JOBS = responses[responses.length - 1]!;
      const r = spawnSync('bash', ['-e', '-c', FAKE + script], { encoding: 'utf8', env });
      const lines = (x: string): string[] => (existsSync(f(x)) ? readFileSync(f(x), 'utf8').split('\n').filter(Boolean) : []);
      return { code: r.status, summary: existsSync(f('summary')) ? readFileSync(f('summary'), 'utf8') : '', warnings: r.stdout.split('\n').filter((l) => l.startsWith('::warning')), calls: lines('calls'), slept: lines('slept'), err: r.stderr };
    };
    /** [무엇, 응답들, 갈래 줄(조각 갈래), 경고 조각, 부른 수] */
    const cases: [what: string, responses: string[], kinds: string[], warned: string[], calls: number][] = [
      ['시험 실패 · 다른 조각 통과', [list(passed(1), shard(2, 'failure', VITEST, 'failure'), passed(3))], ['test (2/5) test'], [], 1],
      ['준비 실패(Run npm ci --no-audit --no-fund — 341차 깃발 단 이름)', [list(shard(3, 'failure', 'Run npm ci --no-audit --no-fund', 'failure'))], ['test (3/5) setup'], ['test (3/5)'], 1],
      ['준비 실패(옛 이름 Run npm ci — 깃발 전 커밋을 다시 돌린 실행)', [list(renamed(shard(2, 'failure', 'Run npm ci --no-audit --no-fund', 'failure'), 'Run npm ci --no-audit --no-fund', 'Run npm ci'))], ['test (2/5) setup'], ['test (2/5)'], 1],
      ['준비 실패(Set up job)', [list(shard(4, 'failure', 'Set up job', 'failure'))], ['test (4/5) setup'], ['test (4/5)'], 1],
      ['시간 제한(시험 단계 끊김 · 끊긴 조각 단계는 돎)', [list(shard(4, 'cancelled', VITEST, 'cancelled', 'success'))], ['test (4/5) cancelled'], [], 1],
      ['러너 없음(러너 이름 빔 · 단계 0 — 다시 받지 않음)', [list(shard(5, 'cancelled', null, null, null, ''))], ['test (5/5) no runner'], ['test (5/5)'], 1],
      ['알림 단계 실패(continue-on-error)는 셈 밖 → 시험 실패', [list(shard(5, 'failure', VITEST, 'failure', 'skipped', undefined, { 'Audit app bundle packages': 'failure' }))], ['test (5/5) test'], [], 1],
      ['그 밖(타입 검사 실패)', [list(shard(1, 'failure', 'Run npm run typecheck', 'failure'))], ['test (1/5) other'], [], 1],
      ['단계 0 · 러너 이름 있음 → 둘째에 시험 실패(늦게 찬 단계)', [list(shard(1, 'failure', null, null)), list(shard(1, 'failure', VITEST, 'failure'))], ['test (1/5) test'], [], 2],
      ['시험 단계 결론 null → 둘째에 failure(늦게 찬 결론)', [list(shard(2, 'failure', VITEST, null, null)), list(shard(2, 'failure', VITEST, 'failure'))], ['test (2/5) test'], [], 2],
      ['끝내 단계 0 → steps not listed yet(경고 0)', [list(shard(3, 'failure', null, null))], ['test (3/5) steps not listed yet'], [], 3],
      ['끝내 runner lost(시험 단계 success · 뒤 결론 없음)', [list(shard(1, 'cancelled', 'Run npm run test:seo', null, null))], ['test (1/5) runner lost'], ['test (1/5)'], 3],
      ['502 → 한 번 더 받아 가름', ['502', list(shard(2, 'failure', VITEST, 'failure'))], ['test (2/5) test'], [], 2],
      ['조각 둘(시험 실패 · 러너 없음)', [list(shard(2, 'failure', VITEST, 'failure'), shard(5, 'failure', null, null, null, ''))], ['test (2/5) test', 'test (5/5) no runner'], ['test (5/5)'], 1],
    ];
    try {
      c.see('시험 틀: 셸 몸통', !!script);
      for (const [what, responses, kinds, warned, calls] of cases) {
        const r = run(responses);
        const got = r.summary
          .split('\n')
          .map((l) => /^- (test \(\d\/5\)): ([a-z ]+?) - /.exec(l))
          .filter((m): m is RegExpExecArray => !!m)
          .map((m) => `${m[1]} ${m[2]}`);
        c.see(`${what}: 끝 ${r.code}(0이어야) ${r.err}`, r.code === 0);
        c.see(`${what}: 갈래 ${JSON.stringify(got)} — ${JSON.stringify(kinds)}\n${r.summary}`, JSON.stringify(got) === JSON.stringify(kinds));
        c.see(`${what}: 경고 ${JSON.stringify(r.warnings)} — 조각 ${JSON.stringify(warned)}`, JSON.stringify(r.warnings.map((w) => /^::warning title=([^:]+)::/.exec(w)?.[1])) === JSON.stringify(warned));
        for (const w of r.warnings) c.see(`${what}: 경고 글에 「not the code; re-run only the failed shards」 없음 ${w}`, w.endsWith('not the code; re-run only the failed shards'));
        c.see(`${what}: 부른 수 ${r.calls.length} — ${calls}`, r.calls.length === calls && r.calls.every((x) => x === 'api repos/owner/repo/actions/runs/42/attempts/1/jobs?per_page=100 --jq'));
        c.see(`${what}: 쉼 ${JSON.stringify(r.slept)} — 부른 수보다 하나 적게, RETRY_PAUSE초`, r.slept.length === calls - 1 && r.slept.every((s) => s === envOf('RETRY_PAUSE')));
        c.see(`${what}: 요약 머리 줄 없음`, r.summary.startsWith(`Failed test shards (job list read ${calls} time`));
        if (kinds.some((x) => x.endsWith('steps not listed yet'))) c.see(`${what}: 「not the code」·「re-run」이라고 말함`, !/not the code|re-run/.test(r.summary));
      }
      // 끝내 읽지 못함: 두 번(쉼 하나) 뒤 요약 한 줄과 경고 하나, 0으로 끝남
      const r = run(['502']);
      c.see(`읽지 못함: 끝 ${r.code}·부른 수 ${r.calls.length}·쉼 ${r.slept.length}`, r.code === 0 && r.calls.length === 2 && r.slept.length === 1);
      c.see(`읽지 못함: 요약 ${JSON.stringify(r.summary)}`, r.summary === 'Failed test shards: the job list could not be read.\n');
      c.see(`읽지 못함: 경고 ${JSON.stringify(r.warnings)}`, r.warnings.length === 1 && r.warnings[0]!.startsWith('::warning title=Sort failed shards::'));
      // 실패·취소 조각이 목록에 없음(needs 결과와 목록이 어긋남): 요약 한 줄, 경고 0
      const none = run([list(passed(1), passed(2))]);
      c.see(`조각 없음: 끝 ${none.code}·요약 ${JSON.stringify(none.summary)}·경고 ${none.warnings.length}`, none.code === 0 && /^Failed test shards: no failed or cancelled test shard in the job list/.test(none.summary) && none.warnings.length === 0 && none.calls.length === 1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(c.bad, `어긴 것 ${c.bad.length}\n${c.bad.join('\n')}`).toEqual([]);
  });
});
