// @vitest-environment jsdom
/**
 * 588차: 부품마다의 가공 도면(src/app/drawview.ts · drawlay.ts) — 지은 이의 표에서 손으로 셈한 자리와 쪽에 적힌 글, 그린 자리를 견준다.
 * 어느 넓은 면을 앞으로, 어느 끝을 왼쪽으로 놓을지는 앱이 정하므로, 놓을 수 있는 네 가지를 모두 셈해 두고 쪽 전체가 그 가운데 하나와 꼭 같은지 본다(거울로 놓은 것은 거울의 네 가지뿐이다).
 * 무작위 판 600장의 견줌은 따로 한 번 했다(README)
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetEdges, saveEdge, saveThick } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { along, evenly, letter, rowsOf } from '../../src/app/drawlay';
import { drawingPage, DrawView, readRows, resetDrawings, type Rip } from '../../src/app/drawview';
import { plainText } from '../../src/app/filetext';
import { installLocalization, mixText } from '../../src/app/i18n';
import { plateDetails, platesCsv } from '../../src/app/platesview';
import type { PlateList, PlateLoop, PlateRow } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { box2, circle, holed, type Sink } from '../barents';
import { carving, drill, vee } from '../carveents';
import { boxed, hewn, veeCut } from '../cutents';
import { scene } from '../mateents';
import { board, carved, MIRROR, spin, T } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';

type P2 = [number, number];
const TAPE = { materials: [{ name: 'Tape', rgb: [1, 1, 1] as V }] };
function read(m: Model): { list: PlateList; shapes: PlateLoop[][] } {
  const s = skpToScene(vffOf(m), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', bar: '{0}', guess: false } });
  return { list: r.plates as PlateList, shapes: r.shapes! };
}
/** 첫 부품의 쪽 */
function page(m: Model, o: { sawn?: boolean; units?: typeof DEFAULT_UNITS; row?: number; rips?: Rip[] } = {}): HTMLElement {
  const { list, shapes } = read(m);
  const units = o.units ?? DEFAULT_UNITS;
  const edges = new EdgeView({ units } as never);
  edges.set(list, shapes);
  const row = o.row ?? 0;
  return drawingPage({ list, shapes, edges, row, count: list.rows[row]!.count, units, paper: 'a4p', sawn: !!o.sawn, ...(o.rips ? { rips: o.rips } : {}) });
}
/** 가공마다: 글과 자리들(이름은 떼고, 자리는 차례와 상관없이). 뒷면의 것은 앞에 「뒤」 */
function works(el: HTMLElement): string[] {
  let back = '';
  return [...el.querySelectorAll('tbody > tr')].flatMap((tr) => {
    const cap = tr.querySelector('.draw-cap');
    if (cap) back = cap.textContent!.startsWith('뒷면') ? '뒤 ' : '';
    const p = tr.querySelector('p');
    if (cap || !p?.querySelector('b')) return [];
    const bare = (s: string): string => s.replace(/^[A-Z]+\d* /, '');
    return [`${back}${bare(p.textContent!)}${[...tr.querySelectorAll('li')].map((x) => ` | ${x.querySelector('b') ? bare(x.textContent!) : x.textContent!}`).sort().join('')}`];
  }).sort();
}
/** 윗면 · 아랫면의 것 하나: 자리는 위에서 본 것 */
interface Feat { on: 'top' | 'bot' | 'both'; said: string; dots?: P2[]; row?: [P2, P2, string]; box?: [P2, P2] }
const f = (v: number): string => String(+v.toFixed(2));
/** 앱이 놓을 수 있는 네 가지에서의 글 */
function ways([L, W]: readonly number[], feats: readonly Feat[], mirror = false): string[][] {
  return [true, false].flatMap((top) => [false, true].map((half) => feats.map(({ on, said, dots, row, box }) => {
    const back = on !== 'both' && (on === 'top') !== top;
    const flip = (((top ? 0 : 1) + (mirror ? 1 : 0) + (half ? 1 : 0) + (back ? 1 : 0)) & 1) === 1;
    const at = ([x, y]: P2): P2 => [flip ? L! - x : x, half ? W! - y : y];
    const pair = (p: P2, q: P2, k: 0 | 1): P2 => [at(p)[k], at(q)[k]].sort((a, b) => a - b) as P2;
    const seats = box ? [`X ${f(pair(...box, 0)[0])}에서 ${f(pair(...box, 0)[1])}까지 · Y ${f(pair(...box, 1)[0])}에서 ${f(pair(...box, 1)[1])}까지`]
      : [...(row ? [`X ${pair(row[0], row[1], 0).map(f).join('부터 ')}까지 ${row[2]} · Y ${f(at(row[0])[1])}`] : []), ...(dots ?? []).map((p) => `X ${f(at(p)[0])} · Y ${f(at(p)[1])}`)];
    return `${back ? '뒤 ' : ''}${said}${seats.sort().map((s) => ` | ${s}`).join('')}`;
  }).sort()));
}
const texts = (el: Element, q: string): string[] => [...el.querySelectorAll(q)].map((x) => x.textContent!);
afterEach(() => { resetEdges(); resetDrawings(); vi.restoreAllMocks(); document.body.replaceChildren(); });

