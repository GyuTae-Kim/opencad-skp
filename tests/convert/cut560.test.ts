/**
 * 560차: 단면으로 자른 모양 그대로 저장(src/convert/cut.ts).
 * (ㄱ) 자른 뒤의 부피·넓이를 손셈과 견주고, 닫힌 입체는 모든 변이 반대 방향으로 짝지어지는지(물 샐 틈 없음) 본다: 정육면체·구멍 난 판·기둥·속 빈 상자·거울·비튼 배율·겹친 그룹·안팎이 뒤집힌 입체
 * (ㄴ) 평면이 면 위를 정확히 지날 때(남는 쪽·버리는 쪽·계단), 아무것도 자르지 않을 때, 모두 자를 때
 * (ㄷ) 그룹 안 단면은 그 안쪽만, 여러 단면은 차례로, 열린 형상은 막지 않고 센다
 * (ㄹ) 재질·무늬 좌표·이어 칠한 법선·모서리 선(GLB)
 * (ㅁ) 쌓은 정육면체(부피를 칸 수로 앎)를 모서리·꼭짓점·면 대각선을 정확히 지나는 평면으로: 한 점에서만 닿는 자리·구멍과 한 줄에 놓인 점·두 단면이 한 모서리에서 만나는 자리
 * 모형은 두 파일 꼴(2021 이후·2020 이하 — tests/twowriters)로 메모리에서 만든다.
 */
import { describe, expect, it } from 'vitest';
import type { Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { MeshCut, MeshScope } from '../../src/app/protocol';
import { mmPerSceneUnit } from '../../src/app/units';
import { cutScene } from '../../src/convert/cut';
import { sceneToGlbFile } from '../../src/convert/glbjob';
import { sceneToMeshFile } from '../../src/convert/meshjob';
import { skpFileToScene, skpToScene } from '../../src/index';
import { mfcOf, vffOf, type EdgeProps, type Ents, type FaceSpec, type Model, type V } from '../twowriters';

const T = (x: number, y: number, z: number, L = [1, 0, 0, 0, 1, 0, 0, 0, 1]): number[] => [...L, x, y, z, 1];
type P2 = [number, number];
/** 기둥: 바깥 고리는 위에서 보아 반시계, 구멍은 시계. 면은 모두 바깥을 본다 */
function prism(loops: P2[][], h: number, more: Partial<FaceSpec> = {}, edge?: (a: number, b: number) => EdgeProps): Ents {
  const pts: V[] = [];
  const faces: FaceSpec[] = [];
  const low: number[][] = [];
  for (const l of loops) {
    const at = pts.length;
    l.forEach(([x, y]) => pts.push([x, y, 0]));
    l.forEach(([x, y]) => pts.push([x, y, h]));
    low.push(l.map((_, i) => at + i));
    l.forEach((_, i) => {
      const j = (i + 1) % l.length;
      faces.push({ loops: [[at + i, at + j, at + l.length + j, at + l.length + i]], ...more });
    });
  }
  faces.push({ loops: low.map((l) => [...l].reverse()), ...more }, { loops: low.map((l) => l.map((i) => i + l.length)), ...more });
  return { pts, faces, ...(edge ? { edge } : {}) };
}
const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const hole = (x0: number, y0: number, x1: number, y1: number): P2[] => rect(x0, y0, x1, y1).reverse();
const ring = (r: number, n: number): P2[] => Array.from({ length: n }, (_, i) => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n)] as P2);
const one = (ents: Ents, m = T(0, 0, 0)): Model => ({ defs: [{ name: '것', kind: 'group', ents }], root: { insts: [{ kind: 'group', def: 0, m, name: '것' }] } });

const sceneOf = (bytes: Uint8Array): Scene3d => skpToScene(bytes, { name: 'm.skp', outline: true, extras: true, smooth: true, placements: true });
const docOf = (bytes: Uint8Array): SkpDoc => createDoc('m.skp', bytes.length, { scene: skpToScene(bytes, { name: 'm.skp', outline: true, extras: true, smooth: true }), ms: 1 });
/** 인치로 적은 단면(normal·p > offset을 버림) */
const at = (scene: Scene3d, normal: V, inch: number, node = -1): MeshCut => ({ normal, offset: (inch * 25.4) / mmPerSceneUnit(scene.units), node });

