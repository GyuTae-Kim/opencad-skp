/**
 * 568차: 속이 막힌 빈 데 — 한 그룹 안의 떨어진 덩이 가운데 다른 닫힌 덩이의 속에 통째로 든 것이 「빈 데의 벽」(안쪽 껍데기)인지 그 안에 든 물건인지 가른다(순수 셈). plates.ts가 덩이가 둘 이상인 그룹에서만 부른다.
 *
 * - 든 것: 덩이 전체가 다른 닫힌 덩이가 두른 속에 있다(맞닿은 것은 든 것, 뚫고 나간 것은 아니다). 열린 상자(서랍)의 우묵한 데는 그 입체의 바깥이라 거기 둔 판은 들지 않는다.
 * - 차례: 빈 데 안에 든 것은 늘 물건이고, 물건 안에 든 것만 빈 데의 벽일 수 있다. 빈 데는 재료를 등지고 속을 보므로, 두른 덩이가 바깥을 보고 든 덩이가 속을 보면 빈 데의 벽이다. 둘 다 바깥을 보면 물건이다.
 * - 보는 쪽: 면의 앞. 한쪽에만 재질을 칠했으면 칠한 쪽(뒤집힌 면에 칠한 진짜 판을 지킨다). 섞였으면 넓이가 많은 쪽.
 * - 두른 덩이가 속을 보고 든 덩이가 바깥을 보는 것은 통째로 뒤집힌 빈 상자이거나, 안에서 보려고 면을 뒤집은 방에 떠 있는 물건이다. 든 것들의 부피가 두른 것의 1/3을 넘을 때만 빈 데로 본다(진짜 판을 잃는 것이 판 하나가 더 나오는 것보다 나쁘다).
 * - 셈의 양: 보는 쪽이 모두 같으면 빈 데가 있을 수 없어 바로 끝난다. 아니면 둘레 상자(가장 넓은 면에 맞춘 축)를 나무로 찾아 상자째 든 짝만 보고, 짝마다 삼각형 나무로 닿는 것만 견준다.
 */
import { cross, dot, type Faces, type Net, unit } from './outline';
import type { V3 } from './remesh';

/** 떨어진 덩이 하나. sign: 면마다 바깥을 보는 쪽(닫히지 않았으면 null) */
export interface Shell {
  list: readonly number[];
  sign: ReadonlyMap<number, number> | null;
}
type Box = ArrayLike<number>;

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const boxOf = (pts: readonly V3[]): number[] => {
  const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const p of pts) for (let k = 0; k < 3; k++) [box[k], box[k + 3]] = [Math.min(box[k]!, p[k]!), Math.max(box[k + 3]!, p[k]!)];
  return box;
};
const near = (a: Box, b: Box, by: number): boolean => [0, 1, 2].every((k) => a[k]! <= b[k + 3]! + by && b[k]! <= a[k + 3]! + by);
/** a가 b를 품나 */
const holds = (a: Box, b: Box, by: number): boolean => [0, 1, 2].every((k) => a[k]! <= b[k]! + by && a[k + 3]! >= b[k + 3]! - by);

