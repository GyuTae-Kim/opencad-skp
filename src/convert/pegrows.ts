/**
 * 616차: 마주 보는 두 판의 선반 구멍 줄이 같은 높이인지 견주는 셈(순수 셈, DOM 없음). 만들기 전 점검(app/checkjob.ts)이 부른다.
 * 전에는 왼쪽 옆판과 오른쪽 옆판의 도면을 나란히 놓고 구멍마다 높이를 견줘야 했다. 한쪽만 2 mm 높으면 선반이 기운다.
 *
 * - 줄: 세운 판의 한 면에서 위아래로 한 선에 놓인, 지름이 같은 구멍 셋 이상. 가장 많은 구멍이 든 고른 간격을 그 줄의 간격으로 본다. 그 간격에서 REACH까지 벗어난 것은 어긋난 구멍이고, 더 벗어난 것(경첩 받침의 나사)은 줄의 것이 아니다
 * - 견줄 줄: 같은 가구에서 구멍마다 곧게 마주 보는 가장 가까운 세운 판의 줄과, 같은 면의 앞뒤 줄(선반 하나를 네 구멍으로 받친다). 칸막이의 두 면은 저마다 제 칸의 줄과 견준다. 서랍의 옆판은 지나쳐 본다
 * - 높이가 간격의 절반까지 어긋난 것은 잰 만큼을, 간격이 다르면 두 간격을, 한 줄에만 있는 구멍은 두 줄이 함께 있는 높이에서만 빠진 것으로 준다: 줄의 위아래 끝이 다른 것은 잘못이 아니다
 * - 한 칸의 줄 여럿 가운데 하나만 다르면 그 하나를 준다. 둘씩 갈리면 앞의 판을 기준으로 한다
 * - 일의 양: 줄마다 구멍의 수의 제곱 × 간격의 가짓수, 구멍마다 세운 판의 수
 */
import { type Board, type Face, onFace, stand } from './holesets';
import type { V3 } from './remesh';

/** 놓인 판 하나. unit: 가구 번호(나누지 않았으면 0), skip: 서랍의 판 */
export interface Upright {
  board: Board;
  nth: number;
  pose: Parameters<typeof stand>[0];
  unit: number;
  skip?: true;
}
interface Row {
  piece: number;
  face: Face;
  /** 면의 바깥쪽 */
  n: V3;
  d: number;
  /** 모두 뚫렸다: 두 면에 같은 줄이 있다 */
  through: boolean;
  pitch: number;
  /** 간격의 첫 자리의 높이와, 자리마다의 구멍(놓인 자리)과 벗어난 만큼 */
  z: number;
  on: Map<number, { p: V3; by: number }>;
  /** 이 선의 구멍 모두 */
  l: readonly V3[];
}
/** 줄 하나를 부르는 것. deep: 판의 앞뒤 어디인가를 잴 점 */
export interface RowOf {
  piece: number;
  at: V3;
}
/** shift: a의 줄이 b보다 by만큼 높다(n줄), pitch: 간격이 다르다(by는 a의 것, to는 b의 것), hole: a의 구멍 하나가 by만큼 높다, gone: b에 있는 구멍 n개가 a에 없다 */
export interface RowMiss {
  kind: 'shift' | 'pitch' | 'hole' | 'gone';
  a: RowOf;
  b: RowOf;
  by: number;
  to?: number;
  n: number;
  at: V3;
}
/** 같은 높이로 볼 차이, 줄의 어긋난 구멍으로 볼 거리, 한 선으로 볼 앞뒤의 차이, 선반 구멍으로 볼 가장 큰 지름(mm) */
export const [SAME, REACH, LINE, THICK] = [0.15, 8, 1, 15];
/** 간격으로 볼 가장 좁은 것, 마주 보는 두 줄의 앞뒤 자리가 이만큼까지 달라도 짝이다, 칸으로 볼 가장 좁은 폭(mm) */
const [LEAST, BESIDE, CELL] = [10, 20, 50];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const NIL = 1e-3;

