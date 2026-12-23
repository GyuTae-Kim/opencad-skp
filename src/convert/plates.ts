/**
 * 563차: 판 부품 — 그룹·컴포넌트마다 판인지 보고, 같은 것끼리 묶어 길이·폭·두께와 윤곽을 낸다(순수 셈, DOM 없음). 구성 탭 옆 「판 부품」 탭이 부를 때만 받는 조각이다.
 *
 * - 부품: 제 면을 바로 가진 그룹·컴포넌트 하나. 안에 다른 그룹이 들었으면 그 안쪽 것이 따로 부품이다.
 *   564차: 한 그룹의 면이나 그룹에 넣지 않은 면이 떨어진 덩이(변도 꼭짓점도 함께 쓰지 않는 것) 여럿이면 덩이마다 부품이다. 맞닿아 변을 함께 쓰는 판은 나눌 근거가 없어 한 덩이로 본다.
 * - 판: 닫힌 한 덩이이고, 서로 나란한 넓은 두 면이 있고, 그 사이를 옆면이 막은 것. 나란한 방향이 여럿이면(상자) 가장 얇은 쪽이 두께다.
 *   옆면은 비스듬해도 된다(연귀·모깎기) — 다만 비스듬한 면이 두께의 1.2배보다 옆으로 넓으면 두께가 고르지 않은 것으로 본다. 윤곽은 가장 바깥이다.
 *   깎아 낸 몫이 절반을 넘거나(서랍 통·앵글), 폭이 두께에 가까운 막대·덩어리는 판이 아니다. 판이 아닌 것은 까닭마다 돌려준다(말없이 빼지 않는다).
 * - 홈과 막힌 구멍: 한쪽에서 보이는 바닥이 판의 겉면보다 낮은 곳. 깊이를 함께 낸다.
 * - 옆면 구멍(564차 — bores.ts): 곧은 옆면에서 안으로 난 둥근 구멍은 어느 변의 어디에 지름·깊이가 얼마인지 적고, DXF에는 위에서 본 네모로 따로 둔다(SIDE_앞면에서 가운데까지).
 * - 옆면 홈(566차 — slots.ts): 곧은 옆면에서 안으로 난 네모난 홈과 구멍도 어느 변의 어디에 길이·폭·깊이가 얼마인지 적고, DXF에는 위에서 본 네모로 둔다(SLOT_앞면에서 홈까지_W폭). 넓은 면으로도 트인 ㄴ자 턱은 그 면의 홈이다.
 *   그 밖의 것(기울어진 구멍, 끝이 둥근 홈 등)은 윤곽에 넣을 수 없어 있다는 것만 적는다.
 * - 같은 부품: 돌리고 뒤집어 포갰을 때 윤곽·구멍·홈(깊이와 어느 면인지)·옆면·재질이 모두 맞는 것. 거울로만 맞는 것은 다르다(어느 줄과 거울인지 적는다).
 *   관통 구멍뿐이고 앞뒤 재질이 같은 판은 뒤집으면 거울 모양이 되므로 거울로 놓아도 같은 부품이다. 막힌 구멍이나 앞뒤 재질이 다르면 갈린다.
 * - 셈의 양: 판정은 부품의 삼각형 수에 비례하고, 같은 것 찾기는 돌려도 그대로인 일곱 값(길이·폭·두께·부피/넓이·도는 반지름, 구멍과 홈이 가운데에서 떨어진 거리의 평균과 최댓값)의 칸으로 찾아
 *   그 칸의 것하고만 견준다(크기와 구멍 수가 같고 구멍 자리만 다른 판이 많아도 한 칸에 몰리지 않는다).
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import { readFaceIndex, triangleCount } from '../app/faces';
import type { MeshScope, PlateBit, PlateBore, PlateList, PlateLoop, PlateRow, PlateSlot, PlateWhy } from '../app/protocol';
import { nodeName, nodeTag, readTree, type TreeView } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';
import type { SkpMaterialStat } from '../scene';
import { type Bore, boresOf, partAt } from './bores';
import { depthName, type DxfLoop, type DxfText, type P2, slotLayer, wide } from './dxf';
import { areaOf, cached, dot, edgeKey, Faces, fileUnit, type Fit, fitCurve, type Frame, frameOf, gap, guessRounds, linesOf, type Lines, type Net, netOf, off, type Part, push, reachOf, type Ring, rings, rotate, roundOf, segsOf, type Tols, traced, Weld } from './outline';
import { pieces, runTree, type V3 } from './remesh';
import { type Flap, uncovered } from './seen';
import { type Slot, slotsOf } from './slots';

/** 한 높이로 볼 거리(mm): 좌표를 인치 소수 셋째 자리로 반올림하고 배율을 준 것까지 */
const LEVEL_MM = 0.1;
/** 같은 부품으로 볼 치수·자리의 차이(mm) */
const SAME_MM = 0.1;
/** 막대·덩어리: 폭이 두께의 이 배가 안 되는 것. 두꺼운 것(100 mm 넘음)은 더 넓어야 판이다 */
const WIDE = 1.5;
const THICK_MM = 100;
const THICK_WIDE = 5;
/** 비스듬한 옆면이 옆으로 나갈 수 있는 거리(두께의 배) */
const SLOPE = 1.2;

/** 견줄 자리 하나: 가운데에서의 자리와 아래 겉면에서의 높이. up: 어느 겉면 쪽을 보나(0 = 상관없음). weak: 거의 곧은 자리의 점이라 짝이 없어도 된다 */
interface Mark {
  p: P2;
  z: number;
  kind: string;
  size: number;
  up: -1 | 0 | 1;
  weak: boolean;
}
interface Plate {
  node: number;
  /** 노드의 일부이면(564차) 그 면들 */
  own?: readonly number[];
  size: V3;
  /** 부피 / 넓이 · 도는 반지름 */
  deep: number;
  spin: number;
  /** 구멍·홈의 가운데가 판의 가운데에서 떨어진 거리: 평균과 가장 먼 것(없으면 0) */
  far: [number, number];
  rings: Ring[];
  marks: Mark[];
  /** 겉면(보는 쪽, 반대쪽)과 옆면의 재질 번호 */
  mats: [string, string, string];
  holes: number;
  depths: number[];
  rough: number;
  guessed: number;
  /** 자리와 지름·깊이를 아는 옆면 구멍(564차) */
  bores: Bore[];
  /** 자리와 길이·폭·깊이를 아는 옆면의 네모난 홈·구멍(566차) */
  slots: Slot[];
  /** 그 밖에 옆면에 난 구멍·홈(hidden: 바깥 옆면에 닿지 않고 속에만 있다), 비스듬한 옆면 */
  side: boolean;
  hidden: boolean;
  slope: boolean;
}

type Edge2 = [a: P2, b: P2, loop: number];
/** 고리들의 변을 세로 칸에 나눠 담는다: 높이 lo~hi에 걸친 칸의 변들(점 하나는 제 칸의 변만 본다) */
function bandsOf(loops: readonly (readonly P2[])[]): (lo: number, hi?: number) => Edge2[][] {
  const edges: Edge2[] = loops.flatMap((l, i) => l.map((a, k): Edge2 => [a, l[(k + 1) % l.length]!, i]));
  let lo = Infinity, hi = -Infinity;
  for (const [a] of edges) [lo, hi] = [Math.min(lo, a[1]), Math.max(hi, a[1])];
  const n = Math.max(1, Math.min(4096, edges.length));
  const step = (hi - lo) / n || 1;
  const bin = (y: number): number => Math.max(0, Math.min(n - 1, Math.floor((y - lo) / step)));
  const bins = Array.from({ length: n }, (): Edge2[] => []);
  for (const e of edges) for (let i = bin(Math.min(e[0][1], e[1][1])); i <= bin(Math.max(e[0][1], e[1][1])); i++) bins[i]!.push(e);
  return (from, to = from) => bins.slice(bin(from), bin(to) + 1);
}
/** 점에서 오른쪽으로 그은 줄이 변을 지나나 */
const passes = ([a, b]: Edge2, p: P2): boolean => a[1] > p[1] !== b[1] > p[1] && p[0] < a[0] + ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]);
/** 고리들로 두른 자리에 점이 드나 */
function insideOf(loops: readonly (readonly P2[])[]): (p: P2, slack?: number) => boolean {
  const near = bandsOf(loops);
  return (p, slack = 0) => {
    let on = false;
    for (const e of near(p[1])[0]!) if (passes(e, p)) on = !on;
    if (on || !slack) return on;
    for (const l of near(p[1] - slack, p[1] + slack))
      for (const [a, b] of l) {
        const l = gap(a, b);
        const t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (l * l))) : 0;
        if (Math.hypot(a[0] + t * (b[0] - a[0]) - p[0], a[1] + t * (b[1] - a[1]) - p[1]) <= slack) return true;
      }
    return false;
  };
}
/** 점이 든 고리의 번호(없으면 -1). 고리끼리는 겹치지 않는다 */
function holderOf(loops: readonly (readonly P2[])[]): (p: P2) => number {
  const near = bandsOf(loops);
  return (p) => {
    const on = new Set<number>();
    for (const e of near(p[1])[0]!) if (passes(e, p) && !on.delete(e[2])) on.add(e[2]);
    return [...on][0] ?? -1;
  };
}

