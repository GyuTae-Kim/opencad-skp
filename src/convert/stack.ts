/**
 * 639차: 한 칸에 쌓인 서랍의 단수와 앞판의 높이 바꾸기(순수 셈, DOM 없음) — inside.ts가 선반과 칸막이와 함께 한 번에 짓는다. 앞판 · 통 · 레일(그린 철물) · 옆판에 난 레일의 구멍 · 손잡이와 그 구멍 · 앞판을 통에 박는 구멍 · 서랍 사이의 가로대가 함께 간다.
 * 전에는 「서랍 셋을 넷으로」를 하려면 SketchUp에서 통까지 다시 그리고 두 옆판의 구멍을 저마다 맞춰야 했다.
 *
 * - 서랍이 차지한 자리(zone): 덧댄 앞판의 밑과 위. 앞판이 따로 없는 안쪽 서랍은 통의 밑과 위다. 통과 레일은 앞판의 밑을 따라간다
 * - 레일의 구멍(claims): 통의 바로 옆에 선 판에서 통 쪽을 보는 구멍 가운데 그 서랍의 높이에 난 것. 다른 판이 덮은 것(선반의 다보)과 문의 컵 곁에 난 것(경첩의 받침)은 아니다. 앞뒤로 늘어선 줄이면 컵 곁에 있어도 레일의 것이다
 * - 줄 구멍(ROWED보다 촘촘하게 서랍의 수보다 많이 늘어선 것)에 단 레일은 간격의 배수만큼만 옮긴다(raster). 사람이 고르면 통만 가까운 구멍에 맞추고 앞판에서 통의 자리가 달라진다(snap)
 * - 더한 서랍은 본보기의 사본이다. 통의 높이와 꼴, 양옆의 틈, 레일의 구멍이 통에서 어디에 있는지는 본보기의 것이고, 폭은 그 칸에, 앞판의 폭은 그 줄의 앞판에 맞춘다
 * - 640차: 통의 높이를 넣으면 통의 네 널의 위 끝만 옮긴다(boxtall.ts). 높이는 먼저, 낮추는 것은 앞판과 손잡이를 옮긴 다음에: 도중에 손잡이 구멍이 널 밖으로 나가지 않는다
 * - 640차: 문을 떼고 그 자리에 서랍을 쌓는 것도 여기서 한다(swap.ts가 읽은 자리). 앞판의 폭은 문의 것이고 뒷면은 문의 뒷면에 맞춘다. 새 서랍과 겹치는 선반은 함께 뺀다
 * - 통과 옆판 사이나 통의 밑에 레일로 알아보지 못한 것이 끼어 있으면(덧댐목, 철물로 세지 않은 레일) 서랍만 옮기지 않는다(post)
 * - 통은 위아래의 앞판과 가로대 사이로 나와야 한다: 처음보다 더 걸치면 몇 mm인지 말하고 짓지 않는다(tray)
 * - 일의 양: 서랍의 수 × 옆판의 구멍의 수, 나머지는 inside.ts의 것
 */
import type { FaceReport, InsideAsk, InsideDrawer, InsideHalt, InsideStack } from '../app/protocol';
import { boxTall } from './boxtall';
import { overlap } from './clash';
import { faceShifts } from './fronts';
import type { V3 } from './remesh';
import { type Body, type Box, boxOf, featuresOf, hull, loopsOf, shiftAll, type Sight, type Resized } from './resize';
import type { Doorway } from './swap';

type Axis = 0 | 1 | 2;
export interface Hole { k: number; ids: number[]; box: Box; open?: number[] }
const EPS = 0.01;
/** 통의 옆에서 레일을 단 판까지 · 앞판 사이로 볼 가장 넓은 틈 · 안쪽 서랍 사이로 볼 가장 먼 것 · 줄 구멍으로 볼 가장 넓은 간격과 가장 적은 수 · 컵에서 받침의 구멍까지(높이 · 앞뒤) · 앞뒤로 늘어선 줄로 볼 길이 · 컵으로 볼 가장 작은 구멍 · 앞판이 없을 때 통의 위아래로 볼 만큼 · 한 손잡이의 두 구멍 사이 · 앞판의 뒤에서 통의 앞널까지 */
const [ASIDE, GAP, APART, ROWED, MANY, PLATE, REACH, RUN, CUP, AROUND, GRIP, NOSE] = [60, 80, 400, 70, 4, 45, 90, 100, 20, 30, 321, 6];
const mid = (b: Box, c: Axis): number => (b[0][c] + b[1][c]) / 2;
const long = (b: Box, c: Axis): number => b[1][c] - b[0][c];
const lap = (a: Box, b: Box, c: Axis): number => Math.min(a[1][c], b[1][c]) - Math.max(a[0][c], b[0][c]);
const meet = (a: Box, b: Box, by = 0): boolean => ([0, 1, 2] as const).every((c) => a[0][c] <= b[1][c] + by && a[1][c] >= b[0][c] - by);

/** 한 가구를 읽은 것. 다른 가구의 서랍을 본보기로 쓰면 그 가구도 하나다 */
export interface Room { bodies: readonly Body[]; box: (k: number) => Box; holesOf: (k: number) => Hole[]; /** 서랍과 문이 아닌 판 */ boards: readonly number[]; /** 문짝마다의 부품 */ leaves: readonly (readonly number[])[]; trays: readonly Tray[] }
/** 서랍의 부품(bodies의 차례) */
export interface Tray { front: number[]; box: number[]; rails: number[][]; grips: number[][]; odd?: 'frame' }
export interface Chest extends Tray { n: number; /** 차지한 높이 */ zone: [number, number]; /** 통의 네모와, 그린 레일까지 */ shell: Box; gear: Box; sides: [number, number]; claims: Hole[]; /** 줄 구멍에 단 것이면 그 간격 */ step: number | null; held?: Omit<InsideHalt, 'i'> }

