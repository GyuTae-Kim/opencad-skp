/**
 * 390차(리드가 정함): 389차가 올린 결정 거리 — 2020 이하 읽기(src/mfcmodel.ts face)는 평면 칸이 NaN·무한인 면을 읽을 때 미리 뺐다
 * (389차 값 칸 셈 (라) 20 가운데 4 — 「평면이 수가 아닌 면을 건너뛰었습니다」). 2021 이후(389차 scene.ts repairFaceNormals)와 같은 원칙으로,
 * 정점은 멀쩡하고 평면은 정점에서 다시 셀 수 있는 덧 자료라 평면 칸이 그릴 수 없는 값(faceNormalOk가 아님)이면 바깥 고리 정점의 Newell 합으로
 * 법선을 다시 구한 뒤 지금 길을 그대로 탄다(평면 거리 칸 d는 2020 이하도 그리기에 쓰지 않는다). 다시 구해도 0 길이·유한하지 않을 때만 지금처럼 뺀다(있던 원문).
 * 고쳐 읽기(글 왕복 손상)의 정점 고치기는 면 평면으로 정점 좌표를 고른다 — 다시 구한 평면은 그 정점에서 온 것이라 고를 근거가 아니다:
 * 다시 구한 면은 정점 고르기에 넣지 않고, 끝 확인(faceFit) 앞에서 고른 정점으로 법선을 다시 구한다(그 면은 평평함만 본다).
 */
import { describe, expect, it } from 'vitest';
import type { Scene3d } from 'opencad-viewer3d/types';
import { faceAt, facesFrom } from '../../src/entities';
import { readSkpHeader } from '../../src/header';
import { readSkpImages, skpToScene } from '../../src/index';
import { MIN_ODD_CR } from '../../src/mfcmend';
import { readMfcModel } from '../../src/mfcmodel';
import type { SkpModel } from '../../src/model';
import { repairFaceNormals } from '../../src/scene';
import { pngRgb } from '../build';
import { mfcFile, squareEntities, type MfcEdgeSpec, type MfcEntitiesSpec, type MfcFaceSpec, type Vec3 } from '../mfcwrite';

type Plane = [number, number, number, number];
const SKIP = '평면이 수가 아닌 면을 건너뛰었습니다';

/** 그물 좌표·무늬 좌표·법선·범위 가운데 유한하지 않은 자리(389차 시험과 같다) */
function nonFinite(scene: Scene3d): string[] {
  const bad: string[] = [];
  const check = (what: string, a: ArrayLike<number> | undefined): void => {
    if (!a) return;
    for (let i = 0; i < a.length; i++)
      if (!Number.isFinite(a[i]!)) {
        bad.push(what);
        return;
      }
  };
  scene.meshes.forEach((m, i) => {
    check(`그물 ${i} 좌표`, m.positions);
    check(`그물 ${i} 법선`, m.normals);
    check(`그물 ${i} 무늬 좌표`, m.uvs);
  });
  if (scene.bounds) {
    check('범위 아래', scene.bounds.min);
    check('범위 위', scene.bounds.max);
  }
  return bad;
}

const shape = (s: Scene3d): unknown[] =>
  s.meshes.map((m) => ({ p: [...m.positions], i: [...(m.indices ?? [])], uv: [...(m.uvs ?? [])], n: m.normals ? [...m.normals] : null }));

/** 2020 이하: 무늬 재질 정사각형 면 하나(평면만 바꾼다 — 389차 시험과 같은 표본) */
function mfcTex(plane: Plane = [0, 0, 1, 0]): Uint8Array {
  const base = squareEntities();
  return mfcFile({
    schemas: 'v15',
    materials: [{ name: '나무', color: [0, 0, 0, 0], texture: { image: pngRgb(2, 2, () => [120, 80, 40]), path: 'wood.png', width: 20, height: 10, avg: [140, 100, 60, 255] } }],
    root: squareEntities({ faces: [{ ...base.faces![0]!, plane, front: 0 }] }),
  });
}

