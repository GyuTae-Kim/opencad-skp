/**
 * 558차: SKP → GLB(src/convert/glb.ts · glbjob.ts). 만든 GLB를 이 파일의 작은 읽개로 다시 풀어(머리·덩이·bufferView 맞춤·accessor min/max·노드 행렬) 손셈과 견준다.
 * - 규격(Khronos glTF 2.0): 길이 m·Y가 위, 덩이 4바이트 맞춤, 행렬식이 음수인 노드는 시계 방향이 앞, 무늬 좌표 (0, 0) = 그림 왼쪽 위, baseColorFactor는 선형
 * - 한 정의는 그물 하나에 자리만 여러 번(옮김·돌림·거울·배율·끝 칸 배율·겹친 그룹), 자리마다 부피 = |행렬식| × 정의 부피(거울에서도 양수 — 면이 바깥을 본다)
 * - 같은 장면의 STL(mm·Z가 위)과 삼각형이 하나씩 맞는다(감는 방향까지)
 * - 재질 색·불투명도·앞뒤가 다른 면·무늬·원근 무늬·이어 칠한 면의 법선, 숨긴 것과 끈 태그는 빠지고 모형에 놓은 그림은 들어간다
 * - STL·OBJ 바이트는 557차와 같다(해시)
 * 모형은 두 파일 꼴(2021 이후·2020 이하 — tests/twowriters)로 메모리에서 만든다.
 */
import { createHash } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { sampleSkpBytes } from '../../src/app/sample';
import { plainText } from '../../src/app/filetext';
import { sceneToGlbFile } from '../../src/convert/glbjob';
import { sceneToMeshFile } from '../../src/convert/meshjob';
import { skpFileToScene } from '../../src/index';
import { createDoc, type Selection, type SkpDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import type { MeshScope } from '../../src/app/protocol';
import type { SkpMaterialStat } from '../../src/scene';
import { pngRgb } from '../build';
import { IMAGE, mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';

const INCH = 0.0254;

// ───────────────────────── GLB 읽개 ─────────────────────────

interface Material {
  name?: string;
  pbrMetallicRoughness: { baseColorFactor?: number[]; baseColorTexture?: { index: number }; metallicRoughnessTexture?: { index: number }; metallicFactor?: number; roughnessFactor?: number };
  normalTexture?: { index: number; scale?: number };
  occlusionTexture?: { index: number; strength?: number };
  alphaMode?: string;
  doubleSided?: boolean;
}
interface Json {
  asset: { version: string };
  scene: number;
  scenes: { nodes?: number[] }[];
  nodes: { name?: string; mesh?: number; children?: number[]; matrix?: number[]; translation?: number[] }[];
  meshes: { name?: string; primitives: { attributes: Record<string, number>; indices: number; material: number; mode?: number }[] }[];
  materials: Material[];
  accessors: { bufferView: number; componentType: number; count: number; type: string; min?: number[]; max?: number[] }[];
  bufferViews: { byteOffset: number; byteLength: number; target?: number }[];
  buffers: { byteLength: number }[];
  textures?: { source: number }[];
  images?: { mimeType: string; bufferView: number }[];
}
interface Tri {
  /** 세계 좌표(m, Y가 위). 앞에서 보아 반시계 */
  p: V[];
  n?: V[];
  uv?: [number, number][];
  mat: Material;
  node: string;
}
/** 모서리 선분(세계 좌표 m, Y가 위) */
interface Seg {
  p: [V, V];
  mat: Material;
  node: string;
}
interface Glb {
  json: Json;
  tris: Tri[];
  segs: Seg[];
  image(material: Material, texture?: { index: number }): { mime: string; data: Uint8Array };
}

const mul = (a: readonly number[], b: readonly number[]): number[] => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[4 * k + (i % 4)]! * b[4 * (i >> 2) + k]!, 0));
const UNIT = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const det3 = (m: readonly number[]): number => m[0]! * (m[5]! * m[10]! - m[9]! * m[6]!) - m[4]! * (m[1]! * m[10]! - m[9]! * m[2]!) + m[8]! * (m[1]! * m[6]! - m[5]! * m[2]!);
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const area = (t: { p: V[] }): number => Math.hypot(...cross(sub(t.p[1]!, t.p[0]!), sub(t.p[2]!, t.p[0]!))) / 2;
const volume = (ts: readonly { p: V[] }[]): number => ts.reduce((s, t) => s + dot(t.p[0]!, cross(t.p[1]!, t.p[2]!)) / 6, 0);

/** GLB를 규격대로 푼다. 규격에 어긋난 곳이 있으면 던진다(expect) */
function readGlb(data: ArrayBuffer): Glb {
  const dv = new DataView(data);
  expect([dv.getUint32(0, true), dv.getUint32(4, true), dv.getUint32(8, true)]).toEqual([0x46546c67, 2, data.byteLength]);
  const jl = dv.getUint32(12, true);
  expect([jl % 4, dv.getUint32(16, true)]).toEqual([0, 0x4e4f534a]);
  const bl = dv.getUint32(20 + jl, true);
  expect([bl % 4, dv.getUint32(24 + jl, true), 28 + jl + bl]).toEqual([0, 0x004e4942, data.byteLength]);
  const json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(data, 20, jl))) as Json;
  expect([json.asset.version, json.scene, json.scenes.length, json.buffers.length, json.buffers[0]!.byteLength]).toEqual(['2.0', 0, 1, 1, bl]);
  const base = 28 + jl;
  let end = 0;
  for (const v of json.bufferViews) {
    expect([v.byteOffset % 4, v.byteOffset >= end, v.byteLength > 0, v.byteOffset + v.byteLength <= bl]).toEqual([0, true, true, true]);
    end = v.byteOffset + v.byteLength;
  }
  const accessor = (i: number): { a: Json['accessors'][number]; v: number[]; n: number } => {
    const a = json.accessors[i]!;
    const view = json.bufferViews[a.bufferView]!;
    const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type]!;
    const [size, get] = ({ 5126: [4, 'getFloat32'], 5125: [4, 'getUint32'], 5123: [2, 'getUint16'] } as const)[a.componentType as 5126 | 5125 | 5123];
    expect([a.count > 0, view.byteLength]).toEqual([true, a.count * n * size]);
    return { a, n, v: Array.from({ length: a.count * n }, (_, k) => dv[get](base + view.byteOffset + k * size, true)) };
  };
  const tris: Tri[] = [];
  const segs: Seg[] = [];
  const seen = new Set<number>();
  const walk = (i: number, up: readonly number[]): void => {
    // 나무: 노드는 한 번만 쓰인다
    expect(seen.has(i)).toBe(false);
    seen.add(i);
    const node = json.nodes[i]!;
    expect(node.matrix && node.translation).toBeFalsy();
    if (node.children) expect(node.children.length).toBeGreaterThan(0);
    const m = mul(up, node.matrix ?? (node.translation ? [...UNIT.slice(0, 12), ...node.translation, 1] : UNIT));
    if (node.matrix) {
      // 옮김·돌림·배율로 나눌 수 있어야 한다(전단 없음)
      const c = [0, 4, 8].map((k) => node.matrix!.slice(k, k + 3) as V);
      for (const [a, b] of [[0, 1], [0, 2], [1, 2]] as const) expect(Math.abs(dot(c[a]!, c[b]!))).toBeLessThan(1e-5 * Math.hypot(...c[a]!) * Math.hypot(...c[b]!));
      expect([node.matrix.length, node.matrix[3], node.matrix[7], node.matrix[11], node.matrix[15]]).toEqual([16, 0, 0, 0, 1]);
    }
    const at = (v: readonly number[], k: number): V => [0, 1, 2].map((r) => m[r]! * v[3 * k]! + m[4 + r]! * v[3 * k + 1]! + m[8 + r]! * v[3 * k + 2]! + m[12 + r]!) as V;
    const d = det3(m);
    for (const p of node.mesh === undefined ? [] : json.meshes[node.mesh]!.primitives) {
      const pos = accessor(p.attributes.POSITION!);
      for (const k of [0, 1, 2]) {
        const col = pos.v.filter((_, j) => j % 3 === k);
        expect([pos.a.min![k], pos.a.max![k]]).toEqual([Math.min(...col) + 0, Math.max(...col) + 0]);
      }
      const mat = json.materials[p.material]!;
      if (p.mode === 1) {
        // LINES: 꼭짓점 수는 둘의 배수, 법선·색인·무늬 좌표 없음(빛을 받지 않음)
        expect([pos.a.count % 2, Object.keys(p.attributes), p.indices]).toEqual([0, ['POSITION'], undefined]);
        for (let k = 0; k < pos.a.count; k += 2) segs.push({ p: [at(pos.v, k), at(pos.v, k + 1)], mat, node: node.name ?? '' });
        continue;
      }
      expect(p.mode).toBeUndefined();
      const nrm = p.attributes.NORMAL === undefined ? null : accessor(p.attributes.NORMAL);
      const uv = p.attributes.TEXCOORD_0 === undefined ? null : accessor(p.attributes.TEXCOORD_0);
      for (const o of [nrm, uv]) if (o) expect(o.a.count).toBe(pos.a.count);
      const idx = accessor(p.indices);
      expect([idx.a.count % 3, Math.max(...idx.v) < pos.a.count, idx.v.includes(idx.a.componentType === 5123 ? 0xffff : 0xffffffff)]).toEqual([0, true, false]);
      expect(!!uv).toBe(!!(mat.pbrMetallicRoughness.baseColorTexture ?? mat.pbrMetallicRoughness.metallicRoughnessTexture ?? mat.normalTexture ?? mat.occlusionTexture));
      for (let t = 0; t < idx.v.length; t += 3) {
        // 행렬식이 음수면 시계 방향이 앞이다 — 뒤집어 늘 반시계로 적는다
        const c = d < 0 ? [idx.v[t]!, idx.v[t + 2]!, idx.v[t + 1]!] : idx.v.slice(t, t + 3);
        const tri: Tri = { p: c.map((k) => at(pos.v, k)), mat, node: node.name ?? '' };
        if (uv) tri.uv = c.map((k) => [uv.v[2 * k]!, uv.v[2 * k + 1]!]);
        if (nrm)
          tri.n = c.map((k) => {
            // 법선은 역전치(= 여인수 행렬 / 행렬식)로
            const [a, b, e] = [m.slice(0, 3) as V, m.slice(4, 7) as V, m.slice(8, 11) as V];
            const co = [cross(b, e), cross(e, a), cross(a, b)];
            const v = [0, 1, 2].map((r) => (co[0]![r]! * nrm.v[3 * k]! + co[1]![r]! * nrm.v[3 * k + 1]! + co[2]![r]! * nrm.v[3 * k + 2]!) / d) as V;
            expect(Math.hypot(nrm.v[3 * k]!, nrm.v[3 * k + 1]!, nrm.v[3 * k + 2]!)).toBeCloseTo(1, 5);
            const l = Math.hypot(...v);
            return v.map((x) => x / l) as V;
          });
        tris.push(tri);
      }
    }
    for (const c of node.children ?? []) walk(c, m);
  };
  for (const n of json.scenes[0]!.nodes ?? []) walk(n, UNIT);
  expect(seen.size).toBe(json.nodes.length);
  return {
    json,
    tris,
    segs,
    image(material, texture = material.pbrMetallicRoughness.baseColorTexture) {
      const im = json.images![json.textures![texture!.index]!.source]!;
      const v = json.bufferViews[im.bufferView]!;
      return { mime: im.mimeType, data: new Uint8Array(data, base + v.byteOffset, v.byteLength) };
    },
  };
}

