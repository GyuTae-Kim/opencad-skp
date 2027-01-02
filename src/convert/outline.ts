/**
 * 562차: 평평한 면과 단면의 2D 윤곽 — 장면의 삼각형에서 바깥 윤곽과 구멍을 고리로 뽑고, 원·호로 그린 곳은 원·호로 되돌린다(순수 셈, DOM 없음).
 * 「3D 파일 저장」에서 DXF를 고른 때만 받는 조각이고 글은 dxf.ts가 적는다.
 *
 * - 어느 면: 고른 면(face)이면 그 면과, 보이는 모서리 없이 이어진 같은 평면의 면. 아니면 범위에서 가장 넓은 평평한 쪽(같은 평면에 놓인 것을 더한 넓이).
 *   부드러운 모서리로 제 넓이의 절반 이상인 다른 평면의 면과 이어진 면은 휜 면의 조각이라 쓰지 않는다(둥글린 판의 평평한 윗면은 이웃이 작아 남는다).
 * - 보는 쪽: 화면에서 보는 쪽(from). SketchUp은 바닥에 그린 면의 앞을 아래로 두므로(Ruby API Entities#add_face) 면의 앞뒤로 정하면 거울 모양이 된다. 단면은 늘 잘라 낸 쪽에서 본다.
 * - 고리: 삼각형의 변 가운데 맞은편이 없는 것만 남겨 잇는다. 그래서 모서리를 부드럽게 하거나 숨겨 나눈 면은 한 윤곽이 된다. 고리로 잇지 못하거나 넓이가 면과 맞지 않으면 만들지 않는다.
 * - 원·호: 해석기가 적은 놓인 곡선 번호(meta.segmentCurves — 홀수가 원·호)를 쓰고, 점이 모두 한 원 위에 있을 때만 원·호로 적는다. 단면에는 곡선 번호가 없으므로
 *   부드러운 모서리를 자른 점이 같은 길이로 셋 이상 이어진 한 원 위일 때만 호로 본다.
 * - 563차: 곡선 번호가 없는 다각형(다른 프로그램에서 들여온 모형)도 좁은 규칙(guessRounds)에 들면 원·호로 본다. 판 부품 목록(plates.ts)이 이 파일의 고리·원 셈을 함께 쓴다.
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import { readFaceIndex, triangleCount } from '../app/faces';
import type { MeshScope, OutlineAsk, OutlineFail, OutlineInfo } from '../app/protocol';
import { mmPerSceneUnit } from '../app/units';
import type { DxfLoop, P2, Seg } from './dxf';
import { pieces, runTree, stepOf, type V3 } from './remesh';

/** 한 점으로 볼 거리(mm): SketchUp이 한 점으로 보는 0.001인치보다 작게 */
const WELD_MM = 0.01;
/** 한 평면으로 볼 거리(mm) */
const FLAT_MM = 0.05;
/** 한 원 위로 볼 거리(mm): 인치 소수 셋째 자리로 반올림한 좌표의 어긋남(0.018 mm)보다 크게 */
const ROUND_MM = 0.03;
/** 단면에서 호로 볼 한 토막의 가장 큰 각(12각형까지) */
const MAX_STEP = (31 * Math.PI) / 180;

export const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: V3): V3 => {
  const l = Math.hypot(...a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const gap = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const turn = (a: P2, b: P2, c: P2): number => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
/** 점 p에서 a–b를 잇는 곧은 줄까지 */
export const off = (p: P2, a: P2, b: P2): number => Math.abs(turn(a, b, p)) / (gap(a, b) || 1);
export const edgeKey = (a: number, b: number): number => (a < b ? a * 0x4000000 + b : b * 0x4000000 + a);
export const push = <K, V = number>(m: Map<K, V[]>, k: K, v: V): void => {
  const l = m.get(k);
  if (l) l.push(v);
  else m.set(k, [v]);
};

const cellKey = (x: number, y: number, z: number): number => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) >>> 0;
/** 가까운 점을 하나로 보는 번호표. 칸이 허용치보다 넉넉해 대개 한 칸만 본다 */
export class Weld {
  readonly p: V3[] = [];
  private readonly cells = new Map<number, number[]>();
  constructor(readonly tol: number) {}
  /** 가까운 점의 번호. 없으면 make일 때 새로 만들고 아니면 -1 */
  id(q: V3, make = true): number {
    // 587차: 판 하나를 읽는 동안 가장 많이 부르는 셈이라 작은 배열을 만들지 않고, 거리는 세 쪽이 모두 가까울 때만 잰다
    const { tol, cells, p } = this;
    const c = 16 * tol;
    const [q0, q1, q2] = q;
    const x1 = Math.floor((q0 + tol) / c), y0 = Math.floor((q1 - tol) / c), y1 = Math.floor((q1 + tol) / c), z0 = Math.floor((q2 - tol) / c), z1 = Math.floor((q2 + tol) / c);
    for (let x = Math.floor((q0 - tol) / c); x <= x1; x++)
      for (let y = y0; y <= y1; y++)
        for (let z = z0; z <= z1; z++) {
          const l = cells.get(cellKey(x, y, z));
          if (!l) continue;
          for (let i = 0; i < l.length; i++) {
            const o = p[l[i]!]!;
            const dx = o[0] - q0, dy = o[1] - q1, dz = o[2] - q2;
            if (dx <= tol && dx >= -tol && dy <= tol && dy >= -tol && dz <= tol && dz >= -tol && Math.hypot(dx, dy, dz) <= tol) return l[i]!;
          }
        }
    if (!make) return -1;
    const id = p.push(q) - 1;
    push(cells, cellKey(Math.floor(q0 / c), Math.floor(q1 / c), Math.floor(q2 / c)), id);
    return id;
  }
}

/** 평면과 그 위의 두 축(u × v = n — n 쪽에서 본 그림) */
export interface Frame {
  n: V3;
  o: V3;
  flat: (p: V3) => P2;
}
/** 바로 선 면은 위(+Z)가 위로, 누운 면은 빨간 축(+X)이 오른쪽으로 온다 */
export function frameOf(n: V3, o: V3): Frame {
  const lying = Math.abs(n[2]) > 0.999;
  const v = lying ? unit(cross(n, [1, 0, 0])) : unit([-n[2] * n[0], -n[2] * n[1], 1 - n[2] * n[2]]);
  const u = cross(v, n);
  return {
    n,
    o,
    flat: (p) => {
      const d: V3 = [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
      return [dot(u, d), dot(v, d)];
    },
  };
}

export interface Circle {
  c: P2;
  r: number;
}
/** 윤곽을 이루는 조각(평면 좌표). sweep: 도는 각(+가 반시계) */
export type Part = { a: P2; b: P2; round?: Circle & { sweep: number } };
export interface Ring {
  parts: Part[];
  layer: string;
}

/** 점들에 가장 가까운 원(넓이꼴 최소제곱 → 거리 최소제곱) */
function circleFit(pts: readonly P2[]): Circle | null {
  const n = pts.length;
  if (n < 3) return null;
  const mx = pts.reduce((s, p) => s + p[0], 0) / n, my = pts.reduce((s, p) => s + p[1], 0) / n;
  let [xx, xy, yy, xz, yz, zz] = [0, 0, 0, 0, 0, 0];
  for (const p of pts) {
    const x = p[0] - mx, y = p[1] - my, z = x * x + y * y;
    xx += x * x;
    xy += x * y;
    yy += y * y;
    xz += x * z;
    yz += y * z;
    zz += z;
  }
  const det = xx * yy - xy * xy;
  if (!(det > 1e-14 * zz * zz)) return null;
  let cx = (xz * yy - yz * xy) / (2 * det), cy = (yz * xx - xz * xy) / (2 * det), r = Math.sqrt(cx * cx + cy * cy + zz / n);
  for (let k = 0; k < 4; k++) {
    // 가우스–뉴턴: d = |p − c| − r, 기울기 (−ux, −uy, −1)
    let [a, b, c, d, e, f, g, h] = [0, 0, 0, 0, 0, 0, 0, 0];
    for (const p of pts) {
      const x = p[0] - mx - cx, y = p[1] - my - cy, l = Math.hypot(x, y) || 1;
      const [ux, uy, m] = [x / l, y / l, l - r];
      a += ux * ux;
      b += ux * uy;
      c += ux;
      d += uy * uy;
      e += uy;
      f += ux * m;
      g += uy * m;
      h += m;
    }
    const A = d * n - e * e, B = c * e - b * n, C = b * e - c * d;
    const D = a * A + b * B + c * C;
    if (!(Math.abs(D) > 1e-12 * n * n * n)) break;
    cx += (A * f + B * g + C * h) / D;
    cy += (B * f + (a * n - c * c) * g + (b * c - a * e) * h) / D;
    r += (C * f + (b * c - a * e) * g + (a * d - b * b) * h) / D;
  }
  return [cx, cy, r].every(Number.isFinite) && r > 0 ? { c: [cx + mx, cy + my], r } : null;
}
const onCircle = (k: Circle, p: P2, tol: number): boolean => Math.abs(gap(k.c, p) - k.r) <= tol;

/** 고리의 부호 있는 넓이(+가 반시계) */
export function areaOf(pts: readonly P2[]): number {
  const o = pts[0]!;
  let s = 0;
  for (let k = 1; k + 1 < pts.length; k++) s += (pts[k]![0] - o[0]) * (pts[k + 1]![1] - o[1]) - (pts[k + 1]![0] - o[0]) * (pts[k]![1] - o[1]);
  return s / 2;
}
export function roundOf(pts: readonly P2[]): number {
  let s = 0;
  for (let k = 0; k < pts.length; k++) s += gap(pts[k]!, pts[k + 1 < pts.length ? k + 1 : 0]!);
  return s;
}

const NONE: readonly number[] = [];
/** 남은 변 가운데 다른 변 위에 놓인 점을 찾는 함수(격자 — 칸은 변의 평균 길이라 변마다 보는 칸 수가 평균 몇 개다) */
export function onEdges(edges: readonly [number, number][], q: (i: number) => P2, tol: number): (a: number, b: number) => readonly number[] {
  const size = Math.max(edges.reduce((s, [a, b]) => s + gap(q(a), q(b)), 0) / edges.length, 4 * tol);
  const key = (x: number, y: number): number => (x + 0x2000000) * 0x4000000 + y;
  const cells = new Map<number, number[]>();
  for (const v of new Set(edges.flat())) push(cells, key(Math.floor(q(v)[0] / size), Math.floor(q(v)[1] / size)), v);
  return (a, b) => {
    const [A, B] = [q(a), q(b)];
    const l = gap(A, B);
    const steps = Math.ceil(l / size);
    let seen: Map<number, number> | undefined;
    // 587차: 곧은 줄을 따라가므로 이미 본 칸은 바로 앞에서 본 아홉 칸에 있다
    let [px, py] = [NaN, NaN];
    for (let k = 0; k <= steps; k++) {
      const x = Math.floor((A[0] + ((B[0] - A[0]) * k) / steps) / size), y = Math.floor((A[1] + ((B[1] - A[1]) * k) / steps) / size);
      if (x === px && y === py) continue;
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = y - 1; j <= y + 1; j++) {
          if (Math.abs(i - px) <= 1 && Math.abs(j - py) <= 1) continue;
          const l0 = cells.get(key(i, j));
          if (!l0) continue;
          for (const v of l0) {
            if (v === a || v === b) continue;
            const p = q(v);
            const t = ((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1])) / l;
            if (t > 0 && t < l && off(p, A, B) <= tol) (seen ??= new Map()).set(v, t);
          }
        }
      [px, py] = [x, y];
    }
    return seen ? [...seen].sort((x, y) => x[1] - y[1]).map(([v]) => v) : NONE;
  };
}

