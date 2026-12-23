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
/** 566차: 네모 판 [0, w] × [0, d] × [0, h](mm)에서 상자들을 파낸 입체. 좌표를 칸으로 나눠 채운 칸과 빈 칸 사이의 면을 평면마다 잇는다(앱의 셈을 쓰지 않는다). lines: 칸마다 면을 나눠 둔다(면 위에 선을 그은 것과 같다) */
export type Bite = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
export function carved(size: V, bites: Bite[], o: { digits?: number; lines?: boolean; mat?: number; inside?: number; turn?: (p: V) => V } = {}): Ents {
  const ticks = [0, 1, 2].map((k) => [...new Set([0, size[k]!, ...bites.flatMap((b) => [b[k]!, b[k + 3]!])])].filter((v) => v >= 0 && v <= size[k]!).sort((a, b) => a - b));
  const n = ticks.map((t) => t.length - 1);
  const full = (c: number[]): boolean => {
    if (c.some((v, k) => v < 0 || v >= n[k]!)) return false;
    const mid = c.map((v, k) => (ticks[k]![v]! + ticks[k]![v + 1]!) / 2);
    return !bites.some((b) => mid.every((v, k) => v > b[k]! && v < b[k + 3]!));
  };
  const key = (p: number[]): string => p.join();
  /** 평면(축·자리·보는 쪽)마다 칸 네모들(바깥에서 보아 반시계) */
  const planes = new Map<string, number[][][]>();
  for (let x = 0; x < n[0]!; x++)
    for (let y = 0; y < n[1]!; y++)
      for (let z = 0; z < n[2]!; z++) {
        const c = [x, y, z];
        if (!full(c)) continue;
        for (let a = 0; a < 3; a++)
          for (const up of [0, 1]) {
            if (full(c.map((v, k) => (k === a ? v + (up ? 1 : -1) : v)))) continue;
            const [u, v] = [(a + 1) % 3, (a + 2) % 3];
            const quad = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([i, j]) => c.map((w, k) => (k === a ? w + up : k === u ? w + i! : k === v ? w + j! : w)));
            const id = `${a},${c[a]! + up},${up}`;
            planes.set(id, [...(planes.get(id) ?? []), up ? quad : quad.reverse()]);
          }
      }
  // 평면마다 맞은편이 없는 변만 이어 고리로 — 한 점에서 갈리면 왼쪽으로 붙어 돈다
  const faces: { loops: number[][][]; walls: boolean }[] = [];
  for (const [id, quads] of planes) {
    const [a, , up] = id.split(',').map(Number) as [number, number, number];
    const walls = quads.some((q) => bites.some((b) => q.every((p) => p.every((v, k) => ticks[k]![v]! >= b[k]! && ticks[k]![v]! <= b[k + 3]!))));
    if (o.lines) {
      for (const q of quads) faces.push({ loops: [q], walls });
      continue;
    }
    const next = new Map<string, number[][]>();
    const has = new Set(quads.flatMap((q) => q.map((p, k) => `${key(p)}>${key(q[(k + 1) % 4]!)}`)));
    for (const q of quads) q.forEach((p, k) => { const t = q[(k + 1) % 4]!; if (!has.has(`${key(t)}>${key(p)}`)) next.set(key(p), [...(next.get(key(p)) ?? []), t]); });
    const [u, v] = up ? [(a + 1) % 3, (a + 2) % 3] : [(a + 2) % 3, (a + 1) % 3];
    const loops: number[][][] = [];
    while (next.size) {
      const from = [...next.keys()][0]!.split(',').map(Number);
      const loop = [from];
      for (let p = from, back: number[] | null = null; ; ) {
        const l = next.get(key(p))!;
        const way = (q: number[]): number => (back ? (back[u]! * (q[v]! - p[v]!) - back[v]! * (q[u]! - p[u]!)) : 0);
        const q = [...l].sort((x, y) => way(y) - way(x))[0]!;
        l.splice(l.indexOf(q), 1);
        if (!l.length) next.delete(key(p));
        if (key(q) === key(from)) break;
        back = [0, 1, 2].map((k) => q[k]! - p[k]!);
        loop.push(q);
        p = q;
      }
      loops.push(loop);
    }
    const area = (l: number[][]): number => l.reduce((s, p, k) => { const q = l[(k + 1) % l.length]!; return s + ticks[u]![p[u]!]! * ticks[v]![q[v]!]! - ticks[u]![q[u]!]! * ticks[v]![p[v]!]!; }, 0);
    const outer = loops.filter((l) => area(l) > 0);
    const holds = (l: number[][], p: number[]): boolean => {
      let on = false;
      const [x, y] = [ticks[u]![p[u]!]! + 1e-4, ticks[v]![p[v]!]! + 1e-4];
      l.forEach((s, k) => { const t = l[(k + 1) % l.length]!; const [a0, b0, a1, b1] = [ticks[u]![s[u]!]!, ticks[v]![s[v]!]!, ticks[u]![t[u]!]!, ticks[v]![t[v]!]!]; if (b0 > y !== b1 > y && x < a0 + ((a1 - a0) * (y - b0)) / (b1 - b0)) on = !on; });
      return on;
    };
    for (const l of outer) faces.push({ loops: [l, ...loops.filter((h) => area(h) < 0 && holds(l, h[0]!) && !outer.some((m) => m !== l && area(m) < area(l) && holds(m, h[0]!)))], walls });
  }
  // 곧은 변 가운데에 남은 점: 어느 면에서도 꺾이지 않으면 뺀다
  const bent = new Set<string>();
  for (const f of faces) for (const l of f.loops) l.forEach((p, k) => { const [a, b] = [l[(k + l.length - 1) % l.length]!, l[(k + 1) % l.length]!]; if ([0, 1, 2].filter((i) => a[i] !== b[i]).length > 1) bent.add(key(p)); });
  const pts: V[] = [];
  const ids = new Map<string, number>();
  const no = (p: number[]): number => {
    let i = ids.get(key(p));
    if (i === undefined) {
      const q = (o.turn ?? ((x: V): V => x))(p.map((v, k) => ticks[k]![v]!) as V).map((v) => (o.digits === undefined ? v / 25.4 : +(v / 25.4).toFixed(o.digits))) as V;
      ids.set(key(p), (i = pts.push(q) - 1));
    }
    return i;
  };
  const paint = (walls: boolean): Partial<FaceSpec> => { const m = walls ? (o.inside ?? o.mat) : o.mat; return m === undefined ? {} : { mat: m }; };
  const specs = faces.map((f): FaceSpec => ({ loops: f.loops.map((l) => l.filter((p) => o.lines || bent.has(key(p))).map(no)), ...paint(f.walls) }));
  return { pts, faces: specs, edge: () => ({}) };
}

