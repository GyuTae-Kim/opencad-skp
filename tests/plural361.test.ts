/**
 * 361차: 수에 따른 말 꼴 감시 넓히기(DWG 468차에서 온 꼴 — 영어·독일어 사전의 「{n} + 복수 명사」가 1에서 틀리는 값).
 * 347차 plural347 (나)는 한국어 원문 {n} 바로 뒤가 셈 단위 표(COUNT_KEY — 개·곳·자리·초·회·줄 …)인 열쇠만 봐서,
 * 다른 단위(장·칸·건·명 …)나 단위 없이 수를 넣는 원문으로 새 열쇠가 들어오면 영어 「{0} images」 꼴을 놓친다.
 * 이 시험은 사전 모든 열쇠의 영어·독일어 값을 같은 꼴(EN_COUNT·DE_COUNT)로 보고, 셈 단위 표 밖에서 걸리는 값은 아래 판정 표(이름 자리·동사·수와 상관없음)와 같아야 한다.
 * 새 값이 걸리면: 1이 될 수 있는 수면 347차처럼 값을 「이름: 수」 꼴로, 셈이 아니면 까닭과 함께 표에 더한다.
 * 361차 셈: 넓힌 셈으로도 새로 고칠 값 0(347차 뒤 새로 생긴 것·놓친 것 없음).
 * 347차 「코어 글」 판정(「선분 {0} · 그리기 {1}회 …」 — 영어 「Draw {1} times」)은 코어 개발 쪽 페이지(dev.ts)의 글이라,
 * 앱 src가 그 글을 만들지도 그 모듈을 가져오지도 않는 동안만 맞다 — 그것도 고정한다.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogs } from '../site/i18n.mjs';

const ROOT = resolve(__dirname, '..');
const en = catalogs.en!;
const de = catalogs.de!;
const KEYS = Object.keys(en);

/** plural347과 같은 꼴 셋(첫 시험이 그 파일 글과 같은지 본다) */
const COUNT_KEY = /\{\d+\}\s?(?:개|곳|자리|자\)|자 |초|분|회|번|겹|줄|단계|바이트|시간)/;
const EN_COUNT = /\{\d+\}\)?\s+(?:[a-z][a-z-]*\s+){0,2}[a-z]+s\b|\{\d+\}\)?\s+(?:were|are|keep|have|exist)\b/;
const DE_COUNT = /\{\d+\}\)?\s+(?:[a-zäöüß][a-zäöüß-]*\s+){0,2}[A-ZÄÖÜ][A-Za-zÄÖÜäöüß-]*|(?:wurden|gibt|daher)\s+(?:nur\s+)?\{\d+\}|\{\d+\}\)?\s+(?:behalten|sind|wurden|werden)\b/;

