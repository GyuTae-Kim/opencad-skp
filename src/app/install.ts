/**
 * 608차: 설치도의 셈(DOM 없음) — 만들어 싣고 간 가구를 현장의 어느 벽 어디에 어떤 차례로 놓나. 화면과 종이는 installview.ts, 그림은 installlay.ts, 기억하는 꼴은 installs.ts다.
 * 전에는 설치하는 사람이 3D를 돌려 보며 벽에서의 거리와 높이를 하나씩 재야 했다.
 *
 * - 벽: 가구가 아닌 묶음 가운데 높이 서고 두꺼운 것(또는 두께 없이 그린 면), 다른 가구를 통째로 두른 방. 벽인지 알 수 없는 것(기둥 같은 상자, 낮은 벽)은 벽으로 두고 묻는다(sure). 사람이 고른 것(answers)이 먼저다
 * - 가구가 등을 댄 세운 면이 그 가구의 벽이다. 모형에 벽이 하나도 없으면 가구의 뒷면을 벽으로 보고(real이 아니다) 귀까지의 거리는 적지 않는다. 그런 두 면이 가까이에서 만나면 그 자리가 귀다
 * - 이어진 치수(Chain): 벽의 귀에서 귀까지, 놓인 것마다의 폭과 그 사이. 바닥에 서는 것과 벽에 거는 것은 따로 잇는다. 옆 벽에서 귀를 차지한 가구와 기둥도 한 칸이다. 거리는 벽 줄에서 재고, 앞쪽이 더 좁으면(비스듬한 옆 벽) 그 값도 준다(tight)
 * - 바닥: 그린 바닥의 윗면. 없으면 가장 낮은 가구의 밑이나 벽의 밑이다
 * - 차례: 다 놓은 모양에서 나중에 할 것부터 하나씩 빼어 거꾸로 한다. 제 크기만큼 앞이나 옆으로 비키는 길이 비어 있고 받칠 것이 남지 않은 것만 뺀다. 거는 것을 먼저, 바닥에 서는 것은 귀에서부터, 얹는 것은 받칠 것 뒤에. 길이 없으면 무엇이 막는지 준다
 *   벽의 힘이나 앵커의 규격, 무게는 보지 않는다
 * - 일의 양: 벽마다 모든 것의 꼭짓점 한 번, 줄마다(144까지) 벽의 삼각형, 차례는 놓을 것의 수의 제곱과, 가까이 있는 것끼리의 부품 상자의 짝
 */
import type { V3 } from '../convert/remesh';
import { runsAt } from '../convert/unmake';
import { turnOf } from './sizelay';

export const ROLES = { wall: '벽이나 기둥', item: '놓을 것', skip: '보지 않음' } as const;
export type Role = keyof typeof ROLES;
/** 모형에 놓인 것 하나: 가구, 어느 가구에도 들지 않은 묶음이나 부품 */
export interface Thing {
  /** 가구면 「u번호」, 아니면 「p」와 알아볼 글 */
  key: string;
  /** 가구 번호(나누지 않은 모형이면 0). 가구가 아니면 −1 */
  unit: number;
  /** 부품마다의 삼각형(mm, 위가 z). board: 목록의 판이나 각재 */
  parts: readonly { tris: Float64Array; board: boolean }[];
  /** 가구의 앞. 모르면 null */
  front: V3 | null;
}
export interface Box {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  z0: number;
  z1: number;
}
/** 바닥에 섬, 벽에 걸림, 놓을 것 위에 얹음, 놓을 것에 붙음(어느 가구에도 들지 않은 것) */
export type How = 'floor' | 'hung' | 'over' | 'side';
/** 놓을 것 하나 */
export interface Spot {
  thing: Thing;
  /** 앞(벽에서 방으로). 짚은 앞의 등이 벽에 닿지 않고 다른 쪽이 닿았으면 그 맞은쪽이다 */
  front: V3;
  /** 어느 벽인가(−1이면 벽에서 떨어져 놓인다)와 그 벽의 틀에서의 상자. 벽이 없으면 제 앞을 v로 본다 */
  wall: number;
  box: Box;
  how: How;
  /** 받치는 것들(spots의 몇째) */
  on: number[];
  /** 벽과 어긋난 각(도) */
  skew: number;
  /** 제 틀에서 잰 폭 · 깊이 · 높이 */
  size: V3;
  /** 벽에서 떨어져 놓이는 것: 뒤 · 앞 · 왼쪽 · 오른쪽의 벽까지(없으면 null) */
  away: (number | null)[] | null;
}
export interface Stop {
  /** 놓을 것이면 spots의 몇째, 기둥이나 튀어나온 벽이면 −1 */
  spot: number;
  a: number;
  b: number;
  /** 옆 벽의 가구나, 다른 줄에서 여기까지 닿은 것 */
  guest?: true;
}
export type EndKind = 'corner' | 'end';
export interface End {
  at: number;
  kind: EndKind;
  /** 그 옆의 것의 깊이 안에서 가장 좁은 거리(귀까지의 거리와 1 mm 넘게 다를 때) */
  tight?: number;
}
/** 이어진 치수 하나 */
export interface Chain {
  how: 'floor' | 'hung' | 'over';
  from: End | null;
  to: End | null;
  stops: Stop[];
}
export interface Wall {
  /** 모형에 그린 벽인가. 아니면 가구가 등을 댄 면 */
  real: boolean;
  /** 벽을 보고 섰을 때의 오른쪽, 벽에서 방으로 나오는 쪽, n으로 잰 벽의 자리 */
  u: V3;
  n: V3;
  off: number;
  /** 벽의 면이 차지한 폭과 높이 */
  span: readonly [number, number];
  tall: readonly [number, number];
  spots: number[];
  chains: Chain[];
  /** 높이의 줄마다 아래에서 위로: 놓을 것들의 밑과 위 */
  levels: { z0: number; z1: number; spots: number[] }[][];
}
export type NoteKind = 'near' | 'lap' | 'full' | 'back' | 'bite' | 'skew' | 'lift' | 'top' | 'face' | 'behind' | 'high';
/** 살필 것: 놓을 것들과 잰 값(mm나 도) */
export interface Note {
  kind: NoteKind;
  spots: number[];
  value: number;
}
export interface Layout {
  /** 어느 가구에도 들지 않은 것과 방으로 본 것마다 무엇으로 보았나 */
  roles: { thing: Thing; role: Role; sure: boolean; size: V3 }[];
  floor: { z: number; from: 'floor' | 'wall' | 'item' };
  ceiling: number | null;
  walls: Wall[];
  spots: Spot[];
  notes: Note[];
}

const [X, Y, Z] = [0, 1, 2] as const;
/** 벽으로 볼 높이, 두께, 길이. 방의 바닥으로 볼 넓이(한 쪽) */
const [TALL, THICK, LONG, SLAB] = [1800, 60, 1200, 1200];
/** 가구가 등을 댄 것으로 볼 거리(파고든 것과 떨어진 것), 각(도) */
const [INTO, OFF, LEAN] = [100, 300, 10];
/** 벽에 건 것으로 볼 바닥에서의 높이, 작은 틈, 닿은 것으로 볼 틈(mm) */
const [HUNG, SMALL, TOUCH] = [200, 3, 3];
/** 끝수(mm) */
const EPS = 0.05;
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const turned = (deg: number): V3 => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180), 0];
const angle = (a: V3, b: V3): number => (Math.acos(Math.max(-1, Math.min(1, dot(a, b)))) * 180) / Math.PI;
const shared = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1, b1) - Math.max(a0, b0);
/** 두 상자가 겹친 만큼(세 쪽 가운데 가장 작은 것) */
const overOf = (a: Box, b: Box): number => Math.min(shared(a.u0, a.u1, b.u0, b.u1), shared(a.v0, a.v1, b.v0, b.v1), shared(a.z0, a.z1, b.z0, b.z1));
export const hullOf = (l: readonly Box[]): Box => l.reduce((a, b) => ({ u0: Math.min(a.u0, b.u0), u1: Math.max(a.u1, b.u1), v0: Math.min(a.v0, b.v0), v1: Math.max(a.v1, b.v1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1) }), { u0: Infinity, u1: -Infinity, v0: Infinity, v1: -Infinity, z0: Infinity, z1: -Infinity });
/** 616차: 벽의 틀에서 잰 상자(fitview.ts도 부품마다 쓴다) */
export function boxIn(t: Float64Array, u: V3, n: V3, off = 0): Box {
  const b = hullOf([]);
  for (let k = 0; k < t.length; k += 3) {
    const [x, y, z] = [t[k]!, t[k + 1]!, t[k + 2]!];
    const [p, q] = [x * u[0] + y * u[1], x * n[0] + y * n[1] - off];
    if (p < b.u0) b.u0 = p;
    if (p > b.u1) b.u1 = p;
    if (q < b.v0) b.v0 = q;
    if (q > b.v1) b.v1 = q;
    if (z < b.z0) b.z0 = z;
    if (z > b.z1) b.z1 = z;
  }
  return b;
}
const castAll = (t: Thing, u: V3, n: V3, off = 0): Box => hullOf(t.parts.map((p) => boxIn(p.tris, u, n, off)));
/** 벽을 보고 섰을 때의 오른쪽 */
const rightOf = (n: V3): V3 => [-n[1], n[0], 0];

