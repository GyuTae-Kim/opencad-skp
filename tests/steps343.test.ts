/**
 * 343차 (B) CI: 워크플로 되풀이 단계 감사(NC 329차와 같은 주제 — 표 .runtime/r343/steps-table.md).
 * 같은 단계 글이 여러 워크플로·작업에 복사돼 있다(체크아웃·setup-node·npm ci·러너 줄·글꼴 캐시 열쇠·받기·깔기·남기기·Chrome 데우기·lighthouse 깔기·도구 기다림·
 * 검사 실패 주석·시험 조각 — 13묶음 37단계, 조건부 npm ci 2를 더해 39자리). 한 자리만 고치면 나머지가 옛 꼴로 남는다 — 최근 20커밋 가운데 7이 같은 단계를
 * 손으로 여러 자리에서 함께 고쳤다(341차 npm ci 7·334차 setup-node 5·321차 lighthouse 2·312차 검사 실패 주석 2·291차 캐시 v5·289차 러너 줄·287차 글꼴 캐시).
 * 묶는 꼴(로컬 복합 액션 — 단계 이름이 「Run ./.github/actions/…」로 바뀜, 재사용 워크플로 — 검사 이름이 바뀜)은 가르기 작업(ci.yml triage — 단계 이름으로
 * 준비 갈래를 고름)·워크플로 글을 읽는 시험 여럿과 맞물리므로, 워크플로 글은 그대로 두고 「같은 단계 글은 모든 자리에서 같다」를 고정한다(NC steps329 꼴):
 * 묶음마다 자리(파일 작업)와 그 수, 주석·빈 줄을 뺀 단계 글이 모두 같은지. 일부러 다른 자리는 EXTRA·RENAMED에 그 줄과 까닭을 적어 빼고 견준다
 * (그 줄이 없어지면 낡은 예외로 실패). 한 자리만 고치면 이 시험이 실패해 나머지 자리를 알려 준다 — 자리를 늘리거나 줄이면 이 표를 함께 고친다.
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const FILES = ['ci.yml', 'deploy.yml', 'mobile-validation.yml'] as const;
const read = (f: string): string => readFileSync(join(ROOT, '.github/workflows', f), 'utf8');

interface Step {
  /** 파일:줄 */
  at: string;
  /** 파일 작업 */
  where: string;
  /** 주석·빈 줄을 뺀 단계 글(단계 들여쓰기 6칸을 당김 — 첫 줄은 「- 」로 시작) */
  lines: string[];
}

/** 워크플로 글 → 작업마다 steps 아래 단계(yaml 꾸러미 없이 들여쓰기로 — 단계 머리 6칸 「- 」, 단계 안 8칸 이상) */
function stepsOf(file: string): Step[] {
  const out: Step[] = [];
  let inJobs = false;
  let inSteps = false;
  let job = '';
  let cur: Step | null = null;
  const lines = read(file).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i]!;
    if (/^[A-Za-z]/.test(l)) {
      inJobs = /^jobs:\s*$/.test(l);
      inSteps = false;
      cur = null;
      continue;
    }
    if (!inJobs || !l.trim() || /^\s*#/.test(l)) continue;
    const jm = /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(l);
    if (jm) {
      job = jm[1]!;
      inSteps = false;
      cur = null;
      continue;
    }
    if (/^ {4}\S/.test(l)) {
      inSteps = /^ {4}steps:\s*$/.test(l);
      cur = null;
      continue;
    }
    if (!inSteps) continue;
    if (/^ {6}- /.test(l)) {
      cur = { at: `${file}:${i + 1}`, where: `${file} ${job}`, lines: [l.slice(6).trimEnd()] };
      out.push(cur);
    } else if (cur && /^ {8}/.test(l)) cur.lines.push(l.slice(6).trimEnd());
  }
  return out;
}

const CI = 'ci.yml test';
const BUILD = 'deploy.yml build';
const DTEST = 'deploy.yml test';
const DEPLOY = 'deploy.yml deploy';
const BASE = 'deploy.yml baseline-reports';
const MOBILE = 'mobile-validation.yml validate-mobile';

