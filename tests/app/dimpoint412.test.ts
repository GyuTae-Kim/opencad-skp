/**
 * 412차(작업자가 고름 — 411차 곁 조각): 선형 치수(0x5bcc)의 붙은 점(0x5208)에 저장 위치 칸이 **있는데** 꼭 24바이트가 아니면
 * dimPoint(vffannot.ts)가 r.vec3의 undefined를 그대로 두어 placePoint가 원점 [0, 0, 0]을 넣었다 — 치수를 경고 없이 원점까지 그렸다.
 * 이제 410차 보조점과 같은 꼴로 그릴 수 없는 값(NaN 셋)을 넘겨 장면 쌓기(406차)가 사전에 이미 있는 원문
 * 「깨진 치수를 건너뛰었습니다」로 빼고 알린다(새 원문 0).
 * 그대로인 것: 저장 위치 칸이 아예 없는 점·점 칸이 없는 치수(정상 형식인지가 결정 거리라 지금처럼 원점).
 * NaN·무한 저장 위치는 전부터 장면이 빼고 알렸다(첫 셈 0 — 가드로 굳힘).
 */
import { describe, expect, it } from 'vitest';
import type { SkpDimension, SkpEntities, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { TlvReader } from '../../src/tlv';
import { TAG } from '../../src/vfftags';
import { readLinearDim, type AnnotEnv } from '../../src/vffannot';

const DIM = '깨진 치수를 건너뛰었습니다';

/** [u16 꼬리표][u32 길이][내용] */
function tlv(tag: number, body: Uint8Array = new Uint8Array()): Uint8Array {
  const out = new Uint8Array(6 + body.length);
  const dv = new DataView(out.buffer);
  dv.setUint16(0, tag, true);
  dv.setUint32(2, body.length, true);
  out.set(body, 6);
  return out;
}

function f64(...v: number[]): Uint8Array {
  const out = new Uint8Array(8 * v.length);
  const dv = new DataView(out.buffer);
  v.forEach((x, i) => dv.setFloat64(8 * i, x, true));
  return out;
}

function cat(parts: Uint8Array[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function env(body: Uint8Array): AnnotEnv {
  return {
    r: new TlvReader(body),
    warn: () => {},
    fonts: new Map(),
    local: { vertex: () => undefined, edgeMiddle: () => undefined, instance: () => undefined },
    localArc: () => undefined,
    defer: () => {},
    deferArc: () => {},
  };
}

/** 저장 위치 칸(0x5208 안) */
const pos = (...v: number[]): Uint8Array => tlv(TAG.DIM_POINT_POS, f64(...v));
/** 점 자리 칸(holder) 안에 붙은 점 0x5208 하나 — kids가 그 자식 칸들 */
const point = (holder: number, ...kids: Uint8Array[]): Uint8Array => tlv(holder, tlv(TAG.DIM_POINT, cat(kids)));

/** 선형 치수 한 벌을 함수 단위로 읽는다(두 점 칸만) */
function readDim(start: Uint8Array, end: Uint8Array = point(TAG.LINEAR_END, pos(11, 2, 3))): SkpDimension {
  const body = cat([start, end]);
  return readLinearDim(env(body), { tag: 0x5bcc, start: 0, end: body.length });
}

function ents(o: Partial<SkpEntities> = {}): SkpEntities {
  return { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [], ...o };
}

function model(root: SkpEntities): SkpModel {
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: new Map(),
    root,
    counts: { vertices: 0, edges: 0, faces: 0, instances: 0 },
    warnings: [],
  };
}

const scene = (dimensions: SkpDimension[]) => buildSceneParts(model(ents({ dimensions })), new Map(), 1);
const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;
const dimCount = (p: ReturnType<typeof buildSceneParts>): number => p.annotationItems?.dimensions.length ?? 0;

const GOOD = (): SkpDimension => readDim(point(TAG.LINEAR_START, pos(1, 2, 3)));

describe('412차 저장 위치 칸이 24바이트가 아니거나 유한하지 않은 치수 점', () => {
  it('멀쩡한 두 점(24바이트)은 그 값 그대로 — 장면에 치수 하나, 깨진 경고 0', () => {
    const d = GOOD();
    expect(d.kind).toBe('linear');
    expect(d.start).toEqual([1, 2, 3]);
    expect(d.end).toEqual([11, 2, 3]);
    const p = scene([d]);
    expect(dimCount(p)).toBe(1);
    expect(count(p.warnings, DIM)).toBe(0);
  });

  it('그대로(결정 거리): 저장 위치 칸이 아예 없는 점·점 칸이 없는 치수는 지금처럼 원점', () => {
    expect(readDim(point(TAG.LINEAR_START)).start).toEqual([0, 0, 0]);
    expect(readDim(tlv(TAG.LINEAR_START)).start).toEqual([0, 0, 0]);
    expect(readDim(point(TAG.LINEAR_START, pos(1, 2, 3)), tlv(TAG.LINEAR_END)).end).toEqual([0, 0, 0]);
  });

  const BAD: [string, () => SkpDimension, 'start' | 'end'][] = [
    ['시작 점 저장 위치 0바이트', () => readDim(point(TAG.LINEAR_START, tlv(TAG.DIM_POINT_POS))), 'start'],
    ['시작 점 저장 위치 16바이트', () => readDim(point(TAG.LINEAR_START, pos(1, 2))), 'start'],
    ['시작 점 저장 위치 23바이트', () => readDim(point(TAG.LINEAR_START, tlv(TAG.DIM_POINT_POS, new Uint8Array(23)))), 'start'],
    ['시작 점 저장 위치 32바이트', () => readDim(point(TAG.LINEAR_START, pos(1, 2, 3, 4))), 'start'],
    ['끝 점 저장 위치 16바이트', () => readDim(point(TAG.LINEAR_START, pos(1, 2, 3)), point(TAG.LINEAR_END, pos(5, 6))), 'end'],
  ];

  for (const [name, make, side] of BAD) {
    it(`${name}: 원점 [0, 0, 0]이 아니라 그릴 수 없는 자리 → 장면이 빼고 「깨진 치수」 경고 한 번(멀쩡한 치수는 그대로)`, () => {
      const d = make();
      expect(d[side]).not.toEqual([0, 0, 0]);
      expect(d[side]!.every(Number.isFinite)).toBe(false);
      const p = scene([GOOD(), d, d]);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(1);
    });
  }

  const NONFINITE: [string, number[]][] = [
    ['NaN', [NaN, 2, 3]],
    ['+무한', [Infinity, 2, 3]],
    ['-무한', [1, -Infinity, 3]],
    ['1E308 넘침 없는 큰 값과 무한', [1e308, 2, Infinity]],
  ];

  for (const [name, v] of NONFINITE) {
    it(`가드(첫 셈 0): 저장 위치 ${name}은 원점으로 바뀌지 않고 장면이 빼고 「깨진 치수」 경고 한 번`, () => {
      const d = readDim(point(TAG.LINEAR_START, pos(...v)));
      expect(d.start).not.toEqual([0, 0, 0]);
      expect(d.start!.every(Number.isFinite)).toBe(false);
      const p = scene([GOOD(), d]);
      expect(dimCount(p)).toBe(1);
      expect(count(p.warnings, DIM)).toBe(1);
    });
  }
});
