/**
 * 614차: 치수를 바꾼 가구 한 벌(순수 셈, DOM 없음) — 가구 하나의 폭 · 깊이 · 높이를 새로 정하면 늘 부품과 옮길 구멍을 셈해, 면을 다시 짠 장면을 낸다. 해석 워커가 부르고(platesjob.ts), 그 장면에서 부품을 다시 찾으므로 목록 · 도면 · 재단 · 견적이 모두 같은 길로 나온다.
 * 모형 파일은 고치지 않는다. 좌표는 가구를 앞에서 본 것이다: x는 왼쪽 → 오른쪽, y는 앞 → 뒤, z는 아래 → 위(mm).
 *
 * - 늘릴 자리: 부품의 끝과, 그쪽이 두께인 판을 그 쪽의 줄 위에 모으고 NEAR까지 가까운 것을 한 기둥으로 본다. 기둥은 통째로 움직이고(문 사이 틈 · 레일의 틈 · 물러난 거리가 그대로), 기둥 사이만 늘어난다. 폭이 SLIM보다 좁은 사이는 다른 데가 있으면 늘리지 않는다
 * - 나누는 법: 고르게, 지금 폭에 비례해, 하나만, 사람이 적은 대로. 고르게와 비례에서는 같은 부품이 같은 만큼 늘게 맞춘다(문 둘과 서랍 셋의 경계가 달라도)
 * - 부품: 두께와 각재의 단면, 판이 아닌 것과 철물은 늘리지 않는다. 비스듬히 놓인 판이 늘릴 자리에 걸치면 짓지 않고 말한다
 * - 구멍과 홈: 고리로 이어진 꼭짓점의 덩이마다 하나로 움직인다. 닿은 판이 있으면 그 판을(다보 · 홈에 끼운 선반), 다른 부품의 같은 높이의 구멍이나 철물이 있으면 그것과 함께, 아니면 가운데 있던 것은 가운데를, 나머지는 가까운 끝에서의 거리를 지킨다. 같은 간격으로 늘어선 줄은 간격을 지킨다. 사람이 고칠 수 있다
 *   두 끝이 저마다 판의 두 끝에 가까운 긴 홈은 두 끝에서의 거리를 지키고 늘어난다. 판의 윤곽에 이어진 것(열린 홈 · 따낸 자리 · 둥근 모퉁이)도 같다
 * - 615차: 다보에 얹은 선반은 사람이 고르면 가까운 구멍에 맞춘다(snap). 받친 다보(철물)는 고르지 않아도 선반과 함께 간다. 긴 쪽이 바뀐 판은 flips로 낸다: 앉힐 때 처음의 결을 지킨다
 * - 지킬 수 없으면 짓지 않는다(stops): 구멍이 판 밖으로 나가거나 겹침, 사이가 없어짐, 철물이 판보다 넓음, 휜 데가 늘릴 자리에 걸침
 * - 619차: 고른 판의 두께를 바꾼다(thick.ts). 두께를 먼저 바꾸고 그다음 치수를 늘린다
 * - 631차: 나머지 가구를 그대로 둔 온 장면도 짓는다(SizeAsk.rest). 전에는 지은 장면에 그 가구만 있어, 가구가 여럿인 파일의 부품표와 재단, 견적에서 나머지가 말없이 빠졌다. 나머지는 옮기지 않고, 새로 겹치거나 벌어진 것을 말한다(near)
 * - 한 쪽씩 차례로 한다. 일의 양: 꼭짓점의 수와, 부품마다 구멍의 수의 제곱, 둘레에 있는 다른 부품마다 가구의 부품 수
 */
import type { LineSet3d, Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import { type Apart, apartsOf } from '../app/apartmesh';
import { readFaceIndex } from '../app/faces';
import type { SceneParts, SizeAsk, SizeAxis, SizeGroup, SizeReport, SizeRule, SizeStop } from '../app/protocol';
import { readTree } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';
import type { SkpMaterialStat } from '../scene';
import { eachRun } from './clash';
import type { P2 } from './dxf';
import { fillLoops } from './fill';
import { cross, dot, frameOf, rings, unit, Weld } from './outline';
import type { PlateSheet } from './plates';
import { inOrder, kindOf, type Made, pieces, rebuild, runTree, shownIn, splitOff, type V3 } from './remesh';
import { BESIDE } from '../app/sizestore';
import { thicken, thinOf } from './thick';
import { type Frame, runsAt, type Seen, seenIn } from './unmake';

/** 한 기둥으로 볼 틈과, 다른 데가 있으면 늘리지 않을 좁은 사이(mm). 화면에 적는다 */
export const [NEAR, SLIM] = [60, 150];
/** 윤곽에서 한 가지로 볼 꼭짓점 사이(따낸 홈의 두 벽, 둥근 모퉁이의 토막), 줄로 볼 가장 넓은 간격, 닿은 것으로 볼 틈, 같은 높이로 볼 차이와 그때의 거리 */
const [DENSE, PITCH, TOUCH, LEVEL, REACH] = [40, 100, 1, 1, 120];
/** 다보의 가운데에서 그 위에 얹은 선반의 밑까지로 볼 가장 먼 거리 */
const PERCH = 12;
/** 가운데를 함께 볼 만큼 비슷한 길이의 몫 */
const ALIKE = 0.8;
/** 손잡이로 볼 두 구멍의 가장 먼 간격과, 틀처럼 남은 둘레로 볼 가장 넓은 폭 */
const [GRIP, FRAME] = [321, 100];
const EPS = 0.01;
type Axis = 0 | 1 | 2;
export type Box = [V3, V3];

interface Face {
  item: number;
  node: number;
  tri: number[];
  loops: number[][];
  /** 고리를 잇지 못해 삼각형 그대로 두는 면 */
  raw: boolean;
  n: V3;
}
interface Line {
  item: number;
  node: number;
  a: number;
  b: number;
  /** 놓인 곡선의 번호: 홀수가 원 · 호, 곡선이 아니면 0이거나 −1 */
  curve: number;
}
export interface Body {
  /** apartsOf의 차례와, 찾은 목록의 줄(판이나 각재가 아니면 −1) */
  i: number;
  row: number;
  /** 철물의 몇째인가(부품이면 −1) */
  iron: number;
  /** 통째로 부품인 나무 노드(노드의 일부면 −1) */
  node: number;
  /** 그 쪽으로는 늘리지 않는 것: 두께 · 각재의 단면 · 판이 아닌 것 */
  still: [boolean, boolean, boolean];
  /** 비스듬해서 그 쪽으로 늘릴 수 없는 것 */
  skew: [boolean, boolean, boolean];
  /** 곧은 변이 없는 둥근 판: 방향을 말할 수 없다 */
  round: boolean;
  pts: V3[];
  faces: Face[];
  lines: Line[];
  /** 다보를 더하거나 뺐다 */
  filled?: true;
}
export const boxOf = (l: Iterable<V3>): Box => {
  const b: Box = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const p of l) for (let c = 0; c < 3; c++) { b[0][c] = Math.min(b[0][c]!, p[c]!); b[1][c] = Math.max(b[1][c]!, p[c]!); }
  return b;
};
export const hull = (l: readonly Box[]): Box => boxOf(l.flat());
export const meet = (p: Box, q: Box, gap: number): boolean => [0, 1, 2].every((c) => p[0][c]! <= q[1][c]! + gap && q[0][c]! <= p[1][c]! + gap);
export class Sets {
  private readonly up: number[];
  constructor(n: number) { this.up = Array.from({ length: n }, (_, i) => i); }
  find(i: number): number { const { up } = this; while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; }
  join(a: number, b: number): void { const [x, y] = [this.find(a), this.find(b)]; if (x !== y) this.up[Math.max(x, y)] = Math.min(x, y); }
}

// ───────────────────────── 읽기 ─────────────────────────

/** 가구의 좌표: 장면 ↔ 앞에서 본 mm */
export interface Sight {
  o: V3;
  ax: [V3, V3, V3];
  mm: number;
}
export const into = ({ o, ax, mm }: Sight, p: V3): V3 => { const d: V3 = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; return ax.map((a) => dot(a, d) * mm) as V3; };
export const outof = ({ o, ax, mm }: Sight, p: V3): V3 => [0, 1, 2].map((c) => o[c]! + (p[0] * ax[0][c]! + p[1] * ax[1][c]! + p[2] * ax[2][c]!) / mm) as V3;

