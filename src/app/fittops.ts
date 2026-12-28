/**
 * 630차: 가구의 묶음 안에 그린 상판(순수 셈, DOM 없음) — 「현장 벽에 맞추기」가 그것을 가구에서 떼어 따로 놓은 상판처럼 벽까지 넓히고 깎게 한다. 화면은 fitview.ts, 벽마다 모으는 것은 fitgather.ts다.
 * 전에는 어느 가구에도 들지 않은 상판만 깎았다. 장 하나의 묶음에 든 상판은 말없이 그대로였고, 여러 장에 걸친 상판이면 그 장이 벽을 모두 차지한 것으로 보아 필러와 걸레받이의 자리까지 틀렸다.
 *
 * - 상판으로 보는 것: 세운 판이 밑에서 받치거나 곁에 선 누운 판이고, 벽 쪽이 아닌 변이 받치는 판들보다 밖으로 나왔다(앞으로 나온 상판, 옆 장까지 덮은 상판). 옆판 사이에 끼운 윗판과 선반은 나오지 않으므로 몸통의 판이다
 * - 밑에 이 가구의 것이 없는 누운 판은, 이 가구의 상판과 높이와 두께가 같거나 다른 가구의 세운 판이 받치면 상판이다(옆 장 위의 것까지 한 묶음에 그린 것)
 * - 몸통과 나란하면(flush) 몸통에 덮은 윗판인지 상판인지 모른다. 바닥에서 HIGH보다 높으면(high) 키 큰 장의 머리판일 수 있다. 둘은 그대로 두고 사람이 고르게 한다
 * - 위에 판이 섰거나(load) 뒤에 다른 판이 있으면(behind) 넓힐 수 없다: 그대로 두고 까닭을 말한다
 * - 상판 위에 놓은 판이 아닌 것(수전 · 싱크볼 · 레인지)은 가구의 높이로 보지 않는다
 * - 일의 양: 가구마다 누운 판의 수 × 그 가구의 부품 수. 밑에 제 가구의 것이 없는 누운 판이 있을 때만 다른 가구의 부품까지
 */
import type { V3 } from '../convert/remesh';
import type { P2 } from './fitjob';
import { type Box, boxIn, type Thing } from './install';
import { topRings } from './topjob';

export type TopWhy = 'flush' | 'high' | 'load' | 'behind';
/** 가구 하나에 든 상판 하나. on: 떼어 깎는다, can: 사람이 고를 수 있다 */
export interface InnerTop {
  id: string;
  /** 든 가구(Thing.key)와 부품의 번호 */
  unit: string;
  i: number;
  on: boolean;
  can: boolean;
  why: TopWhy | null;
}
/** 누운 판으로 볼 두께와 가장 좁은 폭, 받치는 것으로 볼 세운 판의 높이, 이보다 높으면 고르게 할 높이(mm) */
const [THIN, WIDE, STAND, HIGH] = [80, 250, 150, 1300];
/** 닿은 것으로 볼 틈, 나온 것으로 볼 만큼, 곁으로 볼 거리, 벽 쪽 끝으로 볼 거리(mm) */
const [TOUCH, OUT, SIDE, BACK] = [1.5, 2.5, 10, 50];
const lap = (a: Box, b: Box, by: number): boolean => a.u0 < b.u1 + by && a.u1 > b.u0 - by && a.v0 < b.v1 + by && a.v1 > b.v0 - by;

