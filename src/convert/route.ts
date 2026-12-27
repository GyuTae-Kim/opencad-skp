/**
 * 624차: 원판에 앉힌 부품을 라우터로 깎는 길(순수 셈, DOM 없음) — 구멍 · 홈 · 따내기 · 바깥 자르기를 걸음의 차례로 낸다. 글로 적는 것은 gcode.ts, 화면은 app/routeview.ts다. 길이는 모두 mm이고 자리는 원판의 왼쪽 아래에서 잰다.
 *
 * - 차례: 구멍 → 막힌 홈과 따내기 → 뚫린 따내기 → 바깥. 바깥을 먼저 자르면 부품이 움직인다
 * - 위를 보는 면의 것만 판다. 뒤집어 놓은 부품은 뒷면이 위다. 아래를 보는 면의 것은 그 부품을 하나씩 뒤집어 놓고 따로 판다(flipsOf · only)
 * - 윤곽은 공구의 반지름만큼 밖으로, 따내기는 안으로 간다(offset.ts). 공구가 들어가지 않는 자리가 있으면 까닭(stops)을 주고 짓지 않는다. 뾰족한 귀는 고른 대로 한다: 짓지 않기 · 공구의 둥글기만큼 남기기 · 귀를 더 파기
 * - 판의 끝으로 트였거나 더 깊은 자리로 트인 홈은 그쪽으로 조금 더 나간다(openUp). 나가는 거리는 공구의 지름을 넘지 않는다: 이웃 부품은 지름보다 멀리 있어야 한다(close)
 * - 접시 자리와 V홈, 옆면의 것, 비스듬한 면은 하지 않는다. 무엇을 하지 않았는지는 부르는 쪽이 부품마다 말한다
 * - 두께는 사람이 잰 것이다. 홈의 깊이는 윗면에서 그린 그대로이고, 뚫는 것만 잰 두께를 따른다
 * - 일의 양: 부품마다 윤곽의 토막 수의 제곱 × (홈의 폭 ÷ 옆으로 옮기는 폭), 가까이 놓인 부품의 짝 수
 */
import type { PlateLoop, PlateMill } from '../app/protocol';
import type { P2 } from './dxf';
import { moved } from './nestdxf';
import { areaOf, between, boxOfAll, boxOfPart, distance, headingAt, inside, type Left, lengthOf, nearestOn, type Offset, offsetOf, pointAt, reversed } from './offset';
import { gap, type Part } from './outline';
import { chain } from './trims';

export interface RouteTool {
  kind: 'mill' | 'drill';
  no: number;
  d: number;
  /** 날의 길이 */
  flute: number;
  rpm: number;
  /** 깎는 이송과 내려가는 이송(mm/분) */
  feed: number;
  plunge: number;
  /** 한 번에 파는 깊이 */
  step: number;
  /** 드릴의 뾰족한 끝의 길이(평평하면 0) */
  tip: number;
  /** 625차: 끝밀이 비스듬히 들어가는 각(도). 없거나 0이면 곧게 */
  ramp?: number;
}
export interface RouteRules {
  /** 잰 두께, 받침판에 들어가는 깊이 */
  thick: number;
  through: number;
  /** 구멍마다의 공구(tools의 몇째). none: 뚫지 않기로 함, null: 고르지 않음 */
  hole(d: number, through: boolean): number | 'none' | null;
  pocket: number | null;
  cut: number | null;
  /** 홈에서 한 번에 옆으로 옮기는 폭 */
  aside: number;
  hold: 'tabs' | 'skin' | 'none';
  /** 다리의 수 · 폭 · 두께. under: 짧은 쪽이 이보다 작은 부품에만(null이면 모두) */
  tabs: { count: number; width: number; thick: number; under: number | null };
  skin: number;
  corner: 'stop' | 'leave' | 'bone';
  /** 내려 깎기(날이 벽의 겉에서 들어간다) */
  climb: boolean;
}
export interface RoutePart {
  size: readonly [length: number, width: number, thick: number];
  /** 앞면에서 본 고리들(mm, 두른 네모의 왼쪽 아래가 0, 0) */
  loops: readonly PlateLoop[];
  mills: readonly PlateMill[];
  /** 끝이 뾰족한 구멍(자리는 loops의 on째). depth: 곧은 데까지 */
  tips: readonly { on: number; d: number; depth: number; back: boolean }[];
}
export interface RouteSeat {
  part: number;
  x: number;
  y: number;
  turned: boolean;
  /** 뒤집어 놓았다: 뒷면이 위다 */
  over: boolean;
  half: boolean;
}
export type RouteWhat = 'hole' | 'pocket' | 'inner' | 'outer';
/** 짓지 못한 까닭. seat: 어느 부품인가, other: 이웃 부품 */
export type RouteStop =
  | { why: 'size' | 'lost'; seat: number }
  | { why: 'close'; seat: number; other: number; gap: number; need: number }
  /** 판의 끝으로 비스듬히 트인 홈을 끝까지 파면 공구가 이웃에 by만큼 닿는다 */
  | { why: 'reach'; seat: number; other: number; by: number }
  | { why: 'narrow' | 'sharp'; seat: number; what: RouteWhat; by: number; d: number }
  | { why: 'flute' | 'tip'; seat: number; tool: number; need: number }
  | { why: 'deep'; seat: number; need: number }
  | { why: 'hole'; seat: number; d: number; through: boolean }
  | { why: 'fit'; seat: number; d: number; tool: number }
  | { why: 'pocket' | 'cut' | 'aside'; seat: number }
  | { why: 'tabs'; seat: number };
