/** 605차: 견적서의 셈(src/app/quote.ts) — 하나의 값 · 더하는 줄 · 부가세 · 속셈 · 앞 견적과 달라진 것. 답은 종이에 손으로 셈한 것이다. 화면과 종이는 tests/app/quoteview605.test.ts */
import { describe, expect, it } from 'vitest';
import { type Ask, changesOf, type Extra, FIRST_RULES, inside, partText, quoted, type Rules, type Sent } from '../src/app/quote';
import { freshQuote, packQuote, readQuote } from '../src/app/quotestore';

const ask = (o: Partial<Ask> = {}): Ask => ({ count: 1, cost: 0n, hours: '', gain: '', typed: null, ...o });
const rules = (o: Partial<Rules> = {}): Rules => ({ ...FIRST_RULES, ...o });
const extra = (price: string, o: Partial<Extra> = {}): Extra => ({ name: '줄', n: '', per: '', price, part: false, ...o });

describe('605차: 견적서의 셈', () => {
  it('하나의 값은 (재료비 ÷ 개수 + 시간 × 품값)에 이윤을 얹고 끝수를 한 번 처리한 것이다. 금액은 그 값 × 개수다', () => {
    // (100,003 ÷ 4 + 2 × 30,000) × 1.2 = 102,000.9
    const four = ask({ count: 4, cost: 100_003n, hours: '2' });
    const one = (r: Partial<Rules>, a = four): bigint | null => quoted([a], [], rules({ wage: '30000', gain: '20', ...r }), 'KRW').lines[0]!.one;
    expect([one({}), one({ round: 'down' }), one({ step: 1000 }), one({ step: 1000, round: 'up' }), one({ step: 10_000, round: 'down' })]).toEqual([102_001n, 102_000n, 102_000n, 103_000n, 100_000n]);
    // 부가세를 넣은 값: × 1.1 = 112,200.99. 가구만의 이윤 0은 모두의 것보다 먼저다
    expect([one({ tax: 'within', rate: '10' }), one({}, { ...four, gain: '0' })]).toEqual([112_201n, 85_001n]);
    // 딱 떨어지는 값은 올려도 그대로다. 재료비를 모르면 값이 없고, 0은 0이다. 직접 적은 값의 끝수는 그대로 둔다
    expect([one({ step: 1000, round: 'up', gain: '', wage: '' }, ask({ cost: 5000n })), one({}, ask({ cost: null, hours: '3' })), one({ gain: '30' }, ask()), one({ step: 1000 }, ask({ typed: '1234.5' })), one({}, ask({ typed: '' }))]).toEqual([5000n, null, 0n, 1235n, null]);
    expect(quoted([four], [], rules({ wage: '30000', gain: '20', step: 1000 }), 'KRW').lines[0]!.amount).toBe(408_000n);
    // 소수가 있는 통화는 가장 작은 단위가 0.01이다: 12.34 × 1.5시간 = 18.51
    expect(quoted([ask({ cost: 100n, hours: '1.5' })], [], rules({ wage: '12.34' }), 'EUR').lines[0]!.one).toBe(1951n);
  });
  it('더하는 줄과 할인, 부가세까지 더한다. 포함이면 공급가액과 부가세의 합이 합계 그대로다', () => {
    const extras = [extra('250000', { n: '1.5' }), extra('-5', { part: true }), extra(''), extra('0')];
    const goods = [ask({ count: 2, typed: '617000' })];
    const none = quoted(goods, extras, rules({ step: 1000 }), 'KRW');
    // 1,234,000의 5%는 61,700 → 62,000
    expect([none.extras.map((x) => x.amount), none.sum, none.tax, none.total]).toEqual([[375_000n, -62_000n, null, 0n], 1_547_000n, 0n, 1_547_000n]);
    const added = quoted(goods, extras, rules({ step: 1000, tax: 'added', rate: '7.7' }), 'KRW');
    expect([added.net, added.tax, added.total]).toEqual([1_547_000n, 119_119n, 1_666_119n]);
    const within = quoted(goods, extras, rules({ step: 1000, tax: 'within', rate: '10' }), 'KRW');
    expect([within.net, within.tax, within.total]).toEqual([1_406_364n, 140_636n, 1_547_000n]);
    expect([partText('-5 %'), partText('５％'), partText('5000')]).toEqual(['-5', '５', null]);
  });
  it('속셈: 재료비와 품, 남는 것을 더하면 부가세를 뺀 금액이다. 재료비를 모르면 남는 것도 모른다', () => {
    const asks = [ask({ count: 2, cost: 300_000n, hours: '3' }), ask({ cost: null, typed: '110000' })];
    const r = rules({ wage: '40000', gain: '25', tax: 'within', rate: '10' });
    expect(inside(asks, quoted(asks, [], r, 'KRW'), r, 'KRW')).toEqual([{ labor: 240_000n, net: 675_000n, left: 135_000n }, { labor: 0n, net: 100_000n, left: null }]);
  });
  it('앞 견적과는 가구 번호로 견준다. 넷 가운데 하나만 고쳐 묶음이 갈라져도 그 하나만 달라진 것이다', () => {
    const line = (nos: number[], w: number, one: string): Sent['lines'][number] => ({ nos, name: '', size: [w, 560, 720], one });
    const sent = (lines: Sent['lines'], o: Partial<Sent> = {}): Sent => ({ at: 1, no: '', currency: 'KRW', tax: 'added', lines, extras: [], total: '1', ...o });
    const was = sent([line([1, 2, 3, 4], 600, '100'), line([5], 800, '150'), line([6], 900, '200')], { extras: [{ name: '운반', amount: '10' }, { name: '설치', amount: '20' }] });
    const now = sent([line([1, 2, 4], 600, '110'), line([3], 650, '110'), line([5], 800.1, '150'), line([7, 8], 300, '50')], { extras: [{ name: '운반', amount: '15' }], total: '2' });
    expect(changesOf(was, now)).toEqual({
      lines: [
        { what: 'changed', nos: [1, 2, 4], was: 0, now: 0, one: true },
        { what: 'changed', nos: [3], was: 0, now: 1, size: true, one: true },
        { what: 'new', nos: [7, 8], was: -1, now: 3 },
        { what: 'gone', nos: [6], was: 2, now: -1 },
      ],
      extras: [{ name: '운반', was: '10', now: '15' }, { name: '설치', was: '20', now: null }],
      apart: false,
      total: true,
    });
    // 아직 값이 없는 줄은 0이 된 것이 아니다: 값도 합계도 견주지 않는다
    expect([changesOf(was, { ...now, lines: [line([1, 2, 3, 4], 600, ''), ...was.lines.slice(1)], extras: was.extras })]).toEqual([{ lines: [], extras: [], apart: false, total: false }]);
    // 통화가 다르면 금액은 견주지 않고 크기와 있고 없음만
    const other = changesOf(was, { ...now, currency: 'EUR' });
    expect([other.apart, other.total, other.lines.map((x) => [x.nos.join(), x.one ?? false]), other.extras.map((x) => x.name)]).toEqual([true, false, [['3', false], ['7,8', false], ['6', false]], ['설치']]);
  });
  it('적어 둔 것을 읽으면 그대로이고, 꼴이 다른 값은 버린다', () => {
    const q = { ...freshQuote(), lines: [{ nos: [1, 2], name: '아래장', price: '' }, { nos: [-1], off: true as const, gain: '12.5' }], more: [extra('-5', { part: true })], rules: rules({ tax: 'added', rate: '10' }), to: '홍길동\n님', date: '2027-01-31', terms: '', sent: [{ at: 5, no: 'Q', currency: 'KRW' as const, tax: 'added' as const, lines: [{ nos: [1], name: '', size: [1, 2, 3], one: '9' }], extras: [{ name: '별도인 것', amount: '' }], total: '-9' }] };
    expect(readQuote(JSON.parse(JSON.stringify(packQuote(q))))).toEqual(q);
    expect(readQuote({ l: [{ n: [1.5] }, { n: [3], c: '열', h: '-1', a: 7 }], m: [['운반', '1,5', '식', 'x', true]], r: ['1', '2', '없음', '', 1, 'near'], d: '내일', s: [{ t: 1 }] })).toEqual({ ...freshQuote(), lines: [{ nos: [3], price: '' }], more: [{ name: '운반', n: '', per: '식', price: '', part: true }] });
  });
});
