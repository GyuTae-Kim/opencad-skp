/**
 * 509차 — 같은 모형을 2021 이후 꼴(ZIP·TLV)과 2020 이하 꼴(MFC 객체 직렬화 — 2020·2019·2018·2017·2015·8판)로 적으면 같은 장면이 되는지, 그 장면이 STL·OBJ 변환과 같은 삼각형인지.
 * 명세 하나(tests/twowriters.ts)를 두 꼴로 적어 장면 전체(그물·모서리·점·무늬·모든 meta 칸)를 칸마다 그대로 견준다: 그룹·컴포넌트·그림 여러 단계, 거울·비등각·기울임·나눔수,
 * 구멍 있는 면, 부드러운·매끈한·숨긴 것, 앞뒤 재질·무늬 위치·불투명도·색 바꿈, 태그·폴더·선 종류·숨김, 장면(카메라·스타일·축·숨긴 것·태그·단면·시간), 글·치수·보조선·보조점·단면,
 * 속성 사전, 단위, 글꼴·기본값, 위치·그림자, 축. 처음 셈 — 무작위 1,200개(여섯 판)와 같은 모형을 여러 판으로 저장한 실제 파일 짝 28개(이 컴퓨터에서 읽기만 함) — 의 어긋남은 README 509차.
 *
 * 견주지 않는 것(한쪽 꼴이 담지 않거나 아직 읽지 못함):
 *   판·그릇 이름, 무늬의 꾸러미 자리, 놓인 곡선의 번호(묶음은 견줌) | 꼴마다 다를 수밖에 없는 이름표
 *   장면이 숨긴 태그 폴더(hiddenFolders) | 2020 이하 장면 기록에서 자리를 모름
 *   태그 폴더 < 2020 · 선 종류 < 2019 · 단면 이름(518차부터 기호 글도)과 단면 채우기 < 2018 · 인스턴스 GUID < 2014 | 그 판의 파일에 칸이 없음(단면은 SketchUp처럼 번호 이름·기호)
 *   면 무늬의 방향 투영(종류 2·3) · 다른 묶음의 정점에 붙은 치수 · 분류 체계 · 미리보기 그림 · 축·보조선·단면 보이기와 모서리 색 방식(스타일 항목) | 쓰기 도구가 2020 이하 꼴로 적지 못함
 * 510차: 그림 정의의 GUID도 견준다(509차까지는 2020 이하 읽기가 버려 뺐다 — SketchUp C API 기대값은 3~2026판 image_entity 표준 파일 모두 같은 GUID).
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { createDoc, hiddenNodeRanges, itemVisible, nodeSelection, revealNodesFor, selectionEntity, selectionText, tagHidden } from '../src/app/doc';
import { entityInfo } from '../src/app/entity';
import { triangleCount } from '../src/app/faces';
import { tagHiddenNodes } from '../src/app/tagnodes';
import { nodeName, subtractRanges } from '../src/app/tree';
import { mmPerSceneUnit } from '../src/app/units';
import { STL_FAR } from '../src/convert/meshfile';
import { FAR_TITLE, sceneToMeshFile } from '../src/convert/meshjob';
import { readSkpImages, skpToScene } from '../src/index';
import { mfcOf, vffOf, type At, type Attr, type Cam, type Dicts, type EdgeProps, type Ents, type Hidden, type Model, type Render, type V } from './twowriters';

const T3 = (x: number, y: number, z: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z, 1];
const c = Math.cos(0.6);
const s = Math.sin(0.6);
/** 회전 + 이동 + 나눔수(w) */
const TURN = [c, -s, 0, s, c, 0, 0, 0, 1, 5, -3, 2, 1];
const MIRROR = [-1, 0, 0, 0, 1, 0, 0, 0, 1, 12, 1, 0, 1];
const SKEWED = [4, 0, 0, 0, 1, 0, 0, 0, -6, 30, 2, 8, 2];
const GUID = (k: number): Uint8Array => Uint8Array.from({ length: 16 }, (_, i) => (i * 17 + k) & 255);

const box = (a: number, b: number, h: number): Pick<Ents, 'pts' | 'faces'> => ({
  pts: [[0, 0, 0], [a, 0, 0], [a, b, 0], [0, b, 0], [0, 0, h], [a, 0, h], [a, b, h], [0, b, h]],
  faces: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]].map((l) => ({ loops: [l] })),
});
const N = 12;
const tube = (r: number, h: number): Ents => ({
  pts: [0, h].flatMap((z) => Array.from({ length: N }, (_, i): V => [r * Math.cos((2 * Math.PI * i) / N), r * Math.sin((2 * Math.PI * i) / N), z])),
  faces: [
    { loops: [Array.from({ length: N }, (_, i) => N - 1 - i)] },
    { loops: [Array.from({ length: N }, (_, i) => N + i)], mat: 0 },
    ...Array.from({ length: N }, (_, i) => ({ loops: [[i, (i + 1) % N, ((i + 1) % N) + N, i + N]], mat: 1, back: 2 })),
  ],
  edge: (a, b) => (b - a === N ? { soft: true, smooth: true } : b < N ? { arc: 0 } : { arc: 1 }),
  arcs: [0, h].map((z) => ({ center: [0, 0, z] as V, normal: [0, 0, 1] as V, xaxis: [r, 0, 0] as V, start: 0, end: 2 * Math.PI })),
});

