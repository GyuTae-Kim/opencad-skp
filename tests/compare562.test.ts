/**
 * 562차: 앞 판과 견주기 — 문자·치수·단면 평면·보조선과 장면(src/comparenotes.ts). 답을 아는 합성 모형 짝으로 본다(좌표는 인치, 결과는 mm).
 */
import { describe, expect, it } from 'vitest';
import { CMP, compareModels, type CmpResult, type CmpRow } from '../src/compare';
import { partOf } from '../src/comparetypes';
import { notesOf, pairNotes } from '../src/comparenotes';
import { edgesFrom, facesFrom, pointsFrom } from '../src/entities';
import { FLAG_HIDDEN, type SkpCamera, type SkpDefinition, type SkpDimension, type SkpEntities, type SkpGuide, type SkpModel, type SkpPage, type SkpSectionPlane, type SkpText } from '../src/model';

const MM = 25.4;
type P3 = [number, number, number];
type Notes = Pick<SkpEntities, 'texts' | 'dimensions' | 'guides' | 'sections'>;
/** 한 변 40인치 상자 */
const cube = (notes: Notes = {}, w = 40): SkpEntities => {
  const pts = Array.from({ length: 8 }, (_, i) => [i & 1 ? w : 0, i & 2 ? 40 : 0, i & 4 ? 40 : 0]).flat();
  const rings: [number[], P3][] = [[[0, 2, 3, 1], [0, 0, -1]], [[4, 5, 7, 6], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 6, 7, 3], [0, 1, 0]], [[0, 4, 6, 2], [-1, 0, 0]], [[1, 3, 7, 5], [1, 0, 0]]];
  const edges = [[0, 1], [1, 3], [3, 2], [2, 0], [4, 5], [5, 7], [7, 6], [6, 4], [0, 4], [1, 5], [2, 6], [3, 7]].map(([a, b]) => ({ a: a!, b: b!, flags: 6 }));
  return { points: pointsFrom(pts), faces: facesFrom(rings.map(([l, normal]) => ({ loops: [l], normal, flags: 6 }))), edges: edgesFrom(edges), instances: [], ...notes };
};
const at = (x: number, y: number, z: number, deg = 0): Float64Array => {
  const [c, n] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return Float64Array.of(c, n, 0, 0, -n, c, 0, 0, 0, 0, 1, 0, x, y, z, 1);
};
const TAGS = ['Layer0', '가구', '치수선', '벽'];
/** root: 뿌리에 바로 놓은 주석. defs: 상자 정의와 그 배치들 */
function model(root: Notes = {}, o: { defs?: [SkpEntities, ...Float64Array[]][]; pages?: Partial<SkpPage>[]; tags?: string[]; loose?: SkpEntities } = {}): SkpModel {
  const tags = o.tags ?? TAGS;
  const defs = o.defs ?? [];
  const definitions = new Map<number, SkpDefinition>(defs.map(([e], i) => [i + 1, { id: i + 1, name: `장${i + 1}`, entities: e, kind: 'component' }]));
  const base = o.loose ?? cube();
  let pid = 100;
  return {
    materials: new Map(),
    layers: new Map(tags.map((t, i) => [i + 1, t])),
    tags: tags.map((name, i) => ({ id: i + 1, name, visible: true, sceneHidden: false })),
    defaultLayer: 1,
    definitions,
    root: { ...base, ...root, instances: defs.flatMap(([, ...m], i) => m.map((matrix) => ({ definition: i + 1, matrix, flags: 6, kind: 'component' as const, name: `장 ${++pid}`, pid }))) },
    lengthUnit: 2,
    counts: { vertices: 0, edges: 0, faces: 0, instances: 0 },
    warnings: [],
    pages: (o.pages ?? []).map((p, i) => ({ name: `장면 ${i + 1}`, description: '', flags: 0x21, hiddenIds: [], hiddenTags: [], sectionIds: [], ...p })),
  } as unknown as SkpModel;
}
const cmp = (a: SkpModel, b: SkpModel): CmpResult => compareModels({ model: a, materials: new Map() }, { model: b, materials: new Map() });
/** 달라진 줄을 한 줄 글로: 갈래·비트·이름 */
const brief = (r: CmpResult): string[] => r.rows.map((x) => `${x.kind} ${Object.entries(CMP).filter(([, b]) => x.what & b).map(([k]) => k).join('+')} ${x.name}`.trim());
const one = (r: CmpResult): CmpRow => {
  expect(brief(r)).toHaveLength(1);
  return r.rows[0]!;
};

