/**
 * 626차: 가구마다의 답을 모으는 셈(src/app/surveyjob.ts) — 값이 없어 보지 않은 것을 괜찮은 것으로 말하지 않는다. 화면은 tests/app/survey626.test.ts
 * 표에서 지은 가구 수백 개의 답과 견주는 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import type { Unit } from '../src/app/furnview';
import { mixText } from '../src/app/i18n';
import { ALL, cellText, type Goto, type Item, itemText, type Kind, missing, type Row, rowsOf, stateOf, sumOf, type Told } from '../src/app/surveyjob';

const unit = (no: number): Unit => ({ no, name: [`장${no}`], own: [] });
const [A, B] = [unit(1), unit(2)];
const go: Goto = { view: 'hinge' };
const item = (text: string, ...names: string[]): Item => ({ names: names.map((s) => [s]), text: [text], go });
const states = (r: Row, ...k: Kind[]): string[] => k.map((x) => stateOf(r.cells[x]));

describe('626차: 가구마다의 답', () => {
  it('하나라도 보지 않았으면 살필 것이 없다고 하지 않고, 볼 것이 없던 것과 가른다', () => {
    const [a, b] = rowsOf([A, B], [{ unit: A, kind: 'hinge', n: 1 }, { unit: A, kind: 'hinge', n: 1, blinds: [item('여는 쪽을 모름', '3번 문')] }, { unit: A, kind: 'rail', n: 1 }, { unit: B, kind: 'hinge', n: 2, finds: [item('경첩이 적음', '5번 문')], blinds: [item('무게를 모름', '6번 문')] }]) as [Row, Row];
    expect([states(a, 'hinge', 'rail', 'stay'), states(b, 'hinge', 'rail')]).toEqual([['blind', 'ok', 'none'], ['look', 'none']]);
    // 살필 것이 있어도 보지 않은 것을 함께 말한다
    expect([a.cells.hinge, a.cells.rail, a.cells.stay, b.cells.hinge].map((c) => mixText(cellText(c)))).toEqual(['보지 않은 것 1가지', '살필 것 없음', '해당 없음', '살필 것 1가지 · 보지 않은 것 1가지']);
    expect(sumOf([a, b])).toEqual({ look: 1, blind: 2, ok: 0 });
  });
  it('모든 가구의 것은 모든 줄에, 어느 가구에도 들지 않은 것은 따로 한 줄에 적는다. 나누지 않은 모형은 한 줄이다', () => {
    const told: Told[] = [{ unit: undefined, kind: 'wall', blinds: [item('벽을 재지 않음')] }, { unit: 'loose', kind: 'check', finds: [item('떠 있음', '9번 판')] }];
    const rows = rowsOf([A, B], told);
    expect(rows.map((r) => [r.unit, ...states(r, 'wall', 'check')])).toEqual([[A, 'blind', 'none'], [B, 'blind', 'none'], ['loose', 'none', 'look']]);
    // 살필 것도 보지 않은 것도 없는 낱개는 줄을 늘리지 않는다
    expect([rowsOf([A], [{ unit: 'loose', kind: 'blank', n: 3 }]).length, rowsOf([], [{ unit: null, kind: 'tip', n: 1 }]).map((r) => [r.unit, stateOf(r.cells.tip)])]).toEqual([1, [[null, 'ok']]]);
    // 모르는 가구의 것도 잃지 않는다
    expect(rowsOf([A], [{ unit: B, kind: 'tip', finds: [item('넘어감')] }]).at(-1)!.unit).toBe('loose');
  });
  it('같은 말은 이름을 이어 한 줄로, 많은 가구에서 보지 않은 까닭부터 준다. 이름은 셋까지 적고 나머지는 수로', () => {
    const lack = (u: Unit, ...names: string[]): Told => ({ unit: u, kind: 'sag', n: 1, blinds: [item('하중을 넣지 않음', ...names)] });
    const rows = rowsOf([A, B], [...['1번', '2번', '3번', '4번', '4번'].map((s) => lack(A, s)), lack(B, '7번'), { unit: A, kind: 'tip', n: 1, blinds: [item('밀도를 넣지 않음')] }]);
    expect(rows[0]!.cells.sag.blinds.map((x) => mixText(itemText(x)))).toEqual(['1번, 2번, 3번, 외 1개: 하중을 넣지 않음']);
    expect(missing(rows).map((x) => [x.kind, mixText(x.text), x.rows])).toEqual([['sag', '하중을 넣지 않음', 2], ['tip', '밀도를 넣지 않음', 1]]);
  });
  it('경첩일 수도 있는 작은 것이 판으로 읽힌 가구에는 문이 없다고 하지 않는다. 찾은 것이 있으면 그대로다', () => {
    const [a, b] = rowsOf([A, B], [{ unit: A, kind: 'blank', n: 1, unsure: true }, { unit: B, kind: 'blank', n: 1, unsure: true }, { unit: B, kind: 'hinge', n: 1 }]) as [Row, Row];
    expect([states(a, 'hinge', 'stay', 'rail'), states(b, 'hinge', 'stay', 'rail')]).toEqual([['blind', 'blind', 'blind'], ['ok', 'none', 'blind']]);
    expect(ALL.length).toBe(10);
  });
});
