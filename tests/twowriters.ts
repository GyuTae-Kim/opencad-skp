/**
 * 509차 — 같은 모형 명세 하나를 2021 이후 꼴(ZIP·TLV — tests/build.ts)과 2020 이하 꼴(MFC 객체 직렬화 — tests/mfcwrite.ts)로 적는 도우미.
 * 영구 번호(종류·차례로 정한 값)까지 같게 적어, 해석 결과를 칸마다 그대로 견줄 수 있다(2020 이하는 영구 번호가 있는 2017판 이상 스키마에서).
 * 한쪽 꼴이 담지 못하는 것은 명세에 넣지 않는다 — 무엇이고 왜인지는 formats509.test.ts 머리말 표
 */
import { curves, dimPoint, edge, entities, f64, face, guideLines, guidePoints, i32, instance, linearDims, materialXml, modelDat, pngRgb, radialDims, sectionPlanes, skpFile, styleXml, texts, tlv, u8, u32, utf8, val, vertex, type AttrDictsSpec, type FolderSpec, type PageOpts } from './build';
import { mfcFile, mv, type MfcAnchor, type MfcDicts, type MfcEntitiesSpec, type MfcFolderSpec, type MfcPageSpec, type MfcVal } from './mfcwrite';

export type V = [number, number, number];
export type Attr = null | boolean | string | { i16: number } | { i32: number } | { byte: number } | { f32: number } | { f64: number } | { color: [number, number, number, number] } | { time: number } | { length: number } | { point: V } | { vec: V } | Attr[];
export type Dicts = [string, [string, Attr][]][];

export interface EdgeProps {
  hidden?: boolean;
  soft?: boolean;
  smooth?: boolean;
  layer?: number;
  mat?: number;
  arc?: number;
  attrs?: Dicts;
}
export interface FaceSpec {
  loops: number[][];
  mat?: number;
  back?: number;
  layer?: number;
  hidden?: boolean;
  /** 앞·뒷면 무늬 위치(열 우선 3×3) */
  map?: number[];
  backMap?: number[];
  attrs?: Dicts;
}
/** 주석이 붙는 곳: 자유 점 · 정점 · 모서리 가운데 */
export type At = V | { vertex: number } | { mid: [number, number] };
export interface Ents {
  pts?: V[];
  faces?: FaceSpec[];
  /** 면이 쓰지 않는 모서리 */
  loose?: [number, number][];
  edge?: (a: number, b: number) => EdgeProps;
  /** xaxis 길이 = 반지름 */
  arcs?: { center: V; normal: V; xaxis: V; start: number; end: number; polygon?: boolean }[];
  /** 그룹 → 컴포넌트 → 그림 차례로 둔다(2021 이후 꼴은 목록이 셋으로 나뉜다) */
  insts?: { kind?: 'group' | 'component' | 'image'; def: number; m: number[]; name?: string; guid?: Uint8Array; hidden?: boolean; locked?: boolean; layer?: number; mat?: number; attrs?: Dicts }[];
  /** at이 없으면 화면에 고정한 글 */
  texts?: { text: string; at?: At; leader?: V; type: 0 | 1 | 2; screen?: [number, number]; arrow?: number; font?: number; layer?: number; hidden?: boolean; mat?: number }[];
  dims?: { text?: string; start: At; end: At; normal: V; xaxis: V; alignment: number; offset: number; textPos?: number; arrow?: number; aligned?: boolean; font?: number }[];
  radials?: { edge: [number, number]; angle: number; leader: number; diameter?: boolean; arrow?: number }[];
  guides?: { point: V; dir: V; range?: [number, number]; layer?: number; hidden?: boolean }[];
  guidePoints?: { point: V; anchor?: V; layer?: number; hidden?: boolean }[];
  sections?: { plane: [number, number, number, number]; name: string; symbol: string; layer?: number; active?: boolean }[];
  attrs?: Dicts;
}
export interface Cam {
  eye: V;
  target: V;
  up: V;
  perspective?: boolean;
  fov?: number;
  height?: number;
  aspect?: number;
  twoPoint?: boolean;
}
export interface Render {
  mode?: number;
  texture?: boolean;
  xray?: boolean;
  background: V;
  foreground: V;
  front: V;
  back: V;
  sky?: V;
  ground?: V;
  profiles?: boolean;
  hiddenGeometry?: boolean;
  /** 552차: 숨긴 개체 보기(2020 이하는 스타일 항목 7018 — 없으면 두 꼴 모두 적지 않음) */
  hiddenObjects?: boolean;
  sectionFill?: boolean;
  /** 단면 평면 보이기·단면으로 자르기(2020 이하는 스타일 항목 7013에 적는다 — 없으면 적지 않음) */
  sections?: { planes: boolean; cuts: boolean };
  texts?: boolean;
  dims?: boolean;
  fog?: { color?: V; useBackground: boolean; start: number; end: number };
}
export interface Hidden {
  kind: 'face' | 'edge' | 'instance' | 'text' | 'dimension' | 'guide' | 'section';
  index: number;
  def?: number;
}
export interface Shadow {
  time: number;
  city: string;
  country: string;
  lon: number;
  lat: number;
  tz: number;
  north: V;
  light: number;
  dark: number;
  display?: boolean;
  onFaces?: boolean;
  onGround?: boolean;
}
export interface Page {
  name: string;
  description?: string;
  camera?: Cam;
  render?: Render;
  axes?: number[];
  hidden?: Hidden[];
  layers?: number[];
  sections?: { index: number; def?: number }[];
  shadow?: Shadow;
  include?: boolean;
  transition?: number;
  delay?: number;
}
export interface Folder {
  name: string;
  hidden?: boolean;
  layers?: number[];
  children?: Folder[];
}
export interface Model {
  /** texture.image: 무늬 그림 바이트(없으면 IMAGE — 520차 TIFF 무늬 시험). pbr(559차): material.xml에 넣을 <mat:pbrMR> 글과 그 그림(2021 이후 꼴만 적는다) */
  materials?: { name: string; rgb: V; opacity?: number; texture?: { file: string; width: number; height: number; avg: V; colorize?: 0 | 1; image?: Uint8Array }; attrs?: Dicts; pbr?: { xml: string; images: [string, Uint8Array][] } }[];
  layers?: { name: string; hidden?: boolean; color?: V; lineStyle?: string; attrs?: Dicts }[];
  activeLayer?: number;
  folders?: Folder[];
  defs?: { name: string; kind: 'group' | 'component' | 'image'; ents: Ents; guid?: Uint8Array; description?: string; path?: string; behavior?: { glue?: boolean; cuts?: boolean; snap?: number; faceCamera?: boolean; shadowsSun?: boolean; noScale?: number } }[];
  root: Ents;
  fonts?: { face: string; points?: number; bold?: boolean; italic?: boolean; worldSize?: number }[];
  textDefaults?: { font?: number; leaderFont?: number; color: V; leaderColor: V; leaderType: number; arrow: number };
  dimDefaults?: { font?: number; color: V; arrow: number; aligned: boolean; textPos: number };
  options?: [string, [string, Attr][]][];
  name?: string;
  properties?: Dicts;
  camera?: Cam;
  render?: Render;
  pages?: Page[];
  activePage?: number;
  shadow?: Shadow;
  axes?: number[];
}

