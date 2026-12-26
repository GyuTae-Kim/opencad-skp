/**
 * 610차: 가진 재료의 장부와 살 것의 셈(DOM 없음). 화면은 stockview.ts, 드는 것을 모으는 것은 stockneeds.ts, 이 브라우저에 두는 것은 stockstore.ts다.
 * 전에는 원판 · 각재 · 엣지 · 철물이 몇이나 드는지만 셌다. 살 것은 창고에 있는 것을 빼고 롤이나 봉으로 올려 사는 곳마다 손으로 적어야 했다.
 *
 * - 가진 수는 따로 적지 않는다. 들고난 줄(Move)을 모두 더한 것이 가진 수다: 산 것 − 반품한 것 − 자르거나 쓴 것 − 버린 것 + 남긴 토막, 그리고 세어 보고 고친 차이. 그래서 장부의 앞뒤가 늘 맞는다.
 *   줄은 지우지 않고 되돌렸다고 적는다(undone). 되돌리면 모자라게 되는 줄(남긴 토막을 이미 다른 데 썼다)은 되돌리지 못한다
 * - 주문했지만 아직 오지 않은 것(wait)은 가진 것과 따로 둔다. 창고를 세어 고칠 때 섞이면 그만큼 또 사게 된다
 * - 재료의 하나(Item)는 갈래 · 이름 · 두께(단면, 테이프의 두께) · 크기다. 토막은 같은 이름의 다른 줄이고 사는 것이 아니다. 길이는 mm, 엣지의 수량은 mm로 센 정수다. 원판의 앞의 수가 결 방향이다: 2440 × 1220과 1220 × 2440은 다른 판이고, 돌려도 되는 묶음일 때만 같이 본다
 * - 모형의 재질과 장부의 재료는 이름과 두께(0.1 mm까지)가 같을 때만 저절로 잇는다. 나머지는 사람이 고른 것(links)을 지문으로 기억한다. 재질을 칠하지 않은 것은 무엇인지 모르므로 그 현장에서만 기억한다
 * - 살 것: 한 재료에 든 것을 모두 더하고, 이미 쓴 것을 빼고, 버리는 여유를 더하고, 쓸 수 있는 것을 뺀 다음 한 번만 올린다. 줄마다 따로 빼면 같은 재고를 두 번 세고, 따로 올리면 봉을 더 산다
 * - 쓸 수 있는 것 = 가진 것 − 자르기 시작했지만 장부에서 빼지 않은 것(pend) + 오는 것 − 다른 현장의 몫(holds). 두 현장이 같은 재고를 저마다 있는 것으로 세지 않게 한다. 샀다고 표시하면 그 현장의 몫으로 잡힌다
 * - 일의 양: 들고난 줄의 수와 드는 재료의 수에 비례한다(재료를 찾는 것은 재료의 수와의 곱이다)
 */
import type { Mixed } from './filetext';

export type Kind = 'board' | 'bar' | 'edge' | 'goods';
export const KINDS: readonly Kind[] = ['board', 'bar', 'edge', 'goods'];
/** count: 세어 보고 고침, buy: 삼, back: 반품, drop: 버림, cut: 자름(원판을 빼고 토막을 더한다), use: 씀(엣지와 철물) */
export type Why = 'count' | 'buy' | 'back' | 'drop' | 'cut' | 'use';
export const WHYS: readonly Why[] = ['count', 'buy', 'back', 'drop', 'cut', 'use'];

