/**
 * 607차: 옆으로 미는 문과 접는 문을 형상으로 알아보기(순수 셈) — clash.ts의 frontsOf가 쓴다. 움직이는 셈은 slides.ts.
 *
 * - 미는 문: 앞뒤로 비켜 선 두 문짝이 옆으로 어긋나 있고 높이가 같다. 위아래가 홈이나 레일에 들어 있어 몸통과 닿았어도 문짝이다. 옆 변에 경첩이나 컵 자리가 있으면 아니다
 * - 608차: 홈에 혼자 든 한 짝: 밑판이나 윗판의 홈에 들었고 그 홈이 문짝의 옆으로 비어서 이어지면 미는 문이다. 홈이 제 폭에서 끝나면 끼운 판이고, 장의 뒤쪽에 있으면 뒤판이나 칸막이다. 전에는 몸통의 판으로 보아 문으로 고를 수도 없었다
 * - 레일: 옆으로 길고 낮은 것이 세운 판들을 제 홈에 물었거나 떠받치는데, 그것이 앞뒤 두 줄이거나 제 길이를 다 채우지 않는다. 울거미의 가로살은 끼운 판이 길이를 다 채운다
 * - 접는 문: 나란한 두 문짝에만 닿은 경첩이 이은 변을 따라 떨어져 있거나 길다. 가운데에 하나뿐인 것은 걸쇠일 수 있어 세지 않는다. 경첩을 그리지 않았으면 두 문짝의 컵 자리가 이은 변을 사이에 두고 마주 보고, 그 뒤에 경첩을 달 판이 없을 때
 * - 어느 쪽도 아니면 짐작하지 않는다: 사람이 고른다(checkview.ts)
 * - 일의 양: 세운 얇은 판의 수의 제곱(상자만 견준다)과, 홈에 든 문짝마다 그 홈을 판 판의 삼각형을 몇 번
 */
import type { V3 } from './remesh';
import { type Seen, TOUCH } from './unmake';

export const [X, Y, Z] = [0, 1, 2] as const;
export type Span = Pick<Seen, 'lo' | 'hi'>;
export const wide = (s: Span, a: number): number => s.hi[a]! - s.lo[a]!;
/** 두 상자가 겹쳐 보이는 넓이(앞에서) */
export const facing = (a: Span, b: Span): number => [X, Z].reduce((m, c) => m * Math.max(0, Math.min(a.hi[c]!, b.hi[c]!) - Math.max(a.lo[c]!, b.lo[c]!)), 1);
export const hull = (l: readonly Span[]): { lo: V3; hi: V3 } => ({ lo: [0, 1, 2].map((c) => l.reduce((m, s) => Math.min(m, s.lo[c]!), Infinity)) as V3, hi: [0, 1, 2].map((c) => l.reduce((m, s) => Math.max(m, s.hi[c]!), -Infinity)) as V3 });
/** 한 축에서 겹친 길이(떨어졌으면 0보다 작다) */
export const shared = (a: Span, b: Span, c: number): number => Math.min(a.hi[c]!, b.hi[c]!) - Math.max(a.lo[c]!, b.lo[c]!);
/** 앞뒤로 떨어진 거리(겹쳤으면 0보다 작다) */
export const behind = (a: Span, b: Span): number => -shared(a, b, Y);

/** 이웃: 축마다 딱 닿았나, 파고들었나, 가장 가까운 틈, 홈에 든 것인가 */
export interface Near {
  j: number;
  on: boolean[];
  bite: boolean;
  gap: number;
  held: boolean;
}
export interface GlideAsk {
  /** 서랍이 아닌, 앞뒤로 얇은 판들 */
  slabs: readonly number[];
  hard: readonly number[];
  S: (i: number) => Seen;
  next: ReadonlyMap<number, readonly Near[]>;
  /** 한 덩이로 붙은 것인가(frontsOf의 규칙) */
  tied: (i: number, j: number, x: Near) => boolean;
  /** i의 홈이 j의 앞뒤를 물었나 */
  grips: (i: number, j: number) => boolean;
  /** 뒷면의 컵 자리들의 가운데 */
  cups: (i: number) => readonly { x: number; z: number }[];
  /** 608차: 서랍이 아닌 부품 모두와, 옆으로 x 높이 z에서 앞뒤로 그은 줄에 i의 살이 든 구간들 */
  own: readonly number[];
  across: (i: number, x: number, z: number) => readonly number[];
}
/** 문짝으로 볼 가장 좁은 폭과 높이, 레일로 볼 가장 높은 것과 짧은 것, 두 문짝의 앞뒤 틈의 끝, 한 벌의 문짝들의 위아래 끝의 차이(mm) */
const [DOOR, LOW, LONG, LANE, EVEN] = [200, 120, 300, 40, 12];
/** 608차: 문짝과 홈의 벽 사이의 틈의 끝, 장으로 볼 깊이(이보다 얕으면 문틀이다) */
const [PLAY, DEEP] = [6, 250];

