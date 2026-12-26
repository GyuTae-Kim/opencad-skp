/**
 * 579차: 각재를 원재에서 자르는 셈 — 단면(두 변이 0.1 mm 안에서 같은 것)과 재질이 같은 부재끼리, 같은 길이의 원재 몇 개에서 어떻게 자르는지. 순수
 *
 * - 원재 하나에서 자른 부재들의 길이와 톱날 폭의 합이 원재 길이를 넘지 않는다: 부재마다 톱날이 한 번 지나가고, 마지막 부재 뒤는 남는 것이 톱날 폭보다 짧으면 그만큼만 지나간다
 * - 581차: 비스듬히 자른 끝이 있거나 가진 토막을 적은 묶음은 sawing.ts가 놓는다: 나란한 두 끝은 맞대어 톱질 한 번으로, 토막은 먼저 쓴다. 그 밖의 묶음은 아래의 셈 그대로다
 * - 앞선 배치: 가장 긴 것을 넣은 다음 남은 길이를 가장 많이 채우는 짝을 찾는다(많이 찾아보고 못 찾으면 그때까지 나은 것). 긴 것부터 차례로 넣는 배치와 견줘 적게 드는 쪽을 쓴다
 * - 598차: 남은 부품도 토막이다(sawing.ts Scrap.part). 저마다 이름표가 다르므로 같은 배치라도 하나씩 따로 낸다
 * - 602차: 자르기 시작한 원재(app/laid.ts)는 셈하지 않고 적어 둔 자리 그대로 저마다 하나씩 묶음에 넣는다(BarStock.laid)
 * - 길이의 합으로 낸 하한과 같으면 더 줄일 수 없는 것이고, 아니면 어림이다(sure)
 * - 원재보다 긴 부재는 따로 돌려준다. 부재나 원재가 많아도 자르지 않는다: 같은 배치는 한 번에 여러 개로 묶는다
 */
import type { PlateRow } from '../app/protocol';
import type { NestPlace } from './nest';
import { type BarCut, kindsOf, laid, plansOf, type Scrap, SLACK, STEPS } from './sawing';

/** 같은 단면으로 볼 차이(mm) */
const SAME = 0.1;

/** 602차: 적어 둔 배치에서 온 원재. 자리는 모두 원재의 왼쪽 끝에서 잰다 */
export interface BarLaid {
  /** 원재(남은 부품이면 그 부품)의 길이와 톱날 폭 */
  long: number;
  kerf: number;
  spots: BarCut[];
  /** 지금 부품이 없는 자리: 이미 잘라 냈거나 못 쓰거나 숨긴 것과, 빈 데(이어진 것은 하나로) */
  used: NestPlace[];
  free: NestPlace[];
  /** 적어 둔 그대로의 빈 자리들: 그 부품이 돌아오면 다시 쓴다 */
  gone: NestPlace[];
  from?: { no: number; unit?: number; burnt?: true };
}
/** 같은 배치의 원재들: cuts는 줄마다의 개수(긴 것부터), left는 원재 하나에 남는 길이(끝이 비스듬하면 짧은 쪽) */
export interface BarStock {
  cuts: { row: number; n: number }[];
  times: number;
  left: number;
  /** 581차: 가진 토막이면 그 길이 */
  scrap?: number;
  /** 598차: 그 토막이 남은 부품이면 어느 것인지와, 쓸 수 있는 데의 자리와 부품의 길이. 이때 scrap은 쓸 수 있는 데의 길이이고 order의 자리는 그 왼쪽 끝부터다 */
  part?: string;
  at?: Scrap['at'];
  /** 582차: 길이를 여럿 적었거나 단면마다 다르면, 새로 살 원재의 길이 */
  long?: number;
  /** 581차: 비스듬한 끝이 든 원재에서 왼쪽부터 놓는 차례 */
  order?: BarCut[];
  /** 602차: 원재의 번호(굳은 원재가 있을 때만. 없으면 차례대로다)와, 사람이 굳히거나 푼 것 */
  nos?: number[];
  hand?: 'on' | 'off';
  laid?: BarLaid;
}
export interface BarLot {
  /** 단면(큰 변 × 작은 변)과 재질 */
  size: [number, number];
  mats: string[];
  stocks: BarStock[];
  /** 원재의 수(581차: 가진 토막은 빼고), 부재의 수, 부재 길이의 합 */
  count: number;
  /** 581차: 쓴 토막의 수, 적었지만 쓰지 않은 것, 모든 배치를 보고 골랐나 */
  scraps?: { used: number; rest: Scrap[]; all: boolean };
  parts: number;
  long: number;
  /** 이보다 적은 원재로는 자를 수 없다. 582차: 살 수 있는 길이가 여럿이면 사는 길이의 합을 더 줄일 수 없다 */
  sure: boolean;
  /** 582차: 살 수 있는 길이(짧은 것부터), 사는 길이의 합, 모든 배치를 보고 골랐나. 모두 같은 길이 하나로 자르면 없다 */
  buy?: { from: number[]; long: number; all: boolean };
  /** 원재보다 긴 줄 */
  over: { row: number; n: number }[];
}

