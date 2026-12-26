/**
 * 618차: 누운 판에서 기둥만큼 따낸다(순수 셈, DOM 없음) — 판의 면들에서 네모와 겹친 데를 덜어 낸 면과 새 옆면, 모서리를 준다. fit.ts가 부른다. 전에는 기둥에 걸린 상판과 선반을 모형에서 하나씩 고쳐야 했다.
 *
 * - 네모가 둘레를 두 번 지나가는 것(변의 가운데나 귀)만 따낸다. 판을 둘로 가르거나 통째로 덮으면 edge, 구멍 · 홈 · 비스듬한 면이 그 자리에 있으면 hit이다
 * - 남은 옆면은 제 재질 그대로고, 새로 생긴 옆면은 덜어 낸 변의 재질이다
 * - 일의 양: 판의 면의 꼭짓점의 수
 */
import type { P2 } from './dxf';
import type { V3 } from './remesh';

/** 부품의 면 하나: 고리들과 밖을 보는 쪽 */
export interface NotchFace {
  loops: V3[][];
  m: V3;
}
export interface Notched {
  /** 바뀐 면(faces의 몇째)마다 새 고리들. 빈 목록이면 없어진 면이다 */
  faces: { k: number; parts: V3[][][] }[];
  /** 새 옆면들과, 재질을 따라갈 면(faces의 몇째) */
  walls: { loop: V3[]; m: V3; like: number }[];
  /** 새 모서리(두 점씩) */
  edges: [V3, V3][];
}
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const add = (a: ArrayLike<number>, b: ArrayLike<number>, k: number): V3 => [a[0]! + k * b[0]!, a[1]! + k * b[1]!, a[2]! + k * b[2]!];
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const EPS = 1e-7;

