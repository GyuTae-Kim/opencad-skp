/** 573차: 원뿔과 비스듬한 벽이 든 가공(끝이 뾰족한 구멍, 접시 자리, V홈·주먹장 홈·T홈)이 난 판을 mm로 짓는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다) */
import type { PlateLoop, PlateRow } from '../src/app/protocol';
import type { EdgeProps, Ents, FaceSpec, V } from './twowriters';

export type P2 = [number, number];
/** 난 면. 앞면 top, 뒷면 bot, 옆면은 보는 방향 */
export type On = 'top' | 'bot' | 'x-' | 'x+' | 'y-' | 'y+';
/** 돌려 깎은 것: prof는 [깊이, 반지름]의 차례. 반지름 0으로 끝나면 뾰족하다. through: 맞은편 면까지 */
export interface Turned {
  on: On;
  at: P2;
  prof: [number, number][];
  through?: boolean;
  n?: number;
  phase?: number;
  /** 원의 곡선 번호 없이 다각형으로만 */
  plain?: boolean;
  /** 이 홈(cuts의 몇째)의 바닥에서 판다. 깊이는 그 바닥에서 */
  floor?: number;
}
/** 한 방향으로 늘인 홈: along 방향의 s[0]~s[1], prof는 [깊이, 폭 방향의 자리]의 차례(두 끝은 깊이 0) */
export interface Drawn {
  on: On;
  along: 'u' | 'v';
  s: P2;
  prof: P2[];
}
interface Frame { o: V; u: V; v: V; n: V; size: P2; deep: number }
const add = (p: V, d: V, k: number): V => [p[0] + d[0] * k, p[1] + d[1] * k, p[2] + d[2] * k];
export function frameOf(on: On, [w, d, h]: V): Frame {
  const f = (o: V, u: V, v: V, n: V, a: number, b: number, deep: number): Frame => ({ o, u, v, n, size: [a, b], deep });
  if (on === 'top') return f([0, 0, h], [1, 0, 0], [0, 1, 0], [0, 0, 1], w, d, h);
  if (on === 'bot') return f([0, d, 0], [1, 0, 0], [0, -1, 0], [0, 0, -1], w, d, h);
  // 옆면은 v가 두께 방향, u가 밖에서 볼 때 오른쪽(윤곽의 반시계)
  if (on === 'y-') return f([0, 0, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], w, h, d);
  if (on === 'x+') return f([w, 0, 0], [0, 1, 0], [0, 0, 1], [1, 0, 0], d, h, w);
  if (on === 'y+') return f([w, d, 0], [-1, 0, 0], [0, 0, 1], [0, 1, 0], w, h, d);
  return f([0, d, 0], [0, -1, 0], [0, 0, 1], [-1, 0, 0], d, h, w);
}
const FAR: Record<On, On> = { top: 'bot', bot: 'top', 'x-': 'x+', 'x+': 'x-', 'y-': 'y+', 'y+': 'y-' };

