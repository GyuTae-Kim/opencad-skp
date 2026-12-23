/** 574차: 옆면마다 재질을 골라 칠한 판을 mm로 짓고, 둘레의 어디에 무엇을 칠했는지의 답을 함께 내는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다) */
import type { PlateLoop, PlateRow } from '../src/app/protocol';
import { type Bite, carved, type P2 } from './plateents';
import type { EdgeProps, Ents, FaceSpec, Model, V } from './twowriters';

/** 면 하나의 칠: 바깥쪽과 안쪽의 재질(없으면 칠하지 않음), rev: 앞면이 안을 보게 뒤집어 그린 면 */
export interface Paint { out?: number; in?: number; rev?: boolean }
/** 둘레의 한 구간: 두 끝, 재질, 두께의 일부만인가, 그 변의 길이, 바깥을 보는 쪽(호면 없음) */
export interface RimWant { mat: number; thin: boolean; a: P2; b: P2; len: number; edge: number; out?: P2 }
export interface RimTruth {
  /** 변(이어진 한 줄이나 호)의 두 끝 */
  edges: { a: P2; b: P2; arc: boolean }[];
  wants: RimWant[];
  /** 관통 구멍의 둘레 */
  inner: Map<number, number>;
  around: number;
}
const dist = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const face = (loop: number[], p: Paint, holes: number[][] = []): FaceSpec => {
  const loops = [loop, ...holes].map((l) => (p.rev ? [...l].reverse() : l));
  const [mat, back] = p.rev ? [p.in, p.out] : [p.out, p.in];
  return { loops, ...(mat === undefined ? {} : { mat }), ...(back === undefined ? {} : { back }) };
};

export interface Panel {
  /** 반시계 방향의 윤곽. arcs[i]: i째 변이 든 호의 번호와 그 가운데 */
  outline: P2[];
  arcs?: ({ id: number; c: P2 } | undefined)[];
  /** 아래에서 위로. in[i]: 그 높이에서 i째 변이 안으로 들어온 거리(없으면 0) */
  levels: { z: number; in?: number[] }[];
  /** 변마다, 두 높이 사이의 띠마다 */
  paint: Paint[][];
  /** 띠의 칠이 같고 한 평면이면 한 면으로(변마다) */
  one?: boolean[];
  top: Paint;
  bottom: Paint;
  /** 시계 방향의 네모난 관통 구멍 */
  holes?: { pts: P2[]; paint: Paint[] }[];
}
const same = (a: Paint, b: Paint): boolean => a.out === b.out && a.in === b.in && !!a.rev === !!b.rev;
/** 그 높이의 윤곽 */
function ringAt(outline: readonly P2[], by: readonly number[] = []): P2[] {
  const n = outline.length;
  const line = (i: number): { p: P2; d: P2 } => {
    const [a, b] = [outline[i]!, outline[(i + 1) % n]!];
    const l = dist(a, b);
    const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const k = by[i] ?? 0;
    return { p: [a[0] - d[1] * k, a[1] + d[0] * k], d };
  };
  return outline.map((_, i): P2 => {
    const [x, y] = [line((i + n - 1) % n), line(i)];
    const cross = x.d[0] * y.d[1] - x.d[1] * y.d[0];
    if (Math.abs(cross) < 1e-9) return y.p;
    const t = ((y.p[0] - x.p[0]) * y.d[1] - (y.p[1] - x.p[1]) * y.d[0]) / cross;
    return [x.p[0] + x.d[0] * t, x.p[1] + x.d[1] * t];
  });
}
export function panelEnts({ outline, arcs = [], levels, paint, one = [], top, bottom, holes = [] }: Panel): Ents {
  const pts: V[] = [];
  const put = (p: P2, z: number): number => pts.push([p[0], p[1], z].map((v) => v / 25.4) as V) - 1;
  const n = outline.length;
  const rings = levels.map(({ z, in: by }) => ringAt(outline, by).map((p) => put(p, z)));
  const last = levels.length - 1;
  const cuts = holes.map(({ pts }) => [levels[0]!.z, levels[last]!.z].map((z) => pts.map((p) => put(p, z))));
  const faces: FaceSpec[] = [face([...rings[0]!].reverse(), bottom, cuts.map((c) => [...c[0]!].reverse())), face(rings[last]!, top, cuts.map((c) => c[1]!))];
  const props = new Map<string, EdgeProps>();
  const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const at = (k: number): number => levels[k]!.in?.[i] ?? 0;
    for (let k = 0; k < last; ) {
      let to = k + 1;
      while (one[i] && to < last && at(k) === 0 && at(k + 1) === 0 && at(to + 1) === 0 && same(paint[i]![k]!, paint[i]![to]!)) to++;
      const up = Array.from({ length: to - k + 1 }, (_, m) => k + m);
      faces.push(face([...up.map((m) => rings[m]![i]!).reverse(), ...up.map((m) => rings[m]![j]!)], paint[i]![k]!));
      k = to;
    }
    const arc = arcs[i];
    if (arc) rings.forEach((r, k) => props.set(key(r[i]!, r[j]!), { arc: arc.id * levels.length + k }));
    if (arc && arcs[(i + n - 1) % n]?.id === arc.id) for (let k = 0; k < last; k++) props.set(key(rings[k]![i]!, rings[k + 1]![i]!), { soft: true, smooth: true });
  }
  holes.forEach(({ pts, paint }, h) => pts.forEach((_, i) => {
    const j = (i + 1) % pts.length;
    const [lo, hi] = cuts[h]!;
    faces.push(face([lo![i]!, lo![j]!, hi![j]!, hi![i]!], paint[i]!));
  }));
  const count = Math.max(0, ...arcs.map((a) => (a ? a.id + 1 : 0))) * levels.length;
  const arc = { center: [0, 0, 0] as V, normal: [0, 0, 1] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 };
  return { pts, faces, edge: (p, q) => props.get(key(p, q)) ?? {}, ...(count ? { arcs: Array.from({ length: count }, () => arc) } : {}) };
}

