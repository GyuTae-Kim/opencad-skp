/**
 * 629차: 귀에서 만나는 벽들에 가구를 함께 맞추는 셈(순수 셈, DOM 없음) — ㄱ자 · ㄷ자 부엌이 놓일 자리 하나와, 거기에서 본 벽마다의 줄. 저마다의 필러와 다리, 상판의 틈은 fitjob.ts의 fitOf가 이 줄(Posed)로 셈한다. 화면은 fitview.ts, 상판을 옮기는 것은 convert/fit.ts다.
 * 전에는 한 번에 벽 하나에만 맞춰, 귀에 걸친 상판의 다른 쪽과 옆 벽의 필러는 처음 모형 그대로였다. 벽을 새로 채우는 셈(runwall.ts)은 장을 놓을 자리를 정하는 것이고, 여기서는 이미 그린 가구를 옮기지 않은 채 벽을 그 둘레에 놓는다.
 *
 * - 가구는 그린 모양 그대로 한 덩이다(결정 2026-12-28 — 원칙: 그린 모형의 각은 고치지 않는다). 기준 벽(만나는 귀가 많은 벽, 같으면 가구가 긴 벽)과 나란히 놓고, 귀에서 만나는 벽마다 가구가 처음 닿는 데까지 붙인다. 귀가 직각이 아니면 옆 벽의 가구 뒤가 쐐기 모양으로 비고, 그 폭을 준다(behind)
 * - 두 벽은 귀의 모서리에서 만난다: 벽 A에서 잰 오른쪽 벽의 줄(폭)과 벽 B에서 잰 왼쪽 벽의 줄이 그 모서리의 같은 점이다. 두 벽에서 저마다 높이마다 잰 것으로 서로의 뒤벽이 위로 가며 기운 만큼도 안다
 * - 귀의 각은 어느 벽에 적어도 된다. 둘 다 적었으면 가운데이고, AGREE보다 다르면 어느 것이 맞는지 모르므로 놓지 않고 말한다(clash). 뒤벽의 배부름을 그 벽에 적지 않았으면 옆 벽의 「옆벽의 배부름」에 적은 것을 쓰고, 둘 다 적었으면 그 벽의 것을 쓰고 다른 만큼을 준다(differ)
 * - 세 벽이면 두 옆 벽 사이에 남는 폭을 고른 대로 나눈다(두 쪽 같게 · 왼쪽에 · 오른쪽에). 모자라면 놓지 않고 모자란 만큼을 준다
 * - 바닥은 벽마다 따로 띄운 수평 줄에서 잰 것이라, 귀의 바닥(두 벽에서 모두 잰 같은 자리)을 맞춰 한 높이로 잇는다. 가구는 모든 벽의 가장 높은 데에 놓이고, 다른 벽의 다리와 걸레받이는 그만큼 높다
 * - 벽을 적은 차례는 쓰지 않는다: 기준 벽은 모형에서 정하고, 나머지는 거기서 이어 간다
 * - 일의 양: 가구의 수 × 벽의 수 × 잰 높이의 수 × 되풀이(ROUNDS까지, 대개 서너 번)
 */
import { type Corner, type FitUnit, type Lack, Line, type Lines, type N, type P2, type Posed, REACH, type Site, slopeOf, Walls } from './fitjob';

