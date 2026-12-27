/**
 * 623차: 문의 무게에 맞는 경첩과 쇼바의 셈(src/app/hingejob.ts · hingestore.ts)과, 뒤집힌 면이 있는 부품의 무게(src/convert/bears.ts massOf). 화면은 tests/app/hingeview623.test.ts
 * 답은 손으로 셈한 것이다. 무작위로 지은 문 수백 개와 견주는 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import { type Heavy, hingesOf, liftAt, moreSpots, needOf, rowsOf, staysOk, type Swing } from '../src/app/hingejob';
import { freshHinges, type HingeBook, lastingHung, readHung, splitLine } from '../src/app/hingestore';
import type { Model, Way } from '../src/app/checkjob';
import { matMark } from '../src/app/loadworld';
import type { PlateList } from '../src/app/protocol';
import { massOf } from '../src/convert/bears';
import { frontsOf, sightFor, type Solid } from '../src/convert/clash';
import { G } from '../src/convert/tip';
import { type B, cut, mesh, run } from './boxes';
import { boxTris } from './sizeents';

const [W, H] = [600, 1400];
type Row = readonly [name: string, box: B, mat?: string];
const DENSE: Record<string, number> = { 나무: 700, 유리: 2500 };
/** 앞이 −y인 장 하나와 문들. iron: 철물과 무게(kg, 모르면 null) */
function look(doors: readonly Row[], irons: readonly (readonly [name: string, box: B, kg: number | null])[] = [], o: { book?: Partial<HingeBook>; way?: Way; add?: number; stay?: number; n?: number; tall?: number; shelves?: readonly number[]; more?: readonly Row[] } = {}): Swing[] {
  const T = o.tall ?? H;
  const body: Row[] = [['옆판', [0, 0, 0, 18, 330, T]], ['옆판', [W - 18, 0, 0, W, 330, T]], ['밑판', [18, 0, 0, W - 18, 330, 18]], ['윗판', [18, 0, T - 18, W - 18, 330, T]], ...(o.shelves ?? []).map((z): Row => ['선반', [18, 5, z, W - 18, 320, z + 18]]), ...(o.more ?? [])];
  const parts = [...body, ...doors];
  const solids: Solid[] = [...parts.map(([, b]): Solid => ({ tris: boxTris(b), board: true, hard: false })), ...irons.map(([, b]): Solid => ({ tris: boxTris(b), board: false, hard: true, bits: [boxTris(b)] }))];
  const at = { right: [1, 0, 0] as [number, number, number], front: [0, -1, 0] as [number, number, number] };
  const ask = { own: parts.map((_, i) => i), hard: irons.map((_, i) => parts.length + i), paths: new Map(parts.map((_, i) => [i, []])), ...at };
  const sight = sightFor(solids, at);
  const fronts = run(frontsOf(sight, ask));
  const model = { solids, aparts: solids.map((_, i) => [i]), units: [{ unit: null, ask, sight, fronts }], doors: fronts.leaves.map((leaf, k) => ({ key: `${k}`, unit: null, name: [], leaf, tied: false })) } as unknown as Model;
  const list = { rows: parts.map(([, , mat]) => ({ mats: [mat ?? '나무'] })) } as unknown as PlateList;
  return run(hingesOf(model, list, { aparts: solids.map((_, i) => ({ row: i < parts.length ? i : -1, nth: 0 })) } as never, {
    d: new Map(Object.entries(DENSE).map(([m, v]) => [matMark([m]), String(v)])), iron: (k) => irons[k - parts.length]![2], way: () => o.way ?? '',
    extra: () => (o.add || o.stay !== undefined ? { add: o.add ?? 0, stay: o.stay ?? null, n: o.n ?? null } : undefined), book: { ...freshHinges(), ...o.book },
  }));
}
const DOOR: Row = ['문', [2, -20, 2, W - 2, -2, H - 2]];
/** 왼쪽 옆판에 단 경첩 */
const hinge = (z: number): readonly [string, B, number | null] => ['경첩', [18, -2, z - 25, 60, 40, z + 25], null];
const r1 = (l: readonly number[]): number[] => l.map((v) => Math.round(10 * v) / 10);

