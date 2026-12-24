/**
 * 564차: 판 부품의 옆면 구멍 — 옆면을 이루는 곧은 면에서 안으로 곧게 들어간 둥근 구멍(다보·연결 철물 자리)의 자리·지름·깊이(순수 셈). plates.ts가 옆면에 덮인 면이 있는 판에서만 부른다.
 *
 * - 입구: 바깥 윤곽의 곧은 토막 위에 선 옆면의 안쪽 고리 가운데 원인 것. 원·호로 그린 것이거나, 곡선 번호가 없어도 원으로 그렸던 것이 분명한 다각형(guessRounds와 같은 규칙)이다.
 * - 벽: 입구에서 이어지고 꼭짓점이 모두 그 원통 위에 있는 면. 깊이는 벽이 닿은 가장 깊은 곳이다.
 * - 끝: 평평한 바닥이거나, 다른 구멍·홈·맞은편 옆면으로 트인 곳(연결 철물의 옆 구멍은 윗면의 큰 구멍에서 끝난다). 뾰족하거나 안에서 좁아지는 구멍은 넣지 않는다.
 *   567차: 선으로 나눠 그린 면은 한 면으로 보고(sheetsOf), 끝 너머의 면이 원통 안에 들었어도 이어 가서 원통 밖으로 나가면 거기서 만난 다른 홈이다(홈의 벽이 구멍의 가운데를 지나는 것).
 * - 567차: 끝이 둥근 홈(도미노·긴 구멍): 입구의 고리가 넓은 면에 나란한 곧은 줄 둘과 같은 반지름의 반원 둘이면, 원의 가운데 한 점을 두 반원의 가운데를 이은 토막으로 바꿔 같은 규칙으로 본다. 길이는 둥근 끝에서 끝까지다.
 * - 579차: 모퉁이가 둥근 네모 자리(둥근 날로 판 장부 구멍): 입구의 고리가 넓은 면에 나란한 네모이고 모퉁이가 같은 반지름의 사분원이면(몇 개만 둥글어도), 원통 대신 그 네모의 둘레까지의 거리로 같은 규칙을 본다. Slot.corners가 모퉁이마다의 반지름이다. 모두 각진 네모는 slots.ts가 본다.
 * - 573차: 끝이 뾰족한 구멍(원뿔의 밑이 벽의 끝과 꼭 맞고 깊은 쪽이 한 점이거나 아주 작은 평면인 것)은 곧은 데까지의 깊이와 뾰족한 끝까지의 깊이를 함께, 입구가 원뿔로 벌어진 구멍(접시 자리)은 입구의 지름을 함께 둔다.
 *   접시 자리는 양쪽 입구가 모두 벌어졌으면 읽지 않는다. 뚫린 구멍의 벌어진 쪽이 구멍의 a다.
 * - 넣지 않은 것(기울어진 구멍, 벽 없이 원뿔뿐인 것, 휜 옆면이나 안쪽 구멍의 벽에 난 것)은 부르는 쪽이 지금처럼 「있다」고만 적는다: used에 그 면이 없다. 네모난 홈과 구멍은 slots.ts(566차)가 본다.
 */
import { angleOf, POINT } from './carves';
import { areaOf, cached, cross, dot, edgeKey, type Faces, type Fit, fitCurve, gap, guessRounds, type Net, off, type Part, rings, type Tols, traced, trisOf, turn, unit } from './outline';
import type { P2 } from './dxf';
import type { V3 } from './remesh';
import type { Slot } from './slots';

/** 옆면 구멍 하나(장면 단위, 돌려 맞춘 평면 좌표) */
export interface Bore {
  /** 입구와 끝의 가운데 */
  a: P2;
  b: P2;
  r: number;
  /** 가운데의 높이(부르는 쪽의 high) */
  z: number;
  /** 바깥 윤곽의 몇째 토막 */
  part: number;
  /** 맞은편 옆면까지 뚫렸다 */
  through: boolean;
  /** 이미 넣은 관통 구멍을 맞은편에서 본 것 */
  again: boolean;
  /** 570차: 다른 홈·구멍과 이어진 것(joins.ts) — 깊이는 옆면에서 잰다 */
  joined?: true;
  /** 573차: 뾰족한 끝까지의 깊이(b는 곧은 데의 끝)와 원뿔의 각(도) */
  tip?: { deep: number; angle: number };
  /** 573차: 입구(a)의 접시 자리: 입구의 반지름, 원뿔이 끝나는 깊이, 각 */
  sink?: { r: number; deep: number; angle: number };
}

