/** 613차: 철물 구멍의 틀의 셈(src/convert/holesets.ts)과 구멍 읽기(checks.ts drillsOf). 614차: 컵은 같고 받침의 자리만 다른 틀. 화면은 tests/app/setsview613.test.ts */
import { describe, expect, it } from 'vitest';
import { type Board, clusters, type Drill, findSets, framesOn, type HoleSet, mateOf, onFace, type Pair, pairSets, type Piece, pitchOf, setAt, sideOf, wantsOf } from '../src/convert/holesets';
import type { V3 } from '../src/convert/remesh';

const [L, W, T] = [720, 400, 18];
/** 뒷면(h = −두께)이나 앞면의 구멍 */
const back = (x: number, y: number, d: number, depth: number | null = 13): Drill => ({ face: 1, p: [x, y, -T], d, depth });
const board = (row: number, ...drills: Drill[]): Board => ({ row, size: [L, W, T], drills });
/** 아래 변에서 22.5인 컵과 그 안쪽의 나사 둘. s: 1이면 아래 변, −1이면 위 변(돌린 것), m: 뒤집은 것 */
const hinge = (x: number, s: 1 | -1 = 1, d = 35): Drill[] => { const y = (v: number): number => (s > 0 ? v : W - v); return [back(x, y(22.5), d), back(x - 22.5, y(32), 3, 10), back(x + 22.5, y(32), 3, 10)]; };
const made = sideOf(board(0, ...hinge(100)), 1, [0, 1, 2])!;
const A: HoleSet = { id: 'a', name: '경첩', side: made.side, hand: false };
const find = (b: Board, ...sets: HoleSet[]) => { const { found, left } = findSets(b, wantsOf(sets)); return { found: found.map((f) => [sets[f.set]!.name + (f.mate ? '짝' : ''), `${f.spots.filter((s) => s.at >= 0).length}/${f.spots.length}`, ...(f.edge ? [`변 ${f.edge.toFixed(1)}`] : []), ...(f.flipped ? ['거울'] : []), ...f.spots.flatMap((s) => [...(s.by ? [`어긋남 ${Math.hypot(...s.by).toFixed(1)}`] : []), ...(s.d === undefined ? [] : [`지름 ${s.d}`]), ...(s.depth ? [`깊이 ${s.depth.now}`] : [])])].join(' ')).sort(), left }; };
const shift = (d: Drill, x: number, y = 0): Drill => ({ ...d, p: [d.p[0] + x, d.p[1] + y, d.p[2]] });
const without = (l: Drill[], k: number): Drill[] => l.filter((_, i) => i !== k);