/** 꼭짓점을 하나라도 함께 쓰는 면끼리 모은 덩이들(면 차례)과, 그 덩이의 원·호만 가진 그물 */
function lumps(net: Net, list: readonly number[]): { list: readonly number[]; net: Net }[] {
  const up = list.map((_, i) => i);
  const find = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  const at = new Map<number, number>();
  list.forEach((f, i) => {
    for (const v of net.rim.get(f)!) {
      const j = at.get(v);
      if (j === undefined) at.set(v, i);
      else {
        const [a, b] = [find(i), find(j)];
        if (a !== b) up[Math.max(a, b)] = Math.min(a, b);
      }
    }
  });
  const by = new Map<number, number[]>();
  list.forEach((f, i) => push(by, find(i), f));
  if (by.size < 2) return [{ list, net }];
  const curves = new Map<number, number[][]>();
  for (const segs of net.curves) {
    const i = at.get(segs[0]!);
    if (i === undefined) continue;
    const l = curves.get(find(i));
    if (l) l.push(segs);
    else curves.set(find(i), [segs]);
  }
  return [...by].map(([k, l]) => {
    const mine = curves.get(k) ?? [];
    const curve = new Map<number, number>();
    mine.forEach((segs, c) => {
      for (let i = 0; i < segs.length; i += 2) curve.set(edgeKey(segs[i]!, segs[i + 1]!), c);
    });
    return { list: l, net: { ...net, curve, curves: mine } };
  });
}

/** 면마다 바깥을 보는 쪽(+1·−1)을 이웃과 맞춘다. 닫히지 않았으면 그 까닭 */
function outward(faces: Faces, net: Net, list: readonly number[], tol: number): Map<number, number> | PlateWhy {
  const sign = new Map<number, number>();
  const heading = new Map<number, Map<number, number>>();
  let around = 0;
  for (const f of list) {
    const rim = net.rim.get(f)!;
    const m = new Map<number, number>();
    for (let k = 0; k < rim.length; k += 2) {
      m.set(edgeKey(rim[k]!, rim[k + 1]!), rim[k]! < rim[k + 1]! ? 1 : -1);
      const [p, q] = [net.weld.p[rim[k]!]!, net.weld.p[rim[k + 1]!]!];
      around += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    }
    heading.set(f, m);
  }
  sign.set(list[0]!, 1);
  for (const f of sign.keys())
    for (const [k, way] of heading.get(f)!) {
      const at = net.at.get(k)!;
      if (at.length !== 2) continue;
      const g = at[0] === f ? at[1]! : at[0]!;
      if (!sign.has(g)) sign.set(g, heading.get(g)!.get(k) === way ? -sign.get(f)! : sign.get(f)!);
    }
  // 변으로 이어지지 않은 면이 남았다(꼭짓점만 닿았거나 변 하나에 면이 셋 이상)
  if (sign.size < list.length) return 'open';
  // 닫힌 입체면 넓이 벡터의 합이 0이고, 세 축으로 센 부피가 서로 같다
  const o = faces.c[list[0]!]!;
  const sum: V3 = [0, 0, 0], vol: V3 = [0, 0, 0];
  let area = 0;
  for (const f of list) {
    const a = sign.get(f)! * faces.area[f]!;
    area += faces.area[f]!;
    for (let k = 0; k < 3; k++) {
      sum[k]! += a * faces.n[f]![k]!;
      vol[k]! += a * faces.n[f]![k]! * (faces.c[f]![k]! - o[k]!);
    }
  }
  const slip = tol * around + 1e-6 * area;
  if (sum.some((v) => Math.abs(v) > slip)) return 'open';
  const v = (vol[0] + vol[1] + vol[2]) / 3;
  if (vol.some((x) => Math.abs(x - v) > 8 * tol * area)) return 'open';
  if (v < 0) for (const [f, s] of sign) sign.set(f, -s);
  return sign;
}

/** 재질 이름(그물마다 앞·뒤) */
function materialsOf(scene: Scene3d): { of: (item: number, back: boolean) => number; names: string[] } {
  const names = [''];
  const id = new Map<string, number>([['', 0], ['기본 재질', 0]]);
  const no = (s: string): number => {
    let i = id.get(s);
    if (i === undefined) id.set(s, (i = names.push(s) - 1));
    return i;
  };
  const front = new Map<string, number>(), back = new Map<string, number>();
  for (const s of (scene.meta?.materialStats ?? []) as SkpMaterialStat[]) {
    const behind = new Set(s.backMeshIds);
    for (const m of s.meshIds) (behind.has(m) ? back : front).set(m, no(s.name));
  }
  return { names, of: (item, b) => (b ? back : front).get(scene.meshes[item]!.id) ?? 0 };
}

/** 그 높이의 면들 → 고리(점은 평면에서 다시 하나로 본다) */
type Flat = { weld: Weld; q: (i: number) => P2; loops: number[][] };
/** 567차: 일부만 보이는 면의 보이는 조각들과, 자르기 전부터 있던 점들 */
interface Shown {
  bits: Map<number, P2[][]>;
  real: P2[];
}
/** 한쪽 겉면: 그 높이의 면, 거기서 보이는 낮은 바닥과 비스듬한 면, 보이는 넓이 */
interface Skin extends Shown {
  face: number[];
  floor: number[];
  bevel: number[];
  area: number;
}

class Board {
  readonly mm: number;
  /** 지금 보는 노드의 허용치 */
  private tols: Tols = { tol: 0, flatTol: 0, roundTol: 0 };
  constructor(
    readonly faces: Faces,
    readonly lines: Lines,
    readonly noise: ReadonlyMap<number, number>,
    readonly paint: ReturnType<typeof materialsOf>,
    readonly guess: boolean,
  ) {
    this.mm = mmPerSceneUnit(faces.scene.units);
  }

  /** 노드 하나(그룹에 넣지 않은 면은 -1)의 덩이마다 판인가. own: 노드의 일부이면 그 면들 */
  *of(node: number): Generator<{ own?: readonly number[]; made: Plate | PlateWhy }> {
    const { faces, lines, mm } = this;
    const n = this.noise.get(node)!;
    this.tols = { tol: Math.max(0.01 / mm, n), flatTol: Math.max(0.05 / mm, n), roundTol: Math.max(0.03 / mm, n) };
    const all = lumps(netOf(faces, lines, node, this.tols.tol), faces.byNode.get(node)!);
    for (const { list, net } of all) {
      const made = this.lump(node, net, list);
      if (node >= 0 && all.length < 2) yield { made };
      else yield { own: list, made: typeof made === 'string' ? made : { ...made, own: list } };
    }
  }

  private lump(node: number, net: Net, list: readonly number[]): Plate | PlateWhy {
    const { faces } = this;
    const sign = outward(faces, net, list, this.tols.tol);
    if (typeof sign === 'string') return sign;
    const size = [...list].sort((a, b) => faces.area[b]! - faces.area[a]!);
    const ways: V3[] = [];
    let why: PlateWhy | null = null;
    let best: Plate | null = null;
    for (const f of size) {
      const n = faces.n[f]!;
      if (ways.some((w) => Math.abs(dot(w, n)) > 0.9999)) continue;
      // 넓은 면은 큰 면 셋 안에 있다(홈으로 잘게 나뉜 겉면도)
      if (ways.push(n) > 3) break;
      const r = this.along(node, net, list, sign, n);
      if (typeof r === 'string') why ??= r;
      else if (!best || r.size[2] < best.size[2]) best = r;
    }
    // 가장 넓은 면 쪽으로는 판이 아니고 옆에서 봐야만 고른 것(쐐기·앵글): 넓은 쪽에서 본 까닭을 말한다
    return best && !(why && best.size[2] > best.size[1]) ? best : (why ?? 'open');
  }

