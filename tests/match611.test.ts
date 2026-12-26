/**
 * 611차: 나란한 문짝의 무늬 잇기의 셈(src/convert/match.ts) — 앞에서 본 자리를 원판에 옮기고, 톱날과 엣지 때문에 남는 어긋남을 재고, 끝까지 자르는 줄로 나눈다. 화면과 SKP를 읽는 데는 tests/app/matchview611.test.ts
 * 답은 손으로 셈한 것이다. 표에서 지은 부엌 수백 벌과 견주는 것은 저장소에 넣지 않았다
 */
import { describe, expect, it } from 'vitest';
import type { PlateRow } from '../src/app/protocol';
import { packLaid, readLaid } from '../src/app/laid';
import { type Block, blockOf, blockRow, breaks, type FrontPiece, frontRect, lineUp, type MatchAsk, reading, type Rect, sliced, spreadBlocks, worst } from '../src/convert/match';
import { type NestPlan, type NestSetup, nestSteps } from '../src/convert/nest';
import { moved } from '../src/convert/nestdxf';

const run = <T,>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
/** 앞에서 본 왼쪽 아래와, 도면의 길이(위아래)와 폭인 문. half: 반 바퀴 돌려 놓았다, seen: 도면의 앞면이 보인다 */
const door = (row: number, h: number, v: number, [l, w]: [number, number], half = false, seen = true): FrontPiece => ({ row, nth: 0, seen, way: half ? 3 : 1, at: [h + (seen !== half ? w : 0), v + (half ? l : 0)] });
const box = ([l, w]: [number, number], [a, b, c, d] = [0, 0, 0, 0]): Rect => [a, b, l - c, w - d];
const near = (l: readonly number[]): number[] => l.map((v) => Number(v.toFixed(3)) + 0);
const at = (b: Block): number[][] => b.seats.map((s) => near([s.x, s.y, s.dx, s.dy]));
const ask = (pieces: FrontPiece[], more: Partial<MatchAsk> = {}): MatchAsk => ({ name: 'A', grain: 'v', join: 'gap', pieces, ...more });
const said = (b: Block): (string | number)[][] => b.joints.map((j) => [`${j.a + 1}${j.axis}${j.b + 1}`, ...near([j.gap, j.tape, j.space, j.off, j.slip].map((v) => Math.abs(v) < 1e-9 ? 0 : v))]);

