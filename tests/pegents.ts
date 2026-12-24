/** 578차: 네모나지 않은 장부(두 끝이 둥근 것, 끝을 깎거나 둥글린 것)와 그 자리를 mm로 짓고, 답은 넣은 수로만 셈하는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다). 쓰는 시험: convert/pegs578 · app/joinview578 */
import type { PlateList } from '../src/app/protocol';
import { type Drill, drilled } from './mateents';
import { carved, type P2, rect } from './plateents';
import type { Ents, FaceSpec, Model, V } from './twowriters';

type Four<T> = [T, T, T, T];
/** 폭 w, 두께 t의 네모에서 네 모퉁이(−−, +−, ++, −+)를 반지름 r로 둥글린 단면(반시계, 가운데가 0, 0). r이 t/2이면 끝이 반원이다. cut: 둥글리지 않고 비스듬히 깎는다 */
export function section(w: number, t: number, r: number | Four<number> = 0, n = 12, cut = false): P2[] {
  const l = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).flatMap(([x, y], k): P2[] => {
    const q = typeof r === 'number' ? r : r[k]!;
    const [cx, cy] = [x * (w / 2 - q), y * (t / 2 - q)];
    const m = q ? (cut ? 1 : n / 2) : 0;
    return Array.from({ length: m + 1 }, (_, i): P2 => { const a = (Math.PI / 2) * (k - 2 + (m ? i / m : 0)); return [cx + q * Math.cos(a), cy + q * Math.sin(a)]; });
  });
  return l.filter((p, k) => { const q = l[(k + l.length - 1) % l.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-9; });
}
/**
 * x를 따라 단면을 이어 세운 입체. rings: x의 차례로 [x, 단면] — 단면의 점 수가 같다. 한 평면으로 이어지는 옆면은 하나로 잇는다. 둥근 옆면 사이의 모퉁이는 부드럽다
 * body: 몸통(x는 −long에서 0까지, 단면의 자리에서 본 네모). 몸통이 없으면 첫 단면에서 막힌다. 몸통의 두께가 단면과 같으면(면이 이어지면) 어깨는 폭 쪽의 둘이다
 */
