import { describe, expect, it } from 'vitest';
import {
  SKP_ACCEPT,
  baseName,
  fileExtension,
  fmtCount,
  fmtNum,
  fmtPt,
  formatBytes,
  formatMs,
  isSkpName,
  rgbCss,
  stripExtension,
} from '../../src/app/format';

describe('크기·시간 글', () => {
  it('formatBytes', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1023)).toBe('1023 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(11.6 * 1024)).toBe('11.6 KB');
    expect(formatBytes(150 * 1024)).toBe('150 KB');
    expect(formatBytes(5.25 * 1024 * 1024)).toBe('5.25 MB');
    expect(formatBytes(1536 * 1024 * 1024)).toBe('1.5 GB');
    expect(formatBytes(-1)).toBe('—');
    expect(formatBytes(Number.NaN)).toBe('—');
    // 507차: 반올림해 1024가 되는 값은 다음 단위로(전에는 「1,024 KB」·「1,024 MB」·「1,024 GB」)
    expect([1024 ** 2 - 1, 1023.5 * 1024, 1023.49 * 1024, 1024 ** 3 - 1, 1024 ** 4 - 1, 1500 * 1024 ** 4].map(formatBytes)).toEqual(['1 MB', '1 MB', '1,023 KB', '1 GB', '1 TB', '1,500 TB']);
  });

  it('formatMs', () => {
    expect(formatMs(0)).toBe('0 ms');
    expect(formatMs(7.4)).toBe('7 ms');
    expect(formatMs(999)).toBe('999 ms');
    expect(formatMs(1234)).toBe('1.23초');
    expect(formatMs(12_340)).toBe('12.3초');
    expect(formatMs(65_000)).toBe('1분 5초');
    expect(formatMs(Number.POSITIVE_INFINITY)).toBe('—');
    // 507차: 반올림해 다음 단위가 되는 값은 그 단위로(전에는 「1000 ms」·「60초」)
    expect([999.49, 999.5, 999.99, 9_996, 59_949, 59_950, 59_999].map(formatMs)).toEqual(['999 ms', '1초', '1초', '10초', '59.9초', '1분 0초', '1분 0초']);
  });
});

describe('숫자 글', () => {
  it('fmtNum · fmtCount · fmtPt', () => {
    // 308차: 길이·좌표 글은 천 단위 쉼표 없이(측정 띠 formatLength와 같은 꼴 — 독일어 화면이 「2,000」을 2로 읽음), 셈 수 fmtCount는 쉼표 그대로
    expect(fmtNum(1234.56789)).toBe('1234.568');
    expect(fmtNum(1234.5, 1)).toBe('1234.5');
    expect(fmtNum(1e21, 1)).toBe('1000000000000000000000');
    expect(fmtNum(2)).toBe('2');
    expect(fmtNum(-0.0001)).toBe('0');
    expect(fmtNum(undefined)).toBe('—');
    expect(fmtCount(1234567)).toBe('1,234,567');
    expect(fmtCount(null)).toBe('—');
    expect(fmtPt([1, 2.5, -3])).toBe('1, 2.5, -3');
    expect(fmtPt(null)).toBe('—');
  });

  it('rgbCss', () => {
    expect(rgbCss([1, 0.5, 0, 1])).toBe('rgb(255, 128, 0)');
    expect(rgbCss([2, -1, 0.2])).toBe('rgb(255, 0, 51)');
  });
});

describe('파일 이름', () => {
  it('확장자·이름', () => {
    expect(fileExtension('집.SKP')).toBe('skp');
    expect(fileExtension('C:\\모형\\a.b.skp')).toBe('skp');
    expect(fileExtension('README')).toBe('');
    expect(baseName('/a/b/집.skp')).toBe('집.skp');
    expect(stripExtension('/a/집 모형.skp')).toBe('집 모형');
    expect(stripExtension('.skp')).toBe('.skp');
    expect(isSkpName('x.Skp')).toBe(true);
    expect(isSkpName('x.dwg')).toBe(false);
  });

  it('열기 상자는 대소문자 확장자를 모두 받는다', () => {
    expect(SKP_ACCEPT.split(',')).toEqual(['.skp', '.SKP']);
  });
});
