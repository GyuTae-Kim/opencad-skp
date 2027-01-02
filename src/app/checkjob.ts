/**
 * 604차: 만들기 전 점검에서 찾은 것을 모아 글로 적는다(DOM 없음) — 셈은 convert/clash.ts(파고듦 · 문 · 서랍 · 뜬 것)와 checks.ts(구멍 · 두께), 화면과 종이는 checkview.ts.
 *
 * - 잘못이라고 적지 않는다. 잰 값과, 어떻게 열거나 빼 보았는지를 적는다. 보지 못한 것은 무엇을 왜 보지 못했는지 적는다(seen)
 * - 부품은 이름표의 번호로 부르고, 한 종류가 여럿이면 몇째인지를 붙인다
 * - 똑같은 부품끼리 같은 값이면(똑같은 가구 여섯) 한 줄에 모으고 자리의 수를 적는다
 * - 607차: 문짝마다 여는 법은 convert/slides.ts가 정한다. 미는 문은 양옆으로 밀고 접는 문은 접어 보아 걸리는 것을 적고, 겹치는 폭 · 드나드는 폭 · 레일과의 틈 · 접었을 때 나오는 깊이는 잰 대로 적는다(fit). 넣은 하한보다 작을 때만 살필 것이다
 * - 613차: 기억한 철물 구멍의 틀(setsview.ts)과 다른 묶음 · 짝이 없거나 어긋난 묶음 · 철물과 구멍의 한쪽만 있는 자리도 적는다
 * - 616차: 마주 보는 판과 같은 면의 앞뒤에서 선반 구멍 줄의 높이와 간격이 다른 것, 한 줄에만 빠진 구멍도 적는다(convert/pegrows.ts)
 * - 618차: 누운 판이 하중에 얼마나 처지는지와, 문을 열고 서랍을 뺐을 때 가구가 앞으로 넘어지는지도 적는다(bearjob.ts). 사람이 넣은 값으로 셈한 것이고 안전하다고 보증하지 않는다
 * - 철물로 세는 것은 「철물 목록」의 것 그대로다. 파고든 것으로는 세지 않는다(나사는 판에 박혀 있는 것이 맞다)
 */
import { type Afloat, type Bite, doorsOver, type Fronts, type FrontAsk, frontsOf, type Hinge, type Hit, type Leaf, lidded, meetAll, type Motion, motionOf, nearest, type Open, posed, pullOf, roomsOf, type Sight, sightFor, type Snag, snagsOf, type Solid, swingOf, boxOfTris } from '../convert/clash';
import { hull } from '../convert/glide';
import { pegRows, type RowMiss, type RowOf, type Upright } from '../convert/pegrows';
import type { V3 } from '../convert/remesh';
import { actsOf, foldedAt, type Folding, foldingOf, foldOf, openingOf, pullBehind, pushedAt, slideBy, stackOf, type Track, trackOf, type Way } from '../convert/slides';
import { boxOf, pace, pieceOf } from './apartmesh';
import { type BearAsk, type BearValues, type Pose, sagAll, type Sagged, tipAll, type Tipped } from './bearjob';
import type { Hook } from '../convert/tip';
import { type CutName, type Fault, holesOf, oddThick, unmatched } from './checks';
import type { SkpDoc } from './doc';
import { fileText as F, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import type { FurnView, Unit } from './furnview';
import { mixText, uiText } from './i18n';
import { joinDetails } from './joinview';
import { noOf } from './partno';
import { FACES, names, put } from './platetext';
import type { PlateLay, PlateList, PlateLoop } from './protocol';
import { boardsOf } from './setjob';
import type { SetsFind } from './setsview';
import { turnOf } from './sizelay';
import { standOf } from './steplay';
import { mmPerSceneUnit, plainUnit, type UnitsDisplay } from './units';
import type { Edge, Why as Held } from '../convert/bears';

export type Key = 'bite' | 'floor' | 'wall' | 'mate' | 'set' | 'peg' | 'hinge' | 'swing' | 'pull' | 'fit' | 'sag' | 'tip' | 'sheet' | 'thick' | 'float';
/** 보는 차례와 이름 */
export const CHECKS: Readonly<Record<Key, string>> = {
  bite: '서로 파고든 부품',
  floor: '얇게 남기거나 뚫은 구멍과 홈',
  wall: '서로 만나거나 변에 가까운 구멍',
  mate: '짝이 없거나 어긋난 구멍',
  set: '철물 구멍의 틀과 다른 묶음',
  peg: '서로 어긋난 선반 구멍 줄',
  hinge: '경첩에 걸리는 부품',
  swing: '문을 열 때 걸리는 것',
  pull: '서랍을 뺄 때 걸리는 것',
  fit: '미닫이와 접는 문의 폭과 틈',
  sag: '하중에 처지는 판',
  tip: '앞으로 넘어지는 가구',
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
  /** 607차: 하한(0이면 재기만 한다): 미닫이가 겹치는 폭, 드나드는 폭, 레일과의 틈 */
  lap: number;
  pass: number;
  play: number;
  /** 618차: 처짐과 넘어짐 */
  bear?: BearValues;
}
export type { Way };
/** 618차: 파운드 하나의 kg과 N. 피트 · 인치로 그린 모형에서는 lb와 lbf로 적는다 */
export const [LB, LBF] = [0.45359237, 4.4482216152605];
export const heavyUnits = (u: UnitsDisplay): { inch: boolean } => ({ inch: ['in', 'ft', 'yd'].includes(plainUnit(u).name) });
const EDGES: Readonly<Record<Edge, string>> = { left: '왼쪽', right: '오른쪽', back: '뒤', front: '앞', mid: '가운데' };
const HELD: Readonly<Record<Held, string>> = { slot: '홈에 듦', rest: '밑에서 받침', pinned: '구멍을 맞춰 붙임', hung: '위의 판에 붙임', touch: '옆판에 닿음', near: '옆판과 떠 있음(얹힌 것으로 봄)' };
export const POSES: Readonly<Record<Pose, string>> = { shut: '모두 닫았을 때', doors: '문을 모두 열었을 때', one: '가장 무거운 서랍을 뺐을 때', drawers: '서랍을 모두 뺐을 때', all: '문을 모두 열고 서랍을 모두 뺐을 때' };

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
  /** 618차: mm도 도도 아닌 값의 단위(N) */
  in?: string;
  /** 618차: 처진 판이면 셈한 것 */
  sagged?: Sagged;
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
  /** 607차: 옆이나 위아래의 문짝과 경첩으로 이어져 있다 */
  tied: boolean;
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

export function* modelOf(d: SkpDoc, list: PlateList, furn: Pick<FurnView, 'aparts' | 'units' | 'facing' | 'idOf'> & Partial<Pick<FurnView, 'tiltOf'>>, goods: Goods): Generator<void, Model> {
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
    // 639차: 작은 것은 벽도 가전도 아니다. 철물로 세지 않은 노브(판도 각재도 아닌 24 mm 덩이)가 빠져, 문은 손잡이 없이 돌고 앞판만 옮겨 갔다
    const small = (k: number): boolean => boxes[k]![0].every((v, c) => boxes[k]![1][c]! - v <= KNOB && v > lo[c]! - KNOB - 1 && boxes[k]![1][c]! < hi[c]! + KNOB + 1);
    const mains = inside.filter((k) => solids[k]!.board || held(k) || small(k));
    if (mains.length < 2) continue;
    const all = unit ?? { no: 0, name: [], own };
    const side = yield* furn.facing(all);
    const stand = standOf(furn.tiltOf?.(all) ?? turnOf(own.map((i) => ({ row: aparts[i]!.row, tris: tris[i]! }))), side);
    const ask: FrontAsk = { own: mains, hard: hard.flatMap((x, k) => (x.own.some((i) => mine.has(i)) && solids[parts.length + k]!.hard ? [parts.length + k] : [])), paths: new Map(mains.map((k) => [k, aparts[model.aparts[k]![0]!]!.path])), ...stand };
    const sight = sightFor(solids, ask, boxes, mains);
    const fronts = yield* frontsOf(sight, ask);
    units.push({ unit, ask, sight, fronts });
    for (const leaf of fronts.leaves) doors.push({ key: furn.idOf(model.aparts[leaf.own[0]!]![0]!), unit, name: partsName(model, list, furn, leaf.own), leaf, tied: fronts.joints.some((j) => j.a === leaf || j.b === leaf) });
  }
  // 605차: 한 그룹 안에 그린 문 둘은 GUID가 같다: 몇째인지를 붙인다
  const twins = new Map<string, Door[]>();
  for (const x of doors) twins.set(x.key, [...(twins.get(x.key) ?? []), x]);
  for (const l of twins.values()) if (l.length > 1) l.forEach((x, k) => (x.key += `~${k}`));
  return model;
}
/** 626차: 같은 부품과 나눔, 철물이면 점검 · 경첩 · 레일 · 벽의 화면이 모형 하나를 나눠 쓴다. 전에는 화면마다 모두 다시 지었다. 여럿이 함께 부르면 저마다 짓고, 다 지은 것만 둔다 */
const made = new WeakMap<object, { list: PlateList; units: readonly Unit[]; sign: string; model: Model }>();
/**
 * 632차: 마지막에 시작한 셈. 기다리는 사이에 철물을 다 세거나 가구를 다시 나누면 앞의 셈을 그만두고 새로 시작한다.
 * 전에는 차례로 고치는 길이 그만둔 셈만 기다려, 느린 기기나 큰 모형에서 답이 없는 채로 짓다가 까닭 없이 「하지 못함」이 되었다
 */