export interface RouteOp {
  tool: number;
  what: RouteWhat;
  seat: number;
  /** 이어진 길. 비었으면 at에서 곧게 뚫는다 */
  path: Part[];
  at: P2;
  closed: boolean;
  /** 윗면에서 걸음마다 내려간 깊이(얕은 것부터) */
  zs: number[];
  /** 다리: 길을 따라 잰 구간과, 거기에서 남길 두께 위의 깊이 */
  tabs?: { at: [number, number][]; z: number };
  /** 드릴처럼 걸음마다 다 빼낸다 */
  peck?: true;
  /** 얇은 겹을 남겼다 */
  skin?: true;
}
export interface Routed {
  ops: RouteOp[];
  stops: RouteStop[];
  /** 귀에 남는 살: 부품과 가장 두꺼운 것 */
  lefts: { seat: number; what: RouteWhat; by: number; count: number }[];
}

/** 폭이 공구와 꼭 같은 홈을 받아들일 만큼(반지름에서) */
const TIGHT = 0.025;
/** 이보다 얇게 남는 귀는 말하지 않는다(잘게 나눠 그린 곡선의 꼭짓점) */
export const FAINT = 0.25;
/** 이웃과의 사이를 볼 때 봐줄 만큼 */
const SPARE = 0.02;
/** 뚫리지 않게 남길 가장 얇은 살 */
const FLOOR = 0.2;
/** 한 줄에 모아 도는 띠의 폭 */
const BAND = 150;
const SLACK = 2e-3;
const dot = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];
const add = (a: P2, b: P2, k = 1): P2 => [a[0] + b[0] * k, a[1] + b[1] * k];
const line = (a: P2, b: P2): Part => ({ a, b });

/** 위에서 판 것 하나 */
interface Feature {
  rings: Part[][];
  depth: number;
  through: boolean;
  round?: { c: P2; d: number };
}
interface Placed {
  outline: Part[] | null;
  tops: Feature[];
  /** 읽지 못한 고리가 있다 */
  lost: boolean;
}
/** 아래를 보는 면에도 팔 것이 있는가 */
export const hasDown = ({ mills, tips }: RoutePart, over: boolean): boolean => mills.some((m) => m.kind === 'pocket' && !!m.back !== over) || tips.some((t) => t.back !== over);
/** 뒤집어 놓고 따로 팔 부품들. over: 그 프로그램에서 놓는 쪽, seats: 그 부품들 */
export function flipsOf(parts: readonly RoutePart[], seats: readonly RouteSeat[]): { part: number; over: boolean; seats: number[] }[] {
  const out: { part: number; over: boolean; seats: number[] }[] = [];
  seats.forEach(({ part, over }, i) => {
    if (!hasDown(parts[part]!, over)) return;
    const had = out.find((x) => x.part === part && x.over === !over);
    if (had) had.seats.push(i);
    else out.push({ part, over: !over, seats: [i] });
  });
  return out;
}

function placedOf({ size: [l, w, t], loops, mills, tips }: RoutePart, { x, y, turned, over, half }: RouteSeat): Placed {
  let lost = false;
  const ringOf = (k: number, way: 1 | -1): Part[] => {
    const segs = (loops[k]?.segs ?? []).map((s) => moved(s, over, turned, [l, w], [x, y], half));
    // 고리는 어느 쪽으로든 적혀 있을 수 있고, 뒤집어 놓으면 도는 쪽도 바뀐다
    const got = segs.length ? (chain(segs, 1, SLACK) ?? chain(segs, -1, SLACK)) : null;
    if (!got) lost = true;
    return !got ? [] : areaOf(got) * way > 0 ? got : reversed(got);
  };
  const at = loops.findIndex((q) => q.layer === 'OUTLINE');
  const outline = at < 0 ? null : ringOf(at, 1);
  const tops = mills.flatMap((m): Feature[] => {
    if (m.kind === 'pocket' && !!m.back !== over) return [];
    const ring = ringOf(m.on, 1);
    const c = ring[0]?.round?.c;
    return [{ rings: [ring, ...(m.isles ?? []).map((k) => ringOf(k, -1))], depth: m.kind === 'hole' ? t : m.depth, through: m.kind === 'hole', ...(m.d !== undefined && !m.isles && c ? { round: { c, d: m.d } } : {}) }];
  });
  for (const m of tips) {
    if (m.back !== over) continue;
    const ring = ringOf(m.on, 1);
    const c = ring[0]?.round?.c;
    if (!c) { lost = true; continue; }
    tops.push({ rings: [ring], depth: m.depth, through: false, round: { c, d: m.d } });
  }
  return { outline: outline?.length ? outline : null, tops, lost };
}

