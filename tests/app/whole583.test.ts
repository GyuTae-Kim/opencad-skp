// @vitest-environment jsdom
/**
 * 583차: 변의 일부에만 칠한 엣지를 「그 변 모두」로 정하기(src/app/edgewhole.ts · edgeview.ts) — 목록 · 치수 · 이름표 · DXF · CSV · 붙는 자리 · 앞 판과의 견줌이 모두 같은 답을 말하는가.
 * 자는 처음부터 그 변을 끝까지 칠한 모형의 답이다(tests/wholeents.ts — 큰 수는 따로 한 번 견주었다: README). 앱에 이은 것(초점 · 견준 줄)은 platesview563 시험의 583차가 본다
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { EDGE_KEY, loadWhole, resetEdges, saveEdge, saveThick, saveWhole } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { someEdges, taking } from '../../src/app/edgewhole';
import { exportScope } from '../../src/app/exportparts';
import { installLocalization, mixText } from '../../src/app/i18n';
import { joinDetails, joinRows, joinsCsv } from '../../src/app/joinview';
import { labelTexts } from '../../src/app/labelview';
import { plateDetails, platesCsv } from '../../src/app/platesview';
import type { PlateList, PlateLoop } from '../../src/app/protocol';
import { recutSums } from '../../src/app/recut';
import { versusCsv, versusSay } from '../../src/app/versusview';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { I, MIRROR, type P2, rect, spin, T } from '../plateents';
import { panelEnts } from '../riments';
import { type Ents, type Model, type V, vffOf } from '../twowriters';
import { compared, scene } from '../versusents';
import { filled, wholeEnts, wholePart, winner } from '../wholeents';

const NAMES = ['Oak', 'White', 'Black'];
const MATS = { materials: NAMES.map((name) => ({ name, rgb: [180, 150, 100] as V })) };
const [OAK, W, B] = [0, 1, 2];
const none = undefined;
interface Made { list: PlateList; shapes: PlateLoop[][]; d: SkpDoc }
function made(m: Model): Made {
  const b = vffOf(m);
  const d = createDoc('a.skp', b.length, { scene: skpToScene(b, { name: 'a.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'a.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  return { list: r.plates as PlateList, shapes: r.shapes!, d };
}
type Mat = number | undefined;
/** 네모난 판(길이 × 폭 × 18). under: 뒷면의 재질. 변(아래 · 오른쪽 · 위 · 왼쪽)마다 재질 하나나, [어디까지(그 변의 길이를 1로), 재질]들 */
type Side = Mat | (readonly [to: number, mat: Mat])[];
function panel(w: number, d: number, sides: readonly Side[], under: Mat = OAK): Ents {
  const at = rect(w, d);
  const [outline, paint]: [P2[], { out?: number }[][]] = [[], []];
  sides.forEach((side, i) => {
    const [a, b] = [at[i]!, at[(i + 1) % 4]!];
    let from = 0;
    for (const [to, mat] of Array.isArray(side) ? side : ([[1, side]] as const)) {
      outline.push([a[0] + (b[0] - a[0]) * from, a[1] + (b[1] - a[1]) * from]);
      paint.push([mat === undefined ? {} : { out: mat }]);
      from = to;
    }
  });
  return panelEnts({ outline, levels: [{ z: 0 }, { z: 18 }], paint, top: { out: OAK }, bottom: under === undefined ? {} : { out: under } });
}
const drain = <X>(steps: Generator<void, X>): X => {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
};
const choose = (...names: string[]): void => names.forEach((n) => saveEdge(localStorage, n, true));
const viewOf = (m: Made): EdgeView => {
  const v = new EdgeView(m.d);
  v.set(m.list, m.shapes);
  return v;
};
/** 정할 수 있는 변을 모두 정한다 */
const decide = (list: PlateList, names: ReadonlySet<string>): void => saveWhole(localStorage, list.rows.flatMap((r) => [...taking(someEdges(r.rims, r.size, names)).values()].map((x) => x.key)), []);
const texts = (m: Made, v: EdgeView): string[] => v.seen(m.list).rows.map((r, i) => plateDetails(r, m.d.units, v.chosen, v.cut(i)).map(mixText).join(' · '));
const drawn = (v: EdgeView): { el: HTMLElement; asked: [number, string | undefined][] } => {
  // 붙어 있지 않은 칸은 눌러도 change가 나지 않는다
  const [el, asked] = [document.body.appendChild(document.createElement('div')), [] as [number, string | undefined][]];
  v.render(el, (i, what) => asked.push([i, what]));
  return { el, asked };
};
const lines = (el: HTMLElement): [boolean, string][] => [...el.querySelectorAll('.edge-some .edge-row')].map((x) => [x.querySelector('input')!.checked, x.querySelector('.name')!.textContent!]);
beforeEach(() => {
  resetEdges();
  localStorage.clear();
  document.body.replaceChildren();
});