describe('623차: 경첩의 수와 자리', () => {
  it('무게와 무게중심, 맨 위 경첩이 당겨지는 힘이 손셈과 같다. 손잡이는 무게를 넣은 것만 든다', () => {
    const [x] = look([DOOR], [hinge(102), hinge(1302), ['손잡이', [530, -50, 640, 550, -20, 760], 1.2]]);
    const board = 596 * 18 * 1396 * 700e-9;
    const kg = board + 1.2;
    const arm = (board * 298 + 1.2 * 538) / kg;
    expect([x!.side, r1(x!.spots.map((s) => s.at)), r1(x!.ends!), r1([x!.gap!])]).toEqual(['left', [100, 1300], [100, 96], [1200]]);
    expect([x!.kg, x!.arm, x!.pull]).toEqual([expect.closeTo(kg, 6), expect.closeTo(arm, 4), expect.closeTo((kg * G * arm) / 1200, 4)]);
    const [y] = look([DOOR], [hinge(102), hinge(1302), ['손잡이', [530, -50, 640, 550, -20, 760], null]]);
    expect([y!.kg, y!.bare]).toEqual([expect.closeTo(board, 6), 1]);
    // 철물로 세지 않은 가는 손잡이나 덧댄 몰딩도 문과 함께 돈다
    const [z] = look([DOOR], [hinge(102), hinge(1302)], { more: [['몰딩', [530, -50, 640, 540, -20, 940]]] });
    expect(z!.kg).toBeCloseTo(board + 10 * 30 * 300 * 700e-9, 6);
  });
  it('표는 줄마다 모두 드는 것 가운데 가장 적은 수이고, 높이만 적은 표와 무게만 적은 표가 따로면 많은 쪽이다. 어느 줄에도 들지 않으면 표에 없다', () => {
    const row = (tall: number | null, wide: number | null, kg: number | null, n: number) => ({ tall, wide, kg, n });
    const whole = [row(900, 600, 6, 2), row(1600, 600, 12, 3), row(2000, 600, 17, 4)];
    expect([needOf(whole, 900, 600, 6), needOf(whole, 700, 400, 9), needOf(whole, 1500, 600, 5), needOf(whole, 1500, 650, 5), needOf([], 1, 1, 1)]).toEqual([2, 3, 3, Infinity, null]);
    const apart = [row(900, null, null, 2), row(1600, null, null, 3), row(null, null, 6, 2), row(null, null, 12, 3), row(null, null, 17, 4)];
    expect([needOf(apart, 800, 600, 15), needOf(apart, 1500, 600, 5), needOf(apart, 800, 600, 20), needOf(apart, 800, 600, null), needOf([row(900, null, null, 2), row(900, null, 5, 0)], 800, 1, null)]).toEqual([4, 3, Infinity, null, 2]);
  });
  it('모자라면 가장 넓은 사이를 고르게 나누되 선반을 비키고, 비킬 데가 없으면 그 수를 준다', () => {
    expect(r1(moreSpots([100, 1300], 2, 60, 1340, [], 26).at)).toEqual([500, 900]);
    // 가운데 700에 선반(690 ~ 708): 경첩의 절반만큼 비켜 가까운 734
    expect(r1(moreSpots([100, 1300], 1, 60, 1340, [[690, 708]], 26).at)).toEqual([734]);
    expect(r1(moreSpots([], 3, 60, 1340, [], 26).at)).toEqual([60, 700, 1340]);
    expect(r1(moreSpots([80], 1, 60, 1340, [], 26).at)).toEqual([1340]);
    expect(moreSpots([100, 200], 1, 100, 200, [[120, 180]], 26)).toEqual({ at: [], tight: 1 });
    const rules = [{ tall: null, wide: null, kg: 30, n: 3 }];
    const [x] = look([DOOR], [hinge(102), hinge(1302)], { book: { rules, near: 60, far: 90, gap: 1000 }, shelves: [692] });
    expect([x!.need, r1(x!.more), x!.flags]).toEqual([3, [734], ['far', 'wide', 'few']]);
    // 선반 높이에 단 경첩
    const [y] = look([DOOR], [hinge(102), hinge(700)], { shelves: [692] });
    expect([y!.hits.map((q) => q.spot), y!.flags]).toEqual([[1], ['hit']]);
  });
  it('유리를 끼운 넓고 낮은 문은 세로 살에만 경첩이 닿아도 한 문이고, 판과 유리의 무게를 저마다 센다', () => {
    // 가로 살(516)이 세로 살(246)보다 240 넘게 길다
    const tall = 250;
    const frame: Row[] = [['틀', [2, -20, 2, 42, -2, tall - 2]], ['틀', [W - 42, -20, 2, W - 2, -2, tall - 2]], ['살', [42, -20, 2, W - 42, -2, 42]], ['살', [42, -20, tall - 42, W - 42, -2, tall - 2]], ['유리', [42, -14, 42, W - 42, -9, tall - 42], '유리']];
    const irons = [['경첩', [10, -2, tall - 26, 50, 40, tall - 2], null], ['경첩', [W - 50, -2, tall - 26, W - 10, 40, tall - 2], null]] as const;
    const got = look(frame, irons, { tall, book: { tall: 'door' } });
    const wood = (2 * 40 * 246 + 2 * 516 * 40) * 18 * 700e-9;
    const glass = 516 * 166 * 5 * 2500e-9;
    expect(got.map((x) => [x.side, x.kg, x.spots.length])).toEqual([['up', expect.closeTo(wood + glass, 6), 2]]);
    expect(got[0]!.lf).toBeCloseTo((wood + glass) * 246, 3);
  });
  it('셈할 수 없는 문은 까닭을 준다: 여는 쪽 · 밀도 · 판이 아닌 것 · 긴 경첩 · 없는 경첩 · 장의 일부만 막은 문', () => {
    const lacks = (l: Swing[]): string[][] => l.map((x) => [...x.lacks]);
    expect(lacks(look([DOOR]))).toEqual([['side']]);
    expect(lacks(look([DOOR], [], { way: 'left' }))).toEqual([['none']]);
    expect(lacks(look([['문', DOOR[1], '모르는 것']], [hinge(102), hinge(1302)]))).toEqual([['dense']]);
    expect(lacks(look([DOOR], [['경첩', [2, -2, 20, 40, 0, 1380], null]], { way: 'left' }))).toEqual([['long']]);
    const low: Row = ['문', [2, -20, 1002, W - 2, -2, H - 2]];
    expect(lacks(look([low], [], { way: 'up' }))).toEqual([['none', 'body']]);
    // 한 문이면 하나로 모은다
    const two = look([['문', [2, -20, 2, 299, -2, H - 2]], ['문', [301, -20, 2, W - 2, -2, H - 2]]], [], { way: 'left' });
    expect(rowsOf(two, () => '문').map((x) => x.all.length)).toEqual([2]);
    // 반올림의 경계(0.05)를 사이에 둔 같은 문은 한 줄이고, 경첩이 0.4 mm 다른 문은 다른 줄이다
    const [x] = look([DOOR], [hinge(102), hinge(1302)]) as [Swing];
    const at = (by: number): Swing => ({ ...x, size: [W + 0.05 + by, x.size[1], x.size[2]] });
    const down = (by: number): Swing => ({ ...x, spots: x.spots.map((q, k) => (k ? q : { ...q, at: q.at + by })) });
    expect([[at(-1e-6), at(1e-6)], [x, down(0.4)]].map((l) => rowsOf(l, () => '문').map((r) => r.all.length))).toEqual([[2], [1, 1]]);
  });
});

