/**
 * 605차: 견적서(quoteview.ts)에 적은 것의 꼴과 기억(DOM 없음). 업체 이름 · 연락처 · 로고 · 조건 글과 값을 정하는 법은 작업장의 것이라 이 브라우저 localStorage의 한 열쇠에 두고 어디서나 쓴다.
 * 가구마다 고친 이름과 값, 더한 줄, 받는 사람, 낸 견적은 파일의 것이다(keep.ts)
 *
 * - 값을 정하는 법과 조건 글은 이 파일의 것으로도 따로 둔다: 다음 견적에서 이윤을 고쳐도 앞 파일의 견적은 그대로다
 * - 파일에서 온 이름은 두지 않는다. 사람이 적은 것만 적은 그대로 둔다. 낸 견적은 새것부터 SENT개까지
 * - 읽은 값은 하나씩 확인한다. 저장이 막히면 이 창에서만 쓴다. 이 앱보다 새 판(v > 1)이 적은 것은 읽지도 쓰지도 않는다. 모르는 칸은 다시 쓸 때 그대로 둔다
 */
import { isCurrency, isPrice } from './money';
import { type Extra, FIRST_RULES, isAmount, isRules, type Rules, type Sent, TAXES, type Tax } from './quote';

export const QUOTE_KEY = 'opencad-skp.quote';
const SENT = 10;
/** 글의 길이 */
const [WORD, TEXT] = [200, 4000];
export interface Firm {
  name: string;
  contact: string;
  /** PNG의 data: 주소. 없으면 빈 글 */
  logo: string;
  terms: string;
  rules: Rules;
}
/** 가구 한 줄에서 고친 것. 똑같은 가구는 한 줄이고 번호들을 적는다(0: 나누지 않음, −1: 어느 가구에도 들지 않은 것) */
export interface KeptLine {
  nos: number[];
  name?: string;
  mat?: string;
  /** 직접 적은 하나의 값. 빈 글은 아직 적지 않았다. 없으면 재료비에서 */
  price?: string;
  hours?: string;
  gain?: string;
  off?: true;
  /** 그림: 없으면 가구만, 「-」는 넣지 않음, 그 밖은 장면 이름의 지문 */
  pic?: string;
}
export interface KeptQuote {
  lines: KeptLine[];
  more: Extra[];
  rules?: Rules;
  to: string;
  no: string;
  /** 「2027-01-31」이나 빈 글(인쇄하는 날) */
  date: string;
  until: string;
  terms?: string;
  /** 앞 견적과 달라진 것을 견적서에도 적는다 */
  tell?: true;
  /** 620차: 다 되는 날(공정 시간과 납기에서 셈한 예정)도 적는다 */
  ready?: true;
  sent: Sent[];
}
export const freshQuote = (): KeptQuote => ({ lines: [], more: [], to: '', no: '', date: '', until: '', sent: [] });
const freshFirm = (): Firm => ({ name: '', contact: '', logo: '', terms: '', rules: { ...FIRST_RULES } });

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Obj) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, most = WORD): string => (typeof v === 'string' ? v.slice(0, most) : '');
const price = (v: unknown, minus = false): string => (isPrice(v, minus) ? v : '');
const nosOf = (v: unknown): number[] => list(v).filter((x): x is number => typeof x === 'number' && Number.isInteger(x) && x >= -1 && x < 1e9);
const rulesOf = (v: unknown): Rules | null => {
  const [wage, gain, tax, rate, step, round] = list(v);
  const r = { wage, gain, tax, rate, step, round };
  return isRules(r) ? r : null;
};
const packRules = (r: Rules): unknown[] => [r.wage, r.gain, r.tax, r.rate, r.step, r.round];
const isLogo = (v: unknown): v is string => typeof v === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(v);