/** 한 선에 놓인 구멍들 → 가장 많이 드는 고른 간격. 셋이 안 되면 null */
function gridOf(l: readonly V3[]): Pick<Row, 'pitch' | 'z' | 'on'> | null {
  const s = [...l].sort((a, b) => a[2] - b[2]);
  const gaps: number[] = [];
  s.forEach((p, i) => { for (const q of s.slice(i + 1, i + 3)) { const g = q[2] - p[2]; if (g >= LEAST && !gaps.some((v) => Math.abs(v - g) < 0.02)) gaps.push(g); } });
  let best = null as (Pick<Row, 'pitch' | 'z'> & { n: number }) | null;
  for (const pitch of gaps) for (const { 2: z } of s) {
    const ks = new Set(s.flatMap((p) => { const k = Math.round((p[2] - z) / pitch); return Math.abs(p[2] - z - k * pitch) <= SAME ? [k] : []; }));
    if (ks.size < 3) continue;
    // 빈 자리는 깎는다: 반으로 나눈 간격에는 모두 들고, 줄 사이에 낸 경첩의 나사까지 든다. 같으면 넓은 간격이다
    const [lo, hi] = [...ks].reduce(([a, b], k) => [Math.min(a, k), Math.max(b, k)], [Infinity, -Infinity]);
    // 살짝 벗어난 구멍도 그 자리를 채운 것이다
    const near = new Set(s.flatMap((p) => { const k = Math.round((p[2] - z) / pitch); return k > lo && k < hi && !ks.has(k) && Math.abs(p[2] - z - k * pitch) <= Math.min(REACH, 0.2 * pitch) ? [k] : []; })).size;
    const n = ks.size + 0.65 * near - 0.8 * (hi - lo + 1 - ks.size - near);
    if (!best || n > best.n + NIL || (n > best.n - NIL && pitch > best.pitch + NIL)) best = { pitch, z, n };
  }
  return best && { pitch: best.pitch, z: best.z, on: seatsOf(s, best.pitch, best.z) };
}
/** 간격 pitch, 첫 자리 z의 눈금에 든 구멍들 */
function seatsOf(s: readonly V3[], pitch: number, z: number): Row['on'] {
  const on: Row['on'] = new Map();
  for (const p of s) {
    const k = Math.round((p[2] - z) / pitch);
    const by = p[2] - z - k * pitch;
    const had = on.get(k);
    if (Math.abs(by) <= Math.min(REACH, 0.45 * pitch) && (!had || Math.abs(had.by) > Math.abs(by))) on.set(k, { p, by });
  }
  return on;
}
/** 구멍이 몇 안 되면 두 간격으로 읽힌다(101 · 126.4 · 139.1 · 177.2는 38.1로도 25.4로도 셋이 든다): 상대의 간격에 제 간격만큼 들고 빈 자리가 적으면 그 간격으로 읽은 줄.
 *  617차: 줄 사이에 다른 구멍 하나가 끼어 반으로 나눈 간격으로 읽힌 줄도 그렇다(120 · 145 · 170 · 220은 25로 넷이 들지만 상대가 50이면 145가 낀 것이다) */
