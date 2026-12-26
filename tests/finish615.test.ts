/** 615차: 마감을 바꾼 장면(src/convert/finish.ts)과 부품의 갈래 · 바꾸기(src/app/finishjob.ts). 답은 같은 표를 처음부터 그 재질로 지은 모형이다. 화면과 금액, 제안서는 tests/app/finishview615.test.ts */
import { describe, expect, it } from 'vitest';
import { apartsOf } from '../src/app/apartmesh';
import { createDoc } from '../src/app/doc';
import { askOf, paintedOf, type Role, type Swap, targetOf } from '../src/app/finishjob';
import { frontOf, Shapes } from '../src/app/furniture';
import type { FinishAsk, PlateList } from '../src/app/protocol';
import { finishedPlates, sceneToPlates } from '../src/convert/platesjob';
import { type Coat, painted, PARTS, type Scene, scopeOf } from './finishents';
import { run } from './sizeents';

const roleOf = (n: string): Role => (n === '문' ? 'door' : n === '상판' ? 'top' : 'body');
const told = (list: PlateList): string[] => list.rows.map((r) => JSON.stringify([r.names, r.nodes.length, r.size, r.mats, r.edges, r.holes])).sort();
/** 앱이 바꾼 목록과 장면 */
async function swap(scene: Scene, swaps: Swap[], paints: FinishAsk['paints'] = [], scope = scopeOf(scene)) {
  const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
  const d = createDoc('a.skp', 1, { scene } as never);
  const aparts = apartsOf(d, list);
  const parts = paintedOf(d, list, aparts, aparts.map(({ row }) => (row < 0 ? 'other' : roleOf(list.rows[row]!.names[0]!))));
  const got = askOf(parts, swaps, paints);
  const out = got && (await finishedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, finish: got.ask } }));
  return { was: list, got, list: (out?.plates ?? list) as PlateList, made: out?.made ?? null };
}
const plain: Coat = (n, side) => (n === '문' ? (side === 'rim' ? 'ABS White' : 'Oak') : n === '상판' ? 'Walnut' : 'White');
/** 표에 바꾸기를 한 칠 */
const after = (coat: Coat, swaps: Swap[]): Coat => (n, side) => {
  const go = (s: string): string => targetOf({ role: roleOf(n) }, s, swaps) ?? s;
  const c = coat(n, side);
  return typeof c === 'string' ? go(c) : [go(c[0]), go(c[1])];
};

