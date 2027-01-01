/** 590차: 치수 도면의 치수와 배치(src/app/sizelay.ts · sizeview.ts의 순수한 몫). 답은 지은 가구의 크기에서 바로 낸다 */
import { describe, expect, it } from 'vitest';
import { type Plan, planOf, sheetOf, turnOf } from '../../src/app/sizelay';
import { notesOf, sizeDxf, sizeText } from '../../src/app/sizeview';
import { plainText } from '../../src/app/filetext';
import { outlineDxf } from '../../src/convert/dxf';
import { boxEdges, boxTris, post, run, type Box } from '../sizeents';

const S = 18;
type Part = [size: number[] | null, b: Box, bar?: true];
const part = (b: Box): Part => [[b[3] - b[0], b[4] - b[1], b[5] - b[2]].sort((x, y) => y - x), b];
/** 1000 × 400 × 900: 옆판 둘, 밑과 위, 칸막이(400에서), 왼쪽에 선반 하나(핀에 얹어 1 mm씩 뜸), 뒤판, 문, 둥근 손잡이 */
const CASE: Part[] = ([[0, 0, 0, S, 400, 900], [982, 0, 0, 1000, 400, 900], [S, 0, 0, 982, 400, S], [S, 0, 882, 982, 400, 900], [400, 0, S, 418, 394, 882], [19, 20, 300, 399, 394, 318], [S, 394, S, 982, 400, 882], [1, -20, 1, 999, -2, 899]] as Box[]).map(part);
const spin = (deg: number, l: ArrayLike<number>): Float64Array => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return Float64Array.from(l, (v, k) => (k % 3 === 0 ? c * v - s * l[k + 1]! : k % 3 === 1 ? s * l[k - 1]! + c * v : v));
};
const plan = (parts: readonly Part[], o: { deg?: number; side?: number; align?: boolean; more?: { tris: Float64Array; edges: number[] }[] } = {}): Plan => {
  const { deg = 0, side = 0, align = true, more = [] } = o;
  return run(planOf({
    bodies: [...parts.map(([, b], row) => ({ row, tris: spin(deg, boxTris(b, row)) })), ...more.map((m) => ({ row: -1, tris: spin(deg, m.tris) }))],
    edges: spin(deg, [...parts.flatMap(([, b]) => boxEdges(b)), ...more.flatMap((m) => m.edges)]),
    silent: new Float64Array(0),
    rows: parts.map(([size, , bar]) => ({ size: size!, ...(bar ? { bar } : {}) })),
    side, align,
  }));
};
const n = (v: number): string => sizeText(v, 1);
const spans = (l: Plan['widths']): string[] => l.map((g) => `${g.about ? '≈ ' : ''}${n(g.a)}~${n(g.b)}`).sort();

