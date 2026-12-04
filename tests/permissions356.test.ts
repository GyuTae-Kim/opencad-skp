/**
 * 356차 (B) CI: 워크플로 토큰 권한 감사(NC 342·STEP 353·DWG 464차와 같은 주제). 세 워크플로(.github/workflows)의 작업마다
 * ① 받는 권한(작업의 permissions 덮기, 없으면 맨 위 permissions)이 판정 표와 같고(작업 7 — 맨 위 권한을 그대로 받는 작업은 배포 올리기·휴대폰 검사 둘),
 * ② 받는 권한이 그 작업이 실제로 쓰는 것(체크아웃·gh로 읽는 API·gh-pages 밀기 — 소스 글에서 셈)과 같으며(넘침·모자람 0 — 쓰기는 배포 올리기 하나),
 * ③ 권한이 커지는 이벤트(pull_request_target·workflow_run) 0, PR에서 도는 워크플로(ci·휴대폰 검사)의 작업에 쓰기 권한 0, 세 워크플로 모두 맨 위 permissions가 있고,
 * ④ 토큰·비밀을 로그에 남길 꼴(set -x·printenv·env 덤프·토큰 echo·toJSON(secrets)·디버그 로그 켜기) 0, 쓰는 비밀은 GITHUB_TOKEN뿐, gh를 부르는 작업은 GH_TOKEN을 받는다.
 * 356차 셈(.runtime/r356/permissions-table.md): 넘침 0·모자람 0, 최근 40 실행 403·「Resource not accessible」 0, 저장소 기본 토큰 권한 read(읽기만 — 바꾸지 않음).
 * 배포(deploy.yml) 맨 위 contents: write를 올리기 작업으로 옮기는 것은 PR에서 검증할 수 없어 사용자 결정 거리(표만 — 이 시험은 지금 꼴을 고정).
 * 캐시·산출물 올리기(actions/cache·upload-artifact)는 실행기 토큰이라 권한 셈 밖. 정적(글로 읽기만 — 워크플로를 돌리지 않는다).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const FILES = ['ci.yml', 'deploy.yml', 'mobile-validation.yml'];
type Level = 'read' | 'write';
type Perms = Record<string, Level>;
interface Job {
  key: string;
  /** 주석 줄을 뺀 작업 몸 글 */
  text: string;
  own: Perms | null;
}
interface Flow {
  file: string;
  text: string;
  events: string[];
  top: Perms | null;
  jobs: Job[];
}

