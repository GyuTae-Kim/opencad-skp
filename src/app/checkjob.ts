/**
 * 604차: 만들기 전 점검에서 찾은 것을 모아 글로 적는다(DOM 없음) — 셈은 convert/clash.ts(파고듦 · 문 · 서랍 · 뜬 것)와 checks.ts(구멍 · 두께), 화면과 종이는 checkview.ts.
 *
 * - 잘못이라고 적지 않는다. 잰 값과, 어떻게 열거나 빼 보았는지를 적는다. 보지 못한 것은 무엇을 왜 보지 못했는지 적는다(seen)
 * - 부품은 이름표의 번호로 부르고, 한 종류가 여럿이면 몇째인지를 붙인다
 * - 똑같은 부품끼리 같은 값이면(똑같은 가구 여섯) 한 줄에 모으고 자리의 수를 적는다
 * - 철물로 세는 것은 「철물 목록」의 것 그대로다. 파고든 것으로는 세지 않는다(나사는 판에 박혀 있는 것이 맞다)
 */
import { type Afloat, type Bite, doorsOver, type Fronts, type FrontAsk, frontsOf, type Hinge, type Hit, type Leaf, meetAll, type Motion, motionOf, nearest, type Open, posed, pullOf, roomsOf, type Sight, sightFor, type Snag, snagsOf, type Solid, swingOf, boxOfTris } from '../convert/clash';
import type { V3 } from '../convert/remesh';
import { boxOf, pieceOf } from './apartmesh';
import { type CutName, type Fault, holesOf, oddThick, unmatched } from './checks';
import type { SkpDoc } from './doc';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import { mixText, uiText } from './i18n';
import { joinDetails } from './joinview';
import { noOf } from './partno';
import { FACES, names, put } from './platetext';
import type { PlateList, PlateLoop } from './protocol';
import { turnOf } from './sizelay';
import { standOf } from './steplay';
import { mmPerSceneUnit, plainUnit } from './units';

export type Key = 'bite' | 'floor' | 'wall' | 'mate' | 'hinge' | 'swing' | 'pull' | 'sheet' | 'thick' | 'float';
/** 보는 차례와 이름 */
export const CHECKS: Readonly<Record<Key, string>> = {
  bite: '서로 파고든 부품',
  floor: '얇게 남기거나 뚫은 구멍과 홈',
  wall: '서로 만나거나 변에 가까운 구멍',
  mate: '짝이 없거나 어긋난 구멍',
  hinge: '경첩에 걸리는 부품',
  swing: '문을 열 때 걸리는 것',
  pull: '서랍을 뺄 때 걸리는 것',
  sheet: '원판이나 원재에 들지 않는 부품',
  thick: '두께가 흔한 두께와 다른 판',
  float: '떠 있는 부품',
};
export const KEYS = Object.keys(CHECKS) as Key[];
/** 사람이 정한 값(mm · 도). sizes: 쓰는 두께들 */
export interface Values {
  thin: number;
  edge: number;
  loose: number;
  angle: number;
  sizes: number[];
}
/** 문을 어떻게 볼지: 읽은 대로('')이거나 고른 쪽, 열지 않음 */
export type Way = Hinge | 'still' | '';

/** 함께 옮긴 것들과, 셈의 좌표의 점들을 그 자세로 옮기는 법 */
export interface Moved {
  own: number[];
  go: (points: Float64Array) => Float64Array;
}
/** 한 자리: 보일 것(solids의 번호)과 표시할 점(셈의 좌표), 걸린 자세로 옮긴 문과 서랍 */
export interface Place {
  own: number[];
  /** own의 앞의 몇이 첫째 것인가(함께 움직이는 서랍). 나머지가 상대다 */
  first: number;
  at: V3 | null;
  moved?: Moved[];
}
export interface Find {
  kind: Key;
  a: Mixed;
  b?: Mixed;
  text: Mixed;
  /** 잰 값: mm이거나 도 */
  value: number;
  deg?: true;
  /** CSV: 부품 번호와 몇째, 상대의 것 */
  ids: [no: string, nth: string][];
  places: Place[];
}
/** 볼 문과 서랍 하나 */
export interface Door {
  key: string;
  unit: Unit | null;
  name: Mixed;
  leaf: Leaf;
}