type Why = '이름 자리' | '동사' | '수와 상관없음';
/** 셈 단위 표 밖 열쇠인데 EN_COUNT에 걸리는 값(361차 실제 사전에서 뽑음) */
const EN_OTHER: [key: string, why: Why][] = [
  ['SketchUp {0} 파일은 SketchUp 3보다 옛 형식(모형 스키마 {1})이라 아직 읽지 못합니다. SketchUp 3 이상(가능하면 2021 이상)에서 다시 저장한 뒤 열어 주세요.', '이름 자리'],
  ['SketchUp {0} 파일의 형식(모형 스키마 {1}, 렌더링 스키마 {2})은 확인한 SketchUp 3~2020 형식과 달라 읽지 못합니다.', '동사'],
  ['{0} 깨져 뒷부분을 읽지 못했습니다', '이름 자리'],
  ['{0} 수 {1}이(가) 말이 되지 않습니다', '동사'],
  ['{0}이(가) 다른 요소 묶음에 속합니다', '이름 자리'],
  ['{0}축에 수직인 단면(+{1} 쪽을 잘라 냄)', '이름 자리'],
  ['클래스 이름 길이 {0}이(가) 말이 되지 않습니다', '동사'],
  ['클래스 칸 {0}을(를) 객체로 가리킵니다', '동사'],
  ['표본에서 비어 있던 모형 기록(0x{0})에 내용이 있어 읽지 않았습니다(SketchUp 2027의 단면 해치 패턴 같은 새 설정일 수 있습니다)', '이름 자리'],
  ['표본으로 확인하지 않은 SketchUp 버전 {0}입니다. 2021~2027 형식으로 읽어 봅니다.', '이름 자리'],
  // 570차: 다시 쓸 토막의 기준(「100 mm」처럼 단위가 붙은 상수) — 뒤의 are는 Pieces의 동사
  ['자르고 남는 토막이 {0}장 있습니다. 크기는 톱날 폭과 가장자리 여유를 뺀 것이고 앞의 수가 결 방향입니다. 짧은 쪽이 {1}보다 작거나 긴 쪽이 {2}보다 작은 것은 적지 않습니다.', '수와 상관없음'],
  ['자르고 남는 토막 가운데 다시 쓸 만한 것은 없습니다. 짧은 쪽이 {0}보다 작거나 긴 쪽이 {1}보다 작은 것은 적지 않습니다.', '수와 상관없음'],
  // 571차: 축의 이름(X·Y·Z)
  ['{0}({1}축)', '이름 자리'],
];
/** 셈 단위 표 밖 열쇠인데 DE_COUNT에 걸리는 값(같은 사전에서 뽑음) */
const DE_OTHER: [key: string, why: Why][] = [
  ['{0} 모형 미리보기(파일 안 그림)', '이름 자리'],
  ['{0} 미리보기', '이름 자리'],
  ['{0} 수 {1}이(가) 말이 되지 않습니다', '이름 자리'],
  ['{0} 접기', '이름 자리'],
  ['{0} 처음 화면', '이름 자리'],
  ['{0} 펼치기', '이름 자리'],
  ['클래스 칸 {0}을(를) 객체로 가리킵니다', '수와 상관없음'],
  // 573차: T홈 — 「ab Tiefe {2}」의 앞 수는 폭이라 1이어도 같다
  ['{0}(T홈, 속의 폭 {1}, 속은 깊이 {2}부터)', '수와 상관없음'],
  // 566차: 옆면 홈의 길이 — 뒤는 「ab …em Ende」라 1이어도 같다
  ['아래 끝부터 길이 {0}', '수와 상관없음'],
  ['위 끝부터 길이 {0}', '수와 상관없음'],
  ['왼쪽 끝부터 길이 {0}', '수와 상관없음'],
  ['오른쪽 끝부터 길이 {0}', '수와 상관없음'],
  // 570차: 「1 Stück」도 같은 꼴(한 장일 때는 붙이지도 않음), 뒤의 둘은 영어 표의 토막 기준(sind는 Stücke의 동사)
  ['{0}({1}장)', '수와 상관없음'],
  ['자르고 남는 토막이 {0}장 있습니다. 크기는 톱날 폭과 가장자리 여유를 뺀 것이고 앞의 수가 결 방향입니다. 짧은 쪽이 {1}보다 작거나 긴 쪽이 {2}보다 작은 것은 적지 않습니다.', '수와 상관없음'],
  ['자르고 남는 토막 가운데 다시 쓸 만한 것은 없습니다. 짧은 쪽이 {0}보다 작거나 긴 쪽이 {1}보다 작은 것은 적지 않습니다.', '수와 상관없음'],
  // 595차: 남은 부품에서 쓸 수 있는 자리 — 뒤는 「ab … vom linken Ende」라 1이어도 같다
  ['쓸 수 있는 자리: 왼쪽 끝에서 {0}, 아래 끝에서 {1}부터 {2} × {3} {4}', '수와 상관없음'],
  // 571차: 단위가 붙은 길이(「0.5 mm」)
  ['{0} 떨어짐', '수와 상관없음'],
  // 579차: 각재의 홈도 566차와 같은 꼴
  ['왼쪽 끝부터 길이 {0}, 폭 {1}, 깊이 {2}', '수와 상관없음'],
  ['오른쪽 끝부터 길이 {0}, 폭 {1}, 깊이 {2}', '수와 상관없음'],
];

/** src 아래 .ts 글(주석 줄 빼고) */
function srcLines(): [file: string, line: number, text: string][] {
  const out: [string, number, string][] = [];
  const walk = (dir: string): void => {
    for (const e of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.ts'))
        readFileSync(join(ROOT, p), 'utf8')
          .split('\n')
          .forEach((t, i) => {
            if (!/^\s*(\/\/|\*|\/\*)/.test(t)) out.push([p, i + 1, t]);
          });
    }
  };
  walk('src');
  return out;
}

describe('361차 수에 따른 말 꼴 감시 넓히기(영어·독일어 모든 열쇠)', () => {
  it('꼴 셋은 plural347의 글과 같다(한쪽만 고치면 두 감시가 갈림)', () => {
    const text = readFileSync(join(ROOT, 'tests/plural347.test.ts'), 'utf8');
    expect([COUNT_KEY, EN_COUNT, DE_COUNT].filter((re) => !text.includes(` = ${String(re)};`)).map(String)).toEqual([]);
  });

  it('셈 단위 표 밖 열쇠의 영어·독일어 값도 「{n} + 복수」는 판정 표와 같다(1에서 틀리는 새 값 0)', () => {
    const others = KEYS.filter((k) => !COUNT_KEY.test(k));
    expect(others.length).toBeGreaterThan(900);
    expect(others.filter((k) => EN_COUNT.test(en[k]!)).map((k) => `${k} ⇒ ${en[k]}`)).toEqual(EN_OTHER.map(([k]) => `${k} ⇒ ${en[k]}`));
    expect(others.filter((k) => DE_COUNT.test(de[k]!)).map((k) => `${k} ⇒ ${de[k]}`)).toEqual(DE_OTHER.map(([k]) => `${k} ⇒ ${de[k]}`));
  });

  it('「코어 글」 판정: 앱 src는 「그리기 N회」 통계 줄을 만들지도, 코어 개발 쪽 모듈을 가져오지도 않는다', () => {
    const hits = srcLines()
      .filter(([, , t]) => /회 · 삼각형|['"]opencad-viewer3d\/(?:src\/)?dev(?:\.[jt]s)?['"]/.test(t))
      .map(([f, i, t]) => `${f}:${i} ${t.trim().slice(0, 100)}`);
    expect(hits).toEqual([]);
  });
});
