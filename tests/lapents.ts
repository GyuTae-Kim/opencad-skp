/** 576차: 서로 파여 물린 두 판(손가락 장부 · 반턱 · 턱 · 따낸 자리)을 mm로 짓고, 답은 넣은 수로 셈한 뒤 두 판을 나눈 칸으로 다시 재어 본다(시험 전용 — 앱의 셈을 쓰지 않는다). 쓰는 시험: convert/laps576 */
import type { PlateJoin, PlateTooth } from '../src/app/protocol';
import { moved } from './mateents';
import { carved, type Bite } from './plateents';
import type { Ents, Model, V } from './twowriters';

/** 세상 축과 나란한 상자에서 상자들을 파낸 판(mm) */
export interface Block {
  lo: V;
  hi: V;
  bites: Bite[];
}
type Who = 0 | 1;
/** c: 이의 살 속의 점, w·m: 폭과 깊이의 축(m: 깊이의 쪽), wall: 상대의 벽 속의 점(그 살이 끝나는 데가 입이다), heel: 상대의 이 속의 점 — 거기서 어깨 쪽(축과 쪽)으로 제 어깨까지 잰다 */
interface Probe {
  c: V;
  w: number;
  m: [axis: number, way: 1 | -1];
  wall: V;
  heel?: { c: V; way: [axis: number, way: 1 | -1] };
}
interface Tooth {
  of: Who;
  size: [number, number];
  room: PlateTooth['room'];
  up: number;
  over: number;
  wall?: number;
  probe: Probe;
}
export interface LapCase {
  blocks: [Block, Block];
  /** null: 서로 물린 것으로 적지 않는다. first: 「→」의 앞에 오는 판, spans: 물린 자리의 네모일 수 있는 크기들(긴 쪽 먼저) */
  want: { kind: PlateJoin['kind']; first?: Who; teeth: Tooth[]; bare?: [number, number]; spans: [number, number][] } | null;
  /** 물린 자리를 비스듬히: x += y · slant */
  slant?: number;
  /** 어깨가 상대에 파고든 거리 */
  sunk?: number;
  tag: string;
}
const RISE = 10;
const up = (v: number): number => (v > 0 && v <= RISE ? v : 0);
const pos = (v: number): number => (v > 1e-6 ? v : 0);
const long = (a: number, b: number): [number, number] => (a >= b ? [a, b] : [b, a]);

