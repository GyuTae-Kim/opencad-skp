/**
 * 정보 탭 "위치·그림자" 칸의 글(73차에 첫 화면 조각 doc.ts에서 옮김 — 정보 탭 조각만 쓴다): 위도·경도, 시간대, 그림자 시각.
 */

import { fmtNum } from './format';
import { decimalText } from './units';

/**
 * 북쪽 각 글(도 — 소수 2자리, 끝 0 없이). 그리지 않을 각(0°·360°와 같은 글)이면 null.
 * 399차(NC 382·383차 꼴): 정보 탭은 0이 아닌 각만 행을 그리는데 2자리로만 반올림해 0°·360°에서 0.005° 안인 각이 「0°」·「360°」였고,
 * 해석(scene-meta.ts northAngleOf — 0~360으로 옮긴 뒤 6자리 반올림)이 360을 내면 0°와 같은 방향인데 「360°」 행이 생겼다.
 * 0°·360°에서 0.005° 안이면 유효 숫자 둘까지 자리를 늘리고(6자리까지 — 267차 범위 크기 꼴), 그 자리로 반올림해 0°·360°(360으로 나눈 나머지 0)이면 그리지 않는다
 */
export function northAngleText(a: number): string | null {
  const off = Math.min(Math.abs(a), Math.abs(360 - a));
  const n = off < 0.005 ? Math.min(6, 1 + Math.ceil(-Math.log10(off))) : 2;
  return Number(a.toFixed(n)) % 360 === 0 ? null : `${fmtNum(a, n)}°`;
}

/**
 * 위도·경도 글("37.5665° N, 126.9780° E"). 308차: 반올림해 0이 된 아주 작은 음수는 북·동(전에는 「0.0000° S」),
 * 수 글은 decimalText(아주 큰 값도 지수 꼴 없이 — 옛 판 해석기는 유한한지만 본다)
 */
export function latLonText(lat: number, lon: number): string {
  const part = (v: number, pos: string, neg: string): string => {
    const t = decimalText(Math.abs(v), 4);
    return `${t}° ${v < 0 && Number(t) ? neg : pos}`;
  };
  return `${part(lat, 'N', 'S')}, ${part(lon, 'E', 'W')}`;
}

/**
 * 시간대 글(UTC+9, UTC−3:30). 308차: 분을 먼저 반올림한다(266차 formatMs 꼴 — 5.9999시간이 「UTC+5:60」,
 * 반올림해 0분인 아주 작은 음수가 「UTC−0」이었다)
 */
export function tzText(tz: number): string {
  const mins = Math.round(Math.abs(tz) * 60);
  const m = mins % 60;
  return `UTC${tz < 0 && mins ? '−' : '+'}${decimalText((mins - m) / 60, 0)}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
}

/** 그림자 시각(그곳 시각을 UTC 초처럼 적은 값) → "2026-06-21 13:30" */
export function shadowTimeText(time: number): string {
  const d = new Date(time * 1000);
  if (!Number.isFinite(d.getTime())) return '';
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}
