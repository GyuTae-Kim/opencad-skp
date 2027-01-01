/**
 * 636차: 앞판의 줄과 틈을 맞춘 장면(순수 셈, DOM 없음) — 앞판마다 네 변을 옮기고, 거기 단 것이 함께 가게 한다: 경첩의 컵과 그 경첩, 옆판에 난 받침의 구멍, 손잡이와 그 구멍, 서랍의 통과 레일과 옆판에 난 레일의 구멍. 누구를 얼마나 옮길지는 app/frontjob.ts가 정한다. 꼭짓점을 옮겨 면을 다시 짜는 것은 크기를 바꾼 가구의 것(resize.ts)을 부른다.
 *
 * - 앞판의 구멍: 경첩의 컵과 그 둘레의 나사 구멍은 경첩과 함께, 통에 맞댄 구멍과 통의 판을 끼운 홈은 통과 함께 간다. 나머지(손잡이)는 가까운 변에서의 거리를, 가운데에 있던 것은 가운데를 지킨다. 한 손잡이의 두 구멍은 하나로 본다
 * - 손잡이 나사가 지나는 통의 앞널의 구멍은 손잡이와 함께 간다
 * - 몸통의 구멍: 경첩의 높이 둘레에서 문의 바로 뒤에 난 것이 받침의 구멍이고, 통의 바로 옆에서 그 앞판의 높이에 난 것이 레일의 구멍이다. 다른 판이 그 구멍을 덮고 있으면(선반과 칸막이의 다보) 그것이 아니다
 * - 고른 간격으로 그 밖까지 이어진 구멍(다보 줄, 32 mm 줄)은 그대로 둔다. 거기에만 단 것은 간격의 배수만큼만 옮길 수 있고, 아니면 짓지 않고 말한다(raster). 두 앞판이 함께 쓰는 구멍도 같은 만큼 갈 때만 옮긴다(both)
 * - 옮긴 뒤 둘레의 살로 새로 파고드는 것이 있으면 짓지 않는다(bite): 레일이 선반에 걸림, 통이 가로대에 걸림, 안으로 든 문이 옆판에 닿음
 * - 일의 양: 바뀌는 앞판의 수 × 그 가구의 구멍의 수, 옮긴 것마다 상자가 겹치는 부품과의 삼각형
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import type { FaceReport, FacesAsk, SceneParts } from '../app/protocol';
import { mmPerSceneUnit } from '../app/units';
import { overlap } from './clash';
import type { PlateSheet } from './plates';
import type { V3 } from './remesh';
import { type Box, boxOf, closing, type Feature, featuresOf, hull, into, loopsOf, readBodies, type Resized, Sets, shiftAll, solidsOf, wasOf } from './resize';

const EPS = 0.005;
/** 가운데로 볼 차이 · 한 손잡이의 두 구멍으로 볼 가장 먼 사이 · 경첩의 높이에서 받침의 구멍까지 · 문의 뒷면에서 받침의 구멍까지 · 문의 경첩 쪽 변에서 받침을 단 판까지 · 통의 옆에서 레일을 단 판까지 · 새로 파고든 것으로 볼 만큼 · 컵의 나사 구멍까지 */
const [MID, GRIP, PLATE, REACH, NEAR, ASIDE, BITE, SCREW] = [2, 321, 45, 120, 80, 45, 0.3, 32];
interface Hole { k: number; ids: number[]; box: Box }
const mid = (b: Box, c: 0 | 1 | 2): number => (b[0][c] + b[1][c]) / 2;
const long = (b: Box, c: 0 | 1 | 2): number => b[1][c] - b[0][c];
const meet = (a: Box, b: Box, by = 0): boolean => ([0, 1, 2] as const).every((c) => a[0][c] <= b[1][c] + by && a[1][c] >= b[0][c] - by);
type By = readonly [x: number, z: number];

