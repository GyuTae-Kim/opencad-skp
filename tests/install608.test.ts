/**
 * 608차: 설치도의 셈(src/app/install.ts)과 기억하는 꼴(src/app/installs.ts) — 무엇이 벽인가, 이어진 치수, 살필 것, 놓는 차례. 답은 네모의 표에서 손으로 낸 것이다. 화면은 tests/app/installview608.test.ts
 */
import { describe, expect, it } from 'vitest';
import { chainOf, layOf, loneOf, mergeOrder, orderOf, passes, pathsOf, type Role, standUp, stepsOf, type Thing } from '../src/app/install';
import { lastingInstall, mergePuts, packInstall, readInstall, strayPuts, togglePut } from '../src/app/installs';
import type { Pieces } from '../src/app/shopmarks';
import { type B, mesh, run } from './boxes';

const DEG = 33;
const [c, s] = [Math.cos((DEG * Math.PI) / 180), Math.sin((DEG * Math.PI) / 180)];
const way = (x: number, y: number): [number, number, number] => [c * x - s * y, s * x + c * y, 0];
/** 뒤 벽의 면이 y = 0, 방은 −y, 오른쪽이 +x인 표를 33° 돌려 놓는다 */
const solid = (...boxes: B[]): Float64Array => { const m = mesh({ boxes }); return m.map((_, k) => { const p = k - (k % 3); const [x, y, z] = [m[p]!, m[p + 1]!, m[p + 2]!]; return [...way(x, y).slice(0, 2), z][k % 3]!; }); };
const S = 18;
/** 판 다섯의 장. 앞은 −y */
const unit = (no: number, [x0, y0, z0, x1, y1, z1]: B, front: [number, number] = [0, -1]): Thing => ({ key: `u${no}`, unit: no, front: way(...front), parts: ([[x0, y0, z0, x0 + S, y1, z1], [x1 - S, y0, z0, x1, y1, z1], [x0 + S, y0, z0, x1 - S, y1, z0 + S], [x0 + S, y0, z1 - S, x1 - S, y1, z1], [x0 + S, y1 - 6, z0 + S, x1 - S, y1, z1 - S]] as B[]).map((b) => ({ tris: solid(b), board: true })) });
const loose = (name: string, board: boolean, ...boxes: B[]): Thing => ({ key: `p@${name}`, unit: -1, front: null, parts: boxes.map((b) => ({ tris: solid(b), board })) });
const back = loose('뒤벽', true, [0, 0, 0, 3000, 100, 2400]);
const base = [unit(1, [2, -600, 0, 602, 0, 850]), unit(2, [602, -600, 0, 1402, 0, 850])];
const look = (things: Thing[], answers: [string, Role][] = []) => {
  const lay = run(layOf(things, new Map(answers)));
  const name = (i: number): string => (i < 0 ? '벽' : lay.spots[i]!.thing.key);
  const paths = run(pathsOf(lay));
  const order = orderOf(lay, paths);
  return { lay, name, order: order.map(name), steps: (l = order) => stepsOf(lay, paths, l), notes: lay.notes.map((x) => `${x.kind} ${x.spots.map(name).join('+')} ${Math.round(100 * x.value) / 100}`).sort(), paths };
};