const FULL: Model = {
  materials: [
    { name: '벽돌', rgb: [180, 60, 40], attrs: [['제조', [['코드', 'A-1']]]] },
    { name: '나무', rgb: [140, 100, 60], texture: { file: 'wood.png', width: 12, height: 6, avg: [140, 100, 60] } },
    { name: '유리', rgb: [20, 200, 220], opacity: 0.4 },
    { name: '물든 나무', rgb: [10, 90, 160], texture: { file: 'tint.png', width: 3, height: 5, avg: [100, 90, 80], colorize: 0 } },
  ],
  layers: [
    { name: 'Layer0', color: [10, 20, 30] },
    { name: '벽', color: [200, 10, 10] },
    { name: '가구', color: [10, 200, 10], hidden: true },
    { name: '점선', color: [10, 10, 200], lineStyle: 'Dash', attrs: [['t', [['k', 'v']]]] },
    { name: '안쪽', color: [90, 90, 90] },
  ],
  activeLayer: 1,
  folders: [{ name: '바깥', layers: [1], children: [{ name: '속', hidden: true, layers: [4] }] }, { name: '빈' }],
  defs: [
    { name: '판', kind: 'component', guid: GUID(1), description: '구멍 난 판', path: 'C:\\a\\판.skp', behavior: { glue: true, cuts: true, snap: 2, faceCamera: false, noScale: 5 }, ents: {
      pts: [0, 1].flatMap((z) => ([[0, 0], [6, 0], [6, 4], [0, 4], [1, 1], [3, 1], [3, 2], [1, 2]] as const).map(([x, y]): V => [x, y, z])),
      faces: [
        { loops: [[0, 3, 2, 1], [4, 5, 6, 7]], mat: 1, map: [2, 0.5, 0, -0.5, 2, 0, 1, 3, 1] },
        { loops: [[8, 9, 10, 11], [12, 15, 14, 13]], back: 3, backMap: [1, 0, 0, 0, 1, 0, 0.25, 0.5, 1] },
        ...[[0, 1], [1, 2], [2, 3], [3, 0], [4, 7], [7, 6], [6, 5], [5, 4]].map(([a, b], i) => ({ loops: [[a!, b!, b! + 8, a! + 8]], ...(i === 0 ? { layer: 4, hidden: true } : {}) })),
      ],
      edge: (a, b) => (a === 0 && b === 1 ? { hidden: true } : a === 8 && b === 9 ? { mat: 0, layer: 3 } : {}),
      sections: [{ plane: [1, 0, 0, -2], name: '속 단면', symbol: 'B', active: true }],
      texts: [{ text: '판 글', at: { vertex: 9 }, leader: [1, 1, 3], type: 2 }],
      attrs: [['정의', [['재료', '합판']]]],
    } },
    { name: '원통', kind: 'component', ents: { ...tube(2, 5), radials: [{ edge: [0, 1], angle: 0.3, leader: 1.5 }, { edge: [12, 13], angle: 2, leader: 2, diameter: true, arrow: 4 }] } },
    { name: '묶음', kind: 'group', ents: { ...box(2, 3, 4), insts: [{ kind: 'group', def: 3, m: MIRROR, layer: 4, name: '안 묶음' }, { def: 0, m: T3(0, 0, 4), hidden: true }] } },
    { name: '안 묶음', kind: 'group', ents: { ...box(1, 1, 1), insts: [{ def: 1, m: SKEWED, mat: 0 }] } },
    { name: '그림', kind: 'image', guid: GUID(4), ents: { pts: [[0, 0, 0], [8, 0, 0], [8, 4, 0], [0, 4, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat: 1 }] } },
    { name: '사람', kind: 'component', behavior: { faceCamera: true, shadowsSun: true }, ents: { pts: [[0, 0, 0], [2, 0, 0], [2, 0, 6], [0, 0, 6]], faces: [{ loops: [[0, 1, 2, 3]], mat: 0 }] } },
  ],
  root: {
    ...box(10, 8, 3),
    loose: [[8, 9]],
    insts: [
      { kind: 'group', def: 2, m: TURN, mat: 2, locked: true, layer: 1, guid: GUID(9), attrs: [['IFC', [['종류', 'IfcWall']]]] },
      { kind: 'group', def: 2, m: T3(40, 0, 0), hidden: true },
      { def: 0, m: SKEWED, name: '판 하나', layer: 2 },
      { def: 1, m: MIRROR, mat: 0, layer: 3 },
      { def: 5, m: T3(-10, -10, 0) },
      { kind: 'image', def: 4, m: T3(0, 20, 0) },
    ],
    texts: [
      { text: '지시', at: { mid: [4, 5] }, leader: [2, 1, 4], type: 1, font: 0, mat: 0, arrow: 0 },
      { text: '핀', at: [1, 2, 3], leader: [0, 0, 5], type: 2, layer: 1 },
      { text: '화면', type: 0, screen: [0.25, 0.75], font: 1 },
      { text: '지시선 없이 점에', at: { vertex: 6 }, type: 0, screen: [0.5, 0.5] },
    ],
    dims: [
      { start: { vertex: 0 }, end: { vertex: 1 }, normal: [0, 0, 1], xaxis: [1, 0, 0], alignment: 0, offset: -3 },
      { start: { vertex: 0 }, end: { vertex: 6 }, normal: [0, 0, 1], xaxis: [1, 0, 0], alignment: 2, offset: 2, text: '폭 <>', textPos: 0, arrow: 1, aligned: true, font: 1 },
    ],
    guides: [{ point: [1, 1, 1], dir: [0, 0.6, 0.8], range: [0, 5] }, { point: [0, 0, 0], dir: [0, 0, 1], layer: 1 }],
    guidePoints: [{ point: [3, 3, 9] }, { point: [4, 3, 9], anchor: [4, 0, 0] }],
    sections: [{ plane: [0, 0.6, 0.8, -1], name: '단면 1', symbol: '1', active: true }, { plane: [1, 0, 0, -4], name: '단면 2', symbol: '2', layer: 1 }],
    attrs: [['모형', [['글', '값'], ['참', true], ['수', { f64: 1.5 }], ['정수', { i32: -7 }], ['길이', { length: 3 }], ['점', { point: [1, 2, 3] }], ['벡터', { vec: [0, 0, 1] }], ['색', { color: [1, 2, 3, 255] }], ['때', { time: 1_600_000_000 }], ['없음', null], ['목록', ['a', { i32: 2 }, [true]]]]]],
  },
  fonts: [{ face: '맑은 고딕', points: 14, bold: true }, { face: 'Arial', italic: true, worldSize: 2.5 }],
  textDefaults: { font: 1, leaderFont: 0, color: [1, 2, 3], leaderColor: [200, 100, 50], leaderType: 2, arrow: 4 },
  dimDefaults: { font: 0, color: [9, 99, 199], arrow: 2, aligned: false, textPos: 3 },
  options: [
    ['UnitsOptions', [['LengthUnit', { i32: 4 }], ['LengthFormat', { i32: 0 }], ['LengthPrecision', { i32: 2 }], ['AnglePrecision', { i32: 1 }], ['SuppressUnitsDisplay', false], ['AreaUnit', { i32: 4 }], ['VolumeUnit', { i32: 4 }], ['AreaPrecision', { i32: 1 }], ['VolumePrecision', { i32: 1 }]]],
    ['PageOptions', [['ShowTransition', true], ['TransitionTime', { f64: 1.5 }]]],
    ['SlideshowOptions', [['LoopSlideshow', true], ['SlideTime', { f64: 2 }]]],
  ],
  name: '집',
  camera: { eye: [100, -80, 60], target: [0, 0, 0], up: [0, 0, 1], fov: 40 },
  render: { background: [250, 240, 230], foreground: [10, 20, 30], front: [255, 255, 240], back: [160, 170, 180], sky: [100, 150, 250], ground: [90, 80, 70], fog: { useBackground: true, start: 50, end: 900 } },
  pages: [
    { name: '앞', description: '앞 모습', camera: { eye: [0, -90, 10], target: [0, 0, 10], up: [0, 0, 1], fov: 30, twoPoint: true }, layers: [1, 2], hidden: [{ kind: 'instance', index: 0 }, { kind: 'face', index: 2 }, { kind: 'instance', index: 0, def: 3 }, { kind: 'text', index: 1 }], sections: [{ index: 1 }, { index: 0, def: 0 }], transition: 3, delay: 0.5 },
    { name: '위', camera: { eye: [0, 0, 100], target: [0, 0, 0], up: [0, 1, 0], perspective: false, height: 60, aspect: 1.5 }, render: { mode: 1, background: [0, 0, 0], foreground: [255, 255, 255], front: [1, 2, 3], back: [4, 5, 6], profiles: false, xray: true, hiddenGeometry: true, sectionFill: true, texts: false, dims: false, fog: { color: [200, 210, 220], useBackground: false, start: -1, end: -1 } }, axes: [1, 2, 3, 0, 1, 0, -1, 0, 0, 0, 0, 1], include: false, layers: [], hidden: [] },
    { name: '재생만' },
  ],
  activePage: 1,
  shadow: { time: 1_700_000_000, city: '서울', country: '한국', lon: 127, lat: 37.5, tz: 9, north: [0.5, Math.sqrt(0.75), 0], light: 70, dark: 30, display: true, onGround: false },
  axes: [10, 20, 0, 0, 1, 0, -1, 0, 0, 0, 0, 1],
};
FULL.root.pts = [...FULL.root.pts!, [20, 20, 0], [25, 20, 0]];

