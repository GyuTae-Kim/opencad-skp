/**
 * 634차: 벽을 따라 늘어선 것들을 읽고, 줄의 길이를 지키며 폭을 나누는 셈(순수 셈, DOM 없음) — 어느 장이 어느 줄에 섰나, 장마다 새 폭과 옮겨 갈 자리, 선이 맞아 따라오는 벽장, 함께 쓰는 판. 화면은 rowview.ts, 기억은 rowstore.ts, 짓는 것은 워커의 convert/rowed.ts다.
 * 전에는 한 장의 폭만 바꿀 수 있어(614차) 줄이 그만큼 길어지거나 짧아졌고, 옆 장을 얼마로 할지와 어디로 옮길지를 사람이 셈해 장마다 다시 지었다. 「우리 장으로 벽 채우기」(runjob.ts)는 보관한 장으로 새 부엌을 짓는 것이라, 이미 그린 부엌에는 쓸 수 없었다.
 *
 * - 줄: 설치도(install.ts)가 찾은 벽마다 바닥에 선 것과 벽에 건 것. 필러(앞을 보는 좁은 판)와 장 사이의 빈 자리(식기세척기 · 냉장고가 드는 데)도 하나로 센다. 폭은 저마다의 판이 차지한 것이라, 옆판을 함께 쓰는 두 장에서 두께를 두 번 세지 않는다
 * - 함께 쓰는 판: 어느 가구에도 들지 않은 것과, 한 가구의 묶음에 들었지만 옆 장까지 덮은 것(한 장으로 이은 상판). 장의 위나 속에 놓인 판이 아닌 것(수전 · 가전)은 밑의 것과 함께 옮긴다
 * - 나누기: 사람이 넣은 새 폭과 그대로 둘 것을 빼고 남는 길이를 고른 것들에 나눈다(고르게 · 지금 폭에 비례해). 넣은 가장 좁은 폭과 넓은 폭을 넘지 않게 하고, 남은 몫은 다른 것이 나눠 갖는다. 걸음(1 mm나 1/16 in)으로 맞추고, 버린 끝수는 많이 버린 것부터 돌려준다
 * - 귀의 장(옆 벽까지 간 ㄱ자 장)은 옮기지 않는다(pin): 옆 벽의 줄이 함께 어긋난다. 639차: 귀 쪽 끝이 그대로면 폭은 바꾼다. 옆 벽을 따라간 팔(arm)은 그대로 두고 이 벽을 따라간 쪽만 늘리므로 옆 벽의 줄은 움직이지 않는다
 * - 다른 줄의 것: 그 끝이 이 줄의 끝과 맞아 있으면(ALIGN) 함께 간다. 그래서 선이 맞은 벽장의 폭도 바뀐다. 맞지 않은 끝은 그 자리에 있다
 * - 앱은 가장 좁은 폭과 철물의 폭을 모른다. 넣지 않은 것은 견주지 않고 그렇다고 말한다(blinds). 안 되면 까닭과 모자란 길이를 준다(fails): 일부만 바꾸지 않는다
 * - 635차: 줄째로 높이나 깊이를 바꾼다(raise). 바닥의 줄은 바닥에서 장의 윗면까지를 같게 하고 밑은 그대로, 뒤는 벽에 그대로 둔다. 걸레받이는 밑에 남고 상판과 그 위의 것은 윗면을 따라가며, 상판의 앞 내민 길이를 지킨다. 높이는 옆 벽으로 이어진 줄도 함께 바꾼다(linked). 높이가 많이 다른 장(키 큰 장)은 그대로 두고, 사람이 저마다 고칠 수 있다. 바꾸는 장과 그대로인 장에 함께 걸친 판이 있으면 안 된다고 말한다
 * - 636차: 귀에서 만나는 옆 벽의 줄(cornered)도 함께 나눈다. 두 줄 모두 귀 쪽 끝을 그대로 두고 먼 끝으로 늘거나 준다. 귀의 장은 옮기지 않는다: 귀 옆에서 늘거나 준 몫은 사람이 「남는 것을 나눔」을 켠 장이나 필러가 받는다
 * - 일의 양: 부품의 삼각형 한 번, 줄에 선 것의 수의 제곱, 함께 쓰는 판의 수 × 장의 수
 */
import { type Box, boxIn, hullOf, type Layout, type Thing } from './install';
import type { RowAsk, SizeSplit } from './protocol';
import type { V3 } from '../convert/remesh';
import { turnOf } from './sizelay';

export type N = number | null;
export type Tier = 'floor' | 'hung';
export type Kind = 'unit' | 'filler' | 'gap';
/** 줄에 선 것 하나. no: 가구 번호(가구가 아니면 −1), own: 든 부품, x0 · x1: 줄의 왼쪽 끝에서 잰 두 끝(mm) */
export interface Member {
  key: string;
  kind: Kind;
  no: number;
  own: number[];
  x0: number;
  x1: number;
  box: Box;
  /** 옆 벽까지 간 귀의 장: 옮기지 않는다 */
  pin?: true;
  /** 639차: 귀의 장에서 옆 벽을 따라간 팔이 차지한 데: 귀가 있는 끝(0 왼쪽, 1 오른쪽)과 거기서 잰 거리. 폭은 그 밖에서만 바꾼다 */
  arm?: { end: 0 | 1; deep: number };
  /** 635차: 몸통(세운 옆판)의 뒤와 앞. 문과 서랍의 앞판은 뺀 것이다 */
  deep?: [number, number];
}
/** 함께 쓰는 것. on: 어느 줄을 따라가나(0: 이 줄, 1: 다른 줄), set: 늘리지 않고 함께 옮길 묶음 */
export interface Shared { i: number; on: 0 | 1; set?: number; box: Box }
export interface Row {
  key: string;
  wall: number;
  tier: Tier;
  members: Member[];
  /** 같은 벽의 다른 줄에 선 것(폭이 있는 것만) */
  others: Member[];
  shared: Shared[];
  /** 이 벽의 것이 아닌 가구(옆 벽의 줄 · 섬): 새로 겹치는지만 본다 */
  rest: { key: string; x0: number; x1: number; box: Box }[];
  /** 줄의 두 끝에서 벽의 귀까지. 모르면 null */
  room: [N, N];
  /** 오른쪽과, 앞이 보는 쪽 */
  right: [number, number];
  front: [number, number];
  /** 줄의 왼쪽 끝의 자리(벽의 틀) */
  from: number;
  /** 635차: 바닥(그리지 않았으면 줄에 선 것과 그 발 · 걸레받이의 가장 낮은 데. 모르면 장의 밑면)과, 그린 천장 */
  floor?: number;
  roof?: number;
}
/** 한 줄로 볼 틈, 선이 맞은 것으로 볼 차이, 빈 자리로 셀 가장 좁은 폭, 필러로 볼 가장 넓은 폭과 두께, 등의 줄이 같은 것으로 볼 차이, 귀의 장으로 볼 만큼 더 나온 깊이, 한 줄로 볼 가장 먼 사이(mm) */
export const [LAP, ALIGN, GAP, FILLER, THIN, BACK, ELBOW, FAR] = [5, 5, 30, 300, 60, 100, 200, 1500];
const EPS = 0.01;
/** 639차: 귀의 장에서 이 벽을 따라간 쪽에 남아야 할 가장 짧은 길이(mm) */
const ARM = 50;
/** 사이가 FAR보다 벌어진 데에서 가른다(왼쪽부터 놓인 것들) */
const apart = <T extends { x0: number; x1: number }>(l: readonly T[]): T[][] => l.reduce<T[][]>((out, x) => { const last = out.at(-1); if (last && x.x0 - last.reduce((m, q) => Math.max(m, q.x1), -Infinity) <= FAR) last.push(x); else out.push([x]); return out; }, []);
const shared = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1, b1) - Math.max(a0, b0);

