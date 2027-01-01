/**
 * 637차: 울거미로 짠 문 읽기와 점검, 자를 크기(src/convert/frames.ts, src/app/doorjob.ts · doorstore.ts). 답은 손으로 셈한 것이다. 많은 꼴을 표와 견준 것은 README의 637차 절에 있다
 */
import { describe, expect, it } from 'vitest';
import { blindsOf, flawsOf, kindsOf, planDoors } from '../src/app/doorjob';
import { freshDoors, type KeptDoors, packDoors, readDoors } from '../src/app/doorstore';
import { type Face, planFaces } from '../src/app/frontjob';
import { type Frame, frameOf, movesOf, ringsIn } from '../src/convert/frames';
import { seenIn } from '../src/convert/unmake';
import { type B, type Block, mesh, part } from './boxes';

const UNIT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as Parameters<typeof seenIn>[0];
/** 문은 [0, 0, 0] ~ [400, 20, 700], 울거미 60. 홈은 깊이 10 · 폭 6(앞에서 7), 가로의 두 끝에 혀 10, 알판은 두께 5에 여유 2 */
const stile = (x: number, groove: B): Block => part(x ? '오른세로' : '왼세로', [x, 0, 0, x + 60, 20, 700], groove);
const rail = (name: string, z: number, h: number, ...grooves: B[]): Block => part(name, [50, 0, z, 350, 20, z + h], [50, 0, z, 60, 7, z + h], [50, 13, z, 60, 20, z + h], [340, 0, z, 350, 7, z + h], [340, 13, z, 350, 20, z + h], ...grooves);
const LEFT = stile(0, [50, 7, 0, 60, 13, 700]), RIGHT = stile(340, [340, 7, 0, 350, 13, 700]);
const LOW = rail('아래가로', 0, 60, [50, 7, 50, 350, 13, 60]), HIGH = rail('위가로', 640, 60, [50, 7, 640, 350, 13, 650]);
const pane = (name: string, b: B): Block => part(name, b);
const TONGUED = [pane('알판', [52, 7.5, 52, 348, 12.5, 648]), LEFT, HIGH, RIGHT, LOW];
const read = (l: readonly Block[]): Frame | string => frameOf(l.map((b) => seenIn(UNIT, mesh(b))));
const framed = (l: readonly Block[]): Frame => { const f = read(l); if (typeof f === 'string') throw new Error(f); return f; };
const r2 = (v: number | null): number | null => (v === null ? null : +v.toFixed(2));
const held = (f: Frame): unknown[] => f.panes.map((p) => p.by.map((q) => [r2(q.bite), r2(q.deep), r2(q.room), r2(q.play), q.open]));
/** 보이는 대로만 그린 문 */
const BUTT = [part('왼세로', [0, 0, 0, 60, 20, 700]), part('오른세로', [340, 0, 0, 400, 20, 700]), part('아래가로', [60, 0, 0, 340, 20, 60]), part('위가로', [60, 0, 640, 340, 20, 700]), pane('알판', [60, 7, 60, 340, 13, 640])];