/** 이어진 같은 줄의 조각들 → 변과 칠한 구간. mats: 그 조각에 보이는 재질들(0 = 없음) */
interface Bit { a: P2; b: P2; mats: Set<number>; out?: P2; arc?: number; len: number }
function chained(bits: readonly Bit[], close = true): Pick<RimTruth, 'edges' | 'wants' | 'around'> {
  const joined = (x: Bit, y: Bit): boolean => (x.arc !== undefined ? x.arc === y.arc : y.arc === undefined && x.out![0] * y.out![0] + x.out![1] * y.out![1] > 1 - 1e-9) && dist(x.b, y.a) < 1e-6;
  const n = bits.length;
  const first = bits.findIndex((b, i) => !joined(bits[(i + n - 1) % n]!, b));
  const round = first < 0;
  const l = Array.from({ length: n }, (_, i) => bits[((round ? 0 : first) + i) % n]!);
  const runs: Bit[][] = [];
  for (const b of l) {
    const last = runs[runs.length - 1];
    if (last && joined(last[last.length - 1]!, b)) last.push(b);
    else runs.push([b]);
  }
  void close;
  const wants: RimWant[] = [];
  for (const run of runs) {
    const edge = run.reduce((s, b) => s + b.len, 0);
    const open = new Map<string, RimWant>();
    for (const b of run) {
      const here = new Set<string>();
      for (const mat of b.mats) {
        if (!mat) continue;
        const [thin, id] = [b.mats.size > 1, `${mat},${b.mats.size > 1}`];
        here.add(id);
        const w = open.get(id);
        if (w) Object.assign(w, { b: b.b, len: w.len + b.len });
        else {
          const x: RimWant = { mat, thin, a: b.a, b: b.b, len: b.len, edge, ...(b.out && b.arc === undefined ? { out: b.out } : {}) };
          wants.push(x);
          open.set(id, x);
        }
      }
      for (const id of [...open.keys()]) if (!here.has(id)) open.delete(id);
    }
  }
  return { edges: runs.map((r) => ({ a: r[0]!.a, b: r[r.length - 1]!.b, arc: r[0]!.arc !== undefined })), wants, around: bits.reduce((s, b) => s + b.len, 0) };
}
/** 지은 대로의 답. bare: 칠하지 않은 면에 보이는 재질(그룹에 칠한 것, 없으면 0) — 재질 번호는 1부터 */
export function panelTruth({ outline, arcs = [], levels, paint, holes = [] }: Panel, bare = 0): RimTruth {
  const seen = (p: Paint): number => (p.out === undefined ? bare : p.out + 1);
  const n = outline.length;
  const bits = outline.map((a, i): Bit => {
    const b = outline[(i + 1) % n]!;
    const at = (k: number): number => levels[k]!.in?.[i] ?? 0;
    const bands = paint[i]!.map((p, k) => ({ p, flat: at(k) === 0 && at(k + 1) === 0, near: at(k) === 0 || at(k + 1) === 0 }));
    const show = bands.some((x) => x.flat) ? bands.filter((x) => x.flat) : bands.filter((x) => x.near);
    const l = dist(a, b);
    const arc = arcs[i];
    const r = arc && dist(a, arc.c);
    return { a, b, mats: new Set(show.map((x) => seen(x.p))), out: [(b[1] - a[1]) / l, -(b[0] - a[0]) / l], ...(arc ? { arc: arc.id } : {}), len: r ? 2 * r * Math.asin(l / 2 / r) : l };
  });
  const inner = new Map<number, number>();
  for (const { pts, paint } of holes) pts.forEach((p, i) => { const m = seen(paint[i]!); if (m) inner.set(m, (inner.get(m) ?? 0) + dist(p, pts[(i + 1) % pts.length]!)); });
  return { ...chained(bits), inner };
}

