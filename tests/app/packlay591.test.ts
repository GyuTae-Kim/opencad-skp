// @vitest-environment jsdom
/**
 * 591차: 작업 묶음의 쪽 나누기(src/app/packlay.ts)와 부품표 · 가공 합계 · 원판 배치의 쪽, 각재의 여섯 면 도면(src/app/barlay.ts).
 * 답은 앱의 셈이 아니라 지은 높이와 지은 입체에서 바로 낸다. 앱에서 묶어 인쇄하는 것은 tests/app/apart589.test.ts가, 실제 크롬에서 쪽마다 견준 것은 README가 말한다
 */
import { describe, expect, it } from 'vitest';
import { drawingPage } from '../../src/app/drawview';
import { h } from '../../src/app/dom';
import { EdgeView } from '../../src/app/edgeview';
import { type Measure, pagesOf } from '../../src/app/packlay';
import { partsPage } from '../../src/app/packview';
import { clientPages, type Paper } from '../../src/app/quotepaper';
import { NestView } from '../../src/app/nestview';
import type { PlateBarWork, PlateList, PlateLoop } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { WorksView } from '../../src/app/worksview';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { barDiff, box2, circle, holed, type Sink, type Solid } from '../barents';
import { scene } from '../mateents';
import { carved, MIRROR, spin, T } from '../plateents';
import { type Model, type V, vffOf } from '../twowriters';

/** 지은 높이로 놓은 자리: data-h가 있는 것은 그 높이, 나머지는 든 것의 합. 나란한 것(data-side)은 가장 높은 것 */
const measure: Measure = (el) => {
  const tall = (x: Element): number => {
    const own = (x as HTMLElement).dataset.h;
    const kids = [...x.children].map(tall);
    return own !== undefined ? Number(own) : (x as HTMLElement).dataset.side !== undefined ? kids.reduce((m, v) => Math.max(m, v), 0) : kids.reduce((m, v) => m + v, 0);
  };
  const above = (x: Element): number => {
    const p = x.parentElement;
    if (!p) return 0;
    let y = above(p);
    if (p.dataset.side === undefined) for (let k = x.previousElementSibling; k; k = k.previousElementSibling) y += tall(k);
    return y;
  };
  const top = above(el);
  return { top, bottom: top + tall(el), width: 100 };
};
const row = (no: number, tall = 10): HTMLElement => h('tr', { 'data-h': tall }, h('td', {}, `줄${no}`));
const table = (from: number, to: number): HTMLElement => h('table', {}, h('thead', { 'data-h': 5 }, h('tr', {}, h('th', {}, '머리'))), h('tbody', {}, ...Array.from({ length: to - from }, (_, k) => row(from + k))));
const lines = (page: HTMLElement): string[] => [...page.querySelectorAll('h4, p, td, th, li')].filter((x) => !x.children.length).map((x) => x.textContent!);

