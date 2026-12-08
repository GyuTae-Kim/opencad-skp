/**
 * 444차: 값을 글로 되돌린 뒤 다시 수로 읽는 길(DWG 537차에서 온 꼴 — toFixed·decimalText 글을 Number·parseLength로 다시 읽음).
 * 측정값 칸(VCB)은 지금 값 글(formatLength·formatAngle)을 칸에 보이고, 사용자가 그 글을 고쳐 넣으면 parseLength·parseAngle이 읽는다
 * (손대지 않고 Enter하면 submit이 「친 것 없음」으로 끝내 읽지 않는다 — vcb.ts submit). 단위 글의 「~」는 approxMark가 보인 글을
 * Number로 다시 읽어 정한다. 아주 큰 값(1e21 넘음 — decimalText가 Intl로 폄)·아주 작은 값·소수 많은 값이 그 길을 돌아도
 * 보이는 수와 다른 수(0·자릿수 잘림·자리 옮김)로 읽히지 않는지 센다. 코어 좌표 한도(1e15 mm)·각도 한도(1e9°) 밖은 읽지 않는 것이 뜻이다.
 */
import { describe, expect, it } from 'vitest';
import { DEFAULT_UNITS, formatAngle, formatLength, parseAngle, parseLength, readUnits, type UnitsDisplay } from '../../src/app/units';
import { latLonText } from '../../src/app/placetext';

const LENGTHS = [1e21, 3e22, 1.2345678901234567e25, 5e-11, -5e-11, 1.23456789, 123456.789012, -123456.789012, 99999.99999];
const ANGLES = [1e21, 5e-11, -5e-11, 1.23456789, 359.99999, -123456.789];

const DISPLAYS: [string, UnitsDisplay][] = [
  ['mm 0', DEFAULT_UNITS],
  ['mm 6', readUnits({ lengthUnit: 'mm', lengthPrecision: 6 })],
  ['m 3', readUnits({ lengthUnit: 'm', lengthPrecision: 3 })],
  ['inch 2', readUnits({ lengthUnit: 'inch', lengthPrecision: 2 })],
  ['engineering 4', readUnits({ lengthUnit: 'feet', lengthFormat: 'engineering', lengthPrecision: 4 })],
  ['architectural 4', readUnits({ lengthUnit: 'inch', lengthFormat: 'architectural', lengthPrecision: 4 })],
  ['fractional 3', readUnits({ lengthUnit: 'inch', lengthFormat: 'fractional', lengthPrecision: 3 })],
  ['mm 2 suppress', readUnits({ lengthUnit: 'mm', lengthPrecision: 2, suppressUnits: true })],
];

/** 반올림 표시(~ )를 뗀 글 — 다시 읽은 값은 정확하므로 표시만 다를 수 있다 */
const bare = (t: string): string => t.replace(/^~ /, '');

describe('444차 값 → 글 → 값 왕복', () => {
  it('길이: 보인 글을 다시 읽으면 같은 글이 된다(두 쉼표 갈래, 한도 안)', () => {
    const bad: string[] = [];
    const overLimit: string[] = [];
    for (const [name, d] of DISPLAYS) {
      for (const v of LENGTHS) {
        const text = formatLength(v, d);
        for (const comma of [false, true]) {
          const back = parseLength(text, d, comma);
          if (Math.abs(v) >= 1e15) {
            if (back !== null) overLimit.push(`${name} ${v} comma=${comma}: ${text} → ${back}`);
            continue;
          }
          if (back === null || bare(formatLength(back, d)) !== bare(text)) bad.push(`${name} ${v} comma=${comma}: ${text} → ${back}`);
        }
      }
    }
    expect(bad).toEqual([]);
    expect(overLimit).toEqual([]);
  });

  it('각도: 보인 글을 다시 읽으면 같은 글이 된다(두 쉼표 갈래, 한도 안)', () => {
    const bad: string[] = [];
    for (const precision of [1, 6]) {
      const d = readUnits({ anglePrecision: precision });
      for (const v of ANGLES) {
        const text = formatAngle(v, d);
        for (const comma of [false, true]) {
          const back = parseAngle(text, comma);
          if (Math.abs(v) >= 1e9) {
            if (back !== null) bad.push(`over ${precision} ${v} comma=${comma}: ${text} → ${back}`);
            continue;
          }
          if (back === null || bare(formatAngle(back, d)) !== bare(text)) bad.push(`${precision} ${v} comma=${comma}: ${text} → ${back}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('정확한 아주 큰 값에는 「~」가 붙지 않고, 반올림된 값에는 붙는다(approxMark가 Number(글)로 다시 읽음)', () => {
    for (const v of [1e21, 3e22, 1.2345678901234567e25]) {
      expect(formatLength(v).startsWith('~')).toBe(false);
      expect(formatLength(v * 1000, readUnits({ lengthUnit: 'm', lengthPrecision: 3 })).startsWith('~')).toBe(false);
      expect(formatAngle(v).startsWith('~')).toBe(false);
    }
    expect(formatLength(1.23456789)).toBe('~ 1 mm');
    expect(formatLength(5e-11, readUnits({ lengthUnit: 'mm', lengthPrecision: 6 }))).toBe('0.000000 mm');
  });

  it('위도·경도 글의 남·서 판정(Number(글))은 보인 수가 0이면 북·동, 아주 큰 음수는 남·서', () => {
    expect(latLonText(-5e-11, -5e-11)).toBe(latLonText(5e-11, 5e-11));
    expect(latLonText(-1e21, -1e21)).not.toBe(latLonText(1e21, 1e21));
    expect(latLonText(-1e21, -1e21)).toContain('1000000000000000000000.0000');
  });
});
