/**
 * 630차: 칸에 놓은 가전(src/app/nichejob.ts · src/convert/roomy.ts). 가구의 앞은 −y다. 저마다 「들어감」이라고 틀리게 말하기 쉬운 꼴이고, 답은 손으로 셈한 것이다. 화면은 tests/app/niche630.test.ts, 많은 꼴은 저장소에 넣지 않은 자가 본다
 */
import { expect, it } from 'vitest';
import { type Model, modelOf } from '../src/app/checkjob';
import { createDoc, type SkpDoc } from '../src/app/doc';
import { FurnView } from '../src/app/furnview';
import { type Around, nicheAround, nichesOf, type Placed, placeIn, seatIn } from '../src/app/nichejob';
import { type Appliance, blankOne, lastingSeats, packSeats, readSeats } from '../src/app/nichestore';
import type { PlateList } from '../src/app/protocol';
import { sceneToPlates } from '../src/convert/platesjob';
import { openIn, roomIn } from '../src/convert/roomy';
import { type Seen, seenIn } from '../src/convert/unmake';
import { mesh } from './boxes';
import { type Group, kitchen, type Part } from './deedents';
import { scopeOf } from './finishents';

const run = <T,>(g: Generator<unknown, T>): T => { let r = g.next(); while (!r.done) r = g.next(); return r.value; };
const NONE: Around = { solids: [], outlets: [] };
/** 폭 636의 장: 칸은 600 × 600(높이 318 ~ 918), 뒤판까지 540 */
const cabinet = (...more: Part[]): Part[] => [['옆판', [0, 0, 0], [18, 560, 936]], ['옆판', [618, 0, 0], [18, 560, 936]], ['밑판', [18, 0, 300], [600, 540, 18]], ['윗판', [18, 0, 918], [600, 560, 18]], ['뒤판', [18, 540, 318], [600, 6, 600]], ...more];
let docs = 0;
async function modelFor(groups: Group[], loose: Part[] = []): Promise<Model> {
  const scene = kitchen(groups, loose);
  const list = sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList;
  const d: SkpDoc = Object.assign(createDoc('a.skp', 1, { scene } as never), { id: ++docs });
  const furn = new FurnView({ changed() {}, show() {}, light() {} }, d);
  furn.set(list, null);
  await furn.ready();
  return run(modelOf(d, list, furn, []));
}
const WHOLE: Partial<Appliance> = { name: '오븐', w: 560, h: 590, d: 500, side: 0, top: 0, back: 0, thick: 20, swing: 'none', plug: 'any', vtop: 0, vlow: 0, vback: 0, kg: 30 };
/** 그 칸(높이 318부터의 것)에 놓은 답 */
function place(model: Model, more: Partial<Appliance>, around = NONE, sag: { mm: number; ratio: number | null } | 'stiff' = { mm: 0.5, ratio: 0.5 }): Placed {
  const cells = run(nichesOf(model, around));
  const niche = cells.find((n) => { const tall = n.room.hi[2] - n.room.lo[2]; return tall > 560 && tall < 605 && n.at.z > 0.4 && n.at.v === undefined; })!;
  return run(placeIn(model, around, niche, { ...blankOne(), ...WHOLE, ...more }, { way: () => '', *sag() { return sag; } }));
}
const say = ({ finds, blinds }: Placed): string => [...finds.map((f) => `${f.what} ${Math.round(f.by * 10) / 10}${f.without === undefined ? '' : ` 빼면 ${Math.round(f.without)}`}`), ...blinds.map((b) => `(${b})`)].join(' · ');

