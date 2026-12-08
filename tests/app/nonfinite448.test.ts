/**
 * 448차: 해석기(2021+ model.dat)가 읽은 수 아닌 값이 그림으로 가는지 — 439·440·443차가 「해석기 몫은 보지 않음」으로 남긴 거리(README 남은 일 439차 줄 (1)).
 * 뿌리 묶음에 정사각형 면 둘을 두고 왼쪽 면만 깨뜨린다: (1) 꼭짓점 하나의 좌표를 NaN·±Infinity·나올 수 없는 큰 값(1e300)으로,
 * (2) 면 평면(법선 세 칸)을 NaN·±Infinity로. 장면 그물·선·점의 수 배열(좌표·법선 등 모두)에 유한하지 않은 칸이 없어야 하고,
 * 멀쩡한 오른쪽 면은 그대로 그려야 한다(대조). 정점 좌표는 387차 pointOk가 읽기에서 거른다.
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { skpToScene } from '../../src/index';
import { pointOk } from '../../src/model';
import { edge, entities, face, modelDat, skpFile, vertex } from '../build';

type Vec = [number, number, number];
type Plane = [number, number, number, number];

const UP: Plane = [0, 0, 1, 0];

/** 정사각형 하나(정점 base~base+3, 모서리 base+4~base+7, 면 base+8, 인치). corner를 주면 셋째 꼭짓점 좌표를 그것으로 */
function square(base: number, x0: number, plane: Plane, corner?: Vec) {
  const c: Vec = corner ?? [x0 + 10, 10, 0];
  return {
    vertices: [vertex(base, x0, 0, 0), vertex(base + 1, x0 + 10, 0, 0), vertex(base + 2, c[0], c[1], c[2]), vertex(base + 3, x0, 10, 0)],
    edges: [edge(base + 4, base, base + 1), edge(base + 5, base + 1, base + 2), edge(base + 6, base + 2, base + 3), edge(base + 7, base + 3, base)],
    faces: [face(base + 8, plane, [[base + 4, base + 5, base + 6, base + 7].map((x) => [x, false] as [number, boolean])])],
  };
}

/** 왼쪽 면(깨뜨릴 것, x 0~10)과 오른쪽 면(멀쩡함, x 20~30)을 뿌리에 둔 2021+ 꾸러미 */
function model(bad: { corner?: Vec; plane?: Plane } = {}): Uint8Array {
  const a = square(1, 0, bad.plane ?? UP, bad.corner);
  const b = square(101, 20, UP);
  const root = entities(undefined, { vertices: [...a.vertices, ...b.vertices], edges: [...a.edges, ...b.edges], faces: [...a.faces, ...b.faces] });
  return skpFile(modelDat({ layers: [[1, 'Layer0']], defaultLayer: 1, definitions: [], root }));
}

async function load(bytes: Uint8Array): Promise<Scene3d> {
  return await skpToScene(bytes);
}

/** 장면 그물·선·점의 모든 수 배열(좌표·법선·무늬 좌표 등)에서 유한하지 않은 칸 수 */
function nonFiniteCells(scene: Scene3d): number {
  let bad = 0;
  const walk = (o: object): void => {
    for (const v of Object.values(o))
      if (v instanceof Float32Array || v instanceof Float64Array) for (const x of v) if (!Number.isFinite(x)) bad++;
  };
  scene.meshes.forEach((m) => walk(m));
  scene.lines.forEach((l) => walk(l));
  (scene.points ?? []).forEach((p) => walk(p));
  return bad;
}

/** 그물 꼭짓점 수(면 둘이면 오른쪽 면 하나만 남아도 절반 이상) */
const meshVerts = (s: Scene3d): number => s.meshes.reduce((n, m) => n + m.positions.length / 3, 0);

describe('448차 해석기의 수 아닌 값: 정점 위치·면 평면이 그림으로 가지 않는다', () => {
  it('대조: 멀쩡한 모형은 비유한 칸 0이고 면을 그린다', async () => {
    const s = await load(model());
    expect(nonFiniteCells(s)).toBe(0);
    expect(meshVerts(s)).toBeGreaterThan(0);
  });

  it('꼭짓점 좌표 NaN·±Infinity·1e300 넷: 비유한 칸 0이고 멀쩡한 오른쪽 면은 남는다', async () => {
    const whole = meshVerts(await load(model()));
    const cells: Record<string, number> = {};
    const kept: Record<string, boolean> = {};
    for (const [name, corner] of [
      ['x NaN', [NaN, 10, 0]],
      ['y +Infinity', [10, Infinity, 0]],
      ['z -Infinity', [10, 10, -Infinity]],
      ['x 1e300', [1e300, 10, 0]],
    ] as [string, Vec][]) {
      const s = await load(model({ corner }));
      cells[name] = nonFiniteCells(s);
      kept[name] = meshVerts(s) * 2 >= whole;
    }
    expect(cells).toEqual({ 'x NaN': 0, 'y +Infinity': 0, 'z -Infinity': 0, 'x 1e300': 0 });
    expect(kept).toEqual({ 'x NaN': true, 'y +Infinity': true, 'z -Infinity': true, 'x 1e300': true });
  });

  it('면 평면 법선 NaN·±Infinity 넷: 비유한 칸 0이고 멀쩡한 오른쪽 면은 남는다', async () => {
    const whole = meshVerts(await load(model()));
    const cells: Record<string, number> = {};
    const kept: Record<string, boolean> = {};
    for (const [name, plane] of [
      ['nx NaN', [NaN, 0, 1, 0]],
      ['ny +Infinity', [0, Infinity, 1, 0]],
      ['nz -Infinity', [0, 0, -Infinity, 0]],
      ['셋 NaN', [NaN, NaN, NaN, 0]],
    ] as [string, Plane][]) {
      const s = await load(model({ plane }));
      cells[name] = nonFiniteCells(s);
      kept[name] = meshVerts(s) * 2 >= whole;
    }
    expect(cells).toEqual({ 'nx NaN': 0, 'ny +Infinity': 0, 'nz -Infinity': 0, '셋 NaN': 0 });
    expect(kept).toEqual({ 'nx NaN': true, 'ny +Infinity': true, 'nz -Infinity': true, '셋 NaN': true });
  });

  it('pointOk: NaN·±Infinity·1e300은 그릴 수 없는 정점, 멀쩡한 값은 받는다', () => {
    expect([pointOk(NaN, 0, 0), pointOk(0, Infinity, 0), pointOk(0, 0, -Infinity), pointOk(1e300, 0, 0), pointOk(10, 10, 0)]).toEqual([false, false, false, false, true]);
  });
});
