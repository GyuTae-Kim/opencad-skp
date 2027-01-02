/**
 * 635차: 고친 가구를 SketchUp이 여는 파일로 되돌려 주는 워커 안의 일(누를 때 받는 조각) — 처음 장면과 차례로 고친 장면에서, 적을 것을 고르고(모두 · 달라진 가구만) COLLADA로 적고(dae.ts), 다시 풀어 견주고(daeread.ts), 무엇이 달라졌고 무엇을 담지 못하는지 센다. 화면과 글은 app/backview.ts
 *
 * - 견준 것이 다르면 파일을 내지 않고 어디가 다른지 준다
 * - 달라진 가구: 가구마다의 부품 가운데 하나라도 모양이나 자리가 달라졌으면 그 가구의 것을 모두. 어느 가구에도 들지 않은 것(함께 쓰는 상판 · 더한 필러)은 저마다 본다
 * - 무늬 그림(638차): 고르면 그림과 .dae를 압축 파일 하나로 낸다. 색을 바꾼 무늬는 바꾼 그림이다(glbjob.ts). 그림을 만들지 못한 재질은 전처럼 평균 색이고 그 수를 말한다
 * - 보이지 않는 것은 적지 않는다: 숨긴 것과 끈 태그의 것을 수로 말한다
 * - 일의 양: 장면의 삼각형 몇 번
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import { type Apart, apartsOf } from '../app/apartmesh';
import { readFaceIndex } from '../app/faces';
import type { BackAsk, BackReport, MeshResult, PlateList, PlateRow, SceneParts } from '../app/protocol';
import { nodeTag, readTree, type TreeView } from '../app/tree';
import type { SkpTextureInfo } from '../index';
import type { SkpAttrDictsMeta, SkpMetaExtras } from '../meta';
import { isOutOfMemory } from '../oom';
import { type Lump, sameLump, sceneToDae, spread, takeScene, type Taken } from './dae';
import { proveDae } from './daeread';
import { pieces, runTree } from './remesh';

const MM = 25.4;
type Sizes = BackReport['units'][number]['was'];

/** 그 노드와 그 안의 모두 */
function below(t: TreeView, node: number): number[] {
  const all = [node];
  for (const n of all) for (let c = 0; c < t.childCount[n]!; c++) all.push(t.firstChild[n]! + c);
  return all;
}
/** 부품이 든 노드들 */
const nodesOf = (t: TreeView | null, a: Apart): number[] => (!t ? [-1] : a.node >= 0 ? below(t, a.node) : [a.path.at(-1) ?? -1]);
/** 노드들이 놓인 상자(mm): 오른쪽 · 뒤 · 위 */
function boxOf(at: Taken, nodes: Iterable<number>, right: ArrayLike<number>, front: ArrayLike<number>): [number, number][] {
  const b: [number, number][] = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
  for (const n of nodes) { const t = at.lumps.get(n)?.tris ?? []; for (let i = 0; i < t.length; i += 3) [t[i]! * right[0]! + t[i + 1]! * right[1]!, 0 - t[i]! * front[0]! - t[i + 1]! * front[1]!, t[i + 2]!].forEach((v, c) => { const q = b[c]!; q[0] = Math.min(q[0], v * MM); q[1] = Math.max(q[1], v * MM); }); }
  return b;
}

