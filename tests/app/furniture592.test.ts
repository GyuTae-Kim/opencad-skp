/**
 * 592차: 가구가 여럿인 모형을 가구마다 나누는 셈(src/app/furniture.ts). 답은 지은 표에서 바로 낸다: 판의 이름이 그것이 든 장의 이름으로 시작한다.
 * 무작위 모형과 견준 것은 README가 말한다. 화면과 종이는 tests/app/apart589.test.ts
 */
import { describe, expect, it, vi } from 'vitest';
import { apartsOf } from '../../src/app/apartmesh';
import { plainText } from '../../src/app/filetext';
import { modelOf } from '../../src/app/checkjob';
import { createDoc } from '../../src/app/doc';
import { rolesOf } from '../../src/app/finishjob';
import { FurnView } from '../../src/app/furnview';
import { chunksOf, frontOf, inside, kindsOf, lapsOf, numbersOf, Shapes } from '../../src/app/furniture';
import type { PlateList } from '../../src/app/protocol';
import { readTree } from '../../src/app/tree';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { skpToScene } from '../../src/index';
import { MIRROR, spin } from '../plateents';
import { run } from '../sizeents';
import { type Board, cabinet, drawer, type Group, type Placed, suites } from '../suites';

const read = (placed: readonly Placed[], deg = 0) => {
  const scene = skpToScene(suites(placed, deg), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  const { rows, other } = sceneToPlates(scene, 'a.skp', { ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } }).plates as PlateList;
  const d = { scene, tree: readTree(scene) };
  const aparts = apartsOf(d, { rows, other });
  const shapes = new Shapes(d, aparts);
  const chunks = chunksOf(aparts);
  return { d, list: { rows, other } as PlateList, rows, aparts, shapes, chunks, no: run(numbersOf(chunks, shapes, rows)) };
};
type Got = ReturnType<typeof read>;
/** 가구 번호마다 든 판의 이름의 머리와 수. 0은 어느 가구에도 들지 않은 것 */
const said = ({ rows, aparts, chunks, no }: Got): string[] => {
  const by = new Map<number, Map<string, number>>();
  chunks.forEach((c, k) => c.own.forEach((i) => {
    const l = by.get(no[k]!) ?? new Map<string, number>();
    // 두 장의 옆판은 크기가 같아 한 줄이다: 판마다의 이름으로
    const { row, nth } = aparts[i]!;
    const head = rows[row]!.names[rows[row]!.who?.[nth] ?? 0]!.split('-')[0]!;
    by.set(no[k]!, l.set(head, (l.get(head) ?? 0) + 1));
  }));
  return [...by].sort((a, b) => a[0] - b[0]).map(([n, l]) => `${n}: ${[...l].map(([x, c]) => `${x} ${c}`).sort().join(' · ')}`);
};
const group = (name: string, boards: readonly Board[], ...kids: Placed[]): Group => ({ name, boards, kids });
const [A, B] = [group('A', cabinet('A', 600, 720, 300)), group('B', cabinet('B', 800))];
const TOP: Board = ['상판', [0, 0, 0], [1400, 560, 30]];

