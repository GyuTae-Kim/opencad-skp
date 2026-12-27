/**
 * 620차: 공정 시간과 납기의 셈(DOM 없음) — 부품마다 드는 시간을 공정에 늘어놓아 다 되는 날과 날마다의 일, 늦추는 공정을 낸다. 화면은 leadview.ts, 기억은 leadstore.ts, 표와 종이는 leadlist.ts다.
 * 전에는 「언제 받을 수 있어요?」에 감으로 답했다. 판 수와 엣지 길이, 구멍 수는 앱이 이미 알고 있었다.
 *
 * - 시간은 사람이 넣은 것만 쓴다. 할 것이 있는 공정에 넣은 시간이 하나도 없으면 셈하지 않고 무엇이 없는지 준다(lack). 0분으로 보지 않는다
 * - 부품은 재단 → 엣지 → 구멍과 홈을 저마다 지나고, 가구의 부품이 모두 되면 조립, 조립이 되면 포장, 그 현장의 것을 모두 싸면 설치다. 작업장에서 표시한 것(shopmarks.ts)은 뺀다.
 *   원판에 앉혀 두었으면 원판 한 장이 재단의 한 가지 일이다: 다 잘라야 거기 든 부품이 나온다
 * - 공정마다 한꺼번에 할 수 있는 자리(기계나 사람)와 모두 몇 명인지를 지킨다. 한 일을 둘이 나누지 않는다. 준비는 그 공정을 하는 날마다 자리마다 한 번이고, 남은 시간이 준비보다 짧으면 다음 날 시작한다.
 *   하루에 끝나지 않은 일은 다음 일하는 날에 같은 자리에서 잇는다. 마르는 시간은 밤과 쉬는 날에도 간다
 * - 차례: 앞선 현장의 것부터 놓되 자리를 비워 두지 않는다. 뒤 공정부터 · 앞 공정부터 · 일이 많은 공정부터 · 그 뒤에 남은 일이 긴 것부터의 네 가지로 놓아 보고 먼저 끝나는 것을 쓴다. 모든 차례를 대어 본 것은 아니라 가장 빠른 답이라고 말하지 않는다
 * - 622차: 사이에 끼운 공정(칠하기 등 — Shop.added)은 정한 공정의 바로 뒤에 온다. 조립 앞이면 부품마다, 조립이나 포장 뒤면 가구마다다. 여러 번 하는 것은 한 번 할 때마다 마르기를 기다리고, 칠하는 공정은 칠할 것으로 고른 부품만의 것이다.
 *   뒤집어 칠하는 부품은 조립 앞에서는 한 번 바를 때 앞과 뒤를 나눠 두 번 한다
 * - 시간은 1초의 정수다. 날은 1970년부터의 번호로 세어 시간대와 일광절약시간이 들지 않는다. 일하는 시간만 이은 자(τ)에서 셈하고 날짜로 바꾼다
 * - 일의 양: 일의 수 N에 N·log N, 네 가지 차례 × (답 하나 + 공정마다 한 사람을 더한 것)
 */
