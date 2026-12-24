/**
 * 580차: 크기나 윤곽이 달라진 두 부품의 구멍·홈 — 바뀐 변마다 어느 끝에서 잰 거리를 지켰는지, 무엇이 그러지 않았는지(순수 셈). 두 판 견주기(versus.ts)만 쓴다.
 *
 * - 구멍·홈은 판도 각재도 여섯 면의 가공(bars.ts)으로 읽어 부품의 상자 안 세 축의 구간으로 둔다. 축은 길이(왼쪽 끝에서) · 폭(아래 끝에서) · 두께(앞면에서)
 * - 앞 판을 어떻게 돌리고 뒤집어 놓고 볼지는 상자의 자세마다 짝지어 보고 고른다: 짝이 없는 것이 적은 쪽, 가까운 끝에서의 거리가 달라진 것이 적은 쪽, 없애고 더한 것보다 크기가 바뀐 것으로 읽히는 쪽, 모형에 놓인 방향이 같은 쪽, 바뀐 변이 적은 쪽, 길이와 폭이 서로 뒤바뀌지 않은 쪽의 차례
 * - 바뀐 변을 따라 자리가 될 수 있는 데는 넷이다: 낮은 끝에서의 거리 그대로, 높은 끝에서의 거리 그대로, 가운데에서의 거리 그대로, 비율대로. 바뀌지 않은 변에서는 자리가 그대로여야 한다.
 *   한 구멍이 여러 자리에 맞고 한 자리를 여러 구멍이 다툴 수 있으므로, 가장 많이 짝지어지는 것 가운데 가까운 끝에서의 거리를 가장 많이 지킨 것을 고른다
 * - 가까운 끝: 앞 판에서든 지금 판에서든 그 끝에서의 거리가 변의 3분의 1이 안 되는 끝. 도면에서 재는 끝이다. 거기서의 거리가 그대로면 맞게 옮긴 것이고, 맞은편 끝에서의 거리만 그대로면 크기만 바꾸고 옮기지 않은 것이다.
 *   가운데 3분의 1에 있는 것은 어느 끝의 것이라고 할 수 없으므로, 넷 가운데 하나라도 지켰으면 그대로인 것으로 본다
 * - 같은 간격으로 셋 넘게 늘어선 것(선반 구멍)은 한 무리다: 거리는 무리의 양 끝에서 잰다. 두 끝의 것은 저마다의 끝을 지키고 사이의 것이 그 비율대로 벌어진 것(다시 나눈 목심)은 맞게 옮긴 것이다. 사람이 1 mm로 반올림한 것까지
 * - 정가운데에 대칭으로 놓인 둘(손잡이 구멍)도 간격이 그대로면 한 물건이다(twos의 mid): 하나씩 보면 어느 것도 가운데에 있지 않아, 옮기는 것을 잊어도 왼쪽 끝에서의 거리를 지킨 둘로만 보인다.
 *   581차: 그 둘 가운데 하나만 옮겨 간격이 달라진 것은 저마다는 어느 한 자리를 지킨 것이라 따로 본다(간격을 바꿔 다시 정가운데에 놓은 것은 말하지 않는다).
 *   두 끝에 저마다 매인 둘(경첩 · 앞뒤 줄 · 목심)과는 가운데가 제 끝보다 가까운지로 가른다(간격이 변의 절반보다 좁은가와 같다)
 * - 끝에서 끝까지 이어진 홈은 새 크기에서도 끝까지 이어져야 한다. 멈췄으면 남은 거리를 적는다. 한쪽 끝이 트인 홈은 멈춘 데의 자리로 본다
 * - 셈의 양: 자세마다 구멍·홈의 수에 비례한다. 자리는 칸으로 찾고, 서로 다투는 것끼리만 모아 짝짓는다
 */
import type { PlateBarWork, PlateWork, VersusEnds, VersusShift } from '../app/protocol';
import { type BarSeen, barWorks } from './bars';
import type { P2 } from './dxf';
import { Grid } from './mates';
import { areaOf, dot, reachOf, roundOf } from './outline';
import { type Plate, walk } from './plates';
import type { V3 } from './remesh';
import { veeLong, veeLoop } from './vees';

type Axis = 0 | 1 | 2;
const AXES: readonly Axis[] = [0, 1, 2];
/** 같은 자리로 볼 차이(mm) */
const NEAR_MM = 0.15;
/** 두 끝 사이를 다시 나눈 것을 사람이 반올림한 차이(mm) */
const EVEN_MM = 1.01;
/** 짝이 없는 것끼리 크기만 바뀐 것인지 대 볼 수(앞 판 × 지금 판) */
const CLOSE = 10_000;
/** 서로 다투는 것이 이보다 많으면(앞 판의 수 × 갈 수 있는 자리의 수) 값이 싼 것부터 짝짓는다 */
const HEAVY = 1_000_000;

/** 수 → 몇째 무리(이웃한 수의 차이가 tol 안이면 한 무리) */
export function classes(l: readonly number[], tol: number): (v: number) => number {
  const id = new Map<number, number>();
  let [last, n] = [-Infinity, -1];
  for (const v of [...new Set(l)].sort((a, b) => a - b)) {
    if (v - last > tol) n++;
    id.set(v, n);
    last = v;
  }
  return (v) => id.get(v)!;
}
/** 판의 좌표 → 장면 좌표 */
export const world = ({ pose: { u, v, n, o, at } }: Plate, x: number, y: number, z: number): V3 => AXES.map((i) => o[i]! + u[i]! * (x - at[0]) + v[i]! * (y - at[1]) + n[i]! * (z - at[2])) as V3;

/** 구멍·홈 하나: 상자 안의 구간(mm)과, 자리와 크기를 뺀 규격 */
export interface Feat {
  w: PlateBarWork;
  /** 갈래와 단면의 꼴. 수는 nums에 */
  kind: string;
  nums: number[];
  lo: V3;
  hi: V3;
  /** 파고든 축과 입구가 있는 끝. 마주 보는 두 면으로 뚫려 어느 쪽에서 보아도 같으면 both */
  dir: Axis | -1;
  side: 0 | 1;
  both: boolean;
  /** 말로 적을 면(barWorks가 읽은 것). 각진 홈의 dir는 자리에서 다시 정한다(cutIn) */
  face: [Axis | -1, 0 | 1];
  /** 자리를 가운데까지로 재는 것(둥근 구멍) */
  round: boolean;
  /** 한쪽만 둥근 홈의 둥근 끝, 비스듬히 자른 끝의 짧은 쪽 */
  way: [Axis, 0 | 1] | null;
  /** 자리를 견줄 수 없는 것(비스듬히 자른 끝, 비스듬한 변의 구멍): 규격만 */
  free: boolean;
  /** 네모가 아닌 윤곽의 따낸 데: 그 점들 */
  pts?: V3[];
}
interface Read {
  size: V3;
  list: Feat[];
  /** 곧은 변이 바깥 네모에 닿지 않는다(둥근 판): 끝이라 할 것이 없다 */
  loose: boolean;
  /** 네모가 아닌 윤곽이 있다 */
  bent: boolean;
}
/** 부품의 구멍·홈들. tenons: 두 어깨를 장부로 묶어 읽나(각재끼리만) */
function read(p: Plate, mm: number, tenons: boolean): Read {
  const seen: BarSeen = { rings: new Map(), bent: [], loose: false, tenons };
  const works = barWorks(p, mm, seen);
  const size = p.size.map((v) => v * mm) as V3;
  const [x0, y0] = reachOf(p.rings.filter((r) => r.layer === 'OUTLINE'));
  const flat = ([x, y]: P2): V3 => [(x - x0) * mm, (y - y0) * mm, size[2] / 2];
  const list = works.flatMap((w): Feat[] => {
    const { face, kind, at: [a, b], d = 0, len = 0, wide = 0, thick = 0, depth = 0, sunk = 0, tip, sink, corner, shape, hole, from, angle, round, through } = w;
    if (kind === 'shape') return [];
    const [dir, side] = ([[0, 0], [0, 1], [1, 1], [1, 0], [2, 0], [2, 1], [-1, 0]] as const)[face];
    const [u, v] = AXES.filter((k) => k !== dir) as [Axis, Axis];
    const [lo, hi]: [V3, V3] = [[0, 0, 0], [...size]];
    const free = kind === 'miter' || dir < 0;
    const all = kind === 'tenon' ? len : Math.max(depth, tip?.depth ?? 0);
    const nums = [
      ...(kind === 'hole' ? [d] : kind === 'sink' ? [d, hole!, from ?? 0] : []),
      ...(tip ? [tip.depth - depth, tip.angle / 10] : []), ...(sink ? [sink.d, sink.angle / 10] : []), ...(corner ? [corner.r] : []),
      ...(shape ? [shape.foot, shape.neck ?? 0, (shape.angle ?? 0) / 10, 9 * (shape.round ?? 0), 9 * (shape.met ?? 0)] : []), ...(angle === undefined ? [] : [kind === 'miter' ? angle : angle / 10]),
    ];
    let same = '';
    if (!free) {
      const put = (k: Axis, from: number, to: number): void => void ([lo[k], hi[k]] = [from, to]);
      put(dir as Axis, side ? size[dir as Axis]! - sunk - all : sunk, side ? size[dir as Axis]! - sunk : sunk + all);
      const mark = seen.rings.get(w);
      if (kind === 'hole' || kind === 'sink') {
        put(u, a - d / 2, a + d / 2);
        put(v, b - d / 2, b + d / 2);
      } else if (kind === 'slot' || kind === 'tenon') {
        put(u, a, a + (kind === 'tenon' ? wide : len));
        put(v, b, b + (kind === 'tenon' ? thick : wide));
      } else if (mark && 'wide' in mark) {
        const l = veeLoop(mark).map(flat);
        for (const k of [0, 1] as const) put(k, l.reduce((m, q) => Math.min(m, q[k]), Infinity), l.reduce((m, q) => Math.max(m, q[k]), -Infinity));
        // 변과 나란한 것은 길이가 상자에 있으므로 다른 홈처럼 늘어나거나 멈춘 것을 본다
        const lean = Math.min(Math.abs(mark.a[0]! - mark.b[0]!), Math.abs(mark.a[1]! - mark.b[1]!)) * mm;
        nums.push(lean, lean <= NEAR_MM ? 0 : veeLong(mark) * mm);
      } else {
        put(u, a - len / 2, a + len / 2);
        put(v, b - wide / 2, b + wide / 2);
        if (mark) {
          // 두른 네모에서 깎인 만큼: 곧은 데가 늘어나기만 한 것(모퉁이가 둥근 싱크 자리)은 크기가 달라져도 같다
          const l = walk(mark as Exclude<typeof mark, { wide: number }>);
          const [round, area] = [2 * (len + wide) - roundOf(l) * mm, Math.max(0, len * wide - Math.abs(areaOf(l)) * mm * mm)];
          const [r, r1] = [round / (8 - 2 * Math.PI), Math.sqrt(area / (4 - Math.PI))];
          if (r > NEAR_MM && Math.abs(r - r1) <= 0.04 * r) {
            // 네 모퉁이가 같은 만큼 둥근 네모: 한 파일에서는 호로, 다른 파일에서는 꺾은선으로 읽혔을 수 있다
            const oblong = 2 * r >= Math.min(len, wide) - 2 * NEAR_MM;
            same = oblong ? 'slot|true|||||' : 'slot||4||||';
            if (!oblong) nums.push(r);
          } else nums.push(round / 4, Math.sqrt(area + 100) - 10);
        }
      }
    }
    const both = !!through && !sink && !shape && !tip;
    const kinds = [kind, round ?? '', corner ? corner.some ?? 4 : '', shape?.form ?? '', tip ? 't' : '', sink ? 's' : '', through && !both ? '=' : ''].join('|');
    const way: Feat['way'] = w.tipped ? [u, (w.tipped - 1) as 0 | 1] : w.short ? [w.short < 4 ? 1 : 2, (w.short < 4 ? 3 - w.short : w.short - 4) as 0 | 1] : null;
    return [{ w, kind: same || kinds, nums, lo, hi, dir, side: both ? 0 : side, both, face: [dir, side], round: kind === 'hole' || kind === 'sink', way, free }];
  });
  for (const chain of seen.bent) {
    const pts = chain.flatMap(({ a, round }): P2[] => {
      if (!round) return [a];
      const t = Math.atan2(a[1] - round.c[1], a[0] - round.c[0]) + round.sweep / 2;
      return [a, [round.c[0] + round.r * Math.cos(t), round.c[1] + round.r * Math.sin(t)]];
    });
    const [a0, b0, a1, b1] = reachOf([{ parts: chain, layer: '' } as unknown as Parameters<typeof reachOf>[0][0]]);
    const [p0, p1] = [flat([a0, b0]), flat([a1, b1])];
    list.push({ w: { face: 4, kind: 'shape', at: [0, 0] }, kind: 'bent', nums: [], lo: [p0[0], p0[1], 0], hi: [p1[0], p1[1], size[2]], dir: 2, side: 0, both: true, face: [2, 0], round: false, way: null, free: false, pts: [...pts, chain[chain.length - 1]!.b].map(flat) });
  }
  return { size, list: list.map((f) => cutIn(f, size)), loose: seen.loose, bent: seen.bent.length > 0 };
}

