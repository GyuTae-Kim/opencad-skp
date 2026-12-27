/**
 * 575차: 엣지 테이프의 두께를 뺀 재단 윤곽(순수 셈) — 마감 윤곽에서 테이프를 붙인 변만 그 두께만큼 안으로 들인다. 화면(app/edgeview.ts)이 두께를 넣을 때마다 부른다.
 *
 * - 들인 변은 곧은 변이면 나란한 줄, 호면 가운데가 같은 호다(볼록하면 반지름이 줄고 오목하면 는다). 이웃한 두 변은 들인 줄기가 만나는 데까지 잇는다. 그래서 테이프가 없는 옆 변도 붙은 변 쪽의 끝이 줄거나 는다.
 * - 네모나게 뚫린 구멍의 둘레도 같은 셈이다. 살 쪽으로 들이므로 자르는 구멍은 테이프의 두께만큼 커진다.
 * - 넓은 면의 홈은 자리가 그대로다. 테이프를 붙인 변까지 트인 홈만 재단 윤곽에서 멈춘다(원판에 앉혔을 때 옆 부품으로 넘어가지 않게).
 * - 지어내지 않는다: 한 변의 일부나 두께의 일부에만 붙은 것, 비스듬한 옆면, 매끄럽게 이어진 자리에서 테이프가 끝나는 것, 테이프보다 반지름이 작은 볼록한 호, 들이면 사라지는 짧은 변, 들이면 서로 닿는 좁은 자리는 까닭을 돌려준다.
 * - 셈의 양: 토막의 수에 비례한다(엇갈림은 토막의 평균 길이인 칸에 나눠 담아 같은 칸의 것끼리만 본다).
 */
import type { PlateLoop, PlateRim, PlateRimHole, PlateRimSpan } from '../app/protocol';
import type { P2, Seg } from './dxf';
import { gap, type Part, reachOf, segsOf } from './outline';

/** 셈하지 못한 까닭 */
export type TrimWhy = 'some' | 'thin' | 'slant' | 'mixed' | 'smooth' | 'round' | 'short' | 'cross' | 'text';
/** 테이프를 붙인 구간 하나. loop: 몇째 고리의 on: 몇째 토막의 어디부터 어디까지(토막의 길이를 1로), thick: 파일 단위의 두께 */
export interface Tape {
  loop: number;
  on: readonly [seg: number, from: number, to: number];
  thick: number;
  thin?: true;
  slant?: true;
}
export interface Trimmed {
  /** 받은 고리와 같은 차례 */
  loops: PlateLoop[];
  /** 바깥 윤곽을 두른 네모(마감 윤곽과 같은 자리에서) */
  box: [number, number, number, number];
  /** 들인 고리(받은 차례의 번호)마다 토막의 자리에 든 새 조각. 사라진 토막은 비었다 */
  parts: Map<number, (Seg | null)[]>;
}

/** 매끄럽게 이어진 것으로 볼 각(라디안, 1.5°쯤) */
const SMOOTH = 0.026;
const FULL = 2 * Math.PI;
const cross = (a: P2, b: P2): number => a[0] * b[1] - a[1] * b[0];
const dot = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];
const wrap = (t: number): number => t - FULL * Math.round(t / FULL);
const lengthOf = ({ a, b, round }: Part): number => (round ? round.r * Math.abs(round.sweep) : gap(a, b));
/** 고리의 넓이(호의 활꼴까지, 반시계면 +) */
const areaOf = (parts: readonly Part[]): number => parts.reduce((s, { a, b, round }) => s + cross(a, b) / 2 + (round ? (round.r ** 2 * (round.sweep - Math.sin(round.sweep))) / 2 : 0), 0);

