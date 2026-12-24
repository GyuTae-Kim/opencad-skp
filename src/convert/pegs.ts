/**
 * 578차: 장부의 단면 — 구멍에 든 살을 입구와 나란한 평면으로 잘라, 네모이거나 모퉁이를 둥글린 네모의 크기 · 모퉁이마다의 반지름 · 끝의 깊이를 찾는다(순수 셈, DOM 없음). tenons.ts가 부른다.
 *
 * - 판의 면과 변을 그대로 따라간다: 입구 바로 아래에서 자른 고리 하나가 장부 하나다. 한 면에 나란히 난 장부들도 저마다 고리로 갈린다.
 * - 폭과 두께는 깎지 않은 데서 잰다: 고리의 옆면이 모두 넣는 쪽과 나란한 데(곧은 데)의 크기다. 입구가 깎은 데에 걸쳤으면(다 넣지 않았거나 얕은 홈) 입구 위로 올라가며 곧은 데를 찾는다. 어깨를 지나 갑자기 넓어지는 데는 장부가 아니라 멈춘다.
 *   곧은 데가 없는 것(쐐기꼴)과, 곧은 데보다 넓은 데가 구멍 속에 있는 것은 크기를 하나로 말할 수 없어 적지 않는다.
 * - 모퉁이: 각진 것, 두 옆면에 닿는 호(반지름), 비스듬히 깎은 것 가운데 하나다. 두께가 모두 반원인 끝(도미노)은 두 모퉁이의 반지름이 두께의 절반인 것이다. 호는 꼭짓점이 원 위에 있으므로 토막의 수와 상관없이 반지름을 되찾는다.
 */
import type { P2 } from './dxf';
import { areaOf, cross, dot, edgeKey, type Faces, gap, type Net, turn } from './outline';
import type { V3 } from './remesh';

/** 모퉁이의 차례 */
export const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
export type Four<T> = [T, T, T, T];
/** 모퉁이 하나. pts: 호가 아니게 깎은 모퉁이의 꼭짓점들(각진 모퉁이에서 안쪽으로 잰 두 거리) */
export interface Corner {
  r: number;
  pts?: P2[];
}
/** 네모이거나 모퉁이를 둥글린 네모 */
export interface Block {
  c: P2;
  half: P2;
  corners: Four<Corner>;
}

/** 볼록한 고리가 네모이거나 모퉁이만 둥글리거나 깎은 네모면 그 크기. tol: 같은 선·같은 원으로 볼 거리 */
export function blockOf(loop: readonly P2[], tol: number): Block | null {
  const n = loop.length;
  if (n < 4) return null;
  const way = Math.sign(areaOf(loop));
  const at = (k: number): P2 => loop[k % n]!;
  for (let k = 0; k < n; k++) if (way * turn(at(k), at(k + 1), at(k + 2)) < -tol * gap(at(k), at(k + 2))) return null;
  const [lo, hi]: [P2, P2] = [[Infinity, Infinity], [-Infinity, -Infinity]];
  for (const p of loop) for (const k of [0, 1] as const) [lo[k], hi[k]] = [Math.min(lo[k], p[k]), Math.max(hi[k], p[k])];
  const mid: P2 = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2];
  const wide: P2 = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2];
  if (Math.min(wide[0], wide[1]) <= tol) return null;
  const corners: (Corner | undefined)[] = [];
  // 반원인 끝: 가장 바깥의 꼭짓점이 꼭대기에 있지 않을 수 있어 원에서 끝을 되찾는다
  for (const k of [0, 1] as const) {
    const [o, r] = [k ? 0 : 1, wide[k ? 0 : 1]] as const;
    for (const s of [-1, 1] as const) {
      const inner = loop.filter((p) => s * (p[k] - mid[k]) > 0 && Math.abs(p[o] - mid[o]) < r - tol);
      if (inner.length < 3) continue;
      const top = inner.reduce((a, b) => (Math.abs(b[o] - mid[o]) < Math.abs(a[o] - mid[o]) ? b : a));
      const from = s * top[k] - Math.sqrt(r * r - (top[o] - mid[o]) ** 2);
      if (from < s * mid[k] - tol || !loop.every((p) => s * p[k] <= from + 2 * tol || Math.abs(Math.hypot(s * p[k] - from, p[o] - mid[o]) - r) <= tol)) continue;
      if (s > 0) hi[k] = from + r;
      else lo[k] = -from - r;
      CORNERS.forEach((c, i) => {
        if (c[k] === s) corners[i] = { r };
      });
    }
  }
  const half: P2 = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2];
  for (const [i, [x, y]] of CORNERS.entries()) {
    if (corners[i]) continue;
    // 모퉁이에서 안쪽으로 잰 두 거리
    const pts = loop.map((p): P2 => [x > 0 ? hi[0] - p[0] : p[0] - lo[0], y > 0 ? hi[1] - p[1] : p[1] - lo[1]]).filter((p) => p[0] <= half[0] + tol && p[1] <= half[1] + tol);
    if (pts.some((p) => p[0] <= tol && p[1] <= tol)) {
      corners[i] = { r: 0 };
      continue;
    }
    const best = pts.reduce<P2>((a, b) => (Math.min(b[0], b[1]) > Math.min(a[0], a[1]) ? b : a), [0, 0]);
    // 두 옆면에 닿는 원이 그 점을 지난다: (r − a)² + (r − b)² = r²
    const r = best[0] + best[1] + Math.sqrt(2 * best[0] * best[1]);
    const round = Math.min(best[0], best[1]) > tol && r <= Math.min(half[0], half[1]) + tol && pts.every((p) => Math.max(p[0], p[1]) >= r || Math.abs(Math.hypot(r - p[0], r - p[1]) - r) <= tol);
    corners[i] = round ? { r } : { r: 0, pts };
  }
  return { c: [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2], half, corners: corners as Four<Corner> };
}