/** 각진 홈: 두 축에 나란한 네모 상자라 어느 면에서 보아도 같은 것이다 */
const square = (f: Pick<Feat, 'kind'>): boolean => f.kind === 'slot||||||';
/**
 * 각진 홈이 어느 쪽에서 파고든 것인가: 두 면에 함께 트인 것(끝까지 이어진 턱, 옆으로 트인 관통 홈)은 크기에 따라 어느 면의 것으로 읽히는지가 갈리므로,
 * 한쪽 끝에만 닿은 축 가운데 두께 · 폭 · 길이의 차례로 정한다
 */
function cutIn(f: Feat, S: V3): Feat {
  if (!square(f)) return f;
  for (const k of [2, 1, 0] as const) {
    const [low, high] = [f.lo[k] <= NEAR_MM, S[k] - f.hi[k] <= NEAR_MM];
    if (low !== high) return { ...f, dir: k, side: low ? 0 : 1, both: false };
  }
  return f;
}

/** 상자를 돌려 놓기: 앞 판의 축이 지금 판의 몇째 축에 어느 쪽으로 놓이나 */
interface Turn {
  to: readonly [Axis, Axis, Axis];
  way: readonly [1 | -1, 1 | -1, 1 | -1];
}
const WAYS = [1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z) => [x, y, z] as unknown as Turn['way'])));
/** swap: 자리를 바꿔도 되는 두 축. mirror: 거울에 비춘 것만 */
const turnsOf = (swap: readonly [Axis, Axis], mirror: boolean): Turn[] =>
  [false, true].flatMap((cross) => {
    const to = AXES.map((k) => (!cross ? k : k === swap[0] ? swap[1] : k === swap[1] ? swap[0] : k)) as unknown as Turn['to'];
    return WAYS.flatMap((way) => ((way[0] * way[1] * way[2] > 0) !== cross) !== mirror ? [{ to, way }] : []);
  });
function turned(f: Feat, S: V3, { to, way }: Turn): Feat {
  const [lo, hi]: [V3, V3] = [[0, 0, 0], [0, 0, 0]];
  for (const k of AXES) [lo[to[k]], hi[to[k]]] = way[k]! > 0 ? [f.lo[k], f.hi[k]] : [S[k] - f.hi[k], S[k] - f.lo[k]];
  const end = (k: Axis, side: 0 | 1): 0 | 1 => (way[k]! > 0 ? side : ((1 - side) as 0 | 1));
  return {
    ...f, lo, hi,
    ...(f.dir < 0 ? {} : { dir: to[f.dir as Axis], side: f.both ? 0 : end(f.dir as Axis, f.side) }),
    ...(f.face[0] < 0 ? {} : { face: [to[f.face[0] as Axis], end(f.face[0] as Axis, f.face[1])] as Feat['face'] }),
    ...(f.way ? { way: [to[f.way[0]], end(...f.way)] as [Axis, 0 | 1] } : {}),
    ...(f.pts ? { pts: f.pts.map((p) => { const q: V3 = [0, 0, 0]; for (const k of AXES) q[to[k]] = way[k]! > 0 ? p[k] : S[k] - p[k]; return q; }) } : {}),
  };
}

/** 놓은 뒤의 크기 → 놓기 전의 크기 */
const turnedBack = (S: V3, { to }: Turn): V3 => AXES.map((k) => S[to[k]]) as V3;

/** 바뀐 변에서 지킨 것. low·high: 그 끝에서의 거리, mid: 가운데에서의 거리, part: 비율, both: 두 끝에 맞춰 늘어나거나 벌어짐, still: 바뀌지 않은 변이거나 파고든 쪽, stop: 끝까지 이어지던 것이 멈춤, deep: 깊이가 바뀜, none: 어느 것도 아님 */
type Keep = 'still' | 'low' | 'high' | 'mid' | 'part' | 'both' | 'stop' | 'deep' | 'none';
interface Target {
  lo: number;
  hi: number;
  keep: Keep;
  cost: number;
}
interface Link {
  a: number;
  b: number;
  keep: [Keep, Keep, Keep];
  cost: number;
  /** 이 변을 따라 간격을 그대로 두고 더 내거나 덜 낸 줄의 것 */
  more?: Axis;
}
/** 한 줄로 늘어선 것들. step: 같은 간격이면 그 간격 */
interface Row {
  l: number[];
  step?: number;
}
/** 그 변에서 자리를 재는 두 데: 둥근 구멍은 가운데, 한쪽이 트인 홈은 멈춘 데, 그 밖은 두 벽 */
function spots({ lo, hi, round }: Feat, k: Axis, S: number): [number, number] {
  if (round) return [(lo[k] + hi[k]) / 2, (lo[k] + hi[k]) / 2];
  const [l, r] = [lo[k] <= NEAR_MM, S - hi[k] <= NEAR_MM];
  return l === r ? [lo[k], hi[k]] : l ? [hi[k], hi[k]] : [lo[k], lo[k]];
}
/** 정가운데에 놓인 채인가. 두 끝까지 남은 데가 변의 10분의 1이 안 되면 두 끝에 맞춘 것이므로(끝에서 끝으로 난 홈) 가운데라고 하지 않는다 */
const centred = (L0: number, R0: number, S0: number, L1: number, R1: number, S1: number): boolean => Math.abs(L0 - R0) <= 2 * NEAR_MM && Math.abs(L1 - R1) <= 2 * NEAR_MM && 10 * L0 >= S0 && 10 * L1 >= S1;
/** 가까운 끝인가 */
const near = (d0: number, S0: number, d1: number, S1: number): boolean => 3 * d0 < S0 - NEAR_MM || 3 * d1 < S1 - NEAR_MM;

