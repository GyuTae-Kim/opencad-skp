/**
 * 616차: 현장의 벽에 맞춘 장면(순수 셈, DOM 없음) — 필러와 걸레받이를 판으로 더하고, 뒤판과 옆판에 콘센트와 배관의 구멍을 뚫은 장면을 짓는다. 해석 워커가 부르고(platesjob.ts fittedPlates), 그 장면에서 부품을 다시 찾으므로 부품표 · 가공 도면 · 재단 · 견적이 처음부터 그렇게 그린 모형과 같은 길로 나온다. 무엇을 더하고 뚫을지는 app/fitjob.ts다.
 * 모형 파일은 고치지 않는다.
 *
 * - 더하는 판: 앞면의 고리를 두께만큼 뒤로 민 것이다. 구성 나무의 끝에 새 노드로 두어 이름이 부품표에 그대로 나온다
 * - 구멍: 그 부품에서 구멍의 고리를 통째로 품은 맞은 두 면을 찾아 고리를 더해 다시 채우고, 사이에 벽을 세운다. 홈의 바닥에 들면 그 바닥에서 뚫는다. 고리가 면의 변이나 다른 구멍 · 홈에 걸치거나, 그 사이를 옆면의 구멍이 지나가면 뚫지 않고 까닭을 준다(stops)
 * - 617차: 더하는 판의 뒷면의 고리를 따로 주면(back) 옆 변이 비스듬한 판이다. 상판(trims)은 뒤와 옆의 변에 놓인 점을 벽까지 옮기고, 벽이 꺾이는 데에서 뒷면을 나눈다. 뒷면에 구멍이 있거나 모서리를 깎아 평평한 면이 남지 않으면 그대로 두고 말한다(kept)
 * - 618차: 기둥에 걸린 누운 판은 기둥만큼 따낸다(notches — notch.ts). 옮기거나 덜어 낸 모서리는 그 노드의 선분에서 고친다
 * - 627차: 상판을 이음에서 나눈 토막(splits — sever.ts)은 저마다 새 노드의 부품이고, 처음의 판의 면과 모서리는 뺀다. 나누지 못하면 그대로 두고 말한다(unsplit)
 * - 628차: 안팎이 뒤집혀 그려진 면(부품 전체나 몇 면)은 밖을 보게 돌려 셈하고, 적을 때 그린 쪽으로 되돌린다: 보이는 재질이 그대로다. 전에는 뒤집힌 판에 구멍을 내지 못하면서 다른 구멍에 걸친다고 했다. 윗면이 여러 면으로 나뉜 상판도 벽까지 깎는다
 * - 629차: 상판의 변마다 보는 벽이 다를 수 있다(TrimSide): ㄱ자 상판의 두 변을 두 벽의 줄로 함께 옮긴다. 기둥만큼도 따낼 판이면 벽까지 옮긴 모양에서 따낸다(전에는 옮긴 것과 따낸 것이 겹쳐 두 벌이 되었다)
 * - 632차: 깊이(deep)를 준 것은 뚫지 않고 그 면에서 홈으로 판다(groove.ts). 판의 끝까지 열린 홈도 된다. 홈을 먼저 파므로 홈의 바닥에서 뚫는 전선 구멍도 함께 낸다
 * - 633차: 세운 가로대도 두께의 쪽(notches의 n)에서 따낸다: 위에서 놓는 기구의 본체가 지나갈 자리
 * - 일의 양: 더한 판의 꼭짓점의 수의 제곱, 뚫을 부품의 삼각형 수 × 구멍의 수
 */
import type { LineSet3d, Mesh3d, Rgba, Scene3d } from 'opencad-viewer3d/types';
import type { Apart } from '../app/apartmesh';
import { readFaceIndex } from '../app/faces';
import type { FitAsk, FitStop, SceneParts, TrimSide } from '../app/protocol';
import { readTree } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';
import type { SkpTreeInfo } from '../meta';
import type { SkpMaterialStat } from '../scene';
import type { P2 } from './dxf';
import { fillLoops } from './fill';
import { grooveOf } from './groove';
import { BARE } from './finish';
import { insideOf, notchOf, type NotchFace } from './notch';
import { type Edge, severOf } from './sever';
import { Dress, type Skin, skinOf, skinned } from './skin';
import { inOrder, kindOf, type Made, type Piece, pieces, rebuild, runTree, shownIn, splitOff, type V3 } from './remesh';

