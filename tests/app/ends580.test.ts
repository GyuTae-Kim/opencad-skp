// @vitest-environment jsdom
/**
 * 580차: 크기가 바뀐 부품의 구멍·홈이 어느 끝에서 잰 거리를 지켰는지(src/convert/ends.ts)와 그 글(src/app/endsview.ts) — 목록의 줄, CSV, 인쇄, 3D 보기의 치수선이 같은 말을 쓰는가, 네 언어.
 * 답은 지은 수에서 손으로 셈했다. 무작위로 지은 것은 tests/convert/endsrandom580.test.ts, 앱에 이은 것(줄을 눌러 치수선을 긋고 걷기)은 platesview563 시험의 580차 줄이 본다
 */
import { computeFrame, type ViewFrame } from 'opencad-viewer3d/camera';
import { afterEach, describe, expect, it } from 'vitest';
import { ShiftMarks } from '../../src/app/endsview';
import { installLocalization, mixText } from '../../src/app/i18n';
import { svgEl, type Overlay } from '../../src/app/overlay';
import type { VersusShift } from '../../src/app/protocol';
import { DEFAULT_UNITS, type UnitsDisplay } from '../../src/app/units';
import { versusCsv, versusSay, versusSheet, versusSums } from '../../src/app/versusview';
import { box2, circle, holed, type On, type Sink } from '../barents';
import { board, carved, type P2, spin, T } from '../plateents';
import { compared, type Pair, scene, type Ents, type V } from '../versusents';

const MM: UnitsDisplay = { ...DEFAULT_UNITS, lengthUnit: 'mm' };
const dot = (on: On, x: number, y: number, r: number, depth?: number): Sink => ({ on, ring: circle(x, y, r), soft: true, ...(depth ? { depth } : {}) });
/** 폭 400인 판: 막힌 구멍 넷 — 왼쪽 끝에서 l, 오른쪽 끝에서 r */
const four = (w: number, l: number, r: number, h = 400): Sink[] => [l, w - r].flatMap((x) => [37, h - 37].map((y) => dot('z+', x, y, 2.5, 13)));
const plank = (w: number, holes: Sink[], h = 400, t = 18): Ents => holed([w, h, t], holes);
const row = (l: number[], y = 9): Sink[] => l.map((x) => dot('z+', x, y, 4, 12));
const step = (n: number, from: number, by: number): number[] => Array.from({ length: n }, (_, k) => from + by * k);
const slot = (x0: number, x1: number): Sink => ({ on: 'z+', ring: box2(x0, 20, x1, 24), depth: 8 });
const pair = (a: Ents, b: Ents, at: V | number[] = [0, 0, 0], bt: V | number[] = [0, 0, 0]): Promise<Pair> => compared(scene([['판', a, at]]), scene([['판', b, bt]]));
const tell = (r: Pair): string[] => {
  const s = versusSay(r, { rows: r.now }, r.items[0]!, MM);
  return [...s.works, ...s.notes].map(mixText).filter((t) => !t.endsWith('짝을 지음'));
};
const PIN = '지름 5, 깊이 13 mm 막힌 구멍', DOWEL = '지름 8, 깊이 12 mm 막힌 구멍', EDGE = '지름 8, 깊이 25 mm 옆면 구멍';
const LOOK = '거리가 달라진 구멍·홈이 있음: 옮기는 것을 잊은 것인지 살필 것';
const kept = (what: '길이' | '폭' | '두께', ...l: string[]): string => `${what}${what === '폭' ? '이' : '가'} 바뀌어도 자리를 지킨 것: ${l.join(', ')}`;
const OLD = plank(600, four(600, 37, 37));

