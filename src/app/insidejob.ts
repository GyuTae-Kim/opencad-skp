/**
 * 638차: 장 안의 선반과 칸막이를 얼마나 옮길지(순수 셈, DOM 없음) — 워커가 읽은 칸(protocol.ts InsideReport)과 사람이 넣은 것에서 선반마다의 새 높이와 열린 칸의 높이를 내고, 워커에 맡길 것을 짓는다. 이음과 구멍은 convert/inside.ts가 함께 옮긴다.
 *
 * - 고르게: 그 칸의 선반 사이의 열린 높이가 같게. 줄 구멍에 얹은 선반은 가장 가까운 구멍에 맞추므로 꼭 같지는 않다
 * - 줄 구멍에서 벗어난 높이는 옮기지 않고, 벗어난 만큼과 아래위의 가까운 자리를 말한다
 * - 더하는 선반은 같은 가구의 선반 하나를 본보기로 한다. 여유와 이음은 본보기에서 읽은 것이고 앱이 짓지 않는다
 */
import type { Model } from './checkjob';
import type { InsideAsk, InsideCell, InsideReport, InsideShelf } from './protocol';
import type { KeptInside } from './insidestore';

/** 같은 것으로 볼 차이(mm) */
const SAME = 0.05;
/** 줄 구멍에 맞은 것으로 볼 차이 */
const ON = 0.3;
/** 칸 하나의 선반. i: 있던 선반(더한 것이면 null), add: 더한 것의 몇째 */
export interface Slot {
  i: number | null;
  add: number | null;
  /** 본보기(있던 것이면 저) */
  like: InsideShelf;
  /** 새 밑면의 높이(가구의 밑에서) */
  z: number;
  off: boolean;
  /** 줄 구멍에서 벗어난 만큼과 아래위의 가까운 자리 */
  astray: { by: number; near: number[] } | null;
}
export interface CellPlan {
  cell: InsideCell;
  key: string;
  /** 칸막이를 옮긴 다음의 왼쪽 · 오른쪽 · 밑 · 위 */
  at: [number, number, number, number];
  /** 밑에서 위로. 뺀 것도 든다 */
  slots: Slot[];
  /** 남은 선반들이 나눈 열린 높이: 밑에서 위로 */
  opens: number[];
}
export interface InsidePlan {
  cells: CellPlan[];
  lifts: InsideAsk['lifts'];
  slides: InsideAsk['slides'];
  drops: number[];
  adds: Omit<InsideAsk['adds'][number], 'name'>[];
  /** 서로 겹치거나 칸 밖인 것이 있다: 칸의 몇째 */
  tight: number[];
  /** 넣은 값보다 낮은 칸 */
  low: { cell: number; open: number }[];
  astray: boolean;
}
export const cellKey = (c: InsideCell, mark: (i: number) => string): string => [c.left, c.right, c.floor].map(mark).join('|');
/** 줄 구멍에 얹을 선반의 밑면이 그 칸에서 올 수 있는 높이들. 줄에 얹은 것이 아니면 null */
const spots = (like: InsideShelf, c: InsideCell): number[] | null => (like.joint !== 'row' ? null : c.shelves.includes(like.i) ? (like.rows ?? []) : c.rows.map((v) => v + (like.perch ?? 0)));
const nearest = (l: readonly number[], v: number): number | null => l.reduce<number | null>((m, x) => (m === null || Math.abs(x - v) < Math.abs(m - v) ? x : m), null);

