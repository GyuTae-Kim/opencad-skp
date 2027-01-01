/**
 * 637차: 울거미로 짠 문 읽기(순수 셈, DOM 없음) — 문 하나를 이룬 부품들을 세로 울거미 · 가로 울거미 · 그 사이에 든 것(알판 · 유리)으로 가르고, 홈의 깊이 · 물린 길이 · 장부의 길이를 그린 모양에서 잰다. 크기 바꾸기(resize.ts)와 앞판 맞추기(app/frontjob.ts · fronts.ts), 「짠 문」(app/doorjob.ts)이 함께 쓴다.
 * 전에는 여러 부품으로 짠 문이면 크기를 바꾸지 못한다고 하거나, 칸이 좁은 문에서는 울거미까지 넓혔다.
 *
 * - 좌표는 앞에서 본 것이다: x는 오른쪽, y는 뒤, z는 위(mm)
 * - 세로 둘이 위아래로 지나가고 그 사이에 가로가 든 틀과, 가로 둘이 지나가고 그 사이에 세로가 든 틀을 모두 읽는다. 가운데 가로대 · 세로대 · 살도 같은 것으로 본다
 * - 가르지 못하면 까닭을 준다(Odd): 연귀로 맞댄 틀, 굽은 울거미, 비스듬한 것, 네 변의 울거미가 없는 것, 무엇인지 모를 것
 * - 홈의 깊이는 알판의 두께의 가운데에서 줄을 그어 잰다. 그리지 않았으면 0이고, 지어 내지 않는다
 * - 일의 양: 부품의 수의 제곱, 알판마다 줄 여덟 × 그 부품의 삼각형
 */
import { runsAt, type Seen } from './unmake';
import type { V3 } from './remesh';

type Box = Pick<Seen, 'lo' | 'hi'>;
const [X, Y, Z] = [0, 1, 2] as const;
/** 울거미로 볼 가장 넓은 폭과 두꺼운 두께 · 이어진 것으로 볼 틈 · 칸으로 볼 가장 좁은 것 · 알판의 끝이 울거미에서 떨어져도 그 칸의 것으로 볼 거리(mm) · 가운데에 든 대로 볼 두께의 몫과, 폭에 견준 길이 */
const [BROAD, THICK, TOUCH, CELL, AWAY, STOUT, SLENDER] = [240, 60, 1, 30, 30, 0.55, 2.5] as const;
/** 홈을 새로 팔 때(doors.ts) 앞뒤에 남아야 할 가장 얇은 살과, 홈이나 장부 구멍의 바닥 너머에 남아야 할 울거미의 살(mm) */
export const [LIP, WALL] = [2, 5] as const;
const wide = (s: Box, c: 0 | 1 | 2): number => s.hi[c] - s.lo[c];
const shared = (a: Box, b: Box, c: 0 | 1 | 2): number => Math.min(a.hi[c], b.hi[c]) - Math.max(a.lo[c], b.lo[c]);

/** 네모 틀 하나: 부품의 번호(준 차례). v: 세로(왼쪽부터), h: 가로(아래부터) */
export interface Ring { v: [number, number]; h: [number, number] }
/**
 * 앞에서 본 얇은 부품들에서 울거미의 틀을 찾는다. 문을 알아보지 않고도 쓴다(크기 바꾸기의 셈)
 * 세로 둘의 위아래 끝이 같고, 두 끝에서 그 둘을 잇는 가로가 하나씩 있으면 틀이다. 가로가 지나가는 틀은 축을 바꿔 같은 셈으로
 */