describe('623차: 위로 여는 문', () => {
  it('드는 힘은 무게 × 가로로 나온 거리 ÷ 문의 길이다. 두 짝으로 접으면 끝이 곧게 오르며 드는 일로 셈한다', () => {
    const one: Heavy[] = [{ kg: 5, u: 200, d: 9, leaf: 0 }];
    expect([0, 30, 90].map((v) => liftAt(one, [400], v))).toEqual([expect.closeTo((5 * G * 9) / 400), expect.closeTo((5 * G * (100 + 9 * Math.cos(Math.PI / 6))) / 400), expect.closeTo((5 * G * 200) / 400)]);
    // 같은 두 짝(길이 300, 무게중심이 가운데, 두께는 보지 않음): 처음 짝은 150 sin, 둘째는 300 sin + 150 sin을 오르고 끝은 600 sin을 오른다
    const two: Heavy[] = [{ kg: 3, u: 150, d: 0, leaf: 0 }, { kg: 3, u: 450, d: 0, leaf: 1 }];
    expect([30, 60, 90].map((v) => liftAt(two, [300, 300], v))).toEqual([30, 60, 90].map(() => expect.closeTo((3 * G * (150 + 450)) / 600, 3)));
    // 둘째가 짧으면 그 각까지 접히지 않는다
    expect(liftAt(two, [320, 280], 80)).toBe(null);
  });
  it('쇼바의 값은 장의 높이 × 무게이고, 고른 수로 나눈 몫이 표의 폭을 벗어나면 말한다', () => {
    const tall = 400;
    const door: Row = ['문', [2, -20, 2, W - 2, -2, tall - 2]];
    const irons = [['경첩', [40, -2, tall - 58, 80, 40, tall - 18], null], ['경첩', [W - 80, -2, tall - 58, W - 40, 40, tall - 18], null], ['쇼바', [18, -2, 120, 38, 90, 230], null], ['쇼바', [W - 38, -2, 120, W - 18, 90, 230], null], ['손잡이', [280, -40, 20, 320, -20, 40], 0.5]] as const;
    const kg = 596 * 18 * 396 * 700e-9 + 0.5;
    const stays = [{ name: '가', lo: 400, hi: 1000, n: 1 }, { name: '나', lo: 1300, hi: 2600, n: 1 }, { name: '다', lo: 500, hi: 1200, n: 2 }];
    const at = (stay: number, more: Partial<HingeBook> = {}, n?: number): Swing => look([door], irons, { tall, stay, ...(n ? { n } : {}), book: { stays, ...more } })[0]!;
    const x = at(0);
    expect([x.side, x.stays.length, x.n, x.lf, x.share, x.flags]).toEqual(['up', 2, 2, expect.closeTo(kg * 400, 3), expect.closeTo(kg * 200, 3), []]);
    expect([at(1).flags, at(2).flags, at(1, {}, 1).flags]).toEqual([['strong'], ['weak'], []]);
    expect(at(0, { twice: true }).lf).toBeCloseTo((kg + 0.5) * 400, 3);
    expect(x.fits.map((q) => `${stays[q.stay]!.name}${q.n}`)).toEqual(['가2', '가3', '나1', '다3']);
    expect([staysOk({ name: '', lo: null, hi: 5, n: 2 }, 3), staysOk({ name: '', lo: 5, hi: null, n: 1 }, 3)]).toEqual([1, -1]);
  });
});

