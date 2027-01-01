/**
 * 637차: 보이는 대로만 그린 짠 문에 홈과 장부를 넣는다(순수 셈, DOM 없음) — 세로 울거미와 가로 울거미의 안쪽 변에 알판이 들 홈을 파고, 사이에 든 울거미의 두 끝을 홈이나 장부 구멍에 들 만큼 늘이고, 알판이나 유리를 홈에 들 만큼 키운다. fronts.ts의 길로 장면을 짓고, 무엇을 얼마로 할지는 app/doorjob.ts가 정한다.
 * 전에는 보이는 길이로 그린 문이 그대로 부품표가 되어, 가로 울거미는 장부만큼 짧고 알판은 홈에 닿지 않았다.
 *
 * - 지나가는 울거미에는 온 길이로 홈을 판다. 장부가 홈보다 길면 그 자리에 장부 구멍을 더 판다: 바깥쪽 어깨(shy)를 남기고, 안쪽은 홈의 바닥까지다. 어깨의 자리에는 홈을 메우는 혀가 남는다
 * - 홈은 알판의 두께의 가운데에 선다. 홈의 앞뒤로 남는 살이 얇으면 짓지 않는다
 * - 울거미는 네모난 막대여야 한다: 이미 홈이나 턱이 있으면 짓지 않고 말한다(plain). 경첩의 컵과 손잡이 구멍은 그대로 옮겨 싣고, 새로 파는 데에 걸리면 짓지 않는다(hit)
 * - 일의 양: 울거미마다 파는 네모의 수(여섯까지)의 세제곱과 구멍의 수
 */
import type { FacesAsk, FaceReport } from '../app/protocol';
import { fillLoops } from './fill';
import { LIP } from './frames';
import { frameOf } from './outline';
import type { V3 } from './remesh';
import { type Body, type Box, boxOf, loopsOf, Sets, shiftAll } from './resize';

const EPS = 0.01;
type Axis = 0 | 1 | 2;
export type Make = NonNullable<FacesAsk['make']>[number];
const near = (a: number, b: number): boolean => Math.abs(a - b) <= EPS;

