/**
 * 삼각형 파일 쓰기(순수, DOM 없음 — SKP STL 변환 쪽의 해석 워커 안에서 부른다): 화면용 삼각형(Mesh3d)을 이진 STL·OBJ로.
 * 출처: OpenCAD STEP 뷰어(같은 저작자·MIT — github.com/GyuTae-Kim/opencad-step) src/app/export.ts의 meshesToStl·meshesToObj를 옮겼다.
 * 바꾼 것은 좌표 배율(scale) — SketchUp 장면 단위(인치·mm·m)를 mm로 쓴다(STL은 단위가 없어 슬라이서가 mm로 읽는다) — 과,
 * 원점에서 먼 모형(509차 — 측량 좌표에 놓은 모형 등)의 정밀도: STL은 빼낼 거리(farShift), OBJ는 자릿수(num)다.
 * 좌표는 세계 좌표(자리 변환 matrix·묶음 원점 origin 반영), 축은 바꾸지 않는다(SketchUp처럼 Z가 위).
 */
import type { Mesh3d } from 'opencad-viewer3d/types';

type V3 = [number, number, number];

/** 그물 정점 i의 세계 좌표(× scale) */
function worldPoint(m: Mesh3d, i: number, scale: number): V3 {
  const P = m.positions;
  // 묶음 원점(없으면 positions가 세계 좌표 — 원점 칸이 없을 때만 0을 더한다)
  const o = m.origin;
  const x = P[i * 3]! + (o ? o[0] : 0);
  const y = P[i * 3 + 1]! + (o ? o[1] : 0);
  const z = P[i * 3 + 2]! + (o ? o[2] : 0);
  const M = m.matrix;
  if (!M) return [x * scale, y * scale, z * scale];
  return [(M[0]! * x + M[4]! * y + M[8]! * z + M[12]!) * scale, (M[1]! * x + M[5]! * y + M[9]! * z + M[13]!) * scale, (M[2]! * x + M[6]! * y + M[10]! * z + M[14]!) * scale];
}

/** 거울 변환(행렬식 < 0)이면 감기를 뒤집어야 바깥 법선이 지켜진다 */
function mirrored(m: Mesh3d): boolean {
  const M = m.matrix;
  if (!M) return false;
  return M[0]! * (M[5]! * M[10]! - M[9]! * M[6]!) - M[4]! * (M[1]! * M[10]! - M[9]! * M[2]!) + M[8]! * (M[1]! * M[6]! - M[5]! * M[2]!) < 0;
}

/** 그물의 삼각형 수 */
export function triCount(m: Mesh3d): number {
  return Math.floor((m.indices ? m.indices.length : m.positions.length / 3) / 3);
}

/** 이보다(mm) 먼 자리의 STL 좌표(32비트 수)는 눈금이 0.06 mm를 넘는다 — 25 km면 2 mm, 500 km면 32 mm */
export const STL_FAR = 1e6;

/** 축마다 모형 전체가 원점에서 STL_FAR보다 멀면 빼낼 거리(mm, 1 m의 배수), 아니면 0(509차 — 전에는 그대로 담아 모양이 뭉개졌다) */
export function farShift(meshes: readonly Mesh3d[], scale = 1): V3 {
  // 해석기는 원점에서 100 m보다 먼 형상을 묶음 원점이 있는 그물로만 낸다(scene.ts LARGE_COORD_INCH) — 하나라도 없으면 먼 모형이 아니다
  if (!meshes.every((m) => m.origin)) return [0, 0, 0];
  const lo: V3 = [Infinity, Infinity, Infinity];
  const hi: V3 = [-Infinity, -Infinity, -Infinity];
  for (const m of meshes)
    for (let k = 0, n = 3 * triCount(m); k < n; k++) {
      const p = worldPoint(m, m.indices ? m.indices[k]! : k, scale);
      for (let a = 0; a < 3; a++) {
        lo[a] = Math.min(lo[a]!, p[a]!);
        hi[a] = Math.max(hi[a]!, p[a]!);
      }
    }
  return lo.map((v, a) => (v > STL_FAR || hi[a]! < -STL_FAR ? Math.floor(v / 1000) * 1000 : 0)) as V3;
}

