/**
 * 621차: 부품 하나만 다시 만들기(DOM 없음) — 찍히거나 잘못 자른 한 장(무늬를 이은 묶음이면 짝까지)을 가진 남은 판 가운데 어디에서 켤지 고르고, 그 자리를 배치에 적을 꼴로 낸다. 화면은 remakeview.ts, 종이는 remakepaper.ts다.
 *
 * - 드는 판 가운데 넓이가 가장 작은 것이 먼저다: 큰 토막은 다음에 쓸 데가 많다. 넓이가 같으면 긴 변이 짧은 것, 그다음 작업장에 이미 나와 있는 것
 * - 크기는 재단 크기이고, 결 · 돌리기 · 톱날 · 가장자리 여유는 원판에 앉힐 때와 같은 값이다. 자르기 시작한 원판에 남은 네모는 톱날과 여유를 이미 뺀 것이라 여유를 다시 빼지 않는다
 * - 쓰기로 한 토막은 뺀다: 지금 배치에 든 것(켜기 전이라도), 장부에서 다른 현장의 몫. 장부에서 이미 뺀 장은 두 번 빼지 않는다
 * - 켜는 법은 둘뿐이다(가로로 먼저, 세로로 먼저). 돌려도 되면 넷을 견줘, 다시 쓸 만한 토막이 가장 크게 남는 것을 쓴다
 * - 고른 자리는 굳은 장 하나로 적는다(laid.ts). 그래서 다시 앉혀도 그대로이고, 켜는 차례 · 장부 · 재료비 · 공정 시간이 여느 원판과 같이 센다. 앞의 자리는 못 쓰는 자리가 된다
 * - 일의 양: 가진 토막의 갈래 수에 비례한다
 */
import type { Block, MatchAsk } from '../convert/match';
import { misfit, type NestSheet, type NestSetup, offcutsOf, type Turn, usable } from '../convert/nest';
import type { EdgeView } from './edgeview';
import { type Laid, type LaidSheet, type Spot, spoiled } from './laid';
import type { PlateList } from './protocol';
import { keyOf, type Pieces, type Redo } from './shopmarks';
import { amounts, type Item, type Need, sameStuff, type Stock, stuffOf } from './stock';
import { workItems } from './worksum';

/** 까닭. 기억에는 차례만 적는다 */
export const REASONS = ['찍힘', '잘못 자름', '크기 틀림', '잃어버림'] as const;
/** 판이 온 데: 새 원판, 장부의 토막, 자르기 시작한 원판에 남은 것, 「남은 토막부터 쓰기」에 적은 것 */
export type From = 'new' | 'book' | 'desk' | 'typed';
export const FROMS: readonly From[] = ['new', 'book', 'desk', 'typed'];

/** 켤 판 하나(같은 것이 여럿이면 n) */
export interface Board extends Pick<NestSetup, 'length' | 'width' | 'kerf' | 'trim'> {
  from: From;
  n: number;
  /** 자르기 시작한 원판에 남은 것: 몇 번 장의 어느 네모이고, 그 장에서는 뒤집어 놓나 */
  at?: { no: number; rest: number; over: boolean };
}
export interface Seat {
  x: number;
  y: number;
  dx: number;
  dy: number;
  turned: boolean;
  cuts: NestSheet['cuts'];
  rest: NestSheet['rest'];
  /** 다시 쓸 만한 토막 가운데 가장 넓은 것의 넓이 */
  spare: number;
}
export interface Fit {
  board: Board;
  seat: Seat;
}
/** 부품을 앉힐 바탕(nestview.ts) */
export interface OneBase {
  /** 묶음의 지문(laid.ts)과 두께, 재질 */
  lot: string;
  thick: number;
  mats: readonly string[];
  /** 재단 크기. 셈하지 못했으면 마감 크기다 */
  size: readonly [number, number];
  turn: Turn;
  /** 새 원판 */
  board: Pick<NestSetup, 'length' | 'width' | 'kerf' | 'trim'>;
  /** 「남은 토막부터 쓰기」에 적은 것과, 그 가운데 아직 켜지 않은 장에 쓰기로 한 수 */
  typed: readonly { length: number; width: number; n: number; spoken: number }[];
  /** 적어 둔 배치와, 자르기 시작한 장에 남은 것 */
  laid: Laid | null;
  rests: readonly { no: number; rest: number; length: number; width: number; kerf: number; over: boolean }[];
}

