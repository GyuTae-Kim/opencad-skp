/**
 * 삼각형 파일 쓰기(순수, DOM 없음 — SKP STL 변환 쪽의 해석 워커 안에서 부른다): 화면용 삼각형(Mesh3d)을 이진 STL·OBJ로.
 * 출처: OpenCAD STEP 뷰어(같은 저작자·MIT — github.com/GyuTae-Kim/opencad-step) src/app/export.ts의 meshesToStl·meshesToObj를 옮겼다.
 * 바꾼 것은 좌표 배율(scale) 하나뿐이다 — SketchUp 장면 단위(인치·mm·m)를 mm로 쓴다(STL은 단위가 없어 슬라이서가 mm로 읽는다).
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

/** 이진 STL(80바이트 머리 + 삼각형 수 + 삼각형마다 법선·세 점·속성 2바이트) */
export function meshesToStl(meshes: readonly Mesh3d[], header = 'OpenCAD SketchUp viewer', scale = 1): ArrayBuffer {
  let n = 0;
  for (const m of meshes) n += triCount(m);
  const buf = new ArrayBuffer(84 + n * 50);
  const dv = new DataView(buf);
  const head = new TextEncoder().encode(header.slice(0, 79));
  new Uint8Array(buf, 0, 80).set(head.subarray(0, 80));
  dv.setUint32(80, n, true);
  let off = 84;
  for (const m of meshes) {
    const I = m.indices;
    const flip = mirrored(m);
    for (let t = 0; t < triCount(m); t++) {
      const ia = I ? I[t * 3]! : t * 3;
      let ib = I ? I[t * 3 + 1]! : t * 3 + 1;
      let ic = I ? I[t * 3 + 2]! : t * 3 + 2;
      if (flip) [ib, ic] = [ic, ib];
      const a = worldPoint(m, ia, scale);
      const b = worldPoint(m, ib, scale);
      const c = worldPoint(m, ic, scale);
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

/** OBJ 글(그물마다 o 이름, 정점·면 — 1부터 세는 번호) */
export function meshesToObj(meshes: readonly Mesh3d[], comment = 'OpenCAD SketchUp viewer', scale = 1): string {
  // 머리 주석의 줄바꿈은 빈칸으로(문서 이름의 줄바꿈이 주석 줄을 끊어 뒤 글이 v·f 문장으로 읽히지 않게)
  const out: string[] = [`# ${comment.replace(LINE_BREAK, ' ')}`];
  let base = 1;
  for (const m of meshes) {
    // 이름의 빈칸·줄바꿈 꼴은 _로, 끝 역빗금도 _로(OBJ 줄 이음이라 다음 v 줄이 이름에 붙어 첫 정점이 빠졌다 — STEP 262차)
    out.push(`o ${(m.name || m.id).replace(/[\s\x1c-\x1e\x85]+/g, '_').replace(/\\$/, '_')}`);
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

/** 좌표 수 글(유효 숫자 9자리 — float32 그물 정밀도보다 넉넉히, 유한하지 않으면 0) */
function num(v: number): string {
  return Number.isFinite(v) ? String(Number(v.toPrecision(9))) : '0';
}