export function carving(size: V, turned: readonly Turned[], cuts: readonly Drawn[] = [], o: { digits?: number; bare?: boolean } = {}): Ents {
  const pts: V[] = [];
  const ids = new Map<string, number>();
  const id = (p: V): number => {
    const q = p.map((v) => (o.digits === undefined ? v / 25.4 : +(v / 25.4).toFixed(o.digits))) as V;
    const k = p.map((v) => (Math.round(v * 1e5) / 1e5 || 0).toFixed(5)).join();
    let i = ids.get(k);
    if (i === undefined) ids.set(k, (i = pts.push(q) - 1));
    return i;
  };
  const faces: FaceSpec[] = [];
  const props = new Map<string, EdgeProps>();
  const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  let arcs = 0;
  /** 면마다 뚫린 고리와, 끝으로 트인 자리의 길 */
  const holes = new Map<On, V[][]>();
  const notches = new Map<On, V[][]>();
  const floors = cuts.map((): V[][] => []);
  const put = (m: Map<On, V[][]>, on: On, l: V[]): void => void m.set(on, [...(m.get(on) ?? []), l]);
  const seen = (l: V[]): V[] => l.filter((p, k) => k === 0 || Math.hypot(...p.map((v, c) => v - l[k - 1]![c]!)) > 1e-9);
  for (const { on, at, prof, through, n = 24, phase = 0, plain, floor } of turned) {
    const f = frameOf(on, size);
    const base = floor === undefined ? 0 : Math.max(...cuts[floor]!.prof.map((p) => p[0]));
    const ring = (t: number, r: number): V[] =>
      r ? Array.from({ length: n }, (_, k) => {
        const a = (phase * Math.PI) / 180 + (2 * Math.PI * k) / n;
        return add(add(add(f.o, f.u, at[0] + r * Math.cos(a)), f.v, at[1] + r * Math.sin(a)), f.n, -t - base);
      }) : [add(add(add(f.o, f.u, at[0]), f.v, at[1]), f.n, -t - base)];
    const rings = prof.map(([t, r]) => ring(t, r));
    // u가 0보다 작은 데는 판의 밖이다: 변(u = 0)에서 잘린 자리
    const out = (p: V): number => (p[0] - f.o[0]) * f.u[0] + (p[1] - f.o[1]) * f.u[1] + (p[2] - f.o[2]) * f.u[2];
    const cut = rings.some((l) => l.some((p) => out(p) < -1e-9));
    const clip = (l: V[]): V[] => {
      if (!cut) return l;
      return l.flatMap((p, k) => {
        const q = l[(k + 1) % l.length]!;
        const [a, b] = [out(p), out(q)];
        const mid = add(p, [q[0] - p[0], q[1] - p[1], q[2] - p[2]], a / (a - b || 1));
        return [...(a >= 0 ? [p] : []), ...(a * b < 0 ? [mid] : [])];
      });
    };
    if (!cut && !plain)
      for (const l of rings) {
        if (l.length < 2) continue;
        const arc = arcs++;
        const v = l.map(id);
        v.forEach((x, k) => props.set(key(x, v[(k + 1) % n]!), { arc }));
      }
    const edge: V[] = [];
    for (let j = 1; j < rings.length; j++)
      for (let k = 0; k < n; k++) {
        const [a, b] = [rings[j - 1]!, rings[j]!];
        const e = (k + 1) % n;
        const l = clip(b.length > 1 ? [a[k]!, a[e]!, b[e]!, b[k]!] : [a[k]!, a[e]!, b[0]!]);
        if (l.length < 3) continue;
        faces.push({ loops: [l.map(id)] });
        for (const p of l) if (Math.abs(out(p)) < 1e-7) edge.push(p);
        if (!cut) props.set(key(id(a[k]!), id(b.length > 1 ? b[k]! : b[0]!)), { soft: true, smooth: true });
      }
    const last = rings.at(-1)!;
    if (cut) {
      // 윗면의 원에서 판 안에 남은 길과, 옆 변의 면에 드러난 단면
      const l = clip(rings[0]!);
      const i = l.findIndex((p, k) => Math.abs(out(p)) < 1e-7 && Math.abs(out(l[(k + 1) % l.length]!)) >= 1e-7);
      put(notches, on, [...l.slice(i), ...l.slice(0, i)]);
      const side = (p: V): number => (p[0] - f.o[0]) * f.v[0] + (p[1] - f.o[1]) * f.v[1] + (p[2] - f.o[2]) * f.v[2];
      const line = [...new Map(edge.map((p) => [id(p), p])).values()].sort((a, b) => side(a) - side(b));
      put(notches, (Object.keys(FAR) as On[]).find((x) => frameOf(x, size).n.every((v, c) => Math.abs(v + f.u[c]!) < 1e-9))!, line);
      continue;
    }
    if (floor === undefined) put(holes, on, [...rings[0]!].reverse());
    else floors[floor]!.push([...rings[0]!].reverse());
    if (through) put(holes, FAR[on], last);
    else if (last.length > 1) faces.push({ loops: [last.map(id)] });
  }
  /** 면을 통째로 가로지른 홈은 그 면을 띠로 나눈다 */
  const bands = new Map<On, { along: 'u' | 'v'; lines: P2[] }>();
  cuts.forEach(({ on, along, s, prof }, i) => {
    const f = frameOf(on, size);
    const [a, b] = along === 'u' ? [f.u, f.v] : [f.v, f.u];
    // u×v = n이라 v를 따라 늘이면 폭의 방향이 뒤집힌다
    const path = along === 'u' ? prof : [...prof].reverse();
    const at = (k: 0 | 1, [t, w]: P2): V => add(add(add(f.o, a, s[k]), b, w), f.n, -t);
    const deep = Math.max(...prof.map((p) => p[0]));
    for (let k = 1; k < path.length; k++) {
      const [p, q] = [path[k - 1]!, path[k]!];
      const own = p[0] === deep && q[0] === deep ? floors[i]! : [];
      faces.push({ loops: [[at(0, p), at(1, p), at(1, q), at(0, q)].map(id), ...own.map((l) => l.map(id))] });
    }
    const whole = f.size[along === 'u' ? 0 : 1];
    const open = [s[0] <= 0, s[1] >= whole];
    const ends = [path.map((p) => at(0, p)), path.map((p) => at(1, p))] as const;
    const sideOn = (k: 0 | 1): On => (Object.keys(FAR) as On[]).find((x) => frameOf(x, size).n.every((v, c) => Math.abs(v - (k ? 1 : -1) * a[c]!) < 1e-9))!;
    ends.forEach((l, k) => {
      if (open[k]) put(notches, sideOn(k as 0 | 1), l);
      else faces.push({ loops: [(k ? [...l].reverse() : l).map(id)] });
    });
    const [m0, m1] = [prof[0]!, prof.at(-1)!];
    const mouth = [at(0, m0), at(1, m0), at(1, m1), at(0, m1)];
    if (open[0] && open[1]) {
      const x = bands.get(on) ?? { along, lines: [] };
      if (x.along !== along) throw new Error('가로지른 홈');
      x.lines.push([m0[1], m1[1]]);
      bands.set(on, x);
    } else if (open[0]) put(notches, on, mouth);
    else if (open[1]) put(notches, on, [mouth[1]!, mouth[0]!, mouth[3]!, mouth[2]!]);
    else put(holes, on, along === 'u' ? [...mouth].reverse() : mouth);
  });
  for (const on of Object.keys(FAR) as On[]) {
    const f = frameOf(on, size);
    const band = bands.get(on);
    const lines = [...(band?.lines ?? [])].sort((x, y) => x[0] - y[0]);
    const rows: P2[] = [];
    let from = 0;
    for (const [a, b] of lines) {
      rows.push([from, a]);
      from = b;
    }
    rows.push([from, f.size[band?.along === 'u' ? 1 : 0]]);
    const uv = (p: V): P2 => [0, 1].map((c) => { const e = c ? f.v : f.u; return (p[0] - f.o[0]) * e[0] + (p[1] - f.o[1]) * e[1] + (p[2] - f.o[2]) * e[2]; }) as P2;
    for (const [a, b] of rows) {
      const [x0, y0, x1, y1] = band?.along === 'u' ? [0, a, f.size[0], b] : band ? [a, 0, b, f.size[1]] : [0, 0, ...f.size];
      const corners: P2[] = [[x0!, y0!], [x1!, y0!], [x1!, y1!], [x0!, y1!]];
      const loop = corners.flatMap((p, k): V[] => {
        const q = corners[(k + 1) % 4]!;
        const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
        const e: P2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
        const on2 = (v: V): [number, number] => { const [x, y] = uv(v); return [(x - p[0]) * e[0] + (y - p[1]) * e[1], Math.abs((x - p[0]) * e[1] - (y - p[1]) * e[0])]; };
        const mine = (notches.get(on) ?? [])
          .map((n) => ({ n, a: on2(n[0]!), b: on2(n.at(-1)!) }))
          .filter((x) => x.a[1] < 1e-6 && x.b[1] < 1e-6 && Math.min(x.a[0], x.b[0]) > -1e-6 && Math.max(x.a[0], x.b[0]) < l + 1e-6)
          .map((x) => ({ at: Math.min(x.a[0], x.b[0]), n: x.a[0] < x.b[0] ? x.n : [...x.n].reverse() }))
          .sort((x, y) => x.at - y.at);
        return [add(add(f.o, f.u, p[0]), f.v, p[1]), ...mine.flatMap((x) => x.n)];
      });
      const inside = (l: V[]): boolean => l.every((p) => { const [x, y] = uv(p); return x > x0! - 1e-6 && x < x1! + 1e-6 && y > y0! - 1e-6 && y < y1! + 1e-6; });
      const l = seen(loop).map(id);
      faces.push({ loops: [l.filter((v, k) => v !== l[(k + 1) % l.length]), ...(holes.get(on) ?? []).filter(inside).map((h) => h.map(id))] });
    }
  }
  // 닫힌 입체인가: 반쪽 변마다 맞은편이 하나
  const half = new Map<string, number>();
  for (const { loops } of faces) for (const l of loops) l.forEach((v, k) => half.set(`${v}>${l[(k + 1) % l.length]!}`, (half.get(`${v}>${l[(k + 1) % l.length]!}`) ?? 0) + 1));
  for (const [s, k] of half) if (k !== 1 || half.get(s.split('>').reverse().join('>')) !== 1) throw new Error(`닫히지 않음 ${s} ${JSON.stringify(s.split('>').map((v) => pts[Number(v)]!.map((x) => +(x * 25.4).toFixed(3))))}`);
  return { pts, faces, edge: (a, b) => (o.bare ? {} : props.get(key(a, b)) ?? {}), ...(arcs ? { arcs: Array.from({ length: arcs }, () => ({ center: [0, 0, 0] as V, normal: [0, 0, 1] as V, xaxis: [1, 0, 0] as V, start: 0, end: 1 })) } : {}) };
}

