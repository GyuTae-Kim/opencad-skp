/**
 * 421차(리드가 정한 첫 후보 — 네 차례 미룬 「그리기 축 칸」): 그리기 축(Sketchup::Axes — 원점과 세 축 방향, model.ts SkpAxes) 칸이 깨졌을 때 무엇이 바뀌는지.
 * 쓰는 자리(grep axes): 코어 축선 틀(annotations.ts showDrawAxes — 빨강·초록만 주고 파랑은 빨강 × 초록), 줄자 dx·dy·dz 성분·축 고정·각도기 기본 평면
 * (measure.ts getAxes — app.ts가 doc.drawAxes를 넘김), 모서리 색 축별(scene.ts), 정보 탭(infotab.ts), 저장(skpwrite.ts).
 * - 그려지는 것(먼저 시험으로 봄): 비유한·길이 0 축은 해석기(vffroot.ts·mfcview.ts axesValue)가 말없이 버려 세계 축으로 — 옮긴 축을 잃는데 알림 0.
 *   세 축이 한 평면이면 그대로 받아 줄자 성분이 틀린 값(파랑 = 빨강이면 곧게 선 1000의 dz = 0)이고, 코어 축선의 파랑(빨강 × 초록)과 측정의 파랑이 다르다.
 * - 413·415차 꼴(빼고 알림)로: 한 평면 축(세 단위 축의 부피 |x·(y×z)| ≤ 1e-9)도 깨진 축으로 빼고, 칸은 있는데 쓸 수 없는 축(모형·장면, 2021+·2020 이하)을
 *   해석기 알림 한 줄로 모은다(둘 넘으면 「 (N개)」 꼬리 — model.ts 꼴).
 * 그대로인 것: 길이만 다른 축(단위로 맞춤 — 뜻 같음), 왼손 축(실제 표본 장면의 돌린 축 꼴), 기본 축(null), 칸이 없는 장면·모형.
 */
import { describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { tapeResult } from '../../src/app/measure';
import { skpToScene } from '../../src/index';
import type { SkpMetaExtras } from '../../src/meta';
import { edge, entities, f64, face, modelDat, skpFile, tlv, vertex } from '../build';
import { mfcFile, squareEntities, type MfcPageSpec } from '../mfcwrite';

const LOST = '깨진 그리기 축을 건너뛰었습니다';

/** 삼각형 하나 */
const tri = (): Uint8Array =>
  entities(undefined, {
    vertices: [vertex(1, 0, 0, 0), vertex(2, 1, 0, 0), vertex(3, 0, 1, 0)],
    edges: [edge(4, 1, 2), edge(5, 2, 3), edge(6, 3, 1)],
    faces: [
      face(
        7,
        [0, 0, 1, 0],
        [
          [
            [4, false],
            [5, false],
            [6, false],
          ],
        ],
      ),
    ],
  });

/** 2021+ 모형 그리기 축 절(01fc → 4650 — tests/location.test.ts 꼴) */
const axesSection = (a: readonly number[]): Uint8Array =>
  tlv(0x01fc, tlv(0x4650, tlv(0x4651, f64(...a.slice(0, 3))), tlv(0x4652, f64(...a.slice(3, 6))), tlv(0x4653, f64(...a.slice(6, 9))), tlv(0x4654, f64(...a.slice(9, 12)))));

type Opened = { warnings: string[]; meta: SkpMetaExtras; scene: ReturnType<typeof skpToScene> };
const opened = (bytes: Uint8Array): Opened => {
  const scene = skpToScene(bytes, { outline: true });
  return { warnings: scene.warnings ?? [], meta: scene.meta as SkpMetaExtras, scene };
};

/** 2021+(인치): 모형 축 절과 축 깃발(0x8) 장면들 */
function open2021(o: { axes?: readonly number[]; pages?: readonly (readonly number[])[] }): Opened {
  return opened(
    skpFile(
      modelDat({
        root: tri(),
        lengthUnit: 0,
        ...(o.axes ? { sections: [axesSection(o.axes)] } : {}),
        ...(o.pages ? { pages: { list: o.pages.map((axes, i) => ({ id: 60 + i, name: `P${i}`, flags: 0x8, axes: [...axes] })) } } : {}),
      }),
    ),
  );
}

/** 2020 이하: 모형 꼬리 CSketchCS와 CViewPage 안 CSketchCS */
function open20(o: { axes?: readonly number[]; pages?: MfcPageSpec[] }): Opened {
  return opened(mfcFile({ schemas: 'v20', root: squareEntities(), ...(o.axes ? { axes: [...o.axes] } : {}), ...(o.pages ? { pages: o.pages } : {}) }));
}

/** 깨진 그리기 축 알림 수(한 줄 — 「 (N개)」 꼬리면 N) */
const lostCount = (w: readonly string[]): number => {
  const lines = w.filter((x) => x.startsWith(LOST));
  expect(lines.length).toBeLessThanOrEqual(1);
  if (!lines.length) return 0;
  const tail = / \((\d+)개\)$/.exec(lines[0]!);
  return tail ? Number(tail[1]) : 1;
};

const O = [10, 20, 0];
const RIGHT = [...O, 1, 0, 0, 0, 1, 0, 0, 0, 1];

/** 깨진 축(원점 셋 + 빨강·초록·파랑) */
const BROKEN: [string, number[]][] = [
  ['비유한 빨강(NaN)', [...O, NaN, 0, 0, 0, 1, 0, 0, 0, 1]],
  ['무한 원점', [Infinity, 20, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]],
  ['길이 0 초록', [...O, 1, 0, 0, 0, 0, 0, 0, 0, 1]],
  ['한 평면 — 파랑 = 빨강', [...O, 1, 0, 0, 0, 1, 0, 1, 0, 0]],
  ['한 평면 — 빨강 = 초록', [...O, 1, 0, 0, 1, 0, 0, 0, 0, 1]],
  ['한 평면 — 셋이 바닥에', [...O, 1, 0, 0, 0, 1, 0, 1, 1, 0]],
  ['한 평면 — 파랑이 1e-12만 들림', [...O, 1, 0, 0, 0, 1, 0, 1, 0, 1e-12]],
];

/** 그대로 둘 축(원점·축 → 기대 단위 축) */
const KEPT: [string, number[], number[][]][] = [
  ['길이만 다른 축', [...O, 2, 0, 0, 0, 3, 0, 0, 0, 4], [[1, 0, 0], [0, 1, 0], [0, 0, 1]]],
  ['왼손 돌린 축(실제 표본 장면 꼴)', [...O, 0, -1, 0, -1, 0, 0, 0, 0, 1], [[0, -1, 0], [-1, 0, 0], [0, 0, 1]]],
  ['파랑이 1e-6 들린 축', [...O, 1, 0, 0, 0, 1, 0, 1, 0, 1e-6], [[1, 0, 0], [0, 1, 0], [1 / Math.hypot(1, 1e-6), 0, 1e-6 / Math.hypot(1, 1e-6)]]],
];

describe('421차 깨진 그리기 축 — 빼고 알림', () => {
  it.each(BROKEN)('2021+ 모형 축 %s: 세계 축으로 빼고 알림 한 줄', (_name, a) => {
    const o = open2021({ axes: a });
    expect(o.meta.axes).toBeUndefined();
    expect(lostCount(o.warnings)).toBe(1);
  });

  it.each(BROKEN)('2021+ 장면 축 %s: 그 장면만 모르고(칸 없음) 알림 한 줄', (_name, a) => {
    const o = open2021({ pages: [a, RIGHT] });
    const pages = o.meta.pages!;
    expect('axes' in pages[0]!).toBe(false);
    expect(pages[1]!.axes).toEqual({ origin: [10, 20, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] });
    expect(lostCount(o.warnings)).toBe(1);
  });

  it.each([BROKEN[0]!, BROKEN[3]!])('2020 이하 모형 꼬리 축 %s: 빼고 알림 한 줄', (_name, a) => {
    const o = open20({ axes: a });
    expect(o.meta.axes).toBeUndefined();
    expect(lostCount(o.warnings)).toBe(1);
  });

  it.each([BROKEN[2]!, BROKEN[4]!])('2020 이하 장면 축 %s: 그 장면만 모르고 알림 한 줄', (_name, a) => {
    const o = open20({ pages: [{ name: 'P', flags: 0x8, axes: a }, { name: 'Q', flags: 0x8, axes: RIGHT }] });
    const pages = o.meta.pages!;
    expect('axes' in pages[0]!).toBe(false);
    expect(pages[1]!.axes).toEqual({ origin: [10, 20, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] });
    expect(lostCount(o.warnings)).toBe(1);
  });

  it('측정: 한 평면 축(파랑 = 빨강)이 줄자 성분을 틀리게 하지 않는다 — 문서 그리기 축 없음(세계 축)', () => {
    const o = open2021({ axes: BROKEN[3]![1] });
    const d = createDoc('한 평면 축.skp', 1, { scene: o.scene, ms: 1 });
    expect(d.drawAxes).toBeNull();
    const r = tapeResult([0, 0, 0], [0, 0, 1000], d.drawAxes);
    expect([r.dx, r.dy, r.dz]).toEqual([0, 0, 1000]);
  });

  it('모형 하나·장면 둘이 깨지면 한 줄로 모아 「 (3개)」', () => {
    const o = open2021({ axes: BROKEN[0]![1], pages: [BROKEN[2]![1], RIGHT, BROKEN[3]![1]] });
    expect(o.warnings.filter((x) => x.startsWith(LOST))).toEqual([`${LOST} (3개)`]);
    expect(o.meta.pages!.map((p) => 'axes' in p)).toEqual([false, true, false]);
  });

  it.each(KEPT)('그대로: %s — 단위 축으로 받고 알림 0(모형·장면)', (_name, a, unit) => {
    const o = open2021({ axes: a, pages: [a] });
    for (const ax of [o.meta.axes!, o.meta.pages![0]!.axes!]) {
      expect(ax.origin).toEqual([10, 20, 0]);
      [ax.x, ax.y, ax.z].forEach((v, k) => v.forEach((c, i) => expect(c, `${k} ${i}`).toBeCloseTo(unit[k]![i]!, 12)));
    }
    expect(lostCount(o.warnings)).toBe(0);
  });

  it('그대로: 기본 축(null)·축 칸이 없는 모형과 장면은 알림 0', () => {
    const o = open2021({ axes: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], pages: [[0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1]] });
    expect(o.meta.axes).toBeUndefined();
    expect(o.meta.pages![0]!.axes).toBeNull();
    expect(lostCount(o.warnings)).toBe(0);
    expect(lostCount(open2021({}).warnings)).toBe(0);
    expect(lostCount(open20({ pages: [{ name: 'P', flags: 0x8 }] }).warnings)).toBe(0);
  });
});
