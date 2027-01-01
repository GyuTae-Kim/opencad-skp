/**
 * 618차: 만들기 전 점검의 「하중에 처지는 판」과 「앞으로 넘어지는 가구」(DOM 없음) — 모형에서 받침과 무게를 모아 셈하고, 넘는 것마다 무엇을 바꾸면 되는지 찾는다. 받침은 convert/bears.ts, 처짐은 convert/sag.ts, 넘어짐은 convert/tip.ts, 글과 화면은 checkjob.ts · checkview.ts다.
 * 전에는 책을 꽂은 선반이 휘는지, 키 큰 장이 서랍을 빼면 넘어지는지를 만들고 나서야 알았다.
 *
 * - 값은 사람이 넣은 것만 쓴다: 재질마다의 탄성 계수와 밀도, 하중, 봐주는 처짐, 누르는 힘. 넣지 않은 것이 드는 셈은 하지 않고 무엇이 없는지 준다(lack). 0으로 보지 않는다
 * - 물린 끝(홈 · 구멍을 맞춘 자리 · 닿은 옆판)은 처음에는 얹힌 것으로 셈하고 완전히 물린 때의 값을 함께 준다: 실제 선반은 그 사이에 있다
 * - 바꿀 것: 한계에 드는 가장 얇은 두께(쓰는 두께들을 적었으면 그 가운데), 가장 넓은 폭, 가장 처지는 칸의 가운데를 받친 것. 저마다 그것 하나만 바꾼 값이다
 * - 619차: 판마다 한 자리에 몰린 무게를 따로 넣는다. 벽에 건 장은 걸이의 자리를 넣으면 걸이마다 지는 힘과 빠지게 하는 힘을 낸다. 넘어지는 셈에는 선반의 물건을 넣지 않지만(버티는 쪽이라 빼는 것이 안전하다) 건 장에는 넣는다
 * - 안전하다고 보증하지 않는다. 화면과 종이에 그렇게 적는다
 * - 일의 양: 꼴과 받침이 다른 판마다 처짐의 셈 몇십 번(판 하나에 1 ~ 3 ms), 가구마다 자세 다섯
 */
import { type Band, type Bear, footOf, type Lying, lyingIn, massOf } from '../convert/bears';
import { doorsOver, type Drawer, type Leaf, motionOf, posed } from '../convert/clash';
import type { V3 } from '../convert/remesh';
import { ribOf, type SagAsk, sagOf } from '../convert/sag';
import { type Acts, boundOf, foldedAt, foldingOf } from '../convert/slides';
import { G, type Hook, hooksOf, type Mass, type Tip, tipOf } from '../convert/tip';
import type { Seen } from '../convert/unmake';
import type { Model } from './checkjob';
import { matMark } from './loadworld';
import type { FurnView } from './furnview';
import type { PlateList } from './protocol';