export interface FingerSpec {
  /** 손가락의 자리(짝수째가 가의 것)와, 나눈 데마다의 틈(−는 겹침) */
  cuts: number[];
  gaps: number[];
  thick: [number, number];
  /** 손가락의 길이와, 어깨가 뜬 거리(−는 파고듦) */
  long: [number, number];
  rise?: [number, number];
  /** 없앤 손가락 */
  lost?: number;
  /** 끝 손가락이 상대보다 넓은 판의 나머지다: 상대는 그 앞에서 끝난다 */
  short?: boolean;
}
/** 가는 x로 눕고 나는 x = 300에 선다. 손가락은 y로 늘어선다 */
export function fingerCase({ cuts, gaps, thick: [ta, tb], long: [la, lb], rise: [ua, ub] = [0, 0], lost = -1, short = false }: FingerSpec): LapCase {
  const W = cuts.at(-1)!;
  const teeth = cuts.slice(0, -1).map((lo, k) => ({ of: (k % 2) as Who, lo: lo + (k ? gaps[k - 1]! / 2 : 0), hi: cuts[k + 1]! - (k + 2 < cuts.length ? gaps[k]! / 2 : 0) })).filter((_, k) => k !== lost);
  const bites = (of: Who, bite: (lo: number, hi: number) => Bite): Bite[] => {
    const mine = teeth.filter((t) => t.of === of);
    return [...mine, { lo: W + 1, hi: W }].map((t, k) => [k ? mine[k - 1]!.hi : -1, t.lo] as const).filter(([lo, hi]) => (lo < 0 ? hi > 0 : lo < W)).map(([lo, hi]) => bite(lo, hi));
  };
  const foot = ta - lb + ub;
  // 끝 손가락의 상대 판이 끝나는 데
  const last = teeth.at(-1)!.of;
  const wide = [0, 1].map((of) => (short && of !== last ? teeth.filter((t) => t.of === of).at(-1)!.hi : W));
  const a: Block = { lo: [0, 0, 0], hi: [300 + la - ua, wide[0]!, ta], bites: bites(0, (lo, hi) => [300 - ua, lo, -1, 301 + la, hi, ta + 1]) };
  const b: Block = { lo: [300, 0, foot], hi: [300 + tb, wide[1]!, 300], bites: bites(1, (lo, hi) => [299, lo, foot - 1, 301 + tb, hi, ta + ub]) };
  const [x, z] = [300 + Math.min(tb, la - ua) / 2, (Math.max(0, foot) + ta) / 2];
  const mid = (k: number): number => (teeth[k]!.lo + teeth[k]!.hi) / 2;
  if (teeth.length === 2) {
    const [g, w0, w1] = [gaps[0]!, teeth[0]!.hi, W - teeth[1]!.lo];
    return {
      blocks: [a, b],
      want: Math.min(ua, ub) > RISE || Math.min(ua, ub, g) > 1 ? null : { kind: 'corner', spans: [long(W, tb), long(W, ta)], teeth: [
        { of: 0, size: [ta, w0], room: [null, g], up: up(ua), over: pos(-ub), probe: { c: [x, w0 / 2, z], w: 2, m: [1, 1], wall: [x, 1, ta + ub + 1], heel: { c: [x, W - 1, z], way: [0, -1] } } },
        { of: 1, size: [tb, w1], room: [null, g], up: up(ub), over: pos(-ua), probe: { c: [x, W - w1 / 2, z], w: 0, m: [1, -1], wall: [299 - ua, W - 1, z], heel: { c: [x, 1, z], way: [2, 1] } } },
      ] },
      sunk: pos(-Math.min(ua, ub)),
      tag: '손가락 둘',
    };
  }
  const at = teeth.map((t, k): Tooth => {
    const by = [teeth[k - 1], teeth[k + 1]].map((o) => (o && o.of !== t.of ? o : null));
    const side = [by[0] ? t.lo - by[0].hi : null, by[1] ? by[1].lo - t.hi : null];
    const room = side[0] === null || side[1] === null ? null : side[0]! + side[1]!;
    // 상대의 손가락 가운데 가장 가까운 것
    const heel = teeth.map((o, i) => ({ i, d: o.of === t.of || (short && i === teeth.length - 1) ? Infinity : Math.abs(i - k) })).sort((p, q) => p.d - q.d)[0]!.i;
    return {
      of: t.of, size: [t.hi - t.lo, t.of ? lb - ub : la - ua], room: [room, null], up: up(t.of ? ub : ua), over: room !== null && room < 0 ? 0 : pos(-Math.min(side[0] ?? 0, side[1] ?? 0)),
      probe: { c: [x, mid(k), z], w: 1, m: t.of ? [2, -1] : [0, 1], wall: t.of ? [150, mid(k), ta - 1] : [301, mid(k), 200], heel: { c: [x, mid(heel), z], way: t.of ? [2, 1] : [0, -1] } },
    };
  });
  const crushed = at.some((t) => Math.max(-(t.room[0] ?? 0), t.over) > Math.max(2, t.size[0] / 2));
  if (short) at.pop();
  const bare = ([0, 1] as const).map((of) => teeth.filter((t, k) => t.of === of && teeth[k + 1]?.of === of && k + 2 < teeth.length + (short ? 0 : 1)).length) as [number, number];
  const span = short ? wide[1 - last]! : W;
  const rooms = at.flatMap((t) => (t.room[0] === null ? [] : [t.room[0]]));
  return { blocks: [a, b], want: crushed || Math.min(ua, ub) > RISE || !rooms.some((v) => Math.abs(v) <= 2) ? null : { kind: 'finger', teeth: at, ...(bare[0] || bare[1] ? { bare } : {}), spans: [long(span, ta), long(span, tb)] }, sunk: pos(-Math.min(ua, ub)), tag: '손가락' };
}

