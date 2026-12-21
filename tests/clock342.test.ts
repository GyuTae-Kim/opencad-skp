/**
 * 342차 (B) CI: 시간 의존 시험 감사(NC 328·STEP 339·DWG 450차와 같은 주제 — NC #371 idle300: 시험이 앱 함수를 부른 뒤 시계를 따로 잡아 느린 러너에서
 * 앱 시계와 어긋났다). tests/ 전체를 글로 읽어 셋을 본다(정적 — 시간 의존을 재려고 시험을 여러 번·부하를 걸어 돌리지 않는다):
 * ① 진짜 시계로 잰 값(시계 차·그 최댓값 — 잰 시간)이나 따로 읽은 시각을 빼어 견주는 줄(toBeLessThan·toBeGreaterThan·toBeCloseTo·Math.abs·수 견줌) —
 *    그 it 블록(또는 묶음 머리의 beforeEach)에서 시계를 고정하지 않았으면(useFakeTimers·setSystemTime·spyOn(performance·Date, 'now')) 판정한 예외 표(TIMED)에만.
 * ② 진짜 setTimeout 기다림(50 ms 이상) 바로 뒤 단언 — 예외 표(WAITS)에만.
 * ③ 앱 시간 예산(진짜 시계)에 결과가 달린 블록 — 측정 도구 둘레 고르기(measure.ts PROBE_BUDGET_MS — 마우스 6 ms·터치 24 ms)에 기대는 it 블록
 *    (snapCandidatesAt·rig(UNDER — 커서가 선분에서 코어 고르기 거리 밖이라 둘레 고르기가 모서리를 찾는 자리)은 시계를 멈춘다(it 안 또는 묶음 머리 beforeEach).
 *    11-27·11-28 main 배포 실패 둘(measure.test 「포인터가 돌린 자리에서 4화소 안이면…」 — 「모서리에 2/3」 대신 「끝점」: 붐비는 한 러너에서 둘레 고르기가
 *    6 ms에 먼저 끊겨 후보가 줄었다)의 재발 막기 — 342차가 그 두 묶음(마우스·가상 커서 Tab 돌리기)에 묶음 머리 시계 멈춤을 더했다.
 * 셈 밖: for·while 줄(마감 기다림 — 앱에 넘기지 않음)·주석 줄·이 파일. 표·까닭은 .runtime/r342/clock-table.md.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '..');
const SELF = 'tests/clock342.test.ts';
const FILES = (readdirSync(join(ROOT, 'tests'), { recursive: true }) as string[])
  .filter((f) => f.endsWith('.ts'))
  .map((f) => `tests/${f.split(sep).join('/')}`)
  .filter((f) => f !== SELF)
  .sort();
const COMMENT = /^\s*(?:\/\/|\*|\/\*)/;
const FIX = /useFakeTimers\(|setSystemTime\(|spyOn\(\s*(?:performance|Date)\s*,\s*'now'\)/;
const IT = /^\s*(?:it|test)(?:\.\w+)*\(/;
const DESCRIBE = /^\s*describe(?:\.\w+)*\(/;
const LOOP = /\b(?:for|while)\s*\(/;
const COMPARE = /\.toBe(?:Less|Greater)Than(?:OrEqual)?\(|\.toBeCloseTo\(|Math\.abs\(|[\w)\]]\s[<>]=?\s*-?\d/;
const NOW = '(?:performance|Date)\\.now\\(\\)';
/** 잰 시간(시계 차·그 최댓값·반올림)을 받는 이름 */
const DURATION = [
  new RegExp(`(?:const|let|var)\\s+(\\w+)\\s*=\\s*(?:Math\\.\\w+\\(\\s*)?${NOW}\\s*-`),
  new RegExp(`(?:^|[\\s;{(])(\\w+)\\s*=\\s*(?:Math\\.\\w+\\(\\s*)?${NOW}\\s*-`),
  new RegExp(`(\\w+)\\s*=\\s*Math\\.max\\(\\s*\\1\\s*,\\s*${NOW}\\s*-`),
  new RegExp(`\\b(\\w+):\\s*(?:Math\\.\\w+\\(\\s*)?${NOW}\\s*-`),
];
/** 따로 읽은 시각을 받는 이름(시계 차가 아닌 날 시각 — 앱 시각과 빼어 견주면 idle300 꼴) */
const READING = new RegExp(`(?:const|let|var)\\s+(\\w+)\\s*=\\s*${NOW}\\s*;`);
const WAIT = /await new Promise\(\s*\(?(\w+)\)?\s*=>\s*setTimeout\(\s*\1\s*,\s*([\d_]+)\s*\)\s*\)/;
/** 둘레 고르기(앱 시간 예산)에 결과가 달린 블록 */
const BUDGET = /snapCandidatesAt\(|rig\(UNDER/;

interface Found {
  /** ① 파일 → 줄 번호 */
  timed: Record<string, number[]>;
  /** ② 파일 → 줄 번호 */
  waits: Record<string, number[]>;
  /** ③ 시계를 멈추지 않은 둘레 고르기 블록 「파일:줄」 */
  budget: string[];
  /** 진짜 시계를 읽는 파일 수(주석 줄 밖) */
  clockFiles: number;
  /** 둘레 고르기 블록 수(시험 틀) */
  budgetBlocks: number;
}

function scan(): Found {
  const found: Found = { timed: {}, waits: {}, budget: [], clockFiles: 0, budgetBlocks: 0 };
  const now = new RegExp(NOW);
  for (const f of FILES) {
    const lines = readFileSync(join(ROOT, f), 'utf8').split('\n');
    const code = lines.map((l) => (COMMENT.test(l) ? '' : l));
    const clock = code.some((l) => now.test(l));
    if (clock) found.clockFiles++;
    // 줄마다 그 줄이 든 it 블록·묶음 머리(첫 it 전)의 시계 고정
    const blockEnd = (i: number): number => {
      let j = i + 1;
      while (j < code.length && !IT.test(code[j]!) && !DESCRIBE.test(code[j]!)) j++;
      return j;
    };
    const fixedIn = (a: number, b: number): boolean => code.slice(a, b).some((l) => FIX.test(l));
    const frozen: boolean[] = [];
    let head = -1;
    let headFixed = false;
    let itFixed = false;
    let inIt = false;
    code.forEach((l, i) => {
      if (DESCRIBE.test(l)) {
        head = i;
        headFixed = fixedIn(i, blockEnd(i));
        inIt = false;
      } else if (IT.test(l)) {
        inIt = true;
        itFixed = fixedIn(i, blockEnd(i));
        if (BUDGET.test(code.slice(i, blockEnd(i)).join('\n'))) {
          found.budgetBlocks++;
          if (!itFixed && !(head >= 0 && headFixed)) found.budget.push(`${f}:${i + 1}`);
        }
      }
      frozen[i] = (inIt && itFixed) || (head >= 0 && headFixed);
    });
    code.forEach((l, i) => {
      const m = WAIT.exec(l);
      if (!m || LOOP.test(l) || frozen[i] || Number(m[2]!.replace(/_/g, '')) < 50) return;
      if (code.slice(i + 1, i + 4).some((x) => /\bexpect(?:\.soft)?\(/.test(x))) (found.waits[f] ??= []).push(i + 1);
    });
    if (!clock) continue;
    const durations = new Set<string>();
    const readings = new Set<string>();
    for (const l of code) {
      for (const re of DURATION) {
        const m = re.exec(l);
        if (m) durations.add(m[1]!);
      }
      const r = READING.exec(l);
      if (r) readings.add(r[1]!);
    }
    const used = (l: string): boolean =>
      [...durations].some((n) => new RegExp(`(?:^|[^\\w$])${n}\\b`).test(l)) ||
      [...readings].some((n) => new RegExp(`(?:^|[^\\w$.])${n}\\s*-\\s|\\s-\\s*${n}\\b`).test(l)) ||
      now.test(l);
    code.forEach((l, i) => {
      if (l && !LOOP.test(l) && !frozen[i] && COMPARE.test(l) && used(l)) (found.timed[f] ??= []).push(i + 1);
    });
  }
  return found;
}

/**
 * ① 판정한 예외(파일 → [줄 수, 까닭]): 모두 「성능 한도」 — 시험 혼자 잰 동기 일(해석·글 만들기·저장소 읽기·앱 세우기)의 시간을 한도와 견준다.
 * 앱에 시각을 넘기지 않고 앱 시계와 견주지 않는다(idle300 꼴 아님 — 시계를 멈추면 재는 뜻이 없어진다). 지난 30일 시험 실패에 없음(.runtime/r342/clock-table.md)
 */
const TIMED: Record<string, [lines: number, why: string]> = {
  'tests/app/address260.test.ts': [1, '성능 한도 — (라) 아주 긴 주소 다루기 처리 시간 5초 밑'],
  'tests/app/extreme267.test.ts': [1, '성능 한도 — 큰·작은 길이·넓이·부피 글 만들기(분수 줄이기) 0.5초 밑'],
  'tests/app/inject350.test.ts': [1, '성능 한도 — 「(a+)+$」 꼴 이름·값이 든 재질 XML 스무 번·파일 하나 해석 2초 밑(파일 글로 만드는 정규식 0 — 350차)'],
  'tests/app/inp302.test.ts': [1, '기록만 — 입력마다 잰 동기 시간 200 ms 넘음 목록을 콘솔에 적을 뿐 단언하지 않음(재기 시험)'],
  'tests/app/numedge295.test.ts': [3, '성능 한도 — 극단 값 넣기 한 번 1초 밑(멈춤 없음)'],
  'tests/app/numinput271.test.ts': [1, '성능 한도 — 측정값 칸 글 하나 읽기 2초 밑(멈춤 없음)'],
  'tests/app/openlink304.test.ts': [2, '성능 한도 — 아주 긴 주소·열쇠로 열기 5초 밑'],
  'tests/app/storedvalues301.test.ts': [2, '성능 한도 — 앱 세우기 4초·수 MB 저장 값 읽기 2초·쓰기 3초 밑'],
  'tests/large.test.ts': [1, '성능 한도 — 큰 모형 해석 진척 알림 사이 가장 긴 틈 4초(큰 표본 8초) 밑'],
  'tests/mfc.test.ts': [1, '성능 한도 — 해석 5초 밑'],
  'tests/robust.test.ts': [5, '성능 한도 — 깨진·악의 표본 해석 20·30·10·10·2초 밑(멈추지 않음 — 528차: 기하급수 배치를 형상 있는·없는 둘로)'],
  'tests/solid.test.ts': [1, '성능 한도 — 닫힌 몸체 부피 셈 2초 밑'],
};
/** ② 판정한 예외(파일 → [자리 수, 까닭]) — 늦게 오면 덜 볼 뿐 깨지지 않는 단언 */
const WAITS: Record<string, [sites: number, why: string]> = {
  // 350차: keyrepeat294(2)·numedge295(1)의 찾기 칸 200 ms 기다림은 「미룬 다시 그리기가 돌 때까지」(조건)로 바뀌어 표에서 뺐다(sleeps350)
  'tests/inflatepipe.test.ts': [2, '흐름 제어 — 몫을 다 쓴 뒤 더 기다려도 조각이 늘지 않음(150·100 ms) — 늦으면 덜 볼 뿐'],
};

describe('342차 (B) 시간 의존 시험 — 고정 없이 진짜 시계로 견주는 줄·진짜 기다림 뒤 단언은 판정한 예외뿐, 둘레 고르기 블록은 시계를 멈춘다', () => {
  const found = scan();
  it('① 잰 시간·따로 읽은 시각을 견주는 줄(고정 없음)은 예외 표 그대로', () => {
    const got = Object.fromEntries(Object.entries(found.timed).map(([f, l]) => [f, l.length]));
    const want = Object.fromEntries(Object.entries(TIMED).map(([f, [n]]) => [f, n]));
    const why = Object.entries(found.timed).map(([f, l]) => `${f}: ${l.join(',')}${TIMED[f] ? '' : ' — 새 자리(시계를 멈추거나 까닭과 함께 표에)'}`);
    expect(got, why.join('\n')).toEqual(want);
    for (const [f, [, w]] of Object.entries(TIMED)) expect(w.length, `${f} 까닭`).toBeGreaterThan(10);
    expect(found.clockFiles, '시험 틀 — 진짜 시계를 읽는 시험 파일').toBeGreaterThan(50);
  });
  it('② 진짜 setTimeout 기다림(50 ms 이상) 바로 뒤 단언은 예외 표 그대로', () => {
    const got = Object.fromEntries(Object.entries(found.waits).map(([f, l]) => [f, l.length]));
    const want = Object.fromEntries(Object.entries(WAITS).map(([f, [n]]) => [f, n]));
    expect(got, Object.entries(found.waits).map(([f, l]) => `${f}: ${l.join(',')}`).join('\n')).toEqual(want);
  });
  it('③ 둘레 고르기(앱 시간 예산 6 ms)에 기대는 it 블록은 모두 시계를 멈춘다(11-27·11-28 배포 실패 꼴)', () => {
    expect(found.budget, found.budget.join('\n')).toEqual([]);
    expect(found.budgetBlocks, '시험 틀 — 둘레 고르기 블록').toBeGreaterThan(4);
  });
});