describe('611차: 앞에서 본 자리를 원판에', () => {
  const D: [number, number] = [700, 400];
  it('결이 위아래면 왼쪽 문이 위로, 문의 위가 오른쪽으로 눕는다. 반 바퀴 돌려 놓은 문과 뒷면이 보이는 문도 앞에서 본 그대로다', () => {
    const l = [door(0, 0, 0, D), door(0, 403, 0, D, true), door(0, 806, 0, D, false, false)];
    expect(l.map((p) => near(frontRect(p, box(D))))).toEqual([[0, 0, 400, 700], [403, 0, 803, 700], [806, 0, 1206, 700]]);
    const b = blockOf(ask(l), l.map(() => box(D)), l.map(() => box(D)), 3)!;
    expect([b.size, at(b)]).toEqual([[700, 1206], [[0, 806, 700, 400], [0, 403, 700, 400], [0, 0, 700, 400]]]);
    // 도면의 왼쪽 아래에 가까운 점이 원판의 어디에 오나: 앞에서 본 자리를 눕힌 것과 같다
    const dot = b.seats.map((s, k) => {
      const c = moved({ kind: 'circle', c: [100, 50], r: 5 }, s.over, s.turned, D, [s.x, s.y], s.half) as { c: number[] };
      const [h, v] = frontRect(l[k]!, [100, 50, 100, 50]);
      return near([c.c[0]! - v, c.c[1]! - (1206 - h)]);
    });
    expect(dot).toEqual([[0, 0], [0, 0], [0, 0]]);
    // 보이는 면이 아래면 좌우가 바뀌고, 뒤집은 판이 서로 바뀐다
    const down = blockOf(ask(l), l.map(() => box(D)), l.map(() => box(D)), 3, true)!;
    expect([at(down).map((x) => x[1]), b.seats.map((s) => s.over), down.seats.map((s) => s.over)]).toEqual([[0, 403, 806], [false, false, true], [true, true, false]]);
  });
  it('재단한 끝 사이는 틈에 두 엣지를 더한 것이다. 톱날이 그보다 넓으면 그 차이만 어긋나고, 톱날만 띄우면 톱날에서 그것을 뺀 만큼이다', () => {
    const l = [door(0, 0, 0, D), door(1, 402, 0, D)];
    const [whole, cut] = [l.map(() => box(D)), l.map(() => box(D, [1, 1, 1, 1]))];
    const made = (kerf: number, join: MatchAsk['join'] = 'gap'): Block => blockOf(ask(l, { join }), cut, whole, kerf)!;
    expect([4, 6, 3].map((k) => said(made(k))[0])).toEqual([['1h2', 2, 2, 4, 0, 0], ['1h2', 2, 2, 6, 2, 0], ['1h2', 2, 2, 4, 0, 0]]);
    expect([said(made(3, 'kerf'))[0], worst(made(3, 'kerf')), made(4).cuts.length, made(3).cuts.length]).toEqual([['1h2', 2, 2, 3, -1, 0], 1, 1, 2]);
    // 띄운 데가 톱날보다 넓으면 한 번 더 켠다: 둘째 톱날의 끝이 다음 판의 끝이다
    expect(made(3).cuts.map(near)).toEqual([[0, 398, 698, 398], [0, 399, 698, 399]]);
  });
  it('긴 문 옆의 서랍 셋: 톱날에 밀린 것을 위아래가 나눠 갖는다. 서랍의 결은 문을 따른다', () => {
    // 문 698, 서랍 232씩 틈 1: 톱날 4면 서랍 둘 사이마다 3 mm씩 밀린다
    const F: [number, number] = [400, 232];
    const front = (row: number, v: number): FrontPiece => ({ row, nth: 0, seen: true, way: 0, at: [401, v] });
    const l = [door(0, 0, 0, [698, 400]), front(1, 466), front(2, 233), front(3, 0)];
    const boxes = [box([698, 400]), box(F), box(F), box(F)];
    const b = blockOf(ask(l), boxes, boxes, 4)!;
    expect([b.size, at(b)]).toEqual([[704, 804], [[3, 404, 698, 400], [472, 0, 232, 400], [236, 0, 232, 400], [0, 0, 232, 400]]]);
    expect(said(b).sort()).toEqual([['1h2', 1, 0, 4, 3, 3], ['1h3', 1, 0, 4, 3, 0], ['1h4', 1, 0, 4, 3, -3], ['2v3', 1, 0, 4, 3, 0], ['3v4', 1, 0, 4, 3, 0]]);
    expect([worst(b), b.seats.map((s) => s.turned), b.rest.map(near)]).toEqual([3, [false, true, true, true], []]);
  });
  it('차례는 왼쪽부터, 위부터다. 나눌 수 있는 데를 모두 들고, 풍차처럼 물린 것은 나누지 못한다', () => {
    const grid: Rect[] = [[0, 0, 10, 10], [11, 0, 20, 10], [0, 11, 10, 20], [11, 11, 20, 20]];
    expect([reading(grid), breaks(grid).map((x) => [x.axis, x.first, x.rest])]).toEqual([[2, 0, 3, 1], [['h', [0, 2], [1, 3]], ['v', [2, 3], [0, 1]]]]);
    const mill: Rect[] = [[0, 0, 20, 10], [21, 0, 30, 20], [11, 21, 30, 30], [0, 11, 10, 30], [11, 11, 20, 20]];
    expect([sliced(mill), reading(mill), breaks(mill)]).toEqual([null, null, []]);
    // 사람이 정한 차례: 왼쪽부터 3씩 띄워 아래를 맞춘다
    const l = lineUp([door(0, 900, 50, D), door(1, 0, 0, [500, 300], true)], [box(D), box([500, 300])], 'h', 3);
    expect(l.map((p, i) => near(frontRect(p, i ? box([500, 300]) : box(D))))).toEqual([[0, 0, 400, 700], [403, 0, 703, 500]]);
  });
});

