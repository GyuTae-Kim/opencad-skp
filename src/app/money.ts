/**
 * 598차: 재료비 셈(costview.ts)의 돈 셈과 글(DOM 없음). 소수를 이진수로 더하면 끝자리가 어긋나므로 모두 정수(bigint)로 셈한다.
 *
 * - 값(하나에 얼마)은 소수 넷째 자리까지의 글로 두고 만 배의 정수로 읽는다. 금액은 통화의 가장 작은 단위(원 · 엔은 1, 그 밖은 0.01)의 정수다
 * - 줄마다 화면에 적은 수량(길이는 0.01 m까지 반올림한 것)에 값을 곱해 가장 작은 단위에서 반올림한다(0.5는 올림). 그래서 적힌 수를 손으로 곱한 것과 같고, 합은 줄의 합이다
 * - 가구마다 나눌 때는 몫의 비대로 내림한 뒤, 모자란 것을 버린 끝수가 큰 가구부터 1씩 준다(끝수가 같으면 번호가 작은 쪽). 가구의 것을 더하면 늘 그 줄의 금액이다
 */

/** 고를 수 있는 통화. 빈 글은 기호 없이(0.01까지 셈하고, 끝수가 없으면 적지 않는다) */
export const CURRENCIES = ['', 'KRW', 'USD', 'EUR', 'JPY', 'CNY', 'GBP'] as const;
export type Currency = (typeof CURRENCIES)[number];
export const isCurrency = (v: unknown): v is Currency => CURRENCIES.some((c) => c === v);
export const digitsOf = (c: Currency): 0 | 2 => (c === 'KRW' || c === 'JPY' ? 0 : 2);
/** 값의 소수 자리 */
const DEEP = 4;
const SCALE = 10n ** BigInt(DEEP);
/** 이보다 큰 값은 잘못 친 것으로 본다(정수부의 자리) */
const LONG = 12;
const SIGNS = /[₩$€¥£원円元]/g;
/** 세 자리씩 한 가지로만 나눈 정수부와 DEEP자리까지의 소수부: 소수점이 점인 언어와 쉼표인 언어 */
const [POINT, COMMA] = [/^(\d+|\d{1,3}(?:([,\s'’])\d{3})(?:\2\d{3})*)(?:\.(\d{1,4}))?$/, /^(\d+|\d{1,3}(?:([.\s'’])\d{3})(?:\2\d{3})*)(?:,(\d{1,4}))?$/];

/** 칸의 글 → 값의 글(「62000」·「12.5」, 앞뒤의 0 없이). 읽지 못하면 null. 천 단위 구분은 세 자리씩일 때만 읽는다: 「1,5」를 15로 읽지 않는다. minus: 음수도 받는다 */
export function readPrice(typed: string, comma: boolean, minus = false): string | null {
  const s = typed.normalize('NFKC').replace(SIGNS, '').replace(/[−–]/g, '-').trim();
  const [, sign, body] = /^(-?)\s*(.*)$/s.exec(s)!;
  if (sign && !minus) return null;
  const m = (comma ? COMMA : POINT).exec(body!);
  if (!m) return null;
  const whole = m[1]!.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  const part = (m[3] ?? '').replace(/0+$/, '');
  if (whole.length > LONG) return null;
  return `${sign && (whole !== '0' || part) ? '-' : ''}${whole}${part && `.${part}`}`;
}
/** 613차: 읽지 못한 까닭이 소수점을 다른 언어의 꼴로 친 것이면 그렇다는 말과 고쳐 칠 글. 아니면 빈 글. 단위나 %는 붙은 그대로 둔다 */
export function markHint(typed: string, comma: boolean): string {
  const s = typed.normalize('NFKC').trim();
  const n = s.replace(/[\s\p{L}%/³]+$/u, '');
  if (readPrice(n, comma, true) !== null) return '';
  const v = readPrice(n, !comma, true);
  if (!v?.includes('.')) return '';
  const fixed = v.replace('.', comma ? ',' : '.') + s.slice(n.length);
  return comma ? `지금 언어에서는 소수점이 쉼표입니다. 「${fixed}」처럼 넣으세요.` : `지금 언어에서는 소수점이 점입니다. 「${fixed}」처럼 넣으세요.`;
}
/** 저장한 값의 글인가 */
export const isPrice = (v: unknown, minus = false): v is string => typeof v === 'string' && (minus ? /^-?\d{1,12}(\.\d{1,4})?$/ : /^\d{1,12}(\.\d{1,4})?$/).test(v);
const scaled = (price: string): bigint => {
  const [, sign, whole, part = ''] = /^(-?)(\d+)(?:\.(\d+))?$/.exec(price)!;
  const v = BigInt(whole!) * SCALE + BigInt(part.padEnd(DEEP, '0'));
  return sign ? -v : v;
};

