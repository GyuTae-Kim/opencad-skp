/**
 * 581차: 비스듬히 자른 각재와 가진 토막을 원재에 놓는 배치의 자. 앱의 셈(src/convert/sawing.ts)을 쓰지 않는다.
 *
 * - 부재를 단면의 네 모퉁이에서 잰 두 끝의 자리로 두고, 돌려서 만들 수 있는 자세를 모두 짓는다(거울은 없다)
 * - 이웃한 둘의 거리는 네 모퉁이마다 두꺼운 쪽의 톱날만큼 떨어지는 가장 작은 값이다. 돌리지 못하는 것은 전처럼 가장 긴 데끼리 뗀다
 * - best는 모든 차례와 자세, 모든 나누기를 해 본다(부재 여덟까지)
 */
import type { PlateMiters, PlateRow } from '../src/app/protocol';
import type { BarLot } from '../src/convert/lengths';

export type SawRow = Pick<PlateRow, 'bar' | 'size' | 'mats' | 'count' | 'miters'>;
export interface SawCase { rows: SawRow[]; stock: number; kerf: number; scraps: { long: number; n: number }[]; section: [number, number] }
/** 두 끝의 자리: 모퉁이(위아래 · 앞뒤)마다 */
interface Pose { row: number; long: number; l: number[]; r: number[]; fixed: boolean }
const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]] as const;
const close = (a: number, b: number, e = 0.03): boolean => Math.abs(a - b) <= e;

function poses({ size: [long, W, T], miters }: SawRow, row: number, [A, B]: readonly [number, number]): Pose[] {
  const out = new Map<string, Pose>();
  const end = (e: 0 | 1, y: number, z: number): number =>
    (miters?.ends[e] ?? []).reduce((x, { short, by }) => x + (e ? -by : by) * (short === 2 ? y + 0.5 : short === 3 ? 0.5 - y : short === 4 ? z + 0.5 : 0.5 - z), e ? long : 0);
  const stiff = !!miters?.fixed && miters.fixed !== 'both';
  for (const s of [1, -1]) for (const [a, b] of [[1, 0], [0, 1], [-1, 0], [0, -1]] as const) {
    if (A - B > 0.1 && (a === 0) !== W < T) continue;
    if (stiff && (s < 0 || (a !== 1 && !(a === 0)))) continue;
    const [l, r] = [[] as number[], [] as number[]];
    for (const [u, v] of CORNERS) {
      const [y, z] = [a * u - b * s * v, b * u + a * s * v];
      const [x0, x1] = [end(0, y, z), end(1, y, z)];
      l.push(s > 0 ? x0 : long - x1);
      r.push(s > 0 ? x1 : long - x0);
    }
    out.set([...l, ...r].map((v) => v.toFixed(2)).join(), { row, long, l, r, fixed: !!miters?.fixed });
  }
  return [...out.values()];
}
/** 톱날을 길이로: 면의 기울기만큼 두껍다 */
const thick = (e: readonly number[], [A, B]: readonly [number, number], kerf: number): number => kerf * Math.hypot(1, (e[1]! - e[0]!) / A, (e[3]! - e[0]!) / B);
const apart = (a: Pick<Pose, 'r' | 'fixed'>, b: Pick<Pose, 'l' | 'fixed'>, section: readonly [number, number], kerf: number): number => {
  const k = Math.max(thick(a.r, section, kerf), thick(b.l, section, kerf));
  const most = (l: readonly number[]): number => l.reduce((m, v) => Math.max(m, v), -Infinity);
  return k + (a.fixed || b.fixed ? most(a.r) + most(b.l.map((v) => -v)) : most(a.r.map((v, i) => v - b.l[i]!)));
};

