/**
 * 590차: 치수 도면의 선 — 부품들을 한 방향에서 나란히 본 선을 보이는 것과 가려진 것으로 나눈다(순수 셈, DOM 없음). sizeview.ts가 누를 때 받아 쓴다.
 * 상자 나무(Boxes)는 같은 주인의 OpenCAD STEP 뷰어 src/app/project.ts에서 옮겼다. 가리는 셈은 이 앱의 것이다: SketchUp의 면은 모두 평면이라 삼각형으로 셈해도 어림이 아니다.
 *
 * - 선: 모형에 그려진 모서리(부르는 쪽이 부드러운 것과 숨긴 것을 빼고 준다)와, 둥근 것의 겉선. 겉선은 이웃한 두 삼각형이 보는 방향에서 한쪽에 겹쳐 놓이는 변이다.
 *   면의 앞뒤를 보지 않으므로 뒤집힌 면이 섞여도 같다. 숨겨 둔 모서리는 겉선으로도 그리지 않는다(이어 붙인 상판의 금처럼 일부러 숨긴 것)
 * - 가림: 선 하나마다 그 앞에 놓인 삼각형이 덮는 구간을 바로 구해 합친다. 삼각형을 EPS만큼 넓혀 덮으므로 한 면을 나눈 금 사이로 뒤의 선이 새지 않고, 끝은 넓히기 전의 자리로 되돌린다.
 *   면 위에 놓인 선(그 면의 테두리, 맞댄 판의 모서리)은 깊이가 같아 가리지 않는다. 앞뒤 어느 쪽에서 보아도 면은 가린다(SketchUp의 면처럼)
 * - 겹쳐 놓이는 선은 하나만: 보이는 것이 먼저고, 긴 것이 먼저다. 그래서 앞모서리 바로 뒤의 뒷모서리나 맞닿은 두 판의 모서리가 겹쳐 나오지 않는다. 곧게 이어진 토막은 하나로 잇는다
 * - 일의 양: 선마다 그 둘레 네모에 닿는 삼각형(상자 나무로 찾는다 — 앞에 있는 것만). 삼각형 n개와 선 m개에서 나무 만들기 n log n, 찾기 m × (log n + 닿은 수). 나눠 돌 수 있게 generator다
 */
import type { P2 } from './dxf';

type V3 = readonly [number, number, number];

