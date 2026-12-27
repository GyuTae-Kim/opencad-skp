/**
 * 601차: 작업장의 표시의 셈(src/app/shopmarks.ts)과, 고친 파일 · 다른 기기로 잇는 것(furnview.ts · keep.ts). 답은 지은 표에서 바로 낸다. 무작위 모형과 견준 것은 README가 말한다. 화면은 tests/app/shopview601.test.ts
 */
import { describe, expect, it, vi } from 'vitest';
import { createDoc } from '../../src/app/doc';
import { FurnView } from '../../src/app/furnview';
import { Keep } from '../../src/app/keep';
import { noOf } from '../../src/app/partno';
import type { PlateList } from '../../src/app/protocol';
import { recutPicks } from '../../src/app/recut';
import { carryMarks, cleared, did, type DonePiece, type KeptDone, keyOf, leftOf, marked, nextOf, packDone, type Pieces, readDone, readMarks, stamped, writeMarks } from '../../src/app/shopmarks';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { cabinet, type Group, type Placed, suites } from '../suites';

const store = (): Storage & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage & { m: Map<string, string> };
};
let docs = 0;
/** 파일을 연다. n: 내용의 지문, but: 숨겨서 목록에 없는 장(이름의 머리) */
const open = async (placed: readonly Placed[], n: number, storage: Storage, but = '') => {
  const scene = skpToScene(suites(placed), { name: '주방.skp', outline: true, extras: true, smooth: true, fine: true });
  const got = sceneToPlates(scene, '주방.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
  const full = got.plates as PlateList;
  const of = (r: PlateList['rows'][number], i: number): string => r.names[r.who?.[i] ?? 0]!.split('-')[0]!;
  const stay = full.rows.map((r) => r.nodes.flatMap((_, i) => (but && of(r, i) === but ? [] : [i])));
  const rows = full.rows.flatMap((r, k) => (stay[k]!.length ? [{ ...r, nodes: stay[k]!.map((i) => r.nodes[i]!), who: stay[k]!.map((i) => r.who?.[i] ?? 0), count: stay[k]!.length }] : []));
  const list: PlateList = { ...full, rows };
  const prints = { ...got.prints!, rows: got.prints!.rows.filter((_, k) => stay[k]!.length) };
  const d = Object.assign(createDoc('주방.skp', 1, { scene } as never), { id: ++docs });
  const v = new FurnView({ changed() {}, show() {}, light() {}, number: (nos) => list.rows.forEach((r, i) => { delete r.no; if (nos) r.no = nos[i]!; }) }, d, new Keep(Promise.resolve(new Uint8Array(32).fill(n).buffer), d, storage));
  v.set(list, prints);
  expect(await v.ready()).toBe(true);
  /** 「장의 이름-판의 이름」인 것의 자리들 */
  const at = (name: string): string[] => list.rows.flatMap((r, row) => r.nodes.flatMap((_, k) => (r.names[r.who?.[k] ?? 0] === name ? [keyOf(row, k)] : [])));
  const says = (): string[] => [...readMarks(v.marked() ?? { list: [] }, v.pieces()).of].map(([key, m]) => { const [row, k] = key.split(' ').map(Number) as [number, number]; const r = list.rows[row]!; return `${r.names[r.who?.[k] ?? 0]} ${m}`; }).sort();
  /** 이름으로 표시한다 */
  const mark = (name: string, m: number, n = 1): void => {
    const now = v.pieces();
    const { of, rest } = readMarks(v.marked() ?? { list: [] }, now);
    at(name).slice(0, n).forEach((key) => of.set(key, m));
    v.tick({ ...(v.marked() ?? {}), list: writeMarks({ of, rest }, now) });
  };
  const no = (name: string): number => noOf(list.rows, Number(at(name)[0]!.split(' ')[0]));
  return { v, list, says, mark, no };
};
const I = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const group = (name: string, W: number, shelf?: number): Group => ({ name, boards: cabinet(name, W, 720, shelf) });
/** 판마다도 GUID가 있는 장 */
const own = (g: Group, from: number): Group => ({ name: g.name, kids: g.boards!.map((b, i): Placed => [b, b[1], I, from + i]) });
const [A, B, C] = [group('A', 600), group('B', 800, 300), group('C', 500)];
const row: Placed[] = [[A, [0, 0, 0], I, 1], [B, [600, 0, 0], I, 2], [C, [1400, 0, 0], I, 3]];
const lost = (d: KeptDone | null): string[] => (d?.lost ?? []).map((x) => `${x.no} ${x.why} ${x.size.join('×')} ${x.n.join('/')}`);

describe('601차: 작업장의 표시', () => {
  it('뒤의 단계를 표시하면 앞의 단계도 한 것이고, 다시 누르면 누르기 전으로 돌아간다. 남은 수에서 가공할 것이 없는 부품은 가공에 세지 않는다', () => {
    expect([did(marked(0, 3), 1), did(marked(0, 3), 2), did(marked(0, 1), 2)]).toEqual([true, true, false]);
    // 잘랐음 → 조립함 → 풀기 = 잘랐음. 자르지 않았다고 풀면 모두 풀린다
    expect([cleared(marked(marked(0, 1), 3), 3), cleared(marked(0, 3), 3), cleared(marked(marked(0, 1), 3), 1)]).toEqual([1, 0, 0]);
    const of = new Map([['0 0', 1], ['0 1', 4], ['1 0', 2]]);
    expect(leftOf(of, [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]], (r) => r === 0)).toEqual([[2, 5], [2, 3], [4, 5]]);
    // 다음에 표시할 것은 앞 단계까지 한 것부터, 풀 것은 뒤 단계를 하지 않은 것부터
    expect([nextOf(of, 0, [2, 0, 1], 3, 1), nextOf(of, 0, [0, 1, 2], 1, 1), nextOf(of, 0, [0, 1, 2], 1, -1), nextOf(new Map(), 0, [0, 1], 1, -1)]).toEqual([0, 2, 0, -1]);
  });
  it('이을 때 GUID의 길, 같은 가구, 남은 것의 차례로 주고, 다른 가구의 것이 되면 조립함만 푼다. 줄거나 없어진 것은 개수와 함께 말하고, 그 부품이 돌아오면 다시 쓴다', () => {
    const piece = (no: number, mask: number, path: string, unit: number, own = ''): DonePiece => ({ no, mask, at: '7', path: path && path.repeat(8), own: own && own.repeat(8), unit });
    /** 번호와 부품마다의 [GUID의 길, 가구] */
    const now = (rows: [no: number, l: [string, number][]][]): Pieces => ({ rows: rows.map(([no, l]) => ({ no, count: l.length })), id: (r, k) => ({ at: `${r}/${k}`, path: rows[r]![1][k]![0] && rows[r]![1][k]![0].repeat(8), own: '' }), unit: (r, k) => rows[r]![1][k]![1] });
    const sizes = new Map([[1, [700, 300, 18]], [2, [500, 300, 18]]]);
    const was: KeptDone = { list: [piece(1, 1, 'a', 1), piece(1, 4, 'b', 1), piece(1, 4, 'c', 2), piece(2, 2, 'd', 1), piece(2, 1, '', 0, 'e')] };
    const got = carryMarks(was, [1], sizes, now([[1, [['b', 1], ['f', 3], ['0', 1]]]]), ({ own }) => own === 'eeeeeeee');
    // b는 그대로(조립함), 가구 1의 a는 가구 1의 새것에, 가구 2의 c는 가구 3의 것에 잘라 가공한 것으로. 2번은 없어졌고, 숨긴 e는 둔다
    expect([[...got.marks.of].sort(), got.marks.rest.map((x) => x.own), lost({ list: [], lost: got.lost })]).toEqual([[['0 0', 4], ['0 1', 3], ['0 2', 1]], ['eeeeeeee'], ['1 apart 700×300×18 0/0/1', '2 gone 500×300×18 0/1/0']]);
    const back = carryMarks({ list: [], lost: got.lost }, [2], sizes, now([[5, [['', 0], ['', 0]]]]), () => false);
    expect([[...back.marks.of], back.lost]).toEqual([[['0 0', 3]], []]);
    // 줄었다가 아주 없어지면 없는 것으로 한 줄에
    const less = carryMarks({ list: was.list.slice(0, 3) }, [1], sizes, now([[1, [['a', 1]]]]), () => false);
    expect(lost({ list: [], lost: less.lost })).toEqual(['1 fewer 700×300×18 0/0/2']);
    expect(lost({ list: [], lost: carryMarks({ list: [piece(1, 1, 'a', 1)], lost: less.lost }, [0], sizes, now([]), () => false).lost })).toEqual(['1 gone 700×300×18 1/0/2']);
  });
  it('적은 것은 그대로 읽고, 읽지 못하는 표시는 버린다', () => {
    const d: KeptDone = { list: [{ no: 3, mask: 5, at: '12/0/36', path: 'abcdef01', own: '', unit: 2 }], lost: [{ no: 4, why: 'fewer', size: [1, 2, 3], n: [1, 0, 2] }], seen: true, from: true, plan: '01234567' };
    expect(readDone(JSON.parse(JSON.stringify(packDone(d))))).toEqual(d);
    expect(readDone({ l: [[0, 1, '1', '', '', 0], [1, 256, '1', '', '', 0], [1, 1, 5, '', '', 0], [1, 1, '1', 'x', '', 0], 7, [2, 1, '9', '', '', 0]], x: [[1, 3, [], [0, 0, 0]]], p: '<b>' })).toEqual({ list: [{ no: 2, mask: 1, at: '9', path: '', own: '', unit: 0 }] });
    expect(readDone({ s: true })).toBeNull();
  });
  it('같은 파일은 그대로 되살린다. 고친 파일에서는 그대로인 부품만 이어지고, 바뀐 부품은 풀렸다고 번호와 크기로 말하며, 새로 자를 것은 표시한 것만 뺀다', async () => {
    const s = store();
    const a = await open(row, 1, s);
    a.mark('A-옆판', 4, 2);
    a.mark('B-밑판', 1);
    a.mark('B-선반', 2);
    a.mark('C-뒤판', 1);
    const want = ['A-옆판 4', 'A-옆판 4', 'B-밑판 1', 'B-선반 2', 'C-뒤판 1'];
    const [bottom, shelf] = [a.no('B-밑판'), a.no('B-선반')];
    expect([a.says(), (await open(row, 1, s)).says()]).toEqual([want, want]);
    // B를 넓혔다: 밑판 · 윗판 · 뒤판 · 선반이 다른 부품이 되고 옆판은 그대로다. A와 C는 옮기기만
    const b = await open([[C, [0, 900, 0], I, 3], [group('B', 850, 300), [600, 0, 0], I, 2], [A, [3000, 0, 0], I, 1]], 2, s);
    expect([b.says(), lost(b.v.marked())]).toEqual([['A-옆판 4', 'A-옆판 4', 'C-뒤판 1'], [`${bottom} gone 764×500×18 1/0/0`, `${shelf} gone 682×460×18 0/1/0`]]);
    // 표시한 것만 자른 것으로 본다: 옆판 여섯 가운데 둘
    const redo = b.v.redo()!;
    const count = (name: string): number | undefined => redo.made.find((x) => x.no === b.no(name))?.count;
    expect([redo.marked, count('A-옆판'), count('C-뒤판'), count('A-뒤판')]).toEqual([true, 2, 1, 0]);
    // 새로 앉힐 것은 표시하지 않은 것부터: 이미 자른 옆판 둘을 고르면 자르지 않은 둘이 어느 원판에도 없다
    const cut = readMarks(b.v.marked()!, b.v.pieces()).of;
    const picks = recutPicks(redo.items, redo.rows, new Set(['cut', 'new', 'more']), (r, k) => cut.has(keyOf(r, k)));
    const all = b.list.rows.flatMap((r, i) => Array.from({ length: r.count }, (_, k) => keyOf(i, k)));
    expect([...picks].flatMap(([r, l]) => l.map((k) => keyOf(r, k))).sort()).toEqual(all.filter((key) => !cut.has(key)).sort());
    // 다시 열어도 같은 말이고, 그 뒤의 판에서 폭을 되돌리면 자른 판을 다시 쓴다
    expect(lost((await open([[C, [0, 900, 0], I, 3], [group('B', 850, 300), [600, 0, 0], I, 2], [A, [3000, 0, 0], I, 1]], 2, s)).v.marked())).toHaveLength(2);
    const c = await open([...row, [A, [9000, 0, 0], I, 4]], 3, s);
    expect([c.says(), c.no('B-밑판'), c.v.marked()!.lost]).toEqual([['A-옆판 4', 'A-옆판 4', 'B-밑판 1', 'B-선반 3', 'C-뒤판 1'], bottom, undefined]);
  });
  it('숨겨서 목록에 없는 부품의 표시는 세지 않고 두며, 「지우고 처음대로」에도 표시와 그 번호는 남는다', async () => {
    const s = store();
    const row: Placed[] = [[own(A, 11), [0, 0, 0], I, 1], [own(B, 21), [600, 0, 0], I, 2], [own(C, 31), [1400, 0, 0], I, 3]];
    const a = await open(row, 1, s);
    a.mark('A-뒤판', 1);
    a.mark('B-뒤판', 1);
    const hid = await open(row, 1, s, 'B');
    expect([hid.says(), hid.v.marked()!.list.length]).toEqual([['A-뒤판 1'], 2]);
    hid.mark('A-밑판', 1);
    // 숨긴 채 고친 파일로 넘어가도 잃지 않고, 풀렸다고 하지도 않는다
    const next = await open([...row, [A, [9000, 0, 0], I, 4]], 2, s, 'B');
    expect([next.says(), next.v.marked()!.lost]).toEqual([['A-뒤판 1', 'A-밑판 1'], undefined]);
    const all = await open([...row, [A, [9000, 0, 0], I, 4]], 2, s);
    expect(all.says()).toEqual(['A-뒤판 1', 'A-밑판 1', 'B-뒤판 1']);
    const no = all.no('B-뒤판');
    (all.v as unknown as { number(k: number, n: number): void; forget(): void }).number(0, 40);
    (all.v as unknown as { forget(): void }).forget();
    expect([all.v.units.map((u) => u.no), all.says(), all.no('B-뒤판')]).toEqual([[1, 2, 3, 4], ['A-뒤판 1', 'A-밑판 1', 'B-뒤판 1'], no]);
    expect((await open([...row, [A, [9000, 0, 0], I, 4]], 2, s)).says()).toEqual(['A-뒤판 1', 'A-밑판 1', 'B-뒤판 1']);
  });
  it('같은 GUID의 자리에 다른 부품이 들었으면 숨긴 것이 아니라 고친 것이다. 가구가 하나 더해져 번호가 달라져도 조립한 것은 그 가구의 것으로 남는다', async () => {
    const s = store();
    const a = await open([[A, [0, 0, 0], I, 1], [['상판', [0, 0, 0], [900, 600, 30]], [0, -900, 0], I, 5]], 1, s);
    a.mark('상판', 1);
    a.mark('A-옆판', 4, 2);
    // 상판을 그룹으로 묶고 안에 폭이 다른 판을 그렸다. 왼쪽에는 똑같은 장을 하나 더 놓았다
    const b = await open([[{ name: 'Z', boards: cabinet('Z', 600, 720) }, [-600, 0, 0], I, 9], [A, [0, 0, 0], I, 1], [{ name: '상판', kids: [[['상판', [0, 0, 0], [800, 600, 30]], [0, 0, 0], I, 6]] }, [0, -900, 0], I, 5]], 2, s);
    expect([b.says(), lost(b.v.marked()).map((x) => x.split(' ').slice(1).join(' ')), b.v.marked()!.list.length]).toEqual([['A-옆판 4', 'A-옆판 4'], ['gone 900×600×30 1/0/0'], 2]);
  });
  it('다른 기기로 옮긴 표시는 이름 없이 담기고, 이미 표시한 기기에서는 합치며, 고친 파일에서도 맞는 부품에만 준다', async () => {
    const [s, t] = [store(), store()];
    const a = await open(row, 1, s);
    a.mark('A-옆판', 1, 2);
    a.mark('B-선반', 4);
    const text = a.v.workText()!;
    expect(text).not.toMatch(/주방|옆판|선반/);
    const b = await open(row, 1, t);
    b.mark('A-옆판', 2);
    b.mark('C-밑판', 1);
    expect(await b.v.takeWork(text)).toEqual({ read: 3, whole: false, other: false, more: 2 });
    expect(b.says()).toEqual(['A-옆판 1', 'A-옆판 3', 'B-선반 4', 'C-밑판 1']);
    const other = await open([[group('B', 850, 300), [0, 0, 0], I, 2], [A, [900, 0, 0], I, 1]], 5, store());
    expect([await other.v.takeWork(text), other.says(), lost(other.v.marked()).map((x) => x.split(' ')[1])]).toEqual([{ read: 3, whole: true, other: false }, ['A-옆판 1', 'A-옆판 1'], ['gone']]);
    const far = await open([[{ name: 'Z', boards: cabinet('Z', 333, 900) }, [0, 0, 0], I, 77]], 6, store());
    expect([await far.v.takeWork(text), await far.v.takeWork('{}'), await far.v.takeWork(text.replace('"v":1', '"v":2')), far.v.marked()]).toEqual(['none', 'bad', 'new', null]);
  });
  it('619차: 두 기기에서 따로 누른 것을 합치면 늦게 누른 쪽이다: 저쪽에서 푼 것이 되살아나지 않는다. 고친 파일로도 때와 더한 단계가 이어진다', async () => {
    let clock = 1_000_000;
    vi.spyOn(Date, 'now').mockImplementation(() => (clock += 10_000));
    const [s, t] = [store(), store()];
    // 판마다 GUID가 있다. 없으면 고친 파일에서 푼 것이 어느 판인지 몰라 푼 때는 잇지 않는다
    const placed: Placed[] = [[own(A, 11), [0, 0, 0], I, 1], [own(B, 21), [600, 0, 0], I, 2], [own(C, 31), [1400, 0, 0], I, 3]];
    const [a, b] = [await open(placed, 1, s), await open(placed, 1, t)];
    /** 작업장 화면이 적는 꼴로: 이름의 첫 부품에 단계를 더하거나 푼다 */
    const press = (x: typeof a, name: string, mask: number): void => {
      const { done, pieces } = x.v.desk()!;
      const r = x.list.rows.findIndex((q) => q.names.includes(name));
      const id = pieces.id(r, 0);
      const was = done.list.find((q) => q.at === id.at)?.mask ?? 0;
      x.v.tick({ ...done, extra: [{ id: 4, name: '엣지' }], list: [...done.list.filter((q) => q.at !== id.at), ...(mask ? [{ ...id, no: pieces.rows[r]!.no, mask, unit: pieces.unit(r, 0) }] : [])], when: stamped(done.when, new Map([[id.at, was]]), new Map([[id.at, mask]]), Math.floor(Date.now() / 1000), () => id.path, mask ? null : 1) });
    };
    press(a, 'A-밑판', 1);
    press(a, 'C-밑판', 8);
    expect(await b.v.takeWork(a.v.workText()!)).toMatchObject({ whole: true });
    // 가에서는 잘못 누른 것을 풀고, 나에서는 다른 것을 더 했다
    press(a, 'A-밑판', 0);
    press(b, 'C-밑판', 10);
    const got = await b.v.takeWork(a.v.workText()!);
    expect([got, b.says()]).toEqual([{ read: 1, whole: false, other: false, more: 0, less: [{ row: expect.any(Number), nth: 0, mine: 1, theirs: 0, now: 0 }] }, ['C-밑판 10']]);
    expect([await a.v.takeWork(b.v.workText()!), a.says()]).toEqual([expect.objectContaining({ more: 1 }), ['C-밑판 10']]);
    // B를 넓힌 파일: A와 C는 그대로라 때까지 이어진다
    const next = await open([[own(A, 11), [0, 900, 0], I, 1], [own(group('B', 850, 300), 21), [600, 0, 0], I, 2], [own(C, 31), [3000, 0, 0], I, 3]], 2, t);
    const { extra, when } = next.v.marked()!;
    // 620차: 「잘랐음」을 푼 때는 뒤 단계(조립까지 셋과 더한 「엣지」)에도 적힌다. 전에는 첫 단계에만 적혀, 다시 누른 뒤에 저쪽의 앞선 표시가 되살아났다(lead620)
    expect([next.says(), extra, when!.map((x) => x.t.map(Math.sign))]).toEqual([['C-밑판 10'], [{ id: 4, name: '엣지' }], expect.arrayContaining([[0, 1, 0, 1], [-1, -1, -1, -1]])]);
    vi.restoreAllMocks();
  });
});