/** 무늬 그림(두 꼴이 같은 바이트) */
export const IMAGE = pngRgb(4, 2, (x, y) => [40 * x, 90 * y, 120]);

// ── 영구 번호: 묶음(뿌리 0, 정의 d + 1)·종류·차례 ─────────────────
const KINDS = ['entities', 'vertex', 'edge', 'face', 'instance', 'curve', 'text', 'dimension', 'guide', 'guidePoint', 'section'] as const;
export const pid = (def: number, kind: (typeof KINDS)[number], i: number): number => (def + 2) * 1_000_000 + KINDS.indexOf(kind) * 10_000 + i + 1;
const LAYER = 101;
const FONT = 201;
const MATERIAL = 301;
const LINE_STYLE = 401;
const PAGE = 501;
const FOLDER = 601;

/** 묶음의 모서리 표: 면이 쓰는 차례 → 면 밖 모서리. 정점 차례는 모서리에서 처음 나온 차례로 바꾼다(2020 이하 꼴은 모서리 안에서 정점을 적는다) */
function layout(e: Ents): { pts: V[]; edges: [number, number, EdgeProps][]; at: Map<string, number>; map: number[]; uses: [number, boolean][][][] } {
  const pts = e.pts ?? [];
  const edges: [number, number, EdgeProps][] = [];
  const at = new Map<string, number>();
  const use = (a: number, b: number): [number, boolean] => {
    const key = `${Math.min(a, b)},${Math.max(a, b)}`;
    let i = at.get(key);
    if (i === undefined) {
      at.set(key, (i = edges.length));
      edges.push([a, b, e.edge?.(Math.min(a, b), Math.max(a, b)) ?? {}]);
    }
    return [i, edges[i]![0] !== a];
  };
  const uses = (e.faces ?? []).map((f) => f.loops.map((l) => l.map((v, k) => use(v, l[(k + 1) % l.length]!))));
  for (const [a, b] of e.loose ?? []) use(a, b);
  const map: number[] = new Array<number>(pts.length).fill(-1);
  const order: number[] = [];
  for (const [a, b] of edges)
    for (const v of [a, b])
      if (map[v] === -1) {
        map[v] = order.length;
        order.push(v);
      }
  if (order.length !== pts.length) throw new Error('모서리가 쓰지 않는 정점이 있다');
  return { pts: order.map((v) => pts[v]!), edges: edges.map(([a, b, p]) => [map[a]!, map[b]!, p]), at, map, uses };
}
function planeOf(pts: readonly V[], l: readonly number[]): [number, number, number, number] {
  const n: V = [0, 0, 0];
  l.forEach((v, k) => {
    const [ax, ay, az] = pts[v]!;
    const [bx, by, bz] = pts[l[(k + 1) % l.length]!]!;
    n[0] += (ay - by) * (az + bz);
    n[1] += (az - bz) * (ax + bx);
    n[2] += (ax - bx) * (ay + by);
  });
  const L = Math.hypot(...n);
  const p = pts[l[0]!]!;
  return [n[0] / L, n[1] / L, n[2] / L, -(n[0] * p[0] + n[1] * p[1] + n[2] * p[2]) / L];
}

