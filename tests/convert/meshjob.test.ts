/**
 * SKP STL 변환 쪽의 진짜 처리기: 워커 안 일(src/convert/meshjob.ts — 앱 열기와 같은 해석 skpFileToScene, 처음 열 때 보이는 그물 app/tagnodes.ts openingMeshes,
 * STL·OBJ 쓰기 meshfile.ts), 해석 워커의 'mesh' 요청(src/worker/parse.worker.ts — 가짜 self로 들여와 ParseClient와 잇는다, empty311 꼴), 변환기(src/convert/make.ts MeshMaker).
 * - STL: 80바이트 머리(「OpenCAD SketchUp viewer - 이름 - units mm」)·삼각형 수·길이 84 + 50n, 좌표는 mm(모형 단위 mm·inch·m이 같은 크기 — SketchUp 내부 단위는 인치)
 * - OBJ: 머리 주석(모형 단위)·o 묶음·v·f 수, 예제 집(src/app/sample.ts — 저장소 안 예제 SKP)도 삼각형 > 0
 * - 보이는 그물은 앱이 처음 여는 꼴과 같다(createDoc + itemVisible + 숨긴 태그 — 숨긴 형상·숨긴 태그·장면이 다시 보이는 숨김 개체는 빠진다)
 * - 알림은 앱 열기와 같은 것(빈 모형·SketchUp 아님·0바이트), 선만 있는 모형은 삼각형 0, SketchUp이 아닌 큰 파일은 머리 덩이만 읽는다
 * - 519차: 그림(SketchUp Image)은 STL·OBJ에 넣지 않는다(SketchUp STL 내보내기 — SketchUp/sketchup-stl exporter.rb find_faces는 면·그룹·컴포넌트만 담고 그림은 건너뛴다).
 *   앱 화면(처음 보이는 그물)에는 그대로. 모형 바로 아래·그룹 안 그림(두 꼴 — tests/twowriters), 나누지 않은 깊은 그림(해석기 buildSceneParts — 나눔 한도 1)
 * - 525차: 해석기 경고 줄(정의를 찾지 못한 인스턴스·자기 자신을 품는 인스턴스·잘린 파일의 경고 여럿)이 결과(warnings — 정보 탭과 같은 warningParts 꼴)에 — 앱 열기(ParseClient.open)의
 *   정보 탭 경고 칸과 견주어 꼭 한 번씩(알림 글에 든 까닭 줄은 되풀이하지 않는다)
 * - 541차: OBJ의 o 이름에서 해석기가 붙인 재질 이름(「기본 재질」·「재질 N」)은 화면 언어로(전에는 어느 언어에서나 한국어), 파일이 적은 재질·태그 이름은 그대로, 한국어 화면·STL은 바이트 그대로
 * 모형은 시험용 쓰기 도구(tests/build — skpFile·modelDat, tests/twowriters)로 메모리에서 만든다(저장소에 실제 SketchUp 파일을 두지 않는다).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { edge, entities, face, IDENTITY13, instance, modelDat, skpFile, vertex, type TagSpec } from '../build';
import { skpFileToScene } from '../../src/index';
import { HEAD_BYTES } from '../../src/range';
import { createDoc, itemVisible, tagHidden } from '../../src/app/doc';
import { exportScope } from '../../src/app/exportparts';
import { openingMeshes } from '../../src/app/tagnodes';
import { ParseClient } from '../../src/app/client';
import { plainText } from '../../src/app/filetext';
import { warningParts } from '../../src/app/warntext';
import type { MeshResult, MeshScope, ParseResponse } from '../../src/app/protocol';
import { sampleSkpBytes } from '../../src/app/sample';
import { MeshMaker } from '../../src/convert/make';
import { meshesToObj, meshesToStl, triCount } from '../../src/convert/meshfile';
import { sceneToMeshFile, skpSource, WRITE_SHARE } from '../../src/convert/meshjob';
import { type MeshFile, MeshRefused, meshSummary } from '../../src/convert/rules';
import { mmPerSceneUnit } from '../../src/app/units';
import { edgesFrom, facesFrom } from '../../src/entities';
import type { SkpDefinition, SkpEntities, SkpInstance, SkpModel } from '../../src/model';
import { buildSceneParts } from '../../src/scene';
import { mfcOf, vffOf, type Ents, type Model } from '../twowriters';
import { translate } from '../../site/i18n.mjs';

/** 화면 언어(변환기가 OBJ 이름을 옮길 때 — 번역층 installLocalization 대신, 541차) */
const ui = vi.hoisted(() => ({ lang: 'ko' }));
vi.mock('../../src/app/i18n', async (original) => ({ ...(await original<typeof import('../../src/app/i18n')>()), uiText: (text: string) => translate(text, ui.lang) }));

// ───────────────────────── 모형(메모리에서) ─────────────────────────