/** 꼴마다 다를 수밖에 없는 이름(판·그릇·무늬 번호와 꾸러미 자리)을 빼고, 수 배열은 그대로 배열로 */
function plain(v: unknown, tex: Map<string, number>): unknown {
  if (typeof v === 'string') return tex.has(v) ? `tex${tex.get(v)}` : v;
  if (ArrayBuffer.isView(v)) return Array.from(v as unknown as ArrayLike<number>);
  if (Array.isArray(v)) return v.map((x) => plain(x, tex));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, plain(x, tex)]));
  return v;
}
/** 어긋난 칸 길과 두 값 */
function diff(a: unknown, b: unknown, at = '', out: string[] = []): string[] {
  if (out.length > 20) return out;
  if (typeof a === 'number' && typeof b === 'number') {
    if (!(a === b || (a !== a && b !== b) || Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)))) out.push(`${at}: ${a} ≠ ${b}`);
  } else if (a && b && typeof a === 'object' && typeof b === 'object' && Array.isArray(a) === Array.isArray(b)) {
    if (Array.isArray(a) && Array.isArray(b) && a.length !== b.length) out.push(`${at}.length: ${a.length} ≠ ${b.length} ${JSON.stringify(a).slice(0, 300)} ≠ ${JSON.stringify(b).slice(0, 300)}`);
    else for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) diff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${at}.${k}`, out);
  } else if (a !== b) out.push(`${at}: ${JSON.stringify(a)?.slice(0, 200)} ≠ ${JSON.stringify(b)?.slice(0, 200)}`);
  return out;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Scene = Record<string, any>;
/** 앱 해석 워커와 같은 선택으로 */
const parse = (b: Uint8Array): Scene3d => skpToScene(b, { name: 't', outline: true, extras: true, smooth: true, textures: readSkpImages(b).materials });
/** 견줄 장면: 꼴마다 다를 수밖에 없는 이름표를 뺀다 */
const plainScene = (sc: Scene3d): Scene => {
  const out = plain(sc, new Map((sc.textures ?? []).map((t, i) => [t.id, i]))) as Scene;
  // 놓인 곡선의 번호는 파일의 곡선 목록 차례라 꼴마다 다르다 — 처음 나온 차례로 매긴다(묶음과 원·호를 가르는 홀짝은 그대로)
  const curve = new Map<number, number>();
  out.meta.segmentCurves = out.meta.segmentCurves?.map((l: number[] | null) => l?.map((c) => (c < 0 ? c : 2 * (curve.get(c) ?? (curve.set(c, curve.size), curve.size - 1)) + (c & 1))) ?? null);
  delete out.meta.version;
  delete out.meta.container;
  for (const t of out.meta.textures ?? []) delete t.path;
  for (const p of out.meta.pages ?? []) delete p.hiddenFolders;
  return out;
};

// ── 무작위 모형(씨앗마다 같다) ──
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** 판이 담지 않는 것(폴더·선 종류)은 fit이 뺀다. 기본 태그(Layer0)는 숨기지 않는다(그 안쪽의 뜻은 equiv508·treetab492 몫) */
function randomModel(seed: number): Model {
  const r = rng(seed);
  const n = (k: number): number => Math.floor(r() * k);
  const p = (q: number): boolean => r() < q;
  const pick = <T,>(...l: T[]): T => l[n(l.length)]!;
  const f = (a: number, b: number): number => a + (b - a) * r();
  const v3 = (k = 10): V => [f(-k, k), f(-k, k), f(-k, k)];
  const unit = (): V => {
    const v = v3(1);
    const l = Math.hypot(...v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const maybe = <K extends string, T>(q: number, k: K, v: () => T): Partial<Record<K, T>> => (p(q) ? ({ [k]: v() } as Partial<Record<K, T>>) : {});
  const rgb = (): V => [n(256), n(256), n(256)];
  const nm = 1 + n(5);
  const nl = 1 + n(5);
  const nf = 1 + n(3);
  const nd = n(6);
  const mat = (): number => n(nm);
  const layer = (): number => n(nl);
  const dicts = (): Dicts => Array.from({ length: 1 + n(2) }, (_, i) => [`사전${i}`, Array.from({ length: 1 + n(3) }, (_, k) => [`열쇠${k}`, pick<Attr>('값', '', true, false, { f64: f(-5, 5) }, { i32: n(99) - 50 }, { length: f(0, 9) }, { point: v3() }, { color: [1, 2, 3, n(256)] }, { time: n(2 ** 31) }, null, { i16: -3 }, { byte: 200 }, { f32: 0.5 }, ['x', [{ i32: 1 }]])])]);
  const xf = (): number[] => {
    let m = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    const mul = (a: number[], b: number[]): number[] => [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => a[3 * i]! * b[j]! + a[3 * i + 1]! * b[3 + j]! + a[3 * i + 2]! * b[6 + j]!));
    if (p(0.6)) { const t = f(0, 7); m = mul(m, [Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t), 0, 0, 0, 1]); }
    if (p(0.3)) { const t = f(0, 7); m = mul(m, [1, 0, 0, 0, Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t)]); }
    if (p(0.4)) m = mul(m, [pick(1, 2, 0.5), 0, 0, 0, pick(1, 3), 0, 0, 0, pick(1, 0.25)]);
    if (p(0.3)) m = mul(m, pick([-1, 0, 0, 0, 1, 0, 0, 0, 1], [1, 0, 0, 0, 1, 0, 0, 0, -1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]));
    if (p(0.15)) m = mul(m, [1, 0.4, 0, 0, 1, 0, 0, 0, 1]);
    const w = pick(1, 1, 1, 2, 0.25);
    return [...m, ...v3(40)].map((x) => x * w).concat(w);
  };
  const ents = (d: number): Ents => {
    const pts: V[] = [];
    const faces: NonNullable<Ents['faces']> = [];
    const loose: [number, number][] = [];
    const arcs: NonNullable<Ents['arcs']> = [];
    const props = new Map<string, EdgeProps>();
    const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
    const add = (g: Ents): void => {
      const b = pts.length;
      const off = v3(15);
      const ab = arcs.length;
      for (const q of g.pts!) pts.push([q[0] + off[0], q[1] + off[1], q[2] + off[2]]);
      for (const a of g.arcs ?? []) arcs.push({ ...a, center: [a.center[0] + off[0], a.center[1] + off[1], a.center[2] + off[2]] });
      for (const q of g.faces ?? []) {
        faces.push({ ...q, loops: q.loops.map((l) => l.map((x) => x + b)) });
        for (const l of q.loops) l.forEach((x, k) => { const y = l[(k + 1) % l.length]!; const e = g.edge?.(Math.min(x, y), Math.max(x, y)); if (e) props.set(key(x + b, y + b), { ...e, ...(e.arc !== undefined ? { arc: e.arc + ab } : {}) }); });
      }
      for (const [x, y] of g.loose ?? []) { loose.push([x + b, y + b]); const e = g.edge?.(Math.min(x, y), Math.max(x, y)); if (e) props.set(key(x + b, y + b), { ...e, ...(e.arc !== undefined ? { arc: e.arc + ab } : {}) }); }
    };
    for (let k = n(3) + (d < 0 ? 1 : 0); k > 0; k--)
      add(pick<() => Ents>(() => box(f(1, 9), f(1, 9), f(1, 9)), () => tube(f(1, 4), f(1, 9)), () => ({ pts: FULL.defs![0]!.ents.pts!, faces: FULL.defs![0]!.ents.faces! }), () => ({ pts: [[0, 0, 0], [3, 0, 0], [6, 0, 0], [6, 3, 0], [5, 3, 0], [5, 1, 0], [1, 1, 0], [0, 4, 0]], faces: [{ loops: [[0, 1, 2, 3, 4, 5, 6, 7]] }] }),
        // 열린 호·다각형·면 밖 모서리
        () => ({ pts: [0, 1, 2, 3, 4].map((i): V => [3 * Math.cos(i * 0.3), 3 * Math.sin(i * 0.3), 0]), loose: [[0, 1], [1, 2], [2, 3], [3, 4]], edge: () => ({ arc: 0 }), arcs: [{ center: [0, 0, 0], normal: [0, 0, 1], xaxis: [3, 0, 0], start: 0, end: 1.2 }] }),
        () => ({ pts: [0, 1, 2, 3, 4, 5].map((i): V => [2 * Math.cos((i * Math.PI) / 3), 2 * Math.sin((i * Math.PI) / 3), 1]), faces: [{ loops: [[0, 1, 2, 3, 4, 5]] }], edge: () => ({ arc: 0 }), arcs: [{ center: [0, 0, 1], normal: [0, 0, 1], xaxis: [2, 0, 0], start: 0, end: 2 * Math.PI, polygon: true }] }),
      )());
    for (const q of faces) {
      delete q.map; delete q.backMap; delete q.mat; delete q.back; delete q.layer; delete q.hidden;
      Object.assign(q, maybe(0.5, 'mat', mat), maybe(0.3, 'back', mat), maybe(0.3, 'layer', layer), maybe(0.1, 'hidden', () => true), maybe(0.3, 'map', () => [f(0.2, 3), f(-1, 1), 0, f(-1, 1), f(0.2, 3), 0, f(-9, 9), f(-9, 9), 1]), maybe(0.2, 'backMap', () => [1, 0, 0, 0, 2, 0, f(-9, 9), 0, 1]), maybe(0.1, 'attrs', dicts));
    }
    const extra = new Map<string, EdgeProps>();
    const E = (a: number, b: number): EdgeProps => {
      const k = key(a, b);
      let e = extra.get(k);
      if (!e) extra.set(k, (e = { ...maybe(0.1, 'hidden', () => true), ...maybe(0.15, 'soft', () => true), ...maybe(0.15, 'smooth', () => true), ...maybe(0.2, 'layer', layer), ...maybe(0.2, 'mat', mat), ...maybe(0.05, 'attrs', dicts), ...props.get(k) }));
      return e;
    };
    const anyEdge = (): [number, number] => { const l = pick(...faces).loops[0]!; return [l[0]!, l[1]!]; };
    const at = (): At => (!faces.length || p(0.3) ? v3() : p(0.5) ? { vertex: pick(...faces).loops[0]![0]! } : { mid: anyEdge() });
    const kinds = d < 0 || d < nd - 1 ? Array.from({ length: n(d < 0 ? 6 : 3) }, () => d + 1 + n(nd - d - 1)).filter((x) => x < nd) : [];
    const insts = kinds.map((def) => ({ kind: defKind[def]!, def, m: xf(), ...maybe(0.4, 'name', () => pick('이름', 'a/b', '', '"q"')), ...maybe(0.3, 'guid', () => GUID(n(200))), ...maybe(0.12, 'hidden', () => true), ...maybe(0.2, 'locked', () => true), ...maybe(0.5, 'layer', layer), ...maybe(0.4, 'mat', mat), ...maybe(0.15, 'attrs', dicts) }));
    const rank = { group: 0, component: 1, image: 2 };
    insts.sort((a, b) => rank[a.kind] - rank[b.kind]);
    const arcEdge = arcs.length ? [...props].find(([, e]) => e.arc === 0 && !arcs[0]!.polygon)?.[0].split(',').map(Number) as [number, number] | undefined : undefined;
    const own = (): { layer?: number; hidden?: boolean } => ({ ...maybe(0.3, 'layer', layer), ...maybe(0.15, 'hidden', () => true) });
    return {
      pts, faces, loose, arcs, edge: E, insts,
      ...maybe(0.3, 'texts', () => Array.from({ length: 1 + n(2) }, () => pick<0 | 1 | 2>(0, 1, 2)).map((type) => ({ text: pick('글', '<b>', '여러\n줄', ''), ...(type ? { at: at() } : maybe(0.5, 'at', at)), leader: v3(5), type, screen: [r(), r()] as [number, number], ...maybe(0.5, 'arrow', () => n(5)), ...maybe(0.5, 'font', () => n(nf)), ...maybe(0.3, 'mat', mat), ...own() }))),
      ...maybe(0.3, 'dims', () => Array.from({ length: 1 + n(2) }, () => ({ start: at(), end: at(), normal: unit(), xaxis: unit(), alignment: n(3), offset: f(-5, 5), text: pick('', '<>', '길이 <> 쯤', '10'), textPos: pick(0, 1, 3), arrow: n(5), aligned: p(0.5), ...maybe(0.5, 'font', () => n(nf)) }))),
      ...(arcEdge && p(0.6) ? { radials: [{ edge: arcEdge, angle: f(0, 6), leader: f(0.5, 3), diameter: p(0.5), arrow: n(5) }] } : {}),
      ...maybe(0.3, 'guides', () => Array.from({ length: 1 + n(2) }, () => ({ point: v3(), dir: unit(), ...maybe(0.5, 'range', () => [f(-5, 0), f(0, 5)] as [number, number]), ...own() }))),
      ...maybe(0.2, 'guidePoints', () => [{ point: v3(), ...maybe(0.5, 'anchor', () => v3()), ...own() }]),
      ...maybe(0.3, 'sections', () => Array.from({ length: 1 + n(2) }, (_, i) => ({ plane: [...unit(), f(-5, 5)] as [number, number, number, number], name: `단면${i}`, symbol: String(i), active: i === 0 && p(0.6), ...maybe(0.3, 'layer', layer) }))),
      ...maybe(0.2, 'attrs', dicts),
    };
  };
  const defKind = Array.from({ length: nd }, () => pick<'group' | 'component' | 'image'>('group', 'group', 'component', 'component', 'image'));
  const defs = defKind.map((kind, i): NonNullable<Model['defs']>[number] => ({ name: pick(`정의${i}`, `정의 ${i}#1`, `a/${i}`), kind, ents: ents(i), ...maybe(0.4, 'guid', () => GUID(i)), ...maybe(0.3, 'description', () => '설명'), ...maybe(0.2, 'path', () => '/a/b.skp'), ...maybe(0.5, 'behavior', () => ({ glue: p(0.5), cuts: p(0.5), snap: n(5), faceCamera: p(0.3), shadowsSun: p(0.5), noScale: n(128) })) }));
  const root = ents(-1);
  const cam = (): Cam => ({ eye: v3(100), target: v3(5), up: p(0.5) ? [0, 0, 1] : unit(), perspective: p(0.7), fov: f(5, 100), height: f(5, 100), ...maybe(0.2, 'aspect', () => 1.5), ...maybe(0.2, 'twoPoint', () => true) });
  const render = (): Render => ({ mode: pick(0, 1, 2, 3, 4, 5), texture: p(0.7), xray: p(0.2), background: rgb(), foreground: rgb(), front: rgb(), back: rgb(), profiles: p(0.5), hiddenGeometry: p(0.2), sectionFill: p(0.5), ...maybe(0.5, 'texts', () => p(0.5)), ...maybe(0.5, 'dims', () => p(0.5)), ...maybe(0.4, 'fog', () => ({ ...maybe(0.5, 'color', rgb), useBackground: p(0.5), start: pick(-1, f(0, 99)), end: pick(-1, f(99, 999)) })), ...maybe(0.5, 'sky', rgb), ...maybe(0.5, 'ground', rgb) });
  const refs = (): Hidden[] => {
    const out: Hidden[] = [];
    for (const [def, e] of [[undefined, root], ...defs.map((d, i) => [i, d.ents] as const)] as [number | undefined, Ents][]) {
      const D = def === undefined ? {} : { def };
      (e.insts ?? []).forEach((_, index) => p(0.3) && out.push({ kind: 'instance', index, ...D }));
      (e.faces ?? []).forEach((_, index) => p(0.1) && out.push({ kind: 'face', index, ...D }));
      (e.texts ?? []).forEach((_, index) => p(0.3) && out.push({ kind: 'text', index, ...D }));
      (e.dims ?? []).forEach((_, index) => p(0.3) && out.push({ kind: 'dimension', index, ...D }));
      (e.sections ?? []).forEach((_, index) => p(0.3) && out.push({ kind: 'section', index, ...D }));
      (e.guides ?? []).forEach((_, index) => p(0.3) && out.push({ kind: 'guide', index, ...D }));
    }
    return out;
  };
  const secs = (): { index: number; def?: number }[] => [...(root.sections?.length ? [{ index: n(root.sections.length) }] : []), ...defs.flatMap((d, def) => (d.ents.sections?.length && p(0.5) ? [{ index: 0, def }] : []))];
  const left = Array.from({ length: nl }, (_, i) => i).filter((i) => i > 0);
  const folder = (depth: number): NonNullable<Model['folders']>[number] => ({ name: `폴더${n(99)}`, hidden: p(0.2), layers: left.splice(0, n(3)), children: depth < 2 && p(0.4) ? [folder(depth + 1)] : [] });
  const pages = Array.from({ length: n(4) }, (_, i): NonNullable<Model['pages']>[number] => ({ name: pick(`장면 ${i}`, '장면', ''), ...maybe(0.4, 'description', () => '설명'), ...maybe(0.7, 'camera', cam), ...maybe(0.5, 'render', render), ...maybe(0.2, 'axes', () => [...v3(), 0, 1, 0, -1, 0, 0, 0, 0, 1]), ...maybe(0.5, 'hidden', refs), ...maybe(0.5, 'layers', () => Array.from({ length: nl }, (_, k) => k).filter(() => p(0.4))), ...maybe(0.5, 'sections', secs), ...maybe(0.3, 'include', () => false), ...maybe(0.5, 'transition', () => f(0, 4)), ...maybe(0.5, 'delay', () => f(0, 4)) }));
  return {
    materials: Array.from({ length: nm }, (_, i) => ({ name: `재질${i}`, rgb: rgb(), ...maybe(0.4, 'opacity', () => pick(0, 0.05, 0.3, 0.9, 1)), ...maybe(0.4, 'texture', () => ({ file: `t${i}.png`, width: f(1, 20), height: f(1, 20), avg: rgb(), ...maybe(0.3, 'colorize', () => 0 as const) })), ...maybe(0.2, 'attrs', () => [['재질', [['글', '값']]]] as Dicts) })).map((m) => (m.texture && m.texture.colorize === undefined ? { ...m, texture: { ...m.texture, avg: m.rgb } } : m)),
    layers: Array.from({ length: nl }, (_, i) => ({ name: i ? `태그${i}` : 'Layer0', color: rgb(), ...(i ? maybe(0.2, 'hidden', () => true) : {}), ...maybe(0.2, 'lineStyle', () => pick('Dash', 'Dot')), ...maybe(0.2, 'attrs', dicts) })),
    activeLayer: n(nl),
    ...maybe(0.6, 'folders', () => Array.from({ length: 1 + n(2) }, () => folder(0))),
    defs,
    root,
    fonts: Array.from({ length: nf }, (_, i) => ({ face: `글꼴${i}`, points: 6 + n(40), bold: p(0.5), italic: p(0.5), ...maybe(0.3, 'worldSize', () => f(1, 9)) })),
    textDefaults: { ...maybe(0.5, 'font', () => n(nf)), ...maybe(0.5, 'leaderFont', () => n(nf)), color: rgb(), leaderColor: rgb(), leaderType: n(3), arrow: n(5) },
    dimDefaults: { ...maybe(0.5, 'font', () => n(nf)), color: rgb(), arrow: n(5), aligned: p(0.5), textPos: pick(0, 1, 3) },
    options: [
      ['UnitsOptions', [['LengthUnit', { i32: n(6) }], ['LengthFormat', { i32: n(4) }], ['LengthPrecision', { i32: n(7) }], ['AnglePrecision', { i32: n(4) }], ['SuppressUnitsDisplay', p(0.5)], ['AreaUnit', { i32: n(6) }], ['VolumeUnit', { i32: n(8) }], ['AreaPrecision', { i32: n(5) }], ['VolumePrecision', { i32: n(5) }]]],
      ...(p(0.6) ? [['PageOptions', [['ShowTransition', p(0.5)], ['TransitionTime', { f64: f(0, 4) }]]] as [string, [string, Attr][]]] : []),
      ...(p(0.6) ? [['SlideshowOptions', [['LoopSlideshow', p(0.5)], ['SlideTime', { f64: f(0, 4) }]]] as [string, [string, Attr][]]] : []),
    ],
    ...maybe(0.5, 'name', () => '모형'),
    ...maybe(0.7, 'camera', cam),
    render: render(),
    pages,
    ...(pages.length && p(0.6) ? { activePage: n(pages.length) } : {}),
    shadow: { time: 1_700_000_000, city: '서울', country: '한국', lon: f(-180, 180), lat: f(-90, 90), tz: n(24) - 12, north: [Math.sin(1), Math.cos(1), 0], light: n(101), dark: n(101), display: p(0.5), onFaces: p(0.5), onGround: p(0.5) },
    ...maybe(0.3, 'axes', () => [...v3(), 0, 1, 0, -1, 0, 0, 0, 0, 1]),
  };
}