const open = (bytes: Uint8Array): Scene3d => skpToScene(bytes, { textures: readSkpImages(bytes).materials });
const readM = (bytes: Uint8Array): SkpModel => readMfcModel(bytes, readSkpHeader(bytes)!).model;
/** 뿌리 면 k의 법선(−0은 0으로) */
const normalOf = (m: SkpModel, k: number): number[] => [...m.root.faces.normal.subarray(3 * k, 3 * k + 3)].map((v) => v + 0);

/** 파일을 UTF-16LE 글로 읽고 줄 끝을 고른 뒤 다시 쓴 꼴(tests/mend.test.ts textTrip과 같다) */
function textTrip(b: Uint8Array): Uint8Array {
  const out: number[] = [];
  for (let p = 0; p + 1 < b.length; p += 2) {
    const u = b[p]! | (b[p + 1]! << 8);
    if (u === 0x2028 || u === 0x2029) continue;
    if (u === 0x000d) {
      if (p + 3 < b.length && b[p + 2] === 0x0a && b[p + 3] === 0) continue;
      out.push(0x0a, 0);
      continue;
    }
    out.push(b[p]!, b[p + 1]!);
  }
  if (b.length & 1) out.push(b[b.length - 1]!);
  return Uint8Array.from(out);
}

const f64 = (...v: number[]): Uint8Array => new Uint8Array(Float64Array.from(v).buffer);

function indexOfBytes(b: Uint8Array, pat: Uint8Array): number {
  outer: for (let i = 0; i + pat.length <= b.length; i++) {
    for (let k = 0; k < pat.length; k++) if (b[i + k] !== pat[k]) continue outer;
    return i;
  }
  return -1;
}

/** 모형 설명에 홀수 자리 CR 낱자(tests/mend.test.ts와 같다) */
const crDescription = (pad: number, tail: number): string => 'x'.repeat(pad) + '\r\0'.repeat(MIN_ODD_CR + 4) + 'y'.repeat(tail);

/** n×n 칸의 기울어진 땅(tests/mend.test.ts terrain 꼴 — 칸마다 삼각형 둘). move로 정점 하나를 옮기고, nanFace 면의 평면 칸은 NaN으로 쓴다 */
function terrain(n: number, move?: { at: number; x: number }, nanFace?: number): MfcEntitiesSpec {
  const V: Vec3[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) V.push([i * 3, j * 3, ((i * 7 + j * 3) % 5) * 0.4]);
  if (move) V[move.at]![0] = move.x;
  const edges: MfcEdgeSpec[] = [];
  const key = new Map<string, number>();
  const use = (a: number, b: number): [number, boolean] => {
    const k = `${Math.min(a, b)},${Math.max(a, b)}`;
    let e = key.get(k);
    if (e === undefined) {
      e = edges.length;
      edges.push({ a: Math.min(a, b), b: Math.max(a, b) });
      key.set(k, e);
    }
    return [e, a > b];
  };
  const faces: MfcFaceSpec[] = [];
  const tri = (a: number, b: number, c: number): void => {
    const [p, q, r] = [V[a]!, V[b]!, V[c]!];
    const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]];
    const v = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
    let nx = u[1]! * v[2]! - u[2]! * v[1]!;
    let ny = u[2]! * v[0]! - u[0]! * v[2]!;
    let nz = u[0]! * v[1]! - u[1]! * v[0]!;
    const l = Math.hypot(nx, ny, nz);
    [nx, ny, nz] = [nx / l, ny / l, nz / l];
    faces.push({ plane: [nx, ny, nz, -(nx * p[0] + ny * p[1] + nz * p[2])], loops: [{ uses: [use(a, b), use(b, c), use(c, a)] }] });
  };
  const id = (i: number, j: number): number => j * (n + 1) + i;
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      tri(id(i, j), id(i + 1, j), id(i + 1, j + 1));
      tri(id(i, j), id(i + 1, j + 1), id(i, j + 1));
    }
  if (nanFace !== undefined) faces[nanFace]!.plane = [NaN, NaN, NaN, 0];
  return { vertices: V, edges, faces };
}

