/**
 * 608차: 설치도의 그림(순수 셈, DOM 없음) — 벽 하나의 입면과 위에서 본 평면을 축척에 맞춰 종이에 놓고 번호와 치수를 넣는다. 재는 셈은 install.ts, 선과 가림은 convert/hide.ts, 화면과 종이는 installview.ts다.
 *
 * - 입면: 벽을 마주 보고 선 모양이다. 벽은 옅은 선, 가구는 가린 선을 뺀 진한 선. 아래에 이어진 치수를 줄마다(바닥에 서는 것 · 벽에 거는 것 · 얹는 것), 왼쪽에 바닥에서의 높이를 적는다
 * - 평면: 가구가 가장 많은 벽이 위로 오게 돌려 놓는다. 바닥에 서는 것은 진한 선, 위에 있는 것은 파선. 벽마다 글자(A, B)를 붙이고, 앞으로 나온 깊이와 벽에서 떨어진 것의 거리를 적는다
 * - 이어진 치수의 글은 맺은 자리의 차이라 더하면 전체와 같다(install.ts chainOf). 0인 틈은 적지 않는다
 * - 자리가 없어 적지 못한 치수는 그 수를 돌려준다(lost). 표에는 모두 있다
 * - 609차: 그림들을 실제 크기의 DXF 한 장에(puttingDxf). 도면층은 치수 도면(sizeview.ts)과 같다
 * - 일의 양: 그림마다 든 것의 삼각형과 선의 수
 */
import type { DxfLoop, DxfText, P2 as At } from '../convert/dxf';
import { type Shape, sightOf, tolOf } from '../convert/hide';
import type { V3 } from '../convert/remesh';
import { type Mark, placeMarks } from './apartmarks';
import { SCALES, Taken } from './drawlay';
import { type Box, type Chain, chainOf, type Layout, type Spot, type Wall } from './install';

type P2 = readonly [number, number];
export interface Word {
  at: P2;
  tall: number;
  text: string;
  /** 시계 방향으로 돌린 각(도) */
  deg?: number;
  /** at이 글의 왼쪽 끝이다(아니면 가운데) */
  left?: true;
}
/** 종이의 mm(왼쪽 위가 0, 0). 선은 네 수씩 */
export interface Lay {
  size: P2;
  scale: number;
  light: number[];
  dark: number[];
  dash: number[];
  dims: number[];
  words: Word[];
  marks: (Mark & { text: string; on: boolean })[];
  lost: number;
}
export interface LayAsk {
  lay: Pick<Layout, 'walls' | 'spots' | 'floor' | 'ceiling'>;
  /** 놓을 것마다의 모양(mm)과 부르는 글. on: 가구 번호 */
  shapes: readonly Shape[];
  names: readonly { text: string; on: boolean }[];
  /** 벽들의 모서리(여섯 수씩, mm). 바닥과 천장은 뺀 것 */
  edges: Float64Array;
  /** 그림이 들 종이의 칸(mm) */
  room: P2;
  /** 길이의 글: 맺은 수와 자릿수 */
  n: (v: number, digits: number) => string;
  per: number;
  /** 줄마다의 이름, 벽의 글자 */
  rows: Readonly<Record<Chain['how'], string>>;
  letter: (wall: number) => string;
}
/** 치수 글과 번호, 벽의 글자의 크기, 높이 한 줄과 이어진 치수 한 줄의 자리(mm). 이어진 치수에는 좁은 칸의 세운 글이 들 자리가 있어야 한다 */
const [TALL, WORD, LETTER, COLUMN, ROW] = [2.6, 3.2, 4.2, 6.5, 8.5];
const Z: V3 = [0, 0, 1];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
/** 한글과 한자는 높이만큼 넓다 */
export const wideOf = (s: string, tall: number): number => tall * [...s].reduce((v, ch) => v + (ch.codePointAt(0)! >= 0x1100 ? 1 : 0.62), 0);