const SLACK = 0.02;
/** 판 하나에 한 장(이나 덩이)을 앉힌다. 들지 않으면 null */
export function seatOne([l, w]: readonly [number, number], turn: Turn, b: Pick<Board, 'length' | 'width' | 'kerf' | 'trim'>, unit: 'mm' | 'in'): Seat | null {
  const [long, wide] = usable(b, b);
  let best: Seat | null = null;
  // 남는 것이 하나도 없는 판이 가장 꼭 맞는 판이다: 0도 앞의 것보다 낫다
  let most: [number, number] = [-Infinity, -Infinity];
  for (const turned of [false, true]) {
    if (turned ? turn === false : turn === 'cross') continue;
    const [dx, dy] = turned ? [w, l] : [l, w];
    if (misfit([dx, dy], [long, wide], false)) continue;
    const [x, y, right, up] = [b.trim, b.trim, long - dx - b.kerf, wide - dy - b.kerf];
    for (const across of [true, false]) {
      const cuts: NestSheet['cuts'] = [];
      if (wide - dy > SLACK) cuts.push([x, y + dy, x + (across ? long : dx), y + dy]);
      if (long - dx > SLACK) cuts.push([x + dx, y, x + dx, y + (across ? dy : wide)]);
      if (!across) cuts.reverse();
      const all: NestSheet['rest'] = across ? [[x + dx + b.kerf, y, right, dy], [x, y + dy + b.kerf, long, up]] : [[x + dx + b.kerf, y, right, wide], [x, y + dy + b.kerf, dx, up]];
      const rest = all.filter((r) => r[2] > SLACK && r[3] > SLACK);
      const good = offcutsOf({ rest }, unit).map((r) => r.length * r.width);
      const v: [number, number] = [good[0] ?? 0, good.reduce((s, a) => s + a, 0)];
      if (v[0] > most[0] + 1 || (v[0] > most[0] - 1 && v[1] > most[1] + 1)) [best, most] = [{ x, y, dx, dy, turned, cuts, rest, spare: v[0] }, v];
    }
  }
  return best;
}
const near = (a: number, b: number): boolean => Math.abs(a - b) <= 0.1001;
/** 드는 판들. 가장 알맞은 것부터, 새 원판은 끝에 */
export function fitsOf(l: readonly Board[], size: readonly [number, number], turn: Turn, unit: 'mm' | 'in'): Fit[] {
  const rank: Readonly<Record<From, number>> = { desk: 0, typed: 1, book: 2, new: 3 };
  return l
    .flatMap((board): Fit[] => { const seat = board.n > 0 ? seatOne(size, turn, board, unit) : null; return seat ? [{ board, seat }] : []; })
    .sort(({ board: a }, { board: b }) => +(a.from === 'new') - +(b.from === 'new') || a.length * a.width - b.length * b.width || Math.max(a.length, a.width) - Math.max(b.length, b.width) || rank[a.from] - rank[b.from]);
}