/** 벽마다의 줄. irons: 철물인 부품들(폭을 잴 때 보지 않는다), skips: 사람이 보지 않기로 한 것, id: 부품을 기억할 글 */
export function* rowsOf(lay: Layout, own: ReadonlyMap<string, readonly number[]>, irons: ReadonlySet<number> = new Set(), skips: ReadonlySet<string> = new Set(), id: (i: number) => string = String): Generator<void, Row[]> {
  const rows: Row[] = [];
  /** 한 벽의 것이거나, 앞이 같고 등의 줄이 같은 것끼리. 벽만 믿지 않는다: 가전 상자 하나를 벽으로 읽은 모형에서는 거기 등을 댄 장만 벽이 있다 */
  const sets: { walls: Set<number>; n: V3; offs: number[]; at: number[] }[] = [];
  /** 벽인지 알 수 없어 벽으로 둔 것이 있으면 벽을 믿지 않고 사람이 정한 앞을 쓴다 */
  const doubt = lay.roles.some((r) => r.role === 'wall' && !r.sure);
  for (const [i, s] of lay.spots.entries()) {
    if (s.thing.unit < 0) continue;
    const front = (doubt && s.thing.front) || s.front;
    const off = hullOf(s.thing.parts.map((p) => boxIn(p.tris, [-front[1], front[0], 0], front))).v0;
    const joins = sets.filter((x) => x.n[0] * front[0] + x.n[1] * front[1] > 0.98 && ((!doubt && s.wall >= 0 && x.walls.has(s.wall)) || (x.n[0] * front[0] + x.n[1] * front[1] > 0.9998 && x.offs.some((v) => Math.abs(v - off) <= BACK))));
    const [had = { walls: new Set<number>(), n: front, offs: [], at: [] }, ...more] = joins;
    if (!joins.length) sets.push(had);
    for (const x of more) { for (const v of x.walls) had.walls.add(v); for (const v of x.offs) had.offs.push(v); for (const v of x.at) had.at.push(v); sets.splice(sets.indexOf(x), 1); }
    if (s.wall >= 0) had.walls.add(s.wall);
    had.offs.push(off);
    had.at.push(i);
  }
  for (const { walls, n: facing, at } of sets) {
    const wall = walls.size === 1 ? [...walls][0]! : -1;
    const w = { u: [-facing[1], facing[0], 0] as const, real: !doubt && (lay.walls[wall]?.real ?? false), chains: lay.walls[wall]?.chains ?? [] };
    // 벽이 아니라 가구의 각으로: 벽과 0.1° 어긋나 놓인 장의 판이 비스듬한 것으로 읽히지 않게
    const deg = turnOf(at.flatMap((i) => lay.spots[i]!.thing.parts.filter((p) => p.board).map((p) => ({ row: 0, tris: p.tris }))));
    const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    const [u] = ([[c, s, 0], [-s, c, 0], [-c, -s, 0], [s, -c, 0]] as [number, number, number][]).sort((p, q) => q[0] * w.u[0] + q[1] * w.u[1] - p[0] * w.u[0] - p[1] * w.u[1]) as [[number, number, number]];
    const n: [number, number, number] = [u[1], -u[0], 0];
    interface Part { i: number; board: boolean; box: Box }
    const cast = (thing: Thing): Part[] => { const l = own.get(thing.key) ?? []; return thing.parts.flatMap((p, k): Part[] => (l[k] === undefined ? [] : [{ i: l[k]!, board: p.board, box: boxIn(p.tris, u, n) }])); };
    const units = at.map((i) => ({ i, spot: lay.spots[i]!, parts: cast(lay.spots[i]!.thing) }));
    /** 줄이 선 바닥: 장과 그 발, 걸레받이, 가전의 가장 낮은 데. 그보다 조금 낮은 바닥을 그렸으면 그것이다(누운 판의 윗면을 바닥으로 읽은 것은 쓰지 않는다) */
    const ground = (line: readonly Member[], pool: readonly Shared[]): number => {
      const keys = new Set(line.map((b) => b.key));
      const feet = units.reduce((m, x) => (keys.has(x.spot.thing.key) ? x.parts.reduce((q, p) => Math.min(q, p.box.z0), m) : m), Infinity);
      const least = pool.reduce((m, x) => (x.on || (x.set === undefined && x.box.z1 - x.box.z0 <= THIN) ? m : Math.min(m, x.box.z0)), feet);
      const { from, z } = lay.floor;
      return from === 'floor' && z < least && least - z <= ODD ? z : least;
    };
    yield;
    // ── 가구마다 제 몸통: 옆 가구의 세운 판을 넘어갔거나 제 두 옆판 밖으로 나간 것, 옆판 위에 누운 것은 함께 쓰는 판이다(한 장의 묶음에 든 이어진 상판) ──
    const upright = ({ board, box: b }: Part): boolean => board && b.u1 - b.u0 <= THIN && b.v1 - b.v0 > 150 && b.z1 - b.z0 > 150;
    const posts = units.map(({ parts }) => parts.filter((p) => upright(p) && !irons.has(p.i)).map((p) => p.box));
    const level = (k: number): boolean => units[k]!.spot.how === 'floor';
    const crosses = (k: number, b: Box): boolean => posts.some((l, j) => j !== k && level(j) === level(k) && l.some((q) => q.u0 > b.u0 + LAP && q.u1 < b.u1 - LAP));
    const loose: Part[] = [];
    const bodies = units.flatMap(({ spot, parts }, k): (Member & { how: string })[] => {
      const mine = posts[k]!.length > 1 ? hullOf(posts[k]!) : null;
      // 옆판 사이의 밑판과 문은 옆 장의 옆판까지 가도 제 것이다(옆판을 함께 쓰는 장). 위에 얹힌 판과 걸레받이만 본다
      const outer = (b: Box): boolean => !!mine && (b.z1 <= mine.z0 + 1 || (b.v1 - b.v0 <= THIN && b.z1 - b.z0 <= 200 && b.z0 <= mine.z0 + 30)) && (b.u0 < mine.u0 - LAP || b.u1 > mine.u1 + LAP);
      // 옆판 위에 누운 것은 폭이 꼭 같아도 함께 쓰는 판으로 본다: 벽의 기둥을 따낸 자리가 장을 따라가지 않게
      const top = posts[k]!.reduce((m, b) => Math.max(m, b.z1), -Infinity);
      const atop = (b: Box): boolean => posts[k]!.length > 0 && b.z0 >= top - 1 && b.z1 - b.z0 <= THIN;
      const over = parts.filter((p) => p.board && !irons.has(p.i) && (crosses(k, p.box) || outer(p.box) || atop(p.box)));
      for (const p of over) loose.push(p);
      const rest = parts.filter((p) => !over.includes(p));
      const wood = rest.filter((p) => p.board && !irons.has(p.i));
      if (!rest.length) return [];
      const box = hullOf((wood.length ? wood : rest).map((p) => p.box));
      return [{ key: spot.thing.key, kind: 'unit', no: spot.thing.unit, own: rest.map((p) => p.i), x0: box.u0, x1: box.u1, box, ...(mine ? { deep: [mine.v0, mine.v1] as [number, number] } : {}), how: spot.how }];
    });
    // ㄱ자 장: 줄의 다른 장보다 훨씬 앞까지 나왔다
    const deep = (b: Member): number => b.box.v1 - b.box.v0;
    for (const b of bodies) { const least = bodies.reduce((m, q) => (q !== b && (q.how === 'floor') === (b.how === 'floor') ? Math.min(m, deep(q)) : m), Infinity); if (deep(b) > least + ELBOW && b.x1 - b.x0 > least) { b.pin = true; const arm = armOf(units.find((x) => x.spot.thing.key === b.key)!.spot.thing, b.box, b.box.v0 + least + ELBOW / 2); if (arm) b.arm = arm; } }
    /** 줄의 앞보다 더 나온 살이 차지한 데: 한쪽 끝에 붙어 있을 때만 */
    function armOf({ parts }: Thing, b: Box, front: number): Member['arm'] {
      let [lo, hi] = [Infinity, -Infinity];
      for (const { tris, board } of parts) if (board) for (let k = 0; k < tris.length; k += 3) if (tris[k]! * n[0] + tris[k + 1]! * n[1] > front) { const x = tris[k]! * u[0] + tris[k + 1]! * u[1]; [lo, hi] = [Math.min(lo, x), Math.max(hi, x)]; }
      const [left, right] = [lo - b.u0 < LAP, b.u1 - hi < LAP];
      return left === right ? undefined : { end: right ? 1 : 0, deep: right ? b.u1 - lo : hi - b.u0 };
    }
    const tiers = (['floor', 'hung'] as const).map((t) => bodies.filter((b) => (b.how === 'floor') === (t === 'floor')).sort((p, q) => p.x0 - q.x0));
    const all = hullOf(bodies.map((b) => b.box));
    // ── 가구가 아닌 것 ──
    /** 늘리지 않고 통째로 옮길 것들 */
    const things: Part[][] = [];
    for (const { thing, role } of lay.roles) {
      if (thing.unit >= 0 || skips.has(thing.key)) continue;
      const every = cast(thing);
      // 벽이나 기둥으로 읽은 것은 장과 장 사이에 통째로 든 것만(가전 상자)
      if (role === 'wall') { const b = hullOf(every.map((p) => p.box)); if (!tiers.some((line) => line.some((p, k) => { const r = line[k + 1]; return r && b.u0 > p.x1 - LAP && b.u1 < r.x0 + LAP && b.z1 < Math.max(p.box.z1, r.box.z1) + 100 && shared(b.v0, b.v1, p.box.v0, p.box.v1) > 0; }))) continue; }
      const l = every.filter(({ box: b }) => shared(b.u0, b.u1, all.u0 - 100, all.u1 + 100) > 1 && shared(b.v0, b.v1, all.v0 - 50, all.v1 + 120) > Math.min(5, 0.5 * (b.v1 - b.v0)) && shared(b.z0, b.z1, all.z0 - 200, all.z1 + 200) > 0);
      const rigid = l.filter((p) => !p.board || irons.has(p.i));
      for (const p of l) if (!rigid.includes(p)) loose.push(p);
      if (rigid.length) things.push(rigid);
      yield;
    }
    for (const [t, whole] of tiers.entries()) {
      if (!whole.length) continue;
      // 멀리 떨어진 것은 다른 줄이다
      for (const line of apart(whole)) {
      const tier = (['floor', 'hung'] as const)[t]!;
      const tall = hullOf(line.map((b) => b.box));
      // ── 필러: 이 줄의 장들과 나란히, 앞을 보고 선 좁은 판 ──
      const fillers = loose.flatMap((p): Member[] => {
        const { box: b } = p;
        const [wide, deep, high] = [b.u1 - b.u0, b.v1 - b.v0, b.z1 - b.z0];
        if (wide > FILLER || deep > THIN || deep >= wide || high < 0.5 * line.reduce((m, x) => Math.min(m, x.box.z1 - x.box.z0), Infinity) || shared(b.z0, b.z1, tall.z0, tall.z1) < 0.9 * high || line.some((x) => shared(b.u0, b.u1, x.x0, x.x1) > LAP)) return [];
        return [{ key: `f${id(p.i)}`, kind: 'filler', no: -1, own: [p.i], x0: b.u0, x1: b.u1, box: b }];
      });
      const solid = [...line.map(({ how: _h, ...x }): Member => (void _h, x)), ...fillers].sort((p, q) => p.x0 - q.x0);
      const from = solid[0]!.x0;
      const members: Member[] = [];
      for (const x of solid) {
        const last = members.at(-1);
        if (last && x.x0 - from - last.x1 >= GAP) members.push({ key: `g${last.key}|${x.key}`, kind: 'gap', no: -1, own: [], x0: last.x1, x1: x.x0 - from, box: { ...tall, u0: last.x1 + from, u1: x.x0 } });
        members.push({ ...x, x0: x.x0 - from, x1: x.x1 - from });
      }
      const other = (tiers[1 - t] ?? []).map(({ how: _h, ...x }): Member => (void _h, { ...x, x0: x.x0 - from, x1: x.x1 - from }));
      const taken = new Set(fillers.flatMap((f) => f.own));
      /** 위아래로 가까운 줄의 것이다 */
      const onto = (b: Box): 0 | 1 => { const far = (x: Box): number => Math.max(0, x.z0 - b.z1, b.z0 - x.z1); const [p, q] = [line, tiers[1 - t] ?? []].map((l) => (l.length ? l.reduce((m, x) => (shared(b.u0, b.u1, x.box.u0, x.box.u1) > 10 ? Math.min(m, far(x.box)) : m), far(hullOf(l.map((x) => x.box))) + 1) : Infinity)) as [number, number]; return q < p - 2 ? 1 : 0; };
      const pool: Shared[] = [...loose.filter((p) => !taken.has(p.i)).map((p): Shared => ({ i: p.i, on: onto(p.box), box: p.box })), ...things.flatMap((l, set): Shared[] => { const b = hullOf(l.map((p) => p.box)); return l.map((p) => ({ i: p.i, on: onto(b), set, box: p.box })); })];
      const chain = w.chains.find((x) => x.how === tier) ?? w.chains[0];
      const rest = lay.spots.flatMap((q, i) => { if (q.thing.unit < 0 || at.includes(i)) return []; const box = hullOf(cast(q.thing).map((p) => p.box)); return [{ key: q.thing.key, x0: box.u0 - from, x1: box.u1 - from, box }]; });
      // 귀의 자리는 벽의 틀(w.u)에서 잰 것이다. 가구의 각과 거의 같다
      const ends = ([['from', 0], ['to', 1]] as const).map(([side, e]): N => { const q = chain?.[side]; if (!w.real || q?.kind !== 'corner') return null; const edge = e ? solid.reduce((m, x) => Math.max(m, x.x1), -Infinity) : from; return Math.max(0, e ? q.at - edge : edge - q.at); }) as [N, N];
      rows.push({ key: `${line[0]!.key}|${tier}`, wall, tier, members, others: other, shared: pool, rest, room: ends, right: [u[0], u[1]], front: [n[0], n[1]], from, floor: ground(line, pool), ...(lay.ceiling === null ? {} : { roof: lay.ceiling }) });
      }
    }
    yield;
  }
  return rows;
}