/** 567차: 둘레가 네모인 판의 아래쪽 변(y = 0)에 끝이 둥근 홈을 판다. at: 가운데, len: 둥근 끝에서 끝까지, tall: 폭, n: 반원 하나의 토막 */
export function domino(size: V, at: number, z: number, len: number, tall: number, depth: number, o: { n?: number; through?: boolean; arcs?: boolean; lean?: number; dz?: number; end?: number; on?: Ents } = {}): Ents {
  const { n = 12 } = o;
  const e = o.on ?? board(rect(size[0], size[1]), size[2], []);
  const r = tall / 2;
  const half = len / 2 - r;
  const ring = (y: number): number[] => Array.from({ length: 2 * n + 2 }, (_, k) => {
    const right = k <= n;
    const t = (-Math.PI / 2) + (Math.PI * (right ? k : k - 1)) / n;
    const b = o.end !== undefined && !right ? o.end : r;
    return e.pts!.push([(at + (right ? half : -half) + b * Math.cos(t)) / 25.4, y / 25.4, (z + (y ? o.lean ?? 0 : 0) + (right ? (o.dz ?? 0) : 0) + r * Math.sin(t)) / 25.4]) - 1;
  });
  const [a, b] = [ring(0), ring(depth)];
  const wall = (y: number): NonNullable<Ents['faces']>[0] => e.faces!.find((f) => f.loops[0]!.every((v) => Math.abs(e.pts![v]![1] * 25.4 - y) < 1e-6))!;
  wall(0).loops.push([...a].reverse());
  a.forEach((v, k) => e.faces!.push({ loops: [[v, a[(k + 1) % a.length]!, b[(k + 1) % a.length]!, b[k]!]] }));
  if (o.through) wall(size[1]).loops.push(b);
  else e.faces!.push({ loops: [b] });
  if (!o.arcs) return e;
  // 두 반원에 곡선 번호를 붙인다
  const id = new Map<string, number>();
  [a, b].forEach((l, j) => l.forEach((v, k) => k % (n + 1) !== n && id.set([v, l[(k + 1) % l.length]!].sort((x, y) => x - y).join(), 2 * j + (k > n ? 1 : 0))));
  return { ...e, edge: (x, y) => { const arc = id.get([x, y].sort((p, q) => p - q).join()); return arc === undefined ? {} : { arc }; }, arcs: Array.from({ length: 4 }, () => ({ center: [0, 0, 0] as V, normal: [0, 1, 0] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 })) };
}