let nid = 100;
const id = (): number => ++nid;
/** 한 변 s인치 상자의 요소(면 여섯·모서리 열둘 — empty311 꼴). 원점 o, flags 6 보통·7 숨김, layer는 면·모서리의 태그 번호, faces: false면 모서리만 */
function box(s: number, o: { at?: number; flags?: number; layer?: number; faces?: boolean } = {}) {
  const x0 = o.at ?? 0;
  const P: [number, number, number][] = [[0, 0, 0], [s, 0, 0], [s, s, 0], [0, s, 0], [0, 0, s], [s, 0, s], [s, s, s], [0, s, s]].map(([x, y, z]) => [x! + x0, y!, z!]);
  const vid = P.map(() => id());
  const base = { flags: o.flags ?? 6, ...(o.layer !== undefined ? { layer: o.layer } : {}) };
  const em = new Map<string, { id: number; a: number }>();
  const edges: Uint8Array[] = [];
  const e = (a: number, b: number): [number, boolean] => {
    const k = a < b ? `${a}-${b}` : `${b}-${a}`;
    let r = em.get(k);
    if (!r) {
      em.set(k, (r = { id: id(), a }));
      edges.push(edge(r.id, vid[a]!, vid[b]!, base));
    }
    return [r.id, r.a !== a];
  };
  const quads: [number[], [number, number, number, number]][] = [
    [[0, 3, 2, 1], [0, 0, -1, 0]],
    [[4, 5, 6, 7], [0, 0, 1, -s]],
    [[0, 1, 5, 4], [0, -1, 0, 0]],
    [[1, 2, 6, 5], [1, 0, 0, -(s + x0)]],
    [[2, 3, 7, 6], [0, 1, 0, -s]],
    [[3, 0, 4, 7], [-1, 0, 0, x0]],
  ];
  const faces = quads.map(([q, pl]) => face(id(), pl, [q.map((a, i) => e(a, q[(i + 1) % 4]!))], base));
  return { vertices: P.map((p, i) => vertex(vid[i]!, ...p)), edges, faces: o.faces === false ? [] : faces };
}
type Parts = ReturnType<typeof box>;
const root = (...parts: Parts[]): Uint8Array => entities(undefined, { vertices: parts.flatMap((p) => p.vertices), edges: parts.flatMap((p) => p.edges), faces: parts.flatMap((p) => p.faces) });
/** 모형 파일(lengthUnit: SketchUp 단위 설정 — 0 인치, 2 mm, 3 cm, 4 m. 주지 않으면 설정 없음 = 인치) */
const fileOf = (r: Uint8Array, o: { lengthUnit?: number; tags?: TagSpec[] } = {}): Uint8Array => skpFile(modelDat({ root: r, ...o }));

/** 해석 워커(readScene)와 같은 선택으로 장면 */
async function sceneOf(bytes: Uint8Array | Blob, name = 'm.skp'): Promise<Scene3d> {
  const blob = bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart]);
  return (await skpFileToScene(blob, { name, outline: true, extras: true, smooth: true })).scene;
}
const text = (b: ArrayBuffer) => new TextDecoder().decode(b);
const lines = (obj: string, head: string) => obj.split('\n').filter((l) => l.startsWith(head)).length;
/** STL 삼각형 정점들의 축마다 최댓값(mm) */
function stlMax(data: ArrayBuffer): [number, number, number] {
  const dv = new DataView(data);
  const n = dv.getUint32(80, true);
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) max[k] = Math.max(max[k]!, dv.getFloat32(84 + t * 50 + 12 + v * 12 + k * 4, true));
  return max;
}
/** STL 삼각형 정점들의 축마다 최솟값(mm) */
function stlMin(data: ArrayBuffer): [number, number, number] {
  const dv = new DataView(data);
  const n = dv.getUint32(80, true);
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  for (let t = 0; t < n; t++) for (let v = 0; v < 3; v++) for (let k = 0; k < 3; k++) min[k] = Math.min(min[k]!, dv.getFloat32(84 + t * 50 + 12 + v * 12 + k * 4, true));
  return min;
}
const triTotal = (ms: readonly { indices?: Uint32Array; positions: Float32Array }[]): number => ms.reduce((n, m) => n + triCount(m as Parameters<typeof triCount>[0]), 0);

/**
 * 519차: 상자(한 변 5인치, 원점) · 그림 「평면도」(100 × 50인치 판 — (−50, −50)에 비켜 놓음) · 그룹 「집」((30, 0)에 상자 10과 그 위 z = 20의 같은 그림).
 * boxes가 거짓이면 그림 하나만(표준 파일 image_entity 꼴 — SketchUp 그림 정의는 무늬를 입힌 면 하나)
 */
function picModel(boxes = true): Model {
  const cube = (a: number): Ents => ({
    pts: [[0, 0, 0], [a, 0, 0], [a, a, 0], [0, a, 0], [0, 0, a], [a, 0, a], [a, a, a], [0, a, a]],
    faces: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]].map((l) => ({ loops: [l] })),
  });
  const T = (x: number, y: number, z: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z, 1];
  return {
    materials: [{ name: '평면도 그림', rgb: [120, 120, 120] }],
    defs: [
      { name: '평면도.png', kind: 'image', ents: { pts: [[0, 0, 0], [100, 0, 0], [100, 50, 0], [0, 50, 0]], faces: [{ loops: [[0, 1, 2, 3]], mat: 0 }] } },
      { name: '집', kind: 'group', ents: { ...cube(10), insts: [{ kind: 'image', def: 0, m: T(0, 0, 20) }] } },
    ],
    root: boxes ? { ...cube(5), insts: [{ kind: 'image', def: 0, m: T(-50, -50, 0) }, { kind: 'group', def: 1, m: T(30, 0, 0), name: '집' }] } : { insts: [{ kind: 'image', def: 0, m: T(-50, -50, 0) }] },
  };
}

