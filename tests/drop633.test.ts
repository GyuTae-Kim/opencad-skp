/**
 * 633차: 위에서 놓는 인덕션과 개수대의 자리(src/app/dropjob.ts · dropstore.ts)와, 전선을 끼울 조립 단계(src/app/threads.ts). 답은 손으로 셈한 것이다. 많은 꼴은 저장소에 넣지 않은 자가 본다
 */
import { afterEach, expect, it } from 'vitest';
import type { Model } from '../src/app/checkjob';
import { biteOf, buysOf, cutsOf, type DropAsk, type DropGot, dropAll, isBad, openingsIn, shadow, toRound, topsOver } from '../src/app/dropjob';
import { blankDrop, type Drop, type DropBook, DROP_KEY, type DropSeat, editDrops, freshDrop, type KeptDrop, lastingDrop, loadDrops, packDrop, readDrop, resetDrops } from '../src/app/dropstore';
import type { Plank } from '../src/app/holejob';
import { lotMark } from '../src/app/neststore';
import { backsOf, holderOf, type Stage, whenOf } from '../src/app/threads';
import { frontsOf, sightFor, type Solid } from '../src/convert/clash';
import { type Frame, type Seen, seenIn } from '../src/convert/unmake';
import { type B, type Block, mesh, part, run } from './boxes';

afterEach(() => resetDrops());
/** 폭 800 · 깊이 560 · 높이 720의 아래장. 윗면에는 앞 · 뒤 가로대(100 × 18), 뒤판의 앞면은 540. 그 옆에 폭 400의 장이 닿아 있다. 상판은 앞으로 20 나온 1220 × 600 × 30 */
const BODY: Block[] = [
  part('왼', [0, 0, 0, 18, 560, 720]), part('오', [782, 0, 0, 800, 560, 720]), part('밑', [18, 0, 100, 782, 560, 118]), part('뒤', [18, 540, 118, 782, 549, 702]),
  part('앞대', [18, 0, 702, 782, 100, 720]), part('뒷대', [18, 440, 702, 782, 540, 720]),
];
const TOP = part('상판', [0, -20, 720, 1220, 580, 750]);
const drawer = (z: number, long: number, tall = 150): Block[] => [part('통옆', [31, 2, z, 46, 2 + long, z + tall]), part('통옆', [754, 2, z, 769, 2 + long, z + tall]), part('통앞', [46, 2, z, 754, 17, z + tall]), part('통뒤', [46, long - 13, z, 754, 2 + long, z + tall]), part('통밑', [46, 17, z + 6, 754, long - 13, z + 15]), part('앞판', [3, -19, z - 5, 797, -1, z + tall + 5])].map((p) => ({ ...p, path: [7, z] }));
function modelOf(own: readonly Block[], top: Block = TOP, more: readonly Block[] = []): { model: Model; planks: Plank[]; names: string[] } {
  const all = [...own, top, ...more];
  const solids = all.map((p): Solid => ({ tris: mesh(p), board: !p.name.startsWith('철'), hard: p.name.startsWith('철') }));
  const unit = (l: readonly number[], no: number): unknown => { const ask = { own: l, hard: [], paths: new Map(l.map((i) => [i, all[i]!.path ?? [1]])), right: [1, 0, 0], front: [0, -1, 0] }; const sight = sightFor(solids, ask as never); return { unit: { no, name: [], own: l }, ask, sight, fronts: run(frontsOf(sight, ask as never)) }; };
  const side = more.flatMap((p, i) => (p.name.startsWith('옆장') ? [own.length + 1 + i] : []));
  const model = { solids, aparts: all.map((_, i) => [i]), irons: new Map(), base: [0, 0, 0], mm: 1, rooms: all.map(() => false), units: [unit(own.map((_, i) => i), 1), ...(side.length ? [unit(side, 2)] : [])], doors: [] } as unknown as Model;
  const planks = all.flatMap((p, k): Plank[] => { const s = model.units[0]!.sight.of(k); const a = ([0, 1, 2] as const).reduce<0 | 1 | 2>((m, c) => (s.hi[c]! - s.lo[c]! < s.hi[m]! - s.lo[m]! ? c : m), 0); return p.name.startsWith('철') ? [] : [{ k, unit: 0, id: lotMark(`${p.name}${k}`), row: k, board: { a, u: a ? 0 : 1, v: a === 2 ? 1 : 2, lo: [...s.lo], hi: [...s.hi] } as Plank['board'], out: [0, 0, 0, 0], like: [k, 0] }]; });
  return { model, planks, names: all.map((p) => p.name) };
}
/** 본체 540 × 470 × 52(상판의 윗면에서), 구멍 560 × 490, 테두리 600 × 520 */
const HOB: Drop = { ...blankDrop('쿡탑'), w: 540, d: 470, h: 52, c: 560, e: 490, r: 10, f: 600, g: 520, front: 50, back: 40, side: 50, under: 20, air: 0 };
const book = (items: Drop[] = [HOB], more: Partial<DropBook> = {}): DropBook => ({ items, gap: 100, slack: 0, keep: 20, ...more });
const seat = (more: Partial<DropSeat> = {}): DropSeat => ({ item: lotMark('쿡탑'), unit: 1, id: '', how: 'mid', x: null, y: null, far: [false, false], to: 0, ...more });
const all = (m: Pick<DropAsk, 'model' | 'planks'>, seats: DropSeat[] = [seat()], b: DropBook = book(), more: Partial<KeptDrop> = {}, seam: number | null = 100): DropGot[] => run(dropAll({ ...m, book: b, kept: { ...freshDrop(), seats, ...more }, seam }));
const round = (l: readonly number[]): number[] => l.map((v) => +v.toFixed(2));
const hits = (names: string[], x: DropGot): unknown[] => x.bumps.map((b) => [names[b.k], b.zone, ...round(b.by), ...(b.pull === undefined ? [] : [+b.pull.toFixed(2)])]);