export const STEPS = ['cut', 'edge', 'drill', 'build', 'pack', 'put'] as const;
export type Step = (typeof STEPS)[number];
/** 공정마다 시간을 매길 수 있는 것 */
export const RATES = { cut: ['part', 'sheet'], edge: ['part', 'm'], drill: ['part', 'hole', 'm'], build: ['part', 'unit'], pack: ['part', 'unit'], put: ['unit'] } as const satisfies Record<Step, readonly string[]>;
export type Rate = 'part' | 'sheet' | 'm' | 'hole' | 'unit' | 'm2';
/** 끼운 공정에 매길 수 있는 것(m2: 한 번 칠할 넓이) */
export const ADDED_RATES = ['part', 'm2', 'unit'] as const;
/** 그 바로 뒤에 끼울 수 있는 공정 */
export const AFTER = ['cut', 'edge', 'drill', 'build', 'pack'] as const;
export interface StepRule {
  /** 하지 않는 공정이면 false */
  on: boolean;
  /** 하나에 드는 시간(분). 넣지 않은 것은 없다 */
  rates: Partial<Record<Rate, number>>;
  /** 준비(분): 그 공정을 하는 날마다 자리마다 */
  setup: number;
  /** 한꺼번에 할 수 있는 자리 */
  seats: number;
  /** 다음 공정까지 기다릴 시간(시간): 풀이나 칠이 마르는 데 */
  wait: number;
}
/** 622차: 사이에 끼운 공정 */
export interface Added extends StepRule {
  /** 「x1」 꼴 */
  id: string;
  name: string;
  after: (typeof AFTER)[number];
  /** 되풀이하는 횟수(하도 한 번 · 상도 두 번이면 셋) */
  times: number;
  /** 칠하기에서 고른 부품만 */
  paint: boolean;
}
/** 날짜마다 다른 시간: 처음 날부터 끝 날까지 */
export type DayRule = readonly [from: number, to: number, hours: number];
export interface Shop {
  steps: Record<Step, StepRule>;
  added?: readonly Added[];
  /** 모두 몇 명인가. null이면 자리의 수대로 */
  people: number | null;
  /** 일을 시작하는 시각(자정에서 초)과 요일마다의 시간(일요일부터) */
  open: number;
  week: readonly number[];
  days: readonly DayRule[];
}
export interface LeadPart {
  /** 가구의 번호(units의 몇째). 어느 가구에도 들지 않으면 −1 */
  unit: number;
  /** 붙일 엣지의 길이와 팔 홈의 길이(mm), 구멍의 개수 */
  edge: number;
  run: number;
  holes: number;
  /** 구멍도 홈도 아닌 가공(네모 자리 · 장부)이 있다 */
  odd?: boolean;
  /** 622차: 한 번 칠할 넓이(mm²)와, 뒤집어 앞뒤를 칠하나. 칠하지 않으면 없다 */
  area?: number;
  flip?: boolean;
  /** 한 공정들(비트: STEPS의 차례, 그다음 끼운 공정의 차례) */
  done: number;
  /** 앉힌 원판(여러 현장이 나눠 쓸 수 있다). 앉히지 않았거나 각재면 없다 */
  sheet?: string;
  /** 각재: 원판에서 자르지 않는다 */
  bar?: boolean;
}
export interface LeadSite {
  parts: readonly LeadPart[];
  /** 가구의 수 */
  units: number;
  /** 약속한 날과 재료가 들어오는 날 */
  due?: number;
  ready?: number;
}
/** 셈하지 못하는 까닭: 시간을 넣지 않은 공정, 원판에 앉히지 않은 것, 일하는 날이 없음, 준비가 하루보다 김, 남은 것이 없음 */
export type Lack = { why: 'rate' | 'setup'; step: string } | { why: 'sheet' | 'closed' | 'none' };

/** 622차: 차례대로 놓은 공정 하나. key: STEPS의 이름이나 끼운 공정의 id, bit: 한 것을 적는 비트, whole: 가구마다 하나 */
export interface Slot {
  key: string;
  rule: StepRule;
  rates: readonly Rate[];
  bit: number;
  whole: boolean;
  added?: Added;
}
export function slotsOf({ steps, added = [] }: Pick<Shop, 'steps' | 'added'>): Slot[] {
  return STEPS.flatMap((s, k): Slot[] => [{ key: s, rule: steps[s], rates: RATES[s], bit: k, whole: k > 2 }, ...added.flatMap((x, i): Slot[] => (x.after === s ? [{ key: x.id, rule: x, rates: ADDED_RATES, bit: STEPS.length + i, whole: k > 2, added: x }] : []))]);
}

