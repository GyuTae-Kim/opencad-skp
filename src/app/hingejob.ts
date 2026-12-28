/**
 * 623차: 문의 무게에 맞는 경첩과 쇼바의 셈(DOM 없음) — 문마다 무게와 무게중심, 찾은 경첩의 수와 자리, 맨 위 경첩이 당겨지는 힘, 위아래로 여는 문을 드는 힘과 쇼바의 값을 내고, 사람이 넣은 표와 견준다. 화면은 hingeview.ts, 종이는 hingepaper.ts, 기억은 hingestore.ts, 문을 알아보는 것은 convert/clash.ts와 slides.ts다.
 * 전에는 경첩을 문의 높이만 보고 달았다. 넓거나 무거운 문은 처지고, 유리를 끼운 문과 접는 문은 무게를 어림했다.
 *
 * - 값은 사람이 넣은 것만 쓴다: 밀도와 철물의 무게(「포장과 출고」 · 「만들기 전 점검」과 같은 것), 경첩의 표, 쇼바의 표, 자리의 한계. 비어 있으면 그 견줌을 하지 않고 무엇이 없는지 준다(lack). 0으로 보지 않는다
 * - 무게는 함께 도는 부품(틀 · 유리 · 널)과 손잡이의 합이다. 부피는 그린 입체에서 잰다: 늘인 컴포넌트는 늘어난 채다. 판이 아니라 무게를 모르는 것이 있으면 사람이 따로 넣을 때까지 무게를 말하지 않는다
 * - 문의 앞에 덧댄 것(몰딩, 철물로 세지 않은 손잡이)도 무게에 넣는다: 문의 네모 안에서 앞에 닿았고 장의 앞면보다 뒤로 가지 않는 것이다
 * - 경첩 하나: 문의 경첩 쪽 변에 있는 철물과 컵 자리 가운데 축을 따라 겹치는 것들. 컵과 팔과 받침을 따로 그렸어도 하나다. 문의 절반이 넘게 긴 것(피아노 경첩)은 수로 세지 않는다. 변에서 먼 것은 경첩이 아니다(위로 여는 문이면 쇼바)
 * - 표: 높이 · 폭 · 무게까지면 몇 개(needOf). 어느 줄에도 들지 않으면 표에 없는 크기라고 준다. 옆으로 여는 문의 표와 위아래로 여는 문의 표(626차)는 따로다: 뒤의 것은 쇼바가 무게를 들고 경첩은 폭을 따라 는다. 한쪽 표만 넣었으면 다른 쪽 문은 견주지 않는다
 * - 626차: 위아래로 여는 문의 폭은 문의 두 끝에 선 판의 바깥까지다(없으면 문의 폭). 회사의 표는 장의 폭으로 적고, 문은 그보다 2 ~ 4 mm 좁아 경계의 문을 모자라게 말할 수 있다. 두 짝으로 접는 문은 두 짝을 합친 무게로 보고, 두 짝을 잇는 경첩도 같은 수와 견준다
 * - 626차: 상자보다 아주 큰 앞판은 문이 아니라 그 뒤 서랍의 앞판이다(clash.ts lidded). 문이면 「만들기 전 점검」에서 여는 쪽을 고른다
 * - 접는 문은 두 짝을 함께 본다: 옆으로 접으면 몸통에 단 짝의 경첩이 모두를 지고(펴서 닫은 때가 가장 멀다), 위로 접으면 쇼바가 둘을 든다
 * - 맨 위 경첩이 당겨지는 힘 = 무게 × 변에서 무게중심까지 ÷ 맨 위와 맨 아래 경첩의 거리. 사이의 경첩이 나눠 지는 몫은 빼지 않는다
 * - 드는 힘: 문 끝을 잡아 그 각에 세워 두는 힘. 문은 경첩 쪽 뒤 모서리에서 도는 것으로 본다. 위로 접는 문은 둘째 짝의 끝이 곧게 오르는 것으로 본다
 * - 쇼바의 값 = 무게(kg) × 높이(mm). 높이를 장의 것으로 할지 문의 것으로 할지, 손잡이를 두 번 셀지는 회사마다 달라 사람이 고른다
 * - 더 달 자리: 있는 경첩은 그대로 두고, 가장 넓은 사이부터 고르게 나눈다. 선반이나 서랍에 걸리는 높이는 비킨다
 * - 안전하다고 보증하지 않는다. 화면과 종이에 그렇게 적는다
 * - 일의 양: 문에 든 삼각형의 수, 문 × 그 가구의 부품의 수
 */
