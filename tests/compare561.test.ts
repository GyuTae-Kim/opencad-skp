/**
 * 561차: 앞 판과 견주기(src/compare.ts) — 답을 아는 합성 모형 짝으로 짝짓기와 달라진 것을 본다.
 * 모형은 인치로 만들고 결과는 mm다(1인치 = 25.4 mm).
 */
import { describe, expect, it } from 'vitest';
import { CMP, compareModels, LAYERS, type CmpResult, type CmpRow } from '../src/compare';
import { edgesFrom, facesFrom, pointsFrom } from '../src/entities';
import { skpToScene } from '../src/index';
import type { SkpMaterialInfo } from '../src/materials';
import { FLAG_HIDDEN, type SkpDefinition, type SkpEntities, type SkpFace, type SkpInstance, type SkpModel } from '../src/model';
import type { SkpTree } from '../src/scene';
import { mfcOf, vffOf, type Ents, type Model } from './twowriters';

const MM = 25.4;
type P3 = [number, number, number];

/** 상자(왼쪽 아래 앞 o, 크기 s). skip: 빼는 면, front: 앞면 재질 번호 */
function box(s: P3, o: P3 = [0, 0, 0], opt: { skip?: number; front?: (k: number) => number | undefined; digits?: number } = {}): SkpEntities {
  const R = (v: number): number => (opt.digits === undefined ? v : Number(v.toFixed(opt.digits)));
  const pts: number[] = [];
  for (let i = 0; i < 8; i++) pts.push(R(o[0] + (i & 1 ? s[0] : 0)), R(o[1] + (i & 2 ? s[1] : 0)), R(o[2] + (i & 4 ? s[2] : 0)));
  const rings: [number[], P3][] = [[[0, 2, 3, 1], [0, 0, -1]], [[4, 5, 7, 6], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 6, 7, 3], [0, 1, 0]], [[0, 4, 6, 2], [-1, 0, 0]], [[1, 3, 7, 5], [1, 0, 0]]];
  const faces: SkpFace[] = [];
  rings.forEach(([l, normal], k) => {
    if (k === opt.skip) return;
    const f: SkpFace = { loops: [l], normal, flags: 6 };
    const m = opt.front?.(k);
    if (m !== undefined) f.front = m;
    faces.push(f);
  });
  const edges = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]].map(([a, b]) => ({ a: a!, b: b!, flags: 6 }));
  return { points: pointsFrom(pts), faces: facesFrom(faces), edges: edgesFrom(edges), instances: [] };
}
const none = (): SkpEntities => ({ points: pointsFrom([]), faces: facesFrom([]), edges: edgesFrom([]), instances: [] });
const with_ = (e: SkpEntities, instances: SkpInstance[]): SkpEntities => ({ ...e, instances });

/** 배치: 이동, Z축 둘레 각(도), 축 배율 */
function at(x: number, y: number, z: number, deg = 0, s: P3 = [1, 1, 1]): Float64Array {
  const c = Math.cos((deg * Math.PI) / 180);
  const n = Math.sin((deg * Math.PI) / 180);
  return Float64Array.of(c * s[0], n * s[0], 0, 0, -n * s[1], c * s[1], 0, 0, 0, 0, s[2], 0, x, y, z, 1);
}
type Opt = Partial<Omit<SkpInstance, 'definition' | 'matrix'>>;
const put = (definition: number, matrix: Float64Array, o: Opt = {}): SkpInstance => ({ definition, matrix, flags: 6, kind: 'component', ...o });
const grp = (definition: number, matrix: Float64Array, o: Opt = {}): SkpInstance => put(definition, matrix, { kind: 'group', ...o });