function readSent(v: unknown): Sent[] {
  const x = obj(v);
  if (!x || !isCurrency(x.s) || typeof x.x !== 'string' || !Object.hasOwn(TAXES, x.x) || !isAmount(x.a) || typeof x.t !== 'number' || !Number.isFinite(x.t)) return [];
  return [{
    at: x.t, no: str(x.n), currency: x.s, tax: x.x as Tax, total: x.a,
    lines: list(x.l).flatMap((l): Sent['lines'] => { const [nos, name, size, one] = list(l); const s = list(size); return nosOf(nos).length && s.length === 3 && s.every((c) => typeof c === 'number' && Number.isFinite(c)) && isAmount(one) ? [{ nos: nosOf(nos), name: str(name), size: s as number[], one }] : []; }),
    extras: list(x.m).flatMap((l): Sent['extras'] => { const [name, amount] = list(l); return typeof name === 'string' && (amount === '' || isAmount(amount)) ? [{ name: str(name), amount }] : []; }),
  }];
}
export function readQuote(v: unknown): KeptQuote | null {
  const x = obj(v);
  if (!x) return null;
  const rules = rulesOf(x.r);
  return {
    lines: list(x.l).flatMap((l): KeptLine[] => {
      const e = obj(l);
      const nos = nosOf(e?.n);
      if (!e || !nos.length) return [];
      const [name, mat, pic] = [str(e.a), str(e.m), str(e.p, 8)];
      return [{ nos, ...(name ? { name } : {}), ...(mat ? { mat } : {}), ...(typeof e.c === 'string' ? { price: price(e.c) } : {}), ...(price(e.h) ? { hours: price(e.h) } : {}), ...(price(e.g) ? { gain: price(e.g) } : {}), ...(e.o === true ? { off: true as const } : {}), ...(pic ? { pic } : {}) }];
    }),
    more: list(x.m).flatMap((l): Extra[] => { const [name, n, per, cost, part] = list(l); return typeof name === 'string' ? [{ name: str(name), n: price(n), per: str(per, 40), price: price(cost, true), part: part === true }] : []; }),
    ...(rules ? { rules } : {}),
    to: str(x.to, TEXT), no: str(x.no), date: typeof x.d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.d) ? x.d : '', until: str(x.u),
    ...(typeof x.c === 'string' ? { terms: str(x.c, TEXT) } : {}), ...(x.w === true ? { tell: true as const } : {}), ...(x.e === true ? { ready: true as const } : {}),
    sent: list(x.s).flatMap(readSent).slice(0, SENT),
  };
}
export const packQuote = (q: KeptQuote): Obj => ({
  l: q.lines.map((x) => ({ n: x.nos, ...(x.name ? { a: x.name } : {}), ...(x.mat ? { m: x.mat } : {}), ...(x.price !== undefined ? { c: x.price } : {}), ...(x.hours ? { h: x.hours } : {}), ...(x.gain ? { g: x.gain } : {}), ...(x.off ? { o: true } : {}), ...(x.pic ? { p: x.pic } : {}) })),
  m: q.more.map((x) => [x.name, x.n, x.per, x.price, x.part]),
  ...(q.rules ? { r: packRules(q.rules) } : {}),
  to: q.to, no: q.no, d: q.date, u: q.until, ...(q.terms !== undefined ? { c: q.terms } : {}), ...(q.tell ? { w: true } : {}), ...(q.ready ? { e: true } : {}),
  s: q.sent.slice(0, SENT).map((x) => ({ t: x.at, n: x.no, s: x.currency, x: x.tax, l: x.lines.map(({ nos, name, size, one }) => [nos, name, size, one]), m: x.extras.map(({ name, amount }) => [name, amount]), a: x.total })),
});
/** 적어 둘 것이 있는가 */
export const someQuote = (q: KeptQuote): boolean => !!(q.lines.length || q.more.length || q.rules || q.to || q.no || q.date || q.until || q.terms !== undefined || q.tell || q.ready || q.sent.length);

/** 저장이 막혔을 때 이 창의 것 */
let session: Firm | null = null;
/** 처음으로(시험) */
export const resetFirm = (): void => void (session = null);
function stored(storage: Pick<Storage, 'getItem'> | null): Obj | null {
  try {
    const all = obj(JSON.parse(storage?.getItem(QUOTE_KEY) ?? 'null')) ?? {};
    return typeof all.v === 'number' && all.v > 1 ? null : all;
  } catch {
    return {};
  }
}
export function loadFirm(storage: Pick<Storage, 'getItem'> | null): Firm {
  if (session) return { ...session };
  const all = stored(storage) ?? {};
  return { name: str(all.a), contact: str(all.b, TEXT), logo: isLogo(all.g) ? all.g : '', terms: str(all.c, TEXT), rules: rulesOf(all.r) ?? freshFirm().rules };
}
/** 고친다. 저장하지 못했으면 false */
export function editFirm(storage: Storage | null, part: Partial<Firm>): boolean {
  const all = stored(storage);
  const firm = (session = { ...loadFirm(storage), ...part });
  if (!storage || !all) return false;
  try {
    storage.setItem(QUOTE_KEY, JSON.stringify({ ...all, v: 1, a: firm.name, b: firm.contact, g: firm.logo, c: firm.terms, r: packRules(firm.rules) }));
  } catch {
    // 이 창에서만 쓴다
    return false;
  }
  session = null;
  return true;
}
