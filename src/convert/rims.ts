/**
 * 574차: 판의 옆면에 칠한 재질이 둘레의 어디부터 어디까지인가(순수 셈) — 재단표의 엣지 마감.
 *
 * - 근거는 바깥을 보는 쪽의 재질뿐이다. 그 재질이 엣지 테이프인지는 파일에 없으므로 여기서 정하지 않는다(화면에서 사람이 고른다 — app/edgeview.ts).
 * - 윤곽의 토막(변)마다 그 자리에 선 옆면을 눌러 본 구간을 모은다. 구멍이나 홈이 옆면을 끊어도 그 위아래에 옆면이 남으면 변은 이어진 것이다. 끝까지 파내 윤곽이 꺾인 데는 저마다 다른 변이다.
 * - 곧은 옆면이 없는 자리(연귀·모깎기로 날이 선 변)는 비스듬한 옆면의 재질로 본다. 곧은 옆면이 있으면 그 재질이고, 모를 깎은 면은 보지 않는다.
 * - 한 자리에 재질이 둘 이상이면(두께를 나눠 칠함, 한쪽만 칠함) 저마다 「두께의 일부만」이다.
 *   585차: 그런 자리에는 두께의 어디에 칠했는지도 둔다(bands). 글에는 쓰지 않고, 두 판을 견줄 때 길이는 같은데 칠한 쪽이 다른 변을 알아본다.
 * - 셈의 양: 옆면의 수와 토막의 수에 비례한다(칸의 크기가 토막의 평균 길이다).
 */
import type { PlateRim, PlateRimSpan } from '../app/protocol';
import type { P2 } from './dxf';
import { fileUnit, gap, type Part, reachOf, type Ring, segsOf } from './outline';

/** 윤곽의 몇째 토막의 어디부터 어디까지(토막의 시작에서 잰 길이). 끝나지 않는 원에서는 to가 둘레를 넘을 수 있다 */
export interface Rim {
  mat: number;
  part: number;
  from: number;
  to: number;
  thin?: true;
  /** 575차: 곧은 옆면이 없어 비스듬한 옆면의 재질로 본 데가 있다 */
  slant?: true;
  /** 585차: thin이면 두께의 어디에 칠했나 */
  bands?: Band[];
}
/** 585차: 토막의 from부터 to까지에서 칠한 높이들(판의 아래 겉면에서, 낮은 것부터) */
export interface Band {
  from: number;
  to: number;
  z: P2[];
}
/** 575차: 관통 구멍의 둘레에 칠한 구간. ring: 판의 rings의 몇째인가 */
export interface HoleRims {
  ring: number;
  rims: Rim[];
}
/** 눌러 본 옆면 하나: 두 끝, 바깥을 보는 쪽, 바깥쪽 재질. edge: 비스듬한 옆면의 윤곽에 놓인 변 */
export interface Strip {
  a: P2;
  b: P2;
  out: P2;
  mat: number;
  edge?: true;
  /** 585차: 평면의 그 자리에서 옆면이 덮은 높이들(두께의 일부만 칠한 데에서만 묻는다) */
  tall?: (p: P2) => P2[];
}
export const lengthOf = ({ a, b, round }: Part): number => (round ? round.r * Math.abs(round.sweep) : gap(a, b));
const whole = ({ round }: Part): boolean => !!round && Math.abs(round.sweep) > 2 * Math.PI - 1e-6;

/** 점들 가운데 가장 먼 둘(거의 한 줄에 놓인 점들) */
export function ends(points: readonly P2[]): [P2, P2] {
  const far = (o: P2): P2 => points.reduce((m, p) => (gap(p, o) > gap(m, o) ? p : m), o);
  const a = far(points[0]!);
  return [a, far(a)];
}

