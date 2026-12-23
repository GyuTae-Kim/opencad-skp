/**
 * 573차: 원뿔과 비스듬한 벽이 든 가공(src/convert/carves.ts · bores.ts · slots.ts · plates.ts) — 앱의 셈을 쓰지 않고 지은 판(tests/carveents.ts)을 손셈과 견준다.
 * (ㄱ) 가공의 종류 × 난 곳 × 끝: 끝이 뾰족한 구멍, 접시 자리, V홈·주먹장 홈·T홈의 크기. 하나로 정해지지 않는 것은 전처럼 있다고만
 * (ㄴ) 무작위: 임의의 자세와 거울, 원을 나눈 수(8·12·24·48), 한 점과 아주 작은 평면으로 끝난 원뿔, 반올림한 좌표
 * (ㄷ) 가공이 아닌 비스듬한 면(연귀·모깎기·휜 판)은 가공으로 읽지 않는다
 * (ㄹ) DXF와 뒤집은 배치, 구멍 맞춤, 두 판 견주기에서도 같은 것으로 본다
 */
import { describe, expect, it } from 'vitest';
import type { PlateList, PlateLoop, PlateRow } from '../../src/app/protocol';
import { nestSteps } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { carveCase, carveDiff, carveSaid, carving, drill, prism, sunk, tee, vee, type Drawn, type P2, type Turned } from '../carveents';
import { readDxf } from '../dxfread';
import { mixedBoard } from '../plateents';
import { mfcOf, vffOf, type Ents, type Model, type V } from '../twowriters';
import { compared, moved, scene } from '../versusents';

