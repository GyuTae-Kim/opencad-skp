/**
 * 429차: 아주 작은 배율(1e-7)로 놓인 컴포넌트 안 주석 — 단위로 만들거나 길이를 가르는 절대 문턱이 배율에 걸리는지.
 *
 * (가드) 428차가 여인수(배율²)로 옮기는 치수 법선(xfNormal)을 상대 문턱으로 고쳤다. 나머지 unit 자리(지시선 화살 방향, 선형 치수 잰 축·치수선
 * 방향·띄움 쪽 수직, 반지름·지름 방향, 끝없는 보조선 방향)는 모두 세계 점의 차나 xfVector(배율¹)를 단위로 만들어, 1e-7 배율이면 길이 약 1e-7 ≫ 1e-12라
 * 걸리지 않는다 — 1배로 놓은 같은 컴포넌트와 끝 표시(자리 ÷ 배율·방향·수직·꼴·선 길이 ÷ 배율)와 선분 방향이 같다.
 *
 * (고침) 선형 치수 연장선 문턱(scene-annotations.ts linearLayout)이 세계 인치 절대 1e-9였다 — 띄움 0.001인치 치수를 1e-7 배율로 놓으면 세계 1e-10이라
 * 연장선 둘과 그 넘침 표시 둘이 말없이 빠졌다(1배면 그림). 이제 문턱을 치수 크기(|E − S|)의 1e-9배로 — 배율과 상관없이 같은 그림.
 */
import { describe, expect, it } from 'vitest';
import type { SkpMaterialInfo } from '../../src/materials';
import type { SkpDimension, SkpEntities, SkpGuide, SkpModel, SkpText } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';

const at = (s: number): Float64Array => Float64Array.from([s, 0, 0, 0, 0, s, 0, 0, 0, 0, s, 0, 0, 0, 0, 1]);

function ents(o: Partial<SkpEntities> = {}): SkpEntities {
  return { points: new Float64Array(), faces: facesFrom([]), edges: edgesFrom([]), instances: [], ...o };
}

function model(root: SkpEntities, o: Partial<SkpModel> = {}): SkpModel {
  return {
    materials: new Map(),
    layers: new Map([[1, 'Layer0']]),
    defaultLayer: 1,
    definitions: new Map(),
    root,
    counts: { vertices: 0, edges: 0, faces: 0, instances: 1 },
    warnings: [],
    ...o,
  };
}

const NO_MATS = new Map<string, SkpMaterialInfo>();
const s2 = Math.SQRT1_2;

const texts: SkpText[] = [{ flags: 0, text: '가', point: [1, 2, 0], leaderType: 'pushpin', leader: [3, 4, 0], arrow: 'closed' }];

/** 선형(띄움 offY — y 쪽) · 반지름 · 지름 치수 */
const dims = (offY: number): SkpDimension[] => [
  { kind: 'linear', text: '', flags: 0, start: [0, 0, 0], end: [4, 0, 0], offset: [0, offY, 0], measureAxis: [1, 0, 0], normal: [0, 0, 1], arrow: 'closed' },
  { kind: 'radial', text: '', flags: 0, center: [0, 0, 0], arcPoint: [2, 0, 0], normal: [0, 0, 1], arrow: 'open' },
  { kind: 'diameter', text: '', flags: 0, center: [0, 0, 0], arcPoint: [0, 3, 0], normal: [0, 0, 1], arrow: 'slash' },
];

const guides: SkpGuide[] = [
  { kind: 'line', flags: 0, point: [0, 0, 0], direction: [0, 1, 0] },
  { kind: 'line', flags: 0, point: [1, 1, 0], direction: [s2, s2, 0] },
];

const r = (x: number): number => Math.round(x * 1e4) / 1e4 + 0;

type Kind = 'leaders' | 'dimensions' | 'guides';