describe('608차: 무엇을 벽으로 보나', () => {
  const as = (...things: Thing[]): string[] => look([...base, ...things]).lay.roles.map((r) => `${r.thing.key.slice(2)} ${r.role}${r.sure ? '' : '?'}`);
  it('높이 선 두꺼운 것과 두께 없는 면은 벽이고, 벽과 같은 높이의 기둥도 벽이다. 알 수 없는 것은 묻는다', () => {
    const side: Thing = { ...loose('옆벽', false), parts: [{ tris: solid([0, -2000, 0, 0.0001, 0, 2400]), board: false }] };
    expect(as(back, side, loose('기둥', true, [2000, -300, 0, 2300, 0, 2400]), loose('냉장고', false, [1500, -700, 0, 1900, 0, 1850]), loose('반벽', true, [2500, -100, 0, 3000, 0, 1000]))).toEqual(['뒤벽 wall', '옆벽 wall', '기둥 wall', '냉장고 wall?', '반벽 wall?']);
    expect(as(back, loose('상판', true, [0, -620, 850, 1402, 0, 880]), loose('옆마감', true, [1402, -600, 0, 1420, 0, 2300]), loose('콘센트', false, [900, -10, 300, 970, 0, 420]), loose('인방', true, [3000, 0, 2100, 3900, 100, 2400]), loose('바닥', true, [-100, -3000, -50, 3000, 100, 0]))).toEqual(['뒤벽 wall', '상판 item', '옆마감 item', '콘센트 skip', '인방 wall', '바닥 wall']);
  });
  it('방째로 묶은 것은 가구로 세었어도 벽이다. 사람이 고른 것이 먼저다', () => {
    const room: Thing = { ...loose('방', true, [0, 0, 0, 3000, 100, 2400], [-100, -2000, 0, 0, 0, 2400]), key: 'u9', unit: 9, front: way(0, -1) };
    const a = look([...base, room]);
    expect([a.lay.walls.length, a.lay.walls[0]!.chains[0]!.from, a.lay.spots.length]).toEqual([1, { at: expect.closeTo(a.lay.walls[0]!.chains[0]!.stops[0]!.a - 2, 3), kind: 'corner' }, 2]);
    const b = look([...base, back, loose('냉장고', false, [1500, -700, 0, 1900, 0, 1850])], [['p@냉장고', 'skip'], ['p@뒤벽', 'wall']]);
    expect(b.lay.walls[0]!.chains[0]!.stops.map((x) => b.name(x.spot))).toEqual(['u1', 'u2']);
  });
  it('가구를 나누지 않은 모형에서는 벽과 바닥을 뺀 것이 가구다', () => {
    const l = [loose('옆판', true, [0, -600, 0, 18, 0, 2400]), loose('손잡이', false, [100, -630, 900, 110, -600, 1000]), back, loose('바닥', true, [-100, -3000, -50, 3000, 100, 0]), loose('화분', false, [2500, -900, 0, 2700, -700, 400])];
    expect(Object.values(loneOf(l)).map((x) => x.map((t) => t.key.slice(2)))).toEqual([['옆판', '손잡이'], ['뒤벽', '바닥', '화분']]);
    expect(loneOf([back]).main).toEqual([back]);
  });
});

