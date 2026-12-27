/**
 * 611차: 무늬를 이을 문짝과 서랍 앞판을 찾고, 고른 묶음을 원판에 앉힐 꼴로 짓는 셈(DOM 없음). 자리를 셈하는 것은 convert/match.ts, 화면은 matchview.ts, 앉히는 것은 nestview.ts다.
 *
 * - 문과 서랍은 만들기 전 점검이 찾은 것 그대로다(checkjob.ts modelOf). 앞을 보는 판이면 문이 아니어도(고정판 · 옆 마감) 손으로 더할 수 있다
 * - 같은 면: 앞을 보는 쪽이 같고 보이는 면의 깊이가 1.5 mm 안에서 같은 것. 옆 가구의 문까지 본다. 돌아서 있는 가구나 아무 각으로 놓은 가구는 저마다의 오른쪽과 위로 본다
 * - 묶을 것을 권하는 조건: 두께와 재질이 같고, 긴 쪽(결)이 같은 쪽을 보고, 사이가 10 mm까지이고, 맞댄 변이 반 넘게 겹치는 것(스스로 정한 값이라 화면에 적는다). 90° 돌려도 되게 한 판은 결이 없는 것이라 권하지 않는다.
 *   저절로 묶지 않는다: 사람이 눌러야 묶음이 된다
 * - 묶음은 모형에 놓인 대로 잇거나, 사람이 정한 차례대로 한 줄로 세워 잇는다(모퉁이를 도는 문, 눕혀 그린 문)
 * - 못 묶는 까닭은 부품의 번호와 함께 말한다. 까닭이 있는 묶음은 앉히지 않는다
 * - 일의 양: 판의 수와, 같은 면에 놓인 문짝 수의 제곱
 */
import { breaks, frontRect, type FrontPiece, type Grain, lineUp, type MatchAsk, reading, type Rect } from '../convert/match';
import type { TurnPick } from '../convert/nest';
import type { V3 } from '../convert/remesh';
import { modelOf } from './checkjob';
import type { SkpDoc } from './doc';
import { fileText as F, mix, type Mixed, nameText } from './filetext';
import { fmtCount } from './format';
import type { FurnView, Unit } from './furnview';
import type { KeptMatch } from './keep';
import { mixText } from './i18n';
import { noOf, noText } from './partno';
import type { PlateLay, PlateList, PlateRow } from './protocol';
import { keyOf } from './shopmarks';
import { mmPerSceneUnit } from './units';

