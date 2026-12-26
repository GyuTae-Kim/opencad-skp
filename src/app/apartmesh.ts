/**
 * 589차: 조립 그림의 부품마다의 그물(순수 셈, DOM 없음) — 판 부품 목록의 부품 하나하나를 문서의 장면에서 떼어 낸 그물과 모서리, 떨어뜨리는 셈(convert/unmake.ts)에 줄 삼각형. apartview.ts가 쓴다.
 *
 * - 문서의 장면은 그대로 두고 사본을 만든다. 코어는 그물을 id로 옮기는데 문서의 그물은 재질마다 여러 부품을 한데 담고 있어, 부품마다 따로 있어야 옮길 수 있다
 * - 모서리는 노드로 된 부품이면 그 노드의 보이는 모서리, 한 그룹 안의 떨어진 덩이면 꺾인 변(plateglow.ts)이다
 * - 막힌 빈 데의 안쪽 벽은 그것을 품은 부품과 함께 움직인다
 * - 일의 양: 부품에 든 삼각형의 수. 부품마다 제 꼭짓점만 담는다
 */
import type { IndexRange } from 'opencad-viewer3d';
import type { Mesh3d } from 'opencad-viewer3d/types';
import type { Piece } from '../convert/unmake';
import type { SkpDoc } from './doc';
import { creases } from './plateglow';
import type { PlateList } from './protocol';
import { nodePath, nodeRanges } from './tree';
import { mmPerSceneUnit } from './units';

type V3 = [number, number, number];

/** 떼어 낸 부품 하나 */
export interface Apart {
  /** 목록의 줄(부품이 아닌 것은 −1) */
  row: number;
  /** 590차: 그 줄의 부품 가운데 몇째인가(0부터) — 이름표의 몇째, 「맞닿는 판과 구멍 맞춤」의 [몇째/모두]와 같은 차례(통째로 부품인 노드 다음에 노드의 일부) */
  nth: number;
  /** 문서의 그물마다 든 삼각형의 번호(작은 것부터) */
  from: { item: number; tris: Uint32Array }[];
  /** 문서의 모서리 묶음마다 든 선분의 구간. 노드로 된 부품이 아니면 null */
  lines: { item: number; ranges: IndexRange[] }[] | null;
  path: number[];
  /** 593차: 통째로 부품인 노드(노드의 일부면 −1) */
  node: number;
  /** 597차: 철물이라 목록에서 뺀 부품(row는 −1) */
  aside?: true;
}
/** 화면에 더하는 그물 하나와 그것이 온 데 */
export interface Copy {
  mesh: Mesh3d;
  piece: number;
  item: number;
  /** 그물의 삼각형 → 문서의 그물의 삼각형 */
  tris: Uint32Array;
}

/** 더한 그물의 id 머리 */
export const APART = 'apart-';

const trisOf = (l: readonly IndexRange[]): Uint32Array => {
  const ranges = [...l].sort((a, b) => a.start - b.start);
  const out = new Uint32Array(ranges.reduce((n, r) => n + r.count, 0));
  let k = 0;
  for (const { start, count } of ranges) for (let t = start; t < start + count; t++) out[k++] = t;
  return out;
};

