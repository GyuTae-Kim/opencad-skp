/**
 * 566차: 재단 배치에 쓴 값 기억하기(src/app/neststore.ts). 실제 화면에서 이어지는 것은 platesview563.test.ts.
 * (ㄱ) 적은 것을 그대로 읽고, 미터와 피트·인치, 다른 파일의 묶음, 모르는 칸을 서로 지우지 않는다
 * (ㄴ) 읽을 수 없는 값은 그 칸만 처음 값으로
 * (ㄷ) 소수점을 쓰는 법이 다른 언어로 바꿔도 같은 길이다
 * (ㄹ) 재질 이름은 저장하지 않는다
 */
import { describe, expect, it } from 'vitest';
import { loadNest, lotMark, NEST_FIRST, NEST_KEY, saveNest, type NestValues, type OwnBoard } from '../../src/app/neststore';
import { DEFAULT_UNITS, parseLength } from '../../src/app/units';

const store = (raw?: unknown): Storage & { m: Map<string, string> } => {
  const m = new Map<string, string>(raw === undefined ? [] : [[NEST_KEY, typeof raw === 'string' ? raw : JSON.stringify(raw)]]);
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage & { m: Map<string, string> };
};
const typed = (length: string, width: string, kerf: string, trim: string): NestValues['typed'] => ({ length, width, kerf, trim });
const own = (length: string, width = '', turn: OwnBoard['turn'] = '', kerf = '', trim = ''): OwnBoard => ({ length, width, turn, kerf, trim });
const FIRST = { typed: NEST_FIRST.mm, turn: false, lots: new Map() };