function joined(l: readonly Shape[]): Shape {
  const flat = (of: (x: Shape) => Float64Array): Float64Array => { const out = new Float64Array(l.reduce((n, x) => n + of(x).length, 0)); let k = 0; for (const x of l) { out.set(of(x), k); k += of(x).length; } return out; };
  const tris = flat((x) => x.tris);
  let [low, high] = [Infinity, -Infinity];
  for (const v of tris) [low, high] = [Math.min(low, v), Math.max(high, v)];
  return { tris, edges: flat((x) => x.edges), folds: { ends: flat((x) => x.folds.ends), third: l.flatMap((x) => x.folds.third) }, round: [], tol: tolOf(high > low ? high - low : 0) };
}
const empty = (size: P2, scale: number): Lay => ({ size, scale, light: [], dark: [], dash: [], dims: [], words: [], marks: [], lost: 0 });
const fit = (need: number): number => SCALES.find((s) => s >= need - 1e-9) ?? Math.ceil(need / 1000) * 1000;

/** 이어진 치수를 가로(0)나 세로(1)로 긋는다. at: 종이에서 점마다의 자리, v: 그 줄의 자리 */
class Rule {
  readonly words = new Taken();
  constructor(private readonly out: Lay) {}
  private box([x, y]: P2, text: string, axis: 0 | 1): readonly [number, number, number, number] {
    const [a, b] = [wideOf(text, TALL) / 2 + 0.3, TALL / 2 + 0.2];
    return axis ? [x - b, y - a, x + b, y + a] : [x - a, y - b, x + a, y + b];
  }
  put(at: P2, text: string, axis: 0 | 1): boolean {
    const b = this.box(at, text, axis);
    if (b[0] < 0 || b[1] < 0 || b[2] > this.out.size[0] || b[3] > this.out.size[1] || this.words.hits(b) === null) return false;
    this.words.add(b, true);
    this.out.words.push({ at, tall: TALL, text, ...(axis ? { deg: -90 } : {}) });
    return true;
  }
  run(at: readonly number[], texts: readonly string[], v: number, axis: 0 | 1): void {
    const xy = (u: number, w: number): P2 => (axis ? [w, u] : [u, w]);
    const line = (a: P2, b: P2): void => { this.out.dims.push(a[0], a[1], b[0], b[1]); };
    line(xy(at[0]!, v), xy(at.at(-1)!, v));
    for (const u of at) line(xy(u - 0.8, v + 0.8), xy(u + 0.8, v - 0.8));
    texts.forEach((text, i) => {
      if (!text) return;
      const [a, b] = [at[i]!, at[i + 1]!];
      const mid = (a + b) / 2;
      const wide = Math.abs(b - a);
      const over = v - TALL / 2 - 0.5;
      const under = v + TALL / 2 + 0.6;
      // 칸에 들면 선 위에. 좁으면 선 아래나 세워서, 그래도 겹치면 옆으로 비킨다
      const turned: [P2, 0 | 1][] = axis ? [] : [0, 1.4, -1.4, 2.8, -2.8].map((by) => [xy(mid + by, v + wideOf(text, TALL) / 2 + 1), 1]);
      const tries: [P2, 0 | 1][] = wide > wideOf(text, TALL) + 0.6 ? [[xy(mid, over), axis], [xy(mid, under), axis], ...turned] : [...turned, [xy(mid, under), axis], ...[1, -1, 2, -2].map((by): [P2, 0 | 1] => [xy(mid + by * (wideOf(text, TALL) / 2 + wide / 2 + 1), by % 2 ? over : under), axis])];
      if (!tries.some(([p, way]) => this.put(p, text, way))) this.out.lost++;
    });
  }
}
/** 점들의 치수의 글. 0인 틈은 빈 글 */
function said(points: readonly number[], per: number, n: LayAsk['n']): { texts: string[]; all: string } {
  const { steps, all, digits } = chainOf(points, per);
  return { texts: steps.map((v) => (Math.abs(v) < 0.5 * 10 ** -digits ? '' : n(v, digits))), all: n(all, digits) };
}
/** 그 줄의 점들: 귀나 끝, 놓인 것마다의 두 변. 붙은 두 변은 하나로 */
export function pointsOf(c: Chain): number[] {
  const l = [...(c.from ? [c.from.at] : []), ...c.stops.flatMap((x) => [x.a, x.b]), ...(c.to ? [c.to.at] : [])];
  return l.filter((v, i) => !i || v - l[i - 1]! > 0.05);
}

