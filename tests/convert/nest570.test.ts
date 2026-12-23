/**
 * 570차: 재단 배치에서 자르고 남는 토막(src/convert/nest.ts의 rest·offcutsOf, nestdxf.ts의 LEFTOVER 도면층). 화면·CSV·옮겨 적기는 tests/app/platesview563.test.ts
 * (ㄱ) 손으로 답을 아는 꼴: 크기는 톱날 폭과 가장자리 여유를 뺀 것, 가로가 결 방향, 다시 쓸 만한 것(mm 모형 100 × 300 이상, 인치 모형 4 × 12 in 이상)만
 * (ㄴ) 무작위: 그림의 자르는 줄대로 하나씩 잘라 보면 부품 말고 남는 네모와 하나도 빠짐없이 같다. 부품과 톱날 폭만큼 떨어져 있고 여유 안이다(배치 코드와 따로 만든 셈 — tests/nestcheck.ts)
 * (ㄷ) DXF: 토막은 LEFTOVER 도면층에 제자리·제 크기로, 글은 크기만. 말을 주지 않으면 그리지 않는다
 */
import { describe, expect, it } from 'vitest';
import type { PlateLoop, PlateRow } from '../../src/app/protocol';
import { nestLots, nestSteps, OFFCUT, offcutsOf, type NestPlan, type NestScrap, type NestSetup } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { readDxf } from '../dxfread';
import { faults, remains } from '../nestcheck';

const row = (l: number, w: number, count = 1, t = 18): PlateRow => ({ names: [`${l}x${w}`], count, size: [l, w, t], mats: [], edges: [], tags: [], nodes: [], holes: 0, depths: [] });
const board = (length: number, width: number, kerf = 4, trim = 10, turn = false): NestSetup => ({ length, width, kerf, trim, turn });
const run = <A>(g: Generator<void, A>): A => {
  for (;;) {
    const r = g.next();
    if (r.done) return r.value;
  }
};
const nest = (rows: PlateRow[], setup: NestSetup, scraps: NestScrap[] = []): NestPlan => run(nestSteps(rows, setup, new Map(), new Map(), null, new Map([[nestLots(rows)[0]!.key, scraps]])));
const sizes = (p: NestPlan, unit: 'mm' | 'in' = 'mm'): string[][] => p.groups.flatMap((g) => g.sheets.map((s) => offcutsOf(s, unit).map((r) => `${+r.length.toFixed(2)}x${+r.width.toFixed(2)}`)));
const loopsOf = (rows: PlateRow[]): PlateLoop[][] => rows.map(({ size: [l, w] }) => [{ layer: 'OUTLINE', segs: ([[0, 0], [l, 0], [l, w], [0, w]] as [number, number][]).map((a, k, all) => ({ kind: 'line' as const, a, b: all[(k + 1) % 4]! })) }]);

