import { describe, expect, it } from 'vitest';
import { DEFAULT_LATITUDE, defaultShadowTime, fogFor, lightingForShadow, shadowOrDefault, sunDirection, sunForShadow, sunPosition, usesSun } from '../../src/app/sun';
import { readShadow } from '../../src/app/pages';

const utc = (y: number, mo: number, d: number, h: number, mi = 0): number => Date.UTC(y, mo - 1, d, h, mi) / 1000;

describe('해 위치(NOAA)', () => {
  it('서울 하지 남중: 고도 ≈ 90 − 위도 + 23.44°, 남쪽', () => {
    // 12:34 KST = 03:34 UTC(경도 127°라 남중이 30분쯤 늦다)
    const p = sunPosition(utc(2026, 6, 21, 3, 34), 37.5665, 126.978);
    expect(p.elevation).toBeCloseTo(90 - 37.5665 + 23.44, 0);
    expect(Math.abs(p.azimuth - 180)).toBeLessThan(10);
  });

  it('그리니치 춘분 정오: 고도 ≈ 90 − 위도, 해 뜰 무렵은 지평선 근처 북동', () => {
    const noon = sunPosition(utc(2026, 3, 20, 12, 7), 51.4769, 0);
    expect(noon.elevation).toBeCloseTo(90 - 51.4769, 0);
    // 서울 하지 해돋이 05:11 KST = 20:11 UTC(전날)
    const rise = sunPosition(utc(2026, 6, 20, 20, 11), 37.5665, 126.978);
    expect(rise.elevation).toBeGreaterThan(-2);
    expect(rise.elevation).toBeLessThan(0.5);
    expect(rise.azimuth).toBeGreaterThan(55);
    expect(rise.azimuth).toBeLessThan(65);
  });

  it('고도·방위 → 모형 방향: 북쪽 0이면 +Y가 북쪽, +X가 동쪽 — 북쪽을 돌리면 함께', () => {
    const close = (a: number[], b: number[]): void => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 12));
    close(sunDirection(0, 0), [0, 1, 0]);
    close(sunDirection(0, 90), [1, 0, 0]);
    close(sunDirection(90, 123), [0, 0, 1]);
    // 북쪽이 +X(북쪽 각 90°)면 동쪽은 −Y
    close(sunDirection(0, 0, [1, 0, 0]), [1, 0, 0]);
    close(sunDirection(0, 90, [2, 0, 0]), [0, -1, 0]);
    close(sunDirection(0, 0, [0, 0, 1]), [0, 1, 0]);
  });
});

/**
 * 549차: 다른 근거의 식으로 견준다 — 미국 해군 천문대(USNO) 「Approximate Solar Coordinates」의 해 황경·황도 기울기로 적경·적위를 구하고
 * 그리니치 평균 항성시로 시간각을 낸다(앱의 NOAA 식은 균시차를 쓴다). 돌려주는 값은 [동, 북, 위] 단위 벡터
 */
function usno(utcSeconds: number, latitude: number, longitude: number): [number, number, number] {
  const R = Math.PI / 180;
  const D = utcSeconds / 86400 + 2440587.5 - 2451545;
  const g = (357.529 + 0.98560028 * D) * R;
  const L = (280.459 + 0.98564736 * D + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * R;
  const e = (23.439 - 0.00000036 * D) * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  const H = ((280.46061837 + 360.98564736629 * D) % 360) * R + longitude * R - ra;
  const f = latitude * R;
  return [
    -Math.cos(dec) * Math.sin(H),
    Math.cos(f) * Math.sin(dec) - Math.sin(f) * Math.cos(dec) * Math.cos(H),
    Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H),
  ];
}