export function planInside(r: InsideReport, kept: KeptInside, mark: (i: number) => string): InsidePlan {
  const shelf = new Map(r.shelves.map((s) => [s.i, s]));
  const named = new Map(r.shelves.map((s) => [mark(s.i), s]));
  const went = new Map(r.posts.flatMap((p) => { const by = kept.posts[mark(p.i)]; return by && !p.held ? [[p.i, by] as const] : []; }));
  const out: InsidePlan = { cells: [], lifts: [], slides: [...went].map(([i, by]) => ({ i, by })), drops: [], adds: [], tight: [], low: [], astray: false };
  r.cells.forEach((cell, n) => {
    const key = cellKey(cell, mark);
    const [x0, x1, z0, z1] = cell.at;
    const slots: Slot[] = [];
    const put = (like: InsideShelf, i: number | null, add: number | null, z: number, off: boolean): void => {
      const l = off ? null : spots(like, cell);
      const on = l && nearest(l, z);
      const by = on === null ? null : z - on;
      const astray = !l || (by !== null && Math.abs(by) <= ON) ? null : { by: by ?? 0, near: [l.filter((v) => v < z).at(-1), l.find((v) => v > z)].flatMap((v) => (v === undefined ? [] : [v - z0])) };
      slots.push({ i, add, like, z: !astray && on !== null ? on : z, off, astray });
      if (astray) out.astray = true;
    };
    for (const i of cell.shelves) {
      const s = shelf.get(i)!;
      const to = kept.shelves[mark(i)];
      put(s, i, null, to === undefined ? s.z : z0 + to, kept.off.includes(mark(i)));
    }
    kept.adds.forEach((a, k) => { const like = a.cell === key ? named.get(a.like) : undefined; if (like) put(like, null, k, z0 + a.z, false); });
    slots.sort((a, b) => a.z - b.z);
    const live = slots.filter((s) => !s.off);
    const opens = [...live, null].map((s, k) => (s ? s.z : z1) - (k ? live[k - 1]!.z + live[k - 1]!.like.thick : z0));
    out.cells.push({ cell, key, at: [x0 + (went.get(cell.left) ?? 0), x1 + (went.get(cell.right) ?? 0), z0, z1], slots, opens });
    if (live.length && opens.some((v) => v < 0 - SAME)) out.tight.push(n);
    else if (kept.least !== null) for (const open of opens) if (open < kept.least - SAME) out.low.push({ cell: n, open });
    for (const s of slots) {
      if (s.i === null) out.adds.push({ like: s.like.i, left: cell.left, right: cell.right, z: s.z });
      else if (s.off) out.drops.push(s.i);
      else if (Math.abs(s.z - s.like.z) > SAME) out.lifts.push({ i: s.i, by: s.z - s.like.z });
    }
  });
  return out;
}
/** 그 칸의 선반 사이를 고르게: 선반마다 칸의 바닥에서 밑면까지 */
export function evenly({ slots, at: [, , z0, z1], cell }: CellPlan): { slot: Slot; to: number }[] {
  const live = slots.filter((s) => !s.off);
  const open = (z1 - z0 - live.reduce((n, s) => n + s.like.thick, 0)) / (live.length + 1);
  let z = z0;
  return live.map((slot) => {
    z += open;
    const l = spots(slot.like, cell);
    const to = (l && nearest(l, z)) ?? z;
    z += slot.like.thick;
    return { slot, to: Math.round((to - z0) * 1000) / 1000 };
  });
}
/** 새 선반을 처음 둘 높이: 가장 넓게 열린 데의 가운데(칸의 바닥에서) */
export function roomFor({ slots, opens, at: [, , z0], cell }: CellPlan, like: InsideShelf): number {
  const live = slots.filter((s) => !s.off);
  const k = opens.reduce((m, v, n) => (v > opens[m]! + SAME ? n : m), 0);
  const from = k ? live[k - 1]!.z + live[k - 1]!.like.thick : z0;
  const z = from + (opens[k]! - like.thick) / 2;
  const l = spots(like, cell);
  return Math.round((((l && nearest(l, z)) ?? z) - z0) * 1000) / 1000;
}
/** 워커에 맡길 것에서 가구의 몫: 부품과 철물, 문짝과 서랍 */
export function insideBase(model: Model, unit: Model['units'][number]): Pick<InsideAsk, 'own' | 'irons' | 'right' | 'front' | 'leaves' | 'drawers'> {
  const { ask, sight, fronts } = unit;
  const hard = new Set(ask.hard);
  const parts = (l: readonly number[]): number[] => l.flatMap((k) => [...model.aparts[k]!]);
  const [right, front] = [sight.frame[0], ask.front];
  return {
    own: parts(ask.own.filter((k) => !hard.has(k))), irons: ask.hard.map((k) => [...model.aparts[k]!]), right: [right[0], right[1]], front: [front[0]!, front[1]!],
    leaves: fronts.leaves.map((l) => { const side = l.read ?? (l.maybe.length === 1 ? l.maybe[0]! : null); return { own: parts([...l.own, ...l.along]), irons: parts(l.irons), side: side === 'left' || side === 'right' ? side : null }; }),
    drawers: fronts.drawers.map((x) => parts([...x.own, ...x.along, ...x.rails])),
  };
}
/** 더할 것도 옮길 것도 없이 읽기만 */
export const lookOnly = (base: ReturnType<typeof insideBase>): InsideAsk => ({ ...base, lifts: [], slides: [], drops: [], adds: [] });
