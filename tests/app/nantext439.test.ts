import { describe, expect, it } from 'vitest';
import { fmtCount, fmtNum, fmtPt, formatBytes, formatMs, opacityText } from '../../src/app/format';
import { latLonText, northAngleText, sunAzimuthText, tzText } from '../../src/app/placetext';
import { decimalText, formatAngle, formatArea, formatLength, formatVolume } from '../../src/app/units';

// 439차: 수 아닌 값(NaN·±Infinity)이 화면 글을 만드는 함수에 들어와도 「NaN」·「Infinity」·「∞」 글자가 화면에 나가지 않는다.
// 앱의 비유한 표시 관례는 「—」(format.ts formatBytes·formatMs·fmtNum·fmtCount), 길이·넓이·부피·각 글은 빈 글.
const BAD = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
const LETTERS = /NaN|Infinity|∞/;

const TEXTS: Record<string, (v: number) => string | null> = {
  decimalText: (v) => decimalText(v, 2),
  'latLonText(위도)': (v) => latLonText(v, 127),
  'latLonText(경도)': (v) => latLonText(37.5, v),
  tzText: (v) => tzText(v),
  northAngleText: (v) => northAngleText(v),
  sunAzimuthText: (v) => sunAzimuthText(v),
  opacityText: (v) => opacityText(v),
  fmtPt: (v) => fmtPt([v, 0, 0]),
  formatLength: (v) => formatLength(v),
  formatArea: (v) => formatArea(v),
  formatVolume: (v) => formatVolume(v),
  formatAngle: (v) => formatAngle(v),
  formatBytes: (v) => formatBytes(v),
  formatMs: (v) => formatMs(v),
  fmtNum: (v) => fmtNum(v),
  fmtCount: (v) => fmtCount(v),
};

const NORMAL: Record<string, number> = {
  decimalText: 12.5,
  'latLonText(위도)': 37.5,
  'latLonText(경도)': 127,
  tzText: 9,
  northAngleText: 30,
  sunAzimuthText: 135,
  opacityText: 0.5,
  fmtPt: 1.5,
  formatLength: 1200,
  formatArea: 1e6,
  formatVolume: 1e9,
  formatAngle: 45,
  formatBytes: 2048,
  formatMs: 1500,
  fmtNum: 1.25,
  fmtCount: 1234,
};

describe('수 아닌 값의 화면 글(439차)', () => {
  it('NaN·±Infinity를 넣어도 「NaN」·「Infinity」·「∞」 글자를 내지 않는다', () => {
    const leaks: string[] = [];
    for (const [name, fn] of Object.entries(TEXTS)) {
      for (const v of BAD) {
        const text = fn(v);
        if (text !== null && LETTERS.test(text)) leaks.push(`${name}(${v}) = ${text}`);
      }
    }
    expect(leaks).toEqual([]);
  });

  it('수 아닌 값의 글은 빈 글·null·「—」 꼴(앱 관례)', () => {
    const odd: string[] = [];
    for (const [name, fn] of Object.entries(TEXTS)) {
      for (const v of BAD) {
        const text = fn(v);
        if (text !== null && text !== '' && !text.includes('—')) odd.push(`${name}(${v}) = ${text}`);
      }
    }
    expect(odd).toEqual([]);
  });

  it('대조: 정상 값은 그 글자 없이 글을 낸다', () => {
    for (const [name, fn] of Object.entries(TEXTS)) {
      const text = fn(NORMAL[name]!);
      expect(text === null ? '' : text, name).not.toMatch(LETTERS);
      if (name !== 'northAngleText') expect(text, name).not.toBe('');
    }
  });
});
