/**
 * 640차: 서랍 통의 높이 바꾸기(순수 셈, DOM 없음) — 통의 옆판 둘과 앞뒤 널의 위 끝만 옮긴다. stack.ts가 앞판 · 레일과 함께 부른다.
 * 전에는 앞판을 낮추면 통이 들어가지 않아, 더 낮은 통이 있는 서랍을 본보기로 골라야 했고 없으면 길이 없었다.
 *
 * - 밑에서 그대로: 밑판과 그 홈, 레일을 단 구멍, 통을 짜고 앞판을 박는 구멍. 사람이 고르면(go) 짜고 박는 구멍 가운데 위쪽의 것은 위 끝을, 가운데의 것은 가운데를 따라간다. 짝이 되는 앞판의 구멍도 같다
 * - 위 끝과 함께: 거기 판 손잡이 자리나 따기, 위 끝까지 난 홈의 끝
 * - 손잡이 나사가 지나는 앞널의 구멍은 앞판의 손잡이를 따라간 그 자리다. 낮춘 앞널보다 위면 앞널에는 구멍이 없어야 하므로 메운다
 * - 나눌 데: 판마다 윤곽의 꼭짓점이 없는 가장 넓은 띠에서만 늘리고 줄인다. 도브테일과 핑거처럼 위 끝까지 이어진 이음은 그런 띠가 없다: 짓지 않고 말한다(comb). 띠보다 많이 낮추는 것도 그렇다(low)
 * - 구멍이 위 끝 밖으로 나가거나(out), 낮춘 위 끝의 따기와 겹치거나(hit), 레일이 통보다 높아지면(low) 짓지 않는다
 * - 일의 양: 통의 부품의 꼭짓점의 수
 */
import type { InsideHalt } from '../app/protocol';
import { type Body, type Box, boxOf, featuresOf, loopsOf, shiftAll, type Resized } from './resize';

const EPS = 0.01;
/** 통의 위 끝과 함께 가는 널로 볼 차이 · 띠로 볼 가장 좁은 것 · 줄인 띠에 남아야 할 높이 · 가운데로 볼 차이 · 위 끝에서 구멍까지 남아야 할 것(mm) */
const [LEVEL, NARROW, LEFT, MID, EDGE] = [30, 2, 10, 2, 1];
const mid = (b: Box, c: 0 | 1 | 2): number => (b[0][c] + b[1][c]) / 2;
const long = (b: Box, c: 0 | 1 | 2): number => b[1][c] - b[0][c];
const lap = (a: Box, b: Box, c: 0 | 1 | 2): number => Math.min(a[1][c], b[1][c]) - Math.max(a[0][c], b[0][c]);
interface Hole { ids: number[]; box: Box }

/** 윤곽의 꼭짓점들과, 윤곽이 아닌 고리의 덩이들 */
function splitOf(b: Body, k: number, box: Box): { main: number[]; holes: Hole[] } {
  loopsOf(b);
  const main: number[] = [];
  const sets = new Map<number, number[]>();
  for (const f of featuresOf(b, k, 2, [box[0][2], box[1][2]])) if (f.main) for (const i of f.ids) main.push(i); else sets.set(f.comp, [...(sets.get(f.comp) ?? []), ...f.ids]);
  return { main, holes: [...sets.values()].map((ids) => ({ ids, box: boxOf(ids.map((i) => b.pts[i]!)) })) };
}
/** 꼭짓점이 없는 가장 넓은 띠 */
function bareOf(b: Body, ids: readonly number[]): [number, number] {
  const z = ids.map((i) => b.pts[i]![2]).sort((p, q) => p - q);
  return z.slice(1).reduce<[number, number]>((m, v, n) => (v - z[n]! > m[1] - m[0] + EPS ? [z[n]!, v] : m), [z[0]!, z[0]!]);
}
/**
 * 늘리고 줄일 띠: 밑판의 위(floor)에서, 판의 단면이 온전한(가장 넓은) 띠 가운데 가장 넓은 것. 위 끝에 판 따기의 두 벽이 선 데는 단면이 좁다: 거기서 나누면 따기의 깊이가 달라진다. 면을 나눈 금의 끝은 층이 아니다. 없으면 null
 */