/** 넣은 값. null은 넣지 않은 것 */
export interface BearValues {
  /** 고르게 놓은 하중(kg/m²), 폭의 몇 분의 1까지, 오래 두어 더 처지는 곱 */
  load: number | null;
  least: number | null;
  creep: number;
  /** 물린 끝을 완전히 물린 것으로 */
  fixed: boolean;
  /** 서랍마다의 물건(kg), 누르는 힘(N), 벽에 거는 높이(mm, 바닥에서) */
  pull: number | null;
  push: number | null;
  high: number | null;
  /** 619차: 벽에 건 장의 위 끝에서 걸이까지(mm) */
  hook?: number | null;
  /** 쓰는 두께들과, 없을 때 두께를 올려 보는 걸음 · 폭을 줄여 보는 걸음(mm) */
  sizes: readonly number[];
  steps: readonly [thick: number, wide: number];
}
export interface BearAsk {
  /** 재질의 지문 → 결을 따라간 탄성 계수, 결에 직각인 것(N/mm²), 밀도(kg/m³) */
  e: ReadonlyMap<string, string>;
  x: ReadonlyMap<string, string>;
  d: ReadonlyMap<string, string>;
  /** 철물의 무게(kg): 모르면 null. k: solids의 번호 */
  iron: (k: number) => number | null;
  /** 판마다 따로 넣은 무게(kg): aparts의 차례 */
  own: (i: number) => number | null;
  /** 619차: 판마다 한 자리에 몰린 무게(kg)와 왼쪽 끝에서의 자리(mm, 가운데면 null): aparts의 차례 */
  spot?: (i: number) => { kg: number; at: number | null } | null;
  /** 결이 짧은 쪽을 따라가는 줄인가 */
  crossed: (row: number) => boolean;
}
export type Lack = 'load' | 'e' | 'hole' | 'free';
export interface Sagged {
  k: number;
  /** model.units의 몇째 */
  unit: number;
  lying: Lying;
  lack?: Lack;
  /** 처짐 · 다른 끝으로 본 처짐(null이면 물릴 끝이 없다) · 폭 · 놓은 무게(kg) */
  sag: number;
  other: number | null;
  span: number;
  kg: number;
  /** 619차: 그 가운데 한 자리에 몰린 무게와 왼쪽 끝에서의 자리 */
  spot?: { kg: number; x: number };
  /** 제 무게까지 넣었나 */
  self: boolean;
  /** 정사각형이라 결을 더 처지는 쪽으로 보았다 */
  even?: true;
  /** 처짐이 봐주는 만큼의 몇 배인가. 한계가 없으면 null */
  ratio: number | null;
  fixes: { thick?: [t: number, sag: number]; wide?: [w: number, sag: number]; mid?: number };
}
export type Pose = 'shut' | 'doors' | 'one' | 'drawers' | 'all';
export interface Tipped {
  unit: number;
  /** 벽에 걸렸거나 다른 것 위에 있어 보지 않음, 발을 찾지 못함, 밀도를 모름 */
  lack?: 'hung' | 'foot' | 'dense';
  kg: number;
  /** 무게를 몰라 넣지 않은 철물의 수 */
  bare: number;
  /** 닫은 채로 무게중심에서 앞의 축까지 뒤로 */
  back: number;
  high: number;
  poses: { pose: Pose; plain: Tip; pushed: Tip | null; moved: { own: number[]; go: (q: Float64Array) => Float64Array }[] }[];
  /** 619차: 벽에 건 장이면 자세마다 두 걸이의 힘과, 놓은 물건의 무게(하중을 넣지 않은 판이 있으면 null) */
  hung?: { pose: Pose; plain: [Hook, Hook]; pushed: [Hook, Hook] | null; /** 631차: 그 자세의 무게들과 누르는 힘(그 가구의 틀) */ loads: Mass[]; push: { n: number; at: V3 } | null }[];
  goods?: number | null;
  /** 631차: 밀도를 몰라 넣지 않은 판의 수(hangs를 주었을 때만) */
  vague?: number;
}
const real = (m: ReadonlyMap<string, string>, key: string): number | null => { const v = Number(m.get(key)); return v > 0 ? v : null; };

