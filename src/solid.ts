/**
 * 정의(요소 묶음) 하나가 닫힌 입체인지와 그 부피(SketchUp 엔티티 정보의 "입체 그룹·입체 컴포넌트"와 부피).
 *
 * 면 고리는 모서리 쓰임(EdgeUse) 차례 그대로라(해석기가 뒤집힘이면 모서리 끝 정점부터 적는다) 고리 k번째 쓰임은
 * loop[k] → loop[k + 1] 방향이다. 그래서
 *   - 닫힌 껍질: 면 고리가 쓰는 모서리마다 쓰임이 꼭 둘(구멍·열린 가장자리·세 면이 만나는 모서리가 없다)
 *   - 방향이 맞음: 그 두 쓰임이 서로 반대 방향(면 앞뒤가 모두 바깥 또는 모두 안쪽)
 * 부피는 발산 정리로 V = |Σ면 (Σ고리 Σ p_k × p_{k+1}) · q_f| / 6(q_f는 그 면 위 한 점, 좌표는 첫 정점 기준으로 빼서 큰 좌표에서도 정밀하게).
 * 551차: 방향이 섞여도(뒤집힌 면) 입체다 — SketchUp은 모서리마다 면이 둘인지만 본다. 그때는 모서리를 건너 방향을 맞춘 부피를 낸다(faceSigns).
 */
import { loopEdgesKnown } from './entities';
import { FLAG_HIDDEN, type SkpEntities } from './model';

export interface SolidInfo {
  /**
   * 단면 채우기용 닫힘: 면이 넷 이상이고 숨긴 면이 없으며 면 고리가 쓰는 모서리마다 쓰임이 꼭 둘(방향은 따지지 않는다 —
   * 채우기는 홀짝으로 세므로 뒤집힌 면이 섞여도 된다)
   */
  closed: boolean;
  /**
   * SketchUp 입체(닫힘 + 면이 없는 떠 있는 모서리·안쪽 그룹·컴포넌트가 없음)면 부피(로컬 단위³, 모형은 인치³) — 뒤집힌 면이 섞였으면
   * 방향을 맞춘 부피(551차). 아니면 없다. 숨긴 면도 입체의 면으로 센다(SketchUp과 같게)
   */
  volume?: number;
}

const NOT_CLOSED: SolidInfo = { closed: false };

/**
 * 551차: 방향이 섞인 닫힌 껍질의 면마다 부호(1 = 그대로, −1 = 뒤집어 셈)와 껍질(뿌리 면). 모서리를 나눠 쓰는 두 면이 그 모서리를 같은 방향으로 돌면
 * 서로 반대 부호다. 부호의 기준은 껍질마다 임의(뿌리 면 = 1)다. 앞뒤를 정할 수 없는 껍질(뫼비우스 꼴)이면 null
 */
function faceSigns(ents: SkpEntities): { sign: Int8Array; root: Int32Array } | null {
  const { loopStart: LS, cornerStart: CS, vertex: VX, edge: ED, length } = ents.faces;
  const nPts = ents.points.length / 3;
  const nEdges = ents.edges.length;
  const EA = ents.edges.a;
  const up = Int32Array.from({ length }, (_, f) => f);
  const flip = new Uint8Array(length);
  const size = new Int32Array(length).fill(1);
  const find = (f: number): [number, number] => {
    let p = 0;
    for (; up[f] !== f; f = up[f]!) p ^= flip[f]!;
    return [f, p];
  };
  // 모서리(번호, 모르면 정점 쌍) → 처음 쓴 면(+1, 거꾸로 돌면 음수)
  const first = new Map<number, number>();
  for (let f = 0; f < length; f++)
    for (let li = LS[f]!; li < LS[f + 1]!; li++) {
      const s = CS[li]!;
      const n = CS[li + 1]! - s;
      const known = loopEdgesKnown(ents.faces, li);
      for (let k = 0; k < n; k++) {
        const a = VX[s + k]!;
        const b = VX[s + ((k + 1) % n)]!;
        const ei = known ? ED![s + k]! : -1;
        const key = known ? ei : nEdges + (a < b ? a * nPts + b : b * nPts + a);
        const fwd = known ? EA[ei] === a : a < b;
        const was = first.get(key);
        if (was === undefined) {
          first.set(key, fwd ? f + 1 : -f - 1);
          continue;
        }
        const [r, p] = find(f);
        const [q, o] = find(Math.abs(was) - 1);
        const odd = p ^ o ^ Number(was > 0 === fwd);
        if (r === q) {
          if (odd) return null;
          continue;
        }
        const [big, small] = size[r]! >= size[q]! ? [r, q] : [q, r];
        up[small] = big;
        flip[small] = odd;
        size[big]! += size[small]!;
      }
    }
  const sign = new Int8Array(length);
  const root = new Int32Array(length);
  for (let f = 0; f < length; f++) {
    const [r, p] = find(f);
    root[f] = r;
    sign[f] = p ? -1 : 1;
  }
  return { sign, root };
}

