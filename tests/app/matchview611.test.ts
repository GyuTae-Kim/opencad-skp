// @vitest-environment jsdom
/**
 * 611차: 「나란한 문짝의 무늬 잇기」의 화면(src/app/matchview.ts · matchjob.ts)과 원판 배치(nestview.ts) — 지은 부엌을 SKP로 적고 읽어, 권하는 것을 묶고, 앉히고, 배치도 · CSV · DXF · 이름표에 묶음과 차례를 적는다.
 * 자리의 셈은 tests/match611.test.ts, 앱의 단추에서 여는 것은 tests/app/apart589.test.ts. 답은 지은 자리에서 바로 낸다
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDoc, type SkpDoc } from '../../src/app/doc';
import { resetEdges, saveThick } from '../../src/app/edgestore';
import { EdgeView } from '../../src/app/edgeview';
import { FurnView } from '../../src/app/furnview';
import { installLocalization } from '../../src/app/i18n';
import { Keep } from '../../src/app/keep';
import { session } from '../../src/app/keepkey';
import { type Board, offers } from '../../src/app/matchjob';
import { MatchView } from '../../src/app/matchview';
import { nestCsv, NestView } from '../../src/app/nestview';
import { jobOf, poolFile, poolList, readPool } from '../../src/app/pool';
import type { MeshResult, PlateList } from '../../src/app/protocol';
import { keyOf } from '../../src/app/shopmarks';
import { nestDxfSteps } from '../../src/convert/nestdxf';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { circle, holed, type Sink } from '../barents';
import { carved } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';

const G = (k: number): Uint8Array => Uint8Array.from({ length: 16 }, (_, i) => (Math.imul(k + 1, 0x9e3779b1 + i * 40503) >>> 13) & 255);
/** 803 폭의 장에 400 × 699 문 둘(틈 3 — 오른쪽 문은 왼쪽 문을 반 바퀴 돌린 같은 부품), 그 옆 장에 600 × 231 서랍 앞판 셋. 온 모형은 30° 돌아 있다 */
function kitchen(drawers: readonly (readonly [w: number, h: number, x: number, z: number, ahead?: number])[] = [0, 234, 468].map((z) => [600, 231, 0, z] as const)): Uint8Array {
  const defs: NonNullable<Model['defs']> = [];
  const [c, s] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)];
  const at = (m: number[], [x, y, z]: V): number[] => [...m, x / 25.4, y / 25.4, z / 25.4, 1];
  let g = 1;
  const put = (name: string, ents: Ents, m: number[], p: V): NonNullable<Ents['insts']>[number] => ({ kind: 'component', def: defs.push({ name, kind: 'component', ents }) - 1, m: at(m, p), guid: G(g++) });
  const box = (name: string, size: V, p: V): NonNullable<Ents['insts']>[number] => put(name, carved(size, []), [1, 0, 0, 0, 1, 0, 0, 0, 1], p);
  /** 앞판: 도면의 가로가 오른쪽, 세로가 위. 엣지는 네 변 모두 */
  const front = (name: string, w: number, h: number, x: number, z: number, sinks: Sink[] = [], ahead = 0): NonNullable<Ents['insts']>[number] => {
    const e = holed([w, h, 18], sinks);
    e.faces!.forEach((f, i) => { f.mat = f.back = i > 1 && i < 6 ? 1 : 0; });
    return put(name, e, [1, 0, 0, 0, 0, -1, 0, 1, 0], [x, -2 - ahead, z]);
  };
  const cups = (x: number): Sink[] => [100, 599].map((y): Sink => ({ on: 'z-', ring: circle(x, y, 17.5), depth: 12, arc: true, soft: true }));
  const body = (x: number, W: number): NonNullable<Ents['insts']> => [box('옆판', [18, 500, 699], [x, 0, 0]), box('옆판', [18, 500, 699], [x + W - 18, 0, 0]), box('밑판', [W - 36, 500, 18], [x + 18, 0, 0]), box('윗판', [W - 36, 500, 18], [x + 18, 0, 681])];
  const unit = (name: string, insts: NonNullable<Ents['insts']>): NonNullable<Ents['insts']>[number] => ({ kind: 'group', def: defs.push({ name, kind: 'group', ents: { insts } }) - 1, m: at([1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0]), guid: G(g++) });
  const insts = [unit('문 달린 장', [...body(0, 803), front('문', 400, 699, 0, 0, cups(22)), front('문', 400, 699, 403, 0, cups(378))]), unit('서랍장', [...body(806, 600), ...drawers.map(([w, h, x, z, ahead]) => front('서랍 앞판', w, h, 806 + x, z, [], ahead))])];
  const all = { kind: 'group' as const, def: defs.push({ name: '부엌', kind: 'group', ents: { insts } }) - 1, m: at([c, -s, 0, s, c, 0, 0, 0, 1], [400, 900, 0]), guid: G(g++) };
  return vffOf({ materials: [{ name: '오크', rgb: [190, 140, 90] }, { name: '테이프', rgb: [90, 60, 30] }], defs, root: { insts: [all] }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] });
}
let out: MeshResult;
let doc: SkpDoc;
let ids = 0;
const load = (bytes: Uint8Array): void => {
  const scene = skpToScene(bytes, { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  out = sceneToPlates(scene, 'a.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
  doc = createDoc('a.skp', 1, { scene } as never);
};
beforeAll(() => load(kitchen()));
let nest: NestView;
let match: MatchView | null;
let furn: FurnView;
let edges: EdgeView;
const root = (): HTMLElement => document.body.querySelector<HTMLElement>('.root')!;
const $ = <E extends HTMLElement = HTMLElement>(q: string): E => { const x = document.querySelector<E>(q); if (!x) throw new Error(`없음 ${q}`); return x; };
const texts = (q: string): string[] => [...document.querySelectorAll(q)].map((x) => x.textContent!.replaceAll('\u00a0', ' '));
const click = (id: string): void => $(`[data-match="${id}"]`).click();
const choose = (q: string, v: string, type = 'change'): void => { const x = $<HTMLInputElement>(q); x.value = v; x.dispatchEvent(new Event(type, { bubbles: true })); };
const whys = (): string[] => texts('.match-why');
const seat = async (): Promise<void> => { const was = $('.nest-form'); was.dispatchEvent(new Event('submit', { cancelable: true })); await vi.waitFor(() => { if ($('.nest-form') === was || document.querySelector('.nest-stop')) throw new Error('앉히는 중'); }, { interval: 1 }); };
/** 파일을 연 것과 같다. 칸은 펴지 않은 채다 */
async function open(print = 1): Promise<void> {
  const list = out.plates as PlateList;
  const d = Object.assign(Object.create(doc) as SkpDoc, { id: ++ids });
  document.body.replaceChildren(Object.assign(document.createElement('div'), { className: 'root' }));
  match = null;
  edges = new EdgeView(d);
  edges.set(list, out.shapes);
  furn = new FurnView({ changed: () => match?.regroup(), show() {}, light() {}, faced: () => match?.regroup() }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(print).buffer), d));
  furn.set(list, out.prints ?? null);
  await furn.ready();
  const show = (): void => { root().replaceChildren(); nest.render(root()); };
  const want = (): void => { match = new MatchView({ show, goods: () => Promise.resolve(null), changed() {}, layAt: (row, nth) => out.lays![row]?.[nth] ?? null }, d, furn, nest); match.set(list); show(); };
  nest = new NestView({ show, track() {}, owners: () => furn, match: () => match, wantMatch: want }, d, edges);
  nest.set(list, out.shapes, out.prints ?? null);
  show();
  $<HTMLDetailsElement>('.nest-match').open = true;
  $('.nest-match').dispatchEvent(new Event('toggle'));
  await vi.waitFor(() => $('[data-match="head"]'), { interval: 1 });
}
beforeEach(() => { localStorage.clear(); resetEdges(); });
afterEach(() => { vi.restoreAllMocks(); document.body.replaceChildren(); });

describe('611차: 나란한 문짝의 무늬 잇기', () => {
  it('저절로 묶지 않고 권한다. 묶으면 두 문이 한 원판에 놓인 차례대로 붙고, 반 바퀴 돌아 단 문은 원판에서도 돌아 있다', async () => {
    saveThick(localStorage, '테이프', 1);
    await open();
    expect([texts('[data-match="head"]'), texts('.match-offer .match-name'), texts('.nest-match > summary')]).toEqual([['이을 만한 것 2묶음'], ['부품 번호 4, 4 · 가구 1', '부품 번호 5, 5, 5 · 가구 2'], ['나란한 문짝의 무늬 잇기']]);
    await seat();
    expect(document.querySelector('.nest-run, .nest-match-cost')).toBeNull();
    click('offer-0');
    expect([texts('.nest-match > summary'), texts('.match-name b'), texts('.match-joints li'), texts('.nest-match-stale'), (document.activeElement as HTMLElement).dataset.match]).toEqual([
      ['나란한 문짝의 무늬 잇기 · 묶음 1개'], ['1', '2'], ['1–2: 틈 3 mm · 엣지 2 mm · 원판에서 5 mm 띄움 · 어긋남 없음'], ['무늬를 이을 묶음을 고쳤습니다. 「배치하기」를 누르면 새로 앉힙니다.'], 'grain-0',
    ]);
    await seat();
    const plan = nest.now()!;
    const two = plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces)).filter((p) => p.match);
    // 재단 크기 697 × 398, 재단한 끝 사이 5. 왼쪽 문이 위다. 둘은 서로 반 바퀴 돌아 있다
    expect([two.map((p) => [p.match!.k, p.dx, p.dy, Math.round(p.y - two[1]!.y)]), two[0]!.match!.half !== two[1]!.match!.half]).toEqual([[[1, 697, 398, 403], [2, 697, 398, 0]], true]);
    expect([texts('.nest-run'), texts('.nest-match-cost'), texts('.nest-match-stale')]).toEqual([['무늬 A: 1/2 → 4번, 2/2 → 4번'], ['무늬를 이어도 새 원판은 늘지 않습니다.'], []]);
    // 컵은 앞에서 보아 저마다 바깥쪽(22 mm)에 있다: 원판에서는 왼쪽 문의 위 변, 오른쪽 문의 아래 변 곁
    const rows = (nest as unknown as { rows: PlateList['rows'] }).rows;
    const run = <T,>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
    const dxf = run(nestDxfSteps({ ...plan, groups: plan.groups.flatMap((g) => { const sheets = g.sheets.filter((s) => s.pieces.some((p) => p.match)); return sheets.length ? [{ ...g, sheets }] : []; }), sheets: 1 }, edges.pieces(), rows.map((r) => r.size), 'mm', { names: rows.map(() => '문'), sheet: () => '', match: (p) => (p.match ? `무늬 A ${p.match.k}/2` : '') }));
    // 0 다음이 CIRCLE인 항목의 도면층(8)과 가운데의 y(20)
    const codes = dxf.split(/\r?\n/).flatMap((v, i, l) => (i % 2 ? [] : [[v.trim(), l[i + 1] ?? ''] as const]));
    const circles = codes.flatMap(([c, v], i) => { if (c !== '0' || v !== 'CIRCLE') return []; const own = (code: string): string => codes.slice(i).find(([x]) => x === code)![1]; return [[own('8'), Number(own('20'))] as const]; }).sort((a, b) => b[1] - a[1]);
    const low = circles.at(-1)![1];
    expect([circles.map(([layer, y]) => [layer, Math.round(10 * (y - low)) / 10]), dxf.replace(/\\U\+([0-9A-F]{4})/g, (_, x: string) => String.fromCharCode(parseInt(x, 16))).includes('4. 문 · 무늬 A 1/2')]).toEqual([[['BACK_12', 759], ['BACK_12', 759], ['BACK_12', 0], ['BACK_12', 0]], true]);
    const csv = nestCsv(plan, rows, doc.units, 'ko').split('\r\n').filter((l) => l.includes('무늬 A'));
    expect([csv.length, csv.filter((l) => l.includes('반 바퀴 돌림')).length]).toEqual([2, 1]);
    const tag = nest.matchOf();
    // 같은 번호끼리 바꿔도 된다는 말은 무늬를 이은 것을 뺀다
    expect(texts('.nest-out .hint, .nest .hint').filter((x) => x.includes('서로 바꿔도')).map((x) => x.includes('무늬를 이은 것이 아니면'))).toEqual([true]);
    expect([0, 1].map((nth) => tag(3, nth)).sort()).toEqual(['무늬 A 1/2', '무늬 A 2/2']);
    expect(nest.boardsOf()!.sheets.flatMap((s) => s.pieces.flatMap((p) => (p.tag ? [[p.tag, tag(p.row, p.nth)]] : [])))).toEqual([['무늬 A 1/2', '무늬 A 1/2'], ['무늬 A 2/2', '무늬 A 2/2']]);
  });
  it('못 묶는 까닭을 번호와 함께 말하고, 결을 고르거나 한 줄로 세우면 앉힌다. 차례를 바꾸면 놓인 대로라고 하지 않는다', async () => {
    await open();
    choose('[data-nest="width"]', '1500', 'input');
    click('offer-0');
    const add = (no: string): void => { $<HTMLInputElement>('[data-match="add-0"]').value = no; click('plus-0'); };
    for (const [no, said] of [['99', '부품 목록에 없는 번호입니다.'], ['1', '1번: 앞을 보는 판이 아닙니다. 가구의 앞이 잘못 정해졌으면 「치수 도면」에서 그 가구를 고르고 「앞으로 볼 쪽」을 바꾸세요.'], ['4', '4번: 이미 이 묶음에 있습니다.']] as const) {
      add(no);
      expect([$('#match-error-0').textContent, (document.activeElement as HTMLElement).dataset.match]).toEqual([said, 'add-0']);
    }
    // 가장 가까운 서랍이 더해지고, 결이 어긋난 것을 묻는다
    add('5 (2/3)');
    expect([texts('.match-list .match-name').length, whys()]).toEqual([3, ['결이 어긋납니다. 결이 위아래인 부품: 4 · 옆인 부품: 5. 「무늬의 결」에서 함께 자를 쪽을 고르세요.']]);
    expect(match!.asks()).toEqual([]);
    choose('[data-match="grain-0"]', 'v');
    expect([whys(), match!.asks()[0]!.pieces.length]).toEqual([[], 3]);
    await seat();
    expect(nest.now()!.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces)).filter((p) => p.match).map((p) => [p.match!.k, p.turned])).toEqual([[1, false], [2, false], [3, true]]);
    click('drop-0-2');
    click('down-0-0');
    expect([$<HTMLSelectElement>('[data-match="line-0"]').value, $<HTMLInputElement>('[data-match="gap-0"]').value, texts('.matches > .cmp-status')[0]]).toEqual(['h', '3', '차례를 바꿔, 놓인 대로가 아니라 이 차례대로 한 줄로 세운 것으로 셈합니다.']);
    choose('[data-match="gap-0"]', '1');
    expect(texts('.match-joints li')).toEqual(['1–2: 틈 1 mm · 원판에서 4 mm 띄움 · 어긋남 3 mm']);
    choose('[data-match="gap-0"]', '-1');
    expect([$('#match-error-0').textContent, $<HTMLInputElement>('[data-match="gap-0"]').value, ...['gap-0', 'add-0'].map((x) => $(`[data-match="${x}"]`).getAttribute('aria-describedby'))]).toEqual(['사이는 0이거나 0보다 큰 길이로 넣으세요.', '-1', 'match-error-0', null]);
    choose('[data-match="join-0"]', 'kerf');
    choose('[data-match="gap-0"]', '9');
    expect(texts('.match-joints li')).toEqual(['1–2: 틈 9 mm · 원판에서 4 mm 띄움 · 어긋남 5 mm']);
    click('free-0');
    expect([texts('[data-match="head"]'), document.querySelector('.match-group')]).toEqual([['이을 만한 것 2묶음'], null]);
    // 치수 도면에서 가구 1의 앞을 오른쪽으로 바꾸면 그 문짝은 앞을 보지 않는다
    furn.face(furn.units[0]!, 1);
    await vi.waitFor(() => expect(texts('[data-match="head"]')).toEqual(['이을 만한 것 1묶음']), { interval: 1 });
  });
  it('한 장에 들지 않으면 앉히지 않고 나눌 데마다 새 원판의 수를 적어 묻는다. 묶은 것은 다시 열어도 그대로이고, 지우면 없다', async () => {
    await open();
    click('offer-1');
    // 서랍 앞판 셋은 결이 옆이라 폭으로 쌓인다: 699. 원판의 쓸 폭은 480
    choose('[data-nest="width"]', '500', 'input');
    choose('[data-nest="length"]', '1300', 'input');
    $('.nest-form').dispatchEvent(new Event('submit', { cancelable: true }));
    await vi.waitFor(() => { if (!document.querySelector('ul.match-list li:nth-child(2) .match-name')?.textContent?.includes('새 원판')) throw new Error('셈하는 중'); }, { interval: 1 });
    expect([nest.now(), whys(), texts('ul.match-list .match-name')]).toEqual([null, ['한 장에 들지 않습니다. 묶음의 크기: 600 × 701 mm · 원판의 쓸 수 있는 자리: 1280 × 480 mm'], ['1 | 2, 3 · 위아래로 나뉨 · 새 원판 3장(묶지 않을 때와 같음)', '1, 2 | 3 · 위아래로 나뉨 · 새 원판 3장(묶지 않을 때와 같음)']]);
    click('cut-0-1');
    await seat();
    expect([nest.now()!.sheets, texts('.match-group legend'), texts('.nest-run')]).toEqual([3, ['무늬 A · 부품 2개'], ['무늬 A: 1/2 → 5번, 2/2 → 5번']]);
    await vi.waitFor(() => expect(JSON.stringify({ ...localStorage })).toContain('\\"j\\":'), { interval: 1 });
    await open();
    expect([texts('.match-group legend'), furn.kept!.match!.length]).toEqual([['무늬 A · 부품 2개'], 1]);
    // 내용이 다른 파일: 앞 판의 것을 GUID로 잇는다
    await open(2);
    expect(texts('.match-group legend')).toEqual(['무늬 A · 부품 2개']);
    click('free-0');
    await vi.waitFor(() => expect(furn.kept?.match).toEqual([]), { interval: 1 });
    // 저장한 글에서도 없어지고 앞 판의 것을 다시 이어받지 않는다: 창을 닫았다 다시 연 것처럼 저장한 글만 읽는다
    session.clear();
    await open(2);
    expect(document.querySelector('.match-group')).toBeNull();
  });
  it('자르기 시작한 원판에 든 짝은 그대로 두고 나머지끼리 잇는다고 말한다. 적어 둔 배치에도 묶음과 차례가 남고, 모은 현장에서도 잇는다', async () => {
    await open();
    click('offer-1');
    await seat();
    const { sheets } = nest.boardsOf()!;
    const [one] = sheets.flatMap((s) => s.pieces.filter((p) => p.tag === '무늬 A 2/3'));
    const id = furn.pieces().id(one!.row, one!.nth);
    const laid = nest.record()!;
    const cut = { list: [{ no: 5, mask: 1 as const, unit: 2, ...id }] };
    furn.tick({ ...cut, laid });
    const fresh = (): void => nest.set(out.plates as PlateList, out.shapes, out.prints ?? null);
    const tags = (): string[] => nest.boardsOf()!.sheets.flatMap((s) => s.pieces.flatMap((p) => p.tag ?? []));
    fresh();
    expect([nest.restore(), tags()]).toEqual([true, ['무늬 A 1/3', '무늬 A 2/3', '무늬 A 3/3']]);
    // 가운데 것만 다른 원판에서 잘랐다: 나머지 둘을 잇되 부르던 차례 그대로다
    furn.tick({ ...cut, laid: { sheets: laid.sheets.flatMap((s) => { const spots = s.spots.filter((p) => p.match?.k === 2); return spots.length ? [{ ...s, spots }] : []; }) } });
    fresh();
    choose('[data-match="join-0"]', 'kerf');
    expect(whys()).toEqual(['이미 자르기 시작한 원판에 든 것이 있습니다: 2째. 그것과는 무늬가 이어지지 않고, 나머지끼리만 잇습니다.']);
    await seat();
    expect(nest.boardsOf()!.sheets.map((s) => s.pieces.flatMap((p) => p.tag ?? [])).filter((x) => x.length)).toEqual([['무늬 A 2/3'], ['무늬 A 1/3', '무늬 A 3/3']]);
    await open(3);
    // 앞의 파일과 GUID가 이어져 그 묶음을 이어받는다
    click('free-0');
    click('offer-0');
    const list = out.plates as PlateList;
    const job = { ...jobOf({ key: 'a'.repeat(64), file: 'a.skp', list, shapes: out.shapes!, edges, pieces: furn.pieces(), done: null, works: () => false, turn: () => undefined, owner: (row, nth) => furn.owner(row, nth), units: [], sums: () => [], goods: [], match: match!.asks() }), id: 1, sets: 2 };
    const pool = { jobs: [job], next: 2, same: new Map(), done: { list: [] }, gone: [], letters: 'ko' as const };
    expect(readPool(poolFile(pool))).toEqual({ pool });
    const got = poolList(pool, 'mm');
    expect(got.match.map((x) => [x.name, x.pieces.map((p) => got.at[p.row]!.own[p.nth])])).toEqual([['가·A·1', [[0, 0], [1, 0]]], ['가·A·2', [[0, 1], [1, 1]]]]);
    expect(new Set(got.match.flatMap((x) => x.pieces.map((p) => keyOf(p.row, p.nth)))).size).toBe(4);
    const broken = readPool(poolFile(pool).replace('"way":1', '"way":7')) as { pool: typeof pool };
    expect(broken.pool.jobs[0]!.match).toBeUndefined();
  });
  it('틈 없이 쌓인 앞판에 120 mm보다 좁은 것이 있어도 저마다 앞판으로 권한다. 울거미로 짠 문의 살은 권하지 않는다(614차 검토)', async () => {
    const was = [out, doc] as const;
    // 가장 위가 100 mm: 전에는 그것과 닿은 299 mm가 한 문짝으로 묶여 셋을 잇지 못했다
    load(kitchen([[600, 300, 0, 0], [600, 299, 0, 300], [600, 100, 0, 599]]));
    await open();
    const offers = (): string[] => texts('.match-offer .match-name').map((x) => `${x.split('·')[0]!.split(',').length}장`);
    expect(offers()).toEqual(['2장', '3장']);
    // 앞면이 3.5 mm 어긋난 두 줄이 틈 없이 닿았다: 전에는 옆의 것과 한 문짝으로 묶여 넷 다 빠졌다(615차 검토). 왼쪽 줄은 옆 장의 두 문과 한 면이다
    load(kitchen([[300, 350, 0, 0], [300, 349, 0, 350], [300, 350, 300, 0, 3.5], [300, 349, 300, 350, 3.5]]));
    await open();
    expect(offers()).toEqual(['4장', '2장']);
    load(kitchen([[70, 699, 0, 0], [70, 699, 530, 0], [460, 70, 70, 0], [460, 70, 70, 629], [460, 559, 70, 70]]));
    await open();
    expect(offers()).toEqual(['2장']);
    [out, doc] = was;
  });
  it('623차: 꼭 절반만 마주한 이웃은 좌표의 끝자리가 조금 모자라도 권하고, 절반에서 0.1 mm 모자라면 권하지 않는다', () => {
    const board = (id: string, x: number, z: number): Board => ({ id, row: 0, nth: 0, unit: null, front: true, plane: 0, piece: { seen: true } as Board['piece'], rect: [x, z, x + 300, z + 480] });
    const desk = { rows: [{ mats: ['오크'] }], lot: () => 'a', turn: () => undefined, free: () => false, cross: () => false } as unknown as Parameters<typeof offers>[1];
    const at = (z: number): number[] => offers([board('a', 0, 0), board('b', 300, z)], desk, new Set()).map((l) => l.length);
    expect([at(240), at(240 + 1e-9), at(240.1)]).toEqual([[2], [2], []]);
  });
  it('네 언어의 화면에 한국어가 남지 않는다', async () => {
    const was = location.pathname + location.search;
    const bare = (x: string): string => x.replace(/문 달린 장|서랍장|서랍 앞판|옆판|밑판|윗판|문|오크|테이프|한국어/g, '');
    const korean: string[] = [];
    try {
      for (const lang of ['en', 'de', 'ja', 'zh-CN'] as const) {
        history.replaceState(null, '', `/opencad-skp/${lang}/`);
        const dispose = await installLocalization(document.body);
        localStorage.clear();
        await open();
        click('offer-0');
        $<HTMLInputElement>('[data-match="add-0"]').value = '5';
        click('plus-0');
        await vi.waitFor(() => expect(bare(root().textContent!)).not.toMatch(/[가-힣]/), { interval: 2, timeout: 1_500 }).catch(() => korean.push(`${lang} 까닭: ${bare(root().textContent!).match(/[^.·:]*[가-힣][^.·:]*/g)!.slice(0, 5).join(' | ')}`));
        choose('[data-match="grain-0"]', 'v');
        choose('[data-nest="width"]', '1000', 'input');
        await seat().catch(() => undefined);
        choose('[data-nest="width"]', '1500', 'input');
        await seat();
        await vi.waitFor(() => expect(bare(root().textContent!)).not.toMatch(/[가-힣]/), { interval: 2, timeout: 1_500 }).catch(() => korean.push(`${lang}: ${bare(root().textContent!).match(/[^.·:]*[가-힣][^.·:]*/g)!.slice(0, 5).join(' | ')}`));
        dispose();
      }
    } finally {
      history.replaceState(null, '', was);
    }
    expect(korean).toEqual([]);
  });
});
