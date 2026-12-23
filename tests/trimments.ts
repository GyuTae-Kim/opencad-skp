/**
 * 575차 시험 도우미: 변마다 두께가 다른 엣지를 붙인 무작위 판과, 재단 윤곽이 맞는지 보는 자 — 앱(src/convert/trims.ts)처럼 변을 들여 잇지 않고 **붙은 변까지의 거리**로만 본다.
 *
 * - 테이프가 차지하는 띠: 붙은 변에서 두께까지. 볼록한 모퉁이에서는 옆 변까지 이어지고(그 자리에서 잘린다) 오목한 모퉁이에서는 변의 끝에서 끝난다
 * - 재단 윤곽의 모든 점은 마감 윤곽 안에 있고, 어느 변의 테이프 두께만큼 떨어져 있으며(붙지 않은 변이면 그 위), 어느 띠의 안에도 있지 않다
 * - 거꾸로, 변마다 안으로 두께만큼 옮긴 점은 다른 변에 막히지 않는 한 재단 윤곽 위에 있다
 * - 셈하지 않은 판은 지을 때 안 까닭이 있거나, 옮긴 점이 모두 막히거나 이웃하지 않은 변에 막히는 것이어야 한다
 */
import type { PlateLoop, PlateRow } from '../src/app/protocol';
import type { Trimmed } from '../src/convert/trims';
import type { P2 } from './plateents';
import { type Paint, type Panel, panelEnts, panelTruth, type RimTruth } from './riments';
import type { Ents, Model, V } from './twowriters';

const FULL = 2 * Math.PI;
const far = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
type Segs = PlateLoop['segs'];
type Seg = Segs[number];
const turn = (t: number): number => ((t % FULL) + FULL) % FULL;
const at = (c: P2, r: number, t: number): P2 => [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
const sweep = (s: Extract<Seg, { kind: 'arc' }>): number => turn(s.to - s.from);
/** 점에서 도형까지 */
function away(p: P2, s: Seg): number {
  if (s.kind === 'line') {
    const [x, y] = [s.b[0] - s.a[0], s.b[1] - s.a[1]];
    const t = Math.min(1, Math.max(0, ((p[0] - s.a[0]) * x + (p[1] - s.a[1]) * y) / (x * x + y * y)));
    return far(p, [s.a[0] + x * t, s.a[1] + y * t]);
  }
  if (s.kind === 'circle' || turn(Math.atan2(p[1] - s.c[1], p[0] - s.c[0]) - s.from) <= sweep(s)) return Math.abs(far(p, s.c) - s.r);
  return Math.min(far(p, at(s.c, s.r, s.from)), far(p, at(s.c, s.r, s.to)));
}
/** 도형 위의 점과 그 자리의 직각 방향. t: 0…1 */
function spot(s: Seg, t: number): { p: P2; n: P2 } {
  if (s.kind === 'line') {
    const l = far(s.a, s.b);
    return { p: [s.a[0] + (s.b[0] - s.a[0]) * t, s.a[1] + (s.b[1] - s.a[1]) * t], n: [-(s.b[1] - s.a[1]) / l, (s.b[0] - s.a[0]) / l] };
  }
  const a = s.kind === 'circle' ? t * FULL : s.from + sweep(s) * t;
  return { p: at(s.c, s.r, a), n: [Math.cos(a), Math.sin(a)] };
}
const lengthOf = (s: Seg): number => (s.kind === 'line' ? far(s.a, s.b) : s.r * (s.kind === 'circle' ? FULL : sweep(s)));
/** 살 안인가: 오른쪽으로 쏜 줄이 고리들을 홀수 번 지난다(호는 잘게 나눈 줄로) */
function insider(loops: readonly Segs[]): (p: P2) => boolean {
  const lines = loops.flat().flatMap((s): [P2, P2][] => {
    if (s.kind === 'line') return [[s.a, s.b]];
    const n = 720;
    return Array.from({ length: n }, (_, k): [P2, P2] => [spot(s, k / n).p, spot(s, (k + 1) / n).p]);
  });
  // 꼭짓점과 꼭 같은 높이로 쏘지 않는다(호의 끝은 마지막 자리까지 같지 않다)
  return ([x, y0]) => {
    const y = y0 + 0.000371;
    return lines.reduce((n, [a, b]) => (a[1] > y !== b[1] > y && x < a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]) ? n + 1 : n), 0) % 2 === 1;
  };
}