// ───────────────────────── 무엇이 벽인가 ─────────────────────────

/** 바로 놓고 잰 것: 긴 쪽 · 짧은 쪽 · 높이 */
interface Sized {
  t: Thing;
  long: number;
  short: number;
  tall: number;
  z0: number;
  z1: number;
  mid: V3;
  u: V3;
  n: V3;
  box: Box;
}
function sizedOf(t: Thing, parts = t.parts): Sized {
  const u = turned(turnOf(parts.map((p) => ({ row: 0, tris: p.tris }))));
  const n: V3 = [-u[1], u[0], 0];
  const b = hullOf(parts.map((p) => boxIn(p.tris, u, n)));
  const [w, d] = [b.u1 - b.u0, b.v1 - b.v0];
  const [p, q] = [(b.u0 + b.u1) / 2, (b.v0 + b.v1) / 2];
  return { t, long: Math.max(w, d), short: Math.min(w, d), tall: b.z1 - b.z0, z0: b.z0, z1: b.z1, mid: [p * u[0] + q * n[0], p * u[1] + q * n[1], (b.z0 + b.z1) / 2], u, n, box: b };
}
/** 점이 그것의 상자 안에 있나(위에서 볼 때) */
const inside = (s: Sized, p: V3): boolean => { const [a, b] = [dot(p, s.u), dot(p, s.n)]; return a > s.box.u0 + 1 && a < s.box.u1 - 1 && b > s.box.v0 + 1 && b < s.box.v1 - 1; };

export function* rolesOf(things: readonly Thing[], answers: ReadonlyMap<string, Role>): Generator<void, Layout['roles']> {
  const all: Sized[] = [];
  for (const t of things) {
    all.push(sizedOf(t));
    yield;
  }
  const units = all.filter((s) => s.t.unit >= 0);
  /** 방: 벽 같은 부분이 있고, 다른 가구를 두르거나 판 같은 것이 하나도 없는 묶음 */
  const rooms = new Set(units.filter((s) => {
    const l = s.t.parts.map((p) => sizedOf(s.t, [p]));
    const least = (x: Sized): number => Math.min(x.short, x.tall);
    return units.length > 1 && l.some((x) => (x.tall >= TALL && x.long >= LONG && (x.short >= THICK || x.short < 1)) || (x.tall <= 500 && x.short >= SLAB + 300)) && (units.some((o) => o !== s && inside(s, o.mid)) || l.every((x) => least(x) >= THICK || least(x) < 1));
  }));
  yield;
  const own = units.filter((s) => !rooms.has(s));
  const [low, high] = [own.reduce((m, s) => Math.min(m, s.z0), Infinity), own.reduce((m, s) => Math.max(m, s.z1), -Infinity)];
  const first = (s: Sized): [Role, boolean] | null => {
    const board = s.t.parts.some((p) => p.board);
    if (s.short >= SLAB && s.tall <= 500) return s.z1 <= low + 5 || (s.z0 >= high - 5 && s.z0 >= low + TALL) ? ['wall', true] : null;
    if (s.tall < TALL || (board && s.short >= 1 && s.short < THICK)) return null;
    return own.some((o) => inside(s, o.mid)) || (s.short < 1 && s.long >= 600) || (s.short >= THICK && s.long >= LONG) ? ['wall', true] : null;
  };
  const loose = all.filter((s) => s.t.unit < 0);
  const got = new Map(loose.map((s) => [s, first(s)] as const));
  const walls = loose.filter((s) => got.get(s) && s.tall >= TALL);
  const top = walls.reduce((m, s) => Math.max(m, s.z1), -Infinity);
  /** 벽과 한 면에 이어 그린 것(창과 문의 위아래) */
  const flush = (s: Sized): boolean => walls.some((w) => { const b = castAll(s.t, w.u, w.n); const [p0, p1, q0, q1] = w.box.u1 - w.box.u0 > w.box.v1 - w.box.v0 ? [w.box.v0, w.box.v1, b.v0, b.v1] : [w.box.u0, w.box.u1, b.u0, b.u1]; return p1 - p0 < 600 && Math.abs(p0 - q0) <= 2 && Math.abs(p1 - q1) <= 2; });
  return all.flatMap((s) => {
    if (s.t.unit >= 0 && !rooms.has(s) && !answers.has(s.t.key)) return [];
    const said = answers.get(s.t.key);
    const auto = ((): [Role, boolean] => {
      if (rooms.has(s)) return ['wall', true];
      const known = got.get(s);
      if (known) return known;
      const board = s.t.parts.some((p) => p.board);
      if (s.short >= THICK && walls.length && ((s.long >= 300 && flush(s)) || (Math.abs(s.z1 - top) <= 50 && (s.tall >= TALL || s.long >= 600)))) return ['wall', true];
      if (s.short >= THICK && (s.tall >= TALL || (s.tall >= 600 && s.long >= 300))) return ['wall', false];
      return [board ? 'item' : 'skip', true];
    })();
    return [{ thing: s.t, role: said ?? auto[0], sure: !!said || auto[1], size: [s.long, s.short, s.tall] as V3 }];
  });
}

// ───────────────────────── 벽의 면 ─────────────────────────

