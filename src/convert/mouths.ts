/**
 * 586차: 넓은 면에 곧게 판 것의 입구(고리) → 지름이나 길이와 폭(순수 셈). 워커가 판을 읽을 때(mills.ts)와, 화면이 엣지 테이프만큼 줄어든 고리를 다시 잴 때(sidecuts.ts) 같은 자를 쓴다.
 *
 * - 놓인 각과 상관없이 고리의 꼴로 읽는다: 원, 나란한 두 줄과 두 끝(곧은 끝 · 비스듬히 잘린 끝 · 반원 · 둥근 모퉁이). 폭은 두 줄의 사이, 길이는 가운데 줄에서 잰다(비스듬한 끝까지 간 V홈과 같다 — 584차)
 * - 그 밖의 꼴(서로 이어진 홈, 한쪽으로 좁아지는 것)은 odd로 두고 두른 네모만 적는다. 길이를 짐작하지 않는다
 * - 같은 깊이로 이어진 네모난 홈들(뒤판 홈과 선반 홈이 만난 옆판 — stripsOf)은 서로 직각인 띠들로 빈틈없이 덮이고 나란한 띠끼리 옆으로 붙지 않을 때만 띠마다의 길이와 폭으로 가른다.
 *   다른 띠의 먼 벽에서 멈춘 끝은 두 가운데 줄이 만나는 점까지다(V홈과 같은 자 — 585차)
 * - 셈의 양: 토막 수에 비례한다(토막이 열둘을 넘으면 네모도 띠도 아니다). 이어진 홈은 변마다 지나는 줄의 수만큼 더 든다
 */
import type { PlateMill } from '../app/protocol';
import type { P2 } from './dxf';
import { gap, guessRounds, type Part, reachOf } from './outline';

/** 입구의 크기(고리의 단위)와, 띠이면 두 끝의 가운데, 둥근 것이면 가운데(588차 — 가공 도면의 자리) */
export type Mouth = Pick<PlateMill, 'd' | 'len' | 'wide' | 'round' | 'corner' | 'odd'> & { ends?: [P2, P2]; c?: P2 };
const cross = (a: P2, b: P2): number => a[0] * b[1] - a[1] * b[0];
const dot = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];
const less = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
/** 네모나 띠의 고리가 가질 수 있는 가장 많은 토막 */
const MOST = 12;

/** 한 줄로 이어진 곧은 토막은 하나로 */
function straight(parts: readonly Part[], near: number): Part[] {
  const out: Part[] = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && joined(last, p, near)) out[out.length - 1] = { a: last.a, b: p.b };
    else out.push(p);
  }
  if (out.length > 2 && joined(out[out.length - 1]!, out[0]!, near)) out[0] = { a: out.pop()!.a, b: out[0]!.b };
  return out;
}
function joined(p: Part, q: Part, near: number): boolean {
  if (p.round || q.round || dot(less(p.b, p.a), less(q.b, q.a)) <= 0) return false;
  return Math.abs(cross(less(q.b, p.a), less(p.b, p.a))) <= (near / 4) * gap(p.a, q.b);
}