/** 배치가 틀린 데: 돌려서 만들 수 없는 자세, 겹치거나 뜬 데, 원재를 넘긴 것, 남는 길이, 빠지거나 두 번 놓인 것, 토막의 수 */
export function sawFaults({ rows, stock, kerf, scraps, section }: SawCase, lot: BarLot): string[] {
  const bad: string[] = [];
  const own = rows.map((r, i) => poses(r, i, section));
  const got = rows.map(() => 0);
  for (const x of lot.stocks) {
    const long = x.scrap ?? stock;
    for (const c of x.cuts) got[c.row]! += c.n * x.times;
    let [end, tail] = [0, kerf];
    if (!x.order) {
      if (x.cuts.some((c) => rows[c.row]!.miters)) bad.push('비스듬한 것이 있는데 차례가 없음');
      const n = x.cuts.reduce((s, c) => s + c.n, 0);
      end = x.cuts.reduce((s, c) => s + c.n * rows[c.row]!.size[0], 0) + kerf * (n - 1);
    } else {
      const n = rows.map(() => 0);
      let before: Pose | null = null;
      for (const c of x.order) {
        n[c.row]!++;
        // 앱이 적은 쪽(0 위 · 1 앞 · 2 아래 · 3 뒤)을 모퉁이의 자리로
        const side = (e: 0 | 1): number[] => CORNERS.map(([u, v]) => (e ? c.to : c.from) + (e ? -1 : 1) * c.ends[e].reduce((s, { to, by }) => s + by * [u + 0.5, v + 0.5, 0.5 - u, 0.5 - v][to]!, 0));
        const now: Pose = { row: c.row, long: c.to - c.from, l: side(0), r: side(1), fixed: !!rows[c.row]!.miters?.fixed };
        if (!own[c.row]!.some((p) => [...p.l, ...p.r].every((v, i) => close(v + c.from, [...now.l, ...now.r][i]!)))) bad.push(`돌려서 만들 수 없는 자세 ${JSON.stringify(c)}`);
        if (before ? !close(apart(before, now, section, kerf), 0) : !close(c.from, 0)) bad.push(`이웃과 ${before && apart(before, now, section, kerf)} 겹치거나 뜸`);
        before = now;
      }
      if (rows.some((_, i) => n[i] !== (x.cuts.find((c) => c.row === i)?.n ?? 0))) bad.push('차례와 개수가 다름');
      [end, tail] = [x.order[x.order.length - 1]!.to, thick(before!.r, section, kerf)];
    }
    if (end > long + 0.021) bad.push(`원재를 넘김 ${end} > ${long}`);
    if (!close(Math.max(0, long - end - tail), x.left)) bad.push(`남는 길이 ${x.left}, 셈은 ${long - end - tail}`);
  }
  for (const o of lot.over) got[o.row]! += o.n;
  if (got.some((n, i) => n !== rows[i]!.count)) bad.push(`빠지거나 두 번 놓임 ${got.join()}`);
  if (lot.count !== lot.stocks.reduce((s, x) => s + (x.scrap === undefined ? x.times : 0), 0)) bad.push('새 원재의 수');
  for (const long of new Set(scraps.map((s) => s.long))) {
    const sum = (l: readonly { long: number; n: number }[]): number => l.reduce((s, x) => s + (x.long === long ? x.n : 0), 0);
    const used = lot.stocks.reduce((s, x) => s + (x.scrap === long ? x.times : 0), 0);
    if (used + sum(lot.scraps?.rest ?? []) !== sum(scraps)) bad.push(`토막 ${long}의 수`);
  }
  return bad;
}
/** 고르는 차례: 놓지 못한 것, 새 원재의 수, 새 원재에서 쓰는 길이, 쓰는 토막의 수, 그 길이 */
export type Score = [number, number, number, number, number];
export const lessThan = (a: Score, b: Score): boolean => { const k = a.findIndex((v, i) => !close(v, b[i]!, 0.05)); return k >= 0 && a[k]! < b[k]!; };
export function scoreOf({ rows, kerf }: SawCase, lot: BarLot): Score {
  const sum = (scrap: boolean, f: (x: BarLot['stocks'][number]) => number): number => lot.stocks.reduce((s, x) => s + ((x.scrap !== undefined) === scrap ? x.times * f(x) : 0), 0);
  return [lot.over.reduce((s, o) => s + o.n, 0), lot.count, sum(false, (x) => x.order?.[x.order.length - 1]!.to ?? x.cuts.reduce((s, c) => s + c.n * (rows[c.row]!.size[0] + kerf), -kerf)), sum(true, () => 1), sum(true, (x) => x.scrap!)];
}
/** 모든 차례 · 자세 · 나누기를 해 본 가장 나은 값 */
export function best({ rows, stock, kerf, scraps, section }: SawCase): Score {
  const parts = rows.flatMap((r, i) => Array.from({ length: r.count }, () => poses(r, i, section)));
  const flat = parts.flatMap((l, part) => l.map((q) => ({ part, q })));
  const far = flat.map((a) => flat.map((b) => apart(a.q, b.q, section, kerf)));
  const all = 1 << parts.length;
  const span = new Float64Array(all).fill(Infinity);
  span[0] = 0;
  /** 부재의 모음과 마지막에 놓은 것 → 그것의 왼쪽 끝 */
  const at = Array.from({ length: all }, () => new Float64Array(flat.length).fill(Infinity));
  flat.forEach(({ part }, f) => (at[1 << part]![f] = 0));
  for (let m = 1; m < all; m++) flat.forEach(({ part, q }, f) => {
    const d = at[m]![f]!;
    if (d === Infinity) return;
    span[m] = Math.min(span[m]!, d + q.long);
    if (!(m & (1 << part))) return;
    flat.forEach((o, g) => { const to = m | (1 << o.part); if (to !== m) at[to]![g] = Math.min(at[to]![g]!, d + far[f]![g]!); });
  });
  const big = parts.reduce((m, p, i) => (p[0]!.long > stock + 0.02 ? m | (1 << i) : m), 0);
  const fresh: [number, number][] = [[0, 0]];
  for (let m = 1; m < all; m++) {
    fresh[m] = [Infinity, Infinity];
    for (let s = m; s; s = (s - 1) & m) {
      if (!(s & m & -m) || span[s]! > stock + 0.02) continue;
      const [n, l] = fresh[m ^ s]!;
      if (n + 1 < fresh[m]![0] || (n + 1 === fresh[m]![0] && l + span[s]! < fresh[m]![1])) fresh[m] = [n + 1, l + span[s]!];
    }
  }
  let front = new Map<number, [number, number]>([[0, [0, 0]]]);
  for (const long of scraps.flatMap((s) => Array<number>(s.n).fill(s.long))) {
    const next = new Map(front);
    for (const [m, [n, l]] of front) for (let rest = (all - 1) & ~m, s = rest; s; s = (s - 1) & rest) {
      const old = next.get(m | s);
      if (span[s]! <= long + 0.02 && (!old || n + 1 < old[0] || (n + 1 === old[0] && l + long < old[1]))) next.set(m | s, [n + 1, l + long]);
    }
    front = next;
  }
  let out: Score = [Infinity, 0, 0, 0, 0];
  for (const [m, [n, l]] of front) {
    const rest = (all - 1) & ~m;
    const s: Score = [parts.reduce((c, _, i) => c + ((rest & big) >> i & 1), 0), ...fresh[rest & ~big]!, n, l];
    if (lessThan(s, out)) out = s;
  }
  return out;
}

