/**
 * 600차: 장면 하나를 종이의 그림으로 — 「도면 한 벌」(sheetsview.ts)의 셈(DOM 없음). 쪽에 놓는 것은 sheetlay.ts, 숨은 선은 convert/hide.ts, 단면으로 자르는 것은 convert/cut.ts다
 *
 * - 장면의 모습: 장면을 눌렀을 때(app.ts applyPage)와 같은 규칙으로 문서의 사본을 바꾼다(posed). 장면이 기억하지 않는 것은 지금 화면 그대로다. 보고 있는 화면은 바뀌지 않는다
 * - 축척: 평행 투영이고 보는 방향이 모형의 축이나 보이는 면(602차 — 돌려 놓은 건물의 입면)에 똑바로 선 장면만 적는다. 원근과 비스듬한 장면은 자로 재면 틀리므로 「축척 없음」이다(561차의 원칙. 면을 보는 것도 그것의 whyNoScale이다)
 * - 자리: 장면의 틀(화면 전체 높이와 16:10이나 고정한 종횡비)과 보이는 것이 겹치는 네모를 그림 자리의 가운데에 놓는다. 모형 한쪽을 크게 본 장면은 그 데만, 모형보다 넓게 본 장면은 모형에 맞춰
 *   모형 밖에 적은 치수와 글도 그 틀 안에 있으면 함께 들게 한다. 글은 축척이 달라도 종이에서 같은 크기라, 크기를 바꿔 가며 다 드는 축척을 찾는다
 * - 선: 보이는 모서리와 둥근 것의 겉선, 단면이 자른 자리의 테두리, 모형에 적힌 치수선과 지시선. 부드러운 모서리와 숨긴 모서리, 안내선은 그리지 않는다
 *   원근은 (x ÷ 깊이, y ÷ 깊이, 1 ÷ 깊이)로 옮기면 곧은 것은 곧고 평평한 것은 평평한 채라 같은 셈을 쓴다. 눈 바로 앞과 화면 밖은 옮기기 전에 자른다
 * - 평행 투영에서 보는 방향으로 놓인 치수는 빼고 몇 개인지 말한다(sheetdims.ts). 글이 차지하는 자리에도 넣지 않는다
 * - 닫힌 입체를 자른 자리는 막힌 것으로 본다(스타일의 단면 채우기와 상관없이): 속이 빈 상자로 보이지 않게
 * - 일의 양: 모으고 옮기는 것은 삼각형과 선분의 수, 가리는 것은 hide.ts. 모습이 같은 장면들은 모은 것을 나눠 쓴다(sameKey)
 */
import { cameraBasis, computeFrame, type CameraState, projectToScreen, type ViewFrame, viewCamera } from 'opencad-viewer3d/camera';
import { billboardAngle, billboardMatrix, towardCamera } from 'opencad-viewer3d/billboard';
import type { Box3 } from 'opencad-viewer3d';
import { cutScene } from '../convert/cut';
import { type Shape, shapeOf, sightOf, type Sight } from '../convert/hide';
import { pieces, runTree } from '../convert/remesh';
import type { Vec3 } from '../meta';
import { type AnnotationItem, annotationCandidates, annotationHiddenRanges, applySceneHidden, layoutAnnotations, type Placement, prepareDimensions, prepareSections, prepareTexts, tagHiddenNodes } from './annotations';
import { screenMark, type ScreenMark } from './dimmarks';
import { canHideNode, itemVisible, MODEL_EDGE_ID, nodeHiddenForLabels, revealNodesFor, type SkpDoc, styleHidden } from './doc';
import { visibleParts } from './exportparts';
import { triangleCount } from './faces';
import type { PageSection, ScenePage } from './pages';
import type { MeshCut, SceneParts } from './protocol';
import { pagePlan, type PagePlan, SCENE_REF_ASPECT, withFov } from './scenecam';
import { alongParts, leadFinder, runsAlong } from './sheetdims';
import { offTags } from './tagnodes';
import { isAncestor, subtractRanges } from './tree';
import { mmPerSceneUnit } from './units';

/** 종이 1 mm를 몇 화소로 볼지: 화면 크기 글(12 pt = 16화소)이 종이에서 3 mm가 된다 */
export const PX = 16 / 3;
/** 축과 나란하다고 볼 각(라디안). printscale.ts와 같다 */
const SQUARE = 1e-3;
type V3 = readonly [number, number, number] | readonly number[];
/** 점들의 좌표를 목록에 잇는다 */
const lay = (to: number[], ...l: readonly (readonly number[])[]): void => { for (const p of l) for (const v of p) to.push(v); };
const dot = (a: V3, b: V3): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** 그릴 것 하나: 장면이나, 장면이 없는 파일의 표준 보기 */
export interface Subject {
  page: ScenePage | null;
  camera: CameraState;
  /** 틀의 종횡비. 파일이 고정한 것이나 16:10 */
  aspect: number;
  plan: PagePlan | null;
  /** 602차: 모형의 축과는 비스듬하지만 보이는 면에 똑바로 섰다(보이는 것을 재며 안다) */
  flat?: boolean;
}
export function subjectOf(d: Pick<SkpDoc, 'sectionPlanesRaw' | 'cuts'>, page: ScenePage, now: CameraState): Subject {
  const plan = pagePlan(page, { sectionPlanes: d.sectionPlanesRaw, cuts: d.cuts, viewerFovY: now.fovY });
  return { page, plan, camera: plan.camera ?? now, aspect: page.camera?.aspect ?? SCENE_REF_ASPECT };
}
/** 장면이 없는 파일의 처음 값 */
export const STANDARD = ['front', 'top', 'right', 'seIso'] as const;
export type Standard = (typeof STANDARD)[number];
export function standardOf(view: Standard, box: Box3, now: CameraState): Subject {
  const { roll: _, shiftX: _x, shiftY: _y, ...base } = now;
  void _, void _x, void _y;
  return { page: null, plan: null, aspect: SCENE_REF_ASPECT, camera: viewCamera({ ...base, projection: 'orthographic' }, view, box, SCENE_REF_ASPECT) };
}