/** 배율 s로 놓은 컴포넌트 안 주석: 끝 표시(자리 ÷ s · 방향 · 수직 · 꼴 · 선 길이 ÷ s)와 선분 방향(단위) */
function annotations(s: number, offY = 2): Record<Kind, { marks: string[]; dirs: string[] }> {
  const root = ents({ instances: [{ definition: 50, matrix: at(s), flags: 0 }] });
  const d = ents({ texts, dimensions: dims(offY), guides });
  const p = buildSceneParts(model(root, { definitions: new Map([[50, { id: 50, name: '작은 자', entities: d }]]) }), NO_MATS, 1, { outline: true });
  const out = {} as Record<Kind, { marks: string[]; dirs: string[] }>;
  for (const kind of ['leaders', 'dimensions', 'guides'] as const) {
    const marks: string[] = [];
    const dirs: string[] = [];
    for (const id of p.annotationItems![kind]) {
      const mk = p.annotationMarks?.[id];
      if (mk)
        for (let i = 0, k = 0; i + 9 <= mk.geom.length; i += 9, k++) {
          const g = mk.geom;
          const pos = [g[i]!, g[i + 1]!, g[i + 2]!].map((x) => r(x / s));
          const vec = [3, 4, 5, 6, 7, 8].map((j) => r(g[i + j]!));
          marks.push([...pos, ...vec, mk.kind[k]!, r(mk.span[k]! / s)].join(','));
        }
      const line = p.lines.find((l) => l.id === id)!;
      const P = line.positions;
      for (let i = 0; i + 6 <= P.length; i += 6) {
        const v = [P[i + 3]! - P[i]!, P[i + 4]! - P[i + 1]!, P[i + 5]! - P[i + 2]!];
        const l = Math.hypot(v[0]!, v[1]!, v[2]!);
        dirs.push(l > 0 ? v.map((x) => r(x / l)).join(',') : '0');
      }
    }
    out[kind] = { marks, dirs };
  }
  return out;
}

/** 치수 끝 표시 가운데 연장선 넘침(꼴 5) 수 */
const overshoots = (a: { marks: string[] }): number => a.marks.filter((m) => m.split(',')[9] === '5').length;

describe('429차: 1e-7 배율 컴포넌트 안 주석 방향(가드)', () => {
  it('1배에서 지시선 화살 1·치수 끝 표시 7(화살 2·넘침 2·열린 화살 1·빗금 2)·보조선 2', () => {
    const one = annotations(1);
    expect(one.leaders.marks).toHaveLength(1);
    expect(one.dimensions.marks).toHaveLength(7);
    expect(overshoots(one.dimensions)).toBe(2);
    expect(one.guides.dirs).toHaveLength(2);
  });

  it('1e-7 배율은 1배와 같은 끝 표시·선분 방향(띄움 2인치)', () => {
    const one = annotations(1);
    const tiny = annotations(1e-7);
    expect(tiny.leaders).toEqual(one.leaders);
    expect(tiny.dimensions).toEqual(one.dimensions);
    expect(tiny.guides.dirs).toEqual(one.guides.dirs);
  });
});

describe('429차: 선형 치수 연장선 문턱 — 배율과 상관없이', () => {
  it('띄움 0.001인치를 1e-7 배율로 놓아도 1배와 같이 연장선 둘·넘침 표시 둘 — 전에는 둘 다 빠짐', () => {
    const one = annotations(1, 0.001);
    const tiny = annotations(1e-7, 0.001);
    expect(overshoots(one.dimensions)).toBe(2);
    expect(tiny.dimensions).toEqual(one.dimensions);
  });

  it('띄움이 치수 길이의 10억분의 1 아래(1e-12인치)면 두 배율 모두 연장선 없음', () => {
    const one = annotations(1, 1e-12);
    const tiny = annotations(1e-7, 1e-12);
    expect(overshoots(one.dimensions)).toBe(0);
    expect(tiny.dimensions).toEqual(one.dimensions);
  });
});
