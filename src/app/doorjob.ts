/**
 * 637차: 울거미로 짠 문의 점검과, 홈과 장부를 넣을 만큼의 셈(순수 셈, DOM 없음) — 문마다 세로 · 가로 울거미의 폭, 가로 울거미의 길이, 알판이 홈에 물린 길이와 여유, 장부의 길이를 그린 모형에서 읽어(convert/frames.ts) 자르고 나서야 아는 잘못을 찾는다. 보이는 대로만 그린 문이면 넣은 홈의 깊이와 장부의 길이로 부품마다 자를 크기를 내고, 워커에 짓게 한다(convert/doors.ts). 화면은 doorview.ts, 기억은 doorstore.ts다.
 * 전에는 알판이 홈에 얼마나 드는지와 가로 울거미를 얼마나 길게 잘라야 하는지를 사람이 따로 셈했다.
 *
 * - 홈의 깊이 · 여유 · 장부의 길이는 모형에서 읽거나 사람이 넣는다. 넣지 않은 것은 보지 않았다고 말한다(blinds)
 * - 빠지는지는 알판이 한쪽으로 끝까지 밀렸을 때의 맞은편으로 본다(slide): 여유가 물린 길이보다 크면 빠진다
 * - 통판은 결에 수직인 쪽으로만 움직인다. 결은 알판의 긴 쪽으로 본다(재단과 같은 규칙). 거의 정사각이면 두 쪽을 모두 본다
 * - 컵은 세로 울거미의 안쪽 변에서 홈의 깊이를 뺀 자리까지 남은 살로 본다. 장부가 든 높이에 컵이나 나사가 걸치면 이음에 걸린 것이다
 * - 같은 꼴의 문은 한 줄로 묶는다. 치수를 하나씩 견주고, 반올림한 글로 묶지 않는다
 * - 일의 양: 문의 수의 제곱(묶을 때), 문마다 경첩의 수
 */
import { type Frame, LIP, WALL } from '../convert/frames';
import type { Model } from './checkjob';
import type { Fill, Length } from './doorstore';
import type { Face, N, Wall } from './frontjob';
import type { FacesAsk } from './protocol';

type Framed = NonNullable<Face['frame']>;
export type Lengths = Readonly<Record<Length, N>>;
/** 한 꼴로 볼 차이와, 그리지 않은 것으로 볼 만큼(mm) */
const [SAME, BARE, SQUARE] = [0.06, 0.05, 1.05] as const;
const [X, Y, Z] = [0, 1, 2] as const;

/**
 * 잘못이나 살필 것 하나. bare: 홈을 그리지 않음, buried: 알판이 울거미의 살에 겹쳐 그려짐, apart: 알판이 by만큼 홈에 닿지 않음, fall: 한쪽으로 밀리면 by만큼 모자라 빠짐, slip: 밀리면 물린 길이가 넣은 값보다 by만큼 모자람,
 * short: 사이에 든 울거미가 보이는 길이뿐임, sunk: 장부가 살에 겹쳐 그려짐(구멍이 없음), tight: 알판이 홈의 폭보다 by만큼 두꺼움, swell: 통판의 여유가 by만큼 모자람, glass: 유리의 여유가 by만큼 모자람, through: 컵이 홈을 by만큼 뚫음, cup: 컵과 홈 사이의 살이 by만큼 모자람, joint: 컵이 이음의 장부에 걸림, screw: 나사의 높이가 장부에 걸림, rebate: 뒤가 트인 턱이라 눌러 줄 쫄대가 있어야 함
 */
export type Why = 'bare' | 'buried' | 'apart' | 'fall' | 'slip' | 'short' | 'sunk' | 'tight' | 'swell' | 'glass' | 'through' | 'cup' | 'joint' | 'screw' | 'rebate';
export interface Flaw { why: Why; by: number }
/** 살필 것이지 잘못은 아닌 것 */
export const MILD: ReadonlySet<Why> = new Set<Why>(['bare', 'short', 'rebate']);
/** 한 꼴의 문들 */
export interface Kind {
  key: string;
  faces: Face[];
  /** 문의 폭과 높이, 세로 울거미의 폭(왼쪽 · 오른쪽), 가로 울거미의 높이(아래 · 위) */
  size: [number, number];
  posts: [number, number];
  beams: [number, number];
  /** 사이에 든 두 울거미의 길이(보이는 길이와, 실제로 그린 길이) */
  rail: { seen: number; long: number };
  /** 알판: 가장 큰 것의 폭 · 높이 · 두께 */
  pane: [number, number, number];
  panes: number;
  /** 물린 길이의 가장 작은 것과, 홈의 깊이 · 여유의 가장 작은 것(그리지 않았으면 null) */
  bite: number;
  deep: N;
  room: N;
  /** 가운데 가로대와 살이 있다 */
  inner: boolean;
  flaws: Flaw[];
}
export interface Lost { face: Face }