/**
 * 569차: 네모 판의 아래쪽 변(y = 0)에 왼쪽 끝에서 들어와 멈춘 홈을 판다. len: 왼쪽 끝에서 홈의 끝까지, z·tall: 두께 방향의 자리와 폭, n: 반원의 토막 수.
 * end: 반원 대신 홈의 끝을 이루는 점들(끝에서 물러난 거리, 홈의 아래에서 잰 높이 — 아래 벽에서 위 벽으로), lean: 바닥 쪽 끝을 더 물린다, blind: 왼쪽 끝을 이만큼 막는다
 */
export function halfslot([w, d, h]: V, len: number, z: number, tall: number, depth: number, o: { n?: number; arcs?: boolean; end?: P2[]; lean?: number; digits?: number; blind?: number } = {}): Ents {
  const { n = 12, blind = 0 } = o;
  const r = tall / 2;
  const pts: V[] = [];
  const at = (x: number, y: number, v: number): number => pts.push([x, y, v].map((c) => (o.digits === undefined ? c / 25.4 : +(c / 25.4).toFixed(o.digits))) as V) - 1;
  const tip = o.end ?? Array.from({ length: n + 1 }, (_, k): P2 => [r - r * Math.sin((Math.PI * k) / n), r - r * Math.cos((Math.PI * k) / n)]);
  /** 홈의 윤곽: 왼쪽 아래 → 둥근 끝 → 왼쪽 위 */
  const ring = (y: number, lean: number): number[] => [at(blind, y, z), ...tip.map(([x, v]) => at(len - x - lean, y, z + v)), at(blind, y, z + tall)];
  const [a, b] = [ring(0, 0), ring(depth, o.lean ?? 0)];
  const m = a.length;
  const box = [0, h].map((v) => ([[0, 0], [w, 0], [w, d], [0, d]] as P2[]).map(([x, y]) => at(x, y, v)));
  const [lo, hi] = box as [number[], number[]];
  const faces: number[][][] = [
    [[...lo].reverse()], [hi], [[lo[1]!, lo[2]!, hi[2]!, hi[1]!]], [[lo[2]!, lo[3]!, hi[3]!, hi[2]!]],
    blind ? [[lo[0]!, lo[1]!, hi[1]!, hi[0]!], [...a].reverse()] : [[lo[0]!, lo[1]!, hi[1]!, hi[0]!, ...[...a].reverse()]],
    blind ? [[lo[0]!, hi[0]!, hi[3]!, lo[3]!]] : [[lo[0]!, a[0]!, b[0]!, b[m - 1]!, a[m - 1]!, hi[0]!, hi[3]!, lo[3]!]],
    [b],
    ...a.slice(blind ? 0 : 1).map((_, k) => { const [i, j] = blind ? [k, (k + 1) % m] : [k, k + 1]; return [[a[i]!, a[j]!, b[j]!, b[i]!]]; }),
  ];
  const e: Ents = { pts, faces: faces.map((loops): FaceSpec => ({ loops })), edge: () => ({}) };
  if (!o.arcs) return e;
  const id = new Map<string, number>();
  [a, b].forEach((l, j) => l.slice(1, -2).forEach((v, k) => id.set([v, l[k + 2]!].sort((x, y) => x - y).join(), j)));
  return { ...e, edge: (x, y) => { const arc = id.get([x, y].sort((p, q) => p - q).join()); return arc === undefined ? {} : { arc }; }, arcs: Array.from({ length: 2 }, () => ({ center: [0, 0, 0] as V, normal: [0, 1, 0] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 })) };
}