/** 이진 STL(80바이트 머리 + 삼각형 수 + 삼각형마다 법선·세 점·속성 2바이트). shift만큼 빼서 담는다 */
export function meshesToStl(meshes: readonly Mesh3d[], header = 'OpenCAD SketchUp viewer', scale = 1, shift: V3 = [0, 0, 0]): ArrayBuffer {
  let n = 0;
  for (const m of meshes) n += triCount(m);
  const buf = new ArrayBuffer(84 + n * 50);
  const dv = new DataView(buf);
  const head = new TextEncoder().encode(header.slice(0, 79));
  new Uint8Array(buf, 0, 80).set(head.subarray(0, 80));
  dv.setUint32(80, n, true);
  const at = (m: Mesh3d, i: number): V3 => {
    const p = worldPoint(m, i, scale);
    return [p[0] - shift[0], p[1] - shift[1], p[2] - shift[2]];
  };
  let off = 84;
  for (const m of meshes) {
    const I = m.indices;
    const flip = mirrored(m);
    for (let t = 0; t < triCount(m); t++) {
      const ia = I ? I[t * 3]! : t * 3;
      let ib = I ? I[t * 3 + 1]! : t * 3 + 1;
      let ic = I ? I[t * 3 + 2]! : t * 3 + 2;
      if (flip) [ib, ic] = [ic, ib];
      const a = at(m, ia);
      const b = at(m, ib);
      const c = at(m, ic);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const nx = u[1]! * w[2]! - u[2]! * w[1]!;
      const ny = u[2]! * w[0]! - u[0]! * w[2]!;
      const nz = u[0]! * w[1]! - u[1]! * w[0]!;
      const l = Math.hypot(nx, ny, nz) || 1;
      for (const v of [nx / l, ny / l, nz / l, ...a, ...b, ...c]) {
        dv.setFloat32(off, v, true);
        off += 4;
      }
      dv.setUint16(off, 0, true);
      off += 2;
    }
  }
  return buf;
}

/** 줄을 끊는 글자(머리 주석이 여러 줄이 되지 않게 — STEP 262차) */
const LINE_BREAK = /[\n\v\f\r\x1c-\x1e\x85\p{Zl}\p{Zp}]+/gu;

/** 552차(STEP 548차와 같은 꼴): 같은 이름은 둘째부터 _2·_3, 파일에 이미 있는 이름은 건너뛴다 — 읽는 쪽이 같은 이름의 물체를 하나로 합치거나 덮어쓴다 */
function uniqueNames(names: readonly string[]): string[] {
  const taken = new Set(names);
  const used = new Map<string, number>();
  return names.map((name) => {
    let k = (used.get(name) ?? 0) + 1;
    let own = name;
    while (k > 1 && taken.has((own = `${name}_${k}`))) k++;
    used.set(name, k);
    taken.add(own);
    return own;
  });
}

/** OBJ 글(그물마다 o 이름, 정점·면 — 1부터 세는 번호) */
export function meshesToObj(meshes: readonly Mesh3d[], comment = 'OpenCAD SketchUp viewer', scale = 1): string {
  // 머리 주석의 줄바꿈은 빈칸으로(문서 이름의 줄바꿈이 주석 줄을 끊어 뒤 글이 v·f 문장으로 읽히지 않게)
  const out: string[] = [`# ${comment.replace(LINE_BREAK, ' ')}`];
  let base = 1;
  // 이름의 빈칸·줄바꿈 꼴은 _로, 끝 역빗금도 _로(OBJ 줄 이음이라 다음 v 줄이 이름에 붙어 첫 정점이 빠졌다 — STEP 262차)
  const names = uniqueNames(meshes.map((m) => (m.name || m.id).replace(/[\s\x1c-\x1e\x85]+/g, '_').replace(/\\$/, '_')));
  for (const [mi, m] of meshes.entries()) {
    out.push(`o ${names[mi]!}`);
    const nv = m.positions.length / 3;
    for (let i = 0; i < nv; i++) {
      const p = worldPoint(m, i, scale);
      out.push(`v ${num(p[0])} ${num(p[1])} ${num(p[2])}`);
    }
    const I = m.indices;
    const flip = mirrored(m);
    for (let t = 0; t < triCount(m); t++) {
      const a = (I ? I[t * 3]! : t * 3) + base;
      const b = (I ? I[t * 3 + 1]! : t * 3 + 1) + base;
      const c = (I ? I[t * 3 + 2]! : t * 3 + 2) + base;
      out.push(flip ? `f ${a} ${c} ${b}` : `f ${a} ${b} ${c}`);
    }
    base += nv;
  }
  return `${out.join('\n')}\n`;
}

/**
 * 좌표 수 글(유효 숫자 9자리 — float32 그물 정밀도보다 넉넉히, 유한하지 않으면 0).
 * 509차: 10만(mm면 100 m)부터는 소수 4자리 — 먼 자리의 그물은 묶음 원점(배정밀도)을 따로 두어 9자리로 자르면 500 km에서 1 mm 눈금이 되었다
 */
function num(v: number): string {
  return Number.isFinite(v) ? String(Number(Math.abs(v) < 1e5 ? v.toPrecision(9) : v.toFixed(4))) : '0';
}