describe('588차: 쪽에 적은 자리', () => {
  const S: V = [764, 500, 18];
  const dot = (on: 'z+' | 'z-', x: number, y: number, r: number, depth?: number): Sink => ({ on, ring: circle(x, y, r), ...(depth ? { depth } : {}) });
  const side = holed(S, [
    ...Array.from({ length: 5 }, (_, k) => dot('z+', 69 + 32 * k, 37, 2.5, 12)), dot('z+', 300, 37, 2.5, 12),
    dot('z-', 600, 200, 17.5, 13), dot('z+', 650, 250, 5), { on: 'z-', ring: box2(100, 440, 300, 449), depth: 8 },
  ]);
  const FEATS: Feat[] = [
    { on: 'both', said: '넓은 면 관통 구멍 1개: 지름 10 mm', dots: [[650, 250]] },
    { on: 'top', said: '넓은 면 막힌 구멍 6개: 지름 5, 깊이 12 mm', row: [[69, 37], [197, 37], '32 간격으로 5개'], dots: [[300, 37]] },
    { on: 'bot', said: '넓은 면 막힌 구멍 1개: 지름 35, 깊이 13 mm', dots: [[600, 200]] },
    { on: 'bot', said: '넓은 면 홈 1개: 길이 200, 폭 9, 깊이 8 mm', box: [[100, 440], [300, 449]] },
  ];
  it('앞뒤로 판 옆판: 바로, 기울여 뒤집어, 거울로, 면이 뒤집힌 채 놓아도 왼쪽 아래에서 잰 자리다', () => {
    const inside: Ents = { ...side, faces: side.faces!.map((x) => ({ ...x, loops: x.loops.map((l) => [...l].reverse()) })) };
    const [flat, mirrored] = [ways(S, FEATS), ways(S, FEATS, true)];
    for (const [e, at, want] of [[side, T(spin(0)), flat], [side, T([-0.6, 0.8, 0, 0.8, 0.6, 0, 0, 0, -1], 900, 20, 40), flat], [side, T(MIRROR, 1500), mirrored], [inside, T(spin(33), 400, -200), flat]] as const) {
      const el = page(scene([['옆판', e, at]]));
      expect(want).toContainEqual(works(el));
      expect(texts(el, '.draw-cap')).toEqual(['앞면에서 본 모양 · 축척 1:8', '뒷면에서 본 모양(좌우로 뒤집음) · 축척 1:8']);
    }
  });
  it('617차: 현장 벽에 맞춘 필러는 어느 변을 몇 도 눕혀 켜는지 제 줄에 적는다(철물 구멍의 묶음 아래가 아니다)', () => {
    const el = page(scene([['필러', holed([724, 88, 18], []), T(spin(0))]]), { rips: [[3, 1.14], [0, 4]] });
    expect([texts(el, '.draw-rip'), texts(el, '.draw-sets')]).toEqual([['아래쪽 변을 뒷면이 좁게 1.1° 눕혀 켬', '왼쪽 변을 뒷면이 좁게 4° 눕혀 켬'], []]);
  });
  it('인치 모형: 인치로 넷째 자리까지 적고, 간격은 끝 자리가 맞을 만큼 적는다', () => {
    const inch = 25.4;
    const m = scene([['P', holed([30 * inch, 12 * inch, 0.75 * inch], Array.from({ length: 24 }, (_, k) => dot('z+', (2 + (k * 26) / 23) * inch, 3 * inch, 0.125 * inch, 0.5 * inch))), T(spin(12))]], {}, 0);
    const el = page(m, { units: { ...DEFAULT_UNITS, lengthUnit: 'inch' } });
    expect(texts(el, '.draw-size')).toEqual(['30 × 12 × 0.75 in']);
    // 26 / 23 = 1.130435: 넷째 자리로 적으면 스물셋 곱해 0.02 mm 넘게 어긋난다
    expect([3, 9].map((y) => [`넓은 면 막힌 구멍 24개: 지름 0.25, 깊이 0.5 in | X 2부터 28까지 1.13043 간격으로 24개 · Y ${y}`])).toContainEqual(works(el));
  });
  it('비스듬한 홈은 가운데 줄의 두 끝, 이어진 홈은 저마다 파낸 데의 두 끝, 따낸 윤곽은 꼭짓점의 자리', () => {
    const c = Math.cos(0.5), s = Math.sin(0.5);
    const lean = holed(S, [{ on: 'z+', ring: box2(-60, -4, 60, 4).map(([x, y]): P2 => [300 + x * c - y * s, 250 + x * s + y * c]), depth: 8 }]);
    const el = page(scene([['P', lean, T(spin(50))]]));
    const [ax, ay, bx, by] = /^중심선 \((.*); (.*)\) → \((.*); (.*)\)$/.exec(texts(el, '.draw-seats li')[0]!)!.slice(1).map(Number) as [number, number, number, number];
    // 가운데(300, 250)는 그대로이거나 반 바퀴 돌아 (464, 250)이고, 두 끝은 거기서 (52.66, 28.77)씩
    expect([[300, 464].includes(Math.round((ax + bx) / 2)), (ay + by) / 2, Math.abs(ax - bx) / 2, ((bx - ax) * (by - ay)) / 4]).toEqual([true, expect.closeTo(250, 1), expect.closeTo(60 * c, 1), expect.closeTo(3600 * c * s, 0)]);
    expect(texts(el, '.draw-how p')).toContain('비스듬히 놓인 것은 중심선의 두 끝을 (X; Y)로 적었습니다.');
    // 길이 700의 뒤판 홈에 폭 18의 선반 홈이 만나고, 한 모퉁이 60 × 80을 따냈다
    const e = page(scene([['P', carved([700, 400, 18], [[-1, 280, 10, 701, 289, 19], [100, -1, 10, 118, 285, 19], [-1, -1, -1, 60, 80, 19]]), T(spin(20))]]));
    expect(ways([700, 400], [
      { on: 'top', said: '넓은 면 홈 1개: 길이 700, 폭 9, 깊이 8 mm(이어짐)', box: [[0, 280], [700, 289]] },
      { on: 'top', said: '넓은 면 홈 1개: 길이 284.5, 폭 18, 깊이 8 mm(이어짐)', box: [[100, 0], [118, 289]] },
    ])).toContainEqual(works(e));
    const corners = texts(e, 'tr:nth-last-child(2) li').map((x) => x.replace(/^\d+ /, ''));
    const notch: P2[] = [[60, 0], [700, 0], [700, 400], [0, 400], [0, 80], [60, 80]];
    expect([(p: P2) => p, ([x, y]: P2): P2 => [700 - x, 400 - y]].map((to) => notch.map((p) => to(p).map(f)).map(([x, y]) => `X ${x} · Y ${y}`).sort())).toContainEqual([...corners].sort());
  });
  it('네모로 두른 V홈은 저마다 두 중심선이 만나는 점까지이고, 적은 길이와 자리가 같은 자다. 재단 크기로 그려도 그렇다', () => {
    const at: P2[] = [[60, 80], [700, 80], [700, 400], [60, 400]];
    const e = hewn(boxed([0, 0, 0, ...S]), at.map((p, i) => veeCut(p, at[(i + 1) % 4]!, 18, 12, 6)));
    const m = scene([['문', { ...e, faces: e.faces!.map((x) => (x.loops[0]!.every((v) => Math.abs(e.pts![v]![0]) < 1e-9) ? { ...x, mat: 0 } : x)) }, T(spin(40))]], TAPE);
    const said = (long: number): string => `넓은 면 홈 2개: 길이 ${long}(두 끝이 다른 홈과 만남), 폭 12(V홈, 각 90°), 깊이 6 mm`;
    /** by: 왼쪽 변에서 재단한 만큼 */
    const want = (by: number): string[][] => [false, true].map((half) => {
      const x = (a: number, b: number): string => (half ? [764 - b, 764 - a] : [a - by, b - by]).map(f).join('에서 '), y = (a: number, b: number): string => (half ? [500 - b, 500 - a] : [a, b]).map(f).join('에서 ');
      return [`${said(320)} | X ${x(54, 66)}까지 · Y ${y(80, 400)}까지 | X ${x(694, 706)}까지 · Y ${y(80, 400)}까지`, `${said(640)} | X ${x(60, 700)}까지 · Y ${y(394, 406)}까지 | X ${x(60, 700)}까지 · Y ${y(74, 86)}까지`].map((v) => { const [head, ...l] = v.split(' | '); return [head, ...l.sort()].join(' | '); }).sort();
    });
    const el = page(m);
    expect(want(0)).toContainEqual(works(el));
    expect(texts(el, '.draw-how p')).toContain('다른 홈과 만난 V홈의 끝은 두 중심선이 만나는 점입니다.');
    saveEdge(null, 'Tape', true);
    saveThick(null, 'Tape', 2);
    expect(want(2)).toContainEqual(works(page(m, { sawn: true })));
  });
  it('V홈과 끝이 뾰족한 구멍도 자리가 있고, 옆면의 것은 변과 끝에서 잰 글로. 넷 넘게 고르게 늘어선 자리는 묶는다', () => {
    const el = page(scene([['P', carving(S, [{ on: 'top', at: [200, 100], prof: drill(4, 10, 118) }], [{ on: 'top', along: 'u', s: [0, 764], prof: vee(300, 10, 0, 5) }]), T(spin(0))]]));
    expect(ways(S, [{ on: 'top', said: '끝이 뾰족한 구멍 1개: 지름 8, 깊이 10(곧은 데까지, 뾰족한 끝까지는 12.4, 끝의 각 118°) mm', dots: [[200, 100]] }, { on: 'top', said: '넓은 면 홈 1개: 길이 764, 폭 10(V홈, 각 90°), 깊이 5 mm', box: [[0, 295], [764, 305]] }])).toContainEqual(works(el));
    const sides = page(scene([['P', holed(S, [...Array.from({ length: 6 }, (_, k): Sink => ({ on: 'y-', ring: circle(100 + 64 * k, 9, 4), depth: 30 })), { on: 'x-', ring: circle(60, 9, 4), depth: 25 }]), T(spin(0))]]));
    const said = (long: string, a: number, short: string, b: number): string[] => [`${long} 변 구멍 6개: 지름 8, 깊이 30, 앞면에서 9, 왼쪽 끝에서 ${a}부터 ${a + 320}까지 64 간격으로 6개 mm`, `${short} 변 구멍 1개: 지름 8, 깊이 25, 앞면에서 9, 아래 끝에서 ${b} mm`].sort();
    expect([said('아래쪽', 100, '왼쪽', 60), said('위쪽', 344, '오른쪽', 440), said('아래쪽', 344, '오른쪽', 60), said('위쪽', 100, '왼쪽', 440)]).toContainEqual(works(sides));
  });
});

