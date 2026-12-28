/**
 * 602차: 자르기 시작한 원판과 원재의 배치를 적어 두고 그대로 잇는 셈(DOM 없음). 화면은 nestview.ts · barview.ts · shopview.ts, 적고 읽는 것은 keep.ts, 고친 파일로 잇는 것을 부르는 곳은 furnview.ts다.
 *
 * - 부품을 하나라도 잘랐다고 표시한 장은 굳는다. 다시 앉혀도 번호와 자리, 크기, 톱날이 그대로이고, 나머지 부품만 새로 앉힌다. 표시를 모두 풀면 저절로 풀린다. 사람이 굳히거나(hand on) 풀 수 있다(off)
 * - 굳은 장이 하나라도 있으면 굳지 않은 장까지 모두 적어 둔다: 어제 인쇄한 배치도가 오늘 다시 연 배치와 같아야 한다. 굳지 않은 장은 다시 앉히면 바뀐다
 * - 자리는 부품 하나하나의 것이다. 이 파일에서는 노드의 자리로, 고친 파일로는 표시와 같은 차례로(번호 → GUID의 길 → 가구 → 남은 것) 잇는다. 표시한 부품이 먼저고, 그다음 굳은 장의 자르지 않은 부품이다
 * - 고친 설계에 없는 부품의 자리는 자르지 않았으면 빈 자리(free), 이미 잘랐으면 잘라 낸 자리(cut)다. 재단 크기가 달라진(엣지 테이프의 두께를 고친 것 등) 자르지 않은 부품도 자리를 비우고 새로 앉힌다.
 *   빈 자리에 새 부품을 앉히는 것은 사람이 그때마다 고른다. 앉힌 것은 그 장의 것이 된다. 잘못 자른 부품의 자리(bad)는 다시 쓰지 않는다
 * - 숨겨서 목록에 없는 부품의 자리는 비우지 않고 둔다
 * - 613차: 굳은 장에서 자르고 남는 토막에도 새 부품을 앉힐 수 있다(sparesOf). 사람이 골랐을 때만이고, 앉힌 것은 빈 자리에 앉힌 것처럼 그 장의 것이 된다. 켜는 차례에 따로 떼어 내는 조각으로 적힌
 *   다시 쓸 만한 토막만이다: 그보다 작은 것은 버리는 자리라 앞의 걸음이 이미 가로질러 켰을 수 있다
 * - 612차: 자르기 시작할 때 본 켜는 차례(saw)도 굳은 장과 함께 둔다. 톱의 한계나 앱이 바뀌어도 자르던 차례의 번호가 달라지지 않는다
 * - 일의 양: 적어 둔 부품의 수와 지금 부품의 수에 비례한다
 */
import { type NestGroup, type NestPlace, type NestPlan, type NestScrap, type NestSheet, offcutsOf, sizeOf, totals } from '../convert/nest';
import type { Matched } from '../convert/match';
import { clumps, paired } from '../convert/mitre';
import { MARK } from '../convert/sequence';
import type { BarCut } from '../convert/sawing';
import type { Picks } from './recut';
import { type Carried, type DonePiece, type KeptDone, keyOf, type PieceId, type Pieces } from './shopmarks';

/** 적어 둔 자리 하나. 각재면 x와 dx만 쓴다 */
export interface Spot extends PieceId, NestPlace {
  unit: number;
  turned?: true;
  over?: true;
  /** 각재의 비스듬한 두 끝 */
  ends?: BarCut['ends'];
  /** 611차: 무늬를 이은 묶음의 이름과 몇째, 뒤집고 반 바퀴 돌린 것 */
  match?: Omit<Matched, 'nth'>;
}
export interface LaidSheet {
  no: number;
  /** 묶음의 열쇠의 지문과 두께(각재면 단면의 큰 변) */
  lot: string;
  thick: number;
  board: { length: number; width: number; kerf: number; trim: number };
  scrap?: Omit<NestScrap, 'count' | 'part'>;
  /** 재료로 켠 남은 부품의 번호와 든 가구 */
  from?: { no: number; unit?: number; burnt?: true };
  spots: Spot[];
  cuts: NestSheet['cuts'];
  rest: NestSheet['rest'];
  hand?: 'on' | 'off';
  saw?: readonly number[];
}
export interface Laid {
  sheets: LaidSheet[];
  bars?: LaidSheet[];
  /** 새로 자를 부품만 골라 앉혔을 때, 앉히지 않기로 한 판과 각재의 자리(PieceId.at). 이 파일에서만 맞는다 */
  out?: string[];
  barsOut?: string[];
}