/** 상자가 이보다 많으면 크기대로 나무를 가른다. 가르는 크기의 갈래 수(네 배씩) */
const MANY = 1024;
const SIZES = 12;
/** 2D 상자 나무: 상자마다 x0 · y0 · x1 · y1과 보는 사람에 가장 가까운 깊이. 많으면 크기가 비슷한 것끼리 나무를 따로 둔다(긴 것과 잔 것이 섞이면 가지마다 넓어진다) */
export class Boxes {
  private roots = 0;
  private readonly order: Uint32Array;
  private readonly at: Float32Array;
  private readonly kid: Int32Array;
  private readonly stack = new Int32Array(160);
  constructor(private readonly box: Float32Array, now = true) {
    const n = box.length / 5;
    this.order = new Uint32Array(n);
    this.at = new Float32Array(Math.max(1, n) * 5);
    this.kid = new Int32Array(Math.max(1, n) * 2);
    const steps = this.build();
    while (now && !steps.next().done);
  }
  /** 상자가 많을 때 조금씩 나눠 짓는다 */
  static *grow(box: Float32Array): Generator<void, Boxes> {
    const out = new Boxes(box, false);
    yield* out.build();
    return out;
  }
  private *build(): Generator<void> {
    const { order, box } = this;
    const n = order.length;
    const todo: [node: number, lo: number, hi: number][] = [];
    if (n > MANY) {
      const span = (i: number): number => Math.max(box[i * 5 + 2]! - box[i * 5]!, box[i * 5 + 3]! - box[i * 5 + 1]!);
      let most = 0;
      for (let i = 0; i < n; i++) most = Math.max(most, span(i));
      const size = Uint8Array.from({ length: n }, (_, i) => Math.min(SIZES - 1, Math.floor(Math.log2(most / span(i)) / 2) || 0));
      const from = new Uint32Array(SIZES + 1);
      for (const k of size) from[k + 1]!++;
      for (let k = 0; k < SIZES; k++) {
        from[k + 1]! += from[k]!;
        if (from[k + 1]! > from[k]!) todo.push([todo.length, from[k]!, from[k + 1]!]);
      }
      for (let i = 0; i < n; i++) order[from[size[i]!]!++] = i;
      yield;
    } else {
      for (let i = 0; i < n; i++) order[i] = i;
      todo.push([0, 0, n]);
    }
    let used = (this.roots = todo.length);
    let done = 0;
    for (let q = todo.pop(); q; q = todo.pop()) {
      const [node, lo, hi] = q;
      if ((done += hi - lo) > 20_000) {
        done = 0;
        yield;
      }
      const b = [Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let i = lo; i < hi; i++) {
        const o = order[i]! * 5;
        for (let k = 0; k < 2; k++) b[k] = Math.min(b[k]!, box[o + k]!);
        for (let k = 2; k < 5; k++) b[k] = Math.max(b[k]!, box[o + k]!);
      }
      this.at.set(b, node * 5);
      if (hi - lo <= 4) {
        // 잎: [처음, ~끝]
        this.kid[node * 2] = lo;
        this.kid[node * 2 + 1] = ~hi;
        continue;
      }
      const mid = (lo + hi) >> 1;
      this.select(lo, hi - 1, mid, b[2]! - b[0]! >= b[3]! - b[1]! ? 0 : 1);
      const kid = used;
      used += 2;
      this.kid[node * 2] = kid;
      this.kid[node * 2 + 1] = kid + 1;
      todo.push([kid, lo, mid], [kid + 1, mid, hi]);
    }
  }
  /** order[mid]의 앞은 모두 작거나 같고 뒤는 모두 크거나 같게 */
  private select(lo: number, hi: number, mid: number, axis: number): void {
    const { order, box } = this;
    const key = (i: number): number => box[order[i]! * 5 + axis]! + box[order[i]! * 5 + 2 + axis]!;
    while (hi > lo) {
      const pivot = key((lo + hi) >> 1);
      let [i, j] = [lo, hi];
      while (i <= j) {
        while (key(i) < pivot) i++;
        while (key(j) > pivot) j--;
        if (i <= j) {
          const t = order[i]!;
          order[i++] = order[j]!;
          order[j--] = t;
        }
      }
      if (mid <= j) hi = j;
      else if (mid >= i) lo = i;
      else return;
    }
  }
  /** 상자와 닿고 깊이가 z 이상인 것마다 visit. visit이 true면 그만둔다 */
  query(x0: number, y0: number, x1: number, y1: number, z: number, visit: (i: number) => boolean | void): void {
    const { at, kid, order, box, stack } = this;
    let top = this.roots;
    for (let k = 0; k < top; k++) stack[k] = k;
    while (top) {
      const o = stack[--top]!;
      if (at[o * 5]! > x1 || at[o * 5 + 2]! < x0 || at[o * 5 + 1]! > y1 || at[o * 5 + 3]! < y0 || at[o * 5 + 4]! < z) continue;
      const [a, b] = [kid[o * 2]!, kid[o * 2 + 1]!];
      if (b >= 0) {
        stack[top++] = a;
        stack[top++] = b;
        continue;
      }
      for (let k = a; k < ~b; k++) {
        const i = order[k]!;
        const q = i * 5;
        if (box[q]! > x1 || box[q + 2]! < x0 || box[q + 1]! > y1 || box[q + 3]! < y0 || box[q + 4]! < z) continue;
        if (visit(i)) return;
      }
    }
  }
}

/** 같은 자리로 볼 거리(mm). 큰 모형에서는 좌표의 반올림만큼 는다(tolOf) */
const TOL = 0.01;
export const tolOf = (span: number): number => Math.max(TOL, 4e-7 * span);