const text = (t: string, point: P3, o: Partial<SkpText> = {}): SkpText => ({ flags: 6, text: t, point, ...o });
const dim = (start: P3, end: P3, o: Partial<SkpDimension> = {}): SkpDimension => ({ flags: 6, kind: 'linear', text: '', start, end, offset: [0, -6, 0], ...o });
const cut = (plane: [number, number, number, number], name = '', o: Partial<SkpSectionPlane> = {}): SkpSectionPlane => ({ flags: 6, plane, name, symbol: '', active: false, ...o });
const line = (point: P3, direction: P3, o: Partial<SkpGuide> = {}): SkpGuide => ({ flags: 6, kind: 'line', point, direction, ...o });
const cam = (o: Partial<SkpCamera> = {}): SkpCamera => ({ eye: [100, -200, 80], target: [20, 20, 20], up: [0, 0, 1], perspective: true, fov: 35, twoPoint: false, ...o });
const R = Math.SQRT1_2;
const many = (): Notes => ({
  texts: [text('싱크대', [10, 0, 40], { leader: [5, -5, 12], pid: 11 }), text('싱크대', [30, 0, 40], { leader: [5, -5, 12], pid: 12 }), { flags: 6, text: '도면 제목', screen: [0.1234567, 0.05], pid: 13 }],
  dimensions: [dim([0, 0, 0], [40, 0, 0], { pid: 21 }), dim([0, 0, 0], [0, 0, 40], { text: '높이 <>', pid: 22 }), { flags: 6, kind: 'diameter', text: '', center: [20.123456, 20, 40], arcPoint: [25.123456, 20, 40], attach: [15.123456, 20, 40], pid: 23 }],
  guides: [line([7.7654321, 0, 0], [R, R, 0], { pid: 31 }), line([0, 0, 33], [1, 0, 0], { pid: 32 }), { flags: 6, kind: 'point', point: [1.2345678, 2, 3], pid: 33 }, line([0, 0, 0], [1, 0, 0], { start: [0, 5, 5], end: [30, 5, 5], pid: 34 })],
  sections: [cut([0, 1, 0, -20], '정면', { pid: 41 }), cut([R, R, 0, -31.123456], '비스듬', { pid: 42 })],
});

