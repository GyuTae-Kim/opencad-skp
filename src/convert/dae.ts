/**
 * 635차: 고친 가구의 장면 → COLLADA 1.4.1(.dae) 한 파일(순수 셈, DOM 없음) — 앱에서 고친 가구를 설계한 사람의 SketchUp에서 열게 한다. 해석 워커가 부르고(backjob.ts), 지은 파일은 daeread.ts가 다시 풀어 장면과 견준 다음에만 나간다.
 * 전에는 앱에서 크기 · 벽 · 구멍 · 이음까지 고쳐도 SketchUp 파일은 옛것이라 같은 일을 손으로 다시 했다. SKP를 직접 쓰지는 않는다.
 *
 * 근거(직접 읽음): SketchUp 도움말 「Importing and Exporting COLLADA Files」(COLLADA 1.4를 가져온다 · 1.4.1에 맞는지 검사하고 맞지 않으면 그래도 가져올지 묻는다 · 한 평면의 면을 합치는 칸이 처음부터 켜져 있다), Khronos의 COLLADA 1.4.1 스키마
 *
 * - 단위 인치, Z가 위: 모형의 좌표를 그대로 적고 unit과 up_axis로 말한다. 원점과 축은 처음 모형의 것이라 같은 자리에 겹쳐진다
 * - 나무: 그룹은 node, 컴포넌트는 library_nodes의 정의 하나와 instance_node다. 모양과 재질, 속의 자리가 모두 같은 것만 한 정의를 쓴다(허용 0.01 mm). 고쳐서 달라진 것은 「이름#1」로 나뉜다
 * - 축: 고치지 않은 것은 처음 배치 그대로다. 고친 부품은 제 상자의 처음 귀가 처음 자리를 지키게 배치를 옮긴다: 똑같이 늘어난 선반 셋이 그대로 한 컴포넌트다. 더한 부품은 제 상자의 귀와 가장 긴 변을 축으로 한다
 * - 면: 세모를 도로 이어 면의 둘레로 적는다(polygons의 p). 구멍이 있거나 오목해서 첫 꼭짓점에서 다 보이지 않는 면은 조각으로 나눠 적고(fans.ts — 구멍을 적는 자리(ph · h)를 버리거나 오목한 데를 덮는 읽기가 있다) 그 수를 말한다. 나눈 금은 모서리로 적지 않는다. SketchUp의 가져오기는 처음부터 한 평면의 면을 합치므로(위 도움말) 그 금을 지운다. 고리로 잇지 못한 면만 세모로 적고 그 수를 말한다. 거울로 놓은 것은 정의의 좌표에서 감는 방향을 되돌린다
 * - 모서리: 보이는 모서리는 lines로. 부드러운 모서리로 이어진 면은 꼭짓점의 법선을 함께 써 둥글게 적는다
 * - 재질: 이름 · 색 · 불투명도. 칠하지 않은 면에는 재질을 적지 않는다. 뒷면의 재질은 담지 않고 그 수를 말한다
 * - 무늬(638차): 그림 파일은 곁에 두고(library_images) 꼭짓점마다 무늬의 좌표를 적는다. 좌표의 시작은 그림의 왼쪽 아래다(장면의 것 그대로). 한 면의 좌표는 일차식이라 가장 넓은 세모에서 내고, 원근으로 비튼 면은 세모마다 적는다. 컴포넌트를 함께 쓰는지도 무늬의 자리까지 본다
 * - 이름: XML에 쓸 수 없는 글자만 바꾼다. 스키마의 이름(NCName)은 띄어쓰기와 괄호를 받지 않으므로, 사람이 고르면 그것도 _로 바꾼다
 * - 일의 양: 삼각형의 수와, 같은 정의를 쓴 자리의 수 × 그 정의의 서로 다른 모양의 수(다르면 첫 점에서 멈춘다)
 */
import type { Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import type { SceneParts } from '../app/protocol';
import { readFaceIndex } from '../app/faces';
import type { TreeView } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';
import type { SkpTreeInfo } from '../meta';
import type { SkpMaterialStat } from '../scene';
import { areaOf, cross, dot, frameOf, rings, unit, Weld } from './outline';
import type { P2 } from './dxf';
import { pieces, runTree, type V3 } from './remesh';
import { plainMeshName } from './meshjob';
import { fanned, fansOf } from './fans';
import { printed, printOf } from './skin';

/** 같은 것으로 볼 어긋남과, 한 점으로 볼 거리(인치): 0.01 mm. SketchUp이 한 점으로 보는 0.001인치보다 작다 */
export const SAME = 0.01 / 25.4;
/** 이보다(인치) 먼 데에 그룹 없이 놓인 것은 가까운 자리만큼 배치로 옮긴다(100 m) */
const FAR = 3937;

/** 재질 하나. 칠하지 않은 면은 재질이 없다(null) */
export interface Paint { name: string; color: readonly [number, number, number]; alpha: number; textured: boolean; /** 담을 무늬 그림 */ pic?: string }
/** 노드 하나에 바로 든 것(세계 좌표, 인치). tris: 아홉 수씩, paint: 삼각형마다의 재질, face: 삼각형마다의 면, lines: 여섯 수씩 */
export interface Lump { tris: number[]; paint: (Paint | null)[]; face: number[]; lines: number[]; soft: number[]; back: number; /** 638차: 담을 무늬가 있는 삼각형 → 세 꼭짓점의 무늬 좌표(여섯 수) */ uv?: Map<number, number[]> }
/** 장면에서 읽은 것: 노드(−1이면 그룹 없이 놓인 형상) → 든 것, 배치 행렬(세계, 열 셋과 옮김) */
export interface Taken { tree: TreeView | null; lumps: Map<number, Lump>; /** 보이는 면 없이 모서리만 든 것 */ wires: number; world: (readonly number[])[]; local: (readonly number[])[]; /** 배치를 모르는 장면이다 */ flat: boolean }

const IDENTITY: readonly number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];
/** 자리 곱 a · b */
export function compose(a: readonly number[], b: readonly number[]): number[] {
  const out: number[] = [];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) out.push(a[r]! * b[3 * c]! + a[3 + r]! * b[3 * c + 1]! + a[6 + r]! * b[3 * c + 2]! + (c === 3 ? a[9 + r]! : 0));
  return out;
}
export const detOf = (m: readonly number[]): number => m[0]! * (m[4]! * m[8]! - m[7]! * m[5]!) - m[3]! * (m[1]! * m[8]! - m[7]! * m[2]!) + m[6]! * (m[1]! * m[5]! - m[4]! * m[2]!);
export const apply = (m: readonly number[], [x, y, z]: V3): V3 => [m[0]! * x + m[3]! * y + m[6]! * z + m[9]!, m[1]! * x + m[4]! * y + m[7]! * z + m[10]!, m[2]! * x + m[5]! * y + m[8]! * z + m[11]!];
export function inverse(m: readonly number[]): number[] {
  const d = detOf(m);
  const [a, b, c, e, f, g, h, i, j] = m as unknown as [number, number, number, number, number, number, number, number, number];
  const L = [f * j - i * g, i * c - b * j, b * g - f * c, h * g - e * j, a * j - h * c, e * c - a * g, e * i - h * f, h * b - a * i, a * f - e * b].map((v) => v / d);
  return [...L, ...[0, 1, 2].map((r) => 0 - (L[r]! * m[9]! + L[3 + r]! * m[10]! + L[6 + r]! * m[11]!))];
}
/** 그 자리가 길이를 가장 크게 늘리는 몫의 어림 */
const grow = (m: readonly number[]): number => Math.max(Math.hypot(m[0]!, m[1]!, m[2]!), Math.hypot(m[3]!, m[4]!, m[5]!), Math.hypot(m[6]!, m[7]!, m[8]!));