/** 앞 판의 구멍·홈이 그 변에서 놓일 수 있는 데. m: 자리(무리면 무리의 것) */
function targets(f: Feat, k: Axis, S0: number, S1: number, fixed: boolean, m: readonly [number, number]): Target[] {
  const [lo, hi, d] = [f.lo[k], f.hi[k], S1 - S0];
  const [l, r] = [lo <= NEAR_MM, S0 - hi <= NEAR_MM];
  const [L, R] = [m[0], S0 - m[1]];
  const out: Target[] = [];
  const add = (a: number, b: number, keep: Keep, cost: number): void => {
    if (a >= -NEAR_MM && b <= S1 + NEAR_MM) out.push({ lo: a, hi: b, keep, cost });
  };
  if (fixed || f.free) return [{ lo, hi: r ? S1 : hi, keep: 'still', cost: 0 }];
  const cut = (): void => {
    if (d > 0) for (const [a, cost] of [[0, 4], [d, 4], [d / 2, 4.1]] as const) add(lo + a, hi + a, 'stop', cost);
  };
  if (l && r) {
    add(0, S1, 'both', 0);
    cut();
    return out;
  }
  if (f.dir === k && !f.both) {
    add(f.side ? lo + d : lo, f.side ? hi + d : hi, 'still', 0);
    add(lo, hi + d, 'deep', 3);
    if (square(f)) cut();
    return out;
  }
  /** 그렇게 놓으면 가까운 끝에서의 거리가 달라지나 */
  const cost = (keep: 'low' | 'high' | 'mid' | 'part', by: number): number => {
    const [a, b] = [near(L, S0, L + by, S1), near(R, S0, R + d - by, S1)];
    if (keep === 'low') return (b ? 2 : 0) + (a ? 0 : 0.2) + (L <= R ? 0 : 0.1);
    if (keep === 'high') return (a ? 2 : 0) + (b ? 0 : 0.2) + (R < L ? 0 : 0.1);
    if (keep === 'mid' && centred(L, R, S0, L + by, R + d - by, S1)) return 0;
    return keep === 'mid' ? (a || b ? 2.2 : 0.4) : a || b ? 2.5 : 0.5;
  };
  const ways = [['low', 0], ['high', d], ['mid', d / 2], ['part', ((m[0] + m[1]) / 2) * (S1 / S0 - 1)]] as const;
  if (l || r) {
    // 한쪽 끝이 트인 홈: 멈춘 데가 옮겨 다닌다
    for (const [keep, by] of ways) add(l ? 0 : lo + by, l ? hi + by : S1, keep, cost(keep, by));
    if (!f.pts) cut();
    return out;
  }
  const own = (lo + hi) / 2;
  for (const [keep, by] of ways) {
    const go = keep === 'part' ? own * (S1 / S0 - 1) : by;
    add(lo + go, hi + go, keep, cost(keep, by));
    // 간격은 그대로 두고 줄이 통째로 비율대로 옮겨진 것
    if (Math.abs(go - by) > NEAR_MM) add(lo + by, hi + by, keep, cost(keep, by) + 0.1);
  }
  if ((!f.round || f.dir === k) && !f.pts) {
    add(lo, hi + d, 'both', 0.1);
    add((lo * S1) / S0, (hi * S1) / S0, 'part', 2.6);
  }
  return out;
}

/** 같은 규격인가(자리와 크기는 빼고. 각진 홈은 상자가 겹치면 같은 것이다) */
const alike = (a: Feat, b: Feat): boolean =>
  a.kind === b.kind && (square(a) || (a.dir === b.dir && (a.both || b.both || a.side === b.side))) && a.way?.join() === b.way?.join() && a.nums.every((v, i) => Math.abs(v - b.nums[i]!) <= NEAR_MM);
/** 네모가 아닌 따낸 데의 점들이 그대로 옮겨 갔나 */
const traced = (a: Feat, b: Feat): boolean =>
  !a.pts || (a.pts.length === b.pts!.length && a.pts.every((p) => b.pts!.some((q) => AXES.every((k) => k === a.dir || Math.abs(q[k] - b.lo[k] - p[k] + a.lo[k]) <= 2 * NEAR_MM))));
/** 칸에 넣을 두 축: 파고든 축을 뺀 것 */
const across = (f: Feat): [Axis, Axis] => AXES.filter((k) => k !== (f.dir < 0 || square(f) ? 2 : f.dir)) as [Axis, Axis];

/** 가장 많이, 그 가운데 가장 싸게 짝짓는다. edges: 앞의 것마다 갈 수 있는 데 */
function assign(edges: readonly Link[][], m: number): Link[] {
  const n = edges.length;
  const up = Array.from({ length: n + m }, (_, i) => i);
  const root = (i: number): number => {
    while (up[i] !== i) i = up[i] = up[up[i]!]!;
    return i;
  };
  for (const l of edges) for (const { a, b } of l) up[root(a)] = root(n + b);
  const packs = new Map<number, number[]>();
  edges.forEach((l, i) => {
    if (!l.length) return;
    const pack = packs.get(root(i));
    if (pack) pack.push(i);
    else packs.set(root(i), [i]);
  });
  const mine: (Link | undefined)[] = [];
  const held = new Map<number, Link>();
  for (const pack of packs.values()) {
    const all = pack.flatMap((i) => edges[i]!);
    if (pack.length * all.length > HEAVY) {
      for (const x of all.sort((p, q) => p.cost - q.cost)) if (!mine[x.a] && !held.has(x.b)) held.set(x.b, (mine[x.a] = x));
      continue;
    }
    for (;;) {
      // 짝이 없는 앞의 것에서 짝이 없는 뒤의 것까지 가장 싼 길: 맺은 짝을 풀면 그 값을 돌려받는다
      const far = new Map<number, number>();
      const from = new Map<number, Link>();
      const line = pack.filter((i) => !mine[i]);
      const cost = new Map(line.map((i) => [i, 0]));
      const queued = new Set(line);
      for (let h = 0; h < line.length; h++) {
        const i = line[h]!;
        queued.delete(i);
        for (const x of edges[i]!) {
          const c = cost.get(i)! + x.cost;
          if (x === mine[i] || c >= (far.get(x.b) ?? Infinity) - 1e-9) continue;
          far.set(x.b, c);
          from.set(x.b, x);
          const next = held.get(x.b);
          if (!next || c - next.cost >= (cost.get(next.a) ?? Infinity) - 1e-9) continue;
          cost.set(next.a, c - next.cost);
          if (!queued.has(next.a)) {
            queued.add(next.a);
            line.push(next.a);
          }
        }
      }
      let end = -1;
      for (const [b, c] of far) if (!held.has(b) && (end < 0 || c < far.get(end)! - 1e-9)) end = b;
      if (end < 0) break;
      for (let b = end; ; ) {
        const x = from.get(b)!;
        const old = mine[x.a];
        held.set(b, (mine[x.a] = x));
        if (!old) break;
        b = old.b;
      }
    }
  }
  return mine.flatMap((x) => x ?? []);
}

/** 한 줄에 놓인 같은 것들: 그 변의 자리만 다른 것끼리, 자리의 차례로 */
function tracks(list: readonly Feat[], k: Axis, S: number): number[][] {
  const at = classes(list.flatMap((f) => [...f.lo, ...f.hi, ...f.nums, f.hi[k] - f.lo[k]]), NEAR_MM);
  const by = new Map<string, number[]>();
  list.forEach((f, i) => {
    if (f.free || f.dir === k || f.lo[k] <= NEAR_MM || S - f.hi[k] <= NEAR_MM) return;
    const o = AXES.filter((x) => x !== k);
    const key = [f.kind, f.dir, f.side, f.way?.join('') ?? '', ...f.nums.map(at), at(f.hi[k] - f.lo[k]), ...o.map((x) => `${at(f.lo[x])} ${at(f.hi[x])}`)].join();
    const l = by.get(key);
    if (l) l.push(i);
    else by.set(key, [i]);
  });
  return [...by.values()].map((l) => l.sort((a, b) => list[a]!.lo[k] - list[b]!.lo[k]));
}
/** 같은 간격으로 늘어선 것들. mid: 둘뿐인 것이 정가운데에 대칭으로 놓인 한 물건(손잡이)인가 */
interface Even {
  l: number[];
  step: number;
  mid?: boolean;
}
/**
 * 줄에서 이웃한 둘들. 같은 간격으로 더 이어지는 것은 늘어선 줄이므로 뺀다(그래서 간격이 같은 둘끼리는 겹치지 않는다).
 * 정가운데에 대칭인 둘은 저마다 가운데까지가 제 끝까지보다도 바깥 이웃까지보다도 가까우면 한 물건이다: 제 끝이 더 가까우면 두 끝에 저마다 매인 것(경첩), 바깥 이웃이 더 가까우면 그 이웃과 한 벌(손잡이 두 벌)이다
 */