export interface CrossSpec {
  /** 가(x로 뻗음)와 나(y로 뻗음)의 폭, 만나는 쪽의 키, 판 깊이. 키가 폭보다 작으면 넓은 면끼리 */
  wide: [number, number];
  high: [number, number];
  dig: [number, number];
  /** 가·나의 파인 자리에 남는 옆 여유와, 한쪽으로 치우친 거리 */
  room?: [number, number];
  by?: [number, number];
  /** 바닥끼리 떨어진 거리 */
  gap?: number;
  /** 판의 끝에서 만나면 어깨가 뜬 거리 */
  end?: [number | null, number | null];
  slant?: number;
}
export function crossCase({ wide: [wa, wb], high: [ha, hb], dig: [da, db], room: [sa, sb] = [0, 0], by: [dx, dy] = [0, 0], gap = 0, end: [ea, eb] = [null, null], slant = 0 }: CrossSpec): LapCase {
  const c = 200;
  const z0 = ha - da - db + gap;
  const shift = ea === null ? dx : 0;
  const [n0, n1] = ea === null ? [c - wb / 2 - sa / 2, c + wb / 2 + sa / 2] : [c - wb / 2 - ea, 999];
  const [m0, m1] = eb === null ? [dy - sb / 2, wa + sb / 2 + dy] : [-999, wa + eb];
  const a: Block = { lo: [0, 0, 0], hi: [ea === null ? 400 : c + wb / 2, wa, ha], bites: [[n0, -1, ha - da, n1, wa + 1, ha + 1]] };
  const b: Block = { lo: [c - wb / 2 + shift, eb === null ? -160 : 0, z0], hi: [c + wb / 2 + shift, 260, z0 + hb], bites: [[-999, m0, z0 - 1, 999, m1, z0 + db]] };
  const cos = 1 / Math.hypot(1, slant);
  const [x, y, zf] = [c + shift, wa / 2, ha - da];
  const mine: Tooth = {
    of: 0, size: [wa, db - gap], room: [eb === null ? sb : null, gap], up: ea === null ? 0 : up(ea * cos), over: eb === null ? (sb < 0 ? 0 : pos(Math.abs(dy) - sb / 2)) : pos(-eb),
    probe: { c: [x, y, (Math.max(z0, 0) + zf) / 2], w: 1, m: [2, 1], wall: [x, m1 + 1, z0 + 0.5], ...(ea === null ? {} : { heel: { c: [x, y, zf + pos(gap) + 0.5], way: [0, -1] } }) },
  };
  const yours: Tooth = {
    of: 1, size: [wb * cos, da - gap], room: [ea === null ? sa * cos : null, gap], up: eb === null ? 0 : up(eb), over: (ea === null ? (sa < 0 ? 0 : pos(Math.abs(dx) - sa / 2)) : pos(-ea)) * cos,
    probe: { c: [x, y, (Math.min(ha, z0 + hb) + zf + gap) / 2], w: 0, m: [2, -1], wall: [n0 - 1, y, ha - 0.5], ...(eb === null ? {} : { heel: { c: [x, y, zf - pos(-gap) - 0.5], way: [1, 1] } }) },
  };
  const both = ea === null && eb === null;
  const kind = both ? 'cross' : ea !== null && eb !== null ? 'corner' : 'tee';
  const used = kind === 'tee' ? [eb !== null ? yours : mine] : [mine, yours];
  // 끼운 것이 아닌 것: 여유가 2 mm를 넘거나, 너무 겹쳤거나, 어깨가 없다
  const rooms = [mine, yours].flatMap((t) => (t.room[0] === null ? [] : [t.room[0]]));
  const crushed = [mine, yours].some((t) => Math.max(-(t.room[0] ?? 0), t.over) > Math.max(2, t.size[0] / 2)) || -gap > Math.max(2, Math.min(mine.size[1], yours.size[1]) / 2);
  const far = kind === 'corner' ? gap > 2 || Math.min(ea!, eb!) > RISE || Math.min(ea! * cos, eb!, gap) > 1 : !rooms.some((v) => Math.abs(v) <= 2);
  const laid = ha < wa || hb < wb;
  // 비스듬한 어깨가 멀면 어느 쪽으로 물렸는지 알 수 없다
  const lost = slant !== 0 && ((ea ?? 0) * cos > RISE || (eb ?? 0) > RISE);
  return {
    blocks: [a, b],
    want: crushed || far || lost ? null : { kind, ...(kind === 'tee' ? { first: used[0]!.of } : {}), teeth: used, spans: laid ? [long(wa / cos, wb)] : [long(da + db - gap, wa), long(da + db - gap, wb)] },
    ...(slant ? { slant } : {}),
    sunk: pos(-Math.min(ea ?? 0, eb ?? 0)),
    tag: `${kind === 'cross' ? '십자' : kind === 'tee' ? 'T자' : 'ㄱ자'} ${ha < wa && hb < wb ? '눕힘' : laid ? '걸터앉음' : '세움'}`,
  };
}

