/**
 * 635차: 구멍이 있거나 오목한 면을 어느 프로그램이 읽어도 같은 조각으로 나누기(src/convert/fans.ts). 답은 손으로 셈한 것이다. 많은 꼴(다보 구멍이 두 줄인 옆판, 빗 꼴, 아무 데나 놓은 별 꼴의 구멍)은 저장소에 넣지 않은 자가 파일을 따로 풀어 본다
 */
import { describe, expect, it } from 'vitest';
import { fanned, fansOf } from '../src/convert/fans';
import type { P2 } from '../src/convert/dxf';
import { areaOf } from '../src/convert/outline';

const rect = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
/** 고리들의 점을 한 줄로: 첫째는 반시계, 구멍은 시계로 */
const face = (outer: P2[], ...holes: P2[][]): { p: P2[]; loops: number[][]; at: (i: number) => P2 } => { const p: P2[] = []; const loops = [outer, ...holes.map((h) => [...h].reverse())].map((l) => l.map((q) => p.push(q) - 1)); return { p, loops, at: (i) => p[i]! }; };
/** 조각들이 지킬 것에서 어긋난 것: 첫 꼭짓점에서 다 보이고, 점이 겹치지 않고, 서로 지운 나머지 변이 처음 고리와 같다(그러면 겹침도 빈 데도 없다) */
const harm = (rings: number[][], loops: number[][], at: (i: number) => P2): string[] => {
  const sides = (l: number[]): string[] => l.map((a, k) => `${a}>${l[(k + 1) % l.length]!}`);
  const all = rings.flatMap(sides);
  const has = new Set(all);
  const rim = all.filter((e) => !has.has(e.split('>').reverse().join('>'))).sort();
  return [...rings.flatMap((r) => (fanned(r, at)?.[0] === r[0] ? [] : [`조각 ${r.join()}`])), ...(has.size === all.length ? [] : ['겹친 변']), ...(rim.join() === loops.flatMap(sides).sort().join() ? [] : [`둘레 ${rim.join()}`])];
};

describe('635차: 첫 꼭짓점에서 부채꼴로 나눠도 바른 고리', () => {
  it('ㄱ자는 안쪽 귀나 그 맞은편에서 시작하는 고리 하나, ㄷ자는 다 보이는 꼭짓점이 없다', () => {
    const L: P2[] = [[10, 0], [10, 4], [4, 4], [4, 10], [0, 10], [0, 0]];
    const U: P2[] = [[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10]];
    const [l, u] = [L, U].map((p) => fanned(p.map((_, i) => i), (i) => p[i]!));
    expect([l, u, fanned([0, 1, 2, 1], (i) => L[i]!)]).toEqual([[2, 3, 4, 5, 0, 1], null, null]);
  });
  it('ㄷ자와 네모 구멍: 점을 더하지 않고 나눈다. 넓이가 처음과 같다', () => {
    // ㄷ자 72 = 100 − 4 × 7. 세모 여섯
    const u = face([[0, 0], [10, 0], [10, 10], [7, 10], [7, 3], [3, 3], [3, 10], [0, 10]]);
    const a = fansOf(u.loops, [0, 1, 5, 1, 4, 5, 1, 2, 4, 2, 3, 4, 0, 5, 7, 5, 6, 7], u.at, 1e-3);
    // 100 × 60에서 20 × 20을 뺌. 점 0 ~ 3이 둘레, 4(40, 40) 5(60, 40) 6(60, 20) 7(40, 20)이 구멍. 구멍을 두른 세모 여덟은 셋 · 셋 · 둘로 묶인다(한 꼭짓점에 셋까지만 모인다)
    const h = face(rect(0, 0, 100, 60), [[40, 20], [60, 20], [60, 40], [40, 40]]);
    const b = fansOf(h.loops, [0, 1, 7, 1, 6, 7, 1, 2, 6, 2, 5, 6, 2, 3, 5, 3, 4, 5, 3, 0, 4, 0, 7, 4], h.at, 1e-3);
    const area = (r: number[][], at: (i: number) => P2): number => r.reduce((s, l) => s + areaOf(l.map(at)), 0);
    expect([harm(a, u.loops, u.at), area(a, u.at), a.length, harm(b, h.loops, h.at), area(b, h.at), b.length]).toEqual([[], 72, 2, [], 5600, 3]);
  });
  it('세모가 곧은 줄 위의 꼭짓점을 건너뛴 변에는 그 점을 넣고, 꼭짓점이 제 변에 붙은 납작한 세모는 대각선을 바꾼다', () => {
    // 아래 변의 가운데에 점 1이 있는 ㄱ자 비슷한 면: 세모는 0 → 2로 곧장 간다
    const t = face([[0, 0], [5, 0], [10, 0], [10, 10], [5, 4], [0, 10]]);
    const a = fansOf(t.loops, [0, 2, 4, 2, 3, 4, 0, 4, 5], t.at, 1e-3);
    // 꼭짓점 3이 변 0 – 2에서 0.02 떴다. 0이나 2에서 나누면 높이 0.02인 세모가 생기고, 1이나 3에서 나누면 둘 다 통통하다
    const q = face([[0, 0], [5, -5], [10, 0], [5, 0.02]]);
    const b = fansOf(q.loops, [0, 1, 2, 0, 2, 3], q.at, 0.01);
    expect([harm(a, t.loops, t.at), a.flat().includes(1), harm(b, q.loops, q.at), b.map((r) => r[0]! % 2)]).toEqual([[], true, [], [1]]);
  });
  it('귀가 맞닿은 두 구멍도 같은 점을 두 번 지나지 않는 조각이 된다', () => {
    // 30 × 30의 가운데 점(15, 15)에서 두 구멍 (5 ~ 15)²과 (15 ~ 25)²이 만난다
    const p: P2[] = [[0, 0], [30, 0], [30, 30], [0, 30], [5, 5], [15, 5], [15, 15], [5, 15], [25, 15], [25, 25], [15, 25]];
    const loops = [[0, 1, 2, 3], [4, 7, 6, 5], [6, 10, 9, 8]];
    const tri = [0, 1, 5, 0, 5, 4, 0, 4, 7, 0, 7, 3, 1, 8, 5, 5, 8, 6, 1, 2, 8, 2, 9, 8, 2, 3, 10, 2, 10, 9, 3, 7, 10, 7, 6, 10];
    const at = (i: number): P2 => p[i]!;
    const got = fansOf(loops, tri, at, 1e-3);
    expect([harm(got, loops, at), got.reduce((s, l) => s + areaOf(l.map(at)), 0)]).toEqual([[], 700]);
  });
});
