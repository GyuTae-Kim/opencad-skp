/**
 * 622차: 칠하기의 셈(DOM 없음) — 칠할 부품과 면을 고르고, 그 넓이에서 도료마다 드는 양과 살 통, 말릴 때 늘어놓을 자리와 나눠 칠하는 횟수를 낸다. 면마다의 넓이와 가려진 데는 convert/coats.ts, 화면은 paintview.ts, 기억은 paintstore.ts다.
 * 전에는 도료를 감으로 샀다. 양면을 한 면으로 세거나, 붙어서 가려지는 면까지 칠하는 양으로 셈하기 쉬웠다.
 *
 * - 고르기는 놓인 부품 하나하나다: 같은 번호의 판도 왼쪽과 오른쪽에서 가려지는 데가 다르다. 재질과 가구로 넓게 고르고, 줄마다 고친 것이 먼저다
 * - 칠하는 넓이는 고른 면의 넓이에서 가려진 몫을 뺀 것이다. 「붙는 면도」를 고르면 빼지 않는다
 * - 드는 양 = 넓이 × 바르는 횟수 ÷ 1 L로 칠하는 넓이 ÷ (1 − 버리는 몫). 버리는 몫은 통에서 나간 것 가운데의 몫이라 나눈다. 통은 올려서 센다. 넣지 않은 값이 있으면 셈하지 않는다
 * - 앞과 뒤를 모두 칠하는 부품은 한 번 바를 때마다 뒤집어 두 번 놓는다. 한 번에 늘어놓을 수 있는 자리를 넣으면, 넓은 것부터 들어가는 데에 놓아 몇 번으로 나누는지 센다. 가장 적은 횟수라고 말하지 않고 그보다 적을 수 없는 횟수(least)를 함께 준다
 * - 일의 양: 부품의 수. 나누기만 부품의 수 × 나눈 횟수
 */
import { type Coat, COAT_SIDES, type CoatPiece } from '../convert/coats';
import { type Apart, boxOf, pieceOf } from './apartmesh';
import { paintKey } from './costkey';
import type { CostLine } from './costs';
import type { SkpDoc } from './doc';
import { fileText as F, type FileText, joinMixed, mix, type Mixed } from './filetext';
import { rowMark } from './finishjob';
import { fmtNum } from './format';
import { uiText } from './i18n';
import type { Unit } from './owners';
import type { Faces, Paint } from './paintstore';
import { noOf } from './partno';
import type { PlateLay, PlateList } from './protocol';
import { mmPerSceneUnit } from './units';

export const has = (f: Faces, k: number): boolean => !!(f & (1 << k));
/** 1 ft²의 m²와 1 갤런의 L */
export const [FT2, GAL] = [0.09290304, 3.785411784] as const;
/** 넓이(mm²)와 통의 크기(L)를 글로: 인치 모형은 ft²와 갤런 */
export const areaText = (mm2: number, inch: boolean): string => `${fmtNum(mm2 / 1e6 / (inch ? FT2 : 1), 3)} ${inch ? 'ft²' : 'm²'}`;
export const volText = (litres: number, inch: boolean): string => `${fmtNum(litres / (inch ? GAL : 1), 3)} ${inch ? 'gal' : 'L'}`;

/** 셈에 줄 부품들(aparts의 차례)과, 저마다 aparts의 몇째인가. 철물은 떼고 칠하므로 주지 않는다. 목록에 없는 것(벽 · 휜 판)은 가리는 것으로만 쓴다 */
export function coatPieces(d: SkpDoc, list: Pick<PlateList, 'rows'>, aparts: readonly Apart[], layAt: (row: number, nth: number) => PlateLay | null, iron: ReadonlySet<number>): { pieces: CoatPiece[]; at: number[] } {
  const mm = mmPerSceneUnit(d.scene.units);
  const at = aparts.flatMap((a, k) => (a.aside || iron.has(k) ? [] : [k]));
  const base = at.length ? boxOf(d, aparts[at[0]!]!).min : [0, 0, 0];
  return {
    at,
    pieces: at.map((k): CoatPiece => {
      const a = aparts[k]!;
      const lay = a.row >= 0 && !list.rows[a.row]!.bar ? layAt(a.row, a.nth) : null;
      return { tris: pieceOf(d, a, base).tris, lay: lay && lay.map((v, i) => (i < 3 ? (v - base[i]!) * mm : v)) };
    }),
  };
}