/** 세운 평면 하나. n은 두 쪽 가운데 하나 */
interface Plane {
  n: V3;
  off: number;
  area: number;
  u0: number;
  u1: number;
  z0: number;
  z1: number;
}
/** 벽들의 세운 면과, 놓을 것(mids)의 위아래를 덮은 누운 면의 높이들(낮은 것부터). 벽의 윗면은 바닥이나 천장이 아니다 */
function* planesOf(parts: readonly Float64Array[], mids: readonly V3[]): Generator<void, { planes: Plane[]; floors: number[] }> {
  const by = new Map<number, Plane[]>();
  const flat = new Set<number>();
  let work = 0;
  for (const t of parts)
    for (let k = 0; k < t.length; k += 9) {
      if (++work % 2048 === 0) yield;
      const [ax, ay, az, bx, by_, bz] = [t[k + 3]! - t[k]!, t[k + 4]! - t[k + 1]!, t[k + 5]! - t[k + 2]!, t[k + 6]! - t[k]!, t[k + 7]! - t[k + 1]!, t[k + 8]! - t[k + 2]!];
      const n = [ay * bz - az * by_, az * bx - ax * bz, ax * by_ - ay * bx];
      const l = Math.hypot(n[0]!, n[1]!, n[2]!);
      if (l < 1e-6) continue;
      if (Math.abs(n[2]!) > 0.9999 * l) {
        const side = (i: number, j: number, p: V3): number => (t[k + j]! - t[k + i]!) * (p[1] - t[k + i + 1]!) - (t[k + j + 1]! - t[k + i + 1]!) * (p[0] - t[k + i]!);
        if (mids.some((p) => { const s = [side(0, 3, p), side(3, 6, p), side(6, 0, p)]; return s.every((v) => v >= 0) || s.every((v) => v <= 0); })) flat.add(Math.round((2 * (t[k + 2]! + t[k + 5]! + t[k + 8]!)) / 3) / 2);
      }
      const h = Math.hypot(n[0]!, n[1]!);
      if (Math.abs(n[2]!) > 0.01 * l) continue;
      const s = n[0]! < -1e-9 * h || (Math.abs(n[0]!) <= 1e-9 * h && n[1]! < 0) ? -1 : 1;
      const m: V3 = [(s * n[0]!) / h, (s * n[1]!) / h, 0];
      const deg = Math.round(((Math.atan2(m[1], m[0]) * 180) / Math.PI + 90) * 10) % 1800;
      const near = [deg, (deg + 1) % 1800, (deg + 1799) % 1800].flatMap((d) => by.get(d) ?? []);
      const at = (p: Plane, i: number): number => t[k + i]! * p.n[0] + t[k + i + 1]! * p.n[1];
      let p = near.find((q) => [0, 3, 6].every((i) => Math.abs(at(q, i) - q.off) < 0.5));
      if (!p) {
        p = { n: m, off: t[k]! * m[0] + t[k + 1]! * m[1], area: 0, u0: Infinity, u1: -Infinity, z0: Infinity, z1: -Infinity };
        by.set(deg, [...(by.get(deg) ?? []), p]);
      }
      p.area += l / 2;
      const u = rightOf(p.n);
      for (const i of [0, 3, 6]) {
        const v = t[k + i]! * u[0] + t[k + i + 1]! * u[1];
        p.u0 = Math.min(p.u0, v);
        p.u1 = Math.max(p.u1, v);
        p.z0 = Math.min(p.z0, t[k + i + 2]!);
        p.z1 = Math.max(p.z1, t[k + i + 2]!);
      }
    }
  return { planes: [...by.values()].flat().filter((p) => p.area > 2e5 && p.z1 - p.z0 >= 300 && p.area > 0.3 * (p.u1 - p.u0) * (p.z1 - p.z0)), floors: [...flat].sort((a, b) => a - b) };
}
/** n쪽을 앞으로 놓고 본 평면 */
const facing = (p: Plane, front: V3): Pick<Wall, 'u' | 'n' | 'off' | 'span'> => {
  const s = dot(p.n, front) < 0 ? -1 : 1;
  const n = p.n.map((v) => s * v || 0) as V3;
  return { n, u: rightOf(n), off: s * p.off, span: s > 0 ? [p.u0, p.u1] : [-p.u1, -p.u0] };
};

// ───────────────────────── 놓인 자리 ─────────────────────────

/** 벽들의 살을 한 벽의 틀로 옮긴 것 */
interface Solid {
  q: Float64Array;
  box: Box;
}
const intoFrame = (t: Float64Array, u: V3, n: V3, off: number): Solid => {
  const q = new Float64Array(t.length);
  for (let k = 0; k < t.length; k += 3) {
    q[k] = t[k]! * u[0] + t[k + 1]! * u[1];
    q[k + 1] = t[k]! * n[0] + t[k + 1]! * n[1] - off;
    q[k + 2] = t[k + 2]!;
  }
  return { q, box: boxIn(q, [1, 0, 0], [0, 1, 0]) };
};
/** 줄을 그을 자리들: 벽의 꼭짓점이 놓인 자리의 사이마다와 두 끝. 가운데는 면을 나눈 대각선 위일 수 있어 조금 비킨다 */
function linesIn(lo: number, hi: number, cuts: readonly number[]): number[] {
  const l = [lo, ...[...new Set(cuts.filter((v) => v > lo + 1 && v < hi - 1).map((v) => Math.round(v)))].sort((a, b) => a - b), hi];
  const mids = l.slice(1).map((v, i) => l[i]! + 0.4871 * (v - l[i]!));
  const step = Math.ceil(mids.length / 10);
  return [...new Set([lo + Math.min(1, 0.1 * (hi - lo)), ...mids.filter((_, i) => i % step === 0), hi - Math.min(1, 0.1 * (hi - lo))])];
}
/** 벽의 살이 줄을 막은 구간들. 가구가 든 구간은 방의 속이라 두 면만 막은 것이다 */
function wallsOn(walls: readonly Solid[], items: readonly Box[], v: number, z: number, axis: 0 | 1 = X): [number, number][] {
  const other = axis === X ? Y : X;
  const out: [number, number][] = [];
  for (const { q, box } of walls) {
    if (box.z0 > z || box.z1 < z || (axis === X ? box.v0 > v || box.v1 < v : box.u0 > v || box.u1 < v)) continue;
    const at: number[] = [];
    for (let k = 0; k < q.length; k += 9) if (Math.min(q[k + Z]!, q[k + 5]!, q[k + 8]!) <= z && Math.max(q[k + Z]!, q[k + 5]!, q[k + 8]!) >= z && Math.min(q[k + other]!, q[k + 3 + other]!, q[k + 6 + other]!) <= v && Math.max(q[k + other]!, q[k + 3 + other]!, q[k + 6 + other]!) >= v) at.push(k);
    // 두 끝 사이의 만난 자리를 모두: 두께 없는 방은 짝이 살이 아니다
    const hits = [...new Set(at.flatMap((k) => runsAt(q, [k], axis, axis === X ? Y : Z, axis === X ? Z : X, axis === X ? v : z, axis === X ? z : v)).map((x) => Math.round(1000 * x) / 1000))].sort((a, b) => a - b);
    for (let k = 0; k < hits.length; ) {
      const [a, b] = [hits[k]!, hits[k + 1]];
      const held = b !== undefined && items.some((x) => { const [p, r] = axis === X ? [x.u0, x.u1] : [x.v0, x.v1]; return shared(a, b, p, r) > 0.5 * (r - p); });
      if (b === undefined || held) {
        out.push([a, a]);
        k++;
      } else {
        out.push([a, b]);
        k += 2;
      }
    }
  }
  return out.sort((p, q) => p[0] - q[0]);
}

/** 이어진 덩이마다: 한 덩이로 그린 방에서 기둥을 따로 보게 */
function* lumpsOf(t: Float64Array): Generator<void, Float64Array[]> {
  const n = t.length / 9;
  const up = Array.from({ length: n }, (_, i) => i);
  const top = (i: number): number => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  const at = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    for (const o of [0, 3, 6]) {
      const key = [0, 1, 2].map((c) => Math.round(2 * t[9 * i + o + c]!)).join();
      const had = at.get(key);
      if (had === undefined) at.set(key, i);
      else up[top(i)] = top(had);
    }
    if (i % 1024 === 1023) yield;
  }
  const by = new Map<number, number[]>();
  for (let i = 0; i < n; i++) { const k = top(i); const l = by.get(k); if (l) l.push(i); else by.set(k, [i]); }
  return by.size < 2 ? [t] : [...by.values()].map((l) => { const out = new Float64Array(9 * l.length); l.forEach((i, k) => out.set(t.subarray(9 * i, 9 * i + 9), 9 * k)); return out; });
}