const EPS = 0.02;
export type TrimSaid = 'ok' | 'refused' | 'near' | (string & {});
/**
 * 앱의 답이 맞나. thick: 재질 이름 → 두께(파일 단위). known: 지을 때 안 셈하지 못할 까닭(없으면 빈 것)
 * 돌려주는 것: ok(맞게 셈함), refused(셈하지 못할 까닭이 있어 셈하지 않음), near(모자람이 아슬아슬해 답을 정하지 않음), 그 밖은 다른 점
 */
export function trimDiff(row: Pick<PlateRow, 'rims'>, loops: readonly PlateLoop[], thick: ReadonlyMap<string, number>, got: Trimmed | string | null, known: readonly string[]): TrimSaid {
  const ends = (s: Seg): string => (s.kind === 'line' ? [s.a, s.b] : s.kind === 'arc' ? [at(s.c, s.r, s.from), at(s.c, s.r, s.to)] : [s.c]).map((p) => p.map((v) => v.toFixed(2)).join()).sort().join(' ');
  const taped = new Map((row.rims ?? []).flatMap((r) => [...r.spans, ...(r.holes ?? [])].flatMap((s) => s.segs.map((x): [string, number] => [ends(x), thick.get(r.mat) ?? 0]))));
  const rings = loops.filter((l) => l.layer === 'OUTLINE' || l.layer === 'HOLES').map((l) => l.segs);
  const edges = rings.flatMap((segs, ring) => segs.map((s, k) => ({ s, ring, k, of: segs.length, t: taped.get(ends(s)) ?? 0 })));
  if (known.length) return typeof got === 'string' ? 'refused' : `셈하지 못할 것을 셈함(${known.join()})`;
  if (!edges.some((e) => e.t)) return got === null ? 'ok' : `뺄 것이 없는데 ${typeof got === 'string' ? got : '셈함'}`;
  const inside = insider(rings);
  const most = Math.max(...edges.map((e) => e.t));
  /** 도형의 끝에서 바깥으로 나아가는 쪽 */
  const ahead = (s: Seg, t: 0 | 1): P2 => {
    const [a, b] = [spot(s, t).p, spot(s, t ? 1 - 1e-5 : 1e-5).p];
    const l = far(a, b);
    return [(a[0] - b[0]) / l, (a[1] - b[1]) / l];
  };
  /** 변마다: 살이 있는 쪽(+1이면 spot의 직각 방향)과, 두 끝에서 띠가 더 나아가는 길이(둔각인 볼록한 모퉁이에서 옆 변에 잘릴 때까지) */
  const sides = edges.map(({ s, t }, i) => {
    const { p, n } = spot(s, 0.5);
    const side = inside([p[0] + n[0] * 0.01, p[1] + n[1] * 0.01]) ? 1 : -1;
    const more = (end: 0 | 1): number => {
      const [{ p: q, n: m }, d] = [spot(s, end), ahead(s, end)];
      const next: P2 = [q[0] + d[0] * 0.05, q[1] + d[1] * 0.05];
      // 곧장 나아가면 살 안이거나(오목하다) 이웃한 변 위다(매끄럽게 이어진다)
      if (s.kind === 'circle' || inside(next) || edges.some((o, j) => j !== i && away(next, o.s) < 0.0015)) return -EPS;
      /** 두께만큼 들인 줄기를 끝에서 u만큼 더 나아간 점 */
      const on = (u: number): P2 => (s.kind === 'line' ? [q[0] + m[0] * side * t + d[0] * u, q[1] + m[1] * side * t + d[1] * u] : at(s.c, s.r + side * t, end ? s.to + u / s.r : s.from - u / s.r));
      const step = Math.max(t / 50, 0.01);
      let u = 0;
      while (u < 6 * t && inside(on(u + step))) u += step;
      return u + (u ? step : 0) + EPS;
    };
    return { side, open: [more(0), more(1)] as const };
  });
  /** 점이 그 변의 띠 안으로 들어온 깊이(밖이면 0) */
  const under = (p: P2, j: number): number => {
    const { s, t } = edges[j]!;
    const { side, open } = sides[j]!;
    if (!t) return 0;
    const [lo, hi] = open;
    let [d, along, long] = [0, 0, lengthOf(s)];
    if (s.kind === 'line') {
      const { n } = spot(s, 0);
      d = side * ((p[0] - s.a[0]) * n[0] + (p[1] - s.a[1]) * n[1]);
      along = ((p[0] - s.a[0]) * (s.b[0] - s.a[0]) + (p[1] - s.a[1]) * (s.b[1] - s.a[1])) / long;
    } else {
      d = side * (far(p, s.c) - s.r);
      const mid = s.kind === 'circle' ? 0 : s.from + sweep(s) / 2;
      const off = Math.atan2(p[1] - s.c[1], p[0] - s.c[0]) - mid;
      along = long / 2 + (off - FULL * Math.round(off / FULL)) * s.r;
    }
    return d > -EPS && d < t - EPS && along > -lo && along < long + hi ? t - d : 0;
  };
  /** 안으로 두께만큼 옮긴 점과 그것을 막는 변들 */
  const moved: { p: P2; e: (typeof edges)[number]; stop: { j: number; by: number }[]; out: boolean }[] = [];
  for (const [i, e] of edges.entries())
    for (let k = 1; k < 24; k++) {
      const { p, n } = spot(e.s, k / 24);
      const q: P2 = [p[0] + n[0] * sides[i]!.side * e.t, p[1] + n[1] * sides[i]!.side * e.t];
      const stop = edges.flatMap((_, j) => (j === i || !under(q, j) ? [] : [{ j, by: under(q, j) }]));
      moved.push({ p: q, e, stop, out: e.t > 0 && !inside(q) });
    }
  const beside = (a: (typeof edges)[number], b: (typeof edges)[number]): boolean => a.ring === b.ring && [1, a.of - 1].includes(Math.abs(a.k - b.k));
  const free = (m: (typeof moved)[number]): boolean => !m.out && !m.stop.length;
  /** 재단할 수 없는 꼴: 한 변의 점이 모두 막히거나, 이웃은 막지 않는데 이웃하지 않은 변에 막힌다 */
  const gone = edges.filter((e) => moved.every((m) => m.e !== e || !free(m)));
  const shut = moved.filter((m) => (m.stop.length > 0 && m.stop.every(({ j }) => !beside(m.e, edges[j]!))) || (m.out && !m.stop.length));
  if (got === null) return '붙은 변이 있는데 셈하지 않음';
  if (typeof got === 'string') {
    if (gone.length || shut.length) return 'refused';
    // 짧은 변이나 좁은 자리는 테이프 두께와 얼마 차이가 나지 않을 수 있다
    const close = edges.some((e) => lengthOf(e.s) < 3 * most);
    return close ? 'near' : `까닭 없이 셈하지 않음(${got})`;
  }
  const cut = got.loops.filter((l) => l.layer === 'OUTLINE' || l.layer === 'HOLES').map((l) => l.segs);
  for (const [r, segs] of cut.entries()) {
    // 고리가 닫혔나: 끝점마다 둘씩
    const tips = segs.flatMap((s) => (s.kind === 'line' ? [s.a, s.b] : s.kind === 'arc' ? [at(s.c, s.r, s.from), at(s.c, s.r, s.to)] : []));
    if (tips.some((p) => tips.filter((q) => far(p, q) < 0.002).length !== 2)) return `고리 ${r}가 닫히지 않음`;
    for (const s of segs)
      for (let k = 0; k <= 12; k++) {
        const { p } = spot(s, k / 12);
        const near = edges.map((_, j) => under(p, j)).filter(Boolean);
        if (near.length) return `재단 윤곽이 테이프의 띠 안으로 ${near.map((v) => v.toFixed(3)).join()}만큼 들어옴`;
        // 들인 줄이 옆 변보다 길어질 수 있다(둔각의 끝, 오목한 모퉁이): 그때는 곧은 줄이나 원까지의 거리로
        const line = (e: (typeof edges)[number]): number => (e.s.kind === 'line' ? Math.abs((p[0] - e.s.a[0]) * spot(e.s, 0).n[0] + (p[1] - e.s.a[1]) * spot(e.s, 0).n[1]) : Math.abs(far(p, e.s.c) - e.s.r));
        if (!edges.some((e) => e.ring === r && Math.abs(line(e) - e.t) < EPS && away(p, e.s) < 6 * most + EPS)) return `재단 윤곽의 점이 어느 변에서도 두께만큼 떨어져 있지 않다 ${p.map((v) => v.toFixed(2)).join()}`;
        if (!inside(p) && Math.min(...edges.map((e) => away(p, e.s))) > EPS) return `재단 윤곽이 마감 윤곽 밖으로 ${Math.min(...edges.map((e) => away(p, e.s))).toFixed(3)}만큼 나감`;
      }
  }
  const all = cut.flat();
  for (const m of moved) if (free(m) && Math.min(...all.map((s) => away(m.p, s))) > EPS) return `두께만큼 옮긴 점이 재단 윤곽에 없다 ${m.p.map((v) => v.toFixed(2)).join()}`;
  if (shut.length && !gone.length) {
    const deep = Math.max(...shut.flatMap((m) => m.stop.map((s) => s.by)));
    return deep < 0.1 ? 'near' : `이웃하지 않은 변에 막히는데 셈함(${deep.toFixed(3)})`;
  }
  if (gone.length) return gone.every((e) => lengthOf(e.s) < 12) ? 'near' : '사라져야 할 변이 있는데 셈함';
  // 두른 네모: 옮긴 점과 재단 윤곽이 닿는 데까지
  const see = (k: number, way: 1 | -1): number => way * Math.max(...all.flatMap((s) => Array.from({ length: 721 }, (_, i) => way * spot(s, i / 720).p[k]!)));
  const box = [see(0, -1), see(1, -1), see(0, 1), see(1, 1)];
  return box.some((v, i) => Math.abs(v - got.box[i]!) > EPS) ? `두른 네모 ${got.box.map((v) => v.toFixed(2)).join()} (답 ${box.map((v) => v.toFixed(2)).join()})` : 'ok';
}

