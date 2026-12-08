/**
 * 446차 — 위 벡터가 아주 짧은(2^-64 이상, 1e-9 밑) 장면 카메라: 같은 방향이면 위 벡터 길이와 상관없이 같은 보기인지.
 * 420차 남은 것 (2): 앱 `rollFromUp`·`yawFromUp`(scenecam.ts)의 문턱이 위 벡터 길이로 나누지 않은 절대값 1e-9라,
 * 짧은 위 벡터면 비낀 카메라의 굴림과 곧게 내려다본 카메라의 yaw(화면 위)를 말없이 잃었다.
 * 418차 몫(2^-64 밑 — 기본 [0,0,1]로 알림)은 넣지 않는다. 시선과 나란한 위 벡터는 짧아도 굴림 0(420차 꼴 — 대조).
 */
import { describe, expect, it } from 'vitest';
import { cameraBasis, type CameraState } from 'opencad-viewer3d/camera';
import type { SkpCameraMeta } from '../../src/meta';
import { cameraFromSkp, rollFromUp } from '../../src/app/scenecam';

type V = readonly [number, number, number];

const SCALES = [1e-10, 1e-12, 1e-15] as const;

/** 목표는 원점, 원근 */
function skp(eye: V, up: V): SkpCameraMeta {
  return { eye: [...eye], target: [0, 0, 0], perspective: true, up: [...up] } as unknown as SkpCameraMeta;
}

const scaled = (v: V, s: number): V => [v[0] * s, v[1] * s, v[2] * s];

function cam(eye: V, up: V): CameraState {
  const c = cameraFromSkp(skp(eye, up));
  expect(c).not.toBeNull();
  return c!;
}

/** 같은 보기: yaw·pitch·굴림·거리와 코어 화면 위 */
function expectSameView(a: CameraState, b: CameraState): void {
  expect(a.yaw).toBeCloseTo(b.yaw, 12);
  expect(a.pitch).toBeCloseTo(b.pitch, 12);
  expect(a.roll ?? 0).toBeCloseTo(b.roll ?? 0, 12);
  expect(a.distance).toBeCloseTo(b.distance, 9);
  const ua = cameraBasis(a).up;
  const ub = cameraBasis(b).up;
  for (let i = 0; i < 3; i++) expect(ua[i]!).toBeCloseTo(ub[i]!, 9);
}

const OBLIQUE: V = [10, -10, 5];
/** 시선과 z가 이루는 면 밖으로 기운 위 벡터 — 굴림이 있다 */
const TILTED_UP: V = [0.3, 0.2, 1];
const DOWN: V = [0, 0, 10];
const X_UP: V = [1, 0, 0];

describe('446차 짧은 위 벡터 — 길이와 상관없이 같은 방향이면 같은 장면 보기', () => {
  it('대조 — 위 벡터 길이 1쯤: 비낀 카메라는 굴림이 있고, 곧게 내려다보면 화면 위 = +x', () => {
    expect(Math.abs(cam(OBLIQUE, TILTED_UP).roll ?? 0)).toBeGreaterThan(0.1);
    expect(cameraBasis(cam(DOWN, X_UP)).up[0]!).toBeCloseTo(1, 9);
    expect(Math.abs(rollFromUp(0.7, 0.3, TILTED_UP))).toBeGreaterThan(0.01);
  });

  it.each(SCALES)('비낀 카메라: 위 벡터 ×%s도 같은 굴림·같은 화면 위', (s) => {
    expectSameView(cam(OBLIQUE, scaled(TILTED_UP, s)), cam(OBLIQUE, TILTED_UP));
  });

  it.each(SCALES)('곧게 내려다보기: 위 [1,0,0] ×%s도 화면 위 = +x', (s) => {
    const c = cam(DOWN, scaled(X_UP, s));
    expectSameView(c, cam(DOWN, X_UP));
    expect(cameraBasis(c).up[0]!).toBeCloseTo(1, 9);
  });

  it.each(SCALES)('rollFromUp 직접: 위 벡터 ×%s도 같은 굴림', (s) => {
    expect(rollFromUp(0.7, 0.3, scaled(TILTED_UP, s))).toBeCloseTo(rollFromUp(0.7, 0.3, TILTED_UP), 12);
  });

  it('대조 — 시선과 나란한 위 벡터는 짧아도 굴림 0(420차 꼴)', () => {
    for (const s of [1, ...SCALES]) expect(cam(OBLIQUE, scaled(OBLIQUE, s)).roll ?? 0).toBe(0);
  });
});
