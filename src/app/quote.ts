/**
 * 605차: 고객에게 줄 견적서(quoteview.ts)의 셈(DOM 없음) — 가구 한 줄의 단가를 재료비에 품과 이윤을 얹어 내거나 사람이 적은 값으로 두고, 더하는 줄과 부가세까지 더한다. 앞 견적과 달라진 것도 여기서 낸다.
 *
 * - 비율과 품값은 앱이 정하지 않는다. 비어 있으면 0이고, 부가세를 넣기로 했는데 비율이 없으면 부르는 쪽이 인쇄를 막는다
 * - 하나의 값 = (재료비 ÷ 개수 + 시간 × 품값) × (1 + 이윤). 이윤은 원가에 얹는 비율이다. 부가세를 넣은 값으로 적기로 했으면 거기에 × (1 + 세율).
 *   여기까지는 분수로 셈하고 마지막에 한 번만 끝수를 처리한다. 금액 = 끝수를 처리한 값 × 개수이고 합계는 줄의 합이다: 종이의 수를 손으로 곱하고 더한 것과 같다
 * - 사람이 적은 값은 끝수를 처리하지 않는다. 비율로 적은 줄(할인 5%)은 가구의 합에 대한 것이고, 그 크기에 같은 끝수를 쓴다
 * - 부가세 별도: 합계의 비율을 가장 작은 단위에서 반올림해 더한다. 포함: 합계에서 공급가액을 반올림해 내고 나머지가 부가세다. 둘을 더하면 늘 합계다
 * - 앞 견적과는 가구 번호로 견준다. 하나만 고쳐 묶음이 갈라져도 그 번호의 것끼리다
 */
import { type Currency, amountOf, digitsOf, isPrice } from './money';

export const TAXES = { none: '적지 않음', added: '별도', within: '포함' } as const;
export type Tax = keyof typeof TAXES;
export const ROUNDS = { near: '반올림', up: '올림', down: '버림' } as const;
export type Round = keyof typeof ROUNDS;
/** 끝수를 처리할 단위: 통화의 가장 작은 단위의 몇 배 */
export const STEPS = [1, 10, 100, 1000, 10_000] as const;
export type Step = (typeof STEPS)[number];
/** 값과 비율은 저장한 글의 꼴이다(money.ts isPrice). 빈 글은 넣지 않은 것 */
export interface Rules {
  wage: string;
  gain: string;
  tax: Tax;
  rate: string;
  step: Step;
  round: Round;
}
export const FIRST_RULES: Rules = { wage: '', gain: '', tax: 'none', rate: '', step: 1, round: 'near' };
/** 가구 한 줄에 넣은 것 */
export interface Ask {
  count: number;
  /** 그 가구 모두의 재료비(가장 작은 단위). 셈하지 못했으면 null */
  cost: bigint | null;
  /** 하나를 만드는 시간 */
  hours: string;
  /** 이 가구만의 이윤. 빈 글이면 모두의 것 */
  gain: string;
  /** 직접 적은 하나의 값. null이면 재료비에서 낸다 */
  typed: string | null;
}
/** 더하는 줄: 수량(소수 둘째 자리까지, 빈 글은 1), 값(빈 글은 별도), 가구 합의 비율인가 */
export interface Extra {
  name: string;
  n: string;
  per: string;
  price: string;
  part: boolean;
}
export interface Quoted {
  /** 하나의 값과 금액. 값이 없으면 null */
  lines: { one: bigint | null; amount: bigint | null }[];
  extras: { one: bigint | null; amount: bigint | null }[];
  /** 가구의 합과 모두의 합 */
  goods: bigint;
  sum: bigint;
  /** 공급가액과 부가세(적지 않으면 0), 합계 */
  net: bigint;
  tax: bigint;
  total: bigint;
}