export function ringsIn(l: readonly Box[]): Ring[] {
  const out: Ring[] = [];
  const thin = l.flatMap((s, k) => (wide(s, Y) <= THICK && wide(s, Y) < 0.5 * Math.max(wide(s, X), wide(s, Z)) ? [k] : []));
  /** 두께가 비슷한가: 알판은 울거미보다 얇다 */
  const alike = (p: number, q: number): boolean => Math.min(wide(l[p]!, Y), wide(l[q]!, Y)) > STOUT * Math.max(wide(l[p]!, Y), wide(l[q]!, Y));
  for (const [a, b] of [[X, Z], [Z, X]] as const) {
    /** 지나가는 것: a 쪽으로 좁고 b 쪽으로 긴 것 */
    const posts = thin.filter((k) => wide(l[k]!, a) <= BROAD && wide(l[k]!, b) >= 1.5 * wide(l[k]!, a)).sort((p, q) => l[p]!.lo[a] - l[q]!.lo[a]);
    const beams = thin.filter((k) => wide(l[k]!, b) <= BROAD).sort((p, q) => l[p]!.lo[a] - l[q]!.lo[a]);
    for (const [n, p] of posts.entries()) {
      const s = l[p]!;
      const near = beams.filter((k) => k !== p && alike(k, p) && l[k]!.lo[a] <= s.hi[a] + TOUCH && l[k]!.lo[a] > s.lo[a] - TOUCH && l[k]!.hi[a] > s.hi[a] + CELL && shared(l[k]!, s, Y) > 0.3 * Math.min(wide(l[k]!, Y), wide(s, Y)));
      const [low, high] = ([0, 1] as const).map((e) => near.filter((k) => Math.abs((e ? l[k]!.hi[b] : l[k]!.lo[b]) - (e ? s.hi[b] : s.lo[b])) <= TOUCH)) as [number[], number[]];
      if (!low.length || !high.length) continue;
      const mate = posts.slice(n + 1).find((q) => {
        const r = l[q]!;
        return alike(p, q) && r.lo[a] > s.hi[a] + CELL && Math.abs(r.lo[b] - s.lo[b]) <= TOUCH && Math.abs(r.hi[b] - s.hi[b]) <= TOUCH && [low, high].every((m) => m.some((k) => k !== q && l[k]!.hi[a] >= r.lo[a] - TOUCH && l[k]!.hi[a] < r.hi[a] + TOUCH));
      });
      if (mate === undefined) continue;
      const r = l[mate]!;
      const [h0, h1] = [low, high].map((m) => m.find((k) => k !== mate && l[k]!.hi[a] >= r.lo[a] - TOUCH && l[k]!.hi[a] < r.hi[a] + TOUCH)!) as [number, number];
      if (h0 === h1 || l[h1]!.lo[b] - l[h0]!.hi[b] < CELL) continue;
      out.push(a === X ? { v: [p, mate], h: [h0, h1] } : { v: [h0, h1], h: [p, mate] });
    }
  }
  return out;
}

/** 틀 안에 든 것들(rest) 가운데 가운데 가로대 · 세로대 · 살. way: 세로면 v */
export function innerOf(l: readonly Box[], { v, h }: Ring, rest: readonly number[]): { k: number; way: 'v' | 'h' }[] {
  const thick = [...v, ...h].reduce((m, k) => Math.max(m, wide(l[k]!, Y)), 0);
  /** 변이 그 울거미에 물렸거나 닿았나 */
  const meets = (s: Box, a: 0 | 2, e: 0 | 1, k: number): boolean => { const m = l[k]!; return e ? s.hi[a] > m.lo[a] - TOUCH && s.hi[a] < m.hi[a] + TOUCH : s.lo[a] < m.hi[a] + TOUCH && s.lo[a] > m.lo[a] - TOUCH; };
  return rest.flatMap((k) => {
    const s = l[k]!;
    if (wide(s, Y) < STOUT * thick || wide(s, Y) > THICK) return [];
    for (const [a, b, own, cross, way] of [[X, Z, v, h, 'v'], [Z, X, h, v, 'h']] as const) {
      // 울거미만큼 두꺼운 것은 짧아도 대다: 좁은 문의 가운데 가로대는 길이가 폭의 두 배쯤이다
      if (wide(s, a) > BROAD || wide(s, b) < (wide(s, Y) > 0.9 * thick ? 1 : SLENDER) * wide(s, a)) continue;
      // 맞은 두 바깥 대에 모두 닿은 것은 좁은 칸에 든 알판이다
      if (meets(s, a, 0, own[0]) && meets(s, a, 1, own[1])) continue;
      if (cross.some((m, e) => meets(s, b, e as 0 | 1, m)) || rest.some((q) => q !== k && shared(l[q]!, s, a) > 0 && Math.abs(l[q]!.hi[b] - s.lo[b]) <= AWAY)) return [{ k, way }];
    }
    return [];
  });
}

