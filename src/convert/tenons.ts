/**
 * 573차: 네모난 장부와 장부 구멍의 맞춤. 578차부터는 모퉁이가 둥글거나 끝을 깎은 것도 — 판의 끝이 다른 판의 구멍이나 홈에 들어간 자리에서 폭·두께·깊이의 여유를 셈한다(순수 셈, DOM 없음). mates.ts가 붙은 판을 찾은 뒤 부른다.
 *
 * - 구멍: 넓은 면과 옆면의 네모난 구멍과 홈, 두 끝이나 한 끝이 둥근 것, 모퉁이만 둥근 네모(578차). 입구의 네 변마다 막혔는지 트였는지 살을 짚어 본다. 마주 보는 두 변이 모두 막힌 쪽만 여유를 말한다(끝에서 끝까지 난 홈은 폭만).
 * - 장부: 입구를 지나 들어간 살의 단면(pegs.ts). 폭과 두께는 끝을 깎거나 둥글린 데가 아니라 곧은 데의 것이고, 단면의 모퉁이는 각졌거나 둥글다(578차). 속에서 넓어지는 것, 곧은 데가 없는 것은 크기를 하나로 말할 수 없어 적지 않는다.
 * - 여유 = 구멍의 크기 − 장부의 크기. 0은 꼭 맞는 것이고, 0보다 작으면 들어가지 않는다. 크기는 들어가는데 놓인 자리가 치우쳐 한쪽이 살에 겹친 것은 따로 가린다.
 *   장부의 길이는 끝에서 어깨까지다. 어깨가 입구에서 RISE_MM(10 mm) 안에 떠 있으면 다 들어가지 않은 것이고, 어깨가 없으면(판의 끝을 통째로 끼운 것) 지금 놓인 자리에서 끝면과 바닥의 거리를 깊이의 여유로 본다. 뚫린 구멍에는 깊이의 여유가 없다.
 * - 둥근 자리의 모퉁이(578차): 폭과 두께가 들어가도 각진 장부의 모퉁이는 둥근 살을 파고든다. 모퉁이마다 자리의 원에서 밖으로 나간 거리를 재고, 옆 벽에 겹친 것만으로 설명되는 만큼은 뺀다.
 *   벽 사이에서 어디로 옮겨도 겹치면 들어가지 않는 것이고, 지금 놓인 자리에서만 겹치면 치우친 것이다. 각진 자리에 든 둥근 장부는 맞는 것이고, 모퉁이에 틈이 남는다고만 적는다.
 * - 짝으로 보는 것: 1 mm(PAD_MM) 이상 들어가 있고, 막힌 두 변 사이의 여유가 SNUG_MM(2 mm) 안인 쪽이 하나는 있거나 모퉁이가 겹친 것이어야 한다. 큰 구멍에 헐겁게 지나는 판은 끼운 것이 아니다.
 */
import type { PlatePiece, PlateTenon } from '../app/protocol';
import type { P2 } from './dxf';
import { dot, gap, type Ring } from './outline';
import { blockOf, CORNERS, type Four, type Peg, type View } from './pegs';
import { type Pad, PAD_MM, walk } from './plates';
import type { V3 } from './remesh';

/** 끼운 것으로 볼 가장 큰 여유(mm) */
export const SNUG_MM = 2;
/** 막힌 구멍보다 이만큼 더 긴 장부까지, 뚫린 구멍을 지나 이만큼 나온 장부까지 본다(mm) */
export const DEEPER_MM = 10;
export const PAST_MM = 50;
/** 어깨가 입구에서 이만큼 떠 있는 것까지 덜 들어간 것으로 본다(mm) */
export const RISE_MM = 10;
/** 각진 자리와 둥근 장부의 모퉁이 사이의 틈과, 옆 벽에도 겹친 장부에서 모퉁이만 더 겹친 길이는 이보다 크면 적는다(mm) */
const CORNER_MM = 0.2;