/** 자리가 없으면(숨긴 채 고친 파일로 이은 것) 번호와 GUID로 */
export const idKey = (x: PieceId & { no: number }): string => x.at || `~${x.no} ${x.path} ${x.own}`;
export const cutKeys = ({ list }: Pick<KeptDone, 'list'>): Set<string> => new Set(list.flatMap((x) => (x.mask ? [idKey(x)] : [])));
/** 굳었는가 */
export const isHeld = ({ hand, spots }: Pick<LaidSheet, 'hand' | 'spots'>, cuts: ReadonlySet<string>): boolean => hand === 'on' || (hand !== 'off' && spots.some((s) => s.gone === 'cut' || s.gone === 'bad' || (!s.gone && cuts.has(idKey(s)))));
/** 그 번호의 장을 사람이 굳히거나 푼다. 부품이 하나도 남지 않은 장을 풀면 없어진다 */
export const handed = (l: readonly LaidSheet[], no: number, on: boolean): LaidSheet[] => l.flatMap((x) => (x.no !== no ? [x] : on || x.spots.some((s) => !s.gone) ? [{ ...x, hand: on ? ('on' as const) : ('off' as const) }] : []));
/** 그 부품을 잘못 잘랐다: 자리는 못 쓰게 되고, 어느 부품이었는지는 남겨 다시 자를 것으로 센다 */
export const spoiled = (l: readonly LaidSheet[], at: string): LaidSheet[] => l.map((x) => ({ ...x, spots: x.spots.map((s) => (!s.gone && s.at === at ? { ...s, gone: 'bad' as const } : s)) }));
const outs = (out: string[] | undefined, barsOut: string[] | undefined): Pick<Laid, 'out' | 'barsOut'> => ({ ...(out?.length ? { out } : {}), ...(barsOut?.length ? { barsOut } : {}) });
/** 두 쪽에서 적은 것을 하나로. 셈하지 않은 쪽은 앞에 적은 것(had) 그대로다 */
export function bothOf(sheet: Laid | null, bar: Laid | null, had: Laid | undefined): Laid | undefined {
  const [a, b] = [sheet ?? had, bar ?? had];
  return a?.sheets.length || b?.bars?.length ? { sheets: a?.sheets ?? [], ...(b?.bars?.length ? { bars: b.bars } : {}), ...outs(a?.out, b?.barsOut) } : undefined;
}
/** 앉히지 않기로 한 것: 고른 것에 없고 자르지도 않은 부품 */
export const outOf = (aim: Picks | null, now: Pieces, cuts: ReadonlySet<string>, mine: (row: number) => boolean): Set<string> =>
  new Set(!aim ? [] : now.rows.flatMap(({ no, count }, row) => (mine(row) ? Array.from({ length: count }, (_, k) => k) : []).flatMap((k) => { const id = now.id(row, k); return aim.get(row)?.includes(k) || cuts.has(idKey({ ...id, no })) ? [] : [id.at]; })));
/** 굳은 것이 없으면 적어 둘 까닭이 없다 */
export function tidy(done: KeptDone): KeptDone {
  const { laid, ...rest } = done;
  if (!laid) return rest;
  const cuts = cutKeys(done);
  const some = (l: readonly LaidSheet[] = []): boolean => l.some((x) => isHeld(x, cuts));
  // 굳지 않은 장의 켜는 차례는 배치에서 다시 셈하면 같다
  const lean = (x: LaidSheet): LaidSheet => { if (!x.saw || isHeld(x, cuts)) return x; const { saw: _, ...y } = x; void _; return y; };
  const [sheets, bars] = [some(laid.sheets) ? laid.sheets.map(lean) : [], some(laid.bars) ? laid.bars! : []];
  return sheets.length || bars.length ? { ...rest, laid: { sheets, ...(bars.length ? { bars } : {}), ...outs(sheets.length ? laid.out : [], bars.length ? laid.barsOut : []) } } : rest;
}

