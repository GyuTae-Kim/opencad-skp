/**
 * 560차: 단면으로 자른 모양 그대로 저장하기 — 장면을 켜진 단면으로 잘라 새 장면과 범위를 만든다(순수 셈, DOM 없음). 「3D 파일 저장」에서 그렇게 고른 때만 받는 조각이고,
 * STL·OBJ·GLB를 적는 코드는 그대로다.
 *
 * - 자르는 쪽: 화면과 같다. 법선 쪽(normal·p > offset)을 버린다. 그룹 안 단면(node)은 그 그룹 안쪽만 자르고, 여러 단면은 차례로 자른다.
 * - 닫힌 입체(해석기가 닫힌 껍질로 가린 것 — Mesh3d.capGroup)는 잘린 자리를 막아 다시 닫힌 입체로 둔다(3D 프린팅·부피). 막는 단위는 그룹·컴포넌트 하나(그 안에 바로 든 면)다.
 *   그 면들이 모두 범위에 들 때만 막고, 열린 형상은 잘린 채 두고 수를 센다(open).
 * - 막는 면의 꼭짓점은 잘린 옆면의 꼭짓점과 같은 점을 모두 쓴다(가운데 점을 건너뛰면 이어지는 곳에 틈이 생긴다).
 *   두 단면이 같은 모서리를 정확히 지나면 그 변이 한쪽에서만 나뉜다 — 다 자른 뒤 짝 없는 변을 맞은편의 점에서 마저 나눈다(562차 mend — 전에는 폭 0의 이음매가 남았다).
 * - 평면에 딱 놓인 면: 입체가 남는 쪽에 있으면 그 면을 그대로 두고, 버리는 쪽에 있으면 버린다. 화면에는 버린 입체의 바닥이 얇은 판으로 남아 보일 수 있지만 파일에는 두께 없는 판을 남기지 않는다.
 * - 모서리 선을 넣을 때는 선도 자르고, 잘린 자리의 테두리를 더한다(화면의 단면 테두리).
 */
import earcut from 'earcut';
import type { LineSet3d, Mesh3d, Rgba, Scene3d } from 'opencad-viewer3d/types';
import type { MeshScope } from '../app/protocol';
import { isSplit, nodeItemIds, readTree } from '../app/tree';
import { Grid } from '../grid';
import type { SkpMaterialStat } from '../scene';
import { EDGE_COLOR } from '../scene';
import { checkScope } from './meshjob';
import { kindOf, madeOf, type Made, pieces, rebuild, runTree, Sheet, sheetOf, type Slice, snapOf, type V3 } from './remesh';

type P2 = [number, number];

/** 가까운 점을 하나로 보는 번호표(평면 위 두 좌표) */
class Weld {
  readonly p: P2[] = [];
  readonly world: V3[] = [];
  private readonly cells = new Map<string, number[]>();
  constructor(readonly tol: number) {}
  id(q: P2, world: V3): number {
    const c = 2 * this.tol;
    const x = Math.floor(q[0] / c), y = Math.floor(q[1] / c);
    for (let i = x - 1; i <= x + 1; i++) for (let j = y - 1; j <= y + 1; j++) for (const k of this.cells.get(`${i},${j}`) ?? []) if (Math.hypot(this.p[k]![0] - q[0], this.p[k]![1] - q[1]) <= this.tol) return k;
    const id = this.p.push(q) - 1;
    this.world.push(world);
    const key = `${x},${y}`;
    this.cells.set(key, [...(this.cells.get(key) ?? []), id]);
    return id;
  }
}

/** 평면 위에 놓인 한 입체(또는 열린 형상)의 테두리 */
interface Rim {
  node: number;
  solid: boolean;
  color: Rgba;
  origin: Mesh3d['origin'];
  weld: Weld;
  /** 홀수 번 나온 모서리(두 번이면 이어진 곳이라 지운다): 열쇠 → 남은 삼각형이 도는 방향의 두 점 */
  edges: Map<number, [number, number]>;
  /** 정말 잘린 삼각형의 모서리(테두리 선·열린 형상) */
  cuts: [number, number][];
  /** 평면에 닿은 남은 삼각형의 모서리 */
  touch: Set<number>;
  /** 평면에 딱 놓인 삼각형 */
  flats: { slice: Slice; tri: [number, number, number]; ids: [number, number, number] }[];
}
const edgeKey = (a: number, b: number): number => (a < b ? a * 0x4000000 + b : b * 0x4000000 + a);
const toggle = (r: Rim, a: number, b: number): void => {
  const k = edgeKey(a, b);
  if (a === b) return;
  if (!r.edges.delete(k)) r.edges.set(k, [a, b]);
};