/** 구멍의 입구. c: 가운데, n: 밖을 보는 쪽, e: 긴 쪽과 짧은 쪽, half: 그 절반의 길이, r: 모퉁이마다의 반지름(pegs.ts CORNERS의 차례) */
export interface Socket {
  c: V3;
  n: V3;
  e: [V3, V3];
  half: P2;
  r: Four<number>;
  deep: number;
  through: boolean;
  /** 뚫린 구멍의 두 입구는 같은 번호 */
  id: number;
  /** 구멍의 짝을 찾을 때도 보는 둥근 홈이면 그것. 장부가 들었으면 붙은 판이 있는 것이고(met), 그 장부의 판(held)에 짝이 되는 구멍이 없는 것은 말하지 않는다 */
  hole?: { met: boolean; held?: Solid[]; by?: PlatePiece[] };
}
/** 놓인 판에서 여기서 쓰는 것(mates.ts의 Body) */
export interface Solid {
  readonly level: number;
  solid(q: V3): boolean;
}

/** 고리가 네모거나 모퉁이만 둥근 네모면 가운데와 긴 쪽·짧은 쪽, 모퉁이의 반지름(way가 x, 왼쪽으로 직각이 y). 원이면 null */
export function socketRing(ring: Pick<Ring, 'parts'>, tol: number): { c: P2; way: P2; half: P2; r: Four<number> } | null {
  const { parts } = ring;
  if (parts.length === 4 && !parts.some((x) => x.round)) {
    const [a, b, c, d] = parts.map((x) => x.a) as [P2, P2, P2, P2];
    const [l, w] = [gap(a, b), gap(b, c)];
    if (!l || !w || Math.abs((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) > 1e-3 * l * w || gap([a[0] + c[0] - b[0], a[1] + c[1] - b[1]], d) > 1e-3 * (l + w)) return null;
    const [p, q, long, short] = l >= w ? [a, b, l, w] : [b, c, w, l];
    return { c: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], way: [(q[0] - p[0]) / long, (q[1] - p[1]) / long], half: [long / 2, short / 2], r: [0, 0, 0, 0] };
  }
  const flat = parts.reduce<{ way: P2; l: number }>((m, { a, b, round }) => { const l = round ? 0 : gap(a, b); return l > m.l ? { way: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], l } : m; }, { way: [1, 0], l: 0 });
  if (!flat.l) return null;
  const { way: [x, y] } = flat;
  const block = blockOf(walk({ parts, layer: '' }).map((p): P2 => [p[0] * x + p[1] * y, p[1] * x - p[0] * y]), tol);
  if (!block || block.corners.some((k) => k.pts)) return null;
  const { c, half, corners } = block;
  const r = corners.map((k) => k.r) as Four<number>;
  // 원(둥근 촉의 구멍)은 장부의 자리로 보지 않는다
  if (r.every((x) => x >= Math.max(half[0], half[1]) - tol)) return null;
  const back: P2 = [c[0] * x - c[1] * y, c[0] * y + c[1] * x];
  return half[0] >= half[1] ? { c: back, way: [x, y], half, r } : { c: back, way: [-y, x], half: [half[1], half[0]], r: [r[1], r[2], r[3], r[0]] };
}

const from = (o: V3, x: number, e: V3, y: number, f: V3, z: number, g: V3): V3 => [0, 1, 2].map((k) => o[k]! + x * e[k]! + y * f[k]! + z * g[k]!) as V3;
/** 구멍의 자리에 닿을 수 있는 것을 고르는 상자(작은 쪽 셋, 큰 쪽 셋). mm: 장면 단위 하나의 mm */
export function socketBox({ c, n, e, half, deep, through }: Socket, mm: number): number[] {
  const past = deep + (through ? PAST_MM : DEEPER_MM) / mm;
  const rise = RISE_MM / mm;
  const at = (k: number): number => c[k]! + (n[k]! * (rise - past)) / 2;
  const reach = (k: number): number => Math.abs(e[0][k]!) * half[0] + Math.abs(e[1][k]!) * half[1] + (Math.abs(n[k]!) * (rise + past)) / 2 + 0.1 / mm;
  return [...[0, 1, 2].map((k) => at(k) - reach(k)), ...[0, 1, 2].map((k) => at(k) + reach(k))];
}

