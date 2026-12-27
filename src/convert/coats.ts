/**
 * 622차: 칠할 면의 넓이와 가려진 데(순수 셈, DOM 없음) — 부품마다 그린 면을 앞 · 뒤 · 옆 · 안쪽으로 가르고, 조립하면 다른 부품에 붙어 가려지는 몫을 뺀다. 고르고 도료로 바꾸는 것은 app/paintjob.ts, 화면은 app/paintview.ts다.
 *
 * - 넓이는 그린 면 그대로다. 그래서 창과 뚫린 구멍은 저절로 빠지고, 굴린 모서리와 홈의 벽은 펼친 넓이가 든다. 원은 SketchUp이 나눈 변 그대로라 정확한 원보다 조금 작다(24각형이면 1.2 %)
 * - 앞과 뒤: 도면의 앞면이 보는 쪽(lays.ts)의 가장 바깥 면. 폭이 WIDE(50 mm — 이음 구멍과 가르는 mates.ts의 값)부터인 우묵한 데는 그 바닥과 벽까지 그쪽 면이다: 통판을 파서 만든 문의 가운데가 그렇다. 우묵한 데의 폭은 넓이와 둘레가 같은 네모의 짧은 쪽으로 본다
 * - 옆: 바깥 윤곽의 벽과, 거기에 가로로 이어진 비스듬한 면(깎거나 굴린 모서리). 안쪽: 나머지(구멍과 홈, 좁은 턱). 뚫린 창의 벽도 안쪽이다
 * - 자세를 모르는 것과 각재는 앞뒤를 가르지 않는다: 볼록하게 두른 겉에 놓인 면은 옆, 나머지는 안쪽이다
 * - 가려진 데: 다른 부품의 면이 NEAR(1 mm — mates.ts NEAR_MM) 안에서 나란히 마주 보는 자리. 바깥이 서로 마주 볼 때만이다: 얇은 테이프의 바깥 면이 판의 옆면과 1 mm 안에 있어도 가려진 것이 아니다.
 *   면을 어느 쪽으로 그렸는지는 보지 않고, 그 자리에서 줄을 그어 살이 어느 쪽인지로 바깥을 정한다. 여럿이 함께 가린 자리는 한 번만 센다
 * - 1 mm보다 깊이 파고들게 그린 자리는 마주 보는 면이 없어 빼지 않는다(「만들기 전 점검」이 말한다). 철물은 떼고 칠하므로 부르는 쪽이 주지 않는다
 * - 일의 양: 부품마다 면의 수 × 같은 쪽을 보는 평면의 수, 상자가 닿는 짝마다 나란한 평면의 짝, 가린 면이 있는 평면마다 그 부품의 면의 수
 */
import type { P2 } from './dxf';
import { Weld } from './hide';
import { type Box, boxOf, type Flap, joined, uncovered } from './seen';

type V3 = readonly [number, number, number];
export const COAT_SIDES = ['front', 'back', 'side', 'inner'] as const;
const [FRONT, BACK, SIDE, INNER] = [0, 1, 2, 3];
/** 마주 붙은 것으로 볼 틈과, 그쪽 면으로 볼 우묵한 데의 폭(mm) */
export const [NEAR, WIDE] = [1, 50];
/** 한 평면으로 볼 거리(mm), 바깥인지 볼 때 비켜 보는 거리 */
const [FLAT, STEP] = [0.02, 0.05];
/** 벽(앞뒤에 수직)과 바닥(앞뒤와 나란함)으로 볼 기울기 */
const [WALL, FLOOR] = [0.002, 0.9999];