/** 567차: 앞쪽 변(y = 0)에서 뒤쪽으로 난 둥근 구멍(s = 0)이나 끝이 둥근 홈(두 반원의 가운데까지의 반 길이 s). 벽은 y0에서 y1까지, 원은 토막 n개의 다각형 */
export interface Tube {
  cx: number;
  cz: number;
  r: number;
  s: number;
  y0: number;
  y1: number;
  n?: number;
}
/** 구멍의 x에서의 아래와 위 높이(밖이면 같은 값) */
export function span(t: Tube, x: number): P2 {
  const n = t.n ?? 24;
  const d = Math.max(0, Math.abs(x - t.cx) - t.s);
  for (let k = 0; k < n / 4 && d < t.r; k++) {
    const [a, b] = [(2 * Math.PI * k) / n, (2 * Math.PI * (k + 1)) / n];
    const [xa, xb] = [t.r * Math.sin(a), t.r * Math.sin(b)];
    if (d > xb + 1e-12) continue;
    const w = (d - xa) / (xb - xa);
    const h = t.r * (Math.cos(a) * (1 - w) + Math.cos(b) * w);
    return [t.cz - h, t.cz + h];
  }
  return [t.cz, t.cz];
}
/**
 * 567차: 네모 판에서 상자와 구멍을 함께 파낸 닫힌 입체(리드의 견줌 시험에서 옮김 — 앱의 셈을 쓰지 않는다). 칸은 x 띠 × y 띠 × 높이 차례이고, 띠 안에서는 구멍의 벽이 평면이다.
 * 구멍이 판의 왼쪽이나 오른쪽 끝을 넘어가면 판 안의 몫만 판다(569차: 한쪽 끝만 둥근 홈). 채운 칸과 빈 칸 사이의 면 가운데 같은 평면으로 이어진 것을 한 면으로 모은다. lines: 그 자리(축 0·1과 좌표)의 선에서는 면을 나눠 둔다
 */