// ───────────────────────── 나누기 ─────────────────────────

/** 줄에 선 것 하나에 사람이 넣은 것. to: 새 폭, share: 남는 것을 나눠 갖는다, lo · hi: 가장 좁은 · 넓은 폭 */
export interface Choice { to: N; share: boolean; lo: N; hi: N }
export interface Want {
  /** 줄의 새 길이. 비었으면 그대로다 */
  long: N;
  /** 길이가 달라질 때 그대로 둘 끝 */
  hold: 'left' | 'right';
  how: 'even' | 'ratio';
  /** 선이 맞은 다른 줄도 함께 */
  follow: boolean;
  of: ReadonlyMap<string, Choice>;
}
export const freeChoice = (): Choice => ({ to: null, share: false, lo: null, hi: null });
/** 새 자리. by: 폭이 늘 만큼, at: 왼쪽 끝이 옮겨 갈 만큼 */
export interface Placed { m: Member; by: number; at: number }
/** none: 나눠 가질 것을 고르지 않아 by만큼 맞지 않음 · short: 모두 가장 좁게 해도 by만큼 모자람 · long: 모두 가장 넓게 해도 by만큼 남음 · lo · hi: 그것이 by만큼 좁거나 넓음 · thin: 폭이 없어지거나 필러가 제 두께보다 좁아짐(by: 모자란 만큼) · clash: 둘이(i가 있으면 그 판과) by만큼 겹침 · wall: 벽의 귀를 by만큼 넘음 · lap: 처음부터 겹쳐 놓여 한 줄로 볼 수 없음 · pin: 귀의 장이라 옮기거나 바꾸지 않음 · over(635차): 높이나 깊이를 바꾸는 장과 그대로인 장(keys)에 함께 걸친 것(i) · atop: 둘째가 첫째의 위에 얹혀 있어 by만큼 겹치거나 뜸 · roof: 천장을 by만큼 넘음 */
export interface Fail { why: 'none' | 'short' | 'long' | 'lo' | 'hi' | 'thin' | 'clash' | 'wall' | 'lap' | 'pin' | 'over' | 'atop' | 'roof'; by: number; keys: string[]; i?: number }
export interface RowPlan {
  main: Placed[];
  others: Placed[];
  /** 줄의 길이: 처음과 지금 */
  long: [number, number];
  fails: Fail[];
  /** 폭이 줄거나 늘었는데 가장 좁은(넓은) 폭을 넣지 않은 것들의 열쇠 */
  blinds: { lo: string[]; hi: string[] };
}
const wide = (m: Member): number => m.x1 - m.x0;
/** 남는 길이 rest를 나눈다. 저마다 [lo, hi] 안에서, 몫 p에 비례해. 다 나누지 못하면 못 나눈 길이를 준다 */
export function shareOut(rest: number, l: readonly { now: number; p: number; lo: number; hi: number }[], grain = 0): { by: number[]; left: number } {
  const by = l.map(() => 0);
  const way = Math.sign(rest);
  let left = Math.abs(rest);
  /** 그쪽으로 더 갈 수 있는 만큼 */
  const room = (k: number): number => { const x = l[k]!; return Math.max(0, way > 0 ? x.hi - x.now - by[k]! : x.now + by[k]! - x.lo); };
  for (let turn = 0; turn <= l.length && left > EPS / 10; turn++) {
    const open = l.flatMap((_, k) => (room(k) > EPS / 10 ? [k] : []));
    const sum = open.reduce((m, k) => m + l[k]!.p, 0);
    if (!open.length || !(sum > 0)) break;
    const once = left / sum;
    // 먼저 끝에 닿는 것이 있으면 거기까지만 가고 다시 나눈다
    const step = open.reduce((m, k) => Math.min(m, room(k) / l[k]!.p), once);
    for (const k of open) by[k]! += way * step * l[k]!.p;
    left -= step * sum;
  }
  if (left <= EPS / 10) left = 0;
  // 걸음으로 맞춘다: 저마다 버리고, 많이 버린 것부터(같으면 왼쪽부터) 한 걸음씩 돌려준다
  if (grain > 0 && !left) {
    const cut = by.map((v) => way * grain * Math.floor(Math.abs(v) / grain + 1e-6));
    let over = Math.abs(rest) - cut.reduce((m, v) => m + Math.abs(v), 0);
    const fits = (k: number, more: number): boolean => { const v = l[k]!.now + cut[k]! + way * more; return Math.abs(by[k]!) > EPS && v > l[k]!.lo - 1e-6 && v < l[k]!.hi + 1e-6; };
    const order = l.map((_, k) => k).sort((p, q) => { const d = (k: number): number => Math.round(1e6 * (Math.abs(by[k]!) - Math.abs(cut[k]!))); return d(q) - d(p) || p - q; });
    for (let turn = 0; turn < 3; turn++) for (const k of order) if (over > grain - 1e-6 && fits(k, grain)) { cut[k]! += way * grain; over -= grain; }
    // 걸음보다 작은 끝수는 제 몫에서 가장 모자란 것에
    if (over > 1e-6) { const k = order.filter((q) => fits(q, over)).sort((p, q) => Math.abs(by[q]!) - Math.abs(cut[q]!) - Math.abs(by[p]!) + Math.abs(cut[p]!))[0]; if (k !== undefined) { cut[k]! += way * over; over = 0; } }
    if (over <= 1e-6) return { by: cut, left: 0 };
  }
  return { by, left };
}
export function planRow(row: Row, want: Want, grain = 0): RowPlan {
  const { members } = row;
  const fails: Fail[] = [];
  const of = (m: Member): Choice => want.of.get(m.key) ?? freeChoice();
  const was = members.at(-1)!.x1;
  const now = want.long ?? was;
  members.forEach((m, k) => { const next = members[k + 1]; if (next && m.x1 - next.x0 > LAP) fails.push({ why: 'lap', by: m.x1 - next.x0, keys: [m.key, next.key] }); });
  // ── 넣은 폭, 그대로 둘 것, 나눠 가질 것 ──
  const by = members.map((m) => { const c = of(m); return c.to === null ? 0 : c.to - wide(m); });
  const free = members.flatMap((m, k) => { const c = of(m); return c.to === null && c.share ? [k] : []; });
  const rest = now - was - by.reduce((a, b) => a + b, 0);
  if (Math.abs(rest) > EPS) {
    if (!free.length) fails.push({ why: 'none', by: rest, keys: [] });
    else {
      const got = shareOut(rest, free.map((k) => { const m = members[k]!; const c = of(m); return { now: wide(m), p: want.how === 'ratio' ? Math.max(wide(m), EPS) : 1, lo: Math.min(c.lo ?? 0, wide(m)), hi: Math.max(c.hi ?? Infinity, wide(m)) }; }), grain);
      free.forEach((k, q) => { by[k] = got.by[q]!; });
      if (got.left > EPS) fails.push({ why: rest < 0 ? 'short' : 'long', by: got.left, keys: free.map((k) => members[k]!.key) });
    }
  }
  let x = want.hold === 'right' ? was - now : 0;
  const main = members.map((m, k): Placed => { const at = x; x += by[k]!; return { m, by: by[k]!, at }; });
  // ── 선이 맞은 다른 줄 ──
  const edges = main.filter((p) => p.m.kind !== 'gap').flatMap(({ m, by: b, at }) => [[m.x0, at], [m.x1, at + b]] as [number, number][]);
  const shift = (v: number): number => { if (!want.follow) return 0; const [best] = edges.map(([e, d]) => [Math.abs(e - v), d] as const).filter(([d]) => d <= ALIGN).sort((p, q) => p[0] - q[0]); return best?.[1] ?? 0; };
  const others = row.others.map((m): Placed => { const at = shift(m.x0); return { m, at, by: shift(m.x1) - at }; });
  // ── 넣은 한계와, 겹치는 것 ──
  const blinds: RowPlan['blinds'] = { lo: [], hi: [] };
  for (const { m, by: b, at } of [...main, ...others]) {
    // 639차: 귀의 장은 귀 쪽 끝이 그대로면 폭을 바꾼다
    const slip = m.arm && m.arm.end ? at + b : at;
    if (m.pin && (Math.abs(slip) > EPS || (!m.arm && Math.abs(b) > EPS))) { fails.push({ why: 'pin', by: Math.max(Math.abs(b), Math.abs(at)), keys: [m.key] }); continue; }
    if (Math.abs(b) <= EPS) continue;
    const c = of(m);
    const to = wide(m) + b;
    // 필러가 제 두께보다 좁아지면 판이 아니라 각재다
    const least = m.kind === 'filler' ? m.box.v1 - m.box.v0 + 1 : m.arm ? m.arm.deep + ARM : 1;
    // 꼭 한계인 폭은 된다: 팔의 깊이를 잰 소수의 끝자리로 갈리지 않게
    if (to < least - 1e-6) { fails.push({ why: 'thin', by: least - to, keys: [m.key] }); continue; }
    if (b < 0) { if (c.lo === null) blinds.lo.push(m.key); else if (to < c.lo - EPS) fails.push({ why: 'lo', by: c.lo - to, keys: [m.key] }); }
    else if (c.hi === null) blinds.hi.push(m.key);
    else if (to > c.hi + EPS) fails.push({ why: 'hi', by: to - c.hi, keys: [m.key] });
  }
  const all = [...main.filter((p) => p.m.kind !== 'gap'), ...others];
  all.forEach((p, i) => all.slice(i + 1).forEach((q) => {
    const [a, b] = [p.m.box, q.m.box];
    if (shared(a.v0, a.v1, b.v0, b.v1) <= LAP || shared(a.z0, a.z1, b.z0, b.z1) <= LAP) return;
    const over = shared(p.m.x0 + p.at, p.m.x1 + p.at + p.by, q.m.x0 + q.at, q.m.x1 + q.at + q.by);
    if (over > Math.max(0, shared(p.m.x0, p.m.x1, q.m.x0, q.m.x1)) + 0.5) fails.push({ why: 'clash', by: over, keys: [p.m.key, q.m.key] });
  }));
  for (const p of all) for (const r of row.rest) {
    const [a, b] = [p.m.box, r.box];
    if (shared(a.v0, a.v1, b.v0, b.v1) <= LAP || shared(a.z0, a.z1, b.z0, b.z1) <= LAP) continue;
    const over = shared(p.m.x0 + p.at, p.m.x1 + p.at + p.by, r.x0, r.x1);
    if (over > Math.max(0, shared(p.m.x0, p.m.x1, r.x0, r.x1)) + 0.5) fails.push({ why: 'clash', by: over, keys: [p.m.key, r.key] });
  }
  // 길어진 만큼은 그대로 두지 않는 끝으로 나간다
  const room = row.room[want.hold === 'left' ? 1 : 0];
  if (room !== null && now - was > room + 0.5) fails.push({ why: 'wall', by: now - was - room, keys: [] });
  return { main, others, long: [was, now], fails, blinds };
}
// ───────────────────────── 636차: 귀에서 만나는 줄 ─────────────────────────