/** 고리 하나의 꼴. near: 같은 자리로 볼 거리 */
export function sizeOf(ring: readonly Part[], near: number): Mouth {
  const [x0, y0, x1, y1] = reachOf([{ layer: '', parts: [...ring] }]);
  const odd = (): Mouth => ({ odd: true, len: Math.max(x1 - x0, y1 - y0), wide: Math.min(x1 - x0, y1 - y0) });
  if (ring.length === 1 && ring[0]!.round) return { d: 2 * ring[0]!.round.r, c: ring[0]!.round.c };
  const parts = ring.length > 4 * MOST ? ring : straight(ring, near);
  const n = parts.length;
  if (n < 3 || n > MOST) return odd();
  const way = Math.sign(parts.reduce((s, { a, b, round }) => s + cross(a, b) / 2 + (round ? (round.r ** 2 * (round.sweep - Math.sin(round.sweep))) / 2 : 0), 0));
  const quarter = ({ round }: Part): boolean => !!round && Math.abs(round.sweep * way - Math.PI / 2) < 0.05;
  let best: (Mouth & { len: number; wide: number }) | null = null;
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j < n; j++) {
      const [p, q] = [parts[i]!, parts[j]!];
      if (p.round || q.round) continue;
      const long = gap(p.a, p.b);
      const e: P2 = [(p.b[0] - p.a[0]) / long, (p.b[1] - p.a[1]) / long];
      const [w0, w1] = [cross(e, less(q.a, p.a)) * way, cross(e, less(q.b, p.a)) * way];
      const wide = (w0 + w1) / 2;
      if (dot(e, less(q.b, q.a)) >= 0 || Math.abs(w0 - w1) > near || wide <= near) continue;
      const at = (v: P2): number => dot(e, less(v, p.a));
      const corners: number[] = [];
      let rounds = 0;
      /** 두 줄 사이의 토막들이 끝 하나인가: 그 끝의 자리(가운데 줄에서). ahead: 나아가는 쪽의 끝 */
      const end = (l: readonly Part[], ahead: 1 | -1): number | null => {
        const [first, last] = [l[0], l[l.length - 1]];
        if (!first || !last) return null;
        if (l.length === 1 && first.round) {
          const { c, r, sweep } = first.round;
          if (Math.abs(sweep * way - Math.PI) > 0.05 || Math.abs(2 * r - wide) > 2 * near) return null;
          rounds++;
          return at(c) + ahead * r;
        }
        const flat = l.filter((x) => !x.round);
        const bends = l.filter((x) => x.round);
        if (flat.length !== 1 || l.length > 3 || (l.length === 3 && !!l[1]!.round) || !bends.every(quarter)) return null;
        // 모퉁이가 둥글면 끝은 두 줄에 직각이다
        if (bends.length && Math.abs(at(flat[0]!.a) - at(flat[0]!.b)) > near) return null;
        for (const x of bends) corners.push(x.round!.r);
        return (at(flat[0]!.a) + at(flat[0]!.b)) / 2;
      };
      const [to, from] = [end(parts.slice(i + 1, j), 1), end([...parts.slice(j + 1), ...parts.slice(0, i)], -1)];
      if (to === null || from === null) continue;
      const len = to - from;
      const r = corners.reduce((m, v) => Math.max(m, v), 0);
      if (len < wide - near || corners.some((v) => r - v > 2 * near) || (best && len / wide <= best.len / best.wide)) continue;
      const mid = (t: number): P2 => [p.a[0] + e[0] * t - (e[1] * way * wide) / 2, p.a[1] + e[1] * t + (e[0] * way * wide) / 2];
      best = { len, wide, ends: [mid(from), mid(to)], ...(rounds ? { round: rounds as 1 | 2 } : {}), ...(corners.length ? { corner: { r, ...(corners.length < 4 ? { some: corners.length as 1 | 2 | 3 } : {}) } } : {}) };
    }
  return best ?? odd();
}

/** 곡선으로 적히지 않은 다각형도 원으로 그렸던 것이 분명하면 원으로 보고(두 판 견주기 · 붙는 자리와 같다) 잰다. mm: 고리의 단위 하나의 mm */
export function readMouth(parts: readonly Part[], mm: number, tol: number): Mouth {
  const copy = { layer: '', parts: [...parts] };
  guessRounds([copy], mm, Math.max(0.03 / mm, tol));
  const got = sizeOf(copy.parts, Math.max(4 * tol, 0.05 / mm));
  if (!got.odd) return got;
  // 588차: 두른 네모는 받은 고리에서 잰다(원으로 본 호는 다각형의 점보다 조금 밖으로 나간다)
  const [x0, y0, x1, y1] = reachOf([{ layer: '', parts: [...parts] }]);
  return { ...got, len: Math.max(x1 - x0, y1 - y0), wide: Math.min(x1 - x0, y1 - y0) };
}
/** mm로. mm: 고리의 단위 하나의 mm */
export function mouthRow({ d, len, wide, corner, round, odd }: Mouth, mm: number): Pick<PlateMill, 'd' | 'len' | 'wide' | 'round' | 'corner' | 'odd'> {
  const n = (v: number): number => Number((v * mm).toFixed(3));
  return { ...(d === undefined ? {} : { d: n(d) }), ...(len === undefined ? {} : { len: n(len), wide: n(wide!) }), ...(round ? { round } : {}), ...(corner ? { corner: { ...corner, r: n(corner.r) } } : {}), ...(odd ? { odd } : {}) };
}

