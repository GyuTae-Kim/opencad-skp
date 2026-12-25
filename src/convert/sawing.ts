/**
 * 581차: 비스듬히 자른 각재를 원재 안에서 맞대어 놓는 차례와, 가진 토막부터 쓰는 배치. 순수. 곧은 각재만 있고 토막도 없는 묶음은 lengths.ts의 셈 그대로다
 *
 * 맞대기: 톱질 한 번이 왼쪽 부재의 오른쪽 끝과 오른쪽 부재의 왼쪽 끝이 되려면 두 면이 나란해야 한다. 곧 같은 축으로, 짧은 쪽이 서로 반대인 두 끝이다
 * - 부재는 거울에 비출 수 없고 돌릴 수만 있다. 네모 단면은 180°씩 넷, 정사각 단면은 90°씩 여덟 자세다. 어느 쪽이든 같은 축으로 기운 두 끝은 돌려서 늘 나란하게 놓을 수 있다
 * - 원재를 돌려 놓는 것이므로 어느 면이 앞에 와도 되는 부재만 돌린다(bars.ts의 fixed가 아닌 것). 나머지는 맞대지 않고 가장 긴 데의 길이로 센다
 *   583차: 다만 두 끝이 놓인 그대로 나란한 것(가새)은 같은 줄의 부재끼리 돌리지 않고 이어 맞댄다. 같은 줄의 부재는 모두 돌려서 포개지는 같은 모양이라 같은 쪽으로 놓을 수 있다. 다른 줄의 것과는 원재의 어느 면끼리 맞는지 몰라 맞대지 않는다
 * - 길이로 재면 톱날은 기운 만큼 두껍다: 폭 k, 긴 쪽과 짧은 쪽의 차 by, 단면의 변 s이면 k·√(1 + (by/s)²)이다(45°에서 1.41배)
 * - 이웃한 두 부재의 가장 긴 데 사이의 거리 = 두 톱날 가운데 두꺼운 것 − 겹쳐 들어간 길이. 나란하면 by만큼, 각이 다르면 작은 쪽의 by만큼 겹치고(두 번 자르고 쐐기가 떨어진다), 그 밖은 0이다
 *
 * 차례: 많이 기운 끝부터 다른 부재의 끝과 짝짓는다(고리가 되지 않게). 부재마다 두 끝뿐이라 한 원재에 든 것이 한 줄이 된다. 첫 부재의 왼쪽과 마지막 부재의 오른쪽에는 가장 덜 기운 끝이 남는다
 *
 * 배치: 원재에 들지 않는 것이 적은 것 → 새 원재가 적은 것 → 새 원재에서 쓰는 길이가 짧은 것 → 쓰는 토막이 적은 것 → 쓰는 토막이 짧은 것을 고른다. 재료의 합은 어떻게 잘라도 거의 같으므로, 새 원재에 길게 남기는 쪽이 다음에 쓰기 좋다
 * - 토막을 짧은 것부터 · 긴 것부터 채운 것과 거기서 하나씩 뺀 것, 토막을 쓰지 않은 것을 견준다. 토막을 쓰느라 새 원재가 늘지는 않는다
 * - 부재가 적으면(FEW) 모든 배치를 차례로 본다. 다 보았거나 길이의 합으로 낸 하한과 같으면 새 원재를 더 줄일 수 없는 것이다
 * - 582차: 새 원재의 길이가 여럿이면 원재에 들지 않는 것이 적은 것 → 사는 길이의 합이 짧은 것 → 새 원재가 적은 것 → 새 원재에서 쓰는 길이가 짧은 것 → 가장 길게 남는 것이 긴 것 → 토막은 위와 같게. 값은 모르므로 길이의 합을 앞에 둔다
 *   부재를 나눈 것이 정해지면 원재마다 드는 것 가운데 가장 짧은 길이를 산다. 길이마다 그 길이부터 채운 것과 버리는 몫이 적은 길이를 골라 가며 채운 것을 견주고, 부재가 많으면 헐거운 원재 둘셋을 풀어 모든 배치로 다시 놓는다(mended)
 *   sure는 사는 길이의 합을 더 줄일 수 없다는 뜻이다: 길이들을 몇 개씩 더한 합 가운데 부재가 모두 들 만한 가장 짧은 것(cover)과 같거나, 모든 배치를 보았다
 * - 583차: 길이가 하나인 묶음도 모든 차례를 본 표(strungOf)로 다시 놓아 본다(plansOf). 원재가 줄거나 쓰는 길이가 줄 때만 그 배치와 차례를 쓰고, 아니면 전의 것 그대로다. 표가 너무 크면 셈할 때 지은 줄로 놓아, 놓은 것이 센 길이보다 길어지지 않게 한다
 *   모든 배치를 보았다는 말(sure · all)은 표로 본 것이어야 참이다: chain으로만 보면 실제로는 드는 짝을 들지 않는다고 볼 수 있다. 부재가 FEW 이하면 표는 늘 TABLE 안이다(많아야 2^12칸 × 24²)
 * - 일의 양: 원재 하나를 채우는 데 STEPS와 WORK까지, 묶음 하나에서 모두 TOTAL까지(그 뒤는 긴 것부터 넣은 짝만). 한 줄로 잇는 셈은 한 원재에 든 부재 수의 제곱이고, 기운 갈래마다의 수가 같으면 다시 셈하지 않는다
 */