/** 귀에서 만난 것으로 볼 두 끝의 사이(귀의 필러까지), 옆 벽의 장의 앞면에서 이만큼까지는 귀의 것으로 볼 거리(상판의 내민 길이까지, mm) */
const [ELBOWS, NOSE] = [150, 60];
/** 귀에서 만나는 옆 벽의 줄들. ends: 이 줄과 그 줄에서 귀가 있는 끝(0 왼쪽, 1 오른쪽), deep: 이 줄의 그 끝에서 옆 벽의 줄이 차지한 데까지. 나란한 줄과 높이가 다른 줄은 아니다 */
export function cornered(row: Row, rows: readonly Row[]): { row: Row; ends: [0 | 1, 0 | 1]; deep: number }[] {
  /** 그 끝의 세로 선. 앞뒤로는 줄의 장이 차지한 데까지다(끝의 것이 얇은 필러일 수 있다) */
  const tip = (r: Row, e: 0 | 1): Box => { const l = r.members.filter((m) => m.kind !== 'gap'); const { box } = (e ? l.at(-1) : l[0])!; const { v0, v1 } = hullOf([box, ...unitsOf(r).filter((m) => !m.pin).map((m) => m.box)]); return { ...box, v0, v1, ...(e ? { u0: box.u1 } : { u1: box.u0 }) }; };
  const wider = (b: Box): Box => ({ ...b, u0: b.u0 - ELBOWS, u1: b.u1 + ELBOWS, v0: b.v0 - ELBOWS, v1: b.v1 + ELBOWS });
  return rows.flatMap((q) => {
    if (q === row || q.tier !== row.tier || Math.abs(row.right[0] * q.right[0] + row.right[1] * q.right[1]) > 0.9) return [];
    for (const e of [0, 1] as const) for (const f of [0, 1] as const) if (beside(row, wider(tip(row, e)), q, tip(q, f))) {
      const edge = e ? tip(row, e).u1 : tip(row, e).u0;
      // 그 줄의 장들의 네 귀 가운데 이 줄을 따라 가장 멀리 나온 데
      const far = unitsOf(q).filter((m) => !m.pin).flatMap(({ box: b }) => [b.u0, b.u1].flatMap((u) => [b.v0, b.v1].map((v) => (u * q.right[0] + v * q.front[0]) * row.right[0] + (u * q.right[1] + v * q.front[1]) * row.right[1]))).reduce((m, x) => Math.max(m, e ? edge - x : x - edge), 0);
      return [{ row: q, ends: [e, f] as [0 | 1, 0 | 1], deep: far + NOSE }];
    }
    return [];
  });
}
/** 바꾼 것이 하나라도 있나 */
export const changed = ({ main, others }: Pick<RowPlan, 'main' | 'others'>): boolean => [...main, ...others].some((p) => Math.abs(p.by) > EPS || Math.abs(p.at) > EPS);