/** 부호를 붙여 모은 변: 맞은편으로 한 번 더 지나가면 지워진다 */
class Edges {
  readonly net = new Map<number, number>();
  add(a: number, b: number, w = 1): void {
    const k = edgeKey(a, b);
    const v = (this.net.get(k) ?? 0) + (a < b ? w : -w);
    if (v) this.net.set(k, v);
    else this.net.delete(k);
  }
}

/** 삼각형들(점 번호 셋씩, 평면 좌표 q) → 안쪽을 왼쪽에 두고 도는 고리. 잇지 못하거나 넓이가 맞지 않으면 null */
export function rings(tri: readonly number[], q: (i: number) => P2, tol: number): number[][] | null {
  let area = 0;
  const all = new Edges();
  /** 두 작은 번호 → 나머지 번호들 */
  const seen = new Map<number, number[]>();
  for (let k = 0; k < tri.length; k += 3) {
    let [a, b, c] = [tri[k]!, tri[k + 1]!, tri[k + 2]!];
    if (a === b || b === c || c === a) continue;
    const s = areaOf([q(a), q(b), q(c)]);
    if (s < 0) [b, c] = [c, b];
    // 같은 삼각형이 겹쳐 있으면 하나만
    const last = Math.max(a, b, c);
    const two = last === a ? edgeKey(b, c) : last === b ? edgeKey(a, c) : edgeKey(a, b);
    if (seen.get(two)?.includes(last)) continue;
    push(seen, two, last);
    area += Math.abs(s);
    all.add(a, b);
    all.add(b, c);
    all.add(c, a);
  }
  return close(all, area, q, tol);
}
/** 567차: 고리들이 두른 자리를 더하고 뺀 나머지의 고리(고리는 안쪽을 왼쪽에 두고 돈다). 뺄 것은 더한 자리 안에 있어야 한다 */
export function without(plus: readonly (readonly number[])[], less: readonly (readonly number[])[], q: (i: number) => P2, tol: number): number[][] | null {
  let area = 0;
  const all = new Edges();
  for (const [w, loops] of [[1, plus], [-1, less]] as const)
    for (const l of loops) {
      area += w * areaOf(l.map(q));
      l.forEach((a, k) => {
        const b = l[(k + 1) % l.length]!;
        if (a !== b) all.add(a, b, w);
      });
    }
  return all.net.size ? close(all, area, q, tol, plus.reduce((n, l) => n + roundOf(l.map(q)), 0) * tol) : [];
}
/** 남은 변을 고리로 잇는다. area: 두른 넓이여야 하는 값, spare: 그 값에서 더 봐줄 것 */
function close(all: Edges, area: number, q: (i: number) => P2, tol: number, spare = 0): number[][] | null {
  const { net } = all;
  const list = (): [number, number][] => [...net].map(([k, v]): [number, number] => (v > 0 ? [Math.floor(k / 0x4000000), k % 0x4000000] : [k % 0x4000000, Math.floor(k / 0x4000000)]));
  let edges = list();
  if (!edges.length) return null;
  const on = onEdges(edges, q, tol);
  for (const [a, b] of edges) {
    const chain = on(a, b);
    if (!chain.length) continue;
    const w = Math.abs(net.get(edgeKey(a, b)) ?? 0);
    all.add(b, a, w);
    [a, ...chain].forEach((i, k) => all.add(i, chain[k] ?? b, w));
  }
  // 겹쳐 놓인 면은 변이 여러 번 남는다 — 한 번만 쓰고 넓이는 견주지 않는다
  const doubled = [...net.values()].some((v) => Math.abs(v) > 1);
  edges = list();
  const from = new Map<number, number[]>();
  edges.forEach(([a], k) => push(from, a, k));
  const used = new Uint8Array(edges.length);
  const out: number[][] = [];
  for (let k0 = 0; k0 < edges.length; k0++) {
    if (used[k0]) continue;
    const loop: number[] = [];
    for (let k = k0; ; ) {
      used[k] = 1;
      const [a, b] = edges[k]!;
      loop.push(a);
      const l = from.get(b);
      if (!l) return null;
      k = next(l, a, b);
      if (k === k0) break;
      if (used[k]) return null;
    }
    out.push(loop);
  }
  /** b에서 온 쪽(a)부터 시계 방향으로 처음 만나는 나가는 변 — 같은 안쪽을 끼고 돈다 */
  function next(l: readonly number[], a: number, b: number): number {
    if (l.length === 1) return l[0]!;
    const p = q(b);
    const way = (i: number): number => Math.atan2(q(i)[1] - p[1], q(i)[0] - p[0]);
    const back = way(a);
    let best = l[0]!, least = Infinity;
    for (const k of l) {
      const d = (((back - way(edges[k]![1])) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) || 2 * Math.PI;
      if (d < least) [best, least] = [k, d];
    }
    return best;
  }
  const pts = out.map((l) => l.map(q));
  const around = pts.reduce((s, l) => s + roundOf(l), 0);
  if (!doubled && Math.abs(pts.reduce((s, l) => s + areaOf(l), 0) - area) > 1e-6 * area + 2 * tol * around + spare) return null;
  // 폭이 없는 고리(두 단면이 만난 이음매 등)는 윤곽이 아니다
  return out.filter((_, k) => Math.abs(areaOf(pts[k]!)) > tol * roundOf(pts[k]!));
}

/** 곧은 줄 위에 놓인 점을 뺀다(keep이 참인 점은 둔다). 휜 줄을 조금씩 펴지 않게 처음 방향에서 벗어난 거리도 본다 */
function straighten(ids: readonly number[], q: (i: number) => P2, tol: number, closed: boolean, keep: (i: number) => boolean): number[] {
  const n = ids.length;
  if (n < 3) return [...ids];
  // 고리는 분명한 모퉁이에서 시작한다. 584차: 네모의 네 귀처럼 비기면 앞의 것(좌표의 아주 작은 어긋남으로 놓인 자리마다 달라지지 않게)
  let s = 0;
  if (closed) {
    let most = -1;
    for (let k = 0; k < n; k++) {
      const d = off(q(ids[k]!), q(ids[(k + n - 1) % n]!), q(ids[(k + 1) % n]!));
      if (d > most * (1 + 1e-6)) [s, most] = [k, d];
    }
  }
  const at = (k: number): P2 => q(ids[(s + k) % n]!);
  const out = [ids[s]!];
  let first = 1;
  const end = closed ? n : n - 1;
  for (let k = 1; k < end; k++) {
    const [a, b, c] = [q(out[out.length - 1]!), at(k), at(k + 1)];
    const ahead = (c[0] - b[0]) * (b[0] - a[0]) + (c[1] - b[1]) * (b[1] - a[1]) > 0;
    // 567차: 첫 점이 바로 옆이면 그 작은 어긋남이 먼 끝에서 크게 벌어지므로, 지나온 첫 점과 가운데 점이 a–c에서 벗어난 거리로도 본다(호에서는 두 잣대가 같다 — 가운데의 배는 끝이 벌어진 거리의 1/4)
    const straight = off(b, a, c) <= tol && (off(c, a, at(first)) <= 4 * tol || (off(at(first), a, c) <= tol && off(at((first + k) >> 1), a, c) <= tol));
    if (ahead && !keep(ids[(s + k) % n]!) && straight) continue;
    out.push(ids[(s + k) % n]!);
    first = k + 1;
  }
  if (!closed) out.push(ids[n - 1]!);
  return out;
}

/** 변마다의 원(없으면 null) → 곧은 조각과 호. 이웃한 같은 원의 변은 한 호로 잇고, 고리 전체면 원 하나 */
function partsOf(pts: readonly P2[], tag: readonly (Circle | null)[], closed: boolean, tol: number): Part[] {
  const n = closed ? pts.length : pts.length - 1;
  const same = (x: Circle | null, y: Circle | null): boolean => x === y || (!!x && !!y && gap(x.c, y.c) <= 2 * tol && Math.abs(x.r - y.r) <= 2 * tol);
  let s = 0;
  if (closed) while (s < n && tag[s] && same(tag[s]!, tag[(s + n - 1) % n]!)) s++;
  const whole = closed && s === n;
  if (whole) s = 0;
  const out: Part[] = [];
  for (let k = 0; k < n; ) {
    const i = (s + k) % n;
    const t = tag[i]!;
    const at = (x: number): P2 => pts[(s + x) % pts.length]!;
    if (!t) {
      out.push({ a: at(k), b: at(k + 1) });
      k++;
      continue;
    }
    let sweep = 0;
    const k0 = k;
    for (; k < n && (whole || same(t, tag[(s + k) % n]!)); k++) {
      const [a, b] = [at(k), at(k + 1)].map((p) => Math.atan2(p[1] - t.c[1], p[0] - t.c[0])) as [number, number];
      sweep += Math.atan2(Math.sin(b - a), Math.cos(b - a));
    }
    out.push({ a: at(k0), b: at(k), round: { ...t, sweep } });
  }
  return out;
}

/** 조각이 닿는 자리(호는 네 끝까지) */
export function reachOf(list: readonly Ring[]): [number, number, number, number] {
  const box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  const see = (x: number, y: number): void => {
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  };
  for (const { parts } of list)
    for (const { a, b, round } of parts) {
      see(...a);
      see(...b);
      if (!round) continue;
      const { c, r, sweep } = round;
      const start = Math.atan2(a[1] - c[1], a[0] - c[0]);
      for (let k = 0; k < 4; k++) {
        const t = (k * Math.PI) / 2;
        const go = (((sweep > 0 ? t - start : start - t) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
        if (go <= Math.abs(sweep)) see(c[0] + [r, 0, -r, 0][k]!, c[1] + [0, r, 0, -r][k]!);
      }
    }
  return box;
}

/** 가장 긴 곧은 방향(90° 나머지)을 축에 맞추는 각 — 비기면 덜 돌린다. 나란한 변 가운데는 가장 긴 변의 각을 쓴다(짧은 변은 좌표 반올림만큼 기울어 있다) */
function squareAngle(list: readonly Ring[]): number {
  const q = Math.PI / 2;
  const lines = list.flatMap(({ parts }) => parts.flatMap(({ a, b, round }) => (round ? [] : [{ l: gap(a, b), t: (((Math.atan2(b[1] - a[1], b[0] - a[0]) % q) + q) % q) }])));
  const apart = (x: number, y: number): number => Math.min(Math.abs(x - y), q - Math.abs(x - y));
  const long = lines.sort((a, b) => b.l - a.l);
  const go = (t: number): number => (t > q / 2 + 1e-9 ? q - t : -t);
  let best = 0, most = 0;
  for (const { t } of long.slice(0, 24)) {
    const sum = lines.reduce((s, x) => s + (apart(x.t, t) < 1e-3 ? x.l : 0), 0);
    if (sum > most * 1.001 || (sum > most * 0.999 && Math.abs(go(t)) < Math.abs(go(best)) - 3e-3)) [best, most] = [t, sum];
  }
  const turned = go(long.find((x) => apart(x.t, best) < 2e-3)?.t ?? 0);
  return Math.abs(turned) < 1e-5 ? 0 : turned;
}
export function rotate(list: readonly Ring[], t: number): Ring[] {
  const [c, s] = [Math.cos(t), Math.sin(t)];
  const go = (p: P2): P2 => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
  return list.map((r) => ({ ...r, parts: r.parts.map((p) => ({ a: go(p.a), b: go(p.b), ...(p.round ? { round: { ...p.round, c: go(p.round.c) } } : {}) })) }));
}

/** 면(그물 차례·첫 삼각형·삼각형 수·그룹)의 넓이·법선·가운데 */
export class Faces {
  readonly item: number[] = [];
  readonly start: number[] = [];
  readonly count: number[] = [];
  readonly node: number[] = [];
  readonly area: number[] = [];
  readonly n: V3[] = [];
  readonly c: V3[] = [];
  readonly byNode = new Map<number, number[]>();
  constructor(readonly scene: Scene3d) {}
  /** 삼각형 하나의 세 점(장면 좌표) */
  tri(item: number, t: number): [V3, V3, V3] {
    const { positions: P, indices: I, origin: o } = this.scene.meshes[item]!;
    const at = (k: number): V3 => {
      const i = 3 * (I ? I[k]! : k);
      return [P[i]! + (o?.[0] ?? 0), P[i + 1]! + (o?.[1] ?? 0), P[i + 2]! + (o?.[2] ?? 0)];
    };
    return [at(3 * t), at(3 * t + 1), at(3 * t + 2)];
  }
  add(item: number, start: number, count: number, node: number): void {
    const n: V3 = [0, 0, 0], c: V3 = [0, 0, 0];
    let area = 0;
    for (let t = start; t < start + count; t++) {
      const [p, q, r] = this.tri(item, t);
      const x = cross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]);
      const s = Math.hypot(...x) / 2;
      area += s;
      for (let k = 0; k < 3; k++) {
        n[k]! += x[k]!;
        c[k]! += (s * (p[k]! + q[k]! + r[k]!)) / 3;
      }
    }
    if (!(area > 0)) return;
    const f = this.item.push(item) - 1;
    this.start.push(start);
    this.count.push(count);
    this.node.push(node);
    this.area.push(area);
    this.n.push(unit(n));
    this.c.push([c[0] / area, c[1] / area, c[2] / area]);
    push(this.byNode, node, f);
  }
  /** 면의 점이 모두 그 평면 위에 있나 */
  lies(f: number, n: V3, o: V3, tol: number): boolean {
    const out = (p: V3): boolean => Math.abs(dot(n, p) - dot(n, o)) > tol;
    if (Math.abs(dot(this.n[f]!, n)) < 0.9 || out(this.c[f]!)) return false;
    for (let t = this.start[f]!; t < this.start[f]! + this.count[f]!; t++) if (this.tri(this.item[f]!, t).some(out)) return false;
    return true;
  }
}

/** 한 그룹의 변: 어느 면에 붙었고 어떤 모서리인지 */
export interface Net {
  weld: Weld;
  /** 면(전체 차례)마다 바깥 변(점 번호 둘씩) */
  rim: Map<number, number[]>;
  /** 변 → 붙은 면 */
  at: Map<number, number[]>;
  hard: Set<number>;
  soft: Set<number>;
  /** 변 → 원·호 번호와, 그 원·호의 선분들(점 번호 둘씩) */
  curve: Map<number, number>;
  curves: number[][];
  /** 587차: 면 → 삼각형들의 점 번호(trisOf가 채운다) */
  tris?: Map<number, readonly number[]>;
}
/** 587차: 면의 삼각형들의 점 번호(셋씩). 한 면을 보는 쪽마다, 홈과 구멍을 찾을 때마다 다시 묻는다 */
export function trisOf(faces: Faces, net: Net, f: number): readonly number[] {
  const tris = (net.tris ??= new Map());
  let l = tris.get(f);
  if (!l) {
    const got: number[] = [];
    for (let t = faces.start[f]!; t < faces.start[f]! + faces.count[f]!; t++) for (const p of faces.tri(faces.item[f]!, t)) got.push(net.weld.id(p, false));
    tris.set(f, (l = got));
  }
  return l;
}

/** 범위(scope)의 윤곽. 단면(cuts)이 있으면 cutScene을 거친 장면과 원래 장면(source)을 준다 */
export function sceneOutline(scene: Scene3d, scope: MeshScope, source: Scene3d = scene): { loops: DxfLoop[]; info: OutlineInfo } | OutlineFail {
  const mm = mmPerSceneUnit(scene.units);
  const cuts = scope.cuts ?? [];
  const faces = new Faces(scene);
  const own = [...pieces(scene, runTree(scene), scope.parts)].filter(([item]) => item < scene.meshes.length);
  // 허용치: 정한 거리와 좌표의 어림 가운데 큰 것
  let noise = 0;
  for (const [item] of own) {
    const { positions: P, origin: o } = scene.meshes[item]!;
    const step = stepOf(P);
    for (const [i, v] of P.entries()) noise = Math.max(noise, Math.abs(v + (o?.[i % 3] ?? 0)) * step);
  }
  const tol = Math.max(WELD_MM / mm, noise);
  const flatTol = Math.max(FLAT_MM / mm, noise);
  const roundTol = Math.max(ROUND_MM / mm, noise);
  const planes = cuts.map((c) => ({ n: unit(c.normal as V3), d: c.offset / Math.hypot(...c.normal) }));
  const index = readFaceIndex(scene);
  for (const [item, list] of own) {
    const m = scene.meshes[item]!;
    // 자른 장면에서는 막은 면과, 자른 자리에 딱 맞게 끝난 닫힌 입체의 면만
    if (cuts.length && !m.id.startsWith('skp-cut-') && m.capGroup === undefined) continue;
    const runs = index.faceRuns[item];
    let k = 0;
    for (const { node, start, count } of list) {
      const end = Math.min(start + count, triangleCount(m));
      if (!runs || cuts.length) {
        for (let t = start; t < end; t++) if (!cuts.length || planes.some((x) => faces.tri(item, t).every((p) => Math.abs(dot(x.n, p) - x.d) <= 2 * tol))) faces.add(item, t, 1, node);
        continue;
      }
      while (k + 1 < runs.length && runs[k + 1]! <= start) k++;
      for (let t = start; t < end; k++) {
        const to = Math.min(runs[k + 1] ?? end, end);
        faces.add(item, t, to - t, node);
        t = to;
        if (t >= end) break;
      }
    }
  }
  const rims = linesOfCut(scene);
  const lines = linesOf(source, new Set([...faces.byNode.keys(), ...rims.keys()]));
  const sheets = cuts.length ? cutSheets(faces, lines, rims, planes, { tol, flatTol, roundTol }) : faceSheet(faces, lines, scope.outline!, { tol, flatTol, roundTol });
  if (typeof sheets === 'string') return sheets;
  // 고르지 않았으면 세기만 한다(guessRounds는 고리의 조각을 새 목록으로 바꿔 넣는다)
  const guessed = sheets.reduce((n, x) => n + guessRounds(scope.outline!.guess ? x.rings : x.rings.map((r) => ({ ...r })), mm, roundTol), 0);
  return layout(sheets, mm, cuts.length > 0, guessed);
}

/** 원으로 볼 다각형: 이 변의 수부터이고, 변의 배(원에서 가장 벗어난 거리)가 이만큼(mm) 안이거나 SketchUp이 원을 그리는 처음 값(24)보다 잘다 */
const GUESS_SIDES = 12;
const GUESS_BULGE_MM = 0.5;
const GUESS_FINE = 24;
/** 호로 볼 토막 수(한 토막은 24각형의 한 변보다 덜 돈다) */
const GUESS_RUN = 6;
/**
 * 563차: 곡선 번호가 없는 다각형 가운데 원·호로 그렸던 것이 분명한 것만 원·호로 바꾸고 그 수를 돌려준다.
 * 변의 길이가 모두 같고 꼭짓점이 모두 한 원 위에 있어야 한다. 육각·팔각·십각 구멍은 변의 수로, 큰 십이각 상판은 변의 배로 걸러 그대로 둔다
 */
export function guessRounds(list: readonly Ring[], mm: number, tol: number): number {
  let n = 0;
  for (const ring of list) {
    const { parts } = ring;
    const m = parts.length;
    if (ring.layer === 'OPEN' || m < GUESS_RUN) continue;
    const len = parts.map((p) => (p.round ? 0 : gap(p.a, p.b)));
    const same = (i: number, j: number): boolean => !!len[i % m] && Math.abs(len[i % m]! - len[j % m]!) <= 2 * tol;
    /** k번째 조각의 시작점에서 도는 각 */
    const bend = parts.map((p, k) => {
      const o = parts[(k + m - 1) % m]!;
      return p.round || o.round ? NaN : Math.atan2(turn(o.a, p.a, p.b), (p.a[0] - o.a[0]) * (p.b[0] - p.a[0]) + (p.a[1] - o.a[1]) * (p.b[1] - p.a[1]));
    });
    const circleOf = (pts: P2[]): Circle | null => {
      const c = circleFit(pts);
      return c && pts.every((p) => onCircle(c, p, tol)) ? c : null;
    };
    if (len.every((_, k) => same(k, 0))) {
      const c = m >= GUESS_SIDES ? circleOf(parts.map((p) => p.a)) : null;
      if (c && bend.every((t) => t * bend[0]! > 0) && (m >= GUESS_FINE || c.r * (1 - Math.cos(Math.PI / m)) * mm <= GUESS_BULGE_MM)) {
        ring.parts = [{ a: parts[0]!.a, b: parts[0]!.a, round: { ...c, sweep: 2 * Math.PI * Math.sign(bend[0]!) } }];
        n++;
      }
      // 고리 전체가 고른 다각형이면 호로 나누지 않는다
      continue;
    }
    const joins = (k: number): boolean => {
      const t = bend[k % m]!;
      return same(k, k + m - 1) && Math.abs(t) > 1e-4 && Math.abs(t) <= (2 * Math.PI) / GUESS_FINE + (4 * tol) / len[k % m]!;
    };
    let s = 0;
    while (s < m && joins(s + m)) s++;
    if (s === m) continue;
    const out: Part[] = [];
    for (let k = 0; k < m; ) {
      let j = k + 1;
      while (j < m && joins(s + j) && Math.abs(bend[(s + j) % m]! - bend[(s + k + 1) % m]!) <= (4 * tol) / len[(s + k) % m]!) j++;
      const run = Array.from({ length: j - k }, (_, i) => parts[(s + k + i) % m]!);
      const c = run.length >= GUESS_RUN ? circleOf([...run.map((p) => p.a), run[run.length - 1]!.b]) : null;
      if (c) {
        const [a, b] = [run[0]!.a, run[run.length - 1]!.b];
        out.push({ a, b, round: { ...c, sweep: Math.sign(bend[(s + k + 1) % m]!) * run.reduce((t, p) => t + 2 * Math.asin(Math.min(1, gap(p.a, p.b) / (2 * c.r))), 0) } });
        n++;
        k = j;
      } else {
        out.push(run[0]!);
        k++;
      }
    }
    ring.parts = out;
  }
  return n;
}

export interface Tols {
  tol: number;
  flatTol: number;
  roundTol: number;
}
interface Sheet2 {
  rings: Ring[];
  rough: number;
  inner: boolean;
}

/** 그룹마다 모서리 선분(장면 좌표 두 점)과 갈래(1 = 부드러운, 2 = 숨긴, 0 = 보이는)·원호 열쇠 */
export type Lines = Map<number, { a: V3; b: V3; cls: number; curve: string }[]>;
export function linesOf(scene: Scene3d, nodes: ReadonlySet<number>): Lines {
  const out: Lines = new Map();
  const nm = scene.meshes.length;
  const curves = readFaceIndex(scene).segmentCurves;
  // 640차: 크기나 안을 바꿔 다시 짠 묶음에는 이름 뒤에 ~size가 붙는다(resize.ts). 그것을 빼면 원의 번호를 잃어, 8각으로 그린 구멍이 지은 가구에서 네모난 홈으로 읽혔다
  const own = scene.lines.flatMap((l, i): MeshScope['parts'] => (/^skp-(?:soft|(?:hidden-|reveal-)?edges)-\d+(?:~size)*$/.test(l.id) ? [[nm + i, null]] : []));
  for (const [item, list] of pieces(scene, runTree(scene), own)) {
    const { id, positions: P, origin: o } = scene.lines[item - nm]!;
    const cls = id.startsWith('skp-soft-') ? 1 : id.startsWith('skp-hidden-') ? 2 : 0;
    const c = curves[item - nm];
    const at = (k: number): V3 => [P[k]! + (o?.[0] ?? 0), P[k + 1]! + (o?.[1] ?? 0), P[k + 2]! + (o?.[2] ?? 0)];
    for (const { node, start, count } of list) {
      if (!nodes.has(node)) continue;
      let l = out.get(node);
      if (!l) out.set(node, (l = []));
      // 홀수가 원·호(짝수는 다각형·손으로 그린 곡선)
      for (let k = start; k < start + count; k++) l.push({ a: at(6 * k), b: at(6 * k + 3), cls, curve: c && c[k]! > 0 && c[k]! % 2 ? `${item}:${c[k]}` : '' });
    }
  }
  return out;
}

/**
 * 566차: 맞은편이 없는 변 가운데 한 줄에 겹쳐 놓인 것을 나눠 짝을 짓는다. 면을 삼각형으로 나눌 때 곧은 줄 위의 점을 건너뛰면(같은 높이에 나란한 네모 구멍 둘은 모서리가 한 줄이다)
 * 구멍의 모서리 둘과 그 사이가 한 변이 되어 옆 면의 짧은 변과 맞지 않는다. 닫힌 입체라면 겹친 줄의 끝 점에서는 늘 두 변이 같은 쪽으로 함께 떠나므로, 긴 것을 짧은 것의 끝에서
 * 나누기를 되풀이하면 모두 짝이 맞는다. 변마다 그 끝 점의 다른 변만 보고, 한 점에 아주 많이 모이면(풀잎처럼 뻗은 면) 방향이 가까운 것만 본다
 */
function matchRims({ weld, rim, at }: Net): void {
  const { p, tol } = weld;
  /** 짝이 없는 변: 점 → 맞은편 점들 */
  const live = new Map<number, Set<number>>();
  /** 짝이 없는 변이 많이 모인 점: 방향의 칸 → 맞은편 점들. 짧은 변은 방향이 거칠어 한 칸(-1)에 모은다 */
  const fans = new Map<number, Map<number, Set<number>>>();
  /** 방향의 칸(한 칸 1/32). 칸에 든 변은 tol의 64배보다 길어 한 줄이면 방향이 1/64 안에서 같다 → 이웃 칸까지 보면 빠짐이 없다 */
  const dirOf = (a: number, b: number): V3 | null => {
    const [A, B] = [p[a]!, p[b]!];
    const l = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    return l < 64 * tol ? null : [Math.floor(((B[0] - A[0]) / l + 2) * 32), Math.floor(((B[1] - A[1]) / l + 2) * 32), Math.floor(((B[2] - A[2]) / l + 2) * 32)];
  };
  const cell = (d: V3 | null, i = 0, j = 0, k = 0): number => (d ? ((d[0] + i) * 128 + d[1] + j) * 128 + d[2] + k : -1);
  const into = <K>(m: Map<K, Set<number>>, k: K, o: number): void => {
    const l = m.get(k);
    if (l) l.add(o);
    else m.set(k, new Set([o]));
  };
  const drop = (a: number, b: number): void => {
    for (const [x, y] of [[a, b], [b, a]] as const) {
      live.get(x)!.delete(y);
      const fan = fans.get(x);
      if (fan) fan.get(cell(dirOf(x, y)))!.delete(y);
    }
  };
  const add = (a: number, b: number): void => {
    into(live, a, b);
    const fan = fans.get(a);
    if (fan) into(fan, cell(dirOf(a, b)), b);
  };
  /** 점 a의 짝 없는 변 가운데 b 쪽일 수 있는 것 */
  const near = function* (a: number, b: number): Generator<number> {
    const all = live.get(a);
    const d = all && all.size > 64 ? dirOf(a, b) : null;
    if (!all || !d) {
      if (all) yield* all;
      return;
    }
    let fan = fans.get(a);
    if (!fan) {
      fans.set(a, (fan = new Map()));
      for (const o of all) into(fan, cell(dirOf(a, o)), o);
    }
    yield* fan.get(-1) ?? [];
    for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) yield* fan.get(cell(d, i, j, k)) ?? [];
  };
  /** 나눈 변 → 나눈 점 */
  const splits = new Map<number, number>();
  /** 점 a에서 b와 같은 쪽으로 가는 짝 없는 변의 끝. longer: 그것이 b보다 멀다 */
  const along = (a: number, b: number): { o: number; longer: boolean } | null => {
    const A = p[a]!;
    const d: V3 = [p[b]![0] - A[0], p[b]![1] - A[1], p[b]![2] - A[2]];
    const l = Math.hypot(d[0], d[1], d[2]);
    for (const o of near(a, b)) {
      const e: V3 = [p[o]![0] - A[0], p[o]![1] - A[1], p[o]![2] - A[2]];
      const m = Math.hypot(e[0], e[1], e[2]);
      // 짧은 것의 끝에서 긴 것까지의 거리
      if (Math.abs(l - m) > tol && dot(d, e) > 0 && Math.hypot(...cross(d, e)) <= tol * Math.max(l, m)) return { o, longer: m > l };
    }
    return null;
  };
  const todo: [number, number][] = [];
  for (const [k, l] of at) {
    if (l.length % 2) todo.push([Math.floor(k / 0x4000000), k % 0x4000000]);
    while (todo.length) {
      const [a, b] = todo.pop()!;
      const v = splits.get(edgeKey(a, b));
      if (v !== undefined) {
        todo.push([a, v], [v, b]);
        continue;
      }
      if (live.get(a)?.has(b)) {
        drop(a, b);
        continue;
      }
      let clash = along(a, b);
      const [from, to] = clash ? [a, b] : [b, a];
      clash ??= along(b, a);
      if (!clash) {
        add(a, b);
        add(b, a);
        continue;
      }
      // 긴 것을 짧은 것의 끝에서 나눈다: 앞 토막은 짧은 것과 짝이 되어 사라지고 나머지가 남는다
      const { o, longer } = clash;
      splits.set(edgeKey(from, longer ? o : to), longer ? to : o);
      drop(from, o);
      todo.push([o, to]);
    }
  }
  if (!splits.size) return;
  for (const f of new Set([...splits.keys()].flatMap((k) => at.get(k) ?? []))) {
    const list = rim.get(f)!;
    // 나눈 토막이 같은 면의 다른 변과 겹치면 면 안의 변이라 둘 다 없어진다
    const own = new Map<number, [number, number]>();
    for (let k = 0; k < list.length; k += 2) {
      const run: [number, number][] = [[list[k]!, list[k + 1]!]];
      while (run.length) {
        const [a, b] = run.pop()!;
        const key = edgeKey(a, b);
        const v = splits.get(key);
        if (v !== undefined) run.push([v, b], [a, v]);
        else if (!own.delete(key)) own.set(key, [a, b]);
      }
    }
    rim.set(f, [...own.values()].flat());
  }
  at.clear();
  for (const [f, list] of rim) for (let k = 0; k < list.length; k += 2) push(at, edgeKey(list[k]!, list[k + 1]!), f);
}