/** 처짐의 물음 하나: 두께와 폭의 배수를 바꾸고(넓이마다의 하중은 그대로), 물린 것으로 보고, 가운데를 받친다 */
interface Turn { t: number; f: number; fixed: boolean; mid: number | null }
function askOf(x: Lying, e: readonly [number, number], dense: number | null, kg: number, { t, f, fixed, mid }: Turn, spot?: Sagged['spot']): SagAsk {
  const [L, D, T] = x.size;
  // 폭을 줄여도 끝의 받침은 끝에서 그만큼 안쪽이다
  const go = (edge: Bear['edge'], v: number): number => (edge === 'left' ? v : edge === 'right' ? L * f - (L - v) : v * f);
  const holds = x.bears.map(({ hold, why, edge }) => ({ ...hold, x0: go(edge, hold.x0), x1: go(edge, hold.x1), ...(fixed && why !== 'rest' && why !== 'near' ? { fixed: true as const } : {}) }));
  const rib = (b: Band): number => ribOf({ e: e[0], wide: D, t }, { e: e[0], wide: b.wide, tall: b.tall }, Math.max(0, b.off - (t - T) / 2));
  return {
    size: [L * f, D, t], e, q: ((kg / (L * D)) * G) + (dense ? dense * 1e-9 * t * G : 0),
    holds: [...holds, ...(mid === null ? [] : [{ x0: mid * f, x1: mid * f, y0: 0, y1: D, loose: true as const }])],
    ribs: x.bands.map((b) => ({ y: b.y, x0: b.x0 * f, x1: b.x1 * f, ei: rib(b) })), ...(spot ? { spots: [{ x: spot.x * f, y: D / 2, n: spot.kg * G }] } : {}),
  };
}
/** 가장 처진 자리를 사이에 둔 두 받침. 한쪽에만 있으면 내민 끝이라 두 배로 본다 */
export function spanOf(size: readonly number[], bears: readonly Pick<Bear, 'hold'>[], [mx, my]: readonly [number, number]): { span: number; mid: number } {
  const [L, D] = size as [number, number];
  const side = (l: readonly (readonly [number, number])[], at: number, long: number): { span: number; mid: number } => {
    const lo = l.reduce((m, [, b]) => (b <= at + 1e-6 ? Math.max(m, b) : m), -Infinity);
    const hi = l.reduce((m, [a]) => (a >= at - 1e-6 ? Math.min(m, a) : m), Infinity);
    if (Number.isFinite(lo) && Number.isFinite(hi)) return { span: hi - lo, mid: (lo + hi) / 2 };
    return { span: Number.isFinite(lo) ? 2 * (long - lo) : Number.isFinite(hi) ? 2 * hi : Infinity, mid: NaN };
  };
  const along = side(bears.filter(({ hold: h }) => h.x1 - h.x0 < 0.5 * L).map(({ hold: h }) => [h.x0, h.x1]), mx, L);
  const deep = side(bears.filter(({ hold: h }) => h.x1 - h.x0 >= 0.5 * L).map(({ hold: h }) => [h.y0, h.y1]), my, D);
  // 앞뒤로도 받쳤으면 짧은 쪽이 폭이다. 뒤만 받친 것은 가로가 폭이다
  return Number.isFinite(deep.mid) && deep.span < along.span ? { span: deep.span, mid: NaN } : { span: along.span < Infinity ? along.span : deep.span, mid: along.mid };
}

/** 물건을 싣지 않는 윗판으로 볼 위 끝에서의 거리이자 물건의 높이로 보는 것, 뒤판으로 볼 가장 두꺼운 것(mm) */
export const LID = 60;
const THIN = 40;
/** 631차: 선반이나 밑판에서 물건을 놓을 깊이(앞 끝에서). 뒤의 절반에 선 넓은 판(들어온 뒤판)이 있으면 그 앞면까지다. 없으면 온 깊이. 632차: 「걸이의 힘」도 이것으로 본다(전에는 뒤판 뒤의 빈틈까지 든 온 깊이의 가운데였다) */
export function roomOn({ lo, size }: Pick<Lying, 'lo' | 'size'>, boards: readonly Seen[]): number {
  const [x0, x1, top, back] = [lo[0], lo[0] + size[0], lo[2] + size[2], lo[1] + size[1]];
  const up = boards.filter((s) => s.hi[1] - s.lo[1] <= THIN && s.lo[1] > lo[1] + size[1] / 2 && s.lo[1] < back && s.lo[2] < top + LID && s.hi[2] > top + LID);
  const over = (s: Seen): number => Math.max(0, Math.min(s.hi[0], x1) - Math.max(s.lo[0], x0));
  // 이은 뒤판은 같은 면의 것을 더한다
  return up.reduce((m, s) => (up.reduce((w, q) => (Math.abs(q.lo[1] - s.lo[1]) < 1 ? w + over(q) : w), 0) > 0.6 * size[0] ? Math.min(m, s.lo[1] - lo[1]) : m), size[1]);
}

