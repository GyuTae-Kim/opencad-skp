/**
 * 633차: 위에서 놓는 인덕션과 개수대의 자리(순수 셈, DOM 없음) — 상판에 놓을 기구의 본체와 밑에 비울 자리, 배수구가 밑의 장의 무엇과 얼마나 부딪히는지, 구멍에서 상판 끝까지 남는 살, 두 기구의 사이를 내고, 어느 쪽으로 얼마나 옮기면 되는지와 가로대에서 파낼 크기를 찾는다. 화면은 dropview.ts, 기억은 dropstore.ts, 구멍을 뚫고 파내는 것은 convert/fit.ts다.
 * 전에는 상판만 보고 자리를 정해, 밑의 옆판이나 서랍에 걸리는 것을 놓을 때에야 알았다.
 *
 * - 치수와 띄울 거리는 사람이 넣은 것만 쓴다. 비었으면 그 견줌을 하지 않고 무엇이 비었는지 준다(lacks: 자리도 낼 수 없는 것, blinds: 견주지 않은 것)
 * - 밑의 장의 틀(오른쪽 · 뒤 · 위)에서 본다. ㄱ자 상판은 어느 장 위인가에 따라 앞이 다르다
 * - 본체는 구멍의 가운데에 있고, 깊이는 상판의 윗면에서 잰다. 본체와 그 둘레에 비울 틈, 밑에 비울 높이, 배수구(네모로 본다)를 상자로 두고, 상자마다 다른 부품의 살을 잘라 겹친 만큼을 잰다
 * - 서랍은 상자의 깊이만큼 다 뺄 때까지 지나는 자리를 모두 본다: 서랍이 앞으로 가는 것은 상자가 뒤로 가는 것과 같다. 비스듬히 선 장의 서랍은 PULL걸음으로 빼 보며 본다
 * - 판이 아니고 상판의 윗면까지 올라온 채 테두리 안에 든 것은 그려 둔 그 기구로 보고 견주지 않는다(drawn: 화면에 적는다)
 * - 파낼 수 있는 것은 상판 바로 밑의 누운 판(가로대 · 윗판)과 세운 가로대다. 두 동강이 나면 파낼 수 없다고 한다
 * - 옮길 거리: 부딪힘이 달라지는 자리(살의 끝 · 상판의 끝 · 다른 구멍)를 가까운 것부터 대어 모두 다시 본다. 그래서 그 자리에서는 본 것 모두가 비어 있다. 한 쪽으로 곧게 옮기는 것만 본다
 * - 열과 물, 설명서의 다른 조건은 보지 않는다
 * - 일의 양: 기구마다 둘레의 부품의 삼각형 수 × 상자 다섯, 옮길 거리는 거기에 대어 본 자리의 수
 */
import type { V3 } from '../convert/remesh';
import { runsAt, type Seen } from '../convert/unmake';
import type { Model } from './checkjob';
import type { Drop, DropBook, DropSeat, KeptDrop, N, Size } from './dropstore';
import { cutOf, type P2, type Plank } from './holejob';
import { lotMark } from './neststore';
import type { FitAsk } from './protocol';
import { topRings } from './topjob';

type Axis = 0 | 1 | 2;
export interface Box { lo: V3; hi: V3 }
export type Span = [number, number];
/** 닿은 것으로 볼 만큼 · 상판 바로 밑으로 볼 거리 · 세운 가로대로 볼 가장 높은 것과 두꺼운 것 · 한 높이의 상판으로 볼 차이 · 이음으로 볼 틈 · 테두리의 높이 · 서랍을 빼 보는 걸음(mm) */
const [GRAIN, BELOW, RAIL, THIN, LEVEL, SEAM, LIP, PULL] = [0.05, 30, 200, 60, 1, 3, 5, 10];

// ───────────────────────── 살 ─────────────────────────