function reread(r: Row, pitch: number): Row | null {
  let best = null as Row | null;
  for (const { 2: z } of r.l) {
    const on = seatsOf(r.l, pitch, z);
    const exact = [...on.values()].filter((x) => Math.abs(x.by) <= SAME).length;
    const [lo, hi] = ends({ on });
    if (exact >= 3 && 3 * (hi - lo + 1 - on.size) <= on.size && exact + 1 >= [...r.on.values()].filter((x) => Math.abs(x.by) <= SAME).length && (!best || on.size > best.on.size)) best = { ...r, pitch, z, on };
  }
  return best;
}
/** 판의 면마다의 줄들 */
function rowsOf(all: readonly Upright[]): Row[] {
  return all.flatMap(({ board, pose, skip }, piece) => {
    if (skip || !board.drills.length || Math.abs(pose.h[2]) > 0.005) return [];
    return ([0, 1] as const).flatMap((face): Row[] => {
      const n = pose.h.map((v) => (face ? 0 - v : v)) as V3;
      const side: V3 = [0 - n[1], n[0], 0];
      const holes = onFace(board, face).filter((x) => x.d <= THICK).map((x) => ({ d: x.d, through: x.depth === null, p: stand(pose, x.p) })).sort((a, b) => dot(a.p, side) - dot(b.p, side));
      const lines: { d: number; at: number; through: boolean; l: V3[] }[] = [];
      for (const { d, p, through } of holes) {
        const at = dot(p, side);
        const line = lines.find((x) => Math.abs(x.d - d) <= 0.1001 && Math.abs(x.at - at) <= LINE);
        if (line) { line.l.push(p); line.through &&= through; } else lines.push({ d, at, through, l: [p] });
      }
      return lines.flatMap(({ d, l, through }): Row[] => { const g = l.length < 3 ? null : gridOf(l); return g ? [{ piece, face, n, d, through, ...g, l }] : []; });
    });
  });
}
/** 구멍 셋이 빈 자리를 두고 놓인 것: 고른 줄인지 우연인지 알 수 없어 간격이 다르다고는 말하지 않는다 */
const weak = (r: Row): boolean => { const [a, b] = ends(r); return r.on.size < 4 && b - a + 1 > r.on.size; };
const ends = (r: Pick<Row, 'on'>): [number, number] => [...r.on.keys()].reduce(([a, b], k) => [Math.min(a, k), Math.max(b, k)], [Infinity, -Infinity]);
const heights = (r: Row): [number, number] => { const [a, b] = ends(r); return [r.z + a * r.pitch, r.z + b * r.pitch]; };
const over = (a: Row, b: Row): boolean => { const [p, q] = [heights(a), heights(b)]; return Math.min(p[1], q[1]) - Math.max(p[0], q[0]) > -0.5 * Math.min(a.pitch, b.pitch); };
/** a가 b보다 높은 만큼(간격의 절반까지) */
const phase = (a: Row, b: Row): number => { const v = a.z - b.z; return v - a.pitch * Math.round(v / a.pitch); };

