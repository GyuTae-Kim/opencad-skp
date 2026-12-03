/**
 * 정보 탭 "위치·그림자" 칸의 글(73차에 첫 화면 조각 doc.ts에서 옮김 — 정보 탭 조각만 쓴다): 위도·경도, 시간대, 그림자 시각.
 */

import { decimalText } from './units';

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
