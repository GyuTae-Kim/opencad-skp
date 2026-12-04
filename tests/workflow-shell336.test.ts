/**
 * 336차 (B) CI: 워크플로 셸 문법 미리 검사(NC 322차와 같은 주제).
 * 워크플로 `run:` 블록에 셸이 늘었다(313차 배포 실패 경고 case·333차 시간 제한 jq·335차 끊긴 조각 gh api·뒤에서 도는 nohup sh -c·trap·until 기다림).
 * 따옴표·fi·done·esac 하나가 빠진 문법 오류는 PR을 올려 그 단계가 돌 때에야(배포 쪽은 main 병합 뒤에야, `if:`로 드물게 도는 단계는 그 조건이 될 때에야) 드러난다.
 * 이 시험은 .github/workflows/*.yml 글을 줄 단위로 읽어(yaml 꾸러미 없이) `run: |` 덩이와 한 줄 `run:`을 들여쓰기로 뽑고, `${{ … }}` 식을 자리 글자로 바꿔
 * `bash -n`(그 단계 shell이 sh면 `sh -n`)으로 문법만 본다(실행하지 않는다 — 작업 요약·출력 파일·장치 파일을 쓰지 않음). 블록 안 `sh -c '…'` 글과 run이 부르는
 * .github/*.sh 파일은 `sh -n`. 뽑개가 모르는 꼴(`run: >` 접힌 덩이·따옴표 한 줄·여러 줄 평문·`defaults:` 기본 셸·다른 shell)이 생기면 어김으로 알린다.
 * 로컬 macOS bash 3.2 · 러너 ubuntu bash 5.x(sh는 로컬 bash의 POSIX 꼴 · 러너 dash) — bash 4+ 전용 문법(declare -A·${x,,}·mapfile·|&·;& 등)이 생기면
 * 로컬 bash -n과 러너가 갈릴 수 있어 어김으로 알린다(써야 하면 BASH4_SKIP에 그 블록과 까닭을 적어 셈 밖으로).
 * 표: .runtime/r336/shell-table.md.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const DIR = join(ROOT, '.github/workflows');

interface Block {
  /** 파일:줄 · 작업 · 단계 */
  where: string;
  job: string;
  step: string;
  /** 'bash'(shell: bash) · 'sh' · 'bash(기본)'(shell 없음 — GitHub 리눅스 러너 기본 bash -e) */
  shell: string;
  script: string;
  /** ${{ … }} 식 수 */
  exprs: number;
}

const indentOf = (l: string): number => l.length - l.trimStart().length;