  /** 두께가 n 방향인 판으로 본다 */
  private along(node: number, net: Net, list: readonly number[], sign: ReadonlyMap<number, number>, n: V3): Plate | PlateWhy {
    const { faces } = this;
    const o = faces.c[list[0]!]!;
    // 보는 쪽: 눕힌 것은 위, 세운 것은 앞, 옆을 보는 것은 오른쪽(562차 윤곽 저장과 같은 차례)
    const side = [n[2], -n[1], n[0]].find((v) => Math.abs(v) > 1e-3)!;
    const first = frameOf(side < 0 ? [-n[0], -n[1], -n[2]] : n, o);
    const r = this.look(node, net, list, sign, first);
    // 홈이 반대쪽에 더 많으면 뒤집어 본다 — 깎을 면이 위로 온다
    if (typeof r === 'string' || r.up >= r.down) return typeof r === 'string' ? r : r.plate;
    const over = this.look(node, net, list, sign, frameOf([-first.n[0], -first.n[1], -first.n[2]], o));
    return typeof over === 'string' ? r.plate : over.plate;
  }

  private look(node: number, net: Net, list: readonly number[], sign: ReadonlyMap<number, number>, frame: Frame): { plate: Plate; up: number; down: number } | PlateWhy {
    const { faces, mm, paint } = this;
    const { tol, roundTol } = this.tols;
    const level = Math.max(LEVEL_MM / mm, 4 * tol);
    const high = (p: V3): number => dot(frame.n, p) - dot(frame.n, frame.o);
    const z = cached3((i) => high(net.weld.p[i]!));
    const flat3 = cached((i) => frame.flat(net.weld.p[i]!));
    // 면을 가른다: 나란한 면 · 곧은 옆면 · 비스듬한 면
    const top: number[] = [], low: number[] = [], wall: number[] = [], sloped: number[] = [];
    const at = new Map<number, [number, number]>();
    let lo = Infinity, hi = -Infinity;
    for (const f of list) {
      let [a, b] = [Infinity, -Infinity];
      for (const v of net.rim.get(f)!) [a, b] = [Math.min(a, z(v)), Math.max(b, z(v))];
      at.set(f, [a, b]);
      [lo, hi] = [Math.min(lo, a), Math.max(hi, b)];
      const d = sign.get(f)! * dot(faces.n[f]!, frame.n);
      if (b - a <= level && Math.abs(d) > 0.7) (d > 0 ? top : low).push(f);
      else if (Math.abs(d) * (b - a) <= level) wall.push(f);
      else sloped.push(f);
    }
    const T = hi - lo;
    if (!(T > level)) return 'open';
    /** 비스듬하거나 휜 면이 까닭일 때 */
    const bad = (): PlateWhy => (sloped.some((f) => net.rim.get(f)!.some((v, k, l) => k % 2 === 0 && net.soft.has(edgeKey(v, l[k + 1]!)))) ? 'curved' : sloped.length ? 'sloped' : 'hollow');
    const mid = (f: number): number => (at.get(f)![0] + at.get(f)![1]) / 2;
    const up = (f: number): boolean => sign.get(f)! * dot(faces.n[f]!, frame.n) > 0;
    const cast = (f: number): number => faces.area[f]! * Math.abs(dot(faces.n[f]!, frame.n));
    const flaps = (fs: readonly number[]): Flap[] =>
      fs.flatMap((f) =>
        Array.from({ length: faces.count[f]! }, (_, k) => {
          const p = faces.tri(faces.item[f]!, faces.start[f]! + k).map(frame.flat);
          return { f, p: areaOf(p) < 0 ? p.reverse() : p };
        }).filter(({ p }) => areaOf(p) > 0),
      );
    /** 그 면의 평면이 평면 위의 자리 p에서 놓인 높이 */
    const lie = cached3((f) => {
      const [n, c] = [faces.n[f]!, frame.flat(faces.c[f]!)];
      const g = frame.flat([frame.o[0] + n[0], frame.o[1] + n[1], frame.o[2] + n[2]]);
      const d = dot(n, frame.n);
      return { c, g: [g[0] / d, g[1] / d] as P2, z: high(faces.c[f]!) };
    });
    const highAt = (f: number, p: P2): number => {
      const { c, g, z } = lie(f);
      return z - (p[0] - c[0]) * g[0] - (p[1] - c[1]) * g[1];
    };
    /** 겉면에서 보이지 않는 면(일부만 보이는 것도): 옆면의 구멍·홈이다 */
    const inner: number[] = [];
    const skin = (over: boolean): Skin | null => {
      const [flats, others] = over ? [top, low] : [low, top];
      const face = flats.filter((f) => (over ? hi - mid(f) : mid(f) - lo) <= level);
      if (!face.length) return null;
      const s: Skin = { face, floor: [], bevel: [], area: 0, bits: new Map(), real: [] };
      const floors = flats.filter((f) => (over ? hi - mid(f) : mid(f) - lo) > level);
      const rest = [...floors, ...sloped.filter((f) => up(f) === over)];
      // 덮을 수 있는 것: 반대쪽을 보는 면 가운데 반대쪽 겉면이 아닌 것. 없으면 모두 보인다
      const covers = rest.length ? [...others.filter((f) => (over ? mid(f) - lo : hi - mid(f)) > level), ...sloped.filter((f) => up(f) !== over)] : [];
      const sight = covers.length ? uncovered(flaps(rest), flaps(covers), (f, p) => (over ? highAt(f, p) : -highAt(f, p)), tol) : null;
      rest.forEach((f, k) => {
        const list = k < floors.length ? s.floor : s.bevel;
        const whole = cast(f);
        const [bits, hid] = [sight?.seen.get(f) ?? [], sight?.hid.get(f) ?? []];
        const shown = sight ? bits.reduce((n, p) => n + areaOf(p), 0) : whole;
        const slack = level * rimOf(net.rim.get(f)!, flat3);
        // 반올림한 좌표에서 가장자리가 조금 비어져 나온 것(폭이 허용치 안쪽)은 치지 않는다
        if (sight && shown <= slack && !this.broad(net, bits, level)) return void inner.push(f);
        list.push(f);
        if (!hid.length || (whole - shown <= slack && !this.broad(net, hid, level))) return;
        inner.push(f);
        s.bits.set(f, bits);
      });
      if (s.bits.size) s.real = [...new Set([...s.bits.keys(), ...covers].flatMap((f) => net.rim.get(f)!))].map(flat3);
      s.area = [...face, ...s.floor, ...s.bevel].reduce((n, f) => n + amount(s, f), 0);
      return s;
    };
    const amount = (s: Skin, f: number): number => s.bits.get(f)?.reduce((n, p) => n + areaOf(p), 0) ?? cast(f);
    const [a, b] = [skin(true), skin(false)];
    if (!a || !b) return bad();

    // 윤곽: 홈이 없는 겉면이면 그 면 그대로, 양쪽에 홈이 있으면 겉면과 바닥을 한 평면에 눌러 잇는다
    const plain = [a, b].find((s) => !s.floor.length && !s.bevel.length);
    const flatTol = plain ? tol : Math.max(level / 2, tol);
    const src = plain ?? a;
    const all = this.flatten(net, [...src.face, ...src.floor, ...src.bevel], flat3, flatTol, src);
    if (!all) return bad();
    const pts = all.loops.map((l) => l.map(all.q));
    const areas = pts.map(areaOf);
    const area = areas.reduce((s, v) => s + v, 0);
    const around = pts.reduce((s, l) => s + roundOf(l), 0);
    const slip = (level / 2) * around + 1e-6 * area;
    if (areas.filter((v) => v > 0).length !== 1 || Math.abs(a.area - area) > slip || Math.abs(b.area - area) > slip) return bad();
    // 비스듬한 옆면: 두께의 1.2배 안에서만, 나란한 면이 충분히 남을 때만
    for (const s of [a, b]) {
      const tilt = s.bevel.reduce((n, f) => n + amount(s, f), 0);
      for (const f of s.bevel) {
        const d = Math.abs(dot(faces.n[f]!, frame.n));
        if (((at.get(f)![1] - at.get(f)![0]) * d) / Math.sqrt(Math.max(1e-12, 1 - d * d)) > SLOPE * T + level) return bad();
      }
      if (tilt > SLOPE * T * around || s.area - tilt < area / 3 || s.face.reduce((n, f) => n + cast(f), 0) < area / 10) return bad();
    }
    const within = insideOf(pts);
    for (const f of inner) for (const v of net.rim.get(f)!) if (!within(flat3(v), level)) return bad();
    let volume = 0;
    for (const f of list) volume += sign.get(f)! * faces.area[f]! * (dot(faces.n[f]!, frame.n) * (high(faces.c[f]!) - lo));
    if (volume < (area * T) / 2) return 'hollow';

    // 고리 → 조각. 원·호 번호는 점을 눌러 이은 뒤의 변에서 다시 찾는다
    let rough = 0;
    const trace = (r: Flat, layer: (size: number, loop: number[]) => string | null): Ring[] => {
      const curves: number[][] = net.curves.map(() => []);
      const curve = new Map<number, number>();
      net.curves.forEach((l, c) => {
        let [x, y] = [Infinity, -Infinity];
        for (const v of l) [x, y] = [Math.min(x, z(v)), Math.max(y, z(v))];
        if (y - x > level) return;
        for (let k = 0; k < l.length; k += 2) {
          const [i, j] = [r.weld.id([...flat3(l[k]!), 0], false), r.weld.id([...flat3(l[k + 1]!), 0], false)];
          if (i < 0 || j < 0 || i === j) continue;
          curves[c]!.push(i, j);
          if (!curve.has(edgeKey(i, j))) curve.set(edgeKey(i, j), c);
        }
      });
      const fits = new Map<number, Fit>();
      const fit = (c: number | undefined): Fit | undefined => {
        if (c === undefined) return undefined;
        let x = fits.get(c);
        if (!x) fits.set(c, (x = fitCurve(curves[c]!, () => true, r.q, roundTol)));
        return x;
      };
      const out: Ring[] = [];
      for (const loop of r.loops) {
        const name = layer(areaOf(loop.map(r.q)), loop);
        if (name) out.push({ ...traced(loop, r.q, (i, j) => curve.get(edgeKey(i, j)), fit, { tol, roundTol }), layer: name });
      }
      for (const f of fits.values()) if (f.rough) rough++;
      return out;
    };
    const outer = trace(all, (s) => (s > 0 ? 'OUTLINE' : 'HOLES'));
    const guess = (l: Ring[]): number => guessRounds(this.guess ? l : l.map((r) => ({ ...r })), mm, roundTol);
    let guessed = guess(outer);
    // 자리는 긴 쪽이 가로로 오게 돌려 맞춘 좌표로 — 면의 가운데도 같은 돌림을 거친다
    const first = settle(outer, outer.length);
    const place = turnOf(outer, first);
    const outline = first.find((r) => r.layer === 'OUTLINE')!.parts;
    const height = (p: V3): number => high(p) - lo;
    const ask = { wall, inner, sign, outline, up: frame.n, flat: (p: V3): P2 => place(frame.flat(p)), high: height, level, mm };
    const { bores, slots, used } = inner.length ? boresOf(faces, net, ask, this.tols) : { bores: [], slots: [], used: new Set<number>() };
    const cut = inner.some((f) => !used.has(f)) ? slotsOf(net, ask, used) : { slots: [], used: [], hidden: false };
    for (const f of cut.used) used.add(f);
    for (const x of cut.slots) slots.push(x);
    // 홈: 깊이마다. 바닥 안의 구멍 가운데 더 깊이 내려가는 것은 그 구멍의 고리가 따로 있으므로 뺀다
    const unit = fileUnit(mm);
    const pockets: { ring: Ring; z: number; up: 1 | -1 }[] = [];
    const depths = new Set<number>();
    for (const [s, over] of [[a, true], [b, false]] as const) {
      const by: { d: number; f: number[]; more: P2[][] }[] = [];
      for (const f of s.floor.filter((f) => !used.has(f)).sort((x, y) => mid(x) - mid(y))) {
        const d = over ? hi - mid(f) : mid(f) - lo;
        const last = by[by.length - 1];
        if (last && Math.abs(last.d - d) <= level) last.f.push(f);
        else by.push({ d, f: [f], more: [] });
      }
      // 567차: 자리와 크기를 아는 옆면 구멍이 홈의 바닥에 드러난 자리는 그 홈의 바닥으로 메운다(구멍은 옆면 쪽에 따로 적는다). 바닥이 없으면(옆면 구멍까지 뚫은 구멍) 보이는 가장 깊은 데까지다
      const dug = [...s.floor, ...s.bevel].filter((f) => used.has(f));
      if (dug.length) {
        const r = this.flatten(net, dug, flat3, tol, s);
        if (!r) return bad();
        const holes = r.loops.map((l) => l.map(r.q)).filter((l) => areaOf(l) > 0);
        const edges: Part[] = [];
        const of: number[] = [];
        for (const [k, { f }] of by.entries()) {
          const x = this.flatten(net, f, flat3, tol, s);
          if (!x) return bad();
          for (const l of x.loops) l.forEach((v, i) => of.push(k) && edges.push({ a: x.q(v), b: x.q(l[(i + 1) % l.length]!) }));
        }
        const on = partAt(edges, level / 2);
        const parts = holes.map((l) => {
          const touch = new Map<number, number>();
          l.forEach((p, i) => {
            const q = l[(i + 1) % l.length]!;
            const k = of[on([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2])];
            if (k !== undefined) touch.set(k, (touch.get(k) ?? 0) + gap(p, q));
          });
          const best = [...touch].sort((x, y) => y[1] - x[1])[0];
          if (best) return by[best[0]]!;
          return by[by.push({ d: 0, f: [], more: [] }) - 1]!;
        });
        const holder = holderOf(holes);
        for (const f of dug)
          for (const p of s.bits.get(f) ?? flaps([f]).map((x) => x.p)) {
            const x = parts[holder([p.reduce((n, v) => n + v[0], 0) / p.length, p.reduce((n, v) => n + v[1], 0) / p.length])];
            if (!x) continue;
            x.more.push(p);
            if (!x.f.length) x.d = p.reduce((m, v) => Math.max(m, over ? hi - highAt(f, v) : highAt(f, v) - lo), x.d);
          }
      }
      for (const { d, f, more } of by) {
        const r = this.flatten(net, f, flat3, tol, s, more);
        if (!r) return bad();
        // 그 고리의 옆면이 바닥보다 위로 서면 남은 섬이다
        const rises = new Set<number>();
        for (const w of wall) {
          const [x, y] = at.get(w)!;
          if (!(over ? y > hi - d + level : x < lo + d - level)) continue;
          const rim = net.rim.get(w)!;
          for (let k = 0; k < rim.length; k += 2) {
            const [i, j] = [r.weld.id([...flat3(rim[k]!), 0], false), r.weld.id([...flat3(rim[k + 1]!), 0], false)];
            if (i >= 0 && j >= 0 && i !== j) rises.add(edgeKey(i, j));
          }
        }
        depths.add(Number((d * mm + 1e-6).toFixed(1)));
        for (const ring of trace(r, (size, loop) => (size > 0 || loop.some((v, k) => rises.has(edgeKey(v, loop[(k + 1) % loop.length]!))) ? `${over ? 'POCKET' : 'BACK'}_${depthName(d * unit.scale, unit.unit)}` : null))) pockets.push({ ring, z: over ? T - d : d, up: over ? 1 : -1 });
      }
    }
    const cuts = pockets.map((p) => p.ring);
    guessed += guess(cuts);
    const turned = settle([...outer, ...cuts], outer.length);
    const box = reachOf(turned.slice(0, outer.length));
    const [L, W] = [box[2] - box[0], box[3] - box[1]];
    // 뒤집어 본 것: 재질·자리
    const matsOf = (fs: readonly number[]): string => [...new Set(fs.map((f) => paint.of(faces.item[f]!, false) || paint.of(faces.item[f]!, true)))].sort((x, y) => x - y).join();
    // 옆면 구멍과 홈의 벽과 바닥은 판의 옆면이 아니다(재질도, 견줄 자리도 — 원의 토막이 놓인 각은 같은 판마다 다르다)
    const rind = used.size ? wall.filter((w) => !used.has(w)) : wall;
    const main = new Map<string, number>();
    for (const w of rind) main.set(matsOf([w]), (main.get(matsOf([w])) ?? 0) + faces.area[w]!);
    const common = [...main].sort((x, y) => y[1] - x[1])[0]?.[0] ?? '';
    const marks = marksOf(turned.slice(0, outer.length), 0, 0, (0.05 * 1) / mm, 0.2 / mm);
    pockets.forEach((p, k) => {
      for (const m of marksOf([turned[outer.length + k]!], p.z, p.up, 0.05 / mm, 0.2 / mm)) marks.push(m);
    });
    const point = (f: number, kind: string, dir: -1 | 0 | 1): void => void marks.push({ p: place(frame.flat(faces.c[f]!)), z: height(faces.c[f]!), kind, size: 0, up: dir, weak: false });
    for (const [s, dir] of [[a, 1], [b, -1]] as const) for (const f of s.bevel) if (!used.has(f)) point(f, 'bevel', dir);
    const odd = inner.filter((f) => !used.has(f));
    for (const f of odd) point(f, 'side', 0);
    for (const { a: p, b: end, r, z } of bores) marks.push({ p, z, kind: 'bore', size: r, up: 0, weak: false }, { p: end, z, kind: 'bore end', size: r, up: 0, weak: false });
    for (const { a: p, b: q, b1, a1, lo: under, hi: over, round } of slots) for (const z of [under, over]) for (const c of [p, q, b1, a1]) marks.push({ p: c, z, kind: round ? 'oblong' : 'slot', size: 0, up: 0, weak: false });
    for (const w of rind) if (matsOf([w]) !== common) point(w, `mat${matsOf([w])}`, 0);
    /** 그쪽에서 깎을 넓이 */
    const dugOut = (s: Skin): number => [...s.floor, ...s.bevel.filter((f) => used.has(f))].reduce((n, f) => n + amount(s, f), 0);
    const { c, spin } = weigh(turned.slice(0, outer.length));
    for (const m of marks) m.p = [m.p[0] - c[0], m.p[1] - c[1]];
    const away = turned.filter((r) => r.layer !== 'OUTLINE').map((r) => gap(middle(r), c));
    for (const x of bores) away.push(gap(x.a, c));
    for (const x of slots) away.push(gap([(x.a[0] + x.b1[0]) / 2, (x.a[1] + x.b1[1]) / 2], c));
    return {
      up: dugOut(a),
      down: dugOut(b),
      plate: {
        node,
        size: [L, W, T],
        deep: volume / area,
        spin,
        far: away.length ? [away.reduce((s, d) => s + d, 0) / away.length, away.reduce((m, d) => Math.max(m, d), 0)] : [0, 0],
        rings: turned,
        marks,
        mats: [matsOf(a.face), matsOf(b.face), matsOf(rind)],
        holes: outer.length - 1,
        depths: [...depths].sort((x, y) => x - y),
        rough,
        guessed,
        bores,
        slots,
        side: odd.length > 0,
        hidden: cut.hidden,
        slope: [...a.bevel, ...b.bevel].some((f) => !used.has(f)),
      },
    };
  }