describe('워커 안 일: SKP → STL·OBJ(좌표 mm)', () => {
  it('STL: 머리·삼각형 수·길이 84 + 50n, 모형 단위가 mm·인치·m이어도 40인치 상자는 1016 mm(SketchUp 내부 단위 인치 → mm)', async () => {
    for (const [lengthUnit, unit] of [[2, 'mm'], [undefined, 'inch'], [4, 'm'], [3, 'cm']] as const) {
      const scene = await sceneOf(fileOf(root(box(40)), lengthUnit === undefined ? {} : { lengthUnit }), 'box.skp');
      const r = sceneToMeshFile(scene, 'box.skp', 'stl');
      expect([r.triangles, r.meshes > 0, r.modelUnit, r.empty, r.unsupported], unit).toEqual([12, true, unit, undefined, undefined]);
      expect(r.data.byteLength, unit).toBe(84 + 50 * 12);
      expect(new DataView(r.data).getUint32(80, true)).toBe(12);
      expect(text(r.data.slice(0, 80)).replace(/\0+$/, ''), unit).toBe('OpenCAD SketchUp viewer - box.skp - units mm');
      for (const v of stlMax(r.data)) expect(v, unit).toBeCloseTo(1016, 2);
    }
  });

  it('OBJ: 머리 주석(좌표 mm·모형 단위)·o 묶음 수·면 수, 좌표 mm', async () => {
    const r = sceneToMeshFile(await sceneOf(fileOf(root(box(40)), { lengthUnit: 3 }), '상자.skp'), '상자.skp', 'obj');
    const obj = text(r.data);
    expect(obj.split('\n')[0]).toBe('# OpenCAD SketchUp viewer - 상자.skp - units mm - model units cm');
    expect([lines(obj, 'o '), lines(obj, 'f ')]).toEqual([r.meshes, 12]);
    const vs = obj.split('\n').filter((l) => l.startsWith('v ')).map((l) => l.split(' ').slice(1).map(Number));
    expect(Math.max(...vs.flat())).toBeCloseTo(1016, 2);
  });

  it('진행: 쓰기 단계(형식 이름)는 해석 몫 뒤 한 번 — 1 − WRITE_SHARE', async () => {
    const seen: [number, string][] = [];
    sceneToMeshFile(await sceneOf(fileOf(root(box(10)))), 'a.skp', 'obj', (f, s) => seen.push([f, s]));
    expect(seen).toEqual([[1 - WRITE_SHARE, 'obj']]);
  });

  it('보이는 그물: 숨긴 태그·숨긴 형상은 빼고 넣는다(태그 켠 상자 하나만 — 12)', async () => {
    const tags: TagSpec[] = [{ id: 1, name: 'Layer0' }, { id: 2, name: '숨김', hidden: true }];
    const scene = await sceneOf(fileOf(root(box(10), box(10, { at: 20, layer: 2 }), box(10, { at: 40, flags: 7 })), { lengthUnit: 2, tags }));
    expect(scene.meshes.reduce((n, m) => n + triCount(m), 0)).toBe(36);
    expect(sceneToMeshFile(scene, 'a.skp', 'stl').triangles).toBe(12);
  });

  it('519차: 그림(SketchUp Image)은 STL·OBJ에 넣지 않는다 — SketchUp STL 내보내기처럼(앱 화면에는 그대로), 모형 바로 아래·그룹 안 그림, 두 꼴', async () => {
    const IN = 25.4;
    for (const [form, write] of [['2021+', vffOf], ['2020 이하', mfcOf]] as const) {
      const scene = await sceneOf(write(picModel()), 'pic.skp');
      const stl = sceneToMeshFile(scene, 'pic.skp', 'stl');
      const obj = sceneToMeshFile(scene, 'pic.skp', 'obj');
      // 앱이 처음 보이는 그물: 상자 12 + 12, 그림 2 + 2 / STL·OBJ: 상자만
      expect([triTotal(openingMeshes(scene)), stl.triangles, stl.data.byteLength, obj.triangles, lines(text(obj.data), 'f ')], form).toEqual([28, 24, 84 + 50 * 24, 24, 24]);
      // 범위도 상자만(그림이 들면 x −50 … 130 · y −50 … 50 · z 0 … 20인치)
      const box = [...stlMin(stl.data), ...stlMax(stl.data)];
      [0, 0, 0, 40 * IN, 10 * IN, 10 * IN].forEach((v, i) => expect(box[i], `${form} 범위 ${i}`).toBeCloseTo(v, 2));
      // 그림만 든 모형(표준 파일 image_entity 꼴): 삼각형 0 — 화면은 「바꿀 면이 없습니다」(빈 모형·옛 판 알림이 아님)
      const only = sceneToMeshFile(await sceneOf(write(picModel(false)), 'p.skp'), 'p.skp', 'stl');
      expect([only.triangles, only.data.byteLength, only.empty, only.unsupported], form).toEqual([0, 0, undefined, undefined]);
    }
  });

  it('519차: 나누지 않은 깊은 그림(나눔 한도 1 — 그룹 그물 안 구간)도 그 삼각형만 빼고, 같은 그물의 다른 면은 그대로', () => {
    const none = (): SkpEntities => ({ points: new Float64Array(0), faces: facesFrom([]), edges: edgesFrom([]), instances: [] });
    const quad = (w: number, h: number): SkpEntities => ({
      ...none(),
      points: Float64Array.from([0, 0, 0, w, 0, 0, w, h, 0, 0, h, 0]),
      faces: facesFrom([{ loops: [[0, 1, 2, 3]], normal: [0, 0, 1], flags: 0, loopEdges: [[0, 1, 2, 3]] }]),
      edges: edgesFrom([0, 1, 2, 3].map((j) => ({ a: j, b: (j + 1) % 4, flags: 0 }))),
    });
    const at = (x: number, y: number, z: number): Float64Array => Float64Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
    const inst = (definition: number, matrix: Float64Array, kind: SkpInstance['kind']): SkpInstance => ({ definition, matrix, flags: 0, kind });
    const defs = new Map<number, SkpDefinition>([
      [1, { id: 1, name: '평면도.png', kind: 'image', entities: quad(100, 50) }],
      [2, { id: 2, name: '판', entities: { ...quad(10, 10), instances: [inst(1, at(0, 0, 5), 'image')] } }],
      [3, { id: 3, name: '조립', kind: 'group', entities: { ...none(), instances: [inst(2, at(0, 0, 0), 'component'), inst(2, at(20, 0, 0), 'component')] } }],
    ]);
    const model: SkpModel = {
      materials: new Map(),
      layers: new Map([[1, 'Layer0']]),
      defaultLayer: 1,
      definitions: defs,
      root: { ...none(), instances: [inst(3, at(0, 0, 0), 'group')] },
      counts: { vertices: 0, edges: 0, faces: 4, instances: 5 },
      warnings: [],
    };
    const p = buildSceneParts(model, new Map(), 1, { outline: true, maxSplitItems: 1 });
    const t = p.tree!;
    const pics = [...Array(t.count).keys()].filter((i) => t.kind[i] === 2);
    // 시험 틀: 그림 노드 둘이 나누지 않은 깊은 노드(그물 안 구간)
    expect(pics.map((i) => [t.depth[i], t.meshFirst[i]])).toEqual([[3, -1], [3, -1]]);
    const scene: Scene3d = { name: 't', units: 'inch', meshes: p.meshes, lines: p.lines, meta: { tree: p.tree, outline: p.outline, faceRuns: p.faceRuns, tagStats: p.tags } };
    expect([triTotal(openingMeshes(scene)), triTotal(openingMeshes(scene, false)), sceneToMeshFile(scene, 't.skp', 'stl').triangles]).toEqual([8, 4, 4]);
    // 남은 삼각형은 판 둘(z = 0)뿐 — 그림(z = 5)이 아니다
    const stl = sceneToMeshFile(scene, 't.skp', 'stl');
    expect([stlMax(stl.data)[2], stlMax(stl.data)[0]]).toEqual([0, 30 * 25.4].map((v) => Math.fround(v)));
  });

  it('예제 집(저장소 안 예제 SKP — 숨긴 그룹·태그 폴더·장면 넷): 처음 보이는 그물이 앱이 문서를 처음 보일 때(createDoc + itemVisible + 숨긴 태그)와 같고, STL·OBJ 삼각형 > 0', async () => {
    const bytes = sampleSkpBytes();
    const scene = await sceneOf(bytes, '예제.skp');
    const shown = new Set(openingMeshes(scene).map((m) => m.id));
    // 앱 판정은 같은 장면의 다른 사본으로(createDoc이 모서리 그리기 깃발을 단다)
    const doc = createDoc('예제.skp', bytes.length, { scene: await sceneOf(bytes, '예제.skp'), ms: 0 });
    const app = doc.scene.meshes.filter((m, i) => itemVisible(doc, i) && !(m.group !== undefined && tagHidden(doc, m.group))).map((m) => m.id);
    expect([...shown]).toEqual(app);
    expect(shown.size).toBeLessThan(scene.meshes.length);
    const tris = openingMeshes(scene).reduce((n, m) => n + triCount(m), 0);
    expect(tris).toBeGreaterThan(100);
    const stl = sceneToMeshFile(scene, '예제.skp', 'stl');
    expect([stl.triangles, stl.data.byteLength, stl.modelUnit]).toEqual([tris, 84 + 50 * tris, 'mm']);
    // 장면이 mm라 배율 1 — 보이는 그물을 그대로 쓴 바이트와 같다
    expect(Buffer.from(meshesToStl(openingMeshes(scene).filter((m) => triCount(m) > 0), 'OpenCAD SketchUp viewer - 예제.skp - units mm', 1)).equals(Buffer.from(stl.data))).toBe(true);
    const obj = sceneToMeshFile(scene, '예제.skp', 'obj');
    expect([obj.triangles, lines(text(obj.data), 'f ')]).toEqual([tris, tris]);
  });

  it('선만 있는 모형은 삼각형 0(알림 없음 — 화면이 「바꿀 면이 없습니다」), 빈 모형·SketchUp 아님·0바이트는 앱 열기와 같은 알림', async () => {
    const edgesOnly = sceneToMeshFile(await sceneOf(fileOf(root(box(10, { faces: false })))), 'e.skp', 'stl');
    expect([edgesOnly.triangles, edgesOnly.data.byteLength, edgesOnly.empty, edgesOnly.unsupported]).toEqual([0, 0, undefined, undefined]);
    const blank = sceneToMeshFile(await sceneOf(fileOf(entities(undefined, {}))), 'b.skp', 'stl');
    expect([blank.triangles, blank.empty?.kind, plainText(blank.empty!.title)]).toEqual([0, 'info', '"b.skp" 모형이 비어 있습니다']);
    // SketchUp이 아닌 파일: 머리 덩이만 해석기에 넘긴다(큰 다른 파일을 통째로 읽지 않는다) — 글은 파일 전체를 읽은 앱 열기와 같다
    const other = new Blob([new Uint8Array(3 * HEAD_BYTES).fill(7) as BlobPart]);
    const head = await skpSource(other);
    expect(head.size).toBe(HEAD_BYTES);
    const notSkp = sceneToMeshFile(await sceneOf(head, 'x.skp'), 'x.skp', 'stl');
    const whole = sceneToMeshFile(await sceneOf(other, 'x.skp'), 'x.skp', 'stl');
    expect(plainText(notSkp.empty!.text)).toBe('SketchUp 파일이 아닙니다(머리 표지 "SketchUp Model"이 없습니다)');
    expect(notSkp.empty).toEqual(whole.empty);
    const zero = sceneToMeshFile(await sceneOf(await skpSource(new Blob([])), 'z.skp'), 'z.skp', 'stl');
    expect(plainText(zero.empty!.text)).toMatch(/^파일이 비어 있습니다\(0바이트\)/);
    // SketchUp 파일은 그대로 넘긴다
    const real = new Blob([fileOf(root(box(10))) as BlobPart]);
    expect(await skpSource(real)).toBe(real);
  });
});