interface Solid {
  volume: number;
  area: number;
  /** 짝지어지지 않은 변의 수(0 = 물 샐 틈 없음, 감는 차례까지) */
  gaps: number;
  tris: V[][];
  open: number;
}
/** 자른 STL의 부피(in³ — 바깥을 보면 +)·넓이(in²)·틈 */
function measure(scene: Scene3d, scope: MeshScope): Solid {
  const c = cutScene(scene, scope);
  const r = sceneToMeshFile(c.scene, 'm.skp', 'stl', undefined, undefined, c.scope);
  if (!r.triangles) return { volume: 0, area: 0, gaps: 0, tris: [], open: c.open };
  const dv = new DataView(r.data);
  const tris = Array.from({ length: dv.getUint32(80, true) }, (_, t) => [0, 1, 2].map((v) => [0, 1, 2].map((k) => dv.getFloat32(96 + 50 * t + 12 * v + 4 * k, true)) as V));
  const edges = new Map<string, number>();
  let volume = 0;
  let area = 0;
  for (const [a, b, c] of tris as [V, V, V][]) {
    const u = b.map((x, i) => x - a[i]!) as V, w = c.map((x, i) => x - a[i]!) as V;
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    area += Math.hypot(...n) / 2;
    volume += (a[0] * n[0]! + a[1] * n[1]! + a[2] * n[2]!) / 6;
    for (const [p, q] of [[a, b], [b, c], [c, a]] as const) {
      const [k, back] = [`${p}|${q}`, `${q}|${p}`];
      const left = edges.get(back) ?? 0;
      if (left > 0) edges.set(back, left - 1);
      else edges.set(k, (edges.get(k) ?? 0) + 1);
    }
  }
  return { volume: volume / 25.4 ** 3, area: area / 25.4 ** 2, gaps: [...edges.values()].reduce((s, n) => s + n, 0), tris, open: c.open };
}
/** 모형을 이 단면들로(노드 이름을 주면 그 그룹 안 단면) */
function cut(bytes: Uint8Array, ...list: [V, number, string?][]): Solid {
  const d = docOf(bytes);
  const scene = sceneOf(bytes);
  return measure(scene, { ...exportScope(d, { pictures: false, edges: false }), cuts: list.map(([n, o, name]) => at(scene, n, o, name === undefined ? -1 : d.tree!.names.indexOf(name))) });
}
const tidy = (s: Solid): number[] => [+s.volume.toFixed(2), +s.area.toFixed(2), s.gaps, s.open];
const UP: V = [0, 0, 1];