describe('583차 정한 답은 처음부터 끝까지 칠한 모형의 답과 같다', () => {
  /** 수는 마지막 자리의 하나까지(길이의 합은 0.001 mm로 적은 것을 더한 것이다) */
  const like = (a: string, b: string): boolean => {
    const num = /-?\d+(?:\.\d+)?/g;
    const [p, q] = [a.match(num) ?? [], b.match(num) ?? []];
    return a.replace(num, '#') === b.replace(num, '#') && p.every((v, i) => v === q[i] || Math.abs(+v - +q[i]!) <= 1.01 * 10 ** -Math.max((v.split('.')[1] ?? '').length, (q[i]!.split('.')[1] ?? '').length));
  };
  it('무작위 열둘: 한쪽 빔 · 가운데 빔 · 1 mm 모자람 · 두 재질 · 두께의 일부, 따냄 · 모따기 · 둥근 모서리와 만나는 변 — 목록 · CSV · 이름표 · DXF', () => {
    const [off, tags, n]: [string[], Set<string>, { some: number; two: number }] = [[], new Set(), { some: 0, two: 0 }];
    for (let t = 100; t < 112; t++) {
      let seed = 7919 * (t + 1) + 13;
      const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
      for (let i = 0; i < 5; i++) roll();
      const parts = [0, 1].map((i) => wholePart(roll, i));
      const chosen = t % 3 ? [W] : [W, B];
      const spots = parts.map((_, i) => [T(spin(Math.round(3600 * roll()) / 10), 2500 * i), T(I, 2500 * i, 2000)]);
      const build = (l: typeof parts): Made => made(scene(l.map((p, i) => [`P${i}`, wholeEnts(p, OAK, { rev: t % 4 === 1 }), ...spots[i]!]), MATS, t % 4 ? 2 : 0));
      const [some, full] = [build(parts), build(parts.map((p) => filled(p, (i) => winner(p, i, chosen, NAMES))))];
      for (const p of parts) for (const x of p.tags) tags.add(x);
      n.some += parts.reduce((s, p) => s + p.sides.filter((_, i) => winner(p, i, chosen, NAMES) !== undefined).length, 0);
      resetEdges();
      localStorage.clear();
      choose(...chosen.map((c) => NAMES[c]!));
      for (const c of chosen) saveThick(localStorage, NAMES[c]!, c === W ? 1 : 0.45);
      const whole = viewOf(full);
      decide(some.list, whole.chosen);
      const mine = viewOf(some);
      if (mine.seen(some.list) === some.list) off.push(`${t}: 입히지 않음`);
      if (mine.layers().join() !== whole.layers().join()) n.two++;
      const all = (m: Made, v: EdgeView): Record<string, string> => ({
        목록: texts(m, v).join('\n'),
        CSV: platesCsv(v.seen(m.list), m.d.units, 'ko', v.chosen, v),
        이름표: JSON.stringify(labelTexts(v.seen(m.list), m.d.units, () => false, v.chosen, (i) => v.cut(i))),
        DXF: v.layers().reduce((s, [mat, layer]) => s.replaceAll(layer, mat), drain(v.dxf(m.shapes)).text),
      });
      const [x, y] = [all(some, mine), all(full, whole)];
      for (const k of Object.keys(x)) if (!like(x[k]!, y[k]!) && !(k === 'DXF' && mine.layers().join() !== whole.layers().join())) off.push(`${t} ${k}`);
    }
    expect(off).toEqual([]);
    expect([n.some, n.two, [...tags].sort()]).toEqual([expect.any(Number), 0, ['1 mm 모자람', '가운데 빔', '두 재질', '두께와 길이의 일부', '두께의 일부', '둥근 모서리', '따냄', '모따기', '한쪽 빔', '휜 변의 일부'].sort()]);
    expect(n.some).toBeGreaterThan(40);
  });
});