const area2 = (a: P2, b: P2): number => a[0] * b[1] - b[0] * a[1];
/** 고리 넓이의 두 배 */
const twice = (ids: readonly number[], p: readonly P2[]): number => {
  const o = p[ids[0]!]!;
  const at = (k: number): P2 => [p[ids[k % ids.length]!]![0] - o[0], p[ids[k % ids.length]!]![1] - o[1]];
  return Math.abs(ids.reduce((s, _, k) => s + area2(at(k), at(k + 1)), 0));
};
/** 선분 묶음 안쪽인가(홀짝) */
function inside(q: P2, segs: Iterable<readonly [P2, P2]>): boolean {
  let on = false;
  for (const [a, b] of segs) if (a[1] > q[1] !== b[1] > q[1] && q[0] < a[0] + ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1])) on = !on;
  return on;
}

/** a → b 변 위에(tol 안) 놓인 점을 a에서 가까운 차례로 찾는 함수. ids: 볼 점들 */
function onEdge(ids: readonly number[], p: readonly P2[], tol: number): (a: number, b: number) => number[] {
  const sorted = [...new Set(ids)].sort((i, j) => p[i]![0] - p[j]![0]);
  return (a, b) => {
    const [x, y] = p[a]!;
    const d: P2 = [p[b]![0] - x, p[b]![1] - y];
    const l = Math.hypot(...d);
    const far = (i: number): number => ((p[i]![0] - x) * d[0] + (p[i]![1] - y) * d[1]) / l;
    const [from, to] = [Math.min(x, x + d[0]) - tol, Math.max(x, x + d[0]) + tol];
    let k = 0;
    for (let hi = sorted.length; k < hi; ) {
      const m = (k + hi) >> 1;
      if (p[sorted[m]!]![0] < from) k = m + 1;
      else hi = m;
    }
    const out: number[] = [];
    for (; k < sorted.length && p[sorted[k]!]![0] <= to; k++) {
      const i = sorted[k]!;
      if (i !== a && i !== b && Math.abs(area2(d, [p[i]![0] - x, p[i]![1] - y])) <= tol * l && far(i) > 0 && far(i) < l) out.push(i);
    }
    return out.sort((i, j) => far(i) - far(j));
  };
}

/** 앞 단면이 지난 모서리를 다시 지나면 테두리의 모서리가 서로 걸쳐 놓인다 — 점마다 나눠 겹친 자리를 지운다 */
function settle(r: Rim): void {
  const list = [...r.edges.values()];
  const on = onEdge(list.flat(), r.weld.p, r.weld.tol);
  for (const [a, b] of list) {
    const chain = on(a, b);
    if (!chain.length) continue;
    toggle(r, a, b);
    [a, ...chain].forEach((i, k) => toggle(r, i, chain[k] ?? b));
  }
}

/**
 * 모서리들을 고리로 잇는다. 끝이 열린 곳이 있으면 null.
 * 모서리가 넷 이상 모이는 점(두 자리가 그 점에서만 닿는다)에서는 안쪽을 함께 끼고 있는 두 모서리를 잇는다 — 아무렇게나 이으면 고리끼리 엇갈려 안팎을 가릴 수 없다.
 * 그래서 테두리에 한 점으로 닿은 구멍은 테두리와 한 고리가 된다(그 점을 두 번 지난다). 떼어 구멍으로 주면 earcut이 잇지 못하고 메우는 때가 있다
 */
function trace(edges: readonly [number, number][], p: readonly P2[]): number[][] | null {
  const at = new Map<number, number[]>();
  edges.forEach((e, k) => e.forEach((v) => at.set(v, [...(at.get(v) ?? []), k])));
  for (const l of at.values()) if (l.length % 2) return null;
  const segs = edges.map(([a, b]) => [p[a]!, p[b]!] as const);
  for (const [v, l] of at) {
    if (l.length < 4) continue;
    const way = (k: number): P2 => {
      const o = p[edges[k]![0] === v ? edges[k]![1] : edges[k]![0]]!;
      return [o[0] - p[v]![0], o[1] - p[v]![1]];
    };
    l.sort((a, b) => Math.atan2(way(a)[1], way(a)[0]) - Math.atan2(way(b)[1], way(b)[0]));
    // 첫 모서리의 왼쪽이 안쪽인가: inside는 +x 쪽(가로 모서리면 위쪽)을 본다
    const [a, b] = segs[l[0]!]!;
    const [dx, dy] = way(l[0]!);
    const on = inside([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], segs.filter((_, k) => k !== l[0]));
    if (on !== (dy < 0 || (dy === 0 && dx > 0))) l.push(l.shift()!);
  }
  const used = new Uint8Array(edges.length);
  const out: number[][] = [];
  edges.forEach(([first, second], k0) => {
    if (used[k0]) return;
    used[k0] = 1;
    const path = [first];
    out.push(path);
    for (let v = second, k = k0; ; ) {
      const l = at.get(v)!;
      k = l[l.indexOf(k) ^ 1]!;
      // 처음 모서리로 돌아왔다
      if (used[k]) return;
      path.push(v);
      used[k] = 1;
      v = edges[k]![0] === v ? edges[k]![1] : edges[k]![0];
    }
  });
  return out;
}

