/**
 * 600차: 장면을 종이의 선으로(src/app/sheetscene.ts), 쪽에 놓기(sheetlay.ts), 고른 것의 기억(sheetstore.ts), 실제 크기의 DXF(sheetsview.ts sheetDxf)
 * 답은 손으로 낸 것이다. 무작위 장면 수백 개를 광선과 카메라의 식으로 견준 것은 README가 말한다. 화면은 tests/app/sheetsview600.test.ts
 */
import { describe, expect, it } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { alongParts, leadFinder, runsAlong } from '../../src/app/sheetdims';
import { sheetsOf, slotsOf } from '../../src/app/sheetlay';
import { cutsOf, drawScene, fitScene, gatherScene, type Lines, noScale, posed, seenOf, standardOf, subjectOf, visibleParts } from '../../src/app/sheetscene';
import { loadSheets, resetSheets, saveSheets, SHEETS_KEY } from '../../src/app/sheetstore';
import { sheetDxf } from '../../src/app/sheetsview';
import { shapeOf, sightOf } from '../../src/convert/hide';
import { skpToScene } from '../../src/index';
import { EYE, sheetFile } from '../sheetents';

const run = <T,>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
const NOW = { target: [0, 0, 0], distance: 1000, yaw: 0, pitch: 0, projection: 'perspective', fovY: 0.6 } as Parameters<typeof subjectOf>[2];
const doc = (pages = true): SkpDoc => createDoc('a.skp', 1, { scene: skpToScene(sheetFile(pages), { name: 'a.skp', outline: true, extras: true, smooth: true }) } as never);
const D = doc();
const SIZE = [260, 150] as const;
const draw = (k: number, want: number | null = null, d = D, size: readonly [number, number] = SIZE) => {
  const s = subjectOf(d, d.pages[k]!, NOW);
  const own = posed(d, s);
  const parts = visibleParts(own);
  const cuts = cutsOf(s, []);
  const fit = fitScene(s, run(seenOf(own, parts, cuts, s.camera)), size, want, 1);
  return { fit, own, out: run(drawScene(own, run(gatherScene(own, parts, cuts, fit.camera, true)), cuts, fit, size, d.scene.bounds!, false)) };
};
/** 선분마다 [작은 x, 작은 y, 큰 x, 큰 y]를 처음 것에서 잰 실제 길이로 */
const boxes = (l: readonly number[], scale: number, [ox, oy]: readonly number[]): string[] =>
  Array.from({ length: l.length / 4 }, (_, i) => { const [a, b, c, e] = l.slice(4 * i, 4 * i + 4).map((v, j) => Math.round((v - (j % 2 ? oy! : ox!)) * scale)) as [number, number, number, number]; return [Math.min(a, c), Math.min(b, e), Math.max(a, c), Math.max(b, e)].join(' '); }).sort();
const corner = (l: readonly number[]): number[] => [0, 1].map((k) => l.filter((_, i) => i % 2 === k).reduce((a, b) => Math.min(a, b)));