/** 목록의 부품과 부품이 아닌 것을 하나씩 */
export function apartsOf(d: { readonly scene: SkpDoc['scene']; readonly tree: SkpDoc['tree'] }, list: Pick<PlateList, 'rows' | 'other'>): Apart[] {
  const { scene, tree: t } = d;
  const n = scene.meshes.length;
  const out: Apart[] = [];
  const voids: Apart[] = [];
  [...list.rows, ...list.other].forEach((r, k) => {
    const to = 'why' in r && r.why === 'void' ? voids : out;
    const row = k < list.rows.length ? k : -1;
    r.nodes.forEach((node, nth) => {
      if (!t) return;
      const all = [...nodeRanges(t, scene, node)].sort((a, b) => a[0] - b[0]);
      const from = all.flatMap(([item, l]) => (item < n ? [{ item, tris: trisOf(l) }] : []));
      if (from.length) to.push({ row, nth, from, lines: all.flatMap(([item, ranges]) => (item < n ? [] : [{ item, ranges }])), path: nodePath(t, node).slice(0, -1), node });
    });
    (r.bits ?? []).forEach(({ node, tris }, i) => {
      const by = new Map<number, IndexRange[]>();
      for (let k = 0; k < tris.length; k += 3) by.set(tris[k]!, [...(by.get(tris[k]!) ?? []), { start: tris[k + 1]!, count: tris[k + 2]! }]);
      to.push({ row, nth: r.nodes.length + i, from: [...by].map(([item, l]) => ({ item, tris: trisOf(l) })), lines: null, path: t && node >= 0 ? nodePath(t, node) : [], node: -1 });
    });
  });
  if (voids.length) {
    const boxes = out.map((a) => boxOf(d, a));
    for (const v of voids) {
      const b = boxOf(d, v);
      let [best, least] = [-1, Infinity];
      boxes.forEach((x, i) => {
        const size = (x.max[0] - x.min[0]) * (x.max[1] - x.min[1]) * (x.max[2] - x.min[2]);
        if (size < least && [0, 1, 2].every((c) => x.min[c]! <= b.min[c]! && x.max[c]! >= b.max[c]!)) [best, least] = [i, size];
      });
      if (best >= 0) out[best]!.from = [...out[best]!.from, ...v.from];
      else out.push(v);
    }
  }
  return out;
}

/** 삼각형마다 세 꼭짓점의 자리(장면 좌표)를 차례로 부른다 */
export function eachPoint(d: Pick<SkpDoc, 'scene'>, a: Pick<Apart, 'from'>, see: (x: number, y: number, z: number) => void, shown: (item: number) => boolean = () => true): void {
  for (const { item, tris } of a.from) {
    if (!shown(item)) continue;
    const { positions: P, indices: I, origin: o } = d.scene.meshes[item]!;
    const [x, y, z] = o ?? [0, 0, 0];
    for (const t of tris)
      for (let k = 3 * t; k < 3 * t + 3; k++) {
        const v = 3 * (I ? I[k]! : k);
        see(P[v]! + x, P[v + 1]! + y, P[v + 2]! + z);
      }
  }
}
export function boxOf(d: Pick<SkpDoc, 'scene'>, a: Pick<Apart, 'from'>): { min: V3; max: V3 } {
  const [min, max]: [V3, V3] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  eachPoint(d, a, (...p) => {
    for (let c = 0; c < 3; c++) {
      if (p[c]! < min[c]!) min[c] = p[c]!;
      if (p[c]! > max[c]!) max[c] = p[c]!;
    }
  });
  return { min, max };
}
/** 셈에 줄 삼각형(mm, base에서). shown: 지금 보이는 그물인가 */
export function pieceOf(d: Pick<SkpDoc, 'scene'>, a: Apart, base: readonly number[], shown?: (item: number) => boolean): Piece {
  const mm = mmPerSceneUnit(d.scene.units);
  const l = new Float64Array(9 * a.from.reduce((n, f) => n + (!shown || shown(f.item) ? f.tris.length : 0), 0));
  let k = 0;
  eachPoint(d, a, (x, y, z) => {
    l[k++] = (x - base[0]!) * mm;
    l[k++] = (y - base[1]!) * mm;
    l[k++] = (z - base[2]!) * mm;
  }, shown);
  return { tris: l, path: a.path };
}