export function netOf(faces: Faces, lines: Lines, node: number, tol: number): Net {
  const net: Net = { weld: new Weld(tol), rim: new Map(), at: new Map(), hard: new Set(), soft: new Set(), curve: new Map(), curves: [], tris: new Map() };
  for (const f of faces.byNode.get(node) ?? []) {
    const own = new Map<number, [number, number]>();
    for (let t = faces.start[f]!; t < faces.start[f]! + faces.count[f]!; t++) {
      const ids = faces.tri(faces.item[f]!, t).map((p) => net.weld.id(p));
      for (let j = 0; j < 3; j++) {
        const [a, b] = [ids[j]!, ids[(j + 1) % 3]!];
        const k = edgeKey(a, b);
        if (a !== b && !own.delete(k)) own.set(k, [a, b]);
      }
    }
    net.rim.set(f, [...own.values()].flat());
    for (const k of own.keys()) push(net.at, k, f);
  }
  matchRims(net);
  const ids = new Map<string, number>();
  for (const { a, b, cls, curve } of lines.get(node) ?? []) {
    const [i, j] = [net.weld.id(a, false), net.weld.id(b, false)];
    if (i < 0 || j < 0 || i === j) continue;
    const k = edgeKey(i, j);
    if (cls !== 0) net.soft.add(k);
    else net.hard.add(k);
    if (!curve) continue;
    let c = ids.get(curve);
    if (c === undefined) ids.set(curve, (c = net.curves.push([]) - 1));
    net.curves[c]!.push(i, j);
    net.curve.set(k, c);
  }
  return net;
}

