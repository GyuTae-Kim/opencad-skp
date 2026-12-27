/**
 * 624차: 윤곽에서 공구의 반지름만큼 떨어진 길(순수 셈) — 라우터 프로그램(route.ts)이 공구의 가운데가 지날 줄을 낸다.
 *
 * - 받는 고리들은 공구가 다녀도 되는 데를 왼쪽에 두고 돈다: 파낼 자리의 둘레는 반시계, 가운데 남길 섬과 부품의 바깥은 시계. 그래서 길도 늘 벽을 오른쪽에 두고 돈다
 * - 토막마다 왼쪽으로 옮기고, 오른쪽으로 꺾인 데(벽의 볼록한 모서리)는 그 점을 가운데로 도는 호로 잇는다. 서로 만나는 데에서 모두 자른 다음, 어느 벽에서든 반지름보다 가까운 조각을 버리고 남은 것을 고리로 잇는다.
 *   왼쪽으로 꺾인 이웃끼리는 먼저 만나는 데까지 줄인다: 잘게 나눈 곡선에서는 남는 꼬리가 허용보다 짧아 가려지지 않는다
 * - 공구가 닿지 못해 남는 벽의 구간(lefts)도 준다. 한 귀에서 100°까지만 꺾인 것은 귀(corner)이고, 그보다 더 돌거나 볼록한 데가 섞인 것은 공구보다 좁은 자리다
 * - 고리로 잇지 못하면 null이다. 부르는 쪽이 짓지 않는다
 * - 일의 양: 토막의 수의 제곱(부품 하나의 윤곽마다. 상자가 겹치지 않는 짝은 건너뛴다)
 */
import type { P2 } from './dxf';
import { gap, type Part } from './outline';

/** 좌표를 0.0001 mm로 적은 것까지 봐줄 거리(mm)와, 이어진 것으로 볼 거리 */
const [NEAR, JOIN] = [5e-4, 4e-3];
/** 이보다 짧은 조각은 버린다 */
const CRUMB = 1e-3;
/** 귀 하나로 볼 가장 큰 꺾임(라디안) */
const CORNER = (100 * Math.PI) / 180;
/** 남는 구간으로 볼 가장 짧은 길이 */
const STRETCH = 0.05;

