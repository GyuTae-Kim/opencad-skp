// @vitest-environment jsdom
/**
 * 578차: 앞 판과 견준 뒤 「다시 자를 부품만」(src/app/recut.ts) — 두 모형을 실제로 견준 결과에서 고른 부품과 개수, 원판에 앉히기 · 이름표가 지금 모형의 번호를 그대로 쓰는지.
 * 답은 모형을 지을 때 정한 것이다(어느 부품을 고치고 몇 개를 더했는지). 앱에 이은 것(단추 · 초점 · 저장한 파일 이름)은 platesview563 시험의 572차 묶음이 본다
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { SkpDoc } from '../../src/app/doc';
import { EdgeView } from '../../src/app/edgeview';
import { installLocalization, mixText } from '../../src/app/i18n';
import { labelTexts, LabelView } from '../../src/app/labelview';
import { nestCsv, NestView } from '../../src/app/nestview';
import type { PlateList, PlateRow, VersusItem } from '../../src/app/protocol';
import { recutPicks, recutSums, RecutView, type Picks, type RecutKind } from '../../src/app/recut';
import { DEFAULT_UNITS } from '../../src/app/units';
import { nestSteps, type NestPlan } from '../../src/convert/nest';
import { compared, drilled, type Drill, type Ents, type Model, painted, type Pair, scene, type V } from '../versusents';

const H = (x: number, y: number, r = 4): Drill => ({ on: 'z+', at: [x, y], r });
const MATS = { materials: [['Oak', 190], ['White', 240]].map(([name, v]) => ({ name: name as string, rgb: [v, v, v] as V })) };
const wood = (size: V, holes: Drill[] = [], side = 0): Ents => painted(drilled(size, holes), 0, side);
type Part = [name: string, ents: Ents, ...at: V[]];
const room = (l: Part[]): Model => scene(l, MATS, 2);
const WAS: Part[] = [
  ['Side', wood([18, 300, 700]), [0, 0, 0], [618, 0, 0]],
  ['Shelf', wood([600, 280, 18]), [18, 0, 100], [18, 0, 300]],
  ['Divider', wood([300, 200, 15]), [2000, 0, 0], [2000, 0, 600]],
  ['Rail', wood([700, 90, 25], [H(100, 45)]), [4000, 0, 0]],
  ['Fixed', wood([610, 290, 18], [H(50, 40)]), [18, 0, 500]],
  ['Door', wood([500, 400, 20]), [0, -100, 0]],
  ['Panel', wood([420, 160, 18]), [8000, 0, 0], [8000, 0, 300], [8000, 0, 600]],
  ['Drawer', wood([450, 120, 12]), [3000, 0, 0]],
  ['A', wood([350, 150, 10], [H(40, 50)]), [5000, 0, 0]],
  ['B', wood([350, 150, 10], [H(90, 50)]), [5000, 0, 300]],
];
/** 선반은 길어지고, 칸막이는 둘 사이와 위에 하나씩 늘고, 가로대는 구멍을 옮기고, 고정 선반은 더 뚫기만, 문은 옆면 재질만, 판은 하나 줄고, 서랍은 없어지고, 윗판이 생겼다 */
const NOW: Part[] = [
  ['Side', wood([18, 300, 700]), [0, 0, 0], [618, 0, 0]],
  ['Shelf', wood([640, 280, 18]), [18, 0, 100], [18, 0, 300]],
  ['Divider', wood([300, 200, 15]), [2000, 0, 0], [2000, 0, 300], [2000, 0, 600], [2000, 0, 900]],
  ['Rail', wood([700, 90, 25], [H(400, 45)]), [4000, 0, 0]],
  ['Fixed', wood([610, 290, 18], [H(50, 40), H(500, 40)]), [18, 0, 500]],
  ['Door', wood([500, 400, 20], [], 1), [0, -100, 0]],
  ['Panel', wood([420, 160, 18]), [8000, 0, 0], [8000, 0, 300]],
  ['Top', wood([900, 500, 30]), [0, 0, 700]],
  ['B', wood([350, 150, 10], [H(140, 50)]), [5000, 0, 0]],
  ['A', wood([350, 150, 10], [H(150, 60)]), [5000, 0, 300]],
];
let v: Pair;
const nameOf = (row: number): string => v.now[row]!.names[0]!;
const rowOf = (name: string): number => v.now.findIndex((r) => r.names[0] === name);
beforeAll(async () => {
  v = await compared(room(WAS), room(NOW));
});
afterEach(() => document.body.replaceChildren());
const pick = (...kinds: RecutKind[]): Picks => recutPicks(v.items, v.now, new Set(kinds));
const told = (p: Picks): Record<string, number[]> => Object.fromEntries([...p].map(([row, l]) => [nameOf(row), l.map((k) => k + 1)]));
function drain<X>(steps: Generator<void, X>): X {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}
const only = (rows: readonly PlateRow[], p: Picks): PlateRow[] => rows.map((r, i) => ({ ...r, count: p.get(i)?.length ?? 0 }));
const laid = (plan: NestPlan): Record<string, number> => {
  const n: Record<string, number> = {};
  for (const { row } of plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces))) n[nameOf(row)] = (n[nameOf(row)] ?? 0) + 1;
  return n;
};
const SETUP = { length: 2440, width: 1220, kerf: 4, trim: 10, turn: false };

