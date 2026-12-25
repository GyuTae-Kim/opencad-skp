/**
 * 595차: 판에서 성한 네모(순수 셈) — 설계가 바뀌어 남은 부품을 새 부품의 재료로 쓰려면(app/spares.ts), 구멍도 홈도 비스듬한 변도 없는 자리가 어디부터 어디까지인지 알아야 한다. 부품의 지문(partprint.ts)과 함께 적어 둔다.
 *
 * - 가장 넓은 네모 하나다. 톱은 끝에서 끝까지 곧게 자르므로 구멍을 비켜 남은 조각들은 어차피 저마다 다른 네모이고, 네모 하나면 남은 토막과 같은 셈(nest.ts)으로 앉는다. 긴 쪽이 결이고 네모는 판의 변과 나란하다
 * - 살이 조금이라도 없는 데는 모두 뺀다: 관통 구멍, 앞뒤의 홈(남은 섬은 성하다), 접시 자리와 V홈, 옆면의 구멍과 홈(위에서 본 자리), 읽지 못한 옆면 구멍의 면이 놓인 자리
 * - 비스듬한 변과 휜 변은 잘게 나눠 조각마다 두른 네모를 뺀다. 그래서 셈한 네모는 진짜보다 조금 작을 수는 있어도 밖으로 나가지 않는다
 * - 옆면이 비스듬히 잘린 변(연귀 등)은 그 변에서 두께의 1.2배까지 뺀다(비스듬한 옆면으로 보는 가장 먼 거리 — plates.ts SLOPE). 넓은 면이 비스듬히 깎였거나 속이 빈 것은 어디까지인지 모르므로 내지 않는다
 * - 네 변에 닿은 옆면 재질을 함께 준다. 엣지 테이프인지는 파일에 없고 화면에서 고르므로(edgeview.ts) 여기서는 빼지 않는다
 * - 598차: 각재는 단면이 통째로 성한 가장 긴 데다(barClearOf): 남은 각재를 새 각재의 원재로 쓴다(app/barview.ts). 어느 한 면에 홈이 있어도 그 길이만큼은 쓰지 않는다. 두 끝을 두께 쪽으로 비스듬히 자른 것은 기운 만큼만 빼고,
 *   길이를 따라 모서리를 깎거나 둥글린 것은 단면이 달라 어디까지인지 모르는 것으로 둔다
 * - 셈의 양: 자리를 나누는 줄(가로와 세로 저마다 LINES개까지)의 곱에 비례한다. 줄이 그보다 많으면 성글게 하고, 걸친 칸은 못 쓰는 칸으로 친다
 */
import type { PartPrint } from '../app/protocol';
import type { P2 } from './dxf';
import { gap, type Part, reachOf, type Ring } from './outline';
import { edgesOf, type Plate, SLOPE, weigh } from './plates';
import { veeRim } from './vees';

/** 가로와 세로의 줄의 수(가장 많을 때)와, 비스듬한 변과 휜 변을 나누는 길이(판의 긴 쪽의 몫) */
const [LINES, BITS] = [512, 64];
/** 같은 자리로 볼 거리(mm) */
const NEAR = 0.01;
/** 옆면 재질이 네모의 변에 닿은 것으로 볼 거리(mm) */
const TOUCH = 0.05;