describe('588차: 그린 것', () => {
  /** 길에 든 점들 */
  const points = (d: string): P2[] => [...d.matchAll(/([ML])([-\d.]+) ([-\d.]+)|A[\d.]+ [\d.]+ 0 \d \d ([-\d.]+) ([-\d.]+)/g)].map((m) => [Number(m[2] ?? m[4]), Number(m[3] ?? m[5])]);
  const reach = (d: string): [number, number, number, number] => points(d).reduce((m, [x, y]) => [Math.min(m[0], x), Math.min(m[1], y), Math.max(m[2], x), Math.max(m[3], y)], [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number]);
  const paths = (svg: Element, width: string): string[] => [...svg.querySelectorAll(`path[stroke-width="${width}"]`)].map((p) => p.getAttribute('d')!);
  it('구멍과 홈을 적은 자리에 축척대로 그리고, 뒷면은 좌우를 뒤집는다', () => {
    const el = page(scene([['P', holed([600, 300, 18], [{ on: 'z+', ring: circle(100, 80, 17.5), depth: 13 }, { on: 'z+', ring: circle(500, 80, 17.5), depth: 13 }, { on: 'z-', ring: box2(400, 200, 500, 240), depth: 5 }]), T(spin(0))]]));
    const said = works(el).map((x) => [...x.matchAll(/ \| X ([\d.]+)(?:에서 ([\d.]+)까지)? · Y ([\d.]+)(?:에서 ([\d.]+)까지)?/g)].map((m) => [m[1], m[3], m[2] ?? m[1], m[4] ?? m[3]].map(Number)));
    [...el.querySelectorAll('svg')].forEach((svg, i) => {
      const scale = Number(texts(el, '.draw-cap')[i]!.split('1:')[1]);
      const o = reach(paths(svg, '.4')[0]!);
      expect([(o[2] - o[0]) * scale, (o[3] - o[1]) * scale].map(Math.round)).toEqual([600, 300]);
      const drawn = paths(svg, '.18').map(reach).map((b) => [(b[0] - o[0]) * scale, (o[3] - b[3]) * scale, (b[2] - o[0]) * scale, (o[3] - b[1]) * scale]);
      // 둥근 것은 가운데로 견준다
      const mid = drawn.map((b) => (Math.abs(b[2]! - b[0]! - 35) < 0.5 ? [(b[0]! + b[2]!) / 2, (b[1]! + b[3]!) / 2, (b[0]! + b[2]!) / 2, (b[1]! + b[3]!) / 2] : b).map((v) => Math.round(v)));
      const want = said.filter((_, k) => works(el)[k]!.startsWith('뒤 ') === (i === 1)).flat();
      expect([...mid].sort()).toEqual([...want].sort());
    });
  });
  it('이름은 서로 겹치지 않고, 둘 자리가 없으면 몇 개인지 적는다. 표에는 모두 있다', () => {
    // 지름 1.6의 구멍 324개를 줄이 고르지 않게 빽빽이
    const ring = (i: number): P2[] => circle(100 + 6 * (i % 18) + (i * 7) % 3, 60 + 6 * Math.floor(i / 18) + (i * 5) % 4 / 2, 0.8, 6);
    const el = page(scene([['P', holed([600, 300, 18], Array.from({ length: 324 }, (_, i) => ({ on: 'z+' as const, ring: ring(i), depth: 5 }))), T(spin(0))]]));
    const count = texts(el, '.draw-seats li').reduce((s, x) => s + Number(/간격으로 (\d+)개/.exec(x)?.[1] ?? 1), 0);
    const words = [...el.querySelectorAll('svg text')].map((t) => { const [x, y, s] = ['x', 'y', 'font-size'].map((k) => Number(t.getAttribute(k))) as [number, number, number]; const w = 0.29 * s * t.textContent!.length; return { t: t.textContent!, b: t.hasAttribute('transform') ? [x - s / 2, y - w, x, y + w] : [x - w, y - 0.7 * s, x + w, y] }; });
    const over = words.flatMap((a, i) => words.slice(0, i).filter((q) => a.b[0]! < q.b[2]! && q.b[0]! < a.b[2]! && a.b[1]! < q.b[3]! && q.b[1]! < a.b[3]!).map((q) => `${a.t} ${q.t}`));
    const lost = Number(/못한 것 (\d+)개/.exec(texts(el, '.draw-fig p').join())?.[1] ?? 0);
    expect([count, over, lost > 0, words.filter((x) => /^A\d+$/.test(x.t)).length + lost]).toEqual([324, [], true, el.querySelectorAll('.draw-seats li').length]);
  });
});