describe('578차 다시 자를 부품만: 고르기', () => {
  it('갈래마다 지은 대로의 개수이고, 늘어난 것은 늘어난 만큼, 없어지거나 줄어든 것은 없다', () => {
    expect([...recutSums(v.items)].sort()).toEqual([['cut', 2], ['drill', 1], ['edge', 1], ['more', 2], ['new', 1], ['unsure', 2]]);
    expect(told(pick('cut'))).toEqual({ Shelf: [1, 2] });
    expect(told(pick('new'))).toEqual({ Top: [1] });
    // 새로 놓인 자리의 칸막이는 둘째와 넷째다(처음 둘은 앞 판의 자리에 그대로 있다)
    expect(told(pick('more'))).toEqual({ Divider: [2, 4] });
    expect(told(pick('drill', 'edge'))).toEqual({ Rail: [1], Door: [1] });
    expect(told(pick('unsure'))).toEqual({ A: [1], B: [1] });
    expect(told(pick())).toEqual({});
  });
  it('구멍이 달라진 부품의 개수도 늘었으면 늘어난 만큼은 「늘어난 것」이고, 어느 것인지 몰라도 겹치지 않는다', () => {
    const rows = [{ nodes: [11, 12, 13, 14, 15], count: 5 }];
    const item = (o: Partial<VersusItem>): VersusItem => ({ what: 'drill', was: [{ row: 0, n: 2 }], now: [{ row: 0, n: 5 }], ...o });
    const of = (items: VersusItem[], ...kinds: RecutKind[]): number[] | undefined => recutPicks(items, rows, new Set(kinds)).get(0)?.map((k) => k + 1);
    expect([of([item({})], 'more'), of([item({})], 'drill'), of([item({})], 'more', 'drill')]).toEqual([[3, 4, 5], [4, 5], [1, 2, 3, 4, 5]]);
    // 더 뚫기만 하면 되는 둘은 다시 자르지 않는다
    expect(of([item({ add: true })], 'more', 'drill')).toEqual([3, 4, 5]);
    // 한 줄이 두 일에 나뉜 것: 아는 것(12, 14)을 먼저, 모르는 하나는 남은 것에서
    const split: VersusItem[] = [{ what: 'new', was: [], now: [{ row: 0, n: 1, nodes: [11, 12, 13, 14, 15], maybe: true }] }, { what: 'cut', was: [{ row: 3, n: 2 }], now: [{ row: 0, n: 2, nodes: [14, 12] }] }];
    expect([of(split, 'cut'), of(split, 'cut', 'new')]).toEqual([[2, 4], [2, 4, 5]]);
    // 노드의 일부인 부품은 노드와 첫 삼각형으로 알아본다
    const bit = (first: number) => ({ node: 7, tris: Uint32Array.of(0, first, 12) });
    expect(recutPicks([{ what: 'new', was: [], now: [{ row: 0, n: 1, nodes: [], bits: [bit(24)] }] }], [{ nodes: [3], bits: [bit(0), bit(24), bit(48)], count: 4 }], new Set(['new'])).get(0)).toEqual([2]);
  });
});

