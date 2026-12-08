// 459차 — 옛 판(MFC) 카메라의 시야각·평행 높이가 0·음수·180·아주 작은 값일 때 장면 보기가 깨지는지(가드).
// 옛 판 `cameraOf`(src/mfcview.ts)는 시야각·높이를 `Number.isFinite`로만 거르고, 2021+ 판 `readCamera`(src/vffroot.ts)의
// `num()`도 같다(코드 읽기 — 두 판 거르기가 같음). 장면 보기는 두 판 모두 앱 층 `readCamera`(src/app/pages.ts — 시야각 0~180 사이·
// 높이 > 0만 남김)를 지나 `cameraFromSkp`로 가므로, 0·음수·180은 값 없는 카메라와 같은 기본 보기가 된다. 1e-300 같은 아주 작은
// 높이는 `> 0`이라 지나 아주 가까운 평행 거리가 된다 — 어디서 자를지는 SketchUp이 그 값을 만들 수 있는지 근거가 없어 결정 거리
// (README 남은 일). 라이브러리 출력 `pages[].camera`가 그 값을 그대로 품는 것도 지금 꼴이다(바꾸면 첫 단언을 함께 고친다).
import { describe, expect, it } from 'vitest';
import * as mfc from '../../src/mfcview';
import { cameraFromSkp } from '../../src/app/scenecam';

type Vec = [number, number, number];
type OldCamera = { perspective: boolean; fov?: number; height?: number } | null;
type CameraOf = (
  eye: Vec,
  target: Vec,
  up: Vec,
  perspective: boolean,
  fov: number,
  height: number,
  aspect: number,
  twoPoint: boolean,
) => OldCamera;
type Meta = Parameters<typeof cameraFromSkp>[0];

const EYE: Vec = [10, -10, 5];
const TARGET: Vec = [0, 0, 0];
const UP: Vec = [0, 0, 1];

const values: unknown[] = Object.values(mfc);
const owner = values.find(
  (v): v is { prototype: { cameraOf: CameraOf } } =>
    typeof v === 'function' && typeof (v as { prototype?: { cameraOf?: unknown } }).prototype?.cameraOf === 'function',
);

const notes: string[] = [];
/** 옛 판 CCamera 읽기 끝 단계 — 스트림에서 읽은 값을 그대로 넘기는 자리를 원형으로 부른다(가짜 this는 알림만) */
function oldCamera(perspective: boolean, fov: number, height: number): OldCamera {
  if (!owner) throw new Error('mfcview에 cameraOf가 없음');
  const self = { st: { note: (m: string) => notes.push(m) } };
  return owner.prototype.cameraOf.call(self, EYE, TARGET, UP, perspective, fov, height, Number.NaN, false);
}

/** 라이브러리 카메라 → 앱 장면 메타(시야각은 fovY 칸, 도) */
function metaOf(c: { perspective: boolean; fov?: number; height?: number }): Meta {
  return {
    eye: EYE,
    target: TARGET,
    up: UP,
    perspective: c.perspective,
    ...(c.fov !== undefined ? { fovY: c.fov } : {}),
    ...(c.height !== undefined ? { height: c.height } : {}),
  };
}

/** NaN·무한·거리 0 이하·없음 = 깨진 장면 보기 */
function broken(c: ReturnType<typeof cameraFromSkp>): boolean {
  if (!c) return true;
  return ![c.distance, c.yaw, c.pitch, c.fovY, ...c.target].every(Number.isFinite) || !(c.distance > 0);
}

describe('옛 판 카메라 시야각·평행 높이 범위 밖(459차)', () => {
  it('옛 판 읽기는 0·음수·180·1e-300을 그대로 카메라에 둔다(입력이 실제로 만들어짐)', () => {
    expect(owner).toBeDefined();
    for (const fov of [0, -30, 180]) {
      const c = oldCamera(true, fov, Number.NaN);
      expect(c).not.toBeNull();
      expect(c?.fov).toBe(fov);
    }
    for (const height of [0, -5, 1e-300]) {
      const c = oldCamera(false, Number.NaN, height);
      expect(c).not.toBeNull();
      expect(c?.height).toBe(height);
    }
    expect(notes).toEqual([]);
  });

  it('시야각 0·음수·180은 장면 보기에서 값 없는 카메라와 같은 기본 보기(깨짐 0)', () => {
    const base = cameraFromSkp(metaOf({ perspective: true }));
    expect(broken(base)).toBe(false);
    let bad = 0;
    let differ = 0;
    for (const fov of [0, -30, 180]) {
      const c = oldCamera(true, fov, Number.NaN);
      if (!c) throw new Error('옛 판 카메라 없음');
      const view = cameraFromSkp(metaOf(c));
      if (broken(view)) bad++;
      if (JSON.stringify(view) !== JSON.stringify(base)) differ++;
    }
    expect({ bad, differ }).toEqual({ bad: 0, differ: 0 });
    // 대조 — 범위 안 시야각 60°는 그대로
    const sixty = cameraFromSkp(metaOf({ perspective: true, fov: 60 }));
    expect(sixty?.fovY).toBeCloseTo((60 * Math.PI) / 180, 12);
  });

  it('평행 높이 0·음수는 값 없는 카메라와 같은 기본 보기, 1e-300은 유한·양수 거리(지금 꼴 — 결정 거리)', () => {
    const base = cameraFromSkp(metaOf({ perspective: false }));
    expect(broken(base)).toBe(false);
    expect(base?.projection).toBe('orthographic');
    let bad = 0;
    let differ = 0;
    for (const height of [0, -5]) {
      const c = oldCamera(false, Number.NaN, height);
      if (!c) throw new Error('옛 판 카메라 없음');
      const view = cameraFromSkp(metaOf(c));
      if (broken(view)) bad++;
      if (JSON.stringify(view) !== JSON.stringify(base)) differ++;
    }
    expect({ bad, differ }).toEqual({ bad: 0, differ: 0 });

    const tiny = oldCamera(false, Number.NaN, 1e-300);
    if (!tiny) throw new Error('옛 판 카메라 없음');
    const view = cameraFromSkp(metaOf(tiny));
    expect(broken(view)).toBe(false);
    expect(view?.projection).toBe('orthographic');
    expect(view?.distance).toBeLessThan(1e-290);

    // 대조 — 정상 높이 8은 화면 높이가 8이 되는 거리
    const eight = cameraFromSkp(metaOf({ perspective: false, height: 8 }));
    if (!eight) throw new Error('장면 보기 없음');
    expect(eight.distance).toBeCloseTo(8 / 2 / Math.tan(eight.fovY / 2), 9);
  });
});