/** 그물마다의 앞면 재질과, 뒷면이 다른가 */
function paintsOf(scene: Scene3d, pics?: ReadonlyMap<string, unknown>): { front(m: Mesh3d): Paint | null; back(m: Mesh3d): boolean } {
  const stats = (scene.meta?.materialStats ?? []) as SkpMaterialStat[];
  const [front, back, byName] = [new Map<string, SkpMaterialStat>(), new Set<string>(), new Map(stats.map((s) => [s.name, s] as const))];
  for (const s of stats) { const behind = new Set(s.backMeshIds); for (const id of s.meshIds) if (behind.has(id)) back.add(id); else front.set(id, s); }
  const made = new Map<string, Paint | null>();
  return {
    front: (m) => {
      const had = made.get(m.id);
      if (had !== undefined) return had;
      const s = front.get(m.id) ?? byName.get(plainMeshName(m).slice(0, -(m.group ?? '').length - 3));
      // 해석기가 붙인 이름(재질 없음)은 재질이 아니다
      const bare = !s || (s.folder === undefined && s.name === '기본 재질');
      const c = s?.color ?? m.color;
      const paint = bare ? null : { name: s.name, color: [c[0], c[1], c[2]] as const, alpha: Math.min(1, Math.max(0, s.opacity ?? c[3])), textured: s.textured, ...(m.texture !== undefined && m.uvs?.length && pics?.has(m.texture) ? { pic: m.texture } : {}) };
      made.set(m.id, paint);
      return paint;
    },
    back: (m) => !!m.backColor && (back.has(m.id) || !!m.backTexture),
  };
}

/** 그물의 꼭짓점마다의 무늬 좌표. 원근 무늬의 세 값은 나눈다 */
function texAt({ uvs, uvTransform: [su, sv, ou, ov] = [1, 1, 0, 0], positions }: Mesh3d): (i: number) => P2 {
  const src = uvs!;
  const st = src.length / (positions.length / 3);
  const k = src instanceof Int16Array ? 1 / 32767 : src instanceof Uint16Array ? 1 / 65535 : 1;
  return (i) => { const q = st === 3 ? src[st * i + 2]! || 1 : 1; return [(src[st * i]! * k * su + ou) / q, (src[st * i + 1]! * k * sv + ov) / q]; };
}
/** 장면의 범위를 노드마다 나눠 읽는다 */
export function takeScene(scene: Scene3d, parts: SceneParts, pics?: ReadonlyMap<string, unknown>): Taken {
  const tree = runTree(scene);
  const matrix = (scene.meta?.treeInfo as SkpTreeInfo | undefined)?.matrix;
  const k = mmPerSceneUnit(scene.units) / 25.4;
  const index = readFaceIndex(scene);
  const paints = paintsOf(scene, pics);
  const lumps = new Map<number, Lump>();
  const lone = new Set<number>();
  const nm = scene.meshes.length;
  let face = 0;
  // 모서리는 범위에 없어도(표와 도면은 면만 본다) 보이는 면이 든 그룹의 것을 모두 적는다
  const meshes = parts.filter(([item]) => item < nm);
  const wires = scene.lines.flatMap((l, i): SceneParts => (/^skp-(edges|soft)-/.test(l.id) ? [[nm + i, null]] : []));
  for (const [item, list] of [...pieces(scene, tree, meshes), ...pieces(scene, tree, wires)]) for (const { node, start, count } of list) {
    let l = lumps.get(node);
    if (!l && item >= nm) { lone.add(node); continue; }
    if (!l) lumps.set(node, (l = { tris: [], paint: [], face: [], lines: [], soft: [], back: 0 }));
    if (item >= nm) {
      const { id, positions: P, origin: o = [0, 0, 0] } = scene.lines[item - nm]!;
      const to = id.startsWith('skp-soft-') ? l!.soft : l!.lines;
      for (let i = 6 * start; i < 6 * (start + count); i++) to.push(k * (P[i]! + o[i % 3]!));
      continue;
    }
    const m = scene.meshes[item]!;
    const { positions: P, indices: I, origin: o = [0, 0, 0] } = m;
    const runs = index.faceRuns[item];
    const [paint, back] = [paints.front(m), paints.back(m)];
    const tex = paint?.pic === undefined ? null : texAt(m);
    let [at, last] = [0, -2];
    for (let t = start; t < start + count; t++) {
      if (runs) while (at + 1 < runs.length && runs[at + 1]! <= t) at++;
      const own = runs ? at : t;
      if (own !== last) { face++; if (back) l!.back++; }
      last = own;
      for (let c = 0; c < 3; c++) { const v = 3 * (I ? I[3 * t + c]! : 3 * t + c); for (let x = 0; x < 3; x++) l!.tris.push(k * (P[v + x]! + o[x]!)); }
      if (tex) (l!.uv ??= new Map()).set(l!.face.length, [0, 1, 2].flatMap((c) => tex(I ? I[3 * t + c]! : 3 * t + c)));
      l!.paint.push(paint);
      l!.face.push(face);
    }
  }
  const [world, local]: [number[][], number[][]] = [[], []];
  if (tree) for (let i = 0; i < tree.count; i++) {
    const M = matrix?.length === 16 * tree.count ? matrix.subarray(16 * i, 16 * i + 16) : null;
    // 끝 칸(w)이 1이 아니면 나눈다(해석기 scene.ts put과 같은 뜻)
    const own = M ? [0, 1, 2, 4, 5, 6, 8, 9, 10, 12, 13, 14].map((c) => M[c]! / (M[15] || 1)) : [...IDENTITY];
    local.push(own);
    world.push(tree.parent[i]! >= 0 ? compose(world[tree.parent[i]!]!, own) : own);
  }
  return { tree, lumps, wires: lone.size, world, local, flat: !tree || matrix?.length !== 16 * tree.count };
}