describe('같은 것(562차)', () => {
  const pages = (): Partial<SkpPage>[] => [{ name: '정면', pid: 51, camera: cam(), hiddenTags: [2] }, { name: '평면', pid: 52, camera: cam({ perspective: false, height: 120, eye: [20, 20, 300], target: [20, 20, 0], up: [0, 1, 0] }) }];
  it('같은 모형 둘은 줄이 없다', () => {
    expect(brief(cmp(model(many(), { pages: pages() }), model(many(), { pages: pages() })))).toEqual([]);
  });
  // 번호가 있어도 없어도, 어느 쪽이 반올림한 파일이어도
  it.each([3, 4, 5].flatMap((d) => [true, false].map((ids) => [d, ids] as const)))('좌표를 소수 %i자리로 적은 파일과도(영구 번호 %s) 줄이 없다', (digits, ids) => {
    const round = <T,>(v: T): T => (typeof v === 'number' ? (Number(v.toFixed(digits)) as T) : Array.isArray(v) ? (v.map(round) as T) : v && typeof v === 'object' ? (Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) as T) : v);
    const strip = <T extends { pid?: number }>(l: T[] | undefined): T[] => (l ?? []).map((x) => (ids ? x : { ...x, pid: 0 }));
    const m = many();
    const bare: Notes = { texts: strip(m.texts), dimensions: strip(m.dimensions), guides: strip(m.guides), sections: strip(m.sections) };
    const [a, b] = [model(bare, { pages: pages() }), model(round(bare), { pages: round(pages()) })];
    expect(brief(cmp(a, b))).toEqual([]);
    expect(brief(cmp(b, a))).toEqual([]);
  });
  it('글 자리가 0.1 mm 안으로만 움직인 것은 같고, 0.2 mm는 옮긴 것이다', () => {
    const put = (mm: number): SkpModel => model({ texts: [text('문', [10 + mm / MM, 0, 0], { pid: 1 })] });
    expect(brief(cmp(put(0), put(0.09)))).toEqual([]);
    const r = one(cmp(put(0), put(0.2)));
    expect(r.what).toBe(CMP.MOVED);
    expect(r.moved).toBeCloseTo(0.2, 6);
  });
  it('두 끝을 바꿔 적은 보조선, 뒤집힌 방향·다른 점으로 적은 끝없는 보조선, 이름만 비운 치수 글은 같다', () => {
    const a = model({ guides: [line([0, 0, 0], [1, 0, 0], { start: [0, 5, 5], end: [30, 5, 5] }), line([0, 0, 33], [1, 0, 0])], dimensions: [dim([0, 0, 0], [40, 0, 0], { text: '<>' })] });
    const b = model({ guides: [line([0, 0, 0], [1, 0, 0], { start: [30, 5, 5], end: [0, 5, 5] }), line([25, 0, 33], [-1, 0, 0])], dimensions: [dim([0, 0, 0], [40, 0, 0])] });
    expect(brief(cmp(a, b))).toEqual([]);
  });
  it('바깥 그룹만 옮기면 안쪽 주석은 줄이 아니고, 통째로 옮긴 모형의 주석도 줄이 아니다', () => {
    const inner = cube(many());
    const a = model({}, { defs: [[inner, at(0, 0, 0), at(100, 0, 0)]] });
    const b = model({}, { defs: [[inner, at(0, 0, 0), at(120, 30, 0, 90)]] });
    expect(cmp(a, b).rows.map((r) => r.kind)).toEqual(['component']);
    const shift = (n: Notes): Notes => {
      const go = (p: P3): P3 => [p[0] + 1000, p[1], p[2]];
      return {
        texts: n.texts!.map((t) => (t.point ? { ...t, point: go(t.point as P3) } : t)),
        dimensions: n.dimensions!.map((d) => ({ ...d, ...Object.fromEntries((['start', 'end', 'center', 'arcPoint', 'attach'] as const).filter((k) => d[k]).map((k) => [k, go(d[k] as P3)])) })),
        guides: n.guides!.map((g) => ({ ...g, point: go(g.point as P3), ...(g.start ? { start: go(g.start as P3), end: go(g.end as P3) } : {}) })),
        sections: n.sections!.map((s) => ({ ...s, plane: [s.plane[0], s.plane[1], s.plane[2], s.plane[3] - 1000 * s.plane[0]] })),
      };
    };
    const box = cube();
    const far = cube();
    for (let i = 0; i < far.points.length; i += 3) far.points[i]! += 1000;
    const all = (dx: number, n: Notes, loose: SkpEntities): SkpModel => model(n, { loose, defs: [[box, at(dx, 0, 100), at(dx + 60, 0, 100), at(dx, 90, 100)]], pages: [{ camera: cam() }] });
    expect(cmp(all(0, many(), cube()), all(1000, shift(many()), far)).rows.map((r) => r.kind)).toEqual(['whole']);
  });
});

