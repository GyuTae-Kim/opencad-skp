/**
 * 416차(작업자가 고름 — 415차 「다른 앱 후보」의 SKP 나머지: 축·방향 칸을 못 읽으면 다른 방향으로 말없이 쓰는 치수 밖 자리):
 * 지시선 글(지시선 종류 view_based·pushpin)의 지시선 벡터 칸(0x55f5 TEXT_LEADER)이 **있는데** 방향으로 읽히지 않는 꼴
 * (24바이트가 아님·유한하지 않음).
 * - 장면은 글 자리 = 붙는 점 + 지시선 벡터로 둔다. 벡터를 못 읽으면 글을 붙는 점 위에 말없이 그렸다(지시선 길이 0 — 글 자리가 바뀜).
 * - 글 자리는 그림의 뜻을 바꾸지 않는 보조 칸(415차 지시문의 정의)이라 414차 꼴로 빼지 않고 붙는 점에 그리되
 *   새 원문 「지시선 벡터를 읽지 못한 글을 붙는 점에 그립니다」로 알린다. MFC(SketchUp 2020 이하) 글도 벡터가 유한하지 않으면 같은 알림.
 * 그대로인 것: 칸이 아예 없으면 지금처럼(칸 없는 꼴은 결정 거리), 0 길이 벡터는 쓸 수 있는 값(붙는 점 위 글 — 알림 0),
 * 지시선 없는 글(none)은 벡터 칸을 읽지 않는다.
 */
import { describe, expect, it } from 'vitest';
import type { SkpEntities, SkpModel, SkpText } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { TlvReader } from '../../src/tlv';
import { TAG } from '../../src/vfftags';
import { readText, type AnnotEnv } from '../../src/vffannot';
import { readSkpHeader } from '../../src/header';
import { readMfcModel } from '../../src/mfcmodel';
import { mfcFile, squareEntities } from '../mfcwrite';

const LEADER = '지시선 벡터를 읽지 못한 글을 붙는 점에 그립니다';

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