/** 두 노드에 든 것이 같은가: 점이 같은 자리에 있고 넓이가 같다. 삼각형을 나눈 법이나 차례는 보지 않는다 */
export function sameLump(a: Lump | undefined, b: Lump | undefined): boolean {
  if (!a || !b) return a === b;
  if (a.tris.length === b.tris.length && a.tris.every((v, i) => Math.abs(v - b.tris[i]!) < 1e-6)) return true;
  if (Math.abs(spread(a.tris) - spread(b.tris)) > 1e-6 * spread(a.tris) + 1e-4) return false;
  const on = (x: readonly number[], y: readonly number[]): boolean => { const w = new Weld(SAME); for (let i = 0; i < x.length; i += 3) w.id([x[i]!, x[i + 1]!, x[i + 2]!]); for (let i = 0; i < y.length; i += 3) if (w.id([y[i]!, y[i + 1]!, y[i + 2]!], false) < 0) return false; return true; };
  return on(a.tris, b.tris) && on(b.tris, a.tris);
}
const corner = (t: readonly number[], i: number): V3 => [t[i]!, t[i + 1]!, t[i + 2]!];
/** 삼각형들의 넓이의 합 */
export function spread(t: readonly number[]): number {
  let s = 0;
  for (let i = 0; i < t.length; i += 9) { const [a, b, c] = [corner(t, i), corner(t, i + 3), corner(t, i + 6)]; s += Math.hypot(...cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])) / 2; }
  return s;
}

/** 같은 무늬로 볼 어긋남(무늬 한 장의 몫) */
export const SLIP = 2e-3;
/** 그 삼각형들(한 면)의 무늬: 자리 → 좌표. 한 식으로 되지 않으면(원근으로 비튼 것) bent. 식을 얻지 못하게 가는 면은 그 꼭짓점의 한 점으로 칠한다 */
function uvOf(list: readonly number[], l: Lump, n: V3): ((p: V3) => P2) | 'bent' {
  let best: { area: number; k: number } | null = null;
  const at = (k: number): [V3, V3, V3] => [0, 3, 6].map((c) => corner(l.tris, 9 * k + c)) as [V3, V3, V3];
  for (const k of list) { const [a, b, c] = at(k); const area = Math.hypot(...cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]])); if (l.uv?.has(k) && area > (best?.area ?? 0)) best = { area, k }; }
  const own = l.uv!.get(best?.k ?? list[0]!)!;
  const print = best && printOf(at(best.k), [own.slice(0, 2), own.slice(2, 4), own.slice(4, 6)] as [number[], number[], number[]]);
  if (!print) return () => [own[0]!, own[1]!];
  const see = (p: V3): P2 => printed(print, p, n) as [number, number];
  return list.length === 1 || list.every((k) => { const t = l.uv!.get(k)!; return at(k).every((p, c) => { const [u, v] = see(p); return Math.abs(u - t[2 * c]!) < SLIP && Math.abs(v - t[2 * c + 1]!) < SLIP; }); }) ? see : 'bent';
}

/** 정의의 좌표로 옮긴 모양 하나 */
interface Shape {
  n: number;
  pts: V3[];
  /** 면마다의 고리(첫째가 둘레)와 재질, 법선. tri: 고리 하나로 적을 수 없는 면(구멍이 있거나, 모두 보이는 꼭짓점이 없게 오목함)의 세모들. 적을 때 조각으로 나눈다 */
  polys: { loops: number[][]; paint: Paint | null; n: V3; tri?: number[]; /** 꼭짓점의 무늬 좌표 */ uv?: (v: number) => P2 }[];
  lines: [number, number][];
  soft: [number, number][];
  kids: { node: number; rel: number[]; shape: number }[];
  weld: Weld;
  keys: Map<string, number>;
  /** 무늬를 입힌 면의 열쇠 → 면마다 용접한 번호의 무늬 좌표 */
  prints: Map<string, Map<number, P2>[]>;
  strokes: Set<number>;
  /** 면의 변(작은 번호 × 0x4000000 + 큰 번호) → 그 위에 놓인 이웃 면의 꼭짓점들(작은 번호 쪽부터) */
  mids: Map<number, number[]>;
  /** 이것을 쓴 컴포넌트의 수 */
  used: number;
  name: string;
}
export interface DaeAsk {
  /** 적을 노드들. 없으면 모두 */
  only?: ReadonlySet<number> | undefined;
  /** 그룹 없이 놓인 것의 이름 */
  loose: string;
  /** 이름의 띄어쓰기와 기호도 _로 바꾼다(스키마의 NCName) */
  plain?: boolean | undefined;
  /** 만든 때(ISO) */
  when: string;
  title: string;
  /** 638차: 담을 무늬 그림마다 .dae에서 본 자리와, 비치는 화소가 있나 */
  pics?: ReadonlyMap<string, { path: string; alpha: boolean }> | undefined;
}
/** 적은 노드의 차례(다시 읽어 견줄 때 쓴다) */
export interface Wrote { node: number; name: string; kids: Wrote[] }
export interface Dae {
  text: string;
  roots: Wrote[];
  /** 그룹과 컴포넌트를 놓은 자리, 그 가운데 컴포넌트, 적은 정의, 둘 넘게 나눠 쓴 정의 */
  nodes: number;
  components: number;
  defs: number;
  shared: number;
  /** 모양이나 색, 속이 달라져 「이름#1」로 나뉜 정의 */
  forked: number;
  polys: number;
  /** 고리로 잇지 못해 세모로 적은 면 */
  raw: number;
  /** 구멍이 있거나 오목해서 조각으로 나눠 적은 면 */
  split: number;
  lines: number;
  /** 원근으로 비튼 무늬라 세모마다 적은 면 */
  warped: number;
  /** as: 파일에 적은 이름(이름이 같고 색이 다른 둘은 #1로 갈린다) */
  paints: (Paint & { as: string })[];
  /** 글자를 바꾼 이름 */
  renamed: number;
}