describe('600차: 장면의 선', () => {
  it('정면도: 보이는 모서리만, 모형 밖의 치수와 글까지 드는 축척으로 놓는다', () => {
    const { fit, own, out } = draw(0);
    // 치수 100 아래와 글 300 오른쪽까지 높이 800, 폭 800쯤: 1:5에는 들지 않고 1:10에 든다
    expect([fit.scale, fit.better, own.hiddenTags.has('벽'), D.hiddenTags.size]).toEqual([10, null, true, 0]);
    // 문(0 ~ 290)의 네 변과 그 옆으로 보이는 상자의 세 변. 문 뒤의 세로 변은 없다
    expect(boxes(out.solid, 10, corner(out.solid))).toEqual(['0 0 0 700', '0 0 600 0', '0 700 600 700', '290 0 290 700', '600 0 600 700']);
    expect([out.cut, out.words.filter((w) => w.it.kind !== 'section').map((w) => w.it.text), out.marks.length > 2]).toEqual([[], ['600 mm', '합판\n18T'], true]);
    const word = out.words.find((w) => w.it.kind === 'text')!.at;
    expect(word.box.x + word.box.w).toBeLessThanOrEqual((SIZE[0] * 16) / 3);
    // 글 자리에서 치수선이 끊긴다: 두 토막이 글의 폭만큼 떨어져 있다
    const [x0, y0] = corner(out.solid);
    const level = boxes(out.notes, 10, [x0!, y0!]).filter((s) => / -100 \S+ -100$/.test(s));
    expect(level.map((s) => s.split(' ').map(Number))).toEqual([[0, -100, expect.any(Number), -100], [expect.any(Number), -100, 600, -100]]);
    expect(draw(0, 2).fit).toMatchObject({ scale: 2, better: 10 });
  });
  it('단면이 켜진 장면은 자른 자리를 따로 내고, 자른 속은 막힌 것으로 본다', () => {
    const { fit, out } = draw(1);
    // 왼쪽에서 보므로 남는 것은 x > 200. 문(20)과 상자(300)를 자른 네모 둘이고 이어진 위아래 변은 하나다. 앞(−y)이 오른쪽이다. 높이 700은 1:5면 140이라 150 안에 든다
    expect([fit.scale, boxes(out.cut, fit.scale!, corner(out.cut))]).toEqual([5, ['0 0 0 700', '0 0 320 0', '0 700 320 700', '300 0 300 700', '320 0 320 700']]);
    expect(out.solid).toEqual([]);
  });
  it('보는 방향으로 놓인 치수는 글도 선도 끝 표시도 없고 그 자리를 남기지 않는다. 원근과 비스듬한 치수는 그대로 둔다', () => {
    const texts = (l: Lines): string[] => l.words.filter((w) => w.it.kind !== 'section').map((w) => w.it.text);
    // 길이 방향(x)으로 본 단면: 600 치수가 점으로 보인다. 글 하나는 잘린 면 뒤에 붙어 있어 가려진다. 아래로 100 나간 치수가 없으니 그림이 종이 가운데(75)에 놓인다.
    // 남은 선은 단면 기호의 세로 변 둘(종이의 아래 끝에서 위 끝까지)이다. 보조선이면 상자의 바닥(5)에서 시작한다
    const { fit, out } = draw(1);
    const ys = out.cut.filter((_, i) => i % 2);
    expect([texts(out), fit.along, out.marks, [...new Set(out.notes.filter((_, i) => i % 2).map(Math.round))].sort((a, b) => a - b), ys.reduce((a, b) => Math.min(a, b)) + ys.reduce((a, b) => Math.max(a, b))]).toEqual([[], 1, [], [0, 150], expect.closeTo(150, 3)]);
    // 정면도와 원근에서는 그대로다
    for (const k of [0, 2]) expect([draw(k).fit.along, texts(draw(k).out)]).toEqual([0, ['600 mm', '합판\n18T']]);
    // 문턱은 잰 길이의 2 %다. 길이가 없으면 방향도 없다
    expect([[0.019, 1, 0], [0, -1, 0.021], [0, 0, 0]].map((v) => runsAlong(v, [0, 1, 0]))).toEqual([true, false, false]);
  });
  it('잇달아 놓인 치수에서 보는 방향의 것만 그 보조선 · 이음선 · 끝 표시와 함께 가려낸다', () => {
    // y로 잰 반지름(글까지 잇는 선), 그 글에서 시작하는 x 치수(보조선 없음), 띄운 y 치수(보조선 둘), 그 끝에서 시작하는 z 치수
    const lines = [[0, 0, 0, 0, 50, 0], [0, 50, 0, 20, 80, 0], [20, 80, 0, 120, 80, 0], [30, 0, 0, 30, 90, 0], [0, 0, 0, 30, 0, 0], [0, 90, 0, 30, 90, 0], [30, 90, 0, 30, 90, 40]];
    const marks = [[0, 50, 0, 0, 1, 0, 3, 50], [20, 80, 0, -1, 0, 0, 3, 100], [120, 80, 0, 1, 0, 0, 3, 100], [30, 0, 0, 1, 0, 0, 5, 90], [30, 90, 0, 1, 0, 0, 5, 90], [30, 0, 0, 0, -1, 0, 3, 90], [30, 90, 0, 0, 1, 0, 3, 90], [30, 90, 0, 0, 0, -1, 3, 40], [30, 90, 40, 0, 0, 1, 3, 40]];
    const m = { geom: Float64Array.from(marks.flatMap((v) => [...v.slice(0, 6), 0, 0, 1])), kind: Uint8Array.from(marks, (v) => v[6]!), span: Float64Array.from(marks, (v) => v[7]!), node: new Int32Array(marks.length) };
    const got = alongParts({ positions: Float32Array.from(lines.flat()) }, m as never, [0, 1, 0], leadFinder([{ kind: 'radial', text: '', value: 50, textPoint: [20, 80, 0], direction: [0, 1, 0] } as never]));
    expect([[...got.lines], [...got.marks]]).toEqual([[0, 1, 3, 4, 5], [0, 3, 4, 5, 6]]);
  });
  it('원근은 축척이 없고 꼭짓점이 카메라의 식대로 놓인다', () => {
    const { fit, out } = draw(2);
    const back = [EYE[0] - 300, EYE[1] - 100, EYE[2] - 300];
    const l = Math.hypot(...back);
    const n = back.map((v) => v / l);
    const flat = Math.hypot(n[0]!, n[1]!);
    const [r, u] = [[-n[1]! / flat, n[0]! / flat, 0], [(-n[2]! * n[0]!) / flat, (-n[2]! * n[1]!) / flat, flat]];
    const place = (p: number[]): number[] => { const v = p.map((x, k) => x - EYE[k]!); const dot = (a: readonly number[]): number => a.reduce((s, x, k) => s + x * v[k]!, 0); const k = SIZE[1] / 2 / Math.tan(Math.PI / 9) / -dot(n); return [SIZE[0] / 2 + k * dot(r), SIZE[1] / 2 + k * dot(u)]; };
    const ends = Array.from({ length: out.solid.length / 2 }, (_, i) => out.solid.slice(2 * i, 2 * i + 2));
    const near = ([x, y]: number[]): boolean => ends.some((e) => Math.hypot(e[0]! - x!, e[1]! - y!) < 0.03);
    // 보이는 귀와, 상자에 가려 보이지 않는 귀
    expect([fit.scale, [[600, 0, 0], [600, 0, 700], [600, 300, 700], [0, -20, 700], [290, -20, 0], [1100, 350, 1400]].map((p) => near(place(p))), near(place([0, 300, 0]))]).toEqual([null, [true, true, true, true, true, true], false]);
  });
  it('모형 한쪽을 크게 본 장면은 그 데를, 장면이 없으면 표준 보기를 낸다', () => {
    const { fit, out } = draw(3);
    // 틀 320 × 200, 세로는 모형의 끝(700)까지: 종이 밖은 자른다
    expect([fit.scale, out.solid.every((v, i) => v > -1e-6 && v < SIZE[i % 2]! + 1e-6)]).toEqual([2, true]);
    const d = doc(false);
    // 위에서 보면 글이 붙는 점은 상자의 앞면, 곧 윗면의 테두리에 놓인다: 가린 것으로 보지 않는다
    const s = standardOf('top', d.scene.bounds!, NOW);
    const own = posed(d, s);
    const view = fitScene(s, null, SIZE, null, 1);
    const { words } = run(drawScene(own, run(gatherScene(own, visibleParts(own), [], view.camera, true)), [], view, SIZE, d.scene.bounds!, false));
    expect(words.some((w) => w.it.kind === 'text')).toBe(true);
    const [top, iso] = (['top', 'seIso'] as const).map((k) => standardOf(k, d.scene.bounds!, NOW));
    expect([d.pages.length, noScale(top!.camera), noScale(iso!.camera), noScale(subjectOf(D, D.pages[2]!, NOW).camera)]).toEqual([0, null, 'skew', 'persp']);
  });
  it('가려진 점: 한 면을 나눈 금 아래의 점은 가려지고, 면의 테두리에 놓인 점은 가려지지 않는다', () => {
    // 100 × 100의 면을 대각선으로 나눈 것(z = 10)
    const square = Float64Array.from([0, 0, 10, 100, 0, 10, 100, 100, 10, 0, 0, 10, 100, 100, 10, 0, 100, 10]);
    const sight = run(sightOf(run(shapeOf([square], new Float64Array(0))), [[1, 0, 0], [0, 1, 0], [0, 0, 1]]));
    expect([[50, 50, 0], [30, 70, 0], [50, 50, 10], [50, 50, 20], [0, 50, 0], [100, 100, 0], [150, 50, 0]].map((p) => sight.covered(p as [number, number, number]))).toEqual([true, true, false, false, false, false, false]);
  });
  it('DXF는 실제 크기이고 도면층을 가른다. 세로로 놓은 글은 돌린다', () => {
    const l: Lines = { size: [100, 50], solid: [0, 0, 10, 0], cut: [0, 0, 0, 5], notes: [1, 1, 2, 2], marks: [{ kind: 2, x: 16, y: 16, dx: 1, dy: 0, nx: 0, ny: 1, size: 16 }, { kind: 4, x: 0, y: 0, dx: 1, dy: 0, nx: 0, ny: 1, size: 9 }], words: [{ it: { text: 'a\nb' } as never, at: { x: 0, y: 0, angle: -90, px: 16, align: 'center', item: 0, crowded: false, box: { x: 48, y: 16, w: 32, h: 160 } } }] };
    const { loops, texts, size } = sheetDxf(l, 20);
    expect([size, loops.map((x) => x.layer), loops[0]!.segs[0], loops[3]!.segs[0]]).toEqual([[2000, 1000], ['VISIBLE', 'SECTION', 'DIM', 'DIM', 'DIM', 'DIM'], { kind: 'line', a: [0, 0], b: [200, 0] }, { kind: 'circle', c: [60, 940], r: 15 }]);
    // 상자의 가운데는 (12, 18) mm. 두 줄은 왼쪽에서 오른쪽으로 놓인다
    expect(texts.map((t) => [t.text, t.angle, t.at.map((v) => Math.round(v)), t.h])).toEqual([['a', 90, [204, 640], 45], ['b', 90, [276, 640], 45]]);
  });
});

