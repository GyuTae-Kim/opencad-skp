import { describe, expect, it } from 'vitest';
import { northAngleText, sunAzimuthText } from '../../src/app/placetext';

/**
 * 454차(리드 첫 후보 — 406·453차 「다음 차수 후보」, DWG 507차 꼴): 방향 각 글이 0°와 같은 방향인데
 * 「360°」로 보이거나 아주 작은 음수가 「-0°」로 보이는지 센다. 이 앱에서 방향 각(0~360) 글을 만드는 자리는
 * 정보 탭의 북쪽 각(`northAngleText` — 399차)과 해 방위(`sunAzimuthText` — 401차) 둘이다(src 「°」 grep —
 * 해 고도는 −90~90, 시야각·측정 각도는 방향 각이 아님). 첫 셈 0 — 가드로 굳힌다(앱 코드 바꿈 없음).
 */
const INPUTS = [359.95, 359.96, 359.999, 360, -0.01, -0.001, 720, -360, 1e-7, -359.99];
const BAD = [/^360(\.0+)?°$/, /^-0(\.0+)?°$/];

describe('방향 각 글 「360°」·「-0°」 가드 (454차)', () => {
  it('보통 각은 글로 나온다(입력이 만들어짐)', () => {
    expect(sunAzimuthText(90)).toMatch(/^90(\.0+)?°$/);
    expect(northAngleText(45)).toMatch(/^45(\.0+)?°$/);
  });

  it('0°와 같은 방향 가까이에서 「360°」·「-0°」가 나오지 않는다 — 셈 0', () => {
    const bad: string[] = [];
    for (const a of INPUTS) {
      const pairs: Array<[string, string | null]> = [
        ['해 방위', sunAzimuthText(a)],
        ['북쪽 각', northAngleText(a)],
      ];
      for (const [name, t] of pairs) {
        if (t !== null && BAD.some((re) => re.test(t))) bad.push(`${name} ${a} → ${t}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('한 바퀴 배수(360·720·−360)는 해 방위 「0°」, 북쪽 각은 행 없음(null)', () => {
    for (const a of [360, 720, -360]) {
      expect(sunAzimuthText(a)).toBe('0°');
      expect(northAngleText(a)).toBeNull();
    }
  });
});