/** 축척을 적을 수 없는 까닭. null이면 적는다 */
export function noScale({ camera: c, flat }: Pick<Subject, 'camera' | 'flat'>): 'persp' | 'skew' | null {
  if (c.projection !== 'orthographic') return 'persp';
  const { back } = cameraBasis(c);
  return flat || back.some((v) => Math.abs(v) >= Math.cos(SQUARE)) ? null : 'skew';
}

/** 장면을 골랐을 때의 문서(사본). 화면의 문서는 바꾸지 않는다 */
export function posed(d: SkpDoc, { page, plan }: Pick<Subject, 'page' | 'plan'>): SkpDoc {
  const out: SkpDoc = {
    ...d, selection: null, compare: undefined, plates: undefined,
    hiddenTags: new Set(d.hiddenTags), hiddenFolders: new Set(d.hiddenFolders), hiddenNodes: new Set(d.hiddenNodes), hiddenOutline: new Set(d.hiddenOutline), hiddenOwn: new Set(d.hiddenOwn), revealNodes: new Set(d.revealNodes),
  };
  if (page && plan) {
    if (plan.hiddenTags) out.hiddenTags = new Set([...plan.hiddenTags].filter((t) => d.tags.some((x) => x.name === t)));
    if (plan.hiddenFolders) out.hiddenFolders = plan.hiddenFolders;
    applySceneHidden(out.hiddenNodes, page);
    if (plan.hiddenNodes) {
      out.hiddenOutline.clear();
      out.hiddenOwn.clear();
      for (const n of plan.hiddenNodes) if (canHideNode(d, n)) out.hiddenNodes.add(n);
      out.revealNodes = revealNodesFor(d, plan.hiddenNodes) ?? out.revealNodes;
    }
    const st = plan.style;
    if (st) {
      out.showTexts = st.texts ?? out.showTexts;
      out.showDimensions = st.dimensions ?? out.showDimensions;
      out.showSectionPlanes = st.sectionPlanes ?? out.showSectionPlanes;
      styleHidden(out, st);
    }
  }
  // 안내선은 그리는 동안의 줄이지 도면의 선이 아니다
  out.showGuides = false;
  out.hiddenTagNodes = tagHiddenNodes(out);
  return out;
}
/** 자를 단면들. now: 화면에 켜진 것(장면이 단면을 기억하지 않으면 그대로) */
export const cutsOf = ({ plan }: Pick<Subject, 'plan'>, now: readonly MeshCut[]): MeshCut[] =>
  plan?.setsSection ? plan.sections.map(({ normal, offset, plane }: PageSection) => ({ normal, offset, node: plane.node })) : [...now];

// ───────────────────────── 모으기 ─────────────────────────

/** 장면의 모습 하나에서 모은 것(mm, base에서) */
export interface Solids {
  shape: Shape;
  /** 단면이 자른 자리의 테두리 */
  rim: Float64Array;
  base: Vec3;
  mm: number;
}
/** 두 장면이 같은 것을 모으는가 */
export const sameKey = (parts: SceneParts, cuts: readonly MeshCut[], c: CameraState, turning: boolean, lines: boolean): string => JSON.stringify([parts, cuts, turning ? [c.yaw, c.pitch, c.target, c.distance, c.projection] : 0, lines]);
/** 카메라를 보는 것이 보이는 것 가운데 있는가: 보는 방향마다 모양이 다르다 */
export const hasTurning = (d: Pick<SkpDoc, 'scene'>, parts: SceneParts): boolean => parts.some(([item]) => !!d.scene.meshes[item]?.billboard);