export interface WallAt {
  key: string;
  site: Site;
  units: readonly FitUnit[];
  /** 벽을 보고 오른쪽과 방 쪽(위에서 본 모형의 x · y), 벽의 면의 자리(mm) */
  u: P2;
  n: P2;
  off: number;
}
/** a의 오른쪽 귀가 b의 왼쪽 귀다. 각은 도. from: 어느 벽에 적은 것인가(둘 다면 저마다의 각) */
export interface Meet {
  a: number;
  b: number;
  deg: N;
  own: [N, N];
}
export interface Room {
  /** 함께 맞추는 벽들(walls의 몇째)과 기준 벽 */
  own: number[];
  base: number;
  meets: Meet[];
  /** 벽마다 놓인 자리. 놓지 못했으면 null */
  posed: Map<number, Posed> | null;
  /** 놓지 못한 까닭: 벽마다 재지 않은 것, 각이 서로 다른 귀, 두 옆 벽 사이에 모자란 폭, 배부름을 재지 않은 데에 가구가 있는 벽 */
  lacks: { wall: number; lack: Lack }[];
  clash: Meet[];
  short: { by: number } | null;
  bare: number[];
  /** 가구의 뒤에서 벽까지: 벽마다 왼쪽 끝과 오른쪽 끝(나란하지 않은 벽만) */
  behind: { wall: number; left: number; right: number }[];
  /** 귀의 바닥을 두 벽에서 모두 재지 않아 바닥의 높이를 서로 맞추지 못한 귀 */
  apart: Meet[];
  /** 벽 하나의 배부름을 두 군데에 다르게 적음: 가장 많이 다른 만큼 */
  differ: { wall: number; at: number; by: number }[];
}
/** 두 벽에 적은 각이 이만큼까지 다르면 같은 것으로 본다(도. 화면에 적는다) */
export const AGREE = 0.2;
/** 귀에서 만나는 것으로 볼 가장 먼 거리(가구의 끝에서 옆 벽의 줄까지)와, 줄을 넘어도 되는 만큼(mm) */
const [NEAR, OVER] = [1500, 100];
const [ROUNDS, EPS] = [60, 1e-9];
/** 벽의 가구의 등이 놓인 줄에서 이만큼 안에 있는 것은 그 벽에 걸릴 수 있다(mm) */
const TOUCHY = 150;
/** 배부름이 다른 것으로 볼 만큼(mm) */
const DIFFER = 2;
const dot = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];
const turn = (a: number, [x, y]: P2): P2 => [Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y];
const span = (l: readonly FitUnit[]): P2 => l.reduce<P2>((m, x) => (x.slab || x.guest ? m : [Math.min(m[0], x.box.u0), Math.max(m[1], x.box.u1)]), [Infinity, -Infinity]);
const least = (l: readonly number[]): number => l.reduce((m, v) => Math.min(m, v), Infinity);

/** 모형에서 귀를 이루는 벽들: 오른쪽 벽을 보고 선 가구가 이 벽의 오른쪽 끝에서 시작한다 */
export function meetsOf(walls: readonly WallAt[]): Meet[] {
  return walls.flatMap((A, a) => {
    const near = walls.flatMap((B, b): { b: number; far: number }[] => {
      if (a === b || dot(B.u, A.n) < 0.7 || dot(B.n, A.u) > -0.7) return [];
      // 두 줄이 만나는 점
      const det = A.n[0] * B.n[1] - A.n[1] * B.n[0];
      const p: P2 = [(A.off * B.n[1] - B.off * A.n[1]) / det, (B.off * A.n[0] - A.off * B.n[0]) / det];
      const [ra, lb] = [dot(p, A.u) - span(A.units)[1], span(B.units)[0] - dot(p, B.u)];
      return ra < -OVER || ra > NEAR || lb < -OVER || lb > NEAR ? [] : [{ b, far: Math.max(ra, lb) }];
    }).sort((x, y) => x.far - y.far);
    if (!near.length) return [];
    const { b } = near[0]!;
    const deg = (c: Corner): N => { const s = slopeOf(c); return s === null ? null : 90 - (Math.atan(s) * 180) / Math.PI; };
    const own: [N, N] = [deg(A.site.corners[1]), deg(walls[b]!.site.corners[0])];
    return [{ a, b, own, deg: own[0] === null ? own[1] : own[1] === null ? own[0] : (own[0] + own[1]) / 2 }];
  });
}

/** 벽 하나의 뒤벽의 면: 그 벽에서 잰 자리(X)에서 방 쪽으로 나온 만큼 */
class Face {
  readonly line: Line;
  /** 두 귀의 X와, 높이마다 그 귀에서 뒤벽이 방 쪽으로 기운 만큼 */
  readonly ends: [{ x: number; lean: (z: number) => number } | null, { x: number; lean: (z: number) => number } | null] = [null, null];
  constructor(bow: Line, readonly known: boolean) {
    this.line = bow;
  }
  lean(x: number, z: number): number {
    const [l, r] = this.ends;
    if (!l || !r) return (l ?? r)?.lean(z) ?? 0;
    const t = Math.min(1, Math.max(0, (x - l.x) / (r.x - l.x || 1)));
    return (1 - t) * l.lean(z) + t * r.lean(z);
  }
  at(x: number, z: number): N {
    const v = this.known ? this.line.at(x) : 0;
    return v === null ? null : v + this.lean(x, z);
  }
}