/** 면의 변마다: 두 끝과 맞은편 면(하나가 아니면 -1) */
export function eachEdge(net: Net, f: number, see: (i: number, j: number, key: number, other: number) => void): void {
  const rim = net.rim.get(f)!;
  for (let k = 0; k < rim.length; k += 2) {
    const key = edgeKey(rim[k]!, rim[k + 1]!);
    const at = net.at.get(key)!;
    see(rim[k]!, rim[k + 1]!, key, at.length !== 2 ? -1 : at[0] === f ? at[1]! : at[0]!);
  }
}

/** 567차: 선으로 나눠 그린 면은 한 면으로 본다 — 변으로 이어지고 같은 평면에서 같은 쪽을 보는 면들(그 면도 든다) */
export function sheetsOf(faces: Faces, net: Net, sign: ReadonlyMap<number, number>, tol: number): (f: number) => readonly number[] {
  const of = new Map<number, number[]>();
  return (seed) => {
    let got = of.get(seed);
    if (got) return got;
    const [n, c, s] = [faces.n[seed]!, faces.c[seed]!, sign.get(seed)!];
    const all = new Set([seed]);
    for (const f of all)
      eachEdge(net, f, (_i, _j, _key, g) => {
        if (g >= 0 && !all.has(g) && !of.has(g) && s * sign.get(g)! * dot(n, faces.n[g]!) > 0.99 && faces.lies(g, n, c, tol)) all.add(g);
      });
    got = [...all];
    for (const f of all) of.set(f, got);
    return got;
  };
}

const NONE: readonly number[] = [];
/** 점이 놓인 곧은 토막의 번호(없으면 -1). 칸이 토막의 평균 길이라 토막마다 담는 칸은 평균 몇 개다 */
export function partAt(parts: readonly Part[], tol: number): (p: P2) => number {
  const straight = parts.flatMap((p, i) => (p.round ? [] : [i]));
  const size = Math.max(straight.reduce((s, i) => s + gap(parts[i]!.a, parts[i]!.b), 0) / (straight.length || 1), 4 * tol);
  const cells = new Map<number, number[]>();
  const key = (x: number, y: number): number => (x + 0x2000000) * 0x4000000 + y;
  for (const i of straight) {
    const { a, b } = parts[i]!;
    const n = 2 * Math.ceil(gap(a, b) / size) || 1;
    for (let k = 0; k <= n; k++) {
      const at = key(Math.floor((a[0] + ((b[0] - a[0]) * k) / n) / size), Math.floor((a[1] + ((b[1] - a[1]) * k) / n) / size));
      const l = cells.get(at);
      if (!l) cells.set(at, [i]);
      else if (l[l.length - 1] !== i) l.push(i);
    }
  }
  return (p) => {
    const [x, y] = [Math.floor(p[0] / size), Math.floor(p[1] / size)];
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const k of cells.get(key(i, j)) ?? NONE) {
          const { a, b } = parts[k]!;
          const l = gap(a, b);
          const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l;
          if (t >= -tol && t <= l + tol && off(p, a, b) <= tol) return k;
        }
    return -1;
  };
}

export interface BoreAsk {
  /** 옆면(곧게 선 면)과, 겉면에 덮인 면. veil: 덮인 면 가운데 거의 곧아 옆면으로 본 것 */
  wall: readonly number[];
  inner: readonly number[];
  veil: ReadonlySet<number>;
  /** 면마다 바깥을 보는 쪽 */
  sign: ReadonlyMap<number, number>;
  /** 바깥 윤곽(돌려 맞춘 좌표) */
  outline: readonly Part[];
  /** 두께 방향 */
  up: V3;
  flat: (p: V3) => P2;
  high: (p: V3) => number;
  /** 한 자리로 볼 거리 */
  level: number;
  mm: number;
  /** 같은 평면으로 이어진 면들(sheetsOf) */
  sheet: (f: number) => readonly number[];
  /** 584차: 비스듬한 바깥 옆면(연귀로 자른 끝, 모깎기) → 그것이 놓인 바깥 윤곽의 토막 */
  skirt: ReadonlyMap<number, number>;
}

