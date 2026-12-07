// @vitest-environment jsdom
/**
 * 399차(NC 382·383차 꼴 — 파일에서 읽은 값을 정한 소수 자리로 반올림해 파일 값과 다른 글이 되는 자리): 정보 탭 「북쪽 각」.
 * 정보 탭은 북쪽 각이 0이 아닐 때만 행을 그리는데 글은 소수 2자리(fmtNum(a, 2))라, 0°·360°에서 0.005° 안인 각이 「0°」·「360°」로 보였다
 * (0.001° → 「0°」 — 행이 있으니 0이 아닌데 글은 0). 또 해석(scene-meta.ts northAngleOf)이 각을 0~360으로 옮긴 뒤 6자리로 반올림해,
 * 북쪽이 +Y에서 1e-9만큼 −X 쪽으로 기운 파일은 360이 되어 「360°」 행이 생겼다(0°와 같은 방향 — 0이면 행이 없다).
 * 고침(placetext.ts northAngleText): 0°·360°에서 0.005° 안이면 유효 숫자 둘까지 자리를 늘리고(6자리까지 — 해석이 6자리로 반올림, 267차 범위 크기 꼴),
 * 그 자리로 반올림해 0°·360°이면 행을 그리지 않는다. 보통 각은 소수 2자리 그대로.
 * 예제 모형 문서 하나(createDoc)의 location만 바꿔 infoSections 행을 읽는다(앱은 세우지 않음).
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { skpToScene } from '../../src/index';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { SAMPLE_NAME, sampleSkpBytes } from '../../src/app/sample';
import { infoSections } from '../../src/app/infotab';
import { fmtNum } from '../../src/app/format';
import { northAngleOf } from '../../src/scene-meta';

let doc: SkpDoc;

beforeAll(() => {
  const bytes = sampleSkpBytes(undefined, (s) => s);
  doc = createDoc(SAMPLE_NAME, bytes.length, { scene: skpToScene(bytes, { name: SAMPLE_NAME, outline: true }), ms: 1 });
});

/** 북쪽 각 a인 위치로 정보 탭을 그려 「북쪽 각」 행 글(행이 없으면 undefined) */
function northRow(a: number): string | undefined {
  doc.location = { georeferenced: false, northAngle: a };
  for (const s of infoSections(doc, () => undefined))
    for (const r of s.querySelectorAll('.prop-row')) if (r.querySelector('dt')?.textContent === '북쪽 각') return r.querySelector('dd')?.textContent ?? '';
  return undefined;
}

describe('399차: 정보 탭 북쪽 각 — 0°·360° 가까운 각의 반올림', () => {
  it('0°·360°에서 0.005° 안인 각은 「0°」·「360°」가 아니라 유효 숫자 둘까지(6자리까지)', () => {
    const cases: [number, string][] = [
      [0.001, '0.001°'],
      [0.004, '0.004°'],
      [0.0049, '0.0049°'],
      [0.000123, '0.00012°'],
      [0.000001, '0.000001°'],
      [359.999, '359.999°'],
      [359.996, '359.996°'],
      [359.9951, '359.9951°'],
      [359.999999, '359.999999°'],
    ];
    expect(cases.map(([a]) => [a, northRow(a)])).toEqual(cases);
  });

  it('보통 각은 소수 2자리 그대로(끝 0 없이)', () => {
    const cases: [number, string][] = [
      [30, '30°'],
      [90, '90°'],
      [180.5, '180.5°'],
      [12.34549, '12.35°'],
      [0.01, '0.01°'],
      [0.25, '0.25°'],
      [359.99, '359.99°'],
    ];
    expect(cases.map(([a]) => [a, northRow(a)])).toEqual(cases);
  });

  it('0°·360°로 반올림되는 각은 행을 그리지 않는다 — 해석이 6자리로 반올림해 생긴 360 포함', () => {
    // 북쪽 (-1e-9, 1, 0): atan2 → 약 -5.7e-8° → 0~360으로 옮기면 359.99999994 → 6자리 반올림 → 360(0°와 같은 방향)
    const fromFile = northAngleOf([-1e-9, 1, 0])!;
    expect([0, 360]).toContain(fromFile);
    const angles = [0, 360, fromFile, -1e-9, 1e-7, 359.9999999];
    expect(angles.map((a) => [a, northRow(a)])).toEqual(angles.map((a) => [a, undefined]));
  });

  it('자기 확인: 옛 글(fmtNum(a, 2))은 0이 아닌 위 각을 「0」·「360」으로 냈다', () => {
    for (const a of [0.001, 0.004, 0.0049, 0.000001, 359.999, 359.996, 359.999999]) expect(['0', '360'], `${a}`).toContain(fmtNum(a, 2));
  });
});