export const DAY = 86400;
export const dayOf = (y: number, m: number, d: number): number => Math.round(Date.UTC(y, m - 1, d) / 864e5);
/** 「2027-01-31」 → 날의 번호. 없는 날이면 null */
export function readDay(s: string): number | null {
  const [, y, m, d] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s) ?? [];
  if (!y) return null;
  const v = dayOf(Number(y), Number(m), Number(d));
  return dayText(v) === s ? v : null;
}
export const dayText = (v: number): string => new Date(v * 864e5).toISOString().slice(0, 10);
/** 일요일이 0. 1970-01-01은 목요일이다 */
export const weekday = (v: number): number => (((v + 4) % 7) + 7) % 7;
/** 그날 일하는 시간(초). 뒤에 적은 것이 먼저다 */
export function hoursOn(shop: Pick<Shop, 'week' | 'days'>, day: number): number {
  let h = shop.week[weekday(day)]!;
  for (const [from, to, own] of shop.days) if (day >= from && day <= to) h = own;
  return Math.round(3600 * h);
}
/** 일하는 시간만 이은 자. from: 시작하는 날, late: 그날 이미 지난 시간(초, 일을 시작하는 시각부터) */
export class Clock {
  /** 날마다의 처음(τ). ends[k]는 k째 날의 끝이다 */
  private readonly ends: number[] = [];
  readonly late: number;
  constructor(private readonly shop: Shop, readonly from: number, late = 0) { this.late = Math.min(late, hoursOn(shop, from)); }
  private end(k: number): number {
    const { ends } = this;
    while (ends.length <= k) { const i = ends.length; ends.push((ends[i - 1] ?? 0) + hoursOn(this.shop, this.from + i) - (i ? 0 : this.late)); }
    return ends[k]!;
  }
  startOf(k: number): number { return k > 0 ? this.end(k - 1) : 0; }
  endOf(k: number): number { return this.end(k); }
  /** τ가 든 날. done: 끝난 때면 그때까지의 날이다(저녁에 딱 맞춰 끝난 것은 그날) */
  dayAt(t: number, done = false): number {
    let hi = 1;
    while (done ? this.end(hi) < t : this.end(hi) <= t) hi *= 2;
    let lo = -1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (done ? this.end(mid) >= t : this.end(mid) > t) hi = mid; else lo = mid; }
    return hi;
  }
  /** 끝난 때의 시계(1970년부터의 초) */
  wall(t: number): number { const k = this.dayAt(t, true); return (this.from + k) * DAY + this.shop.open + (k ? 0 : this.late) + t - this.startOf(k); }
  /** 그 시계부터 일할 수 있는 가장 이른 τ */
  since(wall: number): number {
    const k = Math.floor((wall - this.shop.open) / DAY) - this.from;
    if (k < 0) return 0;
    const gone = wall - (this.from + k) * DAY - this.shop.open - (k ? 0 : this.late);
    return Math.min(this.startOf(k) + Math.max(0, gone), this.end(k));
  }
}

