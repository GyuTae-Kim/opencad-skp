/**
 * 625차: 서랍의 상자가 레일에 맞는지와, 레일이 지는 힘의 셈(DOM 없음) — 서랍마다 상자의 크기와 안치수, 무게, 장의 속 폭과 깊이, 들어가는 가장 긴 레일, 상자의 폭이 얼마나 다른지, 실은 채 다 뺐을 때의 힘, 바닥판의 처짐을 내고 사람이 넣은 표와 견준다. 화면은 railview.ts, 종이는 railpaper.ts, 기억은 railstore.ts다. 서랍을 알아보는 것은 convert/clash.ts, 처짐은 bearjob.ts의 것이다.
 * 전에는 레일의 길이를 앞판까지의 깊이로 고르고, 상자의 폭을 손으로 빼고, 실을 무게는 어림했다.
 *
 * - 값은 사람이 넣은 것만 쓴다: 레일의 표, 재질의 밀도, 실을 물건의 무게. 비어 있으면 그 견줌을 하지 않고 무엇이 없는지 준다(lack). 표에 없는 길이는 사이 값으로 짐작하지 않는다
 * - 속 폭: 상자가 지나는 높이와 깊이의 몇 자리에서 상자의 왼쪽과 오른쪽으로 줄을 그어 처음 만나는 몸통까지. 가장 좁은 자리의 것이다(앞 틀이 있으면 틀)
 * - 레일이 들어갈 깊이: 양옆의 몸통의 앞 끝부터(상자의 옆판이 더 뒤에서 시작하면 거기부터: 장 안에 드는 앞판) 뒤판이나 옆판의 뒤 끝까지. 앞판까지가 아니다
 * - 안치수: 바닥판의 윗면에서 옆판의 위 끝까지, 앞뒤와 양옆의 판 사이. 물건의 무게는 거기에 밀도를 곱하거나 직접 넣은 것이다
 * - 무게는 상자와 앞판, 앞판에 단 손잡이의 합이다. 레일의 무게는 넣지 않는다
 * - 레일 하나가 지는 힘: 무게중심에서 두 레일까지의 거리로 나눈다. 다 뺐을 때 레일의 앞 끝을 누르는 힘은 레일의 앞 끝과 뒤 끝에서 받친 것으로 본다: 나사가 그보다 안쪽이면 더 크다
 * - 상자보다 아주 큰 앞판은 clash.ts가 문짝으로 본다. 경첩도 컵 자리도 없고, 뒤에 서랍이 하나뿐이고, 그 상자에 닿을 만큼 가까우면 여기서는 그 서랍의 앞판으로 보고, 문일 수도 있다고 말한다
 * - 비스듬히 놓이거나 기울여 놓은 서랍은 폭과 깊이를 잴 축이 달라 셈하지 않고 그렇게 말한다(tilt)
 * - 빼 둔 채 그린 서랍은 앞판이 몸통에 닿을 때까지 밀어 넣은 자리에서 본다
 * - 안전하다고 보증하지 않는다. 화면과 종이에 그렇게 적는다
 * - 일의 양: 서랍마다 그 둘레의 부품의 삼각형 수 × 줄의 수(서른 남짓)
 */
import { massOf } from '../convert/bears';
import { doorsOver, type Drawer, type Hit, motionOf, type Open, pullOf, type Sight } from '../convert/clash';
import type { V3 } from '../convert/remesh';
import { actsOf } from '../convert/slides';
import { G } from '../convert/tip';
import { runsAt, type Seen } from '../convert/unmake';
import { sagAll } from './bearjob';
import type { Model, Way } from './checkjob';
import type { FurnView } from './furnview';
import { boardOf } from './holejob';
import { matMark } from './loadworld';
import type { PlateList } from './protocol';
import type { N, Rail, RailBook } from './railstore';

const [X, Y, Z] = [0, 1, 2] as const;
const EPS = 0.05;
/** 그린 레일을 표의 길이로 볼 차이, 앞판이 이보다 떠 있으면 빼 둔 것으로 볼 거리, 레일로 볼 가장 짧은 철물, 한 판으로 볼 틈(mm) */
const [NEAR, AJAR, LEAST, SEAM] = [3, 5, 150, 3];
/** 문을 이만큼 열고 서랍을 빼 본다(도. 화면에 적는다) */
export const OPEN = 90;