/** 그물의 점을 세계로: 배치 행렬과 원점, 카메라를 보는 것의 돌림 */
type Put = (p: ArrayLike<number>, i: number) => [number, number, number];
export const putter = (m: { matrix?: ArrayLike<number>; origin?: readonly number[] }, spin: ArrayLike<number> | null): Put => (p, i) => {
  const M = m.matrix;
  const o = m.origin;
  let [x, y, z] = [p[i]!, p[i + 1]!, p[i + 2]!];
  if (M) [x, y, z] = [M[0]! * x + M[4]! * y + M[8]! * z + M[12]!, M[1]! * x + M[5]! * y + M[9]! * z + M[13]!, M[2]! * x + M[6]! * y + M[10]! * z + M[14]!];
  if (o) [x, y, z] = [x + o[0]!, y + o[1]!, z + o[2]!];
  return spin ? [spin[0]! * x + spin[4]! * y + spin[12]!, spin[1]! * x + spin[5]! * y + spin[13]!, z] : [x, y, z];
};
export function spinOf(m: { billboard?: { origin: [number, number, number]; front?: [number, number, number] } }, c: CameraState): ArrayLike<number> | null {
  if (!m.billboard) return null;
  const { back } = cameraBasis(c);
  const eye = c.target.map((v, k) => v + c.distance * back[k]!);
  const { origin, front = [0, -1, 0] } = m.billboard;
  return billboardMatrix(origin, billboardAngle(front, towardCamera(origin, eye, back, c.projection === 'perspective', c.yaw)));
}

/** 보이는 것을 부품(그룹)마다의 삼각형과 모서리로. lines가 거짓이면 가리는 면만(음영 그림의 치수선을 가릴 때) */
export function* gatherScene(d: SkpDoc, parts: SceneParts, cuts: readonly MeshCut[], c: CameraState, lines: boolean): Generator<void, Solids> {
  let scene = d.scene;
  let own = parts;
  if (cuts.length) {
    yield;
    const got = cutScene(scene, { parts, edges: true, hidden: 0, meshes: scene.meshes.length, triangles: scene.meshes.reduce((n, m) => n + triangleCount(m), 0), cuts: [...cuts] });
    [scene, own] = [got.scene, got.scope.parts];
    yield;
  }
  const mm = mmPerSceneUnit(scene.units);
  const nm = scene.meshes.length;
  const b = d.scene.bounds;
  const base = (b ? [0, 1, 2].map((k) => (b.min[k]! + b.max[k]!) / 2) : [0, 0, 0]) as Vec3;
  const bodies = new Map<number, number[]>();
  const [edges, silent, rim]: number[][] = [[], [], []];
  const add = (to: number[], p: readonly number[]): void => { to.push((p[0]! - base[0]) * mm, (p[1]! - base[1]) * mm, (p[2]! - base[2]) * mm); };
  let steps = 0;
  for (const [item, list] of pieces(scene, runTree(scene), own)) {
    if (item < nm) {
      const m = scene.meshes[item]!;
      const put = putter(m, spinOf(m, c));
      for (const { node, start, count } of list) {
        let body = bodies.get(node);
        if (!body) bodies.set(node, (body = []));
        for (let t = 3 * start; t < 3 * (start + count); t++) {
          add(body, put(m.positions, 3 * (m.indices?.[t] ?? t)));
          if (++steps % 16_384 === 0) yield;
        }
      }
      if (m.edges) for (let i = 0; i < m.edges.length; i += 3) add(edges!, put(m.edges, i));
      continue;
    }
    const l = scene.lines[item - nm]!;
    if (!lines || d.extras?.soft.has(l.id)) continue;
    const to = /^skp-edges-cut-/.test(l.id) ? rim! : edges!;
    const put = putter(l, null);
    for (const { start, count } of list) for (let i = 6 * start; i < 6 * (start + count); i += 3) {
      add(to, put(l.positions, i));
      if (++steps % 16_384 === 0) yield;
    }
  }
  const tris = [...bodies.values()].map((x) => Float64Array.from(x));
  if (!lines) {
    const all = new Float64Array(tris.reduce((n, x) => n + x.length, 0));
    let at = 0;
    for (const x of tris) {
      all.set(x, at);
      at += x.length;
    }
    return { shape: { tris: all, edges: new Float64Array(0), folds: { ends: new Float64Array(0), third: [] }, round: [], tol: 0.05 }, rim: new Float64Array(0), base, mm };
  }
  // 숨긴 모서리는 겉선으로도 그리지 않는다. 자른 자리의 테두리는 굵게 따로 그린다
  const shown = new Set(parts.map(([item]) => item));
  d.scene.lines.forEach((l, k) => {
    if (!d.extras?.hidden.has(l.id) || !MODEL_EDGE_ID.test(l.id) || shown.has(d.scene.meshes.length + k)) return;
    const put = putter(l, null);
    for (let i = 0; i < l.positions.length; i += 3) add(silent!, put(l.positions, i));
  });
  const shape = yield* shapeOf(tris, Float64Array.from(edges!), Float64Array.from([...silent!, ...rim!]));
  return { shape, rim: Float64Array.from(rim!), base, mm };
}

// ───────────────────────── 자리 ─────────────────────────

