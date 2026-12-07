/**
 * 409차: 새 형식(VFF) 면의 무늬 투영 읽기(src/model.ts readTextureMaps·readFaceItem)가 행렬 칸이 f64 아홉 칸(72바이트)보다 짧은 쪽을
 * 길이 거르개(`mn.end - mn.start < 72`)로 경고 없이 버리던 것. 그쪽 재질이 무늬 재질이면 면이 기본 투영으로 말없이 칠해졌다
 * (같은 투영이 유한하지 않은 행렬(388차 texMatrixOk)이거나 깨져 던지면 「깨진 무늬 투영을 건너뛰었습니다(기본 투영으로 칠합니다)」로 알렸다).
 * 짧은 행렬도 같은 글로 알린다. 그쪽 재질이 무늬가 아니거나, 같은 쪽에 온전한 투영이 또 있어 그것을 쓰면 알리지 않는다.
 */
import { describe, expect, it } from 'vitest';
import { concat, f64, tlv, u8, uintLE } from '../build';
import { TlvReader } from '../../src/tlv';
import { readFaceItem, type ItemReadState } from '../../src/model';
import { EdgeTableBuilder, edgesFrom, FaceTableBuilder } from '../../src/entities';
import { TAG } from '../../src/vfftags';

const BROKEN = '깨진 무늬 투영을 건너뛰었습니다(기본 투영으로 칠합니다)';

const edges = edgesFrom([
  { a: 0, b: 1, flags: 0 },
  { a: 1, b: 2, flags: 0 },
  { a: 2, b: 0, flags: 0 },
]);

function state(): ItemReadState & { warnings: string[] } {
  const warnings: string[] = [];
  const eIndex = new Map<number, number>();
  for (let i = 0; i < 3; i++) eIndex.set(i, i);
  // 재질 1·2가 무늬 재질
  return { warnings, vIndex: new Map(), eIndex, edgeTable: new EdgeTableBuilder(), edgeCurve: new Map(), warn: (m) => warnings.push(m), texturedIds: new Set([1, 2]) };
}

const loop = (...ids: number[]): Uint8Array =>
  tlv(TAG.LOOP, tlv(TAG.LOOP_USES, concat(ids.map((id) => tlv(TAG.EDGE_USE, tlv(TAG.USE_EDGE, uintLE(id)), tlv(TAG.USE_REVERSED, u8(0)))))));

/** 행렬 칸 수가 n인 투영 한쪽(앞이면 TEX_FRONT, 뒤면 TEX_BACK) */
const side = (tag: number, n: number): Uint8Array =>
  tlv(tag, tlv(TAG.TEX_SIDE, tlv(TAG.TEX_KIND, u8(0)), tlv(TAG.TEX_MATRIX, f64(...Array.from({ length: n }, (_, i) => (i % 4 === 0 ? 1 : 0))))));

/** 앞 재질 front, 뒤 재질 back(없으면 undefined), 투영 목록 sides */
function read(front: number, back: number | undefined, ...sides: Uint8Array[]): { faces: number; mapped: number; warnings: string[] } {
  const base = tlv(
    TAG.BASE,
    tlv(TAG.ID_BOX, tlv(TAG.ID, uintLE(7)), tlv(TAG.ATTRS, tlv(TAG.ATTR_LIST, tlv(TAG.ATTR_ITEMS, tlv(TAG.TEX_MAP, ...sides))))),
    tlv(TAG.MATERIAL, uintLE(front)),
  );
  const kids = [base, tlv(TAG.FACE_PLANE, f64(0, 0, 1, 0)), tlv(TAG.FACE_LOOPS, loop(0, 1, 2))];
  if (back !== undefined) kids.push(tlv(TAG.FACE_BACK, uintLE(back)));
  const bytes = tlv(TAG.FACE, ...kids);
  const s = state();
  const fb = new FaceTableBuilder();
  readFaceItem(new TlvReader(bytes), 6, bytes.length, s, edges, fb);
  const t = fb.done();
  return { faces: t.length, mapped: (t.frontMaps?.data.length ?? 0) + (t.backMaps?.data.length ?? 0), warnings: s.warnings };
}

describe('행렬 칸이 짧은 무늬 투영(409차)', () => {
  it('온전한 행렬(아홉 칸)은 그대로 — 경고 0', () => {
    const r = read(1, 2, side(TAG.TEX_FRONT, 9), side(TAG.TEX_BACK, 9));
    expect(r.faces).toBe(1);
    expect(r.mapped).toBeGreaterThan(0);
    expect(r.warnings).toEqual([]);
  });

  it('무늬 재질 앞면의 행렬이 여덟 칸이면 기본 투영으로 칠하되 알린다', () => {
    expect(read(1, undefined, side(TAG.TEX_FRONT, 8))).toEqual({ faces: 1, mapped: 0, warnings: [BROKEN] });
  });

  it('뒷면도 같다 — 앞이 온전하고 뒤만 짧아도 한 번 알린다', () => {
    const r = read(1, 2, side(TAG.TEX_FRONT, 9), side(TAG.TEX_BACK, 5));
    expect(r.faces).toBe(1);
    expect(r.mapped).toBeGreaterThan(0);
    expect(r.warnings).toEqual([BROKEN]);
  });

  it('앞·뒤 모두 짧아도 면마다 한 번', () => {
    expect(read(1, 2, side(TAG.TEX_FRONT, 0), side(TAG.TEX_BACK, 8))).toEqual({ faces: 1, mapped: 0, warnings: [BROKEN] });
  });

  it('그쪽 재질이 무늬가 아니면(투영을 쓰지 않음) 알리지 않는다', () => {
    expect(read(3, undefined, side(TAG.TEX_FRONT, 8))).toEqual({ faces: 1, mapped: 0, warnings: [] });
  });

  it('같은 쪽에 온전한 투영이 또 있어 그것을 쓰면 알리지 않는다', () => {
    const r = read(1, undefined, side(TAG.TEX_FRONT, 8), side(TAG.TEX_FRONT, 9));
    expect(r.mapped).toBeGreaterThan(0);
    expect(r.warnings).toEqual([]);
  });
});