/** 모형을 셈에 쓸 꼴로 모은 것 */
export interface Model {
  solids: Solid[];
  /** solids마다 든 부품(aparts의 번호)과, 철물이면 그 이름 */
  aparts: number[][];
  irons: Map<number, Mixed>;
  base: readonly number[];
  mm: number;
  rooms: boolean[];
  units: { unit: Unit | null; ask: FrontAsk; sight: Sight; fronts: Fronts }[];
  doors: Door[];
}
type Goods = readonly { name: Mixed; own: readonly number[] }[];

export function* modelOf(d: SkpDoc, list: PlateList, furn: Pick<FurnView, 'aparts' | 'units' | 'facing' | 'idOf'>, goods: Goods): Generator<void, Model> {
  const { aparts } = furn;
  const base = aparts.length ? boxOf(d, aparts[0]!).min : [0, 0, 0];
  const mm = mmPerSceneUnit(d.scene.units);
  const tris: Float64Array[] = [];
  for (const [i, a] of aparts.entries()) { tris.push(pieceOf(d, a, base).tris); if (i % 32 === 31) yield; }
  const hard = goods.filter((x) => x.own.length);
  const taken = new Set(hard.flatMap((x) => x.own));
  const parts = aparts.flatMap((_, i) => (taken.has(i) ? [] : [i]));
  const all = (l: readonly Float64Array[]): Float64Array => { const out = new Float64Array(l.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of l) { out.set(x, k); k += x.length; } return out; };
  const solids: Solid[] = [...parts.map((i): Solid => ({ tris: tris[i]!, board: aparts[i]!.row >= 0, hard: false })), ...hard.map((x): Solid => ({ tris: all(x.own.map((i) => tris[i]!)), board: false, hard: true, bits: x.own.map((i) => tris[i]!) }))];
  const at = new Map(parts.map((i, k) => [i, k]));
  yield;
  const boxes = solids.map((s) => boxOfTris(s.tris));
  // 벽이나 바닥, 가전도 이름만 있으면 철물로 센다: 판들 밖으로 크게 나가는 것은 달린 것이 아니라 둘레의 것이다
  const around = (l: readonly Box[]): Box => [0, 1].map((e) => [0, 1, 2].map((c) => l.reduce((m, b) => (e ? Math.max(m, b[1][c]!) : Math.min(m, b[0][c]!)), e ? -Infinity : Infinity))) as unknown as Box;
  const boards = around(boxes.filter((_, k) => solids[k]!.board));
  hard.forEach((_, k) => { const [i, s] = [parts.length + k, solids[parts.length + k]!]; if ([0, 1, 2].some((c) => boxes[i]![0][c]! < boards[0][c]! - BEYOND || boxes[i]![1][c]! > boards[1][c]! + BEYOND)) solids[i] = { ...s, hard: false }; });
  const rooms = roomsOf(solids, boxes);
  const units: Model['units'] = [];
  const doors: Door[] = [];
  const model: Model = { solids, aparts: [...parts.map((i) => [i]), ...hard.map((x) => [...x.own])], irons: new Map(hard.map((x, k) => [parts.length + k, x.name])), base, mm, rooms, units, doors };
  for (const unit of furn.units.length ? furn.units : [null]) {
    const own = unit?.own ?? aparts.map((_, i) => i);
    const mine = new Set(own);
    const inside = own.flatMap((i) => at.get(i) ?? []);
    const [lo, hi] = around(inside.flatMap((k) => (solids[k]!.board ? [boxes[k]!] : [])));
    // 가구의 판들 밖으로 나가는, 판도 각재도 아닌 것은 벽이나 바닥이다: 가구의 앞뒤를 재는 데 넣지 않는다(걸리는지는 본다)
    const held = (k: number): boolean => boxes[k]![0].every((v, c) => v > lo[c]! - 5) && boxes[k]![1].every((v, c) => v < hi[c]! + 5);
    const mains = inside.filter((k) => solids[k]!.board || held(k));
    if (mains.length < 2) continue;
    const side = yield* furn.facing(unit ?? { no: 0, name: [], own });
    const stand = standOf(turnOf(own.map((i) => ({ row: aparts[i]!.row, tris: tris[i]! }))), side);
    const ask: FrontAsk = { own: mains, hard: hard.flatMap((x, k) => (x.own.some((i) => mine.has(i)) && solids[parts.length + k]!.hard ? [parts.length + k] : [])), paths: new Map(mains.map((k) => [k, aparts[model.aparts[k]![0]!]!.path])), ...stand };
    const sight = sightFor(solids, ask, boxes, mains);
    const fronts = yield* frontsOf(sight, ask);
    units.push({ unit, ask, sight, fronts });
    for (const leaf of fronts.leaves) doors.push({ key: furn.idOf(model.aparts[leaf.own[0]!]![0]!), unit, name: partsName(model, list, furn, leaf.own), leaf });
  }
  // 605차: 한 그룹 안에 그린 문 둘은 GUID가 같다: 몇째인지를 붙인다
  const twins = new Map<string, Door[]>();
  for (const x of doors) twins.set(x.key, [...(twins.get(x.key) ?? []), x]);
  for (const l of twins.values()) if (l.length > 1) l.forEach((x, k) => (x.key += `~${k}`));
  return model;
}
/** 부품 여럿의 이름: 하나면 「7번 옆판 [2/4]」, 여럿이면 번호들 */
function partsName(m: Pick<Model, 'aparts'>, list: PlateList, furn: Pick<FurnView, 'aparts'>, own: readonly number[]): Mixed {
  const l = own.map((k) => furn.aparts[m.aparts[k]![0]!]!);
  if (l.length > 1) return mix`${F(mixText([`${[...new Set(l.flatMap((a) => (a.row < 0 ? [] : [noOf(list.rows, a.row)])))].sort((p, q) => p - q).join(', ')}번`]))}`;
  return partName(list, l[0]!.row, l[0]!.nth);
}
function partName(list: PlateList, row: number, nth: number): Mixed {
  const r = list.rows[row];
  if (!r) return ['번호 없는 것'];
  const name = nameText(r.names[r.who?.[nth] ?? 0]!);
  const no = F(mixText([`${noOf(list.rows, row)}번`]));
  return r.count > 1 ? mix`${no} ${name}${` [${fmtCount(nth + 1)}/${fmtCount(r.count)}]`}` : mix`${no} ${name}`;
}
type Box = readonly [lo: V3, hi: V3];
/** 철물이 판들 밖으로 나갈 수 있는 거리(mm). 더 나가면 벽이나 바닥이다 */
const BEYOND = 200;
/** 세운 판으로 볼 높이(mm) */
const STAND = 200;
const SIDES: Readonly<Record<Hinge, string>> = { left: '왼쪽 경첩으로 여는 문', right: '오른쪽 경첩으로 여는 문', up: '위쪽 경첩으로 여는 문', down: '아래쪽 경첩으로 여는 문' };

