/**
 * 580차: 크기가 바뀐 부품의 구멍·홈을 짓고, 지을 때 넣은 치수로 답을 셈하는 도우미(시험 전용 — 앱의 셈을 쓰지 않는다).
 *
 * - 부품 하나를 앞 판과 지금 판에 저마다 다른 자세로 놓는다. 구멍·홈마다 바뀐 변에서 무엇을 지키게 했는지(낮은 끝 · 높은 끝 · 가운데 · 비율 · 두 끝 · 아무것도 아님)는 지은 두 상자의 자리에서 다시 셈한다
 * - 답은 부품의 축으로 두고, 앱이 고른 보는 쪽(어느 끝이 왼쪽인가)을 모두 대 보아 하나라도 맞으면 맞은 것이다
 */
import type { PlateBarWork, PlateWork, VersusItem } from '../src/app/protocol';
import { box2, circle, holed, type On, type Sink } from './barents';
import { shuffled } from './pegents';
import { type Bite, carved } from './plateents';
import type { Ents, Model, V } from './twowriters';
import type { Pair } from './versusents';

type Axis = 0 | 1 | 2;
const AXES: readonly Axis[] = [0, 1, 2];
/** 살을 없앤 상자 하나(mm) */
export interface Hollow {
  lo: number[];
  hi: number[];
  /** 파고든 축과 입구가 있는 끝 */
  dir: Axis;
  side: 0 | 1;
  through: boolean;
  kind: 'hole' | 'slot' | 'oblong' | 'corner';
  r?: number;
  /** 모서리를 따낸 데: 두 끝에 붙은 채로 둔다 */
  nook?: true;
}
/** 앞 판과 지금 판에서의 같은 것. 한쪽만 있으면 없앤 것이나 더한 것 */
export interface Feature {
  was?: Hollow;
  now?: Hollow;
  /** 같은 간격으로 늘어선 줄: 몇째 줄, 무엇을 했나 */
  row?: number;
  even?: 'rigid' | 'spread' | 'longer';
  /** 한 줄에 놓은 같은 규격의 둘이나 넷(손잡이 · 경첩): 몇째 줄 */
  line?: number;
  arc: boolean;
}
export interface EndCase {
  S0: V;
  S1: V;
  bar: boolean;
  list: Feature[];
  tags: string[];
}

const swapped = (c: EndCase): EndCase => ({ ...c, S0: c.S1, S1: c.S0, list: c.list.map(({ was, now, ...x }) => ({ ...x, ...(now ? { was: now } : {}), ...(was ? { now: was } : {}) })) });
export { swapped };

// ───────────────────────── 답 ─────────────────────────

const EQ = 0.02;
const like = (a: number, b: number, tol = EQ): boolean => Math.abs(a - b) <= tol;
/** 두 판에서 자리를 재는 두 데씩: 둥근 구멍은 가운데, 두 판에서 같은 끝 하나만 트인 것은 멈춘 데, 그 밖은 두 벽 */
const seats = (p: Hollow, S0: number, q: Hollow, S1: number, k: Axis): [number, number][] => {
  const open = [[p, S0], [q, S1]] as const;
  const [low, high] = [open.map(([h]) => like(h.lo[k]!, 0)), open.map(([h, S]) => like(h.hi[k]!, S))];
  const same = low[0] === low[1] && high[0] === high[1] && low[0] !== high[0];
  return open.map(([{ lo, hi, kind }]) => { const [a, b] = [lo[k]!, hi[k]!]; return kind === 'hole' ? [(a + b) / 2, (a + b) / 2] : !same ? [a, b] : low[0] ? [b, b] : [a, a]; });
};
interface Told {
  axis: Axis;
  end: 0 | 1;
  how: string;
  was: number;
  now: number;
  row: number;
  gap: number;
  /** 재는 두 점(지금 판의 부품 좌표) */
  seg: number[][];
}
interface Want {
  told: Told[];
  kept: Record<string, number>[];
  still: number;
}
const third = (d0: number, S0: number, d1: number, S1: number): boolean => 3 * d0 < S0 || 3 * d1 < S1;
/**
 * 판마다: 둘의 간격, 사이에 다른 것이 없나(alone), 정가운데에 대칭이면서 저마다 가운데까지가 제 끝까지보다도 같은 줄의 다른 것까지보다도 가까운가(heart)
 */
const hearts = (p: Feature, q: Feature, line: readonly Feature[], k: Axis, S0: number, S1: number): { gap: number; alone: boolean; heart: boolean }[] =>
  ([['was', S0], ['now', S1]] as const).map(([side, S]) => {
    const at = (f: Feature): number => (f[side]!.lo[k]! + f[side]!.hi[k]!) / 2;
    const [a, b] = [at(p), at(q)];
    const others = line.filter((f) => f !== p && f !== q).map(at);
    return { gap: b - a, alone: a < b && !others.some((v) => v > a && v < b), heart: like(a + b, S) && [a, S - b, ...others.map((v) => Math.min(Math.abs(v - a), Math.abs(v - b)))].every((v) => v > S / 2 - a) };
  });