  /** 조각들이 이룬 자리 가운데 폭이 wide보다 넓은 데가 있나 */
  private broad(net: Net, bits: readonly P2[][], wide: number): boolean {
    const r = bits.length ? this.flatten(net, [], () => [0, 0], this.tols.tol, undefined, bits) : null;
    return !!r && r.loops.some((l) => areaOf(l.map(r.q)) > (wide / 2) * roundOf(l.map(r.q)));
  }

  /** 면들을 평면에 눌러 고리로. shown: 일부만 보이는 면은 보이는 조각만, more: 함께 누를 조각 */
  private flatten(net: Net, list: readonly number[], flat3: (i: number) => P2, tol: number, shown?: Shown, more: readonly P2[][] = []): Flat | null {
    const { faces } = this;
    const weld = new Weld(tol);
    const q = (i: number): P2 => weld.p[i] as unknown as P2;
    const id = cached3((i) => weld.id([...flat3(i), 0]));
    const tri: number[] = [];
    const bits: (readonly P2[])[] = [...more];
    /** 자르기 전부터 있던 점 */
    const real = new Set<number>();
    for (const f of list) {
      const own = shown?.bits.get(f);
      if (own) for (const p of own) bits.push(p);
      else
        for (let t = faces.start[f]!; t < faces.start[f]! + faces.count[f]!; t++)
          for (const p of faces.tri(faces.item[f]!, t)) {
            const i = id(net.weld.id(p, false));
            tri.push(i);
            real.add(i);
          }
    }
    if (bits.length) {
      for (const p of shown?.real ?? []) real.add(weld.id([...p, 0]));
      for (const p of bits) {
        const l = p.map((v) => weld.id([...v, 0]));
        for (let k = 2; k < l.length; k++) tri.push(l[0]!, l[k - 1]!, l[k]!);
      }
    }
    const loops = rings(tri, q, tol);
    if (!loops?.length) return null;
    // 자르면서 곧은 줄 가운데에 생긴 점은 뺀다(원·호의 토막을 알아보게)
    const tidy = (l: number[]): number[] => {
      const out: number[] = [];
      l.forEach((v, k) => {
        if (real.has(v) || off(q(v), q(out[out.length - 1] ?? l[l.length - 1]!), q(l[(k + 1) % l.length]!)) > tol) out.push(v);
      });
      return out.length > 2 ? out : l;
    };
    return { weld, q, loops: bits.length ? loops.map(tidy) : loops };
  }
}

