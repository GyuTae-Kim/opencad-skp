// @vitest-environment jsdom
/**
 * 574차: 옆면 재질의 변과 엣지(src/app/edgeview.ts·edgestore.ts·platetext.ts), 이름표 용지의 기억(labelstore.ts), 비치는 모서리(plateglow.ts) — 앱을 띄우지 않고 셈한 목록으로.
 * 어느 변에 얼마나 있는지의 셈은 tests/convert/rims574.test.ts, 앱에 이은 것(고르기 · 초점 · 저장 · 줄을 누른 강조)은 platesview563 시험의 574차 묶음이 본다
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { EDGE_KEY, loadEdges, resetEdges, saveEdge } from '../../src/app/edgestore';
import { edgeMats, EdgeView } from '../../src/app/edgeview';
import { exportScope } from '../../src/app/exportparts';
import { installLocalization, mixText } from '../../src/app/i18n';
import { LABEL_FIRST, LABEL_KEY, loadLabels, readLabels, saveLabels, type LabelTyped } from '../../src/app/labelstore';
import { labelSheet, labelTexts } from '../../src/app/labelview';
import { creases } from '../../src/app/plateglow';
import { plateDetails, platesCsv } from '../../src/app/platesview';
import { rimSaid } from '../../src/app/platetext';
import type { PlateList, PlateLoop, PlateRim, PlateRimSpan } from '../../src/app/protocol';
import { versusCsv, versusSay, versusSheet } from '../../src/app/versusview';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { nestSteps } from '../../src/convert/nest';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type DxfFile, readDxf } from '../dxfread';
import { I, type P2, rect, spin, T } from '../plateents';
import { panelEnts } from '../riments';
import { type Ents, type Model, type V, vffOf } from '../twowriters';
import { compared, scene } from '../versusents';

const NAMES = ['Oak', 'White', 'Black'];
const MATS = { materials: NAMES.map((name) => ({ name, rgb: [180, 150, 100] as V })) };
const [OAK, WHITE, BLACK] = [0, 1, 2];
const none = undefined;
/** 네모난 판: sides는 아래·오른쪽·위·왼쪽 변의 재질, hole은 네모난 관통 구멍의 재질 */
type Sides = readonly (number | undefined)[];
const box = (w: number, d: number, sides: Sides, hole?: number): Ents =>
  panelEnts({
    outline: rect(w, d), levels: [{ z: 0 }, { z: 18 }], paint: sides.map((out) => [{ out }]), top: { out: OAK }, bottom: { out: OAK },
    holes: hole === undefined ? [] : [{ pts: [[200, 100], [200, 200], [400, 200], [400, 100]], paint: Array.from({ length: 4 }, () => ({ out: hole })) }],
  });