/** 그 자리가 이 가공의 안인가 */
const within = ({ rings: [outer, ...isles] }: Feature, p: P2): boolean => inside(outer!, p) && !isles.some((l) => inside(l, p));
/** 곧은 변을 그 위에 놓인 다른 고리의 꼭짓점에서 나눈다: 변의 일부만 트였을 수 있다 */
function splitAt(ring: readonly Part[], others: readonly P2[]): Part[] {
  return ring.flatMap((p) => {
    if (p.round) return [p];
    const long = lengthOf(p);
    const l = others.flatMap((q) => { const { t, by } = nearestOn(p, q); return by < 0.05 && t * long > 0.05 && (1 - t) * long > 0.05 ? [t] : []; }).sort((a, b) => a - b);
    const cuts = [0, ...l.filter((t, i) => !i || (t - l[i - 1]!) * long > 0.05), 1];
    return cuts.slice(1).map((t, i) => between(p, cuts[i]!, t));
  });
}
/**
 * 트인 쪽으로 넓힌 자리. free: 벽이 아닌 변, deep: 더 깊은 자리로 트였다. 알 수 없으면 null
 * 벽은 제 방향으로 곧게 잇고, 트인 변은 by만큼 밖으로 옮긴다. 비스듬히 트인 홈은 두 벽이 다 끝나는 데까지 간다
 */
function openUp(f: Feature, outline: readonly Part[], others: readonly Feature[], by: number): { rings: Part[][]; free: boolean[][]; deep: boolean } | null {
  const [outer, ...isles] = f.rings as [Part[], ...Part[][]];
  const beyond = others.filter((o) => o !== f && (o.through || o.depth >= f.depth - 0.05));
  // 더 깊은 자리를 두른 섬은 섬이 아니다: 그 자리도 곧 판다
  const real = isles.filter((l) => !beyond.some((o) => { const [ring] = o.rings; const boxes = ring!.map(boxOfPart); return l.every((p) => distance(ring!, boxes, p.a, 1) < 0.1) && Math.abs(Math.abs(areaOf(ring!)) - Math.abs(areaOf(l))) < 0.02 * Math.abs(areaOf(l)) + 0.5; }));
  const ring = splitAt(outer, [...outline, ...beyond.flatMap((o) => o.rings.flat())].map((p) => p.a));
  let [deep, odd] = [false, false];
  const free = ring.map((p) => {
    const seen = (p.round ? [0.08, 0.5, 0.92] : [0.5]).map((t) => {
      const [m, [x, y]] = [pointAt(p, t), headingAt(p, t)];
      const q: P2 = [m[0] + y * 0.15, m[1] - x * 0.15];
      if (!inside(outline, q)) return 1;
      return beyond.some((o) => within(o, q)) ? 2 : 0;
    });
    if (seen.some((v) => !v !== !seen[0])) odd = true;
    if (seen.includes(2)) deep = true;
    return seen[0]! > 0;
  });
  if (odd) return null;
  const rest = real.map((l) => l.map(() => false));
  if (!free.includes(true)) return { rings: [ring, ...real], free: [free, ...rest], deep };
  if (!free.includes(false)) {
    const got = offsetOf([reversed(ring)], by);
    const big = got && got.loops.sort((a, b) => Math.abs(areaOf(b)) - Math.abs(areaOf(a)))[0];
    return big ? { rings: [reversed(big), ...real], free: [big.map(() => true), ...rest], deep } : null;
  }
  const n = ring.length;
  const start = ring.findIndex((_, i) => !free[i] && free[(i + n - 1) % n]);
  const [out, open]: [Part[], boolean[]] = [[], []];
  const put = (p: Part, on: boolean): void => { if (p.round || gap(p.a, p.b) > 1e-6) { out.push(p); open.push(on); } };
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (!free[i]) { put(ring[i]!, false); continue; }
    const run: P2[] = [ring[i]!.a];
    let j = k;
    for (; j < n && free[(start + j) % n]; j++) { const p = ring[(start + j) % n]!; const steps = p.round ? Math.max(2, Math.ceil(Math.abs(p.round.sweep) / 0.14)) : 1; for (let q = 1; q <= steps; q++) run.push(pointAt(p, q / steps)); }
    k = j - 1;
    const [a, b] = [run[0]!, run.at(-1)!];
    const [u, v] = [headingAt(ring[(i + n - 1) % n]!, 1), headingAt(ring[(start + j) % n]!, 0)];
    const away = run.slice(1).map((q, s): P2 => { const p = run[s]!; const l = gap(p, q) || 1; return [(q[1] - p[1]) / l, (p[0] - q[0]) / l]; });
    let to: P2[];
    if (run.length === 2 && Math.abs(u[0] * v[1] - u[1] * v[0]) < 0.02 && dot(u, v) < 0) {
      const end = Math.max(dot(a, u), dot(b, u)) + by;
      to = [add(a, u, end - dot(a, u)), add(b, u, end - dot(b, u))];
    } else {
      const [p, q] = [dot(u, away[0]!), 0 - dot(v, away.at(-1)!)];
      const mid = run.slice(1, -1).map((x, s): P2 => { const [m, o] = [away[s]!, away[s + 1]!]; return add(x, [m[0] + o[0], m[1] + o[1]], by / Math.max(0.2, 1 + dot(m, o))); });
      to = [p > 0.3 ? add(a, u, by / p) : add(a, away[0]!, by), ...mid, q > 0.3 ? add(b, v, 0 - by / q) : add(b, away.at(-1)!, by)];
    }
    [a, ...to, b].slice(1).forEach((q, s) => put(line(s ? to[s - 1]! : a, q), true));
  }
  return { rings: [out, ...real], free: [open, ...rest], deep };
}