export function* layOf(things: readonly Thing[], answers: ReadonlyMap<string, Role> = new Map()): Generator<void, Layout> {
  const roles = yield* rolesOf(things, answers);
  const roleOf = new Map(roles.map((r) => [r.thing, r.role]));
  const items = things.filter((t) => (roleOf.get(t) ?? 'item') === 'item');
  let solid: Float64Array[] = [];
  for (const r of roles) if (r.role === 'wall') for (const p of r.thing.parts) solid = solid.concat(yield* lumpsOf(p.tris));
  const { planes, floors } = yield* planesOf(solid, items.map((t) => sizedOf(t).mid));
  const zs = items.map((t) => t.parts.reduce(([a, b], p) => { for (let k = 2; k < p.tris.length; k += 3) [a, b] = [Math.min(a, p.tris[k]!), Math.max(b, p.tris[k]!)]; return [a, b]; }, [Infinity, -Infinity]) as [number, number]);
  const least = zs.reduce((m, [a]) => Math.min(m, a), Infinity);
  const most = zs.reduce((m, [, b]) => Math.max(m, b), -Infinity);
  const under = floors.filter((z) => z <= least + 5).at(-1);
  const foot = planes.filter((p) => p.z1 - p.z0 >= TALL).reduce((m, p) => Math.min(m, p.z0), Infinity);
  const floor: Layout['floor'] = under !== undefined ? { z: under, from: 'floor' } : Number.isFinite(foot) && least - foot > 300 ? { z: foot, from: 'wall' } : { z: Number.isFinite(least) ? least : 0, from: 'item' };
  // 0.5 mm로 묶은 높이라, 가구의 밑과 같은 자리면 가구의 것이 꼭 맞는 값이다
  if (floor.from === 'floor' && Math.abs(floor.z - least) <= 0.5) floor.z = least;
  const ceiling = floors.find((z) => z >= floor.z + TALL && z >= Math.min(most - 5, floor.z + 2 * TALL)) ?? null;
  yield;

  // ── 가구마다의 벽 ──
  const walls: Wall[] = [];
  const spots: Spot[] = [];
  /** 그 앞으로 놓인 것이 등을 댄 면 */
  const seat = (t: Thing, front: V3, reach: number): { f: ReturnType<typeof facing>; plane: Plane } | null => {
    let best = null as { f: ReturnType<typeof facing>; plane: Plane; by: number } | null;
    const at = (p: Plane): { f: ReturnType<typeof facing>; b: Box } => { const f = facing(p, front); return { f, b: castAll(t, f.u, f.n, f.off) }; };
    for (const p of planes) {
      if (Math.abs(dot(p.n, front)) < Math.cos((LEAN * Math.PI) / 180)) continue;
      const { f, b } = at(p);
      if (b.v0 < -INTO || b.v0 > reach || shared(b.u0, b.u1, f.span[0], f.span[1]) < 0.3 * (b.u1 - b.u0) || shared(b.z0, b.z1, p.z0, p.z1) < 0.3 * (b.z1 - b.z0) || b.v0 + b.v1 < 0) continue;
      if (!best || Math.abs(b.v0) < best.by) best = { f, plane: p, by: Math.abs(b.v0) };
    }
    if (!best) return null;
    // 기둥의 앞에 놓인 것은 그 뒤의 벽의 것이다
    if (best.plane.u1 - best.plane.u0 < LONG) {
      const { f } = best;
      const wide = planes.map((p) => ({ p, g: facing(p, front) })).filter(({ p, g }) => angle(g.n, f.n) < 0.5 && f.off - g.off > 0 && f.off - g.off < 900 && p.u1 - p.u0 >= LONG && shared(g.span[0], g.span[1], f.span[0], f.span[1]) > 0.5 * (f.span[1] - f.span[0])).sort((a, b) => b.g.off - a.g.off)[0];
      if (wide) return { f: wide.g, plane: wide.p };
    }
    return best;
  };
  const join = (f: Pick<Wall, 'u' | 'n' | 'off' | 'span'>, tall: readonly [number, number], real: boolean, area: number): number => {
    const k = walls.findIndex((w) => w.real === real && angle(w.n, f.n) < (real ? 0.5 : 1) && Math.abs(w.off - f.off) <= (real ? INTO : 30));
    if (k < 0) return walls.push({ real, u: f.u, n: f.n, off: f.off, span: f.span, tall, spots: [], chains: [], levels: [], area } as Wall & { area: number }) - 1;
    const w = walls[k]! as Wall & { area: number };
    // 넓은 면이나 더 뒤의 면이 그 벽이다
    if (real ? area > w.area : f.off < w.off) Object.assign(w, { u: f.u, n: f.n, off: f.off, area });
    w.span = [Math.min(w.span[0], f.span[0]), Math.max(w.span[1], f.span[1])];
    w.tall = [Math.min(w.tall[0], tall[0]), Math.max(w.tall[1], tall[1])];
    return k;
  };
  const put = (t: Thing, wall: number, front: V3): Spot => {
    const w = walls[wall];
    const [u, n, off] = w ? [w.u, w.n, w.off] : [rightOf(front), front, 0];
    const box = castAll(t, u, n, off);
    const b = castAll(t, rightOf(front), front);
    return { thing: t, front, wall, box, how: 'floor', on: [], skew: w ? angle(w.n, front) : 0, size: [b.u1 - b.u0, b.v1 - b.v0, b.z1 - b.z0], away: null };
  };
  /** 벽의 면을 정한 다음에 상자를 잰다: 뒤에 넣은 가구가 더 뒤의 면을 줄 수 있다 */
  const placed: { t: Thing; wall: number; front: V3 }[] = [];
  const real = planes.length > 0;
  for (const t of items) {
    if (t.unit < 0 || !t.front) continue;
    const { front } = t;
    const back = [front, rightOf(front), rightOf(front).map((v) => -v || 0) as V3, front.map((v) => -v || 0) as V3];
    // 앞을 잘못 짚은 것(앞뒤가 같은 선반장): 등이 벽에서 떨어졌는데 다른 쪽이 벽에 딱 닿았으면 그쪽이 등이다
    const got = seat(t, front, OFF);
    const turn = got ? null : back.slice(1).map((f) => ({ f, s: seat(t, f, TOUCH) })).find((x) => x.s);
    if (got || turn) {
      const { f, plane } = got ?? turn!.s!;
      placed.push({ t, wall: join(f, [plane.z0, plane.z1], true, plane.area), front: got ? front : turn!.f });
    } else if (real) placed.push({ t, wall: -1, front });
    else {
      const b = castAll(t, rightOf(front), front);
      placed.push({ t, wall: join({ u: rightOf(front), n: front, off: b.v0, span: [b.u0, b.u1] }, [b.z0, b.z1], false, 0), front });
    }
    yield;
  }
  for (const { t, wall, front } of placed) spots.push(put(t, wall, front));
  // 벽을 보고 섰을 때 왼쪽 벽부터 오른쪽으로
  const side = (w: Wall): number => (Math.atan2(w.n[0], -w.n[1]) * 180) / Math.PI;
  const round = [...walls.keys()].sort((a, b) => Math.round(side(walls[b]!)) - Math.round(side(walls[a]!)) || walls[a]!.off - walls[b]!.off);
  // 벽이 없는 쪽(가장 크게 빈 각)의 다음부터: 모형을 돌려 놓아도 ㄱ자의 왼쪽 벽이 첫째다
  const wide = round.map((k, i) => { const d = side(walls[round.at(i - 1)!]!) - side(walls[k]!); return i ? d : round.length > 1 ? d + 360 : 360; });
  const start = wide.reduce((m, v, i) => (v > wide[m]! + 1 ? i : m), 0);
  const order = [...round.slice(start), ...round.slice(0, start)];
  const at = new Map(order.map((k, i) => [k, i]));
  const sorted = order.map((k) => walls[k]!);
  walls.splice(0, walls.length, ...sorted);
  for (const s of spots) s.wall = at.get(s.wall) ?? -1;
  // ── 어느 가구에도 들지 않은 것: 닿은 가구의 벽에 ──
  for (const t of items) {
    if (t.unit >= 0) continue;
    let best = { by: -Infinity, wall: -1, front: null as V3 | null };
    for (const s of spots) {
      if (s.thing.unit < 0) continue;
      const w = walls[s.wall];
      const [u, n, off] = w ? [w.u, w.n, w.off] : [rightOf(s.front), s.front, 0];
      const b = castAll(t, u, n, off);
      const gap = Math.max(-shared(b.u0, b.u1, s.box.u0, s.box.u1), -shared(b.v0, b.v1, s.box.v0, s.box.v1), -shared(b.z0, b.z1, s.box.z0, s.box.z1), 0);
      const by = gap <= TOUCH ? 1 + Math.max(0, shared(b.u0, b.u1, s.box.u0, s.box.u1)) * Math.max(1, Math.max(shared(b.v0, b.v1, s.box.v0, s.box.v1), shared(b.z0, b.z1, s.box.z0, s.box.z1))) : -gap;
      if (by > best.by) best = { by, wall: s.wall, front: n };
    }
    if (best.front) spots.push(put(t, best.wall, best.front));
    yield;
  }
  spots.forEach((s, i) => { if (s.wall >= 0) walls[s.wall]!.spots.push(i); });

  // ── 받침과 놓는 법 ──
  for (const [i, s] of spots.entries()) {
    const near = (o: Spot): Box => { const w = walls[s.wall]; return o.wall === s.wall && w ? o.box : castAll(o.thing, w?.u ?? rightOf(s.front), w?.n ?? s.front, w?.off ?? 0); };
    for (const [j, o] of spots.entries()) {
      if (i === j || Math.abs(o.box.z1 - s.box.z0) > TOUCH) continue;
      const b = near(o);
      if (shared(b.u0, b.u1, s.box.u0, s.box.u1) > TOUCH && shared(b.v0, b.v1, s.box.v0, s.box.v1) > TOUCH) s.on.push(j);
    }
    const up = s.box.z0 - floor.z;
    s.how = s.on.length ? 'over' : up <= HUNG ? 'floor' : 'hung';
    if (s.thing.unit < 0 && !s.on.length && spots.some((o, j) => { if (i === j || o.thing.unit < 0) return false; const b = near(o); return Math.max(-shared(b.u0, b.u1, s.box.u0, s.box.u1), -shared(b.v0, b.v1, s.box.v0, s.box.v1), -shared(b.z0, b.z1, s.box.z0, s.box.z1)) <= TOUCH; })) s.how = 'side';
    // 키 큰 장에 붙어 걸린 위장처럼, 스친 것 위에 얹힌 것은 거는 것이다
    if (s.how === 'over' && s.thing.unit >= 0 && up > HUNG) {
      const area = s.on.reduce((m, j) => { const b = near(spots[j]!); return m + shared(b.u0, b.u1, s.box.u0, s.box.u1) * shared(b.v0, b.v1, s.box.v0, s.box.v1); }, 0);
      if (area < 0.3 * (s.box.u1 - s.box.u0) * (s.box.v1 - s.box.v0)) [s.how, s.on] = ['hung', []];
    }
    yield;
  }

  // ── 벽마다의 치수 ──
  const notes: Note[] = [];
  const say = (kind: NoteKind, l: number[], value: number): void => { notes.push({ kind, spots: l, value }); };
  for (const [k, w] of walls.entries()) {
    const own = solid.map((t) => intoFrame(t, w.u, w.n, w.off));
    const boxes = spots.map((s) => (s.wall === k ? s.box : castAll(s.thing, w.u, w.n, w.off)));
    yield;
    measure(w, k, { spots, boxes, own, virtual: w.real ? null : walls, say });
    yield* marks(w, spots, boxes, own, roles, say);
  }
  // 서로 겹쳐 그린 가구: 부품의 상자끼리 세 쪽으로 모두 겹친 것
  for (const w of walls) for (const [k, i] of w.spots.entries()) for (const j of w.spots.slice(k + 1)) {
    const [s, o] = [spots[i]!, spots[j]!];
    if (s.thing.unit < 0 || o.thing.unit < 0 || overOf(s.box, o.box) <= 0.5) continue;
    const [p, q] = [s, o].map((x) => x.thing.parts.map((y) => boxIn(y.tris, w.u, w.n, w.off))) as [Box[], Box[]];
    const deep = p.reduce((m, a) => q.reduce((v, b) => Math.max(v, overOf(a, b)), m), 0);
    if (deep > 0.5) say('lap', [i, j], deep);
  }
  for (const s of spots) if (s.wall < 0 && s.thing.unit >= 0) s.away = awayOf(s, solid);
  for (const [i, s] of spots.entries()) {
    const up = s.box.z0 - floor.z;
    if (s.how === 'floor' && up > 0.5) say('lift', [i], up);
    if (ceiling !== null && s.box.z1 > ceiling + 0.5) say('high', [i], s.box.z1 - ceiling);
  }
  return { roles: roles.filter((r) => r.thing.unit < 0 || r.role !== 'item'), floor, ceiling, walls, spots, notes };
}
type Say = (kind: NoteKind, spots: number[], value: number) => void;
/** 벽 하나의 이어진 치수들과 높이의 줄 */
function measure(w: Wall, at: number, { spots, boxes, own, virtual, say }: { spots: readonly Spot[]; boxes: readonly Box[]; own: readonly Solid[]; virtual: readonly Wall[] | null; say: Say }): void {
  /** 겹치지 않는 것끼리 한 줄로 */
  const rows: { how: Chain['how']; l: number[] }[] = [];
  const clash = (a: number, b: number): boolean => shared(boxes[a]!.u0, boxes[a]!.u1, boxes[b]!.u0, boxes[b]!.u1) > EPS;
  for (const i of [...w.spots].sort((a, b) => boxes[a]!.z0 - boxes[b]!.z0 || boxes[a]!.u0 - boxes[b]!.u0)) {
    const s = spots[i]!;
    const how = s.how === 'side' ? null : s.how;
    // 어느 가구에도 들지 않은 것은 얹는 것만 줄을 새로 만든다. 가구의 앞에 댄 문이나 걸레받이는 표에만 적는다
    const row = rows.find((r) => (how ? r.how === how : r.how !== 'over') && !r.l.some((j) => clash(i, j)) && (how || r.l.some((j) => shared(boxes[i]!.z0, boxes[i]!.z1, boxes[j]!.z0, boxes[j]!.z1) > 5)));
    if (row) row.l.push(i);
    else if (how) rows.push({ how, l: [i] });
  }
  const units = boxes.filter((_, i) => spots[i]!.thing.unit >= 0);
  for (const { how, l } of rows) {
    const band = hullOf(l.map((i) => boxes[i]!));
    const guests = spots.flatMap((s, i) => {
      const b = boxes[i]!;
      if (l.includes(i) || s.thing.unit < 0 || l.some((j) => clash(i, j)) || shared(b.v0, b.v1, 0, band.v1) <= 5 || (w.real ? b.u1 < w.span[0] || b.u0 > w.span[1] : s.wall !== at && Math.max(band.u0 - b.u1, b.u0 - band.u1) > 1500 + EPS)) return [];
      return l.some((j) => shared(b.z0, b.z1, boxes[j]!.z0, boxes[j]!.z1) > 5) && (s.wall !== at || how !== 'floor' || s.how === 'floor') ? [i] : [];
    });
    const stops: Stop[] = [...l.map((i): Stop => ({ spot: i, a: boxes[i]!.u0, b: boxes[i]!.u1 }))];
    // 귀에 겹쳐 보이는 옆 벽의 가구들 가운데 이 벽에 가까운 것
    for (const i of guests.sort((a, b) => boxes[a]!.v0 - boxes[b]!.v0 || a - b)) if (!stops.some((x) => shared(x.a, x.b, boxes[i]!.u0, boxes[i]!.u1) > EPS)) stops.push({ spot: i, a: boxes[i]!.u0, b: boxes[i]!.u1, guest: true });
    stops.sort((a, b) => a.a - b.a);
    // ── 기둥과 귀 ──
    // 두 끝의 것은 저마다의 앞과 위아래까지도 본다: 줄에서 가장 깊은 것보다 얕을 수 있다
    const last = [stops[0]!, stops.at(-1)!].map((x) => boxes[x.spot]!);
    const zs = [...new Set([...linesIn(band.z0, band.z1, own.flatMap((o) => levels(o, Z))), ...last.flatMap((b) => [b.z0 + 1, b.z1 - 1])])];
    const vs = [...new Set([0.1, ...linesIn(0, Math.max(2, band.v1), own.flatMap((o) => levels(o, Y))), ...last.flatMap((b) => [Math.max(1, b.v0 + 1), Math.max(1, b.v1 - 1)])])];
    // 639차: 줄에서 한참 앞에 있는 가구는 기둥의 속에 든 것이 아니다. 비스듬한 옆 벽의 장이 좌우로 기둥과 겹쳐 보여, 기둥이 치수에서 말없이 빠졌다
    const lines = vs.flatMap((v) => { const near = units.filter((b) => b.v0 <= v + OFF); return zs.map((z) => ({ v, z, runs: wallsOn(own, near, v, z) })); });
    const pillars: [number, number][] = [];
    for (const { runs } of lines) for (const [a, b] of runs) {
      if (b - a < 1 || a < stops[0]!.b - EPS || b > stops.at(-1)!.a + EPS || stops.some((x) => shared(x.a, x.b, a, b) > SMALL)) continue;
      const had = pillars.find((p) => shared(p[0], p[1], a, b) >= -1);
      if (had) [had[0], had[1]] = [Math.min(had[0], a), Math.max(had[1], b)];
      else pillars.push([a, b]);
    }
    /** 그쪽으로 처음 만나는 벽 */
    const endOf = (dir: 1 | -1): End | null => {
      const stop = (dir > 0 ? stops.at(-1) : stops[0])!;
      const [edge, box] = [dir > 0 ? stop.b : stop.a, boxes[stop.spot]!];
      const next = (runs: readonly [number, number][]): number => runs.reduce((m, [a, b]) => { const far = dir * ((dir > 0 ? a : b) - edge); return dir * (a + b - stop.a - stop.b) > 0 && far > -INTO ? Math.min(m, far) : m; }, Infinity);
      const on = lines.filter(({ v }) => v <= vs[0]! + EPS).map((x) => next(x.runs)).filter(Number.isFinite);
      const all = lines.filter(({ v, z }) => v >= box.v0 - 1 && v <= box.v1 && z >= box.z0 && z <= box.z1).map((x) => next(x.runs)).filter(Number.isFinite);
      const end = dir > 0 ? w.span[1] : w.span[0];
      const past = dir * (end - edge);
      if (virtual) {
        const got = meeting(w, at, virtual, dir, edge, spots);
        if (!got) return null;
        const { corner, lean } = got;
        const tight = dir * (corner - edge) + Math.min(0, dir * lean * box.v1);
        return { at: corner, kind: 'corner', ...(dir * lean * box.v1 < -1 ? { tight } : {}) };
      }
      // 벽의 줄에서는 귀까지다: 몰딩처럼 튀어나온 것이 아니라 가장 먼 데
      const gap = on.length ? on.reduce((m, v) => Math.max(m, v), -Infinity) : Infinity;
      const least = all.reduce((m, v) => Math.min(m, v), Infinity);
      if (Number.isFinite(gap) && (past < -1 || gap <= past + 1)) return { at: edge + dir * gap, kind: 'corner', ...(least < gap - 1 ? { tight: least } : {}) };
      return past >= -1 ? { at: end, kind: 'end', ...(Number.isFinite(least) && least < past - 1 ? { tight: least } : {}) } : null;
    };
    const chain: Chain = { how, from: endOf(-1), to: endOf(1), stops: [...stops, ...pillars.map(([a, b]): Stop => ({ spot: -1, a, b }))].sort((a, b) => a.a - b.a) };
    w.chains.push(chain);
    // ── 살필 틈 ──
    const list = chain.stops;
    const gapOf = (a: number, b: number, who: number[]): void => { if (b - a > EPS && b - a < SMALL - 0.01) say('near', who, b - a); };
    list.forEach((x, i) => { const y = list[i + 1]; if (y && [x, y].some((v) => v.spot >= 0 && !v.guest)) gapOf(x.b, y.a, [x.spot, y.spot]); });
    const [from, to] = [chain.from, chain.to];
    const ends = [from && list[0]!.a - from.at, to && to.at - list.at(-1)!.b];
    if (from?.kind === 'corner' && !list[0]!.guest) gapOf(0, Math.min(ends[0]!, from.tight ?? Infinity), [list[0]!.spot]);
    if (to?.kind === 'corner' && !list.at(-1)!.guest) gapOf(0, Math.min(ends[1]!, to.tight ?? Infinity), [list.at(-1)!.spot]);
    if (how !== 'over' && from?.kind === 'corner' && to?.kind === 'corner') {
      const rest = ends[0]! + ends[1]! + list.slice(1).reduce((s, x, i) => s + x.a - list[i]!.b, 0);
      if (rest < SMALL - 0.01 && rest > -EPS) say('full', l, Math.max(0, rest));
    }
    // 나란한 것끼리 윗면과 앞면이 조금 다르다
    for (const [i, x] of list.entries()) {
      const y = list[i + 1];
      if (!y || x.spot < 0 || y.spot < 0 || x.guest || y.guest || y.a - x.b > 30 || spots[x.spot]!.thing.unit < 0 || spots[y.spot]!.thing.unit < 0) continue;
      const [p, q] = [boxes[x.spot]!, boxes[y.spot]!];
      const [top, face] = [Math.abs(p.z1 - q.z1), Math.abs(p.v1 - q.v1)];
      if (top > EPS && top < SMALL - 0.01) say('top', [x.spot, y.spot], top);
      if (face > EPS && face < SMALL - 0.01) say('face', [x.spot, y.spot], face);
    }
  }
  const tops = new Map<string, { z0: number; z1: number; spots: number[] }>();
  for (const i of w.spots) {
    if (spots[i]!.thing.unit < 0) continue;
    const { z0, z1 } = boxes[i]!;
    const had = [...tops.values()].find((x) => Math.abs(x.z0 - z0) <= EPS && Math.abs(x.z1 - z1) <= EPS);
    if (had) had.spots.push(i);
    else tops.set(`${z0} ${z1}`, { z0, z1, spots: [i] });
  }
  for (const x of [...tops.values()].sort((a, b) => a.z0 - b.z0 || a.z1 - b.z1)) {
    const row = w.levels.find((l) => l.at(-1)!.z1 <= x.z0 + EPS);
    if (row) row.push(x);
    else w.levels.push([x]);
  }
}
const levels = ({ q }: Solid, c: number): number[] => { const out = new Set<number>(); for (let k = c; k < q.length; k += 3) out.add(Math.round(q[k]!)); return [...out]; };
/** 가구가 등을 댄 두 면이 그쪽의 가까운 데서 만나는 자리. lean: 벽에서 1 나올 때 옆 벽이 옆으로 가는 만큼 */
function meeting(w: Wall, at: number, walls: readonly Wall[], dir: 1 | -1, edge: number, spots: readonly Spot[]): { corner: number; lean: number } | null {
  let best = null as { corner: number; lean: number } | null;
  for (const [k, o] of walls.entries()) {
    const across = dot(o.n, w.u);
    if (k === at || Math.abs(across) < 0.7 || dir * across > 0) continue;
    // 두 줄이 만나는 데: w.u · p = c, w.n · p = w.off, o.n · p = o.off
    const lean = -dot(o.n, w.n) / across;
    const corner = (o.off - w.off * dot(o.n, w.n)) / across;
    const far = dir * (corner - edge);
    // 그 벽의 가구도 귀의 가까이에, 이 벽의 앞쪽에 있어야 한다
    const near = o.spots.some((i) => { const b = castAll(spots[i]!.thing, w.u, w.n, w.off); return b.v1 > 0 && b.v0 < 1500; });
    if (far < -SMALL || far > 1500 + EPS || !near || (best && dir * (best.corner - edge) <= far)) continue;
    best = { corner, lean };
  }
  return best;
}
/** 벽 하나에서 가구마다 살필 것 */
function* marks(w: Wall, spots: readonly Spot[], boxes: readonly Box[], own: readonly Solid[], roles: Layout['roles'], say: Say): Generator<void> {
  const small = roles.filter((r) => r.role === 'skip' && r.thing.unit < 0 && r.size.every((v) => v <= 300)).map((r) => castAll(r.thing, w.u, w.n, w.off)).filter((b) => b.v0 < 5 && b.v1 > -1);
  for (const i of w.spots) {
    const [s, b] = [spots[i]!, boxes[i]!];
    if (s.thing.unit < 0) continue;
    if (s.skew > 0.2) say('skew', [i], s.skew);
    if (w.real && b.v0 > 0.5) say('back', [i], b.v0);
    // 가구의 상자가 아니라 부품이 벽에 든 만큼: 벽을 두르게 도려낸 장은 파고든 것이 아니다
    let deep = 0;
    for (const p of s.thing.parts) {
      const c = boxIn(p.tris, w.u, w.n, w.off);
      if (c.u1 - c.u0 < 2 || c.z1 - c.z0 < 2) continue;
      const mid = (lo: number, hi: number, by: number): number => lo + by * (hi - lo);
      for (const by of [0.013, 0.4219, 0.983]) for (const cz of [0.013, 0.5781, 0.983]) {
        const [u, z] = [mid(c.u0, c.u1, by), mid(c.z0, c.z1, cz)];
        for (const [a, e] of wallsOn(own, [], u, z, Y)) {
          const into = shared(a, e, c.v0, c.v1);
          if (e - a < 1 || into <= deep) continue;
          // 앞뒤로 든 만큼과, 그 자리에서 옆으로 든 만큼 가운데 작은 것
          const wide = wallsOn(own, [], (Math.max(a, c.v0) + Math.min(e, c.v1)) / 2, z).reduce((m, [p, q]) => (p <= u && q >= u ? Math.max(m, shared(p, q, c.u0, c.u1)) : m), 0);
          deep = Math.max(deep, Math.min(into, wide));
        }
      }
    }
    if (deep > 0.5) say('bite', [i], deep);
    const hid = small.filter((x) => (x.u0 + x.u1) / 2 > b.u0 && (x.u0 + x.u1) / 2 < b.u1 && (x.z0 + x.z1) / 2 > b.z0 && (x.z0 + x.z1) / 2 < b.z1).length;
    if (hid) say('behind', [i], hid);
    yield;
  }
}
/** 벽에서 떨어져 놓이는 것에서 뒤 · 앞 · 왼쪽 · 오른쪽의 벽까지 */
function awayOf(s: Spot, solid: readonly Float64Array[]): (number | null)[] {
  const n = s.front;
  const own = solid.map((t) => intoFrame(t, rightOf(n), n, 0));
  const { box: b } = s;
  const zs = linesIn(b.z0, b.z1, own.flatMap((o) => levels(o, Z)));
  const least = (axis: 0 | 1, lo: number, hi: number, from: number, dir: 1 | -1): number | null => {
    let best = Infinity;
    for (const v of linesIn(lo, hi, own.flatMap((o) => levels(o, axis === X ? Y : X)))) for (const z of zs) for (const [a, e] of wallsOn(own, [b], v, z, axis)) {
      const far = dir > 0 ? a - from : from - e;
      if (far > -1) best = Math.min(best, Math.max(0, far));
    }
    return Number.isFinite(best) ? best : null;
  };
  return [least(Y, b.u0, b.u1, b.v0, -1), least(Y, b.u0, b.u1, b.v1, 1), least(X, b.v0, b.v1, b.u0, -1), least(X, b.v0, b.v1, b.u1, 1)];
}

