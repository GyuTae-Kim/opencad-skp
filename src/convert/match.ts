/**
 * 611차: 나란한 문짝과 서랍 앞판의 무늬를 잇는 셈(순수 셈, DOM 없음) — 앞에서 본 자리 그대로 한 덩이로 원판에 앉히고, 톱날과 엣지 때문에 남는 어긋남을 잰다. 어느 것을 묶는지는 app/matchjob.ts, 화면은 app/matchview.ts, 덩이를 원판에 앉히는 것은 nest.ts다.
 * 전에는 버리는 것만 줄여, 나란한 문짝이 원판의 여기저기에 흩어졌다.
 *
 * - 자리는 앞에서 본 것이다: 가로 h(오른쪽) · 세로 v(위). 판마다 도면의 왼쪽 아래가 놓인 자리(at)와 도면의 가로가 가는 쪽(way), 도면의 앞면이 보이는지(seen). 오른쪽 문은 왼쪽 문과 같은 번호여도 반 바퀴 돌아 있다
 * - 원판에서는 결이 가로(x)다. 결이 위아래인 묶음은 위가 오른쪽으로, 왼쪽 문이 위로 가게 눕힌다. 보이는 면이 위를 본다. 앞뒤 재질이 달라 원판을 뒤집어 놓으면(down) 좌우가 바뀐 배치다
 * - 자르는 것은 엣지를 붙이기 전의 크기라, 이웃한 두 판의 재단한 끝 사이는 틈 + 두 엣지다. 그만큼 띄우면(gap) 무늬가 틈 뒤로 지나가는 것처럼 이어진다. 톱날이 그보다 넓으면 톱날만큼 띄우고 그 차이가 어긋남이다.
 *   톱날만 띄우면(kerf) 무늬가 앞 판의 끝에서 바로 이어지고, 원판을 덜 쓴다
 * - 끝까지 자르는 재단: 덩이를 한쪽 끝에서 다른 쪽 끝까지 가는 줄로 거듭 나눌 수 있어야 한다. 풍차처럼 놓인 것은 나눌 수 없다(null)
 * - 톱날 때문에 밀린 것은 한쪽에 쌓지 않고 가운데에서 나눠 갖는다: 긴 문 옆의 서랍 셋이면 위와 아래가 같은 만큼 어긋난다
 * - 남는 어긋남: 원판에서의 사이에서 앞에서 본 사이를 뺀 것(off — 이음을 건너는 쪽)과, 이음을 따라 밀린 것(slip)
 * - 일의 양: 묶음에 든 판의 수의 제곱(이웃 찾기). 묶음은 문짝 몇 짝이다
 */
import type { NestGroup, NestPiece, NestPlan, NestSheet } from './nest';
import { totals } from './nest';
import type { PlateRow } from '../app/protocol';

type P2 = readonly [number, number];
/** 왼쪽 · 아래 · 오른쪽 · 위 */
export type Rect = readonly [number, number, number, number];
/** 앞에서 본 판 하나. way: 도면의 가로가 오른쪽(0) · 위(1) · 왼쪽(2) · 아래(3)로 간다 */
export interface FrontPiece {
  row: number;
  nth: number;
  at: P2;
  way: 0 | 1 | 2 | 3;
  seen: boolean;
  /** 묶음의 몇째인가: 이미 자른 원판에 든 것을 빼고 나머지만 앉힐 때도 부르던 차례 그대로 */
  no?: number;
}
export type Grain = 'v' | 'h';
/** gap: 틈까지 이음, kerf: 톱날만 띄움 */
export type Join = 'gap' | 'kerf';
/** 앉힐 묶음 하나. 판은 부르는 차례대로다 */
export interface MatchAsk {
  name: string;
  grain: Grain;
  join: Join;
  pieces: FrontPiece[];
  /** 모두 몇인가(빠진 것이 있을 때만) */
  all?: number;
}
/** 원판에 앉힌 판이 어느 묶음의 몇째인가. nth: 그 줄의 몇째 부품, over: 뒤집어 놓았다, half: 반 바퀴 더 돌렸다 */
export interface Matched {
  name: string;
  k: number;
  n: number;
  nth: number;
  over: boolean;
  half: boolean;
}
/** 이웃한 두 판(pieces의 몇째) 사이. axis: h면 옆으로 나란하다. gap: 마감한 끝 사이, tape: 두 엣지의 두께, space: 원판에서 띄운 거리 */
export interface Joint {
  a: number;
  b: number;
  axis: 'h' | 'v';
  gap: number;
  tape: number;
  space: number;
  off: number;
  slip: number;
}
export interface Block {
  ask: MatchAsk;
  /** 결 방향의 길이와 폭 */
  size: [number, number];
  /** 판마다 덩이의 왼쪽 아래에서의 자리 */
  seats: { x: number; y: number; dx: number; dy: number; turned: boolean; over: boolean; half: boolean }[];
  cuts: NestSheet['cuts'];
  rest: NestSheet['rest'];
  joints: Joint[];
}