/** 같은 자리의 점에 같은 번호를 준다. 칸의 끝에 걸린 값은 이웃 칸도 본다 */
export class Weld {
  readonly at: number[] = [];
  private readonly head = new Map<number, number>();
  private readonly next: number[] = [];
  private readonly cell: number[] = [];
  constructor(private readonly tol: number) {}
  id(x: number, y: number, z: number): number {
    const [i, j, k] = [Math.round(x / this.tol), Math.round(y / this.tol), Math.round(z / this.tol)];
    const side = (v: number, c: number): number => (Math.abs(v / this.tol - c) > 0.4 ? (v / this.tol > c ? 1 : -1) : 0);
    const [p, q, r] = [side(x, i), side(y, j), side(z, k)];
    for (let m = 0; m < 8; m++) {
      if ((m & 1 && !p) || (m & 2 && !q) || (m & 4 && !r)) continue;
      const [u, v, w] = [m & 1 ? i + p : i, m & 2 ? j + q : j, m & 4 ? k + r : k];
      for (let c = this.head.get(this.hash(u, v, w)) ?? -1; c >= 0; c = this.next[c]!) if (this.cell[3 * c] === u && this.cell[3 * c + 1] === v && this.cell[3 * c + 2] === w) return c;
    }
    const id = this.next.length;
    const h = this.hash(i, j, k);
    this.at.push(x, y, z);
    this.cell.push(i, j, k);
    this.next.push(this.head.get(h) ?? -1);
    this.head.set(h, id);
    return id;
  }
  private hash(i: number, j: number, k: number): number {
    return Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791);
  }
}

/** 보는 방향과 상관없이 한 번만 구해 두는 것 */
export interface Shape {
  /** 삼각형(아홉 수씩, mm) */
  tris: Float64Array;
  /** 그려진 모서리(여섯 수씩) */
  edges: Float64Array;
  /** 그려지지 않은 변 가운데 겉선이 될 수 있는 것: 두 끝(여섯 수)과 이웃한 삼각형마다의 셋째 점 */
  folds: { ends: Float64Array; third: Float64Array[] };
  /** 부드럽게 이어진 데의 점마다(같은 자리는 하나) 이웃한 면들의 법선 */
  round: { p: V3; normals: V3[] }[];
  tol: number;
}
const sub = (a: ArrayLike<number>, i: number, j: number, c: number): number => a[i + c]! - a[j + c]!;

/** 변 하나에 붙은 삼각형: 셋째 점과 법선 */
interface Side {
  a: number;
  b: number;
  with: { c: number; n: V3 }[];
}
const FAR = 2 ** 26;
const keyOf = (a: number, b: number): number => (a < b ? a * FAR + b : b * FAR + a);
/** 이웃을 찾지 못한 변을, 그 위에 놓인 다른 그런 변의 끝에서 나눠 다시 짝짓는다: 면을 삼각형으로 나누며 곧은 변의 가운데 점을 버린 것. 일의 양: 그런 변의 수 × 둘레에 닿는 것 */
function mend(sides: Map<number, Side>, P: readonly number[], tol: number): void {
  const ones = [...sides].filter(([, s]) => s.with.length === 1);
  if (ones.length < 3) return;
  const box = new Float32Array(5 * ones.length);
  ones.forEach(([, { a, b }], i) => {
    for (let c = 0; c < 2; c++) {
      box[5 * i + c] = Math.min(P[3 * a + c]!, P[3 * b + c]!) - 2 * tol;
      box[5 * i + 2 + c] = Math.max(P[3 * a + c]!, P[3 * b + c]!) + 2 * tol;
    }
  });
  const tree = new Boxes(box);
  const cuts = new Map<number, { v: number; t: number }[]>();
  for (const v of new Set(ones.flatMap(([, { a, b }]) => [a, b]))) {
    const [x, y, z] = [P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!];
    tree.query(x, y, x, y, 0, (i) => {
      const { a, b } = ones[i]![1];
      if (v === a || v === b) return;
      const d = [0, 1, 2].map((c) => sub(P, 3 * b, 3 * a, c)), e = [x - P[3 * a]!, y - P[3 * a + 1]!, z - P[3 * a + 2]!];
      const l2 = d[0]! ** 2 + d[1]! ** 2 + d[2]! ** 2;
      const t = (d[0]! * e[0]! + d[1]! * e[1]! + d[2]! * e[2]!) / l2;
      if (!(t > 0 && t < 1) || Math.hypot(...d.map((w, c) => e[c]! - t * w)) > 2 * tol) return;
      cuts.set(i, [...(cuts.get(i) ?? []), { v, t }]);
    });
  }
  for (const [i, l] of cuts) {
    const [key, { a, b, with: own }] = ones[i]!;
    sides.delete(key);
    const line = [a, ...l.sort((p, q) => p.t - q.t).map((c) => c.v), b];
    for (let k = 0; k + 1 < line.length; k++) {
      const at = keyOf(line[k]!, line[k + 1]!);
      const had = sides.get(at);
      if (had) for (const x of own) had.with.push(x);
      else sides.set(at, { a: line[k]!, b: line[k + 1]!, with: [...own] });
    }
  }
}