/** 변(점 번호 둘씩)의 길이 합 */
const rimOf = (rim: readonly number[], q: (i: number) => P2): number => rim.reduce((s, v, k) => (k % 2 ? s + gap(q(rim[k - 1]!), q(v)) : s), 0);
/** 셈한 수를 다시 셈하지 않는다 */
function cached3<A>(f: (i: number) => A): (i: number) => A {
  const m: A[] = [];
  return (i) => (m[i] ??= f(i));
}

/** 긴 쪽이 가로로 오게 돌린다. 가장 긴 곧은 방향(나란한 변의 합)에 맞추고, 비기면 두른 네모가 작은 쪽 — 놓인 각과 상관없이 같은 치수가 나온다. outer: 바깥 윤곽·관통 구멍의 수 */
function settle(list: readonly Ring[], outer: number): Ring[] {
  const q = Math.PI / 2;
  const lines = list.slice(0, outer).flatMap(({ parts }) => parts.flatMap(({ a, b, round }) => (round ? [] : [{ l: gap(a, b), t: (((Math.atan2(b[1] - a[1], b[0] - a[0]) % q) + q) % q) }])));
  lines.sort((a, b) => b.l - a.l);
  const apart = (x: number, y: number): number => Math.min(Math.abs(x - y), q - Math.abs(x - y));
  const ways: { t: number; sum: number }[] = [];
  for (const { t } of lines.slice(0, 24)) if (!ways.some((w) => apart(w.t, t) < 2e-3)) ways.push({ t, sum: lines.reduce((s, x) => s + (apart(x.t, t) < 2e-3 ? x.l : 0), 0) });
  const most = ways.reduce((m, w) => Math.max(m, w.sum), 0);
  let best: Ring[] | null = null, least = Infinity;
  for (const w of ways.length ? ways : [{ t: 0, sum: 0 }]) {
    if (w.sum < most * 0.999) continue;
    let r = Math.abs(w.t) < 1e-7 ? [...list] : rotate(list, -w.t);
    const [x0, y0, x1, y1] = reachOf(r.slice(0, outer));
    if (y1 - y0 > (x1 - x0) * (1 + 1e-9)) r = rotate(r, -q);
    if ((x1 - x0) * (y1 - y0) < least * (1 - 1e-6)) [best, least] = [r, (x1 - x0) * (y1 - y0)];
  }
  return best!;
}
/** 돌리기 전 고리와 돌린 고리 → 같은 돌림을 하는 함수 */
function turnOf(from: readonly Ring[], to: readonly Ring[]): (p: P2) => P2 {
  const [a, b] = [from[0]!.parts, to[0]!.parts];
  const pick = (l: readonly Part[]): [P2, P2] => (l.length > 1 ? [l[0]!.a, l[Math.floor(l.length / 2)]!.a] : [l[0]!.round!.c, l[0]!.a]);
  const [[p, q], [r, s]] = [pick(a), pick(b)];
  const t = Math.atan2(s[1] - r[1], s[0] - r[0]) - Math.atan2(q[1] - p[1], q[0] - p[0]);
  const [c, n] = [Math.cos(t), Math.sin(t)];
  return ([x, y]) => [r[0] + (x - p[0]) * c - (y - p[1]) * n, r[1] + (x - p[0]) * n + (y - p[1]) * c];
}

/** 조각을 따라가는 점(호는 잘게) */
const walk = ({ parts }: Ring): P2[] =>
  parts.flatMap(({ a, round: k }): P2[] => {
    if (!k) return [a];
    const n = Math.max(2, Math.ceil(Math.abs(k.sweep) / 0.1));
    const t = Math.atan2(a[1] - k.c[1], a[0] - k.c[0]);
    return Array.from({ length: n }, (_, i): P2 => [k.c[0] + k.r * Math.cos(t + (k.sweep * i) / n), k.c[1] + k.r * Math.sin(t + (k.sweep * i) / n)]);
  });
