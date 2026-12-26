/**
 * 617차: 벽의 폭을 장들에 나누는 셈(순수 셈, DOM 없음) — 놓을 차례대로의 장마다 바꿀 수 있는 폭과, 폭이나 자리가 정해진 것, 피할 기둥과 창, 필러의 폭을 주면 장마다의 폭과 자리를 낸다. 화면은 runview.ts, 짓는 것은 워커의 convert/cabs.ts다.
 * 전에는 비슷한 부엌마다 SketchUp에서 장을 하나씩 복사해 남는 폭을 손으로 나눠 늘렸다.
 *
 * - 자리는 왼쪽 벽에서 오른쪽으로 mm다. 장의 폭은 가장 좁은 폭에서 걸음마다의 것과 보관할 때의 폭이다
 * - 끝마다 둘 수 있는 틈: 벽과 기둥 옆은 필러의 가장 좁은 폭 ~ 가장 넓은 폭, 옆이 다른 장이면 딱 붙이거나 필러만큼, 창 옆은 필러 없이 0 ~ 가장 넓은 폭
 * - 가운데의 자리가 정해진 것은 거기 두고, 그 사이를 저마다 채운다. 기둥이나 창이 사이에 있으면 차례를 어디에서 가를지 모두 대어 본다. 장이 하나도 들지 않는 사이는 비워 둔다(bare)
 * - 나누는 법(WAYS)마다 하나씩 준다: 이룰 수 있는 폭의 합을 모두 셈하고(차례로 더해 가며 합마다 가장 나은 것 하나) 그 가운데 고른다. 그래서 들어가지 않는다고 하면 정말 없는 것이다. 그때는 가장 가까운 나눔이 몇 mm 모자라거나 남는지 준다
 * - 아래 줄에 맞출 때 왼쪽 틈은, 어느 이음 하나가 세로줄에 꼭 놓이는 것을 모두 대어 본다(617차 검토 — 전에는 왼쪽 끝을 맞추는 것과 가장 좁은 필러만 보아, 꼭 맞는 나눔이 있는데 15 mm씩 비낀 것을 주었다)
 * - 618차: ㄱ자로 만나는 귀에서는 한 벽의 줄이 귀까지 가고(own: 필러 없이 0 ~ 가장 넓은 폭), 다른 벽의 줄은 그 앞면에서 문이 열릴 만큼 띄워(face: 귀의 필러의 폭 이상) 시작한다. 귀에 놓은 ㄱ자 장은 벽에 딱 붙고(butt), 다른 벽의 줄은 그 장의 옆에 이어진다(cab)
 * - 일의 양: 장의 수 × 벽의 폭을 폭들의 공약수로 나눈 칸의 수(걸음이 50 mm면 몇십, 나누어떨어지지 않는 폭이 섞이면 1/100 mm마다 하나) × 장마다의 폭의 수, 사이마다 가르는 자리의 수
 */
