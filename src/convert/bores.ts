/**
 * 564차: 판 부품의 옆면 구멍 — 옆면을 이루는 곧은 면에서 안으로 곧게 들어간 둥근 구멍(다보·연결 철물 자리)의 자리·지름·깊이(순수 셈). plates.ts가 옆면에 덮인 면이 있는 판에서만 부른다.
 *
 * - 입구: 바깥 윤곽의 곧은 토막 위에 선 옆면의 안쪽 고리 가운데 원인 것. 원·호로 그린 것이거나, 곡선 번호가 없어도 원으로 그렸던 것이 분명한 다각형(guessRounds와 같은 규칙)이다.
 * - 벽: 입구에서 이어지고 꼭짓점이 모두 그 원통 위에 있는 면. 깊이는 벽이 닿은 가장 깊은 곳이다.
 * - 끝: 평평한 바닥이거나, 다른 구멍·홈·맞은편 옆면으로 트인 곳(연결 철물의 옆 구멍은 윗면의 큰 구멍에서 끝난다). 뾰족하거나 안에서 좁아지는 구멍은 넣지 않는다.
 * - 넣지 않은 것(기울어진·뾰족한 구멍, 휜 옆면이나 안쪽 구멍의 벽에 난 것)은 부르는 쪽이 지금처럼 「있다」고만 적는다: used에 그 면이 없다. 네모난 홈과 구멍은 slots.ts(566차)가 본다.
 */
import { areaOf, cached, cross, dot, edgeKey, type Faces, type Fit, fitCurve, gap, guessRounds, type Net, off, type Part, rings, type Tols, traced, unit } from './outline';
import type { P2 } from './dxf';
import type { V3 } from './remesh';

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

/** 점이 놓인 곧은 토막의 번호(없으면 -1). 칸이 토막의 평균 길이라 토막마다 담는 칸은 평균 몇 개다 */
export function partAt(parts: readonly Part[], tol: number): (p: P2) => number {
  const straight = parts.flatMap((p, i) => (p.round ? [] : [i]));
  const size = Math.max(straight.reduce((s, i) => s + gap(parts[i]!.a, parts[i]!.b), 0) / (straight.length || 1), 4 * tol);
  const cells = new Map<string, Set<number>>();
  const cell = (p: P2): [number, number] => [Math.floor(p[0] / size), Math.floor(p[1] / size)];
  for (const i of straight) {
    const { a, b } = parts[i]!;
    const n = 2 * Math.ceil(gap(a, b) / size) || 1;
    for (let k = 0; k <= n; k++) {
      const key = cell([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]).join();
      const l = cells.get(key);
      if (l) l.add(i);
      else cells.set(key, new Set([i]));
    }
  }
  return (p) => {
    const [x, y] = cell(p);
    for (let i = x - 1; i <= x + 1; i++)
      for (let j = y - 1; j <= y + 1; j++)
        for (const k of cells.get(`${i},${j}`) ?? []) {
          const { a, b } = parts[k]!;
          const l = gap(a, b);
          const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l;
          if (t >= -tol && t <= l + tol && off(p, a, b) <= tol) return k;
        }
    return -1;
  };
}

export interface BoreAsk {
  /** 옆면(곧게 선 면)과, 겉면에 덮인 면 */
  wall: readonly number[];
  inner: readonly number[];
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
}