/** 장면에 있으나 이 꼴에 담지 못하는 것의 수 */
function lostOf(first: Scene3d, scene: Scene3d, now: Taken, parts: SceneParts, only: ReadonlySet<number> | undefined, loose: boolean): BackReport['lost'] {
  const meta = (first.meta ?? {}) as SkpMetaExtras & { tagStats?: { name: string; default?: boolean }[] };
  const t = now.tree;
  const on = (n: number): boolean => now.lumps.has(n) && (!only || only.has(n));
  const mine = new Set<number>();
  if (t) for (let i = 0; i < t.count; i++) if (on(i)) for (let n = i; n >= 0 && !mine.has(n); n = t.parent[n]!) mine.add(n);
  const plain = new Set(['Layer0', 'Untagged', ...(meta.tagStats ?? []).flatMap((x) => (x.default ? [x.name] : []))]);
  const tagged = t ? [...mine].map((i) => nodeTag(t, i)).filter((x) => x && !plain.has(x)) : [];
  const info = meta.treeInfo;
  const pool = meta.attributes ?? [];
  const old = info ? info.guid.length : 0;
  const dict = (i: number): SkpAttrDictsMeta[] => [info?.attrs[i] ?? -1, info?.definitionAttrs[t!.definition[i]!] ?? -1].flatMap((k) => (k >= 0 && pool[k] ? [pool[k]] : []));
  const owned = [...mine].filter((i) => i < old);
  const dynamic = owned.filter((i) => dict(i).some((d) => 'dynamic_attributes' in d)).length;
  const attrs = owned.filter((i) => { const d = dict(i); return d.length && !d.some((x) => 'dynamic_attributes' in x); }).length;
  // 범위에 들지 않은 것: 파일에서 숨겼거나 화면에서 끈 것. 놓은 그림은 따로 센다
  const shown = new Map(parts);
  const index = readFaceIndex(scene);
  const tree = runTree(scene);
  let hidden = 0;
  let pictures = 0;
  for (const [item, list] of pieces(scene, tree, scene.meshes.map((_, i): SceneParts[number] => [i, null]))) {
    const ranges = shown.get(item);
    if (ranges === null) continue;
    // 구간과 면을 나란히 따라간다: 면마다 모든 구간을 보지 않게
    const [own, seen] = [[...list].sort((a, b) => a.start - b.start), [...(ranges ?? [])].sort((a, b) => a.start - b.start)];
    const faces = index.faceRuns[item] ?? Uint32Array.from({ length: own.reduce((m, r) => Math.max(m, r.start + r.count), 0) }, (_, k) => k);
    let [a, b] = [0, 0];
    for (const v of faces) {
      while (a < own.length && own[a]!.start + own[a]!.count <= v) a++;
      while (b < seen.length && seen[b]!.start + seen[b]!.count <= v) b++;
      if (!own[a] || own[a]!.start > v || (seen[b] && seen[b]!.start <= v)) continue;
      const { node } = own[a]!;
      if (tree && node >= 0 && tree.kind[node] === 2) pictures++; else hidden++;
    }
  }
  const lines = (l: readonly string[] | undefined): number => new Set(l).size;
  const extra = meta.annotationItems;
  const looks = new Map<string, boolean>();
  let back = 0;
  for (const [n, l] of now.lumps) if (on(n)) { back += l.back; for (const p of l.paint) if (p?.textured && p.pic === undefined) looks.set(p.name, true); }
  const facing = info?.definitionFaceCamera;
  return {
    textures: looks.size, back, tags: [new Set(tagged).size, tagged.length], scenes: meta.pages?.length ?? 0,
    notes: (meta.texts?.length ?? 0) + (meta.dimensions?.length ?? 0), guides: lines(extra?.guides) ? 1 : 0, sections: meta.sectionPlanes?.length ?? 0,
    dynamic, attrs, hidden, pictures, locked: owned.filter((i) => info!.locked[i]).length, boards: owned.filter((i) => facing?.[t!.definition[i]!]).length, wires: now.wires, loose,
  };
}