/** 걸음마다의 깊이 */
const stepsTo = (deep: number, step: number): number[] => { const n = Math.max(1, Math.ceil(deep / step - 1e-6)); return Array.from({ length: n }, (_, k) => (deep * (k + 1)) / n); };
/** 닫힌 길을 그 토막의 t에서 시작하게 */
const from = (l: readonly Part[], i: number, t: number): Part[] => (t <= 0 ? [...l.slice(i), ...l.slice(0, i)] : t >= 1 ? from(l, (i + 1) % l.length, 0) : [between(l[i]!, t, 1), ...l.slice(i + 1), ...l.slice(0, i), between(l[i]!, 0, t)]);
/** 가장 긴 곧은 변의 가운데에서 시작한다: 들어간 자국이 귀에 남지 않는다 */
function fromMiddle(l: readonly Part[]): Part[] {
  let best = -1;
  l.forEach((p, i) => { if (!p.round && (best < 0 || lengthOf(p) > lengthOf(l[best]!))) best = i; });
  return best < 0 ? [...l] : from(l, best, 0.5);
}
/** 다리를 둘 구간들(길을 따라). 곧은 변의 안에 두고, 곧은 변이 없으면 호 위에. ok: 거기 두어도 되나(가운데와 두 끝의 점). 자리가 없으면 null */
export function tabsOn(path: readonly Part[], count: number, long: number, d: number, ok: (p: P2) => boolean = () => true): [number, number][] | null {
  const spans: { a: number; b: number; flat: boolean }[] = [];
  let total = 0;
  for (const p of path) { const l = lengthOf(p); spans.push({ a: total, b: total + l, flat: !p.round }); total += l; }
  // 한 줄을 시작점에서 나눈 두 토막은 저마다 본다
  const room = long + 2;
  if (total < count * (long + d) + room) return null;
  const fine = (at: number): boolean => [at - long / 2, at, at + long / 2].every((v) => { const k = Math.max(0, spans.findIndex((s) => v <= s.b)); const { a, b } = spans[k]!; return ok(pointAt(path[k]!, Math.max(0, Math.min(1, (v - a) / (b - a))))); });
  const some = spans.some((s) => s.flat && s.b - s.a > room);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const aim = ((i + 0.5) * total) / count;
    const low = Math.max(room / 2, (out.at(-1) ?? -Infinity) + long + d);
    const high = total - room / 2 - (count - 1 - i) * (long + d);
    /** 둘 수 있는 자리들: 변마다 겨눈 데에 가장 가까운 점에서 10 mm씩 */
    const seats = spans.flatMap((s): number[] => {
      const [p, q] = some ? [Math.max(low, s.a + room / 2), Math.min(high, s.b - room / 2)] : [Math.max(low, s.a), Math.min(high, s.b)];
      if ((some && !s.flat) || p > q) return [];
      const at = Math.max(p, Math.min(q, aim));
      return [at, ...Array.from({ length: Math.floor((q - p) / 10) + 1 }, (_, k) => p + 10 * k), q];
    }).sort((a, b) => Math.abs(a - aim) - Math.abs(b - aim));
    const at = seats.find(fine);
    if (at === undefined) return null;
    out.push(at);
  }
  return out.map((s) => [s - long / 2, s + long / 2]);
}

