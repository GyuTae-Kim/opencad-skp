/**
 * 630차: 가전이 칸에 들어가는지(순수 셈, DOM 없음) — 가구의 빈 칸과 가구 사이의 빈 데를 찾고, 넣은 가전의 치수로 들어가는지, 남는 틈, 모자라면 무엇이 얼마나 막는지, 바람 구멍의 넓이, 문을 연 모습, 넣는 길, 콘센트, 바닥판의 처짐을 본다. 빈 네모를 찾는 셈은 convert/roomy.ts, 문은 convert/clash.ts, 처짐은 bearjob.ts의 것이다. 화면은 nicheview.ts, 종이는 nichepaper.ts, 기억은 nichestore.ts다.
 * 전에는 칸마다 재어 설명서와 견주었고, 안쪽 폭만 재어 앞 틀에 걸리거나 문을 여는 자리를 빼먹는 일이 있었다.
 *
 * - 값은 사람이 넣은 것만 쓴다. 넣지 않은 값의 견줌은 하지 않고 blinds에 적는다. 하나라도 보지 않았으면 ok가 아니다
 * - 칸의 앞: 칸의 양옆에 선 판(앞 틀이 있으면 틀)의 앞 끝 가운데 더 들어간 쪽이다. 앞으로 나온 상판의 끝은 깊이에 넣지 않는다. 가전의 몸은 거기에 앞을 맞추고, 문은 그 앞에 있다
 * - 자리: 「자리의 치수」를 넣었으면 그것이, 없으면 몸에 띄울 거리를 더한 것이 비어야 한다. 몸은 칸의 가운데에 놓는다
 * - 칸을 덮은 가구의 문은 떼고 넣는 것으로 본다. 그 문이 가전의 문과 함께 열리는지는 보지 않는다고 말한다
 * - 문을 여는 셈: 경첩 쪽 모서리가 몸의 옆면에서 정한 만큼(out) 나가며 돈다. 옆 장의 문과 서랍도 가전에 닿는지 열어 본다
 * - 일의 양: 칸마다 roomy.ts의 셈 두세 번, 가전마다 둘레의 문과 서랍의 수
 */
import { boxOfTris, type Leaf, type Motion, motionOf, type P2, pullOf, Sight, type Solid, sweepOf, swingOf, swung } from '../convert/clash';
import type { V3 } from '../convert/remesh';
import { type Face, FACES, type Obstacle, openIn, type Room, roomIn, trisIn, within } from '../convert/roomy';
import { actsOf, type Way } from '../convert/slides';
import { runsAt, type Seen, seenIn } from '../convert/unmake';
import type { Model } from './checkjob';
import type { Appliance, N, Seat } from './nichestore';

const [X, Y, Z] = [0, 1, 2] as const;
const EPS = 0.05;
/** 칸으로 볼 가장 작은 폭과 높이, 트인 쪽으로 더 살필 거리, 두른 판의 곁(mm) */
const [LEAST, PAST, NEAR] = [150, 300, 40];
/** 가구의 앞보다 이만큼 앞에서부터 비어 있어야 한다(앞 틀과 몰딩) */
const AHEAD = 60;
/** 앞 틀로 볼 가장 두꺼운 것(mm) */
const RIM = 60;
/** 벽으로 볼 판: 두께와 폭(checkjob.ts와 같다), 칸을 두를 만큼 깊은 판(mm) */
const [WALL, DEEP] = [[60, 600] as const, 200];
/** 두 가구 사이를 칸으로 볼 폭(mm) */
const GAP = [250, 1500] as const;
/** 구멍의 너머 이만큼까지 막은 것이 없어야 바람이 드나든다(mm. 화면에 적는다) */
export const VENT = 50;
/** 받치는 판보다 뒤로 이만큼까지는 나가도 된다(발이 뒤 끝보다 안쪽에 있다. mm) */
const HANG = 50;
/** 닫은 문이 겹친 것으로 볼 깊이(mm) */
const SHUT = 0.5;

/** 칸 하나 */
export interface Niche {
  /** model.units의 몇째와, 가구 사이면 오른쪽 가구 */
  unit: number;
  other?: number;
  at: Seat;
  /** 살필 데(가구의 틀에서)와 칸의 앞 */
  lo: V3;
  hi: V3;
  front: number;
  room: Room;
  /** 셈에서 뺄 것(solids의 번호): 칸을 덮은 가구의 문과, 파일에 그린 가전 */
  skip: ReadonlySet<number>;
  /** 앞 틀을 한 판으로 그려 문처럼 읽힌 것(solids의 번호): 열리지 않는다 */
  rims: ReadonlySet<number>;
  /** 칸을 덮은 가구의 문이 있다 */
  covered: boolean;
  /** 바닥이 막는 것 없이 가구가 선 바닥이다 */
  ground: boolean;
  /** 이 칸의 것이려면 품어야 할 자리: 빈 네모의 가운데나, 그린 가전의 가운데 */
  keep: readonly [number, number] | null;
}
export type Look = 'width' | 'high' | 'deep' | 'path' | 'shut' | 'swing' | 'beside' | 'vent' | 'plug' | 'sag' | 'lip' | 'body' | 'perch';
export interface Found {
  what: Look;
  /** 모자란 길이(mm)나 열린 각(도), 넓이(cm²) */
  by: number;
  /** 넣은 값 */
  of?: number;
  /** 어느 변인가, 막는 것(solids의 번호) */
  face?: Face;
  to: number[];
  /** 옆 가구의 문과 서랍(solids의 번호)이면 서랍인가 */
  own?: number[];
  drawer?: true;
  /** 경첩을 찾지 못해 두 쪽으로 열어 본 문이다 */
  guess?: true;
  /** 이것을 빼면 남는 모자람 */
  without?: number;
}
export type Blind = 'w' | 'h' | 'd' | 'side' | 'top' | 'back' | 'thick' | 'swing' | 'deg' | 'vtop' | 'vlow' | 'vback' | 'plug' | 'outlet' | 'kg' | 'stiff' | 'least' | 'cover' | 'open' | 'ground';
export interface Placed {
  niche: Niche;
  item: Appliance;
  /** 비어 있는 네모(필요한 만큼 들어가는 것이거나 가장 덜 모자란 것) */
  room: Room;
  /** 놓인 몸과 닫은 문(가구의 틀). 몸의 치수를 다 넣지 않았으면 null */
  body: { lo: V3; hi: V3 } | null;
  door: { lo: V3; hi: V3 } | null;
  /** 필요한 자리: 폭 · 깊이 · 높이 */
  need: V3 | null;
  /** 몸에서 변마다의 틈. 트인 쪽은 null */
  gaps: Record<Face, N> | null;
  finds: Found[];
  blinds: Blind[];
  /** 트인 변들 */
  open: Face[];
  /** 문마다 열리는 각까지(가장 작은 것). 넣은 각까지 다 열리면 그 각 */
  swing: { side: 'left' | 'right' | 'down'; deg: number }[];
  vents: { face: 'top' | 'low' | 'back'; need: number; open: number }[];
  sag: { mm: number; ratio: number | null } | null;
}
export type State = 'no' | 'blind' | 'ok';
export const stateOf = (x: Pick<Placed, 'finds' | 'blinds'>): State => (x.finds.length ? 'no' : x.blinds.length ? 'blind' : 'ok');
/** 재어 넣은 벽과 콘센트(모형의 자리, mm). fitview.ts around */
export interface Around {
  solids: Solid[];
  outlets: V3[];
}