describe('600차: 쪽과 기억', () => {
  it('방향이 같은 그림끼리 한 장에 놓고, 자리는 쪽 안에 겹치지 않게 든다', () => {
    const rows = ['l', 'l', 'l', 'p', 'l'].map((turn, i) => ({ turn: turn as 'l' | 'p', i }));
    expect([1, 2, 4].map((n) => sheetsOf(rows, n as 1).map((s) => s.own.map((r) => r.i).join('')))).toEqual([['0', '1', '2', '3', '4'], ['01', '2', '3', '4'], ['012', '3', '4']]);
    const [a, b] = [slotsOf('a4', 'l', 2), slotsOf('a4', 'p', 2)];
    expect([a.map((s) => [s.x, s.y]), b.map((s) => [s.x, s.y]), a[0]!.size, slotsOf('a3', 'l', 4)[3]!.size]).toEqual([[[4, 4], [138.5, 4]], [[4, 4], [4, 129]], [130.5, 150], [192, 112]]);
  });
  it('종이와 작성자는 어디서나, 장면마다의 것은 같은 이름의 파일에서 이어 쓴다', () => {
    const map = new Map<string, string>();
    const storage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) } as unknown as Storage;
    const row = { mark: '0123abcd', on: false, title: '주방 평면', scale: '1:15', kind: 'shade', turn: 'p' } as const;
    resetSheets();
    expect(saveSheets(storage, '집.skp', { paper: 'a3', per: 2, who: '홍', bare: true, job: '101호', rows: [row] }, 5)).toBe(true);
    const all = map.get(SHEETS_KEY)!;
    expect([all.includes('집.skp'), loadSheets(storage, '집.skp', new Set(['0123abcd']))]).toEqual([false, { paper: 'a3', per: 2, who: '홍', bare: true, job: '101호', rows: [row] }]);
    // 이름이 같아도 겹치는 장면이 없으면 다른 파일이다
    expect(['집.skp', '다른.skp'].map((n) => { const k = loadSheets(storage, n, new Set(['ffffffff'])); return [k.who, k.job, k.rows]; })).toEqual([['홍', '', []], ['홍', '', []]]);
    const newer = JSON.stringify({ v: 2, who: '새' });
    map.set(SHEETS_KEY, newer);
    expect([saveSheets(storage, '집.skp', { who: '', bare: false, job: '', rows: [] }), map.get(SHEETS_KEY), loadSheets(storage, 'b.skp', new Set()).who]).toEqual([false, newer, '']);
    map.set(SHEETS_KEY, JSON.stringify({ v: 1, paper: 'b5', per: 3, who: 7, files: { x: 1 } }));
    resetSheets();
    expect(loadSheets(storage, 'b.skp', new Set())).toEqual({ who: '', bare: false, job: '', rows: [] });
  });
});
