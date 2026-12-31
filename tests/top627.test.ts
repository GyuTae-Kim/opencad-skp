/**
 * 627차: 상판을 나누고 잇기의 셈(src/app/topjob.ts · topstore.ts)과 자르기(src/convert/sever.ts). 답은 상판의 치수에서 손으로 낸 것이다. 자리를 2 mm마다 모두 대어 본 것과, 처음부터 토막으로 그린 모형과 견주는 것은 저장소에 넣지 않았다. 화면은 tests/app/topview627.test.ts
 */
import { describe, expect, it } from 'vitest';
import { type Found, findPlan, judge, type Seam, type Shape, shapeOf, type Top, topRings, type TopRules } from '../src/app/topjob';
import { editTops, freshTops, lastingTops, loadTops, packTops, readTops, resetTops, TOP_KEY } from '../src/app/topstore';
import type { P2 } from '../src/convert/dxf';
import type { V3 } from '../src/convert/remesh';
import { type Side, severOf } from '../src/convert/sever';
import { run } from './boxes';

const RULES: TopRules = { sheets: [{ l: 2440, w: 1220 }], trim: 0, kerf: 4, spare: 0, grain: 'leg', corner: 'both', hole: 100, end: 300, near: null, off: null, long: null, kg: null };
const box = (x0: number, y0: number, x1: number, y1: number): P2[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const top = (ring: P2[], o: Partial<Top> = {}): Top => ({ ring, holes: [], dense: null, posts: [], ...o });
const shape = (t: Top, face: P2 | null = [0, -1]): Shape => { const s = shapeOf(t, face); if (s === 'shape') throw new Error('모양'); return s; };
const find = (t: Top, r: Partial<TopRules> = {}): Found => run(findPlan(t, shape(t), { ...RULES, ...r }));
const at = (f: Found): (number | string)[] | null => f.plan && f.plan.seams.map(({ seam }) => ('leg' in seam ? seam.s : seam.how));

describe('627차: 상판을 나눌 자리', () => {
  it('원판에 들면 나누지 않고, 길면 가장 적은 이음으로 나눈다. 이음은 구멍에서 넣은 만큼 떨어지고 끝에서 넣은 만큼 떨어진다', () => {
    expect([at(find(top(box(0, 0, 2440, 600)))), at(find(top(box(0, 0, 2441, 600))))!.length, find(top(box(0, 0, 7300, 600))).plan!.seams.length, find(top(box(0, 0, 7330, 600))).plan!.seams.length]).toEqual([[], 1, 2, 3]);
    // 4000에서 이음은 1560 ~ 2440이다. 싱크(1500 ~ 2300)에서 100 떨어지면 2400 ~ 2440만 남는다
    const sink = top(box(0, 0, 4000, 600), { holes: [box(1500, 80, 2300, 520)] });
    const got = find(sink);
    expect([got.plan!.seams.length, got.plan!.seams[0]!.why, (at(got)![0] as number) >= 2400 - 1e-6 && (at(got)![0] as number) <= 2440 + 1e-5]).toEqual([1, [], true]);
    // 구멍이 1300 ~ 2500이면 그 사이에는 자리가 없다: 두 번 끊는다
    expect(at(find(top(box(0, 0, 4000, 600), { holes: [box(1300, 80, 2500, 520)] })))!.length).toBe(2);
    expect(judge(sink, shape(sink), RULES, [{ leg: 0, s: 1800 }, { leg: 0, s: 2380 }])!.seams.map((x) => [x.hole, x.why])).toEqual([[0, ['cross']], [80, ['hole']]]);
    // 631차: 구멍을 가로지른 이음에서는 저마다 든 만큼만 뺀다. 전에는 첫 귀가 든 왼쪽에서 통째로 빼 728000 · 1320000이었다
    expect(judge({ ...sink, dense: 1 }, shape(sink), RULES, [{ leg: 0, s: 1800 }])!.pieces.map((x) => [x.kg, x.holes])).toEqual([[1800 * 600 - 300 * 440, [0]], [2200 * 600 - 500 * 440, [0]]]);
  });
  it('원판의 수는 톱날과 다듬는 폭까지 넣어 한 장에 앉히는 법을 모두 본 것이다. 같은 이음의 수에서 원판이 적은 자리를 고른다', () => {
    // 폭 600 둘은 1220에 톱날 4를 넣고도 나란히 들고, 610 둘은 들지 않는다
    expect([[4800, 600, {}], [4800, 610, {}], [4800, 600, { trim: 10 }]].map(([l, w, r]) => { const x = find(top(box(0, 0, l as number, w as number)), r as object); return [x.plan!.seams.length, x.plan!.sheets?.length, x.least]; })).toEqual([[1, 1, 'proved'], [1, 2, 10], [1, 2, 10]]);
    // 3000 × 600을 1500 둘로 나누면 한 장에 나란히, 무게를 25 kg까지로 묶으면 셋이다
    expect(find(top(box(0, 0, 3000, 600), { dense: 20e-6 }), { kg: 25 }).plan!.pieces.map((p) => p.kg! <= 25 && !p.why.length)).toEqual([true, true]);
    expect(find(top(box(0, 0, 3000, 600), { dense: 20e-6 }), { kg: 13 }).plan!.pieces.length).toBe(3);
  });
  it('받침: 이음이 선 판에서 넣은 만큼 떨어지거나 그 안에 있어야 한다. 뒤판은 이음의 한 끝에만 닿아 받침이 아니다', () => {
    const posts = [box(1200, 0, 1218, 560), box(0, 580, 4000, 598)];
    const t = top(box(0, 0, 4000, 600), { posts: [...posts, box(2000, 0, 2018, 560)] });
    const near = find(t, { near: 50 });
    expect([near.plan!.seams[0]!.post! <= 50, (at(near)![0] as number) >= 1950 && (at(near)![0] as number) <= 2068]).toEqual([true, true]);
    const both = find(t, { near: 80, off: 60 });
    expect([both.plan!.seams[0]!.post! >= 60 - 1e-6 && both.plan!.seams[0]!.post! <= 80 + 1e-6, find(top(box(0, 0, 4000, 600), { posts }), { near: 50 }).blocks]).toEqual([true, ['near', 'sheet']]);
  });
  it('ㄱ자는 귀에서 곧게나 45°로, 결을 따르면 귀를 통째로 두지 않는다. 뾰족한 끝까지가 토막의 길이다', () => {
    // 가로 줄 2400 × 600, 세로 줄 600 × 1500: 앞 변은 안쪽 귀 (600, 600)에서 만난다
    const l = top([[0, 0], [2400, 0], [2400, 600], [600, 600], [600, 2100], [0, 2100]]);
    const s = shape(l);
    expect([s.legs.map((x) => [x.long, x.wide]), s.corners.length]).toEqual([[[1800, 600], [1500, 600]], 1]);
    const size = (x: Seam): number[][] => judge(l, s, RULES, [x])!.pieces.map((p) => p.size.map(Math.round));
    // 첫째 줄은 가로다. 45°는 바깥 귀(0, 0)까지라 두 토막이 모두 줄의 온 길이다
    expect([size({ at: 0, how: 'first' }), size({ at: 0, how: 'last' }), size({ at: 0, how: 'mitre' })]).toEqual([[[2400, 600], [1500, 600]], [[1800, 600], [2100, 600]], [[2400, 600], [2100, 600]]]);
    expect([at(find(l, { corner: 'mitre' })), find(l, { corner: 'butt' }).plan!.seams.length, at(find(l, { grain: 'one', sheets: [{ l: 2440, w: 2200 }] }))]).toEqual([['mitre'], 1, []]);
    expect(find(l, { corner: 'mitre', sheets: [{ l: 2300, w: 1220 }] }).plan!.seams.length).toBe(2);
  });
  it('기둥만큼 따낸 자리는 안쪽 귀가 아니라 피할 자리이고, 앞 변이 크게 끊긴 것은 읽지 않는다', () => {
    const post = top([[0, 0], [4000, 0], [4000, 600], [2300, 600], [2300, 450], [2100, 450], [2100, 600], [0, 600]]);
    const s = shape(post);
    expect([s.corners.length, s.nicks.length, judge(post, s, RULES, [{ leg: 0, s: 2050 }])!.seams[0]!.hole]).toEqual([0, 1, 50]);
    expect(shapeOf(top([[0, 0], [1000, 0], [1000, 400], [2000, 400], [2000, 0], [3000, 0], [3000, 900], [2400, 900], [2400, 1500], [1000, 1500], [1000, 900], [0, 900]]))).toBe('shape');
  });
  it('윗면의 삼각형에서 둘레와 구멍을 읽는다', () => {
    const quad = (a: number[], b: number[], c: number[], d: number[]): number[] => [...a, ...b, ...c, ...a, ...c, ...d];
    const z = 30;
    const p = (x: number, y: number): number[] => [x, y, z];
    // 가운데가 뚫린 네모를 네 조각으로
    const t = [...quad(p(0, 0), p(100, 0), p(70, 30), p(30, 30)), ...quad(p(100, 0), p(100, 100), p(70, 70), p(70, 30)), ...quad(p(100, 100), p(0, 100), p(30, 70), p(70, 70)), ...quad(p(0, 100), p(0, 0), p(30, 30), p(30, 70)), 0, 0, 0, 100, 0, 0, 100, 100, 0];
    expect(topRings(t)!.map((l) => l.map((q) => q.join()).sort())).toEqual([['0,0', '0,100', '100,0', '100,100'], ['30,30', '30,70', '70,30', '70,70']]);
  });
});

describe('627차: 이음에서 자르기', () => {
  /** 앞에 엣지(재질 9)가 있고 밑에 홈이 길게 지나는 판: 단면을 x로 민 것 */
  const plank = (long: number): Side[] => {
    const sec: [number, number][] = [[0, 0], [200, 0], [200, 8], [218, 8], [218, 0], [600, 0], [600, 30], [0, 30]];
    const side = sec.map(([y, z], k): Side => { const [v, w] = sec[(k + 1) % sec.length]!; const l = Math.hypot(v - y, w - z); return { loops: [[[long, y, z], [0, y, z], [0, v, w], [long, v, w]]], m: [0, (w - z) / l, (y - v) / l], from: k }; });
    return [...side, { loops: [sec.map(([y, z]): V3 => [long, y, z])], m: [1, 0, 0], from: 8 }, { loops: [sec.map(([y, z]): V3 => [0, y, z]).reverse()], m: [-1, 0, 0], from: 9 }];
  };
  const axes = [[1, 0, 0], [0, 1, 0]] as const;
  const volume = (l: readonly Side[]): number => l.reduce((s, f) => f.loops.reduce((n, r) => { for (let k = 1; k + 1 < r.length; k++) { const [a, b, c] = [r[0]!, r[k]!, r[k + 1]!]; n += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6; } return n; }, s), 0);
  it('홈이 지나는 판도 그 단면대로 채워 나누고, 부피의 합이 처음과 같다. 이음의 면은 앞변의 엣지가 아니라 판의 재질이다', () => {
    const got = severOf(plank(3000), [[[0, 0, 30], [3000, 0, 30], 0]], [[[1000, 0], [1000, 600]], [[2200, 600], [2200, 0]]], [box(0, 0, 1000, 600), box(1000, 0, 2200, 600), box(2200, 0, 3000, 600)], axes as unknown as [V3, V3]);
    if (got === 'hit') throw new Error('자르지 못함');
    const area = 600 * 30 - 18 * 8;
    expect(got.map((x) => Math.round(volume(x.faces)))).toEqual([1000 * area, 1200 * area, 800 * area]);
    const ends = got[1]!.faces.filter((f) => Math.abs(f.m[0]) > 0.9);
    // 밑면이나 윗면을 따른다: 윗면은 변 6
    expect([ends.map((f) => f.loops[0]!.length), new Set(ends.map((f) => f.from)), got.map((x) => x.edges.filter(([a, b]) => a[1] === 0 && b[1] === 0 && a[2] === 30 && b[2] === 30 && a[0] !== b[0]).map(([a, b]) => Math.abs(a[0] - b[0])))]).toEqual([[8, 8], new Set([6]), [[1000], [1200], [800]]]);
  });
  it('옆면의 구멍이나 따낸 자리에 걸친 이음은 자르지 않는다', () => {
    const slab = plank(1000).map((f, k) => (k === 6 ? { ...f, loops: [f.loops[0]!, [[450, 200, 30], [450, 300, 30], [550, 300, 30], [550, 200, 30]] as V3[]] } : f));
    const cut = (x: number) => severOf(slab, [], [[[x, 0], [x, 600]]], [box(0, 0, x, 600), box(x, 0, 1000, 600)], axes as unknown as [V3, V3]);
    expect([cut(500), cut(300) === 'hit']).toEqual(['hit', false]);
  });
});

describe('627차: 넣은 값의 기억', () => {
  it('고친 칸만 적힌 값이고 나머지는 모형의 단위의 처음 값이다. 새 판이 적은 것은 읽지도 쓰지도 않는다', () => {
    const mem = new Map<string, string>();
    const box_ = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) } as unknown as Storage;
    expect(editTops(box_, false, 'long', (b) => { b.long = 1800; })).toBe(true);
    expect([loadTops(box_, false), loadTops(box_, true).sheets, loadTops(box_, true).long]).toEqual([{ ...freshTops(false), long: 1800, own: ['long'] }, [{ l: 2438.4, w: 1219.2 }], 1800]);
    mem.set(TOP_KEY, JSON.stringify({ v: 2, l: 5 }));
    expect([loadTops(box_, false), editTops(box_, false, 'kg', (b) => { b.kg = 20; }), mem.get(TOP_KEY)]).toEqual([freshTops(false), false, JSON.stringify({ v: 2, l: 5 })]);
    resetTops();
    const kept = [{ id: '0123abcd', seams: [{ leg: 0, s: 1200.5 }, { at: 0, how: 'mitre' as const }], off: false }, { id: '@3', seams: null, off: true }];
    expect([readTops(JSON.parse(JSON.stringify(packTops(kept)))), readTops([['x', 0, 0], ['0123abcd', [[0, 9, 1], [1, 0, 7]], 0]]), lastingTops(kept)]).toEqual([kept, [{ id: '0123abcd', seams: [], off: false }], [kept[0]]]);
  });
});