export interface Item {
  id: number;
  kind: Kind;
  name: string;
  /** 원판 [두께], 각재 [큰 변, 작은 변], 엣지 [테이프의 두께](모르면 0), 철물은 비었다. mm */
  dims: number[];
  /** 원판 [결 방향, 폭], 각재 [길이], 나머지는 비었다. mm */
  size: number[];
  /** 토막 */
  off?: true;
  shop: string;
  code: string;
  /** 사는 단위 하나의 양: 엣지는 롤의 길이(mm, 모르면 0), 철물은 한 봉의 개수, 나머지는 1 */
  pack: number;
  /** 엣지에서 버리는 여유(0.1 %의 정수) */
  waste: number;
  /** 사는 단위 하나의 값(money.ts). 없으면 빈 글 */
  price: string;
}
export type Stuff = Pick<Item, 'kind' | 'name' | 'dims'>;
export interface Move {
  id: number;
  /** 「2026-12-26」 */
  day: string;
  why: Why;
  /** 어느 현장의 것인가(없으면 빈 글) */
  site: string;
  /** 재료와 들고난 수(엣지는 mm) */
  lines: [item: number, n: number][];
  /** 주문했고 아직 오지 않았다 */
  wait?: true;
  undone?: true;
  /** 자른 장: 번호와 그 장의 지문(stockneeds.ts) */
  no?: number;
  mark?: string;
}
export interface Stock {
  items: Item[];
  moves: Move[];
  next: number;
  /** 모형의 재질의 지문 → 장부의 재료 */
  links: Map<string, Pick<Item, 'name' | 'dims'>>;
  /** 이름을 고친 재료: 앞의 이름 → 지금 이름. 앞의 이름으로 칠한 다른 파일도 이어진다 */
  olds: { was: Stuff; to: Pick<Item, 'name' | 'dims'> }[];
  /** 현장마다 잡아 둔 몫: 재료 → 수 */
  holds: Map<string, Map<number, number>>;
  /** 현장의 이름 → 그 이름으로 적은 파일의 지문. 이름만 같은 다른 현장인지 알아보는 데 쓴다 */
  sites: Map<string, string>;
  /** 보내는 이, 사는 곳마다의 받는 이 */
  me: string;
  shops: Map<string, string>;
}
export const emptyStock = (): Stock => ({ items: [], moves: [], next: 1, links: new Map(), olds: [], holds: new Map(), sites: new Map(), me: '', shops: new Map() });

/** 드는 것 하나 */
export interface Need extends Stuff {
  size: number[];
  off?: true;
  /** 90° 돌려도 되는 원판 */
  turn?: true;
  /** 모형의 재질의 지문(links의 열쇠) */
  mark: string;
  /** 재료비 셈의 열쇠(costkey.ts) */
  cost: string;
  n: number;
  /** 현장마다의 몫(모은 것일 때) */
  by?: readonly (readonly [site: number, n: number])[];
  /** 뒤집어 놓은 철물의 수 */
  flip?: number;
  /** 재질을 칠하지 않아 무엇인지 모른다 */
  bare?: true;
  say?: Mixed;
}

const SAME = 0.1001;
const near = (a: readonly number[], b: readonly number[], by = SAME): boolean => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]!) <= by);
/** 테이프는 0.45와 0.5 mm가 다른 물건이다 */
const fine = (kind: Kind): number => (kind === 'edge' ? 0.0201 : SAME);
export const sameStuff = (a: Stuff, b: Stuff): boolean => a.kind === b.kind && a.name === b.name && near(a.dims, b.dims, fine(a.kind));
const fits = (x: Pick<Item, 'size'>, size: readonly number[], turn?: boolean): boolean => near(x.size, size) || (!!turn && size.length === 2 && near(x.size, [size[1]!, size[0]!]));