// ───────────────────────── 이어진 치수의 글 ─────────────────────────

/** 자리들을 적을 자릿수로 맺고 그 사이를 준다: 이어진 것을 더하면 전체와 같다. 0.02 mm 안에서 맞는 가장 짧은 자리까지(치수 도면 sizeview.ts sizeText와 같다). 자릿수도 함께 준다 */
export function chainOf(points: readonly number[], per: number): { steps: number[]; all: number; digits: number } {
  const most = 2 + Math.ceil(Math.log10(per));
  const from = points[0] ?? 0;
  const l = points.map((p) => (p - from) / per);
  let digits = 0;
  while (digits < most && l.some((v) => Math.abs(Number(v.toFixed(digits)) - v) * per > 0.02)) digits++;
  const by = 10 ** digits;
  const whole = l.map((v) => Math.round(v * by));
  return { steps: whole.slice(1).map((v, i) => (v - whole[i]!) / by), all: (whole.at(-1) ?? 0) / by, digits };
}

// ───────────────────────── 차례 ─────────────────────────

/** 비켜 나갈 쪽: 앞 · 왼쪽 · 오른쪽 · 위 */
export type Way = 'front' | 'left' | 'right' | 'up';
/** 놓을 것마다 비킬 쪽들과, 그쪽으로 갈 때 걸리는 것들(벽이면 −1). 앞으로는 곧게도 조금 비스듬히도 본다: 비스듬한 옆 벽의 귀에서는 곧게 나오지 못해도 벽을 따라 나온다 */
export interface Paths {
  walls: { way: Way; by: Set<number> }[][];
}
/** 비스듬히 나오는 각(도) */
const ASLANT = [2, -2, 6, -6];
interface Quad {
  p: readonly (readonly [number, number])[];
  z0: number;
  z1: number;
}
const joined = (l: readonly Float64Array[]): Float64Array => { const out = new Float64Array(l.reduce((n, x) => n + x.length, 0)); let k = 0; for (const x of l) { out.set(x, k); k += x.length; } return out; };
/** thin: 두께 없는 것을 앞뒤로 이만큼 두껍게(벽): 맞닿은 것은 겹친 것이 아니고, 뚫고 지난 것은 겹친 것이다 */
const quadsOf = (t: Pick<Thing, 'parts'>, u: V3, n: V3, thin = 0): Quad[] => t.parts.map((x) => {
  const b = boxIn(x.tris, u, n);
  const [p, q] = [b.u1 - b.u0 < 2 * thin ? thin : 0, b.v1 - b.v0 < 2 * thin ? thin : 0];
  return { z0: b.z0, z1: b.z1, p: [[b.u0 - p, b.v0 - q], [b.u1 + p, b.v0 - q], [b.u1 + p, b.v1 + q], [b.u0 - p, b.v1 + q]].map(([a, c]) => [a! * u[0] + c! * n[0], a! * u[1] + c! * n[1]] as const) };
});
/** 네모가 d로 잰 자리에서 차지한 구간 */
const spanOf = (p: Quad['p'], d: V3): [number, number] => p.reduce<[number, number]>(([a, b], q) => { const v = q[0] * d[0] + q[1] * d[1]; return [Math.min(a, v), Math.max(b, v)]; }, [Infinity, -Infinity]);
/** 네모를 d쪽에 수직인 줄로 자른 구간(d로 잰 자리) */
function cutAt(p: Quad['p'], d: V3, s: number): [number, number] | null {
  let [lo, hi]: [number, number] = [Infinity, -Infinity];
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length]!;
    const [sa, sb] = [a[0] * -d[1] + a[1] * d[0], b[0] * -d[1] + b[1] * d[0]];
    if ((sa - s) * (sb - s) > 0) return;
    for (const t of sa === sb ? [0, 1] : [(s - sa) / (sb - sa)]) {
      const v = (a[0] + t * (b[0] - a[0])) * d[0] + (a[1] + t * (b[1] - a[1])) * d[1];
      [lo, hi] = [Math.min(lo, v), Math.max(hi, v)];
    }
  });
  return hi >= lo ? [lo, hi] : null;
}
/** a가 d쪽으로 far만큼 가는 동안 b에 걸리나. 스치는 것(1.5 mm까지)과 처음부터 겹친 것은 걸리는 것이 아니다 */
function bars(a: Quad, b: Quad, d: V3, far: number): boolean {
  if (shared(a.z0, a.z1, b.z0, b.z1) <= 1.5) return false;
  const [p, q] = [spanOf(a.p, [-d[1], d[0], 0]), spanOf(b.p, [-d[1], d[0], 0])];
  const [lo, hi] = [Math.max(p[0], q[0]), Math.min(p[1], q[1])];
  if (hi - lo <= 1.5) return false;
  return [0.02, 0.5, 0.98].some((t) => {
    const s = lo + 0.75 + t * (hi - lo - 1.5);
    const [x, y] = [cutAt(a.p, d, s), cutAt(b.p, d, s)];
    return !!x && !!y && y[0] >= x[1] - 1.5 && y[0] < x[1] + far;
  });
}
/** 두 네모가 1.5 mm 넘게 겹쳐 있나 */
function laps(a: Quad, b: Quad): boolean {
  if (shared(a.z0, a.z1, b.z0, b.z1) <= 1.5) return false;
  return [a, b].every(({ p }) => [0, 1].every((i) => { const [q, r] = [p[i]!, p[i + 1]!]; const l = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1; const d: V3 = [(r[0] - q[0]) / l, (r[1] - q[1]) / l, 0]; return shared(...spanOf(a.p, d), ...spanOf(b.p, d)) > 1.5; }));
}
export function* pathsOf({ spots, walls, roles }: Pick<Layout, 'spots' | 'walls' | 'roles'>): Generator<void, Paths> {
  const frame = (s: Spot): [V3, V3] => { const w = walls[s.wall]; const n = w && s.thing.unit < 0 ? w.n : s.front; return [rightOf(n), n]; };
  const quads = spots.map((s) => quadsOf(s.thing, ...frame(s)));
  /** 위에서 본 가운데와, 제 크기만큼 비켜도 벗어나지 않는 반지름: 이보다 먼 것끼리는 보지 않는다 */
  const rings = spots.map((s) => { const { mid } = sizedOf(s.thing); return { mid, r: Math.hypot(s.size[0], s.size[1]) / 2, far: Math.max(s.size[0], s.size[1]) + 50 }; });
  // 벽은 부분마다 바로 놓은 네모로. 방을 통째로 그린 것은 네모가 방을 덮으므로 보지 않는다
  const solid = roles.filter((r) => r.role === 'wall').flatMap((r) => r.thing.parts.flatMap((p) => { const s = sizedOf(r.thing, [p]); return s.short > 600 && s.tall > 600 && spots.some((x) => inside(s, sizedOf(x.thing).mid)) ? [] : quadsOf({ parts: [p] }, s.u, s.n, 1); }));
  yield;
  const out: Paths['walls'] = [];
  for (const [i, s] of spots.entries()) {
    const [u, n] = frame(s);
    // 처음부터 겹쳐 그린 것은 길을 막는 것으로 세지 않는다: 겹쳤다고 따로 말한다
    const all = quadsOf({ parts: [{ tris: joined(s.thing.parts.map((p) => p.tris)), board: true }] }, u, n)[0]!;
    const apart = solid.filter((b) => !laps(all, b));
    const near = (j: number): boolean => { const [p, q] = [rings[i]!, rings[j]!]; return Math.hypot(p.mid[0] - q.mid[0], p.mid[1] - q.mid[1]) <= p.r + q.r + p.far; };
    const other = quads.map((l, j) => (j === i || !near(j) || quads[i]!.some((a) => l.some((b) => laps(a, b))) ? [] : l));
    const lean = (deg: number): V3 => { const [c, t] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]; return n.map((v, k) => c * v + t * u[k]!) as V3; };
    const mine: Paths['walls'][number] = [];
    for (const [way, d, far] of [['front', n, s.size[1] + 50], ...ASLANT.map((deg) => ['front', lean(deg), s.size[1] + 50]), ['left', u.map((v) => -v || 0) as V3, s.size[0] + 50], ['right', u, s.size[0] + 50]] as [Way, V3, number][]) {
      const by = new Set<number>();
      for (const [j, l] of other.entries()) if (quads[i]!.some((a) => l.some((b) => bars(a, b, d, far)))) by.add(j);
      if (quads[i]!.some((a) => apart.some((b) => bars(a, b, d, far)))) by.add(-1);
      mine.push({ way, by });
      yield;
    }
    // 위로: 같은 자리 위에 있는 것
    const up = (b: Quad): boolean => quads[i]!.some((a) => b.z0 >= a.z1 - 1.5 && b.z0 < a.z1 + s.size[2] + 50 && [n, u].every((d) => shared(...spanOf(a.p, d), ...spanOf(b.p, d)) > 1.5));
    // 바닥에 서거나 거는 가구는 다른 가구 위로 들어 넘기지 않는다
    if (s.thing.unit < 0 || s.how === 'over') mine.push({ way: 'up', by: new Set(other.flatMap((l, j) => (l.some(up) ? [j] : []))) });
    out.push(mine);
  }
  return { walls: out };
}
export interface Step {
  spot: number;
  way: Way | null;
  /** 길을 막는 것들(벽이면 −1)과, 아직 놓지 않은 받침 */
  walls: number[];
  need: number[];
}
/** 그 차례대로 놓을 때 단계마다의 길 */
export function stepsOf({ spots }: Pick<Layout, 'spots'>, { walls }: Paths, order: readonly number[]): Step[] {
  const there = new Set([-1]);
  return order.map((i) => {
    const ways = walls[i]!.map(({ way, by }) => ({ way, by: [...by].filter((j) => there.has(j)) }));
    const free = ways.find((x) => !x.by.length);
    const need = spots[i]!.on.filter((j) => !there.has(j));
    // 막은 것이 가장 적은 쪽. 벽은 옮길 수 없으므로 뒤로
    const least = [...ways].sort((a, b) => Number(a.by.includes(-1)) - Number(b.by.includes(-1)) || a.by.length - b.by.length)[0]!;
    there.add(i);
    return { spot: i, way: free?.way ?? null, walls: free ? [] : least.by, need };
  });
}
/** 놓는 차례. 나중에 할 것부터 빼어 거꾸로 */
export function orderOf({ spots, walls }: Pick<Layout, 'spots' | 'walls'>, paths: Paths): number[] {
  /** 벽마다 옆 벽의 가구가 있는 귀 쪽에서부터 */
  const flip = walls.map((w) => { const c = w.chains.find((x) => x.how === 'floor') ?? w.chains[0]; const [a, b] = [c?.stops[0], c?.stops.at(-1)]; return !!b?.guest && !a?.guest ? -1 : (c?.from?.kind !== 'corner' && c?.to?.kind === 'corner' && !a?.guest ? -1 : 1); });
  const rank = (i: number): number[] => {
    const s = spots[i]!;
    const kind = s.thing.unit < 0 ? (s.how === 'over' ? 3 : 4) : s.how === 'hung' ? 0 : s.how === 'floor' ? 1 : 2;
    return [kind, s.wall < 0 ? walls.length : s.wall, (flip[s.wall] ?? 1) * (s.box.u0 + s.box.u1), s.box.z0, i];
  };
  const ranks = spots.map((_, i) => rank(i));
  const later = (a: number, b: number): number => { const [p, q] = [ranks[a]!, ranks[b]!]; const k = p.findIndex((v, c) => Math.abs(v - q[c]!) > 1e-6); return k < 0 ? 0 : p[k]! - q[k]!; };
  const left = new Set([...spots.keys()].sort((a, b) => later(b, a)));
  const out: number[] = [];
  while (left.size) {
    const bare = [...left].filter((i) => ![...left].some((j) => spots[j]!.on.includes(i)));
    const free = bare.find((i) => paths.walls[i]!.some(({ by }) => [...by].every((j) => !left.has(j) && j !== -1)));
    const next = free ?? bare[0] ?? [...left][0]!;
    left.delete(next);
    out.push(next);
  }
  return out.reverse();
}
/** 사람이 고친 차례를 지금의 것들에: 없어진 것은 빼고, 새로 생긴 것은 앱이 정한 차례에서 바로 앞의 것 뒤에 */
export function mergeOrder(auto: readonly string[], kept: readonly string[]): string[] {
  const now = new Set(auto);
  const out = [...new Set(kept)].filter((k) => now.has(k));
  auto.forEach((k, i) => {
    if (out.includes(k)) return;
    const prev = auto.slice(0, i).reverse().find((x) => out.includes(x));
    out.splice(prev === undefined ? 0 : out.indexOf(prev) + 1, 0, k);
  });
  return out;
}