// ── 2021 이후 ──────────────────────────────────────────────────
const vAttr = (a: Attr): Uint8Array => {
  if (a === null) return val.nil();
  if (typeof a === 'boolean') return val.bool(a);
  if (typeof a === 'string') return val.str(a);
  if (Array.isArray(a)) return val.arr(...a.map(vAttr));
  if ('i16' in a) return val.i16(a.i16);
  if ('i32' in a) return val.i32(a.i32);
  if ('byte' in a) return val.byte(a.byte);
  if ('f32' in a) return val.f32(a.f32);
  if ('f64' in a) return val.f64(a.f64);
  if ('color' in a) return val.color(...a.color);
  if ('time' in a) return val.time(a.time);
  if ('length' in a) return val.length(a.length);
  if ('point' in a) return val.point(...a.point);
  return val.vec(...a.vec);
};
const vDicts = (d: Dicts): AttrDictsSpec => d.map(([n, kv]) => [n, kv.map(([k, v]): [string, Uint8Array] => [k, vAttr(v)])]);
const flagsOf = (o: { hidden?: boolean; soft?: boolean; smooth?: boolean; locked?: boolean }): number => 6 | (o.hidden ? 1 : 0) | (o.soft ? 8 : 0) | (o.smooth ? 16 : 0) | (o.locked ? 32 : 0);
const baseOf = (o: { hidden?: boolean; soft?: boolean; smooth?: boolean; locked?: boolean; layer?: number; mat?: number; attrs?: Dicts }): { flags: number; layer?: number; material?: number; attrs?: AttrDictsSpec } => ({
  flags: flagsOf(o),
  ...(o.layer !== undefined ? { layer: LAYER + o.layer } : {}),
  ...(o.mat !== undefined ? { material: MATERIAL + o.mat } : {}),
  ...(o.attrs ? { attrs: vDicts(o.attrs) } : {}),
});
function vffEnts(e: Ents, d: number): Uint8Array {
  const t = layout(e);
  const id = (kind: (typeof KINDS)[number], i: number): number => pid(d, kind, i);
  const point = (a: At): Uint8Array => {
    if (Array.isArray(a)) return dimPoint(1, a);
    if ('vertex' in a) return dimPoint(2, e.pts![a.vertex]!, id('vertex', t.map[a.vertex]!));
    const [p, q] = a.mid.map((v) => e.pts![v]!) as [V, V];
    return dimPoint(3, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], id('edge', edgeIndex(t.at, a.mid)));
  };
  const insts = (kind: string): Uint8Array[] =>
    (e.insts ?? []).flatMap((k, i) =>
      (k.kind ?? 'component') !== kind ? [] : [instance(id('instance', i), k.def + 1, k.m, { ...baseOf(k), ...(k.name !== undefined ? { name: k.name } : {}), ...(k.guid ? { guid: k.guid } : {}) })],
    );
  const arcs = (e.arcs ?? []).map((a, i) => {
    const members = t.edges.flatMap(([, , p], k) => (p.arc === i ? [k] : []));
    const y: V = [a.normal[1] * a.xaxis[2] - a.normal[2] * a.xaxis[1], a.normal[2] * a.xaxis[0] - a.normal[0] * a.xaxis[2], a.normal[0] * a.xaxis[1] - a.normal[1] * a.xaxis[0]];
    const D = -(a.normal[0] * a.center[0] + a.normal[1] * a.center[1] + a.normal[2] * a.center[2]);
    return { id: id('curve', i), first: id('edge', members[0]!), last: id('edge', members[members.length - 1]!), edgeCount: members.length, polygon: !!a.polygon, arc: [...a.center, ...a.normal, D, ...a.xaxis, ...y, Math.hypot(...a.xaxis), a.start, a.end] };
  });
  const sec = (e.sections ?? []).findIndex((s) => s.active);
  return entities(d < 0 ? (e.attrs ? 1_000 : undefined) : d + 1, {
    vertices: t.pts.map((p, i) => vertex(id('vertex', i), ...p)),
    edges: t.edges.map(([a, b, p], i) => edge(id('edge', i), id('vertex', a), id('vertex', b), { ...baseOf(p), ...(p.arc !== undefined ? { curve: id('curve', p.arc) } : {}) })),
    faces: (e.faces ?? []).map((f, i) =>
      face(
        id('face', i),
        planeOf(e.pts!, f.loops[0]!),
        t.uses[i]!.map((l) => l.map(([k, rev]): [number, boolean] => [id('edge', k), rev])),
        {
          ...baseOf(f),
          ...(f.back !== undefined ? { back: MATERIAL + f.back } : {}),
          ...(f.map ? { frontMap: { kind: 0, matrix: f.map } } : {}),
          ...(f.backMap ? { backMap: { kind: 0, matrix: f.backMap } } : {}),
        },
      ),
    ),
    groups: insts('group'),
    components: insts('component'),
    images: insts('image'),
    ...(e.attrs ? { attrs: vDicts(e.attrs) } : {}),
    extra: [
      ...curves(arcs),
      ...(e.texts ? [texts(e.texts.map((x, i) => ({ id: id('text', i), text: x.text, point: x.at ? point(x.at) : dimPoint(0, [0, 0, 0]), leaderType: x.type, ...(x.leader ? { leader: x.leader } : {}), ...(x.screen ? { screen: x.screen } : {}), arrow: x.arrow ?? 2, ...(x.font !== undefined ? { font: FONT + x.font } : {}), ...baseOf(x) })))] : []),
      ...(e.dims
        ? [
            linearDims(
              e.dims.map((x, i) => ({ id: id('dimension', i), text: x.text ?? '', start: point(x.start), end: point(x.end), normal: x.normal, xaxis: x.xaxis, alignment: x.alignment, offset: x.offset, textPos: x.textPos ?? 1, arrow: x.arrow ?? 3, aligned: !!x.aligned, ...(x.font !== undefined ? { font: FONT + x.font } : {}) })),
            ),
          ]
        : []),
      ...(e.radials ? [radialDims(e.radials.map((x, i) => ({ id: id('dimension', (e.dims?.length ?? 0) + i), edge: id('edge', edgeIndex(t.at, x.edge)), angle: x.angle, leader: x.leader, diameter: !!x.diameter, arrow: x.arrow ?? 3 })))] : []),
      ...(e.guides ? [guideLines(e.guides.map((g, i) => ({ id: id('guide', i), point: g.point, direction: g.dir, ...(g.range ? { range: g.range } : {}), ...baseOf(g) })))] : []),
      ...(e.guidePoints ? [guidePoints(e.guidePoints.map((g, i) => ({ id: id('guide', (e.guides?.length ?? 0) + i), point: g.point, ...(g.anchor ? { anchor: g.anchor } : {}), ...baseOf(g) })))] : []),
      ...(e.sections ? [sectionPlanes(e.sections.map((s, i) => ({ id: id('section', i), plane: s.plane, name: s.name, symbol: s.symbol, ...baseOf(s) })))] : []),
    ],
    ...(sec >= 0 ? { activeSection: id('section', sec) } : {}),
  });
}
function edgeIndex(at: Map<string, number>, [a, b]: [number, number]): number {
  const i = at.get(`${Math.min(a, b)},${Math.max(a, b)}`);
  if (i === undefined) throw new Error('없는 모서리');
  return i;
}
const sectionBits = (r: Render | undefined): number | undefined => r?.sections && Number(r.sections.planes) | (Number(r.sections.cuts) << 1);
/** 2020 이하에서 스타일 항목으로 적는 값: 단면 보이기·숨긴 개체 보기 */
const styleItems = (r: Render | undefined): [number, 4, number][] => {
  const bits = sectionBits(r);
  return [...(bits === undefined ? [] : [[7013, 4, bits] as [number, 4, number]]), ...(r?.hiddenObjects === undefined ? [] : [[7018, 4, Number(r.hiddenObjects)] as [number, 4, number]])];
};
const vRender = (r: Render): [number, Uint8Array][] => {
  const c = (v: V | undefined): Uint8Array => new Uint8Array(v ? [...v, 255] : [0, 0, 0, 0]);
  return [
    [0x733d, i32(r.mode ?? 2)],
    [0x733e, u8(r.xray ? 1 : 0)],
    [0x7340, u8(r.texture === false ? 0 : 1)],
    [0x734f, u8(r.profiles === false ? 0 : 1)],
    [0x7357, c(r.background)],
    [0x7358, c(r.foreground)],
    [0x735c, c(r.front)],
    [0x735d, c(r.back)],
    [0x7365, c(r.sky ?? [0, 0, 0])],
    [0x7367, c(r.ground ?? [0, 0, 0])],
    [0x7368, u8(r.sky ? 1 : 0)],
    [0x7369, u8(r.ground ? 1 : 0)],
    [0x7376, u8(r.sectionFill ? 1 : 0)],
    [0x7380, u8(r.hiddenGeometry ? 1 : 0)],
    ...(r.hiddenObjects === undefined ? [] : [[0x7381, u8(r.hiddenObjects ? 1 : 0)] as [number, Uint8Array]]),
    [0x7344, u8(r.texts === false ? 0 : 1)],
    [0x7345, u8(r.dims === false ? 0 : 1)],
    [0x735f, u8(r.fog ? 1 : 0)],
    [0x7360, c(r.fog?.color)],
    [0x7361, u8((r.fog?.useBackground ?? true) ? 1 : 0)],
    [0x7362, f64(r.fog?.start ?? -1)],
    [0x7363, f64(r.fog?.end ?? -1)],
    ...(r.sections ? [[0x7375, u8(sectionBits(r)!)] as [number, Uint8Array]] : []),
  ];
};
const axesRecord = (a: number[]): Uint8Array => tlv(0x4650, ...[0, 1, 2, 3].map((k) => tlv(0x4651 + k, f64(...a.slice(3 * k, 3 * k + 3)))));
const hiddenPid = (h: Hidden, m: Model): number => {
  const e = h.def === undefined ? m.root : m.defs![h.def]!.ents;
  const lists = { face: e.faces, edge: undefined, instance: e.insts, text: e.texts, dimension: undefined, guide: undefined, section: e.sections };
  if (lists[h.kind] && h.index >= lists[h.kind]!.length) throw new Error('없는 요소');
  return pid(h.def ?? -1, h.kind, h.index);
};
const pageFlags = (p: Page): { vff: number; mfc: number } => {
  const common = (p.camera ? 1 : 0) | (p.render ? 2 : 0) | (p.shadow ? 4 : 0) | (p.axes ? 8 : 0) | (p.layers ? 0x20 : 0) | (p.sections ? 0x40 : 0);
  return { vff: common | (p.hidden ? 0x180 : 0), mfc: common | (p.hidden ? 0x10 : 0) };
};

