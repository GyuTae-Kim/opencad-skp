/**
 * 558차: 장면 → GLB(glTF 2.0 이진 한 파일). 순수 셈이고 DOM이 없다 — 무늬 그림은 glbjob.ts가 PNG·JPEG로 갖춰 넘긴다.
 * 근거(직접 읽음): Khronos glTF 2.0 명세(github.com/KhronosGroup/glTF specification/2.0/Specification.adoc).
 *
 * - 단위 m, 오른손 좌표계, Y가 위: SketchUp (x, y, z) 인치 → (x, z, −y) × 0.0254. 뿌리 노드에 돌림을 두지 않고 좌표와 행렬을 모두 바꾼다.
 * - 노드: 그룹·컴포넌트 나무 그대로(이름 = 인스턴스 이름, 없으면 정의 이름). 자리는 윗단계 기준 행렬이고, 명세대로 옮김·돌림·배율로 나눌 수 있을 때만 적는다.
 *   비스듬히 늘어난(전단) 자리는 노드를 윗단계 자리에 두고 꼭짓점에 곱해 적는다.
 * - 그물: 장면은 이미 세계 좌표로 편 것이라 노드 행렬을 거꾸로 곱해 정의 좌표로 돌린다. 같은 정의의 앞 그물과 꼭짓점이 맞으면(32비트 좌표의 어림 안) 그것을 함께 쓴다.
 *   행렬식이 음수인 자리(거울)는 읽는 쪽이 시계 방향을 앞으로 보므로, 장면이 바로잡아 둔 감는 방향을 되돌려 적는다.
 * - 재질: 색은 sRGB → 선형(baseColorFactor), 무늬는 baseColorTexture(sRGB 그림 그대로), 불투명도는 알파와 BLEND, 금속성 0.
 *   무늬 좌표는 그림 왼쪽 위가 (0, 0)이라 v를 1에서 뺀다. 되풀이(REPEAT)가 기본이다.
 *   559차: 거칠기·금속은 한 그림의 초록·파랑 채널(metallicRoughnessTexture), 법선은 접공간 XYZ(초록이 위 — DirectX 꼴은 뒤집은 그림), 가림은 빨강 채널이고
 *   재질에 적힌 배율은 factor·scale·strength로 적는다. 셋 다 선형 값이다. 그림은 glbjob.ts가 mapKeys의 열쇠로 갖춘다. 앞면에만 단다(앱 화면과 같다).
 * - 앞뒤: 뒷면에 다른 재질을 칠한 면은 앞·뒤를 따로(뒤는 거꾸로 감은 삼각형, 둘 다 doubleSided 거짓). 뒷면을 칠하지 않았으면 양면이 앞면 재질이다
 *   (칠하지 않은 뒷면의 스타일 색은 재질이 아니고, 겹친 삼각형을 늘리면 뒷면을 거르지 않는 렌더러에서 얼룩진다).
 * - 모서리 선(559차, 고른 때만): 노드마다 LINES(mode 1) 묶음. 법선이 없는 선은 명세대로 빛을 받지 않아 바탕색 그대로 보인다. 굵기는 규격에 없다(한 화소).
 *   색은 화면의 모서리 색(스타일의 모서리 색·재질별 색·축별 색)이고 색마다 재질 하나다. 부드러운·숨긴 모서리는 화면에서 켜 둔 때만 온다(범위가 정한다).
 * - 넣지 않는 것: 주석, 원근 무늬의 휨(꼭짓점마다 나눈 값만 — bent로 알린다).
 */
import type { IndexRange } from 'opencad-viewer3d';
import type { Mesh3d, Rgba, Scene3d } from 'opencad-viewer3d/types';
import { openingParts } from '../app/tagnodes';
import { readTree, runStops } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';
import type { MeshScope, ObjNames } from '../app/protocol';
import type { SkpTreeInfo } from '../meta';
import { EDGE_COLOR, type SkpMaterialStat } from '../scene';
import { plainMeshName } from './meshjob';

const INCH = 0.0254;
/** 이보다(m) 먼 정의 좌표는 32비트 수로 뭉개지므로 가까운 자리만큼 노드로 옮긴다(해석기가 묶음 원점을 두는 거리와 같다) */
const FAR = 100;
/** 앞 그물을 함께 쓸 때 놓인 자리에서 허용하는 어긋남(m) — 100 m 안 32비트 장면 좌표의 어림보다 조금 크다 */
const SNUG = 5e-5;
/** 함께 쓸 그물을 찾아볼 앞 그물 수(맞지 않는 것이 이어져도 배치 수의 제곱으로 늘지 않게 — 못 찾으면 새로 적을 뿐이다) */
const LOOK_BACK = 8;
/** GLB 길이 칸은 32비트 */
export const GLB_TOO_LARGE = 'GLB 파일이 4GB를 넘어 만들 수 없습니다.';

export interface GlbImage {
  data: Uint8Array;
  mime: 'image/png' | 'image/jpeg';
  /** 투명 화소를 쓰는 그림 */
  alpha: boolean;
}