/** 도형들 → 이어진 토막. 호는 늘 반시계로 적혀 있으므로 앞뒤 토막에 이어지는 쪽으로 돌린다. way: 도는 쪽(+1 반시계). 이어지지 않으면 null. slack: 이어진 것으로 볼 틈(없으면 좌표의 끝자리만큼) */
export function chain(segs: readonly Seg[], way: 1 | -1, slack?: number): Part[] | null {
  const n = segs.length;
  if (n === 1 && segs[0]!.kind === 'circle') {
    const { c, r } = segs[0]!;
    const a: P2 = [c[0] + r, c[1]];
    return [{ a, b: a, round: { c, r, sweep: way * FULL } }];
  }
  if (segs.some((s) => s.kind === 'circle')) return null;
  const ends = segs.map((s): [P2, P2] => (s.kind === 'arc' ? ([s.from, s.to].map((t): P2 => [s.c[0] + s.r * Math.cos(t), s.c[1] + s.r * Math.sin(t)]) as [P2, P2]) : s.kind === 'line' ? [s.a, s.b] : [s.c, s.c]));
  const first = Math.max(0, segs.findIndex((s) => s.kind === 'line'));
  const reach = ends.reduce((m, [p, q]) => Math.max(m, ...p.map(Math.abs), ...q.map(Math.abs)), 0);
  const near = slack ?? 1e-6 * reach + 1e-9;
  const from = (back: boolean): Part[] | null => {
    const out: Part[] = [];
    let at = ends[first]![back ? 1 : 0];
    for (let k = 0; k < n; k++) {
      const i = (first + k) % n;
      const s = segs[i]!;
      const [p, q] = ends[i]!;
      const turned = s.kind === 'arc' && (k ? gap(q, at) < gap(p, at) : back);
      const [a, b] = turned ? [q, p] : [p, q];
      if (!(gap(a, at) <= near)) return null;
      out[i] = s.kind === 'arc' ? { a, b, round: { c: s.c, r: s.r, sweep: (turned ? -1 : 1) * ((((s.to - s.from) % FULL) + FULL) % FULL) } } : { a, b };
      at = b;
    }
    return gap(at, ends[first]![back ? 1 : 0]) <= near ? out : null;
  };
  // 호뿐인 고리는 두 쪽으로 다 이어질 수 있다: 도는 쪽이 맞는 것
  const all = [from(false), ...(segs[first]!.kind === 'arc' ? [from(true)] : [])].filter((x) => x !== null);
  return all.find((x) => areaOf(x) * way > 0) ?? null;
}

/** 토막마다 붙은 테이프의 두께. slack: 이보다 짧은 빈틈은 없는 것으로 본다 */
function thicks(parts: readonly Part[], tapes: readonly Tape[], slack: number): number[] | TrimWhy {
  const by = parts.map((): Tape[] => []);
  for (const t of tapes) if (t.thick > 0) by[t.on[0]]!.push(t);
  const out: number[] = [];
  for (const [i, l] of by.entries()) {
    if (!l.length) {
      out.push(0);
      continue;
    }
    if (l.some((t) => t.slant)) return 'slant';
    if (l.some((t) => t.thin)) return 'thin';
    const long = lengthOf(parts[i]!);
    const least = Math.min(slack / long, 0.25);
    let at = 0;
    for (const t of l.sort((a, b) => a.on[1] - b.on[1])) {
      if (t.on[1] > at + least || t.thick !== l[0]!.thick) return 'some';
      at = Math.max(at, t.on[2]);
    }
    if (at < 1 - least) return 'some';
    out.push(l[0]!.thick);
  }
  return out;
}

interface Stem {
  /** 줄이면 지나는 점과 방향, 호면 가운데와 반지름 */
  o: P2;
  d?: P2;
  r: number;
}
/** 두 줄기가 만나는 점 가운데 near에서 가장 가까운 것 */
function meet(a: Stem, b: Stem, near: P2): P2 | null {
  if (a.d && b.d) {
    const s = cross(a.d, b.d);
    const t = cross([b.o[0] - a.o[0], b.o[1] - a.o[1]], b.d) / s;
    return [a.o[0] + a.d[0] * t, a.o[1] + a.d[1] * t];
  }
  // 하나가 원: 다른 원과는 두 원이 함께 지나는 줄로 바꿔 푼다
  const round = a.d ? b : a;
  const other = a.d ? a : b;
  let line = other;
  if (!other.d) {
    const [dx, dy] = [other.o[0] - round.o[0], other.o[1] - round.o[1]];
    const l = Math.hypot(dx, dy);
    if (!l) return null;
    const x = (l * l + round.r ** 2 - other.r ** 2) / (2 * l);
    line = { o: [round.o[0] + (dx * x) / l, round.o[1] + (dy * x) / l], d: [-dy / l, dx / l], r: 0 };
  }
  const d = line.d!;
  const s = (round.o[0] - line.o[0]) * d[0] + (round.o[1] - line.o[1]) * d[1];
  const foot: P2 = [line.o[0] + d[0] * s, line.o[1] + d[1] * s];
  const deep = round.r ** 2 - gap(foot, round.o) ** 2;
  if (deep < 0) return null;
  const h = Math.sqrt(deep);
  const both = [h, -h].map((k): P2 => [foot[0] + d[0] * k, foot[1] + d[1] * k]);
  return gap(both[0]!, near) <= gap(both[1]!, near) ? both[0]! : both[1]!;
}