describe('583차 정하는 칸', () => {
  /** 선반(위는 500 가운데 400, 오른쪽은 끝까지)과 그 거울 짝, 크기가 같은 다른 부품, 칠한 자리가 다른 것 */
  const PARTS = (): Model => scene([
    ['Shelf', panel(500, 300, [none, W, [[0.2, none], [1, W]], B], B), T(I), T(spin(33), 2000), T(MIRROR, 5000)],
    ['Rail', panel(500, 300, [none, none, [[0.8, W], [1, none]], none]), T(I, 6000)],
    ['Top', panel(900, 300, [[[0.3, W], [0.6, none], [1, W]], none, [[0.5, W], [1, B]], none]), T(I, 8000)],
  ], MATS);
  it('고르지 않았거나 일부인 데가 없으면 묶음도 없고, 받은 목록을 그대로 쓴다', () => {
    const m = made(PARTS());
    const v = viewOf(m);
    expect([v.seen(m.list) === m.list, v.worn(m.list.rows) === m.list.rows, drawn(v).el.querySelector('.edge-some')]).toEqual([true, true, null]);
    choose('White');
    const w = viewOf(m);
    expect([w.seen(m.list) === m.list, w.worn(m.list.rows) === m.list.rows, lines(drawn(w).el).length]).toEqual([true, true, 3]);
    const plain = made(scene([['Shelf', panel(500, 300, [none, W, W, B]), T(I)]], MATS));
    expect(drawn(viewOf(plain)).el.querySelector('.edge-some')).toBeNull();
    expect(JSON.parse(localStorage.getItem(EDGE_KEY)!).w).toBeUndefined();
  });
  it('크기와 칠한 자리가 같은 변은 거울 짝과 다른 부품까지 한 칸이다. 정하면 길이의 합까지 바뀌고, 끄면 받은 목록으로 돌아온다', () => {
    choose('White');
    const m = made(PARTS());
    const v = viewOf(m);
    const { el, asked } = drawn(v);
    const nos = m.list.rows.map((r, i) => `${i + 1}. ${r.names[0]}`);
    const [shelf, twin] = [m.list.rows.findIndex((r) => r.names[0] === 'Shelf'), m.list.rows.findLastIndex((r) => r.names[0] === 'Shelf')];
    expect(shelf === twin).toBe(false);
    const said = lines(el).map(([on, s]) => [on, s.replace(/위쪽|아래쪽/g, '긴')]);
    const same = [shelf, twin, nos.findIndex((s) => s.endsWith('Rail'))].sort((a, b) => a - b).map((i) => `${nos[i]}: 긴 변 500 가운데 400 mm`).join(' · ');
    const top = nos.find((s) => s.endsWith('Top'))!;
    expect(said).toEqual(expect.arrayContaining([[false, `White: 그 변 모두부품 4개 · ${same}`], [false, `White: 그 변 모두부품 1개 · ${top}: 긴 변 900 가운데 630 mm`], [false, `White: 그 변 모두부품 1개 · ${top}: 긴 변 900 가운데 450 mm`]]));
    const sum = (e: HTMLElement): string => e.querySelector('.edge-row .name')!.textContent!;
    expect(sum(el)).toBe('White부품 5개 · 길이의 합 3580 mm');
    const k = said.findIndex(([, s]) => (s as string).includes('부품 4개'));
    const box = el.querySelector<HTMLInputElement>(`[data-whole="${k}"]`)!;
    box.click();
    expect(asked).toEqual([[k, 'whole']]);
    expect([sum(drawn(v).el), lines(drawn(v).el).map(([on]) => on)]).toEqual(['White부품 5개 · 길이의 합 3980 mm', said.map((_, i) => i === k)]);
    expect(texts(m, v).filter((s) => s.includes('엣지 White: ') && /500 mm|500, /.test(s))).toHaveLength(3);
    // 받은 목록은 고치지 않는다
    expect(m.list.rows[shelf]!.rims!.find((r) => r.mat === 'White')!.spans.some((s) => s.edge - s.len > 99)).toBe(true);
    drawn(v).el.querySelector<HTMLInputElement>(`[data-whole="${k}"]`)!.click();
    expect([v.seen(m.list) === m.list, JSON.parse(localStorage.getItem(EDGE_KEY)!).w]).toEqual([true, undefined]);
  });
  it('기억: 같은 부품이면 다른 자리에 놓은 다른 파일에서도, 창을 새로 열어도 남는다. 칠한 자리가 바뀌면 다시 묻는다. 재질을 껐다 켜도 남고, 이름은 저장하지 않는다', () => {
    choose('White');
    const m = made(PARTS());
    decide(m.list, viewOf(m).chosen);
    resetEdges();
    const other = made(scene([['Other', panel(500, 300, [[[0.2, none], [1, W]], none, none, B]), T(spin(71), 300, 900, 40)], ['Moved', panel(500, 300, [none, none, [[0.3, none], [1, W]], none]), T(I, 6000)]], MATS));
    const v = viewOf(other);
    expect(Object.fromEntries(other.list.rows.map((r, i) => [r.names[0], texts(other, v)[i]!.replace(/위쪽|아래쪽/g, '긴').match(/엣지 White: [^·]*/)?.[0].trim()]))).toEqual({ Other: '엣지 White: 긴 변 500 mm', Moved: '엣지 White: 긴 변 500 가운데 350 mm' });
    saveEdge(localStorage, 'White', false);
    expect(viewOf(other).seen(other.list) === other.list).toBe(true);
    saveEdge(localStorage, 'White', true);
    expect(viewOf(other).seen(other.list) === other.list).toBe(false);
    expect(/White|Other|Shelf/.test(localStorage.getItem(EDGE_KEY)!)).toBe(false);
    // 저장이 막혀도 이번 창에서는. 새 판의 것은 건드리지 않는다
    resetEdges();
    const full = { getItem: () => null, setItem: () => { throw new Error('막힘'); } } as unknown as Storage;
    saveWhole(full, ['00000001'], []);
    expect([loadWhole(full)('00000001'), loadWhole(null)('00000001'), loadWhole(null)('00000002')]).toEqual([true, true, false]);
    localStorage.setItem(EDGE_KEY, '{"v":2,"w":"다른 꼴"}');
    saveWhole(localStorage, ['00000003'], []);
    expect(localStorage.getItem(EDGE_KEY)).toBe('{"v":2,"w":"다른 꼴"}');
  });
  it('한 변에 두 엣지가 있으면 하나를 고를 때 다른 것이 꺼진다. 정한 변에서 다른 재질은 빠지고, 모두 고르기는 더 길게 칠한 것을 고른다', () => {
    choose('White', 'Black');
    const m = made(scene([['Top', panel(900, 300, [none, none, [[0.4, W], [1, B]], [[0.7, W], [1, none]]]), T(I)]], MATS));
    const v = viewOf(m);
    const keys = lines(drawn(v).el).map(([, s]) => s);
    const [w, b, side] = [keys.findIndex((s) => /White.*900/.test(s)), keys.findIndex((s) => s.startsWith('Black')), keys.findIndex((s) => /White.*300 가운데/.test(s))];
    expect([keys.length, new Set([w, b, side]).size, [...drawn(v).el.querySelectorAll('.edge-some .hint')].map((x) => x.textContent!.slice(0, 15))]).toEqual([3, 3, ['엣지로 고른 재질이 변의 일', '한 변에 엣지가 둘이면 하나']]);
    const on = (): boolean[] => lines(drawn(v).el).map(([x]) => x);
    const press = (k: number): void => drawn(v).el.querySelector<HTMLElement>(`[data-whole="${k}"]`)!.click();
    const said = (): string => texts(m, v)[0]!.replace(/위쪽|아래쪽/g, '긴').replace(/왼쪽|오른쪽/g, '짧은');
    press(w);
    expect([on()[w], on()[b], said()]).toEqual([true, false, '900 × 300 × 18 mm · 재질 Oak · 엣지 White: 긴 변 900, 짧은 변 300 가운데 210 mm']);
    // 남는 데가 없는 재질도 고르는 칸은 남아 있다
    expect([...drawn(v).el.querySelectorAll('[data-edge]')].map((x) => x.closest('.edge-row')!.querySelector('small')!.textContent)).toEqual(['부품 1개 · 길이의 합 1110 mm', '부품 0개']);
    press(b);
    expect([on()[w], on()[b], said()]).toEqual([false, true, '900 × 300 × 18 mm · 재질 Oak · 엣지 Black: 긴 변 900 mm · 엣지 White: 짧은 변 300 가운데 210 mm']);
    press(-1);
    expect([on()[w], on()[b], on()[side], drawn(v).el.querySelector('[data-whole="-1"]')!.textContent]).toEqual([false, true, true, '모두 끄기']);
    press(-1);
    expect([on(), v.seen(m.list) === m.list, drawn(v).el.querySelector('[data-whole="-1"]')!.textContent]).toEqual([[false, false, false], true, '모두 고르기']);
  });
  it('재단 크기: 정하기 전에는 까닭을 적고, 정하면 셈한다. 굵은 선도 그 변의 끝에서 끝까지다', () => {
    choose('White');
    saveThick(localStorage, 'White', 1);
    const m = made(scene([['Shelf', panel(500, 300, [none, none, [[0.2, none], [1, W]], none]), T(I)]], MATS));
    expect(texts(m, viewOf(m))[0]).toMatch(/^마감 500 × 300 × 18 mm · 재단 크기를 셈하지 못함\(변의 일부에만 엣지가 있음\)/);
    decide(m.list, viewOf(m).chosen);
    const v = viewOf(m);
    expect(texts(m, v)[0]).toMatch(/^마감 500 × 300 × 18 mm · 재단 500 × 299 × 18 mm/);
    const [l] = v.loops(0);
    const seg = l!.segs[0]!;
    expect([v.loops(0).length, l!.segs.length, seg.kind === 'line' && Math.abs(seg.a[0] - seg.b[0])]).toEqual([1, 1, 500]);
  });
  it('붙는 자리: 칠하지 않은 데에 댄 변도 정하면 엣지가 있는 변이고, 거기 있던 다른 재질은 빠진다', () => {
    choose('White', 'Black');
    // 옆판(깊이 400)의 넓은 면에 선반의 왼쪽 끝을 댄다. 선반의 끝은 앞쪽 100만 White, 뒤쪽 100은 Black
    const m = made(scene([
      ['Side', panel(700, 200, [none, none, none, none]), T([0, 0, -1, 0, 1, 0, 1, 0, 0], 0, 200, 0)],
      ['Shelf', panel(900, 400, [none, none, none, [[0.25, B], [0.75, none], [1, W]]]), T(I, 0, 0, 300)],
    ], MATS));
    const said = (v: EdgeView): string[] => { const l = v.seen(m.list); return joinRows(l).map((x) => joinDetails(l, x, String, String, 'mm', v.chosen).map(mixText).join(' · ')); };
    expect([said(viewOf(m)), joinsCsv(m.list, m.d.units, 'ko', new Set(['White', 'Black'])).includes('엣지 White')]).toEqual([[expect.stringContaining('붙는 변에 엣지 Black')], false]);
    const v = viewOf(m);
    const k = lines(drawn(v).el).findIndex(([, s]) => s.startsWith('White'));
    drawn(v).el.querySelector<HTMLElement>(`[data-whole="${k}"]`)!.click();
    expect(said(v)).toEqual([expect.stringMatching(/붙는 변에 엣지 White(?!.*Black)/)]);
  });
});