/** 가공의 단면들(깊이·폭은 mm, 각은 도) */
const tan = (deg: number): number => Math.tan((deg * Math.PI) / 360);
export const drill = (r: number, deep: number, angle: number, small = 0): Turned['prof'] => [...(deep ? [[0, r] as [number, number]] : []), [deep, r], [deep + (r - small) / tan(angle), small]];
export const sunk = (R: number, r: number, angle: number, deep: number): Turned['prof'] => [[0, R], [(R - r) / tan(angle), r], [deep, r]];
export const vee = (mid: number, wide: number, foot: number, deep: number): P2[] => (foot ? [[0, mid - wide / 2], [deep, mid - foot / 2], [deep, mid + foot / 2], [0, mid + wide / 2]] : [[0, mid - wide / 2], [deep, mid], [0, mid + wide / 2]]);
export const tee = (mid: number, wide: number, foot: number, neck: number, deep: number): P2[] => [[0, mid - wide / 2], [neck, mid - wide / 2], [neck, mid - foot / 2], [deep, mid - foot / 2], [deep, mid + foot / 2], [neck, mid + foot / 2], [neck, mid + wide / 2], [0, mid + wide / 2]];

/** 단면(y, z — 반시계)을 x로 0~long 늘인 것: 연귀·모깎기·휜 판 같은, 가공이 아닌 비스듬한 면 */
export function prism(sect: readonly P2[], long: number): Ents {
  const n = sect.length;
  const pts = [0, long].flatMap((x) => sect.map(([y, z]): V => [x / 25.4, y / 25.4, z / 25.4]));
  const faces: FaceSpec[] = [{ loops: [sect.map((_, k) => n - 1 - k)] }, { loops: [sect.map((_, k) => n + k)] }, ...sect.map((_, k): FaceSpec => ({ loops: [[k, (k + 1) % n, n + ((k + 1) % n), n + k]] }))];
  return { pts, faces, edge: () => ({}) };
}

