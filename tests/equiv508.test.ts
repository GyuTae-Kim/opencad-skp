/**
 * 508차 — 「뜻이 같으면 결과도 같아야 한다」: 같은 모형을 다른 꼴로 적은 SKP(합성 — build.ts)가 같은 장면이 되는지.
 * 꼴: 뿌리에 펼침(굽기) · 그룹 · 컴포넌트 · 나눔수(w) · 부모와 자식에 나눠 넣은 변환(이동·배율·거울 두 번·비등각·회전) · 세 겹 · 정점·면·고리 시작 차례 · 모서리 방향 ·
 * 단위 · 복사와 인스턴스 · 재질을 면에 직접·그룹에서·바깥 그룹에서 · 태그를 면에 직접·그룹에·바깥 그룹에.
 * 잰 것(mm): 삼각형 수·부호 있는 부피(앞면 방향)·재질마다 넓이(앞·뒤)·모서리 길이·범위·법선과 삼각형 방향·통계(재질·태그·목록)·주석 자리와 값.
 * 처음 셈(꼴 7·변환 10·재질 3 — 5,482짝)에서 어긋난 뜻은 하나: 바깥 그룹의 태그를 꺼도 안쪽의 다른 태그가 남음(고침 — app/tagnodes.ts). 여기는 그 가운데 빠른 짝만 남긴 가드다
 */
import { describe, expect, it } from 'vitest';
import { skpToScene } from '../src/index';
import { createDoc, hiddenNodeRanges, itemVisible, tagHidden, type SkpDoc } from '../src/app/doc';
import { openingMeshes, tagHiddenNodes } from '../src/app/tagnodes';
import { subtractRanges } from '../src/app/tree';
import { triCount } from '../src/convert/meshfile';
import { dimPoint, edge, entities, face, guideLines, guidePoints, instance, linearDims, materialXml, modelDat, sectionPlanes, skpFile, texts, vertex, type DefinitionSpec, type TagSpec } from './build';

type V = [number, number, number];
/** 행(row) 우선 3×4 아핀 */
type M = number[];
const I: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mul = (a: M, b: M): M => {
  const o: number[] = [];
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 4; c++) o.push(a[4 * r]! * b[c]! + a[4 * r + 1]! * b[4 + c]! + a[4 * r + 2]! * b[8 + c]! + (c === 3 ? a[4 * r + 3]! : 0));
  return o;
};
const ap = (m: M, p: V): V => [0, 1, 2].map((r) => m[4 * r]! * p[0] + m[4 * r + 1]! * p[1] + m[4 * r + 2]! * p[2] + m[4 * r + 3]!) as V;
const det = (m: M): number => m[0]! * (m[5]! * m[10]! - m[6]! * m[9]!) - m[1]! * (m[4]! * m[10]! - m[6]! * m[8]!) + m[2]! * (m[4]! * m[9]! - m[5]! * m[8]!);
const move = (x: number, y = 0, z = 0): M => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z];
const scale = (x: number, y = x, z = x): M => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0];
const rotZ = (d: number): M => [Math.cos(d), -Math.sin(d), 0, 0, Math.sin(d), Math.cos(d), 0, 0, 0, 0, 1, 0];
const rotX = (d: number): M => [1, 0, 0, 0, 0, Math.cos(d), -Math.sin(d), 0, 0, Math.sin(d), Math.cos(d), 0];
const m13 = (m: M, w = 1): number[] => [m[0]!, m[1]!, m[2]!, m[4]!, m[5]!, m[6]!, m[8]!, m[9]!, m[10]!, m[3]!, m[7]!, m[11]!].map((v) => v * w).concat(w);

interface F {
  loops: number[][];
  mat?: number;
  back?: number;
  layer?: number;
  flags?: number;
}
interface Geo {
  pts: V[];
  faces: F[];
  /** 모서리 특성(정점 쌍) */
  edge?: (a: number, b: number) => { flags?: number; layer?: number; material?: number };
}
interface Node {
  m: M;
  w?: number;
  mat?: number;
  layer?: number;
  flags?: number;
  kind?: 'group' | 'component';
  c: Content;
}
interface Content {
  geo?: Geo;
  kids?: Node[];
  extra?: (id: () => number) => Uint8Array[];
}

