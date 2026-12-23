/**
 * 573차: 네모난 장부와 장부 구멍의 맞춤 — 판의 네모난 끝이 다른 판의 네모난 구멍이나 홈에 들어간 자리에서 폭·두께·깊이의 여유를 셈한다(순수 셈, DOM 없음). mates.ts가 붙은 판을 찾은 뒤 부른다.
 *
 * - 구멍: 넓은 면의 네모난 구멍과 홈(윤곽의 네모 고리), 옆면의 네모난 홈. 입구의 네 변마다 막혔는지 트였는지 살을 짚어 본다. 마주 보는 두 변이 모두 막힌 쪽만 여유를 말한다(끝에서 끝까지 난 홈은 폭만).
 * - 장부: 구멍 쪽을 보는 네모난 끝면이 입구를 지나 들어가 있고, 들어간 만큼이 그 네모 그대로인 것. 끝이 둥글거나 깎인 것, 어깨가 속에서 넓어지는 것은 크기를 하나로 말할 수 없어 적지 않는다.
 * - 여유 = 구멍의 크기 − 장부의 크기. 0은 꼭 맞는 것이고, 0보다 작으면 들어가지 않는다. 크기는 들어가는데 놓인 자리가 치우쳐 한쪽이 살에 겹친 것은 따로 가린다.
 *   장부의 길이는 끝에서 어깨까지다. 어깨가 입구에서 RISE_MM(10 mm) 안에 떠 있으면 다 들어가지 않은 것이고, 어깨가 없으면(판의 끝을 통째로 끼운 것) 지금 놓인 자리에서 끝면과 바닥의 거리를 깊이의 여유로 본다. 뚫린 구멍에는 깊이의 여유가 없다.
 * - 짝으로 보는 것: 1 mm(PAD_MM) 이상 들어가 있고, 막힌 두 변 사이의 여유가 SNUG_MM(2 mm) 안인 쪽이 하나는 있어야 한다. 큰 구멍에 헐겁게 지나는 판은 끼운 것이 아니다.
 */
import type { PlateTenon } from '../app/protocol';
import type { P2 } from './dxf';
import { dot, gap, type Ring } from './outline';
import { type Pad, PAD_MM } from './plates';
import type { V3 } from './remesh';

/** 끼운 것으로 볼 가장 큰 여유(mm) */
export const SNUG_MM = 2;
/** 막힌 구멍보다 이만큼 더 긴 장부까지, 뚫린 구멍을 지나 이만큼 나온 장부까지 본다(mm) */
export const DEEPER_MM = 10;
export const PAST_MM = 50;
/** 어깨가 입구에서 이만큼 떠 있는 것까지 덜 들어간 것으로 본다(mm) */
export const RISE_MM = 10;

/** 네모난 구멍의 입구. c: 가운데, n: 밖을 보는 쪽, e: 긴 쪽과 짧은 쪽, half: 그 절반의 길이 */
export interface Socket {
  c: V3;
  n: V3;
  e: [V3, V3];
  half: P2;
  deep: number;
  through: boolean;
  /** 뚫린 구멍의 두 입구는 같은 번호 */
  id: number;
}
/** 놓인 판에서 여기서 쓰는 것(mates.ts의 Body) */
export interface Solid {
  readonly level: number;
  solid(q: V3): boolean;
  /** 평평한 면의 둘레(두 끝의 장면 좌표를 여섯 수씩, 작은 둥근 구멍의 둘레는 뺀 것). 둥근 구멍의 벽이면 null */
  rim(pad: Pad): Float64Array | null;
}

