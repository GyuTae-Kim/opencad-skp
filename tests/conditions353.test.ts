/**
 * 353차 (B) CI: 워크플로 조건 단계 감사(NC 339·STEP 350·DWG 461차와 같은 주제 — 공통 기준 (B)).
 * .github/workflows 세 파일의 `if:` 22(ci 7·deploy 7·mobile-validation 8)를 그 워크플로의 `on:` 이벤트·앞 단계 출력과 견줘 가른 표: .runtime/r353/conditions-table.md —
 * 늘 거짓 0 · 호스트 러너에서 늘 참 2(한글 글꼴 캐시 받기 `steps.glyph-key.outputs.key != 'none'` — 287차가 자체 러너 까닭을 적어 둬 그대로) · 뜻 있음 20
 * (ci.yml main 밖 길 셋 — typecheck·test:seo·build는 지난 30일 CI 374번이 모두 main PR이라 건너뜀, 손으로 돌린 실행 0 — 돌 길은 남김).
 * id 10·읽는 출력(id·열쇠) 11 모두 읽는 곳 있음, 작업 outputs 0, 한 작업 안 같은 일 단계 0(ci.yml main 밖 길의 typecheck + build는 tsc 두 번이지만 다른 명령 — 둠).
 * 지키는 것: ① `if:`·식이 그 워크플로 `on:`에 없는 이벤트(event_name·github.event.<짐>·base_ref·head_ref)를 보지 않음, ② steps.<id>.outputs.<열쇠>는 같은 작업 앞 단계의 id·그 단계가
 * 쓰는 열쇠(또는 캐시 액션 출력), ③ 모든 id·$GITHUB_OUTPUT 열쇠·작업 outputs에 읽는 곳, ④ matrix 조건 값은 그 작업 matrix 목록 안·needs.* 조건은 needs가 있는 작업,
 * ⑤ 한 작업 안 같은 일(같은 run 글·같은 uses와 with) 단계 0, ⑥ `if:` 수와 호스트 러너에서 늘 참인 조건 표(새 조건은 표에 가름을 더한다).
 * 워크플로 글을 줄 단위로 읽는다(yaml 꾸러미 없이 — workflow-shell336 꼴, 들여쓰기: 작업 2·작업 열쇠 4·단계 6·단계 열쇠 8).
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const FILES = ['ci.yml', 'deploy.yml', 'mobile-validation.yml'] as const;
type File = (typeof FILES)[number];
const TEXT = Object.fromEntries(FILES.map((f) => [f, readFileSync(join(ROOT, '.github/workflows', f), 'utf8')])) as Record<File, string>;

/** 캐시 액션이 내는 출력 */
const CACHE_OUT = ['cache-hit', 'cache-primary-key', 'cache-matched-key'];
/** 이벤트 짐(github.event.<열쇠>) → 그 짐이 있는 이벤트 */
const PAYLOAD: Record<string, string> = { pull_request: 'pull_request', head_commit: 'push', commits: 'push', inputs: 'workflow_dispatch' };

interface Step {
  line: number;
  id: string | null;
  uses: string | null;
  /** 이름 줄을 뺀 단계 글(같은 일 견줌) */
  work: string[];
  /** $GITHUB_OUTPUT에 쓰는 열쇠 */
  writes: string[];
}
interface Job {
  name: string;
  line: number;
  needs: boolean;
  matrix: number[];
  outputs: string[];
  steps: Step[];
  /** 이 작업의 `if:`·식 줄(줄 번호·글) */
  exprs: { line: number; text: string }[];
}
interface Flow {
  file: File;
  on: string[];
  jobs: Job[];
  ifs: { line: number; job: string; cond: string }[];
}