export class LastRun {
  private job: Promise<void> | null = null;
  begin(job: Promise<void>): Promise<void> {
    return (this.job = job);
  }
  /** 지금 도는 셈과, 기다리는 사이에 시작한 셈까지 모두 끝날 때까지 */
  async settled(): Promise<void> {
    for (let p = this.job; p; p = p === this.job ? null : this.job) await p;
  }
}
/** 점검의 모형. 그만두었으면 null */
export async function modelFor(d: SkpDoc, list: PlateList, furn: FurnView, goods: Goods, alive: () => boolean): Promise<Model | null> {
  const sign = JSON.stringify([furn.sidesSign, document.documentElement.lang, goods.map((x) => [mixText(x.name), x.own])]);
  const { units } = furn;
  // 640차: 철물로 셀 것을 고치면 부품의 번호가 다시 매겨지는데, 철물은 아직 앞의 번호다. 곧 새 목록이 와 처음부터 다시 센다
  if (goods.some((x) => x.own.some((i) => i >= furn.aparts.length))) return null;
  const had = made.get(furn);
  if (had && had.list === list && had.units === units && had.sign === sign) return had.model;
  const model = (await pace(modelOf(d, list, furn, goods), alive)) ?? null;
  if (model && alive()) made.set(furn, { list, units, sign, model });
  return model;
}
/** 부품 여럿의 이름(616차: fitview.ts도 서랍을 부르는 데 쓴다): 하나면 「7번 옆판 [2/4]」, 여럿이면 번호들 */
export function partsName(m: Pick<Model, 'aparts'>, list: PlateList, furn: Pick<FurnView, 'aparts'>, own: readonly number[]): Mixed {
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
/** 두 문짝이 나란히 마주 보나 */
const doorsFace = (a: Leaf, b: Leaf, axis: 0 | 2): boolean => Math.min(a.hi[axis], b.hi[axis]) - Math.max(a.lo[axis], b.lo[axis]) > 0.5 * (a.hi[axis] - a.lo[axis]);
type Box = readonly [lo: V3, hi: V3];
/** 철물이 판들 밖으로 나갈 수 있는 거리(mm). 더 나가면 벽이나 바닥이다 */
const BEYOND = 200;
/** 639차: 판들 밖으로 나와도 가구에 달린 것으로 볼 가장 큰 것: 노브(mm) */
const KNOB = 60;
/** 세운 판으로 볼 높이(mm) */
const STAND = 200;
/** 벽이나 슬래브로 볼 판: 두께와 폭(mm) */
const WALL = [60, 600] as const;
const FOLDS: Readonly<Record<Hinge, string>> = { left: '왼쪽에 단 접는 문', right: '오른쪽에 단 접는 문', up: '위쪽에 단 접는 문', down: '아래쪽에 단 접는 문' };
const PLAY = ['위쪽 레일과의 틈', '아래쪽 레일과의 틈', '레일과의 앞뒤 틈'] as const;
/** 폭이 다른 접는 문이 이만큼 덜 접히면 적는다(도). 폭이 1 mm만 달라도 3°쯤은 덜 접힌다 */
const SHORT = 10;
const SIDES: Readonly<Record<Hinge, string>> = { left: '왼쪽 경첩으로 여는 문', right: '오른쪽 경첩으로 여는 문', up: '위쪽 경첩으로 여는 문', down: '아래쪽 경첩으로 여는 문' };

/** 626차: 문으로 세지 않은 큰 앞판이 있을 때의 말 */
export const LED = (n: number): string => `경첩이 없는 큰 판 ${fmtCount(n)}짝은 바로 뒤 서랍의 앞판으로 봄: 문이면 「만들기 전 점검」의 문을 여는 법에서 여는 쪽을 고르세요`;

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
  /** 613차: 철물 구멍의 틀로 견준 것. 기억한 틀이 없으면 null */
  sets?: { finds: SetsFind[]; seen: Mixed[] } | null;
  /** 616차: 놓인 판의 자세(convert/lays.ts) */
  layAt?: (row: number, nth: number) => PlateLay | null;
  /** 618차: 재질과 철물, 판마다 넣은 값 */
  bears?: BearAsk | null;
}
export interface Report {
  finds: Find[];
  /** 본 것과 보지 못한 것 */
  seen: Record<Key, Mixed[]>;
  /** 618차: 셈한 누운 판들(3D의 색) */
  sagged: Sagged[];
  /** 626차: 가구마다의 넘어짐(값을 넣지 않아 보지 않았으면 빈 목록)과, 서랍의 앞판으로 본 문짝들 */
  tipped: Tipped[];
  led: ReadonlySet<Leaf>;
  /** 626차: 보지 못했거나 재기만 한 것. own: 그 부품들(solids의 번호). null이면 모형 전체. go: 고칠 칸 */
  blind: { own: readonly number[] | null; text: Mixed; go: 'nest' | 'bars' | 'lap' | 'ways' | 'edges' }[];
}