/** body의 구멍 s의 네 변이 저마다 막혔나: [긴 쪽의 두 끝, 짧은 쪽의 두 끝]. 속이 빈 구멍이 아니면 null */
export function wallsOf(s: Socket, body: Solid): [[boolean, boolean], [boolean, boolean]] | null {
  const down = -s.deep / 2;
  if (body.solid(from(s.c, 0, s.e[0], 0, s.e[1], down, s.n))) return null;
  const more = 2 * body.level;
  const shut = (k: 0 | 1, sign: 1 | -1): boolean =>
    [-0.5, 0, 0.5].some((t) => {
      const [out, along] = [sign * (s.half[k] + more), t * s.half[1 - k]!];
      return body.solid(k ? from(s.c, along, s.e[0], out, s.e[1], down, s.n) : from(s.c, out, s.e[0], along, s.e[1], down, s.n));
    });
  return [[shut(0, -1), shut(0, 1)], [shut(1, -1), shut(1, 1)]];
}

/** 면이 입구를 지나 들어간 깊이(−는 입구 위의 높이) */
export const insertion = (s: Socket, pad: Pad): number => dot(s.n, s.c) - dot(s.n, pad.c);
/** 입구에서 본 자리 */
export const viewOf = ({ c, n, e }: Socket): View => {
  const [x, y, z] = [dot(e[0], c), dot(e[1], c), dot(n, c)];
  return { n, e, flat: (q) => [dot(e[0], q) - x, dot(e[1], q) - y], deep: (q) => z - dot(n, q) };
};
/** 구멍보다 큰 장부까지 옆으로 볼 거리의 절반 */
const reachOf = (s: Socket, mm: number, k: 0 | 1): number => s.half[k] + Math.max(SNUG_MM / mm, s.half[k]);
/** 두 끝이 a, b인 변이 구멍 속(low보다 깊은 데)에 들 수 있나 */
export function reaches(s: Socket, view: View, a: V3, b: V3, low: number, mm: number): boolean {
  if (Math.max(view.deep(a), view.deep(b)) <= low) return false;
  const [p, q] = [view.flat(a), view.flat(b)];
  return ([0, 1] as const).every((k) => Math.min(p[k], q[k]) <= reachOf(s, mm, k) && Math.max(p[k], q[k]) >= -reachOf(s, mm, k));
}

/** 장부의 모퉁이 하나가 자리의 원에서 밖으로 나간 거리(by)와 그 점(입구의 좌표). more: 옆 벽에 겹친 것으로 설명되지 않는 만큼 */
interface Dig {
  by: number;
  more: number;
  at: P2;
}
function digOf(s: Socket, { half, corners }: Peg['block'], [dx, dy]: P2, i: number): Dig {
  const r = s.r[i]!;
  const [x, y] = CORNERS[i]!;
  // 원의 가운데에서 바깥쪽으로 잰, 장부의 각진 모퉁이의 자리
  const [u, v] = [x * dx + half[0] - s.half[0] + r, y * dy + half[1] - s.half[1] + r];
  let best: Dig = { by: 0, more: 0, at: [0, 0] };
  if (r <= 0 || u <= 0 || v <= 0) return best;
  const { r: own, pts = [[own, own]] } = corners[i]!;
  for (const [a, b] of pts) {
    const p: P2 = [u - a, v - b];
    if (p[0] < 0 || p[1] < 0) continue;
    const l = Math.hypot(p[0], p[1]);
    const [ux, uy] = l > 0 ? [p[0] / l, p[1] / l] : [Math.SQRT1_2, Math.SQRT1_2];
    const by = l + own - r;
    if (by > best.by) best = { by, more: by - Math.hypot(Math.max(0, u - r), Math.max(0, v - r)), at: [x * (s.half[0] - r + p[0] + own * ux), y * (s.half[1] - r + p[1] + own * uy)] };
  }
  return best;
}
/** 볼록한 함수의 가장 작은 값이 놓인 자리 */
function least(f: (x: number) => number, lo: number, hi: number): number {
  for (let k = 0; k < 40 && hi > lo; k++) {
    const [a, b] = [lo + (hi - lo) / 3, hi - (hi - lo) / 3];
    if (f(a) <= f(b)) hi = b;
    else lo = a;
  }
  return (lo + hi) / 2;
}

