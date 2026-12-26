/**
 * 613차: 철물 구멍의 틀(순수 셈, DOM 없음) — 경첩의 컵과 나사 구멍, 레일의 구멍 한 줄처럼 함께 뚫는 구멍 묶음을 본보기로 기억해 두고, 모든 부품에서 같은 묶음과 빠지거나 어긋난 묶음을 찾는다. 글은 app/setjob.ts, 화면은 app/setsview.ts, 기억은 app/setstore.ts다. 길이는 모두 mm이다.
 *
 * - 좌표: 부품은 도면대로 놓고(긴 쪽이 가로, 앞면이 보는 쪽) x는 왼쪽 끝에서, y는 아래 끝에서, h는 앞면에서 바깥으로다(뒷면은 −두께). 면마다 그 면을 밖에서 본 것으로 읽는다
 * - 틀의 좌표: u는 기준 변에서 안쪽으로 잰 거리, v는 그 변을 따라 첫 구멍에서 잰 거리다. 그래서 돌리거나 뒤집어 놓은 부품에서도 같은 틀이고, 가장자리에서의 거리가 틀에 들어 있다. 기준 변이 없는 틀은 u도 첫 구멍에서 잰다
 * - 거울 모양은 같은 틀로 본다. 좌우가 있는 틀(hand)이면 바뀐 것으로 가른다
 * - 찾는 법: 크기와 깊이가 같은 구멍 하나를 맞춰 보고, 나머지 구멍이 놓일 자리마다 가장 가까운 구멍을 본다(REACH까지). 온전한 것부터 가져가고, 한 구멍은 한 묶음에만 든다. 늘어선 틀(pitch)은 개수가 달라도 되고 사이의 빈 자리만 빠진 것으로 본다
 * - 묶음으로 볼 만큼 맞지 않는 구멍은 짐작하지 않고 어느 틀에도 들지 않는다고 남긴다
 * - 짝: 문의 컵과 옆판의 받침처럼 두 부품에 걸친 틀은 모형에 놓인 자리에서 상대의 구멍이 있을 데를 보고, 없으면 변을 따라 떨어진 같은 묶음을 찾는다
 * - 614차: 겹침이 다른 경첩처럼 제 구멍은 같고 짝의 자리만 다른 틀들은 부품 하나로는 가를 수 없다. 놓인 자리마다 짝이 가장 잘 맞는 틀로 본다(Found.as). 어느 것도 맞지 않으면 가장 덜 벗어난 틀, 짝이 아예 없으면 먼저 적은 틀이다
 * - 일의 양: 부품 종류마다 구멍의 수 × 틀의 구멍의 수, 짝은 놓인 묶음의 수 × 상대 구멍의 수(가까운 칸의 것만)
 */
import type { V3 } from './remesh';

export interface SetHole {
  d: number;
  /** 깊이. 뚫렸으면 null */
  depth: number | null;
  u: number;
  v: number;
}
export interface SetSide {
  holes: SetHole[];
  /** u는 변에서 잰 것이다 */
  edge: boolean;
}
export interface HoleSet {
  id: string;
  name: string;
  side: SetSide;
  /** 왼쪽과 오른쪽이 따로 있다: 거울 모양은 바뀐 것이다 */
  hand: boolean;
  /** 같은 간격으로 늘어선 것(개수는 달라도 된다)이면 그 간격 */
  pitch?: number;
  /** 다른 부품에 있는 짝: 그 좌표의 첫 점과 u · v의 쪽(이 틀의 u · v · 면의 바깥으로) */
  mate?: { side: SetSide; o: V3; u: V3; v: V3 };
  /** 이 구멍에 다는 철물의 종류(app/goods.ts의 지문) */
  goods?: string;
}
/** 구멍 하나. face: 0 앞 · 1 뒤 · 2 왼쪽 · 3 오른쪽 · 4 아래 · 5 위. p: 입구의 가운데 */
export interface Drill {
  face: Face;
  p: V3;
  d: number;
  depth: number | null;
}
export type Face = 0 | 1 | 2 | 3 | 4 | 5;
export interface Board {
  row: number;
  size: readonly [number, number, number];
  drills: readonly Drill[];
}
/** 그 묶음이 놓인 틀: 틀의 (u, v)는 o + u·U + v·V */
export interface Frame {
  o: V3;
  u: V3;
  v: V3;
  n: V3;
  mirror: boolean;
}
/** 틀의 구멍 하나와 견준 것 */
export interface Spot {
  /** drills의 몇째. 없으면 -1 */
  at: number;
  /** 있어야 할 자리에서 벗어난 거리(u · v). 맞으면 없다 */
  by?: [u: number, v: number];
  /** 다른 지름 · 다른 깊이(지금의 것. 깊이의 null은 뚫림) */
  d?: number;
  depth?: { now: number | null };
  /** 있어야 할 자리(부품의 좌표) */
  p: V3;
}
export interface Found {
  /** 틀의 차례와, 그 짝 쪽인가 */
  set: number;
  mate: boolean;
  row: number;
  face: Face;
  spots: Spot[];
  /** 기준 변에서의 거리가 틀과 다른 만큼 */
  edge: number;
  /** 좌우가 있는 틀인데 거울 모양이다 */
  flipped: boolean;
  /** 똑같이 맞는 놓는 법들(첫째가 고른 것) */
  frames: Frame[];
  /** 614차: 구멍이 같은 틀이 여럿이라 놓인 판(pieces의 몇째)마다 짝을 보고 정한 틀. 모두 같으면 set이 그것이다(pairSets가 채운다) */
  as?: Map<number, number>;
}
/** 614차: 그 놓인 판에서는 어느 틀인가 */
export const setAt = (f: Pick<Found, 'set' | 'as'>, piece: number): number => f.as?.get(piece) ?? f.set;
/** 614차: 그 묶음이 놓인 판마다 갈린 틀들(갈리지 않았으면 하나) */
export const setsIn = (f: Pick<Found, 'set' | 'as'>): number[] => (f.as ? [...new Set(f.as.values())].sort((a, b) => a - b) : [f.set]);