/** 번호와 가구 번호를 지금 것으로(번호를 이어받거나 가구를 다시 나눴다) */
export function renewed(laid: Laid, now: Pieces): Laid {
  const at = new Map<string, [number, number]>();
  now.rows.forEach(({ count }, row) => { for (let k = 0; k < count; k++) at.set(now.id(row, k).at, [row, k]); });
  const own = (x: LaidSheet): LaidSheet => ({ ...x, spots: x.spots.map((s) => { const p = s.at ? at.get(s.at) : undefined; return p ? { ...s, no: now.rows[p[0]]!.no, unit: now.unit(...p) } : s; }) });
  return { ...laid, sheets: laid.sheets.map(own), ...(laid.bars ? { bars: laid.bars.map(own) } : {}) };
}

// ───────────────────────── 지금 목록에 ─────────────────────────

/** 장마다 지금의 부품으로 되살린 것 */
export interface Seated {
  of: LaidSheet;
  pieces: (Spot & { row: number; nth: number })[];
  /** 지금 부품이 없는 자리 */
  used: Spot[];
  free: Spot[];
  /** 자르지 않았는데 크기가 달라져 자리를 비운 것이 있다 */
  moved: boolean;
}
/** fits: 그 줄의 부품을 그 자리에서 자르나. again: 잘못 잘라 다시 자를 부품들 */
export function seatLaid(sheets: readonly LaidSheet[], now: Pieces, cuts: ReadonlySet<string>, fits: (row: number, s: Spot) => boolean): { list: Seated[]; taken: Set<string>; again: Set<string> } {
  const at = new Map<string, [number, number]>();
  now.rows.forEach(({ no, count }, row) => {
    for (let k = 0; k < count; k++) {
      const id = now.id(row, k);
      at.set(id.at, [row, k]);
      at.set(idKey({ ...id, at: '', no }), [row, k]);
    }
  });
  const [taken, again] = [new Set<string>(), new Set<string>()];
  const list = sheets.map((of): Seated => {
    const out: Seated = { of, pieces: [], used: [], free: [], moved: false };
    for (const s of of.spots) {
      const [row = -1, nth = -1] = (s.at || s.path || s.own ? at.get(idKey(s)) : undefined) ?? [];
      if (s.gone === 'bad' && row >= 0) again.add(keyOf(row, nth));
      if (s.gone) (s.gone === 'free' ? out.free : out.used).push(s);
      // 두 장에 적힌 부품은 앞의 것만
      else if (row < 0) out.used.push(s);
      else if (taken.has(keyOf(row, nth))) out.free.push(emptied(s, 'free'));
      else if (!cuts.has(idKey(s)) && !fits(row, s)) {
        out.free.push(emptied(s, 'free'));
        out.moved = true;
      } else {
        taken.add(keyOf(row, nth));
        out.pieces.push({ ...s, row, nth });
      }
    }
    // 629차: 맞물려 앉힌 짝의 자리는 두른 네모가 짝과 겹친다: 하나가 없어져도 거기에 새 부품을 앉히지 않는다
    if (of.spots.some((s) => paired(s.match))) out.free = out.free.filter((s) => { if (!paired(s.match)) return true; out.used.push(s); return false; });
    return out;
  });
  for (const key of taken) again.delete(key);
  return { list, taken, again };
}
/** 부품을 뗀 자리. 어떻게 놓였는지는 남긴다: 그 부품이 돌아오면 그대로 놓는다 */
const emptied = (s: Spot, gone: NonNullable<Spot['gone']>): Spot => ({ ...s, at: '', path: '', own: '', unit: 0, gone });

/** 앉힐 부품들. 고른 부품만 쓰는 중이면(picks) 거기에 잘못 잘라 다시 자를 것(again)과, 연 뒤에 표시를 푼 것(had이지만 cuts에 없다)을 더한다 */
export function aimOf(picks: Picks | null, again: ReadonlySet<string>, now: Pieces, cuts: ReadonlySet<string>, had: (row: number, nth: number) => boolean): Picks | null {
  if (!picks) return null;
  const out = new Map<number, number[]>();
  now.rows.forEach(({ no, count }, row) => {
    const own = new Set(picks.get(row));
    const l = Array.from({ length: count }, (_, k) => k).filter((k) => own.has(k) || again.has(keyOf(row, k)) || (had(row, k) && !cuts.has(idKey({ ...now.id(row, k), no }))));
    if (l.length) out.set(row, l);
  });
  return out;
}
/** 되살린 장 → 배치의 장. nth: 앉힌 판마다 그 줄의 몇째인지를 적는다 */
export function sheetOf({ of, pieces, used, free }: Seated, nth: Map<NestSheet['pieces'][number], number>): NestSheet {
  const { no, board, scrap, from, cuts, rest, hand, saw } = of;
  const list = pieces.map(({ row, nth: k, x, y, dx, dy, turned, match }) => {
    const p = { row, x, y, dx, dy, turned: !!turned, ...(match ? { match: { ...match, nth: k } } : {}) };
    nth.set(p, k);
    return p;
  });
  return {
    no,
    ...(hand ? { hand } : {}),
    ...(saw ? { saw } : {}),
    ...(scrap ? { scrap: { ...scrap, ...(from ? { part: String(from.no) } : {}) } } : {}),
    pieces: list,
    cuts: [...cuts],
    area: (list.some((p) => paired(p.match)) ? clumps([...list, ...used]).map((x) => x.box) : [...list, ...used]).reduce((s, p) => s + p.dx * p.dy, 0),
    rest: [...rest],
    laid: { board, over: new Set(pieces.flatMap((p) => (p.over && !p.match ? [p.row] : []))), used, free, ...(from ? { from } : {}) },
  };
}