interface Item {
  row: number;
  len: number;
  n: number;
}
/** 긴 것부터 넣을 수 있는 만큼 넣는다 */
function greedy(items: readonly Item[], left: readonly number[], room: number): number[] {
  const take = items.map(() => 0);
  items.forEach(({ len }, i) => {
    take[i] = Math.min(left[i]!, Math.floor(room / len));
    room -= take[i]! * len;
  });
  return take;
}
/** 남은 것 가운데 가장 긴 것을 넣고, 나머지를 가장 많이 채우는 짝 */
function fullest(items: readonly Item[], left: readonly number[], room: number): number[] {
  const live = items.flatMap((_, i) => (left[i] ? [i] : []));
  /** 그 차례부터 뒤에 남은 길이의 합(더 볼 것이 있는지) */
  const rest = new Array<number>(live.length + 1).fill(0);
  for (let k = live.length - 1; k >= 0; k--) rest[k] = rest[k + 1]! + left[live[k]!]! * items[live[k]!]!.len;
  let [best, bestTake, steps] = [Infinity, greedy(items, left, room), STEPS];
  const waste = room - bestTake.reduce((s, n, i) => s + n * items[i]!.len, 0);
  best = waste;
  const take = items.map(() => 0);
  const go = (k: number, spare: number): void => {
    if (spare < best - 1e-9) {
      best = spare;
      bestTake = [...take];
    }
    while (k < live.length && items[live[k]!]!.len > spare) k++;
    if (k >= live.length || best <= SLACK || steps-- <= 0 || spare - rest[k]! >= best) return;
    const i = live[k]!;
    const most = Math.min(left[i]!, Math.floor(spare / items[i]!.len));
    for (let n = most; n >= (k ? 0 : 1) && steps > 0; n--) {
      take[i] = n;
      go(k + 1, spare - n * items[i]!.len);
    }
    take[i] = 0;
  };
  go(0, room);
  return bestTake;
}
function fill(items: readonly Item[], room: number, pick: typeof greedy): { take: number[]; times: number }[] {
  const left = items.map((x) => x.n);
  const out: { take: number[]; times: number }[] = [];
  while (left.some((n) => n > 0)) {
    const take = pick(items, left, room);
    const times = take.reduce((m, n, i) => (n ? Math.min(m, Math.floor(left[i]! / n)) : m), Infinity);
    take.forEach((n, i) => (left[i]! -= n * times));
    out.push({ take, times });
  }
  return out;
}