/** 배열에서 그 꼭짓점들의 몫만 */
function some<A extends Float32Array | Int8Array | Int16Array | Uint16Array>(a: A, verts: readonly number[], count: number): A {
  const w = Math.round(a.length / count);
  const out = new (a.constructor as new (n: number) => A)(w * verts.length);
  verts.forEach((v, i) => {
    for (let c = 0; c < w; c++) out[w * i + c] = a[w * v + c]!;
  });
  return out;
}
/** 부품 하나의 그물들. 첫 그물이 모서리를 함께 쥔다 */
export function copiesOf(d: Pick<SkpDoc, 'scene'>, a: Apart, piece: number, shown: (item: number) => boolean = () => true): Copy[] {
  const { meshes, lines } = d.scene;
  const out = a.from.map(({ item, tris }, k): Copy => {
    const m = meshes[item]!;
    const at = new Map<number, number>();
    const verts: number[] = [];
    const indices = new Uint32Array(3 * tris.length);
    tris.forEach((t, i) => {
      for (let c = 0; c < 3; c++) {
        const v = m.indices ? m.indices[3 * t + c]! : 3 * t + c;
        let to = at.get(v);
        if (to === undefined) {
          at.set(v, (to = verts.length));
          verts.push(v);
        }
        indices[3 * i + c] = to;
      }
    });
    const n = m.positions.length / 3;
    // 617차: 워커가 다시 지은 장면의 좌표는 64비트다. 3D 보기는 32비트만 올린다: 전에는 크기를 바꾼 가구의 조립 그림이 비어 있었다
    const own = some(m.positions, verts, n);
    const mesh: Mesh3d = { ...m, id: `${APART}${piece}-${k}`, positions: own.BYTES_PER_ELEMENT > 4 ? Float32Array.from(own) : own, indices };
    for (const f of ['normals', 'colors', 'uvs', 'backUvs'] as const) if (m[f]) (mesh as unknown as Record<string, unknown>)[f] = some(m[f], verts, n);
    // 태그의 켜고 끔은 온 그물을 보고 맞춘다(apartview.ts cover)
    delete mesh.group;
    if (!m.billboard) delete mesh.edges;
    // 단면으로 자른 데는 부품마다 채운다
    if (m.capGroup !== undefined) mesh.capGroup = `${APART}${piece}`;
    return { mesh, piece, item, tris };
  });
  const first = out[0]!.mesh;
  if (first.billboard) return out;
  if (!a.lines) {
    const e = creases(a.from.map(({ item, tris }) => [meshes[item]!, runsOf(tris)] as const));
    if (e) first.edges = e.positions;
    return out;
  }
  const own = a.lines.filter(({ item }) => shown(item));
  const edges = new Float32Array(6 * own.reduce((s, { ranges }) => s + ranges.reduce((c, r) => c + r.count, 0), 0));
  let k = 0;
  for (const { item, ranges } of own) {
    const { positions: P, origin: o } = lines[item - meshes.length]!;
    const by = [0, 1, 2].map((c) => (o?.[c] ?? 0) - (first.origin?.[c] ?? 0));
    for (const { start, count } of ranges) for (let i = 6 * start; i < 6 * (start + count); i++) edges[k++] = P[i]! + by[i % 3]!;
  }
  if (edges.length) first.edges = edges;
  return out;
}

/** 번호들 → 이어진 구간들 */
export function runsOf(l: ArrayLike<number>): IndexRange[] {
  const out: IndexRange[] = [];
  for (let k = 0; k < l.length; k++) {
    const last = out.at(-1);
    if (last && last.start + last.count === l[k]!) last.count++;
    else out.push({ start: l[k]!, count: 1 });
  }
  return out;
}
/** 문서의 그물의 구간들 가운데 이 그물에 든 것(이 그물의 번호로) */
export function within(c: Pick<Copy, 'tris'>, ranges: readonly IndexRange[]): IndexRange[] {
  const { tris: l } = c;
  const first = (v: number): number => {
    let [lo, hi] = [0, l.length];
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (l[m]! < v) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  return ranges.flatMap(({ start, count }) => {
    const [a, b] = [first(start), first(start + count)];
    return b > a ? [{ start: a, count: b - a }] : [];
  });
}

/** 한 번에 도는 시간(ms). 그 사이마다 화면을 그린다. 592차: 숨은 탭은 브라우저가 기다림을 1초에 한 번으로 줄여 1초 걸릴 일이 1분 가까이 걸렸다. 그릴 화면이 없으니 길게 돈다 */
export const SLICE = [10, 250] as const;
/** 숨은 탭이면 1 */
const unseen = (): 0 | 1 => (globalThis.document?.hidden ? 1 : 0);
/** 조금씩 나눠 돈다. 그사이 그만둘 까닭이 생겼으면 undefined */
export async function pace<T>(steps: Generator<void, T>, alive: () => boolean): Promise<T | undefined> {
  let end = performance.now() + SLICE[unseen()];
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
    if (performance.now() < end) continue;
    await new Promise<void>((ok) => setTimeout(ok, 0));
    if (!alive()) return undefined;
    end = performance.now() + SLICE[unseen()];
  }
}
