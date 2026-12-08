/**
 * 431차(DWG 527차 꼴 — 그리기가 경고와 함께 빼는 것을 측정·붙기·선택 정보·목록이 아직 잡거나 세는 자리).
 * 글(문자)은 장면 쌓기(scene.ts collectAnnotations)가 고른 목록 하나(meta.texts)를 라벨(app/annotations.ts prepareTexts)·
 * 정보 줄 「문자 N」 셈(app/panel.ts)·지시선 선분이 함께 받는다. 423차는 날 붙는 점 칸이 유한하지 않은 글만 빼고 「깨진 문자」로 알렸다.
 * 여기서 보는 꼴: 붙는 점 칸은 유한한데 놓는 변환(단위 배율·배치 배율)을 거치며 넘쳐 그릴 수 없는 자리가 되는 글 —
 * 치수·보조선은 406차에 이 꼴도 뺐다.
 * 곁 셈(429차 남은 일 2): 「항상 카메라 보기」 컴포넌트의 앞 방향(scene.ts frontOf — 절대 문턱 1e-12)이 1e-7 배율 배치에서 그대로인지.
 */
import { describe, expect, it } from 'vitest';
import type { SkpDefinition, SkpEdge, SkpEntities, SkpFace, SkpInstance, SkpModel, SkpText } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';
import { prepareTexts } from '../../src/app/annotations';

const BROKEN = '깨진 문자를 건너뛰었습니다';
const count = (w: readonly string[], s: string): number => w.filter((x) => x === s).length;

function ents(o: Partial<SkpEntities> = {}): SkpEntities {
  return { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [], ...o };
}

function model(root: SkpEntities, definitions = new Map<number, SkpDefinition>()): SkpModel {
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions,
    root,
    counts: { vertices: 0, edges: 0, faces: 0, instances: root.instances.length },
    warnings: [],
  };
}

/** 지시선 글(벡터 (4,5,6)) 또는 지시선 없는 글 */
const text = (point: [number, number, number], leaderType: SkpText['leaderType'] = 'pushpin'): SkpText => ({ flags: 0, text: '글', leaderType, point, leader: [4, 5, 6] });

const inst = (definition: number, matrix: Float64Array): SkpInstance => ({ definition, matrix, flags: 0, kind: 'component' });

/** 고른 배율 s로 키우고 (x, y, z)에 놓기(열 우선), z축 둘레 deg도 */
function place(s: number, x = 0, y = 0, z = 0, deg = 0): Float64Array {
  const c = Math.cos((deg * Math.PI) / 180) * s;
  const n = Math.sin((deg * Math.PI) / 180) * s;
  return Float64Array.from([c, n, 0, 0, -n, c, 0, 0, 0, 0, s, 0, x, y, z, 1]);
}

describe('431차 놓는 변환으로 넘치는 글 — 목록·라벨·경고가 같은 것을 센다', () => {
  it('멀쩡한 글은 그대로: 단위 배율 25.4에서도 목록·라벨 하나씩, 깨진 경고 0', () => {
    const p = buildSceneParts(model(ents({ texts: [text([1, 2, 3])] })), new Map(), 25.4);
    expect(p.texts).toHaveLength(1);
    expect(prepareTexts(p.texts)).toHaveLength(1);
    expect(count(p.warnings, BROKEN)).toBe(0);
  });

  it('단위 배율 25.4로 넘치는 붙는 점(1e308) — 목록(정보 줄 「문자」 셈)과 라벨 수가 같고 「깨진 문자」로 한 번 알린다', () => {
    const p = buildSceneParts(model(ents({ texts: [text([1, 2, 3]), text([1e308, 0, 0]), text([0, -1e308, 0], 'none')] })), new Map(), 25.4);
    const labels = prepareTexts(p.texts);
    expect(labels).toHaveLength(1);
    expect(p.texts).toHaveLength(labels.length);
    expect(count(p.warnings, BROKEN)).toBe(1);
  });

  it('배치 배율 10으로 넘치는 컴포넌트 안 글도 같다(배율 1 장면)', () => {
    const defs = new Map<number, SkpDefinition>([[1, { id: 1, name: 'Note', entities: ents({ texts: [text([1e308, 0, 0]), text([0, 0, 1e308], 'none')] }) }]]);
    const p = buildSceneParts(model(ents({ texts: [text([1, 2, 3])], instances: [inst(1, place(10))] }), defs), new Map(), 1);
    const labels = prepareTexts(p.texts);
    expect(labels).toHaveLength(1);
    expect(p.texts).toHaveLength(labels.length);
    expect(count(p.warnings, BROKEN)).toBe(1);
  });

  it('붙는 점은 유한한데 글 자리(붙는 점 + 지시선 벡터)가 넘치는 지시선 글도 같다(배율 1 장면)', () => {
    const over: SkpText = { flags: 0, text: '글', leaderType: 'pushpin', point: [1.5e308, 0, 0], leader: [1e308, 0, 0] };
    const p = buildSceneParts(model(ents({ texts: [text([1, 2, 3]), over] })), new Map(), 1);
    const labels = prepareTexts(p.texts);
    expect(labels).toHaveLength(1);
    expect(p.texts).toHaveLength(labels.length);
    expect(count(p.warnings, BROKEN)).toBe(1);
  });

  it('그대로: 놓아도 유한한 큰 글(1e300 × 25.4)은 목록·라벨에 남고 경고 0', () => {
    const p = buildSceneParts(model(ents({ texts: [text([1e300, 0, 0], 'none')] })), new Map(), 25.4);
    expect(p.texts).toHaveLength(1);
    expect(count(p.warnings, BROKEN)).toBe(0);
  });
});

/** XZ 평면(y = 0)에 선 2×3 판 하나(앞 = −Y) — tests/billboard.test.ts cutout과 같은 꼴 */
function cutout(): SkpEntities {
  const face: SkpFace = { loops: [[0, 1, 2, 3]], normal: [0, -1, 0], flags: 0, loopEdges: [[0, 1, 2, 3]] };
  const edges: SkpEdge[] = [0, 1, 2, 3].map((i) => ({ a: i, b: (i + 1) % 4, flags: 0 }));
  return { points: Float64Array.from([0, 0, 0, 2, 0, 0, 2, 0, 3, 0, 0, 3]), faces: facesFrom([face]), edges: edgesFrom(edges), instances: [] };
}

describe('431차 곁 셈(429차 남은 일 2) — 항상 카메라 보기 컴포넌트의 앞 방향은 1e-7 배율에서도 그대로', () => {
  const fronts = (s: number): number[][] => {
    const defs = new Map<number, SkpDefinition>([[1, { id: 1, name: 'Person', entities: cutout(), behavior: { alwaysFaceCamera: true, cutsOpening: false, shadowsFaceSun: false } }]]);
    const p = buildSceneParts(model(ents({ instances: [inst(1, place(s, 0, 0, 0, 0)), inst(1, place(s, 10, 0, 0, 90)), inst(1, place(s, 20, 0, 0, 30))] }), defs), new Map(), 1);
    return p.meshes.filter((m) => m.billboard).map((m) => m.billboard!.front!.map((v) => v + 0));
  };

  it('배율 1과 1e-7의 앞 방향이 같다(세 배치 — 0°·90°·30°)', () => {
    const one = fronts(1);
    const tiny = fronts(1e-7);
    expect(one).toHaveLength(3);
    expect(tiny).toHaveLength(3);
    tiny.forEach((f, i) => f.forEach((v, k) => expect(v).toBeCloseTo(one[i]![k]!, 12)));
    expect(one[0]).toEqual([0, -1, 0]);
  });
});