/** 넓이의 가운데와 도는 반지름(돌려도 뒤집어도 그대로다) */
function weigh(list: readonly Ring[]): { c: P2; spin: number } {
  let [s, x, y, w] = [0, 0, 0, 0];
  const o = list[0]!.parts[0]!.a;
  for (const r of list) {
    const p = walk(r).map(([u, v]): P2 => [u - o[0], v - o[1]]);
    p.forEach((a, k) => {
      const b = p[(k + 1) % p.length]!;
      const d = a[0] * b[1] - a[1] * b[0];
      s += d;
      x += d * (a[0] + b[0]);
      y += d * (a[1] + b[1]);
      w += d * (a[0] * a[0] + a[0] * b[0] + b[0] * b[0] + a[1] * a[1] + a[1] * b[1] + b[1] * b[1]);
    });
  }
  const c: P2 = [x / (3 * s), y / (3 * s)];
  return { c: [c[0] + o[0], c[1] + o[1]], spin: Math.sqrt(Math.max(0, w / (6 * s) - c[0] * c[0] - c[1] * c[1])) };
}
/** 둘레의 가운데(가는 홈처럼 넓이가 거의 없는 고리에서도 흔들리지 않는다) */
function middle(r: Ring): P2 {
  const p = walk(r);
  let [x, y, l] = [0, 0, 0];
  p.forEach((a, k) => {
    const b = p[(k + 1) % p.length]!;
    const d = gap(a, b);
    x += ((a[0] + b[0]) / 2) * d;
    y += ((a[1] + b[1]) / 2) * d;
    l += d;
  });
  return l ? [x / l, y / l] : p[0]!;
}
/** 고리에서 견줄 자리: 모퉁이, 원(가운데와 반지름), 호(가운뎃점). 곧은 줄에서 none보다 덜 벗어난 점은 뺀다 */
function marksOf(list: readonly Ring[], z: number, up: -1 | 0 | 1, none: number, weak: number): Mark[] {
  const out: Mark[] = [];
  for (const { parts, layer } of list) {
    const kind = up ? 'floor' : layer;
    parts.forEach(({ a, b, round: k }, i) => {
      if (k && Math.abs(k.sweep) > 2 * Math.PI - 1e-6) return void out.push({ p: k.c, z, kind: `${kind} circle`, size: k.r, up, weak: false });
      const before = parts[(i + parts.length - 1) % parts.length]!;
      const bent = k || before.round ? Infinity : off(a, before.a, b);
      if (bent > none) out.push({ p: a, z, kind, size: 0, up, weak: bent <= weak });
      if (!k) return;
      const t = Math.atan2(a[1] - k.c[1], a[0] - k.c[0]) + k.sweep / 2;
      out.push({ p: [k.c[0] + k.r * Math.cos(t), k.c[1] + k.r * Math.sin(t)], z, kind: `${kind} arc`, size: 0, up, weak: false });
    });
  }
  return out;
}

/** 견줄 자리의 찾아보기: 가까운 칸만 본다 */
class Spots {
  private readonly cells = new Map<string, Mark[]>();
  readonly strong: Mark[];
  /** 가운데에서 먼 차례 */
  constructor(
    readonly marks: readonly Mark[],
    private readonly tol: number,
  ) {
    this.strong = marks.filter((m) => !m.weak).sort((a, b) => Math.hypot(...b.p) - Math.hypot(...a.p));
    for (const m of marks) {
      const k = this.key(m.kind, Math.floor(m.p[0] / (8 * tol)), Math.floor(m.p[1] / (8 * tol)));
      const l = this.cells.get(k);
      if (l) l.push(m);
      else this.cells.set(k, [m]);
    }
  }
  private key(kind: string, x: number, y: number): string {
    return `${kind}|${x}|${y}`;
  }
  has(p: P2, z: number, kind: string, size: number, up: number): boolean {
    const { tol } = this;
    const c = 8 * tol;
    for (let x = Math.floor((p[0] - tol) / c); x <= Math.floor((p[0] + tol) / c); x++)
      for (let y = Math.floor((p[1] - tol) / c); y <= Math.floor((p[1] + tol) / c); y++)
        for (const m of this.cells.get(this.key(kind, x, y)) ?? []) if (m.up === up && Math.abs(m.z - z) <= tol && Math.abs(m.size - size) <= tol && gap(m.p, p) <= tol) return true;
    return false;
  }
}

/** 두 판이 돌리거나 뒤집어 포개지나. 치수·부피는 미리 견줬다 */
function samePlate(a: Plate, b: Plate, sa: Spots, sb: Spots, tol: number): boolean {
  if (a.mats[2] !== b.mats[2] || a.holes !== b.holes || a.depths.length !== b.depths.length) return false;
  const T = a.size[2];
  for (const flip of [false, true]) {
    if (a.mats[0] !== b.mats[flip ? 1 : 0] || a.mats[1] !== b.mats[flip ? 0 : 1]) continue;
    /** b의 자리를 뒤집은 것 */
    const over = (m: Mark): Mark => (flip ? { ...m, p: [-m.p[0], m.p[1]], z: m.up || !/^(OUTLINE|HOLES)/.test(m.kind) ? T - m.z : m.z, up: -m.up as Mark['up'] } : m);
    const from = sb.strong[0];
    if (!from) return true;
    const lead = over(from);
    const r = Math.hypot(...lead.p);
    const fits = (t: number): boolean => {
      const [c, s] = [Math.cos(t), Math.sin(t)];
      for (const x of sb.strong) {
        const m = over(x);
        if (!sa.has([m.p[0] * c - m.p[1] * s, m.p[0] * s + m.p[1] * c], m.z, m.kind, m.size, m.up)) return false;
      }
      for (const m of sa.strong) {
        const p: P2 = [m.p[0] * c + m.p[1] * s, -m.p[0] * s + m.p[1] * c];
        if (!sb.has(flip ? [-p[0], p[1]] : p, flip && (m.up || !/^(OUTLINE|HOLES)/.test(m.kind)) ? T - m.z : m.z, m.kind, m.size, flip ? -m.up : m.up)) return false;
      }
      return true;
    };
    // 가운데에 원 하나뿐인 것(둥근 상판)은 어느 각이든 같다
    if (r <= 10 * tol) {
      if (fits(0)) return true;
      continue;
    }
    for (const m of sa.strong) {
      const x = Math.hypot(...m.p);
      if (x < r - tol) break;
      if (x > r + tol || m.kind !== lead.kind || m.up !== lead.up || Math.abs(m.z - lead.z) > tol || Math.abs(m.size - lead.size) > tol) continue;
      if (fits(Math.atan2(m.p[1], m.p[0]) - Math.atan2(lead.p[1], lead.p[0]))) return true;
    }
  }
  return false;
}

/** 돌리거나 뒤집어도 그대로인 값 */
const still = (p: Plate): number[] => [...p.size, p.deep, p.spin, ...p.far];