/** 같은 자리 · 같은 지름 · 같은 깊이로 볼 차이(mm)와, 있어야 할 자리에서 이만큼 떨어진 것까지를 그 구멍으로 본다. 화면에 적는다 */
export const [NEAR, SAME, REACH] = [0.15, 0.1001, 8];
/** 온전하지 않은 묶음이 기준 변에서 이만큼 넘게 벗어났으면 우연으로 본다 */
const EDGE = 12;
/** 짝이 있어야 할 자리에서 변을 따라 이만큼까지 찾고, 다른 두 쪽으로는 이만큼까지 */
export const [ALONG, ASIDE] = [150, 20];

const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: readonly number[], b: readonly number[]): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const add = (a: readonly number[], b: readonly number[], k = 1): V3 => [a[0]! + k * b[0]!, a[1]! + k * b[1]!, a[2]! + k * b[2]!];
const middle = (l: readonly V3[]): V3 => l.reduce<V3>((m, p) => add(m, p, 1 / l.length), [0, 0, 0]);
/** 틀의 자리 → 부품의 좌표 */
export const place = (f: Frame, u: number, v: number): V3 => add(add(f.o, f.u, u), f.v, v);

export const NORMALS: readonly V3[] = [[0, 0, 1], [0, 0, -1], [-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0]];
const other = (f: Face): Face => (f ^ 1) as Face;
/** 그 면에서 보이는 구멍들(뚫린 것은 두 면에서). at: 그 면의 입구 */
export function onFace(b: Board, face: Face): { i: number; p: V3; d: number; depth: number | null }[] {
  const n = NORMALS[face]!;
  const full = b.size[n[0] ? 0 : n[1] ? 1 : 2];
  return b.drills.flatMap((x, i) => (x.face === face ? [{ i, p: x.p, d: x.d, depth: x.depth }] : x.depth === null && x.face === other(face) ? [{ i, p: add(x.p, n, full), d: x.d, depth: null }] : []));
}
/** 면의 네 변마다의 좌표: u는 그 변에서 안쪽으로 */
export function framesOn(size: Board['size'], face: Face): Frame[] {
  const n = NORMALS[face]!;
  const [lo, hi]: [V3, V3] = [[0, 0, -size[2]], [size[0], size[1], 0]];
  const at = n.map((x, c) => (x > 0 ? hi[c]! : x < 0 ? lo[c]! : 0)) as V3;
  return [0, 1, 2].flatMap((c) => (n[c] ? [] : [1, -1].map((s): Frame => {
    const u: V3 = [0, 0, 0];
    u[c] = s;
    const o = [...at] as V3;
    o[c] = s > 0 ? lo[c]! : hi[c]!;
    return { o, u, v: cross(n, u), n, mirror: false };
  })));
}
const flat = (f: Frame, p: V3): [u: number, v: number] => { const d = add(p, f.o, -1); return [dot(d, f.u), dot(d, f.v)]; };
const mirrored = (f: Frame): Frame => ({ ...f, v: f.v.map((x) => -x) as V3, mirror: !f.mirror });
const moved = (f: Frame, u: number, v: number): Frame => ({ ...f, o: place(f, u, v) });

const alike = (a: Pick<SetHole, 'd' | 'depth'>, b: Pick<SetHole, 'd' | 'depth'>): boolean => Math.abs(a.d - b.d) <= SAME && deep(a.depth, b.depth);
const deep = (a: number | null, b: number | null): boolean => (a === null || b === null ? a === b : Math.abs(a - b) <= SAME);
/** 다른 날로 뚫은 같은 구멍일 수 있나 */
const kin = (a: number, b: number): boolean => Math.abs(a - b) <= Math.max(2, 0.35 * Math.max(a, b));

// ───────────────────────── 본보기에서 틀로 ─────────────────────────