// ── 삼각형 재기 ──
interface Mass { tris: number; area: number; vol: number; box: number[] }
const IN = 25.4;
/**
 * 명세에서 바로 잰 보이는 면(mm — 해석기를 쓰지 않는다): 삼각형 수 = 꼭짓점 − 2 + 2 × 구멍, 넓이·앞면 방향 부피·범위.
 * 519차: images가 거짓이면 그림(과 그 안쪽)을 뺀다 — STL·OBJ(SketchUp STL 내보내기처럼 그림을 담지 않는다)
 * 552차: ghosts가 참이면 숨긴 면과 숨긴 개체도 센다 — 스타일이 둘을 보이게 한 모형을 앱이 연 모습
 */
function massOf(m: Model, images = true, ghosts = false): Mass {
  const out: Mass = { tris: 0, area: 0, vol: 0, box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] };
  const off = new Set<number>();
  (m.layers ?? []).forEach((l, i) => l.hidden && off.add(i));
  const walk = (list: NonNullable<Model['folders']>, hidden: boolean): void => {
    for (const f of list) {
      const h = hidden || !!f.hidden;
      if (h) for (const l of f.layers ?? []) off.add(l);
      walk(f.children ?? [], h);
    }
  };
  walk(m.folders ?? [], false);
  type Put = (p: V) => V;
  const place = (e: Ents, at: Put, flip: boolean): void => {
    for (const f of e.faces ?? []) {
      if ((f.hidden && !ghosts) || (f.layer !== undefined && off.has(f.layer))) continue;
      const loops = f.loops.map((l) => l.map((v) => at(e.pts![v]!)));
      out.tris += loops.reduce((n, l) => n + l.length, 0) - 2 + 2 * (loops.length - 1);
      const N: V = [0, 0, 0];
      let vol = 0;
      for (const l of loops)
        l.forEach((a, k) => {
          const b = l[(k + 1) % l.length]!;
          const x: V = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
          for (let q = 0; q < 3; q++) { N[q] = N[q]! + x[q]!; out.box[q] = Math.min(out.box[q]!, a[q]!); out.box[q + 3] = Math.max(out.box[q + 3]!, a[q]!); }
        });
      const o = loops[0]![0]!;
      vol = (N[0] * o[0] + N[1] * o[1] + N[2] * o[2]) / 6;
      out.area += Math.hypot(...N) / 2;
      out.vol += flip ? -vol : vol;
    }
    for (const k of e.insts ?? []) {
      if ((k.hidden && !ghosts) || (k.layer !== undefined && off.has(k.layer))) continue;
      if (!images && (k.kind === 'image' || m.defs![k.def]!.kind === 'image')) continue;
      const a = k.m.map((x) => x / k.m[12]!);
      const det = a[0]! * (a[4]! * a[8]! - a[5]! * a[7]!) - a[1]! * (a[3]! * a[8]! - a[5]! * a[6]!) + a[2]! * (a[3]! * a[7]! - a[4]! * a[6]!);
      place(m.defs![k.def]!.ents, (p) => at([0, 1, 2].map((r) => a[3 * r]! * p[0] + a[3 * r + 1]! * p[1] + a[3 * r + 2]! * p[2] + a[9 + r]!) as V), flip !== det < 0);
    }
  };
  place(m.root, (p) => [p[0] * IN, p[1] * IN, p[2] * IN], false);
  return out;
}
/** 삼각형(점 셋) 목록을 잰다 */
function massOfTris(list: Iterable<readonly [V, V, V]>): Mass {
  const out: Mass = { tris: 0, area: 0, vol: 0, box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] };
  for (const [a, b, c] of list) {
    out.tris++;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as V;
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as V;
    const x: V = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    out.area += Math.hypot(...x) / 2;
    out.vol += (x[0] * a[0] + x[1] * a[1] + x[2] * a[2]) / 6;
    for (const p of [a, b, c]) for (let q = 0; q < 3; q++) { out.box[q] = Math.min(out.box[q]!, p[q]!); out.box[q + 3] = Math.max(out.box[q + 3]!, p[q]!); }
  }
  return out;
}
function* stlTris(data: ArrayBuffer): Generator<[V, V, V]> {
  if (!data.byteLength) return;
  const dv = new DataView(data);
  for (let t = 0, n = dv.getUint32(80, true); t < n; t++) yield [0, 1, 2].map((v) => [0, 1, 2].map((k) => dv.getFloat32(84 + t * 50 + 12 + v * 12 + k * 4, true))) as [V, V, V];
}
function* objTris(data: ArrayBuffer): Generator<[V, V, V]> {
  const v: V[] = [];
  for (const l of new TextDecoder().decode(data).split('\n')) {
    const p = l.split(' ').slice(1).map(Number);
    if (l.startsWith('v ')) v.push(p as V);
    else if (l.startsWith('f ')) yield p.map((i) => v[i - 1]!) as [V, V, V];
  }
}
/** 앱이 처음 열었을 때 보이는 삼각형(mm — 항목 보이기·태그·숨긴 구간) */
function* appTris(sc: Scene3d): Generator<[V, V, V]> {
  const d = createDoc('t.skp', 1, { scene: sc, ms: 0 });
  d.hiddenTagNodes = tagHiddenNodes(d);
  const k = mmPerSceneUnit(sc.units);
  const hidden = hiddenNodeRanges(d);
  for (const [i, m] of sc.meshes.entries()) {
    if (!itemVisible(d, i) || (m.group !== undefined && tagHidden(d, m.group))) continue;
    const o = m.origin ?? [0, 0, 0];
    for (const r of subtractRanges([{ start: 0, count: triangleCount(m) }], hidden.get(i)))
      for (let t = r.start; t < r.start + r.count; t++) yield [0, 1, 2].map((c) => { const x = m.indices ? m.indices[3 * t + c]! : 3 * t + c; return [0, 1, 2].map((a) => (m.positions[3 * x + a]! + o[a]!) * k); }) as [V, V, V];
  }
}
const sameMass = (a: Mass, b: Mass): string[] => {
  const size = Math.max(1, ...a.box.filter(Number.isFinite).map(Math.abs));
  const bad: string[] = [];
  if (a.tris !== b.tris) bad.push(`삼각형 ${a.tris} ≠ ${b.tris}`);
  if (Math.abs(a.area - b.area) > 1e-4 * Math.max(1, a.area)) bad.push(`넓이 ${a.area} ≠ ${b.area}`);
  if (Math.abs(a.vol - b.vol) > 1e-4 * Math.max(1, a.area * size)) bad.push(`부피 ${a.vol} ≠ ${b.vol}`);
  if (a.box.some((x, i) => x !== b.box[i] && Math.abs(x - b.box[i]!) > 1e-4 * size)) bad.push(`범위 ${a.box} ≠ ${b.box}`);
  return bad;
};

