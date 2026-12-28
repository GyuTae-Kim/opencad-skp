/**
 * 629차: 비스듬히 끝난 두 토막을 마주 대기(src/convert/mitre.ts)와 상판을 나누는 셈의 원판 수(src/app/topjob.ts packAll), 차례로 고칠 때 한 번 읽은 장면을 나눠 쓰기(src/convert/platesjob.ts FitMemo). 답은 손으로 셈한 것이다
 */
import { expect, it } from 'vitest';
import { packAll } from '../src/app/topjob';
import type { FitAsk, PlateList } from '../src/app/protocol';
import { clumps, mateOf, trimmedBy } from '../src/convert/mitre';
import { fittedPlates } from '../src/convert/platesjob';
import { kitchen } from './deedents';
import { scopeOf } from './finishents';

type P2 = [number, number];
const [left, mid, right]: P2[][] = [[[0, 0], [700, 0], [1300, 600], [0, 600]], [[600, 0], [1100, 0], [1700, 600], [0, 600]], [[600, 0], [1300, 0], [1300, 600], [0, 600]]];
const piece = (flat: P2[]) => ({ size: [flat.reduce((m, p) => Math.max(m, p[0]), 0), 600] as [number, number], why: [], flat });
const rules = { sheets: [{ l: 2440, w: 1220 }], trim: 0, kerf: 4, grain: 'leg' as const };

it('같은 쪽으로 기운 두 끝은 반 바퀴 돌려 톱날만큼 떼어 맞대고, ㄱ자 하나를 나눈 두 토막은 뒤집어야 맞아 맞물리지 않는다', () => {
  const got = mateOf(left!, mid!, 4)!;
  expect([got.size.map((v) => Math.round(v * 100) / 100), got.seats[0].half !== got.seats[1].half, Math.round(got.less * 100) / 100]).toEqual([[1300 + 1700 - 600 + 4 * Math.SQRT2, 600].map((v) => Math.round(v * 100) / 100), true, Math.round((604 - 4 * Math.SQRT2) * 100) / 100]);
  expect(mateOf(left!, right!, 4)).toBeNull();
  // 곧게 끝난 판에는 할 것이 없다
  expect(mateOf([[0, 0], [900, 0], [900, 600], [0, 600]], left!, 4)).toBeNull();
});
it('상판의 원판 수: 마주 대어 줄 때만 짝을 쓰고 말하며, 한 장에 그냥 들면 쓰지 않는다', () => {
  expect(packAll([left!, mid!, right!].map(piece) as never, rules)).toEqual({ sheets: [{ of: 0, own: [0, 1, 2], mates: [[0, 1]] }], exact: true });
  expect(packAll([left!, mid!, right!].map(piece) as never, { ...rules, sheets: [{ l: 2440, w: 1830 }] })).toEqual({ sheets: [{ of: 0, own: [0, 1, 2] }], exact: true });
  // 45°가 아닌 토막(flat 없음)은 전과 같다
  expect(packAll([left!, mid!, right!].map(piece).map(({ size, why }) => ({ size, why })) as never, rules).sheets).toHaveLength(2);
});
it('배치도: 두른 네모가 겹친 짝은 하나로 묶고, 저마다 비스듬한 줄까지만 그린다', () => {
  const [a, b] = [{ x: 0, y: 0, dx: 1300, dy: 600 }, { x: 700, y: 0, dx: 1700, dy: 600 }];
  expect(clumps([a, b, { x: 2410, y: 0, dx: 20, dy: 600 }]).map((x) => [x.own, x.box.dx])).toEqual([[[0, 1], 2400], [[2], 20]]);
  const drawn = (r: typeof a): number[][] => trimmedBy(r, [[700, 0, 1300, 600]]).map((p) => p.map(Math.round));
  expect([drawn(a), drawn(b)]).toEqual([[[0, 0], [700, 0], [1300, 600], [0, 600]], [[700, 0], [2400, 0], [2400, 600], [1300, 600]]]);
});
it('차례로 고칠 때 앞의 고침까지 한 장면을 나눠 써도 답이 같고, 앞의 고침을 바꾸면 거기부터 다시 한다', async () => {
  const scene = kitchen([], [['상판', [0, 0, 0], [1200, 600, 30]], ['덮개', [0, 700, 0], [1200, 300, 18]]]);
  const scope = scopeOf(scene);
  const hole = (x: number): FitAsk => ({ adds: [], cuts: [{ i: 0, n: [0, 0, 1], ring: [[x, 200, 30], [x + 60, 200, 30], [x + 60, 260, 30], [x, 260, 30]] }] });
  const memo = { sign: '', asks: [] as string[], made: [] as never[] };
  const run = async (past: FitAsk[], fit: FitAsk, shared: boolean): Promise<unknown> => { const r = await fittedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, fit, past } }, shared ? memo : undefined); return [(r.plates as PlateList).rows.map((x) => [x.names, x.size, x.holes]), r.fitted!.stops]; };
  for (const l of [[hole(100)], [hole(100), hole(300)], [hole(100), hole(300), hole(500)], [hole(200), hole(300)]]) expect(await run(l.slice(0, -1), l.at(-1)!, true)).toEqual(await run(l.slice(0, -1), l.at(-1)!, false));
  // 마지막 것은 앞의 고침이 달라 둘 다 새로 했고, 셋째 것은 버렸다
  expect(memo.made).toHaveLength(2);
  const first = memo.made[0];
  await run([hole(200), hole(300)], hole(700), true);
  expect([memo.made.length, memo.made[0] === first]).toEqual([3, true]);
});