/** 셈에 드는 것 */
export interface CheckAsk {
  d: SkpDoc;
  list: PlateList;
  furn: Pick<FurnView, 'aparts'>;
  model: Model;
  shapes: readonly (readonly PlateLoop[])[];
  values: Values;
  ways: ReadonlyMap<string, Way>;
  /** 원판과 원재에 들지 않는 줄들, 읽지 못했으면 그 까닭(없으면 물을 것이 없다) */
  boards: { row: number; why: 'big' | 'grain'; size: readonly number[]; room: readonly number[] }[] | { why: string } | null;
  bars: { row: number; long: number; room: number }[] | { why: string } | null;
}
export interface Report {
  finds: Find[];
  /** 본 것과 보지 못한 것 */
  seen: Record<Key, Mixed[]>;
}

export function* checkAll({ d, list, furn, model, shapes, values, ways, boards, bars }: CheckAsk): Generator<void, Report> {
  const keys = new Map(model.doors.map((x) => [x.leaf, x.key]));
  const { per, name: unit } = plainUnit(d.units);
  const digits = 1 + Math.ceil(Math.log10(per));
  const [n, fine] = [0, 1].map((k) => (mm: number): string => fmtNum(mm / per, digits + k)) as [(mm: number) => string, (mm: number) => string];
  const { solids, rooms } = model;
  const finds = new Map<string, Find>();
  const seen = Object.fromEntries(KEYS.map((k): [Key, Mixed[]] => [k, []])) as Record<Key, Mixed[]>;
  const look = (k: Key, ...l: Mixed[]): void => { seen[k] = [...seen[k], ...l]; };
  /** 부품 · 철물 하나나, 함께 움직이는 여럿 */
  const who = (own: readonly number[]): { name: Mixed; kind: string; ids: [string, string] } => {
    const iron = own.length === 1 ? model.irons.get(own[0]!) : undefined;
    if (iron) return { name: iron, kind: mixText(iron), ids: ['', ''] };
    const l = own.map((k) => furn.aparts[model.aparts[k]![0]!]!);
    const rows = [...new Set(l.map((a) => a.row))].filter((r) => r >= 0).sort((a, b) => noOf(list.rows, a) - noOf(list.rows, b));
    return { name: partsName(model, list, furn, own), kind: rows.join(), ids: [rows.map((r) => noOf(list.rows, r)).join(', '), l.length === 1 && rows.length ? String(l[0]!.nth + 1) : ''] };
  };
  const add = (key: Key, a: readonly number[], b: readonly number[] | null, text: Mixed, value: number, place: Omit<Place, 'own' | 'first'>, deg = false): void => {
    const [p, q] = [who(a), b && who(b)];
    const id = JSON.stringify([key, p.kind, q?.kind, mixText(text)]);
    const had = finds.get(id);
    const at: Place = { own: [...a, ...(b ?? [])], first: a.length, ...place };
    if (had) had.places.push(at);
    else finds.set(id, { kind: key, a: p.name, ...(q ? { b: q.name } : {}), text, value, ...(deg ? { deg: true as const } : {}), ids: [p.ids, ...(q ? [q.ids] : [])], places: [at] });
  };

  // ── 파고든 부품과 떠 있는 부품 ──
  const moving = new Set(model.units.flatMap(({ fronts: { leaves, drawers } }) => [...leaves, ...drawers].flatMap((x) => x.own)));
  const met = yield* meetAll(solids, values.loose, moving);
  const deepest = [...met.bites].sort((p, q) => q.deep - p.deep);
  for (const { a, b, deep, at } of deepest as Bite[]) add('bite', [a, b].sort((p, q) => order(p) - order(q)).slice(0, 1), [a, b].sort((p, q) => order(p) - order(q)).slice(1), [`${fine(deep)} ${unit} 파고듦`], deep, { at });
  function order(k: number): number { const { row } = furn.aparts[model.aparts[k]![0]!]!; return row < 0 ? Infinity : noOf(list.rows, row); }
  look('bite', [`맞닿거나 겹친 자리 ${fmtCount(met.pairs)}곳을 봄`], ...(rooms.some(Boolean) ? [[`방처럼 다른 것을 통째로 두른 것 ${fmtCount(rooms.filter(Boolean).length)}개는 파고든 것으로 보지 않음`]] : []), ...(solids.some((s) => s.hard) ? [['철물은 판에 박히는 것이 맞아 보지 않음']] : []));
  yield;
  const boxes = solids.map((s) => boxOfTris(s.tris));
  const lows = boxes.map((b) => b[0][2]);
  /** 가구마다 가장 큰 무리와 바닥에 놓인 것은 떠 있는 것이 아니다 */
  const main = new Set<number[]>();
  for (const { ask } of model.units) {
    const mine = new Set(ask.own);
    const most = met.groups.map((g) => ({ g, k: g.reduce((s, i) => s + (mine.has(i) && !moving.has(i) ? 1 : 0), 0) })).sort((p, q) => q.k - p.k)[0];
    if (most?.k) main.add(most.g);
  }
  const lowOf = (g: readonly number[]): number => g.reduce((m, i) => Math.min(m, lows[i]!), Infinity);
  const floor = [...(main.size ? main : met.groups)].reduce((m, g) => Math.min(m, lowOf(g)), Infinity);
  /** 바닥에 놓였나: 가장 낮은 가구의 바닥이나 그 아래에서 시작하거나(벽은 바닥보다 아래까지 그리기도 한다), 다른 무리의 세운 판과 같은 높이에서 시작한다 */
  const stands = (g: readonly number[]): boolean => {
    const [mine, low] = [new Set(g), lowOf(g)];
    return low <= floor + values.loose || solids.some((s, i) => s.board && !mine.has(i) && !moving.has(i) && boxes[i]![1][2] - lows[i]! >= STAND && Math.abs(lows[i]! - low) <= values.loose);
  };
  let whole = 0;
  for (const g of met.groups) {
    const own = g.filter((i) => solids[i]!.board && !moving.has(i));
    whole += own.length;
    if (!own.length || main.has(g) || stands(g)) continue;
    const near: Omit<Afloat, 'own'> = nearest(solids, g);
    yield;
    const text = near.to < 0 || !Number.isFinite(near.gap) ? ['닿는 부품도 마주 보는 부품도 없음'] : joinMixed([['닿는 부품이 없음'], [`가장 가까운 것까지 ${fine(near.gap)} ${unit}`]]);
    add('float', own, near.to < 0 || !Number.isFinite(near.gap) ? null : [near.to], text, Number.isFinite(near.gap) ? near.gap : 0, { at: null });
  }
  look('float', [`부품 ${fmtCount(whole)}개를 봄`], ['문과 서랍, 바닥에 놓인 것은 떠 있는 것으로 보지 않음']);

  // ── 문과 서랍, 경첩 ──
  const count = { doors: 0, guess: 0, still: 0, hung: 0, drawers: 0 };
  /** 틀의 좌표 → 셈의 좌표 */
  const out = ({ frame: f }: Sight, p: ArrayLike<number>): V3 => [0, 1, 2].map((c) => f[0][c]! * p[0]! + f[1][c]! * p[1]! + f[2][c]! * p[2]!) as V3;
  const back = (sight: Sight, go: (q: Float64Array) => Float64Array) => (t: Float64Array): Float64Array => {
    const [f, q] = [sight.frame, new Float64Array(t.length)];
    for (let k = 0; k < t.length; k += 3) for (let a = 0; a < 3; a++) q[k + a] = f[a]![0] * t[k]! + f[a]![1] * t[k + 1]! + f[a]![2] * t[k + 2]!;
    const moved = go(q);
    const r = new Float64Array(t.length);
    for (let k = 0; k < t.length; k += 3) r.set(out(sight, moved.subarray(k, k + 3)), k);
    return r;
  };
  const swung = (sight: Sight, leaf: Leaf, m: Motion, deg: number): Moved => ({ own: [...leaf.own, ...leaf.along], go: back(sight, (q) => posed(q, m, deg)) });
  for (const { ask, sight, fronts } of model.units) {
    /** 문마다 볼 쪽들과, 그쪽으로 열리는 각 */
    const opens = new Map<Leaf, { m: Motion; deg: number }[]>();
    const away: Leaf[] = [];
    for (const leaf of fronts.leaves) {
      const way = ways.get(keys.get(leaf)!) ?? '';
      if (way === 'still' || (!way && leaf.still)) {
        count.still++;
        // 미는 문은 밀어 비킬 수 있다
        if (leaf.still === 'slide') away.push(leaf);
        continue;
      }
      count.doors++;
      const guess = !way && !leaf.read;
      if (guess) count.guess++;
      const sides = way ? [way] : leaf.read ? [leaf.read] : leaf.maybe;
      const l: { m: Motion; deg: number }[] = [];
      for (const side of sides) {
        const m = motionOf(sight, leaf, side);
        const hit = yield* swingOf(sight, leaf, m, values.angle, rooms);
        l.push({ m, deg: Math.min(values.angle, hit?.at ?? values.angle) });
        if (!hit) continue;
        const iron = model.irons.get(hit.by);
        add('swing', leaf.own, [hit.to], joinMixed([[SIDES[side]], [`${fmtNum(hit.at, 1)}° 열렸을 때 걸림`], ...(iron ? [['문에 단 것이 걸림']] : []), ...(guess ? [['경첩을 찾지 못해 그쪽으로도 열어 봄']] : [])]), hit.at, { at: null, moved: [swung(sight, leaf, m, hit.at)] }, true);
      }
      opens.set(leaf, l);
      const snags: Snag[] = yield* snagsOf(sight, { ...leaf, read: way || leaf.read }, fronts.drawers, ask.own, values.thin);
      if (leaf.irons.length || snags.length || leaf.read) count.hung++;
      for (const { iron, part, over, cup, left } of snags) {
        if (left !== undefined) add('hinge', [iron], [part], left > 0 ? [`경첩이 문의 앞면까지 ${fine(left)} ${unit} 남김`] : [`경첩이 문의 앞면으로 ${fine(-left)} ${unit} 나옴`], left, { at: null });
        else if (cup) add('hinge', leaf.own.slice(0, 1), [part], [`문의 컵 자리와 높이가 ${fine(over!)} ${unit} 겹침`], over!, { at: null });
        else add('hinge', [iron], [part], [`${fine(over!)} ${unit} 겹침`], over!, { at: null });
      }
      yield;
    }
    for (const drawer of fronts.drawers) {
      count.drawers++;
      const over = doorsOver(drawer, fronts.leaves);
      const doors = over.filter((x) => opens.has(x));
      const told = (hit: Hit, open: Open | null, guess: boolean): void => {
        const text = joinMixed([hit.at < 0.05 ? ['앞이 막혀 나오지 못함'] : [`앞으로 ${n(hit.at)} ${unit} 나온 뒤 걸림`], ...(open ? [[`문을 ${fmtNum(open.deg, 1)}° 열고 봄`], ...(guess ? [[SIDES[open.m.side]]] : [])] : [])]);
        const y = sight.frame[1];
        add('pull', drawer.own, [hit.to], text, hit.at, { at: null, moved: [{ own: [...drawer.own, ...drawer.along], go: (t) => t.map((v, k) => v - hit.at * y[k % 3]!) }, ...(open ? [swung(sight, open.leaf, open.m, open.deg)] : [])] });
      };
      const first = yield* pullOf(sight, drawer, fronts.leaves, [], rooms, [...doors, ...away]);
      if (first) told(first, null, false);
      for (const leaf of doors) {
        const l = opens.get(leaf)!;
        for (const { m, deg } of l) {
          const open: Open = { leaf, m, deg };
          const hit = yield* pullOf(sight, drawer, fronts.leaves, [open], rooms, [], true);
          if (hit && (!first || hit.at < first.at)) told(hit, open, l.length > 1);
        }
      }
      yield;
    }
  }
  look('swing', ...(count.doors ? [[`문 ${fmtCount(count.doors)}짝을 ${fmtNum(values.angle, 1)}°까지 열어 봄`]] : [['문으로 볼 것이 없음']]), ...(count.guess ? [[`경첩을 찾지 못해 달 수 있는 쪽을 모두 본 문 ${fmtCount(count.guess)}짝`]] : []), ...(count.still ? [[`밀거나 고정된 것으로 보고 열지 않은 것 ${fmtCount(count.still)}개`]] : []));
  look('pull', count.drawers ? [`서랍 ${fmtCount(count.drawers)}개를 제 길이만큼 빼 봄`] : ['서랍으로 볼 통이 없음']);
  look('hinge', count.hung ? [`경첩이나 컵 자리가 있는 문 ${fmtCount(count.hung)}짝을 봄`] : ['경첩도 컵 자리도 찾지 못해 보지 못함']);

  // ── 구멍과 홈 ──
  const cut = (c: CutName): Mixed => {
    const one: Mixed = c.long ? [`폭 ${n(c.size)}의 긴 구멍`] : c.round ? [c.side ? `지름 ${n(c.size)}의 옆면 구멍` : `지름 ${n(c.size)}의 구멍`] : [c.side ? `폭 ${n(c.size)}의 옆면 홈` : `폭 ${n(c.size)}의 홈`];
    return c.face === undefined ? one : mix`${put(one)}(${F(uiText(FACES[c.face]))})`;
  };
  const said: Record<Fault['what'], (f: Fault) => Mixed> = {
    floor: (f) => (f.left > 0 ? mix`${put(cut(f.a))}: 바닥이 ${fine(f.left)} ${unit} 남음` : mix`${put(cut(f.a))}: 바닥이 남지 않음`),
    skin: (f) => (f.left > 0 ? mix`${put(cut(f.a))}: 넓은 면까지 ${fine(f.left)} ${unit} 남음` : mix`${put(cut(f.a))}: 넓은 면으로 뚫림`),
    wall: (f) => (f.left > 0 ? mix`${put(cut(f.a))} ↔ ${put(cut(f.b!))}: 사이가 ${fine(f.left)} ${unit}` : mix`${put(cut(f.a))} ↔ ${put(cut(f.b!))}: 서로 만남`),
    edge: (f) => (f.left > 0 ? mix`${put(cut(f.a))}: 변까지 ${fine(f.left)} ${unit}` : mix`${put(cut(f.a))}: 변에 닿음`),
  };
  /** 줄 하나의 부품 모두 */
  const rowPlaces = (row: number): Place[] => solids.flatMap((s, k) => (s.board && furn.aparts[model.aparts[k]![0]!]!.row === row ? [{ own: [k], first: 1, at: null }] : []));
  const addRow = (key: Key, row: number, text: Mixed, value: number): void => {
    const no = String(noOf(list.rows, row));
    finds.set(JSON.stringify([key, row, mixText(text)]), { kind: key, a: mix`${F(mixText([`${no}번`]))} ${put(names(list.rows[row]!))}`, text, value, ids: [[no, '']], places: rowPlaces(row) });
  };
  const holes = { seen: 0, dim: 0, cams: 0 };
  for (const [row, r] of list.rows.entries()) {
    const got = holesOf(r, row, shapes[row] ?? [], list.unit, values);
    holes.seen += got.seen;
    holes.dim += +got.dim;
    holes.cams += got.cams;
    for (const f of got.faults) addRow(f.what === 'floor' || f.what === 'skin' ? 'floor' : 'wall', row, joinMixed([said[f.what](f), [`왼쪽 끝에서 ${n(f.at[0])}, 아래쪽 끝에서 ${n(f.at[1])} ${unit}`], ...(f.n > 1 ? [[`같은 것 ${fmtCount(f.n)}군데`]] : [])]), f.left);
    if (row % 16 === 15) yield;
  }
  const looked: Mixed[] = [holes.seen ? [`구멍과 홈 ${fmtCount(holes.seen)}개를 봄`] : ['구멍도 홈도 없음'], ...(holes.dim ? [[`읽지 못한 가공이 있어 다 보지 못한 부품 ${fmtCount(holes.dim)}종`]] : [])];
  look('floor', ...looked);
  look('wall', ...looked, ...(holes.cams ? [[`가운데가 맞아 일부러 만나게 한 것으로 보고 뺀 자리 ${fmtCount(holes.cams)}곳`]] : []));

  const at = new Map(solids.flatMap((s, k) => { const a = furn.aparts[model.aparts[k]![0]!]!; return s.board ? [[`${a.row} ${a.nth}`, k] as [string, number]] : []; }));
  const spot = (p: readonly number[]): V3 => p.map((v, c) => (v - model.base[c]!) * model.mm) as V3;
  for (const x of unmatched(list)) {
    if ('lone' in x) {
      const l = list.lone![x.lone]!;
      const own = at.get(l.a.join(' '));
      if (own !== undefined) add('mate', [own], null, joinMixed(joinDetails(list, { lone: l, look: true }, n, fine, unit)), 0, { at: spot(l.holes[0]!.p) });
      continue;
    }
    const j = list.joins![x.join]!;
    const [p, q] = [j.a, j.b].map((v) => at.get(v.join(' ')));
    if (p === undefined || q === undefined) continue;
    const pairs = x.pairs.map((k) => j.pairs[k]!);
    // 어긋난 거리나 지름의 차이
    const value = pairs.reduce((m, v) => Math.max(m, v.by ? Math.hypot(...v.by) : v.a && v.b ? Math.abs(v.a.d - v.b.d) : 0), 0);
    add('mate', [p], [q], joinMixed(joinDetails(list, { join: { kind: j.kind, a: j.a, b: j.b, size: j.size, axes: j.axes, at: j.at, pairs }, look: true }, n, fine, unit).slice(2)), value, { at: spot(pairs[0]!.p) });
  }
  const mates = (list.joins ?? []).reduce((s, j) => s + j.pairs.length, 0);
  look('mate', [`붙은 자리 ${fmtCount(list.joins?.length ?? 0)}곳의 구멍 ${fmtCount(mates)}쌍을 봄`], ['넓은 면에만 있는 구멍은 핀 자리일 수 있어 보지 않음']);
  yield;

  // ── 원판과 두께 ──
  const area = (l: readonly number[]): string => l.slice(0, 2).map(n).join(' × ');
  if (boards && 'why' in boards) look('sheet', ['「원판에 앉히기」에 적은 원판의 크기를 읽지 못해 보지 못함']);
  else if (boards) {
    for (const x of boards) addRow('sheet', x.row, joinMixed([[`재단 크기 ${area(x.size)} ${unit}`], [`원판의 쓸 수 있는 자리 ${area(x.room)} ${unit}`], ...(x.why === 'grain' ? [['돌리면 들지만 결을 지켜야 함']] : [])]), x.size[0]! - x.room[0]!);
    look('sheet', [`판 ${fmtCount(list.rows.filter((r) => !r.bar).length)}종을 「원판에 앉히기」의 원판과 견줌`]);
  }
  if (bars && 'why' in bars) look('sheet', ['「각재 자르기」에 적은 원재의 길이를 읽지 못해 보지 못함']);
  else if (bars) {
    for (const x of bars) addRow('sheet', x.row, joinMixed([[`길이 ${n(x.long)} ${unit}`], [`가장 긴 원재 ${n(x.room)} ${unit}`]]), x.long - x.room);
    look('sheet', [`각재 ${fmtCount(list.rows.filter((r) => r.bar).length)}종을 「각재 자르기」의 원재와 견줌`]);
  }
  for (const x of oddThick(list.rows, values.sizes)) {
    const t = list.rows[x.row]!.size[2];
    addRow('thick', x.row, joinMixed([[`두께 ${fine(t)} ${unit}`], x.count === undefined ? [`쓰는 두께 가운데 가장 가까운 것 ${fine(x.like!)} ${unit}`] : [`같은 재질의 다른 판 ${fmtCount(x.count)}개는 ${fine(x.like!)} ${unit}`]]), Math.abs(t - x.like!));
  }
  look('thick', [`판 ${fmtCount(list.rows.filter((r) => !r.bar).length)}종을 봄`], ...(values.sizes.length ? [] : [['쓰는 두께를 적지 않아 같은 재질끼리 1 mm 안에서 다른 것만 봄']]));
  return { finds: KEYS.flatMap((k) => [...finds.values()].filter((x) => x.kind === k)), seen };
}