describe('591차: 쪽 나누기', () => {
  it('다 들면 그대로 하나, 넘치면 줄째로 옮기고 표의 머리를 되풀이하며, 제목은 다음 것과 함께 간다', () => {
    const small = h('div', {}, h('p', { 'data-h': 30 }, '하나'));
    expect(pagesOf(small, 40, measure)).toEqual([small]);
    const doc = h('div', { class: 'x' }, h('p', { 'data-h': 10 }, '앞'), table(0, 9), h('h4', { 'data-h': 10 }, '제목'), h('p', { 'data-h': 10 }, '뒤'));
    const pages = pagesOf(doc, 60, measure);
    expect(pages.map(lines)).toEqual([['앞', '머리', '줄0', '줄1', '줄2', '줄3'], ['머리', '줄4', '줄5', '줄6', '줄7', '줄8'], ['제목', '뒤']]);
    expect([pages.every((x) => x.className === 'x'), pages.map((x) => measure(x).bottom <= 60)]).toEqual([true, [true, true, true]]);
  });
  it('606차: 조건은 통째로 다음 쪽에 간다. 마지막 쪽에 조건만 남으면 그림을 조금씩 줄여 앞 쪽에 들이고, 그래도 안 들면 처음 크기다', () => {
    const keep = h('div', { class: 'pack-keep' }, h('h4', { 'data-h': 10 }, '조건'), h('p', { 'data-h': 10 }, '하나'), h('p', { 'data-h': 10 }, '둘'));
    expect(pagesOf(h('div', {}, table(0, 3), keep), 60, measure).map(lines)).toEqual([['머리', '줄0', '줄1', '줄2'], ['조건', '하나', '둘']]);
    const line = { name: ['장'], size: null, mat: [], count: 1, one: 100n, amount: 100n, svg: '<svg></svg>' };
    const paper = { firm: { name: '', contact: '', logo: '' }, to: '', no: '', date: '', until: '', terms: '반은 먼저', currency: '', tax: 'none', rate: '', lines: [line], extras: [], sum: { extras: [], net: 100n, tax: 0n, total: 100n }, changes: [], unit: 'mm', digits: 0, lang: 'ko', size: () => '' } as unknown as Paper;
    const seen: string[] = [];
    /** 그림이 most mm 아래면 한 쪽에 든다 */
    const cut = (most: number) => (doc: HTMLElement): HTMLElement[] => { const pic = doc.style.getPropertyValue('--quote-pic') || '40mm'; seen.push(pic); return parseFloat(pic) <= most ? [doc] : [h('div', {}, h('table', {}, h('tbody', {}, h('tr', {}, h('td', { class: 'is-name' }))))), h('div', {}, h('p', {}, '조건'))]; };
    expect([clientPages(paper, cut(33)).length, seen.splice(0), clientPages(paper, cut(9)).length, seen.splice(0), clientPages(paper, cut(40)).length, seen]).toEqual([1, ['40mm', '36mm', '32mm'], 2, ['40mm', '36mm', '32mm', '28mm'], 1, ['40mm']]);
  });
  it('592차: 두 단의 표는 쪽마다 왼쪽 단을 채우고 오른쪽 단으로 이어지고, 마지막 쪽은 두 단을 맞춘다. 앞뒤의 글도 그대로다', () => {
    const two = (...l: HTMLElement[]): HTMLElement => h('div', { 'data-side': '', class: 'apart-tables' }, ...l);
    const doc = h('div', {}, h('p', { 'data-h': 10 }, '앞'), two(table(0, 6), table(6, 11)), h('p', { 'data-h': 10 }, '뒤'));
    expect(pagesOf(doc, 50, measure).map(lines)).toEqual([['앞', '머리', '줄0', '줄1', '줄2', '머리', '줄3', '줄4', '줄5'], ['머리', '줄6', '줄7', '줄8', '머리', '줄9', '줄10', '뒤']]);
    // 그림 아래에 몇 줄도 들지 않으면 표는 다음 쪽에서. 한 줄만 남은 쪽도 빈 단의 자리를 둔다
    const low = h('div', {}, h('p', { 'data-h': 30 }, '그림'), two(table(0, 5), table(5, 9)));
    const pages = pagesOf(low, 50, measure);
    expect([pages.map(lines), pages.at(-1)!.querySelectorAll('.apart-tables > .apart-void').length]).toEqual([[['그림'], ['머리', '줄0', '줄1', '줄2', '줄3', '머리', '줄4', '줄5', '줄6', '줄7'], ['머리', '줄8']], 1]);
  });
  it('한 쪽보다 높은 줄은 그 안의 것으로, 글뿐이면 낱말로 갈라 버리는 글이 없다', () => {
    const list = h('ul', {}, ...Array.from({ length: 7 }, (_, k) => h('li', { 'data-h': 10 }, `자리${k}`)));
    const doc = h('div', {}, h('table', {}, h('tbody', {}, h('tr', {}, h('td', {}, h('p', { 'data-h': 10 }, '이름'), list)))));
    const pages = pagesOf(doc, 40, measure);
    expect(pages.map(lines)).toEqual([['이름', '자리0', '자리1', '자리2'], ['자리3', '자리4', '자리5', '자리6']]);
    // 글 하나가 100이고 낱말 열 개는 저마다 10이다
    const long = h('p', { 'data-h': 100 }, '가 나 다 라 마 바 사 아 자 차');
    const words: Measure = (el) => {
      const i = el.tagName === 'SPAN' ? [...el.parentElement!.children].indexOf(el) : -1;
      return i < 0 ? { top: 0, bottom: 100, width: 100 } : { top: 10 * i, bottom: 10 * i + 10, width: 10 };
    };
    expect(pagesOf(h('div', {}, long), 40, words).map((x) => x.textContent)).toEqual(['가 나 다 라 ', '마 바 사 아 ', '자 차']);
  });
});