import { massOf } from '../convert/bears';
import { cupsIn, type Hinge, type Leaf, lidded, type Sight, snagsOf } from '../convert/clash';
import type { V3 } from '../convert/remesh';
import { actsOf } from '../convert/slides';
import { G } from '../convert/tip';
import type { Door, Model, Way } from './checkjob';
import type { FurnView } from './furnview';
import type { HingeBook, Rule, Stay } from './hingestore';
import { matMark } from './loadworld';
import type { PlateList } from './protocol';

const [X, Y, Z] = [0, 1, 2] as const;
/** 경첩으로 볼 것: 문의 변에서 문 안쪽으로 들어온 끝과 변에서 떨어진 거리, 축을 따라간 길이의 한계(mm). 컵의 가운데는 변에서 이만큼 안이다 */
const [DEEP, OFF, LONG, CUP] = [130, 40, 160, 90];
/** 피아노 경첩: 문의 이 몫보다 길다 */
const PIANO = 0.5;
/** 경첩을 다는 옆판 쪽으로 볼 깊이(mm): 문의 뒤로, 변에서 안으로 */
const [ARM, REACH] = [60, 60];
/** 626차: 문의 두 끝을 받는 세운 판으로 볼 두께와, 문의 끝에서 떨어진 거리(mm) */
const [POST, SIDE] = [60, 25];
/** 새 경첩의 높이의 절반(mm): 지름 35 mm 컵에 나사 자리까지. 그린 것이 더 크면 그것 */
const HALF = 26;

export type Lack = 'dense' | 'odd' | 'side' | 'none' | 'long' | 'many' | 'body';
export type Flag = 'few' | 'seam' | 'over' | 'one' | 'near' | 'far' | 'wide' | 'hit' | 'weak' | 'strong';
/** 경첩 하나: 축을 따라 문의 낮은 끝(아래나 왼쪽)에서 가운데까지, 든 철물(solids의 번호), 축을 따라간 절반 */
export interface Spot {
  at: number;
  irons: number[];
  cups: number;
  half: number;
}
/** 문에 넣은 것: 따로 붙는 무게(kg), 쇼바(표의 몇째)와 그 수 */
export interface Extra {
  add: number;
  stay: number | null;
  n: number | null;
}
export interface Swing {
  /** model.doors의 것(접는 문이면 몸통에 단 짝부터)과 model.units의 몇째 */
  doors: Door[];
  unit: number;
  side: Hinge | null;
  fold: boolean;
  /** 폭 · 높이 · 두께(접는 문은 편 채로 모두) */
  size: V3;
  kg: number | null;
  /** 그 가운데 손잡이와 따로 넣은 무게 */
  grip: number;
  add: number;
  /** 무게를 넣지 않은 손잡이의 수, 무게를 모르는 부품의 수, 밀도가 없는 재질의 지문들 */
  bare: number;
  odd: number;
  blank: string[];
  /** 무게를 세는 부품과 철물(solids의 번호): 문짝의 것과 앞에 덧댄 것 */
  load: number[];
  /** 무게중심: 왼쪽에서 · 아래에서 · 앞면에서(mm) */
  mid: V3 | null;
  /** 경첩 쪽 변에서 무게중심까지(mm) */
  arm: number | null;
  spots: Spot[];
  /** 문의 두 끝에서 맨 끝의 경첩까지(낮은 쪽, 높은 쪽)와 가장 넓은 사이 */
  ends: [number, number] | null;
  gap: number | null;
  /** 걸리는 부품들(solids의 번호)과 그 높이의 경첩(spots의 몇째) */
  hits: { spot: number; part: number; over: number }[];
  need: number | null;
  /** 626차: 표와 견준 폭(위아래로 여는 문이면 두 옆판의 바깥까지)과, 접는 문의 두 짝을 이은 경첩의 수(다른 문은 null) */
  wide: number;
  seam: number | null;
  /** 맨 위 경첩이 당겨지는 힘(N) */
  pull: number | null;
  /** 여는 각마다 문 끝을 드는 힘(N) */
  lift: { deg: number; n: number }[];
  /** 쇼바의 값(kg·mm)과 그때 쓴 높이(mm), 고른 쇼바와 수, 하나가 지는 몫, 모형에서 찾은 쇼바의 철물들, 표에서 맞는 것들 */
  lf: number | null;
  tall: number | null;
  stay: Stay | null;
  n: number | null;
  share: number | null;
  stays: number[];
  fits: { stay: number; n: number }[];
  /** 더 달 자리: 낮은 끝에서(mm). tight: 비킬 데가 없어 넣지 못한 수 */
  more: number[];
  tight: number;
  lacks: Lack[];
  flags: Flag[];
}
export interface HingeAsk {
  /** 재질의 지문 → 밀도(kg/m³) */
  d: ReadonlyMap<string, string>;
  /** 철물의 무게(kg): 모르면 null. k: solids의 번호 */
  iron: (k: number) => number | null;
  extra: (key: string) => Extra | undefined;
  way: (key: string) => Way;
  book: HingeBook;
}