describe('549차: 해 방향을 USNO 식과 견준다', () => {
  // [이름, 위도, 경도, 시간대, 그곳 시각]
  const PLACES: [string, number, number, number, number][] = [
    ['서울 하지 낮', 37.5665, 126.978, 9, utc(2026, 6, 21, 12, 34)],
    ['서울 동지 저녁', 37.5665, 126.978, 9, utc(2026, 12, 22, 16)],
    ['시드니 동지(여름) 오후', -33.8688, 151.2093, 10, utc(2026, 12, 22, 15)],
    ['적도 춘분 오전', 0, 0, 0, utc(2026, 3, 20, 9)],
    ['트롬쇠 하지 자정(지지 않는 해)', 69.6492, 18.9553, 1, utc(2026, 6, 21, 0)],
    ['카트만두 +5:45', 27.7172, 85.324, 5.75, utc(2026, 10, 1, 17)],
    ['뉴펀들랜드 −3:30(그리니치는 다른 날)', 47.5615, -52.7126, -3.5, utc(2026, 9, 1, 0, 10)],
    ['키리바시 +14', 1.8721, -157.4278, 14, utc(2026, 1, 1, 0, 30)],
    ['서울 1904년', 37.5665, 126.978, 9, utc(1904, 2, 29, 12)],
    ['북극점 하지 아침', 90, 0, 0, utc(2026, 6, 21, 6)],
    ['남극점 동지 저녁', -90, 0, 0, utc(2026, 12, 21, 18)],
  ];
  it.each(PLACES)('%s: 0.02° 안', (_, latitude, longitude, tz, time) => {
    const a = sunForShadow({ time, tz, latitude, longitude })!.direction;
    const b = usno(time - tz * 3600, latitude, longitude);
    expect((Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI).toBeLessThan(0.02);
  });

  it('극점에서도 방위가 한 시간에 15°씩 돈다(전에는 하루 내내 180°·0°로 멈춤)', () => {
    for (const [latitude, turn] of [
      [90, 15],
      [-90, -15],
    ] as const) {
      const az = [0, 6, 12, 18].map((h) => sunPosition(utc(2026, latitude > 0 ? 6 : 12, 21, h), latitude, 0).azimuth);
      for (let i = 1; i < az.length; i++) expect((az[i]! - az[i - 1]! - turn * 6 + 720 + 180) % 360).toBeCloseTo(180, 0);
    }
  });
});

describe('그림자 설정 → 코어 조명', () => {
  const seoul = { time: utc(2026, 6, 21, 12, 34), tz: 9, latitude: 37.5665, longitude: 126.978, light: 80, dark: 45, display: true, onFaces: true };

  it('그곳 시각에서 시간대를 빼 해를 구하고, 밝음·어둠을 해 세기·주변광으로', () => {
    const s = sunForShadow(seoul)!;
    expect(s.elevation).toBeCloseTo(75.9, 0);
    const l = lightingForShadow(seoul, true)!;
    expect(l.sun.intensity).toBeCloseTo(0.8, 12);
    expect(l.ambient).toBeCloseTo(0.45, 12);
    expect(l.shadows).toBe(true);
    expect(l.sun.direction[2]).toBeGreaterThan(0.9);
    // 그림자를 끈 채 해로 음영만
    expect(lightingForShadow(seoul, false)!.shadows).toBe(false);
  });

  it('해가 지면 해 빛·그림자 없이 주변광만, 시각이 없으면 null', () => {
    const night = lightingForShadow({ ...seoul, time: utc(2026, 6, 21, 23, 0) }, true)!;
    expect(night.sun.intensity).toBe(0);
    expect(night.shadows).toBe(false);
    expect(lightingForShadow({ latitude: 1 }, true)).toBeNull();
    expect(sunForShadow(null)).toBeNull();
  });

  it('파일이 해를 쓰는지(그림자 보이기·해로 음영), 설정이 없으면 SketchUp 기본 시각·볼더', () => {
    expect(usesSun(seoul)).toBe(true);
    expect(usesSun({ ...seoul, display: false })).toBe(false);
    expect(usesSun({ ...seoul, display: false, useSun: true })).toBe(true);
    expect(usesSun(null)).toBe(false);
    const d = shadowOrDefault(null);
    expect(d.time).toBe(defaultShadowTime());
    expect(new Date(d.time! * 1000).getUTCMonth()).toBe(10);
    expect(shadowOrDefault(seoul)).toBe(seoul);
    // 위경도 없음 → 볼더(위도 40°) 정오 무렵 해
    const boulder = sunForShadow({ time: utc(2026, 11, 8, 13, 30) })!.elevation;
    expect(boulder).toBeGreaterThan(20);
    expect(boulder).toBeLessThan(90 - DEFAULT_LATITUDE - 16.6);
  });

  it('장면 그림자 설정 읽기: 수·참거짓·북쪽만', () => {
    expect(readShadow({ time: 5, tz: 9, north: [0, 1, 0], display: true, city: '서울', bad: 'x', light: 'no' })).toEqual({ time: 5, tz: 9, north: [0, 1, 0], display: true, city: '서울' });
    expect(readShadow(null)).toBeNull();
  });
});

describe('안개', () => {
  const box = { min: [0, 0, 0] as [number, number, number], max: [3000, 4000, 0] as [number, number, number] };
  it('스타일 거리가 있으면 그것, 없으면(−1) 장면 대각선으로, 색은 배경 색을 쓰지 않을 때만', () => {
    expect(fogFor({ fogStart: 100, fogEnd: 900, fogUseBackground: true, fogColor: [1, 0, 0] }, box)).toEqual({ start: 100, end: 900 });
    expect(fogFor({ fogStart: -1, fogEnd: -1 }, box)).toEqual({ start: 1250, end: 10000 });
    expect(fogFor({ fogStart: 500, fogEnd: 100, fogUseBackground: false, fogColor: [1, 0, 0] }, null)).toEqual({ start: 250, end: 2000, color: [1, 0, 0, 1] });
    expect(fogFor(null, box)).toEqual({ start: 1250, end: 10000 });
  });
});
