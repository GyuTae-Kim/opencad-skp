/**
 * 423차(리드가 정한 첫 후보 — 416~422차가 미룬 「글·주석 위치 벡터」): 글(0x55f0)의 붙는 점 칸(TEXT_POINT 안 붙은 점 DIM_POINT)에
 * 저장 위치 칸(DIM_POINT_POS)이 **있는데** 그릴 수 있는 자리로 읽히지 않는 꼴.
 * - 24바이트가 아닌 칸(0·16·23·32바이트): readText가 412차 전 치수 점처럼 원점 [0, 0, 0]을 넣어 글·지시선을 경고 없이 모형 원점에 그렸다.
 * - 유한하지 않은 칸(NaN·무한 — MFC 글(SketchUp 2020 이하)의 저장 위치도 같은 값이 그대로 온다): 장면이 붙는 점을 버린 글을 목록에 남기고
 *   화면 라벨에서는 말없이 빠졌다.
 * 글이 가리키는 자리는 그림의 뜻이라(원점에 선 글·지시선은 틀린 그림) 413·415·421차 꼴로 빼고 사전에 이미 있는 원문 「깨진 문자를 건너뛰었습니다」로 한 번 알린다(새 원문 0).
 * 그대로인 것: 저장 위치 칸·붙는 점 칸이 아예 없는 글(정상 형식인지가 결정 거리라 지금처럼 원점), 화면 글(점 종류 0 — 붙는 점을 읽지 않음).
 */
import { describe, expect, it } from 'vitest';
import type { SkpEntities, SkpModel, SkpText } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { TlvReader } from '../../src/tlv';
import { TAG } from '../../src/vfftags';
import { readText, type AnnotEnv } from '../../src/vffannot';
import { prepareTexts } from '../../src/app/annotations';

const BROKEN = '깨진 문자를 건너뛰었습니다';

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
  /** 저장 위치 칸 내용(null이면 칸 없음, 빠지면 (1,2,3) 24바이트) */
  pos?: Uint8Array | null;
  /** 붙는 점 칸(TEXT_POINT)이 아예 없음 */
  noPoint?: boolean;
  /** 지시선 종류(0 none · 1 view_based · 2 pushpin, 빠지면 2) — 지시선 글은 벡터 (4,5,6), none은 화면 자리 (0.25, 0.75) */
  type?: number;
  /** 점 종류 칸(빠지면 칸 없음 — 0이면 화면 글) */
  kind?: number;
}