describe.each([['2021 이후', vffOf], ['2020 이하', mfcOf]] as const)('단면으로 자른 모양(%s): 부피·넓이가 손셈과 같고 막혀 있다', (_, of) => {
  it('정육면체 10×10×10: 높이 4에서 자르면 400 in³·360 in², 뒤집으면 600 in³·440 in²', () => {
    const b = of(one(prism([rect(0, 0, 10, 10)], 10)));
    expect(tidy(cut(b, [UP, 4]))).toEqual([400, 360, 0, 0]);
    expect(tidy(cut(b, [[0, 0, -1], -4]))).toEqual([600, 440, 0, 0]);
  });

  it('비스듬히(x + z ≤ 10) 자르면 반인 삼각기둥: 500 in³·300 + 100√2 in²', () => {
    const s = Math.SQRT1_2;
    expect(tidy(cut(of(one(prism([rect(0, 0, 10, 10)], 10))), [[s, 0, s], 10 * s]))).toEqual([500, 441.42, 0, 0]);
  });

  it('구멍 난 판 40×30×5(구멍 20×10): 구멍을 지나는 단면은 두 조각으로, 눕힌 단면은 구멍을 비우고 막는다', () => {
    const b = of(one(prism([rect(0, 0, 40, 30), hole(10, 10, 30, 20)], 5)));
    // x ≤ 20: (20·30 − 10·10)·5 = 2500. 위아래 500씩, 옆 30·5 + 20·5·2, 구멍 안쪽 10·5·3, 잘린 면 (30 − 10)·5
    expect(tidy(cut(b, [[1, 0, 0], 20]))).toEqual([2500, 1600, 0, 0]);
    // z ≤ 2: 1000·2, 위아래 1000씩 + 둘레 (140 + 60)·2
    expect(tidy(cut(b, [UP, 2]))).toEqual([2000, 2400, 0, 0]);
  });

  it('24각 기둥(반지름 10, 높이 20): 가운데를 지나 기울인 단면은 부피를 반으로 나눈다', () => {
    const b = of(one(prism([ring(10, 24)], 20)));
    const base = 0.5 * 24 * 100 * Math.sin(Math.PI / 12);
    const n: V = [Math.sin(0.4), 0, Math.cos(0.4)];
    const s = cut(b, [n, 10 * n[2]]);
    expect([s.volume / (base * 10), s.gaps, s.open]).toEqual([expect.closeTo(1, 5), 0, 0]);
    // 잘린 면의 넓이 = 밑면 ÷ cos 기울기: 뒤집은 쪽과 더하면 기둥 겉넓이에 잘린 면 둘
    const t = cut(b, [n.map((v) => -v) as V, -10 * n[2]]);
    const whole = 2 * base + 24 * 2 * 10 * Math.sin(Math.PI / 24) * 20;
    expect([s.volume + t.volume, s.area + t.area - whole, t.gaps]).toEqual([expect.closeTo(20 * base, 1), expect.closeTo((2 * base) / n[2], 1), 0]);
  });

  it('속 빈 상자(안쪽 껍질이 따로 든 한 입체): 잘린 면은 벽 두께만 막는다', () => {
    const outer = prism([rect(0, 0, 20, 20)], 20);
    const inner = prism([rect(0, 0, 10, 10)], 10);
    const k = outer.pts!.length;
    const ents: Ents = { pts: [...outer.pts!, ...inner.pts!.map((p) => p.map((v) => v + 5) as V)], faces: [...outer.faces!, ...inner.faces!.map((f) => ({ loops: f.loops.map((l) => l.map((i) => i + k).reverse()) }))] };
    // z ≤ 10: 20·20·10 − 10·10·5. 바깥 400 + 80·10, 안쪽 100 + 40·5, 고리 300
    expect(tidy(cut(of(one(ents)), [UP, 10]))).toEqual([3500, 1800, 0, 0]);
  });

  it('거울·배율·비튼 자리, 겹친 그룹: 놓인 모양으로 잘리고 바깥을 본다', () => {
    const cube = prism([rect(0, 0, 10, 10)], 10);
    expect(tidy(cut(of(one(cube, T(0, 0, 0, [-1, 0, 0, 0, 1, 0, 0, 0, 1]))), [UP, 4]))).toEqual([400, 360, 0, 0]);
    expect(tidy(cut(of(one(cube, T(0, 0, 0, [2, 0, 0, 0, 1, 0, 0, 0, 3]))), [UP, 15]))).toEqual([3000, 1300, 0, 0]);
    // 비틀림 x' = x + z: 단면이 z뿐이라 부피는 밑넓이 × 높이
    const skew = cut(of(one(cube, T(0, 0, 0, [1, 0, 1, 0, 1, 0, 0, 0, 1]))), [UP, 4]);
    expect([+skew.volume.toFixed(2), skew.gaps]).toEqual([400, 0]);
    const nested: Model = { defs: [{ name: '알', kind: 'component', ents: cube }, { name: '묶음', kind: 'group', ents: { ...cube, insts: [{ kind: 'component', def: 0, m: T(20, 0, 5), name: '안' }] } }], root: { insts: [{ kind: 'group', def: 1, m: T(0, 0, 0, [2, 0, 0, 0, 2, 0, 0, 0, 2]), name: '밖' }] } };
    // 두 배 묶음: 밖 20³은 z ≤ 15에서 6000, 안(20³, z 10~30)은 5만큼 2000
    expect(tidy(cut(of(nested), [UP, 15]))).toEqual([8000, 2 * 400 + 80 * 15 + 2 * 400 + 80 * 5, 0, 0]);
  });

  it('안팎이 뒤집힌 입체는 뒤집힌 채로 막힌다(원래 파일의 앞뒤를 바꾸지 않는다)', () => {
    const cube = prism([rect(0, 0, 10, 10)], 10);
    expect(tidy(cut(of(one({ ...cube, faces: cube.faces!.map((f) => ({ loops: f.loops.map((l) => [...l].reverse()) })) })), [UP, 4]))).toEqual([-400, 360, 0, 0]);
  });
});

