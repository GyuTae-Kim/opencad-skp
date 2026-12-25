/** 590차: 치수 도면의 선과 가림(src/convert/hide.ts). 답은 지은 상자의 자리에서 손으로 낸 것이다 */
import { describe, expect, it } from 'vitest';
import { linesOf, shapeOf, type Frame, type Line2 } from '../../src/convert/hide';
import { boxEdges, boxTris, post, run, type Box } from '../sizeents';

const FRONT: Frame = [[1, 0, 0], [0, 0, 1], [0, -1, 0]];
const TOP: Frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const say = (l: readonly Line2[]): string[] => l.map(({ a, b, hidden }) => {
  const p = [a, b].map((x) => x.map((v) => +v.toFixed(2) || 0).join()).sort((x, y) => (Number(x.split(',')[0]) - Number(y.split(',')[0]) || Number(x.split(',')[1]) - Number(y.split(',')[1])));
  return `${hidden ? '가림' : '보임'} ${p.join(' ~ ')}`;
}).sort();
const of = (boxes: readonly Box[], f: Frame, turn = 0, flip = false): string[] => say(run(linesOf(run(shapeOf(boxes.map((b, i) => boxTris(b, turn + i, flip && i % 2 > 0)), Float64Array.from(boxes.flatMap(boxEdges)))), f)));
const rect = (x0: number, y0: number, x1: number, y1: number, how = '보임'): string[] => [`${how} ${x0},${y0} ~ ${x0},${y1}`, `${how} ${x0},${y0} ~ ${x1},${y0}`, `${how} ${x0},${y1} ~ ${x1},${y1}`, `${how} ${x1},${y0} ~ ${x1},${y1}`];

describe('590차 가림', () => {
  it('상자 하나는 네모 하나다: 뒤의 모서리가 앞의 것 뒤에서 파선으로 나오지 않는다', () => {
    expect(of([[0, 0, 0, 100, 40, 60]], FRONT)).toEqual(rect(0, 0, 100, 60).sort());
  });
  it('뒤에 놓인 상자는 가린 데만 파선이고, 면을 나눈 금과 뒤집힌 면에 상관없다', () => {
    // 앞의 판(0~100 × 0~60) 뒤로 30~150 × 20~40인 상자
    const want = [...rect(0, 0, 100, 60), '가림 30,20 ~ 100,20', '가림 30,40 ~ 100,40', '가림 30,20 ~ 30,40', '보임 100,20 ~ 150,20', '보임 100,40 ~ 150,40', '보임 150,20 ~ 150,40'].sort();
    const got = [0, 1, 2, 3].flatMap((turn) => [false, true].map((flip) => of([[0, 0, 0, 100, 10, 60], [30, 50, 20, 150, 80, 40]], FRONT, turn, flip)));
    expect(got).toEqual(got.map(() => want));
  });
  it('맞닿은 판의 모서리는 하나로 그리고, 면 위에 놓인 선은 가리지 않는다', () => {
    // 옆판 둘과 그 사이에 끼운 선반: 앞이 모두 한 면이다
    const l = of([[0, 0, 0, 18, 300, 200], [182, 0, 0, 200, 300, 200], [18, 0, 91, 182, 300, 109]], FRONT);
    expect(l).toEqual([...rect(0, 0, 18, 200), ...rect(182, 0, 200, 200), '보임 18,109 ~ 182,109', '보임 18,91 ~ 182,91'].sort());
    // 위에서 보면 옆판과 선반의 곧게 이어진 끝은 한 선이다
    expect(of([[0, 0, 0, 18, 300, 200], [18, 0, 91, 182, 300, 109]], TOP)).toEqual([...rect(0, 0, 182, 300), '보임 18,0 ~ 18,300'].sort());
  });
  it('면을 나눈 금 바로 뒤에 선 모서리도 새어 나오지 않는다', () => {
    // 앞의 한 면을 x = 50에서 네 삼각형으로 나눴고, 뒤의 상자가 바로 그 자리에서 시작한다
    const quad = (x0: number, x1: number): number[] => [x0, 0, 0, x1, 0, 0, x1, 0, 60, x0, 0, 0, x1, 0, 60, x0, 0, 60];
    const edges = [[0, 0, 100, 0], [100, 0, 100, 60], [100, 60, 0, 60], [0, 60, 0, 0]].flatMap(([a, b, c, d]) => [a!, 0, b!, c!, 0, d!]);
    const back: Box = [50, 20, 10, 80, 30, 50];
    const s = run(shapeOf([Float64Array.from([...quad(0, 50), ...quad(50, 100)]), boxTris(back)], Float64Array.from([...edges, ...boxEdges(back)])));
    expect(say(run(linesOf(s, FRONT)))).toEqual([...rect(0, 0, 100, 60), ...rect(50, 10, 80, 50, '가림')].sort());
  });
  it('둥근 기둥은 겉선을 그리고 옆면의 부드러운 선은 그리지 않는다. 숨겨 둔 모서리도 그리지 않는다', () => {
    const { tris, edges } = post([0, 0, 0], 20, 100);
    const s = run(shapeOf([tris], Float64Array.from(edges)));
    expect(say(run(linesOf(s, FRONT)))).toEqual(rect(-20, 0, 20, 100).sort());
    expect(run(linesOf(s, TOP))).toHaveLength(24);
    const b: Box = [0, 0, 0, 10, 10, 10];
    const all = boxEdges(b);
    const [kept, silent] = [all.slice(0, 66), all.slice(66)];
    expect(say(run(linesOf(run(shapeOf([boxTris(b)], Float64Array.from(kept), Float64Array.from(silent))), [[0, -1, 0], [0, 0, 1], [-1, 0, 0]])))).toHaveLength(4);
    expect(say(run(linesOf(run(shapeOf([boxTris(b)], Float64Array.from(kept), Float64Array.from(silent))), [[-1, 0, 0], [0, 0, 1], [0, 1, 0]])))).toHaveLength(4);
  });
});
