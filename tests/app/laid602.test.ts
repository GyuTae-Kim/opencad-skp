// @vitest-environment jsdom
/**
 * 602차: 자르기 시작한 원판과 원재를 그대로 두고 나머지만 새로 앉히기(src/app/laid.ts · laidbars.ts · nestview.ts · barview.ts · shopview.ts). 답은 지은 표와, 굳기 전에 화면에 보이던 배치에서 낸다.
 * 톱날 · 원판 · 설계를 무작위로 고치며 견준 것은 README가 말한다. 표시의 셈은 tests/app/shopmarks601.test.ts, 작업장 화면은 tests/app/shopview601.test.ts
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BarView, resetBars } from '../../src/app/barview';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { DrawView } from '../../src/app/drawview';
import { EdgeView } from '../../src/app/edgeview';
import { FurnView } from '../../src/app/furnview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { aimOf, cutKeys, isHeld, type LaidSheet, mergeLaid, outOf, packLaid, readLaid, seatLaid } from '../../src/app/laid';
import { rangeOf } from '../../src/app/laidbars';
import { nestCsv, NestView } from '../../src/app/nestview';
import type { PlateList } from '../../src/app/protocol';
import { type KeptDone, keyOf, type Pieces } from '../../src/app/shopmarks';
import { ShopView } from '../../src/app/shopview';
import type { NestPlan } from '../../src/convert/nest';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { type Board, cabinet, type Placed, suites } from '../suites';

const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const parsed = new Map<string, { scene: ReturnType<typeof skpToScene>; out: ReturnType<typeof sceneToPlates> }>();
/** 장 둘(선반이 있고 없음은 shelf)과, 다리 넷 · 가로대 둘의 탁자(각재) */
const model = (shelf: number | undefined, W = 800, table = true, depth = 500) => {
  const key = JSON.stringify([shelf, W, table, depth]);
  let made = parsed.get(key);
  if (!made) {
    const legs = ([[0, 0], [860, 0], [0, 560], [860, 560]] as const).map(([x, y]): Board => ['탁-다리', [x, y, 0], [40, 40, 700]]);
    const placed: Placed[] = [[{ name: '가', boards: cabinet('가', 600, 720, shelf) }, [0, 0, 0], I, 1], [{ name: '나', boards: cabinet('나', W, 720, undefined, depth) }, [600, 0, 0], I, 2], ...(table ? [[{ name: '탁', boards: [...legs, ['탁-가로대', [40, 0, 600], [820, 40, 30]] as Board, ['탁-가로대', [40, 560, 600], [820, 40, 30]] as Board] }, [3000, 0, 0], I, 3] as Placed] : [])];
    const scene = skpToScene(suites(placed), { name: '장.skp', outline: true, extras: true, smooth: true, fine: true });
    parsed.set(key, (made = { scene, out: sceneToPlates(scene, '장.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }) }));
  }
  return made;
};
let off: (() => void) | null = null;
afterEach(() => {
  off?.();
  off = null;
  vi.restoreAllMocks();
  document.body.replaceChildren();
  localStorage.clear();
  resetBars();
});
let docs = 0;
const open = async ({ scene, out }: ReturnType<typeof model>, print = 1, storage: Storage = localStorage, wait: (() => Promise<unknown> | null) | undefined = undefined) => {
  off?.();
  const list = structuredClone(out.plates) as PlateList;
  const d: SkpDoc = Object.assign(createDoc('장.skp', 1, { scene } as never), { id: ++docs });
  const root = document.body.appendChild(document.createElement('div'));
  const edges = new EdgeView(d);
  const furn: FurnView = new FurnView({ changed() {}, show() {}, light() {}, number: (nos) => list.rows.forEach((r, i) => { delete r.no; if (nos) r.no = nos[i]!; }) }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(print).buffer), d, storage));
  const show = (): void => { root.replaceChildren(); nest.render(root); bars.render(root); };
  const nest: NestView = new NestView({ show: () => show(), track() {}, owners: () => furn }, d, edges);
  const bars: BarView = new BarView({ overlay: () => null, show: () => show(), track() {}, owners: () => furn, wait }, d);
  const draws = new DrawView(d, edges, { picks: () => null, notice: () => [] });
  edges.set(list, out.shapes!);
  nest.set(list, out.shapes!, out.prints ?? null);
  bars.set(list, out.prints ?? null);
  draws.set(list, out.shapes!);
  furn.set(list, out.prints ?? null);
  await furn.ready();
  const shop = new ShopView({ show() {}, refresh() {}, light() {}, reveal() {}, stage: () => null, modal() {}, toNest() {} }, d, furn, nest, draws, edges, bars);
  shop.set(list);
  show();
  off = () => shop.end();
  const box = (): HTMLElement => document.querySelector<HTMLElement>('.shop')!;
  const press = (q: string, k = 0): void => [...box().querySelectorAll<HTMLElement>(q)][k]!.click();
  const texts = (q: string, at: ParentNode = box()): string[] => [...at.querySelectorAll(q)].map((x) => x.textContent!);
  const name = (row: number): string => list.rows[row]!.names[0]!;
  /** 장마다 번호와 크기, 부품의 자리와 이름 */
  const look = (of: NestView | BarView = nest): string[] => of.boardsOf()!.sheets.map((s) => `${s.no}${s.held ? ' 굳음' : ''} ${s.size.map((v) => +v.toFixed(1)).join('×')}: ${s.pieces.map((p) => `${name(p.row)}@${[p.x, p.y, p.dx, p.dy].map((v) => +v.toFixed(1)).join()}`).sort().join(' ')}`);
  /** 어느 부품이 몇 번 나오나(줄과 몇째) */
  const tally = (of: NestView | BarView = nest): number[] => { const n = new Map<string, number>(); for (const s of of.boardsOf()!.sheets) for (const p of s.pieces) n.set(keyOf(p.row, p.nth), (n.get(keyOf(p.row, p.nth)) ?? 0) + 1); return [n.size, Math.max(0, ...n.values())]; };
  const type = (q: string, v: string): void => { const x = root.querySelector<HTMLInputElement>(q)!; x.value = v; x.dispatchEvent(new Event('input')); };
  const seat = async (q = '.nest-go'): Promise<void> => { root.querySelector<HTMLElement>(q)!.click(); await vi.waitFor(() => expect(root.querySelector('.nest-stop')).toBeNull(), { interval: 5 }); };
  return { d, list, furn, nest, bars, shop, root, show, box, press, texts, look, tally, type, seat, name };
};
type App = Awaited<ReturnType<typeof open>>;
/** 작업장 화면을 열어 원판이 보일 때까지 */
const enter = async (a: App): Promise<void> => {
  await a.shop.open();
  if (!a.box().querySelector('.shop-sheet')) a.press('.shop-seat');
  await vi.waitFor(() => expect(a.box().querySelector('.shop-sheet')).not.toBeNull(), { interval: 5 });
};
const planOf = (a: App): { plan: NestPlan; rows: PlateList['rows'] } => a.nest as unknown as { plan: NestPlan; rows: PlateList['rows'] };

describe('602차: 자르기 시작한 원판', () => {
  it('부품 하나를 표시하면 그 원판이 굳어, 톱날과 원판을 고쳐 다시 앉혀도 번호와 자리가 그대로고 나머지만 바뀐다. 다시 열면 그 배치가 바로 나온다', async () => {
    const a = await open(model(300));
    await enter(a);
    const all = a.list.rows.filter((r) => !r.bar).reduce((n, r) => n + r.count, 0);
    // 둘째 장에서 하나를 자른다
    a.press('.shop-chip', 1);
    const second = a.look()[1]!;
    a.press('.shop-piece');
    expect([a.look()[1], a.texts('.shop-stay'), a.box().querySelectorAll('.shop-held').length]).toEqual([second.replace('2 ', '2 굳음 '), ['굳은 장입니다. 다시 앉혀도 번호와 자리가 그대로입니다.'], 1]);
    // 624차: 라우터 프로그램에는 자른 부품을 따로 넘긴다. 가공까지 했으면 넘기지 않는다
    const routed = (): number[] => { const b = a.nest.routed()!.boards; return [b.reduce((n, x) => n + x.seats.length, 0), b.reduce((n, x) => n + x.cut.length, 0)]; };
    expect(routed()).toEqual([all - 1, 1]);
    const done = a.furn.marked()!;
    a.furn.tick({ ...done, list: done.list.map((x) => ({ ...x, mask: 3 })) });
    expect(routed()).toEqual([all - 1, 0]);
    a.furn.tick(done);
    a.press('.shop-close');
    a.show();
    const was = a.look();
    a.type('[data-nest="length"]', '2800');
    a.type('[data-nest="kerf"]', '6');
    await a.seat();
    const now = a.look();
    expect([now[1], now.filter((s, i) => i !== 1 && /^\d+ 2440/.test(s)), a.tally()]).toEqual([was[1], [], [all, 1]]);
    // 번호와 장수가 화면 · CSV · 견적에서 같다
    const { plan, rows } = planOf(a);
    const csv = [...new Set(nestCsv(plan, rows, a.d.units, 'ko').split('\r\n').slice(1).map((l) => l.split(',')[0]).filter(Boolean))];
    expect([csv, a.nest.usage()!.groups.map((g) => [g.board.length, g.fresh]).filter(([l]) => l === 2440)]).toEqual([now.map((s) => s.split(' ')[0]), [[2440, 1]]]);
    expect(a.root.querySelector('.nest-held')!.textContent).toContain('굳은 원판: 2번.');
    expect(a.texts('.nest-sheets .nest-head', a.root)[1]).toMatch(/^2번 원판 · 굳음 · 두께 .* · 톱날 폭 4 mm$/);
    // 다시 연다: 셈하지 않고 바로
    const b = await open(model(300));
    expect(b.nest.restore()).toBe(true);
    expect([b.look(), b.tally()]).toEqual([now, [all, 1]]);
  });
  it('설계가 바뀌면 없어진 부품의 자리를 크기와 함께 말하고, 새 부품을 앉힐지 묻는다. 잘라 낸 자리는 비었다고 하지 않는다', async () => {
    const a = await open(model(300));
    await enter(a);
    const at = (x: App, what: string): number => x.nest.boardsOf()!.sheets.findIndex((s) => s.pieces.some((p) => x.name(p.row) === what));
    // 선반과 같은 원판의 다른 부품을 자른다
    const k = at(a, '가-선반');
    a.press('.shop-chip', k);
    const sheet = a.nest.boardsOf()!.sheets[k]!;
    a.press('.shop-piece', sheet.pieces.findIndex((p) => a.name(p.row) !== '가-선반'));
    const held = a.look()[k]!;
    const shelf = sheet.pieces.find((p) => a.name(p.row) === '가-선반')!;
    // 선반을 뺀 판
    const b = await open(model(undefined), 2);
    await b.shop.open();
    await vi.waitFor(() => expect(b.box().querySelector('.shop-sheet')).not.toBeNull(), { interval: 5 });
    b.press('.shop-chip', b.nest.boardsOf()!.sheets.findIndex((s) => s.no === sheet.no));
    const size = [shelf.dx, shelf.dy].join(' × ');
    expect([b.look().find((s) => s.startsWith(`${sheet.no} `)), b.texts('.shop-warn p')]).toEqual([held.replace(/ ?가-선반@\S+/, ''), [`설계나 재단 크기가 바뀌어 부품이 빠진 자리: ${sheet.no}번 원판 ${size} mm`]]);
    // 폭을 줄인 장: 그 자리에 드는 새 부품이 있다(600 × 460쯤인 선반 자리에 414 × 400의 밑판)
    b.press('.shop-close');
    const c = await open(model(undefined, 450, true, 400), 3);
    await enter(c);
    const free = (): string[] => c.nest.boardsOf()!.sheets.flatMap((s) => s.free);
    const before = [free().length, c.look().length];
    c.press('.shop-fill');
    await vi.waitFor(() => expect(free().length).toBeLessThan(before[0]!), { interval: 5 });
    expect([c.tally()[1], c.look().length <= before[1]!, c.texts('.shop-said')]).toEqual([1, true, ['빈 자리에 새 부품을 앉혔습니다.']]);
    // 이미 자른 부품이 없어지면 그 자리는 못 쓴다
    const { plan } = planOf(c);
    const gone = plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.laid?.used.map((p) => p.gone) ?? []));
    const steps = nestDxfSteps(plan, c.list.rows.map(() => []), c.list.rows.map((r) => r.size), 'mm', { names: c.list.rows.map(() => ''), sheet: (no) => `원판 ${no}` });
    let dxf = '';
    for (let r = steps.next(); ; r = steps.next()) if (r.done) { dxf = r.value; break; }
    expect([gone.every((x) => x === 'cut'), dxf.split('USED').length > 1]).toEqual([true, gone.length > 0]);
  });
  it('손으로 굳히고 풀며, 잘못 자른 부품은 그 자리를 못 쓰는 것으로 두고 다른 데에 다시 앉힌다. 되돌리면 그대로 돌아온다', async () => {
    const a = await open(model(300));
    await enter(a);
    const [was, all] = [a.look(), a.tally()[0]!];
    a.press('.shop-lock');
    expect([a.look()[0], a.furn.marked()!.laid!.sheets.length]).toEqual([was[0]!.replace('1 ', '1 굳음 '), was.length]);
    a.press('.shop-lock');
    expect([a.look(), a.furn.marked()!.laid]).toEqual([was, undefined]);
    a.press('.shop-piece');
    const bad = a.nest.boardsOf()!.sheets[0]!.pieces[0]!;
    a.press('.shop-redo');
    a.press('.shop-piece');
    expect([a.tally()[0], a.texts('.shop-warn p')[0], a.texts('.shop-stage small')[0]]).toEqual([all - 1, '아직 자리가 없는 부품이 1개 있습니다. 다시 앉히면 굳은 것은 그대로 두고 나머지만 새로 놓습니다.', `${all + 6}개 남음`]);
    a.press('.shop-undo');
    expect([a.tally(), a.look()[0], a.texts('.shop-stage small')[0]]).toEqual([[all, 1], was[0]!.replace('1 ', '1 굳음 '), `${all + 5}개 남음`]);
    a.press('.shop-redo');
    a.press('.shop-piece');
    a.press('.shop-reseat');
    await vi.waitFor(() => expect([a.tally(), a.texts('.shop-said'), a.texts('.shop-chip[aria-pressed=true] b')]).toEqual([[all, 1], ['굳은 것은 그대로 두고 나머지를 다시 앉혔습니다.'], ['1']]), { interval: 5 });
    // 그 자리에는 아무것도 없다
    expect(a.nest.boardsOf()!.sheets.find((s) => s.no === 1)!.pieces.some((p) => Math.abs(p.x - bad.x) + Math.abs(p.y - bad.y) < 1)).toBe(false);
    a.press('.shop-close');
    // 탭의 단추로도 굳히고 푼다
    a.show();
    const lock = (no: number): HTMLElement => a.root.querySelector<HTMLElement>(`[data-lock="${no}"]`)!;
    lock(2).click();
    expect([lock(2).getAttribute('aria-pressed'), document.activeElement]).toEqual(['true', lock(2)]);
    lock(2).click();
    expect(lock(2).getAttribute('aria-pressed')).toBe('false');
  });
  it('적은 토막에서 켠 장이 굳으면 그 토막은 칸에서 빠지고, 풀면 돌아와 다시 쓴다', async () => {
    const a = await open(model(300));
    a.root.querySelector<HTMLElement>('.nest .nest-more')!.click();
    for (const [f, v] of [['length', '600'], ['width', '520'], ['count', '1']] as const) a.type(`[data-nest="scrap-${f}-0-0"]`, v);
    await a.seat();
    const mine = (): [number, boolean][] => a.nest.boardsOf()!.sheets.flatMap((s) => (s.size[0] === 600 ? [[s.no, s.held] as [number, boolean]] : []));
    const typed = (): string[] => [...a.root.querySelectorAll<HTMLInputElement>('.nest-form:not(.bar-form) .nest-scrap-row input')].map((x) => x.value);
    const [[no]] = mine() as [[number, boolean]];
    const lock = (): void => a.root.querySelector<HTMLElement>(`[data-lock="${no}"]`)!.click();
    lock();
    await a.seat();
    expect([mine(), typed()]).toEqual([[[no, true]], []]);
    lock();
    await a.seat();
    expect([mine().map((x) => x[1]), typed()]).toEqual([[false], ['600', '520', '1']]);
  });
  it('각재도 원재마다 표시하고 굳힌다. 원재 길이를 고쳐도 굳은 원재는 그대로다', async () => {
    const a = await open(model(300));
    a.type('[data-bar="length"]', '1500');
    await a.seat('.bar-go');
    await a.shop.open();
    expect(a.texts('.shop-tab')).toEqual(['원판', '원재', '부품', '가구']);
    a.press('.shop-tab', 1);
    // 다리 둘씩 원재 둘, 가로대 하나씩 원재 둘
    expect([a.look(a.bars), a.texts('.shop-chip')]).toEqual([['1 1500×93.8: 탁-다리@0,0,700,93.8 탁-다리@704,0,700,93.8', '2 1500×93.8: 탁-다리@0,0,700,93.8 탁-다리@704,0,700,93.8', '3 1500×93.8: 탁-가로대@0,0,820,93.8', '4 1500×93.8: 탁-가로대@0,0,820,93.8'], ['12', '22', '31', '41']]);
    a.press('.shop-chip', 1);
    a.press('.shop-piece');
    a.press('.shop-close');
    a.show();
    a.type('[data-bar="length"]', '3600');
    await a.seat('.bar-go');
    expect([a.look(a.bars), a.tally(a.bars), a.bars.usage()!.lots.map((l) => l.buys)]).toEqual([['1 3600×225: 탁-다리@0,0,700,225 탁-다리@704,0,700,225', '2 굳음 1500×93.8: 탁-다리@0,0,700,93.8 탁-다리@704,0,700,93.8', '3 3600×225: 탁-가로대@0,0,820,225 탁-가로대@824,0,820,225'], [6, 1], [[[3600, 1], [1500, 1]], [[3600, 1]]]]);
    expect(a.texts('.bars .nest-held', a.root)).toEqual(['굳은 원재: 2번. 자르기 시작한 원재라 다시 셈해도 번호와 자리가 그대로이고, 나머지 각재만 새로 앉힙니다.']);
    const b = await open(model(300));
    expect([b.bars.restore(), b.look(b.bars)]).toEqual([true, a.look(a.bars)]);
    // 기억한 것을 되살리는 중에 누르면 그것까지 기다린다: 굳은 원재를 모른 채 셈하지 않는다
    let ready = (): void => {};
    const soon = new Promise<void>((r) => (ready = r));
    const w = await open(model(300), 1, localStorage, () => soon);
    w.root.querySelector<HTMLElement>('.bar-go')!.click();
    expect(w.bars.now()).toBeNull();
    ready();
    await vi.waitFor(() => expect(w.bars.now()).not.toBeNull(), { interval: 5 });
    expect(w.look(w.bars)).toEqual(a.look(a.bars));
    // 탁자가 없어진 판: 자른 다리의 자리와, 이어진 빈 데
    const c = await open(model(300, 800, false), 2);
    expect(c.furn.marked()!.laid!.bars!.find((x) => x.no === 2)!.spots.map((s) => s.gone).sort()).toEqual(['cut', 'free']);
    expect([rangeOf([1, 2, 3, 5, 7, 8], String), rangeOf([4], String)]).toEqual(['1~3, 5, 7~8', '4']);
  });
  it('새로 자를 부품만 골라 앉힌 배치도 다시 열면 그대로다. 앉히지 않기로 한 부품을 빠졌다고 하지 않는다', async () => {
    const a = await open(model(300));
    await enter(a);
    a.press('.shop-piece');
    const { laid, ...done } = a.furn.marked()!;
    // 굳지 않은 마지막 장의 부품은 앉히지 않기로 했다(더 뚫어 쓰기로 한 것 등)
    const out = laid!.sheets.pop()!.spots.map((x) => x.at);
    const reopen = async (l: typeof laid): Promise<App> => { a.furn.tick({ ...done, laid: l! }); return open(model(300)); };
    const b = await reopen({ ...laid!, out });
    expect([b.nest.restore(), b.look().length, b.nest.loose(), b.nest.record()!.out]).toEqual([true, laid!.sheets.length, 0, out]);
    // 적어 두지 않았으면 빠진 것이라 다시 앉혀야 한다
    const c = await reopen(laid);
    expect([c.nest.restore(), await c.nest.begin(), c.nest.loose(), c.look().length]).toEqual([false, true, 0, laid!.sheets.length + 1]);
    // 고른 것에 없던 부품의 표시를 풀면 다시 자를 것이다
    const now: Pieces = { rows: [{ no: 1, count: 3 }, { no: 2, count: 1 }], id: (r, k) => ({ at: `${r}/${k}`, path: '', own: '' }), unit: () => 0 };
    const picks = new Map([[0, [2]]]);
    const aim = (cuts: string[]): unknown => [...aimOf(picks, new Set(['1 0']), now, new Set(cuts), (r, k) => !r && k < 2)!];
    expect([aim(['0/0', '0/1']), aim(['0/1']), aimOf(null, new Set(), now, new Set(), () => true), [...outOf(picks, now, new Set(['0/0']), (r) => !r)]]).toEqual([[[0, [2]], [1, [0]]], [[0, [0, 2]], [1, [0]]], null, ['0/1']]);
  });
  it('다른 기기로 옮기면 배치도 함께 가고, 601차에 표시만 적은 파일은 그때 본 배치의 원판이 굳은 것이 된다', async () => {
    const a = await open(model(300));
    await enter(a);
    a.press('.shop-piece');
    const [was, text] = [a.look(), a.furn.workText()!];
    const old = structuredClone(a.furn.marked()!) as KeptDone;
    expect(text).not.toContain('선반');
    localStorage.clear();
    const b = await open(model(300));
    expect(await b.furn.takeWork(text)).toEqual({ read: 1, whole: true, other: false });
    b.nest.set(b.list);
    expect([b.nest.restore(), b.look()]).toEqual([true, was]);
    // 배치 없이 표시와 그 지문만
    localStorage.clear();
    const c = await open(model(300));
    const { laid: _, ...marks } = old;
    void _;
    c.furn.tick(marks);
    expect([marks.plan!.length, c.nest.restore()]).toEqual([8, false]);
    await c.nest.begin();
    expect([c.look(), c.furn.marked()!.laid!.sheets.length]).toEqual([was, was.length]);
    // 그때 본 배치가 아니면 어느 원판에서 잘랐는지 모르므로 굳히지 않는다
    c.furn.tick({ ...marks, plan: '00000000' });
    await c.nest.begin();
    expect(c.look().filter((s) => s.includes('굳음'))).toEqual([]);
  });
  it('저장할 자리가 모자라면 굳지 않은 원판부터 버리고, 그래도 모자라면 표시만 남긴다', async () => {
    let most = Infinity;
    const m = new Map<string, string>();
    const storage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { if (v.length > most) throw new Error('QuotaExceededError'); m.set(k, v); } } as unknown as Storage;
    const a = await open(model(300), 1, storage);
    await enter(a);
    a.press('.shop-piece');
    const kept = (): [number, number] | [number] => { const e = Object.values((JSON.parse([...m.values()][0]!) as { files: Record<string, { d: { l: unknown[]; n?: { s: unknown[] } } }> }).files)[0]!.d; return e.n ? [e.l.length, e.n.s.length] : [e.l.length]; };
    const full = [...m.values()][0]!.length;
    expect(kept()).toEqual([1, a.look().length]);
    // 다른 파일의 것까지 백만 자를 조금 넘으면 오래된 파일의 배치부터 버린다(비용 한 줄이 198자)
    const own = Object.keys((JSON.parse([...m.values()][0]!) as { files: object }).files)[0]!;
    const other = new Keep(Promise.resolve(new Uint8Array(32).fill(9).buffer), { id: 99, name: '큰.skp' }, storage);
    await other.open();
    const text = [...m.values()][0]!;
    other.put({ marks: [], costs: { own: [], more: Array.from({ length: Math.floor((1_000_000 - 0.6 * full) / 198) }, (_, i) => [`${i}`.padStart(190, '가'), ''] as const) } });
    const old = (JSON.parse([...m.values()][0]!) as { files: Record<string, { q?: unknown; d: Record<string, unknown> }> }).files[own]!;
    expect([old.q, old.d.n, (old.d.l as unknown[]).length]).toEqual([undefined, undefined, 1]);
    m.set([...m.keys()][0]!, text);
    most = full - 100;
    a.press('.shop-piece', 1);
    expect([kept(), a.furn.lost]).toEqual([[2, 1], true]);
    most = [...m.values()][0]!.length - 100;
    a.press('.shop-piece', 1);
    expect([kept(), a.furn.lost]).toEqual([[1], true]);
  });
  it.each(['en', 'de', 'ja', 'zh-CN'])('%s: 굳은 원판과 원재의 화면에 한국어가 남지 않는다', async (code) => {
    const back = location.pathname;
    let dispose: (() => void) | undefined;
    try {
      history.replaceState(null, '', `/opencad-skp/${code}/`);
      dispose = await installLocalization(document.body);
      const a = await open(model(300));
      a.bars.begin();
      await enter(a);
      const words = (x: HTMLElement): string => `${x.textContent} ${[...x.querySelectorAll('[aria-label]')].map((y) => y.getAttribute('aria-label')).join(' ')}`.replace(/[가나탁](-(옆판|밑판|윗판|뒤판|선반|다리|가로대))?(?![가-힣])/g, '').replace(/장\.skp/g, '');
      const clean = async (x: () => HTMLElement): Promise<void> => vi.waitFor(() => expect(words(x()).match(/[^.]{0,30}[가-힣]+/)?.[0]).toBe(undefined), { timeout: 1000, interval: 5 });
      const k = a.nest.boardsOf()!.sheets.findIndex((s) => s.pieces.some((p) => a.name(p.row) === '가-선반'));
      a.press('.shop-chip', k);
      a.press('.shop-piece', a.nest.boardsOf()!.sheets[k]!.pieces.findIndex((p) => a.name(p.row) !== '가-선반'));
      a.press('.shop-redo');
      await clean(a.box);
      a.press('.shop-tab', 1);
      a.press('.shop-piece');
      await clean(a.box);
      // 선반과 탁자의 다리 하나가 빠진 판
      const b = await open(model(undefined), 2);
      await b.bars.begin();
      await enter(b);
      await clean(b.box);
      b.press('.shop-close');
      b.show();
      b.root.querySelectorAll('.plate-piece').forEach((x) => x.remove());
      await clean(() => b.root);
      expect(b.root.querySelectorAll('.nest-held, .nest-holes').length).toBeGreaterThan(1);
    } finally {
      dispose?.();
      history.replaceState(null, '', back);
    }
  });
});