export type Lack = 'tilt' | 'dense' | 'odd' | 'wall' | 'room' | 'goods' | 'table';
export type Flag = 'heavy' | 'none' | 'length' | 'wide' | 'narrow' | 'off' | 'back' | 'low' | 'block' | 'sag';
export interface Pulled {
  key: string;
  unit: number;
  d: Drawer;
  /** 덧댄 앞판(solids의 번호). 없으면 통의 앞이 앞판이다. guess: 상자보다 아주 큰 판이라 경첩을 그리지 않은 문일 수도 있다 */
  front: number[];
  guess: boolean;
  /** 상자의 바깥: 폭 · 앞뒤 · 높이 */
  box: V3;
  /** 상자의 안: 폭 · 앞뒤 · 높이. 바닥판을 찾지 못하면 null */
  room: V3 | null;
  /** 서랍의 무게(kg)와, 그 가운데 손잡이. 무게를 모르는 손잡이의 수, 밀도가 없는 재질의 지문들 */
  self: number | null;
  grip: number;
  bare: number;
  blank: string[];
  /** 실은 물건의 무게 */
  goods: number | null;
  /** 장의 속 폭과, 상자에서 왼쪽 · 오른쪽 몸통까지 */
  open: number | null;
  gaps: [left: number, right: number] | null;
  /** 레일이 들어갈 깊이와, 닫았을 때 상자의 뒤에 남는 거리. ajar: 빼 둔 채 그린 거리 */
  depth: number | null;
  behind: number | null;
  ajar: number;
  /** 모형에 그린 레일의 길이(없으면 null) */
  drawn: number | null;
  /** 견준 레일: 그린 것과 길이가 맞는 줄이거나 들어가는 가장 긴 것. longest: 들어가는 가장 긴 것, holds: 그 가운데 견디는 가장 긴 것 */
  rail: Rail | null;
  longest: Rail | null;
  holds: Rail | null;
  /** 레일에 맞는 상자의 바깥 폭과, 지금 상자가 그보다 좁은 만큼(넓으면 음수) */
  width: number | null;
  spare: number | null;
  /** 표의 하중과 견준 무게 */
  load: number | null;
  /** 왼쪽 · 오른쪽 레일이 지는 힘(N), 다 뺐을 때 레일의 앞 끝을 누르는 힘과 뒤 끝을 드는 힘(더 무거운 쪽 레일 하나) */
  forces: [left: number, right: number] | null;
  press: { front: number; back: number } | null;
  sag: { mm: number; ratio: number | null } | null;
  /** 바닥판을 받치는 법: 홈에 끼움, 밑에 댐 */
  under: 'slot' | 'hung' | null;
  hit: Hit | null;
  lacks: Lack[];
  flags: Flag[];
}
export interface RailAsk {
  /** 재질의 지문 → 밀도(kg/m³), 결을 따라간 탄성 계수와 직각인 것(N/mm²) */
  d: ReadonlyMap<string, string>;
  e: ReadonlyMap<string, string>;
  x: ReadonlyMap<string, string>;
  /** 철물의 무게(kg): 모르면 null. k: solids의 번호 */
  iron: (k: number) => number | null;
  way: (key: string) => Way;
  /** 서랍마다 직접 넣은 물건의 무게와 고른 레일의 이름(모두에 쓰는 것까지 본 것. 없으면 null) */
  goods: (key: string) => N;
  name: (key: string) => string | null;
  /** 실을 물건의 밀도(kg/L) */
  dense: N;
  crossed: (row: number) => boolean;
  book: RailBook;
}