const lowSide = (s: Hinge): boolean => s === 'left' || s === 'down';
export const upright = (s: Hinge): boolean => s === 'left' || s === 'right';

/** 문의 경첩 쪽 변에 있는 것들. axis를 따라 겹치는 것끼리 하나다 */
export function spotsIn(sight: Sight, leaf: Pick<Leaf, 'own' | 'irons' | 'lo' | 'hi'>, side: Hinge, joined: ReadonlySet<number> = new Set()): { spots: Spot[]; long: number[]; rest: number[] } {
  const [axis, a] = upright(side) ? ([Z, X] as const) : ([X, Z] as const);
  const s = lowSide(side) ? 1 : -1;
  const edge = s > 0 ? leaf.lo[a] : leaf.hi[a];
  const base = leaf.lo[axis];
  const span = leaf.hi[axis] - base;
  const [long, rest]: [number[], number[]] = [[], []];
  const bits: { lo: number; hi: number; iron?: number; cup?: number }[] = [];
  for (const h of leaf.irons) {
    if (joined.has(h)) continue;
    const q = sight.of(h);
    const [p, r] = [s * (q.lo[a] - edge), s * (q.hi[a] - edge)];
    const [near, deep] = [Math.min(p, r), Math.max(p, r)];
    const tall = q.hi[axis] - q.lo[axis];
    if (near > OFF || deep > DEEP) rest.push(h);
    else if (tall > PIANO * span && tall > LONG) long.push(h);
    else if (tall > LONG || q.hi[axis] < base || q.lo[axis] > leaf.hi[axis]) rest.push(h);
    else bits.push({ lo: q.lo[axis] - base, hi: q.hi[axis] - base, iron: h });
  }
  for (const c of leaf.own.flatMap((i) => cupsIn(sight.of(i)))) {
    const [along, across] = axis === Z ? [c.z, c.x] : [c.x, c.z];
    const u = s * (across - edge);
    if (u > 0 && u < CUP) bits.push({ lo: along - c.r - base, hi: along + c.r - base, cup: along - base });
  }
  bits.sort((p, q) => p.lo - q.lo);
  const sets: (typeof bits)[] = [];
  let end = -Infinity;
  for (const b of bits) { if (b.lo < end) sets.at(-1)!.push(b); else sets.push([b]); end = Math.max(b.lo < end ? end : -Infinity, b.hi); }
  return {
    long, rest,
    spots: sets.map((l): Spot => {
      const cups = l.flatMap((b) => (b.cup === undefined ? [] : [b.cup]));
      const [lo, hi] = [l.reduce((m, b) => Math.min(m, b.lo), Infinity), l.reduce((m, b) => Math.max(m, b.hi), -Infinity)];
      const at = cups.length ? cups.reduce((n, v) => n + v, 0) / cups.length : (lo + hi) / 2;
      return { at, irons: l.flatMap((b) => (b.iron === undefined ? [] : [b.iron])), cups: cups.length, half: Math.max(at - lo, hi - at) };
    }),
  };
}

/**
 * 표에서 이 문에 드는 경첩의 수. 넣은 줄이 없으면 null, 어느 줄에도 들지 않으면 Infinity.
 * 같은 칸을 채운 줄끼리가 표 하나다: 모두 드는 줄 가운데 가장 적은 수. 높이만 적은 표와 무게만 적은 표가 따로 있으면 저마다 본 것 가운데 많은 쪽이다. 섞어서 가장 적은 것을 고르면 무겁고 낮은 문에 모자라게 말한다
 */