/** 판 하나의 면과 변. own: 그룹의 일부인 판이면 그 면들 */
export interface Shell {
  faces: Faces;
  net: Net;
  own: ReadonlySet<number> | null;
  /** 점 → 변으로 이어진 점들 */
  next: ReadonlyMap<number, readonly number[]>;
}
export function shellOf(faces: Faces, net: Net, own: ReadonlySet<number> | null): Shell {
  const next = new Map<number, number[]>();
  const link = (a: number, b: number): void => {
    const l = next.get(a);
    if (!l) next.set(a, [b]);
    else if (!l.includes(b)) l.push(b);
  };
  for (const [f, rim] of net.rim)
    if (!own || own.has(f))
      for (let k = 0; k < rim.length; k += 2) {
        link(rim[k]!, rim[k + 1]!);
        link(rim[k + 1]!, rim[k]!);
      }
  return { faces, net, own, next };
}

/** 구멍의 입구에서 본 자리: 옆으로 두 수와 깊이 */
export interface View {
  flat(q: V3): P2;
  deep(q: V3): number;
  /** 입구가 밖을 보는 쪽과 두 옆 */
  n: V3;
  e: readonly [V3, V3];
}
/** 구멍에 든 장부 하나. long: 끝의 깊이, tip: 끝에서 좁아진 데의 길이(없으면 0), feet: 끝을 이루는 덩이마다의 가운데 */
export interface Peg {
  block: Block;
  long: number;
  tip: number;
  feet: P2[];
}
interface Loop {
  pts: P2[];
  faces: Set<number>;
  /** 자른 변의 안쪽 끝점들 */
  ends: number[];
}

/** 입구 위로 올라가며 볼 구간의 수 */
const STEPS = 32;

/**
 * 구멍에 든 장부들. from: 구멍 속에 든 판의 점들, high: 입구 위로 볼 높이, level: 한 평면으로 볼 거리, tol: 단면을 읽는 허용치
 */
