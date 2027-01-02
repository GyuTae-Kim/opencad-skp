/**
 * 636차: 앞판의 줄과 틈을 옆 장과 맞추는 셈(순수 셈, DOM 없음) — 벽마다 문과 서랍 앞판, 덮는 판을 앞에서 본 네모로 읽어 가로 줄과 세로 줄, 틈을 찾고, 맞출 줄과 틈을 고르면 앞판마다 네 변이 옮겨 갈 만큼과 함께 갈 경첩 · 서랍을 낸다. 화면은 frontview.ts, 기억은 frontstore.ts, 짓는 것은 워커의 convert/fronts.ts다. 문과 서랍을 알아보는 것은 만들기 전 점검의 것(checkjob.ts modelOf)이다.
 * 전에는 나뉨이 다른 장끼리 줄이 어긋난 것과 2와 4로 섞인 틈을 달고 나서야 알았다.
 *
 * - 줄: 앞판의 윗변끼리, 아랫변끼리, 왼쪽 변끼리, 오른쪽 변끼리 견준다. 맞출 장을 고르면 그 장의 변이 줄이고, 고르지 않으면 가장 길게 이어진 자리가 줄이다. 그 줄에서 사람이 넣은 만큼(limit) 안에 있는 변은 「맞추려다 어긋난 것」(near), 더 떨어진 줄은 「일부러 다른 것」(apart)이다. 줄에서의 거리로만 묶는다: 1 mm씩 다른 것을 차례로 이어 3 mm 다른 것까지 한 줄로 보지 않는다
 * - 틈을 사이에 둔 변들은 함께 간다: 맞출 데에도 같은 틈이 있으면 저마다 그 두 변으로, 한 변만 가까우면 그 변이 줄로 가고 맞은편 변은 지금 틈을 지킨다. 저마다 가장 가까운 줄로 보내면 틈이 사라진다
 * - 일부러 다른 줄은 저절로 맞추지 않는다. 사람이 하나씩 고르면 옆 장의 가장 가까운 줄에 맞춘다. 맞추지 않기로 한 변은 틈도 그대로다
 * - 틈: 나란한 두 앞판 사이. 틈을 넣으면 줄마다 두 변의 가운데를 지키고 양쪽을 같은 만큼 옮긴다
 * - 경첩: 컵은 옆으로는 옮기지 않는다(경첩의 꼴이 옆판에서 컵까지의 거리를 정한다). 위아래로는 문 끝에서의 거리를 지키고 옆판의 받침과 함께 간다. 서랍의 통과 레일은 앞판의 아랫변과 함께 간다. 「그대로 두고 앞판만 다시 켠다」(hold)면 둘 다 그 자리다
 * - 안 되면 까닭과 모자란 길이를 준다(fails): 덮는 폭이 모자람, 컵이 문 끝에 가까움, 통이 앞판 밖으로 나감, 여러 부품으로 짠 앞판. 덮는 폭과 컵의 거리의 한계를 넣지 않았으면 견주지 않았다고 말한다(blinds)
 * - 레일을 철물로 세지 않은 파일이 흔하다: 통과 옆판 사이에 통째로 든 것도 레일로 보고 함께 옮긴다
 * - 637차: 울거미로 짠 문과 서랍 앞판도 맞춘다: 세로 · 가로 울거미의 폭은 그대로이고 알판과 유리는 홈에 물린 만큼을 지킨다. 가운데 가로대와 살은 칸의 몫대로 나누거나 한쪽에서의 거리를 지킨다(사람이 고름). 가르지 못하면 까닭을 말한다(convert/frames.ts). 컵은 옆으로 옮기지 않으므로, 울거미가 좁혀 와 컵이 홈에 가까워지면 그렇다고 한다(slot)
 * - 걸레받이와 좁은 필러, 미는 문과 접는 문은 줄에 넣지 않는다. 앞면이 나온 깊이가 다른 이웃은 말만 한다(steps)
 * - 달 때 경첩으로 맞추는 몫은 모른다: 모형의 치수로만 견준다
 * - 일의 양: 앞판의 수의 제곱, 앞판마다 그 가구의 부품의 수
 */
import { type Cup, cupsIn, type Hinge, type Leaf, Sight } from '../convert/clash';
import { type Frame, frameOf, type Middle, movesOf, type Odd, spread } from '../convert/frames';
import type { V3 } from '../convert/remesh';
import type { Model } from './checkjob';
import type { FacesAsk } from './protocol';
import { splitFront } from './railjob';