interface Bit {
  a: P2;
  b: P2;
  part: number;
  s0: number;
  s1: number;
}
/** 토막 → 곧은 조각들(호는 모형의 점마다). 점이 토막과 맞지 않으면 null */
function bitsOf(parts: readonly Part[], points: readonly P2[], near: number): Bit[] | null {
  const n = points.length;
  let at = parts.some((p) => p.round) ? points.findIndex((p) => gap(p, parts[0]!.a) <= near / 5) : 0;
  if (at < 0) return null;
  const out: Bit[] = [];
  const curved = parts.some((p) => p.round);
  for (const [part, p] of parts.entries()) {
    const { a, b, round } = p;
    if (!round) out.push({ a, b, part, s0: 0, s1: gap(a, b) });
    if (!curved) continue;
    let to = at + 1;
    while (to <= at + n && gap(points[to % n]!, b) > near / 5) to++;
    if (to > at + n) return null;
    if (round) {
      const { c, r, sweep } = round;
      const turn = (x: P2, y: P2): number => {
        const [p, q] = [x, y].map((v) => [v[0] - c[0], v[1] - c[1]] as P2) as [P2, P2];
        return Math.sign(sweep) * Math.atan2(p[0] * q[1] - p[1] * q[0], p[0] * q[0] + p[1] * q[1]);
      };
      const steps = Array.from({ length: to - at }, (_, k): [P2, P2] => [points[(at + k) % n]!, points[(at + k + 1) % n]!]);
      const total = steps.reduce((s, [x, y]) => s + turn(x, y), 0);
      let s = 0;
      for (const [x, y] of steps) {
        const s1 = s + (turn(x, y) / total) * r * Math.abs(sweep);
        out.push({ a: x, b: y, part, s0: s, s1 });
        s = s1;
      }
    }
    at = to % n;
  }
  return out;
}

/** 고리 하나의 토막마다 칠한 구간. points: 그 고리의 모형의 점(토막과 같은 차례), near: 한 자리로 볼 거리 */
export function rimsOf({ parts }: Pick<Ring, 'parts'>, points: readonly P2[], strips: readonly Strip[], near: number): Rim[] {
  if (!strips.some((s) => s.mat)) return [];
  const bits = bitsOf(parts, points, near);
  if (!bits) return [];
  const long = bits.map(({ a, b }) => gap(a, b));
  const size = Math.max(long.reduce((s, l) => s + l, 0) / bits.length, 4 * near);
  /** 선을 따라 칸의 절반마다의 점 */
  const along = (a: P2, b: P2): P2[] => {
    const n = 2 * Math.ceil(gap(a, b) / size) || 1;
    return Array.from({ length: n + 1 }, (_, k): P2 => [Math.floor((a[0] + ((b[0] - a[0]) * k) / n) / size), Math.floor((a[1] + ((b[1] - a[1]) * k) / n) / size)]);
  };
  const cells = new Map<string, number[]>();
  bits.forEach(({ a, b }, i) => {
    for (const key of new Set(along(a, b).map((c) => c.join()))) {
      const l = cells.get(key);
      if (l) l.push(i);
      else cells.set(key, [i]);
    }
  });
  const cover = parts.map((): { from: number; to: number; mat: number; edge: boolean; tall: Strip['tall'] }[] => []);
  for (const { a, b, out, mat, edge, tall } of strips) {
    const found = new Set<number>();
    for (const key of new Set(along(a, b).flatMap(([x, y]) => [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => `${x + i},${y + j}`))))) for (const i of cells.get(key) ?? []) found.add(i);
    const push = Math.hypot(...out);
    for (const i of found) {
      const { a: o, b: e, part, s0, s1 } = bits[i]!;
      const l = long[i]!;
      const [ux, uy] = [(e[0] - o[0]) / l, (e[1] - o[1]) / l];
      // 윤곽은 반시계, 구멍은 시계 방향이라 어느 쪽이든 오른쪽이 바깥이다
      if (out[0] * uy - out[1] * ux < 0.5 * push) continue;
      const on = (p: P2): P2 => [(p[0] - o[0]) * ux + (p[1] - o[1]) * uy, (p[0] - o[0]) * uy - (p[1] - o[1]) * ux];
      const [p, q] = [on(a), on(b)].sort((x, y) => x[0] - y[0]) as [P2, P2];
      let [lo, hi] = [Math.max(p[0], 0), Math.min(q[0], l)];
      if (hi - lo <= Math.min(near, l / 2)) continue;
      const off = (t: number): number => Math.abs(p[1] + ((q[1] - p[1]) * (t - p[0])) / (q[0] - p[0]));
      if (off(lo) > near || off(hi) > near) continue;
      const slack = Math.min(near, l / 4);
      if (lo <= slack) lo = 0;
      if (hi >= l - slack) hi = l;
      const at = (t: number): number => (t === l ? s1 : s0 + (t / l) * (s1 - s0));
      cover[part]!.push({ from: at(lo), to: at(hi), mat, edge: !!edge, tall });
    }
  }
  return parts.flatMap((p, part) => {
    const l = lengthOf(p);
    const least = p.round ? 1e-6 * l : Math.min(near, l / 4);
    const marks = cover[part]!.flatMap((x) => [{ s: x.from, by: 1, x }, { s: x.to, by: -1, x }]).sort((x, y) => x.s - y.s);
    /** 지금 자리에 선 재질: 곧은 옆면과 비스듬한 옆면 */
    const now = [new Map<number, number>(), new Map<number, number>()] as const;
    const got: Rim[] = [];
    const last = new Map<number, Rim>();
    const live = new Set<(typeof marks)[number]['x']>();
    marks.forEach(({ s, by, x }, i) => {
      if (by > 0) live.add(x);
      else live.delete(x);
      const here = now[x.edge ? 1 : 0];
      const n = (here.get(x.mat) ?? 0) + by;
      if (n) here.set(x.mat, n);
      else here.delete(x.mat);
      const to = marks[i + 1]?.s ?? s;
      if (to - s <= least) return;
      const mats = now[0].size ? now[0] : now[1];
      for (const mat of mats.keys()) {
        if (!mat) continue;
        const [o, thin, slant] = [last.get(mat), mats.size > 1, mats === now[1]];
        const bands: Band[] = thin && !slant ? [{ from: s, to, z: joined([...live].flatMap((v) => (v.mat === mat && !v.edge && v.tall ? v.tall(slice(p, 0, (s + to) / 2).b) : []))) }] : [];
        if (o && !!o.thin === thin && s - o.to <= near) {
          o.to = to;
          if (slant) o.slant = slant;
          for (const x of bands) o.bands?.push(x);
        } else {
          const r: Rim = { mat, part, from: s, to, ...(thin ? { thin } : {}), ...(slant ? { slant } : {}), ...(bands.length ? { bands } : {}) };
          last.set(mat, r);
          got.push(r);
        }
      }
    });
    for (const r of got) [r.from, r.to] = [r.from <= least ? 0 : r.from, r.to >= l - least ? l : r.to];
    // 원은 시작점이 뜻이 없다: 거기에 걸친 둘은 하나다
    if (whole(p))
      for (const r of got.filter((x) => x.to === l && x.from > 0)) {
        const k = got.findIndex((x) => x.from === 0 && x.mat === r.mat && !!x.thin === !!r.thin);
        if (k < 0) continue;
        const [o] = got.splice(k, 1) as [Rim];
        r.to += o.to;
        for (const x of o.bands ?? []) (r.bands ??= []).push({ ...x, from: x.from + l, to: x.to + l });
      }
    return got;
  });
}