/** 고른 면이나 가장 넓은 평평한 쪽 */
function faceSheet(faces: Faces, lines: Lines, ask: OutlineAsk, tols: Tols): Sheet2[] | OutlineFail {
  const { tol, flatTol, roundTol } = tols;
  const nets = new Map<number, Net>();
  const net = (node: number): Net => {
    let n = nets.get(node);
    if (!n) nets.set(node, (n = netOf(faces, lines, node, tol)));
    return n;
  };
  const pairs = (f: number): [number, number, number][] => {
    const l = net(faces.node[f]!).rim.get(f)!;
    return Array.from({ length: l.length / 2 }, (_, k) => [l[2 * k]!, l[2 * k + 1]!, edgeKey(l[2 * k]!, l[2 * k + 1]!)]);
  };
  /** 휜 면의 조각인가 */
  const bent = (f: number): boolean => {
    const w = net(faces.node[f]!);
    return pairs(f).some(([, , k]) => w.soft.has(k) && !w.hard.has(k) && w.at.get(k)!.some((g) => g !== f && faces.area[g]! >= faces.area[f]! / 2 && !faces.lies(g, faces.n[f]!, faces.c[f]!, flatTol)));
  };
  let seed = -1;
  let picked: number[] = [];
  const [ex, ey, ez, w] = ask.from;
  if (ask.face) {
    const [item, start] = ask.face;
    seed = faces.item.findIndex((x, f) => x === item && faces.start[f]! <= start && start < faces.start[f]! + faces.count[f]!);
    if (seed < 0) return 'none';
    if (bent(seed)) return 'bent';
    // 보이는 모서리가 없이 이어진 같은 평면의 면까지
    const own = net(faces.node[seed]!);
    const got = new Set([seed]);
    for (const f of got) for (const [, , k] of pairs(f)) if (!own.hard.has(k)) for (const g of own.at.get(k)!) if (!got.has(g) && faces.lies(g, faces.n[seed]!, faces.c[seed]!, flatTol)) got.add(g);
    picked = [...got];
  } else {
    const order = faces.area.map((_, f) => f).sort((a, b) => faces.area[b]! - faces.area[a]!);
    const near = (f: number): number => {
      const c = faces.c[f]!;
      return w ? Math.hypot(ex - c[0], ey - c[1], ez - c[2]) : -dot([ex, ey, ez], c);
    };
    let most = 0;
    let tried = 0;
    const seeds: number[] = [];
    for (const f of order) {
      if (tried >= 32) break;
      if (seeds.some((s) => faces.lies(f, faces.n[s]!, faces.c[s]!, flatTol)) || bent(f)) continue;
      tried++;
      seeds.push(f);
      // 그룹마다 그 평면에 놓인 면의 넓이와 도는 쪽(뒤집힌 면이 섞여도 넓은 쪽을 따른다)
      const by = new Map<number, { area: number; way: number; f: number[] }>();
      faces.node.forEach((node, g) => {
        if (!faces.lies(g, faces.n[f]!, faces.c[f]!, flatTol)) return;
        const x = by.get(node) ?? { area: 0, way: 0, f: [] };
        x.area += faces.area[g]!;
        x.way += faces.area[g]! * Math.sign(dot(faces.n[g]!, faces.n[f]!));
        x.f.push(g);
        by.set(node, x);
      });
      for (const up of [true, false]) {
        const l = [...by.values()].filter((x) => x.way >= 0 === up);
        const area = l.reduce((s, x) => s + x.area, 0);
        if (area > most * 1.001 || (area > most * 0.999 && near(f) < near(seed))) [most, seed, picked] = [area, f, l.flatMap((x) => x.f)];
      }
    }
    if (seed < 0) return faces.item.length ? 'bent' : 'none';
  }

  // 화면에서 보는 쪽. 옆에서 보고 있으면 위·앞·오른쪽 차례
  const n = faces.n[seed]!, o = faces.c[seed]!;
  const eye = unit(w ? [ex - o[0], ey - o[1], ez - o[2]] : [ex, ey, ez]);
  const see = dot(n, eye);
  const side = Math.abs(see) > 1e-3 ? see : [n[2], -n[1], n[0]].find((v) => Math.abs(v) > 1e-3)!;
  const frame = frameOf(side < 0 ? [-n[0], -n[1], -n[2]] : n, o);

  const out: Sheet2 = { rings: [], rough: 0, inner: false };
  const by = new Map<number, number[]>();
  for (const f of picked) push(by, faces.node[f]!, f);
  const twin = new Weld(roundTol);
  const kept: { size: number; box: number[] }[][] = [];
  for (const [node, list] of by) {
    const own = net(node);
    const q = cached((i) => frame.flat(own.weld.p[i]!));
    const mine = new Set(list);
    out.inner ||= list.some((f) => pairs(f).some(([, , k]) => own.hard.has(k) && own.at.get(k)!.filter((g) => mine.has(g)).length > 1));
    const tri = list.flatMap((f) => trisOf(faces, own, f));
    const loops = rings(tri, q, tol);
    if (!loops) return 'broken';
    const fits = new Map<number, ReturnType<typeof fitCurve>>();
    const fit = (c: number | undefined): ReturnType<typeof fitCurve> | undefined => {
      if (c === undefined) return undefined;
      let x = fits.get(c);
      if (!x) fits.set(c, (x = fitCurve(own.curves[c]!, (i) => Math.abs(dot(frame.n, own.weld.p[i]!) - dot(frame.n, o)) <= flatTol, q, roundTol)));
      return x;
    };
    const curveOf = (a: number, b: number): number | undefined => own.curve.get(edgeKey(a, b));
    const made = loops.map((loop) => traced(loop, q, curveOf, fit, tols));
    for (const f of fits.values()) if (f.rough) out.rough++;
    // 다른 그룹이 같은 자리에 같은 윤곽을 두면 하나만
    const box = reachOf(made);
    const id = twin.id([box[0], box[1], box[2] + 3 * box[3]]);
    const sum = made.map((r) => ({ size: r.size, box: reachOf([r]) }));
    const old = kept[id];
    if (old && old.length === sum.length && sum.every((r) => old.some((x) => Math.abs(x.size - r.size) <= 1e-6 * Math.abs(r.size) + roundTol * (r.box[2] - r.box[0] + r.box[3] - r.box[1]) && x.box.every((v, k) => Math.abs(v - r.box[k]!) <= 2 * roundTol)))) continue;
    kept[id] = sum;
    // 구멍이 아주 많은 판도 있다 — 펼침 인자로 넣으면 호출 스택을 넘긴다
    for (const r of made) out.rings.push(r);
  }
  if (!out.rings.length) return 'none';
  out.rings = rotate(out.rings, squareAngle(out.rings));
  return [out];
}