/** 삼각형을 두 축의 네모로 자른 자락의 c축의 두 끝. 들지 않으면 null */
function strip(q: ArrayLike<number>, k: number, c: Axis, box: Box): Span | null {
  let l: number[][] = [0, 3, 6].map((e) => [q[k + e]!, q[k + e + 1]!, q[k + e + 2]!]);
  for (const a of [0, 1, 2] as const) {
    if (a === c) continue;
    for (const [at, way] of [[box.lo[a], 1], [box.hi[a], -1]] as const) {
      if (l.every((p) => way * (p[a]! - at) <= GRAIN / 2)) return null;
      const next: number[][] = [];
      for (let i = 0; i < l.length; i++) {
        const [p, r] = [l[i]!, l[(i + 1) % l.length]!];
        const [s, u] = [way * (p[a]! - at), way * (r[a]! - at)];
        if (s >= 0) next.push(p);
        if (s * u < 0) next.push(p.map((v, m) => v + ((r[m]! - v) * s) / (s - u)));
      }
      l = next;
      if (!l.length) return null;
    }
  }
  return [l.reduce((m, p) => Math.min(m, p[c]!), Infinity), l.reduce((m, p) => Math.max(m, p[c]!), -Infinity)];
}
/** 다른 두 축이 상자에 든 데에서, 살이 c축의 어디부터 어디까지 있나(늘어선 구간). shell: 둘러싼 것이라 속을 채우지 않는다 */
export function shadow(s: Pick<Seen, 'q' | 'lo' | 'hi'>, c: Axis, box: Box, shell = false): Span[] {
  for (const a of [0, 1, 2] as const) if (a !== c && (s.lo[a]! > box.hi[a] - GRAIN || s.hi[a]! < box.lo[a] + GRAIN)) return [];
  const all: Span[] = [];
  for (let k = 0; k < s.q.length; k += 9) { const x = strip(s.q, k, c, box); if (x) all.push(x); }
  const [u, v] = [(c + 1) % 3, (c + 2) % 3] as [Axis, Axis];
  const every = Array.from({ length: s.q.length / 9 }, (_, i) => 9 * i);
  const [x, y] = [box.lo[u] + 0.4871 * (box.hi[u] - box.lo[u]), box.lo[v] + 0.5127 * (box.hi[v] - box.lo[v])];
  let runs: number[] | null = null;
  /** 면이 없는 사이는 통째로 살이거나 통째로 비었다 */
  const solid = (at: number): boolean => { if (shell) return false; runs ??= runsAt(s.q as Float64Array, every, c, u, v, x, y); return runs.some((p, i) => i % 2 === 0 && at > p && at < runs![i + 1]!); };
  if (!all.length) return solid((s.lo[c]! + s.hi[c]!) / 2) ? [[s.lo[c]!, s.hi[c]!]] : [];
  all.sort((p, q) => p[0] - q[0]);
  const out: Span[] = [[...all[0]!]];
  for (const [a, b] of all) {
    const last = out.at(-1)!;
    if (a <= last[1] + 1e-6 || solid((last[1] + a) / 2)) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out.filter(([a, b]) => b - a > GRAIN || shell);
}
/** 상자에 든 살을 두른 상자. 겹치지 않으면 null */
function bitten(s: Pick<Seen, 'q' | 'lo' | 'hi'>, box: Box, shell: boolean): Box | null {
  const out: Box = { lo: [0, 0, 0], hi: [0, 0, 0] };
  for (const c of [0, 1, 2] as const) {
    if (s.lo[c]! > box.hi[c] - GRAIN || s.hi[c]! < box.lo[c] + GRAIN) return null;
    const l = shadow(s, c, box, shell).flatMap(([a, b]): Span[] => { const [p, q] = [Math.max(a, box.lo[c]), Math.min(b, box.hi[c])]; return q - p > (shell ? -1 : GRAIN) ? [[p, q]] : []; });
    if (!l.length) return null;
    [out.lo[c], out.hi[c]] = [l[0]![0], l.at(-1)![1]];
  }
  return out;
}
const sizeOf = ({ lo, hi }: Box): V3 => [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
/** 상자와 겹친 만큼(옆 · 앞뒤 · 위아래). 겹치지 않으면 null */
export function biteOf(s: Pick<Seen, 'q' | 'lo' | 'hi'>, box: Box, shell = false): V3 | null { const x = bitten(s, box, shell); return x && sizeOf(x); }
/** 파내고 남은 살이 상자와 겹친 만큼: 파낼 자리의 밖으로 나간 데마다 본다 */
function stays(s: Seen, box: Box, { a, u, v }: Pick<Carve, 'a' | 'u' | 'v'>): V3 | null {
  const l = ([[0, u], [a === 2 ? 1 : 2, v]] as const).flatMap(([c, [from, to]]) => [grow(box, c, 0, Math.min(0, from - box.hi[c])), grow(box, c, Math.min(0, box.lo[c] - to), 0)])
    .flatMap((x) => { const b = x.hi.every((h, c) => h - x.lo[c]! > GRAIN) ? bitten(s, x, false) : null; return b ? [b] : []; });
  return l.length ? sizeOf({ lo: [0, 1, 2].map((c) => l.reduce((m, b) => Math.min(m, b.lo[c]!), Infinity)) as V3, hi: [0, 1, 2].map((c) => l.reduce((m, b) => Math.max(m, b.hi[c]!), -Infinity)) as V3 }) : null;
}

// ───────────────────────── 상판 ─────────────────────────

export interface Rect { lo: P2; hi: P2 }
const inside = (l: readonly P2[], [x, y]: P2): boolean => l.reduce((n, a, i) => { const b = l[(i + 1) % l.length]!; return a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) ? !n : n; }, false);
const edgesOf = (l: readonly P2[]): (readonly [P2, P2])[] => l.map((a, i) => [a, l[(i + 1) % l.length]!] as const);
/** 선분에서 c축의 자리가 그 구간에 든 토막 */
function cutTo([a, b]: readonly [P2, P2], c: 0 | 1, lo: number, hi: number): readonly [P2, P2] | null {
  const d = b[c] - a[c];
  if (Math.abs(d) < 1e-9) return a[c] > lo && a[c] < hi ? [a, b] : null;
  const [t0, t1] = [(lo - a[c]) / d, (hi - a[c]) / d];
  const [p, q] = [Math.max(0, Math.min(t0, t1)), Math.min(1, Math.max(t0, t1))];
  if (q - p <= 1e-9) return null;
  const at = (t: number): P2 => [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  return [at(p), at(q)];
}
/** 선분이 네모의 속을 지나나 */
const through = (e: readonly [P2, P2], { lo, hi }: Rect): boolean => { const x = cutTo(e, 0, lo[0] + GRAIN, hi[0] - GRAIN); return !!x && !!cutTo(x, 1, lo[1] + GRAIN, hi[1] - GRAIN); };
/** 선분에서 귀가 둥근 네모까지: 반지름만큼 줄인 네모까지의 거리에서 반지름을 뺀 것이다 */
export function toRound([a, b]: readonly [P2, P2], { lo, hi }: Rect, r: number): number {
  const box: Rect = { lo: [lo[0] + r, lo[1] + r], hi: [hi[0] - r, hi[1] - r] };
  const d: P2 = [b[0] - a[0], b[1] - a[1]];
  const off = (p: P2, c: 0 | 1): number => Math.max(0, box.lo[c] - p[c], p[c] - box.hi[c]);
  const far = (p: P2): number => Math.hypot(off(p, 0), off(p, 1));
  const dot = d[0] * d[0] + d[1] * d[1];
  const near = (p: P2): number => { const t = dot ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / dot)) : 0; return Math.hypot(a[0] + t * d[0] - p[0], a[1] + t * d[1] - p[1]); };
  const corners: P2[] = [[box.lo[0], box.lo[1]], [box.hi[0], box.lo[1]], [box.hi[0], box.hi[1]], [box.lo[0], box.hi[1]]];
  const x = cutTo([a, b], 0, box.lo[0], box.hi[0]);
  if (x && cutTo(x, 1, box.lo[1], box.hi[1])) return 0 - r;
  return Math.min(far(a), far(b), corners.reduce((m, p) => Math.min(m, near(p)), Infinity)) - r;
}

// ───────────────────────── 답 ─────────────────────────

