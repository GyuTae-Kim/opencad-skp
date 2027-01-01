/**
 * 618차: 채울 벽 하나나 ㄱ자로 만나는 둘의 틀(순수 셈, DOM 없음) — 잰 벽에서 장이 놓일 수 있는 폭, 귀에서 두 벽이 차지하는 자리, 상판의 고리(기둥은 따낸다), 귀에 놓을 ㄱ자 장인가. 화면은 runview.ts, 나누는 셈은 runjob.ts, 짓는 것은 convert/cabs.ts다.
 * 전에는 벽을 하나씩 가장 좁은 폭의 곧은 것으로 채워 모음에서 합쳤고, 귀의 필러와 상판의 이음은 사람이 정했다.
 *
 * - X는 벽마다 잰 자리(fitjob.ts Walls의 수직 줄에서 오른쪽으로), y는 벽의 줄에서 방 쪽, 장면은 첫 벽의 X와 −y다. 옆 벽은 잰 귀의 각대로 돌려 놓는다(619차 — 그 벽의 장도 벽과 나란하다). 귀에서 옆 줄의 앞까지의 폭은 앞뒤의 깊이에 따라 달라 가장 넓은 데로 본다(reach). 귀에 ㄱ자 장을 놓으면 그 장이 직각이라 옆 벽을 직각으로 놓고, 옆 벽의 장을 벽이 가장 들어온 데까지 앞으로 민다
 * - 623차: 직각으로 놓은 옆 벽의 장은 뒤가 벽과 나란하지 않아 그 사이가 쐐기 모양으로 빈다. 그 폭을 자리마다 잰다(behind). 상판은 참 벽을 따라 깎아 그 위를 덮고, 상판이 없는 줄은 사람이 고르면 덮는 판을 더한다(coverRing)
 * - 재지 않은 귀의 각과 바닥은 곧은 것으로 보고 그렇다고 준다(guessed). 폭을 잰 높이에서 너무 먼 데는 모르는 것이라 폭을 주지 않는다
 * - 상판은 벽의 줄(배부름과 기움)을 따라 뒤와 옆을 깎은 고리다. 624차: 귀에서 만나는 벽은 그 벽의 배부름까지 따른다(lined — 전에는 기움만 따라, 배부른 옆 벽에서 상판과 필러가 걸리거나 떴다). 귀에서는 귀까지 가는 줄의 상판이 벽까지 가고 다른 줄의 것이 그 앞에 맞댄다
 * - 일의 양: 잰 점의 수, 장의 삼각형 수 × 꼭짓점의 수(ㄱ자인가)
 */
import { type BowAt, type Corner, freshCorner, Line, type N, type P2, type Site, Walls } from './fitjob';
import type { CabBody, RunAsk } from './protocol';

/** 벽 하나를 어떤 틀에 놓나: 장면의 오른쪽 · 방 쪽 · X와 y가 0인 자리, 장의 뒤를 벽의 줄에서 띄운 만큼 */
export type Frame = NonNullable<RunAsk['walls']>[number];
export type Guess = 'plumb' | 'corner' | 'floor';
export interface Wall {
  frame: Frame;
  walls: Walls;
  /** 왼쪽 벽과 오른쪽 벽의 X(가장 낮은 잰 높이, 벽의 줄에서). 귀 쪽이면 옆 벽의 줄이다 */
  ends: [number, number];
  guessed: Guess[];
  /** 619차: 귀가 직각보다 좁아진 만큼(방 쪽으로 1 갈 때 옆 벽이 들어온 만큼). 직각이거나 직각으로 놓았으면 0 */
  tilt: number;
  /** 623차: 직각으로 놓은 틀에서 이 벽이 기운 것: 귀의 X(at)에서 1 갈 때마다 방 쪽으로 by */
  skew?: { at: number; by: number };
}
/** 귀에서 이 벽을 따라, 옆 벽의 줄에서 front만큼 나온 앞면까지: 이 벽에서 deep만큼 나온 자리에서 */
export const reachAt = (front: number, deep: number, tilt: number): number => front * Math.hypot(1, tilt) + deep * tilt;
/** 0 ~ deep에서 가장 먼 것 */
export const reach = (front: number, deep: number, tilt: number): number => Math.max(reachAt(front, 0, tilt), reachAt(front, deep, tilt));
/** 잰 것 하나와, 재지 않았으면 곧은 벽의 폭 */
export interface WallAsk {
  site: Site | null;
  wide: number;
}
const least = (l: readonly number[]): number => l.reduce((m, v) => Math.min(m, v), Infinity);
const most = (l: readonly number[]): number => l.reduce((m, v) => Math.max(m, v), -Infinity);
const flat = (slope: number): Corner => ({ ...freshCorner(), deep: 1000, by: (0 - slope) * 1000 });