// ───────────────────────── 모형 ─────────────────────────

/** 정의 하나: 직각 네면체(직각 변 10·20·30인치). 부피 1000 in³, 면은 모두 바깥을 본다 */
const wedge = (mat?: number, extra: Partial<Ents> = {}): Ents => ({
  pts: [[0, 0, 0], [10, 0, 0], [0, 20, 0], [0, 0, 30]],
  faces: [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]].map((l) => ({ loops: [l], ...(mat === undefined ? {} : { mat }) })),
  ...extra,
});
const quad = (w: number, h: number, more: object = {}, z = 0): Ents => ({ pts: [[0, 0, z], [w, 0, z], [w, h, z], [0, h, z]], faces: [{ loops: [[0, 1, 2, 3]], ...more }] });
/** 파일의 배치 행렬 13칸: 3×3을 행부터, 옮김, 끝 칸 w */
const T = (x: number, y: number, z: number, L = [1, 0, 0, 0, 1, 0, 0, 0, 1], w = 1): number[] => [...L, x, y, z, w];
const FORMATS = [['2021 이후', vffOf], ['2020 이하', mfcOf]] as const;

async function sceneOf(bytes: Uint8Array, name = 'm.skp'): Promise<Scene3d> {
  return (await skpFileToScene(new Blob([bytes as BlobPart]), { name, outline: true, extras: true, smooth: true, placements: true })).scene;
}
async function glbOf(bytes: Uint8Array, name = 'm.skp', names?: readonly [string, string]) {
  const scene = await sceneOf(bytes, name);
  const r = await sceneToGlbFile(scene, name, undefined, names);
  expect([r.unsupported, r.empty, r.triangles > 0]).toEqual([undefined, undefined, true]);
  return { scene, r, ...readGlb(r.data) };
}
/** 인치(Z가 위) → GLB 좌표(m, Y가 위) */
const g = (x: number, y: number, z: number): V => [x * INCH, z * INCH, -y * INCH];
const near = (a: readonly number[], b: readonly number[], tol = 1e-6): boolean => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) <= tol);
const nodeOf = (json: Json, name: string): Json['nodes'][number] => json.nodes.find((n) => n.name === name)!;