describe('611차: 덩이로 앉히고 판으로 푼다', () => {
  const row = (size: [number, number, number], mats: string[], count: number): PlateRow => ({ names: ['문'], count, size, mats, edges: [], tags: [], nodes: [], holes: 0, depths: [] });
  const S: NestSetup = { length: 1000, width: 700, kerf: 4, trim: 10, turn: false };
  const D: [number, number] = [600, 300];
  /** 문 둘은 잇고 하나는 따로 */
  const plan = (rows: PlateRow[], pieces: FrontPiece[]): NestPlan => {
    const boxes = pieces.map(() => box(D));
    const [b, down] = [false, true].map((d) => blockOf(ask(pieces), boxes, boxes, S.kerf, d)!) as [Block, Block];
    return spreadBlocks(run(nestSteps([...rows.map((r, i) => ({ ...r, count: r.count - pieces.filter((p) => p.row === i).length })), blockRow(b, rows)], S)), rows.length, [b], () => down);
  };
  it('묶은 둘은 한 장에 틈만큼 떨어져 붙고 몇째인지를 달며, 넓이와 개수는 판으로 센다', () => {
    const got = plan([row([600, 300, 18], ['오크'], 3)], [{ ...door(0, 0, 0, D), nth: 2 }, { ...door(0, 303, 0, D), nth: 0 }]);
    expect([got.sheets, got.count, got.groups[0]!.sheets.map((s) => [s.area, s.pieces.map((p) => [p.row, p.x, p.y, p.match && [p.match.k, p.match.n, p.match.nth]])])]).toEqual([2, 3, [[360000, [[0, 10, 314, [1, 2, 2]], [0, 10, 10, [2, 2, 0]]]], [180000, [[0, 10, 10, undefined]]]]]);
  });
  it('앞뒤 재질이 다른 판: 보이는 면이 모두 같은 쪽을 본다. 원판을 뒤집어 놓는 묶음이면 좌우가 바뀐 배치다', () => {
    // 홈이 뒷면에 있는 선반이 많아 백색이 위로 온다: 오크가 보이는 문은 아래를 본다
    const shelf = { ...row([300, 200, 18], ['백색', '오크'], 5), depths: [5] };
    const got = plan([shelf, row([600, 300, 18], ['오크', '백색'], 2)], [door(1, 0, 0, D), { ...door(1, 304, 0, D, false, true), nth: 1 }]);
    const two = got.groups[0]!.sheets.flatMap((s) => s.pieces).filter((p) => p.match);
    expect([got.groups[0]!.mats, two.map((p) => [p.match!.k, p.match!.over]), two[0]!.y < two[1]!.y]).toEqual([['백색', '오크'], [[1, true], [2, true]], true]);
  });
  it('적어 둔 배치는 몇째인지와 돌린 것까지 되살린다. 앞 판이 적은 것도 그대로 읽는다', () => {
    const spot = { at: '1', path: '', own: '', no: 1, unit: 1, x: 0, y: 0, dx: 5, dy: 5 };
    const laid = { sheets: [{ no: 1, lot: '', thick: 18, board: { length: 9, width: 9, kerf: 0, trim: 0 }, cuts: [], rest: [], spots: [{ ...spot, over: true as const, match: { name: '가·A', k: 2, n: 3, over: true, half: true } }, { ...spot, at: '2' }] }] };
    expect(readLaid(JSON.parse(JSON.stringify(packLaid(laid))))).toEqual(laid);
    const bad = JSON.parse(JSON.stringify(packLaid(laid)).replace('["가·A",2,3,3]', '["가·A",4,3,3]')) as unknown;
    expect(readLaid(bad)!.sheets[0]!.spots[0]!.match).toBeUndefined();
  });
});
