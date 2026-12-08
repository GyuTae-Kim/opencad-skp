/**
 * 447차(446차 후보 F — 435차 다른 앱 후보에서도 나옴, 가드).
 * 435차는 같은 배율(0.5·2·겹침)만 견줬다. 축마다 배율이 다른 배치·거울(음수 배율) 배치에서는 치수 평면 법선을 배치 행렬로 그냥 옮기면
 * 평면 법선이 아니게 되어, 끝 표시 수직(perp — 치수 평면에서 치수선에 수직인 단위 벡터)이 치수 평면 밖으로 누울 수 있다.
 * 앱은 법선을 역전치로 옮기고(scene-annotations.ts xfNormal — 거울이면 부호를 바로잡음), 선형 치수는 띄움 벡터가 있으면 배치 뒤의
 * 치수선 방향·띄움으로 수직을 다시 세운다(scene.ts). 이 시험은 그 둘이 계속 지켜지는지 본다.
 * 치수는 기운 평면(모형 평면 벡터 u=(1,0,0)·v=(0,1,1), 법선 (0,−1,1)) 위에 둔다 — z=0 평면이면 축 배율로도 평면이 그대로라
 * 그냥 옮긴 법선도 통과해 가려내지 못한다. 견줄 값은 시험이 앱 셈과 따로 센다: N = unit(cross(M u, M v)), D = unit(M · 모형 치수 방향).
 * 배치 행렬은 모두 대칭(대각·대칭 비낌·두 축 바꿈)이라 행렬 칸 차례(열·행)와 상관없다.
 * 표시 목록 값은 Float32로 담길 수 있어 허용 오차는 1e-6(그냥 옮긴 법선이면 어긋남이 0.1 넘게 — 아래 첫 시험).
 */
import { describe, expect, it } from 'vitest';
import type { SkpMaterialInfo } from '../../src/materials';
import type { SkpDefinition, SkpDimension, SkpEntities, SkpModel, SkpText } from '../../src/model';
import { buildSceneParts, type SceneParts } from '../../src/scene';
import { edgesFrom, facesFrom } from '../../src/entities';

type V = [number, number, number];
type M3 = [V, V, V];

const mat4 = (a: M3): Float64Array =>
  Float64Array.from([a[0][0], a[1][0], a[2][0], 0, a[0][1], a[1][1], a[2][1], 0, a[0][2], a[1][2], a[2][2], 0, 0, 0, 0, 1]);
const diag = (x: number, y: number, z: number): M3 => [
  [x, 0, 0],
  [0, y, 0],
  [0, 0, z],
];
const mul = (a: M3, v: readonly number[]): V => [
  a[0][0] * v[0]! + a[0][1] * v[1]! + a[0][2] * v[2]!,
  a[1][0] * v[0]! + a[1][1] * v[1]! + a[1][2] * v[2]!,
  a[2][0] * v[0]! + a[2][1] * v[1]! + a[2][2] * v[2]!,
];
const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: readonly number[], b: readonly number[]): V => [
  a[1]! * b[2]! - a[2]! * b[1]!,
  a[2]! * b[0]! - a[0]! * b[2]!,
  a[0]! * b[1]! - a[1]! * b[0]!,
];
const len = (a: readonly number[]): number => Math.hypot(a[0]!, a[1]!, a[2]!);
const unit = (a: readonly number[]): V => {
  const l = len(a);
  return [a[0]! / l, a[1]! / l, a[2]! / l];
};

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

/** 기운 치수 평면: 모형 평면 벡터 U·W, 법선 NRM */
const U: V = [1, 0, 0];
const W: V = [0, 1, 1];
const NRM: V = [0, -1, 1];

/** 배치 행렬(모두 대칭) — 1배는 대조 */
const PLACEMENTS: [string, M3][] = [
  ['1배', diag(1, 1, 1)],
  ['(2, 0.5, 1)', diag(2, 0.5, 1)],
  ['(0.5, 3, 2)', diag(0.5, 3, 2)],
  ['거울 (-1, 1, 1)', diag(-1, 1, 1)],
  ['거울 (1, 1, -1)', diag(1, 1, -1)],
  ['거울·배율 (-2, 0.5, 3)', diag(-2, 0.5, 3)],
  [
    '대칭 비낌',
    [
      [2, 1, 0],
      [1, 1, 0],
      [0, 0, 0.5],
    ],
  ],
  [
    'y·z 바꿈 거울',
    [
      [1, 0, 0],
      [0, 0, 1],
      [0, 1, 0],
    ],
  ],
];

/** 기운 평면 위 치수 넷 — dir = 모형 치수선 방향. 띄움 0 벡터는 앱이 띄움 없음으로 읽어 법선 길(cross(법선, 방향))로 간다 */
const DIMS: { name: string; dim: SkpDimension; dir: V }[] = [
  {
    name: '선형 띄움 있음',
    dim: { kind: 'linear', text: '', flags: 0, start: [0, 0, 0], end: [4, 0, 0], offset: [0, 2, 2], measureAxis: [1, 0, 0], normal: NRM, arrow: 'closed' },
    dir: [1, 0, 0],
  },
  {
    name: '선형 띄움 없음',
    dim: { kind: 'linear', text: '', flags: 0, start: [0, 0, 0], end: [4, 0, 0], offset: [0, 0, 0], measureAxis: [1, 0, 0], normal: NRM, arrow: 'closed' },
    dir: [1, 0, 0],
  },
  { name: '반지름', dim: { kind: 'radial', text: '', flags: 0, center: [0, 0, 0], arcPoint: [0, 2, 2], normal: NRM, arrow: 'open' }, dir: [0, 1, 1] },
  { name: '지름', dim: { kind: 'diameter', text: '', flags: 0, center: [0, 0, 0], arcPoint: [3, 0, 0], normal: NRM, arrow: 'slash' }, dir: [1, 0, 0] },
];