/** 무엇을 칠하나. mats: 재질의 이름(빈 글은 칠하지 않은 것), unit: 그 가구만(0은 어느 가구에도 들지 않은 것, null이면 모두), rows: 줄의 지문마다 고친 면(0이면 칠하지 않음) */
export interface PaintPick {
  mats: ReadonlySet<string>;
  unit: number | null;
  faces: Faces;
  glue: boolean;
  rows: ReadonlyMap<string, Faces>;
}
/** 칠할 부품 하나 */
export interface PaintPart {
  /** aparts의 몇째 */
  k: number;
  row: number;
  nth: number;
  unit: number;
  faces: Faces;
  /** 쪽마다 칠할 넓이와, 그 쪽의 가려진 넓이(mm²). 고르지 않은 쪽은 0 */
  own: number[];
  hid: number[];
  sum: number;
  /** 눕혀 놓을 자리(mm²)와, 뒤집어 두 번 놓나 */
  lay: number;
  flip: boolean;
}
/** 줄마다의 지문. 좌우가 바뀐 문처럼 이름과 크기가 같은 줄이 여럿이면 번호의 차례로 「~2」를 붙인다: 붙이지 않으면 한 줄을 고칠 때 짝까지 바뀐다 */
export function marksOf(rows: PlateList['rows']): string[] {
  const met = new Map<string, number>();
  const out: string[] = [];
  for (const k of rows.map((_, i) => i).sort((a, b) => noOf(rows, a) - noOf(rows, b))) { const mark = rowMark(rows[k]!); const n = (met.get(mark) ?? 0) + 1; met.set(mark, n); out[k] = n > 1 ? `${mark}~${n}` : mark; }
  return out;
}
/** 줄이 재질과 줄의 고친 것으로 뽑혔나. 뽑히지 않았으면 0. mark: marksOf의 것 */
export function facesFor(pick: PaintPick, r: PlateList['rows'][number], mark: string): Faces {
  const own = pick.rows.get(mark);
  if (own !== undefined) return own;
  return (r.mats.length ? r.mats.some((m) => pick.mats.has(m)) : pick.mats.has('')) ? pick.faces : 0;
}
/** coats: 부품마다의 면(at의 차례), unitOf: 든 가구의 번호(들지 않으면 0), taken: 칠할 부품인가(새로 자를 것만 고른 때) */
export function partsOf({ list, aparts, coats, at, pick, unitOf, taken = () => true }: { list: Pick<PlateList, 'rows'>; aparts: readonly Apart[]; coats: readonly Coat[]; at: readonly number[]; pick: PaintPick; unitOf: (row: number, nth: number) => number; taken?: (row: number, nth: number) => boolean }): PaintPart[] {
  const marks = marksOf(list.rows);
  const faces = list.rows.map((r, k) => facesFor(pick, r, marks[k]!));
  return at.flatMap((k, i): PaintPart[] => {
    const { row, nth } = aparts[k]!;
    if (row < 0 || !faces[row] || !taken(row, nth)) return [];
    const unit = unitOf(row, nth);
    // 줄에서 고른 것은 가구를 고른 것보다 먼저다
    if (pick.unit !== null && unit !== pick.unit && !pick.rows.has(marks[row]!)) return [];
    const { sums } = coats[i]!;
    const own = COAT_SIDES.map((_, s) => (has(faces[row]!, s) ? Math.max(0, sums[s]!.area - (pick.glue ? 0 : sums[s]!.hid)) : 0));
    const sum = own.reduce((a, b) => a + b, 0);
    // 고른 쪽이 모두 가려졌거나 구멍이 없는 판의 안쪽만 골랐다: 칠할 것이 없다
    if (sum < 1) return [];
    const { size, bar } = list.rows[row]!;
    // 각재는 네 옆을 모두 칠하므로 한 번에 한쪽이 바닥에 닿는다
    return [{ k, row, nth, unit, faces: faces[row]!, own, hid: sums.map((x) => x.hid), sum, lay: size[0] * size[1], flip: bar ? own[2]! > 0 : own[0]! > EPS && own[1]! > EPS }];
  }).sort((a, b) => a.row - b.row || a.nth - b.nth);
}
/** 이보다 좁은 데는 칠할 것이 없는 것으로 본다(mm²) */
const EPS = 100;