/** 따낼 네모를 넓히는 만큼(mm) */
const SKIN = 0.002;
/** 색을 모르는 판 */
const WHITE = [1, 1, 1, 1] as const;
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
const cross = (a: ArrayLike<number>, b: ArrayLike<number>): V3 => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const unit = (a: ArrayLike<number>): V3 => { const l = Math.hypot(a[0]!, a[1]!, a[2]!) || 1; return [a[0]! / l, a[1]! / l, a[2]! / l]; };
const add = (a: ArrayLike<number>, b: ArrayLike<number>, k: number): V3 => [a[0]! + k * b[0]!, a[1]! + k * b[1]!, a[2]! + k * b[2]!];
/** n을 보고 선 면의 두 축: e1 × e2 = n */
function axesOf(n: V3): [V3, V3] {
  const e1 = unit(cross(Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], n));
  return [e1, cross(n, e1)];
}
const turn = (a: P2, b: P2, c: P2): number => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const inside = (l: readonly (readonly P2[])[], [x, y]: P2): boolean => { let on = false; for (const r of l) r.forEach((a, k) => { const b = r[(k + 1) % r.length]!; if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) on = !on; }); return on; };
/** 두 선분이 만나거나 닿나 */
const meets = (a: P2, b: P2, c: P2, d: P2): boolean => Math.max(a[0], b[0]) >= Math.min(c[0], d[0]) && Math.max(c[0], d[0]) >= Math.min(a[0], b[0]) && Math.max(a[1], b[1]) >= Math.min(c[1], d[1]) && Math.max(c[1], d[1]) >= Math.min(a[1], b[1]) && turn(a, b, c) * turn(a, b, d) <= 0 && turn(c, d, a) * turn(c, d, b) <= 0;
/** 고리가 두른 넓이의 두 배 */
const wide = (l: readonly P2[]): number => Math.abs(l.reduce((s, p, j) => { const q = l[(j + 1) % l.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
const crossing = (r: readonly P2[], a: P2, b: P2): boolean => r.some((p, k) => meets(p, r[(k + 1) % r.length]!, a, b));

/** 새 그물 하나와 그 모서리 */
interface Solid {
  pos: number[];
  tri: number[];
  /** 면마다의 첫 삼각형 */
  first: number[];
  /** 637차: 면마다 첫 꼭짓점과, 처음의 어느 면의 것인가(새로 생긴 벽이면 null) */
  skins: { from: number; of: Source | null }[];
}
type Source = Pick<Side, 'item' | 'tris'>;
const blank = (): Solid => ({ pos: [], tri: [], first: [], skins: [] });
const put = (s: Solid, p: V3): number => { s.pos.push(p[0], p[1], p[2]); return s.pos.length / 3 - 1; };
/** 고리들로 두른 평평한 면. 채우지 못하면 false. back: 안팎이 뒤집혀 그려진 면이다 */
function face(s: Solid, loops: readonly (readonly V3[])[], n: V3, back = false, of: Source | null = null): boolean {
  const [e1, e2] = axesOf(n);
  const from = s.pos.length / 3;
  const ids = loops.map((l) => l.map((p) => put(s, p)));
  const flat = loops.flat().map((p): P2 => [dot(p, e1), dot(p, e2)]);
  const got = fillLoops(ids, (i) => flat[i - from]!);
  if (!got) return false;
  s.first.push(s.tri.length / 3);
  s.skins.push({ from, of });
  for (let k = 0; k < got.length; k += 3) s.tri.push(got[k]!, got[k + (back ? 2 : 1)]!, got[k + (back ? 1 : 2)]!);
  return true;
}
/** 고리 두 줄 사이의 벽들. 앞의 고리를 밖에서 보아 반시계로 돌 때 밖을 본다(hole이면 안을) */
function walls(s: Solid, top: readonly V3[], low: readonly V3[], hole: boolean): void {
  top.forEach((a, k) => {
    const j = (k + 1) % top.length;
    const [b, c, d] = [top[j]!, low[j]!, low[k]!];
    s.skins.push({ from: s.pos.length / 3, of: null });
    const [i0, i1, i2, i3] = [a, b, c, d].map((p) => put(s, p)) as [number, number, number, number];
    s.first.push(s.tri.length / 3);
    for (const i of hole ? [i0, i1, i2, i0, i2, i3] : [i0, i2, i1, i0, i3, i2]) s.tri.push(i);
  });
}
const loopLines = (l: readonly V3[]): number[] => l.flatMap((p, k) => [...p, ...l[(k + 1) % l.length]!]);

/** 구멍을 낼 부품의, 뚫는 쪽과 나란한 면 하나 */
interface Flat {
  item: number;
  tris: number[];
  back: boolean;
  /** 뚫는 쪽을 보나(아니면 맞은쪽) */
  up: boolean;
  h: number;
  loops: V3[][];
  seen: P2[][];
  cut?: true;
}
/** 삼각형들의 둘레의 고리들(면의 안쪽이 왼쪽). 갈 데를 알 수 없으면 null */
function rimOf(l: readonly [V3, V3, V3][], flat: (p: V3) => P2, up: boolean): V3[][] | null {
  const at = new Map<string, number>();
  const pts: V3[] = [];
  const id = (p: V3): number => { const k = p.map((v) => Math.round(v * 1e5)).join(); let i = at.get(k); if (i === undefined) at.set(k, (i = pts.push(p) - 1)); return i; };
  const edges = new Set<string>();
  for (const t of l) { const [a, b, c] = t.map(id) as [number, number, number]; for (const [p, q] of [[a, b], [b, c], [c, a]] as const) if (p !== q && !edges.delete(`${q} ${p}`)) edges.add(`${p} ${q}`); }
  const next = new Map<number, number[]>();
  for (const e of edges) { const [a, b] = e.split(' ').map(Number) as [number, number]; next.set(a, [...(next.get(a) ?? []), b]); }
  const s = up ? 1 : -1;
  const out: V3[][] = [];
  for (const [start, l0] of next) while (l0.length) {
    const loop = [start];
    let [was, now] = [start, l0.pop()!];
    while (now !== start) {
      loop.push(now);
      const l1 = next.get(now);
      if (!l1?.length || loop.length > edges.size + 1) return null;
      // 두 고리가 닿은 점에서는 가장 왼쪽으로 꺾는다: 고리가 엉키지 않는다
      const [a, b] = [flat(pts[was]!), flat(pts[now]!)];
      const angle = (i: number): number => { const c = flat(pts[i]!); const [x, y] = [b[0] - a[0], b[1] - a[1]]; const [u, v] = [c[0] - b[0], c[1] - b[1]]; return s * Math.atan2(x * v - y * u, x * u + y * v); };
      const k = l1.reduce((m, i, j) => (angle(i) > angle(l1[m]!) ? j : m), 0);
      [was, now] = [now, l1.splice(k, 1)[0]!];
    }
    if (loop.length > 2) out.push(loop.map((i) => pts[i]!));
  }
  return out;
}

/** 면 하나: 든 그물과 삼각형, 밖을 보게 돌린 꼭짓점과 그 쪽. back: 안팎이 뒤집혀 그려졌다 */
interface Side {
  item: number;
  tris: number[];
  points: [V3, V3, V3][];
  m: V3;
  back: boolean;
}
/** 부품의 면들: 그물마다 면 구간으로 나눈 삼각형. 면을 모르는 그물이 있으면 null */
function facesOf(scene: Scene3d, index: ReturnType<typeof readFaceIndex>, part: Apart): Side[] | null {
  const out: Side[] = [];
  for (const { item, tris } of part.from) {
    const { positions: P, indices: I, origin: o = [0, 0, 0] } = scene.meshes[item]!;
    const runs = index.faceRuns[item];
    if (!runs) return null;
    const at = (k: number): V3 => { const v = 3 * (I ? I[k]! : k); return [P[v]! + o[0], P[v + 1]! + o[1], P[v + 2]! + o[2]]; };
    const by = new Map<number, number[]>();
    let k = 0;
    for (const t of [...tris].sort((a, b) => a - b)) { while (k + 1 < runs.length && runs[k + 1]! <= t) k++; const had = by.get(k); if (had) had.push(t); else by.set(k, [t]); }
    for (const own of by.values()) {
      const points = own.map((t): [V3, V3, V3] => [at(3 * t), at(3 * t + 1), at(3 * t + 2)]);
      out.push({ item, tris: own, points, m: unit(points.reduce<V3>((s, [a, b, c]) => add(s, cross(add(b, a, -1), add(c, a, -1)), 1), [0, 0, 0])), back: false });
    }
  }
  outward(out);
  return out;
}
/**
 * 면마다 밖을 보는지 가려, 뒤집힌 것을 돌리고 적어 둔다. 변을 함께 쓰는 두 면은 그 변을 서로 거꾸로 지나면 같은 쪽을 본다: 그렇게 이어진 무리마다 가장 넓은 삼각형 하나의 앞에서 줄을 그어, 거기가 살 속이면 뒤집힌 것이다
 * 일의 양: 삼각형의 수 + 이어지지 않은 무리의 수 × 삼각형의 수(닫힌 판은 무리가 하나다)
 */
function outward(l: Side[]): void {
  const name = (p: V3): string => p.map((v) => Math.round(v * 1e4)).join();
  /** 변마다 그것을 지나는 면과, 이름의 차례대로 지나는가 */
  const edges = new Map<string, [face: number, along: boolean][]>();
  l.forEach(({ points }, i) => { for (const t of points) { const n = t.map(name); for (let e = 0; e < 3; e++) { const [p, q] = [n[e]!, n[(e + 1) % 3]!]; if (p === q) continue; const key = p < q ? `${p} ${q}` : `${q} ${p}`; const had = edges.get(key); if (had) had.push([i, p < q]); else edges.set(key, [[i, p < q]]); } } });
  const next = l.map((): [number, boolean][] => []);
  for (const own of edges.values()) { const [a, b] = own; if (own.length !== 2 || a![0] === b![0]) continue; const turned = a![1] === b![1]; next[a![0]]!.push([b![0], turned]); next[b![0]]!.push([a![0], turned]); }
  /** 어느 축과도, 흔한 비스듬한 변과도 나란하지 않은 쪽 */
  const way = unit([0.4273, 0.2719, 0.8623]);
  const buried = (p: V3): boolean => {
    let n = 0;
    for (const { points } of l) for (const [a, b, c] of points) {
      const [e, f] = [add(b, a, -1), add(c, a, -1)];
      const h = cross(way, f);
      const det = dot(e, h);
      if (Math.abs(det) < 1e-14) continue;
      const s = add(p, a, -1);
      const u = dot(s, h) / det;
      if (u < 0 || u > 1) continue;
      const q = cross(s, e);
      const v = dot(way, q) / det;
      if (v >= 0 && u + v <= 1 && dot(f, q) / det > 0) n++;
    }
    return n % 2 === 1;
  };
  const back: (boolean | undefined)[] = l.map(() => undefined);
  l.forEach((_, start) => {
    if (back[start] !== undefined) return;
    back[start] = false;
    const group = [start];
    for (const i of group) for (const [j, turned] of next[i]!) if (back[j] === undefined) { back[j] = back[i] !== turned; group.push(j); }
    let [most, at, tri]: [number, number, [V3, V3, V3] | null] = [0, start, null];
    for (const i of group) for (const t of l[i]!.points) { const v = size2(t); if (v > most) [most, at, tri] = [v, i, t]; }
    if (!tri) return;
    const [a, b, c] = tri;
    const front = add(add(add(a, add(b, a, -1), 0.37), add(c, a, -1), 0.29), l[at]!.m, 1e-4 * Math.sqrt(Math.sqrt(most)));
    if (buried(front) !== back[at]) for (const i of group) back[i] = !back[i];
  });
  l.forEach((f, i) => { if (!back[i]) return; f.back = true; f.m = f.m.map((v) => 0 - v) as V3; f.points = f.points.map(([p, q, r]) => [p, r, q]); });
}
/** 628차: 한 평면에서 변을 함께 쓰는 같은 그물의 면들을 하나로 묶는다: 나눠 그린 금 위에도 구멍을 낸다. 전에는 금에 걸친 구멍을 다른 구멍에 걸친다고 했다 */
function merged(l: Side[] | null): Side[] | null {
  if (!l || l.length < 2) return l;
  const name = (p: V3): string => p.map((v) => Math.round(v * 1e4)).join();
  const up = l.map((_, i) => i);
  const top = (i: number): number => { while (up[i] !== i) i = up[i]!; return i; };
  const at = new Map<string, number>();
  l.forEach(({ points }, i) => { for (const t of points) { const n = t.map(name); for (let e = 0; e < 3; e++) { const [p, q] = [n[e]!, n[(e + 1) % 3]!]; if (p === q) continue; const key = `${q} ${p}`; const j = at.get(key); if (j === undefined) { at.set(`${p} ${q}`, i); continue; } const [a, b] = [l[i]!, l[j]!]; if (i !== j && a.item === b.item && a.back === b.back && dot(a.m, b.m) > 1 - 1e-9) up[top(i)] = top(j); } } });
  const by = new Map<number, Side>();
  l.forEach((f, i) => { const k = top(i); const had = by.get(k); if (had) { for (const t of f.tris) had.tris.push(t); for (const t of f.points) had.points.push(t); } else by.set(k, { ...f, tris: [...f.tris], points: [...f.points] }); });
  return by.size === l.length ? l : [...by.values()];
}
const size2 = ([a, b, c]: readonly [V3, V3, V3]): number => { const n = cross(add(b, a, -1), add(c, a, -1)); return dot(n, n); };
type Trim = NonNullable<FitAsk['trims']>[number];
/** 옛 꼴(벽 하나의 뒤와 두 옆) → 변마다의 벽 */
function sidesOf({ u, n, box: [u0, u1, v0, v1], back, left, right, bends, sides }: Trim): (TrimSide & { end?: true })[] {
  if (sides) return sides;
  const [away, out] = [n, u].map((d) => d.map((v) => 0 - v) as V3) as [V3, V3];
  const none: TrimSide['ends'] = [null, null];
  return [
    { u, n: away, at: 0 - v0, lo: u0, hi: u1, gaps: back, ends: none },
    ...(left ? [{ u: n, n: out, at: 0 - u0, lo: v0, hi: v1, gaps: bends?.left ?? ([[v0, left[0]], [v1, left[1]]] as [number, number][]), ends: none, end: true as const }] : []),
    ...(right ? [{ u: n, n: u, at: u1, lo: v0, hi: v1, gaps: bends?.right ?? ([[v0, right[0]], [v1, right[1]]] as [number, number][]), ends: none, end: true as const }] : []),
  ];
}
const NEAR = 0.05;
/** 벽이 꺾이는 데가 처음 변의 끝보다 밖이면(넓힌 자리) 변의 끝 곁에 이만큼씩 떼어 점을 둔다(mm) */
const NIB = 0.3;
interface Trimmer {
  sides: ReturnType<typeof sidesOf>;
  /** 그 점이 놓인 변들 */
  on(p: V3): number[];
  /** 변 k를 따라간 자리(mm) */
  along(p: V3, k: number): number;
  go(p: V3): V3;
  /** 변마다 더할 점: 처음 변의 자리 */
  marks: number[][];
}
/**
 * 상판의 점을 벽까지 옮기는 법. 길이는 mm. 두 변이 만나는 귀는 두 벽의 줄이 만나는 데로, 끝은 이어지는 변을 따라 벽까지, 그 사이의 점은 벽 쪽으로 곧게 옮긴다
 * 629차: 전에는 귀를 두 벽에 번갈아 맞췄고, 넓힌 자리에서 벽이 꺾이는 데를 건너뛰었다
 */
function trimmer(trim: Trim, mm: number): Trimmer {
  const sides = sidesOf(trim);
  const line = (l: readonly (readonly [number, number])[], x: number): number => { let k = 1; while (k < l.length - 1 && l[k]![0] < x) k++; const [a, b] = [l[k - 1]!, l[k] ?? l[k - 1]!]; return b[0] === a[0] ? a[1] : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); };
  const along = (p: V3, k: number): number => dot(p, sides[k]!.u) * mm;
  const on = (p: V3): number[] => sides.flatMap((s, k) => { const x = along(p, k); return Math.abs(dot(p, s.n) * mm - s.at) < NEAR && x > s.lo - NEAR && x < s.hi + NEAR ? [k] : []; });
  /** 위에서 본 점(mm)에서 벽 k의 줄까지 남은 거리 */
  const past = (p: V3, k: number): number => { const s = sides[k]!; return dot(p, s.n) - s.at - line(s.gaps, dot(p, s.u)); };
  const settle = (p0: V3, own: readonly number[], way: V3 | null): V3 => {
    let p = p0;
    const [a, b] = own as [number, number?];
    const n = sides[a]!.n;
    for (let i = 0; i < 60; i++) {
      const f = past(p, a);
      if (b === undefined) { const d = way && Math.abs(dot(way, n)) > 0.3 ? way : n; p = add(p, d, (0 - f) / dot(d, n)); if (Math.abs(f) < 1e-9) break; continue; }
      const m = sides[b]!.n;
      const g = past(p, b);
      const c = dot(n, m);
      const det = 1 - c * c;
      p = add(add(p, n, (0 - (f - c * g)) / det), m, (0 - (g - c * f)) / det);
      if (Math.max(Math.abs(f), Math.abs(g)) < 1e-9) break;
    }
    return p;
  };
  /** 처음 변의 두 끝이 간 자리(u) */
  const ends = sides.map((s, k) => ([s.lo, s.hi] as const).map((x, e) => {
    const p = add(s.u.map((v) => v * x) as V3, s.n, s.at);
    const own = on(p.map((v) => v / mm) as V3);
    return dot(settle(p, own.length > 1 ? own : [k], s.ends[e]!), s.u);
  }) as [number, number]);
  /** 벽이 꺾이는 데마다: 처음 변의 자리 → 옮긴 자리 */
  const bent = sides.map((s, k) => {
    const [lo, hi] = ends[k]!;
    const l = s.gaps.slice(1, -1).map((x) => x[0]).filter((x) => x > lo + 1 && x < hi - 1);
    const [under, over] = [l.filter((x) => x <= s.lo + 1), l.filter((x) => x >= s.hi - 1)];
    return new Map([...under.map((x, i): [number, number] => [s.lo + NIB * (i + 1), x]), ...l.filter((x) => x > s.lo + 1 && x < s.hi - 1).map((x): [number, number] => [x, x]), ...over.map((x, i): [number, number] => [s.hi - NIB * (over.length - i), x])]);
  });
  const go = (p: V3): V3 => {
    const own = on(p);
    if (!own.length) return p;
    const flat: V3 = [p[0] * mm, p[1] * mm, 0];
    const to = (q: V3): V3 => add(p, add(q, flat, -1), 1 / mm);
    if (own.length > 1) return to(settle(flat, own.slice(0, 2), null));
    const [k] = own as [number];
    const s = sides[k]!;
    const x = along(p, k);
    for (const [e, v] of ([[0, s.lo], [1, s.hi]] as const)) if (Math.abs(x - v) < NEAR) return to(settle(flat, [k], s.ends[e]));
    for (const [from, c] of bent[k]!) if (Math.abs(x - from) < 0.01) return to(add(add(flat, s.u, c - x), s.n, line(s.gaps, c)));
    return to(add(flat, s.n, line(s.gaps, x)));
  };
  return { sides, on, along, go, marks: bent.map((m) => [...m.keys()]) };
}
/** 두 점이 함께 놓인 변(그 변을 따라 떨어져 있는 것) */
const shared = (p: V3, q: V3, t: Trimmer): number | undefined => { const own = t.on(q); return t.on(p).find((k) => own.includes(k) && Math.abs(t.along(p, k) - t.along(q, k)) > NEAR); };
/** 벽을 보는 변이면 벽이 꺾이는 데마다 점을 더한다 */
function split(l: readonly V3[], t: Trimmer): V3[] {
  return l.flatMap((p, k) => {
    const q = l[(k + 1) % l.length]!;
    const side = shared(p, q, t);
    if (side === undefined) return [p];
    const [a, b] = [t.along(p, side), t.along(q, side)];
    const mid = t.marks[side]!.filter((c) => (c - a) * (c - b) < 0 && Math.min(Math.abs(c - a), Math.abs(c - b)) > NEAR).sort((x, y) => (a < b ? x - y : y - x));
    return [p, ...mid.map((c): V3 => { const r = (c - a) / (b - a); return [0, 1, 2].map((i) => p[i]! + r * (q[i]! - p[i]!)) as V3; })];
  });
}

export function fitScene(scene: Scene3d, aparts: readonly Apart[], ask: FitAsk, parts: SceneParts): { scene: Scene3d; parts: SceneParts; stops: FitStop[]; kept: number[]; whole: { notch: number; why: FitStop['why'] }[]; unsplit: number[] } {
  const mm = mmPerSceneUnit(scene.units);
  const stats = (scene.meta?.materialStats ?? []) as SkpMaterialStat[];
  const index = readFaceIndex(scene);
  const stops: FitStop[] = [];
  const more: { made: Made<Mesh3d>; first: Uint32Array; from: string | null; mat: string }[] = [];
  const lines: { made: Made<LineSet3d>; curves: Int32Array }[] = [];
  /** 635차: 장면의 좌표가 64비트면 더한 것도 그렇다. 전에는 32비트라, 측량 좌표처럼 먼 데에 놓인 모형에서 깎거나 더한 판이 0.1 mm까지 어긋났다 */
  const Pos = kindOf(scene.meshes[0]?.positions ?? new Float32Array());
  const pen = scene.lines.find((l) => /^skp-edges-/.test(l.id));
  const rule = (positions: number[], node: number, curve: (k: number) => number = () => 0): void => {
    if (!positions.length) return;
    const { origin: _, ...style } = pen ?? { color: [0, 0, 0, 1] as Rgba, id: '', positions: new Float32Array() };
    void _;
    const l = { ...style, id: `skp-edges-${9e6 + lines.length}`, positions: Pos.from(positions) } as LineSet3d;
    lines.push({ made: { item: l, runs: [{ node, count: positions.length / 6 }] }, curves: Int32Array.from({ length: positions.length / 6 }, (_, k) => curve(k)) });
  };

  // ── 구멍 ──
  const marks = new Map<number, { of: Uint16Array; kinds: number }>();
  /** 632차: 판의 끝까지 열린 홈이 없앤 모서리 */
  const opened: { node: number; edge: [V3, V3] }[] = [];
  const byPart = new Map<number, number[]>();
  ask.cuts.forEach((c, k) => byPart.set(c.i, [...(byPart.get(c.i) ?? []), k]));
  for (const [i, ks] of byPart) {
    const part = aparts[i];
    const node = part ? (part.node >= 0 ? part.node : (part.path.at(-1) ?? -1)) : -1;
    const n = unit(ask.cuts[ks[0]!]!.n);
    const [e1, e2] = axesOf(n);
    const flat = (p: V3): P2 => [dot(p, e1), dot(p, e2)];
    const flats: Flat[] = [];
    const rest: [V3, V3, V3][] = [];
    const all = part ? merged(facesOf(scene, index, part)) : null;
    let whole = !!all;
    // ── 632차: 홈 ── 구멍보다 먼저 판다: 홈의 바닥에서 뚫는 전선 구멍이 있다
    const deeps = ks.filter((k) => ask.cuts[k]!.deep !== undefined);
    /** 홈을 판 다음의 면들. from: 처음의 어느 면의 것인가 */
    let dug: (NotchFace & { from: number; old: boolean })[] | null = null;
    const [drawnDeep, goneDeep]: [[V3, V3][], [V3, V3][]] = [[], []];
    if (deeps.length && all) {
      const own = all.map(({ points, m }) => { const [a, b] = axesOf(m); return rimOf(points, (p) => [dot(p, a), dot(p, b)], true); });
      if (own.some((l) => !l?.length)) whole = false;
      else {
        dug = all.map(({ m }, from) => ({ loops: own[from]!, m, from, old: true }));
        for (const k of deeps) {
          const { ring, n: way, deep, open } = ask.cuts[k]!;
          const got = grooveOf(dug, ring.map((p) => p.map((v) => v / mm) as V3), unit(way), deep! / mm, open ?? [false, false], 0.01 / mm);
          if (typeof got === 'string') { stops.push({ cut: k, why: got }); continue; }
          const by = new Map(got.faces.map((x) => [x.k, x.parts]));
          const from: number = dug[got.like]!.from;
          dug = [...dug.flatMap((f, j) => { const l = by.get(j); return l ? l.map((loops) => ({ ...f, loops, old: false })) : [f]; }), ...got.fresh.map(({ loop, m }) => ({ loops: [loop], m, from, old: false }))];
          for (const x of got.edges) drawnDeep.push(x);
          for (const x of got.gone) goneDeep.push(x);
        }
        if (!dug.some((f) => !f.old)) dug = null;
      }
    } else if (deeps.length) whole = false;
    if (deeps.length && !whole) for (const k of deeps) stops.push({ cut: k, why: 'miss' });
    /** 홈이 바꾸거나 새로 만든 면 가운데 뚫는 쪽과 나란하지 않은 것 */
    const beside = dug?.filter((f) => !f.old && Math.abs(dot(f.m, n)) <= 0.9999) ?? [];
    if (dug) for (const { loops, m, from, old } of dug) {
      const d = dot(m, n);
      const { item, tris, points, back } = all![from]!;
      if (Math.abs(d) > 0.9999) flats.push({ item, tris, back, up: d > 0, h: dot(loops[0]![0]!, n), loops: [...loops], seen: loops.map((r) => r.map(flat)), ...(old ? {} : { cut: true as const }) });
      else if (old) for (const x of points) rest.push(x);
      else for (const l of loops) for (let j = 1; j + 1 < l.length; j++) rest.push([l[0]!, l[j]!, l[j + 1]!]);
    }
    else for (const { item, tris, points, m, back } of all ?? []) {
      const d = dot(m, n);
      const loops = Math.abs(d) > 0.9999 ? rimOf(points, flat, d > 0) : [];
      if (!loops) { whole = false; break; }
      if (loops.length) flats.push({ item, tris, back, up: d > 0, h: dot(points[0]![0], n), loops, seen: loops.map((r) => r.map(flat)) });
      else for (const x of points) rest.push(x);
    }
    const widest = flats.reduce((m, f) => f.seen.reduce((n, l) => Math.max(n, wide(l)), m), 0);
    const holes = blank();
    const drawn: number[] = [];
    const arcs: number[] = [];
    for (const k of ks) {
      const { ring: own, round, arcs: bent, deep } = ask.cuts[k]!;
      if (deep !== undefined) continue;
      const ring = own.map((p) => p.map((v) => v / mm) as V3);
      const r = ring.map(flat);
      const stop = (why: FitStop['why']): void => void stops.push({ cut: k, why });
      if (!whole) { stop('miss'); continue; }
      const holds: Flat[] = [];
      let why: FitStop['why'] | null = null;
      for (const f of flats) {
        const met = f.seen.filter((l) => l.some((a, j) => crossing(r, a, l[(j + 1) % l.length]!)) || l.some((p) => inside([r], p)));
        // 가장 넓은 고리(판의 둘레)에 걸쳤으면 판의 끝이고, 나머지는 다른 구멍이나 홈의 것이다
        if (met.some((l) => wide(l) > 0.9 * widest)) { why = 'edge'; break; }
        if (met.length) { why = 'hit'; continue; }
        if (inside(f.seen, r[0]!)) holds.push(f);
      }
      // 옆면에서 뚫고 들어온 것의 벽이 고리의 속을 지나나
      if (!why && rest.some((t) => { const [a, b, c] = t.map(flat) as [P2, P2, P2]; return [a, b, c].some((p) => inside([r], p)) || crossing(r, a, b) || crossing(r, b, c) || crossing(r, c, a) || (Math.abs(turn(a, b, c)) > 1e-9 && inside([[a, b, c]], r[0]!)); })) why = 'hit';
      holds.sort((a, b) => a.h - b.h);
      if (!why && !holds.length) why = 'miss';
      if (!why && (holds.length !== 2 || holds[0]!.up || !holds[1]!.up)) why = 'hit';
      if (why) { stop(why); continue; }
      const [low, top] = holds as [Flat, Flat];
      const on = (h: number): V3[] => ring.map((p) => add(p, n, h - dot(p, n)));
      const [a, b] = [on(top.h), on(low.h)];
      // 앞면의 구멍은 밖에서 보아 시계, 뒷면은 뒤에서 보아 시계(앞에서 보면 반시계)
      const ccw = r.reduce((s, p, j) => { const q = r[(j + 1) % r.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0;
      const [up, down] = ccw ? [a, b] : [[...a].reverse(), [...b].reverse()];
      top.loops.push([...up].reverse());
      low.loops.push(down);
      for (const f of [top, low]) { f.seen.push(r); f.cut = true; }
      walls(holes, up, down, !top.back);
      const id = round || bent ? 2 * (arcs.reduce((m, v) => Math.max(m, v), 0) + 1) + 1 : 0;
      const N = own.length;
      /** 625차: 돌려 적은 고리의 j째 토막이 처음 고리의 몇째 토막인가 */
      const seg = (j: number): number => bent![ccw ? j : (2 * N - 2 - j) % N]!;
      for (const l of [up, down]) { for (const v of loopLines(l)) drawn.push(v); for (let j = 0; j < l.length; j++) { const arc = bent ? seg(j) : 1; arcs.push(id && arc ? id + 4 * (arc - 1) + 2 * +(l === down) : 0); } }
      // 벽의 모서리: 곧은 두 변이 만나는 귀에만. 둥근 귀는 매끈하게 이어진다
      if (!round) up.forEach((p, j) => { if (bent && (seg(j) || seg((j + N - 1) % N))) return; for (const v of [...p, ...down[j]!]) drawn.push(v); arcs.push(0); });
    }
    const source = flats.find((f) => f.cut);
    if (!source) continue;
    const made: { s: Solid; id: string }[] = [];
    let ok = true;
    for (const { loops, m, from } of beside) { const { item, back } = all![from]!; const s = blank(); ok &&= face(s, loops, m, back, all![from]!); made.push({ s, id: scene.meshes[item]!.id }); }
    for (const [a, b] of drawnDeep) { for (const v of [...a, ...b]) drawn.push(v); arcs.push(0); }
    for (const f of flats) {
      if (!f.cut) continue;
      const s = blank();
      ok &&= face(s, f.loops, f.up ? n : (n.map((v) => 0 - v) as V3), f.back, f);
      made.push({ s, id: scene.meshes[f.item]!.id });
    }
    if (!ok) { for (const k of ks) if (!stops.some((x) => x.cut === k)) stops.push({ cut: k, why: 'hit' }); continue; }
    for (const f of [...flats.filter((x) => x.cut), ...beside.map((x) => all![x.from]!)]) {
      let m = marks.get(f.item);
      if (!m) marks.set(f.item, (m = { of: new Uint16Array(index.faceRuns[f.item] ? Math.floor((scene.meshes[f.item]!.indices?.length ?? scene.meshes[f.item]!.positions.length / 3) / 3) : 0), kinds: 1 }));
      for (const t of f.tris) m.of[t] = 1;
    }
    if (holes.tri.length) made.push({ s: holes, id: scene.meshes[source.item]!.id });
    for (const x of goneDeep) opened.push({ node, edge: x });
    for (const { s, id } of made) {
      more.push({ made: { item: { ...dressed(scene, id, s, source), id: `${id}~fit${more.length}`, positions: Pos.from(s.pos), indices: Uint32Array.from(s.tri) }, runs: [{ node, count: s.tri.length / 3 }] }, first: Uint32Array.from(s.first), from: id, mat: '' });
    }
    rule(drawn, node, (k) => arcs[k]!);
  }

  // ── 상판을 벽까지 ──
  const kept: number[] = [];
  /** 옮긴 모서리: 선의 그물 → 새 자리 */
  const drawnAt = new Map<number, Float32Array>();
  const all = scene.lines.map((_, i): SceneParts[number] => [scene.meshes.length + i, null]);
  /** 기둥에서도 따낼 판: 옮긴 면들과 더한 모서리를 따내는 데로 넘긴다 */
  const both = new Set((ask.notches ?? []).map((x) => x.i).filter((i) => ask.trims?.some((x) => x.i === i)));
  const shifted = new Map<number, { faces: { loops: V3[][]; m: V3; from: number; old: boolean }[]; extra: [V3, V3][] }>();
  const runsAt = ask.trims?.length || ask.notches?.length || ask.splits?.length || opened.length ? pieces(scene, runTree(scene), all) : new Map<number, Piece[]>();
  ask.trims?.forEach((trim, k) => {
    const part = aparts[trim.i];
    const node = part ? (part.node >= 0 ? part.node : (part.path.at(-1) ?? -1)) : -1;
    const t = trimmer(trim, mm);
    const made = new Map<string, Solid>();
    const list = part ? facesOf(scene, index, part) : null;
    const touched: { item: number; tris: number[] }[] = [];
    const passed: NonNullable<ReturnType<typeof shifted.get>>['faces'] = [];
    const ok = !!list && list.every(({ item, tris, points, m, back: turned }, from) => {
      const { id } = scene.meshes[item]!;
      const keepOn = (loops: V3[][], w: V3): boolean => { if (both.has(trim.i)) { passed.push({ loops, m: w, from, old: false }); return true; } const s = made.get(id) ?? blank(); made.set(id, s); return face(s, loops, w, turned, { item, tris }); };
      const [e1, e2] = axesOf(m);
      if (!points.some((x) => x.some((p) => t.on(p).length))) {
        if (!both.has(trim.i)) return true;
        const loops = rimOf(points, (p) => [dot(p, e1), dot(p, e2)], true);
        if (loops?.length) passed.push({ loops, m, from, old: true });
        return !!loops?.length;
      }
      const loops = rimOf(points, (p) => [dot(p, e1), dot(p, e2)], true);
      if (!loops?.length) return false;
      touched.push({ item, tris });
      const cut = loops.map((l) => split(l, t));
      // 변의 점들이 옮긴 다음에도 같은 차례인가
      if (cut.some((l) => l.some((p, j) => { const q = l[(j + 1) % l.length]!; const side = shared(p, q, t); return side !== undefined && (t.along(q, side) - t.along(p, side)) * (t.along(t.go(q), side) - t.along(t.go(p), side)) <= 0; }))) return false;
      const all = cut.flat();
      const lone = t.sides.findIndex((x, side) => all.every((p) => t.on(p).includes(side)) && (!x.end || all.length > loops.flat().length));
      if (lone >= 0) {
        // 벽을 보는 옆면: 벽이 꺾이는 데마다 네모 하나씩. 윗면이나 밑면만 나뉘어 한쪽에만 있는 점은 그 네모의 변에 끼운다
        const high: V3 = [0, 0, 1];
        const ups = [...new Set(cut[0]!.map((p) => Math.round(dot(p, high) * mm * 100)))].sort((a, b) => a - b);
        if (cut.length > 1 || ups.length !== 2) return false;
        const by = new Map<number, V3[]>();
        for (const p of cut[0]!) { const x = Math.round(t.along(p, lone) * 100); by.set(x, [...(by.get(x) ?? []), p]); }
        const cols = [...by].sort((a, b) => a[0] - b[0]).map((x) => x[1].sort((p, q) => dot(p, high) - dot(q, high)));
        if (cols.some((x) => x.length > 2) || cols[0]!.length !== 2 || cols.at(-1)!.length !== 2) return false;
        const low = (p: V3): boolean => Math.abs(dot(p, high) * mm * 100 - ups[0]!) < Math.abs(dot(p, high) * mm * 100 - ups[1]!);
        const full = cols.flatMap((x, j) => (x.length === 2 ? [j] : []));
        return full.slice(1).every((to, n) => {
          const [a, b, mid] = [cols[full[n]!]!, cols[to]!, cols.slice(full[n]! + 1, to).map((x) => x[0]!)];
          const ring = [a[0]!, ...mid.filter(low), b[0]!, b[1]!, ...mid.filter((p) => !low(p)).reverse(), a[1]!].map(t.go);
          const w = unit(ring.reduce<V3>((q, p, j) => add(q, cross(add(p, ring[0]!, -1), add(ring[(j + 1) % ring.length]!, ring[0]!, -1)), 1), [0, 0, 0]));
          return dot(w, m) > 0 ? keepOn([ring], w) : keepOn([[...ring].reverse()], w.map((v) => 0 - v) as V3);
        });
      }
      const moved = cut.map((l) => l.map(t.go));
      const o = moved[0]![0]!;
      const w = unit(moved.reduce<V3>((sum, l) => l.reduce<V3>((q, p, j) => add(q, cross(add(p, o, -1), add(l[(j + 1) % l.length]!, o, -1)), 1), sum), [0, 0, 0]));
      const h = dot(o, w);
      return dot(w, m) > 0.5 && moved.every((l) => l.every((p) => Math.abs(dot(p, w) - h) * mm < 0.01)) && keepOn(moved, w);
    });
    if (!ok) { kept.push(k); return; }
    if (both.has(trim.i)) shifted.set(trim.i, { faces: passed, extra: [] });
    else for (const { item, tris } of touched) {
      let m = marks.get(item);
      if (!m) marks.set(item, (m = { of: new Uint16Array(Math.floor((scene.meshes[item]!.indices?.length ?? scene.meshes[item]!.positions.length / 3) / 3)), kinds: 1 }));
      for (const x of tris) m.of[x] = 1;
    }
    for (const [id, s] of made) {
      more.push({ made: { item: { ...dressed(scene, id, s), id: `${id}~fit${more.length}`, positions: Pos.from(s.pos), indices: Uint32Array.from(s.tri) }, runs: [{ node, count: s.tri.length / 3 }] }, first: Uint32Array.from(s.first), from: id, mat: '' });
    }
    // 모서리: 그 노드의 선분을 함께 옮긴다. 꺾이는 데가 있으면 첫 토막만 두고 나머지를 더한다
    const extra: number[] = [];
    scene.lines.forEach((x, i) => { for (const { node: own, start, count } of runsAt.get(scene.meshes.length + i) ?? []) {
      if (own !== node) continue;
      const { origin: o = [0, 0, 0] } = x;
      const read = (v: number): V3 => [x.positions[v]! + o[0]!, x.positions[v + 1]! + o[1]!, x.positions[v + 2]! + o[2]!];
      for (let s = start; s < start + count; s++) {
        const [a, b] = [read(6 * s), read(6 * s + 3)];
        if (![a, b].some((p) => t.on(p).length)) continue;
        // split은 고리로 보므로 돌아오는 변의 점은 뺀다
        const l = split([a, b], t);
        const chain = [...l.slice(0, 1 + (l.length - 2) / 2), b].map(t.go);
        let P = drawnAt.get(i);
        if (!P) drawnAt.set(i, (P = x.positions.slice()));
        [...chain[0]!, ...chain[1]!].forEach((v, c) => { P[6 * s + c] = v - o[c % 3]!; });
        for (let j = 1; j + 1 < chain.length; j++) { const passed = shifted.get(trim.i); if (passed) passed.extra.push([chain[j]!, chain[j + 1]!]); else for (const v of [...chain[j]!, ...chain[j + 1]!]) extra.push(v); }
      }
    } });
    rule(extra, node);
  });

  // ── 618차: 기둥에서 따내기 ──
  const uncut: { notch: number; why: FitStop['why'] }[] = [];
  /** 덜어 낸 모서리: 선의 그물 → 선분들 */
  const gone = new Map<number, Set<number>>();
  for (const node of new Set(opened.map((x) => x.node))) {
    const own = opened.flatMap((x) => (x.node === node ? [x.edge] : []));
    const left: number[] = [];
    scene.lines.forEach((x, l) => { for (const { node: at, start, count } of runsAt.get(scene.meshes.length + l) ?? []) {
      if (at !== node) continue;
      const { origin: o = [0, 0, 0] } = x;
      for (let s = start; s < start + count; s++) {
        const [a, b] = [0, 3].map((e) => [0, 1, 2].map((c) => x.positions[6 * s + e + c]! + o[c]!) as V3) as [V3, V3];
        const kept = own.reduce<[V3, V3][]>((l, e) => l.flatMap((y) => without(y, e, 0.05 / mm)), [[a, b]]);
        if (kept.length === 1 && kept[0]![0] === a && kept[0]![1] === b) continue;
        const had = gone.get(l);
        if (had) had.add(s); else gone.set(l, new Set([s]));
        for (const [p, q] of kept) for (const v of [...p, ...q]) left.push(v);
      }
    } });
    rule(left, node);
  }
  const byBoard = new Map<number, number[]>();
  ask.notches?.forEach((x, k) => byBoard.set(x.i, [...(byBoard.get(x.i) ?? []), k]));
  for (const [i, ks] of byBoard) {
    const part = aparts[i];
    const node = part ? (part.node >= 0 ? part.node : (part.path.at(-1) ?? -1)) : -1;
    const up: V3 = ask.notches![ks[0]!]!.n ?? [0, 0, 1];
    const axes = axesOf(up);
    const found = part ? facesOf(scene, index, part) : null;
    const loops = found?.map(({ points, m }) => { const [e1, e2] = axesOf(m); return rimOf(points, (p) => [dot(p, e1), dot(p, e2)], true); });
    if (!found || !loops || loops.some((l) => !l?.length)) { for (const notch of ks) uncut.push({ notch, why: 'hit' }); continue; }
    /** 지금까지 남은 면들. from: 처음의 어느 면의 재질인가, old: 손대지 않은 처음의 면 */
    const passed = shifted.get(i);
    let now = passed ? passed.faces : found.map(({ m }, k) => ({ loops: loops[k]!, m, from: k, old: true }));
    const fresh: [V3, V3][] = [];
    const rings: P2[][] = [];
    for (const k of ks) {
      // 판의 끝과 꼭 맞는 기둥도 그 끝을 덮게 조금(0.002 mm) 넓힌다
      const own = ask.notches![k]!.ring.map((p) => p.map((v) => v / mm) as V3);
      const ring = own.map((p, j) => [1, 3].reduce<V3>((q, by) => add(q, unit(add(p, own[(j + by) % 4]!, -1)), SKIN / mm), p));
      const got = notchOf(now, ring, up, axes);
      if (typeof got === 'string') { if (got !== 'miss') uncut.push({ notch: k, why: got }); continue; }
      const by = new Map(got.faces.map((x) => [x.k, x.parts]));
      now = [...now.flatMap((f, j) => { const l = by.get(j); return l ? l.map((own) => ({ ...f, loops: own, old: false })) : [f]; }), ...got.walls.map((w) => ({ loops: [w.loop], m: w.m, from: now[w.like]!.from, old: false }))];
      for (const x of got.edges) fresh.push(x);
      const r = ring.map((p): P2 => [dot(p, axes[0]), dot(p, axes[1])]);
      rings.push(r.reduce((s, p, j) => { const q = r[(j + 1) % 4]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? r : [...r].reverse());
    }
    if (!rings.length && !passed) continue;
    const made = new Map<string, Solid>();
    const build = (): boolean => { made.clear(); return now.every((f) => { if (f.old) return true; const { id } = scene.meshes[found[f.from]!.item]!; const s = made.get(id) ?? blank(); made.set(id, s); return face(s, f.loops, f.m, found[f.from]!.back, found[f.from]!); }); };
    if (!build()) {
      for (const notch of ks) uncut.push({ notch, why: 'hit' });
      // 따내지 못해도 벽까지 옮긴 것은 남긴다
      if (!passed) continue;
      [now, rings.length, fresh.length] = [passed.faces, 0, 0];
      if (!build()) continue;
    }
    const still = new Set(now.flatMap((f) => (f.old ? [f.from] : [])));
    found.forEach(({ item, tris }, k) => {
      if (still.has(k)) return;
      let m = marks.get(item);
      if (!m) marks.set(item, (m = { of: new Uint16Array(Math.floor((scene.meshes[item]!.indices?.length ?? scene.meshes[item]!.positions.length / 3) / 3)), kinds: 1 }));
      for (const x of tris) m.of[x] = 1;
    });
    for (const [id, s] of made) more.push({ made: { item: { ...dressed(scene, id, s), id: `${id}~fit${more.length}`, positions: Pos.from(s.pos), indices: Uint32Array.from(s.tri) }, runs: [{ node, count: s.tri.length / 3 }] }, first: Uint32Array.from(s.first), from: id, mat: '' });
    // 모서리: 네모에 든 데를 덜어 내고 새 변을 더한다
    let left: [V3, V3][] = [];
    scene.lines.forEach((x, l) => { for (const { node: own, start, count } of runsAt.get(scene.meshes.length + l) ?? []) {
      if (own !== node) continue;
      const { origin: o = [0, 0, 0] } = x;
      for (let s = start; s < start + count; s++) {
        const at = drawnAt.get(l) ?? x.positions;
        const [a, b] = [0, 3].map((e) => [0, 1, 2].map((c) => at[6 * s + e + c]! + o[c]!) as V3) as [V3, V3];
        const cut = trimmed([[a, b]], rings, axes);
        if (cut.length === 1 && cut[0]![0] === a && cut[0]![1] === b) continue;
        const had = gone.get(l);
        if (had) had.add(s); else gone.set(l, new Set([s]));
        for (const x of cut) left.push(x);
      }
    } });
    for (const x of passed?.extra ?? []) for (const y of trimmed([x], rings, axes)) left.push(y);
    left = [...left, ...fresh.filter(([a, b], k) => fresh.findIndex((y) => near(y, [a, b])) === k)];
    rule(left.flatMap(([a, b]) => [...a, ...b]), node);
  }

  // ── 더하는 판 ──
  const t = readTree(scene);
  const names: string[] = [];
  // ── 627차: 이음에서 나누기 ──
  const unsplit: number[] = [];
  ask.splits?.forEach(({ i, chords, pieces: own }, k) => {
    const part = aparts[i];
    const node = part ? (part.node >= 0 ? part.node : (part.path.at(-1) ?? -1)) : -1;
    const found = part ? facesOf(scene, index, part) : null;
    const axes = axesOf([0, 0, 1]);
    const long = (p: V3): V3 => p.map((v) => v * mm) as V3;
    const loops = found?.map(({ points, m }) => { const [e1, e2] = axesOf(m); return rimOf(points, (p) => [dot(p, e1), dot(p, e2)], true)?.map((l) => l.map(long)); });
    if (!found || loops!.some((l) => !l?.length)) { unsplit.push(k); return; }
    // 그 판의 모서리만: 한 그룹에 묶지 않고 그린 다른 판의 것은 두 끝이 이 판의 꼭짓점이 아니다
    const grid = new Set<string>();
    const cell = (p: V3, by: readonly number[]): string => p.map((v, c) => Math.floor(v / 0.1 + by[c]!)).join();
    for (const l of loops!) for (const r of l!) for (const p of r) for (const a of [-0.3, 0.3]) for (const b of [-0.3, 0.3]) for (const c of [-0.3, 0.3]) grid.add(cell(p, [a, b, c]));
    const mine: { line: number; s: number; edge: Edge }[] = [];
    scene.lines.forEach((x, line) => { for (const { node: at, start, count } of runsAt.get(scene.meshes.length + line) ?? []) {
      if (at !== node) continue;
      const { origin: o = [0, 0, 0] } = x;
      for (let s = start; s < start + count; s++) {
        const [a, b] = [0, 3].map((e) => long([0, 1, 2].map((c) => x.positions[6 * s + e + c]! + o[c]!) as V3)) as [V3, V3];
        if ([a, b].every((p) => grid.has(cell(p, [0, 0, 0])))) mine.push({ line, s, edge: [a, b, index.segmentCurves[line]?.[s] ?? 0] });
      }
    } });
    const flat = (p: ArrayLike<number>): P2 => [dot(p, axes[0]), dot(p, axes[1])];
    const got = severOf(found.map(({ m }, f) => ({ loops: loops![f]!, m, from: f })), mine.map((x) => x.edge), chords.map(([a, b]) => [flat(a), flat(b)] as const), own.map((x) => x.ring.map(flat)), axes);
    if (got === 'hit') { unsplit.push(k); return; }
    const made = got.map(({ faces }) => { const by = new Map<string, Solid>(); const ok = faces.every((f) => { const { id } = scene.meshes[found[f.from]!.item]!; const s = by.get(id) ?? blank(); by.set(id, s); return face(s, f.loops.map((l) => l.map((p) => p.map((v) => v / mm) as V3)), f.m, found[f.from]!.back, found[f.from]!); }); return ok ? by : null; });
    if (made.some((x) => !x)) { unsplit.push(k); return; }
    for (const { item, tris } of found) {
      let m = marks.get(item);
      if (!m) marks.set(item, (m = { of: new Uint16Array(Math.floor((scene.meshes[item]!.indices?.length ?? scene.meshes[item]!.positions.length / 3) / 3)), kinds: 1 }));
      for (const x of tris) m.of[x] = 1;
    }
    for (const { line, s } of mine) { const had = gone.get(line); if (had) had.add(s); else gone.set(line, new Set([s])); }
    made.forEach((by, j) => {
      const to = t ? t.count + names.length : -1;
      names.push(own[j]!.name);
      for (const [id, s] of by!) more.push({ made: { item: { ...dressed(scene, id, s), id: `${id}~fit${more.length}`, positions: Pos.from(s.pos), indices: Uint32Array.from(s.tri) }, runs: [{ node: to, count: s.tri.length / 3 }] }, first: Uint32Array.from(s.first), from: id, mat: '' });
      const { edges } = got[j]!;
      rule(edges.flatMap(([a, b]) => [...a, ...b].map((v) => v / mm)), to, (n) => edges[n]![2] ?? 0);
    });
  });
  const colors = new Map(stats.map((s) => [s.name, s.color] as const));
  for (const { name, mat, color, ring: own, n: way, thick, back } of ask.adds) {
    const n = unit(way);
    const ring = own.map((p) => p.map((v) => v / mm) as V3);
    const [e1, e2] = axesOf(n);
    const area = ring.reduce((s, p, k) => { const q = ring[(k + 1) % ring.length]!; return s + dot(p, e1) * dot(q, e2) - dot(q, e1) * dot(p, e2); }, 0);
    const top = area > 0 ? ring : [...ring].reverse();
    const rear = back?.map((p) => p.map((v) => v / mm) as V3);
    const low = rear ? (area > 0 ? rear : [...rear].reverse()) : top.map((p) => add(p, n, 0 - thick / mm));
    const s = blank();
    if (!face(s, [top], n) || !face(s, [[...low].reverse()], n.map((v) => 0 - v) as V3)) continue;
    walls(s, top, low, false);
    const node = t ? t.count + names.length : -1;
    names.push(name);
    more.push({ made: { item: { id: `skp-fit-${names.length}`, positions: Pos.from(s.pos), indices: Uint32Array.from(s.tri), color: [...(colors.get(mat || BARE) ?? color ?? WHITE)] as Rgba }, runs: [{ node, count: s.tri.length / 3 }] }, first: Uint32Array.from(s.first), from: null, mat: mat || BARE });
    rule([...loopLines(top), ...loopLines(low), ...top.flatMap((p, k) => [...p, ...low[k]!])], node);
  }
  if (!more.length) return { scene, parts, stops, kept, whole: uncut, unsplit };

  // ── 장면으로 ──
  const { mesh, faceRuns, left } = splitOff(scene, parts, marks, () => undefined);
  const base = t && names.length ? { ...scene, meta: { ...scene.meta, tree: grown(scene.meta!.tree as Tree, names) } } : scene;
  const line = new Map([...new Set([...drawnAt.keys(), ...gone.keys()])].map((i): [number, Made<LineSet3d>] => {
    const item = scene.meshes.length + i;
    const [positions, off] = [drawnAt.get(i) ?? scene.lines[i]!.positions, gone.get(i)];
    const runs = runsAt.get(item)!;
    if (!off) return [item, { item: { ...scene.lines[i]!, positions }, runs: runs.map(({ node, count }) => ({ node, count })) }];
    const kept_ = runs.map(({ node, start, count }) => ({ node, own: Array.from({ length: count }, (_, k) => start + k).filter((s) => !off.has(s)) }));
    return [item, { item: { ...scene.lines[i]!, positions: (positions.constructor as Float32ArrayConstructor).from(kept_.flatMap((x) => x.own.flatMap((s) => [...positions.subarray(6 * s, 6 * s + 6)]))) }, runs: kept_.map((x) => ({ node: x.node, count: x.own.length })) }];
  }));
  /** 덜어 낸 선분의 번호도 뺀다 */
  const curves = index.segmentCurves.map((c, i) => { const off = gone.get(i); return off && c ? Int32Array.from(runsAt.get(scene.meshes.length + i)!.flatMap(({ start, count }) => Array.from({ length: count }, (_, k) => start + k).filter((s) => !off.has(s)).map((s) => c[s]!))) : c; });
  const got = rebuild(base, parts, { mesh, line, more: more.map((x) => x.made), moreLines: lines.map((x) => x.made) });
  const out = inOrder(base, got.scene);
  const known = new Set(stats.map((s) => s.name));
  const fresh = [...new Set(more.flatMap((x) => (x.from === null && !known.has(x.mat) ? [x.mat] : [])))].map((name): SkpMaterialStat => ({ name, color: [...(ask.adds.find((x) => (x.mat || BARE) === name)?.color ?? WHITE)] as SkpMaterialStat['color'], textured: false, faces: 0, area: 0, meshIds: [] }));
  const ids = (l: readonly string[], name: string): string[] => more.flatMap((x) => (x.from === null ? (x.mat === name && l ? [x.made.item.id] : []) : l.includes(x.from) ? [x.made.item.id] : []));
  const next = [...stats, ...fresh].map((s): SkpMaterialStat => ({ ...s, meshIds: [...s.meshIds, ...ids(s.meshIds, s.name)], ...(s.backMeshIds ? { backMeshIds: [...s.backMeshIds, ...more.flatMap((x) => (x.from !== null && s.backMeshIds!.includes(x.from) ? [x.made.item.id] : []))] } : {}) }));
  const info = scene.meta?.treeInfo as SkpTreeInfo | undefined;
  out.meta = {
    ...out.meta, materialStats: next, faceRuns: [...faceRuns, ...more.map((x) => x.first)],
    segmentCurves: [...curves, ...lines.map((x) => x.curves)],
    ...(info && names.length ? { treeInfo: infoOf(info, t!.count, names) } : {}),
  };
  return { scene: out, parts: shownIn(got.parts, left), stops, kept, whole: uncut, unsplit };
}
/** 법선을 뺀 그물의 꼴에, 처음 면의 무늬 자리를 그대로 이어 적은 것(637차. 전에는 무늬까지 빼, 구멍을 낸 나뭇결 판의 그 면이 평균 색 한 가지였다). like: 새로 생긴 벽이 따를 면. 무늬의 자리가 없는 그물이면 무늬를 뺀다 */
function dressed(scene: Scene3d, id: string, s: Solid, like?: Source): Mesh3d {
  const m = scene.meshes.find((x) => x.id === id)!;
  const { normals: _1, edges: _2, origin: _3, colors: _4, texture, uvs: _5, uvTransform, backTexture, backUvs: _6, backUvTransform, ...bare } = m;
  void [_1, _2, _3, _4, _5, _6];
  if (!skinned(m)) return bare as Mesh3d;
  const memo = new Map<Source, Skin | null>();
  const skin = (x: Source): Skin | null => { let v = memo.get(x); if (v === undefined) memo.set(x, (v = skinOf(scene.meshes[x.item]!, x.tris))); return v; };
  const main = like ?? s.skins.find((x) => x.of)?.of;
  const dress = new Dress(m);
  s.skins.forEach(({ from, of }, k) => {
    const to = s.skins[k + 1]?.from ?? s.pos.length / 3;
    const at = (i: number): V3 => [s.pos[3 * i]!, s.pos[3 * i + 1]!, s.pos[3 * i + 2]!];
    const t = 3 * s.first[k]!;
    const [a, b, c] = [0, 1, 2].map((e) => at(s.tri[t + e]!)) as [V3, V3, V3];
    const n = unit(cross(add(b, a, -1), add(c, a, -1)));
    const own = of ?? main;
    for (let i = from; i < to; i++) dress.put(own ? skin(own) : null, at(i), n);
  });
  return { ...bare, ...(texture !== undefined ? { texture } : {}), ...(uvTransform ? { uvTransform } : {}), ...(backTexture !== undefined ? { backTexture } : {}), ...(backUvTransform ? { backUvTransform } : {}), ...dress.done() } as Mesh3d;
}
const near = ([a, b]: readonly [V3, V3], [c, d]: readonly [V3, V3]): boolean => { const on = (p: V3, q: V3): boolean => p.every((v, k) => Math.abs(v - q[k]!) < 1e-5); return (on(a, c) && on(b, d)) || (on(a, d) && on(b, c)); };
/** 한 줄에 놓인 선분에서 겹친 데를 덜어 낸 것. 한 줄이 아니거나 겹치지 않으면 그대로 */
function without(own: [V3, V3], [p, q]: readonly [V3, V3], tol: number): [V3, V3][] {
  const [a, b] = own;
  const d = add(b, a, -1);
  const len = Math.hypot(...d);
  if (len < tol) return [own];
  const at = [p, q].map((c) => { const r = add(c, a, -1); const t = dot(r, d) / len; return { t, off: Math.hypot(...add(r, d, 0 - t / len)) }; });
  const [from, to] = [Math.min(at[0]!.t, at[1]!.t), Math.max(at[0]!.t, at[1]!.t)];
  if (at.some((x) => x.off > tol) || to < tol || from > len - tol) return [own];
  const spot = (t: number): V3 => add(a, d, t / len);
  return [...(from > tol ? [[a, spot(from)] as [V3, V3]] : []), ...(to < len - tol ? [[spot(to), b] as [V3, V3]] : [])];
}
/** 네모들에 든 데를 덜어 낸 선분들 */
function trimmed(l: [V3, V3][], rings: readonly (readonly P2[])[], axes: readonly [V3, V3]): [V3, V3][] {
  return rings.reduce<[V3, V3][]>((now, r) => now.flatMap((s): [V3, V3][] => {
    const [a, b] = s;
    const [p, q] = [a, b].map((x): P2 => [dot(x, axes[0]), dot(x, axes[1])]) as [P2, P2];
    // 곧게 선 모서리는 점이다
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6) return r.every((c, k) => { const d = r[(k + 1) % r.length]!; return (d[0] - c[0]) * (p[1] - c[1]) - (d[1] - c[1]) * (p[0] - c[0]) > 0; }) ? [] : [s];
    const got = insideOf(r, p, q);
    if (!got) return [s];
    const at = (t: number): V3 => add(a, add(b, a, -1), t);
    return [...(got[0] > 1e-7 ? [[a, at(got[0])] as [V3, V3]] : []), ...(got[1] < 1 - 1e-7 ? [[at(got[1]), b] as [V3, V3]] : [])];
  }), l);
}

type Tree = Record<string, unknown> & { count: number; names: string[]; definitionNames: string[]; tagNames: string[]; tag: Int32Array; runNode: Int32Array };
/** 배열의 뒤에 그 값을 n개 */
const longer = <T extends Int32Array | Uint32Array | Uint8Array | Float32Array | Float64Array>(a: T, n: number, v = 0): T => { const out = new (a.constructor as new (n: number) => T)(a.length + n); out.set(a); out.fill(v, a.length); return out; };
/** 구성 나무의 끝에 그 이름의 노드들을 더한다(맨 위의 것이지만, 앞의 차례를 밀지 않게 뿌리의 수에는 넣지 않는다) */
export function grown(t: Tree, names: readonly string[]): Tree {
  const n = names.length;
  // 617차: 항목마다의 배열(itemOwner)은 항목과 노드의 수가 우연히 같을 때도 노드의 것이 아니다. 늘이면 나무를 읽지 못해 부품이 이름을 잃는다
  const same = Object.fromEntries(Object.entries(t).flatMap(([k, v]) => (ArrayBuffer.isView(v) && (v as Uint8Array).length === t.count && !k.startsWith('run') && k !== 'itemOwner' ? [[k, longer(v as Uint8Array, n, k === 'childCount' || k === 'depth' || k === 'kind' || k === 'flags' || k === 'faces' || k === 'edges' ? 0 : -1)]] : [])));
  const ends = names.map((_, k) => t.runNode.length + t.count + k);
  // 태그를 붙이지 않은 것은 기본 태그다
  const tags = t.tagNames.includes('Layer0') ? t.tagNames : [...t.tagNames, 'Layer0'];
  return {
    ...t, ...same, tagNames: tags, tag: longer(t.tag, n, tags.indexOf('Layer0')), count: t.count + n, names: [...t.names, ...names], definitionNames: [...t.definitionNames, ...names],
    definition: Int32Array.from([...(t.definition as Int32Array), ...names.map((_, k) => t.definitionNames.length + k)]),
    runFirst: Uint32Array.from([...(t.runFirst as Uint32Array), ...ends]), runEnd: Uint32Array.from([...(t.runEnd as Uint32Array), ...ends.map((v) => v + 1)]),
  };
}
/** 노드마다의 정보도 그만큼. GUID는 이름과 차례로 짓는다: 다시 지어도 번호와 표시가 이어지게 */
export function infoOf(info: SkpTreeInfo, count: number, names: readonly string[]): SkpTreeInfo {
  const n = names.length;
  const eye = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  const { looseAxes, looseNodes, ...rest } = info;
  return {
    ...rest, ...(looseAxes && looseNodes ? { looseAxes, looseNodes } : {}),
    guid: [...info.guid, ...names.map((s, k) => `fit/${k}/${s}`)], attrs: longer(info.attrs, n, -1), size: longer(info.size, 3 * n), area: longer(info.area, n), locked: longer(info.locked, n),
    definitionDescription: [...info.definitionDescription, ...names.map(() => '')], definitionGuid: [...info.definitionGuid, ...names.map(() => '')], definitionAttrs: longer(info.definitionAttrs, n, -1),
    ...(info.volume && info.volume.length === count ? { volume: longer(info.volume, n, NaN) } : {}),
    ...(info.matrix && info.matrix.length === 16 * count ? { matrix: Float64Array.from([...info.matrix, ...names.flatMap(() => eye)]) } : {}),
  };
}
