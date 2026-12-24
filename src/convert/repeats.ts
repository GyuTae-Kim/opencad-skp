/**
 * 587차: 판 부품에서 모양과 방향이 같고 자리만 옮겨 놓은 그룹을 찾는다(순수 셈). 주방 하나에 같은 선반과 옆판, 서랍이 여러 번 놓이므로 한 번 읽은 것을 옮겨 쓴다.
 *
 * - 컴포넌트의 이름이나 정의가 아니라 면과 모서리의 좌표를 견준다: 복사해 놓은 그룹도 찾고, 같은 정의라도 늘이거나 돌려 놓은 것은 저마다 읽는다(보는 쪽과 긴 쪽이 달라 답이 다를 수 있다).
 * - 면마다 앞뒤의 재질이 같고, 모든 점과 모서리의 선이 같은 만큼 옮겨져 있어야 한다. 차이는 64비트 좌표의 어림만 봐준다(1e-7 mm).
 * - 셈의 양: 넓이와 면의 방향에서 낸 수가 같은 그룹하고만 점을 견주므로 점의 수에 비례한다.
 */
import { dot, type Faces, type Lines, push } from './outline';
import type { Pad, Plate } from './plates';
import type { V3 } from './remesh';

/** 같은 자리로 볼 차이(mm) */
const NEAR_MM = 1e-7;
/** 돌려 놓은 것을 가려낼, 어느 축과도 나란하지 않은 방향 */
const ASKEW: V3 = [0.36, 0.48, 0.8];
/** 수의 칸(크기에 비례한다). 칸의 폭은 1e-7배쯤이다 */
const cellOf = (v: number): string => {
  const e = Math.floor(Math.log2(v));
  return `${e}|${Math.floor((v / 2 ** e) * 1e7)}`;
};

export class Repeats {
  /** 넓이와 방향에서 낸 수의 칸 → 먼저 본 그룹들 */
  private readonly seen = new Map<string, { node: number; sum: number }[]>();
  private readonly near: number;
  constructor(
    private readonly faces: Faces,
    private readonly lines: Lines,
    mm: number,
    /** 두 그물의 앞뒤 재질이 같은가 */
    private readonly alike: (a: number, b: number) => boolean,
  ) {
    this.near = NEAR_MM / mm;
  }

  /** 먼저 본 그룹 가운데 옮겨 놓은 자리만 다른 것과 거기서 옮긴 거리. 없으면 이 그룹을 적어 둔다. tol: 이 그룹의 허용치(다르면 같은 답이 아니다) */
  find(node: number, tol: number): { node: number; by: V3 } | null {
    const { faces } = this;
    const list = faces.byNode.get(node)!;
    const way = (f: number): number => dot(faces.n[f]!, ASKEW);
    const sum = list.reduce((s, f) => s + faces.area[f]! * (1 + way(f) ** 2), faces.area[list[0]!]! * way(list[0]!));
    const slack = 1e-9 * sum;
    const key = (v: number): string => `${list.length}|${this.lines.get(node)?.length ?? 0}|${tol}|${cellOf(v)}`;
    // 칸 끝에 걸친 수는 이웃 칸도 본다
    for (const k of new Set([key(sum - slack), key(sum + slack)]))
      for (const x of this.seen.get(k) ?? []) {
        const by = Math.abs(x.sum - sum) <= slack ? this.moved(x.node, node) : null;
        if (by) return { node: x.node, by };
      }
    push(this.seen, key(sum), { node, sum });
    return null;
  }

  /** b가 a를 옮겨만 놓은 것이면 그 거리 */
  private moved(a: number, b: number): V3 | null {
    const { faces, near } = this;
    const { meshes } = faces.scene;
    const [p, q] = [faces.byNode.get(a)!, faces.byNode.get(b)!];
    if (p.some((f, i) => faces.count[f] !== faces.count[q[i]!] || !this.alike(faces.item[f]!, faces.item[q[i]!]!))) return null;
    const by: V3 = [NaN, NaN, NaN];
    for (const [i, f] of p.entries()) {
      const { positions: P, indices: I, origin: o } = meshes[faces.item[f]!]!;
      const { positions: Q, indices: J, origin: r } = meshes[faces.item[q[i]!]!]!;
      const [s, t] = [3 * faces.start[f]!, 3 * faces.start[q[i]!]!];
      for (let k = 0; k < 3 * faces.count[f]!; k++) {
        const [u, v] = [3 * (I ? I[s + k]! : s + k), 3 * (J ? J[t + k]! : t + k)];
        for (let c = 0; c < 3; c++) {
          const d = Q[v + c]! + (r?.[c] ?? 0) - (P[u + c]! + (o?.[c] ?? 0));
          if (Number.isNaN(by[c]!)) by[c] = d;
          else if (!(Math.abs(d - by[c]!) <= near)) return null;
        }
      }
    }
    const [l, m] = [this.lines.get(a) ?? [], this.lines.get(b) ?? []];
    const far = (x: V3, y: V3): boolean => x.some((v, c) => !(Math.abs(y[c]! - v - by[c]!) <= near));
    /** 원·호의 번호는 놓일 때마다 다르므로 저마다 하나의 짝이 있는지로 */
    const [to, from] = [new Map<string, string>(), new Map<string, string>()];
    for (const [i, x] of l.entries()) {
      const y = m[i]!;
      if (x.cls !== y.cls || !x.curve !== !y.curve || (to.get(x.curve) ?? y.curve) !== y.curve || (from.get(y.curve) ?? x.curve) !== x.curve || far(x.a, y.a) || far(x.b, y.b)) return null;
      to.set(x.curve, y.curve);
      from.set(y.curve, x.curve);
    }
    return by;
  }

  /** 읽은 판을 옮긴 자리에. own: 노드의 일부이면 그 면들 */
  shift(p: Plate, node: number, by: V3, own?: readonly number[]): Plate {
    const to = (v: V3): V3 => [v[0] + by[0], v[1] + by[1], v[2] + by[2]];
    const pad = ({ n, c, edges }: Pad): Pad => ({ n, c: to(c), edges: edges.map((v, k) => v + by[k % 3]!) });
    return { ...p, node, ...(own ? { own } : {}), pose: { ...p.pose, o: to(p.pose.o) }, dark: p.dark.map(to), pads: p.pads.map(pad), ...(p.turn ? { turn: this.shift(p.turn, node, by) } : {}) };
  }
}
