/**
 * 418차(작업자가 고름 — 417차가 남긴 (가) 카메라 위 벡터): 모형·장면 카메라의 위 벡터가 파일 칸으로는 읽혔는데(유한)
 * 그릴 수 없는 값이면 장면 좌표로 옮길 때(scene-meta.ts cameraMeta — 388·389차) 말없이 기본 [0,0,1]로 두던 꼴.
 * - 위 벡터가 좌표 한도(코어 1e15 ÷ 25.4 ≈ 3.94e13 인치 — model.ts pointOk) 밖이거나 길이가 2^-64보다 짧으면(0 벡터 포함)
 *   파랑 축을 위로 두는데 알림이 없었다 — 굴린 보기·위에서 내려다본 보기가 다르게 기울어 보인다(틀린 보기).
 * - 414·416차 꼴(그리되 알림)으로: 카메라는 그대로 두고 위만 [0,0,1]로 그리며, 새 원문으로 알린다(사전 넷).
 *   모형 카메라와 장면 카메라를 한 줄로 모으고 둘 넘으면 「 (N개)」 꼬리(417차 addCounted 꼴).
 * 그대로인 것: 멀쩡한 위 벡터(굴린 보기 포함), 카메라를 기억하지 않는 장면(깃발 0x1 없음), 눈·목표가 그릴 수 없어
 * 카메라째 버린 것(417차 「깨진 카메라를 건너뛰었습니다」만 — 위 알림은 겹치지 않음).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { skpToScene } from '../../src/index';
import type { SkpMetaExtras } from '../../src/meta';
import { mfcFile, squareEntities, type MfcCameraSpec, type MfcPageSpec } from '../mfcwrite';

const UP = '위 벡터를 쓸 수 없는 카메라를 파랑 축이 위인 보기로 그립니다';
const CAM = '깨진 카메라를 건너뛰었습니다';
/** 좌표 한도(≈ 3.94e13 인치) 밖 */
const FAR = 1e14;

const cam = (up: [number, number, number], y = -50): MfcCameraSpec => ({ eye: [0, y, 10], target: [0, 0, 0], up });

function open(o: { camera?: MfcCameraSpec; pages?: MfcPageSpec[] }): { warnings: string[]; meta: SkpMetaExtras } {
  const bytes = mfcFile({ schemas: 'v20', root: squareEntities(), ...o });
  const s = skpToScene(bytes, { outline: true });
  return { warnings: s.warnings ?? [], meta: s.meta as SkpMetaExtras };
}
const upLines = (w: readonly string[]): string[] => w.filter((x) => x.startsWith(UP));
const page = (name: string, camera?: MfcCameraSpec, flags = 0x1): MfcPageSpec => (camera ? { name, flags, camera } : { name, flags });

/** 파일 칸으로는 읽히지만(유한) 그릴 수 없는 위 벡터 */
const BAD: [string, [number, number, number]][] = [
  ['0 벡터', [0, 0, 0]],
  ['좌표 한도 밖', [0, 0, FAR]],
  ['길이 1e-300', [0, 0, 1e-300]],
];

describe('418차 그릴 수 없는 카메라 위 벡터 — 기본 위로 그리되 알림', () => {
  it('멀쩡한 위 벡터(굴린 보기 [1,0,0] 포함)는 그대로 — 알림 0', () => {
    const { warnings, meta } = open({ camera: cam([1, 0, 0]), pages: [page('앞', cam([0, 0, 1], -80))] });
    expect(meta.camera?.up).toEqual([1, 0, 0]);
    expect(meta.pages?.[0]?.camera?.up).toEqual([0, 0, 1]);
    expect(upLines(warnings)).toEqual([]);
  });

  for (const [name, up] of BAD) {
    it(`장면 카메라 위 ${name}: 카메라는 남고 위만 [0,0,1] — 알림 한 줄`, () => {
      const { warnings, meta } = open({ camera: cam([0, 0, 1]), pages: [page('앞', cam(up)), page('옆', cam([1, 0, 0], -80))] });
      expect(meta.pages?.[0]?.camera?.eye[1]).toBeCloseTo(-50);
      expect(meta.pages?.[0]?.camera?.up).toEqual([0, 0, 1]);
      expect(meta.pages?.[1]?.camera?.up).toEqual([1, 0, 0]);
      expect(upLines(warnings)).toEqual([UP]);
      expect(warnings.filter((x) => x.startsWith(CAM))).toEqual([]);
    });

    it(`모형 카메라 위 ${name}: 카메라는 남고 위만 [0,0,1] — 알림 한 줄`, () => {
      const { warnings, meta } = open({ camera: cam(up) });
      expect(meta.camera?.eye[1]).toBeCloseTo(-50);
      expect(meta.camera?.up).toEqual([0, 0, 1]);
      expect(upLines(warnings)).toEqual([UP]);
    });
  }

  it('모형 하나 + 장면 둘의 위가 그릴 수 없으면 한 줄 「… (3개)」', () => {
    const { warnings, meta } = open({ camera: cam(BAD[0]![1]), pages: [page('앞', cam(BAD[1]![1])), page('옆', cam(BAD[2]![1])), page('위', cam([0, 1, 0], -80))] });
    expect(meta.pages?.map((p) => p.camera?.up)).toEqual([
      [0, 0, 1],
      [0, 0, 1],
      [0, 1, 0],
    ]);
    expect(upLines(warnings)).toEqual([`${UP} (3개)`]);
  });

  it('그대로: 카메라를 기억하지 않는 장면(깃발 0x1 없음)은 카메라를 읽지 않는다 — 알림 0', () => {
    const { warnings, meta } = open({ camera: cam([0, 0, 1]), pages: [page('스타일만', cam([0, 0, 0]), 0x2)] });
    expect(meta.pages?.[0]?.camera).toBeUndefined();
    expect(upLines(warnings)).toEqual([]);
  });

  it('그대로: 눈이 좌표 한도 밖이라 카메라째 버리면 417차 알림만 — 위 알림은 겹치지 않음', () => {
    const { warnings, meta } = open({ camera: cam([0, 0, 1]), pages: [page('앞', { eye: [FAR, 0, 0], target: [0, 0, 0], up: [0, 0, 0] })] });
    expect(meta.pages?.[0]?.camera).toBeUndefined();
    expect(warnings.filter((x) => x.startsWith(CAM))).toEqual([CAM]);
    expect(upLines(warnings)).toEqual([]);
  });

  it('새 원문은 사전 넷(en·de·ja·zh-CN)에 있다', () => {
    for (const lang of ['en', 'de', 'ja', 'zh-CN']) {
      const dict = JSON.parse(readFileSync(new URL(`../../site/locales/${lang}.json`, import.meta.url), 'utf8')) as Record<string, string>;
      expect(dict[UP], lang).toMatch(/\S/);
    }
  });
});