/** STL의 삼각형(mm, Z가 위) */
function stlTris(data: ArrayBuffer): { p: V[] }[] {
  const dv = new DataView(data);
  return Array.from({ length: dv.getUint32(80, true) }, (_, t) => ({ p: [0, 1, 2].map((v) => [0, 1, 2].map((k) => dv.getFloat32(84 + 50 * t + 12 + 12 * v + 4 * k, true)) as V) }));
}
/** GLB의 앞면 삼각형이 STL의 삼각형과 하나씩 맞는가(감는 차례까지, 0.02 mm). 남는 삼각형(뒷면 재질)은 거꾸로 감은 같은 삼각형이어야 하고, 그 수를 돌려준다 */
function sameAsStl(tris: readonly Tri[], stl: { p: V[] }[]): number {
  const match = (p: V[]) => (s: { p: V[] }): boolean => [0, 1, 2].some((k) => [0, 1, 2].every((v) => near(p[(v + k) % 3]!, s.p[v]!, 0.02)));
  const left = [...stl];
  const extra: V[][] = [];
  for (const t of tris) {
    const p = t.p.map(([x, y, z]) => [1000 * x, -1000 * z, 1000 * y] as V);
    const i = left.findIndex(match(p));
    if (i >= 0) left.splice(i, 1);
    else extra.push([p[0]!, p[2]!, p[1]!]);
    if (i < 0) expect(t.mat.doubleSided, JSON.stringify(p)).toBeUndefined();
  }
  expect(left).toEqual([]);
  expect(extra.filter((p) => !stl.some(match(p)))).toEqual([]);
  return extra.length;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('558차: 자리와 그물', () => {
  const place: Model = {
    materials: [{ name: '파랑', rgb: [51, 102, 204] }],
    defs: [
      { name: '쐐기', kind: 'component', ents: wedge(0) },
      { name: '둘', kind: 'group', ents: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0), name: '안쪽 하나' }, { kind: 'component', def: 0, m: T(0, 50, 0), name: '안쪽 둘' }] } },
    ],
    root: {
      insts: [
        { kind: 'group', def: 1, m: T(300, 0, 0, [0, -1, 0, 1, 0, 0, 0, 0, 1]), name: '돌린 그룹' },
        { kind: 'component', def: 0, m: T(100, 200, 300), name: '옮김' },
        { kind: 'component', def: 0, m: T(0, 0, 0, [0, -1, 0, 1, 0, 0, 0, 0, 1]), name: '돌림' },
        { kind: 'component', def: 0, m: T(-50, 0, 0, [-1, 0, 0, 0, 1, 0, 0, 0, 1]), name: '거울' },
        { kind: 'component', def: 0, m: T(0, -90, 0, [1, 0, 0, 0, 2, 0, 0, 0, 3]), name: '배율' },
        { kind: 'component', def: 0, m: T(40, 0, 0, undefined, 0.5), name: '끝 칸' },
      ],
    },
  };

  it.each(FORMATS)('%s: 한 정의를 일곱 번 놓아도 그물은 하나, 자리마다 부피 = |행렬식| × 1000 in³(거울도 양수), 옮김은 m·Y가 위, STL과 삼각형이 하나씩 맞는다', async (_, of) => {
    const { scene, r, json, tris } = await glbOf(of(place));
    expect([r.triangles, r.meshes, json.meshes.length, tris.length, json.accessors.length]).toEqual([28, 1, 1, 28, 2]);
    expect(json.meshes[0]!.name).toBe('쐐기');
    const vol = (name: string): number => volume(tris.filter((t) => t.node === name)) / INCH ** 3;
    for (const [name, k] of [['옮김', 1], ['돌림', 1], ['거울', 1], ['배율', 6], ['끝 칸', 8], ['안쪽 하나', 1], ['안쪽 둘', 1]] as const) expect(vol(name) / (1000 * k), name).toBeCloseTo(1, 4);
    // 옮기기만 한 자리는 translation, (100, 200, 300)인치 = (2.54, 7.62, −5.08) m
    expect(near(nodeOf(json, '옮김').translation!, [2.54, 7.62, -5.08], 1e-9)).toBe(true);
    // Z축으로 90° = Y축으로 90°, 거울은 X 배율 −1
    expect(near(nodeOf(json, '돌림').matrix!, [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1], 1e-9)).toBe(true);
    expect(near(nodeOf(json, '거울').matrix!, [-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -50 * INCH, 0, 0, 1], 1e-9)).toBe(true);
    // SketchUp Y 배율 2·Z 배율 3 → glTF Z 배율 2·Y 배율 3
    expect(near(nodeOf(json, '배율').matrix!, [1, 0, 0, 0, 0, 3, 0, 0, 0, 0, 2, 0, 0, 0, 90 * INCH, 1], 1e-9)).toBe(true);
    // 겹친 그룹: 노드 나무 그대로, 자리는 윗단계 기준
    const group = nodeOf(json, '돌린 그룹');
    expect([group.mesh, group.children!.map((c) => json.nodes[c]!.name)]).toEqual([undefined, ['안쪽 하나', '안쪽 둘']]);
    expect(near(nodeOf(json, '안쪽 둘').translation!, [0, 0, -50 * INCH], 1e-9)).toBe(true);
    // 정의 좌표: 네면체 꼭짓점 넷의 상자가 (10, 30, 20)인치
    const pos = json.accessors[json.meshes[0]!.primitives[0]!.attributes.POSITION!]!;
    expect(near([...pos.min!, ...pos.max!], [0, 0, -20 * INCH, 10 * INCH, 30 * INCH, 0], 1e-6)).toBe(true);
    expect(sameAsStl(tris, stlTris(sceneToMeshFile(scene, 'm.skp', 'stl').data))).toBe(0);
  });

  it('작은 배율로 놓은 자리가 먼저여도, 먼저 적은 그물이 거친 만큼 큰 자리에 쓰이지 않는다 — 제 크기 자리는 0.01 mm 안', async () => {
    const { tris } = await glbOf(vffOf({
      defs: [{ name: '쐐기', kind: 'component', ents: wedge() }],
      root: { insts: [{ kind: 'component', def: 0, m: T(3000, 0, 0, [1e-3, 0, 0, 0, 1e-3, 0, 0, 0, 1e-3]), name: '작게' }, { kind: 'component', def: 0, m: T(0, 0, 0), name: '제 크기' }] },
    }));
    const max = [0, 1, 2].map((k) => Math.max(...tris.filter((t) => t.node === '제 크기').flatMap((t) => t.p.map((p) => Math.abs(p[k]!)))));
    expect(near(max, [10 * INCH, 30 * INCH, 20 * INCH], 1e-5)).toBe(true);
  });

  it('비스듬히 늘어난 자리(전단 — glTF 노드가 담지 못함)는 꼭짓점에 곱해 적고, 그 안의 것까지 STL과 맞는다', async () => {
    const { scene, json, tris } = await glbOf(vffOf({
      defs: [{ name: '쐐기', kind: 'component', ents: wedge() }, { name: '기운 것', kind: 'group', ents: { ...wedge(), insts: [{ kind: 'component', def: 0, m: T(0, 0, 40), name: '안' }] } }],
      root: { insts: [{ kind: 'group', def: 1, m: T(5, 0, 0, [1, 0, 0, 1, 1, 0, 0, 0, 1]), name: '기울임' }] },
    }));
    expect([nodeOf(json, '기울임').matrix, nodeOf(json, '기울임').translation, tris.length]).toEqual([undefined, undefined, 8]);
    expect(sameAsStl(tris, stlTris(sceneToMeshFile(scene, 'm.skp', 'stl').data))).toBe(0);
    expect(volume(tris) / INCH ** 3 / 2000).toBeCloseTo(1, 4);
  });

  it('원점에서 먼 모형: 자리는 노드가 들고(그대로), 꼭짓점은 가까운 수로 — 254 km 떨어진 상자도 크기가 0.1 mm 안', async () => {
    const F = 1e7;
    const { json, tris } = await glbOf(vffOf({
      defs: [{ name: '쐐기', kind: 'component', ents: wedge() }],
      root: { ...quad(100, 50), pts: [[F, 0, 0], [F + 100, 0, 0], [F + 100, 50, 0], [F, 50, 0]], insts: [{ kind: 'component', def: 0, m: T(0, F, 0), name: '먼 쐐기' }] },
    }));
    expect(near(nodeOf(json, '먼 쐐기').translation!, [0, 0, -F * INCH], 1e-6)).toBe(true);
    for (const a of json.accessors) if (a.type === 'VEC3') expect(Math.max(...a.min!.map(Math.abs), ...a.max!.map(Math.abs))).toBeLessThan(100);
    const loose = tris.filter((t) => t.node === '');
    expect(loose.length).toBe(2);
    expect(loose.reduce((s, t) => s + area(t), 0) / (5000 * INCH ** 2)).toBeCloseTo(1, 4);
    expect(Math.min(...loose.flatMap((t) => t.p.map((p) => p[0])))).toBeCloseTo(F * INCH, 3);
  });

  it('숨긴 면·숨긴 개체·끈 태그의 형상은 빠지고(노드도 없음) 뺀 수를 알린다, 모형에 놓은 그림은 무늬와 함께 들어간다', async () => {
    const { r, json, tris, image } = await glbOf(vffOf({
      materials: [{ name: '그림', rgb: [120, 120, 120], texture: { file: 'plan.png', width: 40, height: 20, avg: [80, 80, 120] } }],
      layers: [{ name: 'Layer0' }, { name: '꺼짐', hidden: true }],
      defs: [{ name: '쐐기', kind: 'component', ents: wedge() }, { name: 'plan.png', kind: 'image', ents: quad(40, 20, { mat: 0 }) }],
      root: {
        ...quad(10, 10, { hidden: true }),
        insts: [
          { kind: 'component', def: 0, m: T(0, 0, 0), name: '보임' },
          { kind: 'component', def: 0, m: T(50, 0, 0), name: '숨김', hidden: true },
          { kind: 'component', def: 0, m: T(90, 0, 0), name: '태그', layer: 1 },
          { kind: 'image', def: 1, m: T(0, 100, 0) },
        ],
      },
    }));
    expect([tris.length, r.triangles, json.nodes.map((n) => n.name).sort()]).toEqual([6, 6, ['plan.png', '보임']]);
    expect(r.hidden).toBe(10);
    const pic = tris.filter((t) => t.node === 'plan.png');
    expect(Buffer.from(image(pic[0]!.mat).data).equals(Buffer.from(IMAGE))).toBe(true);
  });
});

