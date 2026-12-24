/**
 * 581차: 비스듬히 자른 각재를 원재 안에서 맞대어 놓는 차례와, 가진 토막부터 쓰는 배치. 순수. 곧은 각재만 있고 토막도 없는 묶음은 lengths.ts의 셈 그대로다
 *
 * 맞대기: 톱질 한 번이 왼쪽 부재의 오른쪽 끝과 오른쪽 부재의 왼쪽 끝이 되려면 두 면이 나란해야 한다. 곧 같은 축으로, 짧은 쪽이 서로 반대인 두 끝이다
 * - 부재는 거울에 비출 수 없고 돌릴 수만 있다. 네모 단면은 180°씩 넷, 정사각 단면은 90°씩 여덟 자세다. 어느 쪽이든 같은 축으로 기운 두 끝은 돌려서 늘 나란하게 놓을 수 있다
 * - 원재를 돌려 놓는 것이므로 어느 면이 앞에 와도 되는 부재만 돌린다(bars.ts의 fixed가 아닌 것). 나머지는 맞대지 않고 가장 긴 데의 길이로 센다
 * - 길이로 재면 톱날은 기운 만큼 두껍다: 폭 k, 긴 쪽과 짧은 쪽의 차 by, 단면의 변 s이면 k·√(1 + (by/s)²)이다(45°에서 1.41배)
 * - 이웃한 두 부재의 가장 긴 데 사이의 거리 = 두 톱날 가운데 두꺼운 것 − 겹쳐 들어간 길이. 나란하면 by만큼, 각이 다르면 작은 쪽의 by만큼 겹치고(두 번 자르고 쐐기가 떨어진다), 그 밖은 0이다
 *
 * 차례: 많이 기운 끝부터 다른 부재의 끝과 짝짓는다(고리가 되지 않게). 부재마다 두 끝뿐이라 한 원재에 든 것이 한 줄이 된다. 첫 부재의 왼쪽과 마지막 부재의 오른쪽에는 가장 덜 기운 끝이 남는다
 *
 * 배치: 원재에 들지 않는 것이 적은 것 → 새 원재가 적은 것 → 새 원재에서 쓰는 길이가 짧은 것 → 쓰는 토막이 적은 것 → 쓰는 토막이 짧은 것을 고른다. 재료의 합은 어떻게 잘라도 거의 같으므로, 새 원재에 길게 남기는 쪽이 다음에 쓰기 좋다
 * - 토막을 짧은 것부터 · 긴 것부터 채운 것과 거기서 하나씩 뺀 것, 토막을 쓰지 않은 것을 견준다. 토막을 쓰느라 새 원재가 늘지는 않는다
 * - 부재가 적으면(FEW) 모든 배치를 차례로 본다. 다 보았거나 길이의 합으로 낸 하한과 같으면 새 원재를 더 줄일 수 없는 것이다
 * - 일의 양: 원재 하나를 채우는 데 STEPS와 WORK까지, 묶음 하나에서 모두 TOTAL까지(그 뒤는 긴 것부터 넣은 짝만). 한 줄로 잇는 셈은 한 원재에 든 부재 수의 제곱이고, 기운 갈래마다의 수가 같으면 다시 셈하지 않는다
 */
import type { PlateRow } from '../app/protocol';

/** 원재에 들어간다고 볼 차이(mm) */
export const SLACK = 0.02;
/** 한 원재를 채우는 짝을 찾을 때 볼 걸음의 수 */
export const STEPS = 4000;
/** 그때 한 줄로 이어 볼 부재의 수 */
const WORK = 6000;
/** 묶음 하나에서 볼 걸음과 이어 볼 부재의 수. 다 쓰면 긴 것부터 넣은 짝만 본다 */
const TOTAL = 60_000;
/** 모든 배치를 볼 부재의 수와 걸음의 수 */
const FEW = 12;
const TRIES = 40_000;
/** 놓는 차례를 다듬어 볼 부재의 수 */
const SHORT = 12;