// ───────────────────────── 635차: 줄째로 높이와 깊이 ─────────────────────────

/** 처음 끝과 맞은 끝이 옮겨 갈 만큼: 높이는 [밑, 위], 깊이는 [뒤, 앞](앞으로 나오면 +) */
export type Ends = [number, number];
/** high: 바닥의 줄은 바닥에서 장의 윗면까지, 벽에 건 줄은 장의 높이. deep: 몸통의 깊이(문은 뺌). hold: 벽에 건 줄에서 그대로 둘 끝. still: 사람이 고른 것(그대로 둔다면 참) */
export interface Rise { high: N; deep: N; hold: 'low' | 'top'; still: ReadonlyMap<string, boolean> }
export interface Risen { m: Member; up: Ends; out: number }
export interface RisePlan {
  /** 고른 줄과, 높이가 이어진 옆 벽의 줄들. 첫째가 고른 줄이다 */
  rows: { row: Row; units: Risen[]; fillers: Risen[]; shared: { s: Shared; up: Ends; out: Ends }[] }[];
  fails: Fail[];
  /** 아래 줄의 윗면(상판까지)과 그 위의 벽장 사이: 처음과 지금 */
  space: Ends | null;
}
/** 이보다(mm) 높이가 다르면 처음부터 그대로 둔다(키 큰 장), 얹히거나 매달린 것으로 볼 사이 */
export const [ODD, REST] = [150, 50];
/** 옮겨 가지 않음 */
const STAY: Ends = [0, 0];
export const floorOf = (r: Row): number => r.floor ?? r.members.reduce((m, x) => Math.min(m, x.box.z0), Infinity);
export const tallOf = (r: Row, m: Member): number => m.box.z1 - (r.tier === 'floor' ? floorOf(r) : m.box.z0);
/** 뒤에서 몸통의 앞까지: 문이 1 mm 더 나온 장도 몸통이 같으면 같은 깊이다 */
export const deepOf = (m: Member): number => (m.deep ? m.deep[1] - m.deep[0] : m.box.v1 - m.box.v0);
const frontOf = (m: Member): number => m.deep?.[1] ?? m.box.v1;
/** 가장 많은 값(1 mm 안에서 이어지는 것끼리 묶어 그 가운데의 것). 같으면 작은 것 */
export function usual(l: readonly number[]): N {
  const sets: number[][] = [];
  for (const v of [...l].sort((a, b) => a - b)) { const last = sets.at(-1); if (last && v - last.at(-1)! <= 1) last.push(v); else sets.push([v]); }
  const most = sets.reduce<number[]>((m, x) => (x.length > m.length ? x : m), []);
  return most[(most.length - 1) >> 1] ?? null;
}
const unitsOf = (r: Row): Member[] => r.members.filter((m) => m.kind === 'unit');
/** 그대로 두나: 사람이 고르지 않았으면 높이가 많이 다른 것만 */
export const stays = (r: Row, m: Member, still: ReadonlyMap<string, boolean>): boolean => still.get(m.key) ?? Math.abs(tallOf(r, m) - (usual(unitsOf(r).map((x) => tallOf(r, x))) ?? 0)) > ODD;
/** 위에서 본 두 네모가 닿나: 저마다의 두 축에서 본다 */
const beside = (p: Row, a: Box, q: Row, b: Box): boolean => {
  const corners = (r: Row, x: Box): [number, number][] => [[x.u0, x.v0], [x.u1, x.v0], [x.u1, x.v1], [x.u0, x.v1]].map(([u, v]) => [u! * r.right[0] + v! * r.front[0], u! * r.right[1] + v! * r.front[1]]);
  const [A, B] = [corners(p, a), corners(q, b)];
  return [p.right, p.front, q.right, q.front].every((d) => { const [x, y] = [A, B].map((l) => l.map((c) => c[0] * d[0] + c[1] * d[1])) as [number[], number[]]; const end = (l: number[], s: 1 | -1): number => s * l.reduce((m, v) => Math.max(m, s * v), -Infinity); return end(x, -1) <= end(y, 1) + LAP && end(y, -1) <= end(x, 1) + LAP; });
};
/** 높이를 함께 바꿀 줄들: 윗면이 같은 장이나 그 위의 판이 서로 닿아 이어진 옆 벽의 줄 */
export function linked(row: Row, rows: readonly Row[], still: ReadonlyMap<string, boolean>): Row[] {
  const out = [row];
  const tops = (r: Row): Box[] => { const l = unitsOf(r).filter((m) => !stays(r, m, still)).map((m) => m.box); return [...l, ...r.shared.filter((s) => !s.on && s.set === undefined && s.box.z1 - s.box.z0 <= THIN && l.some((b) => Math.abs(s.box.z0 - b.z1) <= LAP && shared(b.u0, b.u1, s.box.u0, s.box.u1) > 10)).map((s) => s.box)]; };
  for (const r of out) for (const q of rows) if (!out.includes(q) && q.tier === row.tier && q.wall !== undefined && tops(r).some((a) => tops(q).some((b) => (Math.abs(a.z1 - b.z1) <= LAP || Math.abs(a.z0 - b.z1) <= LAP || Math.abs(a.z1 - b.z0) <= LAP) && beside(r, a, q, b)))) out.push(q);
  return out;
}
export function raise(row: Row, rows: readonly Row[], want: Rise): RisePlan {
  const fails: Fail[] = [];
  const over = new Set<number>();
  const out: RisePlan['rows'] = [];
  const same = (p: Ends, q: Ends): boolean => Math.abs(p[0] - q[0]) <= EPS && Math.abs(p[1] - q[1]) <= EPS;
  for (const r of want.high === null ? [row] : linked(row, rows, want.still)) {
    const low = r.tier === 'floor';
    const units = unitsOf(r).map((m): Risen => {
      if (stays(r, m, want.still)) return { m, up: [0, 0], out: 0 };
      const by = want.high === null ? 0 : want.high - tallOf(r, m);
      const deeper = want.deep === null || r !== row || m.pin ? 0 : want.deep - deepOf(m);
      for (const [v, size] of [[by, m.box.z1 - m.box.z0], [deeper, deepOf(m)]] as const) if (size + v < 1) fails.push({ why: 'thin', by: 1 - size - v, keys: [m.key] });
      return { m, up: low || want.hold === 'low' ? [0, by] : [0 - by, 0], out: deeper };
    });
    /** 장마다 그 위에 얹은 판의 윗면 */
    const deck = new Map(units.map(({ m: { key, box: b } }) => [key, r.shared.reduce((z, { box: q, set }) => (set === undefined && q.z1 - q.z0 <= THIN && Math.abs(q.z0 - b.z1) <= LAP && shared(q.u0, q.u1, b.u0, b.u1) > 10 ? Math.max(z, q.z1) : z), b.z1)] as const));
    /** 다른 줄의 장과 함께 쓰는 판: 거기까지 닿은 끝은 그대로다 */
    const others = [...r.others.map((m) => m.box), ...r.shared.filter((x) => x.on && x.set === undefined && x.box.z1 - x.box.z0 <= THIN).map((x) => x.box)];
    /** 다른 줄의 것으로 읽었어도 이 줄에 닿아 있으면 함께 본다(상판과 벽장 사이를 채운 판) */
    const mine = (s: Shared): boolean => !s.on || units.some(({ m: { key, box: q } }) => shared(s.box.u0, s.box.u1, q.u0, q.u1) > 10 && (Math.abs(s.box.z0 - deck.get(key)!) <= LAP || (!low && Math.abs(s.box.z1 - q.z0) <= LAP)));
    /** 그 네모가 걸친 장들. 없으면 가장 가까운 것 */
    const near = (b: Box): Risen[] => { const l = units.filter(({ m }) => shared(b.u0, b.u1, m.box.u0, m.box.u1) > 10); if (l.length) return l; const far = (x: Risen): number => Math.max(x.m.box.u0 - b.u1, b.u0 - x.m.box.u1); const least = units.reduce((m, x) => Math.min(m, far(x)), Infinity); return units.filter((x) => far(x) <= least + LAP).sort((p, q) => Math.abs(p.m.box.z1 - b.z1) - Math.abs(q.m.box.z1 - b.z1)).slice(0, 1); };
    /** 장 하나를 보고 그 네모의 밑과 위가 옮겨 갈 만큼. 그 장과 위아래로 떨어져 있으면 null */
    const upBy = (b: Box, { m: { key, box: q }, up }: Risen, rigid: boolean): Ends | null => {
      const [z0, z1, mid] = [q.z0, deck.get(key)!, (q.z0 + q.z1) / 2];
      if (b.z0 > z1 + REST || b.z1 < (low ? floorOf(r) : z0) - REST) return null;
      const meets = (z: number, top: boolean): boolean => others.some((o) => Math.abs((top ? o.z0 : o.z1) - z) <= LAP && shared(o.u0, o.u1, b.u0, b.u1) > 1);
      if (rigid) { const by = low && b.z0 <= floorOf(r) + REST ? 0 : b.z1 >= q.z1 - LAP && b.z0 > z0 + REST ? up[1] : b.z0 <= z0 + LAP && b.z1 < q.z1 - REST ? up[0] : up[+((b.z0 + b.z1) / 2 > mid) as 0 | 1]; return [by, by]; }
      const end = (e: number): number => {
        if (e > z1 + LAP) return b.z0 >= q.z1 - LAP && !meets(e, true) ? up[1] : 0;
        if (!low && e < z0 - LAP) return b.z1 <= z0 + LAP && !meets(e, false) ? up[0] : 0;
        return e > mid ? up[1] : up[0];
      };
      return [end(b.z0), end(b.z1)];
    };
    /** 깊이를 바꾸는 장 */
    const moving = want.deep === null || r !== row ? [] : units.filter(({ m }) => !m.pin && !stays(r, m, want.still));
    const follow = (b: Box, i: number, rigid: boolean): { up: Ends; out: Ends } => {
      const l = near(b);
      const ups = l.flatMap((x) => { const got = upBy(b, x, rigid); return got ? [{ x, got }] : []; });
      const first = ups[0]?.got ?? STAY;
      if (ups.some(({ got }) => !same(got, first)) && !over.has(i)) { over.add(i); fails.push({ why: 'over', by: 0, i, keys: ups.filter(({ x }) => same(x.up, [0, 0])).map(({ x }) => x.m.key) }); }
      // 깊이: 앞의 줄은 바꾸는 장 가운데 가장 앞에 선 것을 따른다. 그래서 상판의 앞 내민 길이가 그대로이고, 나뉜 두 상판의 앞도 한 줄이다
      const hosts = ups.length ? ups.map((x) => x.x) : [];
      const was = (moving.length ? moving : hosts).reduce((m, { m: q }) => Math.max(m, frontOf(q)), -Infinity);
      const by = hosts.some((x) => moving.includes(x)) ? moving.reduce((m, { m: q, out: d }) => Math.max(m, frontOf(q) + d), -Infinity) - was : 0;
      const mid = hosts.length ? (hosts.reduce((m, x) => Math.min(m, x.m.box.v0), Infinity) + was) / 2 : 0;
      const fronts: Ends = rigid ? (Math.abs(b.v1 - was) <= Math.abs(b.v0 - (2 * mid - was)) ? [by, by] : [0, 0]) : [b.v0 > mid ? by : 0, b.v1 > mid ? by : 0];
      const held = hosts.filter((x) => !moving.includes(x));
      if (fronts.some((v) => Math.abs(v) > EPS) && held.length && !over.has(i)) { over.add(i); fails.push({ why: 'over', by: 0, i, keys: held.map((x) => x.m.key) }); }
      // ㄱ자로 이은 상판: 옆 벽의 줄까지 덮어 이 줄의 앞만 옮길 수 없다
      if (Math.abs(by) > EPS && b.v1 > was + ODD && b.v0 < was && !over.has(i)) { over.add(i); fails.push({ why: 'over', by: 0, i, keys: r.rest.filter((q) => beside(r, q.box, r, b)).map((q) => q.key) }); }
      return { up: [...first], out: fronts };
    };
    const fillers = r.members.filter((m) => m.kind === 'filler').map((m): Risen => { const got = follow(m.box, m.own[0]!, false); return { m, up: got.up, out: got.out[1] }; });
    const sets = new Map<number, Box>();
    for (const s of r.shared) if (mine(s) && s.set !== undefined) sets.set(s.set, hullOf([s.box, ...(sets.has(s.set) ? [sets.get(s.set)!] : [])]));
    const list = r.shared.filter(mine).map((s) => ({ s, ...follow(s.set === undefined ? s.box : sets.get(s.set)!, s.i, s.set !== undefined) }));
    out.push({ row: r, units, fillers, shared: list });
  }
  // ── 위의 벽장과의 사이와, 둘레의 장과 겹치는 것 ──
  let space: Ends | null = null;
  for (const { row: r, units, shared: list } of out) {
    const made = [...units.map((x) => ({ key: x.m.key, i: -1, b: x.m.box, up: x.up, out: [0, x.out] as Ends })), ...list.filter((x) => x.s.set === undefined && x.s.box.z1 - x.s.box.z0 <= THIN).map((x) => ({ key: '', i: x.s.i, b: x.s.box, up: x.up, out: x.out }))];
    const moved = (b: Box, up: Ends, o: Ends): Box => ({ ...b, z0: b.z0 + up[0], z1: b.z1 + up[1], v0: b.v0 + o[0], v1: b.v1 + o[1] });
    for (const x of made) {
      const now = moved(x.b, x.up, x.out);
      for (const o of r.others) {
        if (shared(x.b.u0, x.b.u1, o.box.u0, o.box.u1) <= 1 || Math.min(now.v1, o.box.v1) - Math.max(now.v0, o.box.v0) <= 1) continue;
        const gap = (b: Box): number => (r.tier === 'floor' ? o.box.z0 - b.z1 : b.z0 - o.box.z1);
        const [was, is] = [gap(x.b), gap(now)];
        if (was < -LAP) continue;
        if (was <= LAP) { if (x.key && Math.abs(is - was) > 0.5) fails.push({ why: 'atop', by: Math.abs(is - was), keys: [x.key, o.key] }); continue; }
        space = space ? [Math.min(space[0], was), Math.min(space[1], is)] : [was, is];
        if (is < -0.5) fails.push({ why: 'clash', by: 0 - is, ...(x.key ? { keys: [x.key, o.key] } : { i: x.i, keys: [o.key] }) });
      }
      if (x.key && r.roof !== undefined && now.z1 > r.roof + 0.5 && x.up[1] > EPS) fails.push({ why: 'roof', by: now.z1 - r.roof, keys: [x.key] });
      if (!x.key || (Math.abs(x.up[0]) <= EPS && Math.abs(x.up[1]) <= EPS && Math.abs(x.out[1]) <= EPS)) continue;
      for (const q of r.rest) {
        if (out.some((y) => y.row !== r && y.units.some((z) => z.m.key === q.key))) continue;
        const bite = (b: Box): number => Math.min(shared(b.u0, b.u1, q.box.u0, q.box.u1), shared(b.v0, b.v1, q.box.v0, q.box.v1), shared(b.z0, b.z1, q.box.z0, q.box.z1));
        if (bite(now) > Math.max(0, bite(x.b)) + 0.5) fails.push({ why: 'clash', by: bite(now), keys: [x.key, q.key] });
      }
    }
  }
  return { rows: out, fails, space };
}
/** 높이나 깊이를 바꾼 것이 하나라도 있나 */
export const raised = (p: RisePlan | null): boolean => !!p?.rows.some((r) => r.units.some((x) => Math.abs(x.up[0]) > EPS || Math.abs(x.up[1]) > EPS || Math.abs(x.out) > EPS));