export interface CoatPiece {
  /** 삼각형(mm, 아홉 수씩) */
  tris: Float64Array;
  /** 도면의 왼쪽 아래가 놓인 자리와 도면의 가로 · 세로 · 앞면이 보는 쪽(tris와 같은 좌표, 자리는 mm). 모르거나 각재면 null */
  lay: readonly number[] | null;
}
export interface Coat {
  /** 삼각형마다의 쪽(COAT_SIDES의 차례)과 넓이, 가려진 넓이(mm²) */
  side: Uint8Array;
  /** 안쪽 바닥이 트인 쪽: 1 앞, 2 뒤. 바닥이 아니면 0 */
  opens: Uint8Array;
  area: Float64Array;
  hid: Float64Array;
  /** 쪽마다의 넓이와 가려진 넓이 */
  sums: { area: number; hid: number }[];
  /** 앞(0)과 뒤(1)의 가려진 데(도면의 자리, 볼록한 조각들) */
  marks: { side: 0 | 1; p: P2[] }[];
}
interface Plane {
  n: V3;
  d: number;
  tris: number[];
  /** 살이 없는 쪽: n 쪽이면 1, 반대면 −1, 모르면 0 */
  out?: number;
}
interface Shape {
  t: Float64Array;
  area: Float64Array;
  n: Float64Array;
  planes: Plane[];
  /** 삼각형마다 든 평면 */
  on: Int32Array;
  by: Map<string, number[]>;
  box: readonly [V3, V3];
}
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** 법선이 비슷한 평면끼리 담는 칸. 칸의 끝에 걸린 것은 이웃 칸까지 본다 */
const CELL = 0.05;
function* cellsOf(n: ArrayLike<number>, slack: number): Generator<string> {
  const c = [0, 1, 2].map((k) => { const v = n[k]! / CELL; return [...new Set([Math.floor(v - slack), Math.floor(v + slack)])]; });
  for (const a of c[0]!) for (const b of c[1]!) for (const e of c[2]!) yield `${a} ${b} ${e}`;
}
function shapeOf(t: Float64Array): Shape {
  const count = t.length / 9;
  const [area, n] = [new Float64Array(count), new Float64Array(3 * count)];
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < t.length; i++) { const v = t[i]!; if (v < lo[i % 3]!) lo[i % 3] = v; if (v > hi[i % 3]!) hi[i % 3] = v; }
  for (let i = 0; i < count; i++) {
    const k = 9 * i;
    const [a, b, c, d, e, f] = [t[k + 3]! - t[k]!, t[k + 4]! - t[k + 1]!, t[k + 5]! - t[k + 2]!, t[k + 6]! - t[k]!, t[k + 7]! - t[k + 1]!, t[k + 8]! - t[k + 2]!];
    const [x, y, z] = [b * f - c * e, c * d - a * f, a * e - b * d];
    const long = Math.hypot(x, y, z);
    if (!(long > 1e-9)) continue;
    area[i] = long / 2;
    n[3 * i] = x / long; n[3 * i + 1] = y / long; n[3 * i + 2] = z / long;
  }
  const s: Shape = { t, area, n, planes: [], on: new Int32Array(count).fill(-1), by: new Map(), box: [lo as unknown as V3, hi as unknown as V3] };
  // 넓은 것부터: 가는 삼각형의 법선은 어림이라 넓은 면에 붙인다
  for (const i of Array.from({ length: count }, (_, k) => k).filter((k) => area[k]! > 0).sort((p, q) => area[q]! - area[p]!)) {
    const own = n.subarray(3 * i, 3 * i + 3);
    const on = (p: Plane): boolean => Math.abs(dot(p.n, own)) > 0.999 && [0, 3, 6].every((k) => Math.abs(dot(p.n, t.subarray(9 * i + k, 9 * i + k + 3)) - p.d) < FLAT);
    let hit = -1;
    for (const key of [...cellsOf(own, 0.02), ...cellsOf(own.map((v) => 0 - v), 0.02)]) { hit = s.by.get(key)?.find((k) => on(s.planes[k]!)) ?? -1; if (hit >= 0) break; }
    if (hit >= 0) { s.planes[hit]!.tris.push(i); s.on[i] = hit; continue; }
    const plane: Plane = { n: [own[0]!, own[1]!, own[2]!], d: dot(own, t.subarray(9 * i, 9 * i + 3)), tris: [i] };
    const id = (s.on[i] = s.planes.push(plane) - 1);
    for (const key of cellsOf(own, 0)) s.by.set(key, [...(s.by.get(key) ?? []), id]);
  }
  return s;
}
/** 그 자리에서 dir 쪽으로 만나는 면의 수가 홀수인가(살 속인가) */
function inside({ t, area }: Shape, o: V3, dir: V3): boolean {
  let hits = 0;
  for (let i = 0; i < area.length; i++) {
    if (!area[i]) continue;
    const k = 9 * i;
    const [ax, ay, az] = [t[k]!, t[k + 1]!, t[k + 2]!];
    const [bx, by, bz, cx, cy, cz] = [t[k + 3]! - ax, t[k + 4]! - ay, t[k + 5]! - az, t[k + 6]! - ax, t[k + 7]! - ay, t[k + 8]! - az];
    const [px, py, pz] = [dir[1] * cz - dir[2] * cy, dir[2] * cx - dir[0] * cz, dir[0] * cy - dir[1] * cx];
    const det = bx * px + by * py + bz * pz;
    if (Math.abs(det) < 1e-12) continue;
    const [sx, sy, sz] = [o[0] - ax, o[1] - ay, o[2] - az];
    const u = (sx * px + sy * py + sz * pz) / det;
    if (u < 0 || u > 1) continue;
    const [qx, qy, qz] = [sy * bz - sz * by, sz * bx - sx * bz, sx * by - sy * bx];
    const v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) / det;
    if (v < 0 || u + v > 1) continue;
    if ((cx * qx + cy * qy + cz * qz) / det > 0) hits++;
  }
  return hits % 2 === 1;
}
const SKEWS: readonly V3[] = [[0.0123, 0.0371, 0.0217], [-0.0317, 0.0139, 0.0281], [0.0231, -0.0253, -0.0119]];
/** 그 평면의 바깥이 n 쪽인가(1), 반대쪽인가(−1). 막히지 않은 모양이라 모르면 0 */
const outOf = (s: Shape, p: Plane): number => (p.out ??= outAt(s, p, p.tris[0]!));
/** 그 삼각형의 자리에서 */
function outAt(s: Shape, p: Plane, tri: number): number {
  const { t } = s;
  const k = 9 * tri;
  const c = [0, 1, 2].map((a) => (t[k + a]! + t[k + 3 + a]! + t[k + 6 + a]!) / 3);
  for (const skew of SKEWS) {
    const [up, down] = [1, -1].map((w) => inside(s, [0, 1, 2].map((a) => c[a]! + 0.01 * w * p.n[a]!) as unknown as V3, [0, 1, 2].map((a) => w * p.n[a]! + skew[a]!) as unknown as V3));
    if (up !== down) return up ? -1 : 1;
  }
  return 0;
}

