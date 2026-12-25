// @vitest-environment jsdom
/**
 * 581차: 「각재 자르기」의 비스듬히 자른 각재와 가진 토막(src/app/barview.ts) — 화면의 글 · 배치도 · CSV · 인쇄가 같은 답을 말하는가, 토막 칸, 네 언어. 582차: 원재 길이를 여럿 적은 것도
 * 배치의 셈은 tests/convert/sawing581.test.ts, 곧은 각재만의 화면은 bars579.test.ts가 본다
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BAR_KEY } from '../../src/app/barstore';
import { barsCsv, BarView, resetBars, stockLengths } from '../../src/app/barview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import { installLocalization } from '../../src/app/i18n';
import type { PlateList } from '../../src/app/protocol';
import { barLots } from '../../src/convert/lengths';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { moved, scene } from '../mateents';
import { board, carved, I, type P2, T } from '../plateents';
import { type Ents, type Model, vffOf } from '../twowriters';

interface Made { list: PlateList; d: SkpDoc }
function made(m: Model): Made {
  const b = vffOf(m);
  const d = createDoc('a.skp', b.length, { scene: skpToScene(b, { name: 'a.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'a.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', bar: '{0}개 · 단면 {1}', guess: false } });
  return { list: r.plates as PlateList, d };
}
/** 두 끝에서 위쪽이 a · b만큼 짧은 부재 */
const mitred = (L: number, w: number, h: number, a = w, b = w): Ents => board([[0, 0], [L, 0], [L - b, w], [a, w]] as P2[], h, []);
const S = (z: [number, number, number]): Ents => carved(z, []);
const MATS = [{ name: 'Oak', rgb: [190, 140, 90] as [number, number, number] }, { name: 'White', rgb: [240, 240, 240] as [number, number, number] }];
/** 폭 25 액자 하나와, 60×60 탁자의 다리 넷 · 보 둘 */
const FRAME = made(scene([
  ['Rail', mitred(640, 25, 20), T(I), T(I, 0, 500)], ['Stile', mitred(440, 25, 20), T(I, 0, 1000), T(I, 0, 1500)],
  ['Leg', S([720, 60, 60]), ...[0, 1, 2, 3].map((k) => T(I, 0, 2000 + 100 * k))], ['Beam', S([1100, 60, 60]), T(I, 0, 3000), T(I, 0, 3100)],
]));
/** 두께 쪽으로만 기운 것, 턱이 이어진 몰딩, 한 면만 칠한 것, 한 끝이 두 쪽으로 기운 것 */
const FIXED = made(scene([
  ['Side', moved(S([600, 40, 30]), ([x, y, z]) => [x < 300 ? z : 600 - z, y, z]), T(I), T(I, 0, 500)],
  ['Mould', moved(board([[0, 0], [25, 0], [25, 12], [19, 12], [19, 20], [0, 20]] as P2[], 640, []), ([y, z, x]) => [x < 320 ? y : 640 - y, y, z]), T(I, 0, 1000)],
  ['Paint', { ...mitred(500, 45, 45), faces: mitred(500, 45, 45).faces!.map((f, i) => ({ ...f, mat: i === 4 ? 1 : 0 })) }, T(I, 0, 2000)],
  ['Splay', moved(S([700, 50, 50]), ([x, y, z]) => [x < 350 ? (6 * y) / 50 + (6 * z) / 50 : x, y, z]), T(I, 0, 3000)],
], { materials: MATS }));
/** 앞면의 가운데에 두 끝까지 폭 12, 깊이 8의 홈이 난 가새들(길이 700, 두 끝이 나란한 45°) */
const BRACES = (n: number): Made => made(scene([['Brace', moved(carved([660, 40, 40], [[0, 14, 32, 660, 26, 40]]), ([x, y, z]) => [x + y, y, z]), ...Array.from({ length: n }, (_, k) => T(I, 0, 300 * k))]]));
interface Shown { box: HTMLElement; bars: BarView }
function show(m: Made): Shown {
  const box = document.body.appendChild(document.createElement('div'));
  const bars = new BarView({ overlay: () => null, show: () => { box.replaceChildren(); bars.render(box); }, track: () => undefined }, m.d);
  bars.set(m.list);
  bars.render(box);
  return { box, bars };
}
const $ = <E extends HTMLElement>(s: Shown, q: string): E => s.box.querySelector<E>(q)!;
const texts = (e: ParentNode, q: string): string[] => [...e.querySelectorAll(q)].map((x) => x.textContent!);
const go = (s: Shown): void => $<HTMLFormElement>(s, 'form').requestSubmit();
const type = (s: Shown, f: string, v: string): void => {
  const input = $<HTMLInputElement>(s, `[data-bar="${f}"]`);
  input.value = v;
  input.dispatchEvent(new Event('input', { bubbles: true }));
};
/** g째 묶음에 토막 하나를 더 적는다 */
const scrap = (s: Shown, g: number, i: number, length: string, count: string): void => {
  s.box.querySelectorAll<HTMLElement>('.nest-scraps .nest-more')[g]!.click();
  type(s, `scrap-length-${g}-${i}`, length);
  type(s, `scrap-count-${g}-${i}`, count);
};
/** 단면이 그 글로 시작하는 묶음의 차례 */
const group = (s: Shown, size: string): number => texts(s.box, '.nest-scraps legend').findIndex((t) => t.startsWith(`단면 ${size}`));
const cells = (csv: string): string[][] => csv.replace('\ufeff', '').trimEnd().split('\r\n').map((l) => [...`,${l}`.matchAll(/,(?:"([^"]*)"|([^,]*))/g)].map((c) => c[1] ?? c[2]!));
/** 배치도의 부재마다 네 모퉁이의 가로 자리: 위 왼쪽, 위 오른쪽, 아래 오른쪽, 아래 왼쪽 */
const drawn = (svg: Element): number[][] => svg.querySelector('.nest-part')!.getAttribute('d')!.split('z').filter(Boolean).map((p) => p.match(/-?[\d.]+/g)!.map(Number).filter((_, i) => i % 2 === 0));
beforeEach(() => {
  resetBars();
  // 593차: 셈에 쓴 원재 길이와 톱날은 저장소에 남는다
  localStorage.removeItem(BAR_KEY);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('581차 비스듬히 자른 각재', () => {
  it('액자 하나: 놓은 차례 · 자리 · 두 끝을 적고, 배치도의 기운 쪽과 CSV가 같은 답이다', () => {
    const s = show(FRAME);
    go(s);
    expect(texts(s.box, '.bar-sum')).toEqual(['원재 3개에서 각재 10개']);
    const li = [...s.box.querySelectorAll('.bar-stocks > li')].find((x) => x.querySelector('.bar-order'))!;
    expect(li.querySelector('h4')!.textContent).toMatch(/^\d번 원재 · 단면 25 × 20 mm · 배치도의 위아래는 단면의 25 mm 쪽$/);
    // 끝에서 끝까지 2160 − 3 × (25 − 4√2), 마지막 톱날 4√2: 3600에서 1492.4가 남는다
    expect(li.querySelector('.nest-parts')!.textContent).toMatch(/, 남는 길이 1492\.4 mm$/);
    const steps = texts(li, '.bar-order ol li').map((t) => /^(\d+)\. (\w+) · ([\d.]+)~([\d.]+) mm · 왼쪽 끝: 직각에서 45°, 짧은 쪽은 (위|아래)쪽 · 오른쪽 끝: 직각에서 45°, 짧은 쪽은 (위|아래)쪽$/.exec(t)!.slice(1));
    expect(steps.map((x) => x[1]).sort()).toEqual(['Rail', 'Rail', 'Stile', 'Stile']);
    steps.forEach((x, i) => i && expect(Number(x[2])).toBeCloseTo(Number(steps[i - 1]![3]) - 25 + 4 * Math.SQRT2, 0));
    expect(steps.map((x) => x[4] === '위')).toEqual([0, 1, 2, 3].map((i) => (steps[0]![4] === '위') === (i % 2 === 0)));
    // 배치도: 짧은 쪽이 글과 같고, 이웃과 겹치지 않는다
    const parts = drawn(li.querySelector('svg')!);
    expect(parts.map(([a, b, c, d]) => [a! > d! ? '위' : '아래', b! < c! ? '위' : '아래'])).toEqual(steps.map((x) => [x[4], x[5]]));
    parts.forEach((p, i) => i && expect([p[0]! > parts[i - 1]![1]!, p[3]! > parts[i - 1]![2]!]).toEqual([true, true]));
    // CSV: 놓은 차례대로 하나에 한 줄
    const lots = barLots(FRAME.list.rows, 3600, 4);
    const [head, ...lines] = cells(barsCsv(lots, FRAME.list.rows, FRAME.d.units, 'ko', 3600));
    expect(head!.slice(11)).toEqual(['비고', '자르는 차례', '왼쪽 끝의 자리', '오른쪽 끝의 자리', '왼쪽 끝 자르기', '오른쪽 끝 자르기']);
    expect(lines.filter((l) => l[12]).map((l) => [l[2], l[3], l[4], l[12], Math.round(Number(l[13])), Math.round(Number(l[14])), l[15], l[16]])).toEqual(steps.map((x, i) => [x[0], x[1], '1', String(i + 1), Math.round(Number(x[2])), Math.round(Number(x[3])), `직각에서 45°, 짧은 쪽은 ${x[4]}쪽`, `직각에서 45°, 짧은 쪽은 ${x[5]}쪽`]));
    // 곧은 각재의 줄은 전처럼 묶어서 한 줄이고 새 칸이 비어 있다
    expect(lines.filter((l) => !l[12]).every((l) => l.length === 17 && l.slice(12).every((x) => !x))).toBe(true);
    expect(texts(s.box, '.nest-out > .hint')).toEqual([expect.stringContaining('45°에서 약 1.4배'), expect.stringContaining('위쪽, 아래쪽, 앞쪽, 뒤쪽은 배치도에서 본 쪽')]);
  });
  it('뒤집거나 돌려 놓지 않은 것은 까닭을 적고, 두께로만 기운 것은 옆에서 본 모습으로 그린다', () => {
    const s = show(FIXED);
    go(s);
    expect(texts(s.box, '.bar-fixed li').map((t) => t.replace(/^\d+\. /, '')).sort()).toEqual([
      'Mould · 두 끝까지 이어진 홈이나 비스듬한 면, 읽지 못한 데가 있어 뒤집거나 돌려 놓지 않음',
      'Paint · 옆면의 재질이 서로 달라 뒤집거나 돌려 놓지 않음',
      'Splay · 한 끝이 두 쪽으로 기울어 맞대지 않음',
    ]);
    expect(texts(s.box, '.nest-out > h4')).toEqual(['맞대지 않고 가장 긴 데의 길이로 센 각재']);
    const li = [...s.box.querySelectorAll('.bar-stocks > li')].find((x) => x.querySelector('.nest-parts')!.textContent!.includes('Side'))!;
    expect(li.querySelector('h4')!.textContent).toContain('배치도의 위아래는 단면의 30 mm 쪽');
    expect(texts(li, '.bar-order ol li').every((t) => /짧은 쪽은 (위|아래)쪽/.test(t) && !/[앞뒤]쪽/.test(t))).toBe(true);
    expect(drawn(li.querySelector('svg')!).every(([a, b, c, d]) => a !== d && b !== c)).toBe(true);
    // 한 끝이 두 쪽으로 기운 것은 앞뒤로 기운 것을 선으로도 긋는다
    const both = [...s.box.querySelectorAll('.bar-stocks > li')].find((x) => x.querySelector('.nest-parts')!.textContent!.includes('Splay'))!;
    expect(both.querySelectorAll('svg .bar-front, svg .nest-cut')).toHaveLength(1);
  });
});

it('583차: 두 끝까지 홈이 난 가새 둘은 놓인 그대로 맞대고, 뒤집지 않았다고 따로 적는다. 하나뿐이면 전과 같다', () => {
  const heads = (n: number): [string[], string[], string] => {
    const s = show(BRACES(n));
    go(s);
    return [texts(s.box, '.nest-out > h4'), texts(s.box, '.bar-fixed li'), s.box.querySelector('.bar-stocks .nest-parts')!.textContent!];
  };
  const why = '두 끝까지 이어진 홈이나 비스듬한 면, 읽지 못한 데가 있어 뒤집거나 돌려 놓지 않음';
  expect(heads(1).slice(0, 2)).toEqual([['맞대지 않고 가장 긴 데의 길이로 센 각재'], [`1. Brace · ${why}`]]);
  // 700 둘을 40 − 4√2만큼 겹쳐: 3600 − (1400 − 34.343) − 5.657
  expect(heads(2)).toEqual([['뒤집지 않고 같은 부재끼리만 맞댄 각재'], [`1. Brace · ${why}`], expect.stringMatching(/, 남는 길이 2228\.7 mm$/)]);
});

describe('581차 가진 토막', () => {
  it('적은 토막부터 쓰고 모자란 만큼 새 원재. 적지 않으면 전과 같은 글이고, 지우면 다시 그 글이다', () => {
    const s = show(FRAME);
    const plain = (): string[] => [...texts(s.box, '.bar-sum'), ...texts(s.box, '.nest-out *')];
    go(s);
    const before = plain();
    expect(before.some((t) => t.includes('토막'))).toBe(false);
    const g = group(s, '60 × 60');
    scrap(s, g, 0, '1500', '2');
    scrap(s, g, 1, '70 cm', '1');
    expect(texts(s.box, '.nest-scraps > summary')).toEqual(['남은 토막부터 쓰기 · 2갈래']);
    go(s);
    expect(texts(s.box, '.bar-sum')).toEqual(['남은 토막 2개와 새 원재 2개에서 각재 10개']);
    expect(texts(s.box, '.nest-lots li')).toContain('단면 60 × 60 mm · 남은 토막 2개 · 새 원재 1개 · 각재 6개 · 새 원재를 더 줄일 수 없음 · 다시 쓸 만한 남는 것 1개 · 쓰지 않은 토막 1개');
    const li = [...s.box.querySelectorAll('.bar-stocks > li')].filter((x) => x.querySelector('h4')!.textContent!.includes('60 × 60'));
    expect(li.map((x) => [x.querySelector('h4')!.textContent!.replace(/^\d(~\d)?번/, ''), x.querySelector('.nest-parts')!.textContent!.replace(/\d+\. /g, '')])).toEqual([
      [' 원재(남은 토막) · 단면 60 × 60 mm · 길이 1500 mm · 2개를 똑같이', 'Leg × 2, 남는 길이 52 mm'],
      [' 원재 · 단면 60 × 60 mm', 'Beam × 2, 남는 길이 1392 mm(다시 쓸 만함)'],
    ]);
    // 토막을 적지 않은 묶음도 남는 것이 쓸 만하면 원재의 글과 묶음의 합이 같은 수를 말한다
    for (const size of ['60 × 60', '25 × 20']) expect(Number(/다시 쓸 만한 남는 것 (\d+)개/.exec(texts(s.box, '.nest-lots li').find((t) => t.includes(size))!)![1])).toBe([...s.box.querySelectorAll('.bar-stocks > li')].filter((x) => x.querySelector('h4')!.textContent!.includes(size) && x.querySelector('.nest-parts')!.textContent!.endsWith('(다시 쓸 만함)')).length);
    // 배치도: 토막은 새 원재와 같은 축척으로 제 길이만큼
    expect(li.map((x) => { const r = x.querySelector('.nest-board')!; return [x.querySelector('svg')!.getAttribute('viewBox')!.split(' ')[2], r.getAttribute('width'), r.classList.contains('nest-scrap')]; })).toEqual([['3600', '1500', true], ['3600', '3600', false]]);
    expect(texts(s.box, '.nest-out > .hint')).toEqual(expect.arrayContaining([expect.stringMatching(/^새 원재의 수를 가장 먼저 줄이고.*때문입니다\.$/), '다시 쓸 만한 것은 남는 길이가 300 mm 이상인 것입니다.']));
    // 지우면 처음의 답이다. 지운 자리의 다음 줄로, 없으면 더하는 단추로 초점을 옮긴다
    const field = s.box.querySelectorAll<HTMLElement>('.nest-scraps .nest-lot')[g]!;
    field.querySelector<HTMLElement>('.nest-del')!.click();
    expect([field.querySelectorAll('.nest-scrap-row').length, document.activeElement]).toEqual([1, field.querySelector('.nest-del')]);
    field.querySelector<HTMLElement>('.nest-del')!.click();
    expect([field.querySelectorAll('.nest-scrap-row').length, document.activeElement]).toEqual([0, field.querySelector('.nest-more')]);
    go(s);
    expect(plain()).toEqual(before);
  });
  it('CSV: 토막을 적었으면 비고와 원재 길이가 붙는다', () => {
    const { rows } = FRAME.list;
    const lots = barLots(rows, 3600, 4, undefined, ([row]) => (rows[row!]!.size[1] === 60 ? [{ long: 1500, n: 2 }] : []));
    const [head, ...lines] = cells(barsCsv(lots, rows, FRAME.d.units, 'ko', 3600));
    expect(head!.slice(-2)).toEqual(['오른쪽 끝 자르기', '원재 길이']);
    expect(lines.filter((l) => l[6] === '60').map((l) => [l[1], l[3], l[4], l[8], l[11], l[l.length - 1]])).toEqual([['2', 'Leg', '2', '52', '남은 토막', '1500'], ['1', 'Beam', '2', '1392', '', '3600']]);
    expect(lines.filter((l) => l[6] === '25').every((l) => l[l.length - 1] === '3600')).toBe(true);
  });
  it('맞지 않는 칸은 접혀 있어도 펴서 알리고, 길이를 비운 줄은 세지 않는다. 드는 것이 없으면 그렇게 말한다', () => {
    const s = show(FRAME);
    const g = group(s, '60 × 60');
    scrap(s, g, 0, '1500', '0');
    $<HTMLDetailsElement>(s, '.nest-scraps').open = false;
    go(s);
    const count = $<HTMLInputElement>(s, `[data-bar="scrap-count-${g}-0"]`);
    expect([texts(s.box, '.nest-error'), $<HTMLDetailsElement>(s, '.nest-scraps').open, document.activeElement, count.getAttribute('aria-invalid')]).toEqual([['1 이상의 정수를 넣으세요.'], true, count, 'true']);
    type(s, `scrap-count-${g}-0`, '1');
    expect([$(s, '.nest-error').hidden, count.hasAttribute('aria-invalid')]).toEqual([true, false]);
    type(s, `scrap-length-${g}-0`, '-3');
    go(s);
    expect([texts(s.box, '.nest-error'), document.activeElement]).toEqual([['0보다 큰 길이를 넣으세요.'], $(s, `[data-bar="scrap-length-${g}-0"]`)]);
    type(s, `scrap-length-${g}-0`, ' ');
    go(s);
    expect([texts(s.box, '.bar-sum'), texts(s.box, '.nest-scraps > summary')]).toEqual([['원재 3개에서 각재 10개'], ['남은 토막부터 쓰기']]);
    type(s, `scrap-length-${g}-0`, '500');
    go(s);
    expect([texts(s.box, '.bar-sum'), texts(s.box, '.nest-out > .hint').slice(0, 2)]).toEqual([['원재 3개에서 각재 10개'], ['적은 토막은 쓰지 않았습니다. 토막에 드는 각재가 없습니다.', '다시 쓸 만한 것은 남는 길이가 300 mm 이상인 것입니다.']]);
  });
});

describe('582차 원재의 길이를 여럿', () => {
  const [NONE, ASK] = ['0보다 큰 길이를 넣으세요.', /^쉼표를 붙여 적으면 소수점과 가릴 수 없습니다/];
  it.each<[string, string, 'mm' | 'in', boolean, number[] | string | RegExp]>([
    ['한국어', '3600; 2400 ;3000', 'mm', false, [2400, 3000, 3600]],
    ['전각 세미콜론과 모점', '2400；3000、3600', 'mm', false, [2400, 3000, 3600]],
    ['빈칸이 뒤따르는 쉼표', '2400, 3000', 'mm', false, [2400, 3000]],
    ['같은 길이 두 번과 끝의 세미콜론', '2400; 2400 mm; 2.4 m;', 'mm', false, [2400]],
    ['천 단위의 쉼표는 하나', '12,000', 'mm', false, [12000]],
    ['천 단위와 소수점', '3,657.6', 'mm', false, [3657.6]],
    ['붙여 적은 쉼표', '2400,3000', 'mm', false, ASK],
    ['천 단위로도 읽히는 것', '600,900', 'mm', false, ASK],
    ['독일어의 소수', '2400,5; 3000', 'mm', true, [2400.5, 3000]],
    ['독일어의 미터', '2,4 m; 3 m', 'mm', true, [2400, 3000]],
    ['독일어에서 붙여 적은 쉼표', '2400,3000', 'mm', true, ASK],
    ['인치', '96; 10 ft', 'in', false, [2438.4, 3048]],
    ['인치에서 붙여 적은 쉼표', '96,120,144', 'in', false, ASK],
    ['빈 칸', ' ; ', 'mm', false, NONE],
    ['못 읽는 것이 하나라도', '2400; 0', 'mm', false, NONE],
  ])('%s: 「%s」', (_, text, unit, comma, want) => {
    const got = stockLengths(text, unit, comma);
    expect(got).toEqual(want instanceof RegExp ? expect.stringMatching(want) : typeof want === 'string' ? want : want.map((v) => expect.closeTo(v, 6)));
  });
  it('어느 길이를 몇 개 사는지와 그 합, 원재마다의 길이를 적고, 배치도 · CSV · 인쇄가 같은 답이다', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const s = show(FRAME);
    type(s, 'length', '3600; 2400');
    go(s);
    expect(texts(s.box, '.bar-sum')).toEqual(['원재 3개에서 각재 10개']);
    expect(texts(s.box, '.nest-lots li')).toEqual([
      '단면 60 × 60 mm · 원재 2개 · 3600 mm × 1, 2400 mm × 1 · 사는 길이의 합 6000 mm · 각재 6개 · 사는 길이를 더 줄일 수 없음',
      '단면 25 × 20 mm · 원재 1개 · 2400 mm × 1 · 사는 길이의 합 2400 mm · 각재 4개 · 사는 길이를 더 줄일 수 없음',
    ]);
    const li = [...s.box.querySelectorAll('.bar-stocks > li')];
    expect(li.map((x) => x.querySelector('h4')!.textContent!.replace(/ · 배치도의.*/, ''))).toEqual(['1번 원재 · 단면 60 × 60 mm · 길이 3600 mm', '2번 원재 · 단면 60 × 60 mm · 길이 2400 mm', '3번 원재 · 단면 25 × 20 mm · 길이 2400 mm']);
    // 배치도는 모두 같은 축척: 쓴 것 가운데 가장 긴 3600에 맞춘다
    expect(li.map((x) => [x.querySelector('svg')!.getAttribute('viewBox')!.split(' ')[2], x.querySelector('.nest-board')!.getAttribute('width')])).toEqual([['3600', '3600'], ['3600', '2400'], ['3600', '2400']]);
    expect(texts(s.box, '.nest-out > .hint')[0]).toMatch(/^값은 셈하지 않고 사는 길이의 합을 가장 먼저 줄입니다\./);
    const { rows } = FRAME.list;
    const [head, ...lines] = cells(barsCsv(barLots(rows, () => [2400, 3600], 4), rows, FRAME.d.units, 'ko', 3600));
    expect([head!.at(-1), lines.map((l) => [l[0], l[3], l.at(-1)])]).toEqual(['원재 길이', [['1', 'Leg', '3600'], ['2', 'Beam', '2400'], ...[0, 1, 2, 3].map(() => ['3', expect.stringMatching(/Rail|Stile/), '2400'])]]);
    $(s, '.bar-print').click();
    const sheet = document.querySelector('body > .print-sheet')!;
    expect(sheet.querySelector('p')!.textContent).toMatch(/원재 길이 2400; 3600 mm · 톱날 폭 4 mm$/);
    for (const q of ['.nest-lots li', '.nest-sheets h4']) expect([q, texts(sheet, q)]).toEqual([q, texts(s.box, q)]);
    window.dispatchEvent(new Event('afterprint'));
    expect(print).toHaveBeenCalledTimes(1);
  });
  it('같은 길이를 두 번 적거나 묶음마다 같은 것을 적으면 길이 하나의 글과 배치도 그대로다', () => {
    const s = show(FRAME);
    const out = (): string => s.box.querySelector('.nest-out')!.outerHTML;
    go(s);
    const before = out();
    type(s, 'length', '3600; 3.6 m');
    go(s);
    expect(out()).toBe(before);
    type(s, 'length', '2400');
    [0, 1].forEach((g) => type(s, `own-${g}`, '3600'));
    go(s);
    expect([out() === before, texts(s.box, '.nest-own > summary')]).toEqual([true, ['묶음마다 다른 원재 길이 · 2개 고침']]);
  });
  it('묶음마다 다른 길이: 비운 묶음은 위의 길이를 따르고, 못 읽는 칸은 펴서 알린다. 목록을 다시 읽어도 남는다', () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
    const s = show(FRAME);
    const g = texts(s.box, '.nest-own legend').findIndex((t) => t.startsWith('단면 25'));
    type(s, `own-${g}`, '1200,1500');
    $<HTMLDetailsElement>(s, '.nest-own').open = false;
    go(s);
    expect([texts(s.box, '.nest-error'), $<HTMLDetailsElement>(s, '.nest-own').open, document.activeElement]).toEqual([[expect.stringMatching(ASK)], true, $(s, `[data-bar="own-${g}"]`)]);
    type(s, `own-${g}`, '1200; 1500');
    go(s);
    const lots = (): string[] => texts(s.box, '.nest-lots li');
    // 액자 넷(맞대면 2107): 1200 둘. 위의 3600 하나를 따르는 묶음은 원재의 수로 말한다
    const want = ['단면 60 × 60 mm · 원재 2개 · 3600 mm × 2 · 사는 길이의 합 7200 mm · 각재 6개 · 더 적은 원재로는 자를 수 없음', '단면 25 × 20 mm · 원재 2개 · 1200 mm × 2 · 사는 길이의 합 2400 mm · 각재 4개 · 사는 길이를 더 줄일 수 없음'];
    expect(lots()).toEqual(want);
    $(s, '.bar-print').click();
    expect(texts(document.querySelector('body > .print-sheet')!, ':scope > p').slice(0, 2)).toEqual([expect.stringMatching(/원재 길이 3600 mm · 톱날 폭 4 mm$/), '단면 25 × 20 mm · 원재 길이 1200; 1500 mm']);
    window.dispatchEvent(new Event('afterprint'));
    expect(print).toHaveBeenCalledTimes(1);
    s.bars.set(FRAME.list);
    s.box.replaceChildren();
    s.bars.render(s.box);
    go(s);
    expect(lots()).toEqual(want);
  });
});

it('인쇄: 접지 않은 모든 원재를 화면과 같은 글과 배치도로 적고, 인쇄가 끝나면 걷는다', () => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
  const s = show(FRAME);
  scrap(s, group(s, '60 × 60'), 0, '1500', '2');
  go(s);
  $(s, '.bar-print').click();
  const sheet = document.querySelector('body > .print-sheet')!;
  expect(print).toHaveBeenCalledTimes(1);
  expect([texts(sheet, 'h1'), sheet.querySelector('p')!.textContent]).toEqual([['각재 자르기'], expect.stringMatching(/^a\.skp · .+원재 길이 3600 mm · 톱날 폭 4 mm$/)]);
  for (const q of ['.nest-lots li', '.nest-sheets h4', '.nest-sheets ol li']) expect([q, texts(sheet, q)]).toEqual([q, texts(s.box, q)]);
  expect(texts(sheet, '.nest-sheets > li > p')).toEqual(texts(s.box, '.nest-parts'));
  expect([...sheet.querySelectorAll('svg')].map((x) => x.outerHTML)).toEqual([...s.box.querySelectorAll('.bar-stocks svg')].map((x) => x.outerHTML));
  expect(sheet.querySelector('details, button, input')).toBeNull();
  window.dispatchEvent(new Event('afterprint'));
  expect(document.querySelector('.print-sheet')).toBeNull();
});

it.each([
  ['en', 'Left end: 45° from square, shorter side: top'],
  ['de', '45° vom rechten Winkel, kürzere Seite: oben'],
  ['ja', '直角から 45°、短い側は上側'],
  ['zh-CN', '偏离直角 45°，较短一侧为上侧'],
])('%s: 화면 · CSV · 인쇄에 한국어가 남지 않는다', async (code, end) => {
  const print = vi.spyOn(window, 'print').mockImplementation(() => undefined);
  const was = location.pathname + location.search;
  const root = document.body.appendChild(document.createElement('div'));
  let dispose: (() => void) | undefined;
  const left = (e: Element): string[] => [e, ...e.querySelectorAll('*')].flatMap((x) => [...[...x.childNodes].filter((c) => c.nodeType === 3).map((c) => c.nodeValue!), x.getAttribute('aria-label') ?? '']).filter((x) => /[가-힣]/.test(x));
  try {
    history.replaceState(null, '', `/opencad-skp/${code}/`);
    dispose = await installLocalization(root);
    for (const m of [FRAME, FIXED, BRACES(2)]) {
      const s = show(m);
      const fields = [...s.box.querySelectorAll('.nest-scraps .nest-lot')];
      fields.forEach((_, g) => scrap(s, g, 0, '1500', '1'));
      type(s, 'length', '1000');
      go(s);
      const lots = barLots(m.list.rows, 1000, 4, undefined, () => [{ long: 1500, n: 1 }]);
      const csv = barsCsv(lots, m.list.rows, m.d.units, code, 1000);
      expect([code, left(s.box.appendChild(Object.assign(document.createElement('p'), { textContent: csv })))]).toEqual([code, []]);
      if (m === FRAME) expect(csv).toContain(end.replace(/^Left end: /, ''));
      // 가새 둘은 토막 하나에 맞대어 든다
      if (m.list.rows[0]!.names[0] === 'Brace') expect([code, texts(s.box, '.nest-out > h4')]).toEqual([code, ['뒤집지 않고 같은 부재끼리만 맞댄 각재']]);
      $(s, '.bar-print').click();
      expect([code, left(document.querySelector('body > .print-sheet')!)]).toEqual([code, []]);
      window.dispatchEvent(new Event('afterprint'));
      // 582차: 길이를 여럿, 한 묶음은 다르게
      type(s, 'length', '1000; 1300');
      if ($(s, '[data-bar="own-0"]')) type(s, 'own-0', '900; 2000');
      go(s);
      expect([code, left(s.box.querySelector('.nest-lots')!)]).toEqual([code, []]);
      $(s, '.bar-print').click();
      expect([code, left(document.querySelector('body > .print-sheet')!)]).toEqual([code, []]);
      root.append(s.box);
      await vi.waitFor(() => expect(left(s.box)).toEqual([]), { interval: 5 });
    }
    expect(print).toHaveBeenCalledTimes(6);
  } finally {
    window.dispatchEvent(new Event('afterprint'));
    dispose?.();
    root.remove();
    history.replaceState(null, '', was);
  }
});