export function readBodies(scene: Scene3d, sheet: PlateSheet, ask: Pick<SizeAsk, 'own' | 'irons' | 'right' | 'front'>): { bodies: Body[]; sight: Sight; all: readonly Apart[]; /** 선분의 항목마다 이 가구의 것 */ taken: Map<number, Set<number>> } {
  const all = apartsOf({ scene, tree: readTree(scene) }, sheet.list);
  const iron = new Map(ask.irons.flatMap((l, k) => l.map((i) => [i, k] as const)));
  const index = readFaceIndex(scene);
  const [rx, ry] = ask.right, [fx, fy] = ask.front;
  const ax: Sight['ax'] = [unit([rx, ry, 0]), unit([-fx, -fy, 0]), [0, 0, 1]];
  const mm = mmPerSceneUnit(scene.units);
  const want = [...new Set([...ask.own, ...ask.irons.flat()])].filter((i) => all[i]).sort((a, b) => a - b);
  const at = (item: number, k: number): V3 => { const { positions: P, indices: I, origin: o } = scene.meshes[item]!; const v = 3 * (I ? I[k]! : k); return [P[v]! + (o?.[0] ?? 0), P[v + 1]! + (o?.[1] ?? 0), P[v + 2]! + (o?.[2] ?? 0)]; };
  const first = all[want[0]!]!.from[0]!;
  const sight: Sight = { o: at(first.item, 3 * first.tris[0]!), ax, mm };
  const welds: Weld[] = [];
  const bodies = want.map((i): Body => {
    const { row, nth, node, from } = all[i]!;
    const weld = new Weld(EPS);
    welds.push(weld);
    const faces: Face[] = [];
    for (const { item, tris } of from) {
      const runs = index.faceRuns[item];
      let [k, last] = [0, -1];
      for (const t of tris) {
        if (runs) while (k + 1 < runs.length && runs[k + 1]! <= t) k++;
        const key = runs ? k : t;
        if (key !== last) faces.push({ item, node, tri: [], loops: [], raw: false, n: [0, 0, 0] });
        last = key;
        const f = faces[faces.length - 1]!;
        const ids = [0, 1, 2].map((c) => weld.id(into(sight, at(item, 3 * t + c))));
        for (const x of ids) f.tri.push(x);
        const [p, q, r] = ids.map((x) => weld.p[x]!) as [V3, V3, V3];
        const x = cross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]);
        for (let c = 0; c < 3; c++) f.n[c]! += x[c]!;
      }
    }
    const [still, skew]: [Body['still'], Body['skew']] = [[true, true, true], [false, false, false]];
    const plate = row >= 0 && !iron.has(i) ? sheet.pieces[row]?.[nth] : undefined;
    if (plate) {
      const [u, v, n] = [plate.pose.u, plate.pose.v, plate.pose.n].map((d) => ax.map((a) => Math.abs(dot(a, d))));
      for (const c of [0, 1, 2] as const) {
        const along = (d: number[]): boolean => d[c]! > 0.99999;
        const free = (d: number[]): boolean => d[c]! < 0.002;
        still[c] = plate.bar ? free(u!) : along(n!);
        skew[c] = !still[c] && !(plate.bar ? along(u!) : along(u!) || along(v!));
      }
    }
    const edges = plate ? plate.rings.find((r) => r.layer === 'OUTLINE')!.parts : [];
    const round = !!plate && !edges.some(({ a, b, round: k }) => !k && Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.3 * plate.size[0]);
    return { i, row: plate ? row : -1, iron: iron.get(i) ?? -1, node, still, skew, round, pts: weld.p, faces: faces.filter((f) => Math.hypot(...f.n) > 0).map((f) => ({ ...f, n: unit(f.n) })), lines: [] };
  });
  // 모서리: 노드의 선분을 그 꼭짓점을 가진 부품에
  const nm = scene.meshes.length;
  const byNode = new Map<number, number[]>();
  bodies.forEach((b, k) => { const n = b.faces[0]?.node ?? all[b.i]!.node; for (const f of new Set([n, ...b.faces.map((x) => x.node)])) byNode.set(f, [...(byNode.get(f) ?? []), k]); });
  const own = scene.lines.map((_, i): SceneParts[number] => [nm + i, null]);
  // 노드의 일부인 부품은 노드를 모른다: 삼각형의 노드로
  const t = runTree(scene);
  const shown = new Map(want.flatMap((i) => all[i]!.from.map(({ item }) => [item, null] as const)));
  const nodeOf = new Map<number, { start: number; count: number; node: number }[]>();
  for (const [item, l] of pieces(scene, t, [...shown])) nodeOf.set(item, l);
  bodies.forEach((b, k) => {
    if (all[b.i]!.node >= 0) return;
    const a = all[b.i]!;
    let f = 0;
    for (const { item, tris } of a.from) {
      const l = nodeOf.get(item) ?? [];
      for (const x of b.faces) void x;
      const node = l.find((x) => tris[0]! >= x.start && tris[0]! < x.start + x.count)?.node ?? -1;
      while (f < b.faces.length && b.faces[f]!.item === item) b.faces[f++]!.node = node;
      if (!(byNode.get(node) ?? []).includes(k)) byNode.set(node, [...(byNode.get(node) ?? []), k]);
    }
  });
  const taken = new Map<number, Set<number>>();
  for (const [item, list] of pieces(scene, t, own)) {
    const { positions: P, origin: o } = scene.lines[item - nm]!;
    const curves = index.segmentCurves[item - nm];
    const pt = (k: number): V3 => into(sight, [P[k]! + (o?.[0] ?? 0), P[k + 1]! + (o?.[1] ?? 0), P[k + 2]! + (o?.[2] ?? 0)]);
    for (const { node, start, count } of list) {
      const mine = byNode.get(node);
      if (!mine) continue;
      for (let s = start; s < start + count; s++) {
        const [p, q] = [pt(6 * s), pt(6 * s + 3)];
        for (const k of mine) {
          const [a, b] = [welds[k]!.id(p, false), welds[k]!.id(q, false)];
          if (a >= 0 && b >= 0 && a !== b) { bodies[k]!.lines.push({ item: item - nm, node, a, b, curve: curves?.[s] ?? 0 }); const had = taken.get(item - nm); if (had) had.add(s); else taken.set(item - nm, new Set([s])); break; }
        }
      }
    }
  }
  return { bodies, sight, all, taken };
}
/** 면마다의 고리. 늘리는 부품만 */
export function loopsOf(b: Body): void {
  for (const f of b.faces) {
    if (f.loops.length || f.raw) continue;
    const { flat } = frameOf(f.n, b.pts[f.tri[0]!]!);
    const q = new Map<number, P2>();
    for (const i of f.tri) if (!q.has(i)) q.set(i, flat(b.pts[i]!));
    const got = rings(f.tri, (i) => q.get(i)!, 2 * EPS);
    if (got?.length) f.loops = got;
    else f.raw = true;
  }
}

// ───────────────────────── 늘릴 자리 ─────────────────────────

interface Column {
  lo: number;
  hi: number;
}
/** 줄 위의 끝과 두께들 → 기둥들 */
function columnsOf(list: readonly Column[]): Column[] {
  const out: Column[] = [];
  for (const x of [...list].sort((a, b) => a.lo - b.lo)) {
    const last = out[out.length - 1];
    if (last && x.lo <= last.hi + NEAR + EPS) last.hi = Math.max(last.hi, x.hi);
    else out.push({ ...x });
  }
  return out;
}
/** 사이마다 늘어날 몫(더하면 1). same: 같은 만큼 늘어야 할 부품들(저마다 사이의 처음과 끝) */
function weightsOf(wide: readonly number[], how: 'even' | 'ratio', same: readonly (readonly (readonly [number, number])[])[]): number[] {
  const open = wide.some((w) => w >= SLIM) ? wide.map((w) => w >= SLIM) : wide.map(() => true);
  const base = wide.map((w, k) => (open[k] ? (how === 'even' ? 1 : w) : 0));
  const sum = base.reduce((a, b) => a + b, 0);
  const p = base.map((w) => w / sum);
  // 가장 가까운 답: 조건의 줄들을 서로 직각으로 만들어 하나씩 맞춘다. 다른 조건과 어긋나는 것은 버린다
  const rows: { a: number[]; b: number }[] = [];
  const need = (a: number[], b: number): void => {
    for (const r of rows) { const k = a.reduce((s, v, i) => s + v * r.a[i]!, 0); a = a.map((v, i) => v - k * r.a[i]!); b -= k * r.b; }
    const l = Math.hypot(...a);
    if (l > 1e-9) rows.push({ a: a.map((v) => v / l), b: b / l });
  };
  wide.forEach((_, k) => { if (!open[k]) need(wide.map((_, i) => (i === k ? 1 : 0)), 0); });
  need(wide.map(() => 1), 1);
  const span = ([from, to]: readonly [number, number]): number[] => wide.map((_, i) => (i >= from && i < to ? 1 : 0));
  for (const l of same) for (const x of l.slice(1)) { const [u, v] = [span(l[0]!), span(x)]; need(u.map((q, i) => q - v[i]!), 0); }
  const w = rows.reduce((s, r) => { const k = r.b - s.reduce((n, v, i) => n + v * r.a[i]!, 0); return s.map((v, i) => v + k * r.a[i]!); }, p);
  return w.some((v) => v < -1e-9) ? p : w.map((v) => (Math.abs(v) < 1e-12 ? 0 : v));
}

// ───────────────────────── 구멍과 홈 ─────────────────────────

export interface Feature {
  body: number;
  ids: number[];
  box: Box;
  /** 윤곽에 이어진 것 */
  main: boolean;
  /** 판의 끝에 닿은 것: 0 처음 끝, 1 맞은 끝 */
  end: 0 | 1 | -1;
  /** 고리로 이어진 덩이(부품 안에서) */
  comp: number;
  /** 입구가 난 면이 보는 쪽들 */
  mouth: string;
}
const mid = (b: Box, a: Axis): number => (b[0][a] + b[1][a]) / 2;
/** 축 k로 뚫은 둥근 구멍: 가운데와 가장 큰 반지름. 둥글지 않으면 null */
interface Disc {
  k: Axis;
  c: V3;
  r: number;
}
function discOf(f: Feature, pts: readonly V3[]): Disc | null {
  if (f.main || f.ids.length < 12) return null;
  const c = ([0, 1, 2] as const).map((x) => mid(f.box, x)) as V3;
  for (const k of [0, 1, 2] as const) {
    const [u, v] = ([0, 1, 2] as const).filter((x) => x !== k) as [Axis, Axis];
    const r = f.ids.reduce((m, i) => Math.max(m, Math.hypot(pts[i]![u] - c[u], pts[i]![v] - c[v])), 0);
    // 점이 모두 가운데가 같은 원 위에 있다(층이 진 구멍이면 원마다 여섯 넘게)
    const rings = new Map<number, number>();
    for (const i of f.ids) { const d = Math.round(20 * Math.hypot(pts[i]![u] - c[u], pts[i]![v] - c[v])); rings.set(d, (rings.get(d) ?? 0) + 1); }
    if (rings.size < 4 && [...rings.values()].every((n) => n >= 6)) return { k, c, r };
  }
  return null;
}

/** 부품 하나의 구멍과 홈. a: 늘리는 쪽 */
export function featuresOf(b: Body, body: number, a: Axis, [lo, hi]: readonly [number, number]): Feature[] {
  const { pts } = b;
  const sets = new Sets(pts.length);
  const used = new Uint8Array(pts.length);
  for (const f of b.faces) for (const l of f.raw ? [f.tri] : f.loops) for (const i of l) { used[i] = 1; sets.join(l[0]!, i); }
  const comps = new Map<number, number[]>();
  pts.forEach((_, i) => { if (!used[i]) return; const k = sets.find(i); const l = comps.get(k); if (l) l.push(i); else comps.set(k, [i]); });
  const list = [...comps.values()].map((ids) => ({ ids, box: boxOf(ids.map((i) => pts[i]!)) }));
  const size = (x: Box): number => (x[1][0] - x[0][0]) + (x[1][1] - x[0][1]) + (x[1][2] - x[0][2]);
  const main = list.reduce((m, x) => (size(x.box) > size(m.box) ? x : m));
  const out: Feature[] = [];
  /** 덩이마다 입구: 다른 덩이의 고리와 함께 든 면 */
  const mouths = new Map<number, Set<string>>();
  for (const f of b.faces) if (!f.raw) { const own = new Set(f.loops.map((l) => sets.find(l[0]!))); if (own.size > 1) for (const k of own) mouths.set(k, (mouths.get(k) ?? new Set()).add(f.n.map((v) => (Math.round(20 * v) / 20 + 0).toFixed(2)).join())); }
  const put = (ids: number[], on: boolean): void => {
    const box = boxOf(ids.map((i) => pts[i]!));
    out.push({ body, ids, box, main: on, comp: sets.find(ids[0]!), mouth: [...(mouths.get(sets.find(ids[0]!)) ?? [])].join(' '), end: box[0][a] <= lo + EPS ? 0 : box[1][a] >= hi - EPS ? 1 : -1 });
  };
  /** 가까이 이어진 좌표끼리 */
  const runs = (ids: readonly number[], gap: number): number[][] => {
    const l = [...ids].sort((x, y) => pts[x]![a] - pts[y]![a]);
    const got: number[][] = [];
    l.forEach((i, k) => { if (k && pts[i]![a] - pts[l[k - 1]!]![a] <= gap) got[got.length - 1]!.push(i); else got.push([i]); });
    return got;
  };
  list.forEach((x) => {
    if (x === main) return void runs(x.ids, DENSE).forEach((l) => put(l, true));
    const [p, q] = [x.box[0][a], x.box[1][a]];
    const parts = runs(x.ids, 0.5 * (q - p));
    // 두 끝이 저마다 판의 두 끝에 가까운 긴 홈. 넓게 따낸 자리는 둘레가 좁은 틀처럼 남을 때만(유리를 끼울 문): 상판의 개수대 자리는 늘리지 않는다
    const across = [0, 1, 2].reduce((m, c) => (c === a ? m : Math.max(m, x.box[1][c]! - x.box[0][c]!)), 0);
    const thin = across <= DENSE || Math.max(p - lo, hi - q) <= FRAME;
    const long = thin && parts.length === 2 && ((p <= lo + EPS && q >= hi - EPS) || (p - lo < hi - p && hi - q < q - lo && q - p > Math.max(p - lo, hi - q)));
    if (long) parts.forEach((l) => put(l, false));
    else put(x.ids, false);
  });
  return out;
}

