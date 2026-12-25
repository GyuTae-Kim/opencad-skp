/**
 * 577차: 옆면 구멍과 홈이 재단한 판(엣지 테이프를 붙이기 전)에서는 어디에 얼마나 깊은가(순수 셈). 화면(app/edgeview.ts)이 재단 윤곽(trims.ts)을 셈한 부품에서 부른다.
 *
 * - 자리는 구멍이 난 변의 끝에서 잰다. 그 끝은 옆 변의 테이프만큼 들어오고(오목한 모퉁이에서는 나가고), 깊이는 그 변의 테이프만큼 얕아진다. 앞면에서의 거리와 구멍의 지름은 그대로다.
 * - 맞은편 옆면이나 네모난 구멍의 벽까지 뚫린 것은 그쪽 테이프만큼 더 얕아진다(비스듬하거나 휜 변이면 축을 따라 잰 만큼).
 * - 마감에서는 막힌 끝이 맞은편 테이프 안에 들면(폭 60에 깊이 55, 맞은편 원목 8) 재단한 판에서는 뚫린다. 뾰족한 끝이나 둥근 바닥만 걸치면 깊이를 한마디로 말할 수 없어 적지 않는다('edge').
 * - 입구가 벌어지거나 좁아지는 것(접시 자리, V홈·주먹장 홈, 바닥이 둥근 홈)은 테이프의 두께만큼 들어간 데의 폭이다. T홈의 목은 그만큼 짧아진다.
 * - 네모난 홈의 막힌 끝이 옆 변의 테이프 안에 들면 재단한 판에서는 그 끝이 트인다. 통째로 테이프 안에 든 것은 없는 것('gone')이고, 둥근 끝이 걸치면 모양을 한마디로 말할 수 없어 적지 않는다('edge').
 * - DXF에 두는 위에서 본 네모도 같은 값으로 재단 윤곽에서 자른다. 전에는 마감 윤곽에서 시작해 테이프의 두께만큼 재단 윤곽 밖으로 나갔다.
 * - 셈의 양: 토막과 구멍의 수에 비례한다(축이 지나는 칸의 토막만 본다).
 */
import type { PlateBore, PlateCarve, PlateLoop, PlateMill, PlateRow, PlateSlot } from '../app/protocol';
import { type P2, type Seg, slotLayer } from './dxf';
import { mouthRow, readMouth, runRows } from './mouths';
import { gap, type Part } from './outline';
import { cellsOn, chain, type Trimmed } from './trims';

/** 재단한 판에서의 값. gone: 테이프에만 있어 재단한 판에는 없다, edge: 둥근 끝이나 가운데가 재단한 끝에 걸렸다 */
export type SideCut<X> = X | 'gone' | 'edge';
export interface SideCuts {
  /** 줄의 bores·slots·carves와 같은 차례 */
  bores?: SideCut<PlateBore>[];
  slots?: SideCut<PlateSlot>[];
  carves?: PlateCarve[];
}
/** 586차: 테이프를 붙인 변까지 트인 넓은 면의 홈은 재단한 고리에서 다시 잰다. 그런 것이 없으면 undefined(마감과 같다) */
export function sawnMills(mills: readonly PlateMill[], loops: readonly PlateLoop[], now: readonly PlateLoop[], unit: 'mm' | 'in'): PlateMill[] | undefined {
  const [per, tol] = unit === 'in' ? [25.4, 4e-4] : [1, 0.01];
  let cut = false;
  const chained = (k: number): Part[] | null => { const segs = now[k]?.segs; return segs ? (chain(segs, 1) ?? chain(segs, -1)) : null; };
  const out = mills.map((x) => {
    const parts = now[x.on]?.segs !== loops[x.on]?.segs ? chained(x.on) : null;
    if (!parts) return x;
    cut = true;
    const { d: _d, len: _l, wide: _w, round: _r, corner: _c, odd, runs, ...rest } = x;
    const rings = runs ? [parts, ...(x.isles ?? []).map(chained)] : [];
    const again = runs && rings.every((l) => l !== null) ? runRows(rings, per, tol) : null;
    return { ...rest, ...mouthRow(readMouth(parts, per, tol), per), ...(odd ? { odd } : {}), ...(again ? { runs: again } : {}) };
  });
  return cut ? out : undefined;
}

