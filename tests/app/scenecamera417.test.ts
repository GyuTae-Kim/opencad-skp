/**
 * 417차(작업자가 고름 — 416차 후보 표의 남은 것 (가) 장면 카메라): 모형·장면 카메라가 파일 칸으로는 읽혔는데(유한 · 눈 ≠ 목표)
 * 그릴 수 없는 값이라 장면 좌표로 옮길 때(scene-meta.ts cameraMeta — 388·389차) 버리는 꼴.
 * - 눈·목표가 좌표 한도(코어 1e15 ÷ 25.4 ≈ 3.94e13 인치 — model.ts pointOk) 밖이거나 눈–목표 거리가 2^-64 인치보다 짧으면
 *   카메라를 버렸는데 알림이 없었다 — 카메라를 기억하는 장면은 탭을 눌러도 보기가 바뀌지 않고(틀린 보기), 모형 카메라는 전체 보기로 열렸다.
 * - 413·415차 꼴(빼고 알림)로: 버리는 것은 그대로 두고, 파일 칸이 깨진 카메라와 같은 원문 「깨진 카메라를 건너뛰었습니다」로 알린다
 *   (388차가 이 값들을 깨진 카메라와 같다고 본 그대로 — 사전 바뀜 0). 같은 줄이 이미 있으면 수만 더한다(「 (N개)」 꼬리).
 * 그대로인 것: 멀쩡한 카메라, 카메라를 기억하지 않는 장면(깃발 0x1 없음), 위 벡터만 짧은 카메라(위는 기본 [0,0,1] — 보조 칸, 남은 일).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { skpToScene } from '../../src/index';
import type { SkpMetaExtras } from '../../src/meta';
import { mfcFile, squareEntities, type MfcCameraSpec, type MfcPageSpec } from '../mfcwrite';

const CAM = '깨진 카메라를 건너뛰었습니다';
/** 좌표 한도(≈ 3.94e13 인치) 밖 */
const FAR = 1e14;

const good = (y = -50): MfcCameraSpec => ({ eye: [0, y, 10], target: [0, 0, 0], up: [0, 0, 1] });

function open(o: { camera?: MfcCameraSpec; pages?: MfcPageSpec[] }): { warnings: string[]; meta: SkpMetaExtras } {
  const bytes = mfcFile({ schemas: 'v20', root: squareEntities(), ...o });
  const s = skpToScene(bytes, { outline: true });
  return { warnings: s.warnings ?? [], meta: s.meta as SkpMetaExtras };
}
const camLines = (w: readonly string[]): string[] => w.filter((x) => x.startsWith(CAM));
const page = (name: string, camera?: MfcCameraSpec, flags = 0x1): MfcPageSpec => (camera ? { name, flags, camera } : { name, flags });

/** 파일 칸으로는 읽히지만(유한 · 눈 ≠ 목표) 그릴 수 없는 카메라 */
const LOST: [string, MfcCameraSpec][] = [
  ['눈이 좌표 한도 밖', { eye: [FAR, 0, 0], target: [0, 0, 0], up: [0, 0, 1] }],
  ['목표가 좌표 한도 밖', { eye: [0, -50, 10], target: [0, 0, -FAR], up: [0, 0, 1] }],
  ['눈–목표 거리 1e-300', { eye: [0, 0, 1e-300], target: [0, 0, 0], up: [0, 0, 1] }],
];

describe('417차 그릴 수 없는 장면 카메라 — 버리되 알림', () => {
  it('멀쩡한 모형·장면 카메라는 그대로 — 알림 0', () => {
    const { warnings, meta } = open({ camera: good(), pages: [page('앞', good(-80))] });
    expect(meta.camera?.eye[1]).toBeCloseTo(-50);
    expect(meta.pages?.[0]?.camera?.eye[1]).toBeCloseTo(-80);
    expect(camLines(warnings)).toEqual([]);
  });

  for (const [name, cam] of LOST) {
    it(`장면 카메라 ${name}: 장면은 남고 카메라만 빠지며 알림 한 줄`, () => {
      const { warnings, meta } = open({ camera: good(), pages: [page('앞', cam), page('옆', good(-80))] });
      expect(meta.pages?.map((p) => p.name)).toEqual(['앞', '옆']);
      expect(meta.pages?.[0]?.camera).toBeUndefined();
      expect(meta.pages?.[1]?.camera?.eye[1]).toBeCloseTo(-80);
      expect(meta.camera).toBeDefined();
      expect(camLines(warnings)).toEqual([CAM]);
    });

    it(`모형 카메라 ${name}: 모형 카메라가 빠지며 알림 한 줄`, () => {
      const { warnings, meta } = open({ camera: cam });
      expect(meta.camera).toBeUndefined();
      expect(camLines(warnings)).toEqual([CAM]);
    });
  }

  it('모형 하나 + 장면 둘이 그릴 수 없으면 한 줄 「… (3개)」', () => {
    const { warnings, meta } = open({ camera: LOST[0]![1], pages: [page('앞', LOST[1]![1]), page('옆', LOST[2]![1]), page('위', good(-80))] });
    expect(meta.pages?.map((p) => p.camera === undefined)).toEqual([true, true, false]);
    expect(camLines(warnings)).toEqual([`${CAM} (3개)`]);
  });

  it('파일 칸이 깨진 카메라(눈 NaN — 해석기가 이미 알림)와 겹치면 같은 줄에 수만 더한다 「… (2개)」', () => {
    const { warnings, meta } = open({ camera: good(), pages: [page('앞', { eye: [NaN, 0, 0], target: [0, 0, 0], up: [0, 0, 1] }), page('옆', LOST[0]![1])] });
    expect(meta.pages?.map((p) => p.camera === undefined)).toEqual([true, true]);
    expect(camLines(warnings)).toEqual([`${CAM} (2개)`]);
  });

  it('그대로: 카메라를 기억하지 않는 장면(깃발 0x1 없음)은 카메라를 읽지 않는다 — 알림 0', () => {
    const { warnings, meta } = open({ camera: good(), pages: [page('스타일만', undefined, 0x2)] });
    expect(meta.pages?.[0]?.camera).toBeUndefined();
    expect(camLines(warnings)).toEqual([]);
  });

  it('그대로: 위 벡터만 0 길이면 카메라는 남고 위는 기본 [0,0,1] — 깨진 카메라 알림 0(위 알림은 418차 cameraup418)', () => {
    const { warnings, meta } = open({ camera: good(), pages: [page('앞', { eye: [0, -50, 10], target: [0, 0, 0], up: [0, 0, 0] })] });
    expect(meta.pages?.[0]?.camera?.up).toEqual([0, 0, 1]);
    expect(camLines(warnings)).toEqual([]);
  });

  it('다시 쓴 원문은 사전 넷(en·de·ja·zh-CN)에 이미 있다', () => {
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      const dict = JSON.parse(readFileSync(new URL(`../../site/locales/${lang}.json`, import.meta.url), 'utf8')) as Record<string, string>;
      expect(typeof dict[CAM], lang).toBe('string');
    }
  });
});