/** 자리를 낼 수 없는 것 */
export type Lack = 'item' | 'unit' | 'top' | 'hole' | 'x' | 'y' | 'to' | 'had';
/** 견주지 않은 것 */
export type Blind = 'body' | 'rim' | 'front' | 'back' | 'side' | 'under' | 'air' | 'drain' | 'gap' | 'seam' | 'r' | 'slack' | 'keep';
export type Zone = 'body' | 'air' | 'under' | 'drain' | 'rim';
export type Role = 'side' | 'rail' | 'shelf' | 'back' | 'front' | 'drawer' | 'top' | 'iron' | 'other';
/** 파낼 자리. how: 끝에서 따냄 · 속을 뚫음 · 두 동강이 남. a: 판의 두께의 축, u · v: 판의 두 축의 자리, wide · deep: 파낼 폭(옆)과 깊이, left: 남는 폭 */
export interface Carve {
  how: 'notch' | 'hole' | 'cut';
  a: 1 | 2;
  u: Span;
  v: Span;
  wide: number;
  deep: number;
  left: number;
}
export interface Bump {
  /** 걸린 것(solids의 번호) */
  k: number;
  zone: Zone;
  role: Role;
  /** 겹친 만큼: 옆 · 앞뒤 · 위아래 */
  by: V3;
  /** 서랍: 이만큼 뺐을 때 처음 걸린다(0이면 닫은 채로도) */
  pull?: number;
  /** 파내면 되는 것. 파내기로 했으면 dug */
  carve?: Carve;
  dug?: true;
}
/** 상판의 끝까지. seam: 그쪽에는 끝이 없고 이음뿐이다. need: 넣은 값 */
export interface Margin { by: number; need: N; seam?: true }
export const SIDES = ['front', 'back', 'left', 'right'] as const;
export type Side = (typeof SIDES)[number];
/** 본체나 구멍, 테두리끼리 맞지 않는 것: 본체가 구멍보다 큼 · 634차: 치우친 본체가 구멍의 변 밖으로 나감 · 테두리가 구멍을 덮지 못함 · 이미 난 구멍에 본체가 들어가지 않음 · 이미 난 구멍이 테두리보다 큼 · 귀의 반지름이 너무 큼 */
export type Misfit = 'big' | 'beyond' | 'rim' | 'tight' | 'loose' | 'round';
/** 다른 기구(seats의 몇째)의 구멍까지. rims: 테두리가 겹친다 */
export interface Near { seat: number; by: number; need: N; rims: boolean }
export interface Move { side: Side; by: number }
export interface DropGot {
  lacks: Lack[];
  blinds: Blind[];
  item: Drop | null;
  /** 밑의 장(model.units의 몇째)과 상판 */
  unit: number;
  plank: Plank | null;
  /** 그 장의 틀에서 구멍의 네모와 상판의 윗면 · 밑면 */
  hole: Rect | null;
  z: Span;
  boxes: Partial<Record<Zone, Box>>;
  bumps: Bump[];
  misfits: Misfit[];
  /** 구멍이 상판의 끝이나 다른 구멍에 걸치거나 상판의 밖이다 */
  off: boolean;
  margins: Partial<Record<Side, Margin>>;
  /** 구멍의 둘레에서 가장 얇은 살. 귀의 반지름을 넣지 않았으면 뾰족한 귀로 본 것이다 */
  thin: number | null;
  /** 테두리가 상판의 끝 밖으로 나간 만큼 */
  over: number;
  nears: Near[];
  /** 이음까지의 거리와 넣은 한도 */
  seam: { by: number; need: N } | null;
  /** 이미 난 구멍에 놓을 때 그 크기 */
  had: P2 | null;
  moves: Move[];
  /** 그려 둔 그 기구로 보고 견주지 않은 것 */
  drawn: number[];
  /** 배수구와 전선이 나오는 자리(틀의 자리. 높이는 본체의 밑) */
  drain: V3 | null;
  wire: V3 | null;
  /** 장의 왼쪽 · 오른쪽 끝, 바닥의 높이 */
  cab: Span;
  floor: number;
}
export interface DropAsk {
  model: Model;
  planks: readonly Plank[];
  book: DropBook;
  kept: KeptDrop;
  /** 이음에서 구멍까지 띄울 거리(「상판을 나누고 잇기」에 넣은 것) */
  seam: N;
}
export const named = (items: readonly Drop[], mark: string): Drop | null => (mark ? (items.find((x) => lotMark(x.name) === mark) ?? null) : null);
/** 셈에 드는 칸: 넣지 않으면 견주지 않는다 */
const NEED: readonly (readonly [Blind, readonly Size[]])[] = [['body', ['w', 'd', 'h']], ['rim', ['f', 'g']], ['front', ['front']], ['back', ['back']], ['side', ['side']], ['under', ['under']], ['air', ['air']], ['r', ['r']]];
/** 버릴 판이 나가지 않게, 이것이 비었으면 구멍을 내지 않는다 */
export const STOPPING: ReadonlySet<Blind> = new Set<Blind>(['body', 'rim', 'front', 'back', 'side', 'under', 'r', 'gap', 'slack']);
export const isBad = (x: DropGot): boolean => x.bumps.some((b) => !b.dug) || x.misfits.length > 0 || x.off || x.over > GRAIN || SIDES.some((k) => { const m = x.margins[k]; return !!m && m.need !== null && m.by < m.need - GRAIN; }) || (x.seam !== null && x.seam.need !== null && x.seam.by < x.seam.need - GRAIN) || x.nears.some((n) => n.rims || (n.need !== null && n.by < n.need - GRAIN));

/** 놓을 자리가 정해진 기구 하나: 상판의 윤곽과 둘레의 부품까지 */
interface Site {
  unit: number;
  plank: Plank;
  item: Drop;
  size: P2;
  r: number;
  z: Span;
  rings: P2[][];
  /** 같은 높이의 이웃한 상판들의 윤곽 */
  mates: P2[][];
  had: number;
  solids: readonly { k: number; s: Seen; role: Role; shell: boolean }[];
  /** 서랍: 부품들과 빼는 쪽(장의 틀에서), 다 뺀 길이 */
  drawers: readonly { parts: readonly { k: number; s: Seen }[]; way: V3; long: number }[];
}

