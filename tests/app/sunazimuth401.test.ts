// @vitest-environment jsdom
/**
 * 401차(399차 북쪽 각의 360 꼴 — 파일에서 읽은 값을 정한 소수 자리로 반올림해 다른 글이 되는 자리): 정보 탭 「해 고도·방위」.
 * 해 방위는 북쪽에서 동쪽으로 0~360(sun.ts sunPosition)인데 글은 소수 1자리(fmtNum(az, 1))라, 359.95° 넘는 방위가 「360°」로 보였다
 * (0°와 같은 방향인데 다른 글 — 0.04°는 「0°」). 해가 정북을 지나는 때(남반구 한낮·백야 자정)에 그림자 시각을 맞춘 모형에서 난다.
 * 고침(placetext.ts sunAzimuthText): 399차 northAngleText와 같은 셈(그 자리로 반올림해 360으로 나눈 나머지)을 함께 써 360°는 0°.
 * 해 고도(−90~90)는 360 꼴이 없고, 반올림해 −0이면 fmtNum이 「0」을 내므로 판정만(바꿈 0).
 * 예제 모형 문서 하나(createDoc)의 shadow만 바꿔 infoSections 행을 읽는다(앱은 세우지 않음).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { infoSections } from '../../src/app/infotab';
import { fmtNum } from '../../src/app/format';
import { sunForShadow } from '../../src/app/sun';
import type { SkpShadowMeta } from '../../src/meta';

let doc: SkpDoc;

beforeAll(() => {
  const bytes = sampleSkpBytes(undefined, (s) => s);
  doc = createDoc(SAMPLE_NAME, bytes.length, { scene: skpToScene(bytes, { name: SAMPLE_NAME, outline: true }), ms: 1 });
});

/** 그림자 설정 s로 정보 탭을 그려 「해 고도·방위」 행 글(행이 없으면 undefined) */
function sunRow(s: SkpShadowMeta): string | undefined {
  doc.shadow = s;
  for (const sec of infoSections(doc, () => undefined))
    for (const r of sec.querySelectorAll('.prop-row')) if (r.querySelector('dt')?.textContent === '해 고도·방위') return r.querySelector('dd')?.textContent ?? '';
  return undefined;
}

/** 해가 정북을 지나는 앞뒤 30분(1초 간격 — 그곳 시각을 UTC 초처럼 적은 값) */
const PLACES: { name: string; base: SkpShadowMeta; from: number }[] = [
  // 남반구 한낮(동지 무렵 — 해는 정오에 정북): 남위 33.87°·동경 151.21°·UTC+10, 2026-06-21 11:30~12:30
  { name: '남반구 한낮', base: { latitude: -33.87, longitude: 151.21, tz: 10 }, from: Date.UTC(2026, 5, 21, 11, 30) / 1000 },
  // 백야 자정(하지 무렵 — 해는 자정에 정북 지평선 위): 북위 78.22°·동경 15.65°·UTC+1, 2026-06-20 23:30~06-21 00:30
  { name: '백야 자정', base: { latitude: 78.22, longitude: 15.65, tz: 1 }, from: Date.UTC(2026, 5, 20, 23, 30) / 1000 },
];

type Pick = { time: number; elevation: number; azimuth: number };

/** 한 곳의 1초 간격 해: 360 쪽(359.95 ≤ 방위 < 360)·0 쪽(0 ≤ 방위 < 0.05)·보통(1~359) 몇 */
function scan(p: (typeof PLACES)[number]): { wrap: Pick[]; zero: Pick[]; plain: Pick[] } {
  const wrap: Pick[] = [];
  const zero: Pick[] = [];
  const plain: Pick[] = [];
  for (let i = 0; i <= 3600; i++) {
    const time = p.from + i;
    const sun = sunForShadow({ ...p.base, time })!;
    const pick = { time, elevation: sun.elevation, azimuth: sun.azimuth };
    if (sun.azimuth >= 359.95) wrap.push(pick);
    else if (sun.azimuth < 0.05) zero.push(pick);
    else if (i % 900 === 0 && sun.azimuth > 1 && sun.azimuth < 359) plain.push(pick);
  }
  return { wrap, zero: zero.slice(0, 5), plain };
}

const azText = (p: (typeof PLACES)[number], s: Pick): string | undefined => sunRow({ ...p.base, time: s.time })?.split(' · ')[1];