function twos(l: readonly number[], of: readonly Feat[], k: Axis, S: number): Even[] {
  const at = l.map((i) => (of[i]!.lo[k] + of[i]!.hi[k]) / 2);
  const gap = (i: number): number => (i < 0 || i + 1 >= l.length ? Infinity : at[i + 1]! - at[i]!);
  return l.slice(1).flatMap((b, i): Even[] => {
    const step = gap(i);
    const out = [gap(i - 1), gap(i + 1)];
    if (out.some((v) => Math.abs(v - step) <= EVEN_MM)) return [];
    const mid = Math.abs(at[i]! + at[i + 1]! - S) <= 2 * NEAR_MM && step / 2 + NEAR_MM < Math.min(at[i]!, S - at[i + 1]!, ...out);
    return [{ l: [l[i]!, b], step, mid }];
  });
}
/** 같은 간격으로 셋 넘게 늘어선 것끼리(그 밖은 하나씩). far: 이웃한 둘의 간격들. 모두 같아야 한 무리다 */
function runs(l: readonly number[], far: (a: number, b: number) => number[]): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < l.length; ) {
    let j = i + 1;
    if (j < l.length) {
      const step = far(l[i]!, l[j]!);
      while (j + 1 < l.length && far(l[j]!, l[j + 1]!).every((v, x) => Math.abs(v - step[x]!) <= 2 * NEAR_MM)) j++;
    }
    const n = j - i >= 2 ? j - i + 1 : 1;
    out.push(l.slice(i, i + n));
    i += n;
  }
  return out;
}

/** 줄에서 같은 간격으로 셋 넘게 늘어선 토막들 */
const evenly = (l: readonly number[], of: readonly Feat[], k: Axis): Even[] =>
  runs(l, (a, b) => [of[b]!.lo[k] - of[a]!.lo[k]]).flatMap((r) => (r.length > 2 ? [{ l: r, step: (of[r[r.length - 1]!]!.lo[k] - of[r[0]!]!.lo[k]) / (r.length - 1) }] : []));
/** 수와 간격이 그대로인 한 물건인가. 둘뿐이면 어느 한 판에서 정가운데에 대칭이어야 한다 */
const rigid = (x: Even, y: Even): boolean => x.l.length === y.l.length && Math.abs(x.step - y.step) <= NEAR_MM && (x.l.length > 2 || !!x.mid || !!y.mid);
/** 아무 규칙도 없이 by만큼 옮겨진 값: 어느 끝에서든 덜 옮겨진 쪽으로 읽는다 */
const strayed = (by: number, S0: number, S1: number): number => 5 + (0.4 * Math.min(Math.abs(by), Math.abs(S1 - S0 - by))) / Math.max(S0, S1);