export function facesScene(scene: Scene3d, sheet: PlateSheet, ask: FacesAsk, shown: SceneParts): Omit<Resized, 'report'> & { report: FaceReport } {
  const read = readBodies(scene, sheet, ask);
  const { bodies, sight } = read;
  const first = hull(bodies.filter((b) => b.iron < 0).map((b) => boxOf(b.pts)));
  const size: [number, number, number] = [long(first, 0), long(first, 1), long(first, 2)];
  const report: FaceReport = { size, now: [0, 0, 0], axes: [], parts: [], groups: [], short: [], off: [], parted: [], opened: [], perched: [], flips: [], worse: [], stops: [], lines: new Float32Array(0), halts: [], drilled: [] };
  const was = wasOf(scene, bodies, sight);
  const boxes = bodies.map((b) => boxOf(b.pts));
  const at = new Map(bodies.map((b, k) => [b.i, k] as const));
  const seats = (l: readonly number[]): number[] => l.flatMap((i) => at.get(i) ?? []);
  const mm = mmPerSceneUnit(scene.units);
  // ── 구멍: 판마다 윤곽이 아닌 고리의 덩이 ──
  const made = new Map<number, Hole[]>();
  const holesOf = (k: number): Hole[] => {
    let l = made.get(k);
    if (!l) {
      const b = bodies[k]!;
      const sets = new Map<number, number[]>();
      if (b.row >= 0) { loopsOf(b); for (const f of featuresOf(b, k, 2, [boxes[k]![0][2], boxes[k]![1][2]])) if (!f.main) sets.set(f.comp, [...(sets.get(f.comp) ?? []), ...f.ids]); }
      made.set(k, (l = [...sets.values()].map((ids): Hole => ({ k, ids, box: boxOf(ids.map((p) => b.pts[p]!)) }))));
    }
    return l;
  };
  /** 통째로 옮길 것과, 저마다 옮길 구멍 */
  const rigid = new Map<number, By>();
  const sent = new Map<Hole, By>();
  const halt = (why: FaceReport['halts'][number]['why'], i: number, by: number, j?: number): void => { if (!report.halts.some((h) => h.why === why && h.i === i && h.j === j)) report.halts.push({ why, i, by, ...(j === undefined ? {} : { j }) }); };
  const send = (h: Hole, by: By): void => { const had = sent.get(h); if (had && (Math.abs(had[0] - by[0]) > EPS || Math.abs(had[1] - by[1]) > EPS)) halt('both', bodies[h.k]!.i, had[1] - by[1]); else sent.set(h, by); };
  const faces = ask.faces.flatMap((f) => { const k = at.get(f.i); return k === undefined ? [] : [{ ...f, k, box0: boxes[k]! }]; });
  const fronts = new Set(faces.map((f) => f.k));
  /** 통과, 철물로 세지 않은 레일: 몸통이 아니다 */
  const inBox = new Set(faces.flatMap((f) => [...seats(f.box?.own ?? []), ...(f.box?.rails ?? []).flatMap(seats)]));
  /** 몸통의 판과 거기 난 구멍. 다른 판이 덮고 있는 구멍은 그 판의 것이다 */
  const body = bodies.flatMap((b, k) => (b.row >= 0 && b.iron < 0 && !fronts.has(k) && !inBox.has(k) ? [k] : []));
  const bare = (h: Hole): boolean => !body.some((k) => k !== h.k && meet(boxes[k]!, h.box, 0.5));
  /** 같은 줄에 고른 간격으로 이어진 구멍들의 간격. 모두 own에 든 것이면 줄이 아니다 */
  const pitchOf = (h: Hole, own: ReadonlySet<Hole>): number | null => {
    const kin = holesOf(h.k).filter((q) => ([0, 1, 2] as const).every((c) => Math.abs(long(q.box, c) - long(h.box, c)) < 0.2) && ([0, 1] as const).every((c) => Math.abs(mid(q.box, c) - mid(h.box, c)) < 0.3)).sort((p, q) => mid(p.box, 2) - mid(q.box, 2));
    const n = kin.indexOf(h);
    for (const way of [1, -1] as const) {
      const next = kin[n + way];
      if (!next) continue;
      const step = Math.abs(mid(next.box, 2) - mid(h.box, 2));
      let [lo, hi] = [n, n];
      while (lo > 0 && Math.abs(mid(kin[lo]!.box, 2) - mid(kin[lo - 1]!.box, 2) - step) < 0.2) lo--;
      while (hi + 1 < kin.length && Math.abs(mid(kin[hi + 1]!.box, 2) - mid(kin[hi]!.box, 2) - step) < 0.2) hi++;
      if (hi - lo >= 4 && kin.slice(lo, hi + 1).some((q) => !own.has(q))) return step;
    }
    return null;
  };
  /** 몸통에서 함께 갈 구멍들. 줄 구멍에 단 것이면 간격의 배수만큼만 */
  const drill = (list: readonly Hole[], up: number): void => {
    if (Math.abs(up) <= EPS) { for (const h of list) send(h, [0, 0]); return; }
    const own = new Set(list);
    const steps = list.map((h) => pitchOf(h, own));
    // 따로 낸 구멍이 있으면 그것이 받침이나 레일의 것이고, 거기 지나가는 줄 구멍은 그대로 둔다
    const apart = steps.some((v) => v === null);
    for (const [n, h] of list.entries()) {
      const step = steps[n]!;
      if (step === null) send(h, [0, up]);
      else if (!apart && Math.abs(up - step * Math.round(up / step)) > 0.1) halt('raster', bodies[h.k]!.i, up);
    }
  };
  for (const f of faces) {
    const { k, box0, by: [l, r, lo, hi] } = f;
    const b = bodies[k]!;
    // 그대로인 앞판도 제 경첩과 레일의 구멍을 쥔다: 옆 문과 함께 쓰는 구멍을 옮기지 않게
    const idle = f.by.every((v) => Math.abs(v) <= EPS);
    if (!idle && (b.row < 0 || b.still[0] || b.still[2] || b.skew[0] || b.skew[2])) { report.stops.push({ why: 'skew', axis: 0, i: b.i }); continue; }
    const back = box0[1][1];
    const holes = holesOf(k);
    const free = new Set(holes);
    const take = (h: Hole, by: By): void => { if (free.delete(h)) send(h, by); };
    // ── 경첩 ──
    for (const h of f.hinges) {
      const c = into(sight, h.at.map((v) => v / mm) as V3);
      const irons = h.irons.flatMap(seats);
      for (const q of irons) rigid.set(q, [0, h.up]);
      const near = irons.map((q) => boxes[q]!);
      for (const q of holes) if ((Math.abs(mid(q.box, 0) - c[0]) <= h.r + 1 && Math.abs(mid(q.box, 2) - c[2]) <= h.r + 1) || (q.box[0][1] > box0[0][1] + 0.5 && Math.abs(mid(q.box, 0) - c[0]) <= SCREW && Math.abs(mid(q.box, 2) - c[2]) <= SCREW) || near.some((x) => meet(x, q.box))) take(q, [0, h.up]);
      const left = Math.abs(c[0] - box0[0][0]) < Math.abs(box0[1][0] - c[0]);
      const side = left ? box0[0][0] : box0[1][0];
      drill(body.flatMap((q) => {
        const p = boxes[q]!;
        if (p[0][0] > side + NEAR || p[1][0] < side - NEAR) return [];
        // 세운 판이면 문의 안쪽을 보는 구멍만: 등을 맞댄 옆 장의 옆판에 난 것은 그 장의 것이다
        const inward = (x: Hole): boolean => !bodies[q]!.still[0] || (left ? x.box[1][0] > p[1][0] - 0.1 : x.box[0][0] < p[0][0] + 0.1);
        return holesOf(q).filter((x) => inward(x) && mid(x.box, 1) > back - 1 && mid(x.box, 1) < back + REACH && ((Math.abs(mid(x.box, 2) - c[2]) <= PLATE && Math.abs(mid(x.box, 0) - side) <= NEAR) || near.some((y) => meet(y, x.box))) && bare(x));
      }), h.up);
    }
    // ── 통과 레일 ──
    const box = seats(f.box?.own ?? []);
    const up = f.box?.up ?? 0;
    if (f.box) {
      const rails = f.box.rails.flatMap(seats);
      for (const q of [...box, ...rails]) rigid.set(q, [0, up]);
      const all = hull(box.map((q) => boxes[q]!));
      const held = rails.map((q) => boxes[q]!);
      drill(body.flatMap((q) => {
        const p = boxes[q]!;
        // 통의 바로 옆에 선 판: 통 쪽을 보는 구멍만
        const way: 0 | 1 | null = p[1][0] <= all[0][0] + 1 && all[0][0] - p[1][0] <= ASIDE ? 1 : p[0][0] >= all[1][0] - 1 && p[0][0] - all[1][0] <= ASIDE ? 0 : null;
        if (way === null || !bodies[q]!.still[0]) return [];
        return holesOf(q).filter((x) => ((Math.abs(x.box[way][0] - p[way][0]) < 0.1 && mid(x.box, 2) > box0[0][2] - 5 && mid(x.box, 2) < box0[1][2] + 5 && mid(x.box, 1) > back - 1 && mid(x.box, 1) < all[1][1] + 60) || held.some((y) => meet(y, x.box))) && bare(x));
      }), up);
    }
    if (idle) continue;
    // ── 앞판의 나머지 구멍 ──
    // 몸통에서 뒤로 박은 나사의 구멍: 몸통의 것이 그대로이므로 앞판의 것도 그 자리다
    for (const q of [...free]) if (q.box[0][1] > box0[0][1] + 0.5 && q.box[1][1] > back - 0.1 && body.some((p) => meet(boxes[p]!, q.box, 0.5) && holesOf(p).some((x) => meet(x.box, q.box, 0.5) && Math.abs(mid(x.box, 0) - mid(q.box, 0)) < 1 && Math.abs(mid(x.box, 2) - mid(q.box, 2)) < 1))) take(q, [0, 0]);
    const through = (q: Hole): boolean => q.box[0][1] < box0[0][1] + 0.1 && q.box[1][1] > back - 0.1;
    for (const q of holes) if (f.box && !through(q) && box.some((p) => meet(boxes[p]!, q.box, 0.1) && (q.box[1][1] > back - 0.1))) take(q, [0, up]);
    const rule = (x: Box): By => { const one = (c: 0 | 2, e0: number, e1: number): number => { const [m0, m1] = [x[0][c] - box0[0][c], box0[1][c] - x[1][c]]; return Math.abs(m0 - m1) <= MID ? (e0 + e1) / 2 : m0 < m1 ? e0 : e1; }; return [one(0, l, r), one(2, lo, hi)]; };
    const rest = [...free];
    const grips = f.grips.map((x) => { const own = seats(x); return { own, box: hull(own.map((q) => boxes[q]!)) }; }).filter((x) => x.own.length);
    const sets = new Sets(rest.length + grips.length);
    const over = (x: Box, y: Box): boolean => ([0, 2] as const).every((c) => x[0][c] <= y[1][c] + 2 && x[1][c] >= y[0][c] - 2);
    rest.forEach((p, n) => {
      rest.forEach((q, m) => { if (m > n && ([0, 2] as const).every((c) => Math.abs(long(p.box, c) - long(q.box, c)) < 0.2) && ([[0, 2], [2, 0]] as const).some(([c, o]) => Math.abs(mid(p.box, c) - mid(q.box, c)) < 0.5 && Math.abs(mid(p.box, o) - mid(q.box, o)) <= GRIP)) sets.join(n, m); });
      grips.forEach((g, m) => { if (over(p.box, g.box)) sets.join(n, rest.length + m); });
    });
    const groups = new Map<number, number[]>();
    for (let n = 0; n < rest.length + grips.length; n++) groups.set(sets.find(n), [...(groups.get(sets.find(n)) ?? []), n]);
    for (const own of groups.values()) {
      const mine = own.filter((n) => n < rest.length).map((n) => rest[n]!);
      const by = rule(mine.length ? hull(mine.map((q) => q.box)) : hull(own.map((n) => grips[n - rest.length]!.box)));
      for (const n of own) if (n >= rest.length) for (const q of grips[n - rest.length]!.own) rigid.set(q, by);
      for (const q of mine) {
        // 길게 판 홈의 옆 끝은 저마다 가까운 변을 따라간다(아래에서)
        send(q, by);
        if (!through(q)) continue;
        // 손잡이 나사가 지나는 통의 앞널과 그 밖의 판
        for (const p of box) for (const x of holesOf(p)) if (x.box[0][1] < back + 40 && Math.abs(mid(x.box, 0) - mid(q.box, 0)) < 1 && Math.abs(mid(x.box, 2) - mid(q.box, 2)) < 1) send(x, by);
      }
    }
  }
  if (report.stops.length || report.halts.length) return { report, checks: [] };
  // ── 꼭짓점마다 옮길 만큼 ──
  const shifts = ([0, 2] as const).map((c, e) => bodies.map((b, k): Float64Array | null => {
    const out = new Float64Array(b.pts.length);
    const f = faces.find((x) => x.k === k);
    const whole = rigid.get(k)?.[e] ?? 0;
    out.fill(whole);
    if (f) {
      const [lo, hi] = [boxes[k]![0][c], boxes[k]![1][c]];
      const [e0, e1] = c ? [f.by[2], f.by[3]] : [f.by[0], f.by[1]];
      const box = seats(f.box?.own ?? []);
      b.pts.forEach((p, i) => { out[i] = p[c] - lo < hi - p[c] ? e0 : e1; });
      const feats = featuresOf(b, k, c, [lo, hi]);
      feats.forEach((x, n) => {
        const [m0, m1] = [x.box[0][c] - lo, hi - x.box[1][c]];
        // 두 끝이 저마다의 덩이로 온 긴 홈
        const twin = !x.main && feats.some((q, o) => o !== n && q.comp === x.comp);
        // 통의 밑판을 끼운 열린 홈은 윤곽에 이어져 있다: 통과 함께 간다
        const tray = x.main && x.end < 0 && c === 2 && long(x.box, 1) < long(boxes[k]!, 1) - 0.5 && box.some((p) => meet(boxes[p]!, x.box, 0.5));
        const by = x.end >= 0 ? (x.end ? e1 : e0) : tray ? f.box!.up : Math.abs(m0 - m1) <= MID && !twin ? (e0 + e1) / 2 : m0 < m1 ? e0 : e1;
        if (x.main || twin) for (const p of x.ids) out[p] = by;
      });
      for (const h of holesOf(k)) { const split = feats.filter((x: Feature) => !x.main && x.ids.some((p) => h.ids.includes(p))).length > 1; if (!split) for (const p of h.ids) out[p] = sent.get(h)?.[e] ?? 0; }
    } else for (const h of made.get(k) ?? []) { const by = sent.get(h); if (by) for (const p of h.ids) out[p] = by[e]; }
    return out.some((v) => Math.abs(v) > EPS) ? out : null;
  }));
  // ── 구멍이 판 안에 남고 서로 겹치지 않나 ──
  bodies.forEach((b, k) => {
    const [dx, dz] = [shifts[0]![k], shifts[1]![k]];
    if ((!dx && !dz) || b.row < 0) return;
    const now = (ids: readonly number[]): Box => boxOf(ids.map((i): V3 => { const p = b.pts[i]!; return [p[0] + (dx?.[i] ?? 0), p[1], p[2] + (dz?.[i] ?? 0)]; }));
    const whole = now(b.pts.map((_, i) => i));
    const l = holesOf(k).map((h) => ({ h, box: now(h.ids) }));
    const thin = b.still[0] ? 0 : b.still[1] ? 1 : 2;
    const flat = ([0, 1, 2] as const).filter((c) => c !== thin);
    l.forEach(({ h, box }, n) => {
      for (const c of flat) for (const e of [0, 1] as const) { const [old, left] = [e ? boxes[k]![1][c] - h.box[1][c] : h.box[0][c] - boxes[k]![0][c], e ? whole[1][c] - box[1][c] : box[0][c] - whole[0][c]]; if (left < Math.min(old, 1) - EPS) halt('out', b.i, Math.min(old, 1) - left); }
      l.slice(n + 1).forEach((q) => { const into2 = (x: Box, y: Box): number => ([0, 1, 2] as const).reduce((m, c) => Math.min(m, Math.min(x[1][c], y[1][c]) - Math.max(x[0][c], y[0][c])), Infinity); const [a, z] = [into2(h.box, q.h.box), into2(box, q.box)]; if (z > EPS && z > Math.max(0, a) + EPS) halt('hit', b.i, z); });
    });
  });
  if (report.halts.length) return { report, checks: [] };
  const old = was.drawn;
  for (const [e, c] of ([0, 2] as const).entries()) shiftAll(bodies, shifts[e]!, c, report.stops);
  if (report.stops.length) return { report, checks: [] };
  // ── 새로 걸리는 것 ──
  const moved = bodies.flatMap((_, k) => (shifts.some((s) => s[k]) ? [k] : []));
  const [nowT, nowB] = [solidsOf(bodies), bodies.map((b) => boxOf(b.pts))];
  const seen = new Set<number>();
  // 통을 밑에서 받치던 것(밑에 다는 레일)을 알아보지 못해 두고 가면 서랍이 뜬다. 폭을 다 건너는 판은 받치는 것이 아니다
  for (const f of faces) for (const k of Math.abs(f.box?.up ?? 0) > EPS ? seats(f.box!.own) : []) for (const o of bodies.keys()) {
    const [p, q] = [boxes[k]!, boxes[o]!];
    if (rigid.has(o) || fronts.has(o) || inBox.has(o) || long(q, 0) > 0.3 * (f.box0[1][0] - f.box0[0][0]) || Math.abs(p[0][2] - q[1][2]) > 1 || ([0, 1] as const).some((c) => Math.min(p[1][c], q[1][c]) - Math.max(p[0][c], q[0][c]) < 1)) continue;
    halt('left', bodies[o]!.i, f.box!.up, bodies[k]!.i);
    // 그 둘이 파고든다고 또 말하지 않는다
    for (const q of seats(f.box!.own)) seen.add(Math.min(q, o) * bodies.length + Math.max(q, o));
  }
  for (const k of moved) for (const o of bodies.keys()) {
    const key = Math.min(k, o) * bodies.length + Math.max(k, o);
    if (o === k || seen.has(key) || !meet(nowB[k]!, nowB[o]!, -EPS)) continue;
    seen.add(key);
    const [p, q] = [rigid.get(k), rigid.get(o)];
    if (p && q && Math.abs(p[0] - q[0]) <= EPS && Math.abs(p[1] - q[1]) <= EPS && !made.get(k)?.some((h) => sent.has(h)) && !made.get(o)?.some((h) => sent.has(h))) continue;
    const now = overlap(nowT[k]!, nowT[o]!)?.deep ?? 0;
    if (now <= BITE) continue;
    const before = meet(boxes[k]!, boxes[o]!, -EPS) ? (overlap(old[k]!, old[o]!)?.deep ?? 0) : 0;
    if (now > before + BITE) { const [i, j] = bodies[k]!.iron >= 0 || bodies[o]!.iron < 0 ? [k, o] : [o, k]; halt('bite', bodies[i]!.i, now, bodies[j]!.i); }
  }
  if (report.halts.length) return { report, checks: [] };
  for (const k of body) { const l = (made.get(k) ?? []).filter((h) => Math.abs(sent.get(h)?.[1] ?? 0) > EPS); for (const by of new Set(l.map((h) => sent.get(h)![1]))) report.drilled.push({ i: bodies[k]!.i, n: l.filter((h) => sent.get(h)![1] === by).length, by }); }
  return { ...closing(scene, sheet, read, was, report, shown, [0, 2]), report };
}