/** 벽 하나를 모형의 그 벽의 틀과 나란한 틀에서 본 것 */
class PosedWalls implements Lines {
  readonly slope: [N, N];
  readonly quad?: Lines['quad'];
  private readonly low: number;
  constructor(
    private readonly own: Walls,
    private readonly face: Face,
    /** 틀이 잰 벽에서 돌아간 각과, 틀의 y가 0보다 작지 않게 민 만큼 */
    private readonly turned: number,
    private readonly lift: number,
    /** 귀에서 만나는 벽: 이 틀의 점 → 그 벽의 면까지의 거리와, X로 1 갈 때 그 거리가 느는 만큼 */
    private readonly beside: readonly [Side | null, Side | null],
    private readonly zs: readonly number[],
    private readonly drop: number,
  ) {
    this.low = zs[0] ?? 0;
    const at = (k: 0 | 1): N => { const [a, b] = [this.side(k, lift, this.low), this.side(k, lift + 600, this.low)]; return a === null || b === null ? null : ((k ? a - b : b - a) / 600); };
    this.slope = [at(0), at(1)];
    if (Math.abs(turned) > 1e-7) this.quad = (x0, x1, deep, z) => {
      const y = this.rear((x0 + x1) / 2, z);
      if (y === null) return null;
      const [x, v] = this.site_([(x0 + x1) / 2, y]);
      const h = (x1 - x0) / 2;
      return ([[x - h, v - 1e4], [x + h, v - 1e4], [x + h, v + deep], [x - h, v + deep]] as P2[]).map((p) => this.to(p));
    };
  }
  get site(): Site { return this.own.site; }
  get plumb(): boolean { return this.own.plumb; }
  get wide(): boolean { return this.own.wide; }
  get leveled(): boolean { return this.own.leveled; }
  get ceiled(): boolean { return this.own.ceiled; }
  get bowed(): boolean { return this.face.known; }
  /** 잰 벽의 틀 → 이 틀, 거꾸로 */
  to(p: P2): P2 { const [x, y] = turn(0 - this.turned, p); return [x, y + this.lift]; }
  private site_([x, y]: P2): P2 { return turn(this.turned, [x, y - this.lift]); }
  rear(x: number, z = this.low): N {
    let y = this.lift;
    for (let i = 0; i < ROUNDS; i++) {
      const [sx, sy] = this.site_([x, y]);
      const v = this.face.at(sx, z);
      if (v === null) return null;
      const by = (sy - v) / Math.cos(this.turned);
      y -= by;
      if (Math.abs(by) < EPS) break;
    }
    return y;
  }
  rears(lo: number, hi: number, z = this.low): number[] {
    return this.face.line.pts.map(([x]) => this.to([x, this.face.at(x, z) ?? 0])[0]).filter((x) => x > lo + 0.05 && x < hi - 0.05).sort((a, b) => a - b);
  }
  private side(k: 0 | 1, y: number, z: number): N {
    const to = this.beside[k];
    if (to) {
      let x = to.near;
      for (let i = 0; i < ROUNDS; i++) { const v = to.gap([x, y], z); if (v === null) return null; const by = v / to.per; x -= by; if (Math.abs(by) < EPS) break; }
      return x;
    }
    const [sin, cos] = [Math.sin(this.turned), Math.cos(this.turned)];
    let s = y - this.lift;
    let x: N = null;
    for (let i = 0; i < ROUNDS; i++) {
      x = k ? this.own.right(z, s) : this.own.left(z, s);
      if (x === null) return null;
      const next = (y - this.lift + x * sin) / cos;
      const by = Math.abs(next - s);
      s = next;
      if (by < EPS) break;
    }
    return this.to([x!, s])[0];
  }
  left(z: number, y: number): N { return this.side(0, y, z); }
  right(z: number, y: number): N { return this.side(1, y, z); }
  into(k: 0 | 1, y: number): N {
    const [a, b] = [this.side(k, this.lift, this.low), this.side(k, y, this.low)];
    return a === null || b === null ? null : k ? a - b : b - a;
  }
  turns(k: 0 | 1, lo: number, hi: number): number[] {
    const to = this.beside[k];
    const l = to ? to.bends() : this.own.turns(k, -Infinity, Infinity).flatMap((s) => { const x = k ? this.own.right(this.low, s) : this.own.left(this.low, s); return x === null ? [] : [this.to([x, s])[1]]; });
    return l.filter((y) => y > lo + 0.05 && y < hi - 0.05).sort((a, b) => a - b);
  }
  heights(lo: number, hi: number): number[] { return this.zs.filter((z) => z > lo + 0.05 && z < hi - 0.05); }
  /** 바닥과 천장은 벽을 따라 잰 자리로 */
  floor(x: number, at: 'back' | 'front'): N { const v = this.own.floor(x * Math.cos(this.turned), at); return v === null ? null : v + this.drop; }
  ceil(x: number): N { const v = this.own.ceil(x * Math.cos(this.turned)); return v === null ? null : v + this.drop; }
  along(what: 'front' | 'back' | 'high', lo: number, hi: number): number[] { const c = Math.cos(this.turned); return this.own.along(what, lo * c, hi * c).map((x) => x / c); }
  span(z: number): N { return this.own.span(z); }
  away(x: number): number { return this.own.away(x * Math.cos(this.turned)); }
  inFrom(x: number, z: number): N {
    const s = this.own.inFrom(x, z) ?? this.own.inFrom(x, this.low) ?? x;
    const y = this.face.at(s, z);
    return y === null ? null : this.to([s, y])[0];
  }
  sideAt(k: 0 | 1, x: number, z: number): N {
    const to = this.beside[k];
    if (to) return to.along(x, z);
    const s = k ? this.own.right(z, x) : this.own.left(z, x);
    return s === null ? null : this.to([s, x])[1];
  }
}
interface Side {
  near: number;
  per: number;
  gap(p: P2, z: number): N;
  bends(): number[];
  along(x: number, z: number): N;
}