const read = (m: Model): { list: PlateList; shapes: PlateLoop[][] } => {
  const s = skpToScene(vffOf(m), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', bar: '{0}', guess: false } });
  return { list: r.plates as PlateList, shapes: r.shapes! };
};

describe('591차: 묶음에만 있는 쪽', () => {
  const model = scene([['민판', carved([500, 200, 18], []), T(spin(0), 0, -600), T(spin(0), 0, -900)], ['홈판', carved([600, 300, 18], [[-1, 200, 10, 150, 218, 19]]), T(spin(0), 0, 600), T(spin(0), 0, 1200)], ['문', holed([700, 300, 18], [{ on: 'z+', ring: circle(100, 50, 17.5), depth: 13 }]), T(spin(0), 0, 1800)]]);
  const { list, shapes } = read(model);
  const no = (name: string): number => list.rows.findIndex((r) => r.names[0] === name);
  const d = { units: DEFAULT_UNITS, name: 'a.skp' } as never;
  const edges = new EdgeView(d);
  edges.set(list, shapes);
  /** 홈판 하나와 문만 고름 */
  const picks = new Map([[no('홈판'), [1]], [no('문'), [0]]]);
  const recut = { picks: () => picks, notice: () => [] } as never;
  const cells = (el: Element): string[][] => [...el.querySelectorAll('tbody tr')].map((r) => [...r.children].map((c) => c.textContent!));

  it('부품표: 고른 부품만 그 개수로, 번호는 목록의 번호. 없는 칸(재질 · 엣지 · 비고)은 두지 않는다', () => {
    const el = partsPage({ list, units: DEFAULT_UNITS, edges, count: (r) => picks.get(r)?.length ?? 0 });
    expect([...el.querySelectorAll('th')].map((x) => x.textContent)).toEqual(['번호', '이름', '크기', '개수']);
    expect(cells(el).sort()).toEqual([[String(no('홈판') + 1), '홈판', '600 × 300 × 18 mm', '1개(모두 2개 가운데)'], [String(no('문') + 1), '문', '700 × 300 × 18 mm', '1개']].sort());
  });
  it('가공 합계: 고른 부품만 더하고 번호를 줄이지 않는다', () => {
    const view = new WorksView({ track() {}, light() {} }, d, edges, recut);
    view.set(list);
    const el = view.pack();
    expect(el.querySelector('p')!.textContent).toBe('부품 2종 2개의 가공을 더했습니다.');
    expect(cells(el)).toEqual(expect.arrayContaining([['지름 35, 깊이 13 mm', '1개', '', String(no('문') + 1)], ['폭 18, 깊이 8 mm', '1개', '150 mm', String(no('홈판') + 1)]]));
  });
  it('원판 배치: 배치하지 않았거나 고른 부품이 바뀌었으면 넣지 않고, 배치했으면 원판마다의 그림과 쓴 원판 · 톱날을 적는다', async () => {
    let own: ReadonlyMap<number, readonly number[]> | null = picks;
    const box = document.createElement('div');
    const view = new NestView({ show: () => { box.replaceChildren(); view.render(box); }, track() {} }, d, edges, { picks: () => own, notice: () => [] } as never);
    const page = (): HTMLElement | null => { const g = view.pack(); let r = g.next(); while (!r.done) r = g.next(); return r.value; };
    view.set(list, shapes);
    view.render(box);
    expect(page()).toBe(null);
    box.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await Promise.resolve();
    await expect.poll(() => box.querySelectorAll('.nest-sheets svg').length, { interval: 2 }).toBe(1);
    const el = page()!;
    expect(el.querySelector('.nest-lots')!.textContent).toBe('두께 18 mm · 원판 1장 · 2440 × 1220 mm · 톱날 폭 4 mm · 가장자리 여유 10 mm');
    expect([...el.querySelectorAll('.nest-sheets svg, .nest-parts')].map((x) => x.outerHTML)).toEqual([...box.querySelectorAll('.nest-sheets svg, .nest-parts')].map((x) => x.outerHTML));
    own = null;
    expect(page()).toBe(null);
  });
});

describe('591차: 각재의 여섯 면 도면', () => {
  const FACE = ['왼쪽 끝면', '오른쪽 끝면', '위쪽 면', '아래쪽 면', '앞쪽 면', '뒤쪽 면'];
  const size: V = [700, 50, 40];
  const dot = (on: Sink['on'], x: number, y: number, r: number, depth: number): Sink => ({ on, ring: circle(x, y, r), depth, arc: true, soft: true });
  /** 여섯 면 모두 자리가 한쪽으로 치우친 것: 뒤집어 읽으면 자리가 어긋난다 */
  const sinks: Sink[] = [
    ...[60, 92, 124].map((x) => dot('z+', x, 15, 4, 20)),
    { on: 'y+', ring: box2(300, 12, 360, 22), depth: 25 },
    dot('y-', 500, 11, 5, 15),
    { on: 'z-', ring: box2(560, 10, 640, 24, 7), depth: 12, soft: true },
    { on: 'x-', ring: box2(6, 12, 30, 24), depth: 30 },
    dot('x+', 18, 13, 4, 40),
  ];
  const hole = (axis: number, box: number[], r: number): Solid => ({ kind: 'hole', box, r, axis, joined: false });
  const solids: Solid[] = [
    ...[60, 92, 124].map((x) => hole(2, [x - 4, 11, 20, x + 4, 19, 40], 4)),
    { kind: 'slot', box: [300, 25, 12, 360, 50, 22], joined: false },
    hole(1, [495, 0, 6, 505, 15, 16], 5),
    { kind: 'slot', box: [560, 10, 0, 640, 24, 12], r: 7, joined: false },
    { kind: 'slot', box: [0, 6, 12, 30, 30, 24], joined: false },
    hole(0, [660, 14, 9, 700, 22, 17], 4),
  ];
  const sheet = (m: number[]): { el: HTMLElement; list: PlateList } => {
    const { list, shapes } = read(scene([['다리', holed(size, sinks), m]]));
    const edges = new EdgeView({ units: DEFAULT_UNITS } as never);
    edges.set(list, shapes);
    return { list, el: drawingPage({ list, shapes, edges, row: 0, count: 1, units: DEFAULT_UNITS, paper: 'a4p', sawn: false }) };
  };
  /** 쪽의 글만 읽어 가공으로 */
  const back = (el: HTMLElement): PlateBarWork[] => [...el.querySelectorAll('tbody > tr')].flatMap((tr): PlateBarWork[] => {
    const text = tr.querySelector('p > b') && tr.querySelector('p')!.textContent!;
    if (!text) return [];
    const face = FACE.findIndex((x) => text.replace(/^[A-Z]+ /, '').startsWith(x)) as PlateBarWork['face'];
    const n = (re: RegExp): number => Number(re.exec(text)?.[1]);
    return [...tr.querySelectorAll('li')].flatMap((li): PlateBarWork[] => {
      const [, xs, ys] = /X (.+) · Y (.+)$/.exec(li.textContent!)!;
      const span = (s: string): number[] => { const m = /^(\S+)부터 (\S+)까지 (\S+) 간격으로 (\d+)개$/.exec(s); return m ? Array.from({ length: Number(m[4]) }, (_, k) => Number(m[1]) + k * Number(m[3])) : [...s.matchAll(/[\d.]+/g)].map(Number); };
      const [x, y] = [span(xs!), span(ys!)];
      // 끝면은 X가 앞쪽 면에서, Y가 아래쪽 면에서
      const at = (u: number, v: number): [number, number] => (face < 2 ? [v, u] : [u, v]);
      if (/지름/.test(text)) return x.map((u) => ({ face, kind: 'hole', d: n(/지름 ([\d.]+)/), depth: n(/깊이 ([\d.]+)/), at: at(u, y[0]!) }));
      const [len, wide] = at(x[1]! - x[0]!, y[1]! - y[0]!);
      return [{ face, kind: 'slot', len, wide, depth: n(/깊이 ([\d.]+)/), at: at(x[0]!, y[0]!), ...(/끝이 둥근/.test(text) ? { round: true as const } : {}) }];
    });
  });

  it('가공이 있는 면마다 그리고, 쪽의 글을 되읽으면 지은 입체와 같다(바로 놓은 것과 거울)', () => {
    for (const [m, want] of [[T(spin(23)), solids], [T(MIRROR), solids.map((s) => ({ ...s, box: s.box.map((_, k) => (k % 3 ? s.box[k]! : 700 - s.box[k ? 0 : 3]!)) }))]] as const) {
      const { el, list } = sheet(m);
      expect([...el.querySelectorAll('.draw-cap')].map((x) => x.textContent!.replace(/에서 본 모양 · .*/, ''))).toEqual(['앞쪽 면', '위쪽 면', '뒤쪽 면', '아래쪽 면', '왼쪽 끝면', '오른쪽 끝면']);
      expect(barDiff(size, want, { size: list.rows[0]!.size, works: back(el) }, 0.03)).toBe('');
    }
  });
  it('도면마다 재는 모퉁이의 점에서 X · Y 쪽으로 잰 자리에 그 가공이 그려져 있다', () => {
    const { el } = sheet(T(spin(0)));
    const wrong: string[] = [];
    for (const tr of el.querySelectorAll('.draw-fig')) {
      const svg = tr.querySelector('svg')!;
      const [a, b] = /축척 ([\d.]+):([\d.]+)/.exec(tr.querySelector('.draw-cap')!.textContent!)!.slice(1).map(Number) as [number, number];
      const at = (x: Element, p: string, q: string): [number, number] => [Number(x.getAttribute(p)), Number(x.getAttribute(q))];
      const word = (s: string): [number, number] => at([...svg.querySelectorAll('text')].find((x) => x.textContent === s)!, 'x', 'y');
      const o = at(svg.querySelector('circle')!, 'cx', 'cy');
      const [sx, sy] = [Math.sign(word('X')[0] - o[0]), Math.sign(word('Y')[1] - o[1])];
      const where = /도면의 (\S+)에 있습니다/.exec(tr.textContent!)?.[1];
      if (`${sx} ${sy}` !== { 위: '1 1', 오른쪽: '-1 -1' }[where ?? ''] && !(sx === 1 && sy === -1 && where !== '위' && where !== '오른쪽')) wrong.push(`${where}: ${sx} ${sy}`);
      const drawn = [...svg.querySelectorAll('path[fill="#ddd"]')].map((p) => { const [x, y] = /M([\d.]+) ([\d.]+)/.exec(p.getAttribute('d')!)!.slice(1).map(Number) as [number, number]; return [((x - o[0]) * sx * b) / a, ((y - o[1]) * sy * b) / a] as const; });
      // 길의 첫 점은 그 가공의 둘레 위에 있다
      for (let next = tr.nextElementSibling; next?.querySelector('li') && !next.classList.contains('draw-fig'); next = next.nextElementSibling)
        for (const li of next.querySelectorAll('li')) {
          const v = [...li.textContent!.replace(/^[A-Z]\d* /, '').matchAll(/[\d.]+/g)].map((m) => Number(m[0]));
          const r = Number(/지름 ([\d.]+)/.exec(next.textContent!)?.[1] ?? 0) / 2;
          const [x0, x1, y0, y1] = r ? [v[0]! - r, v[0]! + r, v.at(-1)! - r, v.at(-1)! + r] : [v[0]!, v[1]!, v[2]!, v[3]!];
          if (!drawn.some(([x, y]) => x > x0! - 0.1 && x < x1! + 0.1 && y > y0! - 0.1 && y < y1! + 0.1)) wrong.push(li.textContent!);
        }
    }
    expect(wrong).toEqual([]);
  });
  it('가공이 앞쪽 면에만 있으면 앞쪽 면만, 비스듬히 자른 끝은 글로 남긴다', () => {
    const { list, shapes } = read(scene([['가로대', holed([600, 40, 40], [dot('z+', 80, 12, 4, 10)]), T(spin(0))]]));
    const edges = new EdgeView({ units: DEFAULT_UNITS } as never);
    const works: PlateBarWork[] = [...list.rows[0]!.works!, { face: 0, kind: 'miter', angle: 45, short: 4, at: [0, 0] }];
    const more = { ...list, rows: [{ ...list.rows[0]!, works }] };
    edges.set(more, shapes);
    const el = drawingPage({ list: more, shapes, edges, row: 0, count: 1, units: DEFAULT_UNITS, paper: 'a4p', sawn: false });
    const face = FACE[works[0]!.face]!;
    expect([...el.querySelectorAll('.draw-cap')].map((x) => x.textContent!.split(' · ')[0])).toEqual(face === '앞쪽 면' ? ['앞쪽 면에서 본 모양'] : ['앞쪽 면에서 본 모양', `${face}에서 본 모양`]);
    expect(el.textContent).toContain('왼쪽 끝면 비스듬히 자름: 직각에서 45°, 짧은 쪽은 앞쪽 면');
  });
});