// ───────────────────────── 한 쪽 ─────────────────────────

export interface Turned {
  stops: SizeStop[];
  report: SizeReport['axes'][number];
  parts: SizeReport['parts'];
  groups: SizeGroup[];
  short: SizeReport['short'];
  off: SizeReport['off'];
  parted: SizeReport['parted'];
  opened: SizeReport['opened'];
  perched: SizeReport['perched'];
}
/** nudge: 다보 구멍에 맞추느라 더 옮길 선반(bodies의 차례)과 그만큼 */
export function turn(bodies: Body[], ask: Pick<SizeAsk, 'to' | 'split' | 'parts' | 'groups' | 'kits' | 'snap'>, a: Axis, sight: Sight, world: readonly V3[][], nudge: ReadonlyMap<number, number> = new Map()): Turned {
  const boxes = bodies.map((b) => boxOf(b.pts));
  const parts = [...bodies.keys()].filter((k) => bodies[k]!.iron < 0);
  const all = hull(parts.map((k) => boxes[k]!));
  const [from, to] = [all[1][a] - all[0][a], ask.to[a] ?? NaN];
  const stops: SizeStop[] = [];
  const act = ({ row }: Body): SizeRule | undefined => (row >= 0 ? ask.parts[`${a} ${row}`] : undefined);
  const wide = (k: number): number => boxes[k]![1][a] - boxes[k]![0][a];
  // 늘릴 수 있는 것은 두 끝을, 그쪽이 두께인 것은 통째로. 큰 덩어리와 늘리지 않기로 한 것은 기둥이 되지 않는다
  const grows = (k: number): boolean => { const b = bodies[k]!; return b.row >= 0 && !b.still[a] && !b.skew[a]; };
  const own = parts.flatMap((k): Column[] => { const [lo, hi] = [boxes[k]![0][a], boxes[k]![1][a]]; return grows(k) ? (act(bodies[k]!) ? [] : [{ lo, hi: lo }, { lo: hi, hi }]) : wide(k) <= SLIM ? [{ lo, hi }] : []; });
  const columns = columnsOf(own.length ? own : [{ lo: all[0][a], hi: all[0][a] }, { lo: all[1][a], hi: all[1][a] }]);
  const gaps = columns.slice(1).map((c, k) => [columns[k]!.hi, c.lo] as const);
  const columnAt = (v: number): number => { let best = 0; columns.forEach((c, k) => { const d = (x: Column): number => Math.max(x.lo - v, v - x.hi, 0); if (d(c) < d(columns[best]!) - 1e-9) best = k; }); return best; };
  // ── 사이마다 늘어날 몫 ──
  const split = ask.split[a];
  let grow = gaps.map(() => 0);
  const by = split.how === 'own' ? split.grow.reduce((n, v) => n + v, 0) : to - from;
  if (!gaps.length) stops.push({ why: 'room', axis: a });
  else if (split.how === 'own') grow = gaps.map((_, k) => split.grow[k] ?? 0);
  else if (split.how === 'one') grow[Math.min(split.k, gaps.length - 1)] = by;
  else {
    const same = new Map<string, [number, number][]>();
    for (const k of parts) if (grows(k) && !act(bodies[k]!)) {
      const key = `${bodies[k]!.row} ${wide(k).toFixed(1)}`;
      same.set(key, [...(same.get(key) ?? []), [columnAt(boxes[k]![0][a]), columnAt(boxes[k]![1][a])]]);
    }
    grow = weightsOf(gaps.map(([p, q]) => q - p), split.how, [...same.values()].filter((l) => l.length > 1)).map((w) => w * by);
  }
  gaps.forEach(([p, q], k) => { if (q - p + grow[k]! < 1) stops.push({ why: 'span', axis: a, k, by: q - p + grow[k]! }); });
  const step = [0];
  grow.forEach((g) => step.push(step[step.length - 1]! + g));
  // ── 부품의 두 끝 ──
  const ends = bodies.map((b, k): [number, number] => {
    // 철물로 세지 않은 다보도 받친 선반과 함께
    const by = nudge.get(k) ?? (b.row < 0 && b.iron < 0 ? [...nudge].find(([j]) => rests(j, boxes[k]!))?.[1] : undefined);
    if (by) { const s = step[columnAt(boxes[k]![0][a])]! + by; return [s, s]; }
    const [lo, hi] = [boxes[k]![0][a], boxes[k]![1][a]];
    const [s0, s1] = [step[columnAt(lo)]!, step[columnAt(hi)]!];
    const rule = act(b);
    if (grows(k)) return rule === 'hi' ? [s1, s1] : rule === 'mid' ? [(s0 + s1) / 2, (s0 + s1) / 2] : rule ? [s0, s0] : [s0, s1];
    // 늘리지 않는 큰 덩어리: 가까운 기둥을 따라간다
    if (wide(k) <= SLIM) return [s0, s0];
    const d = (v: number): number => { const c = columns[columnAt(v)]!; return Math.max(c.lo - v, v - c.hi, 0); };
    if (Math.abs(s0 - s1) > EPS && b.iron < 0) {
      if (b.skew[a]) stops.push({ why: b.round ? 'dense' : 'skew', axis: a, i: b.i });
      else if (d(lo) < NEAR && d(hi) < NEAR) return [(s0 + s1) / 2, (s0 + s1) / 2];
    }
    return d(hi) < d(lo) - EPS ? [s1, s1] : [s0, s0];
  });
  const off: SizeReport['off'] = [];
  bodies.forEach((b, k) => { if (b.iron < 0 && b.row < 0 && wide(k) > SLIM && Math.abs(step[columnAt(boxes[k]![0][a])]! - step[columnAt(boxes[k]![1][a])]!) > EPS) off.push({ i: b.i, axis: a }); });
  // ── 구멍과 홈 ──
  // 두 끝이 그대로여도 그 사이의 선반이 옮겨 가면 구멍은 따라간다
  const live = parts.filter((k) => { if (!grows(k) || act(bodies[k]!)) return false; const [p, q] = boxes[k]!.map((x) => columnAt(x[a])) as [number, number]; return step.slice(p, q + 1).some((v) => Math.abs(v - step[p]!) > EPS); });
  const alive = new Set(live);
  live.forEach((k) => loopsOf(bodies[k]!));
  const features = live.flatMap((k) => featuresOf(bodies[k]!, k, a, [boxes[k]![0][a], boxes[k]![1][a]]));
  const ofBody = new Map<number, number[]>();
  features.forEach((f, i) => ofBody.set(f.body, [...(ofBody.get(f.body) ?? []), i]));
  /** 철물 하나하나도 함께 움직일 것이다 */
  const irons = [...new Set(bodies.flatMap((b) => (b.iron < 0 ? [] : [b.iron])))].map((k) => { const own = bodies.flatMap((b, i) => (b.iron === k ? [i] : [])); return { own, box: hull(own.map((i) => boxes[i]!)) }; });
  const sets = new Sets(features.length + irons.length);
  const rows = new Map<number, { pitch: number; list: number[] }>();
  /** 두 끝보다 서로 가까운 같은 구멍 둘씩, 부품마다 한 줄에 놓인 같은 구멍들, 맞닿은 다른 부품의 구멍이나 판에 맞춘 것 */
  const twos: [number, number][] = [];
  const straight: number[][] = [];
  const mated = new Set<number>();
  /** 늘어선 줄과 틀의 것: 곁의 구멍과 묶지 않는다 */
  const lined = new Set<number>();
  const cut = (f: Feature): [number, number] => [boxes[f.body]![0][a], boxes[f.body]![1][a]];
  const margins = (f: Pick<Feature, 'box' | 'body'>): [number, number] => { const [lo, hi] = [boxes[f.body]![0][a], boxes[f.body]![1][a]]; return [f.box[0][a] - lo, hi - f.box[1][a]]; };
  const others = ([0, 1, 2] as const).filter((c) => c !== a);
  /** 사람이 기억한 틀(613차)의 묶음 */
  const kits = ask.kits.map(({ run }, k) => ({ run, hits: features.flatMap((f, i) => (!f.main && world[k]!.some((p) => [0, 1, 2].every((c) => p[c]! > f.box[0][c]! - 0.5 && p[c]! < f.box[1][c]! + 0.5)) ? [i] : [])) }));
  for (const [, own] of ofBody) {
    const holes = own.filter((i) => !features[i]!.main && features[i]!.end < 0);
    // 한 줄에 놓인 같은 것끼리. 세 쪽 모두 보고, 늘리는 쪽의 줄만 간격을 지킨다
    for (const c of [0, 1, 2] as const) {
      const across = ([0, 1, 2] as const).filter((x) => x !== c);
      const lines = new Map<string, number[]>();
      for (const i of holes) {
        const { box, mouth } = features[i]!;
        const key = [mouth, ...[0, 1, 2].map((x) => (box[1][x]! - box[0][x]!).toFixed(1)), ...across.map((x) => mid(box, x).toFixed(1))].join();
        lines.set(key, [...(lines.get(key) ?? []), i]);
      }
      for (const l of lines.values()) {
        // 한 홈의 두 끝은 줄이 아니다
        if (l.length === 2 && features[l[0]!]!.comp === features[l[1]!]!.comp) continue;
        l.sort((x, y) => features[x]!.box[0][c] - features[y]!.box[0][c]);
        const at = l.map((i) => mid(features[i]!.box, c));
        const run = kits.some((k) => k.run && l.filter((i) => k.hits.includes(i)).length > 2);
        for (let s = 0; s + 2 < l.length;) {
          const pitch = at[s + 1]! - at[s]!;
          let e = s + 1;
          while (e + 1 < l.length && Math.abs(at[e + 1]! - at[e]! - pitch) <= 0.15) e++;
          if (e - s >= 2 && (pitch <= PITCH || run)) {
            const list = l.slice(s, e + 1);
            list.forEach((i) => lined.add(i));
            if (c === a) { list.forEach((i) => sets.join(list[0]!, i)); rows.set(list[0]!, { pitch, list }); }
          }
          s = Math.max(e, s + 1);
        }
        if (c !== a) continue;
        // 손잡이의 두 구멍은 앞뒤로 뚫리고 간격이 32의 배수다: 좁은 문이면 두 끝이 서로보다 가까울 수 있다
        const open = features[l[0]!]!.mouth.includes(' ');
        if (l.length > 2 || open) straight.push(l);
        for (let k = 1; k < l.length; k++) {
          const [f, g] = [features[l[k - 1]!]!, features[l[k]!]!];
          const step = at[k]! - at[k - 1]!;
          if (g.box[0][a] - f.box[1][a] < Math.min(margins(f)[0], margins(g)[1]) || (open && l.length === 2 && step < GRIP && Math.abs(step - 32 * Math.round(step / 32)) <= 0.3)) twos.push([l[k - 1]!, l[k]!]);
        }
      }
    }
    // 따낸 자리의 두 벽: 두 끝보다 서로 가까우면 폭을 지킨다
    const walls = own.filter((i) => features[i]!.main && features[i]!.end < 0).sort((x, y) => features[x]!.box[0][a] - features[y]!.box[0][a]);
    const body = bodies[features[own[0]!]!.body]!;
    const wallOf = new Map(walls.flatMap((i) => features[i]!.ids.map((p) => [p, i] as const)));
    const tied = new Set<string>();
    for (const f of body.faces) for (const l of f.loops) l.forEach((p, k) => { const [x, y] = [wallOf.get(p), wallOf.get(l[(k + 1) % l.length]!)]; if (x !== undefined && y !== undefined && x !== y) tied.add(`${Math.min(x, y)} ${Math.max(x, y)}`); });
    for (let k = 1; k < walls.length; k++) {
      const [x, y] = [walls[k - 1]!, walls[k]!];
      const [f, g] = [features[x]!, features[y]!];
      if (tied.has(`${Math.min(x, y)} ${Math.max(x, y)}`) && g.box[0][a] - f.box[1][a] < Math.min(margins(f)[0], margins(g)[1]) && !held(f) && !held(g)) sets.join(x, y);
    }
  }
  const kitted = new Set(kits.flatMap((k) => (k.run ? [] : k.hits)));
  for (const { hits } of kits) hits.forEach((i) => lined.add(i));
  for (const { hits } of kits) { const by = new Map<number, number[]>(); for (const i of hits) by.set(features[i]!.body, [...(by.get(features[i]!.body) ?? []), i]); for (const l of by.values()) l.forEach((i) => sets.join(l[0]!, i)); if (hits.length && !kits.find((k) => k.hits === hits)!.run) hits.forEach((i) => sets.join(hits[0]!, i)); }
  function held(q: Feature): boolean { return parts.some((j) => j !== q.body && Math.abs(ends[j]![0] - ends[j]![1]) <= EPS && wide(j) <= SLIM && inside(q.box, boxes[j]!, a) && meet(q.box, boxes[j]!, TOUCH)); }
  const inRow = new Set([...rows.values()].flatMap((r) => r.list));
  // 다른 부품의 구멍과: 맞댄 것(서로 닿고 10 mm 안)을 먼저, 그다음 같은 면에서 가까이 모인 것(컵과 나사)과, 같은 높이에서 가까운 다른 면의 것(경첩의 컵과 받침, 레일의 두 쪽)
  // 맞댄 것과 선반이 닿은 것은 그 판의 것이라 곁의 구멍을 끌고 가지 않는다. 앞뒤로 뚫린 손잡이 구멍은 옆 부품의 구멍과 높이가 같아도 남이다. 같은 쪽에 놓인 차례로 훑는다
  const order = features.flatMap((f, i) => (f.main ? [] : [i])).sort((x, y) => mid(features[x]!.box, a) - mid(features[y]!.box, a));
  const pairs = (within: number, see: (i: number, j: number) => void): void => order.forEach((i, n) => {
    for (let m = n + 1; m < order.length; m++) {
      if (mid(features[order[m]!]!.box, a) - mid(features[i]!.box, a) > within) break;
      see(i, order[m]!);
    }
  });
  pairs(10, (i, j) => {
    if (features[i]!.body === features[j]!.body || inRow.has(i) !== inRow.has(j) || !meet(features[i]!.box, features[j]!.box, TOUCH)) return;
    sets.join(i, j);
    mated.add(i).add(j);
  });
  const free = features.map((f, i) => !f.main && f.end < 0 && !mated.has(i) && !inRow.has(i) && !held(f));
  const apart = (f: Feature, g: Feature): number => Math.hypot(...[0, 1, 2].map((c) => mid(f.box, c as Axis) - mid(g.box, c as Axis)));
  pairs(NEAR, (i, j) => {
    const [f, g] = [features[i]!, features[j]!];
    if (free[i] && free[j] && f.body === g.body && f.mouth === g.mouth && !lined.has(i) && !lined.has(j) && apart(f, g) <= NEAR) sets.join(i, j);
  });
  // 부품마다 모인 것의 가운데끼리: 컵과 나사의 가운데와 받침 둘의 가운데가 같은 높이다
  const heaps = new Map<string, Feature>();
  const seeds = new Map<Feature, number>();
  order.forEach((i) => { const f = features[i]!; if (!free[i] || f.mouth.includes(' ')) return; const key = `${sets.find(i)} ${f.body} ${f.mouth}`; const had = heaps.get(key); if (had) had.box = hull([had.box, f.box]); else { const x = { ...f }; heaps.set(key, x); seeds.set(x, i); } });
  const heap = [...heaps.values()].sort((x, y) => mid(x.box, a) - mid(y.box, a));
  heap.forEach((f, n) => { for (let m = n + 1; m < heap.length && mid(heap[m]!.box, a) - mid(f.box, a) <= LEVEL; m++) { const g = heap[m]!; if (g.body !== f.body && g.mouth !== f.mouth && apart(f, g) <= REACH) sets.join(seeds.get(f)!, seeds.get(g)!); } });
  // 철물이 덮은 구멍은 그 철물과. 덩치가 큰 것은 구멍의 철물이 아니다
  irons.forEach(({ box }, k) => {
    const dims = [0, 1, 2].map((c) => box[1][c]! - box[0][c]!).sort((x, y) => x - y);
    if (dims[1]! <= SLIM) features.forEach((f, i) => { if (!f.main && !inRow.has(i) && meet(f.box, box, 0.5)) sets.join(i, features.length + k); });
  });
  // 손잡이의 두 구멍은 간격을 지킨다. 다른 부품과 맞춘 것(층마다의 레일 구멍, 선반마다의 다보)은 저마다 그 부품을 따라간다
  const lone = (i: number): boolean => { const root = sets.find(i); return !held(features[i]!) && features.every((g, j) => g.body === features[i]!.body || sets.find(j) !== root); };
  const plain = twos.map(([i, j]) => lone(i) && lone(j));
  twos.forEach(([i, j], k) => { if (plain[k]) sets.join(i, j); });
  // ── 묶음마다 얼마나 옮기나 ──
  const shift = new Float64Array(features.length + irons.length);
  const groups: SizeGroup[] = [];
  const grouped = new Map<number, SizeGroup>();
  const short: SizeReport['short'] = [];
  const byRoot = new Map<number, number[]>();
  for (let i = 0; i < features.length + irons.length; i++) byRoot.set(sets.find(i), [...(byRoot.get(sets.find(i)) ?? []), i]);
  const rigid = parts.filter((j) => Math.abs(ends[j]![0] - ends[j]![1]) <= EPS && wide(j) <= SLIM);
  for (const list of byRoot.values()) {
    const [own, metal] = [list.filter((i) => i < features.length), list.filter((i) => i >= features.length).map((i) => irons[i - features.length]!)];
    const run = own.flatMap((i) => (rows.has(i) ? [rows.get(i)!] : []))[0];
    const box = hull([...own.map((i) => features[i]!.box), ...metal.map((x) => x.box)]);
    // 판의 끝에 이어진 것은 그 끝과 함께. 두 끝에 모두 이어졌으면 늘릴 자리가 없는 것이다
    const fast = own.filter((i) => features[i]!.end >= 0);
    let to: number | null = null;
    let rule: SizeGroup['rule'] = 'tie';
    if (fast.length) {
      const l = fast.map((i) => ends[features[i]!.body]![features[i]!.end as 0 | 1]);
      to = l[0]!;
      const wrong = fast.find((i) => { const f = features[i]!; const [lo, hi] = cut(f); return f.main && f.box[0][a] <= lo + EPS && f.box[1][a] >= hi - EPS; });
      if (wrong !== undefined) stops.push({ why: 'dense', axis: a, i: bodies[features[wrong]!.body]!.i });
    }
    // 그쪽으로 움직이기만 하는 판이 닿은 자리(다보 구멍, 선반을 끼운 홈)
    if (to === null && !run) {
      const touch = new Map<number, number>();
      const see = (b: Box, from: number): void => { for (const j of rigid) if (j !== from && inside(b, boxes[j]!, a) && meet(b, boxes[j]!, TOUCH)) { const k = [...touch.keys()].find((v) => Math.abs(v - ends[j]![0]) <= EPS) ?? ends[j]![0]; touch.set(k, (touch.get(k) ?? 0) + 1); } };
      own.forEach((i) => see(features[i]!.box, features[i]!.body));
      if (touch.size) own.forEach((i) => mated.add(i));
      if (touch.size) to = [...touch].sort((x, y) => y[1] - x[1])[0]![0];
    }
    // 부품마다의 자리: 가장 짧은 부품에서 본다
    const hosts = own.length ? own.map((i) => features[i]!.body) : hostsOf(metal[0]!.box);
    const least = hosts.reduce<number>((m, k) => (m < 0 || wide(k) < wide(m) ? k : m), -1);
    // 함께 움직이는 부품 가운데 하나에서라도 한가운데면 가운데를 지킨 것이다(뒤판만큼 짧은 칸막이와 맞댄 밑판의 가운데 다보)
    // 631차: 길이가 비슷한 것끼리만. 서랍의 레일이 우연히 긴 옆판의 한가운데에 오면, 서랍이 아니라 옆판의 가운데를 따라가 서랍과 어긋났다
    const lead = [...new Set(hosts)].find((k) => { if (wide(least) < ALIKE * wide(k)) return false; const mine = own.filter((i) => features[i]!.body === k).map((i) => features[i]!.box); if (!mine.length || Math.abs(ends[k]![0] - ends[k]![1]) <= EPS) return false; const [m0, m1] = margins({ box: hull(mine), body: k }); return Math.abs(m0 - m1) <= 2; }) ?? least;
    // 615차: 선반을 받친 다보는 선반과 함께. 구멍이 줄에 든 것이라 위에서 잇지 않았다
    if (to === null && !own.length) { const j = rigid.find((k) => rests(k, box)); if (j !== undefined) to = ends[j]![0]; }
    if (to === null && lead >= 0) {
      const mine = own.filter((i) => features[i]!.body === lead).map((i) => features[i]!.box);
      const area = mine.length ? hull(mine) : box;
      const [m0, m1] = margins({ box: area, body: lead });
      const [s0, s1] = ends[lead]!;
      const key = `${a} ${bodies[lead]!.row} ${own.length ? '' : '+'}${m0.toFixed(1)} ${m1.toFixed(1)} ${others.map((c) => Math.abs(mid(area, c) - boxes[lead]![0][c]).toFixed(1)).join(' ')}`;
      // 625차: 레일은 앞에서의 거리로 단다. 서랍 통의 옆에서는 앞뒤의 여유가 거의 같아, 가운데나 뒤를 따르면 레일이 앞에서 멀어지거나 앞으로 튀어나온다
      const rail = a === 1 && area[1][1] - area[0][1] >= REACH && own.some((i) => kitted.has(i)) && own.every((i) => /^-?1\.00,/.test(features[i]!.mouth));
      const auto: SizeRule = rail ? 'lo' : Math.abs(m0 - m1) <= 2 ? 'mid' : m0 < m1 ? 'lo' : 'hi';
      const asked = ask.groups[key];
      const pick = asked === 'fill' && !run ? auto : (asked ?? (run && auto === 'mid' ? 'lo' : auto));
      rule = pick;
      to = pick === 'mid' ? (s0 + s1) / 2 : pick === 'hi' ? s1 : s0;
      // 폭이 없는 것(면을 나눈 줄)은 옮겨도 아무것도 달라지지 않는다
      const made = (g: SizeGroup): void => { groups.push(g); if (own.length) grouped.set(sets.find(own[0]!), g); };
      if (Math.abs(s0 - s1) > EPS && area[1][a] - area[0][a] > EPS) made({
        key, axis: a, i: bodies[lead]!.i, n: own.length, at: [m0, m1], rule, by: to, main: own.some((i) => features[i]!.main), irons: metal.length, box: area.flat(),
        ...(run ? { run: { pitch: run.pitch, n: run.list.length } } : {}), ...(new Set(own.map((i) => features[i]!.body)).size > 1 ? { more: [...new Set(own.map((i) => bodies[features[i]!.body]!.i))].filter((i) => i !== bodies[lead]!.i) } : {}),
      });
    }
    // 어디에도 닿지 않은 철물은 가까운 기둥과. 636차: 두 기둥의 한가운데에 떠 있으면(뒤 가로대가 없는 장의 개수대) 가운데를 지킨다. 전에는 구멍과 함께 옮겨 가지 않았다
    if (to === null) {
      const m = mid(box, a);
      const [p, q] = [columns.findLastIndex((c) => c.hi <= m), columns.findIndex((c) => c.lo >= m)];
      to = p >= 0 && q >= 0 && Math.abs(m - columns[p]!.hi - columns[q]!.lo + m) <= 2 ? (step[p]! + step[q]!) / 2 : step[columnAt(m)]!;
    }
    for (const i of list) shift[i] = to;
    // 칸을 가로지르는 철물은 늘리지 않고, 모자라는 만큼을 말한다
    for (const x of metal) {
      const touching = rigid.filter((j) => meet(boxes[j]!, x.box, 2)).map((j) => ends[j]![0]);
      const lack = touching.reduce((m, v) => Math.max(m, v), -Infinity) - touching.reduce((m, v) => Math.min(m, v), Infinity);
      const host = lead >= 0 && x.box[1][a] - x.box[0][a] >= 0.6 * wide(lead) ? ends[lead]![1] - ends[lead]![0] : 0;
      const d = Number.isFinite(lack) && Math.abs(lack) > EPS ? (by < 0 ? -lack : lack) : host;
      if (Math.abs(d) > 0.5) short.push({ own: x.own.map((k) => bodies[k]!.i), axis: a, by: d });
      // 판 안에 있던 철물이 판 밖으로 나가면
      if (lead >= 0 && Math.abs(ends[lead]![0] - ends[lead]![1]) > EPS) {
        const [lo, hi] = [boxes[lead]![0][a], boxes[lead]![1][a]];
        if (x.box[0][a] >= lo - EPS && x.box[1][a] <= hi + EPS && (x.box[0][a] + to < lo + ends[lead]![0] - EPS || x.box[1][a] + to > hi + ends[lead]![1] + EPS)) stops.push({ why: 'iron', axis: a, i: bodies[lead]!.i, own: x.own.map((k) => bodies[k]!.i) });
      }
    }
  }
  /** 선반 k가 그 구멍이나 다보 바로 위에 얹혔나 */
  function rests(k: number, b: Box): boolean { const d = boxes[k]![0][a] - mid(b, a); return a === 2 && d >= 0 && d <= PERCH && [0, 1].every((c) => b[0][c]! - 5 <= boxes[k]![1][c]! && b[1][c]! + 5 >= boxes[k]![0][c]!); }
  /** 철물이 붙은 부품: 닿은 것 가운데 */
  function hostsOf(b: Box): number[] {
    const near = parts.filter((k) => meet(boxes[k]!, b, 2));
    const still = near.filter((k) => Math.abs(ends[k]![0] - ends[k]![1]) <= EPS);
    return near.length === still.length ? still.slice(0, 1) : near.filter((k) => !still.includes(k));
  }
  // 한 줄의 같은 구멍들이 저마다 다른 끝을 따라가 간격이 달라졌고 그럴 까닭(맞댄 판이나 함께 뚫는 다른 구멍)도 없으면 말한다: 레일의 구멍 한 줄일 수 있다
  const looks = (i: number): string => { const { box } = features[i]!; return [0, 1, 2].map((c) => box[1][c]! - box[0][c]!).sort((x, y) => x - y).map((v) => v.toFixed(1)).join(); };
  const parted = straight.filter((l) => l.some((i) => Math.abs(shift[i]! - shift[l[0]!]!) > EPS) && l.every((i) => !mated.has(i) && byRoot.get(sets.find(i))!.every((j) => j < features.length && looks(j) === looks(i)))).map((l) => ({ i: bodies[features[l[0]!]!.body]!.i, axis: a, n: l.length }));
  // 넓게 따낸 자리가 판과 함께 넓어진 것
  const opened: SizeReport['opened'] = [];
  features.forEach((f, i) => { const j = features.findIndex((g, k) => k > i && g.body === f.body && g.comp === f.comp && !g.main); if (f.main || j < 0) return; const g = features[j]!; const d = shift[j]! - shift[i]!; if (Math.abs(d) > EPS && others.some((c) => Math.min(f.box[1][c]! - f.box[0][c]!, g.box[1][c]! - g.box[0][c]!) > DENSE)) opened.push({ i: bodies[f.body]!.i, axis: a, by: d }); });
  // 다보에 얹은 선반: 줄의 구멍 바로 위에 있던 것이 새 자리에서는 어느 구멍과도 맞지 않으면
  const perched: SizeReport['perched'] = [];
  const snaps = new Map<number, number>();
  for (const j of a === 2 ? rigid : []) {
    if ((ofBody.get(j) ?? []).some((i) => mated.has(i)) || features.some((f, i) => f.body !== j && !inRow.has(i) && !f.main && inside(f.box, boxes[j]!, a) && meet(f.box, boxes[j]!, TOUCH))) continue;
    const under = boxes[j]![0][a];
    const offs: number[] = [];
    for (const [i, { pitch, list }] of rows) {
      const pin = list.find((k) => rests(j, features[k]!.box));
      if (pin === undefined) continue;
      const d = under - mid(features[pin]!.box, a);
      const more = ruled(i) === 'fill';
      offs.push(list.reduce((m, k) => { const v = under + ends[j]![0] - d - mid(features[k]!.box, a) - shift[k]!; const w = more ? v - pitch * Math.round(v / pitch) : v; return Math.abs(w) < Math.abs(m) ? w : m; }, Infinity));
    }
    const off = offs.reduce((m, v) => (Math.abs(v) > Math.abs(m) ? v : m), 0);
    const at = offs.some((v) => Math.abs(v - off) > 0.5) ? {} : { at: under + ends[j]![0] - off - all[0][a] };
    const by = nudge.get(j);
    if (by !== undefined) perched.push({ i: bodies[j]!.i, by: -by, ...at, done: true });
    else if (Math.abs(off) > 0.5) { perched.push({ i: bodies[j]!.i, by: off, ...at }); if ('at' in at && ask.snap?.includes(bodies[j]!.i)) snaps.set(j, -off); }
  }
  // 맞춘 자리에서 처음부터 다시 셈한다: 선반을 따라가는 것까지 함께 옮긴다. 아직 아무것도 옮기지 않았다
  if (snaps.size) return turn(bodies, ask, a, sight, world, snaps);
  function ruled(i: number): SizeGroup['rule'] | undefined { return grouped.get(sets.find(i))?.rule; }
  // ── 지킬 수 있나 ──
  const moved = (f: Feature, i: number): [number, number] => [f.box[0][a] + shift[i]!, f.box[1][a] + shift[i]!];
  /** 간격을 지키며 더하거나 뺄 줄들 */
  const fills = [...rows.values()].flatMap((r) => { const g = grouped.get(sets.find(r.list[0]!)); return g?.rule === 'fill' ? [{ ...r, g }] : []; });
  const filled = new Set(fills.flatMap((r) => r.list));
  for (const [k, own] of ofBody) {
    const [lo, hi] = [boxes[k]![0][a] + ends[k]![0], boxes[k]![1][a] + ends[k]![1]];
    if (hi - lo < 1) { stops.push({ why: 'part', axis: a, i: bodies[k]!.i }); continue; }
    for (const i of own) {
      const f = features[i]!;
      if (f.end >= 0 || filled.has(i)) continue;
      const [m0, m1] = margins(f);
      const [p, q] = moved(f, i);
      if (p - lo < Math.min(m0, 1) - EPS || hi - q < Math.min(m1, 1) - EPS) stops.push({ why: 'out', axis: a, i: bodies[k]!.i, by: Math.max(lo - p, q - hi) });
    }
    if (stops.some((x) => x.why === 'out' && x.i === bodies[k]!.i)) continue;
    // 620차: 둥근 구멍은 두른 네모가 아니라 원으로 견준다. 대각선으로 놓인 두 구멍은 네모의 귀만 겹친다(반지름 2와 2.5가 5.0 떨어진 레일과 경첩의 구멍을 겹친다며 짓지 않았다)
    const disc = own.map((i) => features[i]!).reduce((m, f) => m.set(f, discOf(f, bodies[k]!.pts)), new Map<Feature, Disc | null>());
    /** 두 구멍이 늘리는 쪽으로 by만큼 어긋난 자리에서 겹치나. 판의 두께 쪽으로 겹치는 것은 위에서 보았다 */
    const crossed = (f: Feature, g: Feature, by: number, near: number): boolean => {
      const [p, q] = [disc.get(f), disc.get(g)];
      if (p && q && p.k !== q.k) return true;
      const c = p?.k ?? q?.k;
      if (c === undefined) return true;
      let far = 0;
      for (const x of [0, 1, 2] as const) if (x !== c) {
        const [[u0, u1], [v0, v1]] = [p ? [p.c[x]!, p.c[x]!] : [f.box[0][x], f.box[1][x]], q ? [q.c[x]!, q.c[x]!] : [g.box[0][x], g.box[1][x]]].map(([a0, a1]) => [a0!, a1!] as const) as [readonly [number, number], readonly [number, number]];
        const d = x === a ? by : 0;
        far = Math.hypot(far, Math.max(0, v0 + d - u1, u0 - v1 - d));
      }
      return far < (p?.r ?? 0) + (q?.r ?? 0) + near;
    };
    const sorted = own.filter((i) => !filled.has(i)).sort((x, y) => mid(features[x]!.box, a) - mid(features[y]!.box, a));
    for (let x = 0; x < sorted.length; x++) for (let y = x + 1; y < sorted.length; y++) {
      const [i, j] = [sorted[x]!, sorted[y]!];
      const [f, g] = [features[i]!, features[j]!];
      // 저마다의 구멍은 서로 지나쳐도 된다. 윤곽에 이어진 홈을 지나치거나, 한 홈의 두 끝이 뒤바뀌면 안 된다
      const whole = f.main || g.main || f.comp === g.comp;
      // 앞뒤에서 판 두 홈의 바닥이 꼭 만나는 것도 겹친 것이다: 살이 남지 않는다
      const near = whole ? -EPS : 0.05;
      const by = shift[j]! - shift[i]!;
      if (Math.abs(by) <= EPS || (f.box[1][a] > g.box[0][a] + EPS && (whole || crossed(f, g, 0, near))) || !others.every((c) => f.box[0][c] < g.box[1][c] + near && g.box[0][c] < f.box[1][c] + near)) continue;
      const [p, q] = [moved(f, i), moved(g, j)];
      if (whole ? p[1] > q[0] - 0.1 : p[1] > q[0] + EPS && q[1] > p[0] + EPS && crossed(f, g, by, -EPS)) stops.push({ why: 'hit', axis: a, i: bodies[k]!.i });
    }
  }
  // ── 옮기기 ──
  const news = bodies.map((b, k) => {
    const [s0, s1] = ends[k]!;
    const out = new Float64Array(b.pts.length).fill(s0);
    if (b.iron >= 0) { const at = irons.findIndex((x) => x.own.includes(k)); return out.fill(shift[features.length + at]!); }
    if (alive.has(k)) {
      const [lo, hi] = [boxes[k]![0][a], boxes[k]![1][a]];
      b.pts.forEach((p, i) => { out[i] = p[a] - lo < hi - p[a] ? s0 : s1; });
      for (const i of ofBody.get(k) ?? []) for (const p of features[i]!.ids) out[p] = shift[i]!;
    }
    return out;
  });
  shiftAll(bodies, news, a, stops);
  // 다보 줄을 늘어난 만큼 더하거나 뺀다: 처음 구멍은 그대로, 맞은 끝에서의 거리는 적어도 처음만큼
  if (!stops.length) for (const { pitch, list, g } of fills) {
    const f = features[list[0]!]!;
    const b = bodies[f.body]!;
    const [m0, m1] = [margins(f)[0], margins(features[list[list.length - 1]!]!)[1]];
    const long = wide(f.body) + ends[f.body]![1] - ends[f.body]![0];
    const n = Math.floor((long - m0 - m1 - (f.box[1][a] - f.box[0][a])) / pitch + 1e-6) + 1;
    if (n < 1) { stops.push({ why: 'out', axis: a, i: b.i }); continue; }
    g.run!.now = n;
    if (n !== list.length) b.filled = true;
    if (n < list.length) dropHoles(b, new Set(list.slice(n).flatMap((i) => features[i]!.ids)));
    else for (let k = list.length; k < n; k++) copyHole(b, features[list[list.length - 1]!]!.ids, a, pitch * (k - list.length + 1));
  }
  void sight;
  return {
    stops, short, off, groups, parted, opened, perched,
    report: { axis: a, from, to: from + by, spans: gaps.map(([lo, hi], k) => ({ lo: lo - all[0][a], hi: hi - all[0][a], grow: grow[k]! })) },
    parts: parts.map((k) => ({ i: bodies[k]!.i, row: bodies[k]!.row, axis: a, by: ends[k]!, ...(grows(k) ? { can: true as const } : {}) })),
  };
}
/** 꼭짓점들을 그 쪽으로 옮기고 면을 다시 채운다. news: 부품마다 꼭짓점이 옮겨 갈 만큼(그대로면 null) */
export function shiftAll(bodies: Body[], news: readonly (Float64Array | null)[], a: Axis, stops: SizeStop[]): void {
  bodies.forEach((b, k) => {
    const s = news[k];
    if (!s) return;
    // 원과 호의 점은 함께 움직여야 한다
    const curves = new Map<string, number>();
    for (const l of b.lines) if (l.curve > 0 && l.curve % 2) for (const p of [l.a, l.b]) { const key = `${l.item} ${l.curve}`; const had = curves.get(key); if (had === undefined) curves.set(key, s[p]!); else if (Math.abs(had - s[p]!) > EPS) { stops.push({ why: 'curve', axis: a, i: b.i }); curves.set(key, NaN); break; } }
    b.pts = b.pts.map((p, i) => { const q: V3 = [...p]; q[a] += s[i]!; return q; });
    for (const f of b.faces) if (f.loops.length && f.loops.some((l) => l.some((i) => Math.abs(s[i]! - s[f.tri[0]!]!) > 1e-9))) {
      const ids = f.loops.flat();
      const n = normalOf(f.loops, b.pts) ?? f.n;
      const o = b.pts[ids[0]!]!;
      if (ids.some((i) => Math.abs(dot(n, b.pts[i]!) - dot(n, o)) > 0.02)) { stops.push({ why: 'bend', axis: a, i: b.i }); continue; }
      const { flat } = frameOf(n, o);
      const q = new Map(ids.map((i) => [i, flat(b.pts[i]!)] as const));
      const made = fillLoops(f.loops, (i) => q.get(i)!);
      // 면은 평평한데 채우지 못하는 것은 고리가 서로 닿거나 엇갈린 것이다(꼭 맞닿은 두 홈). 전에는 면이 휜다고 했다
      if (!made) { if (!stops.length) stops.push({ why: 'hit', axis: a, i: b.i }); continue; }
      [f.tri, f.n] = [made, n];
    } else if (f.raw && f.tri.some((i) => Math.abs(s[i]! - s[f.tri[0]!]!) > 1e-9)) stops.push({ why: 'bend', axis: a, i: b.i });
  });
}
/** 구멍이 그 판의 두께 안에 드나(또는 판이 홈 안에) */
const inside = (f: Box, j: Box, a: Axis): boolean => (f[0][a] >= j[0][a] - 2 && f[1][a] <= j[1][a] + 2) || (j[0][a] >= f[0][a] - 2 && j[1][a] <= f[1][a] + 2);
/** 고리들의 넓이로 낸 보는 쪽 */
function normalOf(loops: readonly (readonly number[])[], pts: readonly V3[]): V3 | null {
  const n: V3 = [0, 0, 0];
  for (const l of loops) {
    const o = pts[l[0]!]!;
    for (let k = 1; k + 1 < l.length; k++) {
      const [p, q] = [pts[l[k]!]!, pts[l[k + 1]!]!];
      const x = cross([p[0] - o[0], p[1] - o[1], p[2] - o[2]], [q[0] - o[0], q[1] - o[1], q[2] - o[2]]);
      for (let c = 0; c < 3; c++) n[c]! += x[c]!;
    }
  }
  return Math.hypot(...n) > 1e-9 ? unit(n) : null;
}
function refill(b: Body, f: Face): void {
  const { flat } = frameOf(f.n, b.pts[f.loops[0]![0]!]!);
  const made = fillLoops(f.loops, (i) => flat(b.pts[i]!));
  if (made) f.tri = made;
}
/** 면이 쓰는 꼭짓점들 */
const usedPts = (b: Body): V3[] => [...new Set(b.faces.flatMap((f) => f.tri))].map((i) => b.pts[i]!);
function dropHoles(b: Body, ids: ReadonlySet<number>): void {
  b.faces = b.faces.filter((f) => !f.loops.every((l) => ids.has(l[0]!)));
  for (const f of b.faces) { const l = f.loops.filter((x) => !ids.has(x[0]!)); if (l.length < f.loops.length) { f.loops = l; refill(b, f); } }
  b.lines = b.lines.filter((l) => !ids.has(l.a) && !ids.has(l.b));
}
function copyHole(b: Body, own: readonly number[], a: Axis, by: number): void {
  const to = new Map(own.map((i) => { const p: V3 = [...b.pts[i]!]; p[a] += by; return [i, b.pts.push(p) - 1] as const; }));
  const made: Face[] = [];
  for (const f of b.faces) {
    const mine = f.loops.filter((l) => to.has(l[0]!));
    if (!mine.length) continue;
    const copy = mine.map((l) => l.map((i) => to.get(i)!));
    if (mine.length === f.loops.length) made.push({ ...f, loops: copy, tri: f.tri.map((i) => to.get(i)!) });
    else { f.loops = [...f.loops, ...copy]; refill(b, f); }
  }
  for (const f of made) b.faces.push(f);
  // 새 원은 새 곡선 번호로(홀수)
  const curves = new Map<string, number>();
  let most = b.lines.reduce((m, l) => Math.max(m, l.curve), 0) | 1;
  for (const l of [...b.lines]) if (to.has(l.a) && to.has(l.b)) {
    const key = `${l.item} ${l.curve}`;
    if (l.curve > 0 && !curves.has(key)) curves.set(key, (most += 2) - (l.curve % 2 ? 0 : 1));
    b.lines.push({ ...l, a: to.get(l.a)!, b: to.get(l.b)!, curve: l.curve > 0 ? curves.get(key)! : l.curve });
  }
}