/** 같은 평면 위 지시선(붙는 점 (1,0,0), 지시선 벡터 (0,2,2)) */
const LEADER: SkpText = { flags: 0, text: '가', point: [1, 0, 0], leaderType: 'pushpin', leader: [0, 2, 2], arrow: 'closed' };

function scene(m: M3, o: { dims?: SkpDimension[]; texts?: SkpText[] }): SceneParts {
  const defs = new Map<number, SkpDefinition>([[50, { id: 50, name: '자', entities: ents({ texts: o.texts ?? [], dimensions: o.dims ?? [] }) }]]);
  const root = ents({ instances: [{ definition: 50, matrix: mat4(m), flags: 0 }] });
  return buildSceneParts(model(root, defs), NO_MATS, 1, { outline: true });
}

interface Mark {
  p: V;
  dir: V;
  perp: V;
  kind: number;
}

function marksOf(p: SceneParts, group: 'leaders' | 'dimensions'): Mark[] {
  const out: Mark[] = [];
  for (const id of p.annotationItems![group]) {
    const mk = p.annotationMarks?.[id];
    if (!mk) continue;
    for (let i = 0, k = 0; i + 9 <= mk.geom.length; i += 9, k++) {
      const g = Array.from(mk.geom.subarray(i, i + 9));
      out.push({ p: [g[0]!, g[1]!, g[2]!], dir: [g[3]!, g[4]!, g[5]!], perp: [g[6]!, g[7]!, g[8]!], kind: mk.kind[k]! });
    }
  }
  return out;
}

const TOL = 1e-6;

/** 1배 표시 수(치수마다) */
const COUNT1 = new Map(DIMS.map(({ name, dim }) => [name, marksOf(scene(diag(1, 1, 1), { dims: [dim] }), 'dimensions').length]));

describe('447차: 축마다 배율이 다른·거울 배치 안 치수·지시선 끝 표시의 수직(가드)', () => {
  it('시험이 가려내는지: (2, 0.5, 1)에서 법선을 행렬로 그냥 옮기면 평면 법선이 아니다(어긋남 0.1 넘음) · 1배 표시 수', () => {
    const m = diag(2, 0.5, 1);
    expect(Math.abs(dot(unit(mul(m, NRM)), unit(mul(m, W))))).toBeGreaterThan(0.1);
    expect(COUNT1.get('선형 띄움 있음')).toBe(4);
    expect(COUNT1.get('반지름')).toBe(1);
    expect(COUNT1.get('지름')).toBe(2);
    expect(COUNT1.get('선형 띄움 없음')).toBeGreaterThanOrEqual(2);
  });

  it('치수 끝 표시: 배치마다 표시 수가 1배와 같고, 수직은 길이 1 · 치수 평면 위 · 치수선에 수직, 자리도 평면 위', () => {
    const bad: string[] = [];
    let seen = 0;
    for (const [pname, m] of PLACEMENTS) {
      const N = unit(cross(mul(m, U), mul(m, W)));
      for (const { name, dim, dir } of DIMS) {
        const D = unit(mul(m, dir));
        const ms = marksOf(scene(m, { dims: [dim] }), 'dimensions');
        if (ms.length !== COUNT1.get(name)) bad.push(`${pname} ${name}: 표시 ${ms.length}개(1배 ${COUNT1.get(name)})`);
        ms.forEach((mk, i) => {
          seen++;
          const tag = `${pname} ${name} #${i}`;
          if (Math.abs(len(mk.dir) - 1) > TOL) bad.push(`${tag} |dir| ${len(mk.dir)}`);
          if (Math.abs(len(mk.perp) - 1) > TOL) bad.push(`${tag} |perp| ${len(mk.perp)}`);
          if (Math.abs(dot(mk.perp, N)) > TOL) bad.push(`${tag} perp·N ${dot(mk.perp, N)}`);
          if (Math.abs(dot(mk.perp, D)) > TOL) bad.push(`${tag} perp·D ${dot(mk.perp, D)}`);
          if (Math.abs(dot(mk.p, N)) > TOL * (1 + len(mk.p))) bad.push(`${tag} 자리·N ${dot(mk.p, N)}`);
        });
      }
    }
    expect(bad).toEqual([]);
    expect(seen).toBe(PLACEMENTS.length * [...COUNT1.values()].reduce((a, b) => a + b, 0));
  });

  it('지시선 끝 화살: 배치마다 하나, 방향은 글 자리 → 붙는 점(배치 뒤), 수직은 길이 1 · 방향에 수직', () => {
    const bad: string[] = [];
    for (const [pname, m] of PLACEMENTS) {
      const d = unit(mul(m, LEADER.leader!.map((x) => -x)));
      const ms = marksOf(scene(m, { texts: [LEADER] }), 'leaders');
      if (ms.length !== 1) bad.push(`${pname}: 표시 ${ms.length}개`);
      for (const mk of ms) {
        if (Math.abs(dot(mk.dir, d) - 1) > TOL) bad.push(`${pname} dir·d ${dot(mk.dir, d)}`);
        if (Math.abs(len(mk.perp) - 1) > TOL) bad.push(`${pname} |perp| ${len(mk.perp)}`);
        if (Math.abs(dot(mk.perp, mk.dir)) > TOL) bad.push(`${pname} perp·dir ${dot(mk.perp, mk.dir)}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