it('본체는 구멍이 아니라 본체의 크기로 견주고, 깊이는 상판의 윗면에서 잰다. 구멍의 앞뒤를 바꾸지 않는다', () => {
  const m = modelOf(BODY);
  const [x] = all(m);
  // 장의 가운데 400, 상판의 앞 끝(−20)에서 50: 구멍은 120 ~ 680, 30 ~ 520. 본체는 130 ~ 670, 40 ~ 510, 밑은 750 − 52 = 698
  expect([x!.hole, x!.boxes.body]).toEqual([{ lo: [120, 30], hi: [680, 520] }, { lo: [130, 40, 698], hi: [670, 510, 750] }]);
  // 앞 가로대(0 ~ 100)와 60, 뒤 가로대(440 ~ 540)와 70, 높이로 18 겹친다. 옆판까지는 닿지 않는다
  expect(hits(m.names, x!)).toEqual([['앞대', 'body', 540, 60, 18], ['뒷대', 'body', 540, 70, 18]]);
  expect(x!.bumps.map((b) => [b.carve!.how, round([b.carve!.wide, b.carve!.deep, b.carve!.left])])).toEqual([['notch', [540, 60, 40]], ['notch', [540, 70, 30]]]);
  // 상판 끝까지: 앞 50 · 뒤 60 · 왼쪽 120 · 오른쪽 540, 가장 얇은 데 50
  expect([Object.values(x!.margins).map((v) => round([v!.by, v!.need!])), +x!.thin!.toFixed(2), x!.over]).toEqual([[[50, 50], [60, 40], [120, 50], [540, 50]], 50, 0]);
  // 폭과 깊이를 바꾸면 깊이 560의 구멍은 상판의 뒤로 나간다
  expect([x!.off, all(m, [seat()], book([{ ...HOB, c: 490, e: 560 }]))[0]!.off]).toEqual([false, true]);
});
it('가로대를 파내면 비고, 낼 구멍과 파낼 자리를 준다. 남길 폭보다 좁거나 두 동강이 나면 파내지 않는다', () => {
  const m = modelOf(BODY);
  const [x] = all(m, [seat()], book(), { notch: true });
  expect([isBad(x!), x!.blinds, x!.bumps.map((b) => b.dug)]).toEqual([false, [], [true, true]]);
  const { ask, from, dug } = cutsOf([x!], m.model);
  expect([from.map((f) => m.names[f.k]), dug.map((f) => m.names[f.k])]).toEqual([['상판'], ['앞대', '뒷대']]);
  // 앞 가로대는 40부터 뒤 끝 너머까지, 뒤 가로대는 앞 끝 너머부터 510까지
  expect(ask.notches!.map((n) => [n.ring.map((p) => round(p.slice(0, 2))), n.n])).toEqual([[[[130, 40], [670, 40], [670, 101], [130, 101]], undefined], [[[130, 439], [670, 439], [670, 510], [130, 510]], undefined]]);
  expect(ask.cuts[0]!.ring.reduce((l, p) => [Math.min(l[0]!, p[0]), Math.max(l[1]!, p[0]), Math.min(l[2]!, p[1]), Math.max(l[3]!, p[1])], [1e9, -1e9, 1e9, -1e9]).map((v) => +v.toFixed(4))).toEqual([120, 680, 30, 520]);
  // 귀는 반지름 10으로 둥글다: 귀(120, 30)에서 호까지 10 × (√2 − 1) = 4.14
  const corner = ask.cuts[0]!.ring.reduce((m, p) => Math.min(m, Math.hypot(p[0] - 120, p[1] - 30)), 1e9);
  expect([corner > 4.1, corner < 4.3]).toEqual([true, true]);
  // 남길 폭 35면 뒤 가로대(30 남음)는 파내지 않는다. 여유 10을 두면 앞 50 · 뒤 20이 남는다
  expect(all(m, [seat()], book([HOB], { keep: 35 }), { notch: true })[0]!.bumps.map((b) => !!b.dug)).toEqual([true, false]);
  expect(all(m, [seat()], book([HOB], { slack: 10 }), { notch: true })[0]!.bumps.map((b) => b.carve!.left)).toEqual([30, 20]);
  // 여유를 넣지 않았으면 그렇다고 말한다
  expect(all(m, [seat()], book([HOB], { slack: null }), { notch: true })[0]!.blinds).toEqual(['slack']);
  // 온 윗판이면 속을 뚫고, 가로대가 본체의 깊이 안에 통째로 들면 두 동강이 난다
  const full = modelOf([...BODY.slice(0, 4), part('윗판', [18, 0, 702, 782, 540, 720]), part('가운뎃대', [18, 200, 700, 782, 280, 720])]);
  expect(all(full, [seat()], book(), { notch: true })[0]!.bumps.map((b) => [full.names[b.k], b.carve!.how, b.carve!.left, !!b.dug])).toEqual([['윗판', 'hole', 30, true], ['가운뎃대', 'cut', 0, false]]);
  // 파내고 남은 살(510 ~ 540)에 배수관(앞뒤 490 ~ 530, 윗면 710)이 걸리면 그것은 그대로 걸린 것이다. 배수관이 파낸 데(510까지) 안이면 없다
  const pipe = (py: number): unknown[] => { const [y] = all(m, [seat()], book([{ ...HOB, kind: 'sink', h: 40, under: 0, px: 270, py, pd: 40, ph: 100 }]), { notch: true }); return [hits(m.names, y!).slice(1), isBad(y!)]; };
  expect([pipe(470), pipe(440)]).toEqual([[[['뒷대', 'body', 540, 70, 10], ['뒷대', 'drain', 40, 20, 8]], true], [[['뒷대', 'body', 540, 70, 10]], false]]);
  // 세운 가로대(앞뒤 18, 높이 90)는 앞에서 보아 위에서 52 + 20 − 30 = 42를 따낸다: 48이 남는다
  const stand = modelOf([...BODY.slice(0, 4), part('세운대', [18, 60, 630, 782, 78, 720])]);
  const up = all(stand, [seat()], book(), { notch: true });
  expect([up[0]!.bumps[0]!.carve, cutsOf(up, stand.model).ask.notches![0]!.n!.map((v) => v + 0)]).toEqual([{ how: 'notch', a: 1, u: [130, 670], v: [678, 721], wide: 540, deep: 42, left: 48 }, [0, 1, 0]]);
});
it('서랍은 닫은 자리만이 아니라 다 뺄 때까지 본다', () => {
  // 높이 550 ~ 700의 서랍: 뒤판(487 ~ 502)이 닫은 채로 본체(40 ~ 510)의 밑 698과 2 겹친다
  const near = modelOf([...BODY.slice(0, 4), ...drawer(550, 500)]);
  const sink: Drop = { ...HOB, kind: 'sink', h: 52, under: 0, px: 270, py: 235, pd: 100, ph: 100 };
  expect(hits(near.names, all(near, [seat()], book([{ ...sink, pd: null }]))[0]!)).toEqual([['통뒤', 'body', 540, 0, 2, 0]]);
  // 깊이 200의 얕은 서랍은 배수관(앞에서 225 ~ 325)에 닫은 채로는 닿지 않는다. 뒤판이 217에 있어 빼도 멀어질 뿐이다
  const shy = modelOf([...BODY.slice(0, 4), ...drawer(500, 200)]);
  expect(hits(shy.names, all(shy, [seat()], book([sink]))[0]!)).toEqual([]);
  // 깊이 500이고 뒤가 낮지 않은 서랍: 밑에 배수관이 드는 통은 밑판이 낮아(506 ~ 515) 배수관(598 ~ 698)에 닿지 않고, 빼면 뒤판(487 ~ 502)이 162 앞으로 와서 걸린다
  const long = modelOf([...BODY.slice(0, 4), ...drawer(500, 500)]);
  const [x] = all(long, [seat()], book([sink]));
  expect(hits(long.names, x!)).toEqual([['통뒤', 'drain', 100, 0, 52, 162]]);
});
it('옮길 거리는 본 것이 모두 비는 가장 가까운 자리다. 한 쪽으로 옮겨서 되지 않으면 없다', () => {
  // 칸막이가 300에: 본체(130 ~ 670)와 겹친다. 왼쪽으로는 상판 끝에 막히고, 오른쪽으로는 칸막이를 지나 옆판(782)에 걸린다
  const wide = modelOf([...BODY.slice(0, 4), part('칸', [300, 20, 118, 318, 540, 715])]);
  const [x] = all(wide, [seat()], book([{ ...HOB, w: 250, c: 270, f: 300 }]));
  // 본체 250: 275 ~ 525, 칸막이와 25부터 겹친다. 오른쪽으로 43(318 − 275), 왼쪽으로 225(525 − 300)면 옆으로 상판 끝까지 40이라 50에 모자란다
  expect([hits(wide.names, x!), x!.moves.map((m) => [m.side, +m.by.toFixed(2)])]).toEqual([[['칸', 'body', 18, 470, 17]], [['right', 43]]]);
  // 상판 끝까지의 거리를 30으로 봐주면 왼쪽도 된다
  expect(all(wide, [seat()], book([{ ...HOB, w: 250, c: 270, f: 280, side: 30 }]))[0]!.moves.map((m) => [m.side, +m.by.toFixed(2)])).toEqual([['left', 225], ['right', 43]]);
  // 앞의 왼쪽 500까지 다른 상판이 맞닿아 있다(이음). 구멍 250 ~ 550은 앞 끝까지 40이라 50에 모자라고, 왼쪽으로 50 옮기면 앞이 모두 이음이라 끝이 없다
  const joined = modelOf(BODY.slice(0, 4), TOP, [part('상판 2', [0, -600, 720, 500, -20, 750])]);
  expect(all(joined, [seat({ y: 40 })], book([{ ...HOB, w: 280, c: 300, f: 320 }]), {}, 30)[0]!.moves.map((m) => [m.side, +m.by.toFixed(2)])).toEqual([['left', 50], ['back', 10]]);
});
it('634차: 본체가 구멍의 한쪽에 있으면 그 자리로 견준다. 비운 쪽은 가운데이고, 구멍의 변 밖으로 나가면 들어가지 않는다', () => {
  const m = modelOf(BODY);
  // 구멍 −30 ~ 530, 본체 460은 가운데면 20 ~ 480이라 왼 옆판(0 ~ 18)에서 2 떨어진다
  const at = (more: Partial<Drop>): DropGot => all(m, [seat({ how: 'hand', x: 250, y: 60 })], book([{ ...HOB, w: 460, d: 300, h: 40, under: 0, side: 0, ...more }]))[0]!;
  const spot = (x: DropGot): number[] => [x.boxes.body!.lo[0], x.boxes.body!.lo[1]];
  // 앞 변은 상판의 앞 끝(−20)에서 60이라 40, 깊이 490의 가운데면 135부터다
  expect([spot(at({})), spot(at({ ox: 0 })), spot(at({ ox: 0, oy: 0 })), hits(m.names, at({})).filter((x) => (x as string[])[0] === '왼'), hits(m.names, at({ ox: 20, oy: 190 })).filter((x) => (x as string[])[0] === '왼')]).toEqual([[20, 135], [-30, 135], [-30, 40], [], [['왼', 'body', 18, 300, 10]]]);
  expect([at({ ox: 100 }).misfits, at({ ox: 101 }).misfits, at({ oy: 191 }).misfits, at({ w: 570, ox: 0 }).misfits]).toEqual([[], ['beyond'], ['beyond'], ['big']]);
  // 배수구는 본체의 끝에서 잰다: 본체를 따라간다
  expect(round(all(m, [seat()], book([{ ...HOB, kind: 'sink', w: 400, ox: 10, px: 50, py: 60 }]))[0]!.drain!.slice(0, 1))).toEqual([180]);
});
it('634차: 옮길 거리는 이음을 가로지른 구멍에서도, 이음의 끝점에서 비스듬히도 꼭 그만큼 떨어지는 가장 가까운 자리다', () => {
  // 상판이 x = 600에서 끊겼다. 구멍 300 × 490(귀의 반지름 0)의 가운데는 620: 이음에서 100 떨어지려면 왼쪽으로 270, 오른쪽으로 230
  const two = modelOf(BODY.slice(0, 4), part('상판', [0, -20, 720, 600, 580, 750]), [part('옆상판', [600, -20, 720, 1400, 580, 750])]);
  const small = { ...HOB, w: 280, d: 300, c: 300, r: 0, f: 320, h: 20, under: 0, side: 0 };
  const x = all(two, [seat({ how: 'hand', x: 620, y: 60, id: two.planks.at(-1)!.id })], book([small]))[0]!;
  expect(x.moves.filter((q) => q.side === 'left' || q.side === 'right').map((q) => [q.side, +q.by.toFixed(1)])).toEqual([['right', 230]]);
});
it('테두리와 이음, 두 기구의 사이, 이미 난 구멍을 본다. 넣지 않은 값은 견주지 않고 말한다', () => {
  // 두 토막의 상판: 이음이 700에. 구멍의 오른쪽 변 680에서 20
  const two = modelOf(BODY, part('상판', [0, -20, 720, 700, 580, 750]), [part('상판 2', [700, -20, 720, 1220, 580, 750])]);
  const [x] = all(two);
  expect([x!.seam, x!.margins.right, isBad({ ...x!, bumps: [] })]).toEqual([{ by: 20, need: 100 }, { by: 20, need: null, seam: true }, true]);
  expect(all(two, [seat()], book(), {}, null)[0]!.blinds).toEqual(['seam']);
  // 테두리 600은 왼쪽으로 100까지 가서 상판 안이고, 오른쪽 이음을 넘는 것은 밖이 아니다. 뒤에서 15 띄우면 테두리(뒤로 15)는 꼭 끝이고, 10이면 5 나간다
  const over = (y: number): number => +all(modelOf(BODY), [seat({ y, far: [false, true] })])[0]!.over.toFixed(3);
  expect([over(15), over(10)]).toEqual([0, 5]);
  // 두 기구: 가운데 400과, 오른쪽 끝에서 −220(1020). 폭 200의 구멍은 920부터라 240 떨어진다
  const m = modelOf(BODY);
  const pair = all(m, [seat(), seat({ item: lotMark('작은'), how: 'hand', x: 1020, y: 60 })], book([HOB, { ...HOB, name: '작은', w: 180, c: 200, f: 220 }], { gap: 300 }));
  expect(pair.map((p) => p.nears)).toEqual([[{ seat: 1, by: 240, need: 300, rims: false }], [{ seat: 0, by: 240, need: 300, rims: false }]]);
  // 본체가 구멍보다 크거나 테두리가 구멍을 덮지 못한다
  expect([all(m, [seat()], book([{ ...HOB, w: 561 }]))[0]!.misfits, all(m, [seat()], book([{ ...HOB, f: 560 }]))[0]!.misfits]).toEqual([['big'], ['rim']]);
  // 이미 난 구멍에 놓으면 그 크기로 본다: 500이면 본체 540이 들어가지 않는다
  const cut = modelOf(BODY, part('상판', [0, -20, 720, 1220, 580, 750], [150, 40, 700, 650, 530, 800]));
  const [y] = all(cut, [seat({ how: 'hole' })]);
  expect([y!.had, y!.misfits, y!.moves, cutsOf([y!], cut.model).ask.cuts]).toEqual([[500, 490], ['tight'], [], []]);
  // 그 자리에 또 뚫지 않는다
  expect(all(cut)[0]!.off).toBe(true);
  // 가장 얇은 살은 구멍의 둥근 귀에서 잰다: 귀(680, 520)의 가운데(670, 510)에서 작은 구멍의 귀(700, 540)까지 42.43 − 10. 수전 구멍처럼 작은 것은 놓을 데로 주지 않는다
  const near = modelOf(BODY, part('상판', [0, -20, 720, 1220, 580, 750], [700, 540, 700, 760, 570, 800]));
  expect([all(near)[0]!.thin!, all(near, [seat()], book([{ ...HOB, r: 0 }]))[0]!.thin!].map((v) => +v.toFixed(2))).toEqual([32.43, 28.28]);
  expect(openingsIn(near.model, 0, near.planks.find((q) => near.names[q.k] === '상판')!)).toEqual([]);
  // 빈 값
  const blank = all(m, [seat()], book([{ ...HOB, w: null, under: null, back: null, front: null }]))[0]!;
  expect([blank.lacks, all(m, [seat({ y: 50 })], book([{ ...HOB, w: null, under: null, back: null, front: null }]))[0]!.blinds, all(m, [seat({ item: '' })])[0]!.lacks, all(m, [seat({ unit: 9 })])[0]!.lacks]).toEqual([['y'], ['body', 'front', 'back', 'under'], ['item'], ['unit']]);
});
it('그려 둔 그 기구와는 견주지 않는다. 상판 밑의 철물은 견준다', () => {
  // 윗면까지 올라온 덩어리는 그려 둔 기구, 상판 밑의 것은 받침 철물이다
  const m = modelOf(BODY.slice(0, 4), TOP, [part('철 쿡탑', [130, 40, 700, 670, 510, 755]), part('철 받침', [300, 200, 690, 340, 240, 720])]);
  const [x] = all(m);
  expect([x!.drawn.map((k) => m.names[k]), hits(m.names, x!)]).toEqual([['철 쿡탑'], [['철 받침', 'body', 40, 40, 22]]]);
  expect([topsOver(m.model, m.planks, 0).map((p) => m.names[p.k]), buysOf([x!, x!])]).toEqual([['상판'], [['쿡탑', 2]]]);
});
it('비스듬히 선 판과는 그 살로 겹친 만큼을 잰다. 상자끼리가 아니다', () => {
  // 두께 20의 판이 45°로 서서, 두 쪽의 합이 98.99 ~ 127.28인 데를 지난다. 0 ~ 40의 상자(합은 80까지)와는 만나지 않고, 0 ~ 60과는 38.99부터 60까지 겹친다
  const s = Math.SQRT1_2;
  const f: Frame = [[s, s, 0], [0 - s, s, 0], [0, 0, 1]];
  const board: Seen = seenIn(f, mesh({ boxes: [[-100, 70, 0, 100, 90, 50] as B] }));
  expect([biteOf(board, { lo: [0, 0, 0], hi: [40, 40, 50] }), biteOf(board, { lo: [0, 0, 0], hi: [60, 60, 50] })!.map((v) => +v.toFixed(2))]).toEqual([null, [21.01, 21.01, 50]]);
  // 속이 찬 것이 상자를 통째로 덮으면 면이 없어도 겹친다
  expect(biteOf(seenIn([[1, 0, 0], [0, 1, 0], [0, 0, 1]], mesh({ boxes: [[0, 0, 0, 100, 100, 100] as B] })), { lo: [40, 40, 40], hi: [50, 50, 50] })).toEqual([10, 10, 10]);
  expect(shadow(seenIn([[1, 0, 0], [0, 1, 0], [0, 0, 1]], mesh({ boxes: [[0, 0, 0, 10, 100, 100], [50, 0, 0, 60, 100, 100]] as B[] })), 0, { lo: [0, 10, 10], hi: [1, 20, 20] }).map(round)).toEqual([[0, 10], [50, 60]]);
  // 귀의 반지름 50인 네모(0 ~ 100)의 귀에서 점 (120, 120)까지: 가운데 (50, 50)에서 98.99 − 50
  expect(toRound([[120, 120], [120, 120]], { lo: [0, 0], hi: [100, 100] }, 50)).toBeCloseTo(48.99, 2);
});
it('표와 자리를 기억한다. 이상한 것은 버리고, 모르는 칸은 그대로 둔다', () => {
  const store = new Map<string, string>([[DROP_KEY, JSON.stringify({ zz: 1 })]]);
  const box = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } as unknown as Storage;
  expect(editDrops(box, (b) => { b.items.push({ ...HOB, kind: 'sink', px: 0 }); b.gap = 0; })).toBe(true);
  expect([loadDrops(box).items[0], loadDrops(box).gap, loadDrops(box).keep, JSON.parse(store.get(DROP_KEY)!).zz]).toEqual([{ ...HOB, kind: 'sink', px: 0 }, 0, null, 1]);
  store.set(DROP_KEY, JSON.stringify({ v: 1, l: [['a', 'oven', -3, 'x', 20000, 0, 5]] }));
  const [bad] = loadDrops(box).items;
  expect([bad!.kind, bad!.w, bad!.d, bad!.h, bad!.c, bad!.e]).toEqual(['hob', null, null, null, null, 5]);
  const k: KeptDrop = { seats: [seat({ how: 'hand', x: -12.5, y: 3, far: [true, true], id: 'deadbeef~1' }), seat({ how: 'unit', to: 2 })], notch: true, buy: [['쿡탑', 1]] };
  expect(readDrop(JSON.parse(JSON.stringify(packDrop(k))))).toEqual(k);
  expect([readDrop({ s: [['쿡탑', 1, '', 'mid', 0, 0, 0, 0], ['', -1, '', 'mid', 0, 0, 0, 0]] }), readDrop(null), lastingDrop(k)!.seats[0]!.id, lastingDrop(k)!.buy]).toEqual([null, null, '', []]);
});
it('전선은 지나는 판이 모두 선 다음, 뒤판으로 막기 전의 단계에서 끼운다', () => {
  // 0 옆판 · 1 밑판 · 2 선반(구멍) · 3 뒤판 · 4 윗판(구멍)
  const stage = (before: number[], now: number[]): Stage => ({ before: new Set(before), now: new Set(now) });
  const order = (...l: number[][]): Stage[] => l.map((now, k) => stage(l.slice(0, k).flat(), now));
  expect([whenOf(order([0], [1], [2], [4], [3]), [2, 4], [3]), whenOf(order([0], [1], [2], [3], [4]), [2, 4], [3]), whenOf(order([0], [1], [4], [2]), [2, 4], [3]), whenOf(order([0], [2, 4, 3]), [2, 4], [3]), whenOf(order([0], [2]), [2, 4], [3])])
    .toEqual([{ at: 4, how: 'before' }, { at: 4, how: 'front' }, { at: 3, how: 'after' }, { at: 1, how: 'front' }, null]);
  // 따로 맞춘 묶음 안의 단계에서는 묶음 밖의 판이 아직 없다
  expect(whenOf([stage([], [2]), stage([2], [4]), stage([0], [2, 4]), stage([0, 2, 4], [3])], [0, 2, 4], [3])).toEqual({ at: 3, how: 'before' });
  // 틀의 둘째 축은 앞쪽이다: 전선의 면(−246)보다 뒤에 선 넓은 판만 막는다. 자리를 품은 것 가운데 가장 얇은 것이 그 판이다
  const spans = [{ lo: [0, -300, 0], hi: [18, 0, 600] }, { lo: [18, -282, 18], hi: [782, -276, 582] }, { lo: [18, -300, 300], hi: [782, 0, 318] }, { lo: [18, -20, 18], hi: [782, 0, 582] }, { lo: [0, -300, 0], hi: [800, 0, 600] }] as Parameters<typeof backsOf>[1];
  expect([backsOf([[700, -246, 100], [700, -246, 400], [400, -100, 400]], spans), holderOf([400, -246, 309], spans), holderOf([400, 50, 309], spans)]).toEqual([[1], 2, -1]);
});