/** 입구의 고리가 둥근 것이면 그 반지름과 가운데 토막의 두 끝(원이면 같은 점, 끝이 둥근 홈이면 두 반원의 가운데 — 변을 따라간 차례) */
export function mouthOf(parts: readonly Part[], tol: number): { r: number; c: P2; e: P2 } | null {
  const arcs = parts.flatMap((p) => (p.round ? [p.round] : []));
  if (parts.length === 1 && arcs.length) return { r: arcs[0]!.r, c: arcs[0]!.c, e: arcs[0]!.c };
  if (parts.length !== 4 || arcs.length !== 2 || !!parts[0]!.round !== !!parts[2]!.round) return null;
  const [x, y] = arcs as [(typeof arcs)[0], (typeof arcs)[0]];
  const r = (x.r + y.r) / 2;
  // 반원이면 두 끝이 가운데의 바로 위아래에 있다(곧은 줄은 넓은 면에 나란하다)
  const half = parts.every(({ a, b, round }) => (round ? Math.abs(Math.abs(a[1] - b[1]) - 2 * r) <= tol && Math.abs(a[0] - round.c[0]) <= tol && Math.abs(b[0] - round.c[0]) <= tol : Math.abs(a[1] - b[1]) <= tol));
  if (!half || Math.abs(x.r - y.r) > tol || Math.abs(x.c[1] - y.c[1]) > tol || Math.abs(x.c[0] - y.c[0]) <= 2 * tol) return null;
  return x.c[0] < y.c[0] ? { r, c: x.c, e: y.c } : { r, c: y.c, e: x.c };
}

/**
 * 579차: 고리가 네모이고(변은 두 축에 나란하다) 모퉁이의 몇이나 모두가 사분원이면 그 네모와, 모퉁이마다의 반지름(−−, +−, ++, −+ 차례. 각졌으면 0).
 * 둥근 것들의 반지름은 같아야 한다(한 날로 판 자리)
 */
export function cornered(parts: readonly Part[], tol: number): { box: readonly [number, number, number, number]; r: [number, number, number, number] } | null {
  const lines = parts.filter((p) => !p.round);
  // 두께 쪽으로 선 끝이 둥근 홈: 곧은 두 벽이 서 있고 위아래가 반원이다(누운 것은 mouthOf가 읽는다)
  const [wall, over] = lines;
  if (lines.length === 2 && parts.length === 4 && !parts[0]!.round === !parts[2]!.round) {
    const r = Math.abs(wall!.a[0] - over!.a[0]) / 2;
    const mid = (wall!.a[0] + over!.a[0]) / 2;
    const [low, high] = [Math.min(wall!.a[1], wall!.b[1]), Math.max(wall!.a[1], wall!.b[1])];
    const same = (a: number, b: number): boolean => Math.abs(a - b) <= tol;
    const ok = r > tol && lines.every(({ a, b }) => same(a[0], b[0]) && same(Math.min(a[1], b[1]), low) && same(Math.max(a[1], b[1]), high)) && parts.every(({ round }) => !round || (same(round.r, r) && same(round.c[0], mid) && (same(round.c[1], low) || same(round.c[1], high))));
    return ok ? { box: [mid - r, low - r, mid + r, high + r], r: [r, r, r, r] } : null;
  }
  if (lines.length !== 4 || parts.length > 8) return null;
  const [x0, y0, x1, y1] = lines.reduce(([x, y, u, v], { a, b }) => [Math.min(x!, a[0], b[0]), Math.min(y!, a[1], b[1]), Math.max(u!, a[0], b[0]), Math.max(v!, a[1], b[1])], [Infinity, Infinity, -Infinity, -Infinity]) as [number, number, number, number];
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= tol;
  if (x1 - x0 <= 2 * tol || y1 - y0 <= 2 * tol) return null;
  if (!lines.every(({ a, b }) => (near(a[0], b[0]) && (near(a[0], x0) || near(a[0], x1))) || (near(a[1], b[1]) && (near(a[1], y0) || near(a[1], y1))))) return null;
  const r: [number, number, number, number] = [0, 0, 0, 0];
  for (const { a, b, round } of parts) {
    if (!round) continue;
    const { c, r: own } = round;
    const [right, top] = [near(c[0], x1 - own), near(c[1], y1 - own)];
    if ((!right && !near(c[0], x0 + own)) || (!top && !near(c[1], y0 + own))) return null;
    // 모퉁이의 두 끝은 가운데의 바로 옆과 바로 위아래다
    const beside = (p: P2, q: P2): boolean => near(p[1], c[1]) && near(p[0], right ? x1 : x0) && near(q[0], c[0]) && near(q[1], top ? y1 : y0);
    const k = top ? (right ? 2 : 3) : right ? 1 : 0;
    if (r[k] || (!beside(a, b) && !beside(b, a))) return null;
    r[k] = own;
  }
  const most = r.reduce((m, x) => Math.max(m, x), 0);
  return r.some((v) => v && most - v > tol) ? null : { box: [x0, y0, x1, y1], r };
}