/** 누운 판의 윤곽들(바깥 것부터). 읽지 못하면 빈 목록 */
const ringsIn = (s: Seen): P2[][] => topRings(s.q) ?? [];
/** 그 장을 덮은 누운 판들: 많이 덮은 것부터 */
export function topsOver(model: Model, planks: readonly Plank[], unit: number): Plank[] {
  const { sight, ask } = model.units[unit]!;
  const own = ask.own.filter((k) => model.solids[k]!.board).map((k) => sight.of(k));
  if (!own.length) return [];
  const mid = own.map((s) => [(s.lo[0]! + s.hi[0]!) / 2, (s.lo[1]! + s.hi[1]!) / 2] as const);
  return planks.flatMap((p): { p: Plank; n: number; z: number }[] => {
    if (p.board.a !== 2) return [];
    const s = sight.of(p.k);
    if (s.hi[2]! - s.lo[2]! > THIN + 20 || Math.min(s.hi[0]! - s.lo[0]!, s.hi[1]! - s.lo[1]!) < 250) return [];
    // 그 위에 이 장의 판이 서 있으면 상판이 아니다
    if (own.some((q) => q.lo[2]! > s.hi[2]! - 2 && q.hi[2]! - q.lo[2]! > 100 && Math.min(q.hi[0]!, s.hi[0]!) - Math.max(q.lo[0]!, s.lo[0]!) > 1 && Math.min(q.hi[1]!, s.hi[1]!) - Math.max(q.lo[1]!, s.lo[1]!) > 1)) return [];
    const ring = ringsIn(s)[0];
    const n = ring ? mid.filter((m, i) => own[i]!.hi[2]! < s.hi[2]! + 1 && own[i] !== s && inside(ring, [m[0], m[1]])).length : 0;
    return n ? [{ p, n, z: s.hi[2]! }] : [];
  }).sort((a, b) => b.n - a.n || b.z - a.z).map((x) => x.p);
}
const roleOf = (s: Seen, hard: boolean, top: boolean): Role => {
  if (hard) return 'iron';
  if (top) return 'top';
  const [w, d, t] = [0, 1, 2].map((c) => s.hi[c]! - s.lo[c]!) as V3;
  if (t <= THIN && t <= w && t <= d) return d <= RAIL ? 'rail' : 'shelf';
  if (d <= THIN && d <= w) return t <= RAIL ? 'rail' : 'back';
  return w <= THIN ? 'side' : 'other';
};
/** 장의 몸: 상판을 뺀 판들의 왼쪽과 오른쪽 끝, 바닥 */
function bodyOf(model: Model, unit: number, z1: number): { cab: Span; floor: number; y: Span } {
  const { sight, ask } = model.units[unit]!;
  const l = ask.own.filter((k) => model.solids[k]!.board).map((k) => sight.of(k)).filter((s) => s.hi[2]! < z1 - LEVEL);
  const of = (c: 0 | 1): Span => [l.reduce((m, s) => Math.min(m, s.lo[c]!), Infinity), l.reduce((m, s) => Math.max(m, s.hi[c]!), -Infinity)];
  return { cab: of(0), y: of(1), floor: [...ask.own, ...ask.hard].reduce((m, k) => Math.min(m, sight.of(k).lo[2]!), Infinity) };
}
/** 상자 둘이 위에서 보아 떨어진 만큼(옆이나 앞뒤 가운데 큰 쪽). 겹치면 0보다 작다 */
export const apart = (p: Rect, q: Rect): number => Math.max(p.lo[0] - q.hi[0], q.lo[0] - p.hi[0], p.lo[1] - q.hi[1], q.lo[1] - p.hi[1]);
const grown = ({ lo, hi }: Rect, x: number, y = x): Rect => ({ lo: [lo[0] - x, lo[1] - y], hi: [hi[0] + x, hi[1] + y] });
const around = ([x, y]: P2, [w, d]: P2): Rect => ({ lo: [x - w / 2, y - d / 2], hi: [x + w / 2, y + d / 2] });
const grow = (b: Box, c: Axis, lo: number, hi = lo): Box => ({ lo: b.lo.map((v, i) => (i === c ? v - lo : v)) as V3, hi: b.hi.map((v, i) => (i === c ? v + hi : v)) as V3 });
const moved = (s: Seen, by: V3): Seen => ({ ...s, q: s.q.map((v, i) => v + by[i % 3]!), lo: s.lo.map((v, c) => v + by[c]!) as V3, hi: s.hi.map((v, c) => v + by[c]!) as V3 });
/** 윤곽에서 그 쪽으로 네모의 폭만큼 본 가장 가까운 끝까지(ref: 거기서부터 본다). 이웃한 상판과 맞닿은 데는 끝이 아니라 이음이라, 끝이 하나라도 있으면 그 끝까지다. 없으면 null */
function edgeBy(ring: readonly P2[], strip_: Rect, side: Side, ref: number, mates: readonly (readonly P2[])[] = []): { by: number; seam: boolean } | null {
  const [c, e] = side === 'left' || side === 'right' ? [0, 1] as const : [1, 0] as const;
  const way = side === 'left' || side === 'front' ? -1 : 1;
  const from = way < 0 ? strip_.lo[c] : strip_.hi[c];
  const best = { end: Infinity, seam: Infinity };
  for (const x of edgesOf(ring)) {
    const cut = cutTo(x, e, strip_.lo[e] + GRAIN, strip_.hi[e] - GRAIN);
    if (!cut) continue;
    const [a, b] = cut;
    const d: P2 = [b[0] - a[0], b[1] - a[1]];
    const at = (t: number): P2 => [a[0] + t * d[0], a[1] + t * d[1]];
    const dot = d[0] * d[0] + d[1] * d[1];
    // 이웃한 상판의 귀에서 나눈 토막마다 이음인지 끝인지 본다
    const ts = [0, 1, ...mates.flatMap((l) => l.map((p) => (dot ? ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / dot : 0)).filter((t) => t > 1e-6 && t < 1 - 1e-6))].sort((p, q) => p - q);
    for (let i = 0; i + 1 < ts.length; i++) {
      if (ts[i + 1]! - ts[i]! < 1e-9) continue;
      const mid = at((ts[i]! + ts[i + 1]!) / 2);
      mid[c] += way * (SEAM + 1);
      const kind = mates.some((l) => inside(l, mid)) ? 'seam' : 'end';
      for (const p of [at(ts[i]!), at(ts[i + 1]!)]) if (way * (p[c] - ref) >= 0 - GRAIN) best[kind] = Math.min(best[kind], way * (p[c] - from));
    }
  }
  return best.end < Infinity ? { by: best.end, seam: false } : best.seam < Infinity ? { by: best.seam, seam: true } : null;
}
/** 네모가 윤곽 밖으로 가장 멀리 나간 만큼: 밖에 놓인 네 귀에서 윤곽까지, 귀가 모두 안이면 네모를 파고든 윤곽의 점에서 네모의 변까지. 이웃한 상판 위나 이음의 틈은 밖이 아니다 */
function beyondBy({ lo, hi }: Rect, ring: readonly P2[], mates: readonly (readonly P2[])[]): number {
  const from = (l: readonly P2[], p: P2): number => edgesOf(l).reduce((m, e) => Math.min(m, toRound(e, { lo: p, hi: p }, 0)), Infinity);
  const out = ([[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]] as P2[]).reduce((m, p) => (inside(ring, p) || mates.some((l) => inside(l, p) || from(l, p) <= SEAM) ? m : Math.max(m, from(ring, p))), 0);
  return out > 0 ? out : ring.reduce((m, p) => (mates.some((l) => inside(l, p) || from(l, p) <= SEAM) ? m : Math.max(m, Math.min(p[0] - lo[0], hi[0] - p[0], p[1] - lo[1], hi[1] - p[1]))), 0);
}
const BOARD = { a: 2, u: 0, v: 1 } as const;

/** 상판에 이미 난 구멍들(왼쪽부터). 수전 구멍처럼 작은 것은 기구를 놓을 데가 아니다 */
export function openingsIn(model: Model, unit: number, plank: Plank): { ring: number; rect: Rect }[] {
  return ringsIn(model.units[unit]!.sight.of(plank.k)).flatMap((l, ring): { ring: number; rect: Rect }[] => {
    if (!ring) return [];
    const at = (c: 0 | 1): Span => [l.reduce((m, p) => Math.min(m, p[c]), Infinity), l.reduce((m, p) => Math.max(m, p[c]), -Infinity)];
    const [x, y] = [at(0), at(1)];
    return x[1] - x[0] < 100 || y[1] - y[0] < 100 ? [] : [{ ring, rect: { lo: [x[0], y[0]], hi: [x[1], y[1]] } }];
  }).sort((a, b) => a.rect.lo[0] - b.rect.lo[0]);
}

const blank = (item: Drop | null, unit: number, plank: Plank | null, lacks: Lack[]): DropGot => ({ lacks, blinds: [], item, unit, plank, hole: null, z: [0, 0], boxes: {}, bumps: [], misfits: [], off: false, margins: {}, thin: null, over: 0, nears: [], seam: null, had: null, moves: [], drawn: [], drain: null, wire: null, cab: [0, 0], floor: 0 });