/** 장부에서 빼지 않은 장의 앞 글: 갈래와 번호, 크기(stockneeds.ts의 지문에서 자리를 뺀 것) */
const markOf = (no: number, size: readonly number[]): string => `board|${no}|${size.map((v) => v.toFixed(1)).join('x')}`;
const sheetsIn = (moves: Stock['moves'], site: string): Set<string> => new Set(moves.flatMap((m) => (m.mark !== undefined && !m.undone && m.site === site ? [m.mark.slice(0, m.mark.lastIndexOf('|'))] : [])));
/** 고르지 않은 까닭마다의 장수: 두께가 다름, 쓰기로 함, 여유를 빼면 모자람, 작거나 결이 어긋남 */
export interface Passed {
  thick: number;
  spoken: number;
  tight: number;
  small: number;
}
/** 가진 판들. need: 장부에서 이 재질을 부르는 것, site: 장부의 현장 이름 */
export function boardsFor(base: OneBase, book: { stock: Stock; site: string; need: Pick<Need, 'kind' | 'name' | 'dims' | 'mark'> } | null, unit: 'mm' | 'in'): { boards: Board[]; passed: Passed } {
  const { kerf, trim } = base.board;
  const passed: Passed = { thick: 0, spoken: 0, tight: 0, small: 0 };
  const boards: Board[] = [];
  /** 지금 배치에 든 토막들: 켜기 전이라도 쓰기로 한 것이다. 설계가 바뀌어 남은 부품을 켜는 장은 토막이 아니다 */
  const used = (base.laid?.sheets ?? []).filter((x) => x.scrap && !x.from && x.lot === base.lot);
  const done = book ? sheetsIn(book.stock.moves, book.site) : new Set<string>();
  const own: Item[] = [];
  if (book) {
    const { stock, site, need } = book;
    const stuff = stuffOf(stock, need);
    const now = amounts(stock);
    const held = (id: number): number => [...stock.holds].reduce((s, [k, l]) => s + (k === site ? 0 : (l.get(id) ?? 0)), 0);
    for (const x of stuff.name ? stock.items : []) {
      if (!x.off || x.kind !== 'board') continue;
      const { have } = now.get(x.id)!;
      if (!sameStuff(x, stuff)) {
        if (x.name === stuff.name) passed.thick += have;
        continue;
      }
      // 다 쓴 것도 장부가 아는 토막이다: 같은 크기를 적어 둔 것이 남아 있어도 있는 것으로 세지 않는다
      own.push(x);
      if (!have) continue;
      const [length, width] = x.size as [number, number];
      const mine = used.filter((s) => near(s.scrap!.length, length) && near(s.scrap!.width, width) && !done.has(markOf(s.no, [s.scrap!.length, s.scrap!.width]))).length;
      const free = Math.max(0, have - mine - held(x.id));
      passed.spoken += have - free;
      boards.push({ from: 'book', n: free, length, width, kerf, trim });
    }
  }
  for (const { length, width, n, spoken } of base.typed) {
    // 장부에서 옮겨 적은 것이면 같은 토막이다
    if (own.some((x) => near(x.size[0]!, length) && near(x.size[1]!, width))) continue;
    passed.spoken += Math.min(n, spoken);
    boards.push({ from: 'typed', n: Math.max(0, n - spoken), length, width, kerf, trim });
  }
  for (const { no, rest, length, width, kerf: was, over } of base.rests) {
    const sheet = base.laid!.sheets.find((x) => x.no === no)!;
    // 그 장을 장부에서 뺐으면 남은 토막도 장부에 적었다
    if (done.has(markOf(no, sheet.scrap ? [sheet.scrap.length, sheet.scrap.width] : [sheet.board.length, sheet.board.width]))) continue;
    boards.push({ from: 'desk', n: 1, length, width, kerf: Math.max(kerf, was), trim: 0, at: { no, rest, over } });
  }
  for (const b of boards) if (b.n && !seatOne(base.size, base.turn, b, unit)) passed[seatOne(base.size, base.turn, { ...b, trim: 0 }, unit) ? 'tight' : 'small'] += b.n;
  boards.push({ from: 'new', n: 1, ...base.board });
  return { boards, passed };
}

/** 다시 만들 것 하나: 목록의 자리와 알아보는 것 */
export interface Again {
  row: number;
  nth: number;
}
/** 고른 자리를 배치에 적는다. 앞의 자리는 못 쓰게 되고, 새 장은 쓰지 않은 번호로 굳는다. block: 무늬를 이은 덩이면 그것 */
export function relaid(base: OneBase, { board, seat }: Fit, l: readonly Again[], now: Pieces, block: Block | null = null): { laid: Laid; no: number } {
  const ids = l.map(({ row, nth }) => ({ ...now.id(row, nth), no: now.rows[row]!.no, unit: now.unit(row, nth) }));
  const ats = new Set(ids.map((x) => x.at));
  const was = base.laid ?? { sheets: [] };
  const sheets = ids.reduce<readonly LaidSheet[]>((all, x) => spoiled(all, x.at), was.sheets);
  const [x0, y0] = board.at ? sheets.find((x) => x.no === board.at!.no)!.rest[board.at.rest]! : [0, 0];
  const over = !!board.at?.over;
  const spots = ids.map((id, k): Spot => {
    const s = block?.seats[k];
    const { name = '', all = 0, pieces = [] } = block?.ask ?? {};
    if (!s) return { ...id, x: x0 + seat.x, y: y0 + seat.y, dx: seat.dx, dy: seat.dy, ...(seat.turned ? { turned: true } : {}), ...(over ? { over: true } : {}) };
    return { ...id, x: x0 + seat.x + s.x, y: y0 + seat.y + s.y, dx: s.dx, dy: s.dy, ...(s.turned ? { turned: true } : {}), ...(s.over ? { over: true } : {}), match: { name, k: pieces[k]!.no ?? k + 1, n: all || pieces.length, over: s.over, half: s.half } };
  });
  const cuts: NestSheet['cuts'] = [...seat.cuts, ...(block?.cuts ?? []).map(([a, b, c, d]): NestSheet['cuts'][number] => [seat.x + a, seat.y + b, seat.x + c, seat.y + d])];
  const rest: NestSheet['rest'] = [...seat.rest, ...(block?.rest ?? []).map(([a, b, c, d]): NestSheet['rest'][number] => [seat.x + a, seat.y + b, c, d])];
  const out = was.out?.filter((at) => !ats.has(at));
  const { out: _, ...kept } = was;
  void _;
  const done = (list: LaidSheet[], no: number): { laid: Laid; no: number } => ({ laid: { ...kept, sheets: list, ...(out?.length ? { out } : {}) }, no });
  if (board.at) {
    const { no, rest: at } = board.at;
    return done(sheets.map((x) => (x.no !== no ? x : { ...x, spots: [...x.spots, ...spots], cuts: [...x.cuts, ...cuts.map(([a, b, c, d]): NestSheet['cuts'][number] => [x0 + a, y0 + b, x0 + c, y0 + d])], rest: [...x.rest.filter((__, i) => i !== at), ...rest.map(([a, b, c, d]): NestSheet['rest'][number] => [x0 + a, y0 + b, c, d])] })), no);
  }
  const no = sheets.reduce((m, x) => Math.max(m, x.no), 0) + 1;
  const { length, width, kerf, trim } = board;
  return done([...sheets, { no, lot: base.lot, thick: base.thick, board: board.from === 'new' ? { length, width, kerf, trim } : { ...base.board }, ...(board.from === 'new' ? {} : { scrap: { length, width } }), hand: 'on', spots, cuts, rest }], no);
}