function parse(file: File): Flow {
  const lines = TEXT[file].split('\n');
  const flow: Flow = { file, on: [], jobs: [], ifs: [] };
  let top = '';
  let job: Job | null = null;
  let step: Step | null = null;
  let jobKey = '';
  lines.forEach((l, i) => {
    if (/^\s*#/.test(l) || !l.trim()) return;
    const t = /^([A-Za-z_]+):/.exec(l);
    if (t) {
      top = t[1]!;
      return;
    }
    if (top === 'on') {
      const e = /^ {2}([a-z_]+):/.exec(l);
      if (e) flow.on.push(e[1]!);
      return;
    }
    if (top !== 'jobs') return;
    const jm = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(l);
    if (jm) {
      job = { name: jm[1]!, line: i + 1, needs: false, matrix: [], outputs: [], steps: [], exprs: [] };
      flow.jobs.push(job);
      step = null;
      return;
    }
    if (!job) return;
    const cur: Job = job;
    const jk = /^ {4}([a-z-]+):\s*(.*)$/.exec(l);
    if (jk) {
      jobKey = jk[1]!;
      if (jobKey === 'needs') cur.needs = true;
    }
    const mx = /^ {8}shard:\s*\[([^\]]*)\]/.exec(l);
    if (mx) cur.matrix = mx[1]!.split(',').map((x) => Number(x.trim()));
    if (jobKey === 'outputs') {
      const o = /^ {6}([\w-]+):/.exec(l);
      if (o) cur.outputs.push(o[1]!);
    }
    if (/^ {6}- /.test(l) && jobKey === 'steps') {
      step = { line: i + 1, id: null, uses: null, work: [], writes: [] };
      cur.steps.push(step);
    }
    if (step && jobKey === 'steps') {
      const kv = /^ {6}(?:- | {2})(id|uses):\s*(\S+)/.exec(l);
      if (kv?.[1] === 'id') step.id = kv[2]!;
      if (kv?.[1] === 'uses') step.uses = kv[2]!;
      if (!/^ {6}(?:- | {2})name:/.test(l)) step.work.push(l.trim().replace(/^- /, ''));
      for (const w of l.matchAll(/echo "([\w-]+)=[^"]*" >> "\$GITHUB_OUTPUT"/g)) step.writes.push(w[1]!);
    }
    const im = /^\s+if:\s*(.*)$/.exec(l);
    if (im) flow.ifs.push({ line: i + 1, job: cur.name, cond: im[1]! });
    if (im || l.includes('${{')) cur.exprs.push({ line: i + 1, text: l });
  });
  return flow;
}

const FLOWS = FILES.map(parse);

describe('353차 (B) 워크플로 조건 단계', () => {
  it('① 조건·식이 그 워크플로 on:에 없는 이벤트를 보지 않는다 · ④ matrix 값·needs', () => {
    const bad: string[] = [];
    for (const w of FLOWS)
      for (const j of w.jobs)
        for (const { line, text } of j.exprs) {
          const at = `${w.file}:${line}`;
          for (const m of text.matchAll(/github\.event_name\s*==\s*'(\w+)'/g)) if (!w.on.includes(m[1]!)) bad.push(`${at} event_name '${m[1]}' — on: ${w.on.join(', ')}`);
          for (const m of text.matchAll(/github\.event\.(\w+)/g)) {
            const need = PAYLOAD[m[1]!];
            if (need && !w.on.includes(need)) bad.push(`${at} github.event.${m[1]} — on:에 ${need} 없음`);
          }
          if (/github\.(?:base_ref|head_ref)/.test(text) && !w.on.includes('pull_request')) bad.push(`${at} base_ref·head_ref — on:에 pull_request 없음`);
          for (const m of text.matchAll(/matrix\.shard\s*==\s*(\d+)/g)) if (!j.matrix.includes(Number(m[1]))) bad.push(`${at} matrix.shard == ${m[1]} — 목록 ${j.matrix.join(',')}`);
          if (/\bneeds\./.test(text) && !j.needs) bad.push(`${at} needs.* — ${j.name}에 needs 없음`);
        }
    expect(bad, bad.join('\n')).toEqual([]);
    expect(Object.fromEntries(FLOWS.map((w) => [w.file, w.on]))).toEqual({ 'ci.yml': ['pull_request', 'workflow_dispatch'], 'deploy.yml': ['push', 'workflow_dispatch'], 'mobile-validation.yml': ['pull_request'] });
  });

  it('② steps.<id>.outputs.<열쇠>는 같은 작업 앞 단계의 id·그 단계가 쓰는 열쇠 · ③ 모든 id·출력 열쇠·작업 outputs에 읽는 곳', () => {
    const bad: string[] = [];
    let ids = 0;
    const pairs = new Set<string>();
    for (const w of FLOWS) {
      for (const j of w.jobs) {
        const byId = new Map(j.steps.filter((s) => s.id).map((s) => [s.id!, s]));
        ids += byId.size;
        for (const { line, text } of j.exprs)
          for (const m of text.matchAll(/steps\.([\w-]+)\.outputs\.([\w-]+)/g)) {
            const s = byId.get(m[1]!);
            const at = `${w.file}:${line}`;
            if (!s) bad.push(`${at} steps.${m[1]} — ${j.name}에 그 id 없음`);
            else if (s.line >= line) bad.push(`${at} steps.${m[1]} — 뒤 단계를 봄`);
            else if (!s.writes.includes(m[2]!) && !(s.uses?.startsWith('actions/cache') && CACHE_OUT.includes(m[2]!))) bad.push(`${at} steps.${m[1]}.outputs.${m[2]} — 그 단계가 쓰지 않는 열쇠`);
            else pairs.add(`${w.file} ${m[1]}.${m[2]}`);
          }
        const all = j.exprs.map((e) => e.text).join('\n');
        for (const [id, s] of byId) {
          if (!all.includes(`steps.${id}.`)) bad.push(`${w.file}:${s.line} id ${id} — 읽는 곳 없음`);
          for (const k of s.writes) if (!all.includes(`steps.${id}.outputs.${k}`)) bad.push(`${w.file}:${s.line} ${id} 출력 ${k} — 읽는 곳 없음`);
        }
        for (const o of j.outputs) if (!TEXT[w.file].includes(`needs.${j.name}.outputs.${o}`)) bad.push(`${w.file}:${j.line} 작업 ${j.name} 출력 ${o} — 읽는 곳 없음`);
      }
    }
    expect(bad, bad.join('\n')).toEqual([]);
    // 셈(353차): id 10(deploy 4·mobile 6)·읽는 (id·열쇠) 11·작업 outputs 0
    expect([ids, pairs.size, FLOWS.flatMap((w) => w.jobs.flatMap((j) => j.outputs)).length]).toEqual([10, 11, 0]);
  });

  it('⑤ 한 작업 안에 이름만 다르고 같은 일(같은 run 글·같은 uses와 with)을 하는 단계 0', () => {
    const bad: string[] = [];
    let steps = 0;
    for (const w of FLOWS)
      for (const j of w.jobs) {
        const seen = new Map<string, number>();
        for (const s of j.steps) {
          steps++;
          const sig = s.work.filter((l) => !/^(?:id|if|timeout-minutes|continue-on-error):/.test(l)).join('\n');
          const was = seen.get(sig);
          if (was) bad.push(`${w.file}:${s.line} ${j.name} — ${was}줄 단계와 같은 일`);
          else seen.set(sig, s.line);
        }
      }
    expect(bad, bad.join('\n')).toEqual([]);
    // 시험 틀: 단계를 찾았는지
    expect(steps).toBeGreaterThan(50);
  });

  it('⑥ if: 수(ci 7·deploy 7·mobile 8)와 호스트 러너에서 늘 참인 조건 둘(한글 글꼴 캐시 받기 — 자체 러너 까닭이 적혀 있음)', () => {
    expect(Object.fromEntries(FLOWS.map((w) => [w.file, w.ifs.length]))).toEqual({ 'ci.yml': 7, 'deploy.yml': 7, 'mobile-validation.yml': 8 });
    const hosted = FLOWS.flatMap((w) => w.ifs.filter((x) => /outputs\.key != 'none'/.test(x.cond)).map((x) => `${w.file} ${x.job}`));
    expect(hosted).toEqual(['deploy.yml baseline-reports', 'mobile-validation.yml validate-mobile']);
    expect(TEXT['mobile-validation.yml']).toContain('이미지 값을 모르면(자체 러너) 캐시를 쓰지 않는다');
    expect(TEXT['deploy.yml']).toContain('휴대폰 검사(mobile-validation.yml)와 같은 캐시 길');
  });
});