export function bored([w, d, h]: V, tubes: readonly Tube[], boxes: readonly Bite[], o: { lines?: readonly [0 | 1, number][]; digits?: number } = {}): Ents {
  const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const newell = (l: V[]): V => l.reduce((n: V, p, k) => { const c = cross(p, l[(k + 1) % l.length]!); return [n[0] + c[0], n[1] + c[1], n[2] + c[2]]; }, [0, 0, 0]);
  const uniq = (l: number[]): number[] => l.sort((a, b) => a - b).filter((v, k, m) => !k || v - m[k - 1]! > 1e-7);
  const floors = uniq([0, h, ...boxes.flatMap((b) => [b[2], b[5]])]);
  let xs = uniq([0, w, ...boxes.flatMap((b) => [b[0], b[3]]), ...tubes.flatMap((t) => Array.from({ length: (t.n ?? 24) / 4 + 1 }, (_, k) => [-1, 1].map((g) => t.cx + g * (t.s + t.r * Math.sin((2 * Math.PI * k) / (t.n ?? 24))))).flat())]);
  xs = xs.filter((x) => x >= 0 && x <= w);
  // 벽이 바닥의 높이를 지나는 데에서도 띠를 나눈다
  const extra: number[] = [];
  for (let i = 1; i < xs.length; i++)
    for (const t of tubes)
      for (const e of [0, 1])
        for (const f of [...floors, ...tubes.filter((x) => x !== t).map((x) => x.cz)]) {
          const [a, b] = [span(t, xs[i - 1]!)[e]! - f, span(t, xs[i]!)[e]! - f];
          if (a * b < 0 && Math.abs(a) > 1e-9 && Math.abs(b) > 1e-9) extra.push(xs[i - 1]! + ((xs[i]! - xs[i - 1]!) * a) / (a - b));
        }
  xs = uniq([...xs, ...extra]);
  const ys = uniq([0, d, ...boxes.flatMap((b) => [b[1], b[4]]), ...tubes.flatMap((t) => [t.y0, t.y1])]);
  const level = (x: number): number[] => [...floors, ...tubes.flatMap((t) => span(t, x))].sort((a, b) => a - b);
  const zs = xs.map(level);
  const [nx, ny, nz] = [xs.length - 1, ys.length - 1, zs[0]!.length - 1];
  const cell = Array.from({ length: nx }, (_, i) => {
    const x = (xs[i]! + xs[i + 1]!) / 2;
    const l = level(x);
    return Array.from({ length: ny }, (_, j) => {
      const y = (ys[j]! + ys[j + 1]!) / 2;
      const col: boolean[] = [];
      for (let k = 0; k < nz; k++) {
        const z = (l[k]! + l[k + 1]!) / 2;
        // 눌린 칸은 바로 아래 칸을 따른다
        if (l[k + 1]! - l[k]! < 1e-7) col.push(col[k - 1] ?? true);
        else col.push(!boxes.some((b) => x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]) && !tubes.some((t) => y > t.y0 && y < t.y1 && z > span(t, x)[0] && z < span(t, x)[1]));
      }
      return col;
    });
  });
  const full = (i: number, j: number, k: number): boolean => i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz && cell[i]![j]![k]!;
  const pts: V[] = [];
  const ids = new Map<string, number>();
  const id = (p: V): number => { const s = p.map((v) => (Math.round(v * 1e5) / 1e5 || 0).toFixed(5)).join(); let n = ids.get(s); if (n === undefined) ids.set(s, (n = pts.push(p) - 1)); return n; };
  const polys: { l: number[]; n: V }[] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    if (!full(i, j, k)) continue;
    const quad = (...c: [number, number, number][]): void => {
      const l = c.map(([a, b, e]) => id([xs[i + a]!, ys[j + b]!, zs[i + a]![k + e]!])).filter((v, q, m) => v !== m[(q + 1) % m.length]);
      const n = newell(l.map((v) => pts[v]!));
      if (new Set(l).size > 2 && Math.hypot(...n) > 1e-7) polys.push({ l, n: unit(n) });
    };
    if (!full(i, j, k + 1)) quad([0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]);
    if (!full(i, j, k - 1)) quad([0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]);
    if (!full(i + 1, j, k)) quad([1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]);
    if (!full(i - 1, j, k)) quad([0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]);
    if (!full(i, j + 1, k)) quad([0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]);
    if (!full(i, j - 1, k)) quad([0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]);
  }
  // 닫힌 입체인가: 반쪽 변마다 맞은편이 하나
  const half = new Map<string, number[]>();
  polys.forEach(({ l }, f) => l.forEach((v, k) => { const s = `${v}>${l[(k + 1) % l.length]!}`; half.set(s, [...(half.get(s) ?? []), f]); }));
  const across = (s: string): number[] => half.get(s.split('>').reverse().join('>')) ?? [];
  for (const [s, l] of half) if (l.length !== 1 || across(s).length !== 1) throw new Error('닫히지 않음');
  const drawn = (s: string): boolean => (o.lines ?? []).some(([k, v]) => s.split('>').every((p) => Math.abs(pts[Number(p)]![k]! - v) < 1e-6));
  const root = polys.map((_, k) => k);
  const find = (k: number): number => (root[k] === k ? k : (root[k] = find(root[k]!)));
  for (const [s, [f]] of half) { const g = across(s)[0]!; if (!drawn(s) && dot(polys[f!]!.n, polys[g]!.n) > 1 - 1e-9) root[find(f!)] = find(g); }
  const groups = new Map<number, number[]>();
  polys.forEach((_, k) => groups.set(find(k), [...(groups.get(find(k)) ?? []), k]));
  let loops = [...groups.values()].map((g) => {
    const n = polys[g[0]!]!.n;
    const own = new Set(g.flatMap((f) => polys[f]!.l.map((v, k, l) => `${v}>${l[(k + 1) % l.length]!}`)));
    const next = new Map<number, number[]>();
    for (const s of own) { const [a, b] = s.split('>').map(Number) as P2; if (!own.has(`${b}>${a}`)) next.set(a, [...(next.get(a) ?? []), b]); }
    const out: number[][] = [];
    while (next.size) {
      const from = [...next.keys()][0]!;
      const loop = [from];
      for (let p = from, back: V | null = null; ; ) {
        const l = next.get(p)!;
        const turn = (q: number): number => { if (!back) return 0; const e = sub(pts[q]!, pts[p]!); return Math.atan2(dot(cross(back, e), n), dot(back, e)); };
        const q = [...l].sort((x, y) => turn(y) - turn(x))[0]!;
        l.splice(l.indexOf(q), 1);
        if (!l.length) next.delete(p);
        if (q === from) break;
        back = sub(pts[q]!, pts[p]!);
        loop.push(q);
        p = q;
      }
      out.push(loop);
    }
    const outer = out.filter((l) => dot(newell(l.map((v) => pts[v]!)), n) > 0);
    if (outer.length !== 1) throw new Error(`바깥 고리 ${outer.length}`);
    return [outer[0]!, ...out.filter((l) => l !== outer[0])];
  });
  const bent = new Set<number>();
  for (const f of loops) for (const l of f) l.forEach((v, k) => { const [a, b] = [pts[l.at(k - 1)!]!, pts[l[(k + 1) % l.length]!]!]; if (Math.hypot(...cross(unit(sub(pts[v]!, a)), unit(sub(b, pts[v]!)))) > 1e-6) bent.add(v); });
  loops = loops.map((f) => f.map((l) => l.filter((v) => bent.has(v))));
  const used = new Map<number, number>();
  const no = (v: number): number => used.get(v) ?? (used.set(v, used.size), used.size - 1);
  const faces = loops.map((f): FaceSpec => ({ loops: f.map((l) => l.map(no)) }));
  return { pts: [...used.keys()].map((v) => pts[v]!.map((x) => (o.digits === undefined ? x / 25.4 : +(x / 25.4).toFixed(o.digits))) as V), faces, edge: () => ({}) };
}
/** 가장 가까운 두 점 사이(mm) */
export function closest(e: Ents): number {
  const p = e.pts!.map((v) => v.map((x) => 25.4 * x) as V).sort((a, b) => a[0] - b[0]);
  let least = Infinity;
  for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length && p[j]![0] - p[i]![0] < least; j++) least = Math.min(least, Math.hypot(p[j]![0] - p[i]![0], p[j]![1] - p[i]![1], p[j]![2] - p[i]![2]));
  return least;
}