/** 상자에서 파낸 판: 평면(축·자리·보는 쪽)마다 하나로 칠한다 */
export function carvedPanel(size: V, bites: Bite[], paint: (axis: number, at: number, up: boolean) => Paint, lines = false, bare = 0): { ents: Ents; truth: RimTruth } {
  const e = carved(size, bites, { lines });
  const planes = new Map<string, Paint>();
  const of = (axis: number, at: number, up: boolean): Paint => {
    const id = `${axis},${at.toFixed(3)},${up}`;
    let p = planes.get(id);
    if (!p) planes.set(id, (p = paint(axis, at, up)));
    return p;
  };
  const faces = e.faces!.map((f) => {
    const l = f.loops[0]!.map((i) => e.pts![i]!);
    const axis = [0, 1, 2].find((k) => l.every((p) => Math.abs(p[k]! - l[0]![k]!) < 1e-9))!;
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3];
    const area = l.reduce((s, p, i) => s + p[u]! * l[(i + 1) % l.length]![v]! - l[(i + 1) % l.length]![u]! * p[v]!, 0);
    return face(f.loops[0]!, of(axis, l[0]![axis]! * 25.4, area > 0), f.loops.slice(1));
  });
  // 답: 위에서 본 칸 가운데 하나라도 남은 것이 판이고, 그 바깥 경계가 둘레다
  const ticks = [0, 1].map((k) => [...new Set([0, size[k]!, ...bites.flatMap((b) => [b[k]!, b[k + 3]!])])].filter((v) => v >= 0 && v <= size[k]!).sort((a, b) => a - b));
  const zs = [...new Set([0, size[2], ...bites.flatMap((b) => [b[2], b[5]])])].filter((v) => v >= 0 && v <= size[2]).sort((a, b) => a - b);
  const [nx, ny] = ticks.map((t) => t.length - 1) as [number, number];
  const inside = (i: number, j: number): boolean => {
    if (i < 0 || j < 0 || i >= nx || j >= ny) return false;
    const [x, y] = [(ticks[0]![i]! + ticks[0]![i + 1]!) / 2, (ticks[1]![j]! + ticks[1]![j + 1]!) / 2];
    return zs.slice(1).some((z, k) => { const m = (z + zs[k]!) / 2; return !bites.some((b) => x > b[0] && x < b[3] && y > b[1] && y < b[4] && m > b[2] && m < b[5]); });
  };
  /** 바깥에서 이어진 빈 칸 */
  const air = new Set<string>();
  const go: [number, number][] = [[-1, -1]];
  while (go.length) {
    const [i, j] = go.pop()!;
    if (i < -1 || j < -1 || i > nx || j > ny || air.has(`${i},${j}`) || inside(i, j)) continue;
    air.add(`${i},${j}`);
    go.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  const seen = (p: Paint): number => (p.out === undefined ? bare : p.out + 1);
  const bits: Bit[] = [];
  const inner = new Map<number, number>();
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      if (!inside(i, j)) continue;
      const [x0, x1, y0, y1] = [ticks[0]![i]!, ticks[0]![i + 1]!, ticks[1]![j]!, ticks[1]![j + 1]!];
      for (const [di, dj, a, b] of [[-1, 0, [x0, y1], [x0, y0]], [1, 0, [x1, y0], [x1, y1]], [0, -1, [x0, y0], [x1, y0]], [0, 1, [x1, y1], [x0, y1]]] as [number, number, P2, P2][]) {
        if (inside(i + di, j + dj)) continue;
        const axis = di ? 0 : 1;
        const mat = seen(of(axis, a[axis], di + dj > 0));
        const len = dist(a, b);
        if (air.has(`${i + di},${j + dj}`)) bits.push({ a, b, mats: new Set([mat]), out: [di, dj], len });
        else if (mat) inner.set(mat, (inner.get(mat) ?? 0) + len);
      }
    }
  // 한 줄로: 끝이 이어지는 차례(모퉁이만 맞닿은 데가 없는 모양이라 갈리지 않는다)
  const next = new Map(bits.map((b) => [b.a.join(), b]));
  const loop: Bit[] = [];
  for (let b = bits[0]!; !loop.length || b !== loop[0]; b = next.get(b.b.join())!) loop.push(b);
  return { ents: { ...e, faces }, truth: { ...chained(loop), inner } };
}