/** 한 자세에서 짝지은 것 */
interface Fit {
  turn: Turn;
  old: Feat[];
  links: Link[];
  lost: number[];
  more: number[];
  /** 자리는 그대로인데 크기가 바뀐 것 */
  grown: [number, number][];
}
function fit(list: readonly Feat[], now: readonly Feat[], S0: V3, S1: V3, fixed: readonly boolean[], turn: Turn): Fit {
  const old = list.map((f) => cutIn(turned(f, turnedBack(S0, turn), turn), S0));
  const cells = new Map<string, Grid<number>>();
  const cellOf = (f: Feat): string => (square(f) ? f.kind : `${f.dir}|${f.kind}`);
  now.forEach((f, i) => {
    const [u, v] = across(f);
    let g = cells.get(cellOf(f));
    if (!g) cells.set(cellOf(f), (g = new Grid(4 * NEAR_MM)));
    g.put(f.free ? [0, 0] : [f.lo[u], f.lo[v]], i);
  });
  // 무리: 앞 판에서 같은 간격으로 늘어선 것은 무리의 두 끝에서 잰 자리로 본다
  const seat = AXES.map((k) => old.map((f) => spots(f, k, S0[k])));
  const lines = AXES.map((k) => (fixed[k] ? [] : tracks(old, k, S0[k])));
  for (const k of AXES)
    for (const l of lines[k]!)
      for (const run of runs(l, (a, b) => [old[b]!.lo[k] - old[a]!.lo[k]])) {
        const all: [number, number] = [seat[k]![run[0]!]![0], seat[k]![run[run.length - 1]!]![1]];
        for (const i of run) seat[k]![i] = all;
      }
  const ways = old.map((f, i) => AXES.map((k) => targets(f, k, S0[k], S1[k], fixed[k]!, seat[k]![i]!)));
  const rows1 = AXES.map((k) => (fixed[k] || !lines[k]!.some((l) => l.length > 1) ? [] : tracks(now, k, S1[k])));
  /** 통째로 옮겨질 수 있는 것: 변마다 늘어선 줄끼리, 그리고 정가운데에 대칭인 것이 있으면 둘끼리 */
  const packs = AXES.flatMap((k): { k: Axis; from: Even[]; to: Even[] }[] => {
    if (fixed[k]) return [];
    const [from, to] = [lines[k]!.flatMap((l) => twos(l, old, k, S0[k])), rows1[k]!.flatMap((l) => twos(l, now, k, S1[k]))];
    return [{ k, from: lines[k]!.flatMap((l) => evenly(l, old, k)), to: rows1[k]!.flatMap((l) => evenly(l, now, k)) }, ...([...from, ...to].some((x) => x.mid) ? [{ k, from, to }] : [])];
  });
  const pair = (): Link[] => {
    const edges = old.map((f, a): Link[] => {
      const by = new Map<number, Link>();
      const [u, v] = across(f);
      const grid = cells.get(cellOf(f));
      if (!grid) return [];
      for (const x of ways[a]![0]!)
        for (const y of ways[a]![1]!)
          for (const z of ways[a]![2]!) {
            const t = [x, y, z] as const;
            const cost = x.cost + y.cost + z.cost;
            for (const b of grid.near(f.free ? [0, 0] : [t[u].lo, t[v].lo])) {
              const g = now[b]!;
              if (cost >= (by.get(b)?.cost ?? Infinity) || !alike(f, g) || (!f.free && !AXES.every((k) => Math.abs(g.lo[k] - t[k].lo) <= NEAR_MM && Math.abs(g.hi[k] - t[k].hi) <= NEAR_MM)) || !traced(f, g)) continue;
              by.set(b, { a, b, keep: [x.keep, y.keep, z.keep], cost });
            }
          }
      return [...by.values()];
    });
    // 한 무리로 보는 줄: 두 끝의 것이 저마다의 끝을 지키고 사이를 그 비율대로 다시 나눈 것(수가 달라져도), 간격을 그대로 두고 더 내거나 덜 낸 것(긴 판에 더 낸 선반 구멍 — 한쪽 끝에서의 거리만 지키면 된다)
    for (const k of AXES) {
      if (fixed[k] || !lines[k]!.some((l) => l.length > 2)) continue;
      const mid = (f: Feat): number => (f.lo[k] + f.hi[k]) / 2;
      /** 줄 전체와, 그 안에서 같은 간격으로 늘어선 것들. step: 같은 간격이면 그 간격 */
      const rows = (l: number[], of: readonly Feat[]): Row[] => {
        const some: Row[] = evenly(l, of, k);
        return some[0]?.l.length === l.length ? some : [{ l }, ...some];
      };
      const ends = [new Map<number, Row[]>(), new Map<number, Row[]>()] as const;
      for (const l of rows1[k]!)
        for (const r of l.length > 2 ? rows(l, now) : [])
          ends.forEach((by, e) => {
            const i = r.l[e ? r.l.length - 1 : 0]!;
            const own = by.get(i);
            if (own) own.push(r);
            else by.set(i, [r]);
          });
      /** 짝 하나를 넣는다. 이미 다른 규칙으로 맞은 것은 싼 쪽을 남긴다 */
      const tie = (x: Link): void => {
        const l = edges[x.a]!;
        const i = l.findIndex((e) => e.b === x.b);
        if (i < 0) l.push(x);
        else if (l[i]!.cost > x.cost) l[i] = x;
      };
      for (const track of lines[k]!)
        for (const { l, step } of track.length > 2 ? rows(track, old) : [])
          for (const e of [0, 1] as const)
            for (const x of edges[l[e ? l.length - 1 : 0]!]!.filter((v) => v.keep[k] === (e ? 'high' : 'low')))
              for (const { l: m, step: gone } of ends[e].get(x.b) ?? []) {
                const away = x.cost - ways[x.a]![k]!.find((t) => t.keep === x.keep[k])!.cost;
                const n = Math.min(l.length, m.length);
                const at = (r: readonly number[], i: number): number => r[e ? r.length - 1 - i : i]!;
                const kept = (v: Keep): Link['keep'] => AXES.map((o) => (o === k ? v : x.keep[o])) as Link['keep'];
                const [a0, a1, b0, b1] = [mid(old[l[0]!]!), mid(old[l[l.length - 1]!]!), mid(now[m[0]!]!), mid(now[m[m.length - 1]!]!)];
                if (step !== undefined && gone !== undefined && Math.abs(step - gone) <= NEAR_MM) {
                  // 맞은편 끝에 남은 데가 한 간격 넘게 달라졌으면 덜 낸 것이다
                  if ((m.length - l.length) * (S1[k] - S0[k]) > 0 && Math.abs(e ? b0 - a0 : S1[k] - b1 - S0[k] + a1) <= step + NEAR_MM) for (let i = 0; i < n; i++) tie({ a: at(l, i), b: at(m, i), keep: kept(e ? 'high' : 'low'), cost: away + 0.05 * e, more: k });
                  continue;
                }
                // 한쪽 끝에 몰린 줄은 두 끝 사이를 나눈 것이 아니다
                if (e || Math.abs(S0[k] - a1 - S1[k] + b1) > NEAR_MM || near(a1, S0[k], b1, S1[k]) || near(S0[k] - a0, S0[k], S1[k] - b0, S1[k])) continue;
                if (m.length === l.length ? !l.every((i, j) => Math.abs(b0 + ((mid(old[i]!) - a0) * (b1 - b0)) / (a1 - a0) - mid(now[m[j]!]!)) <= EVEN_MM) : step === undefined || gone === undefined) continue;
                for (let i = 0; i < n; i++) {
                  const last = i === n - 1;
                  tie({ a: last ? l[l.length - 1]! : l[i]!, b: last ? m[m.length - 1]! : m[i]!, keep: kept(!i ? 'low' : last ? 'high' : 'both'), cost: away });
                }
              }
    }
    // 수와 간격이 그대로인 줄은 통째로 옮겨진 것이다: 한 간격만큼 옮겨졌을 때 이웃한 구멍끼리 짝지어 몇은 그대로이고 끝의 하나만 멀리 갔다고 하지 않게
    // 정가운데에 대칭인 둘도 그렇다
    for (const { k, from, to } of packs) {
      if (from.reduce((n, x) => n + x.l.length, 0) * to.length > 10 * CLOSE) continue;
      // 두 판에서 모두 정가운데인 둘은 제자리에 있는 것이라 가운데에 있지 않은 둘과 짝짓지 않는다: 세 벌을 모두 맞게 옮긴 것을, 가운데 벌이 끝으로 가고 끝의 벌이 가운데로 온 것으로 읽지 않게
      const home = new Set<Even>();
      for (const x of from) if (x.mid) for (const y of to) if (y.mid && x.l.every((a, i) => edges[a]!.some((e) => e.b === y.l[i]))) home.add(x).add(y);
      for (const x of from)
        for (const y of to) {
          const [l, m] = [x.l, y.l];
          if (((home.has(x) || home.has(y)) && !(x.mid && y.mid)) || !rigid(x, y) || !alike(old[l[0]!]!, now[m[0]!]!)) continue;
          const own = l.map((a, i): Link | null => {
            const b = m[i]!;
            const [f, g] = [old[a]!, now[b]!];
            const has = edges[a]!.find((x) => x.b === b);
            if (has) return has;
            if (Math.abs(g.hi[k] - g.lo[k] - f.hi[k] + f.lo[k]) > NEAR_MM) return null;
            const by = g.lo[k] - f.lo[k];
            const keep: Link['keep'] = ['none', 'none', 'none'];
            let cost = strayed(by, S0[k], S1[k]);
            for (const o of AXES) {
              if (o === k) continue;
              const t = ways[a]![o]!.filter((x) => Math.abs(x.lo - g.lo[o]) <= NEAR_MM && Math.abs(x.hi - g.hi[o]) <= NEAR_MM).sort((x, y) => x.cost - y.cost)[0];
              if (!t) return null;
              keep[o] = t.keep;
              cost += t.cost;
            }
            return { a, b, keep, cost };
          });
          if (own.some((x) => !x)) continue;
          const them = new Set(m);
          l.forEach((a, i) => (edges[a] = [...edges[a]!.filter((x) => !them.has(x.b)), own[i]!]));
        }
    }
    return assign(edges, now.length);
  };
  let links = pair();
  // 줄이 바뀐 변을 따라 옮겨지거나 길어지면서 다른 변으로는 아무 규칙도 없이 옮겨진 것: 그 줄이 옮겨진 만큼도 갈 수 있는 데로 넣고 다시 짝짓는다
  if (links.length < Math.min(old.length, now.length)) {
    const [p, q] = [new Set(links.map((x) => x.a)), new Set(links.map((x) => x.b))];
    let slid = false;
    /** 앞 판의 l이 r을 따라 늘어선 채 m으로 갔을 때, 다른 변으로 옮겨진 만큼 */
    const slide = (l: readonly number[], m: readonly number[], r: Axis): void => {
      const [f, g] = [old[l[0]!]!, now[m[0]!]!];
      for (const k of AXES) {
        const by = g.lo[k] - f.lo[k];
        if (k === r || fixed[k] || f.dir === k || f.pts || !alike(f, g) || Math.abs(g.hi[k] - f.hi[k] - by) > NEAR_MM || ways[l[0]!]![k]!.some((t) => Math.abs(t.lo - g.lo[k]) <= NEAR_MM && Math.abs(t.hi - g.hi[k]) <= NEAR_MM)) continue;
        for (const i of l) ways[i]![k]!.push({ lo: old[i]!.lo[k] + by, hi: old[i]!.hi[k] + by, keep: 'none', cost: strayed(by, S0[k], S1[k]) });
        slid = true;
      }
    };
    for (const r of AXES) {
      const [from, to] = [lines[r]!.map((l) => l.filter((i) => !p.has(i))), rows1[r]!.map((l) => l.filter((i) => !q.has(i)))].map((l) => l.filter((v) => v.length > 2)) as [number[][], number[][]];
      if (from.reduce((n, l) => n + l.length, 0) * to.length > 10 * CLOSE) continue;
      for (const l of from) for (const m of to) slide(l, m, r);
    }
    for (const { k, ...x } of packs) {
      const [from, to] = [x.from.filter(({ l }) => l.length < 3 && !l.some((i) => p.has(i))), x.to.filter(({ l }) => l.length < 3 && !l.some((i) => q.has(i)))];
      if (2 * from.length * to.length > 10 * CLOSE) continue;
      for (const l of from) for (const m of to) if (rigid(l, m)) slide(l.l, m.l, k);
    }
    if (slid) links = pair();
  }
  let lost = [...old.keys()];
  let more = [...now.keys()];
  const settle = (got: readonly Pick<Link, 'a' | 'b'>[]): void => {
    const [p, q] = [new Set(got.map((x) => x.a)), new Set(got.map((x) => x.b))];
    lost = lost.filter((i) => !p.has(i));
    more = more.filter((i) => !q.has(i));
  };
  settle(links);

  // 어느 규칙에도 맞지 않는 것: 다른 두 축의 자리가 맞으면 같은 줄에서 옮겨진 것으로
  for (const k of AXES) {
    if (fixed[k] || !lost.length || !more.length) continue;
    const o = AXES.filter((x) => x !== k) as [Axis, Axis];
    // 그 변으로 파고든 것의 깊이는 자리가 아니다. 각진 홈은 어느 면에서 파고들었는지가 자리에 따라 갈리므로 트인 끝이 달라진 것까지 본다
    const loose = (f: Feat): boolean => !f.free && !f.pts && (f.dir !== k || square(f));
    const open = lost.filter((i) => loose(old[i]!));
    const came = more.filter((i) => loose(now[i]!));
    const at = classes([...open.flatMap((i) => [old[i]!.hi[k] - old[i]!.lo[k], ...old[i]!.nums, ...o.flatMap((x) => ways[i]![x]!.flatMap((t) => [t.lo, t.hi]))]), ...came.flatMap((i) => [now[i]!.hi[k] - now[i]!.lo[k], ...now[i]!.nums, ...o.flatMap((x) => [now[i]!.lo[x], now[i]!.hi[x]])])], NEAR_MM);
    /** 끝에 닿는 꼴 */
    const form = (f: Feat, S: number): string => `${f.lo[k] <= NEAR_MM ? 1 : 0}${S - f.hi[k] <= NEAR_MM ? 1 : 0}`;
    const head = (f: Feat): string => (square(f) ? f.kind : [f.kind, f.dir, f.way?.join('') ?? '', ...f.nums.map(at)].join());
    // 차례로: 꼴이 같은 것(막힌 것은 크기가 같아야 하고, 트인 것은 멈춘 데가 옮겨 다닌다), 끝까지 이어지던 것이 멈춘 것, 끝까지 이어진 것이 된 것, 크기는 그대로인데 한쪽 끝에 닿거나 떨어진 각진 홈(맞은편 끝으로 옮겨 닿은 것은 다른 면의 홈이다)
    for (const way of [0, 1, 2, 3] as const) {
      const cut = way === 1 || way === 2;
      const shape = (f: Feat, S: number, was: boolean): string | null => {
        const s = form(f, S);
        const size = `=${at(f.hi[k] - f.lo[k])}`;
        if (way === 0) return f.dir === k ? null : s === '00' ? size : s;
        return cut ? ((s === '11') === (was === (way === 1)) ? '' : null) : square(f) && s !== '11' ? `${(s === '00') === was}${size}` : null;
      };
      const by = new Map<string, number[]>();
      const [p, q] = [new Set(lost), new Set(more)];
      for (const i of came) {
        const f = now[i]!;
        const own = q.has(i) ? shape(f, S1[k], false) : null;
        if (own === null) continue;
        const key = [head(f), own, ...o.map((x) => `${at(f.lo[x])} ${at(f.hi[x])}`)].join('/');
        const l = by.get(key);
        if (l) l.push(i);
        else by.set(key, [i]);
      }
      const packs = new Map<string, { l: number[]; keep: Link['keep']; cost: number }>();
      for (const i of open) {
        const f = old[i]!;
        const own = p.has(i) ? shape(f, S0[k], true) : null;
        if (own === null) continue;
        find: for (const x of [...ways[i]![o[0]]!].sort((s, t) => s.cost - t.cost))
          for (const y of [...ways[i]![o[1]]!].sort((s, t) => s.cost - t.cost)) {
            const key = [head(f), own, `${at(x.lo)} ${at(x.hi)}`, `${at(y.lo)} ${at(y.hi)}`].join('/');
            if (!by.has(key)) continue;
            const keep: Link['keep'] = ['none', 'none', 'none'];
            [keep[o[0]], keep[o[1]], keep[k]] = [x.keep, y.keep, cut ? 'stop' : 'none'];
            const pack = packs.get(`${key}/${keep.join()}`);
            if (pack) pack.l.push(i);
            else packs.set(`${key}/${keep.join()}`, { l: [i], keep, cost: x.cost + y.cost });
            break find;
          }
      }
      const got: Link[] = [];
      const used = new Set<number>();
      for (const [key, { l, keep, cost }] of packs) {
        const to = by.get(key.slice(0, key.lastIndexOf('/')))!.filter((i) => !used.has(i)).sort((a, b) => now[a]!.lo[k] - now[b]!.lo[k]);
        l.sort((a, b) => old[a]!.lo[k] - old[b]!.lo[k]);
        // 수가 다르면 적은 쪽의 것마다 가장 가까운 것을(차례는 지킨다)
        const [few, many] = l.length <= to.length ? [l, to] : [to, l];
        const spot = (i: number, first: boolean): number => (first === (few === l) ? old[i]!.lo[k] * (S1[k] / S0[k]) : now[i]!.lo[k]);
        const slack = few.length * (many.length - few.length) > CLOSE ? 0 : many.length - few.length;
        let from = 0;
        few.forEach((i, n) => {
          let best = from;
          for (let j = from; j <= slack + n; j++) if (Math.abs(spot(many[j]!, false) - spot(i, true)) < Math.abs(spot(many[best]!, false) - spot(i, true))) best = j;
          from = best + 1;
          const b = few === l ? many[best]! : i;
          used.add(b);
          const a = few === l ? i : many[best]!;
          got.push({ a, b, keep, cost: cost + (cut ? 5 : strayed(now[b]!.lo[k] - old[a]!.lo[k], S0[k], S1[k])) });
        });
      }
      settle(got);
      for (const x of got) links.push(x);
    }
  }

  // 같은 데에서 크기만 바뀐 것: 축마다 한 벽이나 가운데가 어느 끝에서든 그대로다
  const grown: [number, number][] = [];
  if (lost.length * more.length <= CLOSE) {
    const gone = new Set<number>();
    for (const a of lost) {
      const f = old[a]!;
      const b = more.find((i) => {
        const g = now[i]!;
        const kind = (x: Feat): string => x.kind.split('|')[0]!;
        if (gone.has(i) || f.free || g.free || kind(f) !== kind(g) || f.dir !== g.dir || !(f.both || g.both || f.side === g.side)) return false;
        return AXES.every((k) => {
          const d = S1[k] - S0[k];
          if (k === f.dir) return true;
          return ([(x) => (x.lo[k] + x.hi[k]) / 2, ...(f.round ? [] : [(x: Feat) => x.lo[k], (x: Feat) => x.hi[k]])] as ((x: Feat) => number)[]).some((at) => [0, d].some((by) => Math.abs(at(g) - at(f) - by) <= NEAR_MM));
        });
      });
      if (b === undefined) continue;
      gone.add(b);
      grown.push([a, b]);
    }
    settle(grown.map(([a, b]) => ({ a, b })));
  }
  return { turn, old, links, lost, more, grown };
}