/** 고리가 네모면 가운데와 긴 쪽·짧은 쪽 */
export function rectRing({ parts }: Pick<Ring, 'parts'>): { c: P2; way: P2; half: P2 } | null {
  if (parts.length !== 4 || parts.some((x) => x.round)) return null;
  const [a, b, c, d] = parts.map((x) => x.a) as [P2, P2, P2, P2];
  const [l, w] = [gap(a, b), gap(b, c)];
  if (!l || !w || Math.abs((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) > 1e-3 * l * w || gap([a[0] + c[0] - b[0], a[1] + c[1] - b[1]], d) > 1e-3 * (l + w)) return null;
  const [p, q, long, short] = l >= w ? [a, b, l, w] : [b, c, w, l];
  return { c: [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2], way: [(q[0] - p[0]) / long, (q[1] - p[1]) / long], half: [long / 2, short / 2] };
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
/**
 * 판 a의 면 pad가 구멍 s에 끼운 장부의 끝이면 그 맞춤. walls: 구멍의 네 변(wallsOf), rises: 입구 위에서 같은 쪽을 보는 a의 면들의 높이(어깨일 수 있는 것), fuzz: 같은 크기로 볼 차이(장면 단위)
 */
export function tenonIn(s: Socket, walls: NonNullable<ReturnType<typeof wallsOf>>, a: Solid, pad: Pad, rises: readonly number[], fuzz: number, mm: number): Omit<PlateTenon, 'of'> | null {
  const long = insertion(s, pad);
  if (long < (0.98 * PAD_MM) / mm || (!s.through && long > s.deep + DEEPER_MM / mm)) return null;
  const rim = a.rim(pad);
  if (!rim?.length) return null;
  const base = [dot(s.e[0], s.c), dot(s.e[1], s.c)];
  const [lo, hi]: [P2, P2] = [[Infinity, Infinity], [-Infinity, -Infinity]];
  const pts: P2[] = [];
  for (let i = 0; i < rim.length; i += 3) {
    const q = rim.subarray(i, i + 3);
    const p: P2 = [dot(s.e[0], q) - base[0]!, dot(s.e[1], q) - base[1]!];
    pts.push(p);
    for (const k of [0, 1] as const) [lo[k], hi[k]] = [Math.min(lo[k], p[k]), Math.max(hi[k], p[k])];
  }
  if (([0, 1] as const).some((k) => lo[k] >= s.half[k] || hi[k] <= -s.half[k])) return null;
  // 네모인가: 둘레의 변마다 두 끝이 두른 네모의 같은 변 위에 있다
  for (let i = 0; i < pts.length; i += 2)
    if (!([0, 1] as const).some((k) => [lo[k], hi[k]].some((v) => Math.abs(pts[i]![k] - v) <= a.level && Math.abs(pts[i + 1]![k] - v) <= a.level))) return null;
  const size = [hi[0] - lo[0], hi[1] - lo[1]] as const;
  /** 두 변마다 장부와 벽 사이(−는 겹침) */
  const sides = ([0, 1] as const).map((k) => [lo[k] + s.half[k], s.half[k] - hi[k]] as const);
  const flat = (v: number): number => (Math.abs(v) <= fuzz ? 0 : v);
  const room = ([0, 1] as const).map((k) => (walls[k]![0] && walls[k]![1] ? flat(2 * s.half[k] - size[k]) : null)) as [number | null, number | null];
  if (!room.some((v) => v !== null && Math.abs(v) <= SNUG_MM / mm + fuzz) || room.some((v, k) => v !== null && -v > Math.max(SNUG_MM / mm, s.half[k as 0]))) return null;
  // 들어간 만큼이 끝면의 네모 그대로인가: 모퉁이의 안은 살이고 바깥은 살이 아니다
  const more = 2 * a.level;
  const deep = Math.min(long, s.deep);
  if (Math.min(size[0], size[1]) <= 2 * more) return null;
  const at = (x: number, y: number, t: number): boolean => a.solid(from(s.c, x, s.e[0], y, s.e[1], -t * deep, s.n));
  for (const t of [0.1, 0.5, 0.9])
    for (const i of [0, 1])
      for (const j of [0, 1]) {
        const [x, y, u, v] = [i ? hi[0] : lo[0], j ? hi[1] : lo[1], i ? more : -more, j ? more : -more];
        if (!at(x - u, y - v, t) || at(x + u, y - v, t) || at(x - u, y + v, t)) return null;
      }
  // 어깨: 장부의 둘레 바로 바깥이 살이 되기 시작하는 면 가운데 가장 가까운 것
  const beyond = (h: number): boolean => [lo[0] - more, hi[0] + more].some((x) => a.solid(from(s.c, x, s.e[0], (lo[1] + hi[1]) / 2, s.e[1], h, s.n))) || [lo[1] - more, hi[1] + more].some((y) => a.solid(from(s.c, (lo[0] + hi[0]) / 2, s.e[0], y, s.e[1], h, s.n)));
  const rise = rises.filter((h) => beyond(h + more)).reduce((m, h) => Math.min(m, h), Infinity);
  const up = rise === Infinity ? 0 : Math.max(0, flat(rise));
  /** 크기로는 들어가는데 한쪽이 겹친 길이 */
  const over = ([0, 1] as const).map((k) => (room[k] !== null && room[k]! < 0 ? 0 : -[0, 1].reduce((m, i) => (walls[k]![i] ? Math.min(m, flat(sides[k]![i]!)) : m), 0)));
  const fine = (v: number): number => Number((v * mm).toFixed(3)) || 0;
  const say = (v: number | null): number | null => (v === null ? null : fine(v));
  return {
    size: [fine(size[0]), fine(size[1])],
    long: fine(long),
    room: [say(room[0]), say(room[1]), s.through ? null : fine(flat(s.deep - long - up))],
    ...(up ? { up: fine(up) } : {}),
    ...(over.some((v) => v > 0) ? { over: [fine(over[0]!), fine(over[1]!)] as [number, number] } : {}),
  };
}