/** 벽 하나의 입면 */
export function* wallLay(ask: LayAsk, k: number): Generator<void, Lay> {
  const { lay, room, n, per } = ask;
  const w = lay.walls[k]!;
  const { z: floor } = lay.floor;
  const guests = new Set(w.chains.flatMap((c) => c.stops.flatMap((x) => (x.guest && x.spot >= 0 ? [x.spot] : []))));
  const own = [...w.spots, ...[...guests].filter((i) => !w.spots.includes(i))];
  const boxes = new Map(own.map((i) => [i, boxOn(w, lay.spots[i]!, ask.shapes[i]!)]));
  const points = w.chains.map(pointsOf);
  const ends = [...points.flat(), ...own.flatMap((i) => [boxes.get(i)!.u0, boxes.get(i)!.u1])];
  const [u0, u1] = [ends.reduce((m, v) => Math.min(m, v), Infinity), ends.reduce((m, v) => Math.max(m, v), -Infinity)];
  const most = own.reduce((m, i) => Math.max(m, boxes.get(i)!.z1), floor);
  const top = Math.max(most, lay.ceiling ?? (w.real ? Math.min(w.tall[1], most + 1500) : most));
  const chains = [...w.chains.keys()].sort((a, b) => ORDER.indexOf(w.chains[a]!.how) - ORDER.indexOf(w.chains[b]!.how));
  const columns = w.levels.length;
  const [left, low, high] = [4 + COLUMN * columns, ROW * (chains.length + 1) + 3, 3];
  const scale = fit(Math.max((u1 - u0) / (room[0] - left - 14), (top - floor) / (room[1] - low - high)));
  const out = empty([room[0], Math.min(room[1], (top - floor) / scale + low + high)], scale);
  const x0 = left + (room[0] - left - 14 - (u1 - u0) / scale) / 2;
  const at = (u: number, z: number): [number, number] => [x0 + (u - u0) / scale, high + (top - z) / scale];
  const shape = joined(own.map((i) => ask.shapes[i]!));
  const sight = yield* sightOf(shape, [w.u, Z, w.n]);
  const push = (l: number[], a: P2, b: P2): void => { const [p, q] = [at(a[0], a[1]), at(b[0], b[1])]; l.push(p[0], p[1], q[0], q[1]); };
  for (const { a, b, hidden } of yield* sight.own()) if (!hidden) push(out.dark, a, b);
  yield;
  // 벽의 선: 이 벽에 놓인 것이 나온 깊이 안에 있는 것만
  const deep = own.reduce((m, i) => Math.max(m, boxes.get(i)!.v1), 0) + 1;
  const near: number[] = [];
  for (let i = 0; i < ask.edges.length; i += 6) {
    const e = ask.edges.subarray(i, i + 6);
    const inside = [0, 3].every((o) => { const p = e.subarray(o, o + 3); const [u, v] = [dot(p, w.u), dot(p, w.n) - w.off]; return v > -1 && v < deep && u > u0 - 2 && u < u1 + 2 && p[2]! < top + 2 && p[2]! > floor - 2; });
    if (inside) for (const v of e) near.push(v);
  }
  for (const { a, b, hidden } of yield* sight.of(Float64Array.from(near))) if (!hidden) push(out.light, a, b);
  // 바닥과 천장, 벽의 끝
  push(out.light, [u0, floor], [u1, floor]);
  if (lay.ceiling !== null) push(out.light, [u0, lay.ceiling], [u1, lay.ceiling]);
  for (const c of w.chains) for (const e of [c.from, c.to]) if (e) push(out.light, [e.at, floor], [e.at, top]);
  yield;

  const rule = new Rule(out);
  chains.forEach((c, r) => {
    const p = points[c]!;
    const v = at(u0, floor)[1] + ROW * (r + 1);
    rule.run(p.map((u) => at(u, 0)[0]), said(p, per, n).texts, v, 0);
    out.words.push({ at: [at(u1, 0)[0] + 1.5, v], tall: 2.1, text: ask.rows[w.chains[c]!.how], left: true });
  });
  // 전체: 두 끝을 아는 줄. 없으면 놓인 것들의 폭
  const whole = points.reduce<readonly number[]>((m, p) => (!m.length || p.at(-1)! - p[0]! > m.at(-1)! - m[0]! ? [p[0]!, p.at(-1)!] : m), []);
  if (whole.length) rule.run(whole.map((u) => at(u, 0)[0]), [said(whole, per, n).all], at(u0, floor)[1] + ROW * (chains.length + 1), 0);
  w.levels.forEach((l, c) => {
    const zs = [floor, ...l.flatMap((x) => [x.z0, x.z1]), ...(c || lay.ceiling === null ? [] : [lay.ceiling])].filter((v, i, a) => !i || v - a[i - 1]! > 0.05);
    rule.run(zs.map((z) => at(0, z)[1]), said(zs, per, n).texts, x0 - 3 - COLUMN * c, 1);
  });

  const wants = own.map((i) => {
    const b = boxes.get(i)!;
    const spots = [0.5, 0.3, 0.7, 0.15, 0.85].flatMap((s) => [0.5, 0.25, 0.75].map((t): V3 => { const [u, z] = [b.u0 + t * (b.u1 - b.u0), b.z0 + s * (b.z1 - b.z0)]; return [u * w.u[0] + (b.v1 + w.off) * w.n[0], u * w.u[1] + (b.v1 + w.off) * w.n[1], z]; }));
    const open = spots.filter((p) => !sight.covered([p[0] + 0.2 * w.n[0], p[1] + 0.2 * w.n[1], p[2]]));
    return { text: ask.names[i]!.text, at: (open.length ? open : spots.slice(0, 1)).map((p) => at(dot(p, w.u), p[2])), size: (ask.names[i]!.on ? 1e12 : 0) + (b.u1 - b.u0) * (b.z1 - b.z0) };
  });
  out.marks = placeMarks(wants, WORD, out.size[0], at(u0, floor)[1]).map((m) => ({ ...m, text: wants[m.of]!.text, on: ask.names[own[m.of]!]!.on }));
  return out;
}
const ORDER: readonly Chain['how'][] = ['floor', 'over', 'hung'];
const boxOn = (w: Wall, s: Spot, shape: Shape): Box => {
  const b = { ...s.box };
  // 옆 벽의 가구는 그 벽의 틀로 잰 상자를 갖고 있다
  [b.u0, b.u1, b.v0, b.v1] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let k = 0; k < shape.tris.length; k += 3) {
    const p = shape.tris.subarray(k, k + 3);
    const [u, v] = [dot(p, w.u), dot(p, w.n) - w.off];
    [b.u0, b.u1, b.v0, b.v1] = [Math.min(b.u0, u), Math.max(b.u1, u), Math.min(b.v0, v), Math.max(b.v1, v)];
  }
  return b;
};