/** 고리들(홀짝으로 안팎을 가림) → 삼각형. 고리의 점을 모두 쓴다. 넓이가 고리와 맞지 않으면 null */
function fill(loops: readonly number[][], p: readonly P2[], tol: number): number[] | null {
  const rings = loops
    .map((ids) => {
      const xs = ids.map((i) => p[i]![0]), ys = ids.map((i) => p[i]![1]);
      const lo = (v: number[]): number => v.reduce((a, b) => Math.min(a, b));
      const hi = (v: number[]): number => v.reduce((a, b) => Math.max(a, b));
      return { ids, size: twice(ids, p), box: [lo(xs), lo(ys), hi(xs), hi(ys)] as const, holes: [] as number[][], depth: 0, up: -1 };
    })
    .sort((a, b) => b.size - a.size);
  const segs = rings.map((r) => r.ids.map((i, k) => [p[i]!, p[r.ids[(k + 1) % r.ids.length]!]!] as const));
  rings.forEach((r, i) => {
    const [a, b] = segs[i]![0]!;
    const q: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    for (let j = 0; j < i; j++) {
      const [x0, y0, x1, y1] = rings[j]!.box;
      if (q[0] < x0 || q[0] > x1 || q[1] < y0 || q[1] > y1 || !inside(q, segs[j]!)) continue;
      r.depth++;
      // 큰 것부터 보므로 마지막에 맞은 것이 가장 안쪽
      r.up = j;
    }
    if (r.depth % 2) rings[r.up]!.holes.push(r.ids);
  });
  const out: number[] = [];
  for (const r of rings) {
    if (r.depth % 2) continue;
    const list = [r.ids, ...r.holes];
    const ids = list.flat();
    const starts: number[] = [];
    let at = 0;
    for (const l of list) {
      starts.push(at);
      at += l.length;
    }
    const tri = earcut(ids.flatMap((i) => p[i]!), starts.slice(1), 2).map((i) => ids[i]!);
    const want = list.reduce((s, l) => s + (l === r.ids ? 1 : -1) * twice(l, p), 0);
    let got = 0;
    for (let k = 0; k < tri.length; k += 3) got += twice(tri.slice(k, k + 3), p);
    // 점들은 tol까지 어림이라 둘레만큼은 어긋날 수 있다
    const around = list.reduce((s, l) => l.reduce((n, i, k) => n + Math.hypot(p[i]![0] - p[l[(k + 1) % l.length]!]![0], p[i]![1] - p[l[(k + 1) % l.length]!]![1]), s), 0);
    if (Math.abs(got - want) > 1e-6 * r.size + 2 * tol * around) return null;
    for (const i of whole(tri, list, p, tol)) out.push(i);
  }
  return out;
}

/**
 * earcut은 한 줄에 놓인 점을 뺀다(고리의 변 위든, 구멍을 잇는 변 위든). 맞은편이 없는 변 가운데 고리의 변이 아닌 것을 그 위에 놓인 점들로 나눈다
 * (옆면은 그 점에서 나뉘어 있어, 빼면 맞닿은 변이 서로 달라 닫힌 입체가 되지 않는다)
 */
function whole(tri: readonly number[], loops: readonly number[][], p: readonly P2[], tol: number): number[] {
  const way = (a: number, b: number): number => a * 0x4000000 + b;
  const rim = new Set(loops.flatMap((l) => l.map((i, k) => edgeKey(i, l[(k + 1) % l.length]!))));
  const has = new Set<number>();
  for (let k = 0; k < tri.length; k += 3) for (let j = 0; j < 3; j++) has.add(way(tri[k + j]!, tri[k + ((j + 1) % 3)]!));
  const on = onEdge(loops.flat(), p, tol);
  const out: number[] = [];
  const todo: V3[] = [];
  for (let k = 0; k < tri.length; k += 3) todo.push([tri[k]!, tri[k + 1]!, tri[k + 2]!]);
  for (let t = todo.pop(); t; t = todo.pop()) {
    let split = false;
    for (let j = 0; j < 3 && !split; j++) {
      const [a, b, c] = [t[j]!, t[(j + 1) % 3]!, t[(j + 2) % 3]!];
      const chain = rim.has(edgeKey(a, b)) || has.has(way(b, a)) ? [] : on(a, b);
      if (!chain.length) continue;
      split = true;
      [a, ...chain].forEach((i, k) => {
        const to = chain[k] ?? b;
        todo.push([i, to, c]);
        for (const e of [way(i, to), way(to, c), way(c, i)]) has.add(e);
      });
    }
    if (!split) out.push(...t);
  }
  return out;
}

/** 자르는 동안의 선 묶음: 선분마다 두 점(묶음 원점 기준)과 색 */
interface Wire {
  src: LineSet3d;
  changed: boolean;
  slices: { node: number; pos: number[]; colors: number[] }[];
}

export interface CutResult {
  scene: Scene3d;
  scope: MeshScope;
  /** 닫힌 입체가 아니라 잘린 자리를 막지 않은 그룹·컴포넌트 수 */
  open: number;
}