const FULL = 2 * Math.PI;
const cross = (a: P2, b: P2): number => a[0] * b[1] - a[1] * b[0];
const dot = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];
const less = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const go = (p: P2, d: P2, k: number): P2 => [p[0] + d[0] * k, p[1] + d[1] * k];
const n3 = (v: number): number => Number(v.toFixed(3)) || 0;

/** 줄(o에서 n 쪽)이 토막과 만나는 거리들. whole이면 토막을 끝없이 이은 줄이나 원과 */
function hits(s: Seg, o: P2, n: P2, slack: number, whole = false): number[] {
  if (s.kind === 'line') {
    const [d, f] = [less(s.b, s.a), less(s.a, o)];
    const k = cross(n, d);
    const l = gap(s.a, s.b);
    if (Math.abs(k) <= 1e-9 * l) return [];
    const u = cross(f, n) / k;
    return whole || (u * l >= -slack && u * l <= l + slack) ? [cross(f, d) / k] : [];
  }
  const f = less(o, s.c);
  const [b, c] = [dot(f, n), dot(f, f) - s.r ** 2];
  if (b * b < c) return [];
  const root = Math.sqrt(b * b - c);
  return [-b - root, -b + root].filter((h) => {
    if (whole || s.kind === 'circle') return true;
    const p = go(f, n, h);
    const t = (((Math.atan2(p[1], p[0]) - s.from + slack / s.r) % FULL) + FULL) % FULL;
    return t <= ((((s.to - s.from) % FULL) + FULL) % FULL) + (2 * slack) / s.r;
  });
}
/** 토막 → 곧은 줄들(칸을 찾을 때만) */
function chords(s: Seg): [P2, P2][] {
  if (s.kind === 'line') return [[s.a, s.b]];
  const [from, long] = s.kind === 'circle' ? [0, FULL] : [s.from, (((s.to - s.from) % FULL) + FULL) % FULL];
  const n = Math.max(2, Math.ceil(long / 0.05));
  const at = (k: number): P2 => [s.c[0] + s.r * Math.cos(from + (long * k) / n), s.c[1] + s.r * Math.sin(from + (long * k) / n)];
  return Array.from({ length: n }, (_, k) => [at(k), at(k + 1)]);
}

/** 옆면에 난 것을 변에서 본 자리: s는 재는 끝에서 변을 따라간 자리, v는 안으로 들어간 거리 */
interface Look {
  /** 재는 끝, 변을 따라가는 쪽, 안쪽 */
  o: P2;
  e: P2;
  n: P2;
  /** 재단한 변의 두 끝과, 그 변의 테이프 두께 */
  s0: number;
  s1: number;
  t: number;
}