/**
 * 559차: 그물의 재질 그림 열쇠(images에서 찾는다). 파일의 그림을 그대로 쓸 수 있으면 그 무늬 id라 같은 그림을 두 번 넣지 않는다.
 * 거칠기만 있고 금속성이 0이면 금속 채널(파랑)은 곱해 사라지므로 회색조 그림 그대로, 금속 그림이 따로거나 매끈함(뒤집기) 그림이면 한 장으로 다시 만든다
 */
export function mapKeys(m: Mesh3d): { normal?: string; rough?: string; occlusion?: string } {
  const [r, b] = [m.roughnessTexture, m.metallicTexture];
  const plain = !m.roughnessInvert && r !== undefined && (b === undefined ? !m.metallic : b === r);
  return {
    ...(m.normalTexture !== undefined ? { normal: m.normalFlipY ? `flip|${m.normalTexture}` : m.normalTexture } : {}),
    ...(plain ? { rough: r } : r !== undefined || b !== undefined ? { rough: `mix|${m.roughnessInvert ? 1 : 0}|${r ?? ''}|${b ?? ''}` } : {}),
    ...(m.occlusionTexture !== undefined ? { occlusion: m.occlusionTexture } : {}),
  };
}

export interface GlbOutput {
  data: ArrayBuffer;
  /** 놓인 면의 삼각형 수(앞·뒤로 나눠 적은 것도 한 번) */
  triangles: number;
  /** 적은 모서리 선분 수 */
  segments: number;
  /** 적은 그물(glTF mesh) 수 */
  meshes: number;
  /** 삼각형 안에서 원근이 바뀌는 무늬가 있다(꼭짓점 자리만 맞음) */
  bent: boolean;
}

type V3 = [number, number, number];
interface Piece {
  item: number;
  start: number;
  count: number;
}
/** 노드의 자리(인치, Z가 위): 세계 행렬 앞 세 열과 옮김, 그 역행렬 */
interface Frame {
  /** 열 우선 3×3 + 옮김 */
  m: number[];
  inv: number[];
  det: number;
  /** 가장 큰 축 배율 · 역행렬의 크기 */
  grow: number;
  shrink: number;
}
interface Geo {
  off: V3;
  pos: Float32Array;
  idx: Uint16Array | Uint32Array;
  nrm: Float32Array | null;
  tol: number;
  acc: { pos: number; idx: number; nrm?: number; back?: number; backNrm?: number };
  uvs: { arr: Float32Array; acc: number }[];
}
interface Look {
  front: number;
  back: number;
  /** 앞·뒤에 무늬 좌표를 적나 */
  uv: boolean;
  buv: boolean;
}
/** 노드 좌표의 모서리 묶음(색 하나) */
interface Wire {
  off: V3;
  pos: Float32Array;
  tol: number;
  acc: number;
}

const IDENTITY = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
const len = (m: readonly number[], c: number): number => Math.hypot(m[3 * c]!, m[3 * c + 1]!, m[3 * c + 2]!);
const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** 자리 곱 a · b(3×3 열 셋 + 옮김) */
function compose(a: readonly number[], b: readonly number[]): number[] {
  const out: number[] = [];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) out.push(a[r]! * b[3 * c]! + a[3 + r]! * b[3 * c + 1]! + a[6 + r]! * b[3 * c + 2]! + (c === 3 ? a[9 + r]! : 0));
  return out;
}

function frameOf(m: number[]): Frame {
  const [a, b, c, d, e, f, g, h, i, x, y, z] = m as [number, number, number, number, number, number, number, number, number, number, number, number];
  const det = a * (e * i - h * f) - d * (b * i - h * c) + g * (b * f - e * c);
  const L = [e * i - h * f, h * c - b * i, b * f - e * c, g * f - d * i, a * i - g * c, d * c - a * f, d * h - g * e, g * b - a * h, a * e - d * b].map((v) => v / det);
  const t = [0, 1, 2].map((r) => -(L[r]! * x + L[3 + r]! * y + L[6 + r]! * z));
  return { m, inv: [...L, ...t], det, grow: Math.max(len(m, 0), len(m, 1), len(m, 2)), shrink: Math.hypot(...L) };
}

/** 옮김·돌림·배율로 나눌 수 있는 자리인가(세 축이 서로 곧고 납작하지 않음 — glTF 노드 행렬의 조건) */
function decomposable(m: readonly number[]): boolean {
  if (!m.every(Number.isFinite)) return false;
  const l = [len(m, 0), len(m, 1), len(m, 2)];
  if (!l.every((v) => v > 1e-9)) return false;
  for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) if (Math.abs(m[3 * p]! * m[3 * q]! + m[3 * p + 1]! * m[3 * q + 1]! + m[3 * p + 2]! * m[3 * q + 2]!) > 1e-6 * l[p]! * l[q]!) return false;
  return true;
}

