/** 564차: 옆면 구멍과 윗면의 네모 구멍이 있는 판을 mm로 짓는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다) */
import type { EdgeProps, Ents, FaceSpec, V } from './twowriters';

export type P2 = [number, number];
/** 옆면 구멍: 윤곽(반시계)의 몇째 변, 그 변의 시작에서 얼마, 아랫면에서 얼마 */
export interface Hole {
  edge: number;
  at: number;
  z: number;
  r: number;
  depth: number;
  n?: number;
  /** 원의 첫 점이 놓인 각(도) */
  phase?: number;
  /** 곡선 번호 없이 다각형으로만 */
  plain?: boolean;
  end?: 'flat' | 'cone' | 'step' | 'through';
  /** 안쪽 끝을 두께 방향으로 이만큼 옮긴다(기울어진 구멍) */
  lean?: number;
  /** 옆면과 바닥을 구멍의 가운데를 지나는 두께 방향 선으로 나눈다 */
  split?: boolean;
  mat?: number;
}
export interface Opt {
  digits?: number;
  /** 옆면(edge)에서 바로 이어지는 윗면의 네모 구멍: 안쪽 벽이 옆면 구멍의 끝이다(end: 'through') */
  pocket?: { box: [number, number, number, number]; depth: number };
  mat?: [number, number, number];
}
export function board(outer: P2[], h: number, holes: Hole[], o: Opt = {}): Ents {
  const inch = (v: number): number => (o.digits === undefined ? v / 25.4 : +(v / 25.4).toFixed(o.digits));
  const pts: V[] = [];
  const ids = new Map<string, number>();
  const at = (x: number, y: number, z: number): number => {
    const p = [x, y, z].map(inch) as V;
    const k = p.map((v) => v.toFixed(6)).join();
    let i = ids.get(k);
    if (i === undefined) ids.set(k, (i = pts.push(p) - 1));
    return i;
  };
  const faces: FaceSpec[] = [];
  const props = new Map<string, EdgeProps>();
  const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  let arcs = 0;
  const [mt, mb, ms] = o.mat ?? [];
  const paint = (m: number | undefined): Partial<FaceSpec> => (m === undefined ? {} : { mat: m });
  const flip = (l: number[]): number[] => [...l].reverse();
  /** 맞은편 옆면이나 윗면 구멍의 벽에 뚫린 고리(그 면이 바깥으로 보는 쪽에서 시계 방향) */
  const exits: { x: number; loop: number[] }[] = [];
  // 뚫린 구멍의 고리를 맞은편 옆면이 쓰므로 그런 변부터
  const order = outer.map((_, e) => e).sort((a, b) => Number(holes.some((x) => x.edge === b && x.end === 'through')) - Number(holes.some((x) => x.edge === a && x.end === 'through')));
  order.forEach((e) => {
    const p = outer[e]!;
    const q = outer[(e + 1) % outer.length]!;
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [tx, ty] = [(q[0] - p[0]) / len, (q[1] - p[1]) / len];
    const mine = holes.filter((x) => x.edge === e);
    const inner: number[][] = [];
    for (const x of mine) {
      const n = x.n ?? 24;
      const ring = (deep: number, r: number, dz = 0): number[] =>
        Array.from({ length: n }, (_, k) => {
          const t = ((x.phase ?? 0) * Math.PI) / 180 + (2 * Math.PI * k) / n;
          const s = x.at + r * Math.cos(t);
          return at(p[0] + tx * s - ty * deep, p[1] + ty * s + tx * deep, x.z + dz + r * Math.sin(t));
        });
      const wall = (a: number[], b: number[]): void => {
        for (const l of [a, b]) {
          if (x.plain) continue;
          const id = arcs++;
          l.forEach((v, k) => props.set(key(v, l[(k + 1) % n]!), { arc: id }));
        }
        a.forEach((v, k) => {
          faces.push({ loops: [[v, a[(k + 1) % n]!, b[(k + 1) % n]!, b[k]!]], ...paint(x.mat) });
          props.set(key(v, b[k]!), { soft: true, smooth: true });
        });
      };
      const [mouth, end] = [ring(0, x.r), ring(x.depth, x.r, x.lean)];
      inner.push(flip(mouth));
      wall(mouth, end);
      if (x.end === 'cone') {
        const s = x.at;
        const tip = at(p[0] + tx * s - ty * (x.depth + 2), p[1] + ty * s + tx * (x.depth + 2), x.z);
        end.forEach((v, k) => faces.push({ loops: [[v, end[(k + 1) % n]!, tip]] }));
      } else if (x.end === 'step') {
        const [a, b] = [ring(x.depth, x.r / 2), ring(x.depth + 5, x.r / 2)];
        faces.push({ loops: [end, flip(a)] }, { loops: [b] });
        wall(a, b);
      } else if (x.end === 'through') exits.push({ x: p[0] - ty * x.depth, loop: end });
      else if (x.split) faces.push({ loops: [end.slice(n / 4, (3 * n) / 4 + 1)] }, { loops: [[...end.slice((3 * n) / 4), ...end.slice(0, n / 4 + 1)]] });
      else faces.push({ loops: [end], ...paint(x.mat) });
    }
    const w = [at(...p, 0), at(...q, 0), at(...q, h), at(...p, h)];
    if (mine[0]?.split) {
      // 가운데 선으로 나눈 옆면 둘: 저마다 반원을 파낸 고리
      const m = inner[0]!;
      const n = m.length;
      const ccw = flip(m);
      const [top, low] = [ccw[n / 4]!, ccw[(3 * n) / 4]!];
      const s = mine[0]!.at;
      const [a, b] = [at(p[0] + tx * s, p[1] + ty * s, 0), at(p[0] + tx * s, p[1] + ty * s, h)];
      const left = ccw.slice(n / 4, (3 * n) / 4 + 1), right = [...ccw.slice((3 * n) / 4), ...ccw.slice(0, n / 4 + 1)];
      if (left[0] !== top || left.at(-1) !== low || right[0] !== low || right.at(-1) !== top) throw new Error('반원의 끝이 맞지 않음');
      faces.push({ loops: [[w[0]!, a, ...flip(left), b, w[3]!]] }, { loops: [[a, w[1]!, w[2]!, b, ...flip(right)]] });
      return;
    }
    if (tx === 0) for (const x of exits.filter((x) => Math.abs(x.x - p[0]) < 1e-6)) inner.push(x.loop);
    faces.push({ loops: [w, ...inner], ...paint(ms) });
  });
  const top = outer.map((p) => at(...p, h)), low = outer.map((p) => at(...p, 0));
  const splitAt = holes.find((x) => x.split);
  if (splitAt) {
    // 나눈 선의 두 끝이 윗면과 아랫면의 변에도 놓인다
    const e = splitAt.edge;
    const [p, q] = [outer[e]!, outer[(e + 1) % outer.length]!];
    const k = splitAt.at / Math.hypot(q[0] - p[0], q[1] - p[1]);
    top.splice(e + 1, 0, at(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, h));
    low.splice(e + 1, 0, at(p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, 0));
  }
  const { pocket } = o;
  if (pocket) {
    const [x0, y0, x1, y1] = pocket.box;
    const z = h - pocket.depth;
    const loop = (l: number): number[] => ([[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as P2[]).map((p) => at(...p, l));
    const [a, b] = [loop(h), loop(z)];
    faces.push({ loops: [top, flip(a)], ...paint(mt) }, { loops: [b], ...paint(mt) });
    a.forEach((v, k) => {
      const holes = k === 3 ? exits.filter((x) => Math.abs(x.x - x0) < 1e-6).map((x) => x.loop) : [];
      faces.push({ loops: [[v, a[(k + 1) % 4]!, b[(k + 1) % 4]!, b[k]!], ...holes] });
    });
  } else faces.push({ loops: [top], ...paint(mt) });
  faces.push({ loops: [flip(low)], ...paint(mb) });
  return { pts, faces, edge: (a, b) => props.get(key(a, b)) ?? {}, ...(arcs ? { arcs: Array.from({ length: arcs }, () => ({ center: [0, 0, 0] as V, normal: [0, 0, 1] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 })) } : {}) };
}
export const rect = (w: number, d: number): P2[] => [[0, 0], [w, 0], [w, d], [0, d]];
export const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export const MIRROR = [-1, 0, 0, 0, 1, 0, 0, 0, 1];
export const spin = (deg: number): number[] => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return [c, s, 0, -s, c, 0, 0, 0, 1];
};
export const T = (m: number[], x = 0, y = 0, z = 0): number[] => [...m, x / 25.4, y / 25.4, z / 25.4, 1];
/** 여러 형상을 한 묶음으로(점과 모서리의 번호를 잇는다). shift: 저마다 옮길 거리(mm) */
export function join(...list: [Ents, V][]): Ents {
  const pts: V[] = [], faces: FaceSpec[] = [], arcs: NonNullable<Ents['arcs']> = [];
  const own: { from: number; arc: number; e: Ents }[] = [];
  for (const [e, by] of list) {
    own.push({ from: pts.length, arc: arcs.length, e });
    const n = pts.length;
    for (const p of e.pts!) pts.push([p[0] + by[0] / 25.4, p[1] + by[1] / 25.4, p[2] + by[2] / 25.4]);
    for (const f of e.faces!) faces.push({ ...f, loops: f.loops.map((l) => l.map((v) => v + n)) });
    for (const a of e.arcs ?? []) arcs.push(a);
  }
  return {
    pts,
    faces,
    edge: (a, b) => {
      const o = own.findLast((x) => x.from <= Math.min(a, b))!;
      const p = o.e.edge!(a - o.from, b - o.from);
      return p.arc === undefined ? p : { ...p, arc: p.arc + o.arc };
    },
    ...(arcs.length ? { arcs } : {}),
  };
}