/** 되풀이 단계 묶음: [이름, 단계 첫 줄 꼴, 자리(파일 작업)] */
const GROUPS: [name: string, head: RegExp, where: string[]][] = [
  ['체크아웃', /^- uses: actions\/checkout@/, [CI, BUILD, DTEST, DEPLOY, BASE, MOBILE]],
  ['setup-node(.nvmrc·npm 캐시)', /^- uses: actions\/setup-node@/, [CI, BUILD, DTEST, BASE, MOBILE]],
  ['npm ci 단계', /^- run: npm ci\b/, [CI, BUILD, DTEST, BASE, MOBILE]],
  ['러너 줄(Runner info)', /^- name: Runner info$/, [CI, DTEST, MOBILE]],
  ['글꼴 캐시 열쇠', /^- name: Pick the Korean glyph cache key$/, [BASE, MOBILE]],
  ['글꼴 캐시 받기', /^- name: Restore the Korean glyph files of the last install$/, [BASE, MOBILE]],
  ['Chrome 데우기', /^- name: Start warming Chrome in the background$/, [BASE, MOBILE]],
  ['글꼴 깔기(뒤에서)', /^- name: Start installing Korean glyphs in the background$/, [BASE, MOBILE]],
  ['lighthouse 깔기(뒤에서)', /^- name: Start installing lighthouse in the background$/, [BASE, MOBILE]],
  ['도구 기다림', /^- name: Wait for mobile audit tools /, [BASE, MOBILE]],
  ['글꼴 남기기', /^- name: Save the Korean glyph files for /, [BASE, MOBILE]],
  ['검사 실패 주석', /^- name: Show check failures as annotations$/, [BUILD, MOBILE]],
  ['시험 조각', /^- run: npx vitest run --shard=/, [CI, DTEST]],
];

const PROVEN = "  if: steps.proven.outputs.proven != 'true'";
const PROVEN_WHY = '315차 — main 커밋 트리를 PR 머리의 시험 조각이 모두 통과했으면 받기·설치·vitest를 건너뛴다';
const PREFIX_WHY = '297차 — PR 휴대폰 검사는 같은 OS·CPU의 앞 이미지 판 캐시도 받는다(restore-keys 머리), main 배포는 정확한 열쇠만 남긴다';
/** 일부러 다른 자리: [자리, 묶음, 그 자리에만 있는 줄(앞부분), 까닭] — 견주기 전에 그 줄을 뺀다 */
const EXTRA: [where: string, group: string, line: string, why: string][] = [
  [DTEST, '체크아웃', PROVEN, PROVEN_WHY],
  [DTEST, 'setup-node(.nvmrc·npm 캐시)', PROVEN, PROVEN_WHY],
  [DTEST, 'npm ci 단계', PROVEN, PROVEN_WHY],
  [DTEST, '시험 조각', PROVEN, PROVEN_WHY],
  [MOBILE, '글꼴 캐시 열쇠', '    echo "prefix=noto-cjk-', PREFIX_WHY],
  [MOBILE, '글꼴 캐시 받기', '    restore-keys: ', PREFIX_WHY],
];
/** 단계 이름이 일부러 다른 묶음: 묶음 → [자리, 이름 줄, 까닭] — 이름 줄을 빼고 견준다 */
const RENAMED: Record<string, [where: string, name: string, why: string][]> = {
  '글꼴 남기기': [
    [BASE, '- name: Save the Korean glyph files for the mobile check', 'main 배포가 남긴 캐시는 PR 휴대폰 검사·다음 배포가 받는다'],
    [MOBILE, '- name: Save the Korean glyph files for re-runs', 'PR 실행이 남긴 캐시는 그 PR을 다시 돌릴 때만 받는다'],
  ],
};