type Rows = readonly Pick<PlateRow, 'bar' | 'size' | 'mats' | 'count' | 'miters' | 'lot'>[];
export interface BarGroup {
  size: [number, number];
  mats: string[];
  rows: number[];
}
/** 단면(두 변이 0.1 mm 안에서 같은 것)과 재질이 같은 줄끼리, 큰 단면부터 */
export function barGroups(rows: Rows, count: (row: number) => number = (i) => rows[i]!.count): BarGroup[] {
  const by = new Map<string, number[]>();
  rows.forEach((r, i) => {
    if (!r.bar || !count(i)) return;
    // 611차: 모은 현장에서 재질을 칠하지 않은 각재는 다른 현장의 것과 섞지 않는다
    const key = JSON.stringify([...r.mats].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))) + (r.lot ?? '');
    const l = by.get(key);
    if (l) l.push(i);
    else by.set(key, [i]);
  });
  const side = (i: number): [number, number] => { const [, w, t] = rows[i]!.size; return w >= t ? [w, t] : [t, w]; };
  const lots: Omit<BarGroup, 'mats'>[] = [];
  for (const list of by.values()) {
    const own: typeof lots = [];
    for (const i of [...list].sort((a, b) => side(b)[0] - side(a)[0] || side(b)[1] - side(a)[1] || a - b)) {
      const s = side(i);
      // 큰 변이 가까운 것은 뒤쪽에 모여 있다
      let hit: (typeof lots)[number] | undefined;
      for (let k = own.length - 1; k >= 0 && own[k]!.size[0] - s[0] <= SAME && !hit; k--) if (Math.abs(own[k]!.size[1] - s[1]) <= SAME) hit = own[k];
      if (hit) hit.rows.push(i);
      else own.push({ size: s, rows: [i] });
    }
    for (const x of own) lots.push(x);
  }
  return lots
    .map((x): BarGroup => ({ ...x, mats: [...rows[x.rows[0]!]!.mats] }))
    .sort((a, b) => b.size[0] - a.size[0] || b.size[1] - a.size[1] || (a.mats.join() < b.mats.join() ? -1 : 1));
}

/** 582차: 살 수 있는 길이를 짧은 것부터 한 번씩(0.01 mm 안에서 같은 것은 하나) */
export const lengthsOf = (list: readonly number[]): number[] => [...list].sort((a, b) => a - b).filter((v, i, l) => !i || v - l[i - 1]! > 0.01);