describe('580차 크기가 바뀐 부품의 구멍과 홈 — 판', () => {
  it.each<[string, Ents, Ents, string[]]>([
    ['맞게 옮긴 것은 지킨 것만', OLD, plank(650, four(650, 37, 37)), [kept('길이', '왼쪽 끝에서 잰 것(2개)', '오른쪽 끝에서 잰 것(2개)')]],
    ['오른쪽을 옮기는 것을 잊음', OLD, plank(650, four(650, 37, 87)), [`오른쪽 끝에서의 거리 37 → 87 mm: 구멍·홈 2개(${PIN}), 맞은편 끝에서의 거리는 그대로`, kept('길이', '왼쪽 끝에서 잰 것(2개)'), LOOK]],
    ['앞뒤 판을 바꿔 넣음', plank(650, four(650, 37, 87)), OLD, [`오른쪽 끝에서의 거리 87 → 37 mm: 구멍·홈 2개(${PIN}), 맞은편 끝에서의 거리는 그대로`, kept('길이', '왼쪽 끝에서 잰 것(2개)'), LOOK]],
    ['어느 끝도 지키지 않음', OLD, plank(650, four(650, 37, 61)), [`오른쪽 끝에서의 거리 37 → 61 mm: 구멍·홈 2개(${PIN}), 맞은편 끝에서의 거리도 달라짐`, kept('길이', '왼쪽 끝에서 잰 것(2개)'), LOOK]],
    ['가운데에서 잰 것과 비율대로 놓인 것이 끝에서 멀어짐', plank(600, [dot('z+', 100, 37, 2.5, 13), dot('z+', 150, 200, 10)]), plank(1200, [dot('z+', 400, 37, 2.5, 13), dot('z+', 300, 200, 10)]),
      ['왼쪽 끝에서의 거리 150 → 300 mm: 구멍·홈 1개(지름 20 mm 관통 구멍), 비율대로 옮겨짐', `왼쪽 끝에서의 거리 100 → 400 mm: 구멍·홈 1개(${PIN}), 가운데에서의 거리는 그대로`, LOOK]],
    ['정가운데의 것을 잊음', plank(600, [dot('z+', 300, 200, 30)]), plank(650, [dot('z+', 300, 200, 30)]), ['길이의 가운데에서의 거리 0 → 25 mm: 구멍·홈 1개(지름 60 mm 관통 구멍), 정가운데에서 벗어남', kept('길이', '왼쪽 끝에서 잰 것(1개)'), LOOK]],
    ['두 변이 함께 바뀌고 길이 쪽만 잊음', OLD, plank(650, four(650, 37, 87, 450), 450),
      [`오른쪽 끝에서의 거리 37 → 87 mm: 구멍·홈 2개(${PIN}), 맞은편 끝에서의 거리는 그대로`, kept('길이', '왼쪽 끝에서 잰 것(2개)'), kept('폭', '아래 끝에서 잰 것(2개)', '위 끝에서 잰 것(2개)'), LOOK]],
    ['두께만: 옆면 구멍을 앞면에서 잰 자리에 둠. 넓은 면의 구멍은 깊이가 그대로라 말하지 않음', plank(600, [dot('z+', 100, 100, 2.5, 13), dot('x+', 200, 9, 4, 25)]), plank(600, [dot('z+', 100, 100, 2.5, 13), dot('x+', 200, 13, 4, 25)], 400, 22),
      [`두께의 가운데에서의 거리 0 → 2 mm: 구멍·홈 1개(${EDGE}), 정가운데에서 벗어남`, kept('두께', '앞면에서 잰 것(1개)'), LOOK]],
    ['끝까지 낸 홈이 멈춤', carved([600, 400, 18], [[0, 20, 10, 600, 24, 18]]), carved([650, 400, 18], [[0, 20, 10, 600, 24, 18]]), ['오른쪽 끝에서의 거리 0 → 50 mm: 구멍·홈 1개(600 × 4, 깊이 8 mm 네모난 홈), 끝까지 이어지던 것이 멈춤', LOOK]],
    ['멈춘 홈이 끝까지 이어짐', carved([650, 400, 18], [[0, 20, 10, 600, 24, 18]]), carved([600, 400, 18], [[0, 20, 10, 600, 24, 18]]), ['오른쪽 끝에서의 거리 50 → 0 mm: 구멍·홈 1개(600 × 4, 깊이 8 mm 네모난 홈), 이제 끝까지 이어짐', LOOK]],
    ['끝까지 낸 홈이 따라 늘어남', carved([600, 400, 18], [[0, 20, 10, 600, 24, 18]]), carved([650, 400, 18], [[0, 20, 10, 650, 24, 18]]), [kept('길이', '두 끝에 맞춰 늘어나거나 다시 나눈 것(1개)')]],
    ['두 끝에서 10 띄운 홈이 따라 늘어남', plank(600, [slot(10, 590)]), plank(650, [slot(10, 640)]), [kept('길이', '두 끝에 맞춰 늘어나거나 다시 나눈 것(1개)')]],
    ['두 끝에서 10 띄운 홈이 그대로', plank(600, [slot(10, 590)]), plank(650, [slot(10, 590)]), ['오른쪽 끝에서의 거리 10 → 60 mm: 구멍·홈 1개(580 × 4, 깊이 8 mm 네모난 홈), 맞은편 끝에서의 거리는 그대로', LOOK]],
    ['줄을 다시 나눔', plank(600, row([50, 175, 300, 425, 550])), plank(700, row([50, 200, 350, 500, 650])), [kept('길이', '왼쪽 끝에서 잰 것(1개)', '오른쪽 끝에서 잰 것(1개)', '두 끝에 맞춰 늘어나거나 다시 나눈 것(3개)')]],
    ['줄을 하나 더해 다시 나눔', plank(600, row([50, 175, 300, 425, 550])), plank(800, row([50, 190, 330, 470, 610, 750])),
      [`더해진 구멍·홈 1개: ${DOWEL}, 왼쪽 끝과 아래 끝에서 610 / 9 mm`, kept('길이', '왼쪽 끝에서 잰 것(1개)', '오른쪽 끝에서 잰 것(1개)', '두 끝에 맞춰 늘어나거나 다시 나눈 것(3개)')]],
    ['선반 구멍 줄은 왼쪽 끝에서 이어 냄', plank(700, row(step(20, 46, 32), 37)), plank(796, row(step(23, 46, 32), 37)),
      [`더해진 구멍·홈 3개: ${DOWEL}, 왼쪽 끝과 아래 끝에서 686 / 37, 718 / 37, 750 / 37 mm`, kept('길이', '왼쪽 끝에서 잰 것(20개)')]],
    ['선반 구멍 줄을 통째로 옮김', plank(700, row(step(9, 37, 32), 37)), plank(800, row(step(9, 57, 32), 37)), [`왼쪽 끝에서의 거리 37 → 57 mm: 구멍·홈 9개(${DOWEL}), 9개씩 간격 32 mm, 맞은편 끝에서의 거리도 달라짐`, LOOK]],
    ['크기만 커지고 자리는 지킴', OLD, plank(650, [...four(650, 37, 37).slice(1), dot('z+', 37, 37, 4, 13)]),
      [`달라진 구멍·홈 1개: ${PIN} → 지름 8, 깊이 13 mm 막힌 구멍, 왼쪽 끝과 아래 끝에서 37 / 37 mm`, kept('길이', '왼쪽 끝에서 잰 것(1개)', '오른쪽 끝에서 잰 것(2개)')]],
    ['하나를 없애고 하나를 더함', OLD, plank(650, [...four(650, 37, 37).slice(1), dot('z+', 200, 200, 5)]),
      [`없어진 구멍·홈 1개: ${PIN}, 왼쪽 끝과 아래 끝에서 37 / 37 mm`, '더해진 구멍·홈 1개: 지름 10 mm 관통 구멍, 왼쪽 끝과 아래 끝에서 200 / 200 mm', kept('길이', '왼쪽 끝에서 잰 것(1개)', '오른쪽 끝에서 잰 것(2개)'), '없어진 것의 자리는 앞 판의 끝에서 잰 것']],
  ])('%s', async (_, was, now, want) => expect(tell(await pair(was, now))).toEqual(want));

  it('돌려 놓거나 뒤집어 놓은 판은 지금 목록에서 본 쪽으로, 모퉁이를 딴 판은 따낸 데와 옆면 구멍도', async () => {
    const [a, b] = [OLD, plank(650, four(650, 37, 87))];
    const said = `끝에서의 거리 37 → 87 mm: 구멍·홈 2개(${PIN}), 맞은편 끝에서의 거리는 그대로`;
    for (const [at, bt] of [[[0, 0, 0], T(spin(30), 5, 5, 5)], [T([0, 1, 0, 0, 0, 1, 1, 0, 0], 100, 0, 50), [0, 0, 0]], [[0, 0, 0], T([1, 0, 0, 0, -1, 0, 0, 0, -1], 0, 400, 18)]] as [V | number[], V | number[]][]) {
      const r = await pair(a, b, at, bt);
      const [m] = r.items[0]!.ends!.moved!;
      // 목록에 적은 자리(왼쪽 끝에서의 거리)가 말한 끝과 맞는다: 왼쪽 끝에서 87이거나, 오른쪽 끝에서 87(650 − 87 = 563)
      const x = (m!.spec as { at: number[] }).at[0]!;
      expect(tell(r)[0]).toBe(`${m!.end ? '오른쪽' : '왼쪽'} ${said}`);
      expect(x).toBeCloseTo(m!.end ? 563 : 87, 1);
    }
    const cut = (w: number): P2[] => [[0, 0], [w - 40, 0], [w, 40], [w, 300], [0, 300]];
    const bore = (at: number) => ({ edge: 0, at, z: 9, r: 4, depth: 25 });
    const l = tell(await pair(board(cut(600), 18, [bore(100), bore(500)]), board(cut(650), 18, [bore(100), bore(500)])));
    expect(l).toEqual([`오른쪽 끝에서의 거리 100 → 150 mm: 구멍·홈 1개(${EDGE}), 맞은편 끝에서의 거리는 그대로`, kept('길이', '왼쪽 끝에서 잰 것(1개)', '오른쪽 끝에서 잰 것(1개)'), LOOK]);
  });
  it('끝이라 할 것이 없는 둥근 판은 개수만 견준다', async () => {
    const round = (r: number): Ents => board(circle(r, r, r, 48), 18, [{ edge: 3, at: 5, z: 9, r: 4, depth: 25 }]);
    expect(tell(await pair(round(300), round(325)))).toEqual(['구멍·홈의 자리는 견주지 않음']);
  });
  it('여럿 가운데 일부만 바뀌면 그 부품에만, 돌려 놓은 것도 같은 줄이다', async () => {
    const [a, b] = [OLD, plank(650, four(650, 37, 87))];
    const at = (z: number): V => [0, 0, z];
    const r = await compared(scene([['판', a, at(0), at(100), at(200)]]), scene([['판', b, at(0), T([-1, 0, 0, 0, -1, 0, 0, 0, 1], 650, 400, 100)], ['판', a, at(200)]]));
    expect(r.items.map((x) => [x.what, x.now[0]!.n, x.ends?.moved?.map((m) => [m.how, m.was, m.now, m.n])])).toEqual([['cut', 2, [['far', 37, 87, 2]]], ['same', 1, undefined]]);
  });
});