/** 무작위 묶음 하나: 끝의 각 · 기운 쪽 · 돌리지 못하는 것 · 원재보다 긴 것 · 가진 토막 */
export function sawCase(roll: () => number, { most = 7, scraps: with_ = false }: { most?: number; scraps?: boolean } = {}): SawCase {
  const pick = <X>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const section = pick([[40, 40], [40, 40], [60, 40], [45, 30], [90, 20]] as const);
  const [stock, kerf] = [pick([900, 1200, 2000]), pick([0, 3, 4, 6])];
  const [often, seldom] = [pick([45, 45, 30, 22.5, 60]), pick([45, 30, 15, 52])];
  const rows: SawRow[] = [];
  for (let left = 2 + Math.floor(roll() * (most - 1)); left > 0; ) {
    const [W, T] = section[0] > section[1] && roll() < 0.3 ? [section[1], section[0]] : section;
    const long = Math.round(2 * (roll() < 0.1 ? stock * (1 + 0.3 * roll()) : 200 + roll() * stock * pick([0.25, 0.5, 0.7]))) / 2;
    const axis = roll() < 0.65 ? 0 : 1;
    const end = (k: number): PlateMiters['ends'][0] => {
      if (roll() < 0.25) return [];
      const a = roll() < 0.7 ? often : seldom;
      return [{ short: k ? pick([4, 5] as const) : pick([2, 3] as const), by: Number(((k ? T : W) * Math.tan((a * Math.PI) / 180)).toFixed(3)) }];
    };
    const ends: PlateMiters['ends'] = [end(axis), end(roll() < 0.85 ? axis : 1 - axis)];
    if (ends[0].length && roll() < 0.04) ends[0].push({ short: ends[0][0]!.short < 4 ? 4 : 2, by: 5 });
    if (ends.flat().reduce((s, e) => s + e.by, 0) > long - 10) continue;
    const fixed = ends[0].length > 1 ? 'both' : ends.flat().length && roll() < 0.12 ? pick(['sides', 'run'] as const) : undefined;
    const count = Math.min(left, 1 + Math.floor(roll() * 3));
    left -= count;
    rows.push({ bar: true, size: [long, W, T], mats: [], count, ...(ends.flat().length ? { miters: { ends, ...(fixed ? { fixed } : {}) } } : {}) });
  }
  const scraps = with_ ? Array.from({ length: 1 + Math.floor(roll() * 3) }, () => ({ long: roll() < 0.12 ? stock * 1.3 : Math.round(150 + roll() * stock * 0.8), n: 1 + Math.floor(roll() * 2) })) : [];
  return { rows, stock, kerf, scraps, section: [...section] };
}