/** 지나가는 대(posts)와 그 사이에 든 대(beams). 가운데의 것은 뺀다 */
function sidesOf(f: Framed): { posts: Frame['v']; beams: Frame['v']; a: 0 | 2; o: 0 | 2 } {
  const outer = (l: Frame['v']): Frame['v'] => l.filter((m) => !m.inner);
  return f.through === 'v' ? { posts: outer(f.v), beams: outer(f.h), a: X, o: Z } : { posts: outer(f.h), beams: outer(f.v), a: Z, o: X };
}
const wide = (b: { lo: readonly number[]; hi: readonly number[] }, c: 0 | 1 | 2): number => b.hi[c]! - b.lo[c]!;
const least = (l: readonly number[]): number => l.reduce((m, v) => Math.min(m, v), Infinity);

/** 경첩의 컵이 선 세로 울거미의 안쪽 변까지 남은 살(홈의 깊이를 빼기 전)과, 그 대 */
function cupsOf(f: Face, x: Framed): { z: number; r: number; left: number; end: 0 | 1 }[] {
  if (f.hinge === 'up' || f.hinge === 'down') return [];
  const end = f.hinge === 'right' ? 1 : 0;
  const post = end ? x.v.at(-1)! : x.v[0]!;
  return f.hinges.flatMap((h) => (h.cup ? [{ z: h.z, r: h.r, left: end ? h.u - h.r - post.at[0] : post.at[1] - h.u - h.r, end: end as 0 | 1 }] : []));
}
/** 문 하나의 잘못과 살필 것 */
export function flawsOf(f: Face, x: Framed, fill: Fill | undefined, len: Lengths): Flaw[] {
  const out = new Map<Why, number>();
  const see = (why: Why, by = 0): void => { out.set(why, Math.max(out.get(why) ?? -Infinity, by)); };
  for (const p of x.panes) for (const [s, t] of [[p.by[0], p.by[1]], [p.by[2], p.by[3]]] as const) {
    for (const [q, other] of [[s, t], [t, s]] as const) {
      if (q.deep < BARE) { if (q.bite > BARE) see('buried', q.bite); else if (q.bite < 0 - BARE) see('apart', 0 - q.bite); else see('bare'); continue; }
      if (q.bite <= BARE) { see('apart', 0 - q.bite); continue; }
      // 맞은편으로 끝까지 밀렸을 때
      const left = q.bite - (other.room ?? 0);
      if (left <= BARE) see('fall', 0 - left);
      else if (len.hold !== null && left < len.hold - BARE) see('slip', len.hold - left);
      if (q.play !== null && q.play < 0 - BARE) see('tight', 0 - q.play);
      if (q.open) see('rebate');
    }
    if (s.room === null || t.room === null) continue;
    const a = s === p.by[0] ? X : Z;
    const free = s.room + t.room;
    if (fill === 'glass' && len.glass !== null && free < 2 * len.glass - BARE) see('glass', 2 * len.glass - free);
    // 결은 긴 쪽: 그 쪽으로는 움직이지 않는다
    const [w, h] = [wide(p.box, X), wide(p.box, Z)];
    const along = w > SQUARE * h ? X : h > SQUARE * w ? Z : null;
    if (fill === 'solid' && len.swell !== null && along !== a && free < 2 * len.swell - BARE) see('swell', 2 * len.swell - free);
  }
  const { a } = sidesOf(x);
  for (const t of x.tenons) { if (t.long <= BARE) see('short'); else if (t.room === null) see('sunk', t.long); }
  const deepest = (end: 0 | 1): number => { const k = (end ? x.v.at(-1)! : x.v[0]!).k; return x.panes.reduce((m, p) => p.by.reduce((n, q) => (q.m === k ? Math.max(n, q.deep) : n), m), 0); };
  for (const c of cupsOf(f, x)) {
    const left = c.left - deepest(c.end);
    if (left < 0 - BARE) see('through', 0 - left);
    else if (len.cup !== null && left < len.cup - BARE) see('cup', len.cup - left);
    // 세로가 지나가면 가로의 장부가 세로에 들고, 가로가 지나가면 세로의 끝이 컵의 자리다
    if (a !== X) continue;
    for (const m of x.h) {
      const long = x.tenons.reduce((n, t) => (t.k === m.k && t.end === c.end ? Math.max(n, t.long) : n), 0);
      const over = (half: number): number => Math.min(c.z + half, m.at[1]) - Math.max(c.z - half, m.at[0]);
      if (long <= c.left + BARE) continue;
      if (over(c.r) > BARE) see('joint', over(c.r));
      else if (len.screw !== null && over(len.screw) > BARE) see('screw', over(len.screw));
    }
  }
  return [...out].map(([why, by]) => ({ why, by }));
}
/** 벽에 놓인 짠 문들을 꼴마다 묶은 것과, 여러 부품인데 가르지 못한 것 */
export function kindsOf(wall: Wall, fill: Readonly<Record<string, Fill>>, len: Lengths): { kinds: Kind[]; lost: Lost[] } {
  const kinds: (Kind & { like: number[] })[] = [];
  const lost: Lost[] = [];
  for (const f of wall.faces) {
    const x = f.frame;
    if (!x) { if (f.odd === 'frame') lost.push({ face: f }); continue; }
    const { posts, beams, a } = sidesOf(x);
    const [box, by] = [x.at, x.panes.flatMap((p) => [...p.by])];
    const big = x.panes.reduce((m, p) => (wide(p.box, X) * wide(p.box, Z) > wide(m.box, X) * wide(m.box, Z) ? p : m));
    const [p0, p1] = posts.map((m) => m.at) as [[number, number], [number, number]];
    const rail = { seen: p1[0] - p0[1], long: wide(box[beams[0]!.k]!, a) };
    const drawn = by.filter((q) => q.deep >= BARE);
    const own: Kind = {
      key: f.key, faces: [f], size: [f.at[1] - f.at[0], f.at[3] - f.at[2]], rail,
      posts: [x.v[0]!, x.v.at(-1)!].map((m) => m.at[1] - m.at[0]) as [number, number], beams: [x.h[0]!, x.h.at(-1)!].map((m) => m.at[1] - m.at[0]) as [number, number],
      pane: [wide(big.box, X), wide(big.box, Z), wide(big.box, Y)], panes: x.panes.length, bite: least(by.map((q) => q.bite)),
      deep: drawn.length ? least(drawn.map((q) => q.deep)) : null, room: drawn.length ? least(drawn.map((q) => q.room ?? 0)) : null,
      inner: [...x.v, ...x.h].some((m) => m.inner), flaws: flawsOf(f, x, fill[f.key], len),
    };
    // 왼쪽으로 여는 것과 오른쪽으로 여는 것은 좌우가 뒤집힌 한 꼴이다
    const mirror = posts.length === 2 && a === X && own.posts[0] > own.posts[1] ? [own.posts[1], own.posts[0]] : own.posts;
    const like = [...own.size, ...mirror, ...own.beams, ...own.pane, own.panes, rail.long, own.bite, own.deep ?? -1, own.room ?? -1, ...x.v.concat(x.h).filter((m) => m.inner).map((m) => m.at[1] - m.at[0])];
    const had = kinds.find((k) => k.like.length === like.length && k.like.every((v, n) => Math.abs(v - like[n]!) <= SAME) && fill[k.key] === fill[f.key]);
    if (!had) { kinds.push({ ...own, like }); continue; }
    had.faces.push(f);
    for (const q of own.flaws) { const same = had.flaws.find((y) => y.why === q.why); if (same) same.by = Math.max(same.by, q.by); else had.flaws.push(q); }
  }
  return { kinds: kinds.map(({ like: _, ...k }) => (void _, k)), lost };
}
/** 넣지 않아 보지 않은 것. fill: 칸에 든 것을 고르지 않음 */
export function blindsOf(kinds: readonly Kind[], fill: Readonly<Record<string, Fill>>, len: Lengths): ('fill' | 'hold' | 'swell' | 'glass' | 'cup' | 'screw')[] {
  const drawn = kinds.filter((k) => k.deep !== null);
  const cups = kinds.some((k) => k.faces.some((f) => f.hinges.some((h) => h.cup)));
  return [
    ...(drawn.some((k) => !fill[k.key]) ? ['fill' as const] : []), ...(drawn.length && len.hold === null ? ['hold' as const] : []),
    ...(drawn.some((k) => fill[k.key] === 'solid') && len.swell === null ? ['swell' as const] : []), ...(drawn.some((k) => fill[k.key] === 'glass') && len.glass === null ? ['glass' as const] : []),
    ...(cups && len.cup === null ? ['cup' as const] : []), ...(cups && len.screw === null ? ['screw' as const] : []),
  ];
}

