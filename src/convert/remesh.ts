/**
 * 560차: 장면의 그물 일부를 다시 짜는 도움(순수 셈, DOM 없음). 단면으로 자르기(cut.ts)와 원근 무늬 나누기(bend.ts)가 쓴다.
 *
 * 저장은 장면과 범위(MeshScope.parts)로 하므로 결과도 그 꼴로 돌려준다: 바뀐 그물만 새 배열로 바꾸고, 어느 삼각형이 어느 그룹 것인지(나무 구간)를 맞춰 적는다.
 * 그래서 STL·OBJ·GLB를 적는 코드는 자른 장면인지 모른다.
 */
import type { IndexRange } from 'opencad-viewer3d';
import type { LineSet3d, Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import { readFaceIndex } from '../app/faces';
import type { SceneParts } from '../app/protocol';
import { readTree, runStops, type TreeView } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';

export type V3 = [number, number, number];

/** 좌표 1마다의 어림: 32비트 배열이면 2^-20(열여섯 칸), 584차의 64비트 배열(SkpOptions.fine)이면 2^-49 */
export const stepOf = (P: Float32Array): number => (P.BYTES_PER_ELEMENT > 4 ? 2 ** -49 : 2 ** -20);
/** 584차: 그 배열과 같은 꼴(32비트, 64비트)을 만드는 것 */
export const kindOf = (P: Float32Array): Float32ArrayConstructor => P.constructor as Float32ArrayConstructor;
/** 같은 점으로 볼 거리: 0.0001인치와 좌표의 어림 가운데 큰 것 */
export function snapOf(scene: Scene3d, meshes: Iterable<Mesh3d>): number {
  let noise = 0;
  for (const { positions: P } of meshes) {
    const step = stepOf(P) / 2;
    for (const v of P) noise = Math.max(noise, Math.abs(v) * step);
  }
  return Math.max((1e-4 * 25.4) / mmPerSceneUnit(scene.units), noise);
}

/** 한 그룹(나무 노드, -1 = 모형에 바로 놓인 형상·모름)의 삼각형 — 꼭짓점 번호 셋씩 */
export interface Slice {
  node: number;
  tri: ArrayLike<number>;
}

/** 다시 짜는 그물 하나: 있던 꼭짓점은 그대로 두고 새 꼭짓점을 뒤에 더한다 */
export class Sheet {
  changed = false;
  readonly base: number;
  readonly origin: V3;
  private readonly pos: number[] = [];
  private readonly nrm: number[] = [];
  private readonly uv: number[] = [];
  private readonly buv: number[] = [];

  constructor(
    readonly mesh: Mesh3d,
    readonly slices: Slice[],
  ) {
    this.base = mesh.positions.length / 3;
    this.origin = mesh.origin ?? [0, 0, 0];
  }

  /** 꼭짓점의 장면 좌표 */
  at(i: number): V3 {
    const [P, k] = i < this.base ? [this.mesh.positions, 3 * i] : [this.pos, 3 * (i - this.base)];
    return [P[k]! + this.origin[0], P[k + 1]! + this.origin[1], P[k + 2]! + this.origin[2]];
  }

  /** 장면 좌표의 새 꼭짓점(배열에 적힐 값으로 맞춰 둔다 — 이어지는 그물이 같은 점을 같은 값으로 갖게) */
  put(p: V3): number {
    const as = this.mesh.positions.BYTES_PER_ELEMENT > 4 ? Number : Math.fround;
    for (let c = 0; c < 3; c++) this.pos.push(as(p[c]! - this.origin[c]!));
    return this.base + this.pos.length / 3 - 1;
  }

  /** 무늬 좌표(앞·뒤)의 칸 값 */
  tex(i: number, back: boolean, c: number): number {
    const src = (back ? this.mesh.backUvs : this.mesh.uvs)!;
    const st = src.length / this.base;
    return i < this.base ? src[st * i + c]! : (back ? this.buv : this.uv)[st * (i - this.base) + c]!;
  }

  /** 두 꼭짓점 사이(t)의 새 꼭짓점: 자리·법선·무늬 좌표를 함께 나눈다(원근 무늬는 나누기 전 세 값이라 곧게 나눠도 맞다). at: 맞닿은 그물의 점과 똑같이 둘 자리 */
  mix(i: number, j: number, t: number, at?: V3): number {
    const a = this.at(i), b = this.at(j);
    const out = this.put(at ?? [0, 1, 2].map((c) => a[c]! + (b[c]! - a[c]!) * t) as V3);
    const { normals: N } = this.mesh;
    if (N) {
      const n = (k: number, c: number): number => (k < this.base ? N[3 * k + c]! : this.nrm[3 * (k - this.base) + c]!);
      const v = [0, 1, 2].map((c) => n(i, c) + (n(j, c) - n(i, c)) * t);
      const l = Math.hypot(...v);
      this.nrm.push(...(l > 0 ? v.map((x) => x / l) : [n(i, 0), n(i, 1), n(i, 2)]));
    }
    for (const back of [false, true]) {
      const src = back ? this.mesh.backUvs : this.mesh.uvs;
      if (!src) continue;
      for (let c = 0; c < src.length / this.base; c++) (back ? this.buv : this.uv).push(this.tex(i, back, c) + (this.tex(j, back, c) - this.tex(i, back, c)) * t);
    }
    return out;
  }

  /** 삼각형이 쓰는 꼭짓점만 남긴 그물 */
  done(): Mesh3d {
    return compact(this.mesh, this.slices, this.base, { pos: this.pos, nrm: this.nrm, uv: this.uv, buv: this.buv });
  }
}

const NONE = { pos: [], nrm: [], uv: [], buv: [] };
/** 그 삼각형들이 쓰는 꼭짓점만 남긴 그물(OBJ는 꼭짓점을 모두 적으므로, 남기면 넣지 않은 것의 꼭짓점까지 들어간다) */
export function compact(m: Mesh3d, slices: readonly Pick<Slice, 'tri'>[], base = m.positions.length / 3, more: Record<'pos' | 'nrm' | 'uv' | 'buv', readonly number[]> = NONE): Mesh3d {
  const map = new Int32Array(base + more.pos.length / 3);
  let n = 0;
  for (const { tri } of slices) for (let k = 0; k < tri.length; k++) map[tri[k]!] = 1;
  for (let i = 0; i < map.length; i++) map[i] = map[i] ? n++ : -1;
  const take = (src: ArrayLike<number>, extra: readonly number[], C = Float32Array): Float32Array => {
    const st = base ? src.length / base : 3;
    const out = new C(st * n);
    for (let i = 0; i < map.length; i++) if (map[i]! >= 0) for (let c = 0; c < st; c++) out[st * map[i]! + c] = i < base ? src[st * i + c]! : extra[st * (i - base) + c]!;
    return out;
  };
  const indices = new Uint32Array(slices.reduce((s, { tri }) => s + tri.length, 0));
  let w = 0;
  for (const { tri } of slices) for (let k = 0; k < tri.length; k++) indices[w++] = map[tri[k]!]!;
  return {
    ...m,
    positions: take(m.positions, more.pos, kindOf(m.positions)),
    indices,
    ...(m.normals ? { normals: take(m.normals, more.nrm) } : {}),
    ...(m.uvs ? { uvs: take(m.uvs, more.uv) } : {}),
    ...(m.backUvs ? { backUvs: take(m.backUvs, more.buv) } : {}),
  };
}

/** 항목 안 구간 하나 */
export interface Piece {
  node: number;
  start: number;
  count: number;
}

/** 구간을 믿을 수 있는 나무(없거나 구간을 버린 큰 나무면 null — 그때는 모두 노드 -1) */
export function runTree(scene: Scene3d): TreeView | null {
  const t = readTree(scene);
  return t && !t.runsDropped ? t : null;
}

const total = (scene: Scene3d, item: number): number => {
  const m = scene.meshes[item];
  return m ? Math.floor((m.indices?.length ?? m.positions.length / 3) / 3) : scene.lines[item - scene.meshes.length]!.positions.length / 6;
};

/** 범위의 항목마다 그 안의 구간을 노드별로 나눈다 */
export function pieces(scene: Scene3d, t: TreeView | null, parts: SceneParts): Map<number, Piece[]> {
  const out = new Map<number, Piece[]>();
  const shown = new Map(parts);
  for (const [item, list] of parts) out.set(item, t ? [] : (list ?? [{ start: 0, count: total(scene, item) }]).map((r) => ({ node: -1, ...r })));
  if (!t) return out;
  const stop = runStops(t, scene);
  const at = new Map<number, number>();
  for (let r = 0; r < t.runItem.length; r++) {
    const item = t.runItem[r]!;
    const own = out.get(item);
    if (!own) continue;
    const [s, e, node] = [t.runStart[r]!, stop[r]!, t.runNode[r]!];
    const list = shown.get(item);
    if (!list) {
      if (e > s) own.push({ node, start: s, count: e - s });
      continue;
    }
    let k = at.get(item) ?? 0;
    while (k < list.length && list[k]!.start + list[k]!.count <= s) k++;
    at.set(item, k);
    for (; k < list.length && list[k]!.start < e; k++) {
      const a = Math.max(s, list[k]!.start), b = Math.min(e, list[k]!.start + list[k]!.count);
      if (b > a) own.push({ node, start: a, count: b - a });
    }
  }
  return out;
}

/** 그물의 구간들 → 다시 짤 그물(배열은 나눠 쓴다) */
export function sheetOf(m: Mesh3d, list: readonly Piece[]): Sheet {
  const I = m.indices ?? Uint32Array.from({ length: m.positions.length / 3 }, (_, i) => i);
  return new Sheet(m, list.map((p) => ({ node: p.node, tri: I.subarray(3 * p.start, 3 * (p.start + p.count)) })));
}

/** 새 항목 하나와 그 구간(노드마다 기본 도형 수) */
export interface Made<T> {
  item: T;
  runs: { node: number; count: number }[];
}

/**
 * 장면을 바꿔 짠다: mesh·line은 바뀐 항목(그 차례의 새 것), more·moreLines는 뒤에 더할 것. 준 장면은 그대로 두고 새 장면과 범위를 돌려준다.
 * 나무는 구간(runItem·runStart·runNode)과 항목 임자만 맞춘다 — 저장이 보는 것은 그것뿐이다
 */
export function rebuild(
  scene: Scene3d,
  parts: SceneParts,
  made: { mesh: ReadonlyMap<number, Made<Mesh3d>>; line?: ReadonlyMap<number, Made<LineSet3d>>; more?: readonly Made<Mesh3d>[]; moreLines?: readonly Made<LineSet3d>[] },
): { scene: Scene3d; parts: SceneParts } {
  const { mesh, line = new Map<number, Made<LineSet3d>>(), more = [], moreLines = [] } = made;
  const nm = scene.meshes.length;
  const shift = more.length;
  const at = (item: number): number => (item < nm ? item : item + shift);
  const changed = new Map<number, Made<unknown>>([...mesh, ...line]);
  const added: [number, Made<unknown>][] = [...more.map((x, i) => [nm + i, x] as [number, Made<unknown>]), ...moreLines.map((x, i) => [nm + shift + scene.lines.length + i, x] as [number, Made<unknown>])];
  const out: Scene3d = {
    ...scene,
    meshes: [...scene.meshes.map((m, i) => mesh.get(i)?.item ?? m), ...more.map((x) => x.item)],
    lines: [...scene.lines.map((l, i) => line.get(nm + i)?.item ?? l), ...moreLines.map((x) => x.item)],
  };
  const full = (x: Made<unknown>, item: Mesh3d | LineSet3d | undefined): boolean => x.runs.some((r) => r.count > 0) || !!(item as Mesh3d | undefined)?.edges?.length;
  const next: SceneParts = parts.flatMap(([item, list]): SceneParts => {
    const x = changed.get(item);
    return !x ? [[at(item), list]] : full(x, out.meshes[item]) ? [[at(item), null]] : [];
  });
  for (const [item, x] of added) if (full(x, undefined)) next.push([item, null]);
  next.sort((a, b) => a[0] - b[0]);
  const t = readTree(scene);
  if (t) {
    const runs: [number[], number[], number[]] = [[], [], []];
    const put = (item: number, start: number, node: number): void => void (runs[0].push(item), runs[1].push(start), runs[2].push(node));
    for (let r = 0; r < t.runItem.length; r++) if (!changed.has(t.runItem[r]!)) put(at(t.runItem[r]!), t.runStart[r]!, t.runNode[r]!);
    if (!t.runsDropped)
      for (const [item, x] of [...[...changed].map(([i, c]) => [at(i), c] as const), ...added]) {
        let start = 0;
        for (const r of x.runs) {
          if (r.count) put(item, start, r.node);
          start += r.count;
        }
      }
    const owner = new Int32Array(out.meshes.length + out.lines.length).fill(-1);
    t.itemOwner.forEach((n, i) => (owner[at(i)] = n));
    const tree = { ...(scene.meta!.tree as object), runItem: Uint32Array.from(runs[0]), runStart: Uint32Array.from(runs[1]), runNode: Int32Array.from(runs[2]), itemOwner: owner };
    out.meta = { ...scene.meta, tree };
  }
  return { scene: out, parts: next };
}

/** 그물에서 떼어 낸 몫. kind: 표시한 번호, first: 면마다의 첫 삼각형 */
export interface Off {
  item: number;
  kind: number;
  cut: Mesh3d;
  runs: Made<Mesh3d>['runs'];
  first: Uint32Array | null;
}
/** 616차(615차의 것을 나눔): 표시한 삼각형을 그물에서 떼어 낸다(표시의 번호마다 그물 하나). 남은 그물과 면의 구간, 일부만 보이던 그물에서 남은 것 가운데 보이던 구간을 준다. 한 면은 통째로 한 번호여야 한다 */
export function splitOff(scene: Scene3d, parts: SceneParts, marks: ReadonlyMap<number, { of: Uint16Array; kinds: number }>, give: (x: Off) => void): { mesh: Map<number, Made<Mesh3d>>; faceRuns: (Uint32Array | null)[]; left: Map<number, IndexRange[]> } {
  const shown = new Map(parts);
  const left = new Map<number, IndexRange[]>();
  const index = readFaceIndex(scene);
  const runs = pieces(scene, runTree(scene), [...marks.keys()].map((item): SceneParts[number] => [item, null]));
  const mesh = new Map<number, Made<Mesh3d>>();
  const faceRuns: (Uint32Array | null)[] = scene.meshes.map((_, i) => index.faceRuns[i] ?? null);
  for (const [item, { of, kinds }] of marks) {
    const m = scene.meshes[item]!;
    const I = m.indices ?? Uint32Array.from({ length: m.positions.length / 3 }, (_, i) => i);
    const old = index.faceRuns[item];
    const starts = old && new Set(old);
    for (let kind = 0; kind <= kinds; kind++) {
      const tri: number[] = [];
      const from: number[] = [];
      const first: number[] = [];
      const own: { node: number; count: number }[] = [];
      for (const { node, start, count } of runs.get(item) ?? []) {
        let n = 0;
        for (let t = start; t < start + count; t++) {
          if (of[t] !== kind) continue;
          // 면의 첫 삼각형: 한 면은 통째로 한 부품의 것이라 갈라지지 않는다
          if (!starts || starts.has(t)) first.push(tri.length / 3);
          tri.push(I[3 * t]!, I[3 * t + 1]!, I[3 * t + 2]!);
          from.push(t);
          n++;
        }
        if (n) own.push({ node, count: n });
      }
      const list = old ? Uint32Array.from(first) : null;
      if (kind) {
        if (tri.length) give({ item, kind, cut: compact(m, [{ tri }]), runs: own, first: list });
        continue;
      }
      mesh.set(item, { item: compact(m, [{ tri }]), runs: own });
      faceRuns[item] = list;
      // 일부만 보이던 그물이면 남은 것 가운데 보이던 것만
      const some = shown.get(item);
      if (!some) continue;
      const on = new Uint8Array(of.length);
      for (const { start, count } of some) on.fill(1, start, start + count);
      const ranges: IndexRange[] = [];
      from.forEach((t, k) => { if (!on[t]) return; const last = ranges[ranges.length - 1]; if (last && last.start + last.count === k) last.count++; else ranges.push({ start: k, count: 1 }); });
      left.set(item, ranges);
    }
  }
  return { mesh, faceRuns, left };
}
/** splitOff의 left를 새 범위에 맞춘다 */
export const shownIn = (parts: SceneParts, left: ReadonlyMap<number, IndexRange[]>): SceneParts => parts.flatMap(([item, list]): SceneParts => { const some = left.get(item); return some === undefined ? [[item, list]] : some.length ? [[item, some]] : []; });

/**
 * 615차: 다시 짠 장면(got)의 구간을 처음 나무의 차례로 늘어놓고, 노드마다의 처음과 끝(runFirst · runEnd)도 맞춘다. 저장은 rebuild의 것으로 되지만, 부품을 다시 찾으려면 노드의 구간이 한데 모여 있어야 한다(app/tree.ts nodeRanges)
 */
export function inOrder(scene: Scene3d, got: Scene3d): Scene3d {
  const t = runTree(scene);
  if (!t) return got;
  const rank = new Map<number, number>();
  t.runNode.forEach((n, r) => { if (!rank.has(n)) rank.set(n, r); });
  // 616차: 새로 더한 노드(fit.ts)는 모든 구간의 뒤다
  const seat = (n: number): number => rank.get(n) ?? t.runNode.length + n;
  const by = (x: number, y: number): number => seat(x) - seat(y);
  const made = got.meta!.tree as { runItem: Uint32Array; runStart: Uint32Array; runNode: Int32Array };
  const order = Array.from(made.runNode.keys()).sort((x, y) => by(made.runNode[x]!, made.runNode[y]!) || made.runItem[x]! - made.runItem[y]! || made.runStart[x]! - made.runStart[y]!);
  const at = order.map((r) => seat(made.runNode[r]!));
  const from = (v: number): number => { let [lo, hi] = [0, at.length]; while (lo < hi) { const m = (lo + hi) >> 1; if (at[m]! < v) lo = m + 1; else hi = m; } return lo; };
  return { ...got, meta: { ...got.meta, tree: { ...made, runItem: Uint32Array.from(order, (r) => made.runItem[r]!), runStart: Uint32Array.from(order, (r) => made.runStart[r]!), runNode: Int32Array.from(order, (r) => made.runNode[r]!), runFirst: Uint32Array.from(t.runFirst, from), runEnd: Uint32Array.from(t.runEnd, from) } } };
}

/** 다시 짠 그물 → rebuild에 줄 항목 */
export const madeOf = (s: Sheet): Made<Mesh3d> => ({ item: s.done(), runs: s.slices.map((x) => ({ node: x.node, count: x.tri.length / 3 })) });