export function needOf(rules: readonly Rule[], tall: number, wide: number, kg: number | null): number | null {
  const by = new Map<string, number>();
  for (const r of rules) {
    if (!r.n) continue;
    // 무게로 가르는 표는 무게를 알아야 쓴다
    if (r.kg !== null && kg === null) return null;
    const table = [r.tall, r.wide, r.kg].map((v) => +(v !== null)).join('');
    const fits = (r.tall === null || tall <= r.tall + 0.05) && (r.wide === null || wide <= r.wide + 0.05) && (r.kg === null || kg! <= r.kg + 1e-6);
    by.set(table, Math.min(by.get(table) ?? Infinity, fits ? r.n : Infinity));
  }
  return by.size ? [...by.values()].reduce((m, v) => Math.max(m, v), 0) : null;
}

/** 문의 한 점들의 무게: 축에서 변을 따라 떨어진 거리 u와 앞으로 나온 거리 d(mm). leaf: 몇째 짝 */
export interface Heavy { kg: number; u: number; d: number; leaf: 0 | 1 }
/** 그 각에서 문 끝을 잡아 세워 두는 힘(N). long: 짝마다의 길이. 접는 문이 그 각까지 접히지 않으면 null */
export function liftAt(l: readonly Heavy[], long: readonly number[], deg: number): number | null {
  const [a, b] = [long[0]!, long[1]];
  // 두 짝의 길이가 같으면 다 접힌 때의 비가 0 ÷ 0이다: 바로 앞을 본다
  const t = ((b === undefined ? deg : Math.min(deg, 89.99)) * Math.PI) / 180;
  if (b === undefined) return (G * l.reduce((s, m) => s + m.kg * (m.u * Math.sin(t) + m.d * Math.cos(t)), 0)) / a;
  const sin = (a * Math.sin(t)) / b;
  if (sin > 1 - 1e-9) return null;
  const p = Math.asin(sin);
  /** 첫째 짝이 1 돌 때 둘째 짝이 도는 만큼 */
  const k = (a * Math.cos(t)) / (b * Math.cos(p));
  const rise = l.reduce((s, m) => s + m.kg * (m.leaf ? a * Math.sin(t) + k * ((m.u - a) * Math.sin(p) - m.d * Math.cos(p)) : m.u * Math.sin(t) + m.d * Math.cos(t)), 0);
  return (G * rise) / (a * Math.sin(t) + k * b * Math.sin(p));
}

/** 더 달 자리. from · to: 경첩의 가운데가 있을 수 있는 데, shut: 걸리는 높이들. 있는 것은 그대로 둔다 */
export function moreSpots(have: readonly number[], n: number, from: number, to: number, shut: readonly (readonly [number, number])[], half: number): { at: number[]; tight: number } {
  if (n <= 0 || to < from) return { at: [], tight: Math.max(0, n) };
  const fixed = [...have].sort((a, b) => a - b);
  // 하나도 없으면 두 끝부터
  const add: number[] = [];
  let left = n;
  if (!fixed.length) { if (left === 1) add.push((from + to) / 2); else add.push(from, to); left -= add.length; }
  else {
    // 한쪽 끝으로 몰렸으면 먼 쪽 끝부터
    for (const [end, near] of [[from, fixed[0]! - from], [to, to - fixed.at(-1)!]] as const) if (left && fixed.length < 2 && near > (to - from) / 2) { add.push(end); left--; }
  }
  const pts = [...fixed, ...add].sort((a, b) => a - b);
  const count = pts.slice(1).map(() => 0);
  for (; left > 0 && count.length; left--) { let k = 0; count.forEach((c, i) => { if ((pts[i + 1]! - pts[i]!) / (c + 1) > (pts[k + 1]! - pts[k]!) / (count[k]! + 1) + 1e-6) k = i; }); count[k]!++; }
  count.forEach((c, i) => { for (let j = 1; j <= c; j++) add.push(pts[i]! + ((pts[i + 1]! - pts[i]!) * j) / (c + 1)); });
  // 걸리는 데를 비킨다: 가까운 빈 데로. 다른 경첩과도 겹치지 않게
  const out: number[] = [];
  let tight = left;
  for (const v of add.sort((a, b) => a - b)) {
    const walls = [...shut.map(([a, b]) => [a - half, b + half] as const), ...[...fixed, ...out].map((x) => [x - 2 * half, x + 2 * half] as const)];
    const ok = (x: number): boolean => x > from - 1e-6 && x < to + 1e-6 && walls.every(([a, b]) => x <= a + 1e-6 || x >= b - 1e-6);
    const best = [v, from, to, ...walls.flat()].filter(ok).reduce<number | null>((m, x) => (m === null || Math.abs(x - v) < Math.abs(m - v) ? x : m), null);
    if (best === null) tight++;
    else out.push(best);
  }
  return { at: out.sort((a, b) => a - b), tight };
}