/** 자리 → glTF 노드 칸(Y가 위, m). 제자리면 빈 칸, 옮기기만 했으면 translation */
function placement(m: readonly number[]): { matrix?: number[]; translation?: number[] } {
  const src = [0, 2, 1];
  const sg = [1, 1, -1];
  const tidy = (v: number): number => (Math.abs(v) < 1e-12 ? 0 : v);
  const L = [0, 1, 2].map((c) => [0, 1, 2].map((r) => tidy(sg[r]! * sg[c]! * m[3 * src[c]! + src[r]!]!)));
  const t = [0, 1, 2].map((r) => tidy(sg[r]! * m[9 + src[r]!]! * INCH));
  if (L.every((col, c) => col.every((v, r) => v === (r === c ? 1 : 0)))) return t.some((v) => v) ? { translation: t } : {};
  return { matrix: [...L.flatMap((col) => [...col, 0]), ...t, 1] };
}

/** GLB 버퍼 모으개: 4바이트로 맞춘 조각과 accessor */
class Buffers {
  readonly parts: Uint8Array[] = [];
  readonly views: Record<string, number>[] = [];
  readonly accessors: Record<string, unknown>[] = [];
  length = 0;

  view(a: ArrayBufferView, target?: number): number {
    this.parts.push(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    this.views.push({ buffer: 0, byteOffset: this.length, byteLength: a.byteLength, ...(target ? { target } : {}) });
    this.length += Math.ceil(a.byteLength / 4) * 4;
    return this.views.length - 1;
  }

  vectors(a: Float32Array, n: 2 | 3, bounds = false): number {
    const acc: Record<string, unknown> = { bufferView: this.view(a, 34962), componentType: 5126, count: a.length / n, type: `VEC${n}` };
    if (bounds) {
      const min: V3 = [Infinity, Infinity, Infinity];
      const max: V3 = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < a.length; i++) {
        min[i % 3] = Math.min(min[i % 3]!, a[i]!);
        max[i % 3] = Math.max(max[i % 3]!, a[i]!);
      }
      Object.assign(acc, { min, max });
    }
    return this.accessors.push(acc) - 1;
  }

  indices(a: Uint16Array | Uint32Array): number {
    return this.accessors.push({ bufferView: this.view(a, 34963), componentType: a.BYTES_PER_ELEMENT === 2 ? 5123 : 5125, count: a.length, type: 'SCALAR' }) - 1;
  }
}

const ZERO: V3 = [0, 0, 0];
/** 점들의 상자 가운데(1 m 단위로) */
function middle(pos: ArrayLike<number>): V3 {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pos.length; i++) {
    lo[i % 3] = Math.min(lo[i % 3]!, pos[i]!);
    hi[i % 3] = Math.max(hi[i % 3]!, pos[i]!);
  }
  return lo.map((v, i) => Math.round((v + hi[i]!) / 2)) as V3;
}