const hullOf = (l: readonly Pick<Seen, 'lo' | 'hi'>[]): { lo: V3; hi: V3 } => l.reduce<{ lo: V3; hi: V3 }>((m, s) => ({ lo: m.lo.map((v, c) => Math.min(v, s.lo[c]!)) as V3, hi: m.hi.map((v, c) => Math.max(v, s.hi[c]!)) as V3 }), { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] });
/** 앞뒤로 그은 줄이 그 자리에서 살을 지나나 */
function solidAt({ q, lo, hi }: Seen, x: number, y: number, z: number): boolean {
  if (x < lo[X] || x > hi[X] || y < lo[Y] || y > hi[Y] || z < lo[Z] || z > hi[Z]) return false;
  const r = runsAt(q, Array.from({ length: q.length / 9 }, (_, k) => 9 * k), Y, X, Z, x, z);
  for (let k = 0; k + 1 < r.length; k += 2) if (r[k]! <= y && r[k + 1]! >= y) return true;
  return false;
}
/** 네모의 앞에서 본 넓이 가운데 그것이 덮은 몫 */
const cover = (s: Pick<Seen, 'lo' | 'hi'>, r: Pick<Room, 'lo' | 'hi'>): number => (Math.max(0, Math.min(s.hi[X], r.hi[X]) - Math.max(s.lo[X], r.lo[X])) * Math.max(0, Math.min(s.hi[Z], r.hi[Z]) - Math.max(s.lo[Z], r.lo[Z]))) / ((r.hi[X] - r.lo[X]) * (r.hi[Z] - r.lo[Z]));