/** 585차: 겹치거나 맞닿은 높이들을 하나로(낮은 것부터) */
function joined(l: readonly P2[]): P2[] {
  const out: P2[] = [];
  for (const [lo, hi] of [...l].sort((a, b) => a[0] - b[0])) {
    const x = out[out.length - 1];
    if (x && lo <= x[1] + 1e-6 * (hi - x[0])) x[1] = Math.max(x[1], hi);
    else out.push([lo, hi]);
  }
  return out;
}

/** 토막의 from부터 to까지 */
function slice(p: Part, from: number, to: number): Part {
  const l = lengthOf(p);
  if (from <= 0 && to >= l) return p;
  const { a, b, round } = p;
  if (!round) {
    const at = (s: number): P2 => [a[0] + ((b[0] - a[0]) * s) / l, a[1] + ((b[1] - a[1]) * s) / l];
    return { a: at(from), b: at(to) };
  }
  const { c, r, sweep } = round;
  const [t, way] = [Math.atan2(a[1] - c[1], a[0] - c[0]), Math.sign(sweep)];
  const at = (s: number): P2 => [c[0] + r * Math.cos(t + (way * s) / r), c[1] + r * Math.sin(t + (way * s) / r)];
  return { a: at(from), b: at(to), round: { c, r, sweep: (way * (to - from)) / r } };
}
/** 토막이 어느 쪽인가(PlateBore.side와 같은 차례, 5 = 휜 변) */
function sideOf(p: Part): PlateRimSpan['side'] {
  if (p.round) return 5;
  const l = lengthOf(p);
  const [dx, dy] = [(p.b[0] - p.a[0]) / l, (p.b[1] - p.a[1]) / l];
  return Math.abs(dx) < 2e-3 ? (dy < 0 ? 0 : 1) : Math.abs(dy) < 2e-3 ? (dx < 0 ? 2 : 3) : 4;
}