/** 626차: 고른 여는 법에 따라 상자보다 아주 큰 앞판을 그 서랍의 것으로 옮긴 모형(clash.ts lidded). led: 앞판으로 옮긴 문짝들 */
export function settled(model: Model, way: (key: string) => Way): { model: Model; led: Set<Leaf> } {
  const keys = new Map(model.doors.map((x) => [x.leaf, x.key]));
  const led = new Set<Leaf>();
  const units = model.units.map((u) => { const { fronts, lids } = lidded(u, (x) => !!way(keys.get(x) ?? '')); for (const { lid } of lids.values()) if (lid) led.add(lid); return { ...u, fronts }; });
  return { model: { ...model, units }, led };
}

export function* checkAll({ d, list, furn, model: drawn, shapes, values, ways, boards, bars, sets, layAt, bears }: CheckAsk): Generator<void, Report> {
  const keys = new Map(drawn.doors.map((x) => [x.leaf, x.key]));
  const { model, led } = settled(drawn, (key) => ways.get(key) ?? '');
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
  const moving = new Set(model.units.flatMap(({ fronts: { leaves, drawers } }) => [...leaves, ...drawers].flatMap((x) => [...x.own, ...x.along])));
  const blind: Report['blind'] = [];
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
  /** 620차 검토: 벽이나 슬래브(두껍고 넓은 판, 두께 없이 그린 면)의 밑은 바닥이 아니다. 전에는 바닥 아래까지 그린 벽에 붙은 장이 있으면 벽의 밑을 바닥으로 보고, 바닥에 선 곁의 장을 떠 있다고 했다 */
  const built = (i: number): boolean => {
    const { size } = list.rows[furn.aparts[model.aparts[i]![0]!]!.row] ?? {};
    if (size) return size[2] >= WALL[0] && size[1] >= WALL[1];
    const [low, , high] = [0, 1, 2].map((c) => boxes[i]![1][c]! - boxes[i]![0][c]!).sort((p, q) => p - q) as [number, number, number];
    return !solids[i]!.hard && low < 0.5 && high >= WALL[1];
  };
  const bases = [...(main.size ? main : met.groups)];
  const stood = bases.flatMap((g) => { const l = g.filter((i) => !built(i)); return l.length ? [l] : []; });
  const floor = (stood.length ? stood : bases).reduce((m, g) => Math.min(m, lowOf(g)), Infinity);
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
    const near: Omit<Afloat, 'own'> = nearest(solids, g, moving);
    yield;
    const text = near.to < 0 || !Number.isFinite(near.gap) ? ['닿는 부품도 마주 보는 부품도 없음'] : joinMixed([['닿는 부품이 없음'], [`가장 가까운 것까지 ${fine(near.gap)} ${unit}`]]);
    add('float', own, near.to < 0 || !Number.isFinite(near.gap) ? null : [near.to], text, Number.isFinite(near.gap) ? near.gap : 0, { at: null });
  }
  look('float', [`부품 ${fmtCount(whole)}개를 봄`], ['문과 서랍, 바닥에 놓인 것은 떠 있는 것으로 보지 않음']);

  // ── 문과 서랍, 경첩 ──
  const count = { doors: 0, guess: 0, still: 0, hung: 0, drawers: 0, slid: 0, folds: 0 };
  const lost: Mixed[] = [];
  /** 이름과 길이: 「드나드는 폭 562 mm」 */
  const long = (name: string, mm: number): Mixed => mix`${F(uiText(name))} ${F(`${fine(mm)} ${unit}`)}`;
  /** 607차: 잰 치수의 글과, 같은 글의 수 */
  const sized = new Map<string, number>();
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
  const every: ReturnType<typeof actsOf>[] = [];
  for (const { unit: unit_, ask, sight, fronts } of model.units) {
    const acts = actsOf(fronts, (x) => ways.get(keys.get(x)!) ?? '');
    every.push(acts);
    /** 문마다 볼 쪽들과, 그쪽으로 열리는 각 */
    const opens = new Map<Leaf, { m: Motion; deg: number }[]>();
    const away: Leaf[] = [...acts.slides.flat(), ...acts.folds.flatMap((x) => x.runs[0]!.leaves)];
    count.still += acts.still.length;
    for (const x of acts.still) if (x.lost) { lost.push(partsName(model, list, furn, x.leaf.own)); blind.push({ own: x.leaf.own, text: ['이어 접는다고 골랐지만 그쪽에 문짝이 없어 열어 보지 않음'], go: 'ways' }); }
    const pinch = function* (leaf: Leaf, read: Hinge | null): Generator<void> {
      const snags: Snag[] = yield* snagsOf(sight, { ...leaf, read }, fronts.drawers, ask.own, values.thin);
      if (leaf.irons.length || snags.length || leaf.read) count.hung++;
      for (const { iron, part, over, cup, left } of snags) {
        if (left !== undefined) add('hinge', [iron], [part], left > 0 ? [`경첩이 문의 앞면까지 ${fine(left)} ${unit} 남김`] : [`경첩이 문의 앞면으로 ${fine(-left)} ${unit} 나옴`], left, { at: null });
        else if (cup) add('hinge', leaf.own.slice(0, 1), [part], [`문의 컵 자리와 높이가 ${fine(over!)} ${unit} 겹침`], over!, { at: null });
        else add('hinge', [iron], [part], [`${fine(over!)} ${unit} 겹침`], over!, { at: null });
      }
      yield;
    };
    for (const { leaf, sides, guess } of acts.swings) {
      count.doors++;
      if (guess) count.guess++;
      const l: { m: Motion; deg: number }[] = [];
      for (const side of sides) {
        const m = motionOf(sight, leaf, side);
        const hit = yield* swingOf(sight, leaf, m, values.angle, rooms);
        l.push({ m, deg: Math.min(values.angle, hit?.at ?? values.angle) });
        if (!hit) continue;
        add('swing', leaf.own, [hit.to], joinMixed([[SIDES[side]], [`${fmtNum(hit.at, 1)}° 열렸을 때 걸림`], ...(leaf.along.includes(hit.by) ? [['문에 단 것이 걸림']] : []), ...(guess ? [['경첩을 찾지 못해 그쪽으로도 열어 봄']] : [])]), hit.at, { at: null, moved: [swung(sight, leaf, m, hit.at)] }, true);
      }
      opens.set(leaf, l);
      yield* pinch(leaf, sides.length === 1 && !guess ? sides[0]! : null);
    }
    // ── 607차: 미는 문과 접는 문 ──
    const flat = (l: readonly Leaf[]): number[] => l.flatMap((x) => x.own);
    /** 잰 것 한 줄: 「가구 1 · 3, 4번: 겹치는 폭 40 mm · …」 */
    const tell = (l: readonly Leaf[], what: Mixed[]): void => {
      const who_ = joinMixed([...(unit_ ? [mix`가구 ${F(String(unit_.no))}`] : []), partsName(model, list, furn, l.map((x) => x.own[0]!))]);
      const text = mixText(mix`${F(mixText(who_))}: ${F(mixText(joinMixed(what)))}`);
      sized.set(text, (sized.get(text) ?? 0) + 1);
    };
    const under = (a: readonly number[], b: readonly number[] | null, name: string, v: number, least: number, moved: Moved[] = []): void => {
      if (least > 0 && v < least - 0.01) add('fit', a, b, joinMixed([long(name, v), long('넣은 하한', least)]), v, { at: null, moved });
    };
    const posedAt = (l: readonly Open[]): Moved[] => l.map((o) => ({ own: [...o.leaf.own, ...o.leaf.along], go: back(sight, o.go!) }));
    const tracks: Track[] = [];
    for (const l of acts.slides) {
      const t = yield* trackOf(sight, fronts, ask.own, l, rooms);
      if (!(values.lap > 0 && values.pass > 0 && values.play > 0)) blind.push({ own: l.flatMap((x) => x.own), text: ['미닫이와 접는 문의 하한을 넣지 않아 폭과 틈은 재기만 함'], go: 'lap' });
      tracks.push(t);
      count.slid += l.length;
      const met = new Set<string>();
      for (const { leaf, dir, at, hit, early } of t.runs) {
        if (!hit || !early) continue;
        // 한 손잡이에 두 문짝이 서로 걸리는 것은 한 번만
        const pair = [hit.by, hit.to].sort((p, q) => p - q).join();
        if (met.has(pair)) continue;
        met.add(pair);
        add('swing', leaf.own, [hit.to], joinMixed([[dir < 0 ? '왼쪽으로 미는 문' : '오른쪽으로 미는 문'], [`${n(at)} ${unit} 밀었을 때 걸림`], ...(leaf.along.includes(hit.by) ? [['문에 단 것이 걸림']] : [])]), at, { at: null, moved: [{ own: [...leaf.own, ...leaf.along], go: back(sight, slideBy(dir * at)) }] });
      }
      for (const { a, b, by } of t.laps) under(a.own, b.own, '겹치는 폭', by, values.lap);
      under(flat(l), null, '드나드는 폭', t.pass, values.pass, posedAt(pushedAt(t, t.pushed.reduce((p, q) => (q.to - q.from > p.to - p.from ? q : p)))));
      const sides = PLAY.flatMap((name, k) => { const v = t.play[k as 0]; return v === null ? [] : [{ name, v }]; });
      for (const { name, v } of sides) under(flat(l), null, name, v, values.play);
      tell(l, [...t.laps.map((x) => long('겹치는 폭', x.by)), long('드나드는 폭', t.pass), ...(sides.length ? sides.map((x) => long(x.name, x.v)) : [['레일과의 틈을 재지 못함']])]);
      yield;
    }
    /** 접는 문마다 볼 법들과 접힌 자세 */
    const folded: { f: Folding; deg: number; edge: number; far: number; out: number }[][] = [];
    for (const { runs, guess } of acts.folds) {
      count.folds++;
      if (guess) count.guess++;
      const l: (typeof folded)[number] = [];
      for (const run of runs) {
        const f = foldingOf(sight, run, fronts.joints);
        const most = Math.min(90, values.angle);
        const { hit, bound, deg } = yield* foldOf(sight, f, most, rooms);
        const pose = foldedAt(f, deg);
        const moved = posedAt(pose);
        const ask_ = guess ? [['경첩을 찾지 못해 그쪽으로도 열어 봄']] : [];
        if (hit) add('swing', flat(run.leaves).filter((i) => i !== hit.to), [hit.to], joinMixed([[FOLDS[run.side]], [`${fmtNum(hit.at, 1)}° 접었을 때 걸림`], ...(run.leaves.some((x) => x.along.includes(hit.by)) ? [['문에 단 것이 걸림']] : []), ...ask_]), hit.at, { at: null, moved }, true);
        else if (bound !== null && bound < most - SHORT) add('swing', flat(run.leaves), null, joinMixed([[FOLDS[run.side]], [`${fmtNum(bound, 1)}°에서 더 접히지 않음`], ['문짝의 폭이 달라 끝이 레일에서 벗어남'], ...ask_]), bound, { at: null, moved }, true);
        const { edge, out } = stackOf(sight, f, deg);
        const [box, [o0, o1]] = [hull(run.leaves), openingOf(sight, fronts, ask.own, run.leaves, f.m.a)];
        l.push({ f, deg, edge: f.m.s > 0 ? Math.max(edge, o0) : Math.min(edge, o1), far: f.m.s > 0 ? Math.min(o1, box.hi[f.m.a]) : Math.max(o0, box.lo[f.m.a]), out });
        yield;
      }
      folded.push(l);
      for (const leaf of runs[0]!.leaves.slice(0, 1)) yield* pinch(leaf, guess ? null : runs[0]!.side);
    }
    // 양쪽에서 접어 여는 것은 사이를 한 폭으로
    const done = new Set<number>();
    folded.forEach((l, k) => {
      if (done.has(k)) return;
      const [p] = l;
      const j = l.length > 1 ? -1 : folded.findIndex((q, i) => i > k && !done.has(i) && q.length === 1 && q[0]!.f.m.a === p!.f.m.a && q[0]!.f.m.s !== p!.f.m.s && Math.abs(q[0]!.far - p!.far) < 15 && doorsFace(p!.f.fold.leaves[0]!, q[0]!.f.fold.leaves[0]!, p!.f.m.axis));
      const two = j < 0 ? null : folded[j]![0]!;
      if (two) done.add(j);
      const leaves = [...p!.f.fold.leaves, ...(two?.f.fold.leaves ?? [])];
      if (!(values.pass > 0)) blind.push({ own: flat(leaves), text: ['미닫이와 접는 문의 하한을 넣지 않아 폭과 틈은 재기만 함'], go: 'lap' });
      const passes = two ? [Math.abs(two.edge - p!.edge)] : l.map((x) => Math.max(0, x.f.m.s * (x.far - x.edge)));
      const pass = passes.reduce((m, v) => Math.min(m, v), Infinity);
      under(flat(leaves), null, '드나드는 폭', pass, values.pass, [p!, ...(two ? [two] : [])].flatMap((x) => posedAt(foldedAt(x.f, x.deg))));
      const out_ = [...l, ...(two ? [two] : [])].reduce((m, x) => Math.max(m, x.out), 0);
      tell(leaves, [long('드나드는 폭', pass), long('접었을 때 앞으로 나오는 깊이', out_)]);
    });
    for (const drawer of fronts.drawers) {
      count.drawers++;
      const over = doorsOver(drawer, fronts.leaves);
      const doors = over.filter((x) => opens.has(x));
      const said = (hit: Hit, how: Mixed[], moved: Moved[]): void => {
        const y = sight.frame[1];
        add('pull', drawer.own, [hit.to], joinMixed([hit.at < 0.05 ? ['앞이 막혀 나오지 못함'] : [`앞으로 ${n(hit.at)} ${unit} 나온 뒤 걸림`], ...how]), hit.at, { at: null, moved: [{ own: [...drawer.own, ...drawer.along], go: (t) => t.map((v, k) => v - hit.at * y[k % 3]!) }, ...moved] });
      };
      const told = (hit: Hit, open: Open | null, guess: boolean): void => said(hit, open ? [[`문을 ${fmtNum(open.deg, 1)}° 열고 봄`], ...(guess ? [[SIDES[open.m.side]]] : [])] : [], open ? [swung(sight, open.leaf, open.m, open.deg)] : []);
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
      // 607차: 미닫이는 어느 쪽으로 다 밀어도 걸릴 때만, 접는 문은 다 접은 자리에서
      for (const t of tracks) {
        if (!t.leaves.some((x) => over.includes(x))) continue;
        const got = yield* pullBehind(sight, drawer, fronts.leaves, t, rooms);
        if (got && (!first || got.hit.at < first.at)) said(got.hit, [['미닫이를 끝까지 밀고 봄'], long('서랍의 폭', drawer.hi[0] - drawer.lo[0]), long('열린 폭', got.at.to - got.at.from)], posedAt(pushedAt(t, got.at)));
      }
      for (const l of folded) for (const { f, deg } of l) {
        if (!f.fold.leaves.some((x) => over.includes(x))) continue;
        const pose = foldedAt(f, deg);
        const hit = yield* pullOf(sight, drawer, fronts.leaves, pose, rooms, [], true);
        if (hit && (!first || hit.at < first.at)) said(hit, [[`문을 ${fmtNum(deg, 1)}° 접고 봄`], ...(l.length > 1 ? [[FOLDS[f.fold.side]]] : [])], posedAt(pose));
      }
      yield;
    }
  }
  look('swing', ...(count.doors ? [[`문 ${fmtCount(count.doors)}짝을 ${fmtNum(values.angle, 1)}°까지 열어 봄`]] : count.slid || count.folds ? [] : [['문으로 볼 것이 없음']]), ...(count.slid ? [[`미닫이 ${fmtCount(count.slid)}짝을 양옆으로 밀어 봄`]] : []), ...(count.folds ? [[`접는 문 ${fmtCount(count.folds)}벌을 접어 봄`]] : []), ...(count.guess ? [[`경첩을 찾지 못해 달 수 있는 쪽을 모두 본 문 ${fmtCount(count.guess)}짝`]] : []), ...(count.still ? [[`고정된 것으로 보고 열지 않은 것 ${fmtCount(count.still)}개`]] : []), ...(lost.length ? [mix`이어 접는다고 골랐지만 그쪽에 문짝이 없어 열지 않은 것: ${F(lost.map((m) => mixText(m)).join(', '))}`] : []));
  look('fit', ...(sized.size ? [...sized].map(([text, k]): Mixed => mix`${F(text)}${k > 1 ? ` × ${fmtCount(k)}` : ''}`) : [['미닫이도 접는 문도 찾지 못함']]));
  look('pull', count.drawers ? [`서랍 ${fmtCount(count.drawers)}개를 제 길이만큼 빼 봄`] : ['서랍으로 볼 통이 없음'], ...(led.size ? [[LED(led.size)] as Mixed] : []));
  look('hinge', count.hung ? [`경첩이나 컵 자리가 있는 문 ${fmtCount(count.hung)}짝을 봄`] : ['경첩도 컵 자리도 찾지 못해 보지 못함']);

  // ── 618차: 처짐과 넘어짐 ──
  let [sagged, tipped]: [Sagged[], Tipped[]] = [[], []];
  if (bears && values.bear) {
    const v = values.bear;
    const { inch } = heavyUnits(d.units);
    const [mass, force] = [(kg: number): string => (inch ? `${fmtNum(kg / LB, 1)} lb` : `${fmtNum(kg, 1)} kg`), (N: number): string => (inch ? `${fmtNum(N / LBF, 0)} lbf` : `${fmtNum(N, 0)} N`)];
    sagged = yield* sagAll(model, list, furn, bears, v);
    /** 받치는 것: 같은 법끼리 모아 */
    const propped = ({ lying }: Sagged): Mixed => {
      const by = new Map<Held, Set<Edge>>();
      for (const b of lying.bears) by.set(b.why, (by.get(b.why) ?? new Set()).add(b.edge));
      return joinMixed([...by].map(([why, l]): Mixed => mix`${F([...l].map((e) => uiText(EDGES[e])).join(', '))}: ${F(uiText(HELD[why]))}`), ', ');
    };
    const heap = (weight: string, from: string): Mixed => mix`그 가운데 한 자리에 몰린 것 ${F(weight)}(왼쪽 끝에서 ${F(from)})`;
    const told = (x: Sagged): Mixed[] => [
      [`${fine(x.sag)} ${unit} 처짐`], mix`폭 ${F(`${n(x.span)} ${unit}`)}의 ${F(fmtNum(x.span / x.sag, 0))}분의 1`, mix`놓은 무게 ${F(mass(x.kg))}`,
      ...(x.spot ? [heap(mass(x.spot.kg), `${n(x.spot.x)} ${unit}`)] : []),
      mix`받침 ${put(propped(x))}`,
      ...(x.lying.bands.length ? [['앞이나 밑에 붙인 띠까지 셈함']] : []), ...(x.lying.shy ? [['뒤에 닿기만 한 것은 받침으로 보지 않음']] : []),
      ...(x.other === null ? [] : [v.fixed ? mix`끝이 얹혔을 뿐이면 ${F(`${fine(x.other)} ${unit}`)}` : mix`끝이 완전히 물렸으면 ${F(`${fine(x.other)} ${unit}`)}`]), ...(x.self ? [] : [['밀도를 넣지 않아 제 무게는 빠짐']]), ...(x.even ? [['정사각형이라 결을 더 처지는 쪽으로 봄']] : []),
    ];
    const lines = new Map<string, number>();
    const say = (m: Mixed): void => { lines.set(mixText(m), (lines.get(mixText(m)) ?? 0) + 1); };
    for (const x of sagged) {
      if (x.lack) continue;
      if (x.ratio === null || x.ratio <= 1) { say(mix`${F(mixText(partsName(model, list, furn, [x.k])))}: ${put(joinMixed(told(x)))}`); continue; }
      const { thick, wide, mid } = x.fixes;
      const to = (mm: number): string => `${fine(mm)} ${unit}`;
      add('sag', [x.k], null, joinMixed([...told(x), ...(thick ? [mix`두께 ${F(`${n(x.lying.size[2])} → ${n(thick[0])} ${unit}`)}일 때 ${F(to(thick[1]))}`] : []), ...(wide ? [mix`폭 ${F(`${n(x.lying.size[0])} → ${n(wide[0])} ${unit}`)}일 때 ${F(to(wide[1]))}`] : []), ...(mid === undefined ? [] : [mix`가운데를 받치면 ${F(to(mid))}`])]), x.sag, { at: null });
      [...finds.values()].at(-1)!.sagged ??= x;
    }
    const lacks = (k: Sagged['lack']): Sagged[] => sagged.filter((x) => x.lack === k);
    const blanks = (l: readonly Sagged[]): Mixed => joinMixed([...new Map(l.map((x) => { const { mats: m } = list.rows[furn.aparts[model.aparts[x.k]![0]!]!.row]!; return [m.join('\n'), m.length ? joinMixed(m.map((q) => [nameText(q)]), ' / ') : (['재질 없음'] as Mixed)] as const; })).values()], ', ');
    const [load, stiff, hole, free] = (['load', 'e', 'hole', 'free'] as const).map(lacks) as [Sagged[], Sagged[], Sagged[], Sagged[]];
    look('sag', ...[...lines].map(([text, k]): Mixed => mix`${F(text)}${k > 1 ? ` × ${fmtCount(k)}` : ''}`), ...(sagged.length ? [] : [['누운 판이 없음']]), ...(load.length ? [[`하중을 넣지 않아 셈하지 않은 판 ${fmtCount(load.length)}개`]] : []), ...(stiff.length ? [mix`탄성 계수를 넣지 않아 셈하지 않은 재질: ${put(blanks(stiff))}`] : []),
      ...(hole.length ? [[`크게 뚫거나 따내 네모로 볼 수 없는 판 ${fmtCount(hole.length)}개는 셈하지 않음`]] : []), ...(free.length ? [mix`받치는 것을 찾지 못한 판: ${put(partsName(model, list, furn, free.map((x) => x.k)))}`] : []), ...(v.least === null && sagged.some((x) => !x.lack) ? [['봐주는 처짐을 넣지 않아 넘는지는 보지 않음']] : []));
    // ── 넘어짐 ──
    const blank = { hung: 0, foot: 0, dense: 0 };
    let hooked = false;
    tipped = yield* tipAll(model, list, furn, bears, v, every, sagged);
    for (const x of tipped) {
      const { unit: own, ask, sight } = model.units[x.unit]!;
      if (x.lack) { blank[x.lack]++; continue; }
      const who_: Mixed = own ? mix`가구 ${F(String(own.no))}` : ['가구'];
      const high = `${n(x.high)} ${unit}`;
      if (x.hung) {
        // 두 걸이와 자세 가운데 가장 큰 것
        const most = (of: (h: Hook) => number, how: 'plain' | 'pushed'): { v: number; pose: Pose } | null => x.hung!.reduce<{ v: number; pose: Pose } | null>((m, p) => { const l = p[how]; const top = l && Math.max(of(l[0]), of(l[1])); return top !== null && (!m || top > m.v + 1e-6) ? { v: top, pose: p.pose } : m; }, null);
        const say2 = (how: 'plain' | 'pushed'): Mixed[] => { const [down, pulled] = [most((h) => h.down, how), most((h) => h.out, how)]; return down && pulled ? [how === 'pushed' ? mix`끝을 ${F(force(v.push!))}의 힘으로 누르면 걸이 하나가 아래로 지는 힘 ${F(force(down.v))}(${F(uiText(POSES[down.pose]))})` : mix`걸이 하나가 아래로 지는 힘 ${F(force(down.v))}(${F(uiText(POSES[down.pose]))})`, mix`벽에서 빠지게 하는 힘 ${F(force(pulled.v))}(${F(uiText(POSES[pulled.pose]))})`] : []; };
        look('tip', mix`${put(who_)}: ${put(joinMixed([['벽에 건 장'], [F(mass(x.kg))], ...(x.goods === null ? [['하중을 넣지 않아 놓은 물건은 빠짐'] as Mixed] : [mix`놓은 물건 ${F(mass(x.goods!))}`]), ...say2('plain'), ...say2('pushed'), ...(x.bare ? [[`무게를 넣지 않은 철물 ${fmtCount(x.bare)}개는 빠짐`] as Mixed] : [])]))}`);
        hooked = true;
        continue;
      }
      for (const { pose, plain, pushed, moved } of x.poses) {
        if (!(plain.pull > 0) && !(pushed && pushed.pull > 0)) continue;
        const text = joinMixed([[POSES[pose]], plain.pull > 0 ? ['누르지 않아도 앞으로 넘어감'] : mix`끝을 ${F(force(v.push!))}의 힘으로 누르면 앞으로 넘어감`, ...(plain.pull > 0 ? [mix`벽에 거는 힘 ${F(force(plain.pull))}(바닥에서 ${F(high)})`] : []), ...(pushed && pushed.pull > 0 ? [plain.pull > 0 ? mix`끝을 ${F(force(v.push!))}의 힘으로 누르면 벽에 거는 힘 ${F(force(pushed.pull))}` : mix`벽에 거는 힘 ${F(force(pushed.pull))}(바닥에서 ${F(high)})`] : [])]);
        const all = [...ask.own, ...ask.hard];
        finds.set(JSON.stringify(['tip', x.unit, pose]), { kind: 'tip', a: who_, text, value: inch ? Math.max(plain.pull, pushed?.pull ?? 0) / LBF : Math.max(plain.pull, pushed?.pull ?? 0), in: inch ? 'lbf' : 'N', ids: [['', '']], places: [{ own: all, first: all.length, at: null, moved: moved.map((m) => ({ own: m.own, go: back(sight, m.go) })) }] });
      }
      const times = (t: Tipped['poses'][number]['plain']): string => (t.over > 0 ? fmtNum(Math.min(99, t.hold / t.over), 1) : '99+');
      look('tip', mix`${put(who_)}: ${put(joinMixed([[F(mass(x.kg))], mix`딛은 앞 끝에서 무게중심까지 ${F(`${n(x.back)} ${unit}`)}`, ...x.poses.filter((p) => p.pose !== 'shut').map((p): Mixed => mix`${F(uiText(POSES[p.pose]))} 버티는 힘이 넘기는 힘의 ${F(times(p.plain))}배${put(p.pushed ? mix`, 누르면 ${F(times(p.pushed))}배` : [])}`), ...(x.bare ? [[`무게를 넣지 않은 철물 ${fmtCount(x.bare)}개는 빠짐`]] : [])]))}`);
    }
    look('tip', ...(blank.dense ? [[`밀도를 넣지 않은 재질이 있어 셈하지 않은 가구 ${fmtCount(blank.dense)}개`]] : []), ...(blank.hung ? [[`바닥에 서지 않은 가구 ${fmtCount(blank.hung)}개는 걸이의 자리를 넣지 않아 보지 않음`]] : []), ...(hooked ? [['벽에 건 장은 두 끝에 걸이가 하나씩 있고 뒤의 아래 끝이 벽에 닿은 것으로 봄'], ['벽과 앵커가 버티는지는 보지 않음']] : []), ...(blank.foot ? [[`바닥에 닿은 데를 찾지 못한 가구 ${fmtCount(blank.foot)}개`]] : []), ['벽이나 옆 장에 걸지 않고 홀로 선 것으로 봄']);
  } else for (const k of ['sag', 'tip'] as const) look(k, ['셈에 드는 값을 넣지 않아 보지 않음']);
  yield;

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
    if (got.dim) blind.push({ own: rowPlaces(row).flatMap((x) => x.own), text: ['읽지 못한 가공이 있어 구멍과 홈을 다 보지 못함'], go: 'edges' });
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

  // ── 613차: 철물 구멍의 틀 ──
  for (const x of sets?.finds ?? []) {
    const own = 'own' in x.a ? solids.findIndex((_, k) => model.aparts[k]!.includes((x.a as { own: readonly number[] }).own[0]!)) : x.a.nth === undefined ? -1 : (at.get(`${x.a.row} ${x.a.nth}`) ?? -1);
    const b = x.b && at.get(`${x.b.row} ${x.b.nth}`);
    // 놓인 자세를 모르는 각재는 줄로만 적는다
    if (own < 0) { if ('row' in x.a) addRow('set', x.a.row, x.text, x.value); continue; }
    add('set', [own], b === undefined ? null : [b], x.text, x.value, { at: x.at ? (x.at.map((v, c) => v - model.base[c]! * model.mm) as V3) : null });
  }
  look('set', ...(sets?.seen ?? [['「철물 구멍의 틀」에 기억한 틀이 없어 보지 않음']]));
  yield;

  // ── 616차: 마주 보는 선반 구멍 줄 ──
  if (layAt) {
    const got = boardsOf(list, shapes).boards;
    const { mm } = model;
    const pulled = new Set(model.units.flatMap(({ fronts }) => fronts.drawers.flatMap((x) => x.own)));
    const uprights: Upright[] = [];
    const seats: { own: number; front: V3 | null }[] = [];
    const unitOf = new Map(model.units.flatMap(({ unit: u, ask }, k) => ask.own.map((i) => [i, { no: u?.no ?? 0, k }] as const)));
    for (const [row, r] of list.rows.entries()) {
      if (r.bar) continue;
      for (let nth = 0; nth < r.count; nth++) {
        const [l, own] = [layAt(row, nth), at.get(`${row} ${nth}`)];
        if (!l || own === undefined) continue;
        const u = unitOf.get(own);
        uprights.push({ board: got[row]!, nth, pose: { o: [l[0] * mm, l[1] * mm, l[2] * mm], x: [l[3], l[4], l[5]], y: [l[6], l[7], l[8]], h: [l[9], l[10], l[11]] }, unit: u?.no ?? 0, ...(pulled.has(own) ? { skip: true as const } : {}) });
        seats.push({ own, front: u ? model.units[u.k]!.ask.front : null });
      }
    }
    const pegs = yield* pegRows(uprights);
    /** 판의 앞쪽 변에서 줄까지 */
    const deep = ({ piece, at: p }: RowOf): Mixed => {
      const { front } = seats[piece]!;
      if (!front) return ['선반 구멍 줄'];
      const { board: { size }, pose } = uprights[piece]!;
      const along = (q: readonly number[]): number => q[0]! * front[0]! + q[1]! * front[1]!;
      const edge = [[0, 0], [size[0], 0], [0, size[1]], [size[0], size[1]]].reduce((m, [a, b]) => Math.max(m, along([0, 1].map((c) => pose.o[c]! + a! * pose.x[c]! + b! * pose.y[c]!))), -Infinity);
      return [`앞 변에서 ${n(edge - along(p))} ${unit}인 줄`];
    };
    const say = (x: RowMiss): Mixed => {
      const same = x.a.piece === x.b.piece;
      const [off, far] = [fine(Math.abs(x.by)), joinMixed([deep(x.a), ...(same ? [mix`견준 줄: ${F(mixText(deep(x.b)))}`] : [])])];
      const what: Mixed = x.kind === 'shift' ? [x.by > 0 ? `${off} ${unit} 높음` : `${off} ${unit} 낮음`] : x.kind === 'pitch' ? [`간격 ${fine(x.by)} ↔ ${fine(x.to!)} ${unit}`] : x.kind === 'hole' ? [x.by > 0 ? `구멍 하나가 ${off} ${unit} 높음` : `구멍 하나가 ${off} ${unit} 낮음`] : [`상대에 있는 구멍 ${fmtCount(x.n)}개가 없음`];
      return joinMixed([far, what, ...(x.kind === 'shift' && x.n > 1 ? [[`같은 만큼 어긋난 줄 ${fmtCount(x.n)}개`]] : [])]);
    };
    for (const x of pegs.miss) add('peg', [seats[x.a.piece]!.own], x.a.piece === x.b.piece ? null : [seats[x.b.piece]!.own], say(x), x.kind === 'pitch' ? Math.abs(x.by - x.to!) : x.kind === 'gone' ? x.n : Math.abs(x.by), { at: x.at.map((v, c) => v - model.base[c]! * mm) as V3 });
    look('peg', pegs.rows ? [`세운 판의 구멍 줄 ${fmtCount(pegs.rows)}개에서 ${fmtCount(pegs.pairs)}쌍을 견줌`] : ['세운 판에 같은 간격으로 늘어선 구멍 줄이 없음'], ...(pegs.lone.length ? [[`마주 보는 판에 짝이 없는 줄 ${fmtCount(pegs.lone.length)}개는 견주지 못함`]] : []));
    yield;
  }

  // ── 원판과 두께 ──
  const area = (l: readonly number[]): string => l.slice(0, 2).map(n).join(' × ');
  if (boards && 'why' in boards) { look('sheet', ['「원판에 앉히기」에 적은 원판의 크기를 읽지 못해 보지 못함']); blind.push({ own: null, text: ['「원판에 앉히기」에 적은 원판의 크기를 읽지 못해 보지 못함'], go: 'nest' }); }
  else if (boards) {
    for (const x of boards) addRow('sheet', x.row, joinMixed([[`재단 크기 ${area(x.size)} ${unit}`], [`원판의 쓸 수 있는 자리 ${area(x.room)} ${unit}`], ...(x.why === 'grain' ? [['돌리면 들지만 결을 지켜야 함']] : [])]), x.size[0]! - x.room[0]!);
    look('sheet', [`판 ${fmtCount(list.rows.filter((r) => !r.bar).length)}종을 「원판에 앉히기」의 원판과 견줌`]);
  }
  if (bars && 'why' in bars) { look('sheet', ['「각재 자르기」에 적은 원재의 길이를 읽지 못해 보지 못함']); blind.push({ own: null, text: ['「각재 자르기」에 적은 원재의 길이를 읽지 못해 보지 못함'], go: 'bars' }); }
  else if (bars) {
    for (const x of bars) addRow('sheet', x.row, joinMixed([[`길이 ${n(x.long)} ${unit}`], [`가장 긴 원재 ${n(x.room)} ${unit}`]]), x.long - x.room);
    look('sheet', [`각재 ${fmtCount(list.rows.filter((r) => r.bar).length)}종을 「각재 자르기」의 원재와 견줌`]);
  }
  for (const x of oddThick(list.rows, values.sizes)) {
    const t = list.rows[x.row]!.size[2];
    addRow('thick', x.row, joinMixed([[`두께 ${fine(t)} ${unit}`], x.count === undefined ? [`쓰는 두께 가운데 가장 가까운 것 ${fine(x.like!)} ${unit}`] : [`같은 재질의 다른 판 ${fmtCount(x.count)}개는 ${fine(x.like!)} ${unit}`]]), Math.abs(t - x.like!));
  }
  look('thick', [`판 ${fmtCount(list.rows.filter((r) => !r.bar).length)}종을 봄`], ...(values.sizes.length ? [] : [['쓰는 두께를 적지 않아 같은 재질끼리 1 mm 안에서 다른 것만 봄']]));
  return { finds: KEYS.flatMap((k) => [...finds.values()].filter((x) => x.kind === k)), seen, sagged, tipped, led, blind };
}