const S: V = [500, 300, 18];
function made(m: Model, of: (m: Model) => Uint8Array = vffOf): { list: PlateList; shapes: PlateLoop[][]; text: string } {
  const s = skpToScene(of(m), { name: 'm.skp', outline: true, extras: true, smooth: true });
  const r = sceneToPlates(s, 'm.skp', { ...openingScope(s), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  if (typeof r.plates !== 'object') throw new Error('목록이 없음');
  return { list: r.plates, shapes: r.shapes!, text: new TextDecoder().decode(r.data) };
}
const at = (e: Ents, p: V | number[] = [0, 0, 0]): Model => scene([['가', e, p]]);
const n = (v: number): number => +v.toFixed(2);
/** 읽은 것을 한 줄로. 옆면: 변 자리/앞면에서, 넓은 면: 뒷면이면 「뒤」 */
const brief = ({ bores = [], slots = [], carves = [], side, tilt, depths }: PlateRow): string[] => [
  ...bores.map((b) => `구멍 ${'왼오위아'[b.side]}${n(b.at)}/${n(b.z)} ${n(b.d)}×${n(b.depth)}${b.through ? '관통' : ''}${b.tip ? ` 끝 ${n(b.tip.depth)} ${b.tip.angle}°` : ''}${b.sink ? ` 접시 ${n(b.sink.d)} ${b.sink.angle}°` : ''}`),
  ...slots.map((s) => `홈 ${'왼오위아'[s.side]}${n(s.at)}/${n(s.z)} ${[s.len, s.wide, s.depth].map(n).join('×')}${s.open ? ` 트임${s.open}` : ''}${s.shape ? ` ${s.shape.form}${n(s.shape.foot)}${s.shape.neck ? ` 목${n(s.shape.neck)}` : ''}${s.shape.angle ? ` ${s.shape.angle}°` : ''}` : ''}`),
  ...carves.map((c) => `${c.back ? '뒤 ' : ''}${c.kind === 'tip' ? `뾰족 ${n(c.d!)}×${n(c.depth)} 끝 ${n(c.tip!)} ${c.angle}°` : c.kind === 'sink' ? `접시 ${n(c.d!)}→${n(c.hole!)} ${c.from ? `${n(c.from)}~` : ''}${n(c.depth)} ${c.angle}°` : `${c.shape!.form} ${[c.len!, c.wide!, c.depth].map(n).join('×')} 바닥${n(c.shape!.foot)}${c.shape!.neck ? ` 목${n(c.shape!.neck)}` : ''}${c.shape!.angle ? ` ${c.shape!.angle}°` : ''}`}`),
  ...(depths.length ? [`깊이 ${depths.join()}`] : []),
  ...(side ? ['옆면에 더'] : []),
  ...(tilt ? ['비스듬한 데'] : []),
];
const one = (turned: Turned[], cuts: Drawn[] = [], o?: Parameters<typeof carving>[3]): string[] => brief(made(at(carving(S, turned, cuts, o))).list.rows[0]!);
const top = (prof: Turned['prof'], o: Partial<Turned> = {}): Turned => ({ on: 'top', at: [100, 120], prof, ...o });
const edge = (prof: Turned['prof'], o: Partial<Turned> = {}): Turned => ({ on: 'y-', at: [100, 9], prof, ...o });
const groove = (on: Drawn['on'], s: P2, prof: P2[], along: 'u' | 'v' = 'u'): Drawn => ({ on, along, s, prof });

// 손셈: 118°의 끝은 반지름 ÷ tan 59°(4 → 2.40, 5 → 3.00), 90°는 반지름 그대로. V의 각은 2 atan(반 폭 ÷ 깊이)
const CASES: [name: string, turned: Turned[], cuts: Drawn[], said: string[]][] = [
  ['옆면: 118° 드릴로 막힌 구멍', [edge(drill(4, 30, 118))], [], ['구멍 아100/9 8×30 끝 32.4 118°']],
  ['옆면: 90° 끝이 아주 작은 평면', [edge(drill(4, 30, 90, 0.3))], [], ['구멍 아100/9 8×30 끝 33.7 90°']],
  ['옆면: 접시 자리와 막힌 구멍', [edge(sunk(6, 3, 90, 40))], [], ['구멍 아100/9 6×40 접시 12 90°']],
  ['옆면: 접시 자리와 끝까지 뚫린 구멍', [{ on: 'x+', at: [100, 9], prof: sunk(6, 3, 90, 500), through: true }], [], ['구멍 오100/9 6×500관통 접시 12 90°']],
  ['옆면: 접시 자리와 뾰족한 끝', [edge([...sunk(6, 3, 90, 40), [43, 0]])], [], ['구멍 아100/9 6×40 끝 43 90° 접시 12 90°']],
  ['옆면: 끝에서 끝까지 V홈', [], [groove('y-', [0, 500], vee(9, 8, 0, 4))], ['홈 아0/5 500×8×4 트임3 vee0 90°']],
  ['옆면: 바닥이 있는 막힌 V홈', [], [groove('x+', [50, 250], vee(9, 8, 2, 4))], ['홈 오50/5 200×8×4 vee2 74°']],
  ['옆면: 주먹장 홈', [], [groove('y-', [0, 500], vee(9, 6, 10, 8))], ['홈 아0/6 500×6×8 트임3 dove10']],
  ['옆면: 왼쪽 끝부터 T홈', [], [groove('y-', [0, 300], tee(9, 4, 10, 5, 9))], ['홈 아0/7 300×4×9 트임1 tee10 목5']],
  ['넓은 면: 118° 드릴로 막힌 구멍', [top(drill(5, 6, 118))], [], ['뾰족 10×6 끝 9 118°']],
  ['넓은 면: 곧은 데 없는 원뿔', [top(drill(5, 0, 90))], [], ['뾰족 10×0 끝 5 90°']],
  ['넓은 면: 접시 자리와 관통 구멍', [top(sunk(8, 4, 90, 18), { through: true })], [], ['접시 16→8 4 90°']],
  ['넓은 면: 양쪽 접시 자리', [top([[0, 6], [3, 3], [15, 3], [18, 6]], { through: true })], [], ['접시 12→6 3 90°', '뒤 접시 12→6 3 90°']],
  ['넓은 면: 넓게 판 자리(깊이 3) 아래의 접시 자리', [top([[0, 10], [3, 10], [3, 8], [7, 4], [18, 4]], { through: true })], [], ['접시 16→8 3~7 90°', '깊이 3']],
  ['넓은 면: 앞면과 뒷면의 구멍', [top(drill(5, 6, 118)), { on: 'bot', at: [300, 100], prof: drill(3, 10, 90) }], [], ['뾰족 10×6 끝 9 118°', '뒤 뾰족 6×10 끝 13 90°']],
  ['넓은 면: 끝에서 끝까지 V홈', [], [groove('top', [0, 500], vee(150, 10, 0, 5))], ['vee 500×10×5 바닥0 90°']],
  ['넓은 면: 막힌 V홈', [], [groove('top', [100, 400], vee(150, 10, 0, 5))], ['vee 300×10×5 바닥0 90°']],
  // 평평한 바닥은 전처럼 홈 깊이에도 있다
  ['넓은 면: 바닥이 있는 V홈', [], [groove('top', [0, 200], vee(150, 10, 4, 5), 'v')], ['vee 200×10×5 바닥4 62°', '깊이 5']],
  ['넓은 면: 주먹장 홈', [], [groove('top', [0, 500], vee(150, 12, 20, 8))], ['dove 500×12×8 바닥20', '깊이 8']],
  ['넓은 면: T홈', [], [groove('top', [0, 200], tee(150, 10, 20, 5, 10), 'v')], ['tee 200×10×10 바닥20 목5', '깊이 10']],
  ['넓은 면의 홈 바닥에 난 접시 자리', [top([[0, 6], [3, 3], [15, 3]], { through: true, floor: 0 })], [groove('top', [60, 160], [[0, 100], [3, 100], [3, 140], [0, 140]])], ['접시 12→6 3~6 90°', '깊이 3']],
  // 하나로 정해지지 않거나 크기를 적을 말이 없는 것: 전처럼 있다고만
  ['옆면: 벽 없이 원뿔뿐', [edge(drill(5, 0, 90))], [], ['옆면에 더']],
  ['옆면: 양쪽 모두 접시 자리', [{ on: 'x+', at: [100, 9], prof: [[0, 6], [3, 3], [497, 3], [500, 6]], through: true }], [], ['옆면에 더']],
  ['옆면: 한쪽으로 기운 V홈', [], [groove('y-', [0, 500], [[0, 5], [4, 7], [0, 13]])], ['옆면에 더']],
  ['넓은 면: 한쪽으로 기운 V홈', [], [groove('top', [0, 500], [[0, 145], [5, 147], [0, 155]])], ['비스듬한 데']],
  ['넓은 면: 원뿔 둘이 이어진 구멍', [top([[0, 9], [2, 6], [6, 3], [18, 3]], { through: true })], [], ['비스듬한 데']],
  ['넓은 면: 바닥이 평평한 원뿔', [top([[0, 9], [6, 5]])], [], ['깊이 6', '비스듬한 데']],
  ['넓은 면: 굵은 구멍이 원뿔로 좁아지는 관통 구멍', [top([[0, 9], [5, 9], [10, 4], [18, 4]], { through: true })], [], ['비스듬한 데']],
  ['속이 두 번 꺾인 T홈', [], [groove('top', [0, 500], [[0, 145], [3, 145], [3, 140], [8, 142], [8, 158], [3, 160], [3, 155], [0, 155]])], ['깊이 8', '옆면에 더']],
  ['여덟모 구멍(원으로 그리지 않은 것)', [top(drill(5, 6, 118), { n: 8, plain: true })], [], ['비스듬한 데']],
];
describe('573차: 원뿔과 비스듬한 벽이 든 가공의 크기', () => {
  it.each(CASES)('%s', (_, turned, cuts, want) => {
    expect(one(turned, cuts)).toEqual(want);
  });
  it('늘인 판: 두께로만 늘이면 넓은 면의 각이 바뀌고, 눌려 원이 아니게 된 것은 있다고만 적는다', () => {
    const e = carving(S, [top(drill(5, 6, 90)), edge(drill(4, 30, 118), { at: [300, 9] })], [groove('top', [200, 400], vee(200, 10, 0, 5))]);
    const by = (f: (p: V) => V): string[] => brief(made(at(moved(e, f))).list.rows[0]!);
    // 두께로 1.5배: 반지름 5에 원뿔 깊이 7.5 → 67°
    expect(by(([x, y, z]) => [x, y, 1.5 * z])).toEqual(['뾰족 10×9 끝 16.5 67°', 'vee 200×10×7.5 바닥0 67°', '옆면에 더']);
    expect(by(([x, y, z]) => [1.5 * x, y, z])).toEqual(['vee 300×10×5 바닥0 90°', '옆면에 더', '비스듬한 데']);
    expect(by(([x, y, z]) => [2 * x, 2 * y, 2 * z])).toEqual(['구멍 아600/18 16×60 끝 64.81 118°', '뾰족 20×12 끝 22 90°', 'vee 400×20×10 바닥0 90°']);
  });
  it('무작위로 놓은 판에서 적은 값과 자리, 읽지 못한 것이 있다는 표시가 답과 같다', () => {
    let seed = 573;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const way = (t: number): P2 => [Math.cos(2 * Math.PI * t), Math.sin(2 * Math.PI * t)];
    const bad: string[] = [];
    const tally = { 판: 0, 답: 0, 거울: 0, 비스듬한데: 0, 옆면: 0 };
    for (let k = 0; k < 60; k++) {
      const c = carveCase(roll);
      const [[p, q], [u, v], [x, y]] = [way(roll()), way(roll()), way(roll())];
      const m = [p * u, q * u, -v, p * v * y - q * x, q * v * y + p * x, u * y, p * v * x + q * y, q * v * x - p * y, u * x, roll(), roll(), roll(), 1];
      if (c.mirror) for (const i of [0, 1, 2]) m[i] = -m[i]!;
      const { list, shapes } = made(at(c.ents, m), k % 2 ? mfcOf : vffOf);
      const row = list.rows[0]!;
      const diff = carveDiff(c.size, c.want, carveSaid(row, shapes[0]!), c.mirror, c.slack);
      const flags = !!row.side !== c.side || (c.cut ? !(row.tilt || row.slope) : !!row.tilt !== c.tilt || !!row.slope);
      if (diff || flags) bad.push(`${k} ${c.tags.join()} ${diff} ${flags ? JSON.stringify([row.side, row.tilt, row.slope]) : ''}`);
      tally.판++;
      tally.답 += c.want.length;
      tally.거울 += c.mirror ? 1 : 0;
      tally.비스듬한데 += c.tilt ? 1 : 0;
      tally.옆면 += c.side ? 1 : 0;
    }
    expect(bad).toEqual([]);
    expect(tally).toEqual({ 판: 60, 답: 249, 거울: 26, 비스듬한데: 23, 옆면: 22 });
  });
  it('연귀·모깎기·휜 판의 비스듬한 면은 가공으로 읽지 않는다', () => {
    const arc = (c: P2, r: number, from: number, to: number, m: number): P2[] => Array.from({ length: m + 1 }, (_, i) => { const t = ((from + ((to - from) * i) / m) * Math.PI) / 180; return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)]; });
    const sects: Record<string, P2[]> = {
      '한쪽 연귀': [[0, 0], [300, 0], [282, 18], [0, 18]],
      '양쪽 연귀': [[0, 0], [300, 0], [282, 18], [18, 18]],
      '모서리를 딴 것': [[0, 0], [300, 0], [300, 14], [296, 18], [4, 18], [0, 14]],
      '맞댄 V로 딴 것(넓은 면 두 쪽)': [[4, 0], [296, 0], [300, 4], [300, 14], [296, 18], [4, 18], [0, 14], [0, 4]],
      모깎기: [[0, 0], [300, 0], ...arc([294, 12], 6, 0, 90, 6), ...arc([6, 12], 6, 90, 180, 6)],
      '오목한 모깎기': [[0, 0], [300, 0], [300, 10], ...arc([300, 18], 8, 270, 180, 6), [0, 18]],
      '옆면이 뾰족한 것': [[0, 0], [300, 0], [309, 9], [300, 18], [0, 18]],
      '휜 판': [...arc([0, 0], 418, 60, 120, 24), ...arc([0, 0], 400, 120, 60, 24)],
    };
    const got = Object.entries(sects).map(([name, l]) => {
      const { rows } = made(at(prism(l, 600))).list;
      return [name, rows.map(({ bores, slots, carves }) => [bores, slots, carves])];
    });
    expect(got).toEqual(Object.keys(sects).map((name) => [name, name === '휜 판' ? [] : [[undefined, undefined, undefined]]]));
  });
});