describe('588차: 어느 크기인지와 적지 못한 것', () => {
  const S: V = [600, 300, 18];
  /** 왼쪽 변(x = 0)과 아래쪽 변(y = 0)에 테이프 */
  const taped = (e: Ents): Ents => ({ ...e, faces: e.faces!.map((x) => (([0, 1] as const).some((k) => x.loops[0]!.every((v) => Math.abs(e.pts![v]![k]) < 1e-9)) ? { ...x, mat: 0 } : x)) });
  const panel = taped(carved(S, [[-1, 200, 10, 150, 218, 19], [400, 50, -1, 440, 90, 19]]));
  const CUT = '이 쪽의 자리와 크기는 재단 크기(테이프를 붙이기 전)에서 잰 것입니다.';
  const DONE = '이 쪽의 자리와 크기는 마감 크기(테이프를 붙인 뒤)에서 잰 것입니다.';
  it('재단 크기로 고르면 재단한 판의 끝에서 잰 자리와 줄어든 홈이고, 마감 크기로 고르면 모형 그대로다. 쪽마다 어느 것인지 적는다', () => {
    saveEdge(null, 'Tape', true);
    saveThick(null, 'Tape', 2);
    const m = scene([['P', panel, T(spin(15))]], TAPE);
    const hole = '넓은 면 둥글지 않은 관통 구멍 1개: 길이 40, 폭 40 mm';
    const [done, cut] = [page(m), page(m, { sawn: true })];
    expect(texts(done, '.draw-size')).toEqual(['마감 600 × 300 × 18 mm · 재단 598 × 298 × 18 mm']);
    expect([texts(done, '.draw-basis'), texts(cut, '.draw-basis')]).toEqual([[DONE], [CUT]]);
    expect(ways(S, [{ on: 'both', said: hole, box: [[400, 50], [440, 90]] }, { on: 'top', said: '넓은 면 홈 1개: 길이 150, 폭 18, 깊이 8 mm', box: [[0, 200], [150, 218]] }])).toContainEqual(works(done));
    // 두 변이 2씩 들어와 598 × 298이고, 왼쪽으로 트인 홈은 148이다
    expect(ways([598, 298], [{ on: 'both', said: hole, box: [[398, 48], [438, 88]] }, { on: 'top', said: '넓은 면 홈 1개: 길이 148, 폭 18, 깊이 8 mm', box: [[0, 198], [148, 216]] }])).toContainEqual(works(cut));
    expect(texts(cut, 'tbody p').filter((x) => /엣지/.test(x))).toHaveLength(2);
  });
  it('엣지가 둘이면 어느 변이 어느 재질인지 DXF의 도면층과 같은 이름으로 도면과 글에 함께 적는다. 하나면 굵은 선만', () => {
    const e = carved(S, []);
    const two: Ents = { ...e, faces: e.faces!.map((x) => { const k = ([0, 1] as const).findIndex((c) => x.loops[0]!.every((v) => Math.abs(e.pts![v]![c]) < 1e-9)); return k < 0 ? x : { ...x, mat: k }; }) };
    const m = scene([['P', two, T(spin(0))]], { materials: [...TAPE.materials, { name: 'Black', rgb: [0, 0, 0] as V }] });
    const names = (el: Element): string[] => texts(el, 'svg text').filter((x) => x.startsWith('EDGE')).sort();
    saveEdge(null, 'Tape', true);
    const one = page(m);
    expect([names(one), one.querySelectorAll('path[stroke-width=".9"]').length]).toEqual([[], 1]);
    saveEdge(null, 'Black', true);
    const el = page(m);
    // 아래쪽 변(600)이 길어 먼저다
    expect([names(el), texts(el, 'tbody p').filter((x) => x.startsWith('EDGE'))]).toEqual([['EDGE_1', 'EDGE_2'], [expect.stringMatching(/^EDGE_1 · 엣지 Black: \S+ 변 600 mm$/), expect.stringMatching(/^EDGE_2 · 엣지 Tape: \S+ 변 300 mm$/)]]);
  });
  it('재단 크기를 셈하지 못한 부품은 까닭을 적고 마감 크기로 그린다', () => {
    saveEdge(null, 'Tape', true);
    saveThick(null, 'Tape', NaN);
    const { list, shapes } = read(scene([['P', panel, T(spin(0))]], TAPE));
    const edges = new EdgeView({ units: DEFAULT_UNITS } as never);
    edges.set(list, shapes);
    vi.spyOn(edges, 'cutting', 'get').mockReturnValue(true);
    vi.spyOn(edges, 'cut').mockReturnValue({ why: '변의 일부에만 엣지가 있음' });
    const el = drawingPage({ list, shapes, edges, row: 0, count: 1, units: DEFAULT_UNITS, paper: 'a4p', sawn: true });
    expect([texts(el, '.draw-basis'), texts(el, '.draw-warn li'), texts(el, '.draw-size')]).toEqual([[DONE], ['재단 크기를 셈하지 못함(변의 일부에만 엣지가 있음)'], ['마감 600 × 300 × 18 mm']]);
  });
  it('크기를 읽지 못한 구멍이 있으면 그 쪽에 적는다', () => {
    // 옆면에서 기울여 뚫은 구멍
    const el = page(scene([['P', board([[0, 0], [600, 0], [600, 300], [0, 300]], 18, [{ edge: 0, at: 100, z: 9, r: 3, depth: 40, lean: 4 }]), T(spin(0))]]));
    expect(texts(el, '.draw-warn p, .draw-warn li')).toEqual(['이 쪽에 적지 못했거나 따로 볼 것', '옆면에 구멍이나 홈이 있음(윤곽에 없음)']);
    expect(texts(page(scene([['P', carved(S, []), T(spin(0))]])), '.draw-warn')).toEqual([]);
  });
  it('각재: 가공을 면마다 이름과 자리로(591차부터 — 여섯 면은 tests/app/packlay591.test.ts)', () => {
    const el = page(scene([['다리', carved([700, 45, 45], [[560, 15, 20, 640, 25, 46]]), T(spin(9))]]));
    const [cap] = texts(el, '.draw-cap').slice(-1);
    expect([el.querySelectorAll('svg').length, texts(el, 'tbody p b'), texts(el, '.draw-seats li')]).toEqual([cap!.startsWith('앞쪽 면') ? 1 : 2, ['A'], [expect.stringMatching(/^X (60에서 140|560에서 640)까지 · Y (15에서 25|20에서 30)까지$/)]]);
    expect(texts(el, 'tbody p').find((x) => x.startsWith('A '))).toMatch(/^A \S+ 면 홈 1개: 길이 80, 폭 10, 깊이 25 mm$/);
  });
});