export type N = number | null;
/** 왼쪽, 오른쪽, 아래, 위(벽의 틀, mm) */
export type Four = [number, number, number, number];
export interface Hung { u: number; z: number; r: number; cup: boolean; irons: number[][] }
/** 앞판 하나. i: 부품(apartsOf의 차례) */
export interface Face {
  key: string;
  no: number;
  kind: 'door' | 'drawer' | 'fixed';
  i: number;
  at: Four;
  /** 앞면과 뒷면(앞이 작다) */
  deep: [number, number];
  hinge: Hinge | null;
  hinges: Hung[];
  /** 앞판에 단 손잡이들 */
  grips: number[][];
  box?: { own: number[]; rails: number[][]; at: Four; /** 서랍으로 읽지 못한 통: 자리만 안다 */ lost?: true };
  /** 크기를 바꿀 수 없는 까닭: 여러 부품으로 짠 것, 통의 앞을 겸하는 것 */
  odd?: 'frame' | 'nose';
  /** 639차: 앞판이 따로 없는 서랍(통의 앞을 겸함)의 통과 레일 */
  tray?: { own: number[]; rails: number[][]; at: Four };
  /** 637차: 여러 부품으로 짠 앞판인데 울거미를 가르지 못한 까닭 */
  why?: Odd;
  /** 637차: 울거미로 짠 앞판. own: 부품(apartsOf의 차례), at: 저마다의 네모(frame의 번호와 같은 차례) */
  frame?: Frame & { own: number[]; at: { lo: V3; hi: V3 }[] };
  /** 변마다 뒤에서 덮고 있는 몸통의 판의 두 끝 */
  over: [Span, Span, Span, Span];
}
type Span = [number, number] | null;
export interface Wall { right: V3; front: V3; faces: Face[]; units: number[] }
const [X, Y, Z] = [0, 1, 2] as const;
/** 앞판으로 볼 가장 두꺼운 것 · 덮는 판으로 볼 가장 좁은 폭과 높이 · 한 벽으로 볼 앞면의 깊이의 차이와 옆으로 벌어진 거리 · 이웃으로 볼 틈 · 통의 옆에서 레일까지 · 레일로 볼 가장 짧은 것 · 앞판이 없는 통에서 레일이 위아래로 나갈 만큼(mm) */
const [THICK, BROAD, TALL, LAYER, FAR, JOINT, SIDE, RUN, LOW] = [60, 200, 60, 450, 1500, 12, 45, 150, 20];
/** 같은 자리로 볼 차이, 일부러 다른 줄을 맞출 수 있는 가장 먼 거리, 앞면의 깊이가 다른 것으로 볼 차이, 남아야 할 가장 좁은 앞판 */
export const [SAME, REACH, STEP, SLIM] = [0.05, 100, 0.5, 40];
/** 일부러 다른 줄을 견줄 장까지 옆으로 가장 먼 거리: 서랍장 사이에 문 하나짜리 장이 끼어도 본다(mm) */
const AWAY = 1000;
const EPS = 0.005;
/** 짠 앞판에 남아야 할 가장 좁은 칸(mm) */
const CELL = 20;
const wide = (s: { lo: V3; hi: V3 }, c: 0 | 1 | 2): number => s.hi[c] - s.lo[c];
/** 옆으로 여는 문인가 */
const sides = (x: Pick<Face, 'hinge'>): boolean => x.hinge !== 'up' && x.hinge !== 'down';
const shared = (a0: number, a1: number, b0: number, b1: number): number => Math.min(a1, b1) - Math.max(a0, b0);
const dot = (a: readonly number[], b: readonly number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** 벽마다의 앞판. 모형은 서랍의 큰 앞판을 그 서랍의 것으로 옮긴 것이다(checkjob.ts settled) */
export function* wallsOf(model: Model, keyOf: (i: number) => string): Generator<void, Wall[]> {
  const { solids, aparts } = model;
  const walls: (Wall & { sight: Sight; lie: { v: number; u: [number, number] }[] })[] = [];
  for (const unit of model.units) {
    const { fronts } = unit;
    if (!fronts.leaves.length && !fronts.drawers.length) continue;
    const { right, front } = unit.ask;
    const fits = (w: (typeof walls)[number]): { v: number; u: [number, number] } | null => {
      if (dot(w.front, front) < 0.99996) return null;
      const l = [...fronts.leaves, ...fronts.drawers].flatMap((x) => x.own).map((k) => w.sight.of(k));
      return { v: l.reduce((m, s) => Math.min(m, s.lo[Y]), Infinity), u: [l.reduce((m, s) => Math.min(m, s.lo[X]), Infinity), l.reduce((m, s) => Math.max(m, s.hi[X]), -Infinity)] };
    };
    const near = walls.filter((w) => { const me = fits(w); return me && w.lie.some((x) => Math.abs(x.v - me.v) <= LAYER && shared(x.u[0], x.u[1], me.u[0], me.u[1]) > -FAR); });
    let [wall] = near;
    if (!wall) walls.push((wall = { right, front, faces: [], units: [], sight: new Sight([right, front.map((v) => 0 - v) as V3, [0, 0, 1]], solids, []), lie: [] }));
    for (const w of near.slice(1)) {
      // 두 벽을 이은 장이다: 같은 틀로 다시 읽는다
      wall.units = wall.units.concat(w.units);
      wall.lie = wall.lie.concat(w.lie);
      for (const no of w.units) yield* add(wall, model.units.find((u) => (u.unit?.no ?? 0) === no)!);
      walls.splice(walls.indexOf(w), 1);
    }
    wall.units.push(unit.unit?.no ?? 0);
    wall.lie.push(fits(wall)!);
    yield* add(wall, unit);
  }
  return walls.map(({ right, front, faces, units }) => ({ right, front, units, faces: faces.sort((a, b) => a.at[0] - b.at[0] || a.at[2] - b.at[2]) }));

  function* add(wall: (typeof walls)[number], unit: Model['units'][number]): Generator<void, void> {
    const { sight } = wall;
    const S = sight.of.bind(sight);
    const { fronts } = unit;
    const no = unit.unit?.no ?? 0;
    const parts = (l: readonly number[]): number[] => l.flatMap((k) => aparts[k]!);
    const at = (k: number): Four => { const s = S(k); return [s.lo[X], s.hi[X], s.lo[Z], s.hi[Z]]; };
    const moving = new Set([...fronts.leaves, ...fronts.drawers].flatMap((x) => [...x.own, ...x.along]));
    const still = unit.ask.own.filter((k) => !moving.has(k));
    const body = still.filter((k) => solids[k]!.board);
    /** 그 앞판의 바로 뒤에서 변을 덮고 있는 판 */
    const overOf = ([u0, u1, z0, z1]: Four, back: number): Face['over'] => {
      const pick = (c: 0 | 2, edge: number, lo: number, hi: number, end: 0 | 1): Span => {
        const o = c === X ? Z : X;
        const l = body.map(S).filter((s) => wide(s, c) <= THICK && s.lo[Y] > back - 1 && s.lo[Y] < back + 6 && shared(s.lo[o], s.hi[o], lo, hi) > 0.5 * (hi - lo) && (end ? edge > s.lo[c] + SAME && edge < s.hi[c] + THICK : edge < s.hi[c] - SAME && edge > s.lo[c] - THICK));
        const best = l.sort((p, q) => (end ? q.lo[c] - p.lo[c] : p.hi[c] - q.hi[c]))[0];
        return best ? [best.lo[c], best.hi[c]] : null;
      };
      return [pick(X, u0, z0, z1, 0), pick(X, u1, z0, z1, 1), pick(Z, z0, u0, u1, 0), pick(Z, z1, u0, u1, 1)];
    };
    /** 서랍으로 읽지 못했지만 앞판의 뒤에 통처럼 선 두 옆널: 몸통에 닿게 그린 서랍은 점검이 몸통으로 본다 */
    const trayOf = ([u0, u1, z0, z1]: Four, back: number): Face['box'] => {
      const l = still.map(S).filter((s) => wide(s, X) <= 30 && wide(s, Y) >= RUN && wide(s, Z) >= 40 && s.lo[Y] > back - 1 && s.lo[Y] < back + 40 && s.lo[X] > u0 + 15 && s.hi[X] < u1 - 15 && s.lo[Z] > z0 - 1 && s.hi[Z] < z1 + 1);
      if (l.length < 2) return undefined;
      return { own: [], rails: [], lost: true, at: [l.reduce((m, s) => Math.min(m, s.lo[X]), Infinity), l.reduce((m, s) => Math.max(m, s.hi[X]), -Infinity), l.reduce((m, s) => Math.min(m, s.lo[Z]), Infinity), l.reduce((m, s) => Math.max(m, s.hi[Z]), -Infinity)] };
    };
    const face = (own: readonly number[], kind: Face['kind'], more: Partial<Face>): Face => {
      const k = own[0]!;
      const l = own.map(S);
      const box: Four = [l.reduce((m, s) => Math.min(m, s.lo[X]), Infinity), l.reduce((m, s) => Math.max(m, s.hi[X]), -Infinity), l.reduce((m, s) => Math.min(m, s.lo[Z]), Infinity), l.reduce((m, s) => Math.max(m, s.hi[Z]), -Infinity)];
      const deep: [number, number] = [l.reduce((m, s) => Math.min(m, s.lo[Y]), Infinity), l.reduce((m, s) => Math.max(m, s.hi[Y]), -Infinity)];
      const i = aparts[k]![0]!;
      const hit: Face = { key: keyOf(i), no, kind, i, at: box, deep, hinge: null, hinges: [], grips: [], over: overOf(box, deep[1]), ...more };
      const tray = kind === 'fixed' ? trayOf(box, deep[1]) : undefined;
      if (tray) hit.box = tray;
      wall.faces.push(hit);
      return hit;
    };
    /** 앞판을 거의 다 덮는 몰딩이나 거울이 딸렸으면 함께 줄일 수 없다 */
    const large = (k: number, [u0, u1, z0, z1]: Four): boolean => !solids[k]!.hard && (wide(S(k), X) > 0.6 * (u1 - u0) && wide(S(k), Z) > 0.3 * (z1 - z0) || wide(S(k), Z) > 0.6 * (z1 - z0) && wide(S(k), X) > 0.3 * (u1 - u0));
    /** 서로 닿은 것끼리 한 손잡이 */
    const grips = (l: readonly number[]): number[][] => {
      const sets: number[][] = [];
      for (const k of l) { const hits = sets.filter((s) => s.some((q) => [0, 1, 2].every((c) => S(q).lo[c]! <= S(k).hi[c]! + 1 && S(q).hi[c]! >= S(k).lo[c]! - 1))); const all = [k, ...hits.flat()]; for (const s of hits) sets.splice(sets.indexOf(s), 1); sets.push(all); }
      return sets.map(parts);
    };
    /** 철물로 세지 않은 레일: 통과 그 옆의 세운 판 사이에 통째로 든 것. 두고 통만 옮기면 서랍이 레일에서 벗어난다 */
    const runners = ([u0, u1]: Four, [, , z0, z1]: Four, own: readonly number[], had: readonly number[]): number[][] => {
      const deep = own.map(S);
      const [y0, y1] = [deep.reduce((m, s) => Math.min(m, s.lo[Y]), Infinity), deep.reduce((m, s) => Math.max(m, s.hi[Y]), -Infinity)];
      return [...still, ...unit.ask.hard].flatMap((k) => {
        if (had.includes(k)) return [];
        const s = S(k);
        const way = s.hi[X] <= u0 + 1 && u0 - s.lo[X] <= SIDE ? -1 : s.lo[X] >= u1 - 1 && s.hi[X] - u1 <= SIDE ? 1 : 0;
        if (!way || wide(s, Y) < RUN || wide(s, Y) < wide(s, Z) || s.lo[Z] < z0 - 1 || s.hi[Z] > z1 + 1 || shared(s.lo[Y], s.hi[Y], y0, y1) < 0.5 * wide(s, Y)) return [];
        // 그 바깥에 세운 판이 있어야 사이에 든 것이다: 옆판 자신은 아니다
        return body.some((q) => { const p = S(q); return q !== k && wide(p, X) < 0.5 * wide(p, Y) && (way < 0 ? Math.abs(p.hi[X] - s.lo[X]) <= 2 : Math.abs(p.lo[X] - s.hi[X]) <= 2) && shared(p.lo[Y], p.hi[Y], s.lo[Y], s.hi[Y]) > 0 && p.lo[Z] <= s.lo[Z] && p.hi[Z] >= s.hi[Z]; }) ? [parts([k])] : [];
      });
    };
    /** 여러 부품으로 짠 앞판이면 울거미와 알판으로 가른다 */
    const woven = (first: readonly number[], along: readonly number[]): Pick<Face, 'odd' | 'why' | 'frame'> & { own: readonly number[] } => {
      if (first.length === 1 && solids[first[0]!]!.board) return { own: first };
      // 뒤가 트인 턱에 놓은 유리와 쫄대는 한쪽으로만 닿아, 문에 딸린 것으로 읽힌다: 문의 두께와 네모 안에 든 판이면 문의 것이다
      const [lo, hi] = [0, 1, 2].map((c) => first.map(S).reduce(([p, q], s) => [Math.min(p, s.lo[c]!), Math.max(q, s.hi[c]!)], [Infinity, -Infinity])).reduce<[number[], number[]]>(([p, q], [a, b]) => [[...p, a!], [...q, b!]], [[], []]);
      const own = [...first, ...along.filter((k) => solids[k]!.board && [0, 1, 2].every((c) => S(k).lo[c]! > lo[c]! - 0.5 && S(k).hi[c]! < hi[c]! + 0.5))];
      if (own.some((k) => !solids[k]!.board || aparts[k]!.length !== 1)) return { own, odd: 'frame' };
      const got = frameOf(own.map(S));
      return typeof got === 'string' ? { own, odd: 'frame', why: got } : { own, frame: { ...got, own: own.map((k) => aparts[k]![0]!), at: own.map((k) => ({ lo: S(k).lo, hi: S(k).hi })) } };
    };
    const folded = new Set(fronts.joints.flatMap((j) => [j.a, j.b]));
    for (const x of fronts.leaves) {
      if (x.still) continue;
      const main = x.own[0]!;
      const { own: all, ...made } = woven(x.own, x.along);
      const along = x.along.filter((k) => !all.includes(k));
      const cups = made.odd ? [] : (made.frame ? made.frame.v.concat(made.frame.h).map((m) => all[m.k]!) : [main]).flatMap((k) => cupsIn(S(k)));
      const odd = !!made.odd || folded.has(x) || along.some((k) => large(k, at(main)));
      // 경첩도 컵도 없으면 문인지 몸통에 붙인 판(개수대 앞의 덮는 판)인지 모형으로 알 수 없다
      face(all, x.read || cups.length || x.irons.length ? 'door' : 'fixed', { hinge: x.read, hinges: hungOf(x, cups, S, parts), grips: grips(along), ...made, ...(odd ? { odd: 'frame' as const, frame: undefined } : {}) });
      yield;
    }
    for (const d of fronts.drawers) {
      const { front, box } = splitFront(sight, d.own);
      if (!front.length) {
        const first = d.own.filter((k) => solids[k]!.board).sort((p, q) => S(p).lo[Y] - S(q).lo[Y])[0];
        if (first === undefined) continue;
        const l = box.map(S);
        const at4: Four = [l.reduce((m, s) => Math.min(m, s.lo[X]), Infinity), l.reduce((m, s) => Math.max(m, s.hi[X]), -Infinity), l.reduce((m, s) => Math.min(m, s.lo[Z]), Infinity), l.reduce((m, s) => Math.max(m, s.hi[Z]), -Infinity)];
        // 밑에 다는 레일은 통보다 낮다
        face([first], 'drawer', { odd: 'nose', tray: { own: parts([...box, ...d.along]), rails: [...d.rails.map((k) => parts([k])), ...runners(at4, [at4[0], at4[1], at4[2] - LOW, at4[3] + LOW], box, d.rails)], at: at4 } });
        continue;
      }
      const main = at(front[0]!);
      const mine = d.along.filter((k) => S(k).hi[Y] <= S(front[0]!).hi[Y] + 1 || (S(k).lo[Y] <= S(front[0]!).hi[Y] + 1 && wide(S(k), X) < 0.9 * (main[1] - main[0]) && solids[k]!.hard));
      const rest = [...box, ...d.along.filter((k) => !mine.includes(k))];
      const b = box.map(S);
      const around: Four = [b.reduce((m, s) => Math.min(m, s.lo[X]), Infinity), b.reduce((m, s) => Math.max(m, s.hi[X]), -Infinity), b.reduce((m, s) => Math.min(m, s.lo[Z]), Infinity), b.reduce((m, s) => Math.max(m, s.hi[Z]), -Infinity)];
      const { own: all, ...made } = woven(front, mine);
      face(all, 'drawer', {
        grips: grips(mine.filter((k) => !all.includes(k))), box: { own: parts(rest), rails: [...d.rails.map((k) => parts([k])), ...runners(around, main, box, d.rails)], at: around },
        ...made, ...(d.along.some((k) => !all.includes(k) && large(k, main)) ? { odd: 'frame' as const, frame: undefined } : {}),
      });
      yield;
    }
    // 덮는 판: 문이나 서랍 앞판과 앞면이 나란한, 몸통에 붙은 넓은 판. 걸레받이는 문의 아래에 있는 낮은 판이다
    const made = wall.faces.filter((f) => f.no === no);
    const least = made.reduce((m, f) => Math.min(m, f.at[2]), Infinity);
    for (const k of body) {
      const s = S(k);
      if (wide(s, Y) > THICK || wide(s, X) < BROAD || wide(s, Z) < TALL || !made.some((f) => Math.abs(f.deep[0] - s.lo[Y]) <= 5)) continue;
      if (s.hi[Z] <= least + 5 && wide(s, Z) <= 200) continue;
      if (made.some((f) => shared(f.at[0], f.at[1], s.lo[X], s.hi[X]) > 1 && shared(f.at[2], f.at[3], s.lo[Z], s.hi[Z]) > 1)) continue;
      // 몸통에 닿게 그려 문으로 보지 않은 판이라도 컵이 있으면 문이다: 컵만 손잡이처럼 옮기면 받침과 어긋난다
      const cups = cupsIn(s);
      const side: Hinge | null = !cups.length ? null : cups.reduce((m, c) => m + c.x, 0) / cups.length < (s.lo[X] + s.hi[X]) / 2 ? 'left' : 'right';
      face([k], cups.length ? 'door' : 'fixed', cups.length ? { hinge: side, hinges: cups.map((c): Hung => ({ u: c.x, z: c.z, r: c.r, cup: true, irons: [] })) } : {});
    }
  }
}
/** 문의 경첩마다: 컵과, 그 둘레의 경첩. 컵이 없으면 가까이 모인 경첩끼리 */
function hungOf(x: Leaf, cups: readonly Cup[], S: Sight['of'], parts: (l: readonly number[]) => number[]): Hung[] {
  const c = x.read === 'up' || x.read === 'down' ? X : Z;
  const out = cups.map((q): Hung & { at: number } => ({ u: q.x, z: q.z, r: q.r, cup: true, irons: [], at: c === X ? q.x : q.z }));
  for (const k of x.irons) {
    const s = S(k);
    const [lo, hi] = [s.lo[c], s.hi[c]];
    let host = out.filter((h) => h.at > lo - 40 && h.at < hi + 40).sort((p, q) => Math.abs(p.at - (lo + hi) / 2) - Math.abs(q.at - (lo + hi) / 2))[0];
    if (!host) out.push((host = { u: (s.lo[X] + s.hi[X]) / 2, z: (s.lo[Z] + s.hi[Z]) / 2, r: 0, cup: false, irons: [], at: (lo + hi) / 2 }));
    host.irons.push(parts([k]));
  }
  return out.map(({ at: _, ...h }): Hung => (void _, h));
}

// ───────────────────────── 줄과 틈 ─────────────────────────

/** 변 하나. end: 0 왼쪽이나 아래, 1 오른쪽이나 위. axis: 0 세로 줄, 1 가로 줄 */
interface Edge { f: number; axis: 0 | 1; end: 0 | 1; at: number; len: number; line: Line; /** 그 변의 틈과 같은 크기의 틈이 이 벽에 몇 군데인가(틈이 없으면 0) */ usual: number }
export interface Line { axis: 0 | 1; end: 0 | 1; at: number; edges: Edge[]; /** 고른 장의 줄 */ lead: boolean }
/** 나란한 두 앞판 사이. a가 왼쪽이나 아래 */
export interface Joint { a: number; b: number; axis: 0 | 1; gap: number; len: number }
export interface Want {
  /** 맞출 장. null이면 가장 길게 이어진 줄 */
  ref: N;
  gap: N;
  limit: number;
  /** 가로 줄과 세로 줄을 맞추나 */
  rows: boolean;
  cols: boolean;
  /** 경첩과 레일은 그대로 두고 앞판만 */
  hold: boolean;
  /** 637차: 짠 앞판의 가운데 가로대와 살이 따라갈 것. 없으면 칸의 몫대로 */
  middle?: Middle;
  /** 덮는 폭과, 컵의 가장자리에서 문 끝까지의 가장 작은 값 */
  lap: N;
  cup: N;
  /** 사람이 고른 것: 맞추지 않을 어긋난 변(Near.keys)과 맞출 일부러 다른 변(Apart.keys). 변마다 적어, 한계를 고쳐 묶음이 달라져도 남는다 */
  turn: ReadonlySet<string>;
}
/** 줄에서 조금 어긋난 변들(한 장에서 이어진 것끼리). off: 줄에서 가장 작게와 크게 벗어난 만큼(+ 오른쪽 · 위) */
export interface Near { keys: string[]; axis: 0 | 1; no: number; faces: number[]; off: [number, number]; on: boolean }
/** 일부러 다른 가로 줄. to: 옆 장의 가장 가까운 줄 */
export interface Apart { keys: string[]; at: number; to: number; faces: number[]; on: boolean }
export interface Move { f: number; by: Four; /** 경첩마다 올라갈 만큼 */ ups: number[]; /** 통과 레일이 올라갈 만큼 */ lift: number }
/** slot(637차): 울거미가 좁혀 와 컵이 홈에 by만큼 모자라게 가까워짐, cell: 짠 앞판의 칸이 by만큼 모자라게 좁아짐 */
export interface Fail { why: 'frame' | 'nose' | 'tray' | 'thin' | 'gap' | 'lap' | 'cup' | 'box' | 'slot' | 'cell'; f: number; by: number; g?: number; /** 통: 경첩과 레일을 두거나 옮기는 쪽을 바꾸면 안에 든다 */ swap?: true }
export interface FacePlan {
  joints: Joint[];
  /** 틈의 크기마다 몇 군데 */
  gaps: { gap: number; n: number }[];
  /** 맞춘 뒤의 것 */
  after: { gap: number; n: number }[];
  near: Near[];
  apart: Apart[];
  moves: Move[];
  fails: Fail[];
  /** 앞면이 나온 깊이가 다른 이웃 */
  steps: { a: number; b: number; by: number }[];
  /** 넣지 않아 견주지 않은 것 */
  blinds: ('lap' | 'cup')[];
}
export function jointsOf({ faces }: Pick<Wall, 'faces'>): Joint[] {
  const out: Joint[] = [];
  faces.forEach((p, a) => faces.forEach((q, b) => {
    if (a === b || Math.abs(p.deep[0] - q.deep[0]) > 30) return;
    for (const axis of [0, 1] as const) {
      const [c, o] = [2 * axis, 2 - 2 * axis];
      const gap = q.at[c]! - p.at[c + 1]!;
      const len = shared(p.at[o]!, p.at[o + 1]!, q.at[o]!, q.at[o + 1]!);
      if (gap > -1 && gap <= JOINT && len > 0.5 * Math.min(p.at[o + 1]! - p.at[o]!, q.at[o + 1]! - q.at[o]!)) out.push({ a, b, axis, gap, len });
    }
  }));
  return out;
}
/** 크기가 같은 틈끼리. 반올림하지 않고 차례로 늘어놓아 묶음의 첫 것과 견준다 */
function gapsIn(l: readonly number[]): FacePlan['gaps'] {
  const out: { gap: number; n: number }[] = [];
  for (const v of [...l].sort((a, b) => a - b)) { const last = out.at(-1); if (last && v - last.gap <= 2 * SAME) last.n++; else out.push({ gap: v, n: 1 }); }
  return out;
}
/** 틈으로 이어진 변들(한 변뿐이면 그것만). row: 함께 묶인 줄의 번호. 고른 장의 것이면 −1 */
interface Bundle { edges: Edge[]; row: number }
/** 맞출 데: 틈의 두 변(pair)이나, 변 하나(line) */
type Goal = { pair: [low: Line, high: Line] } | { line: Line; from: number };
const far1 = (e: Edge, x: Line): number => Math.abs(e.at - x.at);
/** 한 축의 줄들 */
class Ruled {
  readonly lines: Line[] = [];
  readonly pairs: [low: Line, high: Line][] = [];
  constructor(private readonly axis: 0 | 1) {}
  /** 그 자리의 줄. 없으면 짓는다 */
  at(end: 0 | 1, at: number, lead = false): Line {
    let x = this.lines.find((q) => q.end === end && Math.abs(q.at - at) <= SAME);
    if (!x) this.lines.push((x = { axis: this.axis, end, at, edges: [], lead }));
    return x;
  }
  put(e: Edge, x: Line): void {
    if (e.line) e.line.edges = e.line.edges.filter((q) => q !== e);
    e.line = x;
    x.edges.push(e);
  }
  /** 그 변들이 갈 만한 데 가운데 가장 가까운 것. 같은 틈이 있으면 그것이 먼저다 */
  goal(l: readonly Edge[], lines: readonly Line[], pairs: Ruled['pairs'], most: number): Goal | null {
    const ok = (e: Edge, x: Line): boolean => far1(e, x) <= most + 1e-6;
    if ([0, 1].every((end) => l.some((e) => e.end === end))) {
      const off = ([a, b]: [Line, Line]): number => l.reduce((m, e) => Math.max(m, far1(e, e.end ? a : b)), 0);
      const pair = pairs.filter(([a, b]) => l.every((e) => ok(e, e.end ? a : b))).sort((p, q) => off(p) - off(q) || p[0].at - q[0].at)[0];
      if (pair) return { pair };
    }
    const one = l.flatMap((e) => lines.filter((x) => x.end === e.end && ok(e, x)).map((x) => ({ e, x }))).sort((p, q) => far1(p.e, p.x) - far1(q.e, q.x) || q.e.len - p.e.len || p.x.at - q.x.at)[0];
    return one ? { line: one.x, from: one.e.at } : null;
  }
  send(l: readonly Edge[], to: Goal, most: number): void {
    for (const e of l) {
      if ('pair' in to) this.put(e, to.pair[e.end ? 0 : 1]);
      else if (e.end === to.line.end && far1(e, to.line) <= most + 1e-6) this.put(e, to.line);
      else this.put(e, this.at(e.end, e.at + to.line.at - to.from));
    }
  }
}
/** 가장 길게 이어진 자리. 같으면 이 벽에 가장 흔한 틈의 것, 그다음 둘레(limit)의 변들이 가장 덜 움직이는 자리, 그래도 같으면 낮은(왼쪽의) 것이다: 낮은 것부터 고르면 4 mm로 벌어진 틈 하나에 나머지를 모두 맞추기도 했다 */
function heavy(l: readonly Edge[], limit: number): Edge {
  const s = [...l].sort((p, q) => p.end - q.end || p.at - q.at);
  let [best, most, lo, hi, sum]: [Edge, number, number, number, number] = [s[0]!, -Infinity, 0, 0, 0];
  const calm = (e: Edge, k: number): number => { let n = 0; for (const way of [1, -1] as const) for (let i = way > 0 ? k : k - 1; s[i] && s[i]!.end === e.end && Math.abs(s[i]!.at - e.at) <= limit; i += way) n += s[i]!.len * (limit - Math.abs(s[i]!.at - e.at)); return n; };
  let still = 0;
  for (const [k, e] of s.entries()) {
    while (hi < s.length && (s[hi]!.end < e.end || (s[hi]!.end === e.end && s[hi]!.at <= e.at + SAME))) sum += s[hi++]!.len;
    while (s[lo]!.end < e.end || s[lo]!.at < e.at - SAME) sum -= s[lo++]!.len;
    if (sum < most - EPS) continue;
    const now = calm(e, k);
    if (sum > most + EPS || e.usual > best.usual || (e.usual === best.usual && (now > still + EPS || (now > still - EPS && e.at < best.at - EPS)))) [best, most, still] = [e, sum, now];
  }
  return best;
}
/** 변들을 줄로 묶는다. 고른 장의 변이 먼저 줄이 되고, 나머지는 가장 길게 이어진 자리부터 */
function rule(axis: 0 | 1, bundles: readonly Bundle[], lead: (e: Edge) => boolean, limit: number): Ruled {
  const r = new Ruled(axis);
  let left: Bundle[] = [];
  for (const b of bundles) {
    if (!b.edges.some(lead)) { left.push(b); continue; }
    // 고른 장과 옆 장 사이의 틈이면 옆 장의 변도 그 자리다: 거기서도 가장 길게 이어진 자리에 모은다
    for (const e of b.edges) if (lead(e)) r.put(e, r.at(e.end, e.at, true));
    for (let rest = b.edges.filter((e) => !lead(e)); rest.length;) { const { end, at } = heavy(rest, limit); const x = r.at(end, at, true); rest = rest.filter((e) => { const on = e.end === end && Math.abs(e.at - at) <= limit + 1e-6; if (on) r.put(e, x); return !on; }); }
    b.row = -1;
    for (const p of b.edges) for (const q of b.edges) if (p.end && !q.end && lead(p) && lead(q)) r.pairs.push([p.line, q.line]);
  }
  // 고른 장의 변이 먼저다: 그 옆 장의 변이 더 가깝다고 거기에 맞추면 고른 장과는 어긋난 채 남는다
  const leads = [...r.lines];
  const own = leads.filter((x) => x.edges.some(lead));
  left = left.filter((b) => { const to = r.goal(b.edges, own, r.pairs, limit) ?? r.goal(b.edges, leads, [], limit); if (to) { r.send(b.edges, to, limit); b.row = -1; } return !to; });
  for (let row = 0; left.length; row++) {
    const seed = heavy(left.flatMap((b) => b.edges), limit);
    const host = left.find((b) => b.edges.includes(seed))!;
    const line = r.at(seed.end, seed.at);
    const other = host.edges.filter((e) => e.end !== seed.end);
    const pair = other.length ? heavy(other, limit) : null;
    const mate = pair && r.at(pair.end, pair.at);
    const pairs: Ruled['pairs'] = mate ? [seed.end ? [line, mate] : [mate, line]] : [];
    for (const p of pairs) r.pairs.push(p);
    left = left.filter((b) => { const to = r.goal(b.edges, mate ? [line, mate] : [line], pairs, limit); if (to) { r.send(b.edges, to, limit); b.row = row; } return !to; });
  }
  return r;
}
/** 고른 것을 적을 글. way: − 맞추지 않음, + 맞춤 */
const edgeKeys = (w: Wall, l: readonly Edge[], way: '-' | '+'): string[] => [...new Set(l.map((e) => `${way}${e.axis}${e.end}|${w.faces[e.f]!.key}`))];

export function planFaces(wall: Wall, want: Want): FacePlan {
  const { faces } = wall;
  const joints = jointsOf(wall);
  const edges: Edge[] = faces.flatMap((x, f) => ([0, 1] as const).flatMap((axis) => ([0, 1] as const).map((end): Edge => ({ f, axis, end, at: x.at[2 * axis + end]!, len: x.at[3 - 2 * axis]! - x.at[2 - 2 * axis]!, line: null!, usual: 0 }))));
  const edgeOf = (f: number, axis: 0 | 1, end: 0 | 1): Edge => edges[4 * f + 2 * axis + end]!;
  const mates = joints.map((j) => ({ j, p: edgeOf(j.a, j.axis, 1), q: edgeOf(j.b, j.axis, 0) }));
  const kinds = gapsIn(joints.map((j) => j.gap));
  for (const { j, p, q } of mates) { const n = kinds.reduce((m, x) => (Math.abs(x.gap - j.gap) < Math.abs(m.gap - j.gap) ? x : m), kinds[0]!).n; p.usual = Math.max(p.usual, n); q.usual = Math.max(q.usual, n); }
  const lead = (e: Edge): boolean => want.ref !== null && faces[e.f]!.no === want.ref;
  /** 맞추지 않기로 한 변: 제자리에 그대로 */
  const held = new Set<Edge>();
  /** 틈으로 이어진 변끼리 */
  const flocks = (l: readonly Edge[]): Edge[][] => {
    const left = new Set(l);
    const out: Edge[][] = [];
    for (const first of l) { if (!left.delete(first)) continue; const own = [first]; for (const e of own) for (const { p, q } of mates) { const o = p === e ? q : q === e ? p : null; if (o && left.delete(o)) own.push(o); } out.push(own); }
    return out;
  };
  const bundles = ([0, 1] as const).map((axis) => flocks(edges.filter((e) => e.axis === axis)).map((own): Bundle => ({ edges: own, row: -1 })));
  const ruled = ([0, 1] as const).map((axis) => rule(axis, bundles[axis]!, lead, (axis ? want.rows : want.cols) ? want.limit : SAME));
  const names = (l: readonly Edge[]): number[] => [...new Set(l.map((e) => e.f))].sort((a, b) => a - b);
  // ── 맞추려다 어긋난 것 ──
  const near: Near[] = [];
  for (const axis of [1, 0] as const) for (const no of wall.units) {
    const off = edges.filter((e) => e.axis === axis && faces[e.f]!.no === no && Math.abs(e.at - e.line.at) > SAME);
    for (const own of flocks(off)) {
      const keys = edgeKeys(wall, own, '-');
      const on = !keys.some((k) => want.turn.has(k));
      const by = own.map((e) => e.at - e.line.at);
      near.push({ keys, axis, no, faces: names(own), off: [by.reduce((m, v) => Math.min(m, v), Infinity), by.reduce((m, v) => Math.max(m, v), -Infinity)], on });
      if (!on) for (const e of own) held.add(e);
    }
  }
  // ── 일부러 다른 가로 줄 ──: 옆에 나란한 앞판의 줄 가운데 가장 가까운 데
  const apart: Apart[] = [];
  const rows = new Map<number, Bundle[]>();
  for (const b of want.rows ? bundles[1]! : []) if (b.row >= 0) rows.set(b.row, [...(rows.get(b.row) ?? []), b]);
  const weight = (l: readonly Edge[]): number => l.reduce((m, e) => m + e.len, 0);
  const beside = (l: readonly Edge[], x: Line): boolean => l.some((e) => x.edges.some((o) => { const [p, q] = [faces[e.f]!, faces[o.f]!]; const by = shared(p.at[0], p.at[1], q.at[0], q.at[1]); return (p.no !== q.no || wall.units.length === 1) && by > 0 - AWAY && by < 50 && shared(p.at[2], p.at[3], q.at[2], q.at[3]) > 0; }));
  const plans = [...rows.values()].flatMap((own) => {
    const l = own.flatMap((b) => b.edges);
    // 줄에 선 것으로 본 자리에서: 조금 어긋난 것도 함께 간다
    const mine = [...new Map(l.map((e) => [e.line, { ...e, at: e.line.at }] as const)).values()];
    const open = ruled[1]!.lines.filter((x) => (want.ref !== null ? x.lead : !x.edges.some((e) => l.includes(e)) && mine.every((e) => e.end !== x.end || weight(x.edges) > weight(e.line.edges) + EPS || (weight(x.edges) > weight(e.line.edges) - EPS && x.at < e.at))) && beside(l, x));
    const to = ruled[1]!.goal(mine, open, ruled[1]!.pairs.filter((p) => p.every((x) => open.includes(x))), REACH);
    return to ? [{ l, to }] : [];
  });
  for (const { l, to } of plans) {
    const keys = edgeKeys(wall, l, '+');
    const on = keys.some((k) => want.turn.has(k));
    const [at, goal] = 'pair' in to ? [l.find((e) => e.end)!.line.at, to.pair[0].at] : [to.from, to.line.at];
    apart.push({ keys, at, to: goal, faces: names(l), on });
    if (!on) continue;
    const was = new Map(l.map((e) => [e, e.line.at] as const));
    for (const e of l) ruled[1]!.put(e, 'pair' in to ? to.pair[e.end ? 0 : 1] : e.end === to.line.end && Math.abs(was.get(e)! - to.from) <= SAME ? to.line : ruled[1]!.at(e.end, was.get(e)! + to.line.at - to.from));
  }
  // ── 새 자리 ──
  const value = new Map<Line, number>(ruled.flatMap((r) => r.lines).map((x) => [x, x.at]));
  const { gap } = want;
  const solo = new Map<Edge, number>();
  if (gap !== null) {
    const live = mates.filter(({ p, q }) => !held.has(p) && !held.has(q));
    /** 두 줄 사이의 틈마다: 고른 장의 것이나 가장 길게 이어진 것이 가운데를 정한다 */
    const pairs = new Map<Line, Map<Line, { len: number; lead: boolean }>>();
    for (const { j, p, q } of live) { const m = pairs.get(p.line) ?? new Map<Line, { len: number; lead: boolean }>(); const had = m.get(q.line) ?? { len: 0, lead: false }; m.set(q.line, { len: had.len + j.len, lead: had.lead || (lead(p) && lead(q)) }); pairs.set(p.line, m); }
    const all = [...pairs].flatMap(([a, m]) => [...m].map(([b, x]) => ({ a, b, ...x }))).sort((x, y) => +y.lead - +x.lead || y.len - x.len || x.a.at - y.a.at);
    const set = new Set<Line>();
    for (const { a, b } of all) {
      // 이미 정한 짝이 있으면 거기서 틈만큼
      if (set.has(a) && set.has(b)) continue;
      const at = set.has(a) ? value.get(a)! : set.has(b) ? value.get(b)! - gap : (a.at + b.at - gap) / 2;
      value.set(a, at);
      value.set(b, at + gap);
      set.add(a).add(b);
    }
    // 그래도 틈이 다른 데(한 줄에 두 짝이 물린 것)는 그 자리에서 가운데를 지킨다
    for (const { p, q } of live) if (Math.abs(value.get(q.line)! - value.get(p.line)! - gap) > EPS) { const c = (value.get(q.line)! + value.get(p.line)!) / 2; solo.set(p, c - gap / 2); solo.set(q, c + gap / 2); }
  }
  const placed = (e: Edge): number => (held.has(e) ? e.at : (solo.get(e) ?? value.get(e.line)!));
  const by4 = faces.map((_, f): Four => ([[0, 0], [0, 1], [1, 0], [1, 1]] as const).map(([axis, end]) => { const e = edgeOf(f, axis, end); const d = placed(e) - e.at; return Math.abs(d) < EPS ? 0 : d; }) as Four);
  // ── 함께 가는 것과, 지킬 수 있나 ──
  const fails: Fail[] = [];
  const blinds = new Set<'lap' | 'cup'>();
  const moves: Move[] = [];
  faces.forEach((x, f) => {
    const by = by4[f]!;
    if (by.every((v) => !v)) return;
    if (x.box?.lost && !want.hold && by[2]) fails.push({ why: 'tray', f, by: Math.abs(by[2]) });
    if (x.odd) fails.push({ why: x.odd, f, by: by.reduce((m, v) => Math.max(m, Math.abs(v)), 0) });
    const now = x.at.map((v, k) => v + by[k]!) as Four;
    const least = Math.min(now[1] - now[0], now[3] - now[2]);
    if (least < SLIM) fails.push({ why: 'thin', f, by: SLIM - least });
    if (x.frame) {
      const { v, h, panes } = x.frame;
      // 칸마다: 마주 보는 두 대가 옮겨 간 다음에도 남아야 한다
      for (const [own, lo, hi] of [[v, by[0], by[1]], [h, by[2], by[3]]] as const) {
        const to = spread(own, lo, hi, want.middle ?? 'even');
        const left = own.slice(1).reduce((m, q, k) => { const p = own[k]!; const was = q.at[0] - p.at[1]; return was < CELL ? m : Math.min(m, was + to.get(q.k)! - to.get(p.k)!); }, Infinity);
        if (left < CELL) fails.push({ why: 'cell', f, by: CELL - left });
      }
      // 컵은 옆으로 가지 않고 울거미의 안쪽 변과 홈이 간다
      if (sides(x)) for (const c of x.hinges) {
        if (!c.cup) continue;
        const left = x.hinge !== 'right';
        const post = left ? v[0]! : v.at(-1)!;
        const deep = panes.reduce((m, p) => p.by.reduce((n, q) => (q.m === post.k ? Math.max(n, q.deep) : n), m), 0);
        const [was, now_] = [0, left ? by[0] : by[1]].map((d) => (left ? post.at[1] + d - deep - c.u - c.r : c.u - c.r - post.at[0] - d - deep)) as [number, number];
        if (now_ < was - EPS && now_ < 1 - EPS) fails.push({ why: 'slot', f, by: 1 - now_ });
      }
    }
    const sideways = sides(x);
    const ups = x.hinges.map(({ z }) => { if (want.hold || !sideways) return 0; const [m0, m1] = [z - x.at[2], x.at[3] - z]; return Math.abs(m0 - m1) <= 2 ? (by[2] + by[3]) / 2 : m0 < m1 ? by[2] : by[3]; });
    const lift = want.hold ? 0 : by[2];
    moves.push({ f, by, ups, lift });
    x.over.forEach((p, k) => {
      if (!p || !by[k]) return;
      const lap = (v: number): number => (k % 2 ? Math.min(v, p[1]) - p[0] : p[1] - Math.max(v, p[0]));
      const [old, left] = [lap(x.at[k]!), lap(now[k]!)];
      if (left > old - EPS) return;
      if (want.lap === null) blinds.add('lap');
      const need = want.lap ?? SAME;
      if (left < need - EPS) fails.push({ why: 'lap', f, by: need - left });
    });
    x.hinges.forEach((h, n) => {
      if (!h.cup) return;
      const z = h.z + ups[n]!;
      const room = [h.u - h.r - now[0], now[1] - h.u - h.r, z - h.r - now[2], now[3] - z - h.r];
      const was = [h.u - h.r - x.at[0], x.at[1] - h.u - h.r, h.z - h.r - x.at[2], x.at[3] - h.z - h.r];
      room.forEach((v, k) => { if (v > was[k]! - EPS) return; const own = k === ({ left: 0, right: 1, down: 2, up: 3 } as const)[x.hinge ?? 'left']; if (own && want.cup === null) blinds.add('cup'); const need = own ? (want.cup ?? 1) : 1; if (v < need - EPS) fails.push({ why: 'cup', f, by: need - v }); });
    });
    if (x.box && !(x.box.lost && !want.hold && by[2])) {
      const b = x.box.at;
      const was = [x.at[0] - b[0], b[1] - x.at[1], x.at[2] - b[2], b[3] - x.at[3]];
      const over = (up: number): number => [now[0] - b[0], b[1] - now[1], now[2] - b[2] - up, b[3] + up - now[3]].reduce((m, v, k) => (v > Math.max(0, was[k]!) + EPS ? Math.max(m, v) : m), 0);
      if (over(lift)) fails.push({ why: 'box', f, by: over(lift), ...(over(want.hold ? by[2] : 0) ? {} : { swap: true as const }) });
    }
  });
  const gapNow = (j: Joint): number => { const c = 2 * j.axis; return faces[j.b]!.at[c]! + by4[j.b]![c]! - faces[j.a]!.at[c + 1]! - by4[j.a]![c + 1]!; };
  for (const j of joints) { const v = gapNow(j); if (v < SAME && v < j.gap - EPS) fails.push({ why: 'gap', f: j.a, g: j.b, by: SAME - v }); }
  return {
    joints, gaps: gapsIn(joints.map((j) => j.gap)), after: gapsIn(joints.map(gapNow)), near, apart, moves, fails, blinds: [...blinds],
    steps: joints.flatMap(({ a, b, axis }) => { const by = faces[b]!.deep[0] - faces[a]!.deep[0]; return axis === 0 && Math.abs(by) > STEP ? [{ a, b, by }] : []; }),
  };
}

/** 짠 앞판의 부품마다 네 변이 옮겨 갈 만큼 */
function piecesOf(f: NonNullable<Face['frame']>, by: Four, middle: Middle): NonNullable<FacesAsk['faces'][number]['frame']> {
  const way = new Map([...f.v.map((m) => [m.k, 'v'] as const), ...f.h.map((m) => [m.k, 'h'] as const)]);
  return [...movesOf(f, f.at, by, middle)].map(([k, four]) => ({ i: f.own[k]!, by: four, ...(way.has(k) ? { way: way.get(k)! } : {}) }));
}
/** 워커에 맡길 것. 바뀌는 앞판이 든 가구의 부품을 모두 준다: 옮긴 레일이 무엇에 걸리는지 보고, 받침의 구멍을 찾는다 */
export function facesAsk(model: Model, wall: Wall, { moves }: Pick<FacePlan, 'moves'>, middle: Middle = 'even'): FacesAsk {
  const near = (a: Four, b: Four): boolean => shared(a[0], a[1], b[0], b[1]) > -60 && shared(a[2], a[3], b[2], b[3]) > -60;
  // 옆 장의 앞판까지: 칸막이나 함께 쓰는 옆판의 구멍을 옆 문도 쓰는지 본다
  const nos = new Set(wall.faces.flatMap((x) => (moves.some((m) => near(wall.faces[m.f]!.at, x.at)) ? [x.no] : [])));
  const units = model.units.filter((u) => nos.has(u.unit?.no ?? 0));
  const back = wall.front.map((v) => 0 - v);
  /** 벽의 틀의 자리 → 모형의 자리(mm) */
  const world = (u: number, y: number, z: number): V3 => [0, 1, 2].map((c) => model.base[c]! * model.mm + wall.right[c]! * u + back[c]! * y + (c === 2 ? z : 0)) as V3;
  const irons = new Set(units.flatMap((u) => u.ask.hard));
  return {
    right: [wall.right[0], wall.right[1]], front: [wall.front[0], wall.front[1]],
    own: [...new Set(units.flatMap((u) => u.ask.own.filter((k) => !irons.has(k)).flatMap((k) => model.aparts[k]!)))], irons: [...irons].map((k) => [...model.aparts[k]!]),
    faces: wall.faces.flatMap((x, f): FacesAsk['faces'] => {
      if (!nos.has(x.no)) return [];
      const { by, ups, lift } = moves.find((m) => m.f === f) ?? { by: [0, 0, 0, 0] as Four, ups: x.hinges.map(() => 0), lift: 0 };
      return [{ i: x.i, by, hinges: x.hinges.map((h, n) => ({ at: world(h.u, x.deep[1], h.z), r: h.r, up: ups[n]!, irons: h.irons })), grips: x.grips, ...(x.box && !x.box.lost ? { box: { own: x.box.own, rails: x.box.rails, up: lift } } : {}), ...(x.frame && !x.odd ? { frame: piecesOf(x.frame, by, middle) } : {}) }];
    }),
  };
}