/** 가공 하나를 상자에서 본 말로(면 · 자리 · 크기). 돌려 놓은 앞 판의 것도 */
export function worded(f: Feat, S: V3): PlateBarWork {
  const { w, lo, hi, way } = f;
  const dir = f.face[0];
  const both = f.both || (f.face[0] !== f.dir && !!w.through);
  const r = (v: number): number => Number(v.toFixed(3));
  if (dir < 0) return w;
  const [low, high] = [lo[dir as Axis], S[dir as Axis] - hi[dir as Axis]];
  // 뚫린 것은 덜 들어간 쪽에서, 같으면 앞쪽 면 · 위쪽 면 · 왼쪽 끝에서(bars.ts settled)
  const side = !both ? f.face[1] : Math.abs(low - high) <= NEAR_MM ? (dir === 1 ? 1 : 0) : low < high ? 0 : 1;
  const face = (dir === 0 ? side : dir === 1 ? 3 - side : 4 + side) as PlateBarWork['face'];
  const short = way && w.short ? { short: (way[0] === 1 ? 3 - way[1] : 4 + way[1]) as 2 | 3 | 4 | 5 } : {};
  if (f.free) return { ...w, face, ...short };
  const [u, v] = AXES.filter((k) => k !== dir) as [Axis, Axis];
  const [long, wide] = [hi[u] - lo[u], hi[v] - lo[v]];
  const box = w.kind === 'slot' || w.kind === 'tenon';
  const { sunk: _, open: _o, full: _f, tipped: _t, ...rest } = w;
  const deep = side ? high : low;
  const open = ((lo[u] <= NEAR_MM ? 1 : 0) + (S[u] - hi[u] <= NEAR_MM ? 2 : 0)) as 0 | 1 | 2 | 3;
  return {
    ...rest, face, ...short,
    at: (box ? [lo[u], lo[v]] : [(lo[u] + hi[u]) / 2, (lo[v] + hi[v]) / 2]).map(r) as [number, number],
    ...(w.kind === 'slot' || w.kind === 'odd' ? { len: r(long), wide: r(wide) } : w.kind === 'tenon' ? { wide: r(long), thick: r(wide) } : {}),
    ...(w.kind === 'slot' && open && (face > 1 || open === 3) ? { open } : {}),
    ...(w.kind === 'slot' && lo[v] <= NEAR_MM && S[v] - hi[v] <= NEAR_MM ? { full: true as const } : {}),
    ...(way && w.tipped ? { tipped: (way[1] + 1) as 1 | 2 } : {}),
    ...(deep > NEAR_MM ? { sunk: r(deep) } : {}),
  };
}
/** 판의 목록과 같은 말로: 갈래와 크기, 자리까지 */
export function plainly(f: Feat, S: V3): PlateWork {
  const w = worded(f, S);
  const r = (v: number): number => Number(v.toFixed(3));
  const { face, kind, d = 0, len = 0, wide = 0, depth = 0, through, round, corner, tip, sink, shape, hole, from, angle, joined, open, tipped } = w;
  const at = [0, 1].map((k) => r((f.lo[k]! + f.hi[k]!) / 2)) as [number, number];
  const [x, y] = [0, 1].map((k) => r(f.hi[k]! - f.lo[k]!)) as [number, number];
  const some = <X extends object>(o: X): X => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as X;
  if (f.pts) return { kind: 'notch', len: x, wide: y, odd: true, at };
  if (kind === 'slot' && face < 4 && w.full) return { kind: 'notch', len: x, wide: y, at };
  if (face < 4 || face > 5) {
    const own = some({ side: (face > 5 ? 4 : face) as 0 | 1 | 2 | 3 | 4, edge: r(S[face < 2 ? 1 : 0]), at: w.at[0], z: w.at[1], depth, through, joined, on: [0, 0] as [number, number] });
    if (kind === 'hole') return some({ kind: 'bore' as const, d, depth, through, tip, sink, ...(face > 5 ? {} : { bore: some({ ...own, d, tip, sink }) }) });
    const o = f.face[0] === 0 ? 1 : 0;
    const ends = ((f.lo[o] <= NEAR_MM ? 1 : 0) + (S[o] - f.hi[o] <= NEAR_MM ? 2 : 0)) as 0 | 1 | 2 | 3;
    return some({ kind: 'slot' as const, len, wide, depth, through, round, corner, shape, slot: some({ ...own, len, wide, open: ends || open, round, tip: ends ? undefined : tipped, corner, shape }) });
  }
  const back = face === 5 ? { back: true as const } : {};
  if (kind === 'sink') return some({ kind: 'sink' as const, d, hole, depth, from, angle, ...back, at });
  if (kind === 'groove') return some({ kind: 'groove' as const, len, wide, depth, shape, ...back, at });
  const deep = through && !sink ? { kind: 'hole' as const } : { kind: 'pocket' as const, depth, ...(tip ? { tip } : {}), ...back };
  if (kind === 'hole') return { ...deep, d, at };
  if (round) return { ...deep, d: Math.min(x, y), len: Math.max(x, y), at };
  return { ...deep, len: x, wide: y, ...(kind === 'odd' || corner ? { odd: true as const } : {}), at };
}

/** 지금 판의 상자 안의 점(mm) → 장면 좌표. on이 b와 다른 데에 놓인 똑같은 부품이면 구멍·홈이 모두 겹치는 자세로 옮긴다 */
function placed(on: Plate, b: Plate, now: Read, mm: number, same: number, swap: readonly [Axis, Axis]): (p: V3) => V3 {
  const own = on === b ? now : read(on, mm, !!b.bar);
  const turn = on === b ? null : turnsOf(swap, false).find((t) => {
    const S: V3 = [0, 0, 0];
    for (const k of AXES) S[t.to[k]] = own.size[k];
    if (!AXES.every((k) => Math.abs(S[k] - now.size[k]) <= same * mm)) return false;
    const { lost, more } = fit(own.list, now.list, S, now.size, [true, true, true], t);
    return !lost.length && !more.length;
  });
  const [x0, y0] = reachOf([on.rings.find((r) => r.layer === 'OUTLINE')!]);
  return (p) => {
    const [x, y, z] = turn ? (AXES.map((k) => (turn.way[k]! > 0 ? p[turn.to[k]] : own.size[k] - p[turn.to[k]])) as V3) : p;
    return world(on, x0 + x / mm, y0 + y / mm, on.size[2] - z / mm);
  };
}