/** 넓이와 둘레가 같은 네모의 짧은 쪽. 그런 네모가 없으면(둥근 것) 넓이가 같은 정사각의 변 */
export const widthOf = (area: number, round: number): number => { const half = round / 2; const gap = half * half - 4 * area; return gap > 0 ? (half - Math.sqrt(gap)) / 2 : Math.sqrt(area); };

/** 앞에서 내려다본 자리에 살이 있나 */
class Cover {
  private readonly cells = new Map<number, number[]>();
  private readonly size: number;
  constructor(private readonly q: Float64Array, own: readonly number[], span: number) {
    this.size = Math.max(span / 64, 1);
    for (const i of own) {
      const [x, y] = [0, 1].map((c) => [0, 3, 6].map((k) => q[9 * i + k + c]!)) as [number[], number[]];
      const [x0, x1, y0, y1] = [Math.min(x[0]!, x[1]!, x[2]!), Math.max(x[0]!, x[1]!, x[2]!), Math.min(y[0]!, y[1]!, y[2]!), Math.max(y[0]!, y[1]!, y[2]!)].map((v) => Math.floor(v / this.size)) as [number, number, number, number];
      for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) { const key = a * 4096 + b; const l = this.cells.get(key); if (l) l.push(i); else this.cells.set(key, [i]); }
    }
  }
  has(x: number, y: number): boolean {
    const { q } = this;
    return !!this.cells.get(Math.floor(x / this.size) * 4096 + Math.floor(y / this.size))?.some((i) => {
      const k = 9 * i;
      const s = (a: number, b: number): number => (q[k + b]! - q[k + a]!) * (y - q[k + a + 1]!) - (q[k + b + 1]! - q[k + a + 1]!) * (x - q[k + a]!);
      const [u, v, w] = [s(0, 3), s(3, 6), s(6, 0)];
      return (u >= 0 && v >= 0 && w >= 0) || (u <= 0 && v <= 0 && w <= 0);
    });
  }
}
/** 도면의 자세로 옮긴 점들: 가로, 세로, 앞면에서 앞으로 */
const placed = (t: Float64Array, lay: readonly number[]): Float64Array => {
  const q = new Float64Array(t.length);
  for (let i = 0; i < t.length; i += 3) {
    const p = [t[i]! - lay[0]!, t[i + 1]! - lay[1]!, t[i + 2]! - lay[2]!];
    for (let c = 0; c < 3; c++) q[i + c] = dot(p, lay.slice(3 + 3 * c, 6 + 3 * c));
  }
  return q;
};
function sidesOf(s: Shape, lay: readonly number[]): Pick<Coat, 'side' | 'opens'> {
  const { area, planes } = s;
  const out = new Uint8Array(area.length).fill(INNER);
  const opens = new Uint8Array(area.length);
  const q = placed(s.t, lay);
  const live = Array.from(area.keys()).filter((i) => area[i]! > 0);
  const [low, high] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const i of live) for (let k = 9 * i; k < 9 * i + 9; k++) { const c = k % 3; low[c] = Math.min(low[c]!, q[k]!); high[c] = Math.max(high[c]!, q[k]!); }
  const front = lay.slice(9, 12);
  const up = new Float64Array(area.length);
  for (const p of planes) { const v = dot(p.n, front); for (const i of p.tris) up[i] = v; }
  const flat = (i: number): boolean => Math.abs(up[i]!) > FLOOR;
  const wall = (i: number): boolean => Math.abs(up[i]!) < WALL;
  const z = (i: number): number => (q[9 * i + 2]! + q[9 * i + 5]! + q[9 * i + 8]!) / 3;
  for (const i of live) if (flat(i)) { if (high[2]! - z(i) < STEP) out[i] = FRONT; else if (z(i) - low[2]! < STEP) out[i] = BACK; }

  // ── 바깥 윤곽: 한쪽에 살이 없는 벽과 가로 변을 잇고, 두른 네모에 닿는 고리가 바깥이다 ──
  const span = Math.max(high[0]! - low[0]!, high[1]! - low[1]!);
  const solid = new Cover(q, live.filter((i) => !wall(i)), span);
  const [weld, plan] = [new Weld(0.02), new Weld(0.02)];
  const ids = new Int32Array(3 * area.length);
  const spots = new Int32Array(3 * area.length);
  for (const i of live) for (let c = 0; c < 3; c++) { const k = 9 * i + 3 * c; ids[3 * i + c] = weld.id(q[k]!, q[k + 1]!, q[k + 2]!); spots[3 * i + c] = plan.id(q[k]!, q[k + 1]!, 0); }
  const up_ = Array.from({ length: plan.at.length / 3 }, (_, i) => i);
  const find = (i: number): number => { while (up_[i] !== i) i = up_[i] = up_[up_[i]!]!; return i; };
  const join = (a: number, b: number): void => { up_[find(a)] = find(b); };
  /** 가로 변: 앞뒤로 기울지 않고 길이가 있다 */
  const level = (i: number, c: number): boolean => { const [a, b] = [9 * i + 3 * c, 9 * i + 3 * ((c + 1) % 3)]; return Math.abs(q[a + 2]! - q[b + 2]!) < 0.01 && Math.hypot(q[a]! - q[b]!, q[a + 1]! - q[b + 1]!) > 0.02; };
  const rim = new Map<number, number>();
  const brink: [tri: number, spot: number][] = [];
  for (const i of live) {
    if (flat(i)) continue;
    const k = 9 * i;
    if (wall(i)) {
      const [x, y] = [0, 1].map((c) => (q[k + c]! + q[k + 3 + c]! + q[k + 6 + c]!) / 3) as [number, number];
      const n = [0, 1].map((c) => dot(s.n.subarray(3 * i, 3 * i + 3), lay.slice(3 + 3 * c, 6 + 3 * c))) as [number, number];
      if (solid.has(x + STEP * n[0], y + STEP * n[1]) && solid.has(x - STEP * n[0], y - STEP * n[1])) continue;
      rim.set(i, spots[3 * i]!);
      join(spots[3 * i]!, spots[3 * i + 1]!);
      join(spots[3 * i]!, spots[3 * i + 2]!);
      continue;
    }
    for (let c = 0; c < 3; c++) {
      if (!level(i, c)) continue;
      const [a, b, o] = [k + 3 * c, k + 3 * ((c + 1) % 3), k + 3 * ((c + 2) % 3)];
      const [dx, dy] = [q[b]! - q[a]!, q[b + 1]! - q[a + 1]!];
      const l = Math.hypot(dx, dy);
      const way = dx * (q[o + 1]! - q[a + 1]!) - dy * (q[o]! - q[a]!) > 0 ? 1 : -1;
      if (solid.has((q[a]! + q[b]!) / 2 + (STEP * way * dy) / l, (q[a + 1]! + q[b + 1]!) / 2 - (STEP * way * dx) / l)) continue;
      brink.push([i, spots[3 * i + c]!]);
      join(spots[3 * i + c]!, spots[3 * i + ((c + 1) % 3)]!);
    }
  }
  const outer = new Set<number>();
  for (const spot of [...rim.values(), ...brink.map((x) => x[1])]) outer.add(find(spot));
  const met = new Set<number>();
  for (const i of [...rim.keys(), ...brink.map((x) => x[0])]) for (let c = 0; c < 3; c++) { const [x, y] = [q[9 * i + 3 * c]!, q[9 * i + 3 * c + 1]!]; if (x - low[0]! < STEP || high[0]! - x < STEP || y - low[1]! < STEP || high[1]! - y < STEP) met.add(find(spots[3 * i + c]!)); }
  for (const r of outer) if (!met.has(r)) outer.delete(r);

  // ── 이웃: 변을 함께 쓰는 삼각형들 ──
  const edges = new Map<number, number[]>();
  const size = weld.at.length / 3;
  const edge = (i: number, c: number): number => { const [a, b] = [ids[3 * i + c]!, ids[3 * i + ((c + 1) % 3)]!]; return Math.min(a, b) * size + Math.max(a, b); };
  for (const i of live) for (let c = 0; c < 3; c++) { const key = edge(i, c); const l = edges.get(key); if (l) l.push(i); else edges.set(key, [i]); }
  /** seeds에서, 가로 변이나 한 평면으로 이어진 비스듬한 면까지 */
  const spread = (seeds: Iterable<number>, side: number, able: (i: number) => boolean): void => {
    const todo = [...seeds];
    for (const i of todo) out[i] = side;
    while (todo.length) {
      const i = todo.pop()!;
      for (let c = 0; c < 3; c++) for (const j of edges.get(edge(i, c))!) {
        if (j === i || out[j] !== INNER || flat(j) || !able(j)) continue;
        if (!level(i, c) && Math.abs(dot(s.n.subarray(3 * i, 3 * i + 3), s.n.subarray(3 * j, 3 * j + 3))) < 0.9999) continue;
        out[j] = side;
        todo.push(j);
      }
    }
  };
  spread([...[...rim].filter(([, spot]) => outer.has(find(spot))).map(([i]) => i), ...brink.filter(([, spot]) => outer.has(find(spot))).map(([i]) => i)], SIDE, (i) => !wall(i));

  // ── 넓은 우묵한 데 ──
  const seen = new Set<number>();
  for (const from of live) {
    if (seen.has(from) || !flat(from) || out[from] !== INNER) continue;
    const own = [from];
    seen.add(from);
    let [sum, round] = [0, 0];
    for (let k = 0; k < own.length; k++) {
      const i = own[k]!;
      sum += area[i]!;
      for (let c = 0; c < 3; c++) {
        const next = edges.get(edge(i, c))!.filter((j) => j !== i && flat(j) && out[j] === INNER && Math.abs(z(j) - z(i)) < STEP);
        if (!next.length) { const [a, b] = [9 * i + 3 * c, 9 * i + 3 * ((c + 1) % 3)]; round += Math.hypot(q[a]! - q[b]!, q[a + 1]! - q[b + 1]!); }
        for (const j of next) if (!seen.has(j)) { seen.add(j); own.push(j); }
      }
    }
    const plane = planes[s.on[from]!]!;
    const way = outAt(s, plane, from) * dot(plane.n, front);
    if (!way) continue;
    for (const i of own) opens[i] = way > 0 ? 1 : 2;
    if (widthOf(sum, round) >= WIDE - FLAT) spread(own, way > 0 ? FRONT : BACK, (i) => !rim.has(i));
  }
  return { side: out, opens };
}
/** 볼록하게 두른 겉에 놓인 면은 옆, 나머지는 안쪽 */
function wrapped({ t, area, planes }: Shape): Uint8Array {
  const out = new Uint8Array(area.length).fill(INNER);
  for (const p of planes) {
    let [over, under] = [false, false];
    for (let i = 0; i < t.length && !(over && under); i += 3) { const v = p.n[0] * t[i]! + p.n[1] * t[i + 1]! + p.n[2] * t[i + 2]! - p.d; if (v > STEP) over = true; else if (v < -STEP) under = true; }
    if (!(over && under)) for (const i of p.tris) out[i] = SIDE;
  }
  return out;
}