/** 부품 하나. unit: 파일의 단위, row의 값은 mm. 돌려주는 고리는 옆면 구멍·홈의 네모까지 재단한 것. all(588차): 받은 고리와 같은 차례이고, 재단한 판에 없는 것은 null */
export function sideCuts(row: Pick<PlateRow, 'bores' | 'slots' | 'carves'>, loops: readonly PlateLoop[], got: Trimmed, unit: 'mm' | 'in'): { cuts: SideCuts; loops: PlateLoop[]; all: (PlateLoop | null)[] } {
  const [per, fine] = unit === 'in' ? [25.4, 1e5] : [1, 1e4];
  const slack = 20 / fine;
  const out: (PlateLoop | null)[] = [...got.loops];
  const outline = loops.findIndex((l) => l.layer === 'OUTLINE');
  const ring = loops[outline]?.segs ?? [];
  const cutOf = (loop: number, k: number): Seg | null => (got.parts.has(loop) ? (got.parts.get(loop)![k] ?? null) : loops[loop]!.segs[k]!);
  const look = ({ side, on: [k] }: Pick<PlateBore, 'side' | 'on'>): Look | 'gone' | 'edge' => {
    const [was, now] = [ring[k], cutOf(outline, k)];
    if (!now) return 'gone';
    if (was?.kind !== 'line' || now.kind !== 'line') return 'edge';
    const l = gap(was.a, was.b);
    const d: P2 = [(was.b[0] - was.a[0]) / l, (was.b[1] - was.a[1]) / l];
    // 윤곽은 반시계라 왼쪽이 안쪽이다. 세로 변은 아래 끝에서, 그 밖은 왼쪽 끝에서 잰다
    const n: P2 = [-d[1], d[0]];
    const ahead = (side < 2 ? d[1] : d[0]) > 0;
    const [o, e, p, q]: [P2, P2, P2, P2] = ahead ? [was.a, d, now.a, now.b] : [was.b, [-d[0], -d[1]], now.b, now.a];
    // 테이프가 닿지 않은 끝은 꼭 그대로(눈금의 끝자리에 휘둘리지 않게)
    const near = (v: number, to: number): number => (Math.abs(v - to) < 3 / fine ? to : v);
    return { o, e, n, s0: near(dot(less(p, o), e), 0), s1: near(dot(less(q, o), e), l), t: near(dot(less(p, o), n), 0) };
  };

  /** 칸 → 윤곽과 구멍의 토막들(들인 고리는 재단한 자리의 칸에도) */
  let grid: { size: number; cells: Map<string, [loop: number, seg: number][]> } | null = null;
  const cells = (): NonNullable<typeof grid> => {
    if (grid) return grid;
    const lines = loops.flatMap(({ layer, segs }, i) => (layer === 'OUTLINE' || layer === 'HOLES' ? segs.flatMap((s, k) => [s, ...(got.parts.get(i)?.[k] ? [got.parts.get(i)![k]!] : [])].flatMap(chords).map(([a, b]) => ({ a, b, at: [i, k] as [number, number] }))) : []));
    const size = Math.max(lines.reduce((s, { a, b }) => s + gap(a, b), 0) / (lines.length || 1), 1e3 / fine);
    grid = { size, cells: new Map() };
    for (const { a, b, at } of lines)
      for (const key of cellsOn(a, b, size)) {
        const l = grid.cells.get(key);
        if (!l) grid.cells.set(key, [at]);
        else if (l.at(-1)![0] !== at[0] || l.at(-1)![1] !== at[1]) l.push(at);
      }
    return grid;
  };
  /**
   * 변의 s에서 안으로 deep만큼(파일 단위) 판 것의 끝이 다른 옆면이면 그쪽 테이프로 얕아지는 만큼(past). r: 판 것의 폭의 반, straight·most: 곧은 데의 깊이와 뾰족하거나 둥근 끝까지의 깊이
   * out: 마감에서는 막혔는데 재단한 판에서는 뚫린다(through: 안쪽 구멍의 벽이 아니라 맞은편 옆면까지), part: 그때 끝의 일부만 뚫린다. 재단한 뒤의 끝을 하나로 말할 수 없으면 null
   */
  const beyond = ({ o, e, n }: Look, own: number, s: number, deep: number, r: number, [straight, most]: P2): { past: number; out?: true; through?: true; part?: true } | null => {
    const from = go(o, e, s);
    const { size, cells: by } = cells();
    const near = new Map<string, readonly [number, number]>();
    for (const key of cellsOn(from, go(from, n, most), size, 1)) for (const at of by.get(key) ?? []) near.set(at.join(), at);
    /** 판 것의 폭에서 가장 얕은 데와 깊은 데: 축이 h에서 만나는 벽 x까지 */
    const wall = (x: Seg, h: number): P2 => {
      const mid = x.kind === 'line' ? 0 : Math.max(-r, Math.min(r, dot(less(x.c, from), e)));
      return [-r, mid, r].reduce<P2>((m, w) => {
        const l = hits(x, go(from, e, w), n, slack, true);
        const v = l.length ? l.reduce((a, b) => (Math.abs(a - h) < Math.abs(b - h) ? a : b)) : null;
        return v === null ? m : [Math.min(m[0], v), Math.max(m[1], v)];
      }, [Infinity, -Infinity]);
    };
    if (deep === most)
      for (const [loop, k] of near.values()) for (const h of hits(loops[loop]!.segs[k]!, from, n, slack)) {
        if (h <= 5 * slack || h > deep + 5 * slack) continue;
        const was = wall(loops[loop]!.segs[k]!, h)[1];
        // 지나쳐 더 들어간 벽(넓은 면의 구멍을 지난 것)은 끝이 아니다. 비스듬한 벽에서는 다각형으로 그린 구멍의 가장 깊은 점이 폭의 끝에 못 미칠 수 있다
        if (Math.abs(was - deep) > 0.06 / per + 0.3 * (was - h) || !got.parts.has(loop)) continue;
        const now = cutOf(loop, k);
        return now && hits(now, from, n, slack).length ? { past: was - wall(now, h)[1] } : null;
      }
    // 막힌 끝이 재단한 맞은편을 넘는가: 재단한 벽에는 닿고 마감의 벽에는 닿지 않은 것 가운데 가장 가까운 벽. 입구부터 걸친 것(lo ≤ 0)은 옆 변이다: 축이 끝에 닿기 전에 그리로 나가면 걸린 것이고, 아니면 자리로 가른다
    let first: { h: number; lo: number; hi: number; loop: number } | null = null;
    for (const [loop, k] of near.values()) {
      const now = got.parts.has(loop) && !(loop === outline && k === own) ? cutOf(loop, k) : null;
      for (const h of now ? hits(now, from, n, slack) : []) {
        const [lo, hi] = wall(now!, h);
        if (h <= 5 * slack || (first && h >= first.h) || (h >= most - slack && (lo > straight + slack || lo <= 0)) || wall(loops[loop]!.segs[k]!, h)[0] < straight - slack) continue;
        first = { h, lo, hi, loop };
      }
    }
    return first ? { past: deep - first.hi, ...(first.lo > 0 && first.hi <= straight + slack ? { out: true, ...(first.loop === outline ? { through: true } : {}) } : { part: true }) } : { past: 0 };
  };
  /** 위에서 본 네모를 재단한 변의 안쪽으로 자른다. deep: 재단한 변에서의 깊이(파일 단위, 끝이 뾰족하면 없다) */
  const clip = (loop: number, { o, e, n, s0, s1, t }: Look, deep: number | null, more: Partial<PlateLoop> = {}): void => {
    const own = loops[loop];
    if (!own) return;
    let pts = own.segs.flatMap((s): P2[] => (s.kind === 'line' ? [s.a] : []));
    const keep = (f: (p: P2) => number): void => {
      pts = pts.flatMap((p, k): P2[] => {
        const q = pts[(k + 1) % pts.length]!;
        const [a, b] = [f(p), f(q)];
        return [...(a >= 0 ? [p] : []), ...(a * b < 0 ? [go(p, less(q, p), a / (a - b))] : [])];
      });
    };
    keep((p) => dot(less(p, o), n) - t);
    if (deep !== null) keep((p) => t + deep - dot(less(p, o), n));
    keep((p) => dot(less(p, o), e) - s0);
    keep((p) => s1 - dot(less(p, o), e));
    const put = pts.map((p) => p.map((v) => Math.round(v * fine) / fine) as P2);
    const segs = put.flatMap((a, k): Seg[] => (gap(a, put[(k + 1) % put.length]!) ? [{ kind: 'line', a, b: put[(k + 1) % put.length]! }] : []));
    out[loop] = segs.length > 2 ? { ...own, segs, ...more } : null;
  };

  /** 재단한 변 위로 당긴 자리(맞은편을 볼 때: 가운데가 옆 변의 테이프 안에 있어도 남은 데의 맞은편을 본다) */
  const inside = ({ s0, s1 }: Look, s: number): number => Math.min(s1 - 5 * slack, Math.max(s0 + 5 * slack, s));
  /** 변이 그대로인가 */
  const same = ({ s0, s1 }: Look, edge: number): boolean => !s0 && Math.abs(s1 * per - edge) < 1e-3;
  const bore = (x: PlateBore): SideCut<PlateBore> => {
    const [w, loop] = [look(x), x.on[1]];
    if (w === 'edge') return w;
    const gone = (): 'gone' => {
      out[loop] = null;
      return 'gone';
    };
    if (w === 'gone') return gone();
    const [t, long, at, r] = [w.t * per, (w.s1 - w.s0) * per, x.at - w.s0 * per, x.d / 2];
    if (at + r <= 1e-3 || at - r >= long - 1e-3) return gone();
    const end = beyond(w, x.on[0], inside(w, x.at / per), x.depth / per, r / per, [x.depth / per, (x.tip?.depth ?? x.depth) / per]);
    if (!end) {
      clip(loop, w, null);
      return 'edge';
    }
    const depth = x.depth - t - end.past * per;
    const tip = x.tip && !end.out && !end.part ? x.tip.depth - t : undefined;
    if (Math.min(tip ?? depth, (x.tip?.depth ?? x.depth) - t) <= 1e-3) return gone();
    if (!t && !end.past && !end.out && !end.part && same(w, x.edge)) return x;
    clip(loop, w, tip === undefined ? depth / per : null);
    if (end.part || at <= 1e-3 || at >= long - 1e-3) return 'edge';
    // 접시 자리가 끝나는 깊이는 위에서 본 네모의 첫 줄(입구에서 벽까지)에 있다
    const cone = loops[loop]?.segs[0];
    const sunk = x.sink && cone?.kind === 'line' ? Math.abs(dot(less(cone.b, cone.a), w.n)) * per : 0;
    const { tip: _t, sink: _s, ...rest } = x;
    // 곧은 데가 모두 테이프 안이면 입구는 원뿔의 그 깊이다
    const d = x.tip && tip !== undefined && depth < 0 ? (x.d * tip) / (x.tip.depth - x.depth) : x.d;
    return {
      ...rest, edge: n3(long), at: n3(at), d: n3(d), depth: n3(Math.max(depth, 0)),
      ...(end.through ? { through: true } : {}),
      ...(x.tip && tip !== undefined ? { tip: { depth: n3(tip), angle: x.tip.angle } } : {}),
      ...(x.sink && sunk > t + 1e-3 ? { sink: { d: n3(x.d + (x.sink.d - x.d) * (1 - t / sunk)), angle: x.sink.angle } } : {}),
    };
  };

  const slot = (x: PlateSlot): SideCut<PlateSlot> => {
    const [w, loop] = [look(x), x.on[1]];
    if (w === 'edge') return w;
    const gone = (): 'gone' => {
      out[loop] = null;
      return 'gone';
    };
    if (w === 'gone') return gone();
    const t = w.t * per;
    const long = (w.s1 - w.s0) * per;
    const [near, far] = [x.open === 1 || x.open === 3, x.open === 2 || x.open === 3];
    let [lo, hi] = [near ? 0 : x.at - w.s0 * per, far ? long : (near ? 0 : x.at) + x.len - w.s0 * per];
    if (hi <= 1e-3 || lo >= long - 1e-3) return gone();
    const end = beyond(w, x.on[0], inside(w, ((near ? 0 : x.at) + x.len / 2) / per), x.depth / per, x.len / 2 / per, [(x.depth - (x.round === 'floor' ? x.wide / 2 : 0)) / per, x.depth / per]);
    const past = (end?.past ?? 0) * per;
    const depth = x.depth - t - past;
    if (Math.min(depth, x.depth - t) <= 1e-3) return gone();
    if (!t && end && !past && !end.out && !end.part && same(w, x.edge)) return x;
    // 트이지 않은 끝이 옆 변의 테이프 안에 들었나. 재단한 끝에 꼭 닿으면 곧은 끝은 트이고 둥근 끝은 그대로다
    // 579차: 네 모퉁이가 둥근 자리도 끝을 자르면 모퉁이의 모양이 남는다
    const round = [!!x.corner || x.round === true || (x.round === 'end' && (x.tip ? x.tip === 1 : x.open === 2)), !!x.corner || x.round === true || (x.round === 'end' && (x.tip ? x.tip === 2 : x.open === 1))] as const;
    const [under, over] = [lo <= (round[0] ? -1e-3 : 1e-3), hi >= long + (round[1] ? 1e-3 : -1e-3)];
    const bad = !end || end.part || (under && round[0]) || (over && round[1]);
    [lo, hi] = [Math.max(lo, 0), Math.min(hi, long)];
    const open = (near || under ? 1 : 0) + (far || over ? 2 : 0);
    let { wide, z, shape } = x;
    // 뚫리면 둥근 바닥은 없다
    const round2 = end?.out && x.round === 'floor' ? undefined : x.round;
    if (t && round2 === 'floor') wide = depth < x.wide / 2 ? 2 * Math.sqrt((x.wide / 2) ** 2 - (x.wide / 2 - depth) ** 2) : wide;
    else if (shape?.form === 'tee') {
      const neck = shape.neck! - t;
      if (neck <= 1e-3) [wide, shape] = [shape.foot, undefined];
      // 넓은 속이 모두 맞은편 테이프 안이면 목만 남는다
      else if (depth <= neck + 1e-3) shape = undefined;
      else if (t) shape = { ...shape, neck: n3(neck) };
    } else if (shape) {
      /** 마감의 옆면에서 v만큼 들어간 데의 폭 */
      const at = (v: number): number => x.wide + ((x.shape!.foot - x.wide) * v) / x.depth;
      wide = at(t);
      if (past) shape = { ...shape, foot: n3(at(x.depth - past)) };
    }
    z += (x.wide - wide) / 2;
    const { shape: _s, open: _o, tip: _t, round: _r, ...rest } = x;
    const [deep, tall] = [z / per, wide / per];
    clip(loop, w, depth / per, { deep, tall, layer: slotLayer(deep, tall, unit, round2, shape?.form, x.corner && { ...x.corner, r: x.corner.r / per }), form: shape?.form });
    if (bad) return 'edge';
    return {
      ...rest, edge: n3(long), at: open & 1 ? 0 : n3(lo), len: n3(hi - lo), wide: n3(wide), depth: n3(depth), z: n3(z),
      ...(end?.through ? { through: true } : {}), ...(round2 ? { round: round2 } : {}),
      ...(open ? { open: open as 1 | 2 | 3 } : {}), ...(x.tip && !open ? { tip: x.tip } : {}), ...(shape ? { shape } : {}),
    };
  };

  /** 585차: 입구가 네모가 아니거나 접는 선이 있는 V홈. 줄과 나란한 두 변이 두 끝에서 물러난 만큼 줄이 짧아진다. 접는 선도 그만큼 자른다 */
  const ran = (x: PlateCarve, on: number): PlateCarve => {
    const [was, now] = [loops[on]!.segs, got.loops[on]!.segs];
    const lead = was[0];
    if (was === now || lead?.kind !== 'line') return x;
    const l = gap(lead.a, lead.b);
    const e: P2 = [(lead.b[0] - lead.a[0]) / l, (lead.b[1] - lead.a[1]) / l];
    /** 입구의 오른쪽 변과 왼쪽 변에 놓인 토막들의 두 끝 */
    const spans = (segs: readonly Seg[]): (P2 | null)[] => [0, x.wide! / per].map((w) => {
      const s = segs.flatMap((v) => (v.kind === 'line' && [v.a, v.b].every((p) => Math.abs(e[0] * (p[1] - lead.a[1]) - e[1] * (p[0] - lead.a[0]) - w) < 4 * slack) ? [dot(less(v.a, lead.a), e), dot(less(v.b, lead.a), e)] : []));
      return s.length ? [s.reduce((m, v) => Math.min(m, v)), s.reduce((m, v) => Math.max(m, v))] : null;
    });
    const [old, cut] = [spans(was), spans(now)];
    if ([...old, ...cut].includes(null)) return x;
    const [back, far] = [0, 1].map((k) => [0, 1].reduce((m, i) => Math.max(m, (k ? -1 : 1) * (cut[i]![k]! - old[i]![k]!)), 0)) as P2;
    if (x.shape?.fold !== undefined) {
      const line = loops[on + 1]!.segs[0];
      if (line?.kind === 'line') {
        const at = (p: P2, by: number): P2 => go(p, e, by).map((v) => Math.round(v * fine) / fine) as P2;
        out[on + 1] = { ...loops[on + 1]!, segs: [{ kind: 'line', a: at(line.a, back), b: at(line.b, -far) }] };
      }
    }
    return { ...x, len: n3(x.len! - (back + far) * per) };
  };
  /** 넓은 면의 홈: 테이프를 붙인 변까지 트인 것은 재단한 길이(trims.ts가 자른 네모에서). 줄에는 몇째 고리인지 없으므로 크기가 같은 것끼리 차례로 짝짓는다 */
  const grooves = (): PlateCarve[] => {
    const own = new Set(row.carves!.flatMap((x) => x.on ?? []));
    const left = loops.flatMap(({ layer, segs }, i) => (/^(BACK)?(VEE|DOVETAIL|TSLOT)_/.test(layer) && got.loops[i] !== loops[i] && !own.has(i) ? [{ back: layer.startsWith('BACK'), segs, now: got.loops[i]!.segs }] : []));
    const size = (l: readonly Seg[], k: number): number => (l[k]?.kind === 'line' ? gap(l[k].a, l[k].b) * per : 0);
    return row.carves!.map((x) => {
      if (x.on !== undefined) return ran(x, x.on);
      const i = x.kind === 'groove' ? left.findIndex(({ back, segs }) => back === !!x.back && Math.abs(size(segs, 0) - x.len!) < 2e-3 * per && Math.abs(size(segs, 1) - x.wide!) < 2e-3 * per) : -1;
      return i < 0 ? x : { ...x, len: n3(size(left.splice(i, 1)[0]!.now, 0)) };
    });
  };
  const cuts: SideCuts = { ...(row.bores ? { bores: row.bores.map(bore) } : {}), ...(row.slots ? { slots: row.slots.map(slot) } : {}), ...(row.carves ? { carves: grooves() } : {}) };
  return { cuts, loops: out.filter((l) => l !== null), all: out };
}