/** 한 물건으로 볼 둘인가(README의 말대로): 같은 줄에서 사이에 다른 것이 없고, 두 판에서 간격이 같고, 어느 판에서 heart다 */
const single = (...l: Parameters<typeof hearts>): boolean => {
  const own = hearts(...l);
  return own.every((x) => x.alone) && like(own[0]!.gap, own[1]!.gap) && own.some((x) => x.heart);
};
/** 부품의 축으로 셈한 답. ties: 두 끝이 똑같이 가까운 것은 어느 끝으로 말해도 좋다 */
function answered({ S0, S1, bar, list }: EndCase, low: readonly boolean[], front: Axis = 2): Want {
  const told: Told[] = [];
  const kept = AXES.map((): Record<string, number> => ({}));
  const spoken = new Set<Feature>();
  const pairs = list.filter((x): x is Feature & { was: Hollow; now: Hollow } => !!x.was && !!x.now);
  for (const k of AXES) {
    const [A, B] = [S0[k], S1[k]];
    if (like(A, B)) continue;
    const packs = new Map<string, (typeof pairs)[number][]>();
    const voiced = new Set<Feature>();
    pairs.forEach((x, i) => {
      const along = x.row !== undefined && x.was.dir !== k && pairs.some((y) => y !== x && y.row === x.row && !like(y.was.lo[k]!, x.was.lo[k]!));
      const id = along ? `줄 ${x.row}` : `${i}`;
      packs.set(id, [...(packs.get(id) ?? []), x]);
    });
    for (const line of new Set(pairs.flatMap((x) => (x.was.dir === k ? [] : (x.line ?? []))))) {
      const own = pairs.filter((x) => x.line === line);
      for (const p of own) for (const q of own) if (single(p, q, own, k, A, B)) {
        packs.delete(`${pairs.indexOf(q)}`);
        packs.set(`${pairs.indexOf(p)}`, [p, q]);
      }
    }
    for (const [id, pack] of packs) {
      pack.sort((p, q) => p.now.lo[k]! - q.now.lo[k]!);
      const [f, last] = [pack[0]!, pack[pack.length - 1]!];
      const { was: a, now: b } = f;
      const say = (how: string, end: 0 | 1, d0: number, d1: number): void => {
        for (const x of pack) voiced.add(x);
        const on = (end ? last : f).now;
        // 겉면에 긋는다: 앞뒤로 뚫린 것은 앞면에
        const at = AXES.map((o) => (o === b.dir && !b.through ? (b.side ? S1[o] : 0) : o === b.dir && o === front ? (low[o] ? 0 : S1[o]) : (on.lo[o]! + on.hi[o]!) / 2));
        const [p, q] = [[...at], [...at]];
        [p[k], q[k]] = how === 'off' ? [B / 2, (f.now.lo[k]! + last.now.hi[k]!) / 2] : [end ? B : 0, end ? B - d1 : d1];
        const step = pack.length > 2 ? (last.now.lo[k]! - f.now.lo[k]!) / (pack.length - 1) : 0;
        told.push({ axis: k, end, how: how !== 'off' && how !== 'deep' && a.kind !== 'hole' && Math.min(d0, d1) <= EQ ? 'stop' : how, was: d0, now: d1, row: pack.length, gap: step, seg: [p, q] });
      };
      const add = (how: string, n = pack.length): void => {
        kept[k]![how] = (kept[k]![how] ?? 0) + n;
        for (const x of pack) spoken.add(x);
      };
      if (a.dir === k) {
        const [deep, now] = [a.hi[k]! - a.lo[k]!, b.hi[k]! - b.lo[k]!];
        // 두께가 바뀌면서 뚫리거나 막힌 것
        const [m0, m1] = [A - deep, B - now];
        if (like(m0, 0) !== like(m1, 0)) {
          const h = like(m0, 0) ? b : a;
          for (const x of pack) spoken.add(x);
          say('stop', (1 - h.side) as 0 | 1, m0, m1);
          continue;
        }
        // 면에 낸 홈이 살 속으로 묻힌 것(옆이 트인 각진 홈)
        const buried = a.side ? B - b.hi[k]! : b.lo[k]!;
        if (!a.through && buried > EQ) {
          for (const x of pack) spoken.add(x);
          say('stop', a.side, 0, buried);
          continue;
        }
        if (a.through || like(deep, now)) continue;
        say('deep', a.side, deep, now);
        for (const x of pack) spoken.add(x);
        continue;
      }
      const [[s0, s1], [t0, t1]] = [seats(a, A, b, B, k), seats(last.was, A, last.now, B, k)] as [[number, number], [number, number]][];
      const [L0, L1, R0, R1] = [s0![0], s1![0], A - t0![1], B - t1![1]];
      const [nl, nr] = [third(L0, A, L1, B), third(R0, A, R1, B)];
      if (id[0] === '줄' && f.even === 'longer') {
        add(like(L0, L1) ? 'low' : 'high');
        continue;
      }
      if (id[0] === '줄' && f.even === 'spread') {
        add('any');
        continue;
      }
      // 끝까지 이어진 것
      if (like(a.lo[k]!, 0) && like(a.hi[k]!, A)) {
        if (like(b.lo[k]!, 0) && like(b.hi[k]!, B)) {
          if (k !== front && !bar) add('both');
          continue;
        }
        for (const x of pack) spoken.add(x);
        if (b.lo[k]! > EQ) say('stop', 0, 0, b.lo[k]!);
        if (B - b.hi[k]! > EQ) say('stop', 1, 0, B - b.hi[k]!);
        continue;
      }
      if (like(b.lo[k]!, 0) && like(b.hi[k]!, B)) {
        for (const x of pack) spoken.add(x);
        if (a.lo[k]! > EQ) say('stop', 0, a.lo[k]!, 0);
        if (A - a.hi[k]! > EQ) say('stop', 1, A - a.hi[k]!, 0);
        continue;
      }
      const [near, far] = [Math.min(L0 / A, L1 / B), Math.min(R0 / A, R1 / B)];
      const end: 0 | 1 = like(near, far, 1e-3) ? (low[k] ? 0 : 1) : near < far ? 0 : 1;
      const own = (how: string, e: 0 | 1 = end): void => {
        for (const x of pack) spoken.add(x);
        say(how, e, e ? R0 : L0, e ? R1 : L1);
      };
      const [c0, c1] = [(s0![0] + t0![1] - A) / 2, (s1![0] + t1![1] - B) / 2];
      if (pack.length === 2) {
        // 한 물건인 둘: 정가운데에 그대로면 맞고, 아니면 가운데에서의 거리로 말한다
        for (const x of pack) spoken.add(x);
        if (like(c0, 0) && like(c1, 0)) add('mid');
        else {
          if (like(L0, L1) || like(R0, R1)) add(like(L0, L1) ? 'low' : 'high');
          say('off', end, Math.abs(c0), Math.abs(c1));
        }
        continue;
      }
      const centred = like(c0, 0) && like(c1, 0) && 10 * L0 >= A && 10 * L1 >= B;
      const rule = like(L0, L1) && like(R0, R1) ? 'both' : like(L0, L1) ? 'low' : like(R0, R1) ? 'high' : like(c0, c1) ? 'mid' : like((c0 + A / 2) / A, (c1 + B / 2) / B, EQ / Math.max(A, B)) ? 'part' : 'none';
      if (rule === 'none') own('none');
      else if (rule === 'low' && nr) own('far', 1);
      else if (rule === 'high' && nl) own('far', 0);
      else if ((rule === 'mid' && !centred && (nl || nr)) || (rule === 'part' && (nl || nr))) own(rule);
      else {
        // 두 끝에서 먼 것: 여러 규칙이 함께 맞으면 어느 말이어도 좋다
        add(rule === 'part' || (like(c0, c1) && like((c0 + A / 2) / A, (c1 + B / 2) / B, EQ / A) && rule !== 'mid') ? 'any' : rule);
        if (rule !== 'both' && like(c0, 0) !== like(c1, 0)) say('off', end, Math.abs(c0), Math.abs(c1));
      }
    }
    // 581차: 어느 한 판에서만 한 물건이고 간격이 달라졌는데 저마다는 말할 것이 없던 둘. 두 판에서 모두 대칭이면 일부러 한 것이다
    for (const line of new Set(pairs.flatMap((x) => (x.was.dir === k ? [] : (x.line ?? []))))) {
      const own = pairs.filter((x) => x.line === line);
      for (const p of own) for (const q of own) {
        const [w, n] = hearts(p, q, own, k, A, B) as [ReturnType<typeof hearts>[0], ReturnType<typeof hearts>[0]];
        const mid = (f: Hollow): number => (f.lo[k]! + f.hi[k]!) / 2;
        if (!w.alone || !n.alone || like(w.gap, n.gap) || w.heart === n.heart || voiced.has(p) || voiced.has(q) || (like(mid(p.was) + mid(q.was), A) && like(mid(p.now) + mid(q.now), B))) continue;
        const { now: b } = p;
        const at = AXES.map((o) => (o === b.dir && !b.through ? (b.side ? S1[o] : 0) : o === b.dir && o === front ? (low[o] ? 0 : S1[o]) : (b.lo[o]! + b.hi[o]!) / 2));
        const [u, v] = [[...at], [...at]];
        // 선은 보는 쪽에서 낮은 것부터
        [u[k], v[k]] = low[k] ? [mid(b), mid(q.now)] : [mid(q.now), mid(b)];
        told.push({ axis: k, end: low[k] ? 0 : 1, how: 'gap', was: w.gap, now: n.gap, row: 2, gap: 0, seg: [u, v] });
      }
    }
  }
  return { told, kept, still: pairs.filter((x) => !spoken.has(x)).length };
}