describe('623차: 뒤집힌 면과 표 읽기', () => {
  it('컵 자리의 바닥만 뒤집힌 판도 자리의 부피를 뺀다. 속에 든 껍데기는 빈 데다', () => {
    // 100 × 20 × 100의 판에 30 × 12 × 30의 자리: 면을 그대로 더하면 2.5% 무겁다
    const t = mesh({ boxes: cut([0, 0, 0, 100, 20, 100], [35, 8, 35, 65, 20, 65]) });
    const want = 100 * 20 * 100 - 30 * 12 * 30;
    const flip = (on: (y: number) => boolean): Float64Array => { const f = Float64Array.from(t); for (let k = 0; k < f.length; k += 9) if ([1, 4, 7].every((c) => on(f[k + c]!))) for (let c = 0; c < 3; c++) [f[k + 3 + c], f[k + 6 + c]] = [f[k + 6 + c]!, f[k + 3 + c]!]; return f; };
    const floor = flip((y) => Math.abs(y - 8) < 1e-6);
    expect([massOf(t).volume, massOf(floor).volume]).toEqual([expect.closeTo(want, 3), expect.closeTo(want, 3)]);
    expect(massOf(floor).at.map((v) => +v.toFixed(4))).toEqual(massOf(t).at.map((v) => +v.toFixed(4)));
    const hollow = Float64Array.from([...boxTris([0, 0, 0, 100, 100, 100]), ...boxTris([20, 20, 20, 60, 60, 60])]);
    expect(massOf(hollow).volume).toBeCloseTo(1e6 - 64000, 3);
  });
  it('붙여넣은 줄을 언어의 소수점대로 읽고, 어긋난 것은 글로 남긴다. 파일의 기억은 꼴이 맞는 것만 읽는다', () => {
    expect([splitLine('1,600\t600 mm\t≤ 12.5 kg\t3개', false), splitLine('1600;–;12,5;3', true), splitLine('  ', false), splitLine('가 나  960  2.215,5  2', true)]).toEqual([[1600, 600, 12.5, 3], [1600, null, 12.5, 3], null, ['가 나', 960, 2215.5, 2]]);
    expect(splitLine('여섯\t2', false)).toEqual(['여섯', 2]);
    const l = readHung([['0a1b2c3d', 1.5, '', 0], ['@3/1', 0, '0a1b2c3d', 2], ['0a1b2c3d', 0, '', 0], ['나쁨', 1, '', 0], ['0a1b2c3d~1', -1, '', 0]]);
    expect([l, lastingHung(l), lastingHung([l[1]!])]).toEqual([[['0a1b2c3d', 1.5, '', 0], ['@3/1', 0, '0a1b2c3d', 2]], [['0a1b2c3d', 1.5, '', 0]], undefined]);
  });
});