describe('달라진 주석', () => {
  const base = (): Notes => many();
  const edit = (f: (n: Notes) => void): CmpResult => {
    const n = base();
    f(n);
    return cmp(model(base()), model(n));
  };
  it('글을 고친 문자·옮긴 문자·지시선만 옮긴 문자', () => {
    const t = one(edit((n) => (n.texts![0] = { ...n.texts![0]!, text: '개수대' })));
    expect([t.kind, t.what, t.text, t.name]).toEqual(['text', CMP.TEXT, ['싱크대', '개수대'], '개수대']);
    const m = one(edit((n) => (n.texts![0] = { ...n.texts![0]!, point: [10, 0, 50] })));
    expect([m.what, m.moved, m.shift!.map((v) => Math.round(v))]).toEqual([CMP.MOVED, expect.closeTo(254, 6), [0, 0, 254]]);
    const l = one(edit((n) => (n.texts![0] = { ...n.texts![0]!, leader: [5, -5, 16] })));
    expect([l.what, l.moved, l.shift]).toEqual([CMP.MOVED, expect.closeTo(4 * MM, 6), undefined]);
    expect(brief(edit((n) => (n.texts![2] = { ...n.texts![2]!, screen: [0.6, 0.05] })))).toEqual(['text MOVED 도면 제목']);
  });
  it('치수는 잰 값 앞뒤를 적고, 적은 글이 바뀐 것과 가른다', () => {
    const d = one(edit((n) => (n.dimensions![0] = dim([0, 0, 0], [44, 0, 0], { pid: 21 }))));
    expect([d.kind, d.what, d.value]).toEqual(['dim', CMP.SIZE | CMP.MOVED, [expect.closeTo(1016, 6), expect.closeTo(1117.6, 6)]]);
    const off = one(edit((n) => (n.dimensions![0] = dim([0, 0, 0], [40, 0, 0], { pid: 21, offset: [0, -9, 0] }))));
    expect([off.what, off.value]).toEqual([CMP.MOVED, undefined]);
    const t = one(edit((n) => (n.dimensions![1] = { ...n.dimensions![1]!, text: '약 1 m' })));
    expect([t.what, t.text]).toEqual([CMP.TEXT, ['높이 <>', '약 1 m']]);
    const r = one(edit((n) => (n.dimensions![2] = { ...n.dimensions![2]!, arcPoint: [26.123456, 20, 40], attach: [14.123456, 20, 40] })));
    expect(r.value).toEqual([expect.closeTo(254, 6), expect.closeTo(304.8, 6)]);
  });
  it('단면 평면은 옮긴 거리·돌린 각·이름, 보조선은 옮긴 거리', () => {
    const s = one(edit((n) => (n.sections![0] = { ...n.sections![0]!, plane: [0, 1, 0, -24] })));
    expect([s.kind, s.name, s.what, s.moved]).toEqual(['section', '정면', CMP.MOVED, expect.closeTo(4 * MM, 6)]);
    const a = (10 * Math.PI) / 180;
    const t = one(edit((n) => (n.sections![0] = { ...n.sections![0]!, plane: [Math.sin(a), Math.cos(a), 0, -20] })));
    expect([t.what, t.turn, t.moved]).toEqual([CMP.MOVED, expect.closeTo(10, 6), undefined]);
    const n = one(edit((x) => (x.sections![0] = { ...x.sections![0]!, name: '앞' })));
    expect([n.what, n.rename]).toEqual([CMP.NAME, ['정면', '앞']]);
    // 뒤집은 단면은 남는 쪽이 바뀐다
    expect(one(edit((x) => (x.sections![0] = { ...x.sections![0]!, plane: [0, -1, 0, 20] }))).turn).toBeCloseTo(180, 6);
    const g = one(edit((x) => (x.guides![1] = { ...x.guides![1]!, point: [0, 0, 35] })));
    expect([g.kind, g.moved]).toEqual(['guide', expect.closeTo(2 * MM, 6)]);
  });
  it('더해짐과 빠짐, 태그·숨김, 하나씩만 남은 같은 글은 옮긴 것', () => {
    expect(brief(edit((n) => n.texts!.splice(1, 1)))).toEqual(['text REMOVED 싱크대']);
    const add = one(edit((n) => n.dimensions!.push(dim([0, 40, 0], [40, 40, 0], { pid: 99 }))));
    expect([add.what, add.value]).toEqual([CMP.ADDED, [expect.closeTo(1016, 6)]]);
    const h = one(edit((n) => (n.texts![0] = { ...n.texts![0]!, flags: 6 | FLAG_HIDDEN, layer: 2 })));
    expect([h.what, h.tag, h.hidden, h.off]).toEqual([CMP.TAG | CMP.HIDDEN, ['', '가구'], [false, true], true]);
    // 번호가 없는 옛 파일
    const old = (p: P3): SkpModel => model({ texts: [text('냉장고', p), text('문', [1, 1, 1])] });
    expect(brief(cmp(old([0, 0, 0]), old([9, 9, 9])))).toEqual(['text MOVED 냉장고']);
    const two = (z: number): SkpModel => model({ texts: [text('문', [0, 0, z]), text('문', [9, 0, z])] });
    expect(brief(cmp(two(0), two(5)))).toEqual(['text ADDED 문', 'text ADDED 문', 'text REMOVED 문', 'text REMOVED 문']);
  });
  it('우연히 번호가 같은 다른 문자는 짝짓지 않는다', () => {
    const a = model({ texts: [text('가', [0, 0, 0], { pid: 5 })] });
    const b = model({ texts: [text('나', [30, 0, 0], { pid: 5 })] });
    expect(brief(cmp(a, b))).toEqual(['text ADDED 나', 'text REMOVED 가']);
  });
  it('그룹 안의 주석은 감싼 그룹과 놓인 수를 적고, 덧그림이 그 자리에 놓인다', () => {
    const inside = (t: string): SkpEntities => cube({ texts: [text(t, [10, 0, 40], { pid: 7 })] });
    const r = cmp(model({}, { defs: [[inside('앞'), at(0, 0, 0), at(100, 0, 0)]] }), model({}, { defs: [[inside('뒤'), at(0, 0, 0), at(100, 0, 0)]] }));
    const x = one(r);
    expect([x.kind, x.path, x.placed, x.nodes]).toEqual(['text', ['장 101'], 2, [0, 1]]);
    // 장면은 mm: 두 자리의 붙는 점을 모두 감싼다
    expect(x.box!.min[0]).toBeLessThan(254);
    expect(x.box!.max[0]).toBeGreaterThan(110 * MM);
    expect(r.layers.chg.edges.length).toBeGreaterThan(0);
    // 그룹은 그대로 보인다(문서 쪽을 가리지 않는다)
    expect(r.hide).toEqual([]);
  });
  it('옮긴 보조선은 지금 자리를 실선으로, 앞 자리와 빠진 것은 점선으로 그린다', () => {
    const g = (z: number): Notes => ({ guides: [line([0, 0, 20], [1, 0, 0], { pid: 3 }), line([0, 0, z], [1, 0, 0], { pid: 4 }), line([0, 0, 60], [0, 1, 0], { pid: 5 })] });
    const now = g(50);
    now.guides!.pop();
    const { chg, old, rem } = cmp(model(g(45)), model(now)).layers;
    expect(chg.edges.length).toBe(6);
    for (const l of [old, rem]) expect(l.edges.length).toBeGreaterThan(6 * 10);
  });
  it('형상 줄이 먼저고 주석과 장면이 뒤다 — 주석이 많아도 그룹 줄이 묻히지 않는다', () => {
    const a = model({ texts: [text('가', [0, 0, 0])] }, { defs: [[cube(), at(0, 0, 0)], [cube({}, 30), at(0, 90, 0)]], pages: [{}] });
    const b = model({ texts: Array.from({ length: 30 }, (_, i) => text(`새 글 ${i}`, [i, 9, 0])) }, { defs: [[cube(), at(0, 0, 0)], [cube({}, 30), at(0, 95, 0)]], pages: [{}, { name: '새 장면' }] });
    const kinds = cmp(a, b).rows.map(partOf);
    expect(kinds).toEqual(['shape', ...Array(31).fill('note'), 'scene']);
  });
  it('한 자리에 똑같은 글이 아주 많아도 뭉치 하나로 찾는다', () => {
    const at0 = (d: number): Notes => ({ texts: Array.from({ length: 3000 }, () => text('겹침', [d, 0, 0])) });
    const [A, B] = [notesOf(cube(at0(0)), null), notesOf(cube(at0(0.001)), null)];
    // 자리를 견주는 셈이 짝 수만큼 되풀이되지 않는다: 점을 읽는 횟수를 센다
    let reads = 0;
    for (const n of [...A, ...B]) {
      const p = n.at[0]!;
      Object.defineProperty(n, 'at', { get: () => (reads++, [p]) });
    }
    expect(pairNotes(A, B, false).every(([x, y]) => x && y)).toBe(true);
    expect(reads).toBeLessThan(20 * 6000);
  });
});