/** 재지 않은 것을 곧은 것으로 채운 벽. 폭은 두 높이에서 재지 않았으면 가장 좁은 것 하나로 본다. slopes: 틀에서 본 두 귀의 기움(null이면 모름) */
function settled({ site, wide }: WallAsk, top: number, slopes: readonly [N, N]): { site: Site; guessed: Guess[] } {
  const real = site && new Walls(site);
  const leans = !!real?.plumb;
  const level = !!real && real.floor(real.site.floor[0]?.x ?? 0, 'front') !== null && real.along('front', -Infinity, Infinity).length > 1;
  const guessed: Guess[] = site ? [...(leans ? [] : ['plumb' as const]), ...(slopes.includes(null) ? ['corner' as const] : []), ...(level ? [] : ['floor' as const])] : [];
  const widths = leans ? site!.widths : [0, top].map((z) => ({ z, w: wide, l: 0 }));
  return { site: { widths, corners: slopes.map((s) => flat(s ?? 0)) as [Corner, Corner], floor: level ? site!.floor : [0, wide].map((x) => ({ x, back: 0, front: 0 })), ceiling: site?.ceiling ?? [], bow: site?.bow ?? [], things: [], ...(site?.beside ? { beside: site.beside } : {}) }, guessed };
}
const heights = (w: Walls, z0: number, z1: number): number[] => [z0, ...w.heights(z0, z1), z1];
/** 벽의 줄에서 방 쪽으로 가장 나온 만큼 */
const bowOf = ({ bow }: Walls): number => (bow.known ? Math.max(0, most(bow.pts.map((p) => p[1]))) : 0);