/** 네모에서 네모들을 파낸 입체의 면과 모서리. 좌표를 칸으로 나눠, 찬 칸과 빈 칸 사이의 면을 평면마다 잇는다 */
export function carve(box: Box, bites: readonly Box[]): { pts: V3[]; faces: { loops: number[][]; n: V3 }[]; edges: [number, number][] } {
  const ticks = ([0, 1, 2] as const).map((c) => [...new Set([box[0][c], box[1][c], ...bites.flatMap((b) => [b[0][c], b[1][c]])])].filter((v) => v > box[0][c] - EPS && v < box[1][c] + EPS).sort((a, b) => a - b).filter((v, k, l) => !k || v - l[k - 1]! > EPS));
  const size = ticks.map((l) => l.length - 1) as V3;
  const full = (i: number, j: number, k: number): boolean => {
    const at = [i, j, k];
    if (at.some((v, c) => v < 0 || v >= size[c]!)) return false;
    const mid = at.map((v, c) => (ticks[c]![v]! + ticks[c]![v + 1]!) / 2);
    return !bites.some((b) => mid.every((v, c) => v > b[0][c]! && v < b[1][c]!));
  };
  const pts: V3[] = [];
  const ids = new Map<string, number>();
  const id = (p: V3): number => { const key = p.join(); let i = ids.get(key); if (i === undefined) ids.set(key, (i = pts.push(p.map((v, c) => ticks[c]![v]!) as V3) - 1)); return i; };
  /** 평면마다의 변: 두 칸이 나눠 가진 변은 지운다 */
  const planes = new Map<string, { n: V3; next: Map<number, number[]>; uv: [Axis, Axis] }>();
  for (let i = 0; i < size[0]; i++) for (let j = 0; j < size[1]; j++) for (let k = 0; k < size[2]; k++) {
    if (!full(i, j, k)) continue;
    for (const a of [0, 1, 2] as const) for (const up of [1, -1] as const) {
      const o = [i, j, k] as V3;
      o[a] += up;
      if (full(...o)) continue;
      const [u, v] = [((a + 1) % 3) as Axis, ((a + 2) % 3) as Axis];
      const corner = (du: number, dv: number): number => { const p: V3 = [i, j, k]; p[a] += up > 0 ? 1 : 0; p[u] += du; p[v] += dv; return id(p); };
      const quad = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
      if (up < 0) quad.reverse();
      const key = `${a} ${up} ${[i, j, k][a]! + (up > 0 ? 1 : 0)}`;
      let plane = planes.get(key);
      if (!plane) { const n: V3 = [0, 0, 0]; n[a] = up; planes.set(key, (plane = { n, next: new Map(), uv: up > 0 ? [u, v] : [v, u] })); }
      quad.forEach((p, m) => { const q = quad[(m + 1) % 4]!; const back = plane.next.get(q); const at = back?.indexOf(p) ?? -1; if (at >= 0) back!.splice(at, 1); else plane.next.set(p, [...(plane.next.get(p) ?? []), q]); });
    }
  }
  const all: { n: V3; u: Axis; v: Axis; loops: number[][] }[] = [];
  /** 어느 면에서든 꺾이는 점. 나머지는 곧은 변의 가운데 점이라 뺀다: 한 면에서만 빼면 이웃한 면과 변이 맞지 않아 닫힌 입체가 아니게 된다 */
  const bent = new Set<number>();
  for (const { n, next, uv: [u, v] } of planes.values()) {
    const loops: number[][] = [];
    for (const [start, l] of next) while (l.length) {
      const loop = [start];
      let [was, now] = [start, l.pop()!];
      while (now !== start) {
        loop.push(now);
        const to = next.get(now)!;
        // 한 점에서 갈리면 왼쪽으로 꺾는다
        const turn = (q: number): number => { const [a, b, c] = [pts[was]!, pts[now]!, pts[q]!]; return (b[u] - a[u]) * (c[v] - b[v]) - (b[v] - a[v]) * (c[u] - b[u]); };
        const m = to.reduce((best, q, e) => (turn(q) > turn(to[best]!) ? e : best), 0);
        [was, now] = [now, to.splice(m, 1)[0]!];
      }
      loops.push(loop);
    }
    for (const l of loops) l.forEach((p, k) => { const [a, b] = [pts[l[(k + l.length - 1) % l.length]!]!, pts[l[(k + 1) % l.length]!]!]; const q = pts[p]!; if (Math.abs((q[u] - a[u]) * (b[v] - q[v]) - (q[v] - a[v]) * (b[u] - q[u])) > 1e-9) bent.add(p); });
    all.push({ n, u, v, loops });
  }
  const faces: { loops: number[][]; n: V3 }[] = [];
  for (const { n, u, v, loops } of all) {
    const clean = loops.map((l) => l.filter((p) => bent.has(p)));
    const area = (l: readonly number[]): number => l.reduce((s, p, k) => { const [a, b] = [pts[p]!, pts[l[(k + 1) % l.length]!]!]; return s + a[u] * b[v] - b[u] * a[v]; }, 0);
    const inside = (l: readonly number[], p: V3): boolean => { let on = false; l.forEach((i, k) => { const [a, b] = [pts[i]!, pts[l[(k + 1) % l.length]!]!]; if (a[v] > p[v] !== b[v] > p[v] && p[u] < a[u] + ((b[u] - a[u]) * (p[v] - a[v])) / (b[v] - a[v])) on = !on; }); return on; };
    const outer = clean.filter((l) => area(l) > 0);
    for (const l of outer) faces.push({ n, loops: [l, ...clean.filter((h) => area(h) < 0 && inside(l, pts[h[0]!]!.map((x, c) => (c === u || c === v ? x + 1e-4 : x)) as V3))] });
  }
  const edges = new Map<string, [number, number]>();
  for (const f of faces) for (const l of f.loops) l.forEach((p, k) => { const q = l[(k + 1) % l.length]!; edges.set(`${Math.min(p, q)} ${Math.max(p, q)}`, [p, q]); });
  return { pts, faces, edges: [...edges.values()] };
}

