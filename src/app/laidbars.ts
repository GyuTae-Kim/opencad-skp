/**
 * 602차: 자르기 시작한 원재를 그대로 두고 나머지 각재만 새로 앉히는 셈(DOM 없음). 적어 두고 잇는 것은 원판과 같은 laid.ts이고, 여기는 한 줄로 놓인 자리를 다룬다. 화면은 barview.ts다.
 *
 * - 원재는 한 줄이라, 부품이 없어진 자리는 이웃한 빈 데와 이어 하나로 센다: 그 사이는 아직 자르지 않았다. 차지한 것과의 사이에는 톱날 폭을 남긴다
 * - 빈 자리에 새 각재를 앉히는 것은 사람이 골랐을 때만이다. 앉히면 그 원재의 것이 된다
 */
import type { BarGroup, BarLot, BarStock } from '../convert/lengths';
import { type BarCut, type Scrap, SLACK } from '../convert/sawing';
import type { LaidSheet, Seated } from './laid';
import type { PlateRow } from './protocol';

/** 묶음의 원재마다 번호들. 굳은 원재가 없으면 차례대로다 */
export interface Numbered {
  lot: BarLot;
  stock: BarStock;
  nos: number[];
}
export function numbered(lots: readonly BarLot[]): Numbered[] {
  let at = 0;
  const all = lots.flatMap((lot) => lot.stocks.map((stock): Numbered => ({ lot, stock, nos: stock.nos ?? Array.from({ length: stock.times }, () => ++at) })));
  return all.some((x) => x.stock.nos) ? all.sort((a, b) => a.nos[0]! - b.nos[0]!) : all;
}
/** 이어진 번호끼리: 「1~3, 5」 */
export function rangeOf(nos: readonly number[], n: (v: number) => string): string {
  const runs: [number, number][] = [];
  for (const v of nos) {
    const last = runs.at(-1);
    if (last && v === last[1] + 1) last[1] = v;
    else runs.push([v, v]);
  }
  return runs.map(([a, b]) => (a === b ? n(a) : `${n(a)}~${n(b)}`)).join(', ');
}

/** 원재 하나에 놓인 것들: 왼쪽 끝에서 잰 자리로 왼쪽부터 */
export function placesOf(x: BarStock, rows: readonly Pick<PlateRow, 'size'>[], kerf: number): BarCut[] {
  if (x.laid) return x.laid.spots;
  const by = x.at?.[0] ?? 0;
  if (x.order) return x.order.map((c) => ({ ...c, from: by + c.from, to: by + c.to }));
  let at = by;
  return x.cuts.flatMap(({ row, n }) => Array.from({ length: n }, (): BarCut => {
    const from = at;
    const to = from + rows[row]!.size[0];
    at = to + kerf;
    return { row, from, to, ends: [[], []] };
  }));
}

/** 놓인 것이 바뀐 다음 나머지를 다시: 빈 데와 남는 길이, 줄마다의 개수, 놓은 차례 */
function settle(x: BarStock): BarStock {
  const { laid } = x;
  const [start, room] = x.at ? [x.at[0], x.scrap!] : [0, laid!.long];
  const { spots, used, kerf, gone } = laid!;
  spots.sort((a, b) => a.from - b.from);
  const busy = [...spots.map((s) => [s.from, s.to] as const), ...used.map((p) => [p.x, p.x + p.dx] as const)].sort((a, b) => a[0] - b[0]);
  const gaps: [number, number][] = [];
  let at = start;
  for (const [from, to] of [...busy, [start + room + kerf, 0] as const]) {
    if (from - kerf - at > SLACK) gaps.push([at, from - kerf]);
    at = Math.max(at, to + kerf);
  }
  laid!.free = gaps.flatMap(([a, b]) => {
    const was = gone.find((p) => Math.min(b, p.x + p.dx) - Math.max(a, p.x) > SLACK);
    return was ? [{ no: was.no, x: a, y: 0, dx: b - a, dy: 0, gone: 'free' as const }] : [];
  });
  const kept = new Set(laid!.free.map((p) => p.x));
  const cuts = new Map<number, number>();
  for (const { row } of spots) cuts.set(row, (cuts.get(row) ?? 0) + 1);
  const { order: _, ...rest } = x;
  void _;
  return {
    ...rest,
    cuts: [...cuts].map(([row, n]) => ({ row, n })),
    left: gaps.reduce((m, [a, b]) => (kept.has(a) ? m : Math.max(m, b - a)), 0),
    ...(used.length || laid!.free.length || spots.some((s) => s.ends.some((e) => e.length)) ? { order: spots.map((s) => ({ ...s, from: s.from - start, to: s.to - start })) } : {}),
  };
}
/** 되살린 장 → 원재. nth: 놓인 각재마다 그 줄의 몇째인지를 적는다. long: 원재의 길이를 따로 적는다 */
export function barOf({ of, pieces, used, free }: Seated, nth: Map<BarCut, number>, long: boolean): BarStock {
  const { no, board, scrap, from, hand } = of;
  const spots = pieces.map(({ row, nth: k, x, dx, ends }): BarCut => {
    const c: BarCut = { row, from: x, to: x + dx, ends: ends ?? [[], []] };
    nth.set(c, k);
    return c;
  });
  const { room } = scrap ?? {};
  return settle({
    cuts: [], times: 1, left: 0, nos: [no],
    ...(hand ? { hand } : {}),
    ...(scrap ? { scrap: room ? room[2] : scrap.length } : long ? { long: board.length } : {}),
    ...(room ? { at: [room[0], board.length] as [number, number] } : {}),
    ...(from ? { part: String(from.no) } : {}),
    laid: { long: board.length, kerf: board.kerf, spots, used, free: [], gone: free, ...(from ? { from } : {}) },
  });
}
/** 622차: 적은 원재에 남은 데들(왼쪽 끝에서 잰 자리와 길이). 차지한 것과의 사이에는 톱날 폭을 뗀다. 설계가 바뀌어 빈 자리는 남은 데가 아니다: 어느 부품의 것이었는지 배치에 적혀 있다 */
export function barRests({ spots, board, scrap }: Pick<LaidSheet, 'spots' | 'board' | 'scrap'>): [at: number, long: number][] {
  const [start, end] = scrap?.room ? [scrap.room[0], scrap.room[0] + scrap.room[2]] : [0, scrap?.length ?? board.length];
  const out: [number, number][] = [];
  let at = start;
  for (const s of [...spots].sort((a, b) => a.x - b.x)) {
    if (s.x - board.kerf - at > SLACK) out.push([at, s.x - board.kerf - at]);
    at = Math.max(at, s.x + s.dx + board.kerf);
  }
  if (end - at > SLACK) out.push([at, end - at]);
  return out;
}
/** 굳은 원재의 빈 자리들을 새 각재를 앉힐 토막으로 */
export const barHoles = (held: readonly BarStock[], of: (k: number) => boolean): Scrap[] =>
  held.flatMap(({ laid }, k) => (of(k) ? laid!.free.map((p, i): Scrap => ({ long: p.dx, n: 1, part: `@${k} ${i}`, at: [p.x, laid!.long] })) : []));

