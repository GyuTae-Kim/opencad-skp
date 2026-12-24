/**
 * 577차: 재단한 판에서의 옆면 구멍과 홈(src/convert/sidecuts.ts) — 손으로 지은 고리로 보는, 맞은편이 휜 변이거나 둥근 구멍인 것(식으로 아는 깊이).
 * 곧은 변의 가구와 앱에 이은 것은 tests/app/sawn577.test.ts
 */
import { describe, expect, it } from 'vitest';
import type { PlateBore, PlateLoop, PlateSlot } from '../../src/app/protocol';
import type { P2, Seg } from '../../src/convert/dxf';
import { sideCuts } from '../../src/convert/sidecuts';
import { type Tape, type Trimmed, trimLoops } from '../../src/convert/trims';

const line = (a: P2, b: P2): Seg => ({ kind: 'line', a, b });
const box = (x0: number, y0: number, x1: number, y1: number): Seg[] => [line([x0, y0], [x0, y1]), line([x0, y1], [x1, y1]), line([x1, y1], [x1, y0]), line([x1, y0], [x0, y0])];
const half = Math.atan2(75, 100);
/** 위쪽이 가운데 (100, 0), 반지름 125의 호인 판과, 가운데 (100, 60), 반지름 20의 둥근 구멍 */
const OUT: PlateLoop = { layer: 'OUTLINE', segs: [line([0, 0], [200, 0]), line([200, 0], [200, 75]), { kind: 'arc', c: [100, 0], r: 125, from: half, to: Math.PI - half }, line([0, 75], [0, 0])] };
const HOLE: PlateLoop = { layer: 'HOLES', segs: [{ kind: 'circle', c: [100, 60], r: 20 }] };
const tape = (loop: number, seg: number, thick: number): Tape => ({ loop, on: [seg, 0, 1], thick });
/** 아래쪽 변의 s에서 위로 뚫린 구멍(반지름 4)과 그 네모. 마감의 깊이는 폭에서 가장 깊은 데 */
const up = (s: number, depth: number, loop: number): [PlateBore, PlateLoop] => [
  { side: 3, edge: 200, at: s, z: 9, d: 8, depth, through: true, on: [0, loop] },
  { layer: 'SIDE_9', segs: box(s - 4, 0, s + 4, depth) },
];
const run = (loops: PlateLoop[], bores: PlateBore[], tapes: Tape[]): { bores: unknown[]; loops: PlateLoop[] } => {
  const got = trimLoops(loops, tapes, 1e4) as Trimmed;
  expect(typeof got).toBe('object');
  const { cuts, loops: out } = sideCuts({ bores }, loops, got, 'mm');
  return { bores: cuts.bores!.map((x) => (typeof x === 'object' ? [x.edge, x.at, x.depth] : x)), loops: out };
};
const n3 = (v: number): number => +v.toFixed(3);

describe('577차 맞은편이 휜 구멍', () => {
  it('호까지 뚫린 구멍은 그 자리에서 호가 줄어든 만큼 얕아진다. 테이프가 호에만, 아래에만, 둘 다', () => {
    // 가운데의 것은 호의 꼭대기까지, 40의 것은 폭의 끝(44)에서 가장 깊다
    const deep = (r: number, x: number): number => Math.sqrt(r * r - (100 - x) ** 2);
    const [a, pa] = up(100, 125, 1);
    const [b, pb] = up(40, deep(125, 44), 2);
    const loops = [OUT, pa, pb];
    for (const [arc, low] of [[2, 0], [0, 1.5], [2, 1.5]] as const) {
      const got = run(loops, [a, b], [...(arc ? [tape(0, 2, arc)] : []), ...(low ? [tape(0, 0, low)] : [])]);
      expect(got.bores).toEqual([[200, 100, n3(125 - arc - low)], [200, 40, n3(deep(125 - arc, 44) - low)]]);
      // 네모는 재단한 아래 변에서 그 깊이까지
      const ys = got.loops[2]!.segs.flatMap((s) => (s.kind === 'line' ? [s.a[1]] : []));
      expect([Math.min(...ys), Math.max(...ys)].map((v) => +v.toFixed(2))).toEqual([low, +deep(125 - arc, 44).toFixed(2)]);
    }
  });
  it('둥근 구멍의 벽까지 뚫린 것은 구멍의 테이프로 얕아진다(재단한 구멍이 커진다). 지나쳐 더 들어간 벽은 끝이 아니다', () => {
    const wall = (r: number): number => 60 - Math.sqrt(r * r - 16);
    const [a, pa] = up(100, wall(20), 2);
    // 둥근 구멍을 지나 호까지 뚫린 것: 구멍의 테이프는 깊이와 상관없다
    const [b, pb] = up(100, 125, 3);
    const got = run([OUT, HOLE, pa, pb], [a, b], [tape(1, 0, 1), tape(0, 0, 1.5)]);
    expect(got.bores).toEqual([[200, 100, n3(wall(21) - 1.5)], [200, 100, 123.5]]);
  });
  it('바닥이 둥근 홈: 둥근 바닥만 맞은편 테이프에 걸치면 적지 않고, 곧은 데까지 들면 뚫린 네모난 홈이다', () => {
    // 폭 60의 판에 폭 8, 깊이 52(곧은 데까지 48)
    const out: PlateLoop = { layer: 'OUTLINE', segs: [line([0, 0], [200, 0]), line([200, 0], [200, 60]), line([200, 60], [0, 60]), line([0, 60], [0, 0])] };
    const x: PlateSlot = { side: 3, edge: 200, at: 50, len: 30, wide: 8, depth: 52, z: 5, round: 'floor', on: [0, 1] };
    const loops: PlateLoop[] = [out, { layer: 'ROUNDBOTTOM_5_W8', segs: box(50, 0, 80, 52) }];
    const cut = (thick: number): unknown => sideCuts({ slots: [x] }, loops, trimLoops(loops, [tape(0, 2, thick)], 1e4) as Trimmed, 'mm').cuts.slots![0];
    expect(cut(7.5)).toBe(x);
    expect(cut(10)).toBe('edge');
    expect(cut(13)).toEqual({ side: 3, edge: 200, at: 50, len: 30, wide: 8, depth: 47, z: 5, through: true, on: [0, 1] });
  });
  it('테이프가 닿지 않은 구멍은 받은 값 그대로, 난 변이 휜 것은 적지 않는다', () => {
    const [a, pa] = up(100, 30, 1);
    const { cuts } = sideCuts({ bores: [a, { ...a, on: [2, -1] }] }, [OUT, pa], trimLoops([OUT, pa], [tape(0, 2, 2)], 1e4) as Trimmed, 'mm');
    expect(cuts.bores![0]).toBe(a);
    expect(cuts.bores![1]).toBe('edge');
  });
});