/** at: 첫 벽의 어느 끝에서 옆 벽을 만나나(0 왼쪽, 1 오른쪽). top: 장이 가장 높이 가는 데. square: 옆 벽을 직각으로 놓는다(귀에 ㄱ자 장) */
export function framesOf(asks: readonly WallAsk[], at: 0 | 1, top: number, square = false): Wall[] {
  const [a, b] = asks as [WallAsk, WallAsk | undefined];
  const far = (1 - at) as 0 | 1;
  const slope = (w: WallAsk | undefined, k: 0 | 1): N => (w?.site ? new Walls(w.site).slope[k] : null);
  const both = (k: 0 | 1, own: N, corner: N): [N, N] => (k ? [own, corner] : [corner, own]);
  // 귀 하나를 두 벽에서 저마다 쟀을 수 있다: 첫 벽의 것이 먼저다. 어느 벽에서도 재지 않았으면 직각으로 본다
  const tilt = b ? (slope(a, at) ?? slope(b, far)) : slope(a, at);
  const first = settled(a, top, both(at, slope(a, far), tilt));
  const one = new Walls(first.site);
  const xs = [one.left(low(one), 0)!, one.right(low(one), 0)!] as [number, number];
  const main: Wall = { frame: { u: [1, 0], n: [0, -1], o: [0, 0], site: first.site, push: bowOf(one) }, walls: one, ends: xs, guessed: first.guessed, tilt: 0 };
  if (!b) return [main];
  const t = square ? 0 : (tilt ?? 0);
  main.tilt = t;
  // 옆 벽의 맞은 끝의 귀는 기운 옆 벽에서 잰 것이다: 직각으로 놓은 틀에서는 그만큼 더 기운다. 첫 벽과 만나는 귀는 그때 틀에서 직각이고, 돌려 놓으면 첫 벽도 같은 만큼 기울어 보인다
  const own = slope(b, at);
  // 재지 않은 귀는 옆 벽과 직각인 것으로 본다. 틀에서 본 맞은 벽은 귀의 각만큼 더 기울고, 벽의 줄이 비스듬해 X 0의 줄에서는 그만큼 멀다
  const skew = square ? (tilt ?? 0) : 0;
  const turned = skew ? ((own ?? 0) + skew) / (1 - (own ?? 0) * skew) : own;
  const long = (1 + (turned ?? 0) * skew) / Math.hypot(1, skew);
  const second = settled(skew ? { site: b.site && { ...b.site, widths: b.site.widths.map((x) => ({ ...x, w: x.w === null ? null : x.w * long })) }, wide: b.wide * long } : b, top, both(far, turned, t));
  if (skew && b.site && own === null && !second.guessed.includes('corner')) second.guessed.push('corner');
  const two = new Walls(second.site);
  const ys = [two.left(low(two), 0)!, two.right(low(two), 0)!] as [number, number];
  /** 옆 벽이 위로 가며 방 쪽으로 들어온 만큼 */
  const lean = (w: Walls, k: 0 | 1, x0: number): number => heights(w, 0, top).reduce((m, z) => { const x = k ? w.right(z, 0) : w.left(z, 0); return x === null ? m : Math.max(m, k ? x0 - x : x - x0); }, 0);
  main.frame.push += lean(two, far, ys[far]);
  // 귀에서 만나는 벽의 배부름을 서로 싣는다. 장이 앞으로 나온 만큼(push)은 가장 나온 데로 이미 셈했다
  const beside = lined(one, at, fromCorner(b.site, far, (ys[1] - ys[0]) / long));
  Object.assign(main, { walls: beside, frame: { ...main.frame, site: beside.site } });
  const other = lined(two, far, fromCorner(a.site, at, xs[1] - xs[0]));
  const push = lean(one, at, xs[at]) + (Math.max(0, skew) * (ys[1] - ys[0])) / (long * Math.hypot(1, skew)) + bowOf(two);
  if (t) {
    const [sin, cos] = [t / Math.hypot(1, t), 1 / Math.hypot(1, t)];
    const u: [number, number] = [0 - sin, at ? 0 - cos : cos];
    const frame: Frame = { u, n: at ? [0 - cos, sin] : [cos, sin], o: [xs[at] - ys[far] * u[0], 0 - ys[far] * u[1]], site: other.site, push };
    return [main, { frame, walls: other, ends: ys, guessed: second.guessed, tilt: t }];
  }
  const frame: Frame = at ? { u: [0, -1], n: [-1, 0], o: [xs[1], ys[0]], site: other.site, push } : { u: [0, 1], n: [1, 0], o: [xs[0], 0 - ys[1]], site: other.site, push };
  return [main, { frame, walls: other, ends: ys, guessed: second.guessed, tilt: 0, ...(skew ? { skew: { at: ys[far], by: skew } } : {}) }];
}
/** 배부름을 귀에서 잰 거리로. end: 그 벽의 어느 끝이 귀인가, wide: 그 벽의 폭 */
const fromCorner = (site: Site | null, end: 0 | 1, wide: number): BowAt[] => (site?.bow ?? []).map(({ x, out }) => ({ x: x === null ? null : end ? wide - x : x, out }));
/** 벽의 틀에 귀에서 만나는 벽의 배부름을 싣는다. at: 귀가 이 벽의 어느 끝인가 */
const lined = (w: Walls, at: 0 | 1, bow: BowAt[]): Walls => (new Line(bow.map((x) => [x.x, x.out])).known ? new Walls({ ...w.site, beside: at ? [w.site.beside?.[0] ?? [], bow] : [bow, w.site.beside?.[1] ?? []] }) : w);
const low = (w: Walls): number => least(w.site.widths.flatMap((x) => (x.z === null || x.w === null || x.l === null ? [] : [x.z])));