export type Fit = ReturnType<typeof fitCurve>;
/** 닫힌 고리(점 번호) → 곧은 조각과 호. curveOf: 변이 든 원·호의 번호, fit: 그 원·호가 정말 한 원 위에 있나 */
export function traced(loop: readonly number[], q: (i: number) => P2, curveOf: (a: number, b: number) => number | undefined, fit: (c: number | undefined) => Fit | undefined, { tol, roundTol }: Pick<Tols, 'tol' | 'roundTol'>): Ring & { size: number } {
  const size = areaOf(loop.map(q));
  const curve = loop.map((v, k) => curveOf(v, loop[(k + 1) % loop.length]!));
  // 호의 한 토막을 나눈 점(원에서 벗어나 곧게 놓인 것)은 뺀다 — 앞 토막의 곡선이 이어진 토막의 곡선이다
  const at = loop.map((_, k) => k).filter((k) => {
    const c = curve[k];
    return c === undefined || c !== curve[(k + loop.length - 1) % loop.length] || !fit(c)!.drop.has(loop[k]!);
  });
  const inArc = new Set<number>();
  const tagOf = new Map<string, Circle | null>();
  const ids = at.map((k) => loop[k]!);
  at.forEach((k, i) => {
    const [a, b] = [ids[i]!, ids[(i + 1) % ids.length]!];
    const f = fit(curve[k]);
    if (f?.circle || f?.rough) inArc.add(a).add(b);
    if (f?.circle && [a, b].every((x) => onCircle(f.circle!, q(x), roundTol))) tagOf.set(`${a},${b}`, f.circle);
  });
  const l = straighten(ids, q, tol / 5, true, (i) => inArc.has(i));
  return { size, layer: size > 0 ? 'OUTLINE' : 'HOLES', parts: partsOf(l.map(q), l.map((v, k) => tagOf.get(`${v},${l[(k + 1) % l.length]!}`) ?? null), true, roundTol) };
}