/** only: 'face'면 부품 하나를 뒤집어 놓고 위의 막힌 것만 판다(뚫린 것과 바깥은 이미 했다) */
export function* routeSteps(parts: readonly RoutePart[], seats: readonly RouteSeat[], rules: RouteRules, tools: readonly RouteTool[], only?: 'face'): Generator<void, Routed> {
  const [ops, stops, lefts]: [RouteOp[], RouteStop[], Routed['lefts']] = [[], [], []];
  const { thick: T, through } = rules;
  const placed = seats.map((s) => placedOf(parts[s.part]!, s));
  const boxes = placed.map((p) => boxOfAll((p.outline ?? []).map(boxOfPart)));
  const cutter = rules.cut === null ? null : tools[rules.cut]!;
  const near = [...seats.keys()].sort((a, b) => boxes[a]![0] - boxes[b]![0]);
  /** 상자가 by보다 가까운 이웃들(왼쪽 끝의 차례로 놓고 가까운 데만 본다) */
  const widest = boxes.reduce((m, b) => Math.max(m, b[2] - b[0]), 0);
  const rank = new Map(near.map((s, i) => [s, i]));
  const beside = (i: number, by: number): number[] => {
    const [out, b, at] = [[] as number[], boxes[i]!, rank.get(i)!];
    const take = (j: number): void => { const q = boxes[j]!; if (placed[j]!.outline && q[0] < b[2] + by && b[0] < q[2] + by && q[1] < b[3] + by && b[1] < q[3] + by) out.push(j); };
    for (let k = at - 1; k >= 0 && boxes[near[k]!]![0] >= b[0] - widest - by; k--) take(near[k]!);
    for (let k = at + 1; k < near.length && boxes[near[k]!]![0] < b[2] + by; k++) take(near[k]!);
    return out;
  };
  /** 길의 점들(호는 5°마다) */
  const spots = (l: readonly Part[]): P2[] => l.flatMap((p) => { const n = p.round ? Math.max(2, Math.ceil(Math.abs(p.round.sweep) / 0.09)) : 2; return Array.from({ length: n }, (_, k) => pointAt(p, k / n)); });

  for (const [seat, { outline, tops, lost }] of placed.entries()) {
    yield;
    if (!outline) { stops.push({ why: 'size', seat }); continue; }
    if (lost) { stops.push({ why: 'lost', seat }); continue; }
    const size = parts[seats[seat]!.part]!.size;
    /** 남는 벽을 고른 대로. 짓지 못하면 null */
    const judged = (got: Offset, what: RouteWhat, r: number, isFree: (l: Left) => boolean = () => false): Part[][] | null => {
      const real = got.lefts.filter((l) => l.by > FAINT && !isFree(l));
      const tight = real.find((l) => !l.corner);
      if (tight || !got.loops.length) { stops.push({ why: 'narrow', seat, what, by: tight?.by ?? Infinity, d: 2 * r }); return null; }
      if (!real.length) return got.loops;
      const by = real.reduce((m, l) => Math.max(m, l.by), 0);
      if (rules.corner === 'stop') { stops.push({ why: 'sharp', seat, what, by, d: 2 * r }); return null; }
      const loops = got.loops.map((l) => [...l]);
      let still = 0;
      let most = 0;
      for (const l of real) {
        // 귀를 더 파기: 길이 꺾이는 점에서 귀로 갔다가 돌아온다. 날이 귀의 끝에 꼭 닿는 데까지
        const own = rules.corner === 'bone' ? loops.find((x) => x.some((p) => gap(p.b, l.from) < 0.02)) : undefined;
        if (!own) { still++; most = Math.max(most, l.by); continue; }
        const i = own.findIndex((p) => gap(p.b, l.from) < 0.02);
        const p = own[i]!.b;
        const to = add(p, [l.at[0] - p[0], l.at[1] - p[1]], l.by / (l.by + r));
        own.splice(i + 1, 0, line(p, to), line(to, p));
      }
      if (still) lefts.push({ seat, what, by: most, count: still });
      return loops;
    };
    /** 꼭 맞는 홈이면 반지름을 조금 줄여 다시 본다 */
    const fitted = (rings: readonly (readonly Part[])[], r: number, isFree: (l: Left) => boolean = () => false): { got: Offset; r: number } | null => {
      const got = offsetOf(rings, r);
      if (got && got.loops.length && !got.lefts.some((l) => !l.corner && l.by > FAINT && !isFree(l)) && got.loops.every((l) => Math.abs(areaOf(l)) > 0.01 * l.reduce((s, p) => s + lengthOf(p), 0))) return { got, r };
      const again = offsetOf(rings, r - TIGHT);
      return again ? { got: again, r: r - TIGHT } : got && { got, r };
    };
    const ways = (l: Part[]): Part[] => (rules.climb ? l : reversed(l));
    const reaches = (tool: number, need: number): boolean => { if (need <= tools[tool]!.flute + 1e-6) return true; stops.push({ why: 'flute', seat, tool, need }); return false; };
    const held = Math.min(size[0], size[1]) < (rules.tabs.under ?? Infinity);
    /** 다리보다 얇은 데(턱이나 깊은 홈의 곁)에는 다리를 두지 않는다. 트인 홈은 공구의 지름까지 판 밖으로 나간다 */
    const weak = rules.hold !== 'tabs' ? [] : [seat, ...beside(seat, 2 * (cutter?.d ?? 0))].flatMap((j) => placed[j]!.tops.flatMap((f) => (!f.through && f.depth > T - rules.tabs.thick - 1e-6 ? [{ l: f.rings[0]!, b: f.rings[0]!.map(boxOfPart) }] : [])));
    const wide = tools.reduce((m, t) => Math.max(m, t.d), 0);
    const firm = (p: P2): boolean => !weak.some(({ l, b }) => distance(l, b, p, 1.5 * wide + 1) < 1.5 * wide + 1);
    /** 바깥이나 뚫린 따내기의 길 하나 */
    const loose = (l: Part[], what: 'inner' | 'outer', tool: number, hold: boolean): void => {
      const { d, step } = tools[tool]!;
      const path = ways(fromMiddle(l));
      const skin = hold && rules.hold === 'skin';
      const deep = skin ? T - rules.skin : T + through;
      if (!reaches(tool, deep)) return;
      const tabs = hold && rules.hold === 'tabs' && (what === 'inner' || held) ? tabsOn(path, rules.tabs.count, rules.tabs.width + d, d, firm) : undefined;
      if (tabs === null) return void stops.push({ why: 'tabs', seat });
      ops.push({ tool, what, seat, path, at: path[0]!.a, closed: true, zs: stepsTo(deep, step), ...(tabs ? { tabs: { at: tabs, z: T - rules.tabs.thick } } : {}), ...(skin ? { skin: true as const } : {}) });
    };
    /** 막힌 자리를 안쪽부터 넓혀 가며 판다 */
    const clear = (f: Feature, tool: number, what: 'pocket' | 'hole'): void => {
      const { d, step } = tools[tool]!;
      const R = d / 2;
      if (!(rules.aside > 0)) return void stops.push({ why: 'aside', seat });
      const over = Math.min(R, 1);
      const region = openUp(f, outline, tops, R + over);
      if (!region) return void stops.push({ why: 'lost', seat });
      const isFree = (l: Left): boolean => l.parts.every((k) => region.free[l.ring]?.[k]);
      const first = fitted(region.rings, R, isFree);
      if (!first) return void stops.push({ why: 'lost', seat });
      const outer = judged(first.got, what, first.r, isFree);
      if (!outer || !reaches(tool, f.depth)) return;
      const levels: Part[][][] = [outer];
      for (let k = 1; ; k++) {
        const next = offsetOf(region.rings, first.r + k * rules.aside);
        if (!next) return void stops.push({ why: 'lost', seat });
        if (!next.loops.length) break;
        levels.push(next.loops);
      }
      /** 바깥 고리에서 그 점에 가장 가까운 데 */
      const seek = (l: readonly Part[], p: P2): { i: number; t: number; by: number } => l.reduce((m, q, i) => { const got = nearestOn(q, p); return got.by < m.by ? { i, ...got } : m; }, { i: 0, t: 0, by: Infinity });
      const spent = new Set<Part[]>();
      const paths: Part[][] = [];
      for (let k = levels.length - 1; k >= 0; k--) for (const loop of levels[k]!) {
        if (spent.has(loop)) continue;
        spent.add(loop);
        const path = [...ways(thin(loop) ?? loop)];
        let tail = path.at(-1)!.b;
        for (let j = k - 1; j >= 0; j--) {
          const own = levels[j]!.map((l) => ({ l, ...seek(l, tail) })).sort((a, b) => a.by - b.by)[0]!;
          if (spent.has(own.l) || own.by > 1.05 * rules.aside + 0.05) break;
          spent.add(own.l);
          const l = ways(from(own.l, own.i, own.t));
          path.push(line(tail, l[0]!.a), ...l);
          tail = path.at(-1)!.b;
        }
        paths.push(path.filter((p) => p.round || gap(p.a, p.b) > 1e-6));
      }
      // 더 깊은 자리로 넘어간 만큼이 그 자리를 지나 다른 살을 깎지 않는지, 판 밖으로 나간 만큼이 이웃에 닿지 않는지
      // 귀를 더 판 자리는 일부러 벽을 파고든 것이라 보지 않는다
      const pts = [...first.got.loops, ...levels.slice(1).flat()].flatMap(spots);
      if (region.deep && pts.some((p) => Array.from({ length: 16 }, (_, k): P2 => [p[0] + (R - 0.06) * Math.cos((k * Math.PI) / 8), p[1] + (R - 0.06) * Math.sin((k * Math.PI) / 8)]).some((q) => inside(outline, q) && !within(f, q) && !tops.some((o) => o !== f && (o.through || o.depth >= f.depth - 0.05) && within(o, q)) && !walled(f, q)))) return void stops.push({ why: 'narrow', seat, what, by: Infinity, d });
      if (!only) for (const j of beside(seat, 2 * d)) { const l = placed[j]!.outline!; const b = l.map(boxOfPart); const far = pts.reduce((m, p) => (p[0] < boxes[seat]![0] || p[0] > boxes[seat]![2] || p[1] < boxes[seat]![1] || p[1] > boxes[seat]![3] ? Math.min(m, distance(l, b, p, 1e3)) : m), 1e3); if (far < R - SPARE) return void stops.push({ why: 'reach', seat, other: j, by: R - far }); }
      for (const path of paths) ops.push({ tool, what, seat, path, at: path[0]!.a, closed: gap(path[0]!.a, path.at(-1)!.b) < 1e-3, zs: stepsTo(f.depth, step) });
    };
    // ── 구멍 ──
    for (const f of tops) {
      if (only && f.through) continue;
      if (!f.through && f.depth > T - FLOOR) { stops.push({ why: 'deep', seat, need: f.depth }); continue; }
      if (!f.round) continue;
      const { c, d } = f.round;
      const tool = rules.hole(d, f.through);
      if (tool === null) { if (!stops.some((s) => s.why === 'hole' && Math.abs(s.d - d) < 0.05 && s.through === f.through)) stops.push({ why: 'hole', seat, d, through: f.through }); continue; }
      if (tool === 'none') continue;
      const one = tools[tool]!;
      const same = Math.abs(one.d - d) <= 0.1;
      if (one.kind === 'drill' ? !same : one.d > d + 0.1) { stops.push({ why: 'fit', seat, d, tool }); continue; }
      if (same) {
        const tip = one.kind === 'drill' ? one.tip : 0;
        const deep = f.through ? T + through + tip : f.depth + tip;
        if (!f.through && deep > T - FLOOR) { stops.push({ why: 'tip', seat, tool, need: deep }); continue; }
        if (reaches(tool, deep)) ops.push({ tool, what: 'hole', seat, path: [], at: c, closed: false, zs: stepsTo(deep, one.step), peck: true });
      } else if (!f.through) clear(f, tool, 'hole');
      else {
        const got = offsetOf(f.rings, one.d / 2);
        if (!got?.loops.length) { stops.push({ why: 'narrow', seat, what: 'hole', by: Infinity, d: one.d }); continue; }
        // 가운데에 조각이 남으면 따내기와 같다
        if (d > 2 * one.d + 0.05) loose(got.loops[0]!, 'inner', tool, true);
        else if (reaches(tool, T + through)) { const path = ways(got.loops[0]!); ops.push({ tool, what: 'hole', seat, path, at: path[0]!.a, closed: true, zs: stepsTo(T + through, one.step) }); }
      }
    }
    // ── 홈 ──
    for (const f of tops) if (!f.round && !f.through && f.depth <= T - FLOOR) { if (rules.pocket === null) { if (!stops.some((s) => s.why === 'pocket')) stops.push({ why: 'pocket', seat }); break; } clear(f, rules.pocket, 'pocket'); }
    if (only) continue;
    if (!cutter) { if (!stops.some((s) => s.why === 'cut')) stops.push({ why: 'cut', seat }); continue; }
    const R = cutter.d / 2;
    // ── 뚫린 따내기 ──
    for (const f of tops) {
      if (f.round || !f.through) continue;
      const first = fitted(f.rings, R);
      if (!first) { stops.push({ why: 'lost', seat }); continue; }
      const loops = judged(first.got, 'inner', first.r);
      const slug = !!loops && !!offsetOf(f.rings, 2 * R)?.loops.length;
      for (const l of loops ?? []) loose(l, 'inner', rules.cut!, slug);
    }
    // ── 바깥 ──
    const around = offsetOf([reversed(outline)], R);
    if (!around) { stops.push({ why: 'lost', seat }); continue; }
    const loops = judged(around, 'outer', R);
    for (const l of loops ?? []) loose(l, 'outer', rules.cut!, true);
    // ── 이웃 ──
    const mine = spots(outline);
    const [ownBoxes, need] = [outline.map(boxOfPart), cutter.d];
    for (const j of beside(seat, need)) {
      if (j < seat) continue;
      const l = placed[j]!.outline!;
      const b = l.map(boxOfPart);
      const far = Math.min(mine.reduce((m, p) => Math.min(m, distance(l, b, p, m)), need), spots(l).reduce((m, p) => Math.min(m, distance(outline, ownBoxes, p, m)), need));
      if (far < need - SPARE) stops.push({ why: 'close', seat, other: j, gap: far, need });
    }
  }
  if (rules.hold === 'tabs') shareTabs(ops, tools, rules.tabs.width);
  return { ops: ordered(ops, tools.length), stops, lefts };
}
/**
 * 이웃의 다리를 끊지 않게 한다: 부품 사이가 공구의 지름만큼이면 두 부품의 길이 한 줄이라, 나중에 도는 쪽이 먼저 남긴 다리를 잘라 버린다. 다리에 닿는 데에서는 함께 든다
 * 일의 양: 다리의 수 × 그 가까이를 지나는 길의 길이
 */