/** 앱이 적은 것 하나 → 보는 쪽에서의 상자(가로 왼쪽부터, 세로 아래부터, 두께 앞면부터) */
function boxOf(w: PlateWork | PlateBarWork, S: readonly number[], round: 'x' | 'y'): number[] | string {
  const lo = [0, 0, 0], hi = [0, 0, 0];
  const span = (k: number, a: number, l: number): void => void ([lo[k], hi[k]] = [a, a + l]);
  if ('face' in w) {
    const { face, kind, at: [a, b], d = 0, len = 0, wide = 0, depth = 0, sunk = 0 } = w;
    if (kind !== 'hole' && kind !== 'slot' && kind !== 'odd') return kind;
    const dir = face < 2 ? 0 : face < 4 ? 1 : 2;
    const high = face === 1 || face === 2 || face === 5;
    const [u, v] = [0, 1, 2].filter((k) => k !== dir) as [number, number];
    span(dir, high ? S[dir]! - sunk - depth : sunk, depth);
    if (kind === 'hole') { span(u, a - d / 2, d); span(v, b - d / 2, d); }
    else if (kind === 'odd') { span(u, a - len / 2, len); span(v, b - wide / 2, wide); }
    else { span(u, a, len); span(v, b, wide); }
    return [...lo, ...hi];
  }
  const { kind, d, len = 0, wide = 0, depth = 0, back, at, bore, slot } = w;
  const e = bore ?? slot;
  if (e) {
    const { side } = e;
    if (side > 3) return '변이 아님';
    const dir = side < 2 ? 0 : 1;
    span(dir, side === 1 || side === 2 ? S[dir]! - depth : 0, depth);
    if (bore) { span(1 - dir, bore.at - d! / 2, d!); span(2, bore.z - d! / 2, d!); }
    else { span(1 - dir, slot!.open === 2 ? S[1 - dir]! - len : slot!.open ? 0 : slot!.at, len); span(2, slot!.z, wide); }
    return [...lo, ...hi];
  }
  if (!at || (kind !== 'hole' && kind !== 'pocket' && kind !== 'notch')) return kind;
  const [x, y] = d === undefined ? [len, wide] : len ? (round === 'x' ? [len, d] : [d, len]) : [d, d];
  span(0, at[0] - x / 2, x);
  span(1, at[1] - y / 2, y);
  if (kind === 'pocket') span(2, back ? S[2]! - depth : 0, depth);
  else span(2, 0, S[2]!);
  return [...lo, ...hi];
}

/** 보는 쪽: 부품의 축이 앱의 몇째 축에 어느 쪽으로 놓이나 */
interface View { to: Axis[]; way: number[] }
const VIEWS: View[] = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].flatMap((to) => [1, -1].flatMap((x) => [1, -1].flatMap((y) => [1, -1].map((z) => ({ to: to as Axis[], way: [x, y, z] })))));
const odd = (to: readonly number[]): boolean => (to[0]! > to[1]! ? 1 : 0) + (to[0]! > to[2]! ? 1 : 0) + (to[1]! > to[2]! ? 1 : 0) === 1 || (to[0] === 2 && to[1] === 1);
/** 앞면을 앞에 둔 상자의 세 축은 왼손 차례다: 거울에 비추지 않은 부품은 뒤집힘이 홀수인 쪽에서만 보인다 */
const handed = ({ to, way }: View, mirror: boolean): boolean => (way[0]! * way[1]! * way[2]! * (odd(to) ? -1 : 1) < 0) !== mirror;

/** 줄마다 짝을 다시 짓는다. tail: 이 줄은 뒤에서부터. cross: 둘뿐인 것을 엇갈리게 */
function lined(list: readonly Feature[], tail: ReadonlySet<number>, cross = false): Feature[] {
  const out = list.filter((f) => f.row === undefined && f.line === undefined);
  for (const row of new Set(list.flatMap((f) => f.row ?? []))) {
    const own = list.filter((f) => f.row === row);
    const by = (p: Hollow, q: Hollow): number => AXES.reduce<number>((s, k) => s || (like(p.lo[k]!, q.lo[k]!) ? 0 : p.lo[k]! - q.lo[k]!), 0);
    const [p, q] = [own.flatMap((f) => f.was ?? []).sort(by), own.flatMap((f) => f.now ?? []).sort(by)];
    if (tail.has(row)) [p, q].forEach((l) => l.reverse());
    for (let i = 0; i < Math.max(p.length, q.length); i++) out.push({ arc: own[0]!.arc, row, ...(own[0]!.even ? { even: own[0]!.even } : {}), ...(p[i] ? { was: p[i]! } : {}), ...(q[i] ? { now: q[i]! } : {}) });
  }
  // 돌려도 똑같은 둘(대칭인 손잡이)은 돌린 판에서 어느 것이 어느 것인지가 바뀐다: 한 줄에서의 차례대로
  for (const line of new Set(list.flatMap((f) => f.line ?? []))) {
    const own = list.filter((f) => f.line === line);
    const sorted = (side: 'was' | 'now'): Hollow[] => own.map((f) => f[side]!).sort((p, q) => AXES.reduce<number>((s, k) => s || (like(p.lo[k]!, q.lo[k]!) ? 0 : p.lo[k]! - q.lo[k]!), 0));
    const [p, q] = [sorted('was'), sorted('now')];
    if (cross && own.length === 2) q.reverse();
    own.forEach((f, i) => out.push({ ...f, was: p[i]!, now: q[i]! }));
  }
  return out;
}
/** 상자를 제자리에 겹치게 돌린다(거울 없이) */
const flipBox = (h: Hollow, S: V, { to, way }: View): Hollow => {
  const [lo, hi] = [[0, 0, 0], [0, 0, 0]];
  for (const k of AXES) [lo[to[k]!], hi[to[k]!]] = way[k]! > 0 ? [h.lo[k]!, h.hi[k]!] : [S[k]! - h.hi[k]!, S[k]! - h.lo[k]!];
  return { ...h, lo, hi, dir: to[h.dir]!, side: (way[h.dir]! > 0 ? h.side : 1 - h.side) as 0 | 1 };
};
/** 같은 부품을 다르게 읽을 수 있는 짝들: 지금 판이 돌려도 똑같은 부품이면 어느 쪽으로 돌려 짝지어도, 두 끝에서의 거리가 모두 그대로인 채 길어진 줄은 어느 끝에서부터 짝지어도 맞다 */
function readings(c: EndCase): EndCase[] {
  const same = (l: readonly Hollow[], m: readonly Hollow[]): boolean => l.length === m.length && l.every((p) => m.some((q) => p.kind === q.kind && AXES.every((k) => like(p.lo[k]!, q.lo[k]!) && like(p.hi[k]!, q.hi[k]!)) && (p.through || (p.dir === q.dir && p.side === q.side))));
  const out = [c.list];
  const own = c.list.flatMap((f) => f.now ?? []);
  for (const g of VIEWS) {
    if (handed(g, false) || (g.way.every((w) => w > 0) && g.to.every((v, k) => v === k))) continue;
    if (![c.S0, c.S1].every((S) => AXES.every((k) => like(S[g.to[k]!]!, S[k])))) continue;
    if (same(own.map((h) => flipBox(h, c.S1, g)), own)) out.push(c.list.map((f) => ({ ...f, ...(f.was ? { was: flipBox(f.was, c.S0, g) } : {}), ...(f.now ? { now: flipBox(f.now, c.S1, g) } : {}) })));
  }
  // 앞 판을 제 상자에 맞게 돌려 놓고 짝지어도(달라진 것의 수가 늘지 않는 것만 endDiff가 남긴다)
  for (const g of VIEWS) if (!handed(g, false) && (g.way.some((w) => w < 0) || g.to.some((v, k) => v !== k)) && AXES.every((k) => like(c.S0[g.to[k]!]!, c.S0[k]))) out.push(c.list.map((f) => (f.was ? { ...f, was: flipBox(f.was, c.S0, g) } : f)));
  const long = [...new Set(c.list.flatMap((f) => (f.even === 'longer' ? [f.row!] : [])))];
  // 같은 규격의 둘은 어느 것이 옮겨진 것인지 자리로는 알 수 없다: 하나는 그대로이고 하나가 건너간 것으로 읽어도
  // (한 물건인 둘은 빼고 — 통째로 옮겨진 것이어야 한다)
  const twos = c.list.filter((f) => f.line !== undefined);
  const cross = twos.length === 2 && !AXES.some((k) => k !== twos[0]!.was!.dir && (single(twos[0]!, twos[1]!, twos, k, c.S0[k], c.S1[k]) || single(twos[1]!, twos[0]!, twos, k, c.S0[k], c.S1[k]))) ? [false, true] : [false];
  return out.flatMap((list) => cross.flatMap((x) => Array.from({ length: 2 ** long.length }, (_, b) => ({ ...c, list: lined(list, new Set(long.filter((_, i) => b & (1 << i))), x) }))));
}