/** 그림자 설정 6590(모형 0204·장면 714e) */
const vShadow = (s: Shadow): Uint8Array =>
  tlv(0x6590, tlv(0x6591, u32(s.time)), tlv(0x6593, utf8(s.city)), tlv(0x6594, utf8(s.country)), tlv(0x6595, f64(s.lon)), tlv(0x6596, f64(s.lat)), tlv(0x6597, f64(s.tz)), tlv(0x6598, f64(...s.north)), tlv(0x6599, u8(s.display ? 1 : 0)), tlv(0x659b, u8(s.onFaces === false ? 0 : 1)), tlv(0x659c, u8(s.onGround === false ? 0 : 1)), tlv(0x659e, i32(s.light)), tlv(0x659f, i32(s.dark)));

/** 2021 이후 꼴 */
export function vffOf(m: Model): Uint8Array {
  const layers = m.layers ?? [{ name: 'Layer0' }];
  const styles = [...new Set(layers.flatMap((l) => (l.lineStyle ? [l.lineStyle] : [])))];
  let folderId = FOLDER;
  const folder = (f: Folder): FolderSpec => ({ id: folderId++, name: f.name, hidden: !!f.hidden, tags: (f.layers ?? []).map((l) => LAYER + l), children: (f.children ?? []).map(folder) });
  const folders = (m.folders ?? []).map(folder);
  const pages: PageOpts[] = (m.pages ?? []).map((p, i) => ({
    id: PAGE + i,
    name: p.name,
    ...(p.description !== undefined ? { description: p.description } : {}),
    flags: pageFlags(p).vff,
    ...(p.camera ? { camera: p.camera } : {}),
    ...(p.render ? { render: tlv(0x733c, ...vRender(p.render).map(([t, v]) => tlv(t, v))), style: 700 } : {}),
    ...(p.axes ? { axes: p.axes } : {}),
    ...(p.shadow ? { shadow: vShadow(p.shadow) } : {}),
    hidden: (p.hidden ?? []).map((h) => hiddenPid(h, m)),
    tags: (p.layers ?? []).map((l) => LAYER + l),
    sections: (p.sections ?? []).map((s) => pid(s.def ?? -1, 'section', s.index)),
    include: p.include !== false,
    ...(p.transition !== undefined ? { transition: p.transition } : {}),
    ...(p.delay !== undefined ? { delay: p.delay } : {}),
  }));
  const s = m.shadow;
  const t = m.textDefaults;
  const d = m.dimDefaults;
  const mats = m.materials ?? [];
  const props: Dicts = [...(m.name !== undefined ? ([['ModelProperties', [['Name', m.name]]]] as Dicts) : []), ...(m.properties ?? [])];
  const dat = modelDat({
    materials: mats.map((x, i) => [MATERIAL + i, x.name]),
    tags: layers.map((l, i) => ({ id: LAYER + i, name: l.name, hidden: !!l.hidden, ...(l.color ? { color: `색-${i}` } : {}), ...(l.lineStyle ? { lineStyle: LINE_STYLE + styles.indexOf(l.lineStyle) } : {}), ...(l.attrs ? { attrs: vDicts(l.attrs) } : {}) })),
    activeLayer: LAYER + (m.activeLayer ?? 0),
    ...(folders.length ? { tagFolders: folders } : {}),
    ...(styles.length ? { lineStyles: styles.map((n, i): [number, string] => [LINE_STYLE + i, n]) } : {}),
    definitions: (m.defs ?? []).map((x, i) => ({
      name: x.name,
      kind: { component: 0, group: 1, image: 2 }[x.kind],
      entities: vffEnts(x.ents, i),
      ...(x.guid ? { guid: x.guid } : {}),
      ...(x.description !== undefined ? { description: x.description } : {}),
      ...(x.path !== undefined ? { path: x.path } : {}),
      behavior: { glued: !!x.behavior?.glue, cutsOpening: !!x.behavior?.cuts, snapTo: x.behavior?.snap ?? 0, alwaysFaceCamera: !!x.behavior?.faceCamera, shadowsFaceSun: !!x.behavior?.shadowsSun, noScaleMask: x.behavior?.noScale ?? 0 },
    })),
    root: vffEnts(m.root, -1),
    ...(m.options ? { options: m.options.map(([n, kv]): [string, [string, Uint8Array][]] => [n, kv.map(([k, v]): [string, Uint8Array] => [k, vAttr(v)])]) } : {}),
    ...(m.camera ? { camera: m.camera } : {}),
    ...(m.render ? { rendering: vRender(m.render), styles: { list: [[700, '스타일']], active: 700 } } : {}),
    ...(pages.length ? { pages: { list: pages, ...(m.activePage !== undefined ? { active: PAGE + m.activePage } : {}) } } : {}),
    ...(m.fonts ? { fonts: m.fonts.map((f, i) => ({ id: FONT + i, ...f })) } : {}),
    ...(t ? { textDefaults: { ...(t.font !== undefined ? { font: FONT + t.font } : {}), ...(t.leaderFont !== undefined ? { leaderFont: FONT + t.leaderFont } : {}), arrow: t.arrow, leaderType: t.leaderType, color: [...t.color, 255], leaderColor: [...t.leaderColor, 255] } } : {}),
    ...(d ? { dimDefaults: { ...(d.font !== undefined ? { font: FONT + d.font } : {}), aligned: d.aligned, arrow: d.arrow, color: [...d.color, 255], textPos: d.textPos } } : {}),
    ...(props.length ? { properties: vDicts(props) } : {}),
    sections: [
      ...(s ? [tlv(0x0204, vShadow(s))] : []),
      ...(m.axes ? [tlv(0x01fc, axesRecord(m.axes))] : []),
    ],
  });
  return skpFile(dat, {
    materials: [
      ...mats.map((x): [string, string] => {
        let xml = materialXml(x.name, x.rgb, x.opacity === undefined ? 1 : 1 - x.opacity, x.opacity === undefined ? 0 : 1, !!x.texture, x.texture ? { file: x.texture.file, width: x.texture.width, height: x.texture.height, average: x.texture.avg, ...(x.texture.colorize !== undefined ? { colorizeType: x.texture.colorize } : {}) } : undefined);
        if (x.pbr) xml = xml.replace('  </mat:material>', `${x.pbr.xml}  </mat:material>`);
        if (x.attrs) xml = xml.replace('</materialDocument>', `${attrXml(x.attrs)}</materialDocument>`);
        return [x.name, xml];
      }),
      ...layers.flatMap((l, i): [string, string][] => (l.color ? [[`색-${i}`, materialXml(`색-${i}`, l.color)]] : [])),
      ],
    extra: [
      ...(m.render ? [{ name: 'styles/스타일/style.xml', data: utf8(styleXml([])) }] : []),
      ...mats.flatMap((x) => (x.texture ? [{ name: `materials/${x.name}/${x.texture.file}`, data: x.texture.image ?? IMAGE }] : [])),
      ...mats.flatMap((x) => (x.pbr?.images ?? []).map(([file, data]) => ({ name: `materials/${x.name}/${file}`, data }))),
    ],
  });
}
/** 재질 속성 사전 XML(글만) */
const attrXml = (d: Dicts): string =>
  `<n0:AttributeDictionaries xmlns:n0="types">${d
    .map(([n, kv]) => `<n0:AttributeDictionary name="${n}">${kv.map(([k, v]) => `<n0:Attribute key="${k}" type="10">${String(v)}</n0:Attribute>`).join('')}</n0:AttributeDictionary>`)
    .join('')}</n0:AttributeDictionaries>`;

