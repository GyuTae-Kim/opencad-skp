/**
 * 617차: 보관한 장(순수 셈, DOM 없음) — 열린 파일의 가구 하나를 어느 파일에도 매이지 않는 꼴(CabBody)로 옮기고, 그런 장들을 새 폭으로 지어 벽을 따라 늘어놓은 장면을 짓는다. 해석 워커가 부르고, 그 장면에서 부품을 다시 찾으므로 부품표 · 가공 도면 · 재단 · 견적이 처음부터 그렇게 그린 모형과 같은 길로 나온다. 화면은 app/runview.ts, 어느 장을 얼마로 할지는 app/runjob.ts다.
 * 모형 파일은 고치지 않는다.
 *
 * - 옮기는 것: 그 가구의 면과 모서리, 구성 나무(이름), 재질의 이름과 색. 태그 · 그림 · 속성 · 파일의 단위는 옮기지 않는다: 다른 파일의 것과 섞이지 않게. 자리는 앞에서 본 만 분의 1 mm다
 * - 크기는 「크기를 바꾼 가구」와 같은 셈(resize.ts · platesjob.ts sizedPlates)으로 바꾼다. 같은 장을 같은 크기로 여럿 놓으면 한 번만 짓는다
 * - 필러와 걸레받이는 「현장 벽에 맞추기」와 같은 셈(app/fitjob.ts)을 곧은 벽에 한 것이고, 판으로 더하는 것도 같다(fit.ts)
 * - 618차: 옆 벽에 놓는 장은 그 벽의 틀로 돌리고, 좌우를 뒤집은 장은 점과 모서리, 축을 거울에 비춘다(컵 · 받침 · 다보 구멍과 손잡이까지 함께). 귀에서는 옆 줄의 첫 장의 문과 서랍을 열어 드는 폭을 재고(app/fitcorner.ts), 두 줄의 걸레받이를 맞댄다
 * - 구성 나무: 장마다 맨 위의 노드 하나다. 노드의 차례는 윗단계부터 옆으로(자식이 한데 모이게), 그물의 구간은 노드를 따라 내려가는 차례다(app/tree.ts nodeRanges)
 * - 일의 양: 다른 크기의 장마다 크기 바꾸기 한 번, 놓인 장들의 삼각형의 수
 */
import type { LineSet3d, Mesh3d, Rgba, Scene3d } from 'opencad-viewer3d/types';
import { apartsOf, eachPoint } from '../app/apartmesh';
import { countedSize, readTreeInfo, type SkpDoc } from '../app/doc';
import { readFaceIndex } from '../app/faces';
import { type CornerNeed, cornerNeed, type Still } from '../app/fitcorner';
import { fitOf, type FitUnit, added, type Site, Walls } from '../app/fitjob';
import { standOf } from '../app/fitunit';
import { type Box, boxIn, hullOf } from '../app/install';
import { reach, reachAt } from '../app/runwall';
import type { CabBody, FitAsk, KeepAsk, MeshResult, MeshScope, RunAsk, RunMade, SizeReport } from '../app/protocol';
import { readTree, type TreeView } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';
import type { SkpTreeInfo } from '../meta';
import type { SkpMaterialStat } from '../scene';
import { boxOfTris, frontsOf, type FrontAsk, lidded, sightFor, type Solid } from './clash';
import { BARE } from './finish';
import { fitScene } from './fit';
import { triCount } from './meshfile';
import type * as Job from './platesjob';
import { scenePlates } from './plates';
import { pieces, runTree, type V3 } from './remesh';
import { resizeScene } from './resize';
import { actsOf } from './slides';

const FINE = 1e4;
const EDGE = [0.12, 0.12, 0.12, 1] as const;
const EDGES = ['edges', 'soft', 'hidden-edges'] as const;
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const PLATES = { label: '{0}', bar: '{0}', guess: false };
const whole = (scene: Scene3d, plates: NonNullable<MeshScope['plates']> = PLATES): MeshScope => ({ parts: scene.meshes.map((_, i) => [i, null]), hidden: 0, meshes: scene.meshes.length, triangles: scene.meshes.reduce((n, m) => n + triCount(m), 0), plates });