export function boresOf(faces: Faces, net: Net, ask: BoreAsk, { tol, roundTol }: Tols): { bores: Bore[]; used: Set<number> } {
  const { sign, up, flat, high, level, mm } = ask;
  const pt = net.weld.p;
  const bores: Bore[] = [];
  const used = new Set<number>();
  const side = new Set(ask.wall);
  const on = partAt(ask.outline, level);
  const partOf = (i: number, j: number): number => on(flat([(pt[i]![0] + pt[j]![0]) / 2, (pt[i]![1] + pt[j]![1]) / 2, (pt[i]![2] + pt[j]![2]) / 2]));
  // 덮인 면과 변을 함께 쓰는, 바깥 윤곽 위의 옆면을 윤곽의 토막마다 모은다(옆면을 선으로 나눠 그렸어도 한 구멍으로)
  const groups = new Map<number, Set<number>>();
  for (const g of ask.inner)
    eachEdge(net, g, (i, j, _, f) => {
      if (!side.has(f)) return;
      const part = partOf(i, j);
      if (part < 0) return;
      const l = groups.get(part);
      if (l) l.add(f);
      else groups.set(part, new Set([f]));
    });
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
    const tri: number[] = [];
    for (const f of group) for (let t = faces.start[f]!; t < faces.start[f]! + faces.count[f]!; t++) for (const p of faces.tri(faces.item[f]!, t)) tri.push(net.weld.id(p, false));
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
      const round = ring.parts.length === 1 ? ring.parts[0]!.round : undefined;
      if (!round) continue;
      const { c, r } = round;
      const least = loop.reduce((m, v, k) => Math.min(m, off(c, q(v), q(loop[(k + 1) % loop.length]!))), r);
      const known = new Map<number, boolean>();
      /** 벽: 꼭짓점이 모두 원통 위에 있고 축과 나란하며 축을 보는 면. 평평한 바닥도 꼭짓점은 모두 원통 위에 있으므로 면이 보는 쪽으로 가른다(축을 보는지는 바닥에서 0에 가까운 값이라 가를 수 없다) */
      const isWall = (g: number): boolean => {
        let yes = known.get(g);
        if (yes === undefined) {
          let [lo, hi] = [Infinity, -Infinity];
          yes = !group.has(g) && net.rim.get(g)!.every((v) => {
            const d = gap(q(v), c);
            [lo, hi] = [Math.min(lo, out(v)), Math.max(hi, out(v))];
            return d >= least - level && d <= r + level && out(v) <= level;
          });
          const [x, y] = [dot(u, from(faces.c[g]!)) - c[0], dot(up, from(faces.c[g]!)) - c[1]];
          const lean = Math.abs(dot(faces.n[g]!, n));
          yes &&= lean < 0.5 && lean * (hi - lo) <= level && sign.get(g)! * (dot(faces.n[g]!, u) * x + dot(faces.n[g]!, up) * y) < 0;
          known.set(g, yes);
        }
        return yes;
      };
      const mouth = new Set(loop.map((v, k) => edgeKey(v, loop[(k + 1) % loop.length]!)));
      const body = new Set<number>();
      let ok = true;
      for (const key of mouth) {
        const at = net.at.get(key);
        const g = at?.length === 2 ? at.find((f) => !group.has(f)) : undefined;
        if (g === undefined || !isWall(g)) ok = false;
        else body.add(g);
      }
      if (!ok) continue;
      let deep = 0;
      let through = true;
      const ends = new Set<number>();
      for (const g of body)
        eachEdge(net, g, (i, j, key, h) => {
          deep = Math.max(deep, -out(i), -out(j));
          if (mouth.has(key)) return;
          if (h < 0) ok = false;
          else if (isWall(h)) body.add(h);
          else {
            ends.add(h);
            through &&= side.has(h) && partOf(i, j) >= 0;
          }
        });
      // 끝: 원통 밖으로 나가는 면이면 트인 곳, 아니면 가장 깊은 곳의 평평한 바닥이어야 한다
      const floor = new Set<number>();
      for (const h of ends) {
        if (net.rim.get(h)!.some((v) => gap(q(v), c) > r + level)) continue;
        if (Math.abs(dot(faces.n[h]!, n)) < 0.999 || net.rim.get(h)!.some((v) => Math.abs(out(v) + deep) > level)) ok = false;
        if (!ok) break;
        floor.add(h);
        eachEdge(net, h, (_i, _j, _key, x) => {
          if (x < 0) ok = false;
          else if (!body.has(x)) ends.add(x);
        });
      }
      if (!ok || !ends.size || deep <= level) continue;
      const at = (d: number): V3 => [0, 1, 2].map((k) => o[k]! + u[k]! * c[0] + up[k]! * c[1] - n[k]! * d) as V3;
      let again = false;
      for (const g of body) again ||= used.has(g);
      for (const l of [body, floor]) for (const g of l) used.add(g);
      bores.push({ a: flat(at(0)), b: flat(at(deep)), r, z: high(at(0)), part, through, again });
    }
  }
  return { bores, used };
}
