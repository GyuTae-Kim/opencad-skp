/**
 * 620차: 공정 시간과 납기(leadview.ts)에 넣은 것의 기억(DOM 없음). 공정마다의 시간과 자리, 사람 수, 일하는 시간과 쉬는 날, 실제로 걸린 시간은 작업장의 것이라 이 브라우저 localStorage의 한 열쇠에 두고 어디서나 쓴다. 약속한 날과 재료가 들어오는 날, 시작하는 날은 파일이나 모음의 것이다(keep.ts · pool.ts).
 *
 * - 처음 값은 자리 하나, 준비와 마르는 시간 0, 월~금 8시간뿐이다. 공정의 시간은 비어 있다: 앱이 짐작하지 않는다. 8시간은 앱이 정한 것이라 화면에 그렇게 적는다
 * - 실제로 걸린 시간은 어림과 걸린 것의 짝으로만 둔다. 파일이나 고객의 이름은 두지 않는다. 공정마다 새것 RUNS개까지
 * - 622차: 사이에 끼운 공정도 여기 둔다. 이름은 사람이 적은 것이다
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
import { isDay } from './leaddates';
import { type Added, ADDED_RATES, AFTER, type DayRule, RATES, type Rate, type Shop, type Step, type StepRule, STEPS } from './leadjob';

export const LEAD_KEY = 'opencad-skp.leadtime';
export const RUNS = 10;
/** 칸마다의 한계: 하나에 드는 분, 준비(분), 자리와 사람의 수, 마르는 시간, 날짜마다의 줄과 그 길이(날) */
export const MOST = { rate: 1e5, setup: 1440, seats: 99, wait: 2000, days: 100, span: 366, added: 12, times: 20, name: 40 } as const;
/** 실제로 걸린 것 하나: 적은 날, 어림과 걸린 시간(초) */
export type Taken = readonly [day: number, est: number, act: number];
export interface LeadBook {
  shop: Shop;
  taken: Record<Step, Taken[]>;
  /** 실제로 걸린 만큼 늘리거나 줄여 어림한다 */
  learn: boolean;
}
export const freshRule = (): StepRule => ({ on: true, rates: {}, setup: 0, seats: 1, wait: 0 });
const each = <T>(make: (s: Step) => T): Record<Step, T> => Object.fromEntries(STEPS.map((s) => [s, make(s)])) as Record<Step, T>;
export const freshBook = (): LeadBook => ({ shop: { steps: each(freshRule), people: null, open: 9 * 3600, week: [0, 8, 8, 8, 8, 8, 0], days: [] }, taken: each(() => []), learn: true });
/** 저장이 막혔을 때 이 창의 것 */
let session: LeadBook | null = null;
/** 처음으로(시험) */
export const resetLead = (): void => void (session = null);

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const within = (v: unknown, least: number, most: number, whole = false): v is number => typeof v === 'number' && Number.isFinite(v) && v >= least && v <= most && (!whole || Number.isInteger(v));
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(LEAD_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
function read(e: Obj): LeadBook {
  const out = freshBook();
  const steps = obj(e.s) ?? {};
  const ruleOf = (x: Obj | null, able: readonly Rate[]): StepRule => {
    if (!x) return freshRule();
    const rates: StepRule['rates'] = {};
    for (const r of able) { const v = obj(x.r)?.[r]; if (within(v, 0, MOST.rate)) rates[r] = v; }
    return { on: x.o !== false, rates, setup: within(x.p, 0, MOST.setup) ? x.p : 0, seats: within(x.n, 1, MOST.seats, true) ? x.n : 1, wait: within(x.w, 0, MOST.wait) ? x.w : 0 };
  };
  const rule = (s: Step): StepRule => ruleOf(obj(steps[s]), RATES[s]);
  const added = list(e.a).flatMap((v): Added[] => {
    const x = obj(v);
    const after = AFTER.find((s) => s === x?.f);
    return x && after && typeof x.i === 'string' && /^x\d{1,6}$/.test(x.i) && typeof x.m === 'string' ? [{ ...ruleOf(x, ADDED_RATES), id: x.i, name: x.m.slice(0, MOST.name), after, times: within(x.t, 1, MOST.times, true) ? x.t : 1, paint: x.c === true }] : [];
  }).filter((x, i, l) => l.findIndex((y) => y.id === x.id) === i).slice(0, MOST.added);
  const week = list(e.w);
  const days = list(e.d).flatMap((x): DayRule[] => { const [a, b, h] = list(x); return isDay(a) && isDay(b) && b >= a && b - a < MOST.span && within(h, 0, 24) ? [[a, b, h]] : []; }).slice(0, MOST.days);
  const past = obj(e.t) ?? {};
  return {
    shop: {
      steps: each(rule), ...(added.length ? { added } : {}), people: within(e.n, 1, MOST.seats, true) ? e.n : null, open: within(e.o, 0, 86340, true) ? e.o : out.shop.open,
      week: week.length === 7 && week.every((h) => within(h, 0, 24)) ? (week as number[]) : out.shop.week, days,
    },
    taken: each((s) => list(past[s]).flatMap((x): Taken[] => { const [day, est, act] = list(x); return isDay(day) && within(est, 1, 1e9) && within(act, 1, 1e9) ? [[day, est, act]] : []; }).slice(-RUNS)),
    learn: e.l !== false,
  };
}
const packRule = ({ on, rates, setup, seats, wait }: StepRule): Obj => ({ r: rates, ...(on ? {} : { o: false }), ...(setup ? { p: setup } : {}), ...(seats > 1 ? { n: seats } : {}), ...(wait ? { w: wait } : {}) });
const pack = ({ shop, taken, learn }: LeadBook): Obj => ({
  s: each((s) => packRule(shop.steps[s])), a: (shop.added ?? []).map((x) => ({ i: x.id, m: x.name, f: x.after, t: x.times, ...(x.paint ? { c: true } : {}), ...packRule(x) })),
  n: shop.people, o: shop.open, w: shop.week, d: shop.days, t: Object.fromEntries(STEPS.flatMap((s) => (taken[s].length ? [[s, taken[s].slice(-RUNS)]] : []))), l: learn,
});
export const loadLead = (storage: Pick<Storage, 'getItem'> | null): LeadBook => (session ? read(pack(session)) : read(stored(storage) ?? {}));
/** 고친다. 저장하지 못했으면 false */
export function editLead(storage: Storage | null, edit: (book: LeadBook) => void): boolean {
  const all = stored(storage);
  const book = loadLead(storage);
  edit(book);
  session = book;
  if (!storage || !all) return false;
  try {
    storage.setItem(LEAD_KEY, JSON.stringify({ ...all, v: 1, ...pack(book) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}
/** 공정마다 걸린 것 ÷ 어림. 적은 것이 없으면 없다 */
export const factorsOf = ({ taken, learn }: Pick<LeadBook, 'taken' | 'learn'>): Partial<Record<Step, number>> => (learn ? Object.fromEntries(STEPS.flatMap((s) => { const [est, act] = taken[s].reduce(([a, b], [, x, y]) => [a + x, b + y], [0, 0]); return est ? [[s, act / est]] : []; })) : {});
