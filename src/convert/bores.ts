/**
 * 564차: 판 부품의 옆면 구멍 — 옆면을 이루는 곧은 면에서 안으로 곧게 들어간 둥근 구멍(다보·연결 철물 자리)의 자리·지름·깊이(순수 셈). plates.ts가 옆면에 덮인 면이 있는 판에서만 부른다.
 *
 * - 입구: 바깥 윤곽의 곧은 토막 위에 선 옆면의 안쪽 고리 가운데 원인 것. 원·호로 그린 것이거나, 곡선 번호가 없어도 원으로 그렸던 것이 분명한 다각형(guessRounds와 같은 규칙)이다.
 * - 벽: 입구에서 이어지고 꼭짓점이 모두 그 원통 위에 있는 면. 깊이는 벽이 닿은 가장 깊은 곳이다.
 * - 끝: 평평한 바닥이거나, 다른 구멍·홈·맞은편 옆면으로 트인 곳(연결 철물의 옆 구멍은 윗면의 큰 구멍에서 끝난다). 뾰족하거나 안에서 좁아지는 구멍은 넣지 않는다.
 *   567차: 선으로 나눠 그린 면은 한 면으로 보고(sheetsOf), 끝 너머의 면이 원통 안에 들었어도 이어 가서 원통 밖으로 나가면 거기서 만난 다른 홈이다(홈의 벽이 구멍의 가운데를 지나는 것).
 * - 567차: 끝이 둥근 홈(도미노·긴 구멍): 입구의 고리가 넓은 면에 나란한 곧은 줄 둘과 같은 반지름의 반원 둘이면, 원의 가운데 한 점을 두 반원의 가운데를 이은 토막으로 바꿔 같은 규칙으로 본다. 길이는 둥근 끝에서 끝까지다.
 * - 넣지 않은 것(기울어진·뾰족한 구멍, 휜 옆면이나 안쪽 구멍의 벽에 난 것)은 부르는 쪽이 지금처럼 「있다」고만 적는다: used에 그 면이 없다. 네모난 홈과 구멍은 slots.ts(566차)가 본다.
 */
import { areaOf, cached, cross, dot, edgeKey, type Faces, type Fit, fitCurve, gap, guessRounds, type Net, off, type Part, rings, type Tols, traced, unit } from './outline';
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
      const round = mouthOf(ring.parts, level);
      if (!round) continue;
      const { r, c, e } = round;
      /** 가운데 토막에서 p에 가장 가까운 점과 거기까지의 거리 */
      const core = (p: P2): P2 => [Math.max(c[0], Math.min(e[0], p[0])), c[1] + ((e[1] - c[1]) * (Math.max(c[0], Math.min(e[0], p[0])) - c[0])) / (e[0] - c[0] || 1)];
      const away = (p: P2): number => gap(p, core(p));
      const least = loop.reduce((m, v, k) => {
        const [s, t] = [q(v), q(loop[(k + 1) % loop.length]!)];
        // 반원의 토막은 그 가운데까지, 곧은 줄의 토막은 반지름 그대로
        return gap(core(s), core(t)) > level ? m : Math.min(m, off(core(s), s, t));
      }, r);
      const known = new Map<number, boolean>();
      /** 벽: 꼭짓점이 모두 원통 위에 있고 축과 나란하며 축을 보는 면. 평평한 바닥도 꼭짓점은 모두 원통 위에 있으므로 면이 보는 쪽으로 가른다(축을 보는지는 바닥에서 0에 가까운 값이라 가를 수 없다) */
      const isWall = (g: number): boolean => {
        let yes = known.get(g);
        if (yes === undefined) {
          let [lo, hi] = [Infinity, -Infinity];
          yes = !group.has(g) && net.rim.get(g)!.every((v) => {
            const d = away(q(v));
            [lo, hi] = [Math.min(lo, out(v)), Math.max(hi, out(v))];
            return d >= least - level && d <= r + level && out(v) <= level;
          });
          const m: P2 = [dot(u, from(faces.c[g]!)), dot(up, from(faces.c[g]!))];
          const [x, y] = [m[0] - core(m)[0], m[1] - core(m)[1]];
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
        if (yes === undefined) beyond.set(l, (yes = l.some((g) => net.rim.get(g)!.some((v) => away(q(v)) > r + level))));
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
      for (const h of ends) {
        if (Math.abs(dot(faces.n[h]!, n)) < 0.999 || net.rim.get(h)!.some((v) => Math.abs(out(v) + deep) > level) || leaves(h)) {
          if (opens(h)) continue;
          ok = false;
          break;
        }
        floor.add(h);
        eachEdge(net, h, (_i, _j, _key, x) => {
          if (x < 0) ok = false;
          else if (!body.has(x)) ends.add(x);
        });
      }
      if (!ok || !ends.size || deep <= level) continue;
      // 도중에 넓은 면의 홈을 지나도(567차) 맞은편 옆면에서 끝나면 관통이다
      const through = !floor.size && exit >= deep - level;
      const at = (d: number, x = c[0]): V3 => [0, 1, 2].map((k) => o[k]! + u[k]! * x + up[k]! * c[1] - n[k]! * d) as V3;
      let again = false;
      for (const g of body) again ||= used.has(g);
      for (const l of [body, floor]) for (const g of l) used.add(g);
      if (e !== c) {
        const [x, y, z] = [c[0] - r, e[0] + r, high(at(0))];
        if (!again) slots.push({ a: flat(at(0, x)), b: flat(at(0, y)), a1: flat(at(deep, x)), b1: flat(at(deep, y)), lo: z - r, hi: z + r, part, open: [false, false], through, round: true });
      } else bores.push({ a: flat(at(0)), b: flat(at(deep)), r, z: high(at(0)), part, through, again });
    }
  }
  return { bores, slots, used };
}
