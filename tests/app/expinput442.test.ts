import { describe, expect, it } from 'vitest';
import { parseAngle, parseLength } from '../../src/app/units';

// 442차: 측정값 칸(parseLength·parseAngle)이 지수 꼴(1.5E+01·1e-7 — 정보 탭 값 글 entity.ts가 아주 작은·큰 수를 보이는 꼴)을 읽는다.
// 전에는 수 꼴에 지수 갈래가 없어 「1.5」 뒤 「e+01」이 단위 자리에 맞지 않아 못 읽은 값(null)으로 버렸다.
describe('측정값 칸 지수 꼴 (442차)', () => {
  it.each([
    ['1.5E+01', '15'],
    ['1.5e+01', '15'],
    ['1.5E-01', '0.15'],
    ['1e+3', '1000'],
    ['-1.5e+01', '-15'],
    ['1.5e+01 cm', '15 cm'],
    ["1e1'", "10'"],
    ['.5e1', '5'],
  ])('길이 %s = %s', (exp, plain) => {
    const want = parseLength(plain);
    expect(want).not.toBeNull();
    expect(parseLength(exp)).toBe(want);
  });

  it.each([
    ['1.5E+01', '15'],
    ['1e+1°', '10°'],
    ['1e0:1', '1:1'],
  ])('각도 %s = %s', (exp, plain) => {
    const want = parseAngle(plain);
    expect(want).not.toBeNull();
    expect(parseAngle(exp)).toBe(want);
  });

  it.each(['1e', 'e5', '1e+', '1e20', '2e cm', '1e1e1'])('못 읽는 꼴 %s 는 그대로 null', (t) => {
    expect(parseLength(t)).toBeNull();
  });

  it.each(['12.5', `1'6"`, '1,5', '3/4"'])('지수 없는 옛 꼴 %s 는 그대로 읽음', (t) => {
    expect(parseLength(t)).not.toBeNull();
  });
});