/** 재료마다 가진 것과 오는 것 */
export function amounts({ items, moves }: Pick<Stock, 'items' | 'moves'>): Map<number, { have: number; wait: number }> {
  const out = new Map(items.map((x) => [x.id, { have: 0, wait: 0 }]));
  for (const m of moves) if (!m.undone) for (const [id, n] of m.lines) { const x = out.get(id); if (x) x[m.wait ? 'wait' : 'have'] += n; }
  return out;
}
/** 다른 현장들이 잡아 둔 몫 */
function heldBy({ holds }: Pick<Stock, 'holds'>, mine: ReadonlySet<string>): Map<number, number> {
  const out = new Map<number, number>();
  for (const [site, l] of holds) if (!mine.has(site)) for (const [id, n] of l) out.set(id, (out.get(id) ?? 0) + n);
  return out;
}
/** 그 드는 것이 장부의 무슨 재료인가. 고른 것이 없으면 모형의 이름 그대로 */
export const stuffOf = ({ links, olds }: Pick<Stock, 'links' | 'olds'>, need: Pick<Need, 'kind' | 'name' | 'dims' | 'mark'>): Stuff => { const to = links.get(need.mark) ?? olds.find((x) => sameStuff(x.was, need))?.to; return { kind: need.kind, name: to?.name ?? need.name, dims: [...(to?.dims ?? need.dims)] }; };
export function findItem(book: Pick<Stock, 'items' | 'links' | 'olds'>, need: Pick<Need, 'kind' | 'name' | 'dims' | 'mark' | 'size' | 'off' | 'turn'>): Item | null {
  const stuff = stuffOf(book, need);
  if (!stuff.name) return null;
  const l = book.items.filter((x) => !x.off === !need.off && sameStuff(x, stuff));
  return l.find((x) => fits(x, need.size)) ?? l.find((x) => fits(x, need.size, need.turn)) ?? null;
}
/** 고를 수 있는 재료들: 같은 갈래이고 두께(단면)가 1 mm 안에서 같은 것. 엣지와 철물은 모두 */
export function stuffsFor({ items }: Pick<Stock, 'items'>, { kind, dims }: Pick<Need, 'kind' | 'dims'>): Stuff[] {
  const out: Stuff[] = [];
  for (const x of items) if (x.kind === kind && (kind === 'edge' || kind === 'goods' || near(x.dims, dims, 1.0001)) && !out.some((y) => sameStuff(x, y))) out.push({ kind, name: x.name, dims: x.dims });
  return out;
}
export const freshItem = (o: Stuff & Pick<Item, 'size' | 'off'>): Omit<Item, 'id'> => ({ kind: o.kind, name: o.name, dims: [...o.dims], size: [...o.size], ...(o.off ? { off: true } : {}), shop: '', code: '', pack: o.kind === 'edge' ? 0 : 1, waste: 0, price: '' });
/** 같은 재료가 있으면 그것, 없으면 새로 둔다 */
export function ensure(book: Stock, o: Stuff & Pick<Item, 'size' | 'off'>): Item {
  let x = book.items.find((y) => !y.off === !o.off && sameStuff(y, o) && fits(y, o.size));
  if (!x) {
    book.items.push((x = { id: book.next++, ...freshItem(o) }));
    // 앞의 이름으로 새로 두었으면 그 이름은 다시 제 것이다
    book.olds = book.olds.filter((y) => !sameStuff(y.was, o));
  }
  return x;
}
/** 드는 것의 재료. 장부에 없으면 고른 이름으로 새로 둔다 */
export const itemFor = (book: Stock, need: Need): Item => findItem(book, need) ?? ensure(book, { ...stuffOf(book, need), size: need.size, ...(need.off ? { off: true } : {}) });

/** 줄을 적는다. 가진 것보다 많이 내는 줄은 적지 않고 null */
export function record(book: Stock, move: Omit<Move, 'id'>): Move | null {
  const now = amounts(book);
  const by = new Map<number, number>();
  for (const [id, n] of move.lines) by.set(id, (by.get(id) ?? 0) + n);
  if ([...by].some(([id, n]) => !Number.isInteger(n) || !now.has(id) || now.get(id)![move.wait ? 'wait' : 'have'] + n < 0)) return null;
  const m: Move = { id: book.next++, ...move, lines: [...by].filter(([, n]) => n) };
  book.moves.push(m);
  shift(book, m, 1);
  return m;
}
/** 쓴 만큼 잡아 둔 몫에서도 던다(되돌리면 도로) */
function shift({ holds }: Stock, { why, site, lines }: Move, by: 1 | -1): void {
  const mine = holds.get(site);
  if (mine && (why === 'cut' || why === 'use')) for (const [id, n] of lines) if (n < 0 && mine.has(id)) mine.set(id, Math.max(0, mine.get(id)! + n * by));
}
/** 되돌릴 수 있는가: 되돌려도 가진 수가 0보다 작아지지 않는다 */
export function canUndo(book: Stock, m: Move, now = amounts(book)): boolean {
  return !m.undone && m.lines.every(([id, n]) => (now.get(id)?.[m.wait ? 'wait' : 'have'] ?? 0) - n >= 0);
}
export function undo(book: Stock, id: number): boolean {
  const m = book.moves.find((x) => x.id === id);
  if (!m || !canUndo(book, m)) return false;
  m.undone = true;
  shift(book, m, -1);
  return true;
}
/** 주문한 것이 왔다 */
export function arrive(book: Stock, id: number): void {
  const m = book.moves.find((x) => x.id === id);
  if (m) delete m.wait;
}
/** 세어 본 수로 고친다. 오는 것은 세지 않는다 */
export const countTo = (book: Stock, item: number, n: number, day: string): Move | null => { const by = n - (amounts(book).get(item)?.have ?? 0); return by ? record(book, { day, why: 'count', site: '', lines: [[item, by]] }) : null; };