/** 겹치지 않은 것으로 볼 거리와, 줄 하나로 볼 거리(mm) */
const [TOUCH, SLACK] = [0.05, 0.02];
const DIRS: readonly P2[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** 도면의 가로와 세로가 앞에서 본 어느 쪽으로 가나 */
const axesOf = ({ way, seen }: Pick<FrontPiece, 'way' | 'seen'>): [P2, P2] => { const u = DIRS[way]!; return [u, seen ? [-u[1], u[0]] : [u[1], -u[0]]]; };
/** 도면의 네모(왼쪽 아래에서의 두 모퉁이) → 앞에서 본 네모 */
export function frontRect(p: Pick<FrontPiece, 'at' | 'way' | 'seen'>, [x0, y0, x1, y1]: Rect): Rect {
  const [u, v] = axesOf(p);
  const to = (x: number, y: number): P2 => [p.at[0] + x * u[0] + y * v[0], p.at[1] + x * u[1] + y * v[1]];
  const [a, b] = [to(x0, y0), to(x1, y1)];
  return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
}
/** 앞에서 본 자리 → 원판의 자리(결이 가로). down: 보이는 면이 아래 */
const laidBy = (grain: Grain, down: boolean) => ([h, v]: P2): P2 => { const y = grain === 'v' ? -h : v; return [grain === 'v' ? v : h, down ? -y : y]; };
const turned = (r: Rect, to: (p: P2) => P2): Rect => { const [a, b] = [to([r[0], r[1]]), to([r[2], r[3]])]; return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])]; };