describe('558차: 재질과 무늬', () => {
  /** sRGB 0~255 → 선형(IEC 61966-2-1) 손셈 값 */
  const LINEAR = { 50: 0.0318960331, 51: 0.0331047666, 100: 0.1274376804, 102: 0.1328683216, 153: 0.3185467781, 200: 0.5775804404, 204: 0.6038273389 } as Record<number, number>;

  it.each(FORMATS)('%s: 색은 선형, 불투명도는 알파와 BLEND, 뒷면을 칠하지 않은 면은 양면 재질 하나, 앞뒤가 다른 면은 앞·뒤 따로(뒤는 거꾸로 감음)', async (_, of) => {
    const { r, json, tris } = await glbOf(of({
      materials: [{ name: '앞 재질', rgb: [200, 100, 50] }, { name: '유리', rgb: [51, 102, 153], opacity: 0.4 }],
      defs: [{ name: '판', kind: 'component', ents: quad(10, 20, { mat: 0 }) }, { name: '두 겹', kind: 'component', ents: quad(30, 10, { mat: 0, back: 1 }) }],
      root: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0), name: '한 재질' }, { kind: 'component', def: 1, m: T(0, 50, 0), name: '두 재질' }] },
    }));
    const one = tris.filter((t) => t.node === '한 재질');
    expect([one.length, one[0]!.mat.name, one[0]!.mat.doubleSided, one[0]!.mat.alphaMode, one[0]!.mat.pbrMetallicRoughness.metallicFactor]).toEqual([2, '앞 재질', true, undefined, 0]);
    expect(near(one[0]!.mat.pbrMetallicRoughness.baseColorFactor!, [LINEAR[200]!, LINEAR[100]!, LINEAR[50]!, 1], 1e-6)).toBe(true);
    // 위를 보는 면(+Z = glTF +Y), 넓이 200 in²
    expect(one.every((t) => cross(sub(t.p[1]!, t.p[0]!), sub(t.p[2]!, t.p[0]!))[1] > 0)).toBe(true);
    expect(one.reduce((s, t) => s + area(t), 0) / (200 * INCH ** 2)).toBeCloseTo(1, 5);
    const two = tris.filter((t) => t.node === '두 재질');
    const up = two.filter((t) => cross(sub(t.p[1]!, t.p[0]!), sub(t.p[2]!, t.p[0]!))[1] > 0);
    const down = two.filter((t) => !up.includes(t));
    expect([up.length, down.length, r.triangles]).toEqual([2, 2, 4]);
    expect([up[0]!.mat.name, up[0]!.mat.doubleSided, up[0]!.mat.alphaMode]).toEqual(['앞 재질', undefined, undefined]);
    expect([down[0]!.mat.name, down[0]!.mat.doubleSided, down[0]!.mat.alphaMode]).toEqual(['유리', undefined, 'BLEND']);
    expect(near(down[0]!.mat.pbrMetallicRoughness.baseColorFactor!, [LINEAR[51]!, LINEAR[102]!, LINEAR[153]!, 0.4], 2e-3)).toBe(true);
    expect(json.meshes.length).toBe(2);
  });

  it.each(FORMATS)('%s: 무늬 좌표는 그림 왼쪽 위가 (0, 0) — 20 × 10인치로 까는 그림을 40 × 10인치 면에 두 번, 그림 바이트는 파일 그대로 한 번', async (_, of) => {
    const { json, tris, image } = await glbOf(of({
      materials: [{ name: '벽돌', rgb: [120, 100, 80], texture: { file: 'brick.png', width: 20, height: 10, avg: [120, 100, 80] } }],
      defs: [{ name: '벽', kind: 'component', ents: quad(40, 10, { mat: 0 }) }],
      root: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0) }, { kind: 'component', def: 0, m: T(0, 0, 70, [-1, 0, 0, 0, 1, 0, 0, 0, 1]) }] },
    }));
    const at = (t: Tri, q: V): [number, number] | undefined => t.uv![t.p.findIndex((p) => near(p, q, 1e-6))];
    const uv = (q: V): [number, number] => tris.map((t) => at(t, q)).find((v) => v)!;
    // (0, 0)은 그림 왼쪽 아래 = glTF (0, 1), 위쪽 변(y = 10)은 그림 위 = v 0
    for (const [x, y, u, v] of [[0, 0, 0, 1], [40, 0, 2, 1], [40, 10, 2, 0], [0, 10, 0, 0]] as const) {
      expect(near(uv(g(x, y, 0)), [u, v], 1e-5), `${x},${y}`).toBe(true);
      // 거울로 놓은 자리도 같은 그물 — 그림이 함께 뒤집힌다
      expect(near(uv(g(-x, y, 70)), [u, v], 1e-5), `거울 ${x},${y}`).toBe(true);
    }
    expect([json.meshes.length, json.images!.length, json.materials.length]).toEqual([1, 1, 1]);
    const m = tris[0]!.mat;
    // 무늬는 그림 색 그대로(배율 1 — 적지 않음)
    expect([m.pbrMetallicRoughness.baseColorFactor, m.alphaMode]).toEqual([undefined, undefined]);
    const im = image(m);
    expect([im.mime, Buffer.from(im.data).equals(Buffer.from(IMAGE))]).toEqual(['image/png', true]);
  });

  it('뒷면에만 칠한 무늬는 뒷면 쪽 삼각형에만, 재질이 없는 앞면은 기본 재질(이름은 화면 언어로)', async () => {
    const model: Model = {
      materials: [{ name: '벽돌', rgb: [120, 100, 80], texture: { file: 'brick.png', width: 20, height: 10, avg: [120, 100, 80] } }],
      root: quad(20, 10, { back: 0 }),
    };
    const { tris } = await glbOf(vffOf(model), 'm.skp', ['Default material', 'Material {0}']);
    const ny = (t: Tri): number => cross(sub(t.p[1]!, t.p[0]!), sub(t.p[2]!, t.p[0]!))[1];
    expect(tris.map((t) => [ny(t) > 0, t.mat.name, !!t.uv]).sort()).toEqual([[false, '벽돌', true], [false, '벽돌', true], [true, 'Default material', false], [true, 'Default material', false]]);
  });

  it('원근 무늬(560차): 삼각형을 나눠 편다 — 어디서나 참 무늬 자리와 1/500장 안, 나눈 자리에 틈이 없고, 휜다고 알리지 않는다(보통 무늬는 나누지 않음)', async () => {
    const model = (map?: number[]): Model => ({
      materials: [{ name: '사진', rgb: [120, 100, 80], texture: { file: 'photo.png', width: 20, height: 10, avg: [120, 100, 80] } }],
      root: quad(20, 10, { mat: 0, ...(map ? { map } : {}) }),
    });
    const flat = await glbOf(vffOf(model()));
    expect([flat.r.bent, flat.tris.length]).toEqual([undefined, 2]);
    const { scene, r, tris } = await glbOf(vffOf(model([1, 0, 0.02, 0, 1, 0, 0, 0, 1])));
    const m = scene.meshes[0]!;
    expect([m.uvs!.length, m.indices!.length]).toEqual([m.positions.length, 6]);
    // 면 위 한 점의 참 무늬 자리: (u·q, v·q, q)는 면 위에서 곧게 변한다(꼭짓점 셋의 무게로)
    const P = Array.from({ length: 4 }, (_, i) => g(m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!));
    const H = Array.from({ length: 4 }, (_, i) => [0, 1, 2].map((c) => m.uvs![3 * i + c]!) as V);
    const [o, x, y] = [0, P.findIndex((p, i) => i > 0 && Math.abs(p[2] - P[0]![2]) < 1e-9), P.findIndex((p, i) => i > 0 && Math.abs(p[0] - P[0]![0]) < 1e-9)];
    const truth = (p: V): [number, number] => {
      const s = (p[0] - P[o]![0]) / (P[x]![0] - P[o]![0]), t = (p[2] - P[o]![2]) / (P[y]![2] - P[o]![2]);
      const [u, v, q] = [0, 1, 2].map((c) => H[o]![c]! + s * (H[x]![c]! - H[o]![c]!) + t * (H[y]![c]! - H[o]![c]!));
      return [u! / q!, 1 - v! / q!];
    };
    /** 삼각형들의 가장 큰 어긋남(꼭짓점·변 가운데·무게 중심) */
    const worst = (list: readonly Pick<Tri, 'p' | 'uv'>[]): number => {
      let off = 0;
      for (const { p, uv } of list)
        for (const w of [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0.5, 0.5, 0], [0, 0.5, 0.5], [0.5, 0, 0.5], [1 / 3, 1 / 3, 1 / 3]]) {
          const at = [0, 1, 2].map((c) => w[0]! * p[0]![c]! + w[1]! * p[1]![c]! + w[2]! * p[2]![c]!) as V;
          const t = truth(at);
          for (let c = 0; c < 2; c++) off = Math.max(off, Math.abs(w[0]! * uv![0]![c]! + w[1]! * uv![1]![c]! + w[2]! * uv![2]![c]! - t[c]!));
        }
      return off;
    };
    // 나누지 않으면(전의 GLB — 삼각형 둘) 무늬 폭의 3%가 어긋난다
    const old = [[0, 1, 2], [0, 2, 3]].map((t) => ({ p: t.map((i) => P[i]!), uv: t.map((i) => truth(P[i]!)) }));
    expect(worst(old)).toBeGreaterThan(0.03);
    expect(worst(tris)).toBeLessThan(1 / 400);
    expect([r.bent, r.triangles]).toEqual([undefined, tris.length]);
    expect(tris.length).toBeLessThan(400);
    // 넓이가 같고, 한 번만 나온 변은 모두 면의 테두리 위(안쪽에 틈이 없다)
    expect(tris.reduce((n, t) => n + Math.hypot(...cross(sub(t.p[1]!, t.p[0]!), sub(t.p[2]!, t.p[0]!))) / 2, 0)).toBeCloseTo(200 * INCH * INCH, 6);
    const edges = new Map<string, [V, V]>();
    for (const t of tris)
      for (let k = 0; k < 3; k++) {
        const [a, b] = [t.p[k]!, t.p[(k + 1) % 3]!];
        const key = [String(a), String(b)].sort().join('|');
        if (!edges.delete(key)) edges.set(key, [a, b]);
      }
    const rim = (p: V): boolean => [0, 20 * INCH].some((v) => Math.abs(p[0] - v) < 1e-6) || [0, -10 * INCH].some((v) => Math.abs(p[2] - v) < 1e-6);
    expect([...edges.values()].every(([a, b]) => rim(a) && rim(b) && (Math.abs(a[0] - b[0]) < 1e-6 || Math.abs(a[2] - b[2]) < 1e-6))).toBe(true);
  });

  it('원근 무늬를 나눈 변(562차): 맞닿은 다른 면(무늬 없는 벽·보통 무늬 벽·다른 원근 무늬)도 같은 점에서 나뉜다. 맞닿지 않은 것과 넓이는 그대로다', async () => {
    const photo = (name: string): NonNullable<Model['materials']>[number] => ({ name, rgb: [120, 100, 80], texture: { file: `${name}.png`, width: 20, height: 10, avg: [120, 100, 80] } });
    // 두 방향 모두 원근
    const map = [1, 0, 0.012, 0, 1, 0.012, 0, 0, 1];
    // 바닥(원근) 20×10에 무늬 없는 벽·보통 무늬 벽·다른 원근 바닥을 붙이고, 저 멀리 벽 하나
    const model = (persp: boolean): Model => ({
      materials: [photo('사진'), photo('벽돌'), { name: '흰색', rgb: [250, 250, 250] }],
      root: {
        pts: [[0, 0, 0], [20, 0, 0], [20, 10, 0], [0, 10, 0], [0, 0, 8], [20, 0, 8], [20, 10, 8], [0, 20, 0], [20, 20, 0], [100, 0, 0], [120, 0, 0], [120, 0, 8], [100, 0, 8]],
        faces: [
          { loops: [[0, 1, 2, 3]], mat: 0, ...(persp ? { map } : {}) },
          { loops: [[0, 1, 5, 4]], mat: 2 },
          { loops: [[1, 2, 6, 5]], mat: 1 },
          { loops: [[3, 2, 8, 7]], mat: 1, ...(persp ? { map: [1, 0, 0, 0, 1, 0.02, 0, 0, 1] } : {}) },
          { loops: [[9, 10, 11, 12]], mat: 2 },
        ],
      },
    });
    const flat = await glbOf(vffOf(model(false)));
    const { tris, r } = await glbOf(vffOf(model(true)));
    expect([flat.tris.length, r.bent]).toEqual([10, undefined]);
    const area = (l: readonly Tri[]): number => l.reduce((n, t) => n + Math.hypot(...cross(sub(t.p[1]!, t.p[0]!), sub(t.p[2]!, t.p[0]!))) / 2, 0);
    expect(area(tris)).toBeCloseTo(area(flat.tris), 6);
    // 두 면이 함께 쓰는 변(y = 0, x = 20, y = 10) 위의 토막은 모두 두 번씩 나온다
    const shared = (p: V, q: V): boolean => [[2, 0], [0, 20], [2, -10]].some(([c, v]) => [p, q].every((x) => Math.abs(x[c!]! - v! * INCH) < 1e-6 && Math.abs(x[1]) < 1e-6 && x[0] < 21 * INCH && x[2] > -10.01 * INCH));
    const count = new Map<string, number>();
    for (const t of tris) for (let k = 0; k < 3; k++) {
      const [a, b] = [t.p[k]!, t.p[(k + 1) % 3]!];
      const key = [String(a), String(b)].sort().join('|');
      if (shared(a, b)) count.set(key, (count.get(key) ?? 0) + 1);
    }
    expect(count.size).toBeGreaterThan(12);
    expect([...count.values()].filter((n) => n !== 2)).toEqual([]);
    expect(tris.filter((t) => t.p.every((p) => p[0] > 50 * INCH)).length).toBe(2);
    // 보통 무늬 벽의 무늬 자리는 나눈 점에서도 곧게 이어진 값이다
    const wall = (l: readonly Tri[]): Tri[] => l.filter((t) => t.mat.name === '벽돌' && t.p.every((p) => Math.abs(p[0] - 20 * INCH) < 1e-6) && t.p.some((p) => p[1] > 0.01));
    const [w0, w1] = [wall(flat.tris), wall(tris)];
    expect(w1.length).toBeGreaterThan(w0.length);
    const [o, y, z] = [[20 * INCH, 0, 0], [20 * INCH, 0, -10 * INCH], [20 * INCH, 8 * INCH, 0]].map((p) => w0.flatMap((t) => t.p.map((q, k) => [q, t.uv![k]!] as const)).find(([q]) => near(q, p, 1e-6))![1]);
    for (const t of w1) t.p.forEach((p, k) => [0, 1].forEach((c) => expect(t.uv![k]![c]).toBeCloseTo(o![c]! + (p[2] / (-10 * INCH)) * (y![c]! - o![c]!) + (p[1] / (8 * INCH)) * (z![c]! - o![c]!), 4)));
  });

  it('소실점 바로 앞까지 간 원근 무늬는 되는 데까지만(원래 변의 1/32) 나누고 휘어 보일 수 있다고 알린다', async () => {
    const { r } = await glbOf(vffOf({
      materials: [{ name: '사진', rgb: [120, 100, 80], texture: { file: 'photo.png', width: 20, height: 10, avg: [120, 100, 80] } }],
      // 파일의 행렬은 무늬 → 면이라 거꾸로 q = 1 − 0.0497·x: x = 20에서 0.006(무늬가 끝에서 160번 넘게 되풀이된다)
      root: quad(20, 10, { mat: 0, map: [1, 0, 0.0497, 0, 1, 0, 0, 0, 1] }),
    }));
    expect(r.bent).toBe(true);
    expect(r.triangles).toBeGreaterThan(1000);
    expect(r.triangles).toBeLessThan(10000);
  });

  it('이어 칠한 면(부드러운 모서리): 놓인 자리의 법선이 화면 장면과 같다(거울·배율 자리도), 평평한 것에는 법선을 적지 않는다', async () => {
    // 45°로 꺾인 두 면의 가운데 모서리를 부드럽게: 그 모서리의 법선은 두 면 법선의 가운데(22.5°)
    const bend: Ents = {
      pts: [[0, 0, 0], [10, 0, 0], [10, 20, 0], [0, 20, 0], [20, 0, -10], [20, 20, -10]],
      faces: [{ loops: [[0, 1, 2, 3]] }, { loops: [[1, 4, 5, 2]] }],
      edge: (a, b) => (a === 1 && b === 2 ? { soft: true, smooth: true } : {}),
    };
    const { scene, json, tris } = await glbOf(vffOf({
      defs: [{ name: '굽음', kind: 'component', ents: bend }, { name: '쐐기', kind: 'component', ents: wedge() }],
      root: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0), name: '제자리' }, { kind: 'component', def: 0, m: T(-50, 0, 0, [-1, 0, 0, 0, 1, 0, 0, 0, 2]), name: '거울' }, { kind: 'component', def: 1, m: T(90, 0, 0), name: '평평' }] },
    }));
    expect(tris.filter((t) => t.node === '평평').every((t) => !t.n)).toBe(true);
    expect(json.meshes.length).toBe(2);
    const seen: { p: V; n: V }[] = scene.meshes.filter((m) => m.normals).flatMap((m) => Array.from({ length: m.positions.length / 3 }, (_, i) => ({ p: g(m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!), n: [m.normals![3 * i]!, m.normals![3 * i + 2]!, -m.normals![3 * i + 1]!] as V })));
    for (const t of tris.filter((x) => x.node !== '평평')) t.p.forEach((p, k) => expect(seen.some((s) => near(s.p, p, 1e-5) && near(s.n, t.n![k]!, 1e-4)), `${t.node} ${p}`).toBe(true));
    // 가운데 모서리 (10, y, 0)의 법선 = (sin 22.5°, cos 22.5°)(x·위)
    const mid = tris.filter((t) => t.node === '제자리').flatMap((t) => t.p.map((p, k) => [p, t.n![k]!] as const)).filter(([p]) => near([p[0], p[1]], [10 * INCH, 0], 1e-6));
    expect(mid.length).toBeGreaterThan(0);
    for (const [, n] of mid) expect(near(n, [0.3826834, 0.9238795, 0], 1e-4)).toBe(true);
  });
});

