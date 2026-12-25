/**
 * 593차: 이름표와 원판 배치에 어느 가구의 부품인지(src/app/owners.ts · labelview.ts · nestview.ts). 답은 지은 표에서 바로 낸다: 판의 이름이 그것이 든 장의 이름으로 시작하고, 장마다의 판 수를 안다.
 * 무작위 모형과 견준 것은 README가 말한다. 화면은 tests/app/apart589.test.ts
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import { type LabelText, labelTexts } from '../../src/app/labelview';
import { nestCsv, sheetSvg } from '../../src/app/nestview';
import { seatsOf, unitNo, unitNos } from '../../src/app/owners';
import type { PlateList } from '../../src/app/protocol';
import { DEFAULT_UNITS } from '../../src/app/units';
import { type NestPlan, nestSteps, type NestSetup } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { spin } from '../plateents';
import { run } from '../sizeents';
import { cabinet, type Group, suites } from '../suites';

/** 똑같은 장 셋과 폭이 다른 장 하나, 그 위에 걸친 상판. 옆판 여덟은 크기가 같아 한 줄이다 */
const A: Group = { name: 'A', boards: cabinet('A', 600) };
const B: Group = { name: 'B', boards: cabinet('B', 800) };
let view: FurnView;
let list: PlateList;
const setup: NestSetup = { length: 2440, width: 1220, kerf: 4, trim: 10, turn: false };
const plan = (rows: readonly { count: number }[] = list.rows, by: Partial<NestSetup> = {}): NestPlan => run(nestSteps(rows as PlateList['rows'], { ...setup, ...by }, new Map(), new Map(), null, new Map()));
const labels = (by: boolean, picks: ReadonlyMap<number, readonly number[]> | null = null): LabelText[] => labelTexts(list, DEFAULT_UNITS, () => false, new Set(), () => null, picks, { owner: (r, k) => view.owner(r, k), by });
/** 「가구 번호 → 수」 */
const tally = (l: readonly (string | number)[]): Record<string, number> => l.reduce<Record<string, number>>((o, k) => ({ ...o, [k]: (o[k] ?? 0) + 1 }), {});
beforeAll(async () => {
  const scene = skpToScene(suites([[A], [B, [600, 0, 0]], [A, [1400, 0, 0]], [A, [2600, 900, 0], spin(180)], [['상판', [0, 0, 0], [2000, 560, 30]], [0, -40, 720]]]), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  list = sceneToPlates(scene, 'a.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }).plates as PlateList;
  view = new FurnView({ changed() {}, show() {}, light() {} }, createDoc('a.skp', 1, { scene } as never));
  view.set(list);
  await view.ready();
});

describe('593차: 이름표마다 어느 가구의 부품인지', () => {
  it('똑같은 가구가 셋이어도 부품 하나하나가 그 가운데 하나의 것이고, 가구마다의 이름표 수가 그 장의 판 수다', () => {
    const l = labels(false);
    expect([l.length, tally(l.map((t) => t.unit!))]).toEqual([21, { '가구 1 · A': 5, '가구 2 · B': 5, '가구 3 · A': 5, '가구 4 · A': 5, '어느 가구에도 들지 않음': 1 }]);
    // 한 줄에 묶인 옆판도 저마다의 장의 것이다. 이름표의 번호와 몇째는 전과 같다
    expect(l.filter((t) => t.unit !== '어느 가구에도 들지 않음' && t.name.split('-')[0] !== t.unit!.split(' · ')[1])).toEqual([]);
    expect(new Set(l.map((t) => `${t.no} ${t.nth}`)).size).toBe(21);
    const plain = labelTexts(list, DEFAULT_UNITS, () => false);
    expect([plain.map((t) => `${t.no} ${t.nth}`), plain.some((t) => 'unit' in t)]).toEqual([l.map((t) => `${t.no} ${t.nth}`), false]);
  });
  it('가구마다 모아 찍으면 가구 번호의 차례이고 들지 않은 것은 끝에, 그 안에서는 부품 번호의 차례다. 고른 부품만이면 그것만', () => {
    const l = labels(true);
    const no = l.map((t) => Number(/^가구 (\d+)/.exec(t.unit!)?.[1] ?? 99));
    expect(no).toEqual([...Array.from({ length: 20 }, (_, k) => 1 + Math.floor(k / 5)), 99]);
    expect(l.every((t, i) => !i || no[i] !== no[i - 1] || t.row >= l[i - 1]!.row)).toBe(true);
    const side = list.rows.findIndex((r) => r.count === 8);
    const some = labels(false, new Map([[side, [1, 6]]]));
    expect(some.map((t) => [t.nth, t.unit!.split(' · ')[0]])).toEqual([1, 6].map((k) => [`${k + 1}/8`, `가구 ${view.owner(side, k)!.no}`]));
  });
});

describe('593차: 원판에 앉힌 판마다 어느 가구의 것인지', () => {
  const nos = (p: NestPlan, rows: readonly { count: number }[] = list.rows, picks: ReadonlyMap<number, readonly number[]> | null = null): (number | string)[] => {
    const s = seatsOf(p, rows, picks, view);
    return [...p.groups.flatMap((g) => g.sheets.flatMap((x) => x.pieces.map((q) => s.of.get(q)?.no ?? '-'))), ...p.left.flatMap((x) => s.left.get(x)!.map((u) => u?.no ?? '-'))];
  };
  it('앉힌 것과 앉히지 못한 것을 더하면 이름표와 같다. 앞 원판부터 가구 번호의 차례로 주고, 고른 부품만이면 그 몇째의 가구다', () => {
    const want = { 1: 5, 2: 5, 3: 5, 4: 5, '-': 1 };
    const small = plan(list.rows, { length: 780, width: 540 });
    expect([tally(nos(plan())), tally(nos(small)), small.left.length > 0]).toEqual([want, want, true]);
    const side = list.rows.findIndex((r) => r.count === 8);
    const p = plan();
    const s = seatsOf(p, list.rows, null, view);
    const own = p.groups.flatMap((g) => g.sheets.flatMap((x) => x.pieces)).filter((q) => q.row === side).map((q) => s.of.get(q)!.no);
    expect(own).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    const picks = new Map([[side, [1, 6]]]);
    const rows = list.rows.map((r, i) => ({ ...r, count: picks.get(i)?.length ?? 0 }));
    expect(nos(plan(rows), rows, picks)).toEqual([1, 6].map((k) => view.owner(side, k)!.no).sort());
  });
  it('CSV의 끝 두 칸과 DXF의 글, 그림의 번호 곁에 적는다. 나누지 않았으면 전과 같다', () => {
    const p = plan(list.rows, { length: 780, width: 540 });
    const seats = seatsOf(p, list.rows, null, view);
    const cells = nestCsv(p, list.rows, DEFAULT_UNITS, 'ko', 'mm', { seats }).trim().split('\r\n').map((x) => x.replaceAll('"', '').split(','));
    const parts = cells.slice(1).filter((c) => c[1]);
    expect([cells[0]!.slice(-2), tally(parts.flatMap((c) => Array.from({ length: Number(c[3]) }, () => c.at(-2)!))), parts.every((c) => (c.at(-1) || '상판') === c[2]!.split('-')[0] || c[2]!.includes(' / '))]).toEqual([['가구 번호', '가구 이름'], { 1: 5, 2: 5, 3: 5, 4: 5, '': 1 }, true]);
    const names = list.rows.map((r) => r.names[0]!);
    const dxf = (owner?: (q: NestPlan['groups'][number]['sheets'][number]['pieces'][number]) => string): string => run(nestDxfSteps(p, list.rows.map(() => []), list.rows.map((r) => r.size), 'mm', { names, sheet: () => '', ...(owner ? { owner } : {}) }));
    const own = dxf((q) => `U${seats.of.get(q)?.no ?? 0}`);
    expect(tally([...own.matchAll(/ · U(\d)|\\U\+00B7 U(\d)/g)].map((m) => m[1] ?? m[2]!))).toEqual(tally(p.groups.flatMap((g) => g.sheets.flatMap((x) => x.pieces.map((q) => seats.of.get(q)?.no ?? 0)))));
    expect([dxf().includes('U1'), dxf(() => '') === dxf()]).toEqual([false, true]);
    // 넓은 판은 번호 아래에, 띠는 번호 옆에, 자리가 없으면 번호만
    const at = (dx: number, dy: number): string => sheetSvg({ pieces: [{ row: 0, x: 0, y: 0, dx, dy, turned: false }], cuts: [], area: 0, rest: [] }, 2440, 1220, [], null, () => '가구 3');
    expect([at(800, 500), at(900, 100), at(100, 500)].map((s) => [...s.matchAll(/<(text|tspan) class="nest-unit"/g)].map((m) => m[1]))).toEqual([['text'], ['tspan'], []]);
    expect(sheetSvg(p.groups[0]!.sheets[0]!, 780, 540)).not.toContain('nest-unit');
  });
  it('원판 아래의 글: 번호 하나가 부품 하나이고, 들지 않은 것은 말로', () => {
    const [one, two] = view.units as [never, never];
    expect([unitNos([one, one, two]), unitNos([one, null]), unitNos([null, null]), unitNo(null)]).toEqual(['가구 1, 1, 2', '가구 1 · 어느 가구에도 들지 않음', '어느 가구에도 들지 않음 2개', '']);
  });
});