describe('단면이 면 위를 지나거나 자르지 않을 때', () => {
  const cube = vffOf(one(prism([rect(0, 0, 10, 10)], 10)));
  it('윗면 위의 단면은 그대로 두고(삼각형까지), 밑면 위의 단면은 모두 버린다', () => {
    const top = cut(cube, [UP, 10]);
    expect([...tidy(top), top.tris.length]).toEqual([1000, 600, 0, 0, 12]);
    expect(cut(cube, [UP, 0]).tris).toEqual([]);
    expect(cut(cube, [[0, 0, -1], 0]).tris.length).toBe(12);
  });

  it('닿지 않는 단면은 자르지 않은 파일과 바이트까지 같고, 장면을 통째로 넘긴다', () => {
    const d = docOf(cube);
    const scene = sceneOf(cube);
    const scope = exportScope(d, { pictures: false, edges: false });
    const c = cutScene(scene, { ...scope, cuts: [at(scene, UP, 50)] });
    const [a, b] = [sceneToMeshFile(sceneOf(cube), 'm.skp', 'obj', undefined, undefined, scope), sceneToMeshFile(c.scene, 'm.skp', 'obj', undefined, undefined, c.scope)];
    expect(Buffer.from(b.data).equals(Buffer.from(a.data))).toBe(true);
    expect(c.scene.meshes[0]).toBe(scene.meshes[0]);
  });

  it('계단의 디딤면 위를 지나면 디딤면은 남고 위로 솟은 자리만 막는다. 아래쪽만 남길 때는 디딤면이 남지 않는다', () => {
    // 옆모습 L: 바닥 20, 왼쪽 반은 높이 10, 오른쪽 반은 높이 4. y로 5만큼
    const side: P2[] = [[0, 0], [20, 0], [20, 4], [10, 4], [10, 10], [0, 10]];
    const ents = prism([side], 5);
    // 옆모습의 y를 위(z)로 세운다: (x, y, z) → (x, −z, y)
    const b = vffOf(one({ ...ents, pts: ents.pts!.map(([x, y, z]) => [x, -z, y] as V) }));
    // z ≤ 4: 20·5·4, 겉넓이 2·100 + 50·4
    expect(tidy(cut(b, [UP, 4]))).toEqual([400, 400, 0, 0]);
    // z ≥ 4: 10·5·6, 겉넓이 2·50 + 30·6 (디딤면은 남은 입체의 것이 아니다)
    expect(tidy(cut(b, [[0, 0, -1], -4]))).toEqual([300, 280, 0, 0]);
  });

  it('꼭짓점과 모서리만 지나는 단면도 틈 없이 막는다(정육면체의 대각 단면)', () => {
    const s = Math.SQRT1_2;
    // y = x: 대각선 모서리 둘을 정확히 지난다
    expect(tidy(cut(cube, [[s, -s, 0], 0]))).toEqual([500, 441.42, 0, 0]);
    const t = 1 / Math.sqrt(3);
    // 세 꼭짓점을 지나 귀퉁이 하나를 떼어 낸다: 1000·5/6
    expect(tidy(cut(cube, [[t, t, t], 20 * t]))).toEqual([833.33, +(450 + (Math.sqrt(3) / 4) * 200).toFixed(2), 0, 0]);
  });
});