describe('592차: 모형의 묶음이 말하는 대로 가구를 나눈다', () => {
  it('나란히 붙은 장은 저마다, 여러 장에 걸친 상판과 따로 놓은 짠 문은 어느 가구에도 넣지 않는다. 왼쪽부터 1번이다', () => {
    const frame = group('문', [['문-틀', [0, 0, 0], [60, 20, 600]], ['문-틀', [340, 0, 0], [60, 20, 600]], ['문-살', [60, 0, 0], [280, 20, 60]], ['문-살', [60, 0, 540], [280, 20, 60]]]);
    const placed: Placed[] = [[B, [600, 0, 0]], [TOP, [0, -40, 720]], [A], [frame, [2000, 0, 0]]];
    const want = ['0: 문 4 · 상판 1', '1: A 6', '2: B 5'];
    expect(said(read(placed))).toEqual(want);
    // 온 모형을 두 겹으로 감싸고 돌려 놓아도 같다
    expect(said(read([[{ name: '집', kids: [[{ name: '주방', kids: placed }]] }]], 33))).toEqual(want);
  });
  it('몸통의 두 판 사이에 든 서랍은 그 가구의 것이다. 묶지 않은 몸통에 서랍만 묶었으면 나누지 않는다', () => {
    const box = group('서랍', drawer('서랍', 740));
    expect(said(read([[A], [B, [600, 0, 0]], [box, [630, 10, 40]], [box, [630, 10, 240]]]))).toEqual(['1: A 6', '2: B 5 · 서랍 10']);
    expect(said(read([...cabinet('B', 800).map((b): Placed => [b, b[1]]), [box, [30, 10, 40]], [box, [30, 10, 240]]]))).toEqual(['1: B 5 · 서랍 10']);
    // 장의 묶음 하나뿐이고 그 안에 서랍을 묶어 두었으면 가구 하나다. 묶음의 안은 사람이 나눌 수 있다
    const one = read([[group('B', cabinet('B', 800), [box, [30, 10, 40]], [box, [30, 10, 240]]), [0, 0, 0]], [A, [800, 0, 0]]]);
    expect([said(one), one.chunks.map((c) => inside(one.aparts, c)?.map((x) => x.own.length) ?? null).sort()]).toEqual([['1: B 5 · 서랍 10', '2: A 6'], [expect.arrayContaining([5, 5, 1]), null]]);
  });
  it('621차: 겹쳐 놓인 두 장은 한 가구로 세었어도 그렇다고 말한다. 나란한 장과 몸통에 든 서랍은 아니다', async () => {
    const box = group('서랍', drawer('서랍', 740));
    const laps = (placed: readonly Placed[]): [number, boolean][] => { const x = read(placed); return run(lapsOf(x.chunks, x.shapes)).map(([p, q, n]) => [n, x.no[p] === x.no[q]]); };
    const near: Placed[] = [[B], [A, [100, 30, 0]]];
    expect([laps([[A], [B, [600, 0, 0]], [box, [630, 10, 40]]]), laps([[A], [group('사본', A.boards!)]]), laps([[A], [B, [560, 200, 0], spin(20)]]).map(([, one]) => one), laps(near)]).toEqual([[], [[3, false]], [false], [[3, true]]]);
    const { d: { scene }, list } = read(near);
    const furn = new FurnView({ changed() {}, show() {}, light() {} }, createDoc('a.skp', 1, { scene } as never));
    furn.set(list);
    await furn.ready();
    await vi.waitFor(() => expect(furn.lapped().map(plainText)).toEqual([expect.stringMatching(/^겹쳐 놓인 두 묶음을 한 가구로 셌습니다\(가구 1\): /), expect.stringMatching(/^두 장이면/)]), { interval: 1 });
  });
  it('똑같은 가구는 돌려 놓아도 한 갈래이고, 좌우 반대인 것과 선반이 1 mm 다른 것은 아니다. 앞은 뒤판의 맞은쪽이다', () => {
    // A의 선반은 왼쪽으로 치우쳐 좌우가 다르다. 두 부품의 목록은 모두 같다
    const near = group('A', cabinet('A', 600, 720, 301));
    const got = read([[A], [A, [0, -800, 0], spin(90)], [A, [1300, 0, 0], MIRROR], [near, [1400, 0, 0]], [A, [2600, 500, 0], spin(180)]]);
    const own = [...new Set(got.no)].sort().map((n) => got.chunks.flatMap((c, k) => (got.no[k] === n ? c.own : [])));
    const { kinds, gone } = run(kindsOf(own, got.shapes, (i) => got.shapes.body(i).tris));
    const at = own.map((l) => Math.round(l.reduce((m, i) => Math.min(m, got.shapes.box(i, 0)[0]!), Infinity)));
    // 왼쪽부터: 90° 돌린 것, 처음 것, 거울, 1 mm 다른 것, 180° 돌린 것
    expect([own.length, at.every((x, i) => !i || x >= at[i - 1]!), kinds, gone]).toEqual([5, true, [[0, 1, 4], [2], [3]], []]);
    // 파일의 spin(90)은 위에서 볼 때 시계 방향이라 앞이 왼쪽을 본다
    expect(own.map((l) => run(frontOf(l, got.shapes, got.rows)))).toEqual([3, 0, 0, 0, 2]);
    // 첫 가구를 모두 숨기면 견주지 않고, 선반만 숨기면 다른 가구다
    const shelf = own[1]!.find((i) => got.rows[got.aparts[i]!.row]!.names[0] === 'A-선반')!;
    expect(run(kindsOf(own, got.shapes, (i) => (own[0]!.includes(i) || i === shelf ? null : got.shapes.body(i).tris)))).toEqual({ kinds: [[1], [2], [3], [4]], gone: [0] });
  });
  it('앞을 볼 데: 문이 여럿인 쪽, 뒤판이 두꺼우면 옆판의 끝까지 덮은 문의 쪽', () => {
    const doors = (n: number): Board[] => Array.from({ length: n }, (_, k): Board => ['A-문', [2 + (596 / n) * k, -18, 0], [596 / n - 2, 18, 720]]);
    const front = (boards: readonly Board[]): number => { const g = read([[group('A', boards), [0, 0, 0], spin(180)]]); return run(frontOf([...g.aparts.keys()], g.shapes, g.rows)); };
    const thick = cabinet('A', 600).map((b): Board => (b[0] === 'A-뒤판' ? ['A-뒤판', [18, 482, 18], [564, 18, 684]] : b));
    const bare = thick.filter((b) => b[0] !== 'A-뒤판');
    expect([front([...bare, ...doors(2)]), front([...thick, ...doors(1)]), front(thick)]).toEqual([2, 2, 2]);
  });
  it('605차: 뒤판이 두꺼워도 걸레받이가 물러난 쪽, 서랍 앞판으로 갈린 쪽, 틈이 있거나 선반이 물러난 쪽이 앞이다', () => {
    const front = (boards: readonly Board[]): number => { const g = read([[group('A', boards), [0, 0, 0], spin(180)]]); return run(frontOf([...g.aparts.keys()], g.shapes, g.rows)); };
    const body = cabinet('A', 600, 720, 300).filter((b) => b[0] !== 'A-뒤판' && b[0] !== 'A-선반');
    const back: Board = ['A-뒤판', [18, 482, 18], [564, 18, 684]];
    const [over, door, tight]: Board[] = [['A-뒤판', [0, 500, 0], [600, 18, 720]], ['A-문', [0, -19, 0], [600, 18, 720]], ['A-문', [0, -18, 0], [600, 18, 720]]];
    const drawers: Board[] = [0, 1].map((k): Board => ['A-서랍앞', [20, 0, 20 + 340 * k], [560, 18, 336]]);
    const inner: Board[] = [0, 1].map((k): Board => ['A-서랍뒤', [31, 460, 30 + 340 * k], [538, 12, 200]]);
    const toe: Board[] = [...cabinet('A', 600).slice(0, 2), ['A-밑판', [18, 0, 100], [564, 500, 18]], ['A-윗판', [18, 0, 702], [564, 500, 18]], ['A-걸레받이', [18, 60, 0], [564, 18, 100]], ['A-뒤판', [18, 482, 118], [564, 18, 584]], ['A-문', [18, 0, 118], [564, 18, 584]]];
    const shy: Board = ['A-선반', [18, 30, 300], [564, 470, 18]];
    // 모두 180° 돌려 놓아 앞은 뒤쪽(2)이다
    expect([
      ['안에 든 서랍 둘', front([...body, back, ...drawers, ...inner])],
      ['걸레받이', front(toe)],
      ['덧댄 뒤판, 물러난 선반', front([...body, over!, shy])],
      ['뒤판 없이 1 mm 뜬 문', front([...body, door!])],
      ['뒤판 없이 딱 닿은 문, 물러난 선반', front([...body, tight!, shy])],
      // 617차 검토: 문보다 20 나온 상판은 선반의 단서가 아니다
      ['그 위에 문보다 나온 상판', front([...body, tight!, shy, ['A-상판', [0, -38, 720], [600, 538, 30]]])],
    ].filter(([, side]) => side !== 2)).toEqual([]);
  });
  it('620차 검토: 홈에 끼운 선반은 칸막이 위에 얹혀도 상판이 아니고, 비스듬히 선 옆 장은 닿지 않았으면 상판의 위를 막은 것이 아니다', async () => {
    const roles = async (placed: readonly Placed[]): Promise<Record<string, string>> => {
      const { d: { scene }, list, rows, aparts } = read(placed);
      const d = createDoc('a.skp', 1, { scene } as never);
      const furn = new FurnView({ changed() {}, show() {}, light() {} }, d);
      furn.set(list);
      await furn.ready();
      const got = run(rolesOf(list, aparts, run(modelOf(d, list, furn, []))));
      return Object.fromEntries(aparts.map(({ row, nth }, i) => [rows[row]!.names[rows[row]!.who?.[nth] ?? 0]!, got[i]!]));
    };
    // 선반의 두 끝이 옆판에 6 mm씩 들어가고, 그 밑에 칸막이가 섰다
    const held = group('A', [...cabinet('A', 600), ['A-칸막이', [291, 20, 18], [18, 460, 324]], ['A-선반', [12, 20, 342], [576, 460, 18]], ['A-상판', [0, -20, 720], [600, 520, 30]]]);
    expect(await roles([[held]])).toMatchObject({ 'A-선반': 'body', 'A-상판': 'top', 'A-윗판': 'body', 'A-밑판': 'body' });
    // 30° 돌려 상판의 귀 곁에 세운 장: 밑의 높이가 상판의 윗면과 같고, 바로 놓은 상자로만 겹친다
    const low = group('A', [...cabinet('A', 600), ['A-상판', [0, 0, 720], [600, 500, 30]]]);
    expect(await roles([[low], [group('B', cabinet('B', 400, 700, undefined, 300)), [560, -150, 750], spin(30)]])).toMatchObject({ 'A-상판': 'top', 'B-윗판': 'body' });
  });
  it('묶음 안에 가구가 여럿이면 「안을 나누기」로 가르고 번호는 이어 붙인다. 나눠도 어느 부품도 빠지거나 겹치지 않는다', async () => {
    // 아래장 묶음(장 둘과 상판) · 위장 묶음(장 하나와 서랍)
    const { d, list, aparts } = read([[group('아래장', [], [A], [B, [600, 0, 0]], [TOP, [0, -40, 720]])], [group('위장', cabinet('C', 700), [group('서랍', drawer('서랍', 640)), [30, 10, 40]]), [0, 100, 1400]]]);
    let shown = 0;
    const view = new FurnView({ changed() {}, show: () => void shown++, light() {} }, d as never);
    view.set(list);
    expect(await view.ready()).toBe(true);
    const now = (): string[] => [...view.units.map((u) => `${u.no} ${plainText(u.name)} ${u.own.length}`), `남음 ${view.rest.length}`];
    const inner = view as unknown as { chunks: { own: number[] }[]; open(k: number): Promise<void> };
    expect(now()).toEqual(['1 아래장 12', '2 위장 10', '남음 0']);
    await inner.open(0);
    expect(now()).toEqual(['1 A 6', '2 위장 10', '3 B 5', '남음 1']);
    // 서랍만 든 묶음은 갈라도 이름까지 그 가구 그대로다
    await inner.open(inner.chunks.findIndex((c) => c.own.length === 10));
    expect([now(), shown, inner.chunks.flatMap((c) => c.own).sort((a, b) => a - b)]).toEqual([['1 A 6', '2 위장 10', '3 B 5', '남음 1'], 2, [...aparts.keys()]]);
  });
});