export function peg(rings: readonly [x: number, sect: readonly P2[]][], body?: { long: number; lo: P2; hi: P2 }): Ents {
  const pts: V[] = [];
  const put = (x: number, [y, z]: P2): number => pts.push([x / 25.4, y / 25.4, z / 25.4]) - 1;
  const loops = rings.map(([x, l]) => l.map((p) => put(x, p)));
  const n = loops[0]!.length;
  const faces: FaceSpec[] = [{ loops: [loops.at(-1)!] }];
  const normal = (l: readonly number[]): V => {
    const [a, b, c] = l.map((v) => pts[v]!) as [V, V, V];
    const [u, v] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]] as [V, V];
    const m: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const d = Math.hypot(...m);
    return [m[0] / d, m[1] / d, m[2] / d];
  };
  const soft = new Set<string>();
  const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  for (let k = 0; k < n; k++) {
    const j = (k + 1) % n;
    let run: { near: number[]; far: number[]; n: V } | null = null;
    const close = (): void => void (run && faces.push({ loops: [[...run.near, ...[...run.far].reverse()]] }));
    for (let i = 1; i < loops.length; i++) {
      const [a, b, c, d] = [loops[i - 1]![k]!, loops[i]![k]!, loops[i]![j]!, loops[i - 1]![j]!];
      const m = normal([d, c, b]);
      const was = run as { near: number[]; far: number[]; n: V } | null;
      if (was && Math.abs(was.n[0] * m[0] + was.n[1] * m[1] + was.n[2] * m[2]) > 1 - 1e-12) { was.near.push(c); was.far.push(b); continue; }
      close();
      run = { near: [d, c], far: [a, b], n: m };
    }
    close();
    if (n > 8) soft.add(key(loops[0]![k]!, loops[1]![k]!));
  }
  if (!body) faces.push({ loops: [[...loops[0]!].reverse()] });
  else {
    const { long, lo, hi } = body;
    const [f, b] = [0, -long].map((x) => ([[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]] as P2[]).map((p) => put(x, p))) as [number[], number[]];
    const base = rings[0]![1];
    /** 몸통의 밑과 위의 변에 놓인 단면의 점(변의 방향으로) */
    const on = [0, 1, 2, 3].map((k) => (k % 2 ? [] : loops[0]!.filter((_, i) => Math.abs(base[i]![1] - (k ? hi : lo)[1]) < 1e-9)));
    if (on[0]!.length) {
      // 어깨 둘: 몸통의 옆에서 단면의 옆까지
      const side = (s: 1 | -1): number[] => loops[0]!.filter((_, i) => s * base[i]![0] > 0);
      const [r, l] = [side(1), side(-1)];
      const from = (list: number[], z: number): number[] => { const i = list.findIndex((v) => Math.abs(pts[v]![2] * 25.4 - z) < 1e-9 && Math.abs(pts[list[(list.indexOf(v) + list.length - 1) % list.length]!]![2] * 25.4 - z) > 1e-9 || list.length === 1); return [...list.slice(i), ...list.slice(0, i)]; };
      faces.push({ loops: [[f[1]!, f[2]!, ...from(r, lo[1]).reverse()]] }, { loops: [[f[3]!, f[0]!, ...from(l, hi[1]).reverse()]] });
    } else faces.push({ loops: [f, [...loops[0]!].reverse()] });
    faces.push({ loops: [[...b].reverse()] }, ...f.map((_, k): FaceSpec => { const j = (k + 1) % 4; return { loops: [[b[k]!, b[j]!, f[j]!, ...[...on[k]!].reverse(), f[k]!]] }; }));
  }
  return { pts, faces, edge: (a, b) => (soft.has(key(a, b)) ? { soft: true, smooth: true } : {}) };
}
/** 자리 하나: 가운데, 단면(반시계), 깊이(없으면 뚫렸다). open: 단면의 첫 점과 끝 점이 y = 0의 변에 닿아 앞이 트였다 */
export interface Pocket {
  sect: readonly P2[];
  deep?: number;
  open?: boolean;
}
/** 윗면(z = size[2])에 자리를 낸 판 */
export function pocketed(size: V, pockets: readonly Pocket[]): Ents {
  const pts: V[] = [];
  const put = ([x, y]: P2, z: number): number => pts.push([x / 25.4, y / 25.4, z / 25.4]) - 1;
  const [low, top] = [0, size[2]].map((z) => rect(size[0], size[1]).map((p) => put(p, z))) as [number[], number[]];
  const faces: FaceSpec[] = [];
  const soft = new Set<string>();
  const key = (a: number, b: number): string => `${Math.min(a, b)},${Math.max(a, b)}`;
  const [over, under]: [number[][], number[][]] = [[top], [[...low].reverse()]];
  let [upper, front] = [[top[0]!], [low[0]!, low[1]!, top[1]!, top[0]!]];
  // 앞이 트인 자리는 왼쪽부터 적는다
  for (const { sect, deep, open } of pockets) {
    const [a, b] = [sect.map((p) => put(p, size[2])), sect.map((p) => put(p, size[2] - (deep ?? size[2])))];
    sect.forEach((_, k) => {
      const j = (k + 1) % sect.length;
      if (sect.length > 8 && !(open && !k)) soft.add(key(a[k]!, b[k]!));
      if (open && !j) return;
      faces.push({ loops: [[a[k]!, a[j]!, b[j]!, b[k]!]] });
    });
    if (deep !== undefined) faces.push({ loops: [b] });
    if (open) {
      // 단면은 (오른쪽 앞) → 뒤 → (왼쪽 앞)으로 돈다: 윗면과 앞면이 그만큼 파인다
      upper = [...upper, ...[...a].reverse()];
      front = [...front.slice(0, 3), a[0]!, b[0]!, b.at(-1)!, a.at(-1)!, ...front.slice(3)];
    } else {
      over.push([...a].reverse());
      if (deep === undefined) under.push(b);
    }
  }
  over[0] = [...upper, ...top.slice(1)];
  faces.unshift({ loops: over }, { loops: under }, { loops: [front] }, ...[1, 2, 3].map((k): FaceSpec => ({ loops: [[low[k]!, low[(k + 1) % 4]!, top[(k + 1) % 4]!, top[k]!]] })));
  return { pts, faces, edge: (a, b) => (soft.has(key(a, b)) ? { soft: true, smooth: true } : {}) };
}
/** 면의 앞뒤를 아무렇게나 뒤집고, 네모난 면을 대각선으로 둘로 나눈다 */
export function shuffled(e: Ents, roll: () => number, o: { flip?: boolean; split?: boolean }): Ents {
  return { ...e, faces: e.faces!.flatMap((f): FaceSpec[] => {
    const cut = o.split && f.loops.length === 1 && f.loops[0]!.length === 4 && roll() < 0.4;
    const list = cut ? [[0, 1, 2], [0, 2, 3]].map((i): FaceSpec => ({ ...f, loops: [i.map((k) => f.loops[0]![k]!)] })) : [f];
    return o.flip ? list.map((x) => (roll() < 0.4 ? { ...x, loops: x.loops.map((l) => [...l].reverse()) } : x)) : list;
  }) };
}