describe('608차: 이어진 치수와 살필 것', () => {
  it('귀에서 귀까지 놓인 것과 기둥, 옆 벽의 장을 잇고, 위장은 키 큰 장까지 잇는다. 비스듬한 옆 벽은 앞쪽의 거리를 함께 준다', () => {
    // 왼 벽은 5° 안쪽으로: y = −600에서 52.5
    const tan = Math.tan((5 * Math.PI) / 180);
    const lean: Thing = { ...loose('왼벽', true), parts: [{ tris: (() => { const m = mesh({ boxes: [[-100, -2000, 0, 0, 0, 2400]] }); return m.map((_, k) => { const p = k - (k % 3); const [x, y, z] = [m[p]! - tan * m[p + 1]!, m[p + 1]!, m[p + 2]!]; return [...way(x, y).slice(0, 2), z][k % 3]!; }); })(), board: true }] };
    const a = look([back, lean, loose('기둥', true, [1000, -200, 0, 1300, 0, 2400]), unit(1, [60, -600, 0, 660, 0, 850]), unit(2, [1300, -600, 0, 1900, 0, 2100]), unit(3, [100, -340, 1450, 1000, 0, 2150])]);
    const w = a.lay.walls[0]!;
    const said = w.chains.map((x) => [x.how, x.from!.kind, Math.round(10 * (x.from!.tight ?? 0)) / 10, ...x.stops.map((y) => `${a.name(y.spot)}${y.guest ? '*' : ''} ${(y.a - x.from!.at).toFixed(0)}~${(y.b - x.from!.at).toFixed(0)}`), x.to!.kind, (x.to!.at - x.from!.at).toFixed(0)]);
    expect(said).toEqual([['floor', 'corner', 7.6, 'u1 60~660', '벽 1000~1300', 'u2 1300~1900', 'end', '3000'], ['hung', 'corner', 70.3, 'u3 100~1000', '벽 1000~1300', 'u2* 1300~1900', 'end', '3000']]);
    expect(w.levels.map((l) => l.map((x) => [x.z0, x.z1]))).toEqual([[[0, 850], [1450, 2150]], [[0, 2100]]]);
  });
  it('639차: 기둥의 한참 앞에 섬이 있어도 기둥을 치수에 넣는다', () => {
    const row = (...more: Thing[]): string[] => { const a = look([back, loose('기둥', true, [1000, -200, 0, 1300, 0, 2400]), unit(1, [60, -600, 0, 660, 0, 850]), unit(2, [1300, -600, 0, 1900, 0, 2100]), ...more]); return a.lay.walls[0]!.chains.find((x) => x.how === 'floor')!.stops.map((y) => a.name(y.spot)); };
    expect([row(), row(unit(3, [1000, -2400, 0, 1300, -1800, 850]))]).toEqual([['u1', '벽', 'u2'], ['u1', '벽', 'u2']]);
  });
  it('작은 틈, 벽과 벽 사이에 꼭 맞은 것, 뒤가 뜬 것, 벽에 든 것, 윗면이 다른 것, 가려지는 콘센트를 말한다. 3 mm부터의 틈은 말하지 않는다', () => {
    const right = loose('오른벽', true, [1404.5, -2000, 0, 1500, 0, 2400]);
    const left = loose('왼벽', true, [-100, -2000, 0, 0, 0, 2400]);
    expect(look([...base, back, left, right, loose('콘센트', false, [900, -10, 300, 970, 0, 420])]).notes).toEqual(['behind u2 1', 'near u1 2', 'near u2 2.5']);
    expect(look([unit(1, [0, -600, 0, 600, 0, 850]), unit(2, [600, -600, 0, 1403, 0, 851]), back, left, right]).notes).toEqual(['full u1+u2 1.5', 'near u2 1.5', 'top u1+u2 1']);
    expect(look([unit(1, [100, -612, 0, 700, -12, 850]), unit(2, [703, -580, 5, 1300, 20, 850]), back]).notes).toEqual(['back u1 12', 'bite u2 20', 'lift u2 5']);
  });
  it('벽이 없으면 등을 댄 면이 벽이고 귀는 적지 않는다. 두 줄이 가까이에서 만나면 그 자리가 귀다', () => {
    const a = look(base);
    expect([a.lay.walls.map((w) => w.real), a.lay.walls[0]!.chains[0]!.from, a.lay.floor.from]).toEqual([[false], null, 'item']);
    const b = look([...base.slice(1), unit(3, [0, -1100, 0, 500, -650, 850], [1, 0])]);
    const [side, main] = b.lay.walls;
    expect([b.name(side!.spots[0]!), (side!.chains[0]!.to!.at - side!.chains[0]!.stops.at(-1)!.b).toFixed(0), (main!.chains[0]!.stops[0]!.a - main!.chains[0]!.from!.at).toFixed(0)]).toEqual(['u3', '650', '602']);
  });
  it('앞을 잘못 짚은 장은 벽에 닿은 쪽이 등이고, 벽에서 떨어진 것은 네 쪽의 벽까지 잰다', () => {
    const a = look([unit(1, [500, -600, 0, 1100, 0, 850], [0, 1]), unit(2, [500, -2200, 0, 1100, -1600, 850]), back, loose('왼벽', true, [-100, -3000, 0, 0, 0, 2400])]);
    expect([a.lay.spots.map((x) => x.wall), a.lay.spots[1]!.away!.map((v) => v && Math.round(v))]).toEqual([[0, -1], [1600, null, 500, null]]);
  });
  it('맺은 치수를 더하면 전체와 같다', () => {
    const p = [0, 333.333, 666.666, 999.999];
    expect(chainOf(p, 1)).toEqual({ steps: [333.33, 333.34, 333.33], all: 1000, digits: 2 });
    expect(chainOf([10, 610, 1210.5], 1)).toEqual({ steps: [600, 600.5], all: 1200.5, digits: 1 });
    expect(chainOf([0, 25.4 * 24, 25.4 * 36.125], 25.4)).toEqual({ steps: [24, 12.125], all: 36.125, digits: 3 });
  });
});