/** 원재의 앞에서 본 짧은 쪽: 0 위 · 1 앞 · 2 아래 · 3 뒤(길이를 축으로 90°씩). by: 긴 쪽보다 얼마나 짧은가(mm) */
export interface Lean {
  to: 0 | 1 | 2 | 3;
  by: number;
}
/** 놓은 부재 하나: 가장 긴 데의 두 끝이 원재의 왼쪽 끝에서 얼마인가, 두 끝이 기운 쪽(곧으면 빈 목록) */
export interface BarCut {
  row: number;
  from: number;
  to: number;
  ends: [Lean[], Lean[]];
}
interface End {
  lean: Lean[];
  /** 길이로 잰 톱날 */
  kerf: number;
  /** 맞댈 수 있는 축과 겹칠 길이. 곧거나 돌리지 못하면 축이 없다 */
  axis: number;
  by: number;
}
export interface Kind {
  row: number;
  long: number;
  n: number;
  ends: [End, End];
  /** 두 끝이 같은 부재의 갈래 */
  cls: number;
  /** 놓인 그대로만 쓴다(왼쪽 끝이 왼쪽에) */
  stiff: boolean;
}
/** 채운 원재나 토막: take는 갈래마다의 개수 */
export interface Fill {
  stock: number;
  scrap: boolean;
  take: number[];
  times: number;
}
export interface Scrap {
  long: number;
  n: number;
}

const quarter = (to: number, by: number): Lean['to'] => ((((to + by) % 4) + 4) % 4) as Lean['to'];
/** 줄마다의 갈래. square: 정사각 단면(90°로도 돌릴 수 있다) */
export function kindsOf(rows: readonly Pick<PlateRow, 'size' | 'miters'>[], list: readonly number[], count: (row: number) => number, kerf: number, square: boolean): Kind[] {
  const names = new Map<string, number>();
  return list
    .map((row): Kind => {
      const { size: [long, W, T], miters } = rows[row]!;
      // 단면의 큰 변을 세워 본다: 폭이 작은 각재는 길이를 축으로 90° 돌린 것
      const turn = W >= T ? 0 : 3;
      const ends = [0, 1].map((k): End => {
        const cuts = miters?.ends[k] ?? [];
        const lean = cuts.map(({ short, by }): Lean => ({ to: quarter([0, 2, 1, 3][short - 2]!, turn), by }));
        const rise = cuts.reduce((s, { short, by }) => s + (by / (short < 4 ? W : T)) ** 2, 0);
        const free = lean.length === 1 && !miters!.fixed;
        return { lean, kerf: kerf * Math.sqrt(1 + rise), axis: free ? (square ? 0 : lean[0]!.to % 2) : -1, by: free ? lean[0]!.by : 0 };
      }) as Kind['ends'];
      const stiff = !!miters?.fixed && miters.fixed !== 'both';
      const [a, b] = ends;
      const turned = !stiff && (a.axis - b.axis || a.by - b.by || a.kerf - b.kerf) > 0;
      const key = [stiff, ...(turned ? [b, a] : ends).map((e) => `${e.axis} ${e.by.toFixed(2)} ${e.kerf.toFixed(3)}`)].join('|');
      const cls = names.get(key) ?? names.size;
      names.set(key, cls);
      return { row, long, n: count(row), ends, cls, stiff };
    })
    .sort((a, b) => b.long - a.long || a.row - b.row);
}
/** 두 끝 사이의 거리(가장 긴 데끼리) */
const gapOf = (a: End, b: End): number => Math.max(a.kerf, b.kerf) - (a.axis >= 0 && a.axis === b.axis ? Math.min(a.by, b.by) : 0);