const box = (s: V, o: Partial<F>[] = [], extra?: Geo['edge']): Geo => ({
  pts: [0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1, 1, 0, 1, 1].reduce<V[]>((a, v, i) => (i % 3 ? (a[a.length - 1]![i % 3] = v * s[i % 3]!) : a.push([v * s[0], 0, 0]), a), []),
  faces: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]].map((l, i) => ({ loops: [l], ...(o[i] ?? {}) })),
  ...(extra ? { edge: extra } : {}),
});
/** 구멍 난 판(윗면·아랫면에 구멍, 옆면) */
const holed = (): Geo => {
  const pts: V[] = [];
  for (const z of [0, 1]) for (const [x, y] of [[0, 0], [6, 0], [6, 4], [0, 4], [1, 1], [3, 1], [3, 2], [1, 2]]) pts.push([x!, y!, z]);
  const side = (a: number, b: number): number[] => [a, b, b + 8, a + 8];
  return {
    pts,
    faces: [
      { loops: [[0, 3, 2, 1], [4, 5, 6, 7]] },
      { loops: [[8, 9, 10, 11], [12, 15, 14, 13]] },
      ...[[0, 1], [1, 2], [2, 3], [3, 0]].map(([a, b]) => ({ loops: [side(a!, b!)] })),
      ...[[4, 7], [7, 6], [6, 5], [5, 4]].map(([a, b]) => ({ loops: [side(a!, b!)] })),
    ],
  };
};
/** 매끈한 n각기둥(옆면 모서리 매끈) */
const tube = (n: number, r: number, h: number): Geo => {
  const pts: V[] = [];
  for (const z of [0, h]) for (let i = 0; i < n; i++) pts.push([r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n), z]);
  return {
    pts,
    faces: [
      { loops: [Array.from({ length: n }, (_, i) => n - 1 - i)] },
      { loops: [Array.from({ length: n }, (_, i) => n + i)] },
      ...Array.from({ length: n }, (_, i) => ({ loops: [[i, (i + 1) % n, ((i + 1) % n) + n, i + n]] })),
    ],
    edge: (a, b) => (Math.abs(a - b) === n ? { flags: 6 | 0x18 } : {}),
  };
};

const prism = (q: [number, number][], h: number): Geo => {
  const n = q.length;
  return {
    pts: [0, h].flatMap((z) => q.map(([x, y]): V => [x, y, z])),
    faces: [
      { loops: [Array.from({ length: n }, (_, i) => n - 1 - i)] },
      { loops: [Array.from({ length: n }, (_, i) => n + i)] },
      ...Array.from({ length: n }, (_, i) => ({ loops: [[i, (i + 1) % n, ((i + 1) % n) + n, i + n]] })),
    ],
  };
};

/** 기하를 변환으로 굽는다(거울이면 고리를 뒤집어 앞면을 지킨다) */
const bakeGeo = (g: Geo, m: M, mat?: number, layer?: number): Geo => {
  const flip = det(m) < 0;
  const pos = g.pts.map((p) => ap(m, p));
  return {
    pts: pos,
    faces: g.faces.map((f) => ({ ...f, loops: f.loops.map((l) => (flip ? [...l].reverse() : l)), ...(f.mat === undefined && mat !== undefined ? { mat } : {}), ...(f.back === undefined && mat !== undefined ? { back: mat } : {}), ...(f.layer === undefined && layer !== undefined ? { layer } : {}) })),
    edge: (a, b) => {
      const e = g.edge?.(a, b) ?? {};
      return { ...e, ...(e.layer === undefined && layer !== undefined ? { layer } : {}), ...(e.material === undefined && mat !== undefined ? { material: mat } : {}) };
    },
  };
};

interface Opt {
  unit?: number;
  tags?: TagSpec[];
  /** 정점·모서리·면 차례와 고리 시작 바꾸기 */
  shuffle?: boolean;
  /** 모서리 방향 뒤집기 */
  flipEdges?: boolean;
}

const MATS: [number, string, [number, number, number], number?][] = [
  [100, 'Red', [255, 0, 0]],
  [101, 'Blue', [0, 0, 255]],
  [102, 'Glass', [0, 200, 200], 0.4],
];
const TAGS: TagSpec[] = [
  { id: 1, name: 'Layer0' },
  { id: 2, name: 'A' },
  { id: 3, name: 'B' },
  { id: 4, name: 'C' },
];

