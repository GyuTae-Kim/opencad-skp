/**
 * 638차: 장 안의 선반 · 서랍 · 칸막이를 바꾼 장면(순수 셈, DOM 없음) — 선반을 올리고 내리고 빼고 더하며, 칸막이를 좌우로 옮긴다. 거기 딸린 것이 함께 간다: 양쪽 판의 다보 구멍 · 나사 구멍 · 홈, 뒤판에서 박은 구멍, 그린 다보와 받침목, 앞 띠, 칸막이에 끝이 닿은 선반과 뒤판의 길이.
 * 무엇을 얼마나 옮길지는 app/insidejob.ts가 정하고, 여기서는 먼저 장을 읽어 칸과 선반, 칸막이와 저마다의 이음을 준다(InsideReport). 전에는 SketchUp에서 선반을 옮기고 옆판의 구멍을 하나씩 다시 맞춰야 했다.
 *
 * - 선반: 두 끝에 위아래로 지나가는 세운 판이 있고, 위와 아래에 다른 판이 있는 누운 판. 다른 판이 그 위에 서거나 밑에 매달렸으면 옮기지 않는다(post)
 * - 이음: 선반의 끝에 닿은 판에서, 선반의 두께 안에 난 구멍과 홈은 박은 것(bore · slot), 밑면에서 PERCH까지 아래에 난 작은 구멍은 얹은 것(pin)이다. 그 구멍이 같은 간격으로 늘어선 줄에 들었으면 줄 구멍(row)이라 구멍은 그대로 두고, 선반만 줄의 간격대로 옮긴다
 * - 두 선반이 함께 쓰는 구멍(칸막이를 뚫은 것)은 둘이 같은 만큼 갈 때만 옮긴다(both). 뺀 선반의 구멍은 메우지만, 남은 선반이 쓰는 것은 둔다
 * - 더한 선반은 본보기의 판과 다보, 앞 띠를 그대로 베끼고 두 끝의 여유도 본보기의 것이다. 칸이 좁거나 넓으면 길이만 그 칸에 맞춘다. 구멍은 본보기의 것을 그 판의 면에 옮겨 낸다
 * - 칸막이: 밑판과 윗판, 뒤판에 난 제 구멍과 홈이 함께 가고, 거기 끝이 닿은 판(선반 · 나눈 뒤판 · 가로대)은 그쪽 끝만 간다. 문을 달았거나 곁에 서랍이 있으면 옮기지 않는다(hinge · drawer)
 * - 639차: 쌓인 서랍의 수와 앞판의 높이는 stack.ts가 정한다. 서랍 사이의 가로대는 여기서 선반처럼 다루고, 서랍과 한 번에 옮긴다: 지나치는 도중에 구멍이 겹치지 않는다
 * - 지킬 수 없으면 짓지 않는다(halts): 구멍이 판 밖으로 나가거나 겹침, 새로 걸림, 선반의 끝이 다른 구멍을 덮음, 구멍을 낼 평평한 면이 없음. 일부만 바꾼 것은 내지 않는다
 * - 일의 양: 부품의 수의 제곱(네모끼리)과, 바꾼 것마다 상자가 겹치는 부품과의 삼각형
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import { type Apart, apartsOf, pieceOf } from '../app/apartmesh';
import type { InsideAsk, InsideHalt, InsidePlug, InsideReport, InsideShelf, InsideTray, SceneParts } from '../app/protocol';
import { readTree } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';
import { overlap } from './clash';
import type { P2 } from './dxf';
import { frameOf } from './outline';
import type { PlateSheet } from './plates';
import type { V3 } from './remesh';
import { type Body, type Box, boxOf, closing, dropHoles, featuresOf, hull, into, loopsOf, readBodies, refill, type Resized, Sets, shiftAll, solidsOf, wasOf, outof, type Was } from './resize';
import { chestsOf, type Guest, pilesOf, Restack, type Room, toldOf } from './stack';
import { claimOf } from './covered';
import { doorwaysOf, platesOf } from './swap';

const EPS = 0.01;
/** 닿은 것으로 볼 틈 · 선반의 끝과 판 사이로 볼 가장 넓은 여유 · 다보의 가운데에서 선반의 밑면까지 · 다보로 볼 가장 큰 구멍과 철물 · 줄로 볼 가장 넓은 간격 · 칸으로 볼 가장 좁은 것 · 서랍의 통과 옆판 사이로 볼 가장 넓은 틈 · 받침목으로 볼 가장 큰 단면 · 새로 걸린 것으로 볼 만큼 · 위아래로 지나가는 것으로 볼 길이 · 양쪽 면에서 판 구멍 사이에 남아야 할 살 */
const [TOUCH, SLACK, PERCH, PIN, SMALL, PITCH, LEAST, ASIDE, CLEAT, BITE, PAST, WEB] = [1.5, 6, 12, 12.5, 60, 100, 50, 45, 80, 0.3, 10, 0.5];
type Axis = 0 | 1 | 2;
interface Hole { k: number; ids: number[]; box: Box; /** 윤곽에 이어진 홈: 벽과 바닥의 꼭짓점. ids에는 그 높이에서 면을 나눈 금의 끝도 든다 */ open?: number[] }
const mid = (b: Box, c: Axis): number => (b[0][c] + b[1][c]) / 2;
const long = (b: Box, c: Axis): number => b[1][c] - b[0][c];
const meet = (a: Box, b: Box, by = 0): boolean => ([0, 1, 2] as const).every((c) => a[0][c] <= b[1][c] + by && a[1][c] >= b[0][c] - by);
const lap = (a: Box, b: Box, c: Axis): number => Math.min(a[1][c], b[1][c]) - Math.max(a[0][c], b[0][c]);
const deepOf = (a: Box, b: Box): number => Math.min(lap(a, b, 0), lap(a, b, 1), lap(a, b, 2));

/** 맞댄 구멍: 서로 닿고, 닿은 쪽이 아닌 두 쪽의 가운데가 같다 */
const paired = (a: Hole, b: Hole): boolean => meet(a.box, b.box, TOUCH) && ([0, 1, 2] as const).filter((c) => Math.abs(mid(a.box, c) - mid(b.box, c)) < 1).length >= 2;
/** 두 끝이 저마다 옮겨 가는 판에서 그 자리의 것이 갈 만큼: 가운데면 가운데를, 아니면 가까운 끝에서의 거리를 지킨다 */
const along = (x: Box, [lo, hi]: readonly [number, number], [e0, e1]: readonly [number, number], twin = false): number => { const [m0, m1] = [x[0][0] - lo, hi - x[1][0]]; return Math.abs(m0 - m1) <= 2 && !twin ? (e0 + e1) / 2 : m0 < m1 ? e0 : e1; };
/** 선반 하나에 딸린 것 */
interface Kin {
  k: number;
  /** 선반과 함께 가는 판들(앞 띠 · 밑에 댄 보 · 받침목. 첫째가 선반) */
  own: number[];
  /** 함께 가는 철물과 그 밖의 작은 것 */
  irons: number[];
  /** 두 끝의 판 */
  sides: [number, number];
  /** 이음의 구멍과 홈. rows: 줄에 든 것 */
  holes: Hole[];
  rows: { h: Hole; list: Hole[] }[];
  joint: InsideShelf['joint'];
  held?: Omit<InsideHalt, 'i'>;
}