/** 빈 자리를 토막으로 부르는 이름: 몇째 장의 몇째 빈 자리인가 */
const hole = (k: number, i: number): string => `@${k} ${i}`;
/** 굳은 장의 빈 자리들을 새 부품을 앉힐 토막으로. 묶음의 열쇠마다 */
export function holesOf(held: readonly { key: string; sheet: NestSheet }[]): Map<string, NestScrap[]> {
  const out = new Map<string, NestScrap[]>();
  held.forEach(({ key, sheet }, k) => sheet.laid!.free.forEach(({ dx, dy }, i) => out.set(key, [...(out.get(key) ?? []), { length: dx, width: dy, count: 1, part: hole(k, i), room: [0, 0, dx, dy], kerf: sheet.laid!.board.kerf }])));
  return out;
}
/** 613차: 남는 토막 하나: 몇 번 장의 어디에 있는 어떤 크기인가 */
export interface HeldRest {
  no: number;
  size: readonly [length: number, width: number];
  /** 다시 앉혀도 같은 토막이면 같다 */
  mark: string;
}
/** 613차: 굳은 장마다 자르고 남는 토막을 새 부품을 앉힐 토막으로. on: 그 토막을 쓰나 */
export function sparesOf(held: readonly { key: string; sheet: NestSheet }[], unit: 'mm' | 'in', on: (x: HeldRest) => boolean = () => true): { all: HeldRest[]; stock: Map<string, NestScrap[]> } {
  const [all, stock]: [HeldRest[], Map<string, NestScrap[]>] = [[], new Map()];
  held.forEach(({ key, sheet }, k) => sheet.rest.forEach((r, i) => {
    if (!offcutsOf({ rest: [r] }, unit).length) return;
    const [, , length, width] = r;
    const one: HeldRest = { no: sheet.no!, size: [length, width], mark: [sheet.no!, ...r.map((v) => Math.round(10 * v))].join(' ') };
    all.push(one);
    if (on(one)) stock.set(key, [...(stock.get(key) ?? []), { length, width, count: 1, part: `+${k} ${i}`, room: [0, 0, length, width], kerf: sheet.laid!.board.kerf }]);
  }));
  return { all, stock };
}
/** 새로 앉힌 배치에 굳은 장들을 합친다. 빈 자리나 남는 토막(613차)에 앉힌 것은 그 장으로 옮기고, 새 장에는 굳은 장이 쓰지 않는 번호를 작은 것부터 준다. lots: 묶음의 차례와 그 원판(지금 묶음에 없는 굳은 장이면 null). rank(609차): 작은 것부터 번호를 준다. flip(613차): 그 토막이 난 굳은 장은 새로 앉힌 묶음과 다른 면이 위다 */
export function joinLaid(pool: NestPlan, held: readonly { key: string; sheet: NestSheet }[], lots: readonly Pick<NestGroup, 'key' | 'thick' | 'mats' | 'board'>[], rank: ((s: NestSheet) => number) | null = null, flip: (g: NestGroup, s: NestSheet) => boolean = () => false): NestPlan {
  if (!held.length) return pool;
  const own = held.map(({ key, sheet }) => ({ key, sheet: { ...sheet, pieces: [...sheet.pieces], cuts: [...sheet.cuts], rest: [...sheet.rest], laid: { ...sheet.laid!, over: new Set(sheet.laid!.over), free: [...sheet.laid!.free] } } }));
  const [filled, spent] = [own.map(() => new Set<number>()), own.map(() => new Set<number>())];
  const groups = pool.groups.map((g): NestGroup => ({
    ...g,
    sheets: g.sheets.flatMap((s): NestSheet[] => {
      const part = s.scrap?.part ?? '';
      if (!/^[@+]/.test(part)) return [{ ...s }];
      const [k, i] = part.slice(1).split(' ').map(Number) as [number, number];
      const { sheet } = own[k]!;
      const free = part.startsWith('@');
      const [x, y] = free ? [held[k]!.sheet.laid!.free[i]!.x, held[k]!.sheet.laid!.free[i]!.y] : held[k]!.sheet.rest[i]!;
      const had = new Set(sheet.pieces.map((p) => p.row));
      for (const p of s.pieces) {
        // 앉힌 판은 가구를 정할 때 새 것으로 본다
        sheet.pieces.push({ ...p, x: p.x + x, y: p.y + y });
        if (g.over.has(p.row) !== flip(g, s) && !p.match && !had.has(p.row)) sheet.laid.over.add(p.row);
      }
      for (const [a, b, c, d] of s.cuts) sheet.cuts.push([a + x, b + y, c + x, d + y]);
      for (const [a, b, c, d] of s.rest) sheet.rest.push([a + x, b + y, c, d]);
      sheet.area += s.area;
      (free ? filled : spent)[k]!.add(i);
      return [];
    }),
  }));
  // 새로 남는 네모는 뒤에 붙였으므로 앞의 차례는 그대로다
  own.forEach(({ sheet }, k) => { sheet.laid.free = sheet.laid.free.filter((_, i) => !filled[k]!.has(i)); sheet.rest = sheet.rest.filter((_, i) => !spent[k]!.has(i)); });
  for (const { key, sheet } of own) {
    let g = groups.find((x) => x.key === key);
    if (!g) {
      const { thick, mats, board } = lots.find((x) => x.key === key)!;
      groups.push((g = { key, thick, mats, board, sheets: [], over: new Set() }));
    }
    g.sheets.push(sheet);
  }
  const at = new Map(lots.map((x, i) => [x.key, i]));
  const all = groups.filter((g) => g.sheets.length).sort((a, b) => at.get(a.key)! - at.get(b.key)!);
  const nos = new Set(held.map((x) => x.sheet.no!));
  let next = 0;
  const line = all.flatMap((g) => g.sheets);
  for (const s of rank ? line.map((s, i) => ({ s, i, r: rank(s) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.s) : line) {
    if (s.laid) continue;
    while (nos.has(++next));
    s.no = next;
  }
  const mixed = all.some((g) => g.sheets.some((s) => { const b = sizeOf(g, s); return !s.scrap && (b.length !== g.board.length || b.width !== g.board.width); }));
  return { ...pool, own: pool.own || mixed, groups: all, ...totals(all) };
}

// ───────────────────────── 고친 파일로 ─────────────────────────

/** 앞 판의 배치를 지금 목록에. was: 앞 판의 표시, got: 그 표시를 이은 것, from: 지금 줄마다 앞 판의 번호 */
export function carryLaid(laid: Laid, was: Pick<KeptDone, 'list'>, { marks, to, hid }: Carried, from: readonly number[], now: Pieces, unseen: (x: PieceId) => boolean): Laid {
  const old = new Map<string, DonePiece>(was.list.map((x) => [idKey(x), x]));
  /** 앞에서 이미 푼 표시를 되찾은 부품들: 번호 → 지금 자리 */
  const back = new Map<number, string[]>();
  for (const [x, key] of to) if (!x.at && !x.path) back.set(x.no, [...(back.get(x.no) ?? []), key]);
  const rowOf = new Map(from.map((no, row) => [no, row]));
  /** 번호마다 아직 자리를 주지 않은 부품 */
  const left = new Map<number, { row: number; free: Set<number>; paths: Map<string, number[]>; units: Map<number, number[]>; every: Map<string, number> }>();
  const of = (no: number): ReturnType<typeof left.get> => {
    if (left.has(no)) return left.get(no);
    const row = no ? rowOf.get(no) : undefined;
    if (row === undefined) return undefined;
    const x = { row, free: new Set<number>(), paths: new Map<string, number[]>(), units: new Map<number, number[]>(), every: new Map<string, number>() };
    const put = <K,>(m: Map<K, number[]>, key: K, k: number): void => void (m.get(key)?.push(k) ?? m.set(key, [k]));
    for (let k = 0; k < now.rows[row]!.count; k++) {
      const { path } = now.id(row, k);
      if (path) x.every.set(path, k);
      if (marks.of.has(keyOf(row, k))) continue;
      x.free.add(k);
      if (path) put(x.paths, path, k);
      put(x.units, now.unit(row, k), k);
    }
    left.set(no, x);
    return x;
  };
  const live = ({ gone: _, ...s }: Spot, row: number, k: number): Spot => (void _, { ...s, ...now.id(row, k), no: now.rows[row]!.no, unit: now.unit(row, k) });
  const take = (s: Spot, list: Iterable<number> | undefined): Spot | null => {
    const x = of(s.no)!;
    for (const k of list ?? []) if (x.free.delete(k)) return live(s, x.row, k);
    return null;
  };
  const cuts = cutKeys(was);
  const out = new Map<Spot, Spot>();
  const every = [...laid.sheets, ...(laid.bars ?? [])];
  for (const held of [true, false]) {
    const own = every.filter((x) => isHeld(x, cuts) === held).flatMap((x) => x.spots);
    for (const s of own) {
      const x = s.gone ? undefined : old.get(idKey(s));
      if (s.gone === 'cut') {
        const key = back.get(s.no)?.shift();
        if (key) out.set(s, live(s, ...(key.split(' ').map(Number) as [number, number])));
      } else if (s.gone === 'bad') {
        const k = s.path ? of(s.no)?.every.get(s.path) : undefined;
        out.set(s, k === undefined ? emptied(s, 'bad') : { ...live(s, of(s.no)!.row, k), gone: 'bad' });
      } else if (x?.mask) {
        const key = to.get(x);
        out.set(s, key ? live(s, ...(key.split(' ').map(Number) as [number, number])) : hid.has(x) ? { ...s, at: '' } : emptied(s, 'cut'));
      }
    }
    // 자르지 않은 부품: 굳은 장의 것이 먼저다. 빈 자리에는 그 부품이 돌아왔을 때만
    const ways: ((s: Spot) => Spot | null)[] = [
      (s) => (s.gone || !s.path ? null : take(s, of(s.no)?.paths.get(s.path))),
      (s) => (s.gone || !unseen(s) ? null : { ...s, at: '' }),
      (s) => (s.gone || !s.unit || s.unit < 0 ? null : take(s, of(s.no)?.units.get(s.unit))),
      (s) => (s.gone ? null : take(s, of(s.no)?.free)),
      (s) => (held && s.gone === 'free' ? take(s, of(s.no)?.free) : null),
    ];
    for (const way of ways)
      for (const s of own) {
        if (out.has(s) || (s.gone && s.gone !== 'free')) continue;
        const got = s.gone || of(s.no) || unseen(s) ? way(s) : null;
        if (got) out.set(s, got);
      }
  }
  const move = (x: LaidSheet): LaidSheet => ({ ...x, spots: x.spots.map((s) => out.get(s) ?? (s.gone ? s : emptied(s, 'free'))) });
  return { sheets: laid.sheets.map(move), ...(laid.bars ? { bars: laid.bars.map(move) } : {}) };
}

/** 609차: 그 부품들이 모두 없어진 배치(현장 하나를 뺐다). 이미 자른 것은 잘라 낸 자리, 나머지는 빈 자리다. 부품이 하나도 남지 않은, 굳지 않은 장은 없앤다 */
export function dropped(laid: Laid, cuts: ReadonlySet<string>, mine: (s: Spot) => boolean): Laid {
  const own = (l: readonly LaidSheet[]): LaidSheet[] => l.flatMap((x) => { const y = { ...x, spots: x.spots.map((s) => (s.gone || !mine(s) ? s : emptied(s, cuts.has(idKey(s)) ? 'cut' : 'free'))) }; return y.spots.some((s) => !s.gone) || isHeld(y, new Set()) ? [y] : []; });
  return { ...laid, sheets: own(laid.sheets), ...(laid.bars ? { bars: own(laid.bars) } : {}) };
}
/** 두 기기의 배치를 더한다. 이 기기에 굳은 장이 없으면 저쪽 것을 그대로 쓰고, 있으면 저쪽에서 굳은 장 가운데 이 기기의 굳은 장과 부품이 겹치지 않는 것만 더한다. other: 더하지 못했거나 번호를 바꾼 장이 있다 */
export function mergeLaid(mine: Laid | undefined, theirs: Laid | undefined, cuts: ReadonlySet<string>): { laid: Laid | undefined; other: boolean } {
  if (!theirs) return { laid: mine, other: false };
  if (!mine) return { laid: theirs, other: false };
  let other = false;
  const same = (a: LaidSheet, b: LaidSheet): boolean => a.no === b.no && a.spots.length === b.spots.length && a.spots.every((s, i) => { const t = b.spots[i]!; return Math.abs(s.x - t.x) + Math.abs(s.y - t.y) + Math.abs(s.dx - t.dx) + Math.abs(s.dy - t.dy) < 0.01 && (s.gone || t.gone ? s.no === t.no : idKey(s) === idKey(t)); });
  const both = (a: LaidSheet[], b: LaidSheet[]): LaidSheet[] => {
    const held = a.filter((x) => isHeld(x, cuts));
    if (!held.length) return b.length ? b : a;
    const add: LaidSheet[] = [];
    const nos = new Set(held.map((x) => x.no));
    const seen = new Set(held.flatMap((x) => x.spots.flatMap((s) => (s.gone ? [] : [idKey(s)]))));
    for (const x of b) {
      if (!isHeld(x, cuts) || held.some((y) => same(x, y))) continue;
      if (x.spots.some((s) => !s.gone && seen.has(idKey(s)))) {
        other = true;
        continue;
      }
      let { no } = x;
      if (nos.has(no)) {
        other = true;
        while (nos.has(no)) no++;
      }
      nos.add(no);
      for (const s of x.spots) if (!s.gone) seen.add(idKey(s));
      add.push({ ...x, no });
    }
    // 저쪽의 굳은 장에 든 부품이 이 기기의 굳지 않은 장에도 있으면 그 장은 버린다(다시 앉힌다)
    const met = new Set(add.flatMap((x) => x.spots.map(idKey)));
    const taken = new Set(add.map((x) => x.no));
    return [...a.filter((x) => held.includes(x) || (!taken.has(x.no) && !x.spots.some((s) => !s.gone && met.has(idKey(s))))), ...add];
  };
  const [sheets, bars] = [both(mine.sheets, theirs.sheets), both(mine.bars ?? [], theirs.bars ?? [])];
  return { laid: { sheets, ...(bars.length ? { bars } : {}), ...outs(mine.out, mine.barsOut) }, other };
}

// ───────────────────────── 적는 꼴 ─────────────────────────

const HANDS = [undefined, 'on', 'off'] as const;
const GONE = [undefined, 'cut', 'free', 'bad'] as const;
const mm = (v: number): number => Math.round(1000 * v) / 1000;
const packSheet = (x: LaidSheet): unknown[] => [
  x.no, x.lot, mm(x.thick), [x.board.length, x.board.width, x.board.kerf, x.board.trim].map(mm), HANDS.indexOf(x.hand),
  x.spots.map((s) => [s.no, ...[s.x, s.y, s.dx, s.dy].map(mm), (s.turned ? 1 : 0) + (s.over ? 2 : 0) + 4 * GONE.indexOf(s.gone), s.at, s.path, s.own, s.unit, ...(s.ends ? [s.ends.map((e) => e.map(({ to, by }) => [to, mm(by)]))] : s.match ? [0] : []), ...(s.match ? [[s.match.name, s.match.k, s.match.n, (s.match.over ? 1 : 0) + (s.match.half ? 2 : 0)]] : [])]),
  x.cuts.flat().map(mm), x.rest.flat().map(mm),
  x.scrap ? [mm(x.scrap.length), mm(x.scrap.width), mm(x.scrap.tape ?? 0), ...(x.scrap.room ? [x.scrap.room.map(mm)] : [])] : 0,
  x.from ? [x.from.no, x.from.unit ?? -1, x.from.burnt ? 1 : 0] : 0,
  ...(x.saw?.length ? [x.saw.map(mm)] : []),
];
export const packLaid = ({ sheets, bars, out, barsOut }: Laid): Record<string, unknown> => ({ s: sheets.map(packSheet), ...(bars?.length ? { b: bars.map(packSheet) } : {}), ...(out?.length ? { o: out } : {}), ...(barsOut?.length ? { p: barsOut } : {}) });

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const real = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const reals = (v: unknown, n: number): v is number[] => Array.isArray(v) && v.length === n && v.every(real);
const whole = (v: unknown, from = 0): v is number => Number.isSafeInteger(v) && (v as number) >= from;
const isMark = (v: unknown): v is string => typeof v === 'string' && /^(?:[0-9a-f]{8})?$/.test(v);
function readSpot(v: unknown): Spot | null {
  const [no, x, y, dx, dy, flags, at, path, own, unit, ends, tag] = list(v);
  const [name, k, n, way] = list(tag);
  const match = typeof name === 'string' && name.length <= 40 && whole(k, 1) && whole(n, k) && whole(way) && way < 4 ? { name, k, n, over: !!(way & 1), half: !!(way & 2) } : null;
  if (!whole(no) || !reals([x, y, dx, dy], 4) || (dx as number) < 0 || (dy as number) < 0 || !whole(flags) || flags > 15 || typeof at !== 'string' || at.length > 60 || !isMark(path) || !isMark(own) || !whole(unit)) return null;
  const lean = list(ends).map((e) => list(e).flatMap((l) => { const [to, by] = list(l); return whole(to) && to < 4 && real(by) ? [{ to: to as 0 | 1 | 2 | 3, by }] : []; }));
  const gone = GONE[flags >> 2];
  return { no, x: x as number, y: y as number, dx: dx as number, dy: dy as number, at, path, own, unit, ...(flags & 1 ? { turned: true } : {}), ...(flags & 2 ? { over: true } : {}), ...(gone ? { gone } : {}), ...(lean.length === 2 ? { ends: lean as unknown as BarCut['ends'] } : {}), ...(match ? { match } : {}) };
}
/** 네 수씩 */
const fours = (v: unknown): [number, number, number, number][] | null => {
  const l = list(v);
  return l.length % 4 || !l.every(real) ? null : Array.from({ length: l.length / 4 }, (_, i) => l.slice(4 * i, 4 * i + 4) as [number, number, number, number]);
};
function readSheet(v: unknown): LaidSheet | null {
  const [no, lot, thick, board, hand, spots, cuts, rest, scrap, from, order] = list(v);
  // 읽지 못한 차례는 버리고 다시 짓는다
  const saw = list(order);
  const [own, lines, rooms] = [list(spots).map(readSpot), fours(cuts), fours(rest)];
  if (!whole(no, 1) || !isMark(lot) || !real(thick) || !reals(board, 4) || !(board[0]! > 0) || !whole(hand) || hand > 2 || !own.length || own.some((s) => !s) || !lines || !rooms) return null;
  const [length, width, tape, room] = list(scrap);
  if (scrap && (!reals([length, width, tape], 3) || (room !== undefined && !reals(room, 4)))) return null;
  const [part, unit, burnt] = list(from);
  if (from && (!whole(part) || !whole(unit, -1))) return null;
  return {
    no, lot, thick, board: { length: board[0]!, width: board[1]!, kerf: board[2]!, trim: board[3]! }, spots: own as Spot[], cuts: lines, rest: rooms,
    ...(scrap ? { scrap: { length: length as number, width: width as number, ...(tape ? { tape: tape as number } : {}), ...(room ? { room: room as [number, number, number, number] } : {}) } } : {}),
    ...(from ? { from: { no: part as number, ...((unit as number) >= 0 ? { unit: unit as number } : {}), ...(burnt === 1 ? { burnt: true } : {}) } } : {}),
    ...(HANDS[hand] ? { hand: HANDS[hand] } : {}),
    ...(saw.length && saw.length % MARK === 0 && saw.every((x, i) => real(x) && (i % MARK > 0 || (whole(x) && x < 8))) ? { saw: saw as number[] } : {}),
  };
}
/** 읽지 못한 장은 버린다: 그 부품은 다시 앉힌다. 번호가 겹치면 앞의 것만 */
export function readLaid(v: unknown): Laid | null {
  const e = (typeof v === 'object' && v ? v : {}) as Record<string, unknown>;
  const read = (l: unknown): LaidSheet[] => {
    const seen = new Set<number>();
    return list(l).flatMap((x) => { const s = readSheet(x); if (!s || seen.has(s.no)) return []; seen.add(s.no); return [s]; });
  };
  const [sheets, bars] = [read(e.s), read(e.b)];
  const ats = (l: unknown): string[] => list(l).filter((x): x is string => typeof x === 'string' && x.length < 60);
  return sheets.length || bars.length ? { sheets, ...(bars.length ? { bars } : {}), ...outs(ats(e.o), ats(e.p)) } : null;
}