function write(root: Content, o: Opt = {}): Uint8Array {
  let id = 1000;
  const defs: DefinitionSpec[] = [];
  const defId = new Map<Content, number>();
  const ents = (c: Content, eid: number | undefined): Uint8Array => {
    const vs: Uint8Array[] = [];
    const es: Uint8Array[] = [];
    const fs: Uint8Array[] = [];
    const g = c.geo;
    if (g) {
      const n = g.pts.length;
      const vid = g.pts.map(() => id++);
      const order = o.shuffle ? g.pts.map((_, i) => (i * 5 + 3) % n).filter((v, i, a) => a.indexOf(v) === i) : g.pts.map((_, i) => i);
      for (const i of order.length === n ? order : g.pts.map((_, k) => k)) vs.push(vertex(vid[i]!, ...g.pts[i]!));
      const eids = new Map<string, number>();
      const use = (a: number, b: number): [number, boolean] => {
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        const [s, t] = o.flipEdges ? [hi, lo] : [lo, hi];
        const k = `${lo},${hi}`;
        let e = eids.get(k);
        if (e === undefined) {
          eids.set(k, (e = id++));
          es.push(edge(e, vid[s]!, vid[t]!, g.edge?.(lo, hi) ?? {}));
        }
        return [e, a !== s];
      };
      const faces = o.shuffle ? [...g.faces].reverse() : g.faces;
      for (const f of faces) {
        const loops = f.loops.map((l) => (o.shuffle ? [...l.slice(2), ...l.slice(0, 2)] : l));
        const l0 = loops[0]!;
        const nn: V = [0, 0, 0];
        l0.forEach((v, k) => {
          const [ax, ay, az] = g.pts[v]!;
          const [bx, by, bz] = g.pts[l0[(k + 1) % l0.length]!]!;
          nn[0] += (ay - by) * (az + bz);
          nn[1] += (az - bz) * (ax + bx);
          nn[2] += (ax - bx) * (ay + by);
        });
        const L = Math.hypot(...nn);
        const p = g.pts[l0[0]!]!;
        const u: V = [nn[0] / L, nn[1] / L, nn[2] / L];
        fs.push(
          face(id++, [u[0], u[1], u[2], -(u[0] * p[0] + u[1] * p[1] + u[2] * p[2])], loops.map((l) => l.map((v, k) => use(v, l[(k + 1) % l.length]!))), {
            ...(f.mat !== undefined ? { material: f.mat } : {}),
            ...(f.back !== undefined ? { back: f.back } : {}),
            ...(f.layer !== undefined ? { layer: f.layer } : {}),
            ...(f.flags !== undefined ? { flags: f.flags } : {}),
          }),
        );
      }
    }
    const groups: Uint8Array[] = [];
    const components: Uint8Array[] = [];
    for (const k of c.kids ?? []) {
      let d = defId.get(k.c);
      if (d === undefined) {
        defId.set(k.c, (d = id++));
        const spec: DefinitionSpec = { name: `D${d}`, kind: k.kind === 'group' ? 1 : 0, entities: new Uint8Array() };
        defs.push(spec);
        spec.entities = ents(k.c, d);
      }
      (k.kind === 'group' ? groups : components).push(
        instance(id++, d, m13(k.m, k.w ?? 1), { ...(k.mat !== undefined ? { material: k.mat } : {}), ...(k.layer !== undefined ? { layer: k.layer } : {}), ...(k.flags !== undefined ? { flags: k.flags } : {}) }),
      );
    }
    return entities(eid, { vertices: vs, edges: es, faces: fs, ...(groups.length ? { groups } : {}), ...(components.length ? { components } : {}), ...(c.extra ? { extra: c.extra(() => id++) } : {}) });
  };
  const r = ents(root, undefined);
  return skpFile(modelDat({ materials: MATS.map(([i, n]) => [i, n]), tags: o.tags ?? TAGS, definitions: defs, root: r, lengthUnit: o.unit ?? 2 }), {
    materials: MATS.map(([, n, c, t]) => [n, materialXml(n, c, t ?? 1, t === undefined ? 0 : 1)]),
  });
}