/** 고리의 토막마다 왼쪽(살 쪽)으로 by만큼 들인다. 사라진 토막은 null. tiny: 한 점으로 볼 거리 */
export function inset(parts: readonly Part[], by: readonly number[], tiny: number): (Part | null)[] | TrimWhy {
  const n = parts.length;
  if (n === 1) {
    const { c, r, sweep } = parts[0]!.round!;
    const k = r - Math.sign(sweep) * by[0]!;
    if (k <= tiny) return 'round';
    const a: P2 = [c[0] + ((parts[0]!.a[0] - c[0]) * k) / r, c[1] + ((parts[0]!.a[1] - c[1]) * k) / r];
    return [{ a, b: a, round: { c, r: k, sweep } }];
  }
  const stems: Stem[] = [];
  for (const [i, { a, b, round }] of parts.entries()) {
    if (round) {
      const r = round.r - Math.sign(round.sweep) * by[i]!;
      if (r < -tiny) return 'round';
      stems.push({ o: round.c, r: Math.max(r, 0) });
      continue;
    }
    const l = gap(a, b);
    const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    stems.push({ o: [a[0] - d[1] * by[i]!, a[1] + d[0] * by[i]!], d, r: 0 });
  }
  /** 토막의 끝에서 나아가는 쪽 */
  const heading = (i: number, p: P2): P2 => {
    const { round } = parts[i]!;
    if (!round) return stems[i]!.d!;
    const k = Math.sign(round.sweep) / gap(p, round.c);
    return [-(p[1] - round.c[1]) * k, (p[0] - round.c[0]) * k];
  };
  const joints: P2[] = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const p = parts[i]!.b;
    const [s, t] = [by[i]!, by[j]!];
    if (!s && !t) {
      joints.push(p);
      continue;
    }
    const [d, e] = [heading(i, p), heading(j, parts[j]!.a)];
    const [sin, cos] = [cross(d, e), dot(d, e)];
    if (Math.abs(sin) < SMOOTH) {
      if (cos < 0) return 'short';
      if (s !== t) return 'smooth';
      // 두께가 같으면 이은 점을 그대로 들인다(거의 나란한 두 줄기의 만나는 점은 끝자리에 휘둘린다)
      joints.push([p[0] - ((d[1] + e[1]) * s) / (1 + cos), p[1] + ((d[0] + e[0]) * s) / (1 + cos)]);
      continue;
    }
    const near: P2 = [p[0] + (s * e[0] - t * d[0]) / sin, p[1] + (s * e[1] - t * d[1]) / sin];
    const q = meet(stems[i]!, stems[j]!, near);
    if (!q) return parts[i]!.round && stems[i]!.r <= tiny ? 'round' : parts[j]!.round && stems[j]!.r <= tiny ? 'round' : 'short';
    joints.push(q);
  }
  const out: (Part | null)[] = [];
  for (const [i, p] of parts.entries()) {
    const [a, b] = [joints[(i + n - 1) % n]!, joints[i]!];
    const { o, d, r } = stems[i]!;
    if (d) {
      const l = (b[0] - a[0]) * d[0] + (b[1] - a[1]) * d[1];
      if (l < -tiny) return 'short';
      out.push(l <= tiny ? null : { a, b });
      continue;
    }
    if (r <= tiny) {
      if (gap(a, b) > 2 * tiny) return 'round';
      out.push(null);
      continue;
    }
    const { sweep } = p.round!;
    const turned = (x: P2, y: P2): number => wrap(Math.atan2(y[1] - o[1], y[0] - o[0]) - Math.atan2(x[1] - o[1], x[0] - o[0]));
    const now = sweep + turned(p.b, b) - turned(p.a, a);
    const l = now * Math.sign(sweep) * r;
    if (l < -tiny) return 'short';
    if (Math.abs(now) >= FULL) return 'cross';
    out.push(l <= tiny ? null : { a, b, round: { c: o, r, sweep: now } });
  }
  // 사라진 토막의 두 이웃은 한 점에서 만난다
  const left = out.filter((x) => x !== null);
  if (left.length < 2) return 'short';
  if (left.length < n) left.forEach((x, k) => (x.a = left[(k + left.length - 1) % left.length]!.b));
  return out;
}