/** 단위만 쓰는 문서 */
const DOC = made(scene([['Shelf', panel(500, 300, [none, none, none, none]), T(I)]], MATS)).d;
const listOf = (rows: PlateList['rows']): PlateList => ({ rows, unit: 'mm', other: [], rough: 0, guessed: 0, size: [0, 0] });

describe('583차 앞 판과의 견줌', () => {
  const at = (k: number): V => [0, 700 * k, 0];
  const parts = (l: readonly (readonly [w: number, sides: readonly Side[]])[]): Model => scene(l.map(([w, s], k) => [`P${k}`, panel(w, 400, s), at(k)]), MATS);
  it('지금 판에서 정한 변은 앞 판의 같은 변도 모두로 본다. 앞 판의 그 변에 없던 엣지는 달라진 것이고, 같아진 줄은 「그대로」로 옮긴다', async () => {
    const cut = (t: number, m: Mat = W): Side => [[t, m], [1, none]];
    const v = await compared(
      parts([[1000, [cut(0.5), none, none, none]], [1100, [none, none, none, none]], [1200, [W, none, none, none]], [1300, [cut(0.5), W, none, none]], [1400, [[[0.5, B], [1, none]], none, none, none]], [1500, [W, none, none, none]]]),
      parts([[1000, [cut(0.7), none, none, none]], [1100, [cut(0.7), none, none, none]], [1200, [cut(0.7), none, none, none]], [1350, [cut(0.7), W, W, none]], [1400, [[[0.5, B], [1, W]], none, none, none]], [1500, [W, none, none, none]]]),
    );
    choose('White');
    const list = listOf(v.now);
    const m: Made = { list, shapes: [], d: DOC };
    const said = (e: EdgeView): string[] => { const got = e.compared(v); return got.v.items.map((x) => { const s = versusSay(got.v, got.list, x, DOC.units, { edging: e.edging(v.rows) }); return [x.what, mixText(s.name), ...s.diffs.map(mixText), ...s.notes.filter((n) => mixText(n).startsWith('「')).map(() => '넣고 견줌')].join(' | ').replace(/위쪽|아래쪽/g, '긴').replace(/왼쪽|오른쪽/g, '짧은'); }); };
    const plain = viewOf(m);
    expect([plain.compared(v).v === v, plain.compared(v) === plain.compared(v)]).toEqual([true, true]);
    expect(said(plain)).toEqual(expect.arrayContaining(['same | P5', 'edge | P0 | 엣지 White: 긴 변 1000 가운데 500 mm → 긴 변 1000 가운데 700 mm', 'edge | P1 | 엣지 White: 없음 → 긴 변 1100 가운데 770 mm', 'edge | P2 | 엣지 White: 긴 변 1200 mm → 긴 변 1200 가운데 840 mm']));
    decide(list, plain.chosen);
    const e = viewOf(m);
    expect(said(e)).toEqual([
      expect.stringMatching(/^cut \| P3 \| 엣지 White: 긴 변 1300, 짧은 변 400 mm → 긴 변 1350, 긴 변 1350, 짧은 변 400 mm \| 넣고 견줌$/),
      'edge | P4 | 엣지 White: 없음 → 긴 변 1400 mm | 옆면 재질 Black: 긴 변 1400 가운데 700 mm → 없음 | 넣고 견줌',
      'edge | P1 | 엣지 White: 없음 → 긴 변 1100 mm | 넣고 견줌',
      'same | P5',
      'same | P2 | 넣고 견줌',
      'same | P0 | 넣고 견줌',
    ]);
    const { from, any, v: worn } = e.compared(v);
    expect([any, [...from].sort((a, b) => a - b), from.map((i) => v.items[i]!.now[0]!.row)]).toEqual([true, v.items.map((_, i) => i), worn.items.map((x) => x.now[0]!.row)]);
    // 다시 자를 부품의 갈래와 CSV도 같은 줄로. 받은 것은 고치지 않는다
    expect([recutSums(v.items).get('edge'), recutSums(worn.items).get('edge')]).toEqual([4, 2]);
    expect(versusCsv(worn, e.seen(list), DOC.units, 'ko', e.edging(v.rows)).match(/"그대로인 부품"/g)).toHaveLength(3);
    expect(v.items.some((x) => 'old' in x)).toBe(false);
  });
  it('개수까지 다르면 「개수만 다른 부품」으로. 앞 판의 변이 제 지문으로 정해져 있으면 지금 판에 일부인 데가 없어도 쓴다', async () => {
    const some: Side = [[0.6, W], [1, none]];
    const one = panel(1000, 400, [some, none, none, none]);
    const v = await compared(scene([['P', one, at(0)]], MATS), scene([['P', panel(1000, 400, [W, none, none, none]), at(0), at(2)]], MATS));
    choose('White');
    const list = listOf(v.now);
    const kinds = (): string[] => viewOf({ list, shapes: [], d: DOC }).compared(v).v.items.map((x) => x.what);
    const before = kinds();
    decide(made(scene([['P', one, T(I)]], MATS)).list, new Set(['White']));
    expect([before.includes('edge'), kinds()]).toEqual([true, expect.not.arrayContaining(['edge'])]);
  });
});