export interface Ended {
  ends: VersusEnds;
  /** 앞 판에만, 지금 판에만 있는 것(지금 판에서 본 쪽으로. 앞 판의 것은 앞 판의 끝에서 잰다) */
  lost: PlateBarWork[] | PlateWork[];
  more: PlateBarWork[] | PlateWork[];
  resized: [PlateWork, PlateWork][];
  /** 거울에 비춰야 맞는다 */
  mirror: boolean;
  /** 584차: 앞 판을 놓고 본 쪽과, 구멍·홈과 따낸 데로는 그것과 가릴 수 없는 쪽(VersusItem.ways) */
  ways: number[];
}
/** 앞 판의 왼쪽·오른쪽(1), 위쪽·아래쪽(2), 가로·세로(4)를 바꿔 보는 쪽 */
const wayOf = ({ to, way }: Turn): number => (to[0] === 1 ? 4 : 0) + (way[to[0] === 1 ? 1 : 0] < 0 ? 1 : 0) + (way[to[0] === 1 ? 0 : 1] < 0 ? 2 : 0);
/**
 * 크기나 윤곽이 다른 두 부품의 구멍·홈. as는 지금 장면의 단위로 옮긴 앞 판의 것(정사각 단면의 각재는 두 읽기)이다. same: 같은 크기로 볼 차이(장면 단위), flips: 앞뒤를 뒤집어 볼지(앞뒤 재질이 다르면 정해진다),
 * on: 치수선을 그을 부품(b와 똑같은 것. 없으면 b).
 * 끝에서 잰 자리로 말할 수 없으면(둥근 판, 네모가 아닌 윤곽이 다르게 놓인 것) null. every: 옆면 재질이 있어 놓을 수 있는 쪽을 모두 볼 것
 */
export function ended(as: readonly Plate[], b: Plate, mm: number, same: number, flips: readonly boolean[], on = b, every = false): Ended | null {
  const a = as[0]!;
  const bars = !!a.bar && !!b.bar;
  const now = read(b, mm, bars);
  const olds = as.map((p) => read(p, mm, bars)).filter((r) => !r.loose);
  if (!olds.length || now.loose) return null;
  const S1 = now.size;
  const axes = ({ pose: { u, v, n } }: Plate): [V3, V3, V3] => [u, v, n.map((x) => -x) as V3];
  const onto = axes(b);
  type Rank = [bad: number, moved: number, apart: number, turned: number, changed: number, crossed: number, cost: number, away: number];
  let best: { fit: Fit; rank: Rank; S0: V3; fixed: boolean[]; mirror: boolean; was: Read } | null = null;
  const tried: { rank: Rank; mirror: boolean; k: number }[] = [];
  // 판은 길이와 폭이, 각재는 폭과 두께가 바뀌면서 서로 뒤바뀔 수 있다
  const swap = a.bar || b.bar ? ([1, 2] as const) : ([0, 1] as const);
  for (const [mirror, was] of [false, true].flatMap((over) => olds.map((r) => [over, r] as const))) {
    if (best && !best.rank[0]) break;
    const from = axes(as[olds.indexOf(was)]!);
    const main = best && !best.mirror ? best : null;
    for (const turn of turnsOf(swap, mirror)) {
      if (!flips.includes(turn.way[2] < 0) && !a.bar && !b.bar) continue;
      const S0: V3 = [0, 0, 0];
      for (const k of AXES) S0[turn.to[k]] = was.size[k];
      const fixed = AXES.map((k) => Math.abs(S0[k] - S1[k]) <= same * mm);
      const got = fit(was.list, now.list, S0, S1, fixed, turn);
      const facing = AXES.reduce<number>((s, k) => s + turn.way[k]! * dot(from[k], onto[turn.to[k]]), 0);
      const cost = got.links.reduce((s, x) => s + x.cost, 0);
      // 크기만 바뀐 것은 없앤 것과 더한 것 둘로 센다
      const rank: Rank = [got.lost.length + got.more.length + 2 * got.grown.length, got.links.reduce((s, x) => s + Math.floor(x.cost + 1e-9), 0), got.lost.length + got.more.length, facing > 2.999 ? 0 : 1, fixed.filter((x) => !x).length, turn.to[swap[0]] === swap[0] ? 0 : 1, Math.round(cost * 100), -facing];
      if (every) tried.push({ rank, mirror, k: wayOf(turn) });
      const first = best ? rank.findIndex((v, i) => Math.abs(v - best!.rank[i]!) > 1e-6) : 0;
      if (mirror ? !rank[0] && (best === main || (first >= 0 && rank[first]! < best!.rank[first]!)) : !best || (first >= 0 && rank[first]! < best.rank[first]!)) best = { fit: got, rank, S0, fixed, mirror, was };
      if (!every && !mirror && !best!.rank[0] && !best!.rank[1] && !best!.rank[3]) break;
    }
  }
  const { fit: { old, links, lost, more, grown }, S0, fixed, mirror, was, rank } = best!;
  // 놓인 방향과 긴 쪽만 다르고 구멍·홈은 똑같이 맞는 쪽들. 고른 쪽이 맨 앞이다
  const ways = tried.filter((x) => x.mirror === mirror && [0, 1, 2, 4, 6].every((i) => x.rank[i] === rank[i])).sort((x, y) => Number(y.rank === rank) - Number(x.rank === rank)).map((x) => x.k);
  // 네모가 아닌 윤곽은 무엇을 가로로 놓았는지가 두 판에서 다를 수 있다: 절반도 맞지 않으면 말하지 않는다
  if ((was.bent || now.bent) && 2 * links.length < Math.min(was.list.length, now.list.length)) return null;
  /** 새 크기의 끝까지 이어진 비스듬하거나 휜 윤곽은 꼴이 달라질 수밖에 없다 */
  const wide = (f: Feat, S: V3): boolean => !!f.pts && AXES.some((k) => k !== f.dir && !fixed[k] && f.lo[k] <= NEAR_MM && S[k] - f.hi[k] <= NEAR_MM);
  const say = (l: readonly Feat[], S: V3): Ended['more'] => (b.bar ? l.filter((f) => !f.pts).map((f) => worded(f, S)) : l.filter((f) => !wide(f, S) && f.w.kind !== 'miter').map((f) => plainly(f, S)));
  const news = now.list;
  const { kept, moved, still } = shifted(links, old, news, S0, S1, fixed, !!b.bar, (f) => (b.bar ? worded(f, S1) : plainly(f, S1)), placed(on, b, now, mm, same, swap));
  const pairs = grown.filter(([i, j]) => !old[i]!.pts === !news[j]!.pts);
  const bent = [...lost.map((i) => wide(old[i]!, S0)), ...more.map((i) => wide(news[i]!, S1))].some(Boolean) || (b.bar && [...lost.map((i) => old[i]!), ...more.map((i) => news[i]!)].some((f) => f.pts));
  return {
    ends: { was: S0.map((v) => Number(v.toFixed(3))) as V3, ...(kept.length ? { kept } : {}), ...(moved.length ? { moved } : {}), ...(still ? { still } : {}), ...(bent ? { bent: true } : {}) },
    lost: say([...lost, ...(b.bar ? pairs.map(([i]) => i) : [])].map((i) => old[i]!), S0),
    more: say([...more, ...(b.bar ? pairs.map(([, j]) => j) : [])].map((i) => news[i]!), S1),
    resized: b.bar ? [] : pairs.map(([i, j]) => [plainly(old[i]!, S0), plainly(news[j]!, S1)]),
    mirror,
    ways: [...new Set(ways)],
  };
}