describe('590차 치수 도면의 치수', () => {
  it('전체 크기와 칸의 안쪽을 판의 면에서 잰다. 돌려 놓아도, 문이 가려도 같다', () => {
    const pull = post([500, -40, 400], 6, 120);
    const all = [0, 33, 90, -128.4].map((deg) => plan(CASE, { deg, more: [pull], side: Math.round(deg / 90) }));
    expect(all.map((p) => p.size.map(n))).toEqual(all.map(() => ['1000', '446', '900']));
    expect(all.map((p) => +p.tilt.toFixed(3))).toEqual([0, 33, 0, -38.4]);
    // 손잡이를 뺀 깊이는 그 축에만 따로
    expect(all.map((p) => p.own.map((x) => x && n(x[1] - x[0])))).toEqual(all.map(() => [null, '420', null]));
    expect(all.map((p) => [spans(p.widths), spans(p.heights)])).toEqual(all.map(() => [['18~400', '418~982'], ['18~300', '18~882', '318~882']]));
    expect(all.map((p) => p.askew)).toEqual([0, 0, 0, 0]);
  });
  it('592차 검토: 45°로 놓은 장은 반올림이 어느 쪽이든, 손잡이를 넣어 셈하든 빼고 셈하든 늘 같은 쪽으로 편다', () => {
    const turned = [45 - 1e-9, 45, 45 + 1e-9, -45 - 1e-9, -45, -45 + 1e-9, 135, 225 + 1e-9].map((deg) => plan(CASE, { deg }));
    expect(turned.map((p) => [+p.tilt.toFixed(3), ...p.size.map(n)].join()).filter((v, i) => v !== (i < 3 || i === 7 ? '45,1000,420,900' : '45,420,1000,900'))).toEqual([]);
  });

  it('바로 놓지 않으면 비스듬히 보이는 부품을 센다', () => {
    const p = plan(CASE, { deg: 33, align: false });
    expect([p.askew, p.widths.length, Math.round(p.size[0])]).toEqual([8, 0, Math.round(1000 * Math.cos((33 * Math.PI) / 180) + 420 * Math.sin((33 * Math.PI) / 180))]);
  });
  it('닿지 않는 서랍은 몸통의 안쪽 폭을 끊지 않고, 떨어진 두 장의 사이도 잰다', () => {
    const drawer: Box[] = [[31, 0, 100, 43, 350, 250], [357, 0, 100, 369, 350, 250], [43, 0, 110, 357, 338, 116]];
    const p = plan([...([[0, 0, 0, S, 400, 700], [382, 0, 0, 400, 400, 700], [S, 0, 0, 382, 400, S], [S, 0, 682, 382, 400, 700], [900, 0, 0, 918, 400, 700], [1282, 0, 0, 1300, 400, 700], [918, 0, 0, 1282, 400, S]] as Box[]).map(part), ...drawer.map(part)]);
    expect([spans(p.widths), spans(p.heights)]).toEqual([['18~382', '400~900', '43~357', '918~1282'], ['18~682']]);
  });
  it('592차: 0.1 mm만 다른 두 장의 칸을 하나로 합쳐 빠뜨리지 않고, 끝수만 다른 칸은 하나로 적는다', () => {
    const cab = (x: number, top: number): Box[] => [[x, 0, 0, x + S, 400, 720], [x + 400, 0, 0, x + 418, 400, 720], [x + S, 0, 0, x + 400, 400, S], [x + S, 0, 507.05, x + 400, 400, 526.1], [x + S, 0, top, x + 400, 400, 720]];
    const two = (a: number, b: number): string[] => spans(plan([...cab(0, a), ...cab(700, b)].map(part)).heights);
    expect([two(701.05, 700.95), two(701.05, 701.0501)]).toEqual([['18~507.05', '526.1~700.95', '526.1~701.05'], ['18~507.05', '526.1~701.05']]);
  });
  it('둥근 다리 사이도 재고, 원의 끝이 아닌 데서 잰 값은 어림이라고 한다', () => {
    const top = part([0, 0, 700, 1200, 600, 730]);
    const legs = (phase: number): Plan => plan([top], { more: [[100, 100], [1100, 100], [100, 500], [1100, 500]].map(([x, y]) => post([x!, y!, 0], 30, 700, 24, phase)) });
    expect([0, 7.5].map((phase) => { const p = legs(phase); return [spans(p.widths), spans(p.heights), p.round]; })).toEqual([
      [['130~1070'], ['0~700'], [false, false, false]],
      [['≈ 129.74~1070.26'], ['0~700'], [false, false, false]],
    ]);
    // 둥근 상판의 끝
    const round = (phase: number): boolean[] => { const { tris, edges } = post([0, 0, 0], 500, 30, 24, phase); return run(planOf({ bodies: [{ row: -1, tris }], edges: Float64Array.from(edges), silent: new Float64Array(0), rows: [], side: 0, align: true })).round; };
    expect([round(0), round(7.5), round(3)]).toEqual([[false, false, false], [true, true, false], [true, true, false]]);
  });
});