/** 범위(scope)를 그 안의 단면(scope.cuts)으로 자른다. name: 막은 면의 이름(화면 언어) */
export function cutScene(scene: Scene3d, scope: MeshScope, name = '잘린 면'): CutResult {
  checkScope(scene, scope);
  const t = runTree(scene);
  const nm = scene.meshes.length;
  /** 584차: 자른 자리의 좌표도 받은 장면과 같은 꼴로 */
  const Pos = nm ? kindOf(scene.meshes[0]!.positions) : Float32Array;
  const own = pieces(scene, t, scope.parts);
  const sheets = new Map<number, Sheet>();
  const wires = new Map<number, Wire>();
  for (const [item, list] of own) {
    if (item < nm) sheets.set(item, sheetOf({ ...scene.meshes[item]! }, list));
    else {
      const src = scene.lines[item - nm]!;
      const take = (a: Float32Array | undefined, st: number, r: { start: number; count: number }): number[] => (a ? Array.from(a.subarray(st * r.start, st * (r.start + r.count))) : []);
      wires.set(item, { src, changed: false, slices: list.map((r) => ({ node: r.node, pos: take(src.positions, 6, r), colors: take(src.colors as Float32Array | undefined, 8, r) })) });
    }
  }

  // 막을 수 있는 입체: 그룹 하나에 바로 든 닫힌 면이 모두 범위에 든 것(나무가 없으면 해석기의 닫힌 묶음째)
  const solidOf = (m: Mesh3d, node: number): string | null => (m.capGroup === undefined ? null : t ? String(node) : m.capGroup);
  const missing = new Map<string, number>();
  const count = (list: ReadonlyMap<number, { node: number; count: number }[]>, sign: number): void => {
    for (const [item, rs] of list) if (item < nm) for (const r of rs) {
      const k = solidOf(scene.meshes[item]!, r.node);
      if (k !== null) missing.set(k, (missing.get(k) ?? 0) + sign * r.count);
    }
  };
  count(pieces(scene, t, scene.meshes.flatMap((m, i): MeshScope['parts'] => (m.capGroup === undefined ? [] : [[i, null]]))), 1);
  count(own, -1);
  const solidKey = (m: Mesh3d, node: number): string | null => {
    const k = solidOf(m, node);
    return k !== null && missing.get(k) === 0 ? k : null;
  };

  // 평면에 놓였다고 볼 거리
  const eps = snapOf(scene, [...sheets.values()].map((s) => s.mesh));

  const caps = new Map<string, Sheet>();
  const rimWires = new Map<string, Wire>();
  const open = new Set<string>();
  /** 뒤 단면이 다시 자른 입체 */
  const again = new Set<string>();
  const all = readTree(scene);
  for (const [nth, cut] of (scope.cuts ?? []).entries()) {
    const size = Math.hypot(...cut.normal);
    const n = cut.normal.map((v) => v / size) as V3;
    const off = cut.offset / size;
    const dist = (p: V3): number => n[0] * p[0] + n[1] * p[1] + n[2] * p[2] - off;
    const side = (d: number): number => (d > eps ? 1 : d < -eps ? -1 : 0);
    // 평면의 두 축(u × v = 법선)
    const e: V3 = Math.abs(n[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0];
    const u0: V3 = [n[1] * e[2] - n[2] * e[1], n[2] * e[0] - n[0] * e[2], n[0] * e[1] - n[1] * e[0]];
    const ul = Math.hypot(...u0);
    const u = u0.map((v) => v / ul) as V3;
    const v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
    const flat = (p: V3): P2 => [u[0] * p[0] + u[1] * p[1] + u[2] * p[2], v[0] * p[0] + v[1] * p[1] + v[2] * p[2]];
    // 자르는 곳: 모형 단면은 모두, 그룹 안 단면은 그 노드와 안쪽(구간을 버린 큰 나무는 따로 나눈 항목째 — 화면과 같다)
    let reach: (item: number, node: number) => boolean = () => true;
    if (cut.node >= 0) {
      if (t) {
        const within = new Uint8Array(t.count);
        for (let i = cut.node; i < t.count; i++) within[i] = i === cut.node || (t.parent[i]! >= 0 && within[t.parent[i]!]) ? 1 : 0;
        reach = (_, node) => node >= 0 && within[node] === 1;
      } else {
        const ids = new Set(all && isSplit(all, cut.node) ? nodeItemIds(all, scene, cut.node) : []);
        reach = (item) => ids.has((scene.meshes[item] ?? scene.lines[item - nm])?.id ?? '');
      }
    }

    const rims = new Map<string, Rim>();
    const rimOf = (m: Mesh3d, node: number, solid: string | null): Rim => {
      const key = solid ?? `open ${node}`;
      let r = rims.get(key);
      if (!r) rims.set(key, (r = { node, solid: solid !== null, color: m.color, origin: m.origin, weld: new Weld(eps), edges: new Map(), cuts: [], touch: new Set(), flats: [] }));
      return r;
    };

    // ── 면 ──
    const slab = (sheet: Sheet, slice: Slice, solid: string | null): void => {
      const { tri } = slice;
      const out: number[] = [];
      const made = new Map<number, number>();
      const id = (r: Rim, i: number): number => {
        const p = sheet.at(i);
        return r.weld.id(flat(p), p);
      };
      /** 평면을 지나는 변 위의 점: 어느 쪽 삼각형에서 셈하든 같은 점이 되게 좌표가 앞선 끝에서 잰다 */
      const cross = (i: number, j: number): number => {
        const key = Math.min(i, j) * 0x4000000 + Math.max(i, j);
        let k = made.get(key);
        if (k === undefined) {
          const a = sheet.at(i), b = sheet.at(j);
          const c = [0, 1, 2].find((x) => a[x] !== b[x]) ?? 0;
          const [p, q, f, g] = a[c]! <= b[c]! ? [a, b, i, j] : [b, a, j, i];
          const s = dist(p);
          made.set(key, (k = sheet.mix(f, g, s / (s - dist(q)))));
        }
        return k;
      };
      let changed = false;
      for (let k = 0; k < tri.length; k += 3) {
        const c = [tri[k]!, tri[k + 1]!, tri[k + 2]!] as [number, number, number];
        const s = c.map((i) => side(dist(sheet.at(i))));
        const hi = Math.max(...s), lo = Math.min(...s);
        if (hi < 0) {
          out.push(...c);
          continue;
        }
        if (lo >= 0) {
          if (hi === 0) {
            const r = solid === null ? null : rimOf(sheet.mesh, slice.node, solid);
            if (r) {
              r.flats.push({ slice, tri: c, ids: c.map((i) => id(r, i)) as [number, number, number] });
              changed = true;
            } else out.push(...c);
          } else changed = true;
          continue;
        }
        const poly: number[] = [];
        const on: number[] = [];
        for (let j = 0; j < 3; j++) {
          const [a, b, sa, sb] = [c[j]!, c[(j + 1) % 3]!, s[j]!, s[(j + 1) % 3]!];
          if (sa <= 0) {
            if (!sa) on.push(poly.length);
            poly.push(a);
          }
          if (sa * sb < 0) {
            on.push(poly.length);
            poly.push(cross(a, b));
          }
        }
        for (let j = 2; j < poly.length; j++) out.push(poly[0]!, poly[j - 1]!, poly[j]!);
        if (hi > 0) changed = true;
        if (on.length !== 2) continue;
        // 평면 위에 놓인 변(남은 조각이 도는 방향)
        const [x, y] = on[1]! - on[0]! === 1 ? [on[0]!, on[1]!] : [on[1]!, on[0]!];
        const r = rimOf(sheet.mesh, slice.node, solid);
        const [a, b] = [id(r, poly[x]!), id(r, poly[y]!)];
        if (a === b) continue;
        r.touch.add(edgeKey(a, b));
        if (hi > 0) r.cuts.push([a, b]);
        toggle(r, a, b);
      }
      if (!changed) return;
      sheet.changed = true;
      slice.tri = out;
    };
    for (const [item, sheet] of sheets) for (const slice of sheet.slices) if (reach(item, slice.node)) slab(sheet, slice, solidKey(sheet.mesh, slice.node));
    // 앞 단면이 막은 면도 그 입체의 면이다
    for (const sheet of caps.values()) for (const slice of sheet.slices) if (reach(-1, slice.node)) slab(sheet, slice, (slice as CapSlice).solid);

    // ── 잘린 자리 막기 ──
    for (const [key, r] of rims) {
      if (!r.solid) {
        if (r.cuts.length) open.add(String(r.node));
        continue;
      }
      const p = r.weld.p;
      keepFlats(r);
      if (nth) {
        settle(r);
        again.add(key);
      }
      const edges = [...r.edges.values()];
      const loops = trace(edges, p);
      if (!loops) {
        open.add(String(r.node));
        continue;
      }
      const tri = fill(loops, p, eps);
      if (!tri) open.add(String(r.node));
      if (!tri?.length) continue;
      // 남은 면이 도는 방향의 반대로 감아야 이어진다(바깥을 보는 입체면 막은 면은 버린 쪽을 본다)
      const turn = edges.reduce((s, [a, b]) => s + area2(p[a]!, p[b]!), 0);
      const mine = tri.reduce((s, _, k) => (k % 3 ? s : s + area2(p[tri[k]!]!, p[tri[k + 1]!]!) + area2(p[tri[k + 1]!]!, p[tri[k + 2]!]!) + area2(p[tri[k + 2]!]!, p[tri[k]!]!)), 0);
      const flip = turn * mine > 0;
      const sheet = capSheet(caps, r, name, Pos);
      const at = new Map<number, number>();
      const id = (i: number): number => {
        let x = at.get(i);
        if (x === undefined) at.set(i, (x = sheet.put(r.weld.world[i]!)));
        return x;
      };
      const out: number[] = [];
      for (let k = 0; k < tri.length; k += 3) out.push(id(tri[k]!), id(tri[k + (flip ? 2 : 1)]!), id(tri[k + (flip ? 1 : 2)]!));
      sheet.slices.push({ node: r.node, tri: out, solid: key } as CapSlice);
    }
    if (!scope.edges) continue;

    // ── 모서리 선 ──
    const drawn = new Map<Rim, Set<number>>();
    const sweep = (pos: ArrayLike<number>, colors: ArrayLike<number>, o: V3, node: number): { pos: number[]; colors: number[]; changed: boolean } => {
      const out: number[] = [];
      const cols: number[] = [];
      let changed = false;
      const solid = t && missing.get(String(node)) === 0;
      const r = solid ? rims.get(String(node)) : undefined;
      for (let k = 0; 6 * k + 5 < pos.length; k++) {
        const a: V3 = [pos[6 * k]! + o[0], pos[6 * k + 1]! + o[1], pos[6 * k + 2]! + o[2]];
        const b: V3 = [pos[6 * k + 3]! + o[0], pos[6 * k + 4]! + o[1], pos[6 * k + 5]! + o[2]];
        const [da, db] = [dist(a), dist(b)];
        const [sa, sb] = [side(da), side(db)];
        const line = Array.from({ length: 6 }, (_, c) => pos[6 * k + c]!);
        if (!sa && !sb) {
          // 평면에 놓인 모서리: 입체의 것이면 남은 면에 붙은 것만
          const at = r ? edgeKey(r.weld.id(flat(a), a), r.weld.id(flat(b), b)) : 0;
          if (solid && !r?.touch.has(at)) {
            changed = true;
            continue;
          }
          if (r) drawn.set(r, (drawn.get(r) ?? new Set()).add(at));
        } else if (sa >= 0 && sb >= 0) {
          changed = true;
          continue;
        } else if (sa * sb < 0) {
          const f = da / (da - db);
          for (let c = 0; c < 3; c++) line[(sa > 0 ? 0 : 3) + c] = a[c]! + (b[c]! - a[c]!) * f - o[c]!;
          changed = true;
        }
        out.push(...line);
        for (let c = 0; c < 8 && colors.length; c++) cols.push(colors[8 * k + c]!);
      }
      return { pos: out, colors: cols, changed };
    };
    for (const [item, w] of [...wires, ...[...rimWires.values()].map((x) => [-1, x] as const)])
      for (const s of w.slices) {
        if (!reach(item, s.node)) continue;
        const { pos, colors, changed } = sweep(s.pos, s.colors, w.src.origin ?? [0, 0, 0], s.node);
        if (changed) [s.pos, s.colors, w.changed] = [pos, colors, true];
      }
    // 카메라를 보는 것의 모서리는 그물에 실려 있다
    for (const [item, sheet] of sheets) {
      const edges = sheet.mesh.edges;
      if (!edges?.length || !reach(item, all?.itemOwner[item] ?? -1)) continue;
      const { pos, changed } = sweep(edges, [], sheet.origin, -2);
      if (changed) [sheet.mesh.edges, sheet.changed] = [Float32Array.from(pos), true];
    }
    for (const r of rims.values()) {
      const list = (r.solid ? [...r.edges.values()] : r.cuts).filter(([a, b]) => !drawn.get(r)?.has(edgeKey(a, b)));
      if (!list.length) continue;
      const key = String(r.origin);
      let w = rimWires.get(key);
      if (!w) rimWires.set(key, (w = { src: { id: `skp-edges-cut-${rimWires.size}`, positions: new Pos(0), color: EDGE_COLOR, ...(r.origin ? { origin: r.origin } : {}) }, changed: true, slices: [] }));
      w.slices.push({ node: r.node, pos: list.flatMap(([a, b]) => [a, b].flatMap((i) => r.weld.world[i]!.map((x, c) => x - (r.origin?.[c] ?? 0)))), colors: [] });
    }
  }

  if (again.size) {
    const bodies = new Map<string, [Sheet, Slice][]>();
    const add = (sheet: Sheet, slice: Slice, k: string | null): void => {
      if (k === null || !again.has(k)) return;
      const l = bodies.get(k);
      if (l) l.push([sheet, slice]);
      else bodies.set(k, [[sheet, slice]]);
    };
    for (const sheet of sheets.values()) for (const slice of sheet.slices) add(sheet, slice, solidKey(sheet.mesh, slice.node));
    for (const sheet of caps.values()) for (const slice of sheet.slices) add(sheet, slice, (slice as CapSlice).solid);
    for (const l of bodies.values()) mend(l, eps);
  }

  const madeLine = (w: Wire): Made<LineSet3d> => {
    const colors = w.slices.flatMap((s) => s.colors);
    return { item: { ...w.src, positions: Pos.from(w.slices.flatMap((s) => s.pos)), ...(colors.length ? { colors: Float32Array.from(colors) } : {}) }, runs: w.slices.map((s) => ({ node: s.node, count: s.pos.length / 6 })) };
  };
  const made = rebuild(scene, scope.parts, {
    mesh: new Map([...sheets].filter(([, s]) => s.changed).map(([i, s]) => [i, madeOf(s)])),
    line: new Map([...wires].filter(([, w]) => w.changed).map(([i, w]) => [i, madeLine(w)])),
    more: [...caps.values()].map(madeOf),
    moreLines: [...rimWires.values()].map(madeLine),
  });
  // 막은 면의 재질 이름(GLB)
  const stats = [...((scene.meta?.materialStats ?? []) as SkpMaterialStat[]), ...[...caps.values()].map(({ mesh: m }): SkpMaterialStat => ({ name, color: [...m.color!], textured: false, faces: 0, area: 0, meshIds: [m.id] }))];
  made.scene.meta = { ...made.scene.meta, materialStats: stats };
  const { meshes } = made.scene;
  return { scene: made.scene, scope: { ...scope, parts: made.parts, meshes: meshes.length, triangles: meshes.reduce((s, m) => s + Math.floor((m.indices?.length ?? m.positions.length / 3) / 3), 0) }, open: open.size };
}

/**
 * 562차: 한 입체의 삼각형 가운데 맞은편이 없는 변을, 그 위에 놓인 다른 짝 없는 변의 끝점에서 나눈다. 새 점은 맞은편의 점과 똑같은 자리다(모양은 그대로).
 * 두 번 잘려 끝자리만 다른 점(tol 안)도 한 값으로 맞추고, 그래서 두 꼭짓점이 같아진 삼각형은 뺀다 — STL은 점을 값으로만 잇는다.
 * 짝 없는 변은 두 단면이 만난 줄 위에만 있어 볼 점이 적다. 점은 세 축으로 늘어놓고 변마다 가장 긴 축에서 그 변의 구간만 본다
 */
function mend(body: readonly [Sheet, Slice][], tol: number): void {
  const grid = new Grid(4 * tol);
  const spot: V3[] = [];
  const ids = body.map(([sheet]) => ({ sheet, at: new Map<number, number>() }));
  const id = (n: number, i: number): number => {
    const { sheet, at } = ids[n]!;
    let k = at.get(i);
    if (k === undefined) {
      const p = sheet.at(i);
      k = grid.near(...p, tol);
      if (k < 0) {
        k = grid.add(...p);
        spot.push(p);
      }
      at.set(i, k);
    }
    return k;
  };
  /** 홀수 번 나온 변(면의 앞뒤가 섞인 입체에서도 짝 없는 변만 남는다) */
  const net = new Set<number>();
  body.forEach(([, { tri }], n) => {
    for (let k = 0; k < tri.length; k++) {
      const [a, b] = [id(n, tri[k]!), id(n, tri[k % 3 === 2 ? k - 2 : k + 1]!)];
      if (a !== b && !net.delete(edgeKey(a, b))) net.add(edgeKey(a, b));
    }
  });
  /** 끝자리까지 맞춘 꼭짓점 */
  const same = body.map(() => new Map<number, number>());
  const exact = (n: number, i: number): number => {
    let v = same[n]!.get(i);
    if (v === undefined) {
      const { sheet, at } = ids[n]!;
      const p = sheet.at(i);
      const k = at.get(i)!;
      v = spot[k]!.every((x, c) => x === p[c]) ? i : sheet.mix(i, i, 0, spot[k]);
      at.set(v, k);
      same[n]!.set(i, v).set(v, v);
    }
    return v;
  };
  const ends = [...new Set([...net].flatMap((e) => [Math.floor(e / 0x4000000), e % 0x4000000]))];
  const sorted = [0, 1, 2].map((c) => [...ends].sort((i, j) => spot[i]![c]! - spot[j]![c]!));
  /** a → b 위에 놓인 점들(a에서 가까운 차례) */
  const on = (a: number, b: number): [number, number][] => {
    const [p, q] = [spot[a]!, spot[b]!];
    const d = q.map((v, c) => v - p[c]!) as V3;
    const l = Math.hypot(...d);
    const c = d.reduce((m, v, i) => (Math.abs(v) > Math.abs(d[m]!) ? i : m), 0);
    const [from, to] = [Math.min(p[c]!, q[c]!), Math.max(p[c]!, q[c]!)];
    const list = sorted[c]!;
    let k = 0;
    for (let hi = list.length; k < hi; ) {
      const m = (k + hi) >> 1;
      if (spot[list[m]!]![c]! < from) k = m + 1;
      else hi = m;
    }
    const out: [number, number][] = [];
    for (; k < list.length && spot[list[k]!]![c]! <= to; k++) {
      const i = list[k]!;
      const w = spot[i]!.map((v, x) => v - p[x]!) as V3;
      const t = (w[0] * d[0] + w[1] * d[1] + w[2] * d[2]) / (l * l);
      if (i !== a && i !== b && t > 0 && t < 1 && Math.hypot(...w.map((v, x) => v - t * d[x]!)) <= 2 * tol) out.push([i, t]);
    }
    return out.sort((x, y) => x[1] - y[1]);
  };
  body.forEach(([sheet, slice], n) => {
    const { tri } = slice;
    const out: number[] = [];
    let changed = false;
    for (let k = 0; k < tri.length; k += 3) {
      const was: V3 = [tri[k]!, tri[k + 1]!, tri[k + 2]!];
      const [p, q, r] = was.map((i) => id(n, i));
      if (p === q || q === r || r === p) {
        changed = true;
        continue;
      }
      const todo: V3[] = [was.map((i) => exact(n, i)) as V3];
      changed ||= todo[0]!.some((v, i) => v !== was[i]);
      for (let t = todo.pop(); t; t = todo.pop()) {
        let split = false;
        for (let j = 0; j < 3 && !split; j++) {
          const [a, b, c] = [t[j]!, t[(j + 1) % 3]!, t[(j + 2) % 3]!];
          const [x, y] = [id(n, a), id(n, b)];
          const chain = x !== y && net.has(edgeKey(x, y)) ? on(x, y) : [];
          if (!chain.length) continue;
          split = changed = true;
          const made = chain.map(([i, s]) => {
            const v = sheet.mix(a, b, s, spot[i]!);
            ids[n]!.at.set(v, i);
            return v;
          });
          [a, ...made].forEach((i, m) => todo.push([i, made[m] ?? b, c]));
        }
        if (!split) out.push(...t);
      }
    }
    if (!changed) return;
    slice.tri = out;
    sheet.changed = true;
  });
}

interface CapSlice extends Slice {
  solid: string;
}

/** 막은 면을 모을 그물(입체의 색과 묶음 원점마다 하나) */
function capSheet(caps: Map<string, Sheet>, r: Rim, name: string, Pos: Float32ArrayConstructor): Sheet {
  const key = `${r.color}|${r.origin}`;
  let s = caps.get(key);
  if (!s) {
    const mesh: Mesh3d = { id: `skp-cut-${caps.size}`, name, positions: new Pos(0), indices: new Uint32Array(0), color: [...r.color], doubleSided: true, ...(r.origin ? { origin: r.origin } : {}) };
    caps.set(key, (s = new Sheet(mesh, [])));
    s.changed = true;
  }
  return s;
}

/**
 * 평면에 딱 놓인 삼각형 가운데 남는 쪽 입체의 것만 남긴다. 남은 조각이 평면에 닿은 테두리의 안쪽이면 그 입체의 끝 면이다(면의 앞뒤에 기대지 않는다 —
 * SketchUp은 뒤집힌 면이 섞여도 입체로 본다). 이어진 삼각형은 한 번만 본다. 남긴 면은 테두리에서 빼, 막을 자리가 아니게 한다
 */
function keepFlats(r: Rim): void {
  if (!r.flats.length) return;
  const up = r.flats.map((_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  const first = new Map<number, number>();
  r.flats.forEach(({ ids }, i) => {
    for (let j = 0; j < 3; j++) {
      const k = edgeKey(ids[j]!, ids[(j + 1) % 3]!);
      if (r.edges.has(k)) continue;
      const was = first.get(k);
      if (was === undefined) first.set(k, i);
      else up[root(i)] = root(was);
    }
  });
  const p = r.weld.p;
  const size = (ids: readonly number[]): number => twice(ids, p);
  const best = new Map<number, number>();
  r.flats.forEach(({ ids }, i) => {
    const k = root(i);
    const b = best.get(k);
    if (b === undefined || size(ids) > size(r.flats[b]!.ids)) best.set(k, i);
  });
  const segs = [...r.edges.values()].map(([a, b]) => [p[a]!, p[b]!] as const);
  const keep = new Set<number>();
  for (const [k, i] of best) {
    const c = r.flats[i]!.ids.map((x) => p[x]!) as [P2, P2, P2];
    // 넓이가 없는 것(한 줄에 놓인 세 점)은 안팎을 가릴 수 없고, 남기면 막을 수 없는 틈이 된다
    const long = c.reduce((l, a, j) => Math.max(l, Math.hypot(a[0] - c[(j + 1) % 3]![0], a[1] - c[(j + 1) % 3]![1])), 0);
    if (size(r.flats[i]!.ids) <= 2 * r.weld.tol * long) continue;
    if (inside([(c[0][0] + c[1][0] + c[2][0]) / 3, (c[0][1] + c[1][1] + c[2][1]) / 3], segs)) keep.add(k);
  }
  r.flats.forEach(({ slice, tri, ids }, i) => {
    if (!keep.has(root(i))) return;
    (slice.tri as number[]).push(...tri);
    for (let j = 0; j < 3; j++) {
      toggle(r, ids[j]!, ids[(j + 1) % 3]!);
      r.touch.add(edgeKey(ids[j]!, ids[(j + 1) % 3]!));
    }
  });
}