/** 자르는 차례: 줄 하나로 나뉘는 것들(axis 0: 가로로 늘어섰다). 하나뿐이면 그 판 */
type Tree = number | { axis: 0 | 1; kids: Tree[] };
function parts(rects: readonly Rect[], ids: readonly number[], axis: 0 | 1): number[][] {
  const l = [...ids].sort((a, b) => rects[a]![axis] - rects[b]![axis] || a - b);
  const out: number[][] = [];
  let end = -Infinity;
  for (const i of l) {
    if (rects[i]![axis] >= end - TOUCH) out.push([i]);
    else out[out.length - 1]!.push(i);
    end = Math.max(end, rects[i]![axis + 2]!);
  }
  return out;
}
/** 끝까지 자르는 줄로 거듭 나눈다. 나눌 수 없으면 null */
export function sliced(rects: readonly Rect[], ids: readonly number[] = [...rects.keys()], first: 0 | 1 = 1): Tree | null {
  if (ids.length < 2) return ids[0] ?? null;
  for (const axis of [first, (1 - first) as 0 | 1]) {
    const l = parts(rects, ids, axis);
    if (l.length < 2) continue;
    const kids = l.map((x) => sliced(rects, x, (1 - axis) as 0 | 1));
    return kids.includes(null) ? null : { axis, kids: kids as Tree[] };
  }
  return null;
}
/** 앞에서 본 차례: 왼쪽부터, 위부터 */
export function reading(rects: readonly Rect[]): number[] | null {
  const tree = sliced(rects, undefined, 0);
  const walk = (t: Tree): number[] => (typeof t === 'number' ? [t] : (t.axis ? [...t.kids].reverse() : t.kids).flatMap(walk));
  return tree === null ? null : walk(tree);
}
/** 줄 하나로 두 무리로 나눌 수 있는 데들: 앞의 무리(왼쪽이나 위) */
export function breaks(rects: readonly Rect[]): { axis: 'h' | 'v'; first: number[]; rest: number[] }[] {
  return ([0, 1] as const).flatMap((axis) => {
    const l = parts(rects, [...rects.keys()], axis);
    if (axis) l.reverse();
    return l.slice(1).map((_, k) => ({ axis: axis ? ('v' as const) : ('h' as const), first: l.slice(0, k + 1).flat(), rest: l.slice(k + 1).flat() }));
  });
}
/** 사람이 정한 차례대로 한 줄로 세운다: 왼쪽부터(h)나 위부터(v). boxes: 판마다 도면의 마감 네모, gap: 사이. 끝은 아래나 왼쪽에 맞춘다 */
export function lineUp(pieces: readonly FrontPiece[], boxes: readonly Rect[], axis: 'h' | 'v', gap: number): FrontPiece[] {
  let at = 0;
  return pieces.map((p, i) => {
    const r = frontRect(p, boxes[i]!);
    const [w, h] = [r[2] - r[0], r[3] - r[1]];
    const to: P2 = axis === 'h' ? [at, 0] : [0, at - h];
    at += axis === 'h' ? w + gap : -h - gap;
    return { ...p, at: [p.at[0] + to[0] - r[0], p.at[1] + to[1] - r[1]] };
  });
}

/** 이웃한 짝: 한쪽으로 떨어져 있고 다른 쪽으로 겹치며, 사이에 다른 판이 없다 */
function pairs(rects: readonly Rect[]): { a: number; b: number; axis: 0 | 1 }[] {
  const out: { a: number; b: number; axis: 0 | 1 }[] = [];
  const over = (p: Rect, q: Rect, k: 0 | 1): number => Math.min(p[k + 2]!, q[k + 2]!) - Math.max(p[k]!, q[k]!);
  rects.forEach((p, a) => rects.forEach((q, b) => {
    if (a === b) return;
    for (const axis of [0, 1] as const) {
      const other = (1 - axis) as 0 | 1;
      if (q[axis] < p[axis + 2]! - TOUCH || over(p, q, other) <= 1) continue;
      const [lo, hi] = [Math.max(p[other], q[other]), Math.min(p[other + 2]!, q[other + 2]!)];
      if (!rects.some((r, c) => c !== a && c !== b && r[axis] >= p[axis + 2]! - TOUCH && r[axis + 2]! <= q[axis] + TOUCH && Math.min(r[other + 2]!, hi) - Math.max(r[other], lo) > 1)) out.push({ a, b, axis });
    }
  }));
  return out;
}

