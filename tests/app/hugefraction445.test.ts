/**
 * 445차: 분수(fractional)·건축(architectural) 길이 형식이 아주 큰 값을 글로 낼 때.
 * - 1e21 인치 넘는 정수 인치·피트를 템플릿 글(`${n}`)로 만들면 「1e+21"」 같은 지수 꼴이 된다 — 십진 형식(308차 decimalText)처럼 펴 보인다.
 * - 건축 형식 인치 몫(피트 뒤 수)은 0 이상 12 밑 정수여야 한다 — 2^53 넘는 값에서 `whole - feet * 12`가 반올림돼 음수·12 넘는 수가 되지 않게.
 * - 보통 값(12·1.5·0.5·−30.25 인치)의 글은 그대로(대조).
 */
import { describe, expect, it } from 'vitest';
import { formatLength, readUnits } from '../../src/app/units';

const fractional = readUnits({ lengthFormat: 'fractional', lengthUnit: 'inch', lengthPrecision: 3 });
const architectural = readUnits({ lengthFormat: 'architectural', lengthUnit: 'inch', lengthPrecision: 3 });

/** 인치 값(mm로 바꿔 넘김) — 1e21 넘는 것과 2^53·1e20 언저리 */
const HUGE_INCHES = [1e21, 5e21, 1e22, 1.2e22, 1e23, -1e22];
const NEAR_INCHES = [9.1e15, 1e17, 1e20, -1e20];

const show = (inches: number, d: typeof fractional): string => formatLength(inches * 25.4, d);

/** 수에 지수 꼴(1e+21·1E21·1e-7)이 든 글 */
const hasExponent = (text: string): boolean => /\d(?:\.\d+)?e[+-]?\d/i.test(text);

/** 건축 글의 인치 몫이 0 이상 12 밑 정수가 아닌가(피트가 없으면 보지 않음) */
function badInchPart(text: string): boolean {
  const at = text.indexOf("' ");
  if (at < 0) return false;
  const first = text.slice(at + 2).replace(/"$/, '').split(' ')[0];
  if (first.includes('/')) return false;
  const n = Number(first);
  return !(Number.isInteger(n) && n >= 0 && n < 12);
}

/** 글이 보이는 인치 값(피트·인치·분수를 더함) — 읽을 수 없으면 NaN */
function shownInches(text: string): number {
  const body = text.replace(/^~ /, '');
  const sign = body.startsWith('-') ? -1 : 1;
  const unsigned = body.replace(/^-/, '');
  let feet = 0;
  let rest = unsigned;
  const tick = unsigned.indexOf("'");
  if (tick >= 0) {
    feet = Number(unsigned.slice(0, tick));
    rest = unsigned.slice(tick + 1).trim();
  }
  let inches = 0;
  for (const token of rest.replace(/"$/, '').split(' ').filter(Boolean)) {
    if (token.includes('/')) {
      const [a, b] = token.split('/').map(Number);
      inches += a / b;
    } else inches += Number(token);
  }
  return sign * (feet * 12 + inches);
}

describe('445차 분수·건축 형식의 아주 큰 값', () => {
  it('1e21 인치 넘는 값도 지수 꼴 없이 편 정수로 보인다', () => {
    const bad: string[] = [];
    for (const inches of HUGE_INCHES) {
      for (const d of [fractional, architectural]) {
        const text = show(inches, d);
        if (hasExponent(text)) bad.push(`${d.lengthFormat} ${inches}: ${text}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('건축 형식 인치 몫은 0 이상 12 밑 정수다(2^53 넘는 값 포함)', () => {
    const bad: string[] = [];
    for (const inches of [...NEAR_INCHES, ...HUGE_INCHES]) {
      const text = show(inches, architectural);
      if (badInchPart(text)) bad.push(`${inches}: ${text}`);
    }
    expect(bad).toEqual([]);
  });

  it('보인 글을 다시 더한 인치 값이 원래 값과 같다(상대 1e-9)', () => {
    const bad: string[] = [];
    for (const inches of [...NEAR_INCHES, ...HUGE_INCHES]) {
      for (const d of [fractional, architectural]) {
        const text = show(inches, d);
        const back = shownInches(text);
        if (!(Math.abs(back - inches) <= Math.abs(inches) * 1e-9)) bad.push(`${d.lengthFormat} ${inches}: ${text}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('보통 값의 글은 그대로다(대조)', () => {
    expect([12, 1.5, 0.5, -30.25].map((v) => show(v, fractional))).toEqual(['12"', '1 1/2"', '1/2"', '-30 1/4"']);
    expect([12, 1.5, 0.5, -30.25].map((v) => show(v, architectural))).toEqual(["1'", '1 1/2"', '1/2"', `-2' 6 1/4"`]);
    expect(show(25, architectural)).toBe(`2' 1"`);
    expect(show(144, architectural)).toBe("12'");
  });
});