const key = (l: readonly (string | number)[]): string => l.map((v) => (typeof v === 'number' ? (Math.round(v * 10) / 10 + 0).toFixed(1) : v)).join(' ');
/**
 * 앱이 낸 줄이 답과 다른 데(없으면 ''). place: 지금 판의 부품 좌표(mm) → 장면 좌표(놓은 부품마다). unit: 장면 단위 하나의 mm
 */
export function endDiff(c0: EndCase, r: Pair, x: VersusItem, place: (p: number[]) => number[], mirror = false): string {
  const { ends } = x;
  // 폭과 두께가 비슷해야 각재다: 어느 말로 적었는지는 앱을 따른다
  const c: EndCase = { ...c0, bar: !!r.now[x.now[0]!.row]!.bar };
  if (!ends) return `자리를 견주지 않음(${x.what})`;
  const size = r.now[x.now[0]!.row]!.size;
  const lists = { lost: (x.bar?.lost ?? [...(x.works ?? []).flatMap((w) => w.lost ?? []), ...(x.resized ?? []).map(([p]) => p)]) as (PlateWork | PlateBarWork)[], more: (x.bar?.more ?? [...(x.works ?? []).flatMap((w) => w.more ?? []), ...(x.resized ?? []).map(([, q]) => q)]) as (PlateWork | PlateBarWork)[] };
  let best = '보는 쪽이 없음', least = Infinity;
  const score = (v: EndCase): number => endScore(v).reduce((s, n) => 1000 * s + n, 0);
  const all = readings(c).filter((v) => score(v) <= score(c));
  for (const g of VIEWS) {
    if (!handed(g, mirror) || !AXES.every((k) => like(size[g.to[k]!]!, c.S1[k], 0.05))) continue;
    const low = AXES.map((k) => g.way[k]! > 0);
    for (const v of all) {
    // 두 면에 함께 트인 각진 홈은 보는 쪽의 두께 · 폭 · 길이의 차례로 한쪽 끝에만 닿은 축에서 파고든 것으로
    const set = (h: Hollow, S: V): Hollow => {
      if (h.kind !== 'slot') return h;
      const k = [2, 1, 0].map((o) => AXES.find((x) => g.to[x] === o)!).find((x) => like(h.lo[x]!, 0) !== like(h.hi[x]!, S[x]));
      return k === undefined ? h : { ...h, dir: k, side: like(h.lo[k]!, 0) ? 0 : 1, through: false };
    };
    const set0: EndCase = { ...v, list: v.list.map((f) => ({ ...f, ...(f.was ? { was: set(f.was, c.S0) } : {}), ...(f.now ? { now: set(f.now, c.S1) } : {}) })) };
    // 바뀐 변으로 파고든 깊이가 그 변이 바뀐 만큼도 아니게 달라진 것은 크기가 바뀐 것이다(각재에서는 없앤 것과 더한 것으로)
    const deeper = (f: Feature): boolean => { const { was: a, now: b } = f, k = a?.dir ?? 0; return !!a && !!b && b.dir === k && !a.through && !b.through && !like(c.S0[k], c.S1[k]) && ![0, c.S1[k] - c.S0[k]].some((d) => like(b.hi[k]! - b.lo[k]! - a.hi[k]! + a.lo[k]!, d)); };
    // 두 변으로 모두 아무 규칙 없이 옮겨진 것은 없앤 것과 더한 것이다
    // 줄과 한 물건인 둘은 함께 옮겨진 것으로
    const mates = (f: Feature): Feature[] => (f.line === undefined ? [] : set0.list.filter((o) => o.line === f.line));
    const held = (f: Feature): boolean => mates(f).length > 2 || AXES.some((k) => k !== f.was?.dir && !like(c.S0[k], c.S1[k]) && mates(f).some((o) => o !== f && (single(f, o, mates(f), k, c.S0[k], c.S1[k]) || single(o, f, mates(f), k, c.S0[k], c.S1[k]))));
    const strayed = (f: Feature): boolean => f.row === undefined && !held(f) && !!f.was && !!f.now && answered({ ...set0, list: [f] }, low, AXES.find((k) => g.to[k] === 2)!).told.filter((t) => t.how === 'none').length + AXES.filter((k) => halted(f, k)).length > 1;
    const halted = ({ was: a, now: b }: Feature, k: Axis): boolean => {
      const all = (h: Hollow, S: V): boolean => like(h.lo[k]!, 0) && like(h.hi[k]!, S[k]);
      const [long, short, L, S] = all(a!, c.S0) ? [a!, b!, c.S0, c.S1] : [b!, a!, c.S1, c.S0];
      const d = S[k] - L[k];
      return all(long, L) && !all(short, S) && ![0, d, d / 2].some((by) => like(short.lo[k]!, by) && like(short.hi[k]!, L[k] + by));
    };
    const grown = set0.list.filter(deeper);
    const own: EndCase = { ...v, list: set0.list.flatMap((f) => (!deeper(f) && !strayed(f) ? [f] : [{ arc: f.arc, was: f.was! }, { arc: f.arc, now: f.now! }])) };
    const paired = own.list.some((f) => f.was && f.now) || (!c.bar && grown.length > 0);
    if (paired && !AXES.every((k) => like(ends.was[g.to[k]!]!, c.S0[k], 0.05))) continue;
    const want = answered(own, low, AXES.find((k) => g.to[k] === 2)!);
    const bad: string[] = [];
    // 같은 데에 없앤 것과 더한 것이 우연히 겹쳐도 크기가 바뀐 것이다
    if (!c.bar && (x.resized?.length ?? 0) < grown.length) bad.push(`크기만 바뀐 것 ${grown.length}개여야 하는데 ${x.resized?.length ?? 0}개`);
    // ── 거리가 달라진 것
    const told = new Map<string, { n: number; seg: number[][][] }>();
    for (const t of want.told) {
      const id = key([g.to[t.axis]!, low[t.axis] ? t.end : 1 - t.end, t.how, t.was, t.now, t.row > 2 ? `줄${t.row}` : '', t.row > 2 ? t.gap : 0]);
      const at = told.get(id) ?? { n: 0, seg: [] };
      at.n += t.row;
      at.seg.push(t.seg.map(place));
      told.set(id, at);
    }
    const got = new Map<string, { n: number; seg: number[][][] }>();
    for (const m of ends.moved ?? []) {
      const own0 = [m.axis, m.end, m.how, m.was, m.now, m.row ? `줄${m.row}` : '', m.gap ?? 0];
      // 반올림이 갈리는 데서는 답의 수로
      const id = [...told.keys()].find((t) => t.split(' ').every((v, i) => (v === '' || Number.isNaN(Number(v)) ? v === String(own0[i]) : like(Number(v), Number(own0[i]), 0.11)))) ?? key(own0);
      const at = got.get(id) ?? { n: 0, seg: [] };
      at.n += m.n;
      for (let i = 0; i < m.seg.length; i += 6) at.seg.push([m.seg.slice(i, i + 3), m.seg.slice(i + 3, i + 6)]);
      got.set(id, at);
      const own = [0, 1].flatMap((k) => { const b = boxOf(m.spec, size, k ? 'x' : 'y'); return typeof b === 'string' ? [] : [b]; });
      if (!own.some((b) => c.list.some(({ now }) => now && matches(now, b, g, c.S1)))) bad.push(`규격이 다름 ${JSON.stringify(m.spec)}`);
    }
    for (const id of new Set([...told.keys(), ...got.keys()])) {
      const [p, q] = [told.get(id), got.get(id)];
      if (p?.n !== q?.n) bad.push(`「${id}」 ${p?.n ?? 0}개여야 하는데 ${q?.n ?? 0}개`);
      else for (const s of p!.seg) if (!q!.seg.some((t) => s.every((v, i) => v.every((w, k) => like(w, t[i]![k]!, 0.1))))) bad.push(`「${id}」의 치수선 ${JSON.stringify(s)}이 없음: ${JSON.stringify(q!.seg)}`);
    }
    // ── 지킨 것
    for (const k of AXES) {
      const w = want.kept[k]!;
      const o = (ends.kept?.find((v) => v.axis === g.to[k]) ?? {}) as Record<string, number>;
      const own = { low: o[low[k] ? 'low' : 'high'] ?? 0, high: o[low[k] ? 'high' : 'low'] ?? 0, mid: o.mid ?? 0, part: o.part ?? 0, both: o.both ?? 0 } as Record<string, number>;
      const [all, sum] = [Object.values(w).reduce((s, v) => s + v, 0), Object.values(own).reduce((s, v) => s + v, 0)];
      if (all !== sum || Object.entries(w).some(([h, n]) => h !== 'any' && own[h]! < n)) bad.push(`지킨 것(축 ${k}) ${JSON.stringify(w)}여야 하는데 ${JSON.stringify(own)}`);
    }
    if ((ends.still ?? 0) !== want.still) bad.push(`상관없는 것 ${want.still}개여야 하는데 ${ends.still ?? 0}개`);
    // ── 없어진 것과 더해진 것
    for (const [name, l, S] of [['lost', lists.lost, c.S0], ['more', lists.more, c.S1]] as const) {
      const views = name === 'lost' && !paired ? VIEWS.filter((o) => handed(o, mirror) && AXES.every((k) => like(ends.was[o.to[k]!]!, S[k], 0.05))) : [g];
      const rest = views.map((o): string[] => {
      const out: string[] = [];
      const view = [0, 0, 0];
      for (const k of AXES) view[o.to[k]!] = S[k];
      const left = own.list.flatMap((f) => (name === 'lost' ? (f.was && !f.now ? [f.was] : []) : f.now && !f.was ? [f.now] : []));
      for (const w of l) {
        const some = [0, 1].flatMap((k) => { const b = boxOf(w, view, k ? 'x' : 'y'); return typeof b === 'string' ? [] : [b]; });
        const i = left.findIndex((h) => some.some((b) => matches(h, b, o, S)));
        if (i < 0) out.push(`${name}에 없는 것 ${JSON.stringify(w)}`);
        else left.splice(i, 1);
      }
      if (left.length) out.push(`${name}에서 빠짐 ${JSON.stringify(left)}`);
      return out;
      });
      bad.push(...rest.sort((p, q) => p.length - q.length)[0]!);
    }
    if (!bad.length) return '';
    if (bad.length < least) [least, best] = [bad.length, bad.join(' / ')];
    }
  }
  return best;
}
/** 지은 상자를 보는 쪽으로 돌려 앱이 적은 상자와 견준다 */
function matches({ lo, hi }: Hollow, b: readonly number[], { to, way }: View, S: readonly number[]): boolean {
  return AXES.every((k) => { const [p, q] = way[k]! > 0 ? [lo[k]!, hi[k]!] : [S[k]! - hi[k]!, S[k]! - lo[k]!]; return like(b[to[k]!]!, p, 0.06) && like(b[to[k]! + 3]!, q, 0.06); });
}
/** 답의 크기: 짝이 없는 것의 수와, 거리가 달라진 것의 수 */
export const endScore = (c: EndCase): [number, number] => [c.list.filter((x) => !x.was || !x.now).length, answered(c, [true, true, true]).told.reduce((s, t) => s + t.row, 0)];

