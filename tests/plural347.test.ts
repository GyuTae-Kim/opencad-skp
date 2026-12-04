/**
 * 347차: 수에 따른 말 꼴 감사(NC 333차와 같은 주제) — 사전 site/locales 네 파일과 src 틀 글의 수 자리가 그 수(0·1·2)에서 말이 맞는지.
 * (가) 한국어 원문: 수 자리 바로 뒤 받침 조사는 두 꼴(「이(가)」·「을(를)」 — 앱이 이미 쓰던 「{0}을(를) 불러오지 못했습니다.」 꼴)로 — 사전 열쇠·src 틀 글 모두 한 꼴 0
 *     (고친 여섯: mfcstream.ts 수·길이·칸 번호 다섯, mfcstate.ts 「{0}이(가) 다른 요소 묶음에 속합니다」 — 이름 자리지만 넣는 글이 「모서리 정점」·「고리 모서리」 둘뿐이고 「모서리 정점가」였다).
 * (나) 영어·독일어: 수 자리(한국어 원문 {n} 바로 뒤에 「개」 같은 셈 단위) 뒤 복수 명사·복수 동사 꼴은 아래 판정 표(늘 2 이상·한도 값·이름 자리·코어 글·수와 상관없는 낱말)와 같다.
 *     1이 될 수 있는 열쇠는 값만 「이름: 수」 꼴로 바꿨다(en 43 · de 37 — 원문 열쇠·새 원문 0). 늘 2 이상인 판정은 그 src 조건 글로 고정한다.
 * (다) 넣어 봄: 고친 열쇠에 수 0·1·2를 넣어 다섯 언어로 옮긴 글 — 한글 남음 0, 영어·독일어 「1 + 복수」 0, 한국어 수 뒤 조사 어긋남 0.
 * (라) 일본어·중국어: 수 자리 뒤 「つ」 꼴(10 이상에서 틀림)·「两」 0(조수사 個·件·回·个·条는 수와 상관없음).
 * 셈 밖: 코어 안(코어 dev.ts 「그리기 {1}회」)·site-kit 안. 사용자 결정 거리: Intl.PluralRules로 단·복수 열쇠 나누기(NC 333차가 올림 — 다시 제안하지 않음).
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { catalogs, translate } from '../site/i18n.mjs';

const ROOT = resolve(__dirname, '..');
const LANGS = ['en', 'ja', 'zh-CN', 'de'] as const;
const en = catalogs.en!;
const de = catalogs.de!;
const KEYS = Object.keys(en);

/** 수 자리 열쇠: 한국어 원문 {n} 바로 뒤에 셈 단위 */
const COUNT_KEY = /\{\d+\}\s?(?:개|곳|자리|자\)|자 |초|분|회|번|겹|줄|단계|바이트|시간)/;
/** 영어 값: 수 자리 뒤(꾸밈말 둘까지) 복수 명사, 또는 수 자리 뒤 복수 동사 */
const EN_COUNT = /\{\d+\}\)?\s+(?:[a-z][a-z-]*\s+){0,2}[a-z]+s\b|\{\d+\}\)?\s+(?:were|are|keep|have|exist)\b/;
/** 독일어 값: 수 자리 뒤(꾸밈말 둘까지) 이름씨, 「wurden/gibt/daher (nur) {n}」, 수 자리 뒤 복수 동사 */
const DE_COUNT = /\{\d+\}\)?\s+(?:[a-zäöüß][a-zäöüß-]*\s+){0,2}[A-ZÄÖÜ][A-Za-zÄÖÜäöüß-]*|(?:wurden|gibt|daher)\s+(?:nur\s+)?\{\d+\}|\{\d+\}\)?\s+(?:behalten|sind|wurden|werden)\b/;
/** 받침 조사 한 꼴(두 꼴은 뒤에 괄호 — 「이(가)」·「을(를)」) */
const ONE_FORM = /\{\d+\}(?:은|는|이|가|을|를|와|과|으로|로)(?![(가-힣])/;
const SRC_ONE_FORM = /\$\{[^{}]+\}(?:은|는|이|가|을|를|와|과|으로|로)(?![(가-힣])/;

type Why = '늘 2 이상' | '한도 값' | '이름 자리' | '코어 글' | '수와 상관없음' | '긴 값만';
/** 고친 뒤에도 EN_COUNT에 걸리는 수 자리 열쇠(347차 실제 사전에서 뽑음 — .runtime/r347/plural-table.md ③~⑥) */
const EN_KEEP: [key: string, why: Why][] = [
  ['"{0}" 정의의 인스턴스 {1}개를 모두 고릅니다', '늘 2 이상'],
  ['{0} ({1}개)', '늘 2 이상'],
  ['{0} 자리에 새 {1} 객체가 있습니다', '이름 자리'],
  ['{0}자 문자열이 파일 끝을 넘습니다(파일이 잘렸습니다)', '수와 상관없음'],
  ['객체가 {0}개를 넘습니다', '한도 값'],
  ['놓은 파일 {0}개 가운데 "{1}"만 열었습니다', '늘 2 이상'],
  ['단면 평면이 너무 많아 {0}개까지만 담았습니다', '한도 값'],
  ['단면은 한 번에 {0}개까지라 {1}개는 적용하지 않았습니다.', '한도 값'],
  ['모서리가 너무 많아(선분 {0}개 한도) 일부 모서리는 그리지 않았습니다', '한도 값'],
  ['모형 바로 아래 그룹·컴포넌트가 {0}개로 많아, 화면이 느려지지 않게 하나씩 고르기를 껐습니다. 태그와 재질로 나눠 보세요.', '한도 값'],
  ['모형 바로 아래 항목이 {0}개로 많아 메시를 나누지 않고, 숨기기·강조는 메시 안 구간으로 합니다.', '한도 값'],
  ['무늬를 입힐 면이 너무 많아(정점 {0}개 한도) 일부 면은 무늬 없이 평균색으로 그렸습니다', '한도 값'],
  ['문자가 너무 많아 {0}개까지만 담았습니다', '한도 값'],
  ['보조선이 너무 많아 {0}개까지만 담았습니다', '한도 값'],
  ['선분 {0} · 그리기 {1}회 · 삼각형 {2} · CPU {3} ms · {4}×{5}@{6}{7}{8} {9} {10} {11} {12}', '코어 글'],
  ['장면에서 다시 보이는 숨긴 개체가 너무 많아(노드 {0}개·정점 {1}개 한도) 일부는 장면에서도 숨긴 채 둡니다', '한도 값'],
  ['전체 값 보기({0}자)', '긴 값만'],
  ['정의가 {0}겹보다 깊게 겹쳤습니다', '한도 값'],
  ['찾은 항목 {0}개 중 처음 {1}개', '늘 2 이상'],
  ['처음 {0}개만 보입니다.', '한도 값'],
  ['처음 {0}줄만 보입니다. 펼친 노드를 접어 보세요.', '한도 값'],
  ['치수가 너무 많아 {0}개까지만 담았습니다', '한도 값'],
  ['컴포넌트 {0}개', '늘 2 이상'],
  ['태그 폴더가 {0}겹보다 깊어 안쪽을 읽지 않았습니다', '한도 값'],
  ['형상이 너무 커서(펼친 면 정점 {0}개 한도) 일부만 그렸습니다', '한도 값'],
  ['고른 안내 {0}개 지우기', '늘 2 이상'],
  ['고른 안내 {0}개 지우기 (Delete)', '늘 2 이상'],
];
/** 고친 뒤에도 DE_COUNT에 걸리는 수 자리 열쇠(같은 사전에서 뽑음) */
const DE_KEEP: [key: string, why: Why][] = [
  ['"{0}" 정의의 인스턴스 {1}개를 모두 고릅니다', '늘 2 이상'],
  ['{0} ({1}개)', '수와 상관없음'],
  ['{0}분 전', '수와 상관없음'],
  ['{0}시간 전', '수와 상관없음'],
  ['{0}자 문자열이 파일 끝을 넘습니다(파일이 잘렸습니다)', '수와 상관없음'],
  ['객체가 {0}개를 넘습니다', '한도 값'],
  ['놓은 파일 {0}개 가운데 "{1}"만 열었습니다', '늘 2 이상'],
  ['단면 평면이 너무 많아 {0}개까지만 담았습니다', '한도 값'],
  ['단면은 한 번에 {0}개까지라 {1}개는 적용하지 않았습니다.', '한도 값'],
  ['모서리가 너무 많아(선분 {0}개 한도) 일부 모서리는 그리지 않았습니다', '한도 값'],
  ['모형 바로 아래 그룹·컴포넌트가 {0}개로 많아, 화면이 느려지지 않게 하나씩 고르기를 껐습니다. 태그와 재질로 나눠 보세요.', '한도 값'],
  ['모형 바로 아래 항목이 {0}개로 많아 메시를 나누지 않고, 숨기기·강조는 메시 안 구간으로 합니다.', '한도 값'],
  ['무늬를 입힐 면이 너무 많아(정점 {0}개 한도) 일부 면은 무늬 없이 평균색으로 그렸습니다', '한도 값'],
  ['문자가 너무 많아 {0}개까지만 담았습니다', '한도 값'],
  ['보조선이 너무 많아 {0}개까지만 담았습니다', '한도 값'],
  ['인스턴스 배치가 너무 많아({0}번 한도) 일부만 그렸습니다 — 서로를 여러 번 품는 컴포넌트 정의가 있을 수 있습니다', '한도 값'],
  ['장면에서 다시 보이는 숨긴 개체가 너무 많아(노드 {0}개·정점 {1}개 한도) 일부는 장면에서도 숨긴 채 둡니다', '한도 값'],
  ['전체 값 보기({0}자)', '수와 상관없음'],
  ['정의가 {0}겹보다 깊게 겹쳤습니다', '한도 값'],
  ['찾은 항목 {0}개', '수와 상관없음'],
  ['찾은 항목 {0}개 중 처음 {1}개', '늘 2 이상'],
  ['처음 {0}개만 보입니다.', '한도 값'],
  ['처음 {0}줄만 보입니다. 펼친 노드를 접어 보세요.', '한도 값'],
  ['치수가 너무 많아 {0}개까지만 담았습니다', '한도 값'],
  ['컴포넌트 {0}개', '늘 2 이상'],
  ['태그 폴더가 {0}겹보다 깊어 안쪽을 읽지 않았습니다', '한도 값'],
  ['형상이 너무 커서(펼친 면 정점 {0}개 한도) 일부만 그렸습니다', '한도 값'],
  ['고른 안내 {0}개 지우기', '늘 2 이상'],
  ['고른 안내 {0}개 지우기 (Delete)', '늘 2 이상'],
];
/** 「늘 2 이상」 판정의 src 조건(이 글이 바뀌면 표를 다시 본다) */
const TWO_PLUS: [file: string, guard: string][] = [
  ['src/app/doc.ts', 'return count >= 2 ? { name, count } : null;'],
  ['src/app/app.ts', '놓은 파일 ${fmtCount(more.length + 1)}개 가운데'],
  ['src/model.ts', "k > 1 ? `${m} (${k.toLocaleString('en-US')}개)` : m"],
  ['src/mfcmodel.ts', "k > 1 ? `${m} (${k.toLocaleString('en-US')}개)` : m"],
  ['src/app/measure.ts', 'if (points + lines > 1) return `고른 안내 ${points + lines}개 지우기`;'],
  ['src/app/infotab.ts', 'return total > shown ? `찾은 항목 ${fmtCount(total)}개 중 처음 ${fmtCount(shown)}개`'],
  ['src/app/entity.ts', "return n > 1 ? `${label} ${n.toLocaleString('ko-KR')}개` : label;"],
];

/** 347차에 고친 열쇠(1이 될 수 있는 수 자리 — 값 또는 원문을 고침). 둘째: 이름 자리(수 대신 Q를 넣음), 셋째: 한도 자리(100을 넣음) */
const FIXED: [key: string, names?: number[], limits?: number[]][] = [
  ['{0} 수 {1}이(가) 말이 되지 않습니다', [0]],
  ['클래스 이름 길이 {0}이(가) 말이 되지 않습니다'],
  ['아직 읽지 않은 칸 {0}을(를) 가리킵니다'],
  ['클래스 칸 {0}을(를) 객체로 가리킵니다'],
  ['객체 꼬리표가 클래스가 아닌 칸 {0}을(를) 가리킵니다'],
  ['{0}이(가) 다른 요소 묶음에 속합니다', [0]],
  ['SketchUp 파일은 맞지만 모형에 놓인 형상이 없습니다(컴포넌트 정의 {0}개는 있지만 하나도 놓이지 않았습니다).'],
  ['{0} · {1} · 소수 {2}자리', [0, 1]],
  ['{0} · 소수 {1}자리', [0]],
  ['{0} · 십진 · 소수 {1}자리', [0]],
  ['인치 · 십진 · 소수 {0}자리'],
  ['피트 · 십진 · 소수 {0}자리'],
  ['야드 · 십진 · 소수 {0}자리'],
  ['공학(소수 피트) · 소수 {0}자리'],
  ['{0}분 {1}초'],
  ['{0}초'],
  ['경고 {0}개'],
  ['그룹 안 단면 {0}개는 모형이 너무 커서 그 그룹만 자를 수 없어 적용하지 않았습니다.'],
  ['그림 {0}개는 너무 크거나 많거나 모르는 꼴이라 건너뛰었습니다'],
  ['깨진 참조 {0}개를 건너뛰었습니다(첫 자리 {1}바이트) — 그 모서리와 그 모서리를 쓰는 면은 그리지 않습니다'],
  ['글로 한 번 저장되며 깨진 파일을 고쳐 읽었습니다 — 빠진 2바이트 {0}곳을 메우고 바뀐 참조 {1}개를 되돌렸습니다(면 평면과 맞지 않아 뺀 면 {2}개, 정점 {3}개)'],
  ['누르면 "{0}" 인스턴스 {1}개를 모두 고릅니다 · 두 번 누르면 맞춰 보기', [0]],
  ['단면 평면 {0}개'],
  ['단면은 한 번에 {0}개까지라 {1}개는 적용하지 않았습니다.', [], [0]],
  ['모형 바로 아래 {0}개'],
  ['무늬 그림 {0}개는 풀거나 색을 바꾸지 못해 평균색으로 그렸습니다'],
  ['무늬 위치 행렬을 뒤집을 수 없는 면 {0}개는 기본 투영으로 칠했습니다'],
  ['무늬 재질이 너무 많아({0}개 한도) {1}개는 평균색으로 그렸습니다', [], [0]],
  ['붙은 치수 점 {0}개의 대상을 찾지 못해 저장된 위치를 씁니다'],
  ['사전 {0}개는 줄였습니다.'],
  ['삼각형으로 나누지 못한 면 {0}개를 건너뛰었습니다(면적이 0인 면 등)'],
  ['안내점 {0}개 지우기'],
  ['안내선 {0}개 지우기'],
  ['안내점 {0}개와 안내선 {1}개 지우기'],
  ['열쇠 {0}개는 더 있어 줄였습니다.'],
  ['원근으로 일그러뜨린 무늬 중 {0}개 면은 원근 없이 칠했습니다(투영이 면 위에서 뒤집힘)'],
  ['자기 자신을 품거나 너무 깊은 인스턴스 {0}개를 건너뛰었습니다'],
  ['장면 {0}개'],
  ['장면 그림 {0}개'],
  ['장면이 숨긴 개체 {0}개를 찾지 못했습니다'],
  ['재질 {0}개'],
  ['정의를 찾지 못한 인스턴스 {0}개를 건너뛰었습니다'],
  ['찾은 항목 {0}개'],
  ['최근 측정 {0}개'],
  ['최근 측정 기록 {0}개'],
  ['태그 {0}개'],
  ['3D 보기: 좌표가 깨진 정점 {0}개를 쓰는 도형을 그리지 않았습니다'],
  ['3D 보기: 정점 번호가 깨진 삼각형 {0}개를 그리지 않았습니다'],
  ['3D 보기: 길이가 맞지 않는 형상 배열의 남는 값 {0}개를 쓰지 않았습니다'],
  ['3D 보기: 고르기 번호가 {0}개 모자란 묶음은 뒤쪽을 배열 차례로 고릅니다'],
  ['"항상 카메라 보기" 컴포넌트가 너무 많아({0}개 한도) {1}개는 저장된 방향 그대로 둡니다', [], [0]],
];

/** 영어 「1 + 복수 명사」(3인칭 동사 does·points·belongs 등은 뺌)·「1 + 복수 동사」 */
const EN_ONE = /(?:^|[^\d.,])1\)?\s+(?!(?:does|points|belongs|extends|selects|exists|is|has|was)\b)(?:[a-z][a-z-]*\s+){0,2}[a-z]+s\b|(?:^|[^\d.,])1\)?\s+(?:were|are|keep|have|exist)\b/;
/** 독일어 「1 + 고치기 전 값의 복수 이름씨」·「wurden/gibt (nur) 1」·「1 + 복수 동사」 */
const DE_PLURALS =
  'Komponentendefinitionen|Minuten|Sekunden|Warnungen|Schnitte|Bilder|Verweise|Stellen|Flächen|Eckpunkten?|Instanzen|Schnittebenen|Elemente|Texturbilder|Bemaßungspunkten|Wörterbücher|Hilfspunkte|Hilfslinien|Schlüssel|Szenen|Szenenbilder|Objekte|Materialien|Tags|Messungen|Dreiecke|Werte|Auswahlnummern|Komponenten|Hilfselemente';