const wide = (s: Pick<Seen, 'lo' | 'hi'>, c: 0 | 1 | 2): number => s.hi[c] - s.lo[c];
/** 누운 판인가: 높이가 가장 얇다 */
const lying = (s: Pick<Seen, 'lo' | 'hi'>): boolean => wide(s, Z) < Math.min(wide(s, X), wide(s, Y));
const min = (l: readonly number[]): number => l.reduce((m, v) => Math.min(m, v), Infinity);
const max = (l: readonly number[]): number => l.reduce((m, v) => Math.max(m, v), -Infinity);
/** 줄 하나(축 a, 다른 두 축의 자리 p · q)가 지나는 살의 구간들. 부품마다 따로 셈해 잇는다 */
function along(l: readonly Seen[], a: 0 | 1 | 2, p: number, q: number): [number, number][] {
  const [b, c] = a === X ? ([Y, Z] as const) : a === Y ? ([X, Z] as const) : ([X, Y] as const);
  const out: [number, number][] = [];
  for (const s of l) {
    if (p <= s.lo[b] || p >= s.hi[b] || q <= s.lo[c] || q >= s.hi[c]) continue;
    const r = runsAt(s.q, Array.from({ length: s.q.length / 9 }, (_, i) => 9 * i), a, b, c, p, q);
    // 줄이 삼각형의 변 위를 지나 한 번만 만난 것은 살이 아니다
    for (let i = 0; i + 1 < r.length; i += 2) if (r[i + 1]! - r[i]! > 0.01) out.push([r[i]!, r[i + 1]!]);
  }
  out.sort((m, n) => m[0] - n[0]);
  return out.reduce<[number, number][]>((m, r) => { const last = m.at(-1); if (last && r[0] <= last[1] + SEAM) last[1] = Math.max(last[1], r[1]); else m.push([...r]); return m; }, []);
}
/** 사이를 고르게 나눈 자리들. 두 끝과 한가운데는 꼭 삼각형의 변 위일 수 있어 비킨다 */
const spots = (lo: number, hi: number, n: number): number[] => Array.from({ length: n }, (_, k) => lo + (hi - lo) * ((k + 0.47) / n));

/**
 * 서랍을 앞판과 상자로 나눈다. 앞판은 두 옆판의 앞 끝보다 앞에 선 얇은 판들이다(유리를 끼운 틀이면 여럿). 그 가운데 옆판에 바로 붙은 한 겹이 옆판 사이의 폭보다 넓지 않으면 통의 앞이라 상자의 것이다
 */
export function splitFront(sight: Pick<Sight, 'of'>, own: readonly number[]): { front: number[]; box: number[] } {
  const S = (i: number): Seen => sight.of(i);
  const deep = max(own.map((i) => wide(S(i), Y)));
  const cheeks = own.filter((i) => { const s = S(i); return wide(s, X) <= 60 && wide(s, X) < 0.5 * wide(s, Y) && wide(s, Y) > 0.5 * deep; }).map(S);
  if (!cheeks.length) return { front: [], box: [...own] };
  const nose = min(cheeks.map((s) => s.lo[Y]));
  const [x0, x1] = [min(cheeks.map((s) => s.lo[X])), max(cheeks.map((s) => s.hi[X]))];
  const fore = own.filter((i) => { const s = S(i); return wide(s, Y) <= 60 && wide(s, Y) < Math.max(wide(s, X), wide(s, Z)) && !lying(s) && s.hi[Y] <= nose + 0.5; }).sort((p, q) => S(p).lo[Y] - S(q).lo[Y]);
  /** 앞뒤로 겹치지 않는 겹들 */
  const layers: number[][] = [];
  for (const i of fore) { const last = layers.at(-1); if (last && S(i).lo[Y] < max(last.map((k) => S(k).hi[Y])) - 0.5) last.push(i); else layers.push([i]); }
  const back = layers.at(-1);
  if (back && max(back.map((i) => S(i).hi[Y])) > nose - 1 && min(back.map((i) => S(i).lo[X])) > x0 - 2 && max(back.map((i) => S(i).hi[X])) < x1 + 2) layers.pop();
  const front = layers.flat();
  return { front, box: own.filter((i) => !front.includes(i)) };
}