describe('583차 네 언어', () => {
  it('정하는 칸과 견준 줄에 한국어가 남지 않는다', async () => {
    const m = made(scene([['Top', panel(900, 300, [none, [[0.5, W], [1, none]], [[0.4, W], [1, B]], [[0.7, W], [1, none]]]), T(I)]], MATS));
    const was = location.pathname + location.search;
    const v0 = await compared(scene([['P', panel(1000, 400, [none, none, none, none]), [0, 0, 0]]], MATS), scene([['P', panel(1000, 400, [[[0.6, W], [1, none]], none, none, none]), [0, 0, 0]]], MATS));
    for (const code of ['en', 'de', 'ja', 'zh-CN'] as const) {
      const root = document.body.appendChild(document.createElement('div'));
      let dispose: (() => void) | undefined;
      try {
        history.replaceState(null, '', `/opencad-skp/${code}/`);
        dispose = await installLocalization(root);
        resetEdges();
        localStorage.clear();
        choose('White', 'Black');
        const el = drawn(viewOf(m)).el.querySelector<HTMLElement>('.edge-some')!;
        root.append(el);
        await Promise.resolve();
        const list = listOf(v0.now);
        decide(list, new Set(['White']));
        const e = viewOf({ list, shapes: [], d: DOC });
        const got = e.compared(v0);
        const said = [el.textContent!, el.getAttribute('aria-label')!, versusCsv(got.v, got.list, DOC.units, code, e.edging(v0.rows))];
        expect([code, said.map((s) => /[가-힣].{0,40}/.exec(s)?.[0])]).toEqual([code, said.map(() => undefined)]);
        if (code === 'en') expect(lines(el.parentElement!).map(([, x]) => x)).toContainEqual(expect.stringMatching(/^White: whole edgeParts: 1 · 1\. Top: (Left|Right) edge 210 of 300 mm$/));
      } finally {
        dispose?.();
        root.remove();
        history.replaceState(null, '', was);
      }
    }
  });
});