export interface RabbetSpec {
  /** 턱의 폭과 깊이, 턱을 낸 판과 놓인 판의 두께, 벽과 바닥까지의 거리(−는 파고듦) */
  size: [number, number];
  thick: [number, number];
  off: [number, number];
  /** 눕혀 놓은 판(넓은 면이 바닥에) */
  lying?: boolean;
  from?: number;
}
export function rabbetCase({ size: [r, d], thick: [ta, tp], off: [gw, gf], lying = false, from = 0 }: RabbetSpec): LapCase {
  const [x0, z0] = [300 - r + gw, ta - d + gf];
  const a: Block = { lo: [0, 0, 0], hi: [300, 200, ta], bites: [[300 - r, -1, ta - d, 301, 201, ta + 1]] };
  const b: Block = { lo: [x0, from, z0], hi: [x0 + (lying ? 200 : tp), from + 180, z0 + (lying ? tp : 200)], bites: [] };
  const mid = [Math.min(300, x0 + (lying ? 200 : tp)), from ? 100 : 90, Math.min(ta, z0 + (lying ? tp : 200))] as V;
  const c: V = [(Math.max(x0, 300 - r) + mid[0]) / 2, mid[1], (Math.max(z0, ta - d) + mid[2]) / 2];
  return {
    blocks: [a, b],
    want: gw > RISE || gf > RISE || (gw > 1 && gf > 1) ? null : { kind: 'rabbet', first: 1, spans: [], teeth: [{ of: 1, size: [r, d], room: [null, gf], up: 0, over: pos(-gw), wall: pos(gw), probe: { c, w: 0, m: [2, -1], wall: [300 - r - 1, mid[1], ta - 0.5] } }] },
    tag: lying ? '턱(눕힘)' : '턱(세움)',
  };
}

export interface NotchSpec {
  /** 따낸 자리의 폭과 깊이, 든 판의 폭과 두께, 치우침, 바닥까지의 거리 */
  hole: [number, number];
  board: [number, number];
  by?: number;
  gap?: number;
  thick: number;
  /** 같은 평면에 끼운 판 */
  flush?: boolean;
}
export function notchCase({ hole: [w, d], board: [bw, bd], by = 0, gap = 0, thick, flush = false }: NotchSpec): LapCase {
  const a: Block = { lo: [0, 0, 0], hi: [400, 200, thick], bites: [[200 - w / 2, 200 - d, -1, 200 + w / 2, 201, thick + 1]] };
  const x0 = 200 - bw / 2 + by;
  const b: Block = { lo: [x0, 200 - d + gap, flush ? 0 : -100], hi: [x0 + bw, 200 - d + gap + bd, flush ? thick : 200], bites: [] };
  const over = w < bw ? 0 : pos(Math.abs(by) - (w - bw) / 2);
  const y = (Math.min(200, 200 - d + gap + bd) + 200 - d + pos(gap)) / 2;
  return {
    blocks: [a, b],
    want: Math.abs(w - bw) > 2 || over > Math.max(2, bw / 2) ? null : { kind: 'groove', first: 1, spans: [], teeth: [{ of: 1, size: [bw, d - gap], room: [w - bw, gap], up: 0, over, probe: { c: [200 + by, y, thick / 2], w: 0, m: [1, -1], wall: [200 - w / 2 - 1, 199, thick / 2] } }] },
    tag: flush ? '따낸 자리(한 평면)' : '따낸 자리',
  };
}