describe('637차: 짠 문의 울거미와 알판을 가르고 물린 길이를 잰다', () => {
  it('홈의 깊이 10, 물린 길이 8, 여유 2, 홈의 폭에서 남는 1. 혀는 10이고 끝이 홈의 바닥에 닿는다', () => {
    const f = framed(TONGUED);
    const name = (k: number): string => TONGUED[k]!.name;
    expect([f.v.map((m) => [name(m.k), ...m.at, m.inner]), f.h.map((m) => [name(m.k), ...m.at, m.inner]), f.through]).toEqual([[['왼세로', 0, 60, false], ['오른세로', 340, 400, false]], [['아래가로', 0, 60, false], ['위가로', 640, 700, false]], 'v']);
    expect([held(f), f.tenons.map((t) => [name(t.k), t.end, name(t.m), r2(t.long), r2(t.room)])]).toEqual([[Array.from({ length: 4 }, () => [8, 10, 2, 1, false])], [['아래가로', 0, '왼세로', 10, 0], ['아래가로', 1, '오른세로', 10, 0], ['위가로', 0, '왼세로', 10, 0], ['위가로', 1, '오른세로', 10, 0]]]);
  });
  it('보이는 대로만 그린 문은 홈이 0이고 장부도 0이다: 지어 내지 않는다. 뒤가 트인 턱은 그렇다고 적는다', () => {
    expect([held(framed(BUTT)), framed(BUTT).tenons.map((t) => [r2(t.long), t.room])]).toEqual([[Array.from({ length: 4 }, () => [0, 0, null, null, false])], Array.from({ length: 4 }, () => [0, null])]);
    // 앞에서 7부터 뒤로 트인 턱(깊이 10)에 두께 5의 유리를 2씩 띄워 놓았다
    const cut = (b: B, h: B): Block => part('대', b, h);
    const rebate = [cut([0, 0, 0, 60, 20, 700], [50, 7, 0, 60, 20, 700]), cut([340, 0, 0, 400, 20, 700], [340, 7, 0, 350, 20, 700]), cut([60, 0, 0, 340, 20, 60], [60, 7, 50, 340, 20, 60]), cut([60, 0, 640, 340, 20, 700], [60, 7, 640, 340, 20, 650]), pane('유리', [52, 7, 52, 348, 12, 648])];
    expect(held(framed(rebate))).toEqual([Array.from({ length: 4 }, () => [8, 10, 2, null, true])]);
  });
  it('가르지 못하면 까닭을 준다: 가로가 하나뿐 · 가운데 가로대뿐이고 알판이 없음 · 칸에 들지 않는 부품 · 굽은 윗가로대 · 연귀', () => {
    const arch = { name: '굽은가로', boxes: Array.from({ length: 28 }, (_, k): B => { const x = 60 + 10 * k; return [x, 0, 640 + 20 * Math.sin((Math.PI * (k + 0.5)) / 28), x + 10, 20, 700]; }) };
    // 바깥 변 400에서 안쪽 변 280으로 줄어드는 사다리꼴: 2씩 켠 층으로 적는다
    const miter = (low: boolean): Block => ({ name: '연귀', boxes: Array.from({ length: 30 }, (_, k): B => { const z = low ? 2 * k : 698 - 2 * k; return [2 * k, 0, z, 400 - 2 * k, 20, z + 2]; }) });
    expect([read(BUTT.filter((b) => b.name !== '위가로')), read([...BUTT.slice(0, 4), part('가운데', [60, 0, 300, 340, 20, 340])]), read([...BUTT, part('덧댄 판', [150, 2, 200, 250, 18, 300])]), read([...BUTT.slice(0, 3), arch, BUTT[4]!]), read([miter(true), miter(false), BUTT[0]!, BUTT[1]!, BUTT[4]!]), read(BUTT.slice(0, 4))]).toEqual(['ring', 'empty', 'lost', 'bent', 'miter', 'ring']);
  });
  it('가운데 가로대와 살이 있는 문: 폭을 20, 높이를 60 늘리면 칸이 몫대로 늘고 울거미의 폭은 그대로다. 아래에서의 거리를 지키게도 한다', () => {
    // 가로대 40이 300에, 살 20이 위 칸의 가운데에. 칸의 높이는 240과 300, 위 칸의 폭은 130씩
    const l = [LEFT, RIGHT, LOW, HIGH, rail('가운데', 300, 40, [50, 7, 300, 350, 13, 310], [50, 7, 330, 350, 13, 340]), part('살', [190, 0, 340, 210, 20, 640]), pane('아래판', [52, 7.5, 52, 348, 12.5, 308]), pane('위왼판', [52, 7.5, 332, 190, 12.5, 648]), pane('위오른판', [210, 7.5, 332, 348, 12.5, 648])];
    const f = framed(l);
    expect([f.v.map((m) => m.inner), f.h.map((m) => m.inner), f.panes.length]).toEqual([[false, true, false], [false, true, false], 3]);
    const boxes = l.map((b) => seenIn(UNIT, mesh(b)));
    const by = (how: 'even' | 'lo'): Record<string, number[]> => Object.fromEntries([...movesOf(f, boxes, [0, 20, 0, 60], how)].map(([k, v]) => [l[k]!.name, v.map((x) => +x.toFixed(2))]));
    // 60을 240 : 300으로 나누면 가운데 가로대는 26.67 올라간다
    expect(by('even')).toEqual({ 왼세로: [0, 0, 0, 60], 오른세로: [20, 20, 0, 60], 아래가로: [0, 20, 0, 0], 위가로: [0, 20, 60, 60], 가운데: [0, 20, 26.67, 26.67], 살: [10, 10, 26.67, 60], 아래판: [0, 20, 0, 26.67], 위왼판: [0, 10, 26.67, 60], 위오른판: [10, 20, 26.67, 60] });
    expect([by('lo')['가운데'], by('lo')['살']]).toEqual([[0, 20, 0, 0], [0, 0, 0, 60]]);
  });
  it('틈을 두고 나란한 문과 서랍 앞판은 틀이 아니고, 얇은 알판은 울거미가 아니다', () => {
    const box = (b: Block): { lo: [number, number, number]; hi: [number, number, number] } => { const s = seenIn(UNIT, mesh(b)); return { lo: s.lo, hi: s.hi }; };
    expect([ringsIn(BUTT.map(box)), ringsIn([[0, 0, 0, 397, 18, 700], [400, 0, 0, 797, 18, 700], [0, 0, 703, 797, 18, 800]].map((b) => box(part('문', b as unknown as B)))).length]).toEqual([[{ v: [0, 1], h: [2, 3] }], 0]);
  });
});