/** bodies: 부품마다의 삼각형. 이웃은 한 부품 안에서만 본다(맞닿은 두 판의 변을 섞지 않게). silent: 숨겨 둔 모서리(여섯 수씩) */
export function* shapeOf(bodies: readonly Float64Array[], edges: Float64Array, silent: Float64Array = new Float64Array(0)): Generator<void, Shape> {
  const tris = new Float64Array(bodies.reduce((n, b) => n + b.length, 0));
  let n = 0;
  let [lo, hi] = [Infinity, -Infinity];
  for (const b of bodies) {
    tris.set(b, n);
    n += b.length;
    for (const v of b) {
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  const tol = tolOf(hi > lo ? hi - lo : 0);
  const weld = new Weld(tol);
  const P = weld.at;
  const told = new Set<number>();
  for (const l of [edges, silent])
    for (let k = 0; k < l.length; k += 6) {
      told.add(keyOf(weld.id(l[k]!, l[k + 1]!, l[k + 2]!), weld.id(l[k + 3]!, l[k + 4]!, l[k + 5]!)));
      if (k % 6144 === 0) yield;
    }
  const ends: number[] = [];
  const third: Float64Array[] = [];
  const round = new Map<number, V3[]>();
  let steps = 0;
  let from = 0;
  for (const body of bodies) {
    const sides = new Map<number, Side>();
    for (let k = from; k < from + body.length; k += 9) {
      if (++steps % 512 === 0) yield;
      const u = [0, 1, 2].map((c) => sub(tris, k + 3, k, c)), w = [0, 1, 2].map((c) => sub(tris, k + 6, k, c));
      const m = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
      const l = Math.hypot(m[0]!, m[1]!, m[2]!);
      const v = [k, k + 3, k + 6].map((i) => weld.id(tris[i]!, tris[i + 1]!, tris[i + 2]!));
      if (!l || v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) continue;
      const normal: V3 = [m[0]! / l, m[1]! / l, m[2]! / l];
      for (let i = 0; i < 3; i++) {
        const [a, b] = [v[i]!, v[(i + 1) % 3]!];
        const at = keyOf(a, b);
        if (told.has(at)) continue;
        const one = { c: v[(i + 2) % 3]!, n: normal };
        const had = sides.get(at);
        if (had) had.with.push(one);
        else sides.set(at, { a, b, with: [one] });
      }
    }
    from += body.length;
    mend(sides, P, tol);
    for (const [at, { a, b, with: l }] of sides) {
      if (told.has(at)) continue;
      const [x, y] = l;
      if (l.length === 2) {
        const [p, q] = [x!.n, y!.n];
        const bend = Math.hypot(p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]);
        const far = Math.abs([0, 1, 2].reduce((s, c) => s + p[c]! * sub(P, 3 * y!.c, 3 * a, c), 0));
        const along = [0, 1, 2].map((c) => sub(P, 3 * b, 3 * a, c));
        /** 셋째 점이 변의 어느 쪽인가 */
        const hand = (c3: number): number => {
          const d = [0, 1, 2].map((c) => sub(P, 3 * c3, 3 * a, c));
          return p[0] * (along[1]! * d[2]! - along[2]! * d[1]!) + p[1] * (along[2]! * d[0]! - along[0]! * d[2]!) + p[2] * (along[0]! * d[1]! - along[1]! * d[0]!);
        };
        // 한 평면을 나눈 금은 어느 쪽에서 보아도 겉선이 아니다
        if ((bend < 2e-3 || far < 0.2 * tol) && hand(x!.c) * hand(y!.c) < 0) continue;
        if (Math.abs(p[0] * q[0] + p[1] * q[1] + p[2] * q[2]) > 0.7) for (const v of [a, b]) {
          const had = round.get(v);
          if (had) had.push(p, q);
          else round.set(v, [p, q]);
        }
      }
      ends.push(P[3 * a]!, P[3 * a + 1]!, P[3 * a + 2]!, P[3 * b]!, P[3 * b + 1]!, P[3 * b + 2]!);
      third.push(Float64Array.from(l.flatMap(({ c }) => [P[3 * c]!, P[3 * c + 1]!, P[3 * c + 2]!])));
    }
  }
  return { tris, edges, folds: { ends: Float64Array.from(ends), third }, round: [...round].map(([v, normals]) => ({ p: [P[3 * v]!, P[3 * v + 1]!, P[3 * v + 2]!] as V3, normals })), tol };
}

/** 보는 틀(서로 직각인 단위 벡터): 오른쪽, 위, 보는 사람 쪽 */
export type Frame = readonly [right: V3, up: V3, to: V3];
export interface Line2 {
  a: P2;
  b: P2;
  hidden: boolean;
}
/** 덮은 구간과, 넓히기 전의 자리로 되돌린 두 끝 */
type Cover = [lo: number, hi: number, own0: number, own1: number];

/** 600차: 한 방향에서 본 것. 가리는 면을 한 번만 늘어놓고, 모형의 선과 다른 선(자른 자리의 테두리 · 치수선)을 저마다 나눈다 */
export interface Sight {
  /** 모형의 모서리와 겉선. of(603차): 그 가운데 이것들의 것만(가리는 것은 모두다) */
  own(of?: Pick<Shape, 'edges' | 'folds'>): Generator<void, Line2[]>;
  /** 그 선들(여섯 수씩, 옮기기 전의 좌표) */
  of(edges: Float64Array): Generator<void, Line2[]>;
  /** 그 점의 앞에 면이 있는가 */
  covered(p: V3): boolean;
}
/** 한 방향에서 본 선들(mm, 부품들의 좌표를 그 틀로 옮긴 것) */
export function* linesOf(s: Shape, frame: Frame): Generator<void, Line2[]> {
  return yield* (yield* sightOf(s, frame)).own();
}
export function* sightOf(s: Shape, [X, Y, N]: Frame): Generator<void, Sight> {
  const { tol } = s;
  const over = (a: ArrayLike<number>): Float64Array => {
    const out = new Float64Array(a.length);
    for (let k = 0; k < a.length; k += 3) {
      const [x, y, z] = [a[k]!, a[k + 1]!, a[k + 2]!];
      out[k] = X[0] * x + X[1] * y + X[2] * z;
      out[k + 1] = Y[0] * x + Y[1] * y + Y[2] * z;
      out[k + 2] = N[0] * x + N[1] * y + N[2] * z;
    }
    return out;
  };
  // ── 가리는 삼각형: 모로 선 것은 덮는 데가 없다 ──
  const P = over(s.tris);
  yield;
  const count = P.length / 9;
  const kept = new Uint32Array(count);
  /** 삼각형마다 도는 쪽(1 반시계, −1 시계)과 깊이의 기울기 */
  const turn = new Int8Array(count), slope = new Float64Array(2 * count);
  let n = 0;
  for (let t = 0; t < count; t++) {
    if (t % 16_384 === 16_383) yield;
    const k = 9 * t;
    const [ux, uy, uz, wx, wy, wz] = [sub(P, k + 3, k, 0), sub(P, k + 3, k, 1), sub(P, k + 3, k, 2), sub(P, k + 6, k, 0), sub(P, k + 6, k, 1), sub(P, k + 6, k, 2)];
    const area = ux * wy - uy * wx;
    const long = Math.max(Math.hypot(ux, uy), Math.hypot(wx, wy), Math.hypot(wx - ux, wy - uy));
    if (!(Math.abs(area) > 0.5 * tol * long)) continue;
    turn[t] = area > 0 ? 1 : -1;
    slope[2 * t] = (uz * wy - wz * uy) / area;
    slope[2 * t + 1] = (wz * ux - uz * wx) / area;
    kept[n++] = t;
  }
  const box = new Float32Array(5 * n);
  /** 상자는 32비트라 그만큼 넉넉히 */
  const pad = 2 * tol;
  for (let i = 0; i < n; i++) {
    if (i % 16_384 === 16_383) yield;
    const k = 9 * kept[i]!;
    box[5 * i] = Math.min(P[k]!, P[k + 3]!, P[k + 6]!) - pad;
    box[5 * i + 1] = Math.min(P[k + 1]!, P[k + 4]!, P[k + 7]!) - pad;
    box[5 * i + 2] = Math.max(P[k]!, P[k + 3]!, P[k + 6]!) + pad;
    box[5 * i + 3] = Math.max(P[k + 1]!, P[k + 4]!, P[k + 7]!) + pad;
    box[5 * i + 4] = Math.max(P[k + 2]!, P[k + 5]!, P[k + 8]!) + pad;
  }
  yield;
  const tree = yield* Boxes.grow(box);

  let pieces: number[] = [];
  let hid: boolean[] = [];
  const put = (a: ArrayLike<number>, i: number, from: number, to: number, hidden: boolean): void => {
    const at = (t: number, c: number): number => (t === 0 ? a[i + c]! : t === 1 ? a[i + 3 + c]! : a[i + c]! + t * sub(a, i + 3, i, c));
    pieces.push(at(from, 0), at(from, 1), at(to, 0), at(to, 1));
    hid.push(hidden);
  };
  /** 선 하나(여섯 수)를 보이는 토막과 가려진 토막으로 */
  const split = (E: Float64Array, i: number): void => {
    const [ax, ay, az, bx, by, bz] = [E[i]!, E[i + 1]!, E[i + 2]!, E[i + 3]!, E[i + 4]!, E[i + 5]!];
    const long = Math.hypot(bx - ax, by - ay);
    if (long < 2 * tol) return;
    const covers: Cover[] = [];
    tree.query(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by), Math.min(az, bz) + tol, (j) => {
      const t = kept[j]!;
      const k = 9 * t;
      const way = turn[t]!;
      let [lo, hi, own0, own1] = [0, 1, 0, 1];
      /** 두 끝의 값(0 이상이 안)으로 구간을 좁힌다. wide: 넓힌 만큼 */
      const clip = (f0: number, f1: number, wide: number): boolean => {
        if (f0 < 0 && f1 < 0) return false;
        const d = f1 - f0;
        if (f0 < 0) lo = Math.max(lo, -f0 / d);
        if (f1 < 0) hi = Math.min(hi, -f0 / d);
        if (f0 < wide && f1 >= wide) own0 = Math.max(own0, (wide - f0) / d);
        if (f1 < wide && f0 >= wide) own1 = Math.min(own1, (wide - f0) / d);
        return hi > lo;
      };
      let [near, far] = [Infinity, -Infinity];
      for (let e = 0; e < 3; e++) {
        const [p, q] = [k + 3 * e, k + 3 * ((e + 1) % 3)];
        const [dx, dy] = [sub(P, q, p, 0), sub(P, q, p, 1)];
        const l = way / Math.hypot(dx, dy);
        const f = (x: number, y: number): number => ((y - P[p + 1]!) * dx - (x - P[p]!) * dy) * l + tol;
        if (!clip(f(ax, ay), f(bx, by), tol)) return;
        const t = ((P[p]! - ax) * (bx - ax) + (P[p + 1]! - ay) * (by - ay)) / (long * long);
        near = Math.min(near, t);
        far = Math.max(far, t);
      }
      // 뾰족한 귀는 넓히면 길게 뻗으므로 꼭짓점까지만
      [lo, hi] = [Math.max(lo, near - tol / long), Math.min(hi, far + tol / long)];
      if (hi <= lo) return;
      const [gx, gy] = [slope[2 * t]!, slope[2 * t + 1]!];
      const lift = tol * (1 + 2 * Math.hypot(gx, gy));
      const above = (x: number, y: number, z: number): number => P[k + 2]! + gx * (x - P[k]!) + gy * (y - P[k + 1]!) - z - lift;
      if (!clip(above(ax, ay, az), above(bx, by, bz), 0)) return;
      const most = (20 * tol) / long;
      covers.push([lo, hi, Math.min(Math.max(own0, lo), lo + most), Math.max(Math.min(own1, hi), hi - most)]);
      return lo <= 0 && hi >= 1;
    });
    const min = (2 * tol) / long;
    covers.sort((p, q) => p[0] - q[0]);
    let at = 0;
    const show = (to: number): void => {
      if (to - at > min) put(E, i, at, to, false);
    };
    for (let c = 0; c < covers.length; ) {
      const lo = covers[c]![0];
      let [hi, from, to] = [-1, 1, 0];
      for (; c < covers.length && (hi < 0 || covers[c]![0] <= hi + min); c++) {
        const [l, h, own0, own1] = covers[c]!;
        if (l <= lo + 2 * min) from = Math.min(from, own0);
        // 끝은 가장 멀리 덮은 것들의 것
        if (h > hi + 2 * min) to = own1;
        else if (h >= hi - 2 * min) to = Math.max(to, own1);
        hi = Math.max(hi, h);
      }
      const [start, end] = [lo <= min ? 0 : from, hi >= 1 - min ? 1 : to];
      if (end - start <= min) continue;
      show(start);
      put(E, i, start - at <= min ? at : start, end, true);
      at = end;
    }
    show(1);
  };

  const edges = function* (list: Float64Array): Generator<void> {
    [pieces, hid] = [[], []];
    const E = over(list);
    for (let i = 0; i < E.length; i += 6) {
      split(E, i);
      if (i % 192 === 0) yield;
    }
  };
  return {
    *own(from = s) {
      yield* edges(from.edges);
      const F = over(from.folds.ends);
      for (let i = 0; i < F.length; i += 6) {
        if (i % 192 === 0) yield;
        const [dx, dy] = [sub(F, i + 3, i, 0), sub(F, i + 3, i, 1)];
        const long = Math.hypot(dx, dy);
        if (long < 2 * tol) continue;
        const T = from.folds.third[i / 6]!;
        let [left, right] = [0, 0];
        for (let k = 0; k < T.length; k += 3) {
          const x = X[0] * T[k]! + X[1] * T[k + 1]! + X[2] * T[k + 2]!, y = Y[0] * T[k]! + Y[1] * T[k + 1]! + Y[2] * T[k + 2]!;
          const far = ((y - F[i + 1]!) * dx - (x - F[i]!) * dy) / long;
          if (far > 0.1 * tol) left++;
          else if (far < -0.1 * tol) right++;
        }
        if (left && right) continue;
        if (left || right) split(F, i);
      }
      return yield* only(pieces, hid, tol);
    },
    *of(list) {
      yield* edges(list);
      return yield* only(pieces, hid, tol);
    },
    covered(p) {
      const [x, y, z] = over(p);
      // 둘레의 네 점이 모두 덮여야 가린 것이다: 면의 테두리에 놓인 점(위에서 본 앞면 위의 점)이 반올림에 따라 보였다 안 보였다 하지 않고, 한 면을 나눈 금에 놓인 점은 가려진 채다
      const under = (u: number, v: number): boolean => {
        let on = false;
        tree.query(u, v, u, v, z! + tol, (j) => {
          const t = kept[j]!;
          const k = 9 * t;
          for (let e = 0; e < 3; e++) {
            const [a, b] = [k + 3 * e, k + 3 * ((e + 1) % 3)];
            if (((v - P[a + 1]!) * sub(P, b, a, 0) - (u - P[a]!) * sub(P, b, a, 1)) * turn[t]! < 0) return;
          }
          const [gx, gy] = [slope[2 * t]!, slope[2 * t + 1]!];
          on = P[k + 2]! + gx * (u - P[k]!) + gy * (v - P[k + 1]!) - z! > tol * (1 + 4 * Math.hypot(gx, gy));
          return on;
        });
        return on;
      };
      return [-1, 1].every((a) => [-1, 1].every((b) => under(x! + 1.9 * a * tol, y! + 2.1 * b * tol)));
    },
  };
}