describe('608차: 놓는 차례', () => {
  const top = loose('상판', true, [2, -620, 850, 1402, 0, 880]);
  it('거는 것, 바닥에 서는 것, 얹는 것의 차례다. 고친 차례에서 받칠 것이 없거나 길이 막히면 무엇인지 준다', () => {
    const wall = [back, loose('왼벽', true, [-100, -2000, 0, 0, 0, 2400])];
    const a = look([top, unit(4, [602, -580, 850, 1402, 0, 1300]), ...base, unit(3, [0, -340, 1450, 600, 0, 2150]), ...wall]);
    expect(a.order).toEqual(['u3', 'u1', 'u2', 'u4', 'p@상판']);
    const at = (k: string): number => a.lay.spots.findIndex((x) => x.thing.key === k);
    const bad = a.steps(['p@상판', 'u3', 'u1', 'u2', 'u4'].map(at));
    expect([bad[0]!.need.map(a.name).sort(), bad[0]!.way]).toEqual([['u1', 'u2'], 'front']);
  });
  it('옆 벽의 장이 앞을 막는 귀의 장은 먼저 놓는다', () => {
    // 귀의 장(1)은 앞이 왼 벽의 장(2)에, 옆이 3에 막힌다
    const l = [unit(3, [600, -600, 0, 1200, 0, 850]), unit(2, [0, -1300, 0, 600, -610, 850], [1, 0]), unit(1, [0, -600, 0, 600, 0, 850]), back, loose('왼벽', true, [-100, -2000, 0, 0, 0, 2400])];
    const a = look(l);
    expect(a.order[0] === 'u1' || a.order.indexOf('u1') < Math.max(a.order.indexOf('u2'), a.order.indexOf('u3'))).toBe(true);
    expect(a.steps().map((x) => x.walls.length)).toEqual([0, 0, 0]);
    const last = a.steps(['u2', 'u3', 'u1'].map((k) => a.lay.spots.findIndex((x) => x.thing.key === k))).at(-1)!;
    expect([last.way, last.walls.map(a.name)]).toEqual([null, [expect.stringMatching(/^u[23]$/)]]);
  });
  it('고친 차례는 없어진 것을 빼고 새것을 앞의 것 뒤에 넣는다. 문에는 가장 짧은 두 변으로, 세울 때는 대각선으로 본다', () => {
    expect([mergeOrder(['a', 'b', 'c', 'd'], ['d', 'x', 'b']), mergeOrder(['a', 'b'], [])]).toEqual([['a', 'd', 'b', 'c'], ['a', 'b']]);
    expect([passes([1800, 600, 2100], [900, 2100]), passes([1800, 910, 2100], [900, 2100]), passes([600, 2200, 2150], [2100, 900]), standUp([1800, 600, 2300])]).toEqual([true, false, false, Math.hypot(600, 2300)]);
  });
});

describe('608차: 기억하는 꼴', () => {
  it('고른 것을 적고 읽는다. 읽지 못하는 것은 버리고, 다른 파일로는 자리로만 적은 것을 잇지 않는다', () => {
    const r = { as: [['p0123abcd', 'wall'], ['p@3/1/0', 'skip']] as [string, Role][], order: ['u2', 'p@3/1/0', 'u1'], door: [900, 2100] as [number, number] };
    expect(readInstall(JSON.parse(JSON.stringify(packInstall(r))))).toEqual(r);
    expect(lastingInstall(r)).toEqual({ as: [['p0123abcd', 'wall']], order: ['u2', 'u1'], door: [900, 2100] });
    expect([readInstall([[['x', 0], ['u1', 9]], ['<b>'], [-1, 'a']]), readInstall(null), lastingInstall({ as: [], order: ['p@1/0/0'], door: [0, 0] })]).toEqual([null, null, undefined]);
  });
  it('설치한 것을 표시하고 푼다. 두 기기의 것은 더하고, 없어진 가구의 표시는 따로 센다', () => {
    const now: Pieces = { rows: [{ no: 5, count: 2 }], id: (row, nth) => ({ at: `${row}${nth}`, path: '', own: '' }), unit: (_, nth) => nth + 1 };
    const put = (no: number) => ({ key: `u${no}`, unit: no, own: [[0, no - 1]] as [number, number][] });
    const plate = { key: 'p0123abcd', unit: -1, own: [] };
    const one = togglePut(undefined, put(1), now)!;
    const two = togglePut(togglePut(undefined, plate, now), put(1), now)!;
    expect([one.loads.map((x) => [x.kind, x.unit, x.spots[0]!.no]), togglePut(one, put(1), now), mergePuts(one, two)!.loads.map((x) => [x.no, x.kind]), strayPuts(two, [put(1)]).length, strayPuts(two, [put(1), plate]).length]).toEqual([[['whole', 1, 5]], undefined, [[1, 'whole'], [2, 'solo']], 1, 0]);
  });
});