describe('558차: 무늬 그림 갖추기(glbjob.ts)', () => {
  /** 가짜 그림 풀기: 크기는 그림 머리에서, 화소는 회색, 굳힌 PNG는 「PNG」 + 가로·세로 */
  function fakeDecode(o: { fail?: boolean; full?: boolean } = {}): { sizes: number[][]; closed: number } {
    const log = { sizes: [] as number[][], closed: 0 };
    const bitmap = (width: number, height: number) => ({ width, height, close: () => void log.closed++ });
    vi.stubGlobal('createImageBitmap', async (_: unknown, opt?: { resizeWidth?: number }) => {
      if (o.fail) throw new Error('풀지 못함');
      expect(opt?.resizeWidth).toBeUndefined();
      return bitmap(4, 2);
    });
    vi.stubGlobal('OffscreenCanvas', class {
      constructor(public width: number, public height: number) {}
      getContext() {
        return { drawImage: () => undefined, getImageData: () => ({ data: new Uint8ClampedArray(32).fill(100) }), putImageData: () => undefined };
      }
      transferToImageBitmap() {
        return bitmap(this.width, this.height);
      }
      async convertToBlob(q: { type: string }) {
        log.sizes.push([this.width, this.height]);
        if (o.full) return { arrayBuffer: () => Promise.reject(new RangeError('Array buffer allocation failed')) };
        return new Blob([`${q.type} ${this.width}x${this.height}`]);
      }
    });
    return log;
  }
  const model = (texture: object): Model => ({ materials: [{ name: '색 바꿈', rgb: [90, 60, 30], texture: { file: 'a.png', width: 20, height: 10, avg: [120, 100, 80], ...texture } }], root: quad(20, 10, { mat: 0 }) });

  it('색을 바꾼 무늬는 손질한 그림을 PNG로(줄이지 않고) 넣고, 푼 그림을 놓는다', async () => {
    const log = fakeDecode();
    const { tris, image, r } = await glbOf(vffOf(model({ colorize: 1 })));
    const im = image(tris[0]!.mat);
    expect([im.mime, new TextDecoder().decode(im.data), r.warnings]).toEqual(['image/png', 'image/png 4x2', undefined]);
    expect([log.sizes, log.closed]).toEqual([[[4, 2]], 2]);
  });

  it('색을 바꾼 무늬를 풀지 못하면 평균색 재질과 경고 줄(파일은 만든다)', async () => {
    fakeDecode({ fail: true });
    const { json, tris, r, scene } = await glbOf(vffOf(model({ colorize: 1 })));
    expect([json.images, !!tris[0]!.uv, tris[0]!.mat.pbrMetallicRoughness.baseColorFactor!.length]).toEqual([undefined, false, 4]);
    expect(r.warnings!.map(plainText)).toEqual(['무늬 그림 1개는 풀거나 색을 바꾸지 못해 평균색으로 그렸습니다']);
    // 준 장면은 그대로
    expect([scene.textures!.length, !!scene.meshes[0]!.uvs, (scene.meta!.materialStats as SkpMaterialStat[])[0]!.name, scene.warnings]).toEqual([1, true, '색 바꿈', []]);
  });

  it('메모리가 모자라 무늬를 만들지 못하면 그대로 던진다(워커가 메모리 글로 답한다)', async () => {
    fakeDecode({ full: true });
    const scene = await sceneOf(vffOf(model({ colorize: 1 })));
    await expect(sceneToGlbFile(scene, 'm.skp')).rejects.toThrow('Array buffer allocation failed');
  });
});