/** 묶음을 원판에 놓을 덩이로. cut · whole: 판마다 도면의 재단한 네모와 마감한 네모. 끝까지 자를 수 없게 놓였으면 null */
export function blockOf(ask: MatchAsk, cut: readonly Rect[], whole: readonly Rect[], kerf: number, down = false): Block | null {
  const to = laidBy(ask.grain, down);
  const fronts = ask.pieces.map((p, i) => turned(frontRect(p, cut[i]!), to));
  const tree = sliced(fronts);
  if (tree === null) return null;
  const moved = fronts.map((): [number, number] => [0, 0]);
  const box = (ids: readonly number[]): Rect => ids.reduce((m, i): Rect => { const [f, d] = [fronts[i]!, moved[i]!]; return [Math.min(m[0], f[0] + d[0]), Math.min(m[1], f[1] + d[1]), Math.max(m[2], f[2] + d[0]), Math.max(m[3], f[3] + d[1])]; }, [Infinity, Infinity, -Infinity, -Infinity] as Rect);
  const ids = (t: Tree): number[] => (typeof t === 'number' ? [t] : t.kids.flatMap(ids));
  /** 톱날이 지나갈 만큼 민다 */
  const settle = (t: Tree): void => {
    if (typeof t === 'number') return;
    t.kids.forEach(settle);
    const own = t.kids.map(ids);
    const push = [0];
    own.slice(1).forEach((l, k) => {
      const space = box(l)[t.axis] - box(own[k]!)[t.axis + 2]!;
      push.push(push[k]! + (ask.join === 'kerf' ? kerf - space : Math.max(0, kerf - space)));
    });
    const mid = (push.reduce((m, v) => Math.min(m, v), Infinity) + push.reduce((m, v) => Math.max(m, v), -Infinity)) / 2;
    own.forEach((l, k) => { for (const i of l) moved[i]![t.axis] += push[k]! - mid; });
  };
  settle(tree);
  const all = box([...fronts.keys()]);
  const at = fronts.map((f, i): Rect => { const d = moved[i]!; return [f[0] + d[0] - all[0], f[1] + d[1] - all[1], f[2] + d[0] - all[0], f[3] + d[1] - all[1]]; });
  const size: [number, number] = [all[2] - all[0], all[3] - all[1]];
  // ── 자르는 줄과 남는 네모 ──
  const [cuts, rest]: [Block['cuts'], Block['rest']] = [[], []];
  const line = (axis: 0 | 1, v: number, r: Rect): void => void cuts.push(axis ? [r[0], v, r[2], v] : [v, r[1], v, r[3]]);
  const spare = (axis: 0 | 1, from: number, end: number, r: Rect): void => { if (end - from > SLACK) rest.push(axis ? [r[0], from, r[2] - r[0], end - from] : [from, r[1], end - from, r[3] - r[1]]); };
  const hull = (l: readonly number[]): Rect => l.reduce((m, i): Rect => { const r = at[i]!; return [Math.min(m[0], r[0]), Math.min(m[1], r[1]), Math.max(m[2], r[2]), Math.max(m[3], r[3])]; }, [Infinity, Infinity, -Infinity, -Infinity] as Rect);
  /** 네모 r에서 l들을 axis로 하나씩 떼어 낸다 */
  const peel = (axis: 0 | 1, l: readonly (readonly number[])[], r: Rect): Rect[] => {
    const own = l.map(hull);
    let from = r[axis]!;
    const out = own.map((b, k): Rect => {
      // 앞에 남는 것이나 넓은 틈: 톱날의 오른쪽(위)이 판의 끝에 오게 한 번 더. 앞의 톱날과 겹쳐 지나갈 수 있다
      if (b[axis] - from > SLACK) {
        const v = b[axis] - kerf;
        line(axis, v, r);
        spare(axis, from, v, r);
      }
      const [end, stop] = [b[axis + 2]!, r[axis + 2]!];
      if (stop - end > SLACK) line(axis, end, r);
      from = end + kerf;
      if (k === own.length - 1) spare(axis, from, stop, r);
      return axis ? [r[0], b[1], r[2], b[3]] : [b[0], r[1], b[2], r[3]];
    });
    return out;
  };
  const carve = (t: Tree, r: Rect): void => {
    if (typeof t === 'number') {
      const [a] = peel(0, [[t]], r);
      peel(1, [[t]], a!);
      return;
    }
    const own = peel(t.axis, t.kids.map(ids), r);
    t.kids.forEach((kid, k) => carve(kid, own[k]!));
  };
  carve(tree, [0, 0, ...size]);
  const ends = ask.pieces.map((p, i) => turned(frontRect(p, whole[i]!), to));
  const joints = pairs(fronts).map(({ a, b, axis }): Joint => {
    const other = (1 - axis) as 0 | 1;
    const [gap, bare] = [ends[b]![axis] - ends[a]![axis + 2]!, fronts[b]![axis] - fronts[a]![axis + 2]!];
    const space = at[b]![axis] - at[a]![axis + 2]!;
    const side = (axis === 0) === (ask.grain === 'h') ? 'h' : 'v';
    // 앞에서 본 차례로: 왼쪽이나 위의 것이 a다
    const flip = side === 'h' ? ask.grain === 'v' && !down : ask.grain === 'v' || !down;
    const [p, q] = flip ? [b, a] : [a, b];
    return { a: p, b: q, axis: side, gap, tape: bare - gap, space, off: space - bare, slip: at[q]![other] - fronts[q]![other] - (at[p]![other] - fronts[p]![other]) };
  });
  return {
    ask, size, cuts, rest, joints,
    seats: ask.pieces.map((p, i) => {
      const [x, y, x1, y1] = at[i]!;
      const [u, v] = axesOf(p).map(to) as [P2, P2];
      const quarter = Math.abs(v[0]) > 0.5;
      return { x, y, dx: x1 - x, dy: y1 - y, turned: quarter, over: u[0] * v[1] - u[1] * v[0] < 0, half: quarter ? v[0] > 0 : v[1] < 0 };
    }),
  };
}
/** 가장 많이 어긋난 거리 */
export const worst = ({ joints }: { joints: readonly Joint[] }): number => joints.reduce((m, { off, slip }) => Math.max(m, Math.abs(off), Math.abs(slip)), 0);