const moved = new WeakMap<Model, Set<number>>();
/** 가구 하나를 볼 준비: 그 틀에서 본 것들과 바닥 */
class View {
  readonly sight: Sight;
  /** 문과 서랍(함께 움직이는 것까지)과, 멈춘 판들 */
  readonly moving: Set<number>;
  readonly body: number[];
  readonly hull: { lo: V3; hi: V3 };
  constructor(readonly model: Model, readonly unit: number, more: readonly Solid[], readonly floor: number) {
    const u = model.units[unit]!;
    const near = [...u.sight.near, ...more.map((_, k) => model.solids.length + k)];
    this.sight = more.length ? new Sight(u.sight.frame, [...model.solids, ...more], near) : u.sight;
    this.moving = moved.get(model) ?? new Set(model.units.flatMap(({ fronts: { leaves, drawers } }) => [...leaves.filter((x) => x.still !== 'low'), ...drawers].flatMap((x) => [...x.own, ...x.along])));
    moved.set(model, this.moving);
    // 나누지 않은 모형에는 벽도 이 가구의 것으로 들어 있다: 막기는 하지만 가구의 크기는 아니다
    this.body = u.ask.own.filter((i) => !this.moving.has(i) && !this.built(i));
    this.hull = hullOf((this.body.length ? this.body : u.ask.own).map((i) => this.sight.of(i)));
  }
  /** 벽이나 슬래브로 볼 두껍고 넓은 판 */
  built(i: number): boolean {
    const s = this.sight.of(i);
    const l = [X, Y, Z].map((c) => s.hi[c] - s.lo[c]).sort((a, b) => a - b) as V3;
    return l[0] >= WALL[0] && l[1] >= WALL[1];
  }
  /** 막는 것들. 방처럼 다른 것을 두른 것도 면은 막는다 */
  obstacles(skip: ReadonlySet<number>): Obstacle[] {
    return this.sight.near.filter((i) => !skip.has(i)).map((i) => ({ id: i, seen: this.sight.of(i) }));
  }
}
/** 두 부품이 앞에서 보아 그 변에 붙어 섰나: 변에서 NEAR 안, 변의 4할 넘게 */
function besideOf(v: View, r: Room, face: 'left' | 'right', skip: ReadonlySet<number>): number | null {
  const at = face === 'left' ? r.lo[X] : r.hi[X];
  let front: number | null = null;
  /** 638차: 판이 아닌데 그 변을 막고 선 것(갈수록 좁아지는 옆판). 판이 없을 때만 그것이 칸의 옆이다 */
  let other: number | null = null;
  for (const i of v.sight.near) {
    if (skip.has(i) || v.built(i)) continue;
    const s = v.sight.of(i);
    const edge = face === 'left' ? s.hi[X] : s.lo[X];
    if ((i !== r.by[face] && Math.abs(edge - at) > NEAR) || Math.min(s.hi[Z], r.hi[Z]) - Math.max(s.lo[Z], r.lo[Z]) < 0.4 * (r.hi[Z] - r.lo[Z]) || s.lo[Y] > r.lo[Y] + 0.5 * (r.hi[Y] - r.lo[Y])) continue;
    if (v.sight.solids[i]!.board) front = Math.min(front ?? Infinity, s.lo[Y]); else other = Math.min(other ?? Infinity, s.lo[Y]);
  }
  front ??= other;
  // 앞 틀을 한 판으로 그렸으면 두른 네모의 끝이 칸에서 멀다: 바로 그 변을 막은 앞의 얇은 판
  const k = r.by[face];
  if (k !== null && !skip.has(k) && v.sight.solids[k]!.board && !v.built(k)) { const s = v.sight.of(k); if (s.hi[Y] - s.lo[Y] <= RIM && s.hi[Y] < r.lo[Y] + 0.5 * (r.hi[Y] - r.lo[Y])) front = Math.min(front ?? Infinity, s.lo[Y]); }
  return front;
}
/** 살필 데에서 칸을 정한다: 가장 큰 빈 네모, 그 양옆의 앞, 덮은 문 */
function* nicheIn(v: View, lo: V3, hi: V3, base: Pick<Niche, 'unit' | 'other' | 'at' | 'keep'>, own: ReadonlySet<number>, middle: readonly [number, number] = [(lo[X] + hi[X]) / 2, (lo[Z] + hi[Z]) / 2]): Generator<void, Niche | null> {
  const { fronts } = v.model.units[v.unit]!;
  let skip = new Set(own);
  let front = lo[Y] + AHEAD;
  const all = v.obstacles(new Set([...own, ...v.moving]));
  // 살필 데의 가운데를 품은 것부터: 트인 쪽으로 더 살핀 데가 더 넓을 수 있다. 가운데에 무엇이 걸쳤으면 가장 큰 것
  const mid = base.keep ?? middle;
  let room = (yield* roomIn(all, { lo, hi, front, keep: mid })) ?? (base.keep ? null : yield* roomIn(all, { lo, hi, front }));
  if (!room) return null;
  let keep = base.keep ?? ([(room.lo[X] + room.hi[X]) / 2, (room.lo[Z] + room.hi[Z]) / 2] as const);
  // 칸 앞에 선 것: 살이 찬 것은 떼고 넣을 문이고, 가운데가 뚫린 것(한 판으로 그린 앞 틀)은 막는 것이다. 어느 것도 아니면 옆의 문이라 칸의 앞을 정하지 않는다
  let covers: { own: number[]; share: number }[] = [];
  const beside = new Set(v.moving);
  let rim = Infinity;
  const rims = new Set<number>();
  for (const x of [...fronts.leaves.filter((l) => l.still !== 'low'), ...fronts.drawers]) {
    const share = cover(x, room);
    if (x.hi[Y] > room.lo[Y] + 100 || share < 0.25 || x.own.some((i) => own.has(i))) continue;
    const { open, whole } = openIn(x.own.map((i) => ({ id: i, seen: v.sight.of(i) })), { lo: room.lo, hi: room.hi }, 'front', Math.max(1, room.lo[Y] - x.lo[Y] + 1));
    if ((whole - open) / whole > 0.6 * share) covers.push({ own: [...x.own, ...x.along], share });
    else if (share > 0.5) { rim = Math.min(rim, x.lo[Y]); for (const i of x.own) { beside.delete(i); rims.add(i); } }
  }
  // 칸의 앞을 거의 다 덮은 것만 뗀다: 앞에서만 내려온 가로대도 문짝처럼 보일 수 있다
  if (covers.reduce((n, x) => n + x.share, 0) < 0.7) covers = [];
  skip = new Set([...own, ...covers.flatMap((x) => x.own)]);
  const sides = (['left', 'right'] as const).map((f) => besideOf(v, room!, f, new Set([...skip, ...beside]))).filter((y) => y !== null);
  const ends = (['top', 'low'] as const).flatMap((f) => { const k = room!.by[f]; return k === null || k >= v.model.solids.length ? [] : [v.sight.of(k).lo[Y]]; });
  const inner = sides.length ? sides : ends;
  front = Math.min(rim, inner.length ? inner.reduce((a, b) => Math.max(a, b)) : front);
  const now = v.obstacles(skip);
  room = (yield* roomIn(now, { lo, hi, front, keep })) ?? (base.keep ? null : yield* roomIn(now, { lo, hi, front }));
  if (!room) return null;
  if (!base.keep) keep = [(room.lo[X] + room.hi[X]) / 2, (room.lo[Z] + room.hi[Z]) / 2];
  return { ...base, keep, lo, hi, front, room, skip, rims, covered: covers.length > 0, ground: room.by.low === null && Math.abs(room.lo[Z] - v.floor) < 1 };
}
/** 모형의 모든 칸: 가구마다 판으로 두른 빈 데와, 나란한 두 가구 사이의 빈 데 */
export function* nichesOf(model: Model, around: Around): Generator<void, Niche[]> {
  const floor = floorOf(model);
  const out: Niche[] = [];
  const views = model.units.map((_, k) => new View(model, k, around.solids, floor));
  for (const v of views) {
    for (const n of yield* cellsIn(v)) out.push(n);
    yield;
  }
  for (const v of views) for (const w of views) {
    if (v === w || dot(v.sight.frame[0], w.sight.frame[0]) < 0.9998) continue;
    const p = v.hull;
    // 저마다의 틀에서 본 자리로 먼저 거른다: 두 틀의 각이 1.2°까지 다를 수 있다
    const slack = 5 + 0.03 * [...p.lo, ...p.hi, ...w.hull.lo, ...w.hull.hi].reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    if (w.hull.lo[X] - p.hi[X] < GAP[0] - slack || w.hull.lo[X] - p.hi[X] > GAP[1] + slack || Math.abs(w.hull.lo[Y] - p.lo[Y]) > 100 + slack) continue;
    const q = hullOf(w.body.map((i) => seenIn(v.sight.frame, model.solids[i]!.tris)));
    const wide = q.lo[X] - p.hi[X];
    if (wide < GAP[0] || wide > GAP[1] || Math.abs(q.lo[Y] - p.lo[Y]) > 100 || Math.min(p.hi[Z], q.hi[Z]) - Math.max(p.lo[Z], q.lo[Z]) < 300) continue;
    // 그 사이에 다른 가구가 서 있으면 빈 데가 아니다
    const [lo, hi]: [V3, V3] = [[p.hi[X] - 30, Math.min(p.lo[Y], q.lo[Y]) - AHEAD, Math.max(p.lo[Z], q.lo[Z]) - (p.lo[Z] - floor < 5 ? 0 : PAST)], [q.lo[X] + 30, Math.max(p.hi[Y], q.hi[Y]) + PAST, Math.min(p.hi[Z], q.hi[Z]) + PAST]];
    const [u, r] = [v, w].map((k) => model.units[k.unit]!.unit?.no ?? 0) as [number, number];
    const got = yield* nicheIn(v, lo, hi, { unit: v.unit, other: w.unit, at: { u, v: r, x: 0.5, z: 0.5 }, keep: null }, new Set());
    if (got && big(got.room) && got.room.hi[X] - got.room.lo[X] > 0.6 * wide) out.push(got);
    yield;
  }
  return out;
}
export const floorOf = (model: Model): number => model.units.reduce((m, { ask }) => ask.own.reduce((n, i) => Math.min(n, boxOfTris(model.solids[i]!.tris)[0][2]), m), Infinity);
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const big = (r: Room): boolean => r.hi[X] - r.lo[X] >= LEAST && r.hi[Z] - r.lo[Z] >= LEAST && r.hi[Y] - r.lo[Y] >= LEAST;
/** 가구를 앞에서 본 네모에서의 자리 */
export const shareOf = ({ lo, hi }: { lo: V3; hi: V3 }, x: number, z: number): [number, number] => [(x - lo[X]) / (hi[X] - lo[X]), (z - lo[Z]) / (hi[Z] - lo[Z])];
/** 가구 하나의 빈 칸들. 깊은 판들의 가운데마다 앞에서 본 단면을 자른다: 나누지 않은 모형에는 앞의 섬이나 깊이가 다른 장이 함께 든다 */
function* cellsIn(v: View): Generator<void, Niche[]> {
  const mids: number[] = [];
  for (const i of v.body) { const s = v.sight.of(i); const y = (s.lo[Y] + s.hi[Y]) / 2; if (s.hi[Y] - s.lo[Y] >= DEEP && mids.every((m) => Math.abs(m - y) > 100)) mids.push(y); }
  const out: Niche[] = [];
  const same = (p: Room, q: Room): boolean => [X, Y, Z].every((c) => Math.abs(p.lo[c] - q.lo[c]) < 1 && Math.abs(p.hi[c] - q.hi[c]) < 1);
  for (const y of mids) for (const n of yield* cellsAt(v, y + 0.013)) if (!out.some((o) => same(o.room, n.room))) out.push(n);
  // 왼쪽 아래부터
  return out.sort((a, b) => a.room.lo[X] - b.room.lo[X] || a.room.lo[Z] - b.room.lo[Z]);
}
/** 앞에서 mid만큼 들어간 단면을 판의 끝마다 나눈 칸으로 보고, 이어진 빈 칸들을 하나로 묶는다 */
function* cellsAt(v: View, mid: number): Generator<void, Niche[]> {
  const { sight, body } = v;
  const cut = body.map((i) => sight.of(i)).filter((s) => s.lo[Y] < mid && s.hi[Y] > mid);
  const hull = hullOf(cut);
  const lines = (c: 0 | 2): number[] => [...new Set([hull.lo[c], hull.hi[c], ...cut.flatMap((s) => (s.square ? [s.lo[c], s.hi[c]] : Array.from({ length: 9 }, (_, k) => s.lo[c] + ((s.hi[c] - s.lo[c]) * k) / 8)))].map((x) => Math.round(x * 100) / 100))].sort((a, b) => a - b).filter((x, k, l) => !k || x - l[k - 1]! > 0.3);
  const [xs, zs] = [lines(X), lines(Z)];
  const [n, m] = [xs.length - 1, zs.length - 1];
  /** 판 하나가 그 칸의 셋에 하나 넘게를 채우나. 가운데에 바람 구멍을 낸 밑판도 두 칸을 가른다 */
  const filled = (x0: number, x1: number, z0: number, z1: number): boolean => cut.some((s) => { if (s.lo[X] >= x1 || s.hi[X] <= x0 || s.lo[Z] >= z1 || s.hi[Z] <= z0) return false; let k = 0; for (const f of [0.087, 0.313, 0.687, 0.913]) for (const g of [0.093, 0.319, 0.681, 0.907]) if (solidAt(s, x0 + f * (x1 - x0), mid, z0 + g * (z1 - z0))) k++; return k > 5; });
  const free = new Uint8Array(Math.max(0, n * m));
  for (let i = 0; i < n; i++) { for (let j = 0; j < m; j++) free[i * m + j] = filled(xs[i]!, xs[i + 1]!, zs[j]!, zs[j + 1]!) ? 0 : 1; if (i % 8 === 7) yield; }
  const out: Niche[] = [];
  const done = new Uint8Array(free.length);
  for (let k = 0; k < free.length; k++) {
    if (!free[k] || done[k]) continue;
    const group = [k];
    done[k] = 1;
    let [i0, i1, j0, j1] = [n, -1, m, -1];
    for (const c of group) {
      const [i, j] = [Math.floor(c / m), c % m];
      [i0, i1, j0, j1] = [Math.min(i0, i), Math.max(i1, i), Math.min(j0, j), Math.max(j1, j)];
      for (const [a, b] of [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]] as const) { const e = a * m + b; if (a >= 0 && a < n && b >= 0 && b < m && free[e] && !done[e]) { done[e] = 1; group.push(e); } }
    }
    const [x0, x1, z0, z1] = [xs[i0]!, xs[i1 + 1]!, zs[j0]!, zs[j1 + 1]!];
    if (x1 - x0 < LEAST || z1 - z0 < LEAST) continue;
    const past = (at: number, edge: number, by: number): number => (Math.abs(at - edge) < 0.5 ? by : 30);
    // 바닥에 선 가구의 아래가 트였으면 바닥까지다
    const bare = Math.abs(z0 - hull.lo[Z]) < 0.5;
    const ground = bare && hull.lo[Z] - v.floor < 5;
    const low = bare ? (ground ? z0 : z0 - PAST) : z0 - 30;
    // 옆이 트인 칸은 밑판이 받치는 데까지다. 바닥에 선 칸이면 그 옆까지 본다
    const side = ground ? PAST : 0;
    const [lo, hi]: [V3, V3] = [[x0 - past(x0, hull.lo[X], side), hull.lo[Y] - AHEAD, low], [x1 + past(x1, hull.hi[X], side), hull.hi[Y] + PAST, z1 + past(z1, hull.hi[Z], PAST)]];
    const got = yield* nicheIn(v, lo, hi, { unit: v.unit, at: { u: v.model.units[v.unit]!.unit?.no ?? 0, x: 0, z: 0 }, keep: null }, new Set(), [(x0 + x1) / 2, (z0 + z1) / 2]);
    yield;
    // 트인 쪽으로 더 살핀 데가 옆 장의 속이면 이 칸이 아니다
    if (!got || !big(got.room) || Math.min(got.room.hi[X], x1) - Math.max(got.room.lo[X], x0) < 0.5 * (got.room.hi[X] - got.room.lo[X])) continue;
    const c = [(got.room.lo[X] + got.room.hi[X]) / 2, (got.room.lo[Z] + got.room.hi[Z]) / 2] as const;
    const [sx, sz] = shareOf(v.hull, c[0], c[1]);
    out.push({ ...got, at: { ...got.at, x: sx, z: sz } });
  }
  return out;
}
/** 기억한 칸을 지금의 모형에서. 없으면 null */
export function seatIn(l: readonly Niche[], at: Seat, model: Model): Niche | null {
  const mine = l.filter((n) => (model.units.length === 1 || n.at.u === at.u) && (n.at.v ?? 0) === (at.v ?? 0));
  if (at.v) return mine[0] ?? null;
  const hull = (n: Niche): { lo: V3; hi: V3 } => new View(model, n.unit, [], 0).hull;
  const far = mine.map((n) => { const h = hull(n); const [a, b] = [shareOf(h, n.room.lo[X], n.room.lo[Z]), shareOf(h, n.room.hi[X], n.room.hi[Z])]; return { n, by: Math.max(a[0] - at.x, at.x - b[0], a[1] - at.z, at.z - b[1], 0) }; }).sort((p, q) => p.by - q.by || Math.abs(p.n.at.x - at.x) + Math.abs(p.n.at.z - at.z) - Math.abs(q.n.at.x - at.x) - Math.abs(q.n.at.z - at.z));
  return far[0] && far[0].by < 0.02 ? far[0].n : null;
}
/** 파일에 그린 가전(solids의 번호들)의 둘레의 칸 */
export function* nicheAround(model: Model, around: Around, own: readonly number[], marks: string[]): Generator<void, Niche | null> {
  const floor = floorOf(model);
  let best: { v: View; box: { lo: V3; hi: V3 }; by: number } | null = null;
  for (let k = 0; k < model.units.length; k++) {
    if (model.units[k]!.ask.own.every((i) => own.includes(i))) continue;
    const v = new View(model, k, around.solids, floor);
    const box = hullOf(own.map((i) => v.sight.of(i)));
    const gap = Math.hypot(...[X, Y, Z].map((c) => Math.max(0, v.hull.lo[c] - box.hi[c], box.lo[c] - v.hull.hi[c])));
    if (!best || gap < best.by) best = { v, box, by: gap };
    yield;
  }
  if (!best) return null;
  const { v, box } = best;
  const [cx, cz] = [(box.lo[X] + box.hi[X]) / 2, (box.lo[Z] + box.hi[Z]) / 2];
  const [x, z] = shareOf(v.hull, cx, cz);
  const lo: V3 = [box.lo[X] - PAST, Math.min(v.hull.lo[Y], box.lo[Y]) - AHEAD, box.lo[Z] - floor < 5 ? floor : box.lo[Z] - PAST];
  const hi: V3 = [box.hi[X] + PAST, Math.max(v.hull.hi[Y], box.hi[Y]) + PAST, box.hi[Z] + PAST];
  return yield* nicheIn(v, lo, hi, { unit: v.unit, at: { u: model.units[v.unit]!.unit?.no ?? 0, x, z, own: marks }, keep: [cx, cz] }, new Set(own));
}