export type N = number | null;
export interface Limit {
  lo: number;
  hi: number;
  step: number;
}
/** 놓을 것 하나. cab: 같은 장을 알아볼 글, std: 보관할 때의 폭, wide: 정해진 폭, mid: 정해진 가운데의 자리 */
export interface Want {
  cab: string;
  std: number;
  limit: Limit | null;
  wide: N;
  mid: N;
}
/** 피할 데. open: 창처럼 옆에 필러를 두지 않는 것, cab: 다른 줄의 장(키큰장) */
export interface Block {
  from: number;
  to: number;
  kind: 'post' | 'open' | 'cab' | 'face' | 'butt';
}
export interface Fillers {
  least: number;
  most: number;
  /** 618차: 귀에서 옆 벽의 앞면까지 둘 가장 좁은 폭(문과 서랍이 열리는 데 드는 폭) */
  corner?: number;
}
export const WAYS = { even: '폭을 고르게', same: '같은 장은 같은 폭으로', keep: '보관한 폭에 가깝게', thin: '필러를 가장 좁게', line: '아래 줄과 맞춤' } as const;
export type Way = keyof typeof WAYS;
export interface Placed {
  /** wants의 몇째 */
  i: number;
  x: number;
  w: number;
}
/** 벽이나 기둥, 창 사이 하나. open: 그 끝이 창이다 */
export interface Span {
  from: number;
  to: number;
  open: [boolean, boolean];
  own: number[];
}
export interface Plan {
  way: Way;
  list: Placed[];
  spans: Span[];
  /** 비워 둔 사이 */
  bare: [from: number, to: number][];
}
/** short: 가장 좁게 해도 by만큼 모자람 · long: 가장 넓게 해도 by만큼 남음 · step: 걸음에 걸려 by만큼 맞지 않음 · mid: 정한 자리끼리나 벽, 기둥과 by만큼 겹침 · order: 정한 자리의 차례가 놓을 차례와 다름 */
export interface Fail {
  why: 'short' | 'long' | 'step' | 'mid' | 'order';
  by: number;
  /** 어디에서 어디까지, 거기 놓을 것들 */
  from: number;
  to: number;
  own: number[];
}
const EPS = 0.005;
/** 비워 두는 값: 필러를 좁히거나 폭을 고르는 어떤 값보다 크다 */
const BARE = 1e12;
const key = (v: number): number => Math.round(100 * v);
export type Edge = 'wall' | 'post' | 'open' | 'cab' | 'face' | 'own' | 'butt';
type Range = readonly [number, number];
const cornerOf = ({ least, corner }: Fillers): number => Math.max(least, corner ?? 0);
/** 그 끝에 둘 수 있는 틈 */
const roomOf = (e: Edge, f: Fillers): Range[] => { const { least, most } = f; return e === 'butt' ? [[0, 0]] : e === 'open' || e === 'own' ? [[0, most]] : e === 'cab' ? [[0, 0], [least, most]] : e === 'face' ? [[cornerOf(f), Math.max(most, cornerOf(f))]] : [[least, most]]; };
/** 그 끝에 적어도 둘 틈 */
const leastOf = (e: Edge, f: Fillers): number => (e === 'face' ? cornerOf(f) : e === 'wall' || e === 'post' ? f.least : 0);
const within = (l: readonly Range[], v: number): boolean => l.some(([a, b]) => v > a - EPS && v < b + EPS);
/** 남는 폭을 두 끝에 나눈다. 못 나누면 null. first: 왼쪽에 먼저 대어 볼 틈 */
export function shareOf(rest: number, [a, b]: readonly [Edge, Edge], f: Fillers, first: readonly number[] = []): [number, number] | null {
  const [p, q] = [roomOf(a, f), roomOf(b, f)];
  const { least, most } = f;
  // 답이 있으면 두 범위의 끝 가운데 하나는 답이다
  const tight = (e: Edge): boolean => e === 'own' || e === 'butt' || e === 'face';
  // 귀 쪽은 꼭 드는 만큼만 띄우고 나머지는 맞은 끝으로
  const tries = [...first, ...(tight(a) ? [leastOf(a, f)] : []), ...(tight(b) ? [rest - leastOf(b, f)] : []), ...(a === 'cab' ? [0] : []), ...(b === 'cab' ? [rest] : []), ...(a === 'open' && b !== 'open' ? [rest - leastOf(b, f)] : []), rest / 2, 0, rest, least, most, rest - least, rest - most, ...[p, q].flatMap((l, k) => l.flat().map((v) => (k ? rest - v : v)))];
  const got = tries.find((g) => g > -EPS && within(p, g) && within(q, rest - g));
  return got === undefined ? null : [Math.max(0, got), Math.max(0, rest - got)];
}
/** 남는 폭이 그 범위에 얼마나 모자라거나 넘치나(맞으면 0, 모자라면 음수) */
function offOf(rest: number, [a, b]: readonly [Edge, Edge], f: Fillers): number {
  if (shareOf(rest, [a, b], f)) return 0;
  const sums = roomOf(a, f).flatMap(([p0, p1]) => roomOf(b, f).map(([q0, q1]): Range => [p0 + q0, p1 + q1]));
  return sums.map(([lo, hi]) => (rest < lo ? rest - lo : rest - hi)).reduce((m, v) => (Math.abs(v) < Math.abs(m) ? v : m));
}
/** 고를 수 있는 폭들(좁은 것부터) */
export function widthsOf({ std, limit, wide }: Want): number[] {
  if (wide !== null) return [wide];
  if (!limit || limit.hi - limit.lo < EPS || !(limit.step > 0)) return [limit && limit.hi - limit.lo < EPS ? limit.lo : std];
  const out: number[] = [];
  for (let k = 0; limit.lo + k * limit.step <= limit.hi + EPS; k++) out.push(limit.lo + k * limit.step);
  if (std > limit.lo - EPS && std < limit.hi + EPS && !out.some((v) => Math.abs(v - std) < EPS)) out.push(std);
  return out.sort((a, b) => a - b);
}