describe('590차 치수 도면의 종이', () => {
  const NAMES = ['앞', '위', '옆'] as const;
  it('적은 글마다 그 길이의 치수선이 곁에 있고, 글끼리 겹치지 않고, 종이를 넘지 않는다', () => {
    const p = plan(CASE);
    for (const [w, h] of [[186, 221], [273, 134], [60, 60]] as const) {
      const s = sheetOf(p, [w, h], true, NAMES, n);
      const words = s.words.slice(3);
      const lone = words.filter(({ text, at: [x, y], turned }) => {
        const near = Array.from({ length: s.dims.length / 4 }, (_, i) => s.dims.slice(4 * i, 4 * i + 4)).filter(([a, b, c, d]) => (turned ? Math.abs(a! - c!) + Math.abs(a! - x - 1.9) < 0.02 : Math.abs(b! - d!) + Math.abs(b! - y + 1.9) < 0.02));
        // 두께는 두 화살 사이다
        const [lo, hi] = turned ? [1, 3] : [0, 2];
        const ends = near.map((l) => [l[lo]!, l[hi]!].sort((a, b) => a - b) as [number, number]).sort((a, b) => a[0] - b[0]);
        return ![...ends.map(([a, b]) => b - a), ...ends.slice(1).map(([a], i) => a - ends[i]![1])].some((v) => Math.abs(v * s.scale - Number(text)) < 0.02);
      });
      const lapped = words.filter((a, i) => words.slice(i + 1).some((b) => { const half = (q: typeof a): [number, number] => { const r = 0.3 * q.tall * q.text.length; return q.turned ? [q.tall / 2, r] : [r, q.tall / 2]; }; const [u, v] = [half(a), half(b)]; return Math.abs(a.at[0] - b.at[0]) < u[0] + v[0] && Math.abs(a.at[1] - b.at[1]) < u[1] + v[1]; }));
      // 전체 셋, 칸 다섯, 판 두께 둘(모로 선 것과 누운 것)
      expect([s.size[0] <= w + 1e-9, s.size[1] <= h + 1e-9, lone, lapped, words.length + s.lost + s.unseen]).toEqual([true, true, [], [], 3 + 5 + 2]);
    }
  });
  it('591차: 자리가 없어 적지 못한 칸은 앞에서 본 그림의 어디인지 종이에 적는다', () => {
    const p = plan(CASE);
    const s = sheetOf(p, [45, 40], true, NAMES, n);
    // 지은 칸: 폭 둘(왼쪽 위 · 오른쪽)과 높이 셋(선반 아래 · 위 · 오른쪽)
    const made = ['안쪽 폭 382 mm: 왼쪽 끝에서 18부터 400까지', '안쪽 폭 564 mm: 왼쪽 끝에서 418부터 982까지', '안쪽 높이 282 mm: 맨 아래에서 18부터 300까지', '안쪽 높이 564 mm: 맨 아래에서 318부터 882까지', '안쪽 높이 864 mm: 맨 아래에서 18부터 882까지'];
    const drawn = s.words.slice(3).map((w) => w.text);
    const said = notesOf(p, s, { rows: [] }, true, n, 'mm').map(plainText).filter((x) => x.startsWith('안쪽 '));
    expect(said.length).toBeGreaterThan(1);
    expect([said.length, said.filter((x) => !made.some((m) => x.startsWith(m))), made.filter((m) => { const v = /\d+/.exec(m)![0]; return said.filter((x) => x.startsWith(m)).length + +drawn.includes(v) < 1; })]).toEqual([s.missed.length, [], []]);
    expect(notesOf(p, sheetOf(p, [273, 200], true, NAMES, n), { rows: [] }, true, n, 'mm').map(plainText).some((x) => x.startsWith('안쪽 폭'))).toBe(false);
  });
  it('그림의 이름은 길어도 종이 안에 들고 서로 겹치지 않는다', () => {
    const long = ['View from the front', 'View from above', 'View from the right'] as const;
    const bad = ([[0, 0, 0, 1000, 100, 1950], [0, 0, 0, 90, 90, 1950], [0, 0, 0, 2600, 60, 300]] as Box[]).flatMap((b) => [[186, 221], [273, 134]].flatMap(([w, h]) => {
      const s = sheetOf(plan([part(b)]), [w!, h!], true, long, n);
      const [front, , right] = s.words.slice(0, 3).map(({ at, text, tall }) => [at[0] - 0.29 * tall * text.length, at[0] + 0.29 * tall * text.length]) as [number, number][];
      return front![0] >= 0 && right![1] <= s.size[0] && right![0] > front![1] && s.size[0] <= w! + 1e-9 ? [] : [`${b.slice(3).join('×')} ${w}: ${[...front!, ...right!, s.size[0]].map((v) => v.toFixed(1)).join()}`];
    }));
    expect(bad).toEqual([]);
  });
  it('가려진 선을 끄면 문 뒤의 치수는 적지 않고 그 수를 센다', () => {
    const [on, off] = [true, false].map((hidden) => sheetOf(plan(CASE), [186, 221], hidden, NAMES, n));
    expect([on!.unseen, on!.dashed.length > 0, off!.unseen > 4, off!.dashed.length]).toEqual([0, true, true, 0]);
  });
  it('DXF는 실제 크기이고 가려진 선은 파선인 도면층에, 치수의 글은 한가운데를 맞춘다. 전의 DXF는 그대로다', () => {
    const s = sheetOf(plan(CASE), [186, 221], true, NAMES, n);
    const { loops, texts, size, dash } = sizeDxf(s, 1);
    const reach = (layer: string, k: number): number => { const v = loops.filter((l) => l.layer === layer).flatMap((l) => l.segs.flatMap((x) => (x.kind === 'line' ? [x.a[k]!, x.b[k]!] : []))); return v.reduce((a, b) => Math.max(a, b)) - v.reduce((a, b) => Math.min(a, b)); };
    const gap = 13 * s.scale;
    expect([reach('VISIBLE', 0), texts.some((t) => t.text === '1000' && t.h === 2.6 * s.scale)]).toEqual([expect.closeTo(1000 + 420 + gap, 3), true]);
    const text = outlineDxf([{ layer: 'HIDDEN', segs: [{ kind: 'line', a: [0, 0], b: [10, 0] }] }], size, 'mm', [{ at: [5, 5], h: 2, text: '1000', mid: true, turned: true }]).replace(/\r\n/g, '\n');
    expect([/ 2\nHIDDEN\n 70\n0\n  3\nHidden[^\n]*\n 72\n65\n 73\n2\n/.test(text), / 2\nHIDDEN\n 70\n0\n 62\n8\n  6\nHIDDEN\n/.test(text), /  1\n1000\n 50\n90.0\n  7\nLABEL\n 72\n1\n 11\n5.0\n 21\n5.0\n 31\n0.0\n100\nAcDbText\n 73\n2\n/.test(text), dash > 0]).toEqual([true, true, true, true]);
    const plain = outlineDxf([{ layer: 'OUTLINE', segs: [{ kind: 'line', a: [0, 0], b: [10, 0] }] }], [10, 10], 'mm', [{ at: [5, 5], h: 2, text: 'a' }]);
    expect([plain.includes('HIDDEN'), /LTYPE\r\n  5\r\n\w+\r\n330\r\n0\r\n100\r\nAcDbSymbolTable\r\n 70\r\n3\r\n/.test(plain)]).toEqual([false, true]);
  });
  it('길이의 글: 32비트 파일의 끝수는 버리고 19.05는 줄이지 않는다', () => {
    expect([763.99, 764.004, 19.05, 0.4, 12.7].map((v) => sizeText(v, 1)).concat([19.05, 762.0004, 380.95].map((v) => sizeText(v, 25.4)))).toEqual(['764', '764', '19.05', '0.4', '12.7', '0.75', '30', '14.998']);
  });
  it('616차: 가구마다의 폭을 아래와 위에 한 줄로 이어 적는다. 뒤에 가린 가구는 다음 줄이고, 좁아서 적지 못한 것은 그 수를 센다', () => {
    const box = (x0: number, x1: number, z0: number, z1: number, y0 = 0): Part => part([x0, y0, z0, x1, y0 + 400, z1]);
    // 아래장 600 · 300 · 40(좁은 것), 위장 450 둘, 앞에 떨어진 섬 500
    const parts = [box(0, 600, 0, 800), box(600, 900, 0, 800), box(900, 940, 0, 800), box(0, 450, 1400, 2000), box(450, 900, 1400, 2000), box(200, 700, 0, 800, -1500)];
    const own = run(planOf({ bodies: parts.map(([, b], row) => ({ row, tris: boxTris(b, row), part: row })), edges: Float64Array.from(parts.flatMap(([, b]) => boxEdges(b))), silent: new Float64Array(0), rows: parts.map(([size]) => ({ size: size! })), side: 0, align: true, unit: (i) => i + 1 }));
    expect([own.units!.low.map((l) => l.map(([a, b]) => b - a)), own.units!.high.map((l) => l.map(([a, b]) => b - a))]).toEqual([[[500], [600, 300, 40]], [[450, 450]]]);
    const s = sheetOf(own, [190, 200], false, ['앞', '위', '오른쪽'], n);
    // 아래의 두 줄(섬 · 벽의 장)과 위의 한 줄. 40은 줄에 적지 못하고 센다
    const at = (lo: number, hi: number): string[] => s.words.filter((w) => w.at[1] > lo && w.at[1] < hi).map((w) => w.text);
    expect([at(10, 14), at(16, 20).includes('500'), at(97, 102), s.narrow]).toEqual([['600', '300'], true, ['450', '450'], 1]);
    // 하나뿐이면 전체의 폭과 같아 따로 적지 않는다
    expect(run(planOf({ bodies: [{ row: 0, tris: boxTris(parts[0]![1], 0), part: 0 }], edges: Float64Array.from(boxEdges(parts[0]![1])), silent: new Float64Array(0), rows: [{ size: parts[0]![0]! }], side: 0, align: true, unit: () => 1 })).units).toBeUndefined();
  });
  it('633차: 끝을 0.6° 비스듬히 자른 상판이 들어도 가구가 놓인 각은 나란한 면들의 것이다', () => {
    // 오른쪽 끝의 두 귀가 6 mm 어긋난 상판(2450 × 580 × 30). 전에는 그 좁은 끝면까지 평균에 들어 각이 0.002° 끌려갔고, 3 m 떨어진 상판의 변이 벽에서 0.1 mm 떨어져 보여 벽에 맞추지 않았다
    const top = boxTris([0, 0, 900, 2450, 580, 930], 0).map((v, k, l) => (k % 3 === 0 && v > 2000 && l[k + 1]! < 1 ? 2444 : v));
    const turns = [0, 23.7, -7].map((deg) => turnOf([...CASE.map(([, b], row) => ({ row, tris: spin(deg, boxTris(b, row)) })), { row: 20, tris: spin(deg, top) }]) - deg);
    expect(turns.every((v) => Math.abs(v) < 1e-9)).toBe(true);
    // 반을 넘는 각이 없으면 모두의 평균이다: 같은 벽 둘이 0°와 0.3°
    const wall = (deg: number): { row: number; tris: Float64Array } => ({ row: 0, tris: spin(deg, boxTris([0, 0, 0, 1000, 1, 900], 0)) });
    expect(turnOf([wall(0), wall(0.3)])).toBeCloseTo(0.15, 2);
  });
});