// ───────────────────────── 장면으로 ─────────────────────────

export interface Resized {
  report: SizeReport;
  /** 짓지 못했으면 없다 */
  scene?: Scene3d;
  parts?: SceneParts;
  /** 고치기 전의 그 가구만 든 장면: 지은 것과 같은 길로 읽어 견준다 */
  before?: { scene: Scene3d; parts: SceneParts };
  /** 견줄 부품들(판과 각재): 처음의 네모와 있어야 할 네모(장면의 좌표와, 앞에서 본 mm), 다보를 더하거나 뺐는가 */
  checks: { i: number; node: number; was: Box; box: Box; front: readonly [Box, Box]; filled: boolean; /** 619차: 두께가 달라진 만큼 */ more: number }[];
  /** 636차: 고친 것마다 새로 놓인 네모(장면의 좌표). 이어서 고칠 때 같은 부품을 알아본다 */
  spots?: ReadonlyMap<number, Box>;
}
/** shown: 찾은 범위. 나머지도 둘 때(ask.rest) 든다 */
export function resizeScene(scene: Scene3d, sheet: PlateSheet, ask: SizeAsk, shown: SceneParts = []): Resized {
  const { bodies, sight, all, taken } = readBodies(scene, sheet, ask);
  const report: SizeReport = { size: [0, 0, 0], now: [0, 0, 0], axes: [], parts: [], groups: [], short: [], off: [], parted: [], opened: [], perched: [], flips: [], worse: [], stops: [], lines: new Float32Array(0) };
  const own = bodies.filter((b) => b.iron < 0);
  const sizeNow = (): V3 => { const b = hull(own.map((x) => boxOf(x.pts))); return [b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]]; };
  report.size = sizeNow();
  const { before, placed, first, drawn } = wasOf(scene, bodies, sight);
  const y0 = hull(own.map((x) => boxOf(x.pts)))[1][1];
  // 틀의 구멍의 자리(장면의 좌표 × mm)를 앞에서 본 좌표로. 한 쪽을 늘린 다음에는 다시 찾지 않는다: 가장 가까운 꼭짓점과 함께 옮긴다
  const world = ask.kits.map(({ at }) => Array.from({ length: at.length / 3 }, (_, k) => into(sight, [at[3 * k]! / sight.mm, at[3 * k + 1]! / sight.mm, at[3 * k + 2]! / sight.mm])));
  // 619차: 두께부터
  for (const a of ask.thick?.length ? ([0, 1, 2] as const) : []) {
    const got = thicken(bodies, ask.thick!, a);
    report.stops = [...report.stops, ...got.stops];
    report.thick = [...(report.thick ?? []), ...got.told];
    report.lids = [...(report.lids ?? []), ...got.lids];
    report.short = [...report.short, ...got.short];
    if (!report.stops.length) shiftAll(bodies, got.moves, a, report.stops);
    if (report.stops.length) break;
  }
  if (!report.stops.length) for (const i of ask.thick?.flatMap((x) => x.own) ?? []) { const b = bodies.find((x) => x.i === i); if (b && thinOf(b) < 0) report.stops.push({ why: 'tilt', axis: 0, i }); }
  if (!report.stops.length) for (const a of [0, 1, 2] as const) {
    if (ask.to[a] === null && ask.split[a].how !== 'own') continue;
    const was = bodies.map((b) => b.pts);
    const got = turn(bodies, ask, a, sight, world);
    report.axes.push(got.report);
    for (const k of ['parts', 'groups', 'short', 'off', 'parted', 'opened', 'perched', 'stops'] as const) report[k] = [...report[k], ...got[k]] as never;
    if (got.stops.length) break;
    for (const l of world) l.forEach((p) => {
      let [best, by] = [Infinity, 0];
      was.forEach((pts, k) => pts.forEach((q, i) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); if (d < best) [best, by] = [d, bodies[k]!.pts[i]![a] - q[a]]; }));
      p[a] += by;
    });
  }
  // 뒤는 벽에 붙는 쪽이라 제자리에 둔다
  const slip = y0 - hull(own.map((x) => boxOf(x.pts)))[1][1];
  if (Math.abs(slip) > EPS) for (const b of bodies) b.pts = b.pts.map(([x, y, z]) => [x, y + slip, z]);
  return closing(scene, sheet, { bodies, sight, all, taken }, { before, placed, first, drawn }, report, ask.rest ? shown : null);
}
/** 고치기 앞의 것: 부품마다의 상자(앞에서 본 mm와 장면의 좌표), 그 가구만 든 장면, 부품마다의 삼각형 */
export interface Was { before: ReadonlyMap<number, Box>; placed: ReadonlyMap<number, Box>; first: { scene: Scene3d; parts: SceneParts }; drawn: readonly Float64Array[] }
export const solidsOf = (bodies: readonly Body[]): Float64Array[] => bodies.map((b) => Float64Array.from(b.faces.flatMap((f) => f.tri.flatMap((i) => b.pts[i]!))));
export function wasOf(scene: Scene3d, bodies: readonly Body[], sight: Sight): Was {
  const own = bodies.filter((b) => b.iron < 0);
  return { before: new Map(bodies.map((b) => [b.i, boxOf(b.pts)] as const)), placed: new Map(own.map((b) => [b.i, boxOf(b.pts.map((p) => outof(sight, p)))] as const)), first: sceneOf(scene, bodies, sight), drawn: solidsOf(bodies) };
}
/** 꼭짓점을 모두 옮긴 다음(634차에 떼어 냄 — rowed.ts도 쓴다): 부품마다의 크기, 긴 쪽이 바뀐 판, 겹쳐 볼 모서리, 둘레와의 사이를 적고, 지킬 수 있었으면 장면을 짓는다. shown: 나머지도 둔 온 장면으로(찾은 범위). null이면 이 가구만. along: 둘레와의 사이를 꼭 볼 쪽 */
export function closing(scene: Scene3d, sheet: PlateSheet, { bodies, sight, all, taken }: ReturnType<typeof readBodies>, { before, placed, first, drawn }: Was, report: SizeReport, shown: SceneParts | null, along: readonly SizeAxis[] = []): Resized {
  const own = bodies.filter((b) => b.iron < 0);
  const b = hull(own.map((x) => boxOf(x.pts)));
  report.now = [b[1][0] - b[0][0], b[1][1] - b[0][1], b[1][2] - b[0][2]];
  report.boxes = own.map((b) => { const [p, q] = [before.get(b.i)!, boxOf(b.pts)]; return { i: b.i, was: [0, 1, 2].map((c) => p[1][c]! - p[0][c]!) as V3, now: [0, 1, 2].map((c) => q[1][c]! - q[0][c]!) as V3 }; });
  // 긴 쪽이 바뀐 판. 가장 짧은 쪽이 두께다. 정사각이던 것과 정사각이 된 것은 어느 쪽이 결인지 모형에 없다
  const long = (s: V3): number => { const thin = s.indexOf(Math.min(s[0], s[1], s[2])); const [p, q] = [0, 1, 2].filter((c) => c !== thin) as [Axis, Axis]; return s[p] > s[q] + 0.1 ? p : s[q] > s[p] + 0.1 ? q : -1; };
  const flat = new Set(own.flatMap((b) => (b.row >= 0 && !sheet.pieces[b.row]![0]!.bar ? [b.i] : [])));
  report.flips = report.boxes.flatMap(({ i, was, now }) => { const [p, q] = [long(was), long(now)]; return flat.has(i) && p >= 0 && q >= 0 && p !== q ? [i] : []; });
  // 구멍의 벽을 나눈 부드러운 모서리는 그리지 않는다
  report.lines = Float32Array.from(bodies.flatMap((b) => b.lines.flatMap((l) => scene.lines[l.item]!.id.startsWith('skp-soft-') ? [] : [...outof(sight, b.pts[l.a]!), ...outof(sight, b.pts[l.b]!)])));
  // 같은 자리의 까닭은 한 번만
  const seen = new Set<string>();
  report.stops = report.stops.filter((s) => { const k = `${s.why} ${s.axis} ${s.i} ${s.k}`; return !seen.has(k) && seen.add(k); });
  if (report.stops.length) return { report, checks: [] };
  const { near, rest } = nearOf(scene, all, new Set(bodies.map((x) => x.i)), sight, drawn, solidsOf(bodies), along);
  if (near.length) [report.near, report.rest] = [near, rest];
  return { report, spots: new Map(bodies.map((x) => [x.i, boxOf(usedPts(x).map((p) => outof(sight, p)))])), before: first, ...(shown ? among(scene, shown, all, taken, bodies, sight) : sceneOf(scene, bodies, sight)), checks: own.flatMap((x) => (x.row < 0 ? [] : [{ i: x.i, node: x.node, was: placed.get(x.i)!, box: boxOf(usedPts(x).map((p) => outof(sight, p))), front: [before.get(x.i)!, boxOf(x.pts)] as const, filled: !!x.filled, more: (report.thick ?? []).reduce((n, y) => (y.i === x.i ? y.to - y.from : n), 0) }])) };
}
const UNIT: Frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
/**
 * 631차: 둘레의 나머지 부품마다 이 가구와의 사이. 가구가 커지거나 작아진 쪽마다, 그 쪽으로 그은 줄에서 이 가구의 살의 끝과 그것의 살의 처음을 견준다
 * 새로 겹치거나 벌어졌는지는 가구끼리 본다(app/sizestore.ts besideOf): 선반 하나가 떨어져도 옆판이 그대로 닿아 있으면 벌어진 것이 아니다
 */