const E4 = 10_000n;
const E6 = 1_000_000n;
const abs = (v: bigint): bigint => (v < 0n ? -v : v);
/** 글 → 만 배의 정수 */
export const scaled = (s: string): bigint => {
  const [, sign, whole, part = ''] = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s || '0')!;
  const v = BigInt(whole!) * E4 + BigInt(part.padEnd(4, '0'));
  return sign ? -v : v;
};
/** n ÷ d를 step의 배수로. 음수는 그 크기에 */
export function rounded(n: bigint, d: bigint, step: Step, how: Round): bigint {
  const [v, by] = [abs(n), d * BigInt(step)];
  const k = how === 'down' ? v / by : how === 'up' ? (v + by - 1n) / by : (2n * v + by) / (2n * by);
  return (n < 0n ? -k : k) * BigInt(step);
}
/** 품: 시간 × 품값을 가장 작은 단위의 몇 / 1억으로 */
const labor = (hours: string, wage: string, currency: Currency): bigint => scaled(hours) * scaled(wage) * 10n ** BigInt(digitsOf(currency));
const E8 = E4 * E4;

export function priceOf(a: Ask, r: Rules, currency: Currency): bigint | null {
  if (a.typed !== null) return a.typed ? amountOf(a.typed, 1, 1, currency) : null;
  if (a.cost === null) return null;
  const n = a.cost * E8 + BigInt(a.count) * labor(a.hours, r.wage, currency);
  const grown = n * (E6 + scaled(a.gain || r.gain));
  const d = BigInt(a.count) * E8 * E6;
  return r.tax === 'within' ? rounded(grown * (E6 + scaled(r.rate)), d * E6, r.step, r.round) : rounded(grown, d, r.step, r.round);
}
/** 수량의 글 → 0.01로 센 정수 */
const hundredths = (s: string): number => Number(scaled(s || '1') / 100n);

export function quoted(asks: readonly Ask[], extras: readonly Extra[], r: Rules, currency: Currency): Quoted {
  const lines = asks.map((a) => { const one = priceOf(a, r, currency); return { one, amount: one === null ? null : one * BigInt(a.count) }; });
  const goods = lines.reduce((s, x) => s + (x.amount ?? 0n), 0n);
  const more = extras.map((x): Quoted['extras'][number] => {
    if (!x.price) return { one: null, amount: null };
    if (x.part) return { one: null, amount: rounded(goods * scaled(x.price), E6, r.step, r.round) };
    return { one: amountOf(x.price, 1, 1, currency), amount: amountOf(x.price, hundredths(x.n), 100, currency) };
  });
  const sum = more.reduce((s, x) => s + (x.amount ?? 0n), goods);
  const rate = r.tax === 'none' ? 0n : scaled(r.rate);
  const net = r.tax === 'within' ? rounded(sum * E6, E6 + rate, 1, 'near') : sum;
  const tax = r.tax === 'within' ? sum - net : rounded(sum * rate, E6, 1, 'near');
  return { lines, extras: more, goods, sum, net, tax, total: net + tax };
}
/** 만드는 사람의 속셈: 줄마다의 품과, 부가세를 뺀 금액에서 재료비와 품을 뺀 나머지. 재료비를 모르면 null */
export function inside(asks: readonly Ask[], q: Quoted, r: Rules, currency: Currency): { labor: bigint; net: bigint | null; left: bigint | null }[] {
  const rate = r.tax === 'within' ? scaled(r.rate) : 0n;
  return asks.map((a, i) => {
    const work = rounded(BigInt(a.count) * labor(a.hours, r.wage, currency), E8, 1, 'near');
    const { amount } = q.lines[i]!;
    const net = amount === null ? null : rounded(amount * E6, E6 + rate, 1, 'near');
    return { labor: work, net, left: net === null || a.cost === null ? null : net - a.cost - work };
  });
}
/** 원가에 대한 비율(%, 소수 한 자리). 원가가 0이면 null */
export const shareOf = (left: bigint, base: bigint): number | null => (base > 0n ? Number(rounded(left * 1000n, base, 1, 'near')) / 10 : null);

// ───────────────────────── 앞 견적 ─────────────────────────