/** 넣은 수로 셈한 답이 두 판을 나눈 칸으로 잰 것과 같은가. 다르면 그 글 */
export function counted({ blocks, want, slant = 0 }: LapCase): string {
  const full = (k: Who, q: V): boolean => {
    const { lo, hi, bites } = blocks[k];
    return q.every((v, i) => v > lo[i]! && v < hi[i]!) && !bites.some((b) => q.every((v, i) => v > b[i]! && v < b[i + 3]!));
  };
  const ticks = [0, 1, 2].map((i) => [...new Set(blocks.flatMap(({ lo, hi, bites }) => [lo[i]!, hi[i]!, ...bites.flatMap((b) => [b[i]!, b[i + 3]!])]))].sort((p, q) => p - q));
  /** q에서 축의 한쪽으로 가며 k의 살이 on이 되는(아니게 되는) 데까지, 지난 칸의 길이를 더한다. 없으면 Infinity */
  const walk = (k: Who, q: V, axis: number, way: 1 | -1, on: boolean): number => {
    const l = way > 0 ? ticks[axis]!.filter((t) => t > q[axis]!) : ticks[axis]!.filter((t) => t < q[axis]!).reverse();
    let [at, sum] = [q[axis]!, 0];
    for (const [i, t] of [...l, NaN].entries()) {
      const mid = [...q] as V;
      mid[axis] = Number.isNaN(t) ? at + way : (at + t) / 2;
      if (full(k, mid) === on && (i || on === full(k, q))) return sum;
      if (Number.isNaN(t)) break;
      [sum, at] = [sum + Math.abs(t - at), t];
    }
    return Infinity;
  };
  const near = (x: number | null, y: number | null): boolean => (x === null || y === null ? x === y : Math.abs(x - y) < 1e-6);
  for (const t of want?.teeth ?? []) {
    const { c, w, m: [m, way], wall, heel } = t.probe;
    const other = (1 - t.of) as Who;
    if (!full(t.of, c)) return `이의 점이 살 속이 아님 ${JSON.stringify(t)}`;
    const own = ([1, -1] as const).map((s) => walk(t.of, c, w, s, false));
    // 제 살의 끝에서 상대의 벽까지: 겹쳤으면 −
    const past = [...c] as V;
    const away = ([1, -1] as const).map((s, i) => {
      const d = walk(other, c, w, s, true);
      past[w] = c[w]! + s * (own[i]! + 0.01);
      // 제 살이 먼저 다시 나오면 그 사이는 빈 자리다
      return d === Infinity || walk(t.of, past, w, s, true) + own[i]! < d ? null : d - own[i]!;
    });
    const tip = walk(t.of, c, m, way, false);
    const floor = walk(other, c, m, way, true);
    const mouth = walk(other, wall, m, (-way) as 1 | -1, false) + (c[m]! - wall[m]!) * way;
    const depth = floor === Infinity ? null : floor - tip;
    const room = away[0] === null || away[1] === null ? null : away[0]! + away[1]!;
    const over = room !== null && room < 0 ? 0 : pos(-Math.min(away[0] ?? 0, away[1] ?? 0));
    const rise = heel ? walk(t.of, heel.c, heel.way[0], heel.way[1], true) - walk(other, heel.c, heel.way[0], heel.way[1], false) : 0;
    const got = { wide: t.wall === undefined ? own[0]! + own[1]! : own[1]! + (away[1] ?? 0) + (walk(0, [299.9, c[1], 0.1], 0, 1, false) + 299.9 - c[0]), long: t.wall === undefined ? tip + mouth : mouth + floor, room, depth, over, up: rise, wall: t.wall === undefined ? undefined : pos(away[1] ?? 0) };
    if (slant) for (const k of w ? (['up'] as const) : (['wide', 'room', 'over'] as const)) if (got[k] !== null) got[k]! /= Math.hypot(1, slant);
    if (!near(got.wide, t.size[0]) || !near(got.long, t.size[1]) || (t.wall === undefined && !near(got.room, t.room[0])) || (t.room[1] !== null && !near(got.depth, t.room[1])) || !near(got.over, t.over) || !near(up(got.up), t.up) || (t.wall !== undefined && !near(got.wall!, t.wall))) return JSON.stringify({ got, t });
  }
  return '';
}