export interface TrimCase { m: Model; truth: RimTruth; names: string[]; tags: string[]; /** 재질 이름 → 두께(mm) */ thick: Map<string, number>; known: string[] }
const NAMES = ['', '흰 판', '가는 띠', '굵은 띠', '아주 굵은 띠', '두께 없는 띠'];
/**
 * 무작위 판 하나. 꼴(네모, ㄴ자, 비스듬한 변, 둥근 모서리, 양 끝이 둥근 판, 오목하게 판 것, 변을 끊는 따냄, 모서리를 조금 딴 것), 변마다 다른 두께, 길이나 두께의 일부에만 칠한 것, 한 변이 여러 면인 것,
 * 연귀와 모깎기, 네모난 구멍, 앞뒤가 뒤집힌 면, 물려받은 재질, 임의 각도 · 거울 · 늘임, 두께보다 작은 반지름과 짧은 변
 */
export function trimCase(roll: () => number): TrimCase {
  const ri = (a: number, b: number): number => a + Math.floor(roll() * (b - a + 1));
  const pick = <X,>(l: readonly X[]): X => l[Math.floor(roll() * l.length)]!;
  const tags = new Set<string>();
  const known = new Set<string>();
  const thick = new Map([[NAMES[2]!, pick([0.4, 0.8, 1])], [NAMES[3]!, pick([1.5, 2, 3])], [NAMES[4]!, pick([6, 12, 25])]]);
  const [L, W, H] = [ri(300, 900), ri(150, 290), pick([12, 18, 25])];
  const kind = pick(['네모', '네모', 'ㄴ자', '비스듬한 변', '둥근 모서리', '둥근 끝', '오목한 호', '따냄', '모서리 땀']);
  tags.add(kind);
  const outline: P2[] = [];
  const arcs: Panel['arcs'] = [];
  /** 토막이 속한 변의 번호(호는 하나) */
  const edge: number[] = [];
  let edges = 0;
  const line = (...pts: P2[]): void => pts.forEach((p) => { edge[outline.length] = edges++; outline.push(p); });
  const arc = (c: P2, r: number, from: number, to: number): void => {
    const n = Math.max(3, Math.round((Math.abs(to - from) / 90) * pick([3, 6, 12])));
    const id = arcs.reduce((m, a) => (a ? Math.max(m, a.id + 1) : m), 0);
    for (let k = 0; k < n; k++) {
      arcs[outline.length] = { id, c };
      edge[outline.length] = edges;
      outline.push(at(c, r, ((from + ((to - from) * k) / n) * Math.PI) / 180));
    }
    edges++;
  };
  if (kind === '네모') line([0, 0], [L, 0], [L, W], [0, W]);
  if (kind === 'ㄴ자') line([0, 0], [L, 0], [L, 80], [140, 80], [140, W], [0, W]);
  if (kind === '비스듬한 변') line([0, 0], [L, 0], [L, W - 60], [L - ri(60, 120), W], [40, W], [0, W - ri(10, 60)]);
  if (kind === '둥근 모서리') {
    const r = pick([2, 10, 20, 50]);
    line([r, 0]), arc([L - r, r], r, -90, 0), line([L, r]), arc([L - r, W - r], r, 0, 90), line([L - r, W]), arc([r, W - r], r, 90, 180), line([0, W - r]), arc([r, r], r, 180, 270);
  }
  if (kind === '둥근 끝') line([W / 2, 0]), arc([L - W / 2, W / 2], W / 2, -90, 90), line([L - W / 2, W]), arc([W / 2, W / 2], W / 2, 90, 270);
  if (kind === '오목한 호') line([0, 0]), arc([140, 0], 40, 180, 0), line([180, 0], [L, 0], [L, W], [0, W]);
  if (kind === '따냄') { const w = pick([4, 20, 60]); line([0, 0], [120, 0], [120, 45], [120 + w, 45], [120 + w, 0], [L, 0], [L, W], [0, W]); }
  if (kind === '모서리 땀') { const c = pick([1, 3, 15]); line([0, 0], [L, 0], [L, W - c], [L - c, W], [0, W]); }
  const group = roll() < 0.3 ? ri(0, 4) : undefined;
  if (group !== undefined) tags.add('물려받은 재질');
  const see = (mat: number | undefined): number => (thick.get(NAMES[(mat ?? group ?? -1) + 1]!) ?? 0);
  const paint = (out: number | undefined): Paint => {
    const rev = roll() < 0.35;
    if (rev) tags.add('뒤집힌 면');
    return { ...(out === undefined ? {} : { out }), ...(roll() < 0.3 ? { in: ri(0, 4) } : {}), ...(rev ? { rev } : {}) };
  };
  const few = pick([[1], [1, 2], [1, 2, 3], [undefined, 1, 2], [undefined, 1, 2, 3, 4], [1, 4]]);
  const levels: Panel['levels'] = [{ z: 0 }, { z: H }];
  const form = arcs.length ? pick(['곧음', '곧음', '두께로 나눔']) : pick(['곧음', '곧음', '곧음', '두께로 나눔', '연귀', '모깎기']);
  const lean = Array.from({ length: edges }, () => roll() < 0.4);
  if (form === '두께로 나눔') levels.splice(1, 0, { z: H / 2 });
  const by = (k: number): number[] => edge.map((e) => (lean[e] ? k : 0));
  // 연귀와 모깎기는 가장 짧은 변보다 얕게
  if (form === '연귀') levels[1]!.in = by(kind === '모서리 땀' || kind === '따냄' ? 0.4 : 10);
  if (form === '모깎기') levels.splice(1, 0, { z: H - 3 }), (levels[2]!.in = by(kind === '모서리 땀' || kind === '따냄' ? 0.4 : 3));
  if (form !== '곧음') tags.add(form);
  const on = Array.from({ length: edges }, () => pick(few));
  // 매끄럽게 이어지는 꼴은 절반을 한 재질로 둘러야 셈할 것이 남는다
  if (kind.startsWith('둥근') && roll() < 0.6) on.fill(pick(few));
  const paints: Paint[][] = [];
  const [cut, bend, from]: [P2[], Panel['arcs'] & object, number[]] = [[], [], []];
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    const e = edge[i]!;
    if (arcs[i] && arcs[i - 1]?.id === arcs[i]!.id) {
      bend[cut.length] = arcs[i], from.push(e), cut.push(a), paints.push(paints[paints.length - 1]!);
      return;
    }
    const mats = levels.slice(1).map(() => on[e]);
    if (form === '두께로 나눔' && roll() < 0.12) mats[1] = pick([undefined, 0, 1, 2, 3]);
    const split = !arcs[i] && far(a, b) > 100 && roll() < 0.25;
    if (split) tags.add('한 변이 여러 면');
    const other = split && roll() < 0.3 ? mats.map(() => pick([undefined, 0, 1, 2, 3])) : mats;
    if (split && other !== mats) other.fill(other[0]);
    bend[cut.length] = arcs[i], from.push(e), cut.push(a), paints.push(mats.map(paint));
    if (split) from.push(e), cut.push([a[0] + (b[0] - a[0]) * 0.45, a[1] + (b[1] - a[1]) * 0.45]), paints.push(other.map(paint));
    // 지을 때 아는 까닭
    const show = (l: (number | undefined)[]): (number | undefined)[] => (form === '모깎기' ? l.slice(0, 1) : l);
    const [here, there] = [show(mats), show(other)];
    const seen = [...here, ...there].map(see);
    if (!seen.some(Boolean)) return;
    const id = (m: number | undefined): number => m ?? group ?? -1;
    if (new Set(here.map(id)).size > 1 || new Set(there.map(id)).size > 1) known.add('두께의 일부');
    if (new Set(seen).size > 1) known.add('변의 일부');
    if (form === '연귀' && lean[e]) known.add('비스듬한 옆면');
  });
  // 매끄럽게 이어진 자리에서 두께가 바뀐다
  if (kind.startsWith('둥근') && new Set(on.map(see)).size > 1) known.add('매끄럽게 이어진 자리');
  const mine = roll() < 0.35 && !['ㄴ자', '따냄', '오목한 호'].includes(kind);
  const inner = Array.from({ length: 4 }, () => pick(few));
  const holes: Panel['holes'] = mine ? [{ pts: [[100, 60], [100, 100], [100 + pick([5, 80]), 100], [0, 60]], paint: inner.map(paint) }] : [];
  if (mine) (holes[0]!.pts[3]![0] = holes[0]!.pts[2]![0]), tags.add('네모난 구멍');
  const p: Panel = { outline: cut, arcs: Array.from(cut, (_, i) => bend[i]), levels: levels.map((l) => ({ ...l, ...(l.in ? { in: from.map((e) => l.in![edge.indexOf(e)]!) } : {}) })), paint: paints, one: cut.map(() => roll() < 0.5), top: { out: 0 }, bottom: { out: 0 }, holes };
  const ents = panelEnts(p);
  const s = roll() < 0.3 ? (arcs.length ? (Array(3).fill(pick([0.5, 2])) as V) : ([pick([0.5, 1.25, 2]), pick([0.8, 1, 1.6]), 1] as V)) : ([1, 1, 1] as V);
  if (s.some((v) => v !== 1)) tags.add('늘임');
  const R = (): [number, number] => { const d = pick([0, 90, 360 * roll()]) * (Math.PI / 180); return [Math.cos(d), Math.sin(d)]; };
  const [[a, b], [u, v], [x, y]] = [R(), R(), R()];
  const m = [a * u, b * u, -v, a * v * y - b * x, b * v * y + a * x, u * y, a * v * x + b * y, b * v * x - a * y, u * x];
  if (roll() < 0.4) tags.add('거울'), [0, 1, 2].forEach((i) => (m[i] = -m[i]!));
  const small: Ents = { ...ents, pts: ents.pts!.map((w) => w.map((c, k) => c / s[k]!) as V) };
  return {
    m: {
      materials: NAMES.slice(1).map((name, i) => ({ name, rgb: [40 * i, 90, 200 - 30 * i] as V })),
      defs: [{ name: '판', kind: 'component', ents: small }],
      root: { insts: [{ kind: 'component', def: 0, m: [...m.map((w, i) => w * s[i % 3]!), 10 * roll(), 10 * roll(), 10 * roll(), 1], ...(group === undefined ? {} : { mat: group }) }] },
      options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]],
      render: { background: [255, 255, 255], foreground: [0, 0, 0], front: [255, 255, 255], back: [160, 170, 200] },
    },
    truth: panelTruth(p, group === undefined ? 0 : group + 1),
    names: NAMES,
    tags: [...tags],
    thick,
    known: [...known],
  };
}