/** 이어진 벽들의 묶음마다 놓는다. base: 사람이 고른 기준 벽의 열쇠 */
export function roomsOf(walls: readonly WallAt[], place: 'mid' | 'left' | 'right' | 'still', base = ''): Room[] {
  const meets = meetsOf(walls);
  const group = walls.map((_, i) => i);
  const top = (i: number): number => { while (group[i] !== i) i = group[i]!; return i; };
  for (const { a, b } of meets) group[top(a)] = top(b);
  const by = new Map<number, number[]>();
  walls.forEach((_, i) => by.set(top(i), [...(by.get(top(i)) ?? []), i]));
  return [...by.values()].map((own) => (own.length > 1 ? roomOf(walls, own, meets.filter((m) => own.includes(m.a)), place, base) : { own, base: own[0]!, meets: [], posed: null, lacks: [], clash: [], short: null, bare: [], behind: [], apart: [], differ: [] }));
}
function roomOf(all: readonly WallAt[], own: number[], meets: Meet[], place: 'mid' | 'left' | 'right' | 'still', pick: string): Room {
  /** 귀의 ㄱ자 장은 어느 벽의 것으로 고르든 두 벽의 길이에 모두 든다: 고른 것에 따라 기준 벽이 바뀌지 않는다 */
  const long = (i: number): number => { const [a, b] = span(all[i]!.units.map((x) => (x.ell ? { ...x, guest: undefined } : x)) as FitUnit[]); return b - a; };
  const ears = (i: number): number => meets.reduce((n, m) => n + +(m.a === i) + +(m.b === i), 0);
  const base = own.find((i) => all[i]!.key === pick) ?? own.reduce((m, i) => (ears(i) - ears(m) || (long(i) > long(m) + 0.5 ? 1 : 0)) > 0 ? i : m);
  const room: Room = { own, base, meets, posed: null, lacks: [], clash: [], short: null, bare: [], behind: [], apart: [], differ: [] };
  const lines = new Map(own.map((i) => [i, new Walls(all[i]!.site)]));
  // ── 귀마다: 각과 모서리의 두 자리 ──
  interface Knot extends Meet { s: number; ra: number; lb: number; push: [(z: number) => number, (z: number) => number] }
  const knots: Knot[] = [];
  for (const m of meets) {
    const [A, B] = [lines.get(m.a)!, lines.get(m.b)!];
    if (m.deg === null) { room.lacks.push({ wall: m.a, lack: 'right' }); continue; }
    if (m.own.every((v) => v !== null) && Math.abs(m.own[0]! - m.own[1]!) > AGREE + 1e-9) { room.clash.push(m); continue; }
    const heights = (l: readonly { z: N }[]): number[] => l.flatMap((x) => (x.z === null ? [] : [x.z])).sort((p, q) => p - q);
    // 두 벽에서 모두 잰 높이에서 모서리를 맞춘다. 왼쪽 벽까지를 재지 않았으면 왼쪽 벽이 자리의 시작이다
    const right = (z: number): N => { const w = A.span(z); return w === null ? null : w + (A.left(z, 0) ?? 0); };
    const [za, zb] = [heights(all[m.a]!.site.widths).filter((z) => right(z) !== null), heights(all[m.b]!.site.widths).filter((z) => B.left(z, 0) !== null)];
    if (!za.length) { room.lacks.push({ wall: m.a, lack: 'width' }); continue; }
    const z0 = zb.find((z) => right(z) !== null) ?? za[0]!;
    const s = 1 / Math.tan((m.deg * Math.PI) / 180);
    const h = Math.hypot(1, s);
    const [ra, lb] = [right(z0)!, B.left(z0, 0) ?? 0];
    // 왼쪽 끝이 열린 벽은 수직 줄을 댈 벽이 없다: 폭이 달라지면 오른쪽 벽이 기운 것이다
    const sided = all[m.a]!.site.widths.some((x) => x.l !== null);
    /** 높이 z에서 모서리가 밀린 만큼: 벽 A의 폭으로 안 것(r)과 벽 B에서 왼쪽 벽까지로 안 것(l). 한쪽만 알면 다른 벽은 곧게 선 것으로 본다 */
    const off = (f: (z: number) => N, from: N, z: number): N => { const v = f(z); return v === null || from === null ? null : v - from; };
    const push = (z: number): [number, number] => {
      const [r, l] = [sided && A.left(z, 0) === null ? null : off(right, right(z0), z), off((v) => B.left(v, 0), B.left(z0, 0), z)];
      if (l === null) return r === null ? [0, 0] : [0, (0 - r) / h];
      if (r === null) return [l / h, 0];
      const y = h * l + s * r;
      return [y, (0 - r - s * y) / h];
    };
    knots.push({ ...m, s, ra, lb, push: [(z) => push(z)[0], (z) => push(z)[1]] });
  }
  // 가구가 선 높이의 벽을 몰라도(잰 높이에서 너무 멀면) 놓지 않는다
  const tall = [...new Set(own.flatMap((i) => all[i]!.units.flatMap((x) => (x.slab || x.guest ? [] : [x.box.z0, x.box.z1]))))];
  for (const { a, b } of knots) {
    const [A, B] = [lines.get(a)!, lines.get(b)!];
    if (A.plumb && tall.some((z) => A.right(z, 0) === null)) room.lacks.push({ wall: a, lack: 'reach' });
    if (B.site.widths.some((x) => x.l !== null) && tall.some((z) => B.left(z, 0) === null) && B.site.widths.filter((x) => x.l !== null).length > 1) room.lacks.push({ wall: b, lack: 'reach' });
  }
  if (room.lacks.length || room.clash.length) return room;
  // ── 벽마다 뒤벽의 면 ──
  const faces = new Map<number, Face>();
  for (const i of own) {
    const w = lines.get(i)!;
    const [l, r] = [knots.find((k) => k.b === i), knots.find((k) => k.a === i)];
    // 옆 벽에 적은 이 벽의 배부름: 오른쪽 벽의 것이면 귀에서 잰 거리를 왼쪽 끝에서로
    const told: { at: number; pts: [number, N][] }[] = [
      ...(l ? [{ at: l.a, pts: (all[l.a]!.site.beside?.[1] ?? []).map((p): [number, N] => [p.x === null ? NaN : l.lb + p.x, p.out]) }] : []),
      ...(r ? [{ at: r.b, pts: (all[r.b]!.site.beside?.[0] ?? []).map((p): [number, N] => [p.x === null ? NaN : r.ra - p.x, p.out]) }] : []),
    ].map((x) => ({ ...x, pts: x.pts.filter((p) => !Number.isNaN(p[0]) && p[1] !== null) })).filter((x) => new Line(x.pts).known);
    let line = w.bow;
    if (w.bowed) for (const x of told) { const far = x.pts.reduce((m, [p, out]) => { const v = w.bow.at(p); return v === null ? m : Math.max(m, Math.abs(v - out!)); }, 0); if (far > DIFFER) room.differ.push({ wall: i, at: x.at, by: far }); }
    else if (told.length) line = new Line(told.flatMap((x) => x.pts));
    const f = new Face(line, w.bowed || told.length > 0);
    if (l) f.ends[0] = { x: l.lb, lean: l.push[1] };
    if (r) f.ends[1] = { x: r.ra, lean: r.push[0] };
    faces.set(i, f);
    if (!f.known) room.lacks.push({ wall: i, lack: 'bow' });
  }
  if (room.lacks.length) return room;
  // ── 벽마다 방에서의 자리(기준 벽의 틀): 귀에서 이어 간다 ──
  const pose = new Map<number, { o: P2; a: number }>([[base, { o: [0, 0], a: 0 }]]);
  for (const queue = [base]; queue.length; ) {
    const i = queue.shift()!;
    const { o, a } = pose.get(i)!;
    for (const k of knots) {
      const way = Math.atan2(1, 0 - k.s);
      if (k.a === i && !pose.has(k.b)) { const b = a + way; const [p, q] = [turn(a, [k.ra, 0]), turn(b, [k.lb, 0])]; pose.set(k.b, { a: b, o: [o[0] + p[0] - q[0], o[1] + p[1] - q[1]] }); queue.push(k.b); }
      if (k.b === i && !pose.has(k.a)) { const b = a - way; const [p, q] = [turn(a, [k.lb, 0]), turn(b, [k.ra, 0])]; pose.set(k.a, { a: b, o: [o[0] + p[0] - q[0], o[1] + p[1] - q[1]] }); queue.push(k.a); }
    }
  }
  // ── 바닥: 귀의 같은 점에서 벽마다의 높이를 잇는다 ──
  const rise = new Map<number, number>([[base, 0]]);
  for (const queue = [base]; queue.length; ) {
    const i = queue.shift()!;
    for (const k of knots) {
      if (k.a !== i && k.b !== i) continue;
      const j = k.a === i ? k.b : k.a;
      if (rise.has(j)) continue;
      const [fa, fb] = [lines.get(k.a)!.floor(k.ra, 'back'), lines.get(k.b)!.floor(k.lb, 'back')];
      if (fa === null || fb === null) { if (lines.get(k.a)!.leveled || lines.get(k.b)!.leveled) room.apart.push(k); rise.set(j, rise.get(i)!); } else rise.set(j, rise.get(i)! + (j === k.b ? fa - fb : fb - fa));
      queue.push(j);
    }
  }
  const peak = [...rise.values()].reduce((m, v) => Math.max(m, v), -Infinity);
  const B = all[base]!;
  /** 모형에서 벽 i의 오른쪽이 기준 벽의 틀에서 가는 각 */
  const way = new Map(own.map((i) => [i, Math.atan2(dot(all[i]!.u, B.n), dot(all[i]!.u, B.u))]));
  const zs = [...new Set(own.flatMap((i) => all[i]!.site.widths.flatMap((x) => (x.z === null ? [] : [x.z]))))].sort((a, b) => a - b);
  /** 틀의 y가 0보다 작지 않게 */
  const lift = new Map(own.map((i) => { const a = way.get(i)! - pose.get(i)!.a; const f = faces.get(i)!; const xs = [...f.line.pts.map((p) => p[0]), ...f.ends.flatMap((e) => (e ? [e.x] : []))]; return [i, Math.max(0, 0 - least(xs.flatMap((x) => [0, ...zs].map((z) => turn(0 - a, [x, f.at(x, z) ?? 0])[1])))) + (Math.abs(a) > 1e-7 ? REACH * Math.abs(Math.sin(a)) : 0)]; }));
  const skew = (i: number): number => { const a = way.get(i)! - pose.get(i)!.a; const t = Math.atan2(Math.sin(a), Math.cos(a)); return Math.abs(t) < 1e-9 ? 0 : t; };
  /** 벽 i의 틀의 점 ↔ 방. 벽 i의 틀은 잰 벽의 시작점에서 잰다 */
  const views = new Map<number, PosedWalls>();
  const roomFrom = (i: number, [x, y]: P2): P2 => { const { o } = pose.get(i)!; const p = turn(way.get(i)!, [x, y - lift.get(i)!]); return [p[0] + o[0], p[1] + o[1]]; };
  const frameFrom = (i: number, p: P2): P2 => { const { o } = pose.get(i)!; const [x, y] = turn(0 - way.get(i)!, [p[0] - o[0], p[1] - o[1]]); return [x, y + lift.get(i)!]; };
  const siteFrom = (i: number, p: P2): P2 => { const { o, a } = pose.get(i)!; return turn(0 - a, [p[0] - o[0], p[1] - o[1]]); };
  const roomOfSite = (i: number, p: P2): P2 => { const { o, a } = pose.get(i)!; const q = turn(a, p); return [q[0] + o[0], q[1] + o[1]]; };
  const sideTo = (i: number, j: number, ear: number, s: 1 | -1): Side => {
    const f = faces.get(j)!;
    const per = Math.sin(way.get(i)! - pose.get(j)!.a);
    return {
      near: frameFrom(i, roomOfSite(j, [ear, 0]))[0], per,
      gap: (p, z) => { const [x, y] = siteFrom(j, roomFrom(i, p)); const v = f.at(x, z); return v === null ? null : y - v; },
      bends: () => f.line.pts.map(([x]) => frameFrom(i, roomOfSite(j, [x, f.at(x, zs[0] ?? 0) ?? 0]))[1]),
      // 귀는 그 높이의 것이다
      along: (x, z) => { const w = lines.get(j)!; const here = s > 0 ? w.left(z, 0) : w.right(z, 0); const at = (here ?? ear) + s * x; const v = f.at(at, z); return v === null ? null : frameFrom(i, roomOfSite(j, [at, v]))[1]; },
    };
  };
  for (const i of own) {
    const [l, r] = [knots.find((k) => k.b === i), knots.find((k) => k.a === i)];
    views.set(i, new PosedWalls(lines.get(i)!, faces.get(i)!, skew(i), lift.get(i)!, [l ? sideTo(i, l.a, l.ra, -1) : null, r ? sideTo(i, r.b, r.lb, 1) : null], zs, rise.get(i)! - peak));
  }
  // ── 가구를 놓는다 ──
  /** 기준 벽의 틀에서 가구를 T만큼 옮겼을 때 벽 i의 틀에서 옮긴 만큼(u → X, v → y) */
  const moved = (i: number, T: P2): P2 => { const { o } = pose.get(i)!; const [x, y] = turn(0 - way.get(i)!, [T[0] - o[0], T[1] - B.off - o[1]]); return [x, y + all[i]!.off + lift.get(i)!]; };
  /** 가구마다 위에서 본 네모의 네 귀(모형)와 높이들 */
  const boxes = own.flatMap((i) => all[i]!.units.flatMap((x) => {
    if (x.slab || x.guest) return [];
    const { u, n, off } = all[i]!;
    const at = ([a, v]: P2): P2 => [a * u[0] + (v + off) * n[0], a * u[1] + (v + off) * n[1]];
    const { u0, u1, v0, v1, z0, z1 } = x.box;
    return [{ wall: i, ring: ([[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as P2[]).map(at), zs: [z0, ...zs.filter((z) => z > z0 && z < z1), z1] }];
  }));
  /** 가구에서 벽 i까지의 가장 좁은 틈. 재지 않은 데에 그 벽의 가구가 있으면 bare에 넣는다 */
  const gapAt = (i: number, T: P2, bare?: Set<number>): number => {
    const { u, n, off } = all[i]!;
    const [dx, dy] = moved(i, T);
    const w = views.get(i)!;
    return boxes.reduce((m, x) => {
      const ring = x.ring.map((p): P2 => [dot(p, u) + dx, dot(p, n) - off + dy]);
      if (x.wall !== i && least(ring.map((p) => p[1])) > lift.get(i)! + 1000) return m;
      for (const z of x.zs) ring.forEach((p, k) => {
        const q = ring[(k + 1) % 4]!;
        for (const at of [p[0], ...w.rears(Math.min(p[0], q[0]), Math.max(p[0], q[0]), z)]) {
          const v = w.rear(at, z);
          // 재지 않은 데의 벽 곁에 가구가 있으면 거기에 걸리는지 모른다
          if (v === null) { if (p[1] < dy + TOUCHY) bare?.add(i); continue; }
          const y = Math.abs(q[0] - p[0]) < 1e-9 ? Math.min(p[1], q[1]) : p[1] + ((q[1] - p[1]) * (at - p[0])) / (q[0] - p[0]);
          m = Math.min(m, y - v);
        }
      });
      return m;
    }, Infinity);
  };
  const settle = (x: number): P2 => { let y = 0; for (let i = 0; i < 6; i++) { const g = gapAt(base, [x, y]); if (!Number.isFinite(g)) break; y -= g; if (Math.abs(g) < EPS) break; } return [x, y]; };
  /** 옆 벽 i에 딱 닿는 자리 */
  const touch = (i: number): number => {
    const per = 0 - Math.sin(way.get(i)!);
    let x = 0;
    for (let k = 0; k < ROUNDS; k++) { const g = gapAt(i, settle(x)); if (!Number.isFinite(g)) return NaN; x -= g / per; if (Math.abs(g) < 1e-8) break; }
    return x;
  };
  const [lk, rk] = [knots.find((k) => k.b === base), knots.find((k) => k.a === base)];
  const [x0, x1] = [lk ? touch(lk.a) : null, rk ? touch(rk.b) : null];
  if (x0 !== null && x1 !== null && x1 - x0 < -0.05) { room.short = { by: x0 - x1 }; return room; }
  const x = x0 === null ? x1! : x1 === null ? x0 : place === 'left' ? x0 : place === 'right' ? x1 : (x0 + x1) / 2;
  const T = settle(x);
  if (!T.every(Number.isFinite)) { room.bare = own.filter((i) => faces.get(i)!.known); return room; }
  const bare = new Set<number>();
  const over = own.map((i) => gapAt(i, T, bare));
  // 상판도 제 변의 끝까지 벽을 알아야 깎는다
  for (const i of own) for (const { slab, rim } of all[i]!.units) if (slab && rim && [rim.lo, rim.hi].some((u) => views.get(i)!.rear(u + moved(i, T)[0]) === null)) bare.add(i);
  if (bare.size) { room.bare = [...bare].filter((i) => faces.get(i)!.known); return room; }
  // 기준 벽과 두 옆 벽 밖의 벽(닫힌 방의 네째 벽)에 걸리면 놓을 데가 없다
  const bite = 0 - least(over);
  if (bite > 0.05) { room.short = { by: bite }; return room; }
  room.posed = new Map(own.map((i) => {
    const [dx, dy] = moved(i, T);
    const [l, r] = [knots.find((k) => k.b === i), knots.find((k) => k.a === i)];
    const held = (j: number): P2[] => all[j]!.units.flatMap((q): P2[] => (q.slab || q.guest ? [] : [[q.box.z0, q.box.z1]]));
    return [i, { walls: views.get(i)!, dx, dy, joined: [l ? held(l.a) : null, r ? held(r.b) : null], drop: rise.get(i)! - peak }];
  }));
  for (const i of own) {
    if (Math.abs(skew(i)) < 1e-4) continue;
    const { dx, dy } = room.posed.get(i)!;
    const back = all[i]!.units.filter((q) => !q.slab && !q.guest);
    const [p, q] = [back.reduce((m, b) => (b.box.u0 < m.box.u0 ? b : m)), back.reduce((m, b) => (b.box.u1 > m.box.u1 ? b : m))];
    const far = (u: number, v: number): number => v + dy - (views.get(i)!.rear(u + dx) ?? NaN);
    const [left, right] = [far(p.box.u0, p.box.v0), far(q.box.u1, q.box.v0)];
    if (Number.isFinite(left) && Number.isFinite(right)) room.behind.push({ wall: i, left, right });
  }
  return room;
}