const R = (v: number, d = 1e5): number => Math.round(v * d) / d + 0;

/** 장면 단위 → mm */
const mmOf = (d: SkpDoc): number => (d.scene.units === 'mm' ? 1 : d.scene.units === 'inch' ? 25.4 : d.scene.units === 'm' ? 1000 : NaN);

/** 보이는 그물·모서리를 밀리미터로 잰다 */
function measure(d: SkpDoc): Record<string, unknown> {
  const s = d.scene;
  const k = mmOf(d);
  const hidden = hiddenNodeRanges(d);
  let tris = 0;
  let vol = 0;
  let bad = 0;
  const area: Record<string, number> = {};
  const len: Record<string, number> = {};
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  s.meshes.forEach((m, i) => {
    if (!itemVisible(d, i) || (m.group !== undefined && tagHidden(d, m.group))) return;
    const n = (m.indices ? m.indices.length : m.positions.length / 3) / 3;
    const o = m.origin ?? [0, 0, 0];
    for (const r of subtractRanges([{ start: 0, count: n }], hidden.get(i)))
      for (let t = r.start; t < r.start + r.count; t++) {
        const v = [0, 1, 2].map((c) => (m.indices ? m.indices[3 * t + c]! : 3 * t + c));
        const p = v.map((x) => [0, 1, 2].map((a) => (m.positions[3 * x + a]! + o[a]!) * k));
        for (const q of p) for (let a = 0; a < 3; a++) (lo[a] = Math.min(lo[a]!, q[a]!)), (hi[a] = Math.max(hi[a]!, q[a]!));
        const u = [0, 1, 2].map((a) => p[1]![a]! - p[0]![a]!);
        const w = [0, 1, 2].map((a) => p[2]![a]! - p[0]![a]!);
        const c = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!];
        tris++;
        vol += (c[0]! * p[0]![0]! + c[1]! * p[0]![1]! + c[2]! * p[0]![2]!) / 6;
        const key = m.color.map((x) => x.toFixed(2)).join(',') + (m.backColor ? `/${m.backColor.map((x) => x.toFixed(2)).join(',')}` : '');
        area[key] = (area[key] ?? 0) + Math.hypot(...c) / 2;
        if (m.normals) for (const x of v) if (m.normals[3 * x]! * c[0]! + m.normals[3 * x + 1]! * c[1]! + m.normals[3 * x + 2]! * c[2]! <= 0) bad++;
      }
  });
  s.lines.forEach((l, j) => {
    const i = s.meshes.length + j;
    if (!itemVisible(d, i) || (l.group !== undefined && tagHidden(d, l.group))) return;
    for (const r of subtractRanges([{ start: 0, count: l.positions.length / 6 }], hidden.get(i)))
      for (let t = r.start; t < r.start + r.count; t++) {
        const P = l.positions;
        const q = Math.hypot(P[6 * t]! - P[6 * t + 3]!, P[6 * t + 1]! - P[6 * t + 4]!, P[6 * t + 2]! - P[6 * t + 5]!) * k;
        len.all = (len.all ?? 0) + q;
      }
  });
  const round = (o: Record<string, number>): Record<string, number> => Object.fromEntries(Object.entries(o).sort().map(([a, b]) => [a, R(b, 1e2)]));
  return { tris, vol: R(vol, 1), area: round(area), len: round(len), box: [...lo, ...hi].map((v) => R(v, 1e2)), badNormals: bad };
}
const doc = (root: Content, o: Opt = {}): SkpDoc => {
  const d = createDoc('t.skp', 1, { scene: skpToScene(write(root, o), { outline: true, extras: true, smooth: true }), ms: 0 });
  d.hiddenTagNodes = tagHiddenNodes(d);
  return d;
};
const show = (root: Content, o: Opt = {}): Record<string, unknown> => {
  const d = doc(root, o);
  const m = d.scene.meta as { faces: number; triangles: number; segments: number; materialStats: { name: string; faces: number; area: number; backFaces?: number }[]; tagStats: { name: string; faces: number; edges: number }[]; outline?: { area: number }[] };
  const k = mmOf(d);
  return {
    ...measure(d),
    tri: m.triangles,
    seg: m.segments,
    mats: Object.fromEntries(m.materialStats.map((x) => [x.name, [x.faces, x.area * k * k, x.backFaces ?? 0]])),
    ...(o.tags ? {} : { tags: Object.fromEntries(m.tagStats.map((x) => [x.name, [x.faces, x.edges]])) }),
    outline: (m.outline ?? []).reduce((a, x) => a + x.area, 0) * k * k,
    warn: d.scene.warnings,
  };
};

