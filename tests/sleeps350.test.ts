/**
 * 350차 (B) CI: 시험 속 고정 대기 감사(NC 336차와 같은 주제 — 공용 규칙 13번 「기다림은 시간과 조건으로」). 진짜 시계로 정한 시간을 기다리는
 * `await new Promise((r) => setTimeout(r, N))` 꼴은 CI 시간을 늘리고(되풀이·여러 번 부르는 도우미 안이면 곱으로), 부하에서 기다리던 일(미룬 다시 그리기 등)보다
 * 먼저 끝나 그 일의 늦은 시계를 다음 it으로 넘긴다. 셈(350차 — .runtime/r350/sleeps-table.md): 고치기 전 157자리·정적 합 1,576 ms, 100 ms 이상 7
 * (찾기 칸 120 ms 미룸을 200 ms로 기다린 다섯 — 350차가 「다시 그리기가 돌 때까지」로 바꿈 — 와 inflatepipe 「더 늘지 않음」 둘), 0 ms 아닌 고리 안 대기는
 * 조건 기다림의 물음 간격뿐. 정적 판정(tests/ 아래 .ts, 이 파일 밖 — 주석 줄 밖):
 * ① 100 ms 이상 고정 대기는 표(LONG)뿐 ② 매개로 받은 시간 대기는 표(PARAM)뿐 ③ 0 ms 아닌 고리 안 고정 대기는 표(POLLS — 조건 물음)뿐 ④ 정적 합은 예산 안
 * ⑤ (369차) vi.waitFor·waitUntil은 물음 간격을 준다(기본 50 ms 물음 0).
 * 고리 안 = 그 줄 앞에 for·while 머리가 있거나, 그 줄을 감싼 블록 머리(들여쓰기로 찾음 — if·else·try 블록은 더 위로)가 for·while·do.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const SELF = 'tests/sleeps350.test.ts';
const FILES = (readdirSync(join(ROOT, 'tests'), { recursive: true }) as string[])
  .filter((f) => f.endsWith('.ts'))
  .map((f) => `tests/${f.split(sep).join('/')}`)
  .filter((f) => f !== SELF)
  .sort();
const COMMENT = /^\s*(?:\/\/|\*|\/\*)/;
/** 고정 대기: 같은 줄의 new Promise 해결 이름을 setTimeout이 부른다(시간 없으면 0) */
const WAIT = /new Promise(?:<[^>]*>)?\(\s*\(?\s*(\w+)\s*\)?\s*=>\s*\{?\s*setTimeout\(\s*(\w+)\s*(?:,\s*([\w.]+)\s*)?\)/g;
const indent = (l: string): number => /^\s*/.exec(l)![0].length;

interface Site {
  file: string;
  line: number;
  /** ms(매개면 null) */
  ms: number | null;
  loop: boolean;
}

function scan(): Site[] {
  const out: Site[] = [];
  for (const file of FILES) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    const lines = text.split('\n');
    const consts = new Map<string, number>();
    for (const m of text.matchAll(/(?:const|let)\s+(\w+)\s*=\s*([\d_]+)\s*;/g)) consts.set(m[1]!, Number(m[2]!.replace(/_/g, '')));
    lines.forEach((l, i) => {
      if (COMMENT.test(l)) return;
      for (const m of l.matchAll(WAIT)) {
        if (m[1] !== m[2]) continue;
        const arg = m[3];
        const ms = arg === undefined ? 0 : /^[\d_]+$/.test(arg) ? Number(arg.replace(/_/g, '')) : (consts.get(arg) ?? null);
        let loop = /\b(?:for|while)\s*\(/.test(l.slice(0, m.index));
        let ind = indent(l);
        for (let j = i - 1; !loop && j >= 0; j--) {
          const t = lines[j]!;
          if (!t.trim() || COMMENT.test(t) || indent(t) >= ind) continue;
          if (/^\s*(?:\}\s*)?(?:if|else|try|catch|finally)\b|^\s*\{/.test(t)) {
            ind = indent(t);
            continue;
          }
          loop = /^\s*(?:for|while)\s*\(|^\s*do\b/.test(t);
          break;
        }
        out.push({ file, line: i + 1, ms, loop });
      }
    });
  }
  return out;
}

/** ① 100 ms 이상 고정 대기(파일 → [ms 목록, 까닭]) */
const LONG: Record<string, [ms: number[], why: string]> = {
  'tests/inflatepipe.test.ts': [[150, 100], '흐름 조절 — 몫을 다 쓴 뒤 더 기다려도 조각이 늘지 않음(없음 확인이라 조건으로 못 바꿈 — clock342 WAITS)'],
};
/** ② 매개로 받은 시간 대기(파일 → [자리 수, 까닭]) */
const PARAM: Record<string, [sites: number, why: string]> = {
  'tests/texprep.test.ts': [1, '가짜 그림 풀기·PNG 늦춤 later(ms) — 시험이 주는 값으로 일의 차례를 흉내(기본 0)'],
};
/** ③ 0 ms 아닌 고리 안 고정 대기(파일 → [ms 목록, 까닭]) — 모두 마감 시간 안 조건 기다림의 물음 간격 */
const POLL = '조건 기다림(until·choose 꼴 — 마감 시간 안 조건)의 물음 간격';
const POLLS: Record<string, [ms: number[], why: string]> = {
  'tests/app/backbutton290.test.ts': [[5], POLL],
  // 523차: 여는 길 견주기 — 최근 문서 줄이 그려질 때까지(마감 5초) 5 ms마다 묻는다(backbutton290과 같은 꼴)
  'tests/app/openpaths523.test.ts': [[5], POLL],
  // 369차: extreme267 장면 하나 재생의 20 ms 걸음은 가짜 시계로 넘긴다(진짜 시계 기다림 0 — 표에서 뺌)
  'tests/app/filenames.test.ts': [[10], POLL],
  'tests/app/inputerror245.test.ts': [[10], POLL],
  'tests/app/labelname244.test.ts': [[10], POLL],
  'tests/app/latecall257.test.ts': [[10], POLL],
  'tests/app/listeners254.test.ts': [[10], POLL],
  'tests/app/liveregion291.test.ts': [[10], POLL],
  'tests/app/putlive251.test.ts': [[10], POLL],
  'tests/app/targetsize235.test.ts': [[10], POLL],
  'tests/app/titlelang252.test.ts': [[10], POLL],
  // 366차: uilang232는 매크로 작업마다 묻는다(0 ms — 279차 uilang238 꼴, 표에서 뺌)
  // SKP STL 변환 쪽 화면 시험: 가짜 변환기의 차례가 끝날 때까지(until — 마감 5초) 2 ms마다 묻는다(STEP 변환 쪽 page 시험과 같은 꼴)
  'tests/convert/page.test.ts': [[2], POLL],
  // 477차: 변환 쪽 「목록 비우기」 뒤 넣기 시험도 같은 꼴(until — 마감 5초, 2 ms마다; STEP clearadd487과 같은 꼴)
  'tests/convert/clearadd477.test.ts': [[2], POLL],
  'tests/inflatepipe.test.ts': [[5], POLL],
  'tests/restore.test.ts': [[1, 1, 1], '흉내 받기 차례(1 ms) 고리 — 조건 기다림'],
};
/** ④ 정적 합 예산(ms) — 350차 고친 뒤 셈에 여유 조금. 늘리려면 ①·③ 표와 까닭을 먼저 */
const BUDGET_MS = 600;

/**
 * ⑤ 369차(CI — 실시간 기다림): vi.waitFor·vi.waitUntil 부름 괄호 안에 물음 간격(interval)이 없으면 vitest 기본 50 ms마다 묻는다 —
 * 조건이 이미 서도 다음 물음까지 진짜 시계로 기다린다(고치기 전 40자리·6파일, 나머지 99자리는 interval 5). 「파일:줄」 목록과 모든 자리 수
 */
function bareWaits(): { bare: string[]; all: number } {
  const bare: string[] = [];
  let all = 0;
  for (const file of FILES) {
    // 570차: 간격을 적지 않았을 때의 값(5 ms — tests/idle-wait.ts)을 지키는 시험
    if (file === 'tests/idlewait.test.ts') continue;
    const text = readFileSync(join(ROOT, file), 'utf8');
    const lines = text.split('\n');
    for (const m of text.matchAll(/\bvi\s*\.\s*wait(?:For|Until)\s*\(/g)) {
      const line = text.slice(0, m.index).split('\n').length;
      if (COMMENT.test(lines[line - 1]!)) continue;
      all++;
      let depth = 0;
      let end = m.index + m[0].length - 1;
      for (; end < text.length; end++) {
        if (text[end] === '(') depth++;
        else if (text[end] === ')' && --depth === 0) break;
      }
      if (!/\binterval\s*:/.test(text.slice(m.index, end + 1))) bare.push(`${file}:${line}`);
    }
  }
  return { bare, all };
}

describe('350차 (B) 시험 속 고정 대기 — 100 ms 이상·매개·고리 안 대기는 판정한 표뿐, 정적 합은 예산 안', () => {
  const sites = scan();
  const group = (pick: (s: Site) => boolean): Record<string, number[]> => {
    const out: Record<string, number[]> = {};
    for (const s of sites.filter(pick)) (out[s.file] ??= []).push(s.ms ?? -1);
    return out;
  };
  const where = (pick: (s: Site) => boolean): string =>
    sites
      .filter(pick)
      .map((s) => `${s.file}:${s.line} ${s.ms ?? '매개'} ms${s.loop ? ' 고리' : ''}`)
      .join('\n');

  it('① 100 ms 이상 고정 대기는 표 그대로(새 자리는 조건 기다림으로 — 까닭이 있으면 표에)', () => {
    const long = (s: Site): boolean => s.ms !== null && s.ms >= 100;
    expect(group(long), where(long)).toEqual(Object.fromEntries(Object.entries(LONG).map(([f, [ms]]) => [f, ms])));
    for (const [f, [, w]] of Object.entries(LONG)) expect(w.length, `${f} 까닭`).toBeGreaterThan(10);
  });
  it('② 매개로 받은 시간 대기는 표 그대로', () => {
    const got = Object.fromEntries(Object.entries(group((s) => s.ms === null)).map(([f, l]) => [f, l.length]));
    expect(got, where((s) => s.ms === null)).toEqual(Object.fromEntries(Object.entries(PARAM).map(([f, [n]]) => [f, n])));
  });
  it('③ 0 ms 아닌 고리 안 고정 대기는 표 그대로(조건 물음 간격 — 횟수로 기다리는 고리 0)', () => {
    const polls = (s: Site): boolean => s.loop && s.ms !== 0;
    expect(group(polls), where(polls)).toEqual(Object.fromEntries(Object.entries(POLLS).map(([f, [ms]]) => [f, ms])));
    for (const [f, [ms]] of Object.entries(POLLS)) expect(Math.max(...ms), `${f} 물음 간격`).toBeLessThanOrEqual(20);
  });
  it('④ 정적 합은 예산 안 · 시험 틀(셈이 자리를 찾음)', () => {
    const sum = sites.reduce((s, x) => s + (x.ms ?? 0), 0);
    expect(sum, `정적 합 ${sum} ms(자리 ${sites.length})`).toBeLessThanOrEqual(BUDGET_MS);
    expect(sites.length, '시험 틀 — 고정 대기 자리').toBeGreaterThan(100);
    expect(sites.filter((s) => s.loop && s.ms === 0).length, '시험 틀 — 0 ms 틱 고리(settle 꼴)').toBeGreaterThan(50);
  });
  it('⑤ vi.waitFor·vi.waitUntil은 물음 간격(interval)을 준다 — 기본 50 ms로 묻는 자리 0(369차)', () => {
    const { bare, all } = bareWaits();
    expect(bare, `물음 간격 없는 ${bare.length}(interval: 5 꼴로 — 마감은 그대로)\n${bare.join('\n')}`).toEqual([]);
    expect(all, '시험 틀 — vi.waitFor·waitUntil 자리').toBeGreaterThan(100);
  });
});