describe('580차 검토: 정가운데에 대칭으로 놓인 둘(손잡이 구멍)', () => {
  // 폭 180인 앞판에 지름 5로 뚫은 손잡이 구멍. 하나씩 보면 어느 것도 가운데에 있지 않다
  const front = (w: number, l: number[], y = 70, h = 180): Ents => plank(w, l.map((x) => dot('z+', x, y, 2.5)), h);
  const holes = (n: number): string => `구멍·홈 ${n}개(지름 5 mm 관통 구멍)`;
  const off = (d0: number, d1: number, n = 2): string => `길이의 가운데에서의 거리 ${d0} → ${d1} mm: ${holes(n)}, ${d0 ? '정가운데로 옴' : '정가운데에서 벗어남'}`;
  const far = (d0: number, d1: number): string => `오른쪽 끝에서의 거리 ${d0} → ${d1} mm: ${holes(1)}, 맞은편 끝에서의 거리는 그대로`;
  const [left, right] = [(n: number) => `왼쪽 끝에서 잰 것(${n}개)`, (n: number) => `오른쪽 끝에서 잰 것(${n}개)`];
  const slots = (w: number, l: [number, number][]): Ents => plank(w, l.map(([p, q]): Sink => ({ on: 'z+', ring: box2(p, 60, q, 70), depth: 8 })), 180);
  const rail = (l: number, at: number[]): Ents => holed([l, 50, 60], at.map((x) => dot('y+', x, 30, 3, 20)));
  const TRIO = [236, 364, 836, 964, 1436, 1564];
  const trio = (l: [number, number][]): string[] => [...['왼쪽', '오른쪽'].flatMap((e) => l.map(([d0, d1]) => `${e} 끝에서의 거리 ${d0} → ${d1} mm: ${holes(1)}, 맞은편 끝에서의 거리도 달라짐`)), kept('길이', '가운데에서 잰 것(2개)'), LOOK];
  /** [이름, 앞 판, 지금 판, 답, 두 판을 바꿔 넣은 답] */
  const CASES: [string, Ents, Ents, string[], string[]][] = [
    ['간격 128을 잊음', front(600, [236, 364]), front(700, [236, 364]), [off(0, 50), kept('길이', left(2)), LOOK], [off(50, 0), kept('길이', left(2)), LOOK]],
    ['조금만 늘어난 앞판', front(450, [161, 289]), front(500, [161, 289]), [off(0, 25), kept('길이', left(2)), LOOK], [off(25, 0), kept('길이', left(2)), LOOK]],
    ['간격 320을 잊음: 오른쪽 하나만 틀렸다고 하지 않는다', front(900, [290, 610]), front(1000, [290, 610]), [off(0, 50), kept('길이', left(2)), LOOK], [off(50, 0), kept('길이', left(2)), LOOK]],
    ['간격 320을 맞게 옮김', front(900, [290, 610]), front(1000, [340, 660]), [kept('길이', '가운데에서 잰 것(2개)')], [kept('길이', '가운데에서 잰 것(2개)')]],
    ['간격과 같은 128만큼 옮겨 오른쪽 끝에서의 거리를 지킴', front(600, [236, 364]), front(728, [364, 492]), [off(0, 64), kept('길이', right(2)), LOOK], [off(64, 0), kept('길이', right(2)), LOOK]],
    ['둘을 함께 30만큼 옮김', front(600, [236, 364]), front(700, [266, 394]), [off(0, 20), LOOK], [off(20, 0), LOOK]],
    ['같은 줄에 두 끝에서 37인 구멍이 함께', front(600, [37, 236, 364, 563]), front(700, [37, 236, 364, 663]), [off(0, 50), kept('길이', left(3), right(1)), LOOK], [off(50, 0), kept('길이', left(3), right(1)), LOOK]],
    ['두 높이의 손잡이', holed([600, 300, 18], [50, 250].flatMap((y) => [236, 364].map((x) => dot('z+', x, y, 2.5)))), holed([700, 300, 18], [50, 250].flatMap((y) => [236, 364].map((x) => dot('z+', x, y, 2.5)))),
      [off(0, 50, 4), kept('길이', left(4)), LOOK], [off(50, 0, 4), kept('길이', left(4)), LOOK]],
    ['각재', rail(700, [286, 414]), rail(760, [286, 414]),
      ['길이의 가운데에서의 거리 0 → 30 mm: 앞쪽 면 구멍 2개: 지름 6, 깊이 20 mm, 정가운데에서 벗어남', kept('길이', right(2)), LOOK], ['길이의 가운데에서의 거리 30 → 0 mm: 앞쪽 면 구멍 2개: 지름 6, 깊이 20 mm, 정가운데로 옴', kept('길이', right(2)), LOOK]],
    // 아래는 한 물건이 아니다: 저마다의 끝에서 잰 거리로
    ['두 끝에 매인 경첩을 잊음', front(720, [100, 620]), front(800, [100, 620]), [far(100, 180), kept('길이', left(1)), LOOK], [far(180, 100), kept('길이', left(1)), LOOK]],
    ['두 끝에 매인 경첩을 맞게 옮김', front(720, [100, 620]), front(800, [100, 700]), [kept('길이', left(1), right(1))], [kept('길이', left(1), right(1))]],
    ['간격 160이 변의 절반을 넘는 좁은 앞판', front(300, [70, 230], 70, 150), front(350, [70, 230], 70, 150), [far(70, 120), kept('길이', left(1)), LOOK], [far(120, 70), kept('길이', left(1)), LOOK]],
    ['손잡이 두 벌은 안쪽 둘이 대칭이어도 저마다의 문에', front(1200, [236, 364, 836, 964]), front(1300, [236, 364, 836, 964]), [far(236, 336), far(364, 464), kept('길이', left(2)), LOOK], [far(336, 236), far(464, 364), kept('길이', left(2)), LOOK]],
    // 어느 벌도 다른 벌의 자리로 갔다고 하지 않는다: 양 끝의 벌은 제 끝에서의 거리로, 가운데 벌은 그대로
    ['손잡이 세 벌을 맞게 옮김', front(1800, TRIO), front(2100, [286, 414, 986, 1114, 1686, 1814]), trio([[236, 286], [364, 414]]), trio([[286, 236], [414, 364]])],
    ['저마다 늘어난 홈 둘', slots(600, [[150, 250], [350, 450]]), slots(650, [[150, 300], [350, 500]]), [kept('길이', '두 끝에 맞춰 늘어나거나 다시 나눈 것(2개)')], [kept('길이', '두 끝에 맞춰 늘어나거나 다시 나눈 것(2개)')]],
  ];
  it.each(CASES)('%s', async (_, was, now, want, back) => expect([tell(await pair(was, now)), tell(await pair(now, was))]).toEqual([want, back]));
  it('높이까지 아무렇게나 옮겨도 둘은 한 물건이고, 치수선은 판의 가운데에서 둘의 가운데까지', async () => {
    const [a, b] = [front(716, [294, 422], 81, 186), front(844, [422, 550], 44.5, 211)];
    for (const [p, q, d, y] of [[a, b, [0, 64], [81, 44.5]], [b, a, [64, 0], [44.5, 81]]] as const) {
      const { ends } = (await pair(p, q)).items[0]!;
      expect(ends!.moved!.map((m) => [m.how, m.was, m.now, m.n])).toEqual([['none', ...y, 2], ['off', ...d, 2]]);
      expect(ends!.kept).toEqual([{ axis: 0, high: 2 }]);
    }
    const { moved } = (await pair(front(600, [236, 364]), front(700, [236, 364]))).items[0]!.ends!;
    expect(Array.from(moved![0]!.seg, (v) => +v.toFixed(1))).toEqual([350, 70, 18, 300, 70, 18]);
  });
});