/** 앞을 보는 판 하나 */
export interface Board {
  id: string;
  row: number;
  nth: number;
  unit: Unit | null;
  /** 문이나 서랍 앞판(권할 것) */
  front: boolean;
  /** 같은 면의 번호와, 그 면에서 본 자리 */
  plane: number;
  piece: FrontPiece;
  /** 마감한 네모 */
  rect: Rect;
}
/** 앞에서 보아 비스듬히 놓였거나, 앞을 보지 않는 판 */
export type Odd = 'lean' | 'side';
export interface Boards {
  all: Board[];
  odd: Map<string, Odd>;
}
/** 권할 때 볼 사이(mm)와, 한 면으로 볼 깊이의 차이, 나란한 것으로 볼 차이(0.5°의 코사인) */
export const NEAR = 10;
const [DEEP, SAME] = [1.5, 0.99996];
/** 쌓인 앞판 가운데 이보다 좁은 것은 앞판이 아니라 덧댄 띠로 본다(mm) */
const STRIP = 60;
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** 앞을 보는 판들. layAt: 그 줄의 몇째 판의 자세(convert/lays.ts) */
export function* boardsIn(d: SkpDoc, list: PlateList, furn: Pick<FurnView, 'aparts' | 'units' | 'facing' | 'idOf'>, goods: Parameters<typeof modelOf>[3], layAt: (row: number, nth: number) => PlateLay | null): Generator<void, Boards> {
  const model = yield* modelOf(d, list, furn, goods);
  const mm = mmPerSceneUnit(d.scene.units);
  const [all, odd]: [Board[], Boards['odd']] = [[], new Map()];
  const planes: { front: V3; right: V3; deep: number }[] = [];
  const ids = new Map<string, number>();
  for (const { unit, ask, sight, fronts } of model.units) {
    /**
     * 문짝과 서랍마다 가장 앞의 넓은 판 하나. 울거미로 짠 문은 살마다 판이라 권하지 않는다.
     * 틈 없이 쌓인 앞판에 120 mm보다 좁은 것이 있으면 한 문짝으로 묶여 온다: 폭이 같은 것끼리(또는 높이가 같은 것끼리) 쌓여 그 자리를 다 채우면 저마다 앞판이다.
     * 울거미에는 선 살과 누운 살이 함께 있어 그렇게 되지 않는다(614차 검토)
     */
    const lead = new Set([...fronts.leaves.filter((x) => x.still !== 'low'), ...fronts.drawers].flatMap(({ own, lo, hi }) => {
      const first = own.filter((i) => sight.of(i).lo[1] <= lo[1] + 1);
      const wide = (i: number): number => (sight.of(i).hi[0] - sight.of(i).lo[0]) * (sight.of(i).hi[2] - sight.of(i).lo[2]);
      const all = (hi[0] - lo[0]) * (hi[2] - lo[2]);
      const same = (c: 0 | 2): boolean => first.every((i) => Math.abs(sight.of(i).lo[c] - lo[c]) <= 1 && Math.abs(sight.of(i).hi[c] - hi[c]) <= 1);
      if (first.length > 1 && first.length === own.length && (same(0) || same(2)) && Math.abs(first.reduce((m, i) => m + wide(i), 0) - all) <= 0.02 * all) return first.filter((i) => Math.min(sight.of(i).hi[0] - sight.of(i).lo[0], sight.of(i).hi[2] - sight.of(i).lo[2]) >= STRIP);
      return first.filter((i) => wide(i) > 0.6 * all);
    }));
    for (const k of ask.own) for (const i of model.aparts[k]!) {
      const { row, nth } = furn.aparts[i]!;
      const lay = row < 0 || list.rows[row]!.bar ? null : layAt(row, nth);
      if (!lay) continue;
      const [o, u, n] = [lay.slice(0, 3), lay.slice(3, 6), lay.slice(9, 12)];
      const key = keyOf(row, nth);
      const facing = dot(n, ask.front);
      if (Math.abs(facing) < SAME) {
        odd.set(key, 'side');
        continue;
      }
      const seen = facing > 0;
      const [L, W, T] = list.rows[row]!.size;
      /** 보이는 면의 깊이(앞으로 나온 만큼) */
      const deepIn = (front: V3): number => dot(o, front) * mm + (seen ? 0 : T);
      let plane = planes.findIndex((p) => dot(p.front, ask.front) > SAME && Math.abs(p.deep - deepIn(p.front)) <= DEEP);
      if (plane < 0) plane = planes.push({ front: ask.front, right: ask.right, deep: deepIn(ask.front) }) - 1;
      const { right } = planes[plane]!;
      const way = ([[1, 0], [0, 1], [-1, 0], [0, -1]] as const).findIndex(([h, v]) => h * dot(u, right) + v * u[2]! > SAME);
      if (way < 0) {
        odd.set(key, 'lean');
        continue;
      }
      const piece: FrontPiece = { row, nth, at: [dot(o, right) * mm, o[2]! * mm], way: way as FrontPiece['way'], seen };
      // 한 그룹 안에 그린 것 둘은 GUID가 같다: 몇째인지를 붙인다(checkjob.ts와 같다)
      const id = furn.idOf(i);
      const twin = ids.get(id) ?? 0;
      ids.set(id, twin + 1);
      all.push({ id: twin ? `${id}~${twin}` : id, row, nth, unit, front: lead.has(k), plane, piece, rect: frontRect(piece, [0, 0, L, W]) });
    }
    yield;
  }
  return { all, odd };
}

/** 줄마다의 것: 같은 판인지(두께와 재질의 묶음), 정해 둔 90° 돌리기, 돌려도 되는가 */
export interface Desk {
  rows: readonly PlateRow[];
  lot(row: number): string | undefined;
  turn(row: number): TurnPick | undefined;
  free(row: number): boolean;
  /** 615차: 짧은 쪽이 결인가 */
  cross(row: number): boolean;
}
/** 결(긴 쪽. cross면 짧은 쪽)이 앞에서 본 어느 쪽인가. 정사각이면 null */
const grainOf = ({ rect: [x0, y0, x1, y1], row }: Pick<Board, 'rect' | 'row'>, desk: Pick<Desk, 'cross'>): Grain | null => (Math.abs(x1 - x0 - y1 + y0) < 0.1 ? null : x1 - x0 > y1 - y0 !== desk.cross(row) ? 'h' : 'v');
/** 보이는 면의 재질. 앞뒤가 같거나 하나뿐이면 가릴 것이 없다 */
const faceOf = ({ piece }: Pick<Board, 'piece'>, { mats }: PlateRow): string => (mats.length < 2 ? '' : mats[piece.seen ? 0 : 1]!);
const between = (p: Rect, q: Rect, k: 0 | 1): number => Math.max(p[k], q[k]) - Math.min(p[k + 2]!, q[k + 2]!);
/** 옆이나 위아래로 바로 이웃했나. 623차: 꼭 절반만 마주한 두 판(480의 둘을 240씩 어긋나게)은 좌표의 끝자리에 따라 권하기도 하고 빠뜨리기도 했다: 0.05 mm까지는 절반으로 본다 */
const beside = (p: Rect, q: Rect): boolean => ([0, 1] as const).some((k) => {
  const [gap, other] = [between(p, q, k), (1 - k) as 0 | 1];
  return gap >= -0.05 && gap <= NEAR + 0.05 && -between(p, q, other) >= 0.5 * Math.min(p[other + 2]! - p[other], q[other + 2]! - q[other]) - 0.05;
});