/** 일 하나. step이 −1이면 앞의 것이 모두 끝났다는 표시일 뿐이다 */
export interface Task {
  step: number;
  site: number;
  secs: number;
  /** 든 부품: [현장, 몇째] */
  parts: readonly (readonly [site: number, part: number])[];
  unit: number;
  sheet?: string;
  need: number;
  next: number[];
  /** 이 τ의 날 전에는 시작하지 못한다(재료가 들어오는 날) */
  since?: number;
}
const has = (done: number, k: number): boolean => !!(done & (1 << k));
/** factor: 공정마다 실제로 걸린 만큼 늘리는 곱 */
export function tasksOf(sites: readonly LeadSite[], shop: Shop, factor: Partial<Record<string, number>> = {}): { tasks: Task[]; lack: Lack[] } {
  const tasks: Task[] = [];
  const lack: Lack[] = [];
  const miss = (x: Lack): void => { if (!lack.some((y) => y.why === x.why && ('step' in y ? y.step : '') === ('step' in x ? x.step : ''))) lack.push(x); };
  const slots = slotsOf(shop);
  const rule = STEPS.map((s) => shop.steps[s]);
  /** STEPS의 차례 → 끼운 것까지의 차례 */
  const seat = STEPS.map((s) => slots.findIndex((x) => x.key === s));
  const extras = STEPS.map((s) => slots.flatMap((x, k) => (x.added?.after === s && x.rule.on ? [k] : [])));
  const time = (at: number, n: Partial<Record<Rate, number>>): number => {
    const { key, rule: { rates }, rates: able } = slots[at]!;
    const known = able.filter((r) => rates[r] !== undefined);
    if (!known.length) miss({ why: 'rate', step: key });
    return Math.round(60 * (factor[key] ?? 1) * known.reduce((s, r) => s + rates[r]! * (n[r] ?? 0), 0));
  };
  const add = (x: Omit<Task, 'need' | 'next'>, from: readonly number[]): number => {
    const id = tasks.push({ ...x, need: 0, next: [] }) - 1;
    for (const p of new Set(from)) { tasks[p]!.next.push(id); tasks[id]!.need++; }
    return id;
  };
  // 원판마다: 모든 현장의 것
  const sheets = new Map<string, { all: number; left: [number, number][] }>();
  sites.forEach(({ parts }, s) => parts.forEach((p, i) => { if (p.sheet === undefined) return; const x = sheets.get(p.sheet) ?? { all: 0, left: [] }; sheets.set(p.sheet, x); x.all++; if (!has(p.done, 0)) x.left.push([s, i]); }));
  const cutBy = new Map<string, number>();
  sites.forEach((site, s) => {
    const { parts, units, ready } = site;
    const last = parts.map((): number => -1);
    const wait = (i: number): number[] => (last[i]! < 0 ? [] : [last[i]!]);
    /** 그 공정 바로 뒤에 끼운 것들을 부품 하나에 */
    const between = (p: LeadPart, i: number, after: number): void => {
      for (const at of extras[after]!) {
        const { added, bit } = slots[at]!;
        if (has(p.done, bit) || (added!.paint && !(p.area! > 0))) continue;
        const turns = added!.paint && p.flip ? 2 : 1;
        for (let k = added!.times * turns; k > 0; k--) last[i] = add({ step: at, site: s, secs: time(at, { part: 1 / turns, m2: (p.area ?? 0) / 1e6 / turns }), parts: [[s, i]], unit: p.unit }, wait(i));
      }
    };
    parts.forEach((p, i) => {
      if (rule[0]!.on && !has(p.done, 0)) {
        const sheet = p.sheet === undefined ? undefined : sheets.get(p.sheet)!;
        if (sheet) {
          let id = cutBy.get(p.sheet!);
          if (id === undefined) {
            const since = sheet.left.reduce((m, [q]) => Math.max(m, sites[q]!.ready ?? -Infinity), -Infinity);
            cutBy.set(p.sheet!, (id = add({ step: seat[0]!, site: s, secs: time(seat[0]!, { part: sheet.left.length, sheet: sheet.left.length / sheet.all }), parts: sheet.left, unit: -1, sheet: p.sheet!, ...(Number.isFinite(since) ? { since } : {}) }, [])));
          }
          last[i] = id;
        } else {
          if (!p.bar && rule[0]!.rates.sheet) miss({ why: 'sheet' });
          last[i] = add({ step: seat[0]!, site: s, secs: time(seat[0]!, { part: 1 }), parts: [[s, i]], unit: p.unit, ...(ready === undefined ? {} : { since: ready }) }, []);
        }
      }
      between(p, i, 0);
      if (rule[1]!.on && p.edge > 0 && !has(p.done, 1)) last[i] = add({ step: seat[1]!, site: s, secs: time(seat[1]!, { part: 1, m: p.edge / 1000 }), parts: [[s, i]], unit: p.unit }, wait(i));
      between(p, i, 1);
      if (rule[2]!.on && (p.holes > 0 || p.run > 0 || p.odd) && !has(p.done, 2)) last[i] = add({ step: seat[2]!, site: s, secs: time(seat[2]!, { part: 1, hole: p.holes, m: p.run / 1000 }), parts: [[s, i]], unit: p.unit }, wait(i));
      between(p, i, 2);
    });
    const by: number[][] = Array.from({ length: units + 1 }, () => []);
    parts.forEach((p, i) => by[p.unit < 0 ? units : p.unit]!.push(i));
    const packed: number[] = [];
    const lefts: number[] = [];
    by.forEach((own, u) => {
      const unit = u < units ? u : -1;
      const all = own.map((i): [number, number] => [s, i]);
      let from = own.flatMap(wait);
      const raw = all.filter(([, i]) => !has(parts[i]!.done, 3));
      if (unit >= 0 && rule[3]!.on && raw.length) from = [add({ step: seat[3]!, site: s, secs: time(seat[3]!, { part: raw.length, unit: raw.length / own.length }), parts: raw, unit }, from)];
      const over = (after: number): void => {
        for (const at of extras[after]!) {
          const { added, bit } = slots[at]!;
          const able = all.filter(([, i]) => !added!.paint || parts[i]!.area! > 0);
          const left = able.filter(([, i]) => !has(parts[i]!.done, bit));
          if (left.length) for (let k = added!.times; k > 0; k--) from = [add({ step: at, site: s, secs: time(at, { part: left.length, m2: left.reduce((n, [, i]) => n + (parts[i]!.area ?? 0), 0) / 1e6, unit: unit < 0 ? 0 : left.length / able.length }), parts: left, unit }, from)];
        }
      };
      over(3);
      const bare = all.filter(([, i]) => !has(parts[i]!.done, 4));
      if (rule[4]!.on && bare.length) from = [add({ step: seat[4]!, site: s, secs: time(seat[4]!, { part: bare.length, unit: unit < 0 ? 0 : bare.length / own.length }), parts: bare, unit }, from)];
      over(4);
      for (const id of from) packed.push(id);
      if (unit >= 0 && rule[5]!.on && all.some(([, i]) => !has(parts[i]!.done, 5))) lefts.push(u);
    });
    if (lefts.length) {
      const gate = packed.length ? [add({ step: -1, site: s, secs: 0, parts: [], unit: -1 }, packed)] : [];
      for (const u of lefts) { const own = by[u]!.map((i): [number, number] => [s, i]).filter(([, i]) => !has(parts[i]!.done, 5)); add({ step: seat[5]!, site: s, secs: time(seat[5]!, { unit: own.length / by[u]!.length }), parts: own, unit: u }, gate); }
    }
  });
  if (!tasks.some((x) => x.step >= 0)) lack.push({ why: 'none' });
  const longest = [0, 1, 2, 3, 4, 5, 6].reduce((m, d) => Math.max(m, Math.round(3600 * shop.week[d]!)), 0);
  if (!longest) lack.push({ why: 'closed' });
  else slots.forEach(({ key, rule: { setup } }, k) => { if (tasks.some((x) => x.step === k) && Math.round(60 * setup) >= longest) lack.push({ why: 'setup', step: key }); });
  return { tasks, lack };
}