// ── 2020 이하 ──────────────────────────────────────────────────
const mAttr = (a: Attr): MfcVal => {
  if (a === null) return mv.nil();
  if (typeof a === 'boolean') return mv.bool(a);
  if (typeof a === 'string') return mv.str(a);
  if (Array.isArray(a)) return mv.arr(...a.map(mAttr));
  if ('i16' in a) return mv.i16(a.i16);
  if ('i32' in a) return mv.i32(a.i32);
  if ('byte' in a) return mv.byte(a.byte);
  if ('f32' in a) return mv.f32(a.f32);
  if ('f64' in a) return mv.f64(a.f64);
  if ('color' in a) return mv.color(...a.color);
  if ('time' in a) return mv.time(a.time);
  if ('length' in a) return mv.length(a.length);
  if ('point' in a) return mv.point(...a.point);
  return mv.vec(...a.vec);
};
const mDicts = (d: Dicts): MfcDicts => d.map(([n, kv]) => [n, kv.map(([k, v]): [string, MfcVal] => [k, mAttr(v)])]);
function mfcEnts(e: Ents, d: number): MfcEntitiesSpec {
  const t = layout(e);
  const id = (kind: (typeof KINDS)[number], i: number): number => pid(d, kind, i);
  const at = (a: At): MfcAnchor => (Array.isArray(a) ? a : 'vertex' in a ? { vertex: t.map[a.vertex]! } : { edge: edgeIndex(t.at, a.mid), t: 0.5 });
  const own = (o: { hidden?: boolean; layer?: number; mat?: number; attrs?: Dicts }): { hidden?: boolean; layer?: number; material?: number; attrs?: MfcDicts } => ({
    ...(o.hidden ? { hidden: true } : {}),
    ...(o.layer !== undefined ? { layer: o.layer } : {}),
    ...(o.mat !== undefined ? { material: o.mat } : {}),
    ...(o.attrs ? { attrs: mDicts(o.attrs) } : {}),
  });
  const map12 = (q: number[] | undefined): number[] => [...(q ?? [1, 0, 0, 0, 1, 0, 0, 0, 1]), 0, 0, 0];
  return {
    vertices: t.pts,
    edges: t.edges.map(([a, b, p], i) => ({ a, b, pid: id('edge', i), ...own(p), ...(p.soft ? { soft: true } : {}), ...(p.smooth ? { smooth: true } : {}), ...(p.arc !== undefined ? { curve: p.arc } : {}) })),
    curves: (e.arcs ?? []).map((a, i) => ({ pid: id('curve', i), polygon: !!a.polygon, arc: { center: a.center, normal: a.normal, xaxis: a.xaxis, start: a.start, end: a.end } })),
    faces: (e.faces ?? []).map((f, i) => {
      const { material, ...rest } = own(f);
      return {
        plane: planeOf(e.pts!, f.loops[0]!),
        loops: t.uses[i]!.map((uses) => ({ uses })),
        pid: id('face', i),
        ...rest,
        ...(material !== undefined ? { front: material } : {}),
        ...(f.back !== undefined ? { back: f.back } : {}),
        ...(f.map || f.backMap ? { textureCoords: { front: map12(f.map), back: map12(f.backMap), frontFlags: f.map ? 1 : 0, backFlags: f.backMap ? 1 : 0 } } : {}),
      };
    }),
    instances: (e.insts ?? []).map((k, i) => ({ kind: k.kind ?? 'component', def: k.def, xform: k.m, pid: id('instance', i), ...own(k), ...(k.locked ? { locked: true } : {}), ...(k.name !== undefined ? { name: k.name } : {}), ...(k.guid ? { guid: k.guid } : {}) })),
    texts: (e.texts ?? []).map((x, i) => ({ text: x.text, leader: x.type, ...(x.at ? { at: at(x.at) } : {}), pid: id('text', i), ...own(x), ...(x.leader ? { leaderVec: x.leader } : {}), ...(x.screen ? { screen: x.screen } : {}), arrow: x.arrow ?? 2, ...(x.font !== undefined ? { font: x.font } : {}) })),
    linearDims: (e.dims ?? []).map((x, i) => ({ pid: id('dimension', i), text: x.text ?? '', start: at(x.start), end: at(x.end), normal: x.normal, xaxis: x.xaxis, alignment: x.alignment, distance: x.offset, textPos: x.textPos ?? 1, arrow: x.arrow ?? 3, aligned: !!x.aligned, ...(x.font !== undefined ? { font: x.font } : {}) })),
    radialDims: (e.radials ?? []).map((x) => ({ edge: edgeIndex(t.at, x.edge), angle: x.angle, distance: x.leader, diameter: !!x.diameter, arrow: x.arrow ?? 3 })),
    guides: [
      ...(e.guides ?? []).map((g, i) => ({ kind: 'line' as const, point: g.point, dir: g.dir, pid: id('guide', i), ...own(g), ...(g.range ? { range: g.range } : {}) })),
      ...(e.guidePoints ?? []).map((g, i) => ({ kind: 'point' as const, point: g.point, pid: id('guide', (e.guides?.length ?? 0) + i), ...(g.anchor ? { anchor: g.anchor } : {}), ...own(g) })),
    ],
    sections: (e.sections ?? []).map((s, i) => ({ plane: s.plane, name: s.name, symbol: s.symbol, pid: id('section', i), ...(s.layer !== undefined ? { layer: s.layer } : {}), ...(s.active ? { active: true } : {}) })),
    ...(e.attrs ? { attrs: mDicts(e.attrs) } : {}),
  };
}