interface Made { list: PlateList; shapes: PlateLoop[][]; dxf: string; d: SkpDoc }
function made(m: Model): Made {
  const b = vffOf(m);
  const d = createDoc('a.skp', b.length, { scene: skpToScene(b, { name: 'a.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'a.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  return { list: r.plates as PlateList, shapes: r.shapes!, dxf: new TextDecoder().decode(r.data), d };
}
const PARTS = (unit = 2): Model =>
  scene([
    ['Shelf', box(1200, 400, [WHITE, BLACK, WHITE, none]), T(I), T(spin(90), 5000), T(I, 0, 0, 300)],
    ['Panel', box(700, 300, [OAK, OAK, OAK, OAK], WHITE), T(I, 2000)],
    ['Plain', box(500, 250, [none, none, none, none]), T(I, 4000)],
  ], MATS, unit);
/** 닫힌 것(윤곽·구멍)만 */
const closed = (f: DxfFile): DxfFile['rings'] => f.rings.filter((r) => r.closed);
const drain = <X>(steps: Generator<void, X>): X => {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
};
/** 다른 언어로 하고 되돌린다 */
async function inLanguage<X>(code: string, run: () => X): Promise<X> {
  const was = location.pathname + location.search;
  const root = document.body.appendChild(document.createElement('div'));
  let dispose: (() => void) | undefined;
  try {
    history.replaceState(null, '', `/opencad-skp/${code}/`);
    dispose = await installLocalization(root);
    return run();
  } finally {
    dispose?.();
    root.remove();
    history.replaceState(null, '', was);
  }
}
const LANGS = ['en', 'de', 'ja', 'zh-CN'] as const;
const store = (raw?: string): Storage & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  if (raw !== undefined) for (const k of [EDGE_KEY, LABEL_KEY]) m.set(k, raw);
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage & { m: Map<string, string> };
};
beforeEach(() => {
  resetEdges();
  localStorage.clear();
});
afterEach(() => document.body.replaceChildren());
const at = made(PARTS());
const lines = (edging?: ReadonlySet<string>): string[] => at.list.rows.map((r) => plateDetails(r, at.d.units, edging).map(mixText).slice(1).join(' · '));

describe('574차 옆면 재질의 변 — 글과 CSV', () => {
  it('고르지 않아도 넓은 면과 다른 옆면 재질은 변마다 길이를 적고, 고르면 「엣지」로 적는다', () => {
    expect(lines()).toEqual(['재질 Oak · 옆면 재질 White: 위쪽 변 1200, 아래쪽 변 1200 mm · 옆면 재질 Black: 오른쪽 변 400 mm', '재질 Oak · 옆면 재질 White: 안쪽 구멍 둘레 600 mm · 넓은 면 둥글지 않은 관통 구멍 1개: 길이 200, 폭 100 mm', '재질 Oak']);
    expect(lines(new Set(['Black', 'Oak']))).toEqual(['재질 Oak · 옆면 재질 White: 위쪽 변 1200, 아래쪽 변 1200 mm · 엣지 Black: 오른쪽 변 400 mm', '재질 Oak · 엣지 Oak: 둘레 모두 2000 mm · 옆면 재질 White: 안쪽 구멍 둘레 600 mm · 넓은 면 둥글지 않은 관통 구멍 1개: 길이 200, 폭 100 mm', '재질 Oak']);
  });
  it('변의 일부, 두께의 일부, 여러 토막, 비스듬한 변, 휜 변, 낱개마다 다른 것', () => {
    const s = (side: PlateRimSpan['side'], len: number, edge = len, thin?: true): PlateRimSpan => ({ side, len, edge, segs: [], ...(thin ? { thin } : {}) });
    const say = (spans: PlateRimSpan[], o: Partial<PlateRim> = {}): string => mixText(rimSaid({ len: 1, spans, ...o }, (v) => String(v)));
    expect([
      say([s(2, 600, 1200)]), say([s(2, 1200, 1200, true)]), say([s(2, 300, 1200, true), s(2, 200, 400), s(0, 50)]), say([s(4, 80)]), say([s(4, 80), s(4, 90), s(4, 10, 10, true), s(5, 31.4), s(5, 31.4)]), say([s(3, 7)], { inner: 20, vary: true }),
    ]).toEqual([
      '위쪽 변 1200 가운데 600', '위쪽 변 1200(두께의 일부만)', '위쪽 변 1200 가운데 300(두께의 일부만) + 400 가운데 200, 왼쪽 변 50', '비스듬한 변 80', '비스듬한 변 2곳 170, 비스듬한 변 10(두께의 일부만), 휜 변 2곳 62.8', '아래쪽 변 7, 안쪽 구멍 둘레 20(낱개마다 다름)',
    ]);
  });
  it('CSV: 끝 칸에 변마다의 길이, 고른 것이 있으면 길이의 두 칸과 재질마다의 합', () => {
    const all = (edging?: ReadonlySet<string>): string[][] => platesCsv(at.list, at.d.units, 'ko', edging).trimEnd().split('\r\n').map((l) => [...`,${l.replace('\ufeff', '')}`.matchAll(/,(?:"([^"]*)"|([^,]*))/g)].map((c) => c[1] ?? c[2]!));
    const cells = (edging?: ReadonlySet<string>): string[][] => all(edging).map((l) => l.slice(12));
    expect(cells()).toEqual([['비고', '넓은 면 가공', '옆면 재질의 변'], ['', '', '옆면 재질 White: 위쪽 변 1200, 아래쪽 변 1200 mm · 옆면 재질 Black: 오른쪽 변 400 mm'], ['', '넓은 면 둥글지 않은 관통 구멍 1개: 길이 200, 폭 100 mm', '옆면 재질 White: 안쪽 구멍 둘레 600 mm'], ['', '', '']]);
    expect(cells(new Set(['White', 'Black'])).map((l) => [l[0], ...l.slice(3)])).toEqual([['비고', '엣지 길이(1개)', '엣지 길이(모두)'], ['', '2800', '8400'], ['', '0', '0'], ['', '0', '0'], ['부품이 아님', '', '7200'], ['부품이 아님', '', '1200']]);
    const sums = all(new Set(['White', 'Black']));
    expect(sums.slice(-2).map((l) => l.slice(0, 9).join())).toEqual([',엣지 길이의 합,,,,,mm,,White', ',엣지 길이의 합,,,,,mm,,Black']);
    // 안쪽 구멍의 둘레는 합에 넣지 않으므로 합계 줄에도 따로 적는다
    expect(sums.slice(-2).map((l) => l[14])).toEqual(['안쪽 구멍 둘레 600 mm', '']);
    // 칸의 수는 줄마다 같다
    expect(new Set(sums.map((l) => l.length))).toEqual(new Set([17]));
  });
  it('옆면에 재질이 없거나 넓은 면과 같은 모형은 목록과 CSV가 전과 같다', () => {
    const { list, d } = made(scene([['Plain', box(500, 250, [none, none, none, none]), T(I)], ['Panel', box(700, 300, [OAK, OAK, OAK, OAK]), T(I, 2000)]], MATS));
    expect(list.rows.map((r) => plateDetails(r, d.units).map(mixText).join(' · '))).toEqual(['700 × 300 × 18 mm · 재질 Oak', '500 × 250 × 18 mm · 재질 Oak']);
    expect(platesCsv(list, d.units, 'ko')).toBe('\ufeff"번호","이름","개수","길이","폭","두께","단위","재질","옆면 재질","태그","관통 구멍","홈 깊이","비고"\r\n1,"Panel",1,700,300,18,"mm","Oak","","Layer0",0,"",""\r\n2,"Plain",1,500,250,18,"mm","Oak","","Layer0",0,"",""\r\n');
  });
});

describe('574차 엣지로 셀 재질 고르기', () => {
  const view = (m = at): { v: EdgeView; el: () => HTMLElement; changed: number[] } => {
    const v = new EdgeView(m.d);
    v.set(m.list);
    const changed: number[] = [];
    return { v, changed, el: () => { const el = document.createElement('div'); v.render(el, (i) => changed.push(i)); return el; } };
  };
  it('재질마다 부품 수와 길이의 합을 긴 것부터. 처음에는 아무것도 고르지 않고, 고른 것은 이 브라우저에 기억한다', () => {
    const { v, el, changed } = view();
    const box0 = el();
    expect([...box0.querySelectorAll('.edge-row')].map((x) => [x.querySelector('input')!.checked, x.querySelector('.name')!.textContent])).toEqual([
      [false, 'White부품 4개 · 길이의 합 7200 mm · 안쪽 구멍 둘레 600 mm'], [false, 'Oak부품 1개 · 길이의 합 2000 mm · 넓은 면에도 쓴 재질'], [false, 'Black부품 3개 · 길이의 합 1200 mm'],
    ]);
    expect([v.chosen.size, v.layers(), v.legend(), box0.querySelector('.edge-layers')]).toEqual([0, [], [], null]);
    const black = box0.querySelector<HTMLInputElement>('[data-edge="2"]')!;
    black.checked = true;
    black.dispatchEvent(new Event('change'));
    expect([changed, [...v.chosen], v.layers(), el().querySelector('.edge-layers')!.textContent]).toEqual([[2], ['Black'], [['Black', 'EDGE_1']], '엣지로 고른 변은 DXF와 배치 DXF에 따로 둡니다. 도면층: EDGE_1 = Black']);
    // 다시 열어도, 다른 파일에서도. 이름은 저장하지 않는다
    resetEdges();
    expect([[...view().v.chosen], /Black/.test(localStorage.getItem(EDGE_KEY)!)]).toEqual([['Black'], false]);
    // 앞 판에만 있는 재질도 고른 것으로
    saveEdge(localStorage, '옛 엣지', true);
    const row = { ...at.list.rows[0]!, rims: [{ mat: '옛 엣지', len: 1, all: 1, spans: [] }, { mat: 'White', len: 1, all: 1, spans: [] }] };
    expect([...view().v.edging([row])].sort()).toEqual(['Black', '옛 엣지']);
  });
  it('구멍의 둘레에만 칠한 재질은 길이의 합 없이 둘레만 적는다', () => {
    const m = made(scene([['Panel', box(700, 300, [none, none, none, none], BLACK), T(I)]], MATS));
    expect(view(m).el().querySelector('.edge-row .name')!.textContent).toBe('Black부품 1개 · 안쪽 구멍 둘레 600 mm');
  });
  it('옆면에 재질이 없으면 묶음도 없다', () => {
    const m = made(scene([['Plain', box(500, 250, [none, none, none, none]), T(I)]], MATS));
    expect([edgeMats(m.list.rows), view(m).el().children.length]).toEqual([[], 0]);
  });
  it('기억: 새로 고른 것부터 100개, 깨진 값은 버리고, 새 판의 값은 건드리지 않고, 막히면 이번 창에서만', () => {
    const s = store();
    for (let i = 0; i < 105; i++) saveEdge(s, `재질${i}`, true);
    saveEdge(s, '재질104', false);
    resetEdges();
    expect([...loadEdges(s, ['재질0', '재질4', '재질5', '재질103', '재질104'])]).toEqual(['재질5', '재질103']);
    const broken = ['', 'null', '[]', '3', '{"m":3}', '{"m":[1,null,"zz"]}'].map((raw) => {
      const t = store(raw);
      const none0 = loadEdges(t, ['가']).size;
      saveEdge(t, '가', true);
      resetEdges();
      return [none0, loadEdges(t, ['가']).size];
    });
    expect(broken).toEqual(Array.from({ length: 6 }, () => [0, 1]));
    const later = store('{"v":2,"m":"다른 꼴"}');
    saveEdge(later, '가', true);
    expect([later.m.get(EDGE_KEY), loadEdges(later, ['가']).size]).toEqual(['{"v":2,"m":"다른 꼴"}', 1]);
    resetEdges();
    const full = { getItem: () => null, setItem: () => { throw new Error('막힘'); } } as unknown as Storage;
    saveEdge(full, '가', true);
    expect([loadEdges(full, ['가', '나']).size, loadEdges(null, ['가']).size]).toEqual([1, 1]);
  });
});

describe('574차 DXF와 이름표', () => {
  const chosen = (...names: string[]): EdgeView => {
    for (const n of names) saveEdge(null, n, true);
    const v = new EdgeView(at.d);
    v.set(at.list);
    return v;
  };
  it('부품마다의 DXF: 고른 변을 열린 선으로 더하고, 그 밖은 워커가 만든 파일과 같다', () => {
    const none0 = chosen();
    // 고른 것이 없으면 화면이 만들어도 글자까지 같다(화면은 그때 워커의 파일을 그대로 쓴다)
    expect(drain(none0.dxf(at.shapes)).text).toBe(at.dxf);
    const v = chosen('White', 'Black');
    const { text } = drain(v.dxf(at.shapes));
    const [was, now] = [readDxf(at.dxf), readDxf(text)];
    expect(now.layers.filter((x) => !was.layers.includes(x))).toEqual(['EDGE_1', 'EDGE_2']);
    expect(closed(now)).toEqual(was.rings);
    expect(now.texts.slice(0, was.texts.length)).toEqual(was.texts);
    expect(now.texts.slice(was.texts.length).map((t) => t.text)).toEqual(['EDGE_1 = White', 'EDGE_2 = Black']);
    // 범례는 도형보다 위에
    expect(Math.min(...now.texts.slice(-2).map((t) => t.at[1]))).toBeGreaterThan(was.box[3]);
    // 고른 변은 첫 부품(1200 × 400)의 세 변이고 윤곽 위에 있다
    const [x0, y0] = [0, 1].map((k) => Math.min(...was.rings[0]!.pts!.map((p) => p[k]!))) as [number, number];
    const seg = (l: P2[]): string => l.map(([x, y]) => `${+(x - x0).toFixed(2)},${+(y - y0).toFixed(2)}`).sort().join(' ');
    const all = now.open.map(seg).sort();
    expect(all.filter((s) => /^(0|1200),/.test(s))).toEqual(['0,0 1200,0', '0,400 1200,400', '1200,0 1200,400']);
    // 575차: 둘째 부품의 네모난 관통 구멍의 둘레도(윤곽의 구멍과 같은 자리)
    const hole = was.rings.find((r) => r.layer === 'HOLES')!.pts!;
    expect(all.filter((s) => !/^(0|1200),/.test(s))).toEqual(hole.map((p, i) => seg([p, hole[(i + 1) % 4]!])).sort());
  });
  it('인치 모형도 같다', () => {
    const m = made(PARTS(0));
    const v = new EdgeView(m.d);
    v.set(m.list);
    // 윤곽은 이미 반올림한 좌표를 옮긴 것이라 마지막 자리(0.00001 in)까지는 다를 수 있다
    const flat = (t: string): number[] => closed(readDxf(t)).flatMap((r) => r.pts!.flat());
    const [was, same] = [flat(m.dxf), flat(drain(v.dxf(m.shapes)).text)];
    expect([m.list.unit, was.length, same.length, was.every((x, i) => Math.abs(x - same[i]!) < 1.5e-5)]).toEqual(['in', 32, 32, true]);
    saveEdge(null, 'Black', true);
    v.set(m.list);
    const now = readDxf(drain(v.dxf(m.shapes)).text);
    expect(now.open.map(([a, b]) => Math.hypot(a![0] - b![0], a![1] - b![1]).toFixed(3))).toEqual([(400 / 25.4).toFixed(3)]);
  });
  it('배치 DXF: 부품과 함께 돌려 옮긴 자리에, 맨 위에 어느 재질인지', () => {
    const v = chosen('White');
    const { rows, unit } = at.list;
    const plan = drain(nestSteps(rows, { length: 2800, width: 1000, turn: true, kerf: 3, trim: 10 }));
    const words = { names: rows.map((r) => r.names[0]!), sheet: (no: number): string => String(no), legend: v.legend() };
    const shapes = at.shapes.map((l, i) => [...l, ...v.loops(i)]);
    const [was, now] = [{ ...words, legend: undefined }, words].map((w, k) => readDxf(drain(nestDxfSteps(plan, k ? shapes : at.shapes, rows.map((r) => r.size), unit, w)))) as [ReturnType<typeof readDxf>, ReturnType<typeof readDxf>];
    expect([closed(now), now.texts.at(-1)!.text]).toEqual([closed(was), 'EDGE_1 = White']);
    // 부품 셋의 긴 변 둘씩과, 575차: 구멍의 네 변. 모두 어느 윤곽이나 구멍의 변과 같은 자리다
    const key = (a: P2, b: P2): string => [a, b].map((p) => p.map((c) => Math.round(c * 10)).join()).sort().join(' ');
    const sides = new Set(now.rings.filter((r) => r.closed).flatMap((r) => r.pts!.map((p, i) => key(p, r.pts![(i + 1) % r.pts!.length]!))));
    expect([now.open.map(([a, b]) => Math.round(Math.hypot(a![0] - b![0], a![1] - b![1]))).sort((a, b) => a - b), now.open.every(([a, b]) => sides.has(key(a!, b!)))]).toEqual([[100, 100, 200, 200, ...Array<number>(6).fill(1200)], true]);
  });
  it('이름표: 재질 칸에 「엣지 …」, 그림에 굵은 선. 고르지 않으면 전과 같다', () => {
    const P = { paper: 'a4p', cols: 3, rows: 8, width: 62, height: 32, gapX: 2, gapY: 2, skip: 0 };
    const free = (): boolean => false;
    const [plain, v] = [chosen(), chosen('Black')];
    const sheet = (e: EdgeView): HTMLElement => labelSheet(labelTexts(at.list, at.d.units, free, e.chosen), at.shapes, at.list, P, (row) => e.loops(row));
    expect(labelTexts(at.list, at.d.units, free, v.chosen).map((t) => t.mats)).toEqual(['Oak · 엣지 Black', 'Oak · 엣지 Black', 'Oak · 엣지 Black', 'Oak', 'Oak']);
    expect(sheet(plain).innerHTML).toBe(labelSheet(labelTexts(at.list, at.d.units, free), at.shapes, at.list, P).innerHTML);
    const thick = [...sheet(v).querySelectorAll('symbol')].map((s) => [...s.querySelectorAll('path')].slice(1).map((p) => [p.getAttribute('stroke-width'), p.getAttribute('d')]));
    expect(thick).toEqual([[['3.5', 'M1200 0L1200 -400']], [], []]);
  });
});

describe('574차 두 판에서 달라진 옆면 재질의 글', () => {
  it('재질마다 앞 판의 변 → 지금 변. 크기만 달라졌으면 칠한 변이 다를 때만 적는다', async () => {
    const at0 = (k: number): V => [0, 700 * k, 0];
    const parts = (l: [w: number, sides: Sides][]): Model => scene(l.map(([w, s], k) => [`P${k}`, box(w, 400, s), at0(k)]), MATS);
    const v = await compared(
      parts([[1000, [WHITE, none, none, none]], [1100, [WHITE, none, WHITE, none]], [1200, [WHITE, none, none, none]], [1300, [WHITE, none, none, none]], [1400, [none, none, none, none]]]),
      parts([[1000, [none, WHITE, none, none]], [1100, [WHITE, none, BLACK, none]], [1250, [none, none, WHITE, none]], [1350, [WHITE, WHITE, none, none]], [1400, [WHITE, WHITE, WHITE, WHITE]]]),
    );
    const said = (edging?: ReadonlySet<string>): string[] => v.items.map((x) => { const s = versusSay(v, { rows: v.now }, x, at.d.units, { edging }); return [mixText(s.name), ...(s.size ? [s.size] : []), ...s.diffs].map((m) => (typeof m === 'string' ? m : mixText(m))).join(' | ').replace(/위쪽|아래쪽/g, '긴'); }).sort();
    expect(said()).toEqual([
      'P0 | 1000 × 400 × 18 mm | 옆면 재질 White: 긴 변 1000 mm → 오른쪽 변 400 mm',
      'P1 | 1100 × 400 × 18 mm | 옆면 재질 Black: 없음 → 긴 변 1100 mm | 옆면 재질 White: 긴 변 1100, 긴 변 1100 mm → 긴 변 1100 mm',
      'P2 | 1200 × 400 × 18 → 1250 × 400 × 18 mm',
      expect.stringMatching(/^P3 \| 1300 × 400 × 18 → 1350 × 400 × 18 mm \| 옆면 재질 White: 긴 변 1300 mm → 긴 변 1350, (왼쪽|오른쪽) 변 400 mm$/),
      'P4 | 1400 × 400 × 18 mm | 옆면 재질 White: 없음 → 둘레 모두 3600 mm',
    ]);
    expect(said(new Set(['White']))[4]).toBe('P4 | 1400 × 400 × 18 mm | 엣지 White: 없음 → 둘레 모두 3600 mm');
    const now = { rows: v.now };
    for (const code of LANGS)
      await inLanguage(code, () => {
        const all = [versusCsv(v, now, at.d.units, code, new Set(['White'])), versusSheet(v, now, at.d.units, ['a', 'b'], new Set(['Black'])).textContent!].join('\n');
        expect([code, /[가-힣].{0,30}/.exec(all)]).toEqual([code, null]);
      });
  });
});

describe('574차 네 언어', () => {
  it('목록·CSV·고르는 묶음·이름표에 한국어가 남지 않는다', async () => {
    for (const code of LANGS)
      await inLanguage(code, () => {
        const s = (side: PlateRimSpan['side'], len: number, edge = len, thin?: true): PlateRimSpan => ({ side, len, edge, segs: [], ...(thin ? { thin } : {}) });
        const odd: PlateRim = { mat: 'Odd', len: 9, all: 9, inner: 5, vary: true, spans: [s(0, 1), s(1, 1), s(2, 5, 9), s(2, 2, 9, true), s(3, 1), s(4, 1), s(4, 2), s(5, 3), s(5, 4), s(5, 6, 6, true)] };
        const list = { ...at.list, rows: [{ ...at.list.rows[0]!, rims: [...at.list.rows[0]!.rims!, odd] }, ...at.list.rows.slice(1)] };
        for (const n of ['White', 'Odd', 'Oak']) saveEdge(null, n, true);
        const v = new EdgeView(at.d);
        v.set(list);
        const el = document.createElement('div');
        v.render(el, () => undefined);
        const texts = [...list.rows.flatMap((r) => [...plateDetails(r, at.d.units, v.chosen), ...plateDetails(r, at.d.units)].map(mixText)), platesCsv(list, at.d.units, code, v.chosen), ...[...el.querySelectorAll('.edge-row, .edge-layers')].map((x) => x.textContent!), ...labelTexts(list, at.d.units, () => false, v.chosen).map((t) => t.mats)];
        expect([code, texts.filter((x) => /[가-힣]/.test(x))]).toEqual([code, []]);
        if (code === 'en') expect(texts[2]).toBe('Edge banding White: Top edge 1200, Bottom edge 1200 mm');
      });
  });
});

describe('574차 이름표 용지의 기억', () => {
  const V = (o: Partial<LabelTyped> = {}): LabelTyped => ({ ...LABEL_FIRST.mm, ...o });
  it('인쇄에 쓴 값을 그대로 읽는다. 단위마다 따로이고 「첫 장에서 비울 칸」은 늘 0부터', () => {
    const s = store('{"later":1}');
    saveLabels(s, 'mm', false, V({ paper: 'letterl', cols: '4', rows: '6', width: '5 cm', gapX: '1.5', skip: '3' }));
    expect([loadLabels(s, 'mm', false), loadLabels(s, 'in', false)]).toEqual([V({ paper: 'letterl', cols: '4', rows: '6', width: '5 cm', gapX: '1.5' }), LABEL_FIRST.in]);
    saveLabels(s, 'in', false, { ...LABEL_FIRST.in, cols: '2' });
    expect([loadLabels(s, 'in', false).cols, loadLabels(s, 'mm', false).cols, JSON.parse(s.m.get(LABEL_KEY)!).later]).toEqual(['2', '4', 1]);
  });
  it('소수점을 쓰는 법이 다른 언어로 바꿔도 같은 길이다', () => {
    const s = store();
    saveLabels(s, 'mm', true, V({ width: '60,5', gapX: '2' }));
    expect([loadLabels(s, 'mm', true).width, loadLabels(s, 'mm', false).width, loadLabels(s, 'mm', false).gapX]).toEqual(['60,5', '60.5', '2']);
  });
  it('읽을 수 없거나 종이에 들어가지 않으면 처음 값, 새 판의 것은 건드리지 않는다', () => {
    const f = ['3', '8', '62', '32', '2', '2'];
    const raw = (mm: unknown, v = 1): string => JSON.stringify({ v, mm });
    for (const bad of ['', '{', '[]', raw(3), raw({ p: 'a4p' }), raw({ p: '없는 종이', f }), raw({ p: 'toString', f }), raw({ p: 'a4p', f: ['9', ...f.slice(1)] }), raw({ p: 'a4p', f: [3, ...f.slice(1)] }), raw({ p: 'a4p', f: [...f.slice(0, 5), 'x'.repeat(50)] })]) expect([bad, loadLabels(store(bad), 'mm', false)]).toEqual([bad, LABEL_FIRST.mm]);
    const later = store(raw({ p: 'a3p', f }, 2));
    saveLabels(later, 'mm', false, V({ cols: '2' }));
    expect([loadLabels(later, 'mm', false), later.m.get(LABEL_KEY)]).toEqual([LABEL_FIRST.mm, raw({ p: 'a3p', f }, 2)]);
    expect(() => saveLabels({ getItem: () => null, setItem: () => { throw new Error('막힘'); } } as unknown as Storage, 'mm', false, V())).not.toThrow();
  });
  it('Letter: 처음 값은 종이에 들어가고, 인치 모형은 Letter가 처음이다', () => {
    for (const u of ['mm', 'in'] as const) expect('why' in readLabels(LABEL_FIRST[u], u, false)).toBe(false);
    const p = readLabels(LABEL_FIRST.in, 'in', false);
    expect('why' in p ? p : [p.paper, +p.width.toFixed(2)]).toEqual(['letterp', 61.91]);
    // 215.9 × 279.4: 너비 72.1 셋은 넘는다
    expect([readLabels(V({ paper: 'letterp', width: '71.9', gapX: '0' }), 'mm', false), readLabels(V({ paper: 'letterp', width: '72.1', gapX: '0' }), 'mm', false)].map((x) => 'why' in x)).toEqual([false, true]);
  });
});

describe('574차 비치는 모서리', () => {
  const mesh = (positions: number[], indices: number[], origin?: [number, number, number]) => ({ positions: new Float32Array(positions), indices: new Uint32Array(indices), ...(origin ? { origin } : {}) }) as never;
  const CUBE = [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1];
  const FACES = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  const lens = (p: Float32Array): number[] => Array.from({ length: p.length / 6 }, (_, i) => +Math.hypot(p[6 * i + 3]! - p[6 * i]!, p[6 * i + 4]! - p[6 * i + 1]!, p[6 * i + 5]! - p[6 * i + 2]!).toFixed(3));
  it('상자는 열두 모서리뿐이고 면을 나눈 금은 없다. 구간이면 그 가장자리까지', () => {
    const all = creases([[mesh(CUBE, FACES), [{ start: 0, count: 12 }]]])!;
    expect([lens(all.positions), all.origin]).toEqual([Array.from({ length: 12 }, () => 1), undefined]);
    // 윗면 하나만이면 네 변
    expect(lens(creases([[mesh(CUBE, FACES), [{ start: 2, count: 2 }]]])!.positions)).toEqual([1, 1, 1, 1]);
    expect(creases([])).toBeNull();
  });
  it('완만하게 휜 면의 금은 빼고, 꼭짓점을 나눠 적은 그물과 원점이 다른 그물도 한 덩어리로 잇는다', () => {
    const turn = (n: number): { p: number[]; f: number[] } => {
      const ring = Array.from({ length: n }, (_, i) => [Math.cos((2 * Math.PI * i) / n), Math.sin((2 * Math.PI * i) / n)]);
      return { p: ring.flatMap(([x, y]) => [x!, y!, 0, x!, y!, 1]), f: ring.flatMap((_, i) => { const [a, b, c, d] = [2 * i, 2 * ((i + 1) % n), 2 * ((i + 1) % n) + 1, 2 * i + 1]; return [a, b, c, a, c, d]; }) };
    };
    // 24각기둥의 옆면: 15°씩이라 위아래의 변만. 12각은 30°라 세운 변도
    const count = (n: number): number => { const { p, f } = turn(n); return lens(creases([[mesh(p, f), [{ start: 0, count: 2 * n }]]])!.positions).length; };
    expect([count(24), count(12)]).toEqual([48, 36]);
    // 같은 상자를 둘로 나눠 저마다의 원점으로 적은 것
    const far = [100, 200, 300] as const;
    const low = mesh(CUBE, FACES.slice(0, 18), [...far]);
    const high = mesh(CUBE.map((v, i) => v + [5, 6, 7][i % 3]!), FACES.slice(18), [far[0] - 5, far[1] - 6, far[2] - 7]);
    const r = creases([[low, [{ start: 0, count: 6 }]], [high, [{ start: 0, count: 6 }]]])!;
    expect([lens(r.positions).length, r.origin]).toEqual([12, [...far]]);
  });
});