// ───────────────────────── 짓기 ─────────────────────────

const ents = (S: V, list: readonly { h: Hollow; arc: boolean }[]): Ents => {
  if (list.some(({ h }) => AXES.some((k) => k !== h.dir && (like(h.lo[k]!, 0) || like(h.hi[k]!, S[k]))))) return carved(S, list.map(({ h }) => [...h.lo, ...h.hi] as Bite));
  return holed(S, list.map(({ h: { lo, hi, dir, side, through, kind, r = 0 }, arc }): Sink => {
    const [u, v] = AXES.filter((k) => k !== dir) as [Axis, Axis];
    const [p, q, s, t] = [lo[u]!, lo[v]!, hi[u]!, hi[v]!];
    return { on: `${'xyz'[dir]}${side ? '+' : '-'}` as On, ring: kind === 'hole' ? circle((p + s) / 2, (q + t) / 2, (s - p) / 2) : box2(p, q, s, t, kind === 'oblong' ? Math.min(s - p, t - q) / 2 : kind === 'corner' ? r : 0), ...(through ? {} : { depth: hi[dir]! - lo[dir]! }), soft: kind !== 'slot', ...(kind === 'hole' && arc ? { arc: true } : {}) };
  }));
};
export const endEnts = (c: EndCase, side: 'was' | 'now'): Ents => ents(side === 'was' ? c.S0 : c.S1, c.list.flatMap((f) => (f[side] ? [{ h: f[side]!, arc: f.arc }] : [])));