/** 보이는 것이 보는 방향의 가로와 세로에서 차지하는 범위(장면 단위). 원근이면 깊이로 나눈 값에 대상까지의 거리를 곱한 것. 보이는 것이 없으면 null */
export function* extentOf(d: SkpDoc, parts: SceneParts, c: CameraState): Generator<void, [x0: number, y0: number, x1: number, y1: number] | null> {
  const { right, up, back } = cameraBasis(c);
  const eye = c.target.map((v, k) => v + c.distance * back[k]!);
  const persp = c.projection === 'perspective';
  const out: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  let steps = 0;
  for (const [item, shown] of parts) {
    const m = d.scene.meshes[item];
    const l = m ? null : d.scene.lines[item - d.scene.meshes.length]!;
    if (l && d.extras?.soft.has(l.id)) continue;
    const put = putter(m ?? l!, m ? spinOf(m, c) : null);
    const p = (m ?? l!).positions;
    const each = m ? 3 : 2;
    for (const { start, count } of shown ?? [{ start: 0, count: m ? triangleCount(m) : p.length / 6 }])
      for (let i = each * start; i < each * (start + count); i++) {
        if (++steps % 32_768 === 0) yield;
        const w = put(p, 3 * (m?.indices?.[i] ?? i));
        let [x, y] = [dot(w, right), dot(w, up)];
        if (persp) {
          const deep = -dot([w[0] - eye[0]!, w[1] - eye[1]!, w[2] - eye[2]!], back);
          if (!(deep > 1e-6 * c.distance)) continue;
          [x, y] = [((x - dot(eye, right)) * c.distance) / deep, ((y - dot(eye, up)) * c.distance) / deep];
        }
        out[0] = Math.min(out[0], x);
        out[1] = Math.min(out[1], y);
        out[2] = Math.max(out[2], x);
        out[3] = Math.max(out[3], y);
      }
  }
  return out[0] <= out[2] ? out : null;
}

/** 장면에서 보이는 것: 형상과 치수선의 범위(extentOf), 글마다의 자리와 그 둘레로 차지하는 종이의 길이(mm) */
export interface Seen {
  box: readonly [x0: number, y0: number, x1: number, y1: number] | null;
  words: { x: number; y: number; left: number; right: number; up: number; down: number }[];
  /** 보는 방향으로 놓여 뺀 치수의 글 자리 */
  along: [x: number, y: number][];
}
export function* seenOf(d: SkpDoc, parts: SceneParts, cuts: readonly MeshCut[], c: CameraState): Generator<void, Seen> {
  const box = yield* extentOf(d, parts, c);
  if (c.projection === 'perspective' || !d.scene.bounds) return { box, words: [], along: [] };
  // 아주 넓은 종이에 놓아 보면 글마다 제 자리에서 어느 쪽으로 얼마나 뻗는지 안다
  const wide = [4000, 4000] as const;
  const f = frameOf({ ...c, distance: 4 * c.distance }, wide, d.scene.bounds);
  const { right, up } = cameraBasis(c);
  const { lines, words, along } = notesOf(d, cuts, f);
  const all: [number, number, number, number] = [...(box ?? [Infinity, Infinity, -Infinity, -Infinity])];
  // 단면 기호는 모형보다 크게 그린 것이라 범위에 넣지 않는다
  for (let i = 0; i < lines.length; i += 3) {
    const [x, y] = [dot(lines.slice(i, i + 3), right), dot(lines.slice(i, i + 3), up)];
    [all[0], all[1], all[2], all[3]] = [Math.min(all[0], x), Math.min(all[1], y), Math.max(all[2], x), Math.max(all[3], y)];
  }
  return {
    box: all[0] <= all[2] ? all : null,
    along: along.map((p) => [dot(p, right), dot(p, up)]),
    words: words.flatMap(({ it, at }) => {
      const p = it.kind !== 'section' && it.at && projectToScreen(f, it.at);
      return p ? [{ x: dot(it.at!, right), y: dot(it.at!, up), left: (p[0] - at.box.x) / PX, right: (at.box.x + at.box.w - p[0]) / PX, up: (p[1] - at.box.y) / PX, down: (at.box.y + at.box.h - p[1]) / PX }] : [];
    }),
  };
}

/** 저절로 고르는 축척: 도면에 흔히 쓰는 것 */
const NICE = [1, 2, 5, 10, 20, 25, 30, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10_000, 20_000, 50_000, 100_000];