describe('588차: 인쇄하는 묶음', () => {
  const model = scene([['민판', carved([500, 200, 18], []), T(spin(0), 0, -600)], ['홈판', carved([600, 300, 18], [[-1, 200, 10, 150, 218, 19]]), T(spin(0), 0, 600), T(spin(0), 0, 1200)], ['문', holed([700, 300, 18], [{ on: 'z+', ring: circle(100, 50, 17.5), depth: 13 }]), T(spin(0), 0, 1800)]]);
  function show(picks: Map<number, number[]> | null = null) {
    const { list, shapes } = read(model);
    const d = { units: DEFAULT_UNITS, name: 'a.skp' } as never;
    const edges = new EdgeView(d);
    edges.set(list, shapes);
    const view = new DrawView(d, edges, { picks: () => picks, notice: () => [] } as never);
    view.set(list, shapes);
    const box = document.body.appendChild(document.createElement('div'));
    const pages: string[][] = [];
    window.print = vi.fn(() => void pages.push([...document.querySelectorAll('body > .print-draws .draw-name')].map((x) => x.textContent!)));
    const $ = <E extends HTMLElement>(q: string): E => box.querySelector<E>(q)!;
    const type = (s: string): void => { const x = $<HTMLInputElement>('[data-draw="rows"]'); x.value = s; x.dispatchEvent(new Event('input', { bubbles: true })); };
    const print = (): string[] | undefined => { const n = pages.length; $<HTMLFormElement>('form').requestSubmit(); window.dispatchEvent(new Event('afterprint')); return pages[n]; };
    return { list, view, box, $, type, print, render: () => { box.replaceChildren(); view.render(box); } };
  }
  it('번호를 비우면 모두, 적으면 그 부품만, 없는 번호는 까닭을 적고 인쇄하지 않는다. 가공이 없는 부품은 뺄 수 있다', () => {
    const s = show();
    s.view.open(-1);
    s.render();
    const names = s.list.rows.map((r, i) => `${i + 1} ${r.names[0]} · 부품 ${r.count}개`);
    expect([s.$('.draw-sum').textContent, s.print()]).toEqual(['부품 3종을 저마다 새 쪽에', names]);
    s.type('2~3');
    expect(s.print()).toEqual(names.slice(1));
    s.type('4');
    expect([s.print(), s.$('.nest-error').hidden, s.$('[data-draw="rows"]').getAttribute('aria-invalid'), document.activeElement === s.$('[data-draw="rows"]')]).toEqual([undefined, false, 'true', true]);
    s.type('');
    expect([s.$('.nest-error').hidden, s.$('[data-draw="rows"]').hasAttribute('aria-invalid')]).toEqual([true, false]);
    s.$('[data-draw="worked"]').click();
    const plain = s.list.rows.findIndex((r) => r.names[0] === '민판');
    expect([s.$('.draw-sum').textContent, s.print()]).toEqual(['부품 2종을 저마다 새 쪽에 · 가공이 없어 뺀 부품 1종', names.filter((_, i) => i !== plain)]);
  });
  it('줄을 눌러 둔 채 펴면 그 부품만이고, 앞 판과 견줘 고른 부품만 쓰는 중이면 그 개수다', () => {
    const at = show().list.rows.findIndex((r) => r.count === 2);
    const s = show(new Map([[at, [1]]]));
    s.view.open(at);
    s.render();
    expect([s.$<HTMLInputElement>('[data-draw="rows"]').value, s.print()]).toEqual([String(at + 1), [`${at + 1} 홈판 · 부품 1개(모두 2개 가운데)`]]);
    s.type(String(((at + 1) % 3) + 1));
    expect(s.print()).toBeUndefined();
  });
  it.each(['en', 'de', 'ja', 'zh-CN'])('%s: 쪽과 묶음, 부품의 줄과 CSV에 한국어가 남지 않는다', async (code) => {
    const [root, was] = [document.body.appendChild(document.createElement('div')), location.pathname];
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const m = every();
      const plain = [page(m)];
      saveEdge(null, 'Tape', true);
      saveThick(null, 'Tape', 1);
      const odd = strange();
      const edges = new EdgeView({ units: DEFAULT_UNITS } as never);
      edges.set(odd.list, odd.shapes);
      const pages = [...plain, page(m), page(m, { sawn: true }), ...odd.list.rows.map((_, row) => drawingPage({ ...odd, edges, row, count: 1, units: DEFAULT_UNITS, paper: 'a4p', sawn: true }))];
      const left = pages.flatMap((el) => texts(el, 'p, li')).filter((x) => /[가-힣]/.test(x));
      expect([left, pages.flatMap((el) => texts(el, '.draw-warn li')).length]).toEqual([[], 9]);
      const more = ['도면에 자리가 없어 이름을 적지 못한 것 3개: 표의 자리로 찾으세요', '부품 목록에 있는 번호를 「1, 3~5」처럼 넣으세요.', '재는 기준', '마감 크기', '재단 크기', '마감 크기는 테이프를 붙인 뒤, 재단 크기는 붙이기 전의 크기입니다. 어느 크기로 쟀는지 쪽마다 적습니다.', '가공이 없어 뺀 부품 2종'];
      expect(more.map((x) => mixText([x])).filter((x) => /[가-힣]/.test(x))).toEqual([]);
      // 부품의 줄과 CSV: 곧게 판 것의 갈래마다
      expect(odd.list.rows.flatMap((r, i) => plateDetails(r, DEFAULT_UNITS, new Set(['Tape']), edges.cut(i)).map(mixText)).filter((x) => /[가-힣]/.test(x))).toEqual([]);
      expect(platesCsv(odd.list, DEFAULT_UNITS, code, new Set(['Tape']), edges)).not.toMatch(/[가-힣]/);
      const s = show();
      root.append(s.box);
      s.view.open(-1);
      s.render();
      await vi.waitFor(() => expect([...root.querySelectorAll('*')].flatMap((x) => [...x.childNodes].filter((c) => c.nodeType === 3 && /[가-힣]/.test(c.nodeValue!)).map((c) => c.nodeValue))).toEqual([]), { interval: 5 });
    } finally {
      dispose?.();
      history.replaceState(null, '', was);
    }
  });
  /** 갈래를 고루 담은 판: 늘어선 구멍, 비스듬한 홈, 네모나지 않은 자리, 따낸 모퉁이, 옆면 구멍, 뒷면 */
  function every(): Model {
    const e = holed([700, 400, 18], [...Array.from({ length: 5 }, (_, k): Sink => ({ on: 'z+', ring: circle(50 + 32 * k, 40, 2.5), depth: 12 })), { on: 'z-', ring: circle(300, 200, 17.5), depth: 13 }, { on: 'z+', ring: [[400, 100], [460, 100], [430, 150]], depth: 5 }, { on: 'z+', ring: [[500, 200], [600, 250], [596, 258], [496, 208]], depth: 6 }, { on: 'z+', ring: box2(100, 300, 160, 340) }, { on: 'x-', ring: circle(100, 9, 4), depth: 25 }]);
    return scene([['Panel', { ...e, faces: e.faces!.map((x) => (x.loops[0]!.every((v) => Math.abs(e.pts![v]![0]) < 1e-9) ? { ...x, mat: 0 } : x)) }, T(spin(0)), T(spin(0), 0, 900)]], TAPE);
  }
  /** 지은 목록: 읽지 못한 것과 드문 윤곽(둥근 모퉁이와 안으로 파인 호, 둥근 판, 꼭짓점이 많은 판) */
  function strange(): { list: PlateList; shapes: PlateLoop[][] } {
    const line = (a: P2, b: P2): PlateLoop['segs'][number] => ({ kind: 'line', a, b });
    const plate = (o: Partial<PlateRow>): PlateRow => ({ names: ['P'], count: 2, size: [600, 300, 18], mats: ['Oak'], edges: [], tags: [], nodes: [0, 1], holes: 0, depths: [], ...o });
    const bent: PlateLoop = { layer: 'OUTLINE', segs: [line([0, 0], [580, 0]), { kind: 'arc', c: [580, 20], r: 20, from: -Math.PI / 2, to: 0 }, line([600, 20], [600, 270]), { kind: 'arc', c: [600, 300], r: 30, from: Math.PI, to: 1.5 * Math.PI }, line([570, 300], [0, 300]), line([0, 300], [0, 0])] };
    const many = Array.from({ length: 80 }, (_, k): P2 => [300 + 300 * Math.cos((k * Math.PI) / 40), 150 + 150 * Math.sin((k * Math.PI) / 40)]);
    const box = (x: number, layer: string): PlateLoop => ({ layer, segs: ([[x, 20], [x + 60, 20], [x + 60, 60], [x, 60]] as P2[]).map((a, k, l) => line(a, l[(k + 1) % 4]!)) });
    const rims: PlateRow['rims'] = [{ mat: 'Tape', len: 100, all: 200, spans: [{ side: 3, edge: 600, len: 100, on: [0, 0, 0.2], segs: [] }] }];
    const mills: PlateRow['mills'] = [{ kind: 'hole', d: 8, depth: 18, on: 9 }, { kind: 'hole', len: 60, wide: 40, depth: 18, round: 1, on: 1 }, { kind: 'hole', len: 60, wide: 40, depth: 18, odd: true, on: 1 }, { kind: 'pocket', d: 35, depth: 13, back: true, on: 2 }, { kind: 'pocket', len: 60, wide: 40, depth: 8, corner: { r: 5 }, on: 2 }, { kind: 'pocket', len: 60, wide: 40, depth: 8, odd: true, on: 2 }, { kind: 'pocket', len: 600, wide: 289, depth: 8, odd: true, runs: [{ len: 600, wide: 9 }], on: 2 }];
    const rows = [plate({ holes: 5, depths: [3, 8, 13], side: true, slope: true, tilt: true, cavity: true, twin: 1, mills, rims }), plate({ size: [300, 300, 18], side: true, hidden: true }), plate({}), plate({ bar: true, slope: true, size: [800, 50, 40], works: [{ face: 4, kind: 'hole', at: [10, 20], d: 8, depth: 20 }] })];
    return { list: { rows, other: [], rough: 0, guessed: 0, size: [0, 0], unit: 'mm' }, shapes: [[bent, box(100, 'HOLES'), box(300, 'POCKET_8')], [{ layer: 'OUTLINE', segs: [{ kind: 'circle', c: [150, 150], r: 150 }] }], [{ layer: 'OUTLINE', segs: many.map((a, k) => line(a, many[(k + 1) % 80]!)) }], [box(0, 'OUTLINE')]] };
  }
});