/** 장부에서 지운다. 남은 것이나 오는 것이 있으면 지우지 않는다. 자른 장에 답한 줄은 남긴다: 지우면 그 장을 또 묻는다 */
export function dropItem(book: Stock, id: number): boolean {
  const now = amounts(book).get(id);
  if (!now || now.have || now.wait) return false;
  book.items = book.items.filter((x) => x.id !== id);
  for (const m of book.moves) m.lines = m.lines.filter(([k]) => k !== id);
  book.moves = book.moves.filter((m) => m.lines.length || m.mark !== undefined);
  for (const l of book.holds.values()) l.delete(id);
  return true;
}
/** 재료를 하나로 합친다: 줄과 몫이 모두 to의 것이 된다 */
function merge(book: Stock, from: Item, to: Item): void {
  const move = (l: [number, number][]): [number, number][] => { const by = new Map<number, number>(); for (const [id, n] of l) { const k = id === from.id ? to.id : id; by.set(k, (by.get(k) ?? 0) + n); } return [...by]; };
  for (const m of book.moves) m.lines = move(m.lines);
  for (const [site, l] of book.holds) book.holds.set(site, new Map(move([...l])));
  book.items = book.items.filter((x) => x !== from);
}
/** 재료의 이름과 두께를 고친다. 크기가 다른 줄과 토막도 같은 재료이므로 함께 고친다. 그 이름의 재료가 이미 있으면 합친다 */
export function rename(book: Stock, was: Stuff, now: Pick<Item, 'name' | 'dims'>): void {
  const mine = book.items.filter((x) => sameStuff(x, was));
  const others = book.items.filter((x) => !mine.includes(x));
  for (const x of mine) {
    const to = others.find((y) => sameStuff(y, { ...now, kind: x.kind }) && !y.off === !x.off && near(y.size, x.size));
    if (to) merge(book, x, to);
    else [x.name, x.dims] = [now.name, [...now.dims]];
  }
  const to = { name: now.name, dims: [...now.dims] };
  for (const [mark, x] of book.links) if (sameStuff({ ...x, kind: was.kind }, was)) book.links.set(mark, to);
  for (const x of book.olds) if (sameStuff({ ...x.to, kind: was.kind }, was)) x.to = to;
  book.olds = book.olds.filter((x) => !sameStuff(x.was, { ...to, kind: was.kind }));
  if (mine.length && !sameStuff(was, { ...to, kind: was.kind })) book.olds.push({ was: { kind: was.kind, name: was.name, dims: [...was.dims] }, to });
}
/** 모형의 그 재질을 장부의 이 재료로 본다. 장부에 없는 이름이면 모형의 이름으로 적어 둔 재료의 이름을 고친 것이다 */
export function link(book: Stock, need: Pick<Need, 'kind' | 'name' | 'dims' | 'mark'>, to: Pick<Item, 'name' | 'dims'>): void {
  const was = stuffOf(book, need);
  if (!stuffsFor(book, need).some((x) => sameStuff(x, { ...to, kind: need.kind })) && was.name) rename(book, was, to);
  if (to.name === need.name && near(to.dims, need.dims, fine(need.kind)) && !book.olds.some((x) => sameStuff(x.was, need))) book.links.delete(need.mark);
  else book.links.set(need.mark, { name: to.name, dims: [...to.dims] });
}

/** 이 파일이 장부에서 쓰는 현장의 이름: 앞에 적은 것이 있으면 그것 */
export const siteFor = ({ sites }: Pick<Stock, 'sites'>, key: string, first: string): string => (key && [...sites].find(([, k]) => k === key)?.[0]) || first;
/** 현장의 이름을 고친다. 앞의 이름이 이 파일의 것이었으면 적은 줄과 잡아 둔 몫도 옮긴다 */
export function renameSite(book: Stock, was: string, now: string, key: string): void {
  if (was === now) return;
  if (book.sites.get(was) === key) {
    for (const m of book.moves) if (m.site === was) m.site = now;
    const mine = book.holds.get(was);
    if (mine) { const to = book.holds.get(now) ?? new Map<number, number>(); for (const [id, n] of mine) to.set(id, (to.get(id) ?? 0) + n); book.holds.set(now, to); }
    book.holds.delete(was);
    book.sites.delete(was);
  }
  book.sites.set(now, key);
}