/** 각재의 줄들 → 단면과 재질마다의 배치. stock: 원재의 길이, 582차부터 그 줄들의 묶음에 살 수 있는 길이들도. count: 자를 개수(없으면 줄의 개수). scraps: 그 줄들의 묶음에 가진 토막 */
export function barLots(rows: Rows, stock: number | ((list: readonly number[]) => readonly number[]), kerf: number, count: (row: number) => number = (i) => rows[i]!.count, scraps: (list: readonly number[]) => readonly Scrap[] = () => []): BarLot[] {
  return barGroups(rows, count).map((g): BarLot => {
    const own = scraps(g.rows).filter((s) => s.n > 0);
    if (typeof stock === 'number') return oneLot(rows, g, stock, kerf, count, own);
    const from = lengthsOf(stock(g.rows));
    const lot = from.length > 1 ? sawn(rows, g, from, kerf, count, own) : oneLot(rows, g, from[0]!, kerf, count, own);
    const stocks = lot.stocks.map((x) => (x.scrap === undefined ? { ...x, long: x.long ?? from[0]! } : x));
    return { ...lot, stocks, buy: { from, long: stocks.reduce((s, x) => s + x.times * (x.long ?? 0), 0), all: lot.buy?.all ?? true } };
  });
}
/** 길이가 하나인 원재에서 자르는 묶음 */
function oneLot(rows: Rows, g: BarGroup, stock: number, kerf: number, count: (row: number) => number, own: readonly Scrap[]): BarLot {
  const { size, mats, rows: list } = g;
  if (own.length || list.some((i) => rows[i]!.miters)) return sawn(rows, g, [stock], kerf, count, own);
  const all = list.map((row): Item => ({ row, len: rows[row]!.size[0], n: count(row) })).sort((a, b) => b.len - a.len || a.row - b.row);
  const over = all.filter((x) => x.len > stock + SLACK);
  const items = all.filter((x) => x.len <= stock + SLACK).map((x) => ({ ...x, len: x.len + kerf }));
  const room = stock + kerf + SLACK;
  const total = (l: ReturnType<typeof fill>): number => l.reduce((s, x) => s + x.times, 0);
  const [a, b] = [fill(items, room, fullest), fill(items, room, greedy)];
  const plan = total(b) < total(a) ? b : a;
  const least = Math.max(Math.ceil(items.reduce((s, x) => s + x.n * x.len, 0) / room - 1e-9), items.reduce((s, x) => s + (2 * x.len > room ? x.n : 0), 0));
  const [parts, n] = [items.reduce((s, x) => s + x.n, 0), total(plan)];
  return {
    size,
    mats,
    stocks: plan.map(({ take, times }): BarStock => ({ cuts: take.flatMap((k, i) => (k ? [{ row: items[i]!.row, n: k }] : [])), times, left: Math.max(0, stock - take.reduce((s, k, i) => s + k * items[i]!.len, 0)) })),
    count: n,
    parts,
    long: items.reduce((s, x) => s + x.n * (x.len - kerf), 0),
    sure: n <= least,
    over: over.map(({ row, n: k }) => ({ row, n: k })),
  };
}
/** 581차: 비스듬히 자른 끝이나 가진 토막이 있는 묶음. 582차: 살 수 있는 길이가 여럿인 묶음도 */
function sawn(rows: Rows, { size, mats, rows: list }: BarGroup, from: readonly number[], kerf: number, count: (row: number) => number, scraps: readonly Scrap[]): BarLot {
  const square = size[0] - size[1] <= SAME;
  const kinds = kindsOf(rows, list, count, kerf, square);
  const { fills, over, sure, all, order } = plansOf(kinds, from, scraps, () => kindsOf(rows, list, count, kerf, square, true));
  const rest = scraps.map((s) => ({ ...s }));
  const stocks = fills.flatMap(({ stock: long, scrap, take, times }): BarStock[] => {
    const list = take.flatMap((n, i) => Array.from({ length: n }, () => kinds[i]!));
    const { cuts, need, tail } = laid(list, square, order(list));
    const own: Omit<BarStock, 'times'> = {
      cuts: take.flatMap((n, i) => (n ? [{ row: kinds[i]!.row, n }] : [])),
      left: Math.max(0, long - need - tail),
      ...(scrap ? { scrap: long } : from.length > 1 ? { long } : {}),
      ...(cuts.some((c) => c.ends.some((e) => e.length)) ? { order: cuts } : {}),
    };
    if (!scrap) return [{ ...own, times }];
    // 같은 길이를 두 줄에 적었을 수도 있다
    let n = times;
    const parts: BarStock[] = [];
    for (const s of rest) if (s.long === long) {
      const k = Math.min(n, s.n);
      [s.n, n] = [s.n - k, n - k];
      if (s.part !== undefined) for (let i = 0; i < k; i++) parts.push({ ...own, times: 1, part: s.part, at: s.at });
    }
    return [...parts, ...(times > parts.length ? [{ ...own, times: times - parts.length }] : [])];
  });
  // 토막부터, 새 원재는 긴 것부터
  stocks.sort((a, b) => Number(b.scrap !== undefined) - Number(a.scrap !== undefined) || (b.long ?? 0) - (a.long ?? 0));
  const sum = (of: (i: number) => number): number => kinds.reduce((s, k, i) => s + (k.n - over[i]!) * of(i), 0);
  return {
    size,
    mats,
    stocks,
    count: stocks.reduce((s, x) => s + (x.scrap === undefined ? x.times : 0), 0),
    ...(scraps.length ? { scraps: { used: stocks.reduce((s, x) => s + (x.scrap === undefined ? 0 : x.times), 0), rest: rest.filter((s) => s.n), all } } : {}),
    parts: sum(() => 1),
    long: sum((i) => kinds[i]!.long),
    sure,
    ...(from.length > 1 ? { buy: { from: [...from], long: 0, all } } : {}),
    over: over.flatMap((n, i) => (n ? [{ row: kinds[i]!.row, n }] : [])),
  };
}