describe('578차 다시 자를 부품만: 앉히기와 이름표', () => {
  it('고른 개수만 앉고, 번호와 이름표의 몇째는 지금 목록 그대로다', () => {
    const picks = pick('cut', 'new', 'more');
    const plan = drain(nestSteps(only(v.now, picks), SETUP));
    expect([laid(plan), plan.count, plan.left, plan.own]).toEqual([{ Shelf: 2, Divider: 2, Top: 1 }, 5, [], false]);
    const lines = nestCsv(plan, v.now, DEFAULT_UNITS, 'ko').trimEnd().split('\r\n').slice(1).map((s) => s.split(',')).filter((s) => s[1]);
    expect(lines.map((s) => [s[1], s[2]]).sort()).toEqual(['Divider', 'Divider', 'Shelf', 'Shelf', 'Top'].map((n) => [String(rowOf(n) + 1), `"${n}"`]).sort());
    const tags = labelTexts({ rows: v.now }, DEFAULT_UNITS, () => false, new Set(), () => null, picks);
    expect(tags.map((t) => `${t.no} ${t.nth} ${t.name}`).sort()).toEqual([`${rowOf('Shelf') + 1} 1/2 Shelf`, `${rowOf('Shelf') + 1} 2/2 Shelf`, `${rowOf('Divider') + 1} 2/4 Divider`, `${rowOf('Divider') + 1} 4/4 Divider`, `${rowOf('Top') + 1} 1/1 Top`].sort());
  });
  it('고르지 않은 부품은 앉히지 못한 것에도, 따로 준 원판에도 나오지 않는다', () => {
    // 모두 앉히면 원판이 작아 들지 않는 것이 여럿이다
    const small = { ...SETUP, length: 660, width: 320 };
    const names = (rows: PlateRow[]): string[] => drain(nestSteps(rows, small)).left.map((x) => `${nameOf(x.row)}×${x.count}`);
    expect(names(v.now)).toEqual(expect.arrayContaining(['Side×2', 'Top×1']));
    expect(names(only(v.now, pick('cut', 'new')))).toEqual(['Top×1']);
    expect(drain(nestSteps(only(v.now, pick()), SETUP))).toMatchObject({ groups: [], left: [], sheets: 0, count: 0, share: 0 });
  });
  it('화면: 고른 부품만 앉힌다고 알리고, 갈래를 바꾸거나 견준 것을 닫으면 앞 배치를 버린다', async () => {
    const d = { units: DEFAULT_UNITS, name: 'a.skp' } as SkpDoc;
    const list = { rows: v.now, other: [], unit: 'mm' } as unknown as PlateList;
    const box = document.body.appendChild(document.createElement('div'));
    const edges = new EdgeView(d);
    let gone = 0;
    const recut = new RecutView(() => draw(), () => void (gone++, draw()));
    const nest = new NestView({ show: () => draw(), track: () => undefined }, d, edges, recut);
    const labels = new LabelView(d, () => false, edges, recut);
    function draw(): void {
      box.replaceChildren();
      nest.render(box);
      labels.render(box);
      recut.render(box);
    }
    const $ = <E extends HTMLElement = HTMLElement>(s: string): E | null => box.querySelector<E>(s);
    const sum = (): (string | null | undefined)[] => [$('.nest > .cmp-status')!.textContent, $('.label-sum')!.textContent, $('.nest > .file-acts, .nest .recut-all')?.textContent];
    nest.set(list);
    labels.set(list);
    recut.set(v.items, v.now);
    draw();
    const lay = async (): Promise<void> => {
      $<HTMLFormElement>('.nest-form')!.requestSubmit();
      for (let i = 0; !(nest as unknown as { plan: unknown }).plan && i < 200; i++) await new Promise((r) => setTimeout(r, 0));
    };
    expect([...box.querySelectorAll('.recut .prow')].map((x) => `${x.querySelector('input')!.checked ? '✓' : ' '} ${x.textContent}`)).toEqual(['✓ 다시 자를 부품2개', '✓ 새로 생긴 부품1개', '✓ 개수가 늘어난 만큼2개', '  있던 구멍·홈이 없어지거나 달라진 부품1개', '  옆면 재질만 다른 부품1개', '  짝을 정하지 못한 부품2개']);
    await lay();
    expect(sum()).toEqual([expect.stringMatching(/^원판 \d장에 부품 16개 · /), '이름표 16장 · 종이 1장', undefined]);
    // 고른 부품만: 앞 배치는 버리고, 다시 앉히면 다섯
    $('.recut-go')!.click();
    expect([gone, sum()]).toEqual([1, ['', '이름표 5장 · 종이 1장', '모든 부품으로 바꾸기']]);
    expect([...box.querySelectorAll('.hint')].filter((x) => x.textContent === '앞 판과 견줘 고른 부품 5개만 씁니다. 번호는 「부품」 목록의 번호 그대로입니다.')).toHaveLength(2);
    await lay();
    expect(sum()[0]).toMatch(/^원판 \d장에 부품 5개 · /);
    const said = [...box.querySelectorAll('.nest-parts')].map((x) => x.textContent!).join(', ').split(', ').sort();
    expect(said).toEqual([`${rowOf('Divider') + 1}. Divider × 2`, `${rowOf('Shelf') + 1}. Shelf × 2`, `${rowOf('Top') + 1}. Top × 1`].sort());
    // 갈래를 더하면 앞 배치를 버리고, 초점은 그 칸에 남는다
    const drill = $<HTMLInputElement>('[data-recut=drill]')!;
    drill.checked = true;
    drill.dispatchEvent(new Event('change'));
    expect([sum().slice(0, 2), document.activeElement!.getAttribute('data-recut')]).toEqual([['', '이름표 6장 · 종이 1장'], 'drill']);
    await lay();
    expect(sum()[0]).toMatch(/부품 6개/);
    // 모두 끄면 앉힐 것이 없다
    for (const k of ['cut', 'new', 'more', 'drill']) {
      const x = $<HTMLInputElement>(`[data-recut=${k}]`)!;
      x.checked = false;
      x.dispatchEvent(new Event('change'));
    }
    await lay();
    expect(sum()[0]).toBe('원판에 앉힐 수 있는 부품이 없습니다.');
    $('.recut .recut-all')!.click();
    expect([sum(), document.activeElement!.className, $<HTMLButtonElement>('.recut-go')!.disabled]).toEqual([['', '이름표 16장 · 종이 1장', undefined], document.body.className, true]);
    // 다른 판과 견주거나 닫으면 처음으로
    recut.set([], []);
    draw();
    expect([$('.recut'), sum()[1]]).toEqual([null, '이름표 16장 · 종이 1장']);
  });
  it('모두 그대로이거나 없어지기만 했으면 고르는 칸이 없다', () => {
    const recut = new RecutView(() => undefined, () => undefined);
    recut.set(v.items.filter((x) => x.what === 'gone' || x.what === 'same' || (x.what === 'count' && x.was[0]!.n > x.now[0]!.n) || x.add), v.now);
    const box = document.createElement('div');
    recut.render(box);
    expect([recut.picks(), box.childElementCount]).toEqual([null, 0]);
  });
  it.each([['en', 'Lay out only the chosen parts', 'Only the parts chosen after comparing with the earlier version are used: 5.'], ['de', 'Nur gewählte Teile einplanen', 'gewählten Teile verwendet: 5.'], ['ja', '選んだ部品だけを原板に配置', '選んだ部品5個だけを使います。'], ['zh-CN', '仅排版所选部件', '所选的 5 个部件。']] as const)('%s: 한국어가 남지 않는다', async (code, go, notice) => {
    const was = location.pathname + location.search;
    const root = document.body.appendChild(document.createElement('div'));
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(root);
      const recut = new RecutView(() => undefined, () => undefined);
      recut.set(v.items, v.now);
      recut.render(root);
      root.querySelector<HTMLElement>('.recut-go')!.click();
      root.append(...recut.notice());
      await expect.poll(() => /[가-힣]/.test(root.textContent!), { interval: 5 }).toBe(false);
      expect([root.textContent!.includes(go), root.textContent!.includes(notice), mixText(['다시 자를 부품만 앉히기'])]).toEqual([true, true, root.querySelector('h3, h4, summary')!.textContent]);
    } finally {
      dispose?.();
      root.remove();
      history.replaceState(null, '', was);
    }
  });
});