describe('여러 단면·그룹 안 단면·열린 형상', () => {
  const cube = prism([rect(0, 0, 10, 10)], 10);
  const two: Model = { defs: [{ name: '알', kind: 'group', ents: cube }, { name: '알2', kind: 'group', ents: cube }], root: { insts: [{ kind: 'group', def: 0, m: T(0, 0, 0), name: '왼' }, { kind: 'group', def: 1, m: T(20, 0, 0), name: '오' }] } };

  it('단면 둘은 앞 단면이 막은 면까지 이어 자른다: 6 × 10 × 4', () => {
    expect(tidy(cut(vffOf(one(cube)), [UP, 4], [[1, 0, 0], 6]))).toEqual([240, 248, 0, 0]);
    // 비스듬한 셋(서로 만나는 모서리가 생긴다): 원점 둘레 귀퉁이 x·y·z ≤ 5
    expect(tidy(cut(vffOf(one(cube)), [UP, 5], [[1, 0, 0], 5], [[0, 1, 0], 5]))).toEqual([125, 150, 0, 0]);
  });

  it('그룹 안 단면은 그 그룹만 자르고, 모형 단면은 모두 자른다', () => {
    const b = vffOf(two);
    expect(tidy(cut(b, [UP, 4, '왼']))).toEqual([1400, 960, 0, 0]);
    expect(tidy(cut(b, [UP, 4]))).toEqual([800, 720, 0, 0]);
    expect(tidy(cut(b, [UP, 4, '왼'], [[0, 1, 0], 5]))).toEqual([700, 2 * 50 + 30 * 4 + 2 * 50 + 30 * 10, 0, 0]);
  });

  it('열린 형상은 자르기만 하고 막지 않은 수를 센다. 닿지 않은 열린 형상은 세지 않는다', () => {
    const lid: Ents = { ...cube, faces: cube.faces!.slice(0, -1) };
    const m: Model = { ...two, defs: [{ name: '알', kind: 'group', ents: lid }, { name: '알2', kind: 'group', ents: cube }] };
    const s = cut(vffOf(m), [UP, 4]);
    // 왼쪽(뚜껑 없음): 바닥 100 + 옆 160, 오른쪽(닫힘): 360
    expect([+s.area.toFixed(2), s.open, s.gaps > 0]).toEqual([620, 1, true]);
    expect(cut(vffOf(m), [UP, 50]).open).toBe(0);
  });

  it('고른 것만·숨긴 면: 입체의 면이 모두 범위에 들지 않으면 막지 않는다', () => {
    const b = vffOf(one({ ...cube, faces: cube.faces!.map((f, i) => (i === 0 ? { ...f, hidden: true } : f)) }));
    const s = cut(b, [UP, 4]);
    expect([+s.area.toFixed(2), s.open]).toEqual([220, 1]);
    // 노드 하나만 고르면 그 입체는 온전하다
    const d = docOf(vffOf(two));
    const scene = sceneOf(vffOf(two));
    const scope = exportScope(d, { sel: { kind: 'node', index: d.tree!.names.indexOf('오') }, pictures: false, edges: false });
    expect(tidy(measure(scene, { ...scope, cuts: [at(scene, UP, 4)] }))).toEqual([400, 360, 0, 0]);
  });

  it('범위가 다른 파일의 것이면 자르지 않고 멈춘다', () => {
    const scene = sceneOf(vffOf(one(cube)));
    expect(() => cutScene(scene, { parts: [[0, null]], hidden: 0, meshes: 9, triangles: 9, cuts: [at(scene, UP, 4)] })).toThrow('파일이 연 뒤에 바뀌었습니다');
  });
});