/** 요소 묶음 → 닫힘·부피. 고리의 모서리 번호를 모르면 정점 쌍으로 모서리를 가린다 */
export function solidInfo(ents: SkpEntities): SolidInfo {
  const faces = ents.faces;
  if (faces.length < 4) return NOT_CLOSED;
  const p = ents.points;
  const nPts = p.length / 3;
  const edges = ents.edges;
  const EA = edges.a;
  const EB = edges.b;
  // 모서리마다 쓰임 수와 방향 합(+1 = a → b, −1 = b → a)
  const useCount = new Uint8Array(edges.length);
  const dirSum = new Int8Array(edges.length);
  // 고리의 모서리 번호가 없으면 정점 쌍 열쇠(작은 번호 × 정점 수 + 큰 번호)
  let pairs: Map<number, { n: number; d: number }> | null = null;
  let hidden = false;
  const use = (a: number, b: number, ei: number | undefined): boolean => {
    if (a === b || !(a >= 0 && a < nPts && b >= 0 && b < nPts)) return false;
    if (ei !== undefined) {
      if (!(ei >= 0 && ei < edges.length)) return false;
      const fwd = EA[ei] === a && EB[ei] === b;
      if (!fwd && !(EA[ei] === b && EB[ei] === a)) return false;
      if (useCount[ei]! >= 2) return false;
      useCount[ei]!++;
      dirSum[ei]! += fwd ? 1 : -1;
      return true;
    }
    pairs ??= new Map();
    const key = a < b ? a * nPts + b : b * nPts + a;
    let r = pairs.get(key);
    if (!r) pairs.set(key, (r = { n: 0, d: 0 }));
    if (r.n >= 2) return false;
    r.n++;
    r.d += a < b ? 1 : -1;
    return true;
  };
  const LS = faces.loopStart;
  const CS = faces.cornerStart;
  const VX = faces.vertex;
  const ED = faces.edge;
  for (let f = 0; f < faces.length; f++) {
    if (faces.flags[f]! & FLAG_HIDDEN) hidden = true;
    for (let li = LS[f]!; li < LS[f + 1]!; li++) {
      const s = CS[li]!;
      const n = CS[li + 1]! - s;
      const known = loopEdgesKnown(faces, li);
      if (n < 3) return NOT_CLOSED;
      for (let k = 0; k < n; k++) if (!use(VX[s + k]!, VX[s + ((k + 1) % n)]!, known ? ED![s + k]! : undefined)) return NOT_CLOSED;
    }
  }
  // 쓰인 모서리는 모두 쓰임이 둘이어야 한다
  let consistent = true;
  let stray = false;
  const pairMap = pairs as Map<number, { n: number; d: number }> | null;
  for (let i = 0; i < edges.length; i++) {
    const n = useCount[i]!;
    if (n === 0) {
      // 고리의 모서리 번호가 없는 면이 쓴 모서리는 정점 쌍으로 센다
      const a = EA[i]!;
      const b = EB[i]!;
      if (!pairMap?.has(a < b ? a * nPts + b : b * nPts + a)) stray = true;
      continue;
    }
    if (n !== 2) return NOT_CLOSED;
    if (dirSum[i] !== 0) consistent = false;
  }
  if (pairMap)
    for (const r of pairMap.values()) {
      if (r.n !== 2) return NOT_CLOSED;
      if (r.d !== 0) consistent = false;
    }
  const out: SolidInfo = { closed: !hidden };
  if (stray || ents.instances.length) return out;
  const turn = consistent ? null : faceSigns(ents);
  if (!consistent && !turn) return out;
  // 방향이 섞였으면 껍질(뿌리 면)마다 따로 더하고, 파일의 면 방향이 많은 쪽을 그 껍질의 방향으로 삼는다(같으면 바깥 = 양수) — 속이 빈 입체의 안쪽 껍질은 그대로 뺀다
  const shells = new Map<number, { v: number; n: number }>();
  const ox = p[0]!;
  const oy = p[1]!;
  const oz = p[2]!;
  let v = 0;
  for (let f = 0; f < faces.length; f++) {
    let ax = 0;
    let ay = 0;
    let az = 0;
    for (let li = LS[f]!; li < LS[f + 1]!; li++) {
      const s = CS[li]!;
      const len = CS[li + 1]! - s;
      for (let k = 0; k < len; k++) {
        const i = 3 * VX[s + k]!;
        const j = 3 * VX[s + ((k + 1) % len)]!;
        const px = p[i]! - ox;
        const py = p[i + 1]! - oy;
        const pz = p[i + 2]! - oz;
        const qx = p[j]! - ox;
        const qy = p[j + 1]! - oy;
        const qz = p[j + 2]! - oz;
        ax += py * qz - pz * qy;
        ay += pz * qx - px * qz;
        az += px * qy - py * qx;
      }
    }
    const q = 3 * VX[CS[LS[f]!]!]!;
    const c = ax * (p[q]! - ox) + ay * (p[q + 1]! - oy) + az * (p[q + 2]! - oz);
    if (!turn) v += c;
    else {
      const sh = shells.get(turn.root[f]!) ?? { v: 0, n: 0 };
      sh.v += turn.sign[f]! * c;
      sh.n += turn.sign[f]!;
      shells.set(turn.root[f]!, sh);
    }
  }
  for (const sh of shells.values()) v += (sh.n || sh.v) < 0 ? -sh.v : sh.v;
  const volume = Math.abs(v) / 6;
  if (Number.isFinite(volume)) out.volume = volume;
  return out;
}