describe('613차: 틀로 묶음 찾기', () => {
  it('본보기는 가장 굵은 구멍이 첫째이고 가까운 변에서 잰다. 돌린 것도 뒤집은 것도 같은 틀이다', () => {
    expect(A.side).toEqual({ edge: true, holes: [{ d: 35, depth: 13, u: 22.5, v: 0 }, { d: 3, depth: 10, u: 32, v: -22.5 }, { d: 3, depth: 10, u: 32, v: 22.5 }] });
    expect(find(board(1, ...hinge(100), ...hinge(600), ...hinge(300, -1), ...hinge(300).map((x): Drill => ({ ...x, face: 0, p: [x.p[0], x.p[1], 0] }))), A)).toEqual({ found: Array(4).fill('경첩 3/3'), left: [] });
    expect(clusters(board(0, ...hinge(100), ...hinge(600), back(400, 200, 8)), 1)).toEqual([[0, 1, 2], [3, 4, 5], [0, 3], [1, 2, 4, 5], [6]]);
    expect(framesOn([L, W, T], 1).map((_, k) => sideOf(board(0, ...hinge(100)), 1, [0, 1, 2], k)!.side.holes[0]!.u)).toEqual([100, 620, 22.5, 377.5]);
  });
  it('빠지고, 어긋나고, 다른 날로 뚫고, 뚫어 버리고, 변에서 다른 거리에 뚫은 것을 mm로 가른다. 컵만 남아도 그 틀의 것이고, 우연한 구멍은 남긴다', () => {
    const h = hinge(200);
    const at = (...l: Drill[]) => find(board(1, ...l), A);
    expect([
      at(...without(h, 1)), at(...without(h, 0)), at(h[0]!), at(h[1]!), at(shift(h[0]!, 0.3), h[1]!, h[2]!), at(h[0]!, shift(h[1]!, 0, 5), h[2]!), at(back(200, 22.5, 26), h[1]!, h[2]!), at({ ...h[0]!, depth: null }, h[1]!, h[2]!),
      at(...h.map((x) => shift(x, 0, 5))), at(...h, back(400, 200, 5)), at(...h.map((x) => shift(x, 0, 30))),
    ].map((x) => [...x.found, x.left.length])).toEqual([
      ['경첩 2/3', 0], ['경첩 2/3', 0], ['경첩 1/3', 0], ['경첩 1/3', 0], ['경첩 3/3 어긋남 0.3', 0], ['경첩 3/3 어긋남 5.0', 0], ['경첩 3/3 지름 26', 0], ['경첩 3/3 깊이 null', 0],
      ['경첩 3/3 변 5.0', 0], ['경첩 3/3', 1], ['경첩 3/3 변 30.0', 0],
    ]);
  });
  it('좌우가 있는 틀은 거울 모양을 바뀐 것으로 가른다. 늘어선 줄은 개수가 달라도 되고 사이의 빈 자리만 빠진 것이다. 줄의 두 구멍을 다른 틀로 세지 않는다', () => {
    const lock = (s: 1 | -1): Drill[] => [back(300, 30, 8), back(300 + 24 * s, 30, 4), back(300 + 10 * s, 44, 4)];
    const hand: HoleSet = { id: 'l', name: '자물쇠', side: sideOf(board(0, ...lock(1)), 1, [0, 1, 2])!.side, hand: true };
    expect([find(board(1, ...lock(1)), hand), find(board(1, ...lock(-1)), hand), find(board(1, ...lock(-1)), { ...hand, hand: false })].map((x) => x.found)).toEqual([['자물쇠 3/3'], ['자물쇠 3/3 거울'], ['자물쇠 3/3']]);
    const pins = (n: number): Drill[] => Array.from({ length: n }, (_, k) => back(200 + 32 * k, 50, 5, 12));
    const { side } = sideOf(board(0, ...pins(5)), 1, [0, 1, 2, 3, 4])!;
    const run: HoleSet = { id: 'p', name: '다보', side, hand: false, pitch: pitchOf(side)! };
    const plate: HoleSet = { id: 'q', name: '받침', side: { edge: true, holes: [{ d: 5, depth: 12, u: 37, v: 0 }, { d: 5, depth: 12, u: 37, v: 32 }] }, hand: false };
    const nine = pins(9);
    expect([run.pitch, find(board(1, ...nine), run, plate), find(board(1, ...without(nine, 4)), run, plate), find(board(1, ...without(nine, 4), shift(nine[4]!, 0, 1)), run, plate), find(board(1, ...nine), plate), find(board(1, ...nine, ...[0, 32].map((x) => back(300 + x, 37, 5, 12))), run, plate)]).toEqual([
      32, { found: ['다보 9/9'], left: [] }, { found: ['다보 8/9'], left: [] }, { found: ['다보 9/9 어긋남 1.0'], left: [] }, { found: [], left: [0, 1, 2, 3, 4, 5, 6, 7, 8] }, { found: ['다보 9/9', '받침 2/2'], left: [] },
    ]);
  });
  it('놓인 자리에서 짝을 본다: 옆판의 받침이 1 mm나 한 간격(32 mm) 벗어난 것, 구멍이 모자란 것, 어느 한쪽만 있는 것. 문을 돌려 달아도 같다', () => {
    // 옆판의 앞면은 +x를 보고, 문의 뒷면은 +y를 본다. 문의 아래 변(컵 쪽)이 옆판 곁이다
    const door = { o: [0, -2, 0] as V3, x: [0, 0, 1] as V3, y: [1, 0, 0] as V3, h: [0, 1, 0] as V3 };
    const front = (l: Drill[]): Drill[] => l.map((x) => ({ ...x, face: 0, p: [x.p[0], x.p[1], 0] }));
    const side = { o: [0, 0, 0] as V3, x: [0, 0, 1] as V3, y: [0, 1, 0] as V3, h: [1, 0, 0] as V3 };
    const plate = (z: number): Drill[] => [-16, 16].map((k): Drill => ({ face: 0, p: [z + k, 37, 0], d: 5, depth: 11 }));
    const a = { board: board(0, ...front(hinge(100))), nth: 0, pose: door };
    const b = { board: board(1, ...plate(100)), nth: 0, pose: side };
    const got = sideOf(a.board, 0, [0, 1, 2])!;
    const set: HoleSet = { ...A, side: got.side, mate: mateOf(got.frame, a.pose, b, 0, [0, 1])! };
    const look = (doors: Drill[], plates: Drill[], low = 0): string[] => {
      const pieces: Piece[] = [{ ...a, pose: { ...door, o: [0, -2, -low] }, board: board(0, ...front(doors)) }, { ...b, board: board(1, ...plates) }];
      const found = pieces.flatMap((p) => findSets(p.board, wantsOf([set])).found);
      const g = pairSets([set], pieces, found);
      let r = g.next();
      while (!r.done) r = g.next();
      return (r.value as Pair[]).map((x) => (!x.a || !x.b ? (x.a ? '컵만' : '받침만') : [x.by ? x.by.map((v) => Math.abs(+v.toFixed(2))).join() : '', x.spots.filter((s) => s.miss).length || ''].filter(Boolean).join(' ') || '맞음')).sort();
    };
    expect([
      look([...hinge(100), ...hinge(600)], [...plate(100), ...plate(600)]), look(hinge(100), plate(101)), look(hinge(100), plate(132)), look(hinge(100), plate(100).slice(1)), look(hinge(100), []), look([], plate(100)), look([...hinge(100), ...hinge(600)], [...plate(600), ...plate(300)]),
    ]).toEqual([['맞음', '맞음'], ['1,0,0'], ['32,0,0'], ['1'], ['컵만'], ['받침만'], ['맞음', '받침만', '컵만'].sort()]);
    // 615차: 받침 하나가 512 mm에 있고 문의 자리가 셈의 끝자리만큼 모자란다. 바로 옆 칸을 건너뛰어 빠졌다고 했다
    expect(look(hinge(496), plate(496), 2 ** -44)).toEqual(['맞음']);
    expect(onFace({ row: 0, size: [L, W, T], drills: [back(10, 20, 5, null)] }, 0)).toEqual([{ i: 0, p: [10, 20, 0], d: 5, depth: null }]);
  });
  it('614차: 컵과 나사는 같고 받침의 자리만 다른 틀 둘은 놓인 자리마다 짝이 맞는 쪽으로 본다. 같은 문을 다르게 달았어도 저마다이고, 벗어난 받침도 가까운 틀에서 잰다. 짝이 없으면 어느 것인지 말하지 않는다', () => {
    const front = (l: Drill[]): Drill[] => l.map((x) => ({ ...x, face: 0, p: [x.p[0], x.p[1], 0] }));
    const door = (n: number): Piece => ({ board: board(0, ...front(hinge(100))), nth: n, pose: { o: [900 * n, -2, 0], x: [0, 0, 1], y: [1, 0, 0], h: [0, 1, 0] } });
    const side = (row: number, y: number | null, z = 100): Piece => ({ board: board(row, ...(y === null ? [back(600, 300, 8)] : [-16, 16].map((k): Drill => ({ face: 0, p: [z + k, y, 0], d: 5, depth: 11 })))), nth: 0, pose: { o: [900 * (row - 1), 0, 0], x: [0, 0, 1], y: [0, 1, 0], h: [1, 0, 0] } });
    const got = sideOf(door(0).board, 0, [0, 1, 2])!;
    const of = (name: string, y: number): HoleSet => ({ ...A, id: name, name, side: got.side, mate: mateOf(got.frame, door(0).pose, side(1, y), 0, [0, 1])! });
    const sets = [of('A', 37), of('B', 28)];
    // 넷째 문에는 받침이 없다
    const pieces = [door(0), door(1), door(2), door(3), side(1, 37), side(2, 28), side(3, 28, 103), side(4, null)];
    const found = pieces.filter((_, k) => k === 0 || k > 3).flatMap((p) => findSets(p.board, wantsOf(sets)).found);
    const g = pairSets(sets, pieces, found);
    let r = g.next();
    while (!r.done) r = g.next();
    expect((r.value as Pair[]).map((x) => [x.a!.piece, x.b?.piece ?? '없음', (x.or ?? [x.set]).map((k) => sets[k]!.name).join('/'), x.by ? Math.round(Math.hypot(...x.by)) : 0])).toEqual([[0, 4, 'A', 0], [1, 5, 'B', 0], [2, 6, 'B', 3], [3, '없음', 'A/B', 0]]);
    expect([[0, 1, 2, 3].map((k) => sets[setAt(found[0]!, k)]!.name), found.filter((f) => f.mate).map((f) => sets[f.set]!.name)]).toEqual([['A', 'B', 'B', 'A'], ['A', 'B', 'B']]);
    // 틀이 둘이어도 컵만 남은 것을 안다
    expect(find(board(1, hinge(200)[0]!), ...sets).found).toEqual(['A 1/3']);
  });
});