/** 읽지 못한 까닭. ring: 네 변에 울거미가 하나씩 있지 않음, miter: 연귀로 맞댐, bent: 굽거나 비스듬한 울거미, lost: 칸에 들지 않는 부품이 있음, empty: 칸에 든 것이 없음 */
export type Odd = 'ring' | 'miter' | 'bent' | 'lost' | 'empty';
/** 울거미 하나. at: 그 쪽(세로면 x, 가로면 z)으로 차지한 자리 */
export interface Member { k: number; at: [number, number]; /** 가운데에 든 것 */ inner: boolean }
/** 알판이나 유리의 변 하나가 물린 것. bite: 물린 길이(떨어졌으면 음수), deep: 홈의 깊이(그리지 않았으면 0), room: 알판의 끝에서 홈의 바닥까지(홈이 없으면 null) */
export interface Held { m: number; bite: number; deep: number; room: number | null; /** 뒤가 트인 턱이다: 쫄대로 눌러야 한다 */ open: boolean; /** 홈의 폭과, 거기 든 두께의 차이(홈이 없으면 null) */ play: number | null }
/** 칸에 든 것. by: 왼쪽 · 오른쪽 · 아래 · 위 */
export interface Pane { k: number; box: { lo: V3; hi: V3 }; by: [Held, Held, Held, Held] }
/** 가로나 세로의 한 끝이 맞은 울거미에 들어간 것. long: 들어간 길이, room: 그 끝에서 구멍의 바닥까지(구멍이 없으면 null) */
export interface Tenon { k: number; end: 0 | 1; m: number; long: number; room: number | null }
export interface Frame {
  box: { lo: V3; hi: V3 };
  /** 세로(왼쪽부터)와 가로(아래부터). 번호는 준 차례 */
  v: Member[];
  h: Member[];
  /** 지나가는 것: 세로 울거미가 위아래로 지나가면 v */
  through: 'v' | 'h';
  panes: Pane[];
  tenons: Tenon[];
}
const every = (s: Seen): number[] => Array.from({ length: s.q.length / 9 }, (_, k) => 9 * k);
/** 줄 하나가 지나는 살의 구간들. a: 줄의 쪽 */
const runs = (s: Seen, a: 0 | 1 | 2, at: V3, l: readonly number[] = every(s)): number[] => runsAt(s.q, l, a, ((a + 1) % 3) as 0 | 1 | 2, ((a + 2) % 3) as 0 | 1 | 2, at[(a + 1) % 3]!, at[(a + 2) % 3]!);