describe('장면', () => {
  const P = (o: Partial<SkpPage> = {}): Partial<SkpPage> => ({ name: '정면', pid: 51, camera: cam(), ...o });
  const go = (a: Partial<SkpPage>[], b: Partial<SkpPage>[]): CmpResult => cmp(model({}, { pages: a }), model({}, { pages: b }));
  it('더해짐·빠짐·이름·카메라', () => {
    expect(brief(go([P()], [P(), P({ name: '뒤', pid: 52 })]))).toEqual(['scene ADDED 뒤']);
    expect(brief(go([P(), P({ name: '뒤', pid: 52 })], [P()]))).toEqual(['scene REMOVED 뒤']);
    const n = one(go([P()], [P({ name: '앞' })]));
    expect([n.what, n.rename]).toEqual([CMP.NAME, ['정면', '앞']]);
    expect(one(go([P()], [P({ camera: cam({ eye: [110, -200, 80] }) })])).what).toBe(CMP.VIEW);
    expect(one(go([P()], [P({ camera: cam({ fov: 50 }) })])).what).toBe(CMP.VIEW);
    expect(one(go([P()], [P({ camera: cam({ perspective: false, height: 100 }) })])).what).toBe(CMP.VIEW);
  });
  it('화면에 같은 그림이 나오는 카메라는 같다: 대상점만 다른 원근, 보는 방향으로 물러난 평행', () => {
    const eye: P3 = [100, -200, 80];
    const toward = (t: number): P3 => [eye[0] + (20 - eye[0]) * t, eye[1] + (20 - eye[1]) * t, eye[2] + (20 - eye[2]) * t];
    expect(brief(go([P()], [P({ camera: cam({ target: toward(0.4) }) })]))).toEqual([]);
    const flat = { perspective: false, height: 100 };
    expect(brief(go([P({ camera: cam(flat) })], [P({ camera: cam({ ...flat, eye: toward(-0.5) }) })]))).toEqual([]);
    expect(brief(go([P({ camera: cam(flat) })], [P({ camera: cam({ ...flat, height: 90 }) })]))).toEqual(['scene VIEW 정면']);
  });
  it('보이는 태그: 새로 보이는 것과 새로 숨긴 것을 적고, 한쪽에만 있는 태그는 장면이 바뀐 것이 아니다', () => {
    const r = one(go([P({ hiddenTags: [1] })], [P({ hiddenTags: [2, 3] })]));
    expect([r.what, r.seen, r.unseen]).toEqual([CMP.SHOW, ['가구'], ['치수선', '벽']]);
    const more = model({}, { pages: [P({ hiddenTags: [4] })], tags: [...TAGS, '새 태그'] });
    expect(brief(cmp(model({}, { pages: [P()] }), more))).toEqual([]);
    // 태그를 기억하지 않는 장면
    expect(brief(go([P({ flags: 1, hiddenTags: [1] })], [P({ flags: 1, hiddenTags: [2] })]))).toEqual([]);
  });
  it('폴더째 숨긴 태그도 숨긴 것으로 센다', () => {
    const m = (hiddenFolders: number[]): SkpModel => {
      const x = model({}, { pages: [P({ hiddenFolders })] });
      x.tagFolders = [{ name: '바깥', visible: true, parent: -1 }, { name: '안', visible: true, parent: 0 }];
      x.tags![1]!.folder = 1;
      return x;
    };
    expect(one(cmp(m([]), m([0]))).unseen).toEqual(['가구']);
  });
  it('주석 줄의 노드는 든 그룹의 나무 노드다', () => {
    const tree = (r: CmpResult): number[] => r.rows[0]!.nodes;
    const e = (z: number): SkpEntities => cube({ guides: [{ flags: 6, kind: 'point', point: [0, 0, z], pid: 3 }] });
    const m = (z: number): SkpModel => model({}, { defs: [[cube({}, 20), at(0, 0, 0)], [e(z), at(0, 200, 0)]] });
    expect(tree(cmp(m(0), m(5)))).toEqual([1]);
  });
});