function bandOf(b: Body, main: readonly number[], floor: number): { lo: number; hi: number; /** 층을 이루는 꼭짓점 */ steps: Set<number> } | null {
  const own = new Set(main);
  const edges = b.faces.flatMap((f) => (f.raw ? [] : f.loops.filter((l) => own.has(l[0]!)).flatMap((l) => l.map((i, k) => ({ i, j: l[(k + 1) % l.length]!, f })))));
  const back = new Map(edges.map((e) => [`${e.j} ${e.i}`, e] as const));
  const seam = (e: (typeof edges)[number]): boolean => { const o = back.get(`${e.i} ${e.j}`); return !!o && ([0, 1, 2] as const).every((c) => Math.abs(o.f.n[c] - e.f.n[c]) < 1e-5); };
  const real = edges.filter((e) => !seam(e));
  /** 그 높이에서 자른 윤곽의 넓이(구멍은 메운 것으로 본다) */
  const area = (z: number): number => {
    const by = new Map<Body['faces'][number], [number, number][]>();
    for (const { i, j, f } of edges) { const [p, q] = [b.pts[i]!, b.pts[j]!]; if (p[2] > z === q[2] > z) continue; const t = (z - p[2]) / (q[2] - p[2]); by.set(f, [...(by.get(f) ?? []), [p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]]); }
    let sum = 0;
    for (const [f, l] of by) { const to = ([x, y]: readonly [number, number]): number => x * f.n[1] - y * f.n[0]; l.sort((p, q) => to(p) - to(q)); for (let k = 0; k + 1 < l.length; k += 2) sum += l[k]![0] * l[k + 1]![1] - l[k]![1] * l[k + 1]![0]; }
    return Math.abs(sum) / 2;
  };
  /** 세로가 아닌 모서리의 끝만 층이다 */
  const steps = new Set(real.flatMap(({ i, j }) => { const [p, q] = [b.pts[i]!, b.pts[j]!]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > EPS ? [i, j] : []; }));
  const z = [floor, ...[...steps].map((i) => b.pts[i]![2])].filter((v) => v > floor - EPS).sort((p, q) => p - q);
  const bands = z.slice(1).flatMap((v, n) => (v - z[n]! > NARROW ? [{ lo: z[n]!, hi: v, area: area((z[n]! + v) / 2) }] : []));
  const most = bands.reduce((m, x) => Math.max(m, x.area), 0);
  const best = bands.filter((x) => x.area > 0.995 * most).reduce<(typeof bands)[number] | null>((m, x) => (!m || x.hi - x.lo > m.hi - m.lo + EPS ? x : m), null);
  return best && { lo: best.lo, hi: best.hi, steps };
}