/** 상대 허용차로 같은지(Float32 좌표 — 큰 좌표의 넓이·부피 반올림) */
const near = (a: unknown, b: unknown, tol = 2e-5): boolean => {
  if (typeof a === 'number' && typeof b === 'number') return a === b || Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => near(x, b[i], tol));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const x = Object.keys(a).sort();
    return x.join('|') === Object.keys(b).sort().join('|') && x.every((k) => near((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], tol));
  }
  return a === b;
};
/** 어긋난 짝 모으기 */
function pairs(): { same(name: string, a: unknown, b: unknown): void; bad: string[]; count(): number } {
  const bad: string[] = [];
  let n = 0;
  return {
    same(name, a, b) {
      n++;
      if (!near(a, b)) bad.push(`${name}\n  ${JSON.stringify(a)}\n  ${JSON.stringify(b)}`);
    },
    bad,
    count: () => n,
  };
}

const T = mul(move(7, -3, 2), mul(rotZ(0.7), rotX(0.4)));
const SHAPES: [string, Geo][] = [
  ['상자(면마다 재질)', box([3, 2, 1], [{ mat: 100 }, {}, { mat: 101, back: 100 }, { back: 101 }])],
  ['구멍 난 판', holed()],
  ['매끈한 원기둥', tube(12, 2, 3)],
  ['빗살(오목·나란한 점)', prism([[0, 0], [3, 0], [6, 0], [6, 3], [5, 3], [5, 1], [4, 1], [4, 3], [3, 3], [3, 1], [2, 1], [2, 3], [1, 3], [1, 1], [0.5, 1], [0, 3]], 1)],
];
const PLACES: [string, M][] = [
  ['이동·회전', T],
  ['비등각 배율', mul(T, scale(2, 0.5, 3))],
  ['거울', mul(T, scale(-1, 1, 1))],
  ['세 축 거울·배율 1000', mul(T, scale(-1000))],
  ['기울임·거울', mul(T, [-1, 0.5, 0, 0, 0, 1, 0.3, 0, 0, 0, 1, 0])],
];
/** 부모 P × 자식 Q = 단위(나눠 넣기) */
const SPLITS: [string, M, M][] = [
  ['이동·배율', mul(move(4, 5, 6), scale(4)), mul(scale(0.25), move(-4, -5, -6))],
  ['거울 두 번', scale(-1, 1, 1), scale(-1, 1, 1)],
  ['비등각 거울', scale(2, -1, 1), scale(0.5, -1, 1)],
  ['회전', rotZ(1.1), rotZ(-1.1)],
];