function nearOf(scene: Scene3d, all: readonly Apart[], mine: ReadonlySet<number>, sight: Sight, was: readonly Float64Array[], now: readonly Float64Array[], along: readonly SizeAxis[] = []): { near: NonNullable<SizeReport['near']>; rest?: SizeReport['rest'] } {
  const [p, q] = [was, now].map((l) => l.filter((t) => t.length).map((t) => seenIn(UNIT, t))) as [Seen[], Seen[]];
  const around = (l: readonly Seen[]): Box => boxOf(l.flatMap((s) => [s.lo, s.hi]));
  const [a0, a1] = [around(p), around(q)];
  const axes = ([0, 1, 2] as const).filter((a) => [0, 1].some((e) => Math.abs(a0[e]![a] - a1[e]![a]) > 0.05) || along.includes(a));
  if (!axes.length) return { near: [] };
  const [lo, hi] = hull([a0, a1]);
  const out: NonNullable<SizeReport['near']> = [];
  const boxes = new Float32Array(6 * all.length).fill(NaN);
  all.forEach(({ from }, i) => {
    if (mine.has(i)) return;
    /** 삼각형의 꼭짓점마다: 큰 모형에서는 거의 모두 상자만 보고 지나간다 */
    const each = (see: (p: V3) => void): void => {
      for (const { item, tris } of from) {
        const { positions: P, indices: I, origin: o } = scene.meshes[item]!;
        for (const x of tris) for (let c = 0; c < 3; c++) { const v = 3 * (I ? I[3 * x + c]! : 3 * x + c); see(into(sight, [P[v]! + (o?.[0] ?? 0), P[v + 1]! + (o?.[1] ?? 0), P[v + 2]! + (o?.[2] ?? 0)])); }
      }
    };
    const b: Box = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
    each((v) => { for (const c of [0, 1, 2] as const) { b[0][c] = Math.min(b[0][c], v[c]); b[1][c] = Math.max(b[1][c], v[c]); } });
    if (b[0][0] < Infinity) boxes.set([...b[0], ...b[1]], 6 * i);
    const far = ([0, 1, 2] as const).some((c) => b[0][c] > hi[c] + BESIDE || b[1][c] < lo[c] - BESIDE);
    if (far || !(b[0][0] < Infinity)) return;
    const t: number[] = [];
    each((v) => t.push(v[0], v[1], v[2]));
    const it = seenIn(UNIT, Float64Array.from(t));
    /** 그 쪽의 줄마다: 위쪽(1)이나 아래쪽(0)의 그것을 얼마나 옮겨야 비키나와, 살이 함께 든 길이 */
    const facing = (l: readonly Seen[], a: SizeAxis): { up: number; down: number; deep: number } => {
      const got = { up: -Infinity, down: -Infinity, deep: 0 };
      const c1 = ((a + 1) % 3) as SizeAxis, c2 = ((a + 2) % 3) as SizeAxis;
      for (const s of l) {
        const own = { up: -Infinity, down: -Infinity };
        const spot = { up: [0, 0], down: [0, 0] };
        const see = (r: readonly number[], u: readonly number[], x: number, y: number): void => {
          if (!r.length || !u.length) return;
          const now = { up: r[r.length - 1]! - u[0]!, down: u[u.length - 1]! - r[0]! };
          for (const k of ['up', 'down'] as const) if (now[k] > own[k]) [own[k], spot[k]] = [now[k], [x, y]];
          // 두께 없는 면은 줄 위의 한 점이다
          for (let m = 0; m + 1 < r.length; m += 2) for (let n = 0; n < u.length; n += 2) { const end = u[n + 1]; got.deep = Math.max(got.deep, end === undefined ? Math.min(u[n]! - r[m]!, r[m + 1]! - u[n]!) : Math.min(r[m + 1]!, end) - Math.max(r[m]!, u[n]!)); }
        };
        eachRun(s, it, a, see);
        // 비스듬히 놓인 것은 칸의 가운데가 끝이 아니다: 가장 먼 줄의 둘레를 반씩 좁혀 본다(clash.ts와 같다)
        if (own.up > -Infinity && !(s.square && it.square)) {
          const every = [s, it].map(({ q: t }) => Array.from({ length: t.length / 9 }, (_, k) => 9 * k)) as [number[], number[]];
          for (const k of ['up', 'down'] as const) {
            let step = [c1, c2].reduce<number>((m, c) => Math.max(m, Math.min(s.hi[c]!, it.hi[c]!) - Math.max(s.lo[c]!, it.lo[c]!)), 0) / 12;
            for (; step > 0.02; step /= 2) for (const [u, v] of [[step, 0], [-step, 0], [0, step], [0, -step]] as const) { const [x, y] = [spot[k][0]! + u, spot[k][1]! + v]; see(runsAt(s.q, every[0], a, c1, c2, x, y), runsAt(it.q, every[1], a, c1, c2, x, y), x, y); }
          }
        }
        [got.up, got.down] = [Math.max(got.up, own.up), Math.max(got.down, own.down)];
      }
      return got;
    };
    for (const a of axes) {
      const [x, y] = [facing(p, a), facing(q, a)];
      out.push({ i, axis: a, was: [x.down, x.up], by: [y.down, y.up], at: b[0][a]! >= a0[1][a]! - BESIDE ? 1 : b[1][a]! <= a0[0][a]! + BESIDE ? 0 : null, ...(y.deep > Math.max(x.deep, 0) + 0.05 ? { bite: true as const } : {}) });
    }
  });
  return { near: out, rest: { was: a0.flat(), now: a1.flat(), boxes } };
}
/** 631차: 이 가구만 고치고 나머지는 처음 그대로인 장면 */
function among(scene: Scene3d, shown: SceneParts, all: readonly Apart[], taken: ReadonlyMap<number, ReadonlySet<number>>, bodies: readonly Body[], sight: Sight): { scene: Scene3d; parts: SceneParts } {
  const nm = scene.meshes.length;
  const marks = new Map<number, { of: Uint16Array; kinds: number }>();
  for (const b of bodies) for (const { item, tris } of all[b.i]!.from) {
    const m = scene.meshes[item]!;
    let x = marks.get(item);
    if (!x) marks.set(item, (x = { of: new Uint16Array(Math.floor((m.indices?.length ?? m.positions.length / 3) / 3)), kinds: 1 }));
    for (const k of tris) x.of[k] = 1;
  }
  const { mesh, faceRuns, left } = splitOff(scene, shown, marks, () => undefined);
  const { segmentCurves } = readFaceIndex(scene);
  const runs = pieces(scene, runTree(scene), [...taken.keys()].map((i): SceneParts[number] => [nm + i, null]));
  const curves = scene.lines.map((_, i) => segmentCurves[i] ?? null);
  const line = new Map([...taken].map(([i, off]): [number, Made<LineSet3d>] => {
    const { positions } = scene.lines[i]!;
    const rest = runs.get(nm + i)!.map(({ node, start, count }) => ({ node, own: Array.from({ length: count }, (_, k) => start + k).filter((k) => !off.has(k)) }));
    const c = curves[i];
    if (c) curves[i] = Int32Array.from(rest.flatMap((x) => x.own.map((k) => c[k]!)));
    return [nm + i, { item: { ...scene.lines[i]!, positions: kindOf(positions).from(rest.flatMap((x) => x.own.flatMap((k) => [...positions.subarray(6 * k, 6 * k + 6)]))) }, runs: rest.map((x) => ({ node: x.node, count: x.own.length })) }];
  }));
  const made = remade(scene, bodies, sight);
  const fresh = <T extends { id: string }>({ item, runs: own }: Made<T>): Made<T> => ({ item: { ...item, id: `${item.id}~size` }, runs: own });
  const more = [...made.mesh].filter(([, x]) => x.runs.length);
  const moreLines = [...made.line].filter(([, x]) => x.runs.length);
  const got = rebuild(scene, shown, { mesh, line, more: more.map(([, x]) => fresh(x)), moreLines: moreLines.map(([, x]) => fresh(x)) });
  const out = inOrder(scene, got.scene);
  const ids = new Set(more.map(([i]) => scene.meshes[i]!.id));
  const also = (l: readonly string[]): string[] => [...l, ...l.filter((id) => ids.has(id)).map((id) => `${id}~size`)];
  const stats = scene.meta?.materialStats as SkpMaterialStat[] | undefined;
  const info = scene.meta?.treeInfo as { volume?: Float64Array } | undefined;
  const volume = info?.volume?.slice();
  if (volume) for (const b of bodies) { const { node, path } = all[b.i]!; for (const n of [node, ...path]) if (n >= 0) volume[n] = NaN; }
  out.meta = {
    ...out.meta, faceRuns: [...faceRuns, ...more.map(([i]) => made.faceRuns[i]!)], segmentCurves: [...curves, ...moreLines.map(([i]) => made.curves[i - nm]!)],
    ...(stats ? { materialStats: stats.map((s) => ({ ...s, meshIds: also(s.meshIds), ...(s.backMeshIds ? { backMeshIds: also(s.backMeshIds) } : {}) })) } : {}), ...(info ? { treeInfo: { ...info, ...(volume ? { volume } : {}) } } : {}),
  };
  return { scene: out, parts: shownIn(got.parts, left) };
}
/** 고친 부품만 든 장면. 재질과 나무는 그대로이고, 그물과 모서리만 새로 짠다 */
function sceneOf(scene: Scene3d, bodies: readonly Body[], sight: Sight): { scene: Scene3d; parts: SceneParts } {
  const nm = scene.meshes.length;
  const { mesh, line, faceRuns, curves } = remade(scene, bodies, sight);
  const got = rebuild(scene, [...scene.meshes.map((_, i): SceneParts[number] => [i, null]), ...scene.lines.map((_, i): SceneParts[number] => [nm + i, null])], { mesh, line });
  got.scene = inOrder(scene, got.scene);
  const info = scene.meta?.treeInfo as { volume?: Float64Array } | undefined;
  got.scene.meta = { ...got.scene.meta, faceRuns, segmentCurves: curves, ...(info ? { treeInfo: { ...info, ...(info.volume ? { volume: info.volume.slice().fill(NaN) } : {}) } } : {}) };
  return got;
}
/** 고친 부품들의 그물과 모서리를 처음 항목마다. 빈 항목은 구간이 없다 */
function remade(scene: Scene3d, bodies: readonly Body[], sight: Sight): { mesh: Map<number, Made<Mesh3d>>; line: Map<number, Made<LineSet3d>>; faceRuns: (Uint32Array | null)[]; curves: Int32Array[] } {
  const nm = scene.meshes.length;
  // 나무의 구간은 노드마다 한데 모여 있어야 한다(app/tree.ts nodeRanges): 처음의 차례를 지킨다
  const t = runTree(scene);
  const rank = new Map<number, number>();
  t?.runNode.forEach((n, r) => { if (!rank.has(n)) rank.set(n, r); });
  const by = (x: number, y: number): number => (rank.get(x) ?? x) - (rank.get(y) ?? y);
  const faces = new Map<number, { f: Face; b: Body }[]>();
  const lines = new Map<number, { l: Line; b: Body }[]>();
  for (const b of bodies) {
    for (const f of b.faces) { const l = faces.get(f.item); if (l) l.push({ f, b }); else faces.set(f.item, [{ f, b }]); }
    for (const l of b.lines) { const x = lines.get(l.item); if (x) x.push({ l, b }); else lines.set(l.item, [{ l, b }]); }
  }
  const runsOf = (l: readonly { node: number; count: number }[]): Made<never>['runs'] => l.reduce<{ node: number; count: number }[]>((out, x) => { const last = out[out.length - 1]; if (last?.node === x.node) last.count += x.count; else out.push({ ...x }); return out; }, []);
  const faceRuns: (Uint32Array | null)[] = [];
  const curves: Int32Array[] = [];
  const mesh = new Map<number, Made<Mesh3d>>();
  scene.meshes.forEach((m, item) => {
    const list = (faces.get(item) ?? []).sort((x, y) => by(x.f.node, y.f.node));
    const n = list.reduce((s, x) => s + x.f.tri.length, 0);
    const { origin: o = [0, 0, 0], uvs: _u, backUvs: _b, indices: _i, matrix: _m, edges: _e, ...rest } = m;
    void _u, void _b, void _i, void _m, void _e;
    const [positions, normals] = [new (kindOf(m.positions))(3 * n), new Float32Array(3 * n)];
    const starts: number[] = [];
    let k = 0;
    for (const { f, b } of list) {
      starts.push(k / 3);
      const nn = unit([0, 1, 2].map((c) => f.n[0] * sight.ax[0][c]! + f.n[1] * sight.ax[1][c]! + f.n[2] * sight.ax[2][c]!) as V3);
      for (const i of f.tri) { const p = outof(sight, b.pts[i]!); for (let c = 0; c < 3; c++) { positions[3 * k + c] = p[c]! - o[c]!; normals[3 * k + c] = nn[c]!; } k++; }
    }
    faceRuns.push(starts.length ? Uint32Array.from(starts) : null);
    mesh.set(item, { item: { ...rest, origin: o, positions, normals, indices: Uint32Array.from({ length: n }, (_, i) => i) } as Mesh3d, runs: runsOf(list.map(({ f }) => ({ node: f.node, count: f.tri.length / 3 }))) });
  });
  const line = new Map<number, Made<LineSet3d>>();
  scene.lines.forEach((x, item) => {
    const list = (lines.get(item) ?? []).sort((p, q) => by(p.l.node, q.l.node));
    const { origin: o = [0, 0, 0] } = x;
    const positions = new (kindOf(x.positions))(6 * list.length);
    list.forEach(({ l, b }, k) => [l.a, l.b].forEach((i, e) => outof(sight, b.pts[i]!).forEach((v, c) => { positions[6 * k + 3 * e + c] = v - o[c]!; })));
    curves.push(Int32Array.from(list.map(({ l }) => l.curve)));
    line.set(nm + item, { item: { ...x, origin: o, positions } as LineSet3d, runs: runsOf(list.map(({ l }) => ({ node: l.node, count: 1 }))) });
  });
  return { mesh, line, faceRuns, curves };
}