export function insideScene(scene: Scene3d, sheet: PlateSheet, ask: InsideAsk, shown: SceneParts): Omit<Resized, 'report'> & { report: InsideReport } {
  const read = readBodies(scene, sheet, ask);
  const { bodies, sight, all } = read;
  let boxes = bodies.map((b) => boxOf(b.pts));
  const body0 = bodies.flatMap((b, k) => (b.iron < 0 && b.row >= 0 ? [boxes[k]!] : []));
  const whole = hull(body0.length ? body0 : boxes);
  const [X0, Z0] = [whole[0][0], whole[0][2]];
  const size: [number, number, number] = [long(whole, 0), long(whole, 1), long(whole, 2)];
  const report: InsideReport = { size, now: size, axes: [], parts: [], groups: [], short: [], off: [], parted: [], opened: [], perched: [], flips: [], worse: [], stops: [], lines: new Float32Array(0), halts: [], shelves: [], posts: [], cells: [], size0: size, drilled: [], longer: [], overs: [], fresh: [], drawers: [], stacks: [], slips: [], went: [], talls: [], doors: [], plugs: [], left: [], proud: [], bare: [] };
  const was = wasOf(scene, bodies, sight);
  const at = new Map(bodies.map((b, k) => [b.i, k] as const));
  const seats = (l: readonly number[]): number[] => l.flatMap((i) => at.get(i) ?? []);
  const halt = (why: InsideHalt['why'], i: number, by = 0, j?: number): void => { if (!report.halts.some((h) => h.why === why && h.i === i && h.j === j)) report.halts.push({ why, i, by, ...(j === undefined ? {} : { j }) }); };

  // ───────────────────────── 읽기 ─────────────────────────

  const leaves = ask.leaves.map((l) => ({ ...l, own: seats(l.own), irons: seats(l.irons), front: seats(l.front ?? []) }));
  const drawers = ask.drawers.map(seats).filter((l) => l.length);
  const inLeaf = new Set(leaves.flatMap((l) => [...l.own, ...l.irons]));
  const inBox = new Map(drawers.flatMap((l, n) => l.map((k) => [k, n] as const)));
  const busy = (k: number): boolean => inLeaf.has(k) || inBox.has(k);
  const boards = bodies.flatMap((b, k) => (b.row >= 0 && b.iron < 0 && !busy(k) ? [k] : []));
  const upright = (k: number): boolean => bodies[k]!.still[0] && !bodies[k]!.still[2] && long(boxes[k]!, 2) >= 80 && long(boxes[k]!, 1) >= 80;
  const lying = (k: number): boolean => bodies[k]!.still[2] && !bodies[k]!.still[0];
  /** 철물 하나(조각들)와, 철물로 세지 않은 작은 것 */
  const irons = ((): { own: number[]; box: Box }[] => { const by = new Map<string, number[]>(); bodies.forEach((b, k) => { if (busy(k) || (b.iron < 0 && b.row >= 0)) return; const key = b.iron >= 0 ? `i${b.iron}` : `p${k}`; by.set(key, [...(by.get(key) ?? []), k]); }); return [...by.values()].map((own) => ({ own, box: hull(own.map((k) => boxes[k]!)) })); })();
  const small = (b: Box): boolean => ([0, 1, 2] as const).every((c) => long(b, c) <= SMALL);

  let made = new Map<number, Hole[]>();
  const holesOf = (k: number): Hole[] => {
    let l = made.get(k);
    if (!l) {
      made.set(k, (l = holesIn(bodies[k]!, k, boxes[k]!)));
    }
    return l;
  };
  /** 윤곽에 이어진 홈: 그 쪽으로 늘어선 꼭짓점의 덩이 가운데 판의 끝이 아닌 것 */
  const openings = (k: number, c: 0 | 2): Hole[] => {
    const b = bodies[k]!;
    if (b.row < 0) return [];
    loopsOf(b);
    return featuresOf(b, k, c, [boxes[k]![0][c], boxes[k]![1][c]]).flatMap((f): Hole[] => {
      if (!f.main || f.end >= 0) return [];
      // 높이가 가까운 두 홈(칸막이의 양쪽 면, 위아래로 붙은 선반)은 벽과 바닥으로 이어진 것끼리 나눈다
      const at = new Map(f.ids.map((i, n) => [i, n] as const));
      const sets = new Sets(f.ids.length);
      const walled = new Set<number>();
      for (const x of b.faces) { const l = x.raw ? [x.tri] : x.loops; if (!l.every((r) => r.every((i) => at.has(i)))) continue;
        // 판의 겉을 금으로 나눈 띠는 홈의 벽이 아니다
        if (([0, 1, 2] as const).some((a) => ([0, 1] as const).some((e) => l.every((r) => r.every((i) => Math.abs(b.pts[i]![a] - boxes[k]![e][a]) < EPS))))) continue;
        const [first, ...rest] = l.flat(); walled.add(first!); for (const i of rest) { walled.add(i); sets.join(at.get(first!)!, at.get(i)!); } }
      const by = new Map<number, number[]>();
      for (const i of f.ids) if (walled.has(i)) { const s = sets.find(at.get(i)!); by.set(s, [...(by.get(s) ?? []), i]); }
      // 벽에 들지 않은 점(면을 나눈 금의 끝)은 높이가 맞는 덩이와 함께
      const parts = [...by.values()].map((ids) => ({ ids: [...ids], core: ids, box: boxOf(ids.map((i) => b.pts[i]!)) }));
      if (!parts.length) return [{ k, ids: f.ids, box: f.box, open: f.ids }];
      for (const i of f.ids) if (!walled.has(i)) parts.find((x) => b.pts[i]![c] > x.box[0][c] - EPS && b.pts[i]![c] < x.box[1][c] + EPS)?.ids.push(i);
      return parts.map(({ ids, core, box }): Hole => ({ k, ids, box, open: core }));
    });
  };
  /** 같은 간격으로 늘어선 줄. 줄이 아니면 null */
  const rowOf = (h: Hole): Hole[] | null => {
    const kin = holesOf(h.k).filter((q) => ([0, 1, 2] as const).every((c) => Math.abs(long(q.box, c) - long(h.box, c)) < 0.2) && ([0, 1] as const).every((c) => Math.abs(mid(q.box, c) - mid(h.box, c)) < 0.3)).sort((p, q) => mid(p.box, 2) - mid(q.box, 2));
    const n = kin.findIndex((q) => q === h || Math.abs(mid(q.box, 2) - mid(h.box, 2)) < EPS);
    for (const way of [1, -1] as const) {
      const next = kin[n + way];
      if (!next) continue;
      const step = Math.abs(mid(next.box, 2) - mid(h.box, 2));
      if (step > PITCH) continue;
      let [lo, hi] = [n, n];
      while (lo > 0 && Math.abs(mid(kin[lo]!.box, 2) - mid(kin[lo - 1]!.box, 2) - step) < 0.2) lo--;
      while (hi + 1 < kin.length && Math.abs(mid(kin[hi + 1]!.box, 2) - mid(kin[hi]!.box, 2) - step) < 0.2) hi++;
      if (hi - lo >= 2) return kin.slice(lo, hi + 1);
    }
    return null;
  };
  /** 판 k의 끝에 닿은 세운 판: 왼쪽(0)이나 오른쪽(1) */
  const sideOf = (k: number, e: 0 | 1, among: readonly number[] = boards): number => {
    const p = boxes[k]!;
    let [best, near] = [-1, Infinity];
    for (const q of among) {
      if (q === k || !upright(q)) continue;
      const b = boxes[q]!;
      if (lap(p, b, 1) < Math.min(50, 0.5 * long(p, 1)) || lap(p, b, 2) < 0.5 * long(p, 2)) continue;
      // 홈에 끼운 끝은 판 속으로 들어가 있다
      const gap = e ? b[0][0] - p[1][0] : p[0][0] - b[1][0];
      if (gap > SLACK || gap < 0 - long(b, 0)) continue;
      if (Math.abs(gap) < near) [best, near] = [q, Math.abs(gap)];
    }
    return best;
  };
  const passes = (q: number, p: Box): boolean => boxes[q]![0][2] < p[0][2] - PAST && boxes[q]![1][2] > p[1][2] + PAST;

  /** 639차: 서랍 사이의 가로대. 선반과 같은 이음으로 두 판에 달렸다 */
  let beams: ReadonlySet<number> = new Set();
  /** 그 판의 구멍에 레일을 단 서랍이 판의 어느 쪽에 있나(0: 판이 서랍의 왼쪽) */
  let railed: (q: number, id: number) => number[] = () => [];
  /** 선반과 거기 딸린 것 */
  const kinOf = (k: number): Kin | null => {
    const p = boxes[k]!;
    const beam = beams.has(k);
    if (beam ? bodies[k]!.still[0] || bodies[k]!.skew.some(Boolean) : !lying(k) || bodies[k]!.still[1] || bodies[k]!.skew.some(Boolean) || long(p, 0) < LEAST) return null;
    const sides: [number, number] = [sideOf(k, 0), sideOf(k, 1)];
    if (sides.some((q) => q < 0 || !passes(q, p))) return null;
    const over = (q: number): boolean => q !== k && !upright(q) && lap(p, boxes[q]!, 0) >= 0.5 * long(p, 0) && lap(p, boxes[q]!, 1) > 5;
    if (!beam && (!boards.some((q) => over(q) && !bodies[q]!.still[1] && boxes[q]![1][2] <= p[0][2] + EPS) || !boards.some((q) => over(q) && boxes[q]![0][2] >= p[1][2] - EPS && long(boxes[q]!, 2) <= 0.5 * size[2]))) return null;
    const kin: Kin = { k, own: [k], irons: [], sides, holes: [], rows: [], joint: 'none' };
    const hosts: number[] = [];
    for (const q of boards) {
      const b = boxes[q]!;
      if (q === k || !meet(b, p, TOUCH)) continue;
      if (passes(q, p)) { hosts.push(q); continue; }
      const within = b[0][0] > p[0][0] - SLACK - 1 && b[1][0] < p[1][0] + SLACK + 1;
      // 앞 띠(앞이나 뒤의 변에 붙음) · 밑에 댄 보 · 끝을 받치는 받침목
      const band = within && !upright(q) && (Math.abs(b[1][1] - p[0][1]) <= 1 || Math.abs(b[0][1] - p[1][1]) <= 1) && lap(b, p, 2) > 0 && long(b, 2) <= CLEAT;
      const under = within && !upright(q) && Math.abs(b[1][2] - p[0][2]) <= 1 && long(b, 2) <= CLEAT && (bodies[q]!.still[1] || long(b, 0) <= SMALL) && long(b, 1) <= long(p, 1) + 1;
      // 두 끝의 판에 걸쳐 저 혼자 선 가로대는 받침이 아니다: 선반보다 짧거나 선반에 맞댄 것
      if (band || under) kin.own.push(q);
      // 칸막이 너머의 홈에 든 선반처럼 끝만 가까운 것은 아니다
      else if (lap(b, p, 0) > 3 && lap(b, p, 1) > 3) kin.held ??= { why: 'post', j: bodies[q]!.i, by: 0 };
    }
    if (!beam) for (const q of inBox.keys()) if (meet(boxes[q]!, p, 3)) kin.held ??= { why: 'drawer', j: bodies[q]!.i, by: 0 };
    // ── 이음 ──
    const mates = kin.own.flatMap(holesOf);
    /** 그 구멍이 다른 판(칸막이 너머의 선반)의 구멍과 맞댄 것인가 */
    const others = (q: number, h: Hole): boolean => boards.some((o) => o !== q && !kin.own.includes(o) && meet(boxes[o]!, h.box, TOUCH) && holesOf(o).some((m) => paired(m, h)));
    for (const q of hosts) {
      // 선반 쪽 면에 입이 난 것만: 칸막이의 맞은편 면에서 판 홈이 깊어 가까이 온 것은 아니다
      const mouth = (h: Hole): boolean => { const b = boxes[q]!; return q === sides[0] ? h.box[1][0] > b[1][0] - 0.1 : q === sides[1] ? h.box[0][0] < b[0][0] + 0.1 : !bodies[q]!.still[1] || h.box[0][1] < b[0][1] + 0.1; };
      const joint = (h: Hole): boolean => mouth(h) && kin.own.some((o) => { const s = boxes[o]!; return mid(h.box, 2) > s[0][2] - 1 && mid(h.box, 2) < s[1][2] + 1 && long(h.box, 2) <= long(s, 2) + 4 && (bodies[q]!.still[1] || (mid(h.box, 1) > s[0][1] - 2 && mid(h.box, 1) < s[1][1] + 2)) && meet(h.box, s, TOUCH); });
      for (const h of holesOf(q)) {
        if (!joint(h)) continue;
        const list = rowOf(h);
        const mated = mates.some((m) => paired(m, h));
        // 끝에 가렸을 뿐인 서랍의 레일 구멍(칸막이 너머에서 뚫은 것): 가로대를 빼면서 메우거나 데리고 가지 않는다
        // 640차: 너머의 문이 칸막이를 뚫고 단 경첩의 받침도 그렇다. 선반을 빼면서 메우면 이웃 문의 경첩이 달릴 데가 없어졌다
        if (!mated && (railed(q, h.ids[0]!).length || plated.has(`${q} ${h.ids[0]}`))) continue;
        // 선반의 끝이 줄 구멍을 덮기만 한 것은 이음이 아니다: 선반의 마구리에 짝이 있어야 한다. 칸막이 너머의 선반에 짝이 있는 구멍도 그 선반의 것이다
        if (!list) { if (mated || !others(q, h)) kin.holes.push(h); }
        else if (mated) kin.rows.push({ h, list });
      }
      for (const h of openings(q, 2)) if (joint(h)) kin.holes.push(h);
    }
    let fixed = kin.holes.length + kin.rows.length > 0;
    // 640차: 한쪽 판에만 하나 난 구멍은 선반을 붙들지 못한다. 선반의 끝이 경첩의 받침을 덮은 것일 수 있으니(컵을 그리지 않은 문), 두 끝에 다보 구멍이 있으면 그것이 이 선반의 것이다
    const lone = fixed && !kin.rows.length && kin.holes.every((h) => !h.open && claimOf(room, h) === 'none');
    if (!fixed || lone) {
      const near = sides.flatMap((q, e) => holesOf(q).flatMap((h) => {
        const d = p[0][2] - mid(h.box, 2);
        const face = e ? h.box[0][0] < boxes[q]![0][0] + 0.1 : h.box[1][0] > boxes[q]![1][0] - 0.1;
        if (!face || d < -EPS || d > PERCH || long(h.box, 2) > PIN || mid(h.box, 1) < p[0][1] - 5 || mid(h.box, 1) > p[1][1] + 5 || railed(q, h.ids[0]!).length || plated.has(`${q} ${h.ids[0]}`)) return [];
        const list = rowOf(h);
        return list || !others(q, h) ? [{ h, e, d, list }] : [];
      }));
      // 얹은 구멍은 높이와 굵기가 같다. 곁에 다른 것(경첩의 받침)의 구멍이 있으면 두 끝에 다 있는 것, 그다음은 밑면에 가까운 것이 이 선반의 것이다
      const sets = near.map((x) => near.filter((y) => Math.abs(x.d - y.d) < 1 && Math.abs(long(x.h.box, 2) - long(y.h.box, 2)) < 0.3));
      const both = (l: typeof near): number => { const n = l.filter((x) => x.e === 0).length; return Math.min(n, l.length - n); };
      const best = sets.reduce<typeof near>((m, l) => (!m.length || both(l) > both(m) || (both(l) === both(m) && l[0]!.d < m[0]!.d - 0.01) ? l : m), []);
      // 639차: 가로대는 앞뒤 두 줄에 얹혀야 선다. 한 줄이면 우연히 그 위에 온 줄 구멍이다
      if (beam && best.every((x) => Math.abs(mid(x.h.box, 1) - mid(best[0]!.h.box, 1)) < 1)) best.length = 0;
      if (lone && both(best)) { kin.holes.length = 0; fixed = false; } else if (lone) best.length = 0;
      for (const { h, list } of best) if (!list) kin.holes.push(h); else if (!kin.rows.some((r) => r.h.k === h.k && Math.abs(mid(r.h.box, 1) - mid(h.box, 1)) < 1)) kin.rows.push({ h, list });
    }
    kin.joint = kin.rows.length ? 'row' : !kin.holes.length ? 'none' : !fixed ? 'pin' : kin.holes.some((h) => h.open || long(h.box, bodies[h.k]!.still[1] ? 0 : 1) > 3 * long(h.box, 2)) ? 'slot' : 'bore';
    // ── 철물 ──
    for (const { own, box } of irons) {
      const under = p[0][2] - mid(box, 2);
      const perched = small(box) && under >= 0 && under <= PERCH + 3 && lap(box, p, 1) > -5 && lap(box, p, 0) > -5;
      const inHole = [...kin.holes, ...kin.rows.map((r) => r.h)].some((h) => meet(box, h.box, 0.5));
      if (!perched && !inHole && !kin.own.some((q) => meet(boxes[q]!, box, 1))) continue;
      const ride = (): void => { for (const q of own) kin.irons.push(q); };
      if (small(box)) ride();
      else if (boards.some((q) => !kin.own.includes(q) && meet(boxes[q]!, box, 1))) kin.held ??= { why: 'iron', j: bodies[own[0]!]!.i, by: 0 };
      else ride();
    }
    return kin;
  };
  // 639차: 서랍을 먼저 읽는다 — 그 레일의 구멍은 선반이나 가로대의 이음이 아니다
  const room: Room = { bodies, box: (k) => boxes[k]!, holesOf, boards, leaves: leaves.map((l) => l.own), trays: (ask.trays ?? []).map((t) => seated(t, seats)) };
  const chests = chestsOf(room);
  railed = (q, id) => chests.flatMap((c) => (c.claims.some((h) => h.k === q && h.ids[0] === id) ? [c.sides.indexOf(q)] : []));
  const doors = leaves.map((l) => ({ ...l, front: l.front.length ? l.front : l.own.filter((k) => bodies[k]!.row >= 0), still: !!l.still }));
  const fixings = platesOf(room, doors, chests, () => false);
  /** 640차: 문의 경첩의 받침이 분명한 구멍과, 선반의 이음으로도 보이는 것. 뒤의 것도 선반과 함께 메우거나 옮기지 않는다: 두면 구멍 하나가 남고, 잘못 메우면 경첩이 달릴 데가 없다 */
  const plated = new Set(fixings.flatMap((p) => [...p.own, ...p.vague].map((h) => `${h.k} ${h.ids[0]}`)));
  let kins: Kin[] = [];
  const readKins = (): void => { boxes = bodies.map((b) => boxOf(b.pts)); made = new Map(); for (const x of irons) x.box = hull(x.own.map((k) => boxes[k]!)); kins = boards.flatMap((k) => (bodies[k]!.gone ? [] : (kinOf(k) ?? []))); };
  readKins();
  /** 칸막이: 안에 선 판 */
  interface Post { k: number; held?: Omit<InsideHalt, 'i'>; hosts: number[]; /** 끝이 닿은 판과 그 끝 */ ends: { k: number; e: 0 | 1 }[]; riders: number[]; irons: number[] }
  const shelfAt = new Map(kins.map((x) => [x.k, x]));
  const postOf = (k: number): Post | null => {
    const p = boxes[k]!;
    if (!upright(k)) return null;
    const beside = (e: 0 | 1): boolean => boards.some((q) => q !== k && upright(q) && lap(p, boxes[q]!, 2) > 0.5 * long(p, 2) && lap(p, boxes[q]!, 1) > 0.5 * Math.min(long(p, 1), long(boxes[q]!, 1)) && (e ? boxes[q]![0][0] > p[1][0] + LEAST : boxes[q]![1][0] < p[0][0] - LEAST));
    if (!beside(0) || !beside(1)) return null;
    const post: Post = { k, hosts: [], ends: [], riders: [], irons: [] };
    const hold = (why: InsideHalt['why'], j: number, by = 0): void => { post.held ??= { why, j: bodies[j]!.i, by }; };
    if (bodies[k]!.skew.some(Boolean)) post.held = { why: 'tilt', by: 0 };
    for (const q of boards) {
      const b = boxes[q]!;
      if (q === k || !meet(b, p, SLACK)) continue;
      const [l, r] = [b[0][0] < p[0][0] - PAST, b[1][0] > p[1][0] + PAST];
      if (l && r) { if (meet(b, p, TOUCH)) post.hosts.push(q); continue; }
      if (long(b, 0) <= SMALL) { if (!meet(b, p, TOUCH)) continue; if (upright(q)) hold('post', q); else post.riders.push(q); continue; }
      if (!l && !r) { if (meet(b, p, TOUCH)) post.riders.push(q); continue; }
      // 맞은편 칸의 것은 아니다: 위아래로 그 칸막이와 마주 본다
      if (lap(b, p, 2) < 1 && !meet(b, p, TOUCH)) continue;
      const e: 0 | 1 = l ? 1 : 0;
      if (Math.abs((e ? p[0][0] - b[1][0] : b[0][0] - p[1][0])) > SLACK && !meet(b, p, 0)) continue;
      if (bodies[q]!.still[0] || bodies[q]!.skew[0]) hold('tilt', q); else post.ends.push({ k: q, e });
    }
    for (const l of leaves) {
      const first = l.own[0];
      if (first === undefined || lap(boxes[first]!, p, 2) < LEAST) continue;
      if (l.irons.some((q) => meet(boxes[q]!, p, 1))) hold('hinge', first);
      const edge = l.side === 'left' ? boxes[first]![0][0] : l.side === 'right' ? boxes[first]![1][0] : null;
      if (edge !== null && edge > p[0][0] - 3 && edge < p[1][0] + 3) hold('hinge', first);
    }
    for (const l of drawers) for (const q of l) { const b = boxes[q]!; if (lap(b, p, 2) > 5 && lap(b, p, 1) > LEAST && lap(b, p, 0) > -ASIDE) hold('drawer', q); }
    for (const { own, box } of irons) {
      if (!meet(box, p, 1)) continue;
      // 긴 걸이봉은 늘리지 않고, 모자라거나 걸리는 만큼을 말한다
      if (small(box) || long(box, 0) < 1.5 * SMALL) for (const q of own) post.irons.push(q);
    }
    return post;
  };
  const posts = boards.flatMap((k) => postOf(k) ?? []);

  // ── 칸 ──
  const solidH = boards.filter((k) => !upright(k) && !bodies[k]!.still[1] && long(boxes[k]!, 1) > 60 && (!shelfAt.has(k) || shelfAt.get(k)!.held));
  const ups = boards.filter(upright);
  const ridden = new Set(kins.flatMap((s) => s.own.slice(1)));
  for (const f of solidH) {
    const b = boxes[f]!;
    const z = b[1][2];
    const line = ups.filter((q) => boxes[q]![0][2] < z + LEAST && boxes[q]![1][2] > z + LEAST && lap(boxes[q]!, b, 0) > -SLACK && lap(boxes[q]!, b, 1) > 50).sort((p, q) => boxes[p]![0][0] - boxes[q]![0][0]);
    for (let n = 1; n < line.length; n++) {
      const [l, r] = [line[n - 1]!, line[n]!];
      const [x0, x1] = [boxes[l]![1][0], boxes[r]![0][0]];
      const m = (x0 + x1) / 2;
      if (x1 - x0 < LEAST || m < b[0][0] || m > b[1][0]) continue;
      const tops = boards.filter((q) => q !== f && !ridden.has(q) && !upright(q) && boxes[q]![0][0] < m && boxes[q]![1][0] > m && boxes[q]![0][2] > z + LEAST && lap(boxes[q]!, b, 1) > 5 && (!shelfAt.has(q) || shelfAt.get(q)!.held) && (!bodies[q]!.still[1] || long(boxes[q]!, 2) <= 0.5 * size[2]));
      const c = tops.reduce((t, q) => (t < 0 || boxes[q]![0][2] < boxes[t]![0][2] ? q : t), -1);
      if (c < 0) continue;
      const top = boxes[c]![0][2];
      const face = (q: number, e: 0 | 1): Hole[] => holesOf(q).filter((h) => (e ? h.box[0][0] < boxes[q]![0][0] + 0.1 : h.box[1][0] > boxes[q]![1][0] - 0.1) && long(h.box, 2) <= PIN && mid(h.box, 2) > z && mid(h.box, 2) < top && rowOf(h));
      const [p, q] = [face(l, 0), face(r, 1)].map((list) => [...new Set(list.map((h) => +mid(h.box, 2).toFixed(2)))]) as [number[], number[]];
      report.cells.push({
        left: bodies[l]!.i, right: bodies[r]!.i, floor: bodies[f]!.i, ceil: bodies[c]!.i, at: [x0 - X0, x1 - X0, z - Z0, top - Z0],
        shelves: kins.flatMap((s) => (!s.held && s.sides[0] === l && s.sides[1] === r && boxes[s.k]![0][2] > z - 1 && boxes[s.k]![1][2] < top + 1 ? [bodies[s.k]!.i] : [])),
        rows: p.filter((v) => q.some((w) => Math.abs(v - w) < 0.3)).map((v) => v - Z0).sort((v, w) => v - w),
        drawers: drawers.filter((d) => { const x = hull(d.map((k) => boxes[k]!)); return mid(x, 0) > x0 && mid(x, 0) < x1 && mid(x, 2) > z && mid(x, 2) < top; }).length,
      });
    }
  }
  const cellOf = (i: number): number => report.cells.findIndex((c) => c.shelves.includes(i));
  /** 줄 구멍에 얹은 선반의 밑면이 올 수 있는 높이들: 모든 줄에 그 구멍이 있는 데 */
  const spotsOf = (s: Kin): number[] => { const [first, ...rest] = s.rows; if (!first) return []; const base = mid(first.h.box, 2); return first.list.flatMap((q) => { const d = mid(q.box, 2) - base; return rest.every((r) => r.list.some((x) => Math.abs(mid(x.box, 2) - mid(r.h.box, 2) - d) < 0.3)) ? [boxes[s.k]![0][2] + d] : []; }); };
  for (const s of kins) {
    const [b, i] = [boxes[s.k]!, bodies[s.k]!.i];
    report.shelves.push({
      i, cell: cellOf(i), z: b[0][2] - Z0, thick: long(b, 2), long: long(b, 0), gaps: [b[0][0] - boxes[s.sides[0]]![1][0], boxes[s.sides[1]]![0][0] - b[1][0]], joint: s.joint,
      ...(s.rows.length ? { rows: spotsOf(s).map((v) => v - Z0), perch: b[0][2] - mid(s.rows[0]!.h.box, 2) } : {}), ...(s.held ? { held: { ...s.held, i } } : {}),
    });
  }
  for (const p of posts) {
    const [b, i] = [boxes[p.k]!, bodies[p.k]!.i];
    const near = (e: 0 | 1): number => ups.filter((q) => q !== p.k && lap(boxes[q]!, b, 2) > 5 && lap(boxes[q]!, b, 1) > 50).reduce((m, q) => (e ? (boxes[q]![0][0] >= b[1][0] - 1 ? Math.min(m, boxes[q]![0][0]) : m) : boxes[q]![1][0] <= b[0][0] + 1 ? Math.max(m, boxes[q]![1][0]) : m), e ? Infinity : -Infinity);
    report.posts.push({ i, x: b[0][0] - X0, thick: long(b, 0), room: [near(0) - X0 + LEAST, near(1) - X0 - LEAST - long(b, 0)], ...(p.held ? { held: { ...p.held, i } } : {}) });
  }
  // ── 639차: 쌓인 서랍 ──
  const piles = pilesOf(room, chests);
  Object.assign(report, toldOf(room, chests, piles, [X0, Z0]));
  // ── 640차: 문이 덮은 자리 ──
  const pinned = new Set(kins.flatMap((x) => [...x.holes, ...x.rows.map((r) => r.h)].map((h) => `${h.k} ${h.ids[0]}`)));
  const ways = doorwaysOf(room, doors, chests, irons, (k, id) => pinned.has(`${k} ${id}`));
  report.doors = ways.map((w) => { const first = w.doors.map((n) => leaves[n]!.front[0] ?? leaves[n]!.own[0]!); const two = w.doors.map((n) => hull((leaves[n]!.front.length ? leaves[n]!.front : leaves[n]!.own).map((k) => boxes[k]!))).sort((p, q) => p[0][0] - q[0][0]); return {
    i: first.map((k) => bodies[k]!.i), left: bodies[w.sides[0]]?.i ?? -1, right: bodies[w.sides[1]]?.i ?? -1, at: [w.zone[0][0] - X0, w.zone[1][0] - X0, w.zone[0][2] - Z0, w.zone[1][2] - Z0], gap: two[1] ? two[1][0][0] - two[0]![1][0] : null,
    plates: w.plates.length, shared: w.shared, rowed: w.rowed, odd: w.odd.length, bare: w.bare, irons: new Set(w.gone.flatMap((k) => (bodies[k]!.iron < 0 ? [] : [bodies[k]!.iron]))).size, ...(w.held ? { held: { ...w.held, i: bodies[first[0]!]!.i } } : {}),
  }; });
  if (!ask.lifts.length && !ask.slides.length && !ask.drops.length && !ask.adds.length && !ask.stacks?.length) return { report, checks: [] };
  if (ask.stacks?.length) { beams = new Set(piles.flatMap((p) => p.beams.flat())); readKins(); for (const x of kins) if (beams.has(x.k)) shelfAt.set(x.k, x); }

  // ───────────────────────── 바꾸기 ─────────────────────────

  const count0 = bodies.length;
  /** 옮기거나 새로 낸 구멍의 꼭짓점: 부품마다 */
  const mine = new Map<number, Set<number>>();
  const mark = (k: number, ids: readonly number[]): void => { const s = mine.get(k) ?? new Set<number>(); for (const i of ids) s.add(i); mine.set(k, s); };
  /** 640차: 메운 구멍의 자리. 이미 깎은 판이면 그 자리를 막아야 한다 */
  const spotAt = (k: number, ids: readonly number[]): InsidePlug[] => {
    const b = bodies[k]!;
    if (b.fresh || b.row < 0) return [];
    const [h, all] = [boxOf(ids.map((i) => b.pts[i]!)), boxes[k]!];
    const axis = ([0, 1, 2] as const).find((c) => b.still[c]) ?? 0;
    const [u, v] = ([0, 1, 2] as const).filter((c) => c !== axis) as [Axis, Axis];
    const round = Math.abs(long(h, u) - long(h, v)) < 0.2;
    return [{ i: b.i, axis, at: [mid(h, u) - all[0][u], mid(h, v) - all[0][v]], d: long(h, v), deep: long(h, axis), through: long(h, axis) > long(all, axis) - 0.1, ...(round ? {} : { size: [long(h, u), long(h, v)] as [number, number] }) }];
  };
  const plug = (k: number, ids: readonly number[]): void => { for (const x of spotAt(k, ids)) report.plugs.push(x); };
  /** 문은 떼거나 선반은 빼지만, 무엇의 것인지 몰라 둘 구멍. 함께 메운 것은 끝에서 뺀다 */
  const unsure = [...new Map([
    ...(ask.stacks ?? []).flatMap((x) => (x.door === undefined ? [] : ways[x.door]?.odd ?? [])),
    // 빼거나 옮길 선반의 끝에 닿은 것
    ...kins.filter((x) => ask.drops.includes(bodies[x.k]!.i) || ask.lifts.some((l) => l.i === bodies[x.k]!.i)).flatMap((x) => fixings.flatMap((p) => p.vague).filter((h) => x.sides.includes(h.k) && meet(boxes[x.k]!, h.box, TOUCH))),
  ].map((h) => [`${h.k} ${h.ids[0]}`, h] as const)).values()].flatMap((h) => spotAt(h.k, h.ids));
  const told = new Map<number, { moved: number; made: number; shut: number }>();
  const tell = (k: number, what: 'moved' | 'made' | 'shut', n = 1): void => { const had = told.get(k) ?? { moved: 0, made: 0, shut: 0 }; had[what] += n; told.set(k, had); };
  const old = boxes.map((b): Box => [[...b[0]], [...b[1]]]);
  const clashes0 = bodies.map((_, k) => (bodies[k]!.row >= 0 && (!busy(k) || inBox.has(k)) ? crowd(k) : { hit: 0, out: 0, web: 0 }));
  /** 처음부터 선반들이 쓰던 구멍: 칸막이 너머에서 박은 나사의 머리를 덮는 것은 괜찮다. 걸리는 것은 경첩의 받침처럼 거기 다른 것을 다는 구멍이다 */
  const taken0 = new Set(kins.flatMap((s) => s.holes.map((h) => `${h.k} ${h.ids[0]}`)));
  const covered0 = new Map(kins.map((s) => { const seen = new Map<string, number>(); coversOf(s.k, s.sides, undefined, seen); return [s.k, seen] as const; }));
  /** 처음에 읽은 선반: 뺄 것은 칸막이를 옮긴 다음 걸리게 된 것(좁아진 칸보다 긴 등)까지 함께 뺀다 */
  const kin0 = new Map(kins.map((s) => [s.k, s] as const));
  /** 선반마다 그것을 얹은 다보 구멍이 밑면에서 어디에 있나(앞뒤 · 위아래의 자리와 반지름) */
  const perches = new Map(kins.flatMap((s) => { const l = [...s.rows.map((r) => r.h), ...(s.joint === 'pin' ? s.holes : [])]; const b = boxes[s.k]!; return l.length ? [[s.k, l.map((h) => ({ y: mid(h.box, 1), up: mid(h.box, 2) - b[0][2], r: long(h.box, 2) / 2 }))] as const] : []; }));
  /** 그 판의 구멍끼리 가장 깊이 겹친 것과, 판 밖으로 나간 만큼 */
  function crowd(k: number): { hit: number; out: number; /** 640차: 맞은편 면에서 판 구멍과 바닥이 맞닿아 모자란 두께 */ web: number } {
    const l = [...holesOf(k), ...openings(k, 2)];
    const b = boxes[k]!;
    const round = (h: Hole): { c: V3; r: number; a: Axis } | null => { if (h.open) return null; for (const a of [0, 1, 2] as const) { const [u, v] = ([0, 1, 2] as const).filter((x) => x !== a) as [Axis, Axis]; const r = long(h.box, u) / 2; if (Math.abs(long(h.box, u) - long(h.box, v)) < 0.1 && h.ids.length >= 12 && h.ids.every((i) => { const p = bodies[k]!.pts[i]!; return Math.hypot(p[u] - mid(h.box, u), p[v] - mid(h.box, v)) < r + 0.1; })) return { c: [mid(h.box, 0), mid(h.box, 1), mid(h.box, 2)], r, a }; } return null; };
    const discs = l.map(round);
    let [hit, out, web] = [0, 0, 0];
    l.forEach((h, n) => {
      if (!h.open) for (const c of [0, 1, 2] as const) out = Math.max(out, b[0][c] - h.box[0][c], h.box[1][c] - b[1][c]);
      for (let m = n + 1; m < l.length; m++) {
        const d = deepOf(h.box, l[m]!.box);
        const [p, q] = [discs[n], discs[m]];
        // 양쪽 면에서 판 막힌 두 구멍: 겹치지 않아도 사이에 남는 살이 없으면 뚫린 것이다
        if (p && q && p.a === q.a && d <= EPS && d > EPS - WEB) { const a = p.a; const [u, v] = ([0, 1, 2] as const).filter((c) => c !== a) as [Axis, Axis]; if (Math.hypot(p.c[u] - q.c[u], p.c[v] - q.c[v]) < p.r + q.r - EPS && lap(h.box, l[m]!.box, a) <= EPS) web = Math.max(web, WEB + lap(h.box, l[m]!.box, a)); }
        if (d <= Math.max(EPS, hit)) continue;
        if (p && q && p.a === q.a && Math.hypot(p.c[0] - q.c[0], p.c[1] - q.c[1], p.c[2] - q.c[2]) - Math.abs(p.c[p.a] - q.c[p.a]) > p.r + q.r - EPS) continue;
        hit = d;
      }
    });
    return { hit, out, web };
  }
  /** 639차: 칸막이 너머의 서랍만 쓰는 구멍인가. 레일은 너머에서 다니 이쪽에서 덮어도 된다(taken0과 같은 까닭) */
  function beyond(q: number, id: number, e: number): boolean { const l = railed(q, id); return l.length > 0 && !l.includes(e); }
  /** 선반의 끝이 덮은, 제 것이 아닌 구멍들(줄 구멍은 아니다): 겹친 만큼. 640차 had: 처음에 덮고 있던 만큼. 구멍마다 본다: 받침 하나에 걸쳐 있던 선반을 옮겨 다른 받침을 덮으면 새로 걸린 것이다 */
  function coversOf(k: number, sides: readonly number[], had?: ReadonlyMap<string, number>, seen?: Map<string, number>): number {
    const s = boxes[k]!;
    return sides.reduce((m, q, e) => holesOf(q).reduce((n, h) => {
      if (mine.get(q)?.has(h.ids[0]!) || taken0.has(`${q} ${h.ids[0]}`) || beyond(q, h.ids[0]!, e) || (e ? h.box[0][0] > boxes[q]![0][0] + 0.1 : h.box[1][0] < boxes[q]![1][0] - 0.1) || rowOf(h)) return n;
      const d = Math.min(lap(h.box, s, 1), lap(h.box, s, 2));
      const key = `${q} ${h.ids[0]}`;
      if (d > 0) seen?.set(key, d);
      return d > 0.5 && d > (had?.get(key) ?? 0) + 0.5 ? Math.max(n, d) : n;
    }, m), 0);
  }
  /**
   * 본보기의 네모난 홈을 그 판에 낼 자리. 앞뒤의 끝은 본보기를 따르되, 본보기의 홈이 그 판의 끝까지 트였는데 새 판은 거기서 더 나가면(칸막이보다 깊은 옆판) 맞은편 홈의 멈춘 끝이나 선반의 끝까지만 판다
   */
  function grooveAt(s: Kin, h: Hole, e: 0 | 1, to: Box, by: V3): Box {
    const from = boxes[h.k]!;
    // 앞뒤로 모두 트인 홈은 새 판도 끝까지 지나간다
    const open = ([0, 1] as const).every((n) => Math.abs(h.box[n][1] - from[n][1]) < EPS);
    const twin = s.holes.find((x) => x.k === s.sides[1 - e] && long(x.box, 1) > 3 * long(x.box, 2));
    const [y0, y1] = ([0, 1] as const).map((n) => {
      const free = Math.abs(h.box[n][1] - from[n][1]) < EPS;
      if (open || !free || Math.abs(to[n][1] - from[n][1]) < 0.05) return free ? to[n][1] : h.box[n][1];
      const far = twin && Math.abs(twin.box[n][1] - boxes[twin.k]![n][1]) < EPS;
      // 맞은편 판이 새 판과 같은 깊이면 거기 난 홈대로
      if (far && Math.abs(boxes[twin!.k]![n][1] - to[n][1]) < 0.05) return to[n][1];
      const other = twin && !far ? twin.box[n][1] : boxes[s.k]![n][1];
      return n ? Math.min(to[1][1], other) : Math.max(to[0][1], other);
    }) as [number, number];
    return [[h.box[0][0] + by[0], y0, h.box[0][2] + by[2]], [h.box[1][0] + by[0], y1, h.box[1][2] + by[2]]];
  }
  /** 모은 것만큼 꼭짓점을 옮긴다 */
  const run = (shifts: readonly (Float64Array | null)[], a: Axis): void => { shiftAll(bodies, shifts, a, report.stops); };
  const blank = (k: number, by = 0): Float64Array => new Float64Array(bodies[k]!.pts.length).fill(by);
  const named = (i: number): number => at.get(i) ?? -1;

  // ── 칸막이 ──
  const slides = ask.slides.filter((s) => Math.abs(s.by) > EPS);
  if (slides.length) {
    const shifts: (Float64Array | null)[] = bodies.map(() => null);
    const going = new Map(slides.map((s) => [named(s.i), s.by] as const));
    /** 통째로 가는 것 */
    const rigid = new Map<number, number>();
    const pull = new Map<number, [number, number]>();
    for (const { i, by } of slides) {
      const post = posts.find((p) => bodies[p.k]!.i === i);
      if (!post) { halt('tilt', i); continue; }
      if (post.held) { report.halts.push({ ...post.held, i }); continue; }
      for (const k of [post.k, ...post.riders, ...post.irons]) rigid.set(k, by);
      for (const { k, e } of post.ends) { let had = pull.get(k); if (!had) pull.set(k, (had = [0, 0])); had[e] = by; }
      for (const l of leaves) { const f = l.own[0]; if (f === undefined) continue; for (const edge of [boxes[f]![0][0], boxes[f]![1][0]]) if (edge > boxes[post.k]![0][0] - 1 && edge < boxes[post.k]![1][0] + 1 && lap(boxes[f]!, boxes[post.k]!, 2) > LEAST) report.overs.push({ i, j: bodies[f]!.i, by }); }
    }
    // 선반에 얹힌 다보 가운데 칸막이 쪽의 것은 위에서 칸막이와 함께 간다
    for (const post of posts) {
      const by = going.get(post.k);
      if (by === undefined || post.held) continue;
      const p = boxes[post.k]!;
      for (const q of post.hosts) for (const h of [...holesOf(q), ...openings(q, 0)]) {
        if (mid(h.box, 0) < p[0][0] - 1 || mid(h.box, 0) > p[1][0] + 1 || long(h.box, 0) > long(p, 0) + 4 || !meet(h.box, p, TOUCH)) continue;
        // 그 구멍을 함께 쓰는 다른 판(위아래로 줄 선 칸막이)
        const other = boards.find((o) => o !== post.k && o !== q && upright(o) && (going.get(o) ?? 0) !== by && meet(boxes[o]!, h.box, 0.5));
        if (other !== undefined) { halt('both', bodies[q]!.i, by, bodies[other]!.i); continue; }
        const s = (shifts[q] ??= blank(q));
        for (const id of h.ids) s[id] = by;
        mark(q, h.ids);
        tell(q, 'moved');
      }
    }
    for (const [k, by] of rigid) shifts[k] = blank(k, by);
    for (const [k, [e0, e1]] of pull) {
      const [b, body] = [boxes[k]!, bodies[k]!];
      const [lo, hi] = [b[0][0], b[1][0]];
      if (hi + e1 - lo - e0 < LEAST) { halt('room', body.i, LEAST - (hi + e1 - lo - e0)); continue; }
      const s = blank(k);
      body.pts.forEach((p, n) => { s[n] = p[0] - lo < hi - p[0] ? e0 : e1; });
      loopsOf(body);
      const feats = featuresOf(body, k, 0, [lo, hi]);
      feats.forEach((f, n) => {
        const twin = feats.some((g, m) => m !== n && g.comp === f.comp && !g.main);
        // 다른 판이 든 구멍과 홈은 그 판의 것이다: 옮겨 가는 판이면 그만큼, 아니면 그대로
        const on = twin || f.end >= 0 ? undefined : boards.find((q) => q !== k && !pull.has(q) && long(boxes[q]!, 0) < 0.5 * (hi - lo) && meet(boxes[q]!, f.box, 0.5));
        const by = f.end >= 0 ? (f.end ? e1 : e0) : on !== undefined ? (rigid.get(on) ?? 0) : along(f.box, [lo, hi], [e0, e1], twin);
        for (const p of f.ids) s[p] = by;
      });
      shifts[k] = s;
      // 짧아진 각재는 판으로, 길어진 것은 각재로 읽힐 수 있다: 크기로만 견준다
      if (body.still[1] && body.still[2]) body.loose = true;
      // 선반에 달린 등과 다보, 뒤판에서 박은 구멍도 선반의 그 자리와 함께
      const shelf = kins.find((x) => x.k === k);
      for (const q of shelf?.irons ?? []) if (!rigid.has(q)) { const x = irons.find((y) => y.own.includes(q))!; shifts[q] = blank(q, along(x.box, [lo, hi], [e0, e1])); }
      for (const h of shelf?.holes ?? []) if (!shelf!.sides.includes(h.k) && !h.open) { const by = along(h.box, [lo, hi], [e0, e1]); if (Math.abs(by) <= EPS) continue; const x = (shifts[h.k] ??= blank(h.k)); for (const id of h.ids) x[id] = by; mark(h.k, h.ids); tell(h.k, 'moved'); }
      report.longer.push({ i: body.i, was: hi - lo, now: hi + e1 - lo - e0 });
    }
    // 칸을 가로지르는 철물은 늘리지 않는다: 모자라는 만큼을 말한다
    for (const { own, box } of irons) {
      if (own.some((k) => rigid.has(k))) continue;
      for (const [k, by] of going) { const p = boxes[k]!; if (!meet(box, p, 3) || long(box, 0) < 1.5 * SMALL) continue; const right = mid(box, 0) > mid(p, 0); const lack = right ? 0 - by : by; if (lack > 0.5) report.short.push({ own: own.map((q) => bodies[q]!.i), axis: 0, by: lack }); }
    }
    if (report.halts.length) return { report, checks: [] };
    run(shifts, 0);
    if (report.stops.length) return { report, checks: [] };
    readKins();
  }

  // ── 639차: 쌓인 서랍을 다시 나눌 셈과 더할 서랍의 사본 ──
  const tree = readTree(scene);
  let node = tree?.count ?? -1;
  let births = 0;
  /** 부품 하나를 베낀다: 새 번호와, 구성 나무의 끝에 새 노드 */
  const birth = (from: Body, name = nameOf(tree, from)): Body => {
    const { gone: _, ...rest } = from;
    void _;
    const copy: Body = { ...rest, i: -1 - births++, node, pts: from.pts.map((p): V3 => [...p]), faces: from.faces.map((f) => ({ ...f, node, tri: [...f.tri], loops: f.loops.map((l) => [...l]) })), lines: from.lines.map((l) => ({ ...l, node })), fresh: { like: from.i, name }, ...(from.still[1] && from.still[2] && long(boxOf(from.pts), 0) > SMALL ? { loose: true as const } : {}) };
    if (node >= 0) node++;
    report.fresh.push(from.i);
    return copy;
  };
  const guests = ask.stacks?.length ? (ask.guests ?? []).map((g) => guestOf(scene, sheet, g)) : [];
  const work = ask.stacks?.length
    ? new Restack(bodies, room, chests, piles, guests, ask.stacks, [X0, Z0], {
      sight, mm: mmPerSceneUnit(scene.units), halt, stops: report.stops, birth, copied, plant, mark, tell, drawn: was.drawn,
      drop: (k, ids) => { plug(k, ids); dropHoles(bodies[k]!, new Set(ids)); bodies[k]!.filled = true; },
      shelves: kins.map((x) => ({ i: bodies[x.k]!.i, sides: x.sides, box: hull([...x.own, ...x.irons].map((k) => boxes[k]!)) })),
    }, ways)
    : null;
  if (report.halts.length || report.stops.length) return { report, checks: [] };
  if (work) { boxes = bodies.map((b) => boxOf(b.pts)); made = new Map(); const first = railed; railed = (q, id) => [...first(q, id), ...work.railed(q, id)]; }

  // ── 선반의 높이 ──
  const lifts = [...ask.lifts, ...(work?.lifts ?? [])].filter((s) => Math.abs(s.by) > EPS);
  const allDrops = [...ask.drops, ...(work?.drops ?? [])];
  const allAdds = [...ask.adds, ...(work?.adds ?? []).map((x) => ({ ...x, name: nameOf(tree, bodies[named(x.like)]!) }))];
  const drops = new Set(allDrops.map(named));
  const claims = (h: Hole, but: number): Kin[] => kins.filter((s) => s.k !== but && s.holes.some((x) => x.k === h.k && x.ids[0] === h.ids[0]));
  const find = (i: number): Kin | null => { const s = kins.find((x) => x.k === named(i)); if (!s) { halt('tilt', i); return null; } if (s.held) { report.halts.push({ ...s.held, i }); return null; } return s; };
  /** 그만큼 올리면 다른 홈이나 구멍을 넘어 다른 면에 놓이나 */
  const jumps = (h: Hole, by: number): boolean => {
    const b = bodies[h.k]!;
    if (h.open) { if (!s8(h)) return false; const [lo, hi] = [Math.min(h.box[0][2], h.box[0][2] + by), Math.max(h.box[1][2], h.box[1][2] + by)]; return [...holesOf(h.k), ...openings(h.k, 2)].some((x) => x.ids[0] !== h.ids[0] && mid(x.box, 2) > lo && mid(x.box, 2) < hi); }
    loopsOf(b);
    const set = new Set(h.ids);
    return b.faces.some((f) => !f.raw && !f.tri.every((i) => set.has(i)) && f.loops.some((l) => set.has(l[0]!)) && !holds(b, f, f.loops.filter((l) => set.has(l[0]!)).flat().map((i): V3 => { const p = b.pts[i]!; return [p[0], p[1], p[2] + by]; }), set));
  };
  /** 네모난 홈인가: 점이 모두 네모의 모서리 위에 있고 여덟 귀가 다 있다(금을 그어 나눈 판은 모서리의 가운데에도 점이 있다) */
  const s8 = (h: Hole, b = bodies[h.k]!): boolean => {
    const corners = new Set<number>();
    for (const i of h.open ?? h.ids) {
      const [lo, hi] = ([0, 1] as const).map((e) => ([0, 1, 2] as const).map((c) => Math.abs(b.pts[i]![c] - h.box[e][c]) < EPS)) as [boolean[], boolean[]];
      const on = lo.filter((v, c) => v || hi[c]).length;
      if (on < 2) return false;
      if (on === 3) corners.add(hi.reduce((n, v, c) => n + (v ? 1 << c : 0), 0));
    }
    return corners.size === 8;
  };
  // ── 빼기: 맨 먼저 한다. 뺀 자리를 지나가거나 그 가까이에 새로 내는 것이 옛 구멍에 걸리지 않게 ──
  /** 더할 것의 본보기: 선반의 번호 → 메우거나 옮기기 앞의 이음과 자리, 그 구멍이 난 판들. 옮긴 다음에 다시 읽으면 새 자리 곁의 경첩 받침의 구멍까지 제 것으로 본다 */
  const models = new Map<number, { s: Kin; base: number; hosts: Map<number, Body> }>();
  for (const { like } of allAdds) { const s = models.has(like) ? null : find(like); if (s) models.set(like, { s, base: boxes[s.k]![0][2], hosts: new Map([...new Set(s.holes.map((h) => h.k))].map((k) => [k, copied(bodies[k]!)] as const)) }); }
  /** 함께 뺀 두 선반이 나눠 쓰던 구멍은 한 번만 */
  const shut = new Set<readonly number[]>();
  for (const i of allDrops) {
    const own = kin0.get(named(i));
    const s = (own && !own.held && kins.find((x) => x.k === own.k)) || find(i);
    if (!s) continue;
    for (const h of s.holes) {
      if (shut.has(h.ids) || claims(h, s.k).some((x) => !drops.has(x.k))) continue;
      const host = bodies[h.k]!;
      plug(h.k, h.open ?? h.ids);
      if (h.open) { if (!sealed(host, h.open)) halt('open', host.i); } else dropHoles(host, new Set(h.ids));
      shut.add(h.ids);
      host.filled = true;
      tell(h.k, 'shut');
    }
    for (const k of [...s.own, ...s.irons, ...(own?.irons ?? [])]) bodies[k]!.gone = true;
  }
  if (report.halts.length) return { report, checks: [] };
  work?.clear();
  if (shut.size || work) readKins();
  if (lifts.length || work) {
    const leaps: { h: Hole; by: number; side: number }[] = [];
    const shifts: (Float64Array | null)[] = bodies.map(() => null);
    const up = new Map(lifts.map((s) => [named(s.i), s.by] as const));
    for (const { i, by } of lifts) {
      const s = find(i);
      if (!s) continue;
      for (const k of [...s.own, ...s.irons]) shifts[k] = blank(k, by);
      if (s.rows.length) {
        const off = spotsOf(s).reduce((m, v) => { const d = boxes[s.k]![0][2] + by - v; return Math.abs(d) < Math.abs(m) ? d : m; }, Infinity);
        if (Math.abs(off) > 0.3) halt('raster', i, off);
      }
      for (const h of s.holes) {
        const other = claims(h, s.k).find((x) => !drops.has(x.k) && Math.abs((up.get(x.k) ?? 0) - by) > EPS);
        if (other) { halt('both', bodies[h.k]!.i, by, bodies[other.k]!.i); continue; }
        tell(h.k, 'moved');
        if (jumps(h, by)) { leaps.push({ h, by, side: s.sides.indexOf(h.k) }); continue; }
        const x = (shifts[h.k] ??= blank(h.k));
        for (const id of h.ids) x[id] = by;
        mark(h.k, h.ids);
      }
    }
    work?.shift(shifts, (h, by, side) => {
      tell(h.k, 'moved');
      if (jumps(h, by)) { leaps.push({ h, by, side }); return; }
      const x = (shifts[h.k] ??= blank(h.k));
      for (const id of h.ids) x[id] = by;
      mark(h.k, h.ids);
    });
    if (report.halts.length || report.stops.length) return { report, checks: [] };
    // 다른 홈 너머로 가는 구멍은 다른 면에 놓인다: 걷어 낸 다음 새 자리에 다시 낸다
    const old_ = new Map([...new Set(leaps.map((x) => x.h.k))].map((k) => [k, copied(bodies[k]!)] as const));
    for (const { h } of leaps) { if (!h.open) dropHoles(bodies[h.k]!, new Set(h.ids)); else if (!sealed(bodies[h.k]!, h.open)) halt('open', bodies[h.k]!.i); bodies[h.k]!.filled = true; }
    for (const k of old_.keys()) { const x = shifts[k]; if (x && x.length < bodies[k]!.pts.length) shifts[k] = Float64Array.from({ length: bodies[k]!.pts.length }, (_, n) => x[n] ?? 0); }
    run(shifts, 2);
    for (const { h, by, side } of leaps) {
      const got = h.open ? notched(bodies[h.k]!, [[h.box[0][0], h.box[0][1], h.box[0][2] + by], [h.box[1][0], h.box[1][1], h.box[1][2] + by]], side as 0 | 1) : plant(old_.get(h.k)!, h.ids, bodies[h.k]!, [0, 0, by]);
      if (typeof got === 'string') halt(got, bodies[h.k]!.i); else { mark(h.k, got); work?.again(h.k, h.ids[0]!, got); }
    }
    if (report.halts.length || report.stops.length) return { report, checks: [] };
    readKins();
  }

  // ── 더하기 ──
  work?.drill();
  made = new Map();
  const fresh: number[] = [];
  allAdds.forEach(({ like, left, right, z, name }) => {
    const model = models.get(like);
    const sides: [number, number] = [named(left), named(right)];
    if (!model || sides.some((k) => k < 0)) return;
    const { s, hosts, base } = model;
    const b = boxes[s.k]!;
    const dz = Z0 + z - b[0][2];
    /** 구멍은 본보기를 옮기기 앞의 자리에서 */
    const up = Z0 + z - base;
    const to = [0, 1].map((e) => { const [p, q] = [boxes[s.sides[e]!]!, boxes[sides[e]!]!]; return e ? q[0][0] - p[0][0] : q[1][0] - p[1][0]; }) as [number, number];
    if (long(b, 0) + to[1] - to[0] < LEAST) return halt('room', like, LEAST - long(b, 0) - to[1] + to[0]);
    const end = (x: Box): number => along(x, [b[0][0], b[1][0]], to);
    // ── 판의 구멍 ──
    for (const h of s.holes) {
      const e = s.sides.indexOf(h.k);
      const host = e < 0 ? h.k : sides[e]!;
      const by: V3 = [e < 0 ? end(h.box) : to[e as 0 | 1], 0, up];
      // 바로 그 자리에 다른 선반의 구멍이 이미 뚫려 지나가면 함께 쓴다
      if (holesOf(host).some((q) => ([0, 1, 2] as const).every((c) => Math.abs(mid(q.box, c) - mid(h.box, c) - by[c]) < 0.1 && Math.abs(long(q.box, c) - long(h.box, c)) < 0.1))) continue;
      const got = e >= 0 && (h.open || long(h.box, 1) > 3 * long(h.box, 2)) && s8(h, hosts.get(h.k)) ? notched(bodies[host]!, grooveAt(s, h, e as 0 | 1, boxes[host]!, by), e as 0 | 1) : plant(hosts.get(h.k)!, h.ids, bodies[host]!, by);
      if (typeof got === 'string') { halt(got, bodies[host]!.i); continue; }
      mark(host, got);
      tell(host, 'made');
      bodies[host]!.filled = true;
      made.delete(host);
    }
    for (const r of s.rows) {
      const e = s.sides.indexOf(r.h.k) as 0 | 1;
      const want = mid(r.h.box, 2) + up;
      const list = holesOf(sides[e]!).filter((q) => (e ? q.box[0][0] < boxes[sides[1]]![0][0] + 0.1 : q.box[1][0] > boxes[sides[0]]![1][0] - 0.1) && Math.abs(mid(q.box, 1) - mid(r.h.box, 1)) < 1 && Math.abs(long(q.box, 2) - long(r.h.box, 2)) < 0.3);
      const off = list.reduce((m, q) => { const d = want - mid(q.box, 2); return Math.abs(d) < Math.abs(m) ? d : m; }, Infinity);
      if (Math.abs(off) > 0.3) halt('raster', like, Number.isFinite(off) ? off : 0, Number.isFinite(off) ? undefined : bodies[sides[e]!]!.i);
    }
    // ── 선반과 딸린 것 ──
    let first = true;
    for (const k of [...s.own, ...s.irons]) {
      const from = bodies[k]!;
      const at0 = boxes[k]!;
      const copy = first ? birth(from, name) : birth(from);
      first = false;
      if (k === s.k && perches.has(k)) perches.set(bodies.length, perches.get(k)!);
      const spans = long(at0, 0) > 0.5 * long(b, 0) && from.row >= 0 && !from.still[0];
      const out = new Float64Array(copy.pts.length);
      if (spans) {
        const [lo, hi] = [at0[0][0], at0[1][0]];
        copy.pts.forEach((p, m) => { out[m] = p[0] - lo < hi - p[0] ? to[0] : to[1]; });
        loopsOf(copy);
        const feats = featuresOf(copy, k, 0, [lo, hi]);
        feats.forEach((f, m) => { const twin = feats.some((g, x) => x !== m && g.comp === f.comp && !g.main); const by = f.end >= 0 ? to[f.end as 0 | 1] : along(f.box, [lo, hi], to, twin); for (const p of f.ids) out[p] = by; });
      } else out.fill(end(at0));
      const holder = [copy];
      shiftAll(holder, [new Float64Array(copy.pts.length).fill(dz)], 2, report.stops);
      if (out.some((v) => Math.abs(v) > EPS)) shiftAll(holder, [out], 0, report.stops);
      fresh.push(bodies.push(copy) - 1);
      boxes.push(boxOf(copy.pts));
    }
  });
  if (report.halts.length || report.stops.length) return { report, checks: [] };
  boxes = bodies.map((b) => boxOf(b.pts));
  made = new Map();

  // ───────────────────────── 지킬 수 있었나 ─────────────────────────

  for (const k of mine.keys()) {
    const [now, had] = [crowd(k), clashes0[k] ?? clashes0[named(bodies[k]!.fresh!.like)] ?? { hit: 0, out: 0, web: 0 }];
    if (now.hit > had.hit + EPS) halt('hit', bodies[k]!.fresh?.like ?? bodies[k]!.i, now.hit);
    if (now.web > had.web + EPS) halt('web', bodies[k]!.fresh?.like ?? bodies[k]!.i, WEB - now.web);
    if (now.out > had.out + EPS) halt('out', bodies[k]!.fresh?.like ?? bodies[k]!.i, now.out);
  }
  const changed = bodies.flatMap((b, k) => (!b.gone && (k >= count0 || ([0, 1, 2] as const).some((c) => Math.abs(boxes[k]![0][c] - old[k]![0][c]) > EPS || Math.abs(boxes[k]![1][c] - old[k]![1][c]) > EPS)) ? [k] : []));
  // 선반의 끝이 남의 구멍을 덮나
  for (const k of changed) {
    if (bodies[k]!.row < 0 || !lying(k) || bodies[k]!.gone || busy(k) || work?.owns(k)) continue;
    const sides = ([0, 1] as const).map((e) => sideOf(k, e, boards.filter((q) => !bodies[q]!.gone)));
    if (sides.some((q) => q < 0)) continue;
    const by = coversOf(k, sides, covered0.get(k));
    if (by > 0) halt('cover', bodies[k]!.fresh?.like ?? bodies[k]!.i, by, bodies[sides[0]!]!.i);
  }
  // 같은 칸의 다른 선반을 얹은 다보 구멍을 덮나: 그 다보를 꽂을 수 없다
  const moved = new Set(changed);
  for (const [o, l] of perches) for (const k of boards.concat(fresh)) {
    if (k === o || bodies[k]!.gone || bodies[o]!.gone || (!moved.has(k) && !moved.has(o)) || !lying(k) || bodies[k]!.row < 0) continue;
    if (lap(boxes[k]!, boxes[o]!, 0) < LEAST) continue;
    const over = (b: Box, c: Box): number => l.reduce((m, h) => { const z = c[0][2] + h.up; return lap([[0, h.y - h.r, 0], [0, h.y + h.r, 0]], b, 1) > 0.5 ? Math.max(m, Math.min(z + h.r, b[1][2]) - Math.max(z - h.r, b[0][2])) : m; }, 0);
    const by = over(boxes[k]!, boxes[o]!);
    if (by > (k < count0 && o < count0 ? over(old[k]!, old[o]!) : 0) + 0.5) halt('cover', bodies[k]!.fresh?.like ?? bodies[k]!.i, by);
  }
  const nowT = solidsOf(bodies);
  const seen = new Set<number>();
  const told2 = (k: number): number => bodies[k]!.fresh?.like ?? bodies[k]!.i;
  for (const k of changed) for (const o of bodies.keys()) {
    const key = Math.min(k, o) * bodies.length + Math.max(k, o);
    if (o === k || bodies[o]!.gone || seen.has(key) || !meet(boxes[k]!, boxes[o]!, -EPS)) continue;
    seen.add(key);
    const now = overlap(nowT[k]!, nowT[o]!)?.deep ?? 0;
    if (now <= BITE) continue;
    const [p, q] = [bodies[k]!.fresh ? named(bodies[k]!.fresh!.like) : k, bodies[o]!.fresh ? named(bodies[o]!.fresh!.like) : o];
    const before = work && (work.owns(k) || work.owns(o)) ? work.before(k, o) : k < count0 && o < count0 ? (meet(old[k]!, old[o]!, -EPS) ? (overlap(was.drawn[k]!, was.drawn[o]!)?.deep ?? 0) : 0) : near2(p, q, o);
    if (now > before + BITE) halt('bite', told2(k), now, told2(o));
  }
  /** 더한 부품이 제 짝과 처음부터 물려 있던 만큼(홈에 든 선반, 구멍보다 굵게 그린 다보): 본보기가 같은 쪽의 판과 물린 만큼 */
  function near2(p: number, q: number, o: number): number {
    const [, host] = [p, q];
    const same = meet(old[p]!, old[host]!, -EPS) && p !== host ? (overlap(was.drawn[p]!, was.drawn[host]!)?.deep ?? 0) : 0;
    if (same || !upright(o)) return same;
    const s = boards.find((x) => shelfAt.has(x) && [...shelfAt.get(x)!.own, ...shelfAt.get(x)!.irons].includes(p));
    return s === undefined ? 0 : shelfAt.get(s)!.sides.reduce((m, x) => Math.max(m, meet(old[p]!, old[x]!, -EPS) ? (overlap(was.drawn[p]!, was.drawn[x]!)?.deep ?? 0) : 0), 0);
  }
  work?.check(boxes, boards.concat(fresh));
  // 이 가구의 것이 아닌 것(칸에 넣은 가전)에 걸리나
  {
    const mm = mmPerSceneUnit(scene.units);
    const own = new Set(bodies.map((b) => b.i));
    const aparts: readonly Apart[] = all.length ? all : apartsOf({ scene, tree }, sheet.list);
    aparts.forEach((a, i) => {
      if (own.has(i)) return;
      const { tris } = pieceOf({ scene }, a, [0, 0, 0]);
      const t = new Float64Array(tris.length);
      for (let n = 0; n < tris.length; n += 3) t.set(into(sight, [tris[n]! / mm, tris[n + 1]! / mm, tris[n + 2]! / mm]), n);
      const box = boxOf(Array.from({ length: t.length / 3 }, (_, n): V3 => [t[3 * n]!, t[3 * n + 1]!, t[3 * n + 2]!]));
      for (const k of changed) {
        if (!meet(boxes[k]!, box, -EPS)) continue;
        const now = overlap(nowT[k]!, t)?.deep ?? 0;
        const before = k < count0 && meet(old[k]!, box, -EPS) ? (overlap(was.drawn[k]!, t)?.deep ?? 0) : 0;
        if (now > before + BITE) halt('bite', told2(k), now, i);
      }
    });
  }
  if (report.halts.length) return { report, checks: [] };
  report.drilled = [...told].flatMap(([k, x]) => (bodies[k]!.fresh ? [] : [{ i: bodies[k]!.i, ...x }]));
  report.went = bodies.flatMap((b) => (b.gone && !b.fresh ? [b.i] : []));
  report.left = unsure.filter((x) => !report.plugs.some((p) => p.i === x.i && Math.abs(p.at[0] - x.at[0]) < 0.1 && Math.abs(p.at[1] - x.at[1]) < 0.1 && Math.abs(p.deep - x.deep) < 0.1));
  if (work) [report.slips, report.talls, report.proud, report.bare] = [work.slips, work.talls, work.proud, [...work.bare]];
  return { ...closing(scene, sheet, read, guests.length ? { ...was, before: new Map([...guests.flatMap((g) => [...g.before]), ...was.before]), placed: new Map([...guests.flatMap((g) => [...g.placed]), ...was.placed]) } : was, report, shown, []), report };
}