/** 부품마다의 칠할 면. 조금씩 나눠 돈다 */
export function* coatsOf(pieces: readonly CoatPiece[]): Generator<void, Coat[]> {
  const shapes: Shape[] = [];
  for (const { tris } of pieces) { shapes.push(shapeOf(tris)); yield; }
  const out: Coat[] = [];
  for (const [i, s] of shapes.entries()) {
    const { lay } = pieces[i]!;
    out.push({ ...(lay ? sidesOf(s, lay) : { side: wrapped(s), opens: new Uint8Array(s.area.length) }), area: s.area, hid: new Float64Array(s.area.length), sums: [], marks: [] });
    yield;
  }
  // ── 마주 붙은 자리 ──
  const order = shapes.map((_, i) => i).sort((a, b) => shapes[a]!.box[0][0] - shapes[b]!.box[0][0]);
  const near: number[][] = shapes.map(() => []);
  let open: number[] = [];
  for (const j of order) {
    const [lo, hi] = shapes[j]!.box;
    open = open.filter((i) => shapes[i]!.box[1][0] >= lo[0] - NEAR);
    for (const i of open) if ([1, 2].every((c) => shapes[i]!.box[0][c]! <= hi[c]! + NEAR && shapes[i]!.box[1][c]! >= lo[c]! - NEAR)) { near[i]!.push(j); near[j]!.push(i); }
    open.push(j);
  }
  for (const [i, s] of shapes.entries()) {
    const coat = out[i]!;
    const { lay } = pieces[i]!;
    for (const p of near[i]!.length ? s.planes : []) {
      const covers: Flap[] = [];
      const axis = Math.abs(p.n[0]) < 0.6 ? [1, 0, 0] : [0, 1, 0];
      const bare = [0, 1, 2].map((c) => axis[c]! - dot(axis, p.n) * p.n[c]!);
      const u = bare.map((v) => v / Math.hypot(...bare));
      const v = [p.n[1] * u[2]! - p.n[2] * u[1]!, p.n[2] * u[0]! - p.n[0] * u[2]!, p.n[0] * u[1]! - p.n[1] * u[0]!];
      const flap = (t: Float64Array, k: number, f: number): Flap => {
        const l = [0, 3, 6].map((c): P2 => { const q = t.subarray(9 * k + c, 9 * k + c + 3); return [dot(q, u), dot(q, v)]; }) as [P2, P2, P2];
        const turned = (l[1][0] - l[0][0]) * (l[2][1] - l[0][1]) - (l[1][1] - l[0][1]) * (l[2][0] - l[0][0]) < 0;
        return { f, p: turned ? [l[0], l[2], l[1]] : l };
      };
      /** 이 평면의 면들을 두른 네모 */
      let mine_: Box | undefined;
      for (const j of near[i]!) {
        const other = shapes[j]!;
        const had = new Set<number>();
        for (const key of [...cellsOf(p.n, 0.05), ...cellsOf(p.n.map((x) => 0 - x), 0.05)]) for (const id of other.by.get(key) ?? []) {
          if (had.has(id)) continue;
          had.add(id);
          const r = other.planes[id]!;
          const same = dot(p.n, r.n);
          if (Math.abs(same) < 0.9999) continue;
          const gap = dot(p.n, other.t.subarray(9 * r.tris[0]!, 9 * r.tris[0]! + 3)) - p.d;
          if (Math.abs(gap) > NEAR + FLAT) continue;
          // 겹치는 자리가 없는 것부터 거른다: 바깥을 정하는 데 드는 일이 그 부품의 면의 수다(구멍이 많은 판 둘을 겹쳐 놓으면 벽마다 나란한 짝이 있다)
          const theirs_ = r.tris.map((k) => flap(other.t, k, -1));
          mine_ ??= joined(p.tris.map((k) => boxOf(flap(s.t, k, k).p)));
          const by = joined(theirs_.map((x) => (x.box = boxOf(x.p))));
          if (Math.min(mine_[2], by[2]) - Math.max(mine_[0], by[0]) < FLAT || Math.min(mine_[3], by[3]) - Math.max(mine_[1], by[1]) < FLAT) continue;
          const [mine, theirs] = [outOf(s, p), outOf(other, r) * Math.sign(same)];
          // 바깥을 모르는 것(막히지 않은 모양)은 딱 붙어 있을 때만
          if (mine && theirs ? mine === theirs : Math.abs(gap) > 0.25) continue;
          for (const x of theirs_) covers.push(x);
        }
      }
      if (!covers.length) continue;
      const { hid } = uncovered(p.tris.map((k) => flap(s.t, k, k)), covers, (f) => (f < 0 ? 1 : 0), 0.002);
      for (const [k, l] of hid) for (const q of l) {
        let sum = 0;
        q.forEach((a, m) => { const b = q[(m + 1) % q.length]!; sum += a[0] * b[1] - a[1] * b[0]; });
        coat.hid[k] = Math.min(coat.area[k]!, coat.hid[k]! + Math.abs(sum) / 2);
        const side = coat.side[k]!;
        if (lay && side < 2) coat.marks.push({ side: side as 0 | 1, p: q.map(([x, y]): P2 => { const w = [0, 1, 2].map((c) => u[c]! * x + v[c]! * y + p.n[c]! * p.d - lay[c]!); return [dot(w, lay.slice(3, 6)), dot(w, lay.slice(6, 9))]; }) });
      }
      yield;
    }
    coat.sums = COAT_SIDES.map((_, side) => { const sum = { area: 0, hid: 0 }; coat.side.forEach((x, k) => { if (x === side) { sum.area += coat.area[k]!; sum.hid += coat.hid[k]!; } }); return sum; });
  }
  return out;
}