// ───────────────────────── 들어가는가 ─────────────────────────

/** 가장 짧은 두 변이 문의 폭과 높이에 드는가(돌려 넣는 것은 보지 않는다) */
export function passes(size: readonly number[], door: readonly [number, number]): boolean {
  const [a, b] = [...size].sort((p, q) => p - q) as [number, number];
  const [w, h] = [Math.min(door[0], door[1]), Math.max(door[0], door[1])];
  return a <= w + EPS && b <= h + EPS;
}
/** 눕혀 들여와 세울 때 지나는 가장 낮은 대각선 */
export const standUp = ([w, d, h]: readonly number[]): number => Math.hypot(Math.min(w!, d!), h!);

/** 가구를 나누지 않은 모형(가구 하나와 벽들)에서 벽일 수 있는 묶음을 가른다: 판이 든 것과 그 둘레의 조각이 가구다. 가구일 것이 없으면 모두 */
export function loneOf(things: readonly Thing[]): { main: Thing[]; rest: Thing[] } {
  const all = things.map((t) => sizedOf(t));
  const wall = (s: Sized): boolean => (s.tall >= TALL && (s.short >= THICK || (s.short < 1 && s.long >= 600))) || (s.short >= SLAB && s.tall <= 500);
  const core = all.filter((s) => s.t.parts.some((p) => p.board) && !wall(s));
  if (!core.length) return { main: [...things], rest: [] };
  const hull = core.reduce((m, s) => { const b = castAll(s.t, [1, 0, 0], [0, 1, 0]); return hullOf([m, b]); }, hullOf([]));
  const near = (s: Sized): boolean => s.mid[0] > hull.u0 - 100 && s.mid[0] < hull.u1 + 100 && s.mid[1] > hull.v0 - 100 && s.mid[1] < hull.v1 + 100 && s.mid[2] > hull.z0 - 100 && s.mid[2] < hull.z1 + 100;
  const main = new Set([...core, ...all.filter((s) => !wall(s) && near(s))]);
  return { main: all.filter((s) => main.has(s)).map((s) => s.t), rest: all.filter((s) => !main.has(s)).map((s) => s.t) };
}
