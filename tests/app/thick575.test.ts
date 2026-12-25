// @vitest-environment jsdom
/**
 * 575차: 엣지 테이프의 두께를 뺀 재단 크기(src/app/edgeview.ts) — 목록·CSV·이름표·재단 배치·DXF가 같은 재단 크기를 말하는가, 두께를 넣지 않으면 글자까지 전과 같은가, 배치도와 붙는 자리에 적는 엣지, 네 언어.
 * 재단 윤곽의 셈은 tests/convert/trims575.test.ts, 앱에 이은 것(두께를 치는 칸의 초점)은 platesview563 시험의 575차 줄이 본다
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { EDGE_KEY, loadThick, resetEdges, saveEdge, saveThick } from '../../src/app/edgestore';
import { EdgeView, WHYS } from '../../src/app/edgeview';
import { exportScope } from '../../src/app/exportparts';
import { installLocalization, mixText } from '../../src/app/i18n';
import { joinDetails, joinRows, joinsCsv } from '../../src/app/joinview';
import { labelSheet, labelTexts } from '../../src/app/labelview';
import { nestCsv, NestView } from '../../src/app/nestview';
import { plateDetails, platesCsv } from '../../src/app/platesview';
import type { PlateList, PlateLoop } from '../../src/app/protocol';
import type { NestPlan } from '../../src/convert/nest';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type DxfFile, readDxf } from '../dxfread';
import { I, type P2, rect, spin, T } from '../plateents';
import { panelEnts } from '../riments';
import { type Ents, type Model, type V, vffOf } from '../twowriters';
import { scene } from '../versusents';

const NAMES = ['Oak', 'White', 'Black'];
const MATS = { materials: NAMES.map((name) => ({ name, rgb: [180, 150, 100] as V })) };
const [OAK, WHITE, BLACK] = [0, 1, 2];
const none = undefined;
type Sides = readonly (number | undefined)[];
/** 네모난 판: sides는 아래·오른쪽·위·왼쪽 변의 재질, hole은 네모난 관통 구멍(200 × 100)의 재질 */
const box = (w: number, d: number, sides: Sides, hole?: number, outline: P2[] = rect(w, d)): Ents =>
  panelEnts({
    outline, levels: [{ z: 0 }, { z: 18 }], paint: sides.map((out) => [{ out }]), top: { out: OAK }, bottom: { out: OAK },
    holes: hole === undefined ? [] : [{ pts: [[200, 100], [200, 200], [400, 200], [400, 100]], paint: Array.from({ length: 4 }, () => ({ out: hole })) }],
  });