export function* sagAll(model: Model, list: PlateList, furn: Pick<FurnView, 'aparts'>, ask: BearAsk, v: BearValues): Generator<void, Sagged[]> {
  const out: Sagged[] = [];
  const known = new Map<string, Pick<Sagged, 'sag' | 'other' | 'span' | 'ratio' | 'fixes'> | null>();
  const pieceOf = (k: number): { row: number; nth: number } => furn.aparts[model.aparts[k]![0]!]!;
  const joins = new Map<string, { groove: boolean; pins: boolean }>();
  for (const j of list.joins ?? []) { const [a, b] = [j.a, j.b].map((p) => p.join(' ')); const had = { groove: j.kind === 'groove', pins: j.pairs.some((p) => p.what === 'fit' || p.what === 'screw' || p.what === 'size') || !!j.tenons?.length || !!j.doves?.length }; for (const key of [`${a}|${b}`, `${b}|${a}`]) { const was = joins.get(key); joins.set(key, { groove: had.groove || !!was?.groove, pins: had.pins || !!was?.pins }); } }
  const joined = (a: number, b: number): { groove: boolean; pins: boolean } => { const [p, q] = [pieceOf(a), pieceOf(b)]; return joins.get(`${p.row} ${p.nth}|${q.row} ${q.nth}`) ?? { groove: false, pins: false }; };
  for (const [unit, { ask: { own, hard }, sight, fronts }] of model.units.entries()) {
    const floor = [...own, ...hard].reduce((m, i) => Math.min(m, sight.of(i).lo[2]), Infinity);
    for (const lying of yield* lyingIn(sight, own, hard, fronts, floor, joined)) {
      const { k, size, drawer } = lying;
      const [L, D, T] = size;
      const { row } = pieceOf(k);
      const r = list.rows[row]!;
      const mark = matMark(r.mats);
      const area = (L * D) / 1e6;
      const given = ask.own(model.aparts[k]![0]!);
      const heap = ask.spot?.(model.aparts[k]![0]!) ?? null;
      const spot = heap ? { kg: heap.kg, x: Math.max(0, Math.min(L, heap.at ?? L / 2)) } : undefined;
      const kg = given ?? (drawer >= 0 && v.pull !== null ? v.pull : v.load === null ? (spot ? 0 : null) : v.load * area);
      const base = { k, unit, lying, sag: 0, other: null, span: 0, kg: kg === null ? 0 : kg + (spot?.kg ?? 0), ...(spot ? { spot } : {}), self: false, ratio: null, fixes: {} };
      const e = real(ask.e, mark);
      const lack: Lack | null = kg === null ? 'load' : e === null ? 'e' : lying.full < 0.85 ? 'hole' : null;
      if (lack) { out.push({ ...base, lack }); continue; }
      const across = real(ask.x, mark) ?? e!;
      // 결은 긴 쪽을 따라간다
      const grainX = (Math.abs(r.size[0] - L) <= Math.abs(r.size[0] - D)) !== ask.crossed(row);
      // 정사각형은 크기로 결의 쪽을 알 수 없다: 두 쪽을 다 셈해 더 처지는 쪽으로
      const even = Math.abs(L - D) < 0.5 && across !== e;
      let both: [number, number] = grainX || even ? [e!, across] : [across, e!];
      const dense = real(ask.d, mark);
      const key = JSON.stringify([size.map((x) => x.toFixed(1)), both, dense, kg!.toFixed(3), spot ? [spot.kg, spot.x.toFixed(1)] : 0, lying.bears.map(({ why, hold: h }) => [why, ...[h.x0, h.x1, h.y0, h.y1].map((x) => x.toFixed(1)), h.loose]), lying.bands.map((b) => [b.y, b.x0, b.x1, b.wide, b.tall, b.off].map((x) => x.toFixed(1)))]);
      let got = known.get(key);
      if (got === undefined) {
        const per = (t: Turn): { sag: number; span: number; mid: number } | null => { const a = askOf(lying, both, dense, kg!, t, spot); const s = sagOf(a); if (!s) return null; const holds = a.holds.map((hold) => ({ hold })); return { sag: s.most * v.creep, ...spanOf(a.size, holds, s.at) }; };
        const plain: Turn = { t: T, f: 1, fixed: v.fixed, mid: null };
        let now = per(plain);
        if (even && now) { const had = both; both = [across, e!]; const turned = per(plain); if (turned && turned.sag > now.sag) now = turned; else both = had; }
        yield;
        if (!now) got = null;
        else {
          const over = (x: { sag: number; span: number } | null): number => (x && v.least ? (x.sag * v.least) / x.span : Infinity);
          const held = lying.bears.some((b) => b.why !== 'rest' && b.why !== 'near');
          const other = held ? (per({ ...plain, fixed: !v.fixed })?.sag ?? null) : null;
          const fixes: Sagged['fixes'] = {};
          const ratio = v.least ? over(now) : null;
          if (ratio !== null && ratio > 1) {
            // 두께: 두꺼울수록 덜 처지므로 반씩 좁힌다
            const [step, narrow] = v.steps;
            const some = v.sizes.filter((x) => x > T + 0.05).sort((a, b) => a - b);
            const thick = some.length ? some : Array.from({ length: Math.ceil((3 * T) / step) }, (_, i) => step * (Math.floor(T / step + 1e-6) + 1 + i));
            const t = yield* firstOf(thick.length, (i) => over(per({ ...plain, t: thick[i]! })) <= 1);
            if (t >= 0) fixes.thick = [thick[t]!, per({ ...plain, t: thick[t]! })!.sag];
            // 폭: 걸음마다 좁힌 것 가운데 한계에 드는 가장 넓은 것
            const wides = Array.from({ length: Math.max(0, Math.floor((0.7 * L) / narrow)) }, (_, i) => narrow * (Math.ceil(L / narrow - 1e-6) - 1 - i)).filter((x) => x > 0);
            const w = yield* firstOf(wides.length, (i) => over(per({ ...plain, f: wides[i]! / L })) <= 1);
            if (w >= 0) fixes.wide = [wides[w]!, per({ ...plain, f: wides[w]! / L })!.sag];
            if (Number.isFinite(now.mid)) { const m = per({ ...plain, mid: now.mid }); if (m) fixes.mid = m.sag; }
          }
          got = { sag: now.sag, other, span: now.span, ratio, fixes };
        }
        known.set(key, got);
        yield;
      }
      out.push(got ? { ...base, ...got, self: dense !== null, ...(even ? { even } : {}) } : { ...base, lack: 'free' });
    }
  }
  return out;
}
/** 앞은 아니고 뒤는 맞는 목록에서 처음 맞는 것. 없으면 −1 */
function* firstOf(n: number, ok: (i: number) => boolean): Generator<void, number> {
  if (!n || !ok(n - 1)) return -1;
  let [lo, hi] = [-1, n - 1];
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (ok(mid)) hi = mid; else lo = mid; yield; }
  return hi;
}