/** 뿌리 면마다 정점 좌표(차례대로) */
function faceCoords(m: SkpModel): number[][] {
  const e = m.root;
  const out: number[][] = [];
  for (let i = 0; i < e.faces.length; i++) out.push(faceAt(e.faces, i).loops.flat().flatMap((v) => [e.points[3 * v]!, e.points[3 * v + 1]!, e.points[3 * v + 2]!]));
  return out;
}

describe('390차 2020 이하 평면 칸 NaN·무한 — 빼지 않고 바깥 고리 정점으로 다시 구함', () => {
  it('평면 칸 NaN·±무한(389차 셈 (라)에서 빼던 넷)·2^64 넘는 칸·0 길이는 멀쩡한 면과 같은 장면, 경고 0 — 법선은 바깥 고리 정점으로', () => {
    const plain = open(mfcTex());
    expect(nonFinite(plain)).toEqual([]);
    expect(plain.warnings ?? []).toEqual([]);
    expect(plain.meshes.filter((m) => m.uvs)).toHaveLength(1);
    for (const plane of [
      [Infinity, 0, 1, 0],
      [0, NaN, 1, 0],
      [0, 0, -Infinity, 0],
      [-Infinity, 0, 1, 0],
      [NaN, NaN, NaN, NaN],
      [1e300, 0, 1, 0],
      [0, 0, 0, 0],
    ] as Plane[]) {
      const bytes = mfcTex(plane);
      const s = open(bytes);
      expect(nonFinite(s), String(plane)).toEqual([]);
      expect(s.warnings ?? [], String(plane)).toEqual([]);
      expect(shape(s), String(plane)).toEqual(shape(plain));
      const m = readM(bytes);
      expect(m.warnings, String(plane)).toEqual([]);
      expect(normalOf(m, 0), String(plane)).toEqual([0, 0, 1]);
    }
    // 그릴 수 있는 칸(길이 5)은 읽기가 그대로 둔다(정상 파일 바뀜 0)
    expect(normalOf(readM(mfcTex([0, 0, 5, 0])), 0)).toEqual([0, 0, 5]);
  });

  it('다시 구한 법선은 2021 이후(389차 repairFaceNormals)와 비트까지 같은 셈 — 기울어진 면은 저장했을 법선, 거꾸로 감긴 고리는 뒤쪽', () => {
    const t = terrain(3);
    const want = t.faces!.map((f) => f.plane.slice(0, 3));
    const faces = t.faces!.map((f): MfcFaceSpec => ({ ...f, plane: [NaN, NaN, NaN, 0] }));
    // 면 0은 고리를 거꾸로 감아 적는다(감김이 거꾸로 저장된 깨진 파일 — 다시 구한 법선은 감김을 따른다)
    faces[0] = { ...faces[0]!, loops: [{ uses: [...faces[0]!.loops[0]!.uses].reverse().map(([e, r]): [number, boolean] => [e, !r]) }] };
    const m = readM(mfcFile({ root: { ...t, faces } }));
    expect(m.warnings).toEqual([]);
    expect(m.root.faces.length).toBe(18);
    for (let k = 0; k < 18; k++) {
      const got = normalOf(m, k);
      const sign = k === 0 ? -1 : 1;
      for (let a = 0; a < 3; a++) expect(Math.abs(got[a]! - sign * want[k]![a]!), `면 ${k}`).toBeLessThan(1e-12);
    }
    // 같은 고리·좌표를 2021 이후 길(장면의 repairFaceNormals)로 다시 구해도 같은 값
    const table = facesFrom(Array.from({ length: 18 }, (_, k) => ({ loops: faceAt(m.root.faces, k).loops, normal: [NaN, NaN, NaN] as [number, number, number], flags: 0 })));
    expect(repairFaceNormals(m.root.points, table)).toBeNull();
    expect([...table.normal]).toEqual([...m.root.faces.normal]);
  });

  it('다시 구해도 0 길이(한 줄로 놓인 고리)면 지금처럼 뺀다 — 있던 원문', () => {
    const line: MfcEntitiesSpec = {
      vertices: [
        [0, 0, 0],
        [10, 0, 0],
        [20, 0, 0],
      ],
      edges: [
        { a: 0, b: 1 },
        { a: 1, b: 2 },
        { a: 2, b: 0 },
      ],
      faces: [{ plane: [NaN, 0, 1, 0], loops: [{ uses: [[0, false], [1, false], [2, false]] }] }],
    };
    const m = readM(mfcFile({ root: line }));
    expect(m.root.faces.length).toBe(0);
    expect(m.warnings).toEqual([SKIP]);
  });

  it('고쳐 읽기(글 왕복 손상): 다시 구한 평면은 정점 좌표를 고를 근거가 아니다 — 뺀 면·정점 0, 손상 전과 같은 좌표·법선', () => {
    const n = 6;
    const at = 3 * (n + 1) + 3;
    // 정점 at을 쓰는 면(칸 (3, 3)의 첫 삼각형)의 평면 칸을 NaN으로
    const nanFace = 2 * (3 * n + 3);
    // tests/mend.test.ts 첫 고쳐 읽기 시험과 같은 배치(맞는 것 가운데 마지막 — 꼬리 1). 꼬리 0 배치는 NaN 면이 없어도 그 정점을 고르지 못한다(있던 한계 — 390차와 무관)
    let bytes: Uint8Array | null = null;
    for (const tail of [0, 1])
      for (const pad of [0, 1]) {
        const description = crDescription(pad, tail);
        const base = mfcFile({ description, root: terrain(n, undefined, nanFace) });
        const s = indexOfBytes(base, f64(9, 9, ((3 * 7 + 3 * 3) % 5) * 0.4));
        const cr = indexOfBytes(base, Uint8Array.from([0x0d, 0, 0x0d, 0, 0x0d, 0, 0x0d, 0]));
        if (s < 0 || !(cr & 1)) continue;
        // 정점 at의 x(9.0)를 짝수 자리에 28 20이 오는 값으로(tests/mend.test.ts 첫 고쳐 읽기 시험과 같은 꼴)
        const x = base.slice(s, s + 8);
        const k = s & 1 ? 5 : 4;
        x[k] = 0x28;
        x[k + 1] = 0x20;
        const moved = new DataView(x.buffer).getFloat64(0, true);
        expect(Math.abs(moved - 9)).toBeGreaterThan(1e-3);
        bytes = mfcFile({ description, root: terrain(n, { at, x: moved }, nanFace) });
      }
    expect(bytes).not.toBeNull();
    const good = readM(bytes!);
    expect(good.warnings).toEqual([]);
    expect(good.root.faces.length).toBe(2 * n * n);
    const m = readM(textTrip(bytes!));
    expect(m.damaged).toBe(true);
    const note = m.warnings.find((w) => w.startsWith('글로 한 번 저장되며 깨진 파일을 고쳐 읽었습니다'));
    expect(note, note).toMatch(/빠진 2바이트 1곳을 메우고 .*뺀 면 0개, 정점 0개/);
    expect(m.warnings.includes(SKIP)).toBe(false);
    const want = faceCoords(good);
    const got = faceCoords(m);
    expect(got.map((c) => c.length)).toEqual(want.map((c) => c.length));
    got.forEach((c, j) => c.forEach((v, i) => expect(Math.abs(v - want[j]![i]!)).toBeLessThan(1e-6)));
    // 끝 확인 앞에서 고른 정점으로 다시 구한 법선 — 손상 전 파일을 읽어 다시 구한 것과 같다
    const gn = normalOf(good, nanFace);
    normalOf(m, nanFace).forEach((v, i) => expect(Math.abs(v - gn[i]!)).toBeLessThan(1e-9));
  });
});
