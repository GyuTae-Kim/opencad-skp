/**
 * 584차: 볼록한 덩어리에서 볼록한 것들을 파낸 입체를 mm로 짓는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다). 서로 만난 V홈, 끝이 둥근 V홈, 비스듬한 끝으로 트인 홈처럼
 * 축에 나란하지 않은 것을 짓는다. 볼록한 것은 반공간의 목록이고, 한 평면의 조각은 한 면으로 모은다(SketchUp이 그리는 대로)
 */
import type { EdgeProps, Ents, FaceSpec, V } from './twowriters';

type P2 = [number, number];
/** n·x ≤ d */
export type Half = readonly [n: V, d: number];
const EPS = 1e-6;
const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };
export const half = (n: V, d: number): Half => { const l = Math.hypot(...n); return [unit(n), d / l]; };
export const boxed = ([x0, y0, z0, x1, y1, z1]: readonly number[]): Half[] => [[[-1, 0, 0], -x0!], [[1, 0, 0], x1!], [[0, -1, 0], -y0!], [[0, 1, 0], y1!], [[0, 0, -1], -z0!], [[0, 0, 1], z1!]];
/** 윗면(z = top)에서 p–q를 따라 판 V홈: 입구의 폭 wide, 깊이 deep, 바닥의 폭 foot. ends: 끝이 곧은가(square), 날이 만든 원뿔인가(n각), 끝없이 이어지나 */
export function veeCut(p: P2, q: P2, top: number, wide: number, deep: number, { foot = 0, n = 24, ends = 'round' }: { foot?: number; n?: number; ends?: 'round' | 'square' } = {}): Half[] {
  const k = (wide - foot) / 2 / deep;
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const e: P2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  const turn = Math.atan2(e[1], e[0]);
  // dir로 가장 먼 바닥의 자리에서 깊이마다 k씩 벌어진다
  const wall = (t: number, lean = true): Half => {
    const [x, y] = [Math.cos(t), Math.sin(t)];
    const far = Math.max(p[0] * x + p[1] * y, q[0] * x + q[1] * y) + (lean ? foot / 2 : 0);
    return lean ? half([x, y, -k], far - k * (top - deep)) : half([x, y, 0], far);
  };
  const up: Half = [[0, 0, 1], top + 1], low: Half = [[0, 0, -1], -(top - deep)];
  if (ends === 'square') return [wall(turn + Math.PI / 2), wall(turn - Math.PI / 2), wall(turn, false), wall(turn + Math.PI, false), up, ...(foot ? [low] : [])];
  // 둥근 끝의 면은 곧은 벽에서 반 칸씩 비켜 시작한다: 꼭짓점이 원 위에 놓이도록 면의 안쪽 반지름을 줄인다
  const c = Math.cos(Math.PI / n);
  const cone = Array.from({ length: n }, (_, i): Half => {
    const t = turn + Math.PI / 2 + ((2 * i + 1) * Math.PI) / n;
    const [x, y] = [Math.cos(t), Math.sin(t)];
    return half([x, y, -k * c], Math.max(p[0] * x + p[1] * y, q[0] * x + q[1] * y) + (foot / 2) * c - k * c * (top - deep));
  });
  return [...(l > 1 ? [wall(turn + Math.PI / 2), wall(turn - Math.PI / 2)] : []), ...cone, up, ...(foot ? [low] : [])];
}
type Poly = V[];
/** 볼록한 조각을 평면으로 자른다. in: n·x ≤ d 쪽 */
function clip(l: Poly, [n, d]: Half, keep: 1 | -1): Poly {
  const at = l.map((p) => keep * (dot(n, p) - d));
  const out: Poly = [];
  l.forEach((p, k) => {
    const [q, a, b] = [l[(k + 1) % l.length]!, at[k]!, at[(k + 1) % l.length]!];
    if (a <= EPS) out.push(p);
    if ((a > EPS && b < -EPS) || (a < -EPS && b > EPS)) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }
  });
  return out.length > 2 ? out : [];
}
const areaOf = (l: Poly, n: V): number => l.reduce((s, p, k) => s + dot(n, cross(p, l[(k + 1) % l.length]!)), 0) / 2;
/** solid에서 cuts를 파낸 것. props: 두 끝(mm)으로 모서리의 꼴을, mat: 면의 바깥 방향과 가운데로 재질을 */
export function hewn(solid: readonly Half[], cuts: readonly (readonly Half[])[], { props = () => ({}), mat = () => undefined, digits, arcs = 0 }: { props?: (a: V, b: V) => EdgeProps; mat?: (n: V, c: V) => number | undefined; digits?: number; arcs?: number } = {}): Ents {
  /** 한 평면(바깥 방향)의 조각들 */
  const planes: { n: V; d: number; l: Poly[] }[] = [];
  const put = (n: V, d: number, l: Poly): void => {
    if (l.length < 3 || areaOf(l, n) < 1e-4) return;
    let x = planes.find((o) => dot(o.n, n) > 1 - 1e-9 && Math.abs(o.d - d) < 1e-5);
    if (!x) planes.push((x = { n, d, l: [] }));
    x.l.push(l);
  };
  const sheet = ([n, d]: Half): Poly => {
    const u = unit(Math.abs(n[2]) < 0.9 ? cross([0, 0, 1], n) : cross([1, 0, 0], n)), v = cross(n, u);
    const at = (a: number, b: number): V => [0, 1, 2].map((k) => n[k]! * d + (u[k]! * a + v[k]! * b) * 1e4) as V;
    return [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)];
  };
  /** 조각에서 볼록한 것의 속을 뺀다. 면이 겹친 데는 파낸 것의 것으로 본다(own: 그 평면이 그 볼록한 것의 겉면이고 같은 쪽을 보면 남긴다). twin(586차): 같은 쪽을 보는 두 겉면이 한 평면이면(깊이가 같은 두 바닥) 겹친 데를 여기서 뺀다 */
  const minus = (list: Poly[], c: readonly Half[], n: V, d: number, same: boolean, twin = false): Poly[] => {
    const flat = c.find(([m, e]) => Math.abs(Math.abs(dot(m, n)) - 1) < 1e-9 && Math.abs(e - d * Math.sign(dot(m, n))) < 1e-5);
    if (flat && (dot(flat[0], n) < 0 ? !twin : same)) return list;
    return list.flatMap((l) => {
      const out: Poly[] = [];
      let rest = l;
      for (const h of c) {
        if (h === flat) continue;
        const far = clip(rest, h, -1);
        if (far.length && areaOf(far, n) > 1e-6) out.push(far);
        rest = clip(rest, h, 1);
        if (!rest.length || areaOf(rest, n) <= 1e-6) return out.length ? out : [l];
      }
      return out;
    });
  };
  for (const h of solid) {
    let l = [solid.reduce((p, o) => (o === h || !p.length ? p : clip(p, o, 1)), sheet(h))].filter((p) => p.length);
    for (const c of cuts) l = minus(l, c, h[0], h[1], false);
    for (const p of l) put(h[0], h[1], p);
  }
  cuts.forEach((c, i) => {
    for (const h of c) {
      let p = c.reduce((q, o) => (o === h || !q.length ? q : clip(q, o, 1)), sheet(h));
      p = solid.reduce((q, o) => (q.length ? clip(q, o, 1) : q), p);
      if (!p.length || solid.some(([m, e]) => Math.abs(dot(m, h[0]) - 1) < 1e-9 && Math.abs(e - h[1]) < 1e-5)) continue;
      const n: V = [-h[0][0], -h[0][1], -h[0][2]];
      let l = [[...p].reverse()];
      cuts.forEach((o, j) => { if (j !== i) l = minus(l, o, n, -h[1], j > i, j < i); });
      for (const q of l) put(n, -h[1], q);
    }
  });
  // 점의 번호
  const pts: V[] = [];
  const id = (p: V): number => {
    const i = pts.findIndex((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 2e-4);
    return i < 0 ? pts.push(p) - 1 : i;
  };
  const raw = planes.map(({ l }) => l.map((p) => p.map(id).filter((v, k, o) => v !== o[(k + 1) % o.length])));
  /** a–b 사이에 놓인 점들을 차례로 */
  const between = (a: number, b: number, some: Iterable<number>): number[] => {
    const [p, q] = [pts[a]!, pts[b]!];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
    const e = unit([q[0] - p[0], q[1] - p[1], q[2] - p[2]]);
    return [...some].flatMap((v): [number, number][] => {
      const w: V = [pts[v]![0] - p[0], pts[v]![1] - p[1], pts[v]![2] - p[2]];
      const t = dot(w, e);
      return v !== a && v !== b && t > 1e-4 && t < l - 1e-4 && Math.hypot(...cross(w, e)) < 3e-4 ? [[v, t]] : [];
    }).sort((x, y) => x[1] - y[1]).map(([v]) => v);
  };
  const loops = raw.map((l) => {
    const near = new Set(l.flat());
    const net = new Map<string, [number, number]>();
    for (const p of l) p.forEach((a, k) => {
      const b = p[(k + 1) % p.length]!;
      const line = [a, ...between(a, b, near), b];
      for (let j = 1; j < line.length; j++) {
        const [x, y] = [line[j - 1]!, line[j]!];
        if (!net.delete(`${y},${x}`)) net.set(`${x},${y}`, [x, y]);
      }
    });
    const out: number[][] = [];
    const go = [...net.values()];
    while (go.length) {
      const loop = [go.shift()!];
      while (loop.at(-1)![1] !== loop[0]![0]) {
        const at = loop.at(-1)![1];
        // 두 고리가 한 점에서 만나면 가장 오른쪽으로 꺾는다: 고리가 나뉘게
        const next = go.map((e, i) => ({ e, i })).filter(({ e }) => e[0] === at);
        if (!next.length) throw new Error('고리가 닫히지 않음');
        const n = planes[raw.indexOf(l)]!.n;
        const from: V = [0, 1, 2].map((k) => pts[at]![k]! - pts[loop.at(-1)![0]]![k]!) as V;
        const bend = (b: number): number => { const to: V = [0, 1, 2].map((k) => pts[b]![k]! - pts[at]![k]!) as V; return Math.atan2(dot(n, cross(from, to)), dot(from, to)); };
        const best = next.reduce((m, x) => (bend(x.e[1]) > bend(m.e[1]) ? x : m));
        loop.push(go.splice(best.i, 1)[0]!);
      }
      out.push(loop.map(([a]) => a));
    }
    return out;
  });
  // 어느 면에서든 꺾이는 점만 남기고, 남은 점이 놓인 변은 그 점에서 나눈다
  const bent = new Set<number>();
  for (const l of loops) for (const p of l) p.forEach((v, k) => {
    const [a, b] = [pts[p[(k + p.length - 1) % p.length]!]!, pts[p[(k + 1) % p.length]!]!];
    const o = pts[v]!;
    if (Math.hypot(...cross(unit([o[0] - a[0], o[1] - a[1], o[2] - a[2]]), unit([b[0] - o[0], b[1] - o[1], b[2] - o[2]]))) > 1e-4) bent.add(v);
  });
  const faces: FaceSpec[] = [];
  loops.forEach((l, i) => {
    const { n } = planes[i]!;
    const clean = l.map((p) => p.filter((v) => bent.has(v))).filter((p) => p.length > 2).map((p) => p.flatMap((a, k) => [a, ...between(a, p[(k + 1) % p.length]!, bent)]));
    const area = (p: number[]): number => areaOf(p.map((v) => pts[v]!), n);
    const u = unit(Math.abs(n[2]) < 0.9 ? cross([0, 0, 1], n) : cross([1, 0, 0], n)), w = cross(n, u);
    const flat = (v: number): P2 => [dot(pts[v]!, u), dot(pts[v]!, w)];
    const within = ([x, y]: P2, p: number[]): boolean => p.reduce((s, a, k) => { const [[ax, ay], [bx, by]] = [flat(a), flat(p[(k + 1) % p.length]!)]; return ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay) ? !s : s; }, false);
    const [outer, holes] = [clean.filter((p) => area(p) > 0), clean.filter((p) => area(p) < 0)];
    for (const o of outer) {
      const c = o.reduce((s, v): V => [s[0] + pts[v]![0] / o.length, s[1] + pts[v]![1] / o.length, s[2] + pts[v]![2] / o.length], [0, 0, 0] as V);
      const m = mat(n, c);
      faces.push({ loops: [o, ...holes.filter((h) => { const [a, b] = [flat(h[0]!), flat(h[1]!)]; return within([(a[0] + b[0]) / 2 + 1e-5, (a[1] + b[1]) / 2 + 1e-5], o); })], ...(m === undefined ? {} : { mat: m }) });
    }
  });
  const sum = new Map<string, number>();
  for (const { loops: l } of faces) for (const p of l) p.forEach((a, k) => { const b = p[(k + 1) % p.length]!; sum.set(`${a},${b}`, (sum.get(`${a},${b}`) ?? 0) + 1); });
  for (const [k, v] of sum) if (v !== 1 || sum.get(k.split(',').reverse().join()) !== 1) throw new Error(`닫히지 않음 ${k} ${JSON.stringify(k.split(',').map((x) => pts[+x]!.map((c) => +c.toFixed(3))))}`);
  // 쓰인 점만 차례로 번호를 다시 매긴다
  const used = [...new Set(faces.flatMap((f) => f.loops.flat()))].sort((a, b) => a - b);
  const no = new Map(used.map((v, i) => [v, i]));
  for (const f of faces) f.loops = f.loops.map((l) => l.map((v) => no.get(v)!));
  const at = used.map((v) => pts[v]!);
  const inch = (v: number): number => (digits === undefined ? v / 25.4 : +(v / 25.4).toFixed(digits));
  return { pts: at.map((p) => p.map(inch) as V), faces, edge: (a, b) => props(at[a]!, at[b]!), ...(arcs ? { arcs: Array.from({ length: arcs }, () => ({ center: [0, 0, 0] as V, normal: [0, 0, 1] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 })) } : {}) };
}
/** 585차: 상자의 윗면에 각진 귀로 이어진 V홈의 둘레(pts는 줄이 꺾이는 점, 반시계). 바깥 입구·바닥·안쪽 입구의 모퉁이를 손으로 옮긴다 */
export function veeRing(pts: readonly P2[], wide: number, deep: number, [L, W, H]: V): Ents {
  const n = pts.length;
  const at = (by: number): P2[] => pts.map((p, i) => {
    const out = (a: P2, b: P2): P2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
    const [m, k] = [out(pts[(i + n - 1) % n]!, p), out(p, pts[(i + 1) % n]!)];
    const f = by / (1 + m[0] * k[0] + m[1] * k[1]);
    return [p[0] + (m[0] + k[0]) * f, p[1] + (m[1] + k[1]) * f];
  });
  const up = (l: readonly P2[], z: number): V[] => l.map(([x, y]) => [x / 25.4, y / 25.4, z / 25.4]);
  const board: P2[] = [[0, 0], [L, 0], [L, W], [0, W]];
  const [O, B, I] = [8, 8 + n, 8 + 2 * n];
  const ids = (o: number): number[] => pts.map((_, i) => o + i);
  return {
    pts: [...up(board, 0), ...up(board, H), ...up(at(wide / 2), H), ...up(pts, H - deep), ...up(at(-wide / 2), H)],
    faces: [
      { loops: [[3, 2, 1, 0]] }, { loops: [[4, 5, 6, 7], ids(O).reverse()] }, { loops: [ids(I)] },
      ...[0, 1, 2, 3].map((i) => ({ loops: [[i, (i + 1) % 4, 4 + ((i + 1) % 4), 4 + i]] })),
      ...pts.flatMap((_, i) => { const j = (i + 1) % n; return [{ loops: [[O + i, O + j, B + j, B + i]] }, { loops: [[B + i, B + j, I + j, I + i]] }]; }),
    ],
  };
}