export const upright = (b: Body, box: Box): boolean => b.row >= 0 && b.iron < 0 && b.still[0] && !b.still[2] && long(box, 2) >= 80 && long(box, 1) >= 80;
/** 왼쪽(0)이나 오른쪽(1) 판의 서랍 쪽에 있나: 칸막이 너머의 것은 아니다 */
const within = (o: Box, side: Box, e: 0 | 1): boolean => (e ? o[0][0] < side[0][0] - 1 : o[1][0] > side[1][0] + 1);
/** 같은 간격으로 촘촘히 늘어선 줄 */
export function runOf(h: Hole, list: readonly Hole[]): { step: number; list: Hole[] } | null {
  const kin = list.filter((q) => ([0, 1, 2] as const).every((c) => Math.abs(long(q.box, c) - long(h.box, c)) < 0.2) && ([0, 1] as const).every((c) => Math.abs(mid(q.box, c) - mid(h.box, c)) < 0.3)).sort((p, q) => mid(p.box, 2) - mid(q.box, 2));
  const n = kin.indexOf(h);
  for (const way of [1, -1] as const) {
    const next = kin[n + way];
    if (!next) continue;
    const step = Math.abs(mid(next.box, 2) - mid(h.box, 2));
    if (step > ROWED) continue;
    let [lo, hi] = [n, n];
    while (lo > 0 && Math.abs(mid(kin[lo]!.box, 2) - mid(kin[lo - 1]!.box, 2) - step) < 0.2) lo--;
    while (hi + 1 < kin.length && Math.abs(mid(kin[hi + 1]!.box, 2) - mid(kin[hi]!.box, 2) - step) < 0.2) hi++;
    if (hi - lo + 1 >= MANY) return { step: (mid(kin[hi]!.box, 2) - mid(kin[lo]!.box, 2)) / (hi - lo), list: kin.slice(lo, hi + 1) };
  }
  return null;
}
/** 서랍마다 자리와 옆의 판, 레일의 구멍 */
export function chestsOf({ bodies, box, holesOf, boards, leaves, trays }: Room): Chest[] {
  /** 문의 컵: 가운데의 좌우와 높이 */
  const cups = leaves.flatMap((l) => l.flatMap((k) => holesOf(k).filter((h) => long(h.box, 0) >= CUP && Math.abs(long(h.box, 0) - long(h.box, 2)) < 1 && long(h.box, 0) < 60).map((h) => [mid(h.box, 0), mid(h.box, 2)] as const)));
  const out = trays.flatMap((t, n): Chest[] => {
    if (!t.box.length) return [];
    const shell = hull(t.box.map(box));
    const gear = hull([shell, ...t.rails.flat().map(box)]);
    const zone: [number, number] = t.front.length ? ((b) => [b[0][2], b[1][2]] as [number, number])(hull(t.front.map(box))) : [shell[0][2], shell[1][2]];
    const sides = ([0, 1] as const).map((e) => boards.reduce<[number, number]>(([best, near], k) => {
      const b = box(k);
      const gap = e ? b[0][0] - shell[1][0] : shell[0][0] - b[1][0];
      return upright(bodies[k]!, b) && gap > -1 && gap < ASIDE && gap < near && lap(b, shell, 1) > 0.3 * long(shell, 1) && b[0][2] < shell[0][2] + 1 && b[1][2] > shell[1][2] - 1 ? [k, gap] : [best, near];
    }, [-1, Infinity])[0]) as [number, number];
    const lid = t.front.length ? undefined : leaves.flat().find((k) => { const b = box(k); return b[1][1] <= shell[0][1] + 5 && b[1][1] > shell[0][1] - 3 && lap(b, shell, 0) > 0.5 * long(shell, 0) && lap(b, shell, 2) > 0.5 * long(shell, 2); });
    // 통과 옆판 사이나 통의 밑에 레일로 알아보지 못한 것이 있으면 서랍만 옮길 수 없다: 레일을 단 덧댐목, 철물로 세지 않은 밑 레일
    const mine = new Set([...t.front, ...t.box, ...t.rails.flat(), ...t.grips.flat()]);
    const prop = sides.some((k) => k < 0) ? undefined : bodies.findIndex((b, k) => {
      if (mine.has(k) || b.gone || sides.includes(k)) return false;
      const q = box(k);
      if (lap(q, shell, 1) < 20) return false;
      const beside = ([0, 1] as const).some((e) => (e ? q[0][0] > shell[1][0] - 1 && q[1][0] < box(sides[1])[0][0] + 1 : q[1][0] < shell[0][0] + 1 && q[0][0] > box(sides[0])[1][0] - 1)) && Math.min(q[1][2], zone[1]) - Math.max(q[0][2], zone[0]) > 5;
      return beside || (Math.abs(q[1][2] - shell[0][2]) < 1 && lap(q, shell, 0) > 1 && long(q, 0) < 0.3 * long(shell, 0));
    });
    const held: Chest['held'] = prop !== undefined && prop >= 0 ? { why: 'post', j: bodies[prop]!.i, by: 0 } : lid !== undefined ? { why: 'lid', j: bodies[lid]!.i, by: 0 } : t.odd ? { why: 'frame', by: 0 } : sides.some((k) => k < 0) ? { why: 'wall', by: 0 } : t.box.some((k) => bodies[k]!.skew.some(Boolean)) ? { why: 'tilt', by: 0 } : undefined;
    return [{ ...t, n, zone, shell, gear, sides, claims: [], step: null, ...(held ? { held } : {}) }];
  });
  for (const c of out) {
    if (c.sides.some((k) => k < 0)) continue;
    const back = c.front.length ? hull(c.front.map(box))[1][1] : c.shell[0][1] - 5;
    // 앞판이 없는 서랍은 통의 위아래로 조금 더. 이웃한 통과의 가운데를 넘지 않는다
    let [z0, z1] = c.front.length ? [c.zone[0] - 5, c.zone[1] + 5] : [c.zone[0] - AROUND, c.zone[1] + AROUND];
    if (!c.front.length) for (const o of out) if (o !== c && lap(o.shell, c.shell, 0) > 0.5 * long(c.shell, 0)) { if (o.shell[1][2] <= c.shell[0][2] + 1) z0 = Math.max(z0, (o.shell[1][2] + c.shell[0][2]) / 2); if (o.shell[0][2] >= c.shell[1][2] - 1) z1 = Math.min(z1, (o.shell[0][2] + c.shell[1][2]) / 2); }
    const rails = c.rails.flat().map(box);
    const own = c.sides.flatMap((k, e) => {
      const b = box(k);
      const near = holesOf(k).filter((h) => (e ? h.box[0][0] < b[0][0] + 0.1 : h.box[1][0] > b[1][0] - 0.1) && ((mid(h.box, 2) > z0 && mid(h.box, 2) < z1 && mid(h.box, 1) > back - 1 && mid(h.box, 1) < c.shell[1][1] + 60) || rails.some((r) => meet(r, h.box, 0.5))) && !boards.some((q) => q !== k && within(box(q), b, e as 0 | 1) && meet(box(q), h.box, 0.5)));
      const runs = new Map(near.map((h) => [h, runOf(h, holesOf(k))] as const));
      // 줄 구멍은 앞뒤로 늘어선 증거가 아니다: 줄이 받침의 구멍과 같은 높이를 지나가면 받침까지 레일의 것으로 보아 서랍과 함께 옮겼다
      const line = (h: Hole): boolean => near.some((q) => !runs.get(q) && Math.abs(mid(q.box, 2) - mid(h.box, 2)) < 0.6 && Math.abs(mid(q.box, 1) - mid(h.box, 1)) >= RUN);
      const face = e ? b[0][0] : b[1][0];
      /** 컵의 높이를 사이에 두고 마주 본 구멍들 */
      const twins = (h: Hole): Hole[] => (mid(h.box, 1) < b[0][1] + REACH ? cups.flatMap(([x, z]) => (Math.abs(x - face) < ASIDE + 20 && Math.abs(z - mid(h.box, 2)) <= PLATE ? holesOf(k).filter((q) => q !== h && Math.abs(mid(q.box, 1) - mid(h.box, 1)) < 1 && Math.abs(mid(q.box, 2) + mid(h.box, 2) - 2 * z) < 1.5) : [])) : []);
      /** 그 높이에 레일의 앞 구멍이 따로 있나: 받침의 구멍이 레일의 줄과 꼭 같은 높이에 온 것이다 */
      const spare = (h: Hole): boolean => near.some((q) => q !== h && !runs.get(q) && Math.abs(mid(q.box, 2) - mid(h.box, 2)) < 0.6 && Math.abs(mid(q.box, 1) - mid(h.box, 1)) < RUN && !twins(q).length);
      /** 레일의 것이 분명한 구멍: 앞뒤로 늘어섰거나, 가운데가 그린 레일에 가렸다 */
      const sure = (h: Hole): boolean => (line(h) && !spare(h)) || rails.some((r) => ([1, 2] as const).every((c) => mid(h.box, c) > r[0][c] && mid(h.box, c) < r[1][c]) && meet(r, h.box, 0.5));
      // 짝의 하나라도 레일의 것이면 받침이 아니다: 레일의 두 줄이 우연히 컵을 사이에 둘 수 있다
      const plate = (h: Hole): boolean => !sure(h) && twins(h).some((q) => !sure(q));
      return near.filter((h) => !plate(h)).map((h) => ({ h, e, run: runs.get(h)! }));
    });
    /** 맞은편 판의 같은 자리에도 있나. 칸막이를 뚫고 나온 이웃 칸의 구멍은 짝이 없다 */
    const paired = ({ h, e }: (typeof own)[number]): boolean => own.some((x) => x.e !== e && Math.abs(mid(x.h.box, 1) - mid(h.box, 1)) < 1 && Math.abs(mid(x.h.box, 2) - mid(h.box, 2)) < 1);
    const through = ({ h }: (typeof own)[number]): boolean => long(h.box, 0) > long(box(h.k), 0) - 0.1;
    const apart = own.filter((x) => !x.run && (paired(x) || !through(x)));
    // 따로 낸 구멍이 있으면 그것이 레일의 것이고, 거기 지나가는 줄 구멍은 그대로 둔다
    if (apart.length) c.claims = apart.map((x) => x.h);
    else {
      const rows = own.filter((x) => x.run);
      const touched = rows.filter((x) => rails.some((r) => meet(r, x.h.box, 0.5)));
      if (rows.length) [c.claims, c.step] = [(touched.length ? touched : rows.filter((x) => mid(x.h.box, 2) > c.shell[0][2] - 1 && mid(x.h.box, 2) < c.shell[1][2] + 1)).map((x) => x.h), rows[0]!.run!.step];
    }
  }
  return out;
}
/** 밑에서 위로 쌓인 서랍들과, 사이마다의 가로대 */
export interface Pile { chests: Chest[]; sides: [number, number]; beams: number[][]; held?: InsideHalt }
export function pilesOf(room: Room, chests: readonly Chest[]): Pile[] {
  const { box, bodies, boards } = room;
  const by = new Map<string, Chest[]>();
  for (const c of chests) if (c.sides.every((k) => k >= 0)) { const key = `${c.sides.join()} ${c.front.length > 0}`; by.set(key, [...(by.get(key) ?? []), c]); }
  return [...by.values()].flatMap((l) => {
    l.sort((a, b) => a.zone[0] - b.zone[0]);
    const out: Pile[] = [];
    for (const c of l) {
      const last = out.at(-1);
      const under = last?.chests.at(-1);
      const open = under ? c.zone[0] - under.zone[1] : Infinity;
      const between = under ? boards.filter((k) => { const b = box(k); return !upright(bodies[k]!, b) && lap(b, c.shell, 0) > 0.8 * long(c.shell, 0) && b[0][2] > under.shell[1][2] - 1 && b[1][2] < c.shell[0][2] + 1 && lap(b, hull([under.shell, c.shell]), 1) > -60; }).sort((p, q) => box(p)[0][1] - box(q)[0][1]) : [];
      if (!last || open < -1 || (c.front.length ? open > GAP : open > APART || between.length)) out.push({ chests: [c], sides: c.sides, beams: [] });
      else { last.chests.push(c); last.beams.push(between); }
    }
    for (const p of out) {
      const wrong = p.chests.find((c) => c.held);
      const i = (c: Chest): number => bodies[c.front[0] ?? c.box[0]!]!.i;
      if (wrong) p.held = { ...wrong.held!, i: i(wrong) };
      else { const odd = p.beams.findIndex((b) => b.length !== p.beams[0]!.length); if (odd >= 0) p.held = { why: 'beam', i: i(p.chests[odd + 1]!), by: 0 }; }
    }
    return out;
  });
}
/** 화면에 줄 것. 높이는 가구의 밑에서, 가로는 왼쪽 끝에서 */
export function toldOf(room: Room, chests: readonly Chest[], piles: readonly Pile[], [X0, Z0]: readonly [number, number]): { drawers: InsideDrawer[]; stacks: InsideStack[] } {
  const { bodies, box } = room;
  const no = (k: number): number => bodies[k]!.i;
  const drawers = chests.map((c): InsideDrawer => ({
    n: c.n, i: no(c.front[0] ?? c.box[0]!), z: c.zone[0] - Z0, tall: c.zone[1] - c.zone[0], box: [c.shell[0][2] - Z0, c.shell[1][2] - Z0], size: [long(c.shell, 0), long(c.shell, 1), long(c.shell, 2)], gaps: c.sides.every((k) => k >= 0) ? [c.shell[0][0] - box(c.sides[0])[1][0], box(c.sides[1])[0][0] - c.shell[1][0]] : [0, 0],
    joint: c.step !== null ? 'row' : c.claims.length ? 'bore' : 'none', holes: c.claims.length, rails: c.rails.length, grips: c.grips.length, ...(c.step === null ? {} : { step: c.step }), ...(c.front.length ? {} : { nose: true as const }),
  }));
  const fronts = [...chests.filter((c) => c.front.length).map((c) => hull(c.front.map(box))), ...room.leaves.filter((l) => l.length).map((l) => hull(l.map(box)))];
  const stacks = piles.map((p): InsideStack => {
    const [low, top] = [p.chests[0]!, p.chests.at(-1)!];
    const gaps = p.chests.slice(1).map((c, k) => c.zone[0] - p.chests[k]!.zone[1]);
    // 하나뿐이면 위아래에 나란한 문과의 틈
    if (!gaps.length && low.front.length) { const own = hull(low.front.map(box)); for (const f of fronts) for (const v of [f[0][2] - own[1][2], own[0][2] - f[1][2]]) if (v > 0 && v <= 12 && lap(f, own, 0) > 0.5 * Math.min(long(f, 0), long(own, 0))) gaps.push(v); }
    const sorted = [...gaps].sort((a, b) => a - b);
    /** 가장 많은 틈(반올림하지 않고 곁의 것과 견준다) */
    const usual = sorted.reduce<{ v: number; n: number }>((m, v) => { const n = sorted.filter((w) => Math.abs(w - v) < 0.06).length; return n > m.n ? { v, n } : m; }, { v: 0, n: 0 });
    const x = low.front.length ? hull(low.front.map(box)) : low.shell;
    return {
      left: no(p.sides[0]), right: no(p.sides[1]), drawers: p.chests.map((c) => c.n), at: [x[0][0] - X0, x[1][0] - X0, low.zone[0] - Z0, top.zone[1] - Z0], gap: sorted.length ? usual.v : null, ...(sorted.length && sorted.at(-1)! - sorted[0]! > 0.1 && low.front.length ? { mixed: [sorted[0]!, sorted.at(-1)!] as [number, number] } : {}),
      beams: p.beams[0]?.length ?? 0, bars: p.beams.flat().map(no), ...(p.held ? { held: p.held } : {}),
    };
  });
  return { drawers, stacks };
}