/** 주석 줄(# 로 시작)을 뺀 글 */
const code = (lines: string[]): string => lines.filter((l) => !/^\s*#/.test(l)).join('\n');

/** 들여쓰기 indent칸 「permissions:」 바로 아래 「scope: level」 줄들(없으면 null) */
function permsAt(lines: string[], indent: number): Perms | null {
  const head = lines.indexOf(`${' '.repeat(indent)}permissions:`);
  if (head < 0) return null;
  const out: Perms = {};
  const item = new RegExp(`^ {${indent + 2}}([\\w-]+):\\s*(read|write)\\s*$`);
  for (const l of lines.slice(head + 1)) {
    const m = item.exec(l);
    if (!m) break;
    out[m[1]!] = m[2] as Level;
  }
  return out;
}

function parse(file: string): Flow {
  const text = readFileSync(join(ROOT, '.github/workflows', file), 'utf8');
  const lines = text.split('\n');
  const start = lines.indexOf('jobs:');
  const on = lines.indexOf('on:');
  const events: string[] = [];
  for (const l of lines.slice(on + 1)) {
    if (/^\S/.test(l)) break;
    const m = /^ {2}([\w-]+):/.exec(l);
    if (m) events.push(m[1]!);
  }
  const heads = lines.flatMap((l, i) => (i > start && /^ {2}[\w-]+:\s*$/.test(l) ? [i] : []));
  const jobs = heads.map((h, k): Job => {
    const body = lines.slice(h + 1, heads[k + 1] ?? lines.length);
    return { key: `${file} ${/^ {2}([\w-]+):/.exec(lines[h]!)![1]!}`, text: code(body), own: permsAt(body, 4) };
  });
  return { file, text, events, top: permsAt(lines.slice(0, start), 0), jobs };
}

const FLOWS = FILES.map(parse);
const JOBS = FLOWS.flatMap((f) => f.jobs.map((j) => ({ ...j, flow: f, perms: j.own ?? f.top ?? {}, from: j.own ? 'job' : 'top' })));

/** 판정 표: 작업 → 받는 권한·어디서 받는지·까닭 */
const TABLE: Record<string, { perms: Perms; from: 'job' | 'top'; why: string }> = {
  'ci.yml test': { perms: { contents: 'read', actions: 'read' }, from: 'job', why: '체크아웃 · 끝난 main 배포 실행(gh run list·view) · 끊긴 조각의 이 실행 작업 목록(runs/jobs)' },
  'ci.yml triage': { perms: { actions: 'read' }, from: 'job', why: '이 실행 작업 목록(runs/jobs)만 — 체크아웃 없음' },
  'deploy.yml build': { perms: { contents: 'read' }, from: 'job', why: '체크아웃 · 기준 빌드 캐시 남기기(실행기 토큰)' },
  'deploy.yml test': { perms: { contents: 'read', checks: 'read', 'pull-requests': 'read' }, from: 'job', why: '체크아웃 · 병합 PR(commits/pulls)·트리(git/commits)·PR 머리 검사(check-runs) 읽기' },
  'deploy.yml deploy': { perms: { contents: 'write' }, from: 'top', why: 'gh-pages 밀기 — 맨 위 write를 그대로 받음(올리기 작업으로 옮기기는 사용자 결정 거리)' },
  'deploy.yml baseline-reports': { perms: { contents: 'read' }, from: 'job', why: '체크아웃 · 글꼴·보고서 캐시(실행기 토큰)' },
  'mobile-validation.yml validate-mobile': { perms: { contents: 'read' }, from: 'top', why: '체크아웃 · 캐시·산출물(실행기 토큰) — 맨 위 read를 그대로 받음' },
};

/** 작업 몸 글 → 쓰는 권한 */
const USES: [re: RegExp, scope: string, level: Level][] = [
  [/uses:\s*actions\/checkout@/, 'contents', 'read'],
  [/\/git\/commits\b/, 'contents', 'read'],
  // API 길(repos/<저장소>/actions/…)만 — 배포 기준 보고서가 적는 실행 주소 글(「…/actions/runs/<id>」 — 읽기 아님)은 빼고
  [/\bgh run (?:list|view)\b|repos\/\$\{?GITHUB_REPOSITORY\}?\/actions\//, 'actions', 'read'],
  [/\/commits\/[^\s"']*\/pulls\b/, 'pull-requests', 'read'],
  [/\/check-runs\b/, 'checks', 'read'],
  [/uses:\s*peaceiris\/actions-gh-pages@/, 'contents', 'write'],
];
function needs(text: string): Perms {
  const out: Perms = {};
  for (const [re, scope, level] of USES) if (re.test(text) && out[scope] !== 'write') out[scope] = level;
  return out;
}
/** 토큰·비밀을 로그에 남길 꼴 */
const LEAK = /\bset -[a-z]*x|set -o xtrace|\b(?:bash|sh) -[a-z]*x\b|\bprintenv\b|^\s*env\s*$|\benv\s*\||echo\b.*(?:GITHUB_TOKEN|GH_TOKEN|ACTIONS_RUNTIME_TOKEN|secrets\.)|toJSON\(\s*(?:secrets|github)\s*\)|ACTIONS_(?:STEP|RUNNER)_DEBUG/;

describe('356차 (B) 워크플로 토큰 권한 — 작업마다 표와 같고 쓰는 것과 같으며, 권한 커지는 이벤트·토큰 로그 0', () => {
  it('① 작업마다 받는 권한(작업 덮기·맨 위)이 판정 표와 같다 — 작업 7·맨 위 권한을 그대로 받는 작업 둘', () => {
    expect(Object.fromEntries(JOBS.map((j) => [j.key, { perms: j.perms, from: j.from }]))).toEqual(
      Object.fromEntries(Object.entries(TABLE).map(([k, v]) => [k, { perms: v.perms, from: v.from }])),
    );
    expect(JOBS.filter((j) => j.from === 'top').map((j) => j.key)).toEqual(['deploy.yml deploy', 'mobile-validation.yml validate-mobile']);
    for (const [k, v] of Object.entries(TABLE)) expect(v.why.length, `${k} 까닭`).toBeGreaterThan(10);
  });

  it('② 받는 권한 = 작업이 실제로 쓰는 것(넘침·모자람 0) — 쓰기 권한은 gh-pages 밀기 하나', () => {
    const norm = (p: Perms): string => JSON.stringify(Object.entries(p).sort());
    const off = JOBS.filter((j) => norm(needs(j.text)) !== norm(j.perms));
    expect(off.map((j) => `${j.key}: 받음 ${norm(j.perms)} · 씀 ${norm(needs(j.text))}`)).toEqual([]);
    expect(JOBS.flatMap((j) => Object.entries(j.perms).filter(([, l]) => l === 'write').map(([s]) => `${j.key} ${s}`))).toEqual(['deploy.yml deploy contents']);
    // 셈이 비지 않는 대조: gh로 API를 읽는 작업 셋(ci test·triage, deploy test)
    expect(JOBS.filter((j) => /\bgh (?:api|run)\b/.test(j.text)).map((j) => j.key)).toEqual(['ci.yml test', 'ci.yml triage', 'deploy.yml test']);
  });

  it('③ 권한이 커지는 이벤트 0 · PR에서 도는 워크플로의 작업에 쓰기 0 · 세 워크플로 모두 맨 위 permissions', () => {
    expect(FLOWS.map((f) => [f.file, f.events])).toEqual([
      ['ci.yml', ['pull_request', 'workflow_dispatch']],
      ['deploy.yml', ['push', 'workflow_dispatch']],
      ['mobile-validation.yml', ['pull_request']],
    ]);
    expect(FLOWS.filter((f) => /pull_request_target|workflow_run/.test(f.text)).map((f) => f.file)).toEqual([]);
    const pr = JOBS.filter((j) => j.flow.events.includes('pull_request'));
    expect(pr.map((j) => j.key)).toEqual(['ci.yml test', 'ci.yml triage', 'mobile-validation.yml validate-mobile']);
    expect(pr.filter((j) => Object.values(j.perms).includes('write')).map((j) => j.key)).toEqual([]);
    expect(FLOWS.map((f) => [f.file, f.top])).toEqual([
      ['ci.yml', { contents: 'read' }],
      ['deploy.yml', { contents: 'write' }],
      ['mobile-validation.yml', { contents: 'read' }],
    ]);
  });

  it('④ 토큰·비밀을 로그에 남길 꼴 0 · 쓰는 비밀은 GITHUB_TOKEN뿐 · gh를 부르는 작업은 GH_TOKEN(github.token)을 받는다', () => {
    const leaks = FLOWS.flatMap((f) =>
      f.text.split('\n').flatMap((l, i) => (!/^\s*#/.test(l) && LEAK.test(l) ? [`${f.file}:${i + 1} ${l.trim().slice(0, 120)}`] : [])),
    );
    expect(leaks).toEqual([]);
    expect([...new Set(FLOWS.flatMap((f) => [...f.text.matchAll(/secrets\.(\w+)/g)].map((m) => m[1]!)))]).toEqual(['GITHUB_TOKEN']);
    const gh = JOBS.filter((j) => /\bgh (?:api|run)\b/.test(j.text));
    expect(gh.filter((j) => !/GH_TOKEN: \$\{\{ github\.token \}\}/.test(j.text)).map((j) => j.key)).toEqual([]);
  });
});