/** 겹쳐 놓인 것은 하나만 남기고(보이는 것, 긴 것 먼저) 곧게 이어진 토막을 잇는다. 일의 양: 토막마다 둘레 네모에 닿는 토막 */
function* only(L: readonly number[], hid: readonly boolean[], tol: number): Generator<void, Line2[]> {
  const n = hid.length;
  const long = Float64Array.from({ length: n }, (_, i) => Math.hypot(L[4 * i + 2]! - L[4 * i]!, L[4 * i + 3]! - L[4 * i + 1]!));
  const box = new Float32Array(5 * n);
  for (let i = 0; i < n; i++) box.set([Math.min(L[4 * i]!, L[4 * i + 2]!) - 2 * tol, Math.min(L[4 * i + 1]!, L[4 * i + 3]!) - 2 * tol, Math.max(L[4 * i]!, L[4 * i + 2]!) + 2 * tol, Math.max(L[4 * i + 1]!, L[4 * i + 3]!) + 2 * tol, 0], 5 * i);
  yield;
  const tree = yield* Boxes.grow(box);
  /** i보다 먼저 놓는 것인가 */
  const before = (j: number, i: number): boolean => (hid[j] !== hid[i] ? !hid[j] : long[j] !== long[i] ? long[j]! > long[i]! : j < i);
  // 남은 토막: 두 끝의 번호와 자리
  const weld = new Weld(2 * tol);
  const out: ({ v: [number, number]; p: [P2, P2]; hidden: boolean } | null)[] = [];
  const by = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    if (i % 128 === 0) yield;
    const [ax, ay, bx, by1] = [L[4 * i]!, L[4 * i + 1]!, L[4 * i + 2]!, L[4 * i + 3]!];
    const [dx, dy] = [(bx - ax) / long[i]!, (by1 - ay) / long[i]!];
    const gone: [number, number][] = [];
    tree.query(Math.min(ax, bx), Math.min(ay, by1), Math.max(ax, bx), Math.max(ay, by1), 0, (j) => {
      if (j === i || !before(j, i)) return;
      const q = 4 * j;
      const along = (k: number): number => (L[q + k]! - ax) * dx + (L[q + k + 1]! - ay) * dy;
      const off = (k: number): number => (L[q + k + 1]! - ay) * dx - (L[q + k]! - ax) * dy;
      const [t0, t1, o0, o1] = [along(0), along(2), off(0), off(2)];
      const [lo, hi] = [Math.max(0, Math.min(t0, t1)), Math.min(long[i]!, Math.max(t0, t1))];
      if (hi - lo <= tol) return;
      // 겹치는 구간의 두 끝에서 벌어진 거리
      const at = (t: number): number => (Math.abs(t1 - t0) < 1e-9 ? o0 : o0 + ((o1 - o0) * (t - t0)) / (t1 - t0));
      if (Math.abs(at(lo)) > 2 * tol || Math.abs(at(hi)) > 2 * tol) return;
      gone.push([lo, hi]);
      return lo <= tol && hi >= long[i]! - tol;
    });
    gone.sort((p, q) => p[0] - q[0]);
    let from = 0;
    const keep = (to: number): void => {
      if (to - from <= 2 * tol) return;
      const p: [P2, P2] = [[ax + dx * from, ay + dy * from], [ax + dx * to, ay + dy * to]];
      const v = p.map(([x, y]) => weld.id(x, y, 0)) as [number, number];
      for (const x of v) by.set(x, [...(by.get(x) ?? []), out.length]);
      out.push({ v, p, hidden: hid[i]! });
    };
    for (const [lo, hi] of gone) {
      keep(lo);
      from = Math.max(from, hi);
    }
    keep(long[i]!);
  }
  // 한 점에서 곧게 마주 이어지는 두 토막을 하나로
  let steps = 0;
  for (const [v, list] of by) {
    if (++steps % 512 === 0) yield;
    for (let i = 0; i < list.length; i++) {
      const a = out[list[i]!];
      if (!a || !a.v.includes(v) || a.v[0] === a.v[1]) continue;
      for (let j = i + 1; j < list.length; j++) {
        const b = out[list[j]!];
        if (!b || b === a || b.hidden !== a.hidden || !b.v.includes(v) || b.v[0] === b.v[1]) continue;
        const [e, f] = [a.v[0] === v ? 1 : 0, b.v[0] === v ? 1 : 0];
        const [p, q, m] = [a.p[e]!, b.p[f]!, a.p[1 - e]!];
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const [u, w] = [[m[0] - p[0], m[1] - p[1]], [q[0] - m[0], q[1] - m[1]]] as [P2, P2];
        const cross = u[0] * w[1] - u[1] * w[0];
        if (u[0] * w[0] + u[1] * w[1] <= 0 || Math.abs(cross) > 1e-4 * Math.hypot(...u) * Math.hypot(...w) || Math.abs(cross) > tol * l) continue;
        out[list[j]!] = null;
        const far = b.v[f]!;
        a.v[1 - e] = far;
        a.p[1 - e] = q;
        by.get(far)!.push(list[i]!);
        break;
      }
    }
  }
  return out.flatMap((x) => (x ? [{ a: x.p[0], b: x.p[1], hidden: x.hidden }] : []));
}