/** 미는 문짝에 든 부품 → 문짝의 번호. alone: 짝이 없지만 레일이나 홈에 든 문짝들, stuck(608차): 위아래의 홈에 갇혀 여닫지도 밀지도 못하는 판의 부품들 */
export function glidersOf({ slabs, hard, S, next, tied, grips, cups, own, across }: GlideAsk): { of: Map<number, number>; alone: Set<number>; stuck: Set<number> } {
  const is = new Set(slabs);
  const tracks = new Set<number>();
  const loose = new Set<number>();
  for (const i of slabs) {
    const s = S(i);
    if (wide(s, X) < LONG || wide(s, Z) > LOW) continue;
    const tall = next.get(i)!.filter((x) => is.has(x.j) && wide(S(x.j), Z) > 3 * wide(s, Z) && wide(S(x.j), X) < 0.9 * wide(s, X));
    const held = tall.filter((x) => grips(i, x.j)).map((x) => S(x.j));
    const l = tall.filter((x) => x.on[Z] || x.held).map((x) => S(x.j));
    const lanes = l.some((a) => l.some((b) => behind(a, b) > -0.5));
    const full = hull(held);
    // 637차: 두 끝에 저와 앞뒤가 같은 세로가 서고 문 것이 그 사이를 꽉 채우면 밀 데가 없다: 레일이 아니라 짠 문의 지나가는 가로다. 전에는 경첩의 컵을 그리지 않은 그런 문을 미닫이로 읽었다
    const jamb = (e: 0 | 1): Span | undefined => tall.map((x) => S(x.j)).find((q) => Math.abs(q.lo[Y] - s.lo[Y]) < 1.5 && Math.abs(q.hi[Y] - s.hi[Y]) < 1.5 && (e ? q.hi[X] > s.hi[X] - 1 : q.lo[X] < s.lo[X] + 1));
    const [left, right] = [jamb(0), jamb(1)];
    if (!lanes && held.length && left && right && left !== right && full.lo[X] < left.hi[X] + PLAY && full.hi[X] > right.lo[X] - PLAY) continue;
    if (lanes || (held.length && wide(full, X) < 0.8 * wide(s, X))) tracks.add(i);
    if (!lanes && held.length && wide(full, X) < 0.8 * wide(s, X)) loose.add(i);
  }
  const up = new Map(slabs.map((i) => [i, i]));
  const top = (i: number): number => { while (up.get(i) !== i) i = up.get(i)!; return i; };
  /** 세운 좁은 살끼리 옆이나 앞뒤로 닿기만 한 것: 저마다 다 된 울거미면 서로 다른 문짝이다 */
  const stile = (i: number): boolean => wide(S(i), X) < LOW && wide(S(i), Z) > 3 * wide(S(i), X);
  const soft: [number, number][] = [];
  for (const i of slabs) if (!tracks.has(i)) for (const x of next.get(i)!) {
    if (x.j < i || !is.has(x.j) || tracks.has(x.j) || !tied(i, x.j, x)) continue;
    if (stile(i) && stile(x.j) && !x.bite && !x.held && !x.on[Z]) soft.push([i, x.j]);
    else up.set(top(i), top(x.j));
  }
  const setsOf = (): Map<number, number[]> => { const by = new Map<number, number[]>(); for (const i of slabs) if (!tracks.has(i)) by.set(top(i), [...(by.get(top(i)) ?? []), i]); return by; };
  const parts = setsOf();
  const whole = new Set([...parts].flatMap(([k, l]) => { const c = hull(l.map(S)); return l.filter(stile).length > 1 && l.some((i) => !stile(i)) && wide(c, X) >= DOOR && wide(c, Z) >= DOOR ? [k] : []; }));
  for (const [i, j] of soft) if (!whole.has(top(i)) || !whole.has(top(j))) { const both = whole.has(top(i)) || whole.has(top(j)); up.set(top(i), top(j)); if (both) whole.add(top(j)); }
  const sets = setsOf();
  const doors = [...sets.values()].map((l) => ({ l, ...hull(l.map(S)) })).filter((c) => wide(c, Y) <= 60 && wide(c, X) >= DOOR && wide(c, Z) >= DOOR);
  const nearSide = (c: Span, x: number, z: number): boolean => Math.min(Math.abs(x - c.lo[X]), Math.abs(c.hi[X] - x)) < Math.min(Math.abs(z - c.lo[Z]), Math.abs(c.hi[Z] - z));
  const hinged = (c: (typeof doors)[number]): boolean =>
    c.l.flatMap(cups).filter((p) => nearSide(c, p.x, p.z)).length > 1 ||
    hard.some((h) => { const l = next.get(h)!; const s = S(h); return l.some((x) => c.l.includes(x.j)) && l.some((x) => !c.l.includes(x.j) && !doors.some((d) => d.l.includes(x.j))) && wide(s, X) < 0.5 * wide(c, X) && nearSide(c, (s.lo[X] + s.hi[X]) / 2, (s.lo[Z] + s.hi[Z]) / 2); });
  const of = new Map<number, number>();
  const [alone, stuck] = [new Set<number>(), new Set<number>()];
  const take = (k: number): void => { for (const i of doors[k]!.l) of.set(i, k); };
  /**
   * 628차: 다른 문짝의 앞이나 뒤에 덧댄 것인가(두른 몰딩, 겹판): 그 문짝의 둘레 안에서 TOUCH까지 붙어 있고, 가운데가 비었거나 그보다 얇다.
   * 전에는 1 mm 띄워 그린 몰딩이 저 혼자 문짝이 되어, 옆 문짝과 앞뒤로 비켜 선 미닫이로 읽혔다. 두께가 같은 두 짝이 포개진 것은 밀어 연 미닫이일 수 있어 그대로 본다
   */
  const laid = (c: (typeof doors)[number]): boolean => doors.some((d) => {
    const lane = behind(c, d);
    return d !== c && lane > -0.5 && lane <= TOUCH && [X, Z].every((a) => c.lo[a] > d.lo[a] - 1 && c.hi[a] < d.hi[a] + 1) && facing(c, d) <= facing(d, d) + 1 && (wide(c, Y) < 0.75 * wide(d, Y) || c.l.reduce((n, i) => n + facing(S(i), S(i)), 0) < 0.6 * facing(c, c));
  });
  const free = doors.map((c) => !hinged(c) && !laid(c));
  for (const [k, a] of doors.entries()) {
    if (!free[k]) continue;
    for (const [n, b] of doors.entries()) if (n > k && free[n] && beside(a, b)) { take(k); take(n); }
    if (!of.has(a.l[0]!) && a.l.some((i) => next.get(i)!.some((x) => loose.has(x.j) && grips(x.j, i)))) { take(k); alone.add(k); }
  }
  // 608차: 홈에 혼자 든 한 짝
  /** 부품 h의 홈이 x에서 c의 앞뒤를 문 채 비어 있나 */
  const slot = (h: Span & { i: number }, c: Span, x: number): boolean => {
    const [low, high] = [Math.max(h.lo[Z], c.lo[Z]), Math.min(h.hi[Z], c.hi[Z])];
    // 꼭 가운데는 면을 나눈 대각선이 지나는 자리라 살을 두 번 센다
    const runs = across(h.i, x + 0.37, low + 0.4219 * (high - low));
    let [fore, back, free] = [false, false, true];
    for (let k = 0; k + 1 < runs.length; k += 2) {
      const [a, b] = [runs[k]!, runs[k + 1]!];
      fore ||= b <= c.lo[Y] + 0.5 && b >= c.lo[Y] - PLAY;
      back ||= a >= c.hi[Y] - 0.5 && a <= c.hi[Y] + PLAY;
      free &&= b <= c.lo[Y] + 0.5 || a >= c.hi[Y] - 0.5;
    }
    return fore && back && free;
  };
  const beds = own.map((i) => ({ i, lo: S(i).lo, hi: S(i).hi })).filter((h) => wide(h, Z) <= LOW && wide(h, X) >= LONG);
  for (const [k, c] of doors.entries()) {
    if (!free[k] || of.has(c.l[0]!)) continue;
    const [mid, w] = [(c.lo[X] + c.hi[X]) / 2, wide(c, X)];
    const held = beds.filter((h) => !c.l.includes(h.i) && shared(h, c, Z) > 0.5 && shared(h, c, X) > 0.5 * w && (wide(h, Y) <= DEEP || c.lo[Y] + c.hi[Y] < h.lo[Y] + h.hi[Y]) && slot(h, c, mid));
    /** 그쪽으로 폭의 5분의 1을 갈 수 있나: 홈이 이어지고 같은 줄에 다른 판이 없다 */
    const open = (side: 1 | -1): boolean => {
      const edge = side > 0 ? c.hi[X] : c.lo[X];
      return held.some((h) => [0.05, 0.2].every((v) => slot(h, c, edge + side * v * w))) && !slabs.some((i) => { const s = S(i); return !c.l.includes(i) && shared(s, c, Y) > 0 && shared(s, c, Z) > 0.5 * wide(c, Z) && (side > 0 ? s.lo[X] >= edge - 1 && s.lo[X] < edge + 0.2 * w : s.hi[X] <= edge + 1 && s.hi[X] > edge - 0.2 * w); });
    };
    if (held.length && (open(1) || open(-1))) { take(k); alone.add(k); }
    // 위아래가 모두 홈에 들었는데 옆으로 갈 데가 없으면 여닫이도 아니다(들어 올려 빼는 앞판)
    else if (held.some((h) => h.lo[Z] < c.lo[Z]) && held.some((h) => h.hi[Z] > c.hi[Z])) for (const i of c.l) stuck.add(i);
  }
  return { of, alone, stuck };
}
/** 앞뒤로 비켜 옆으로 어긋난, 높이가 같은 두 문짝인가 */
export function beside(a: Span, b: Span): boolean {
  const lane = behind(a, b);
  if (lane < -0.5 || lane > LANE) return false;
  const least = Math.min(wide(a, X), wide(b, X));
  const [l, r] = a.lo[X] + a.hi[X] < b.lo[X] + b.hi[X] ? [a, b] : [b, a];
  const lap = l.hi[X] - r.lo[X];
  // 겹치지 않은 것은 높이가 꼭 같아야 한다: 안으로 든 미닫이의 곁에 덧댄 여닫이는 위아래로 더 길다
  const even = lap > 5 ? EVEN : 3;
  return r.lo[X] - l.lo[X] > 0.2 * least && r.hi[X] - l.hi[X] > 0.2 * least && lap >= -5 && Math.abs(a.lo[Z] - b.lo[Z]) <= even && Math.abs(a.hi[Z] - b.hi[Z]) <= even;
}