/** 무작위 부품 하나와 크기 바꿈. want: 넣고 싶은 꼴. two: 한 줄에 놓은 같은 구멍 둘(손잡이 · 경첩)을 반드시 */
export function endCase(roll: () => number, want: { bar?: boolean; open?: boolean; two?: boolean } = {}): EndCase {
  const pick = <X>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const near = (lo: number, hi: number, step = 1): number => lo + Math.round((roll() * (hi - lo)) / step) * step;
  const tags = new Set<string>();
  const bar = want.bar ?? roll() < 0.35;
  const S0: V = bar ? [near(400, 900), near(36, 60), near(36, 60)] : [near(300, 900), near(150, 280), pick([12, 15, 18, 25])];
  if (bar && roll() < 0.3) S0[2] = S0[1];
  const S1: V = [...S0];
  const what = pick(bar ? ['길이', '길이', '폭', '길이와 폭', '셋 다'] as const : ['길이', '길이', '폭', '두께', '길이와 폭', '셋 다'] as const);
  tags.add(`바뀐 변: ${what}`).add(bar ? '각재' : '판');
  const by: V = [pick([-120, -50, -7, 3, 20, 50, 96, 128, 300]), pick(bar ? [-6, 4, 9] : [-40, -8, 3, 25, 64]), pick(bar ? [-5, 6, 10] : [-3, 3, 7])];
  if (what === '길이' || what === '길이와 폭' || what === '셋 다') S1[0] += by[0];
  if (what === '폭' || what === '길이와 폭' || what === '셋 다') S1[1] += by[1];
  if (what === '두께' || what === '셋 다') S1[2] += by[2];
  if (roll() < 0.05) { S1[0] = S0[0] * 2.5; tags.add('두 배 넘게'); }
  if (want.two && (bar ? S0[0] === S1[0] : S0[0] === S1[0] && S0[1] === S1[1])) S1[0] += by[0];
  const list: Feature[] = [];
  const open = want.open ?? (!want.two && roll() < 0.25);
  const touches = (h: Hollow, S: V): boolean => AXES.some((k) => k !== h.dir && (like(h.lo[k]!, 0) || like(h.hi[k]!, S[k])));
  const inside = (h: Hollow, S: V): boolean => (open || !touches(h, S)) && AXES.every((k) => h.hi[k]! - h.lo[k]! > 2 && (k === h.dir ? h.hi[k]! - h.lo[k]! <= S[k] - (h.through ? 0 : 3) : like(h.lo[k]!, 0) && like(h.hi[k]!, S[k]) ? true : (like(h.lo[k]!, 0) || h.lo[k]! >= 3) && (like(h.hi[k]!, S[k]) || h.hi[k]! <= S[k] - 3)));
  const apart = (p: Hollow, q: Hollow): boolean => AXES.some((k) => p.lo[k]! > q.hi[k]! + 2 || q.lo[k]! > p.hi[k]! + 2);
  /** 가운데에서의 거리를 지킨 것과 비율대로 옮긴 것이 0.4 mm 안에서 갈리는 것은 넣지 않는다(정가운데는 넣는다) */
  const split = (l: readonly Feature[]): boolean => AXES.every((k) => {
    const own = l.flatMap((x) => x.was ?? []);
    const c = own.length ? (Math.min(...own.map((h) => h.lo[k]!)) + Math.max(...own.map((h) => h.hi[k]!))) / 2 - S0[k] / 2 : 0;
    const by = Math.abs(c * (S1[k] / S0[k] - 1));
    return by < 1e-6 || by > 0.4;
  });
  /** 앱은 0.15 mm까지 같은 자리로 본다: 어느 규칙에서 0.01 ~ 0.3 mm 벗어난 것도 넣지 않는다 */
  const crisp = ({ was: a, now: b }: Feature): boolean => !a || !b || AXES.every((k) => {
    const d = S1[k] - S0[k];
    if (!d) return true;
    const go = [b.lo[k]! - a.lo[k]!, b.hi[k]! - a.hi[k]!];
    return [0, d, d / 2, ((a.lo[k]! + a.hi[k]!) / 2) * (S1[k] / S0[k] - 1)].every((by) => go.every((v) => Math.abs(v - by) < 0.01 || Math.abs(v - by) > 0.3));
  });
  const room = (l: readonly Feature[]): boolean => split(l) && l.every(crisp) && l.every(({ was, now }) => (!was || (inside(was, S0) && list.every((o) => !o.was || apart(o.was, was)))) && (!now || (inside(now, S1) && list.every((o) => !o.now || apart(o.now, now)))));
  const RULES = ['low', 'high', 'mid', 'part', 'none'] as const;
  /** 바뀐 변에서 [a, b]가 놓일 데 */
  const laid = (a: number, b: number, k: Axis, rule: (typeof RULES)[number] | 'both'): [number, number] => {
    const d = S1[k] - S0[k];
    const c = (a + b) / 2;
    const go = rule === 'low' ? 0 : rule === 'high' ? d : rule === 'mid' ? d / 2 : rule === 'part' ? c * (S1[k] / S0[k] - 1) : rule === 'none' ? near(-40, 40, 0.5) : 0;
    return rule === 'both' && b + d - a >= 14 ? [a, b + d] : [a + go, b + go];
  };
  /** 가까운 끝을 지키는 것이 열에 여섯 */
  const rule = (a: number, b: number, k: Axis, stretch: boolean): (typeof RULES)[number] | 'both' =>
    roll() < 0.6 ? (stretch && a < S0[k] / 3 && b > (2 * S0[k]) / 3 ? 'both' : a + b < S0[k] ? 'low' : 'high') : pick(stretch ? [...RULES, 'both'] : RULES);
  const shape = (): { h: Hollow; arc: boolean } => {
    const dir = (bar ? pick([0, 1, 1, 2, 2]) : pick([0, 1, 2, 2, 2, 2])) as Axis;
    const side = pick([0, 1] as const);
    const [u, v] = AXES.filter((k) => k !== dir) as [Axis, Axis];
    const kind = open ? 'slot' : pick(['hole', 'hole', 'hole', 'slot', 'oblong', 'corner'] as const);
    const thin = Math.min(S0[u], S1[u]) < 30 ? u : Math.min(S0[v], S1[v]) < 30 ? v : null;
    const wide = thin !== null ? Math.min(S0[thin], S1[thin]) - 7 : Math.min(30, Math.min(S0[u], S1[u], S0[v], S1[v]) - 8);
    const d = near(3, Math.max(4, Math.min(kind === 'hole' && !bar && dir < 2 ? 8 : 12, wide)), 0.5);
    let [lu, lv] = [d, d];
    // 모퉁이가 둥근 것은 반지름 3 mm(지름 6 mm 날)가 들어갈 폭으로
    const least = kind === 'corner' ? 8 : 5;
    if (kind === 'corner' && wide < 8) return shape();
    if (kind !== 'hole') {
      const long = near(14, bar ? 40 : 90);
      const flat = thin === u ? false : thin === v ? true : roll() < 0.5;
      [lu, lv] = flat ? [long, Math.max(least, d)] : [Math.max(least, d), long];
    }
    const through = dir > 0 && (bar || dir === 2) && roll() < 0.3;
    const deep = through ? S0[dir] : near(3, dir === 0 ? 30 : Math.min(S0[dir], S1[dir]) - 5);
    const h: Hollow = { lo: [0, 0, 0], hi: [0, 0, 0], dir, side, through, kind, ...(kind === 'corner' ? { r: 3 } : {}) };
    for (const [k, l] of [[u, lu], [v, lv]] as const) {
      const a = roll() < 0.12 ? (S0[k] - l) / 2 : near(3, Math.max(3, S0[k] - l - 3), 0.5);
      [h.lo[k], h.hi[k]] = [a, a + l];
      // 끝이 트인 홈: 한쪽이나 두 쪽 모두
      if (open && k === (lu > lv ? u : v) && roll() < 0.8) {
        const way = pick([0, 1, 2, 2]);
        [h.lo[k], h.hi[k]] = way === 2 ? [0, S0[k]] : way ? [S0[k] - near(20, S0[k] * 0.8), S0[k]] : [0, near(20, S0[k] * 0.8)];
      }
    }
    [h.lo[dir], h.hi[dir]] = side ? [S0[dir] - deep, S0[dir]] : [0, deep];
    if (!open) return { h, arc: roll() < 0.5 };
    const trim = AXES.filter((k) => k !== dir && (like(h.lo[k]!, 0) || like(h.hi[k]!, S0[k])));
    // 옆으로 트인 채 두께를 모두 지난 것은 그 옆에서 파고든 것이다. 두 끝에 다 트이면 두 토막이 난다
    if (through && trim.length) {
      const k = trim[0]!;
      if (like(h.lo[k]!, 0) && like(h.hi[k]!, S0[k])) h.hi[k] = near(20, S0[k] * 0.8);
      const end = like(h.lo[k]!, 0) ? 0 : 1;
      const o = AXES.find((v) => v !== dir && v !== k)!;
      Object.assign(h, { dir: k, side: end, through: false });
      // 모서리까지 따낸 것(걸레받이 자리)
      if (!bar && roll() < 0.4) { [h.lo[o], h.hi[o]] = roll() < 0.5 ? [0, h.hi[o]! - h.lo[o]! + 20] : [S0[o] - (h.hi[o]! - h.lo[o]!) - 20, S0[o]]; h.nook = true; }
    }
    return { h, arc: false };
  };
  /** 지금 판에서의 상자. use: 축마다의 규칙 */
  const next = (h: Hollow, use?: Partial<Record<Axis, (typeof RULES)[number] | 'both'>>): Hollow => {
    const out: Hollow = { ...h, lo: [...h.lo], hi: [...h.hi] };
    for (const k of AXES) {
      const d = S1[k] - S0[k];
      if (!d) continue;
      const [a, b] = [h.lo[k]!, h.hi[k]!];
      if (h.nook) {
        // 끝에 붙은 채로
        const l = b - a + (Math.abs(d) < 40 && b - a + d > 5 && roll() < 0.2 ? d : 0);
        [out.lo[k], out.hi[k]] = like(a, 0) && like(b, S0[k]) ? [0, S1[k]] : like(a, 0) ? [0, l] : [S1[k] - l, S1[k]];
      } else if (k === h.dir) {
        if (h.through) {
          // 두께만 늘리고 더 뚫지 않은 것
          if (d > 2 && roll() < 0.2) [out.lo[k], out.hi[k], out.through] = h.side ? [d, S1[k], false] : [0, S0[k], false];
          else out.hi[k] = S1[k];
        }
        else {
          const deep = b - a + (Math.abs(d) < 40 && roll() < 0.15 ? d : 0);
          if (deep > 2) [out.lo[k], out.hi[k]] = h.side ? [S1[k] - deep, S1[k]] : [0, deep];
          else if (h.side) [out.lo[k], out.hi[k]] = [a + d, b + d];
        }
      } else if (like(a, 0) && like(b, S0[k])) [out.lo[k], out.hi[k]] = d > 0 && roll() < 0.3 ? pick([[0, S0[k]], [d, S1[k]], [d / 2, S0[k] + d / 2]]) as [number, number] : k !== 2 && S1[k] > 100 && roll() < 0.15 ? pick([[near(5, 40), S1[k]], [0, S1[k] - near(5, 40)], [near(5, 40), S1[k] - near(5, 40)]]) as [number, number] : [0, S1[k]];
      else if (like(a, 0)) out.hi[k] = laid(b, b, k, rule(b, b, k, false))[0];
      else if (like(b, S0[k])) [out.lo[k], out.hi[k]] = [laid(a, a, k, rule(a, a, k, false))[0], S1[k]];
      else [out.lo[k], out.hi[k]] = laid(a, b, k, use?.[k] ?? rule(a, b, k, h.kind !== 'hole'));
    }
    return out;
  };
  if (want.two) for (let tries = 0; !list.length && tries < 80; tries++) {
    const k = pick(bar ? ([0] as const) : ([0, 1] as const).filter((o) => S0[o] !== S1[o])) as Axis;
    const dir = (bar ? pick([1, 2]) : 2) as Axis;
    const v = (3 - k - dir) as Axis;
    const [A, B, r, gap, m] = [S0[k], S1[k], near(2, 5, 0.5), pick([32, 64, 96, 128, 160, 192, 320]), near(12, 60)];
    const d = B - A;
    const what = pick(['가운데 둘', '가운데 둘', '가운데 둘', '다른 구멍과 한 줄', '손잡이 두 벌', '두 끝에 매인 둘'] as const);
    const act = pick(what === '손잡이 두 벌' ? (['맞게', '잊음'] as const) : what === '두 끝에 매인 둘' ? (['맞게', '잊음', '함께 옮김'] as const) : (['맞게', '잊음', '맞은편 끝에', '함께 옮김', '한쪽만 옮김', '한쪽만 옮김'] as const));
    const [side, by1] = [pick([0, 1]), pick([d / 2, d, near(-40, 40, 0.5)])];
    const stray = near(-40, 40, 0.5);
    const mid = act === '맞게' ? [d / 2, d / 2] : act === '맞은편 끝에' ? [d, d] : act === '함께 옮김' ? [stray, stray] : act === '한쪽만 옮김' ? (side ? [by1, 0] : [0, by1]) : [0, 0];
    const far = near(12, Math.max(12, A / 4 - 3));
    const [was, go] = what === '손잡이 두 벌' ? [[A / 4, A / 4, (3 * A) / 4, (3 * A) / 4].map((c, i) => c + (i % 2 ? gap : -gap) / 2), act === '맞게' ? [d / 4, d / 4, (3 * d) / 4, (3 * d) / 4] : [0, 0, 0, 0]]
      : what === '두 끝에 매인 둘' ? [[far, A - far], act === '맞게' ? [0, d] : act === '잊음' ? [0, 0] : [d / 2, d / 2]]
      : what === '가운데 둘' ? [[(A - gap) / 2, (A + gap) / 2], mid] : [[m, (A - gap) / 2, (A + gap) / 2, A - m], [0, ...mid, roll() < 0.7 ? d : 0]];
    const now = was.map((x, i) => x + go[i]!);
    // 네 구멍의 줄에서 비율대로 벌어진 것과 갈리게, 그리고 가르는 값의 언저리와 같은 간격으로 늘어선 것은 넣지 않는다
    if (was.length > 2 && Math.abs(d) < 20) continue;
    if ([[was, A], [now, B]].some(([l, S]) => {
      const at = l as number[], steps = at.slice(1).map((x, i) => x - at[i]!);
      return at[0]! < r + 3 || at[at.length - 1]! > (S as number) - r - 3 || steps.some((x, i) => {
        const out = [steps[i - 1], steps[i + 1]].flatMap((o) => o ?? []);
        return x < 2 * r + 3 || out.some((o) => Math.abs(o - x) < 1.5) || [at[i]!, (S as number) - at[i + 1]!, ...out].some((o) => Math.abs(o - x / 2) < 1);
      });
    })) continue;
    const through = !bar && roll() < 0.5;
    const deep = through ? S0[dir] : near(4, Math.min(S0[dir], S1[dir]) - 5);
    const [c, arc] = [near(r + 3, S0[v] - r - 3), roll() < 0.5];
    const end = pick([0, 1] as const);
    const box = (x: number): Hollow => {
      const h: Hollow = { lo: [0, 0, 0], hi: [0, 0, 0], dir, side: end, through, kind: 'hole' };
      [h.lo[k], h.hi[k], h.lo[v], h.hi[v]] = [x - r, x + r, c - r, c + r];
      [h.lo[dir], h.hi[dir]] = end ? [S0[dir] - deep, S0[dir]] : [0, deep];
      return h;
    };
    const base = next(box(was[0]!));
    const own = was.map((x, i): Feature => ({ arc, line: 0, was: box(x), now: { ...base, lo: base.lo.map((w, o) => (o === k ? now[i]! - r : w)), hi: base.hi.map((w, o) => (o === k ? now[i]! + r : w)) } }));
    if (!own.every((f) => room([f]))) continue;
    list.push(...own);
    tags.add(`${what}: ${act}`);
  }
  const count = near(1, 5);
  let rows = 0;
  for (let tries = 0; list.length < count && tries < 60; tries++) {
    const { h, arc } = shape();
    const act = pick(['둠', '둠', '둠', '둠', '없앰', '더함'] as const);
    if (act === '없앰') { if (room([{ was: h, arc }])) { list.push({ was: h, arc }); tags.add('없앰'); } continue; }
    const now = next(h);
    if (act === '더함') { if (room([{ now, arc }])) { list.push({ now, arc }); tags.add('더함'); } continue; }
    // 줄: 넓은 면이나 옆면의 같은 구멍을 같은 간격으로
    if (!open && h.kind === 'hole' && roll() < 0.35) {
      const k = (h.dir === 0 ? 1 : 0) as Axis;
      const d = S1[k] - S0[k];
      const wide = h.hi[k]! - h.lo[k]!;
      const n = near(3, 6);
      const way = d ? pick(['rigid', 'spread', 'longer'] as const) : 'rigid';
      const step = way === 'longer' && roll() < 0.3 ? Math.abs(d) / 2 : pick([20, 25, 32, 37]);
      const more = Math.round(Math.abs(d) / step);
      if ((way !== 'rigid' && Math.abs(d) < 20) || step < wide + 4 || (way === 'longer' && (!more || more > 6))) continue;
      const m0 = near(6, 60);
      const long = (n - 1) * step + wide;
      if (way === 'longer') {
        // 짧은 쪽에서는 n개, 긴 쪽에서는 more개를 더. 남은 끝의 거리는 반 간격까지 달라진다
        const lead = m0;
        const base = next(h);
        const l = Array.from({ length: n + more }, (_, i): Feature => {
          const at = (x: Hollow, from: number): Hollow => ({ ...x, lo: x.lo.map((v, o) => (o === k ? from + i * step : v)), hi: x.hi.map((v, o) => (o === k ? from + i * step + wide : v)) });
          const [p, q] = [at(h, lead), at(base, lead)];
          return { arc, row: rows, even: 'longer', ...(d > 0 && i >= n ? {} : { was: p }), ...(d < 0 && i >= n ? {} : { now: q }) };
        });
        if (!room(l)) continue;
        list.push(...l);
        tags.add('줄을 더 내거나 덜 냄');
      } else {
        const go = way === 'spread' || !d ? 0 : laid(m0, m0 + long, k, rule(m0, m0 + long, k, false))[0] - m0;
        const base = next(h);
        const gap = way === 'spread' ? Math.round(((S1[k] - S0[k] + long - wide) / (n - 1)) * 2) / 2 : step;
        // 한쪽 끝에 몰린 줄은 다시 나누지 않는다
        if (gap < wide + 4 || (way === 'spread' && (Math.abs(gap - step) < 1 || 3 * (m0 + long) < 1.05 * S0[k] || 3 * (m0 + long + d) < 1.05 * S1[k]))) continue;
        const l = Array.from({ length: n }, (_, i): Feature => {
          const at = (x: Hollow, from: number): Hollow => ({ ...x, lo: x.lo.map((v, o) => (o === k ? from : v)), hi: x.hi.map((v, o) => (o === k ? from + wide : v)) });
          return { arc, row: rows, even: way, was: at(h, m0 + i * step), now: at(base, way === 'spread' ? (i === n - 1 ? m0 + long - wide + d : m0 + i * gap) : m0 + go + i * step) };
        });
        if (!room(l)) continue;
        list.push(...l);
        tags.add(way === 'spread' ? '줄을 다시 나눔' : '줄');
      }
      rows++;
      continue;
    }
    if (room([{ was: h, now, arc }])) list.push({ was: h, now, arc });
  }
  for (const f of list) if (f.was && f.now) for (const k of AXES) if (S0[k] !== S1[k] && f.was.dir !== k) tags.add(f.was.kind);
  if (open) tags.add('끝이 트임');
  return { S0, S1, bar, list, tags: [...tags] };
}