describe('581차: 정가운데에 대칭이던 둘 가운데 하나만 옮김', () => {
  const front = (w: number, l: number[], more: Sink[] = []): Ents => holed([w, 180, 18], [...l.map((x) => dot('z+', x, 70, 2.5)), ...more]);
  const gap = (d0: number, d1: number, what = '구멍·홈 2개(지름 5 mm 관통 구멍)'): string => `한 쌍의 간격 ${d0} → ${d1} mm: ${what}, 하나만 옮겼거나 둘을 다르게 옮김`;
  const [left, right] = [(n: number) => `왼쪽 끝에서 잰 것(${n}개)`, (n: number) => `오른쪽 끝에서 잰 것(${n}개)`];
  const stand = (l: number, at: number[]): Ents => holed([l, 50, 60], at.map((x) => dot('y+', x, 30, 3, 20)));
  /** [이름, 앞 판, 지금 판, 답, 두 판을 바꿔 넣은 답] */
  const CASES: [string, Ents, Ents, string[], string[]][] = [
    ['오른쪽 하나만 가운데로 50 옮기고 왼쪽을 잊음', front(600, [236, 364]), front(700, [236, 414]), [gap(128, 178), kept('길이', left(1), '가운데에서 잰 것(1개)'), LOOK], [gap(178, 128), kept('길이', left(1), '가운데에서 잰 것(1개)'), LOOK]],
    ['두 끝에서 37인 구멍은 맞게 옮긴 판', front(600, [236, 364], [37, 563].map((x) => dot('z+', x, 150, 4, 12))), front(700, [236, 414], [37, 663].map((x) => dot('z+', x, 150, 4, 12))), [gap(128, 178), kept('길이', left(2), right(1), '가운데에서 잰 것(1개)'), LOOK], [gap(178, 128), kept('길이', left(2), right(1), '가운데에서 잰 것(1개)'), LOOK]],
    // 일부러 한 것과 가를 수 없거나 저마다의 끝에 매인 것은 전과 같다
    ['간격을 늘려 다시 정가운데에', front(600, [236, 364]), front(700, [250, 450]), [`왼쪽 끝에서의 거리 236 → 250 mm: 구멍·홈 1개(지름 5 mm 관통 구멍), 맞은편 끝에서의 거리도 달라짐`, `오른쪽 끝에서의 거리 236 → 250 mm: 구멍·홈 1개(지름 5 mm 관통 구멍), 맞은편 끝에서의 거리도 달라짐`, LOOK], [`왼쪽 끝에서의 거리 250 → 236 mm: 구멍·홈 1개(지름 5 mm 관통 구멍), 맞은편 끝에서의 거리도 달라짐`, `오른쪽 끝에서의 거리 250 → 236 mm: 구멍·홈 1개(지름 5 mm 관통 구멍), 맞은편 끝에서의 거리도 달라짐`, LOOK]],
    ['둘 다 제 끝에서 236인 채라 여전히 대칭', front(600, [236, 364]), front(750, [236, 514]), [kept('길이', left(1), right(1))], [kept('길이', left(1), right(1))]],
    ['두 끝에 매인 경첩을 맞게 옮김', front(720, [100, 620]), front(800, [100, 700]), [kept('길이', left(1), right(1))], [kept('길이', left(1), right(1))]],
  ];
  it.each(CASES)('%s', async (_, was, now, want, back) => expect([tell(await pair(was, now)), tell(await pair(now, was))]).toEqual([want, back]));
  it('각재에서도 말하고, 치수선은 한 구멍의 가운데에서 다른 구멍의 가운데까지다', async () => {
    const r = await pair(stand(700, [286, 414]), stand(760, [286, 444]));
    expect(tell(r)[0]).toBe(gap(128, 158, '앞쪽 면 구멍 2개: 지름 6, 깊이 20 mm'));
    const { moved } = (await pair(front(600, [236, 364]), front(700, [236, 414]))).items[0]!.ends!;
    expect(moved!.map((m) => [m.how, m.n, ...Array.from(m.seg, (v) => +v.toFixed(1))])).toEqual([['gap', 2, 236, 70, 18, 414, 70, 18]]);
  });
});