interface Made { list: PlateList; shapes: PlateLoop[][]; dxf: string; d: SkpDoc }
function made(m: Model): Made {
  const b = vffOf(m);
  const d = createDoc('a.skp', b.length, { scene: skpToScene(b, { name: 'a.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'a.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  return { list: r.plates as PlateList, shapes: r.shapes!, dxf: new TextDecoder().decode(r.data), d };
}
/** 선반(세 변에 띠), 구멍 둘레에만 띠가 있는 판, 아래 변의 절반에만 띠가 있는 판, 띠가 없는 판 */
const PARTS = (unit = 2): Model =>
  scene([
    ['Shelf', box(1200, 400, [WHITE, BLACK, WHITE, none]), T(I), T(spin(90), 5000), T(I, 0, 0, 300)],
    ['Panel', box(700, 300, [none, none, none, none], WHITE), T(I, 2000)],
    ['Half', box(600, 280, [WHITE, none, none, none, none], none, [[0, 0], [300, 0], [600, 0], [600, 280], [0, 280]]), T(I, 3000)],
    ['Plain', box(500, 250, [none, none, none, none]), T(I, 4000)],
  ], MATS, unit);
const at = made(PARTS());
const drain = <X>(steps: Generator<void, X>): X => {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
};
const view = (thick: Record<string, number> = {}, names = Object.keys(thick), m = at): EdgeView => {
  for (const n of names) saveEdge(localStorage, n, true);
  for (const [n, mm] of Object.entries(thick)) saveThick(localStorage, n, mm);
  const v = new EdgeView(m.d);
  v.set(m.list, m.shapes);
  return v;
};
const TAPES = { White: 1, Black: 0.45 };
async function inLanguage<X>(code: string, run: () => X | Promise<X>): Promise<X> {
  const was = location.pathname + location.search;
  const root = document.body.appendChild(document.createElement('div'));
  let dispose: (() => void) | undefined;
  try {
    history.replaceState(null, '', `/opencad-skp/${code}/`);
    dispose = await installLocalization(root);
    return await run();
  } finally {
    dispose?.();
    root.remove();
    history.replaceState(null, '', was);
  }
}
const LANGS = ['en', 'de', 'ja', 'zh-CN'] as const;
beforeEach(() => {
  resetEdges();
  localStorage.clear();
});
afterEach(() => document.body.replaceChildren());

const lines = (v: EdgeView): string[] => at.list.rows.map((r, i) => plateDetails(r, at.d.units, v.chosen, v.cut(i)).map(mixText).filter((s) => !/^(재질|구멍)/.test(s)).join(' · '));
const csv = (v: EdgeView, code = 'ko'): string => platesCsv(at.list, at.d.units, code, v.chosen, v);
const cells = (text: string): string[][] => text.replace('\ufeff', '').trimEnd().split('\r\n').map((l) => [...`,${l}`.matchAll(/,(?:"([^"]*)"|([^,]*))/g)].map((c) => c[1] ?? c[2]!));
const free = (): boolean => false;
const labels = (v: EdgeView): ReturnType<typeof labelTexts> => labelTexts(at.list, at.d.units, free, v.chosen, (row) => v.cut(row));
/** 고리를 두른 네모(왼쪽 아래와 크기) */
const around = (pts: readonly P2[]): { at: P2; size: P2 } => {
  const [x, y] = [0, 1].map((k) => pts.map((p) => p[k]!)) as [number[], number[]];
  const lo: P2 = [Math.min(...x), Math.min(...y)];
  return { at: lo, size: [Math.max(...x) - lo[0], Math.max(...y) - lo[1]].map((v) => +v.toFixed(2)) as P2 };
};
const rings = (f: DxfFile, layer: string): { at: P2; size: P2 }[] => f.rings.filter((r) => r.closed && r.layer === layer).map((r) => around(r.pts!));

describe('575차 재단 크기 — 목록·CSV·이름표·DXF가 같은 것을 말한다', () => {
  it('두께를 넣지 않으면(고르기만 했거나 0) 글자까지 전과 같다', () => {
    const v = view({ White: 0 }, ['White', 'Black']);
    expect([v.cutting, v.cut(0), v.rows(at.list.rows) === at.list.rows, v.legend(), localStorage.getItem(EDGE_KEY)!.includes('"t"')]).toEqual([false, null, true, ['EDGE_1 = White', 'EDGE_2 = Black'], false]);
    expect(at.list.rows.map((r, i) => plateDetails(r, at.d.units, v.chosen, v.cut(i)))).toEqual(at.list.rows.map((r) => plateDetails(r, at.d.units, v.chosen)));
    expect(csv(v)).toBe(platesCsv(at.list, at.d.units, 'ko', v.chosen));
    expect(csv(v).split('\r\n')[0]).toContain('"개수","길이","폭","두께"');
    expect(labels(v)).toEqual(labelTexts(at.list, at.d.units, free, v.chosen));
    // 고른 것도 없으면 DXF는 워커의 것과 같다
    resetEdges();
    localStorage.clear();
    const plain = view();
    expect(drain(plain.dxf(at.shapes)).text).toBe(at.dxf);
    expect(plain.pieces()).toEqual(at.shapes);
  });
  it('마감 크기와 재단 크기를 나란히. 셈하지 못한 부품은 까닭을 적고, 띠가 없는 부품은 두 크기가 같다', () => {
    const v = view(TAPES);
    expect(lines(v)).toEqual([
      '마감 1200 × 400 × 18 mm · 재단 1199.55 × 398 × 18 mm · 엣지 White: 위쪽 변 1200, 아래쪽 변 1200 mm · 엣지 Black: 오른쪽 변 400 mm',
      // 창(200 × 100)의 둘레에 붙인 1 mm만큼 재단한 판의 창은 크다
      '마감 700 × 300 × 18 mm · 재단 700 × 300 × 18 mm · 엣지 White: 안쪽 구멍 둘레 600 mm · 넓은 면 둥글지 않은 관통 구멍 1개: 길이 200, 폭 100 mm(재단한 판에서는 구멍 길이 202, 폭 102)',
      expect.stringMatching(/^마감 600 × 280 × 18 mm · 재단 크기를 셈하지 못함\(변의 일부에만 엣지가 있음\) · 엣지 White: (위쪽|아래쪽) 변 600 가운데 300 mm$/),
      '마감 500 × 250 × 18 mm · 재단 500 × 250 × 18 mm',
    ]);
    const [head, ...rows] = cells(csv(v));
    expect(head!.slice(2, 9)).toEqual(['개수', '마감 길이', '마감 폭', '재단 길이', '재단 폭', '두께', '단위']);
    expect(rows.map((l) => l.slice(1, 9).join())).toEqual(['Shelf,3,1200,400,1199.55,398,18,mm', 'Panel,1,700,300,700,300,18,mm', 'Half,1,600,280,,,18,mm', 'Plain,1,500,250,500,250,18,mm', '엣지 길이의 합,,,,,,1,mm', '엣지 길이의 합,,,,,,0.45,mm']);
    const note = head!.indexOf('비고');
    expect(rows.map((l) => l[note])).toEqual(['', '', '재단 크기를 셈하지 못함(변의 일부에만 엣지가 있음)', '', '부품이 아님', '부품이 아님']);
    expect(new Set([head!, ...rows].map((l) => l.length)).size).toBe(1);
    // 이름표: 두 줄로. 그림은 마감 모양에 굵은 엣지(구멍 둘레도)
    const texts = labels(v);
    expect([texts[0]!.size, texts[0]!.cut, texts[4]!.cut]).toEqual(['마감 1200 × 400 × 18 mm', '재단 1199.55 × 398 × 18 mm', '재단 크기를 셈하지 못함']);
    const P = { paper: 'a4p', cols: 3, rows: 8, width: 62, height: 32, gapX: 2, gapY: 2, skip: 0 };
    const sheet = labelSheet(texts, at.shapes, at.list, P, (row) => v.loops(row));
    const two = [...sheet.querySelector('.label')!.querySelectorAll<HTMLElement>('.label-size')];
    expect([two.map((x) => x.textContent), two[0]!.style.fontSize === two[1]!.style.fontSize]).toEqual([[texts[0]!.cut, texts[0]!.size], true]);
    // 칸 안에서 서로 겹치지 않는다
    const tops = [...sheet.querySelector('.label')!.children].flatMap((x) => { const s = (x as HTMLElement).style; return x.classList.contains('label-pic') ? [] : [[parseFloat(s.top), parseFloat(s.top) + parseFloat(s.height), parseFloat(s.left)]]; });
    expect(tops.filter(([y0, , x], i) => tops.some(([z0, z1, w], j) => j < i && x === w && y0! < z1! - 1e-6 && y0! >= z0!))).toEqual([]);
    const bold = [...sheet.querySelectorAll('symbol')].map((s) => [...s.querySelectorAll('path')].slice(1).map((p) => p.getAttribute('d')!.match(/M/g)!.length));
    expect(bold).toEqual([[3], [4], [1], []]);
  });
  it('DXF: 자르는 윤곽은 재단 크기, 마감 윤곽은 FINISH에 겹쳐 둔다. 셈하지 못한 부품에는 자르는 윤곽이 없다', () => {
    const v = view(TAPES);
    const f = readDxf(drain(v.dxf(at.shapes)).text);
    const was = readDxf(at.dxf);
    expect(f.layers.filter((x) => !was.layers.includes(x)).sort()).toEqual(['EDGE_1', 'EDGE_2', 'FINISH']);
    const [cut, finish] = [rings(f, 'OUTLINE'), rings(f, 'FINISH')];
    expect(cut.map((x) => x.size)).toEqual([[1199.55, 398], [700, 300], [500, 250]]);
    // 마감 윤곽은 재단과 다른 고리만: 선반과, 커진 구멍, 셈하지 못한 판
    expect(finish.map((x) => x.size)).toEqual([[1200, 400], [200, 100], [600, 280]]);
    expect(rings(f, 'HOLES').map((x) => x.size)).toEqual([[202, 102]]);
    // 겹쳐 놓았다: 재단 윤곽은 마감 윤곽의 왼쪽 아래에서 (0, 1) 들어온 자리다
    expect([0, 1].map((k) => +(cut[0]!.at[k]! - finish[0]!.at[k]!).toFixed(4))).toEqual([0, 1]);
    // 붙일 자리는 재단 윤곽의 변 위다: 선반의 세 변, 구멍의 네 변, 절반만 붙은 변은 마감 자리 그대로
    const long = f.open.map(([a, b]) => +Math.hypot(a![0] - b![0], a![1] - b![1]).toFixed(2)).sort((a, b) => a - b);
    expect(long).toEqual([102, 102, 202, 202, 300, 398, 1199.55, 1199.55]);
    const said = f.texts.map((t) => t.text);
    expect(said).toEqual(expect.arrayContaining(['재단 1199.55 × 398 mm', '마감 1200 × 400 mm', '재단 크기를 셈하지 못함', '마감 600 × 280 mm', 'EDGE_1 = White · 1 mm', 'EDGE_2 = Black · 0.45 mm', 'FINISH = 마감 윤곽(자르는 선이 아님)']));
    // 글이 다른 부품의 윤곽이나 글과 겹치지 않는다
    const boxes = [...cut, ...finish.slice(0, 1), ...finish.slice(2)];
    expect(f.texts.filter((t) => boxes.some(({ at: [x, y], size: [w, d] }) => t.at[0] < x + w && t.at[0] + 1 > x && t.at[1] < y + d && t.at[1] + t.h > y))).toEqual([]);
    const spots = f.texts.map((t) => `${t.at[0].toFixed(1)},${(t.at[1] / t.h).toFixed(1)}`);
    expect(new Set(spots).size).toBe(spots.length);
  });
  it('인치 모형: 두께도 인치로 적고, 재단 크기는 그만큼 준다', () => {
    const m = made(PARTS(0));
    const v = view({ White: 25.4 / 16 }, ['White'], m);
    const el = document.createElement('div');
    v.render(el, () => undefined);
    expect([el.querySelector('.edge-thick .nest-field')!.textContent, el.querySelector<HTMLInputElement>('[data-thick]')!.value]).toEqual(['테이프 두께(in)', '0.0625']);
    expect(+((400 - (v.cut(0) as { size: number[] }).size[1]!) / 25.4).toFixed(4)).toBe(0.125);
    const f = readDxf(drain(v.dxf(m.shapes)).text);
    expect(rings(f, 'OUTLINE')[0]!.size).toEqual([1200, 400 - 25.4 / 8].map((x) => +(x / 25.4).toFixed(2)));
  });
});

describe('575차 두께 칸', () => {
  const shown = (v: EdgeView): { el: HTMLElement; input: (k: number) => HTMLInputElement; type: (k: number, s: string) => void; trims: () => number } => {
    const el = document.body.appendChild(document.createElement('div'));
    let n = 0;
    v.render(el, () => undefined, () => void n++);
    const input = (k: number): HTMLInputElement => el.querySelector<HTMLInputElement>(`[data-thick="${k}"]`)!;
    return { el, input, trims: () => n, type: (k, s) => { input(k).value = s; input(k).dispatchEvent(new Event('input')); } };
  };
  it('고른 재질에만 칸이 있고, 칠 때마다 바로 반영하며, 읽을 수 없으면 알리고 앞 값을 기억에 둔다', () => {
    const v = view({}, ['White']);
    const { el, input, type, trims } = shown(v);
    const status = el.querySelector<HTMLElement>('.edge-cuts')!;
    expect([el.querySelectorAll('[data-thick]').length, input(0).value, status.hidden, el.querySelector('.edge-thick')!.getAttribute('aria-label')]).toEqual([1, '0', true, 'White']);
    expect(el.textContent).toContain('테이프의 두께를 빼지 않았습니다');
    type(0, '1');
    expect([v.cut(0), trims(), status.hidden, status.textContent]).toEqual([{ size: [1200, 398] }, 1, false, '재단 크기를 셈한 부품 3종 · 셈하지 못한 부품 1종']);
    expect(el.textContent).not.toContain('테이프의 두께를 빼지 않았습니다');
    expect(el.textContent).toContain('구멍과 홈의 자리와 깊이는 마감 크기의 끝에서 잰 것이고,');
    // 값이 그대로면 다시 그리지 않는다
    type(0, '1.0');
    expect(trims()).toBe(1);
    type(0, '1.x');
    const error = el.querySelector<HTMLElement>('.nest-error')!;
    expect([v.cut(0), v.cut(3), input(0).getAttribute('aria-invalid'), input(0).getAttribute('aria-describedby') === error.id, error.hidden, trims()]).toEqual([{ why: '테이프의 두께를 읽을 수 없음' }, { size: [500, 250] }, 'true', true, false, 2]);
    expect(loadThick(localStorage, ['White']).get('White')).toBe(1);
    type(0, '');
    expect([v.cutting, error.hidden, input(0).hasAttribute('aria-invalid'), status.hidden]).toEqual([false, true, false, true]);
    type(0, '-1');
    expect(error.hidden).toBe(false);
  });
  it('기억: 다시 열어도 고른 재질과 두께가 남고, 고르지 않은 재질의 두께는 쓰지 않는다. 막히면 이번 창에서만', () => {
    view({ White: 1.5, Black: 2 });
    resetEdges();
    const again = new EdgeView(at.d);
    again.set(at.list, at.shapes);
    expect([again.tape('White'), again.tape('Black'), again.cut(0)]).toEqual([1.5, 2, { size: [1198, 397] }]);
    saveEdge(localStorage, 'Black', false);
    again.set(at.list, at.shapes);
    expect([again.tape('Black'), again.cut(0)]).toEqual([0, { size: [1200, 397] }]);
    // 재질의 이름은 저장하지 않는다
    expect(/White|Black/.test(localStorage.getItem(EDGE_KEY)!)).toBe(false);
    resetEdges();
    const full = { getItem: () => null, setItem: () => { throw new Error('막힘'); } } as unknown as Storage;
    saveThick(full, 'White', 0.8);
    expect([loadThick(full, ['White', 'Black']).get('White'), loadThick(null, ['Black']).size]).toEqual([0.8, 0]);
  });
});

describe('575차 원판에 앉히기', () => {
  const laid = async (v: EdgeView, m = at): Promise<{ nest: NestView; plan: NestPlan; el: HTMLElement; draw: () => void }> => {
    const nest = new NestView({ show: () => undefined, track: () => undefined }, m.d, v);
    nest.set(m.list, m.shapes);
    const el = document.body.appendChild(document.createElement('div'));
    const draw = (): void => { el.replaceChildren(); nest.render(el); };
    draw();
    el.querySelector<HTMLFormElement>('form')!.requestSubmit();
    const plan = await vi.waitFor(() => { const { plan } = nest as unknown as { plan: NestPlan | null }; if (!plan) throw new Error('앉히는 중'); return plan; }, { interval: 5 });
    draw();
    return { nest, plan, el, draw };
  };
  const sheets = (plan: NestPlan): string[] => plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces.map((p) => `${p.row}:${[p.dx, p.dy].sort((a, b) => b - a).map((x) => +x.toFixed(3)).join('×')}`))).sort();
  it('재단 크기로 앉히고 CSV·DXF·배치도가 그것을 말한다. 두께가 바뀌면 앞 배치를 버린다', async () => {
    const v = view(TAPES);
    const { plan, el, nest, draw } = await laid(v);
    expect(sheets(plan)).toEqual(['0:1199.55×398', '0:1199.55×398', '0:1199.55×398', '1:700×300', '2:600×280', '3:500×250']);
    expect(el.textContent).toContain('엣지 테이프의 두께를 뺀 재단 크기로 앉혔습니다.');
    expect(el.textContent).toContain('재단 크기를 셈하지 못한 부품은 마감 크기로 앉혔습니다.');
    // 배치도: 붙은 변이 굵다 — 선반 셋의 세 변, 구멍의 네 변, 반만 붙은 변
    expect([...el.querySelectorAll('.nest-edge')].reduce((n, x) => n + x.getAttribute('d')!.match(/M/g)!.length, 0)).toBe(3 * 3 + 4 + 1);
    const [head, ...rows] = cells(nestCsv(plan, v.rows(at.list.rows), at.d.units, 'ko', 'mm', { edging: v.chosen, cut: (row) => v.cut(row) }));
    expect([head!.slice(6, 8), head!.at(-1), new Set([head!, ...rows].map((l) => l.length)).size]).toEqual([['재단 가로', '재단 세로'], '엣지', 1]);
    const [shelf, half] = ['Shelf', 'Half'].map((n) => rows.find((l) => l[2] === n)!);
    expect([shelf!.at(-1), half!.join().includes('재단 크기를 셈하지 못해 마감 크기로 앉힘')]).toEqual(['엣지 White: 위쪽 변 1200, 아래쪽 변 1200 mm · 엣지 Black: 오른쪽 변 400 mm', true]);
    // 두께를 바꾸면
    saveThick(localStorage, 'White', 2);
    v.set(at.list, at.shapes);
    draw();
    expect([(nest as unknown as { plan: unknown }).plan, el.querySelector('.nest-sheets')]).toEqual([null, null]);
  });
  it('배치 DXF: 자르는 윤곽이 원판 위의 재단 크기이고 서로 겹치지 않는다. 셈하지 못한 부품은 마감 윤곽만', async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const made0 = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:a');
    const gone = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      const { el } = await laid(view(TAPES));
      el.querySelector<HTMLElement>('.nest-dxf')!.click();
      await vi.waitFor(() => expect(made0).toHaveBeenCalled(), { interval: 5 });
      const f = readDxf(await new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.readAsText(made0.mock.calls[0]![0] as Blob); }));
      const [cut, finish] = [rings(f, 'OUTLINE'), rings(f, 'FINISH')];
      const flat = ({ size }: { size: P2 }): string => [...size].sort((a, b) => b - a).join('×');
      expect([cut.map(flat).sort(), finish.map(flat), rings(f, 'HOLES').map(flat)]).toEqual([['1199.55×398', '1199.55×398', '1199.55×398', '500×250', '700×300'], ['600×280'], ['202×102']]);
      const all = [...cut, ...finish];
      expect(all.filter((a, i) => all.some((b, j) => j < i && [0, 1].every((k) => a.at[k]! < b.at[k]! + b.size[k]! - 0.01 && b.at[k]! < a.at[k]! + a.size[k]! - 0.01)))).toEqual([]);
      // 붙은 변은 원판 위의 재단 윤곽(셈하지 못한 부품은 마감 윤곽)의 꼭짓점을 잇는다
      const corner = new Set(f.rings.flatMap((r) => r.pts ?? []).map((p) => p.map((v) => v.toFixed(2)).join()));
      expect(f.open.filter((l) => !l.every((p) => corner.has(p.map((v) => v.toFixed(2)).join())))).toEqual([]);
      expect(f.open.map(([a, b]) => +Math.hypot(a![0] - b![0], a![1] - b![1]).toFixed(2)).sort((a, b) => a - b)).toEqual([102, 102, 202, 202, 300, 398, 398, 398, ...Array<number>(6).fill(1199.55)]);
      expect(f.texts.map((t) => t.text)).toEqual(expect.arrayContaining(['EDGE_1 = White · 1 mm', 'EDGE_2 = Black · 0.45 mm', 'FINISH = 마감 윤곽(자르는 선이 아님)']));
    } finally {
      for (const x of [click, made0, gone]) x.mockRestore();
    }
  });
  it('엣지를 고르기만 하면 크기는 전과 같고, 배치도의 굵은 선과 CSV의 끝 칸만 더해진다. 고르지 않으면 둘 다 없다', async () => {
    const v = view({}, ['White']);
    const { plan, el } = await laid(v);
    expect([sheets(plan)[0], el.textContent!.includes('재단 크기로'), el.querySelectorAll('.nest-edge').length > 0]).toEqual(['0:1200×400', false, true]);
    const plain = nestCsv(plan, at.list.rows, at.d.units, 'ko');
    const edged = nestCsv(plan, at.list.rows, at.d.units, 'ko', 'mm', { edging: v.chosen, cut: (row) => v.cut(row) });
    expect([plain.includes('엣지'), cells(edged).map((l) => l.slice(0, -1)), cells(edged).map((l) => l.at(-1)).filter(Boolean).length]).toEqual([false, cells(plain), 6]);
    resetEdges();
    localStorage.clear();
    expect((await laid(view())).el.querySelector('.nest-edge')).toBeNull();
  });
});