describe('602차: 적는 꼴과 두 기기', () => {
  const sheet = (no: number, at: string[], hand?: 'on' | 'off'): LaidSheet => ({ no, lot: '0123abcd', thick: 18, board: { length: 2440, width: 1220, kerf: 4, trim: 10 }, spots: at.map((s, i) => ({ no: 3, at: s, path: '', own: '', unit: 1, x: 10 + 604 * i, y: 10, dx: 600, dy: 300, ...(i ? { turned: true as const } : { over: true as const }) })), cuts: [[10, 310, 2430, 310]], rest: [[10, 314, 2420, 896]], ...(hand ? { hand } : {}) });
  it('적은 배치를 그대로 읽고, 읽지 못한 장은 버린다', () => {
    const full: LaidSheet = { ...sheet(4, ['7', '8/0/12'], 'off'), scrap: { length: 700, width: 400, tape: 1, room: [20, 0, 600, 400] }, from: { no: 7, unit: 2, burnt: true } };
    const bar: LaidSheet = { ...sheet(1, ['9'], 'on'), cuts: [], rest: [] };
    bar.spots.push({ ...bar.spots[0]!, at: '', x: 700, gone: 'bad' }, { ...bar.spots[0]!, at: '10', x: 1400, ends: [[{ to: 0, by: 40 }], []] });
    const laid = { sheets: [sheet(1, ['5']), full], bars: [bar], out: ['12', '13/0/4'], barsOut: ['14'] };
    const text = JSON.stringify(packLaid(laid));
    expect(readLaid(JSON.parse(text))).toEqual(laid);
    const edit = (f: (x: { s: unknown[][]; b?: unknown }) => void): ReturnType<typeof readLaid> => { const x = JSON.parse(text) as { s: unknown[][]; b?: unknown }; f(x); return readLaid(x); };
    // 번호가 겹친 장, 자리가 수가 아닌 장, 자르는 줄의 수가 모자란 장
    expect([(x: { s: unknown[][] }) => { x.s[1]![0] = 1; }, (x: { s: unknown[][] }) => { (x.s[1]![5] as unknown[][])[0]![1] = 'x'; }, (x: { s: unknown[][] }) => { (x.s[1]![6] as unknown[]).pop(); }].map((f) => edit(f)!.sheets.map((s) => s.no))).toEqual([[1], [1], [1]]);
    expect([readLaid(null), readLaid({ s: [[]] })]).toEqual([null, null]);
  });
  it('재단 크기가 달라지면 자르지 않은 부품은 자리를 비우고, 이미 자른 것과 숨긴 것의 자리는 그대로다. 잘못 자른 것은 다시 자를 것으로 센다', () => {
    const now: Pieces = { rows: [{ no: 3, count: 4 }], id: (_, k) => ({ at: `${k + 1}`, path: '', own: '' }), unit: () => 1 };
    const x = sheet(1, ['1', '2', '9']);
    x.spots.push({ ...x.spots[0]!, at: '4', gone: 'bad' });
    const { list: [got], taken, again } = seatLaid([x, sheet(2, ['1', '3'])], now, new Set(['1']), (_, s) => s.at === '3');
    expect([got!.pieces.map((p) => p.nth), got!.free.map((s) => [s.at, s.turned]), got!.used.map((s) => [s.at, s.gone]), got!.moved, [...taken], [...again]]).toEqual([[0], [['', true]], [['9', undefined], ['4', 'bad']], true, ['0 0', '0 2'], ['0 3']]);
  });
  it('두 기기의 굳은 장을 더한다. 부품이 겹치면 이 기기의 것, 번호만 겹치면 다음 번호', () => {
    const cuts = cutKeys({ list: [{ no: 3, mask: 1, at: '1', path: '', own: '', unit: 1 }, { no: 3, mask: 1, at: '2', path: '', own: '', unit: 1 }] });
    const [a, b] = [sheet(1, ['1']), sheet(2, ['2', '3'])];
    expect([isHeld(a, cuts), isHeld(sheet(1, ['1'], 'off'), cuts), isHeld(sheet(1, ['3']), cuts), isHeld(sheet(1, ['3'], 'on'), cuts)]).toEqual([true, false, false, true]);
    const nos = (x: ReturnType<typeof mergeLaid>): unknown => [x.laid?.sheets.map((s) => `${s.no}:${s.spots.map((p) => p.at).join()}`), x.other];
    // 같은 배치를 둘이 나눠 잘랐다 · 굳지 않은 장은 저쪽의 굳은 장에 자리를 내준다
    expect(nos(mergeLaid({ sheets: [a, b] }, { sheets: [a, b] }, cuts))).toEqual([['1:1', '2:2,3'], false]);
    expect(nos(mergeLaid({ sheets: [a, sheet(2, ['3']), sheet(3, ['4'])] }, { sheets: [b] }, cuts))).toEqual([['1:1', '3:4', '2:2,3'], false]);
    // 다른 배치
    expect(nos(mergeLaid({ sheets: [a] }, { sheets: [sheet(1, ['2'])] }, cuts))).toEqual([['1:1', '2:2'], true]);
    expect(nos(mergeLaid({ sheets: [a] }, { sheets: [sheet(5, ['1', '2'])] }, cuts))).toEqual([['1:1'], true]);
    expect([nos(mergeLaid(undefined, { sheets: [a] }, cuts)), nos(mergeLaid({ sheets: [sheet(9, ['4'])] }, { sheets: [a] }, cuts))]).toEqual([[['1:1'], false], [['1:1'], false]]);
  });
});