/** 가구 하나에서 상판으로 볼 것들(parts의 몇째와 까닭). rest: 다른 가구의 세운 판 가운데 위의 끝이 그 높이인 것 */
export function topsIn({ parts, front }: Pick<Thing, 'parts' | 'front'>, floor: number, rest: (z: number) => readonly Thing['parts'][number][] = () => []): { k: number; why: TopWhy | null }[] {
  if (!front) return [];
  const n: V3 = [front[0], front[1], 0];
  const u: V3 = [0 - n[1], n[0], 0];
  const boxes = parts.map((p) => boxIn(p.tris, u, n));
  const boards = boxes.flatMap((_, k) => (parts[k]!.board ? [k] : []));
  const out: { k: number; why: TopWhy | null }[] = [];
  /** 이 가구의 것이 밑에 없는 누운 판: 옆 장 위의 상판을 이 장의 묶음에 그렸을 수 있다 */
  const alone: number[] = [];
  for (const k of boards) {
    const b = boxes[k]!;
    const t = b.z1 - b.z0;
    if (t > THIN || Math.min(b.u1 - b.u0, b.v1 - b.v0) < WIDE) continue;
    const others = boards.flatMap((j) => (j === k ? [] : [boxes[j]!]));
    const tall = (q: Box): boolean => q.z1 - q.z0 >= STAND && Math.min(q.u1 - q.u0, q.v1 - q.v0) <= THIN;
    /** 밑에서 받치는 것과, 곁을 지나 위로 솟은 것 */
    const under = others.filter((q) => Math.abs(q.z1 - b.z0) <= TOUCH && lap(q, b, 0));
    const past = others.filter((q) => q.z0 < b.z0 - 5 && q.z1 > b.z0 + TOUCH && lap(q, b, 2));
    if (!under.length && !past.length) { alone.push(k); continue; }
    if (![...under, ...past].some(tall)) continue;
    const ring = topRings(flat(parts[k]!.tris, u, n))?.[0];
    if (!ring) continue;
    const near = [...under, ...past];
    /** 벽 쪽이 아닌 변이 그 곁의 받치는 것들보다 밖으로 나왔나 */
    const juts = ring.some((p, e) => {
      const q = ring[(e + 1) % ring.length]!;
      const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (long < 100) return false;
      const d: P2 = [(q[0] - p[0]) / long, (q[1] - p[1]) / long];
      // 밖을 보는 쪽: 둘레의 안은 왼쪽이다
      const m: P2 = turnsLeft(ring) ? [d[1], 0 - d[0]] : [0 - d[1], d[0]];
      if (m[1] < -0.5) return false;
      const along = (x: P2): number => (x[0] - p[0]) * d[0] + (x[1] - p[1]) * d[1];
      const far = near.reduce((most, x) => {
        const four: P2[] = [[x.u0, x.v0], [x.u1, x.v0], [x.u1, x.v1], [x.u0, x.v1]];
        const s = four.map(along);
        if (s.every((v) => v < 0 - SIDE) || s.every((v) => v > long + SIDE)) return most;
        return Math.max(most, ...four.map((c) => (c[0] - p[0]) * m[0] + (c[1] - p[1]) * m[1]));
      }, -Infinity);
      return far < 0 - OUT;
    });
    if (!juts && past.length) continue;
    const why: TopWhy | null = others.some((q) => Math.abs(q.z0 - b.z1) <= TOUCH && lap(q, b, -1)) ? 'load' : others.some((q) => q.v1 < b.v0 + BACK && q.v0 < b.v0 - BACK && q.z0 < b.z1 - TOUCH && q.z1 > b.z0 + TOUCH && q.u0 < b.u1 - 1 && q.u1 > b.u0 + 1 && !(Math.abs(q.z0 - b.z0) < 1 && Math.abs(q.z1 - b.z1) < 1)) ? 'behind' : !juts ? 'flush' : b.z1 - floor > HIGH ? 'high' : null;
    // 몸통과 나란한 위판 위에 판이 섰으면 겹쳐 쌓은 몸통이다
    if (why === 'load' && !juts) continue;
    out.push({ k, why });
  }
  for (const k of alone) {
    const b = boxes[k]!;
    const held = (): boolean => rest(b.z0).some((p) => lap(boxIn(p.tris, u, n), b, 0));
    if (out.some((x) => x.why === null && Math.abs(boxes[x.k]!.z0 - b.z0) < 1 && Math.abs(boxes[x.k]!.z1 - b.z1) < 1) || held()) out.push({ k, why: b.z1 - floor > HIGH ? 'high' : null });
  }
  return out;
}
const turnsLeft = (l: readonly P2[]): boolean => l.reduce((s, p, i) => { const q = l[(i + 1) % l.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0;
/** 그 틀에서 위에서 본 삼각형들 */
function flat(t: Float64Array, u: V3, n: V3): Float64Array {
  const out = new Float64Array(t.length);
  for (let k = 0; k < t.length; k += 3) [out[k], out[k + 1], out[k + 2]] = [t[k]! * u[0] + t[k + 1]! * u[1], t[k]! * n[0] + t[k + 1]! * n[1], t[k + 2]!];
  return out;
}

/**
 * 가구들에서 상판을 떼어 저마다 놓을 것 하나로 둔다. own: 놓을 것마다 든 부품의 번호, idOf: 부품을 알아볼 글, pick: 사람이 고른 것
 * 떼어 낼 것이 없으면 처음 것 그대로다
 */
export function* apartTops(things: readonly Thing[], own: ReadonlyMap<string, readonly number[]>, floor: number, idOf: (i: number) => string, pick: ReadonlyMap<string, boolean>): Generator<void, { things: readonly Thing[]; own: ReadonlyMap<string, readonly number[]>; tops: InnerTop[] }> {
  const tops: InnerTop[] = [];
  const ids = new Map<string, number>();
  const next: Thing[] = [];
  const all = new Map(own);
  const more: Thing[] = [];
  /** 가구의 세운 판과 그 위의 끝(처음 찾을 때 한 번 잰다) */
  let tall: { t: Thing; p: Thing['parts'][number]; top: number }[] | null = null;
  const heads = (): NonNullable<typeof tall> => (tall ??= things.flatMap((t) => (t.unit < 0 ? [] : t.parts.flatMap((p) => { if (!p.board) return []; let [lo, hi] = [Infinity, -Infinity]; for (let k = 2; k < p.tris.length; k += 3) { lo = Math.min(lo, p.tris[k]!); hi = Math.max(hi, p.tris[k]!); } return hi - lo >= STAND ? [{ t, p, top: hi }] : []; }))));
  for (const t of things) {
    const l = own.get(t.key);
    const found = t.unit < 0 || !l ? [] : topsIn(t, floor, (z) => heads().flatMap((x) => (x.t !== t && Math.abs(x.top - z) <= TOUCH ? [x.p] : [])));
    yield;
    const out = new Set<number>();
    for (const { k, why } of found) {
      const i = l![k]!;
      const name = idOf(i);
      const twin = ids.get(name) ?? 0;
      ids.set(name, twin + 1);
      const id = twin ? `${name}~${twin}` : name;
      const can = why !== 'load' && why !== 'behind';
      const on = can && (pick.get(id) ?? why === null);
      tops.push({ id, unit: t.key, i, on, can, why });
      if (on) out.add(k);
    }
    if (!out.size) { next.push(t); continue; }
    const boxes = [...out].map((k) => boxIn(t.parts[k]!.tris, [1, 0, 0], [0, 1, 0]));
    // 상판 위에 놓은 판이 아닌 것은 가구의 크기가 아니다
    const left = t.parts.flatMap((p, k) => { if (out.has(k)) return []; if (p.board) return [k]; const b = boxIn(p.tris, [1, 0, 0], [0, 1, 0]); return boxes.some((q) => b.z1 > q.z0 + TOUCH && lap(b, q, 0)) ? [] : [k]; });
    next.push({ ...t, parts: left.map((k) => t.parts[k]!) });
    all.set(t.key, left.map((k) => l![k]!));
    for (const k of out) {
      const i = l![k]!;
      const first = `p${idOf(i)}`;
      const key = all.has(first) ? `p@${i}` : first;
      all.set(key, [i]);
      more.push({ key, unit: -1, parts: [t.parts[k]!], front: null });
    }
  }
  return more.length ? { things: [...next, ...more], own: all, tops } : { things, own, tops };
}