/** 셈한 평면 좌표를 다시 셈하지 않는다 */
export function cached(f: (i: number) => P2): (i: number) => P2 {
  const m: P2[] = [];
  return (i) => (m[i] ??= f(i));
}

/** 원·호로 적힌 곡선이 정말 한 원 위에 있나. rough: 이 평면에 있지만 원이 아님(배율로 눌림), drop: 토막을 나눈 점 */
export function fitCurve(segs: readonly number[], flat: (i: number) => boolean, q: (i: number) => P2, tol: number): { circle?: Circle; rough?: boolean; drop: Set<number> } {
  const drop = new Set<number>();
  const ids = [...new Set(segs)];
  // 다른 평면의 호에서 변 하나만 닿은 것은 곧은 변이다
  if (ids.length < 3 || !ids.every(flat)) return { drop };
  const near = new Map<number, number[]>();
  for (let k = 0; k < segs.length; k += 2) {
    push(near, segs[k]!, segs[k + 1]!);
    push(near, segs[k + 1]!, segs[k]!);
  }
  const fits = (list: number[], chords: number[]): Circle | null => {
    const c = circleFit(list.map(q));
    if (!c || !list.every((i) => onCircle(c, q(i), tol))) return null;
    // 토막이 셋 이하면 눌린 호도 한 원에 놓일 수 있다 — 길이까지 같아야 한다
    return chords.length > 3 || Math.max(...chords) - Math.min(...chords) <= 2 * tol ? c : null;
  };
  const all = Array.from({ length: segs.length / 2 }, (_, k) => gap(q(segs[2 * k]!), q(segs[2 * k + 1]!)));
  const whole = fits(ids, all);
  if (whole) return { circle: whole, drop };
  for (const [i, l] of near) if (l.length === 2 && !drop.has(l[0]!) && !drop.has(l[1]!) && off(q(i), q(l[0]!), q(l[1]!)) <= (2 * tol) / 3) drop.add(i);
  const rest = ids.filter((i) => !drop.has(i));
  const circle = drop.size && rest.length > 3 ? fits(rest, [1, 1, 1, 1]) : null;
  return circle ? { circle, drop } : { rough: true, drop: new Set() };
}