/** 기구 하나의 자리를 정하고 둘레의 부품을 모은다 */
function siteOf({ model, planks }: DropAsk, seat: DropSeat, item: Drop | null, limits: ReadonlyMap<number, Box>): { got: DropGot; site: Site | null; at: P2 | null } {
  const unit = model.units.findIndex((u) => (u.unit?.no ?? 0) === seat.unit);
  const lacks: Lack[] = [];
  if (!item) lacks.push('item');
  if (unit < 0) return { got: blank(item, -1, null, [...lacks, 'unit']), site: null, at: null };
  const plank = (seat.id ? planks.find((p) => p.id === seat.id && p.board.a === 2) : topsOver(model, planks, unit)[0]) ?? null;
  if (!plank) return { got: blank(item, unit, null, [...lacks, 'top']), site: null, at: null };
  const { sight } = model.units[unit]!;
  const top = sight.of(plank.k);
  const rings = ringsIn(top);
  const z: Span = [top.lo[2]!, top.hi[2]!];
  const body = bodyOf(model, unit, z[1]);
  const got: DropGot = { ...blank(item, unit, plank, lacks), z, cab: body.cab, floor: body.floor };
  if (!rings.length || !Number.isFinite(body.cab[0])) { lacks.push('top'); return { got, site: null, at: null }; }
  const hole = seat.how === 'hole' ? (openingsIn(model, unit, plank)[seat.to] ?? null) : null;
  if (seat.how === 'hole' && !hole) lacks.push('had');
  if (item && seat.how !== 'hole' && (item.c === null || item.e === null)) lacks.push('hole');
  const mid = (body.cab[0] + body.cab[1]) / 2;
  let x: N = null;
  if (seat.how === 'mid') x = mid;
  else if (seat.how === 'hand') { if (seat.x === null) lacks.push('x'); else x = seat.far[0] ? body.cab[1] - seat.x : body.cab[0] + seat.x; }
  else if (seat.how === 'unit') {
    const other = model.units.findIndex((u) => (u.unit?.no ?? 0) === seat.to);
    const l = other < 0 || other === unit ? [] : model.units[other]!.ask.own.map((k) => sight.of(k));
    if (!l.length) lacks.push('to'); else x = (l.reduce((m, s) => Math.min(m, s.lo[0]!), Infinity) + l.reduce((m, s) => Math.max(m, s.hi[0]!), -Infinity)) / 2;
  }
  const front = seat.y ?? (item && !seat.far[1] ? item.front : null);
  if (seat.how !== 'hole' && front === null && (item || seat.far[1])) lacks.push('y');
  let at: P2 | null = null;
  const size: P2 | null = hole ? [hole.rect.hi[0] - hole.rect.lo[0], hole.rect.hi[1] - hole.rect.lo[1]] : item && item.c !== null && item.e !== null ? [item.c, item.e] : null;
  if (hole) at = [(hole.rect.lo[0] + hole.rect.hi[0]) / 2, (hole.rect.lo[1] + hole.rect.hi[1]) / 2];
  else if (size && x !== null && front !== null) {
    // 앞(뒤) 끝은 구멍의 폭만큼에서 가장 가까운 데다. 장의 깊이의 가운데에서 그쪽으로 본다
    const seed = (body.y[0] + body.y[1]) / 2;
    const edge = edgeBy(rings[0]!, { lo: [x - size[0] / 2, seed], hi: [x + size[0] / 2, seed] }, seat.far[1] ? 'back' : 'front', seed);
    if (!edge) { lacks.push(seat.how === 'hand' ? 'x' : 'top'); return { got, site: null, at: null }; }
    at = [x, seat.far[1] ? seed + edge.by - front - size[1] / 2 : seed - edge.by + front + size[1] / 2];
  }
  if (!item || !at || !size) return { got, site: null, at: null };
  // ── 둘레의 것 ──
  const own = limits.get(plank.k)!;
  const deep = Math.max(item.h ?? 0, z[1] - z[0]) + (item.under ?? 0) + (item.ph ?? 0);
  /** 구멍의 가운데는 상판 안에 있어도 본체는 그만큼 밖으로 나간다 */
  const [aside, ahead] = asideOf(item, size);
  const wide = Math.max(size[0], size[1], item.w ?? 0, item.d ?? 0, item.f ?? 0, item.g ?? 0) + Math.max(Math.abs(aside), Math.abs(ahead)) + (item.air ?? 0) + 50;
  const near = (b: Box, by: number): boolean => ([0, 1] as const).every((c) => b.lo[c] < own.hi[c] + by && b.hi[c] > own.lo[c] - by) && b.lo[2] < own.hi[2] + LIP && b.hi[2] > own.hi[2] - deep;
  const mates: P2[][] = [];
  const tops = new Set<number>();
  for (const p of planks) {
    if (p.k === plank.k || p.board.a !== 2 || !near(limits.get(p.k)!, 2 * SEAM)) continue;
    const s = sight.of(p.k);
    if (Math.abs(s.hi[2]! - z[1]) > LEVEL || Math.abs(s.lo[2]! - z[0]) > LEVEL) continue;
    const ring = ringsIn(s)[0];
    tops.add(p.k);
    if (ring && ring.some((q) => edgesOf(rings[0]!).some((e) => toRound(e, { lo: q, hi: q }, 0) <= SEAM)) || (ring && rings[0]!.some((q) => edgesOf(ring).some((e) => toRound(e, { lo: q, hi: q }, 0) <= SEAM)))) mates.push(ring);
  }
  const doors = new Set(model.units.flatMap((u) => u.fronts.leaves.flatMap((x2) => x2.own)));
  const moving = new Map<number, { way: V3; long: number; id: number }>();
  let id = 0;
  for (const u of model.units) for (const d of u.fronts.drawers) {
    const [, back] = u.sight.frame;
    const way = sight.frame.map((v) => 0 - (v[0]! * back[0]! + v[1]! * back[1]! + v[2]! * back[2]!)) as V3;
    for (const k of [...d.own, ...d.along]) moving.set(k, { way: way.map((v) => (Math.abs(v) < 1e-6 ? 0 : Math.abs(v) > 1 - 1e-6 ? Math.sign(v) : v)) as V3, long: d.hi[1]! - d.lo[1]!, id });
    id++;
  }
  const rim = around(at, [Math.max(size[0], item.f ?? 0) + 20, Math.max(size[1], item.g ?? 0) + 20]);
  const solids: Site['solids'][number][] = [];
  const pulls = new Map<number, { parts: { k: number; s: Seen }[]; way: V3; long: number }>();
  const drawn: number[] = [];
  for (const [k, solid] of model.solids.entries()) {
    if (k === plank.k) continue;
    const m = moving.get(k);
    if (!near(limits.get(k)!, wide + (m ? m.long : 0))) continue;
    const s = sight.of(k);
    if (m) { const had = pulls.get(m.id) ?? { parts: [], way: m.way, long: m.long }; had.parts.push({ k, s }); pulls.set(m.id, had); continue; }
    if (!solid.board && !model.rooms[k] && s.hi[2]! > z[1] - 0.5 && s.lo[2]! < z[1] + LIP && ([0, 1] as const).every((c) => s.lo[c]! > rim.lo[c] && s.hi[c]! < rim.hi[c])) { drawn.push(k); continue; }
    solids.push({ k, s, role: doors.has(k) ? 'front' : roleOf(s, !solid.board, tops.has(k)), shell: !!model.rooms[k] });
  }
  return { got: { ...got, drawn }, at, site: { unit, plank, item, size, r: hole ? 0 : Math.min(item.r ?? 0, size[0] / 2, size[1] / 2), z, rings, mates, had: hole?.ring ?? -1, solids, drawers: [...pulls.values()] } };
}
/** 판에서 파낼 자리. 상판 바로 밑의 누운 판과 세운 가로대만 */
function carveOf(s: Seen, role: Role, { z, item }: Site, body: Box, { slack }: Pick<DropBook, 'slack'>): Carve | null {
  if ((role !== 'rail' && role !== 'shelf') || s.hi[2]! < z[0] - BELOW) return null;
  const lying = s.hi[2]! - s.lo[2]! <= s.hi[1]! - s.lo[1]!;
  const c = Math.max(slack ?? 0, item.air ?? 0);
  const a = lying ? 2 : 1;
  const [b, e] = [lying ? 1 : 2, GRAIN];
  const u: Span = [body.lo[0] - c, body.hi[0] + c];
  const v: Span = lying ? [body.lo[1] - c, body.hi[1] + c] : [body.lo[2] - (item.under ?? 0) - (slack ?? 0), s.hi[2]! + 1];
  const [u0, u1, v0, v1] = [u[0] <= s.lo[0]! + e, u[1] >= s.hi[0]! - e, v[0] <= s.lo[b]! + e, v[1] >= s.hi[b]! - e];
  const [low, high] = [v[0] - s.lo[b]!, s.hi[b]! - v[1]];
  const how = (v0 && v1) || (u0 && u1 && !v0 && !v1) ? 'cut' : u0 || u1 || v0 || v1 ? 'notch' : 'hole';
  const left = how === 'cut' ? 0 : v1 ? low : v0 ? high : how === 'notch' ? Math.min(low, high) : Math.min(low, high, u[0] - s.lo[0]!, s.hi[0]! - u[1]);
  return { how, a, u: [u0 ? s.lo[0]! - 1 : u[0], u1 ? s.hi[0]! + 1 : u[1]], v: [v0 ? s.lo[b]! - 1 : v[0], v1 ? s.hi[b]! + 1 : v[1]], wide: Math.min(u[1], s.hi[0]!) - Math.max(u[0], s.lo[0]!), deep: Math.min(v[1], s.hi[b]!) - Math.max(v[0], s.lo[b]!), left };
}
const ORDER = ['body', 'air', 'under', 'drain'] as const;
/** 서랍을 빼는 쪽이 이 틀의 축이면 그 축과 부호 */
const axisOf = (way: V3): readonly [Axis, number] | null => { const c = way.findIndex((v) => Math.abs(v) === 1); return c === 0 || c === 1 ? [c, way[c]!] : null; };