/** 부품마다 달라진 것: 노드로 짝짓는다 */
function partsOf(t: TreeView | null, was: { list: PlateList; aparts: readonly Apart[] }, now: { list: PlateList; aparts: readonly Apart[] }, moved: ReadonlySet<number>): BackReport['parts'] {
  const nameOf = (l: PlateList, a: Apart): string => { const r = l.rows[a.row]; return r ? (r.names[r.who?.[a.nth] ?? 0] ?? '') : t && a.node >= 0 ? t.names[a.node] || (t.definitionNames[t.definition[a.node]!] ?? '') : ''; };
  const works = (r: PlateRow): number => r.holes + r.depths.length + (r.bores?.length ?? 0) + (r.slots?.length ?? 0) + (r.carves?.length ?? 0) + (r.works?.filter((w) => w.kind !== 'miter' && w.kind !== 'shape').length ?? 0);
  const out: (BackReport['parts'][number] & { key: PlateRow | null })[] = [];
  const near = (p: readonly number[] | undefined, q: readonly number[] | undefined): boolean => p === q || (!!p && !!q && p.every((v, c) => Math.abs(v - q[c]!) <= 0.05));
  const add = (x: BackReport['parts'][number]): void => { const had = out.find((y) => y.what === x.what && y.name === x.name && near(y.was, x.was) && near(y.now, x.now) && y.holes?.[0] === x.holes?.[0] && y.holes?.[1] === x.holes?.[1]); if (had) had.count++; else out.push({ ...x, key: null }); };
  const old = new Map(was.aparts.flatMap((a) => (a.node >= 0 ? [[a.node, a] as const] : [])));
  const seen = new Set<number>();
  const bits: [Apart[], Apart[]] = [was.aparts.filter((a) => a.node < 0 && a.row >= 0), now.aparts.filter((a) => a.node < 0 && a.row >= 0)];
  const pair = (a: Apart, b: Apart): void => {
    const [p, q] = [was.list.rows[a.row], now.list.rows[b.row]];
    if (!p || !q) return;
    const [h0, h1] = [works(p), works(q)];
    const size = !near(p.size, q.size);
    if (size || h0 !== h1) add({ what: size ? 'size' : 'holes', name: nameOf(now.list, b), count: 1, was: [...p.size], now: [...q.size], ...(h0 === h1 ? {} : { holes: [h0, h1] as [number, number] }) });
  };
  for (const b of now.aparts) {
    if (b.node < 0) continue;
    const a = old.get(b.node);
    if (a) { seen.add(b.node); pair(a, b); } else if (b.row >= 0) add({ what: 'new', name: nameOf(now.list, b), count: 1, now: [...now.list.rows[b.row]!.size] });
  }
  for (const [n, a] of old) if (!seen.has(n) && a.row >= 0 && moved.has(n)) add({ what: 'gone', name: nameOf(was.list, a), count: 1, was: [...was.list.rows[a.row]!.size] });
  // 한 그룹에 여러 부품을 그린 것은 크기가 같은 것끼리 먼저 지우고, 남은 것을 차례로 짝짓는다
  const [l, r] = [[...bits[0]], [...bits[1]]];
  for (let i = l.length - 1; i >= 0; i--) { const j = r.findIndex((b) => near(was.list.rows[l[i]!.row]!.size, now.list.rows[b.row]!.size) && works(was.list.rows[l[i]!.row]!) === works(now.list.rows[b.row]!)); if (j >= 0) { l.splice(i, 1); r.splice(j, 1); } }
  l.forEach((a, k) => { const b = r[k]; if (b) pair(a, b); else add({ what: 'gone', name: nameOf(was.list, a), count: 1, was: [...was.list.rows[a.row]!.size] }); });
  for (const b of r.slice(l.length)) add({ what: 'new', name: nameOf(now.list, b), count: 1, now: [...now.list.rows[b.row]!.size] });
  return out.map(({ key: _, ...x }) => (void _, x));
}

