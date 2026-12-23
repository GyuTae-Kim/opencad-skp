/**
 * 575차: 엣지 테이프의 두께를 뺀 재단 윤곽(src/convert/trims.ts) — 넓이와 크기를 식으로 아는 판과, 붙은 변까지의 거리로 보는 무작위 판(tests/trimments.ts — 큰 수는 따로 한 번 견주었다: README).
 */
import { describe, expect, it } from 'vitest';
import type { PlateList, PlateLoop, PlateRow } from '../../src/app/protocol';
import type { Seg } from '../../src/convert/dxf';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { type Trimmed, trimLoops, trimRow, within } from '../../src/convert/trims';
import { skpToScene } from '../../src/index';
import { bigIn } from '../bigsize';
import { I, type P2, rect, spin, T } from '../plateents';
import { carvedPanel, type Paint, type Panel, panelEnts, rimDiff } from '../riments';
import { trimCase, trimDiff } from '../trimments';
import { type Ents, mfcOf, type Model, type V, vffOf } from '../twowriters';
import { scene } from '../versusents';

/** 재질 a…e의 테이프 두께(mm). 0번은 넓은 면의 재질 */
const THICK = new Map([['a', 1], ['b', 2], ['c', 3], ['d', 0.5]]);
const MATS = { materials: ['판', 'a', 'b', 'c', 'd', 'e'].map((name) => ({ name, rgb: [180, 150, 100] as V })) };
const read = (m: Model, bytes = vffOf(m)): { rows: PlateRow[]; shapes: PlateLoop[][]; unit: string } => {
  const s = skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0} {1}', guess: false } });
  return { rows: (r.plates as PlateList).rows, shapes: r.shapes!, unit: (r.plates as PlateList).unit! };
};
/** 식으로 아는 넓이: 고리를 따라 ½∮(x dy − y dx). 호는 반시계로 적혀 있으므로 앞 토막에 이어지는 쪽으로 돈다 */
function area(segs: readonly Seg[]): number {
  const tips = (s: Seg): [P2, P2] => (s.kind === 'arc' ? ([s.from, s.to].map((t): P2 => [s.c[0] + s.r * Math.cos(t), s.c[1] + s.r * Math.sin(t)]) as [P2, P2]) : s.kind === 'line' ? [s.a, s.b] : [s.c, s.c]);
  if (segs[0]!.kind === 'circle') return Math.PI * segs[0]!.r ** 2;
  const start = segs.findIndex((s) => s.kind === 'line');
  let sum = 0;
  let end = tips(segs[start]!)[0];
  for (let k = 0; k < segs.length; k++) {
    const s = segs[(start + k) % segs.length]!;
    const [p, q] = tips(s);
    const back = Math.hypot(p[0] - end[0], p[1] - end[1]) > Math.hypot(q[0] - end[0], q[1] - end[1]);
    const [a, b] = back ? [q, p] : [p, q];
    expect(Math.hypot(a[0] - end[0], a[1] - end[1])).toBeLessThan(0.001);
    sum += (a[0] * b[1] - b[0] * a[1]) / 2;
    if (s.kind === 'arc') {
      const t = (((s.to - s.from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      sum += ((back ? -1 : 1) * s.r ** 2 * (t - Math.sin(t))) / 2;
    }
    end = b;
  }
  return Math.abs(sum);
}
const cut = (at: { rows: PlateRow[]; shapes: PlateLoop[][] }, k = 0, thick: ReadonlyMap<string, number> = THICK): Trimmed | string | null => trimRow(at.rows[k]!.rims, at.shapes[k]!, thick, 1e4);
/** 크기(긴 쪽 × 짧은 쪽)와 고리마다의 넓이 */
const says = (got: Trimmed | string | null): unknown => {
  if (!got || typeof got === 'string') return got;
  const [x0, y0, x1, y1] = got.box;
  return { size: [x1 - x0, y1 - y0].map((v) => +v.toFixed(2)), area: got.loops.map((l) => +area(l.segs).toFixed(0)) };
};
const paint = (...l: (number | undefined)[]): Paint[] => l.map((out) => ({ out }));
/** 변마다의 재질(0…5, 없으면 칠하지 않음)로 세운 판 */
const panel = (outline: P2[], mats: readonly (number | undefined)[], o: Partial<Panel> = {}): Ents => panelEnts({ outline, levels: [{ z: 0 }, { z: 18 }], paint: mats.map((m) => paint(m)), top: { out: 0 }, bottom: { out: 0 }, ...o });
const of = (e: Ents, at: number[] = T(spin(30), 40, 90)): Trimmed | string | null => cut(read(scene([['가', e, at]], MATS)));
const [A, B, C, D, E] = [1, 2, 3, 4, 5];
const none = undefined;

describe('575차 재단 윤곽 — 넓이와 크기를 식으로 아는 판', () => {
  it('네모난 판: 붙은 변마다 그 두께만큼. 두께를 넣지 않은 재질과 안 붙은 변은 그대로다', () => {
    expect(says(of(panel(rect(1200, 400), [A, B, C, D])))).toEqual({ size: [1200 - 2.5, 400 - 4], area: [Math.round(1197.5 * 396)] });
    expect(says(of(panel(rect(1200, 400), [A, none, E, none])))).toEqual({ size: [1200, 399], area: [1200 * 399] });
    expect(of(panel(rect(1200, 400), [E, none, E, none]))).toBeNull();
    // 인치 모형: 두께도 파일의 단위로
    const inch = read(scene([['가', panel(rect(1200, 400), [A, B, C, D]), T(I)]], MATS, 0));
    const got = trimRow(inch.rows[0]!.rims, inch.shapes[0]!, new Map([...THICK].map(([k, v]) => [k, v / 25.4])), 1e5) as Trimmed;
    expect([inch.unit, ...[got.box[2] - got.box[0], got.box[3] - got.box[1]].map((v) => (v * 25.4).toFixed(2))]).toEqual(['in', '1197.50', '396.00']);
  });
  it('ㄴ자로 꺾인 판: 오목한 모퉁이에서는 옆 변이 길어진다. 비스듬한 변은 직각으로 잰 두께다', () => {
    const el: P2[] = [[0, 0], [900, 0], [900, 200], [300, 200], [300, 500], [0, 500]];
    // 아래 a, 오른쪽 b, 턱 c, 안쪽 세로 d, 위 a, 왼쪽 b → 꼭짓점이 저마다의 줄로 옮겨진 두 네모
    const [x0, x1, x2, y0, y1, y2] = [2, 300 - 0.5, 900 - 2, 1, 200 - 3, 500 - 1];
    expect(says(of(panel(el, [A, B, C, D, A, B])))).toEqual({ size: [x2 - x0, y2 - y0], area: [Math.round((x2 - x0) * (y1 - y0) + (x1 - x0) * (y2 - y1))] });
    // 턱만: 안쪽 세로 변은 3만큼 길어진다
    expect(says(of(panel(el, [none, none, C, none, none, none])))).toEqual({ size: [900, 500], area: [900 * 200 + 300 * 300 - 600 * 3] });
    // 45° 모서리: 빗변이 짧아지고(두께마다 달리) 넓이는 두 줄의 식
    const [l, w, c, t] = [800, 300, 100, 3];
    const skew: P2[] = [[0, 0], [l, 0], [l, w - c], [l - c, w], [0, w]];
    // 빗변만 붙임: x + y = l + w − c 인 줄이 3√2 안으로
    const k = c + t * Math.SQRT2;
    expect(says(of(panel(skew, [none, none, C, none, none])))).toEqual({ size: [l, w], area: [Math.round(l * w - (k * k) / 2)] });
  });
  it('모깎은 모서리와 둥근 끝: 볼록한 호는 반지름이 줄고 오목한 호는 는다. 매끄럽게 이어진 데서 끝나면 셈하지 않는다', () => {
    const round = (r: number, mats: readonly (number | undefined)[]): Ents => {
      const [l, w, n] = [800, 300, 6];
      const [outline, arcs, m]: [P2[], NonNullable<Panel['arcs']>, (number | undefined)[]] = [[], [], []];
      ([[l - r, r, -90], [l - r, w - r, 0], [r, w - r, 90], [r, r, 180]] as const).forEach(([x, y, from], id) => {
        for (let k = 0; k <= n; k++) {
          const t = ((from + (90 * k) / n) * Math.PI) / 180;
          if (k < n) arcs[outline.length] = { id, c: [x, y] };
          m.push(k < n ? mats[2 * id] : mats[2 * id + 1]);
          outline.push([x + r * Math.cos(t), y + r * Math.sin(t)]);
        }
      });
      return panel(outline, m, { arcs: Array.from(outline, (_, i) => arcs[i]) });
    };
    const all = (m: number): number[] => Array<number>(8).fill(m);
    const want = (r: number, t: number): unknown => ({ size: [800 - 2 * t, 300 - 2 * t], area: [Math.round((800 - 2 * t) * (300 - 2 * t) - (4 - Math.PI) * (r - t) ** 2)] });
    expect([says(of(round(20, all(B)))), says(of(round(2, all(B)))), of(round(1, all(B)))]).toEqual([want(20, 2), want(2, 2), 'round']);
    // 한쪽 변만, 또는 호와 변의 두께가 다르다
    expect([of(round(20, [none, A, none, none, none, none, none, none])), of(round(20, [A, B, A, B, A, B, A, B]))]).toEqual(['smooth', 'smooth']);
    // 아래 변을 반지름 40으로 오목하게 판 것: 그 호만 3을 붙이면 반지름이 43인 활꼴
    const cove: P2[] = [[0, 0], ...Array.from({ length: 13 }, (_, k): P2 => [140 - 40 * Math.cos((k * Math.PI) / 12), 40 * Math.sin((k * Math.PI) / 12)]), [800, 0], [800, 300], [0, 300]];
    const got = of(panel(cove, cove.map((_, i) => (i >= 1 && i <= 12 ? C : none)), { arcs: cove.map((_, i) => (i >= 1 && i <= 12 ? { id: 0, c: [140, 0] as P2 } : undefined)) }));
    expect(says(got)).toEqual({ size: [800, 300], area: [Math.round(800 * 300 - (Math.PI * 43 ** 2) / 2)] });
  });
  it('네모난 관통 구멍은 테이프의 두께만큼 커지고, 끝까지 판 홈은 재단 윤곽에서 멈춘다', () => {
    const hole = (mats: (number | undefined)[]): Panel['holes'] => [{ pts: [[200, 100], [200, 200], [400, 200], [400, 100]], paint: mats.map((out) => ({ out })) }];
    const both = says(of(panel(rect(800, 300), [A, none, none, none], { holes: hole([B, C, none, none]) }))) as { size: number[]; area: number[] };
    expect([both.size, both.area.sort((a, b) => a - b)]).toEqual([[800, 299], [202 * 103, 800 * 299]]);
    // 위에서 아래까지(폭 전체) 판 홈: 아래 변에만 a를 붙였다
    const at = read(scene([['가', carvedPanel([800, 300, 18], [[100, 0, 10, 120, 300, 18]], (axis, v) => ({ out: axis === 2 ? 0 : axis === 1 && v === 0 ? A : none })).ents, T(I)]], MATS));
    const got = cut(at) as Trimmed;
    const sizes = at.shapes[0]!.map((l, i) => [l.layer.replace(/_.*/, ''), +area(l.segs).toFixed(0), +area(got.loops[i]!.segs).toFixed(0)]).sort();
    expect(sizes).toEqual([['OUTLINE', 240000, 800 * 299], ['POCKET', 20 * 300, 20 * 299]]);
  });
  it('들일 수 없는 모양은 지어내지 않고 까닭을 말한다', () => {
    const half: P2[] = [[0, 0], [300, 0], [800, 0], [800, 300], [0, 300]];
    const el: P2[] = [[0, 0], [900, 0], [900, 200], [300, 200], [300, 500], [0, 500]];
    const thick = new Map([['a', 30], ['b', 60]]);
    const with30 = (e: Ents): unknown => cut(read(scene([['가', e, T(I)]], MATS)), 0, thick);
    const levels = [{ z: 0 }, { z: 9 }, { z: 18 }];
    expect([
      // 변의 일부에만, 한 변에 두께가 다른 둘
      of(panel(half, [A, none, none, none, none])), of(panel(half, [A, B, none, none, none])),
      // 옆면 두께의 절반에만
      of(panelEnts({ outline: rect(800, 300), levels, paint: [paint(A, none), paint(none, none), paint(none, none), paint(none, none)], top: { out: 0 }, bottom: { out: 0 } })),
      // 연귀로 깎은 변
      of(panel(rect(800, 300), [A, none, none, none], { levels: [{ z: 0, in: [18, 0, 0, 0] }, { z: 18 }] })),
      // 모서리를 5만큼 딴 짧은 변이 30짜리 테이프에 사라진다
      with30(panel([[0, 0], [800, 0], [800, 295], [795, 300], [0, 300]], [none, A, none, A, none])),
      // 구멍의 테이프가 바깥 변을 넘는다
      with30(panel(rect(800, 300), [none, none, none, none], { holes: [{ pts: [[200, 20], [200, 100], [400, 100], [400, 20]], paint: paint(A, A, A, A) }] })),
      // 두께를 읽을 수 없다
      cut(read(scene([['가', panel(el, [A, none, none, none, none, none]), T(I)]], MATS)), 0, new Map([['a', NaN]])),
    ]).toEqual(['some', 'some', 'thin', 'slant', 'short', 'cross', 'text']);
    // 한 변의 두 면에 두께가 같은 다른 재질: 테이프는 같으므로 셈한다
    expect(says(cut(read(scene([['가', panel(half, [A, E, none, none, none]), T(I)]], MATS)), 0, new Map([['a', 2], ['e', 2]])))).toEqual({ size: [800, 298], area: [800 * 298] });
    // 안팎의 재질만 다른 두 낱개가 한 줄로 묶였다: 어느 변에 붙는지 낱개마다 다르다
    const at = read(scene([['가', panel(rect(800, 300), [A, none, none, none]), T(I)], ['나', panel(rect(800, 300), [A, none, none, none]), T(I, 0, 900)]], MATS));
    expect(trimRow(at.rows[0]!.rims!.map((r) => ({ ...r, mixed: true as const })), at.shapes[0]!, THICK, 1e4)).toBe('mixed');
  });
  it('좁은 목과 혀: 두 테이프가 만나거나 서로를 지나치면 셈하지 않는다(어깨가 한 줄에 있어 끝만 닿아도)', () => {
    /** 폭 w인 목이 두 몸통을 잇는 판, 폭 w인 혀가 나온 판, 폭이 w인 판. 긴 두 변에만 붙인다 */
    const neck = (w: number): P2[] => [[0, 0], [300, 0], [300, 100], [500, 100], [500, 0], [800, 0], [800, 300], [500, 300], [500, 100 + w], [300, 100 + w], [300, 300], [0, 300]];
    const tongue = (w: number): P2[] => [[0, 0], [300, 0], [300, 100], [800, 100], [800, 100 + w], [300, 100 + w], [300, 300], [0, 300]];
    const trimmed = (pts: P2[], taped: readonly number[], thick: number): unknown => {
      const got = trimLoops([{ layer: 'OUTLINE', segs: pts.map((a, k) => ({ kind: 'line', a, b: pts[(k + 1) % pts.length]! })) }], taped.map((k) => ({ loop: 0, on: [k, 0, 1], thick })), 1e4);
      return typeof got === 'string' ? got : +area(got.loops[0]!.segs).toFixed(1);
    };
    const all = (w: number, thick: number): unknown[] => [trimmed(neck(w), [2, 8], thick), trimmed(tongue(w), [2, 4], thick), trimmed(rect(800, w), [0, 2], thick)];
    // 두 겹보다 넓으면 남는 폭만큼, 꼭 같거나 좁으면 까닭
    expect([all(30, 14), all(30, 15), all(30, 16)]).toEqual([
      [2 * 300 * 300 + 200 * 2, 300 * 300 + 500 * 2, 800 * 2],
      ['cross', 'cross', 'cross'],
      ['cross', 'short', 'short'],
    ]);
  });
  it('두께를 넣지 않은 변의 일부에만 칠한 재질은, 옆 변을 들여 짧아진 토막 안으로 잘라 그린다', () => {
    const line = (a: P2, b: P2): Seg => ({ kind: 'line', a, b });
    const arc = (from: number, to: number, r = 50): Seg => ({ kind: 'arc', c: [0, 0], r, from, to });
    expect([within(line([0, 0], [300, 0]), line([2, 0], [800, 0])), within(line([0, 0], [1, 0]), line([2, 0], [800, 0])), within(line([500, 0], [600, 0]), line([2, 0], [800, 0]))]).toEqual([line([2, 0], [300, 0]), null, line([500, 0], [600, 0])]);
    const got = within(arc(0, 1), arc(0.2, 3)) as Extract<Seg, { kind: 'arc' }>;
    expect([got.from, got.to].map((v) => +v.toFixed(6))).toEqual([0.2, 1]);
    expect(within(arc(0, 0.1), arc(0.2, 3))).toBeNull();
  });
});

describe('575차 무작위 판: 붙은 변까지의 거리로 본 재단 윤곽', () => {
  it('변마다 다른 두께, 휜 변, 짧은 변, 두께보다 작은 반지름, 임의 각도·거울·늘임, 뒤집힌 면, 물려받은 재질, 나뉜 변', () => {
    let seed = 4099;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const all = bigIn(200, 80);
    const [bad, tags, count]: [string[], Set<string>, Record<string, number>] = [[], new Set(), { ok: 0, refused: 0, near: 0, 뺌: 0 }];
    for (let k = 0; k < all; k++) {
      const from = seed;
      const c = trimCase(roll);
      const { rows, shapes } = read(c.m, k % 2 ? mfcOf(c.m) : vffOf(c.m));
      if (rows.length !== 1) {
        count['뺌']!++;
        continue;
      }
      const said = rimDiff(rows[0]!, shapes[0]!, c.truth, c.names) || trimDiff(rows[0]!, shapes[0]!, c.thick, trimRow(rows[0]!.rims, shapes[0]!, c.thick, 1e4), c.known);
      if (said in count) count[said]!++;
      else bad.push(`${from} ${c.tags.join()}: ${said.slice(0, 200)}`);
      if (said === 'ok') for (const t of c.tags) tags.add(t);
    }
    expect(bad).toEqual([]);
    // 판으로 보지 못해 뺀 것은 없고, 아슬아슬해 답을 정하지 않은 것도 거의 없다
    expect([count['뺌'], count['near']! <= all / 40, count['ok']! > all / 3, count['refused']! > all / 5]).toEqual([0, true, true, true]);
    expect([...tags]).toEqual(expect.arrayContaining(['네모', 'ㄴ자', '비스듬한 변', '둥근 모서리', '둥근 끝', '오목한 호', '따냄', '모서리 땀', '네모난 구멍', '한 변이 여러 면', '뒤집힌 면', '물려받은 재질', '거울', '늘임']));
  });
});
