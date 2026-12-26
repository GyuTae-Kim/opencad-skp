/**
 * 613차: 철물 구멍의 틀로 이 모형을 견준 답과 그 글(DOM 없음). 찾는 셈은 convert/holesets.ts, 화면은 setsview.ts다. 만들기 전 점검(checkjob.ts) · 가공 도면(drawview.ts) · 가공 합계(worksum.ts) · 작업장이 같은 답을 쓴다.
 *
 * - 구멍의 자리는 가공 도면과 같은 고리에서 읽은 것이다(checks.ts drillsOf). 끝이 둥근 긴 홈은 구멍으로 보지 않는다
 * - 각재는 모형에 놓인 자세가 목록에 없어 저 하나의 묶음만 보고, 짝과 철물은 보지 않는다
 * - 철물은 그 모형에 그 종류가 하나라도 있을 때만 견준다: 철물을 그리지 않은 모형에서 모든 구멍에 철물이 없다고 말하지 않는다
 * - 잘못이라고 적지 않는다. 틀과 다른 만큼만 적는다
 */
import { type Board, findSets, type Found, type HoleSet, onFace, type Pair, pairSets, type Piece, setAt, type SetHole, setsIn, stand, wantsOf } from '../convert/holesets';
import type { V3 } from '../convert/remesh';
import { drillsOf } from './checks';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixText } from './i18n';
import { put } from './platetext';
import type { PlateLay, PlateList, PlateLoop } from './protocol';
import { plainUnit, type UnitsDisplay } from './units';

/** 철물 하나: 종류의 지문과 상자(모형의 좌표, mm) */
export interface IronBox {
  key: string;
  name: Mixed;
  /** 든 부품(aparts의 차례) */
  own: readonly number[];
  lo: V3;
  hi: V3;
}
/** 철물과 견준 것. iron만 있으면 구멍이 없는 철물, a만 있으면 철물이 없는 구멍 */
export interface IronMiss {
  set: number;
  iron?: IronBox;
  a?: { found: number; piece: number };
  at: V3;
}
export interface SetsReport {
  sets: readonly HoleSet[];
  boards: Board[];
  pieces: Piece[];
  found: Found[];
  /** 줄마다 어느 틀에도 들지 않은 구멍(drills의 몇째) */
  left: number[][];
  pairs: Pair[];
  irons: IronMiss[];
  /** 틀마다 모형에 있는 철물의 수(그 종류가 없거나 잇지 않았으면 없다) */
  counts: Map<number, number>;
  /** 읽지 못한 가공이 있는 줄의 수 */
  dim: number;
}
/** 철물이 구멍의 입구에서 떨어질 수 있는 거리(mm) */
const TOUCH = 5;

export function boardsOf(list: PlateList, shapes: readonly (readonly PlateLoop[])[]): { boards: Board[]; dim: number } {
  let dim = 0;
  const boards = list.rows.map((r, row): Board => { const got = drillsOf(r, shapes[row] ?? [], list.unit); if (got.dim) dim++; return { row, size: r.size, drills: got.drills }; });
  return { boards, dim };
}
/** 놓인 판들(각재는 자세를 모른다) */
export const piecesOf = (list: PlateList, boards: readonly Board[], layAt: (row: number, nth: number) => PlateLay | null, mm: number): Piece[] =>
  list.rows.flatMap((r, row) => (boards[row]!.drills.length ? Array.from({ length: r.count }, (_, nth): Piece[] => {
    const l = layAt(row, nth);
    return l ? [{ board: boards[row]!, nth, pose: { o: [l[0] * mm, l[1] * mm, l[2] * mm], x: [l[3], l[4], l[5]], y: [l[6], l[7], l[8]], h: [l[9], l[10], l[11]] } }] : [];
  }).flat() : []));