/** 634차: 본체의 가운데가 구멍의 가운데에서 벗어난 만큼. 표의 구멍에서 잰 것이라, 이미 난 구멍이면 그 가운데에 표의 구멍을 둔 것으로 본다 */
const asideOf = ({ w, d, c, e, ox, oy }: Drop, size: P2): P2 => [ox === null || w === null ? 0 : ox + w / 2 - (c ?? size[0]) / 2, oy === null || d === null ? 0 : oy + d / 2 - (e ?? size[1]) / 2];
/** 구멍의 가운데를 그 자리에 두었을 때의 모든 것 */
function lookAt(site: Site, [cx, cy]: P2, book: DropBook, notch: boolean, seam: N, others: readonly { seat: number; hole: Rect; rim: Rect | null }[]): Pick<DropGot, 'hole' | 'boxes' | 'bumps' | 'misfits' | 'off' | 'margins' | 'thin' | 'over' | 'nears' | 'seam' | 'drain' | 'wire'> {
  const { item, size, r, z, rings, mates } = site;
  const hole = around([cx, cy], size);
  const [z0, z1] = z;
  const boxes: DropGot['boxes'] = {};
  const flat = (q: Rect, lo: number, hi: number): Box => ({ lo: [q.lo[0], q.lo[1], lo], hi: [q.hi[0], q.hi[1], hi] });
  const full = item.w !== null && item.d !== null && item.h !== null;
  let drain: V3 | null = null, wire: V3 | null = null;
  if (full) {
    const [ax, ay] = asideOf(item, size);
    const plan = around([cx + ax, cy + ay], [item.w!, item.d!]);
    const low = z1 - item.h!;
    boxes.body = flat(plan, low, z1);
    if (item.air && low < z0) boxes.air = flat(grown(plan, item.air), low, z0);
    if (item.under) boxes.under = flat(plan, low - item.under, low);
    const spot = (x: N, y: N): V3 | null => (x === null || y === null ? null : [plan.lo[0] + x, plan.lo[1] + y, low]);
    [drain, wire] = [item.kind === 'sink' ? spot(item.px, item.py) : null, spot(item.qx, item.qy)];
    if (drain && item.pd && item.ph) boxes.drain = flat(around([drain[0], drain[1]], [item.pd, item.pd]), low - item.ph, low);
  }
  const rim = item.f !== null && item.g !== null ? around([cx, cy], [item.f, item.g]) : null;
  if (rim) boxes.rim = flat(rim, z1, z1 + LIP);
  // ── 부딪힘 ──
  const bumps: Bump[] = [];
  for (const { k, s, role, shell } of site.solids) {
    const zone = ORDER.find((x) => boxes[x] && biteOf(s, boxes[x], shell));
    if (zone) {
      const by = biteOf(s, boxes[zone]!, shell)!;
      const carve = zone !== 'drain' && boxes.body ? carveOf(s, role, site, boxes.body, book) : null;
      const dug = notch && !!carve && carve.how !== 'cut' && (book.keep === null || carve.left >= book.keep - GRAIN);
      bumps.push({ k, zone, role, by, ...(carve ? { carve } : {}), ...(dug ? { dug } : {}) });
      const rest = dug && boxes.drain ? stays(s, boxes.drain, carve) : null;
      if (rest) bumps.push({ k, zone: 'drain', role, by: rest });
    }
    if (boxes.rim && role !== 'top') { const by = biteOf(s, boxes.rim, shell); if (by) bumps.push({ k, zone: 'rim', role, by }); }
  }
  for (const { parts, way, long } of site.drawers) {
    const axis = axisOf(way);
    let hit: Bump | null = null;
    for (const zone of ORDER) {
      const box = boxes[zone];
      if (!box || hit) continue;
      for (const { k, s } of parts) {
        const see = (by: V3, pull: number): void => { if (!hit) hit = { k, zone, role: 'drawer', by, pull }; else { if (pull < hit.pull! - 1e-9) [hit.pull, hit.k] = [pull, k]; hit.by = hit.by.map((v, c) => Math.max(v, by[c]!)) as V3; } };
        if (axis) {
          const [c, sign] = axis;
          // 서랍이 그쪽으로 가는 것은 상자가 반대로 늘어난 것과 같다
          const by = biteOf(s, sign > 0 ? grow(box, c, long, 0) : grow(box, c, 0, long));
          if (!by) continue;
          const pull = shadow(s, c, box).reduce((m, [p, q]) => { const t = sign > 0 ? Math.max(0, box.lo[c] - q) : Math.max(0, p - box.hi[c]); return (sign > 0 ? p + t < box.hi[c] : q - t > box.lo[c]) && t <= long ? Math.min(m, t) : m; }, Infinity);
          by[c] = 0;
          if (Number.isFinite(pull)) see(by, pull);
        } else for (let t = 0; ; t = Math.min(long, t + PULL)) { const by = biteOf(t ? moved(s, way.map((v) => v * t) as V3) : s, box); if (by) see([by[0], by[1], by[2]], t); if (t >= long) break; }
      }
    }
    if (hit) bumps.push(hit);
  }
  // ── 상판 ──
  const misfits: Misfit[] = [];
  const had = site.had >= 0;
  if (item.w !== null && item.d !== null && (item.w > size[0] + GRAIN || item.d > size[1] + GRAIN)) misfits.push(had ? 'tight' : 'big');
  else if (item.w !== null && item.d !== null && asideOf(item, size).some((v, c) => Math.abs(v) + (c ? item.d! : item.w!) / 2 > size[c]! / 2 + GRAIN)) misfits.push('beyond');
  if (rim && (item.f! <= size[0] + GRAIN || item.g! <= size[1] + GRAIN)) misfits.push(had ? 'loose' : 'rim');
  if (!had && item.r !== null && 2 * item.r > Math.min(size[0], size[1]) + GRAIN) misfits.push('round');
  const rest = rings.filter((_, i) => i !== site.had);
  const off = !inside(rings[0]!, [cx, cy]) || rest.some((l, i) => (i > 0 && inside(l, [cx, cy])) || edgesOf(l).some((e) => through(e, hole)));
  const margins: DropGot['margins'] = {};
  const over = rim && !off ? beyondBy(rim, rings[0]!, mates) : 0;
  const thin = off ? null : rest.reduce((m, l) => edgesOf(l).reduce((n, e) => Math.min(n, toRound(e, hole, r)), m), Infinity);
  if (!off) for (const side of SIDES) {
    const [c, way] = side === 'left' ? [0, -1] as const : side === 'right' ? [0, 1] as const : side === 'front' ? [1, -1] as const : [1, 1] as const;
    const ref = way < 0 ? hole.lo[c] : hole.hi[c];
    const edge = edgeBy(rings[0]!, hole, side, ref, mates);
    if (edge) margins[side] = { by: edge.by, need: edge.seam ? null : item[c ? side as 'front' | 'back' : 'side'], ...(edge.seam ? { seam: true as const } : {}) };
  }
  const joint = mates.length ? { by: mates.reduce((m, l) => edgesOf(l).reduce((n, e) => Math.min(n, toRound(e, hole, r)), m), Infinity), need: seam } : null;
  return { hole, boxes, bumps, misfits, off, margins, thin, over, seam: joint, drain, wire, nears: others.map((o) => ({ seat: o.seat, by: apart(hole, o.hole), need: book.gap, rims: !!rim && !!o.rim && apart(rim, o.rim) < 0 - GRAIN })) };
}
/** 그 축으로 옮길 때 답이 달라질 수 있는 거리들 */
function stepsAlong(site: Site, c: 0 | 1, now: ReturnType<typeof lookAt>, others: readonly { hole: Rect; rim: Rect | null }[], book: DropBook, seam: N, notch: boolean): number[] {
  const out: number[] = [];
  const e = c ? 0 : 1;
  const { item, rings, mates } = site;
  const hole = now.hole!;
  const fit = ([a, b]: Span, lo: number, hi: number): void => { out.push(a - hi, b - lo); };
  for (const zone of [...ORDER, 'rim'] as const) {
    const box = now.boxes[zone];
    if (!box) continue;
    for (const { s, role, shell } of site.solids) {
      if (zone === 'rim' && role === 'top') continue;
      const spans = shadow(s, c, box, shell);
      for (const x of spans) fit(x, box.lo[c], box.hi[c]);
      // 본체가 조금이라도 닿아야 파내는 가로대: 파내면 그 가로대에 걸리던 배수관도 빈다
      if (notch && zone !== 'rim' && zone !== 'drain' && now.boxes.body && carveOf(s, role, site, now.boxes.body, book)) for (const x of spans) fit(x, box.lo[c] + 2 * GRAIN, box.hi[c] - 2 * GRAIN);
      // 가로대의 끝까지 파내면 두 동강이 된다
      const cut = zone === 'body' ? carveOf(s, role, site, box, book) : null;
      if (cut) { const m = Math.max(book.slack ?? 0, item.air ?? 0); for (const at of [s.lo[c]!, s.hi[c]!]) out.push(at - (box.lo[c] - m), at - (box.hi[c] + m)); /* 634차: 그 끝을 막 넘어 살이 남는 자리 */ out.push(s.lo[c]! + 2 * GRAIN - (box.lo[c] - m), s.hi[c]! - 2 * GRAIN - (box.hi[c] + m)); if (book.keep !== null && c) out.push(s.lo[c]! + book.keep - (box.lo[c] - m), s.hi[c]! - book.keep - (box.hi[c] + m)); }
    }
    if (zone !== 'rim') for (const { parts, way, long } of site.drawers) {
      const axis = axisOf(way);
      const ext = axis ? (axis[1] > 0 ? grow(box, axis[0], long, 0) : grow(box, axis[0], 0, long)) : null;
      for (const { s } of parts) {
        if (ext) for (const x of shadow(s, c, ext)) fit(x, ext.lo[c], ext.hi[c]);
        else for (let t = 0; t <= long; t += PULL) for (const x of shadow(moved(s, way.map((v) => v * t) as V3), c, box)) fit(x, box.lo[c], box.hi[c]);
      }
    }
  }
  const rim = now.boxes.rim;
  const [low, high] = c ? [item.front ?? 0, item.back ?? 0] : [item.side ?? 0, item.side ?? 0];
  const cross_ = c ? [item.side ?? 0, item.side ?? 0] : [item.front ?? 0, item.back ?? 0];
  for (const l of rings) for (const x of edgesOf(l)) {
    for (const [lo, hi, p, q] of [[hole.lo, hole.hi, low, high], [hole.lo, hole.hi, 0, 0], ...(rim ? [[rim.lo, rim.hi, 0, 0]] : [])] as [readonly number[], readonly number[], number, number][]) {
      const cut = cutTo(x, e, lo[e]!, hi[e]!);
      if (cut) for (const v of cut) out.push(v[c] + p - lo[c]!, v[c] - q - hi[c]!);
      // 비스듬한 끝: 다른 쪽의 거리가 꼭 맞는 자리
      for (const at of [lo[e]! - (lo === hole.lo ? cross_[0]! : 0), hi[e]! + (lo === hole.lo ? cross_[1]! : 0)]) { const d = x[1][e] - x[0][e]; if (Math.abs(d) < 1e-9) continue; const t = (at - x[0][e]) / d; if (t < 0 || t > 1) continue; const v = x[0][c] + t * (x[1][c] - x[0][c]); out.push(v - lo[c]!, v - hi[c]!); }
      for (const v of x) out.push(v[c] - lo[c]!, v[c] - hi[c]!);
    }
  }
  // 이웃한 상판의 귀에서 끝이 이음으로 바뀐다
  for (const l of mates) for (const p of l) for (const { lo, hi } of rim ? [hole, rim] : [hole]) out.push(p[c] - lo[c]!, p[c] - hi[c]!);
  // 634차: 이음의 줄에서 구멍의 둘레(귀의 반지름까지)가 꼭 그만큼 떨어지는 두 자리. 구멍이 이음을 지나고 있어도 안다
  if (seam !== null) for (const l of mates) for (const x of edgesOf(l)) {
    const long = Math.hypot(x[1][0] - x[0][0], x[1][1] - x[0][1]);
    if (long < GRAIN) continue;
    const n: P2 = [(x[1][1] - x[0][1]) / long, (x[0][0] - x[1][0]) / long];
    if (Math.abs(n[c]) < 0.02) continue;
    const at = ([0, 1] as const).reduce<number>((m, a) => m + n[a] * ((hole.lo[a] + hole.hi[a]) / 2 - x[0][a]), 0);
    const half = ([0, 1] as const).reduce<number>((m, a) => m + Math.abs(n[a]) * ((hole.hi[a] - hole.lo[a]) / 2 - site.r), site.r) + seam;
    out.push((half - at) / n[c], (0 - half - at) / n[c]);
  }
  // 이음의 끝점에서 비스듬히 그만큼 떨어지는 자리
  if (seam !== null) for (const l of mates) for (const p of l) { const far = seam + site.r; const off = Math.max(0, hole.lo[e]! + site.r - p[e]!, p[e]! - hole.hi[e]! + site.r); if (off < far) { const by = Math.sqrt(far * far - off * off); out.push(p[c] + by - hole.lo[c] - site.r, p[c] - by - hole.hi[c] + site.r); } }
  for (const o of others) { const g = book.gap ?? 0; out.push(o.hole.hi[c] + g - hole.lo[c], o.hole.lo[c] - g - hole.hi[c]); if (rim && o.rim) out.push(o.rim.hi[c] - rim.lo[c], o.rim.lo[c] - rim.hi[c]); }
  return out;
}