/** 그 한 장이 든 무늬 묶음 */
export const askWith = (asks: readonly MatchAsk[], { row, nth }: Again): MatchAsk | null => asks.find((x) => x.pieces.some((p) => p.row === row && p.nth === nth)) ?? null;

/** 기록 → 지금 목록의 그 한 장. 자리로, 고친 파일이면 GUID의 길로. 없으면 null */
export function redoAt(l: readonly Redo[], now: Pieces): (Again | null)[] {
  if (!l.length) return [];
  const [at, path] = [new Map<string, Again>(), new Map<string, Again | null>()];
  now.rows.forEach(({ count }, row) => { for (let nth = 0; nth < count; nth++) { const id = now.id(row, nth); at.set(id.at, { row, nth }); if (id.path) path.set(id.path, path.has(id.path) ? null : { row, nth }); } });
  return l.map((x) => (x.at ? at.get(x.at) : path.get(x.path)) ?? null);
}
/** 까닭마다의 수 */
export const reasonSums = (l: readonly Redo[]): number[] => REASONS.map((_, k) => l.filter((x) => x.why === k).length);

/** 다시 만드느라 더 든 것. 새 원판은 배치에 이미 들어 있다. lost: 지금 목록에 없어 엣지를 셈하지 못한 수 */
export interface Extras {
  /** 재질마다의 엣지(mm) */
  edge: Map<string, number>;
  /** 철물의 종류(goods.ts GoodKind.key)마다의 수 */
  goods: Map<string, number>;
  fresh: number;
  lost: number;
}
export function extrasOf(l: readonly Redo[], now: Pieces, list: PlateList, edges: Pick<EdgeView, 'cut' | 'cutLoops' | 'chosen'>): Extras {
  const out: Extras = { edge: new Map(), goods: new Map(), fresh: new Set(l.flatMap((x) => (x.from === 0 ? [`${x.t} ${x.sheet}`] : []))).size, lost: 0 };
  const rows = new Map<number, number>();
  for (const p of redoAt(l, now)) if (p) rows.set(p.row, (rows.get(p.row) ?? 0) + 1); else out.lost++;
  for (const x of l) for (const [key, n] of x.goods ?? []) out.goods.set(key, (out.goods.get(key) ?? 0) + n);
  if (!rows.size) return out;
  // 한 장의 것을 다시 만든 수만큼: 같은 장을 두 번 다시 만들었으면 두 번 든다
  for (const x of workItems(list, edges, new Map([...rows.keys()].map((row) => [row, [0]]))).items) {
    if (x.kind !== 'edge' || !x.exact.startsWith('0|')) continue;
    const mat = x.exact.slice(2);
    out.edge.set(mat, (out.edge.get(mat) ?? 0) + (x.len ?? 0) * rows.get(x.row)!);
  }
  return out;
}
/** 그 한 장이 앉은 장. 못 쓰게 된 자리는 아니다 */
export const seatIn = (laid: Laid | null | undefined, at: string): { sheet: LaidSheet; spot: Spot } | null => {
  for (const sheet of laid?.sheets ?? []) { const spot = sheet.spots.find((s) => !s.gone && s.at === at); if (spot) return { sheet, spot }; }
  return null;
};
export const againKey = (x: Again): string => keyOf(x.row, x.nth);