describe('558차: STL·OBJ는 그대로', () => {
  it('예제 집의 STL·OBJ 바이트가 557차와 같다(배치 행렬을 함께 들어도)', async () => {
    const scene = await sceneOf(sampleSkpBytes(), 'house.skp');
    const sha = (f: 'stl' | 'obj'): string => createHash('sha256').update(new Uint8Array(sceneToMeshFile(scene, 'house.skp', f).data)).digest('hex').slice(0, 16);
    expect([sha('stl'), sha('obj')]).toEqual(['c2027c3597370895', '91af74b831e2f043']);
  });

  it('예제 집의 GLB: STL과 삼각형이 하나씩 맞고, 재질 이름이 모두 파일의 것이다', async () => {
    const { scene, tris, r, json } = await glbOf(sampleSkpBytes(), 'house.skp');
    const stl = stlTris(sceneToMeshFile(scene, 'house.skp', 'stl').data);
    expect(r.triangles).toBe(stl.length);
    const names = new Set((scene.meta!.materialStats as SkpMaterialStat[]).map((s) => s.name));
    expect(json.materials.every((m) => names.has(m.name!))).toBe(true);
    // 앞뒤 재질이 다른 면은 뒷면 삼각형이 더 있다
    expect(sameAsStl(tris, stl)).toBe(tris.length - stl.length);
  });
});

// ───────────────────────── 559차: 고른 범위·모서리 선·재질 그림 ─────────────────────────

/** 앱이 연 문서와, 그 화면에서 고른 범위로 만든 GLB */
const docOf = async (bytes: Uint8Array): Promise<SkpDoc> => createDoc('m.skp', bytes.length, { scene: (await skpFileToScene(new Blob([bytes as BlobPart]), { name: 'm.skp', outline: true, extras: true, smooth: true })).scene, ms: 1 });
async function glbScoped(bytes: Uint8Array, scope: MeshScope) {
  const r = await sceneToGlbFile(await sceneOf(bytes), 'm.skp', undefined, ['기본 재질', '재질 {0}', 'Edge'], scope);
  return { r, ...readGlb(r.data) };
}