/** 주석이 든 묶음 */
const NOTE: Content = {
  geo: box([3, 2, 1]),
  extra: (id) => [
    texts([
      { id: id(), text: '글', point: dimPoint(1, [1, 2, 3]) },
      { id: id(), text: '지시', point: dimPoint(1, [1, 0, 0]), leader: [2, 1, 4], leaderType: 2, arrow: 3 },
    ]),
    linearDims([
      { id: id(), start: dimPoint(1, [0, 0, 0]), end: dimPoint(1, [3, 0, 0]), offset: 1, arrow: 1 },
      { id: id(), start: dimPoint(1, [0, 0, 0]), end: dimPoint(1, [3, 2, 0]), offset: 2, alignment: 2, normal: [0, 0, 1], xaxis: [1, 0, 0] },
    ]),
    guideLines([{ id: id(), point: [1, 1, 1], direction: [0, 0.6, 0.8], range: [0, 5] }]),
    guidePoints([{ id: id(), point: [1, 2, 3], anchor: [0, 1, 0] }]),
    sectionPlanes([{ id: id(), plane: [0, 0.6, 0.8, -1] }]),
  ],
};
/** 주석의 자리·값(mm)과 주석 선분의 수·길이·끝점 합 */
function notes(root: Content, o: Opt = {}): unknown {
  const d = doc(root, o);
  const k = mmOf(d);
  const mm = (x?: readonly number[]): unknown => x?.map((q) => q * k);
  const segs: Record<string, number[]> = {};
  for (const l of d.scene.lines) {
    const kind = d.annotationKind.get(l.id);
    if (!kind) continue;
    const a = (segs[kind] ??= [0, 0, 0, 0, 0]);
    for (let i = 0; i < l.positions.length; i += 6) {
      const q = [0, 1, 2, 3, 4, 5].map((j) => (l.positions[i + j]! + (l.origin?.[j % 3] ?? 0)) * k);
      a[0]!++;
      a[1]! += Math.hypot(q[0]! - q[3]!, q[1]! - q[4]!, q[2]! - q[5]!);
      for (let j = 0; j < 3; j++) a[2 + j]! += q[j]! + q[j + 3]!;
    }
  }
  return {
    texts: d.texts.map((t) => [t.text, mm(t.point), mm(t.textPoint)]),
    dims: d.dimensions.map((t) => [t.kind, t.value * k, mm(t.textPoint), t.direction]),
    sections: d.sectionPlanes.map((t) => [...t.plane.slice(0, 3), t.plane[3] * k, t.size * k]),
    marks: Object.values(d.annotationMarks).map((x) => [[...x.geom].map((v, i) => (i % 9 < 3 ? v * k : v)), [...x.kind], [...x.span].map((v) => v * k)]),
    points: (d.scene.points ?? []).map((q) => [...q.positions].map((x, i) => (x + (q.origin?.[i % 3] ?? 0)) * k)),
    segs,
    warn: d.scene.warnings,
  };
}

describe('508차: 같은 모형을 다른 꼴로 적어도 같은 장면', () => {
  it.each(PLACES)('%s: 펼침 = 그룹 = 컴포넌트 = 나눠 넣은 변환 = 다른 차례·방향·단위', (_name, m) => {
    const p = pairs();
    for (const [shape, geo] of SHAPES)
      for (const mat of [undefined, 102]) {
        const c: Content = { geo };
        const one = mat === undefined ? {} : { mat };
        const n = `${shape}${mat ? '·재질 물려받음' : ''}`;
        const flat: Content = { geo: bakeGeo(geo, m, mat) };
        const base = show(flat);
        p.same(`${n} 그룹`, base, show({ kids: [{ m, ...one, c, kind: 'group' }] }));
        p.same(`${n} 컴포넌트·나눔수`, base, show({ kids: [{ m, w: 0.25, ...one, c }] }));
        for (const [split, P, Q] of SPLITS) {
          p.same(`${n} ${split} — 바깥 재질`, base, show({ kids: [{ m: P, ...one, c: { kids: [{ m: mul(Q, m), c }] } }] }));
          p.same(`${n} ${split} 세 겹 — 안쪽 재질이 이김`, base, show({ kids: [{ m: P, ...(mat ? { mat: 101 } : {}), kind: 'group', c: { kids: [{ m: Q, c: { kids: [{ m, ...one, c }] } }] } }] }));
        }
        p.same(`${n} 차례 바꿈`, base, show(flat, { shuffle: true }));
        p.same(`${n} 모서리 방향`, base, show(flat, { flipEdges: true }));
        for (const unit of [0, 4]) p.same(`${n} 단위 ${unit}`, base, show(flat, { unit }));
        const far = mul(move(50), m);
        p.same(`${n} 인스턴스 둘 = 복사 둘`, show({ kids: [{ m, ...one, c }, { m: far, ...one, c }] }), show({ kids: [{ m, ...one, c: { geo } }, { m: far, ...one, c: { geo: { ...geo } } }] }));
      }
    expect(p.bad.length, p.bad.slice(0, 5).join('\n')).toBe(0);
    expect(p.count()).toBe(SHAPES.length * 2 * 15);
  });

  it.each(PLACES)('%s: 주석(글·지시선·치수·보조선·보조점·단면)의 자리·값', (_name, m) => {
    const p = pairs();
    const base = notes({ kids: [{ m, c: NOTE }] });
    for (const [split, P, Q] of SPLITS) p.same(split, base, notes({ kids: [{ m: P, c: { kids: [{ m: mul(Q, m), c: NOTE }] } }] }));
    for (const unit of [0, 4]) p.same(`단위 ${unit}`, base, notes({ kids: [{ m, c: NOTE }] }, { unit }));
    expect(p.bad.length, p.bad.slice(0, 3).join('\n')).toBe(0);
  });
});