/** 장부와 자리 하나. 자리의 폭·두께·깊이와 네 모퉁이의 반지름, 장부의 폭·두께·길이와 반지름 */
export interface PegSpec {
  at: 'face' | 'through' | 'edge' | 'open';
  hole: V;
  r: Four<number>;
  peg: V;
  own: number;
  /** 장부의 모퉁이를 둥글리지 않고 비스듬히 깎는다 */
  cut?: boolean;
  /** 몸통: 네 쪽에 어깨 · 폭 쪽에만 어깨 · 없음(판의 끝을 통째로) */
  body: 'all' | 'wide' | 'none';
  /** 끝을 깎은 길이와 폭·두께 쪽으로 깎은 두께. soft: 둥글린다, one: 두께의 한쪽만 */
  tip?: { c: number; by: P2; soft?: boolean; one?: boolean };
  by?: P2;
  up?: number;
  /** 자리가 판에서 돌아간 각(도) */
  turned?: number;
}
export interface PegWant {
  size: P2;
  long: number;
  room: (number | null)[];
  up: number;
  over: number[];
  r: P2 | null;
  tip: number;
  jut: { n: number; by: number; r: number; never: boolean } | null;
  loose: boolean;
  both: number | null;
  /** 실제로 파고든 가장 긴 거리(이보다 크게 말하지 않는다) */
  bite: number;
  /** 모퉁이의 겹침이 있고 없음의 경계(0.01~0.09 mm, 옆 벽에도 겹쳤으면 0.2 mm)에 있다 */
  edge?: boolean;
}
/** 장부의 x(끝으로 갈수록 크다)마다의 단면 */
export function pegRings({ peg: [w, t, long], own, cut = false, tip }: Pick<PegSpec, 'peg' | 'own' | 'cut' | 'tip'>, from = 0): [number, P2[]][] {
  const at = (x: number, [dw, dt]: P2): [number, P2[]] => {
    const s = section(w - 2 * dw, t - (tip?.one ? dt : 2 * dt), own && Math.max(0.2, own - Math.max(dw, dt)), 12, cut);
    return [x, tip?.one ? s.map(([y, z]): P2 => [y, z - dt / 2]) : s];
  };
  if (!tip) return [at(from, [0, 0]), at(long, [0, 0])];
  if (!tip.soft) return [at(from, [0, 0]), at(long - tip.c, [0, 0]), at(long, tip.by)];
  return [at(from, [0, 0]), ...Array.from({ length: 5 }, (_, k): [number, P2[]] => { const a = (Math.PI / 8) * k; return at(long - tip.c + tip.c * Math.sin(a), [tip.by[0] * (1 - Math.cos(a)), tip.by[1] * (1 - Math.cos(a))]); })];
}
export const FACE: V = [500, 120, 36];
/** 두 판과, 장부의 (앞, 폭, 두께)를 자리의 판으로 옮기는 열두 수(열마다 셋과 옮김, mm) */
export function pegParts(s: PegSpec): { hole: Ents; peg: Ents; at: number[] } {
  const [w, t, deep] = s.hole;
  const [da, db] = s.by ?? [0, 0];
  const size: V = s.at === 'edge' ? [500, FACE[2], 90] : FACE;
  const a = ((s.at === 'open' ? 90 : (s.turned ?? 0)) * Math.PI) / 180;
  const [c, q] = [Math.cos(a), Math.sin(a)];
  // 트인 홈은 폭의 한쪽(−)이 앞변에 닿는다
  const mid: P2 = [250, s.at === 'open' ? w / 2 : size[1] / 2];
  const hole = pocketed(size, [{ sect: section(w, t, s.r).map(([x, y]): P2 => [mid[0] + c * x - q * y, mid[1] + q * x + c * y]), ...(s.at === 'through' ? {} : { deep }), ...(s.at === 'open' ? { open: true } : {}) }]);
  const [pw, pt] = s.peg;
  const body = s.body === 'none' ? undefined : { long: 300, lo: [-pw / 2 - 12, -pt / 2 - (s.body === 'all' ? 6 : 0)] as P2, hi: [pw / 2 + 12, pt / 2 + (s.body === 'all' ? 6 : 0)] as P2 };
  // 앞 → −z, 폭 → 자리의 폭, 두께는 오른손 자리가 되게
  return { hole, peg: peg(pegRings(s, body ? 0 : -300), body), at: [0, 0, -1, c, q, 0, q, -c, 0, mid[0] + c * da - q * db, mid[1] + q * da + c * db, size[2] + (s.up ?? 0)] };
}
/** 둥근 네모에서 점까지의 거리(안쪽은 0). half: 절반의 크기, r: 네 모퉁이의 반지름 */
const outside = ([x, y]: P2, half: P2, r: Four<number>): number => {
  const q = r[x < 0 ? (y < 0 ? 0 : 3) : y < 0 ? 1 : 2]!;
  const [u, v] = [Math.abs(x) - half[0] + q, Math.abs(y) - half[1] + q];
  return u > 0 && v > 0 ? Math.max(0, Math.hypot(u, v) - q) : Math.max(0, u - q, v - q);
};
/** 두 판의 평평한 면이 0.2 mm 안에서 맞닿거나 겹친 데가 있나(붙은 판에만 맞춤을 적는다): 어깨 · 바닥 · 두께의 두 옆 · 폭의 두 끝(평평한 데가 있을 때) */
function touches({ at, hole: [w, t, deep], r, peg: [a, b, long], own, body, tip, by: [da, db] = [0, 0], up = 0 }: PegSpec): boolean {
  const near = (gap: number): boolean => gap <= 0.19;
  // 옆에서 닿는 것은 끝의 깎지 않은 데가 1 mm보다 깊이 들었을 때
  const beside = long - up - (tip?.c ?? 0) > 1.1;
  /** 폭 쪽으로 평평한 데끼리 겹친 길이 */
  const along = Math.min(w / 2 - (r[1] ?? 0), da + a / 2 - own) - Math.max(r[0] - w / 2, da - a / 2 + own);
  return (body !== 'none' && near(up)) || (at !== 'through' && near(deep - long + up)) || (beside && ((along > 1.5 && near((t - b) / 2 - Math.abs(db))) || (t - 2 * Math.max(...r) > 1.5 && b - 2 * own > 1.5 && near(at === 'open' ? (w - a) / 2 - da : (w - a) / 2 - Math.abs(da)))));
}
/** 견주지 않는 까닭(없으면 ''). 판이 둘로 읽히지 않은 것은 부품 목록이 이미 까닭을 말한다 */
export function pegSkip({ spec, want, tags }: Pick<PegCase, 'spec' | 'want' | 'tags'>, l: { rows: readonly { side?: boolean }[]; joins?: readonly unknown[]; other: readonly { why: string }[] }): string {
  if (l.rows.length !== 2) return `판이 아님(${l.other.map((x) => x.why).join()})`;
  // 579차까지 옆면에 낸 모퉁이만 둥근 자리를 읽지 못해 101개를 빼던 자리
  if (l.rows.some((r) => r.side)) return `옆면의 자리를 읽지 못함(${tags[0]!}, ${tags[1]!})`;
  if (want?.edge) return '모퉁이의 겹침이 있고 없음의 경계에 있음';
  return !l.joins && !touches(spec) ? '맞닿은 평평한 면이 없음' : '';
}
/** 넣은 수로 셈한 답. 모퉁이의 겹침은 단면의 점을 촘촘히 찍어 재고, 옮겨서 피할 수 있는지는 옮길 수 있는 데를 훑어 본다 */
export function pegWant(s: PegSpec): PegWant | null {
  const [[w, t, deep], [a, b, long], [da, db], up] = [s.hole, s.peg, s.by ?? [0, 0], s.up ?? 0];
  const open = s.at === 'open';
  const inside = long - up;
  const half: P2 = [w / 2, t / 2];
  const flat = (v: number): number => (Math.abs(v) <= 0.02 ? 0 : v);
  const room = [open ? null : flat(w - a), flat(t - b), s.at === 'through' ? null : flat(deep - (s.body === 'none' ? inside : long))];
  const dots = section(a, b, s.own, 240, s.cut);
  /** 모퉁이마다: 자리 밖으로 나간 거리와, 벽을 넘은 거리로 설명되지 않는 만큼 */
  const digs = (dx: number, dy: number): { by: number; more: number }[] => ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => {
    let [by, u, v] = [0, 0, 0];
    for (const [px, py] of dots) {
      if (px * x < 0 || py * y < 0) continue;
      const p: P2 = [px + dx, py + dy];
      // 자리의 이 모퉁이 쪽에 있는 점만
      if (p[0] * x < 0 || p[1] * y < 0) continue;
      const past = open && p[0] < -half[0] ? 0 : outside(p, half, s.r);
      by = Math.max(by, past);
      if (!(open && x < 0)) u = Math.max(u, Math.abs(p[0]) - half[0]);
      v = Math.max(v, Math.abs(p[1]) - half[1]);
    }
    return { by, more: by - Math.hypot(u, v) };
  });
  // 옆 벽에도 겹쳤으면 모퉁이가 0.2 mm보다 더 겹친 것만 따로 말한다
  const told = (l: { by: number; more: number }[]): { by: number; more: number }[] => l.filter((d) => d.more > (d.by - d.more > 0.02 ? 0.2 : 0.02));
  const worst = (dx: number, dy: number): number => digs(dx, dy).reduce((m, d) => Math.max(m, d.more), 0);
  const now = digs(da, db);
  let [jut, edge]: [PegWant['jut'], boolean] = [null, now.some((d) => (d.more > 0.01 && d.more < 0.09) || (d.by - d.more > 0.02 && Math.abs(d.more - 0.2) < 0.01))];
  if (now.some((d) => d.by > 0.01)) {
    const [sx, sy] = [open ? w + a : Math.max(0, w - a) / 2, Math.max(0, t - b) / 2];
    let best = { x: 0, y: 0, v: worst(0, 0) };
    for (let [step, cx, cy] = [1, 0, 0]; step > 1e-3; [step, cx, cy] = [step / 4, best.x, best.y])
      for (let i = -4; i <= 4; i++)
        for (let j = -4; j <= 4; j++) {
          const [x, y] = [Math.max(-sx, Math.min(open ? Math.max(0, w - a) / 2 : sx, cx + (i / 4) * step * sx)), Math.max(-sy, Math.min(sy, cy + (j / 4) * step * sy))];
          const v = worst(x, y);
          if (v < best.v - 1e-9) best = { x, y, v };
        }
    const never = told(digs(best.x, best.y));
    const said = never.length ? never : told(now);
    if (best.v > 0.01 && best.v < 0.09) edge = true;
    if (said.length) jut = { n: said.length, by: said.reduce((m, d) => Math.max(m, d.by), 0), r: Math.max(...s.r), never: never.length > 0 };
  }
  if (inside < 1 || (!jut && ![room[0], room[1]].some((v) => v !== null && Math.abs(v!) <= 2))) return null;
  const past = (gap: number | null, d: number): number => (gap === null || gap < 0 ? 0 : flat(Math.max(0, Math.abs(d) - (gap as number) / 2)));
  const radii = s.cut ? 0 : s.own;
  return {
    size: [a, b],
    long: inside,
    room,
    up: s.body === 'none' ? 0 : up,
    over: [open ? flat(Math.max(0, da + a / 2 - w / 2)) : past(room[0]!, da), past(room[1]!, db)],
    r: radii ? [radii, radii] : null,
    tip: s.tip ? s.tip.c : 0,
    jut,
    // 각진 모퉁이의 점과 장부의 둥근 모퉁이 사이: 두 옆면이 벽에 닿았을 때
    loose: !open && [room[0], room[1]].every((v) => v! <= 2.02) && s.r.some((r) => { const k = 1 - Math.SQRT1_2; return Math.SQRT2 * k * (radii - r) > 0.2; }),
    both: null,
    bite: Math.max(now.reduce((m, d) => Math.max(m, d.by), 0), open ? da + a / 2 - w / 2 : Math.abs(da) - (w - a) / 2, Math.abs(db) - (t - b) / 2, s.at === 'through' ? 0 : inside - deep),
    ...(edge ? { edge } : {}),
  };
}
/** 적은 것이 답과 다르면 그 글, 같으면 ''. slack: 좌표를 반올림한 만큼 */
export function pegDiff({ joins = [], lone, rows }: Pick<PlateList, 'joins' | 'lone' | 'rows'>, want: PegWant | null, slack: number): string {
  const name = (row: number): string => rows[row]!.names[0]!;
  const got = joins.flatMap((j) => (j.tenons ?? []).map((t) => ({ t, of: name(j[t.of][0]), from: name(j.a[0]), kind: j.kind })));
  if (!want) return got.length ? `끼운 것이 아닌데 ${JSON.stringify(got)}` : '';
  if (got.length !== 1) return `맞춤 ${got.length}개, 답 ${JSON.stringify(want)}`;
  const { t, ...rest } = got[0]!;
  const near = (x: number | null | undefined, y: number | null | undefined, by = slack): boolean => (typeof x !== 'number' || typeof y !== 'number' ? (x ?? null) === (y ?? null) : Math.abs(x - y) <= by);
  const bad = [
    rest.of !== '나' || rest.from !== '나' || rest.kind !== 'groove' ? 'of' : '',
    t.size.every((v, k) => near(v, want.size[k])) ? '' : 'size',
    near(t.long, want.long) ? '' : 'long',
    t.room.every((v, k) => near(v, want.room[k])) ? '' : 'room',
    near(t.up ?? 0, want.up) ? '' : 'up',
    [0, 1, 2].every((k) => near(t.over?.[k] ?? 0, want.over[k] ?? 0)) ? '' : 'over',
    (t.r ? !!want.r && t.r.every((v, k) => near(v, want.r![k])) : !want.r) ? '' : 'r',
    near(t.tip ?? 0, want.tip) ? '' : 'tip',
    (t.jut ? !!want.jut && t.jut.n === want.jut.n && near(t.jut.by, want.jut.by, 2 * slack) && near(t.jut.r, want.jut.r) && !!t.jut.never === want.jut.never : !want.jut) ? '' : 'jut',
    !!t.loose === want.loose ? '' : 'loose',
    near(t.both ?? null, want.both) ? '' : 'both',
    // 자리는 둥근 홈과 같은 꼴이라도 구멍의 짝이 아니고, 겹친 데가 없으면 파고든 것이 아니다. 파고든 것은 겹친 길이보다 길지 않다(호를 나눈 토막끼리 재어 0.03까지 다르다)
    joins.some((j) => j.pairs.length || j.dim || j.teeth || j.bare) || lone ? 'pairs' : '',
    joins.every((j) => (j.bite ?? 0) <= want.bite + slack + 0.03) ? '' : 'bite',
  ].filter(Boolean);
  return bad.length ? `${bad.join()} ${JSON.stringify({ got: got[0], want })}` : '';
}
export interface PegCase {
  spec: PegSpec;
  model: Model;
  want: PegWant | null;
  slack: number;
  tags: string[];
}
/** 무작위 한 쌍. 여유와 치우침은 0 · 거의 0 · 벽에 꼭 닿는 것 · 넘는 것을 섞고, 자세 · 늘임 · 거울 · 두 판의 차례 · 뒤집힌 면 · 나눈 면 · 인치 · 겹겹의 그룹이 섞인다 */
export function pegCase(roll: () => number, set: Partial<PegSpec> = {}): PegCase {
  const ri = (x: number, y: number): number => x + Math.floor(roll() * (y - x + 1));
  const pick = <X,>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const at = set.at ?? pick(['face', 'face', 'through', 'edge', 'open'] as const);
  const digits = pick([undefined, undefined, undefined, 5]);
  const [w, t, deep]: V = [ri(28, 60), pick([8, 10, 12.4, 18]), ri(10, 28)];
  const full = t / 2;
  const kind = pick(['full', 'full', 'full', 'none', 'part', 'some'] as const);
  const part = pick([2, 3, full * 0.8]);
  const r: Four<number> = at === 'open' ? [0, kind === 'none' ? 0 : kind === 'full' ? full : part, kind === 'none' ? 0 : kind === 'full' ? full : part, 0]
    : kind === 'some' ? [part, 0, 0, part] : kind === 'full' ? [full, full, full, full] : kind === 'part' ? [part, part, part, part] : [0, 0, 0, 0];
  const gap = (): number => pick([0, 0, 0.1, 0.2, 0.4, 1, 1.9, 2.1, -0.1, -0.6]);
  const [gw, gt, gd] = [pick([gap(), gap(), 2 * (r[1] ?? 0), 2 * (r[1] ?? 0) - 1, 3 * (r[1] ?? 0)]), gap(), pick([0, 1, 2.5, -0.1, -1])];
  const [a, b] = [Math.max(22, w - gw), t - gt];
  const own = pick([0, 0, b / 2, b / 2, 2, Math.min(b / 2 - 0.5, 3), Math.abs(b / 2 - full) > 0.2 ? Math.min(b / 2, full) : b / 2]);
  const long = at === 'through' ? pick([36, 30, 41, 60]) : Math.max(4, deep - gd);
  const by = (g: number): number => pick([0, 0, 0, Math.max(0, g) / 2, -Math.max(0, g) / 2, 0.1, -0.5]);
  const tip = roll() < 0.4 ? { c: pick([1, 2, 3]), by: pick<P2>([[1.5, 0], [0, 1.5], [1.5, 1.5], [0.8, 0.8]]), soft: roll() < 0.4, one: roll() < 0.25 } : undefined;
  if (tip?.one) tip.soft = false;
  // 둥근 모퉁이는 한쪽만 깎으면 밑이 오히려 넓어지고, 반원인 끝은 고루 깎아야 옆면이 평평하다
  if (tip && own) tip.one = false;
  if (tip && own >= b / 2 - 1e-9) [tip.by, tip.one] = [[tip.by[0] || tip.by[1], tip.by[0] || tip.by[1]], false];
  const spec: PegSpec = {
    at, hole: [w, t, at === 'through' ? 36 : deep], r, peg: [a, b, long], own, cut: own > 0 && own < b / 2 - 0.5 && roll() < 0.3,
    body: pick(['all', 'all', 'wide', 'none'] as const), ...(tip ? { tip } : {}), by: [by(gw), by(gt)], up: pick([0, 0, 0, 0.1, 0.5, 3, 7]), turned: at === 'edge' ? 0 : pick([0, 0, 90, 30, ri(1, 179)]), ...set,
  };
  const { hole, peg: tenon, at: place } = pegParts(spec);
  // 온 모형의 자세(돌림 · 거울)와, 판마다의 늘임
  const spin = (): P2 => { const x = 2 * Math.PI * roll(); return [Math.cos(x), Math.sin(x)]; };
  const [[p, q], [k, s], [x, y]] = [spin(), spin(), spin()];
  const flip = roll() < 0.3 ? -1 : 1;
  const turn = [p * k, q * k, -s, p * s * y - q * x, q * s * y + p * x, k * y, p * s * x + q * y, q * s * x - p * y, k * x].map((v) => flip * v);
  const move = [50 * roll(), 50 * roll(), 50 * roll()];
  const tall = roll() < 0.3 ? pick<V>([[2, 1, 1], [0.5, 0.5, 0.5], [1, 0.8, 1.25]]) : null;
  const world = (m: readonly number[]): number[] => {
    const col = (j: number): V => [0, 1, 2].map((i) => turn[i]! * m[3 * j]! + turn[3 + i]! * m[3 * j + 1]! + turn[6 + i]! * m[3 * j + 2]!) as V;
    const o = col(3).map((v, i) => v / 25.4 + move[i]!);
    // 자세는 행부터 적는다
    return [...[0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => col(j)[i]! * (tall?.[j] ?? 1))), ...o, 1];
  };
  const [mirror, split, turnedOver] = [flip < 0, roll() < 0.3, roll() < 0.3];
  const made = (e: Ents): Ents => {
    const l = shuffled(e, roll, { flip: turnedOver, split });
    return { ...l, pts: l.pts!.map((v) => v.map((c, i) => { const z = c / (tall?.[i] ?? 1); return digits === undefined ? z : +z.toFixed(digits); }) as V) };
  };
  const parts: [string, Ents, number[]][] = [['가', made(hole), world([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0])], ['나', made(tenon), world(place)]];
  const swap = roll() < 0.5;
  if (swap) parts.reverse();
  const nested = roll() < 0.3;
  const unit = pick([2, 2, 0]);
  const I = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1];
  // 겹겹의 그룹: 안쪽 정의를 바깥의 그룹이 하나씩 감싼다
  const wrap = (m: number[]): Ents => ({ insts: [{ kind: 'component', def: -1, m }] });
  const model: Model = {
    defs: parts.flatMap(([name, ents], i) => [{ name, kind: 'component' as const, ents }, ...(nested ? [{ name: `겹${i}`, kind: 'group' as const, ents: { insts: [{ ...wrap(I).insts![0]!, def: 2 * i }] } }] : [])]),
    root: { insts: parts.map(([, , m], i) => ({ kind: nested ? ('group' as const) : ('component' as const), def: nested ? 2 * i + 1 : i, m })) },
    options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]],
  };
  const want = pegWant(spec);
  const what = want === null ? '끼운 것이 아님' : want.jut?.never ? '모퉁이가 커서 들어가지 않음' : want.room.some((v) => v !== null && v < 0) ? '들어가지 않음' : want.jut ? '모퉁이가 치우쳐 겹침' : want.over.some((v) => v > 0) ? '한쪽이 겹침' : want.up ? '덜 들어감' : '들어감';
  const tags = [
    at, `자리 ${kind}`, `장부 ${!own ? '각짐' : spec.cut ? '모퉁이를 깎음' : own > b / 2 - 1e-9 ? '반원' : '둥근 모퉁이'}`, `몸통 ${spec.body}`, spec.tip ? (spec.tip.soft ? '끝을 둥글림' : spec.tip.one ? '끝의 한쪽만 깎음' : '끝을 깎음') : '끝이 곧음', mirror ? '거울' : '바로', tall ? '늘임' : '제 크기', swap ? '차례 바꿈' : '차례대로', turnedOver ? '뒤집힌 면' : '앞면', split ? '나눈 면' : '한 면', nested ? '겹 그룹' : '한 겹', unit ? 'mm' : '인치', digits ? '반올림' : '그대로', what, ...(want?.loose ? ['모퉁이에 틈'] : []),
  ];
  return { spec, model, want, slack: digits ? 0.012 : 0.004, tags };
}