/** 높이 z0 ~ z1에 깊이 deep인 장이 놓일 수 있는 X. corner: 그 끝은 옆 벽의 장의 뒷줄까지다(own: 그 끝까지 가는 줄이라 깊은 데까지 비켜야 한다). 재지 않은 데에 걸리면 null */
export function rangeOf(wall: Wall, z0: number, z1: number, deep: number, corner: { at: 0 | 1; push: number; own?: boolean } | null): [number, number] | null {
  const { walls, ends, frame } = wall;
  const side = (k: 0 | 1): number | null => {
    if (corner?.at === k) { const by = corner.push * Math.hypot(1, wall.tilt) + (corner.own ? Math.max(0, wall.tilt) * (frame.push + deep) : 0); return k ? ends[1] - by : ends[0] + by; }
    const l = heights(walls, z0, z1).flatMap((z) => [0, ...walls.turns(k, 0, frame.push + deep), frame.push + deep].map((y) => (k ? walls.right(z, y) : walls.left(z, y))));
    return l.some((v) => v === null) ? null : k ? least(l as number[]) : most(l as number[]);
  };
  const [p, q] = [side(0), side(1)];
  return p === null || q === null ? null : [p, q];
}
/** 뒤벽의 줄에서 그 X의 벽까지(방 쪽이 +) */
const backAt = ({ walls, skew }: Wall, x: number): number => (walls.bow.at(x) ?? 0) + (skew ? skew.by * Math.abs(x - skew.at) : 0);
/** 623차: 그 X에서 장의 뒤가 벽에서 떨어진 거리 */
export const behind = (wall: Wall, x: number): number => wall.frame.push - backAt(wall, x);
/** 이보다 좁은 데는 덮는 판을 두지 않는다(mm): 끝이 바늘처럼 뾰족해진다 */
const TIP = 3;
/**
 * 장의 뒤와 벽 사이를 덮는 판의 고리들(X · y, 뒤 왼쪽부터). 3 mm보다 좁은 데에서 끊는다: 벽이 배불러 가운데가 좁으면 둘이 된다
 * end: 귀가 아닌 끝과 판의 높이. 그 끝의 벽이 비스듬하면 장의 뒤는 장보다 좁아, 그 벽까지만 간다(633차. 전에는 벽을 뚫었다)
 */
export function coverRings(wall: Wall, from: number, to: number, end?: { at: 0 | 1; z: number }): P2[][] {
  const own = [from, ...wall.walls.bow.within(from, to), to].map((x): P2 => [x, behind(wall, x)]);
  const spans: number[][] = [];
  let run: number[] = [];
  for (const [i, [x, g]] of own.entries()) {
    const was = own[i - 1];
    if (was && was[1] >= TIP !== g >= TIP) {
      const at = was[0] + ((x - was[0]) * (was[1] - TIP)) / (was[1] - g);
      if (run.at(-1) !== at) run.push(at);
      if (g < TIP) { spans.push(run); run = []; }
    }
    if (g >= TIP && run.at(-1) !== x) run.push(x);
  }
  spans.push(run);
  const deep = wall.frame.push;
  return spans.flatMap((xs): P2[][] => {
    if (xs.length < 2) return [];
    let ring: P2[] = [...xs.map((x): P2 => [x, backAt(wall, x)]), [xs.at(-1)!, deep], [xs[0]!, deep]];
    if (end) {
      const { walls } = wall;
      const at = (y: number): number | null => (end.at ? walls.right(end.z, y) : walls.left(end.z, y));
      // 벌어진 귀에서는 벽이 틀의 줄보다 뒤에 있다: 끝의 벽은 거기서도 그대로 이어진다
      const [near, next] = [at(0), at(1)];
      const line = (y: number): number | null => (y >= 0 ? at(y) : near === null || next === null ? null : near + (next - near) * y);
      const ys = [ring.reduce((m, p) => Math.min(m, p[1]), 0), ...(deep > 0 ? [0, ...walls.turns(end.at, 0, deep)] : []), deep];
      for (let k = 0; k + 1 < ys.length; k++) {
        const [y0, y1] = [ys[k]!, ys[k + 1]!];
        const [a, b] = [line(y0), line(y1)];
        if (y1 - y0 < 1e-6 || a === null || b === null) continue;
        /** 그 벽을 넘은 만큼 */
        const over = ([x, y]: P2): number => (end.at ? 1 : -1) * (x - a - ((b - a) * (y - y0)) / (y1 - y0)) - 0.05;
        ring = ring.flatMap((p, i) => { const q = ring[(i + 1) % ring.length]!; const [m, n] = [over(p), over(q)]; const cut: P2[] = m > 0 !== n > 0 ? [[p[0] + ((q[0] - p[0]) * m) / (m - n), p[1] + ((q[1] - p[1]) * m) / (m - n)]] : []; return m > 0 ? cut : [p, ...cut]; });
      }
    }
    const wide = ring.reduce((m, p) => Math.max(m, p[0]), -Infinity) - ring.reduce((m, p) => Math.min(m, p[0]), Infinity);
    return wide < 50 ? [] : [ring];
  });
}