function shareTabs(ops: readonly RouteOp[], tools: readonly RouteTool[], width: number): void {
  const outer = ops.filter((o) => o.what === 'outer');
  const boxes = outer.map((o) => boxOfAll(o.path.map(boxOfPart)));
  /** 다리 하나: 길의 가운데 줄에서 남는 토막 */
  const bars = outer.flatMap((o, i) => (o.tabs?.at ?? []).map(([a, b]) => { const mid = (a + b) / 2; return { i, z: o.tabs!.z, parts: slice(o.path, mid - width / 2, mid + width / 2), r: tools[o.tool]!.d / 2 }; }));
  outer.forEach((o, i) => {
    const r = tools[o.tool]!.d / 2;
    const more: [number, number][] = [];
    for (const bar of bars) {
      if (bar.i === i) continue;
      const b = boxOfAll(bar.parts.map(boxOfPart));
      const by = r + bar.r;
      if (boxes[i]![0] > b[2] + by || b[0] > boxes[i]![2] + by || boxes[i]![1] > b[3] + by || b[1] > boxes[i]![3] + by) continue;
      const near = bar.parts.map(boxOfPart);
      let from = 0;
      for (const p of o.path) {
        const long = lengthOf(p);
        const n = Math.ceil(long / 0.5);
        const q = boxOfPart(p);
        if (!(q[0] > b[2] + by || b[0] > q[2] + by || q[1] > b[3] + by || b[1] > q[3] + by)) for (let k = 0; k < n; k++) {
          if (distance(bar.parts, near, pointAt(p, (k + 0.5) / n), by) >= by - 0.05) continue;
          const [s, t] = [from + (k * long) / n, from + ((k + 1) * long) / n];
          const last = more.at(-1);
          if (last && Math.abs(s - last[1]) < 1e-6) last[1] = t;
          else more.push([s, t]);
        }
        from += long;
      }
    }
    if (!more.length) return;
    const all = [...(o.tabs?.at ?? []), ...more].sort((a, b) => a[0] - b[0]).reduce<[number, number][]>((l, x) => { const last = l.at(-1); if (last && x[0] <= last[1] + 0.5) last[1] = Math.max(last[1], x[1]); else l.push([...x]); return l; }, []);
    o.tabs = { at: all, z: bars[0]!.z };
  });
}
/** 길의 s0 ~ s1 */
export function slice(path: readonly Part[], s0: number, s1: number): Part[] {
  let from = 0;
  return path.flatMap((p) => { const long = lengthOf(p); const [a, b] = [(s0 - from) / long, (s1 - from) / long]; from += long; return b <= 0 || a >= 1 ? [] : [between(p, Math.max(0, a), Math.min(1, b))]; });
}
/** 폭이 공구와 같은 홈: 두 줄이 겹친 고리는 가운데 줄 하나로 */
function thin(l: readonly Part[]): Part[] | null {
  const total = l.reduce((s, p) => s + lengthOf(p), 0);
  if (Math.abs(areaOf(l)) > 0.03 * total || l.length !== 4 || l.some((p) => p.round)) return null;
  const k = lengthOf(l[0]!) > lengthOf(l[1]!) ? 1 : 0;
  return lengthOf(l[k]!) + lengthOf(l[k + 2]!) < 0.5 * total ? [line(pointAt(l[k]!, 0.5), pointAt(l[k + 2]!, 0.5))] : null;
}
/** 벽에 붙은 점인가(반올림만큼) */
const walled = (f: Feature, p: P2): boolean => f.rings.some((l) => l.some((q) => nearestOn(q, p).by < 0.08));
const STAGE: Readonly<Record<RouteWhat, number>> = { hole: 0, pocket: 1, inner: 2, outer: 3 };
/** 차례: 하는 일 → 공구 → 띠마다 오가며 */
function ordered(ops: RouteOp[], tools: number): RouteOp[] {
  const key = (o: RouteOp): number => STAGE[o.what] * tools + o.tool;
  const band = (o: RouteOp): number => Math.floor(o.at[0] / BAND);
  return ops.map((o, i) => ({ o, i })).sort((p, q) => key(p.o) - key(q.o) || band(p.o) - band(q.o) || (band(p.o) % 2 ? q.o.at[1] - p.o.at[1] : p.o.at[1] - q.o.at[1]) || p.i - q.i).map((x) => x.o);
}
/** 한 번 도는 길의 길이 */
export const pathOf = ({ path }: Pick<RouteOp, 'path'>): number => path.reduce((s, p) => s + lengthOf(p), 0);