describe('575차 붙는 자리의 엣지', () => {
  /** 옆판 둘 사이의 선반: 왼쪽 짧은 변에는 White, 오른쪽에는 없다. 그 앞에 옆면끼리 댄 판 */
  const m = made(scene([
    ['Side', box(700, 400, [none, none, none, none]), T([0, 0, -1, 0, 1, 0, 1, 0, 0], 0, 0, 0), T([0, 0, -1, 0, 1, 0, 1, 0, 0], 918, 0, 0)],
    ['Shelf', box(900, 400, [BLACK, none, none, WHITE]), T(I, 0, 0, 300)],
    ['Strip', box(900, 100, [none, none, BLACK, none]), T(I, 0, -100, 300)],
  ], MATS));
  const said = (...names: string[]): string[] => joinRows(m.list).map((x) => joinDetails(m.list, x, String, String, 'mm', new Set(names)).map(mixText).join(' · '));
  it('옆면을 댄 변에 고른 재질이 있을 때만 적는다. 옆면끼리 댄 자리는 어느 판의 변인지도', () => {
    expect(m.list.joins!.map((j) => [j.kind, j.rims]).sort()).toEqual([['edge', undefined], ['edge', { a: ['White'] }], ['ends', { a: ['Black'], b: ['Black'] }]]);
    expect(said().some((s) => s.includes('엣지'))).toBe(false);
    expect(said('White').filter((s) => s.includes('엣지'))).toEqual(['옆면을 넓은 면에 댐 · 400 × 18 mm · 붙는 변에 엣지 White']);
    expect(said('Black').filter((s) => s.includes('엣지'))).toEqual([expect.stringMatching(/^옆면끼리 댐 · 900 × 18 mm · 붙는 변에 엣지 Black: \d\. (Shelf|Strip) · 붙는 변에 엣지 Black: \d\. (Shelf|Strip)$/)]);
    expect(joinsCsv(m.list, m.d.units, 'ko', new Set(['White'])).match(/붙는 변에 엣지 White/g)).toHaveLength(1);
    expect(joinsCsv(m.list, m.d.units, 'ko')).not.toContain('엣지');
  });
});