const tidy = (v: number): number => Math.round(1000 * v) / 1000 + 0;
/** 고른 구멍들 → 틀의 한쪽. 가장 굵은 구멍이 첫째이고, 그것에 가장 가까운 변이 기준이다. edge: 몇째 변을 기준으로(없으면 가장 가까운 변) */
export function sideOf(b: Board, face: Face, picked: readonly number[], edge?: number): { side: SetSide; frame: Frame } | null {
  const own = onFace(b, face).filter((x) => picked.includes(x.i));
  if (!own.length) return null;
  const all = framesOn(b.size, face);
  const lead = own.reduce((a, x) => (x.d > a.d + SAME ? x : a));
  const base = all[edge ?? all.reduce((m, f, k) => (flat(f, lead.p)[0] < flat(all[m]!, lead.p)[0] - NEAR ? k : m), 0)]!;
  const line = own.map((x) => ({ x, at: flat(base, x.p) })).sort((p, q) => q.x.d - p.x.d || p.at[1] - q.at[1] || p.at[0] - q.at[0]);
  // 지름이 0.1 mm 안에서 다른 것은 같은 것이다: 늘어놓은 차례로 첫째를 정한다
  const top = line.filter((y) => line[0]!.x.d - y.x.d <= SAME).sort((p, q) => p.at[1] - q.at[1] || p.at[0] - q.at[0]);
  const rest = line.filter((y) => !top.includes(y));
  const v0 = top[0]!.at[1];
  return { side: { edge: true, holes: [...top, ...rest].map(({ x, at }) => ({ d: tidy(x.d), depth: x.depth === null ? null : tidy(x.depth), u: tidy(at[0]), v: tidy(at[1] - v0) })) }, frame: moved(base, 0, v0) };
}
/** 614차: 두 틀의 한쪽이 같은 구멍인가: b의 좌표를 a의 좌표로 옮기는 법들과, b의 구멍마다 a의 몇째인가. 찾는 셈은 거울 모양도 같은 틀로 보므로(좌우가 있는 틀만 빼고) 여기서도 그렇다 */
export function sameSide(a: SetSide, b: SetSide, hand = false): { du: number; dv: number; s: 1 | -1; to: number[] }[] {
  if (a.edge !== b.edge || a.holes.length !== b.holes.length) return [];
  const [t] = b.holes as [SetHole];
  return ([1, -1] as const).flatMap((s) => (s < 0 && hand ? [] : a.holes.flatMap((x) => {
    const [du, dv] = [a.edge ? 0 : x.u - t.u, x.v - s * t.v];
    const to = b.holes.map((y) => a.holes.findIndex((z) => alike(y, z) && Math.hypot(y.u + du - z.u, s * y.v + dv - z.v) <= NEAR));
    return to.includes(-1) || new Set(to).size < to.length ? [] : [{ du, dv, s, to }];
  })));
}
/** 크기가 같은 셋 넘는 구멍이 한 줄에 같은 간격으로 늘어섰으면 그 간격 */
export function pitchOf({ holes }: SetSide): number | null {
  if (holes.length < 3 || holes.some((x) => !alike(x, holes[0]!) || Math.abs(x.u - holes[0]!.u) > NEAR)) return null;
  const v = holes.map((x) => x.v).sort((a, b) => a - b);
  const step = (v[v.length - 1]! - v[0]!) / (v.length - 1);
  return step > NEAR && v.every((x, k) => Math.abs(x - v[0]! - k * step) <= NEAR) ? tidy(step) : null;
}
/** 본보기로 권할 묶음들: 한 면에서 가까이 모인 것과, 한 변에서 같은 거리에 놓인 크기가 같은 것. 구멍이 하나뿐인 것도 */
export function clusters(b: Board, face: Face): number[][] {
  const own = onFace(b, face);
  const out = new Map<string, number[]>();
  const put = (l: readonly { i: number }[]): void => { const key = l.map((x) => x.i).sort((a, c) => a - c); if (l.length) out.set(key.join(), key); };
  // 가까이 모인 것: 이어진 것끼리(60 mm)
  const group = (l: readonly (typeof own)[number][], near: (a: V3, c: V3) => boolean): void => {
    const left = new Set(l);
    for (const seed of l) {
      if (!left.delete(seed)) continue;
      const got = [seed];
      for (const x of got) for (const y of left) if (near(x.p, y.p)) { left.delete(y); got.push(y); }
      put(got);
    }
  };
  group(own, (a, c) => Math.hypot(...add(a, c, -1)) <= 60);
  for (const f of framesOn(b.size, face)) {
    const by = new Map<string, typeof own>();
    for (const x of own) { const key = `${x.d.toFixed(1)} ${x.depth?.toFixed(1)} ${flat(f, x.p)[0].toFixed(1)}`; by.set(key, [...(by.get(key) ?? []), x]); }
    for (const l of by.values()) if (l.length > 1) put(l);
  }
  // 가까이 모인 것이 먼저, 하나뿐인 것은 끝에
  return [...out.values()].sort((a, c) => Number(a.length < 2) - Number(c.length < 2));
}

// ───────────────────────── 부품 하나에서 찾기 ─────────────────────────