// ───────────────────────── 홈과 장부 넣기 ─────────────────────────

/** 부품 하나의 처음 길이와 자를 길이 */
export interface Cut { i: number; role: 'post' | 'beam' | 'pane'; n: number; was: [number, number, number]; now: [number, number, number] }
/** 지을 수 없는 까닭. room: 여유가 홈의 깊이보다 작지 않음, deep: 홈이 울거미의 폭에 견줘 깊음(by만큼), lip: 홈의 앞뒤 살이 얇음, ten: 장부가 길어 울거미를 뚫음, shy: 어깨가 커서 장부가 남지 않음, cup: 컵이 새 홈에 걸림 */
export interface Stop { why: 'room' | 'deep' | 'lip' | 'ten' | 'shy' | 'cup'; by: number }
/** kind마다: bare면 홈을 넣을 수 있는 문이다. 넣을 수 없는 꼴이면 까닭(not) */
export interface Plan { kind: Kind; not: 'inner' | 'drawn' | null; on: boolean; cuts: Cut[]; stops: Stop[] }
export function planDoors(kinds: readonly Kind[], len: Lengths, skip: ReadonlySet<string>): { plans: Plan[]; /** 넣어야 하는 칸 */ need: ('deep' | 'room')[] } {
  const need = (['deep', 'room'] as const).filter((k) => len[k] === null);
  const plans = kinds.map((kind): Plan => {
    const f = kind.faces[0]!;
    const x = f.frame!;
    const not = kind.inner ? 'inner' : kind.deep !== null || x.tenons.some((t) => t.room !== null) ? 'drawn' : null;
    const on = !not && !skip.has(kind.key);
    if (!on || need.length) return { kind, not, on, cuts: [], stops: [] };
    const [deep, room, play, ten, shy] = [len.deep!, len.room!, len.play ?? 0, Math.max(len.deep!, len.ten ?? 0), len.shy ?? 0];
    const { posts, beams, a, o } = sidesOf(x);
    const box = (k: number): { lo: readonly number[]; hi: readonly number[] } => x.at[k]!;
    const stops: Stop[] = [];
    const stop = (why: Stop['why'], by: number): void => { if (by > 1e-6) stops.push({ why, by }); };
    if (room >= deep) stops.push({ why: 'room', by: room - deep });
    const narrow = least([...posts, ...beams].map((m) => m.at[1] - m.at[0]));
    stop('deep', deep + WALL - narrow);
    if (ten > deep) { stop('ten', ten + WALL - least(posts.map((m) => m.at[1] - m.at[0]))); stop('shy', shy + deep + WALL - least(beams.map((m) => m.at[1] - m.at[0]))); }
    const pane = x.panes[0]!;
    const y = [pane.box.lo[Y] - play / 2, pane.box.hi[Y] + play / 2] as const;
    stop('lip', LIP - least([...posts, ...beams].map((m) => Math.min(y[0] - box(m.k).lo[Y]!, box(m.k).hi[Y]! - y[1]))));
    // 컵의 바닥은 문의 뒷면에서 판 것이라 홈과 높이가 겹친다
    stop('cup', 0 - least(kind.faces.flatMap((q) => cupsOf(q, q.frame!).map((c) => c.left - deep))));
    const dims = (k: number): [number, number, number] => [0, 1, 2].map((c) => wide(box(k), c as 0 | 1 | 2)) as [number, number, number];
    const cut = (k: number, role: Cut['role'], to: (d: [number, number, number]) => void): Cut => { const was = dims(k); const now: [number, number, number] = [...was]; to(now); return { i: x.own[k]!, role, n: 1, was, now }; };
    const seen = posts[1]!.at[0] - posts[0]!.at[1];
    const tall = beams[1]!.at[0] - beams[0]!.at[1];
    const cuts = [...posts.map((m) => cut(m.k, 'post', () => undefined)), ...beams.map((m) => cut(m.k, 'beam', (d) => { d[a] = seen + 2 * ten; })), ...x.panes.map((p) => cut(p.k, 'pane', (d) => { d[a] = seen + 2 * (deep - room); d[o] = tall + 2 * (deep - room); }))];
    return { kind, not, on, cuts, stops };
  });
  return { plans, need };
}
/** 워커에 맡길 것 */
export function doorsAsk(model: Model, wall: Wall, plans: readonly Plan[], len: Lengths): FacesAsk {
  const units = model.units.filter((u) => wall.units.includes(u.unit?.no ?? 0));
  const irons = new Set(units.flatMap((u) => u.ask.hard));
  return {
    right: [wall.right[0], wall.right[1]], front: [wall.front[0], wall.front[1]], faces: [],
    own: [...new Set(units.flatMap((u) => u.ask.own.filter((k) => !irons.has(k)).flatMap((k) => model.aparts[k]!)))], irons: [...irons].map((k) => [...model.aparts[k]!]),
    make: plans.filter((p) => p.on && !p.stops.length).flatMap((p) => p.kind.faces.map((f): NonNullable<FacesAsk['make']>[number] => {
      const x = f.frame!;
      const { posts, beams } = sidesOf(x);
      const of = (l: readonly { k: number }[]): number[] => l.map((m) => x.own[m.k]!);
      return { way: x.through, posts: of(posts), beams: of(beams), panes: of(x.panes), deep: len.deep!, play: len.play ?? 0, room: len.room!, ten: len.ten ?? 0, shy: len.shy ?? 0 };
    })),
  };
}