/** 575차: 한 재질의 구간이 두 판에서 같은가(차례 없이, slack까지는 같은 길이) */
function alike(a: readonly Rim[], b: readonly Rim[], slack: number): boolean {
  if (a.length !== b.length) return false;
  const [x, y] = [a, b].map((l) => l.map((r) => (r.to - r.from) * (r.thin ? -1 : 1)).sort((p, q) => p - q)) as [number[], number[]];
  return x.every((v, i) => Math.abs(v - y[i]!) <= slack);
}
/** 줄 하나로: 재질마다 변과 길이(mm). all: 그 줄의 판마다의 것(길이의 합을 낸다 — 비스듬한 옆면이 칠하지 않은 것과 넓은 면의 재질인 것은 한 줄로 묶이므로 낱개마다 다를 수 있다) */
export function rimRows(rep: { rings: readonly Ring[]; rims: readonly Rim[]; inner: readonly (readonly [mat: number, len: number])[]; holed?: readonly HoleRims[] }, all: readonly { rims: readonly Rim[]; holed?: readonly HoleRims[] }[], names: readonly string[], mm: number): PlateRim[] {
  const parts = rep.rings.find((r) => r.layer === 'OUTLINE')!.parts;
  const n = (v: number): number => Number((v * mm).toFixed(3));
  const [x0, y0] = reachOf(rep.rings);
  const { scale, fine } = fileUnit(mm);
  const long = parts.reduce((s, p) => s + lengthOf(p), 0);
  const cut = (p: Part, { from, to, thin, slant, part }: Rim): Omit<PlateRimSpan, 'side' | 'edge'> => ({
    len: n(to - from),
    ...(thin ? { thin } : {}),
    ...(slant ? { slant } : {}),
    on: [part, from / lengthOf(p), to / lengthOf(p)],
    segs: segsOf([slice(p, from, to)], (q) => [(q[0] - x0!) * scale, (q[1] - y0!) * scale], scale, fine),
  });
  const sum = (l: readonly Rim[], mat: number): number => l.reduce((s, r) => s + (r.mat === mat ? r.to - r.from : 0), 0);
  const mats = [...new Set([...rep.rims.map((r) => r.mat), ...rep.inner.map(([m]) => m), ...all.flatMap((p) => p.rims.map((r) => r.mat))])];
  return mats
    .map((mat): PlateRim => {
      const mine = rep.rims.filter((r) => r.mat === mat);
      const spans = mine
        .map((r): PlateRimSpan => ({ side: sideOf(parts[r.part]!), edge: n(lengthOf(parts[r.part]!)), ...cut(parts[r.part]!, r) }))
        .sort((a, b) => a.side - b.side || b.edge - a.edge || b.len - a.len || (a.thin ? 1 : 0) - (b.thin ? 1 : 0));
      const one = sum(rep.rims, mat);
      const each = all.map((p) => sum(p.rims, mat));
      const inner = rep.inner.find(([m]) => m === mat)?.[1];
      const holes = (rep.holed ?? []).flatMap(({ ring, rims }) => rims.flatMap((r) => (r.mat === mat ? [{ loop: ring, ...cut(rep.rings[ring]!.parts[r.part]!, r) }] : [])));
      const bored = (p: { holed?: readonly HoleRims[] }): Rim[] => (p.holed ?? []).flatMap((x) => x.rims.filter((r) => r.mat === mat));
      const mixed = all.some((p) => !alike(mine, p.rims.filter((r) => r.mat === mat), 1 / mm) || !alike(bored(rep), bored(p), 1 / mm));
      return {
        mat: names[mat]!,
        len: n(one),
        all: n(each.reduce((s, v) => s + v, 0)),
        spans,
        ...(spans.length && !mine.some((r) => r.thin) && Math.abs(one - long) <= 1e-6 * long ? { around: true } : {}),
        ...(each.some((v) => Math.abs(v - one) * mm > 1) ? { vary: true } : {}),
        ...(inner ? { inner: n(inner) } : {}),
        ...(holes.length ? { holes } : {}),
        ...(mixed ? { mixed } : {}),
        ...(mine.some((r) => r.thin || r.to - r.from < (1 - 1e-6) * lengthOf(parts[r.part]!)) ? { girth: n(long) } : {}),
      };
    })
    .sort((a, b) => b.len - a.len || (b.inner ?? 0) - (a.inner ?? 0) || (a.mat < b.mat ? -1 : 1));
}