export function* matchSets(sets: readonly HoleSet[], { boards, dim }: ReturnType<typeof boardsOf>, pieces: Piece[], irons: readonly IronBox[]): Generator<void, SetsReport> {
  const wants = wantsOf(sets);
  const found: Found[] = [];
  const left: number[][] = [];
  for (const [k, b] of boards.entries()) {
    const got = sets.length ? findSets(b, wants) : { found: [], left: b.drills.map((_, i) => i) };
    for (const f of got.found) found.push(f);
    left.push(got.left);
    if (k % 16 === 15) yield;
  }
  const pairs = yield* pairSets(sets, pieces, found);
  // 철물: 구멍의 입구가 철물의 상자에 든 것끼리 하나씩
  const counts = new Map<number, number>();
  const out: IronMiss[] = [];
  for (const [set, s] of sets.entries()) {
    const own = s.goods ? irons.filter((x) => x.key === s.goods) : [];
    if (!own.length) continue;
    counts.set(set, own.length);
    const asks = pieces.flatMap((p, piece) => found.flatMap((f, k) => (!f.mate && f.row === p.board.row && setAt(f, piece) === set ? [{ found: k, piece, at: f.spots.map((x) => stand(p.pose, x.p)) }] : [])));
    const near: [ask: number, iron: number, d: number][] = [];
    asks.forEach(({ at }, a) => own.forEach(({ lo, hi }, i) => {
      if (!at.some((p) => p.every((v, c) => v > lo[c]! - TOUCH && v < hi[c]! + TOUCH))) return;
      near.push([a, i, Math.hypot(...lo.map((v, c) => (v + hi[c]!) / 2 - at[0]![c]!))]);
    }));
    const [a, i] = [new Set<number>(), new Set<number>()];
    for (const [ask, iron] of near.sort((x, y) => x[2] - y[2])) if (!a.has(ask) && !i.has(iron)) { a.add(ask); i.add(iron); }
    asks.forEach((x, k) => { if (!a.has(k)) out.push({ set, a: { found: x.found, piece: x.piece }, at: x.at[0]! }); });
    own.forEach((x, k) => { if (!i.has(k)) out.push({ set, iron: x, at: x.lo.map((v, c) => (v + x.hi[c]!) / 2) as V3 }); });
    yield;
  }
  return { sets, boards, pieces, found, left, pairs, irons: out, counts, dim };
}

// ───────────────────────── 글 ─────────────────────────

