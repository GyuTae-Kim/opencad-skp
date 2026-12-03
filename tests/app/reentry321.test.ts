// @vitest-environment jsdom
/**
 * 321차: (B) ⓪ 뒤에서 도는 lighthouse 설치(휴대폰 검사·main 배포 기준 보고서)가 네트워크에서 멈춰도 기다림 단계 10분을 다 쓰지 않는다 — 한 번마다 시간 끊기·한 번 다시,
 *   둘 다 실패하면 끝 코드(124 = 시간 끊김)를 audit.rc에 남겨 기다림 단계가 실패로 알린다(NC 307차 꼴 — NC #351 실행 47129596732). 워크플로 글을 읽고, 그 셸 줄을
 *   가짜 timeout으로 돌린다(결과는 이 시험이 만든 임시 폴더 안 파일 — 공용 규칙 26번, 파일 끝에 지움).
 */
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const read = (p: string): string => readFileSync(join(ROOT, p), 'utf8');

// ───────────────────────── (B) ⓪ 뒤 lighthouse 설치 ─────────────────────────

/**
 * 321차 셈(.runtime/r321 — gh run view --json jobs 단계 시작 → audit.rc 시각): 최근 설치 열 번 가운데 가장 긴 것(초).
 * 휴대폰 검사 47134741419·47127752379·47123370114·47118018267·47109916930 — 7.4~12.8초,
 * main 배포 기준 보고서 47135026846·47129249328·47123819984·47118295703·47110133193 — 6.3~44.1초(같은 명령)
 */
const LONGEST_INSTALL = 44.1;
const FILES = ['.github/workflows/mobile-validation.yml', '.github/workflows/deploy.yml'];
const PREFIX = 'npm install --prefix "$RUNNER_TEMP/mobile-audit"';
/** 뒤 설치 줄(run: | 몸통 10칸) — 홑따옴표 안 셸 */
const BG_LINE = /^ {10}nohup sh -c '([^']*)' > "\$RUNNER_TEMP\/bg\/audit\.log" 2>&1 &$/gm;
const SHAPE =
  /^for n in 1 2; do timeout -k 5 (\d+) npm install --prefix "\$RUNNER_TEMP\/mobile-audit" --no-package-lock --no-audit --no-fund lighthouse@[\d.]+; rc=\$\?; \[ "\$rc" = 0 \] && break; echo "install attempt \$n: exit \$rc \(124 = timed out after (\d+) s\)"; done; echo \$rc > "\$RUNNER_TEMP\/bg\/audit\.rc"$/;

/** 그 워크플로의 뒤 설치 셸(하나가 아니면 빈 글) */
function installScript(text: string): string {
  const all = [...text.matchAll(BG_LINE)].map((m) => m[1]!).filter((s) => s.includes(PREFIX));
  return all.length === 1 ? all[0]! : '';
}