export const ANGLES = [0, 15, 30, 45, 60, 75, 90, 105] as const;

export function* hingesOf(model: Model, list: PlateList, furn: Pick<FurnView, 'aparts'>, ask: HingeAsk): Generator<void, Swing[]> {
  const out: Swing[] = [];
  const { book } = ask;
  const doorOf = new Map(model.doors.map((x) => [x.leaf, x]));
  const rowOf = (k: number): number => furn.aparts[model.aparts[k]![0]!]!.row;
  for (const [unit, one] of model.units.entries()) {
    const { ask: { own, hard }, sight } = one;
    const { fronts } = lidded(one, (x) => !!ask.way(doorOf.get(x)?.key ?? ''));
    const acts = actsOf(fronts, (x) => ask.way(doorOf.get(x)!.key));
    const joined = new Set(fronts.joints.flatMap((j) => j.irons));
    const jobs: { leaves: Leaf[]; side: Hinge | null; maybe: readonly Hinge[]; fold: boolean }[] = [
      ...acts.swings.map(({ leaf, sides }) => ({ leaves: [leaf], side: sides.length === 1 ? sides[0]! : null, maybe: sides, fold: false })),
      ...acts.folds.map(({ runs }) => ({ leaves: runs[0]!.leaves, side: runs.length === 1 ? runs[0]!.side : null, maybe: runs.map((r) => r.side), fold: true })),
    ];
    const moving = new Set([...fronts.leaves, ...fronts.drawers].flatMap((x) => [...x.own, ...x.along]));
    /** 문의 앞에 덧댄 것 */
    const riders = new Map<Leaf, number[]>();
    for (const i of [...own, ...hard]) {
      if (moving.has(i) || fronts.leaves.some((x) => x.irons.includes(i))) continue;
      const s = sight.of(i);
      const on = fronts.leaves.find((x) => s.hi[Y] <= x.hi[Y] + 0.5 && s.hi[Y] >= x.lo[Y] - 1 && s.lo[Y] < x.lo[Y] && [X, Z].every((c) => s.lo[c] > x.lo[c] - 1 && s.hi[c] < x.hi[c] + 1));
      if (on) { riders.set(on, [...(riders.get(on) ?? []), i]); moving.add(i); }
    }
    const body = own.filter((i) => !moving.has(i));
    const reach = (c: 0 | 1 | 2, l: readonly number[]): [number, number] => l.reduce<[number, number]>((m, i) => [Math.min(m[0], sight.of(i).lo[c]), Math.max(m[1], sight.of(i).hi[c])], [Infinity, -Infinity]);
    for (const { leaves, side, maybe, fold } of jobs) {
      yield;
      const doors = leaves.map((x) => doorOf.get(x)!);
      const lo = [X, Y, Z].map((c) => leaves.reduce((m, x) => Math.min(m, x.lo[c]), Infinity)) as V3;
      const hi = [X, Y, Z].map((c) => leaves.reduce((m, x) => Math.max(m, x.hi[c]), -Infinity)) as V3;
      const size: V3 = [hi[X] - lo[X], hi[Z] - lo[Z], hi[Y] - lo[Y]];
      const [root] = leaves as [Leaf, ...Leaf[]];
      const lacks = new Set<Lack>();
      const flags = new Set<Flag>();
      // ── 무게와 무게중심 ──
      const mass: { kg: number; at: V3; leaf: number }[] = [];
      const blank = new Set<string>();
      let [grip, bare, odd] = [0, 0, 0];
      const load = leaves.flatMap((x) => [...x.own, ...x.along, ...(riders.get(x) ?? [])]);
      for (const [n, x] of leaves.entries()) {
        const [more, irons] = [false, true].map((h) => [...x.along, ...(riders.get(x) ?? [])].filter((k) => model.solids[k]!.hard === h)) as [number[], number[]];
        for (const i of [...x.own, ...more]) {
          const row = model.solids[i]!.board ? rowOf(i) : -1;
          if (row < 0) { odd++; continue; }
          const mark = matMark(list.rows[row]!.mats);
          const dense = Number(ask.d.get(mark));
          if (!(dense > 0)) { blank.add(mark); continue; }
          const { volume, at } = massOf(sight.of(i).q);
          mass.push({ kg: volume * 1e-9 * dense, at, leaf: n });
        }
        for (const i of irons) { const kg = ask.iron(i); if (kg === null) { bare++; continue; } grip += kg; mass.push({ kg, at: massOf(sight.of(i).q).at, leaf: n }); }
        yield;
      }
      const extra = ask.extra(doors[0]!.key);
      const add = extra?.add ?? 0;
      // 따로 넣은 무게는 문의 한가운데에 있다. 접는 문은 짝마다 넓이만큼
      if (add) { const area = (x: Leaf): number => (x.hi[X] - x.lo[X]) * (x.hi[Z] - x.lo[Z]); const all = leaves.reduce((s, x) => s + area(x), 0); leaves.forEach((x, n) => mass.push({ kg: (add * area(x)) / all, at: [X, Y, Z].map((c) => (x.lo[c] + x.hi[c]) / 2) as V3, leaf: n })); }
      if (blank.size) lacks.add('dense');
      if (odd && !add) lacks.add('odd');
      const known = !lacks.size;
      const kg = known ? mass.reduce((s, m) => s + m.kg, 0) : null;
      const c = kg ? ([X, Y, Z].map((k) => mass.reduce((s, m) => s + m.kg * m.at[k]!, 0) / kg) as V3) : null;
      const base: Swing = { doors, unit, side, fold, size, kg, grip, add, bare, odd, blank: [...blank], load, mid: c && [c[X] - lo[X], c[Z] - lo[Z], c[Y] - lo[Y]], arm: null, spots: [], ends: null, gap: null, hits: [], need: null, wide: size[0], seam: null, pull: null, lift: [], lf: null, tall: null, stay: null, n: null, share: null, stays: [], fits: [], more: [], tight: 0, lacks: [], flags: [] };
      const flat = side ? upright(side) : maybe.every(upright);
      if (!flat && maybe.length && !maybe.some(upright)) {
        // 두 끝에 선 판의 바깥까지. 옆 칸과 나눠 쓰는 칸막이도 두께를 모두 넣는다: 그 칸만 따로 짠 장의 폭이다.
        // 맞대 붙인 옆 장의 판은 넣지 않는다: 문이 덮은 판만 보고, 안으로 들어앉은 문이면 가장 가까운 판이다
        const posts = body.map((i) => sight.of(i)).filter((s) => s.hi[X] - s.lo[X] <= POST && s.hi[Y] > hi[Y] + 1 && Math.min(s.hi[Z], hi[Z]) - Math.max(s.lo[Z], lo[Z]) > 0.5 * size[1]);
        /** 왼쪽 끝(way 1)이나 오른쪽 끝(way -1)을 받는 판의 바깥. 오른쪽은 뒤집어 왼쪽처럼 본다 */
        const outer = (x: number, way: 1 | -1): number | null => {
          const near = posts.map((s) => (way > 0 ? [s.lo[X], s.hi[X]] : [-s.hi[X], -s.lo[X]])).filter(([a, b]) => a! < x * way + SIDE && b! > x * way - SIDE);
          const over = near.filter(([, b]) => b! > x * way + 0.05);
          if (over.length) return over.reduce((m, [a]) => Math.min(m, a!), Infinity) * way;
          return near.length ? near.reduce((m, s) => (s[1]! > m[1]! ? s : m))[0]! * way : null;
        };
        const [x0, x1] = [outer(lo[X], 1), outer(hi[X], -1)];
        if (x0 !== null && x1 !== null) base.wide = Math.max(size[0], x1 - x0);
      }
      // 옆으로도 위로도 열 수 있는 것은 어느 표인지 모른다
      if (flat || !maybe.some(upright)) base.need = needOf(flat ? book.rules : book.flaps, flat ? root.hi[Z] - root.lo[Z] : size[1], base.wide, kg);
      if (!side) { lacks.add('side'); out.push({ ...base, lacks: [...lacks] }); continue; }
      // ── 경첩의 수와 자리 ──
      const [axis, a] = flat ? ([Z, X] as const) : ([X, Z] as const);
      const { spots, long, rest } = spotsIn(sight, root, side, joined);
      const span = root.hi[axis] - root.lo[axis];
      const edge = lowSide(side) ? root.lo[a] : root.hi[a];
      const inward = lowSide(side) ? 1 : -1;
      base.spots = spots;
      base.arm = c && inward * (c[a] - edge);
      if (long.length) lacks.add('long');
      else if (!spots.length) lacks.add('none');
      if (spots.length) {
        base.ends = [spots[0]!.at, span - spots.at(-1)!.at];
        base.gap = spots.length > 1 ? spots.slice(1).reduce((m, s, i) => Math.max(m, s.at - spots[i]!.at), 0) : null;
        if (!long.length) {
          if (spots.length === 1) flags.add('one');
          if (book.near !== null && base.ends.some((v) => v < book.near! - 0.05)) flags.add('near');
          if (book.far !== null && base.ends.some((v) => v > book.far! + 0.05)) flags.add('far');
          if (book.gap !== null && base.gap !== null && base.gap > book.gap + 0.05) flags.add('wide');
        }
        for (const { iron, part, over, cup, left } of yield* snagsOf(sight, { ...root, read: side }, fronts.drawers, own, 0)) {
          if (left !== undefined || over === undefined) continue;
          const b = sight.of(part);
          const at = cup ? spots.findIndex((s) => s.at + s.half > b.lo[axis] - root.lo[axis] && s.at - s.half < b.hi[axis] - root.lo[axis]) : spots.findIndex((s) => s.irons.includes(iron));
          if (at >= 0) base.hits.push({ spot: at, part, over });
        }
        if (base.hits.length) flags.add('hit');
      }
      if (base.need === Infinity) flags.add('over');
      const short = base.need !== null && Number.isFinite(base.need) && !long.length ? base.need - spots.length : 0;
      if (short > 0) {
        if (spots.length) flags.add('few');
        // 끝에서의 거리를 넣지 않았으면 있는 경첩의 두 끝 사이에서만 정한다
        const [from, to] = book.near !== null ? [book.near, span - book.near] : spots.length > 1 ? [spots[0]!.at, spots.at(-1)!.at] : [1, 0];
        if (to > from) {
          const zone = (i: number): boolean => { const b = sight.of(i); const [p, q] = [inward * (b.lo[a] - edge), inward * (b.hi[a] - edge)]; return b.hi[Y] > root.hi[Y] && b.lo[Y] < root.hi[Y] + ARM && Math.min(p, q) < REACH && Math.max(p, q) > 0 && b.hi[axis] - b.lo[axis] < 0.5 * span; };
          const block = [...body, ...rest, ...fronts.drawers.flatMap((d) => [...d.own, ...d.rails])].filter(zone).map((i): [number, number] => [sight.of(i).lo[axis] - root.lo[axis], sight.of(i).hi[axis] - root.lo[axis]]);
          const got = moreSpots(spots.map((s) => s.at), short, from, to, block, spots.reduce((m, s) => Math.max(m, s.half), HALF));
          [base.more, base.tight] = [got.at, got.tight];
        }
      }
      // 접는 문의 두 짝을 이은 경첩
      if (!flat && leaves.length === 2) {
        const joint = fronts.joints.find((j) => leaves.includes(j.a) && leaves.includes(j.b));
        const next = leaves[1]!;
        const seen = spotsIn(sight, { own: next.own, irons: joint?.irons ?? [], lo: next.lo, hi: next.hi }, side);
        if (!seen.long.length) {
          base.seam = seen.spots.length;
          if (base.seam && base.need !== null && Number.isFinite(base.need) && base.seam < base.need) flags.add('seam');
        }
      }
      if (flat) {
        if (spots.length > 1 && !long.length && kg && base.arm !== null) base.pull = (kg * G * Math.max(0, base.arm)) / (spots.at(-1)!.at - spots[0]!.at);
      } else {
        // ── 위아래로 여는 문 ──
        base.stays = rest;
        if (leaves.length > 2) lacks.add('many');
        else if (kg) {
          const l = mass.map((m): Heavy => ({ kg: m.kg, u: inward * (m.at[Z] - edge), d: root.hi[Y] - m.at[Y], leaf: m.leaf as 0 | 1 }));
          const long_ = fold ? leaves.map((x) => x.hi[Z] - x.lo[Z]) : [size[1]];
          // 두 짝 사이의 틈은 첫째 짝에 넣는다
          if (fold) long_[0]! += size[1] - long_[0]! - long_[1]!;
          // 접는 문은 곧게 선 때 끝이 옆으로 밀려 나올 뿐이라 힘을 말할 수 없고, 다 접히면(90°) 그친다
          const end = fold ? Math.min(book.open, 90) : book.open;
          base.lift = [...ANGLES.filter((v) => v < end - 0.05 && (!fold || v > 0)), end].flatMap((deg) => { const n = liftAt(l, long_, deg); return n === null ? [] : [{ deg, n }]; });
          if (side === 'up') {
            const [z0, z1] = reach(Z, body);
            const whole = z1 - z0;
            // 장의 높이를 쓰는 회사의 값은 문이 장을 거의 덮을 때만 안다
            if (book.tall === 'body' && !(size[1] >= 0.8 * whole && size[1] < whole + 60)) lacks.add('body');
            else {
              base.tall = book.tall === 'body' ? whole : size[1];
              base.lf = (kg + (book.twice ? grip : 0)) * base.tall;
              base.fits = book.stays.flatMap((s, i) => [1, 2, 3].flatMap((n) => (staysOk(s, base.lf! / n) === 0 ? [{ stay: i, n }] : [])));
              const chosen = extra?.stay == null ? null : (book.stays[extra.stay] ?? null);
              if (chosen) {
                base.stay = chosen;
                base.n = extra!.n ?? (rest.length || chosen.n);
                base.share = base.lf / base.n;
                const v = staysOk(chosen, base.share);
                if (v) flags.add(v < 0 ? 'strong' : 'weak');
              }
            }
          }
        }
      }
      out.push({ ...base, lacks: [...lacks], flags: [...flags] });
    }
  }
  return out;
}
/** 하나가 지는 값이 표의 폭에 드나: 0이면 들고, 1이면 문이 무거워 쇼바가 약하고, −1이면 쇼바가 세다. 표의 값은 n개를 달 때의 것이다 */
export const staysOk = ({ lo, hi, n }: Stay, share: number): -1 | 0 | 1 => (hi !== null && share * n > hi * (1 + 1e-9) ? 1 : lo !== null && share * n < lo * (1 - 1e-9) ? -1 : 0);

