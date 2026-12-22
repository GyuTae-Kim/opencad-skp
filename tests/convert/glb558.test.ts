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
import type { SkpMaterialStat } from '../../src/scene';
import { IMAGE, mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';

const INCH = 0.0254;

// ───────────────────────── GLB 읽개 ─────────────────────────

interface Material {
  name?: string;
  pbrMetallicRoughness: { baseColorFactor?: number[]; baseColorTexture?: { index: number }; metallicFactor?: number; roughnessFactor?: number };
  alphaMode?: string;
  doubleSided?: boolean;
}
interface Json {
  asset: { version: string };
  scene: number;
  scenes: { nodes?: number[] }[];
  nodes: { name?: string; mesh?: number; children?: number[]; matrix?: number[]; translation?: number[] }[];
  meshes: { name?: string; primitives: { attributes: Record<string, number>; indices: number; material: number }[] }[];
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
interface Glb {
  json: Json;
  tris: Tri[];
  image(material: Material): { mime: string; data: Uint8Array };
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
      const nrm = p.attributes.NORMAL === undefined ? null : accessor(p.attributes.NORMAL);
      const uv = p.attributes.TEXCOORD_0 === undefined ? null : accessor(p.attributes.TEXCOORD_0);
      for (const o of [nrm, uv]) if (o) expect(o.a.count).toBe(pos.a.count);
      const idx = accessor(p.indices);
      expect([idx.a.count % 3, Math.max(...idx.v) < pos.a.count, idx.v.includes(idx.a.componentType === 5123 ? 0xffff : 0xffffffff)]).toEqual([0, true, false]);
      const mat = json.materials[p.material]!;
      expect(!!uv).toBe(!!mat.pbrMetallicRoughness.baseColorTexture);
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
    image(material) {
      const im = json.images![json.textures![material.pbrMetallicRoughness.baseColorTexture!.index]!.source]!;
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

  it('원근 무늬: 꼭짓점의 무늬 좌표는 나눈 값(u/q, 1 − v/q)이고 휘어 보일 수 있다고 알린다(보통 무늬는 알리지 않음)', async () => {
    const model = (map?: number[]): Model => ({
      materials: [{ name: '사진', rgb: [120, 100, 80], texture: { file: 'photo.png', width: 20, height: 10, avg: [120, 100, 80] } }],
      root: quad(20, 10, { mat: 0, ...(map ? { map } : {}) }),
    });
    const flat = await glbOf(vffOf(model()));
    expect(flat.r.bent).toBeUndefined();
    const { scene, r, tris } = await glbOf(vffOf(model([1, 0, 0.02, 0, 1, 0, 0, 0, 1])));
    const m = scene.meshes[0]!;
    expect(m.uvs!.length).toBe(m.positions.length);
    expect(r.bent).toBe(true);
    for (const t of tris)
      t.p.forEach((p, k) => {
        const i = [0, 1, 2, 3].find((v) => near(p, g(m.positions[3 * v]!, m.positions[3 * v + 1]!, m.positions[3 * v + 2]!), 1e-6))!;
        const q = m.uvs![3 * i + 2]!;
        expect(near(t.uv![k]!, [m.uvs![3 * i]! / q, 1 - m.uvs![3 * i + 1]! / q], 1e-5)).toBe(true);
      });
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