/** 문 하나를 이룬 부품들 → 틀. 부품은 모두 한 문의 것이다 */
export function frameOf(l: readonly Seen[]): Frame | Odd {
  if (l.length < 5) return 'ring';
  const box = { lo: [0, 1, 2].map((c) => l.reduce((m, s) => Math.min(m, s.lo[c]!), Infinity)) as V3, hi: [0, 1, 2].map((c) => l.reduce((m, s) => Math.max(m, s.hi[c]!), -Infinity)) as V3 };
  const ring = ringsIn(l).filter(({ v, h }) => Math.abs(l[v[0]]!.lo[X] - box.lo[X]) <= TOUCH && Math.abs(l[v[1]]!.hi[X] - box.hi[X]) <= TOUCH && Math.abs(l[h[0]]!.lo[Z] - box.lo[Z]) <= TOUCH && Math.abs(l[h[1]]!.hi[Z] - box.hi[Z]) <= TOUCH);
  const [one] = ring;
  if (!one) return 'ring';
  const thick = [...one.v, ...one.h].reduce((m, k) => Math.max(m, wide(l[k]!, Y)), 0);
  const outer = new Set([...one.v, ...one.h]);
  if (outer.size !== 4) return 'ring';
  const v: Member[] = one.v.map((k) => ({ k, at: [l[k]!.lo[X], l[k]!.hi[X]], inner: false }));
  const h: Member[] = one.h.map((k) => ({ k, at: [l[k]!.lo[Z], l[k]!.hi[Z]], inner: false }));
  const through = wide(l[one.v[0]]!, Z) > wide(box, Z) - TOUCH && l[one.h[0]]!.lo[X] > box.lo[X] + TOUCH ? 'v' : 'h';
  for (const k of outer) { const why = straight(l[k]!, one.v.includes(k) ? Z : X); if (why) return why; }
  // ── 가운데에 든 것 ──
  const rest = l.flatMap((_, k) => (outer.has(k) ? [] : [k]));
  for (const { k, way } of innerOf(l, one, rest)) { const own = way === 'v' ? v : h; const a = way === 'v' ? X : Z; own.push({ k, at: [l[k]!.lo[a], l[k]!.hi[a]], inner: true }); outer.add(k); }
  v.sort((p, q) => p.at[0] - q.at[0]);
  h.sort((p, q) => p.at[0] - q.at[0]);
  for (const m of [...v, ...h]) if (m.inner) { const why = straight(l[m.k]!, v.includes(m) ? Z : X); if (why) return why; }
  // ── 알판과 유리 ──
  const panes: Pane[] = [];
  for (const k of rest) {
    if (outer.has(k)) continue;
    const s = l[k]!;
    const mid = [0, 1, 2].map((c) => (s.lo[c]! + s.hi[c]!) / 2) as V3;
    const side = (a: 0 | 2, e: 0 | 1, own: readonly Member[]): Held | null => {
      const o = a === X ? Z : X;
      let best: { m: Member; bite: number } | null = null;
      for (const m of own) {
        if (shared(l[m.k]!, s, o) < 0.5 * wide(s, o)) continue;
        const bite = e ? s.hi[a] - m.at[0] : m.at[1] - s.lo[a];
        // 그 변의 바깥에 선 것 가운데 가장 안쪽의 것
        if ((e ? m.at[1] < s.hi[a] - TOUCH : m.at[0] > s.lo[a] + TOUCH) || bite < 0 - AWAY) continue;
        if (!best || bite > best.bite) best = { m, bite };
      }
      if (!best) return null;
      const { m, bite } = best;
      return { m: m.k, bite, ...grooveAt(l[m.k]!, s, a, e, m, mid) };
    };
    const by = [side(X, 0, v), side(X, 1, v), side(Z, 0, h), side(Z, 1, h)];
    if (by.some((x) => !x) || wide(s, Y) > thick + TOUCH) return 'lost';
    panes.push({ k, box: { lo: s.lo, hi: s.hi }, by: by as Pane['by'] });
  }
  if (!panes.length) return 'empty';
  // ── 장부 ──
  const tenons: Tenon[] = [];
  for (const [own, cross, b] of [[h, v, X], [v, h, Z]] as const) for (const { k } of own) for (const end of [0, 1] as const) {
    const s = l[k]!;
    const at = end ? s.hi[b] : s.lo[b];
    const hit = cross.filter((m) => (end ? at > m.at[0] - TOUCH && at < m.at[1] - 0.5 : at < m.at[1] + TOUCH && at > m.at[0] + 0.5) && shared(l[m.k]!, s, b === X ? Z : X) > 0)[0];
    if (!hit) continue;
    const long = end ? at - hit.at[0] : hit.at[1] - at;
    tenons.push({ k, end, m: hit.k, long, room: long > 0.05 ? roomAt(l[hit.k]!, s, b, end, hit) : null });
  }
  return { box, v, h, through, panes, tenons };
}