describe('재질·무늬·법선·모서리 선', () => {
  const cube = prism([rect(0, 0, 10, 10)], 10);
  const jsonOf = (data: ArrayBuffer): { materials: { name?: string }[]; nodes: { name?: string; mesh?: number }[]; meshes: { primitives: { mode?: number; material: number }[] }[] } =>
    JSON.parse(new TextDecoder().decode(new Uint8Array(data, 20, new DataView(data).getUint32(12, true)))) as never;
  /** 자른 장면의 모서리 선분(인치) — 길이 합과 수 */
  const wires = (scene: Scene3d, scope: MeshScope): { n: number; length: number } => {
    let [n, length] = [0, 0];
    const k = mmPerSceneUnit(scene.units) / 25.4;
    for (const [item, list] of scope.parts) {
      const P = scene.lines[item - scene.meshes.length]?.positions;
      if (!P) continue;
      for (const r of list ?? [{ start: 0, count: P.length / 6 }])
        for (let i = r.start; i < r.start + r.count; i++, n++) length += k * Math.hypot(P[6 * i]! - P[6 * i + 3]!, P[6 * i + 1]! - P[6 * i + 4]!, P[6 * i + 2]! - P[6 * i + 5]!);
    }
    return { n, length };
  };

  it('면마다 재질이 달라 그물이 나뉜 입체도 한 번에 막고, 막은 면은 입체의 첫 재질 색으로 「잘린 면」 재질이 된다. 노드는 그대로다', async () => {
    const m: Model = { ...one({ ...cube, faces: cube.faces!.map((f, i) => ({ ...f, mat: i % 2 })) }), materials: [{ name: '나무', rgb: [150, 100, 50] }, { name: '칠', rgb: [20, 100, 50] }] };
    const d = docOf(vffOf(m));
    const scene = sceneOf(vffOf(m));
    const scope: MeshScope = { ...exportScope(d, { pictures: true, edges: false }), cuts: [at(scene, UP, 4)] };
    expect(tidy(measure(scene, scope))).toEqual([400, 360, 0, 0]);
    const c = cutScene(scene, scope, 'Section cut');
    const cap = c.scene.meshes[scene.meshes.length]!;
    // 테두리 점 여덟(귀퉁이 넷과, 옆면의 삼각형 대각선을 지난 넷)을 모두 쓴다
    expect([c.scene.meshes.length - scene.meshes.length, cap.indices!.length / 3]).toEqual([1, 6]);
    expect(scene.meshes.some((x) => String(x.color) === String(cap.color))).toBe(true);
    const r = await sceneToGlbFile(c.scene, 'm.skp', undefined, ['기본 재질', '재질 {0}', undefined, 'Section cut'], c.scope);
    const json = jsonOf(r.data);
    expect(json.materials.map((x) => x.name).sort()).toEqual(['Section cut', '나무', '칠']);
    expect(json.nodes.filter((n) => n.mesh !== undefined).map((n) => n.name)).toEqual(['것']);
  });

  it('무늬 좌표와 이어 칠한 법선은 자른 자리에서 그 사이 값이다(옆면을 이어 칠한 24각 기둥)', async () => {
    const pole = prism([ring(10, 24)], 10, { mat: 0 }, (a, b) => (Math.abs(a - b) === 24 ? { soft: true, smooth: true } : {}));
    const b = vffOf({ materials: [{ name: '벽돌', rgb: [1, 2, 3], texture: { file: 'a.png', width: 20, height: 10, avg: [1, 2, 3] } }], ...one(pole) });
    const { scene } = await skpFileToScene(new Blob([b as BlobPart]), { name: 'm.skp', outline: true, extras: true, smooth: true, placements: true });
    const c = cutScene(scene, { ...exportScope(docOf(b), { pictures: true, edges: false }), cuts: [at(scene, UP, 4)] });
    const i = scene.meshes.findIndex((m) => m.normals);
    const [was, now] = [scene.meshes[i]!, c.scene.meshes[i]!];
    const k = mmPerSceneUnit(scene.units) / 25.4;
    const p = (m: typeof was, v: number): V => [0, 1, 2].map((x) => k * m.positions[3 * v + x]!) as V;
    const n = now.positions.length / 3;
    expect([now.uvs!.length / 2, now.normals!.length / 3]).toEqual([n, n]);
    let seen = 0;
    for (let v = 0; v < n; v++) {
      const [x, y, z] = p(now, v);
      const N = [0, 1, 2].map((j) => now.normals![3 * v + j]!);
      expect(Math.hypot(...N)).toBeCloseTo(1, 5);
      if (Math.abs(z - 4) > 1e-4) continue;
      seen++;
      // 옆면의 법선은 축에서 바깥(두 꼭짓점 법선 사이를 곧게 나눈 뒤 길이를 맞춘 값)
      expect(Math.abs((N[0]! * x + N[1]! * y) / Math.hypot(x, y) - 1)).toBeLessThan(1e-3);
      // 무늬는 세로 10인치에 한 장: v는 높이를 따라 곧게 간다
      const foot = Array.from({ length: was.positions.length / 3 }, (_, j) => j).filter((j) => p(was, j)[2] < 1e-4 && Math.abs(was.normals![3 * j + 2]!) < 1e-3);
      expect(foot.some((j) => Math.abs(Math.abs(now.uvs![2 * v + 1]! - was.uvs![2 * j + 1]!) - 0.4) < 1e-4)).toBe(true);
    }
    expect(seen).toBeGreaterThanOrEqual(48);
  });

  it.each([['2021 이후', vffOf], ['2020 이하', mfcOf]] as const)('%s: 모서리 선도 잘리고 잘린 자리의 테두리가 더해진다. 평면 위의 모서리는 남는 입체의 것만, 겹쳐 적지 않는다', (_, of) => {
    const b = of(one(cube));
    const d = docOf(b);
    const scene = sceneOf(b);
    const scope = exportScope(d, { pictures: true, edges: true });
    const run = (n: V, o: number): { n: number; length: number } => {
      const c = cutScene(scene, { ...scope, cuts: [at(scene, n, o)] });
      const w = wires(c.scene, c.scope);
      return { n: w.n, length: +w.length.toFixed(3) };
    };
    // 바닥 넷 + 옆 넷(4씩) + 테두리(삼각형으로 나뉜 옆면마다 둘로 끊길 수 있어 길이로 본다)
    expect(run(UP, 4).length).toBe(40 + 16 + 40);
    expect(run([0, 0, -1], -4).length).toBe(40 + 24 + 40);
    expect([run(UP, 10), run(UP, 0)]).toEqual([{ n: 12, length: 120 }, { n: 0, length: 0 }]);
    expect(run([0, 0, -1], 0)).toEqual({ n: 12, length: 120 });
  });

  it('늘 카메라를 보는 것의 모서리(그물에 실림)도 잘린다', () => {
    const b = vffOf({ defs: [{ name: '사람', kind: 'component', behavior: { faceCamera: true }, ents: { pts: [[0, 0, 0], [0, 0, 30]], loose: [[0, 1]] } }], root: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0), name: '사람' }] } });
    const scene = sceneOf(b);
    const before = scene.meshes.map((m) => m.edges);
    const c = cutScene(scene, { ...exportScope(docOf(b), { pictures: true, edges: true }), cuts: [at(scene, UP, 12)] });
    const E = c.scene.meshes.find((m) => m.edges?.length)!.edges!;
    expect((Math.hypot(E[0]! - E[3]!, E[1]! - E[4]!, E[2]! - E[5]!) * mmPerSceneUnit(scene.units)) / 25.4).toBeCloseTo(12, 4);
    // 준 장면은 바꾸지 않는다
    expect(scene.meshes.map((m) => m.edges)).toEqual(before);
    expect(scene.meshes.every((m, i) => m.edges === before[i])).toBe(true);
  });
});