/** 573차: 벌어진 입구의 원뿔 */
interface Flare {
  r: number;
  deep: number;
  faces: ReadonlySet<number>;
  /** 구멍의 벽과 만나는 변(두 끝과 열쇠) */
  edges: readonly [number, number, number][];
}

export function boresOf(faces: Faces, net: Net, ask: BoreAsk, { tol, roundTol }: Tols): { bores: Bore[]; slots: Slot[]; used: Set<number> } {
  const { sign, up, flat, high, level, mm } = ask;
  const pt = net.weld.p;
  const bores: Bore[] = [];
  const slots: Slot[] = [];
  const used = new Set<number>();
  const side = new Set(ask.wall);
  const on = partAt(ask.outline, level);
  const partOf = (i: number, j: number): number => on(flat([(pt[i]![0] + pt[j]![0]) / 2, (pt[i]![1] + pt[j]![1]) / 2, (pt[i]![2] + pt[j]![2]) / 2]));
  // 덮인 면과 변을 함께 쓰는, 바깥 윤곽 위의 옆면을 윤곽의 토막마다 모은다(옆면을 선으로 나눠 그렸어도 한 구멍으로)
  const groups = new Map<number, Set<number>>();
  for (const g of [...ask.inner, ...ask.veil])
    eachEdge(net, g, (i, j, _, f) => {
      if (!side.has(f)) return;
      const part = partOf(i, j);
      if (part < 0) return;
      const l = groups.get(part);
      if (l) l.add(f);
      else groups.set(part, new Set([f]));
    });
  /** 구멍마다의 일(접시 자리가 있는 것부터 — 뚫린 구멍을 맞은편에서 먼저 읽으면 접시 자리가 빠진다)과, 접시 자리의 면 → 그 일 */
  const jobs: { sunk: boolean; go: () => void }[] = [];
  const flared = new Map<number, number>();
  for (const [part, found] of [...groups].sort((a, b) => a[0] - b[0])) {
    let first = -1;
    for (const f of found) if (first < 0 || faces.area[f]! > faces.area[first]!) first = f;
    const s = sign.get(first)!;
    const n: V3 = [s * faces.n[first]![0], s * faces.n[first]![1], s * faces.n[first]![2]];
    const u = unit(cross(up, n));
    const o = faces.c[first]!;
    const from = (p: V3): V3 => [p[0] - o[0], p[1] - o[1], p[2] - o[2]];
    const q = cached((i) => [dot(u, from(pt[i]!)), dot(up, from(pt[i]!))]);
    /** 옆면에서 바깥으로 나온 거리(안쪽은 −) */
    const out = (i: number): number => dot(n, from(pt[i]!));
    const group = new Set([...found].filter((f) => faces.lies(f, n, o, level)));
    // 옆면에 그은 선이 구멍에 꼭 닿으면 그 너머의 면은 벽과 변을 함께 쓰지 않는다 — 같은 평면으로 이어진 면을 다 모아야 입구가 안쪽 고리로 남는다(569차)
    for (const f of [...group]) for (const g of ask.sheet(f)) if (side.has(g)) group.add(g);
    const tri: number[] = [];
    for (const f of group) for (const v of trisOf(faces, net, f)) tri.push(v);
    const fits = new Map<number, Fit>();
    const fit = (c: number | undefined): Fit | undefined => {
      if (c === undefined) return undefined;
      let x = fits.get(c);
      if (!x) fits.set(c, (x = fitCurve(net.curves[c]!, (i) => Math.abs(out(i)) <= level, q, roundTol)));
      return x;
    };
    for (const loop of rings(tri, q, tol) ?? []) {
      if (areaOf(loop.map(q)) >= 0) continue;
      const ring = traced(loop, q, (i, j) => net.curve.get(edgeKey(i, j)), fit, { tol, roundTol });
      guessRounds([ring], mm, roundTol);
      const boxy = ring.parts.some((p) => p.round) ? cornered(ring.parts, level) : null;
      const round = boxy ? { r: boxy.r.reduce((m, x) => Math.max(m, x), 0), c: [boxy.box[0], boxy.box[1]] as P2, e: [boxy.box[2], boxy.box[3]] as P2 } : mouthOf(ring.parts, level);
      if (!round) continue;
      const { c, e } = round;
      const [me, sink] = [jobs.length, c === e ? flare(loop, c, round.r) : null];
      const r = sink?.r ?? round.r;
      for (const f of sink?.faces ?? []) flared.set(f, me);
      jobs.push({ sunk: !!sink, go: () => drill(me, loop, r, c, e, round.r, sink, boxy?.r) });
    }

    /** 573차: 입구의 원에서 가운데가 같은 더 작은 원으로 좁아지는 원뿔: 그 원의 반지름과 깊이, 면과 안쪽 둘레의 변 */
    function flare(loop: readonly number[], c: P2, R: number): Flare | null {
      const rim = new Set(loop);
      const got = new Set<number>();
      for (const [k, v] of loop.entries()) {
        const at = net.at.get(edgeKey(v, loop[(k + 1) % loop.length]!));
        const g = at?.length === 2 ? at.find((f) => !group.has(f)) : undefined;
        if (g === undefined) return null;
        got.add(g);
      }
      const inside = new Set<number>();
      /** 큰 원과 작은 원에 저마다 꼭짓점이 있고 다른 데에는 없나 */
      let [deep, r] = [-1, 0];
      const cone = (g: number): boolean => {
        const own = net.rim.get(g)!.filter((v) => !rim.has(v));
        if (deep < 0 && own.length) [deep, r] = [-out(own[0]!), gap(q(own[0]!), c)];
        return own.length > 0 && own.length < net.rim.get(g)!.length && own.every((v) => Math.abs(-out(v) - deep) <= level && Math.abs(gap(q(v), c) - r) <= level);
      };
      for (const g of got) if (!cone(g)) return null;
      const edges: [number, number, number][] = [];
      for (const g of got)
        eachEdge(net, g, (i, j, key, h) => {
          for (const v of [i, j]) if (!rim.has(v)) inside.add(v);
          if (got.has(h) || group.has(h)) return;
          if (h >= 0 && cone(h)) got.add(h);
          else edges.push([i, j, key]);
        });
      r = [...inside].reduce((m, v) => Math.max(m, gap(q(v), c)), 0);
      if (deep <= level || r >= R - level || r <= level || edges.some(([i, j]) => rim.has(i) || rim.has(j))) return null;
      return { r, deep, faces: got, edges };
    }

    /** r: 벽의 반지름, R: 입구의 반지름. boxy(579차): 모퉁이가 둥근 네모의 모퉁이마다의 반지름 — 그때 c와 e는 네모의 두 구석이다 */
    function drill(me: number, loop: readonly number[], r: number, c: P2, e: P2, R: number, sink: Flare | null, boxy?: [number, number, number, number]): void {
      /** 가운데 토막에서 p에 가장 가까운 점(네모는 한가운데) */
      const core = (p: P2): P2 => boxy ? [(c[0] + e[0]) / 2, (c[1] + e[1]) / 2] : [Math.max(c[0], Math.min(e[0], p[0])), c[1] + ((e[1] - c[1]) * (Math.max(c[0], Math.min(e[0], p[0])) - c[0])) / (e[0] - c[0] || 1)];
      /** 구멍의 둘레를 벗어난 거리(안쪽은 −) */
      const over = (p: P2): number => {
        if (!boxy) return gap(p, core(p)) - r;
        const o = core(p);
        const [x, y] = [p[0] - o[0], p[1] - o[1]];
        const own = boxy[x < 0 ? (y < 0 ? 0 : 3) : y < 0 ? 1 : 2]!;
        const [s, t] = [Math.abs(x) - (e[0] - c[0]) / 2, Math.abs(y) - (e[1] - c[1]) / 2];
        return s > -own && t > -own ? Math.hypot(s + own, t + own) - own : Math.max(s, t);
      };
      /** 벽이 시작하는 둘레의 변 */
      const round = sink?.edges ?? loop.map((v, k): [number, number, number] => [v, loop[(k + 1) % loop.length]!, edgeKey(v, loop[(k + 1) % loop.length]!)]);
      /** 호를 나눈 토막이 둘레보다 안으로 들어간 거리(−) */
      const least = round.reduce((m, [i, j]) => {
        const [s, t] = [q(i), q(j)];
        if (boxy) return Math.min(m, over([(s[0] + t[0]) / 2, (s[1] + t[1]) / 2]));
        // 반원의 토막은 그 가운데까지, 곧은 줄의 토막은 반지름 그대로
        return gap(core(s), core(t)) > level ? m : Math.min(m, off(core(s), s, t) - r);
      }, 0);
      const known = new Map<number, boolean>();
      /** 벽: 꼭짓점이 모두 원통 위에 있고 축과 나란하며 축을 보는 면. 평평한 바닥도 꼭짓점은 모두 원통 위에 있으므로 면이 보는 쪽으로 가른다(축을 보는지는 바닥에서 0에 가까운 값이라 가를 수 없다) */
      const isWall = (g: number): boolean => {
        let yes = known.get(g);
        if (yes === undefined) {
          let [lo, hi] = [Infinity, -Infinity];
          yes = !group.has(g) && !sink?.faces.has(g) && net.rim.get(g)!.every((v) => {
            const d = over(q(v));
            [lo, hi] = [Math.min(lo, out(v)), Math.max(hi, out(v))];
            return d >= least - level && d <= level && out(v) <= level;
          });
          const m: P2 = [dot(u, from(faces.c[g]!)), dot(up, from(faces.c[g]!))];
          const [x, y] = [m[0] - core(m)[0], m[1] - core(m)[1]];
          const lean = Math.abs(dot(faces.n[g]!, n));
          yes &&= lean < 0.5 && lean * (hi - lo) <= level && sign.get(g)! * (dot(faces.n[g]!, u) * x + dot(faces.n[g]!, up) * y) < 0;
          known.set(g, yes);
        }
        return yes;
      };
      const mouth = new Set(round.map((x) => x[2]));
      const body = new Set<number>();
      let ok = true;
      for (const key of mouth) {
        const at = net.at.get(key);
        const g = at?.length === 2 ? at.find((f) => !group.has(f) && !sink?.faces.has(f)) : undefined;
        if (g === undefined || !isWall(g)) ok = false;
        else body.add(g);
      }
      if (!ok) return;
      let deep = 0;
      /** 바깥 옆면으로 나간 가장 깊은 곳 */
      let exit = -1;
      const ends = new Set<number>();
      for (const g of body)
        eachEdge(net, g, (i, j, key, h) => {
          deep = Math.max(deep, -out(i), -out(j));
          if (mouth.has(key)) return;
          if (h < 0) ok = false;
          else if (isWall(h)) body.add(h);
          else {
            ends.add(h);
            if (side.has(h) && partOf(i, j) >= 0) exit = Math.max(exit, -out(i), -out(j));
          }
        });
      // 끝: 원통 밖으로 나가는 면이면 트인 곳, 아니면 가장 깊은 곳의 평평한 바닥이어야 한다
      const floor = new Set<number>();
      const beyond = new Map<readonly number[], boolean>();
      const leaves = (h: number): boolean => {
        const l = ask.sheet(h);
        let yes = beyond.get(l);
        if (yes === undefined) beyond.set(l, (yes = l.some((g) => net.rim.get(g)!.some((v) => over(q(v)) > level))));
        return yes;
      };
      const flows = new Map<number, boolean>();
      /** 567차: 원통 안에 든 다른 면에서 이어 가면 원통 밖으로 나가나 — 나가면 거기서 만난 다른 홈의 벽이고, 아니면 좁아지는 구멍이나 뾰족한 끝이다 */
      const opens = (h: number): boolean => {
        const known = flows.get(h);
        if (known !== undefined) return known;
        const got = new Set([h]);
        let yes = false;
        for (const f of got)
          if (leaves(f)) yes = true;
          else eachEdge(net, f, (_i, _j, _key, x) => void (x >= 0 && !body.has(x) && !floor.has(x) && got.add(x)));
        for (const f of got) flows.set(f, yes);
        return yes;
      };
      /** 573차: 벽의 끝에서 한 점(이나 아주 작은 평면)으로 좁아지는 원뿔: 그 면들과 뾰족한 끝까지의 깊이 */
      const tipOf = (h: number): { faces: ReadonlySet<number>; deep: number; angle: number } | null => {
        const got = new Set([h]);
        for (const f of got) eachEdge(net, f, (_i, _j, _key, x) => void (x >= 0 && !body.has(x) && got.add(x)));
        const verts = [...new Set([...got].flatMap((f) => net.rim.get(f)!))];
        const far = verts.reduce((m, v) => Math.max(m, -out(v)), 0);
        let small = 0;
        for (const v of verts) {
          const [d, w] = [-out(v), gap(q(v), c)];
          if (Math.abs(d - deep) <= level ? w < r + least - level : Math.abs(d - far) > level) return null;
          if (Math.abs(d - deep) > level) small = Math.max(small, w);
        }
        if (far - deep <= 2 * level || small > Math.max(level, POINT * r)) return null;
        // 원뿔이 벽의 끝을 온전히 덮어야 한다(다른 홈으로 트인 데가 없다)
        const own = [...got].reduce((s, f) => s + faces.area[f]! * Math.abs(dot(faces.n[f]!, n)), 0);
        const full = round.reduce((s, [i, j]) => s + Math.abs(turn(c, q(i), q(j))) / 2, 0);
        return Math.abs(own - full) <= 2 * level * Math.PI * r ? { faces: got, deep: far, angle: angleOf(r - small, far - deep) } : null;
      };
      let tip: ReturnType<typeof tipOf> = null;
      for (const h of ends) {
        // 맞은편 입구도 벌어졌다
        if (sink && flared.has(h) && flared.get(h) !== me) return;
        if (tip?.faces.has(h)) continue;
        if (Math.abs(dot(faces.n[h]!, n)) < 0.999 || net.rim.get(h)!.some((v) => Math.abs(out(v) + deep) > level) || leaves(h)) {
          if (opens(h)) continue;
          if (c === e && !tip && !floor.size && (tip = tipOf(h))) continue;
          ok = false;
          break;
        }
        floor.add(h);
        eachEdge(net, h, (_i, _j, _key, x) => {
          if (x < 0) ok = false;
          else if (!body.has(x)) ends.add(x);
        });
      }
      if (!ok || !ends.size || deep <= level) return;
      // 도중에 넓은 면의 홈을 지나도(567차) 맞은편 옆면에서 끝나면 관통이다
      const through = !floor.size && !tip && exit >= deep - level;
      const at = (d: number, x = c[0]): V3 => [0, 1, 2].map((k) => o[k]! + u[k]! * x + up[k]! * c[1] - n[k]! * d) as V3;
      let again = false;
      for (const g of body) again ||= used.has(g);
      for (const l of [body, floor, tip?.faces ?? [], sink?.faces ?? []]) for (const g of l) used.add(g);
      if (e !== c) {
        const z = high(at(0));
        const [x, y, lo, hi] = boxy ? [c[0], e[0], z, z + e[1] - c[1]] : [c[0] - r, e[0] + r, z - r, z + r];
        if (!again) slots.push({ a: flat(at(0, x)), b: flat(at(0, y)), a1: flat(at(deep, x)), b1: flat(at(deep, y)), lo, hi, part, open: [false, false], through, ...(boxy ? { corners: boxy } : { round: true }) });
      } else bores.push({ a: flat(at(0)), b: flat(at(deep)), r, z: high(at(0)), part, through, again, ...(tip ? { tip: { deep: tip.deep, angle: tip.angle } } : {}), ...(sink ? { sink: { r: R, deep: sink.deep, angle: angleOf(R - r, sink.deep) } } : {}) });
    }
  }
  for (const { go } of [...jobs.filter((x) => x.sunk), ...jobs.filter((x) => !x.sunk)]) go();
  return { bores, slots, used };
}