describe('343차 (B) 워크플로 되풀이 단계 — 같은 단계 글은 모든 자리에서 같다', () => {
  const all = FILES.flatMap(stepsOf);

  it('13묶음 37단계: 묶음마다 자리(파일 작업)가 표와 같고, 일부러 다른 줄(EXTRA·RENAMED)을 뺀 단계 글이 모두 같다', () => {
    const bad: string[] = [];
    let places = 0;
    for (const [group, head, where] of GROUPS) {
      const found = all.filter((s) => head.test(s.lines[0]!));
      places += found.length;
      const got = found.map((s) => s.where).sort();
      if (JSON.stringify(got) !== JSON.stringify([...where].sort())) {
        bad.push(`${group}: 자리 ${got.join(', ') || '없음'} — 표는 ${where.join(', ')}(자리를 늘리거나 줄였으면 이 표와 .runtime 표를 함께)`);
        continue;
      }
      const texts = found.map((s) => {
        let lines = [...s.lines];
        for (const [w, g, line] of EXTRA) {
          if (w !== s.where || g !== group) continue;
          const k = lines.findIndex((x) => x.startsWith(line));
          if (k < 0) bad.push(`${group} ${s.at}: 일부러 다른 줄 「${line.trim()}」이 없음(낡은 예외 — EXTRA에서 지운다)`);
          else lines.splice(k, 1);
        }
        const renamed = RENAMED[group]?.find(([w]) => w === s.where);
        if (renamed) {
          if (lines[0] !== renamed[1]) bad.push(`${group} ${s.at}: 이름 줄 「${lines[0]}」 — RENAMED는 「${renamed[1]}」`);
          lines = lines.slice(1);
        }
        return { at: s.at, text: lines.join('\n') };
      });
      const first = texts[0]!;
      for (const t of texts.slice(1)) {
        if (t.text === first.text) continue;
        const a = first.text.split('\n');
        const b = t.text.split('\n');
        const k = a.findIndex((x, i) => x !== b[i]);
        const i = k < 0 ? a.length : k;
        bad.push(`${group}: ${t.at}이 ${first.at}과 다름 — ${i + 1}째 줄 「${(b[i] ?? '(없음)').trim().slice(0, 80)}」 ≠ 「${(a[i] ?? '(없음)').trim().slice(0, 80)}」 (한 자리만 고쳤으면 나머지도)`);
      }
    }
    if (places !== 37) bad.push(`단계 자리 ${places} — 37`);
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });

  it('조건부 npm ci 2(휴대폰 검사 기준 빌드 — 의존성이 다를 때)의 명령이 npm ci 단계 명령과 같고, 시험 조각 수(matrix)가 두 작업의 /N과 같다', () => {
    const bad: string[] = [];
    const step = all.find((s) => s.where === CI && /^- run: npm ci\b/.test(s.lines[0]!))!.lines[0]!.replace(/^- run: /, '');
    const inline: string[] = [];
    for (const f of FILES)
      for (const l of read(f).split('\n')) {
        if (/^\s*#/.test(l)) continue;
        const m = /\bthen (npm ci\b[^;]*);/.exec(l);
        if (m) inline.push(`${f}: ${m[1]}`);
      }
    if (inline.length !== 2) bad.push(`조건부 npm ci ${inline.length} — 2(mobile-validation 기준 빌드)`);
    for (const c of inline) if (c.replace(/^[^:]+: /, '') !== step) bad.push(`조건부 「${c}」 — 단계 꼴 「${step}」과 다름`);
    for (const f of ['ci.yml', 'deploy.yml']) {
      const text = read(f);
      const n = /^ {8}shard: \[([\d, ]+)\]$/m.exec(text)?.[1]?.split(',').length ?? 0;
      const slashes = [...text.matchAll(/matrix\.shard \}\}\/(\d+)/g)].map((m) => Number(m[1]));
      if (!n || !slashes.length || slashes.some((x) => x !== n)) bad.push(`${f}: 시험 조각 matrix ${n} · 이름·vitest·끊긴 조각 단계의 /N ${slashes.join('·')}`);
    }
    expect(bad, `어긴 것 ${bad.length}\n${bad.join('\n')}`).toEqual([]);
  });
});
