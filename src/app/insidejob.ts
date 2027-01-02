/**
 * 638차: 장 안의 선반 · 서랍 · 칸막이를 얼마나 옮길지(순수 셈, DOM 없음) — 워커가 읽은 칸(protocol.ts InsideReport)과 사람이 넣은 것에서 선반마다의 새 높이와 열린 칸의 높이를 내고, 워커에 맡길 것을 짓는다. 이음과 구멍은 convert/inside.ts가 함께 옮긴다.
 *
 * - 고르게: 그 칸의 선반 사이의 열린 높이가 같게. 줄 구멍에 얹은 선반은 가장 가까운 구멍에 맞추므로 꼭 같지는 않다
 * - 줄 구멍에서 벗어난 높이는 옮기지 않고, 벗어난 만큼과 아래위의 가까운 자리를 말한다
 * - 더하는 선반은 같은 가구의 선반 하나를 본보기로 한다. 여유와 이음은 본보기에서 읽은 것이고 앱이 짓지 않는다
 * - 639차: 쌓인 서랍(planStacks)은 줄마다 앞판의 높이를 나눈다. 모두 합친 높이와 틈을 지키고, 넣지 않은 것은 남은 높이를 고르게 나눠 갖는다. 아무것도 넣지 않았으면 처음 그대로다. 앞판이 따로 없는 안쪽 서랍은 통 사이를 고르게 한다
 *   더하는 서랍은 이 가구나 다른 가구의 서랍 하나가 본보기다(samplesOf). 통이 들어가지 않으면 몇 mm 모자라는지 낸다(lack). 640차: 통의 높이도 넣을 수 있다(box)
 */
import type { Model } from './checkjob';
import type { InsideAsk, InsideCell, InsideDoorway, InsideReport, InsideShelf, InsideStack, InsideTray } from './protocol';
import type { Face, Four } from './frontjob';
import { changesStack, freshStack, type KeptInside, type KeptStack } from './insidestore';
import { shareOut } from './rowjob';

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
export function insideBase(model: Model, unit: Model['units'][number], faces: readonly Face[] = []): Pick<InsideAsk, 'own' | 'irons' | 'right' | 'front' | 'leaves' | 'drawers' | 'trays'> {
  const { ask, sight, fronts } = unit;
  const hard = new Set(ask.hard);
  const parts = (l: readonly number[]): number[] => l.flatMap((k) => [...model.aparts[k]!]);
  const [right, front] = [sight.frame[0], ask.front];
  const trays = fronts.drawers.map((x): InsideTray => {
    const own = parts(x.own);
    const f = faces.find((q) => q.kind === 'drawer' && q.no === (unit.unit?.no ?? 0) && own.includes(q.i));
    if (f?.box && !f.box.lost) return { front: f.frame ? f.frame.own : [f.i], box: f.box.own, rails: f.box.rails, grips: f.grips, ...(f.odd || f.frame ? { odd: 'frame' as const } : {}) };
    return { front: [], box: f?.tray?.own ?? [...own, ...parts(x.along)], rails: f?.tray?.rails ?? x.rails.map((k) => parts([k])), grips: [] };
  });
  return {
    own: parts(ask.own.filter((k) => !hard.has(k))), irons: ask.hard.map((k) => [...model.aparts[k]!]), right: [right[0], right[1]], front: [front[0]!, front[1]!],
    leaves: fronts.leaves.map((l) => { const side = l.read ?? (l.maybe.length === 1 ? l.maybe[0]! : null); return { own: parts([...l.own, ...l.along]), irons: parts(l.irons), side: side === 'left' || side === 'right' ? side : null, front: parts(l.own), ...(l.still ? { still: true as const } : {}) }; }),
    // 철물로 세지 않은 레일도 그 서랍의 것이다
    drawers: fronts.drawers.map((x, n) => [...new Set([...parts([...x.own, ...x.along, ...x.rails]), ...trays[n]!.rails.flat()])]),
    trays,
  };
}

