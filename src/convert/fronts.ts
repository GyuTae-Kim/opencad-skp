/**
 * 636차: 앞판의 줄과 틈을 맞춘 장면(순수 셈, DOM 없음) — 앞판마다 네 변을 옮기고, 거기 단 것이 함께 가게 한다: 경첩의 컵과 그 경첩, 옆판에 난 받침의 구멍, 손잡이와 그 구멍, 서랍의 통과 레일과 옆판에 난 레일의 구멍. 누구를 얼마나 옮길지는 app/frontjob.ts가 정한다. 꼭짓점을 옮겨 면을 다시 짜는 것은 크기를 바꾼 가구의 것(resize.ts)을 부른다.
 *
 * - 앞판의 구멍: 경첩의 컵과 그 둘레의 나사 구멍은 경첩과 함께, 통에 맞댄 구멍과 통의 판을 끼운 홈은 통과 함께 간다. 나머지(손잡이)는 가까운 변에서의 거리를, 가운데에 있던 것은 가운데를 지킨다. 한 손잡이의 두 구멍은 하나로 본다
 * - 손잡이 나사가 지나는 통의 앞널의 구멍은 손잡이와 함께 간다
 * - 몸통의 구멍: 경첩의 높이 둘레에서 문의 바로 뒤에 난 것이 받침의 구멍이고, 통의 바로 옆에서 그 앞판의 높이에 난 것이 레일의 구멍이다. 다른 판이 그 구멍을 덮고 있으면(선반과 칸막이의 다보) 그것이 아니다
 * - 고른 간격으로 그 밖까지 이어진 구멍(다보 줄, 32 mm 줄)은 그대로 둔다. 거기에만 단 것은 간격의 배수만큼만 옮길 수 있고, 아니면 짓지 않고 말한다(raster). 두 앞판이 함께 쓰는 구멍도 같은 만큼 갈 때만 옮긴다(both)
 * - 637차: 울거미로 짠 앞판은 부품마다 네 변을 옮긴다(frames.ts movesOf). 폭의 쪽으로는 통째로, 길이의 쪽으로는 두 끝이 저마다 든 대와 함께 가고, 장부 구멍과 홈의 끝은 거기 든 대를 따라간다
 * - 옮긴 뒤 둘레의 살로 새로 파고드는 것이 있으면 짓지 않는다(bite): 레일이 선반에 걸림, 통이 가로대에 걸림, 안으로 든 문이 옆판에 닿음
 * - 일의 양: 바뀌는 앞판의 수 × 그 가구의 구멍의 수, 옮긴 것마다 상자가 겹치는 부품과의 삼각형
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import { clipIn } from '../app/lightjob';
import type { FaceReport, FacesAsk, SceneParts } from '../app/protocol';
import { mmPerSceneUnit } from '../app/units';
import { overlap } from './clash';
import { makeDoors } from './doors';
import type { PlateSheet } from './plates';
import type { V3 } from './remesh';
import { claimOf, fixes, twinOf } from './covered';
import { type Body, type Box, boxOf, closing, type Feature, featuresOf, hull, into, loopsOf, readBodies, type Resized, Sets, shiftAll, type Sight, solidsOf, wasOf } from './resize';

const EPS = 0.005;
const NONE: ReadonlySet<Hole> = new Set();
/** 가운데로 볼 차이 · 한 손잡이의 두 구멍으로 볼 가장 먼 사이 · 경첩의 높이에서 받침의 구멍까지 · 문의 뒷면에서 받침의 구멍까지 · 문의 경첩 쪽 변에서 받침을 단 판까지 · 통의 옆에서 레일을 단 판까지 · 새로 파고든 것으로 볼 만큼 · 컵의 나사 구멍까지 · 앞판의 뒤에서 통까지 */
const [MID, GRIP, PLATE, REACH, NEAR, ASIDE, BITE, SCREW, AWAY] = [2, 321, 45, 120, 80, 45, 0.3, 32, 6];
interface Hole { k: number; ids: number[]; box: Box }
const mid = (b: Box, c: 0 | 1 | 2): number => (b[0][c] + b[1][c]) / 2;
const long = (b: Box, c: 0 | 1 | 2): number => b[1][c] - b[0][c];
const meet = (a: Box, b: Box, by = 0): boolean => ([0, 1, 2] as const).every((c) => a[0][c] <= b[1][c] + by && a[1][c] >= b[0][c] - by);
type By = readonly [x: number, z: number];