/** 모형의 단위로 적는 법 */
export interface Say {
  n: (mm: number) => string;
  unit: string;
}
export function sayFor(u: UnitsDisplay): Say {
  const { per, name: unit } = plainUnit(u);
  const digits = 1 + Math.ceil(Math.log10(per));
  // 0.3 mm 어긋난 것을 가르므로 목록보다 한 자리 더
  return { n: (mm) => fmtNum(mm / per, digits + 1), unit };
}
export const specOf = ({ d, depth }: Pick<SetHole, 'd' | 'depth'>, { n, unit }: Say): ReturnType<typeof F> => put([depth === null ? `지름 ${n(d)} ${unit} 관통 구멍` : `지름 ${n(d)}, 깊이 ${n(depth)} ${unit} 막힌 구멍`]);
/** 부품의 어디인가: 앞면을 보고 왼쪽 끝과 아래쪽 끝에서 */
export function whereOf({ face, p }: { face: number; p: V3 }, { n, unit }: Say): string {
  const [x, y, z] = [n(p[0]), n(p[1]), n(Math.abs(p[2]))];
  if (face < 2) return `왼쪽 끝에서 ${x}, 아래쪽 끝에서 ${y} ${unit}`;
  if (face < 4) return `아래쪽 끝에서 ${y}, 앞면에서 ${z} ${unit}`;
  return `왼쪽 끝에서 ${x}, 앞면에서 ${z} ${unit}`;
}
/** 어느 면의 구멍 몇 개인가 */
export function faceHoles(f: number, n: number): ReturnType<typeof F> {
  if (f === 0) return put([`앞면 구멍 ${fmtCount(n)}개`]);
  if (f === 1) return put([`뒷면 구멍 ${fmtCount(n)}개`]);
  if (f === 2) return put([`왼쪽 옆면 구멍 ${fmtCount(n)}개`]);
  if (f === 3) return put([`오른쪽 옆면 구멍 ${fmtCount(n)}개`]);
  if (f === 4) return put([`아래쪽 옆면 구멍 ${fmtCount(n)}개`]);
  return put([`위쪽 옆면 구멍 ${fmtCount(n)}개`]);
}
/** 614차: 틀의 이름. 놓인 자리마다 다른 틀이면 모두 */
export const nameOf = (sets: readonly HoleSet[], l: readonly number[]): string => l.map((k) => sets[k]!.name).join(' / ');
/** 614차: 그 묶음이 놓인 판 count개 가운데 이 틀의 것 */
export const shareOf = (f: Pick<Found, 'set' | 'as'>, set: number, count: number): number => (f.as ? [...f.as.values()].filter((x) => x === set).length : f.set === set ? count : 0);
/** 묶음의 이름과 있는 구멍의 수: 「경첩 A 2/3」. 짝 쪽이면 그렇다고 */
export function tagOf({ sets }: Pick<SetsReport, 'sets'>, f: Pick<Found, 'set' | 'mate' | 'spots' | 'as'>): Mixed {
  const [name, count] = [F(nameOf(sets, setsIn(f))), `${f.spots.filter((s) => s.at >= 0).length}/${f.spots.length}`];
  return f.mate ? mix`${name} 짝 ${F(count)}` : [name, ` ${count}`];
}
/** 틀과 다른 것들. 없으면 빈 목록 */
export function lacksOf({ sets }: Pick<SetsReport, 'sets'>, f: Found, say: Say): { text: Mixed; value: number; p: V3 }[] {
  const { n, unit } = say;
  const set = sets[f.set]!;
  const side = f.mate ? set.mate!.side : set.side;
  const hole = (k: number): SetHole => side.holes[set.pitch && !f.mate ? 0 : k]!;
  const out: { text: Mixed; value: number; p: V3 }[] = [];
  const at = (p: V3): ReturnType<typeof F> => put([whereOf({ face: f.face, p }, say)]);
  const first = f.spots[0]!.p;
  if (f.flipped) out.push({ text: ['좌우가 바뀐 묶음'], value: 0, p: first });
  if (f.edge) { const u = hole(0).u; out.push({ text: [`변에서의 거리가 ${n(u + f.edge)} ${unit}(틀은 ${n(u)} ${unit})`], value: Math.abs(f.edge), p: first }); }
  f.spots.forEach((s, k) => {
    const t = hole(k);
    if (s.at < 0) {
      out.push({ text: joinMixed([['빠진 구멍'], [specOf(t, say)], [at(s.p)]]), value: 0, p: s.p });
      return;
    }
    if (s.by) { const by = Math.hypot(...s.by); out.push({ text: joinMixed([[`구멍 하나가 ${n(by)} ${unit} 어긋남`], [specOf({ ...t, d: s.d ?? t.d }, say)], mix`있어야 할 자리는 ${at(s.p)}`]), value: by, p: s.p }); }
    if (s.d !== undefined) out.push({ text: joinMixed([[`지름이 ${n(s.d)} ${unit}(틀은 ${n(t.d)} ${unit})`], [at(s.p)]]), value: Math.abs(s.d - t.d), p: s.p });
    if (s.depth) { const { now } = s.depth; out.push({ text: joinMixed([[now === null ? `뚫림(틀은 깊이 ${n(t.depth!)} ${unit})` : t.depth === null ? `깊이 ${n(now)} ${unit}에서 막힘(틀은 뚫림)` : `깊이가 ${n(now)} ${unit}(틀은 ${n(t.depth)} ${unit})`], [at(s.p)]]), value: now === null || t.depth === null ? 0 : Math.abs(now - t.depth), p: s.p }); }
  });
  return out;
}
/** 짝에서 다른 것. 맞으면 null */
export function pairText({ sets }: Pick<SetsReport, 'sets'>, x: Pair, { n, unit }: Say): { text: Mixed; value: number } | null {
  if (!x.a || !x.b) return { text: ['상대 부품에 짝이 되는 구멍이 없음'], value: 0 };
  const moved = (by: V3): ReturnType<typeof F> => {
    const [a, b, c] = by;
    const far = (v: number): boolean => Math.abs(v) > 0.05;
    const way: Mixed[] = [...(far(a) ? [[put([`변을 따라 ${n(Math.abs(a))}`])]] : []), ...(far(b) ? [[put([`변에서 안팎으로 ${n(Math.abs(b))}`])]] : []), ...(far(c) ? [[put([`면에서 앞뒤로 ${n(Math.abs(c))}`])]] : [])];
    return put(mix`짝의 자리가 ${n(Math.hypot(a, b, c))} ${unit} 어긋남(${put(joinMixed(way, ', '))})`);
  };
  const holes = sets[x.set]!.mate!.side.holes;
  const miss = x.spots.filter((s) => s.miss).length;
  const odd = x.spots.filter((s) => s.d !== undefined || s.depth).length;
  const one = x.spots.find((s) => s.by);
  const l: Mixed[] = [
    ...(x.by ? [[moved(x.by)]] : []),
    ...(miss ? [[`짝의 구멍 ${fmtCount(holes.length)}개 가운데 ${fmtCount(miss)}개가 없음`]] : []),
    ...(one ? [mix`짝의 구멍 하나: ${moved(one.by!)}`] : []),
    ...(odd ? [[`짝의 구멍 ${fmtCount(odd)}개의 지름이나 깊이가 틀과 다름`]] : []),
  ];
  return l.length ? { text: joinMixed(l), value: x.by ? Math.hypot(...x.by) : one ? Math.hypot(...one.by!) : 0 } : null;
}
/** 부품 한 줄에 든 묶음들의 글(가공 도면과 작업장). 온전한 같은 묶음은 하나로 세고, 다른 것은 무엇이 다른지까지 */
export function rowSaid(r: Pick<SetsReport, 'sets' | 'found'>, row: number, say: Say): Mixed[] {
  const whole = new Map<string, { tag: Mixed; n: number }>();
  const out: Mixed[] = [];
  for (const f of r.found) {
    if (f.row !== row) continue;
    const tag = tagOf(r, f);
    const lacks = lacksOf(r, f, say);
    if (lacks.length) { out.push(mix`${put(tag)}: ${put(joinMixed(lacks.map((x) => [put(x.text)]), ' / '))}`); continue; }
    const key = mixText(tag);
    const had = whole.get(key);
    if (had) had.n++;
    else whole.set(key, { tag, n: 1 });
  }
  return [...[...whole.values()].map(({ tag, n }): Mixed => (n > 1 ? mix`${put(tag)} × ${fmtCount(n)}` : tag)), ...out];
}
/** 크기가 같은 구멍끼리: 「지름 5 · 깊이 12 mm × 4」 */
export function specsOf(l: readonly Pick<SetHole, 'd' | 'depth'>[], say: Say): Mixed {
  const by = new Map<string, number>();
  for (const x of l) { const { file } = specOf(x, say); by.set(file, (by.get(file) ?? 0) + 1); }
  return joinMixed([...by].map(([s, n]): Mixed => [F(s), ...(n > 1 ? [` × ${fmtCount(n)}`] : [])]), ', ');
}
/** 상대 부품에서 짝으로 삼을 만한 묶음들: 틀이 놓인 자리에서 가까운 부품의 구멍 */
export function nearby(r: Pick<SetsReport, 'pieces'>, from: { piece: number; at: V3 }, within: number): { piece: number; face: number; near: number; i: number[] }[] {
  const out: { piece: number; face: number; near: number; i: number[] }[] = [];
  r.pieces.forEach(({ board, pose }, piece) => {
    if (piece === from.piece) return;
    for (const face of [0, 1, 2, 3, 4, 5] as const) {
      const own = onFace(board, face).map((x) => ({ i: x.i, d: Math.hypot(...stand(pose, x.p).map((v, c) => v - from.at[c]!)) })).filter((x) => x.d <= within).sort((a, b) => a.d - b.d);
      if (own.length) out.push({ piece, face, near: own[0]!.d, i: own.map((x) => x.i) });
    }
  });
  return out.sort((a, b) => a.near - b.near || b.i.length - a.i.length);
}