/** 끝 a에서 끝 b까지. 두른 네모 밖으로 나가지 않는다 */
type Bit = [a: P2, b: P2];
/** 토막 → 곧은 조각들. 비스듬한 것과 휜 것은 step보다 짧게, 호는 네 방향의 끝에서도 나눈다 */
function bitsOf({ a, b, round }: Part, step: number): Bit[] {
  const cut = (n: number, at: (t: number) => P2): Bit[] => Array.from({ length: n }, (_, i): Bit => [i ? at(i / n) : a, i === n - 1 ? b : at((i + 1) / n)]);
  if (!round) return a[0] === b[0] || a[1] === b[1] ? [[a, b]] : cut(Math.max(1, Math.ceil(gap(a, b) / step)), (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  const { c, r, sweep } = round;
  const from = Math.atan2(a[1] - c[1], a[0] - c[0]);
  const n = Math.max(1, Math.ceil(Math.abs(sweep) * Math.max(r / step, 8 / Math.PI) - 1e-9));
  const ts = new Set(Array.from({ length: n + 1 }, (_, i) => i / n));
  for (let q = Math.ceil(Math.min(from, from + sweep) / (Math.PI / 2)); (q * Math.PI) / 2 <= Math.max(from, from + sweep); q++) ts.add(((q * Math.PI) / 2 - from) / sweep);
  const at = [...ts].filter((t) => t >= 0 && t <= 1).sort((x, y) => x - y).map((t): P2 => [c[0] + r * Math.cos(from + sweep * t), c[1] + r * Math.sin(from + sweep * t)]);
  return at.slice(1).map((p, i): Bit => [at[i]!, p]);
}

/** 살이 없는 자리: 고리들(홀짝으로 안과 밖을 가린다). out이면 고리의 바깥이 없는 자리다 */
interface Void {
  bits: Bit[];
  out?: true;
}

/** 판에서 살이 없는 자리들. 어디까지인지 모르면 null */
function voidsOf(p: Plate, mm: number, step: number): Void[] | null {
  if (p.tilt || p.cavity) return null;
  const bits = (parts: readonly Part[]): Bit[] => parts.flatMap((x) => bitsOf(x, step));
  const ring = (l: readonly P2[]): Bit[] => l.map((a, i): Bit => [a, l[(i + 1) % l.length]!]).flatMap(([a, b]) => bitsOf({ a, b }, step));
  const box = (x0: number, y0: number, x1: number, y1: number): Bit[] => ring([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);
  const out: Void[] = [{ bits: bits(edgesOf(p)), out: true }];
  // 홈은 같은 높이의 고리들이 한 자리다: 안쪽 고리는 남은 섬이다
  const floors = new Map<string, Ring[]>();
  const holes = p.rings.length - p.cuts.length;
  p.rings.forEach((r, i) => {
    const cut = p.cuts[i - holes];
    if (cut) floors.set(`${cut.up} ${cut.z}`, [...(floors.get(`${cut.up} ${cut.z}`) ?? []), r]);
    else if (r.layer !== 'OUTLINE') out.push({ bits: bits(r.parts) });
  });
  for (const l of floors.values()) out.push({ bits: l.flatMap((r) => bits(r.parts)) });
  for (const { c, r } of p.cones) out.push({ bits: box(c[0] - r, c[1] - r, c[0] + r, c[1] + r) });
  for (const x of p.trenches) out.push({ bits: bits(veeRim(x)) });
  for (const { a, b, r, tip, sink } of p.bores) {
    const l = gap(a, b);
    if (!l) continue;
    const [dx, dy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const [far, wide] = [Math.max(l, tip?.deep ?? 0), Math.max(r, sink?.r ?? 0)];
    const at = (d: number, w: number): P2 => [a[0] + dx * d - dy * w, a[1] + dy * d + dx * w];
    out.push({ bits: ring([at(0, -wide), at(far, -wide), at(far, wide), at(0, wide)]) });
  }
  for (const { a, b, b1, a1 } of p.slots) out.push({ bits: ring([a, b, b1, a1]) });
  // 읽지 못한 옆면 구멍: 그 면들의 점을 두른 네모
  if (p.side) {
    if (!p.dark.length) return null;
    const { u, v, o, at } = p.pose;
    const flat = p.dark.map((q) => [u, v].map((w, k) => at[k]! + w.reduce((s, x, i) => s + x * (q[i]! - o[i]!), 0)) as P2);
    const reach = (k: 0 | 1, f: (a: number, b: number) => number): number => flat.reduce((m, q) => f(m, q[k]), flat[0]![k]);
    out.push({ bits: box(reach(0, Math.min), reach(1, Math.min), reach(0, Math.max), reach(1, Math.max)) });
  }
  if (p.slope && p.bar) {
    if (p.nicked || p.shorn || !p.lean) return null;
    const [x0, y0, x1, y1] = reachOf(p.rings.filter((r) => r.layer === 'OUTLINE'));
    const [left, right] = p.lean.map((v) => p.size[2] * Math.tan(Math.abs(v))) as [number, number];
    if (left) out.push({ bits: box(x0, y0, x0 + left, y1) });
    if (right) out.push({ bits: box(x1 - right, y0, x1, y1) });
  } else if (p.slope) {
    // 비스듬한 옆면의 가운데에서 그만큼 안에 있는 변 모두: 어느 변의 것인지는 가려 적혀 있지 않다
    const deep = SLOPE * p.size[2];
    const [x0, y0, x1, y1] = reachOf(p.rings.filter((r) => r.layer === 'OUTLINE'));
    const { c } = weigh(p.rings.slice(0, holes));
    const marks = p.marks.flatMap((m) => (m.kind === 'bevel' ? [[m.p[0] + c[0], m.p[1] + c[1]] as P2] : []));
    for (const [a, b] of bits(edgesOf(p))) {
      const [lo, hi] = [[Math.min(a[0], b[0]), Math.min(a[1], b[1])], [Math.max(a[0], b[0]), Math.max(a[1], b[1])]] as [P2, P2];
      if (marks.length && !marks.some((m) => Math.hypot(Math.max(lo[0] - m[0], 0, m[0] - hi[0]), Math.max(lo[1] - m[1], 0, m[1] - hi[1])) <= deep + TOUCH / mm)) continue;
      out.push({ bits: box(Math.max(x0, lo[0] - deep), Math.max(y0, lo[1] - deep), Math.min(x1, hi[0] + deep), Math.min(y1, hi[1] + deep)) });
    }
  }
  return out;
}

/** 줄들: 작은 것부터, 붙은 것은 하나로. 많으면 성글게(두 끝은 남긴다) */
function linesOf(l: readonly number[], lo: number, hi: number, near: number): number[] {
  const out = [lo];
  for (const v of [...l].sort((a, b) => a - b)) if (v > out[out.length - 1]! + near && v < hi - near) out.push(v);
  const n = Math.ceil(out.length / LINES);
  return [...(n > 1 ? out.filter((_, i) => i % n === 0) : out), hi];
}
/** 줄들 가운데 v를 넘지 않는 마지막 것의 차례 */
function under(l: readonly number[], v: number): number {
  let [a, b] = [0, l.length];
  while (a < b) {
    const m = (a + b) >> 1;
    if (l[m]! <= v) a = m + 1;
    else b = m;
  }
  return a - 1;
}

/** 자리를 줄로 나눈 칸들. shut: 고리들이 가린 칸 */
interface Cells {
  xs: number[];
  ys: number[];
  nx: number;
  ny: number;
  shut: Uint8Array;
}
function cellsOf(voids: readonly Void[], [x0, y0, x1, y1]: readonly [number, number, number, number], near: number): Cells {
  const ends = (k: 0 | 1): number[] => voids.flatMap(({ bits }) => bits.flatMap(([a, b]) => [a[k], b[k]]));
  const [xs, ys] = [linesOf(ends(0), x0, x1, near), linesOf(ends(1), y0, y1, near)];
  const [nx, ny] = [xs.length - 1, ys.length - 1];
  const shut = new Uint8Array(nx * ny);
  const fill = (row: number, from: number, to: number): void => void shut.fill(1, row * nx + Math.max(0, from), row * nx + Math.min(nx, to));
  /** 그 사이에 걸친 칸들. 줄 위에 놓인 변은 어느 칸에도 걸치지 않는다 */
  const span = (l: readonly number[], a: number, b: number): [number, number] => [Math.max(0, under(l, Math.min(a, b) + near)), under(l, Math.max(a, b) - near) + 1];
  for (const { bits, out } of voids) {
    const rows = new Map<number, number[]>();
    for (const [a, b] of bits) {
      const [[c0, c1], [r0, r1]] = [span(xs, a[0], b[0]), span(ys, a[1], b[1])];
      if (c0 < c1) for (let r = r0; r < Math.min(ny, r1); r++) fill(r, c0, c1);
      // 칸의 가운데 높이에서 변을 지나는 자리
      for (let r = Math.max(0, under(ys, Math.min(a[1], b[1]))); r < ny && ys[r]! < Math.max(a[1], b[1]); r++) {
        const y = (ys[r]! + ys[r + 1]!) / 2;
        if (a[1] > y === b[1] > y) continue;
        const l = rows.get(r);
        const x = a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]);
        if (l) l.push(x);
        else rows.set(r, [x]);
      }
    }
    /** 가운데가 x보다 오른쪽인 첫 칸 */
    const cell = (x: number): number => {
      const i = under(xs, x);
      return i < 0 ? 0 : i >= nx ? nx : (xs[i]! + xs[i + 1]!) / 2 > x ? i : i + 1;
    };
    for (let r = 0; r < ny; r++) {
      const l = (rows.get(r) ?? []).sort((a, b) => a - b);
      const at = out ? [-Infinity, ...l, Infinity] : l;
      for (let k = 0; k + 1 < at.length; k += 2) fill(r, at[k] === -Infinity ? 0 : cell(at[k]!), at[k + 1] === Infinity ? nx : cell(at[k + 1]!));
    }
  }
  return { xs, ys, nx, ny, shut };
}
/** 고리들이 가리지 않은 가장 넓은 네모(왼쪽 아래와 길이 · 폭). 없으면 null */
function widest({ xs, ys, nx, ny, shut }: Cells): [number, number, number, number] | null {
  // 줄마다 위로 이어진 빈 칸의 높이를 막대로 보고 가장 넓은 네모를 찾는다
  const from = new Int32Array(nx).fill(-1);
  let best: [number, number, number, number] | null = null, most = 0;
  for (let r = 0; r < ny; r++) {
    for (let c = 0; c < nx; c++) from[c] = shut[r * nx + c] ? -1 : from[c]! < 0 ? r : from[c]!;
    const stack: { c: number; r: number }[] = [];
    for (let c = 0; c <= nx; c++) {
      const now = c < nx && from[c]! >= 0 ? from[c]! : Infinity;
      let left = c;
      while (stack.length && stack[stack.length - 1]!.r < now) {
        const top = stack.pop()!;
        left = top.c;
        const [l, w] = [xs[c]! - xs[left]!, ys[r + 1]! - ys[top.r]!];
        if (l * w > most * (1 + 1e-9)) [best, most] = [[xs[left]!, ys[top.r]!, l, w], l * w];
      }
      if (now < Infinity && (!stack.length || stack[stack.length - 1]!.r > now)) stack.push({ c: left, r: now });
    }
  }
  return best;
}

/** 598차: 아래에서 위까지 가리지 않은 가장 긴 데(왼쪽 끝과 길이). 없으면 null */
function longest({ xs, nx, ny, shut }: Cells): [number, number] | null {
  let [best, from]: [[number, number] | null, number] = [null, -1];
  for (let c = 0; c <= nx; c++) {
    let open = c < nx;
    for (let r = 0; r < ny && open; r++) open = !shut[r * nx + c];
    if (open && from < 0) from = c;
    if (open || from < 0) continue;
    const l = xs[c]! - xs[from]!;
    if (!best || l > best[1] * (1 + 1e-9)) best = [xs[from]!, l];
    from = -1;
  }
  return best;
}
/** 598차: 각재에서 단면이 통째로 성한 가장 긴 데. 판의 것과 같은 꼴이고 폭은 늘 단면의 폭이다. 엣지를 붙이는 것이 아니라 옆면 재질은 적지 않는다 */
export function barClearOf(p: Plate, mm: number): PartPrint['clear'] {
  const voids = voidsOf(p, mm, p.size[0] / BITS);
  if (!voids) return undefined;
  const box = reachOf(p.rings.filter((r) => r.layer === 'OUTLINE'));
  const got = longest(cellsOf(voids, box, NEAR / mm));
  if (!got) return [0, 0, 0, 0, '', '', '', ''];
  const [from, to] = [Math.ceil((got[0] - box[0]) * mm * 1000 - 1e-3) / 1000 + 0, Math.floor((got[0] + got[1] - box[0]) * mm * 1000 + 1e-3) / 1000];
  return [from, 0, Number((to - from).toFixed(3)), Math.round(1000 * p.size[1] * mm) / 1000, '', '', '', ''];
}

/** 판의 성한 네모(mm, DXF의 모양에서 왼쪽 끝과 아래 끝부터)와 네 변에 닿은 옆면 재질. 어디까지 성한지 모르면 undefined, 성한 데가 없으면 폭이 0이다. mat: 재질 번호 → 적을 글 */
export function clearOf(p: Plate, mm: number, mat: (id: number) => string): PartPrint['clear'] {
  const step = p.size[0] / BITS;
  const voids = voidsOf(p, mm, step);
  if (!voids) return undefined;
  const box = reachOf(p.rings.filter((r) => r.layer === 'OUTLINE'));
  const got = widest(cellsOf(voids, box, NEAR / mm));
  if (!got) return [0, 0, 0, 0, '', '', '', ''];
  const [x0, y0, l, w] = got;
  const [x1, y1, near] = [x0 + l, y0 + w, TOUCH / mm];
  const sides: Set<string>[] = [new Set(), new Set(), new Set(), new Set()];
  const see = (id: number, bits: readonly Bit[]): void => {
    for (const [a, b] of bits) {
      const [u0, v0, u1, v1] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
      const [tall, long] = [v1 - v0 > near, u1 - u0 > near];
      // 곧은 변은 나란히 붙은 것만, 비스듬한 것은 모퉁이에 닿아도
      const [across, along] = [long ? near : -near, tall ? near : -near];
      if (tall && v0 <= y1 + across && v1 >= y0 - across) [x0, x1].forEach((x, k) => void (u0 <= x + near && u1 >= x - near && sides[2 * k]!.add(mat(id))));
      if (long && u0 <= x1 + along && u1 >= x0 - along) [y0, y1].forEach((y, k) => void (v0 <= y + near && v1 >= y - near && sides[2 * k + 1]!.add(mat(id))));
    }
  };
  const parts = edgesOf(p);
  for (const x of p.rims) see(x.mat, bitsOf(some(parts[x.part]!, x.from, x.to), step));
  for (const { ring, rims } of p.holed ?? []) for (const x of rims) see(x.mat, bitsOf(some(p.rings[ring]!.parts[x.part]!, x.from, x.to), step));
  const n = (v: number, up: (v: number) => number): number => up(v * mm * 1000 + (up === Math.ceil ? -1e-3 : 1e-3)) / 1000 + 0;
  const [left, base] = [n(x0 - box[0], Math.ceil), n(y0 - box[1], Math.ceil)];
  const say = (s: Set<string>): string => [...s].sort((a, b) => (a < b ? -1 : 1)).join();
  return [left, base, Number((n(x1 - box[0], Math.floor) - left).toFixed(3)), Number((n(y1 - box[1], Math.floor) - base).toFixed(3)), say(sides[0]!), say(sides[1]!), say(sides[2]!), say(sides[3]!)];
}
/** 토막의 from부터 to까지(길이). 휜 것은 통째로 */
function some(p: Part, from: number, to: number): Part {
  const l = gap(p.a, p.b);
  if (p.round || !l) return p;
  const at = (s: number): P2 => { const t = Math.max(0, Math.min(1, s / l)); return [p.a[0] + (p.b[0] - p.a[0]) * t, p.a[1] + (p.b[1] - p.a[1]) * t]; };
  return { a: at(from), b: at(to) };
}