/** 2020 이하 꼴(판 = 스키마 묶음) */
export function mfcOf(m: Model, schemas: 'v8' | 'v15' | 'v17' | 'v18' | 'v19' | 'v20' = 'v20'): Uint8Array {
  const folder = (f: Folder): MfcFolderSpec => ({ name: f.name, hidden: !!f.hidden, layers: f.layers ?? [], children: (f.children ?? []).map(folder) });
  const render = (r: Render): MfcPageSpec['rendering'] => ({ ...r, drawSky: !!r.sky, drawGround: !!r.ground });
  const styles = [...new Set((m.layers ?? []).flatMap((l) => (l.lineStyle ? [l.lineStyle] : [])))];
  const s = m.shadow;
  const t = m.textDefaults;
  const d = m.dimDefaults;
  // 단면·숨긴 개체 보이기는 렌더링 덩어리가 아니라 스타일 항목이라 값마다 스타일을 하나씩 둔다(0번은 항목 없는 「스타일」)
  const looks = new Map([m.render, ...(m.pages ?? []).map((p) => p.render)].map((r) => styleItems(r)).filter((x) => x.length).map((x) => [JSON.stringify(x), x]));
  const styleSpec = (items: [number, 4, number][]): { name: string; items: [number, 4, number][] } => ({ name: `스타일 ${items.map((x) => x[2]).join('·')}`, items });
  const styleOf = (r: Render | undefined): number => [...looks.keys()].indexOf(JSON.stringify(styleItems(r))) + 1;
  return mfcFile({
    schemas,
    ...(m.materials
      ? {
          materials: m.materials.map((x) => ({
            name: x.name,
            color: [...x.rgb, 255] as [number, number, number, number],
            ...(x.opacity !== undefined ? { transparency: 1 - x.opacity, useAlpha: true } : {}),
            ...(x.texture ? { texture: { image: x.texture.image ?? IMAGE, path: x.texture.file, width: x.texture.width, height: x.texture.height, avg: [...x.texture.avg, 255] as [number, number, number, number] } } : {}),
            ...(x.texture?.colorize !== undefined ? { type: 2 } : {}),
            ...(x.attrs ? { attrs: mDicts(x.attrs) } : {}),
          })),
        }
      : {}),
    ...(m.layers ? { layers: m.layers.map((l, i) => ({ name: l.name, pid: LAYER + i, ...(l.hidden ? { hidden: true } : {}), ...(l.color ? { color: l.color } : {}), ...(l.lineStyle ? { lineStyle: l.lineStyle } : {}), ...(l.attrs ? { attrs: mDicts(l.attrs) } : {}) })) } : {}),
    activeLayer: m.activeLayer ?? 0,
    ...(m.folders ? { folders: m.folders.map(folder) } : {}),
    ...(styles.length ? { lineStyles: styles } : {}),
    definitions: (m.defs ?? []).map((x, i) => ({ name: x.name, entities: mfcEnts(x.ents, i), ...(x.guid ? { guid: x.guid } : {}), ...(x.description !== undefined ? { description: x.description } : {}), ...(x.path !== undefined ? { path: x.path } : {}), ...(x.behavior ? { behavior: x.behavior } : {}) })),
    root: mfcEnts(m.root, -1),
    ...(m.root.attrs ? { rootAttrs: mDicts(m.root.attrs) } : {}),
    ...(m.fonts ? { fonts: m.fonts } : {}),
    defaults: {
      ...(t ? { ...(t.font !== undefined ? { textFont: t.font } : {}), ...(t.leaderFont !== undefined ? { leaderFont: t.leaderFont } : {}), textColor: t.color, leaderColor: t.leaderColor, leaderType: t.leaderType, leaderArrow: t.arrow } : {}),
      ...(d ? { ...(d.font !== undefined ? { dimFont: d.font } : {}), dimColor: d.color, dimArrow: d.arrow, dimAligned: d.aligned, dimTextPos: d.textPos } : {}),
    },
    ...(m.options ? { options: m.options.map(([n, kv]): [string, [string, MfcVal][]] => [n, kv.map(([k, v]): [string, MfcVal] => [k, mAttr(v)])]) } : {}),
    ...(m.name !== undefined ? { name: m.name } : {}),
    ...(m.camera ? { camera: m.camera } : {}),
    ...(m.render ? { rendering: render(m.render)! } : {}),
    styles: [{ name: '스타일' }, ...[...looks.values()].map(styleSpec)],
    activeStyle: styleOf(m.render),
    ...(styleOf(m.render) ? { currentStyle: styleSpec(styleItems(m.render)) } : {}),
    pages: (m.pages ?? []).map((p, i) => ({
      name: p.name,
      pid: PAGE + i,
      ...(p.description !== undefined ? { description: p.description } : {}),
      flags: pageFlags(p).mfc,
      ...(p.camera ? { camera: p.camera } : {}),
      ...(p.render ? { rendering: render(p.render)!, style: styleOf(p.render) } : {}),
      ...(p.axes ? { axes: p.axes } : {}),
      ...(p.shadow ? { shadow: p.shadow } : {}),
      hidden: p.hidden ?? [],
      layers: p.layers ?? [],
      sections: p.sections ?? [],
      include: p.include !== false,
      ...(p.transition !== undefined ? { transition: p.transition } : {}),
      ...(p.delay !== undefined ? { delay: p.delay } : {}),
    })),
    ...(m.activePage !== undefined ? { activePage: m.activePage } : {}),
    ...(s ? { shadow: s } : {}),
    ...(m.axes ? { axes: m.axes } : {}),
  });
}