/** 견줄 틀 한쪽 */
interface Want {
  set: number;
  mate: boolean;
  side: SetSide;
  hand: boolean;
  pitch?: number;
  /** 그 구멍의 크기가 이 틀에만 있다: 하나만 남아도 이 틀의 것이다 */
  only: boolean[];
}
export function wantsOf(sets: readonly HoleSet[]): Want[] {
  const all = sets.flatMap((s, set) => [{ set, mate: false, side: s.side, hand: s.hand, ...(s.pitch ? { pitch: s.pitch } : {}) }, ...(s.mate ? [{ set, mate: true, side: s.mate.side, hand: false }] : [])]);
  // 614차: 구멍이 모두 같은 틀은 다른 틀로 보지 않는다: 컵이 같은 경첩을 둘 적어 두어도 컵만 남은 것을 안다
  const twin = (a: (typeof all)[number], b: (typeof all)[number]): boolean => a.mate === b.mate && a.hand === b.hand && !a.pitch === !b.pitch && sameSide(a.side, b.side, a.hand).length > 0;
  return all.map((w) => ({ ...w, only: w.side.holes.map((x) => !all.some((y) => y !== w && y.side.holes.some((z) => alike(x, z)) && !twin(w, y))) }));
}
interface Fit {
  want: Want;
  face: Face;
  frame: Frame;
  spots: Spot[];
  edge: number;
  flipped: boolean;
  rank: number[];
}
type Seen = ReturnType<typeof onFace>[number] & { u: number; v: number };
/** 평면에서 가까운 것을 찾는 칸 */
function gridOf(l: readonly Seen[]): (u: number, v: number, within: number, on: (x: Seen) => boolean) => Seen | null {
  const cells = new Map<string, Seen[]>();
  // 이웃 칸은 칸의 번호에서 센다: 자리에 칸의 크기를 더하면 23.999…가 32로 반올림되어 바로 옆 칸을 건너뛴다(615차)
  const key = (u: number, v: number, i = 0, j = 0): string => `${Math.floor(u / REACH) + i} ${Math.floor(v / REACH) + j}`;
  for (const x of l) { const k = key(x.u, x.v); const c = cells.get(k); if (c) c.push(x); else cells.set(k, [x]); }
  return (u, v, within, on) => {
    let best: Seen | null = null, near = within;
    for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) for (const x of cells.get(key(u, v, i, j)) ?? []) {
      const d = Math.hypot(x.u - u, x.v - v);
      if (d <= near && on(x)) [best, near] = [x, d];
    }
    return best;
  };
}
const less = (a: readonly number[], b: readonly number[]): number => { for (let i = 0; i < a.length; i++) if (Math.abs(a[i]! - b[i]!) > 1e-6) return a[i]! - b[i]!; return 0; };

/** 놓인 틀 하나를 견준다. targets: 있어야 할 자리들. null이면 묶음으로 보기에 모자라다 */
function judge(want: Want, face: Face, frame: Frame, near: ReturnType<typeof gridOf>, free: (i: number) => boolean, off: readonly [number, number], holes: readonly SetHole[], run: boolean): Fit | null {
  const used = new Set<number>();
  const hit: (Seen | null)[] = holes.map(() => null);
  for (const within of [NEAR, REACH]) holes.forEach((t, j) => {
    if (hit[j]) return;
    const x = near(t.u + off[0], t.v + off[1], within, (y) => free(y.i) && !used.has(y.i) && kin(y.d, t.d));
    if (x) { hit[j] = x; used.add(x.i); }
  });
  let [good, there, miss, far, odd] = [0, 0, 0, 0, 0];
  const spots = holes.map((t, j): Spot => {
    const x = hit[j];
    const [u, v] = [t.u + off[0], t.v + off[1]];
    const p = place(frame, u, v);
    if (!x) { miss++; return { at: -1, p }; }
    there++;
    const by: [number, number] = [x.u - u, x.v - v];
    const apart = Math.hypot(...by) > NEAR;
    const spec = alike(x, t);
    if (!apart && spec) good++;
    if (apart) far += Math.hypot(...by);
    if (!spec) odd++;
    return { at: x.i, p, ...(apart ? { by } : {}), ...(Math.abs(x.d - t.d) > SAME ? { d: x.d } : {}), ...(deep(x.depth, t.depth) ? {} : { depth: { now: x.depth } }) };
  });
  const n = holes.length;
  const edge = want.side.edge ? off[0] : 0;
  const level = Math.abs(edge) <= NEAR;
  const whole = good === n;
  const lone = good === 1 && there === 1 && level && want.side.edge && hit.some((x, j) => x && want.only[run ? 0 : j]!);
  // 하나뿐인 틀은 견줄 자리가 변에서의 거리뿐이다: 변에서 재지 않는 틀이면 크기가 그 틀에만 있어야 한다
  const enough = run ? good >= 3 : n === 1 ? good === 1 && (want.side.edge ? Math.abs(edge) <= EDGE : want.only[0]!) : good >= 2 ? 2 * there >= n : lone || (n === 2 && good === 1 && there === 2);
  // 온전하지 않은데 변에서도 멀면 우연히 맞은 것이다
  if (!enough || (!whole && Math.abs(edge) > EDGE)) return null;
  // 둘뿐인 틀이 변에서 다른 거리에서 맞았으면, 같은 간격으로 더 이어진 줄의 두 구멍이 아닌지 본다
  if (n === 2 && !level && alike(holes[0]!, holes[1]!)) {
    const [a, b] = holes as [SetHole, SetHole];
    // 줄에서 하나가 빠졌거나 어긋났어도 그다음 것까지 보면 줄인 것을 안다
    const at = (k: number): [number, number] => [a.u + k * (b.u - a.u) + off[0], a.v + k * (b.v - a.v) + off[1]];
    const next = [-1, 2].some((k) => near(...at(k), REACH, (y) => kin(y.d, a.d)));
    const after = [-2, 3].some((k) => near(...at(k), NEAR, (y) => alike(y, a)));
    if (next || after) return null;
  }
  const flipped = want.hand && frame.mirror;
  const kind = run ? (good >= 4 ? 1 : 3) : lone && n > 1 ? 7 : whole ? (level && !flipped ? (n > 2 ? 0 : 2) : n > 2 ? 4 : 5) : 6;
  return { want, face, frame: moved(frame, off[0], off[1]), spots, edge: level ? 0 : edge, flipped, rank: [kind, miss + odd, -there, Math.round(100 * far), Number(flipped), Math.abs(level ? 0 : edge), want.set, Number(want.mate), Number(frame.mirror)] };
}