describe('570차: 자르고 남는 토막', () => {
  it('크기는 톱날 폭과 여유를 뺀 것이고 가로가 결 방향이다', () => {
    // 여유 10을 뺀 980 × 480에 부품 하나. 길이로 자르면 오른쪽에 980 − 400 − 4 = 576
    expect(sizes(nest([row(400, 480)], board(1000, 500)))).toEqual([['576x480']]);
    // 폭으로 자르면 위에 480 − 300 − 4 = 176
    expect(sizes(nest([row(980, 300)], board(1000, 500)))).toEqual([['980x176']]);
    // 톱날 폭과 여유가 0이면 뺀 만큼 그대로
    expect(sizes(nest([row(400, 500)], board(1000, 500, 0, 0)))).toEqual([['600x500']]);
    // 가진 토막에 앉혀도 같다: 820 × 420 토막의 여유 안 800 × 400에서 398을 쓰고 남은 398
    expect(sizes(nest([row(398, 400)], board(2440, 1220), [{ length: 820, width: 420, count: 1 }]))).toEqual([['398x400']]);
  });
  it('짧은 쪽과 긴 쪽이 모두 기준 이상인 것만 토막으로 친다(인치 모형은 4 × 12 in)', () => {
    expect(OFFCUT).toEqual({ mm: [100, 300], in: [4, 12] });
    const rest = (...l: [number, number][]) => ({ rest: l.map(([w, h]): [number, number, number, number] => [0, 0, w, h]) });
    const kept = (unit: 'mm' | 'in', ...l: [number, number][]): string[] => offcutsOf(rest(...l), unit).map((r) => `${r.length}x${r.width}`);
    expect(kept('mm', [300, 100], [100, 300], [299, 100], [300, 99], [2000, 99], [150, 299], [500, 200])).toEqual(['500x200', '300x100', '100x300']);
    expect(kept('in', [304.8, 101.6], [101.6, 304.8], [300, 100], [304, 101.6], [304.8, 101])).toEqual(['304.8x101.6', '101.6x304.8']);
  });
  it('무작위: 그림의 줄대로 잘라 보아 부품을 빼고 남는 네모와 하나도 빠짐없이 같다', () => {
    let a = 570;
    const r = (): number => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const int = (x: number, y: number): number => x + Math.floor(r() * (y - x + 1));
    const tally = { sheets: 0, scraps: 0, rests: 0, kept: 0 };
    for (let n = 0; n < 60; n++) {
      const setup = board(int(600, 1600), int(400, 900), [0, 3.2, 4][n % 3]!, [0, 10][n % 2]!, n % 4 > 1);
      const { trim } = setup;
      const rows = Array.from({ length: int(1, 5) }, () => row(int(60, 550), int(50, 350), int(1, 4)));
      // 여유 안에 꼭 맞는 부품과, 남는 폭이 톱날 폭보다 좁은 부품도
      if (n % 5 === 0) rows.push(row(setup.length - 2 * trim - [0, 2, 3.2, 4, 104][n % 25 / 5]!, 200));
      const plan = nest(rows, setup, n % 3 ? [] : [{ length: int(300, 700), width: int(200, 500), count: 2 }]);
      for (const g of plan.groups)
        for (const s of g.sheets) {
          const at = { ...setup, ...s.scrap };
          const rest = s.rest.map(([x, y, dx, dy]) => ({ row: -1, x, y, dx, dy, turned: false }));
          // 그림의 줄대로 하나씩 잘라 부품을 빼고 남는 네모와 하나도 빠짐없이 같다
          const by = (l: readonly (readonly number[])[]): number[][] => l.map((b) => b.map((v) => +v.toFixed(3))).sort((p, q) => p[0]! - q[0]! || p[1]! - q[1]!);
          expect([n, faults([...s.pieces, ...rest], at), by(s.rest)]).toEqual([n, [], by(remains(s.pieces, s.cuts, at))]);
          tally.sheets++;
          tally.rests += rest.length;
          tally.kept += offcutsOf(s, 'mm').length;
          if (s.scrap) tally.scraps++;
        }
    }
    expect(tally).toEqual({ sheets: 123, scraps: 32, rests: 438, kept: 141 });
  });
  it('DXF: LEFTOVER 도면층에 제자리·제 크기로 두고 크기를 적는다. 말을 주지 않으면 그리지 않는다', () => {
    const rows = [row(700, 300, 3), row(400, 480)];
    for (const [unit, k] of [['mm', 1], ['in', 25.4]] as const) {
      // 줄의 크기는 mm, 윤곽은 파일 단위
      const plan = nest(rows, board(1000, 500));
      const shapes = loopsOf(rows.map((r) => ({ ...r, size: r.size.map((v) => v / k) as [number, number, number] })));
      const make = (rest?: (l: number, w: number) => string): ReturnType<typeof readDxf> => readDxf(run(nestDxfSteps(plan, shapes, rows.map((r) => r.size), unit, { names: ['가', '나'], sheet: String, ...(rest ? { rest } : {}) })));
      const [with_, without] = [make((l, w) => `남음 ${Math.round(l)}x${Math.round(w)}`), make()];
      const span = (l: { pts?: readonly (readonly number[])[] }): number[] => [0, 1].flatMap((c) => [Math.min, Math.max].map((f) => l.pts!.map((p) => p[c]!).reduce((x, y) => f(x, y)) * k));
      const sheets = with_.rings.filter((x) => x.layer === 'SHEET').map(span);
      const left = with_.rings.filter((x) => x.layer === 'LEFTOVER').map(span);
      const want = plan.groups.flatMap((g) => g.sheets).flatMap((s, i) => offcutsOf(s, unit).map((q) => [sheets[i]![0]! + q.x, sheets[i]![0]! + q.x + q.length, sheets[i]![2]! + q.y, sheets[i]![2]! + q.y + q.width]));
      expect([unit, left.length > 1, left.map((b) => b.map((v) => +v.toFixed(2)))]).toEqual([unit, true, want.map((b) => b.map((v) => +v.toFixed(2)))]);
      expect(with_.texts.map((t) => t.text).filter((t) => t.startsWith('남음'))).toEqual(want.map(([x0, x1, y0, y1]) => `남음 ${Math.round(x1! - x0!)}x${Math.round(y1! - y0!)}`));
      // 글은 제 토막 안에서 시작한다
      with_.texts.filter((t) => t.text.startsWith('남음')).forEach((t, i) => expect([t.at[0] * k >= left[i]![0]!, t.at[0] * k < left[i]![1]!, t.at[1] * k > left[i]![2]!, t.at[1] * k < left[i]![3]!]).toEqual([true, true, true, true]));
      expect([without.rings.some((x) => x.layer === 'LEFTOVER'), without.texts.some((t) => t.text.startsWith('남음')), without.rings.length]).toEqual([false, false, with_.rings.length - left.length]);
    }
  });
});