/** 곧고 네모난 울거미인가. 구멍과 홈, 장부의 어깨는 괜찮다. way: 긴 쪽 */
function straight(s: Seen, way: 0 | 2): Odd | null {
  const a = way === X ? Z : X;
  const all = every(s);
  const [w, t, long] = [wide(s, a), wide(s, Y), wide(s, way)];
  const at = (along: number, across: number, deep: number): V3 => { const p: V3 = [0, 0, 0]; p[way] = s.lo[way] + along * long; p[a] = s.lo[a] + across * w; p[Y] = s.lo[Y] + deep * t; return p; };
  /** 줄 하나가 지나는 살의 두 끝. 삼각형의 변 위를 꼭 지나면 살이 없는 것으로 보일 수 있어, 조금 비킨 줄과 함께 본다 */
  const reach = (axis: 0 | 2, p: V3): [number, number] | null => {
    let got: [number, number] | null = null;
    for (const by of [0, 0.0173]) { const r = runs(s, axis, p.map((v) => v + by) as V3, all); if (r.length) got = [Math.min(got?.[0] ?? Infinity, r[0]!), Math.max(got?.[1] ?? -Infinity, r.at(-1)!)]; }
    return got;
  };
  // 보이는 데에서 폭이 어디나 같은가: 굽은 가로대는 가운데가 좁다
  for (const y of [0.07, 0.93]) {
    const ends = [0.21, 0.36, 0.51, 0.66, 0.81].flatMap((u) => { const r = reach(a, at(u, 0, y)); return r ? [r] : []; });
    /** 두 끝 저마다 가장 먼 것과 가까운 것의 차이 */
    const sway = (e: 0 | 1): number => { const v = ends.map((r) => r[e]).sort((p, q) => p - q); return v.at(-1)! - v[0]!; };
    if (!ends.length || sway(0) > 0.3 || sway(1) > 0.3) return 'bent';
  }
  // 끝이 비스듬하면 연귀다: 바깥 변의 가까이에서 길이가 조금씩 달라진다. 장부의 어깨는 한 번에 꺾인다
  for (const y of [0.07, 0.93]) for (const [p, q] of [[0.03, 0.09], [0.91, 0.97]] as const) {
    const [r0, r1] = [reach(way, at(0, p, y)), reach(way, at(0, q, y))];
    if (r0 && r1 && [0, 1].some((e) => { const v = Math.abs(r0[e]! - r1[e]!); return v > 0.3 && v < 0.2 * w; })) return 'miter';
  }
  return null;
}
/** 알판의 두께의 가운데에서 그은 줄로 잰 홈 */
function grooveAt(s: Seen, pane: Seen, a: 0 | 2, e: 0 | 1, m: Member, mid: V3): Omit<Held, 'm' | 'bite'> {
  const all = every(s);
  const o = a === X ? Z : X;
  const edge = e ? pane.hi[a] : pane.lo[a];
  const inner = e ? m.at[0] : m.at[1];
  /** 울거미의 안쪽 변에서 바깥으로: 처음 만나는 살까지 */
  const depth = (u: number, y: number): number | null => {
    const p: V3 = [0, 0, 0];
    p[o] = u; p[Y] = y;
    const r = runs(s, a, p, all);
    if (!r.length) return null;
    return e ? r[0]! - inner : inner - r.at(-1)!;
  };
  const span = [pane.lo[o], pane.hi[o]] as const;
  const spots = [0.31, 0.52, 0.73].map((u) => depth(span[0] + u * (span[1] - span[0]), mid[1])).filter((v): v is number => v !== null).sort((p, q) => p - q);
  const deep = Math.max(0, spots[spots.length >> 1] ?? 0);
  if (deep < 0.05) return { deep: 0, room: null, open: false, play: null };
  const bottom = e ? inner + deep : inner - deep;
  // 물린 데의 가운데에서 두께의 쪽으로: 홈의 두 벽
  const p: V3 = [0, 0, 0];
  p[o] = span[0] + 0.52 * (span[1] - span[0]);
  const bite = e ? edge - inner : inner - edge;
  p[a] = (e ? 1 : -1) * 0.5 * Math.min(deep, Math.max(bite, 0.1)) + inner;
  const r = runs(s, Y, p, all);
  const before = r.filter((_, k) => k % 2 === 1).filter((v) => v <= mid[1]).at(-1);
  const after = r.filter((_, k) => k % 2 === 0).find((v) => v >= mid[1]);
  const own = runs(pane, Y, (() => { const q: V3 = [...p]; q[a] = e ? Math.min(p[a], edge - 0.05) : Math.max(p[a], edge + 0.05); return q; })());
  const t = own.length ? own.at(-1)! - own[0]! : wide(pane, Y);
  return { deep, room: e ? bottom - edge : edge - bottom, open: after === undefined || before === undefined, play: before !== undefined && after !== undefined ? after - before - t : null };
}
/** 장부의 끝에서 구멍의 바닥까지. 살에 그대로 겹쳐 그렸으면 null */
function roomAt(s: Seen, tenon: Seen, b: 0 | 2, end: 0 | 1, m: Member): number | null {
  const all = every(s);
  const mine = every(tenon);
  const o = b === X ? Z : X;
  const tip = end ? tenon.hi[b] : tenon.lo[b];
  const out: number[] = [];
  for (const u of [0.27, 0.5, 0.74]) for (const y of [0.31, 0.5, 0.71]) {
    const p: V3 = [0, 0, 0];
    p[o] = tenon.lo[o] + u * wide(tenon, o);
    p[Y] = tenon.lo[Y] + y * wide(tenon, Y);
    const own = runs(tenon, b, p, mine);
    // 그 줄에서 장부가 끝까지 나와 있나
    if (!own.length || Math.abs((end ? own.at(-1)! : own[0]!) - tip) > 0.05) continue;
    const r = runs(s, b, p, all);
    const wall = r.length ? (end ? r[0]! : r.at(-1)!) : end ? m.at[1] : m.at[0];
    out.push(end ? wall - tip : tip - wall);
  }
  if (!out.length) return null;
  const least = out.reduce((m, v) => Math.min(m, v), Infinity);
  return least < -0.05 ? null : Math.max(0, least);
}