/** 장면(그 가구만 든 것)을 앞에서 본 꼴로. own: 가구의 크기를 재는 부품들의 노드, nodes: 남길 노드 */
function bodyOf(scene: Scene3d, ask: Pick<KeepAsk, 'right' | 'front' | 'kits'>, own: Iterable<V3>, irons: readonly (readonly number[])[], low = 0): CabBody {
  const mm = mmPerSceneUnit(scene.units);
  const ax: readonly V3[] = [[ask.right[0], ask.right[1], 0], [0 - ask.front[0], 0 - ask.front[1], 0], [0, 0, 1]];
  const seen = (p: ArrayLike<number>): V3 => ax.map((a) => dot(a, p) * mm) as V3;
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]] as [V3, V3];
  for (const p of own) { const q = seen(p); for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c]!, q[c]!); hi[c] = Math.max(hi[c]!, q[c]!); } }
  // 왼쪽 · 뒤 · 아래의 귀
  const o: V3 = [lo[0], hi[1], lo[2]];
  const fine = (p: V3): number[] => { const q = seen(p); return [0, 1, 2].map((c) => Math.round((q[c]! - o[c]!) * FINE)); };

  const t = runTree(scene);
  const index = readFaceIndex(scene);
  const nm = scene.meshes.length;
  const all = pieces(scene, t, [...scene.meshes, ...scene.lines].map((_, i) => [i, null]));
  const used = new Set<number>();
  for (const l of all.values()) for (const { node, count } of l) if (count) for (let n = node; n >= 0; n = t!.parent[n]!) used.add(n);
  // 윗노드는 늘 앞에 있다
  const list = [...used].sort((a, b) => a - b);
  const loose = [...all.values()].some((l) => l.some((x) => x.node < 0 && x.count));
  const tops = list.filter((n) => t!.parent[n]! < 0);
  // 맨 위가 하나가 아니면 하나로 감싼다
  const wrap = loose || tops.length !== 1;
  const at = new Map(list.map((n, k) => [n, k + +wrap]));
  const nodes: CabBody['nodes'] = [...(wrap ? [[-1, 0, '', ''] as [number, number, string, string]] : []), ...list.map((n): [number, number, string, string] => [t!.parent[n]! < 0 ? (wrap ? 0 : -1) : at.get(t!.parent[n]!)!, t!.kind[n]!, t!.names[n]!, t!.definitionNames[t!.definition[n]!] ?? ''])];
  const info = readTreeInfo(scene, t);
  const [size, axes] = [new Float32Array(3 * nodes.length), new Float32Array(9 * nodes.length)];
  if (wrap) axes.set([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const world = new Map<number, number[]>();
  for (const n of list) {
    const k = at.get(n)!;
    if (info) { const s = [0, 1, 2].map((c) => info.size[3 * n + c]!); size.set((countedSize({ scene, tree: t } as SkpDoc, info, n, s) ?? s).slice(0, 3).map((v) => v * mm), 3 * k); }
    // 세 축: 열마다 하나. 배치 행렬이 없으면 모형의 축
    const m = info?.matrix;
    const up = world.get(t!.parent[n]!);
    const w = [0, 1, 2].flatMap((c) => { const v = m ? [0, 1, 2].map((r) => m[16 * n + 4 * c + r]!) : [0, 1, 2].map((r) => +(r === c)); return up ? [0, 1, 2].map((r) => v.reduce((s, x, j) => s + up[3 * j + r]! * x, 0)) : v; });
    world.set(n, w);
    axes.set([0, 1, 2].flatMap((c) => { const v = w.slice(3 * c, 3 * c + 3); return ax.map((a) => dot(a, v)); }), 9 * k);
  }

  const stats = (scene.meta?.materialStats ?? []) as SkpMaterialStat[];
  const [fronts, backs] = [new Map<string, number>(), new Map<string, number>()];
  const mats: CabBody['mats'] = [];
  stats.forEach((s) => {
    const live = s.meshIds.filter((id) => scene.meshes.some((m) => m.id === id && triCount(m)));
    if (!live.length) return;
    const no = s.name === BARE ? -1 : mats.push([s.name, [...s.color] as [number, number, number, number], s.textured]) - 1;
    const behind = new Set(s.backMeshIds);
    for (const id of live) (behind.has(id) ? backs : fronts).set(id, no);
  });
  const meshes: CabBody['meshes'] = [];
  const [faces, tris]: number[][] = [[], []];
  scene.meshes.forEach((m, item) => {
    const own = (all.get(item) ?? []).filter((x) => x.count);
    if (!own.length) return;
    const back = backs.get(m.id);
    const front = fronts.get(m.id) ?? -1;
    let mesh = meshes.findIndex((x) => x[0] === front && x[1] === (back ?? null));
    if (mesh < 0) mesh = meshes.push([front, back ?? null]) - 1;
    const { positions: P, indices: I, origin: g = [0, 0, 0] } = m;
    const starts = new Set(index.faceRuns[item] ?? []);
    for (const { node, start, count } of own) {
      const node2 = node < 0 ? 0 : at.get(node)!;
      for (let k = start; k < start + count; k++) {
        if (k === start || !starts.size || starts.has(k)) faces!.push(mesh, node2, 0);
        faces![faces!.length - 1]!++;
        for (let c = 0; c < 3; c++) { const v = 3 * (I ? I[3 * k + c]! : 3 * k + c); for (const q of fine([P[v]! + g[0]!, P[v + 1]! + g[1]!, P[v + 2]! + g[2]!])) tris!.push(q); }
      }
    }
  });
  const [segs, ends]: number[][] = [[], []];
  const sets: number[] = [];
  scene.lines.forEach((x, i) => {
    const own = (all.get(nm + i) ?? []).filter((l) => l.count);
    if (!own.length) return;
    const { positions: P, origin: g = [0, 0, 0] } = x;
    const set = sets.push(EDGES.findIndex((k) => x.id.startsWith(`skp-${k}-`))) - 1;
    if (sets[set]! < 0) sets[set] = 0;
    for (const { node, start, count } of own) for (let s = start; s < start + count; s++) {
      segs!.push(set, node < 0 ? 0 : at.get(node)!, index.segmentCurves[i]?.[s] ?? 0);
      for (const e of [0, 3]) for (const q of fine([P[6 * s + e]! + g[0]!, P[6 * s + e + 1]! + g[1]!, P[6 * s + e + 2]! + g[2]!])) ends!.push(q);
    }
  });
  const kits = ask.kits.map(({ at: l, ...rest }) => ({ ...rest, at: Array.from({ length: l.length / 3 }, (_, k) => seen([l[3 * k]! / mm, l[3 * k + 1]! / mm, l[3 * k + 2]! / mm]).map((v, c) => v - o[c]!)).flat() }));
  return { nodes, size, axes, mats, meshes, faces: Int32Array.from(faces!), tris: Int32Array.from(tris!), sets, segs: Int32Array.from(segs!), ends: Int32Array.from(ends!), irons: irons.map((l) => [...new Set(l)].flatMap((n) => at.get(n) ?? [])).filter((l) => l.length), kits, low };
}
/** 부품들의 꼭짓점 */
function* pointsOf(scene: Scene3d, l: readonly Pick<ReturnType<typeof apartsOf>[number], 'from'>[]): Generator<V3> { const out: V3[] = []; for (const a of l) eachPoint({ scene }, a, (...p) => void out.push(p)); yield* out; }

/** 지은 장면의 벽: 뒤가 y 0이고 앞이 −y다 */
const [RIGHT, OUT]: [V3, V3] = [[1, 0, 0], [0, -1, 0]];
const WALL = { n: OUT, off: 0 };
/** 지은 장면의 부품 하나: 벽의 틀에서의 상자와 삼각형(mm) */
interface Placed { i: number; board: boolean; tris: Float64Array; box: Box }
function placedOf(scene: Scene3d, a: ReturnType<typeof apartsOf>[number], i: number): Placed {
  const mm = mmPerSceneUnit(scene.units);
  const pts: number[] = [];
  eachPoint({ scene }, a, (...p) => { for (const v of p) pts.push(v * mm); });
  const tris = Float64Array.from(pts);
  return { i, board: a.row >= 0, tris, box: boxIn(tris, RIGHT, OUT) };
}

/** 618차: 좌우를 뒤집은 장. 폭은 철물을 뺀 것이라 놓을 자리가 그대로다 */
export function mirrorBody(body: CabBody): CabBody {
  const iron = new Set(body.irons.flat());
  let wide = -Infinity;
  for (let k = 0, at = 0; k < body.faces.length; at += 9 * body.faces[k + 2]!, k += 3) { if (!iron.has(body.faces[k + 1]!)) for (let j = at; j < at + 9 * body.faces[k + 2]!; j += 3) wide = Math.max(wide, body.tris[j]!); }
  const tris = new Int32Array(body.tris.length);
  // 거울에 비추면 도는 쪽이 바뀌므로 둘째와 셋째 점을 바꾼다
  for (let k = 0; k < tris.length; k += 9) for (const [to, from] of [[0, 0], [3, 6], [6, 3]] as const) { tris[k + to] = wide - body.tris[k + from]!; for (const c of [1, 2]) tris[k + to + c] = body.tris[k + from + c]!; }
  return { ...body, tris, ends: body.ends.map((v, k) => (k % 3 ? v : wide - v)), axes: body.axes.map((v, k) => (k % 3 ? v : 0 - v)), kits: body.kits.map((x) => ({ ...x, at: x.at.map((v, k) => (k % 3 ? v : wide / FINE - v)) })) };
}

/** 놓을 장 하나 */
interface Put {
  body: CabBody;
  at: readonly [x: number, y: number, z: number];
  /** 618차: 장의 오른쪽이 보는 쪽(없으면 장면의 오른쪽) */
  u?: readonly [number, number];
  name: string;
  /** 노드의 지문의 머리: 다시 지어도 번호와 표시가 이어지게 놓인 차례로 짓는다 */
  id: string;
  /** 크기를 바꾸며 긴 쪽이 바뀐 부품의 노드들: 처음의 결을 지킨다 */
  cross?: readonly number[];
}
/** 장들을 놓은 장면. 앞은 −y를 본다. tops: 장마다의 맨 위 노드 */
function sceneOf(puts: readonly Put[], units: string): { scene: Scene3d; tops: number[]; no: readonly Int32Array[] } {
  const mm = mmPerSceneUnit(units);
  const mats: SkpMaterialStat[] = [];
  const matOf = (body: CabBody, k: number): SkpMaterialStat => {
    const [name, color, textured] = k < 0 ? [BARE, [0.82, 0.82, 0.8, 1] as Rgba, false] as const : body.mats[k]!;
    let s = mats.find((x) => x.name === name);
    if (!s) mats.push((s = { name, color: [...color] as SkpMaterialStat['color'], textured, faces: 0, area: 0, meshIds: [] }));
    return s;
  };
  // ── 노드의 차례: 윗단계부터 옆으로 ──
  const kids = puts.map(({ body }) => { const l = body.nodes.map((): number[] => []); body.nodes.forEach(([up], k) => { if (up >= 0) l[up]!.push(k); }); return l; });
  const order: [put: number, node: number][] = puts.map((_, p) => [p, 0]);
  const no = puts.map(({ body }) => new Int32Array(body.nodes.length));
  for (let k = 0; k < order.length; k++) { const [p, n] = order[k]!; no[p]![n] = k; for (const c of kids[p]![n]!) order.push([p, c]); }
  const count = order.length;
  const ints = (n: number, v = 0): Int32Array => new Int32Array(n).fill(v);
  const defs: string[] = [];
  const defAt = new Map<string, number>();
  const defOf = (s: string): number => { let i = defAt.get(s); if (i === undefined) defAt.set(s, (i = defs.push(s) - 1)); return i; };
  const nodeOf = (k: number): CabBody['nodes'][number] => puts[order[k]![0]]!.body.nodes[order[k]![1]]!;
  const parent = Int32Array.from({ length: count }, (_, k) => { const [p] = order[k]!; const up = nodeOf(k)[0]; return up < 0 ? -1 : no[p]![up]!; });
  const depth = new Uint8Array(count);
  const [firstChild, childCount] = [ints(count, -1), new Uint32Array(count)];
  parent.forEach((up, k) => { depth[k] = up < 0 ? 1 : depth[up]! + 1; if (up >= 0) { if (firstChild[up]! < 0) firstChild[up] = k; childCount[up]!++; } });

  // ── 그물과 모서리 ──
  /** 노드마다의 면과 선분 */
  const own = puts.map(({ body }) => {
    const [f, l] = [new Map<number, number[]>(), new Map<number, number[]>()];
    let tri = 0;
    const from: number[] = [];
    for (let k = 0; k < body.faces.length; k += 3) { const n = body.faces[k + 1]!; const had = f.get(n); if (had) had.push(k); else f.set(n, [k]); from.push(tri); tri += body.faces[k + 2]!; }
    for (let k = 0; k < body.segs.length; k += 3) { const n = body.segs[k + 1]!; const had = l.get(n); if (had) had.push(k); else l.set(n, [k]); }
    return { f, l, from };
  });
  interface Sheet { pos: number[]; nrm: number[]; first: number[]; front: SkpMaterialStat; back: SkpMaterialStat | null }
  const sheets: Sheet[] = [];
  const sheetAt = new Map<string, number>();
  const sheetOf = (body: CabBody, k: number): number => {
    const [a, b] = body.meshes[k]!;
    const [front, back] = [matOf(body, a), b === null ? null : matOf(body, b)];
    const key = `${mats.indexOf(front)} ${back ? mats.indexOf(back) : ''}`;
    let i = sheetAt.get(key);
    if (i === undefined) sheetAt.set(key, (i = sheets.push({ pos: [], nrm: [], first: [], front, back }) - 1));
    return i;
  };
  const threads: { pos: number[]; curves: number[]; kind: number }[] = [];
  const threadAt = puts.map(({ body }) => { const base = threads.length; for (const kind of body.sets) threads.push({ pos: [], curves: [], kind }); return base; });
  const runs: [item: number, start: number, node: number, line: boolean][] = [];
  const [runFirst, runEnd, faceCount, edgeCount] = [new Uint32Array(count), new Uint32Array(count), new Uint32Array(count), new Uint32Array(count)];
  const walk = (k: number): void => {
    const [p, n] = order[k]!;
    const { body, at, u: [cs, sn] = [1, 0] } = puts[p]!;
    const point = (l: Int32Array, v: number): V3 => { const [x, y, z] = [l[v]! / FINE, l[v + 1]! / FINE, l[v + 2]! / FINE]; return [(x * cs - y * sn + at[0]) / mm, (x * sn + y * cs + at[1]) / mm, (z + at[2]) / mm]; };
    runFirst[k] = runs.length;
    const open = new Map<string, number>();
    for (const f of own[p]!.f.get(n) ?? []) {
      const item = sheetOf(body, body.faces[f]!);
      const s = sheets[item]!;
      if (!open.has(`m${item}`)) { open.set(`m${item}`, 1); runs.push([item, s.pos.length / 9, k, false]); }
      s.first.push(s.pos.length / 9);
      const from = own[p]!.from[f / 3]!;
      const l = Array.from({ length: body.faces[f + 2]! }, (_, j) => [0, 3, 6].map((c) => point(body.tris, 9 * (from + j) + c)) as [V3, V3, V3]);
      const m = l.reduce<V3>((sum, [a, b, c]) => { const [u, v] = [b.map((x, i) => x - a[i]!), c.map((x, i) => x - a[i]!)] as [V3, V3]; return [sum[0] + u[1] * v[2] - u[2] * v[1], sum[1] + u[2] * v[0] - u[0] * v[2], sum[2] + u[0] * v[1] - u[1] * v[0]]; }, [0, 0, 0]);
      const long = Math.hypot(...m) || 1;
      for (const x of l) for (const q of x) for (let c = 0; c < 3; c++) { s.pos.push(q[c]!); s.nrm.push(m[c]! / long); }
      s.front.faces++;
      faceCount[k]!++;
    }
    for (const g of own[p]!.l.get(n) ?? []) {
      const item = threadAt[p]! + body.segs[g]!;
      const s = threads[item]!;
      if (!open.has(`l${item}`)) { open.set(`l${item}`, 1); runs.push([item, s.curves.length, k, true]); }
      for (const e of [0, 3]) for (const v of point(body.ends, 2 * g + e)) s.pos.push(v);
      s.curves.push(body.segs[g + 2]!);
      edgeCount[k]!++;
    }
    for (const c of kids[p]![n]!) { const j = no[p]![c]!; walk(j); faceCount[k]! += faceCount[j]!; edgeCount[k]! += edgeCount[j]!; }
    runEnd[k] = runs.length;
  };
  puts.forEach((_, p) => walk(p));
  const meshes = sheets.map((s, i): Mesh3d => { const id = `skp-mesh-${i}`; s.front.meshIds.push(id); if (s.back) { s.back.meshIds.push(id); (s.back.backMeshIds ??= []).push(id); } return { id, name: s.front.name, positions: Float64Array.from(s.pos) as unknown as Float32Array, normals: Float32Array.from(s.nrm), indices: Uint32Array.from({ length: s.pos.length / 3 }, (_, k) => k), color: [...s.front.color] as Rgba, ...(s.back ? { backColor: [...s.back.color] as Rgba } : {}), group: 'Layer0', doubleSided: true } as Mesh3d; });
  // 원과 호는 이 꼴의 이름에서만 찾는다(outline.ts linesOf)
  const lines = threads.map((s, i): LineSet3d => ({ id: `skp-${EDGES[s.kind]!}-${i}`, positions: Float64Array.from(s.pos) as unknown as Float32Array, color: [...EDGE] as Rgba, group: 'Layer0' }) as LineSet3d);
  const nm = meshes.length;

  // ── 배치 행렬: 윗노드의 축을 거꾸로 곱한다 ──
  const matrix = new Float64Array(16 * count);
  const axesOf = (k: number): number[] => { const [p, n] = order[k]!; const { body, u: [cs, sn] = [1, 0] } = puts[p]!; const a = body.axes.subarray(9 * n, 9 * n + 9); return [0, 3, 6].flatMap((o) => [a[o]! * cs - a[o + 1]! * sn, a[o]! * sn + a[o + 1]! * cs, a[o + 2]!]); };
  for (let k = 0; k < count; k++) {
    const w = axesOf(k);
    const u = parent[k]! < 0 ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : axesOf(parent[k]!);
    const [a, b, c] = [u.slice(0, 3), u.slice(3, 6), u.slice(6, 9)] as [V3, V3, V3];
    const x = (p: V3, q: V3): V3 => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
    const det = dot(a, x(b, c)) || 1;
    const rows = [x(b, c), x(c, a), x(a, b)];
    for (let col = 0; col < 3; col++) for (let r = 0; r < 3; r++) matrix[16 * k + 4 * col + r] = dot(rows[r]!, w.slice(3 * col, 3 * col + 3)) / det;
    matrix[16 * k + 15] = 1;
  }
  const names = order.map(([p, n], k) => (parent[k]! < 0 ? puts[p]!.name : puts[p]!.body.nodes[n]![2]));
  const definition = Int32Array.from({ length: count }, (_, k) => defOf(nodeOf(k)[3]));
  const items = nm + lines.length;
  const tree = {
    count, parent, depth, kind: Uint8Array.from({ length: count }, (_, k) => nodeOf(k)[1]), flags: new Uint8Array(count), names, definition, definitionNames: defs, tag: ints(count), tagNames: ['Layer0'], faces: faceCount, edges: edgeCount, firstChild, childCount, rootCount: puts.length,
    meshFirst: ints(count, -1), meshEnd: ints(count, -1), lineFirst: ints(count, -1), lineEnd: ints(count, -1), runFirst, runEnd,
    runItem: Uint32Array.from(runs, (r) => (r[3] ? nm : 0) + r[0]), runStart: Uint32Array.from(runs, (r) => r[1]), runNode: Int32Array.from(runs, (r) => r[2]), runsDropped: false, itemOwner: ints(items, -1), splitDepth: 0, listedDepth: depth.reduce((m, v) => Math.max(m, v), 1), unlisted: false,
  } satisfies Omit<TreeView, 'itemIndex' | 'meshCount'>;
  const size = new Float32Array(3 * count);
  order.forEach(([p, n], k) => { for (let c = 0; c < 3; c++) size[3 * k + c] = puts[p]!.body.size[3 * n + c]! / mm; });
  const treeInfo: SkpTreeInfo = { guid: order.map(([p, n]) => `${puts[p]!.id}/${n}`), attrs: ints(count, -1), size, area: new Float64Array(count), locked: new Uint8Array(count), definitionDescription: defs.map(() => ''), definitionGuid: defs.map(() => ''), definitionAttrs: ints(defs.length, -1), matrix };
  const meta = {
    format: 'SketchUp', tagStats: [{ name: 'Layer0', default: true, visible: true }], materialStats: mats, tree, treeInfo, faceRuns: sheets.map((s) => Uint32Array.from(s.first)), segmentCurves: threads.map((s) => Int32Array.from(s.curves)),
    ...(puts.some((x) => x.cross) ? { crossNodes: puts.flatMap((x, p) => (x.cross ?? []).map((n) => no[p]![n]!)) } : {}),
    extraItems: { soft: lines.filter((_, i) => threads[i]!.kind === 1).map((l) => l.id), hidden: lines.filter((_, i) => threads[i]!.kind === 2).map((l) => l.id), hiddenWhy: threads.flatMap((s) => (s.kind === 2 ? [1] : [])), softSegments: 0, hiddenFaces: 0, hiddenSegments: 0, objectFaces: 0, objectSegments: 0 },
  };
  return { scene: { name: '', units, meshes, lines, warnings: [], meta } as unknown as Scene3d, tops: puts.map((_, p) => p), no };
}

/** 장면에 놓인 장 하나의 부품들: 가구의 것과 철물의 묶음들 */
function partsOf(scene: Scene3d, body: CabBody): { all: ReturnType<typeof apartsOf>; own: number[]; irons: number[][] } | null {
  const was = scenePlates(scene, whole(scene));
  if (!was) return null;
  const all = apartsOf({ scene, tree: readTree(scene) }, was.list);
  // 장 하나뿐인 장면이라 노드의 차례만 다시 짓는다
  const kids = body.nodes.map((): number[] => []);
  body.nodes.forEach(([up], k) => { if (up >= 0) kids[up]!.push(k); });
  const order = [0];
  for (let k = 0; k < order.length; k++) for (const c of kids[order[k]!]!) order.push(c);
  const iron = new Map(body.irons.flatMap((l, k) => l.map((n) => [order.indexOf(n), k] as const)));
  const irons = body.irons.map((): number[] => []);
  const own: number[] = [];
  all.forEach((a, i) => { const k = iron.get(a.node >= 0 ? a.node : (a.path.at(-1) ?? -1)); if (k === undefined) own.push(i); else irons[k]!.push(i); });
  return { all, own, irons: irons.filter((l) => l.length) };
}
/** 열린 파일의 가구 하나를 보관할 꼴로 */
export function keepBody(scene: Scene3d, scope: MeshScope, ask: KeepAsk): CabBody | null {
  const was = scenePlates(scene, scope);
  if (!was) return null;
  const even = { how: 'even' } as const;
  // 그 가구만 남긴 장면
  const { scene: only } = resizeScene(scene, was, { ...ask, to: [null, null, null], split: [even, even, even], parts: {}, groups: {}, kits: [] });
  if (!only) return null;
  const all = apartsOf({ scene, tree: readTree(scene) }, was.list);
  const nodeOf = (i: number): number => { const a = all[i]!; return a.node >= 0 ? a.node : (a.path.at(-1) ?? -1); };
  const body = bodyOf(only, ask, pointsOf(scene, ask.own.map((i) => all[i]!)), ask.irons.map((l) => l.map(nodeOf)));
  const { scene: alone } = sceneOf([{ body, at: [0, 0, 0], name: '', id: '0' }], 'mm');
  const parts = partsOf(alone, body);
  const boxes = (parts?.own ?? []).map((i) => placedOf(alone, parts!.all[i]!, i));
  return boxes.length ? { ...body, low: standOf(boxes, hullOf(boxes.map((p) => p.box)), WALL, 0).low ?? 0 } : body;
}
export function keepPlates(scene: Scene3d, scope: MeshScope): MeshResult {
  const cab = keepBody(scene, scope, scope.plates!.keep!);
  return { data: new ArrayBuffer(0), triangles: 0, meshes: 0, plates: 'none', ...(cab ? { cab } : {}) };
}

const FRONT = { right: [1, 0], front: [0, -1] } as { right: [number, number]; front: [number, number] };
/** 새 크기로 지은 장. 크기가 그대로면 그대로다 */
async function sized(body: CabBody, to: RunAsk['items'][number]['to'], units: string, sizedPlates: typeof Job.sizedPlates): Promise<{ body: CabBody | null; report: SizeReport | null; cross?: number[] }> {
  if (to.every((v) => v === null)) return { body, report: null };
  const { scene } = sceneOf([{ body, at: [0, 0, 0], name: '', id: '0' }], units);
  const parts = partsOf(scene, body);
  if (!parts) return { body: null, report: null };
  const even = { how: 'even' } as const;
  const scope = whole(scene, { ...PLATES, size: { own: parts.own, irons: parts.irons, ...FRONT, to, split: [even, even, even], parts: {}, groups: {}, kits: body.kits } });
  const got = await sizedPlates(scene, '', scope);
  const made = got.sized?.scene;
  if (!made) return { body: null, report: got.sized ?? null };
  const next = { ...scene, meshes: made.meshes, lines: made.lines, meta: { ...scene.meta, ...made.meta, treeInfo: scene.meta!.treeInfo } } as Scene3d;
  const now = partsOf(next, body);
  const { scene: _, ...report } = got.sized!;
  void _;
  // 노드의 차례는 지은 장면의 것(윗단계부터 옆으로)이다
  const cross = report.flips.flatMap((i) => (parts.all[i]!.node >= 0 ? [parts.all[i]!.node] : []));
  return now ? { cross, body: bodyOf(next, { ...FRONT, kits: [] }, pointsOf(next, now.own.map((i) => now.all[i]!)), now.irons.map((l) => l.map((i) => { const a = now.all[i]!; return a.node >= 0 ? a.node : (a.path.at(-1) ?? -1); }))), report } : { body: null, report };
}

/** 살필 것이 있는 답인가 */
const odd = (r: SizeReport): boolean => !!(r.short.length || r.off.length || r.parted.length || r.opened.length || r.worse.length || r.perched.some((x) => !x.done));
export async function runScene(ask: RunAsk, sizedPlates: typeof Job.sizedPlates): Promise<{ scene: Scene3d | null; run: RunMade }> {
  const run: RunMade = { stops: [], notes: [] };
  const made = new Map<string, Awaited<ReturnType<typeof sized>>>();
  const turned = new Map<CabBody, CabBody>();
  const puts: Put[] = [];
  const frames = ask.walls ?? [{ u: [1, 0], n: [0, -1], o: [0, 0], site: null, push: 0 }];
  for (const [item, { cab, at: [x, z], to, name, wall = 0, flip }] of ask.items.entries()) {
    const key = `${cab} ${to.map((v) => v?.toFixed(4)).join()}`;
    let got = made.get(key);
    if (!got) {
      made.set(key, (got = await sized(ask.cabs[cab]!, to, ask.units, sizedPlates)));
      if (got.report && got.body && odd(got.report)) run.notes.push({ item, report: got.report });
      if (!got.body) run.stops.push({ item, report: got.report ?? ({ stops: [{ why: 'lost', axis: 0 }] } as unknown as SizeReport) });
    }
    if (!got.body) continue;
    let { body } = got;
    if (flip) { if (!turned.has(body)) turned.set(body, mirrorBody(body)); body = turned.get(body)!; }
    const { u, n, o, push } = frames[wall]!;
    puts.push({ body, at: [o[0] + x * u[0] + push * n[0], o[1] + x * u[1] + push * n[1], z], u, name, id: `run/${item}/${cab}`, ...(got.cross?.length ? { cross: got.cross } : {}) });
  }
  if (run.stops.length || !puts.length) return { scene: null, run };
  const { scene, no } = sceneOf(puts, ask.units);
  return { scene: dressed(scene, puts, no, ask, run), run };
}

/** 벽 하나의 틀에서 본 것 */
interface Side {
  u: V3;
  n: V3;
  /** 틀의 X와 y를 잰 데까지의 거리 */
  off: [number, number];
  site: Site | null;
  world: (p: readonly [x: number, y: number, z: number]) => V3;
}
const sideOf = ({ u, n, o, site }: { u: [number, number]; n: [number, number]; o: [number, number]; site: Site | null }): Side => ({ u: [...u, 0], n: [...n, 0], off: [o[0] * u[0] + o[1] * u[1], o[0] * n[0] + o[1] * n[1]], site, world: ([x, y, z]) => [o[0] + x * u[0] + y * n[0], o[1] + x * u[1] + y * n[1], z] });
/** 그 틀에서 잰 상자 */
const seenBy = ({ u, n, off }: Side, tris: Float64Array): Box => { const b = boxIn(tris, u, n, off[1]); return { ...b, u0: b.u0 - off[0], u1: b.u1 - off[0] }; };
/** 줄 하나가 놓인 사이의 벽: 두 끝은 벽이면 잰 그대로, 기둥이나 창이면 그 X에 곧게 선다 */
function wallsOf({ site }: Side, [from, to]: readonly [number, number], ends: readonly [boolean, boolean], top: number): Site {
  const real = site && new Walls(site);
  const zs = [...new Set([0, ...(real ? real.heights(0, top) : []), top])];
  const at = (k: 0 | 1, z: number): number | null => (real && ends[k] ? (k ? real.right(z, 0) : real.left(z, 0)) : k ? to : from);
  const widths = zs.flatMap((z) => { const [p, q] = [at(0, z), at(1, z)]; return p === null || q === null ? [] : [{ z, w: q - p, l: 0 - p }]; });
  /** 바닥을 잰 자리의 시작: 벽에서는 가장 낮은 잰 자리 */
  const [base, x0] = [real ? 0 - real.away(0) : 0, 0 - (widths[0]?.l ?? 0 - from)];
  const slope = (k: 0 | 1): number => (real && ends[k] ? (real.slope[k] ?? 0) : 0);
  return {
    widths, corners: ([0, 1] as const).map((k) => ({ a: null, b: null, c: null, deep: 1000, by: (0 - slope(k)) * 1000, long: null })) as Site['corners'],
    floor: site ? site.floor.map((x) => ({ ...x, x: x.x === null ? null : x.x + base - x0 })) : [0, to - from].map((x) => ({ x, back: 0, front: 0 })), ceiling: [], bow: [], things: [],
    ...(site?.beside ? { beside: site.beside.map((l, k) => (ends[k as 0 | 1] ? l : [])) as Site['beside'] & {} } : {}),
  };
}

/** 필러와 걸레받이, 상판을 더한다 */
function dressed(scene: Scene3d, puts: readonly Put[], no: readonly Int32Array[], ask: RunAsk, run: RunMade): Scene3d {
  const was = scenePlates(scene, whole(scene));
  if (!was) return scene;
  const all = apartsOf({ scene, tree: readTree(scene) }, was.list);
  /** 장마다의 부품들: 맨 위의 노드가 놓인 차례다 */
  const byPut = puts.map((): number[] => []);
  all.forEach((a, i) => { const top = a.path[0] ?? a.node; byPut[top]?.push(i); });
  const sides = (ask.walls ?? [{ u: [1, 0], n: [0, -1], o: [0, 0], site: null }] as { u: [number, number]; n: [number, number]; o: [number, number]; site: Site | null }[]).map(sideOf);
  const pieces_ = byPut.map((l) => l.map((i) => placedOf(scene, all[i]!, i)));
  const unitIn = (k: number, side: Side): FitUnit => {
    const parts = pieces_[k]!.map((p) => ({ ...p, box: seenBy(side, p.tris) }));
    // 폭은 판으로만 잰다: 옆으로 나온 철물은 틈에 넣지 않는다
    const box = hullOf((parts.some((p) => p.board) ? parts.filter((p) => p.board) : parts).map((p) => p.box));
    return { key: String(k), box, how: box.z0 <= 200 ? 'floor' : 'hung', ...standOf(parts, box, { n: side.n, off: side.off[1] }, 0) };
  };
  const units = puts.map((_, k) => unitIn(k, sides[ask.items[k]!.wall ?? 0]!));
  const adds: FitAsk['adds'] = [];
  const { corner } = ask;
  const tilt = corner?.tilt ?? 0;
  /** 그 줄의 귀에 가장 가까운 장(items의 몇째). wall: 어느 벽의 */
  const atCorner = (wall: 0 | 1, high: boolean): number[] => ask.spans.flatMap((s) => (s.corner && (s.wall ?? 0) === wall && !!s.high === high ? s.row.filter((x): x is number => typeof x === 'number') : []));
  /** 그 벽의 줄에서 귀에 가장 가까운 장 */
  const nextTo = (wall: 0 | 1, high: boolean): number | null => { const at = (q: number): number => fromCorner(wall, nearEnd(wall) ? units[q]!.box.u1 : units[q]!.box.u0); return atCorner(wall, high).reduce<number | null>((m, k) => (m === null || at(k) < at(m) ? k : m), null); };
  const nearEnd = (wall: 0 | 1): 0 | 1 => (corner ? (wall ? ((1 - corner.at) as 0 | 1) : corner.at) : 0);
  /** 귀의 X에서 방 쪽으로의 거리 */
  const fromCorner = (wall: 0 | 1, x: number): number => (nearEnd(wall) ? corner!.ends[wall] - x : x - corner!.ends[wall]);
  /** 귀까지 간 줄의 장들이 옆 줄의 앞에 내민 앞면(벽의 줄에서) */
  const faceAt = (own: 0 | 1, high: boolean): number => {
    const ell = corner![high ? 'high' : 'low']!.ell;
    const { push } = ask.walls![own]!;
    if (ell) return ell.long + push;
    const l = atCorner(own, high);
    // 637차: 이 줄의 깊이는 손잡이가 아니라 앞면까지다. 필러가 거기 서고, 화면의 셈(runview.ts)도 그렇다. 전에는 손잡이만큼 더 본 데에 깊은 장이 있으면 필러가 옆 줄의 앞면에서 떨어졌다
    const deep = atCorner((1 - own) as 0 | 1, high).reduce((m, k) => Math.max(m, units[k]!.face), 0);
    const span = reach(deep, l.reduce((m, k) => Math.max(m, units[k]!.box.v1), 0), tilt);
    // 깊이가 끝나는 데에서 꼭 시작하는 장은 들지 않는다
    const near = l.filter((k) => fromCorner(own, nearEnd(own) ? units[k]!.box.u1 : units[k]!.box.u0) < span - 0.05);
    return (near.length ? near : l).reduce((m, k) => Math.max(m, units[k]!.face), 0);
  };
  for (const { from, to, open, row, wall = 0, high = false, corner: touches, ends = [true, true] as [boolean, boolean] } of ask.spans) {
    const real = row.filter((x): x is number => typeof x === 'number').map((k) => units[k]!);
    if (!real.length) continue;
    const side = sides[wall]!;
    // 빈 자리는 가장 가까운 장의 앞줄과 밑을 따른다. 638차: 왼쪽 끝끼리 재면 왼쪽 장의 폭에 따라 갈렸다. 장과의 틈으로 재고, 양쪽에 붙었으면 앞으로 더 나온 장을 따른다
    const l = row.map((x): FitUnit => {
      if (typeof x === 'number') return units[x]!;
      const off = (o: FitUnit): number => Math.max(0, o.box.u0 - x[0] - x[1], x[0] - o.box.u1);
      const next = real.reduce((m, o) => { const d = off(o) - off(m); return d < -0.5 || (d < 0.5 && o.face > m.face + 0.5) ? o : m; });
      return { key: '', box: { ...next.box, u0: x[0], u1: x[0] + x[1] }, face: next.face, how: next.how, low: next.low, kicked: next.kicked };
    });
    const meet = touches && corner ? corner[high ? 'high' : 'low'] : null;
    const end = nearEnd(wall);
    const top = l.reduce((m, o) => Math.max(m, o.box.z1), 0);
    const put = (r: ReturnType<typeof fitOf>, own: readonly FitUnit[], drop: (kind: string) => boolean): void => {
      for (const s of r.strips) {
        if (!added(s) || drop(s.kind)) continue;
        const who = [...new Set(s.units.flatMap((k) => (own[k]!.key ? [puts[Number(own[k]!.key)]!.name] : [])))].join(', ');
        const name = ask.names[s.kind as 'left'] ?? ask.names[s.kind === 'inleft' ? 'left' : 'right'];
        adds.push({ name: who ? name.replace('{0}', who) : name.replace(/\s*[(（]\{0\}[)）]/, ''), mat: ask.panel.mat, ...(ask.panel.color ? { color: ask.panel.color } : {}), ring: s.ring!.map(([x, z]) => side.world([x, s.y, z])), n: [...side.n], thick: ask.panel.thick });
      }
    };
    const rules = { ...ask.rules, room: 0, place: 'still' as const, top: false, trim: false };
    // ── 필러 ──
    const other = (1 - wall) as 0 | 1;
    const list = [...l];
    // 귀의 필러는 문이 열리는 데 드는 만큼이라 정한 폭보다 넓을 수 있다
    let wide = ask.rules.most;
    if (meet && meet.own !== wall && !meet.ell) {
      const face = faceAt(meet.own, high);
      const zs = atCorner(meet.own, high).map((k) => units[k]!.box);
      const e = corner!.ends[wall];
      const next = end ? l.at(-1)! : l[0]!;
      // 필러는 이 줄의 앞면에 선다: 거기에서 옆 줄의 앞면까지
      const out = Math.max(reachAt(face, next.face, tilt), reachAt(face, next.face - ask.panel.thick, tilt));
      const edge: [number, number] = end ? [e - out, e] : [e, e + out];
      const guest: FitUnit = { key: '', box: { u0: edge[0], u1: edge[1], v0: 0, v1: next.box.v1, z0: zs.reduce((m, b) => Math.min(m, b.z0), Infinity), z1: Math.min(top, zs.reduce((m, b) => Math.max(m, b.z1), 0)) }, face: next.face, how: next.how, low: null, kicked: false, guest: true, edge };
      wide = Math.max(wide, end ? edge[0] - next.box.u1 : next.box.u0 - edge[1]);
      if (zs.length) list.splice(end ? list.length : 0, 0, guest);
    }
    const cut = (kind: string): boolean => (kind === 'left' && (open[0] || (!!meet && !end))) || (kind === 'right' && (open[1] || (!!meet && !!end)));
    put(fitOf(wallsOf(side, [from, to], ends, top), { ...rules, kick: false, most: wide }, list, [list.map((_, k) => k)], ask.panel.thick), list, (kind) => cut(kind));
    // ── 걸레받이: 귀에서는 두 줄의 것이 맞댄다 ──
    if (!ask.rules.kick || high) continue;
    let under = [...l];
    const stop: [number, number] = [from, to];
    const free: [boolean, boolean] = [ends[0]!, ends[1]!];
    if (meet) {
      const { ell, own } = meet;
      const mine = own === wall;
      /** 옆 줄의 걸레받이의 앞면 */
      const theirs = (ell ? (mine ? ell.side + ask.walls![other]!.push : ell.long + ask.walls![own]!.push) : mine ? atCorner(other, high).reduce((m, k) => Math.max(m, units[k]!.face), 0) : faceAt(own, high)) - ask.rules.inset;
      if (ell) {
        const k = nextTo(own, high);
        const corners = k === null ? null : mine ? units[k]! : unitIn(k, side);
        if (corners) { const seat: FitUnit = { ...corners, face: (mine ? ell.long + ask.walls![own]!.push : ell.side + ask.walls![wall]!.push) }; under = mine ? under.map((o) => (o === corners ? seat : o)) : end ? [...under, seat] : [seat, ...under]; }
      }
      const hides = mine && !(atCorner(other, high).length || ell) ? 0 : theirs > 0 ? [0, ask.panel.thick].reduce((m, t) => Math.max(m, reachAt(theirs, l.reduce((n, o) => Math.max(n, o.face), 0) - ask.rules.inset - t, tilt)), 0) : theirs;
      if (hides > 0) {
        const limit = corner!.ends[wall] + (end ? -1 : 1) * (hides - (mine ? ask.panel.thick : 0));
        stop[end] = limit;
        free[end] = false;
        under = under.flatMap((o) => { const box = end ? { ...o.box, u1: Math.min(o.box.u1, limit - 1) } : { ...o.box, u0: Math.max(o.box.u0, limit + 1) }; return box.u1 - box.u0 > 1 ? [{ ...o, box }] : []; });
      }
    }
    if (under.length) put(fitOf(wallsOf(side, stop, free, top), { ...rules, sides: rules.sides || !!meet, between: false }, under, [under.map((_, k) => k)], ask.panel.thick), under, (kind) => kind !== 'kick');
  }
  if (corner) for (const high of [false, true]) {
    const meet = corner[high ? 'high' : 'low'];
    if (!meet || meet.ell) continue;
    const other = (1 - meet.own) as 0 | 1;
    const [mine, theirs] = [atCorner(other, high), atCorner(meet.own, high)];
    if (!mine.length || !theirs.length) continue;
    const need = (k: number, wall: 0 | 1, against: readonly number[], carcass = false): CornerNeed | null => {
      const { sight, fronts } = opened(puts[k]!, no[k]!, pieces_[k]!, all, sides[wall]!);
      const { hand } = ask.items[k]!;
      const moving = new Set([...fronts.leaves, ...fronts.drawers].flatMap((x) => [...x.own, ...x.along]));
      const rest = sight.solids.flatMap((_, i) => (moving.has(i) ? [] : [i]));
      const [here, there] = [sides[wall]!, sides[1 - wall]!];
      const still = against.flatMap((j) => pieces_[j]!.map((p): Still => {
        const b = boxIn(p.tris, here.u, here.n, here.off[1]);
        if (!tilt) return b;
        // 옆 벽의 틀에서 잰 네모를 이 벽의 틀로
        const o = boxIn(p.tris, there.u, there.n, there.off[1]);
        const to = (x: number, v: number): [number, number] => { const [px, py] = [0, 1].map((c) => x * there.u[c]! + (v + there.off[1]) * there.n[c]!) as [number, number]; return [px * here.u[0] + py * here.u[1], px * here.n[0] + py * here.n[1] - here.off[1]]; };
        return { ...b, quad: [to(o.u0, o.v0), to(o.u1, o.v0), to(o.u1, o.v1), to(o.u0, o.v1)] };
      }));
      const r = cornerNeed(sight, fronts, actsOf(fronts, () => hand ?? ''), still, { u: sides[wall]!.u, n: sides[wall]!.n, off: sides[wall]!.off[1] }, nearEnd(wall) ? -1 : 1, carcass ? rest : []);
      let x = r.next();
      while (!x.done) x = r.next();
      return x.value;
    };
    const first = nextTo(other, high)!;
    const gap = fromCorner(other, nearEnd(other) ? units[first]!.box.u1 : units[first]!.box.u0) - reach(faceAt(meet.own, high), units[first]!.face, tilt);
    const got = need(first, other, theirs, true);
    (run.corners ??= []).push({ high, item: first, by: got?.by ?? -Infinity, gap, deg: got?.deg ?? null, guess: !!got?.guess, ...(got?.shut ? { shut: true as const } : {}) });
    // 귀까지 간 줄: 옆 줄의 장 뒤에 숨은 문과 서랍
    const deep = mine.reduce((m, k) => Math.max(m, units[k]!.box.v1), 0);
    for (const k of theirs) {
      const { box } = units[k]!;
      if (fromCorner(meet.own, nearEnd(meet.own) ? box.u1 : box.u0) > deep + 100) continue;
      const hid = need(k, meet.own, mine);
      if (hid && hid.by > 0.5) run.corners!.push({ high, item: k, by: hid.by, gap: 0, deg: hid.deg, guess: hid.guess, blocked: true });
    }
  }
  if (ask.top) {
    const { mat, color, thick, spans, rings = [] } = ask.top;
    const lay = (side: Side, z: number, ring: readonly (readonly [number, number])[]): void => void adds.push({ name: ask.names.top, mat, ...(color ? { color } : {}), ring: ring.map(([x, y]) => side.world([x, y, z + thick])), n: [0, 0, 1], thick });
    for (const [a, b, z, deep] of spans) lay(sides[0]!, z, [[a, deep], [b, deep], [b, 0], [a, 0]]);
    for (const { z, ring, wall = 0 } of rings) lay(sides[wall]!, z, ring);
  }
  for (const { z, ring, wall = 0 } of ask.covers ?? []) adds.push({ name: ask.names.cover!, mat: ask.panel.mat, ...(ask.panel.color ? { color: ask.panel.color } : {}), ring: ring.map(([x, y]) => sides[wall]!.world([x, y, z + ask.panel.thick])), n: [0, 0, 1], thick: ask.panel.thick });
  return adds.length ? fitScene(scene, all, { adds, cuts: [] }, whole(scene).parts).scene : scene;
}
/** 장 하나의 문과 서랍을 찾는다(만들기 전 점검과 같은 셈) */
function opened({ body }: Put, no: Int32Array, parts: readonly Placed[], all: ReturnType<typeof apartsOf>, { u, n }: Side): { sight: ReturnType<typeof sightFor>; fronts: ReturnType<typeof frontsOf> extends Generator<void, infer R> ? R : never } {
  const iron = new Map(body.irons.flatMap((l, g) => l.map((k) => [no[k]!, g] as const)));
  const nodeOf = (i: number): number => { const a = all[i]!; return a.node >= 0 ? a.node : (a.path.at(-1) ?? -1); };
  const own = parts.filter((p) => !iron.has(nodeOf(p.i)));
  const bits = body.irons.map((_, g) => parts.filter((p) => iron.get(nodeOf(p.i)) === g).map((p) => p.tris)).filter((l) => l.length);
  const solids: Solid[] = [...own.map((p): Solid => ({ tris: p.tris, board: p.board, hard: false })), ...bits.map((l): Solid => { const tris = new Float64Array(l.reduce((m, t) => m + t.length, 0)); let k = 0; for (const t of l) { tris.set(t, k); k += t.length; } return { tris, board: false, hard: true, bits: l }; })];
  const mains = own.map((_, k) => k);
  const ask: FrontAsk = { own: mains, hard: bits.map((_, k) => own.length + k), paths: new Map(mains.map((k) => [k, all[own[k]!.i]!.path])), right: u, front: n };
  const sight = sightFor(solids, ask, solids.map((s) => boxOfTris(s.tris)), mains);
  const r = frontsOf(sight, ask);
  let x = r.next();
  while (!x.done) x = r.next();
  // 637차: 상자보다 아주 큰 앞판도 그 서랍의 것이다(점검 · 경첩과 같게). 전에는 좁은 서랍장의 앞판을 여닫이로 보아, 귀에서 문이 열릴 자리만큼 필러를 넓게 잡았다
  return { sight, fronts: lidded({ ask, sight, fronts: x.value }, () => false).fronts };
}

/** 지은 장면에서 부품을 찾는다. 크기 바꾸기 · 마감 · 벽에 맞추기를 함께 물었으면 이 장면에 한다 */
export async function runPlates(ask: RunAsk, name: string, scope: MeshScope, job: typeof Job, /** 629차: 지은 부엌과 앞의 고침까지 한 장면을 나눠 쓴다 */ had?: { built?: Awaited<ReturnType<typeof runScene>>; memo: Job.FitMemo }): Promise<MeshResult> {
  const { scene, run } = had?.built ?? (await runScene(ask, job.sizedPlates));
  if (had) had.built = { scene, run };
  if (!scene) return { data: new ArrayBuffer(0), triangles: 0, meshes: 0, plates: 'none', run };
  const { run: _, ...plates } = scope.plates!;
  void _;
  if (plates.size) return job.sizedPlates(scene, name, { ...scope, plates });
  if (plates.finish) return job.finishedPlates(scene, name, { ...scope, plates });
  if (plates.fit || plates.back) return job.fittedPlates(scene, name, { ...scope, plates }, had?.memo);
  const { meshes, lines, meta } = scene;
  return { ...job.sceneToPlates(scene, name, whole(scene, plates)), run, made: { meshes, lines, meta: meta as Record<string, unknown> } };
}