describe('321차 (B) ⓪ 뒤 lighthouse 설치 — 한 번마다 시간 끊기·한 번 다시, 끝 코드를 audit.rc에(NC #351 재발 막기)', () => {
  it('두 워크플로 모두: for n in 1 2 · timeout -k 5 N(최근 가장 긴 설치 × 3 이상 · 5초 단위 · 두 번 + 끊김 여유가 기다림 단계 한도 안) · 끝 코드를 audit.rc에 · 머리 근거', () => {
    const bad: string[] = [];
    const limits = new Set<number>();
    for (const f of FILES) {
      const text = read(f);
      if (text.split(PREFIX).length - 1 !== 1) bad.push(`${f}: 뒤 설치 줄 ${text.split(PREFIX).length - 1}개(하나여야)`);
      const s = installScript(text);
      const m = SHAPE.exec(s);
      if (!m) {
        bad.push(`${f}: 뒤 설치 줄 꼴이 다름 — 「${s || '찾지 못함'}」`);
        continue;
      }
      const n = Number(m[1]);
      limits.add(n);
      if (Number(m[2]) !== n) bad.push(`${f}: 끊는 초 ${n}와 알림 글의 초 ${m[2]}가 다름`);
      if (n < 3 * LONGEST_INSTALL) bad.push(`${f}: 끊는 초 ${n} < 최근 가장 긴 설치 ${LONGEST_INSTALL}초 × 3`);
      if (n % 5) bad.push(`${f}: 끊는 초 ${n}이 5초 단위가 아님`);
      const wait = /- name: Wait for mobile audit tools[^\n]*\n(?: {8}[^\n]*\n)*? {8}timeout-minutes: (\d+)\n/.exec(text);
      const wm = Number(wait?.[1] ?? 0);
      if (!wm || 2 * (n + 5) >= wm * 60) bad.push(`${f}: 두 번 × (${n} + 5)초가 기다림 단계 한도 ${wm}분 안이 아님`);
      if (!text.includes('[ "$(cat "$RUNNER_TEMP/bg/fonts.rc")" = 0 ] && [ "$(cat "$RUNNER_TEMP/bg/audit.rc")" = 0 ]')) bad.push(`${f}: 기다림 단계가 audit.rc 0을 보지 않음`);
      if (!text.includes('NC #351 실행 47129596732')) bad.push(`${f}: 머리 주석에 근거(NC #351 실행 47129596732) 없음`);
    }
    if (limits.size > 1) bad.push(`두 워크플로의 끊는 초가 다름(${[...limits].join('·')})`);
    expect(bad, bad.join('\n')).toEqual([]);
  });

  it('셸: 처음에 되면 한 번, 첫 번이 끊기면(124) 다시 해 0, 두 번 모두 끊기면 124를 audit.rc에 — 실패한 번마다 까닭 줄(가짜 timeout)', () => {
    const bad: string[] = [];
    const dir = mkdtempSync(join(tmpdir(), 'reentry321-'));
    try {
      const bin = join(dir, 'bin');
      mkdirSync(bin);
      // 가짜 timeout: 받은 인자를 적고 FAKE_CODES의 n번째 끝 코드로 끝난다(npm은 부르지 않는다)
      const fake = join(bin, 'timeout');
      writeFileSync(fake, ['#!/bin/sh', 'echo "$*" >> "$RUNNER_TEMP/timeout-calls"', `n=$(grep -c '' "$RUNNER_TEMP/timeout-calls")`, 'set -- $FAKE_CODES', 'shift $((n - 1))', 'exit "$1"', ''].join('\n'));
      chmodSync(fake, 0o755);
      let k = 0;
      for (const f of FILES) {
        const script = installScript(read(f));
        const n = SHAPE.exec(script)?.[1];
        if (!script || !n) {
          bad.push(`${f}: 뒤 설치 줄을 찾지 못함`);
          continue;
        }
        const run = (codes: string): { out: string; code: number | null; rc: string; calls: string[] } => {
          const rt = join(dir, `run-${++k}`);
          mkdirSync(join(rt, 'bg'), { recursive: true });
          const r = spawnSync('sh', ['-c', script], { encoding: 'utf8', env: { PATH: `${bin}:${process.env.PATH ?? ''}`, RUNNER_TEMP: rt, FAKE_CODES: codes } });
          const rcFile = join(rt, 'bg', 'audit.rc');
          const callFile = join(rt, 'timeout-calls');
          return {
            out: `${r.stdout}${r.stderr}`,
            code: r.status,
            rc: existsSync(rcFile) ? readFileSync(rcFile, 'utf8').trim() : '없음',
            calls: existsSync(callFile) ? readFileSync(callFile, 'utf8').trim().split('\n') : [],
          };
        };
        const reason = (i: number, c: number): string => `install attempt ${i}: exit ${c} (124 = timed out after ${n} s)`;
        for (const [codes, rc, tries, lines] of [
          ['0 0', '0', 1, []],
          ['124 0', '0', 2, [reason(1, 124)]],
          ['124 124', '124', 2, [reason(1, 124), reason(2, 124)]],
          ['1 124', '124', 2, [reason(1, 1), reason(2, 124)]],
        ] as const) {
          const r = run(codes);
          const said = r.out.split('\n').filter((l) => l.startsWith('install attempt'));
          if (r.code !== 0 || r.rc !== rc || r.calls.length !== tries || said.join('|') !== lines.join('|'))
            bad.push(`${f} 끝 코드 ${codes}: 셸 끝 ${r.code} · audit.rc ${r.rc}(${rc}) · 부름 ${r.calls.length}(${tries}) · 까닭 「${said.join(' / ')}」`);
          const want = new RegExp(`^-k 5 ${n} npm install --prefix ${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/run-\\d+/mobile-audit --no-package-lock --no-audit --no-fund lighthouse@[\\d.]+$`);
          for (const c of r.calls) if (!want.test(c)) bad.push(`${f}: timeout 인자 「${c}」`);
        }
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(bad, bad.join('\n')).toEqual([]);
  });
});
