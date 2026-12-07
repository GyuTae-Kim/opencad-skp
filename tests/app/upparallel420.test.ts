/**
 * 420차(작업자가 고름 — 418차가 남긴 (나)): 모형·장면 카메라의 위 벡터가 그릴 수 있는 값(좌표 한도 안·길이 ≥ 2^-64 — 418차)인데
 * 눈–목표 방향과 나란하면(사이각의 사인 ≤ 1e-9) 위 벡터가 화면 위를 정하지 못한다(보기 행렬이 정해지지 않음).
 * - 그려지는 것(먼저 시험으로 봄): app/scenecam.ts cameraFromSkp가 굴림 0·위에서 본 보기의 yaw 기본으로 — 위 [0,0,1]과 같은 보기
 *   (418차가 「쓸 수 없는 위」를 바꾼 기본 보기와 같다). 파일의 위 정보를 잃는데 알림이 없었다.
 * - 418차 꼴(그리되 알림)로: scene-meta.ts cameraMeta가 위를 [0,0,1]로 바꾸고 418차 원문으로 알린다 — 새 원문 0(사전 그대로).
 *   모형 카메라와 장면 카메라, 418차 「쓸 수 없는 위」를 한 줄로 모으고 둘 넘으면 「 (N개)」 꼬리.
 * 그대로인 것: 시선과 조금이라도(사인 > 1e-9) 비낀 위(굴린 보기·거의 위에서 본 보기), 카메라를 기억하지 않는 장면(깃발 0x1 없음).
 */
import { describe, expect, it } from 'vitest';
import { skpToScene } from '../../src/index';
import type { SkpMetaExtras } from '../../src/meta';
import { cameraFromSkp } from '../../src/app/scenecam';
import { mfcFile, squareEntities, type MfcCameraSpec, type MfcPageSpec } from '../mfcwrite';

const UP = '위 벡터를 쓸 수 없는 카메라를 파랑 축이 위인 보기로 그립니다';
type V = [number, number, number];
const cam = (eye: V, up: V): MfcCameraSpec => ({ eye, target: [0, 0, 0], up });

function open(o: { camera?: MfcCameraSpec; pages?: MfcPageSpec[] }): { warnings: string[]; meta: SkpMetaExtras } {
  const bytes = mfcFile({ schemas: 'v20', root: squareEntities(), ...o });
  const s = skpToScene(bytes, { outline: true });
  return { warnings: s.warnings ?? [], meta: s.meta as SkpMetaExtras };
}
const upLines = (w: readonly string[]): string[] => w.filter((x) => x.startsWith(UP));
const page = (name: string, camera: MfcCameraSpec, flags = 0x1): MfcPageSpec => ({ name, flags, camera });

/** 위가 시선(눈 → 목표 = 원점)과 나란한 카메라 */
const PARALLEL: [string, MfcCameraSpec][] = [
  ['수평 보기 · 위 = 목표 쪽', cam([0, -50, 0], [0, 1, 0])],
  ['수평 보기 · 위 = 눈 쪽', cam([0, -50, 0], [0, -1, 0])],
  ['위에서 본 보기 · 위 = 파랑 축', cam([0, 0, 50], [0, 0, 1])],
  ['비스듬한 보기 · 위 = 눈 쪽(시선의 0.04배)', cam([30, -40, 50], [1.2, -1.6, 2])],
  ['사인 1e-12만큼 비낀 위', cam([0, -50, 0], [0, 1, 1e-12])],
];

/** 시선과 비낀(그대로 둘) 위 */
const TILTED: [string, MfcCameraSpec][] = [
  ['굴린 수평 보기', cam([0, -50, 0], [1, 0, 1])],
  ['거의 위에서 본 보기', cam([0, -1, 50], [0, 1, 0])],
  ['사인 1e-6만큼 비낀 위', cam([0, -50, 0], [0, 1, 1e-6])],
];