const FINE = 0.03;
/** 앱이 적은 줄이 답과 같은가(다르면 그 글). names: 재질 번호 → 이름 */
export function rimDiff(row: Pick<PlateRow, 'rims'>, loops: readonly PlateLoop[], t: RimTruth, names: readonly string[], slack = FINE): string {
  const rims = row.rims ?? [];
  const spans = rims.flatMap((r) => r.spans.map((s) => ({ ...s, mat: names.indexOf(r.mat) })));
  const near = (x: number, y: number): boolean => Math.abs(x - y) <= slack + 2e-5 * Math.abs(y);
  for (const mat of new Set([...rims.map((r) => names.indexOf(r.mat)), ...t.wants.map((w) => w.mat), ...t.inner.keys()])) {
    const r = rims.find((x) => x.mat === names[mat]);
    const mine = t.wants.filter((w) => w.mat === mat);
    const [len, inner] = [mine.reduce((s, w) => s + w.len, 0), t.inner.get(mat) ?? 0];
    if (!near(r?.len ?? 0, len) || !near(r?.inner ?? 0, inner)) return `재질 ${mat}: 길이 ${r?.len ?? 0} (답 ${len.toFixed(3)}), 구멍 ${r?.inner ?? 0} (답 ${inner.toFixed(3)})`;
    if (!!r?.around !== (mine.length > 0 && !mine.some((w) => w.thin) && near(len, t.around))) return `재질 ${mat}: 둘레 모두 ${!!r?.around}`;
  }
  if (spans.length !== t.wants.length) return `구간 ${spans.length} (답 ${t.wants.length})`;
  const outline = loops.find((l) => l.layer === 'OUTLINE')!.segs;
  type Seg = (typeof outline)[number];
  const tips = (s: Seg): P2[] => (s.kind === 'line' ? [s.a, s.b] : s.kind === 'circle' ? [] : [s.from, s.to].map((a): P2 => [s.c[0] + s.r * Math.cos(a), s.c[1] + s.r * Math.sin(a)]));
  const corners = outline.flatMap(tips);
  const lead = t.edges.filter((e) => !e.arc).sort((a, b) => dist(b.a, b.b) - dist(a.a, a.b))[0];
  const say = (): string => JSON.stringify({ 앱: spans.map(({ mat, side, edge, len, thin }) => [mat, side, edge, len, !!thin]), 답: t.wants.map((w) => [w.mat, +w.edge.toFixed(2), +w.len.toFixed(2), w.thin, w.a.map((v) => +v.toFixed(1)), w.b.map((v) => +v.toFixed(1))]) });
  if (!lead) return '';
  let tried = 0;
  for (const s of outline) {
    if (s.kind !== 'line' || !near(dist(s.a, s.b), dist(lead.a, lead.b))) continue;
    for (const [p, q] of [[s.a, s.b], [s.b, s.a]] as const)
      for (const m of [1, -1]) {
        // lead를 p→q로 옮기는 돌림(m = -1이면 먼저 비춘다)
        const flat = ([x, y]: P2): P2 => [x, m * y];
        const [a, b] = [flat(lead.a), flat(lead.b)];
        const turn = Math.atan2(q[1] - p[1], q[0] - p[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]);
        const [c, n] = [Math.cos(turn), Math.sin(turn)];
        const way = ([x, y]: P2): P2 => [x * c - y * n, x * n + y * c];
        const at = (v: P2): P2 => { const [x, y] = flat(v); const [i, j] = way([x - a[0], y - a[1]]); return [p[0] + i, p[1] + j]; };
        const on = (v: P2): boolean => corners.some((k) => dist(k, at(v)) <= 3 * slack);
        if (!t.edges.every((e) => on(e.a) && on(e.b))) continue;
        tried++;
        const left = [...spans];
        const lost = t.wants.filter((w) => {
          const out = w.out && way(flat(w.out));
          const side = !out ? 5 : out[0] < -0.999998 ? 0 : out[0] > 0.999998 ? 1 : out[1] > 0.999998 ? 2 : out[1] < -0.999998 ? 3 : 4;
          const [x, y] = [at(w.a), at(w.b)];
          const i = left.findIndex((g) => {
            const l = g.segs.flatMap(tips);
            return g.mat === w.mat && g.side === side && !!g.thin === w.thin && near(g.len, w.len) && near(g.edge, w.edge) && l.length === 2 && ((dist(l[0]!, x) < 4 * slack && dist(l[1]!, y) < 4 * slack) || (dist(l[1]!, x) < 4 * slack && dist(l[0]!, y) < 4 * slack));
          });
          if (i < 0) return true;
          left.splice(i, 1);
          return false;
        });
        if (!lost.length) return '';
      }
  }
  return `${tried ? '자리가 다름' : '윤곽을 포개지 못함'} ${say()}`;
}