// ───────────────────────── 살 것 ─────────────────────────

export interface Row {
  /** 다시 그려도 같은 줄을 알아보는 열쇠 */
  key: string;
  item: Item | null;
  needs: Need[];
  /** 드는 것 모두, 그 가운데 이 현장이 이미 쓴 것, 버리는 여유까지 더해 아직 드는 것 */
  total: number;
  used: number;
  want: number;
  have: number;
  wait: number;
  /** 다른 현장의 몫, 자르기 시작했지만 장부에서 빼지 않은 것 */
  held: number;
  pend: number;
  /** 모자라는 수, 살 단위의 수(롤의 길이를 모르면 null), 올려서 남는 수 */
  short: number;
  units: number | null;
  over: number;
}
const wasted = (n: number, waste: number): number => Math.ceil((n * (1000 + waste)) / 1000);
/** 드는 것들 → 재료마다 한 줄. mine: 이 현장의 이름들(모은 것이면 든 현장들까지), pend: 자르기 시작했지만 장부에서 빼지 않은 장들, some: 고른 부품만의 것이라 이미 쓴 것을 빼지 않는다 */
export function rowsOf(book: Stock, needs: readonly Need[], mine: ReadonlySet<string>, pend: readonly Need[] = [], some = false): Row[] {
  const now = amounts(book);
  const held = heldBy(book, mine);
  const taken = new Map<number, number>();
  for (const x of pend) { const item = findItem(book, x); if (item) taken.set(item.id, (taken.get(item.id) ?? 0) + x.n); }
  const used = new Map<number, number>();
  if (!some) for (const m of book.moves) if (m.why === 'use' && !m.undone && mine.has(m.site)) for (const [id, n] of m.lines) used.set(id, (used.get(id) ?? 0) - n);
  const by = new Map<string, Row>();
  for (const need of needs) {
    const item = findItem(book, need);
    const key = item ? `i${item.id}` : `n${need.mark}|${need.size.map((v) => v.toFixed(1)).join('x')}${need.off ? '|off' : ''}`;
    const had = by.get(key);
    if (had) had.needs.push(need);
    else by.set(key, { key, item, needs: [need], total: 0, used: 0, want: 0, have: 0, wait: 0, held: 0, pend: 0, short: 0, units: 0, over: 0 });
  }
  for (const x of by.values()) {
    const { item } = x;
    x.total = x.needs.reduce((s, y) => s + y.n, 0);
    if (item) {
      const { have, wait } = now.get(item.id)!;
      Object.assign(x, { have, wait, held: held.get(item.id) ?? 0, pend: Math.min(have, taken.get(item.id) ?? 0), used: Math.min(x.total, used.get(item.id) ?? 0) });
    }
    x.want = wasted(x.total - x.used, item?.waste ?? 0);
    x.short = Math.max(0, x.want - Math.max(0, x.have - x.pend + x.wait - x.held));
    const pack = item ? item.pack : x.needs[0]!.kind === 'edge' ? 0 : 1;
    x.units = !x.short || x.needs[0]!.off ? 0 : pack ? Math.ceil(x.short / pack) : null;
    x.over = x.units ? x.units * pack - x.short : 0;
  }
  return [...by.values()];
}
/** 이 현장의 몫을 지금 드는 만큼 잡는다. 장부에 있는 재료만 */
export function hold(book: Stock, site: string, rows: readonly Pick<Row, 'item' | 'want'>[]): void {
  const l = new Map(rows.flatMap(({ item, want }): [number, number][] => (item && want ? [[item.id, want]] : [])));
  if (l.size) book.holds.set(site, l);
  else book.holds.delete(site);
}
/** 샀다고 적는다: 단위의 수만큼 오는 것이 된다. 롤의 길이를 모르면 적지 못한다 */
export function buy(book: Stock, row: Pick<Row, 'needs'>, units: number, site: string, day: string): Move | null {
  if (!stuffOf(book, row.needs[0]!).name) return null;
  const item = itemFor(book, row.needs[0]!);
  return item.pack && units > 0 ? record(book, { day, why: 'buy', site, wait: true, lines: [[item.id, units * item.pack]] }) : null;
}
/** 자른 장을 장부에 적는다: 쓴 원판(토막)을 하나 빼고 남은 토막을 더한다. 장부에 없던 것이면 토막만 더한다. leave: 장부는 두고 답한 것만 적는다 */
export function cutOne(book: Stock, sheet: Need | null, stuff: Stuff, rest: readonly (readonly number[])[], o: { site: string; day: string; no: number; mark: string }, leave = false): Move | null {
  const item = sheet && findItem(book, sheet);
  const has = item && amounts(book).get(item.id)!.have > 0;
  const lines: [number, number][] = leave ? [] : [...(has ? [[item.id, -1] as [number, number]] : []), ...(stuff.name ? rest : []).map((size): [number, number] => [ensure(book, { ...stuff, size: [...size], off: true }).id, 1])];
  return record(book, { day: o.day, why: 'cut', site: o.site, lines, no: o.no, mark: o.mark });
}