/** 569차: 아래쪽 변에 네 갈래(네모 홈·한쪽 끝만 둥근 홈·두 끝이 둥근 홈·둥근 구멍)를 섞어 판 판과 손셈한 답 */
export interface Mixed {
  size: V;
  ents: Ents;
  /** 돌리고 뒤집은 놓임(거울이면 반대 넷)마다의 답. 어느 쪽을 앞면으로 볼지는 앱의 몫이라 그 가운데 하나와 같으면 된다. hurt: 넓은 면의 홈이 뚫고 지나 모양이 온전하지 않은 것 — 뚫리기 전의 값과, 넓은 면의 홈까지의 깊이인 값(홈이 끊어 놓았으면 그 너머는 있다고만 적는다) */
  want: (mirror: boolean) => { whole: string[]; hurt: string[][] }[];
  kinds: string[];
  hurt: number;
}
/** 적은 것(got)이 답과 같은가. 뚫린 것은 적지 않아도 되지만 적었으면 뚫리기 전이나 홈에서 끝난 값이어야 한다 */
export const mixedAgrees = (got: readonly string[], want: ReturnType<Mixed['want']>): boolean =>
  want.some(({ whole, hurt }) => {
    const rest = [...got];
    const take = (s: string): boolean => { const k = rest.indexOf(s); if (k >= 0) rest.splice(k, 1); return k >= 0; };
    return whole.every(take) && rest.length <= hurt.length && rest.every((s) => hurt.some((l) => l.includes(s)));
  });