/** 자른 자리: 단면마다 한 장 */
function cutSheets(faces: Faces, lines: Lines, rims: ReadonlyMap<number, [V3, V3][]>, planes: readonly { n: V3; d: number }[], tols: Tols): Sheet2[] | OutlineFail {
  const { tol, roundTol } = tols;
  const out: Sheet2[] = [];
  for (const { n, d } of planes) {
    const frame = frameOf(n, [n[0] * d, n[1] * d, n[2] * d]);
    const dist = (p: V3): number => dot(n, p) - d;
    const on = (p: V3): boolean => Math.abs(dist(p)) <= 2 * tol;
    const sheet: Sheet2 = { rings: [], rough: 0, inner: false };
    const done = new Set<number>();
    for (const [node, list] of faces.byNode) {
      const weld = new Weld(tol);
      const tri = list.flatMap((f) => {
        const t = faces.tri(faces.item[f]!, faces.start[f]!);
        return t.every(on) ? t.map((p) => weld.id(p)) : [];
      });
      if (!tri.length) continue;
      done.add(node);
      const loops = rings(tri, cached((i) => frame.flat(weld.p[i]!)), tol);
      if (!loops) return 'broken';
      const soft = softPoints(lines, node, weld, dist, tol);
      for (const loop of loops) sheet.rings.push(cutRing(loop, weld, frame, soft, tols, sheet));
    }
    // 막지 않은 열린 형상: 자른 선을 잇는다
    for (const [node, list] of rims) {
      if (done.has(node)) continue;
      const weld = new Weld(tol);
      const segs = new Map<number, [number, number]>();
      for (const [a, b] of list) {
        if (!on(a) || !on(b)) continue;
        const [i, j] = [weld.id(a), weld.id(b)];
        if (i !== j) segs.set(edgeKey(i, j), [i, j]);
      }
      if (!segs.size) continue;
      const soft = softPoints(lines, node, weld, dist, tol);
      const closed: (Ring & { pts: P2[] })[] = [];
      for (const { ids, loop } of chains([...segs.values()])) {
        const pts = ids.map((i) => frame.flat(weld.p[i]!));
        if (loop && Math.abs(areaOf(pts)) > tol * roundOf(pts)) closed.push({ ...cutRing(ids, weld, frame, soft, tols, sheet), pts });
        else sheet.rings.push({ layer: 'OPEN', parts: partsOf(straighten(loop ? [...ids, ids[0]!] : ids, cached((i) => frame.flat(weld.p[i]!)), 2 * tol, false, (i) => soft.has(i)).map((i) => frame.flat(weld.p[i]!)), [], false, roundTol) });
      }
      // 겹쳐 든 수로 바깥과 구멍을 가른다
      const boxes = closed.map((r) => reachOf([r]));
      closed.forEach((r, i) => {
        const [x, y] = [(r.pts[0]![0] + r.pts[1]![0]) / 2, (r.pts[0]![1] + r.pts[1]![1]) / 2];
        let depth = 0;
        boxes.forEach((b, j) => {
          if (i !== j && x > b[0] && x < b[2] && y > b[1] && y < b[3] && within([x, y], closed[j]!.pts)) depth++;
        });
        sheet.rings.push({ parts: r.parts, layer: depth % 2 ? 'HOLES' : 'OUTLINE' });
      });
    }
    if (sheet.rings.length) out.push(sheet);
  }
  return out.length ? out : 'uncut';
}

function within([x, y]: P2, pts: readonly P2[]): boolean {
  let on = false;
  pts.forEach((a, k) => {
    const b = pts[(k + 1) % pts.length]!;
    if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) on = !on;
  });
  return on;
}

/** 자른 선(cut.ts가 더한 테두리)을 그룹별로 */
function linesOfCut(scene: Scene3d): Map<number, [V3, V3][]> {
  const nm = scene.meshes.length;
  const out = new Map<number, [V3, V3][]>();
  const own = scene.lines.flatMap((l, i): MeshScope['parts'] => (l.id.startsWith('skp-edges-cut-') ? [[nm + i, null]] : []));
  for (const [item, list] of pieces(scene, runTree(scene), own)) {
    const { positions: P, origin: o } = scene.lines[item - nm]!;
    const at = (k: number): V3 => [P[k]! + (o?.[0] ?? 0), P[k + 1]! + (o?.[1] ?? 0), P[k + 2]! + (o?.[2] ?? 0)];
    for (const { node, start, count } of list) {
      let l = out.get(node);
      if (!l) out.set(node, (l = []));
      for (let k = start; k < start + count; k++) l.push([at(6 * k), at(6 * k + 3)]);
    }
  }
  return out;
}