export interface RimCase { m: Model; truth: RimTruth; tags: string[]; names: string[] }
const NAMES = ['', '흰 판', '참나무', '엣지 흰색', '엣지 참나무', '검정'];
/**
 * 무작위 판 하나. 꼴(네모, 꺾인 판, 비스듬한 변, 둥근 모서리, 파낸 상자), 변마다 나눠 칠하기(길이로, 두께로), 연귀와 모깎기, 구멍, 앞뒤가 뒤집힌 면, 안팎이 다른 칠, 그룹에 칠한 것,
 * 임의 각도 · 거울 · 늘임, 뒷면 색을 적은 스타일이 있고 없음
 */
export function rimCase(roll: () => number): RimCase {
  const ri = (a: number, b: number): number => a + Math.floor(roll() * (b - a + 1));
  const pick = <X,>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const tags = new Set<string>();
  const style = roll() < 0.7;
  const group = roll() < 0.3 ? ri(0, 4) : undefined;
  if (group !== undefined) tags.add('그룹에 칠함');
  const paint = (l: readonly (number | undefined)[]): Paint => {
    const out = pick(l);
    // 뒷면 색을 모르는 모형에서는 칠하지 않은 쪽이 맞은편과 같아 보인다(화면도 그렇다)
    const back = roll() < 0.4 && (style || out !== undefined) ? ri(0, 4) : undefined;
    const rev = roll() < 0.4;
    if (rev) tags.add('뒤집힌 면');
    if (back !== undefined && back !== out) tags.add('안팎이 다름');
    if (!style && rev && out !== undefined && back === undefined) return { out, in: out, rev };
    return { ...(out === undefined ? {} : { out }), ...(back === undefined ? {} : { in: back }), ...(rev ? { rev } : {}) };
  };
  const few = [undefined, ri(0, 4), ri(0, 4)];
  const side = (): Paint => paint(few);
  const wide = (): Paint => paint([0, undefined]);
  const T = pick([12, 18, 18, 25]);
  const bare = group === undefined ? 0 : group + 1;
  const kind = pick(['rect', 'rect', 'ell', 'skew', 'round', 'carved', 'carved']);
  let [ents, truth]: [Ents, RimTruth] = [{}, { edges: [], wants: [], inner: new Map(), around: 0 }];
  const [L, W] = [ri(300, 900), ri(150, 290)];
  if (kind === 'carved') {
    tags.add('파낸 상자');
    const bites: Bite[] = [];
    // 끝에서 끝까지의 턱과 홈, 변을 끊는 따냄, 모퉁이 따냄, 옆면의 막힌 구멍, 관통한 네모 구멍
    if (roll() < 0.4) bites.push([0, W - 12, T - 6, L, W, T]);
    if (roll() < 0.4) bites.push([60, 0, T - 5, 72, W, T]);
    if (roll() < 0.5) bites.push([120, 0, 0, 170, 25, T]), tags.add('변을 끊는 따냄');
    if (roll() < 0.4) bites.push([L - 40, 0, 0, L, 30, T]), tags.add('모퉁이 따냄');
    if (roll() < 0.4) bites.push([0, 50, 4, 20, 90, T - 4]), tags.add('옆면 구멍');
    if (roll() < 0.4) bites.push([190, 60, 0, 240, 110, T]), tags.add('관통 구멍');
    const lines = roll() < 0.3;
    if (lines) tags.add('선으로 나눈 면');
    const top = [wide(), wide()];
    ({ ents, truth } = carvedPanel([L, W, T], bites, (axis, _at, up) => (axis === 2 ? top[up ? 1 : 0]! : side()), lines, bare));
  } else {
    let outline: P2[] = kind === 'ell' ? [[0, 0], [L, 0], [L, 80], [140, 80], [140, W], [0, W]] : kind === 'skew' ? [[0, 0], [L, 0], [L, W - 60], [L - 90, W], [40, W], [0, W - 30]] : [[0, 0], [L, 0], [L, W], [0, W]];
    const arcs: Panel['arcs'] = [];
    if (kind === 'ell') tags.add('꺾인 판');
    if (kind === 'skew') tags.add('비스듬한 변');
    if (kind === 'round') {
      tags.add('둥근 모서리');
      const r = pick([20, 50]);
      const n = pick([3, 6, 12]);
      const out: P2[] = [];
      ([[L - r, r, -90], [L - r, W - r, 0], [r, W - r, 90], [r, r, 180]] as const).forEach(([x, y, from], id) => {
        for (let k = 0; k <= n; k++) {
          if (k < n) arcs[out.length] = { id, c: [x, y] };
          const t = ((from + (90 * k) / n) * Math.PI) / 180;
          out.push([x + r * Math.cos(t), y + r * Math.sin(t)]);
        }
      });
      outline = out;
    }
    // 곧은 변을 길이로 나눈다
    const cut: P2[] = [];
    const bend: Panel['arcs'] = [];
    const from: number[] = [];
    outline.forEach((a, i) => {
      const b = outline[(i + 1) % outline.length]!;
      const l = dist(a, b);
      // 연귀의 안쪽 끝과, 서로와 겹치지 않는 데에서
      const many = !arcs[i] && l > 120 && roll() < 0.4 ? ri(1, 2) : 0;
      if (many) tags.add('길이로 나눔');
      const free = (l - 110) / l;
      for (const t of [0, ...Array.from({ length: many }, (_, k) => 50 / l + (free * (k + roll())) / many + (10 * k) / l)]) {
        bend[cut.length] = arcs[i];
        from.push(i);
        cut.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    });
    const levels: Panel['levels'] = [{ z: 0 }, { z: T }];
    const form = kind === 'round' ? pick(['none', 'half']) : pick(['none', 'none', 'half', 'mitre', 'chamfer', 'both']);
    const lean = outline.map(() => roll() < 0.5);
    const by = (k: number): number[] => from.map((i) => (lean[i] ? k : 0));
    if (form === 'half') levels.splice(1, 0, { z: T / 2 }), tags.add('두께로 나눔');
    if (form === 'mitre') (levels[1]!.in = by(Math.min(T, 15))), tags.add('연귀');
    if (form === 'chamfer') levels.splice(1, 0, { z: T - 4 }), (levels[2]!.in = by(4)), tags.add('모깎기');
    if (form === 'both') levels.splice(1, 0, { z: T / 2 }), (levels[0]!.in = by(5)), (levels[2]!.in = by(5)), tags.add('양쪽을 깎음');
    // 한 호는 토막마다 달리 칠하기도 하고 하나로 칠하기도 한다
    const whole = roll() < 0.7;
    const bands = cut.map((_, i): Paint[] => (bend[i] && whole && i && bend[i - 1]?.id === bend[i]!.id ? [] : levels.slice(1).map(side)));
    bands.forEach((b, i) => { if (!b.length) bands[i] = bands[i - 1]!; });
    const holes: Panel['holes'] = kind !== 'ell' && roll() < 0.3 ? [{ pts: [[100, 60], [100, 100], [180, 100], [180, 60]], paint: Array.from({ length: 4 }, side) }] : [];
    if (holes.length) tags.add('관통 구멍');
    const p: Panel = { outline: cut, arcs: bend, levels, paint: bands, one: cut.map(() => roll() < 0.5), top: wide(), bottom: wide(), holes };
    ents = panelEnts(p);
    truth = panelTruth(p, bare);
  }
  // 놓기(행마다 셋씩 적는다): 그룹에 배율이 있으면 형상은 거꾸로 줄여 둔다(호가 있으면 가로세로를 같이)
  const s = roll() < 0.3 ? (kind === 'round' ? (Array(3).fill(pick([0.5, 2])) as V) : ([pick([0.5, 1.25, 2]), pick([0.8, 1, 1.6]), 1] as V)) : ([1, 1, 1] as V);
  if (s.some((v) => v !== 1)) tags.add('늘임');
  const R = (d: number): [number, number] => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)];
  const [[p, q], [u, v], [x, y]] = [R(360 * roll()), R(roll() < 0.3 ? 0 : 360 * roll()), R(roll() < 0.3 ? 90 : 360 * roll())];
  const m = [p * u, q * u, -v, p * v * y - q * x, q * v * y + p * x, u * y, p * v * x + q * y, q * v * x - p * y, u * x];
  if (roll() < 0.4) {
    tags.add('거울');
    for (const i of [0, 1, 2]) m[i] = -m[i]!;
  }
  const placed = [...m.map((w, i) => w * s[i % 3]!), 10 * roll(), 10 * roll(), 10 * roll(), 1];
  const small: Ents = { ...ents, pts: ents.pts!.map((w) => w.map((c, k) => c / s[k]!) as V) };
  return {
    m: {
      materials: NAMES.slice(1).map((name, i) => ({ name, rgb: [40 * i, 90, 200 - 30 * i] as V })),
      defs: [{ name: '판', kind: 'component', ents: small }],
      root: { insts: [{ kind: 'component', def: 0, m: placed, ...(group === undefined ? {} : { mat: group }) }] },
      options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
      ...(style ? { render: { background: [255, 255, 255], foreground: [0, 0, 0], front: [255, 255, 255], back: [160, 170, 200] } } : {}),
    },
    truth,
    tags: [...tags],
    names: NAMES,
  };
}