/** 위에서 본 평면 */
export function* planLay(ask: LayAsk): Generator<void, Lay> {
  const { lay, room, n, per } = ask;
  const { walls, spots } = lay;
  const main = walls.reduce<Wall | null>((m, w) => (!m || w.spots.length > m.spots.length ? w : m), null);
  const X: V3 = main ? main.u : [1, 0, 0];
  const Y: V3 = main ? (main.n.map((v) => -v || 0) as V3) : [0, 1, 0];
  const seen = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  const grow = (a: ArrayLike<number>): void => { for (let k = 0; k < a.length; k += 3) { const [x, y] = [a[k]! * X[0] + a[k + 1]! * X[1], a[k]! * Y[0] + a[k + 1]! * Y[1]]; [seen.x0, seen.x1, seen.y0, seen.y1] = [Math.min(seen.x0, x), Math.max(seen.x1, x), Math.min(seen.y0, y), Math.max(seen.y1, y)]; } };
  for (const s of ask.shapes) grow(s.tris);
  // 가구에서 아주 먼 벽까지 넣으면 가구가 작아진다: 가구의 둘레에서 1.5 m까지
  const [a0, a1, b0, b1] = [seen.x0 - 1500, seen.x1 + 1500, seen.y0 - 1500, seen.y1 + 1500];
  grow(ask.edges);
  Object.assign(seen, { x0: Math.max(seen.x0, a0), x1: Math.min(seen.x1, a1), y0: Math.max(seen.y0, b0), y1: Math.min(seen.y1, b1) });
  const pad = 8;
  const scale = fit(Math.max((seen.x1 - seen.x0) / (room[0] - 2 * pad), (seen.y1 - seen.y0) / (room[1] - 2 * pad)));
  const out = empty([room[0], Math.min(room[1], (seen.y1 - seen.y0) / scale + 2 * pad)], scale);
  const left = (room[0] - (seen.x1 - seen.x0) / scale) / 2;
  const at = (x: number, y: number): [number, number] => [left + (x - seen.x0) / scale, pad + (seen.y1 - y) / scale];
  const push = (l: number[], [ax, ay]: P2, [bx, by]: P2): void => {
    // 잘라 낸 데 밖의 선은 그 끝까지만
    let [s, t] = [0, 1];
    for (const [p, d, lo, hi] of [[ax, bx - ax, seen.x0 - 1, seen.x1 + 1], [ay, by - ay, seen.y0 - 1, seen.y1 + 1]] as const) {
      if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return; continue; }
      const [q, r] = [(lo - p) / d, (hi - p) / d].sort((u, v) => u - v) as [number, number];
      [s, t] = [Math.max(s, q), Math.min(t, r)];
    }
    const [p, q] = [at(ax + s * (bx - ax), ay + s * (by - ay)), at(ax + t * (bx - ax), ay + t * (by - ay))];
    if (t > s) l.push(p[0], p[1], q[0], q[1]);
  };
  // 가구에 붙은 판과 얹은 상판은 그리지 않는다: 아래의 가구를 덮는다
  const units = spots.flatMap((s, i) => (s.thing.unit >= 0 ? [i] : []));
  const down = units.filter((i) => spots[i]!.how === 'floor');
  const up = units.filter((i) => spots[i]!.how !== 'floor');
  const low = yield* sightOf(joined(down.map((i) => ask.shapes[i]!)), [X, Y, Z]);
  for (const { a, b, hidden } of yield* low.own()) if (!hidden) push(out.dark, a, b);
  yield;
  for (const i of up) {
    const s = yield* sightOf(joined([ask.shapes[i]!]), [X, Y, Z]);
    for (const { a, b, hidden } of yield* s.own()) if (!hidden) push(out.dash, a, b);
  }
  for (const { a, b } of yield* low.of(ask.edges)) push(out.light, a, b);
  yield;

  const rule = new Rule(out);
  const flat = (p: V3): P2 => at(dot(p, X), dot(p, Y));
  const point = (w: Wall, u: number, v: number): V3 => [u * w.u[0] + (v + w.off) * w.n[0], u * w.u[1] + (v + w.off) * w.n[1], 0];
  const tag = (a: P2, b: P2, mm: number): void => {
    out.dims.push(a[0], a[1], b[0], b[1]);
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy) || 1;
    for (const p of [a, b]) out.dims.push(p[0] - (0.8 * (dx + dy)) / l, p[1] - (0.8 * (dy - dx)) / l, p[0] + (0.8 * (dx + dy)) / l, p[1] + (0.8 * (dy - dx)) / l);
    const { all } = said([0, mm], per, n);
    const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const upright = Math.abs(dy) > Math.abs(dx);
    const tries: P2[] = [1, -1].flatMap((s) => [0, 0.25, -0.25].map((t): P2 => (upright ? [mid[0] + s * (TALL / 2 + 0.7), mid[1] + t * dy] : [mid[0] + t * dx, mid[1] - s * (TALL / 2 + 0.6)])));
    if (!tries.some((p) => rule.put(p, all, upright ? 1 : 0))) out.lost++;
  };
  for (const [k, w] of walls.entries()) {
    const mid = w.real ? (w.span[0] + w.span[1]) / 2 : w.spots.reduce((s, i) => s + spots[i]!.box.u0 + spots[i]!.box.u1, 0) / Math.max(1, 2 * w.spots.length);
    // 보이는 데 안에서, 벽의 바로 뒤에
    const raw = flat(point(w, mid, 0));
    const back = [dot(w.n, X), dot(w.n, Y)] as const;
    const spot: P2 = [Math.min(out.size[0] - 4, Math.max(4, raw[0] - 5 * back[0])), Math.min(out.size[1] - 4, Math.max(4, raw[1] + 5 * back[1]))];
    out.words.push({ at: spot, tall: LETTER, text: ask.letter(k) });
    rule.words.add([spot[0] - 3, spot[1] - 3, spot[0] + 3, spot[1] + 3], true);
    // 앞으로 나온 깊이마다 하나
    const done: number[] = [];
    for (const i of w.spots) {
      const { box: b, thing } = spots[i]!;
      if (thing.unit < 0 || done.some((v) => Math.abs(v - b.v1) < 0.05)) continue;
      done.push(b.v1);
      // 위아래로 겹친 장의 깊이가 한 줄에 놓이지 않게 하나씩 비킨다
      const u = b.u0 + (0.85 - 0.18 * ((done.length - 1) % 4)) * (b.u1 - b.u0);
      tag(flat(point(w, u, 0)), flat(point(w, u, b.v1)), b.v1);
    }
  }
  for (const s of spots) {
    if (!s.away) continue;
    const { box: b, front } = s;
    const u: V3 = [-front[1], front[0], 0];
    const p = (x: number, v: number): P2 => flat([x * u[0] + v * front[0], x * u[1] + v * front[1], 0]);
    const [mu, mv] = [(b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2];
    const ways: readonly (readonly [P2, (d: number) => P2])[] = [[p(mu, b.v0), (d) => p(mu, b.v0 - d)], [p(mu, b.v1), (d) => p(mu, b.v1 + d)], [p(b.u0, mv), (d) => p(b.u0 - d, mv)], [p(b.u1, mv), (d) => p(b.u1 + d, mv)]];
    ways.forEach(([a, to], i) => { const d = s.away![i]; if (d) tag(a, to(d), d); });
  }
  const wants = units.map((i) => {
    const { tris } = ask.shapes[i]!;
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k < tris.length; k += 3) { const [x, y] = [dot(tris.subarray(k, k + 3), X), dot(tris.subarray(k, k + 3), Y)]; [b[0], b[1], b[2], b[3]] = [Math.min(b[0]!, x), Math.min(b[1]!, y), Math.max(b[2]!, x), Math.max(b[3]!, y)]; }
    const floor = spots[i]!.how === 'floor';
    return { text: ask.names[i]!.text, at: (floor ? [0.35, 0.5, 0.2] : [0.7, 0.5, 0.85]).flatMap((t) => [0.5, 0.3, 0.7].map((s) => at(b[0]! + s * (b[2]! - b[0]!), b[1]! + t * (b[3]! - b[1]!)))), size: (b[2]! - b[0]!) * (b[3]! - b[1]!) };
  });
  const taken = out.words.map(({ at: [x, y], text, tall, deg }): [number, number, number, number] => { const [a, c] = deg ? [tall, wideOf(text, tall)] : [wideOf(text, tall), tall]; return [x - a / 2, y - c / 2, a, c]; });
  out.marks = placeMarks(wants, WORD, out.size[0], out.size[1], taken).map((m) => ({ ...m, text: wants[m.of]!.text, on: true }));
  return out;
}