export function pegsIn(shell: Shell, view: View, from: Iterable<number>, high: number, level: number, tol: number): Peg[] {
  const { faces, net, own, next } = shell;
  const deeps = new Map<number, number>();
  const deep = (v: number): number => {
    let x = deeps.get(v);
    if (x === undefined) deeps.set(v, (x = view.deep(net.weld.p[v]!)));
    return x;
  };
  const flat = (v: number): P2 => view.flat(net.weld.p[v]!);
  const facesAt = (key: number): readonly number[] => (own ? net.at.get(key)!.filter((f) => own.has(f)) : net.at.get(key)!);
  /** 깊이 low보다 깊은 점만 밟아 이어지는 점들. beside: 옆으로 볼 데 */
  const under = (start: Iterable<number>, low: number, beside: (p: P2) => boolean = () => true): Set<number> => {
    const got = new Set<number>();
    const seen = new Set<number>();
    const add = (v: number): void => void (deep(v) > low && !got.has(v) && beside(flat(v)) && got.add(v));
    for (const v of start) if (deep(v) > low) got.add(v);
    for (const v of got)
      for (const w of next.get(v) ?? []) {
        add(w);
        // 어깨처럼 면 안에 난 고리는 변으로 이어지지 않는다: 통째로 깊은 면은 면으로 잇는다
        for (const f of facesAt(edgeKey(v, w))) {
          if (seen.has(f)) continue;
          seen.add(f);
          const rim = net.rim.get(f)!;
          if (rim.every((x) => deep(x) > low)) rim.forEach(add);
        }
      }
    return got;
  };
  /** 깊이 d에서 점들(inside)의 위를 자른 고리들 */
  const cut = (d: number, inside: Iterable<number>): Loop[] => {
    const at = new Map<number, P2>();
    const lower = new Map<number, number>();
    const pairs = new Map<number, Map<number, number>>();
    /** 면 하나를 자른 토막들: 변 → 토막의 맞은편 변 */
    const segsOf = (f: number): Map<number, number> => {
      let got = pairs.get(f);
      if (got) return got;
      pairs.set(f, (got = new Map()));
      const rim = net.rim.get(f)!;
      const run = cross(faces.n[f]!, view.n);
      const way: P2 = [dot(run, view.e[0]), dot(run, view.e[1])];
      const hits: { key: number; s: number }[] = [];
      for (let k = 0; k < rim.length; k += 2) {
        const [i, j] = [rim[k]!, rim[k + 1]!];
        const [a, b] = [deep(i), deep(j)];
        if (a > d === b > d) continue;
        const [t, p, q] = [(d - a) / (b - a), flat(i), flat(j)];
        const x: P2 = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        const key = edgeKey(i, j);
        at.set(key, x);
        lower.set(key, a > d ? i : j);
        hits.push({ key, s: x[0] * way[0] + x[1] * way[1] });
      }
      hits.sort((x, y) => x.s - y.s);
      for (let k = 0; k + 1 < hits.length; k += 2) {
        got.set(hits[k]!.key, hits[k + 1]!.key);
        got.set(hits[k + 1]!.key, hits[k]!.key);
      }
      return got;
    };
    const loops: Loop[] = [];
    const done = new Set<number>();
    for (const v of inside)
      for (const w of next.get(v) ?? []) {
        const first = edgeKey(v, w);
        if (deep(w) > d || deep(v) <= d || done.has(first)) continue;
        const [pts, ends, on]: [P2[], number[], number[]] = [[], [], []];
        let shut = false;
        for (let [key, f]: [number, number | undefined] = [first, facesAt(first)[0]]; f !== undefined; ) {
          const over = segsOf(f).get(key);
          if (over === undefined) break;
          done.add(key);
          pts.push(at.get(key)!);
          ends.push(lower.get(key)!);
          on.push(f);
          if (over === first) {
            shut = true;
            break;
          }
          if (done.has(over)) break;
          const two = facesAt(over);
          key = over;
          f = two.length === 2 ? two[two[0] === f ? 1 : 0] : undefined;
        }
        if (!shut) continue;
        // 한 평면을 나눈 선에서 만난 점은 모퉁이가 아니다(호의 토막 위의 점은 원 위에 있지 않다)
        const kept = pts.flatMap((_, k) => (Math.abs(dot(faces.n[on[(k + on.length - 1) % on.length]!]!, faces.n[on[k]!]!)) > 1 - 1e-6 ? [] : [k]));
        loops.push({ pts: kept.map((k) => pts[k]!), ends: kept.map((k) => ends[k]!), faces: new Set(on) });
      }
    return loops;
  };
  /** 고리의 옆면이 모두 넣는 쪽과 나란한가 */
  const straight = ({ faces: on }: Loop, reach: number): boolean =>
    [...on].every((f) => {
      const lean = Math.abs(dot(faces.n[f]!, view.n));
      if (lean < 1e-6) return true;
      let [a, b] = [Infinity, -Infinity];
      for (const v of net.rim.get(f)!) [a, b] = [Math.min(a, deep(v)), Math.max(b, deep(v))];
      return lean * (Math.min(b, reach) - Math.max(a, -high)) <= tol;
    });
  const inside = under(from, level);
  if (!inside.size) return [];
  let [least, most] = [Infinity, 0];
  for (const v of inside) [least, most] = [Math.min(least, deep(v)), Math.max(most, deep(v))];
  const mouth = (level + least) / 2;
  const out: Peg[] = [];
  for (const loop of cut(mouth, inside)) {
    let [base, d]: [Loop, number] = [loop, mouth];
    if (!straight(loop, most)) {
      // 입구가 깎은 데에 걸쳤다: 이어진 채로 넓어지는 곧은 데까지 올라간다
      const seat = blockOf(loop.pts, tol);
      if (!seat) continue;
      const about = seat.c;
      // 어깨를 따라 옆 장부들까지 번지지 않게
      const all = under(loop.ends, -high, (p) => [0, 1].every((k) => Math.abs(p[k]! - about[k]!) <= seat.half[k]! + 2 * high));
      const marks = [...new Set([...all].map(deep))].filter((v) => v < mouth).sort((a, b) => b - a);
      let found = false;
      for (let k = 0, was: Block | null = null; !found && k < Math.min(marks.length, STEPS); k++) {
        const [top, low] = [marks[k]!, marks[k + 1] ?? -high];
        if (top - low <= tol) continue;
        /** 마디의 바로 아래와 바로 위에서 같은 고리인가 */
        const near = (h: number): { l: Loop; b: Block } | undefined =>
          cut(h, all).flatMap((l) => {
            const b = blockOf(l.pts, tol);
            return b && Math.abs(b.c[0] - about[0]) <= b.half[0] && Math.abs(b.c[1] - about[1]) <= b.half[1] ? [{ l, b }] : [];
          })[0];
        // 위아래로 tol / 4씩 떨어진 두 단면이 2 × tol까지 달라도 이어진 것이다: 들어간 길이의 4배를 깎아 낸 데(넣는 쪽에서 76°)까지 어깨로 보지 않는다
        const gapTo = Math.min(tol, top - low) / 4;
        was ??= near(top + gapTo)?.b ?? null;
        const over = near(top - gapTo);
        if (!was || !over || Math.max(Math.abs(over.b.half[0] - was.half[0]), Math.abs(over.b.half[1] - was.half[1])) > 2 * tol) break;
        if (straight(over.l, most)) {
          [base, d, found] = [over.l, top - gapTo, true];
          break;
        }
        was = near(low + gapTo)?.b ?? null;
      }
      if (!found) continue;
    }
    const block = blockOf(base.pts, tol);
    if (!block) continue;
    // 자른 데보다 깊은 살이 모두 이 단면 안인가
    const body = under(base.ends, d);
    const way = Math.sign(areaOf(base.pts));
    const fits = (p: P2): boolean => base.pts.every((a, k) => { const b = base.pts[(k + 1) % base.pts.length]!; return way * turn(a, b, p) >= -2 * level * gap(a, b); });
    let long = -Infinity;
    let whole = true;
    for (const v of body) {
      long = Math.max(long, deep(v));
      if (!fits(flat(v))) whole = false;
    }
    if (!whole) continue;
    // 모퉁이마다 곧게 내려간 데까지가 깎지 않은 것이다
    const { pts, ends } = base;
    let start = long;
    for (const [k, p] of pts.entries()) {
      let v: number | undefined = ends[k]!;
      let end = d;
      while (v !== undefined && deep(v) > end && gap(flat(v), p) <= tol) {
        end = deep(v);
        v = next.get(v)!.find((w) => deep(w) > end && gap(flat(w), p) <= tol);
      }
      start = Math.min(start, end);
    }
    const feet = cut(long - Math.min(2 * level, (long - d) / 2), body).map(({ pts }): P2 => {
      const mid = (k: 0 | 1): number => (pts.reduce((m, p) => Math.min(m, p[k]), Infinity) + pts.reduce((m, p) => Math.max(m, p[k]), -Infinity)) / 2;
      return [mid(0), mid(1)];
    });
    out.push({ block, long, tip: long - start <= tol ? 0 : long - start, feet });
  }
  // 장부에 끝에서부터 뚫은 구멍의 고리는 장부가 아니다
  return out.filter((x) => !out.some((y) => y !== x && [0, 1].every((k) => Math.abs(x.block.c[k]! - y.block.c[k]!) + x.block.half[k]! < y.block.half[k]!)));
}