// ───────────────────────── 배치에 끼우기 ─────────────────────────

/** 묶음마다 부품 하나처럼 앉힐 줄. 두께와 재질은 판 하나의 것이고, 앞뒤 재질이 다르면 보이는 면의 것을 앞에 둔다. 넓이만 쓰므로 구멍과 홈은 없다 */
export const blockRow = (b: Block, rows: readonly PlateRow[]): PlateRow => {
  const [first] = b.ask.pieces;
  const r = rows[first!.row]!;
  return { names: [b.ask.name], count: 1, size: [b.size[0], b.size[1], r.size[2]], mats: first!.seen || r.mats.length < 2 ? r.mats : [...r.mats].reverse(), edges: [], tags: [], nodes: [], holes: 0, depths: [], no: 0, ...(r.lot ? { lot: r.lot } : {}) };
};
/** 배치에서 덩이의 줄(from부터)을 그 판들로 푼다. under: 보이는 면이 아래인 덩이. flip(613차): 그 장은 묶음과 다른 면이 위다. 준 배치는 그대로 둔다 */
export function spreadBlocks(plan: NestPlan, from: number, blocks: readonly Block[], under: (k: number) => Block, flip: (g: NestGroup, s: NestSheet) => boolean = () => false): NestPlan {
  const groups = plan.groups.map((g): NestGroup => ({
    ...g,
    over: new Set([...g.over].filter((row) => row < from)),
    sheets: g.sheets.map((s): NestSheet => {
      if (!s.pieces.some((p) => p.row >= from)) return s;
      const out: NestSheet = { ...s, pieces: [], cuts: [...s.cuts], rest: [...s.rest] };
      for (const p of s.pieces) {
        if (p.row < from) {
          out.pieces.push(p);
          continue;
        }
        const b = g.over.has(p.row) !== flip(g, s) ? under(p.row - from) : blocks[p.row - from]!;
        const { name, pieces, all = pieces.length } = b.ask;
        b.seats.forEach(({ x, y, dx, dy, turned: by, over, half }, k) => out.pieces.push({ row: pieces[k]!.row, x: p.x + x, y: p.y + y, dx, dy, turned: by, match: { name, k: pieces[k]!.no ?? k + 1, n: all, nth: pieces[k]!.nth, over, half } } satisfies NestPiece));
        for (const [x0, y0, x1, y1] of b.cuts) out.cuts.push([p.x + x0, p.y + y0, p.x + x1, p.y + y1]);
        for (const [x, y, w, h] of b.rest) out.rest.push([p.x + x, p.y + y, w, h]);
        out.area += b.seats.reduce((n, q) => n + q.dx * q.dy, 0) - p.dx * p.dy;
      }
      return out;
    }),
  }));
  const left = plan.left.flatMap((x) => (x.row < from ? [x] : blocks[x.row - from]!.ask.pieces.map(({ row }) => ({ ...x, row, count: 1 }))));
  return { ...plan, groups, left, ...totals(groups) };
}