// ───────────────────────── 짓기 ─────────────────────────

/** 워커에 맡길 것. irons: 그 부품들 가운데 철물 하나하나 */
export function askOf(row: Row, plan: RowPlan, irons: (own: readonly number[]) => number[][], more: Pick<RowAsk, 'flip' | 'kits' | 'corners'> & { split: SizeSplit['how'] & ('even' | 'ratio'); cut: boolean }, /** 635차: 줄째로 바꿀 높이와 깊이 */ rise: RisePlan | null = null): RowAsk {
  const moved = plan.others.some((p) => Math.abs(p.by) > EPS || Math.abs(p.at) > EPS);
  const member = (tier: number) => ({ m, by, at }: Placed): RowAsk['members'] => {
    if (m.kind === 'gap') return [];
    const metal = m.kind === 'unit' ? irons(m.own) : [];
    const gone = new Set(metal.flat());
    return [{ own: m.own.filter((i) => !gone.has(i)), irons: metal, by, at, split: { how: more.split }, tier, ...(m.kind === 'filler' ? { plate: true as const } : {}), ...(m.arm && Math.abs(by) > EPS ? { arm: m.arm } : {}), ...grown(m.key) }];
  };
  const lifts = new Map(rise?.rows.flatMap((r) => [...r.units, ...r.fillers].map((x) => [x.m.key, x] as const)) ?? []);
  function grown(key: string): { up?: Ends; out?: number } { const x = lifts.get(key); return { ...(x && x.up.some((v) => Math.abs(v) > EPS) ? { up: x.up } : {}), ...(x && Math.abs(x.out) > EPS ? { out: x.out } : {}) }; }
  const slid = new Map(rise?.rows.flatMap((r) => r.shared.map((x) => [x.s.i, x] as const)) ?? []);
  const also = (i: number): { up?: Ends; out?: Ends } => { const x = slid.get(i); return { ...(x?.up.some((v) => Math.abs(v) > EPS) ? { up: x.up } : {}), ...(x?.out.some((v) => Math.abs(v) > EPS) ? { out: x.out } : {}) }; };
  /** 높이가 이어진 옆 벽의 줄: 폭과 자리는 그대로다 */
  const sides = rise?.rows.slice(1) ?? [];
  return {
    right: row.right, front: row.front, kits: more.kits, flip: more.flip,
    members: [...plan.main.flatMap(member(0)), ...(moved ? plan.others.flatMap(member(1)) : []), ...sides.flatMap((r, k) => [...r.units, ...r.fillers].filter((x) => x.up.some((v) => Math.abs(v) > EPS)).flatMap((x) => member(2 + k)({ m: x.m, by: 0, at: 0 })))],
    shared: [...row.shared.flatMap(({ i, on, set }) => (on && !moved && !Object.keys(also(i)).length ? [] : [{ i, tier: on, ...(set === undefined ? {} : { set }), ...also(i) }])), ...sides.flatMap((r, k) => r.shared.filter((x) => x.up.some((v) => Math.abs(v) > EPS) && !row.shared.some((s) => s.i === x.s.i)).map(({ s: { i, set } }) => ({ i, tier: 2 + k, ...(set === undefined ? {} : { set: 1000 * (k + 1) + set }), ...also(i) })))],
    ...(more.cut ? { cut: true as const } : {}), ...(more.corners?.length ? { corners: more.corners } : {}),
  };
}