export function* railsOf(model: Model, list: PlateList, furn: Pick<FurnView, 'aparts' | 'idOf'>, ask: RailAsk): Generator<void, Pulled[]> {
  const out: Pulled[] = [];
  const { book } = ask;
  const rowOf = (k: number): number => furn.aparts[model.aparts[k]![0]!]!.row;
  const doorOf = new Map(model.doors.map((x) => [x.leaf, x]));
  const names = new Map<string, number>();
  /** 물건을 실은 바닥판: aparts의 차례 → 무게 */
  const laden = new Map<number, { kg: number; x: Pulled }>();
  /** 앞판까지 든 서랍으로 고친 가구들: 바닥판은 앞판의 홈에도 받친다 */
  const units: Model['units'] = [];
  for (const [unit, { ask: { own, hard }, sight, fronts }] of model.units.entries()) {
    const S = (i: number): Seen => sight.of(i);
    const moving = new Set([...fronts.leaves, ...fronts.drawers].flatMap((x) => [...x.own, ...x.along]));
    const body = own.filter((i) => !moving.has(i));
    const acts = actsOf(fronts, (x) => ask.way(doorOf.get(x)!.key));
    /** 서랍 하나만 막은, 경첩이 없는 판 → 그 서랍의 앞판 */
    const lids = new Map<Drawer, (typeof fronts.leaves)[number]>();
    /** 통의 앞 끝. 앞판의 홈에 든 바닥판은 빼고 */
    const nose = (d: Drawer): number => min(d.own.map(S).filter((s) => !lying(s)).map((s) => s.lo[Y]));
    for (const x of fronts.leaves) {
      // 하나만 빼 둔 앞판은 앞뒤로 어긋나 미닫이로, 바닥 가까이의 낮은 앞판은 걸레받이로 보인다(still): 바로 뒤가 서랍이면 앞판이다
      if (x.irons.length || x.read || doorOf.get(x)?.tied || ask.way(doorOf.get(x)?.key ?? '')) continue;
      const held = fronts.drawers.filter((d) => Math.min(d.hi[X], x.hi[X]) - Math.max(d.lo[X], x.lo[X]) > 0.5 * wide(d, X) && Math.min(d.hi[Z], x.hi[Z]) - Math.max(d.lo[Z], x.lo[Z]) > 0.5 * wide(d, Z) && nose(d) > x.lo[Y]);
      const [d] = held;
      if (held.length === 1 && nose(d!) - x.hi[Y] <= SEAM + 1e-6 && nose(d!) > x.hi[Y] - 1 && x.lo[X] < d!.lo[X] + 5 && x.hi[X] > d!.hi[X] - 5) lids.set(d!, x);
    }
    /** 몸통에서 떨어지게 빼 둔 서랍의 앞판은 문짝으로도 보이지 않는다: 그 서랍의 바로 앞에 선 판 */
    const strays = new Map<Drawer, { own: number[]; along: number[]; lo: V3; hi: V3 }>();
    for (const d of fronts.drawers) if (!lids.has(d)) {
      const i = body.find((k) => { const s = S(k); return wide(s, Y) <= 60 && wide(s, Y) < 0.5 * Math.min(wide(s, X), wide(s, Z)) && nose(d) - s.hi[Y] <= SEAM + 1e-6 && nose(d) > s.hi[Y] - 1 && s.lo[X] < d.lo[X] + 5 && s.hi[X] > d.hi[X] - 5 && Math.min(s.hi[Z], d.hi[Z]) - Math.max(s.lo[Z], d.lo[Z]) > 0.5 * wide(d, Z); });
      if (i === undefined) continue;
      const s = S(i);
      const grips = hard.filter((k) => { const q = S(k); return !moving.has(k) && Math.abs(q.hi[Y] - s.lo[Y]) < 1 && q.lo[X] > s.lo[X] - 1 && q.hi[X] < s.hi[X] + 1 && q.lo[Z] > s.lo[Z] - 1 && q.hi[Z] < s.hi[Z] + 1; });
      strays.set(d, { own: [i], along: grips, lo: s.lo, hi: s.hi });
      body.splice(body.indexOf(i), 1);
    }
    /** 앞판으로 본 판들: 다른 서랍의 앞을 막은 문이 아니다 */
    const fronted = new Set(lids.values());
    const drawers: Drawer[] = [];
    units.push({ ...model.units[unit]!, fronts: { ...fronts, drawers, leaves: fronts.leaves.filter((x) => !fronted.has(x)) } });
    for (const seen of fronts.drawers) {
      yield;
      const lid = lids.get(seen) ?? strays.get(seen);
      const d: Drawer = lid ? { ...seen, own: [...seen.own, ...lid.own], along: [...seen.along, ...lid.along], lo: [X, Y, Z].map((c) => Math.min(seen.lo[c]!, lid.lo[c]!)) as V3, hi: [X, Y, Z].map((c) => Math.max(seen.hi[c]!, lid.hi[c]!)) as V3 } : seen;
      drawers.push(d);
      const [lacks, flags] = [new Set<Lack>(), new Set<Flag>()];
      const id = furn.idOf(model.aparts[seen.own.reduce((m, i) => Math.min(m, i), Infinity)]![0]!);
      const twin = names.get(id) ?? 0;
      names.set(id, twin + 1);
      const key = twin ? `${id}~${twin}` : id;
      const { front, box } = splitFront(sight, d.own);
      const b = box.map(S);
      const whole = d.own.map(S);
      // 폭과 앞뒤는 선 판들의 것이다: 홈에 끼운 바닥판은 앞판의 속까지 들어간다
      const upright = b.filter((s) => !lying(s));
      const [lo, hi] = [[X, Y, Z].map((c) => min((c === Z || !upright.length ? b : upright).map((s) => s.lo[c]))), [X, Y, Z].map((c) => max((c === Z || !upright.length ? b : upright).map((s) => s.hi[c])))] as [V3, V3];
      const size = [X, Y, Z].map((c) => hi[c]! - lo[c]!) as V3;
      const mid = [X, Y, Z].map((c) => (lo[c]! + hi[c]!) / 2) as V3;

      if (d.own.some((i) => { const row = model.solids[i]!.board ? rowOf(i) : -1; const r = row < 0 ? undefined : list.rows[row]; return !!r && !r.bar && !boardOf(S(i), r.size); })) {
        out.push({ key, unit, d, front, guess: lids.has(seen), box: size, room: null, self: null, grip: 0, bare: 0, blank: [], goods: null, open: null, gaps: null, depth: null, behind: null, ajar: 0, drawn: null, rail: null, longest: null, holds: null, width: null, spare: null, load: null, forces: null, press: null, sag: null, under: null, hit: null, lacks: ['tilt'], flags: [] });
        continue;
      }

      // ── 안치수 ──
      let room: V3 | null = null;
      let inner: { lo: V3; hi: V3 } | null = null;
      /** 가운데에 선 속 칸막이에 걸리지 않게 세 줄씩 본다 */
      const lanes = (c: 0 | 1): number[] => (c ? [0.283, 0.531, 0.717] : [0.297, 0.519, 0.739]).map((f) => lo[c] + f * size[c]);
      const z0 = min(lanes(X).flatMap((x) => lanes(Y).flatMap((y) => { const r = along(b, Z, x, y)[0]; return r ? [r[1]] : []; })));
      if (z0 < lo[Z] + 0.5 * size[Z]) {
        /** 양옆과 앞뒤의 판: 바깥에서 처음 만나는 살의 안쪽 끝. 낮은 앞판 위로 지나가지 않게 바닥 가까이에서 본다 */
        const span = (a: 0 | 1): [number, number] | null => { const l = lanes(a === X ? Y : X).flatMap((p) => [0.1, 0.3, 0.5].flatMap((f) => { const r = along(a === Y ? whole : b, a, p, z0 + f * (hi[Z] - z0)); return r.length > 1 ? [[r[0]![1], r.at(-1)![0]] as const] : []; })); return l.length ? [max(l.map((r) => r[0])), min(l.map((r) => r[1]))] : null; };
        const [w, v] = [span(X), span(Y)];
        /** 옆판의 위 끝: 두 옆판 가운데 낮은 쪽 */
        const rims = w && [w[0], w[1]].map((x, k) => max(b.filter((s) => wide(s, X) < 0.3 * size[X] && (k ? Math.abs(s.lo[X] - x) < 1 : Math.abs(s.hi[X] - x) < 1)).map((s) => s.hi[Z])));
        if (w && v && w[1] > w[0] && v[1] > v[0]) {
          const top = min(rims!.map((z) => (Number.isFinite(z) ? z : hi[Z])));
          inner = { lo: [w[0], v[0], z0], hi: [w[1], v[1], top] };
          room = [w[1] - w[0], v[1] - v[0], top - z0];
        }
      }
      if (!room) lacks.add('room');

      // ── 무게 ──
      const mass: { kg: number; at: V3 }[] = [];
      const blank = new Set<string>();
      let [grip, bare, odd] = [0, 0, 0];
      for (const i of d.own) {
        const row = model.solids[i]!.board ? rowOf(i) : -1;
        if (row < 0) { odd++; continue; }
        const mark = matMark(list.rows[row]!.mats);
        const dense = Number(ask.d.get(mark));
        if (!(dense > 0)) { blank.add(mark); continue; }
        const { volume, at } = massOf(S(i).q);
        mass.push({ kg: volume * 1e-9 * dense, at });
      }
      for (const i of d.along) { const kg = ask.iron(i); if (kg === null) { bare++; continue; } grip += kg; mass.push({ kg, at: massOf(S(i).q).at }); }
      if (blank.size) lacks.add('dense');
      if (odd) lacks.add('odd');
      const self = blank.size || odd ? null : mass.reduce((s, m) => s + m.kg, 0);
      const given = ask.goods(key);
      const goods = given ?? (room && ask.dense !== null ? (room[0] * room[1] * room[2] * ask.dense) / 1e6 : null);
      if (goods === null) lacks.add('goods');
      yield;

      // ── 장의 속 폭과 깊이 ──
      const near = body.filter((i) => { const s = S(i); return s.lo[Z] < hi[Z] && s.hi[Z] > lo[Z] && s.hi[Y] > lo[Y] - 1e3; });
      const walls = near.map(S);
      // 상자는 앞으로 나온다: 상자보다 앞에 선 앞 틀까지 본다
      const ys = [...new Set([...spots(lo[Y], hi[Y], 6), ...walls.flatMap((s) => (s.lo[Y] > lo[Y] - 60 && s.hi[Y] < lo[Y] + 0.3 * size[1] ? [s.lo[Y] + 0.47 * wide(s, Y)] : []))])];
      const zs = spots(lo[Z], hi[Z], 4);
      let [left, right] = [-Infinity, Infinity];
      /** 양옆의 몸통마다의 앞 끝과 뒤 끝 */
      const [starts, ends]: [number[][], number[][]] = [[[], []], [[], []]];
      for (const y of ys) for (const z of zs) {
        const r = along(walls, X, y, z);
        const p = max(r.map((v) => v[1]).filter((v) => v <= mid[X]));
        const q = min(r.map((v) => v[0]).filter((v) => v >= mid[X]));
        left = Math.max(left, p);
        right = Math.min(right, q);
        for (const [k, x] of [p, q].entries()) if (Number.isFinite(x)) for (const s of walls) if (Math.abs((k ? s.lo[X] : s.hi[X]) - x) < 0.5 && s.lo[Z] < z && s.hi[Z] > z && s.lo[Y] < y && s.hi[Y] > y) { starts[k]!.push(s.lo[Y]); ends[k]!.push(s.hi[Y]); }
      }
      const found = Number.isFinite(left) && Number.isFinite(right);
      if (!found) lacks.add('wall');
      const open = found ? right - left : null;
      const gaps: Pulled['gaps'] = found ? [lo[X] - left, right - hi[X]] : null;
      let [depth, behind, ajar, start]: [number | null, number | null, number, number] = [null, null, 0, 0];
      if (found && starts.every((l) => l.length)) {
        const edge = Math.max(min(starts[0]!), min(starts[1]!));
        const face = front.length ? max(front.map((i) => S(i).hi[Y])) : null;
        /** 상자의 옆판의 앞 끝: 레일은 거기서부터다 */
        const cheek = min(b.filter((s) => wide(s, X) < 0.3 * size[X] && wide(s, Y) > 0.5 * size[Y]).map((s) => s.lo[Y]));
        // 앞판이 몸통의 앞에서 떠 있으면 그만큼 밀어 넣는다
        if (face !== null && face < edge - AJAR) {
          ajar = edge - face;
          // 앞판과 통을 조금 띄워 그렸으면 통이 몸통의 앞 끝에 맞을 때 닫힌 것이다
          if (Number.isFinite(cheek) && ajar - (edge - cheek) >= 0 && ajar - (edge - cheek) <= SEAM) ajar = edge - cheek;
        }
        start = Math.max(edge, Number.isFinite(cheek) ? cheek + ajar : edge);
        let end = Math.min(max(ends[0]!), max(ends[1]!));
        // 상자와 몸통 사이의 틈과 상자의 속을 뒤로 가는 줄: 처음 만나는 뒤판이나 가로대
        const ways = [(left + lo[X]) / 2, (right + hi[X]) / 2, lo[X] + 0.02 * size[X], hi[X] - 0.02 * size[X]].filter((x) => x > left + 0.05 && x < right - 0.05);
        for (const x of ways) for (const z of zs) for (const [p] of along(walls, Y, x, z)) if (p > start + 50) { end = Math.min(end, p); break; }
        depth = end - start;
        behind = end - (hi[Y] + ajar);
      }

      // ── 레일 ──
      const bars = d.rails.map(S).filter((s) => wide(s, Y) >= LEAST);
      const drawn = bars.length ? max(bars.map((s) => wide(s, Y))) : null;
      const name = ask.name(key);
      const table = book.rails.filter((r) => r.long !== null && (name === null || r.name === name));
      if (!table.length) lacks.add('table');
      const load = goods === null || (book.gross && self === null) ? null : goods + (book.gross ? self! : 0);
      const fits = depth === null ? [] : table.filter((r) => r.long! + (r.back ?? 0) <= depth! + EPS && (r.tall === null || r.tall <= size[2] + EPS)).sort((p, q) => q.long! - p.long! || (q.kg ?? 0) - (p.kg ?? 0));
      const longest = fits[0] ?? null;
      const bears = (r: Rail): boolean => load !== null && r.kg !== null && load <= r.kg + 1e-6;
      const holds = fits.find(bears) ?? null;
      const same = drawn === null ? null : (table.filter((r) => Math.abs(r.long! - drawn) <= NEAR).sort((p, q) => Math.abs(p.long! - drawn) - Math.abs(q.long! - drawn))[0] ?? null);
      const rail = drawn === null ? longest : same;
      if (table.length && depth !== null) {
        if (drawn !== null && !same) flags.add('length');
        if (drawn === null && !longest) flags.add(table.some((r) => r.long! + (r.back ?? 0) <= depth! + EPS) ? 'low' : 'none');
      }
      let [width, spare]: [number | null, number | null] = [null, null];
      if (rail) {
        if (load !== null && rail.kg !== null && !bears(rail)) flags.add('heavy');
        if (rail.tall !== null && rail.tall > size[2] + EPS) flags.add('low');
        if (depth !== null && rail.long! + (rail.back ?? 0) > depth + EPS) flags.add('back');
        if (behind !== null && rail.back !== null && behind < rail.back - EPS) flags.add('back');
        if (rail.gap !== null && open !== null && gaps && (!rail.inner || inner)) {
          /** 상자의 두 옆판의 두께: 안쪽에서 재는 레일이면 바깥 폭으로 바꿔 말한다 */
          const sides = rail.inner ? size[0] - room![0] : 0;
          width = open - 2 * rail.gap + sides;
          spare = width - size[0];
          const play = (book.play ?? 0) + EPS;
          if (spare < -play) flags.add('wide');
          else if (spare > play) flags.add('narrow');
          // 폭은 맞는데 한쪽으로 쏠렸다
          else if (Math.abs(gaps[0] - gaps[1]) > 2 * play) flags.add('off');
        }
      }

      // ── 힘 ──
      let [forces, press]: [Pulled['forces'], Pulled['press']] = [null, null];
      if (self !== null && goods !== null && (inner || !goods)) {
        const all = [...mass, ...(goods && inner ? [{ kg: goods, at: [X, Y, Z].map((c) => (inner!.lo[c]! + inner!.hi[c]!) / 2) as V3 }] : [])];
        const kg = all.reduce((s, m) => s + m.kg, 0);
        if (kg > 0) {
          const at = [X, Y].map((c) => all.reduce((s, m) => s + m.kg * m.at[c]!, 0) / kg) as [number, number];
          const r = (at[0] - lo[X]) / size[0];
          forces = [kg * G * (1 - r), kg * G * r];
          if (rail?.out && depth !== null) {
            const over = start - (at[1] + ajar - rail.out);
            const f = Math.max(forces[0], forces[1]);
            press = { front: (f * (over + rail.long!)) / rail.long!, back: (f * over) / rail.long! };
          }
        }
      }

      // ── 문 뒤의 속서랍 ──
      const over = doorsOver(d, fronts.leaves).filter((x) => !fronted.has(x));
      const opened = acts.swings.flatMap(({ leaf, sides }): Open[] => (over.includes(leaf) && sides[0] ? [{ leaf, m: motionOf(sight, leaf, sides[0]), deg: OPEN }] : []));
      let hit: Hit | null = null;
      if (over.length) {
        const first = yield* pullOf(sight, d, fronts.leaves, opened, model.rooms, [...over.filter((x) => !opened.some((o) => o.leaf === x)), ...fronted]);
        const need = rail?.out ?? size[1];
        if (first && first.at < need - 0.5) { hit = first; flags.add('block'); }
      }
      const x: Pulled = { key, unit, d, front, guess: lids.has(seen), box: size, room, self, grip, bare, blank: [...blank], goods, open, gaps, depth, behind, ajar, drawn, rail, longest, holds, width, spare, load, forces, press, sag: null, under: null, hit, lacks: [...lacks], flags: [...flags] };
      out.push(x);
      // 바닥판: 상자의 폭과 앞뒤를 거의 덮는 가장 낮은 누운 판
      const base = box.filter((i) => model.solids[i]!.board && wide(S(i), Z) <= 60 && wide(S(i), X) > 0.7 * size[0] && wide(S(i), Y) > 0.7 * size[1]).sort((p, q) => S(p).lo[Z] - S(q).lo[Z])[0];
      if (base !== undefined && goods) laden.set(model.aparts[base]![0]!, { kg: goods, x });
    }
  }
  if (laden.size) {
    const some = new Set([...laden.values()].map((v) => v.x.unit));
    const sagged = yield* sagAll({ ...model, units: units.filter((_, i) => some.has(i)) }, list, furn, { e: ask.e, x: ask.x, d: ask.d, iron: () => null, own: (i) => laden.get(i)?.kg ?? null, crossed: ask.crossed }, { load: null, least: book.least, creep: 1, fixed: false, pull: null, push: null, high: null, sizes: [], steps: [1, 10] });
    for (const s of sagged) {
      const had = laden.get(model.aparts[s.k]![0]!);
      if (!had) continue;
      const whys = s.lying.bears.map((q) => q.why);
      had.x.under = whys.includes('slot') ? 'slot' : whys.includes('hung') || whys.includes('rest') ? 'hung' : null;
      if (s.lack) continue;
      had.x.sag = { mm: s.sag, ratio: s.ratio };
      if (s.ratio !== null && s.ratio > 1 + 1e-6) had.x.flags.push('sag');
    }
  }
  return out;
}