/** 네모난 막대를 새 네모와 파낼 데로 다시 짠다. 구멍은 그대로 싣는다. 네모난 막대가 아니면 plain, 구멍이 파는 데에 걸리면 hit */
function rebuilt(b: Body, box: Box, bites: readonly Box[]): 'plain' | 'hit' | null {
  loopsOf(b);
  const was = boxOf(b.pts);
  if (b.faces.some((f) => f.raw)) return 'plain';
  const sets = new Sets(b.pts.length);
  for (const f of b.faces) for (const l of f.loops) for (const i of l) sets.join(l[0]!, i);
  /** 바깥 윤곽의 덩이: 네모의 귀를 가진 것 */
  const corner = b.pts.findIndex((p) => p.every((v, c) => near(v, was[0][c]!)));
  if (corner < 0) return 'plain';
  const main = sets.find(corner);
  const body = (l: readonly number[]): boolean => sets.find(l[0]!) === main;
  // 윤곽의 점은 모두 네모의 겉에 있고, 윤곽의 면은 네모의 여섯 면에 놓였다
  // 안팎이 뒤집혀 그려진 면이 있으므로, 어느 면인지는 보는 쪽이 아니라 놓인 자리로 안다
  const side = (f: Body['faces'][number]): string | null => { const a = f.n.findIndex((v) => Math.abs(v) > 0.999); if (a < 0) return null; const l = f.loops.filter(body).flat(); const e = [0, 1].find((x) => l.every((i) => near(b.pts[i]![a]!, was[x]![a]!))); return e === undefined ? null : `${a} ${e}`; };
  /** 네모의 면마다 처음의 면 하나와, 그것이 안을 보게 그려졌나 */
  const flat = new Map<string, Body['faces'][number]>();
  const inward = (key: string, { n }: { n: V3 }): boolean => n[Number(key[0]) as Axis] > 0 !== key.endsWith('1');
  const kept: Body['faces'] = [];
  const holes: { side: string; loop: number[] }[] = [];
  for (const f of b.faces) {
    if (!f.loops.some(body)) { kept.push(f); continue; }
    const key = side(f);
    if (!key) return 'plain';
    const had = flat.get(key);
    const wide = (x: Body['faces'][number]): number => x.tri.length;
    if (!had || wide(f) > wide(had)) flat.set(key, f);
    for (const l of f.loops) if (!body(l)) holes.push({ side: key, loop: l });
  }
  if (flat.size !== 6) return 'plain';
  const made = carve(box, bites);
  const base = b.pts.length;
  const keyOf = (n: V3): string => { const a = n.findIndex((v) => v !== 0); return `${a} ${n[a]! > 0 ? 1 : 0}`; };
  // 처음에 안을 보게 그린 판이면 새 면도 그렇게 둔다: 보이는 재질이 그대로다
  const fresh: Body['faces'] = made.faces.map(({ loops, n }) => { const key = keyOf(n); const like = flat.get(key)!; const turn = inward(key, like); return { ...like, n: turn ? (n.map((v) => 0 - v) as V3) : n, raw: false, tri: [], loops: loops.map((l) => { const own = l.map((i) => i + base); return turn ? own.reverse() : own; }) }; });
  const keys = made.faces.map((f) => keyOf(f.n));
  const pts = [...b.pts, ...made.pts];
  for (const { side: key, loop } of holes) {
    const a = Number(key[0]) as Axis;
    const [u, v] = [((a + 1) % 3) as Axis, ((a + 2) % 3) as Axis];
    const at = pts[loop[0]!]![a];
    const inside = (l: readonly number[], p: V3): boolean => { let on = false; l.forEach((i, k) => { const [x, y] = [pts[i]!, pts[l[(k + 1) % l.length]!]!]; if (x[v] > p[v] !== y[v] > p[v] && p[u] < x[u] + ((y[u] - x[u]) * (p[v] - x[v])) / (y[v] - x[v])) on = !on; }); return on; };
    const host = fresh.find((f, k) => keys[k] === key && near(pts[f.loops[0]![0]!]![a], at) && loop.every((i) => inside(f.loops[0]!, pts[i]!)));
    if (!host) return 'hit';
    host.loops.push(loop);
  }
  // 구멍의 속이 파낸 데와 만나나
  const pits = new Map<number, V3[]>();
  for (const f of kept) for (const l of f.loops) { const k = sets.find(l[0]!); for (const i of l) pits.set(k, [...(pits.get(k) ?? []), b.pts[i]!]); }
  for (const l of pits.values()) {
    const q = boxOf(l);
    // 앞뒤로 판 둥근 구멍은 두른 네모가 아니라 원으로 본다: 컵의 네모의 귀만 장부 구멍에 걸리는 것은 걸린 것이 아니다
    const r = (q[1][0] - q[0][0]) / 2;
    const disc = Math.abs(q[1][2] - q[0][2] - 2 * r) < 0.1 && l.every((p) => Math.hypot(p[0] - q[0][0] - r, p[2] - q[0][2] - r) < r + 0.1);
    const met = (x: Box): boolean => ([0, 1, 2] as const).every((c) => Math.min(x[1][c], q[1][c]) - Math.max(x[0][c], q[0][c]) > EPS) && (!disc || Math.hypot(...([0, 2] as const).map((c) => Math.max(0, x[0][c] - q[0][c] - r, q[0][c] + r - x[1][c]))) < r - EPS);
    if (bites.some(met)) return 'hit';
  }
  for (const f of fresh) {
    const { flat: to } = frameOf(f.n, pts[f.loops[0]![0]!]!);
    const tri = fillLoops(f.loops, (i) => to(pts[i]!));
    if (!tri) return 'hit';
    f.tri = tri;
  }
  // 모서리: 윤곽의 것은 새로 긋는다
  const pen = b.lines.find((l) => l.a >= 0 && sets.find(l.a) === main) ?? b.lines[0];
  b.lines = [...b.lines.filter((l) => sets.find(l.a) !== main), ...(pen ? made.edges.map(([p, q]) => ({ ...pen, a: p + base, b: q + base, curve: 0 })) : [])];
  b.pts = pts;
  b.faces = [...kept, ...fresh];
  // 쓰지 않는 처음의 점이 크기를 재는 데 들지 않게 새 네모의 귀로 모은다
  const used = new Uint8Array(pts.length);
  for (const f of b.faces) for (const i of f.tri) used[i] = 1;
  b.pts = pts.map((p, i) => (used[i] ? p : ([...made.pts[0]!] as V3)));
  b.loose = true;
  return null;
}