/** 줄을 따라 칸의 절반마다 지나는 칸들(줄이 칸의 모서리를 스치면 이웃 칸에서 만난다) */
export function cellsOn(a: P2, b: P2, size: number, wide = 0): Set<string> {
  const n = 2 * Math.ceil(gap(a, b) / size) || 1;
  const out = new Set<string>();
  for (let k = 0; k <= n; k++) {
    const [x, y] = [0, 1].map((i) => Math.floor((a[i]! + ((b[i]! - a[i]!) * k) / n) / size)) as P2;
    for (let i = -wide; i <= wide; i++) for (let j = -wide; j <= wide; j++) out.add(`${x + i},${y + j}`);
  }
  return out;
}
/** 고리들이 스스로나 서로 엇갈리거나 닿나. 호는 fine만큼 벗어나지 않는 꺾은선으로. 닿은 것도 본다: 좁은 목의 두 변이 서로를 지나쳐도 어깨가 한 줄에 있으면 끝이 닿을 뿐 엇갈리지는 않고, 폭이 0이 된 판과 혀는 이웃한 두 변이 겹친다 */
export function crossing(rings: readonly (readonly Part[])[], fine: number): boolean {
  const lines: { a: P2; b: P2; ring: number; k: number; last: number }[] = [];
  rings.forEach((parts, ring) => {
    const pts = parts.flatMap(({ a, b, round }): P2[] => {
      if (!round) return gap(a, b) ? [a] : [];
      const { c, r, sweep } = round;
      const n = Math.max(Math.abs(sweep) > Math.PI ? 3 : 1, Math.ceil(Math.abs(sweep) / (2 * Math.acos(Math.max(0, 1 - fine / r)))));
      const t = Math.atan2(a[1] - c[1], a[0] - c[0]);
      return Array.from({ length: n }, (_, k): P2 => (k ? [c[0] + r * Math.cos(t + (sweep * k) / n), c[1] + r * Math.sin(t + (sweep * k) / n)] : a));
    });
    pts.forEach((a, k) => lines.push({ a, b: pts[(k + 1) % pts.length]!, ring, k, last: pts.length - 1 }));
  });
  const size = Math.max(lines.reduce((s, { a, b }) => s + gap(a, b), 0) / lines.length, fine);
  const cells = new Map<string, number[]>();
  const side = (a: P2, b: P2, p: P2): number => {
    const s = cross([b[0] - a[0], b[1] - a[1]], [p[0] - a[0], p[1] - a[1]]) / gap(a, b);
    return Math.abs(s) <= fine / 10 ? 0 : Math.sign(s);
  };
  /** 점이 줄 위에 있나 */
  const lies = (p: P2, { a, b }: { a: P2; b: P2 }): boolean => {
    const d: P2 = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, dot([p[0] - a[0], p[1] - a[1]], d) / dot(d, d)));
    return gap(p, [a[0] + d[0] * t, a[1] + d[1] * t]) <= fine / 20;
  };
  for (const [i, x] of lines.entries()) {
    const seen = new Set<number>();
    for (const key of cellsOn(x.a, x.b, size, 1))
      for (const j of cells.get(key) ?? []) {
        if (seen.has(j)) continue;
        seen.add(j);
        const y = lines[j]!;
        const step = x.ring === y.ring ? (x.k - y.k + x.last + 1) % (x.last + 1) : 0;
        // 이웃한 두 줄은 함께 쓰는 점이 있다: 저쪽 끝이 서로의 위로 되돌아왔을 때만 닿은 것
        const [after, before] = [step === 1, step > 0 && step === x.last];
        if (after || before) {
          if ((after && (lies(x.b, y) || lies(y.a, x))) || (before && (lies(y.b, x) || lies(x.a, y)))) return true;
          continue;
        }
        if (lies(x.a, y) || lies(x.b, y) || lies(y.a, x) || lies(y.b, x)) return true;
        if (side(x.a, x.b, y.a) * side(x.a, x.b, y.b) < 0 && side(y.a, y.b, x.a) * side(y.a, y.b, x.b) < 0) return true;
      }
    for (const key of cellsOn(x.a, x.b, size)) {
      const l = cells.get(key);
      if (l) l.push(i);
      else cells.set(key, [i]);
    }
  }
  return false;
}