/** 답 하나: 갈래, 입구의 가운데와 파고드는 쪽(판의 좌표), 홈이 뻗은 쪽(없으면 0), 크기들 */
export interface CarveWant { tag: string; m: V; dir: V; way: V; nums: number[] }
export interface CarveCase {
  size: V;
  ents: Ents;
  want: CarveWant[];
  /** 읽지 못한다고 적어야 하는 것 */
  tilt: boolean;
  side: boolean;
  /** 판의 끝에서 잘린 원뿔이 있다: 비스듬한 옆면이나 비스듬히 깎인 데 가운데 하나로 적는다 */
  cut: boolean;
  /** 놓은 자세(거울이면 뒤집힌 모양으로 보인다) */
  mirror: boolean;
  slack: number;
  tags: string[];
}
const neg = (v: V): V => [-v[0], -v[1], -v[2]];
/** 답: 돌려 깎은 것. 끝이 뾰족하면 tip, 벌어졌으면 sink */
function wantOf(size: V, t: Turned, said: { tag: string; nums: number[] }): CarveWant {
  const f = frameOf(t.on, size);
  return { ...said, m: add(add(f.o, f.u, t.at[0]), f.v, t.at[1]), dir: neg(f.n), way: [0, 0, 0] };
}
const NS = [8, 12, 24, 48] as const;
/** 무작위 판 하나: 100 mm 칸마다 넓은 면의 가공 하나, 남은 옆면에 구멍이나 홈. 답은 넣은 수치에서만 셈한다 */
export function carveCase(roll: () => number): CarveCase {
  const ri = (a: number, b: number): number => a + Math.floor(roll() * (b - a + 1));
  const pick = <X,>(l: readonly X[]): X => l[ri(0, l.length - 1)]!;
  const cols = ri(2, 5);
  const T = pick([16, 18, 25, 40]);
  const size: V = [100 * cols + ri(1, 30), ri(12, 19) * 10, T];
  const [turned, cuts, want]: [Turned[], Drawn[], CarveWant[]] = [[], [], []];
  const tags: string[] = [];
  let [tilt, side, cut, ends, crossed] = [false, false, false, false, false];
  const round = (): Pick<Turned, 'n' | 'phase' | 'plain'> => ({ n: pick(NS), phase: pick([0, 7, 33]), plain: roll() < 0.4 });
  const angle = (): number => pick([60, 82, 90, 100, 118, 135]);
  const small = (r: number): number => (roll() < 0.5 ? 0 : +(r * pick([0.04, 0.1])).toFixed(2));
  /** 여덟 변의 다각형은 원으로 보지 않는다 */
  const seen = (t: Pick<Turned, 'n' | 'plain'>): boolean => t.n !== 8 || !t.plain;
  for (let c = 0; c < cols; c++) {
    const x = 100 * c + 50 + ri(-8, 8);
    const y = ri(45, size[1] - 45);
    const on = pick(['top', 'bot'] as const);
    const a = angle();
    const k = pick(['drill', 'drill', 'cone', 'sink', 'sink', 'sunk flat', 'sunk tip', 'bore sink', 'vee', 'vee', 'flat vee', 'dove', 'tee', 'asym', 'cut', 'none', 'bed']);
    tags.push(k);
    const own = round();
    const say = (t: Turned, tag: string, nums: number[]): void => {
      turned.push(t);
      if (seen(t)) want.push(wantOf(size, t, { tag, nums }));
      else tilt = true;
    };
    if (k === 'drill' || k === 'cone') {
      const r = pick([2.5, 4, 6, 10]);
      const s = small(r);
      const h = (r - s) / tan(a);
      const deep = k === 'cone' ? 0 : ri(2, Math.max(2, Math.floor(T - h - 2)));
      if (deep + h > T - 1) { tags[tags.length - 1] = 'none'; continue; }
      say({ on, at: [x, y], prof: drill(r, deep, a, s), ...own }, 'tip', [2 * r, deep, deep + h, a]);
    } else if (k === 'sink' || k === 'sunk flat' || k === 'sunk tip' || k === 'bore sink') {
      const r = pick([2, 3, 4]);
      const R = r + pick([1.5, 2.5, 4]);
      const base = k === 'bore sink' ? pick([2, 3]) : 0;
      const h = (R - r) / tan(a);
      if (base + h > T - 5) { tags[tags.length - 1] = 'none'; continue; }
      const cone: Turned['prof'] = [...(base ? [[0, R + 2], [base, R + 2]] as Turned['prof'] : []), [base, R], [base + h, r]];
      const through = k === 'sink' || k === 'bore sink';
      const deep = through ? T : T - 3;
      const t: Turned = { on, at: [x, y], prof: [...cone, [deep, r], ...(k === 'sunk tip' ? [[deep + r / 1.6, 0] as [number, number]] : [])], ...(through ? { through } : {}), ...own };
      say(t, 'sink', [2 * R, 2 * r, base, base + h, a]);
      if (k === 'sunk tip' && seen(t)) want.push(wantOf(size, t, { tag: 'tip', nums: [2 * r, deep, deep + r / 1.6, (360 / Math.PI) * Math.atan(1.6)] }));
    } else if (k === 'cut') {
      // 다른 홈에 잘린 원뿔 대신, 판의 끝으로 트인 원뿔
      if (ends) continue;
      ends = true;
      turned.push({ on, at: [ri(2, 4), 40], prof: drill(8, 0, 90), n: pick([24, 48]) });
      cut = true;
    } else if (k === 'bed') {
      // 홈의 바닥에서 시작하는 접시 자리
      const [w, d, R, r] = [40, 3, 6, 3];
      const h = (R - r) / tan(a);
      if (d + h > T - 3) continue;
      cuts.push({ on, along: 'u', s: [x - 30, x + 30], prof: [[0, y - w / 2], [d, y - w / 2], [d, y + w / 2], [0, y + w / 2]] });
      say({ on, at: [x, y], prof: [[0, R], [h, r], [T - d, r]], through: true, floor: cuts.length - 1, ...own }, 'sink', [2 * R, 2 * r, d, d + h, a]);
    } else if (k !== 'none') {
      const along = pick(['u', 'v'] as const);
      const deep = ri(3, Math.min(10, T - 6));
      const wide = pick([6, 10, 16]);
      const full = size[1];
      const s: P2 = along === 'u' ? [x - 30, x + 30] : pick([[0, full], [0, 50], [30, full - 30], [full - 60, full]] as P2[]);
      const mid = along === 'u' ? y : x;
      const open = Number(s[0] === 0) + Number(s[1] === full && along === 'v');
      if (along === 'v' && open) crossed = true;
      const foot = k === 'vee' || k === 'asym' ? 0 : k === 'flat vee' ? wide - 3 : wide + pick([4, 8]);
      const neck = k === 'tee' ? Math.floor(deep / 2) : 0;
      const prof = k === 'tee' ? tee(mid, wide, foot, neck, deep) : vee(mid, wide, foot, deep);
      if (k === 'asym') {
        prof[1] = [deep, mid + 1];
        tilt = true;
      }
      cuts.push({ on, along, s, prof });
      const f = frameOf(on, size);
      const [p, q] = along === 'u' ? [(s[0] + s[1]) / 2, mid] : [mid, (s[0] + s[1]) / 2];
      if (k !== 'asym') want.push({ tag: k === 'dove' ? 'dove' : k === 'tee' ? 'tee' : 'vee', m: add(add(f.o, f.u, p), f.v, q), dir: neg(f.n), way: along === 'u' ? f.u : f.v, nums: [s[1] - s[0], wide, foot, deep, neck, k === 'dove' || k === 'tee' ? 0 : (360 / Math.PI) * Math.atan((wide - foot) / 2 / deep)] });
    }
  }
  // 옆면: 넓은 면의 끝까지 난 홈이 없는 변에만
  for (const on of ['x-', 'x+', 'y-', 'y+'] as On[]) {
    if ((on[0] === 'y' && crossed) || (on === 'x-' && ends)) continue;
    const long = on[0] === 'x' ? size[1] : size[0];
    const k = pick(['none', 'drill', 'drill', 'cone', 'sink', 'sunk tip', 'vee', 'dove', 'tee', 'flat vee', 'asym']);
    // 넓은 면의 가공은 옆면에서 15 mm 안쪽에 있다
    if (k === 'none') continue;
    tags.push(`옆 ${k}`);
    const at: P2 = [ri(20, long - 20), T / 2 + pick([0, 0, -1, 1.5])];
    const a = angle();
    const own = round();
    const f = frameOf(on, size);
    if (k === 'drill' || k === 'cone' || k === 'sink' || k === 'sunk tip') {
      const r = pick([2, 3, 4]);
      const s = small(r);
      const deep = k === 'cone' ? 0 : ri(5, 9);
      const h = (r - s) / tan(a);
      const R = r + 1.5;
      const t: Turned = { on, at, prof: k === 'sink' ? sunk(R, r, a, 12) : k === 'sunk tip' ? [...sunk(R, r, a, 10), [10 + r / 1.6, 0]] : drill(r, deep, a, s), ...own };
      turned.push(t);
      if (k === 'cone' || !seen(t)) side = true;
      else want.push(wantOf(size, t, { tag: 'bore', nums: k === 'sink' ? [2 * r, 12, 0, 0, 2 * R, a] : k === 'sunk tip' ? [2 * r, 10, 10 + r / 1.6, (360 / Math.PI) * Math.atan(1.6), 2 * R, a] : [2 * r, deep, deep + h, a, 0, 0] }));
      continue;
    }
    const s = pick([[0, long], [0, long / 2], [30, long - 20], [40, long]] as P2[]);
    const [wide, deep] = [k === 'vee' || k === 'asym' ? 8 : 6, ri(4, 9)];
    const foot = k === 'vee' || k === 'asym' ? 0 : k === 'flat vee' ? 3 : 9;
    const neck = k === 'tee' ? Math.floor(deep / 2) : 0;
    const prof = k === 'tee' ? tee(at[1], wide, foot, neck, deep) : vee(at[1], wide, foot, deep);
    if (k === 'asym') prof[1] = [deep, at[1] + 1.5];
    cuts.push({ on, along: 'u', s, prof });
    // 모퉁이에서 만나는 홈은 이 모형으로 짓지 못한다
    if (s[0] === 0 || s[1] === long) ends = crossed = true;
    if (k === 'asym') side = true;
    else want.push({ tag: `slot ${k === 'dove' || k === 'tee' ? k : 'vee'}`, m: add(add(f.o, f.u, (s[0] + s[1]) / 2), f.v, at[1]), dir: neg(f.n), way: f.u, nums: [s[1] - s[0], wide, foot, deep, neck, k === 'dove' || k === 'tee' ? 0 : (360 / Math.PI) * Math.atan((wide - foot) / 2 / deep)] });
    if (s[0] === 0 || s[1] === long) break;
  }
  const digits = roll() < 0.3 ? 5 : undefined;
  return { size, ents: carving(size, turned, cuts, { ...(digits ? { digits } : {}) }), want, tilt, side, cut, mirror: roll() < 0.4, slack: digits ? 0.05 : 0.011, tags };
}

