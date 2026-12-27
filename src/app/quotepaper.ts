/**
 * 605차: 견적서(quoteview.ts)의 종이와 CSV — 고객에게 줄 것(clientPage · clientCsv)과 만드는 사람의 속셈(makerPage · makerCsv). 셈은 quote.ts의 답 그대로다
 *
 * - 고객의 것을 짓는 함수는 재료비도 품도 이윤도 받지 않는다(Paper): 숨겨 둔 것이 아니라 아예 없다. 부품과 철물, 파일의 이름도 받지 않는다
 */
import { h } from './dom';
import { fileText as F, joinMixed, mix, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { amountCell, type Currency, moneyText, priceCell, priceTyped } from './money';
import { num, table, text } from './partscsv';
import { type Extra, type Quoted, shareOf, type Tax } from './quote';
import type { Firm } from './quotestore';

export interface PaperLine {
  name: Mixed;
  /** 폭 · 깊이 · 높이(모형의 단위). 잴 것이 없으면 null */
  size: readonly number[] | null;
  mat: Mixed;
  count: number;
  one: bigint;
  amount: bigint;
  /** 그림(SVG 글). 넣지 않으면 빈 글 */
  svg: string;
}
/** 견적서에 적을 것 모두 */
export interface Paper {
  firm: Pick<Firm, 'name' | 'contact' | 'logo'>;
  to: string;
  no: string;
  date: string;
  until: string;
  /** 620차: 다 되는 날(예정). 적지 않으면 빈 글 */
  ready: string;
  terms: string;
  currency: Currency;
  tax: Tax;
  rate: string;
  lines: PaperLine[];
  extras: Extra[];
  /** 더한 줄마다의 값과 금액, 합 */
  sum: Pick<Quoted, 'extras' | 'net' | 'tax' | 'total'>;
  /** 앞 견적과 달라진 것 */
  changes: Mixed[];
  unit: string;
  /** 크기의 자리(CSV) */
  digits: number;
  lang: string;
  size(s: readonly number[]): string;
}
/** 만드는 사람에게만 보이는 것 */
export interface MakerLine {
  name: Mixed;
  count: number;
  cost: bigint | null;
  labor: bigint;
  net: bigint | null;
  left: bigint | null;
  one: bigint | null;
  amount: bigint | null;
  /** 직접 적은 값인가 */
  typed: boolean;
}
export interface Maker {
  title: Mixed;
  lines: MakerLine[];
  extras: Extra[];
  sum: Quoted;
  currency: Currency;
  rules: Mixed[];
  /** 재료비에 들지 않은 것들 */
  notes: Mixed[];
  lang: string;
}
const SKIP = { 'data-i18n-skip': '', translate: 'no' };
const p = (m: Mixed, cls = ''): HTMLElement => h('p', cls ? { class: cls } : {}, ...mixNodes(m));
const td = (m: Mixed, cls = ''): HTMLElement => h('td', cls ? { class: cls } : {}, ...mixNodes(m));
const heads = (l: readonly string[]): HTMLElement => h('thead', {}, h('tr', {}, ...l.map((x) => h('th', {}, uiText(x)))));
/** 수량의 글: 「1.5 일」 */
const many = (x: Extra, lang: string): Mixed => joinMixed([...(x.n || x.per ? [[F(priceTyped(x.n || '1', lang))]] : []), ...(x.per ? [[F(x.per)]] : [])], ' ');
/** 비율로 적은 줄: 「가구 합의 -5%」 */
export const partOf = (x: Extra, lang: string): Mixed => mix`가구 합의 ${F(`${priceTyped(x.price, lang)}%`)}`;

export function clientPage(x: Paper): HTMLElement {
  const money = (v: bigint): Mixed => [F(moneyText(v, x.currency, x.lang))];
  const pics = x.lines.some((l) => l.svg);
  const cols = 5 + (pics ? 1 : 0);
  const about = ({ name, size, mat }: PaperLine): HTMLElement => h('td', { class: 'is-name' }, h('b', {}, ...mixNodes(name)), ...[...(size ? [mix`폭 × 깊이 × 높이 ${F(`${x.size(size)} ${x.unit}`)}`] : []), ...(mat.length ? [mat] : [])].map((m) => p(m)));
  const taxed = x.tax !== 'none';
  const facts: Mixed[] = [...(x.no ? [mix`견적 번호 ${F(x.no)}`] : []), mix`날짜 ${F(x.date)}`, ...(x.until ? [mix`유효 기간 ${F(x.until)}`] : []), ...(x.ready ? [mix`다 되는 날(예정) ${F(x.ready)}`] : [])];
  return h(
    'div',
    { class: 'print-list print-table quote-doc', ...SKIP },
    h(
      'div',
      { class: 'quote-top' },
      h('div', { class: 'quote-to' }, h('h1', {}, uiText('견적서')), x.to ? h('p', { class: 'quote-who' }, ...mixNodes(mix`받는 사람: ${F(x.to)}`)) : null, ...facts.map((m) => p(m))),
      h('div', { class: 'quote-firm' }, x.firm.logo ? h('img', { src: x.firm.logo, alt: '' }) : null, x.firm.name ? h('b', {}, x.firm.name) : null, x.firm.contact ? h('p', {}, x.firm.contact) : null),
    ),
    p(taxed ? mix`합계 ${money(x.sum.total)} (부가세 포함)` : mix`합계 ${money(x.sum.total)}`, 'quote-sum'),
    h(
      'table',
      {},
      heads(['번호', ...(pics ? ['그림'] : []), '품목', '수량', '단가', '금액']),
      h(
        'tbody',
        {},
        ...x.lines.map((l, i) => h('tr', {}, td([fmtCount(i + 1)]), pics ? h('td', { class: 'quote-pic', html: l.svg }) : null, about(l), td([fmtCount(l.count)]), td(money(l.one)), td(money(l.amount)))),
        ...x.extras.map((e, i) => {
          const { one, amount } = x.sum.extras[i]!;
          return h('tr', {}, td([fmtCount(x.lines.length + i + 1)]), h('td', { class: 'is-name', colspan: pics ? 2 : null }, h('b', {}, ...mixNodes([F(e.name)])), e.part && e.price ? p(partOf(e, x.lang)) : null), td(e.part ? [] : many(e, x.lang)), td(one === null ? [] : money(one)), td(amount === null ? ['별도'] : money(amount)));
        }),
        ...(taxed ? [h('tr', { class: 'quote-net' }, h('td', { colspan: cols - 1 }, uiText('공급가액')), td(money(x.sum.net))), h('tr', { class: 'quote-net' }, h('td', { colspan: cols - 1 }, ...mixNodes(mix`부가세 ${F(`${priceTyped(x.rate || '0', x.lang)}%`)}`)), td(money(x.sum.tax)))] : []),
        h('tr', { class: 'quote-all' }, h('td', { colspan: cols - 1 }, uiText('합계')), td(money(x.sum.total))),
      ),
    ),
    taxed ? p([x.tax === 'within' ? '줄마다의 단가와 금액은 부가세가 든 값입니다.' : '줄마다의 단가와 금액에는 부가세가 들어 있지 않습니다.'], 'draw-how') : null,
    x.ready ? p(['다 되는 날은 지금 넣은 시간으로 셈한 예정이고, 약속한 날이 아닙니다.'], 'draw-how') : null,
    x.sum.extras.some((e) => e.amount === null) ? p(['「별도」로 적은 것은 합계에 들어 있지 않습니다.'], 'draw-how') : null,
    ...(x.changes.length ? [h('h4', {}, uiText('앞 견적과 달라진 것')), h('ul', {}, ...x.changes.map((m) => h('li', {}, ...mixNodes(m))))] : []),
    x.terms ? h('div', { class: 'pack-keep' }, h('h4', {}, uiText('조건')), ...x.terms.split('\n').map((s) => h('p', { class: 'quote-terms' }, s))) : null,
  );
}
/** 그림의 폭(mm). 처음 것이 보통이다 */
const PICS = [40, 36, 32, 28] as const;
/**
 * 606차: 견적서를 쪽으로 가른다. 마지막 쪽에 가구나 더한 줄이 하나도 없으면(조건이나 합계만 넘어갔다) 그림을 조금씩 줄여 앞 쪽에 들여 본다. 그래도 들지 않으면 처음 크기로 두고, 조건은 통째로 다음 쪽에 간다.
 * 일의 양: 많아야 네 번 놓고 잰다
 */
export function clientPages(x: Paper, cut: (doc: HTMLElement) => HTMLElement[]): HTMLElement[] {
  const at = (pic: number): HTMLElement[] => {
    const doc = clientPage(x);
    if (pic !== PICS[0]) doc.style.setProperty('--quote-pic', `${pic}mm`);
    return cut(doc);
  };
  const first = at(PICS[0]);
  if (first.length < 2 || first[first.length - 1]!.querySelector('tbody .is-name') || !x.lines.some((l) => l.svg)) return first;
  for (const pic of PICS.slice(1)) {
    const next = at(pic);
    if (next.length < first.length) return next;
  }
  return first;
}
export function clientCsv(x: Paper, comma: boolean): string {
  const cell = (v: bigint | null): string => (v === null ? '' : amountCell(v, x.currency, comma));
  const own = text(x.currency);
  const len = (v: number): string => num(v, x.digits, comma);
  const end = (name: string, v: bigint): string[] => ['', text(uiText(name)), '', '', '', '', '', '', '', cell(v), own, ''];
  return table(
    ['번호', '품목', '폭', '깊이', '높이', '단위', '재질', '수량', '단가', '금액', '통화', '비고'],
    [
      ...x.lines.map(({ name, size, mat, count, one, amount }, i) => [String(i + 1), text(mixText(name)), ...(size ? [...size.map(len), text(x.unit)] : ['', '', '', '']), text(mixText(mat)), String(count), cell(one), cell(amount), own, '']),
      ...x.extras.map((e, i) => { const { one, amount } = x.sum.extras[i]!; return [String(x.lines.length + i + 1), text(e.name), '', '', '', e.per ? text(e.per) : '', '', e.part ? '' : priceCell(e.n || '1', comma), cell(one), cell(amount), own, text(amount === null ? uiText('별도') : e.part ? mixText(partOf(e, x.lang)) : '')]; }),
      ...(x.tax === 'none' ? [] : [end('공급가액', x.sum.net), end('부가세', x.sum.tax)]),
      end('합계', x.sum.total),
    ],
    comma,
  );
}

/** 모르는 것은 0이 아니라 그렇다고 */
const known = (v: bigint | null, say: (v: bigint) => Mixed): Mixed => (v === null ? ['알 수 없음'] : say(v));
const sumOf = (l: readonly (bigint | null)[]): bigint => l.reduce<bigint>((s, v) => s + (v ?? 0n), 0n);
export function makerPage(x: Maker): HTMLElement {
  const money = (v: bigint): Mixed => [F(moneyText(v, x.currency, x.lang))];
  const asked = (v: bigint | null): string => (v === null ? uiText('별도') : moneyText(v, x.currency, x.lang));
  const share = (left: bigint | null, base: bigint): Mixed => { const s = left === null ? null : shareOf(left, base); return s === null ? [] : [F(`${priceTyped(String(s), x.lang)}%`)]; };
  const row = (name: Mixed, count: Mixed, l: Pick<MakerLine, 'cost' | 'labor' | 'net' | 'left' | 'amount'>, one: Mixed): HTMLElement => h('tr', {}, td(name, 'is-name'), td(count), td(known(l.cost, money)), td(money(l.labor)), td(known(l.left, money)), td(share(l.left, (l.cost ?? 0n) + l.labor)), td(known(l.net, money)), td(one), td(known(l.amount, money)));
  // 재료비를 모르는 줄이 있으면 남는 것의 합도 모른다
  const all = { cost: x.lines.some((l) => l.cost === null) ? null : sumOf(x.lines.map((l) => l.cost)), labor: sumOf(x.lines.map((l) => l.labor)), net: sumOf(x.lines.map((l) => l.net)), left: x.lines.some((l) => l.left === null) ? null : sumOf(x.lines.map((l) => l.left)), amount: x.sum.goods };
  return h(
    'div',
    { class: 'print-list print-table quote-maker', ...SKIP },
    h('h1', {}, uiText('견적 속셈')),
    p(['만드는 사람만 봅니다. 고객에게 주지 마세요.'], 'draw-size'),
    p(x.title),
    ...x.rules.map((m) => p(m)),
    h('table', {}, heads(['가구', '수량', '재료비', '품', '남는 것', '원가에 대한 비율', '부가세를 뺀 금액', '단가', '금액']), h('tbody', {}, ...x.lines.map(({ name, count, one, typed, ...own }) => row(name, [fmtCount(count)], own, one === null ? ['알 수 없음'] : typed ? mix`${money(one)}(직접 적음)` : money(one))), row(['가구의 합'], [], all, []))),
    ...(x.extras.length ? [h('h4', {}, uiText('더하는 줄')), h('ul', {}, ...x.extras.map((e, i) => h('li', {}, ...mixNodes(mix`${F(e.name)}: ${F(asked(x.sum.extras[i]!.amount))}`)))), p(['더하는 줄에 드는 돈은 앱이 모릅니다. 「남는 것」에 넣지 않았습니다.'], 'draw-how')] : []),
    all.cost === null || !x.extras.length ? null : p(mix`더하는 줄까지 더한, 부가세를 뺀 합계 ${money(x.sum.net)}에서 재료비와 품을 빼면 ${money(x.sum.net - all.cost - all.labor)}`),
    ...(x.notes.length ? [h('h4', {}, uiText('재료비에 들지 않은 것')), h('ul', {}, ...x.notes.map((m) => h('li', {}, ...mixNodes(m))))] : []),
  );
}
export function makerCsv(x: Maker, comma: boolean): string {
  const cell = (v: bigint | null): string => (v === null ? '' : amountCell(v, x.currency, comma));
  const own = text(x.currency);
  return table(
    ['가구', '수량', '재료비', '품', '남는 것', '원가에 대한 비율', '부가세를 뺀 금액', '단가', '금액', '통화', '비고'],
    [
      ...x.lines.map(({ name, count, cost, labor, left, net, one, amount, typed }) => { const s = left === null ? null : shareOf(left, (cost ?? 0n) + labor); return [text(mixText(name)), String(count), cell(cost), cell(labor), cell(left), s === null ? '' : num(s, 1, comma), cell(net), cell(one), cell(amount), own, text(typed ? uiText('직접 적음') : '')]; }),
      ...x.extras.map((e, i) => [text(e.name), '', '', '', '', '', '', '', cell(x.sum.extras[i]!.amount), own, text(uiText('더하는 줄'))]),
      ...x.notes.map((m) => [text(uiText('재료비에 들지 않은 것')), '', '', '', '', '', '', '', '', '', text(mixText(m))]),
    ],
    comma,
  );
}