import type { PlateMiters, PlateRow } from '../app/protocol';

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
/** 582차: 헐거운 원재를 풀어 다시 놓을 때 한 번에 볼 걸음과 모두 볼 걸음 */
const [MEND, MENDS] = [1500, 15_000];
/** 582차: 길이의 합을 하나씩 늘려 볼 수. 다 쓰면 나눈 값으로 낸 하한을 쓴다 */
const SUMS = 20_000;
/** 582차: 모든 차례를 보는 표(strungOf)를 지을 때 볼 칸의 수 */
const TABLE = 3_000_000;
/** 582차: 사는 길이의 합까지만 모두 볼 부재의 수 */
const SOME = 40;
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
  /** 맞댈 수 있는 축(0 · 1)과 겹칠 길이. 곧거나 돌리지 못하면 -1. 돌리지 않아도 두 끝이 나란하면 그 줄만의 축(2부터) */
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
  /** 598차: 남은 부품이면 그 이름(어느 것인지)과, 쓸 수 있는 데가 부품의 왼쪽 끝에서 얼마부터인지와 부품의 길이. long은 쓸 수 있는 데의 길이다 */
  part?: string;
  at?: readonly [from: number, whole: number];
}

const quarter = (to: number, by: number): Lean['to'] => ((((to + by) % 4) + 4) % 4) as Lean['to'];
/** 583차: 돌리지 못하지만, 같은 부재를 놓인 그대로 이으면 두 끝이 나란한가(짧은 쪽이 서로 반대: 위와 아래, 앞과 뒤) */
export const inLine = ({ ends: [a, b], fixed }: PlateMiters): boolean => !!fixed && a.length === 1 && b.length === 1 && (a[0]!.short ^ 1) === b[0]!.short;
/** 줄마다의 갈래. square: 정사각 단면(90°로도 돌릴 수 있다). plain: 돌리지 못하는 것은 하나도 맞대지 않는다 */
export function kindsOf(rows: readonly Pick<PlateRow, 'size' | 'miters'>[], list: readonly number[], count: (row: number) => number, kerf: number, square: boolean, plain = false): Kind[] {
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
        const axis = free ? (square ? 0 : lean[0]!.to % 2) : !plain && miters && count(row) > 1 && inLine(miters) ? 2 + row : -1;
        return { lean, kerf: kerf * Math.sqrt(1 + rise), axis, by: axis >= 0 ? lean[0]!.by : 0 };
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

/** 줄에 놓은 부재: 몇째 것을, 두 끝을 바꿔 놓나 */
export interface Put {
  at: number;
  swap: boolean;
}
/** 부재들을 한 줄로: 놓는 차례와 사이의 거리의 합 */
export function chain(list: readonly Kind[]): { order: Put[]; gaps: number } {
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
  for (const axis of new Set([0, 1, ...list.map((k) => k.ends[0].axis)])) if (axis >= 0) join(all.filter((id) => end(id).axis === axis).sort((p, q) => end(q).by - end(p).by || both(q) - both(p) || p - q));
  join(all.filter((id) => mate[id]! < 0).sort((p, q) => end(q).kerf - end(p).kerf || p - q));
  const order: Put[] = [];
  // 남는 것이 곧은 토막이 되게 덜 기운 끝을 오른쪽에
  const free = all.filter((id) => mate[id]! < 0 && side[id] !== 2).sort((p, q) => end(q).kerf - end(p).kerf || p - q);
  for (let id = free[0] ?? -1; id >= 0 && order.length < n; id = mate[id ^ 1]!) order.push({ at: id >> 1, swap: !!(id & 1) });
  return n < 2 || n > SHORT ? { order, gaps } : settled(list, order);
}
/** 짝을 큰 것부터 지은 줄을 다듬는다: 한 도막을 떼어 바로나 뒤집어 다른 자리에 넣어 짧아지면 옮긴다. 도막은 셋까지라 한 번 훑는 일이 부재 수의 제곱이다 */
function settled(list: readonly Kind[], order: Put[]): { order: Put[]; gaps: number } {
  const ends = (x: Put): [End, End] => { const [a, b] = list[x.at]!.ends; return x.swap ? [b, a] : [a, b]; };
  const between = (x: Put | undefined, y: Put | undefined): number => (x && y ? gapOf(ends(x)[1], ends(y)[0]) : 0);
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
/** 갈래마다 첫 부재 */
const modelsOf = (kinds: readonly Kind[]): Kind[] => Array.from({ length: kinds.reduce((m, k) => Math.max(m, k.cls + 1), 0) }, (_, c) => kinds.find((k) => k.cls === c)!);
/** 582차: 모든 차례를 본 줄. gaps: 갈래마다의 수 → 사이의 거리의 합, order: 그 부재들을 놓는 차례 */
export interface Strung {
  gaps(by: readonly number[]): number;
  order(list: readonly Kind[]): Put[];
}
/**
 * 582차: 원재 하나에 들 수 있는 모든 갈래의 수마다 가장 짧은 줄을 한 번에. 표는 (갈래마다의 수 + 1)의 곱 × 끝의 수이고, 칸마다 끝의 수만큼 본다. 너무 크면 null(chain이 짝을 큰 것부터 짓는다)
 * room: 가장 긴 원재나 토막
 */
export function strungOf(kinds: readonly Kind[], room: number): Strung | null {
  const model = modelsOf(kinds);
  const classes = model.length;
  const spare = kinds.reduce((m, k) => Math.max(m, half(k.ends[0]), half(k.ends[1])), -Infinity);
  // 한 원재에 더 들 수 없는 수는 보지 않는다
  const top = model.map((_, c) => {
    const own = kinds.filter((k) => k.cls === c);
    const least = own.reduce((m, k) => Math.min(m, sizeOf(k)), Infinity);
    return Math.min(own.reduce((s, k) => s + k.n, 0), least > 0 ? Math.max(1, Math.floor((room + 2 * spare) / least + 1e-9)) : Infinity);
  });
  const step: number[] = [];
  const cells = top.reduce((s, n) => (step.push(s), s * (n + 1)), 1);
  const ends = 2 * classes;
  if (cells * ends * ends > TABLE) return null;
  const left = (id: number): End => model[id >> 1]!.ends[id & 1]!;
  const gap = Array.from({ length: ends }, (_, p) => Array.from({ length: ends }, (_, q) => gapOf(left(p ^ 1), left(q))));
  /** 갈래마다의 수와 마지막 부재(갈래 × 2 + 두 끝을 바꿨나) → 사이의 거리의 합 */
  const at = new Float64Array(cells * ends).fill(Infinity);
  const can = (id: number): boolean => !(id & 1) || !model[id >> 1]!.stiff;
  for (let q = 0; q < ends; q++) if (can(q)) at[step[q >> 1]! * ends + q] = 0;
  for (let s = 1; s < cells; s++)
    for (let q = 0; q < ends; q++) {
      const n = step[q >> 1]!;
      if (!can(q) || !(Math.floor(s / n) % (top[q >> 1]! + 1)) || s === n) continue;
      let best = Infinity;
      for (let p = 0; p < ends; p++) best = Math.min(best, at[(s - n) * ends + p]! + gap[p]![q]!);
      at[s * ends + q] = best;
    }
  const cell = (by: readonly number[]): number => (by.some((n, c) => n > top[c]!) ? -1 : by.reduce((s, n, c) => s + n * step[c]!, 0));
  const least = (s: number): number => { let m = Infinity; for (let q = 0; q < ends; q++) m = Math.min(m, at[s * ends + q]!); return m; };
  return {
    gaps: (by) => { const s = cell(by); return s > 0 ? least(s) : s ? Infinity : 0; },
    order: (list) => {
      const by = model.map(() => 0);
      for (const k of list) by[k.cls]!++;
      let s = cell(by);
      const ids: number[] = [];
      // 남는 것이 곧은 토막이 되게 덜 기운 끝을 오른쪽에
      let last = Array.from({ length: ends }, (_, q) => q).filter((q) => at[s * ends + q]! <= least(s) + 1e-9).sort((p, q) => left(p ^ 1).kerf - left(q ^ 1).kerf || p - q)[0]!;
      for (let n = list.length; ; n--) {
        ids.unshift(last);
        if (n < 2) break;
        const [q, want] = [last, at[s * ends + last]!];
        s -= step[q >> 1]!;
        last = gap.findIndex((to, p) => at[s * ends + p]! + to[q]! <= want + 1e-9);
      }
      return dressed(model, list, ids);
    },
  };
}
/** 갈래의 본으로 지은 줄(갈래 × 2 + 두 끝을 바꿨나)을 그 부재들로 */
function dressed(model: readonly Kind[], list: readonly Kind[], ids: readonly number[]): Put[] {
  const rest = model.map((_, c) => list.flatMap((k, i) => (k.cls === c ? [i] : [])));
  const alike = (a: End, b: End): boolean => a.axis === b.axis && Math.abs(a.by - b.by) < 0.01 && Math.abs(a.kerf - b.kerf) < 0.001;
  return ids.map((id) => {
    const i = rest[id >> 1]!.shift()!;
    // 같은 갈래라도 두 끝이 바뀐 것일 수 있다
    const [a, b] = [model[id >> 1]!.ends, list[i]!.ends];
    return { at: i, swap: !!(id & 1) !== !(alike(a[0], b[0]) && alike(a[1], b[1])) };
  });
}
/** 583차: needOf가 표 없이 센 그 줄. chain은 부재를 적은 차례와 쪽에 따라 다른 줄을 짓기도 한다 */
function modelled(kinds: readonly Kind[], list: readonly Kind[]): Put[] {
  const model = modelsOf(kinds);
  const own = model.flatMap((k) => list.flatMap((x) => (x.cls === k.cls ? [k] : [])));
  return dressed(model, list, chain(own).order.map(({ at, swap }) => own[at]!.cls * 2 + Number(swap)));
}
/** 그 차례로 놓을 때 사이의 거리의 합 */
const gapsOf = (list: readonly Kind[], order: readonly Put[]): number =>
  order.reduce((s, x, i) => (i ? s + gapOf(list[order[i - 1]!.at]!.ends[order[i - 1]!.swap ? 0 : 1], list[x.at]!.ends[x.swap ? 1 : 0]) : 0), 0);
/** 한 줄로 이은 부재를 원재에 놓는다. 앞 부재의 끝과 나란하게 돌린다 */
export function laid(list: readonly Kind[], square: boolean, order: readonly Put[]): { cuts: BarCut[]; need: number; tail: number } {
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
    } else if (square && a.concat(b).some((e) => e.to % 2) && (l.axis === 0 || r.axis === 0)) {
      // 정사각 단면은 그림에서 기운 것이 보이게
      const turn = quarter(-(l.axis === 0 ? a : b)[0]!.to, 0);
      [a, b] = [a, b].map((e) => e.map(({ to, by }) => ({ to: quarter(to, turn), by }))) as [Lean[], Lean[]];
    }
    if (before) x += gapOf(before, l);
    cuts.push({ row, from: x, to: x + long, ends: [a, b] });
    x += long;
    before = r;
  }
  return { cuts, need: x, tail: before?.kerf ?? 0 };
}