/** 견준 것. rows: 줄의 수, pairs: 견준 짝의 수, lone: 마주 보는 판에 짝이 없는 줄 */
export function* pegRows(all: readonly Upright[]): Generator<void, { miss: RowMiss[]; rows: number; pairs: number; lone: RowOf[] }> {
  const rows = rowsOf(all);
  yield;
  const flat = all.flatMap((x, piece) => {
    if (x.skip || Math.abs(x.pose.h[2]) > 0.005) return [];
    const { size } = x.board;
    return [{ piece, unit: x.unit, h: x.pose.h, corners: [[0, 0], [size[0], 0], [size[0], size[1]], [0, size[1]]].map(([a, b]) => stand(x.pose, [a!, b!, 0])), thick: size[2] }];
  });
  /** 구멍에서 곧게 나가 처음 만나는 세운 판 */
  const facing = (r: Row, p: V3): number => {
    const side: V3 = [0 - r.n[1], r.n[0], 0];
    let [best, near] = [-1, Infinity];
    for (const f of flat) {
      if (f.piece === r.piece || f.unit !== all[r.piece]!.unit || Math.abs(dot(f.h, r.n)) < 0.9999) continue;
      const u = f.corners.map((c) => dot(c, side));
      const at = dot(p, side);
      const zs = f.corners.map((c) => c[2]);
      const low = (l: readonly number[]): number => l.reduce((m, v) => Math.min(m, v), Infinity);
      const high = (l: readonly number[]): number => l.reduce((m, v) => Math.max(m, v), -Infinity);
      if (at < low(u) - NIL || at > high(u) + NIL || p[2] < low(zs) - NIL || p[2] > high(zs) + NIL) continue;
      // 그 판의 두 면 가운데 이쪽에 가까운 것까지
      const front = dot(f.corners[0]!, r.n) - dot(p, r.n);
      const far = Math.min(front, front - Math.sign(dot(f.h, r.n)) * f.thick);
      if (far > 1 && far < near) [best, near] = [f.piece, far];
    }
    return near >= CELL ? best : -1;
  };
  const by = new Map<number, number[]>();
  rows.forEach((r, i) => by.set(r.piece, [...(by.get(r.piece) ?? []), i]));
  const links: [number, number][] = [];
  const lone: RowOf[] = [];
  const first = (r: Row): V3 => r.on.get(ends(r)[0])!.p;
  for (const [i, r] of rows.entries()) {
    const side: V3 = [0 - r.n[1], r.n[0], 0];
    const near = (l: readonly number[]): number => l.reduce((m, j) => { const d = (k: number): number => Math.abs(dot(first(rows[k]!), side) - dot(first(r), side)); return d(j) <= BESIDE && (m < 0 || d(j) < d(m)) ? j : m; }, -1);
    const met = new Map<number, number>();
    for (const { p } of r.on.values()) { const q = facing(r, p); if (q >= 0) met.set(q, (met.get(q) ?? 0) + 1); }
    // 옆판을 뚫은 줄의 바깥쪽: 안쪽에서 이미 본다
    if (!met.size && r.through) continue;
    let some = !met.size;
    for (const [q, n] of met) {
      if (n < 2) continue;
      const own = (by.get(q) ?? []).filter((j) => Math.abs(rows[j]!.d - r.d) <= 0.1001 && dot(rows[j]!.n, r.n) < 0 && over(r, rows[j]!));
      const j = near(own);
      if (j < 0) continue;
      some = true;
      if (!links.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) links.push([i, j]);
    }
    if (!some) lone.push({ piece: r.piece, at: first(r) });
    // 같은 면의 다른 줄: 간격이 같은 것만(다르면 쓰임이 다르다)
    for (const j of by.get(r.piece)!) if (j > i && rows[j]!.face === r.face && Math.abs(rows[j]!.d - r.d) <= 0.1001 && Math.abs(rows[j]!.pitch - r.pitch) <= 0.1 && over(r, rows[j]!)) links.push([i, j]);
    yield;
  }
  // 마주 보는 것부터: 빠지거나 어긋난 구멍은 처음 견준 짝에서 한 번만 말한다
  links.sort(([a, b], [c, d]) => +(rows[a]!.piece === rows[b]!.piece) - +(rows[c]!.piece === rows[d]!.piece));
  // ── 한 칸의 줄들 ──
  const up = rows.map((_, i) => i);
  const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  const miss: RowMiss[] = [];
  const of = (r: Row, k = ends(r)[0]): RowOf => ({ piece: r.piece, at: r.on.get(k)!.p });
  const apart = new Set<string>();
  for (const [i, j] of links) {
    if (Math.abs(rows[i]!.pitch - rows[j]!.pitch) > SAME) {
      const [p, q] = [reread(rows[i]!, rows[j]!.pitch), reread(rows[j]!, rows[i]!.pitch)];
      if (p) rows[i] = p;
      else if (q) rows[j] = q;
    }
    const [a, b] = [rows[i]!, rows[j]!];
    // 긴 줄에서는 0.02 mm의 차이도 쌓인다: 두 줄이 함께 있는 길이의 끝에서 견준다
    const [lo, hi] = [heights(a), heights(b)].reduce(([p, q], [x, y]) => [Math.max(p, x), Math.min(q, y)]);
    if (Math.abs(a.pitch - b.pitch) * Math.max(1, (hi - lo) / Math.max(a.pitch, b.pitch)) <= 2 * SAME) up[top(j)] = top(i);
    else { apart.add(`${i} ${j}`); if (!weak(a) && !weak(b)) miss.push({ kind: 'pitch', a: of(a), b: of(b), by: a.pitch, to: b.pitch, n: 1, at: of(a).at }); }
  }
  const cells = new Map<number, number[]>();
  rows.forEach((_, i) => cells.set(top(i), [...(cells.get(top(i)) ?? []), i]));
  for (const l of cells.values()) {
    if (l.length < 2) continue;
    // 높이가 같은 것끼리 모아 가장 많은 것이 기준이다
    const packs: number[][] = [];
    for (const i of l) { const had = packs.find((g) => Math.abs(phase(rows[i]!, rows[g[0]!]!)) <= SAME); if (had) had.push(i); else packs.push([i]); }
    const main = packs.reduce((m, g) => (g.length > m.length ? g : m));
    for (const g of packs) {
      if (g === main) continue;
      const seen = new Map<string, number[]>();
      for (const i of g) { const key = `${rows[i]!.piece} ${rows[i]!.face}`; seen.set(key, [...(seen.get(key) ?? []), i]); }
      for (const own of seen.values()) {
        const [i] = own as [number];
        // 이어진 것 가운데 마주 보는 판의 것을, 없으면 같은 면의 줄을 상대로 말한다
        const linked = links.flatMap(([a, b]) => (own.includes(a) && main.includes(b) ? [b] : own.includes(b) && main.includes(a) ? [a] : []));
        const to = rows[linked.find((j) => rows[j]!.piece !== rows[i]!.piece) ?? linked[0] ?? main[0]!]!;
        miss.push({ kind: 'shift', a: of(rows[i]!), b: of(to), by: phase(rows[i]!, to), n: own.length, at: of(rows[i]!).at });
      }
    }
    // ── 같은 높이의 줄에서 구멍 하나하나 ──
    for (const [i, j] of links) {
      if (!l.includes(i) || apart.has(`${i} ${j}`)) continue;
      const [a, b] = [rows[i]!, rows[j]!];
      if (Math.abs(phase(a, b)) > SAME) continue;
      const shift = Math.round((a.z - b.z) / a.pitch);
      const [p, q] = [ends(a), ends(b)];
      const [lo, hi] = [Math.max(p[0], q[0] - shift), Math.min(p[1], q[1] - shift)];
      const gone: [number[], number[]] = [[], []];
      for (let k = lo; k <= hi; k++) {
        const [x, y] = [a.on.get(k), b.on.get(k + shift)];
        if (!x !== !y) { gone[x ? 1 : 0].push(k); continue; }
        if (!x || !y || Math.abs(x.p[2] - y.p[2]) <= 2 * SAME) continue;
        // 제 줄의 간격에서 더 벗어난 쪽이 어긋난 것이다
        const [r, o, m, w] = Math.abs(x.by) >= Math.abs(y.by) ? [a, b, x, y] : [b, a, y, x];
        if (!miss.some((e) => e.kind === 'hole' && Math.hypot(...m.p.map((v, c) => v - e.at[c]!)) < NIL)) miss.push({ kind: 'hole', a: { piece: r.piece, at: m.p }, b: { piece: o.piece, at: w.p }, by: m.p[2] - w.p[2], n: 1, at: m.p });
      }
      gone.forEach((ks, side) => {
        if (!ks.length) return;
        const [r, o] = side ? [b, a] : [a, b];
        const at = side ? a.on.get(ks[0]!)!.p : b.on.get(ks[0]! + shift)!.p;
        const same = (e: RowMiss): boolean => e.kind === 'gone' && e.a.piece === r.piece && Math.hypot(...of(r).at.map((v, c) => v - e.a.at[c]!)) < NIL;
        if (!miss.some(same)) miss.push({ kind: 'gone', a: of(r), b: of(o), by: ks.length, n: ks.length, at });
      });
    }
    yield;
  }
  return { miss, rows: rows.length, pairs: links.length, lone };
}