/** 종이의 그림 자리 하나에 놓는 법 */
export interface Fit {
  camera: CameraState;
  /** 모형 길이 ÷ 종이 길이. 적을 수 없으면 null */
  scale: number | null;
  /** 고른 축척으로는 보일 것이 자리를 넘는다. 들어가는 축척 */
  better: number | null;
  /** 장면의 틀 안에서 보는 방향으로 놓여 적지 않는 치수의 수 */
  along: number;
}
/** size: 그림 자리(mm). want: 고른 축척(없으면 들어가는 것 가운데 가장 큰 것) */
export function fitScene(s: Subject, seen: Seen | null, size: readonly [number, number], want: number | null, mm: number): Fit {
  const c = s.camera;
  const [w, tall] = size;
  if (c.projection === 'perspective') {
    // 장면의 틀이 모두 들게 시야를 넓힌다. 눈의 자리는 그대로
    const wide = Math.max(1, s.aspect / (w / tall));
    return { camera: wide > 1 ? withFov(c, 2 * Math.atan(Math.tan(c.fovY / 2) * wide)) : c, scale: null, better: null, along: 0 };
  }
  const { right, up } = cameraBasis(c);
  const half = c.distance * Math.tan(c.fovY / 2);
  const mid = [dot(c.target, right), dot(c.target, up)] as const;
  let [x0, y0, x1, y1] = [mid[0] - half * s.aspect, mid[1] - half, mid[0] + half * s.aspect, mid[1] + half];
  const words = (seen?.words ?? []).filter((v) => v.x >= x0 && v.x <= x1 && v.y >= y0 && v.y <= y1);
  const along = (seen?.along ?? []).filter(([x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1).length;
  // 보이는 것이 틀 안에 있으면 그것에, 틀보다 넓으면 틀에
  if (seen?.box) {
    const [a, b, e, f] = [Math.max(x0, seen.box[0]), Math.max(y0, seen.box[1]), Math.min(x1, seen.box[2]), Math.min(y1, seen.box[3])];
    if (e >= a && f >= b && e - a + (f - b) > 0) [x0, y0, x1, y1] = [a, b, e, f];
  }
  /** 그 축척에서 글까지 든 네모(종이의 mm) */
  const at = (n: number, own = words): [number, number, number, number] => {
    const k = mm / n;
    let [a, b, e, f] = [x0 * k, y0 * k, x1 * k, y1 * k];
    for (const v of own) [a, b, e, f] = [Math.min(a, v.x * k - v.left), Math.min(b, v.y * k - v.down), Math.max(e, v.x * k + v.right), Math.max(f, v.y * k + v.up)];
    return [a, b, e, f];
  };
  const holds = (n: number, own = words): boolean => { const [a, b, e, f] = at(n, own); return Math.max((e - a) / w, (f - b) / tall) <= 1 + 1e-5; };
  const why = noScale(s);
  const bare = Math.max(((x1 - x0) * mm) / w, ((y1 - y0) * mm) / tall);
  // 글이 길어 여덟 배로 줄여도 다 들지 않으면 모형에 맞춘다
  const tries = why ? Array.from({ length: 48 }, (_, k) => 1.02 * bare * 1.045 ** k) : NICE.filter((n) => n < 8 * bare);
  const room = tries.find((n) => holds(n));
  const own = room === undefined ? [] : words;
  const fits = room ?? (why ? 1.02 * bare : (NICE.find((n) => holds(n, [])) ?? Math.ceil(bare)));
  const scale = why ? fits : (want ?? fits);
  const [a, b, e, g] = at(scale, own);
  const back = scale / mm / 2;
  const [dx, dy] = [(a + e) * back - mid[0], (b + g) * back - mid[1]];
  const camera: CameraState = { ...c, target: [0, 1, 2].map((k) => c.target[k]! + right[k]! * dx + up[k]! * dy) as CameraState['target'], distance: (tall * scale) / mm / 2 / Math.tan(c.fovY / 2) };
  return { camera, scale: why ? null : scale, better: why || holds(scale, own) ? null : fits, along };
}
/** 그림 자리의 화면 틀: 종이 1 mm가 PX 화소 */
export function frameOf(c: CameraState, size: readonly [number, number], box: Box3): ViewFrame {
  const r = Math.hypot(...[0, 1, 2].map((k) => box.max[k]! - box.min[k]!)) / 2;
  return computeFrame(c, size[0] * PX, size[1] * PX, { center: [0, 1, 2].map((k) => (box.min[k]! + box.max[k]!) / 2), radius: Number.isFinite(r) ? r : 1 });
}

// ───────────────────────── 선 ─────────────────────────

/** 종이의 선: mm, 왼쪽 아래가 0. 네 수씩 */
export interface Lines {
  size: readonly [number, number];
  /** 보이는 모서리, 자른 자리의 테두리, 치수선과 지시선 */
  solid: number[];
  cut: number[];
  notes: number[];
  marks: ScreenMark[];
  words: { it: AnnotationItem; at: Placement }[];
}
const IDENT = [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const;

/** 보는 틀로 옮기기(mm: 가로, 세로, 보는 사람 쪽). 원근은 대상 깊이에서 1 mm가 1 */
interface Lens {
  put: (x: number, y: number, z: number) => [number, number, number];
  /** 원근에서 옮기기 전에 자를 평면들(가로 · 세로 · 깊이의 곱과 더할 수 — 0 이상이 안) */
  planes: readonly (readonly [number, number, number, number])[];
  /** 옮긴 것 → 종이(mm) */
  paper: (x: number, y: number) => [number, number];
  /** 자리에 드는 범위(옮긴 것) */
  window: readonly [number, number, number, number];
  persp: boolean;
}
function lensOf(f: ViewFrame, c: CameraState, { base, mm }: Pick<Solids, 'base' | 'mm'>): Lens {
  const { right, up, back } = f.basis;
  const o = f.eye.map((v, k) => (v - base[k]!) * mm);
  const persp = f.projection === 'perspective';
  const far = c.distance * mm;
  const [sx, sy] = [f.shift?.[0] ?? 0, f.shift?.[1] ?? 0];
  const [W, H] = [f.width, f.height];
  // 화소 하나의 길이(대상 깊이에서, mm)
  const px = persp ? f.pixelPerDepth * far : f.pixelConst * mm;
  const [ox, oy] = [(sx * W) / 2, (sy * H) / 2];
  const paper = (x: number, y: number): [number, number] => [(W / 2 + ox + x / px) / PX, (H / 2 + oy + y / px) / PX];
  const window = [(-W / 2 - ox) * px, (-H / 2 - oy) * px, (W / 2 - ox) * px, (H / 2 - oy) * px] as const;
  const pad = 0.01 * (window[2] - window[0]);
  const [a, b, e, g] = window.map((v, k) => (v + (k < 2 ? -pad : pad)) / far) as [number, number, number, number];
  return {
    persp, paper, window,
    put: (x, y, z) => { const v = [x - o[0]!, y - o[1]!, z - o[2]!]; return [dot(v, right), dot(v, up), dot(v, back)]; },
    // 깊이는 −(보는 사람 쪽)
    planes: persp ? [[0, 0, -1, -1e-3 * far], [1, 0, a, 0], [-1, 0, -e, 0], [0, 1, b, 0], [0, -1, -g, 0]] : [],
  };
}
const over = (l: Lens, p: readonly number[], far: number): [number, number, number] => (l.persp ? [(p[0]! * far) / -p[2]!, (p[1]! * far) / -p[2]!, (far * far) / -p[2]!] : [p[0]!, p[1]!, p[2]!]);
const value = (q: readonly number[], p: readonly number[]): number => q[0]! * p[0]! + q[1]! * p[1]! + q[2]! * p[2]! + q[3]!;
const mixed = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => [a[0]! + t * (b[0]! - a[0]!), a[1]! + t * (b[1]! - a[1]!), a[2]! + t * (b[2]! - a[2]!)];
/** 선분을 평면들의 안쪽만. 남는 것이 없으면 null */
function clipLine(planes: Lens['planes'], a: readonly number[], b: readonly number[]): [readonly number[], readonly number[]] | null {
  let [lo, hi] = [0, 1];
  for (const q of planes) {
    const [u, v] = [value(q, a), value(q, b)];
    if (u < 0 && v < 0) return null;
    if (u < 0) lo = Math.max(lo, u / (u - v));
    if (v < 0) hi = Math.min(hi, u / (u - v));
  }
  return hi > lo ? [lo ? mixed(a, b, lo) : a, hi < 1 ? mixed(a, b, hi) : b] : null;
}

/** 모은 것을 보는 틀로 옮긴 것 */
export function* viewed(s: Solids, f: ViewFrame, c: CameraState): Generator<void, { shape: Shape; lens: Lens; move: (l: ArrayLike<number>) => Float64Array }> {
  const lens = lensOf(f, c, s);
  const far = c.distance * s.mm;
  const { shape } = s;
  const [x0, y0, x1, y1] = lens.window;
  const { put, planes, persp } = lens;
  const out: number[] = [];
  const T = shape.tris;
  for (let k = 0, n = 0; k < T.length; k += 9) {
    if (++n % 8192 === 0) yield;
    let poly: (readonly number[])[] = [0, 3, 6].map((i) => put(T[k + i]!, T[k + i + 1]!, T[k + i + 2]!));
    for (const q of planes) {
      const v = poly.map((p) => value(q, p));
      if (v.every((x) => x >= 0)) continue;
      poly = poly.flatMap((p, i) => { const j = (i + 1) % poly.length; return [...(v[i]! >= 0 ? [p] : []), ...(v[i]! < 0 !== v[j]! < 0 ? [mixed(p, poly[j]!, v[i]! / (v[i]! - v[j]!))] : [])]; });
      if (poly.length < 3) break;
    }
    if (poly.length < 3) continue;
    const p = poly.map((x) => over(lens, x, far));
    // 자리 밖의 것은 가릴 것이 없다
    if (p.every((v) => v[0] < x0) || p.every((v) => v[0] > x1) || p.every((v) => v[1] < y0) || p.every((v) => v[1] > y1)) continue;
    for (let i = 2; i < p.length; i++) lay(out, p[0]!, p[i - 1]!, p[i]!);
  }
  const outside = (a: readonly number[], b: readonly number[]): boolean => Math.max(a[0]!, b[0]!) < x0 || Math.min(a[0]!, b[0]!) > x1 || Math.max(a[1]!, b[1]!) < y0 || Math.min(a[1]!, b[1]!) > y1;
  const line = (l: ArrayLike<number>, i: number): [readonly number[], readonly number[]] | null => clipLine(planes, put(l[i]!, l[i + 1]!, l[i + 2]!), put(l[i + 3]!, l[i + 4]!, l[i + 5]!));
  const move = (l: ArrayLike<number>): Float64Array => {
    const to: number[] = [];
    for (let i = 0; i < l.length; i += 6) {
      const got = line(l, i);
      if (!got) continue;
      const [a, b] = got.map((p) => over(lens, p, far));
      if (!outside(a!, b!)) lay(to, a!, b!);
    }
    return Float64Array.from(to);
  };
  const edges = move(shape.edges);
  yield;
  const [ends, third]: [number[], Float64Array[]] = [[], []];
  for (let i = 0; i < shape.folds.ends.length; i += 6) {
    if (i % 24_576 === 0) yield;
    const got = line(shape.folds.ends, i);
    if (!got) continue;
    const [a, b] = got.map((p) => over(lens, p, far));
    if (outside(a!, b!)) continue;
    const near = got[0]![2]! < got[1]![2]! ? got[0]! : got[1]!;
    const side: number[] = [];
    const C = shape.folds.third[i / 6]!;
    for (let k = 0; k < C.length; k += 3) {
      const p = put(C[k]!, C[k + 1]!, C[k + 2]!);
      // 눈 뒤의 점은 변 쪽으로 당긴다: 변의 어느 쪽인지는 그대로다
      const deep = persp ? -1e-3 * far : Infinity;
      lay(side, over(lens, p[2] <= deep ? p : mixed(near, p, (0.5 * (deep - near[2]!)) / (p[2] - near[2]!)), far));
    }
    lay(ends, a!, b!);
    third.push(Float64Array.from(side));
  }
  // 원근은 종이의 0.002 mm까지
  const tol = persp ? Math.max(shape.tol, (0.002 * (y1 - y0) * PX) / f.height) : shape.tol;
  return { lens, move, shape: { tris: Float64Array.from(out), edges, folds: { ends: Float64Array.from(ends), third }, round: [], tol } };
}

/** 네모 밖을 자른 선분들(네 수씩) */
function crop(l: readonly number[], [w, tall]: readonly [number, number]): number[] {
  const out: number[] = [];
  const planes = [[1, 0, 0, 0], [-1, 0, 0, w], [0, 1, 0, 0], [0, -1, 0, tall]] as const;
  for (let i = 0; i < l.length; i += 4) {
    const got = clipLine(planes, [l[i]!, l[i + 1]!, 0], [l[i + 2]!, l[i + 3]!, 0]);
    if (got) out.push(got[0][0]!, got[0][1]!, got[1][0]!, got[1][1]!);
  }
  return out;
}
/** 글이 놓인 치수선을 그 자리에서 끊는다. 종이의 mm */
function broken(l: number[], words: Lines['words'], tall: number): number[] {
  for (const { at } of words) {
    const g = at.gap;
    if (!g) continue;
    const r = (at.angle * Math.PI) / 180;
    const [x, y] = [(at.x + g.x * Math.cos(r) - g.y * Math.sin(r)) / PX, tall - (at.y + g.x * Math.sin(r) + g.y * Math.cos(r)) / PX];
    const turn = (-(at.angle + g.angle) * Math.PI) / 180;
    const [ux, uy, half] = [Math.cos(turn), Math.sin(turn), g.w / 2 / PX];
    const next: number[] = [];
    for (let i = 0; i < l.length; i += 4) {
      const p = [l[i]! - x, l[i + 1]! - y, l[i + 2]! - x, l[i + 3]! - y];
      const [s0, s1, o0, o1] = [p[0]! * ux + p[1]! * uy, p[2]! * ux + p[3]! * uy, p[1]! * ux - p[0]! * uy, p[3]! * ux - p[2]! * uy];
      // 그 줄 위에 놓인 토막만
      if (Math.max(Math.abs(o0), Math.abs(o1)) > 0.1 || Math.min(s0, s1) >= half || Math.max(s0, s1) <= -half) {
        next.push(l[i]!, l[i + 1]!, l[i + 2]!, l[i + 3]!);
        continue;
      }
      const at2 = (s: number): [number, number] => [x + s * ux, y + s * uy];
      const [lo, hi] = [Math.min(s0, s1), Math.max(s0, s1)];
      if (lo < -half) lay(next, at2(lo), at2(-half));
      if (hi > half) lay(next, at2(half), at2(hi));
    }
    l = next;
  }
  return l;
}

/** 모형에 적힌 치수와 글: 보이는 치수선 · 지시선과 단면 기호(symbols)의 선(장면 단위, 여섯 수씩), 끝 표시, 글 */
function notesOf(d: SkpDoc, cuts: readonly MeshCut[], f: ViewFrame): { lines: number[]; symbols: number[]; marks: { p: V3; s: ScreenMark }[]; words: Lines['words']; along: Vec3[] } {
  const off = offTags(d);
  const nm = d.scene.meshes.length;
  const gone = annotationHiddenRanges(d);
  const inside = (cut: MeshCut, node: number): boolean => cut.node < 0 || (!!d.tree && node >= 0 && (node === cut.node || isAncestor(d.tree, cut.node, node)));
  const [lines, symbols]: [number[], number[]] = [[], []];
  const marks: { p: V3; s: ScreenMark }[] = [];
  // 원근은 가까운 쪽과 먼 쪽이 벌어져 보이므로 화면처럼 모두 둔다
  const flat = f.projection === 'orthographic';
  const leads = flat ? leadFinder(d.dimensions) : null;
  d.scene.lines.forEach((l, k) => {
    const kind = d.annotationKind.get(l.id);
    if (!kind || kind === 'guides' || (l.group !== undefined && off.has(l.group)) || !itemVisible(d, nm + k)) return;
    const put = putter(l, null);
    const runs = d.annotationRuns.get(l.id);
    const m = d.annotationMarks[l.id];
    const less = leads && kind === 'dimensions' ? alongParts(l, m, f.basis.back, leads) : null;
    let r = 0;
    for (const { start, count } of subtractRanges([{ start: 0, count: l.positions.length / 6 }], gone.get(nm + k))) for (let i = start; i < start + count; i++) {
      if (less?.lines.has(i)) continue;
      while (runs && r + 1 < runs.start.length && runs.start[r + 1]! <= i) r++;
      // 단면 기호는 그 평면 위에 놓여 있다
      const planes = kind === 'sectionPlanes' ? [] : cuts.filter((c) => inside(c, runs?.node[r] ?? -1)).map((c) => [-c.normal[0], -c.normal[1], -c.normal[2], c.offset] as const);
      const got = clipLine(planes, put(l.positions, 6 * i), put(l.positions, 6 * i + 3));
      if (got) lay(kind === 'sectionPlanes' ? symbols : lines, got[0], got[1]);
    }
    if (m) for (let i = 0; i < m.kind.length; i++) {
      if (less?.marks.has(i)) continue;
      const [at, node] = [9 * i, m.node[i]!];
      const p = [m.geom[at]!, m.geom[at + 1]!, m.geom[at + 2]!];
      if (nodeHiddenForLabels(d, node) || cuts.some((c) => inside(c, node) && dot(c.normal, p) > c.offset + 1e-9 * (Math.abs(c.offset) + 1))) continue;
      const s = screenMark(f, m.kind[i]!, p, [...m.geom.subarray(at + 3, at + 6)], [...m.geom.subarray(at + 6, at + 9)], m.span[i]!);
      if (s) marks.push({ p, s });
    }
  });
  const aside = new Set<AnnotationItem>();
  const dims = d.dimensions.flatMap((x) => {
    const own = prepareDimensions([x], d.units, mmPerSceneUnit(d.scene.units));
    if (flat && x.direction && runsAlong(x.direction, f.basis.back)) for (const it of own) aside.add(it);
    return own;
  });
  const items = [...prepareTexts(d.texts), ...dims, ...prepareSections(d.sectionPlanesRaw)];
  const shown = annotationCandidates(items, {
    texts: d.showTexts, dimensions: d.showDimensions, sectionPlanes: d.showSectionPlanes, hiddenTags: off, isNodeHidden: (n) => nodeHiddenForLabels(d, n), showHidden: d.showHidden, showHiddenObjects: d.showHiddenObjects, section: null,
    sections: cuts.map((c) => ({ normal: c.normal, offset: c.offset, scope: c.node < 0 ? null : (n: number) => inside(c, n) })),
  });
  const cand = shown.filter((i) => !aside.has(items[i]!));
  return { lines, symbols, marks, along: shown.flatMap((i) => (aside.has(items[i]!) ? [items[i]!.at!] : [])), words: layoutAnnotations(items, cand, f, { crowd: 'off', limit: Infinity }).map((at) => ({ it: items[at.item]!, at })) };
}

/** 장면 하나의 선. flat: 가리는 면만 모은 것이면(음영 그림) 치수와 글만 */
export function* drawScene(d: SkpDoc, s: Solids, cuts: readonly MeshCut[], fit: Fit, size: readonly [number, number], box: Box3, flat: boolean): Generator<void, Lines> {
  const f = frameOf(fit.camera, size, box);
  const { shape, lens, move } = yield* viewed(s, f, fit.camera);
  const sight: Sight = yield* sightOf(shape, IDENT);
  const far = fit.camera.distance * s.mm;
  const paper = (l: readonly { a: readonly number[]; b: readonly number[]; hidden: boolean }[]): number[] => crop(l.flatMap((x) => (x.hidden ? [] : [...lens.paper(x.a[0]!, x.a[1]!), ...lens.paper(x.b[0]!, x.b[1]!)])), size);
  const solid = flat ? [] : paper(yield* sight.own());
  const cut = flat ? [] : paper(yield* sight.of(move(s.rim)));
  const own = notesOf(d, cuts, f);
  const rel = (p: V3): [number, number, number] => [0, 1, 2].map((k) => (p[k]! - s.base[k]!) * s.mm) as [number, number, number];
  const local: number[] = [];
  for (const l of [own.lines, own.symbols]) for (let i = 0; i < l.length; i += 3) lay(local, rel(l.slice(i, i + 3)));
  const seen = (p: V3): boolean => !sight.covered(over(lens, lens.put(...rel(p)), far));
  const words = own.words.filter(({ it }) => !it.at || seen(it.anchor ?? it.at));
  return { size, solid, cut, notes: broken(paper(yield* sight.of(move(local))), words, size[1]), marks: own.marks.filter((m) => seen(m.p)).map((m) => m.s), words };
}
export { visibleParts };