const g = (v: number): string => String(+v.toFixed(2));
const safe = (s: string): string => s.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);
/** 그림(mm). 글은 수와 번호, 앱의 말뿐이다(파일 글 없음) */
export function laySvg({ size: [w, tall], light, dark, dash, dims, words, marks }: Lay): string {
  const path = (l: readonly number[], cls: string): string => { let d = ''; for (let k = 0; k < l.length; k += 4) d += `M${g(l[k]!)} ${g(l[k + 1]!)}L${g(l[k + 2]!)} ${g(l[k + 3]!)}`; return d ? `<path class="${cls}" d="${d}"/>` : ''; };
  const lead = marks.flatMap((m) => (m.lead ? [m.x, m.y, m.lead[0], m.lead[1]] : []));
  const said = words.map(({ at: [x, y], tall: size, text, deg, left }) => `<text class="put-word" x="${g(x)}" y="${g(y + 0.36 * size)}" font-size="${size}"${deg ? ` transform="rotate(${deg} ${g(x)} ${g(y)})"` : ''}${left ? ' text-anchor="start"' : ''}>${safe(text)}</text>`);
  const box = marks.map((m) => `<g class="${m.on ? 'step-on' : 'step-off'}"><rect x="${g(m.x - m.w / 2)}" y="${g(m.y - m.h / 2)}" width="${g(m.w)}" height="${g(m.h)}" rx="${g(m.h / 2)}"/><text x="${g(m.x)}" y="${g(m.y + 0.36 * WORD)}" font-size="${WORD}">${safe(m.text)}</text></g>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g(w)} ${g(tall)}" width="${g(w)}mm" height="${g(tall)}mm" fill="none" stroke-linecap="round" font-family="system-ui, sans-serif" text-anchor="middle">${path(light, 'step-light')}${path(dash, 'put-dash')}${path(dark, 'put-dark')}${path(dims, 'put-dim')}${path(lead, 'step-lead')}${said.join('')}${box.join('')}</svg>`;
}

/** 609차: 그림들을 위에서부터 늘어놓은 실제 크기의 DXF. 종이의 mm에 저마다의 축척을 곱한다. file: 파일 단위 하나의 mm */
export function puttingDxf(all: readonly { name: string; lay: Lay }[], file: number): { loops: DxfLoop[]; texts: DxfText[]; size: At; dash: number } {
  const loops: DxfLoop[] = [];
  const texts: DxfText[] = [];
  const ks = all.map((x) => x.lay.scale / file);
  /** 그림마다 위에 이름의 줄 */
  const talls = all.map(({ lay }, i) => (lay.size[1] + 2.5 * LETTER) * ks[i]!);
  let base = talls.reduce((a, b) => a + b, 0);
  const tall = base;
  all.forEach(({ name, lay }, i) => {
    const k = ks[i]!;
    base -= talls[i]!;
    const from = base;
    const at = (x: number, y: number): At => [x * k, from + (lay.size[1] - y) * k];
    const line = (layer: string, a: At, b: At): void => { loops.push({ layer, segs: [{ kind: 'line', a, b }] }); };
    const cut = (l: readonly number[], layer: string): void => { for (let j = 0; j < l.length; j += 4) line(layer, at(l[j]!, l[j + 1]!), at(l[j + 2]!, l[j + 3]!)); };
    cut(lay.light, 'VISIBLE');
    cut(lay.dark, 'VISIBLE');
    cut(lay.dash, 'HIDDEN');
    cut(lay.dims, 'DIM');
    for (const { at: [x, y], tall: size, text, deg, left } of lay.words) texts.push(left ? { at: at(x, y + 0.35 * size), h: size * k, text } : { at: at(x, y), h: size * k, text, mid: true, ...(deg ? { turned: true } : {}) });
    for (const m of lay.marks) {
      if (m.lead) line('DIM', at(m.x, m.y), at(m.lead[0], m.lead[1]));
      const [l, r, t, b] = [m.x - m.w / 2, m.x + m.w / 2, m.y - m.h / 2, m.y + m.h / 2];
      ([[l, t, r, t], [r, t, r, b], [r, b, l, b], [l, b, l, t]] as const).forEach(([ax, ay, bx, by]) => line('DIM', at(ax, ay), at(bx, by)));
      texts.push({ at: at(m.x, m.y), h: WORD * k, text: m.text, mid: true });
    }
    texts.push({ at: at(0, -0.8 * LETTER), h: LETTER * k, text: name });
  });
  return { loops, texts, size: [all.reduce((m, { lay }, i) => Math.max(m, lay.size[0] * ks[i]!), 0), tall], dash: 1.6 * ks.reduce((m, k) => Math.max(m, k), 0) };
}