describe('626차: 위아래로 여는 문의 표와 상자보다 큰 앞판', () => {
  const LID: Row = ['덮개', [2, -20, 2, W - 2, -2, 398]];
  /** 위 끝에 단 경첩 */
  const top = (x: number, z = 382): readonly [string, B, number | null] => ['경첩', [x - 25, -2, z - 28, x + 25, 45, z], null];
  const row = (wide: number | null, kg: number | null, n: number) => ({ tall: null, wide, kg, n });
  it('위로 여는 문은 제 표와만 견주고, 문이 장을 덮으면 장의 폭으로 본다. 더 달 자리는 왼쪽 끝에서 재고 세운 판을 비킨다', () => {
    const near = { near: 60 };
    // 문은 596이지만 장은 600이다: 598까지 2개인 표에서 3개다
    const flaps = [row(598, null, 2), row(900, null, 3)];
    const [x] = look([LID], [top(80), top(520)], { tall: 400, book: { flaps, ...near } });
    expect([x!.side, x!.wide, x!.need, x!.flags, r1(x!.more)]).toEqual(['up', 600, 3, ['few'], [298]]);
    // 가운데에 칸막이가 서 있으면 절반(26)만큼 비킨다. 문의 왼쪽 끝은 2
    const [y] = look([LID], [top(80), top(520)], { tall: 400, book: { flaps, ...near }, more: [['칸막이', [291, 0, 18, 309, 320, 382]]] });
    expect(r1(y!.more)).toEqual([263]);
    // 칸마다 덮개가 있으면 그 칸의 두 판의 바깥까지다: 0 ~ 309와 291 ~ 600. 문은 296.5다
    const bays: Row[] = [['덮개', [2, -20, 2, 298.5, -2, 398]], ['덮개', [301.5, -20, 2, W - 2, -2, 398]]];
    expect(look(bays, [top(60), top(250), top(350), top(540)], { tall: 400, book: { flaps: [row(300, null, 2), row(900, null, 3)] }, more: [['칸막이', [291, 0, 18, 309, 320, 382]]] }).map((z) => [z.wide, z.need, z.flags])).toEqual([[309, 3, ['few']], [309, 3, ['few']]]);
    // 맞대 붙인 옆 장의 옆판(-18 ~ 0)은 이 장의 폭이 아니다
    expect(look([bays[0]!], [top(60), top(250)], { tall: 400, book: { flaps: [row(300, null, 2), row(900, null, 3)] }, more: [['칸막이', [291, 0, 18, 309, 320, 382]], ['옆장옆판', [-18, 0, 0, 0, 320, 400]]] }).map((z) => z.wide)).toEqual([309]);
    // 옆으로 여는 문의 표만 넣었으면 견주지 않는다. 반대도 같다
    expect([look([LID], [top(80), top(520)], { tall: 400, book: { rules: [{ tall: 300, wide: null, kg: null, n: 5 }] } })[0]!.need, look([DOOR], [hinge(102), hinge(1302)], { book: { flaps } })[0]!.need]).toEqual([null, null]);
    expect(look([LID], [top(80), top(520)], { tall: 400, book: { flaps: [row(599, null, 2)] } })[0]!.flags).toEqual(['over']);
  });
  it('두 짝으로 접는 문은 합친 무게로 보고, 두 짝을 잇는 경첩도 같은 수와 견준다', () => {
    const pair: Row[] = [['위짝', [2, -20, 201, W - 2, -2, 398]], ['아래짝', [2, -20, 2, W - 2, -2, 199]]];
    const mid = (x: number): readonly [string, B, number | null] => ['이음', [x - 25, -2, 175, x + 25, 4, 225], null];
    const kg = 2 * 596 * 18 * 197 * 700e-9;
    const [x] = look(pair, [top(80), top(300), top(520), mid(80), mid(520)], { tall: 400, book: { flaps: [row(null, kg - 0.01, 2), row(null, kg + 0.01, 3)] } });
    expect([x!.fold, x!.spots.length, x!.seam, x!.need, x!.flags]).toEqual([true, 3, 2, 3, ['seam']]);
  });
  it('경첩이 없고 바로 뒤가 서랍 하나인 큰 판은 문으로 세지 않는다. 사람이 여는 쪽을 고르면 문이다', () => {
    const tray: Row[] = [['통옆', [31, 0, 60, 46, 300, 160]], ['통옆', [W - 46, 0, 60, W - 31, 300, 160]], ['통앞', [46, 0, 60, W - 46, 15, 160]], ['통뒤', [46, 285, 60, W - 46, 300, 160]], ['통밑', [31, 0, 51, W - 31, 300, 60]]];
    expect([look([DOOR, ...tray]).length, look([DOOR, ...tray], [], { way: 'left' }).map((x) => x.side)]).toEqual([0, ['left']]);
    // 서랍이 앞판에서 떨어져 있으면 문 뒤의 속서랍이다
    expect(look([DOOR, ...tray.map(([n, b]): Row => [n, [b[0], b[1] + 20, b[2], b[3], b[4] + 20, b[5]]])]).length).toBe(1);
  });
});