/** 윤곽의 토막이 어느 변인가: 긴 쪽을 가로로 놓은 윤곽(DXF)에서 본 쪽. 세로 변은 아래 끝에서, 그 밖은 왼쪽 끝에서 잰다(ahead: 그 끝이 토막의 시작) */
function sideOf({ a, b }: Part): { side: PlateBore['side']; len: number; ahead: boolean } {
  const len = gap(a, b);
  const [dx, dy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  // 윤곽은 반시계 방향이라 오른쪽 변은 위로, 위쪽 변은 왼쪽으로 간다
  const side = Math.abs(dx) < 2e-3 ? (dy < 0 ? 0 : 1) : Math.abs(dy) < 2e-3 ? (dx < 0 ? 2 : 3) : 4;
  return { side, len, ahead: side < 2 ? dy > 0 : dx > 0 };
}
const edgesOf = (p: Plate): Part[] => p.rings.find((r) => r.layer === 'OUTLINE')!.parts;
/** 옆면 구멍을 글로 적을 값(mm)으로 */
function boreRows(p: Plate, mm: number): PlateBore[] {
  const parts = edgesOf(p);
  const n = (v: number): number => Number((v * mm).toFixed(3));
  return p.bores
    .filter((x) => !x.again)
    .map((x): PlateBore => {
      const { side, len, ahead } = sideOf(parts[x.part]!);
      return { side, edge: n(len), at: n(gap(x.a, parts[x.part]![ahead ? 'a' : 'b'])), z: n(p.size[2] - x.z), d: n(2 * x.r), depth: n(gap(x.a, x.b)), ...(x.through ? { through: true } : {}) };
    })
    .sort((a, b) => a.side - b.side || a.edge - b.edge || a.d - b.d || a.depth - b.depth || a.z - b.z || a.at - b.at);
}
/** 566차: 옆면 홈을 글로 적을 값(mm)으로. 자리는 재는 끝에서 홈까지, 높이는 앞면에서 홈까지다 */
function slotRows(p: Plate, mm: number): PlateSlot[] {
  const parts = edgesOf(p);
  const n = (v: number): number => Number((v * mm).toFixed(3));
  return p.slots
    .map(({ a, b, b1, lo, hi, part, open, through, round }): PlateSlot => {
      const { side, len, ahead } = sideOf(parts[part]!);
      const [near, far] = ahead ? open : [open[1], open[0]];
      const free = ((near ? 1 : 0) + (far ? 2 : 0)) as 0 | 1 | 2 | 3;
      const at = near ? 0 : ahead ? gap(a, parts[part]!.a) : gap(b, parts[part]!.b);
      return { side, edge: n(len), at: n(at), len: n(gap(a, b)), wide: n(hi - lo), depth: n(gap(b, b1)), z: n(p.size[2] - hi), ...(free ? { open: free } : {}), ...(through ? { through: true } : {}), ...(round ? { round } : {}) };
    })
    .sort((a, b) => a.side - b.side || a.edge - b.edge || a.len - b.len || a.wide - b.wide || a.depth - b.depth || a.z - b.z || a.at - b.at);
}

/** 부품의 이름: 제 이름이 없으면 그것 하나만 감싼 바깥 그룹의 이름. 그룹에 넣지 않은 것은 나무의 그 줄 이름(앱 글) */
function nameOf(t: TreeView | null, node: number): string {
  if (!t || node < 0) return LOOSE;
  for (let k = node; ; k = t.parent[k]!) {
    if (t.names[k] || t.kind[k] === 1) return nodeName(t, k);
    const p = t.parent[k]!;
    if (p < 0 || t.childCount[p] !== 1 || t.faces[p]) return nodeName(t, node);
  }
}
const LOOSE = '모형에 바로 놓인 형상';
/** 면들 → 강조할 삼각형 구간(그물 차례·첫 삼각형·삼각형 수를 이어 적은 것) */
function bitOf(faces: Faces, node: number, own: readonly number[]): PlateBit {
  const out: number[] = [];
  for (const f of own) {
    const [item, start, count] = [faces.item[f]!, faces.start[f]!, faces.count[f]!];
    const k = out.length - 3;
    if (k >= 0 && out[k] === item && out[k + 1]! + out[k + 2]! === start) out[k + 2]! += count;
    else out.push(item, start, count);
  }
  return { node, tris: Uint32Array.from(out) };
}
/** 많은 차례로 한 번씩 */
const tally = (l: readonly string[]): string[] => {
  const n = new Map<string, number>();
  for (const s of l) n.set(s, (n.get(s) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1]).map(([s]) => s);
};

export interface PlateSheet {
  list: PlateList;
  /** 줄과 같은 차례의 윤곽과 옆면 구멍·홈(장면 단위) */
  rings: Ring[][];
  bores: Bore[][];
  slots: Slot[][];
}

/** 범위(scope)의 판 부품. 그룹이 너무 많아 나무가 없거나 구간을 버렸으면 null. 그룹이 하나도 없어 나무가 없는 것은 모두 그룹에 넣지 않은 면이다 */
export function scenePlates(scene: Scene3d, scope: MeshScope): PlateSheet | null {
  const t = runTree(scene);
  if (!t && (readTree(scene) || (scene.meta as { outlineSkipped?: number } | undefined)?.outlineSkipped)) return null;
  const mm = mmPerSceneUnit(scene.units);
  const faces = new Faces(scene);
  const own = [...pieces(scene, t, scope.parts)].filter(([item]) => item < scene.meshes.length);
  /** 노드마다 32비트 좌표의 어림(그물의 원점에서 먼 만큼 — 네 칸). 멀리 놓인 것 하나 때문에 다른 부품의 허용치가 커지지 않게 노드마다 */
  const noise = new Map<number, number>();
  const index = readFaceIndex(scene);
  for (const [item, list] of own) {
    // 카메라를 보는 것(나무·사람)과 그림은 부품이 아니다
    if (scene.meshes[item]!.billboard) continue;
    const runs = index.faceRuns[item];
    let k = 0;
    for (const { node, start, count } of list) {
      if (t?.kind[node] === 2) continue;
      const end = Math.min(start + count, triangleCount(scene.meshes[item]!));
      while (runs && k + 1 < runs.length && runs[k + 1]! <= start) k++;
      for (let i = start; i < end; k++) {
        const to = runs ? Math.min(runs[k + 1] ?? end, end) : i + 1;
        const { positions: P, indices: I } = scene.meshes[item]!;
        let far = noise.get(node) ?? 0;
        for (let j = 3 * i; j < 3 * to; j++) for (let c = 0; c < 3; c++) far = Math.max(far, Math.abs(P[3 * (I ? I[j]! : j) + c]!) * 2 ** -22);
        noise.set(node, far);
        faces.add(item, i, to - i, node);
        i = to;
        if (i >= end) break;
      }
    }
  }
  const paint = materialsOf(scene);
  const board = new Board(faces, linesOf(scene, new Set(faces.byNode.keys())), noise, paint, !!scope.plates?.guess);
  const found: Plate[] = [];
  const other = new Map<PlateWhy, { node: number; own?: readonly number[] }[]>();
  const no = (why: PlateWhy, x: { node: number; own?: readonly number[] }): void => {
    const l = other.get(why);
    if (l) l.push(x);
    else other.set(why, [x]);
  };
  const stock: number[] = [];
  const sticks: Plate[] = [];
  for (const node of [...faces.byNode.keys()].sort((a, b) => a - b))
    for (const { own, made: p } of board.of(node)) {
      if (typeof p === 'string') {
        no(p, { node, own });
        continue;
      }
      const [, W, T] = p.size;
      if (T > W + SAME_MM / mm || (T * mm > THICK_MM && W < THICK_WIDE * T)) no('block', p);
      else if (W < WIDE * T) sticks.push(p);
      else {
        found.push(p);
        stock.push(T);
      }
    }
  // 폭이 두께에 가까운 막대는 같은 두께의 판이 있을 때만(18 mm 판에서 켠 18 × 18 쫄대). 다리·손잡이 봉은 판이 아니다
  stock.sort((a, b) => a - b);
  const same = [...found, ...sticks].reduce((m, p) => Math.max(m, noise.get(p.node)!), SAME_MM / mm);
  for (const p of sticks) {
    let [lo, hi] = [0, stock.length];
    while (lo < hi) {
      const k = (lo + hi) >> 1;
      if (stock[k]! < p.size[2] - same) lo = k + 1;
      else hi = k;
    }
    if (lo < stock.length && stock[lo]! <= p.size[2] + same) found.push(p);
    else no('block', p);
  }

  // 같은 부품끼리: 돌려도 그대로인 일곱 값의 칸
  const groups: { rep: Plate; spots: Spots; all: Plate[]; twin?: number }[] = [];
  const cells = new Map<string, number[]>();
  const c = 16 * same;
  for (const p of found.sort((a, b) => a.node - b.node)) {
    const v = still(p);
    const spots = new Spots(p.marks, 1.5 * same);
    // 칸 끝에 걸친 값은 이웃 칸도 본다(칸이 허용치보다 넉넉해 대개 한 칸)
    const [up, down] = p.mats;
    const kind = `${up < down ? `${up}|${down}` : `${down}|${up}`}|${p.mats[2]}|${p.holes}|${p.depths.length}|`;
    let keys: string[] = [kind];
    for (const x of v) keys = keys.flatMap((k) => [...new Set([Math.floor((x - same) / c), Math.floor((x + same) / c)])].map((i) => `${k}${i},`));
    const home = kind + v.map((x) => `${Math.floor(x / c)},`).join('');
    const near = keys.flatMap((k) => cells.get(k) ?? []).filter((i) => still(groups[i]!.rep).every((x, j) => Math.abs(x - v[j]!) <= same));
    const g = near.find((i) => samePlate(groups[i]!.rep, p, groups[i]!.spots, spots, 1.5 * same));
    if (g !== undefined) {
      groups[g]!.all.push(p);
      continue;
    }
    // 거울로만 맞는 것(왼쪽·오른쪽 옆판): 따로 두되 서로를 가리킨다
    const over = new Spots(p.marks.map((m): Mark => ({ ...m, p: [-m.p[0], m.p[1]] })), 1.5 * same);
    const twin = near.find((i) => samePlate(groups[i]!.rep, p, groups[i]!.spots, over, 1.5 * same));
    const me = groups.push({ rep: p, spots, all: [p], ...(twin === undefined ? {} : { twin }) }) - 1;
    if (twin !== undefined) groups[twin]!.twin = me;
    push(cells, home, me);
  }
  // 두꺼운 판부터, 같은 두께는 재질끼리 큰 것부터
  const mats = (s: string): string[] => [...new Set(s.split(/[,/]/).map(Number))].filter(Boolean).map((i) => paint.names[i]!);
  const rough = (a: number, b: number): number => (Math.abs(a - b) <= same ? 0 : b - a);
  /** 통째로 부품인 노드와, 노드의 일부인 부품 */
  const places = (l: readonly { node: number; own?: readonly number[] }[]): { nodes: number[]; bits?: PlateBit[] } => {
    const bits = l.flatMap((x) => (x.own ? [bitOf(faces, x.node, x.own)] : []));
    return { nodes: l.flatMap((x) => (x.own ? [] : [x.node])), ...(bits.length ? { bits } : {}) };
  };
  const rows = groups.map(({ rep, all }, me): { row: PlateRow; rep: Plate; me: number } => {
    const face = mats(`${rep.mats[0]},${rep.mats[1]}`);
    return {
      rep,
      me,
      row: {
        names: tally(all.map((p) => nameOf(t, p.node))),
        count: all.length,
        size: rep.size.map((x) => Number((x * mm).toFixed(3))) as V3,
        mats: face,
        edges: mats(rep.mats[2]).filter((m) => !face.includes(m)),
        tags: tally(all.flatMap((p) => (!t || p.node < 0 ? [] : [nodeTag(t, p.node)]))),
        ...places(all),
        holes: rep.holes,
        depths: rep.depths,
        ...(rep.bores.length ? { bores: boreRows(rep, mm) } : {}),
        ...(rep.slots.length ? { slots: slotRows(rep, mm) } : {}),
        ...(rep.side ? { side: true, ...(rep.hidden ? { hidden: true } : {}) } : {}),
        ...(rep.slope ? { slope: true } : {}),
      },
    };
  });
  const matKey = (r: PlateRow): string => r.mats.join('/');
  rows.sort((a, b) => rough(a.rep.size[2], b.rep.size[2]) || (matKey(a.row) < matKey(b.row) ? -1 : matKey(a.row) > matKey(b.row) ? 1 : 0) || rough(a.rep.size[0], b.rep.size[0]) || rough(a.rep.size[1], b.rep.size[1]) || a.rep.node - b.rep.node);
  const place = new Map(rows.map((r, i) => [r.me, i]));
  for (const { row, me } of rows) if (groups[me]!.twin !== undefined) row.twin = place.get(groups[me]!.twin!)!;
  return {
    rings: rows.map((r) => r.rep.rings),
    bores: rows.map((r) => r.rep.bores),
    slots: rows.map((r) => r.rep.slots),
    list: {
      rows: rows.map((r) => r.row),
      other: [...other].sort((a, b) => b[1].length - a[1].length).map(([why, l]) => ({ why, count: l.length, ...places(l) })),
      rough: rows.reduce((s, r) => s + r.rep.rough, 0),
      guessed: rows.reduce((s, r) => s + r.rep.guessed, 0),
      size: [0, 0],
      unit: fileUnit(mm).unit,
    },
  };
}

/** 부품 하나의 윤곽과 옆면 구멍·홈: 두른 네모의 왼쪽 아래를 (left, base)에 둔다(파일 단위) */
function drawn({ list, rings, bores, slots }: PlateSheet, i: number, [x0, y0]: readonly number[], [left, base]: P2, mm: number): PlateLoop[] {
  const { unit, scale, fine } = fileUnit(mm);
  const to = (p: P2): P2 => [(p[0] - x0!) * scale + left, (p[1] - y0!) * scale + base];
  const out: PlateLoop[] = [];
  for (const { parts, layer } of rings[i]!) {
    const segs = segsOf(parts, to, scale, fine);
    if (segs.length) out.push({ segs, layer });
  }
  // 옆면 구멍: 위에서 본 네모(폭이 지름, 길이가 깊이). 자르는 선이 아니라 따로 두고, 도면층 이름에 앞면에서 가운데까지를 붙인다
  for (const { a, b, r, z, again } of bores[i]!) {
    const l = gap(a, b);
    if (again || !l) continue;
    const [x, y] = [((a[1] - b[1]) / l) * r, ((b[0] - a[0]) / l) * r];
    const box: P2[] = [[a[0] - x, a[1] - y], [b[0] - x, b[1] - y], [b[0] + x, b[1] + y], [a[0] + x, a[1] + y]];
    const deep = (list.rows[i]!.size[2] / mm - z) * scale;
    out.push({ segs: segsOf(box.map((p, k) => ({ a: p, b: box[(k + 1) % 4]! })), to, scale, fine), layer: `SIDE_${depthName(deep, unit)}`, deep });
  }
  // 옆면 홈: 위에서 본 네모(변을 따라간 길이와 깊이). 폭은 두께 방향이라 보이지 않으므로 도면층 이름에 앞면에서 홈까지와 함께 붙인다
  for (const { a, b, b1, a1, lo, hi, round } of slots[i]!) {
    const box = [a, b, b1, a1];
    const [deep, tall] = [(list.rows[i]!.size[2] / mm - hi) * scale, (hi - lo) * scale];
    out.push({ segs: segsOf(box.map((p, k) => ({ a: p, b: box[(k + 1) % 4]! })), to, scale, fine), layer: slotLayer(deep, tall, unit, round), deep, tall, ...(round ? { round } : {}) });
  }
  return out;
}
/** 565차: 줄마다의 윤곽을 저마다 (0, 0)에서(파일 단위) — 재단 배치가 화면 쪽에서 원판에 옮겨 놓는다 */
export function plateShapes(sheet: PlateSheet, mm: number): PlateLoop[][] {
  return sheet.rings.map((r, i) => drawn(sheet, i, reachOf(r), [0, 0], mm));
}

/**
 * 부품마다 하나씩 줄지어 놓는다(재료를 아끼는 배치가 아니다). 글은 부품 아래에 번호·이름과 개수·두께. label: 「{0}개 · 두께 {1}」을, loose: 그룹에 넣지 않은 것의 이름을 화면 언어로
 */
export function plateSheet(sheet: PlateSheet, mm: number, label: string, loose = LOOSE): { loops: DxfLoop[]; texts: DxfText[]; size: P2 } {
  const { list, rings: all } = sheet;
  const { unit, scale, fine } = fileUnit(mm);
  const boxes = all.map((r) => reachOf(r));
  const cells = boxes.map(([x0, y0, x1, y1]): P2 => [(x1 - x0) * scale, (y1 - y0) * scale]);
  // 글자 높이: 가운데 크기 부품 길이의 1/25(3~30 mm)
  const mid = cells.map((c) => c[0]).sort((a, b) => a - b)[cells.length >> 1] ?? 0;
  const least = unit === 'in' ? 0.125 : 3;
  const h = Math.min(10 * least, Math.max(least, mid / 25));
  const name = (i: number): string[] => {
    const r = list.rows[i]!;
    const thick = String(Number((r.size[2] / (unit === 'in' ? 25.4 : 1)).toFixed(unit === 'in' ? 4 : 2)));
    return [`${i + 1}. ${r.names[0] === LOOSE ? loose : r.names[0]!}${r.names.length > 1 ? ` +${r.names.length - 1}` : ''}`, label.replace('{0}', () => String(r.count)).replace('{1}', () => `${thick} ${unit}`)];
  };
  const room = cells.map((c, i): P2 => [Math.max(c[0], ...name(i).map((s) => wide(s) * h)), c[1] + 4 * h]);
  const space = 2 * h;
  const row = Math.max(room.reduce((w, c) => Math.max(w, c[0]), 0), Math.sqrt(room.reduce((s, c) => s + (c[0] + space) * (c[1] + space), 0) * 1.5));
  // 위에서 아래로 놓는다: 첫 줄이 맨 위
  const at: P2[] = [];
  let [x, y, tall, right] = [0, 0, 0, 0];
  room.forEach((c, i) => {
    if (x && x + c[0] > row) [x, y, tall] = [0, y - tall - space, 0];
    at[i] = [x, y - cells[i]![1]];
    tall = Math.max(tall, c[1]);
    x += c[0] + space;
    right = Math.max(right, x - space);
  });
  const bottom = y - tall;
  const loops: DxfLoop[] = [];
  const texts: DxfText[] = [];
  const put = (v: number): number => Math.round(v * fine) / fine;
  all.forEach((_, i) => {
    const [left, base] = [at[i]![0], at[i]![1] - bottom];
    for (const l of drawn(sheet, i, boxes[i]!, [left, base], mm)) loops.push(l);
    name(i).forEach((text, k) => texts.push({ at: [put(left), put(base - (1.6 + 1.7 * k) * h)], h: put(h), text }));
  });
  return { loops, texts, size: [put(right), put(-bottom)] };
}