/**
 * 앞판과 거기 단 것, 몸통의 구멍이 옮겨 갈 만큼(639차에 떼어 냄 — stack.ts도 쓴다). 아직 옮기지 않는다. 지킬 수 없으면 까닭을 report에 적고 null. still: 레일의 구멍은 부르는 쪽이 옮긴다
 */
export function faceShifts(bodies: readonly Body[], sight: Sight, mm: number, list: FacesAsk['faces'], report: Pick<FaceReport, 'halts' | 'stops'>, still = false): { shifts: (Float64Array | null)[][]; rigid: Map<number, By>; sent: Map<Hole, By>; made: Map<number, Hole[]>; faces: (FacesAsk['faces'][number] & { k: number; box0: Box })[]; fronts: Set<number>; inBox: Set<number>; body: number[]; /** 손잡이가 벗어나 메울 앞널의 구멍(still일 때만) */ lost: Hole[]; halt: (why: FaceReport['halts'][number]['why'], i: number, by: number, j?: number) => void } | null {
  const boxes = bodies.map((b) => boxOf(b.pts));
  const at = new Map(bodies.map((b, k) => [b.i, k] as const));
  const seats = (l: readonly number[]): number[] => l.flatMap((i) => at.get(i) ?? []);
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
  const lost: Hole[] = [];
  /** 통째로 옮길 것과, 저마다 옮길 구멍 */
  const rigid = new Map<number, By>();
  const sent = new Map<Hole, By>();
  const halt = (why: FaceReport['halts'][number]['why'], i: number, by: number, j?: number): void => { if (!report.halts.some((h) => h.why === why && h.i === i && h.j === j)) report.halts.push({ why, i, by, ...(j === undefined ? {} : { j }) }); };
  const send = (h: Hole, by: By): void => { const had = sent.get(h); if (had && (Math.abs(had[0] - by[0]) > EPS || Math.abs(had[1] - by[1]) > EPS)) halt('both', bodies[h.k]!.i, had[1] - by[1]); else sent.set(h, by); };
  const faces = list.flatMap((f) => {
    const k = at.get(f.i);
    if (k === undefined) return [];
    /** 짠 앞판의 부품들. 한 장이면 그것 하나다 */
    const own = f.frame ? f.frame.flatMap(({ i, by, way }) => { const q = at.get(i); return q === undefined ? [] : [{ k: q, by, way: way ?? null }]; }) : [{ k, by: f.by, way: null }];
    return [{ ...f, k, own, box0: hull(own.map((x) => boxes[x.k]!)) }];
  });
  const fronts = new Set(faces.flatMap((f) => f.own.map((x) => x.k)));
  /** 통과, 철물로 세지 않은 레일: 몸통이 아니다 */
  const inBox = new Set(faces.flatMap((f) => [...seats(f.box?.own ?? []), ...(f.box?.rails ?? []).flatMap(seats)]));
  /** 몸통의 판과 거기 난 구멍. 다른 판이 덮고 있는 구멍은 그 판의 것이다 */
  const body = bodies.flatMap((b, k) => (b.row >= 0 && b.iron < 0 && !b.gone && !fronts.has(k) && !inBox.has(k) ? [k] : []));
  const bare = (h: Hole): boolean => !body.some((k) => k !== h.k && meet(boxes[k]!, h.box, 0.5));
  const room = { box: (k: number): Box => boxes[k]!, holesOf, boards: body };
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
    const { own: parts, box0, by: [l, r, lo, hi] } = f;
    // 그대로인 앞판도 제 경첩과 레일의 구멍을 쥔다: 옆 문과 함께 쓰는 구멍을 옮기지 않게
    const idle = f.by.every((v) => Math.abs(v) <= EPS);
    /** 그 쪽으로 늘지 않는 것은 통째로 옮기므로, 두 끝이 같은 만큼 갈 때는 보지 않는다 */
    const stiff = ({ k, by }: (typeof parts)[number]): boolean => { const b = bodies[k]!; return b.row < 0 || ([0, 2] as const).some((c) => Math.abs(by[c] - by[c + 1]!) > EPS && (b.still[c] || b.skew[c])) || (!f.frame && (b.still[0] || b.still[2] || b.skew[0] || b.skew[2])); };
    const wrong = idle ? undefined : parts.find(stiff);
    if (wrong) { report.stops.push({ why: 'skew', axis: 0, i: bodies[wrong.k]!.i }); continue; }
    const back = box0[1][1];
    const holes = parts.flatMap((x) => holesOf(x.k));
    // 짠 앞판의 다른 부품이 든 구멍(장부 구멍 · 멈춘 홈 · 다보)은 그 이음의 것이다: 옮길 만큼은 아래에서 든 대를 보고 정한다
    const free = new Set(holes.filter((h) => !parts.some((x) => x.k !== h.k && meet(boxes[x.k]!, h.box, 0.5))));
    /** 폭의 쪽으로는 그 대와 함께 간다 */
    const withBar = (h: Hole, by: By): By => { const x = parts.find((p) => p.k === h.k)!; return x.way === 'v' ? [x.by[0], by[1]] : x.way === 'h' ? [by[0], x.by[2]] : by; };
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
        const list = holesOf(q).filter((x) => inward(x) && mid(x.box, 1) > back - 1 && mid(x.box, 1) < back + REACH && ((Math.abs(mid(x.box, 2) - c[2]) <= PLATE && Math.abs(mid(x.box, 0) - side) <= NEAR) || near.some((y) => meet(y, x.box))));
        // 640차: 선반의 마구리가 덮었어도 컵의 높이를 사이에 둔 짝이면 받침의 구멍이다. 두고 가면 받침의 두 구멍이 어긋난다
        return list.filter((x) => {
          if (bare(x)) return true;
          const y = twinOf(x, list, c[2], 2);
          // 줄 구멍은 옮기지 않는다: 간격의 배수인지만 drill이 본다
          if (pitchOf(x, NONE) !== null) return !!y;
          const whose = claimOf(room, x);
          if (whose === 'mate' || (!y && Math.abs(mid(x.box, 2) - c[2]) >= 1)) return false;
          if (y ? !fixes(whose) && !fixes(claimOf(room, y)) : whose === 'none' || whose === 'row') return true;
          if (Math.abs(h.up) > EPS && y) halt('mixed', bodies[q]!.i, h.up);
          return false;
        });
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
      if (!still) drill(body.flatMap((q) => {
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
    // 639차: 통이 앞판에서 조금 떨어져 있어도 통의 앞널에 마주 본 구멍이 있으면 그 나사의 것이다
    const facing = (q: Hole): boolean => box.some((p) => holesOf(p).some((x) => x.box[0][1] < back + AWAY && Math.abs(mid(x.box, 0) - mid(q.box, 0)) < 1 && Math.abs(mid(x.box, 2) - mid(q.box, 2)) < 1));
    for (const q of holes) if (f.box && !through(q) && q.box[1][1] > back - 0.1 && (box.some((p) => meet(boxes[p]!, q.box, 0.1)) || facing(q))) take(q, [0, up]);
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
        send(q, withBar(q, by));
        if (!through(q)) continue;
        // 손잡이 나사가 지나는 통의 앞널과 그 밖의 판
        for (const p of box) for (const x of holesOf(p)) if (x.box[0][1] < back + 40 && Math.abs(mid(x.box, 0) - mid(q.box, 0)) < 1 && Math.abs(mid(x.box, 2) - mid(q.box, 2)) < 1) {
          // 639차: 손잡이가 앞널의 위나 아래로 벗어나면 앞널에는 구멍이 없어야 한다
          if (still && (x.box[1][2] + by[1] < boxes[p]![0][2] + up - 0.5 || x.box[0][2] + by[1] > boxes[p]![1][2] + up + 0.5)) lost.push(x); else send(x, withBar(q, by));
        }
      }
    }
  }
  if (report.stops.length || report.halts.length) return null;
  // ── 꼭짓점마다 옮길 만큼 ──
  const shifts = ([0, 2] as const).map((c, e) => bodies.map((b, k): Float64Array | null => {
    const out = new Float64Array(b.pts.length);
    const f = faces.find((x) => x.own.some((p) => p.k === k));
    const part = f?.own.find((p) => p.k === k);
    const whole = rigid.get(k)?.[e] ?? 0;
    out.fill(whole);
    if (f && part) {
      const [lo, hi] = [boxes[k]![0][c], boxes[k]![1][c]];
      const [e0, e1] = c ? [part.by[2], part.by[3]] : [part.by[0], part.by[1]];
      /** 이 쪽으로 늘어선 대들과 저마다 옮겨 갈 만큼: 짠 앞판의 긴 대에만 있다 */
      const marks = part.way && part.way === (c ? 'v' : 'h') ? f.own.flatMap((x) => (x.way && x.way !== part.way ? [{ lo: boxes[x.k]![0][c], hi: boxes[x.k]![1][c], by: x.by[c]! }] : [])) : [];
      const barAt = (v: number): number => marks.reduce((m, x) => (Math.max(x.lo - v, v - x.hi, 0) < Math.max(m.lo - v, v - m.hi, 0) ? x : m)).by;
      const box = seats(f.box?.own ?? []);
      b.pts.forEach((p, i) => { out[i] = p[c] - lo < hi - p[c] ? e0 : e1; });
      const feats = featuresOf(b, k, c, [lo, hi], marks);
      feats.forEach((x, n) => {
        const [m0, m1] = [x.box[0][c] - lo, hi - x.box[1][c]];
        // 두 끝이 저마다의 덩이로 온 긴 홈
        const twin = !x.main && feats.some((q, o) => o !== n && q.comp === x.comp);
        // 통의 밑판을 끼운 열린 홈은 윤곽에 이어져 있다: 통과 함께 간다
        const tray = x.main && x.end < 0 && c === 2 && long(x.box, 1) < long(boxes[k]!, 1) - 0.5 && box.some((p) => meet(boxes[p]!, x.box, 0.5));
        const joint = marks.length > 0 && (twin || f.own.some((p) => p.k !== k && meet(boxes[p.k]!, x.box, 0.5)));
        const by = x.end >= 0 ? (x.end ? e1 : e0) : joint ? barAt(mid(x.box, c)) : tray ? f.box!.up : Math.abs(m0 - m1) <= MID && !twin ? (e0 + e1) / 2 : m0 < m1 ? e0 : e1;
        if (x.main || twin || joint) for (const p of x.ids) out[p] = by;
      });
      for (const h of holesOf(k)) { const split = feats.filter((x: Feature) => !x.main && x.ids.some((p) => h.ids.includes(p))).length > 1; if (!split && (sent.has(h) || !f.frame)) for (const p of h.ids) out[p] = sent.get(h)?.[e] ?? 0; }
    } else for (const h of made.get(k) ?? []) { const by = sent.get(h); if (by) for (const p of h.ids) out[p] = by[e]; }
    return out.some((v) => Math.abs(v) > EPS) ? out : null;
  }));
  const deepOf = (x: Box, y: Box): number => ([0, 1, 2] as const).reduce((m, c) => Math.min(m, Math.min(x[1][c], y[1][c]) - Math.max(x[0][c], y[0][c])), Infinity);
  /** 짠 앞판의 부품 o가 k의 안에 든 자리(장부 · 혀 · 알판의 가): o의 면을 k의 네모로 자른 것. 변에 닿기만 한 장부의 어깨는 들지 않는다 */
  const zones = new Map<string, Box | null>();
  const zoneOf = (k: number, o: number, now: boolean): Box | null => {
    const key = `${k} ${o} ${now}`;
    const known = zones.get(key);
    if (known !== undefined) return known;
    const put = (q: number): V3[] => bodies[q]!.pts.map((p, i): V3 => (now ? [p[0] + (shifts[0]![q]?.[i] ?? 0), p[1], p[2] + (shifts[1]![q]?.[i] ?? 0)] : p));
    const [[lo, hi], pts] = [boxOf(put(k)), put(o)];
    const cell = { lo: lo.map((v) => v + EPS) as V3, hi: hi.map((v) => v - EPS) as V3 };
    const held = bodies[o]!.faces.flatMap((f) => { const q = f.tri.flatMap((i) => pts[i]!); return Array.from({ length: f.tri.length / 3 }, (_, n) => clipIn(q, 9 * n, cell)).flatMap((b) => (b ? [b.lo, b.hi] : [])); });
    const got = held.length ? boxOf(held) : null;
    zones.set(key, got);
    return got;
  };
  // ── 구멍이 판 안에 남고 서로 겹치지 않나 ──
  bodies.forEach((b, k) => {
    const [dx, dz] = [shifts[0]![k], shifts[1]![k]];
    if ((!dx && !dz) || b.row < 0) return;
    const now = (ids: readonly number[]): Box => boxOf(ids.map((i): V3 => { const p = b.pts[i]!; return [p[0] + (dx?.[i] ?? 0), p[1], p[2] + (dz?.[i] ?? 0)]; }));
    const whole = now(b.pts.map((_, i) => i));
    const l = holesOf(k).filter((h) => !lost.includes(h)).map((h) => ({ h, box: now(h.ids) }));
    const thin = b.still[0] ? 0 : b.still[1] ? 1 : 2;
    const host = faces.find((f) => f.frame && f.own.some((x) => x.k === k));
    /** 짠 앞판의 이음과 홈에 든 것인가: 거기 든 부품과 함께 가므로 저희끼리는 견주지 않는다 */
    const joint = (h: Hole): boolean => !!host?.own.some((x) => { const zone = x.k === k ? null : zoneOf(k, x.k, false); return !!zone && meet(zone, h.box, 0.5); });
    const flat = ([0, 1, 2] as const).filter((c) => c !== thin);
    /** 앞뒤로 난 둥근 구멍인가 */
    const round = (ids: readonly number[]): boolean => { const box = boxOf(ids.map((i) => b.pts[i]!)); const rad = long(box, 0) / 2; return Math.abs(long(box, 0) - long(box, 2)) < 0.1 && ids.every((i) => { const p = b.pts[i]!; return Math.hypot(p[0] - mid(box, 0), p[2] - mid(box, 2)) < rad + 0.1; }); };
    /** 둥근 구멍의 네모에는 들었으나 원에는 닿지 않나 */
    const clear = (box: Box, x: Box): boolean => Math.hypot(...([0, 2] as const).map((c) => Math.max(0, x[0][c] - mid(box, c), mid(box, c) - x[1][c]))) > long(box, 0) / 2 - EPS;
    /** 울거미에 파낸 벽들(홈 · 장부 구멍)의 처음과 옮긴 뒤. 컵과 나사, 손잡이 구멍이 난 면은 아니다 */
    const drilled = new Set(host ? l.flatMap(({ h }) => (joint(h) ? [] : h.ids)) : []);
    const walls = ([false, true] as const).map((after) => (host ? b.faces : []).flatMap((f) => {
      if (f.tri.some((i) => drilled.has(i))) return [];
      const pts = f.tri.map((i): V3 => { const p = b.pts[i]!; return after ? [p[0] + (dx?.[i] ?? 0), p[1], p[2] + (dz?.[i] ?? 0)] : p; });
      return [{ box: boxOf(pts), q: pts.flat() }];
    }));
    /** 구멍이 그 벽을 얼마나 지나나: 빈 장부 구멍이나 홈으로 뚫고 나가는 것이다. 둥근 구멍은 원으로 본다 */
    const broke = (ids: readonly number[], box: Box, after: boolean): number => {
      const cell = { lo: box[0].map((v) => v + EPS) as V3, hi: box[1].map((v) => v - EPS) as V3 };
      const disc = round(ids);
      let most = 0;
      for (const w of walls[after ? 1 : 0]!) for (let n = 0; n < w.q.length && meet(w.box, box); n += 9) {
        const c = clipIn(w.q, n, cell);
        if (!c || (disc && clear(box, [c.lo, c.hi]))) continue;
        const past = (a: 0 | 2): number => Math.min(c.hi[a] - box[0][a], box[1][a] - c.lo[a]);
        most = Math.max(most, Math.min(past(0), past(2)));
      }
      return most;
    };
    l.forEach(({ h, box }, n) => {
      for (const c of flat) for (const e of [0, 1] as const) { const [old, left] = [e ? boxes[k]![1][c] - h.box[1][c] : h.box[0][c] - boxes[k]![0][c], e ? whole[1][c] - box[1][c] : box[0][c] - whole[0][c]]; if (left < Math.min(old, 1) - EPS) halt('out', b.i, Math.min(old, 1) - left); }
      if (joint(h)) return;
      if (host) { const z = broke(h.ids, box, true); if (z > EPS && z > broke(h.ids, h.box, false) + EPS) halt('hit', b.i, z); }
      // 컵이나 손잡이 구멍이 장부나 알판이 든 자리로 들어가나
      for (const x of host?.own ?? []) {
        if (x.k === k) continue;
        const [was0, now0] = [zoneOf(k, x.k, false), zoneOf(k, x.k, true)];
        if (!was0 || !now0) continue;
        const [a, z] = [deepOf(h.box, was0), deepOf(box, now0)];
        if (z > EPS && z > Math.max(0, a) + EPS && !(round(h.ids) && clear(box, now0))) halt('hit', b.i, z);
      }
      for (const q of l.slice(n + 1)) {
        if (joint(q.h)) continue;
        const [a, z] = [deepOf(h.box, q.h.box), deepOf(box, q.box)];
        // 둥근 둘은 가운데 사이의 거리로
        if (z > EPS && z > Math.max(0, a) + EPS && !(round(h.ids) && round(q.h.ids) && Math.hypot(mid(box, 0) - mid(q.box, 0), mid(box, 2) - mid(q.box, 2)) > (long(box, 0) + long(q.box, 0)) / 2 - EPS)) halt('hit', b.i, z);
      }
    });
  });
  if (report.halts.length) return null;
  return { shifts, rigid, sent, made, faces, fronts, inBox, body, halt, lost };
}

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
  // ── 637차: 홈과 장부 넣기 ──
  if (ask.make) {
    makeDoors(bodies, at, ask.make, report);
    if (report.stops.length || report.halts.length) return { report, checks: [] };
    return { ...closing(scene, sheet, read, was, report, shown, [0, 2]), report };
  }
  const got = faceShifts(bodies, sight, mm, ask.faces, report);
  if (!got) return { report, checks: [] };
  const { shifts, rigid, sent, made, faces, fronts, inBox, body, halt } = got;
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