/** first · was: 처음 장면과 그 범위, 목록. scene · parts · list: 고친 것 */
/** 638차: 적을 면이 쓰는 무늬 그림들. 못 만든 것은 빠지고 평균 색으로 적는다. 푼 그림을 여럿 함께 들지 않게 하나씩 한다 */
async function picturesOf(scene: Scene3d, parts: SceneParts): Promise<Map<string, { path: string; alpha: boolean; data: Uint8Array }>> {
  const out = new Map<string, { path: string; alpha: boolean; data: Uint8Array }>();
  const used = new Set(parts.flatMap(([i]) => { const m = scene.meshes[i]; return m?.texture !== undefined && m.uvs?.length ? [m.texture] : []; }));
  if (!used.size) return out;
  const { glbImage } = await import('./glbjob');
  const infos = new Map(((scene.meta?.textures ?? []) as SkpTextureInfo[]).map((t) => [t.id, t] as const));
  for (const t of scene.textures ?? []) {
    if (!used.has(t.id) || !t.data) continue;
    const img = await glbImage({ ...t }, infos.get(t.id)).catch((e: unknown) => { if (isOutOfMemory(e)) throw e; return null; });
    if (img) out.set(t.id, { path: `textures/${out.size + 1}.${img.mime === 'image/png' ? 'png' : 'jpg'}`, alpha: img.alpha, data: img.data });
  }
  return out;
}
export async function backFile(first: { scene: Scene3d; parts: SceneParts; list: PlateList }, made: { scene: Scene3d; parts: SceneParts; list: PlateList }, ask: BackAsk, title: string): Promise<MeshResult> {
  const pics = ask.zip === undefined ? undefined : await picturesOf(made.scene, made.parts);
  const [was, now] = [takeScene(first.scene, first.parts), takeScene(made.scene, made.parts, pics)];
  const t = now.tree;
  const [old, all] = [first, made].map(({ scene, list }) => apartsOf({ scene, tree: readTree(scene) }, list)) as [Apart[], Apart[]];
  // ── 달라진 노드 ──
  const moved = new Set<number>();
  for (const n of new Set([...was.lumps.keys(), ...now.lumps.keys()])) if (!sameLump(was.lumps.get(n), now.lumps.get(n))) moved.add(n);
  const units = ask.units.map(({ no, own, right, front }) => { const nodes = new Set(own.flatMap((i) => (old[i] ? nodesOf(was.tree, old[i]) : []))); const boards = own.flatMap((i) => (old[i] && old[i].row >= 0 ? nodesOf(was.tree, old[i]) : [])); return { no, nodes, boards: boards.length ? boards : [...nodes], right, front, on: [...nodes].some((n) => moved.has(n)) }; });
  let only: Set<number> | undefined;
  if (ask.only) { only = new Set([...moved].filter((n) => now.lumps.has(n))); for (const u of units) if (u.on) for (const n of u.nodes) if (now.lumps.has(n)) only.add(n); }
  const report: BackReport = {
    nodes: 0, components: 0, defs: 0, shared: 0, forked: 0, polys: 0, raw: 0, split: 0, lines: 0, paints: 0, renamed: 0, faces: 0, warped: 0, images: 0,
    lost: lostOf(first.scene, made.scene, now, made.parts, only, !t && now.flat), parts: partsOf(t, { list: first.list, aparts: old }, { list: made.list, aparts: all }, moved), units: [], wrong: [],
  };
  for (const u of units) {
    if (!u.on) continue;
    const [a, b] = [boxOf(was, u.boards, u.right, u.front), boxOf(now, u.boards, u.right, u.front)];
    if (!(a[0]![0] < Infinity && b[0]![0] < Infinity)) continue;
    const size = (x: [number, number][]): Sizes => [x[0]![1] - x[0]![0], x[1]![1] - x[1]![0], x[2]![1] - x[2]![0]];
    report.units.push({ no: u.no, was: size(a), now: size(b), by: [b[0]![0] - a[0]![0], 0 - b[1]![1] + a[1]![1], b[2]![0] - a[2]![0]] });
  }
  const none: MeshResult = { data: new ArrayBuffer(0), triangles: 0, meshes: 0, back: report };
  if (!(only ? only.size : now.lumps.size)) return none;
  const d = sceneToDae(now, was, { only, loose: ask.loose, plain: ask.plain, when: ask.when, title, pics });
  for (const k of ['nodes', 'components', 'defs', 'shared', 'forked', 'polys', 'raw', 'split', 'lines', 'renamed', 'warped'] as const) report[k] = d[k];
  report.paints = d.paints.length;
  report.wrong = proveDae(d, now, only, pics).slice(0, 20);
  if (report.wrong.length) return none;
  let triangles = 0;
  for (const [n, l] of now.lumps) if (!only || only.has(n)) { triangles += l.face.length; report.faces += new Set(l.face).size; }
  const text = new TextEncoder().encode(d.text).slice();
  // 적은 면이 쓴 그림만 담는다
  const shots = [...new Set(d.paints.flatMap((p) => (p.pic === undefined ? [] : [p.pic])))].map((id) => pics!.get(id)!);
  report.images = shots.length;
  if (!shots.length) return { ...none, data: text.buffer, triangles, meshes: d.defs };
  const { buildZip } = await import('./zip');
  const zip = await buildZip([{ name: ask.zip!, data: text }, ...shots.map(({ path, data }) => ({ name: path, data }))]);
  return { ...none, data: await zip.arrayBuffer(), triangles, meshes: d.defs };
}
/** 시험과 자가 쓴다 */
export type { Lump };
export { spread };
