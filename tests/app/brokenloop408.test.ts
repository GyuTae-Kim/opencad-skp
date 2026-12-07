/**
 * 408차: 새 형식(VFF) 면 읽기(src/model.ts readFaceItem)가 쓰임 목록이 없거나 모서리가 셋보다 적은 고리를 경고 없이 빼던 것.
 * 바깥 고리가 빠지면 구멍 고리가 바깥 고리 자리로 올라가 구멍이 채워진 면으로 그려졌고, 고리가 하나도 남지 않은 면은 말없이 빠졌다.
 * 옛 형식(mfcmodel.ts)과 같게 그런 면은 통째로 건너뛰고 같은 글(「모서리가 셋보다 적은 고리를 가진 면을 건너뛰었습니다」·
 * 「고리가 없는 면을 건너뛰었습니다」)로 알린다. 모르는 모서리 번호(「모서리를 찾지 못한 면 고리가 있습니다」)는 그대로다.
 */
import { describe, expect, it } from 'vitest';
import { concat, f64, tlv, u8, uintLE } from '../build';
import { TlvReader } from '../../src/tlv';
import { readFaceItem, type ItemReadState } from '../../src/model';
import { EdgeTableBuilder, edgesFrom, FaceTableBuilder } from '../../src/entities';
import { TAG } from '../../src/vfftags';

const SHORT = '모서리가 셋보다 적은 고리를 가진 면을 건너뛰었습니다';
const NO_LOOP = '고리가 없는 면을 건너뛰었습니다';
const MISSING = '모서리를 찾지 못한 면 고리가 있습니다';

// 모서리 0~2: 바깥 삼각형(정점 0·1·2), 3~5: 구멍 삼각형(정점 3·4·5)
const edges = edgesFrom([
  { a: 0, b: 1, flags: 0 },
  { a: 1, b: 2, flags: 0 },
  { a: 2, b: 0, flags: 0 },
  { a: 3, b: 4, flags: 0 },
  { a: 4, b: 5, flags: 0 },
  { a: 5, b: 3, flags: 0 },
]);

function state(): ItemReadState & { warnings: string[] } {
  const warnings: string[] = [];
  const eIndex = new Map<number, number>();
  for (let i = 0; i < 6; i++) eIndex.set(i, i);
  return { warnings, vIndex: new Map(), eIndex, edgeTable: new EdgeTableBuilder(), edgeCurve: new Map(), warn: (m) => warnings.push(m), texturedIds: new Set() };
}

/** 모서리 번호 목록으로 고리(쓰임 목록 하나) */
const loop = (...ids: number[]): Uint8Array =>
  tlv(TAG.LOOP, tlv(TAG.LOOP_USES, concat(ids.map((id) => tlv(TAG.EDGE_USE, tlv(TAG.USE_EDGE, uintLE(id)), tlv(TAG.USE_REVERSED, u8(0)))))));
/** 쓰임 목록이 없는 고리 */
const bareLoop = (): Uint8Array => tlv(TAG.LOOP);

function read(...loops: Uint8Array[]): { faces: number; warnings: string[] } {
  const bytes = tlv(TAG.FACE, tlv(TAG.FACE_PLANE, f64(0, 0, 1, 0)), tlv(TAG.FACE_LOOPS, ...loops));
  const s = state();
  const fb = new FaceTableBuilder();
  readFaceItem(new TlvReader(bytes), 6, bytes.length, s, edges, fb);
  return { faces: fb.done().length, warnings: s.warnings };
}

describe('새 형식 면의 읽지 못한 고리(408차)', () => {
  it('바른 면(바깥 고리 + 구멍)은 그대로 — 경고 0', () => {
    expect(read(loop(0, 1, 2), loop(3, 4, 5))).toEqual({ faces: 1, warnings: [] });
    expect(read(loop(0, 1, 2))).toEqual({ faces: 1, warnings: [] });
  });

  it('쓰임 목록이 없는 바깥 고리: 구멍이 바깥 자리로 올라가지 않고 면을 건너뛰며 알린다', () => {
    expect(read(bareLoop(), loop(3, 4, 5))).toEqual({ faces: 0, warnings: [SHORT] });
    expect(read(bareLoop())).toEqual({ faces: 0, warnings: [SHORT] });
  });

  it('모서리가 둘인 고리(바깥·구멍)도 옛 형식과 같게 면을 건너뛰며 알린다', () => {
    expect(read(loop(0, 1), loop(3, 4, 5))).toEqual({ faces: 0, warnings: [SHORT] });
    expect(read(loop(0, 1, 2), loop(3, 4))).toEqual({ faces: 0, warnings: [SHORT] });
  });

  it('고리가 하나도 없는 면은 말없이 빠지지 않고 알린다', () => {
    expect(read()).toEqual({ faces: 0, warnings: [NO_LOOP] });
  });

  it('모르는 모서리 번호는 전과 같은 경고 — 고리가 모두 빠지면 면을 건너뛴 것도 알린다', () => {
    expect(read(loop(0, 1, 2, 99), loop(3, 4, 5))).toEqual({ faces: 1, warnings: [MISSING] });
    expect(read(loop(0, 98, 99))).toEqual({ faces: 0, warnings: [MISSING, NO_LOOP] });
  });
});