interface Spec {
  defs?: [name: string, e: SkpEntities, kind?: 'group' | 'component', guid?: string][];
  root: SkpEntities;
  mats?: Record<number, string>;
  tags?: Record<number, string>;
  unit?: number;
}
function model(s: Spec): { model: SkpModel; materials: Map<string, SkpMaterialInfo> } {
  const definitions = new Map<number, SkpDefinition>();
  (s.defs ?? []).forEach(([name, e, kind, guid], i) => definitions.set(i + 1, { id: i + 1, name, entities: e, kind: kind ?? 'component', ...(guid ? { guid } : {}) }));
  const names = Object.entries(s.mats ?? {}).map(([k, v]) => [Number(k), v] as const);
  return {
    model: {
      materials: new Map(names.map(([k, v]) => [k, v.split('#')[0]!])),
      layers: new Map([[1, 'Layer0'], ...Object.entries(s.tags ?? {}).map(([k, v]) => [Number(k), v] as [number, string])]),
      defaultLayer: 1,
      definitions,
      root: s.root,
      lengthUnit: s.unit ?? 2,
      counts: { vertices: 0, edges: 0, faces: 0, instances: 0 },
      warnings: [],
    },
    materials: new Map(names.map(([, v]) => {
      const [name, rgb = '808080'] = v.split('#');
      return [name!, { name: name!, color: [0, 2, 4].map((k) => parseInt(rgb.slice(k, k + 2), 16) / 255).concat(1) as unknown as SkpMaterialInfo['color'], textured: false }];
    })),
  };
}
const cmp = (a: Spec, b: Spec): CmpResult => compareModels(model(a), model(b));
const one = (r: CmpResult): CmpRow => {
  expect(r.rows).toHaveLength(1);
  return r.rows[0]!;
};
const box10 = (): SkpEntities => box([10, 20, 30]);
/** 정의 하나(문짝)를 세 번 놓은 모형 */
const three = (m: Float64Array[], o: Opt[] = []): Spec => ({ defs: [['문짝', box10()], ['몸통', box([5, 5, 5])]], root: with_(none(), [...m.map((x, i) => put(1, x, o[i])), put(2, at(0, 100, 0))]) });
const HOME = [at(0, 0, 0), at(50, 0, 0), at(100, 0, 0)];