describe('580차 크기가 바뀐 부품의 구멍과 홈 — 각재', () => {
  const leg = (l: number, x: number, more: Sink[] = []): Ents => holed([l, 50, 60], [dot('y+', x, 30, 5, 20), dot('z+', 40, 25, 5, 20), ...more]);
  // 구멍이 난 y+ 쪽이 앞으로 놓이므로 지은 x = 0은 오른쪽 끝, z+는 위쪽 면이다
  const CASES: [string, Ents, Ents, string[]][] = [
    ['길이: 한 구멍만 반대쪽 끝에서 잰 자리에', leg(700, 100), leg(720, 120), [
      '오른쪽 끝에서의 거리 100 → 120 mm: 앞쪽 면 구멍 1개: 지름 10, 깊이 20 mm, 맞은편 끝에서의 거리는 그대로', kept('길이', '오른쪽 끝에서 잰 것(1개)'), LOOK,
    ]],
    ['단면: 앞뒤 면 사이가 40에서 50으로(판이던 것이 각재가 됨)', holed([700, 40, 60], [dot('z+', 40, 20, 5, 20)]), holed([700, 50, 60], [dot('z+', 40, 20, 5, 20)]), [
      '두께의 가운데에서의 거리 0 → 5 mm: 위쪽 면 구멍 1개: 지름 10, 깊이 20 mm, 정가운데에서 벗어남', kept('두께', '앞쪽 면에서 잰 것(1개)'), LOOK,
    ]],
    ['없앤 구멍의 자리는 앞 판의 끝에서', leg(700, 100, [dot('x-', 25, 30, 4, 30)]), leg(720, 100), [
      '없어진 것: 오른쪽 끝면 구멍 1개: 지름 8, 깊이 30, 앞쪽 면에서 25, 아래쪽 면에서 30 mm', kept('길이', '오른쪽 끝에서 잰 것(2개)'), '없어진 것의 자리는 앞 판의 끝에서 잰 것',
    ]],
  ];
  it.each(CASES)('%s', async (_, was, now, want) => expect(tell(await pair(was, now))).toEqual(want));
});

