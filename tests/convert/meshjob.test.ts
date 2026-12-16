/**
 * SKP STL 변환 쪽의 진짜 처리기: 워커 안 일(src/convert/meshjob.ts — 앱 열기와 같은 해석 skpFileToScene, 처음 열 때 보이는 그물 app/tagnodes.ts openingMeshes,
 * STL·OBJ 쓰기 meshfile.ts), 해석 워커의 'mesh' 요청(src/worker/parse.worker.ts — 가짜 self로 들여와 ParseClient와 잇는다, empty311 꼴), 변환기(src/convert/make.ts MeshMaker).
 * - STL: 80바이트 머리(「OpenCAD SketchUp viewer - 이름 - units mm」)·삼각형 수·길이 84 + 50n, 좌표는 mm(모형 단위 mm·inch·m이 같은 크기 — SketchUp 내부 단위는 인치)
 * - OBJ: 머리 주석(모형 단위)·o 묶음·v·f 수, 예제 집(src/app/sample.ts — 저장소 안 예제 SKP)도 삼각형 > 0
 * - 보이는 그물은 앱이 처음 여는 꼴과 같다(createDoc + itemVisible + 숨긴 태그 — 숨긴 형상·숨긴 태그·장면이 다시 보이는 숨김 개체는 빠진다)
 * - 알림은 앱 열기와 같은 것(빈 모형·SketchUp 아님·0바이트), 선만 있는 모형은 삼각형 0, SketchUp이 아닌 큰 파일은 머리 덩이만 읽는다
 * 모형은 시험용 쓰기 도구(tests/build — skpFile·modelDat)로 메모리에서 만든다(저장소에 실제 SketchUp 파일을 두지 않는다).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { edge, entities, face, modelDat, skpFile, vertex, type TagSpec } from '../build';
import { skpFileToScene } from '../../src/index';
import { HEAD_BYTES } from '../../src/range';
import { createDoc, itemVisible, tagHidden } from '../../src/app/doc';
import { openingMeshes } from '../../src/app/tagnodes';
import { ParseClient } from '../../src/app/client';
import { plainText } from '../../src/app/filetext';
import type { MeshResult, ParseResponse } from '../../src/app/protocol';
import { sampleSkpBytes } from '../../src/app/sample';
import { MeshMaker } from '../../src/convert/make';
import { meshesToStl, triCount } from '../../src/convert/meshfile';
import { sceneToMeshFile, skpSource, WRITE_SHARE } from '../../src/convert/meshjob';
import { MeshRefused } from '../../src/convert/rules';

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