/** 길이의 합으로 하한을 낼 때 끝마다의 몫: 톱날의 절반에서 겹칠 수 있는 길이의 절반을 뺀 것 */
const half = (e: End): number => (e.kerf - e.by) / 2;
const sizeOf = (k: Kind): number => k.long + half(k.ends[0]) + half(k.ends[1]);

/** 갈래마다의 개수 → 원재에서 차지하는 길이. 사이의 거리는 두 끝의 갈래마다의 수로만 정해진다. work: 지금까지 한 줄로 이어 본 부재의 수 */
export function needOf(kinds: readonly Kind[], done = { work: 0 }, strung?: Strung | null): (take: readonly number[], on?: readonly number[]) => number {
  const memo = new Map<string, number>();
  const model = modelsOf(kinds);
  const classes = model.length;
  const longs = kinds.map((k) => k.long), at = kinds.map((k) => k.cls);
  // 톱날이 모두 같고 같은 줄끼리만 맞대는 가새뿐이면 어떻게 놓든 같은 줄을 이어 두면 가장 짧다: 이어 보지 않고 센다
  const { kerf } = kinds[0]!.ends[0];
  const own = kinds.every((k) => k.ends.every((e) => e.kerf === kerf && (e.axis < 0 || e.axis > 1)));
  return (take, on) => {
    let long = 0;
    // 원재 하나에 드는 갈래는 몇뿐이다: 갈래가 많아도(583차 가새는 줄마다 하나) 든 것만 센다. on: 들었을 수 있는 것(없으면 모두 본다)
    const by: [cls: number, n: number][] = [];
    for (let k = 0; k < (on ?? take).length; k++) {
      const i = on ? on[k]! : k;
      const n = take[i]!;
      if (!n) continue;
      long += n * longs[i]!;
      const had = by.find((x) => x[0] === at[i]);
      if (had) had[1] += n;
      else by.push([at[i]!, n]);
    }
    if (strung) {
      const all = new Array<number>(classes).fill(0);
      for (const [c, n] of by) all[c] = n;
      return long + strung.gaps(all);
    }
    if (by.length > 1) by.sort((a, b) => a[0] - b[0]);
    let key = '';
    for (const [c, n] of by) key += `${c},${n};`;
    let gaps = memo.get(key);
    if (gaps === undefined) {
      const count = by.reduce((s, [, n]) => s + n, 0);
      done.work += count;
      if (own) gaps = by.reduce((s, [c, n]) => { const [a, b] = model[c]!.ends; return s - (n - 1) * (a.axis > 1 ? Math.min(a.by, b.by) : 0); }, Math.max(0, count - 1) * kerf);
      else gaps = chain(by.flatMap(([c, n]) => Array<Kind>(n).fill(model[c]!))).gaps;
      memo.set(key, gaps);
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
/**
 * 582차: 원재들의 길이의 합 가운데, 들어갈 자리가 size 이상인 가장 작은 것. 자리는 원재마다 길이 + more이다
 * 합을 작은 것부터 하나씩 짓고(합마다 가장 넓은 자리만), 합의 수가 SUMS를 넘으면 길이마다의 비로 낸 하한
 */
export function cover(lengths: readonly number[], size: number, more: number): number {
  const sums = [{ long: 0, room: 0 }];
  const at = lengths.map(() => 0);
  while (sums[sums.length - 1]!.room < size - 1e-6) {
    if (sums.length > SUMS) return size * lengths.reduce((m, l) => Math.min(m, l / Math.max(l + more, 1e-9)), Infinity);
    const next = lengths.map((l, k) => sums[at[k]!]!.long + l);
    const long = next.reduce((m, v) => Math.min(m, v), Infinity);
    let room = -Infinity;
    next.forEach((v, k) => {
      if (v > long + 1e-3) return;
      room = Math.max(room, sums[at[k]!]!.room + lengths[k]! + more);
      at[k]!++;
    });
    sums.push({ long, room });
  }
  return sums[sums.length - 1]!.long;
}
type Sawn = Plan & { sure: boolean; all: boolean };
type Ordered = Sawn & { order: (list: readonly Kind[]) => Put[] };
/** 묶음 하나의 배치와, 원재 하나에 든 부재를 놓는 차례. plain(583차): 돌리지 못하는 가새를 맞대지 않은 갈래들. 부재가 많아 어림하면 맞댄 쪽이 드물게 못하므로, 그때는 맞대지 않고 지은 배치를 쓴다 */
export function plansOf(kinds: readonly Kind[], lengths: readonly number[], scraps: readonly Scrap[], plain: () => readonly Kind[]): Ordered {
  const got = plansFor(kinds, lengths, scraps);
  if (kinds.every((k) => k.ends[0].axis < 2)) return got;
  const own = plain();
  const old = plansFor(own, lengths, scraps);
  return less(old.score, got.score) ? { ...old, sure: got.sure, all: got.all, order: (list) => old.order(list.map((k) => own.find((x) => x.row === k.row)!)) } : got;
}
function plansFor(kinds: readonly Kind[], lengths: readonly number[], scraps: readonly Scrap[]): Ordered {
  const table = (): Strung | null => strungOf(kinds, scraps.reduce((m, x) => Math.max(m, x.long), lengths[lengths.length - 1]!) + SLACK);
  if (lengths.length > 1) {
    const strung = table();
    return { ...sawPlan(kinds, lengths, scraps, strung), order: strung ? strung.order : (list) => shorter(list, modelled(kinds, list)) };
  }
  const rough = sawPlan(kinds, lengths, scraps);
  // 맞댈 끝이 없고 톱날이 모두 같으면 어떤 차례든 같다
  const { kerf } = kinds[0]!.ends[0];
  const strung = kinds.every((k) => k.ends.every((e) => e.axis < 0 && e.kerf === kerf)) ? null : table();
  const order = (list: readonly Kind[]): Put[] => shorter(list, strung ? strung.order(list) : modelled(kinds, list));
  if (!strung) return { ...rough, order };
  const tight = sawPlan(kinds, lengths, scraps, strung, rough);
  return { ...(less(tight.score, rough.score) ? tight : { ...rough, sure: rough.sure && tight.sure, all: rough.all && tight.all }), order };
}
/** chain이 지은 줄보다 짧으면 그 줄, 아니면 chain의 줄 */
const shorter = (list: readonly Kind[], other: Put[]): Put[] => {
  const { order } = chain(list);
  return gapsOf(list, other) < gapsOf(list, order) - 1e-3 ? other : order;
};
/** lengths: 살 수 있는 원재의 길이(짧은 것부터). sure: 새 원재를(길이가 여럿이면 사는 길이의 합을) 더 줄일 수 없다, all: 모든 배치를 보았다. seed: 적어도 이만큼은 나아야 할 배치 */
function sawPlan(kinds: readonly Kind[], lengths: readonly number[], scraps: readonly Scrap[], strung?: Strung | null, seed?: Plan): Sawn {
  const [stock, many] = [lengths[lengths.length - 1]!, lengths.length > 1];
  const wide = (long: number): number => long + SLACK;
  const done = { work: 0, steps: 0 };
  const need = needOf(kinds, done, strung);
  const none = (): number[] => kinds.map(() => 0);
  /** take에 i를 더 넣을 수 있는 만큼(많이 넣을수록 길어지기만 한다). on: take에 든 것과 i */
  const most = (take: number[], i: number, left: number, room: number, on: readonly number[]): number => {
    let [lo, hi] = [0, left];
    const own = take[i]!;
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      take[i] = own + mid;
      if (need(take, on) <= room) lo = mid;
      else hi = mid - 1;
    }
    take[i] = own;
    return lo;
  };
  const greedy = (left: readonly number[], room: number, must: number): number[] => {
    const take = none();
    const on: number[] = [];
    if (must >= 0) {
      take[must] = 1;
      on.push(must);
    }
    kinds.forEach((_, i) => {
      if (i !== must) on.push(i);
      const n = most(take, i, left[i]! - take[i]!, room, on);
      take[i]! += n;
      if (!n && i !== must) on.pop();
    });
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
    const on: number[] = [];
    const until = Math.min(done.work + WORK, TOTAL);
    if (done.steps >= TOTAL) return bestTake;
    const go = (k: number): void => {
      const spare = room - need(take, on);
      if (spare < best - 1e-9) {
        best = spare;
        bestTake = [...take];
      }
      if (k >= live.length || best <= SLACK || steps-- <= 0 || done.work > until || spare - rest[k]! >= best) return;
      const i = live[k]!;
      on.push(i);
      const top = most(take, i, left[i]!, room, on);
      for (let n = top; n >= (i === must ? 1 : 0) && steps > 0 && done.work <= until; n--) {
        take[i] = n;
        go(k + 1);
      }
      take[i] = 0;
      on.pop();
    };
    go(0);
    done.steps += STEPS - Math.max(0, steps);
    return bestTake;
  };
  const scored = (fills: Fill[], over: number[]): Plan => {
    const [fresh, used] = [fills.filter((f) => !f.scrap), fills.filter((f) => f.scrap)];
    const sum = (l: Fill[], of: (f: Fill) => number): number => l.reduce((s, f) => s + f.times * of(f), 0);
    const [out, n, long, own] = [over.reduce((s, k) => s + k, 0), sum(fresh, () => 1), sum(fresh, (f) => need(f.take)), [sum(used, () => 1), sum(used, (f) => f.stock)]];
    return { fills, over, score: many ? [out, sum(fresh, (f) => f.stock), n, long, -fresh.reduce((m, f) => Math.max(m, f.stock - need(f.take)), 0), ...own] : [out, n, long, ...own] };
  };
  /** 그 길이가 드는 가장 짧은 새 원재 */
  const fit = (long: number): number => lengths.find((l) => long <= wide(l))!;
  /** i를 넣을 새 원재 하나. first: 이 길이부터(짧으면 i가 드는 것), 끝 번호는 버리는 몫이 가장 적은 길이 */
  const bought = (left: readonly number[], i: number, pick: typeof greedy, first: number): { long: number; take: number[] } => {
    if (!many) return { long: stock, take: pick(left, wide(stock), i) };
    const least = fit(kinds[i]!.long);
    let best: { long: number; take: number[]; waste: number } | null = null;
    for (const l of first < lengths.length ? [Math.max(least, lengths[first]!)] : lengths.filter((x) => x >= least)) {
      const take = pick(left, wide(l), i);
      const long = fit(need(take));
      const waste = 1 - need(take) / long;
      if (!best || waste <= best.waste) best = { long, take, waste };
    }
    return best!;
  };
  /** 토막을 그 차례로 채우고 나머지를 새 원재에서 */
  const run = (order: readonly Scrap[], pick: typeof greedy, first = 0): Plan => {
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
    for (let i = left.findIndex(Boolean); i >= 0; i = left.findIndex(Boolean)) {
      const { long, take } = bought(left, i, pick, first);
      put(long, false, take, Infinity);
    }
    return scored(fills, over);
  };
  const up = scraps.filter((s) => s.n > 0).sort((a, b) => a.long - b.long);
  const down = [...up].reverse();
  let best = run([], fullest);
  const old = seed && scored(seed.fills, seed.over);
  if (old && less(old.score, best.score)) best = old;
  const orders = up.length ? [up, down, ...[up, down].flatMap((l) => l.map((_, k) => l.map((s, i) => (i === k ? { ...s, n: s.n - 1 } : s))))] : [];
  for (const [k, l] of [[], ...orders].entries()) {
    // 짧은 것부터 · 긴 것부터는 늘 보고, 하나씩 뺀 것은 볼 걸음이 남은 만큼만
    if (k > 2 && (done.steps >= TOTAL || done.work >= TOTAL)) break;
    for (let first = many ? lengths.length : 0; first >= 0; first--)
      for (const pick of [fullest, greedy]) {
        const p = run(l, pick, first);
        if (less(p.score, best.score)) best = p;
      }
  }
  // 길이의 합으로 낸 하한: 끝마다의 몫(half)을 더한다. 한 원재의 두 바깥 끝에는 그 몫이 없다
  const spare = kinds.reduce((m, k) => Math.max(m, half(k.ends[0]), half(k.ends[1])), -Infinity);
  const [room, inScraps] = [wide(stock) + 2 * spare, up.reduce((s, x) => s + x.n * (wide(x.long) + 2 * spare), 0)];
  const longest = down[0]?.long ?? 0;
  /** 토막에 들 수도 있는 것은 토막에 모두 들었다고 친다 */
  const only = kinds.filter((k) => k.long <= wide(stock) && k.long > wide(longest));
  const sum = (l: readonly Kind[]): number => l.reduce((s, k) => s + k.n * sizeOf(k), 0);
  const own = sum(kinds.filter((k) => k.long <= wide(stock))) - inScraps;
  const big = (of: (k: Kind) => number): number => only.reduce((s, k) => s + (2 * sizeOf(k) > room ? k.n * of(k) : 0), 0);
  const least = many
    ? Math.max(cover(lengths, Math.max(own, sum(only)), SLACK + 2 * spare), big((k) => fit(k.long)), only.length ? fit(only[0]!.long) : 0)
    : Math.max(Math.ceil(own / room - 1e-9), Math.ceil(sum(only) / room - 1e-9), big(() => 1));
  const total = kinds.reduce((s, k) => s + k.n, 0);
  let [sure, all] = [false, false];
  if (total <= FEW) {
    // 길이가 여럿이면 사는 길이의 합과 원재의 수까지만 먼저 다 본다
    if (many) ({ best, done: sure } = every(kinds, lengths, up, need, best, scored, 3));
    ({ best, done: all } = every(kinds, lengths, up, need, best, scored));
    sure ||= all;
  } else if (many) best = mended(kinds, lengths, need, best, scored, strung);
  sure ||= best.score[1]! <= least + 1e-3;
  // 차례를 모두 본 표가 있으면 부재가 더 많아도 사는 길이의 합까지만은 다 볼 수 있을 때가 있다
  if (many && !sure && strung && total <= SOME) ({ best, done: sure } = every(kinds, lengths, up, need, best, scored, 3));
  return { ...best, sure, all };
}
type Need = (take: readonly number[]) => number;
type Scored = (fills: Fill[], over: number[]) => Plan;
/**
 * 582차: 부재가 많을 때 헐거운 새 원재 둘이나 셋을 풀어 모든 배치로 다시 놓는다. 나아지면 처음부터 다시
 * 일의 양: 배치 가운데 가장 헐거운 여덟에서 고른 짝(많아야 156)마다 MEND 걸음, 모두 MENDS 걸음
 */
function mended(kinds: readonly Kind[], lengths: readonly number[], need: Need, best: Plan, scored: Scored, strung?: Strung | null): Plan {
  let steps = MENDS;
  const seen = new Set<string>();
  for (let again = true; again && steps > 0; ) {
    again = false;
    const loose = best.fills.filter((f) => !f.scrap).map((f) => ({ f, waste: f.stock - need(f.take), n: f.take.reduce((s, n) => s + n, 0) })).sort((a, b) => b.waste - a.waste).slice(0, 8);
    const sets = loose.flatMap((a, i) => loose.slice(i).flatMap((b, j) => [[a, b], ...loose.slice(i + j).map((c) => [a, b, c])]));
    for (const set of sets) {
      const times = new Map<Fill, number>();
      for (const { f } of set) times.set(f, (times.get(f) ?? 0) + 1);
      if (set.reduce((s, x) => s + x.n, 0) > FEW || [...times].some(([f, n]) => n > f.times)) continue;
      const part = [...times].map(([f, n]): Fill => ({ ...f, times: n }));
      const key = JSON.stringify([...part].sort((a, b) => (less(a.take, b.take) ? -1 : less(b.take, a.take) ? 1 : 0)).map((f) => [f.times, f.take]));
      if (seen.has(key)) continue;
      seen.add(key);
      // 든 부재만으로
      const live = kinds.flatMap((_, i) => (part.some((f) => f.take[i]) ? [i] : []));
      const own = live.map((i): Kind => ({ ...kinds[i]!, n: part.reduce((s, f) => s + f.times * f.take[i]!, 0) }));
      const wide = (l: Fill[]): Fill[] => l.map((f) => { const take = kinds.map(() => 0); live.forEach((i, k) => (take[i] = f.take[k]!)); return { ...f, take }; });
      const old = scored(part, kinds.map(() => 0));
      const { best: got, left } = every(own, lengths, [], needOf(own, undefined, strung), old, (l, over) => scored(wide(l), over), 7, Math.min(MEND, steps));
      steps -= Math.min(MEND, steps) - Math.max(0, left);
      if (got !== old) {
        const often = [...times].reduce((m, [f, n]) => Math.min(m, Math.floor(f.times / n)), Infinity);
        best = scored([...best.fills.map((f) => ({ ...f, times: f.times - (times.get(f) ?? 0) * often })).filter((f) => f.times), ...got.fills.map((f) => ({ ...f, times: f.times * often }))], best.over);
        again = true;
        break;
      }
      if (steps <= 0) break;
    }
  }
  return best;
}
/** 부재가 적을 때 모든 배치를 차례로(같은 원재끼리 · 같은 부재끼리 자리만 바꾼 것은 한 번). upto: 앞에서부터 견줄 것의 수 */
function every(kinds: readonly Kind[], lengths: readonly number[], scraps: readonly Scrap[], need: Need, first: Plan, scored: Scored, upto = 7, tries = TRIES): { best: Plan; done: boolean; left: number } {
  const [stock, many] = [lengths[lengths.length - 1]!, lengths.length > 1];
  const items = kinds.flatMap((k, i) => Array<number>(k.n).fill(i));
  interface Bin { long: number; scrap: boolean; take: number[]; need: number; n: number }
  const bins: Bin[] = scraps.flatMap((s) => Array.from({ length: Math.min(s.n, items.length) }, () => ({ long: s.long, scrap: true, take: kinds.map(() => 0), need: 0, n: 0 })));
  const over = kinds.map(() => 0);
  let [best, steps] = [first, tries];
  const score = (): number[] => {
    const s = [0, 0, 0, 0, 0];
    let long = 0;
    for (const n of over) s[0]! += n;
    for (const b of bins) {
      if (!b.n) continue;
      s[b.scrap ? 3 : 1]!++;
      s[b.scrap ? 4 : 2]! += b.scrap ? b.long : b.need;
      if (!b.scrap) long += b.long;
    }
    // 가장 길게 남는 것은 부재를 더 넣으면 줄지만 새 원재가 늘 수도 있어 다 놓기 전에는 모른다
    return many ? [s[0]!, long, s[1]!, s[2]!, -Infinity, s[3]!, s[4]!].slice(0, upto) : s;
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
      const p = scored([...fills.values()], [...over]);
      if (!many || less(p.score, best.score)) best = p;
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
      const was = [b.need, b.long] as const;
      b.take[i]!++;
      b.n++;
      b.need = need(b.take);
      // 새 원재는 드는 것 가운데 가장 짧은 길이로
      if (!b.scrap && many) b.long = lengths.find((l) => b.need <= l + SLACK) ?? 0;
      if (b.need <= b.long + SLACK) go(at + 1, k);
      b.take[i]!--;
      b.n--;
      [b.need, b.long] = was;
    }
    bins.length = count;
    if (kinds[i]!.long > stock + SLACK) {
      over[i]!++;
      go(at + 1, bins.length);
      over[i]!--;
    }
  };
  go(0, 0);
  return { best, done: steps > 0, left: steps };
}