// ───────────────────────── 해석 워커 'mesh' 요청 ─────────────────────────

/** 워커 본문이 쓰는 self */
const ctx: { onmessage: ((ev: { data: unknown }) => unknown) | null; postMessage: (m: unknown) => void } = { onmessage: null, postMessage: () => {} };
let sent: ParseResponse[] = [];
let live: FakeWorker | null = null;

class FakeWorker {
  onmessage: ((ev: { data: unknown }) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onmessageerror: ((ev: unknown) => void) | null = null;
  terminated = false;
  constructor(url: URL | string) {
    // 해석 워커만 흉내 낸다(워커 안 풀기 워커는 없는 곳처럼 — 같은 스레드에서 푼다)
    if (!String(url).includes('parse.worker')) throw new Error('이 시험은 해석 워커만 흉내 낸다');
    live = this;
  }
  postMessage(m: unknown): void {
    setTimeout(() => void ctx.onmessage?.({ data: m }), 0);
  }
  terminate(): void {
    this.terminated = true;
  }
}

const g = globalThis as unknown as { self?: unknown; Worker?: unknown };
const saved = { self: Object.getOwnPropertyDescriptor(globalThis, 'self'), Worker: g.Worker };

beforeAll(async () => {
  ctx.postMessage = (m) => {
    const msg = structuredClone(m) as ParseResponse;
    sent.push(msg);
    const w = live;
    if (w && !w.terminated) setTimeout(() => w.onmessage?.({ data: msg }), 0);
  };
  Object.defineProperty(globalThis, 'self', { value: ctx, configurable: true, writable: true });
  try {
    await import('../../src/worker/parse.worker');
  } finally {
    if (saved.self) Object.defineProperty(globalThis, 'self', saved.self);
    else Reflect.deleteProperty(globalThis, 'self');
  }
  g.Worker = FakeWorker;
});

afterAll(() => {
  g.Worker = saved.Worker;
});

describe("해석 워커 'mesh' 요청과 변환기", () => {
  it('ParseClient.mesh: 워커가 STL 바이트만 보낸다(장면·지문 없음) — 같은 장면을 직접 바꾼 바이트와 같고, 진행은 0~1에서 쓰기 단계로 끝난다', async () => {
    sent = [];
    const client = new ParseClient();
    const bytes = fileOf(root(box(40)), { lengthUnit: 2 });
    const progress: number[] = [];
    const r = await client.mesh('box.skp', new Blob([bytes as BlobPart]), 'stl', (f) => progress.push(f));
    const done = sent.find((m) => m.type === 'mesh') as { result: MeshResult } | undefined;
    expect(Object.keys(done!.result).sort()).toEqual(['data', 'meshes', 'modelUnit', 'triangles']);
    expect(sent.some((m) => m.type === 'done' || m.type === 'print')).toBe(false);
    expect(r.triangles).toBe(12);
    const direct = sceneToMeshFile(await sceneOf(bytes, 'box.skp'), 'box.skp', 'stl');
    expect(Buffer.from(r.data).equals(Buffer.from(direct.data))).toBe(true);
    expect(progress.length).toBeGreaterThan(1);
    expect(progress.every((f) => f >= 0 && f <= 1)).toBe(true);
    expect(progress.at(-1)).toBeCloseTo(1 - WRITE_SHARE, 6);
    client.dispose();
  });

  it('541차: 다섯 언어 화면에서 받은 OBJ의 o 이름에 해석기가 붙인 한국어가 남지 않고, 정점·면 줄은 같으며, STL 요청에는 이름을 싣지 않는다', async () => {
    const maker = new MeshMaker();
    const file = new File([fileOf(root(box(40)), { lengthUnit: 4 }) as BlobPart], 'Box.skp');
    const heads: Record<string, string[]> = {};
    const bodies = new Set<string>();
    try {
      for (const lang of ['ko', 'en', 'de', 'ja', 'zh-CN']) {
        ui.lang = lang;
        const rows = (await (await maker.make(file, { format: 'obj' }, () => {})).blob.text()).split('\n');
        heads[lang] = rows.filter((l) => l.startsWith('o '));
        bodies.add(rows.filter((l) => !l.startsWith('o ')).join('\n'));
      }
    } finally {
      ui.lang = 'ko';
    }
    expect(heads).toEqual({
      ko: ['o 기본_재질_·_Layer0'],
      en: ['o Default_material_·_Layer0'],
      de: ['o Standardmaterial_·_Layer0'],
      ja: ['o 既定のマテリアル_·_Layer0'],
      'zh-CN': ['o 默认材质_·_Layer0'],
    });
    expect(bodies.size).toBe(1);
    maker.release();
    // 이름을 찾지 못한 재질 「재질 N」은 틀로, 파일이 적은 이름(머리가 비슷한 재질·태그 이름)은 그대로
    const scene = await sceneOf(fileOf(root(box(10))));
    const nameOf = (name: string, lang: string): string => {
      const s = { ...scene, meshes: scene.meshes.map((m) => ({ ...m, name })) };
      const names = [translate('기본 재질', lang), translate('재질 {0}', lang)] as const;
      return text(sceneToMeshFile(s, 'a.skp', 'obj', undefined, names).data).split('\n').find((l) => l.startsWith('o '))!;
    };
    expect(['en', 'de', 'ja', 'zh-CN'].map((l) => nameOf('재질 7 · 벽', l))).toEqual(['o Material_7_·_벽', 'o Material_7_·_벽', 'o マテリアル_7_·_벽', 'o 材质_7_·_벽']);
    expect(['기본 재질 2 · 벽', '참나무 · 기본 재질', '재질 $& · 재질 3'].map((n) => nameOf(n, 'en'))).toEqual(['o 기본_재질_2_·_벽', 'o 참나무_·_기본_재질', 'o 재질_$&_·_재질_3']);
  });

  it('558차: GLB 요청 — 워커가 GLB 바이트만 보내고, 변환기는 .glb·model/gltf-binary로 묶으며, 해석기가 붙인 재질 이름은 화면 언어로(파일의 이름은 그대로)', async () => {
    sent = [];
    const maker = new MeshMaker();
    const file = new File([vffOf({ materials: [{ name: '참나무', rgb: [180, 140, 90] }], defs: [{ name: '판', kind: 'component', ents: { pts: [[0, 0, 0], [10, 0, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2]], mat: 0 }] } }], root: { pts: [[0, 0, 5], [10, 0, 5], [0, 10, 5]], faces: [{ loops: [[0, 1, 2]] }], insts: [{ kind: 'component', def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], name: '하나' }] } }) as BlobPart], '집.skp');
    try {
      ui.lang = 'en';
      const out = await maker.make(file, { format: 'glb' }, () => {});
      expect([out.name, out.blob.type, out.triangles, out.bent, out.note]).toEqual(['집.glb', 'model/gltf-binary', 2, undefined, undefined]);
      expect(sent.some((m) => m.type === 'done' || m.type === 'print')).toBe(false);
      const buf = await out.blob.arrayBuffer();
      const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, new DataView(buf).getUint32(12, true)))) as { nodes: { name?: string }[]; materials: { name?: string }[] };
      expect([json.nodes.map((n) => n.name), json.materials.map((m) => m.name)]).toEqual([['집.skp', '하나'], ['Default material', '참나무']]);
    } finally {
      ui.lang = 'ko';
      maker.release();
    }
  });

  it('559차: 앱이 연 문서에서 고른 범위로 — 모두 보이면 세 형식 모두 변환 쪽과 같은 바이트, 끈 태그의 몫은 빠지고, 모서리만 고르면 선만 든 GLB, 연 뒤 바뀐 파일은 오류', async () => {
    const quad: Ents = { pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0]], faces: [{ loops: [[0, 1, 2, 3]] }] };
    const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
    const model: Model = { layers: [{ name: 'Layer0' }, { name: '벽' }], defs: [{ name: '판', kind: 'component', ents: quad }], root: { ...quad, insts: [{ kind: 'component', def: 0, m: at(50) }, { kind: 'component', def: 0, m: at(90), layer: 1 }] } };
    const bytes = vffOf(model);
    const file = new File([bytes as BlobPart], '집.skp');
    const client = new ParseClient();
    const opened = await client.open('집.skp', file);
    await opened.print;
    client.dispose();
    const d = createDoc('집.skp', bytes.length, opened);
    const maker = new MeshMaker();
    try {
      for (const format of ['stl', 'obj', 'glb'] as const) {
        const scope = exportScope(d, { pictures: format === 'glb', edges: false });
        const [a, b] = [await maker.make(file, { format }, () => {}, scope), await maker.make(file, { format }, () => {})];
        expect(a.triangles).toBe(6);
        expect({ ...a, blob: 0 }).toEqual({ ...b, blob: 0 });
        expect(Buffer.from(await a.blob.arrayBuffer()).equals(Buffer.from(await b.blob.arrayBuffer())), format).toBe(true);
      }
      d.hiddenTags.add('벽');
      const part = await maker.make(file, { format: 'stl' }, () => {}, exportScope(d, { pictures: false, edges: false }));
      expect([part.triangles, part.note]).toEqual([4, '숨긴 태그·숨긴 개체·숨긴 형상의 삼각형 2개는 넣지 않았습니다.']);
      const edge = await maker.make(file, { format: 'glb' }, () => {}, exportScope(d, { sel: { kind: 'edge', item: d.scene.lines.findIndex((l) => l.id.startsWith('skp-edges-')), seg: 0 }, pictures: true, edges: true }));
      expect([edge.triangles, edge.segments, meshSummary(edge)]).toEqual([0, 1, '삼각형 0 · 모서리 1 · 단위 m · 모형 단위 in']);
      // 560차: 워커까지 — 변환 쪽의 모서리 선은 앱과 같은 바이트, 켜진 단면으로 자른 모양, 다 잘리면 그 까닭
      d.hiddenTags.clear();
      const [wires, page] = [await maker.make(file, { format: 'glb' }, () => {}, exportScope(d, { pictures: true, edges: true })), await maker.make(file, { format: 'glb', edges: true }, () => {})];
      expect([page.segments, Buffer.from(await wires.blob.arrayBuffer()).equals(Buffer.from(await page.blob.arrayBuffer()))]).toEqual([12, true]);
      const cut = (x: number): Promise<MeshFile> => maker.make(file, { format: 'obj' }, () => {}, { ...exportScope(d, { pictures: false, edges: false }), cuts: [{ normal: [1, 0, 0], offset: (x * 25.4) / mmPerSceneUnit(d.scene.units), node: -1 }] });
      const half = await cut(55);
      const xs = (await half.blob.text()).split('\n').filter((l) => l.startsWith('v ')).map((l) => +l.split(' ')[1]! / 25.4);
      expect([half.open, Math.max(...xs)]).toEqual(['닫힌 입체가 아닌 그룹·컴포넌트 1개는 자른 자리를 막지 않았습니다.', expect.closeTo(55, 4)]);
      expect((await cut(500)).open).toBeUndefined();
      const none = await cut(-5).catch((e: unknown) => e);
      expect(none instanceof MeshRefused && none.failure.text).toEqual(['단면으로 자르고 남은 것이 없습니다.']);
      const changed = new File([vffOf({ ...model, root: quad }) as BlobPart], '집.skp');
      await expect(maker.make(changed, { format: 'stl' }, () => {}, exportScope(d, { pictures: false, edges: false }))).rejects.toThrow('파일이 연 뒤에 바뀌었습니다. 파일을 다시 연 다음 저장하세요.');
    } finally {
      maker.release();
    }
  });

  it('560차: 숨기거나 고르지 않은 것의 꼭짓점은 OBJ에 남지 않는다 — 여러 노드가 한 그물에 든 모형(항목 3,000개 넘음)에서도 모든 v 줄을 면이 쓴다(전에는 면 없는 점으로 남았다)', () => {
    // 큰 모형을 만들지 않고 해석기가 그때 내는 꼴(판 셋이 한 그물, 노드마다 삼각형 구간)을 그대로 적는다
    const positions = Float32Array.from([0, 50, 90].flatMap((x) => [x, 0, 0, x + 10, 0, 0, x + 10, 10, 0, x, 10, 0]));
    const indices = Uint32Array.from([0, 4, 8].flatMap((v) => [v, v + 1, v + 2, v, v + 2, v + 3]));
    const scene: Scene3d = { units: 'mm', upAxis: 'z', meshes: [{ id: 'skp-0', name: '판', positions, indices }], lines: [] } as unknown as Scene3d;
    const scope: MeshScope = { meshes: 1, triangles: 6, parts: [[0, [{ start: 2, count: 2 }]]], hidden: 0 };
    const rows = text(sceneToMeshFile(scene, 'm.skp', 'obj', undefined, undefined, scope).data).split('\n');
    const xs = rows.filter((l) => l.startsWith('v ')).map((l) => +l.split(' ')[1]!);
    const used = new Set(rows.filter((l) => l.startsWith('f ')).flatMap((l) => l.split(' ').slice(1)));
    expect([xs, [...used].sort()]).toEqual([[50, 60, 60, 50], ['1', '2', '3', '4']]);
  });

  it.each([['2021+', vffOf], ['2020 이하', mfcOf]] as const)('552차 %s: OBJ의 o 이름은 물체마다 하나(같은 이름은 둘째부터 _2·_3), 숨긴 것은 스타일이 보이게 해도 빼고, 켜진 단면은 자르지 않는다', async (_form, write) => {
    const cube = (hidden = false): Ents => ({
      pts: [[0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0], [0, 0, 10], [10, 0, 10], [10, 10, 10], [0, 10, 10]],
      faces: [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [3, 7, 6, 2], [0, 4, 7, 3], [1, 2, 6, 5]].map((l) => ({ loops: [l], ...(hidden ? { hidden } : {}) })),
    });
    const at = (x: number): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, x, 0, 0, 1];
    const model: Model = {
      layers: [{ name: 'Layer0' }],
      defs: [{ name: '상자', kind: 'group', ents: cube() }, { name: '숨긴 면', kind: 'group', ents: cube(true) }],
      root: {
        insts: [...[0, 20, 40].map((x) => ({ kind: 'group' as const, def: 0, m: at(x), name: `상자 ${x}` })), { kind: 'group', def: 0, m: at(60), name: '숨긴 상자', hidden: true }, { kind: 'group', def: 1, m: at(80), name: '숨긴 면' }],
        sections: [{ plane: [0, 0, -1, 5], name: 'A', symbol: 'A', active: true }],
      },
      render: { mode: 2, background: [255, 255, 255], foreground: [0, 0, 0], front: [255, 255, 255], back: [150, 160, 170], hiddenGeometry: true, hiddenObjects: true, sections: { planes: true, cuts: true } },
    };
    const scene = await sceneOf(write(model));
    const r = sceneToMeshFile(scene, 'm.skp', 'obj');
    const rows = text(r.data).split('\n');
    const heads = rows.filter((l) => l.startsWith('o ')).map((l) => l.slice(2));
    expect([r.triangles, r.hidden, heads.length]).toEqual([36, 24, 3]);
    expect(heads).toEqual([heads[0], `${heads[0]}_2`, `${heads[0]}_3`]);
    // 손셈(인치 → mm): x 0..50, y·z 0..10 — 높이 5에서 자른 단면은 파일을 줄이지 않는다
    const v = rows.filter((l) => l.startsWith('v ')).map((l) => l.split(' ').slice(1).map(Number));
    expect([0, 1, 2].map((k) => [Math.min(...v.map((p) => p[k]!)), Math.max(...v.map((p) => p[k]!))])).toEqual([[0, 1270], [0, 254], [0, 254]]);
  });

  it('552차: 새로 붙인 번호가 파일에 이미 있는 이름과 겹치지 않고, 하나뿐인 이름은 그대로', async () => {
    const [mesh] = (await sceneOf(fileOf(root(box(10))))).meshes;
    const heads = (...names: string[]): string[] => meshesToObj(names.map((name) => ({ ...mesh!, name }))).split('\n').filter((l) => l.startsWith('o ')).map((l) => l.slice(2));
    expect(heads('판', '판', '판_2', '판', '문', '판 2')).toEqual(['판', '판_3', '판_2', '판_4', '문', '판_2_2']);
    expect(heads('A', 'B', 'a')).toEqual(['A', 'B', 'a']);
  });

  it('MeshMaker: 결과는 Blob(MIME)·저장 이름·삼각형 수·모형 단위, 빈 모형은 그 알림으로 MeshRefused, 다 돌면 release가 워커를 놓는다', async () => {
    const maker = new MeshMaker();
    const progress: number[] = [];
    const file = new File([fileOf(root(box(40)), { lengthUnit: 4 }) as BlobPart], 'Box.SKP');
    const out = await maker.make(file, { format: 'obj' }, (f) => progress.push(f));
    expect([out.name, out.blob.type, out.triangles, out.modelUnit, out.notice]).toEqual(['Box.obj', 'model/obj', 12, 'm', undefined]);
    expect((await out.blob.text()).startsWith('# OpenCAD SketchUp viewer - Box.SKP - units mm - model units m\n')).toBe(true);
    expect(progress.length).toBeGreaterThan(0);
    const blank = maker.make(new File([fileOf(entities(undefined, {})) as BlobPart], 'b.skp'), { format: 'stl' }, () => {});
    await expect(blank).rejects.toBeInstanceOf(MeshRefused);
    expect(plainText(((await blank.catch((e: unknown) => e)) as MeshRefused).failure.title)).toBe('"b.skp" 모형이 비어 있습니다');
    const lines = maker.make(new File([fileOf(root(box(10, { faces: false }))) as BlobPart], 'e.skp'), { format: 'stl' }, () => {});
    expect(((await lines.catch((e: unknown) => e)) as MeshRefused).failure).toMatchObject({ title: ['바꿀 면이 없습니다.'], opened: true, kind: 'empty' });
    const w = live!;
    maker.release();
    expect(w.terminated).toBe(true);
  });
});