/** 모퉁이가 겹친 자리: 벽 사이(free)에서 어디로 옮겨도 겹치면 가장 덜 겹치는 데의 것(never), 아니면 지금 놓인 자리 c의 것. 옆 벽에도 겹쳤으면 모퉁이가 slack보다 더 겹친 것만 센다 */
function jutOf(digs: (at: P2) => Dig[], c: P2, free: readonly [P2, P2], fuzz: number, slack: number): { said: Dig[]; never: boolean } | undefined {
  const here = digs(c);
  // 지금 걸린 모퉁이가 없어도, 옆 벽에 겹친 채면 벽 사이로 옮겼을 때 걸리는지 본다
  if (!here.length && free.every(([lo, hi], k) => c[k]! >= lo - fuzz && c[k]! <= hi + fuzz)) return undefined;
  const most = (l: readonly Dig[]): number => l.reduce((m, x) => Math.max(m, x.more), 0);
  const told = (l: readonly Dig[]): Dig[] => l.filter((x) => x.more > (x.by - x.more > fuzz ? slack : fuzz));
  const worst = (at: P2): number => most(digs(at));
  const row = (x: number): number => least((y) => worst([x, y]), free[1][0], free[1][1]);
  const x = least((x) => worst([x, row(x)]), free[0][0], free[0][1]);
  // 가운데가 답이면 그 값이 더 곧다
  const spots: P2[] = [[x, row(x)], [(free[0][0] + free[0][1]) / 2, (free[1][0] + free[1][1]) / 2]];
  const best = told(spots.map(digs).reduce((m, l) => (most(l) <= most(m) ? l : m)));
  const said = best.length ? best : told(here);
  return said.length ? { said, never: best.length > 0 } : undefined;
}

/** 578차: 구멍에 든 장부 하나의 맞춤과, 두 끝이 든 조각을 알아보는 데 쓰는 것(mates.ts) */
export interface Seated {
  tenon: Omit<PlateTenon, 'of'>;
  /** 장부의 가운데(입구의 높이에서), 어깨가 있나 */
  c: V3;
  shoulder: boolean;
}
/**
 * 판 a의 장부 peg가 구멍 s에 맞는가. walls: 구멍의 네 변(wallsOf), rises: 입구 위에서 같은 쪽을 보는 a의 면들의 높이(어깨일 수 있는 것), fuzz: 같은 크기로 볼 차이(장면 단위)
 */