describe('580차 달라진 거리를 적고 가리키기', () => {
  afterEach(() => document.body.replaceChildren());
  const forgot = (): Promise<Pair> => compared(scene([['Panel', OLD, [0, 0, 0]], ['Door', plank(500, []), [0, 900, 0]]]), scene([['Panel', plank(650, four(650, 37, 87)), [0, 0, 0]], ['Door', plank(500, []), [0, 900, 0]]]));
  const HEAD = '오른쪽 끝에서의 거리 37 → 87 mm';
  it('갈래마다의 수, CSV, 인쇄가 목록과 같은 말을 쓴다', async () => {
    const r = await forgot();
    expect(versusSums(r).map(mixText)).toEqual(['다시 자를 부품: 1종, 모두 1개', '그대로인 부품: 1종, 모두 1개', '구멍·홈의 거리를 살필 부품: 1종']);
    expect(r.items.map((x) => versusSay(r, { rows: r.now }, x, MM).look)).toEqual([true, false]);
    const said = `${HEAD}: 구멍·홈 2개(${PIN}), 맞은편 끝에서의 거리는 그대로`;
    expect(versusCsv(r, { rows: r.now }, MM, 'ko').split('\r\n')[1]).toBe(`"다시 자를 부품",1,1,"Panel","Panel",1,1,600,400,18,650,400,18,"mm","","${said} · ${kept('길이', '왼쪽 끝에서 잰 것(2개)')}","${LOOK} · 이름과 자리로 짝을 지음"`);
    expect([...versusSheet(r, { rows: r.now }, MM, ['a', 'b']).querySelectorAll('td > div')].map((x) => x.textContent)).toContain(said);
  });
  it('치수선은 잰 끝에서 구멍의 가운데까지, 목록과 같은 머리글로 한 번만', async () => {
    const r = await forgot();
    const { moved } = r.items[0]!.ends!;
    // 장면 좌표(이 모형은 mm): 오른쪽 끝 650에서 두 구멍의 가운데 563까지, 구멍이 난 앞면 위에
    expect(Array.from(moved![0]!.seg, (v) => +v.toFixed(1))).toEqual([650, 37, 18, 563, 37, 18, 650, 363, 18, 563, 363, 18]);
    const svg = document.body.appendChild(svgEl('svg'));
    const set: [string, boolean][] = [];
    let paint: ((f: ViewFrame) => void) | null = null;
    const overlay = { svg, set: (k: string, f: ((f: ViewFrame) => void) | null) => { set.push([k, !!f]); paint = f; } } as unknown as Overlay;
    const marks = new ShiftMarks(() => overlay);
    marks.draw(moved!, false, String, 'mm');
    expect([...svg.querySelectorAll('.ver-marks text')].map((x) => x.textContent)).toEqual([HEAD]);
    // 위에서 본 평행 투영(화면 1화소 = 1 mm, 화면은 1000 + x, 1000 − y): 구멍마다 두 끝에 길이 10의 금을 그은 선, 이름은 첫 선의 가운데 위에 하나
    const top = (w: number, x: number): ViewFrame => computeFrame({ target: [x, 0, 0], distance: w / 2 / Math.tan(0.3), yaw: 0, pitch: Math.PI / 2, projection: 'orthographic', fovY: 0.6 }, w, w, { center: [0, 0, 0], radius: 2000 });
    const at = (): number[] => ['x', 'y'].map((k) => Number(svg.querySelector('.ver-marks text')!.getAttribute(k)));
    paint!(top(2000, 0));
    expect([...svg.querySelectorAll('.ver-marks path')].map((x) => x.getAttribute('d')!.match(/-?[\d.]+/g)!.map(Number))).toEqual(Array(2).fill([963, 637].flatMap((y) => [1650, y - 5, 1650, y + 5, 1650, y, 1563, y, 1563, y - 5, 1563, y + 5])));
    expect(at()).toEqual([1606.5, 954]);
    // 좁은 보기의 가장자리에서는 글이 밖으로 나가지 않게 민다. 13px 글의 폭: 한글 아홉 자는 1em, 빈칸 여섯은 0.28em, 숫자와 mm와 화살표 일곱 자는 0.55em
    const half = (13 * (9 + 6 * 0.28 + 7 * 0.55)) / 2 + 6;
    paint!(top(300, 500));
    expect(at()[0]).toBeCloseTo(300 - half, 0);
    paint!(top(300, 750));
    expect(at()[0]).toBeCloseTo(half, 0);
    // 비스듬한 선은 이름이 가리지 않게 위로 띄운다: 화면의 (1600, 1000)에서 (1700, 900)까지, 글이 선보다 넓으므로 위 끝의 위로
    marks.draw([{ ...moved![0]!, seg: [600, 0, 18, 700, 100, 18] }], false, String, 'mm');
    paint!(top(2000, 0));
    expect(['x', 'y'].map((k) => svg.querySelector('.ver-marks text')!.getAttribute(k))).toEqual(['1650.0', '891.0']);
    // 거리가 0이 된 것은 그 자리의 동그라미
    marks.draw([{ ...moved![0]!, was: 87, now: 0, seg: [650, 37, 18, 650, 37, 18] }], false, String, 'mm');
    paint!(top(2000, 0));
    expect(svg.querySelector('.ver-marks path')!.getAttribute('d')).toBe('M1644.0 963.0a6 6 0 1 0 12 0a6 6 0 1 0 -12 0');
    marks.draw([], false, String, 'mm');
    expect([svg.childElementCount, set.map((x) => x[1])]).toEqual([0, [true, false, true, false, true, false]]);
    // 많으면 이름은 열둘까지, 선은 모두
    const many = Array.from({ length: 20 }, (_, k): VersusShift => ({ ...moved![0]!, now: 50 + k }));
    marks.draw(many, false, String, 'mm');
    expect(svg.querySelectorAll('.ver-marks text')).toHaveLength(12);
    paint!(top(2000, 0));
    expect(svg.querySelector('.ver-marks path')!.getAttribute('d')!.match(/M/g)).toHaveLength(20 * 2 * 3);
  });
  it('네 언어: 거리의 글에 한국어가 남지 않고, 문장부호는 그 언어의 것이다', async () => {
    const r = await forgot();
    const [m] = r.items[0]!.ends!.moved!;
    const every: Pair = {
      ...r,
      items: ([false, true] as const).map((gap) => ({
        ...r.items[0]!,
        works: [{ spec: { kind: 'notch', len: 40, wide: 30 }, was: 1, now: 1, lost: [{ kind: 'notch', len: 40, wide: 30, at: [20, 15] }], more: [{ kind: 'notch', len: 40, wide: 30, odd: true, at: [20, 15] }] }],
        ends: {
          was: [600, 400, 18] as [number, number, number],
          bent: true,
          moved: ([0, 1, 2] as const).flatMap((axis) => ([0, 1] as const).flatMap((end) => (['far', 'mid', 'part', 'none', 'stop', 'deep', 'off', 'gap'] as const).flatMap((how) => [[37, 87], [87, 37]].map(([was, now]) => ({ ...m!, axis, end, how, was: was!, now: now!, ...(gap ? { row: 9, gap: 32 } : {}) }))))),
          kept: ([0, 1, 2] as const).map((axis) => ({ axis, low: 1, high: 2, mid: 3, part: 4, both: 5 })),
        },
      })),
    };
    const still: Pair = { ...r, items: [{ ...r.items[0]!, ends: { was: [600, 400, 18], still: 3 } }] };
    const LINES: Record<string, string[]> = {
      en: ['Distance from right end 37 → 87 mm: Holes and slots: 2 (blind hole, diameter 5, depth 13 mm), distance from the opposite end unchanged', 'Position kept although the length changed: from left end (2)'],
      de: ['Abstand vom rechten Ende 37 → 87 mm: Bohrungen und Nuten: 2 (Sackloch, Durchmesser 5, Tiefe 13 mm), Abstand vom gegenüberliegenden Ende unverändert', 'Lage trotz geänderter Länge beibehalten: ab linkem Ende (2)'],
      ja: ['右端からの距離 37 → 87 mm: 穴・溝 2個（止まり穴、直径 5、深さ 13 mm）、反対側の端からの距離はそのまま', '長さが変わっても位置を保ったもの: 左端から（2個）'],
      'zh-CN': ['距右端的距离 37 → 87 mm：孔和槽 2 个（盲孔，直径 5，深 13 mm），距另一端的距离不变', '长度变化后位置保持的：距左端（2 个）'],
    };
    for (const code of ['en', 'de', 'ja', 'zh-CN']) {
      const was = location.pathname + location.search;
      const root = document.body.appendChild(document.createElement('div'));
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      const dispose = await installLocalization(root);
      try {
        for (const p of [every, still]) {
          const l = [...versusSums(p).map(mixText), ...p.items.flatMap((x) => { const s = versusSay(p, { rows: p.now }, x, MM); return [...s.works, ...s.notes].map(mixText); })];
          expect([code, l.length > 1, l.filter((t) => /[가-힣]/.test(t))]).toEqual([code, true, []]);
        }
        expect(versusSay(r, { rows: r.now }, r.items[0]!, MM).works.map(mixText)).toEqual(LINES[code]);
      } finally {
        dispose();
        history.replaceState(null, '', was);
      }
    }
  });
});