/** 부재들을 한 줄로: 놓는 차례와 두 끝을 바꿔 놓나, 사이의 거리의 합 */
export function chain(list: readonly Kind[]): { order: { at: number; swap: boolean }[]; gaps: number } {
  const n = list.length;
  const mate = new Int32Array(2 * n).fill(-1);
  /** 이어 온 줄의 맞은편 끝 */
  const far = Array.from({ length: 2 * n }, (_, id) => id ^ 1);
  /** 줄에서 왼쪽(1) · 오른쪽(2)이어야 하는 끝, 어느 쪽이든 되면 0 */
  const side = far.map((_, id) => (list[id >> 1]!.stiff ? 1 + (id & 1) : 0));
  const end = (id: number): End => list[id >> 1]!.ends[id & 1]!;
  let gaps = 0;
  /** 차례대로 하나씩, 그다음 것 가운데 이을 수 있는 다른 줄의 끝과 */
  const join = (ids: number[]): void => {
    while (ids.length > 1) {
      const p = ids.shift()!;
      const k = ids.findIndex((q) => far[p] !== q && !(side[p] && side[p] === side[q]));
      if (k < 0) continue;
      const q = ids.splice(k, 1)[0]!;
      [mate[p], mate[q]] = [q, p];
      const [a, b] = [far[p]!, far[q]!];
      [far[a], far[b]] = [b, a];
      if (side[p] || side[q]) [side[a], side[b]] = side[p] === 2 || side[q] === 1 ? [1, 2] : [2, 1];
      gaps += gapOf(end(p), end(q));
    }
  };
  const all = Array.from({ length: 2 * n }, (_, id) => id);
  /** 두 끝이 모두 그 축으로 기운 부재를 먼저 이어야 한쪽만 기운 것이 줄의 두 끝에 온다 */
  const both = (id: number): number => (end(id).axis === end(id ^ 1).axis ? end(id ^ 1).by : 0);
  for (const axis of [0, 1]) join(all.filter((id) => end(id).axis === axis).sort((p, q) => end(q).by - end(p).by || both(q) - both(p) || p - q));
  join(all.filter((id) => mate[id]! < 0).sort((p, q) => end(q).kerf - end(p).kerf || p - q));
  const order: { at: number; swap: boolean }[] = [];
  // 남는 것이 곧은 토막이 되게 덜 기운 끝을 오른쪽에
  const free = all.filter((id) => mate[id]! < 0 && side[id] !== 2).sort((p, q) => end(q).kerf - end(p).kerf || p - q);
  for (let id = free[0] ?? -1; id >= 0 && order.length < n; id = mate[id ^ 1]!) order.push({ at: id >> 1, swap: !!(id & 1) });
  return n < 2 || n > SHORT ? { order, gaps } : settled(list, order);
}
/** 짝을 큰 것부터 지은 줄을 다듬는다: 한 도막을 떼어 바로나 뒤집어 다른 자리에 넣어 짧아지면 옮긴다. 도막은 셋까지라 한 번 훑는 일이 부재 수의 제곱이다 */
function settled(list: readonly Kind[], order: { at: number; swap: boolean }[]): { order: { at: number; swap: boolean }[]; gaps: number } {
  const ends = (x: { at: number; swap: boolean }): [End, End] => { const [a, b] = list[x.at]!.ends; return x.swap ? [b, a] : [a, b]; };
  const between = (x: { at: number; swap: boolean } | undefined, y: { at: number; swap: boolean } | undefined): number => (x && y ? gapOf(ends(x)[1], ends(y)[0]) : 0);
  for (let again = true; again; ) {
    again = false;
    for (let long = 1; long <= 3 && long < order.length; long++)
      for (let i = 0; i + long <= order.length; i++) {
        const part = order.slice(i, i + long);
        const rest = [...order.slice(0, i), ...order.slice(i + long)];
        const [head, tail] = [part[0]!, part[long - 1]!];
        const cut = between(order[i - 1], head) + between(tail, order[i + long]) - between(order[i - 1], order[i + long]);
        const back = part.some((x) => list[x.at]!.stiff) ? null : part.map((x) => ({ at: x.at, swap: !x.swap })).reverse();
        let [best, to]: [number, { k: number; way: typeof part } | null] = [cut - 1e-6, null];
        for (let k = 0; k <= rest.length; k++)
          for (const way of back ? [part, back] : [part]) {
            const add = between(rest[k - 1], way[0]) + between(way[long - 1], rest[k]) - between(rest[k - 1], rest[k]);
            if (add < best) [best, to] = [add, { k, way }];
          }
        if (!to) continue;
        order = [...rest.slice(0, to.k), ...to.way, ...rest.slice(to.k)];
        again = true;
      }
  }
  // 덜 기운 끝을 오른쪽에
  if (!order.some((x) => list[x.at]!.stiff) && ends(order[0]!)[0].kerf < ends(order[order.length - 1]!)[1].kerf) order = order.map((x) => ({ at: x.at, swap: !x.swap })).reverse();
  return { order, gaps: order.reduce((s, x, i) => s + between(order[i - 1], x), 0) };
}
/** 한 줄로 이은 부재를 원재에 놓는다. 앞 부재의 끝과 나란하게 돌린다 */
export function laid(list: readonly Kind[], square: boolean): { cuts: BarCut[]; need: number; tail: number } {
  const { order } = chain(list);
  const cuts: BarCut[] = [];
  let [x, before]: [number, End | null] = [0, null];
  for (const { at, swap } of order) {
    const { row, long, ends } = list[at]!;
    const [l, r] = swap ? [ends[1], ends[0]] : ends;
    // 앞면을 그대로 둔 채 두 끝을 바꾸면 위와 아래가 바뀐다
    const put = (e: End): Lean[] => e.lean.map(({ to, by }) => ({ to: swap && to % 2 === 0 ? quarter(to, 2) : to, by }));
    let [a, b] = [put(l), put(r)];
    const last: Lean[] = cuts.length ? cuts[cuts.length - 1]!.ends[1] : [];
    if (before && before.axis >= 0 && before.axis === l.axis) {
      const turn = quarter(last[0]!.to + 2 - a[0]!.to, 0);
      [a, b] = [a, b].map((e) => e.map(({ to, by }) => ({ to: quarter(to, turn), by }))) as [Lean[], Lean[]];
    } else if (square && a.concat(b).some((e) => e.to % 2) && (l.axis >= 0 || r.axis >= 0)) {
      // 정사각 단면은 그림에서 기운 것이 보이게
      const turn = quarter(-(l.axis >= 0 ? a : b)[0]!.to, 0);
      [a, b] = [a, b].map((e) => e.map(({ to, by }) => ({ to: quarter(to, turn), by }))) as [Lean[], Lean[]];
    }
    if (before) x += gapOf(before, l);
    cuts.push({ row, from: x, to: x + long, ends: [a, b] });
    x += long;
    before = r;
  }
  return { cuts, need: x, tail: before?.kerf ?? 0 };
}