describe('559차: 모서리 선(LINES)', () => {
  /** sRGB 성분 → 선형(손셈) */
  const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const model: Model = {
    defs: [{ name: '쐐기', kind: 'component', ents: wedge(undefined, { edge: (a, b) => (a === 1 && b === 2 ? { soft: true } : a === 0 && b === 3 ? { hidden: true } : {}) }) }],
    root: {
      ...quad(10, 10, {}, -5),
      insts: [
        { kind: 'component', def: 0, m: T(100, 0, 0), name: '하나' },
        { kind: 'component', def: 0, m: T(0, 200, 0, [-2, 0, 0, 0, 1, 0, 0, 0, 1]), name: '거울' },
      ],
    },
  };
  const length = (list: Seg[]): number => list.reduce((n, { p: [a, b] }) => n + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), 0) / INCH;

  it.each(FORMATS)('%s: 고르면 노드마다 보통 모서리만 선으로 — 자리·길이가 손셈과 같고, 한 정의의 선은 한 번만 적고, 삼각형은 넣지 않은 때와 같다', async (_, of) => {
    const bytes = of(model);
    const d = await docOf(bytes);
    const plain = await glbScoped(bytes, exportScope(d, { pictures: true, edges: false }));
    expect([plain.segs.length, plain.r.segments, plain.r.triangles]).toEqual([0, undefined, 10]);
    const { r, json, segs, tris } = await glbScoped(bytes, exportScope(d, { pictures: true, edges: true }));
    // 쐐기의 모서리 여섯에서 부드러운 것(1-2)·숨긴 것(0-3)을 뺀 넷 × 둘, 바로 놓인 사각형 넷
    expect([r.segments, segs.length, r.triangles, r.hidden]).toEqual([12, 12, 10, undefined]);
    expect(tris).toEqual(plain.tris);
    // 하나: 10 + 20 + √(10²+30²) + √(20²+30²) = 97.679, 거울(x로 2배): 20 + 20 + √(20²+30²) + √(20²+30²)
    expect(length(segs.filter((s) => s.node === '하나'))).toBeCloseTo(30 + Math.sqrt(1000) + Math.sqrt(1300), 3);
    expect(length(segs.filter((s) => s.node === '거울'))).toBeCloseTo(40 + 2 * Math.sqrt(1300), 3);
    // (110, 0, 0)–(100, 0, 0)인치 모서리의 자리
    const has = (a: V, b: V): boolean => segs.some(({ p }) => (near(p[0], a, 1e-5) && near(p[1], b, 1e-5)) || (near(p[0], b, 1e-5) && near(p[1], a, 1e-5)));
    expect([has(g(100, 0, 0), g(110, 0, 0)), has(g(0, 200, 0), g(-20, 200, 0)), has(g(0, 0, -5), g(10, 0, -5)), has(g(110, 0, 0), g(100, 20, 0))]).toEqual([true, true, true, false]);
    // 색: 모서리 색 하나(선형), 무늬·금속 없음
    const mats = new Set(segs.map((s) => s.mat));
    expect(mats.size).toBe(1);
    const [m] = mats;
    expect([m!.name, m!.pbrMetallicRoughness.metallicFactor, m!.alphaMode]).toEqual(['Edge', 0, undefined]);
    // 화면이 그리는 모서리 색: 2021 이후 꼴은 스타일이 없어 기본색 0.12, 2020 이하 꼴은 파일의 렌더링 설정이 품은 색
    const [cr, cg, cb] = d.scene.lines.find((l) => l.id.startsWith('skp-edges-'))!.color!;
    if (of === vffOf) expect([cr, cg, cb]).toEqual([0.12, 0.12, 0.12]);
    expect(near(m!.pbrMetallicRoughness.baseColorFactor!, [lin(cr), lin(cg), lin(cb), 1], 1e-6)).toBe(true);
    // 두 자리가 같은 그물(면과 선 모두)을 함께 쓴다
    expect(json.meshes.map((x) => x.primitives.map((p) => p.mode ?? 4)).sort()).toEqual([[4, 1], [4, 1]]);
  });

  it.each(FORMATS)('%s: 부드러운 모서리와 숨긴 형상을 켜 두면 그 선도 들어가고, 모서리 하나만 고르면 그 선만 든 파일이 된다', async (_, of) => {
    const bytes = of(model);
    const d = await docOf(bytes);
    d.showSoft = d.showHidden = true;
    const all = await glbScoped(bytes, exportScope(d, { pictures: true, edges: true }));
    expect([all.segs.length, new Set(all.segs.map((s) => s.mat)).size]).toEqual([16, 3]);
    const item = d.scene.lines.findIndex((l) => l.id.startsWith('skp-edges-'));
    const one = await glbScoped(bytes, exportScope(d, { sel: { kind: 'edge', item, seg: 0 }, pictures: true, edges: true }));
    expect([one.r.triangles, one.r.segments, one.segs.length, one.tris.length]).toEqual([0, 1, 1, 0]);
  });

  it.each(FORMATS)('%s: 560차 변환 쪽의 모서리 선 — 앱에서 막 연 파일을 모서리와 함께 저장한 GLB와 바이트까지 같다(끈 태그·숨긴 개체·부드러운 모서리는 빠진다)', async (_, of) => {
    const bytes = of({
      ...model,
      layers: [{ name: 'Layer0' }, { name: '꺼짐', hidden: true }],
      root: { ...model.root, insts: [...model.root.insts!, { kind: 'component', def: 0, m: T(0, 0, 90), name: '끈 태그', layer: 1 }, { kind: 'component', def: 0, m: T(0, 0, 200), name: '숨김', hidden: true }] },
    });
    const app = await glbScoped(bytes, exportScope(await docOf(bytes), { pictures: true, edges: true }));
    const page = await sceneToGlbFile(await sceneOf(bytes), 'm.skp', undefined, ['기본 재질', '재질 {0}', 'Edge'], undefined, true);
    expect([page.segments, page.triangles, page.hidden]).toEqual([12, 10, app.r.hidden]);
    expect(Buffer.from(page.data).equals(Buffer.from(app.r.data))).toBe(true);
    // 고르지 않으면 전과 같다
    expect((await sceneToGlbFile(await sceneOf(bytes), 'm.skp')).segments).toBeUndefined();
  });

  it('재질별·축별 모서리 색(스타일)은 색마다 재질 하나로 나뉜다', async () => {
    const scene = await sceneOf(vffOf(model));
    // 해석기가 색을 단 묶음과 같은 꼴: 정점마다 rgba(두 끝이 같은 색)
    const item = scene.lines.findIndex((l) => l.id.startsWith('skp-edges-'));
    const l = scene.lines[item]!;
    const n = l.positions.length / 6;
    l.colors = Float32Array.from({ length: 8 * n }, (_, i) => (i % 4 === 3 ? 1 : (i >> 3) % 2 === i % 4 ? 1 : 0));
    const triangles = scene.meshes.reduce((k, m) => k + m.indices!.length / 3, 0);
    const r = await sceneToGlbFile(scene, 'm.skp', undefined, undefined, { parts: [[scene.meshes.length + item, null]], edges: true, hidden: 0, meshes: scene.meshes.length, triangles });
    const { segs } = readGlb(r.data);
    expect(segs.length).toBe(n);
    expect([...new Set(segs.map((s) => s.mat.pbrMetallicRoughness.baseColorFactor!.join()))].sort()).toEqual(['0,1,0,1', '1,0,0,1']);
  });

  it('늘 카메라를 보는 것의 모서리(그물에 실림)도 그 노드에 들어간다 — 선으로만 그린 것도', async () => {
    const bytes = vffOf({
      defs: [
        { name: '나무', kind: 'component', behavior: { faceCamera: true }, ents: { ...quad(10, 20), pts: [[0, 0, 0], [10, 0, 0], [10, 0, 20], [0, 0, 20]] } },
        { name: '사람', kind: 'component', behavior: { faceCamera: true }, ents: { pts: [[0, 0, 0], [0, 0, 30]], loose: [[0, 1]] } },
      ],
      root: { insts: [{ kind: 'component', def: 0, m: T(0, 0, 0), name: '나무' }, { kind: 'component', def: 1, m: T(50, 0, 0), name: '사람' }] },
    });
    const d = await docOf(bytes);
    const { segs, r } = await glbScoped(bytes, exportScope(d, { pictures: true, edges: true }));
    expect([segs.filter((s) => s.node === '나무').length, segs.filter((s) => s.node === '사람').length, r.segments]).toEqual([4, 1, 5]);
    expect(length(segs.filter((s) => s.node === '사람'))).toBeCloseTo(30, 4);
    // 선으로만 그린 것을 골라도
    const sel: Selection = { kind: 'definition', name: '사람' };
    const only = await glbScoped(bytes, exportScope(d, { sel, pictures: true, edges: true }));
    expect([only.segs.length, only.tris.length]).toEqual([1, 0]);
  });
});

describe('559차: 숨긴 형상·다시 보인 개체의 재질', () => {
  it.each(FORMATS)('%s: 「숨긴 형상 보기」·「숨긴 개체 보기」를 켜면 흐린 색이 아니라 파일의 재질 색·불투명도로 들어가고, 뺀 수는 그만큼 준다', async (_, of) => {
    const bytes = of({
      materials: [{ name: '파랑', rgb: [51, 102, 204] }, { name: '유리', rgb: [51, 102, 153], opacity: 0.4 }],
      defs: [{ name: '쐐기', kind: 'component', ents: wedge(1) }],
      root: { ...quad(10, 10, { hidden: true, mat: 0 }), insts: [{ kind: 'component', def: 0, m: T(50, 0, 0), name: '보임' }, { kind: 'component', def: 0, m: T(90, 0, 0), name: '숨김', hidden: true }] },
    });
    const d = await docOf(bytes);
    const before = exportScope(d, { pictures: true, edges: false });
    expect(before.hidden).toBe(6);
    d.showHidden = true;
    const faces = exportScope(d, { pictures: true, edges: false });
    expect(faces.hidden).toBe(4);
    d.showHiddenObjects = true;
    const all = exportScope(d, { pictures: true, edges: false });
    const { tris, r } = await glbScoped(bytes, all);
    expect([tris.length, r.hidden]).toEqual([10, undefined]);
    const loose = tris.filter((t) => t.node !== '보임' && t.node !== '숨김');
    expect(loose.map((t) => [t.mat.name, t.mat.alphaMode, t.mat.pbrMetallicRoughness.baseColorFactor![3]])).toEqual([['파랑', undefined, 1], ['파랑', undefined, 1]]);
    const glass = new Set(tris.filter((t) => t.node === '숨김' || t.node === '보임').map((t) => t.mat));
    expect(glass.size).toBe(1);
    expect(([...glass][0]!.pbrMetallicRoughness.baseColorFactor![3])).toBeCloseTo(0.4, 2);
  });
});