describe('615차: 마감을 바꾼 부품은 처음부터 그 재질로 지은 것과 같다', () => {
  it('문짝만, 엣지까지, 서로 맞바꾸기, 앞뒤가 다른 판, 칠하지 않은 판, 면의 뒤에만 칠한 판을 바꾼다', async () => {
    const two: Coat = (n, side) => (n === '문' && side === 'in' ? 'White' : n.startsWith('A-밑') ? '' : plain(n, side));
    const behind: Coat = (n, side) => (n === '문' && side !== 'rim' ? ['', 'Oak'] : plain(n, side));
    const cases: [Coat, Swap[]][] = [
      [behind, [{ role: '', from: 'Oak', to: 'Walnut' }]],
      [plain, [{ role: 'door', from: 'Oak', to: 'Walnut' }]],
      [plain, [{ role: '', from: 'Oak', to: 'Walnut' }, { role: '', from: 'ABS White', to: 'Walnut' }]],
      [plain, [{ role: '', from: 'White', to: 'Oak' }, { role: '', from: 'Oak', to: 'White' }]],
      [two, [{ role: 'door', from: 'White', to: 'Oak' }, { role: 'body', from: '', to: 'White' }]],
      [two, [{ role: '', from: 'White', to: 'Walnut' }, { role: 'door', from: 'White', to: 'White' }]],
    ];
    const got = await Promise.all(cases.map(async ([coat, swaps]) => { const { was, list } = await swap(painted(coat), swaps); return [told(list), told(was).join() !== told(list).join()]; }));
    expect(got).toEqual(cases.map(([coat, swaps]) => { const s = painted(after(coat, swaps)); return [told(sceneToPlates(s, 'a.skp', scopeOf(s)).plates as PlateList), true]; }));
  });
  it('같은 두 부품 가운데 하나만 바꾸면 줄이 갈라지고, 파일에 없는 재질은 이름과 색을 준 대로다. 그물과 구성 나무, 삼각형의 수는 그대로다', async () => {
    const scene = painted(plain);
    const scope = scopeOf(scene);
    const list = sceneToPlates(scene, 'a.skp', scope).plates as PlateList;
    const d = createDoc('a.skp', 1, { scene } as never);
    const door = apartsOf(d, list).findIndex(({ row }) => row >= 0 && list.rows[row]!.names[0] === '문');
    const { plates, made } = await finishedPlates(scene, 'a.skp', { ...scope, plates: { ...scope.plates, finish: { swaps: [{ own: [door], from: 'Oak', to: '새 마감' }], paints: [['새 마감', [0.1, 0.2, 0.3, 1]]] } } });
    const count = (l: readonly { indices?: ArrayLike<number> | null }[]): number => l.reduce((s, m) => s + (m.indices?.length ?? 0), 0);
    const stat = (made!.meta.materialStats as { name: string; color: number[]; meshIds: string[] }[]).find((s) => s.name === '새 마감')!;
    expect({
      doors: (plates as PlateList).rows.filter((r) => r.names[0] === '문').map((r) => [r.nodes.length, r.mats]).sort(),
      color: stat.color,
      same: [count(made!.meshes) === count(scene.meshes), made!.meshes.filter((m) => stat.meshIds.includes(m.id)).every((m) => m.color!.join() === '0.1,0.2,0.3,1')],
    }).toEqual({ doors: [[1, ['Oak']], [1, ['새 마감']]], color: [0.1, 0.2, 0.3, 1], same: [true, true] });
  });
  it('숨긴 부품은 바꾼 뒤에도 목록에 나오지 않는다', async () => {
    const scene = painted(plain);
    const scope = scopeOf(scene);
    // 상판의 그물만 뺀 범위
    const top = new Set((scene.meta!.materialStats as { name: string; meshIds: string[] }[]).find((s) => s.name === 'Walnut')!.meshIds);
    const less = { ...scope, parts: scope.parts!.filter(([i]) => !top.has(scene.meshes[i]!.id)) };
    const { was, list } = await swap(scene, [{ role: '', from: 'White', to: 'Walnut' }], [], less as typeof scope);
    expect([was, list].map((l) => l.rows.map((r) => r.names[0]).sort())).toEqual(Array(2).fill(['A-뒤판', 'A-밑판', 'A-옆판', '문'].sort()));
  });
  it('갈래에 준 것이 모두에 준 것보다 먼저이고, 철물은 모두를 바꿀 때 함께 바꾸지 않는다. 바뀌는 부품이 없으면 짓지 않는다', () => {
    const swaps: Swap[] = [{ role: '', from: 'White', to: 'Oak' }, { role: 'door', from: 'White', to: 'Walnut' }, { role: 'top', from: 'White', to: 'White' }];
    const roles: Role[] = ['body', 'door', 'top', 'other', 'front'];
    expect(roles.map((role) => targetOf({ role }, 'White', swaps))).toEqual(['Oak', 'Walnut', null, null, 'Oak']);
    expect(askOf([{ role: 'body', face: ['Grey'], edge: [] }], swaps, [])).toBeNull();
  });
});
describe('615차: 앞을 볼 데', () => {
  it('뒤가 트인 장은 옆으로 나온 상판이 있어도, 납작한 손잡이가 달려 있어도 문이 있는 쪽이 앞이다', () => {
    const front = (parts: typeof PARTS): number => {
      const scene = painted(plain, parts);
      const list = sceneToPlates(scene, 'a.skp', scopeOf(scene)).plates as PlateList;
      const d = createDoc('a.skp', 1, { scene } as never);
      const aparts = apartsOf(d, list);
      return run(frontOf([...aparts.keys()], new Shapes(d, aparts), list.rows));
    };
    const open = PARTS.filter((p) => p[0] !== 'A-뒤판');
    const bare = open.filter((p) => p[0] !== '상판');
    // 뒤집어 놓아 문이 뒤(+y)를 보는, 문 하나짜리 장
    const turned = (l: typeof PARTS): typeof PARTS => l.map(([n, [x, y, z], [w, d, h]]) => [n, [x, -y - d, z], [w, d, h]]);
    const single: typeof PARTS = [...bare.filter((p) => p[0] !== '문'), ['문', [2, -20, 2], [596, 18, 716]], ['손잡이', [37, -50, 100], [10, 30, 140]]];
    expect([front(PARTS), front(open), front(bare), front(turned(open)), front(turned(single))]).toEqual([0, 0, 0, 2, 2]);
  });
});