interface Cut { kind: '네모' | '한끝' | '두끝' | '구멍'; box: Bite }
/** 적는 꼴: 갈래 · 변 · 끝에서 · 앞면에서 · 길이 × 폭 × 깊이 · 트인 끝(둥근 구멍은 가운데와 지름) */
export const cutText = (kind: string, side: number, at: number, z: number, dims: readonly number[], open = 0): string => {
  const f = (v: number): string => String(+v.toFixed(1) || 0);
  return `${kind} ${'왼오위아'[side]} ${f(at)} ${f(z)} ${dims.map(f).join('×')}${open || ''}`;
};
/** r: 0~1 난수. 겹치거나 가까운 것은 넣지 않는다 */
export function mixedBoard(r: () => number): Mixed {
  const int = (a: number, b: number): number => a + Math.floor(r() * (b - a + 1));
  const size: V = [int(200, 600), int(150, 420), [18, 25, 38, 60][int(0, 3)]!];
  const [w, d, h] = size;
  const cuts: Cut[] = [];
  const tubes: Tube[] = [];
  const boxes: Bite[] = [];
  const near = (a: Bite, b: Bite): boolean => [0, 1, 2].every((k) => a[k]! < b[k + 3]! + 1.5 && b[k]! < a[k + 3]! + 1.5);
  for (let k = int(3, 9); k > 0; k--) {
    const kind = (['한끝', '한끝', '한끝', '네모', '두끝', '구멍'] as const)[int(0, 5)]!;
    const rad = int(4, Math.min(16, h - 4)) / 2;
    const cz = int(2 * (rad + 1), 2 * (h - rad - 1)) / 2;
    const deep = int(4, 70);
    const n = 4 * int(6, 24);
    const right = r() < 0.5;
    const x = int(3, w - 60);
    let [x0, x1] = [x, x + 2 * rad];
    if (kind === '한끝') [x0, x1] = [0, 2 * rad + int(1, 80)];
    else if (kind === '두끝') x1 = x + 2 * rad + int(1, 40);
    else if (kind === '네모') [x0, x1] = r() < 0.5 ? [0, int(6, 90)] : [x, x + int(4, 50)];
    if (x0 === 0 && right) [x0, x1] = [w - x1, w];
    const box: Bite = [x0, 0, cz - rad, x1, deep, cz + rad];
    // 모퉁이의 네모 홈은 긴 쪽이 홈이 난 변이라 길이와 깊이가 같으면 답이 둘이다
    if (x1 > w - 2 && x1 < w || cuts.some((c) => near(c.box, box)) || (kind === '네모' && Math.abs(x1 - x0 - deep) < 1)) continue;
    cuts.push({ kind, box });
    if (kind === '네모') boxes.push(box);
    else {
      const [a, b] = kind === '한끝' ? (x0 === 0 ? [-20, x1 - rad] : [x0 + rad, w + 20]) : [x0 + rad, x1 - rad];
      tubes.push({ cx: (a + b) / 2, s: (b - a) / 2, cz, r: rad, y0: 0, y1: deep, n });
    }
  }
  const hurt: Cut[][] = [];
  // 넓은 면에서 판 홈이 옆면의 것을 뚫거나 그 위를 지난다
  if (cuts.length && r() < 0.4) {
    const by = cuts[int(0, cuts.length - 1)]!.box;
    const x = Math.max(3, Math.min(w - 45, by[0] + int(-8, 40))) + 0.25;
    const y = int(3, 40) + 0.25;
    const over: Bite = [x, y, h - int(2, h - 4), x + int(6, 40), y + int(10, 60), h];
    const hit = (b: Bite, by: number): boolean => [0, 1, 2].every((k) => over[k]! < b[k + 3]! + by && b[k]! < over[k + 3]! + by);
    if (cuts.every((c) => hit(c.box, 0) === hit(c.box, 1.5))) {
      boxes.push(over);
      for (let k = cuts.length - 1; k >= 0; k--) if (hit(cuts[k]!.box, 0)) {
        const [cut] = cuts.splice(k, 1) as [Cut];
        hurt.push([cut, { ...cut, box: [...cut.box.slice(0, 4), over[1], cut.box[5]] as Bite }]);
      }
    }
  }
  const digits = r() < 0.4 && tubes.every((t) => t.n! < 80 && t.r > 2.5) ? { digits: 4 } : {};
  const lines = r() < 0.4 ? Array.from({ length: int(1, 3) }, (): [0 | 1, number] => (r() < 0.6 ? [0, int(1, w - 1)] : [1, int(1, 60)])) : [];
  const ents = bored(size, tubes, boxes, { lines, ...digits });
  const place = (p: V, turn: number): V => [(turn & 1 ? w - p[0] : p[0]), (turn & 2 ? d - p[1] : p[1]), (turn & 4 ? h - p[2] : p[2])];
  const tell = ({ kind, box }: Cut, turn: number): string => {
    let [a, b] = [place([box[0], box[1], box[2]], turn), place([box[3], box[4], box[5]], turn)];
    [a, b] = [a.map((v, k) => Math.min(v, b[k]!)) as V, a.map((v, k) => Math.max(v, b[k]!)) as V];
    // 긴 쪽을 가로로: 폭이 더 길면 반시계로 90° 돌린다
    const [L, W] = w >= d ? [w, d] : [d, w];
    let from = turn & 2 ? 2 : 3;
    if (w < d) {
      [a, b] = [[d - b[1], a[0], a[2]], [d - a[1], b[0], b[2]]];
      from = from === 3 ? 1 : 0;
    }
    // 모퉁이의 네모 홈
    const ends = [a[0] < 1e-6, b[0] > L - 1e-6, b[1] > W - 1e-6, a[1] < 1e-6];
    if (kind === '네모') {
      const mine = [0, 1, 2, 3].filter((k) => ends[k]);
      const long = (k: number): number => (k < 2 ? b[1] - a[1] : b[0] - a[0]);
      from = mine.sort((x, y) => long(y) - long(x))[0]!;
    }
    const u = from < 2 ? 1 : 0;
    const [lo, hi] = from < 2 ? [ends[3], ends[2]] : [ends[0], ends[1]];
    const deep = b[1 - u]! - a[1 - u]!;
    if (kind === '구멍') return cutText(kind, from, (a[u]! + b[u]!) / 2, h - (a[2] + b[2]) / 2, [b[2] - a[2], deep]);
    return cutText(kind, from, lo ? 0 : a[u]!, h - b[2], [b[u]! - a[u]!, b[2] - a[2], deep], (lo ? 1 : 0) + (hi ? 2 : 0));
  };
  return { size, ents, kinds: cuts.map((c) => c.kind), hurt: hurt.length, want: (mirror) => [0, 1, 2, 3, 4, 5, 6, 7].filter((t) => ([1, 2, 4].filter((b) => t & b).length % 2 === 1) === mirror).map((t) => ({ whole: cuts.map((c) => tell(c, t)), hurt: hurt.map((l) => l.map((c) => tell(c, t))) })) };
}