/** 같은 문으로 볼 차이: 길이(mm)와 무게의 비 */
const [SAME_MM, SAME_KG] = [0.15, 1e-3];
/** 같은 문끼리 한 줄에. 이름과 여는 쪽, 말할 것이 같고 크기와 무게, 경첩의 자리가 허용 안에서 같은 것. 반올림한 글로 묶으면 끝자리의 경계에 걸린 같은 문이 두 줄로 갈린다 */
export function rowsOf(l: readonly Swing[], nameOf: (x: Swing) => string): { of: Swing; all: Swing[] }[] {
  const out: { of: Swing; all: Swing[] }[] = [];
  const by = new Map<string, (typeof out)>();
  const near = (a: number | null, b: number | null, by_: number): boolean => (a === null || b === null ? a === b : Math.abs(a - b) <= by_);
  const longs = (x: Swing): number[] => [...x.size, ...(x.mid ?? []), ...x.spots.map((s) => s.at), ...x.hits.map((q) => q.over), ...x.more];
  for (const x of l) {
    const key = JSON.stringify([nameOf(x), x.side, x.fold, x.spots.length, x.need, x.seam, x.hits.map((q) => q.spot), x.more.length, x.tight, x.stay?.name, x.n, x.bare, x.odd, x.lacks, x.flags]);
    const kin = by.get(key) ?? [];
    by.set(key, kin);
    const mine = longs(x);
    const had = kin.find(({ of: y }) => near(x.kg, y.kg, SAME_KG * (y.kg ?? 0)) && near(x.add, y.add, 1e-6) && longs(y).every((v, k) => Math.abs(v - mine[k]!) <= SAME_MM));
    if (had) { had.all.push(x); continue; }
    const one = { of: x, all: [x] };
    kin.push(one);
    out.push(one);
  }
  return out;
}
