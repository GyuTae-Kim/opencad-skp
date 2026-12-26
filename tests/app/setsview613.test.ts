// @vitest-environment jsdom
/**
 * 613차: 철물 구멍의 틀의 화면(src/app/setsview.ts · setjob.ts · setstore.ts)과 그 답을 쓰는 가공 도면 · 가공 합계 · 점검의 글. 셈은 tests/holesets613.test.ts
 * 장 둘을 SKP로 적고 읽는다: 첫 장은 틀리지 않게, 둘째 장은 문의 나사 구멍 하나를 빼고 옆판의 받침 하나를 5 mm 내려 뚫었다
 */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { DrawView } from '../../src/app/drawview';
import { EdgeView } from '../../src/app/edgeview';
import type { PlateList } from '../../src/app/protocol';
import { anySets, SETS_KEY } from '../../src/app/setkey';
import { boardsOf, type IronBox, matchSets, piecesOf } from '../../src/app/setjob';
import { joinSets, loadSets, readSets, resetSets, saveSets, setsFile } from '../../src/app/setstore';
import { SetsView } from '../../src/app/setsview';
import { mmPerSceneUnit } from '../../src/app/units';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type Drill, drilled } from '../mateents';
import { type Model, type V, vffOf } from '../twowriters';

type Made = { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> };
const [W, H, D, T] = [500, 700, 400, 18];
/** 문의 뒷면(y+)에서 왼쪽 변에 컵과 나사 둘, 앞뒤로 뚫린 손잡이 구멍 둘 */
const door = (lost: boolean): Drill[] => [
  ...[100, 600].flatMap((z): Drill[] => [{ on: 'y+', at: [22.5, z], r: 17.5, depth: 13 }, { on: 'y+', at: [32, z - 22.5], r: 1.5, depth: 10 }, ...(lost && z === 600 ? [] : [{ on: 'y+', at: [32, z + 22.5], r: 1.5, depth: 10 } as Drill])]),
  { on: 'y-', at: [460, 302], r: 2.5 }, { on: 'y-', at: [460, 398], r: 2.5 },
];
const side = (off: number): Drill[] => [100, 600 - off].flatMap((z): Drill[] => [{ on: 'x+', at: [37, z - 16], r: 2.5, depth: 11 }, { on: 'x+', at: [37, z + 16], r: 2.5, depth: 11 }]);
let made: Made;
beforeAll(() => {
  const defs: NonNullable<Model['defs']> = [];
  const put = (name: string, size: V, at: V, l: Drill[]): never => ({ kind: 'component', def: defs.push({ name, kind: 'component', ents: drilled(size, l) } as never) - 1, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...at.map((v) => v / 25.4), 1] }) as never;
  const insts = [0, 1].flatMap((k) => [put(`${k}옆판`, [T, D, H], [k * 900, 0, 0], side(k ? 5 : 0)), put(`${k}문`, [W, T, H], [k * 900 + 2, -T - 2, 0], door(!!k))]);
  const scene = skpToScene(vffOf({ defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as Model), { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
  made = { scene, out: sceneToPlates(scene, '장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }) };
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
  resetSets();
});
const open = () => {
  const { scene, out } = made;
  const list = structuredClone(out.plates) as PlateList;
  const d: SkpDoc = createDoc('장.skp', 1, { scene } as never);
  const root = document.body.appendChild(document.createElement('div'));
  const lit: number[] = [];
  const changed = vi.fn();
  const view = new SetsView({ goods: async () => null, layAt: (row, nth) => out.lays![row]![nth] ?? null, show() {}, changed, light: (row) => lit.push(row) }, d, { aparts: [], ready: async () => true } as never);
  view.set(list, out.shapes!);
  view.render(root);
  const q = <E extends HTMLElement>(key: string): E => root.querySelector<E>(`[data-sets="${key}"]`)!;
  const type = (key: string, v: string): void => { q<HTMLInputElement>(key).value = v; q(key).dispatchEvent(new Event('change')); };
  const texts = (s: string): string[] => [...root.querySelectorAll(s)].map((x) => x.textContent!);
  const row = (name: string): number => list.rows.findIndex((r) => r.names.includes(name));
  return { d, list, view, root, lit, changed, q, type, texts, row };
};
/** 첫 문의 컵 하나와 나사 둘을 본보기로 */
const sampled = async () => {
  const a = open();
  await a.view.ready();
  a.type('from', String(a.row('0문')));
  [...a.root.querySelectorAll<HTMLElement>('.sets-pick')].find((x) => /구멍 3개2곳지름 35, 깊이 13/.test(x.textContent!))!.click();
  await a.view.ready();
  const id = (): string => loadSets(localStorage)[0]!.id;
  a.type(`name-${id()}`, '경첩 A');
  await a.view.ready();
  return { ...a, id };
};

describe('613차: 철물 구멍의 틀', () => {
  it('처음에는 비어 있고, 모형의 구멍 묶음을 누르면 틀이 된다. 다른 부품에서 하나 빠진 묶음과, 어느 틀에도 들지 않는 구멍을 말한다', async () => {
    const a = open();
    await a.view.ready();
    expect([a.view.count, localStorage.getItem(SETS_KEY), a.texts('.cmp-status'), await a.view.finds(), a.view.told(0)]).toEqual([0, null, ['기억한 틀이 없습니다.'], null, []]);
    const b = await sampled();
    expect(loadSets(localStorage)).toMatchObject([{ name: '경첩 A', side: { edge: true, holes: [{ d: 35, depth: 13, u: 22.5, v: 0 }, { d: 3, depth: 10, u: 32, v: -22.5 }, { d: 3, depth: 10, u: 32, v: 22.5 }] } }]);
    expect(b.texts('.sets-one > summary')).toEqual(['경첩 A · 찾은 묶음 4개 · 살필 것 1곳']);
    expect(b.view.told(b.row('0문'))[0]).toEqual([{ file: '경첩 A 3/3' }, ' × 2']);
    expect(b.texts('.sets-left > summary')).toEqual(['어느 틀에도 들지 않는 구멍 12개']);
    const [bad] = [...b.root.querySelectorAll<HTMLElement>('.sets-one .cmp-row')];
    expect(bad!.textContent).toMatch(/1문 · 경첩 A 2\/3빠진 구멍 · 지름 3, 깊이 10 mm 막힌 구멍 · 왼쪽 끝에서 [\d.]+, 아래쪽 끝에서 [\d.]+ mm/);
    bad!.click();
    expect(b.lit.at(-1)).toBe(b.row('1문'));
  });
  it('가까운 다른 부품의 구멍을 짝으로 고르면 놓인 자리에서 어긋난 mm를 말하고, 점검 · 가공 합계 · 가공 도면이 같은 답을 쓴다', async () => {
    const a = await sampled();
    const mate = a.q<HTMLSelectElement>(`mate-${a.id()}`);
    const of = [...mate.options].find((o) => o.textContent!.includes('옆판') && o.textContent!.includes('× 2'))!;
    a.type(`mate-${a.id()}`, of.value);
    await a.view.ready();
    expect(a.texts('.sets-one .nest-lots li')).toEqual(['틀과 같은 묶음 3개 · 틀과 다른 묶음 1개', '짝이 맞는 곳 3곳 · 짝이 없거나 어긋난 곳 1곳']);
    const got = (await a.view.finds())!;
    const plain = (m: readonly (string | { file: string })[]): string => m.map((x) => (typeof x === 'string' ? x : x.file)).join('');
    expect(got.finds.map((x) => [a.list.rows[(x.a as { row: number }).row]!.names[0], x.b && a.list.rows[x.b.row]!.names[0], plain(x.text).replace(/ · 왼쪽 끝.*/, ''), Math.round(100 * x.value) / 100])).toEqual([
      ['1문', undefined, '경첩 A 2/3 · 빠진 구멍 · 지름 3, 깊이 10 mm 막힌 구멍', 0],
      ['1문', '1옆판', '경첩 A · 짝의 자리가 5 mm 어긋남(변을 따라 5)', 5],
    ]);
    expect(got.seen.map(plain)).toEqual(['틀 1개로 부품 4종의 구멍을 봄', '두 부품에 걸친 짝 4곳', '어느 틀에도 들지 않는 구멍 4개']);
    const sums = a.view.sums((row) => a.list.rows[row]!.count)!;
    expect(sums.lines.map((x) => [plain(x.say(String, 'mm')), x.count])).toEqual([['경첩 A · 한 묶음에 구멍 3개 · 틀과 다른 묶음 1개', 4], ['경첩 A 짝 · 한 묶음에 구멍 2개', 4], ['어느 틀에도 들지 않는 구멍', 4]]);
    // 철물의 상자가 컵의 자리에 있는 것 셋과, 구멍이 없는 자리에 있는 것 하나: 넷째 컵에는 철물이 없다
    const read = boardsOf(a.list, made.out.shapes!);
    const pieces = piecesOf(a.list, read.boards, (row, nth) => made.out.lays![row]![nth] ?? null, mmPerSceneUnit(made.scene.units));
    const cup = (x: number, z: number): IronBox => ({ key: 'k', name: ['경첩'], own: [], lo: [x + 7, -15, z - 17.5], hi: [x + 42, 45, z + 17.5] });
    const steps = matchSets([{ ...loadSets(localStorage)[0]!, goods: 'k' }], read, pieces, [cup(0, 100), cup(0, 600), cup(900, 100), cup(300, 300)]);
    let r = steps.next();
    while (!r.done) r = steps.next();
    expect([r.value.counts.get(0), r.value.irons.map((x) => (x.iron ? '구멍이 없는 철물' : a.list.rows[pieces[x.a!.piece]!.board.row]!.names[0]))]).toEqual([4, ['1문', '구멍이 없는 철물']]);
    const edges = new EdgeView(a.d);
    edges.set(a.list, made.out.shapes!);
    const draws = new DrawView(a.d, edges, { picks: () => null, notice: () => [] }, () => {}, null, (row) => a.view.told(row));
    draws.set(a.list, made.out.shapes!);
    expect(draws.page({ row: a.row('1문'), count: 1 }, 'a4p', false).textContent).toMatch(/철물 구멍의 묶음.*경첩 A 3\/3경첩 A 2\/3: 빠진 구멍/);
  });
  it('수를 고치면 다시 견주고, 읽지 못한 칸은 남겨 둔다. 구멍을 빼거나 틀을 지우면 되돌릴 수 있다. 파일로 옮긴 틀은 같은 것이면 하나로 둔다', async () => {
    const a = await sampled();
    const { id } = a;
    a.type(`d-${id()}-0`, '굵게');
    expect([a.q(`d-${id()}-0`).getAttribute('aria-invalid'), a.root.querySelector<HTMLElement>('#sets-error')!.hidden, loadSets(localStorage)[0]!.side.holes[0]!.d]).toEqual(['true', false, 35]);
    a.type(`d-${id()}-0`, '26');
    await a.view.ready();
    expect([a.root.querySelector<HTMLElement>('#sets-error')!.hidden, a.texts('.sets-one .cmp-row small')[0]]).toEqual([true, expect.stringMatching(/^지름이 35 mm\(틀은 26 mm\)/)]);
    a.type(`depth-${id()}-0`, '');
    a.type(`v-${id()}-1`, '-2.25 cm');
    expect(loadSets(localStorage)[0]!.side.holes.slice(0, 2)).toEqual([{ d: 26, depth: null, u: 22.5, v: 0 }, { d: 3, depth: 10, u: 32, v: -22.5 }]);
    a.q(`hole-${id()}-2`).click();
    expect(loadSets(localStorage)[0]!.side.holes.length).toBe(2);
    a.q('undo').click();
    expect(loadSets(localStorage)[0]!.side.holes.length).toBe(3);
    const file = setsFile(loadSets(localStorage));
    a.q(`del-${id()}`).click();
    expect([a.view.count, anySets(localStorage), document.activeElement === a.q('undo')]).toEqual([0, false, true]);
    a.q('undo').click();
    const had = loadSets(localStorage);
    expect([readSets(file), joinSets(had, readSets(file)!).added, joinSets([{ ...had[0]!, hand: true }], had).sets.map((s) => s.name), readSets('{}'), readSets('{"app":"opencad-skp","type":"holesets","v":1,"l":[{"i":"a","n":"b","s":[1,[[0,1,2,3]]]}]}')]).toEqual([had, 0, ['경첩 A', '경첩 A (2)'], null, null]);
    // 새 판이 적은 것은 건드리지 않는다
    localStorage.setItem(SETS_KEY, '{"v":2,"l":[]}');
    expect([loadSets(localStorage), saveSets(localStorage, had), localStorage.getItem(SETS_KEY)]).toEqual([[], false, '{"v":2,"l":[]}']);
  });
});
