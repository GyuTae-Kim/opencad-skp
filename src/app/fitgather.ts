/**
 * 629차(616차의 fitview.ts에서 옮김): 설치도가 찾은 벽마다의 가구를 「현장 벽에 맞추기」의 셈이 쓸 것으로 모은다(순수 셈, DOM 없음) — 벽의 틀에서의 상자, 얹힌 상판, 귀에서 만나는 옆 벽의 가구, 이어진 줄.
 *
 * - 629차: 귀에 걸친 상판은 그 변이 보는 벽마다의 것이다(전에는 가장 많이 겹친 가구의 벽 하나의 것이라, 다른 벽에 맞추면 깎이지 않았다)
 * - 629차: 두 벽에 모두 등을 댄 귀의 ㄱ자 장은 사람이 어느 벽의 것인지 고른다. 처음에는 앞이 보는 쪽이다. 다른 벽에는 자리만 차지한다. 앞면은 그 벽을 따라간 다리의 것으로 본다(전에는 옆 벽을 따라간 다리의 끝을 앞면으로 보아 필러와 걸레받이가 방 안으로 나왔다)
 * - 일의 양: 가구의 삼각형 수 × 벽의 수
 */
import type { FitPart, FitUnit, N, P2 } from './fitjob';
import { faces, standOf } from './fitunit';
import { type Box, boxIn, hullOf, type Layout, type Spot, type Wall } from './install';
import { topRings } from './topjob';

/** 벽 하나의 가구들. key: 알아볼 글(놓인 첫 가구), held: 어느 가구에도 들지 않고 옆에 붙인 판의 수, guests: 옆 벽의 가구를 만난다 */
export interface WallUnits {
  wall: number;
  key: string;
  units: FitUnit[];
  rows: number[][];
  parts: Map<string, FitPart[]>;
  held: number;
  guests: boolean;
  /** 누운 판마다 위에서 본 둘레(이 벽의 틀). 부품의 번호 → 고리 */
  rings: Map<number, P2[]>;
}
/** 두 벽에 등을 댄 귀의 장: 고를 수 있는 두 벽과 지금의 벽(열쇠) */
export interface CornerUnit {
  key: string;
  walls: [string, string];
  on: string;
}
/** 귀를 비우고 선 옆 벽의 가구로 볼 가장 먼 거리(mm) */
const BESIDE = 400;
/** 벽에 등이나 변을 댄 것으로 볼 거리, 귀의 장에서 비운 데로 볼 폭(mm) */
const [TOUCH, EMPTY] = [50, 100];
const NEAR = 0.05;
type Frame = Pick<Wall, 'u' | 'n' | 'off'>;
const level = <T extends Box>(b: T, z: number): T => ({ ...b, z0: b.z0 - z, z1: b.z1 - z });

/** 벽을 보는 변의 두 끝과, 그 끝에서 앞으로 곧게 선 변이 어디까지 가나. 벽을 보는 변이 없으면 null */
export function rimOf(ring: readonly P2[]): NonNullable<FitUnit['rim']> & { ways: [P2 | null, P2 | null] } | null {
  const v0 = ring.reduce((m, p) => Math.min(m, p[1]), Infinity);
  const on = ring.map((p) => p[1] < v0 + NEAR);
  const N_ = ring.length;
  let [lo, hi] = [Infinity, -Infinity];
  ring.forEach((p, i) => { const j = (i + 1) % N_; if (on[i] && on[j]) for (const q of [p, ring[j]!]) [lo, hi] = [Math.min(lo, q[0]), Math.max(hi, q[0])]; });
  if (!(hi > lo)) return null;
  const end = (at: number): { far: N; way: P2 | null } => {
    const i = ring.findIndex((p, k) => on[k] && Math.abs(p[0] - at) < 1e-9);
    const step = on[(i + 1) % N_] ? N_ - 1 : 1;
    let k = (i + step) % N_;
    const next = ring[k]!;
    const d: P2 = [next[0] - ring[i]![0], next[1] - ring[i]![1]];
    if (Math.abs(d[0]) > NEAR) { const l = Math.hypot(d[0], d[1]); return { far: null, way: [d[0] / l, d[1] / l] }; }
    let far = next[1];
    while (Math.abs(ring[(k + step) % N_]![0] - at) < NEAR && ring[(k + step) % N_]![1] > far) { k = (k + step) % N_; far = ring[k]![1]; }
    return { far, way: null };
  };
  const [l, r] = [end(lo), end(hi)];
  return { lo, hi, ends: [l.far, r.far], ways: [l.way, r.way] };
}