/** 놓을 기구들의 답(kept.seats의 차례) */
export function* dropAll(ask: DropAsk): Generator<void, DropGot[]> {
  const { model, book, kept, seam } = ask;
  const limits = new Map(model.solids.map((s, k): [number, Box] => { const b: Box = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] }; for (let i = 0; i < s.tris.length; i++) { const c = (i % 3) as Axis; b.lo[c] = Math.min(b.lo[c], s.tris[i]!); b.hi[c] = Math.max(b.hi[c], s.tris[i]!); } return [k, b]; }));
  yield;
  const sites: ReturnType<typeof siteOf>[] = [];
  for (const seat of kept.seats) { sites.push(siteOf(ask, seat, named(book.items, seat.item), limits)); yield; }
  /** 다른 기구의 네모를 이 기구의 장의 틀로 */
  const into = (from: number, to: number, r: Rect): Rect => {
    const [p, q] = [model.units[from]!.sight.frame, model.units[to]!.sight.frame];
    const l = ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([a, b]): P2 => { const [x, y] = [a ? r.hi[0] : r.lo[0], b ? r.hi[1] : r.lo[1]]; const w = [0, 1].map((c) => p[0][c]! * x + p[1][c]! * y); return [q[0][0]! * w[0]! + q[0][1]! * w[1]!, q[1][0]! * w[0]! + q[1][1]! * w[1]!]; });
    return { lo: [l.reduce((m, v) => Math.min(m, v[0]), Infinity), l.reduce((m, v) => Math.min(m, v[1]), Infinity)], hi: [l.reduce((m, v) => Math.max(m, v[0]), -Infinity), l.reduce((m, v) => Math.max(m, v[1]), -Infinity)] };
  };
  const held = sites.map(({ site, at }) => (site && at ? { unit: site.unit, hole: around(at, site.size), rim: site.item.f !== null && site.item.g !== null ? around(at, [site.item.f, site.item.g]) : null } : null));
  const out: DropGot[] = [];
  for (const [i, { got, site, at }] of sites.entries()) {
    if (!site || !at) { out.push(got); continue; }
    const others = held.flatMap((h, j) => (h && j !== i ? [{ seat: j, hole: into(h.unit, site.unit, h.hole), rim: h.rim && into(h.unit, site.unit, h.rim) }] : []));
    const now = lookAt(site, at, book, kept.notch, seam, others);
    yield;
    const { item } = site;
    const blinds: Blind[] = NEED.flatMap(([b, l]) => (l.some((k) => item[k] === null) && !(b === 'r' && site.had >= 0) ? [b] : []));
    if (item.kind === 'sink' && ([item.px, item.py, item.pd, item.ph] as N[]).includes(null)) blinds.push('drain');
    if (others.length && book.gap === null) blinds.push('gap');
    if (site.mates.length && seam === null) blinds.push('seam');
    if (kept.notch && now.bumps.some((b) => b.carve && b.carve.how !== 'cut') && book.slack === null) blinds.push('slack');
    if (now.bumps.some((b) => b.dug) && book.keep === null) blinds.push('keep');
    const all: DropGot = { ...got, ...now, blinds, had: site.had >= 0 ? site.size : null };
    out.push(all);
    if (site.had >= 0 || !isBad(all) || all.misfits.length) continue;
    for (const c of [0, 1] as const) {
      const steps = [...new Set(stepsAlong(site, c, now, others, book, seam, kept.notch).filter((v) => Math.abs(v) > GRAIN).map((v) => +v.toFixed(4)))].sort((p, q) => Math.abs(p) - Math.abs(q));
      for (const way of [-1, 1] as const) for (const v of steps) {
        if (v * way < 0) continue;
        const to: P2 = c ? [at[0], at[1] + v] : [at[0] + v, at[1]];
        if (!inside(site.rings[0]!, to)) continue;
        const next = lookAt(site, to, book, kept.notch, seam, others);
        yield;
        if (!isBad({ ...all, ...next })) { all.moves.push({ side: c ? (way < 0 ? 'front' : 'back') : way < 0 ? 'left' : 'right', by: Math.abs(v) }); break; }
      }
    }
  }
  return out;
}