const faceOf = (l: readonly Block[], more: Partial<Face> = {}): Face => ({ key: 'a', no: 1, kind: 'door', i: 0, at: [0, 400, 0, 700], deep: [0, 20], hinge: null, hinges: [], grips: [], over: [null, null, null, null], frame: { ...framed(l), own: l.map((_, k) => k), at: l.map((b) => { const s = seenIn(UNIT, mesh(b)); return { lo: s.lo, hi: s.hi }; }) }, ...more });
const len = (more: Partial<KeptDoors['len']> = {}): KeptDoors['len'] => ({ ...freshDoors().len, ...more });
const wallOf = (...faces: Face[]): Parameters<typeof kindsOf>[0] => ({ right: [1, 0, 0], front: [0, -1, 0], units: [1], faces });
const cup = (z: number, r = 17.5) => ({ u: 22.5, z, r, cup: true, irons: [] });

describe('637차: 자르고 나서야 아는 잘못을 먼저 말한다', () => {
  const flaws = (l: readonly Block[], more: Partial<KeptDoors['len']> = {}, fill?: 'solid' | 'glass', at: Partial<Face> = {}): string[] => { const f = faceOf(l, at); return flawsOf(f, f.frame!, fill, len(more)).map((x) => `${x.why} ${+x.by.toFixed(2)}`).sort(); };
  const withPane = (b: B): Block[] => [...TONGUED.slice(1), pane('알판', b)];
  it('알판이 밀리면 빠지는지는 두 끝까지 민 자리에서 본다', () => {
    // 물린 8에 맞은편의 여유 2면 6이 남는다. 폭을 8 작게 자르면 물린 4에 여유 6: 2가 모자라 빠진다
    expect([flaws(TONGUED), flaws(TONGUED, { hold: 6 }), flaws(TONGUED, { hold: 7 }), flaws(withPane([56, 7.5, 52, 344, 12.5, 648])), flaws(withPane([64, 7.5, 52, 336, 12.5, 648]))]).toEqual([[], [], ['slip 1'], ['fall 2'], ['apart 4']]);
    // 왼쪽으로 몰아 그리면 오른쪽은 2 떨어져 있고, 오른쪽으로 밀면 왼쪽이 2 모자라 빠진다
    expect(flaws(withPane([50, 7.5, 52, 338, 12.5, 648]))).toEqual(['apart 2', 'fall 2']);
  });
  it('통판은 결에 수직인 쪽, 유리는 두 쪽의 여유를 본다. 홈의 폭보다 두꺼운 알판도 말한다', () => {
    expect([flaws(TONGUED, { swell: 3 }, 'solid'), flaws(TONGUED, { swell: 2 }, 'solid'), flaws(TONGUED, { glass: 3 }, 'glass'), flaws(TONGUED, { swell: 3, glass: 3 }), flaws(withPane([52, 6, 52, 348, 13, 648]))]).toEqual([['swell 2'], [], ['glass 2'], [], ['tight 1']]);
    // 위아래의 여유만 모자란 통판(긴 쪽이 결)은 괜찮다
    expect(flaws(withPane([50, 7.5, 50, 350, 12.5, 650]).map((b) => (b.name === '알판' ? pane('알판', [53, 7.5, 50, 347, 12.5, 650]) : b)), { swell: 3 }, 'solid')).toEqual([]);
  });
  it('컵이 홈으로 뚫고 나가거나 이음의 장부에 걸린다', () => {
    const at = (c: ReturnType<typeof cup>): Partial<Face> => ({ hinge: 'left', hinges: [c] });
    // 컵의 안쪽 끝은 40, 홈의 바닥은 50. 반지름 30이면 52.5까지 간다
    expect([flaws(TONGUED, {}, undefined, at(cup(200))), flaws(TONGUED, { cup: 12 }, undefined, at(cup(200))), flaws(TONGUED, {}, undefined, at(cup(200, 30)))]).toEqual([[], ['cup 2'], ['through 2.5']]);
    // 이음: 컵이 [40, 75]면 아래 가로대 60까지와 20 겹치고, 혀는 홈의 바닥 50까지라 컵의 안쪽 끝 40에 닿지 않는다. 장부가 25면 닿는다
    const deep = TONGUED.map((b) => (b === LOW ? part('아래가로', [35, 0, 0, 350, 20, 60], [35, 0, 0, 60, 7, 60], [35, 13, 0, 60, 20, 60], [340, 0, 0, 350, 7, 60], [340, 13, 0, 350, 20, 60], [35, 7, 50, 350, 13, 60]) : b === LEFT ? part('왼세로', [0, 0, 0, 60, 20, 700], [50, 7, 0, 60, 13, 700], [35, 7, 0, 60, 13, 50]) : b));
    expect([flaws(TONGUED, {}, undefined, at(cup(57.5))), flaws(deep, {}, undefined, at(cup(57.5))), flaws(deep, { screw: 32 }, undefined, at(cup(90)))]).toEqual([[], ['joint 20'], ['screw 2']]);
  });
  it('보이는 대로만 그린 문은 홈이 없고 가로가 짧다고 말하고, 넣은 홈과 장부로 자를 크기를 낸다', () => {
    expect([flaws(BUTT), flaws(BUTT.map((b) => (b.name === '알판' ? pane('알판', [56, 7, 56, 344, 13, 644]) : b)))]).toEqual([['bare 0', 'short 0'], ['buried 4', 'short 0']]);
    const { kinds } = kindsOf(wallOf(faceOf(BUTT)), {}, len());
    const plan = (more: Partial<KeptDoors['len']>, skip: string[] = []) => planDoors(kinds, len(more), new Set(skip));
    const cuts = (more: Partial<KeptDoors['len']>): string[] => plan(more).plans[0]!.cuts.map((c) => `${BUTT[c.i]!.name} ${c.now.map((v) => +v.toFixed(2)).join('×')}`);
    // 보이는 길이 280에 혀 10씩, 알판은 280 × 580에 8씩
    expect([plan({ deep: 10 }).need, cuts({ deep: 10, room: 2 })]).toEqual([['room'], ['왼세로 60×20×700', '오른세로 60×20×700', '아래가로 300×20×60', '위가로 300×20×60', '알판 296×6×596']]);
    expect(cuts({ deep: 10, room: 2, ten: 30, shy: 10 })[2]).toBe('아래가로 340×20×60');
    const stops = (more: Partial<KeptDoors['len']>): string[] => plan({ deep: 10, room: 2, ...more }).plans[0]!.stops.map((x) => `${x.why} ${+x.by.toFixed(2)}`);
    // 홈의 폭 6 + 12 = 18이면 앞뒤에 1씩 남아 1이 모자란다. 장부 58은 울거미 60에서 5를 남기지 못한다
    expect([stops({ room: 10 }), stops({ play: 12 }), stops({ ten: 58 }), stops({ ten: 30, shy: 50 }), stops({ deep: 57, room: 2 })[0]]).toEqual([['room 0'], ['lip 1'], ['ten 3'], ['shy 5'], 'deep 2']);
    expect([plan({ deep: 10, room: 2 }, ['a']).plans[0]!.on, planDoors(kindsOf(wallOf(faceOf(TONGUED)), {}, len()).kinds, len({ deep: 10, room: 2 }), new Set()).plans[0]!.not]).toEqual([false, 'drawn']);
  });
  it('같은 꼴의 문은 한 줄로 묶고, 좌우가 뒤집힌 경첩은 같은 꼴이다. 넣지 않은 값은 보지 않은 것이다', () => {
    const near = TONGUED.map((b) => (b.name === '알판' ? pane('알판', [52, 7.5, 52, 348.04, 12.5, 648]) : b));
    const { kinds, lost } = kindsOf(wallOf(faceOf(TONGUED, { hinge: 'left', hinges: [cup(200)] }), faceOf(near, { key: 'b', hinge: 'right', hinges: [{ ...cup(200), u: 377.5 }] }), faceOf(BUTT, { key: 'c' }), { ...faceOf(BUTT), key: 'd', frame: undefined as never, odd: 'frame', why: 'miter' }), {}, len());
    expect([kinds.map((k) => k.faces.map((f) => f.key)), lost.map((x) => x.face.why), blindsOf(kinds, {}, len()), blindsOf(kinds, { a: 'glass' }, len({ hold: 5, cup: 3, screw: 32 }))]).toEqual([[['a', 'b'], ['c']], ['miter'], ['fill', 'hold', 'cup', 'screw'], ['glass']]);
  });
  it('앞판을 맞출 때: 울거미가 좁혀 와 컵이 홈에 걸리거나 칸이 없어지면 말한다', () => {
    const wall = wallOf(faceOf(TONGUED, { hinge: 'left', hinges: [cup(200)] }), { ...faceOf(BUTT), key: 'z', no: 2, at: [-12, 388, 800, 1500] });
    const want = { ref: 2, gap: null, limit: 20, rows: false, cols: true, hold: false, lap: null, cup: 0, turn: new Set<string>() };
    // 왼쪽으로 12: 홈의 바닥이 50에서 38로 와 컵의 안쪽 끝 40을 2 지난다. 1은 남아야 하므로 3이 모자란다
    expect(planFaces(wall, want).fails.map((f) => [f.why, +f.by.toFixed(2)])).toEqual([['slot', 3]]);
    const thin = wallOf(faceOf(TONGUED), { ...faceOf(BUTT), key: 'z', no: 2, at: [132, 268, 800, 1500] });
    expect(planFaces(thin, { ...want, limit: 140 }).fails.map((f) => [f.why, +f.by.toFixed(2)])).toEqual([['cell', 4]]);
  });
});

it('637차: 짠 문에 넣은 것을 하나씩 확인하며 기억한다', () => {
  const k: KeptDoors = { wall: 2, len: len({ deep: 10, room: 0 }), fill: { a: 'glass' }, skip: ['b'] };
  expect([readDoors(JSON.parse(JSON.stringify(packDoors(k)))), packDoors(freshDoors()), readDoors({}), readDoors({ w: -1, l: { deep: '10', room: -2, x: 3 }, f: { a: 'wood', '': 'glass' }, s: ['b', 'b', 3] })]).toEqual([k, {}, null, { ...freshDoors(), skip: ['b'] }]);
});