type Meta = Parameters<typeof cameraFromSkp>[0];
const meta = (c: MfcCameraSpec, up: readonly number[] = c.up): Meta => ({ eye: [...c.eye] as V, target: [...c.target] as V, up: [...up] as V, perspective: true });
const view = (m: Meta): number[] => {
  const c = cameraFromSkp(m)!;
  return [c.yaw, c.pitch, c.roll ?? 0, c.distance];
};

describe('420차 눈–목표와 나란한 카메라 위 벡터 — 기본 위로 그리되 알림', () => {
  it('그려지는 것: 나란한 위는 위 [0,0,1]과 같은 보기(굴림 0) — 파일의 위를 잃는다', () => {
    for (const [name, c] of PARALLEL) {
      const got = view(meta(c));
      const def = view(meta(c, [0, 0, 1]));
      got.forEach((v, i) => expect(v, `${name} ${i}`).toBeCloseTo(def[i]!, 9));
    }
    // 비낀 위는 굴림이 산다(굴린 수평 보기 45°)
    expect(Math.abs(view(meta(TILTED[0]![1]))[2]!)).toBeCloseTo(Math.PI / 4, 9);
  });

  for (const [name, c] of PARALLEL) {
    it(`장면 카메라 ${name}: 카메라는 남고 위만 [0,0,1] — 알림 한 줄`, () => {
      const { warnings, meta: m } = open({ camera: cam([0, -50, 10], [0, 0, 1]), pages: [page('앞', c), page('옆', cam([0, -80, 10], [1, 0, 0]))] });
      expect(m.pages?.[0]?.camera?.eye[0]).toBeCloseTo(c.eye[0]);
      expect(m.pages?.[0]?.camera?.up).toEqual([0, 0, 1]);
      expect(m.pages?.[1]?.camera?.up).toEqual([1, 0, 0]);
      expect(upLines(warnings)).toEqual([UP]);
    });

    it(`모형 카메라 ${name}: 카메라는 남고 위만 [0,0,1] — 알림 한 줄`, () => {
      const { warnings, meta: m } = open({ camera: c });
      expect(m.camera?.eye[2]).toBeCloseTo(c.eye[2]);
      expect(m.camera?.up).toEqual([0, 0, 1]);
      expect(upLines(warnings)).toEqual([UP]);
    });
  }

  it('그대로: 시선과 비낀 위(굴린 보기·거의 위에서 본 보기·사인 1e-6) — 위 그대로, 알림 0', () => {
    const { warnings, meta: m } = open({ camera: TILTED[0]![1], pages: TILTED.map(([name, c]) => page(name, c)) });
    expect(m.camera?.up).toEqual([1, 0, 1]);
    expect(m.pages?.map((p) => p.camera?.up)).toEqual(TILTED.map(([, c]) => c.up));
    expect(upLines(warnings)).toEqual([]);
  });

  it('모형 하나(나란함) + 장면 둘(나란함·418차 0 벡터)이면 한 줄 「… (3개)」', () => {
    const { warnings, meta: m } = open({ camera: PARALLEL[0]![1], pages: [page('앞', PARALLEL[2]![1]), page('옆', cam([0, -50, 10], [0, 0, 0])), page('위', TILTED[1]![1])] });
    expect(m.camera?.up).toEqual([0, 0, 1]);
    expect(m.pages?.map((p) => p.camera?.up)).toEqual([[0, 0, 1], [0, 0, 1], [0, 1, 0]]);
    expect(upLines(warnings)).toEqual([`${UP} (3개)`]);
  });

  it('그대로: 카메라를 기억하지 않는 장면(깃발 0x1 없음)은 카메라를 읽지 않는다 — 알림 0', () => {
    const { warnings, meta: m } = open({ camera: cam([0, -50, 10], [0, 0, 1]), pages: [page('스타일만', PARALLEL[0]![1], 0x2)] });
    expect(m.pages?.[0]?.camera).toBeUndefined();
    expect(upLines(warnings)).toEqual([]);
  });
});