/** 판의 토막을 뒤집은 것(도는 쪽을 맞출 때) */
const flip = (parts: readonly Part[]): Part[] => parts.map(({ a, b, round }): Part => ({ a: b, b: a, ...(round ? { round: { ...round, sweep: -round.sweep } } : {}) })).reverse();
/** 넓은 면에서 파낸 것의 입구(자르는 자리가 재단 윤곽과 맞아야 한다). 옆면 구멍과 옆면 홈의 네모는 여기서 그대로 두고 sidecuts.ts가 자른다(577차) */
const DUG = /^(POCKET|BACK|VEE|DOVETAIL|TSLOT)/;

/** 부품 하나: 마감 고리들과 붙인 테이프 → 재단 고리들. fine: 1을 나누는 눈금(파일 단위) */
export function trimLoops(loops: readonly PlateLoop[], tapes: readonly Tape[], fine: number): Trimmed | TrimWhy {
  const tiny = 20 / fine;
  const slack = fine === 1e5 ? 0.01 : 0.25;
  const out = [...loops];
  const parts: Trimmed['parts'] = new Map();
  const draw = (l: readonly (Part | null)[]): (Seg | null)[] => l.map((p) => (p ? (segsOf([p], (x) => x, 1, fine)[0] ?? null) : null));
  const rings = new Map<number, Part[]>();
  /** 들인 바깥 윤곽의 토막(마감 자리)과 두께: 홈이 거기까지 트였는지 */
  const taped: { p: Part; by: number }[] = [];
  let edge: Part[] | null = null;
  for (const [i, { layer, segs }] of loops.entries()) {
    if (layer !== 'OUTLINE' && layer !== 'HOLES') continue;
    const mine = tapes.filter((t) => t.loop === i);
    const whole = chain(segs, layer === 'OUTLINE' ? 1 : -1);
    if (!whole) {
      if (mine.some((t) => t.thick > 0)) return 'cross';
      continue;
    }
    if (layer === 'OUTLINE') edge = whole;
    rings.set(i, whole);
    const by = thicks(whole, mine, slack);
    if (typeof by === 'string') return by;
    if (!by.some(Boolean)) continue;
    const got = inset(whole, by, tiny);
    if (typeof got === 'string') return got;
    rings.set(i, got.filter((x) => x !== null));
    const made = draw(got);
    parts.set(i, made);
    out[i] = { ...loops[i]!, segs: made.filter((x) => x !== null) };
    if (layer === 'OUTLINE') edge = rings.get(i)!;
    if (layer === 'OUTLINE') whole.forEach((p, k) => by[k] && taped.push({ p, by: by[k] }));
  }
  if (!edge) return 'cross';
  if (parts.size && crossing([...rings.values()], 10 * tiny)) return 'cross';
  if (taped.length) {
    const size = Math.max(taped.reduce((s, { p }) => s + gap(p.a, p.b), 0) / taped.length, 1e3 * tiny);
    const cells = new Map<string, number[]>();
    taped.forEach(({ p }, i) => {
      for (const [a, b] of chords(p))
        for (const key of cellsOn(a, b, size)) {
          const l = cells.get(key);
          if (l) l.push(i);
          else cells.set(key, [i]);
        }
    });
    const under = (q: Part): number => {
      const at = middle(q);
      const near = new Set([...cellsOn(at, at, size, 1)].flatMap((key) => cells.get(key) ?? []));
      for (const i of near) if ([q.a, q.b, at].every((x) => on(taped[i]!.p, x, slack / 5))) return taped[i]!.by;
      return 0;
    };
    for (const [i, { layer, segs }] of loops.entries()) {
      if (!DUG.test(layer)) continue;
      const one = chain(segs, 1);
      const ring = one ?? chain(segs, -1);
      if (!ring) continue;
      const left = one ? ring : flip(ring);
      const by = left.map(under);
      if (!by.some(Boolean)) continue;
      const got = left.length > 1 ? inset(left, by, tiny) : 'round';
      // 테이프보다 얕은 홈 등은 마감 자리 그대로
      if (typeof got !== 'string') out[i] = { ...loops[i]!, segs: draw(got).filter((x) => x !== null) };
    }
  }
  return { loops: out, box: reachOf([{ layer: 'OUTLINE', parts: edge }]), parts };
}
/** 옆면 재질의 구간. loop가 없으면 바깥 윤곽 */
export type Spot = PlateRimHole | (PlateRimSpan & { loop?: undefined });
/** 목록의 줄 하나: 옆면 재질마다의 구간과 그 재질의 테이프 두께(파일 단위, 읽을 수 없으면 NaN) → 재단 고리들이나 까닭. 뺄 것이 없으면 null */
export function trimRow(rims: readonly PlateRim[] = [], loops: readonly PlateLoop[], thick: ReadonlyMap<string, number>, fine: number): Trimmed | TrimWhy | null {
  const mine = rims.filter((x) => thick.get(x.mat));
  if (rims.some((x) => Number.isNaN(thick.get(x.mat)))) return 'text';
  if (!mine.length) return null;
  if (mine.some((x) => x.mixed)) return 'mixed';
  const outline = loops.findIndex((l) => l.layer === 'OUTLINE');
  return trimLoops(loops, mine.flatMap(({ mat, spans, holes = [] }) => [...spans, ...holes].map(({ loop = outline, on, thin, slant }: Spot): Tape => ({ loop, on: on!, thick: thick.get(mat)!, ...(thin ? { thin } : {}), ...(slant ? { slant } : {}) }))), fine);
}
/** 토막의 가운데 점 */
function middle({ a, b, round }: Part): P2 {
  if (!round) return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const t = Math.atan2(a[1] - round.c[1], a[0] - round.c[0]) + round.sweep / 2;
  return [round.c[0] + round.r * Math.cos(t), round.c[1] + round.r * Math.sin(t)];
}
/** 토막을 따라가는 곧은 줄들(칸을 찾을 때만 쓴다) */
function chords(p: Part): [P2, P2][] {
  const { a, b, round } = p;
  if (!round) return [[a, b]];
  const { c, r, sweep } = round;
  const [n, t] = [Math.max(2, Math.ceil(Math.abs(sweep) / 0.05)), Math.atan2(a[1] - c[1], a[0] - c[0])];
  const at = (k: number): P2 => [c[0] + r * Math.cos(t + (sweep * k) / n), c[1] + r * Math.sin(t + (sweep * k) / n)];
  return Array.from({ length: n }, (_, k) => [at(k), at(k + 1)]);
}
/** 점이 토막 위에 있나 */
function on({ a, b, round }: Part, p: P2, slack: number): boolean {
  if (!round) {
    const l = gap(a, b);
    const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const [s, off] = [dot([p[0] - a[0], p[1] - a[1]], d), cross(d, [p[0] - a[0], p[1] - a[1]])];
    return Math.abs(off) <= slack && s >= -slack && s <= l + slack;
  }
  const { c, r, sweep } = round;
  if (Math.abs(gap(p, c) - r) > slack) return false;
  if (gap(p, a) <= slack || gap(p, b) <= slack) return true;
  const t = (((Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(a[1] - c[1], a[0] - c[0])) * Math.sign(sweep)) % FULL + FULL) % FULL;
  return t <= Math.abs(sweep);
}