describe('575차 네 언어', () => {
  it('목록·CSV·이름표·DXF의 글·배치·붙는 자리·두께 칸에 한국어가 남지 않는다', async () => {
    const joined = made(scene([['Side', box(700, 400, [none, none, none, none]), T([0, 0, -1, 0, 1, 0, 1, 0, 0], 0, 0, 0)], ['Shelf', box(900, 400, [none, none, none, WHITE]), T(I, 0, 0, 300)], ['Strip', box(900, 100, [none, none, WHITE, none]), T(I, 0, -100, 300)]], MATS));
    const heads: Record<string, string> = { en: 'Finished 1200 × 400 × 18 mm|Cut 1199.55 × 398 × 18 mm', de: 'Fertigmaß 1200 × 400 × 18 mm|Zuschnitt 1199.55 × 398 × 18 mm', ja: '仕上がり 1200 × 400 × 18 mm|切断 1199.55 × 398 × 18 mm', 'zh-CN': '成品 1200 × 400 × 18 mm|开料 1199.55 × 398 × 18 mm' };
    for (const code of LANGS)
      await inLanguage(code, async () => {
        resetEdges();
        localStorage.clear();
        const v = view(TAPES);
        const el = document.createElement('div');
        document.body.append(el);
        v.render(el, () => undefined);
        const nest = new NestView({ show: () => undefined, track: () => undefined }, at.d, v);
        nest.set(at.list, at.shapes);
        const box0 = document.body.appendChild(document.createElement('div'));
        nest.render(box0);
        box0.querySelector<HTMLFormElement>('form')!.requestSubmit();
        const plan = await vi.waitFor(() => { const { plan } = nest as unknown as { plan: NestPlan | null }; if (!plan) throw new Error('앉히는 중'); return plan; }, { interval: 5 });
        box0.replaceChildren();
        nest.render(box0);
        const texts = [
          ...at.list.rows.flatMap((r, i) => plateDetails(r, at.d.units, v.chosen, v.cut(i)).map(mixText)), csv(v, code), drain(v.dxf(at.shapes)).text.replace(/\\U\+([0-9A-F]{4})/g, (_, x: string) => String.fromCharCode(parseInt(x, 16))),
          ...labels(v).flatMap((t) => [t.size, t.cut!]), nestCsv(plan, v.rows(at.list.rows), at.d.units, code, 'mm', { edging: v.chosen, cut: (row) => v.cut(row) }),
          ...Object.values(WHYS).map((why) => mixText(plateDetails(at.list.rows[0]!, at.d.units, undefined, { why })[1]!)),
          joinsCsv(joined.list, joined.d.units, code, new Set(['White'])),
        ];
        expect([code, texts.filter((x) => /[가-힣]/.test(x))]).toEqual([code, []]);
        expect(plateDetails(at.list.rows[0]!, at.d.units, v.chosen, v.cut(0)).slice(0, 2).map(mixText).join('|')).toBe(heads[code]);
      });
  });
});