interface Fit {
  widths: number[];
  gaps: [number, number];
  cost: number;
}
/** 벽 사이 하나를 채운다. lines: 맞출 세로줄(line일 때만), start: 왼쪽 틈으로 먼저 대어 볼 것 */
function fill(from: number, to: number, own: readonly number[], wants: readonly Want[], ends: readonly [Edge, Edge], f: Fillers, way: Way, lines: readonly number[]): Fit | null {
  const long = to - from;
  const opts = own.map((i) => widthsOf(wants[i]!));
  const free = own.filter((_, k) => opts[k]!.length > 1).length;
  const [g0, g1] = ends.map((e) => leastOf(e, f)) as [number, number];
  const still = own.reduce((s, _, k) => s + (opts[k]!.length > 1 ? 0 : opts[k]![0]!), 0);
  const even = free ? (long - g0 - g1 - still) / free : 0;
  const near = (v: number): number => lines.reduce((m, x) => Math.min(m, Math.abs(x - v)), 200);
  /** 함께 정하는 것들: 같은 장은 같은 폭으로면 장마다 하나 */
  const groups = new Map<string, number[]>();
  own.forEach((i, k) => { const id = way === 'same' && opts[k]!.length > 1 ? wants[i]!.cab : `#${k}`; groups.set(id, [...(groups.get(id) ?? []), k]); });
  let best: Fit | null = null;
  const all = [...groups.values()];
  const { cells, unit } = gridOf(long, opts);
  const picks = all.map(() => new Uint16Array(cells + 1));
  // 세로줄에 맞출 때는 왼쪽 틈에 따라 자리가 달라진다
  const starts = way === 'line' ? startsOf([g0, 0, f.least], lines.map((x) => x - from), opts, { cells, unit }, f.most).filter((g) => within(roomOf(ends[0], f), g)) : [null];
  for (const start of starts) {
    let row = new Float64Array(cells + 1).fill(Infinity);
    row[0] = 0;
    all.forEach((l, layer) => {
      const next = new Float64Array(cells + 1).fill(Infinity);
      const pick = picks[layer]!.fill(0);
      const { std } = wants[own[l[0]!]!]!;
      const list = opts[l[0]!]!;
      const by = list.map((w) => l.length * (way === 'keep' ? (w - std) ** 2 : (w - even) ** 2));
      const step = list.map((w) => Math.round((l.length * key(w)) / unit));
      for (let k = 0; k <= cells; k++) {
        const was = row[k]!;
        if (was === Infinity) continue;
        for (let q = 0; q < list.length; q++) {
          const at = k + step[q]!;
          if (at > cells) break;
          const cost = was + (way === 'line' ? near(from + start! + (at * unit) / 100) ** 2 + 1e-3 * by[q]! : by[q]!);
          if (cost < next[at]! - 1e-9) { next[at] = cost; pick[at] = q + 1; }
        }
      }
      row = next;
    });
    for (let at = 0; at <= cells; at++) {
      if (row[at] === Infinity) continue;
      const rest = long - (at * unit) / 100;
      const cost = row[at]! + (way === 'thin' ? 1e6 : 0.05) * (rest - g0 - g1) ** (way === 'thin' ? 1 : 2);
      if (best && cost >= best.cost - 1e-9) continue;
      const gaps = shareOf(rest, ends, f, start === null ? [] : [start]);
      if (!gaps || (start !== null && Math.abs(gaps[0] - start) > EPS)) continue;
      const widths = own.map(() => 0);
      let k = at;
      for (let layer = all.length - 1; layer >= 0; layer--) { const l = all[layer]!; const w = opts[l[0]!]![picks[layer]![k]! - 1]!; for (const q of l) widths[q] = w; k -= Math.round((l.length * key(w)) / unit); }
      // 1/100 mm로 어림한 만큼은 오른쪽 틈에
      best = { widths, gaps: [gaps[0], Math.max(0, long - gaps[0] - widths.reduce((m, w) => m + w, 0))], cost };
    }
  }
  return best;
}
/** 칸을 이만큼까지만 센다: 넘으면 여러 줄이 함께 맞는 틈부터 대어 본다 */
const WORK = 1.2e7;
/** 세로줄에 맞출 때 대어 볼 왼쪽 틈들: 왼쪽 끝이나, 앞의 장들이 이룰 수 있는 폭의 합 하나가 어느 줄에 꼭 놓이는 틈. 여러 이음이 함께 맞는 것부터 */
function startsOf(first: readonly number[], lines: readonly number[], opts: readonly (readonly number[])[], { cells, unit }: { cells: number; unit: number }, most: number): number[] {
  const votes = new Map<number, number>();
  let row = new Uint8Array(cells + 1);
  row[0] = 1;
  for (let layer = 0; layer <= opts.length; layer++) {
    for (const x of lines) for (let k = Math.max(0, Math.ceil((100 * (x - most) - 0.5) / unit)); k <= Math.min(cells, (100 * x + 0.5) / unit); k++) { const g = Math.round(100 * x - k * unit) / 100; if (row[k]) votes.set(g, (votes.get(g) ?? 0) + 1); }
    if (layer === opts.length) break;
    const next = new Uint8Array(cells + 1);
    const step = opts[layer]!.map((w) => Math.round(key(w) / unit));
    for (let k = 0; k <= cells; k++) if (row[k]) for (const by of step) if (k + by <= cells) next[k + by] = 1;
    row = next;
  }
  const room = Math.max(8, Math.floor(WORK / ((cells + 1) * opts.reduce((n, l) => n + l.length, 0) || 1)));
  return [...new Set([...first, ...[...votes].sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, room).map(([g]) => g)])];
}
/** 폭의 합을 셈할 칸: 폭들의 가장 큰 공약수(1/100 mm)마다 하나 */
function gridOf(long: number, opts: readonly (readonly number[])[]): { cells: number; unit: number } {
  const gcd = (a: number, b: number): number => { while (b) [a, b] = [b, a % b]; return a; };
  const unit = opts.reduce((m, l) => l.reduce((n, w) => gcd(n, key(w)), m), 0) || 1;
  return { cells: Math.max(0, Math.floor((100 * long + 0.5) / unit)), unit };
}
/** 채우지 못한 까닭: 이룰 수 있는 합 가운데 가장 가까운 것 */
function whyOf(from: number, to: number, own: readonly number[], wants: readonly Want[], ends: readonly [Edge, Edge], f: Fillers): Fail {
  const long = to - from;
  const opts = own.map((i) => widthsOf(wants[i]!));
  const most = opts.reduce((s, l) => s + l.at(-1)!, 0);
  const { cells, unit } = gridOf(most + 1, opts);
  let row = new Uint8Array(cells + 1);
  row[0] = 1;
  for (const l of opts) { const next = new Uint8Array(cells + 1); const step = l.map((w) => key(w) / unit); for (let k = 0; k <= cells; k++) if (row[k]) for (const by of step) next[k + by] = 1; row = next; }
  let [by, less, more] = [Infinity, false, false];
  for (let k = 0; k <= cells; k++) { if (!row[k]) continue; const off = offOf(long - (k * unit) / 100, ends, f); if (off < 0) less = true; else more = true; if (Math.abs(off) < Math.abs(by)) by = off; }
  return { why: !more ? 'short' : !less ? 'long' : 'step', by: Math.abs(by), from, to, own: [...own] };
}