// ───────────────────────── 적는 꼴 ─────────────────────────

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const word = (v: unknown, most = 500): string => (typeof v === 'string' ? v.slice(0, most) : '');
const sizes = (v: unknown, n: number): number[] | null => { const l = list(v); return l.length === n && l.every((x) => typeof x === 'number' && Number.isFinite(x) && x >= 0) ? (l as number[]) : null; };
const whole = (v: unknown, from = 0): v is number => Number.isSafeInteger(v) && (v as number) >= from;
const isPriceText = (v: unknown): v is string => typeof v === 'string' && /^\d{1,12}(\.\d{1,4})?$/.test(v);
const DAY = /^\d{4}-\d\d-\d\d$/;
/** 갈래마다 dims와 size의 칸 수 */
export const SHAPE: Record<Kind, readonly [dims: number, size: number]> = { board: [1, 2], bar: [2, 1], edge: [1, 0], goods: [0, 0] };

export const packStock = (x: Stock): Obj => ({
  i: x.items.map((y) => [y.id, y.kind, y.name, y.dims, y.size, y.off ? 1 : 0, y.shop, y.code, y.pack, y.waste, y.price]),
  m: x.moves.map((y) => [y.id, y.day, y.why, y.site, y.lines, (y.wait ? 1 : 0) + (y.undone ? 2 : 0), ...(y.mark === undefined ? [] : [y.no ?? 0, y.mark])]),
  n: x.next, l: [...x.links].map(([k, v]) => [k, v.name, v.dims]), o: x.olds.map(({ was, to }) => [was.kind, was.name, was.dims, to.name, to.dims]), h: [...x.holds].map(([k, v]) => [k, [...v]]), s: [...x.sites], f: x.me, t: [...x.shops],
});
/** 적은 것을 읽는다. 읽을 수 없는 재료나 줄이 있으면 null: 몇 줄만 빼고 읽으면 가진 수가 틀린다 */
export function readStock(v: unknown): Stock | null {
  const e = obj(v);
  if (!e || !Array.isArray(e.i) || !Array.isArray(e.m)) return null;
  const out = emptyStock();
  const ids = new Set<number>();
  for (const x of list(e.i)) {
    const [id, kind, name, dims, size, off, shop, code, pack, waste, price] = list(x);
    const k = KINDS.find((y) => y === kind);
    const [a, b] = k ? [sizes(dims, SHAPE[k][0]), sizes(size, SHAPE[k][1])] : [null, null];
    if (!k || !a || !b || !whole(id, 1) || ids.has(id) || !word(name) || !whole(pack) || !whole(waste)) return null;
    ids.add(id);
    out.items.push({ id, kind: k, name: word(name), dims: a, size: b, ...(off === 1 ? { off: true } : {}), shop: word(shop), code: word(code), pack: k === 'edge' ? pack : Math.max(1, pack), waste, price: isPriceText(price) ? price : '' });
  }
  const moves = new Set<number>();
  for (const x of list(e.m)) {
    const [id, day, why, site, lines, flags, no, mark] = list(x);
    const w = WHYS.find((y) => y === why);
    const l = list(lines).map((y) => list(y));
    if (!w || !whole(id, 1) || moves.has(id) || typeof day !== 'string' || !DAY.test(day) || !l.every(([k, n]) => ids.has(k as number) && Number.isSafeInteger(n)) || !whole(flags)) return null;
    moves.add(id);
    out.moves.push({ id, day, why: w, site: word(site), lines: l as [number, number][], ...(flags & 1 ? { wait: true } : {}), ...(flags & 2 ? { undone: true } : {}), ...(typeof mark === 'string' ? { no: whole(no) ? no : 0, mark: word(mark) } : {}) });
  }
  if ([...amounts(out).values()].some((y) => y.have < 0 || y.wait < 0)) return null;
  const most = [...ids, ...moves].reduce((m, y) => Math.max(m, y), 0);
  out.next = whole(e.n, most + 1) ? e.n : most + 1;
  for (const x of list(e.l)) { const [k, name, dims] = list(x); if (word(k) && word(name) && list(dims).every((y) => typeof y === 'number' && Number.isFinite(y))) out.links.set(word(k), { name: word(name), dims: list(dims) as number[] }); }
  for (const x of list(e.o)) { const [kind, name, dims, to, own] = list(x); const k = KINDS.find((y) => y === kind); const [a, b] = k ? [sizes(dims, SHAPE[k][0]), sizes(own, SHAPE[k][0])] : [null, null]; if (k && a && b && word(name) && word(to)) out.olds.push({ was: { kind: k, name: word(name), dims: a }, to: { name: word(to), dims: b } }); }
  for (const x of list(e.h)) { const [k, l] = list(x); const own = list(l).map((y) => list(y)).filter(([id, n]) => ids.has(id as number) && whole(n)) as [number, number][]; /* 614차: 다 써서 0이 된 몫도 읽는다. 버리면 쓴 것을 되돌려도 몫이 돌아오지 않는다 */ if (word(k) && own.length) out.holds.set(word(k), new Map(own)); }
  for (const [from, to] of [[e.s, out.sites], [e.t, out.shops]] as const) for (const x of list(from)) { const [k, y] = list(x); if (word(k)) to.set(word(k), word(y)); }
  out.me = word(e.f);
  return out;
}
const APP = 'opencad-skp';
export const stockFile = (x: Stock): string => `${JSON.stringify({ app: APP, type: 'stock', v: 1, ...packStock(x) })}\n`;
/** 가져온 파일의 글 → 장부. 이 앱의 장부가 아니면 null */
export function readStockFile(text: string): Stock | null {
  try {
    const e = obj(JSON.parse(text.replace(/^\ufeff/, '')));
    return e?.app === APP && e.type === 'stock' && e.v === 1 ? readStock(e) : null;
  } catch {
    return null;
  }
}