/** n / per만큼의 금액(가장 작은 단위). per: 개수면 1, 0.01 m로 센 길이면 100 */
export function amountOf(price: string, n: number, per: 1 | 100, currency: Currency): bigint {
  const [up, down] = [scaled(price) * BigInt(n) * 10n ** BigInt(digitsOf(currency)), SCALE * BigInt(per)];
  const v = up < 0n ? -up : up;
  const out = (2n * v + down) / (2n * down);
  return up < 0n ? -out : out;
}
/** 금액을 몫(0 이상의 정수)의 비로 나눈다. 더하면 늘 total이다 */
export function split(total: bigint, weights: readonly number[]): bigint[] {
  const w = weights.map((v) => BigInt(v));
  const all = w.reduce((s, v) => s + v, 0n);
  if (!all) return w.map(() => 0n);
  const out = w.map((v) => (total * v) / all);
  const order = w.map((v, i) => ({ i, rest: (total * v) % all })).sort((a, b) => (a.rest === b.rest ? a.i - b.i : a.rest > b.rest ? -1 : 1));
  for (let left = total - out.reduce((s, v) => s + v, 0n), k = 0; left > 0n; left--, k++) out[order[k]!.i]! += 1n;
  return out;
}

const plain = (v: bigint, digits: number): string => {
  const [sign, s] = [v < 0n ? '-' : '', String(v < 0n ? -v : v).padStart(digits + 1, '0')];
  return `${sign}${digits ? `${s.slice(0, -digits)}.${s.slice(-digits)}` : s}`;
};
/** 정수부와 소수부를 저마다 그 언어의 꼴로: 큰 수도 이진수로 바꾸지 않는다 */
function local(v: string, lang: string): string {
  const [, sign, whole, part] = /^(-?)(\d+)(?:\.(\d+))?$/.exec(v)!;
  const mark = new Intl.NumberFormat(lang).formatToParts(1.5).find((x) => x.type === 'decimal')!.value;
  return `${sign ? '−' : ''}${new Intl.NumberFormat(lang, { useGrouping: 'always' } as Intl.NumberFormatOptions).format(BigInt(whole!))}${part ? mark + part : ''}`;
}
/** 통화의 기호를 그 언어가 두는 자리에 */
function signed(v: string, currency: Currency, lang: string): string {
  if (!currency) return v;
  const parts = new Intl.NumberFormat(lang, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' }).formatToParts(1);
  const [at, first] = [parts.findIndex((x) => x.type === 'currency'), parts.findIndex((x) => x.type === 'integer')];
  const sign = parts[at]!.value;
  return at < first ? `${v.startsWith('−') ? '−' : ''}${sign}${v.replace('−', '')}` : `${v}\u00a0${sign}`;
}
/** 화면과 종이의 금액: 「₩62,000」·「12,50 €」 */
export const moneyText = (v: bigint, currency: Currency, lang: string): string => signed(local(plain(v, digitsOf(currency)).replace(currency ? /$^/ : /\.00$/, ''), lang), currency, lang);
/** 하나의 값: 넣은 자리까지 */
export const priceText = (price: string, currency: Currency, lang: string): string => {
  const [whole, part = ''] = price.split('.') as [string, string?];
  return signed(local(part ? `${whole}.${part.padEnd(digitsOf(currency), '0')}` : whole, lang), currency, lang);
};
/** 값의 칸에 보일 글: 기호 없이 그 언어의 꼴로 */
export const priceTyped = (price: string, lang: string): string => local(price, lang).replace('−', '-');
/** 수량의 글: 개수나 0.01까지의 길이 */
export const quantityText = (n: number, per: 1 | 100, lang: string): string => local(plain(BigInt(n), per === 100 ? 2 : 0), lang);
/** CSV의 수: 구분 없이 소수점만 그 언어로 */
export const amountCell = (v: bigint, currency: Currency, comma: boolean): string => plain(v, digitsOf(currency)).replace('.', comma ? ',' : '.');
export const priceCell = (price: string, comma: boolean): string => price.replace('.', comma ? ',' : '.');
export const quantityCell = (n: number, per: 1 | 100, comma: boolean): string => plain(BigInt(n), per === 100 ? 2 : 0).replace('.', comma ? ',' : '.');