function i32(v: number): Uint8Array {
  const out = new Uint8Array(4);
  new DataView(out.buffer).setInt32(0, v, true);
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

interface Fields {
  /** 지시선 벡터 칸 내용(null이면 칸 없음, 빠지면 (4,5,6)) */
  leader?: Uint8Array | null;
  /** 지시선 종류(0 none · 1 view_based · 2 pushpin, 빠지면 2) */
  type?: number;
}

/** 문자 0x55f0 한 벌: 붙는 점 (1,2,3)과 칸들. 경고를 모은다 */
function readOne(f: Fields = {}): { t: SkpText; warns: string[] } {
  const parts: Uint8Array[] = [tlv(TAG.TEXT_LEADER_TYPE, i32(f.type ?? 2)), tlv(TAG.TEXT_POINT, tlv(TAG.DIM_POINT, tlv(TAG.DIM_POINT_POS, f64(1, 2, 3))))];
  if (f.leader !== null) parts.push(tlv(TAG.TEXT_LEADER, f.leader ?? f64(4, 5, 6)));
  const body = cat(parts);
  const warns: string[] = [];
  const env: AnnotEnv = {
    r: new TlvReader(body),
    warn: (m) => warns.push(m),
    fonts: new Map(),
    local: { vertex: () => undefined, edgeMiddle: () => undefined, instance: () => undefined },
    localArc: () => undefined,
    defer: () => {},
    deferArc: () => {},
  };
  return { t: readText(env, { tag: 0x55f0, start: 0, end: body.length }), warns };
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

const sceneText = (t: SkpText) => {
  const p = buildSceneParts(model(ents({ texts: [t] })), new Map(), 1);
  expect(p.texts).toHaveLength(1);
  return p.texts![0]!;
};
const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;

/** 방향으로 읽히지 않는 칸 내용 */
const BAD: [string, Uint8Array][] = [
  ['0바이트', new Uint8Array()],
  ['16바이트', f64(4, 5)],
  ['32바이트', f64(4, 5, 6, 7)],
  ['NaN', f64(NaN, 5, 6)],
  ['+무한', f64(Infinity, 5, 6)],
  ['-무한', f64(4, 5, -Infinity)],
];

describe('416차 지시선 글의 지시선 벡터 칸이 있는데 방향으로 읽히지 않을 때 — 붙는 점에 그리되 알림(VFF)', () => {
  it('멀쩡한 벡터 (4,5,6)은 글 자리 = 붙는 점 + 벡터 (5,7,9) — 알림 0', () => {
    for (const type of [1, 2]) {
      const { t, warns } = readOne({ type });
      expect(t.point).toEqual([1, 2, 3]);
      expect(t.leader).toEqual([4, 5, 6]);
      expect(warns).toEqual([]);
      expect(sceneText(t).textPoint).toEqual([5, 7, 9]);
    }
  });

  for (const type of [1, 2]) {
    for (const [name, body] of BAD) {
      it(`지시선 종류 ${type}·벡터 칸 ${name}: 글은 빼지 않고 붙는 점 (1,2,3)에 그리며 알림 한 번(벡터는 남기지 않음)`, () => {
        const { t, warns } = readOne({ type, leader: body });
        expect(t.point).toEqual([1, 2, 3]);
        expect(t.leader).toBeUndefined();
        expect(count(warns, LEADER)).toBe(1);
        expect(warns).toHaveLength(1);
        const m = sceneText(t);
        expect(m.point).toEqual([1, 2, 3]);
        expect(m.textPoint).toEqual([1, 2, 3]);
      });
    }
  }

  it('그대로: 벡터 칸이 아예 없으면 지금처럼 붙는 점 위 글 — 알림 0(칸 없는 꼴은 결정 거리)', () => {
    const { t, warns } = readOne({ leader: null });
    expect(t.leader).toBeUndefined();
    expect(warns).toEqual([]);
    expect(sceneText(t).textPoint).toEqual([1, 2, 3]);
  });

  it('그대로: 0 길이 벡터는 쓸 수 있는 값(붙는 점 위 글) — 알림 0', () => {
    const { t, warns } = readOne({ leader: f64(0, 0, 0) });
    expect(t.leader).toEqual([0, 0, 0]);
    expect(warns).toEqual([]);
  });

  it('그대로: 지시선 없는 글(none)은 벡터 칸을 읽지 않는다 — 칸이 깨져도 알림 0', () => {
    for (const [, body] of BAD) {
      const { t, warns } = readOne({ type: 0, leader: body });
      expect(t.leader).toBeUndefined();
      expect(warns).toEqual([]);
    }
  });
});

describe('416차 MFC 글(SketchUp 2020 이하)의 지시선 벡터가 유한하지 않을 때 — 붙는 점에 그리되 알림', () => {
  const read = (texts: { leader: number; leaderVec: [number, number, number] }[]): SkpModel => {
    const bytes = mfcFile({ schemas: 'v20', root: squareEntities({ texts: texts.map((x) => ({ text: '글', at: { vertex: 2 }, ...x })) }) });
    return readMfcModel(bytes, readSkpHeader(bytes)!).model;
  };
  const leaderWarns = (m: SkpModel): string[] => m.warnings.filter((w) => w.startsWith(LEADER));

  it('멀쩡한 벡터·0 길이 벡터는 그대로 — 알림 0', () => {
    const m = read([
      { leader: 2, leaderVec: [5, 5, 10] },
      { leader: 1, leaderVec: [0, 0, 0] },
    ]);
    expect(m.root.texts!.map((t) => t.leader)).toEqual([
      [5, 5, 10],
      [0, 0, 0],
    ]);
    expect(leaderWarns(m)).toEqual([]);
  });

  it('NaN·+무한 벡터 둘: 글은 붙는 점 (10,10,0)에 남고(벡터 없음) 알림 「… (2개)」 한 줄', () => {
    const m = read([
      { leader: 2, leaderVec: [NaN, 0, 0] },
      { leader: 1, leaderVec: [0, Infinity, 0] },
    ]);
    expect(m.root.texts).toHaveLength(2);
    for (const t of m.root.texts!) {
      expect(t.point).toEqual([10, 10, 0]);
      expect(t.leader).toBeUndefined();
    }
    expect(leaderWarns(m)).toEqual([`${LEADER} (2개)`]);
  });

  it('그대로: 지시선 없는 화면 글(none)은 벡터가 깨져도 알림 0', () => {
    const m = read([{ leader: 0, leaderVec: [NaN, NaN, NaN] }]);
    expect(leaderWarns(m)).toEqual([]);
  });
});