/** 통의 뒤를 막는 판까지: 그 자리의 뒤에 선 얇은 판의 앞면 가운데 가장 앞의 것 */
function backOf({ bodies, box, boards }: Pick<Room, 'bodies' | 'box' | 'boards'>, [l, r]: readonly [number, number], from: number, [z0, z1]: readonly [number, number]): { k: number; y: number } | null {
  return boards.reduce<{ k: number; y: number } | null>((m, k) => { const b = box(k); const thin = (x: Body): boolean => x.still[1] && !x.still[2]; return thin(bodies[k]!) && b[0][1] > from && Math.min(b[1][0], box(r)[0][0]) - Math.max(b[0][0], box(l)[1][0]) > 5 && Math.min(b[1][2], z1) - Math.max(b[0][2], z0) > 5 && (!m || b[0][1] < m.y) ? { k, y: b[0][1] } : m; }, null);
}
/** 통의 앞을 막고 선 판인가: 겹친 높이 */
const blocks = (shell: Box, b: Box): number => (lap(shell, b, 0) > 1 && b[1][1] <= shell[0][1] + EPS ? lap(shell, b, 2) : 0);
/** 앞판을 뚫은 구멍(손잡이 나사)의 바로 뒤를 통의 널이 막은 만큼: 그 널에 맞는 구멍이 없는 것 */
function shutBy(parts: Tray, at: (k: number) => Box, holes: (k: number) => Hole[]): { k: number; by: number } {
  let worst = { k: -1, by: 0 };
  for (const f of parts.front) for (const h of holes(f)) {
    const b = at(f);
    if (long(h.box, 1) < long(b, 1) - 0.1) continue;
    for (const k of parts.box) { const p = at(k); const by = Math.min(lap(p, h.box, 0), lap(p, h.box, 2)); if (p[0][1] < b[1][1] + NOSE && by > worst.by && !holes(k).some((x) => x.box[0][1] < p[0][1] + 0.1 && ([0, 2] as const).every((c) => Math.abs(mid(x.box, c) - mid(h.box, c)) < 1))) worst = { k, by }; }
  }
  return worst;
}