/** 판의 구멍: 윤곽이 아닌 고리의 덩이 */
function holesIn(b: Body, k: number, box: Box): Hole[] {
  const sets = new Map<number, number[]>();
  if (b.row >= 0) { loopsOf(b); for (const f of featuresOf(b, k, 2, [box[0][2], box[1][2]])) if (!f.main) sets.set(f.comp, [...(sets.get(f.comp) ?? []), ...f.ids]); }
  return [...sets.values()].map((ids): Hole => ({ k, ids, box: boxOf(ids.map((p) => b.pts[p]!)) }));
}
const seated = (t: InsideTray, seat: (l: readonly number[]) => number[]): Room['trays'][number] => ({ front: seat(t.front), box: seat(t.box), rails: t.rails.map(seat).filter((l) => l.length), grips: t.grips.map(seat).filter((l) => l.length), ...(t.odd ? { odd: t.odd } : {}) });
/** 639차: 본보기로 쓸 서랍이 든 다른 가구. 그 가구를 앞에서 본 좌표로 읽는다 */
function guestOf(scene: Scene3d, sheet: PlateSheet, g: NonNullable<InsideAsk['guests']>[number]): Guest & Pick<Was, 'before' | 'placed'> {
  const { bodies, sight } = readBodies(scene, sheet, g);
  const at = new Map(bodies.map((b, k) => [b.i, k] as const));
  const seat = (l: readonly number[]): number[] => l.flatMap((i) => at.get(i) ?? []);
  const boxes = bodies.map((b) => boxOf(b.pts));
  const [leaves, trays] = [g.leaves.map(seat), g.trays.map((t) => seated(t, seat))];
  const busy = new Set([...leaves.flat(), ...trays.flatMap((t) => [...t.front, ...t.box, ...t.rails.flat(), ...t.grips.flat()])]);
  const made = new Map<number, Hole[]>();
  const room: Room = { bodies, box: (k) => boxes[k]!, holesOf: (k) => { let l = made.get(k); if (!l) made.set(k, (l = holesIn(bodies[k]!, k, boxes[k]!))); return l; }, boards: bodies.flatMap((b, k) => (b.row >= 0 && b.iron < 0 && !busy.has(k) ? [k] : [])), leaves, trays };
  return { room, chests: chestsOf(room), drawn: solidsOf(bodies), before: new Map(bodies.map((b, k) => [b.i, boxes[k]!] as const)), placed: new Map(bodies.map((b) => [b.i, boxOf(b.pts.map((p) => outof(sight, p)))] as const)) };
}
/** 꼭짓점과 면까지 베낀 것 */
const copied = (b: Body): Body => ({ ...b, pts: b.pts.map((p): V3 => [...p]), faces: b.faces.map((f) => ({ ...f, loops: f.loops.map((l) => [...l]), tri: [...f.tri] })), lines: b.lines.map((l) => ({ ...l })) });
/** 더한 부품의 이름: 처음 것이 그룹이나 컴포넌트에서 얻은 이름 그대로 */
function nameOf(tree: ReturnType<typeof readTree>, b: Body): string {
  return tree && b.node >= 0 ? tree.names[b.node] || (tree.definitionNames[tree.definition[b.node]!] ?? '') : '';
}
/** 면의 고리 안에 점들이 온전히 드나 */
function holds(b: Body, f: Body['faces'][number], pts: readonly V3[], /** 없는 것으로 볼 고리의 점들 */ but: ReadonlySet<number> = new Set()): boolean {
  if (f.raw || !f.loops.length) return false;
  const { flat } = frameOf(f.n, b.pts[f.loops[0]![0]!]!);
  const loops = f.loops.flatMap((l) => (but.has(l[0]!) ? [] : [l.map((i) => flat(b.pts[i]!))]));
  return pts.every((p) => { const [x, y] = flat(p); let on = false; for (const l of loops) l.forEach((a, k) => { const c = l[(k + 1) % l.length]!; if (a[1] > y !== c[1] > y && x < a[0] + ((c[0] - a[0]) * (y - a[1])) / (c[1] - a[1])) on = !on; }); return on; });
}
/** 판 하나의 구멍을 다른 자리(다른 판)에 그대로 낸다. 새 꼭짓점들. face: 구멍이 들어갈 평평한 면이 없다, deep: 그 판을 뚫고 나간다 */
function plant(from: Body, ids: readonly number[], to: Body, by: V3): number[] | 'face' | 'deep' {
  const set = new Set(ids);
  loopsOf(from);
  loopsOf(to);
  const moved = (i: number): V3 => { const p = from.pts[i]!; return [p[0] + by[0], p[1] + by[1], p[2] + by[2]]; };
  // 면을 뒤집어 그린 판이 있다: 새 판의 안팎이 본보기와 반대면 고리와 벽도 뒤집는다
  const mouths: { loops: number[][]; face: Body['faces'][number]; turn: boolean; spot: V3 }[] = [];
  const walls = from.faces.filter((f) => f.tri.every((i) => set.has(i)));
  for (const f of from.faces) {
    if (walls.includes(f)) continue;
    const own = f.loops.filter((l) => set.has(l[0]!));
    if (!own.length) continue;
    const pts = own.flat().map(moved);
    const same = (g: Body['faces'][number]): number => g.n[0] * f.n[0] + g.n[1] * f.n[1] + g.n[2] * f.n[2];
    const face = to.faces.find((g) => Math.abs(same(g)) > 0.99999 && Math.abs(g.n.reduce((s, v, c) => s + v * (to.pts[g.tri[0]!]![c]! - pts[0]![c]!), 0)) < 0.05 && holds(to, g, pts));
    if (!face) return 'face';
    mouths.push({ loops: own, face, turn: same(face) < 0, spot: pts[0]! });
  }
  if (!mouths.length) return 'face';
  // 막힌 구멍의 바닥은 새 판 속에 남아야 한다
  const [b, hole] = [boxOf(to.pts), boxOf(ids.map(moved))];
  if (([0, 1, 2] as const).some((c) => hole[0][c] < b[0][c] - 0.05 || hole[1][c] > b[1][c] + 0.05)) return 'deep';
  if (mouths.length === 1) { const c = ([0, 1, 2] as const).reduce((m, x) => (Math.abs(mouths[0]!.face.n[x]) > Math.abs(mouths[0]!.face.n[m]) ? x : m), 0 as 0 | 1 | 2); const at = mouths[0]!.spot[c]; const left = Math.abs(hole[1][c] - at) < Math.abs(hole[0][c] - at) ? hole[0][c] - b[0][c] : b[1][c] - hole[1][c]; if (left < 0.5) return 'deep'; }
  const map = new Map(ids.map((i) => [i, to.pts.push(moved(i)) - 1] as const));
  const { face: like, turn } = mouths[0]!;
  const mapped = (l: readonly number[], back: boolean): number[] => { const out = l.map((i) => map.get(i)!); return back ? out.reverse() : out; };
  for (const m of mouths) { m.face.loops = [...m.face.loops, ...m.loops.map((l) => mapped(l, m.turn))]; refill(to, m.face); }
  for (const f of walls) to.faces.push({ ...f, item: like.item, node: like.node, ...(like.skin ? { skin: like.skin } : {}), n: turn ? [0 - f.n[0], 0 - f.n[1], 0 - f.n[2]] : f.n, loops: f.loops.map((l) => mapped(l, turn)), tri: mapped(f.tri, turn) });
  const curves = new Map<string, number>();
  let most = to.lines.reduce((m, l) => Math.max(m, l.curve), 0) | 1;
  const node = to.lines[0]?.node ?? like.node;
  for (const l of [...from.lines]) if (map.has(l.a) && map.has(l.b) && set.has(l.a) && set.has(l.b)) {
    const key = `${l.item} ${l.curve}`;
    if (l.curve > 0 && !curves.has(key)) curves.set(key, (most += 2) - (l.curve % 2 ? 0 : 1));
    to.lines.push({ ...l, node, a: map.get(l.a)!, b: map.get(l.b)!, curve: l.curve > 0 ? curves.get(key)! : l.curve });
  }
  return [...map.values()];
}
/** 세운 판의 면(오른쪽을 보면 0, 왼쪽이면 1)에 네모난 홈을 새로 낸다(판의 끝까지 트였거나 그 안에서 멈춘 것). 새 꼭짓점들. 네모에 닿는 면마다 그 네모를 뺀 고리로 다시 적고, 벽과 바닥을 더한다 */
function notched(b: Body, [lo, hi]: Box, way: 0 | 1): number[] | 'face' | 'deep' | 'open' | 'hit' {
  loopsOf(b);
  const all = boxOf(b.pts);
  // 판 밖으로 나간 몫은 판의 끝까지다
  const g: Box = [[lo[0], Math.max(lo[1], all[0][1]), lo[2]], [hi[0], Math.min(hi[1], all[1][1]), hi[2]]];
  const level = way ? all[0][0] : all[1][0];
  if (way) g[0][0] = level; else g[1][0] = level;
  if (way ? all[1][0] - g[1][0] < 0.5 : g[0][0] - all[0][0] < 0.5) return 'deep';
  if (g[0][2] < all[0][2] + 1 || g[1][2] > all[1][2] - 1) return 'face';
  const ends = ([0, 1] as const).filter((e) => Math.abs(g[e][1] - all[e][1]) < EPS);
  const start = b.pts.length;
  const at = new Map<string, number>();
  const spot = (p: V3): number => { const key = p.map((v) => Math.round(v * 100)).join(); let i = at.get(key); if (i === undefined) at.set(key, (i = b.pts.push(p) - 1)); return i; };
  const near = (p: V3, q: V3): boolean => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < EPS;
  const corner = (x: 0 | 1, y: 0 | 1, z: 0 | 1): V3 => [g[x][0], g[y][1], g[z][2]];
  const deep = (way ? 1 : 0) as 0 | 1, top = (way ? 0 : 1) as 0 | 1;
  /** 그 평면의 네모 하나를 뺄 것: 고리(반시계 여부는 면을 보고 정한다) */
  const rects: { n: V3; ring: V3[] }[] = [
    { n: [way ? -1 : 1, 0, 0], ring: [corner(top, 0, 0), corner(top, 1, 0), corner(top, 1, 1), corner(top, 0, 1)] },
    ...ends.map((e) => ({ n: [0, e ? 1 : -1, 0] as V3, ring: [corner(top, e, 0), corner(top, e, 1), corner(deep, e, 1), corner(deep, e, 0)] })),
  ];
  const cut: { face: Body['faces'][number]; loops: number[][] }[] = [];
  let like: Body['faces'][number] | null = null;
  /** 면을 뒤집어 그린 판이면 −1 */
  let out = 1;
  for (const { n, ring } of rects) {
    const mine = b.faces.filter((f) => !f.raw && Math.abs(f.n[0] * n[0] + f.n[1] * n[1] + f.n[2] * n[2]) > 0.99999 && Math.abs(n.reduce((s, v, c) => s + v * (b.pts[f.tri[0]!]![c]! - ring[0]![c]!), 0)) < 0.02);
    const c: V3 = [0, 1, 2].map((k) => ring.reduce((s, p) => s + p[k]! / 4, 0)) as V3;
    // 금을 그어 면을 나눈 판에서는 네모가 두 면에 걸칠 수 있다: 한 면에 온전히 들 때만 낸다
    const face = mine.find((f) => holds(b, f, [c, ...ring.map((p): V3 => [0, 1, 2].map((k) => c[k]! + 0.999 * (p[k]! - c[k]!)) as V3)]));
    if (!face) return 'face';
    if (!like) [like, out] = [face, Math.sign(face.n[0] * n[0] + face.n[1] * n[1] + face.n[2] * n[2])];
    const { flat } = frameOf(face.n, b.pts[face.loops[0]![0]!]!);
    const turn = ring.reduce((s, p, k) => { const [u, v] = [flat(p), flat(ring[(k + 1) % 4]!)]; return s + u[0] * v[1] - v[0] * u[1]; }, 0) > 0 ? ring : [...ring].reverse();
    // 면의 변을 네모의 귀에서 나눈다
    const edges: [number, number][] = [];
    for (const l of face.loops) l.forEach((i, k) => {
      const j = l[(k + 1) % l.length]!;
      const [p, q] = [b.pts[i]!, b.pts[j]!];
      const len = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      const on = turn.flatMap((r) => { const t = ((r[0] - p[0]) * (q[0] - p[0]) + (r[1] - p[1]) * (q[1] - p[1]) + (r[2] - p[2]) * (q[2] - p[2])) / (len * len); const m: V3 = [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1]), p[2] + t * (q[2] - p[2])]; if (near(r, p)) at.set(r.map((v) => Math.round(v * 100)).join(), i); else if (near(r, q)) at.set(r.map((v) => Math.round(v * 100)).join(), j); return t * len > EPS && t * len < len - EPS && near(r, m) ? [{ t, r }] : []; }).sort((x, y) => x.t - y.t);
      [...on.map((x) => spot(x.r)), j].reduce((from, to) => { edges.push([from, to]); return to; }, i);
    });
    const box = turn.map(spot);
    const sides = box.map((i, k): [number, number] => [i, box[(k + 1) % 4]!]);
    const same = ([i, j]: [number, number], l: readonly [number, number][]): boolean => l.some(([p, q]) => p === i && q === j);
    const left = [...edges.filter((e) => !same(e, sides)), ...sides.filter((e) => !same(e, edges)).map(([i, j]): [number, number] => [j, i])];
    // 네모가 변에 한 줄로 붙어 있지 않으면(다른 홈이나 구멍에 걸침) 이을 수 없다
    const next = new Map<number, number>();
    for (const [i, j] of left) { if (next.has(i)) return 'hit'; next.set(i, j); }
    const loops: number[][] = [];
    while (next.size) { const first = next.keys().next().value!; const l: number[] = []; let i = first; while (next.has(i)) { l.push(i); const j = next.get(i)!; next.delete(i); i = j; } if (i !== first || l.length < 3) return 'hit'; loops.push(l); }
    cut.push({ face, loops });
  }
  const flatOf = (f: Body['faces'][number]): ((i: number) => P2) => { const { flat } = frameOf(f.n, b.pts[f.loops[0]![0]!]!); return (i) => flat(b.pts[i]!); };
  for (const { face, loops } of cut) {
    const q = flatOf(face);
    const area = (l: readonly number[]): number => l.reduce((s, i, k) => { const [u, v] = [q(i), q(l[(k + 1) % l.length]!)]; return s + u[0] * v[1] - v[0] * u[1]; }, 0);
    const outer = loops.filter((l) => area(l) > 0);
    if (!outer.length) return 'hit';
    // 앞뒤로 모두 트인 홈은 면을 둘로 가른다
    const within = (l: readonly number[], [x, y]: P2): boolean => { let on = false; l.forEach((i, k) => { const [a, c] = [q(i), q(l[(k + 1) % l.length]!)]; if (a[1] > y !== c[1] > y && x < a[0] + ((c[0] - a[0]) * (y - a[1])) / (c[1] - a[1])) on = !on; }); return on; };
    const made = outer.map((l) => ({ ...face, loops: [l, ...loops.filter((h) => area(h) < 0 && within(l, q(h[0]!)))], tri: [...face.tri] }));
    for (const f of made) refill(b, f);
    b.faces = [...b.faces.filter((f) => f !== face), ...made];
  }
  const wall = (ring: V3[], way_: V3): void => { const n = way_.map((v) => out * v) as V3; const ids = ring.map(spot); const f = { ...like!, n, raw: false, tri: [] as number[], loops: [ids] }; const { flat } = frameOf(n, b.pts[ids[0]!]!); const area = ids.reduce((s, i, k) => { const [u, v] = [flat(b.pts[i]!), flat(b.pts[ids[(k + 1) % 4]!]!)]; return s + u[0] * v[1] - v[0] * u[1]; }, 0); if (area < 0) f.loops = [[...ids].reverse()]; refill(b, f); b.faces.push(f); };
  wall([corner(deep, 0, 0), corner(deep, 1, 0), corner(deep, 1, 1), corner(deep, 0, 1)], [way ? -1 : 1, 0, 0]);
  wall([corner(0, 0, 0), corner(1, 0, 0), corner(1, 1, 0), corner(0, 1, 0)], [0, 0, 1]);
  wall([corner(0, 0, 1), corner(1, 0, 1), corner(1, 1, 1), corner(0, 1, 1)], [0, 0, -1]);
  for (const e of [0, 1] as const) if (!ends.includes(e)) wall([corner(0, e, 0), corner(1, e, 0), corner(1, e, 1), corner(0, e, 1)], [0, e ? -1 : 1, 0]);
  // 모서리: 판의 모서리에서 홈의 입을 덜어 내고 홈의 변을 더한다
  const sample = b.lines.find((l) => l.curve <= 0) ?? b.lines[0];
  if (sample) {
    const put = (i: number, j: number): void => { if (i !== j && !b.lines.some((l) => (l.a === i && l.b === j) || (l.a === j && l.b === i))) b.lines.push({ ...sample, curve: 0, a: i, b: j }); };
    for (const e of ends) {
      const [p, q] = [spot(corner(top, e, 0)), spot(corner(top, e, 1))];
      const inLine = b.lines.find((l) => { const [u, v] = [b.pts[l.a]!, b.pts[l.b]!]; return [0, 1].every((c) => Math.abs(u[c]! - b.pts[p]![c]!) < EPS && Math.abs(v[c]! - b.pts[p]![c]!) < EPS) && Math.min(u[2], v[2]) < g[0][2] + EPS && Math.max(u[2], v[2]) > g[1][2] - EPS; });
      if (!inLine) continue;
      const [low, high] = b.pts[inLine.a]![2] < b.pts[inLine.b]![2] ? [inLine.a, inLine.b] : [inLine.b, inLine.a];
      b.lines = b.lines.filter((l) => l !== inLine);
      b.lines.push({ ...inLine, a: low, b: p }, { ...inLine, a: q, b: high });
    }
    for (const z of [0, 1] as const) { for (const x of [0, 1] as const) put(spot(corner(x, 0, z)), spot(corner(x, 1, z))); for (const e of [0, 1] as const) put(spot(corner(0, e, z)), spot(corner(1, e, z))); }
    for (const e of [0, 1] as const) { put(spot(corner(deep, e, 0)), spot(corner(deep, e, 1))); if (!ends.includes(e)) put(spot(corner(top, e, 0)), spot(corner(top, e, 1))); }
  }
  return [...new Set([...at.values()])].filter((i) => i >= start);
}
/** 한 평면에 놓인 면들의 고리 → 맞닿은 변을 지워 하나로 이은 고리. 한 점에서 갈래가 나면 null */
function woven(loops: readonly (readonly number[])[], at: ReadonlyMap<number, P2>): number[][] | null {
  const ids = [...at.keys()];
  const edges = new Map<string, [number, number]>();
  const put = (i: number, j: number): void => { if (i === j) return; if (!edges.delete(`${j} ${i}`)) edges.set(`${i} ${j}`, [i, j]); };
  for (const l of loops) l.forEach((i, k) => {
    const j = l[(k + 1) % l.length]!;
    const [p, q] = [at.get(i)!, at.get(j)!];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (!(len > EPS)) return;
    // 이웃 면에만 있는 점에서 변을 나눈다
    const on = ids.flatMap((v) => { const r = at.get(v)!; const t = ((r[0] - p[0]) * (q[0] - p[0]) + (r[1] - p[1]) * (q[1] - p[1])) / len; const off = Math.abs((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / len; return v !== i && v !== j && t > EPS && t < len - EPS && off < EPS ? [{ t, v }] : []; }).sort((x, y) => x.t - y.t);
    [...on.map((x) => x.v), j].reduce((from, to) => { put(from, to); return to; }, i);
  });
  const next = new Map<number, number>();
  for (const [i, j] of edges.values()) { if (next.has(i)) return null; next.set(i, j); }
  const out: number[][] = [];
  while (next.size) { const first = next.keys().next().value!; const l: number[] = []; let i = first; while (next.has(i)) { l.push(i); const j = next.get(i)!; next.delete(i); i = j; } if (i !== first) return null; if (l.length > 2) out.push(l); }
  return out;
}
/** 윤곽에 이어진 홈을 메운다: 홈의 벽과 바닥을 걷어 내고, 같은 평면에 놓이게 된 면들을 하나로 잇는다. 이을 수 없으면 false */
function sealed(b: Body, ids: readonly number[]): boolean {
  const set = new Set(ids);
  const box = boxOf(b.pts);
  const hole = boxOf(ids.map((i) => b.pts[i]!));
  // 홈의 바닥이 어느 쪽 면에서 들어왔나: 판의 두께의 쪽이다
  const thin = ([0, 1, 2] as const).find((c) => b.still[c]);
  if (thin === undefined) return false;
  const top = hole[1][thin] > box[1][thin] - EPS;
  const level = top ? box[1][thin] : box[0][thin];
  const on = (i: number): boolean => Math.abs(b.pts[i]![thin] - level) < EPS;
  // 바닥의 점들을 면까지 올리면 벽은 넓이가 없어진다
  const deep = ids.filter((i) => !on(i));
  if (!deep.length) return false;
  for (const i of deep) b.pts[i]![thin] = level;
  const area = (f: Body['faces'][number]): number => { let s = 0; for (let k = 0; k < f.tri.length; k += 3) { const [p, q, r] = [0, 1, 2].map((e) => b.pts[f.tri[k + e]!]!) as [V3, V3, V3]; const [u, v] = [q.map((x, c) => x - p[c]!), r.map((x, c) => x - p[c]!)] as [V3, V3]; s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]); } return s; };
  const touched = b.faces.filter((f) => f.tri.some((i) => set.has(i)));
  const flat = touched.filter((f) => area(f) <= 1e-3);
  b.faces = b.faces.filter((f) => !flat.includes(f));
  // 같은 자리에 겹친 점을 하나로
  const same = new Map<number, number>();
  const used = [...new Set(touched.flatMap((f) => f.tri))];
  for (const i of used) { const twin = [...same.values()].find((j) => Math.hypot(...b.pts[i]!.map((v, c) => v - b.pts[j]![c]!)) < EPS); same.set(i, twin ?? i); }
  const join = (l: readonly number[]): number[] => l.map((i) => same.get(i) ?? i);
  // 면의 쪽마다: 그 평면의 면들을 모아 다시 잇는다
  const left = touched.filter((f) => !flat.includes(f));
  const groups: Body['faces'][] = [];
  for (const f of left) { const g = groups.find(([x]) => x!.n.every((v, c) => Math.abs(v - f.n[c]!) < 1e-6) && Math.abs(x!.n.reduce((s, v, c) => s + v * (b.pts[x!.tri[0]!]![c]! - b.pts[f.tri[0]!]![c]!), 0)) < EPS); if (g) g.push(f); else groups.push([f]); }
  for (const g of groups) {
    if (g.some((f) => f.raw)) return false;
    const old = g.flatMap((f) => f.loops.map(join));
    const { flat: to } = frameOf(g[0]!.n, b.pts[old[0]![0]!]!);
    const q = new Map<number, P2>();
    for (const i of old.flat()) if (!q.has(i)) q.set(i, to(b.pts[i]!));
    const loops = woven(old, q);
    if (!loops?.length) return false;
    // 곧은 변의 가운데에 남은 점은 뺀다
    const slim = loops.map((l) => l.filter((i, k) => { const [p, c, r] = [q.get(l[(k + l.length - 1) % l.length]!)!, q.get(i)!, q.get(l[(k + 1) % l.length]!)!]; return !set.has(i) || Math.abs((c[0] - p[0]) * (r[1] - p[1]) - (c[1] - p[1]) * (r[0] - p[0])) > 1e-6 * Math.hypot(r[0] - p[0], r[1] - p[1]) + 1e-9; }));
    const [first, ...rest] = g;
    first!.loops = slim;
    first!.raw = false;
    refill(b, first!);
    b.faces = b.faces.filter((f) => !rest.includes(f));
  }
  // 홈의 모서리는 걷어 내고, 판의 모서리에서 끊긴 데를 잇는다
  const cut = b.lines.filter((l) => set.has(l.a) || set.has(l.b));
  b.lines = b.lines.filter((l) => !cut.includes(l));
  const ends = cut.filter((l) => set.has(l.a) !== set.has(l.b)).map((l) => ({ l, keep: set.has(l.a) ? l.b : l.a }));
  for (const [n, p] of ends.entries()) for (const q of ends.slice(n + 1)) {
    const [u, v] = [b.pts[p.keep]!, b.pts[q.keep]!];
    const m = b.pts[set.has(p.l.a) ? p.l.a : p.l.b]!;
    const [d, e] = [v.map((x, c) => x - u[c]!), m.map((x, c) => x - u[c]!)] as [V3, V3];
    const along = Math.hypot(d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]);
    if (along < EPS * Math.hypot(...d)) b.lines.push({ ...p.l, a: p.keep, b: q.keep });
  }
  return true;
}