/** 더한 부품의 축: 가장 넓은 면의 가장 긴 변을 x로, 위가 있으면 위를 z로 */
function axesFor(l: Lump): number[] {
  const weld = new Weld(SAME);
  const faces = new Map<number, number[]>();
  l.face.forEach((f, t) => { const ids = [0, 3, 6].map((c) => weld.id(corner(l.tris, 9 * t + c))); const had = faces.get(f); if (had) for (const v of ids) had.push(v); else faces.set(f, ids); });
  let best: { n: V3; u: V3; area: number } | null = null;
  for (const tri of faces.values()) {
    const s = newell(tri, weld.p);
    const area = Math.hypot(...s);
    if (!(area > (best?.area ?? 0) * 1.0001)) continue;
    const n = unit(s);
    const { flat } = frameOf(n, weld.p[tri[0]!]!);
    const q = new Map<number, P2>();
    const loop = rings(tri, (i) => { let p = q.get(i); if (!p) q.set(i, (p = flat(weld.p[i]!))); return p; }, 2 * SAME)?.sort((a, b) => b.length - a.length)[0];
    let u: V3 = [1, 0, 0];
    let long = 0;
    loop?.forEach((a, i) => { const [p, r] = [weld.p[a]!, weld.p[loop[(i + 1) % loop.length]!]!]; const d: V3 = [r[0] - p[0], r[1] - p[1], r[2] - p[2]]; const h = Math.hypot(...d); if (h > long * 1.0001) [u, long] = [unit(d), h]; });
    best = { n, u, area };
  }
  if (!best) return [...IDENTITY];
  const dirs = [best.u, cross(best.n, best.u), best.n];
  const up = dirs.findIndex((d) => Math.abs(d[2]) > 0.99999);
  // 기운 판은 제 면을 z로 둔다
  const z: V3 = up < 0 ? best.n : [0, 0, 1];
  let x: V3 = up < 0 || up === 2 ? best.u : up === 0 ? dirs[1]! : best.u;
  x = unit([x[0] - z[0] * dot(x, z), x[1] - z[1] * dot(x, z), x[2] - z[2] * dot(x, z)]);
  if (x[0] < -1e-9 || (Math.abs(x[0]) <= 1e-9 && x[1] < 0)) x = [0 - x[0], 0 - x[1], 0 - x[2]];
  const tidy = (v: number): number => (Math.abs(v) < 1e-9 ? 0 : Math.abs(Math.abs(v) - 1) < 1e-12 ? Math.sign(v) : v);
  return [...x, ...cross(z, x), ...z, 0, 0, 0].map(tidy);
}
/** 삼각형들의 넓이 벡터(두 배) */
function newell(tri: readonly number[], p: readonly V3[]): V3 {
  const s: V3 = [0, 0, 0];
  for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [p[tri[i]!]!, p[tri[i + 1]!]!, p[tri[i + 2]!]!]; const x = cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]); for (let k = 0; k < 3; k++) s[k]! += x[k]!; }
  return s;
}
/**
 * 면의 변 위에 놓인 이웃 면의 꼭짓점을 찾아 둔다. 장면의 세모는 곧은 줄 위의 점을 건너뛰므로, 그대로 적으면 그 면과 이웃 면의 변이 맞지 않아 입체가 닫히지 않는다.
 * 닫힌 입체의 모서리는 면 둘의 변이다: 모서리가 아닌 변과, 면 둘이 쓰지 않은 모서리의 끝점만 견준다(대개 둘 다 없다)
 */
function seated(s: Shape, p: readonly V3[]): void {
  const key = (a: number, b: number): number => Math.min(a, b) * 0x4000000 + Math.max(a, b);
  const uses = new Map<number, number>();
  const on = new Set<number>();
  for (const { loops } of s.polys) for (const l of loops) l.forEach((a, k) => { const e = key(a, l[(k + 1) % l.length]!); uses.set(e, (uses.get(e) ?? 0) + 1); on.add(a); });
  const drawn = new Set([...s.lines, ...s.soft].map(([a, b]) => key(a, b)));
  const odd = [...uses.keys()].filter((e) => !drawn.has(e));
  if (!odd.length) return;
  const ends = [...new Set([...s.lines, ...s.soft].filter(([a, b]) => (uses.get(key(a, b)) ?? 0) < 2).flat())].filter((v) => on.has(v)).sort((a, b) => p[a]![0] - p[b]![0]);
  const from = (x: number): number => { let [lo, hi] = [0, ends.length]; while (lo < hi) { const m = (lo + hi) >> 1; if (p[ends[m]!]![0] < x) lo = m + 1; else hi = m; } return lo; };
  for (const e of odd) {
    const [a, b] = [p[Math.floor(e / 0x4000000)]!, p[e % 0x4000000]!];
    const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const len = Math.hypot(...d);
    const got: [number, number][] = [];
    for (let k = from(Math.min(a[0], b[0]) - 2 * SAME); k < ends.length && p[ends[k]!]![0] <= Math.max(a[0], b[0]) + 2 * SAME; k++) {
      const q = p[ends[k]!]!;
      const t = dot([q[0] - a[0], q[1] - a[1], q[2] - a[2]], d) / len;
      if (t > 2 * SAME && t < len - 2 * SAME && Math.hypot(...[0, 1, 2].map((c) => q[c]! - a[c]! - (t * d[c]!) / len)) <= 2 * SAME) got.push([t, ends[k]!]);
    }
    if (got.length) s.mids.set(e, got.sort((x, y) => x[0] - y[0]).map(([, v]) => v));
  }
}
/** 점이 고리 안인가 */
const within = (l: readonly number[], at: (i: number) => P2, [x, y]: P2): boolean => l.reduce((on, i, k) => { const [a, b] = [at(i), at(l[(k + 1) % l.length]!)]; return a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !on : on; }, false);
/** k에서 시작하는 세모가 그 둘레 안인가(한 면이 떨어진 여러 자리로 나뉘었을 때) */
function under(loops: readonly (readonly number[])[], at: (i: number) => P2, tri: readonly number[], k: number): boolean {
  const [a, b, c] = [at(tri[k]!), at(tri[k + 1]!), at(tri[k + 2]!)];
  const p: P2 = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
  return loops.every((l, n) => within(l, at, p) === !n);
}
/** 고리들 → 둘레 하나와 그 속의 구멍들씩. 둘레는 반시계, 구멍은 시계다 */
function nested(loops: readonly (readonly number[])[], at: (i: number) => P2): number[][][] {
  const all = loops.map((l) => ({ l: [...l], a: areaOf(l.map(at)) }));
  const outer = all.filter((x) => x.a > 0).sort((p, q) => p.a - q.a).map((x) => ({ ...x, holes: [] as number[][] }));
  const holds = (l: readonly number[], p: P2): boolean => within(l, at, p);
  for (const h of all) if (h.a < 0) {
    // 둘레에 닿지 않는 점으로 본다: 변의 가운데에서 구멍 속으로 조금
    const [a, b] = [at(h.l[0]!), at(h.l[1]!)];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const p: P2 = [(a[0] + b[0]) / 2 + (1e-4 * (b[1] - a[1])) / d, (a[1] + b[1]) / 2 - (1e-4 * (b[0] - a[0])) / d];
    (outer.find((o) => o.a > 0 - h.a && holds(o.l, p)) ?? outer.at(-1))?.holes.push(h.l);
  }
  return outer.map((o) => [o.l, ...o.holes]);
}