/** 새로 셈한 묶음들에 굳은 원재를 합친다. held: 원재와 그 묶음(지금 묶음에 없으면 단면만 안다), 새 원재에는 굳은 것이 쓰지 않는 번호를 작은 것부터 준다 */
export function joinBars(lots: readonly BarLot[], held: readonly { stock: BarStock; group: Pick<BarGroup, 'size' | 'mats' | 'rows'> }[], rows: readonly Pick<PlateRow, 'size'>[], kerf: number): BarLot[] {
  if (!held.length) return [...lots];
  const own = held.map(({ stock }) => ({ ...stock, laid: { ...stock.laid!, spots: [...stock.laid!.spots], gone: [...stock.laid!.gone] } }));
  const out = lots.map((lot): BarLot => {
    let [parts, long, used] = [lot.parts, lot.long, lot.scraps?.used ?? 0];
    const stocks = lot.stocks.flatMap((x): BarStock[] => {
      if (!x.part?.startsWith('@')) return [{ ...x }];
      const [k, i] = x.part.slice(1).split(' ').map(Number) as [number, number];
      const { laid } = own[k]!;
      const hole = held[k]!.stock.laid!.free[i]!;
      const list = placesOf(x, rows, kerf);
      for (const c of list) laid.spots.push(c);
      laid.gone = laid.gone.filter((p) => Math.min(hole.x + hole.dx, p.x + p.dx) - Math.max(hole.x, p.x) <= SLACK);
      // 이 각재들은 굳은 원재의 것으로 센다
      [parts, long, used] = [parts - list.length, long - list.reduce((s, c) => s + c.to - c.from, 0), used - 1];
      return [];
    });
    const { scraps, ...rest } = lot;
    const left = scraps?.rest.filter((s) => !s.part?.startsWith('@')) ?? [];
    return { ...rest, stocks, parts, long, ...(scraps && (used || left.length) ? { scraps: { ...scraps, used, rest: left } } : {}) };
  });
  own.forEach((x, k) => {
    const { group } = held[k]!;
    const rowsOf = new Set(group.rows);
    let lot = out.find((l) => (rowsOf.size ? l.stocks.some((s) => s.cuts.some((c) => rowsOf.has(c.row))) || l.over.some((c) => rowsOf.has(c.row)) : false) || (l.size.join() === group.size.join() && l.mats.join() === group.mats.join()));
    if (!lot) out.push((lot = { size: [...group.size], mats: [...group.mats], stocks: [], count: 0, parts: 0, long: 0, sure: false, over: [] }));
    const stock = settle(x);
    lot.stocks.push(stock);
    lot.parts += stock.laid!.spots.length;
    lot.long += stock.laid!.spots.reduce((s, c) => s + c.to - c.from, 0);
    if (stock.scrap === undefined) lot.count++;
    else lot.scraps = { used: (lot.scraps?.used ?? 0) + 1, rest: lot.scraps?.rest ?? [], all: lot.scraps?.all ?? true };
    if (lot.buy && stock.scrap === undefined) lot.buy = { ...lot.buy, long: lot.buy.long + stock.laid!.long };
    lot.sure = false;
  });
  const all = out.filter((l) => l.stocks.length || l.over.length);
  const nos = new Set(own.flatMap((x) => x.nos!));
  let next = 0;
  for (const x of all.flatMap((l) => l.stocks)) {
    if (x.laid) continue;
    x.nos = Array.from({ length: x.times }, () => {
      while (nos.has(++next));
      return next;
    });
  }
  return all;
}