/** 볼록한 네모 r(반시계)의 안에 든 구간. 없으면 null */
export function insideOf(r: readonly P2[], a: P2, b: P2): [number, number] | null {
  let [t0, t1] = [0, 1];
  for (let k = 0; k < r.length; k++) {
    const [p, q] = [r[k]!, r[(k + 1) % r.length]!];
    const far = (c: P2): number => (q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0]);
    const [x, y] = [far(a), far(b)];
    if (x <= 0 && y <= 0) return null;
    if (x < 0) t0 = Math.max(t0, x / (x - y));
    else if (y < 0) t1 = Math.min(t1, x / (x - y));
  }
  return t1 - t0 > EPS ? [t0, t1] : null;
}
const area = (l: readonly P2[]): number => l.reduce((s, p, k) => { const q = l[(k + 1) % l.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;

/** ring: 덜어 낼 네모(위에서 보아), n: 위. 길이는 좌표의 단위 그대로 */
export function notchOf(faces: readonly NotchFace[], ring: readonly V3[], n: V3, axes: readonly [V3, V3]): Notched | 'edge' | 'hit' | 'miss' {
  const flat = (p: ArrayLike<number>): P2 => [dot(p, axes[0]), dot(p, axes[1])];
  const seen = ring.map(flat);
  const r = area(seen) > 0 ? seen : [...seen].reverse();
  const touches = (l: readonly V3[]): boolean => l.some((p, k) => insideOf(r, flat(p), flat(l[(k + 1) % l.length]!)) !== null || r.every((a, j) => { const [b, c] = [r[(j + 1) % r.length]!, flat(p)]; return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; }));
  const lying = faces.map(({ m }) => Math.abs(dot(m, n)) > 0.9999);
  const heights = faces.flatMap((f, k) => (lying[k] ? [dot(f.loops[0]![0]!, n)] : []));
  const [low, high] = heights.reduce<[number, number]>(([a, b], v) => [Math.min(a, v), Math.max(b, v)], [Infinity, -Infinity]);
  const out: Notched = { faces: [], walls: [], edges: [] };
  /** 위의 면에서 덜어 낸 길: 들어간 점부터 나온 점까지(판의 안쪽), 위와 아래에 함께 쓴다 */
  let path: P2[] | null = null;
  for (const [k, { loops, m }] of faces.entries()) {
    if (!lying[k]) continue;
    const h = dot(loops[0]![0]!, n);
    const up = dot(m, n) > 0;
    const outer = loops.reduce((b, l) => (Math.abs(area(l.map(flat))) > Math.abs(area(b.map(flat))) ? l : b));
    if (loops.some((l) => l !== outer && touches(l))) return 'hit';
    if (!touches(outer)) continue;
    // 홈이나 턱의 바닥
    if ((up && h < high - EPS) || (!up && h > low + EPS)) return 'hit';
    const at = (p: P2): V3 => add(add([n[0] * h, n[1] * h, n[2] * h], axes[0], p[0]), axes[1], p[1]);
    // 위에서 보아 반시계로
    const l = up ? outer : [...outer].reverse();
    const cuts = l.map((p, i) => insideOf(r, flat(p), flat(l[(i + 1) % l.length]!)));
    const [ins, outs]: [[number, number][], [number, number][]] = [[], []];
    cuts.forEach((c, i) => { if (!c) return; if (c[0] > EPS) ins.push([i, c[0]]); if (c[1] < 1 - EPS) outs.push([i, c[1]]); });
    // 꼭짓점에서 꼭 들고 나는 것
    cuts.forEach((c, i) => { const j = (i + 1) % l.length; if (c && c[1] >= 1 - EPS && !(cuts[j] && cuts[j]![0] <= EPS)) outs.push([i, 1]); if (cuts[j] && cuts[j]![0] <= EPS && !(c && c[1] >= 1 - EPS)) ins.push([j, 0]); });
    if (ins.length !== 1 || outs.length !== 1) return 'edge';
    const mix = ([i, t]: [number, number]): P2 => { const [a, b] = [flat(l[i]!), flat(l[(i + 1) % l.length]!)]; return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]; };
    const [from, to] = [mix(ins[0]!), mix(outs[0]!)];
    // 네모의 둘레를 따라 들어간 점에서 나온 점까지: 판의 안을 지나므로 시계로 돈다
    const side = (p: P2): number => r.reduce((b, a, j) => { const q = r[(j + 1) % r.length]!; const d = Math.abs((q[0] - a[0]) * (p[1] - a[1]) - (q[1] - a[1]) * (p[0] - a[0])) / Math.hypot(q[0] - a[0], q[1] - a[1]); return d < b.d ? { d, j } : b; }, { d: Infinity, j: 0 }).j;
    const corners: P2[] = [];
    const along = (j: number, p: P2): number => { const [a, b] = [r[j]!, r[(j + 1) % r.length]!]; return (p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1]); };
    const [s0, s1] = [side(from), side(to)];
    if (s0 !== s1 || along(s0, to) > along(s0, from)) for (let j = s0; ; j = (j + r.length - 1) % r.length) { corners.push(r[j]!); if ((j + r.length - 1) % r.length === s1 || corners.length === r.length) break; }
    path = [from, ...corners, to];
    // 나온 점부터 들어간 점까지의 둘레와 새 길
    const rest: V3[] = [];
    for (let i = (outs[0]![0] + 1) % l.length, c = 0; c < l.length; i = (i + 1) % l.length, c++) { const own = cuts[(i + l.length - 1) % l.length]; const here = cuts[i]; if (!(own && own[1] >= 1 - EPS) && !(here && here[0] <= EPS)) rest.push(l[i]!); if (i === ins[0]![0]) break; }
    const next = [...rest, ...path.map(at)].filter((p, i, a) => { const q = a[(i + a.length - 1) % a.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-6; });
    out.faces.push({ k, parts: [[up ? next : next.reverse(), ...loops.filter((x) => x !== outer)]] });
  }
  if (!path) return 'miss';
  let like = -1;
  for (const [k, { loops, m }] of faces.entries()) {
    if (lying[k] || !loops.some(touches)) continue;
    // 서 있는 네모난 옆면만 줄인다
    if (Math.abs(dot(m, n)) > 1e-4) return 'hit';
    const outer = loops.reduce((b, l) => (l.length && reach(l) > reach(b) ? l : b));
    if (loops.some((l) => l !== outer && touches(l)) || outer.some((p) => Math.abs(dot(p, n) - low) > 1e-4 && Math.abs(dot(p, n) - high) > 1e-4)) return 'hit';
    const d = cross(n, m);
    const ts = outer.map((p) => dot(p, d));
    const [t0, t1] = [ts.reduce((a, b) => Math.min(a, b)), ts.reduce((a, b) => Math.max(a, b))];
    const base = add(outer[0]!, d, 0 - ts[0]!);
    const spot = (t: number, h: number): V3 => { const p = add(base, d, t); return add(p, n, h - dot(p, n)); };
    const got = insideOf(r, flat(spot(t0, low)), flat(spot(t1, low)));
    if (!got) continue;
    const parts = ([[0, got[0]], [got[1], 1]] as const).filter(([a, b]) => b - a > EPS).map(([a, b]): V3[][] => { const [p, q] = [t0 + a * (t1 - t0), t0 + b * (t1 - t0)]; const quad = [spot(p, low), spot(q, low), spot(q, high), spot(p, high)]; return [quad, ...loops.filter((l) => l !== outer && l.every((x) => dot(x, d) > p - EPS && dot(x, d) < q + EPS))]; });
    out.faces.push({ k, parts });
    if (like < 0 || got[1] - got[0] > 0.5) like = k;
  }
  if (like < 0) return 'hit';
  const lift = (p: P2, h: number): V3 => add(add([n[0] * h, n[1] * h, n[2] * h], axes[0], p[0]), axes[1], p[1]);
  path.slice(1).forEach((b, k) => {
    const a = path![k]!;
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1e-6) return;
    const [p, q, u, v] = [lift(a, high), lift(b, high), lift(b, low), lift(a, low)];
    const way = add(q, p, -1);
    const m = cross(way, n);
    const s = Math.hypot(...m);
    out.walls.push({ loop: [v, u, q, p], m: m.map((x) => x / s) as V3, like });
    out.edges.push([p, q], [v, u]);
  });
  for (const p of path) out.edges.push([lift(p, high), lift(p, low)]);
  return out;
}
/** 고리의 긴 정도 */
const reach = (l: readonly V3[]): number => l.reduce((m, p) => Math.max(m, Math.hypot(...add(p, l[0]!, -1))), 0);