const DE_ONE = new RegExp(`(?:^|[^\\d.,])1\\)?\\s+(?:[a-zäöüß][a-zäöüß-]*\\s+){0,2}(?:${DE_PLURALS})\\b|(?:wurden|gibt)\\s+(?:nur\\s+)?1\\b|(?:^|[^\\d.,])1\\)?\\s+(?:behalten|sind|wurden|werden)\\b`);
/** 한국어 수 뒤 조사: 끝자리 0(영)·1(일)·3(삼)·6(육)·7(칠)·8(팔)은 받침 — 「은·이·을·과」, 그 밖은 「는·가·를·와」 */
function koBad(text: string): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/(\d)(은|는|이|가|을|를|와|과)(?![(가-힣])/g)) {
    const final = '013678'.includes(m[1]!);
    if (final !== ['은', '이', '을', '과'].includes(m[2]!)) out.push(m[0]);
  }
  return out;
}
const fill = (key: string, n: number, names: number[] = [], limits: number[] = []): string =>
  key.replace(/\{(\d+)\}/g, (_, i: string) => (names.includes(Number(i)) ? 'Q' : limits.includes(Number(i)) ? '100' : String(n)));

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

describe('347차 수에 따른 말 꼴(사전 네 파일·src 틀 글)', () => {
  it('(가) 한국어 원문 수 자리 뒤 받침 조사는 두 꼴 — 사전 열쇠·src 틀 글 모두 한 꼴 0', () => {
    expect(KEYS.filter((k) => ONE_FORM.test(k))).toEqual([]);
    expect(srcLines().filter(([, , t]) => SRC_ONE_FORM.test(t)).map(([f, i, t]) => `${f}:${i} ${t.trim().slice(0, 100)}`)).toEqual([]);
    // 이름 자리(local의 what)는 코드가 넣는 두 글뿐 — 하나가 받침(정점)이라 두 꼴이어야 맞다
    const model = readFileSync(join(ROOT, 'src/mfcmodel.ts'), 'utf8');
    expect([...new Set([...model.matchAll(/st\.localOrNone\([^)]*\), '([^']+)'\)/g)].map((m) => m[1]))]).toEqual(['모서리 정점', '고리 모서리']);
    // 네 사전 열쇠는 같다(옮긴 열쇠도 네 사전 모두)
    for (const lang of LANGS) expect(Object.keys(catalogs[lang]!).sort(), lang).toEqual([...KEYS].sort());
  });

  it('(나) 영어·독일어 수 자리 뒤 복수 꼴은 판정 표와 같다(1이 될 수 있는 열쇠 0) · 늘 2 이상 판정의 src 조건', () => {
    const counted = KEYS.filter((k) => COUNT_KEY.test(k));
    expect(counted.length).toBeGreaterThan(80);
    expect(counted.filter((k) => EN_COUNT.test(en[k]!)).map((k) => `${k} ⇒ ${en[k]}`)).toEqual(EN_KEEP.map(([k]) => `${k} ⇒ ${en[k]}`));
    expect(counted.filter((k) => DE_COUNT.test(de[k]!)).map((k) => `${k} ⇒ ${de[k]}`)).toEqual(DE_KEEP.map(([k]) => `${k} ⇒ ${de[k]}`));
    const missing = TWO_PLUS.filter(([f, g]) => !readFileSync(join(ROOT, f), 'utf8').includes(g)).map(([f, g]) => `${f}: ${g}`);
    expect(missing).toEqual([]);
  });

  it('(다) 고친 열쇠에 수 0·1·2를 넣어 다섯 언어로 — 한글 남음 0 · 영어·독일어 「1 + 복수」 0 · 한국어 조사 어긋남 0', () => {
    const bad: string[] = [];
    for (const [key, names, limits] of FIXED) {
      if (!LANGS.every((l) => catalogs[l]![key])) {
        bad.push(`사전에 없음: ${key}`);
        continue;
      }
      for (const n of [0, 1, 2]) {
        const ko = fill(key, n, names, limits);
        for (const x of koBad(ko)) bad.push(`ko ${n}: ${x} — ${ko}`);
        for (const lang of LANGS) {
          const out = translate(ko, lang);
          if (/[가-힣]/.test(out)) bad.push(`${lang} ${n}: 한글 남음 — ${out}`);
          if (lang === 'en' && EN_ONE.test(out)) bad.push(`en ${n}: ${out}`);
          if (lang === 'de' && DE_ONE.test(out)) bad.push(`de ${n}: ${out}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('(라) 일본어·중국어: 수 자리 뒤 「つ」 꼴·「两」 0', () => {
    expect(Object.entries(catalogs.ja!).filter(([, v]) => /\{\d+\}\s?つ/.test(v)).map(([k]) => k)).toEqual([]);
    expect(Object.entries(catalogs['zh-CN']!).filter(([, v]) => /两\s?\{\d+\}|\{\d+\}\s?两/.test(v)).map(([k]) => k)).toEqual([]);
  });
});