/** 묶을 만한 것들(차례대로). taken: 이미 묶음에 든 것 */
export function offers(all: readonly Board[], desk: Desk, taken: ReadonlySet<string>): Board[][] {
  const by = new Map<string, Board[]>();
  for (const b of all) {
    if (!b.front || taken.has(b.id) || desk.free(b.row)) continue;
    const key = JSON.stringify([b.plane, desk.lot(b.row), faceOf(b, desk.rows[b.row]!)]);
    by.set(key, [...(by.get(key) ?? []), b]);
  }
  return [...by.values()].flatMap((l) => {
    const left = new Set(l);
    const out: Board[][] = [];
    for (const grain of ['v', 'h'] as const) {
      const own = (b: Board): boolean => (grainOf(b, desk) ?? grain) === grain;
      for (const first of l) {
        if (!left.has(first) || !own(first)) continue;
        const near = [first];
        for (const p of near) for (const q of left) if (q !== p && !near.includes(q) && own(q) && beside(p.rect, q.rect)) near.push(q);
        // 정사각뿐이면 다음 결에서도 볼 것이 없다
        if (near.length < 2) continue;
        const order = reading(near.map((x) => x.rect));
        if (!order) continue;
        for (const b of near) left.delete(b);
        out.push(order.map((i) => near[i]!));
      }
    }
    return out;
  }).sort((a, b) => a[0]!.plane - b[0]!.plane || a[0]!.rect[0] - b[0]!.rect[0] || b[0]!.rect[3] - a[0]!.rect[3]);
}

/** 고른 묶음을 지은 것 */
export interface Made {
  name: string;
  /** 차례대로의 판들. 찾지 못한 것은 뺐다 */
  own: Board[];
  lost: number;
  grain: Grain | null;
  /** 까닭이 없을 때만 */
  ask: MatchAsk | null;
  whys: Mixed[];
  /** 놓인 대로 이을 수 있는가(한 면에 있고 끝까지 자를 수 있다) */
  flat: boolean;
  /** 한 줄로 세웠을 때의 쪽(놓인 대로 한 줄이면 그 쪽). 두 쪽으로 놓였으면 null */
  run: 'h' | 'v' | null;
}
/** 묶음의 이름: A, B, …, Z, AA */
export const matchName = (k: number): string => (k < 26 ? '' : matchName(Math.floor(k / 26) - 1)) + String.fromCharCode(65 + (k % 26));
/** 「12번 문짝 [1/2]」 */
export function boardName({ row, nth }: Pick<Board, 'row' | 'nth'>, rows: readonly PlateRow[]): Mixed {
  const r = rows[row]!;
  const name = mix`${F(mixText([`${noText(noOf(rows, row))}번`]))} ${nameText(r.names[r.who?.[nth] ?? 0]!)}`;
  return r.count > 1 ? mix`${name}${` [${fmtCount(nth + 1)}/${fmtCount(r.count)}]`}` : name;
}
const nosOf = (l: readonly Board[], rows: readonly PlateRow[]): string => [...new Set(l.map((b) => noText(noOf(rows, b.row))))].join(', ');