describe('559차: 재질의 법선·거칠기·금속·가림 그림', () => {
  const shade = (seed: number): Uint8Array => pngRgb(2, 2, (x, y) => [x * 50 + seed, y * 60 + seed, seed]);
  const block = (inner: string): string => `    <mat:pbrMR xScale="10" yScale="10">\n${inner}    </mat:pbrMR>\n`;
  const on = (o: { rough?: string; metal?: string; normal?: string; occ?: string; invert?: 0 | 1; style?: 0 | 1; rf?: number; mf?: number; ns?: number; os?: number }): string =>
    block(
      [
        `<mat:enable_metalness>${o.metal || o.mf !== undefined ? 1 : 0}</mat:enable_metalness>`,
        `<mat:enable_roughness>${o.rough || o.rf !== undefined ? 1 : 0}</mat:enable_roughness>`,
        `<mat:roughness_texture_invert>${o.invert ?? 0}</mat:roughness_texture_invert>`,
        `<mat:enable_normal>${o.normal ? 1 : 0}</mat:enable_normal>`,
        `<mat:enable_occlusion>${o.occ ? 1 : 0}</mat:enable_occlusion>`,
        ...([['metallic', o.metal], ['roughness', o.rough], ['normal', o.normal], ['occlusion', o.occ]] as const).flatMap(([k, f], i) => (f ? [`<mat:${k}_texture id="${i + 2}" path="./${f}" file_name="${f}"/>`] : [])),
        `<mat:metallicFactor>${o.mf ?? 1}</mat:metallicFactor>`,
        `<mat:roughnessFactor>${o.rf ?? 1}</mat:roughnessFactor>`,
        `<mat:normalMapStyle>${o.style ?? 0}</mat:normalMapStyle>`,
        `<mat:normalScale>${o.ns ?? 1}</mat:normalScale>`,
        `<mat:occlusionStrength>${o.os ?? 1}</mat:occlusionStrength>`,
      ].map((x) => `      ${x}\n`).join(''),
    );
  const model = (o: Parameters<typeof on>[0], images: [string, Uint8Array][]): Uint8Array =>
    vffOf({ materials: [{ name: '금속판', rgb: [120, 120, 120], texture: { file: 'a.png', width: 10, height: 10, avg: [120, 120, 120] }, pbr: { xml: on(o), images } }], root: quad(10, 10, { mat: 0 }) });
  /** 가짜 그림 풀기: 화소는 준 표(그림 크기 → 화소), 굳힌 것은 화소를 그대로 든 바이트 */
  function fakeCanvas(pixels: (bytes: Uint8Array) => [number, number, number]): void {
    vi.stubGlobal('createImageBitmap', async (b: Blob) => ({ width: 1, height: 1, rgb: pixels(new Uint8Array(await b.arrayBuffer())), close: () => undefined }));
    vi.stubGlobal('OffscreenCanvas', class {
      px = new Uint8ClampedArray(4);
      constructor(public width: number, public height: number) {}
      getContext() {
        return {
          clearRect: () => this.px.fill(0),
          drawImage: (b: { rgb: number[] }) => this.px.set([...b.rgb, 255]),
          getImageData: () => ({ data: this.px.slice() }),
          putImageData: (d: { data: Uint8ClampedArray }) => this.px.set(d.data),
        };
      }
      async convertToBlob() {
        return new Blob([this.px as BlobPart]);
      }
    });
  }

  it('그대로 쓸 수 있는 그림은 파일의 바이트 그대로(OpenGL 꼴 법선·거칠기만 있는 재질·가림), 배율은 scale·strength·factor', async () => {
    const [n, r, o] = [shade(2), shade(3), shade(4)];
    const { tris, image, json } = await glbOf(model({ normal: 'n.png', rough: 'r.png', occ: 'o.png', rf: 0.6, ns: 0.5, os: 0.25 }, [['n.png', n], ['r.png', r], ['o.png', o]]));
    const m = tris[0]!.mat;
    expect([m.normalTexture!.scale, m.occlusionTexture!.strength, m.pbrMetallicRoughness.roughnessFactor, m.pbrMetallicRoughness.metallicFactor]).toEqual([0.5, 0.25, 0.6, 0]);
    for (const [tex, want] of [[m.normalTexture, n], [m.pbrMetallicRoughness.metallicRoughnessTexture, r], [m.occlusionTexture, o]] as const) expect(Buffer.from(image(m, tex).data).equals(Buffer.from(want))).toBe(true);
    expect([json.images!.length, !!m.pbrMetallicRoughness.baseColorTexture]).toEqual([4, true]);
  });

  it('거칠기와 금속이 한 그림이면(ORM) 한 번만 넣고, 금속 배율의 기본은 1', async () => {
    const orm = shade(8);
    const { tris, image, json } = await glbOf(model({ rough: 'rm.png', metal: 'rm.png' }, [['rm.png', orm]]));
    const { metallicRoughnessTexture, metallicFactor, roughnessFactor } = tris[0]!.mat.pbrMetallicRoughness;
    expect([metallicFactor, roughnessFactor, json.images!.length]).toEqual([1, undefined, 2]);
    expect(Buffer.from(image(tris[0]!.mat, metallicRoughnessTexture).data).equals(Buffer.from(orm))).toBe(true);
  });

  it('따로인 거칠기(매끈함으로 적은 것)·금속은 초록·파랑 채널 한 장으로, DirectX 꼴 법선은 초록을 뒤집어', async () => {
    const files = new Map<string, [number, number, number]>();
    const [r, m, n] = [shade(3), shade(4), shade(5)];
    files.set(Buffer.from(r).toString('hex'), [11, 40, 12]);
    files.set(Buffer.from(m).toString('hex'), [13, 14, 90]);
    files.set(Buffer.from(n).toString('hex'), [100, 30, 200]);
    fakeCanvas((b) => files.get(Buffer.from(b).toString('hex'))!);
    const { tris, image, r: out } = await glbOf(model({ rough: 'r.png', metal: 'm.png', normal: 'n.png', invert: 1, style: 1, mf: 0.7 }, [['r.png', r], ['m.png', m], ['n.png', n]]));
    const mat = tris[0]!.mat;
    // 거칠기 = 255 − 40, 금속 = 90 · 법선 초록 = 255 − 30
    expect([...image(mat, mat.pbrMetallicRoughness.metallicRoughnessTexture).data]).toEqual([255, 215, 90, 255]);
    expect([...image(mat, mat.normalTexture).data]).toEqual([100, 225, 200, 255]);
    expect([mat.pbrMetallicRoughness.metallicFactor, out.warnings]).toEqual([0.7, undefined]);
  });

  it('금속 그림만 있으면 거칠기 채널은 1, 풀지 못하면 색 무늬만 남기고 알린다', async () => {
    const m = shade(4);
    fakeCanvas(() => [13, 14, 90]);
    const ok = await glbOf(model({ metal: 'm.png' }, [['m.png', m]]));
    expect([...ok.image(ok.tris[0]!.mat, ok.tris[0]!.mat.pbrMetallicRoughness.metallicRoughnessTexture).data]).toEqual([255, 255, 90, 255]);
    vi.unstubAllGlobals();
    vi.stubGlobal('createImageBitmap', async () => Promise.reject(new Error('풀지 못함')));
    const bad = await glbOf(model({ metal: 'm.png', mf: 0.7 }, [['m.png', m]]));
    const mat = bad.tris[0]!.mat.pbrMetallicRoughness;
    expect([!!mat.baseColorTexture, mat.metallicRoughnessTexture, mat.metallicFactor]).toEqual([true, undefined, 0]);
    expect(bad.r.warnings!.map(plainText)).toEqual(['재질의 법선·거칠기·금속 그림 1개는 풀지 못해 넣지 않았습니다']);
  });
});