/** 통의 위 끝을 by만큼 옮긴다. parts: bodies의 차례. 안 되면 halt로 말하고 옮기지 않는다. near: 위 끝에서 가장 가까운 구멍까지 */
export function boxTall(
  bodies: Body[], { front, box: own, rails, grips }: { front: readonly number[]; box: readonly number[]; rails: readonly (readonly number[])[]; grips: readonly (readonly number[])[] }, by: number, go: boolean,
  { halt: say, stops, drop, mark, tell }: { halt: (why: InsideHalt['why'], i: number, by?: number, j?: number) => void; stops: Resized['report']['stops']; drop: (k: number, ids: readonly number[]) => void; mark: (k: number, ids: readonly number[]) => void; tell: (k: number, what: 'moved' | 'made' | 'shut') => void },
): { near: number | null } {
  /** 안 되는 까닭이 있으면 옮기지 않는다: 옮기다 면이 채워지지 않은 것까지 까닭으로 나오지 않게 */
  let fine = true;
  const halt: typeof say = (...x) => { fine = false; say(...x); };
  const boxes = new Map(own.map((k) => [k, boxOf(bodies[k]!.pts)] as const));
  const all = [...boxes.values()];
  const [z0, z1] = [all.reduce((m, b) => Math.min(m, b[0][2]), Infinity), all.reduce((m, b) => Math.max(m, b[1][2]), -Infinity)];
  const top = z1 + by;
  const no = (k: number): number => bodies[k]!.fresh?.like ?? bodies[k]!.i;
  /** 세운 널인가: 두께가 좌우나 앞뒤다 */
  const thinOf = (b: Box): 0 | 1 | 2 => ([0, 1, 2] as const).reduce((m, c) => (long(b, c) < long(b, m) ? c : m), 0 as 0 | 1 | 2);
  const walls = own.filter((k) => bodies[k]!.row >= 0 && thinOf(boxes.get(k)!) !== 2 && boxes.get(k)![1][2] > z1 - LEVEL);
  for (const k of own) if (!walls.includes(k) && boxes.get(k)![1][2] > top + EPS) halt('low', no(k), boxes.get(k)![1][2] - top);
  // 레일과, 앞판이 없는 통에 단 손잡이는 통의 위 끝을 넘지 않아야 한다(처음부터 넘던 것은 그만큼)
  for (const l of [...rails, ...(front.length ? [] : grips)]) { const high = l.reduce((m, k) => Math.max(m, boxOf(bodies[k]!.pts)[1][2]), -Infinity); const more = high - top - Math.max(0, high - z1); if (more > EPS) halt('low', no(l[0]!), more); }
  const sides = walls.filter((k) => thinOf(boxes.get(k)!) === 0);
  const ends = walls.filter((k) => thinOf(boxes.get(k)!) === 1);
  /** 앞널. 앞판이 옆판에 바로 붙어 앞널이 없는 통이면 없다 */
  const [y0, y1] = [all.reduce((m, b) => Math.min(m, b[0][1]), Infinity), all.reduce((m, b) => Math.max(m, b[1][1]), -Infinity)];
  const nose = ends.reduce<number>((m, k) => (mid(boxes.get(k)!, 1) < (y0 + y1) / 2 && (m < 0 || boxes.get(k)![0][1] < boxes.get(m)![0][1]) ? k : m), -1);
  const faces = front.map((k) => { const box = boxOf(bodies[k]!.pts); return { k, box, ...splitOf(bodies[k]!, k, box) }; });
  /** 밑판의 윗면: 그 밑은 그대로다 */
  const floor = own.reduce((m, k) => { const b = boxes.get(k)!; return !walls.includes(k) && thinOf(b) === 2 && b[1][2] < (z0 + z1) / 2 ? Math.max(m, b[1][2]) : m; }, z0);
  const same = (a: Box, b: Box): boolean => ([0, 2] as const).every((c) => Math.abs(mid(a, c) - mid(b, c)) < 1);
  /** 앞판을 뚫은 구멍(손잡이 나사)과 마주 본 것인가 */
  const gripped = (h: Hole): boolean => faces.some((f) => f.holes.some((q) => long(q.box, 1) > long(f.box, 1) - 0.1 && same(q.box, h.box)));
  const metal = rails.flat().map((k) => boxOf(bodies[k]!.pts));
  /** go일 때 그 높이의 구멍이 갈 만큼 */
  const ride = (b: Box): number => { const v = mid(b, 2) - (z0 + z1) / 2; return !go ? 0 : Math.abs(v) <= MID ? by / 2 : v > 0 ? by : 0; };
  const split = new Map(walls.map((k) => [k, splitOf(bodies[k]!, k, boxes.get(k)!)] as const));
  /** 통을 짜는 구멍인가. 옆판에서는 앞뒤 널의 마구리에 마주 본 구멍이 있거나, 앞뒤 널이 닿은 자리의 것 가운데 레일에 가리지 않은 것이다 */
  const joint = (k: number, h: Hole): boolean => !sides.includes(k) || ends.some((q) => split.get(q)!.holes.some((x) => ([1, 2] as const).every((c) => Math.abs(mid(x.box, c) - mid(h.box, c)) < 1))) || (ends.some((q) => lap(boxes.get(q)!, h.box, 1) > 0) && !metal.some((r) => lap(r, h.box, 1) > 0 && lap(r, h.box, 2) > 0 && lap(r, h.box, 0) > -0.5));
  let near: number | null = null;
  const moved: { at: Box; by: number }[] = [];
  const news = new Map<number, Float64Array>();
  for (const k of walls) {
    const b = bodies[k]!;
    const box = boxes.get(k)!;
    const { main, holes } = split.get(k)!;
    const band = bandOf(b, main, Math.max(box[0][2], floor));
    // 띠의 위에 남은 것이 판의 앞뒤(좌우) 끝에 있으면 옆 널과 맞물린 이음이다: 핑거의 칸 하나만 늘거나 줄면 마주 낀 널과 어긋난다
    const across = thinOf(box) ? 0 : 1;
    const thick = long(box, thinOf(box)) + 1;
    const teeth = (i: number, v: number): boolean => { const p = b.pts[i]!; return p[2] > v - EPS && p[2] < box[1][2] - EPS && (p[across] < box[0][across] + thick || p[across] > box[1][across] - thick); };
    if (!band || [...band.steps].some((i) => teeth(i, band.hi))) { halt('comb', no(k)); continue; }
    const { lo: p, hi: q } = band;
    if (q - p + by < LEFT) { halt('low', no(k), LEFT - (q - p + by)); continue; }
    const s = new Float64Array(b.pts.length);
    const up = main.filter((i) => b.pts[i]![2] > q - EPS);
    for (const i of up) s[i] = by;
    // 띠에 든 것은 면을 나눈 금의 끝이다: 차례를 지키게 고르게 줄인다
    for (const i of main) { const v = b.pts[i]![2]; if (v > p + EPS && v <= q - EPS) s[i] = (by * (v - p)) / (q - p); }
    const cut = up.filter((i) => b.pts[i]![2] < box[1][2] - EPS);
    /** 위 끝에 판 따기가 차지한 자리(옮긴 뒤) */
    const notch = cut.length ? boxOf(up.filter((i) => b.pts[i]![2] < box[1][2] - EPS).map((i) => [b.pts[i]![0], b.pts[i]![1], b.pts[i]![2] + by])) : null;
    for (const h of holes) {
      const [lo, hi] = bareOf(b, h.ids);
      // 판의 높이를 거의 다 지나가는 멈춘 홈: 위의 끝만 위 끝과 함께
      if (long(h.box, 2) > 0.5 * long(box, 2) && hi - lo > 0.5 * long(h.box, 2)) {
        if (hi - lo + by < LEFT) halt('low', no(k), LEFT - (hi - lo + by));
        for (const i of h.ids) if (b.pts[i]![2] > hi - EPS) s[i] = by;
        mark(k, h.ids);
        continue;
      }
      const grip = k === nose && gripped(h);
      if (grip && by < 0 && h.box[0][2] > top - 0.5) { drop(k, h.ids); tell(k, 'shut'); /* 메운 구멍의 꼭짓점도 그 판의 점으로 남는다: 네모를 잴 때 위 끝 밖으로 나가지 않게 */ for (const i of h.ids) s[i] = by; continue; }
      const dz = grip || !joint(k, h) ? 0 : ride(h.box);
      if (dz) { for (const i of h.ids) s[i] = dz; mark(k, h.ids); tell(k, 'moved'); if (k === nose) moved.push({ at: h.box, by: dz }); }
      const left = box[1][2] + by - h.box[1][2] - dz;
      const old = box[1][2] - h.box[1][2];
      if (left < Math.min(old, EDGE) - EPS) halt('out', no(k), Math.min(old, EDGE) - left);
      else if (notch && notch[0][2] < h.box[1][2] + dz + EDGE - EPS && old > EPS && ([0, 1] as const).every((c) => c === thinOf(box) || lap(notch, h.box, c) > 0) && notch[0][2] - by >= h.box[1][2] - EPS) halt('hit', no(k), h.box[1][2] + dz + EDGE - notch[0][2]);
      if (h.box[0][2] + dz > z0 - 1) near = Math.min(near ?? Infinity, left);
    }
    news.set(k, s);
  }
  // 앞널과 마주 본 앞판의 구멍
  for (const f of moved.length ? faces : []) {
    let s: Float64Array | null = null;
    for (const h of f.holes) { const m = moved.find((x) => same(x.at, h.box)); if (!m) continue; s ??= new Float64Array(bodies[f.k]!.pts.length); for (const i of h.ids) s[i] = m.by; mark(f.k, h.ids); tell(f.k, 'moved'); }
    if (s) news.set(f.k, s);
  }
  if (fine) for (const [k, s] of news) {
    const b = bodies[k]!;
    // 낮은 널은 각재로 읽힐 수 있다: 크기로만 견준다
    if (walls.includes(k) && b.still[2]) b.loose = true;
    shiftAll([b], [s.length < b.pts.length ? Float64Array.from({ length: b.pts.length }, (_, n) => s[n] ?? 0) : s], 2, stops);
  }
  return { near };
}