/** 나란히 선 두 문짝이 마주 보는 변: 옆으로(0)나 위아래로(2). a가 왼쪽이나 아래. 아니면 null */
export function seamOf<T extends Span>(a: T, b: T, slack = 15): { a: T; b: T; axis: 0 | 2; at: number } | null {
  if (Math.abs(a.lo[Y] - b.lo[Y]) > 3 || Math.abs(a.hi[Y] - b.hi[Y]) > 6) return null;
  for (const axis of [X, Z] as const) {
    const other = axis === X ? Z : X;
    if (shared(a, b, other) < 0.8 * Math.max(wide(a, other), wide(b, other))) continue;
    const [p, q] = a.lo[axis] < b.lo[axis] ? [a, b] : [b, a];
    const gap = q.lo[axis] - p.hi[axis];
    if (gap > -2 && gap <= slack) return { a: p, b: q, axis, at: (p.hi[axis] + q.lo[axis]) / 2 };
  }
  return null;
}
/** 이은 변을 따라 놓인 경첩인가: 하나뿐인 짧은 것은 걸쇠일 수 있다 */
export function joined(irons: readonly Span[], a: Span, b: Span, axis: 0 | 2): boolean {
  if (!irons.length) return false;
  const other = axis === X ? Z : X;
  return wide(hull(irons), other) >= 0.3 * shared(a, b, other);
}