/** 바뀐 변마다 지킨 것의 수와, 가까운 끝에서의 거리가 달라진 것 */
function shifted(links: readonly Link[], old: readonly Feat[], now: readonly Feat[], S0: V3, S1: V3, fixed: readonly boolean[], bar: boolean, name: (f: Feat) => PlateWork | PlateBarWork, place: (p: V3) => V3): { kept: NonNullable<VersusEnds['kept']>; moved: VersusShift[]; still: number } {
  const kept: NonNullable<VersusEnds['kept']> = [];
  const shifts = new Map<string, VersusShift>();
  const at0 = (v: number): number => Math.round(5 * v);
  const told = new Set<Link>();
  for (const axis of AXES) {
    if (fixed[axis]) continue;
    const [A, B] = [S0[axis], S1[axis]];
    const sums = { low: 0, high: 0, mid: 0, part: 0, both: 0 };
    const by = new Map<number, Link>(links.map((x) => [x.a, x]));
    const seat = (x: Link): [number, number, number, number] => {
      const [f, g] = [old[x.a]!, now[x.b]!];
      // 한쪽 끝이 트인 것은 멈춘 데까지로 재지만, 두 판에서 트인 끝이 다르면 벽끼리 견준다
      const open = (h: Feat, S: number): string => `${h.lo[axis] <= NEAR_MM}${S - h.hi[axis] <= NEAR_MM}`;
      const [p, q] = f.round || open(f, A) === open(g, B) ? [spots(f, axis, A), spots(g, axis, B)] : [[f.lo[axis], f.hi[axis]], [g.lo[axis], g.hi[axis]]];
      return [p[0]!, A - p[1]!, q[0]!, B - q[1]!];
    };
    /** 막혀 있던 것이, 깊이가 그대로거나 바뀐 변만큼 바뀌면서 뚫렸다 */
    const full = (f: Feat, S: number): boolean => f.lo[axis] <= NEAR_MM && S - f.hi[axis] <= NEAR_MM;
    const pierced = ({ a, b }: Pick<Link, 'a' | 'b'>): boolean => !full(old[a]!, A) && full(now[b]!, B);
    // 그 변의 끝면에 난 것의 깊이와, 두께(각재는 폭도)를 모두 지나는 것은 말할 것이 없다
    const across = (f: Feat): boolean => f.dir === axis || ((axis === 2 || bar) && full(f, A));
    const list = links.filter(({ a, b, keep: { [axis]: keep } }) => !old[a]!.free && (keep !== 'still' || pierced({ a, b })) && !(keep === 'both' && across(old[a]!)));
    for (const x of list) told.add(x);
    const spoken = new Set<Link>();
    const say = (l: readonly Link[], how: VersusShift['how'], end: 0 | 1, d0: number, d1: number): void => {
      for (const x of l) spoken.add(x);
      const f = now[l[0]!.b]!;
      const last = now[l[l.length - 1]!.b]!;
      const on = end ? last : f;
      const at = AXES.map((k) => (k === f.dir && !f.both ? (f.side ? S1[k] : 0) : k === 2 && f.dir === 2 ? 0 : (on.lo[k] + on.hi[k]) / 2)) as V3;
      const [p, q]: [V3, V3] = [[...at], [...at]];
      [p[axis], q[axis]] = how === 'gap' ? [f, last].map((x) => (x.lo[axis] + x.hi[axis]) / 2) as [number, number] : how === 'off' ? [B / 2, (f.lo[axis] + last.hi[axis]) / 2] : [end ? B : 0, end ? B - d1 : d1];
      const r = (v: number): number => Number(v.toFixed(3));
      // 같은 규격이 같은 만큼 달라진 것은 한 줄로(바뀐 변과 나란하지 않은 선반 구멍 줄)
      const spec = name(f);
      // 끝까지 이어진 것이 되었거나 아니게 되었으면 앞뒤를 바꿔 넣어도 같은 말로
      if (how !== 'off' && how !== 'gap' && how !== 'deep' && !f.round && Math.min(d0, d1) <= NEAR_MM) how = 'stop';
      const key = [axis, end, how, at0(d0), at0(d1), l.length > 2 ? `${l.length} ${at0((last.lo[axis] - f.lo[axis]) / (l.length - 1))}` : '', JSON.stringify(spec, (k, v: unknown) => (k === 'at' || k === 'bore' || k === 'slot' ? undefined : typeof v === 'number' ? at0(v) : v))].join('|');
      const x = shifts.get(key) ?? { axis, end, how, was: r(d0), now: r(d1), n: 0, ...(l.length > 2 ? { row: l.length, gap: r((last.lo[axis] - f.lo[axis]) / (l.length - 1)) } : {}), spec, seg: [] };
      x.n += l.length;
      for (const o of [p, q]) for (const v of place(o)) x.seg.push(v);
      shifts.set(key, x);
    };
    const rest = new Set(list.map((x) => x.a));
    // 어느 판에서든 정가운데에 대칭인 둘이 간격 그대로 옮겨졌으면(제자리에 남은 것까지) 한 물건으로: 말은 가운데에서의 거리로
    const news = new Map(tracks(now, axis, B).flatMap((l) => twos(l, now, axis, B)).map((x) => [x.l.join(), x]));
    const pairs = tracks(old, axis, A).flatMap((v) => twos(v, old, axis, A));
    for (const { l, step, mid } of pairs) {
      const group = l.flatMap((i) => (rest.has(i) ? by.get(i)! : []));
      const to = news.get(group.map((x) => x.b).join());
      if (!to || !(mid || to.mid) || Math.abs(step - to.step) > 2 * NEAR_MM) continue;
      const [head, tail] = group.map(seat) as [ReturnType<typeof seat>, ReturnType<typeof seat>];
      const [L0, R0, L1, R1] = [head[0], tail[1], head[2], tail[3]];
      // 저마다 늘어난 홈은 저마다의 것으로
      if (Math.abs(B - L1 - R1 - A + L0 + R0) > 2 * NEAR_MM) continue;
      for (const i of l) rest.delete(i);
      const [c0, c1] = [Math.abs(L0 - R0) / 2, Math.abs(L1 - R1) / 2];
      if (Math.max(c0, c1) <= 2 * NEAR_MM) {
        sums.mid += 2;
        continue;
      }
      if (Math.abs(L1 - L0) <= NEAR_MM) sums.low += 2;
      else if (Math.abs(R1 - R0) <= NEAR_MM) sums.high += 2;
      say(group, 'off', Math.min(L0 / A, L1 / B) <= Math.min(R0 / A, R1 / B) + NEAR_MM / A ? 0 : 1, c0, c1);
    }
    // 한 줄에서 같은 규칙으로 같은 만큼 옮긴 것끼리, 같은 간격이면 한 무리로
    const line = tracks(old, axis, A).flatMap((l) => {
      const parts = new Map<string, number[]>();
      const go = classes(l.map((i) => (by.has(i) ? now[by.get(i)!.b]!.lo[axis] - old[i]!.lo[axis] : 0)), NEAR_MM);
      for (const i of l) {
        const x = by.get(i);
        if (!x || !rest.delete(i)) continue;
        const key = `${x.keep.join()}${x.more === axis ? '+' : ''}${x.keep[axis] === 'none' ? go(now[x.b]!.lo[axis] - old[i]!.lo[axis]) : ''}`;
        const some = parts.get(key);
        if (some) some.push(i);
        else parts.set(key, [i]);
      }
      return [...parts.values()].flatMap((p) => runs(p, (i, j) => [old[j]!.lo[axis] - old[i]!.lo[axis], now[by.get(j)!.b]!.lo[axis] - now[by.get(i)!.b]!.lo[axis]]));
    });
    for (const l of [...line, ...[...rest].map((i) => [i])]) {
      const group = l.map((i) => by.get(i)!);
      const keep = group[0]!.keep[axis];
      const f = old[l[0]!]!;
      const [head, tail] = [seat(group[0]!), seat(group[group.length - 1]!)];
      const [L0, R0, L1, R1] = [head[0], tail[1], head[2], tail[3]];
      const [low, high] = [near(L0, A, L1, B), near(R0, A, R1, B)];
      // 두 판 어느 쪽에서든 가장 가까웠던 끝(앞뒤 판을 바꿔도 같은 끝이다)
      const closer = (Math.min(L0 / A, L1 / B) <= Math.min(R0 / A, R1 / B) + NEAR_MM / A ? 0 : 1) as 0 | 1;
      const end = (how: VersusShift['how'], e: 0 | 1 = closer): void => say(group, how, e, e ? R0 : L0, e ? R1 : L1);
      const g = now[group[0]!.b]!;
      if (keep !== 'both' && pierced(group[0]!)) {
        // 끝까지 이어진 것이 되었다
        if (f.lo[axis] > NEAR_MM) say(group, 'stop', 0, f.lo[axis], 0);
        if (A - f.hi[axis] > NEAR_MM) say(group, 'stop', 1, A - f.hi[axis], 0);
      } else if (keep === 'stop') {
        // 거꾸로 멈췄다
        if (f.lo[axis] <= NEAR_MM && g.lo[axis] > NEAR_MM) say(group, 'stop', 0, 0, g.lo[axis]);
        if (A - f.hi[axis] <= NEAR_MM && B - g.hi[axis] > NEAR_MM) say(group, 'stop', 1, 0, B - g.hi[axis]);
      } else if (keep === 'deep') say(group, 'deep', f.side, f.hi[axis] - f.lo[axis], g.hi[axis] - g.lo[axis]);
      else if (keep === 'none') end('none');
      else if (keep === 'low' && high && group[0]!.more !== axis) end('far', 1);
      else if (keep === 'high' && low && group[0]!.more !== axis) end('far', 0);
      else if ((keep === 'mid' && (low || high) && !centred(L0, R0, A, L1, R1, B)) || (keep === 'part' && (low || high))) end(keep);
      else if (keep !== 'still') {
        sums[keep] += l.length;
        // 정가운데에 있던 것이 벗어나거나(말은 가운데에서의 거리로) 그 거꾸로
        const [c0, c1] = [Math.abs(L0 - R0) / 2, Math.abs(L1 - R1) / 2];
        if (keep !== 'both' && group[0]!.more !== axis && c0 <= NEAR_MM !== c1 <= NEAR_MM && Math.max(c0, c1) > 2 * NEAR_MM) say(group, 'off', closer, c0, c1);
      }
    }
    // 정가운데에 대칭이던 둘이 저마다는 맞는 자리에 있어도 간격이 달라지고 정가운데도 아니면 하나만 옮긴 것이다. 간격을 바꿔 다시 정가운데에 놓은 것은 일부러 한 것이다
    for (const { l, step, mid } of pairs) {
      const group = l.flatMap((i) => by.get(i) ?? []);
      const to = news.get(group.map((x) => x.b).join());
      if (!to || mid === to.mid || Math.abs(step - to.step) <= 2 * NEAR_MM || group.some((x) => spoken.has(x))) continue;
      const [head, tail] = group.map(seat) as [ReturnType<typeof seat>, ReturnType<typeof seat>];
      // 제 끝이 더 가까워졌을 뿐 여전히 대칭인 것
      if (Math.abs(head[0] - tail[1]) <= 4 * NEAR_MM && Math.abs(head[2] - tail[3]) <= 4 * NEAR_MM) continue;
      say(group, 'gap', 0, step, to.step);
    }
    const some = Object.fromEntries(Object.entries(sums).filter(([, v]) => v));
    if (Object.keys(some).length) kept.push({ axis, ...some });
  }
  const rank: VersusShift['how'][] = ['stop', 'far', 'none', 'deep', 'part', 'mid', 'off', 'gap'];
  const moved = [...shifts.values()].sort((x, y) => rank.indexOf(x.how) - rank.indexOf(y.how) || x.axis - y.axis || x.end - y.end || x.was - y.was);
  return { kept, moved, still: links.filter((x) => !told.has(x)).length };
}