export const lengthOf = ({ a, b, round }: Part): number => (round ? round.r * Math.abs(round.sweep) : gap(a, b));
export const reversed = (l: readonly Part[]): Part[] => [...l].reverse().map(({ a, b, round }) => ({ a: b, b: a, ...(round ? { round: { ...round, sweep: 0 - round.sweep } } : {}) }));
/** 토막의 t(0 ~ 1)인 점 */
export function pointAt({ a, b, round }: Part, t: number): P2 {
  if (!round) return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  if (t === 0 || t === 1) return t ? b : a;
  const w = Math.atan2(a[1] - round.c[1], a[0] - round.c[0]) + round.sweep * t;
  return [round.c[0] + round.r * Math.cos(w), round.c[1] + round.r * Math.sin(w)];
}
/** 가는 쪽 */
export function headingAt(p: Part, t: number): P2 {
  const { a, b, round } = p;
  if (!round) { const l = gap(a, b) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }
  const q = pointAt(p, t);
  const s = Math.sign(round.sweep) / round.r;
  return [(round.c[1] - q[1]) * s, (q[0] - round.c[0]) * s];
}
/** 토막의 t0 ~ t1 */
export const between = (p: Part, t0: number, t1: number): Part => (t0 <= 0 && t1 >= 1 ? p : { a: pointAt(p, t0), b: pointAt(p, t1), ...(p.round ? { round: { ...p.round, sweep: p.round.sweep * (t1 - t0) } } : {}) });
/** 호 위에서 그 점의 t(호의 밖이면 0보다 작거나 1보다 크다) */
function turnAt({ a, round }: Part, [x, y]: P2): number {
  const { c, sweep } = round!;
  const s = Math.sign(sweep);
  let w = s * (Math.atan2(y - c[1], x - c[0]) - Math.atan2(a[1] - c[1], a[0] - c[0]));
  w -= 2 * Math.PI * Math.floor(w / (2 * Math.PI));
  const long = Math.abs(sweep);
  // 시작점의 바로 앞은 거의 한 바퀴로 나온다
  return (w > (long + 2 * Math.PI) / 2 ? w - 2 * Math.PI : w) / long;
}
const clamp = (t: number): number => Math.max(0, Math.min(1, t));
/** 토막에서 그 점에 가장 가까운 자리 */
export function nearestOn(p: Part, q: P2): { t: number; by: number } {
  const { a, b, round } = p;
  if (!round) {
    const [x, y] = [b[0] - a[0], b[1] - a[1]];
    const long = x * x + y * y;
    const t = long ? clamp(((q[0] - a[0]) * x + (q[1] - a[1]) * y) / long) : 0;
    return { t, by: Math.hypot(a[0] + x * t - q[0], a[1] + y * t - q[1]) };
  }
  const t = turnAt(p, q);
  if (t >= 0 && t <= 1) return { t, by: Math.abs(gap(q, round.c) - round.r) };
  const [d0, d1] = [gap(q, a), gap(q, b)];
  return d0 < d1 ? { t: 0, by: d0 } : { t: 1, by: d1 };
}
type Box = [x0: number, y0: number, x1: number, y1: number];
export function boxOfPart({ a, b, round }: Part): Box {
  if (round) { const { c, r } = round; return [c[0] - r, c[1] - r, c[0] + r, c[1] + r]; }
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}
const apart = (p: Box, q: Box, by: number): boolean => p[0] > q[2] + by || q[0] > p[2] + by || p[1] > q[3] + by || q[1] > p[3] + by;
export const boxOfAll = (l: readonly Box[]): Box => l.reduce<Box>((m, b) => [Math.min(m[0], b[0]), Math.min(m[1], b[1]), Math.max(m[2], b[2]), Math.max(m[3], b[3])], [Infinity, Infinity, -Infinity, -Infinity]);
/** 고리들까지의 거리. within: 이보다 먼 것은 보지 않는다(없으면 within을 준다) */
export function distance(l: readonly Part[], boxes: readonly Box[], [x, y]: P2, within: number): number {
  let best = within;
  for (let i = 0; i < l.length; i++) {
    const b = boxes[i]!;
    if (b[0] - x > best || x - b[2] > best || b[1] - y > best || y - b[3] > best) continue;
    const { by } = nearestOn(l[i]!, [x, y]);
    if (by < best) best = by;
  }
  return best;
}

/** 두 토막이 만나는 데: 저마다의 t */
function crossings(p: Part, q: Part): [number, number][] {
  const out: [number, number][] = [];
  const put = (v: P2): void => {
    const [s, t] = [p, q].map((x) => { if (x.round) return turnAt(x, v); const [ux, uy] = headingAt(x, 0); return ((v[0] - x.a[0]) * ux + (v[1] - x.a[1]) * uy) / gap(x.a, x.b); }) as [number, number];
    const [es, et] = [1e-7 + 1e-7 / lengthOf(p), 1e-7 + 1e-7 / lengthOf(q)];
    if (s > -es && s < 1 + es && t > -et && t < 1 + et) out.push([clamp(s), clamp(t)]);
  };
  if (!p.round && !q.round) {
    const [px, py, qx, qy] = [p.b[0] - p.a[0], p.b[1] - p.a[1], q.b[0] - q.a[0], q.b[1] - q.a[1]];
    const d = px * qy - py * qx;
    if (Math.abs(d) < 1e-9 * Math.hypot(px, py) * Math.hypot(qx, qy)) return out;
    const t = ((q.a[0] - p.a[0]) * qy - (q.a[1] - p.a[1]) * qx) / d;
    put([p.a[0] + px * t, p.a[1] + py * t]);
    return out;
  }
  if (p.round && q.round) {
    const [[c, r], [d, s]] = [[p.round.c, p.round.r], [q.round.c, q.round.r]] as [[P2, number], [P2, number]];
    const far = gap(c, d);
    if (far < 1e-9 || far > r + s || far < Math.abs(r - s)) return out;
    const k = (far * far + r * r - s * s) / (2 * far);
    const high = Math.sqrt(Math.max(0, r * r - k * k));
    const [ux, uy] = [(d[0] - c[0]) / far, (d[1] - c[1]) / far];
    for (const w of high < 1e-9 ? [0] : [high, -high]) put([c[0] + k * ux - w * uy, c[1] + k * uy + w * ux]);
    return out;
  }
  const [line, arc] = p.round ? [q, p] : [p, q];
  const long = gap(line.a, line.b);
  const [ux, uy] = [(line.b[0] - line.a[0]) / long, (line.b[1] - line.a[1]) / long];
  const { c, r } = arc.round!;
  const k = (c[0] - line.a[0]) * ux + (c[1] - line.a[1]) * uy;
  const off = Math.abs((c[0] - line.a[0]) * uy - (c[1] - line.a[1]) * ux);
  if (off > r) return out;
  const w = Math.sqrt(Math.max(0, r * r - off * off));
  for (const v of w < 1e-9 ? [k] : [k - w, k + w]) put([line.a[0] + ux * v, line.a[1] + uy * v]);
  return out;
}