/** 상판에서 따낼 기둥: 왼쪽 · 오른쪽 · 나온 깊이(여유까지 넣은 것) */
export interface Post { from: number; to: number; deep: number }
/** 상판 하나의 고리(X · y, 뒤 왼쪽부터 앞으로 돈다). from · to: 앞에서 본 두 끝, wallward: 그 끝이 벽까지 가나, z: 윗면의 높이 */
export function topRing(wall: Wall, from: number, to: number, wallward: readonly [boolean, boolean], deep: number, z: number, posts: readonly Post[] = [], /** 619차: 옆 상판의 앞에 맞대는 끝: 어느 끝이고, 그 앞이 옆 벽에서 얼마나 나왔나 */ butt: { at: 0 | 1; front: number } | null = null): P2[] {
  const { walls } = wall;
  const end = (k: 0 | 1, y: number): number => (butt?.at === k ? (k ? wall.ends[1] - reachAt(butt.front, Math.max(0, y), wall.tilt) : wall.ends[0] + reachAt(butt.front, Math.max(0, y), wall.tilt)) : wallward[k] ? ((k ? walls.right(z, Math.max(0, y)) : walls.left(z, Math.max(0, y))) ?? (k ? to : from)) : k ? to : from);
  /** 뒤의 귀: 벽이 비스듬하면 끝의 벽을 따라간 자리다 */
  const rear = (k: 0 | 1): number => { let x = end(k, 0); if (!wall.skew || !wallward[k]) return x; const [x0, by] = [x, end(k, 1) - x]; for (let i = 0; i < 8; i++) { const y = backAt(wall, x); x = y > 1 ? end(k, y) : x0 + by * y; } return x; };
  const [p, q] = [rear(0), rear(1)];
  const back: P2[] = [p, ...walls.bow.within(p, q), q].map((x) => [x, backAt(wall, x)]);
  // 기둥은 뒤의 변에서 네모로 따낸다. 끝에 걸친 것은 귀에서 따낸다
  let line = back;
  for (const post of [...posts].sort((a, b) => a.from - b.from)) {
    const [a, b] = [Math.max(p, post.from), Math.min(q, post.to)];
    // 기둥의 깊이는 벽에서 잰 것이다
    const deep = post.deep + (wall.skew ? wall.skew.by * (wall.skew.by > 0 ? Math.max : Math.min)(Math.abs(a - wall.skew.at), Math.abs(b - wall.skew.at)) : 0);
    if (b - a <= 0.05 || deep <= Math.max(backAt(wall, a), backAt(wall, b)) + 0.05) continue;
    const left = line.filter(([x]) => x < a - 0.05);
    const right = line.filter(([x]) => x > b + 0.05);
    line = [...left, ...(a > p + 0.05 ? [[a, backAt(wall, a)] as P2] : []), [a, deep], [b, deep], ...(b < q - 0.05 ? [[b, backAt(wall, b)] as P2] : []), ...right];
  }
  /** 옆 벽이 꺾이는 데: 뒤의 변보다 앞의 것만 */
  const bends = (k: 0 | 1, y: number): P2[] => (wallward[k] && butt?.at !== k ? walls.turns(k, Math.max(0, y), deep).map((v): P2 => [end(k, v), v]) : []);
  return [...line, ...bends(1, line.at(-1)![1]), [end(1, deep), deep], [end(0, deep), deep], ...bends(0, line[0]![1]).reverse()];
}