describe('573차: 도면·맞춤·견주기에서도 같은 것으로', () => {
  const BOTH: [Turned[], Drawn[]] = [
    [top(sunk(8, 4, 90, 18), { through: true }), { on: 'bot', at: [300, 60], prof: drill(5, 6, 118) }, top(drill(3, 0, 90), { at: [400, 120] }), edge(drill(4, 30, 118), { at: [200, 6] })],
    [groove('top', [40, 260], tee(450, 10, 20, 5, 10), 'v'), groove('bot', [100, 400], vee(200, 12, 0, 6)), groove('y+', [100, 300], vee(9, 6, 10, 8))],
  ];
  it('DXF에는 저마다의 도면층에 입구의 모양을, 옆면 구멍은 뾰족한 끝까지의 옆모습을 둔다', () => {
    const { list, text } = made(at(carving(S, ...BOTH)));
    expect(brief(list.rows[0]!)).toEqual(['구멍 아200/12 8×30 끝 32.4 118°', '홈 위200/6 200×6×8 dove10', '뾰족 6×0 끝 3 90°', '뒤 뾰족 10×6 끝 9 118°', '접시 16→8 4 90°', 'tee 220×10×10 바닥20 목5', '뒤 vee 300×12×6 바닥0 90°', '깊이 10']);
    const dxf = readDxf(text);
    expect(dxf.gap).toBeLessThan(1e-9);
    expect([...new Set(dxf.rings.map((r) => r.layer))].sort()).toEqual(['BACKDRILL_6_TIP_9', 'BACKVEE_6_A90', 'DRILL_0_TIP_3', 'HOLES', 'OUTLINE', 'POCKET_10', 'SIDE_12', 'SINK_4_A90', 'SLOTDOVETAIL_6_W6', 'TSLOT_10_W20']);
    const tip = dxf.rings.filter((r) => r.layer === 'SIDE_12').map(({ pts }) => pts!.map((p) => n(p[1]!)).reduce((a, b) => Math.max(a, b)) - Math.min(...pts!.map((p) => n(p[1]!))));
    expect(tip.map(n)).toEqual([32.4]);
  });
  it('재단 배치에서 뒤집으면 앞뒤가 바뀐 도면층이 된다', () => {
    const { list, shapes } = made(at(carving(S, ...BOTH)));
    const run = <A>(g: Generator<void, A>): A => {
      for (;;) {
        const x = g.next();
        if (x.done) return x.value;
      }
    };
    const plan = run(nestSteps(list.rows, { length: 1000, width: 1000, kerf: 4, trim: 10, turn: false }));
    const layers = (over: boolean): string[] => {
      for (const g of plan.groups) (g as { over: Set<number> }).over = new Set(over ? [0] : []);
      return [...new Set(readDxf(run(nestDxfSteps(plan, shapes, list.rows.map((x) => x.size), 'mm', { names: ['가'], sheet: String }))).rings.map((r) => r.layer))].filter((l) => /DRILL|SINK|VEE|DOVE|TSLOT/.test(l)).sort();
    };
    expect(layers(false)).toEqual(['BACKDRILL_6_TIP_9', 'BACKVEE_6_A90', 'DRILL_0_TIP_3', 'SINK_4_A90', 'SLOTDOVETAIL_6_W6', 'TSLOT_10_W20']);
    // 두께 18: 앞면에서 6인 홈(폭 6)은 뒤에서도 6
    expect(layers(true)).toEqual(['BACKDRILL_0_TIP_3', 'BACKSINK_4_A90', 'BACKTSLOT_10_W20', 'DRILL_6_TIP_9', 'SLOTDOVETAIL_6_W6', 'VEE_6_A90']);
  });
  it('구멍 맞춤: 접시 자리는 곧은 데의 지름으로 짝을 짓고, 주먹장 홈에 끼운 판은 파고든 것이 아니다', () => {
    // 가: 바닥이 z = 0인 판, 나: 윗변이 z = 0인 선 판(두께는 y 0~18)
    const stand = [1, 0, 0, 0, 0, -1, 0, 1, 0, 0, 18 / 25.4, -300 / 25.4, 1];
    const lid = carving(S, [{ on: 'top', at: [100, 9], prof: sunk(5, 2.5, 90, 18), through: true }, { on: 'bot', at: [300, 291], prof: sunk(5, 2.5, 90, 18), through: true }]);
    const post = carving(S, [{ on: 'y+', at: [400, 9], prof: drill(1.5, 30, 118) }, { on: 'y+', at: [200, 9], prof: drill(1.5, 30, 118) }]);
    const joins = made(scene([['가', lid, [0, 0, 0]], ['나', post, stand]])).list.joins!;
    expect(joins.map((j) => [j.kind, j.bite, j.dim, j.pairs.map((p) => [p.what, ...[p.a, p.b].map((m) => [m!.d, m!.depth, m!.sink?.d ?? 0].map(n).join('/'))].join(' ')).sort()])).toEqual([['edge', undefined, undefined, ['screw 3/30/0 5/18/0', 'screw 3/30/0 5/18/10']]]);
    // 폭 12, 바닥 20, 깊이 8의 주먹장 홈에 끝을 깎은 두께 20의 판을 끼운다: 꼭 맞는 것, 끝이 2만큼 긴 것
    const slot = carving(S, [], [groove('top', [0, 500], vee(150, 12, 20, 8))]);
    const tongue = (long: number, neck: number): Ents => prism([[-10, -long], [10, -long], [neck, 0], [10, 0], [10, 200], [-10, 200], [-10, 0], [-neck, 0]].map(([y, z]) => [y! + 150, z! + 18] as P2), 500);
    const fit = (long: number, neck: number): unknown[] => made(scene([['가', slot, [0, 0, 0]], ['나', tongue(long, neck), [0, 0, 0]]])).list.joins!.map((j) => [j.kind, j.bite, j.gap, j.dim]);
    expect([fit(8, 6), fit(10, 6)]).toEqual([[['groove', undefined, undefined, undefined]], [['groove', 2, undefined, undefined]]]);
  });
  it('두 판 견주기: 뾰족한 끝·접시 자리·단면이 바뀐 것을 가려 적고, 놓인 자세로는 갈리지 않는다', async () => {
    const pair = async (a: [Turned[], Drawn[]?], b: [Turned[], Drawn[]?]): Promise<string[]> => {
      const r = await compared(scene([['가', carving(S, ...a), [0, 0, 0]]]), scene([['가', carving(S, ...b), [0.6, 0.8, 0, -0.8, 0.6, 0, 0, 0, 1, 40, 7, 3, 1]]]));
      return r.items.flatMap((x) => [x.what, ...(x.resized ?? []).map(([p, q]) => `${p.kind} ${JSON.stringify([p.tip, p.sink, p.shape, p.d, p.depth])} → ${JSON.stringify([q.tip, q.sink, q.shape, q.d, q.depth])}`), ...(x.works ?? []).map((w) => `${w.spec.kind} ${w.was}→${w.now}`)]);
    };
    expect(await pair(BOTH, BOTH)).toEqual(['same']);
    expect(await pair([[top(drill(4, 10, 118))]], [[top(drill(4, 12, 118))]])).toEqual(['drill', 'pocket [{"depth":12.403,"angle":118},null,null,8,10] → [{"depth":14.403,"angle":118},null,null,8,12]']);
    expect(await pair([[top([[0, 4], [10, 4]])]], [[top(drill(4, 10, 118))]])).toEqual(['drill', 'pocket [null,null,null,8,10] → [{"depth":12.403,"angle":118},null,null,8,10]']);
    expect(await pair([[top([[0, 4], [18, 4]], { through: true })]], [[top(sunk(8, 4, 90, 18), { through: true })]])).toEqual(['drill', 'sink 0→1']);
    expect(await pair([[], [groove('top', [100, 400], vee(150, 12, 4, 6))]], [[], []])).toEqual(['drill', 'groove 1→0']);
    expect(await pair([[edge(drill(4, 30, 118))]], [[edge(drill(4, 30, 90))]])).toEqual(['drill', 'bore [{"depth":32.403,"angle":118},null,null,8,30] → [{"depth":34,"angle":90},null,null,8,30]']);
  });
  it('트인 쪽에서 둥근 끝을 찾은 옆면 홈에서 셈이 멈추지 않고 크기를 적는다', () => {
    let seed = 887100185;
    const m = mixedBoard(() => (seed = (seed * 48271) % 2147483647) / 2147483647);
    expect(m.kinds).toEqual(['한끝', '한끝', '구멍']);
    // 폭 12 · 깊이 57: 오른쪽 끝에서 19까지
    expect(brief(made(at(m.ents)).list.rows[0]!)).toEqual(['구멍 아201/16.5 12×68', '홈 아253/2 19×12×57 트임2', '홈 아0/5.5 89×15×18 트임1']);
  });
});