/** 띠로 볼 길이와 폭의 비. 화면이 홈으로 보는 것과 같다(app/worksum.ts) */
export const LONG = 3;
/** 띠 하나: 길이 쪽의 칸 [a, b)와 폭 쪽의 칸 [lo, hi) */
interface Strip {
  a: number;
  b: number;
  lo: number;
  hi: number;
}
/** 가까운 값은 하나로 모은 눈금과, 값 → 눈금의 번호 */
function ticks(values: readonly number[], near: number): { at: number[]; no: (v: number) => number } {
  const at: number[] = [];
  for (const v of [...values].sort((x, y) => x - y)) if (!at.length || v - at[at.length - 1]! > near) at.push(v);
  return { at, no: (v) => { let [lo, hi] = [0, at.length - 1]; while (lo < hi) { const k = (lo + hi + 1) >> 1; if (at[k]! <= v + 1e-9) lo = k; else hi = k - 1; } return lo; } };
}
/** 눈금의 줄(lo~hi)마다 안쪽의 칸을 이은 네모들. walls: 줄을 가로지르는 변(자리와, 지나는 줄) */
function bars(walls: readonly (readonly [at: number, lo: number, hi: number])[], rows: number): Strip[] {
  const by = Array.from({ length: rows }, (): number[] => []);
  for (const [at, lo, hi] of walls) for (let k = lo; k < hi; k++) by[k]!.push(at);
  const out: Strip[] = [];
  let last = new Map<string, Strip>();
  by.forEach((l, row) => {
    l.sort((x, y) => x - y);
    const now = new Map<string, Strip>();
    for (let k = 0; k + 1 < l.length; k += 2) {
      const key = `${l[k]},${l[k + 1]}`;
      const had = last.get(key);
      if (had) had.hi = row + 1;
      else out.push({ a: l[k]!, b: l[k + 1]!, lo: row, hi: row + 1 });
      now.set(key, had ?? out[out.length - 1]!);
    }
    last = now;
  });
  return out;
}
/** 이어진 네모난 홈들(바깥 고리와 섬의 고리)을 서로 직각인 띠로. 하나로 가를 수 없으면 null. ends(588차): 파낸 데까지의 두 끝(가운데 줄에서 — len보다 만난 홈의 폭의 반만큼 길다) */
export function stripsOf(loops: readonly (readonly Part[])[], near: number): { len: number; wide: number; ends: [P2, P2] }[] | null {
  const lines = loops.flat();
  const lead = lines[0];
  if (!lead || lines.some((p) => p.round)) return null;
  const l = gap(lead.a, lead.b);
  const e: P2 = [(lead.b[0] - lead.a[0]) / l, (lead.b[1] - lead.a[1]) / l];
  const to = (p: P2): P2 => [dot(p, e), cross(e, p)];
  const edges = lines.map(({ a, b }) => [to(a), to(b)] as const);
  if (edges.some(([p, q]) => Math.min(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1])) > near)) return null;
  const [u, v] = [0, 1].map((k) => ticks(edges.flatMap(([p, q]) => [p[k]!, q[k]!]), near)) as [ReturnType<typeof ticks>, ReturnType<typeof ticks>];
  /** along: 0이면 u를 따라 누운 띠 */
  const strips = (along: 0 | 1): { all: Strip[]; long: Strip[] } => {
    const [run, side] = along ? [v, u] : [u, v];
    const walls = edges.flatMap(([p, q]) => {
      const [lo, hi] = [side.no(p[1 - along]!), side.no(q[1 - along]!)].sort((x, y) => x - y) as [number, number];
      return lo < hi && run.no(p[along]!) === run.no(q[along]!) ? [[run.no(p[along]!), lo, hi] as const] : [];
    });
    const all = bars(walls, side.at.length - 1);
    return { all, long: all.filter((x) => run.at[x.b]! - run.at[x.a]! >= LONG * (side.at[x.hi]! - side.at[x.lo]!) - near) };
  };
  const [flat, tall] = [strips(0), strips(1)];
  if (flat.long.length + tall.long.length < 2) return null;
  // 나란한 띠가 옆으로 붙었으면 폭이 바뀌는 자리다
  for (const { long } of [flat, tall]) {
    const from = new Map<number, Strip[]>();
    for (const x of long) from.set(x.lo, [...(from.get(x.lo) ?? []), x]);
    if (long.some((x) => from.get(x.hi)?.some((y) => y.a < x.b && x.a < y.b))) return null;
  }
  const size = (x: Strip, along: 0 | 1): [number, number] => { const [run, side] = along ? [v, u] : [u, v]; return [run.at[x.b]! - run.at[x.a]!, side.at[x.hi]! - side.at[x.lo]!]; };
  const area = (l: readonly Strip[], along: 0 | 1): number => l.reduce((s, x) => { const [p, q] = size(x, along); return s + p * q; }, 0);
  // 띠들이 빈틈없이 덮나: 누운 것끼리, 선 것끼리는 겹치지 않으므로 엇갈린 네모만 한 번 뺀다
  let both = 0;
  /** 띠의 두 끝에서 직각인 띠의 먼 벽까지 간 만큼 */
  const short = new Map<Strip, number>();
  for (const x of flat.long)
    for (const y of tall.long) {
      const [w, h] = [Math.min(x.b, y.hi) - Math.max(x.a, y.lo), Math.min(x.hi, y.b) - Math.max(x.lo, y.a)];
      if (w <= 0 || h <= 0) continue;
      // 엇갈린 자리는 두 띠의 폭이 모두 드는 네모다
      if (w < y.hi - y.lo || h < x.hi - x.lo) return null;
      const [a, b] = [size(x, 0)[1], size(y, 1)[1]];
      both += a * b;
      if (x.a === y.lo || x.b === y.hi) short.set(x, (short.get(x) ?? 0) + b / 2);
      if (y.a === x.lo || y.b === x.hi) short.set(y, (short.get(y) ?? 0) + a / 2);
    }
  const whole = area(flat.all, 0);
  if (Math.abs(area(flat.long, 0) + area(tall.long, 1) - both - whole) > 1e-6 * whole) return null;
  const back = (p: number, q: number): P2 => [e[0] * p - e[1] * q, e[1] * p + e[0] * q];
  return ([0, 1] as const).flatMap((along) => (along ? tall : flat).long.map((x) => {
    const [len, wide] = size(x, along);
    const [run, side] = along ? [v, u] : [u, v];
    const mid = (side.at[x.lo]! + side.at[x.hi]!) / 2;
    const end = (k: number): P2 => (along ? back(mid, run.at[k]!) : back(run.at[k]!, mid));
    return { len: len - (short.get(x) ?? 0), wide, ends: [end(x.a), end(x.b)] };
  }));
}
/** 이어진 홈들을 mm로 */
export function runRows(loops: readonly (readonly Part[])[], mm: number, tol: number): { len: number; wide: number }[] | null {
  const n = (v: number): number => Number((v * mm).toFixed(3));
  return stripsOf(loops, Math.max(4 * tol, 0.05 / mm))?.map(({ len, wide }) => ({ len: n(len), wide: n(wide) })) ?? null;
}