/** 앞에 둘 것이 위에 오는 더미 */
class Heap<T> {
  private readonly l: T[] = [];
  constructor(private readonly before: (a: T, b: T) => boolean) {}
  get size(): number { return this.l.length; }
  get top(): T | undefined { return this.l[0]; }
  push(x: T): void {
    const { l, before } = this;
    let k = l.push(x) - 1;
    while (k) { const up = (k - 1) >> 1; if (!before(x, l[up]!)) break; l[k] = l[up]!; k = up; }
    l[k] = x;
  }
  pop(): T | undefined {
    const { l, before } = this;
    const out = l[0];
    const x = l.pop();
    if (!l.length || x === undefined) return out;
    let k = 0;
    for (;;) { let c = 2 * k + 1; if (c >= l.length) break; if (c + 1 < l.length && before(l[c + 1]!, l[c]!)) c++; if (!before(l[c]!, x)) break; l[k] = l[c]!; k = c; }
    l[k] = x;
    return out;
  }
}
/** 한 일을 한 날의 토막: 몇째 날의, τ로 언제부터 언제까지, 몇째 자리에서 */
export interface Bit {
  task: number;
  day: number;
  from: number;
  to: number;
  seat: number;
  /** 준비 */
  setup?: true;
}
export interface Run {
  bits: Bit[];
  /** 현장마다 다 되는 때(τ). 할 것이 없으면 −1 */
  ends: number[];
  /** 일마다 끝나는 때(τ) */
  done: Float64Array;
}
/** rank: 현장마다의 차례(작은 것부터), key: 같은 현장에서 일마다의 차례(작은 것부터, 같으면 적힌 차례) */
export function* runOf(tasks: readonly Task[], shop: Shop, clock: Clock, rank: readonly number[], key: readonly number[], sites: number): Generator<void, Run> {
  const rule = slotsOf(shop).map(({ rule: r }) => ({ ...r, setup: Math.round(60 * r.setup), wait: Math.round(3600 * r.wait) }));
  /** 원판 한 장에 여러 현장이 들었으면 가장 앞선 현장의 것이다 */
  const front = tasks.map((x) => x.parts.reduce((m, [s]) => Math.min(m, rank[s]!), rank[x.site]!));
  const ready = rule.map(() => new Heap<number>((a, b) => (front[a]! - front[b]! || key[a]! - key[b]! || a - b) < 0));
  const seats = rule.map((r) => Array.from({ length: r.seats }, () => ({ day: -1, busy: false })));
  const events = new Heap<{ t: number; go: number; end: boolean; seat: number }>((a, b) => a.t < b.t);
  const need = tasks.map((x) => x.need);
  const out: Run = { bits: [], ends: Array<number>(sites).fill(-1), done: new Float64Array(tasks.length) };
  let free = shop.people ?? Infinity;
  /** 일마다 앞의 것이 모두 끝나고 저마다 마르는 시계. 0분인 일은 밤에도 그때 끝난 것이다 */
  const clear = Float64Array.from(tasks, (x) => (x.since ?? clock.from) * DAY + shop.open + (x.since === undefined ? clock.late : 0));
  const finish = (i: number, t: number, wall: number): void => {
    const x = tasks[i]!;
    out.done[i] = t;
    for (const [s] of x.parts) out.ends[s] = Math.max(out.ends[s]!, t);
    const dry = wall + (x.step < 0 ? 0 : rule[x.step]!.wait);
    for (const n of x.next) {
      clear[n] = Math.max(clear[n]!, dry);
      if (!--need[n]!) events.push({ t: Math.max(t, clock.since(clear[n]!)), go: n, end: false, seat: -1 });
    }
  };
  tasks.forEach((x, i) => { if (!x.need) events.push({ t: clock.since(clear[i]!), go: i, end: false, seat: -1 }); });
  let [t, count, wake] = [0, 0, -1];
  while (events.size) {
    t = events.top!.t;
    while (events.size && events.top!.t <= t) {
      const e = events.pop()!;
      if (e.go < 0) continue;
      if (e.end) { seats[tasks[e.go]!.step]![e.seat]!.busy = false; free++; finish(e.go, t, clock.wall(t)); }
      else if (!tasks[e.go]!.secs) finish(e.go, t, clear[e.go]!);
      else ready[tasks[e.go]!.step]!.push(e.go);
    }
    const day = clock.dayAt(t);
    const room = clock.endOf(day) - t;
    while (free > 0) {
      let [best, seat] = [-1, -1];
      for (let k = 0; k < ready.length; k++) {
        const top = ready[k]!.top;
        if (top === undefined || (best >= 0 && (front[top]! - front[ready[best]!.top!]! || key[top]! - key[ready[best]!.top!]!) >= 0)) continue;
        // 오늘 준비를 마친 자리부터
        let own = -1;
        seats[k]!.forEach((x, i) => { if (!x.busy && (own < 0 || (x.day === day && seats[k]![own]!.day !== day))) own = i; });
        if (own < 0) continue;
        if (seats[k]![own]!.day !== day && room <= rule[k]!.setup) { const to = clock.endOf(day); if (wake !== to) events.push({ t: (wake = to), go: -1, end: false, seat: -1 }); continue; }
        [best, seat] = [k, own];
      }
      if (best < 0) break;
      const i = ready[best]!.pop()!;
      const chair = seats[best]![seat]!;
      const { setup } = rule[best]!;
      chair.busy = true;
      free--;
      let [pos, left] = [t, tasks[i]!.secs];
      while (left > 0) {
        const d = clock.dayAt(pos);
        const end = clock.endOf(d);
        if (chair.day !== d && setup) {
          if (end - pos <= setup) { pos = end; continue; }
          out.bits.push({ task: i, day: d, from: pos, to: pos + setup, seat, setup: true });
          pos += setup;
        }
        chair.day = d;
        const to = Math.min(end, pos + left);
        out.bits.push({ task: i, day: d, from: pos, to, seat });
        left -= to - pos;
        pos = to;
      }
      events.push({ t: pos, go: i, end: true, seat });
      if (++count % 2000 === 0) yield;
    }
  }
  return out;
}

