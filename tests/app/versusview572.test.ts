// @vitest-environment jsdom
/**
 * 572차: 「판 부품」 탭의 「앞 판의 부품과 견주기…」(src/app/versusview.ts) — 앱을 띄우지 않고 견준 결과로: 줄의 글, 갈래마다의 수, CSV, 인쇄 쪽, 앞 판의 점선.
 * 셈은 tests/convert/versus572.test.ts, 앱에 이은 것(파일 고르기 · 강조 · 취소 · 닫기)은 platesview563 시험의 572차 묶음이 본다
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { installLocalization, mixText } from '../../src/app/i18n';
import { labelSheet } from '../../src/app/labelview';
import type { PlateList, PlateWork, VersusItem } from '../../src/app/protocol';
import { DEFAULT_UNITS, type UnitsDisplay } from '../../src/app/units';
import { dashed, versusCsv, versusNotes, versusSay, versusSheet, versusSums } from '../../src/app/versusview';
import { carved, compared, drilled, moved, painted, scene, type Drill, type Ents, type Model, type Pair, type V } from '../versusents';

const H = (x: number, y: number, r = 4, depth = 0): Drill => ({ on: 'z+', at: [x, y], r, ...(depth ? { depth } : {}) });
const E = (x: number, r = 4): Drill => ({ on: 'y-', at: [x, 9], r, depth: 30 });
const MATS = { materials: [['Oak', 190], ['White', 240]].map(([name, v]) => ({ name: name as string, rgb: [v, v, v] as V })) };
const wood = (size: V, holes: Drill[] = [], side = 0): Ents => painted(drilled(size, holes), 0, side);
type Part = [name: string, ents: Ents, ...at: V[]];
const STAY: Part[] = [['Side', wood([18, 300, 700]), [0, 0, 0], [618, 0, 0]]];
const WAS: Part[] = [
  ...STAY,
  ['Shelf', wood([600, 280, 18], [H(50, 40), H(550, 40)]), [18, 0, 100]],
  ['Fixed shelf', wood([600, 290, 18], [H(50, 40), H(100, 60, 4, 10), H(300, 90, 6)]), [18, 0, 300]],
  ['Door', wood([500, 400, 20]), [0, -100, 0]],
  ['Divider', wood([300, 200, 15]), [2000, 0, 0], [2000, 0, 300], [2000, 0, 600]],
  ['Drawer', wood([450, 120, 12]), [3000, 0, 0]],
  ['Rail', wood([700, 90, 25], [E(100), E(300)]), [4000, 0, 0]],
  ['A', wood([350, 150, 10], [H(40, 50)]), [5000, 0, 0]],
  ['B', wood([350, 150, 10], [H(90, 50)]), [5000, 0, 300]],
  ['Old name', wood([410, 210, 16]), [6000, 0, 0]],
  ['Back', painted(carved([640, 310, 18], [[0, 40, 12, 640, 46, 18]]), 0), [7000, 0, 0]],
];
const NOW: Part[] = [
  ...STAY,
  ['Shelf', wood([640, 280, 18], [H(50, 40), H(550, 40), H(320, 100)]), [18, 0, 100]],
  ['Fixed shelf', wood([600, 290, 18], [H(50, 40), H(100, 60, 4, 13), H(300, 130, 6), H(300, 150, 6)]), [18, 0, 300]],
  ['Door', wood([500, 400, 20], [], 1), [0, -100, 0]],
  ['Divider', wood([300, 200, 15]), [2000, 0, 0], [2000, 0, 300]],
  ['Top', wood([900, 500, 30]), [0, 0, 700]],
  ['Rail', wood([700, 90, 25], [E(100, 5), E(400)]), [4000, 0, 0]],
  ['B', wood([350, 150, 10], [H(140, 50)]), [5000, 0, 0]],
  ['A', wood([350, 150, 10], [H(150, 60)]), [5000, 0, 300]],
  ['New name', wood([410, 210, 16]), [6000, 0, 0]],
  ['Back', moved(painted(carved([640, 310, 18], []), 1), ([x, y, z]) => [x, x > 639 && y > 309 ? 250 : y, z]), [7000, 0, 0]],
];
const MM: UnitsDisplay = { ...DEFAULT_UNITS, lengthUnit: 'mm' };
/** 다른 언어로 하고 되돌린다 */
async function inLanguage<T>(code: string, run: () => T): Promise<T> {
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
let v: Pair;
let list: Pick<PlateList, 'rows'>;
beforeAll(async () => {
  const room = (l: Part[], unit = 2): Model => scene(l, MATS, unit);
  v = await compared(room(WAS), room(NOW));
  list = { rows: v.now };
});
afterEach(() => document.body.replaceChildren());
const lines = (u = MM): string[] =>
  v.items.map((x) => {
    const s = versusSay(v, list, x, u);
    return [x.what, s.no, mixText(s.name), s.count, [...(s.size ? [s.size] : []), ...s.diffs, ...s.works, ...s.notes].map(mixText).join(' · ')].join('|');
  });

/** 화면에 나올 수 있는 글을 모두 품은 줄들(셈이 아니라 글만 본다) */
/** 573차: 뾰족한 끝, 접시 자리, V홈·주먹장 홈·T홈 */
const TIP = { depth: 12.4, angle: 118 };
const CARVED: PlateWork[] = [
  { kind: 'pocket', d: 8, depth: 10, tip: TIP }, { kind: 'pocket', d: 8, depth: 0, tip: { depth: 4, angle: 90 }, back: true }, { kind: 'bore', d: 8, depth: 30, tip: { depth: 32.4, angle: 118 }, sink: { d: 16, angle: 90 } },
  { kind: 'bore', d: 6, depth: 90, through: true, sink: { d: 12, angle: 90 } }, { kind: 'sink', d: 16, hole: 8, depth: 4, angle: 90 }, { kind: 'sink', d: 16, hole: 8, from: 3, depth: 7, angle: 90, back: true },
  { kind: 'groove', len: 300, wide: 10, depth: 5, shape: { form: 'vee', foot: 0, angle: 90 } }, { kind: 'groove', len: 300, wide: 10, depth: 5, shape: { form: 'vee', foot: 4, angle: 62 } },
  { kind: 'groove', len: 300, wide: 12, depth: 8, shape: { form: 'dove', foot: 20 } }, { kind: 'slot', len: 300, wide: 6, depth: 9, shape: { form: 'tee', foot: 10, neck: 5 } },
];
const EVERY = (): VersusItem[] => {
  const at: [number, number] = [120.5, 30];
  const works: PlateWork[] = [
    { kind: 'hole', d: 8 }, { kind: 'hole', d: 8, len: 30 }, { kind: 'hole', len: 40, wide: 20 }, { kind: 'hole', len: 40, wide: 20, odd: true },
    { kind: 'pocket', d: 35, depth: 13 }, { kind: 'pocket', d: 8, len: 30, depth: 9, back: true }, { kind: 'pocket', len: 40, wide: 20, depth: 4 }, { kind: 'pocket', len: 40, wide: 20, depth: 4, odd: true },
    { kind: 'bore', d: 8, depth: 30 }, { kind: 'bore', d: 8, depth: 30, through: true }, { kind: 'slot', len: 40, wide: 8, depth: 12 }, { kind: 'slot', len: 40, wide: 8, depth: 12, round: true },
    { kind: 'slot', len: 40, wide: 8, depth: 12, round: 'end' }, { kind: 'slot', len: 40, wide: 8, depth: 12, round: 'floor' }, ...CARVED,
  ];
  const all = { size: true, thick: true, form: true, mats: true, edges: true, swap: true, mirror: true } as const;
  const dims = [{ spec: { kind: 'slant' }, was: 1, now: 3 }, { spec: { kind: 'dark' }, was: 0, now: 24 }] as const;
  const one = { was: [{ row: 0, n: 1, maybe: true as const }], now: [{ row: 1, n: 1 }] };
  return [
    { what: 'cut', ...one, by: ['name'], diff: all, mats: [['Oak', ''], ['White']], edges: [[''], ['']], works: [...works.map((spec, i) => ({ spec, was: i, now: 1 })), ...dims] },
    { what: 'cut', ...one, by: ['place'], diff: { mats: true, edges: true }, mats: [['Oak'], ['Oak']], edges: [['Oak'], ['']], spots: true, works: works.map((spec) => ({ spec, was: 1, now: 1, lost: [spec, { ...spec, at }], more: [spec, { ...spec, at }] })), resized: [[works[0]!, works[1]!], [{ ...works[0]!, at }, { ...works[4]!, at }]] },
    { what: 'drill', ...one, by: [], diff: {}, spots: true, add: true, works: [...dims] },
    { what: 'unsure', was: [{ row: 0, n: 1 }, { row: 1, n: 2 }], now: [{ row: 1, n: 1 }], why: 'many' },
  ];
};

describe('572차 견준 부품의 글', () => {
  it('번호(앞 판 → 지금), 이름, 개수, 앞뒤 크기, 다른 점, 다른 구멍과 홈, 짝을 지은 근거', () => {
    expect(lines()).toEqual([
      'cut|6 → 5|Shelf|1|600 × 280 × 18 → 640 × 280 × 18 mm · 오른쪽 끝에서의 거리 50 → 90 mm: 구멍·홈 1개(지름 8 mm 관통 구멍), 맞은편 끝에서의 거리는 그대로 · 더해진 구멍·홈 1개: 지름 8 mm 관통 구멍, 왼쪽 끝과 아래 끝에서 320 / 100 mm · 길이가 바뀌어도 자리를 지킨 것: 왼쪽 끝에서 잰 것(1개) · 거리가 달라진 구멍·홈이 있음: 옮기는 것을 잊은 것인지 살필 것 · 이름과 자리로 짝을 지음',
      'cut|4 → 7|Back|1|640 × 310 × 18 mm · 윤곽이 다름 · 재질 Oak → White · 옆면 재질 Oak → White · 구멍·홈 1개 → 0개: 640 × 6, 깊이 6 mm 네모난 홈 · 구멍·홈의 자리는 견주지 않음 · 이름과 자리로 짝을 지음',
      'drill|1 → 2|Rail|1|700 × 90 × 25 mm · 없어진 것: 아래쪽 변 구멍 1개: 지름 8, 깊이 30, 앞면에서 16, 왼쪽 끝에서 300 mm · 달라진 구멍·홈 1개: 지름 8, 깊이 30 mm 옆면 구멍 → 아래쪽 변 구멍 1개: 지름 10, 깊이 30, 앞면에서 16, 왼쪽 끝에서 100 mm · 더해진 것: 아래쪽 변 구멍 1개: 지름 8, 깊이 30, 앞면에서 16, 왼쪽 끝에서 400 mm · 이름과 자리로 짝을 지음',
      'drill|5 → 6|Fixed shelf|1|600 × 290 × 18 mm · 없어진 구멍·홈 1개: 지름 12 mm 관통 구멍, 왼쪽 끝과 아래 끝에서 300 / 90 mm · 달라진 구멍·홈 1개: 지름 8, 깊이 10 mm 막힌 구멍 → 지름 8, 깊이 13 mm 막힌 구멍, 왼쪽 끝과 아래 끝에서 100 / 60 mm · 더해진 구멍·홈 2개: 지름 12 mm 관통 구멍, 왼쪽 끝과 아래 끝에서 300 / 150, 300 / 130 mm · 이름과 자리로 짝을 지음',
      'edge|2 → 3|Door|1|500 × 400 × 20 mm · 옆면 재질 White: 없음 → 둘레 모두 1800 mm · 이름과 자리로 짝을 지음',
      'new|→ 1|Top|1|900 × 500 × 30 mm',
      'gone|9 →|Drawer|1|450 × 120 × 12 mm',
      'unsure||이름과 자리가 서로 다른 부품을 가리킴|2|앞 판: 10번 A(350 × 150 × 10 mm) 1개, 11번 B(350 × 150 × 10 mm) 1개 · 지금: 10번 B(350 × 150 × 10 mm) 1개, 11번 A(350 × 150 × 10 mm) 1개 · 크기·두께·윤곽·재질은 모두 같음',
      'count|8 → 9|Divider|3 → 2|300 × 200 × 15 mm',
      'same|3 → 4|Side|2|700 × 300 × 18 mm',
      'same|7 → 8|Old name → New name|1|410 × 210 × 16 mm',
    ]);
    // 인치 파일은 인치로
    expect(lines({ ...MM, lengthUnit: 'inch' })[4]).toBe('edge|2 → 3|Door|1|19.685 × 15.748 × 0.787 in · 옆면 재질 White: 없음 → 둘레 모두 70.866 in · 이름과 자리로 짝을 지음');
  });
  it('갈래마다의 수와, 견준 바탕에 대해 알릴 것', () => {
    expect(versusSums(v).map(mixText)).toEqual(['다시 자를 부품: 2종, 모두 2개', '다시 뚫을 부품: 2종, 모두 2개', '옆면 재질만 다른 부품: 1종, 모두 1개', '새로 생긴 부품: 1종, 모두 1개', '없어진 부품: 1종, 모두 1개', '짝을 정하지 못한 부품: 1묶음, 모두 2개', '개수만 다른 부품: 1종, 모두 3 → 2개', '그대로인 부품: 2종, 모두 3개', '구멍·홈의 거리를 살필 부품: 1종']);
    expect(versusNotes(v)).toEqual([]);
    expect(versusNotes({ ...v, units: ['inch', 'mm'], moved: true }).map(mixText)).toEqual(['두 판의 단위가 다릅니다(앞 판 inch, 지금 mm). 길이는 모두 지금 파일의 단위로 적습니다.', '똑같은 부품이 대부분 다른 자리에 있어, 놓인 자리는 짝을 짓는 데 쓰지 않았습니다.']);
  });
  it('크기를 읽지 못한 것은 수를 적지 않고, 같은 부품 가운데 어느 것인지 모르면 그렇게 적는다', () => {
    const s = versusSay(v, list, EVERY()[2]!, MM);
    expect([s.works.map(mixText), s.notes.map(mixText)]).toEqual([['넓은 면에 비스듬히 깎인 데가 다름', '크기를 읽지 못한 옆면 구멍이나 홈이 다름'], ['더 뚫기만 하면 됨', '모양으로만 짝을 지음', '같은 부품 가운데 어느 것인지는 알 수 없음']]);
  });
  it('CSV: 화면의 차례대로, 없는 쪽의 칸은 비우고, 짝을 정하지 못한 묶음은 부품마다 한 줄', () => {
    const [head, ...rows] = versusCsv(v, list, MM, 'ko').split('\r\n');
    expect(head).toBe('\ufeff"갈래","앞 판 번호","지금 번호","앞 판 이름","지금 이름","앞 판 개수","지금 개수","앞 판 길이","앞 판 폭","앞 판 두께","지금 길이","지금 폭","지금 두께","단위","다른 점","구멍·홈","비고"');
    expect(rows).toHaveLength(15);
    expect(rows[0]).toBe('"다시 자를 부품",6,5,"Shelf","Shelf",1,1,600,280,18,640,280,18,"mm","","오른쪽 끝에서의 거리 50 → 90 mm: 구멍·홈 1개(지름 8 mm 관통 구멍), 맞은편 끝에서의 거리는 그대로 · 더해진 구멍·홈 1개: 지름 8 mm 관통 구멍, 왼쪽 끝과 아래 끝에서 320 / 100 mm · 길이가 바뀌어도 자리를 지킨 것: 왼쪽 끝에서 잰 것(1개)","거리가 달라진 구멍·홈이 있음: 옮기는 것을 잊은 것인지 살필 것 · 이름과 자리로 짝을 지음"');
    expect(rows.slice(5, 8)).toEqual([
      '"새로 생긴 부품",,1,"","Top",,1,,,,900,500,30,"mm","","",""',
      '"없어진 부품",9,,"Drawer","",1,,450,120,12,,,,"mm","","",""',
      '"짝을 정하지 못한 부품",10,,"A","",1,,350,150,10,,,,"mm","","","부품 묶음 1 · 이름과 자리가 서로 다른 부품을 가리킴 · 크기·두께·윤곽·재질은 모두 같음"',
    ]);
    const half = { ...v, rows: v.rows.map((r) => ({ ...r, names: ['=1+1'], size: [r.size[0] + 0.5, r.size[1], r.size[2]] as V })) };
    expect(versusCsv(half, list, MM, 'de').split('\r\n')[1]).toMatch(/^"[^"]+";6;5;"'=1\+1";"Shelf";1;1;600,5;280;18;640;/);
  });
  it('인쇄 쪽: 두 파일의 이름과 갈래마다의 수, 줄마다 앞뒤의 번호. 화면에서 줄인 구멍·홈도 모두', () => {
    const el = versusSheet(v, list, MM, ['a.skp', 'b.skp']);
    expect([el.className, el.querySelector('h1')!.textContent, el.querySelectorAll('tbody').length, el.querySelectorAll('ul li').length]).toEqual(['print-sheet print-parts', '앞 판과 견준 부품', 8, 9]);
    expect([...el.querySelectorAll('tbody tr')].map((r) => r.children[0]!.textContent)).toEqual(['다시 자를 부품', '6 → 5', '4 → 7', '다시 뚫을 부품', '1 → 2', '5 → 6', '옆면 재질만 다른 부품', '2 → 3', '새로 생긴 부품', '→ 1', '없어진 부품', '9 →', '짝을 정하지 못한 부품', '', '개수만 다른 부품', '8 → 9', '그대로인 부품', '3 → 4', '7 → 8']);
    expect(el.querySelector('p')!.textContent).toContain('앞 판: a.skp');
    const many = versusSheet({ ...v, items: EVERY() }, list, MM, ['a', 'b']);
    expect(many.querySelectorAll('tbody tr:nth-child(3) td:last-child > div').length).toBeGreaterThan(40);
  });
  it('여러 쪽짜리 인쇄(견준 표 · 이름표 · 588차 가공 도면)에는 앱 화면의 높이 100%와 넘침 자르기를 풀어 둘째 쪽부터도 찍힌다', () => {
    const css = readFileSync(resolve(__dirname, '../../src/app/styles.css'), 'utf8');
    const print = css.slice(css.indexOf('@media print {'));
    const [, sels = ''] = /((?:\s*(?:html|body):has\([^)]*\),?)+)\s*\{\s*height: auto;\s*overflow: visible;\s*\}/.exec(print) ?? [];
    const labels = labelSheet([], [], { rows: [], unit: 'mm' } as never, { paper: 'a4p', cols: 3, rows: 8, width: 62, height: 32, gapX: 2, gapY: 2, skip: 0 });
    for (const el of [versusSheet(v, list, MM, ['a', 'b']), labels]) {
      const own = [...el.classList].find((c) => c !== 'print-sheet')!;
      expect([own, sels.includes(`html:has(> body > .${own})`), sels.includes(`body:has(> .${own})`)]).toEqual([own, true, true]);
    }
    expect([sels.includes('html:has(> body > .print-draws)'), sels.includes('body:has(> .print-draws)'), readFileSync(resolve(__dirname, '../../src/app/drawview.ts'), 'utf8').includes("class: 'print-sheet print-draws'")]).toEqual([true, true, true]);
  });
  it('573차: 뾰족한 끝까지의 깊이, 접시 자리, 홈의 단면을 갈라 적는다', () => {
    const one = { was: [{ row: 0, n: 1 }], now: [{ row: 1, n: 1 }] };
    const say = versusSay(v, list, { what: 'drill', ...one, by: ['name'], diff: {}, spots: true, works: CARVED.map((spec) => ({ spec, was: 0, now: 1, more: [spec] })) }, MM);
    expect(say.works.map(mixText).map((s) => s.replace(/^더해진 구멍·홈 1개: /, ''))).toEqual([
      '지름 8, 깊이 10(곧은 데까지, 뾰족한 끝까지는 12.4, 끝의 각 118°) mm 막힌 구멍',
      '지름 8, 깊이 4(곧은 데 없이 뾰족한 끝까지, 끝의 각 90°) mm 막힌 구멍(뒷면)',
      '지름 8(입구는 접시 자리로 16, 90°), 깊이 30(곧은 데까지, 뾰족한 끝까지는 32.4, 끝의 각 118°) mm 옆면 구멍',
      '지름 6(입구는 접시 자리로 12, 90°) mm 옆면 관통 구멍',
      '입구 지름 16, 구멍 지름 8, 깊이 4 mm, 각 90° 접시 자리',
      '입구 지름 16, 구멍 지름 8, 깊이 7(3부터) mm, 각 90° 접시 자리(뒷면)',
      '길이 300, 폭 10(V홈, 각 90°), 깊이 5 mm 넓은 면 홈',
      '길이 300, 폭 10(V홈, 바닥의 폭 4, 각 62°), 깊이 5 mm 넓은 면 홈',
      '길이 300, 폭 12(주먹장 홈, 바닥의 폭 20), 깊이 8 mm 넓은 면 홈',
      '길이 300, 폭 6(T홈, 속의 폭 10, 속은 깊이 5부터), 깊이 9 mm 옆면 홈',
    ]);
  });
  it('네 언어: 줄·수·알림·CSV·인쇄에 한국어가 남지 않는다', async () => {
    const all: Pair = { ...v, items: [...v.items, ...EVERY()], units: ['inch', 'mm'], moved: true };
    for (const code of ['en', 'de', 'ja', 'zh-CN'])
      await inLanguage(code, () => {
        const texts = [...all.items.flatMap((x) => { const s = versusSay(all, list, x, MM); return [s.name, ...(s.size ? [s.size] : []), ...s.diffs, ...s.works, ...s.notes]; }), ...versusSums(all), ...versusNotes(all)].map(mixText);
        expect([code, texts.filter((x) => /[가-힣]/.test(x))]).toEqual([code, []]);
        expect([code, /[가-힣].{0,20}/.exec(versusCsv(all, list, MM, code) + versusSheet(all, list, MM, ['a', 'b']).textContent)]).toEqual([code, null]);
        if (code === 'en') expect(lines()[3]).toBe('drill|5 → 6|Fixed shelf|1|600 × 290 × 18 mm · Removed holes and slots: 1 – through hole, diameter 12 mm, from left end and bottom end: 300 / 90 mm · Changed holes and slots: 1 – blind hole, diameter 8, depth 10 mm → blind hole, diameter 8, depth 13 mm, from left end and bottom end: 100 / 60 mm · Added holes and slots: 2 – through hole, diameter 12 mm, from left end and bottom end: 300 / 150, 300 / 130 mm · Matched by name and position');
      });
  });
});