/** 두 귀로 적은 네모의 겉 */
export function boxTris(lo: ArrayLike<number>, hi: ArrayLike<number>): number[] {
  const p = (k: number): number[] => [k & 1 ? hi[0]! : lo[0]!, k & 2 ? hi[1]! : lo[1]!, k & 4 ? hi[2]! : lo[2]!];
  return [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]].flatMap(([a, b, c, d]) => [a!, b!, c!, a!, c!, d!].flatMap(p));
}
/** 가구의 틀 → 모형의 자리 */
export const toModel = (f: Sight['frame'], q: ArrayLike<number>): Float64Array => { const out = new Float64Array(q.length); for (let k = 0; k < q.length; k += 3) for (let c = 0; c < 3; c++) out[k + c] = q[k]! * f[0][c]! + q[k + 1]! * f[1][c]! + q[k + 2]! * f[2][c]!; return out; };

export interface PlaceAsk {
  way: (key: string) => Way;
  /** 바닥판 하나(solids의 번호)에 무게를 놓았을 때의 처짐. 셈하지 못하면 까닭 */
  sag: (k: number, unit: number, kg: number) => Generator<void, { mm: number; ratio: number | null } | 'stiff'>;
}
/** 문이 deg만큼 열렸을 때 몸의 옆면 밖으로 나간 거리까지 옮긴 자세 */
export const doorAt = (m: Motion, out: number, deg: number): ((u: number, v: number) => P2) => { const go = swung(m, deg); const by = out * Math.sin((Math.min(90, deg) * Math.PI) / 180); return (u, v) => { const [a, b] = go(u, v); return [a - by, b]; }; };