export function madeOf(m: KeptMatch, k: number, at: ReadonlyMap<string, Board>, desk: Desk): Made {
  const { rows } = desk;
  const name = matchName(k);
  const every = [...new Set(m.ids)].flatMap((id) => at.get(id) ?? []);
  const lost = new Set(m.ids).size - every.length;
  const [whys, plane]: [Mixed[], number | undefined] = [[], every[0]?.plane];
  const rects = every.map((b) => b.rect);
  const same = every.every((b) => b.plane === plane);
  const order = same ? reading(rects) : null;
  const own = !m.line && order ? order.map((i) => every[i]!) : every;
  const alone = (axis: 'h' | 'v'): boolean => { const l = breaks(rects).filter((x) => x.axis === axis); return l.length === every.length - 1; };
  const run = m.line || (order && every.length > 1 ? (alone('h') ? 'h' : alone('v') ? 'v' : null) : null);
  if (every.length < 2) whys.push(['둘 이상이어야 잇습니다. 부품을 더하세요.']);
  else {
    // 가장 많은 것과 다른 것을 든다
    const odd = (what: (b: Board) => string): [Board[], Board] | null => {
      const by = new Map<string, Board[]>();
      for (const b of every) by.set(what(b), [...(by.get(what(b)) ?? []), b]);
      const [most, ...rest] = [...by.values()].sort((a, b) => b.length - a.length);
      return rest.length ? [rest.flat(), most![0]!] : null;
    };
    const board = odd((b) => desk.lot(b.row) ?? '');
    if (board) whys.push(mix`두께나 재질이 다른 판이라 한 원판에서 자를 수 없습니다: ${F(nosOf(board[0], rows))}`);
    const face = board ? null : odd((b) => faceOf(b, rows[b.row]!));
    if (face) whys.push(mix`앞에서 보이는 면의 재질이 다릅니다: ${F(nosOf(face[0], rows))}`);
    if (!m.line && !same) whys.push(['한 면에 나란히 놓여 있지 않습니다. 「늘어놓는 법」에서 한 줄로 세울 쪽을 고르고 차례를 정하세요.']);
    else if (!m.line && !order) whys.push(['톱으로 끝에서 끝까지 잘라 나눌 수 없게 놓였습니다(서로 물리거나 겹침). 부품을 빼거나 「늘어놓는 법」에서 한 줄로 세우세요.']);
  }
  const [up, along] = (['v', 'h'] as const).map((g) => every.filter((b) => grainOf(b, desk) === g)) as [Board[], Board[]];
  const grain: Grain | null = m.grain || (up.length && along.length ? null : along.length ? 'h' : 'v');
  if (!grain) whys.push(mix`결이 어긋납니다. 결이 위아래인 부품: ${F(nosOf(up, rows))} · 옆인 부품: ${F(nosOf(along, rows))}. 「무늬의 결」에서 함께 자를 쪽을 고르세요.`);
  else {
    const held = (grain === 'v' ? along : up).filter((b) => ['0', '2'].includes(desk.turn(b.row) ?? ''));
    if (held.length) whys.push(mix`「부품마다 90° 돌리기」에서 결을 지키게 한 부품이라 그쪽으로 놓을 수 없습니다: ${F(nosOf(held, rows))}`);
  }
  let ask: MatchAsk | null = null;
  if (!whys.length && grain) {
    const pieces = own.map((b) => b.piece);
    ask = { name, grain, join: m.join, pieces: m.line ? lineUp(pieces, own.map((b): Rect => [0, 0, rows[b.row]!.size[0], rows[b.row]!.size[1]]), m.line, m.gap) : pieces };
  }
  return { name, own, lost, grain, ask, whys, flat: same && !!order, run };
}
/** 놓인 대로의 사이 가운데 가장 흔한 것. 없으면 미터 3 mm, 인치 1/8 in */
export function gapOf(own: readonly Board[], unit: 'mm' | 'in'): number {
  const by = new Map<number, number>();
  own.forEach((p, i) => own.slice(i + 1).forEach((q) => { if (p.plane === q.plane && beside(p.rect, q.rect)) for (const k of [0, 1] as const) { const v = Math.round(100 * between(p.rect, q.rect, k)) / 100; if (v >= 0 && v <= NEAR) by.set(v, (by.get(v) ?? 0) + 1); } }));
  return [...by].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? (unit === 'in' ? 3.175 : 3);
}
/** 나눌 수 있는 데들: 앞의 것 몇 개와 나머지 */
export const cutsOf = (ask: MatchAsk, whole: readonly Rect[]): ReturnType<typeof breaks> => breaks(ask.pieces.map((p, i) => frontRect(p, whole[i]!)));
/** 묶음 둘로 나눈 것. 놓인 대로이면 놓인 대로, 한 줄이면 한 줄이다 */
export const halves = (ask: MatchAsk, first: readonly number[], rest: readonly number[]): [MatchAsk, MatchAsk] => [first, rest].map((l): MatchAsk => ({ ...ask, pieces: [...l].sort((a, b) => a - b).map((i) => ask.pieces[i]!) })) as [MatchAsk, MatchAsk];
