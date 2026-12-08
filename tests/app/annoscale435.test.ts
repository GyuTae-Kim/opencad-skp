/**
 * 435차(DWG 530·531차에서 온 꼴 — 배율이 1이 아닌 배치 안 주석의 생성 기호 크기, 가드).
 * 치수 화살촉·빗금·점·연장선 넘침·지시선 화살은 SketchUp처럼 화면 크기로 그린다(scene-annotations.ts MarkSink → meta.annotationMarks →
 * 앱 dimmarks.ts). 파일 쪽이 넘기는 모형 크기 값은 붙은 선의 세계 길이(span) 하나뿐이고, 앱은 그것으로 짧게 보이는 선의 표시만 줄인다.
 * 그래서 배치 배율을 따라야 하는 것은 표시 자리와 span이고(한 번), 방향·수직(단위)은 따르지 않아야 한다.
 * 이 시험은 같은 치수·지시선을 배율 1·0.5·2 배치와 겹친 배치(0.5 안에 2 — 곱 1)에 넣어 견준다:
 * 자리 ÷ 배율·방향·수직·꼴·span ÷ 배율이 1배와 같고, span은 배율을 한 번만 따른다(두 번이면 ×4, 안 따르면 ×1).
 */
import { describe, expect, it } from 'vitest';
import type { SkpMaterialInfo } from '../../src/materials';
import type { SkpDefinition, SkpDimension, SkpEntities, SkpModel, SkpText } from '../../src/model';
import { buildSceneParts, type SceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';

const at = (s: number): Float64Array => Float64Array.from([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);

function ents(o: Partial<SkpEntities> = {}): SkpEntities {
  return { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [], ...o };
}

function model(root: SkpEntities, definitions: Map<number, SkpDefinition>): SkpModel {
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions,
    root,
    counts: { vertices: 0, edges: 0, faces: 0, instances: 1 },
    warnings: [],
  };
}

const NO_MATS = new Map<string, SkpMaterialInfo>();

const texts: SkpText[] = [{ flags: 0, text: '가', point: [1, 2, 0], leaderType: 'pushpin', leader: [3, 4, 0], arrow: 'closed' }];

/** 선형(길이 4, 띄움 y 2) · 반지름(2) · 지름(3) 치수 — 꼴마다 끝 표시가 다르게 */
const dims: SkpDimension[] = [
  { kind: 'linear', text: '', flags: 0, start: [0, 0, 0], end: [4, 0, 0], offset: [0, 2, 0], measureAxis: [1, 0, 0], normal: [0, 0, 1], arrow: 'closed' },
  { kind: 'radial', text: '', flags: 0, center: [0, 0, 0], arcPoint: [2, 0, 0], normal: [0, 0, 1], arrow: 'open' },
  { kind: 'diameter', text: '', flags: 0, center: [0, 0, 0], arcPoint: [0, 3, 0], normal: [0, 0, 1], arrow: 'slash' },
];

/** 주석을 품은 정의(50)를 배율 사슬 scales(바깥부터)로 놓은 장면 */
function scene(scales: number[]): SceneParts {
  const defs = new Map<number, SkpDefinition>([[50, { id: 50, name: '자', entities: ents({ texts, dimensions: dims }) }]]);
  let inner = 50;
  for (let k = scales.length - 1; k >= 1; k--) {
    const id = 60 + k;
    defs.set(id, { id, name: `겹${k}`, entities: ents({ instances: [{ definition: inner, matrix: at(scales[k]!), flags: 0 }] }) });
    inner = id;
  }
  const root = ents({ instances: [{ definition: inner, matrix: at(scales[0]!), flags: 0 }] });
  return buildSceneParts(model(root, defs), NO_MATS, 1, { outline: true });
}

const r = (x: number): number => Math.round(x * 1e6) / 1e6 + 0;

interface Mark {
  /** 자리 ÷ 배율, 방향·수직(그대로), 꼴, span ÷ 배율 */
  norm: string;
  /** 방향·수직 길이 */
  dirLen: number;
  perpLen: number;
  /** span(그대로) */
  span: number;
  kind: number;
}

/** 지시선·치수 묶음의 끝 표시(곱한 배율 s로 나눠 1배와 견줄 꼴) */
function marks(p: SceneParts, s: number): Record<'leaders' | 'dimensions', Mark[]> {
  const out = { leaders: [] as Mark[], dimensions: [] as Mark[] };
  for (const kind of ['leaders', 'dimensions'] as const)
    for (const id of p.annotationItems![kind]) {
      const mk = p.annotationMarks?.[id];
      if (!mk) continue;
      for (let i = 0, k = 0; i + 9 <= mk.geom.length; i += 9, k++) {
        const g = Array.from(mk.geom.subarray(i, i + 9));
        const pos = g.slice(0, 3).map((x) => r(x / s));
        const vec = g.slice(3, 9).map(r);
        out[kind].push({
          norm: [...pos, ...vec, mk.kind[k]!, r(mk.span[k]! / s)].join(','),
          dirLen: Math.hypot(g[3]!, g[4]!, g[5]!),
          perpLen: Math.hypot(g[6]!, g[7]!, g[8]!),
          span: mk.span[k]!,
          kind: mk.kind[k]!,
        });
      }
    }
  return out;
}

const norms = (m: Mark[]): string[] => m.map((x) => x.norm);

describe('435차: 배율이 1이 아닌 배치 안 주석의 화면 크기 표시(가드)', () => {
  const one = marks(scene([1]), 1);

  it('1배: 지시선 화살 1 · 치수 끝 표시 7(닫힌 화살 2·넘침 2·열린 화살 1·빗금 2), 방향·수직은 단위', () => {
    expect(one.leaders).toHaveLength(1);
    expect(one.dimensions).toHaveLength(7);
    for (const m of [...one.leaders, ...one.dimensions]) {
      expect(m.dirLen).toBeCloseTo(1, 12);
      expect(m.perpLen).toBeCloseTo(1, 12);
    }
  });

  it('배율 0.5·2: 자리 ÷ 배율·방향·수직·꼴·span ÷ 배율이 1배와 같다(표시 수도 같음)', () => {
    for (const s of [0.5, 2]) {
      const m = marks(scene([s]), s);
      expect(norms(m.leaders)).toEqual(norms(one.leaders));
      expect(norms(m.dimensions)).toEqual(norms(one.dimensions));
    }
  });

  it('span은 배율을 한 번만 따른다 — 선형 치수 닫힌 화살(길이 4)이 0.5배 2 · 2배 8(두 번이면 1·16, 안 따르면 4)', () => {
    const closed = (s: number): number[] => marks(scene([s]), s).dimensions.filter((m) => m.kind === 3).map((m) => m.span);
    expect(closed(1)).toEqual([4, 4]);
    expect(closed(0.5)).toEqual([2, 2]);
    expect(closed(2)).toEqual([8, 8]);
  });

  it('방향·수직은 배율이 묻지 않는다 — 2배에서도 길이 1', () => {
    const two = marks(scene([2]), 2);
    for (const m of [...two.leaders, ...two.dimensions]) {
      expect(m.dirLen).toBeCloseTo(1, 12);
      expect(m.perpLen).toBeCloseTo(1, 12);
    }
  });

  it('겹친 배치(0.5 안에 2 — 곱 1)는 1배와 같은 표시(겹마다 따로 곱하거나 한 겹만 곱하지 않음)', () => {
    const nested = marks(scene([0.5, 2]), 1);
    expect(norms(nested.leaders)).toEqual(norms(one.leaders));
    expect(norms(nested.dimensions)).toEqual(norms(one.dimensions));
    const twice = marks(scene([2, 2]), 4);
    expect(norms(twice.dimensions)).toEqual(norms(one.dimensions));
  });
});