const FORMS = ['v20', 'v19', 'v18', 'v17', 'v15', 'v8'] as const;
type Form = (typeof FORMS)[number];
/** 그 판의 파일이 담는 것만 남긴 명세 */
function fit(m: Model, form: Form): Model {
  const out = { ...m };
  if (form !== 'v20') delete out.folders;
  if (form !== 'v20' && form !== 'v19') out.layers = m.layers!.map(({ lineStyle: _, ...l }) => (void _, l));
  return out;
}
/** 그 판이 담지 않는 칸과 남은 차이(머리말 표)를 뺀다 */
function level(x: Scene, form: Form): Scene {
  const { treeInfo, sectionPlanes, pages, style } = x.meta;
  if (form === 'v8' && treeInfo) delete treeInfo.guid;
  if (form === 'v17' || form === 'v15' || form === 'v8') {
    // 518차: 기호 글(symbol)도 — 2018 전 파일은 SketchUp처럼 번호(자리·노드는 같다)
    for (const q of sectionPlanes ?? []) {
      delete q.name;
      delete q.symbol;
    }
    for (const y of [style, ...(pages ?? []).map((p: Scene) => p.style)]) if (y) delete y.sectionFill;
  }
  return x;
}
/** 두 꼴의 장면이 같고, 앱이 보이는 것 = STL = OBJ = 명세에서 바로 잰 값 */
function check(name: string, m: Model, form: Form, bad: string[]): void {
  const spec = fit(m, form);
  const files = [vffOf(spec), mfcOf(spec, form)] as const;
  const [a, b] = files.map((f) => parse(f)) as [Scene3d, Scene3d];
  for (const d of diff(level(plainScene(a), form), level(plainScene(b), form))) bad.push(`${name} ${form} ${d}`);
  // 552차: 앱은 스타일의 숨긴 형상 보기를 따른다(숨긴 개체 값은 적지 않아 같은 값) — STL·OBJ는 늘 뺀다
  const want = massOf(spec, true, spec.render?.hiddenGeometry === true);
  const file = massOf(spec, false);
  for (const [k, sc] of [['2021+', a], [form, b]] as const) {
    const stl = sceneToMeshFile(sc, 't.skp', 'stl');
    const list: [string, Mass, Mass][] = [['앱', want, massOfTris(appTris(sc))], ['STL', file, massOfTris(stlTris(stl.data))], ['OBJ', file, massOfTris(objTris(sceneToMeshFile(sc, 't.skp', 'obj').data))]];
    if (stl.triangles !== file.tris) bad.push(`${name} ${k} 결과 줄의 삼각형 수 ${stl.triangles} ≠ ${file.tris}`);
    for (const [n, w, x] of list) for (const d of sameMass(w, x)) bad.push(`${name} ${k} ${n}: ${d}`);
  }
}