export interface Lead {
  tasks: Task[];
  clock: Clock;
  run: Run;
  /** 현장마다 다 되는 날(할 것이 없으면 null)과, 약속한 날에 늦는 날 수(약속이 없으면 0) */
  days: (number | null)[];
  late: number[];
  /** 공정마다 드는 시간(초, 준비 빼고) */
  load: number[];
  /** 공정마다 자리와 사람을 하나 더하면 당겨지는 일하는 시간(초)과 날 수(모든 현장이 끝나는 날) */
  more?: { secs: number; days: number }[];
}
/** 끝나는 날들로 견줄 것: 늦는 현장의 수 · 늦는 날의 합 · 모두 끝나는 때 · 저마다 끝나는 때의 합 */
const scoreOf = (run: Run, days: readonly (number | null)[], sites: readonly LeadSite[]): number[] => { const late = lateOf(days, sites); return [late.filter((v) => v > 0).length, late.reduce((a, b) => a + b, 0), run.ends.reduce((m, v) => Math.max(m, v), 0), run.ends.reduce((a, b) => a + b, 0)]; };
const lateOf = (days: readonly (number | null)[], sites: readonly LeadSite[]): number[] => days.map((d, i) => { const { due } = sites[i]!; return d === null || due === undefined ? 0 : Math.max(0, d - due); });
const lower = (a: readonly number[], b: readonly number[]): boolean => { const k = a.findIndex((v, i) => v !== b[i]); return k >= 0 && a[k]! < b[k]!; };
/** 약속한 날이 급한 것부터(없는 것은 끝에, 같으면 받은 차례)와 받은 차례대로 */
export const rankOf = (sites: readonly Pick<LeadSite, 'due'>[], how: 'due' | 'queue'): number[] => { const l = sites.map((x, i) => ({ i, due: how === 'due' ? (x.due ?? Infinity) : 0 })).sort((a, b) => (a.due === b.due ? a.i - b.i : a.due < b.due ? -1 : 1)); const out = sites.map(() => 0); l.forEach((x, k) => { out[x.i] = k; }); return out; };