/** 같은 서랍으로 볼 차이: 길이(mm)와 무게의 비 */
const [SAME_MM, SAME_KG] = [0.15, 1e-3];
/** 같은 서랍끼리 한 줄에. 이름과 말할 것이 같고 크기와 무게, 틈이 허용 안에서 같은 것. 반올림한 글로 묶지 않는다(hingejob.ts rowsOf와 같다) */
export function alikeOf(l: readonly Pulled[], nameOf: (x: Pulled) => string): { of: Pulled; all: Pulled[] }[] {
  const out: { of: Pulled; all: Pulled[] }[] = [];
  const by = new Map<string, typeof out>();
  const near = (a: number | null, b: number | null, by_: number): boolean => (a === null || b === null ? a === b : Math.abs(a - b) <= by_);
  const longs = (x: Pulled): N[] => [...x.box, ...(x.room ?? []), x.open, ...(x.gaps ?? []), x.depth, x.behind, x.ajar, x.drawn, x.hit?.at ?? null];
  for (const x of l) {
    const key = JSON.stringify([nameOf(x), x.front.length, x.guess, !x.room, x.rail, x.holds, x.bare, x.under, x.lacks, x.flags]);
    const kin = by.get(key) ?? [];
    by.set(key, kin);
    const mine = longs(x);
    const had = kin.find(({ of: y }) => near(x.self, y.self, SAME_KG * (y.self ?? 0)) && near(x.goods, y.goods, SAME_KG * (y.goods ?? 0)) && longs(y).every((v, k) => near(v, mine[k]!, SAME_MM)));
    if (had) { had.all.push(x); continue; }
    const one = { of: x, all: [x] };
    kin.push(one);
    out.push(one);
  }
  return out;
}
/** 살 레일: 모형에 그리지 않은 서랍마다 견디는 가장 긴 것(무게를 모르면 들어가는 가장 긴 것) 한 조. 그린 것은 철물 목록이 센다 */
export function toBuy(l: readonly Pulled[]): { rail: Rail; sets: number; sure: boolean }[] {
  const out: { rail: Rail; sets: number; sure: boolean }[] = [];
  for (const x of l) {
    if (x.drawn !== null) continue;
    const sure = x.load !== null && !!x.longest && x.longest.kg !== null;
    const rail = sure ? x.holds : x.longest;
    if (!rail) continue;
    const had = out.find((q) => q.rail === rail && q.sure === sure);
    if (had) had.sets++;
    else out.push({ rail, sets: 1, sure });
  }
  return out.sort((p, q) => (p.rail.name < q.rail.name ? -1 : p.rail.name > q.rail.name ? 1 : q.rail.long! - p.rail.long!));
}