export interface Look {
  /** 판마다: 자기 좌표의 축의 차례, 좌표의 자리수, 면을 칸마다 나눔, 뒤집은 면, 두 배로 늘여 놓은 축 */
  axes?: [V, V];
  digits?: number;
  lines?: [boolean, boolean];
  flip?: (k: number) => boolean;
  stretch?: number;
  /** 온 모형의 자세(세상 축의 줄 아홉 수와 옮긴 세 수) */
  pose?: readonly number[];
  /** 나를 먼저 적는다 */
  swap?: boolean;
  /** 그룹 속의 그룹에 */
  deep?: boolean;
  unit?: number;
}
/** 두 판을 놓은 모형 */
export function lapScene({ blocks, slant = 0 }: LapCase, { axes = [[0, 1, 2], [0, 1, 2]], digits, lines = [false, false], flip, stretch = -1, pose = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], swap = false, deep = false, unit = 2 }: Look = {}): Model {
  const parts = blocks.map(({ lo, hi, bites }, k): { name: string; ents: Ents; m: number[] } => {
    const ax = axes[k]!;
    const by = ax.map((_, i) => (i === stretch ? 2 : 1));
    const into = (p: readonly number[]): V => ax.map((a, i) => (p[a]! - lo[a]!) / by[i]!) as V;
    const size = into(hi);
    const box = (b: Bite): Bite => [...into([b[0], b[1], b[2]]), ...into([b[3], b[4], b[5]])] as Bite;
    let ents = carved(size, bites.map(box), { ...(digits === undefined || slant ? {} : { digits }), lines: lines[k]! });
    if (flip) ents = { ...ents, faces: ents.faces!.map((f, i) => (flip(i) ? { ...f, loops: f.loops.map((l) => [...l].reverse()) } : f)) };
    const ix = ax.indexOf(0), iy = ax.indexOf(1);
    if (slant) ents = moved(ents, (p) => p.map((v, i) => (i === ix ? v + ((p[iy]! * by[iy]! + lo[1]) * slant) / by[i]! : v)) as V);
    // 줄 = 세상의 축, 칸 = 판의 축
    const rows = [0, 1, 2].map((r) => [0, 1, 2].map((i) => (ax[i] === r ? by[i]! : 0)));
    const world = [0, 1, 2].map((r) => [0, 1, 2, 3].map((i) => [0, 1, 2].reduce((s, j) => s + pose[3 * r + j]! * (i === 3 ? lo[j]! : rows[j]![i]!), i === 3 ? pose[9 + r]! : 0)));
    return { name: k ? '나' : '가', ents, m: [...world.flatMap((r) => r.slice(0, 3)), ...world.map((r) => r[3]! / 25.4), 1] };
  });
  const l = swap ? parts.reverse() : parts;
  const defs: NonNullable<Model['defs']> = l.map(({ name, ents }) => ({ name, kind: 'component', ents }));
  const insts = l.map(({ m }, def) => ({ kind: 'component' as const, def, m }));
  if (!deep) return { defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]] };
  return {
    defs: [...defs, { name: '속', kind: 'group', ents: { insts } }, { name: '겉', kind: 'group', ents: { insts: [{ kind: 'group', def: 2, m: [0, 1, 0, -1, 0, 0, 0, 0, 1, 7, 3, -2, 1] }] } }],
    root: { insts: [{ kind: 'group', def: 3, m: [1, 0, 0, 0, 0, 1, 0, -1, 0, 4, 0, 5, 1] }] },
    options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]],
  };
}
/** 적은 것이 답과 다르면 그 글, 같으면 '' */
export function lapDiff(joins: readonly PlateJoin[], rows: readonly { names: string[] }[], want: LapCase['want'], slack: number): string {
  const who = (p: readonly [number, number]): Who => (rows[p[0]]!.names[0] === '나' ? 1 : 0);
  if (!want) return joins.some((j) => j.teeth) ? `물린 것이 아닌데 ${JSON.stringify(joins)}` : '';
  const j = joins[0];
  if (joins.length !== 1 || !j?.teeth) return `물린 자리가 없음 ${JSON.stringify({ joins, want })}`;
  const near = (x: number | null, y: number | null): boolean => (x === null || y === null ? x === y : Math.abs(x - y) <= slack);
  const got = j.teeth.map((t) => ({ ...t, of: who(j[t.of]) }));
  // 손가락은 어느 쪽에서 세어도 된다
  const left = [...got];
  const same = want.teeth.every((w) => {
    const k = left.findIndex((t) => t.of === w.of && t.size.every((v, i) => near(v, w.size[i]!)) && t.room.every((v, i) => near(v, w.room[i]!)) && near(t.up ?? 0, w.up) && near(t.over ?? 0, w.over) && (w.wall === undefined ? t.wall === undefined : near(t.wall ?? NaN, w.wall)));
    if (k >= 0) left.splice(k, 1);
    return k >= 0;
  }) && !left.length;
  const bare = j.bare ? (who(j.a) ? [j.bare[1], j.bare[0]] : j.bare) : [0, 0];
  const ok = same && j.kind === want.kind && (want.first === undefined || who(j.a) === want.first) && bare.join() === (want.bare ?? [0, 0]).join() && (!want.spans.length || want.spans.some((s) => s.every((v, i) => near(v, j.size[i]!))));
  return ok ? '' : JSON.stringify({ got: { ...j, teeth: got, first: who(j.a) }, want: { ...want, teeth: want.teeth.map(({ probe: _, ...t }) => t) } });
}