// ───────────────────────── 표로 넣기 ─────────────────────────

/** 장부 CSV의 칸(차례 그대로) */
export const HEADS = ['갈래', '이름', '두께', '폭', '길이', '단위', '남은 토막', '가진 것', '세는 단위', '사는 곳', '품번', '하나에 든 양', '버리는 여유(%)', '하나의 값'] as const;
export interface Entry {
  item: Omit<Item, 'id'>;
  /** 가진 것(비웠으면 null: 고치지 않는다) */
  have: number | null;
  /** 채운 칸만 고친다 */
  set: Partial<Pick<Item, 'shop' | 'code' | 'pack' | 'waste' | 'price'>>;
}
/** 표의 줄들을 장부에 넣는다. 같은 재료의 줄이 둘이면 가진 것을 더한다. 표에 없는 재료는 그대로다. 새로 둔 재료와 고친 재료의 수를 준다 */
export function enter(book: Stock, l: readonly Entry[], day: string): { fresh: number; changed: number } {
  const had = new Set(book.items.map((x) => x.id));
  const [counts, met] = [new Map<number, number>(), new Set<number>()];
  for (const { item, have, set } of l) {
    const x = ensure(book, item);
    met.add(x.id);
    Object.assign(x, set);
    if (have !== null) counts.set(x.id, (counts.get(x.id) ?? 0) + have);
  }
  const now = amounts(book);
  record(book, { day, why: 'count', site: '', lines: [...counts].map(([id, n]): [number, number] => [id, n - now.get(id)!.have]) });
  const fresh = [...met].filter((id) => !had.has(id)).length;
  return { fresh, changed: met.size - fresh };
}