export function tenonIn(s: Socket, walls: NonNullable<ReturnType<typeof wallsOf>>, a: Solid, peg: Peg, rises: readonly number[], fuzz: number, mm: number): Seated | null {
  const { block, long } = peg;
  const { c, half } = block;
  if (long < (0.98 * PAD_MM) / mm || long > s.deep + (s.through ? PAST_MM : DEEPER_MM) / mm) return null;
  const [lo, hi]: [P2, P2] = [[c[0] - half[0], c[1] - half[1]], [c[0] + half[0], c[1] + half[1]]];
  // 끝이 구멍 밖에 있으면 장부가 아니라 구멍 위에 걸친 것이다(반턱)
  if (([0, 1] as const).some((k) => lo[k] >= s.half[k] || hi[k] <= -s.half[k]) || !peg.feet.some((p) => Math.abs(p[0]) < s.half[0] && Math.abs(p[1]) < s.half[1])) return null;
  const size = [2 * half[0], 2 * half[1]] as const;
  /** 두 변마다 장부와 벽 사이(−는 겹침) */
  const sides = ([0, 1] as const).map((k) => [lo[k] + s.half[k], s.half[k] - hi[k]] as const);
  const flat = (v: number): number => (Math.abs(v) <= fuzz ? 0 : v);
  const room = ([0, 1] as const).map((k) => (walls[k]![0] && walls[k]![1] ? flat(2 * s.half[k] - size[k]) : null)) as [number | null, number | null];
  if (room.some((v, k) => v !== null && -v > Math.max(SNUG_MM / mm, s.half[k as 0]))) return null;
  const free = ([0, 1] as const).map((k): P2 => {
    // 벽 사이에서 장부의 가운데가 놓일 수 있는 데(트인 쪽으로는 자리를 벗어날 만큼)
    const by = Math.max(0, s.half[k] - half[k]);
    return [walls[k]![0] ? -by : -s.half[k] - half[k], walls[k]![1] ? by : s.half[k] + half[k]];
  }) as [P2, P2];
  const digs = (at: P2): Dig[] => CORNERS.map((_, i) => digOf(s, block, at, i)).filter((x) => x.by > fuzz);
  const dug = jutOf(digs, c, free, fuzz, CORNER_MM / mm);
  if (!dug && !room.some((v) => v !== null && Math.abs(v) <= SNUG_MM / mm + fuzz)) return null;
  const more = 2 * a.level;
  if (Math.min(size[0], size[1]) <= 2 * more) return null;
  // 어깨: 장부의 둘레 바로 바깥이 살이 되기 시작하는 면 가운데 가장 가까운 것
  const beyond = (h: number): boolean => [lo[0] - more, hi[0] + more].some((x) => a.solid(from(s.c, x, s.e[0], c[1], s.e[1], h, s.n))) || [lo[1] - more, hi[1] + more].some((y) => a.solid(from(s.c, c[0], s.e[0], y, s.e[1], h, s.n)));
  const rise = rises.filter((h) => beyond(h + more)).reduce((m, h) => Math.min(m, h), Infinity);
  const up = rise === Infinity ? 0 : Math.max(0, flat(rise));
  /** 크기로는 들어가는데 한쪽이 겹친 길이 */
  const over = ([0, 1] as const).map((k) => (room[k] !== null && room[k]! < 0 ? 0 : -[0, 1].reduce((m, i) => (walls[k]![i] ? Math.min(m, flat(sides[k]![i]!)) : m), 0)));
  const fine = (v: number): number => Number((v * mm).toFixed(3)) || 0;
  const say = (v: number | null): number | null => (v === null ? null : fine(v));
  const jut: PlateTenon['jut'] = dug && { n: dug.said.length, by: fine(dug.said.reduce((m, d) => Math.max(m, d.by), 0)), r: fine(s.r.reduce((m, r) => Math.max(m, r), 0)), ...(dug.never ? { never: true } : {}), at: digs(c).flatMap((d) => from(s.c, d.at[0], s.e[0], d.at[1], s.e[1], 0, s.n)) };
  const radii = block.corners.map((k) => k.r);
  const [r0, r1] = [radii.reduce((m, r) => Math.min(m, r)), radii.reduce((m, r) => Math.max(m, r))];
  /** 네 벽이 모두 가까운 자리의 막힌 모퉁이에서만 틈을 말한다 */
  const loose = room.every((v) => v !== null && v <= SNUG_MM / mm + fuzz) && radii.some((r, i) => (Math.SQRT2 - 1) * (r - s.r[i]!) > CORNER_MM / mm);
  return {
    c: from(s.c, c[0], s.e[0], c[1], s.e[1], 0, s.n),
    shoulder: rise !== Infinity,
    tenon: {
      size: [fine(size[0]), fine(size[1])],
      long: fine(long),
      room: [say(room[0]), say(room[1]), s.through ? null : fine(flat(s.deep - long - up))],
      ...(up ? { up: fine(up) } : {}),
      ...(over.some((v) => v > 0) ? { over: [fine(over[0]!), fine(over[1]!)] as [number, number] } : {}),
      ...(r1 > fuzz ? { r: [fine(r0), fine(r1)] as [number, number] } : {}),
      ...(peg.tip > fuzz ? { tip: fine(peg.tip) } : {}),
      ...(jut ? { jut } : {}),
      ...(loose ? { loose: true as const } : {}),
    },
  };
}