/**
 * 앞 판의 구간을 지금 판의 토막으로(윤곽이 같은 두 판을 포갰을 때). over: 앞 판의 점 → 지금 판의 좌표, flip: 뒤집어 포갰다. 토막의 짝을 찾지 못하면 null
 * 원 하나뿐인 판은 어느 쪽이 시작인지 뜻이 없어 길이만 맞춘다. thick: 두께(뒤집으면 칠한 높이도 뒤집힌다)
 */
export function laidOver(rims: readonly Rim[], from: readonly Part[], to: readonly Part[], find: (p: P2) => number | undefined, over: (p: P2) => P2, flip: boolean, thick: number): Rim[] | null {
  const pairs = new Map<number, number | undefined>();
  const out: Rim[] = [];
  for (const r of rims) {
    if (!pairs.has(r.part)) pairs.set(r.part, to.length === 1 ? 0 : find(over(midOf(from[r.part]!))));
    const part = pairs.get(r.part);
    if (part === undefined) return null;
    const l = lengthOf(to[part]!);
    const k = l / lengthOf(from[r.part]!);
    const at = (x: Pick<Rim, 'from' | 'to'>): Pick<Rim, 'from' | 'to'> => (whole(to[part]!) ? { from: (x.from - r.from) * k, to: (x.to - r.from) * k } : flip ? { from: l - x.to * k, to: l - x.from * k } : { from: x.from * k, to: x.to * k });
    const bands = r.bands?.map((x): Band => ({ ...at(x), z: flip ? x.z.map(([lo, hi]): P2 => [thick - hi, thick - lo]).reverse() : x.z }));
    out.push({ ...r, part, ...at(r), ...(bands ? { bands } : {}) });
  }
  return out;
}
/** 토막의 가운데 점 */
export const midOf = (p: Part): P2 => slice(p, 0, lengthOf(p) / 2).b;
/** 585차: 두 구간이 겹친 lo~hi에서 두께의 다른 쪽에 칠한 길이. near: 같은 높이로 볼 차이 */
function unlike(a: Rim, b: Rim, lo: number, hi: number, near: number): number {
  let sum = 0;
  for (const x of a.bands ?? [])
    for (const y of b.bands ?? []) {
      const l = Math.min(x.to, y.to, hi) - Math.max(x.from, y.from, lo);
      const [p, q] = [x, y].map((v) => v.z.filter(([s, e]) => e - s > near)) as [P2[], P2[]];
      if (l > 0 && (p.length !== q.length || p.some(([s, e], i) => Math.abs(s - q[i]![0]) > near || Math.abs(e - q[i]![1]) > near))) sum += l;
    }
  return sum;
}
/** 토막과 재질과 두께가 같은 구간끼리 겹친 길이. off: 어느 토막에서 slack보다 길게 다른가. halves(585차): 변과 길이는 같은데 두께의 다른 쪽에 칠한 데가 있는 토막들(near: 같은 높이로 볼 차이) */
export function agreed(a: readonly Rim[], b: readonly Rim[], slack: number, near: number): { len: number; off: boolean; halves: number[] } {
  const by = new Map<string, [Rim[], Rim[]]>();
  for (const [side, l] of [[0, a], [1, b]] as const)
    for (const r of l) {
      const key = `${r.part},${r.mat},${r.thin ? 1 : 0}`;
      const x = by.get(key) ?? [[], []];
      x[side].push(r);
      by.set(key, x);
    }
  let [len, off] = [0, false];
  const halves = new Set<number>();
  for (const [p, q] of by.values()) {
    const [m, n] = [p, q].map((l) => l.reduce((s, r) => s + r.to - r.from, 0)) as [number, number];
    // 구간은 자리 차례이고 서로 겹치지 않는다
    let [both, j, half] = [0, 0, 0];
    const [x, y] = [p, q].map((l) => [...l].sort((u, v) => u.from - v.from)) as [Rim[], Rim[]];
    for (const r of x) {
      while (j < y.length && y[j]!.to <= r.from) j++;
      for (let k = j; k < y.length && y[k]!.from < r.to; k++) {
        const [lo, hi] = [Math.max(r.from, y[k]!.from), Math.min(r.to, y[k]!.to)];
        both += hi - lo;
        if (r.thin) half += unlike(r, y[k]!, lo, hi, near);
      }
    }
    len += both - half;
    if (half > slack) halves.add(p[0]!.part);
    if (m + n - 2 * both > slack || half > slack) off = true;
  }
  return { len, off, halves: [...halves] };
}