describe('앞 판과 견주기(561차)', () => {
  it('같은 모형 둘·단위 설정만 다른 둘·좌표를 반올림해 적은 둘은 달라진 것이 없다', () => {
    const s = three(HOME);
    for (const b of [three(HOME), { ...three(HOME), unit: 0 }]) {
      const r = cmp(s, b);
      expect(r.rows).toEqual([]);
      expect([r.same, r.count, r.hide.length]).toEqual([4, [4, 4], 0]);
      for (const k of LAYERS) expect(r.layers[k].edges.length + r.layers[k].indices.length).toBe(0);
    }
    expect(cmp(s, { ...three(HOME), unit: 0 }).units).toEqual(['mm', 'inch']);
    // 자리마다 다른 자리로 떨어지는 수를 소수 셋째·넷째 자리로(칸 경계에 걸려도 같아야 한다)
    for (const digits of [3, 4])
      for (let i = 0; i < 40; i++) {
        const o: P3 = [i * 1.23456789, 7 / 3 + i * 0.0157480315, -i / 7];
        const q = (d?: number): Spec => ({ defs: [['가', box([10 / 3, 20 / 7, 1 + i / 11], o, d === undefined ? {} : { digits: d }), 'group']], root: with_(box([1 / 3, 1, 1], o, d === undefined ? {} : { digits: d }), [grp(1, at(i / 3, 0, 0, i * 7.7))]) });
        expect(cmp(q(), q(digits)).rows, `${digits} ${i}`).toEqual([]);
      }
  });

  it('이름·태그·재질·숨김만 바뀌면 그것만 적는다', () => {
    const tag = { mats: { 1: '나무', 2: '유리' }, tags: { 5: '벽', 6: '문' } };
    const s = (o: Opt): Spec => ({ ...three(HOME, [{}, { name: '왼쪽', layer: 5, material: 1, ...o }]), ...tag });
    const name = one(cmp(s({}), s({ name: '오른쪽' })));
    expect([name.what, name.rename, name.def, name.placed]).toEqual([CMP.NAME, ['왼쪽', '오른쪽'], '문짝', 1]);
    const t = one(cmp(s({}), s({ layer: 6 })));
    expect([t.what, t.tag]).toEqual([CMP.TAG, ['벽', '문']]);
    const m = one(cmp(s({}), s({ material: 2 })));
    expect([m.what, m.mat]).toEqual([CMP.MATERIAL, ['나무', '유리']]);
    const h = one(cmp(s({}), s({ flags: 6 | FLAG_HIDDEN })));
    expect([h.what, h.hidden, h.off]).toEqual([CMP.HIDDEN, [false, true], true]);
    // 태그 이름을 통째로 바꾼 것은 놓인 것마다가 아니라 한 줄
    const w = { ...s({}), tags: { 5: '벽체', 6: '문' } };
    const r = one(cmp(s({}), w));
    expect([r.kind, r.rename, r.placed]).toEqual(['tags', ['벽', '벽체'], 1]);
  });

  it('하나만 옮긴 것은 그 하나만, 거리와 방향까지', () => {
    const r = cmp(three(HOME), three([HOME[0]!, at(50, 3, 4), HOME[2]!]));
    const m = one(r);
    expect([m.what, m.kind, m.def, m.placed]).toEqual([CMP.MOVED, 'component', '문짝', 1]);
    expect(m.moved).toBeCloseTo(5 * MM, 9);
    expect(m.shift!.map((v) => Math.round(v * 1000) / 1000)).toEqual([0, 3 * MM, 4 * MM].map((v) => Math.round(v * 1000) / 1000));
    expect([m.turn, m.size, m.mirror]).toEqual([undefined, undefined, undefined]);
    expect(r.same).toBe(3);
    // 상자: 앞 자리와 지금 자리를 함께(장면 단위 mm)
    expect(m.box!.min.map(Math.round)).toEqual([1270, 0, 0]);
    expect(m.box!.max.map((v) => Math.round(v * 10) / 10)).toEqual([1524, 584.2, 863.6]);
    // 허용치(0.1 mm) 안쪽은 옮긴 것이 아니다
    expect(cmp(three(HOME), three([HOME[0]!, at(50 + 0.09 / MM, 0, 0), HOME[2]!])).rows).toEqual([]);
    expect(cmp(three(HOME), three([HOME[0]!, at(50 + 0.2 / MM, 0, 0), HOME[2]!])).rows).toHaveLength(1);
  });

  it('돌린 각·거울·배율을 나눠 적는다', () => {
    // 상자 가운데(5, 10)를 두고 제자리에서 30° 돌림
    const c = Math.cos(Math.PI / 6);
    const spin = at(50 + 5 - (5 * c - 10 * 0.5), 10 - (5 * 0.5 + 10 * c), 0, 30);
    const t = one(cmp(three(HOME), three([HOME[0]!, spin, HOME[2]!])));
    expect([t.what, t.axis, t.moved, t.mirror]).toEqual([CMP.MOVED, 'Z', undefined, undefined]);
    expect(t.turn).toBeCloseTo(30, 9);
    expect(one(cmp(three(HOME), three([HOME[0]!, at(50, 0, 0, -90), HOME[2]!]))).turn).toBeCloseTo(-90, 9);
    expect(Math.abs(one(cmp(three(HOME), three([HOME[0]!, at(50, 0, 0, 180), HOME[2]!]))).turn!)).toBeCloseTo(180, 9);
    const mirror = one(cmp(three(HOME), three([HOME[0]!, at(60, 0, 0, 0, [-1, 1, 1]), HOME[2]!])));
    expect([mirror.what, mirror.mirror, mirror.turn, mirror.size, mirror.moved]).toEqual([CMP.MOVED, true, undefined, undefined, undefined]);
    const s = one(cmp(three(HOME), three([HOME[0]!, at(50, 0, 0, 0, [2, 1, 1]), HOME[2]!])));
    expect(s.what).toBe(CMP.SIZE | CMP.MOVED);
    expect(s.size!.map((v) => v.map((x) => Math.round(x * 10) / 10))).toEqual([[254, 508, 762], [508, 508, 762]]);
    expect(s.turn).toBeUndefined();
  });

  it('정의의 면 하나를 빼면 놓인 것 셋이 한 줄이고, 바뀐 면만 칠한다', () => {
    const b = three(HOME);
    b.defs![0]![1] = box([10, 20, 30], [0, 0, 0], { skip: 1 });
    const r = cmp(three(HOME), b);
    const s = one(r);
    expect([s.what, s.def, s.placed, s.nodes]).toEqual([CMP.SHAPE, '문짝', 3, [0, 1, 2]]);
    expect(s.shape).toMatchObject({ faces: [6, 5], edges: [12, 12], lost: [1, 0], got: [0, 0] });
    expect(s.shape!.area.map((v) => Math.round(v))).toEqual([2200, 2000].map((v) => Math.round(v * MM * MM)));
    expect(s.shape!.volume).toBeUndefined();
    // 빠진 윗면 셋(앞뒤로 띄워 두 벌 = 삼각형 넷씩), 노드는 가리지 않는다
    expect([r.layers.rem.indices.length / 3, r.layers.add.indices.length, r.hide]).toEqual([6, 0, []]);
    // 모형을 키운 것: 부피까지
    b.defs![0]![1] = box([10, 20, 31]);
    expect(one(cmp(three(HOME), b)).shape!.volume!.map((v) => Math.round(v / MM ** 3))).toEqual([6000, 6200]);
  });

  it('면 재질만 바뀌면 그 면 수와 이름을 적는다', () => {
    const s = (front: (k: number) => number): Spec => ({ ...three(HOME), mats: { 1: '나무', 2: '유리' }, defs: [['문짝', box([10, 20, 30], [0, 0, 0], { front })], ['몸통', box([5, 5, 5])]] });
    const r = one(cmp(s(() => 1), s((k) => (k === 1 ? 2 : 1))));
    expect([r.what, r.faces, r.mat, r.placed]).toEqual([CMP.MATERIAL, 1, ['나무', '유리'], 3]);
    // 재질 자체의 색
    const c = one(cmp({ ...s(() => 1), mats: { 1: '나무#804020', 2: '유리' } }, { ...s(() => 1), mats: { 1: '나무#805020', 2: '유리#ff0000' } }));
    expect([c.kind, c.name, c.color]).toEqual(['mat', '나무', ['#804020', '#805020']]);
  });

  it('하나 지우고 하나 더한 것: 번호가 있으면 빠짐과 더해짐, 번호가 없고 하나씩만 남으면 옮긴 것', () => {
    const id = (...n: number[]): Opt[] => n.map((pid) => ({ pid }));
    const moved = [HOME[0]!, HOME[2]!, at(200, 0, 0)];
    const r = cmp(three(HOME, id(11, 12, 13)), three(moved, id(11, 13, 99)));
    expect(r.rows.map((x) => [x.what, x.def])).toEqual([[CMP.ADDED, '문짝'], [CMP.REMOVED, '문짝']]);
    expect([r.ids, r.rows[0]!.nodes, r.rows[1]!.nodes, r.hide]).toEqual([true, [2], [], [2]]);
    // 빠진 것은 점선(실선보다 짧은 토막), 더해진 것은 실선 모서리 12개
    expect(r.layers.add.edges.length / 6).toBe(12);
    expect(r.layers.rem.edges.length / 6).toBeGreaterThan(24);
    expect(one(cmp(three(HOME), three(moved))).what).toBe(CMP.MOVED);
    // 번호가 있으면 여럿을 제각각 옮겨도 짝이 선다
    const all = cmp(three(HOME, id(11, 12, 13)), three([at(7, 0, 0), at(50, 9, 0), at(100, 0, 11)], id(11, 12, 13)));
    expect(all.rows.map((x) => [x.what, Math.round(x.moved! / MM)])).toEqual([[CMP.MOVED, 7], [CMP.MOVED, 9], [CMP.MOVED, 11]]);
    // 번호가 없으면 우기지 않는다
    const loose = cmp(three(HOME), three([at(7, 0, 0), at(50, 9, 0), at(100, 0, 11)]));
    expect(loose.rows.map((x) => x.what).sort((p, q) => p - q)).toEqual([1, 1, 1, 2, 2, 2]);
  });

  it('GUID만 이어지는 옛 파일도 지운 것과 새로 놓은 것을 옮긴 것으로 읽지 않는다', () => {
    const id = (...n: string[]): Opt[] => n.map((guid) => ({ guid }));
    const r = cmp(three(HOME, id('가', '나', '다')), three([HOME[0]!, HOME[2]!, at(200, 0, 0)], id('가', '다', '라')));
    expect(r.rows.map((x) => [x.what, x.def])).toEqual([[CMP.ADDED, '문짝'], [CMP.REMOVED, '문짝']]);
    // 저장할 때마다 GUID가 새로 매겨진 파일은 하나씩 남은 것을 옮긴 것으로 본다
    expect(one(cmp(three(HOME, id('가', '나', '다')), three([HOME[0]!, HOME[2]!, at(200, 0, 0)], id('라', '마', '바')))).what).toBe(CMP.MOVED);
  });

  it('번호가 우연히 같은 다른 정의끼리는 짝짓지 않는다', () => {
    const r = cmp({ defs: [['의자', box10()]], root: with_(none(), [put(1, at(0, 0, 0), { pid: 7 })]) }, { defs: [['책상', box([90, 40, 30])]], root: with_(none(), [put(1, at(0, 0, 0), { pid: 7 })]) });
    expect(r.rows.map((x) => [x.what, x.def])).toEqual([[CMP.ADDED, '책상'], [CMP.REMOVED, '의자']]);
  });

  it('원점이 통째로 옮겨지면 한 줄이고, 그 위에서 또 옮긴 것만 따로', () => {
    const shift = (m: Float64Array): Float64Array => m.map((v, i) => v + (i === 12 ? 1000 : i === 13 ? -50 : 0));
    const all = (m: Float64Array[], o: P3 = [0, 0, 0], d = [0, 0]): Spec => ({ defs: three(HOME).defs!, root: with_(box([3, 3, 3], [300 + o[0], o[1], 0]), [...m.map((x) => put(1, x)), put(2, at(d[0]!, 100 + d[1]!, 0))]) });
    const r = one(cmp(all(HOME), all(HOME.map(shift), [1000, -50, 0], [1000, -50])));
    expect([r.kind, r.what, r.turn]).toEqual(['whole', CMP.MOVED, undefined]);
    expect(r.shift!.map((v) => Math.round(v / MM))).toEqual([1000, -50, 0]);
    const more = cmp(all(HOME), all([shift(HOME[0]!), shift(at(50, 0, 7)), shift(HOME[2]!)], [1000, -50, 0], [1000, -50]));
    expect(more.rows.map((x) => [x.kind, Math.round(x.moved! / MM)])).toEqual([['whole', 1001], ['component', 7]]);
    // 그룹 밖 형상뿐인 모형도
    expect(one(cmp({ root: box10() }, { root: box([10, 20, 30], [40, 0, 0]) })).kind).toBe('whole');
    // 한 줄로 늘어선 되풀이에서 하나를 지우고 끝에 더한 것은 통째로 옮긴 것이 아니다(제자리에 남은 것이 있다)
    expect(cmp(three(HOME), three([at(50, 0, 0), at(100, 0, 0), at(150, 0, 0)])).rows.every((x) => x.kind !== 'whole')).toBe(true);
  });

  it('바깥 그룹만 옮기면 한 줄이고, 여러 번 놓인 정의 안에서 바뀐 것은 놓인 수를 적는다', () => {
    const s = (outer: Float64Array, inner: Float64Array): Spec => ({
      defs: [['Group#1', with_(none(), [put(2, inner, { name: '손잡이' }), put(2, at(0, 40, 0))]), 'group'], ['부품', box([2, 2, 2])]],
      root: with_(none(), [grp(1, outer, { name: '문 세트' }), grp(1, at(0, 300, 0)), put(2, at(0, -50, 0))]),
    });
    const out = one(cmp(s(at(0, 0, 0), at(0, 0, 0)), s(at(30, 0, 0), at(0, 0, 0))));
    expect([out.kind, out.name, out.path, Math.round(out.moved! / MM)]).toEqual(['group', '문 세트', [], 30]);
    const r = cmp(s(at(0, 0, 0), at(0, 0, 0)), s(at(0, 0, 0), at(0, 0, 6)));
    const i = one(r);
    expect([i.name, i.def, i.placed, i.path, i.nodes.length]).toEqual(['손잡이', '부품', 2, ['문 세트'], 2]);
    expect(r.count).toEqual([7, 7]);
  });

  it('정의의 축만 바꾼 것은 달라진 것이 아니고, 고친 그룹은 겹친 만큼으로 짝짓는다', () => {
    const axes = (o: P3, m: Float64Array[]): Spec => ({ defs: [['문짝', box([10, 20, 30], o)]], root: with_(none(), m.map((x) => put(1, x))) });
    expect(cmp(axes([0, 0, 0], [at(0, 0, 0), at(50, 0, 0, 90)]), axes([-4, 0, 0], [at(4, 0, 0), at(50, 4, 0, 90)])).rows).toEqual([]);
    // 그룹을 다시 만들어 원점·정의 이름이 달라졌고 조금 커졌다
    const g = (n: string, e: SkpEntities, m: Float64Array): Spec => ({ defs: [[n, e, 'group'], ['몸통', box([5, 5, 5])]], root: with_(none(), [grp(1, m), put(2, at(0, 100, 0))]) });
    const r = one(cmp(g('Group#1', box10(), at(0, 0, 0)), g('Group#9', box([12, 20, 30], [-5, 0, 0]), at(5, 0, 0))));
    expect(r.kind).toBe('group');
    expect(r.what & CMP.SHAPE).toBeTruthy();
    // 멀리 떨어진 다른 크기의 그룹은 빠짐과 더해짐
    expect(cmp(g('Group#1', box10(), at(0, 0, 0)), g('Group#9', box([12, 21, 33]), at(500, 0, 0))).rows.map((x) => x.what)).toEqual([CMP.ADDED, CMP.REMOVED]);
  });

  it('그룹 밖 형상: 하나 빼고 하나 그린 면만, 노드 없이', () => {
    const a: Spec = { ...three(HOME), root: with_(box([3, 3, 3], [300, 0, 0]), three(HOME).root.instances) };
    const b: Spec = { ...three(HOME), root: with_(box([3, 3, 4], [300, 0, 0]), three(HOME).root.instances) };
    const r = one(cmp(a, b));
    expect([r.kind, r.what, r.nodes]).toEqual(['loose', CMP.SHAPE, []]);
    expect(r.shape).toMatchObject({ lost: [5, 8], got: [5, 8] });
    expect(r.box!.min.map((v) => Math.round(v * 10) / 10)).toEqual([7620, 0, 0]);
  });

  it('노드 차례가 앱이 연 장면의 나무와 같고, 큰 좌표에서도 덧그림 자리가 맞는다', () => {
    const far = 1e5;
    const RING = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]];
    const cube: Ents = { pts: [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? 2 : 0, i & 2 ? 2 : 0, i & 4 ? 2 : 0]), faces: RING.map((l) => ({ loops: [l] })) };
    const go = (x: number, y: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, 0, 1];
    const build = (x: number): Model => ({
      defs: [{ name: '부품', kind: 'component', ents: cube }, { name: 'Group#1', kind: 'group', ents: { insts: [{ kind: 'component', def: 0, m: go(0, 9), name: '그대로' }, { kind: 'component', def: 0, m: go(x, 0), name: '옮길 것' }] } }],
      root: { insts: [{ kind: 'component', def: 0, m: go(far - 20, 0), name: '밖' }, { kind: 'group', def: 1, m: go(far, 0), name: '안' }] },
      options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
    });
    const read = (bytes: Uint8Array): { model: SkpModel; materials: Map<string, SkpMaterialInfo> } => {
      let got: { model: SkpModel; materials: Map<string, SkpMaterialInfo> } | null = null;
      const empty = skpToScene(bytes, { takeModel: (m, materials) => (got = { model: m, materials }) });
      expect([empty.meshes.length, empty.lines.length]).toEqual([0, 0]);
      return got!;
    };
    // 2021 이후와 2020 이하, 그리고 서로 다른 형식끼리
    for (const [w, v] of [[vffOf, vffOf], [mfcOf, mfcOf], [mfcOf, vffOf]] as const) {
      const r = compareModels(read(w(build(0))), read(v(build(8))));
      const m = one(r);
      const tree = skpToScene(v(build(8)), { outline: true, extras: true }).meta!['tree'] as SkpTree;
      expect([m.what, m.nodes.map((n) => tree.names[n]), Math.round(m.moved! / MM)]).toEqual([CMP.MOVED, ['옮길 것'], 8]);
      const xs = Array.from(r.layers.chg.positions.filter((_, i) => i % 3 === 0), (x) => x + r.origin[0]);
      expect([Math.min(...xs), Math.max(...xs)].map((x) => Math.round(x * 100) / 100)).toEqual([(far + 8) * MM, (far + 10) * MM].map((x) => Math.round(x * 100) / 100));
      expect(Math.round(m.box!.min[0])).toBe(far * MM);
    }
  });
});