export interface Needed {
  /** 드는 양(L). 넣지 않은 값이 있으면 null */
  litres: number | null;
  /** 살 통의 수. 통의 크기를 넣지 않았으면 null */
  cans: number | null;
}
/** area: 한 번 바를 넓이(mm²) */
export function neededOf(area: number, { coats, cover, loss, can }: Paint): Needed {
  if (!coats || !cover || loss === null || loss >= 100) return { litres: null, cans: null };
  const litres = ((area / 1e6) * coats) / cover / (1 - loss / 100);
  return { litres, cans: can ? Math.ceil(litres / can - 1e-9) : null };
}

/** 도료마다 살 통의 줄(재료비 셈)과 세지 못한 것. by: 가구나 현장마다의 넓이(mm²), called: 도료의 이름, size: 통의 크기를 글로. 623차: 여러 현장의 모음도 쓴다 */
export function paintLines(paints: readonly Paint[], by: ReadonlyMap<Unit | null, number>, called: (p: Paint) => FileText, size: (litres: number) => string): { lines: CostLine[]; missing: Mixed[] } {
  const area = [...by.values()].reduce((s, v) => s + v, 0);
  const [lines, missing]: [CostLine[], Mixed[]] = [[], []];
  if (!paints.length) missing.push(['도료: 칠할 부품은 골랐지만 도료를 적지 않았습니다. 「칠하기」에서 적으면 셉니다.']);
  for (const p of paints) {
    const { cans } = neededOf(area, p);
    if (cans === null) missing.push(mix`도료 ${called(p)}: 횟수와 칠하는 넓이, 버리는 몫, 통의 크기를 모두 넣으면 셉니다.`);
    else if (cans) lines.push({ key: paintKey(p.name, p.can!), group: 'paint', say: joinMixed([[called(p)], [F(size(p.can!))]]), n: cans, per: 'can', by });
  }
  return { lines, missing };
}
/** 이름을 적지 않은 도료의 이름 */
export const calledPaint = (p: Pick<Paint, 'name'>): FileText => F(p.name.trim() || uiText('이름 없는 도료'));

/** 한 번에 늘어놓을 수 있는 자리(mm²)로 나눈 것: 넓은 것부터 들어가는 데에. least: 이보다 적을 수는 없다, over: 하나가 그 자리보다 큰 것의 수 */
export function roundsOf(lays: readonly number[], room: number): { n: number; least: number; over: number } {
  const left: number[] = [];
  let over = 0;
  for (const v of [...lays].sort((a, b) => b - a)) {
    if (v > room + 1e-6) { over++; continue; }
    const k = left.findIndex((r) => r >= v - 1e-6);
    if (k < 0) left.push(room - v);
    else left[k]! -= v;
  }
  const fit = lays.filter((v) => v <= room + 1e-6);
  // 자리의 반보다 큰 것끼리는 함께 놓을 수 없다
  return { n: left.length, least: Math.max(Math.ceil(fit.reduce((s, v) => s + v, 0) / room - 1e-9), fit.filter((v) => 2 * v > room + 1e-6).length), over };
}
/** 똑같이 칠하는 것끼리 한 줄에: 줄과 면마다의 넓이(1 mm²까지)가 같은 것 */
export interface PaintRow extends Omit<PaintPart, 'k' | 'nth' | 'unit'> {
  parts: PaintPart[];
}
export function rowsOf(parts: readonly PaintPart[]): PaintRow[] {
  const out: PaintRow[] = [];
  const by = new Map<string, PaintRow[]>();
  for (const p of parts) {
    // 가려진 넓이의 끝자리는 놓인 자세마다 조금 다르다. 623차: 10 mm²로 반올림한 글로 묶으면 경계에 걸린 같은 부품이 두 줄로 갈린다
    const key = `${p.row} ${p.faces}`;
    const kin = by.get(key) ?? [];
    by.set(key, kin);
    const had = kin.find((x) => x.own.every((v, s) => Math.abs(v - p.own[s]!) <= 10));
    if (had) { had.parts.push(p); continue; }
    const { k: _, nth: __, unit: ___, ...rest } = p;
    void _; void __; void ___;
    const one = { ...rest, parts: [p] };
    kin.push(one);
    out.push(one);
  }
  return out;
}