describe('쌓은 정육면체를 격자를 지나는 평면으로 자르기', () => {
  const N = 4;
  type Cells = boolean[];
  const has = (c: Cells, x: number, y: number, z: number): boolean => x >= 0 && y >= 0 && z >= 0 && x < N && y < N && z < N && c[x + N * (y + N * z)]!;
  /** 씨앗 하나 → 칸들. 한 모서리·한 꼭짓점에서만 닿는 자리는 채운다(SketchUp 입체는 모서리마다 면이 꼭 둘) */
  function cellsOf(seed: number): Cells {
    let s = seed;
    const c = Array.from({ length: N ** 3 }, () => ((s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff) >>> 8) % 100 < 62);
    const pieces = (v: boolean[], want: boolean): number => {
      const seen = new Set<number>();
      let n = 0;
      for (let i = 0; i < 8; i++) {
        if (v[i] !== want || seen.has(i)) continue;
        n++;
        for (const st = [i]; st.length; ) {
          const j = st.pop()!;
          if (seen.has(j)) continue;
          seen.add(j);
          for (const b of [1, 2, 4]) if (v[j ^ b] === want) st.push(j ^ b);
        }
      }
      return n;
    };
    for (let again = true; again; ) {
      again = false;
      for (let k = 0; k < (N + 1) ** 3; k++) {
        const at8 = Array.from({ length: 8 }, (_, i) => [(k % (N + 1)) - (i & 1), (Math.floor(k / (N + 1)) % (N + 1)) - ((i >> 1) & 1), Math.floor(k / (N + 1) ** 2) - (i >> 2)] as V);
        const v = at8.map((q) => has(c, ...q));
        if (pieces(v, true) < 2 && pieces(v, false) < 2) continue;
        const q = at8.find((p, i) => !v[i] && p.every((x) => x >= 0 && x < N));
        if (q) again = c[q[0] + N * (q[1] + N * q[2])] = true;
      }
    }
    return c;
  }
  /** 겉면 그물(칸 하나 = 10인치) */
  function sceneOfCells(c: Cells): Scene3d {
    const positions: number[] = [];
    const indices: number[] = [];
    for (let k = 0; k < N ** 3; k++) {
      const cell = [k % N, Math.floor(k / N) % N, Math.floor(k / N / N)] as V;
      if (!c[k]) continue;
      for (let f = 0; f < 6; f++) {
        const [ax, up] = [f >> 1, f & 1];
        const next = [...cell] as V;
        next[ax]! += up ? 1 : -1;
        if (has(c, ...next)) continue;
        const o = positions.length / 3;
        for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
          const p = [...cell] as V;
          p[ax]! += up;
          p[(ax + 1) % 3]! += i!;
          p[(ax + 2) % 3]! += j!;
          positions.push(...p.map((x) => 10 * x));
        }
        // 대각선은 칸마다 번갈아
        const t = (k + f) % 2 ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0];
        for (const i of up ? t : [...t].reverse()) indices.push(o + i);
      }
    }
    const mesh: Mesh3d = { id: 'm', name: '것', positions: Float32Array.from(positions), indices: Uint32Array.from(indices), color: [1, 1, 1, 1], capGroup: 'g' };
    return { name: 'm', units: 'inch', meshes: [mesh], lines: [] } as unknown as Scene3d;
  }
  /** n·p ≤ d인 부피(칸³): 정육면체마다 모서리로 잘린 삼각뿔을 넣고 뺀다 */
  const below = (c: Cells, n: V, d: number): number => {
    const w = n.filter((x) => x).map(Math.abs);
    const top = [1, 1, 2, 6][w.length]! * w.reduce((a, b) => a * b, 1);
    let sum = 0;
    c.forEach((on, k) => {
      if (!on) return;
      const cell = [k % N, Math.floor(k / N) % N, Math.floor(k / N / N)];
      const h = d - n.reduce((s, x, i) => s + x * cell[i]! + Math.min(0, x), 0);
      for (let m = 0; m < 1 << w.length; m++) {
        const x = w.reduce((s, v, i) => (m & (1 << i) ? s - v : s), h);
        const odd = w.reduce((s, _, i) => (m & (1 << i) ? -s : s), 1);
        sum += (odd * Math.max(0, x) ** w.length) / top;
      }
    });
    return sum;
  };
  const cutCells = (scene: Scene3d, planes: readonly (readonly [V, number])[]): Solid =>
    measure(scene, { parts: [[0, null]], hidden: 0, meshes: 1, triangles: scene.meshes[0]!.indices!.length / 3, cuts: planes.map(([n, d]) => ({ normal: n, offset: 10 * d, node: -1 })) });
  const flip = ([n, d]: readonly [V, number]): [V, number] => [n.map((x) => -x) as V, -d];
  const PLANES: readonly (readonly [V, number])[] = [[[1, 1, 1], 6], [[1, 1, 0], 4], [[0, 0, 1], 2], [[1, 0, -1], 0], [[1, -1, 2], 5], [[0, 2, 1], 6.5]];

  it('한 단면: 부피가 셈과 같고 어디도 새지 않는다', () => {
    const bad: string[] = [];
    for (let seed = 1; seed <= 40; seed++) {
      const c = cellsOf(seed * 7919);
      const scene = sceneOfCells(c);
      for (const p of PLANES) {
        const s = cutCells(scene, [p]);
        if (Math.abs(s.volume - 1000 * below(c, ...p)) > 0.5 || s.gaps || s.open) bad.push(`${seed} ${p} ${s.volume} ${1000 * below(c, ...p)} ${s.gaps}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('두 단면이 모서리에서 만나도 네 조각의 부피 합이 온전한 모양과 같고, 조각마다 짝 없는 변이 없다(562차 — 전에는 폭 0의 이음매)', () => {
    const bad: string[] = [];
    let seams = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const c = cellsOf(seed * 7919);
      const scene = sceneOfCells(c);
      for (const [a, b] of [[PLANES[3]!, PLANES[2]!], [PLANES[4]!, PLANES[3]!], [PLANES[1]!, [UP, 1]]] as const) {
        const four = [[a, b], [flip(a), b], [a, flip(b)], [flip(a), flip(b)]].map((l) => cutCells(scene, l as [V, number][]));
        const sum = four.reduce((v, x) => v + x.volume, 0);
        seams += four.filter((x) => x.gaps && !x.open).length;
        if (four.some((x) => x.open)) bad.push(`${seed} ${a} | ${b}: 막지 못함`);
        if (Math.abs(sum - 1000 * c.filter((x) => x).length) > 0.5) bad.push(`${seed} ${a} | ${b}: ${sum}`);
      }
    }
    expect(bad).toEqual([]);
    expect(seams).toBe(0);
  });
});