/** wide: 벽의 폭. lines: 아래 줄의 세로줄(있으면 거기에 맞춘 것도 준다). sides(618차): 두 끝에 있는 것 */
export function planOf(wide: number, wants: readonly Want[], blocks: readonly Block[], f: Fillers, lines: readonly number[] = [], sides: readonly [Edge, Edge] = ['wall', 'wall']): { plans: Plan[]; fail: Fail | null } {
  /** 피할 데를 왼쪽부터. 겹친 것은 하나로 */
  const hard: Block[] = [];
  for (const b of blocks.map((x) => ({ ...x, from: Math.max(0, x.from), to: Math.min(wide, x.to) })).filter((x) => x.to - x.from > EPS).sort((a, b) => a.from - b.from)) {
    const last = hard.at(-1);
    if (last && b.from < last.to + EPS) { if (b.to > last.to) last.to = b.to; if (b.kind !== 'open' && last.kind !== 'face' && last.kind !== 'butt') last.kind = b.kind; }
    else hard.push({ ...b });
  }
  const none = (why: Fail['why'], by: number, from: number, to: number, own: number[]): { plans: Plan[]; fail: Fail } => ({ plans: [], fail: { why, by, from, to, own } });
  if (!wants.length) return { plans: [], fail: null };
  // ── 자리가 정해진 것 ──
  const pins = wants.flatMap((w, i) => { if (w.mid === null) return []; const l = widthsOf(w); const own = l.reduce((m, v) => (Math.abs(v - w.std) < Math.abs(m - w.std) ? v : m)); return [{ i, w: own, from: w.mid - own / 2, to: w.mid + own / 2 }]; });
  let last = { i: -1, to: 0 };
  for (const p of pins) {
    if (p.from < last.to - EPS) { const back = pins.some((q) => q.i < p.i && q.from > p.from); return none(back ? 'order' : 'mid', last.to - p.from, p.from, p.to, last.i < 0 ? [p.i] : [last.i, p.i]); }
    if (p.to > wide + EPS) return none('mid', p.to - wide, p.from, p.to, [p.i]);
    const hit = hard.find((b) => Math.min(b.to, p.to) - Math.max(b.from, p.from) > EPS);
    if (hit) return none('mid', Math.min(hit.to, p.to) - Math.max(hit.from, p.from), p.from, p.to, [p.i]);
    last = p;
  }
  // ── 정해진 것 사이마다 ──
  const stretches = [...pins, null].map((p, k) => { const a = pins[k - 1]; return { a: a ?? null, b: p, from: a?.to ?? 0, to: p?.from ?? wide, own: wants.flatMap((_, i) => (i > (a?.i ?? -1) && i < (p?.i ?? wants.length) ? [i] : [])) }; });
  let fail: Fail | null = null;
  const plans: Plan[] = [];
  for (const way of ['even', 'same', 'keep', 'thin', ...(lines.length ? ['line' as const] : [])] as Way[]) {
    const list: Placed[] = [];
    const bare: Plan['bare'] = [];
    const cuts: { from: number; to: number; open: [boolean, boolean] }[] = [];
    let ok = true;
    for (const s of stretches) {
      const inner = hard.filter((b) => b.from >= s.from - EPS && b.to <= s.to + EPS);
      /** 피할 데로 가른 사이들 */
      const cells = [...inner, null].map((b, k) => {
        const a = inner[k - 1];
        return { from: a?.to ?? s.from, to: b?.from ?? s.to, ends: [a ? a.kind : s.a ? 'cab' : sides[0], b ? b.kind : s.b ? 'cab' : sides[1]] as [Edge, Edge] };
      });
      // 앞에서부터 사이마다 몇 개까지 넣을지: 차례는 바뀌지 않는다
      const n = s.own.length;
      type Step = { cost: number; fits: (Fit | null)[]; at: number[] };
      let reach: (Step | null)[] = Array.from({ length: n + 1 }, (_, k) => (k ? null : { cost: 0, fits: [], at: [0] }));
      const tried: Fail[] = [];
      cells.forEach((c, k) => {
        const next: typeof reach = reach.map(() => null);
        reach.forEach((x, i) => {
          if (!x) return;
          for (let j = i; j <= n; j++) {
            if (k === cells.length - 1 && j !== n) continue;
            const own = s.own.slice(i, j);
            const long = c.to - c.from;
            let fit: Fit | null = null;
            let cost = 0;
            if (own.length) {
              fit = fill(c.from, c.to, own, wants, c.ends, f, way, lines);
              if (!fit) { tried.push(whyOf(c.from, c.to, own, wants, c.ends, f)); continue; }
              cost = fit.cost;
            } else if (long > EPS && !shareEmpty(long, c.ends, f)) {
              // 정한 것과 벽 사이에 놓을 것이 없으면 비운다. 기둥이나 창으로 갈린 데도 그렇다. 되도록 비우지 않는다
              if (cells.length === 1 && n === 0 && s.a && s.b && long < f.least - EPS) { tried.push({ why: 'step', by: Math.min(long, f.least - long), from: c.from, to: c.to, own: [s.a.i, s.b.i] }); continue; }
              cost = BARE + long;
            }
            const all = x.cost + cost;
            if (!next[j] || all < next[j]!.cost - 1e-9) next[j] = { cost: all, fits: [...x.fits, fit], at: [...x.at, j] };
          }
        });
        reach = next;
      });
      const got = reach[n];
      if (!got) {
        ok = false;
        // 가르는 법이 여럿이면 가장 적게 어긋난 것을 말한다
        const near = tried.reduce<Fail | null>((m, x) => (!m || x.by < m.by - 1e-9 || (Math.abs(x.by - m.by) < 1e-9 && x.own.length > m.own.length) ? x : m), null);
        fail ??= near ?? { why: 'short', by: 0, from: s.from, to: s.to, own: s.own };
        break;
      }
      cells.forEach((c, k) => {
        const own = s.own.slice(got.at[k]!, got.at[k + 1]!);
        const fit = got.fits[k];
        if (!fit) { if (c.to - c.from > EPS && !shareEmpty(c.to - c.from, c.ends, f)) bare.push([c.from, c.to]); }
        else { let x = c.from + fit.gaps[0]; own.forEach((i, q) => { list.push({ i, x, w: fit.widths[q]! }); x += fit.widths[q]!; }); }
      });
      if (s.b) list.push({ i: s.b.i, x: s.b.from, w: s.b.w });
    }
    // 「같은 폭으로」처럼 좁혀 보는 법은 안 되어도 다른 법이 될 수 있다
    if (!ok) continue;
    // 벽과 피할 데 사이마다 놓인 것들(정해진 것까지)
    let from = 0;
    let open = false;
    for (const b of [...hard, null]) { cuts.push({ from, to: b?.from ?? wide, open: [open, b?.kind === 'open'] }); from = b?.to ?? wide; open = b?.kind === 'open'; }
    const spans = cuts.map((c): Span => ({ ...c, own: list.filter((p) => p.x > c.from - 0.05 && p.x + p.w < c.to + 0.05).map((p) => p.i) })).filter((c) => c.own.length);
    const text = (p: Pick<Plan, 'list'>): string => p.list.map((x) => `${key(x.x)} ${key(x.w)}`).join();
    if (!plans.some((p) => text(p) === text({ list }))) plans.push({ way, list, spans, bare });
  }
  return { plans, fail: plans.length ? null : fail };
}
/** 놓을 것이 없는 사이가 필러 하나로 막히나 */
const shareEmpty = (long: number, [a, b]: readonly [Edge, Edge], f: Fillers): boolean => (a === 'open' || b === 'open' || a === 'own' || b === 'own' ? long <= f.most + EPS : long > f.least - EPS && long < f.most + EPS);