/** 부품 한 종류에서 찾은 묶음들과, 어느 틀에도 들지 않은 구멍들(drills의 몇째) */
export function findSets(b: Board, wants: readonly Want[]): { found: Found[]; left: number[] } {
  const taken = new Set<number>();
  const free = (i: number): boolean => !taken.has(i);
  /** 맞춰 볼 것마다: 지금 비어 있는 구멍으로 다시 견주는 법 */
  const tries: { fit: Fit; again: () => Fit | null }[] = [];
  const push = (again: () => Fit | null): void => { const fit = again(); if (fit) tries.push({ fit, again }); };
  for (const face of [0, 1, 2, 3, 4, 5] as const) {
    const own = onFace(b, face);
    if (!own.length) continue;
    for (const base of framesOn(b.size, face)) for (const mirror of [false, true]) {
      const frame = mirror ? mirrored(base) : base;
      const seen: Seen[] = own.map((x) => { const [u, v] = flat(frame, x.p); return { ...x, u, v }; });
      let near: ReturnType<typeof gridOf> | null = null;
      for (const want of wants) {
        const { holes, edge } = want.side;
        // 모두 뚫린 틀은 한 면에서만 본다
        if (face % 2 === 1 && holes.every((x) => x.depth === null)) continue;
        if (want.pitch) {
          if (!mirror) for (const run of runsOn(seen, want)) push(() => judge(want, face, frame, (near ??= gridOf(seen)), free, [run.off, 0], run.at.map((v) => ({ ...holes[0]!, v })), true));
          continue;
        }
        // 크기가 맞는 구멍 하나마다 틀을 대어 본다. 같은 자리를 두 번 보지 않는다
        const offs = new Map<string, { off: [number, number]; n: number }>();
        for (const t of holes) for (const x of seen) if (alike(x, t)) {
          const off: [number, number] = [x.u - t.u, x.v - t.v];
          const key = off.map((v) => Math.round(v / NEAR)).join(' ');
          const had = offs.get(key);
          if (had) had.n++;
          else offs.set(key, { off, n: 1 });
        }
        for (const { off, n } of offs.values()) if (n > 1 || holes.length < 3 || want.only.some(Boolean)) push(() => judge(want, face, frame, (near ??= gridOf(seen)), free, edge && Math.abs(off[0]) <= NEAR ? [0, off[1]] : off, holes, false));
      }
    }
  }
  tries.sort((x, y) => less(x.fit.rank, y.fit.rank));
  const found: Found[] = [];
  for (let k = 0; k < tries.length; k++) {
    const x = tries[k]!;
    if (x.fit.spots.some((s) => s.at >= 0 && taken.has(s.at))) {
      const fit = x.again();
      if (!fit) continue;
      // 빈 구멍만으로 다시 견준 것은 제 차례에
      let [a, z] = [k + 1, tries.length];
      while (a < z) { const m = (a + z) >> 1; if (less(tries[m]!.fit.rank, fit.rank) <= 0) a = m + 1; else z = m; }
      tries.splice(a, 0, { fit, again: x.again });
      continue;
    }
    const { want, face, spots, edge, flipped, rank } = x.fit;
    const key = spots.map((s) => s.at).sort((p, q) => p - q).join();
    const same = tries.slice(k + 1).filter(({ fit: f }) => f.want === want && f.face === face && less(f.rank.slice(0, 6), rank.slice(0, 6)) === 0 && f.spots.map((s) => s.at).sort((p, q) => p - q).join() === key);
    for (const s of spots) if (s.at >= 0) taken.add(s.at);
    found.push({ set: want.set, mate: want.mate, row: b.row, face, spots, edge, flipped, frames: [x.fit.frame, ...same.map((y) => y.fit.frame)] });
  }
  return { found, left: b.drills.flatMap((_, i) => (taken.has(i) ? [] : [i])) };
}
/** 한 줄로 늘어선 것들: 기준 변에서의 어긋남과, 있어야 할 자리들(빠진 사이까지) */
function runsOn(seen: readonly Seen[], { side, pitch }: Want): { off: number; at: number[] }[] {
  const [t] = side.holes as [SetHole];
  const step = pitch!;
  const lines = new Map<number, Seen[]>();
  const own = seen.filter((x) => alike(x, t) && (!side.edge || Math.abs(x.u - t.u) <= EDGE)).sort((a, b) => a.u - b.u);
  let from = -Infinity;
  for (const x of own) { if (x.u - from > NEAR) from = x.u; lines.set(from, [...(lines.get(from) ?? []), x]); }
  const out: { off: number; at: number[] }[] = [];
  for (const line of lines.values()) {
    const left = new Set(line.sort((a, b) => a.v - b.v));
    for (const seed of line) {
      if (!left.has(seed)) continue;
      const by = (x: Seen): number => (x.v - seed.v) / step;
      const fit = [...left].filter((x) => Math.abs(by(x) - Math.round(by(x))) * step <= NEAR);
      if (fit.length < 3) continue;
      const u = fit.reduce((s, x) => s + x.u, 0) / fit.length;
      let run: number[] = [];
      const close = (): void => { if (run.length > 2) out.push({ off: Math.abs(u - t.u) <= NEAR ? 0 : u - t.u, at: Array.from({ length: run[run.length - 1]! - run[0]! + 1 }, (_, k) => seed.v + (run[0]! + k) * step) }); run = []; };
      for (const x of fit) {
        left.delete(x);
        const k = Math.round(by(x));
        // 한 칸이 빈 것은 빠진 것이고, 두 칸 넘게 비면 따로 뚫은 줄이다
        if (run.length && k - run[run.length - 1]! > 2) close();
        run.push(k);
      }
      close();
    }
  }
  // 끝의 구멍이 살짝 어긋난 것도 줄에 든다
  const by = Math.min(REACH, step / 3);
  const near = (off: number, v: number): boolean => seen.some((x) => kin(x.d, t.d) && Math.hypot(x.u - t.u - off, x.v - v) <= by);
  for (const { off, at } of out) for (const s of [-1, 1]) { const v = (s < 0 ? at[0]! : at[at.length - 1]!) + s * step; if (near(off, v)) at[s < 0 ? 'unshift' : 'push'](v); }
  return out;
}