/** 앱이 적은 것(부품 한 줄과 그 윤곽 고리)을 답과 같은 꼴로: 앞면이 위(z = 두께), 긴 쪽이 x */
export function carveSaid(r: Pick<PlateRow, 'size' | 'bores' | 'slots' | 'carves'>, loops: readonly PlateLoop[]): CarveWant[] {
  const [L, W, T] = r.size;
  const edge = (side: number, at: number, z: number): { m: V; dir: V; way: V } =>
    side === 0 ? { m: [0, at, T - z], dir: [1, 0, 0], way: [0, 1, 0] }
    : side === 1 ? { m: [L, at, T - z], dir: [-1, 0, 0], way: [0, 1, 0] }
    : side === 2 ? { m: [at, W, T - z], dir: [0, -1, 0], way: [1, 0, 0] }
    : { m: [at, 0, T - z], dir: [0, 1, 0], way: [1, 0, 0] };
  const out: CarveWant[] = [];
  for (const b of r.bores ?? []) out.push({ tag: 'bore', ...edge(b.side, b.at, b.z), way: [0, 0, 0], nums: [b.d, b.depth, b.tip?.depth ?? 0, b.tip?.angle ?? 0, b.sink?.d ?? 0, b.sink?.angle ?? 0] });
  for (const s of r.slots ?? []) if (s.shape) out.push({ tag: `slot ${s.shape.form}`, ...edge(s.side, s.at + s.len / 2, s.z + s.wide / 2), nums: [s.len, s.wide, s.shape.foot, s.depth, s.shape.neck ?? 0, s.shape.angle ?? 0] });
  // 넓은 면의 것은 크기는 목록에서, 자리는 DXF의 고리에서: 같은 도면층의 고리가 그 수만큼 있어야 한다
  const left = [...loops];
  for (const c of r.carves ?? []) {
    const { shape } = c;
    const name = `${c.back ? 'BACK' : ''}${c.kind === 'tip' ? 'DRILL' : c.kind === 'sink' ? 'SINK' : { vee: 'VEE', dove: 'DOVETAIL', tee: 'TSLOT' }[shape!.form]}_`;
    const i = left.findIndex((l) => {
      if (!l.layer.startsWith(name)) return false;
      const [deep, more] = l.layer.slice(name.length).split('_').flatMap((s) => { const v = Number(s.replace(/^[AW]/, '')); return s === 'TIP' ? [] : [v]; });
      if (Math.abs(deep! - c.depth) > 0.06 || Math.abs(more! - (c.tip ?? c.angle ?? shape!.angle ?? shape!.foot)) > 0.06) return false;
      const [x0, y0, x1, y1] = around(l);
      // 원으로 적히지 않은 다각형은 원보다 조금 작게 두른다
      return c.d ? x1 - x0 < c.d + 0.05 && x1 - x0 > 0.95 * c.d : [x1 - x0, y1 - y0].sort((a, b) => a - b).every((v, k) => Math.abs(v - [c.len!, c.wide!].sort((a, b) => a - b)[k]!) < 0.06);
    });
    if (i < 0) {
      out.push({ tag: `고리 없음 ${name}`, m: [0, 0, 0], dir: [0, 0, 0], way: [0, 0, 0], nums: [] });
      continue;
    }
    const loop = left.splice(i, 1)[0]!;
    const [x0, y0, x1, y1] = around(loop);
    const ends = loop.segs.flatMap((s) => (s.kind === 'line' ? [s.a] : []));
    const mid = [0, 1].map((k) => (ends.length ? ends.reduce((v, p) => v + p[k]!, 0) / ends.length : ((k ? y0 + y1 : x0 + x1)) / 2));
    const at = { m: [mid[0]!, mid[1]!, c.back ? 0 : T] as V, dir: [0, 0, c.back ? 1 : -1] as V };
    if (c.kind === 'tip') out.push({ tag: 'tip', ...at, way: [0, 0, 0], nums: [c.d!, c.depth, c.tip!, c.angle!] });
    else if (c.kind === 'sink') out.push({ tag: 'sink', ...at, way: [0, 0, 0], nums: [c.d!, c.hole!, c.from ?? 0, c.depth, c.angle!] });
    else out.push({ tag: shape!.form, ...at, way: Math.abs(x1 - x0 - c.len!) < 0.06 ? [1, 0, 0] : [0, 1, 0], nums: [c.len!, c.wide!, shape!.foot, c.depth, shape!.neck ?? 0, shape!.angle ?? 0] });
  }
  return out;
}
function around({ segs }: PlateLoop): [number, number, number, number] {
  const b: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];
  const see = (x: number, y: number): void => void ([b[0], b[1], b[2], b[3]] = [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)]);
  for (const s of segs) {
    if (s.kind === 'line') for (const p of [s.a, s.b]) see(p[0], p[1]);
    else for (const k of [-1, 1]) see(s.c[0] + k * s.r, s.c[1] + k * s.r);
  }
  return b;
}
/** 두 모음이 같은가: 놓은 판을 돌리거나 뒤집어 보는 네 가지(거울이면 비친 네 가지) 가운데 하나로 모두 맞으면 빈 글 */
export function carveDiff(size: V, want: readonly CarveWant[], got: readonly CarveWant[], mirror: boolean, slack: number): string {
  let best = '';
  for (const sx of [1, -1]) for (const sy of [1, -1]) for (const sz of [1, -1]) {
    if (sx * sy * sz !== (mirror ? -1 : 1)) continue;
    const g = [sx, sy, sz];
    const turned = want.map((w) => ({ ...w, m: w.m.map((v, c) => (g[c]! > 0 ? v : size[c]! - v)) as V, dir: w.dir.map((v, c) => v * g[c]!) as V }));
    const left = [...got];
    const lost = turned.filter((w) => {
      const i = left.findIndex((x) => x.tag === w.tag && x.m.every((v, c) => Math.abs(v - w.m[c]!) < 2 * slack) && x.dir.every((v, c) => Math.abs(v - w.dir[c]!) < 1e-6) && x.way.every((v, c) => Math.abs(Math.abs(v) - Math.abs(w.way[c]!)) < 1e-6) && x.nums.length === w.nums.length && x.nums.every((v, k) => Math.abs(v - w.nums[k]!) < (angled(w.tag, k) ? 0.5 + 20 * slack : 2 * slack)));
      if (i < 0) return true;
      left.splice(i, 1);
      return false;
    });
    if (!lost.length && !left.length) return '';
    const said = JSON.stringify({ lost: lost.map(brief), more: left.map(brief) });
    if (!best || said.length < best.length) best = said;
  }
  return best;
}
const angled = (tag: string, k: number): boolean => (tag === 'tip' ? k === 3 : tag === 'sink' ? k === 4 : tag === 'bore' ? k === 3 || k === 5 : k === 5);
const brief = ({ tag, m, dir, nums }: CarveWant): string => `${tag} @${m.map((v) => +v.toFixed(2))} ${dir} ${nums.map((v) => +v.toFixed(2))}`;
