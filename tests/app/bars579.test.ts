// @vitest-environment jsdom
/**
 * 579차: 각재의 화면 · CSV · 이름표 · 3D 표시의 글(src/app/platetext.ts · platesview.ts · barview.ts)과 「각재 자르기」.
 * 셈은 tests/convert/bars579.test.ts, 장부와 두 판 견주기는 barjoins579.test.ts, 앱에 이은 것(단추 · 초점 · 줄을 눌러 면 이름)은 platesview563 시험의 579차 줄이 본다
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BAR_KEY } from '../../src/app/barstore';
import { type BarView as View, barsCsv, BarView, resetBars } from '../../src/app/barview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { EdgeView } from '../../src/app/edgeview';
import { exportScope } from '../../src/app/exportparts';
import { installLocalization, mixText } from '../../src/app/i18n';
import { labelTexts } from '../../src/app/labelview';
import { NestView } from '../../src/app/nestview';
import { type Overlay, svgEl } from '../../src/app/overlay';
import { plateDetails, platesCsv } from '../../src/app/platesview';
import { barSums, barTexts } from '../../src/app/platetext';
import type { PlateBarWork, PlateList, PlateLoop } from '../../src/app/protocol';
import { barLots } from '../../src/convert/lengths';
import { sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { drilled, scene } from '../mateents';
import { board, carved, I, rect, T } from '../plateents';
import { type Ents, type Model, vffOf } from '../twowriters';

interface Made { list: PlateList; shapes: PlateLoop[][]; d: SkpDoc }
function made(m: Model): Made {
  const b = vffOf(m);
  const d = createDoc('a.skp', b.length, { scene: skpToScene(b, { name: 'a.skp', outline: true, extras: true, smooth: true }), ms: 1 });
  const r = sceneToPlates(d.scene, 'a.skp', { ...exportScope(d, { sel: null, pictures: false, edges: false }), plates: { label: '{0}개 · 두께 {1}', bar: '{0}개 · 단면 {1}', guess: false } });
  return { list: r.plates as PlateList, shapes: r.shapes!, d };
}
const oak = (e: Ents): Ents => ({ ...e, faces: e.faces!.map((f) => ({ ...f, mat: 0 })) });
/** 판 하나와 각재: 40×40은 2000 둘(구멍 하나씩) · 1590 둘 · 원재보다 긴 4000 하나, 재질을 칠한 40×30은 500 하나 */
const PARTS = (unit = 2): Model =>
  scene([
    ['선반', board(rect(600, 400), 18, []), T(I)],
    ['긴 다리', drilled([2000, 40, 40], [{ on: 'z+', at: [50, 20], r: 5, depth: 25 }]), T(I, 0, 1000), T(I, 0, 1100)],
    ['짧은 다리', carved([1590, 40, 40], []), T(I, 0, 2000), T(I, 0, 2100)],
    ['보', carved([4000, 40, 40], []), T(I, 0, 3000)],
    ['받침', oak(carved([500, 40, 30], [])), T(I, 0, 4000)],
  ], { materials: [{ name: '참나무', rgb: [190, 140, 90] }] }, unit);