const same = (a: Float32Array, b: Float32Array): boolean => a.length === b.length && a.every((v, i) => v === b[i]);
const reversed = <T extends Uint16Array | Uint32Array>(idx: T): T => {
  const out = idx.slice() as T;
  for (let i = 0; i < out.length; i += 3) [out[i + 1], out[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
  return out;
};

/**
 * 장면(파일을 막 열었을 때 보이는 면 — 그림 포함. 559차: scope가 있으면 그 범위) → GLB. images: 무늬 id·mapKeys 열쇠 → 그림(없는 무늬는 평균색).
 * names: 해석기가 붙인 재질 이름의 화면 언어 글
 */
export function sceneToGlb(scene: Scene3d, images: ReadonlyMap<string, GlbImage>, names?: ObjNames, scope?: MeshScope): GlbOutput {
  const buf = new Buffers();
  const unit = mmPerSceneUnit(scene.units) / 1000;
  const gltf = {
    materials: [] as Record<string, unknown>[],
    meshes: [] as Record<string, unknown>[],
    nodes: [] as { name?: string; mesh?: number; children?: number[]; matrix?: number[]; translation?: number[] }[],
    textures: [] as Record<string, number>[],
    images: [] as Record<string, unknown>[],
  };
  let triangles = 0;
  let segments = 0;
  let bent = false;
  const lineAt = scene.meshes.length;
  const primitives = (item: number): number => (item < lineAt ? Math.floor((scene.meshes[item]!.indices?.length ?? 0) / 3) : scene.lines[item - lineAt]!.positions.length / 6);

  // ── 삼각형을 노드마다 나눈다 ──
  const shown = new Map(scope?.parts ?? openingParts(scene));
  const t = readTree(scene);
  const matrix = (scene.meta?.treeInfo as SkpTreeInfo | undefined)?.matrix;
  const own = new Map<number, Piece[]>();
  const put = (node: number, item: number, start: number, end: number): void => {
    if (end <= start) return;
    const list = own.get(node);
    if (list) list.push({ item, start, count: end - start });
    else own.set(node, [{ item, start, count: end - start }]);
    if (item < lineAt) triangles += end - start;
    else segments += end - start;
  };
  const split = t && matrix?.length === 16 * t.count && !t.runsDropped ? t : null;
  if (split) {
    const t = split;
    const stop = runStops(t, scene);
    const at = new Map<number, number>();
    for (let r = 0; r < t.runItem.length; r++) {
      const item = t.runItem[r]!;
      const ranges = shown.get(item);
      if (ranges === undefined) continue;
      const [s, e] = [t.runStart[r]!, stop[r]!];
      if (!ranges) put(t.runNode[r]!, item, s, e);
      else {
        let k = at.get(item) ?? 0;
        while (k < ranges.length && ranges[k]!.start + ranges[k]!.count <= s) k++;
        at.set(item, k);
        for (; k < ranges.length && ranges[k]!.start < e; k++) put(t.runNode[r]!, item, Math.max(s, ranges[k]!.start), Math.min(e, ranges[k]!.start + ranges[k]!.count));
      }
    }
  } else {
    // 나무나 구간이 없는 장면(그룹이 없음·구간 한도를 넘음): 놓인 자리 그대로 한 노드에
    for (const [item, ranges] of shown) for (const r of ranges ?? [{ start: 0, count: primitives(item) } satisfies IndexRange]) put(-1, item, r.start, r.start + r.count);
  }

  // 카메라를 보는 그물의 모서리는 그물에 실려 있다(배치마다 그물이 따로라 노드 하나의 것 — 삼각형 없는 그물도 있어 구간이 아니라 항목의 임자로 찾는다)
  const boards = new Map<number, number[]>();
  if (scope?.edges)
    for (const [item] of scope.parts) {
      const n = Math.floor((scene.meshes[item]?.edges?.length ?? 0) / 6);
      if (!n) continue;
      const node = split ? split.itemOwner[item]! : -1;
      boards.set(node, [...(boards.get(node) ?? []), item]);
      if (!own.has(node)) own.set(node, []);
      segments += n;
    }

  // ── 재질 ──
  const front = new Map<string, SkpMaterialStat>();
  const back = new Map<string, SkpMaterialStat>();
  for (const s of (scene.meta?.materialStats ?? []) as SkpMaterialStat[]) {
    const behind = new Set(s.backMeshIds);
    for (const id of s.meshIds) (behind.has(id) ? back : front).set(id, s);
  }
  // 559차: 숨긴 형상·장면이 다시 보인 숨긴 개체의 그물은 재질 줄에 없다 — 그물 이름의 재질로 찾아 흐린 색이 아니라 재질의 색으로 적는다(doc.ts createDoc과 같은 길)
  const byName = new Map(((scene.meta?.materialStats ?? []) as SkpMaterialStat[]).map((s) => [s.name, s] as const));
  const ghosts = new Set<string>();
  const statOf = (name: string, c: Rgba): SkpMaterialStat => byName.get(name) ?? { name, color: [c[0], c[1], c[2], 1], textured: false, faces: 0, area: 0, meshIds: [] };
  const backs = (scene.meta?.revealBacks ?? {}) as Record<string, string>;
  for (const [item] of shown) {
    const m = scene.meshes[item];
    if (!m || !/^skp-(hidden|reveal)-/.test(m.id)) continue;
    ghosts.add(m.id);
    front.set(m.id, statOf(plainMeshName(m).slice(0, -(m.group ?? '').length - 3), m.color));
    if (backs[m.id] !== undefined && m.backColor) back.set(m.id, statOf(backs[m.id]!, m.backColor));
  }
  const textureAt = new Map<string, number>();
  const texture = (id: string, img: GlbImage): number => {
    let i = textureAt.get(id);
    if (i === undefined) {
      const source = gltf.images.push({ mimeType: img.mime, bufferView: buf.view(img.data) }) - 1;
      textureAt.set(id, (i = gltf.textures.push({ sampler: 0, source }) - 1));
    }
    return i;
  };
  const materialAt = new Map<string, number>();
  const named = (stat: SkpMaterialStat | undefined): string | undefined =>
    names && stat && stat.folder === undefined ? stat.name.replace(/^(?:기본 재질|재질 (\d+))$/, (_, n?: string) => (n === undefined ? names[0] : names[1].replace('{0}', () => n))) : stat?.name;
  const material = (stat: SkpMaterialStat | undefined, color: Rgba, tex: string | undefined, both: boolean, m?: Mesh3d, uv = false): number => {
    const name = named(stat);
    const maps = m && uv ? mapKeys(m) : {};
    const [normal, rough, occlusion] = [maps.normal, maps.rough, maps.occlusion].map((id) => (id !== undefined && images.has(id) ? id : undefined));
    const img = tex === undefined ? undefined : images.get(tex);
    const alpha = Math.min(1, Math.max(0, stat?.opacity ?? color[3]));
    const factor = img ? [1, 1, 1, alpha] : [linear(color[0]), linear(color[1]), linear(color[2]), alpha];
    const key = JSON.stringify([name, factor, img && tex, both, m?.metallic, m?.roughness, normal, normal && m!.normalScale, rough, occlusion, occlusion && m!.occlusionStrength]);
    let i = materialAt.get(key);
    if (i === undefined) {
      // 금속 그림이 있으면 배율의 기본은 1, 없으면 금속이 아니다(거칠기 배율의 기본은 규격도 1)
      const pbr: Record<string, unknown> = { metallicFactor: m?.metallic ?? (rough && m!.metallicTexture !== undefined ? 1 : 0) };
      if (factor.some((v) => v !== 1)) pbr.baseColorFactor = factor;
      if (img) pbr.baseColorTexture = { index: texture(tex!, img) };
      if (m?.roughness !== undefined) pbr.roughnessFactor = m.roughness;
      if (rough) pbr.metallicRoughnessTexture = { index: texture(rough, images.get(rough)!) };
      const out: Record<string, unknown> = { ...(name ? { name } : {}), pbrMetallicRoughness: pbr };
      if (normal) out.normalTexture = { index: texture(normal, images.get(normal)!), ...(m!.normalScale !== undefined ? { scale: m!.normalScale } : {}) };
      if (occlusion) out.occlusionTexture = { index: texture(occlusion, images.get(occlusion)!), ...(m!.occlusionStrength !== undefined ? { strength: m!.occlusionStrength } : {}) };
      if (alpha < 1 || img?.alpha) out.alphaMode = 'BLEND';
      if (both) out.doubleSided = true;
      materialAt.set(key, (i = gltf.materials.push(out) - 1));
    }
    return i;
  };
  const looks = new Map<number, Look>();
  const look = (item: number): Look => {
    let l = looks.get(item);
    if (!l) {
      const m = scene.meshes[item]!;
      const behind = back.get(m.id);
      const two = !!m.backColor && (!!behind || !!m.backTexture);
      const tex = m.texture !== undefined && !!m.uvs && images.has(m.texture);
      const uv = tex || (!!m.uvs && Object.values(mapKeys(m)).some((id) => images.has(id)));
      const buv = two && m.backTexture !== undefined && !!(m.backUvs ?? m.uvs) && images.has(m.backTexture);
      const stat = front.get(m.id);
      const [color, backColor] = ghosts.has(m.id) ? [stat!.color, behind?.color ?? m.backColor] : [m.color, m.backColor];
      l = { front: material(stat, color, tex ? m.texture : undefined, !two, m, uv), back: two ? material(behind ?? stat, backColor!, buv ? m.backTexture : undefined, false) : -1, uv, buv };
      looks.set(item, l);
    }
    return l;
  };

  const k = unit / INCH;
  /** 장면의 점(묶음 원점 o 기준) → 노드 좌표(m, Y가 위)를 out[to]부터 적고, 가장 큰 좌표를 돌려준다 */
  const local = ({ inv: V }: Frame, P: Float32Array, at: number, o: readonly number[], out: Float64Array | number[], to: number): number => {
    const x = k * (P[at]! + o[0]!), y = k * (P[at + 1]! + o[1]!), z = k * (P[at + 2]! + o[2]!);
    const X = (V[0]! * x + V[3]! * y + V[6]! * z + V[9]!) * INCH;
    const Y = (V[1]! * x + V[4]! * y + V[7]! * z + V[10]!) * INCH;
    const Z = (V[2]! * x + V[5]! * y + V[8]! * z + V[11]!) * INCH;
    out[to] = X;
    out[to + 1] = Z;
    out[to + 2] = 0 - Y;
    return Math.max(Math.abs(X), Math.abs(Y), Math.abs(Z));
  };

  // ── 그물 ──
  /** 이어 칠한 면이 있나(없으면 법선을 적지 않는다 — 명세가 평평한 법선으로 정한다. 장면은 이어 칠한 것과 한 묶음이면 평평한 면에도 법선을 단다) */
  const smooth = (p: Piece): boolean => {
    const { positions: P, normals: N, indices: I } = scene.meshes[p.item]!;
    if (!N || !I) return false;
    for (let k = 3 * p.start; k < 3 * (p.start + p.count); k += 3) {
      const a = 3 * I[k]!, b = 3 * I[k + 1]!, c = 3 * I[k + 2]!;
      const ux = P[b]! - P[a]!, uy = P[b + 1]! - P[a + 1]!, uz = P[b + 2]! - P[a + 2]!;
      const vx = P[c]! - P[a]!, vy = P[c + 1]! - P[a + 1]!, vz = P[c + 2]! - P[a + 2]!;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      const l = Math.sqrt(x * x + y * y + z * z);
      if (!(l > 0)) continue;
      for (let j = 0; j < 3; j++) {
        const i = 3 * I[k + j]!;
        if (x * N[i]! + y * N[i + 1]! + z * N[i + 2]! < 0.99999 * l) return true;
      }
    }
    return false;
  };
  const geos = new Map<string, Geo[]>();
  const uvAcc = (g: Geo, arr: Float32Array): number => {
    const hit = g.uvs.slice(-LOOK_BACK).find((u) => same(u.arr, arr));
    if (hit) return hit.acc;
    g.uvs.push({ arr, acc: buf.vectors(arr, 2) });
    return g.uvs[g.uvs.length - 1]!.acc;
  };

  /** 같은 재질의 조각들 → 그 노드 좌표의 그물(같은 정의의 앞 그물과 맞으면 그것)과 무늬 좌표 */
  const shape = (def: number, list: Piece[], f: Frame, curved: boolean, l: Look): { g: Geo; uv?: number; buv?: number } => {
    const maps = list.map((p) => {
      const m = scene.meshes[p.item]!;
      const I = m.indices!.subarray(3 * p.start, 3 * (p.start + p.count));
      let lo = Infinity;
      let hi = 0;
      for (const i of I) {
        if (i < lo) lo = i;
        if (i > hi) hi = i;
      }
      const map = new Int32Array(hi - lo + 1);
      for (const i of I) map[i - lo] = 1;
      return { m, I, lo, map };
    });
    let nv = 0;
    for (const { map } of maps) for (let i = 0; i < map.length; i++) map[i] = map[i] ? nv++ : -1;
    const nt = list.reduce((n, p) => n + p.count, 0);
    const pos = new Float64Array(3 * nv);
    const idx = nv <= 65535 ? new Uint16Array(3 * nt) : new Uint32Array(3 * nt);
    const nrm = curved ? new Float32Array(3 * nv) : null;
    const uv = l.uv ? new Float32Array(2 * nv) : null;
    const buv = l.buv ? new Float32Array(2 * nv) : null;
    let stored = 0;
    let n = 0;
    let far = 0;
    const L = f.m;
    /** 무늬 좌표를 옮긴다(원근 무늬 3값은 q로 나눔, v는 위아래를 뒤집음) */
    const flat = (src: Mesh3d['uvs'], dst: Float32Array | null, nm: number, I: Uint32Array, lo: number, map: Int32Array): void => {
      if (!src || !dst) return;
      const st = src.length === 3 * nm ? 3 : 2;
      for (let i = 0; i < map.length; i++) {
        const to = map[i]!;
        if (to < 0) continue;
        const at = (lo + i) * st;
        const q = st === 3 ? src[at + 2]! || 1 : 1;
        dst[2 * to] = src[at]! / q;
        dst[2 * to + 1] = 1 - src[at + 1]! / q;
      }
      if (st === 3)
        for (let i = 0; i < I.length && !bent; i += 3) {
          const a = src[3 * I[i]! + 2]!, b = src[3 * I[i + 1]! + 2]!, c = src[3 * I[i + 2]! + 2]!;
          bent = Math.max(a, b, c) - Math.min(a, b, c) > 1e-5 * Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
        }
    };
    for (const { m, I, lo, map } of maps) {
      const { positions: P, normals: N } = m;
      const o = m.origin ?? ZERO;
      flat(m.uvs, uv, P.length / 3, I, lo, map);
      flat(m.backUvs ?? m.uvs, buv, P.length / 3, I, lo, map);
      for (let i = 0; i < map.length; i++) {
        const to = 3 * map[i]!;
        if (to < 0) continue;
        const at = 3 * (lo + i);
        stored = Math.max(stored, Math.abs(P[at]!), Math.abs(P[at + 1]!), Math.abs(P[at + 2]!));
        far = Math.max(far, local(f, P, at, o, pos, to));
        if (!nrm || !N) continue;
        // 법선은 역전치로 옮기므로 거꾸로는 전치를 곱한다
        const a = N[at]!, b = N[at + 1]!, c = N[at + 2]!;
        const nx = L[0]! * a + L[1]! * b + L[2]! * c, ny = L[3]! * a + L[4]! * b + L[5]! * c, nz = L[6]! * a + L[7]! * b + L[8]! * c;
        const h = Math.sqrt(nx * nx + ny * ny + nz * nz);
        nrm[to] = h > 0 ? nx / h : 0;
        nrm[to + 1] = h > 0 ? nz / h : 1;
        nrm[to + 2] = h > 0 ? 0 - ny / h : 0;
      }
      // 거울 자리(행렬식 < 0)는 감는 방향을 되돌린다
      const [j1, j2] = f.det < 0 ? [2, 1] : [1, 2];
      for (let i = 0; i < I.length; i += 3) {
        idx[n++] = map[I[i]! - lo]!;
        idx[n++] = map[I[i + j1]! - lo]!;
        idx[n++] = map[I[i + j2]! - lo]!;
      }
    }
    // 32비트 장면 좌표의 어림이 이 노드 좌표에서 얼마인지(m)
    const err = unit * 6e-8 * stored * 1.8;
    const tol = 2 * (err * f.shrink + 1.2e-7 * far);
    const key = `${def}|${nv}|${nt}|${curved}`;
    const before = def < 0 ? [] : (geos.get(key) ?? []);
    let g = before.find((a) => a.tol * f.grow <= Math.max(SNUG, 8 * err) && idx.every((v, i) => v === a.idx[i]) && pos.every((v, i) => Math.abs(a.pos[i]! + a.off[i % 3]! - v) <= a.tol + tol));
    if (!g) {
      const off: V3 = far > FAR ? middle(pos) : [0, 0, 0];
      const small = Float32Array.from(pos, (v, i) => v - off[i % 3]!);
      g = { off, pos: small, idx, nrm, tol, acc: { pos: buf.vectors(small, 3, true), idx: buf.indices(idx), ...(nrm ? { nrm: buf.vectors(nrm, 3) } : {}) }, uvs: [] };
      if (def >= 0) geos.set(key, [...before.slice(1 - LOOK_BACK), g]);
    }
    return { g, ...(uv ? { uv: uvAcc(g, uv) } : {}), ...(buv ? { buv: uvAcc(g, buv) } : {}) };
  };

  // ── 모서리 선 ──
  const edgeMaterials = new Map<string, number>();
  const edgeMaterial = (c: Rgba): number => {
    const key = c.join();
    let i = edgeMaterials.get(key);
    if (i === undefined) {
      const name = names?.[2] ?? '모서리';
      i = gltf.materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [linear(c[0]), linear(c[1]), linear(c[2]), c[3]], metallicFactor: 0 }, ...(c[3] < 1 ? { alphaMode: 'BLEND' } : {}) }) - 1;
      edgeMaterials.set(key, i);
    }
    return i;
  };
  const boardColor = scene.lines.find((l) => /^skp-(?:reveal-)?edges-/.test(l.id))?.color ?? EDGE_COLOR;
  const wires = new Map<string, Wire[]>();
  /** 노드에 바로 든 모서리: 색 → 노드 좌표의 선분(같은 정의의 앞 묶음과 맞으면 그것을 함께 쓴다) */
  const wire = (def: number, pieces: readonly Piece[], cards: readonly number[], f: Frame): { off: V3; prim: Record<string, unknown> }[] => {
    const byColor = new Map<string, { color: Rgba; pos: number[]; far: number; stored: number }>();
    const add = (P: Float32Array, o: readonly number[], start: number, count: number, color: Rgba): void => {
      let g = byColor.get(color.join());
      if (!g) byColor.set(color.join(), (g = { color, pos: [], far: 0, stored: 0 }));
      for (let at = 6 * start; at < 6 * (start + count); at += 3) {
        g.stored = Math.max(g.stored, Math.abs(P[at]!), Math.abs(P[at + 1]!), Math.abs(P[at + 2]!));
        g.far = Math.max(g.far, local(f, P, at, o, g.pos, g.pos.length));
      }
    };
    for (const p of pieces) {
      const { positions, colors: C, color = EDGE_COLOR, origin = ZERO } = scene.lines[p.item - lineAt]!;
      if (!C) add(positions, origin, p.start, p.count, color);
      else
        for (let s = p.start, e = s + 1; s < p.start + p.count; s = e++) {
          // 이어진 같은 색 선분은 한 번에(두 끝의 색은 같다 — scene.ts paintEdges)
          while (e < p.start + p.count && [0, 1, 2, 3].every((c) => C[8 * e + c] === C[8 * s + c])) e++;
          add(positions, origin, s, e - s, [C[8 * s]!, C[8 * s + 1]!, C[8 * s + 2]!, C[8 * s + 3]!]);
        }
    }
    for (const item of cards) {
      const m = scene.meshes[item]!;
      add(m.edges!, m.origin ?? ZERO, 0, Math.floor(m.edges!.length / 6), boardColor);
    }
    return [...byColor.values()].map(({ color, pos, far, stored }) => {
      const err = unit * 6e-8 * stored * 1.8;
      const tol = 2 * (err * f.shrink + 1.2e-7 * far);
      const key = `${def}|${pos.length}`;
      const before = def < 0 ? [] : (wires.get(key) ?? []);
      let w = before.find((a) => a.tol * f.grow <= Math.max(SNUG, 8 * err) && pos.every((v, i) => Math.abs(a.pos[i]! + a.off[i % 3]! - v) <= a.tol + tol));
      if (!w) {
        const off = far > FAR ? middle(pos) : ([0, 0, 0] as V3);
        const small = Float32Array.from(pos, (v, i) => v - off[i % 3]!);
        w = { off, pos: small, tol, acc: buf.vectors(small, 3, true) };
        if (def >= 0) wires.set(key, [...before.slice(1 - LOOK_BACK), w]);
      }
      return { off: w.off, prim: { attributes: { POSITION: w.acc }, mode: 1, material: edgeMaterial(color) } };
    });
  };

  const meshAt = new Map<string, number>();
  /** 노드에 바로 든 삼각형과 모서리를 적는다 */
  const fill = (node: (typeof gltf.nodes)[number], def: number, all: Piece[], f: Frame, name: string, cards: readonly number[] = []): void => {
    const groups = new Map<string, { list: Piece[]; curved: boolean; l: Look }>();
    const pieces = all.filter((p) => p.item < lineAt);
    for (const p of pieces) {
      const l = look(p.item);
      const curved = smooth(p);
      const key = `${l.front}|${l.back}|${l.uv}|${l.buv}|${curved}`;
      const g = groups.get(key);
      if (g) g.list.push(p);
      else groups.set(key, { list: [p], curved, l });
    }
    // 옮긴 거리가 같은 것끼리 한 그물
    const sets = new Map<string, { off: V3; prims: Record<string, unknown>[] }>();
    for (const { list, curved, l } of groups.values()) {
      const { g, uv, buv } = shape(def, list, f, curved, l);
      const a = g.acc;
      const set = sets.get(String(g.off)) ?? { off: g.off, prims: [] };
      sets.set(String(g.off), set);
      set.prims.push({ attributes: { POSITION: a.pos, ...(a.nrm !== undefined ? { NORMAL: a.nrm } : {}), ...(uv !== undefined ? { TEXCOORD_0: uv } : {}) }, indices: a.idx, material: l.front });
      if (l.back < 0) continue;
      a.back ??= buf.indices(reversed(g.idx));
      if (g.nrm) a.backNrm ??= buf.vectors(g.nrm.map((v) => 0 - v), 3);
      set.prims.push({ attributes: { POSITION: a.pos, ...(a.backNrm !== undefined ? { NORMAL: a.backNrm } : {}), ...(buv !== undefined ? { TEXCOORD_0: buv } : {}) }, indices: a.back, material: l.back });
    }
    if (cards.length || pieces.length < all.length)
      for (const { off, prim } of wire(def, all.filter((p) => p.item >= lineAt), cards, f)) {
        const set = sets.get(String(off)) ?? { off, prims: [] };
        sets.set(String(off), set);
        set.prims.push(prim);
      }
    for (const { off, prims } of sets.values()) {
      const key = JSON.stringify(prims);
      let mesh = meshAt.get(key);
      if (mesh === undefined) meshAt.set(key, (mesh = gltf.meshes.push({ ...(name ? { name } : {}), primitives: prims }) - 1));
      if (off.some((v) => v)) (node.children ??= []).push(gltf.nodes.push({ translation: off, mesh }) - 1);
      else node.mesh = mesh;
    }
  };

  // ── 노드(윗단계가 먼저 온다) ──
  const tops: number[] = [];
  const loose = own.get(-1);
  if (loose) {
    const node: (typeof gltf.nodes)[number] = scene.name ? { name: scene.name } : {};
    tops.push(gltf.nodes.push(node) - 1);
    fill(node, -1, loose, frameOf(IDENTITY), scene.name, boards.get(-1));
  }
  if (t && matrix) {
    const keep = new Uint8Array(t.count);
    for (let i = t.count - 1; i >= 0; i--) {
      if (own.has(i)) keep[i] = 1;
      if (keep[i] && t.parent[i]! >= 0) keep[t.parent[i]!] = 1;
    }
    const world = new Map<number, number[]>();
    const frames = new Map<number, Frame>();
    const at = new Map<number, number>();
    for (let i = 0; i < t.count; i++) {
      if (!keep[i]) continue;
      const M = matrix.subarray(16 * i, 16 * i + 16);
      // 끝 칸(w)이 1이 아니면 나눈다(해석기 scene.ts put과 같은 뜻)
      const local = [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14].map((k) => M[k]! / (M[15] || 1));
      const up = t.parent[i]!;
      const upFrame = frames.get(up) ?? frameOf(IDENTITY);
      const upWorld = world.get(up) ?? IDENTITY;
      const w = compose(upWorld, local);
      world.set(i, w);
      const rel = upFrame.m === upWorld || up < 0 ? local : compose(upFrame.inv, w);
      const ok = decomposable(rel);
      const f = ok ? frameOf(w) : upFrame;
      frames.set(i, f);
      const def = t.definitionNames[t.definition[i]!] ?? '';
      const name = t.names[i] || def;
      const node: (typeof gltf.nodes)[number] = { ...(name ? { name } : {}), ...(ok ? placement(rel) : {}) };
      const k = gltf.nodes.push(node) - 1;
      at.set(i, k);
      if (up < 0) tops.push(k);
      else (gltf.nodes[at.get(up)!]!.children ??= []).push(k);
      const mine = own.get(i);
      if (mine) fill(node, t.definition[i]!, mine, f, def, boards.get(i));
    }
  }

  // ── 묶기 ──
  const body = {
    asset: { version: '2.0', generator: 'OpenCAD SketchUp viewer' },
    scene: 0,
    scenes: [{ ...(scene.name ? { name: scene.name } : {}), ...(tops.length ? { nodes: tops } : {}) }],
    nodes: gltf.nodes,
    meshes: gltf.meshes,
    materials: gltf.materials,
    accessors: buf.accessors,
    bufferViews: buf.views,
    buffers: [{ byteLength: buf.length }],
    ...(gltf.textures.length ? { textures: gltf.textures, images: gltf.images, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }] } : {}),
  };
  const json = new TextEncoder().encode(JSON.stringify(body));
  const jsonLength = Math.ceil(json.length / 4) * 4;
  const total = 12 + 8 + jsonLength + 8 + buf.length;
  if (total > 0xffffffff) throw new Error(GLB_TOO_LARGE);
  const data = new ArrayBuffer(total);
  const dv = new DataView(data);
  const out = new Uint8Array(data);
  [0x46546c67, 2, total, jsonLength, 0x4e4f534a].forEach((v, i) => dv.setUint32(4 * i, v, true));
  out.fill(0x20, 20, 20 + jsonLength);
  out.set(json, 20);
  dv.setUint32(20 + jsonLength, buf.length, true);
  dv.setUint32(24 + jsonLength, 0x004e4942, true);
  buf.parts.forEach((p, i) => out.set(p, 28 + jsonLength + buf.views[i]!.byteOffset!));
  return { data, triangles, segments, meshes: gltf.meshes.length, bent };
}