/** 같은 줄기에 놓인 두 조각의 겹친 데(두께를 빼지 않은 변의 일부에만 칠한 재질 — 옆 변을 들여 짧아진 토막 밖은 버린다). 겹치지 않으면 null */
export function within(s: Seg, room: Seg): Seg | null {
  if (s.kind === 'line' && room.kind === 'line') {
    const l = gap(room.a, room.b);
    const at = (p: P2): number => Math.min(1, Math.max(0, dot([p[0] - room.a[0], p[1] - room.a[1]], [room.b[0] - room.a[0], room.b[1] - room.a[1]]) / l ** 2));
    const [p, q] = [at(s.a), at(s.b)];
    const put = (t: number): P2 => (t === 0 ? room.a : t === 1 ? room.b : [room.a[0] + (room.b[0] - room.a[0]) * t, room.a[1] + (room.b[1] - room.a[1]) * t]);
    return p === q ? null : { kind: 'line', a: put(p), b: put(q) };
  }
  if (s.kind !== 'arc' || room.kind !== 'arc') return s;
  const turn = (t: number): number => ((t % FULL) + FULL) % FULL;
  const long = turn(room.to - room.from);
  const lead = wrap(s.from - room.from - long / 2) + long / 2;
  const [from, to] = [Math.max(0, lead), Math.min(long, lead + turn(s.to - s.from))];
  return to > from ? { kind: 'arc', c: room.c, r: room.r, from: room.from + from, to: room.from + to } : null;
}