/** 따로 만든 조각 하나로 이은 두 판: 아래 판의 자리에 inside만큼, 나머지는 떨어짐 gap인 위 판의 자리에 든다 */
export interface LooseSpec {
  hole: P2;
  /** 두 자리의 깊이 */
  deep: P2;
  round?: boolean;
  peg: V;
  own: number;
  inside: number;
  gap?: number;
}
export function looseParts({ hole: [w, t], deep, round = true, peg: [a, b, long], own, inside, gap = 0 }: LooseSpec): [string, Ents, number[]][] {
  const board = (d: number): Ents => pocketed(FACE, [{ sect: section(w, t, round ? t / 2 : 0).map(([x, y]): P2 => [250 + x, FACE[1] / 2 + y]), deep: d }]);
  const at = (m: number[], [x, y, z]: V): number[] => [...m, x / 25.4, y / 25.4, z / 25.4, 1];
  return [
    ['아래', board(deep[0]), at([1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0])],
    ['위', board(deep[1]), at([1, 0, 0, 0, -1, 0, 0, 0, -1], [0, FACE[1], 2 * FACE[2] + gap])],
    ['조각', peg([[0, section(a, b, own)], [long, section(a, b, own)]]), at([0, 1, 0, 0, 0, 1, 1, 0, 0], [250, FACE[1] / 2, FACE[2] - inside])],
  ];
}
type Part = [name: string, ents: Ents, ...at: number[][]];
const put = (m: number[], [x, y, z]: V): number[] => [...m, x / 25.4, y / 25.4, z / 25.4, 1];
/** 행마다 적은 자세: 그대로 · x에서 뒤집음(거울) · (앞, 폭, 두께)가 (x, z, −y) */
const [AS, FLIP, UPRIGHT] = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [-1, 0, 0, 0, 1, 0, 0, 0, 1], [1, 0, 0, 0, 0, -1, 0, 1, 0]];
/** 문틀: 세로대 둘과 가로대 둘을 두 끝이 둥근 조각(40 × 10 × 40)으로 잇는다. 넷째 조각은 5 mm 길고, 둘째는 각졌다 */
export function frame(): Part[] {
  const cut = { r: 5.1, half: 15, depth: 21 };
  const stile = drilled([80, 30, 800], [40, 760].map((z): Drill => ({ on: 'x+', at: [15, z], along: 1, ...cut })));
  const rail = drilled([400, 30, 80], (['x-', 'x+'] as const).map((on): Drill => ({ on, at: [15, 40], along: 1, ...cut })));
  const piece = (long: number, own: number): Ents => peg([[0, section(40, 10, own)], [long, section(40, 10, own)]]);
  // 조각의 (앞, 폭, 두께) → (x, z, −y)
  return [
    ['세로대', stile, put(AS, [0, 0, 0]), put(FLIP, [560, 0, 0])],
    ['가로대', rail, put(AS, [80, 0, 0]), put(AS, [80, 0, 720])],
    ['조각', piece(40, 5), put(UPRIGHT, [60, 15, 40]), put(UPRIGHT, [60, 15, 760])],
    ['각진 조각', piece(40, 0), put(UPRIGHT, [460, 15, 40])],
    ['긴 조각', piece(45, 5), put(UPRIGHT, [457.5, 15, 760])],
  ];
}
/** 책장: 앞이 트이고 뒤가 둥근 홈(길이 250, 폭 18.2, 깊이 8)을 낸 옆판 둘과 길이 579의 선반 셋. 위의 둘은 홈의 뒤 끝까지 밀어 넣었고(각진 모퉁이가 둥근 데에 든다), 맨 아래는 둥근 데가 시작하기 전에 끝난다 */
export function bookcase(): Part[] {
  const slot = (x: number): Pocket => ({ sect: section(250, 18.2, [0, 9.1, 9.1, 0]).map(([a, b]): P2 => [x - b, 125 + a]), deep: 8, open: true });
  // 옆판의 (길이, 깊이, 두께) → (z, y, −x): 안쪽 면이 +x를 본다
  const side = pocketed([900, 300, 18], [60, 300, 600].map(slot));
  const shelf = (deep: number): Ents => { const s = section(579, deep); return peg([[0, s], [18, s]]); };
  const lay = [0, 1, 0, 0, 0, 1, 1, 0, 0];
  return [
    ['옆판', side, put([0, 0, 1, 0, 1, 0, 1, 0, 0], [0, 0, 0]), put([0, 0, -1, 0, 1, 0, 1, 0, 0], [600, 0, 0])],
    ['선반', shelf(250), put(lay, [300, 125, 591]), put(lay, [300, 125, 291])],
    ['짧은 선반', shelf(240), put(lay, [300, 120, 51])],
  ];
}
/** 서랍: 네 판의 안쪽에 끝에서 끝까지 낸 홈(폭 6.2, 깊이 6)에 두께 6의 밑판이 네 변으로 든다. 좌우는 1 mm씩 남고, 앞뒤는 뒤쪽으로 1.5 mm 치우쳤다 */
export function drawer(): Part[] {
  const [w, d, h, t] = [400, 300, 120, 15];
  const side = carved([t, d, h], [[t - 6, 0, 12, t, d, 18.2]]);
  const end = carved([w - 2 * t, t, h], [[0, t - 6, 12, w - 2 * t, t, 18.2]]);
  // 한가운데가 모형의 원점이다: 좌우와 앞뒤의 끝이 한 점에 겹쳐 보인다
  const base = carved([w - 2 * t + 10, d - 2 * t + 11, 6], []);
  const at = ([x, y, z]: V): V => [x - w / 2, y - d / 2, z];
  return [
    ['옆', side, put(AS, at([0, 0, 0])), put(FLIP, at([w, 0, 0]))],
    ['앞', end, put(AS, at([t, 0, 0]))],
    ['뒤', end, put([-1, 0, 0, 0, -1, 0, 0, 0, 1], at([w - t, d, 0]))],
    ['밑판', base, put(AS, at([t - 5, t - 4, 12.1]))],
  ];
}
/** 의자의 옆: 40 × 40 다리 둘 사이의 가로대. 두 끝이 둥근 장부(40 × 10 × 25)가 다리의 구멍(깊이 27)에 든다 */
export function chair(): Part[] {
  const leg = drilled([40, 40, 420], [{ on: 'x+', at: [20, 350], r: 5.1, half: 15, along: 1, depth: 27 }]);
  const s = section(40, 10, 5);
  const half = peg([[0, s], [25, s]], { long: 180, lo: [-30, -9], hi: [30, 9] });
  return [['다리', leg, put(AS, [0, 0, 0]), put(FLIP, [440, 0, 0])], ['가로대', half, put([1, 0, 0, 0, 0, -1, 0, 1, 0], [400, 20, 350])]];
}