/** 네 가지로 놓아 보고 나은 것: 뒤 공정부터, 앞 공정부터, 일이 많은 공정부터, 그 뒤에 남은 일이 긴 것부터 */
export function* planOf(tasks: Task[], sites: readonly LeadSite[], shop: Shop, clock: Clock, rank: readonly number[]): Generator<void, Lead> {
  const slots = slotsOf(shop);
  const load = slots.map((_, k) => tasks.reduce((s, x) => (x.step === k ? s + x.secs : s), 0));
  const heavy = slots.map(({ rule }, k) => ({ k, v: load[k]! / rule.seats })).sort((a, b) => b.v - a.v || b.k - a.k);
  // 앞의 일이 늘 먼저 적혀 있으므로 뒤에서부터 한 번 훑는다
  const tail = tasks.map((x) => x.secs);
  for (let i = tasks.length - 1; i >= 0; i--) tail[i]! += tasks[i]!.next.reduce((m, n) => Math.max(m, tail[n]!), 0);
  const by = (of: (step: number) => number): number[] => tasks.map((x) => of(x.step));
  const ways = [by((k) => 0 - k), by((k) => k), by((k) => heavy.findIndex((x) => x.k === k)), tail.map((v) => 0 - v)];
  let best: Lead | null = null;
  let top: number[] = [];
  // 사람이 넉넉하면 공정끼리 다투지 않아 앞의 셋이 같다
  for (const way of shop.people === null || shop.people >= slots.reduce((s, { rule }) => s + (rule.on ? rule.seats : 0), 0) ? [ways[0]!, ways[3]!] : ways) {
    const run = yield* runOf(tasks, shop, clock, rank, way, sites.length);
    const days = run.ends.map((t) => (t >= 0 ? clock.from + clock.dayAt(t, true) : null));
    const score = scoreOf(run, days, sites);
    if (!best || lower(score, top)) [best, top] = [{ tasks, clock, run, days, late: lateOf(days, sites), load }, score];
    yield;
  }
  return best!;
}
export interface LeadAsk {
  sites: readonly LeadSite[];
  shop: Shop;
  factor?: Partial<Record<string, number>>;
  from: number;
  /** 그날 이미 지난 시간(초, 일을 시작하는 시각부터) */
  late?: number;
  how: 'due' | 'queue';
}
export function* leadOf({ sites, shop, factor, from, late = 0, how }: LeadAsk): Generator<void, { lead: Lead } | { lack: Lack[] }> {
  const { tasks, lack } = tasksOf(sites, shop, factor);
  if (lack.length) return { lack };
  const clock = new Clock(shop, from, late);
  const rank = rankOf(sites, how);
  const lead = yield* planOf(tasks, sites, shop, clock, rank);
  // 자리 하나를 더 두면(사람도 하나 더): 더한 자리를 비워 둘 수도 있으므로 늦어지지는 않는다
  const end = (x: Lead): number => x.run.ends.reduce((m, v) => Math.max(m, v), 0);
  const last = (x: Lead): number => x.days.reduce<number>((m, v) => Math.max(m, v ?? 0), 0);
  lead.more = [];
  for (const [k, { key, rule, added }] of slotsOf(shop).entries()) {
    if (!lead.load[k]) { lead.more.push({ secs: 0, days: 0 }); continue; }
    const wide: Shop = { ...shop, people: shop.people === null ? null : shop.people + 1, ...(added ? { added: shop.added!.map((x) => (x.id === key ? { ...x, seats: rule.seats + 1 } : x)) } : { steps: { ...shop.steps, [key]: { ...rule, seats: rule.seats + 1 } } }) };
    const got = yield* planOf(tasks, sites, wide, clock, rank);
    lead.more.push({ secs: Math.max(0, end(lead) - end(got)), days: Math.max(0, last(lead) - last(got)) });
  }
  return { lead };
}
/** 늦추는 공정: 한 사람을 더하면 가장 많이 당겨지는 것. 어느 것도 당겨지지 않으면 −1 */
export const slowest = ({ more = [], load }: Pick<Lead, 'more' | 'load'>): number => more.reduce((m, x, k) => (x.secs > (m < 0 ? 0 : more[m]!.secs) || (m >= 0 && x.secs === more[m]!.secs && x.secs > 0 && load[k]! > load[m]!) ? k : m), -1);