/** 상자들의 나무: 긴 쪽으로 반씩 나눈다 */
class Tree {
  private readonly order: number[];
  private readonly nodes: number[][] = [];
  constructor(private readonly boxes: readonly (readonly number[])[]) {
    this.order = boxes.map((_, i) => i);
    if (boxes.length) this.build(1, 0, boxes.length);
  }
  private build(at: number, lo: number, hi: number): void {
    const { boxes, order, nodes } = this;
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = lo; i < hi; i++) for (let k = 0; k < 3; k++) [box[k], box[k + 3]] = [Math.min(box[k]!, boxes[order[i]!]![k]!), Math.max(box[k + 3]!, boxes[order[i]!]![k + 3]!)];
    nodes[at] = box;
    if (hi - lo <= 4) return;
    const wide = (k: number): number => box[k + 3]! - box[k]!;
    const axis = [0, 1, 2].reduce((m, k) => (wide(k) > wide(m) ? k : m));
    const half = order.slice(lo, hi).sort((a, b) => boxes[a]![axis]! + boxes[a]![axis + 3]! - boxes[b]![axis]! - boxes[b]![axis + 3]!);
    half.forEach((v, i) => (order[lo + i] = v));
    const mid = (lo + hi) >> 1;
    this.build(2 * at, lo, mid);
    this.build(2 * at + 1, mid, hi);
  }
  /** 맞는 상자마다 see를 부른다(참을 돌려주면 그만). fit은 여러 상자를 두른 상자에도 맞아야 한다 */
  some(fit: (box: Box) => boolean, see: (i: number) => boolean): boolean {
    const { boxes, order, nodes } = this;
    const go = (at: number, lo: number, hi: number): boolean => {
      if (!fit(nodes[at]!)) return false;
      if (hi - lo <= 4) {
        for (let i = lo; i < hi; i++) if (fit(boxes[order[i]!]!) && see(order[i]!)) return true;
        return false;
      }
      const mid = (lo + hi) >> 1;
      return go(2 * at, lo, mid) || go(2 * at + 1, mid, hi);
    };
    return order.length > 0 && go(1, 0, order.length);
  }
}

const toSegment = (p: V3, a: V3, b: V3): number => {
  const [d, e] = [sub(b, a), sub(p, a)];
  const l = dot(d, d);
  return Math.hypot(...sub(p, mix(a, b, l ? Math.max(0, Math.min(1, dot(d, e) / l)) : 0)));
};
/** 어느 면이나 변과도 나란하지 않게 고른 방향들(축은 덩이의 넓은 면에 맞춰져 있다) */
const WAYS = ([[0.2917, 0.4583, 0.8391], [-0.5417, 0.3191, 0.7773], [0.6131, -0.7219, 0.3217], [0.8713, 0.2239, -0.4367], [-0.1873, -0.8887, -0.4181]] as V3[]).map(unit);

/** 닫힌 덩이의 삼각형들 */
class Skin {
  private readonly tree: Tree;
  constructor(
    readonly tris: readonly (readonly [V3, V3, V3])[],
    private readonly eps: number,
  ) {
    this.tree = new Tree(tris.map(boxOf));
  }
  /** 점이 겉에 닿았나 */
  touches(p: V3): boolean {
    const { tris, eps } = this;
    return this.tree.some((b) => near(b, [...p, ...p], eps), (i) => {
      const [a, b, c] = tris[i]!;
      const n = cross(sub(b, a), sub(c, a));
      if (Math.abs(dot(n, sub(p, a))) > eps * Math.hypot(...n)) return false;
      const over = ([[a, b], [b, c], [c, a]] as const).every(([s, t]) => dot(cross(sub(t, s), sub(p, s)), n) > 0);
      return over || Math.min(toSegment(p, a, b), toSegment(p, b, c), toSegment(p, c, a)) <= eps;
    });
  }
  /** 점이 두른 속에 있나: 한쪽으로 그은 줄이 겉을 지나는 수가 홀수. 변 가까이를 지나면 다른 방향으로 다시 */
  inside(p: V3): boolean {
    const { tris, eps } = this;
    let odd = false;
    for (const d of WAYS) {
      odd = false;
      const line = (b: Box): boolean => {
        let [from, to] = [0, Infinity];
        for (let k = 0; k < 3; k++) {
          const [x, y] = [(b[k]! - eps - p[k]!) / d[k]!, (b[k + 3]! + eps - p[k]!) / d[k]!];
          [from, to] = [Math.max(from, Math.min(x, y)), Math.min(to, Math.max(x, y))];
        }
        return from <= to;
      };
      const unsure = this.tree.some(line, (i) => {
        const [a, b, c] = tris[i]!;
        const n = cross(sub(b, a), sub(c, a));
        const [l, s] = [Math.hypot(...n), dot(n, d)];
        if (!l || Math.abs(s) < 1e-7 * l) return false;
        const t = dot(n, sub(a, p)) / s;
        if (t < 0) return false;
        const q: V3 = [p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t];
        // 변마다 안쪽으로 떨어진 거리
        const least = ([[a, b], [b, c], [c, a]] as const).reduce((m, [u, v]) => Math.min(m, dot(cross(sub(v, u), sub(q, u)), n) / l / (Math.hypot(...sub(v, u)) || 1)), Infinity);
        if (Math.abs(least) < eps) return true;
        if (least > 0) odd = !odd;
        return false;
      });
      if (!unsure) break;
    }
    return odd;
  }
  /** a–b를 겉과 만나는 데마다 나눈 토막들의 가운데(만나지 않으면 없다). 모서리를 스치기만 해도 나누므로, 정말 지나갔는지는 가운데가 어느 쪽인지로 본다 */
  parts(a: V3, b: V3): V3[] {
    const { tris, eps } = this;
    const box = boxOf([a, b]);
    const cuts: number[] = [];
    this.tree.some((x) => near(x, box, 0), (i) => {
      const [p, q, r] = tris[i]!;
      const n = unit(cross(sub(q, p), sub(r, p)));
      const [x, y] = [dot(n, sub(a, p)), dot(n, sub(b, p))];
      if (!((x > eps && y < -eps) || (x < -eps && y > eps))) return false;
      const at = mix(a, b, x / (x - y));
      if (([[p, q], [q, r], [r, p]] as const).every(([s, t]) => dot(cross(sub(t, s), sub(at, s)), n) >= 0)) cuts.push(x / (x - y));
      return false;
    });
    if (!cuts.length) return [];
    const at = [0, ...cuts.sort((x, y) => x - y), 1];
    return at.slice(1).map((t, k) => mix(a, b, (t + at[k]!) / 2));
  }
  /** 속이면 1, 밖이면 -1, 겉에 닿았으면 0 */
  side(p: V3): number {
    return this.touches(p) ? 0 : this.inside(p) ? 1 : -1;
  }
  /** 상자에 닿는 삼각형의 변 가운데 맞는 것이 있나 */
  edge(box: Box, see: (a: V3, b: V3) => boolean): boolean {
    return this.tree.some((x) => near(x, box, 0), (i) => {
      const [a, b, c] = this.tris[i]!;
      return see(a, b) || see(b, c) || see(c, a);
    });
  }
}