// ───────────────────────── 놓인 자리에서 짝 ─────────────────────────

/** 놓인 판 하나의 자세: 부품의 좌표(x · y · h) → 모형의 좌표(mm) */
export interface Pose {
  o: V3;
  x: V3;
  y: V3;
  h: V3;
}
export interface Piece {
  board: Board;
  nth: number;
  pose: Pose;
}
export const stand = (q: Pose, p: V3): V3 => add(add(add(q.o, q.x, p[0]), q.y, p[1]), q.h, p[2]);
const aim = (q: Pose, d: V3): V3 => add(add(add([0, 0, 0], q.x, d[0]), q.y, d[1]), q.h, d[2]);
/** 짝을 본 것 하나. a: 틀이 든 부품, b: 상대 부품(pieces의 몇째) */
export interface Pair {
  set: number;
  /** found의 몇째 묶음인가와 놓인 판 */
  a?: { found: number; piece: number };
  b?: { found?: number; piece: number };
  /** 상대의 구멍마다: 있나, 벗어난 거리(변을 따라 · 변에서 안쪽으로 · 면에서 바깥으로), 다른 크기 */
  spots: { by?: V3; miss?: true; d?: number; depth?: { now: number | null }; p: V3 }[];
  /** 상대의 묶음이 통째로 벗어난 거리 */
  by?: V3;
  /** 표시할 자리(모형의 좌표) */
  at: V3;
  /** 614차: 짝이 없어, 구멍이 같은 틀들 가운데 어느 것인지 정하지 못한 것(set까지) */
  or?: number[];
}
/** 틀마다의 짝. found: 부품 종류마다 찾은 묶음들. 614차: 구멍이 같은 틀이 여럿이면 그 묶음이 어느 틀인지도 여기서 정해 found에 적는다 */
export function* pairSets(sets: readonly HoleSet[], pieces: readonly Piece[], found: readonly Found[]): Generator<void, Pair[]> {
  const cells = new Map<string, { piece: number; i: number; p: V3; n: V3 }[]>();
  const size = 2 * REACH;
  const key = (p: V3, by: V3 = [0, 0, 0]): string => p.map((v, k) => Math.floor(v / size) + by[k]!).join();
  pieces.forEach(({ board, pose }, piece) => ([0, 1, 2, 3, 4, 5] as const).forEach((face) => {
    const n = aim(pose, NORMALS[face]!);
    for (const x of onFace(board, face)) { const p = stand(pose, x.p); const k = key(p); const l = cells.get(k); const one = { piece, i: x.i, p, n }; if (l) l.push(one); else cells.set(k, [one]); }
  }));
  yield;
  const byRow = new Map<number, number[]>();
  found.forEach((f, k) => byRow.set(f.row, [...(byRow.get(f.row) ?? []), k]));
  const out: Pair[] = [];
  /** 구멍이 같아 부품 하나로는 가를 수 없는 틀들: 틀마다 [틀, 그 틀의 좌표를 이 틀의 좌표로 옮기는 법들] */
  const twins = (side: (s: HoleSet) => SetSide | undefined, plain: boolean): (readonly [number, ReturnType<typeof sameSide>])[][] => sets.map((a, i) => sets.flatMap((b, k) => {
    const [x, y] = [side(a), side(b)];
    if (!x || !y || (k !== i && !plain && (a.hand !== b.hand || !a.pitch !== !b.pitch))) return [];
    const ways = k === i ? [{ du: 0, dv: 0, s: 1 as const, to: x.holes.map((_, j) => j) }] : sameSide(x, y, !plain && a.hand);
    return ways.length ? [[k, ways] as const] : [];
  }));
  const [mains, mates] = [twins((s) => s.side, false), twins((s) => s.mate?.side, true)];
  /** 제 구멍이나 짝의 구멍이 같아 함께 볼 틀들 */
  const groups: number[][] = [];
  const met = new Set<number>();
  sets.forEach((_, seed) => {
    if (met.has(seed)) return;
    const own = [seed];
    met.add(seed);
    for (const i of own) for (const [k] of [...mains[i]!, ...mates[i]!]) if (!met.has(k)) { met.add(k); own.push(k); }
    if (own.some((k) => sets[k]!.mate)) groups.push(own.sort((x, y) => x - y));
  });
  /** 정한 틀: 묶음 → 놓인 판 → 틀 */
  const settled = new Map<number, Map<number, number>>();
  const settle = (at: { found?: number; piece: number }, set: number): void => { if (at.found === undefined) return; const m = settled.get(at.found) ?? new Map<number, number>(); settled.set(at.found, m.set(at.piece, set)); };
  type Turned = { o: V3; u: V3; v: V3; n: V3 };
  for (const group of groups) {
    const asks: { a: NonNullable<Pair['a']>; at: V3; set: number; ways: { set: number; mate: NonNullable<HoleSet['mate']>; f: Turned }[] }[] = [];
    const rest = new Map<string, { found: number; piece: number; set: number; o: V3; p: V3 }>();
    pieces.forEach(({ board, pose }, piece) => {
      for (const k of byRow.get(board.row) ?? []) {
        const f = found[k]!;
        if (!group.includes(f.set)) continue;
        if (f.mate) { rest.set(`${k} ${piece}`, { found: k, piece, set: f.set, o: stand(pose, middle(f.spots.map((x) => x.p))), p: stand(pose, f.spots[0]!.p) }); continue; }
        const ways = mains[f.set]!.flatMap(([set, l]) => {
          const { mate } = sets[set]!;
          return mate ? f.frames.flatMap((q) => l.map(({ du, dv, s }) => ({ set, mate, f: { o: stand(pose, place(q, du, dv)), u: aim(pose, q.u), v: aim(pose, q.v.map((x) => s * x) as V3), n: aim(pose, q.n) } }))) : [];
        });
        if (ways.length) asks.push({ a: { found: k, piece }, at: stand(pose, f.frames[0]!.o), set: f.set, ways });
      }
    });
    yield;
    /** 상대가 있어야 할 자리: 틀의 좌표로 적은 것을 모형으로 */
    const world = (f: Turned, [u, v, n]: V3): V3 => add(add(add([0, 0, 0], f.u, u), f.v, v), f.n, n);
    /** 그 묶음이 이 틀의 짝일 수 있나 */
    const fits = (set: number, x: { set: number }): boolean => mates[set]!.some(([k]) => k === x.set);
    const late: typeof asks = [];
    for (const [no, ask] of asks.entries()) {
      const bests = new Map<number, { rank: number[]; pair: Pair }>();
      for (const { set, mate, f } of ask.ways) {
        const [o, u, v] = [add(f.o, world(f, mate.o)), world(f, mate.u), world(f, mate.v)];
        const want = mate.side.holes.map((t) => add(add(o, u, t.u), v, t.v));
        // 상대의 면이 보는 쪽: 거울이면 뒤집힌다
        const near = new Map<number, ({ x: { i: number; p: V3 }; d: number } | null)[]>();
        want.forEach((p, j) => {
          for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) for (const c of [-1, 0, 1]) for (const x of cells.get(key(p, [a, b, c])) ?? []) {
            if (x.piece === ask.a.piece || Math.abs(dot(x.n, u)) > 0.02 || Math.abs(dot(x.n, v)) > 0.02) continue;
            const d = Math.hypot(...add(x.p, p, -1));
            if (d > REACH || !kin(pieces[x.piece]!.board.drills[x.i]!.d, mate.side.holes[j]!.d)) continue;
            const l = near.get(x.piece) ?? want.map(() => null);
            near.set(x.piece, l);
            if (!l[j] || d < l[j]!.d) l[j] = { x, d };
          }
        });
        for (const [piece, l] of near) {
          const { drills } = pieces[piece]!.board;
          const used = new Set<number>();
          const spots = l.map((x, j): Pair['spots'][number] => {
            if (!x || used.has(x.x.i)) return { miss: true, p: want[j]! };
            used.add(x.x.i);
            const e = add(x.x.p, want[j]!, -1);
            const by: V3 = [dot(e, f.v), dot(e, f.u), dot(e, f.n)];
            const [now, t] = [drills[x.x.i]!, mate.side.holes[j]!];
            return { p: want[j]!, ...(Math.hypot(...by) > NEAR ? { by } : {}), ...(Math.abs(now.d - t.d) > SAME ? { d: now.d } : {}), ...(deep(now.depth, t.depth) ? {} : { depth: { now: now.depth } }) };
          });
          const there = spots.filter((x) => !x.miss);
          if (2 * there.length < spots.length) continue;
          // 모두 같은 만큼 벗어났으면 묶음이 통째로 벗어난 것이다
          const [one] = there as [Pair['spots'][number]];
          const together = there.length > 1 && !!one.by && there.every((x) => x.by && Math.hypot(...add(x.by, one.by!, -1)) <= NEAR);
          const pair: Pair = { set, a: ask.a, b: { piece }, spots: together ? spots.map(({ by: _, ...x }) => x) : spots, ...(together ? { by: one.by! } : {}), at: ask.at };
          const rank = [spots.length - there.length, there.filter((x) => x.d !== undefined || x.depth).length, there.reduce((n, x) => n + (x.by ? Math.hypot(...x.by) : 0), 0)];
          const had = bests.get(set);
          if (!had || less(rank, had.rank) < 0) bests.set(set, { rank, pair });
        }
      }
      let best: { rank: number[]; pair: Pair } | null = null;
      for (const [set, x] of bests) {
        const { pair } = x;
        // 한 구멍만 우연히 겹친 것이 아니라 온전한 묶음이 통째로 벗어난 것일 수 있다(간격만큼 벗어난 받침)
        const there = pair.spots.filter((y) => !y.miss);
        if (x.rank[0] && [...rest.values()].some((y) => y.piece === pair.b!.piece && fits(set, y) && found[y.found]!.spots.filter((z) => z.at >= 0).length > there.length && found[y.found]!.spots.some((z) => z.at >= 0 && there.some((w) => Math.hypot(...add(stand(pieces[y.piece]!.pose, z.p), w.p, -1)) <= NEAR + (w.by ? Math.hypot(...w.by) : 0))))) continue;
        if (!best || less(x.rank, best.rank) < 0) best = x;
      }
      if (best) {
        const { pair } = best;
        for (const [k, x] of rest) if (x.piece === pair.b!.piece && fits(pair.set, x) && pair.spots.some((y) => !y.miss && Math.hypot(...add(x.p, y.p, -1)) <= REACH + NEAR + (pair.by ? Math.hypot(...pair.by) : 0))) { pair.b!.found = x.found; rest.delete(k); break; }
        settle(ask.a, pair.set);
        settle(pair.b!, pair.set);
        out.push(pair);
      } else late.push(ask);
      if (no % 64 === 63) yield;
    }
    // 가까이에 없으면 변을 따라 떨어진 같은 묶음: 가까운 것부터 하나씩
    const far = late.flatMap((ask) => [...rest].flatMap(([k, x]) => ask.ways.flatMap(({ set, mate, f }) => {
      if (!fits(set, x)) return [];
      // 묶음의 가운데끼리: 받침처럼 앞뒤가 같은 묶음은 어느 구멍이 첫째인지 알 수 없다
      const [o, u, v] = [add(f.o, world(f, mate.o)), world(f, mate.u), world(f, mate.v)];
      const e = add(x.o, middle(mate.side.holes.map((t) => add(add(o, u, t.u), v, t.v))), -1);
      const by: V3 = [dot(e, f.v), dot(e, f.u), dot(e, f.n)];
      return [{ ask, k, x, set, by, d: Math.hypot(...by) }];
    }))).filter(({ by, x, ask }) => x.piece !== ask.a.piece && Math.abs(by[0]) <= ALONG && Math.abs(by[1]) <= ASIDE && Math.abs(by[2]) <= ASIDE).sort((p, q) => p.d - q.d);
    const done = new Set<object>();
    for (const { ask, k, x, set, by } of far) {
      if (done.has(ask) || !rest.has(k)) continue;
      done.add(ask);
      rest.delete(k);
      settle(ask.a, set);
      settle(x, set);
      out.push({ set, a: ask.a, b: { found: x.found, piece: x.piece }, spots: [], by, at: ask.at });
    }
    const or = (l: readonly number[]): Pick<Pair, 'or'> => (l.length > 1 ? { or: [...l] } : {});
    for (const ask of late) if (!done.has(ask)) {
      const l = [...new Set(ask.ways.map((x) => x.set))];
      // 짝이 없는 틀을 먼저 적었으면 짝을 묻지 않는다
      if (sets[ask.set]!.mate) out.push({ set: ask.set, a: ask.a, spots: [], at: ask.at, ...or(l) });
    }
    for (const x of rest.values()) out.push({ set: x.set, b: { found: x.found, piece: x.piece }, spots: [], at: x.p, ...or(mates[x.set]!.map(([k]) => k)) });
    yield;
  }
  // 놓인 판마다 정한 틀을 묶음에 적는다. 모두 같으면 그 틀의 것이고, 갈리면 판마다다
  found.forEach((f, k) => {
    const got = settled.get(k);
    if (!got) return;
    const own = pieces.flatMap((p, piece) => (p.board.row === f.row ? [[piece, got.get(piece) ?? f.set] as const] : []));
    const kinds = new Set(own.map((x) => x[1]));
    if (kinds.size > 1) return void (f.as = new Map(own));
    const set = [...kinds][0];
    const way = (f.mate ? mates : mains)[f.set]!.find(([i]) => i === set)?.[1][0];
    if (set === undefined || set === f.set || !way) return;
    f.set = set;
    f.spots = way.to.map((j) => f.spots[j]!);
  });
  return out;
}
/** 틀이 놓인 판 하나에서, 다른 부품의 구멍을 짝으로 삼는다 */
export function mateOf(a: Frame, from: Pose, { board, pose }: Pick<Piece, 'board' | 'pose'>, face: Face, picked: readonly number[]): NonNullable<HoleSet['mate']> | null {
  const got = sideOf(board, face, picked);
  if (!got) return null;
  const f = { o: stand(from, a.o), u: aim(from, a.u), v: aim(from, a.v), n: aim(from, a.n) };
  const back = (e: V3): V3 => [dot(e, f.u), dot(e, f.v), dot(e, f.n)].map((v) => Math.round(1e6 * v) / 1e6 + 0) as V3;
  return { side: got.side, o: back(add(stand(pose, got.frame.o), f.o, -1)).map(tidy) as V3, u: back(aim(pose, got.frame.u)), v: back(aim(pose, got.frame.v)) };
}