/** 레일로 볼 가장 짧은 길이 · 높이와 두께의 끝 · 통의 널로 볼 가장 두꺼운 것(mm) */
const [RUN, TALL, DEEP, BOARD] = [150, 80, 45, 40];
/**
 * 640차: 철물로 세지 않은 것 가운데 레일일 수 있는 것 — 몸통의 세운 판과 그보다 낮은 널(통의 옆널) 사이에 낀 얇고 긴 것이나, 그 판에 닿아 널을 밑에서 받친 것. 부품(apartsOf의 차례)마다.
 * 레일이 판으로 읽히면 통이 몸통에 붙은 것으로 보여 서랍이 나오지 않는다. 레일인지는 앱이 정하지 않고 사람에게 묻는다
 */
export function railsMaybe(model: Model, { ask, sight, fronts }: Model['units'][number]): number[][] {
  const box = (k: number): { lo: readonly number[]; hi: readonly number[] } => sight.of(k);
  const long = (k: number, c: number): number => box(k).hi[c]! - box(k).lo[c]!;
  const lap = (a: number, b: number, c: number): number => Math.min(box(a).hi[c]!, box(b).hi[c]!) - Math.max(box(a).lo[c]!, box(b).lo[c]!);
  const known = new Set(fronts.drawers.flatMap((d) => [...d.own, ...d.along, ...d.rails]));
  const walls = ask.own.filter((k) => model.solids[k]!.board && !known.has(k) && long(k, 0) <= BOARD && long(k, 1) >= RUN && long(k, 2) >= 40);
  const lower = (a: number, b: number): boolean => long(a, 2) > 1.3 * long(b, 2) || long(b, 2) > 1.3 * long(a, 2);
  return ask.own.flatMap((k) => {
    const [w, d, t] = [long(k, 0), long(k, 1), long(k, 2)];
    if (known.has(k) || w < 3 || w > DEEP || t > TALL || d < RUN || d < 2 * t) return [];
    const near = walls.filter((q) => q !== k && lap(k, q, 1) >= 0.5 * d);
    const side = (e: 0 | 1): number[] => near.filter((q) => lap(k, q, 2) >= 0.5 * t && Math.abs(e ? box(q).lo[0]! - box(k).hi[0]! : box(k).lo[0]! - box(q).hi[0]!) <= 2);
    const [l, r] = [side(0), side(1)];
    const under = near.filter((q) => Math.abs(box(q).lo[2]! - box(k).hi[2]!) <= 1 && lap(k, q, 0) >= 3);
    return l.some((p) => r.some((q) => lower(p, q))) || [...l, ...r].some((p) => under.some((q) => long(p, 2) > 1.3 * long(q, 2))) ? [[...model.aparts[k]!]] : [];
  });
}

// ───────────────────────── 639차: 쌓인 서랍 ─────────────────────────