/** 문마다 홈과 장부를 넣는다. 안 되는 것은 까닭을 report.halts에 적는다 */
export function makeDoors(bodies: Body[], at: ReadonlyMap<number, number>, list: readonly Make[], report: FaceReport): void {
  for (const m of list) {
    const pick = (l: readonly number[]): Body[] => l.flatMap((i) => { const k = at.get(i); return k === undefined ? [] : [bodies[k]!]; });
    const [posts, beams, panes] = [pick(m.posts), pick(m.beams), pick(m.panes)];
    if (posts.length !== 2 || beams.length !== 2 || !panes.length) continue;
    const halt = (why: FaceReport['halts'][number]['why'], b: Body, by = 0): void => void report.halts.push({ why, i: b.i, by });
    /** a: 지나가는 울거미가 늘어선 쪽, o: 그 길이의 쪽 */
    const [a, o]: [0 | 2, 0 | 2] = m.way === 'v' ? [0, 2] : [2, 0];
    const box = new Map([...posts, ...beams, ...panes].map((b) => [b, boxOf(b.pts)] as const));
    posts.sort((p, q) => box.get(p)![0][a] - box.get(q)![0][a]);
    beams.sort((p, q) => box.get(p)![0][o] - box.get(q)![0][o]);
    const [p0, p1] = posts.map((b) => box.get(b)!) as [Box, Box];
    const [b0, b1] = beams.map((b) => box.get(b)!) as [Box, Box];
    const pane = box.get(panes[0]!)!;
    // 홈의 자리: 알판의 두께의 가운데
    const [y0, y1] = [pane[0][1] - m.play / 2, pane[1][1] + m.play / 2];
    for (const b of [...posts, ...beams]) { const q = box.get(b)!; const lip = Math.min(y0 - q[0][1], q[1][1] - y1); if (lip < LIP - EPS) halt('lip', b, LIP - lip); }
    const long = Math.max(m.deep, m.ten);
    const [x0, x1] = [p0[1][a], p1[0][a]];
    const cell = (lo: [number, number], hi: [number, number]): Box => { const q: Box = [[0, y0, 0], [0, y1, 0]]; [q[0][a], q[0][o], q[1][a], q[1][o]] = [lo[0], lo[1], hi[0], hi[1]]; return q; };
    posts.forEach((b, e) => {
      const q = box.get(b)!;
      const into = (deep: number, from: number, to: number): Box => (e ? cell([x1, from], [x1 + deep, to]) : cell([x0 - deep, from], [x0, to]));
      const spots = m.ten > m.deep + EPS ? [into(m.ten, b0[0][o] + m.shy, b0[1][o] - m.deep), into(m.ten, b1[0][o] + m.deep, b1[1][o] - m.shy)] : [];
      const why = rebuilt(b, q, [into(m.deep, q[0][o], q[1][o]), ...spots]);
      if (why) halt(why, b);
    });
    beams.forEach((b, e) => {
      const q = box.get(b)!;
      const to: Box = [[...q[0]], [...q[1]]];
      [to[0][a], to[1][a]] = [x0 - long, x1 + long];
      const [lo, hi] = [to[0][o], to[1][o]];
      const all = (x: [number, number], z: [number, number], y: [number, number]): Box => { const r: Box = [[0, y[0], 0], [0, y[1], 0]]; [r[0][a], r[1][a], r[0][o], r[1][o]] = [x[0], x[1], z[0], z[1]]; return r; };
      const bites: Box[] = [all([to[0][a], to[1][a]], e ? [lo, lo + m.deep] : [hi - m.deep, hi], [y0, y1])];
      for (const [s, t, far] of [[to[0][a], x0, x0 - m.deep], [x1, to[1][a], x1 + m.deep]] as const) {
        bites.push(all([s, t], [lo, hi], [to[0][1], y0]), all([s, t], [lo, hi], [y1, to[1][1]]));
        // 바깥쪽 어깨: 홈을 메우는 혀만 남긴다
        if (m.ten > m.deep + EPS) bites.push(all(s < x0 ? [s, far] : [far, t], e ? [hi - m.shy, hi] : [lo, lo + m.shy], [y0, y1]));
      }
      const why = rebuilt(b, to, bites);
      if (why) halt(why, b);
    });
    // 알판: 네 변을 홈의 바닥에서 여유만큼 앞까지
    const grow = m.deep - m.room;
    for (const b of panes) {
      loopsOf(b);
      const q = box.get(b)!;
      for (const [c, lo, hi] of [[a, x0 - grow, x1 + grow], [o, b0[1][o] - grow, b1[0][o] + grow]] as const) {
        const [s0, s1] = [lo - q[0][c], hi - q[1][c]];
        if (Math.abs(s0) <= EPS && Math.abs(s1) <= EPS) continue;
        if (b.row < 0 || b.still[c] || b.skew[c]) { report.stops.push({ why: 'skew', axis: c, i: b.i }); break; }
        shiftAll([b], [Float64Array.from(b.pts, (p) => (p[c] - q[0][c] < q[1][c] - p[c] ? s0 : s1))], c, report.stops);
      }
      b.loose = true;
    }
  }
}