const at = made(PARTS());
const no = (name: string, m = at): number => m.list.rows.findIndex((r) => r.names[0] === name) + 1;
interface Shown { bars: View; box: HTMLElement; shown: () => number; draw: () => void }
function show(m = at, recut?: ConstructorParameters<typeof BarView>[2]): Shown {
  const box = document.body.appendChild(document.createElement('div'));
  let n = 0;
  const draw = (): void => {
    n++;
    box.replaceChildren();
    bars.render(box);
  };
  const bars = new BarView({ overlay: () => null, show: draw, track: () => undefined }, m.d, recut);
  bars.set(m.list);
  draw();
  return { bars, box, shown: () => n, draw };
}
const field = (s: Shown, f: 'length' | 'kerf'): HTMLInputElement => s.box.querySelector<HTMLInputElement>(`[data-bar="${f}"]`)!;
const type = (s: Shown, f: 'length' | 'kerf', v: string): void => {
  field(s, f).value = v;
  field(s, f).dispatchEvent(new Event('input', { bubbles: true }));
};
const go = (s: Shown): void => s.box.querySelector<HTMLFormElement>('form')!.requestSubmit();
const texts = (s: Shown, q: string): string[] => [...s.box.querySelectorAll(q)].map((x) => x.textContent!);
const cells = (csv: string): string[][] => csv.replace('\ufeff', '').trimEnd().split('\r\n').map((l) => [...`,${l}`.matchAll(/,(?:"([^"]*)"|([^,]*))/g)].map((c) => c[1] ?? c[2]!));
beforeEach(() => {
  resetBars();
  // 셈에 쓴 값은 기억된다(593차)
  localStorage.removeItem(BAR_KEY);
});
afterEach(() => document.body.replaceChildren());

describe('579차 각재 자르기 칸', () => {
  it('593차: 셈에 쓴 원재 길이와 톱날 폭, 묶음마다 적은 길이는 창을 닫았다 열어도 그대로다. 쓸 수 없는 값과 재질의 이름은 남지 않는다', () => {
    const own = (s: Shown): HTMLInputElement => s.box.querySelector<HTMLInputElement>('[data-bar="own-0"]')!;
    const s = show();
    type(s, 'length', '2400; 4200');
    type(s, 'kerf', '3');
    own(s).value = '5000';
    own(s).dispatchEvent(new Event('input', { bubbles: true }));
    go(s);
    const kept = localStorage.getItem(BAR_KEY)!;
    resetBars();
    const again = show();
    expect([field(again, 'length').value, field(again, 'kerf').value, own(again).value, /참나무|다리/.test(kept)]).toEqual(['2400; 4200', '3', '5000', false]);
    type(again, 'length', '-1');
    go(again);
    expect(localStorage.getItem(BAR_KEY)).toBe(kept);
  });
  it('원재 3600 · 톱날 4: 2000과 1590이 하나에 들어가 두 개를 똑같이, 2 mm가 남고, 4000은 따로', () => {
    const s = show();
    expect([field(s, 'length').value, field(s, 'kerf').value, texts(s, '.nest-fields span'), texts(s, '.bar-sum')]).toEqual(['3600', '4', ['원재 길이(mm)', '톱날 폭(mm)'], ['']]);
    go(s);
    // 2000 + 4 + 1590 = 3594이고, 남는 것을 잘라 내는 데 톱날이 한 번 더 지나가 2가 남는다. 2000 둘은 4004라 한 원재에 들어가지 않으니 둘보다 적을 수 없다
    expect(texts(s, '.bar-sum')).toEqual(['원재 3개에서 각재 5개']);
    expect(texts(s, '.nest-lots li').sort()).toEqual([
      '단면 40 × 30 mm · 재질 참나무 · 원재 1개 · 각재 1개 · 더 적은 원재로는 자를 수 없음',
      '단면 40 × 40 mm · 원재 2개 · 각재 4개 · 더 적은 원재로는 자를 수 없음',
    ]);
    const parts = texts(s, '.bar-stocks li').sort();
    expect(parts).toEqual([
      expect.stringContaining(`1~2번 원재 · 단면 40 × 40 mm · 2개를 똑같이`),
      expect.stringContaining(`3번 원재 · 단면 40 × 30 mm · 재질 참나무`),
    ]);
    expect(texts(s, '.bar-stocks .nest-parts').sort()).toEqual([`${no('긴 다리')}. 긴 다리 × 1, ${no('짧은 다리')}. 짧은 다리 × 1, 남는 길이 2 mm`, `${no('받침')}. 받침 × 1, 남는 길이 3096 mm`].sort());
    expect([texts(s, '.nest-out > h4'), texts(s, '.nest-left li')]).toEqual([['원재보다 긴 각재 1개'], [`${no('보')}. 보 × 1 · 길이 4000 mm`]]);
    expect(document.activeElement).toBe(s.box.querySelector('.bar-go'));
  });
  it('맞지 않는 값은 그 칸에 알리고 고치면 지운다. 단위를 붙여 쳐도 된다', () => {
    const s = show();
    const error = (): [string | null, boolean] => [s.box.querySelector('.nest-error')!.textContent, !!s.box.querySelector<HTMLElement>('.nest-error')!.hidden];
    type(s, 'length', '0');
    go(s);
    expect([error(), field(s, 'length').getAttribute('aria-invalid'), field(s, 'length').getAttribute('aria-describedby'), document.activeElement === field(s, 'length')]).toEqual([['0보다 큰 길이를 넣으세요.', false], 'true', 'bar-error', true]);
    type(s, 'length', '1.8 m');
    expect([error()[1], s.box.querySelector('[aria-invalid], [aria-describedby]')]).toEqual([true, null]);
    type(s, 'kerf', '-1');
    go(s);
    expect([error(), field(s, 'kerf').getAttribute('aria-invalid')]).toEqual([['0이거나 0보다 큰 길이를 넣으세요.', false], 'true']);
    type(s, 'kerf', '0');
    go(s);
    // 1800에는 1590 둘이 하나씩, 500이 하나. 2000 둘과 4000은 길다
    expect([texts(s, '.bar-sum'), texts(s, '.nest-out > h4')]).toEqual([['원재 3개에서 각재 3개'], ['원재보다 긴 각재 3개']]);
    // 친 값은 창에 남아, 다시 열어도 그대로다
    expect(field(show(), 'length').value).toBe('1.8 m');
  });
  it('모두 원재보다 길면 그렇게 말하고 그림과 CSV가 없다', () => {
    const s = show();
    type(s, 'length', '400');
    go(s);
    expect([texts(s, '.bar-sum'), texts(s, '.nest-out > h4'), s.box.querySelector('.bar-csv, .bar-stocks')]).toEqual([['이 원재에서 자를 수 있는 각재가 없습니다.'], ['원재보다 긴 각재 6개'], null]);
  });
  it('피트·인치 모형은 96 · 1/8 in에서 시작한다', () => {
    const s = show(made(PARTS(0)));
    expect([field(s, 'length').value, field(s, 'kerf').value, texts(s, '.nest-fields span')]).toEqual(['96', '1/8', ['원재 길이(in)', '톱날 폭(in)']]);
    go(s);
    // 96 in = 2438.4 mm: 2000과 1590이 저마다 하나, 500은 재질이 달라 따로
    expect(texts(s, '.bar-sum')).toEqual(['원재 5개에서 각재 5개']);
  });
  it('앞 판과 견줘 고른 부품만 쓰는 중이면 그 개수로 세고, 고른 것이 바뀌면 앞 셈을 지운다', () => {
    let picks: Map<number, number[]> | null = new Map([[no('긴 다리') - 1, [0]], [no('짧은 다리') - 1, [0, 1]]]);
    const s = show(at, { picks: () => picks, notice: () => [] });
    go(s);
    expect([texts(s, '.bar-sum'), s.box.querySelector('.nest-left')]).toEqual([['원재 2개에서 각재 3개'], null]);
    picks = null;
    s.draw();
    expect([texts(s, '.bar-sum'), s.box.querySelector('.nest-out')]).toEqual([[''], null]);
  });
  it('CSV: 묶음마다 부재 한 줄, 원재보다 긴 것은 끝에 원재 번호 없이', () => {
    const lots = barLots(at.list.rows, 3600, 4, (i) => at.list.rows[i]!.count);
    const [head, ...lines] = cells(barsCsv(lots, at.list.rows, at.d.units, 'ko'));
    expect(head).toEqual(['원재', '원재 수', '번호', '이름', '원재 1개에서 자를 개수', '길이', '단면 폭', '단면 두께', '원재 1개에 남는 길이', '단위', '재질', '비고']);
    const first = lots[0]!.size[1] === 40 ? ['1~2', '3'] : ['2~3', '1'];
    expect(lines.sort()).toEqual([
      [first[0], '2', String(no('긴 다리')), '긴 다리', '1', '2000', '40', '40', '2', 'mm', '', ''],
      [first[0], '2', String(no('짧은 다리')), '짧은 다리', '1', '1590', '40', '40', '2', 'mm', '', ''],
      [first[1], '1', String(no('받침')), '받침', '1', '500', '40', '30', '3096', 'mm', '참나무', ''],
      ['', '', String(no('보')), '보', '1', '4000', '40', '40', '', 'mm', '', '원재보다 김'],
    ].sort());
    expect(barsCsv(lots, at.list.rows, at.d.units, 'de').split('\r\n')[1]).toMatch(/^"[^"]+";/);
  });
});

describe('579차 각재: 목록 · 이름표 · 원판 · 3D', () => {
  const r = at.list.rows[no('긴 다리') - 1]!;
  it('줄과 CSV가 같은 말로 적고, 각재에 맞지 않는 칸은 비운다', () => {
    const said = '앞쪽 면 구멍 1개: 지름 10, 깊이 25, 왼쪽 끝에서 50, 아래쪽 면에서 20 mm';
    expect(plateDetails(r, at.d.units).map(mixText)).toEqual(['2000 × 40 × 40 mm', said]);
    const [head, ...lines] = cells(platesCsv(at.list, at.d.units, 'ko'));
    const line = lines.find((l) => l[1] === '긴 다리')!;
    expect(Object.fromEntries(head!.map((h, i) => [h, line[i]]))).toMatchObject({ 개수: '2', 길이: '2000', 폭: '40', 두께: '40', '관통 구멍': '', '홈 깊이': '', '각재 가공': said });
  });
  it('이름표는 길이 × 단면이고 결 방향을 묻지 않는다', () => {
    const tags = labelTexts(at.list, at.d.units, () => true, new Set()).filter((t) => t.row === no('긴 다리') - 1);
    expect(tags.map((t) => [t.size, t.grain])).toEqual(Array(tags.length).fill(['2000 × 40 × 40 mm', true]));
  });
  it('원판에 앉히기에는 판만 든다', () => {
    const nest = new NestView({ show: () => undefined, track: () => undefined }, at.d, new EdgeView(at.d));
    nest.set(at.list, at.shapes);
    const box = document.body.appendChild(document.createElement('div'));
    nest.render(box);
    expect(box.textContent).not.toMatch(/다리|받침/);
    expect((nest as unknown as { keys: unknown[] }).keys).toHaveLength(1);
  });
  it('누른 줄의 첫 각재에 앞쪽 · 위쪽 면과 왼쪽 끝면을 적고, 판을 누르거나 닫으면 지운다', () => {
    const svg = document.body.appendChild(svgEl('svg'));
    const kept = new Map<string, unknown>();
    const o = { svg, set: (k: string, p: unknown) => (p ? kept.set(k, p) : kept.delete(k)) } as unknown as Overlay;
    const bars = new BarView({ overlay: () => o, show: () => undefined, track: () => undefined }, at.d);
    bars.set(at.list);
    const names = (): string[] => [...svg.querySelectorAll('.bar-faces text')].map((t) => t.textContent!);
    bars.mark(no('긴 다리') - 1);
    expect([names(), kept.size]).toEqual([['앞쪽 면', '위쪽 면', '왼쪽 끝면'], 1]);
    // 틀은 면의 가운데 여섯이고 장면의 자리다: 첫 각재는 x 0~2000 · y 1000~1040 · z 0~40이고 구멍이 z=40 쪽, 가까운 끝이 x=0이다
    const seen = (face: number): number[] => r.frame!.slice(3 * face, 3 * face + 3).map((v) => +v.toFixed(2));
    expect([seen(4), seen(2), seen(0)]).toEqual([[1000, 1020, 40], [1000, 1040, 20], [0, 1020, 20]]);
    bars.mark(no('선반') - 1);
    expect([names(), kept.size]).toEqual([[], 0]);
    bars.mark(no('보') - 1);
    bars.set(null);
    expect([names(), kept.size]).toEqual([[], 0]);
  });
});

/** 글의 갈래마다 하나 */
const base = { at: [100, 12] as [number, number], depth: 15 };
const WORKS: PlateBarWork[] = [
  { ...base, face: 4, kind: 'hole', d: 10 }, { ...base, face: 5, kind: 'hole', d: 8, through: true, joined: true }, { ...base, face: 2, kind: 'hole', d: 8, tip: { depth: 18, angle: 118 }, sink: { d: 16, angle: 90 } },
  { ...base, face: 0, kind: 'hole', d: 8 }, { ...base, face: 3, kind: 'sink', d: 16, hole: 8, angle: 90 }, { ...base, face: 1, kind: 'tenon', wide: 40, thick: 12, len: 30 },
  { ...base, face: 4, kind: 'slot', len: 30, wide: 10, corner: { r: 3 } }, { ...base, face: 2, kind: 'slot', len: 30, wide: 10, corner: { r: 3, n: 2 } }, { ...base, face: 0, kind: 'slot', len: 30, wide: 10, sunk: 5 },
  { ...base, face: 4, kind: 'slot', len: 40, wide: 40, full: true }, { ...base, face: 1, kind: 'slot', len: 12, wide: 40, full: true }, { ...base, face: 4, kind: 'slot', len: 700, wide: 10, open: 3 }, { ...base, face: 3, kind: 'slot', len: 200, wide: 10, open: 1 },
  { ...base, face: 2, kind: 'slot', len: 200, wide: 40, open: 2, full: true }, { ...base, face: 4, kind: 'slot', len: 30, wide: 10, round: true }, { ...base, face: 4, kind: 'slot', len: 30, wide: 10, round: 'end', tipped: 1 }, { ...base, face: 0, kind: 'slot', len: 30, wide: 10, round: 'end', tipped: 2 },
  { ...base, face: 5, kind: 'slot', len: 30, wide: 10, round: 'floor' }, { ...base, face: 4, kind: 'groove', len: 300, wide: 12, shape: { kind: 'vee', angle: 90 } }, { ...base, face: 6, kind: 'odd', len: 30, wide: 10 }, { ...base, face: 0, kind: 'miter', angle: 45, short: 2 }, { ...base, face: 1, kind: 'shape' },
] as PlateBarWork[];
const n1 = (v: number): string => String(+v.toFixed(1));
const all = (): string[] => [...barTexts(WORKS, n1, 'mm'), ...barSums(WORKS.filter((w) => w.kind !== 'shape').map((spec) => ({ spec, was: 1, now: 2 })), n1, 'mm')].map(mixText);

describe('579차 각재의 글 — 네 언어', () => {
  it('한국어: 갈래마다 한 줄', () => {
    const l = all();
    expect([l.length, new Set(l).size >= WORKS.length]).toEqual([2 * WORKS.length - 1, true]);
    expect(l).toEqual(expect.arrayContaining([
      '앞쪽 면 구멍 1개: 지름 10, 깊이 15, 왼쪽 끝에서 100, 아래쪽 면에서 12 mm',
      '왼쪽 끝면(5 들어간 데) 홈 1개: 길이 30, 폭 10, 깊이 15, 앞쪽 면에서 홈까지 12, 아래쪽 면에서 홈까지 100 mm',
      '왼쪽 끝면 비스듬히 자름: 직각에서 45°, 짧은 쪽은 위쪽 면',
      '비스듬한 면 네모나지 않은 홈 1개: 길이 30, 폭 10, 깊이 15, 왼쪽 끝에서 100, 앞쪽 면에서 12 mm',
      '네모가 아닌 데가 윤곽에 더 있음(DXF에서 확인)',
      '비스듬히 자른 끝 1개 → 2개: 직각에서 45°',
    ]));
  });
  it.each([
    ['en', 'Front face, holes: 1 – diameter 10, depth 15, from left end: 100, from bottom face: 12 mm', 'Left end face, angled cut: 45° from square, shorter side: Top face', 'Left end face (recessed by 5)'],
    ['de', 'Vorderseite, Bohrungen: 1 – Durchmesser 10, Tiefe 15, ab linkem Ende: 100, ab Unterseite: 12 mm', 'Linke Stirnseite, Schrägschnitt: 45° vom rechten Winkel, kürzere Seite: Oberseite', 'Linke Stirnseite (um 5 zurückgesetzt)'],
    ['ja', '前面の穴 1個: 直径 10、深さ 15、左端から 100、下面から 12 mm', '左の木口の斜め切り: 直角から 45°、短い側は上面', '左の木口（5 下がった所）'],
    ['zh-CN', '前面孔 1 个：直径 10，深 15，距左端 100，距底面 12 mm', '左端面斜切：偏离直角 45°，较短一侧为顶面', '左端面（凹进 5 处）'],
  ])('%s: 목록 · CSV · 자르기 · 이름표에 한국어가 남지 않고, 면 이름까지 옮긴다', async (code, hole, miter, sunk) => {
    const was = location.pathname + location.search;
    const root = document.body.appendChild(document.createElement('div'));
    let dispose: (() => void) | undefined;
    // 이름과 재질은 사용자의 것이라 옮기지 않는다
    const m = made({ ...PARTS(), materials: [{ name: 'Oak', rgb: [190, 140, 90] }], defs: PARTS().defs!.map((d, i) => ({ ...d, name: `P${i}` })) });
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const l = all();
      expect(l).toEqual(expect.arrayContaining([hole, miter]));
      expect(l.some((s) => s.startsWith(sunk))).toBe(true);
      const s = show(m);
      type(s, 'length', '0');
      go(s);
      type(s, 'length', '3600');
      go(s);
      const lots = barLots(m.list.rows, 3600, 4, (i) => m.list.rows[i]!.count);
      const said = [...l, ...m.list.rows.flatMap((r) => plateDetails(r, m.d.units).map(mixText)), platesCsv(m.list, m.d.units, code), barsCsv(lots, m.list.rows, m.d.units, code), ...labelTexts(m.list, m.d.units, () => true, new Set()).flatMap((t) => [t.size, t.mats])];
      expect([code, said.filter((x) => /[가-힣]/.test(x))]).toEqual([code, []]);
      // 배치 · 원재보다 긴 것 · 안내까지 화면에 붙은 글 모두(그림의 이름도)
      root.append(s.box);
      const left = (): string[] => [...s.box.querySelectorAll('*')].flatMap((x) => [...[...x.childNodes].filter((c) => c.nodeType === 3).map((c) => c.nodeValue!), x.getAttribute('aria-label') ?? '']).filter((x) => /[가-힣]/.test(x));
      await vi.waitFor(() => expect(left()).toEqual([]), { interval: 5 });
      expect(texts(s, '.bar-stocks li')).toHaveLength(2);
    } finally {
      dispose?.();
      root.remove();
      history.replaceState(null, '', was);
    }
  });
});