/** 두 판을 저마다 다른 자세로 놓은 모형. place: 지금 판의 부품 좌표(mm) → 장면의 mm */
export function endModels(c: EndCase, roll: () => number): { was: Model; now: Model; place: (p: number[]) => number[]; mirror: boolean; tags: string[] } {
  const pick = <X>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const mirror = roll() < 0.2;
  const tags: string[] = mirror ? ['거울'] : [];
  const made = (['was', 'now'] as const).map((side) => {
    const [flip, split, nested, straight] = [roll() < 0.3, roll() < 0.3, roll() < 0.3, roll() < 0.4];
    const tall = roll() < 0.25 ? pick<V>([[2, 1, 1], [0.5, 0.5, 0.5], [1, 0.8, 1.25]]) : ([1, 1, 1] as V);
    const digits = pick([undefined, undefined, 5]);
    const e = shuffled(endEnts(c, side), roll, { flip, split });
    const ents: Ents = { ...e, pts: e.pts!.map((v) => v.map((x, k) => (digits ? +(x / tall[k]!).toFixed(digits) : x / tall[k]!)) as V) };
    const [a, b, g] = straight ? [0, 1, 2].map(() => (Math.PI / 2) * Math.floor(4 * roll())) : [0, 1, 2].map(() => 2 * Math.PI * roll());
    const [p, q, k, s, x, y] = [Math.cos(a!), Math.sin(a!), Math.cos(b!), Math.sin(b!), Math.cos(g!), Math.sin(g!)];
    // 부품의 축마다 놓이는 쪽
    const R = [[p * k, q * k, -s], [p * s * y - q * x, q * s * y + p * x, k * y], [p * s * x + q * y, q * s * x - p * y, k * x]].map((v, i) => (mirror && !i ? v.map((w) => -w) : v));
    const o = [0, 0, 0].map(() => 60 * roll() - 20);
    // 행부터 적는다: 열 j가 부품의 축 j가 놓이는 쪽
    const m = [...[0, 1, 2].flatMap((i) => R.map((v, j) => v[i]! * tall[j]!)), ...o, 1];
    const unit = side === 'was' ? pick([2, 2, 0]) : 2;
    if (digits) tags.push('반올림');
    if (tall.some((v) => v !== 1)) tags.push('늘임');
    if (flip) tags.push('뒤집힌 면');
    if (split) tags.push('나눈 면');
    if (nested) tags.push('겹 그룹');
    if (!unit) tags.push('인치');
    tags.push(straight ? '바른 자세' : '임의 각도');
    const model: Model = {
      defs: [{ name: '부품', kind: 'component', ents }, ...(nested ? [{ name: 'Group#1', kind: 'group' as const, ents: { insts: [{ kind: 'component' as const, def: 0, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }] } }] : [])],
      root: { insts: [{ kind: nested ? ('group' as const) : ('component' as const), def: nested ? 1 : 0, m }] },
      options: [['UnitsOptions', [['LengthUnit', { i32: unit }]]]],
    };
    return { model, place: (v: number[]): number[] => [0, 1, 2].map((i) => 25.4 * o[i]! + v.reduce((t, w, j) => t + w * R[j]![i]!, 0)) };
  });
  return { was: made[0]!.model, now: made[1]!.model, place: made[1]!.place, mirror, tags: [...new Set(tags)] };
}