/** 문자 0x55f0 한 벌(글 「글」). 경고를 모은다 */
function readOne(f: Fields = {}): { t: SkpText; warns: string[] } {
  const kids: Uint8Array[] = [];
  if (f.pos !== null) kids.push(tlv(TAG.DIM_POINT_POS, f.pos ?? f64(1, 2, 3)));
  if (f.kind !== undefined) kids.push(tlv(TAG.DIM_POINT_KIND, i32(f.kind)));
  const type = f.type ?? 2;
  const parts: Uint8Array[] = [tlv(TAG.TEXT_LEADER_TYPE, i32(type))];
  if (!f.noPoint) parts.push(tlv(TAG.TEXT_POINT, tlv(TAG.DIM_POINT, cat(kids))));
  if (type === 0) parts.push(tlv(TAG.TEXT_SCREEN_X, f64(0.25)), tlv(TAG.TEXT_SCREEN_Y, f64(0.75)));
  else parts.push(tlv(TAG.TEXT_LEADER, f64(4, 5, 6)));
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
  const t = readText(env, { tag: 0x55f0, start: 0, end: body.length });
  t.text = '글';
  return { t, warns };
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

const scene = (texts: SkpText[]) => buildSceneParts(model(ents({ texts })), new Map(), 1);
const labels = (p: ReturnType<typeof buildSceneParts>) => prepareTexts(p.texts);
const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;

/** 24바이트가 아닌 저장 위치 칸 */
const BAD_LEN: [string, Uint8Array][] = [
  ['0바이트', new Uint8Array()],
  ['16바이트', f64(1, 2)],
  ['23바이트', new Uint8Array(23)],
  ['32바이트', f64(1, 2, 3, 4)],
];

/** 24바이트지만 유한하지 않은 저장 위치 */
const NONFINITE: [string, number[]][] = [
  ['NaN', [NaN, 2, 3]],
  ['+무한', [Infinity, 2, 3]],
  ['-무한', [1, -Infinity, 3]],
];

describe('423차 글 붙는 점의 저장 위치 칸이 그릴 수 있는 자리로 읽히지 않을 때 — 빼고 알림(VFF)', () => {
  it('멀쩡한 24바이트 (1,2,3)은 그 자리 — 지시선 글은 글 자리 (5,7,9), 깨진 경고 0', () => {
    for (const type of [0, 1, 2]) {
      const { t, warns } = readOne({ type });
      expect(t.point).toEqual([1, 2, 3]);
      expect(warns).toEqual([]);
      const p = scene([t]);
      expect(p.texts).toHaveLength(1);
      const items = labels(p);
      expect(items).toHaveLength(1);
      expect(items[0]!.at).toEqual(type === 0 ? [1, 2, 3] : [5, 7, 9]);
      expect(count(p.warnings, BROKEN)).toBe(0);
    }
  });

  for (const type of [0, 1, 2]) {
    for (const [name, body] of BAD_LEN) {
      it(`지시선 종류 ${type}·저장 위치 ${name}: 원점 [0, 0, 0]이 아니라 그릴 수 없는 자리 → 장면이 빼고 「깨진 문자」 경고 한 번(멀쩡한 글은 그대로)`, () => {
        const { t, warns } = readOne({ type, pos: body });
        expect(t.point).not.toEqual([0, 0, 0]);
        expect(t.point!.every(Number.isFinite)).toBe(false);
        expect(warns).toEqual([]);
        const p = scene([readOne({ type }).t, t, t]);
        expect(p.texts).toHaveLength(1);
        expect(labels(p)).toHaveLength(1);
        expect(count(p.warnings, BROKEN)).toBe(1);
      });
    }

    for (const [name, v] of NONFINITE) {
      it(`지시선 종류 ${type}·저장 위치 ${name}(24바이트): 읽기는 값 그대로 넘기고 장면이 목록·라벨에서 빼며 「깨진 문자」 경고 한 번`, () => {
        const { t, warns } = readOne({ type, pos: f64(...v) });
        expect(t.point!.every(Number.isFinite)).toBe(false);
        expect(warns).toEqual([]);
        const p = scene([readOne({ type }).t, t]);
        expect(p.texts).toHaveLength(1);
        expect(labels(p)).toHaveLength(1);
        expect(count(p.warnings, BROKEN)).toBe(1);
      });
    }
  }

  it('MFC 글처럼 붙는 점이 유한하지 않은 지시선 글도 장면이 빼고 경고 한 번(멀쩡한 글은 그대로)', () => {
    const mk = (point: [number, number, number]): SkpText => ({ flags: 0, text: '글', leaderType: 'pushpin', point, leader: [4, 5, 6] });
    const p = scene([mk([1, 2, 3]), mk([NaN, 0, 0]), mk([0, Infinity, 0])]);
    expect(p.texts).toHaveLength(1);
    expect(p.texts![0]!.textPoint).toEqual([5, 7, 9]);
    expect(count(p.warnings, BROKEN)).toBe(1);
  });

  it('그대로(결정 거리): 저장 위치 칸·붙는 점 칸이 아예 없는 글은 지금처럼 원점 — 경고 0', () => {
    for (const f of [{ pos: null }, { noPoint: true }] as Fields[]) {
      const { t, warns } = readOne(f);
      expect(t.point).toEqual([0, 0, 0]);
      expect(warns).toEqual([]);
      const p = scene([t]);
      expect(p.texts).toHaveLength(1);
      expect(count(p.warnings, BROKEN)).toBe(0);
    }
  });

  it('그대로: 화면 글(점 종류 0)은 붙는 점을 읽지 않는다 — 저장 위치 칸이 깨져도 화면 자리 글, 경고 0', () => {
    for (const pos of [f64(1, 2), f64(NaN, 2, 3)]) {
      const { t, warns } = readOne({ type: 0, kind: 0, pos });
      expect(t.point).toBeUndefined();
      expect(warns).toEqual([]);
      const p = scene([t]);
      expect(p.texts).toHaveLength(1);
      const items = labels(p);
      expect(items).toHaveLength(1);
      expect(items[0]!.screen).toEqual([0.25, 0.75]);
      expect(count(p.warnings, BROKEN)).toBe(0);
    }
  });
});