/** 넘어짐. acts: 가구마다의 문의 여는 법(model.units의 차례) */
export function* tipAll(model: Model, list: PlateList, furn: Pick<FurnView, 'aparts'>, ask: BearAsk, v: BearValues, acts: readonly Acts[], /** 619차: 건 장에 놓은 물건을 셀 판들 */ sagged: readonly Sagged[] = [], /** 631차: 벽에 거는 가구(model.units의 몇째)를 사람이 정했다. 이것만 보고, 밀도를 모르는 판은 세기만 한다(hangjob.ts) */ hangs?: ReadonlySet<number>): Generator<void, Tipped[]> {
  const out: Tipped[] = [];
  const low = (unit: number): number => { const { ask: { own, hard }, sight } = model.units[unit]!; return [...own, ...hard].reduce((m, i) => Math.min(m, sight.of(i).lo[2]), Infinity); };
  const ground = model.units.reduce((m, _, i) => Math.min(m, low(i)), Infinity);
  for (const [unit, { ask: { own, hard }, sight, fronts }] of model.units.entries()) {
    if (hangs && !hangs.has(unit)) continue;
    const floor = low(unit);
    const all = [...own, ...hard];
    const none = { unit, kg: 0, bare: 0, back: 0, high: 0, poses: [] };
    const hung = hangs ? true : floor > ground + 200;
    if (hung && v.hook == null) { out.push({ ...none, lack: 'hung' }); continue; }
    const moving = new Set([...fronts.leaves, ...fronts.drawers].flatMap((x) => [...x.own, ...x.along]));
    const foot = footOf(sight, all.filter((i) => !moving.has(i)), floor);
    if (!foot.length && !hung) { out.push({ ...none, lack: 'foot' }); continue; }
    let bare = 0;
    let [blind, vague] = [false, 0];
    const mass = new Map<number, Mass>();
    for (const i of all) {
      const { volume, at } = massOf(sight.of(i).q);
      const s = model.solids[i]!;
      yield;
      if (!s.board) { const kg = ask.iron(i); if (kg === null) bare++; else mass.set(i, { kg, at }); continue; }
      const dense = real(ask.d, matMark(list.rows[furn.aparts[model.aparts[i]![0]!]!.row]!.mats));
      if (dense === null) { if (hangs) { vague++; continue; } blind = true; break; }
      mass.set(i, { kg: volume * 1e-9 * dense, at });
    }
    if (blind) { out.push({ ...none, lack: 'dense' }); continue; }
    const top = all.reduce((m, i) => Math.max(m, sight.of(i).hi[2]), floor) - floor;
    const high = v.high ?? top;
    type Move = Tipped['poses'][number]['moved'][number];
    // ── 자세 ──
    const { swings, folds } = acts[unit]!;
    const opened = new Map<Leaf, Move>();
    for (const { leaf, sides } of swings) { const m = motionOf(sight, leaf, sides[0]!); opened.set(leaf, { own: [...leaf.own, ...leaf.along], go: (q) => posed(q, m, 90) }); }
    for (const { runs } of folds) { const f = foldingOf(sight, runs[0]!, fronts.joints); /* 620차: 폭이 1 mm만 달라도 90°까지 접히지 않는다. 전에는 그런 문의 둘째 짝을 닫힌 채로 세어 덜 넘어간다고 했다 */ for (const o of foldedAt(f, boundOf(f, 90) ?? 90)) opened.set(o.leaf, { own: [...o.leaf.own, ...o.leaf.along], go: o.go! }); }
    const out_ = (d: Drawer): Move => ({ own: [...d.own, ...d.along], go: (q) => q.map((x, i) => (i % 3 === 1 ? x - (d.hi[1] - d.lo[1]) : x)) });
    const heavy = (d: Drawer): number => [...d.own, ...d.along].reduce((s, i) => s + (mass.get(i)?.kg ?? 0), 0) * (d.hi[1] - d.lo[1]);
    const [first] = [...fronts.drawers].sort((a, b) => heavy(b) - heavy(a));
    const doors = [...opened.values()];
    const over = (l: readonly Drawer[]): Move[] => [...new Set(l.flatMap((d) => doorsOver(d, fronts.leaves)))].flatMap((x) => opened.get(x) ?? []);
    const poses: [Pose, Move[], Drawer[]][] = [
      ['shut', [], []], ...(doors.length ? [['doors', doors, []] as [Pose, Move[], Drawer[]]] : []),
      ...(first ? [['one', over([first]), [first]] as [Pose, Move[], Drawer[]]] : []), ...(fronts.drawers.length > 1 ? [['drawers', over(fronts.drawers), fronts.drawers] as [Pose, Move[], Drawer[]]] : []),
      ...(first && doors.length > over(fronts.drawers).length ? [['all', doors, fronts.drawers] as [Pose, Move[], Drawer[]]] : []),
    ];
    const told: Tipped['poses'] = [];
    // ── 619차: 벽에 건 장 ──
    const shelves = hung ? sagged.filter((x) => x.unit === unit && x.lying.drawer < 0) : [];
    const upright = shelves.length ? own.filter((i) => !moving.has(i) && model.solids[i]!.board).map((i) => sight.of(i)) : [];
    const goods: Mass[] = shelves.map((x) => ({ ...x, D: roomOn(x.lying, upright) })).flatMap(({ lying: { lo: [x, y, z], size: [L, , T] }, D, kg, spot }) => [{ kg: kg - (spot?.kg ?? 0), at: [x + L / 2, y + D / 2, z + T] as V3 }, ...(spot ? [{ kg: spot.kg, at: [x + spot.x, y + D / 2, z + T] as V3 }] : [])]).filter((m) => m.kg > 0);
    const hooks: NonNullable<Tipped['hung']> = [];
    const all_ = all.map((i) => sight.of(i));
    const wall = all_.reduce((m, s) => Math.max(m, s.hi[1]), -Infinity);
    /** 두 끝의 세운 판의 가운데. 없으면 장의 두 끝 */
    const posts = own.map((i) => sight.of(i)).filter((s) => s.hi[0] - s.lo[0] < 50 && s.hi[2] - s.lo[2] > 0.6 * top && s.hi[1] - s.lo[1] > 60).map((s) => (s.lo[0] + s.hi[0]) / 2);
    const mids: [number, number] = posts.length > 1 ? [posts.reduce((m, x) => Math.min(m, x)), posts.reduce((m, x) => Math.max(m, x))] : [all_.reduce((m, s) => Math.min(m, s.lo[0]), Infinity), all_.reduce((m, s) => Math.max(m, s.hi[0]), -Infinity)];
    const arm = top - (v.hook ?? 0);
    if (hung && !(arm > 0)) { out.push({ ...none, lack: 'hung' }); continue; }
    for (const [pose, leaves, drawers] of poses) {
      const moves = [...leaves, ...drawers.map(out_)];
      const at = new Map(moves.flatMap((m) => m.own.map((i) => [i, m.go] as const)));
      const go = (i: number, p: V3): V3 => { const f = at.get(i); return f ? ([...f(Float64Array.from(p))] as V3) : p; };
      const loads: Mass[] = [...mass].map(([i, m]) => ({ kg: m.kg, at: go(i, m.at) }));
      // 서랍의 물건은 통의 가운데에 있다
      if (v.pull) for (const d of fronts.drawers) { const mid = [0, 1, 2].map((c) => (d.lo[c]! + d.hi[c]!) / 2) as V3; loads.push({ kg: v.pull, at: go(d.own[0]!, mid) }); }
      const plain = hung ? null : tipOf(foot, loads, null, high);
      if (!plain && !hung) break;
      // 누르는 자리: 연 문이나 뺀 서랍의 가장 앞
      let tip: V3 | null = null;
      for (const m of moves) for (const i of m.own) { const q = m.go(sight.of(i).q); for (let k = 0; k < q.length; k += 3) if (!tip || q[k + 1]! < tip[1]) tip = [q[k]!, q[k + 1]!, q[k + 2]!]; }
      const force = v.push && tip ? { n: v.push, at: tip } : null;
      if (plain) told.push({ pose, plain, pushed: force && tipOf(foot, loads, force, high), moved: moves });
      else hooks.push({ pose, plain: hooksOf([...loads, ...goods], null, mids, arm, wall), pushed: force && hooksOf([...loads, ...goods], force, mids, arm, wall), loads: [...loads, ...goods], push: force });
      yield;
    }
    if (hung) { out.push({ ...none, kg: [...mass.values()].reduce((s, m) => s + m.kg, 0), bare, high: arm, hung: hooks, goods: shelves.some((x) => x.lack === 'load') ? null : goods.reduce((s, m) => s + m.kg, 0) + (v.pull ?? 0) * fronts.drawers.length, ...(vague ? { vague } : {}) }); continue; }
    if (!told.length) { out.push({ ...none, lack: 'foot' }); continue; }
    const kg = [...mass.values()].reduce((s, m) => s + m.kg, 0) + (v.pull ?? 0) * fronts.drawers.length;
    out.push({ unit, kg, bare, back: kg ? (told[0]!.plain.hold - told[0]!.plain.over) / (kg * G) : 0, high, poses: told });
  }
  return out;
}
