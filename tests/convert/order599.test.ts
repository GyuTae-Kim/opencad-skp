/**
 * 599차: 앞뒤가 뒤집히거나 나뉜 면으로 비스듬히 자른 각재의 끝(src/convert/plates.ts), 재단 의뢰표의 셈(src/app/order.ts)과 엑셀 파일(src/convert/xlsx.ts)
 * 답은 손으로 낸 것이다. 무작위 서식과 견준 것은 README가 말한다. 화면과 기억은 tests/app/orderview599.test.ts
 */
import { describe, expect, it } from 'vitest';
import { type Field, firstForm, order, type OrderAbout, type OrderForm, type OrderPart } from '../../src/app/order';
import type { PlateBarWork, PlateList } from '../../src/app/protocol';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { sheetNames, xlsx, xlsxText } from '../../src/convert/xlsx';
import { skpToScene } from '../../src/index';
import { readZipDirectory, readZipItem } from '../../src/zip';
import { drilled, moved } from '../mateents';
import { spin, T } from '../plateents';
import { type FaceSpec, type Model, vffOf } from '../twowriters';

describe('599차: 비스듬히 자른 각재의 끝 면이 뒤집히거나 나뉜 것', () => {
  /** 800 × 60 × 45 각재의 두 끝을 두께 쪽으로 나란히 45° 자른다. 구멍은 x = 230, 앞(z = 0)에서 15. back: 끝 면의 조각마다 앞뒤를 뒤집나 */
  const bar = (split: boolean, back: (end: 0 | 1, bit: number) => boolean): PlateBarWork[] => {
    const e = moved(drilled([800, 60, 45], [{ on: 'y-', at: [230, 15], r: 3, depth: 20 }]), ([x, y, z]) => [x < 0.01 ? z : x > 799.99 ? 755 + z : x, y, z]);
    const faces = e.faces!.flatMap((f): FaceSpec[] => {
      const xs = f.loops[0]!.map((v) => e.pts![v]![0] * 25.4);
      const end = xs.every((x) => x < 46) ? 0 : xs.every((x) => x > 754) ? 1 : null;
      if (end === null) return [f];
      const bits = split ? [[0, 1, 2], [0, 2, 3]].map((l) => l.map((k) => f.loops[0]![k]!)) : [f.loops[0]!];
      return bits.map((l, k) => ({ ...f, loops: [back(end, k) ? [...l].reverse() : l] }));
    });
    const scene = skpToScene(vffOf({ defs: [{ name: '각재', kind: 'component', ents: { ...e, faces } }], root: { insts: [{ kind: 'component', def: 0, m: T(spin(25)) }] }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as unknown as Model), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
    return (sceneToPlates(scene, 'a.skp', { ...openingScope(scene), plates: { label: '{0}', guess: false } }).plates as PlateList).rows[0]!.works!;
  };
  /** 끝마다: 각과, 구멍에서 그 끝까지, 구멍에서 짧은 쪽의 면까지 */
  const said = (works: PlateBarWork[]): string[] => {
    const [x, z] = works.find((w) => w.kind === 'hole')!.at;
    return works.filter((w) => w.kind === 'miter').map((w) => `${w.angle}° ${w.face ? 800 - x : x} ${w.short === 4 ? z : 45 - z}`).sort();
  };
  // x = 0 쪽은 z = 45에서 짧고, 맞은편은 z = 0에서 짧다
  const ANSWER = ['45° 230 30', '45° 570 15'];
  it('뒤집힌 끝을 맞은편 끝의 것으로 읽지 않고, 한 조각만 뒤집혀도 각을 적는다', () => {
    expect([bar(false, () => false), bar(false, (end) => end === 1), bar(true, (_, k) => k === 0), bar(true, (end) => end === 0)].map(said)).toEqual([ANSWER, ANSWER, ANSWER, ANSWER]);
  });
});

const MM: OrderAbout = { per: 1, unit: 'mm', comma: false, rimmed: true, taped: true, cutting: true, split: true };
const [A, B] = [{ no: 1, name: '옷장' }, { no: 2, name: '책장' }];
const tape = (whole = true, mat = '띠', thick = 1) => ({ mat, thick, whole });
const part = (no: number, more: Partial<OrderPart> = {}): OrderPart => ({ no, names: [`판 ${no}`], mats: ['흰색'], bar: false, size: [600, 400, 18], cut: [600, 400], grain: true, sides: [[], [], [], []], tapes: [], holes: 0, grooves: 0, notes: [], each: [{ unit: A, who: 0 }], ...more });
const PARTS: OrderPart[] = [
  part(1, { names: ['옆판', '=끝판'], cut: [598, 399], sides: [[tape()], [tape()], [tape()], []], tapes: ['띠'], holes: 4, each: [{ unit: B, who: 1 }, { unit: A, who: 0 }, { unit: A, who: 0 }] }),
  part(2, { size: [900.25, 300, 18], cut: [900.25, 300], grain: false, sides: [[], [], [tape(false)], [tape(true, '띠'), tape(false, '검은 띠', 0)]], tapes: ['띠', '검은 띠'], notes: ['1번과 거울 모양'], each: [{ unit: null, who: 0 }, { unit: B, who: 0 }] }),
  part(3, { cut: null }),
  part(4, { bar: true, size: [1200, 60, 45], cut: [1200, 60], mats: ['소나무'], grooves: 2 }),
];
const form = (what: Field[], more: Partial<OrderForm> = {}): OrderForm => ({ ...firstForm('x'), cols: what.map((w) => ({ what: w, head: '' })), ...more });
const rows = (f: OrderForm, about = MM): unknown[] => order(f, PARTS, about).sheets.map((s) => [s.name, ...s.rows.map((r) => r.join('|'))]);

describe('599차: 재단 의뢰표의 셈', () => {
  it('줄을 부품 · 가구 · 낱개로 나누고, 이름은 그 줄에 든 부품의 것이다', () => {
    const cols: Field[] = ['no', 'name', 'furn', 'suite', 'count'];
    expect(rows(form(cols))).toEqual([['부품', '1|옆판 / =끝판|1 × 2, 2|옷장 / 책장|3', '2|판 2|2, 어느 가구에도 들지 않음|책장|2', '3|판 3|1|옷장|1', '4|판 4|1|옷장|1']]);
    expect(rows(form(cols, { lines: 'furn', sort: 'furn' }))).toEqual([['부품', '1|옆판|1|옷장|2', '3|판 3|1|옷장|1', '4|판 4|1|옷장|1', '1|=끝판|2|책장|1', '2|판 2|2|책장|1', '2|판 2|어느 가구에도 들지 않음||1']]);
    expect(rows(form(['no', 'count'], { lines: 'each', parts: 'flat', split: 'furn' }))).toEqual([['1 옷장', '1|1', '1|1', '3|1'], ['2 책장', '1|1', '2|1'], ['어느 가구에도 들지 않음', '2|1']]);
  });
  it('적는 것이 같은 부품을 묶어도 재질이나 두께가 다르면 묶지 않는다', () => {
    const more = [...PARTS, part(5), part(6, { size: [600, 400, 15] }), part(7, { mats: ['검정'] })];
    const got = order(form(['long', 'wide', 'no', 'count'], { lines: 'same', parts: 'flat' }), more, MM);
    expect([got.sheets[0]!.rows, got.count, got.warns]).toEqual([[[600, 400, '1, 3, 5', 5], [900.25, 300, 2, 2], [600, 400, 6, 1], [600, 400, 7, 1]], 9, expect.arrayContaining(['재질이나 두께가 다른 부품이 한 시트에 있는데 그것을 적는 칸이 없습니다.'])]);
  });
  it('변마다의 엣지: 일부면 그렇게 적고 수에는 넣지 않는다. 표시와 테이프의 두께로도 적는다', () => {
    const cols: Field[] = ['top', 'low', 'left', 'longs', 'shorts', 'tape'];
    const one = (more: Partial<OrderForm>): unknown => rows(form(cols, { parts: 'flat', ...more })).flat().slice(1, 3);
    expect([one({}), one({ edge: 'mark' }), one({ edge: 'thick' })]).toEqual([['띠||띠|1|2|띠', '띠(일부)|띠 / 검은 띠(일부)||1|0|띠 / 검은 띠'], ['O||O|1|2|띠', 'O(일부)|O / O(일부)||1|0|띠 / 검은 띠'], ['1||1|1|2|띠', '1(일부)|1 / 검은 띠(일부)||1|0|띠 / 검은 띠']]);
  });
  it('단위와 자릿수, 정한 글. 수로 쓸 수 있는 글만 수다. 재질과 두께마다의 시트에서 각재는 단면으로 나눈다', () => {
    const f = form(['sawLong', 'sawWide', 'thick', 'unit', 'grain', 'holes', 'grooves', 'text', 'blank'], { unit: 'cm', digits: '.1', split: 'mat', sort: 'long', free: '무관' });
    f.cols[7]!.text = '007';
    expect(rows(f)).toEqual([['흰색 1.8 cm', '90|30|1.8|cm|무관|0|0|007|', '59.8|39.9|1.8|cm|길이 방향|4|0|007|', '||1.8|cm|길이 방향|0|0|007|'], ['소나무 6 × 4.5 cm', '120|6|4.5|cm|길이 방향|0|2|007|']]);
    f.cols[7]!.text = '12';
    expect(order(f, PARTS, MM).sheets[0]!.rows[0]![7]).toBe(12);
  });
  it('서식대로는 적지 못하는 것을 모두 말한다', () => {
    const warns = (f: OrderForm, about: Partial<OrderAbout> = {}): string[] => order(f, PARTS, { ...MM, ...about }).warns;
    expect(warns(form(['mat', 'thick', 'sawLong', 'long'], { digits: '.0', parts: 'flat' }))).toEqual(['각재 1개는 넣지 않습니다.', '「개수」 칸이 없는데 부품이 둘 넘게 든 줄이 2개 있습니다.', '재단 크기를 셈하지 못한 부품 1종은 재단 길이와 폭을 비웠습니다. 까닭은 「부품」 목록에 있습니다.', '반올림해 크기가 0.05 mm보다 많이 달라진 부품이 1종 있습니다.', '엣지를 붙일 부품이 있는데 어느 변인지 적는 칸이 없습니다.', '비고에 적을 것이 있는 부품이 1종 있는데 「비고」 칸이 없습니다.']);
    expect(warns(form(['count', 'top', 'furn', 'sawLong', 'note'], { split: 'mat', edge: 'thick' }), { split: false, cutting: false })).toEqual(['CSV에는 시트가 없습니다. 재질과 두께, 가구를 적는 칸이 없으면 CSV에서는 어느 시트의 줄인지 알 수 없습니다.', '재단 크기를 셈하지 못한 부품 1종은 재단 길이와 폭을 비웠습니다. 까닭은 「부품」 목록에 있습니다.', '테이프의 두께를 넣지 않아 재단 크기가 마감 크기와 같습니다. 두께는 「옆면 재질과 엣지」에서 넣습니다.', '변의 일부에만 엣지가 있는 부품이 1종 있습니다. 변의 칸에는 「(일부)」를 붙이고, 변의 수에는 넣지 않습니다.', '두께를 넣지 않은 테이프는 재질의 이름을 적었습니다.', '가구가 하나뿐이거나 나누지 못한 모형이라 가구의 칸이 비었습니다.']);
    expect(warns(form(['no', 'count', 'mat', 'thick'], { lines: 'furn', parts: 'bar' }))).toEqual(['판 6개는 넣지 않습니다.', '가구마다 줄을 나눴는데 어느 가구의 것인지 적는 칸이 없습니다.']);
    expect(warns(firstForm('x'))).toEqual(['재단 크기를 셈하지 못한 부품 1종은 재단 길이와 폭을 비웠습니다. 까닭은 「부품」 목록에 있습니다.', '변의 일부에만 엣지가 있는 부품이 1종 있습니다. 변의 칸에는 「(일부)」를 붙이고, 변의 수에는 넣지 않습니다.']);
  });
});

describe('599차: 엑셀 파일', () => {
  it('글은 글로, 수는 수로 적고 XML에 둘 수 없는 글자도 되읽힌다', async () => {
    const b = new Uint8Array(await (await xlsx([{ name: 'A/B', rows: [['이름', '=1+1', 3.5], ['', ' <&>"\n']] }, { name: 'a-b', rows: [] }])).arrayBuffer());
    const files = new Map(readZipDirectory(b)!.map((x) => [x.name, new TextDecoder().decode(readZipItem(b, x))]));
    expect([...files.keys()]).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml']);
    expect(files.get('xl/workbook.xml')).toContain('<sheets><sheet name="A-B" sheetId="1" r:id="rId1"/><sheet name="a-b (2)" sheetId="2" r:id="rId2"/></sheets>');
    const text = (at: string, s: string): string => `<c r="${at}" t="inlineStr"><is><t xml:space="preserve">${s}</t></is></c>`;
    expect(files.get('xl/worksheets/sheet1.xml')).toContain(`<sheetData><row r="1">${text('A1', '이름')}${text('B1', '=1+1')}<c r="C1"><v>3.5</v></c></row><row r="2">${text('B2', ' &lt;&amp;&gt;&quot;\n')}</row></sheetData>`);
    expect([xlsxText('_x0041_ \u0001\ud800🪑\r\n'), xlsxText('_x00_')]).toEqual(['_x005F_x0041_ _x0001_\ufffd🪑\n', '_x00_']);
  });
  it('시트의 이름은 31자까지, 쓸 수 없는 글자와 겹친 이름은 고친다', () => {
    const long = '가'.repeat(30);
    const got = sheetNames([`${long}🪑`, `${long}🪑🪑`, "'a[1]:b?'", 'History', '', ' ', 'Oak 18 mm', 'OAK 18 MM']);
    expect(got).toEqual([long, `${'가'.repeat(27)} (2)`, 'a-1--b-', 'History (2)', 'Sheet', 'Sheet (2)', 'Oak 18 mm', 'OAK 18 MM (2)']);
    expect(got.every((s) => s.length < 32)).toBe(true);
  });
});