describe('509차: 같은 모형을 2021 이후 꼴과 2020 이하 꼴로 적으면 같은 장면이고, 앱·STL·OBJ가 같은 삼각형이다', () => {
  it.each(FORMS)('모두 담은 모형과 무작위 모형 20개: %s', (form) => {
    const bad: string[] = [];
    check('모두 담은 모형', FULL, form, bad);
    for (let s = 1 + FORMS.indexOf(form); s <= 120; s += FORMS.length) check(`씨앗 ${s}`, randomModel(s), form, bad);
    expect(bad.length, bad.slice(0, 12).join('\n')).toBe(0);
  });

  it('선택 탭의 부피·넓이와 삼각형 수·범위 = STL(닫힌 입체 셋 × 변환 여섯 × 단위 여섯 × 두 꼴)', () => {
    const bad: string[] = [];
    const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-4 * Math.max(Math.abs(a), Math.abs(b), 1e-12);
    const shapes: [string, Ents][] = [['상자', box(3, 2, 1)], ['원기둥', tube(2, 5)], ['구멍 난 판', { pts: FULL.defs![0]!.ents.pts!, faces: FULL.defs![0]!.ents.faces! }]];
    const k1000 = (k: number): number[] => [k, 0, 0, 0, k, 0, 0, 0, k, 5 * k, 5 * k, 5 * k, 1];
    for (const [shape, g] of shapes)
      for (const [xf, m] of [['이동', T3(1, 2, 3)], ['회전', TURN], ['거울', MIRROR], ['비등각·거울·나눔수', SKEWED], ['1000배', k1000(1000)], ['1/1000배', k1000(0.001)]] as [string, number[]][])
        for (const unit of [0, 1, 2, 3, 4, 5]) {
          const ents: Ents = { pts: g.pts!, faces: g.faces!.map((f) => ({ loops: f.loops })) };
          const model: Model = { defs: [{ name: '것', kind: 'component', ents }], root: { insts: [{ def: 0, m }] }, options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]] };
          const want = massOf(model);
          for (const [form, file] of [['2021+', vffOf(model)], ['2020', mfcOf(model)]] as const) {
            const sc = parse(file);
            const k = mmPerSceneUnit(sc.units);
            const { treeInfo, triangles } = sc.meta as Scene;
            const stl = massOfTris(stlTris(sceneToMeshFile(sc, 't.skp', 'stl').data));
            const size = [...sc.bounds!.min, ...sc.bounds!.max].map((v) => v * k);
            if (!near(treeInfo.volume?.[0] * k ** 3, stl.vol) || !near(treeInfo.area[0] * k * k, stl.area) || triangles !== stl.tris || size.some((v, i) => Math.abs(v - stl.box[i]!) > 1e-5 * Math.max(1, Math.abs(v))) || sameMass(want, stl).length)
              bad.push(`${shape} ${xf} 단위 ${unit} ${form}`);
          }
        }
    expect(bad).toEqual([]);
  });

  it('545차 선택·재질 탭의 값 = 손으로 센 값(두 꼴): 늘린 그룹 안 항목의 크기, 숨겼지만 장면이 보이는 개체의 면·모서리·상태·재질, 뒷면에 칠한 넓이', () => {
    const S = (x: number, y: number, z: number, to = 0): number[] => [x, 0, 0, 0, y, 0, 0, 0, z, to, 0, 0, 1];
    const cube = box(10, 20, 30);
    const model: Model = {
      materials: [{ name: '빨강', rgb: [200, 40, 40] }, { name: '파랑', rgb: [40, 60, 200] }],
      layers: [{ name: 'Layer0' }, { name: '벽 · 안' }],
      defs: [
        { name: '상자', kind: 'component', ents: { pts: cube.pts!, faces: cube.faces!.map((f, i) => ({ ...f, mat: 0, ...(i ? {} : { back: 1 }) })) } },
        { name: '묶음', kind: 'group', ents: { insts: [{ def: 0, m: S(1, 1, 1), name: '안' }] } },
        { name: '바깥 묶음', kind: 'group', ents: { insts: [{ kind: 'group', def: 1, m: S(2, 2, 2), name: '가운데' }] } },
      ],
      root: {
        pts: [[0, -40, 0], [10, -40, 0], [10, -30, 0], [0, -30, 0]],
        faces: [{ loops: [[0, 1, 2, 3]], back: 1 }],
        insts: [{ kind: 'group', def: 2, m: S(1, 1, 3), name: '바깥' }, { def: 0, m: S(1, 1, 1, 200), name: '숨긴 개체', hidden: true, layer: 1 }],
      },
      pages: [{ name: '보임', hidden: [] }],
      options: [['UnitsOptions', [['LengthUnit', { i32: 0 }]]]],
    };
    for (const [form, file] of [['2021+', vffOf(model)], ['2020', mfcOf(model)]] as const) {
      const d = createDoc('t.skp', 1, { scene: parse(file), ms: 0 });
      const k = mmPerSceneUnit(d.scene.units) / IN;
      const r = (v: number, p = 1): number => Math.round(v * k ** p * 1e3) / 1e3;
      const t = d.tree!;
      const row = (name: string): unknown[] => {
        const n = [...Array(t.count).keys()].find((i) => nodeName(t, i) === name)!;
        d.selection = nodeSelection(d, n);
        const e = selectionEntity(d);
        return [e.size!.map((v) => r(v)), r(e.area!, 2), e.faces, e.edges, !!e.hidden];
      };
      // 바깥(높이 3배) > 가운데(2배) > 안: 10×20×30 상자가 20×40×180으로 놓였다 — 넓이 2 × (800 + 3600 + 7200)
      const placed = [[20, 40, 180], 23200, 6, 12, false];
      expect.soft([row('바깥'), row('가운데'), row('안')], `${form} 늘린 그룹 안`).toEqual([placed, placed, placed]);
      expect.soft(row('숨긴 개체'), `${form} 숨긴 개체`).toEqual([[10, 20, 30], 2200, 6, 12, true]);
      d.revealNodes = revealNodesFor(d, new Set())!;
      expect.soft(row('숨긴 개체'), `${form} 장면이 보이는 숨긴 개체`).toEqual([[10, 20, 30], 2200, 6, 12, false]);
      // 숨긴 것은 모형의 수·재질·태그 줄에는 들지 않는다(그린 것만 — 전과 같다)
      expect.soft([d.info.faces, d.info.edges], `${form} 모형`).toEqual([7, 16]);
      expect.soft(Object.fromEntries(d.materials.map((m) => [m.name, [m.faces, m.backFaces, r(m.area!, 2)]])), `${form} 재질`).toEqual({ 빨강: [6, 0, 23200], 파랑: [0, 2, 900], '기본 재질': [1, 0, 100] });
      const mats = (id: string): (string | undefined)[] => [...new Set(d.scene.meshes.filter((m) => m.id.startsWith(id)).map((m) => d.meshMaterial.get(m.id)))];
      expect.soft([mats('skp-hidden-'), mats('skp-reveal-')], `${form} 누른 면의 재질`).toEqual([['빨강'], ['빨강']]);
    }
  });

  it('546차 선택 탭의 모서리 「길이」: 원·호는 참 호 길이(늘린 그룹 안까지), 다각형 도구·타원이 된 원은 선분의 합 · 다시 보이는 숨긴 면의 「뒷면 재질」(두 꼴)', () => {
    const S = (x: number, y: number, z: number, to: number): number[] => [x, 0, 0, 0, y, 0, 0, 0, z, to, 0, 0, 1];
    const ring = (r: number, n: number, polygon: boolean): Ents => ({ pts: [...Array(n).keys()].map((i): V => [r * Math.cos((2 * Math.PI * i) / n), r * Math.sin((2 * Math.PI * i) / n), 0]), faces: [{ loops: [[...Array(n).keys()]] }], edge: () => ({ arc: 0 }), arcs: [{ center: [0, 0, 0], normal: [0, 0, 1], xaxis: [r, 0, 0], start: 0, end: 2 * Math.PI, polygon }] });
    const cube = box(1, 1, 1);
    const model: Model = {
      materials: [{ name: '빨강', rgb: [200, 40, 40] }, { name: '파랑', rgb: [40, 60, 200] }],
      layers: ['Layer0', '원', '두 배', '타원', '육각형', '사분호'].map((name) => ({ name })),
      defs: [
        { name: '원', kind: 'component', ents: ring(10, 24, false) },
        { name: '육각형', kind: 'component', ents: ring(10, 6, true) },
        { name: '사분호', kind: 'component', ents: { pts: [0, 1, 2].map((i): V => [50 * Math.cos((Math.PI * i) / 4), 50 * Math.sin((Math.PI * i) / 4), 0]), loose: [[0, 1], [1, 2]], edge: () => ({ arc: 0 }), arcs: [{ center: [0, 0, 0], normal: [0, 0, 1], xaxis: [50, 0, 0], start: 0, end: Math.PI / 2 }] } },
        { name: '칠한 상자', kind: 'component', ents: { pts: cube.pts!, faces: cube.faces!.map((f, i) => ({ ...f, mat: 0, ...(i ? {} : { back: 1 }) })) } },
      ],
      root: {
        insts: [
          { def: 0, m: S(1, 1, 1, 0), layer: 1 }, { def: 0, m: S(2, 2, 2, 100), layer: 2 }, { def: 0, m: S(2, 1, 1, 200), layer: 3 },
          { def: 1, m: S(1, 1, 1, 300), layer: 4 }, { def: 2, m: S(1, 1, 1, 400), layer: 5 }, { def: 3, m: S(1, 1, 1, 500), hidden: true },
        ],
      },
      pages: [{ name: '보임', hidden: [] }],
      options: [['UnitsOptions', [['LengthUnit', { i32: 0 }]]]],
    };
    // 2:1로 늘린 정이십사각형의 둘레(손셈)
    const at = (i: number): V => [20 * Math.cos((Math.PI * i) / 12), 10 * Math.sin((Math.PI * i) / 12), 0];
    const ellipse = [...Array(24).keys()].reduce((s, i) => s + Math.hypot(at(i + 1)[0] - at(i)[0], at(i + 1)[1] - at(i)[1]), 0);
    for (const [form, file] of [['2021+', vffOf(model)], ['2020', mfcOf(model)]] as const) {
      const d = createDoc('t.skp', 1, { scene: parse(file), ms: 0 });
      const k = mmPerSceneUnit(d.scene.units) / IN;
      const edge = (tag: string): unknown[] => {
        d.selection = { kind: 'edge', item: d.scene.lines.findIndex((l) => l.group === tag && l.id.startsWith('skp-edges-')), seg: 1 };
        const e = selectionEntity(d);
        return [Math.round(e.length! * k * 1e3) / 1e3, e.radius ? Math.round(e.radius * k * 1e3) / 1e3 : null, e.segments];
      };
      expect.soft(['원', '두 배', '타원', '육각형', '사분호'].map(edge), form).toEqual([
        [62.832, 10, 24], // 2π × 10 — 전에는 선분의 합 62.653
        [125.664, 20, 24],
        [Math.round(ellipse * 1e3) / 1e3, null, 24],
        [60, 10, 6],
        [78.54, 50, 2], // 선분 둘뿐이어도 π/2 × 50 — 전에는 76.537
      ]);
      const back = d.scene.meshes.flatMap((m, item) => {
        if (!m.id.startsWith('skp-reveal-')) return [];
        d.selection = { kind: 'face', item, start: 0, count: 2 };
        const e = selectionEntity(d);
        return [`${e.material} / ${e.backMaterial}`];
      });
      expect.soft(back.sort(), `${form} 다시 보이는 면`).toEqual(['빨강 / null', '빨강 / 파랑']);
    }
  });

  it('547차 돌려 놓은 둥근 것이 든 그룹의 크기는 고를 때 정점으로 센다(늘림·거울·돌린 그룹·깊은 단계) · 숨긴 형상 면의 「뒷면 재질」 · STL·OBJ가 빠뜨린 숨긴 삼각형 수(두 꼴)', () => {
    const P = (sx: number, to: number): number[] => [sx, 0, 0, 0, 1, 0, 0, 0, 1, to, 0, 0, 1];
    const R = (deg: number, to: number): number[] => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), 0, -Math.sin((deg * Math.PI) / 180), Math.cos((deg * Math.PI) / 180), 0, 0, 0, 1, to, 0, 0, 1];
    // 12각기둥이라 30°의 배수로 돌리면 가로·세로가 그대로 지름 20이다
    const model: Model = {
      materials: [{ name: '나무', rgb: [140, 100, 60] }, { name: '빨강', rgb: [200, 40, 40] }, { name: '파랑', rgb: [40, 60, 200] }],
      layers: [{ name: 'Layer0' }, { name: '꺼진 태그', hidden: true }],
      defs: [
        { name: '원기둥', kind: 'component', ents: tube(10, 30) },
        { name: '상자', kind: 'component', ents: box(10, 20, 30) },
        { name: '원기둥 그룹', kind: 'group', ents: { insts: [{ def: 0, m: R(30, 0), name: '돌린 것' }] } },
        { name: '상자 그룹', kind: 'group', ents: { insts: [{ def: 1, m: R(45, 0) }] } },
      ],
      root: {
        pts: [[0, -40, 0], [10, -40, 0], [10, -30, 0], [0, -30, 0]],
        faces: [{ loops: [[0, 1, 2, 3]], mat: 1, back: 2, hidden: true }],
        insts: [
          { kind: 'group', def: 2, m: P(1, 0), name: '그대로' }, { kind: 'group', def: 2, m: P(-2, 100), name: '거울 두 배' }, { kind: 'group', def: 2, m: R(60, 200), name: '돌린 그룹' },
          { kind: 'group', def: 3, m: P(1, 300), name: '네모' }, { def: 1, m: P(1, 400), layer: 1 }, { def: 1, m: P(1, 500), hidden: true },
        ],
      },
      options: [['UnitsOptions', [['LengthUnit', { i32: 0 }]]]],
    };
    for (const [form, file] of [['2021+', vffOf(model)], ['2020', mfcOf(model)]] as const) {
      const scene = parse(file);
      const d = createDoc('t.skp', 1, { scene, ms: 0 });
      const k = mmPerSceneUnit(d.scene.units) / IN;
      const t = d.tree!;
      const size = (name: string): unknown[] => {
        d.selection = nodeSelection(d, [...Array(t.count).keys()].find((i) => nodeName(t, i) === name)!);
        const e = selectionEntity(d);
        return [...e.size!.map((v) => Math.round(v * k * 100) / 100), !!e.sizeLoose];
      };
      const side = Math.round(30 * Math.SQRT1_2 * 100) / 100;
      // 전에는 상자의 여덟 꼭짓점 어림이라 20 × (cos 30° + sin 30°) = 27.32
      expect.soft(['그대로', '거울 두 배', '돌린 그룹', '네모', '돌린 것'].map(size), form).toEqual([[20, 20, 30, false], [40, 20, 30, false], [20, 20, 30, false], [side, side, 30, false], [20, 20, 30, false]]);
      const ghosts = d.scene.meshes.flatMap((m, item) => {
        if (!m.id.startsWith('skp-hidden-')) return [];
        d.selection = { kind: 'face', item, start: 0, count: 2 };
        const e = selectionEntity(d);
        return [`${e.material} / ${e.backMaterial}`];
      });
      expect.soft(ghosts.sort(), `${form} 숨긴 형상`).toEqual(['기본 재질 / null', '빨강 / 파랑']);
      // 숨긴 면 하나(2)·숨긴 상자(12)·꺼진 태그의 상자(12)
      for (const f of ['stl', 'obj'] as const) expect.soft([sceneToMeshFile(scene, 't.skp', f).triangles, sceneToMeshFile(scene, 't.skp', f).hidden], `${form} ${f}`).toEqual([3 * 44 + 12, 26]);
    }
  });

  it('548차 모서리 길이·반지름·면 넓이의 「~」는 반올림일 때만 — 원점에서 12 m·돌린 그룹에서도(좌표의 float32 잡음은 반올림이 아니다)', () => {
    const M = 1 / 0.0254;
    const wall = (t: number): Pick<Ents, 'pts' | 'faces'> => {
      const b = box(t * M, 3 * M, 2.4 * M);
      return { ...b, pts: b.pts!.map(([x, y, z]): V => [x + 12.3 * M, y + 4 * M, z]) };
    };
    const n = 24;
    const pipe: Ents = { pts: [...Array(n).keys()].map((i): V => [(12.7 + 0.05 * Math.cos((2 * Math.PI * i) / n)) * M, (9.1 + 0.05 * Math.sin((2 * Math.PI * i) / n)) * M, 0]), faces: [{ loops: [[...Array(n).keys()]] }], edge: () => ({ arc: 0 }), arcs: [{ center: [12.7 * M, 9.1 * M, 0], normal: [0, 0, 1], xaxis: [0.05 * M, 0, 0], start: 0, end: 2 * Math.PI }] };
    const id = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
    const h = Math.SQRT1_2;
    const model: Model = {
      layers: ['Layer0', '벽', '돌린 벽', '관', '10.4 cm 벽'].map((name) => ({ name })),
      defs: [{ name: '벽', kind: 'group', ents: wall(0.1) }, { name: '관', kind: 'group', ents: pipe }, { name: '두꺼운 벽', kind: 'group', ents: wall(0.104) }, { name: '돌린 관', kind: 'group', ents: { insts: [{ kind: 'group', def: 1, m: [h, -h, 0, h, h, 0, 0, 0, 1, 0, 0, 0, 1] }] } }],
      root: { insts: [{ kind: 'group', def: 0, m: id, layer: 1 }, { kind: 'group', def: 0, m: [...TURN.slice(0, 9), 0, 0, 0, 1], layer: 2 }, { kind: 'group', def: 1, m: id, layer: 3 }, { kind: 'group', def: 2, m: id, layer: 4 }, { kind: 'group', def: 3, m: id, name: '돌린 관 묶음' }] },
      // 십진 미터, 소수 둘째 자리
      options: [['UnitsOptions', [['LengthUnit', { i32: 4 }], ['LengthFormat', { i32: 0 }], ['LengthPrecision', { i32: 2 }]]]],
    };
    for (const [form, file] of [['2021+', vffOf(model)], ['2020', mfcOf(model)]] as const) {
      const d = createDoc('t.skp', 1, { scene: parse(file), ms: 0 });
      const texts = (tag: string): string[] => {
        const got = new Set<string>();
        const add = (): void => void got.add(selectionText(d, d.selection).replace(/ · (기본 재질|태그 ).*/, ''));
        d.scene.lines.forEach((l, item) => {
          if (l.group !== tag || !l.id.startsWith('skp-edges-')) return;
          for (let seg = 0; seg < l.positions.length / 6; seg++) {
            d.selection = { kind: 'edge', item, seg };
            add();
          }
        });
        d.scene.meshes.forEach((m, item) => {
          const runs = d.faceIndex.faceRuns[item];
          if (m.group === tag && runs) runs.forEach((start, i) => {
            d.selection = { kind: 'face', item, start, count: (runs[i + 1] ?? triangleCount(m)) - start };
            add();
          });
        });
        return [...got].sort();
      };
      // 547차에 정점으로 세기 시작한 크기(안쪽에 비스듬히 돌린 관)도 같다
      const turned = d.tree!.names.indexOf('돌린 관 묶음');
      d.selection = { kind: 'node', index: turned };
      const row = entityInfo(selectionEntity(d), d.units, mmPerSceneUnit(d.scene.units)).rows.find((r) => r.label === '크기')!.value;
      expect.soft(row, `${form} 돌린 관 묶음`).toBe('0.10 m × 0.10 m × 0.00 m');
      const wallText = ['면 · 넓이 0.24 m²', '면 · 넓이 0.30 m²', '면 · 넓이 7.20 m²', '모서리 · 길이 0.10 m', '모서리 · 길이 2.40 m', '모서리 · 길이 3.00 m'];
      expect.soft(texts('벽'), form).toEqual(wallText);
      expect.soft(texts('돌린 벽'), `${form} 돌린 그룹`).toEqual(wallText);
      expect.soft(texts('관'), `${form} 관`).toEqual(['곡선 · 길이 ~ 0.31 m · 반지름 0.05 m', '면 · 넓이 ~ 0.01 m²']);
      // 참 반올림은 그대로 「~」
      expect.soft(texts('10.4 cm 벽'), `${form} 참 반올림`).toEqual(['면 · 넓이 7.20 m²', '면 · 넓이 ~ 0.25 m²', '면 · 넓이 ~ 0.31 m²', '모서리 · 길이 2.40 m', '모서리 · 길이 3.00 m', '모서리 · 길이 ~ 0.10 m']);
    }
  });

  it('513차: 속성 값의 시각은 두 꼴 모두 부호 있는 32비트 초 — 1970년 앞·2038년 1월 끝까지 SketchUp C API가 되읽는 값 그대로', () => {
    // SketchUp C API(SUTypedValueSetTime → 2021·2020·8판으로 저장 → 다시 열어 SUTypedValueGetTime)는 세 판 모두 −86,400을 −86,400, −2^31을 −2^31로 되읽는다.
    // 전에는 2020 이하 읽기만 부호 없이 읽어(mfcstate.ts typedValue) 1969-12-31이 2106-02-06, 1901-12-13이 2038-01-19로 보였다
    const TIMES: [number, string][] = [
      [-(2 ** 31), '1901-12-13T20:45:52Z'],
      [-86_400, '1969-12-31T00:00:00Z'],
      [-1, '1969-12-31T23:59:59Z'],
      [0, '1970-01-01T00:00:00Z'],
      [1_760_000_000, '2025-10-09T08:53:20Z'],
      [2 ** 31 - 1, '2038-01-19T03:14:07Z'],
    ];
    const model: Model = { root: { attrs: [['때', TIMES.map(([t], i): [string, Attr] => [`t${i}`, { time: t }])]] } };
    const want = Object.fromEntries(TIMES.map(([, iso], i) => [`t${i}`, iso]));
    const got = ([['2021+', vffOf(model)], ...FORMS.map((f) => [f, mfcOf(model, f)])] as [string, Uint8Array][]).map(([form, file]) => {
      const m = parse(file).meta as Scene;
      return [form, m.attributes?.[m.modelAttrs]?.['때']];
    });
    expect(got).toEqual([['2021+', want], ...FORMS.map((f) => [f, want])]);
  });

  it.each([
    ['25 km', [1e6, -1e6, 0]],
    ['측량 좌표(동 200 km · 북 550 km)', [200e6 / IN, 550e6 / IN, 40e3 / IN]],
  ] as [string, V][])('원점에서 먼 모형 %s: STL은 원점 가까이로 옮겨 담고 알리며, OBJ는 원래 자리 — 둘 다 모양이 그대로', (_name, at) => {
    const model = (to: V): Model => ({ defs: [{ name: '것', kind: 'group', ents: box(3, 2, 1) }], root: { insts: [{ kind: 'group', def: 0, m: [...TURN.slice(0, 9), ...to, 1] }] } });
    // 원점에 놓고 재서 자리만 더한다(먼 자리의 벡터곱은 배정밀도로도 모자란다)
    const near = massOf(model([0, 0, 0]));
    const want: Mass = { ...near, box: near.box.map((v, i) => v + at[i % 3]! * IN) };
    const sc = parse(vffOf(model(at)));
    const stl = sceneToMeshFile(sc, 't.skp', 'stl');
    const got = massOfTris(stlTris(stl.data));
    const moved = at.map((v, k) => (Math.abs(v * IN) > STL_FAR ? Math.floor(want.box[k]! / 1000) * 1000 : 0));
    expect(sameMass({ ...want, box: want.box.map((v, i) => v - moved[i % 3]!), vol: got.vol }, got)).toEqual([]);
    expect(Math.abs(got.vol / near.vol - 1)).toBeLessThan(1e-3);
    expect([stl.notice?.title, stl.notice?.text.length]).toEqual([[FAR_TITLE], 1]);
    for (const v of moved) expect(String(stl.notice!.text[0])).toContain(` ${(0 - v).toLocaleString('en-US')}`);
    const obj = sceneToMeshFile(sc, 't.skp', 'obj');
    const o = massOfTris(objTris(obj.data));
    expect(obj.notice).toBeUndefined();
    expect(Math.abs(o.area / want.area - 1)).toBeLessThan(1e-4);
    expect(o.box.every((v, i) => Math.abs(v - want.box[i]!) < 1e-3), `${o.box} ≠ ${want.box}`).toBe(true);
  });
});