/** 앞의 한쪽 귀를 비운 ㄱ자 장: 방의 귀에 닿는 쪽(0 왼쪽, 1 오른쪽)과, 그 장이 벽을 따라 낸 두 다리의 깊이(long: 이 벽을 따라간 쪽의 깊이, side: 옆 벽을 따라간 쪽의 깊이) */
export interface Ell { at: 0 | 1; long: number; side: number }
const known = new WeakMap<CabBody, Ell | null>();
export function ellOf(body: CabBody): Ell | null {
  let got = known.get(body);
  if (got === undefined) known.set(body, (got = seek(body)));
  return got;
}
/** 비운 귀로 볼 가장 좁은 폭과 깊이(mm) */
const NOTCH = 150;
function seek({ tris, faces, nodes, irons }: CabBody): Ell | null {
  const iron = new Set(irons.flat());
  const hard = nodes.map((_, n) => { for (let k = n; k >= 0; k = nodes[k]![0]) if (iron.has(k)) return true; return false; });
  /** 누운 면을 위에서 본 삼각형 */
  const l: P2[][] = [];
  let at = 0;
  for (let k = 0; k < faces.length; k += 3) {
    for (let j = 0; j < faces[k + 2]!; j++, at += 9) {
      if (hard[faces[k + 1]!] || Math.abs(tris[at + 2]! - tris[at + 5]!) > 10 || Math.abs(tris[at + 2]! - tris[at + 8]!) > 10) continue;
      l.push([0, 3, 6].map((o): P2 => [tris[at + o]! / 1e4, tris[at + o + 1]! / 1e4]));
    }
  }
  if (!l.length) return null;
  const all = l.flat();
  const [x0, x1, y0, y1] = [least(all.map((p) => p[0])), most(all.map((p) => p[0])), least(all.map((p) => p[1])), most(all.map((p) => p[1]))];
  let best = null as (Ell & { area: number }) | null;
  for (const side of [0, 1] as const) {
    // 방의 귀가 side면 비운 데는 맞은쪽 앞이다. 그 귀에서 잰 거리로 본다
    const own = l.map((t) => t.map(([x, y]): P2 => [side ? x - x0 : x1 - x, y - y0]));
    for (const x of new Set(own.flat().map((p) => Math.round(10 * p[0]) / 10))) {
      if (x < NOTCH) continue;
      // [0, x]에 든 살의 가장 앞
      let front = Infinity;
      for (const t of own) t.forEach((p, i) => { const q = t[(i + 1) % 3]!; if (p[0] < x - 0.05) front = Math.min(front, p[1]); if ((p[0] - x) * (q[0] - x) < 0 && Math.min(p[0], q[0]) < x - 0.05) front = Math.min(front, p[1] + ((q[1] - p[1]) * (x - p[0])) / (q[0] - p[0])); });
      if (!Number.isFinite(front) || front < NOTCH || x > x1 - x0 - NOTCH || front > y1 - y0 - NOTCH) continue;
      if (!best || x * front > best.area) best = { at: side, long: y1 - y0 - front, side: x1 - x0 - x, area: x * front };
    }
  }
  if (!best || best.area < 0.1 * (x1 - x0) * (y1 - y0)) return null;
  const { area: _, ...ell } = best;
  void _;
  return ell;
}