/** inside.ts가 빌려주는 것 */
export interface Tools {
  sight: Sight;
  mm: number;
  halt: (why: InsideHalt['why'], i: number, by?: number, j?: number) => void;
  stops: Resized['report']['stops'];
  /** 부품 하나를 베껴 새 번호와 노드를 준다 */
  birth: (from: Body) => Body;
  copied: (b: Body) => Body;
  plant: (from: Body, ids: readonly number[], to: Body, by: V3) => number[] | 'face' | 'deep';
  drop: (k: number, ids: readonly number[]) => void;
  mark: (k: number, ids: readonly number[]) => void;
  tell: (k: number, what: 'moved' | 'made' | 'shut') => void;
  /** 처음의 삼각형 */
  drawn: readonly Float64Array[];
  /** 640차: 선반마다 그 두 판과, 딸린 것까지의 네모 */
  shelves: readonly { i: number; sides: readonly [number, number]; box: Box }[];
}
export interface Guest { room: Room; chests: Chest[]; drawn: readonly Float64Array[] }
/** 본보기의 구멍 하나가 놓일 데 */
interface Hung { h: Hole; from: Body; host: number; by: V3; l: Live }
interface Live { c: Chest | null; /** 더한 것이면 본보기 */ like: Chest; room: Room; drawn: readonly Float64Array[]; parts: Tray; zone: [number, number]; /** 통이 본보기의 자리에서 옮겨 갈 만큼 */ up: number; /** 640차: 통의 위 끝이 밑에서 더 올라갈 만큼 */ grow: number; dz: number; slip: number; sides: [number, number]; /** 본보기에서 처음부터 통의 앞을 막던 만큼과, 앞널이 손잡이 나사의 자리를 막던 만큼 */ was: { blocked: number; shut: number } }
/** 서랍의 몫 하나: inside.ts의 걸음마다 불린다 */
export class Restack {
  /** 가로대를 옮기고 빼고 더할 것: inside.ts가 선반처럼 다룬다 */
  readonly lifts: InsideAsk['lifts'] = [];
  readonly drops: number[] = [];
  readonly adds: InsideAsk['adds'] = [];
  private readonly live: Live[] = [];
  private readonly gone: Chest[] = [];
  private readonly hung: Hung[] = [];
  /** 옮기거나 새로 낸 레일의 구멍 */
  private readonly drilled: { k: number; ids: number[]; who: number; e: 0 | 1 }[] = [];
  /** 더한 부품 → 본보기의 부품과 그 서랍 */
  private readonly from = new Map<number, { p: number; l: Live }>();