/** 공구가 닿지 못해 남는 벽. at: 가장 깊이 남는 점, from: 거기에 가장 가까이 간 공구의 가운데, by: 남는 두께 */
export interface Left {
  ring: number;
  /** 그 구간에 든 토막들(고리에서의 차례) */
  parts: number[];
  corner: boolean;
  at: P2;
  from: P2;
  by: number;
}
export interface Offset {
  loops: Part[][];
  lefts: Left[];
}
export function offsetOf(rings: readonly (readonly Part[])[], r: number): Offset | null {
  const flat: { part: Part; ring: number; k: number }[] = rings.flatMap((l, ring) => l.map((part, k) => ({ part, ring, k })));
  const walls = flat.map((x) => x.part);
  const boxes = walls.map(boxOfPart);
  // ── 토막마다 옮긴 것과, 볼록한 모서리의 호 ──
  /** on: 어느 벽에서 온 것인가(모서리의 호면 -1). 옮긴 것의 t는 벽의 t와 같다 */
  interface Raw { part: Part; on: number; t0: number; t1: number }
  const raws: Raw[] = [];
  let base = 0;
  for (const l of rings) {
    const own: (Raw | null)[] = l.map((p, k) => {
      const on = base + k;
      if (p.round) {
        const { c, r: was, sweep } = p.round;
        const now = was - Math.sign(sweep) * r;
        if (now < CRUMB) return null;
        const to = (v: P2): P2 => [c[0] + ((v[0] - c[0]) * now) / was, c[1] + ((v[1] - c[1]) * now) / was];
        return { part: { a: to(p.a), b: to(p.b), round: { c, r: now, sweep } }, on, t0: 0, t1: 1 };
      }
      const [x, y] = headingAt(p, 0);
      const to = (v: P2): P2 => [v[0] - y * r, v[1] + x * r];
      return { part: { a: to(p.a), b: to(p.b) }, on, t0: 0, t1: 1 };
    });
    const n = l.length;
    /** 이웃과 만나는 데(왼쪽으로 꺾인 데만) */
    const ends = own.map((): [number | null, number | null] => [null, null]);
    const joints: Raw[] = [];
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n;
      if (n === 1 && l[0]!.round && Math.abs(Math.abs(l[0]!.round.sweep) - 2 * Math.PI) < 1e-9) break;
      const [d, e] = [headingAt(l[k]!, 1), headingAt(l[j]!, 0)];
      const by = Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1]);
      if (by < -1e-7) {
        const c = l[k]!.b;
        const [a, b]: [P2, P2] = [[c[0] - d[1] * r, c[1] + d[0] * r], [c[0] - e[1] * r, c[1] + e[0] * r]];
        joints.push({ part: { a, b, round: { c, r, sweep: by } }, on: -1, t0: 0, t1: 1 });
      } else if (by > 1e-7 && own[k] && own[j] && j !== k) {
        const hit = crossings(own[k]!.part, own[j]!.part).sort((p, q) => q[0] - q[1] - (p[0] - p[1]))[0];
        if (hit) [ends[k]![1], ends[j]![0]] = hit;
      }
    }
    // 두 끝이 엇갈린 토막은 통째로 없다. 그 이웃은 줄이지 않고 아래에서 가린다. 두 끝이 한 점이면(폭이 공구와 꼭 같은 홈의 끝) 이웃끼리 거기서 만나니 줄인 채로 둔다
    own.forEach((x, k) => {
      const [p, q] = [ends[k]![0] ?? 0, ends[k]![1] ?? 1];
      if (!x || (q - p) * lengthOf(x.part) > CRUMB) return;
      own[k] = null;
      if ((q - p) * lengthOf(x.part) > -CRUMB) return;
      ends[(k + n - 1) % n]![1] = null;
      ends[(k + 1) % n]![0] = null;
    });
    own.forEach((x, k) => { if (x) raws.push({ ...x, t0: ends[k]![0] ?? 0, t1: ends[k]![1] ?? 1 }); });
    for (const x of joints) raws.push(x);
    base += n;
  }
  // ── 서로 만나는 데에서 자르고, 벽에 가까운 조각을 버린다 ──
  const cuts = raws.map((x) => [x.t0, x.t1]);
  const around = raws.map((x) => boxOfPart(x.part));
  for (let i = 0; i < raws.length; i++) for (let j = i + 1; j < raws.length; j++) {
    if (apart(around[i]!, around[j]!, 1e-6)) continue;
    for (const [s, t] of crossings(raws[i]!.part, raws[j]!.part)) { cuts[i]!.push(s); cuts[j]!.push(t); }
  }
  const kept: { part: Part; on: number; t0: number; t1: number }[] = [];
  raws.forEach((x, i) => {
    const l = cuts[i]!.filter((t) => t >= x.t0 && t <= x.t1).sort((a, b) => a - b);
    const long = lengthOf(x.part);
    let from = l[0]!;
    for (const t of l.slice(1)) {
      if ((t - from) * long < CRUMB) continue;
      if (distance(walls, boxes, pointAt(x.part, (from + t) / 2), r) >= r - NEAR) kept.push({ part: between(x.part, from, t), on: x.on, t0: from, t1: t });
      from = t;
    }
  });
  // ── 고리로 ──
  const loops: Part[][] = [];
  const used = kept.map(() => false);
  /** 시작점을 칸에 나눠 담는다 */
  const cell = (v: number): number => Math.floor(v / (4 * JOIN));
  const starts = new Map<string, number[]>();
  kept.forEach(({ part: { a } }, i) => { const id = `${cell(a[0])} ${cell(a[1])}`; starts.set(id, [...(starts.get(id) ?? []), i]); });
  const next = (p: P2): number => { let [best, by] = [-1, JOIN]; for (let x = -1; x < 2; x++) for (let y = -1; y < 2; y++) for (const i of starts.get(`${cell(p[0]) + x} ${cell(p[1]) + y}`) ?? []) { const d = gap(kept[i]!.part.a, p); if (!used[i] && d < by) [best, by] = [i, d]; } return best; };
  for (let i = 0; i < kept.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const own = [kept[i]!.part];
    for (;;) {
      const end = own.at(-1)!.b;
      const k = next(end);
      const back = gap(end, own[0]!.a);
      if (back < JOIN && (k < 0 || gap(kept[k]!.part.a, end) >= back)) break;
      if (k < 0) return null;
      used[k] = true;
      own.push(kept[k]!.part);
    }
    // 이은 데의 틈은 곧은 토막의 끝을 옮겨 없앤다. 호는 그대로 두고 틈이 남으면 짧은 줄로 잇는다
    const out: Part[] = [];
    own.forEach((p, q) => {
      const to = own[(q + 1) % own.length]!;
      out.push(p.round ? p : { a: p.a, b: to.a });
      if (p.round && gap(p.b, to.a) > 1e-9) out.push({ a: p.b, b: to.a });
    });
    loops.push(straight(out.filter((p) => p.round || gap(p.a, p.b) > 1e-9)));
  }
  // 벽을 파고드는 길은 주지 않는다: 토막마다 여러 점을 다시 잰다
  for (const l of loops) for (const p of l) for (const t of [0, 0.02, 0.25, 0.5, 0.75, 0.98, 1]) if (distance(walls, boxes, pointAt(p, t), r) < r - 2 * JOIN) return null;
  // ── 닿지 못한 벽 ──
  const met: [number, number][][] = walls.map(() => []);
  for (const { on, t0, t1 } of kept) if (on >= 0) met[on]!.push([t0, t1]);
  const lefts: Left[] = [];
  const path = loops.flat();
  const [onPath, pathBox] = [path, path.map(boxOfPart)];
  base = 0;
  rings.forEach((l, ring) => {
    /** 닿지 못한 구간들(고리의 차례) */
    const holes: { k: number; t0: number; t1: number }[] = [];
    l.forEach((p, k) => {
      let from = 0;
      const long = lengthOf(p);
      for (const [a, b] of met[base + k]!.sort((x, y) => x[0] - y[0])) { if ((a - from) * long > CRUMB) holes.push({ k, t0: from, t1: a }); from = Math.max(from, b); }
      if ((1 - from) * long > CRUMB) holes.push({ k, t0: from, t1: 1 });
    });
    base += l.length;
    const runs: (typeof holes)[] = [];
    for (const x of holes) { const last = runs.at(-1)?.at(-1); if (last && x.t0 === 0 && last.t1 === 1 && x.k === last.k + 1) runs.at(-1)!.push(x); else runs.push([x]); }
    const [a, z] = [runs[0], runs.at(-1)];
    if (runs.length > 1 && a![0]!.k === 0 && a![0]!.t0 === 0 && z!.at(-1)!.k === l.length - 1 && z!.at(-1)!.t1 === 1) runs[0] = [...runs.pop()!, ...a!];
    for (const run of runs) {
      if (run.reduce((s, x) => s + (x.t1 - x.t0) * lengthOf(l[x.k]!), 0) < STRETCH) continue;
      // 꺾인 만큼: 왼쪽(오목한 귀)과 오른쪽
      let [left, right] = [0, 0];
      const add = (by: number): void => { if (by > 0) left += by; else right -= by; };
      run.forEach((x, i) => { const p = l[x.k]!; if (p.round) add(p.round.sweep * (x.t1 - x.t0)); const to = run[i + 1]; if (to) { const [d, e] = [headingAt(p, 1), headingAt(l[to.k]!, 0)]; add(Math.atan2(d[0] * e[1] - d[1] * e[0], d[0] * e[0] + d[1] * e[1])); } });
      let worst = { at: l[run[0]!.k]!.a, by: -1 };
      for (const x of run) for (const t of [x.t0, (x.t0 + x.t1) / 2, x.t1]) { const at = pointAt(l[x.k]!, t); const by = path.length ? distance(onPath, pathBox, at, 1e6) : 1e6; if (by > worst.by) worst = { at, by }; }
      let [from, by]: [P2, number] = [worst.at, Infinity];
      for (const p of path) { const got = nearestOn(p, worst.at); if (got.by < by) [from, by] = [pointAt(p, got.t), got.by]; }
      if (by - r <= 0.01) continue;
      lefts.push({ ring, parts: run.map((x) => x.k), corner: path.length > 0 && right < 1e-3 && left <= CORNER, at: worst.at, from, by: path.length ? by - r : Infinity });
    }
  });
  return { loops, lefts };
}
/** 한 줄로 이어진 곧은 토막들을 하나로 */
function straight(l: readonly Part[]): Part[] {
  const same = (p: Part, q: Part): boolean => { if (p.round || q.round) return false; const [d, e] = [headingAt(p, 0), headingAt(q, 0)]; return Math.abs(d[0] * e[1] - d[1] * e[0]) * Math.min(lengthOf(p), lengthOf(q)) < 1e-6 && d[0] * e[0] + d[1] * e[1] > 0; };
  const out: Part[] = [];
  for (const p of l) { const last = out.at(-1); if (last && same(last, p)) out[out.length - 1] = { a: last.a, b: p.b }; else out.push(p); }
  if (out.length > 2 && same(out.at(-1)!, out[0]!)) out[0] = { a: out.pop()!.a, b: out[0]!.b };
  return out;
}
/** 고리의 넓이(호의 활꼴까지, 반시계면 +) */
export const areaOf = (parts: readonly Part[]): number => parts.reduce((s, { a, b, round }) => s + (a[0] * b[1] - a[1] * b[0]) / 2 + (round ? (round.r ** 2 * (round.sweep - Math.sin(round.sweep))) / 2 : 0), 0);
/** 점이 고리의 안에 있나(호까지) */
export function inside(parts: readonly Part[], [x, at]: P2): boolean {
  let odd = false;
  // 꼭짓점의 높이와 꼭 같으면 줄과 호가 저마다 달리 센다
  const y = at + 1.7e-7;
  for (const p of parts) {
    const { a, b, round } = p;
    if (!round) { if (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1])) odd = !odd; continue; }
    // 호는 점의 오른쪽으로 가는 줄과 만나는 데를 바로 센다
    const { c, r } = round;
    const high = y - c[1];
    if (Math.abs(high) >= r) continue;
    const w = Math.sqrt(r * r - high * high);
    for (const v of [c[0] - w, c[0] + w]) { if (v <= x) continue; const t = turnAt(p, [v, y]); if (t >= 0 && t < 1) odd = !odd; }
  }
  return odd;
}