describe('508차: 태그 — 면에 직접 · 그룹에 · 바깥 그룹에 단 것이 같고, 감싼 그룹의 태그가 꺼지면 안쪽은 제 태그와 상관없이 숨는다', () => {
  const geo = SHAPES[0]![1];
  const on = (layer: number): Content => ({ geo: bakeGeo(geo, I, undefined, layer) });
  const deep = (layer: number, c: Content, inner?: number): Content => ({ kids: [{ m: I, layer, c: { kids: [{ m: I, ...(inner ? { layer: inner } : {}), c }] } }] });
  it.each([[[]], [[2]], [[3]], [[2, 3]], [[1]]])('꺼진 태그 %j', (hide: number[]) => {
    const tags = TAGS.map((t) => ({ ...t, hidden: hide.includes(t.id) }));
    const see = (c: Content): unknown => {
      const d = doc(c, { tags });
      const v = measure(d);
      // STL 변환(처음 열 때 보이는 그물)도 같은 삼각형
      expect(openingMeshes(d.scene).reduce((n, x) => n + triCount(x), 0)).toBe(v.tris);
      return v;
    };
    const p = pairs();
    const a = see(on(2));
    expect((a as { tris: number }).tris).toBe(hide.includes(2) ? 0 : 12);
    p.same('면 가 = 그룹 가', a, see({ kids: [{ m: I, layer: 2, c: { geo } }] }));
    p.same('면 가 = 바깥 그룹 가', a, see(deep(2, { geo })));
    p.same('면 가 = 바깥·안쪽 그룹 가', a, see(deep(2, { geo }, 2)));
    // 바깥 가·안쪽 나: 둘 다 켜져 있어야 보인다
    const both = hide.includes(2) || hide.includes(3) ? measure(doc({}, { tags })) : see({ geo: bakeGeo(geo, I, undefined, 2) });
    p.same('바깥 가 · 안쪽 그룹 나', both, see(deep(2, { geo }, 3)));
    p.same('바깥 가 · 면 나', both, see({ kids: [{ m: I, layer: 2, c: on(3) }] }));
    p.same('바깥 가 · 태그 없는 그룹 · 면 나', both, see(deep(2, on(3))));
    expect(p.bad.length, p.bad.join('\n')).toBe(0);
  });

  it('나누지 않은 깊은 노드(한 그물 안 구간)에서도 꺼진 그룹의 삼각형만 빠진다 — 형상 없이 글만 든 숨은 태그도 켜고 끌 수 있다', () => {
    const tags = TAGS.map((t) => ({ ...t, hidden: t.id === 2 || t.id === 4 }));
    const g: Content = { geo };
    // 안쪽 그룹 3,100개(따로 나누는 항목 한도 3,000 밖) 가운데 100개만 꺼진 「가」 안
    const kids = (n: number): Node[] => Array.from({ length: n }, (_, i) => ({ m: move(4 * i), layer: 3, c: g }));
    const memo: Content = { extra: (id) => [texts([{ id: id(), text: '메모', point: dimPoint(1, [1, 1, 1]), layer: 4 }])] };
    const d = doc({ kids: [{ m: I, c: { kids: [{ m: I, layer: 2, c: { kids: kids(100) } }, { m: move(0, 9), c: { kids: kids(3000) } }] } }, { m: I, c: memo }] }, { tags });
    expect(d.tree!.meshFirst.some((x, i) => x < 0 && d.tree!.depth[i] === 3), '나누지 않은 노드가 있음(시험 틀)').toBe(true);
    expect(measure(d).tris).toBe(3000 * 12);
    expect(openingMeshes(d.scene).reduce((n, x) => n + triCount(x), 0)).toBe(3000 * 12);
    expect(d.texts.map((t) => [t.text, t.tag])).toEqual([['메모', 'C']]);
    expect(d.tags.map((t) => [t.name, t.hasGeometry])).toEqual([['Layer0', true], ['A', true], ['B', true], ['C', true]]);
  });
});