/** 가전 하나를 칸 하나에 놓아 본다 */
export function* placeIn(model: Model, around: Around, niche: Niche, item: Appliance, ask: PlaceAsk): Generator<void, Placed> {
  const v = new View(model, niche.unit, around.solids, floorOf(model));
  const { sight } = v;
  const [finds, blinds]: [Found[], Set<Blind>] = [[], new Set()];
  const size: [N, N, N] = [item.w, item.d, item.h];
  for (const [k, name] of (['w', 'd', 'h'] as const).entries()) if (size[k] === null) blinds.add(name);
  const [rw, rd, rh] = [item.rw, item.rd, item.rh];
  /** 자리의 치수를 넣었으면 그것이 먼저다. 띄울 거리도 자리의 치수도 없으면 보지 않은 것이다 */
  const need = [rw ?? (item.w === null ? null : item.w + 2 * (item.side ?? 0)), rd ?? (item.d === null ? null : item.d + (item.back ?? 0)), rh ?? (item.h === null ? null : item.h + (item.top ?? 0))] as [N, N, N];
  if (rw === null && item.side === null) blinds.add('side');
  if (rd === null && item.back === null) blinds.add('back');
  if (rh === null && item.top === null) blinds.add('top');
  const known = need.every((x) => x !== null);
  const [w, d, h] = need.map((x, c) => Math.max(x ?? 0, size[c] ?? 0)) as [number, number, number];
  const obstacles = v.obstacles(niche.skip);
  const range = { lo: niche.lo, hi: niche.hi, front: niche.front, keep: niche.keep };
  // 필요한 자리가 살필 데보다 넓을 수도 있다: 트인 쪽은 그만큼 더 본다
  const [lo, hi]: [V3, V3] = [[...niche.lo], [...niche.hi]];
  // 깊이는 필요한 만큼만 본다: 뒤로 가며 좁아지는 옆판은 가전의 뒤 끝까지만 막는다
  if (d) hi[Y] = niche.front + d;
  if (niche.room.by.top === null) hi[Z] = Math.max(hi[Z], niche.room.lo[Z] + h + 10);
  if (niche.ground && niche.room.by.left === null) lo[X] = Math.min(lo[X], niche.room.hi[X] - w - 10);
  if (niche.ground && niche.room.by.right === null) hi[X] = Math.max(hi[X], niche.room.lo[X] + w + 10);
  const room = (yield* roomIn(obstacles, { ...range, lo, hi, need: [w, d, h] })) ?? niche.room;
  const have: V3 = [room.hi[X] - room.lo[X], room.hi[Y] - niche.front, room.hi[Z] - room.lo[Z]];
  const open = FACES.filter((f) => (f === 'back' ? niche.room : room).by[f] === null && !(f === 'low' && niche.ground));
  if (open.includes('back')) blinds.add('open');
  if (niche.covered) blinds.add('cover');
  // ── 폭 · 깊이 · 높이 ──
  const lacks = ([[X, 'width', ['left', 'right']], [Y, 'deep', ['back']], [Z, 'high', ['low', 'top']]] as const).flatMap(([c, what, faces]) => { const by = [w, d, h][c]! - have[c]; return (need[c] !== null || size[c] !== null) && by > EPS ? [{ c, what, faces, by }] : []; });
  for (const { c, what, faces, by } of lacks) {
    const to = [...new Set(faces.flatMap((f) => room.by[f] ?? []))];
    // 막는 것을 하나씩 빼고 다시 본다: 무엇을 옮기면 되는지
    let without: number | undefined;
    let pick: number | null = null;
    for (const k of to) {
      // 칸을 두른 판은 치울 수 있는 것이 아니다: 그 변의 6할 넘게를 이룬 것
      const [p, q] = c === X ? ([Y, Z] as const) : c === Y ? ([X, Z] as const) : ([X, Y] as const);
      const s = sight.of(k);
      const share = ([p, q] as const).reduce<number>((m, a) => m * (Math.max(0, Math.min(s.hi[a], room.hi[a]) - Math.max(s.lo[a], room.lo[a])) / (room.hi[a] - room.lo[a])), 1);
      if (share > 0.6) continue;
      const got = yield* roomIn(obstacles.filter((o) => o.id !== k), { ...range, lo, hi, need: [w, d, h] });
      const left = got ? Math.max(0, [w, d, h][c]! - [got.hi[X] - got.lo[X], got.hi[Y] - niche.front, got.hi[Z] - got.lo[Z]][c]!) : by;
      if (left < by - 1 && (without === undefined || left < without)) [without, pick] = [left, k];
    }
    finds.push({ what, by, of: [w, d, h][c]!, to: pick === null ? to : [pick, ...to.filter((k) => k !== pick)], ...(without === undefined ? {} : { without }) });
  }
  if (([[item.w, rw], [item.d, rd], [item.h, rh]] as const).some(([a, b]) => a !== null && b !== null && b < a - EPS)) finds.push({ what: 'body', by: 0, to: [] });
  const base: Placed = { niche, item, room, body: null, door: null, need: known ? [w, d, h] : null, gaps: null, finds, blinds: [], open, swing: [], vents: [], sag: null };
  const done = (more: Partial<Placed> = {}): Placed => ({ ...base, ...more, blinds: [...blinds] });

  // ── 바람 구멍 ──
  const vents: Placed['vents'] = [];
  for (const [face, key] of [['top', 'vtop'], ['low', 'vlow'], ['back', 'vback']] as const) {
    const cm = item[key];
    if (cm === null) { blinds.add(key); continue; }
    if (!cm) continue;
    if (face === 'low' && niche.ground) { blinds.add('ground'); continue; }
    // 앞 틀의 두께 안은 밑판과 윗판의 앞이라 뚫린 것이 아니다
    const plate = niche.room.by[face];
    const from = face === 'back' || plate === null ? niche.front : Math.max(niche.front, sight.of(plate).lo[Y]);
    // 뒤가 트였으면 밑판과 윗판의 뒤 끝까지만 센다
    const till = face === 'back' || plate === null || niche.room.by.back !== null ? niche.room.hi[Y] : Math.min(niche.room.hi[Y], sight.of(plate).hi[Y]);
    // 옆이 트였으면 그 판의 끝까지만
    const span = ([['left', 'lo', Math.max], ['right', 'hi', Math.min]] as const).map(([f, e, m]) => (plate === null || niche.room.by[f] !== null ? niche.room[e][X] : m(niche.room[e][X], sight.of(plate)[e][X]))) as [number, number];
    const area = openIn(obstacles, { lo: [span[0], from, niche.room.lo[Z]], hi: [span[1], till, niche.room.hi[Z]] }, face, VENT).open / 100;
    vents.push({ face, need: cm, open: area });
    if (area < cm - 0.05) finds.push({ what: 'vent', by: cm - area, of: cm, face, to: niche.room.by[face] === null ? [] : [niche.room.by[face]!] });
    yield;
  }
  if (item.w === null || item.d === null || item.h === null) return done({ vents });

  // ── 놓기 ──
  const x0 = (room.lo[X] + room.hi[X] - item.w) / 2;
  const body = { lo: [x0, niche.front, room.lo[Z]] as V3, hi: [x0 + item.w, niche.front + item.d, room.lo[Z] + item.h] as V3 };
  /** 몸을 그 쪽으로 곧게 옮길 때 처음 닿는 데까지. 살필 데의 끝까지 비었으면 null */
  const gapTo = (face: Face): N => {
    const [c, s] = ({ left: [X, -1], right: [X, 1], low: [Z, -1], top: [Z, 1], back: [Y, 1] } as const)[face];
    // 빈 자리보다 큰 쪽이 있어도 다른 쪽의 틈은 빈 자리만큼만 본다
    const [p, q]: [V3, V3] = [[X, Y, Z].map((v) => Math.max(body.lo[v]!, room.lo[v]!)) as V3, [X, Y, Z].map((v) => Math.min(body.hi[v]!, room.hi[v]!)) as V3];
    const from = s > 0 ? body.hi[c] : body.lo[c];
    if (s > 0) [p[c], q[c]] = [from - 1, Math.max(from, niche.room.hi[c]) + PAST]; else [p[c], q[c]] = [Math.min(from, niche.room.lo[c]) - PAST, from + 1];
    let near = Infinity;
    for (const t of trisIn(obstacles, p, q)) { const got = within(t, p, q); if (got) near = Math.min(near, Math.max(0, s > 0 ? got[0][c] - from : from - got[1][c])); }
    return Number.isFinite(near) ? near : null;
  };
  const gaps: Placed['gaps'] = { left: gapTo('left'), right: gapTo('right'), low: niche.ground ? body.lo[Z] - v.floor : gapTo('low'), top: gapTo('top'), back: gapTo('back') };
  // 몸이 빈 자리보다 크면 틈은 모자란 만큼의 음수다(폭은 양쪽으로 반씩)
  const over = ([item.w, item.d, item.h] as const).map((x, c) => x - have[c]!);
  if (over[X]! > EPS) gaps.left = gaps.right = 0 - over[X]! / 2;
  if (over[Y]! > EPS) gaps.back = 0 - over[Y]!;
  if (over[Z]! > EPS) gaps.top = 0 - over[Z]!;
  const thick = item.thick;
  const wide = Math.max(item.face ?? 0, item.w);
  const door = thick === null ? null : { lo: [(body.lo[X] + body.hi[X] - wide) / 2, niche.front - thick, body.lo[Z]] as V3, hi: [(body.lo[X] + body.hi[X] + wide) / 2, niche.front, body.hi[Z]] as V3 };
  // 바닥판에서 뜬 거리: 앞의 턱을 넘어 넣어야 한다
  const under = obstacles.filter((o) => v.sight.solids[o.id]!.board).reduce((m, { seen: s }) => { const cx = (body.lo[X] + body.hi[X]) / 2, cy = niche.front + 0.5 * item.d!; return s.lo[X] < cx && s.hi[X] > cx && s.lo[Y] < cy && s.hi[Y] > cy && s.hi[Z] <= body.lo[Z] + 0.5 ? Math.max(m, s.hi[Z]) : m; }, niche.ground || Math.abs(v.hull.lo[Z] - v.floor) < 5 ? v.floor : -Infinity);
  if (room.by.low !== null && Number.isFinite(under) && body.lo[Z] - under > 1) finds.push({ what: 'lip', by: body.lo[Z] - under, face: 'low', to: [room.by.low] });
  // 받치는 판보다 뒤로 많이 나가면 뜬다
  if (!niche.ground) {
    const holds = obstacles.filter(({ id, seen: s }) => sight.solids[id]!.board && (Math.abs(s.hi[Z] - body.lo[Z]) < 1 || Math.abs(s.hi[Z] - under) < 1) && s.lo[X] < body.hi[X] && s.hi[X] > body.lo[X] && s.lo[Y] < body.hi[Y]);
    const back = holds.reduce((m, { seen: s }) => Math.max(m, s.hi[Y]), -Infinity);
    if (holds.length && body.hi[Y] - back > HANG) finds.push({ what: 'perch', by: body.hi[Y] - back, face: 'back', to: holds.map((x) => x.id) });
  }
  const placed = { body, door, gaps, vents };

  // ── 넣는 길 ──
  const ahead: [V3, V3] = [[body.lo[X], niche.front - item.d - (thick ?? 0), body.lo[Z]], [body.hi[X], niche.lo[Y], body.hi[Z]]];
  let path: { y: number; to: number } | null = null;
  for (const t of trisIn(obstacles, ...ahead)) { const got = within(t, ...ahead); if (got && (!path || got[1][Y] > path.y)) path = { y: got[1][Y], to: t.id }; }
  if (path) finds.push({ what: 'path', by: niche.front - path.y, of: item.d, to: [path.to] });

  // ── 문 ──
  if (thick === null) blinds.add('thick');
  if (item.swing === '') blinds.add('swing');
  else if (item.swing !== 'none' && item.deg === null) blinds.add('deg');
  const swing: Placed['swing'] = [];
  if (door) {
    const [a, b]: [V3, V3] = [door.lo.map((x) => x + SHUT) as V3, door.hi.map((x) => x - SHUT) as V3];
    const hits = [...new Set(b[Y] > a[Y] ? trisIn(obstacles, a, b).flatMap((t) => (within(t, a, b) ? [t.id] : [])) : [])];
    if (hits.length) finds.push({ what: 'shut', by: 0, to: hits });
    if (item.swing !== '' && item.swing !== 'none' && item.deg !== null) {
      const sides: ('left' | 'right' | 'down')[] = item.swing === 'both' ? ['left', 'right'] : [item.swing];
      for (const side of sides) {
        const [p, q]: [V3, V3] = [[...door.lo], [...door.hi]];
        if (item.swing === 'both') { const m = (p[X] + q[X]) / 2; if (side === 'left') q[X] = m; else p[X] = m; }
        const solid: Solid = { tris: toModel(sight.frame, boxTris(p, q)), board: true, hard: false };
        const reach = Math.max(q[X] - p[X], q[Z] - p[Z]) + thick! + (item.out ?? 0) + 10;
        const near = sight.near.filter((i) => { if (niche.skip.has(i)) return false; const s = sight.of(i); return s.lo[Y] < q[Y] + reach && s.hi[Y] > p[Y] - reach && s.lo[X] < q[X] + reach && s.hi[X] > p[X] - reach && s.lo[Z] < q[Z] + reach && s.hi[Z] > p[Z] - reach; });
        const own = sight.solids.length;
        const eye = new Sight(sight.frame, [...sight.solids, solid], near);
        const leaf: Leaf = { own: [own], along: [], irons: [], read: null, maybe: [side], still: null, lo: p, hi: q };
        const m = motionOf(eye, leaf, side);
        const long = Math.hypot((side === 'down' ? q[Z] - p[Z] : q[X] - p[X]) + (item.out ?? 0), thick!);
        const hit = yield* sweepOf(eye, m, [{ i: own, go: (deg) => doorAt(m, side === 'down' ? 0 : (item.out ?? 0), deg) }], { skip: new Set([own, ...hits]), off: () => false, step: Math.min(1, (90 * Math.max(3, thick!)) / (Math.PI * long)), most: item.deg, rooms: [...model.rooms, ...around.solids.map(() => false), false] });
        const deg = Math.min(item.deg, hit?.at ?? item.deg);
        swing.push({ side, deg });
        if (hit && hit.at < item.deg - 0.05) finds.push({ what: 'swing', by: hit.at, of: item.deg, to: [hit.to] });
        yield;
      }
    }
  }
  // ── 옆 장의 문과 서랍이 가전에 닿나 ──
  if (thick !== null) for (const f of yield* besides(model, niche, sight, body, door!, ask)) finds.push(f);

  // ── 콘센트 ──
  if (item.plug === '') blinds.add('plug');
  else if (item.plug === 'aside') {
    if (!around.outlets.length) blinds.add('outlet');
    else if (around.outlets.some((p) => { const [x, y, z] = [0, 1, 2].map((c) => dot(sight.frame[c]!, p)) as V3; return x > body.lo[X] - 35 && x < body.hi[X] + 35 && z > body.lo[Z] - 35 && z < body.hi[Z] + 35 && y > body.hi[Y] - 5; })) finds.push({ what: 'plug', by: 0, to: [] });
  }
  // ── 바닥판 ──
  let sag: Placed['sag'] = null;
  if (item.kg === null) blinds.add('kg');
  else if (!niche.ground) {
    const k = room.by.low;
    const got = k === null || k >= model.solids.length || !model.solids[k]!.board ? 'stiff' : yield* ask.sag(k, niche.unit, item.kg);
    if (got === 'stiff') blinds.add('stiff');
    else { sag = got; if (got.ratio === null) blinds.add('least'); else if (got.ratio > 1 + 1e-6) finds.push({ what: 'sag', by: got.mm, to: [k!] }); }
  }
  return done({ ...placed, swing, sag });
}
/** 옆 장의 문과 서랍을 열어 가전의 몸과 닫은 문에 닿는지 */
function* besides(model: Model, niche: Niche, sight: Sight, body: { lo: V3; hi: V3 }, door: { lo: V3; hi: V3 }, ask: PlaceAsk): Generator<void, Found[]> {
  const out: Found[] = [];
  const first = model.solids.length;
  const extra: Solid[] = [body, door].flatMap(({ lo, hi }) => (hi[Y] - lo[Y] > 0.1 ? [{ tris: toModel(sight.frame, boxTris(lo, hi)), board: true, hard: false }] : []));
  const all = [...model.solids, ...extra];
  const near = extra.map((_, k) => first + k);
  const rooms = all.map(() => false);
  const box = boxOfTris(extra.reduce((m, s) => { const t = new Float64Array(m.length + s.tris.length); t.set(m); t.set(s.tris, m.length); return t; }, new Float64Array()));
  const keys = new Map(model.doors.map((x) => [x.leaf, x.key]));
  for (const u of model.units) {
    const acts = actsOf(u.fronts, (x) => ask.way(keys.get(x) ?? ''));
    const eye = new Sight(u.sight.frame, all, near);
    /** 그 문이나 서랍에서 가전까지 */
    const far = (own: readonly number[]): number => own.reduce((m, i) => { const [a, b] = boxOfTris(model.solids[i]!.tris); return Math.min(m, Math.hypot(...[0, 1, 2].map((c) => Math.max(0, a[c]! - box[1][c]!, box[0][c]! - b[c]!)))); }, Infinity);
    const mine = (own: readonly number[]): boolean => own.some((i) => niche.skip.has(i) || niche.rims.has(i));
    for (const { leaf, sides } of acts.swings) {
      if (mine(leaf.own) || far(leaf.own) > Math.max(leaf.hi[X] - leaf.lo[X], leaf.hi[Z] - leaf.lo[Z])) continue;
      let worst: number | null = null;
      for (const side of sides) { const hit = yield* swingOf(eye, leaf, motionOf(u.sight, leaf, side), 90, rooms); if (hit && (worst === null || hit.at < worst)) worst = hit.at; }
      if (worst !== null) out.push({ what: 'beside', by: worst, to: [], own: leaf.own, ...(sides.length > 1 ? { guess: true as const } : {}) });
      yield;
    }
    for (const x of u.fronts.drawers) {
      if (mine(x.own) || far(x.own) > x.hi[Y] - x.lo[Y]) continue;
      const hit = yield* pullOf(eye, x, [], [], rooms);
      if (hit) out.push({ what: 'beside', by: hit.at, to: [], own: x.own, drawer: true });
      yield;
    }
  }
  return out;
}