/** 약속한 날에 모두 맞추려면 늦어도 언제 시작하나. 하루 온전히 일하는 날부터 센다. MOST일 안에 없으면 null */
const MOST = 1500;
export function* latestOf({ sites, shop, factor, how }: Omit<LeadAsk, 'from' | 'late'>): Generator<void, number | null> {
  const { tasks, lack } = tasksOf(sites, shop, factor);
  const busy = new Set(tasks.flatMap((x) => (x.step < 0 ? [] : x.parts.map(([s]) => s))));
  const dues = sites.flatMap((x, i) => (busy.has(i) ? (x.due ?? []) : []));
  if (lack.length || !dues.length) return null;
  const rank = rankOf(sites, how);
  const [first, last] = [dues.reduce((a, b) => Math.min(a, b)), dues.reduce((a, b) => Math.max(a, b))];
  // 이보다 짧을 수는 없다: 공정마다 그 자리들이 쉬지 않고 해도 드는 시간. 약속이 있는 현장의 것만
  const held = tasks.filter((x) => x.step >= 0 && x.parts.every(([s]) => sites[s]!.due !== undefined));
  const least = slotsOf(shop).reduce((m, { rule }, k) => Math.max(m, held.reduce((n, x) => (x.step === k ? n + x.secs : n), 0) / rule.seats), 0);
  let [day, room] = [last, 0];
  while (last - day < MOST && (room += hoursOn(shop, day)) < least) day--;
  day = Math.min(day, first);
  for (; first - day < MOST; day--) {
    if (!hoursOn(shop, day)) continue;
    const { late } = yield* planOf(tasks, sites, shop, new Clock(shop, day), rank);
    if (late.every((v) => !v)) return day;
    yield;
  }
  return null;
}