describe('572차 앞 판의 점선', () => {
  const len = (p: Float32Array): number[] => Array.from({ length: p.length / 6 }, (_, i) => Math.hypot(p[6 * i + 3]! - p[6 * i]!, p[6 * i + 4]! - p[6 * i + 1]!, p[6 * i + 5]! - p[6 * i + 2]!));
  it('긴 선은 토막에서 시작해 토막으로 끝나고, 이어진 짧은 선은 앞 선에 이어 센다. 먼 원점에서도 자리가 그대로다', () => {
    const far = 4_000_000;
    const { positions, origin } = dashed(Float64Array.from([far, 0, 0, far + 100, 0, 0]), 10);
    expect([origin, len(positions).length, positions[0], positions.at(-3)]).toEqual([[far, 0, 0], 6, 0, 100]);
    // 길이 6짜리 넷이 이어진 것: 10은 그리고 10은 비우고 4를 그린다
    const short = dashed(Float64Array.from([0, 1, 2, 3].flatMap((i) => [6 * i, 0, 0, 6 * i + 6, 0, 0])), 10);
    expect(len(short.positions).map((x) => +x.toFixed(3))).toEqual([6, 4, 4]);
    // 떨어진 짧은 선은 저마다 처음부터 그린다. 길이가 없는 선은 건너뛴다
    expect(len(dashed(Float64Array.from([0, 0, 0, 6, 0, 0, 50, 0, 0, 56, 0, 0, 9, 9, 9, 9, 9, 9]), 10).positions)).toEqual([6, 6]);
  });
  it('바뀐 부품과 없어진 부품에는 앞 판의 선이 있고, 그대로인 것과 새로 생긴 것에는 없다', () => {
    expect(v.items.map((x) => !!x.lines?.length)).toEqual(v.items.map((x) => !['same', 'new'].includes(x.what)));
  });
});