/** 본보기로 쓸 서랍. unit: 가구의 번호, n: 그 가구의 몇째 서랍, i: 앞판(없으면 통의 첫 널), tall: 앞판의 높이, box: 통의 밑과 위가 앞판의 밑에서 얼마인가(그린 레일까지), size: 통의 폭 · 높이 */
export interface Sample { mark: string; unit: number; n: number; i: number; nose: boolean; tall: number; box: [number, number]; size: [number, number]; rails: number; grips: number; /** 640차: 앞판(없으면 통)의 왼쪽 · 오른쪽 · 밑 · 위(벽의 틀) */ at: Four }
/** 모형의 서랍 모두. 앞판의 높이를 바꾸지 못하는 것은 뺀다 */
export function samplesOf(model: Model, faces: readonly Face[], mark: (i: number) => string): Sample[] {
  return model.units.flatMap((unit) => unit.fronts.drawers.flatMap((x, n): Sample[] => {
    const own = new Set(x.own.flatMap((k) => [...model.aparts[k]!]));
    const no = unit.unit?.no ?? 0;
    const f = faces.find((q) => q.kind === 'drawer' && q.no === no && own.has(q.i));
    const box = f?.tray ?? (f?.odd || f?.frame || f?.box?.lost ? undefined : f?.box);
    if (!f || !box) return [];
    const nose = !!f.tray;
    const z = nose ? box.at[2] : f.at[2];
    return [{ mark: mark(f.i), unit: no, n, i: f.i, nose, tall: nose ? box.at[3] - box.at[2] : f.at[3] - f.at[2], box: [box.at[2] - z, box.at[3] - z], size: [box.at[1] - box.at[0], box.at[3] - box.at[2]], rails: box.rails.length, grips: f.grips.length, at: nose ? box.at : f.at }];
  }));
}
/** 줄의 서랍 하나. n: 처음의 것이면 몇째, add: 더한 것이면 몇째 */
export interface StackSlot { n: number | null; add: number | null; mark: string; like: Sample | null; z: number; tall: number; /** 사람이 넣은 높이 */ typed: boolean; off: boolean; /** 처음 높이(더한 것이면 null) */ was: number | null; /** 통이 위의 앞판에 걸치는 만큼(모자란 높이). 들어가면 음수: 남는 높이 */ lack: number | null; /** 줄 구멍에서 벗어난 만큼 */ astray: number | null; /** 640차: 통의 높이. typed: 사람이 넣은 것 */ box: { now: number; was: number; typed: boolean } | null }
export interface StackPlan {
  stack: InsideStack;
  /** 640차: 문을 떼고 그 자리에 쌓는 것이면 그 자리(InsideReport.doors의 차례) */
  door: number | null;
  key: string;
  kept: KeptStack;
  /** 밑에서 위로. 뺀 것도 든다 */
  slots: StackSlot[];
  nose: boolean;
  gap: number | null;
  changed: boolean;
  /** sum: 넣은 높이의 합이 by만큼 남거나 모자람, gap: 틈을 모름, low: 앞판이 by보다 낮아짐, none: 서랍이 하나도 없음 */
  fail: { why: 'sum' | 'gap' | 'low' | 'none'; by: number } | null;
}
/** 앞판으로 남아야 할 가장 낮은 높이와, 쌓인 서랍의 틈으로 볼 가장 넓은 것(mm) */
const [LEAST, FAR] = [30, 80];
export const stackKey = (s: InsideStack, r: InsideReport, mark: (i: number) => string): string => [s.left, s.right, r.drawers.find((d) => d.n === s.drawers[0])!.i].map(mark).join('|');
/** 640차: 문이 덮은 자리의 열쇠: 두 판과 문짝 */
export const doorKey = (w: InsideDoorway, mark: (i: number) => string): string => ['door', ...[w.left, w.right, w.i[0]!].map(mark)].join('|');
/** 640차: 본보기가 그 가구에서 쌓여 있던 틈. 곁에 쌓인 것이 없으면 null */
export function gapOf(s: Sample, pool: readonly Sample[]): number | null {
  const near = pool.filter((x) => x.unit === s.unit && x !== s && x.nose === s.nose && Math.min(x.at[1], s.at[1]) - Math.max(x.at[0], s.at[0]) > 0.5 * (s.at[1] - s.at[0]));
  return near.reduce<number | null>((m, x) => [x.at[2] - s.at[3], s.at[2] - x.at[3]].reduce<number | null>((n, v) => (v > -SAME && v <= FAR && (n === null || v < n) ? Math.max(0, v) : n), m), null);
}
/** 640차: 본보기가 쌓인 줄의 맨 아래 서랍. 밑판 위로 통을 더 올려 단 것이라, 맨 아래 자리의 본보기로 쓴다 */
export const lowestOf = (s: Sample, pool: readonly Sample[]): Sample => pool.reduce((m, x) => (x.unit === s.unit && x.nose === s.nose && Math.min(x.at[1], s.at[1]) - Math.max(x.at[0], s.at[0]) > 0.5 * (s.at[1] - s.at[0]) && x.at[2] < m.at[2] - 1 ? x : m), s);
export function planStacks(r: InsideReport, kept: KeptInside, mark: (i: number) => string, pool: readonly Sample[], unit: number, grain = 0.1): StackPlan[] {
  const named = new Map(pool.map((s) => [s.mark, s]));
  // 640차: 서랍을 넣은 문의 자리는 처음에 서랍이 하나도 없는 줄이다
  const doors = r.doors.flatMap((w, door): { stack: InsideStack; door: number; key: string }[] => {
    const key = doorKey(w, mark);
    const first = kept.stacks[key]?.adds.map((a) => named.get(a.like)).find((x) => x);
    return first && !w.held ? [{ door, key, stack: { left: w.left, right: w.right, drawers: [], at: w.at, gap: gapOf(first, pool) ?? w.gap, beams: 0, bars: [] } }] : [];
  });
  return [...r.stacks.map((stack) => ({ stack, door: null, key: stackKey(stack, r, mark) })), ...doors].map(({ stack, door, key }): StackPlan => {
    const k = kept.stacks[key] ?? freshStack();
    const own = stack.drawers.map((n) => r.drawers.find((d) => d.n === n)!);
    const nose = !!own[0]?.nose;
    const ids = own.map((d) => mark(d.i));
    const sampleOf = (n: number): Sample | null => pool.find((s) => s.unit === unit && s.n === n) ?? null;
    const slots: StackSlot[] = own.map((d, q) => ({ n: d.n, add: null, mark: ids[q]!, like: sampleOf(d.n), z: d.z, tall: d.tall, typed: !nose && k.tall[ids[q]!] !== undefined, off: k.off.includes(ids[q]!), was: d.tall, lack: null, astray: null, box: { now: k.box[ids[q]!] ?? d.size[2], was: d.size[2], typed: k.box[ids[q]!] !== undefined } }));
    k.adds.forEach((a, add) => {
      const like = named.get(a.like);
      if (!like || like.nose !== nose) return;
      const slot: StackSlot = { n: null, add, mark: '', like, z: 0, tall: like.tall, typed: !nose && a.tall !== null, off: false, was: null, lack: null, astray: null, box: { now: a.box ?? like.size[1], was: like.size[1], typed: a.box !== undefined } };
      // 같은 자리에 더한 것은 먼저 더한 것이 밑이다
      let at = a.on ? slots.findIndex((s) => s.mark === a.on) + 1 : 0;
      while (slots[at] && slots[at]!.n === null) at++;
      slots.splice(at, 0, slot);
    });
    const live = slots.filter((s) => !s.off);
    // 앞판이 따로 없는 서랍은 통의 높이가 그 서랍의 높이다
    if (nose) for (const s of live) if (s.box?.typed) s.tall = s.box.now;
    const [, , z0, z1] = stack.at;
    const m = live.length;
    const count = slots.some((s) => s.off || s.n === null);
    const changed = !stack.held && changesStack(k) && (count || !!k.even || live.some((s) => s.typed || s.box?.typed) || (k.gap !== null && Math.abs(k.gap - (stack.gap ?? NaN)) > SAME));
    const plan: StackPlan = { stack, door, key, kept: k, slots, nose, gap: nose ? null : (k.gap ?? stack.gap), changed, fail: null };
    if (changed && !m) plan.fail = { why: 'none', by: 0 };
    else if (changed && nose) {
      const open = m > 1 ? (z1 - z0 - live.reduce((s, x) => s + x.tall, 0)) / (m - 1) : 0;
      if (open < 0 && (count || k.even)) plan.fail = { why: 'sum', by: open * (m - 1) };
      let z = z0;
      for (const s of live) {
        const from = s.n === null ? null : own.find((d) => d.n === s.n)!;
        const d = from ?? (s.like!.unit === unit ? r.drawers.find((x) => x.n === s.like!.n) : undefined);
        // 줄 구멍에 단 것은 가까운 구멍에
        s.z = d?.step ? d.z + d.step * Math.round((z - d.z) / d.step) : z;
        // 640차: 통의 높이만 넣었으면 자리는 그대로다
        if (from && !count && !k.even) s.z = from.z;
        z += s.tall + open;
      }
    } else if (changed && (count || k.even || live.some((s) => s.typed) || (k.gap !== null && Math.abs(k.gap - (stack.gap ?? NaN)) > SAME))) {
      const gap = plan.gap ?? (m > 1 ? null : 0);
      if (gap === null) plan.fail = { why: 'gap', by: 0 };
      else {
        for (const s of live) if (s.typed) s.tall = s.n === null ? k.adds[s.add!]!.tall! : k.tall[s.mark]!;
        const free = live.filter((s) => !s.typed);
        const rest = z1 - z0 - gap * (m - 1) - live.reduce((v, s) => v + (s.typed ? s.tall : 0), 0);
        if (!free.length) { if (Math.abs(rest) > SAME) plan.fail = { why: 'sum', by: rest }; }
        else if (rest < LEAST * free.length) plan.fail = { why: 'low', by: rest / free.length };
        else shareOut(rest, free.map(() => ({ now: 0, p: 1, lo: 0, hi: Infinity })), grain).by.forEach((v, q) => { free[q]!.tall = v; });
        let z = z0;
        for (const s of live) { s.z = z; z += s.tall + gap; }
      }
    }
    // 통이 위아래의 앞판 사이에 드나: 짓기 전에 아는 만큼만
    if (!nose) live.forEach((s, q) => {
      const over = live[q + 1];
      if (!s.like || !over) return;
      s.lack = s.z + s.like.box[1] + (s.box!.now - s.box!.was) - over.z;
      // 처음부터 그만큼 걸쳐 그린 것은 말하지 않는다
      const at = own.findIndex((d) => d.n === s.n);
      const had = at >= 0 && own[at + 1] ? own[at]!.box[1] - own[at + 1]!.z : 0;
      if (s.lack > 0 && s.lack <= had + SAME) s.lack = 0;
    });
    if (changed && !plan.fail) for (const s of live) { const d = s.n !== null ? r.drawers.find((x) => x.n === s.n) : s.like?.unit === unit ? r.drawers.find((x) => x.n === s.like!.n) : undefined; if (!d?.step) continue; const by = s.z - d.z; const off = by - d.step * Math.round(by / d.step); if (Math.abs(off) > ON) s.astray = off; }
    return plan;
  });
}
/** 줄 구멍에 단 서랍을 고르게: 앞판의 밑끼리 간격의 배수만큼 떨어지게 한다. 나머지는 맨 위가 갖는다. 서랍마다의 높이 */
export function evenRow(p: StackPlan, step: number): { slot: StackSlot; to: number }[] {
  const live = p.slots.filter((s) => !s.off);
  const [, , z0, z1] = p.stack.at;
  const gap = p.gap ?? 0;
  const at = live.map((_, k) => (k ? step * Math.round((k * (z1 - z0 + gap)) / live.length / step) : 0));
  return live.map((slot, k) => ({ slot, to: Math.round(1000 * ((at[k + 1] ?? z1 - z0 + gap) - at[k]! - gap)) / 1000 }));
}
/** 워커에 맡길 줄들과, 본보기로 부를 다른 가구들 */
export function stacksAsk(plans: readonly StackPlan[], unit: number): { stacks: NonNullable<InsideAsk['stacks']>; guests: number[] } {
  const guests: number[] = [];
  const stacks = plans.filter((p) => p.changed && !p.fail).map((p) => ({
    at: p.stack.drawers[0] ?? -1, ...(p.door === null ? {} : { door: p.door }),
    drawers: p.slots.filter((s) => !s.off).map((s) => {
      const from = s.like && s.like.unit !== unit ? s.like.unit : null;
      if (from !== null && !guests.includes(from)) guests.push(from);
      return { n: s.n, like: [from === null ? -1 : guests.indexOf(from), s.n ?? s.like!.n] as [number, number], z: s.z, tall: s.tall, ...(s.box?.typed && Math.abs(s.box.now - s.box.was) > SAME ? { box: s.box.now } : {}) };
    }),
    ...(p.kept.snap ? { snap: true as const } : {}), ...(p.kept.top ? { top: true as const } : {}),
  }));
  return { stacks, guests };
}
/** 더할 것도 옮길 것도 없이 읽기만 */
export const lookOnly = (base: ReturnType<typeof insideBase>): InsideAsk => ({ ...base, lifts: [], slides: [], drops: [], adds: [] });