// ───────────────────────── 525차: 해석기 경고 줄 ─────────────────────────

describe('525차: 변환 결과에 해석기 경고 줄(앱 열기 정보 탭 경고 칸과 같은 글)', () => {
  /** 정의 번호 999,999(없는 정의)를 가리키는 컴포넌트 하나를 놓은 상자 — 해석기는 그 인스턴스를 건너뛰고 경고만 남긴다(손상 표시 없음) */
  const missingDef = (): Uint8Array => skpFile(modelDat({ root: entities(undefined, { ...box(10), components: [instance(id(), 999_999, IDENTITY13)] }) }));
  /** 자기 자신을 품는 정의(상자 + 자기 인스턴스)를 놓은 모형 — 해석기는 고리를 끊고 경고만 남긴다 */
  function selfNested(): Uint8Array {
    const def = id();
    const inner = entities(def, { ...box(5), components: [instance(id(), def, [1, 0, 0, 0, 1, 0, 0, 0, 1, 10, 0, 0, 1])] });
    return skpFile(modelDat({ definitions: [{ name: '고리', entities: inner }], root: entities(undefined, { ...box(10, { at: 40 }), components: [instance(id(), def, IDENTITY13)] }) }));
  }

  it('실제 해석 워커: 앱 열기(ParseClient.open — 정보 탭 경고 칸 = 장면 warnings)와 변환기(MeshMaker)를 파일 넷으로 견준다 — 앱 경고 줄이 결과 줄 아래(알림 글 + 경고 줄)에 꼭 한 번씩', async () => {
    const maker = new MeshMaker();
    const sample = sampleSkpBytes();
    // 예제 집의 model.dat는 파일 끝 가까이라 앞 90 %까지는 형상이 없다(그릴 것 없음 알림) — 앞 95 %는 형상 일부와 손상 경고 다섯
    const cases: [string, Uint8Array][] = [
      ['상자.skp', fileOf(root(box(10)))],
      ['빠진 정의.skp', missingDef()],
      ['고리.skp', selfNested()],
      ['앞 95%.skp', sample.slice(0, Math.floor(sample.length * 0.95))],
    ];
    const seen: Record<string, { app: string[]; cv: string[]; triangles: number; damaged: boolean }> = {};
    for (const [name, bytes] of cases) {
      // 이 시험의 가짜 워커는 마지막에 만든 것 하나만 답을 받는다 — 열기는 지문(결과 뒤에 온다)까지 받고 놓은 뒤 변환기를 부른다
      const client = new ParseClient();
      const opened = await client.open(name, new Blob([bytes as BlobPart]));
      await opened.print;
      client.dispose();
      const app = opened.scene.warnings ?? [];
      const out = await maker.make(new File([bytes as BlobPart], name), { format: 'stl' }, () => {});
      maker.release();
      const cv = [...(out.notice ? plainText(out.notice.text).split('\n') : []), ...(out.warnings ?? []).map(plainText)];
      seen[name] = { app, cv, triangles: out.triangles, damaged: !!out.notice };
      // 결과 줄의 경고 줄은 정보 탭과 같은 조각(warningParts — 끝의 꾸러미 항목 이름은 파일 글)
      for (const w of out.warnings ?? []) expect(app.map(warningParts)).toContainEqual(w);
    }
    // 앱 경고 줄마다 결과 줄 아래 몇 번 보이나(1이 아니면 어긋남 — 전에는 손상 표시 없는 경고는 0, 손상 알림은 까닭 한 줄만)
    const missed = Object.entries(seen).flatMap(([name, r]) => r.app.filter((w) => r.cv.filter((c) => c === w).length !== 1).map((w) => `${name}: ${w}`));
    expect(missed).toEqual([]);
    expect(seen['상자.skp']).toEqual({ app: [], cv: [], triangles: 12, damaged: false });
    expect([seen['빠진 정의.skp']!.app, seen['빠진 정의.skp']!.triangles, seen['빠진 정의.skp']!.damaged]).toEqual([['정의를 찾지 못한 인스턴스 1개를 건너뛰었습니다'], 12, false]);
    expect(seen['고리.skp']!.app.some((w) => w.startsWith('자기 자신을 품거나 너무 깊은 인스턴스'))).toBe(true);
    expect(seen['고리.skp']!.damaged).toBe(false);
    // 잘린 파일: 손상 알림(까닭 한 줄) 말고도 경고가 더 있다 — 그 줄들도 결과 줄 아래에(알림의 까닭 줄은 되풀이하지 않는다)
    const cut = seen['앞 95%.skp']!;
    expect(cut.damaged).toBe(true);
    expect(cut.app.length).toBeGreaterThan(1);
    expect(cut.triangles).toBeGreaterThan(0);
  });

  it('워커 결과: 경고가 없으면 warnings 칸이 없고(옮길 것 없음), 알림 글에 든 까닭 줄은 경고 줄에서 뺀다 — STL·OBJ 같음', async () => {
    const clean = sceneToMeshFile(await sceneOf(fileOf(root(box(10)))), 'a.skp', 'obj');
    expect(Object.keys(clean).sort()).toEqual(['data', 'meshes', 'modelUnit', 'triangles']);
    const sample = sampleSkpBytes();
    const scene = await sceneOf(sample.slice(0, Math.floor(sample.length * 0.95)), 'c.skp');
    for (const format of ['stl', 'obj'] as const) {
      const r = sceneToMeshFile(scene, 'c.skp', format);
      const told = plainText(r.notice!.text).split('\n');
      expect((r.warnings ?? []).map(plainText)).toEqual(scene.warnings!.filter((w) => !told.includes(w)));
      expect(scene.warnings!.filter((w) => told.includes(w))).toHaveLength(1);
    }
  });
});