describe('588차: 자리를 묶는 셈', () => {
  it('같은 간격으로 셋 넘게 늘어선 것만 묶고, 0.02 mm 넘게 어긋난 것에서 끊는다', () => {
    expect(evenly([0, 32, 64, 96], 3)).toEqual([[0, 4]]);
    expect(evenly([0, 32, 64.03, 96], 3)).toEqual([]);
    expect(evenly([0, 9.5, 41.5, 73.5, 105.5], 3)).toEqual([[1, 4]]);
    expect(evenly([5, 5, 5], 3)).toEqual([]);
    // 조금씩 밀리는 것은 한 줄이 아니다
    expect(evenly(Array.from({ length: 30 }, (_, k) => 32 * k + 0.004 * k * k), 30)).toEqual([]);
  });
  it('가로줄과 세로줄이 한 자리를 나눠 가지면 긴 줄이 쓰고, 하나도 빠지거나 겹치지 않는다', () => {
    const l: P2[] = [...Array.from({ length: 6 }, (_, k): P2 => [10 + 20 * k, 10]), ...Array.from({ length: 4 }, (_, k): P2 => [10, 40 + 30 * k]), [200, 77]];
    const seats = rowsOf(l);
    expect(seats.map(({ at, run }) => at ?? [run!.axis, run!.n, run!.from, run!.to])).toEqual([[0, 6, [10, 10], [110, 10]], [1, 4, [10, 40], [10, 130]], [200, 77]]);
  });
  it('이름은 I와 O를 건너뛰고 스물넷 뒤에 두 글자, 번호의 글은 여러 꼴로', () => {
    expect([0, 7, 8, 13, 23, 24, 47, 48].map(letter)).toEqual(['A', 'H', 'J', 'P', 'Z', 'AA', 'AZ', 'BA']);
    expect([readRows('', 3), readRows(' 1, 3 ~ 4 ', 5), readRows('２－３', 5), readRows('3;1 3', 3), readRows('0', 3), readRows('3~2', 3), readRows('4', 3), readRows('1.5', 3)]).toEqual([[0, 1, 2], [0, 2, 3], [1, 2], [0, 2], null, null, null, null]);
    expect(plainText([along(f, 1)([463, 37, 69, 101, 133])])).toBe('37부터 133까지 32 간격으로 4개, 463');
  });
});