/** XML에 쓸 수 없는 글자(제어 글자, 짝 없는 서로게이트)를 _로 */
const fit = (s: string): string => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '_').replace(/[\ud800-\udfff]/gu, '_');
/** 속성에 적을 글. 탭과 줄 바꿈은 읽는 쪽이 띄어쓰기로 바꾸지 않게 번호로 */
const escaped = (s: string): string => fit(s).replace(/[&<>"\t\n\r]/g, (c) => `&#${c.charCodeAt(0)};`);
/** 스키마의 NCName: 글자로 시작하고 글자 · 숫자 · . · - · _ 만(XML 1.0) */
const ncname = (s: string): string => s.replace(/[^\p{L}\p{N}\p{M}._-]/gu, '_').replace(/^[^\p{L}_]/u, (c) => `_${c === '_' ? '' : c}`);
const num = (v: number): string => { const s = v.toFixed(8).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };
const fine = (v: number): string => { const s = v.toFixed(12).replace(/\.?0+$/, ''); return s === '-0' ? '0' : s; };

export function sceneToDae(now: Taken, was: Taken | null, ask: DaeAsk): Dae {
  const { tree: t, lumps } = now;
  const count = t?.count ?? 0;
  const own = (i: number): Lump | undefined => (ask.only && !ask.only.has(i) ? undefined : lumps.get(i));
  const holds = (i: number): boolean => { const l = own(i); return !!l && l.tris.length + l.lines.length > 0; };
  const keep = new Uint8Array(count);
  for (let i = count - 1; i >= 0; i--) { if (holds(i)) keep[i] = 1; if (keep[i] && t!.parent[i]! >= 0) keep[t!.parent[i]!] = 1; }

  // ── 배치: 고친 것은 제 상자의 처음 귀가 제자리를 지키게 옮긴다 ──
  const old = was?.tree?.count ?? 0;
  const turned = new Uint8Array(count);
  for (let i = 0; i < count; i++) if (i < old && was && !sameLump(was.lumps.get(i), lumps.get(i))) turned[i] = 1;
  for (let i = count - 1; i >= 0; i--) if (turned[i] && t!.parent[i]! >= 0) turned[t!.parent[i]!] = 1;
  const world: (readonly number[])[] = Array.from({ length: count }, (_, i) => now.world[i]!);
  const kidsOf = new Map<number, number[]>();
  for (let i = 0; i < count; i++) if (keep[i]) { const up = t!.parent[i]!; const l = kidsOf.get(up); if (l) l.push(i); else kidsOf.set(up, [i]); }
  /** 그 노드의 속까지의 가장 작은 귀(그 노드의 좌표) */
  const least = (from: Taken, i: number, inv: readonly number[]): V3 => {
    const m: V3 = [Infinity, Infinity, Infinity];
    const all = [i];
    for (const n of all) {
      const l = from.lumps.get(n);
      const see = (p: readonly number[]): void => { for (let k = 0; k < p.length; k += 3) { const q = apply(inv, corner(p, k)); for (let c = 0; c < 3; c++) m[c] = Math.min(m[c]!, q[c]!); } };
      if (l?.tris.length) see(l.tris); else if (l) see(l.lines);
      if (from.tree) for (let c = 0; c < from.tree.childCount[n]!; c++) all.push(from.tree.firstChild[n]! + c);
    }
    return m;
  };
  const sound = (m: readonly number[]): boolean => m.every(Number.isFinite) && Math.abs(detOf(m)) > 1e-9 * grow(m) ** 3;
  for (let i = 0; i < count; i++) {
    if (!keep[i]) continue;
    const up = t!.parent[i]!;
    // 납작하게 눌러 놓은 것은 배치를 되돌릴 수 없다: 윗단계의 좌표로 적는다
    if (!sound(world[i]!)) { world[i] = up < 0 ? IDENTITY : world[up]!; continue; }
    const m = world[i]!;
    if (i >= old && was) {
      // 더한 부품: 제 축과 귀
      const l = lumps.get(i);
      const ax = l ? axesFor(l) : [...IDENTITY];
      const q = least(now, i, inverse(ax));
      if (q.every(Number.isFinite)) world[i] = [...ax.slice(0, 9), ...apply(ax, q)];
    } else if (turned[i]) {
      const inv = inverse(m);
      const [p, q] = [least(was!, i, inv), least(now, i, inv)];
      const d = q.map((v, c) => v - p[c]!) as V3;
      const far = Math.hypot(...apply([...m.slice(0, 9), 0, 0, 0], d));
      if (Number.isFinite(far) && far > SAME) world[i] = [...m.slice(0, 9), ...apply(m, d)];
    }
  }

  // ── 모양: 속부터 ──
  const shapes: Shape[] = [];
  const byDef = new Map<number, Shape[]>();
  const shapeOf = new Int32Array(count).fill(-1);
  let [raw, split, warped] = [0, 0, 0];
  /** 그 노드에 바로 든 것을 그 배치의 좌표로 */
  const local = (i: number, m: readonly number[]): Shape => {
    const l = own(i);
    const inv = inverse(m);
    const flip = detOf(m) < 0;
    const wide = Math.max(1e-9, grow(m));
    const weld = new Weld(SAME);
    const s: Shape = { n: shapes.length, pts: [], polys: [], lines: [], soft: [], kids: [], weld: new Weld(SAME / wide), keys: new Map(), prints: new Map(), strokes: new Set(), mids: new Map(), used: 0, name: '' };
    if (!l) return s;
    const faces = new Map<number, number[]>();
    for (let k = 0; k < l.face.length; k++) { const had = faces.get(l.face[k]!); if (had) had.push(k); else faces.set(l.face[k]!, [k]); }
    for (const list of faces.values()) {
      const paint = l.paint[list[0]!]!;
      const tri = list.flatMap((k) => [0, 3, 6].map((c) => weld.id(corner(l.tris, 9 * k + c))));
      const sum = newell(tri, weld.p);
      if (!(Math.hypot(...sum) > 0)) continue;
      const n = unit(sum);
      const uv = paint?.pic === undefined ? null : uvOf(list, l, n);
      if (uv === 'bent') {
        warped++;
        for (const k of list) { const one = [0, 3, 6].map((c) => weld.id(corner(l.tris, 9 * k + c))); const w = newell(one, weld.p); if (!(Math.hypot(...w) > 0)) continue; const g = uvOf([k], l, unit(w)); s.polys.push({ loops: [one], paint, n: unit(w), ...(g === 'bent' ? {} : { uv: (v: number): P2 => g(weld.p[v]!) }) }); }
        continue;
      }
      const dress = uv ? { uv: (v: number): P2 => uv(weld.p[v]!) } : {};
      const { flat } = frameOf(n, weld.p[tri[0]!]!);
      const q = new Map<number, P2>();
      const at = (k: number): P2 => { let p = q.get(k); if (!p) q.set(k, (p = flat(weld.p[k]!))); return p; };
      const got = rings(tri, at, 2 * SAME);
      const sets = got ? nested(got, at) : [];
      const area = sets.reduce((a, x) => a + x.reduce((b, r) => b + areaOf(r.map(at)), 0), 0);
      // 고리의 넓이가 삼각형의 것과 다르면 세모 그대로 적는다
      if (!sets.length || Math.abs(area - Math.hypot(...sum) / 2) > 1e-6 * area + 1e-5) { raw++; for (let k = 0; k < tri.length; k += 3) { const one = tri.slice(k, k + 3); const w = newell(one, weld.p); if (Math.hypot(...w) > 0) s.polys.push({ loops: [one], paint, n: unit(w), ...dress }); } }
      else for (const loops of sets) {
        const one = loops.length === 1 ? fanned(loops[0]!, at) : null;
        if (one) { s.polys.push({ loops: [one], paint, n, ...dress }); continue; }
        split++;
        s.polys.push({ loops, paint, n, ...dress, tri: sets.length > 1 ? tri.filter((_, k) => under(loops, at, tri, k - (k % 3))) : tri });
      }
    }
    const strokes = (p: readonly number[], out: [number, number][]): void => { const seen = new Set<number>(); for (let k = 0; k < p.length; k += 6) { const [a, b] = [weld.id(corner(p, k)), weld.id(corner(p, k + 3))]; const key = Math.min(a, b) * 0x4000000 + Math.max(a, b); if (a !== b && !seen.has(key)) { seen.add(key); out.push([a, b]); } } };
    strokes(l.lines, s.lines);
    strokes(l.soft, s.soft);
    seated(s, weld.p);
    s.pts = weld.p.map((p) => apply(inv, p));
    // 면의 앞은 배치의 역전치로 옮긴다. 거울이면 고리의 감는 방향도 되돌린다
    for (const p of s.polys) { p.n = unit([dot(p.n, m.slice(0, 3)), dot(p.n, m.slice(3, 6)), dot(p.n, m.slice(6, 9))]); if (flip) p.loops = p.loops.map(([first, ...r]) => [first!, ...r.reverse()]); }
    return s;
  };
  const paintKey = (p: Paint | null): string => (p ? JSON.stringify([p.name, p.color, p.alpha, p.pic]) : '');
  /** 고리들의 글: 저마다 가장 작은 번호에서 시작하고, 그 번호의 차례로 늘어놓는다 */
  const hoops = (loops: readonly (readonly number[])[], id: readonly number[]): string => loops.map((r) => { const l = r.map((v) => id[v]!); const k = l.indexOf(l.reduce((m, v) => Math.min(m, v), Infinity)); return [...l.slice(k), ...l.slice(0, k)]; }).sort((a, b) => a[0]! - b[0]! || a.length - b.length).map((l) => l.join()).join('|');
  /** 견줄 때 쓰는 표: 점의 번호는 용접한 번호다 */
  const index = (s: Shape): void => { const id = s.pts.map((p) => s.weld.id(p)); for (const { loops, paint, uv } of s.polys) { const k = `${hoops(loops, id)}#${paintKey(paint)}`; s.keys.set(k, (s.keys.get(k) ?? 0) + 1); if (uv) { const m = new Map(loops.flat().map((v) => [id[v]!, uv(v)] as const)); const l = s.prints.get(k); if (l) l.push(m); else s.prints.set(k, [m]); } } for (const [a, b] of s.lines) s.strokes.add(Math.min(id[a]!, id[b]!) * 0x4000000 + Math.max(id[a]!, id[b]!)); };
  const match = (a: Shape, b: Shape, wide: number): boolean => {
    if (a.polys.length !== b.polys.length || a.lines.length !== b.lines.length || a.kids.length !== b.kids.length) return false;
    const id: number[] = [];
    for (const p of b.pts) { const k = a.weld.id(p, false); if (k < 0) return false; const q = a.weld.p[k]!; if (Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * wide > SAME) return false; id.push(k); }
    const left = new Map(a.keys);
    const worn = new Set<Map<number, P2>>();
    for (const { loops, paint, uv } of b.polys) {
      const k = `${hoops(loops, id)}#${paintKey(paint)}`;
      const n = left.get(k);
      if (!n) return false;
      left.set(k, n - 1);
      if (!uv) continue;
      // 무늬는 한 장만큼 통째로 밀려도 같다
      const mine = loops.flat().map((v) => [id[v]!, uv(v)] as const);
      const hit = a.prints.get(k)?.find((m) => { if (worn.has(m)) return false; const d = [0, 1].map((c) => Math.round(mine[0]![1][c]! - m.get(mine[0]![0])![c]!)); return mine.every(([v, q]) => { const w = m.get(v)!; return Math.abs(q[0] - w[0] - d[0]!) < SLIP && Math.abs(q[1] - w[1] - d[1]!) < SLIP; }); });
      if (!hit) return false;
      worn.add(hit);
    }
    if (b.lines.some(([p, q]) => !a.strokes.has(Math.min(id[p]!, id[q]!) * 0x4000000 + Math.max(id[p]!, id[q]!)))) return false;
    const taken = new Set<number>();
    return b.kids.every((x, k) => {
      const fits = (y: Shape['kids'][number], j: number): boolean => !taken.has(j) && y.shape === x.shape && t!.names[y.node] === t!.names[x.node] && y.rel.every((v, c) => Math.abs(v - x.rel[c]!) <= (c < 9 ? 1e-6 * Math.max(1, grow(y.rel)) : SAME / wide));
      const j = a.kids[k] && fits(a.kids[k]!, k) ? k : a.kids.findIndex(fits);
      if (j >= 0) taken.add(j);
      return j >= 0;
    });
  };
  for (let i = count - 1; i >= 0; i--) {
    if (!keep[i]) continue;
    const m = world[i]!;
    const s = local(i, m);
    const inv = inverse(m);
    s.kids = (kidsOf.get(i) ?? []).map((node) => ({ node, rel: compose(inv, world[node]!), shape: shapeOf[node]! }));
    const def = t!.definition[i]!;
    const list = byDef.get(def) ?? [];
    byDef.set(def, list);
    let hit = list.find((x) => match(x, s, grow(m)));
    if (!hit) { index(s); s.n = shapes.length; shapes.push(s); list.push((hit = s)); }
    if (t!.kind[i] === 1) hit.used++;
    shapeOf[i] = hit.n;
  }

  // ── 이름 ──
  let renamed = 0;
  const say = (s: string): string => { const clean = fit(s); const out = ask.plain && clean ? ncname(clean) : clean; if (out !== s) renamed++; return out; };
  /** 정의의 이름은 하나뿐이어야 한다: 처음 모양을 지킨 것이 그 이름을 갖고, 나머지는 SketchUp의 「고유하게 만들기」처럼 #1부터 */
  const taken = new Set<string>();
  const bases = new Map([...byDef.keys()].map((def) => [def, say(t!.definitionNames[def] ?? '') || 'Component'] as const));
  const kept = new Set(bases.values());
  const defNames = new Map<string, string>();
  let forked = 0;
  for (const [def, list] of byDef) {
    const all = list.filter((s) => s.used);
    const first = all.find((s) => { for (let i = 0; i < Math.min(count, old); i++) if (shapeOf[i] === s.n && !turned[i]) return true; return false; }) ?? [...all].sort((a, b) => b.used - a.used)[0];
    const base = bases.get(def)!;
    for (const s of first ? [first, ...all.filter((x) => x !== first)] : []) {
      let name = base;
      for (let k = 1; taken.has(name) || (k > 1 && kept.has(name)); k++) name = ask.plain ? `${base}_${k}` : `${base}#${k}`;
      if (s !== first) forked++;
      taken.add(name);
      s.name = name;
      defNames.set(String(s.n), name);
    }
  }

  // ── 적기 ──
  const paints: Paint[] = [];
  const paintAt = new Map<string, number>();
  const paintNo = (p: Paint): number => { const k = paintKey(p); let n = paintAt.get(k); if (n === undefined) { paintAt.set(k, (n = paints.length)); paints.push(p); } return n; };
  const geos: string[] = [];
  const defs: string[] = [];
  const wrote = new Set<number>();
  let polys = 0;
  let strokes = 0;
  /** 그 모양에 바로 든 면과 모서리. 없으면 빈 글 */
  const mesh = (s: Shape): string => {
    if (!s.polys.length && !s.lines.length) return '';
    const id = `G${s.n + 1}`;
    const groups = new Map<number, Shape['polys']>();
    for (const p of s.polys) { const k = p.paint ? paintNo(p.paint) : -1; const l = groups.get(k); if (l) l.push(p); else groups.set(k, [p]); }
    if (!wrote.has(s.n)) {
      wrote.add(s.n);
      polys += s.polys.length;
      strokes += s.lines.length;
      // 부드러운 모서리로 이어진 면끼리 꼭짓점의 법선을 함께 쓴다
      const smooth = new Set(s.soft.map(([a, b]) => Math.min(a, b) * 0x4000000 + Math.max(a, b)));
      const corners = new Map<number, number[]>();
      const byEdge = new Map<number, number[]>();
      if (smooth.size) s.polys.forEach((p, k) => p.loops.forEach((r) => r.forEach((a, j) => { const l = corners.get(a); if (l) l.push(k); else corners.set(a, [k]); const b = r[(j + 1) % r.length]!; const e = Math.min(a, b) * 0x4000000 + Math.max(a, b); if (smooth.has(e)) { const x = byEdge.get(e); if (x) x.push(k); else byEdge.set(e, [k]); } })));
      const normals: string[] = [];
      const seen = new Map<string, number>();
      const normal = (n: V3): number => { const text = n.map(num).join(' '); let k = seen.get(text); if (k === undefined) { seen.set(text, (k = normals.length)); normals.push(text); } return k; };
      /** 그 꼭짓점에서 부드러운 모서리로 이어진 면들의 법선을 더한 것 */
      const at = (k: number, v: number): number => {
        const all = (smooth.size && corners.get(v)) || [];
        if (all.length < 2) return normal(s.polys[k]!.n);
        const set = new Set([k]);
        for (const x of set) for (const r of s.polys[x]!.loops) r.forEach((a, j) => { const b = r[(j + 1) % r.length]!; if (a !== v && b !== v) return; for (const y of byEdge.get(Math.min(a, b) * 0x4000000 + Math.max(a, b)) ?? []) set.add(y); });
        return normal(unit([...set].reduce<V3>((m, x) => { const { n } = s.polys[x]!; return [m[0] + n[0], m[1] + n[1], m[2] + n[2]]; }, [0, 0, 0])));
      };
      const no = new Map(s.polys.map((p, k) => [p, k] as const));
      // 나누는 것은 정의를 적을 때 한 번이다: 놓인 자리마다 금이 달라져 컴포넌트가 갈리지 않는다
      const near = 2 * s.weld.tol;
      const whole = (r: readonly number[]): number[] => (s.mids.size ? r.flatMap((a, j) => { const b = r[(j + 1) % r.length]!; const l = s.mids.get(Math.min(a, b) * 0x4000000 + Math.max(a, b)); return !l ? [a] : a < b ? [a, ...l] : [a, ...[...l].reverse()]; }) : [...r]);
      const ringsOf = (p: Shape['polys'][number]): number[][] => { if (!p.tri) return p.loops; const { flat } = frameOf(p.n, s.pts[p.loops[0]![0]!]!); const q = new Map<number, P2>(); return fansOf(p.loops, p.tri, (i) => { let o = q.get(i); if (!o) q.set(i, (o = flat(s.pts[i]!))); return o; }, near); };
      const pieced = [...groups].map(([k, l]) => [k, l.map((p) => ({ k: no.get(p)!, rings: ringsOf(p).map(whole) }))] as const);
      const prints: string[] = [];
      const known = new Map<string, number>();
      const print = (q: P2): number => { const text = q.map(num).join(' '); let k = known.get(text); if (k === undefined) { known.set(text, (k = prints.length)); prints.push(text); } return k; };
      const body = pieced.map(([k, l]) => { const pic = k >= 0 && paints[k]!.pic !== undefined; return `<polygons count="${l.reduce((m, x) => m + x.rings.length, 0)}"${k < 0 ? '' : ` material="S${k + 1}"`}><input semantic="VERTEX" source="#${id}-v" offset="0"/><input semantic="NORMAL" source="#${id}-n" offset="1"/>${pic ? `<input semantic="TEXCOORD" source="#${id}-t" offset="2" set="0"/>` : ''}${l.flatMap(({ k: face, rings: list }) => list.map((r) => `<p>${r.map((v) => `${v} ${at(face, v)}${pic ? ` ${print(s.polys[face]!.uv!(v))}` : ''}`).join(' ')}</p>`)).join('')}</polygons>`; }).join('\n');
      const source = (key: string, l: readonly string[]): string => `<source id="${id}-${key}"><float_array id="${id}-${key}a" count="${3 * l.length}" digits="15">${l.join(' ')}</float_array><technique_common><accessor source="#${id}-${key}a" count="${l.length}" stride="3"><param name="X" type="float"/><param name="Y" type="float"/><param name="Z" type="float"/></accessor></technique_common></source>`;
      const flatSource = prints.length ? `<source id="${id}-t"><float_array id="${id}-ta" count="${2 * prints.length}" digits="15">${prints.join(' ')}</float_array><technique_common><accessor source="#${id}-ta" count="${prints.length}" stride="2"><param name="S" type="float"/><param name="T" type="float"/></accessor></technique_common></source>\n` : '';
      geos.push(`<geometry id="${id}"><mesh>\n${source('p', s.pts.map((p) => p.map(num).join(' ')))}\n${normals.length ? `${source('n', normals)}\n` : ''}${flatSource}<vertices id="${id}-v"><input semantic="POSITION" source="#${id}-p"/></vertices>\n${body}${s.lines.length ? `${body ? '\n' : ''}<lines count="${s.lines.length}"><input semantic="VERTEX" source="#${id}-v" offset="0"/><p>${s.lines.map((e) => e.join(' ')).join(' ')}</p></lines>` : ''}\n</mesh></geometry>`);
    }
    const bound = [...groups.keys()].filter((k) => k >= 0);
    return `<instance_geometry url="#${id}">${bound.length ? `<bind_material><technique_common>${bound.map((k) => (paints[k]!.pic === undefined ? `<instance_material symbol="S${k + 1}" target="#M${k + 1}"/>` : `<instance_material symbol="S${k + 1}" target="#M${k + 1}"><bind_vertex_input semantic="UV0" input_semantic="TEXCOORD" input_set="0"/></instance_material>`)).join('')}</technique_common></bind_material>` : ''}</instance_geometry>`;
  };
  const attr = (name: string): string => (name ? ` name="${escaped(name)}"` : '');
  const matrix = (m: readonly number[]): string => (m.every((v, k) => Math.abs(v - IDENTITY[k]!) < 1e-12) ? '' : `<matrix>${[0, 1, 2].map((r) => [m[r]!, m[3 + r]!, m[6 + r]!, m[9 + r]!].map(fine).join(' ')).join(' ')} 0 0 0 1</matrix>`);
  let nodes = 0;
  let components = 0;
  const inside = (s: Shape): { xml: string; kids: Wrote[] } => { const own2 = mesh(s); const l = s.kids.map((x) => put(x.node, x.rel)); return { xml: own2 + l.map((x) => `\n${x.xml}`).join(''), kids: l.map((x) => x.wrote) }; };
  const made = new Map<number, Wrote[]>();
  let serial = 0;
  function put(i: number, rel: readonly number[]): { xml: string; wrote: Wrote } {
    const s = shapes[shapeOf[i]!]!;
    const part = t!.kind[i] === 1;
    nodes++;
    const name = say(t!.names[i] || (part ? '' : (t!.definitionNames[t!.definition[i]!] ?? '')));
    const id = ++serial;
    if (!part) { const { xml, kids } = inside(s); return { xml: `<node id="N${id}"${attr(name)}>${matrix(rel)}${xml}</node>`, wrote: { node: i, name, kids } }; }
    components++;
    let kids = made.get(s.n);
    if (!kids) { const had = [nodes, components]; const x = inside(s); [nodes, components] = had as [number, number]; kids = x.kids; made.set(s.n, kids); defs.push(`<node id="C${s.n + 1}"${attr(s.name)}>${x.xml}</node>`); }
    // 정의 속의 것도 놓인 자리마다 센다
    const all = [...s.kids.map((x) => x.node)];
    for (const n of all) { nodes++; if (t!.kind[n] === 1) components++; for (const x of shapes[shapeOf[n]!]!.kids) all.push(x.node); }
    return { xml: `<node id="N${id}"${attr(name)}>${matrix(rel)}<instance_node url="#C${s.n + 1}"/></node>`, wrote: { node: i, name: name || s.name, kids: mine(i) } };
  }
  /** 그 자리의 속: 정의의 차례로, 그 자리의 노드로 */
  function mine(i: number): Wrote[] {
    const s = shapes[shapeOf[i]!]!;
    // 정의를 처음 쓴 자리의 속과 이 자리의 속을 짝짓는다
    const inv = inverse(world[i]!);
    const left = [...(kidsOf.get(i) ?? [])];
    return s.kids.map((x) => { const k = left.findIndex((n) => { const r = compose(inv, world[n]!); return shapeOf[n] === x.shape && t!.names[n] === t!.names[x.node] && r.every((v, c) => Math.abs(v - x.rel[c]!) <= (c < 9 ? 1e-6 * Math.max(1, grow(x.rel)) : (2 * SAME) / grow(world[i]!))); }); const n = left.splice(Math.max(k, 0), 1)[0]!; return { node: n, name: say(t!.names[n] || '') || (t!.kind[n] === 1 ? shapes[shapeOf[n]!]!.name : say(t!.definitionNames[t!.definition[n]!] ?? '')), kids: mine(n) }; });
  }
  const tops = (kidsOf.get(-1) ?? []).map((i) => put(i, world[i]!));
  if (holds(-1)) {
    const l = own(-1)!;
    const q = l.tris.length ? corner(l.tris, 0) : corner(l.lines, 0);
    const m = q.some((v) => Math.abs(v) > FAR) ? [...IDENTITY.slice(0, 9), ...q.map(Math.round)] : IDENTITY;
    const s = local(-1, m);
    s.n = shapes.length;
    shapes.push(s);
    const name = say(ask.loose);
    tops.unshift({ xml: `<node id="N${++serial}"${attr(name)}>${matrix(m)}${mesh(s)}</node>`, wrote: { node: -1, name, kids: [] } });
  }
  const names = new Set<string>();
  const looks = paints.map((p, k) => { const base = say(p.name) || 'Material'; let name = base; for (let n = 1; names.has(name); n++) name = `${base}${ask.plain ? '_' : '#'}${n}`; names.add(name); return { p, k, name }; });
  const shots = [...new Set(paints.flatMap((p) => (p.pic === undefined ? [] : [p.pic])))];
  const effect = ({ p, k }: (typeof looks)[number]): string => {
    const clear = (what: string): string => `<transparent opaque="A_ONE">${what}</transparent><transparency><float>${num(p.alpha)}</float></transparency>`;
    const white = '<color>1 1 1 1</color>';
    if (p.pic === undefined) return `<effect id="E${k + 1}"><profile_COMMON><technique sid="COMMON"><lambert><diffuse><color>${color(p.color)} 1</color></diffuse>${p.alpha < 1 ? clear(white) : ''}</lambert></technique></profile_COMMON></effect>`;
    const map = `<texture texture="E${k + 1}-q" texcoord="UV0"/>`;
    const seen = ask.pics!.get(p.pic)!.alpha;
    return `<effect id="E${k + 1}"><profile_COMMON><newparam sid="E${k + 1}-s"><surface type="2D"><init_from>I${shots.indexOf(p.pic) + 1}</init_from></surface></newparam><newparam sid="E${k + 1}-q"><sampler2D><source>E${k + 1}-s</source><wrap_s>WRAP</wrap_s><wrap_t>WRAP</wrap_t></sampler2D></newparam><technique sid="COMMON"><lambert><diffuse>${map}</diffuse>${seen || p.alpha < 1 ? clear(seen ? map : white) : ''}</lambert></technique></profile_COMMON></effect>`;
  };
  const color = (c: readonly number[]): string => c.map((v) => num(Math.min(1, Math.max(0, v)))).join(' ');
  const text = `<?xml version="1.0" encoding="UTF-8"?>
<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">
<asset><contributor><authoring_tool>OpenCAD SketchUp viewer</authoring_tool></contributor><created>${ask.when}</created><modified>${ask.when}</modified><title>${escaped(ask.title)}</title><unit meter="0.0254" name="inch"/><up_axis>Z_UP</up_axis></asset>
${shots.length ? `<library_images>
${shots.map((id, k) => `<image id="I${k + 1}"><init_from>${ask.pics!.get(id)!.path}</init_from></image>`).join('\n')}
</library_images>
` : ''}${looks.length ? `<library_effects>
${looks.map(effect).join('\n')}
</library_effects>
<library_materials>
${looks.map(({ k, name }) => `<material id="M${k + 1}"${attr(name)}><instance_effect url="#E${k + 1}"/></material>`).join('\n')}
</library_materials>
` : ''}<library_geometries>
${geos.join('\n')}
</library_geometries>
${defs.length ? `<library_nodes>
${defs.join('\n')}
</library_nodes>
` : ''}<library_visual_scenes><visual_scene id="V1">
${tops.map((x) => x.xml).join('\n')}
</visual_scene></library_visual_scenes>
<scene><instance_visual_scene url="#V1"/></scene>
</COLLADA>
`;
  return { text, roots: tops.map((x) => x.wrote), nodes, components, defs: defs.length, shared: shapes.filter((s) => s.used > 1).length, forked, polys, raw, split, warped, lines: strokes, paints: looks.map(({ p, name }) => ({ ...p, as: name })), renamed };
}