/** 갈래마다의 개수 → 원재에서 차지하는 길이. 사이의 거리는 두 끝의 갈래마다의 수로만 정해진다. work: 지금까지 한 줄로 이어 본 부재의 수 */
export function needOf(kinds: readonly Kind[], done = { work: 0 }): (take: readonly number[]) => number {
  const memo = new Map<string, number>();
  const classes = kinds.reduce((m, k) => Math.max(m, k.cls + 1), 0);
  const model = Array.from({ length: classes }, (_, c) => kinds.find((k) => k.cls === c)!);
  return (take) => {
    let long = 0;
    const by = new Array<number>(classes).fill(0);
    take.forEach((n, i) => {
      if (!n) return;
      long += n * kinds[i]!.long;
      by[kinds[i]!.cls]! += n;
    });
    const key = by.join();
    let gaps = memo.get(key);
    if (gaps === undefined) {
      const list = by.flatMap((n, c) => Array<Kind>(n).fill(model[c]!));
      done.work += list.length;
      memo.set(key, (gaps = chain(list).gaps));
    }
    return long + gaps;
  };
}

interface Plan {
  fills: Fill[];
  /** 원재에도 토막에도 들지 않은 것 */
  over: number[];
  score: number[];
}
const less = (a: readonly number[], b: readonly number[]): boolean => {
  const k = a.findIndex((v, i) => Math.abs(v - b[i]!) > 1e-3);
  return k >= 0 && a[k]! < b[k]!;
};
/** 묶음 하나의 배치. sure: 새 원재를 더 줄일 수 없다, all: 모든 배치를 보았다 */
export function sawPlan(kinds: readonly Kind[], stock: number, scraps: readonly Scrap[]): { fills: Fill[]; over: number[]; sure: boolean; all: boolean } {
  const done = { work: 0, steps: 0 };
  const need = needOf(kinds, done);
  const none = (): number[] => kinds.map(() => 0);
  /** take에 i를 더 넣을 수 있는 만큼(많이 넣을수록 길어지기만 한다) */
  const most = (take: number[], i: number, left: number, room: number): number => {
    let [lo, hi] = [0, left];
    const own = take[i]!;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      take[i] = own + mid;
      if (need(take) <= room) lo = mid;
      else hi = mid - 1;
    }
    take[i] = own;
    return lo;
  };
  const greedy = (left: readonly number[], room: number, must: number): number[] => {
    const take = none();
    if (must >= 0) take[must] = 1;
    kinds.forEach((_, i) => (take[i]! += most(take, i, left[i]! - take[i]!, room)));
    return take;
  };
  /** 가장 많이 채우는 짝. must: 꼭 넣을 것(없으면 -1) */
  const fullest = (left: readonly number[], room: number, must: number): number[] => {
    const live = kinds.flatMap((_, i) => (left[i] && i !== must ? [i] : []));
    if (must >= 0) live.unshift(must);
    /** 그 차례부터 뒤에 남은 것을 모두 넣어도 늘지 않는 길이 */
    const rest = new Array<number>(live.length + 1).fill(0);
    for (let k = live.length - 1; k >= 0; k--) { const { long, ends } = kinds[live[k]!]!; rest[k] = rest[k + 1]! + left[live[k]!]! * (long + ends[0].kerf + ends[1].kerf); }
    let bestTake = greedy(left, room, must);
    let [best, steps] = [room - need(bestTake), STEPS];
    const take = none();
    const until = Math.min(done.work + WORK, TOTAL);
    if (done.steps >= TOTAL) return bestTake;
    const go = (k: number): void => {
      const spare = room - need(take);
      if (spare < best - 1e-9) {
        best = spare;
        bestTake = [...take];
      }
      if (k >= live.length || best <= SLACK || steps-- <= 0 || done.work > until || spare - rest[k]! >= best) return;
      const i = live[k]!;
      const top = most(take, i, left[i]!, room);
      for (let n = top; n >= (i === must ? 1 : 0) && steps > 0 && done.work <= until; n--) {
        take[i] = n;
        go(k + 1);
      }
      take[i] = 0;
    };
    go(0);
    done.steps += STEPS - Math.max(0, steps);
    return bestTake;
  };
  const scored = (fills: Fill[], over: number[]): Plan => {
    const [fresh, used] = [fills.filter((f) => !f.scrap), fills.filter((f) => f.scrap)];
    const sum = (l: Fill[], of: (f: Fill) => number): number => l.reduce((s, f) => s + f.times * of(f), 0);
    return { fills, over, score: [over.reduce((s, n) => s + n, 0), sum(fresh, () => 1), sum(fresh, (f) => need(f.take)), sum(used, () => 1), sum(used, (f) => f.stock)] };
  };
  const wide = (long: number): number => long + SLACK;
  /** 토막을 그 차례로 채우고 나머지를 새 원재에서 */
  const run = (order: readonly Scrap[], pick: typeof greedy): Plan => {
    const left = kinds.map((k) => k.n);
    const fills: Fill[] = [];
    const put = (long: number, scrap: boolean, take: number[], cap: number): number => {
      const times = take.reduce((m, n, i) => (n ? Math.min(m, Math.floor(left[i]! / n)) : m), cap);
      take.forEach((n, i) => (left[i]! -= n * times));
      fills.push({ stock: long, scrap, take, times });
      return times;
    };
    const own = order.map((s) => ({ ...s }));
    // 새 원재에 들지 않는 것은 드는 토막 가운데 가장 짧은 데에
    kinds.forEach((k, i) => {
      while (k.long > wide(stock) && left[i]) {
        const s = own.filter((x) => x.n && k.long <= wide(x.long)).sort((a, b) => a.long - b.long)[0];
        if (!s) break;
        s.n -= put(s.long, true, pick(left, wide(s.long), i), s.n);
      }
    });
    for (const s of own)
      while (s.n > 0) {
        const take = pick(left, wide(s.long), -1);
        if (!take.some(Boolean)) break;
        s.n -= put(s.long, true, take, s.n);
      }
    const over = left.map((n, i) => (kinds[i]!.long > wide(stock) ? n : 0));
    over.forEach((n, i) => (left[i]! -= n));
    for (let i = left.findIndex(Boolean); i >= 0; i = left.findIndex(Boolean)) put(stock, false, pick(left, wide(stock), i), Infinity);
    return scored(fills, over);
  };
  const up = scraps.filter((s) => s.n > 0).sort((a, b) => a.long - b.long);
  const down = [...up].reverse();
  let best = run([], fullest);
  const orders = up.length ? [up, down, ...[up, down].flatMap((l) => l.map((_, k) => l.map((s, i) => (i === k ? { ...s, n: s.n - 1 } : s))))] : [];
  for (const [k, l] of [[], ...orders].entries()) {
    // 짧은 것부터 · 긴 것부터는 늘 보고, 하나씩 뺀 것은 볼 걸음이 남은 만큼만
    if (k > 2 && (done.steps >= TOTAL || done.work >= TOTAL)) break;
    for (const pick of [fullest, greedy]) {
      const p = run(l, pick);
      if (less(p.score, best.score)) best = p;
    }
  }
  // 길이의 합으로 낸 하한: 끝마다 톱날의 절반에서 겹칠 수 있는 길이의 절반을 뺀 것을 더한다. 한 원재의 두 바깥 끝에는 그 몫이 없다
  const half = (e: End): number => (e.kerf - e.by) / 2;
  const spare = kinds.reduce((m, k) => Math.max(m, half(k.ends[0]), half(k.ends[1])), -Infinity);
  const size = (k: Kind): number => k.long + half(k.ends[0]) + half(k.ends[1]);
  const [room, inScraps] = [wide(stock) + 2 * spare, up.reduce((s, x) => s + x.n * (wide(x.long) + 2 * spare), 0)];
  const longest = down[0]?.long ?? 0;
  /** 토막에 들 수도 있는 것은 토막에 모두 들었다고 친다 */
  const only = kinds.filter((k) => k.long <= wide(stock) && k.long > wide(longest));
  const sum = (l: readonly Kind[]): number => l.reduce((s, k) => s + k.n * size(k), 0);
  const least = Math.max(Math.ceil((sum(kinds.filter((k) => k.long <= wide(stock))) - inScraps) / room - 1e-9), Math.ceil(sum(only) / room - 1e-9), only.reduce((s, k) => s + (2 * size(k) > room ? k.n : 0), 0));
  let sure = best.score[1]! <= least;
  const total = kinds.reduce((s, k) => s + k.n, 0);
  let all = false;
  if (total <= FEW) {
    ({ best, done: all } = every(kinds, stock, up, need, best, scored));
    sure ||= all;
  }
  return { fills: best.fills, over: best.over, sure, all };
}
/** 부재가 적을 때 모든 배치를 차례로(같은 원재끼리 · 같은 부재끼리 자리만 바꾼 것은 한 번) */
function every(kinds: readonly Kind[], stock: number, scraps: readonly Scrap[], need: (take: readonly number[]) => number, first: Plan, scored: (fills: Fill[], over: number[]) => Plan): { best: Plan; done: boolean } {
  const items = kinds.flatMap((k, i) => Array<number>(k.n).fill(i));
  interface Bin { long: number; scrap: boolean; take: number[]; need: number; n: number }
  const bins: Bin[] = scraps.flatMap((s) => Array.from({ length: Math.min(s.n, items.length) }, () => ({ long: s.long, scrap: true, take: kinds.map(() => 0), need: 0, n: 0 })));
  const over = kinds.map(() => 0);
  let [best, steps] = [first, TRIES];
  const score = (): number[] => {
    const s = [0, 0, 0, 0, 0];
    for (const n of over) s[0]! += n;
    for (const b of bins) {
      if (!b.n) continue;
      s[b.scrap ? 3 : 1]!++;
      s[b.scrap ? 4 : 2]! += b.scrap ? b.long : b.need;
    }
    return s;
  };
  const go = (at: number, low: number): void => {
    if (steps-- <= 0 || !less(score(), best.score)) return;
    if (at === items.length) {
      const fills = new Map<string, Fill>();
      for (const b of bins) {
        if (!b.n) continue;
        const key = `${b.scrap} ${b.long} ${b.take.join()}`;
        const f = fills.get(key);
        if (f) f.times++;
        else fills.set(key, { stock: b.long, scrap: b.scrap, take: [...b.take], times: 1 });
      }
      best = scored([...fills.values()], [...over]);
      return;
    }
    const i = items[at]!;
    const tried = new Set<string>();
    const count = bins.length;
    // 같은 부재는 앞의 것보다 앞자리로 가지 않는다
    for (let k = items[at - 1] === i ? low : 0; k <= count; k++) {
      if (k === count) {
        if (kinds[i]!.long > stock + SLACK) break;
        bins.push({ long: stock, scrap: false, take: kinds.map(() => 0), need: 0, n: 0 });
      }
      const b = bins[k]!;
      const key = `${b.scrap} ${b.long} ${b.take.join()}`;
      if (tried.has(key)) continue;
      tried.add(key);
      const was = b.need;
      b.take[i]!++;
      b.n++;
      b.need = need(b.take);
      if (b.need <= b.long + SLACK) go(at + 1, k);
      b.take[i]!--;
      b.n--;
      b.need = was;
    }
    bins.length = count;
    if (kinds[i]!.long > stock + SLACK) {
      over[i]!++;
      go(at + 1, bins.length);
      over[i]!--;
    }
  };
  go(0, 0);
  return { best, done: steps > 0 };
}
