// @vitest-environment jsdom
/**
 * 577차: 옆면 구멍과 홈의 자리와 깊이를 재단한 판의 끝에서도 — 목록·CSV·DXF·배치 DXF가 같은 자리를 말하는가, 테이프를 떼어 낸 판을 따로 그려 읽으면 그 자리인가(거꾸로), 실제 가구를 통째로 지은 견줌(tests/sawnents.ts), 네 언어.
 * 손으로 지은 고리로 보는 셈은 tests/convert/sidecuts577.test.ts. 가구 1,500벌은 따로 한 번 견주었다(README)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetEdges, saveEdge, saveThick } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { exportScope } from '../../src/app/exportparts';
import { installLocalization, mixText } from '../../src/app/i18n';
import { NestView } from '../../src/app/nestview';
import { plateDetails, platesCsv } from '../../src/app/platesview';
import type { PlateList, PlateLoop } from '../../src/app/protocol';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { carving, drill, sunk, tee, vee } from '../carveents';
import { type DxfFile, readDxf } from '../dxfread';
import { type Bite, board, bored, domino, I, type P2, rect, spin, T, type Tube } from '../plateents';
import { dress, furniture, sawnDiff } from '../sawnents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';
import { scene } from '../versusents';

const NAMES = ['Oak', 'A', 'B', 'C', 'D'];
const MATS = { materials: NAMES.map((name) => ({ name, rgb: [180, 150, 100] as V })) };
const [A, B] = [1, 2];
const none = undefined;
interface Made { list: PlateList; shapes: PlateLoop[][]; d: SkpDoc }
function made(m: Model): Made {
  const b = vffOf(m);
  const d = createDoc('a.skp', b.length, { scene: skpToScene(b, { name: 'a.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'a.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', guess: false } });
  return { list: r.plates as PlateList, shapes: r.shapes!, d };
}
const drain = <X>(steps: Generator<void, X>): X => {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
};
const view = (m: Made, thick: Record<string, number>): EdgeView => {
  for (const [n, mm] of Object.entries(thick)) {
    saveEdge(localStorage, n, true);
    saveThick(localStorage, n, mm);
  }
  const v = new EdgeView(m.d);
  v.set(m.list, m.shapes);
  return v;
};
/** 네모난 판: mats는 아래·오른쪽·위·왼쪽 변의 재질 */
const painted = (w: number, d: number, mats: (number | undefined)[], e: Ents): Ents => dress(e, [{ pts: rect(w, d), mats }], 0);
/** 아래 변이 두 토막인 판 */
const HALF: P2[] = [[0, 0], [210, 0], [420, 0], [420, 200], [0, 200]];
const at = made(scene([
  // 옆면 구멍 셋과 홈, 넓은 면의 V홈. 아래 변 A, 왼쪽 변 B
  ['Rail', painted(800, 300, [A, none, none, B], carving([800, 300, 18],
    [{ on: 'x-', at: [60, 9], prof: [[0, 4], [25, 4]] }, { on: 'x+', at: [60, 9], prof: drill(4, 25, 118) }, { on: 'y-', at: [200, 9], prof: sunk(6, 3, 90, 40) }],
    [{ on: 'y+', along: 'u', s: [100, 799.5], prof: vee(9, 6, 6, 8) }, { on: 'top', along: 'u', s: [0, 800], prof: vee(150, 6, 0, 3) }])), T(I)],
  // 테이프에만 든 얕은 구멍, 둥근 끝이 걸치는 홈, 맞은편까지 뚫린 구멍
  ['Stile', painted(500, 100, [A, A, A, A], carving([500, 100, 18],
    [{ on: 'x-', at: [50, 9], prof: [[0, 4], [1.5, 4]] }, { on: 'y-', at: [120, 9], prof: [[0, 4], [100, 4]], through: true }],
    [{ on: 'x+', along: 'u', s: [20, 80], prof: tee(9, 4, 8, 3, 9) }])), T(spin(90), 2000)],
  ['Domino', painted(320, 140, [none, none, none, A], domino([320, 140, 18], 15.5, 9, 28, 8, 20)), T(I, 3000)],
  // 테이프가 없는 판과, 변의 절반에만 붙은 판
  ['Plain', painted(400, 200, [none, none, none, none], bored([400, 200, 18], [{ cx: 90, cz: 9, r: 4, s: 0, y0: 0, y1: 30 }], [])), T(I, 4000)],
  ['Half', dress(board(HALF, 18, [{ edge: 0, at: 90, z: 9, r: 4, depth: 30 }]), [{ pts: HALF, mats: [A, none, none, none, none] }], 0), T(I, 5000)],
], MATS));
const TAPES = { A: 2, B: 1 };
const csv = (v: EdgeView, code = 'ko', m = at): string => platesCsv(m.list, m.d.units, code, v.chosen, v);
const grid = (text: string): string[][] => text.replace('\ufeff', '').trimEnd().split('\r\n').map((l) => [...`,${l}`.matchAll(/,(?:"([^"]*)"|([^,]*))/g)].map((c) => c[1] ?? c[2]!));
const lines2 = (v: EdgeView): string[] => at.list.rows.flatMap((r, i) => plateDetails(r, at.d.units, v.chosen, v.cut(i)).map(mixText));
const dice = (seed: number): (() => number) => {
  let s = seed;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
};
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
const lines = (v: EdgeView | null, m = at): string[][] => m.list.rows.map((r, i) => [r.names[0]!, ...plateDetails(r, m.d.units, v?.chosen, v?.cut(i)).map(mixText).filter((s) => /구멍 \d|홈 \d|못함/.test(s))]);
beforeEach(() => {
  resetEdges();
  localStorage.clear();
});
afterEach(() => document.body.replaceChildren());

/** 고리마다 도면층과 두른 네모 */
const boxes = (f: DxfFile): { layer: string; lo: P2; hi: P2 }[] =>
  f.rings.filter((r) => r.closed && r.pts).map((r) => {
    const [x, y] = [0, 1].map((k) => r.pts!.map((p) => p[k]!)) as [number[], number[]];
    return { layer: r.layer, lo: [Math.min(...x), Math.min(...y)], hi: [Math.max(...x), Math.max(...y)] };
  });
/** 옆면 구멍과 홈의 네모마다: 든 재단 윤곽의 크기와, 그 왼쪽 아래에서 잰 네모. 재단 윤곽 밖으로 나갔으면 「밖」 */
const inCut = (f: DxfFile): string[] => {
  const all = boxes(f);
  return all.filter((b) => /^(SIDE|SLOT|OBLONG)/.test(b.layer)).map((b) => {
    const o = all.find((x) => /^(OUTLINE|FINISH)$/.test(x.layer) && [0, 1].every((k) => b.lo[k]! > x.lo[k]! - 0.01 && b.hi[k]! < x.hi[k]! + 0.01) && !all.some((y) => y.layer === 'OUTLINE' && x.layer === 'FINISH' && [0, 1].every((k) => y.lo[k]! > x.lo[k]! - 0.01 && y.hi[k]! < x.hi[k]! + 0.01)));
    const n = (v: number): number => +v.toFixed(2) || 0;
    return o ? `${o.layer} ${n(o.hi[0] - o.lo[0])}×${n(o.hi[1] - o.lo[1])} ${b.layer}: ${[b.lo[0] - o.lo[0], b.lo[1] - o.lo[1], b.hi[0] - o.lo[0], b.hi[1] - o.lo[1]].map(n).join()}` : `밖 ${b.layer}`;
  }).sort();
};

describe('577차 재단한 판에서의 자리 — 손으로 셈한 판', () => {
  it('목록: 달라진 값만 괄호 안에. 테이프에만 든 것, 둥근 끝이 걸친 것은 그렇다고 적고, 테이프가 없는 판과 셈하지 못한 판은 전과 같다', () => {
    const v = view(at, TAPES);
    expect(lines(v)).toEqual([
      ['Rail',
        '넓은 면 홈 1개: 길이 800, 폭 6(V홈, 각 90°), 깊이 3 mm(재단한 판에서는 홈 길이 799)',
        '왼쪽 변 구멍 1개: 지름 8, 깊이 25, 앞면에서 9, 아래 끝에서 240 mm(재단한 판에서는 깊이 24, 아래 끝에서 238)',
        '오른쪽 변 구멍 1개: 지름 8, 깊이 25(곧은 데까지, 뾰족한 끝까지는 27.4, 끝의 각 118°), 앞면에서 9, 아래 끝에서 60 mm(재단한 판에서는 아래 끝에서 58)',
        '아래쪽 변 구멍 1개: 지름 6(입구는 접시 자리로 12, 90°), 깊이 40, 앞면에서 9, 왼쪽 끝에서 200 mm(재단한 판에서는 지름 6(입구는 접시 자리로 8, 90°), 깊이 38, 왼쪽 끝에서 199)',
        // 왼쪽 끝의 0.5 mm는 테이프 1 mm 안이라 재단한 판에서는 끝이 트인다
        '위쪽 변 홈 1개: 길이 699.5, 폭 6, 깊이 8, 앞면에서 홈까지 6, 왼쪽 끝에서 홈까지 0.5 mm(재단한 판에서는 왼쪽 끝부터 길이 699)'],
      ['Stile',
        '오른쪽 변 구멍 1개: 지름 8, 깊이 1.5, 앞면에서 9, 아래 끝에서 50 mm(테이프에만 있어 재단한 판에는 없음)',
        '아래쪽 변 구멍 1개: 지름 8, 깊이 100(관통), 앞면에서 9, 왼쪽 끝에서 380 mm(재단한 판에서는 깊이 96(관통), 왼쪽 끝에서 378)',
        '왼쪽 변 홈 1개: 길이 60, 폭 4(T홈, 속의 폭 8, 속은 깊이 3부터), 깊이 9, 앞면에서 홈까지 7, 아래 끝에서 홈까지 20 mm(재단한 판에서는 폭 4(T홈, 속의 폭 8, 속은 깊이 1부터), 깊이 7, 아래 끝에서 홈까지 18)'],
      ['Half', '재단 크기와 옆면 구멍·홈의 자리를 셈하지 못함(변의 일부에만 엣지가 있음)', '아래쪽 변 구멍 1개: 지름 8, 깊이 30, 앞면에서 9, 왼쪽 끝에서 90 mm'],
      ['Plain', '아래쪽 변 구멍 1개: 지름 8, 깊이 30, 앞면에서 9, 왼쪽 끝에서 90 mm'],
      ['Domino', '아래쪽 변 끝이 둥근 홈 1개: 길이 28, 폭 8, 깊이 20, 앞면에서 홈까지 5, 왼쪽 끝에서 홈까지 1.5 mm(재단한 판의 끝에 걸려 자리를 적지 않음)'],
    ]);
  });
  it('막힌 끝이 맞은편 테이프 안에 들면 재단한 판에서는 뚫린다: 깊이는 재단한 폭까지고 네모가 밖으로 나가지 않는다. 뾰족한 끝만 걸치면 적지 않는다', () => {
    // 폭 60, 위쪽 변에 두께 8의 원목: 재단한 폭은 52다
    const board60 = (w: number, turned: Parameters<typeof carving>[1], cuts: Parameters<typeof carving>[2] = []): Ents => painted(w, 60, [none, none, A, none], carving([w, 60, 25], turned, cuts));
    const m = made(scene([
      ['Flat', board60(700, [[200, 55], [300, 52], [400, 51]].map(([s, deep]) => ({ on: 'y-', at: [s!, 12], prof: [[0, 4], [deep!, 4]] }))), T(I)],
      ['Drill', board60(710, [[200, 55], [300, 51], [400, 49]].map(([s, deep]) => ({ on: 'y-', at: [s!, 12], prof: drill(4, deep!, 118) }))), T(I, 0, 500)],
      ['Slots', board60(720, [], [{ on: 'y-', along: 'u', s: [100, 200], prof: vee(12, 8, 4, 58) }, { on: 'y-', along: 'u', s: [300, 400], prof: tee(12, 4, 8, 53, 57) }]), T(I, 0, 1000)],
    ], MATS));
    const v = view(m, { A: 8 });
    const said = (name: string): string[] => plateDetails(m.list.rows.find((r) => r.names[0] === name)!, m.d.units, v.chosen, v.cut(m.list.rows.findIndex((r) => r.names[0] === name))).map(mixText).filter((x) => /구멍 \d|홈 \d/.test(x)).map((x) => /깊이 \d+/.exec(x)![0] + /\([^(]*(\([^)]*\)[^(]*)*\)$/.exec(x)![0]);
    expect(said('Flat').sort()).toEqual(['깊이 51(재단한 판에서도 같음)', '깊이 52(재단한 판에서는 깊이 52(관통))', '깊이 55(재단한 판에서는 깊이 52(관통))']);
    expect(said('Drill').map((x) => x.replace(/^(깊이 \d+).*\(재단/, '$1(재단')).sort()).toEqual(['깊이 49(재단한 판에서도 같음)', '깊이 51(재단한 판의 끝에 걸려 자리를 적지 않음)', '깊이 55(재단한 판에서는 깊이 52(관통))']);
    // V홈은 좁아지다 끊겨 바닥이 넓어지고, T홈은 속에 닿기 전에 뚫려 목만 남는다
    expect(said('Slots').map((x) => x.replace(/^.*(?=\(재단)/, '')).sort()).toEqual(['(재단한 판에서는 폭 4, 깊이 52(관통))', '(재단한 판에서는 폭 8(V홈, 바닥의 폭 4.41, 각 4°), 깊이 52(관통))']);
    const tops = v.pieces().map((l) => l.filter((x) => /^(SIDE|SLOT)/.test(x.layer)).map((x) => Math.max(...x.segs.flatMap((q) => (q.kind === 'line' ? [q.a[1], q.b[1]] : [])))));
    expect([tops.flat().length, Math.max(...tops.flat())]).toEqual([8, 52]);
  });
  it('CSV: 마감과 재단의 두 칸. 셈하지 못한 부품은 재단 칸이 비고 비고에 까닭이 있다', () => {
    const [head, ...rows] = grid(csv(view(at, TAPES)));
    const col = (name: string): string[] => rows.slice(0, 5).map((l) => l[head!.indexOf(name)]!);
    expect(head!.filter((x) => /구멍\(|홈\(|가공/.test(x))).toEqual(['옆면 구멍(마감)', '옆면 구멍(재단)', '옆면 홈(마감)', '옆면 홈(재단)', '넓은 면 가공(마감)', '넓은 면 가공(재단)']);
    expect(new Set([head!, ...rows].map((l) => l.length)).size).toBe(1);
    expect(col('옆면 구멍(재단)')).toEqual([
      '왼쪽 변 구멍 1개: 지름 8, 깊이 24, 앞면에서 9, 아래 끝에서 238 mm · 오른쪽 변 구멍 1개: 지름 8, 깊이 25(곧은 데까지, 뾰족한 끝까지는 27.4, 끝의 각 118°), 앞면에서 9, 아래 끝에서 58 mm · 아래쪽 변 구멍 1개: 지름 6(입구는 접시 자리로 8, 90°), 깊이 38, 앞면에서 9, 왼쪽 끝에서 199 mm',
      '아래쪽 변 구멍 1개: 지름 8, 깊이 96(관통), 앞면에서 9, 왼쪽 끝에서 378 mm · 테이프에만 있어 재단한 판에는 없는 것 1개',
      '', '아래쪽 변 구멍 1개: 지름 8, 깊이 30, 앞면에서 9, 왼쪽 끝에서 90 mm', '']);
    expect(col('옆면 홈(재단)')).toEqual([
      '위쪽 변 홈 1개: 왼쪽 끝부터 길이 699, 폭 6, 깊이 8, 앞면에서 홈까지 6 mm',
      '왼쪽 변 홈 1개: 길이 60, 폭 4(T홈, 속의 폭 8, 속은 깊이 1부터), 깊이 7, 앞면에서 홈까지 7, 아래 끝에서 홈까지 18 mm',
      '', '', '재단한 판의 끝에 걸려 자리를 적지 않은 것 1개']);
    expect(col('넓은 면 가공(재단)')).toEqual(['넓은 면 홈 1개: 길이 799, 폭 6(V홈, 각 90°), 깊이 3 mm', '', '', '', '']);
    expect(col('옆면 구멍(마감)')[0]).toContain('왼쪽 변 구멍 1개: 지름 8, 깊이 25, 앞면에서 9, 아래 끝에서 240 mm · ');
    expect(col('비고')[2]).toBe('재단 크기와 옆면 구멍·홈의 자리를 셈하지 못함(변의 일부에만 엣지가 있음)');
  });
  it('두께를 넣지 않았으면 목록·CSV·고리가 글자까지 전과 같다', () => {
    const v = view(at, { A: 0, B: 0 });
    expect(lines(v)).toEqual(lines(null));
    expect(lines(v).flat().some((s) => s.includes('재단'))).toBe(false);
    expect(csv(v)).toBe(platesCsv(at.list, at.d.units, 'ko', v.chosen));
    expect(grid(csv(v))[0]!.filter((x) => /옆면 [구홈]|가공/.test(x))).toEqual(['옆면 구멍', '옆면 홈', '넓은 면 가공']);
    // 고른 변의 줄(EDGE_)만 더해진다
    expect(v.pieces().map((l) => l.filter((x) => !x.layer.startsWith('EDGE_')))).toEqual(at.shapes);
  });
  it('DXF와 배치 DXF: 위에서 본 네모가 재단 윤곽에서 시작하고 그 밖으로 나가지 않는다', async () => {
    const v = view(at, TAPES);
    const f = readDxf(drain(v.dxf(at.shapes)).text);
    expect(inCut(f)).toEqual([
      // Half는 셈하지 못해 마감 윤곽과 마감의 자리
      'FINISH 420×200 SIDE_9: 86,0,94,30',
      'OUTLINE 318×140 OBLONG_5_W8: 0,0,27.5,20',
      'OUTLINE 400×200 SIDE_9: 86,0,94,30',
      'OUTLINE 496×96 SIDE_9: 374,0,382,96',
      'OUTLINE 496×96 SLOTT_7_W4: 0,18,7,78',
      'OUTLINE 799×298 SIDE_9: 0,234,24,242',
      'OUTLINE 799×298 SIDE_9: 195,0,203,38',
      'OUTLINE 799×298 SIDE_9: 771.6,54,799,62',
      'OUTLINE 799×298 SLOT_6_W6: 0,290,699,298',
    ]);
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const made0 = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:a');
    const gone = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    try {
      const nest = new NestView({ show: () => undefined, track: () => undefined }, at.d, v);
      nest.set(at.list, at.shapes);
      const el = document.body.appendChild(document.createElement('div'));
      nest.render(el);
      el.querySelector<HTMLFormElement>('form')!.requestSubmit();
      await vi.waitFor(() => { if (!(nest as unknown as { plan: unknown }).plan) throw new Error('앉히는 중'); }, { interval: 5 });
      el.replaceChildren();
      nest.render(el);
      el.querySelector<HTMLElement>('.nest-dxf')!.click();
      await vi.waitFor(() => expect(made0).toHaveBeenCalled(), { interval: 5 });
      const laid = inCut(readDxf(await new Promise<string>((done) => { const r = new FileReader(); r.onload = () => done(r.result as string); r.readAsText(made0.mock.calls[0]![0] as Blob); })));
      expect([laid.length, laid.filter((s) => s.startsWith('밖'))]).toEqual([9, []]);
    } finally {
      for (const x of [click, made0, gone]) x.mockRestore();
    }
  });
});

describe('577차 거꾸로 — 테이프를 떼어 낸 판을 따로 그려 읽는다', () => {
  /** 네모난 판을 테이프마다 물려 자른 모형: 구멍과 홈은 있던 자리 그대로 두고 판만 작아진다 */
  it('마감 모형의 재단 칸이 테이프를 떼어 낸 모형의 목록과 글자까지 같다', () => {
    const roll = dice(577);
    const ri = (a: number, b: number): number => a + Math.floor(roll() * (b - a + 1));
    const pick = <X,>(l: readonly X[]): X => l[ri(0, l.length - 1)]!;
    const tape = [0, 2, 1, 0.45];
    const [whole, bare]: Parameters<typeof scene>[0][number][][] = [[], []];
    for (let i = 0; i < 8; i++) {
      const [w, d, h] = [ri(420, 700), ri(130, 260), pick([18, 25])];
      const mats = Array.from({ length: 4 }, () => (roll() < 0.7 ? ri(1, 3) : undefined));
      const [bottom, right, top, left] = mats.map((m) => tape[m ?? 0]!) as [number, number, number, number];
      const tubes: Tube[] = [];
      const cuts: Bite[] = [];
      // 폭을 여섯 칸으로 나눠 칸마다 하나씩: 앞이나 뒤에서 판 구멍, 뚫린 구멍, 앞이나 뒤 변의 홈
      for (let k = 0; k < 6; k++) {
        const x = 30 + ((w - 60) * (k + 0.5)) / 6;
        const deep = pick([1.5, 12, 30]);
        const what = pick(['앞 구멍', '뒤 구멍', '관통', '앞 홈', '뒤 홈', '빔']);
        const c = { cx: +(x + ri(-9, 9)).toFixed(1), cz: h / 2, r: pick([2.5, 4]), s: 0 };
        if (what === '앞 구멍') tubes.push({ ...c, y0: 0, y1: deep });
        if (what === '뒤 구멍') tubes.push({ ...c, y0: d - deep, y1: d });
        if (what === '관통') tubes.push({ ...c, y0: 0, y1: d });
        if (what === '앞 홈') cuts.push([x - 20, 0, 6, x + ri(5, 20), deep, 12]);
        if (what === '뒤 홈') cuts.push([x - ri(5, 20), d - deep, 6, x + 20, d, 12]);
      }
      // 왼쪽과 오른쪽 변의 홈: 끝까지 트인 것, 끝이 테이프 안에 드는 것, 막힌 것
      for (const [x0, x1] of [[0, pick([1.6, 8])], [w - pick([1.6, 8]), w]] as P2[]) if (roll() < 0.7) cuts.push([x0, pick([0, 0.3, 40]), 6, x1, d - pick([0, 0.8, 35]), 12]);
      const size: V = [w - left - right, d - bottom - top, h];
      const into = (v: number, by: number, most: number): number => Math.min(most, Math.max(0, v - by));
      const name = `P${i}`;
      const spot = T(spin(ri(0, 359)), 1000 * i);
      whole.push([name, dress(bored([w, d, h], tubes, cuts), [{ pts: rect(w, d), mats }], 0), spot]);
      bare.push([name, dress(bored(size,
        tubes.map((t) => ({ ...t, cx: t.cx - left, y0: into(t.y0, bottom, size[1]), y1: into(t.y1, bottom, size[1]) })).filter((t) => t.y1 > t.y0),
        cuts.map((b): Bite => [into(b[0], left, size[0]), into(b[1], bottom, size[1]), b[2], into(b[3], left, size[0]), into(b[4], bottom, size[1]), b[5]]).filter((b) => b[3] > b[0] && b[4] > b[1])), [], 0), spot]);
    }
    const [a, b] = [made(scene(whole, MATS)), made(scene(bare, MATS))];
    /** 맞은편까지 뚫린 구멍은 어느 쪽에서 재어도 맞고, 같은 구멍의 자리들은 차례가 없다 */
    const plain = (x: string): string => (x.includes('(관통)') ? x.replace(/^(아래|위)쪽/, '위아래') : x).replace(/(\S+ \/ )+\S+(?= mm$)/, (l) => l.split(' / ').sort().join(' / '));
    const cells = (m: Made, v: EdgeView, kind: string): Map<string, string> => {
      const [head, ...rows] = grid(csv(v, 'ko', m));
      const at = (name: string): number => head!.indexOf(name);
      return new Map(rows.filter((l) => /^P\d/.test(l[1]!)).map((l) => [l[1]!, [kind ? [l[at('재단 길이')], l[at('재단 폭')]] : [l[at('길이')], l[at('폭')]], ...['옆면 구멍', '옆면 홈'].map((n) => l[at(n + kind)]!.split(' · ').filter((x) => x && !x.startsWith('테이프에만')).map(plain).sort())].map(String).join(' | ')]));
    };
    const sawn = cells(a, view(a, { A: 2, B: 1, C: 0.45 }), '(재단)');
    const was = cells(a, view(a, { A: 2, B: 1, C: 0.45 }), '(마감)');
    resetEdges();
    localStorage.clear();
    const drawn = cells(b, view(b, {}), '');
    expect([sawn.size, drawn.size]).toEqual([8, 8]);
    expect([...sawn].filter(([k, x]) => drawn.get(k) !== x).map(([k, x]) => `${k}: ${x} ≠ ${drawn.get(k)}`)).toEqual([]);
    // 마감의 자리 그대로인 판이 많지 않다(견줌이 비어 있지 않다)
    expect([...sawn].filter(([k, x]) => was.get(k)!.split(' | ').slice(1).join() !== x.split(' | ').slice(1).join()).length).toBeGreaterThan(5);
  });
});

/** 한 번은 나와야 하는 갈래 */
const TAGS = [
  '책장', '서랍', '문틀', '격자', '꺾임', '도미노', '비낌', '턱', '거울', '늘임', '인치', '다섯 자리', '여러 겹', '두께 없음', '테이프에만', '짧아진 넓은 면 홈',
  '구멍', '뾰족한 구멍', '접시 자리', '곧은 데가 테이프 안', '접시 자리가 테이프 안', '구멍이 끝에 걸림', '뚫린 구멍', '비낀 맞은편까지 뚫린 구멍', '안쪽 구멍까지 뚫린 구멍',
  '네모홈', 'V홈', '주먹장홈', 'T홈', '네모홈 끝이 트임', 'V홈 끝이 트임', '주먹장홈 끝이 트임', 'T홈 끝이 트임', '네모홈 맞은편까지', '네모홈 목이 테이프 안', '네모홈(둥근 끝)', '네모홈(둥근 끝) 끝이 트임', '둥근 끝이 걸림', '바닥이 둥근 네모홈',
];
/** 막힌 끝이 재단한 판에서 뚫린 갈래 */
const OPENED = ['구멍', '안쪽 구멍까지 구멍', '구멍(뾰족한 끝)', '네모홈', 'V홈', '주먹장홈', 'T홈', '네모홈 목이 테이프 안'].map((x) => `재단하면 뚫리는 ${x}`).concat('끝이 맞은편에 걸림');
/** 씨마다 가구를 짓고 판마다 답과 견준다. 돌려주는 것: 갈래와 결과의 수, 다른 것 */
function compared(seeds: readonly number[], only?: '좁은 판'): { count: Map<string, number>; bad: string[] } {
  const count = new Map<string, number>();
  const bad: string[] = [];
  const bump = (k: string): void => void count.set(k, (count.get(k) ?? 0) + 1);
  for (const seed of seeds) {
    const roll = dice(seed * 7919 + 13);
    const f = furniture(roll, only);
    const thick = [0, ...Array.from({ length: 4 }, () => [0, 0.45, 1, 2, 8][Math.floor(roll() * 5)]!)];
    resetEdges();
    localStorage.clear();
    const m = made({ ...f.m, ...MATS });
    const v = view(m, Object.fromEntries(NAMES.slice(1).map((n, i) => [n, thick[i + 1]!])));
    const pieces = v.pieces();
    f.pose.forEach(bump);
    for (const p of f.parts) {
      const i = m.list.rows.findIndex((x) => x.names.includes(p.name));
      const { said, tags } = i < 0 ? { said: '부품을 찾지 못함', tags: [] } : sawnDiff(p, m.list.rows[i]!, v.cut(i), pieces[i]!, NAMES, thick, f.inch ? 25.4 : 1, f.tol);
      tags.forEach(bump);
      bump(said === 'ok' || said === '옆면을 다 읽지 못함' ? said : '다름');
      if (said !== 'ok' && said !== '옆면을 다 읽지 못함') bad.push(`${seed} ${p.name}: ${said.slice(0, 300)}`);
    }
  }
  return { count, bad };
}
describe('577차 통째로 지은 가구', () => {
  it('책장·서랍·문틀·칸막이 격자·꺾인 판: 임의의 놓임, 거울·늘임, 인치, 여러 겹의 그룹, 변마다 다른 테이프에서 판마다 답과 같다', () => {
    // 갈래를 모두 덮는 씨(0~499에서 고름)
    const { count, bad } = compared([64, 113, 116, 139, 147, 171, 173, 200, 204, 336, 373, 424, 467]);
    expect(bad).toEqual([]);
    // 견준 판 37개. 앱이 읽지 못한다고 적는 둘(안쪽 구멍의 벽으로 트인 네모난 홈)은 뺐다
    expect([count.get('ok'), count.get('옆면을 다 읽지 못함'), count.get('다름')]).toEqual([37, 2, undefined]);
    expect(TAGS.filter((t) => !count.has(t))).toEqual([]);
  });
  it('좁은 판: 구멍과 홈의 막힌 끝이 맞은편(비스듬한 변과 안쪽 구멍까지) 테이프 안에 들면 재단한 판에서 뚫린 것도 답과 같다', () => {
    const { count, bad } = compared([130, 236, 237, 259, 307, 360], '좁은 판');
    expect(bad).toEqual([]);
    expect([count.get('ok'), count.get('옆면을 다 읽지 못함'), count.get('다름')]).toEqual([24, undefined, undefined]);
    expect(OPENED.filter((t) => !count.has(t))).toEqual([]);
  });
});

describe('577차 네 언어', () => {
  it('목록·CSV의 글에 한국어가 남지 않고, 재단한 판에서의 자리와 테이프에만 든 것이 그 언어로 나온다', async () => {
    const SAID = {
      en: ['(on the cut panel: depth 24, from bottom end: 238)', '(only in the tape, not on the cut panel)', 'Edge holes (cut panel)'],
      de: ['(an der zugeschnittenen Platte: Tiefe 24, ab unterem Ende: 238)', '(nur im Kantenband, nicht an der zugeschnittenen Platte)', 'Kantenbohrungen (Zuschnitt)'],
      ja: ['（切断した板では 深さ 24, 下端から 238）', '（テープの部分だけにあり、切断した板にはない）', '側面の穴（切断）'],
      'zh-CN': ['（开料后的板上：深 24, 距下端 238）', '（只在封边上，开料后的板上没有）', '侧面孔（开料）'],
    } as const;
    for (const code of ['en', 'de', 'ja', 'zh-CN'] as const)
      await inLanguage(code, () => {
        const v = view(at, TAPES);
        const texts = [...lines2(v), csv(v, code)];
        expect([code, texts.filter((x) => /[가-힣]/.test(x)), SAID[code].filter((x) => !texts.some((t) => t.includes(x)))]).toEqual([code, [], []]);
      });
  });
});