describe('401차: 정보 탭 해 방위 — 360° 가까운 방위의 반올림', () => {
  it.each(PLACES)('$name: 359.95° 넘는 방위는 「360°」가 아니라 0°와 같은 방향인 「0°」', (p) => {
    const { wrap, zero } = scan(p);
    expect(wrap.length).toBeGreaterThan(0);
    expect(zero.length).toBeGreaterThan(0);
    expect(wrap.map((s) => [s.azimuth, azText(p, s)])).toEqual(wrap.map((s) => [s.azimuth, '0°']));
    // 정북 반대쪽(0 쪽)도 같은 글
    expect(zero.map((s) => [s.azimuth, azText(p, s)])).toEqual(zero.map((s) => [s.azimuth, '0°']));
  });

  it.each(PLACES)('$name: 보통 방위·고도는 소수 1자리 그대로(바뀜 0)', (p) => {
    const { plain } = scan(p);
    expect(plain.length).toBeGreaterThan(0);
    const rows = plain.map((s) => sunRow({ ...p.base, time: s.time }));
    expect(rows).toEqual(plain.map((s) => `${fmtNum(s.elevation, 1)}° · ${fmtNum(s.azimuth, 1)}°`));
  });

  it('자기 확인: 옛 글(fmtNum(az, 1))은 위 방위를 「360」으로 냈다', () => {
    for (const p of PLACES) for (const s of scan(p).wrap) expect(fmtNum(s.azimuth, 1), `${p.name} ${s.azimuth}`).toBe('360');
  });
});

/** 정보 탭을 그려 「위치·그림자」 절의 [줄 이름, 값]과 안내 글(549차) */
function shadowSection(s: SkpShadowMeta | null, on?: boolean): { rows: Record<string, string>; hints: string[] } {
  doc.shadow = s;
  const sec = infoSections(doc, () => undefined, undefined, undefined, on).find((x) => x.querySelector('h3')?.textContent === '위치·그림자');
  const rows: Record<string, string> = {};
  for (const r of sec?.querySelectorAll('.prop-row') ?? []) rows[r.querySelector('dt')!.textContent!] = r.querySelector('dd')!.textContent!;
  return { rows, hints: [...(sec?.querySelectorAll('.hint') ?? [])].map((x) => x.textContent!) };
}

describe('549차: 정보 탭 「위치·그림자」는 지금 켠 그림자를 적는다', () => {
  const DEFAULTS = '파일에 그림자 날짜·시각이 없어 SketchUp 기본값으로 그립니다. 위치도 없으면 미국 볼더로 봅니다.';
  const NIGHT = '이 시각에는 해가 지평선 아래에 있어 그림자를 그리지 않습니다.';
  const seoul: SkpShadowMeta = { time: Date.UTC(2026, 5, 21, 12, 34) / 1000, tz: 9, latitude: 37.5665, longitude: 126.978, display: true };

  it('그림자 날짜·시각이 없는 파일에서 켜면 3D가 쓰는 기본 시각과 까닭을 적고, 끄면 다시 없다', () => {
    expect(shadowSection(null, false).rows['그림자 날짜·시각']).toBeUndefined();
    const on = shadowSection(null, true);
    expect(on.rows['그림자 날짜·시각']).toMatch(/-11-08 13:30$/);
    expect(on.rows['그림자 보이기']).toBe('켬');
    expect(on.rows['해 고도·방위']).toMatch(/^28\.\d° · 20\d/);
    expect(on.hints).toContain(DEFAULTS);
    expect(on.hints).not.toContain(NIGHT);
    // 시각을 담은 파일에는 이 안내가 없다
    expect(shadowSection(seoul, true).hints).not.toContain(DEFAULTS);
  });

  it('「그림자 보이기」는 파일 설정이 아니라 지금 상태', () => {
    expect(shadowSection(seoul, true).rows['그림자 보이기']).toBe('켬');
    expect(shadowSection(seoul, false).rows['그림자 보이기']).toBe('끔');
    // 지금 상태를 넘기지 않으면(시험·다른 쓰임) 파일의 설정
    expect(shadowSection(seoul).rows['그림자 보이기']).toBe('켬');
  });

  it('해가 지평선 아래인 시각에 켜면 그림자가 없는 까닭을 적는다(낮이거나 끄면 없음)', () => {
    const night = { ...seoul, time: Date.UTC(2026, 5, 21, 23) / 1000 };
    expect(shadowSection(night, true).hints).toContain(NIGHT);
    expect(shadowSection(night, false).hints).not.toContain(NIGHT);
    expect(shadowSection(seoul, true).hints).not.toContain(NIGHT);
  });
});