/** 무작위 하나. 소수 3자리(0.025 mm)로 적은 좌표를 두 배로 늘이면 꼭 맞는 자리가 0.05 mm까지 겹치므로 둘을 함께 쓰지 않는다. slack: 반올림한 좌표에서 견줄 차이, touch: 1 mm 안에서 마주 보는 면이 있나(없으면 붙은 판이 아니다) */
export function rolledLap(roll: () => number): { c: LapCase; look: Look; slack: number; tags: string[] } {
  const ri = (x: number, y: number): number => x + Math.floor(roll() * (y - x + 1));
  const pick = <X,>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const side = (): number => pick([0, 0, 0, 0.2, 0.4, 0.8, 1.6, -0.4, -1.5]);
  const heel = (): number => pick([0, 0, 0, 0, 0.6, 3, 9, 14, -0.5]);
  const t = (): number => pick([9, 12, 15, 18, 18, 25]);
  const shape = pick(['finger', 'finger', 'finger', 'cross', 'cross', 'cross', 'rabbet', 'notch'] as const);
  let c: LapCase;
  if (shape === 'finger') {
    const n = pick([2, 3, 3, 4, 5, 5, 6, 7]);
    const cuts = [0];
    const even = roll() < 0.4 ? ri(20, 50) : 0;
    for (let k = 0; k < n; k++) cuts.push(cuts[k]! + (even || ri(12, 60)));
    const same = roll() < 0.4 ? pick([0, 0, 0.1, 0.4, 0.8, -0.3, 1.6, -3]) : null;
    const [ta, tb] = [t(), t()];
    // 두 판이 한꺼번에 뜨지는 않아도 저마다 뜰 수 있다
    const rise: [number, number] = [heel(), heel()];
    const long: [number, number] = [tb + pick([0, 0, 0, 2, -2]), ta + pick([0, 0, 0, 1.5, -1])];
    if (long[0] - rise[0] < 2) rise[0] = 0;
    if (long[1] - rise[1] < 2) rise[1] = 0;
    c = fingerCase({ cuts, gaps: Array.from({ length: n - 1 }, () => same ?? pick([0, 0, 0.1, 0.3, 0.5, 0.9, -0.2, -0.6])), thick: [ta, tb], long, rise, ...(n > 4 && roll() < 0.25 ? { lost: ri(1, n - 3) } : {}), short: n > 2 && roll() < 0.2 });
  } else if (shape === 'cross') {
    const [flatA, flatB] = pick([[true, true], [true, true], [false, false], [false, false], [true, false], [false, true]] as const);
    const [wide, high]: [number, number][] = [[flatA ? ri(40, 90) : t(), flatB ? ri(40, 90) : t()], [flatA ? pick([18, 25, 30]) : ri(50, 140), flatB ? pick([18, 25, 30]) : ri(50, 140)]];
    const dig: [number, number] = [ri(5, high[0] - 6), ri(5, high[1] - 6)];
    const gap = Math.min(pick([0, 0, 0, 0.3, 0.8, 1.5, 3, 7, -0.4, -1.5]), Math.min(...dig) - 2);
    const room: [number, number] = [side(), side()];
    const end = pick([[false, false], [false, false], [false, true], [true, false], [true, true], [true, true]] as const);
    c = crossCase({ wide, high, dig, room, by: [pick([0, 0, 0, room[0] / 2, 0.7, -1.2]), pick([0, 0, 0, -room[1] / 2, 0.5])], gap, end: [end[0] ? heel() : null, end[1] ? heel() : null], ...(flatA && flatB && roll() < 0.3 ? { slant: pick([0.3, -0.6, 1]) } : {}) });
  } else if (shape === 'rabbet') {
    const ta = pick([12, 18, 18, 25]);
    c = rabbetCase({ size: [ri(8, 40), ri(4, ta - 4)], thick: [ta, pick([6, 9, 12, 18])], off: [pick([0, 0, 0.4, 0.9, 3, 14, -0.5]), pick([0, 0, 0.4, 0.9, 1.7, -0.3])], lying: roll() < 0.4, from: pick([0, 20]) });
  } else {
    const board: [number, number] = pick([[18, 80], [60, 12], [18, 30]]);
    const room = pick([0, 0, 0.3, 0.8, 1.8, 2.6, -0.6]);
    c = notchCase({ hole: [board[0] + room, ri(15, 70)], board, by: pick([0, 0, 0, room / 2, 0.6, -1.1]), gap: pick([0, 0, 0.5, 4, 13, -0.4]), thick: 18, flush: roll() < 0.3 });
  }
  const digits = c.slant ? undefined : pick([undefined, undefined, 4, 3]);
  const spin = (): [number, number] => { const x = 2 * Math.PI * roll(); return [Math.cos(x), Math.sin(x)]; };
  const [[p, q], [r, s], [x, y]] = [spin(), spin(), spin()];
  const still = roll() < 0.25;
  const mirror = roll() < 0.3 ? -1 : 1;
  const turn = still ? [1, 0, 0, 0, 1, 0, 0, 0, 1] : [p * r, q * r, -s, p * s * y - q * x, q * s * y + p * x, r * y, p * s * x + q * y, q * s * x - p * y, r * x];
  const axes = (): V => [...pick([[0, 1, 2], [1, 2, 0], [2, 0, 1], [1, 0, 2], [0, 2, 1]] as V[])] as V;
  const some = new Set(Array.from({ length: 12 }, () => ri(0, 40)));
  const look: Look = {
    axes: [axes(), axes()], ...(digits ? { digits } : {}), lines: [roll() < 0.25, roll() < 0.25], ...(roll() < 0.3 ? { flip: (k: number) => some.has(k) } : {}), stretch: roll() < 0.2 && digits !== 3 ? ri(0, 2) : -1,
    pose: [...turn.map((v) => mirror * v), 900 * roll(), -700 * roll(), 400 * roll()], swap: roll() < 0.5, deep: roll() < 0.3, unit: roll() < 0.3 ? 0 : 2,
  };
  const tags = [digits ? `소수 ${digits}자리` : '그대로 적은 좌표', still ? '바로 놓음' : '아무렇게나 돌림', ...(mirror < 0 ? ['거울'] : []), ...(look.lines!.some((v) => v) ? ['면을 나눔'] : []), ...(look.flip ? ['뒤집힌 면'] : []), ...(look.stretch! >= 0 ? ['늘여 놓음'] : []), ...(look.swap ? ['나를 먼저'] : []), ...(look.deep ? ['그룹 속의 그룹'] : []), ...(look.unit ? [] : ['인치']), ...(c.slant ? ['비스듬히'] : [])];
  return { c, look, slack: digits === 3 ? 0.13 : digits === 4 ? 0.04 : 0.004, tags };
}