/** 낸 견적 하나. 가구는 번호로 적는다(0: 나누지 않음, −1: 어느 가구에도 들지 않은 것). 파일에서 온 이름은 두지 않는다 */
export interface Sent {
  /** 낸 때(ms)와 견적 번호 */
  at: number;
  no: string;
  currency: Currency;
  tax: Tax;
  /** 번호들, 사람이 적은 이름, 폭 · 깊이 · 높이(mm), 하나의 값(가장 작은 단위의 글. 아직 값이 없으면 빈 글) */
  lines: { nos: number[]; name: string; size: number[]; one: string }[];
  extras: { name: string; amount: string }[];
  total: string;
}
export interface Change {
  what: 'new' | 'gone' | 'changed';
  nos: number[];
  /** 지금 줄이나, 없어졌으면 앞 견적의 줄의 차례 */
  now: number;
  was: number;
  size?: true;
  one?: true;
}
export interface Changes {
  lines: Change[];
  extras: { name: string; was: string | null; now: string | null }[];
  /** 통화나 부가세를 적는 방식이 달라 금액을 견주지 않았다 */
  apart: boolean;
  total: boolean;
}
/** 같은 크기로 볼 차이(mm) */
const SAME = 0.1;
export function changesOf(was: Sent, now: Sent): Changes {
  const apart = was.currency !== now.currency || was.tax !== now.tax;
  const seat = (s: Sent): Map<number, number> => new Map(s.lines.flatMap((x, k) => x.nos.map((no) => [no, k] as const)));
  const [a, b] = [seat(was), seat(now)];
  const by = new Map<string, Change>();
  const put = (what: Change['what'], no: number, i: number, k: number): Change => {
    const key = `${what} ${i} ${k}`;
    const x = by.get(key) ?? { what, nos: [], was: i, now: k };
    x.nos.push(no);
    by.set(key, x);
    return x;
  };
  for (const [no, k] of b) {
    const i = a.get(no);
    if (i === undefined) put('new', no, -1, k);
    else {
      const [x, y] = [was.lines[i]!, now.lines[k]!];
      // 아직 값이 없는 것은 0이 된 것이 아니다
      const [size, one] = [x.size.some((v, c) => Math.abs(v - y.size[c]!) > SAME + 1e-6), !apart && !!x.one && !!y.one && x.one !== y.one];
      if (size || one) Object.assign(put('changed', no, i, k), size ? { size: true } : {}, one ? { one: true } : {});
    }
  }
  for (const [no, i] of a) if (!b.has(no)) put('gone', no, i, -1);
  /** 이름이 같은 줄이 여럿이면 차례대로 */
  const named = (s: Sent): Map<string, string> => { const seen = new Map<string, number>(); return new Map(s.extras.map((x) => { const n = seen.get(x.name) ?? 0; seen.set(x.name, n + 1); return [JSON.stringify([x.name, n]), x.amount]; })); };
  const [p, q] = [named(was), named(now)];
  const extras = [...new Set([...q.keys(), ...p.keys()])].flatMap((key) => {
    const [x, y] = [p.get(key) ?? null, q.get(key) ?? null];
    return x === y || (apart && x !== null && y !== null) ? [] : [{ name: (JSON.parse(key) as [string])[0], was: x, now: y }];
  });
  return { lines: [...by.values()], extras, apart, total: !apart && was.total !== now.total && now.lines.every((x) => x.one) };
}
/** 달라진 것이 없다: 같은 견적을 다시 뽑았다 */
export function sameSent(a: Sent, b: Sent): boolean {
  const c = changesOf(a, b);
  return a.no === b.no && !c.apart && !c.total && !c.lines.length && !c.extras.length && a.lines.length === b.lines.length && a.lines.every((x, i) => x.name === b.lines[i]!.name);
}

/** 비율의 글: 「5%」·「-5 %」 → 값의 글 */
export const partText = (typed: string): string | null => /^(.*?)\s*[%％]\s*$/s.exec(typed)?.[1] ?? null;
export const isAmount = (v: unknown): v is string => typeof v === 'string' && /^-?\d{1,24}$/.test(v);
export const isRules = (v: Partial<Record<keyof Rules, unknown>>): v is Rules =>
  [v.wage, v.gain, v.rate].every((x) => x === '' || isPrice(x)) && typeof v.tax === 'string' && Object.hasOwn(TAXES, v.tax) && typeof v.round === 'string' && Object.hasOwn(ROUNDS, v.round) && STEPS.some((x) => x === v.step);