interface Body {
  /** shells의 몇째 */
  i: number;
  /** 보는 쪽: 바깥 1, 속 -1, 반반 0 */
  look: number;
  volume: number;
  box: number[];
  skin?: Skin;
}

/** 덩이마다: 빈 데의 벽이면 그 빈 데가 난 덩이의 번호, 아니면 -1. seen: 면의 보이는 쪽(앞 1, 뒤 -1), tol: 한 점으로 보는 거리 */
export function cavities(faces: Faces, net: Net, shells: readonly Shell[], seen: (f: number) => 1 | -1, tol: number): number[] {
  const out = shells.map(() => -1);
  const eps = 4 * tol;
  const looks = shells.map(({ list, sign }) => {
    if (!sign) return 0;
    const [s, all] = list.reduce(([s, n], f) => [s + faces.area[f]! * sign.get(f)! * seen(f), n + faces.area[f]!], [0, 0]);
    return Math.abs(s) > 1e-6 * all ? Math.sign(s) : 0;
  });
  // 서로 다른 쪽을 보는 것이 없으면 빈 데가 없다
  if (!looks.includes(1) || !looks.includes(-1)) return out;

  // 축: 가장 넓은 면과 그 면의 가장 긴 변. 그룹이 어떻게 놓였든 둘레 상자가 꼭 맞는다
  const big = shells.flatMap((s) => (s.sign ? s.list : [])).reduce((m, f) => (faces.area[f]! > faces.area[m]! ? f : m), shells.find((s) => s.sign)!.list[0]!);
  const [o, w] = [faces.c[big]!, faces.n[big]!];
  const rim = net.rim.get(big)!;
  let u: V3 = [0, 0, 0];
  for (let k = 0; k < rim.length; k += 2) {
    const d = sub(net.weld.p[rim[k + 1]!]!, net.weld.p[rim[k]!]!);
    if (Math.hypot(...d) > Math.hypot(...u)) u = d;
  }
  u = unit(sub(u, mix([0, 0, 0], w, dot(u, w))));
  const v = cross(w, u);
  const local: V3[] = [];
  const at = (i: number): V3 => {
    let p = local[i];
    if (!p) {
      const d = sub(net.weld.p[i]!, o);
      local[i] = p = [dot(d, u), dot(d, v), dot(d, w)];
    }
    return p;
  };

  const bodies = shells.flatMap(({ list, sign }, i): Body[] => {
    if (!sign) return [];
    const c = faces.c[list[0]!]!;
    const volume = Math.abs(list.reduce((n, f) => n + sign.get(f)! * faces.area[f]! * dot(faces.n[f]!, sub(faces.c[f]!, c)), 0) / 3);
    return [{ i, look: looks[i]!, volume, box: boxOf(list.flatMap((f) => net.rim.get(f)!.map(at))) }];
  });
  const skin = (b: Body): Skin =>
    (b.skin ??= new Skin(
      shells[b.i]!.list.flatMap((f) =>
        Array.from({ length: faces.count[f]! }, (_, k) => faces.tri(faces.item[f]!, faces.start[f]! + k).map((p) => net.weld.id(p, false)) as V3)
          .filter(([a, b, c]) => a !== b && b !== c && c !== a)
          .map((t) => t.map(at) as [V3, V3, V3]),
      ),
      eps,
    ));
  /** b가 a의 속에 통째로 들었나 */
  const within = (b: Body, a: Body): boolean => {
    const [inner, outer] = [skin(b), skin(a)];
    let deep = false;
    const seenAt = new Set<V3>();
    const good = (p: V3): boolean => {
      const s = outer.side(p);
      if (s > 0) deep = true;
      return s >= 0;
    };
    for (const t of inner.tris) {
      if (!good([0, 1, 2].map((k) => (t[0][k]! + t[1][k]! + t[2][k]!) / 3) as V3)) return false;
      // 점은 번호마다 하나라 같은 점은 한 번만 본다
      for (const p of t) if (!seenAt.has(p) && seenAt.add(p) && !good(p)) return false;
    }
    if (!deep) return false;
    // 끝은 모두 속이어도 도중에 밖으로 나가거나(우묵한 데를 건넘), 두른 것의 변이 이 덩이를 지난다(뚫린 구멍의 벽)
    const leaves = (p: V3, q: V3): boolean => outer.parts(p, q).some((m) => outer.side(m) < 0);
    for (const [p, q, r] of inner.tris) if (leaves(p, q) || leaves(q, r) || leaves(r, p)) return false;
    return !outer.edge(b.box, (p, q) => inner.side(p) > 0 || inner.parts(p, q).some((m) => inner.side(m) > 0));
  };

  // 두른 것 가운데 가장 작은 것을 찾는다
  const tree = new Tree(bodies.map((b) => b.box));
  const size = ({ box }: Body): number => (box[3]! - box[0]!) * (box[4]! - box[1]!) * (box[5]! - box[2]!);
  const holder = new Map<Body, Body>();
  for (const b of bodies) {
    const list: Body[] = [];
    tree.some((x) => holds(x, b.box, eps), (k) => {
      if (bodies[k]!.volume > b.volume) list.push(bodies[k]!);
      return false;
    });
    const a = list.sort((x, y) => size(x) - size(y)).find((a) => within(b, a));
    if (a) holder.set(b, a);
  }
  // 두른 것부터 정한다. 그 안에 든 것은 부피가 더 작다
  const inside = new Map<Body, Body[]>();
  for (const [b, a] of holder) {
    if (a.look * b.look >= 0) continue;
    const l = inside.get(a);
    if (l) l.push(b);
    else inside.set(a, [b]);
  }
  for (const [a, list] of [...inside].sort((x, y) => y[0].volume - x[0].volume)) {
    if (out[a.i]! >= 0 || (a.look < 0 && list.reduce((n, b) => n + b.volume, 0) * 3 <= a.volume)) continue;
    for (const b of list) out[b.i] = a.i;
  }
  return out;
}
