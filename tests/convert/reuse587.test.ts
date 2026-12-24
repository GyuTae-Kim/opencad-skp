/**
 * 587차: 판을 한 번만 읽는가(src/convert/plates.ts · repeats.ts). 시간이 아니라 끝까지 읽은 횟수로 본다 — 넓은 면의 원뿔을 찾는 conesOf는 판을 한쪽에서 끝까지 읽을 때마다 꼭 한 번 부른다.
 * 전에는 판마다 세 방향으로 읽고, 아래쪽에만 홈이 있으면 뒤집어 한 번 더 읽고, 같은 것을 여러 번 놓으면 놓은 만큼 읽었다. 답은 저마다 읽은 것과 글자까지 같아야 한다.
 * 맞댄 자리에서 넓이와 줄이 꼭 같은 것들의 차례를 셈의 끝자리로 정해, 옮겨 놓은 같은 짝을 다르게 적던 것도 본다
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlateList } from '../../src/app/protocol';
import { conesOf } from '../../src/convert/carves';
import { openingScope, sceneToPlates } from '../../src/convert/platesjob';
import { Repeats } from '../../src/convert/repeats';
import { skpToScene } from '../../src/index';
import { box2, circle, holed, type Sink } from '../barents';
import { lapScene, rolledLap } from '../lapents';
import { mateCase } from '../mateents';
import { bookcase } from '../pegents';
import { I, join, MIRROR, spin, T } from '../plateents';
import { type Ents, type Model, type V, vffOf } from '../twowriters';
import { scene } from '../versusents';

vi.mock('../../src/convert/carves', async (original) => {
  const all = await original<typeof import('../../src/convert/carves')>();
  return { ...all, conesOf: vi.fn(all.conesOf) };
});
const reads = vi.mocked(conesOf);
beforeEach(() => void reads.mockClear());

/** 목록 · 윤곽 · DXF와, 끝까지 읽은 횟수 */
function read(m: Model): { list: PlateList; layers: string[]; all: string; n: number; tris: (row: number, k: number) => number[] } {
  const s = skpToScene(vffOf(m), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
  reads.mockClear();
  const r = sceneToPlates(s, 'a.skp', { ...openingScope(s), plates: { label: '{0}', bar: '{0}', guess: false } });
  const list = r.plates as PlateList;
  const flat = (_: string, v: unknown): unknown => (ArrayBuffer.isView(v) ? [...(v as Uint32Array)] : typeof v === 'number' ? +v.toFixed(6) + 0 : v);
  return {
    list,
    layers: (r.shapes?.[0] ?? []).map((x) => x.layer),
    all: JSON.stringify([list, r.shapes, new TextDecoder().decode(r.data)], flat),
    n: reads.mock.calls.length,
    // 강조할 삼각형들의 가장 작은 점(mm)
    tris: (row, k) => {
      const lo = [Infinity, Infinity, Infinity];
      const { tris } = list.rows[row]!.bits![k]!;
      const mesh = s.meshes[tris[0]!]!;
      for (let j = 3 * tris[1]!; j < 3 * (tris[1]! + tris[2]!); j++) for (let c = 0; c < 3; c++) lo[c] = Math.min(lo[c]!, (mesh.positions[3 * (mesh.indices ? mesh.indices[j]! : j) + c]! + (mesh.origin?.[c] ?? 0)) * (list.unit === 'in' ? 25.4 : 1));
      return lo.map((v) => Math.round(v));
    },
  };
}
/** 옮겨 쓰지 않고 저마다 읽은 것 */
function apart(m: Model): ReturnType<typeof read> {
  const off = vi.spyOn(Repeats.prototype, 'find').mockReturnValue(null);
  try {
    return read(m);
  } finally {
    off.mockRestore();
  }
}
const S: V = [600, 300, 18];
const dug = (on: 'z+' | 'z-', more: Sink[] = []): Ents => holed(S, [{ on, ring: circle(100, 60, 4), depth: 12 }, { on, ring: box2(200, 100, 320, 109), depth: 6 }, { on: 'x-', ring: circle(200, 9, 4), depth: 30 }, ...more]);
/** 비스듬히 기울인 자세 */
const LEAN = [0.8, 0.36, 0.48, -0.6, 0.48, 0.64, 0, -0.8, 0.6];
const FAR = 25000;
const PLACES: [string, number[]][] = [['원점', T(I)], ['25 m 떨어진 데에 비스듬히', T(LEAN, FAR, 0.7 * FAR, 1234.567)]];

describe('587차: 판은 얇은 쪽으로 한 번만 읽는다', () => {
  it.each(PLACES)('%s: 앞에 판 것도 뒤에만 판 것도 한 번이고, 두 답이 같다', (_, at) => {
    const [up, down] = [read(scene([['P', dug('z+'), at]])), read(scene([['P', dug('z-'), at]]))];
    expect([up.n, down.n]).toEqual([1, 1]);
    const say = ({ list }: typeof up): unknown[] => list.rows.map((r) => [r.count, r.size, r.depths, r.mills?.map((x) => [x.kind, x.d, x.len, x.wide, x.depth]), r.bores?.map((x) => [x.d, x.depth, x.edge, x.z])]);
    const want = [[1, S, [6, 12], [['pocket', 8, undefined, undefined, 12], ['pocket', undefined, 120, 9, 6]], [[8, 30, 300, 9]]]];
    expect([say(up), say(down)].map((l) => JSON.stringify(l))).toEqual([want, want].map((l) => JSON.stringify(l)));
  });
  it('앞뒤에 모두 판 것은 더 많이 판 쪽이 앞이다', () => {
    const both = (a: 'z+' | 'z-', b: 'z+' | 'z-'): Model => scene([['P', holed(S, [{ on: a, ring: box2(100, 50, 400, 150), depth: 6 }, { on: b, ring: circle(500, 200, 4), depth: 10 }]), T(spin(20))]]);
    for (const m of [both('z+', 'z-'), both('z-', 'z+')]) expect(read(m).layers).toEqual(['OUTLINE', 'POCKET_6', 'BACK_10']);
  });
  it('폭이 두께에 가까운 것은 전처럼 이웃한 면에서도 읽는다', () => {
    const bar = holed([700, 50, 40], [{ on: 'z+', ring: circle(100, 25, 5), depth: 15 }, { on: 'y-', ring: circle(300, 20, 5), depth: 15 }]);
    const r = read(scene([['다리', bar, T(spin(20))]]));
    expect(r.n).toBeGreaterThan(1);
    expect(r.list.rows[0]!.works!.map((w) => [w.kind, w.d, w.depth])).toEqual([['hole', 10, 15], ['hole', 10, 15]]);
  });
});

describe('587차: 옮겨만 놓은 같은 모양은 한 번만 읽는다', () => {
  it.each(PLACES)('%s: 책장 셋을 늘어놓은 답이 저마다 읽은 것과 글자까지 같다', (_, at) => {
    const parts = bookcase();
    const move = (m: number[], x: number): number[] => m.map((v, i) => (i === 9 ? v + x / 25.4 : v));
    const row = scene(parts.map(([name, e, ...l]) => [name, e, ...[0, 700, 1400].flatMap((x) => l.map((m) => move(m as number[], x)))]) as Parameters<typeof scene>[0]);
    const defs = [...(row.defs ?? [])];
    const all = defs.push({ name: '한동', kind: 'group', ents: row.root }) - 1;
    const m: Model = { ...row, defs, root: { insts: [{ kind: 'group', def: all, m: at }] } };
    const [once, each] = [read(m), apart(m)];
    expect(once.all === each.all).toBe(true);
    // 책장 하나에 거울로 놓은 옆판 둘과 선반의 갈래 둘
    expect([once.n, each.n, once.list.rows.map((r) => r.count), once.list.joins!.length > 0 && once.list.joins!.length % 3]).toEqual([4, 15, [3, 3, 6, 3], 0]);
  });
  it('돌리거나 거울로 놓은 것, 늘인 것, 조금 다른 것, 다른 재질을 칠한 것은 저마다 읽는다', () => {
    const e = dug('z+');
    const other = dug('z+', [{ on: 'z+', ring: circle(400, 200, 4), depth: 12 }]);
    // 구멍 하나만 0.2 mm 옮긴 것: 넓이의 합이 같다
    const slid = holed(S, [{ on: 'z+', ring: circle(100.2, 60, 4), depth: 12 }, { on: 'z+', ring: box2(200, 100, 320, 109), depth: 6 }, { on: 'x-', ring: circle(200, 9, 4), depth: 30 }]);
    const dyed: Ents = { ...e, faces: e.faces!.map((f, i) => (i ? f : { ...f, mat: 0 })) };
    const wide = [1.1, 0, 0, 0, 1, 0, 0, 0, 1];
    const m = scene([['P', e, T(I), T(I, 0, 1000), T(spin(90), 2000), T(MIRROR, 4000), T(wide, 5000)], ['Q', other, T(I, 0, 2000)], ['R', slid, T(I, 0, 3000)], ['S', dyed, T(I, 0, 4000)]], { materials: [{ name: '오크', rgb: [180, 140, 90] }] });
    const [once, each] = [read(m), apart(m)];
    expect(once.all === each.all).toBe(true);
    expect([once.n, each.n, once.list.rows.reduce((n, r) => n + r.count, 0)]).toEqual([7, 8, 8]);
  });
  it('한 그룹 안에 함께 그린 두 판도 옮겨 쓰고, 강조할 삼각형은 저마다 제 것이다', () => {
    const two = join([dug('z+'), [0, 0, 0]], [holed([200, 100, 18], []), [0, 500, 0]]);
    const m = scene([['책장', two, T(I), T(I, 3000), T(I, 0, 5000, 70)]]);
    const [once, each] = [read(m), apart(m)];
    expect([once.all === each.all, once.n, each.n]).toEqual([true, 2, 6]);
    expect([0, 1, 2].map((k) => [once.tris(0, k), once.tris(1, k)])).toEqual([[[0, 0, 0], [0, 500, 0]], [[3000, 0, 0], [3000, 500, 0]], [[0, 5000, 70], [0, 5500, 70]]]);
  });
  it.each<[string, number, (roll: () => number) => Model]>([
    ['손가락 장부(파고든 두 자리의 넓이가 같다)', 23, (roll) => { const { c, look } = rolledLap(roll); return lapScene(c, look) as Model; }],
    ['손가락 장부(양쪽의 거리와 넓이가 같다)', 11, (roll) => { const { c, look } = rolledLap(roll); return lapScene(c, look) as Model; }],
    ['짝이 없는 구멍이 한 줄에 놓인 선반', 16, (roll) => mateCase(roll).m],
  ])('맞댄 짝을 돌리고 옮겨 놓아도 모두 같은 말로 적는다: %s', (_, t, make) => {
    let seed = 7919 * (t + 1) + 13;
    const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
    for (let i = 0; i < 5; i++) roll();
    const one = make(roll);
    const defs = [...(one.defs ?? [])];
    const all = defs.push({ name: '한동', kind: 'group', ents: one.root }) - 1;
    const at = [T(spin(13)), T(spin(13), 2600), T(spin(13), 7000, 1234.567, 333.3), T(spin(103), 0, 9000), T(LEAN, FAR, 0.7 * FAR, 1234.567)];
    const { list } = read({ ...one, defs, root: { insts: at.map((m) => ({ kind: 'group' as const, def: all, m })) } });
    /** 짝마다 적은 것에서 몇째인지와 자리를 뺀 것(0.001 mm의 반올림은 봐준다) */
    const said = list.joins!.map(({ a, b, at: _at, axes: _axes, ...x }) => JSON.stringify([a[0], b[0], { ...x, pairs: x.pairs.map(({ p: _p, ...q }) => q), tenons: x.tenons?.map(({ jut: _j, ...q }) => q) }], (_k, v) => (typeof v === 'number' ? +v.toFixed(2) : v)));
    const count = new Map<string, number>();
    for (const s of said) count.set(s, (count.get(s) ?? 0) + 1);
    // 다섯 번 놓았으므로 같은 말은 다섯의 배로 나온다
    expect([said.length > 0, [...count.values()].filter((n) => n % 5)]).toEqual([true, []]);
  });
  it('판이 아닌 것도 까닭과 함께 옮겨 쓴다', () => {
    const block = holed([200, 180, 150], []);
    const m = scene([['덩이', block, T(I), T(I, 1000), T(I, 2000)], ['판', dug('z+'), T(I, 0, 1000)]]);
    const [once, each] = [read(m), apart(m)];
    expect([once.all === each.all, once.list.other.map((x) => [x.why, x.count, x.nodes.length])]).toEqual([true, [['block', 3, 3]]]);
    expect(once.n).toBeLessThan(each.n);
  });
});