it('칸을 막는 것마다: 앞 틀, 앞에서만 내려온 가로대, 앞으로 들어온 뒤판, 앞의 턱, 앞의 섬, 가구의 문', async () => {
  const of = async (more: Part[], item: Partial<Appliance> = {}, loose: Part[] = []): Promise<string> => say(place(await modelFor([['장', [0, 0, 0], cabinet(...more)]], loose), item));
  expect([
    ['그대로', await of([])],
    ['앞 틀이 좁음', await of([['틀', [0, -20, 0], [50, 20, 936]], ['틀', [600, -20, 0], [36, 20, 936]]])],
    ['가로대가 내려옴', await of([['가로대', [18, 0, 888], [600, 18, 30]]])],
    ['뒤판이 앞으로 들어옴', await of([['등판', [18, 480, 318], [600, 18, 600]]])],
    ['앞의 턱', await of([['턱', [18, 0, 318], [600, 18, 8]]])],
    ['앞의 섬', await of([], {}, [['섬', [-200, -340, 0], [1000, 40, 900]]])],
    ['가구의 문이 덮음', await of([['문', [2, -20, 302], [632, 18, 632]]])],
  ]).toEqual([
    ['그대로', ''], ['앞 틀이 좁음', 'width 10 빼면 0'], ['가로대가 내려옴', 'high 20 빼면 0'], ['뒤판이 앞으로 들어옴', 'deep 20'],
    ['앞의 턱', 'lip 8'], ['앞의 섬', 'path 300'], ['가구의 문이 덮음', '(cover)'],
  ]);
});
it('638차: 갈수록 좁아지는 옆판만 있고 다른 쪽이 트인 칸도 그 옆판의 앞에서부터 잰다. 칸 안에 40 들여 세운 걸레받이의 앞이 아니다', async () => {
  // 안쪽 면이 앞 18에서 뒤 3으로 기운 옆판, 높이 30인 걸레받이: 칸은 600 × 570 × 540
  const open: Part[] = [['옆판', [0, 0, 0], [35, 560, 936], [[-17, 0], [18, 0], [3, 560], [-17, 560]]], ...cabinet().slice(2), ['걸레받이', [18, 40, 318], [600, 15, 30]]];
  const model = await modelFor([['장', [0, 0, 0], open]]);
  expect([say(place(model, { h: 560, d: 520 })), say(place(model, { h: 560, d: 545 }))]).toEqual(['lip 30', 'deep 5 · lip 30']);
});
it('값마다: 자리의 치수가 먼저이고, 넣지 않은 것은 보지 않은 것이다. 바람 구멍 · 콘센트 · 바닥판 · 받치는 판의 뒤', async () => {
  const plain = await modelFor([['장', [0, 0, 0], cabinet()]]);
  const back = [0, 1, 2].map((c) => plain.units[0]!.sight.frame[c]!) as unknown as number[][];
  /** 칸 뒤의 콘센트: 가운데 높이의 뒤판 뒤 */
  const outlet = { solids: [], outlets: [[318, 560, 600].map((_, c) => 318 * back[0]![c]! + 560 * back[1]![c]! + 600 * back[2]![c]!) as [number, number, number]] };
  const bare = await modelFor([['장', [0, 0, 0], cabinet().filter((p) => p[0] !== '뒤판')]]);
  /** 뒤판을 둘로 나눠 높이 100을 띄운 것(600 cm²)과, 그 뒤 far에 선 판 */
  const split = (far: number): Promise<Model> => modelFor([['장', [0, 0, 0], [...cabinet().filter((p) => p[0] !== '뒤판'), ['뒤판', [18, 540, 318], [600, 6, 200]], ['뒤판', [18, 540, 618], [600, 6, 300]]]]], [['벽', [-100, 546 + far, 0], [900, 80, 2300]]]);
  expect([
    ['몸은 들어도 자리가 모자람', say(place(plain, { rw: 605, side: null }))], ['띄울 거리', say(place(plain, { side: 25 }))], ['자리를 모름', say(place(plain, { side: null, top: null }))],
    ['자리가 몸보다 작음', say(place(plain, { rw: 550, side: null }))], ['바람 구멍이 없음', say(place(plain, { vback: 200, vtop: null }))],
    ['구멍 뒤 60에 벽', say(place(await split(60), { vback: 700 }))], ['구멍 뒤 30에 벽', say(place(await split(30), { vback: 700 }))],
    ['콘센트가 뒤에', say(place(plain, { plug: 'aside' }, outlet))], ['콘센트를 모름', say(place(plain, { plug: 'aside' }))],
    ['처짐', say(place(plain, {}, NONE, { mm: 4, ratio: 1.4 }))], ['탄성을 모름', say(place(plain, {}, NONE, 'stiff'))], ['몸의 깊이를 모름', say(place(plain, { d: null }))],
    ['뒤가 트임', say(place(bare, { d: 640 }))],
  ]).toEqual([
    ['몸은 들어도 자리가 모자람', 'width 5'], ['띄울 거리', 'width 10'], ['자리를 모름', '(side) · (top)'], ['자리가 몸보다 작음', 'body 0'], ['바람 구멍이 없음', 'vent 200 · (vtop)'],
    ['구멍 뒤 60에 벽', 'vent 100'], ['구멍 뒤 30에 벽', 'vent 700'],
    ['콘센트가 뒤에', 'plug 0'], ['콘센트를 모름', '(outlet)'], ['처짐', 'sag 4'], ['탄성을 모름', '(stiff)'], ['몸의 깊이를 모름', '(d)'], ['뒤가 트임', 'perch 100 · (open)'],
  ]);
});
it('문: 옆벽까지 80이면 80만큼 나온 자리에서 멈추고, 몸보다 넓은 앞판은 옆 장의 문과 겹치고, 옆에 직각으로 선 장의 문은 나온 가전에 닿는다', async () => {
  const wall: Part = ['벽', [-180, -900, 0], [100, 1460, 2300]];
  const one = await modelFor([['장', [0, 0, 0], cabinet()]], [wall]);
  const open = (more: Partial<Appliance>): Placed => place(one, { swing: 'left', deg: 120, ...more });
  // 왼쪽 경첩, 90°까지는 옆면 밖으로 나가지 않는다. 넘기면 폭 560의 끝이 옆으로 간다: 몸의 왼쪽 38에서 벽 −80까지 118, asin(118 ÷ 560)쯤 더
  const [free, out] = [open({}), open({ out: 130 })];
  expect([Math.round(free.swing[0]!.deg), free.finds.map((f) => f.what)]).toEqual([102, ['swing']]);
  // 문이 옆으로 130 나가면 118에서 닿는다: 130 × sin θ = 118, 65°
  expect([Math.round(out.swing[0]!.deg), out.finds.map((f) => f.what)]).toEqual([65, ['swing']]);
  const pair = await modelFor([['장', [0, 0, 0], cabinet()], ['옆장', [640, 0, 0], [...cabinet(), ['문', [2, -20, 302], [632, 18, 632]]]]]);
  expect([say(place(pair, {})), say(place(pair, { face: 660 }))]).toEqual(['', 'shut 0']);
  // 왼쪽에 +x를 보는 장: 경첩을 그리지 않아 두 쪽으로 열어 본다. 먼 쪽(y = −698)에 달면 문의 끝이 18 옆의, 150 나온 가전에 바로 닿는다: asin(18 ÷ 596)
  const side: Part[] = [['옆', [-560, -118, 0], [560, 18, 936]], ['옆', [-560, -700, 0], [560, 18, 936]], ['밑', [-560, -682, 100], [560, 564, 18]], ['위', [-560, -682, 918], [560, 564, 18]], ['등', [-560, -682, 118], [6, 564, 800]], ['문', [2, -698, 102], [18, 596, 832]]];
  const corner = await modelFor([['장', [0, 0, 0], cabinet()], ['귀장', [0, 0, 0], side]]);
  expect([say(place(corner, {})), place(corner, { thick: 150 }).finds.map((f) => [f.what, Math.round(f.by * 10) / 10, f.guess])]).toEqual(['', [['beside', 1.7, true]]]);
  // 그 장이 서랍이면 앞판(바깥 면이 x = 20)을 18 뺐을 때 가전의 왼쪽(38)에 닿는다
  const box: Part[] = [['앞판', [2, -698, 102], [18, 596, 300]], ['통옆', [-450, -669, 130], [452, 15, 200]], ['통옆', [-450, -146, 130], [452, 15, 200]], ['통뒤', [-450, -654, 130], [15, 508, 200]], ['통밑', [-435, -654, 130], [437, 508, 9]]];
  const pulled = await modelFor([['장', [0, 0, 0], cabinet()], ['귀장', [0, 0, 0], [...side.filter((p) => p[0] !== '문'), ...box]]]);
  expect(place(pulled, { thick: 150, h: 590 }).finds.map((f) => [f.what, Math.round(f.by * 10) / 10, f.drawer])).toEqual([['beside', 18, true]]);
});
it('그린 가전은 그 둘레의 칸을 보고, 칸은 기억한 자리로 다시 찾는다. 가구 사이의 빈 데도 칸이다', async () => {
  const drawn = await modelFor([['장', [0, 0, 0], cabinet(['가전', [68, 20, 318], [500, 500, 500]])]]);
  const own = drawn.solids.flatMap((s, k) => { let [lo, hi] = [Infinity, -Infinity]; for (let i = 2; i < s.tris.length; i += 3) [lo, hi] = [Math.min(lo, s.tris[i]!), Math.max(hi, s.tris[i]!)]; return hi - lo === 500 ? [k] : []; });
  const n = run(nicheAround(drawn, NONE, own, ['0123abcd']))!;
  expect([own.length, [0, 1, 2].map((c) => Math.round(n.room.hi[c]! - n.room.lo[c]!)), n.at.own]).toEqual([1, [600, 540, 600], ['0123abcd']]);
  const two = await modelFor([['왼장', [0, 0, 0], cabinet()], ['오른장', [1236, 0, 0], cabinet()]], [['상판', [0, -20, 936], [1872, 580, 30]]]);
  const cells = run(nichesOf(two, NONE));
  const between = cells.find((x) => x.other !== undefined)!;
  expect([[0, 2].map((c) => Math.round(between.room.hi[c]! - between.room.lo[c]!)), between.ground, between.at.v]).toEqual([[600, 936], true, 2]);
  expect(cells.every((c) => seatIn(cells, readSeats(JSON.parse(JSON.stringify(packSeats([{ item: '', at: c.at }]))))[0]!.at, two) === c)).toBe(true);
  expect(lastingSeats([{ item: '', at: { u: 1, x: 0, z: 0, own: ['@1/2/3'] } }, { item: '', at: { u: 1, x: 0, z: 0, own: ['@1/2/3', '0123abcd'] } }])).toEqual([{ item: '', at: { u: 1, x: 0, z: 0, own: ['0123abcd'] } }]);
});
it('빈 네모: 두 막이 가운데 덜 줄이는 쪽을 고르고, 둥근 구멍의 넓이도 꼭 맞는다', () => {
  const seen = (...b: [number, number, number, number, number, number]): Seen => seenIn([[1, 0, 0], [0, 1, 0], [0, 0, 1]], mesh({ boxes: [b] }));
  // 100 × 100 × 100의 왼쪽에 10 두께, 뒤에 30 두께, 가운데 위에 5 두께
  const all = [seen(0, 0, 0, 10, 100, 100), seen(0, 70, 0, 100, 100, 100), seen(40, 0, 95, 60, 100, 100)].map((s, id) => ({ id, seen: s }));
  const r = run(roomIn(all, { lo: [0, 0, 0], hi: [100, 100, 100], front: 0 }))!;
  expect([r.lo.map((v) => Math.round(v)), r.hi.map((v) => Math.round(v)), r.by]).toEqual([[10, 0, 0], [100, 70, 95], { left: 0, right: null, low: null, top: 2, back: 1 }]);
  // 판에 스물네모의 구멍: 넓이는 ½ · 24 · r² · sin 15°
  const N = 24;
  const at = (k: number, z: number): number[] => [50 + 20 * Math.cos((2 * Math.PI * k) / N), 50 + 20 * Math.sin((2 * Math.PI * k) / N), z];
  const box = (k: number, z: number): number[] => { const a = (2 * Math.PI * k) / N; const f = 50 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return [50 + f * Math.cos(a), 50 + f * Math.sin(a), z]; };
  const tris = Array.from({ length: N }, (_, k) => [0, 10].flatMap((z) => [at(k, z), box(k, z), box(k + 1, z), at(k, z), box(k + 1, z), at(k + 1, z)].flat())).flat();
  const got = openIn([{ id: 0, seen: seenIn([[1, 0, 0], [0, 1, 0], [0, 0, 1]], Float64Array.from(tris)) }], { lo: [0, 0, 10], hi: [100, 100, 100] }, 'low', 20);
  expect([got.whole, got.open]).toEqual([10000, expect.closeTo(0.5 * N * 400 * Math.sin((2 * Math.PI) / N), 3)]);
});