// ───────────────────────── 옮길 만큼 ─────────────────────────

/** 가운데 대가 따라갈 것. even: 칸이 저마다의 몫대로 늘게(고른 칸은 고르게), lo: 아래와 왼쪽에서의 거리를, hi: 위와 오른쪽에서의 거리를 지킨다 */
export type Middle = 'even' | 'lo' | 'hi';
/** 한 쪽의 대마다 옮겨 갈 만큼. lo · hi: 두 바깥 변이 옮겨 갈 만큼. 바깥 대에 붙은 것(쫄대)은 그 대와 함께 간다 */
export function spread(l: readonly Member[], lo: number, hi: number, how: Middle): Map<number, number> {
  const out = new Map<number, number>();
  const gaps = l.slice(1).map((m, k) => Math.max(0, m.at[0] - l[k]!.at[1]));
  const real = gaps.map((g) => (g >= CELL / 2 ? g : 0));
  const sum = real.reduce((a, b) => a + b, 0);
  let past = 0;
  const last = gaps.reduce((m, g, k) => (g >= CELL / 2 ? k : m), -1);
  l.forEach((m, k) => {
    if (k) past += real[k - 1]!;
    const first = !real.slice(0, k).some((g) => g > 0);
    out.set(m.k, first ? lo : k > last ? hi : how === 'lo' ? lo : how === 'hi' ? hi : sum > 0 ? lo + ((hi - lo) * past) / sum : lo);
  });
  return out;
}
/** 부품마다 네 변이 옮겨 갈 만큼(왼쪽 · 오른쪽 · 아래 · 위). by: 문의 네 변 */
export function movesOf(f: Frame, l: readonly Box[], by: readonly [number, number, number, number], how: Middle): Map<number, [number, number, number, number]> {
  const [vx, hz] = [spread(f.v, by[0], by[1], how), spread(f.h, by[2], by[3], how)];
  const out = new Map<number, [number, number, number, number]>();
  /** 끝이 든 대의 것. 어느 대에도 들지 않았으면 가까운 대 */
  const at = (own: readonly Member[], to: ReadonlyMap<number, number>, v: number): number => { let best = own[0]!; const d = (m: Member): number => Math.max(m.at[0] - v, v - m.at[1], 0); for (const m of own) if (d(m) < d(best) - 1e-6) best = m; return to.get(best.k)!; };
  for (const { k } of f.v) { const x = vx.get(k)!; out.set(k, [x, x, at(f.h, hz, l[k]!.lo[Z]), at(f.h, hz, l[k]!.hi[Z])]); }
  for (const { k } of f.h) { const z = hz.get(k)!; out.set(k, [at(f.v, vx, l[k]!.lo[X]), at(f.v, vx, l[k]!.hi[X]), z, z]); }
  for (const { k, by: [a, b, c, d] } of f.panes) out.set(k, [vx.get(a.m)!, vx.get(b.m)!, hz.get(c.m)!, hz.get(d.m)!]);
  return out;
}