/** 부드러운 모서리를 자른 점(그 점에서 휜 면이 이어진다) */
function softPoints(lines: Lines, node: number, weld: Weld, dist: (p: V3) => number, tol: number): Set<number> {
  const out = new Set<number>();
  for (const { a, b, cls } of lines.get(node) ?? []) {
    if (cls !== 1) continue;
    const [da, db] = [dist(a), dist(b)];
    if (Math.abs(da) <= 2 * tol && Math.abs(db) <= 2 * tol) continue;
    if (da * db > 0 && Math.min(Math.abs(da), Math.abs(db)) > 2 * tol) continue;
    const t = Math.min(1, Math.max(0, da / (da - db)));
    const i = weld.id([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], false);
    if (i >= 0) out.add(i);
  }
  return out;
}

/** 선분들을 끝까지 잇는다. 셋 이상 모이는 점에서는 끊는다 */
function chains(edges: readonly [number, number][]): { ids: number[]; loop: boolean }[] {
  const at = new Map<number, number[]>();
  edges.forEach((e, k) => e.forEach((v) => push(at, v, k)));
  const used = new Uint8Array(edges.length);
  const out: { ids: number[]; loop: boolean }[] = [];
  const walk = (v0: number, k0: number): void => {
    const ids = [v0];
    for (let v = v0, k = k0; ; ) {
      used[k] = 1;
      v = edges[k]![0] === v ? edges[k]![1] : edges[k]![0];
      if (v === v0) {
        out.push({ ids, loop: true });
        return;
      }
      ids.push(v);
      const l = at.get(v)!;
      const to = l.length === 2 ? l.find((x) => !used[x]) : undefined;
      if (to === undefined) break;
      k = to;
    }
    out.push({ ids, loop: false });
  };
  for (const [v, l] of at) if (l.length !== 2) for (const k of l) if (!used[k]) walk(v, k);
  edges.forEach(([a], k) => !used[k] && walk(a, k));
  return out;
}

/** 자른 고리 하나: 부드러운 모서리를 자른 점이 고르게 한 원 위에 이어진 곳만 호로 */
function cutRing(loop: readonly number[], weld: Weld, frame: Frame, soft: ReadonlySet<number>, { tol, roundTol }: Tols, sheet: Sheet2): Ring {
  const q = cached((i) => frame.flat(weld.p[i]!));
  const ids = straighten(loop, q, 2 * tol, true, (i) => soft.has(i));
  const n = ids.length;
  const p = (k: number): P2 => q(ids[((k % n) + n) % n]!);
  const isSoft = (k: number): boolean => soft.has(ids[((k % n) + n) % n]!);
  const len = Array.from({ length: n }, (_, k) => gap(p(k), p(k + 1)));
  const bend = Array.from({ length: n }, (_, k) => Math.asin(Math.max(-1, Math.min(1, turn(p(k - 1), p(k), p(k + 1)) / (len[(k + n - 1) % n]! * len[k]! || 1)))));
  const L = (k: number): number => len[k % n]!;
  const T = (k: number): number => bend[k % n]!;
  /** k 꼭짓점에서 앞뒤 토막이 고르게 이어지나 */
  const even = (k: number, from: number): boolean => isSoft(k) && Math.abs(T(k)) <= MAX_STEP && Math.abs(L(k) - L(from)) <= 2 * roundTol && (k === from + 1 || Math.abs(T(k) - T(from + 1)) <= (4 * roundTol) / L(from));
  const curved = (k: number): boolean => isSoft(k) && Math.abs(T(k)) <= MAX_STEP && Math.abs(T(k)) > 1e-4;
  // 고르지 않은 꼭짓점에서 시작한다. 모두 고르면 고리 전체가 한 원일 수 있다
  let s = 0;
  while (s < n && even(s + n, s + n - 1)) s++;
  const all = s === n;
  if (all) s = 0;
  const tag: (Circle | null)[] = new Array<Circle | null>(n).fill(null);
  for (let k = 0; k < n; ) {
    let j = k + 1;
    while (j < n && even(s + j, s + k)) j++;
    if (j - k >= 3) {
      const pts = Array.from({ length: all && j - k === n ? n : j - k + 1 }, (_, i) => p(s + k + i));
      const c = circleFit(pts);
      if (c && Math.abs(T(s + k + 1)) > 1e-4 && pts.every((x) => onCircle(c, x, roundTol))) for (let i = k; i < j; i++) tag[(s + i) % n] = c;
      k = j;
    } else k++;
  }
  // 휜 면이 이어진 곳인데 호로 보지 못한 것(비스듬히 잘린 원기둥 등)은 꺾은선으로 두고 수만 센다
  let run = 0;
  let first = 0;
  while (first < n && curved(first) && !tag[first]) first++;
  for (let k = 1; k <= n; k++) {
    const v = first + k;
    if (curved(v) && !tag[v % n] && !tag[(v + n - 1) % n]) run++;
    else run = 0;
    if (run === 3) sheet.rough++;
  }
  const pts = ids.map(q);
  return { layer: areaOf(pts) > 0 ? 'OUTLINE' : 'HOLES', parts: partsOf(pts, tag, true, roundTol) };
}

/** 조각들 → 파일 좌표의 도형. exact: 파일 좌표로(반올림 전), fine: 1을 나누는 눈금 */
export function segsOf(parts: readonly Part[], exact: (p: P2) => P2, scale: number, fine: number): Seg[] {
  const round = (v: number): number => Math.round(v * fine) / fine;
  const go = (p: P2): P2 => exact(p).map(round) as P2;
  return parts.flatMap(({ a, b, round: k }): Seg[] => {
    const [p, q] = [go(a), go(b)];
    if (!k) return gap(p, q) ? [{ kind: 'line', a: p, b: q }] : [];
    if (Math.abs(k.sweep) > 2 * Math.PI - 1e-6) return [{ kind: 'circle', c: go(k.c), r: round(k.r * scale) }];
    const l = gap(p, q);
    if (!l) return [];
    // 가운데를 두 끝에서 같은 거리로 옮긴다 — 반올림한 끝점에 호의 끝이 꼭 닿는다
    const c = exact(k.c);
    const d: P2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
    const slip = (c[0] - (p[0] + q[0]) / 2) * d[0] + (c[1] - (p[1] + q[1]) / 2) * d[1];
    const m: P2 = [c[0] - slip * d[0], c[1] - slip * d[1]];
    const at = (x: P2): number => Math.atan2(x[1] - m[1], x[0] - m[0]);
    return [{ kind: 'arc', c: m, r: gap(m, p), from: at(k.sweep > 0 ? p : q), to: at(k.sweep > 0 ? q : p) }];
  });
}
/** 파일의 단위: 인치 모형은 인치, 그 밖은 mm. fine: 좌표를 적는 눈금 */
export const fileUnit = (mm: number): { unit: 'mm' | 'in'; scale: number; fine: number } => (mm === 25.4 ? { unit: 'in', scale: 1, fine: 1e5 } : { unit: 'mm', scale: mm, fine: 1e4 });

const RANK: Readonly<Record<string, number>> = { OUTLINE: 0, HOLES: 1, OPEN: 2 };
/** 파일의 좌표로: 단위와 자리, 끝점이 꼭 맞는 호. 단면이 여럿이면 옆으로 나란히 */
function layout(sheets: readonly Sheet2[], mm: number, cut: boolean, guessed: number): { loops: DxfLoop[]; info: OutlineInfo } | OutlineFail {
  const { unit, scale, fine } = fileUnit(mm);
  const round = (v: number): number => Math.round(v * fine) / fine;
  const info: OutlineInfo = { outer: 0, holes: 0, open: 0, circles: 0, arcs: 0, rough: 0, size: [0, 0], unit, cuts: cut ? sheets.length : 0, ...(guessed ? { guessed } : {}) };
  const loops: DxfLoop[] = [];
  let left = 0;
  for (const s of sheets) {
    const [x0, y0, x1, y1] = reachOf(s.rings);
    const exact = (p: P2): P2 => [(p[0] - x0) * scale + left, (p[1] - y0) * scale];
    for (const { parts, layer } of [...s.rings].sort((a, b) => RANK[a.layer]! - RANK[b.layer]!)) {
      const segs = segsOf(parts, exact, scale, fine);
      if (!segs.length) continue;
      loops.push({ segs, layer });
      info[layer === 'OUTLINE' ? 'outer' : layer === 'HOLES' ? 'holes' : 'open']++;
      for (const x of segs) if (x.kind !== 'line') info[x.kind === 'arc' ? 'arcs' : 'circles']++;
    }
    info.rough += s.rough;
    info.inner ||= s.inner;
    const w = (x1 - x0) * scale;
    info.size = [round(left + w), round(Math.max(info.size[1], (y1 - y0) * scale))];
    left += w + Math.max(w / 10, unit === 'in' ? 0.5 : 10);
  }
  return loops.length ? { loops, info } : 'none';
}