  constructor(private readonly bodies: Body[], private readonly room: Room, private readonly chests: readonly Chest[], piles: readonly Pile[], guests: readonly Guest[], ask: NonNullable<InsideAsk['stacks']>, [, Z0]: readonly [number, number], private readonly t: Tools, ways: readonly Doorway[] = []) {
    const no = (k: number): number => bodies[k]!.i;
    const head = (c: Chest): number => no(c.front[0] ?? c.box[0]!);
    for (const s of ask) {
      const had = new Set(s.drawers.flatMap((d) => (d.n === null ? [] : [d.n])));
      const way = s.door === undefined ? null : ways[s.door];
      const pile = way ? null : piles.find((p) => p.chests.some((c) => c.n === s.at));
      if (!pile && !way) { t.halt('wall', bodies[0]!.i); continue; }
      if (pile?.held) { t.halt(pile.held.why, pile.held.i, pile.held.by, pile.held.j); continue; }
      if (way?.held) { t.halt(way.held.why, no(way.gone[0]!), way.held.by, way.held.j); continue; }
      if (way) this.doors.push(way);
      const { chests: old, beams, sides } = pile ?? { chests: [], beams: [], sides: way!.sides };
      for (const c of old) if (!had.has(c.n)) this.gone.push(c);
      // ── 가로대: 틈의 가운데에서 잰 자리를 지킨다 ──
      const centre = (a: readonly [number, number], b: readonly [number, number]): number => (a[1] + b[0]) / 2;
      const zones = s.drawers.map((d): [number, number] => [Z0 + d.z, Z0 + d.z + d.tall]);
      const off = beams.map((l, j) => l.map((k) => mid(room.box(k), 2) - centre(old[j]!.zone, old[j + 1]!.zone)));
      for (let j = 0; j < Math.max(zones.length - 1, beams.length); j++) {
        const at = j + 1 < zones.length ? centre(zones[j]!, zones[j + 1]!) : null;
        if (j < beams.length) beams[j]!.forEach((k, e) => { if (at === null) this.drops.push(no(k)); else this.lifts.push({ i: no(k), by: at + off[j]![e]! - mid(room.box(k), 2) }); });
        else if (at !== null) beams.at(-1)?.forEach((k, e) => this.adds.push({ like: no(k), left: no(sides[0]), right: no(sides[1]), z: at + off.at(-1)![e]! - long(room.box(k), 2) / 2 - Z0, name: '' }));
      }
      // ── 서랍 ──
      const model = old[0];
      const face = way ? way.zone : model!.front.length ? hull(model!.front.map(room.box)) : null;
      /** 통이 설 자리의 좌우: 위아래의 앞판을 찾는 데 쓴다 */
      const span = model ? model.shell : way!.zone;
      s.drawers.forEach((d, slot) => {
        const own = d.n === null ? null : old.find((c) => c.n === d.n);
        const guest = d.like[0] < 0 ? null : guests[d.like[0]];
        const like = own ?? (guest ? guest.chests : chests).find((c) => c.n === d.like[1]);
        if (own === undefined || !like) return t.halt('wall', model ? head(model) : no(way!.gone[0]!));
        const r = own || !guest ? room : guest.room;
        if (!own && (like.held || !!like.front.length !== !!face)) return t.halt(like.held?.why ?? 'plain', r.bodies[like.front[0] ?? like.box[0]!]!.i, 0);
        const zone = zones[slot]!;
        const dz = zone[0] - like.zone[0];
        const grow = d.box === undefined ? 0 : d.box - long(like.shell, 2);
        /** 통과 그린 레일의 밑과 위 */
        const gear: [number, number] = [like.gear[0][2], Math.max(like.shell[1][2] + grow, like.gear[1][2] > like.shell[1][2] + EPS ? like.gear[1][2] : -Infinity)];
        const l: Live = { c: own, like, room: r, drawn: own || !guest ? t.drawn : guest.drawn, parts: like, zone, up: dz, grow, dz, slip: 0, sides, was: { blocked: r.boards.reduce((m, k) => Math.max(m, blocks(like.shell, r.box(k))), 0), shut: shutBy(like, r.box, r.holesOf).by } };
        if (!like.front.length && Math.abs(zone[1] - zone[0] - like.zone[1] + like.zone[0] - grow) > 0.05) return t.halt('tray', head(like), Math.abs(zone[1] - zone[0] - like.zone[1] + like.zone[0] - grow));
        // 줄 구멍에 단 레일: 간격의 배수만큼만
        const inner = ([0, 1] as const).map((e) => (e ? room.box(sides[1])[0][0] - r.box(like.sides[1])[0][0] : room.box(sides[0])[1][0] - r.box(like.sides[0])[1][0])) as [number, number];
        const dy = own ? 0 : face ? face[1][1] - hull(like.front.map(r.box))[1][1] : model!.shell[0][1] - like.shell[0][1];
        if (like.step !== null) {
          const fits = like.claims.length ? this.rowed(like, sides, dz, dy, s.snap ? this.reach(zones, slot, gear, span) : null) : 0;
          if (fits === null) return t.halt('raster', head(like), this.off);
          l.slip = fits;
          l.up = dz + fits;
        } else if (!own) for (const h of like.claims) { const e = h.k === like.sides[0] ? 0 : 1; this.hung.push({ h, from: t.copied(r.bodies[h.k]!), host: sides[e], by: [inner[e], dy, dz], l }); }
        if (!own && !like.claims.length && !like.rails.length && model?.claims.length) return t.halt('plain', r.bodies[like.front[0] ?? like.box[0]!]!.i, 0);
        // 레일을 달 판이 거기까지 있나
        const short = sides.reduce((m, k) => Math.max(m, room.box(k)[0][2] - like.shell[0][2] - l.up, like.shell[1][2] + grow + l.up - room.box(k)[1][2]), 0);
        if (short > 1) return t.halt('wall', r.bodies[like.front[0] ?? like.box[0]!]!.i, short, no(sides[0]));
        // 통이 위아래의 앞판 사이로 나오나: 처음보다 더 걸친 만큼
        const [under, over] = this.edges(zones, slot, span);
        const lack = Math.max(under - gear[0] - l.up, gear[1] + l.up - over);
        const was = this.lack0(own || !guest ? chests : guest.chests, like);
        if (lack > Math.max(0, was) + 0.05) return t.halt('tray', r.bodies[like.front[0] ?? like.box[0]!]!.i, lack);
        if (way) {
          // 깊이는 본보기 그대로다: 칸이 얕으면 모자란 만큼
          const end = like.gear[1][1] + dy;
          const back = backOf(room, sides, way.zone[1][1] + 30, [gear[0] + l.up, gear[1] + l.up]);
          if (back && end > back.y + 0.05) return t.halt('back', r.bodies[like.front[0] ?? like.box[0]!]!.i, end - back.y, no(back.k));
          const proud = way.zone[0][1] - hull(like.front.map(r.box))[0][1] - dy;
          if (Math.abs(proud) > 0.1 && !this.proud.some((x) => x.i === r.bodies[like.front[0]!]!.i)) this.proud.push({ i: r.bodies[like.front[0]!]!.i, by: proud });
          if (!like.claims.length) this.bare.add(r.bodies[like.front[0]!]!.i);
          // 새 서랍이 지나가는 높이의 선반은 함께 뺀다
          for (const x of t.shelves) if (x.sides[0] === sides[0] && x.sides[1] === sides[1] && Math.min(x.box[1][2], gear[1] + l.up) - Math.max(x.box[0][2], gear[0] + l.up) > 0.05 && !this.drops.includes(x.i)) this.drops.push(x.i);
        }
        this.live.push(l);
        if (s.top) this.go.add(l);
        if (!own) this.copy(l, inner, face, dy);
      });
    }
    // 높이는 통은 먼저: 사본을 모두 베낀 다음이다
    this.tall((l) => l.grow > 0);
    // 건드리지 않는 서랍도 제 구멍을 쥔다
    const moved = new Map(this.live.flatMap((l) => (l.c ? [[l.c, l.up] as const] : [])));
    for (const c of [...moved.keys()]) for (const h of c.step === null ? c.claims : []) for (const o of chests) if (o !== c && o.claims.some((x) => x.k === h.k && x.ids[0] === h.ids[0]) && !this.gone.includes(o) && Math.abs((moved.get(o) ?? 0) - moved.get(c)!) > EPS) t.halt('both', no(h.k), moved.get(c)!, head(o));
  }
  /** 640차: 떼어 낼 문들과, 새 앞판의 앞면이 문의 앞면보다 나온 만큼(본보기마다) */
  private readonly doors: Doorway[] = [];
  readonly proud: { i: number; by: number }[] = [];
  /** 레일의 구멍이 없는 본보기(앞판). 옆판에 낼 구멍을 모르므로 내지 않았다고 말한다 */
  readonly bare = new Set<number>();
  /** 640차: 통의 높이를 바꾼 서랍들 */
  readonly talls: { i: number; was: number; now: number; near: number | null }[] = [];
  private tall(of: (l: Live) => boolean): void {
    for (const l of this.live) if (Math.abs(l.grow) > EPS && of(l)) {
      const { near } = boxTall(this.bodies, l.parts, l.grow, this.go.has(l), this.t);
      this.talls.push({ i: this.told(this.bodies[l.parts.front[0] ?? l.parts.box[0]!]!.i), was: long(l.like.shell, 2), now: long(l.like.shell, 2) + l.grow, near });
    }
  }
  /** 통의 위쪽 구멍이 위 끝을 따라갈 서랍 */
  private readonly go = new Set<Live>();
  private off = 0;
  /** 통만 줄 구멍에 맞춘 서랍: 앞판에서 옮겨 간 만큼 */
  get slips(): { i: number; by: number }[] { return this.live.flatMap((l) => (Math.abs(l.slip) > EPS ? [{ i: this.told(this.bodies[l.parts.front[0] ?? l.parts.box[0]!]!.i), by: l.slip }] : [])); }
  /** 위아래의 앞판이 차지한 데: 통은 그 사이로 나온다. 줄의 끝에서는 거기 나란한 문이나 다른 서랍 */
  private edges(zones: readonly (readonly [number, number])[], slot: number, span: Box): [number, number] {
    const z = zones[slot]!;
    const others = [...this.room.leaves.filter((l) => l.length).map((l) => hull(l.map(this.room.box))), ...this.chests.filter((c) => c.front.length).map((c) => hull(c.front.map(this.room.box)))].filter((f) => f[0][2] >= zones.at(-1)![1] - 1 || f[1][2] <= zones[0]![0] + 1).filter((f) => lap(f, span, 0) > 5);
    const [up, down] = [others.filter((f) => f[0][2] >= z[1] - 1).map((f) => f[0][2]), others.filter((f) => f[1][2] <= z[0] + 1).map((f) => f[1][2])];
    return [slot ? zones[slot - 1]![1] : down.reduce((m, v) => Math.max(m, v), -Infinity), slot + 1 < zones.length ? zones[slot + 1]![0] : up.reduce((m, v) => Math.min(m, v), Infinity)];
  }
  /** 본보기가 처음부터 걸쳐 있던 만큼 */
  private lack0(chests: readonly Chest[], c: Chest): number {
    const mine = chests.filter((o) => o !== c && o.front.length > 0 === c.front.length > 0 && lap(o.shell, c.shell, 0) > 5);
    return mine.reduce((m, o) => (o.zone[0] >= c.zone[1] - 1 ? Math.max(m, c.gear[1][2] - o.zone[0]) : o.zone[1] <= c.zone[0] + 1 ? Math.max(m, o.zone[1] - c.gear[0][2]) : m), 0);
  }
  /** 통만 구멍에 맞출 때 갈 수 있는 데(통이 옮겨 갈 만큼의 처음과 끝) */
  private reach(zones: readonly (readonly [number, number])[], slot: number, gear: readonly [number, number], span: Box): [number, number] { const [a, b] = this.edges(zones, slot, span); return [a - gear[0], b - gear[1]]; }
  /** 줄 구멍에서 레일이 놓일 데: 통이 더 옮겨 갈 만큼(맞으면 0). 맞지 않으면 null이고 off에 벗어난 만큼 */
  private rowed(like: Chest, sides: [number, number], dz: number, dy: number, snap: [number, number] | null): number | null {
    /** 그 구멍이 dz에서 가장 가까운 줄 구멍까지 더 갈 만큼들 */
    const ways = like.claims.map((h) => {
      const e = h.k === like.sides[0] ? 0 : 1;
      const b = this.room.box(sides[e]);
      return this.room.holesOf(sides[e]).filter((q) => (e ? q.box[0][0] < b[0][0] + 0.1 : q.box[1][0] > b[1][0] - 0.1) && Math.abs(mid(q.box, 1) - mid(h.box, 1) - dy) < 0.5 && Math.abs(long(q.box, 2) - long(h.box, 2)) < 0.3).map((q) => mid(q.box, 2) - mid(h.box, 2) - dz);
    });
    // 그린 레일이면 거기 닿은 구멍이, 그리지 않았으면 어느 구멍에 달았는지 모르므로 통의 옆에 있던 구멍이 모두 새 자리에도 있어야 한다: 줄의 끝을 넘으면 레일을 달 데가 없을 수 있다
    const good = (v: number): boolean => ways.every((l) => l.some((w) => Math.abs(w - v) < 0.3));
    const list = [...new Set(ways.flat())].sort((a, b) => Math.abs(a) - Math.abs(b));
    const near = list.find(good);
    this.off = near === undefined ? 0 : 0 - near;
    if (near !== undefined && Math.abs(near) <= 0.3) return 0;
    if (!snap) return null;
    return list.find((v) => good(v) && dz + v >= snap[0] - 0.05 && dz + v <= snap[1] + 0.05) ?? null;
  }
  /**
   * 본보기를 베껴 그 줄의 폭에 맞춘다: 통과 레일은 양옆의 틈을, 앞판은 그 줄의 앞판을 따른다. 손잡이의 구멍은 묶음째 앞판에서의 자리를, 앞판을 통에 박는 구멍은 통의 짝을, 손잡이 나사가 지나는 앞널의 구멍은 손잡이를 따라간다
   */
  private copy(l: Live, inner: [number, number], face: Box | null, dy: number): void {
    const { t } = this;
    const { like, room: r } = l;
    type Ends = readonly [number, number];
    /** 두 끝에서 같은 거리면 가운데를, 아니면 가까운 끝을 */
    const along = (x: Box, [lo, hi]: Ends, to: Ends, twin = false): number => { const [p, q] = [x[0][0] - lo, hi - x[1][0]]; return Math.abs(p - q) <= 2 && !twin ? (to[0] + to[1]) / 2 : p < q ? to[0] : to[1]; };
    const f0 = like.front.length ? hull(like.front.map(r.box)) : null;
    const ref: Ends = [like.shell[0][0], like.shell[1][0]];
    const [fr, ft]: [Ends, Ends] = f0 && face ? [[f0[0][0], f0[1][0]], [face[0][0] - f0[0][0], face[1][0] - f0[1][0]]] : [ref, inner];
    const wide = (k: number): boolean => { const b = r.box(k); return r.bodies[k]!.row >= 0 && !r.bodies[k]!.still[0] && b[0][0] - ref[0] < 60 && ref[1] - b[1][0] < 60; };
    const span = (k: number): Ends => [r.box(k)[0][0], r.box(k)[1][0]];
    // ── 손잡이의 구멍: 앞판을 뚫은 것. 같은 높이나 같은 줄에 나란한 같은 것은 한 손잡이다 ──
    const back = f0 ? f0[1][1] : 0;
    const bores = like.front.flatMap((k) => r.holesOf(k).filter((h) => long(h.box, 1) > long(r.box(k), 1) - 0.1));
    const sets: Hole[][] = [];
    for (const h of bores) { const near = sets.find((s) => s.some((q) => ([0, 2] as const).every((c) => Math.abs(long(q.box, c) - long(h.box, c)) < 0.2) && ([[0, 2], [2, 0]] as const).some(([c, o]) => Math.abs(mid(q.box, c) - mid(h.box, c)) < 0.5 && Math.abs(mid(q.box, o) - mid(h.box, o)) <= GRIP))); if (near) near.push(h); else sets.push([h]); }
    const held = sets.map((s) => { const box = hull(s.map((h) => h.box)); return { box, by: along(box, fr, ft) }; });
    const same = (a: Box, b: Box): boolean => ([0, 2] as const).every((c) => Math.abs(mid(a, c) - mid(b, c)) < 1);
    const gripOf = (x: Box): number | null => { const n = sets.findIndex((s) => s.some((h) => same(h.box, x))); return n < 0 ? null : held[n]!.by; };
    const inBox = (k: number, x: Box): number => (x[0][1] < back + NOSE ? gripOf(x) : null) ?? (wide(k) ? along(x, span(k), inner) : along(r.box(k), ref, inner));
    const inFront = (k: number, x: Box): number => {
      if (long(x, 1) > long(r.box(k), 1) - 0.1) return gripOf(x) ?? along(x, fr, ft);
      for (const p of like.box) for (const h of r.holesOf(p)) if (h.box[0][1] < back + NOSE && same(h.box, x)) return inBox(p, h.box);
      return along(x, span(k), ft);
    };
    const seat = (ks: readonly number[], from: Ends, to: Ends, hole: ((k: number, x: Box) => number) | null): number[] => ks.map((k) => {
      const out = t.birth(r.bodies[k]!);
      const n = this.bodies.push(out) - 1;
      this.from.set(n, { p: k, l });
      const b = r.box(k);
      const len = out.pts.length;
      const x = new Float64Array(len).fill(hole ? along(b, from, to) : (held.find((h) => h.box[0][0] > b[0][0] - 2 && h.box[1][0] < b[1][0] + 2 && h.box[0][2] > b[0][2] - 2 && h.box[1][2] < b[1][2] + 2)?.by ?? along(b, from, to)));
      if (hole && wide(k)) {
        const [lo, hi] = span(k);
        out.pts.forEach((p, i) => { x[i] = p[0] - lo < hi - p[0] ? to[0] : to[1]; });
        loopsOf(out);
        const feats = featuresOf(out, n, 0, [lo, hi]);
        feats.forEach((f, i) => { const twin = feats.some((g, j) => j !== i && g.comp === f.comp && !g.main); const by = f.end >= 0 ? to[f.end as 0 | 1] : twin || f.main ? along(f.box, [lo, hi], to, twin) : hole(k, f.box); for (const p of f.ids) x[p] = by; });
      }
      if (x.some((v) => Math.abs(v) > EPS)) shiftAll([out], [x], 0, t.stops);
      if (Math.abs(dy) > EPS) shiftAll([out], [new Float64Array(len).fill(dy)], 1, t.stops);
      if (Math.abs(l.dz) > EPS) shiftAll([out], [new Float64Array(len).fill(l.dz)], 2, t.stops);
      return n;
    });
    l.parts = { front: seat(like.front, fr, ft, inFront), box: seat(like.box, ref, inner, inBox), rails: like.rails.map((x) => seat(x, ref, inner, null)), grips: like.grips.map((x) => seat(x, fr, ft, null)) };
  }
  /** 뺀 서랍과 문: 부품을 걷어 내고 구멍을 메운다. 줄 구멍과, 남은 서랍이나 문이 함께 쓰는 것은 둔다 */
  clear(): void {
    const stay = this.chests.filter((c) => !this.gone.includes(c));
    const shut = new Set<readonly number[]>();
    for (const c of this.gone) {
      for (const k of [...c.front, ...c.box, ...c.rails.flat(), ...c.grips.flat()]) this.bodies[k]!.gone = true;
      if (c.step === null) for (const h of c.claims) if (!shut.has(h.ids) && !stay.some((o) => o.claims.some((x) => x.k === h.k && x.ids[0] === h.ids[0]))) { shut.add(h.ids); this.t.drop(h.k, h.ids); this.t.tell(h.k, 'shut'); }
    }
    // 칸막이를 뚫고 함께 쓰던 구멍: 그 문들을 한 번에 모두 떼면 남길 까닭이 없다
    const off = new Set(this.doors.flatMap((d) => d.doors));
    for (const d of this.doors) {
      for (const k of d.gone) this.bodies[k]!.gone = true;
      for (const h of [...d.plates, ...d.common.flatMap((c) => (c.doors.every((n) => off.has(n)) ? [c.h] : []))]) { if (shut.has(h.ids)) continue; shut.add(h.ids); this.t.drop(h.k, h.ids); this.t.tell(h.k, 'shut'); }
    }
  }
  /** 꼭짓점마다 위아래로 옮길 만큼을 더한다. lift: 옆판의 구멍 하나 */
  shift(shifts: (Float64Array | null)[], lift: (h: Hole, by: number, side: number) => void): void {
    const { bodies, t } = this;
    const no = (l: readonly number[]): number[] => l.map((k) => bodies[k]!.i);
    const put = (k: number, by: number): void => { const s = (shifts[k] ??= new Float64Array(bodies[k]!.pts.length)); for (let i = 0; i < s.length; i++) s[i]! += by; };
    const faces = this.live.flatMap((l) => {
      const { front, box, rails, grips } = l.parts;
      // 더한 것은 이미 제자리에 베꼈다
      const [lo, up] = l.c ? [l.dz, l.up] : [0, l.slip];
      if (!front.length) { for (const k of [...box, ...rails.flat(), ...grips.flat()]) put(k, up); return []; }
      return [{ i: bodies[front[0]!]!.i, by: [0, 0, lo, lo + l.zone[1] - l.zone[0] - l.like.zone[1] + l.like.zone[0]] as [number, number, number, number], hinges: [], grips: grips.map(no), box: { own: no(box), rails: rails.map(no), up } }];
    });
    const said: Pick<FaceReport, 'halts' | 'stops'> = { halts: [], stops: [] };
    const got = faceShifts(bodies, t.sight, t.mm, faces, said, true);
    for (const h of said.halts) t.halt(h.why === 'out' || h.why === 'bite' || h.why === 'both' ? h.why : 'hit', this.told(h.i), h.by, h.j === undefined ? undefined : this.told(h.j));
    for (const s of said.stops) t.stops.push({ ...s, ...(s.i === undefined ? {} : { i: this.told(s.i) }) });
    for (const h of got?.lost ?? []) { t.drop(h.k, h.ids); t.tell(h.k, 'shut'); }
    got?.shifts[1]!.forEach((s, k) => { if (!s) return; const had = shifts[k]; if (had) for (let i = 0; i < had.length; i++) had[i]! += s[i]!; else shifts[k] = s; });
    for (const l of this.live) if (l.c && l.like.step === null && Math.abs(l.up) > EPS) for (const h of l.c.claims) {
      if (this.drilled.some((x) => x.k === h.k && x.ids[0] === h.ids[0])) continue;
      this.drilled.push({ k: h.k, ids: h.ids, who: bodies[l.parts.box[0]!]!.i, e: l.sides.indexOf(h.k) as 0 | 1 });
      lift(h, l.up, l.sides.indexOf(h.k));
    }
  }
  /** 다시 낸 구멍이면 꼭짓점이 달라졌다 */
  again(k: number, first: number, ids: number[]): void { const x = this.drilled.find((d) => d.k === k && d.ids[0] === first); if (x) x.ids = ids; }
  private told(i: number): number { return this.bodies.find((b) => b.i === i)?.fresh?.like ?? i; }
  /** 더한 서랍의 구멍을 두 옆판에 낸다 */
  drill(): void {
    const { t, bodies, room } = this;
    this.tall((l) => l.grow < 0);
    for (const { h, from, host, by, l } of this.hung) {
      const own = { k: host, who: bodies[l.parts.box[0]!]!.i, e: l.sides.indexOf(host) as 0 | 1 };
      // 너머의 서랍이 칸막이를 뚫어 둔 꼭 같은 구멍이면 함께 쓴다: 이 서랍의 것이기도 하다
      const had = room.holesOf(host).find((q) => ([0, 1, 2] as const).every((c) => Math.abs(mid(q.box, c) - mid(h.box, c) - by[c]) < 0.1 && Math.abs(long(q.box, c) - long(h.box, c)) < 0.1));
      if (had) { this.drilled.push({ ...own, ids: had.ids }); continue; }
      // 판을 뚫은 구멍이면 바깥쪽 끝을 이 장의 판의 두께에 맞춘다(15 mm 장의 본보기를 18 mm 장에)
      const [b0, b1] = [boxOf(from.pts), room.box(host)];
      if (long(h.box, 0) > long(b0, 0) - 0.1) { const out = own.e ? 1 : 0; for (const i of h.ids) if (Math.abs(from.pts[i]![0] - b0[out][0]) < 0.1) from.pts[i]![0] = b1[out][0] - by[0]; }
      const got = t.plant(from, h.ids, bodies[host]!, by);
      if (typeof got === 'string') { t.halt(got, bodies[host]!.i); continue; }
      t.mark(host, got);
      t.tell(host, 'made');
      bodies[host]!.filled = true;
      this.drilled.push({ ...own, ids: got });
    }
  }
  /** 옮기거나 새로 낸 레일의 구멍이면, 그 판이 서랍의 어느 쪽인가 */
  railed(k: number, id: number): number[] { return this.drilled.flatMap((d) => (d.k === k && d.ids[0] === id ? [d.e] : [])); }
  /** 서랍의 부품인가 */
  owns(k: number): boolean { return this.from.has(k) || this.chests.some((c) => c.front.includes(k) || c.box.includes(k) || c.rails.some((x) => x.includes(k)) || c.grips.some((x) => x.includes(k))); }
  /** 두 부품이 처음부터 물려 있던 만큼. 더한 것은 본보기의 자리에서 본다 */
  before(k: number, o: number): number {
    const [a, b] = [this.from.get(k), this.from.get(o)];
    const { drawn } = this.t;
    const deep = (x?: Float64Array, y?: Float64Array): number => (x && y ? (overlap(x, y)?.deep ?? 0) : 0);
    if (a && b) return a.l === b.l ? deep(a.l.drawn[a.p], a.l.drawn[b.p]) : 0;
    if (!a && !b) return deep(drawn[k], drawn[o]);
    const [x, other] = a ? [a, o] : [b!, k];
    const e = x.l.sides.indexOf(other);
    return Math.max(x.l.room === this.room ? deep(drawn[x.p], drawn[other]) : 0, e < 0 ? 0 : deep(x.l.drawn[x.p], x.l.drawn[x.l.like.sides[e]!]));
  }
  /** 다 옮긴 다음: 레일의 구멍을 가로대나 선반의 끝이 덮나, 통의 앞을 몸통의 판이 막나 */
  check(now: readonly Box[], boards: readonly number[]): void {
    const { bodies, t } = this;
    const live = boards.filter((k) => !bodies[k]!.gone);
    const told = (k: number): number => bodies[k]!.fresh?.like ?? bodies[k]!.i;
    for (const { k, ids, e } of this.drilled) {
      const h = boxOf(ids.map((i) => bodies[k]!.pts[i]!));
      for (const o of live) if (o !== k && within(now[o]!, now[k]!, e) && meet(now[o]!, h, 0.5)) { const by = Math.min(lap(now[o]!, h, 1), lap(now[o]!, h, 2)); if (by > 0.5) t.halt('over', told(o), by, bodies[k]!.i); }
    }
    // 그린 레일이 남의 구멍(경첩의 받침, 선반의 다보)을 덮나. 줄 구멍과 제 구멍은 아니다
    for (const l of this.live) for (const k of l.parts.rails.flat()) for (const s of l.sides) {
      const r = now[k]!;
      if (!meet(r, now[s]!, 0.5)) continue;
      const list = this.room.holesOf(s);
      const own = new Set([...this.drilled.filter((d) => d.k === s && d.who === bodies[l.parts.box[0]!]!.i).map((d) => d.ids[0]), ...(l.c ? l.c.claims.map((h) => h.ids[0]) : [])]);
      for (const h of list) { const by = meet(h.box, r, 0.5) ? Math.min(lap(r, h.box, 1), lap(r, h.box, 2)) : 0; if (by > 0.5 && !own.has(h.ids[0]) && !runOf(h, list)) t.halt('over', told(k), by, bodies[s]!.i); }
    }
    for (const l of this.live) { const got = shutBy(l.parts, (k) => now[k]!, this.room.holesOf); if (got.by > l.was.shut + 0.5) t.halt('grip', told(got.k), got.by); }
    for (const l of this.live) {
      const shell = hull(l.parts.box.map((k) => now[k]!));
      for (const o of live) { const by = blocks(shell, now[o]!); if (by > Math.max(0.5, l.was.blocked + 0.05)) t.halt('tray', told(l.parts.front[0] ?? l.parts.box[0]!), by, told(o)); }
    }
  }
}