describe('566차: 배치 값 기억하기', () => {
  it('적은 것을 그대로 읽는다. 단위마다 따로이고, 다른 묶음과 모르는 칸은 남는다', () => {
    const s = store({ v: 1, later: { a: 1 }, mm: { future: 7 } });
    const [a, b, c] = ['18.0|["참나무"]', '6.0|["참나무"]', '9.0|[]'].map(lotMark) as [string, string, string];
    const first = { typed: typed('2.8 m', '2070', '3.2', '0'), turn: true, lots: new Map([[a, own('')], [b, own('2500', '1250', '0')]]) };
    saveNest(s, 'mm', false, first);
    expect(loadNest(s, 'mm', false)).toEqual({ ...first, lots: new Map([[b, own('2500', '1250', '0')]]) });
    expect(loadNest(s, 'in', false)).toEqual({ typed: NEST_FIRST.in, turn: false, lots: new Map() });
    saveNest(s, 'in', false, { typed: typed('8\'', '48', '5/32', '1/4'), turn: false, lots: new Map() });
    // 다른 파일의 묶음을 더해도 앞의 것은 남고, 비우면 없어진다
    saveNest(s, 'mm', false, { ...first, lots: new Map([[c, own('', '', '1')]]) });
    expect([...loadNest(s, 'mm', false).lots.keys()]).toEqual([b, c]);
    saveNest(s, 'mm', false, { ...first, lots: new Map([[b, own('')]]) });
    expect([...loadNest(s, 'mm', false).lots]).toEqual([[c, own('', '', '1')]]);
    expect(loadNest(s, 'in', false).typed).toEqual(typed('8\'', '48', '5/32', '1/4'));
    expect(JSON.parse(s.m.get(NEST_KEY)!)).toMatchObject({ v: 1, later: { a: 1 }, mm: { future: 7 } });
  });
  it('569차 묶음의 톱날 폭과 가장자리 여유: 비워 둔 것은 전과 같은 꼴로 적고, 앞 판이 적은 것도 읽는다', () => {
    const s = store();
    const [a, b, c] = ['a', 'b', 'c'].map(lotMark) as [string, string, string];
    const lots = new Map([[a, own('2500', '', '0')], [b, own('', '', '', '3.2')], [c, own('', '1250', '', '0', '1/2 in')]]);
    saveNest(s, 'mm', false, { ...FIRST, lots });
    expect([...loadNest(s, 'mm', false).lots]).toEqual([...lots]);
    // 568차까지의 판은 앞의 네 칸만 읽는다
    expect((JSON.parse(s.m.get(NEST_KEY)!) as { mm: { l: unknown[][] } }).mm.l).toEqual([[a, '2500', '', '0'], [b, '', '', '', '3.2', ''], [c, '', '1250', '', '0', '1/2 in']]);
    // 그 칸이 깨졌으면 그 묶음을 버린다(톱날 폭과 여유는 0이어도 되고, 길이와 폭은 안 된다)
    const at = (...x: unknown[]): unknown => loadNest(store({ v: 1, mm: { l: [[a, ...x]] } }), 'mm', false).lots.get(a);
    expect([at('2500', '', '', 'x', ''), at('2500', '', '', '', '-1'), at('2500', '', '', 3, ''), at('0', '', '', '3', ''), at('2500', '', ''), at('', '', '', '', '')]).toEqual([undefined, undefined, undefined, undefined, own('2500'), undefined]);
  });
  it('묶음은 새로 쓴 것부터 100개까지만 둔다', () => {
    const s = store();
    for (let k = 0; k < 6; k++) saveNest(s, 'mm', false, { ...FIRST, lots: new Map(Array.from({ length: 20 }, (_, i) => [lotMark(`${k}-${i}`), own(String(1000 + i))])) });
    const { lots } = loadNest(s, 'mm', false);
    expect([lots.size, lots.has(lotMark('0-19')), lots.has(lotMark('1-0')), lots.has(lotMark('5-19'))]).toEqual([100, false, true, true]);
  });
  it('재질 이름은 저장하지 않고 지문만 둔다', () => {
    const s = store();
    saveNest(s, 'mm', false, { ...FIRST, lots: new Map([[lotMark('18.0|["비밀 참나무"]'), own('2500')]]) });
    expect(s.m.get(NEST_KEY)).not.toMatch(/비밀|참나무/);
    expect(new Set(Array.from({ length: 2000 }, (_, k) => lotMark(`${k / 10}|["m${k % 7}"]`))).size).toBe(2000);
  });
  it('읽을 수 없는 칸은 그 칸만, 함께 쓸 수 없으면 모두 처음 값이다', () => {
    const f = (...x: unknown[]): unknown => loadNest(store({ v: 1, mm: { f: x, t: true } }), 'mm', false).typed;
    expect(f('2500', 'x', '-1', null)).toEqual(typed('2500', '1220', '4', '10'));
    expect(f('0', '1250', '0', '0')).toEqual(typed('2440', '1250', '0', '0'));
    expect(f('9'.repeat(41), 1250, ['4'], '12')).toEqual(typed('2440', '1220', '4', '12'));
    expect(f('2500', '1250', '4', '700')).toEqual(NEST_FIRST.mm);
    for (const raw of ['', '{"v":1', 'null', '[1]', '7', { v: 1, mm: [] }, { v: 1, mm: { f: 'abcd', t: 1, l: {} } }, { v: 1, mm: { f: {}, l: [null, 3, ['x', '1', '1', ''], ['0000000g', '1', '1', ''], ['00000001', '0', '', ''], ['00000001', '1', '1', 'x'], ['00000001', '', '', ''], ['00000001']] } }])
      expect([raw, loadNest(store(raw), 'mm', false)]).toEqual([raw, FIRST]);
    expect(loadNest(null, 'mm', false)).toEqual(FIRST);
    // 처음 값의 표는 바뀌지 않는다
    loadNest(null, 'mm', false).typed.length = '1';
    expect(NEST_FIRST.mm.length).toBe('2440');
  });
  it('더 새 판이 적은 것은 읽지도 덮지도 않고, 저장이 막혀도 던지지 않는다', () => {
    const raw = JSON.stringify({ v: 2, mm: { f: ['1', '1', '0', '0'] } });
    const s = store(raw);
    expect(loadNest(s, 'mm', false)).toEqual(FIRST);
    saveNest(s, 'mm', false, { ...FIRST, turn: true });
    expect(s.m.get(NEST_KEY)).toBe(raw);
    const shut = { getItem: () => { throw new Error('막힘'); }, setItem: () => { throw new Error('막힘'); } } as unknown as Storage;
    expect(loadNest(shut, 'mm', false)).toEqual(FIRST);
    expect(() => saveNest(shut, 'mm', false, FIRST)).not.toThrow();
    expect(() => saveNest(null, 'mm', false, FIRST)).not.toThrow();
  });
  it('소수점을 쓰는 법이 다른 언어에서 읽어도 같은 길이다', () => {
    const mark = lotMark('a');
    let seen = 0;
    for (const unit of ['mm', 'in'] as const)
      for (const from of [false, true]) {
        const text = (x: string): string => (from ? x.replace('.', ',') : x);
        const s = store();
        const v = { typed: typed(text('1220.5'), '1/2 m', text('3.2'), '0'), turn: false, lots: new Map([[mark, own(text('700.25'), '600')]]) };
        if (unit === 'in') v.typed.width = '48 1/2';
        else v.typed.width = '610 mm';
        saveNest(s, unit, from, v);
        const read = loadNest(s, unit, !from);
        const mm = (x: string, comma: boolean): number => parseLength(x, { ...DEFAULT_UNITS, lengthUnit: unit === 'in' ? 'inch' : 'mm' }, comma)!;
        for (const [a, b] of [...(['length', 'width', 'kerf', 'trim'] as const).map((k) => [v.typed[k], read.typed[k]] as const), [v.lots.get(mark)!.length, read.lots.get(mark)!.length] as const]) {
          expect(mm(b, !from)).toBeCloseTo(mm(a, from), 3);
          seen++;
        }
        // 점도 쉼표도 없는 글은 친 그대로
        expect([read.typed.width, read.lots.get(mark)!.width]).toEqual([v.typed.width, '600']);
      }
    expect(seen).toBe(20);
  });
});