/** 워크플로 글 → run: 블록과 모르는 꼴 목록 */
function extractRuns(file: string, text: string): { blocks: Block[]; odd: string[] } {
  const lines = text.split('\n');
  const blocks: Block[] = [];
  const odd: string[] = [];
  let inJobs = false;
  let job = '';
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (/^[A-Za-z]/.test(l)) inJobs = /^jobs:\s*$/.test(l);
    const jm = inJobs ? /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(l) : null;
    if (jm) job = jm[1]!;
    if (/^\s*defaults:\s*(#.*)?$/.test(l)) odd.push(`${file}:${i + 1}: defaults: — 기본 셸·작업 폴더가 바뀔 수 있다`);
    const m = /^(\s*)(- )?run:(.*)$/.exec(l);
    if (!m) continue;
    const keyCol = m[1]!.length + (m[2] ? 2 : 0);
    const rest = m[3]!.trim();
    // 단계 범위: 위로 「- 」 줄(같은 단계 머리), 아래로 들여쓰기가 단계 머리 이하인 첫 줄 앞까지
    let s = i;
    while (s > 0 && !(indentOf(lines[s]!) === keyCol - 2 && lines[s]!.trimStart().startsWith('- '))) s--;
    let e = i + 1;
    while (e < lines.length && (!lines[e]!.trim() || indentOf(lines[e]!) > keyCol - 2)) e++;
    const keys = new Map<string, string>();
    for (let k = s; k < e; k++) {
      const raw = k === s ? lines[k]!.replace(/^(\s*)- /, '$1  ') : lines[k]!;
      const km = indentOf(raw) === keyCol ? /^\s*([A-Za-z_-]+):\s*(.*)$/.exec(raw) : null;
      if (km && !keys.has(km[1]!)) keys.set(km[1]!, km[2]!.trim());
    }
    const shellKey = keys.get('shell');
    const shell = shellKey === undefined ? 'bash(기본)' : shellKey;
    if (shellKey !== undefined && shellKey !== 'bash' && shellKey !== 'sh') odd.push(`${file}:${i + 1}: shell: ${shellKey} — bash·sh 밖의 셸`);
    const where = `${file}:${i + 1}`;
    const step = keys.get('name') ?? `run: ${rest.slice(0, 40)}`;
    let script: string;
    if (/^\|[-+]?\s*(#.*)?$/.test(rest)) {
      // 덩이: 들여쓰기가 열쇠보다 깊은 줄(빈 줄 포함)
      let j = i + 1;
      const body: string[] = [];
      while (j < lines.length && (!lines[j]!.trim() || indentOf(lines[j]!) > keyCol)) body.push(lines[j++]!);
      while (body.length && !body[body.length - 1]!.trim()) body.pop();
      const cut = Math.min(...body.filter((b) => b.trim()).map(indentOf));
      script = body.map((b) => b.slice(Math.min(cut, indentOf(b)))).join('\n');
      i = j - 1;
    } else if (/^[>'"]/.test(rest) || !rest) {
      odd.push(`${where}: run: ${rest || '(빈 값 — 다음 줄로 이어지는 평문)'} — 접힌 덩이·따옴표 한 줄·여러 줄 평문은 뽑개가 모른다`);
      continue;
    } else {
      const next = lines.slice(i + 1).find((x) => x.trim() && !x.trimStart().startsWith('#'));
      if (next && indentOf(next) > keyCol) odd.push(`${where}: run: 평문이 다음 줄로 이어짐 — 뽑개가 모른다`);
      script = rest;
    }
    const exprs = script.match(/\$\{\{[\s\S]*?\}\}/g)?.length ?? 0;
    blocks.push({ where, job, step, shell, script: script.replace(/\$\{\{[\s\S]*?\}\}/g, '__GHA_EXPR__'), exprs });
  }
  return { blocks, odd };
}

/** 문법만 검사(실행하지 않음) — 오류 글, 통과면 null */
function syntax(shell: 'bash' | 'sh', input: string): string | null {
  const r = spawnSync(shell, ['-n'], { input, encoding: 'utf8' });
  return r.status === 0 ? null : (r.stderr || r.error?.message || `exit ${r.status}`).trim();
}

/** bash 4+ 전용 문법(로컬 bash 3.2와 러너 bash 5가 갈린다) */
const BASH4: [what: string, re: RegExp][] = [
  ['연관 배열·이름 참조 declare -A/-n', /\b(declare|local|typeset)\s+-\w*[An]\b/],
  ['대소문자 바꿈 ${x,,}·${x^^}', /\$\{[#!]?\w+(\[[^\]]*\])?(,,?|\^\^?)\}/],
  ['mapfile·readarray·coproc', /\b(mapfile|readarray|coproc)\b/],
  ['|& 파이프', /\|&/],
  ['&>> 덧붙임', /&>>/],
  ['case ;& ;;& 이어 가기', /;;&|;&(?!&)/],
  ['${x@Q} 꼴 바꿈', /\$\{\w+@[QEPAaKkUuL]\}/],
  ['음수 배열 첨자 ${a[-1]}', /\$\{\w+\[-\d+\]\}/],
];
/** 써야 하는 bash 4+ 블록(파일:줄 → 까닭) — 지금 0 */
const BASH4_SKIP: Record<string, string> = {};

/** (ㄱ) 표: 워크플로마다 run: 블록 수 · 셸별 수 · ${{ }} 든 블록 수 · 안쪽 sh -c 글 수 · 부르는 .sh 파일 */
const TABLE = [
  // 340차: ci.yml triage(조각 가르기) 블록 하나 더 — ${{ }} 없음(값은 env)
  { file: 'ci.yml', blocks: 10, shells: 'bash(기본) 10', exprs: 1, inner: 0, files: '' },
  { file: 'deploy.yml', blocks: 17, shells: 'bash(기본) 17', exprs: 1, inner: 2, files: '.github/korean-glyphs.sh' },
  { file: 'mobile-validation.yml', blocks: 16, shells: 'bash 1 · bash(기본) 15', exprs: 0, inner: 2, files: '.github/korean-glyphs.sh' },
];

const files = readdirSync(DIR)
  .filter((f) => /\.ya?ml$/.test(f))
  .sort();
const parsed = files.map((f) => ({ file: f, ...extractRuns(f, readFileSync(join(DIR, f), 'utf8')) }));
const INNER = /\bsh -c '([^']*)'/g;
const SH_FILE = /\bsh (\.github\/[\w.-]+\.sh)\b/g;

describe('336차 (B) 워크플로 run: 블록 셸 문법 미리 검사', () => {
  it('(ㄱ) 표 — 파일마다 블록 수·셸·${{ }} 든 블록·안쪽 sh -c 글·부르는 .sh 파일이 표와 같고, 뽑개가 모르는 꼴 0', () => {
    const now = parsed.map(({ file, blocks }) => {
      const shells = new Map<string, number>();
      for (const b of blocks) shells.set(b.shell, (shells.get(b.shell) ?? 0) + 1);
      return {
        file,
        blocks: blocks.length,
        shells: [...shells].sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, n]) => `${k} ${n}`).join(' · '),
        exprs: blocks.filter((b) => b.exprs > 0).length,
        inner: blocks.reduce((n, b) => n + [...b.script.matchAll(INNER)].length, 0),
        files: [...new Set(blocks.flatMap((b) => [...b.script.matchAll(SH_FILE)].map((x) => x[1]!)))].sort().join(' · '),
      };
    });
    expect(now, '표가 다르면 워크플로가 바뀐 것 — 표와 .runtime 표를 그 차수에 맞춘다').toEqual(TABLE);
    // 뽑개 셈 틀: run: 열쇠 줄 수 = 뽑은 블록 수(빠뜨린 run: 없음)
    for (const { file, blocks } of parsed) expect(readFileSync(join(DIR, file), 'utf8').split('\n').filter((l) => /^\s*(- )?run:/.test(l)).length, file).toBe(blocks.length);
    expect(parsed.flatMap((p) => p.odd)).toEqual([]);
  });

  it('(ㄴ) 블록마다 bash -n(shell: sh면 sh -n) 문법 오류 0 — 안쪽 sh -c 글·부르는 .sh 파일은 sh -n', () => {
    const bad: string[] = [];
    let checked = 0;
    for (const { blocks } of parsed)
      for (const b of blocks) {
        if (BASH4_SKIP[b.where]) continue;
        const err = syntax(b.shell === 'sh' ? 'sh' : 'bash', `${b.script}\n`);
        checked++;
        if (err) bad.push(`${b.where} [${b.job} › ${b.step}] ${b.shell}: ${err}\n${b.script}`);
        for (const x of b.script.matchAll(INNER)) {
          const e2 = syntax('sh', `${x[1]}\n`);
          checked++;
          if (e2) bad.push(`${b.where} [${b.job} › ${b.step}] 안쪽 sh -c: ${e2}\n${x[1]}`);
        }
      }
    for (const f of new Set(parsed.flatMap((p) => p.blocks.flatMap((b) => [...b.script.matchAll(SH_FILE)].map((x) => x[1]!))))) {
      const err = syntax('sh', readFileSync(join(ROOT, f), 'utf8'));
      checked++;
      if (err) bad.push(`${f} sh: ${err}`);
    }
    expect(bad, bad.join('\n\n')).toEqual([]);
    // 블록 43(340차 triage 하나 더) + 안쪽 sh -c 4 + .sh 파일 1
    expect(checked).toBe(48);
  });

  it('(ㄹ) bash 4+ 전용 문법 0 — 로컬 bash 3.2와 러너 bash 5의 bash -n이 갈리지 않는다(쓰면 BASH4_SKIP에 까닭)', () => {
    const hits: string[] = [];
    for (const { blocks } of parsed)
      for (const b of blocks)
        for (const [what, re] of BASH4)
          if (re.test(b.script) && !BASH4_SKIP[b.where]) hits.push(`${b.where} [${b.job} › ${b.step}] ${what}`);
    expect(hits, hits.join('\n')).toEqual([]);
    for (const where of Object.keys(BASH4_SKIP)) expect(parsed.some((p) => p.blocks.some((b) => b.where === where)), `BASH4_SKIP ${where} 블록 없음`).toBe(true);
  });

  it('뽑개 시험 틀 — 모르는 꼴은 알리고, 문법 오류·식 자리 글자·단계 이름·shell을 맞게 뽑는다', () => {
    const y = [
      'name: x',
      'on: push',
      'jobs:',
      '  one:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - name: Good',
      '        shell: sh',
      '        run: |',
      '          if [ -n "${{ github.sha }}" ]; then',
      '            echo ok',
      '',
      '          fi',
      '      - run: echo ${{ matrix.shard }}/5',
      '      - name: Broken',
      '        run: |',
      '          if true; then',
      '            echo no fi',
      '      - name: Folded',
      '        run: >',
      '          echo a',
      "      - run: 'echo quoted'",
      '  two:',
      '    defaults:',
      '      run:',
      '        shell: bash',
      '    steps:',
      '      - run: echo two',
    ].join('\n');
    const { blocks, odd } = extractRuns('t.yml', y);
    expect(blocks.map((b) => `${b.job}/${b.step}/${b.shell}/${b.exprs}`)).toEqual(['one/Good/sh/1', 'one/run: echo ${{ matrix.shard }}/5/bash(기본)/1', 'one/Broken/bash(기본)/0', 'two/run: echo two/bash(기본)/0']);
    expect(blocks[0]!.script).toBe('if [ -n "__GHA_EXPR__" ]; then\n  echo ok\n\nfi');
    expect(syntax('sh', `${blocks[0]!.script}\n`)).toBeNull();
    expect(syntax('bash', `${blocks[2]!.script}\n`)).toMatch(/syntax error|unexpected end of file/);
    // 접힌 덩이·따옴표 한 줄·defaults·빈 값 run:(defaults 아래 run: 열쇠) — 넷
    expect(odd.map((o) => o.replace(/ — .*$/, ''))).toEqual(['t.yml:20: run: >', "t.yml:22: run: 'echo quoted'", 't.yml:24: defaults:', 't.yml:25: run: (빈 값']);
    expect(BASH4.filter(([, re]) => re.test('declare -A m; echo ${v,,}; cmd |& tee x')).length).toBe(3);
  });
});