// ───────────────────────── 내기 ─────────────────────────

/** 상판에 낼 구멍과 가로대에서 파낼 자리(convert/fit.ts). from · dug: 그 하나가 어느 기구와 부품의 것인가 */
export function cutsOf(got: readonly DropGot[], model: Model): { ask: FitAsk; from: { seat: number; k: number }[]; dug: { seat: number; k: number }[] } {
  const ask: FitAsk & { notches: NonNullable<FitAsk['notches']> } = { adds: [], cuts: [], notches: [] };
  const [from, dug]: [{ seat: number; k: number }[], { seat: number; k: number }[]] = [[], []];
  for (const [seat, x] of got.entries()) {
    if (!x.hole || !x.plank || !x.item) continue;
    const { sight } = model.units[x.unit]!;
    const { frame } = sight;
    const world = (p: V3): V3 => [0, 1, 2].map((c) => model.base[c]! * model.mm + frame[0][c]! * p[0] + frame[1][c]! * p[1] + frame[2][c]! * p[2]) as V3;
    const punch = (k: number, { lo, hi }: Rect, r: number): void => {
      const s = sight.of(k);
      const board = { ...BOARD, lo: [...s.lo] as V3, hi: [...s.hi] as V3 };
      const [w, h] = [hi[0] - lo[0], hi[1] - lo[1]];
      ask.cuts.push(cutOf({ id: '', shape: r > 0 ? 'soft' : 'box', x: (lo[0] + hi[0]) / 2 - s.lo[0]!, y: (lo[1] + hi[1]) / 2 - s.lo[1]!, w, h, r: r > 0 ? r : null, far: [false, false], all: false }, board, model.aparts[k]![0]!, frame, model.base, model.mm));
      from.push({ seat, k });
    };
    if (!x.had) punch(x.plank.k, x.hole, x.item.r ?? 0);
    for (const { k, carve, dug: on } of x.bumps) {
      if (!carve || !on) continue;
      if (carve.how === 'hole') { punch(k, { lo: [carve.u[0], carve.v[0]], hi: [carve.u[1], carve.v[1]] }, 0); continue; }
      const s = sight.of(k);
      const at = (u: number, v: number): V3 => world(carve.a === 2 ? [u, v, s.lo[2]!] : [u, s.lo[1]!, v]);
      ask.notches.push({ i: model.aparts[k]![0]!, ring: [at(carve.u[0], carve.v[0]), at(carve.u[1], carve.v[0]), at(carve.u[1], carve.v[1]), at(carve.u[0], carve.v[1])], ...(carve.a === 1 ? { n: [...frame[1]] as V3 } : {}) });
      dug.push({ seat, k });
    }
  }
  const { notches, ...rest } = ask;
  return { ask: { ...rest, ...(notches.length ? { notches } : {}) }, from, dug };
}
/** 발주에 넣을 이름과 수 */
export function buysOf(got: readonly DropGot[]): [name: string, n: number][] {
  const out = new Map<string, number>();
  for (const { item } of got) if (item?.name) out.set(item.name, (out.get(item.name) ?? 0) + 1);
  return [...out];
}