export function* gatherWalls(lay: Layout, own: ReadonlyMap<string, readonly number[]>, picked: readonly (readonly [unit: string, wall: string])[] = []): Generator<void, { walls: WallUnits[]; corners: CornerUnit[] }> {
  const z = lay.floor.z;
  const slabby = (s: Spot): boolean => s.thing.unit < 0 && s.how === 'over' && s.box.z1 - s.box.z0 <= 80;
  /** 벽마다의 열쇠: 고른 귀의 장과 상관없이 설치도의 첫 가구다 */
  const keys = lay.walls.map((w) => { const l = w.spots.map((i) => lay.spots[i]!); return (l.find((s) => s.thing.unit >= 0) ?? l.find(slabby))?.thing.key ?? ''; });
  const real = lay.walls.map((w) => w.spots.some((i) => lay.spots[i]!.thing.unit >= 0));
  const cast = (s: Spot, w: Frame): FitPart['box'][] => s.thing.parts.map((p) => level(boxIn(p.tris, w.u, w.n, w.off), z));
  /** 벽마다 가구의 등이 놓인 줄 */
  const plane = lay.walls.map((w) => w.spots.reduce((m, i) => { const s = lay.spots[i]!; return s.thing.unit < 0 ? m : Math.min(m, s.box.v0); }, Infinity));
  // ── 귀의 장 ──
  const corners: (CornerUnit & { spot: number; at: [number, number]; to: number })[] = [];
  for (const [spot, s] of lay.spots.entries()) {
    if (s.thing.unit < 0 || s.wall < 0) continue;
    const a = lay.walls[s.wall]!;
    for (const [b, w] of lay.walls.entries()) {
      const side = a.u[0] * w.n[0] + a.u[1] * w.n[1];
      if (b === s.wall || !real[b] || Math.abs(side) < 0.7) continue;
      const box = hullOf(s.thing.parts.map((p) => boxIn(p.tris, w.u, w.n, w.off)));
      if (Math.abs(box.v0 - plane[b]!) > TOUCH || Math.abs(s.box.v0 - plane[s.wall]!) > TOUCH || !ellIn(cast(s, a), s.thing.parts.map((p) => p.board), side < 0 ? 1 : 0)) continue;
      const want = picked.find(([k]) => k === s.thing.key)?.[1];
      const to = want === keys[b] ? b : s.wall;
      corners.push({ key: s.thing.key, walls: [keys[s.wall]!, keys[b]!], on: keys[to]!, spot, at: [s.wall, b], to });
      break;
    }
    yield;
  }
  const home = (i: number): number => corners.find((c) => c.spot === i)?.to ?? lay.spots[i]!.wall;
  const slabs = lay.spots.flatMap((s, i) => (slabby(s) ? [i] : []));

  const walls: WallUnits[] = [];
  for (const [wall, w] of lay.walls.entries()) {
    const units: FitUnit[] = [];
    const parts: WallUnits['parts'] = new Map();
    const rings: WallUnits['rings'] = new Map();
    const seat = new Map<number, number>();
    let held = 0;
    /** 귀의 장이면 그 두 다리 */
    const ell = (i: number, boxes: readonly FitPart['box'][], stand: Pick<FitUnit, 'low' | 'kicked'>): { ell?: FitUnit['ell'] } => {
      const c = corners.find((x) => x.spot === i);
      if (!c) return {};
      const o = lay.walls[c.at[0] === wall ? c.at[1] : c.at[0]]!;
      const side = w.u[0] * o.n[0] + w.u[1] * o.n[1] < 0 ? 1 : 0;
      const got = ellIn(boxes, lay.spots[i]!.thing.parts.map((p) => p.board), side);
      return got ? { ell: { side, ...got, low: stand.low, kicked: stand.kicked } } : {};
    };
    const mine = [...w.spots.filter((i) => home(i) === wall), ...corners.flatMap((c) => (c.to === wall && lay.spots[c.spot]!.wall !== wall ? [c.spot] : []))];
    for (const i of [...mine, ...slabs.filter((i) => lay.spots[i]!.wall !== wall)]) {
      const s = lay.spots[i]!;
      const l = own.get(s.thing.key)!;
      const boxes = cast(s, w).map((box, k): FitPart => ({ i: l[k]!, board: s.thing.parts[k]!.board, box }));
      yield;
      const box = s.wall === wall ? level(s.box, z) : hullOf(boxes.map((p) => p.box));
      const slab = slabby(s);
      // 가구의 옆이나 앞에 붙인 판은 어느 가구의 폭인지 알 수 없다
      if (s.thing.unit < 0 && !slab) { held++; continue; }
      let rim: FitUnit['rim'];
      if (slab) {
        const all = s.thing.parts.flatMap((p, k): { k: number; ring: P2[]; rim: ReturnType<typeof rimOf> }[] => {
          if (!p.board) return [];
          const t = new Float64Array(p.tris.length);
          for (let q = 0; q < t.length; q += 3) { const [x, y] = [p.tris[q]!, p.tris[q + 1]!]; [t[q], t[q + 1], t[q + 2]] = [x * w.u[0] + y * w.u[1], x * w.n[0] + y * w.n[1] - w.off, p.tris[q + 2]!]; }
          // 벽의 틀은 좌우가 뒤집힌 틀이라 윗면이 시계로 돈다
          const ring = topRings(t)?.[0];
          return ring ? [{ k, ring, rim: rimOf(ring) }] : [];
        });
        // 다른 벽의 상판이면 이 벽을 보는 변이 있을 때만
        if (s.wall !== wall && !(Math.abs(box.v0 - plane[wall]!) <= TOUCH && all.some((x) => x.rim && x.rim.hi - x.rim.lo >= TOUCH && Math.abs(boxes[x.k]!.box.v0 - box.v0) < 0.5))) continue;
        for (const x of all) rings.set(l[x.k]!, x.ring);
        const wide = all.filter((x) => x.rim && Math.abs(boxes[x.k]!.box.v0 - box.v0) < 0.5);
        if (wide.length) {
          const [a, b] = [wide.reduce((m, x) => (x.rim!.lo < m.rim!.lo ? x : m)), wide.reduce((m, x) => (x.rim!.hi > m.rim!.hi ? x : m))];
          rim = { lo: a.rim!.lo, hi: b.rim!.hi, ends: [a.rim!.ends[0], b.rim!.ends[1]] };
        }
      }
      seat.set(i, units.length);
      parts.set(s.thing.key, boxes);
      const stand = slab ? null : standOf(boxes.map((p, k) => ({ ...p, tris: s.thing.parts[k]!.tris })), box, w, z);
      const legs = stand ? ell(i, boxes.map((p) => p.box), stand) : {};
      units.push({ key: s.thing.key, box, how: s.how === 'side' ? 'over' : s.how, ...(stand ? { ...stand, ...legs, ...(legs.ell ? { face: legs.ell.leg } : {}) } : { face: boxes.reduce((m, p) => (p.board ? Math.max(m, p.box.v1) : m), -Infinity), low: null, kicked: false, slab: true as const, ...(rim ? { rim } : {}) }) });
    }
    if (!units.some((x) => !x.slab)) continue;
    const front = units.reduce((m, x) => (x.slab ? m : Math.max(m, x.ell ? x.ell.leg : x.box.v1)), 0);
    // 앞으로 조금 나온 상판까지. 귀를 돌아간 상판의 끝은 앞줄이 아니다
    const deep = units.reduce((m, x) => (x.slab && x.box.v1 <= front + 100 ? Math.max(m, x.box.v1) : m), front);
    let guests = false;
    /** 옆 벽의 가구를 자리만 차지하는 것으로 들인다 */
    const invite = (spot: number): number => {
      const s = lay.spots[spot]!;
      const all = cast(s, w);
      const b = hullOf(all);
      const flat = all.filter((p, k) => s.thing.parts[k]!.board && faces(p, 'u'));
      const boards = flat.length ? hullOf(flat) : b;
      guests = true;
      const c = corners.some((x) => x.spot === spot);
      const stand = c ? standOf(all.map((box, k) => ({ i: k, board: s.thing.parts[k]!.board, box, tris: s.thing.parts[k]!.tris })), b, w, z) : null;
      const legs = stand ? { ...ell(spot, all, stand), ...(stand.feet ? { feet: stand.feet } : {}) } : {};
      const at = units.push({ key: s.thing.key, box: { ...b, v0: Math.min(deep, Math.max(0, b.v0)), v1: Math.min(b.v1, deep) }, face: Math.min(b.v1, deep), how: 'floor', low: null, kicked: false, guest: true, edge: [boards.u0, boards.u1], ...legs, ...(boards.v0 >= deep - 25 ? { hollow: true as const } : {}) }) - 1;
      seat.set(spot, at);
      return at;
    };
    const rows = w.chains.map((c) => c.stops.flatMap((x): number[] => {
      if (x.spot < 0) return [];
      const had = seat.get(x.spot);
      if (had !== undefined) return [had];
      if (!x.guest && home(x.spot) === wall) return [];
      return x.guest || corners.some((q) => q.spot === x.spot) ? [invite(x.spot)] : [];
    })).filter((l) => l.length);
    // 귀의 장을 이 벽의 것으로 골랐는데 이 벽의 줄에 없으면 그 끝에
    for (const c of corners) if (c.to === wall) { const at = seat.get(c.spot)!; if (!rows.some((l) => l.includes(at))) { const row = rows.reduce<number[] | null>((m, l) => (!m || l.length > m.length ? l : m), null); if (row) row.splice(units[at]!.ell?.side ? row.length : 0, 0, at); else rows.push([at]); } }
    // 617차: 옆 벽의 가구가 이 벽의 앞줄 너머에서 시작해 귀를 비웠으면 이어진 치수에는 없다
    for (const row of rows) for (const side of [1, -1] as const) {
      const end = units[(side > 0 ? row[0] : row.at(-1))!]!;
      if (end.guest || end.slab) continue;
      let near: { spot: number; v0: number } | null = null;
      for (const [spot, s] of lay.spots.entries()) {
        if (s.wall < 0 || home(spot) === wall || s.thing.unit < 0 || seat.has(spot) || side * (s.front[0] * w.u[0] + s.front[1] * w.u[1]) < 0.9) continue;
        const b = hullOf(cast(s, w));
        const gap = side > 0 ? end.box.u0 - b.u1 : b.u0 - end.box.u1;
        if (gap < -5 || gap > BESIDE || b.v0 < end.face - 5 || b.v0 > end.face + BESIDE || Math.min(b.z1, end.box.z1) - Math.max(b.z0, end.box.z0) < 50) continue;
        if (!near || b.v0 < near.v0) near = { spot, v0: b.v0 };
      }
      if (near) row.splice(side > 0 ? 0 : row.length, 0, invite(near.spot));
    }
    walls.push({ wall, key: keys[wall]!, units, rows, parts, held, guests, rings });
  }
  return { walls, corners: corners.filter((c) => walls.some((x) => x.key === c.walls[0]) && walls.some((x) => x.key === c.walls[1])).map(({ key, walls: l, on }) => ({ key, walls: l, on })) };
}
/** 귀의 ㄱ자 장: 이 벽을 따라간 다리의 앞면(leg)과, 옆 벽을 따라간 다리의 앞줄(inner). side: 귀가 있는 쪽. 앞의 귀가 비지 않았으면 null */
function ellIn(boxes: readonly Box[], boards: readonly boolean[], side: 0 | 1): { inner: number; leg: number } | null {
  const l = boxes.filter((_, k) => boards[k]);
  if (!l.length) return null;
  const b = hullOf(l);
  // 귀에서 먼 끝의 판들(옆판과 문)의 앞이 이 벽을 따라간 다리의 앞이고, 가장 앞의 판들의 안쪽이 옆 벽을 따라간 다리의 앞이다
  const near = l.filter((p) => (side ? p.u0 < b.u0 + 60 : p.u1 > b.u1 - 60) && p.u1 - p.u0 < 0.5 * (b.u1 - b.u0));
  const ahead = l.filter((p) => p.v1 > b.v1 - 60 && p.v1 - p.v0 < 0.5 * (b.v1 - b.v0));
  if (!near.length || !ahead.length) return null;
  const leg = near.reduce((m, p) => Math.max(m, p.v1), -Infinity);
  const inner = side ? ahead.reduce((m, p) => Math.min(m, p.u0), Infinity) : ahead.reduce((m, p) => Math.max(m, p.u1), -Infinity);
  return b.v1 - leg < EMPTY || (side ? inner - b.u0 : b.u1 - inner) < EMPTY ? null : { inner, leg };
}
