/**
 * 588차: 부품마다의 가공 도면(drawview.ts)의 셈 — 부품 하나의 구멍과 홈을 보는 쪽마다 모아 이름(A, B1, B2…)을 붙이고, 자리를 재고, 종이에 그린다(DOM 없음).
 *
 * - 자리는 목록의 글이 아니라 DXF에 두는 고리에서 바로 잰다. 재단한 판의 그림이면 재단한 고리에서 잰다. 둥근 것은 가운데, 가로나 세로로 놓인 네모와 홈은 두 끝, 비스듬히 놓인 것은 가운데 줄의 두 끝이다.
 *   네모도 띠도 아닌 것은 두른 네모의 자리만 적고 그렇다고 말한다(odd). 잴 고리가 없으면 자리를 적지 않는다(lost)
 * - 앞면은 DXF와 같은 쪽(긴 쪽이 가로)이고, 뒷면은 좌우로 뒤집어 본 것이라 자리도 그 그림의 왼쪽 끝에서 잰다. 옆면의 것은 앞면 그림에 점선으로 두고 목록과 같은 글로 적는다
 * - 크기와 깊이가 같은 둥근 것이 한 줄에 같은 간격으로 셋 넘게 늘어서면 첫 자리 · 끝 자리 · 간격 · 개수로 묶는다. 간격은 끝 자리까지 0.02 mm 안에서 맞을 만큼 적는다
 * - 그림 속의 이름은 서로 겹치지 않는 자리에만 둔다. 둘 자리가 없으면 그 수를 돌려준다(표에는 모두 있다)
 * - 셈의 양: 고리의 토막 수에 비례하고, 늘어선 것은 값의 차례로 한 번 늘어놓고 찾는다. 이름 하나가 보는 자리는 많아야 백 곳이고 저마다 이웃한 칸만 본다
 */
import type { P2, Seg } from '../convert/dxf';
import { readMouth, stripsOf } from '../convert/mouths';
import { type Part, reachOf } from '../convert/outline';
import { chain } from '../convert/trims';
import { fileText as F, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { uiText } from './i18n';
import { boreTexts, carveTexts, millBits, millSort, millTexts, remembered, sameKey, slotTexts } from './platetext';
import type { PlateBore, PlateCarve, PlateLoop, PlateMill, PlateRow, PlateSlot } from './protocol';

type Num = (mm: number) => string;
/** 자리(mm). 보는 쪽에서 본 왼쪽 끝과 아래 끝에서 잰다 */
export interface Seat {
  /** 둥근 것의 가운데 */
  at?: P2;
  /** 가로나 세로로 놓인 네모와 홈의 왼쪽 아래와 오른쪽 위. odd: 네모가 아니라 두른 네모다 */
  box?: [P2, P2];
  odd?: true;
  /** 비스듬히 놓인 네모와 홈: 가운데 줄의 두 끝과 폭 */
  ends?: [P2, P2];
  wide?: number;
  /** 한 줄에 같은 간격으로 늘어선 둥근 것들. axis: 0이면 가로로 늘어섰다 */
  run?: { axis: 0 | 1; from: P2; to: P2; n: number };
  /** 자리를 재지 못했다 */
  lost?: true;
}
/** 크기가 같은 것들. seats: 이름과 자리(반지름은 그림에서 비켜 놓을 크기) */
export interface Work {
  name: string;
  said: Mixed;
  seats: { name: string; seat: Seat; r?: number }[];
}
export type Kind = 'outline' | 'hole' | 'pocket' | 'side' | 'fold' | 'edge' | 'under';
export interface Shape {
  kind: Kind;
  /** 이어진 고리들(섬까지)이나, 이어지지 않은 토막들 */
  rings: Part[][];
  open?: true;
}
export interface View {
  back: boolean;
  shapes: Shape[];
  works: Work[];
  /** 591차: 자리를 재는 모퉁이가 도면의 오른쪽 · 위쪽에 있다(각재의 면 — barlay.ts). 도형과 자리는 그 모퉁이에서 잰 것이다 */
  flip?: readonly [x: boolean, y: boolean];
}
/** 네모가 아닌 윤곽. d: 둥근 판의 지름, many: 너무 많아 적지 않는 꼭짓점의 수, at: 왼쪽 아래에 가장 가까운 것부터 반시계로(r: 다음 꼭짓점까지 호의 반지름, in: 안으로 파인 호) */
export type Corners = { d: number } | { many: number } | { at: { p: P2; r?: number; in?: true }[] };
export interface Drawing {
  size: readonly [number, number];
  views: View[];
  /** 옆면의 것: 글(자리까지)과 앞면 그림에 이름을 둘 데(변의 점과 바깥쪽) */
  sides: { name: string; said: Mixed; at: { p: P2; out: P2 }[] }[];
  /** 엣지를 붙인 변마다의 도면층 이름과 가운데 */
  edges: { name: string; p: P2; out: P2 }[];
  corners?: Corners;
}
/** 이보다 많은 꼭짓점은 적지 않는다(휜 윤곽을 꺾은선으로 그린 것 — 그렇다고 적는다) */
const CORNERS = 60;
/** 같은 자리로 볼 거리(mm) */
const SAME = 0.02;

const at0 = (parts: readonly Part[]): [number, number, number, number] => reachOf([{ layer: '', parts: [...parts] }]);
const mm = (s: Seg, per: number): Seg => {
  const p = (v: P2): P2 => [v[0] * per, v[1] * per];
  return s.kind === 'line' ? { kind: 'line', a: p(s.a), b: p(s.b) } : { ...s, c: p(s.c), r: s.r * per };
};
/** 이어지지 않은 토막 하나 */
const loose = (s: Seg): Part => {
  if (s.kind === 'line') return { a: s.a, b: s.b };
  const [from, to] = s.kind === 'arc' ? [s.from, s.to] : [0, 2 * Math.PI];
  const p = (t: number): P2 => [s.c[0] + s.r * Math.cos(t), s.c[1] + s.r * Math.sin(t)];
  return { a: p(from), b: p(to), round: { c: s.c, r: s.r, sweep: s.kind === 'circle' ? 2 * Math.PI : (((to - from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) } };
};
/** 가운데 줄의 두 끝과 폭 → 자리 */
function laid([p, q]: readonly [P2, P2], wide: number): Seat {
  const flat = Math.abs(p[1] - q[1]) < SAME, tall = Math.abs(p[0] - q[0]) < SAME;
  if (!flat && !tall) return { ends: [p, q], wide };
  const [x, y] = [[p[0], q[0]].sort((a, b) => a - b), [p[1], q[1]].sort((a, b) => a - b)] as [P2, P2];
  const h = wide / 2;
  return flat ? { box: [[x[0], (y[0] + y[1]) / 2 - h], [x[1], (y[0] + y[1]) / 2 + h]] } : { box: [[(x[0] + x[1]) / 2 - h, y[0]], [(x[0] + x[1]) / 2 + h, y[1]]] };
}
/** 고리 하나의 자리 */
export function seatOf(parts: readonly Part[]): Seat {
  const m = readMouth(parts, 1, 0.01);
  if (m.c) return { at: m.c };
  if (m.ends && !m.odd) return laid(m.ends, m.wide!);
  const [x0, y0, x1, y1] = at0(parts);
  return { box: [[x0, y0], [x1, y1]], odd: true };
}
/** 좌우로 뒤집어 본 자리 */
function over({ at, box, ends, ...rest }: Seat, long: number): Seat {
  const x = ([a, b]: P2): P2 => [long - a, b];
  return { ...rest, ...(at ? { at: x(at) } : {}), ...(box ? { box: [[long - box[1][0], box[0][1]], [long - box[0][0], box[1][1]]] as [P2, P2] } : {}), ...(ends ? { ends: [x(ends[0]), x(ends[1])] as [P2, P2] } : {}) };
}

/** 늘어놓은 값에서 같은 간격으로 least개 넘게 이어진 것들: [첫째, 개수] */
export function evenly(v: readonly number[], least: number): [from: number, n: number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < v.length; ) {
    // 첫 간격이 끝까지 조금씩 어긋나지 않게 지금까지의 고른 간격으로 견준다
    let k = i + 1;
    while (k + 1 < v.length && Math.abs(v[k + 1]! - v[i]! - ((v[k]! - v[i]!) * (k + 1 - i)) / (k - i)) <= SAME) k++;
    const n = k - i + 1;
    if (n >= least && v[i + 1]! - v[i]! > SAME) {
      out.push([i, n]);
      i = k + 1;
    } else i++;
  }
  return out;
}
/** 둥근 것들의 자리: 한 줄에 같은 간격으로 늘어선 것은 하나로. 긴 줄부터 묶고, 한 자리는 한 번만 쓴다 */
export function rowsOf(points: readonly P2[]): Seat[] {
  const found: { axis: 0 | 1; of: number[] }[] = [];
  for (const axis of [0, 1] as const) {
    const cross = 1 - axis;
    const order = points.map((_, i) => i).sort((a, b) => points[a]![cross]! - points[b]![cross]! || points[a]![axis]! - points[b]![axis]!);
    // 같은 줄: 줄의 첫째 것에서 SAME 안의 것
    let line: number[] = [];
    const close = (): void => {
      line.sort((a, b) => points[a]![axis]! - points[b]![axis]!);
      for (const [from, n] of evenly(line.map((i) => points[i]![axis]!), 3)) found.push({ axis, of: line.slice(from, from + n) });
      line = [];
    };
    for (const i of order) {
      if (line.length && points[i]![cross]! - points[line[0]!]![cross]! > SAME) close();
      line.push(i);
    }
    close();
  }
  const used = new Set<number>();
  const runs: Seat[] = [];
  for (const { axis, of } of found.sort((a, b) => b.of.length - a.of.length || a.axis - b.axis)) {
    // 다른 줄이 먼저 쓴 자리를 빼고 이어진 것만
    for (let i = 0; i < of.length; ) {
      let k = i;
      while (k < of.length && !used.has(of[k]!)) k++;
      if (k - i >= 3) {
        for (const x of of.slice(i, k)) used.add(x);
        runs.push({ run: { axis, from: points[of[i]!]!, to: points[of[k - 1]!]!, n: k - i } });
      }
      i = k + 1;
    }
  }
  const key = ({ at, run }: Seat): P2 => at ?? run!.from;
  return [...runs, ...points.flatMap((at, i): Seat[] => (used.has(i) ? [] : [{ at }]))].sort((a, b) => (Math.abs(key(a)[1] - key(b)[1]) < SAME ? 0 : key(a)[1] - key(b)[1]) || key(a)[0] - key(b)[0]);
}
/** 간격을 적는 수: 적은 첫 자리에서 적은 간격으로 가면 끝 자리가 0.02 mm 안에서 맞을 만큼. n: 자리를 적는 꼴, per: 적는 단위 하나의 mm */
export function stepText(step: number, count: number, n: Num, per: number): string {
  if (Math.abs(Number(n(step)) * per - step) * (count - 1) <= 0.02) return n(step);
  return fmtNum(step / per, 5);
}
/** 자리 하나를 글로. 같은 간격의 줄은 첫 자리 · 끝 자리 · 간격 · 개수 */
export function stretch(from: number, to: number, count: number, n: Num, per: number): string {
  return uiText(`${n(from)}부터 ${n(to)}까지 ${stepText((to - from) / (count - 1), count, n, per)} 간격으로 ${fmtCount(count)}개`);
}
/** 변을 따라 잰 자리들(옆면 구멍): 같은 간격으로 넷 넘게 이어지면 묶어서 */
export const along = (n: Num, per: number) => (at: readonly number[]): ReturnType<typeof F> => {
  const v = [...at].sort((a, b) => a - b);
  const runs = new Map(evenly(v, 4));
  const out: string[] = [];
  for (let i = 0; i < v.length; ) {
    const count = runs.get(i);
    out.push(count ? stretch(v[i]!, v[i + count - 1]!, count, n, per) : n(v[i]!));
    i += count ?? 1;
  }
  return F(out.join(', '));
};
/** 이름: A, B … Z, AA … (숫자와 헷갈리는 I와 O는 쓰지 않는다) */
export function letter(k: number): string {
  const all = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  return (k >= all.length ? letter(Math.floor(k / all.length) - 1) : '') + all[k % all.length]!;
}

export interface Ask {
  size: readonly [number, number, number];
  mills?: readonly PlateMill[];
  carves?: readonly PlateCarve[];
  /** carves마다 loops의 몇째인가와 중심선의 두 끝(PlateRow.seats) */
  seats?: PlateRow['seats'];
  /** 그리는 판의 왼쪽 아래가 마감 윤곽의 왼쪽 아래에서 얼마나 들어왔나(재단한 판이 아니면 0, 0) */
  from: readonly [number, number];
  bores?: readonly PlateBore[];
  slots?: readonly PlateSlot[];
  /** 그릴 고리들(파일 단위). 없어진 것은 null */
  loops: readonly (PlateLoop | null)[];
  /** 고리마다의 도면층(재단 크기를 셈하지 못해 FINISH로 바뀐 것도 본래의 것) */
  layers: readonly string[];
  edges?: readonly PlateLoop[];
  /** 각재: 앞면과 뒷면의 도형만 준다. 뒤집지 않고, 다른 면의 것은 점선이다(이름과 자리는 barlay.ts) */
  bar?: boolean;
  /** 파일의 단위 하나의 mm */
  file: number;
  n: Num;
  /** 적는 단위의 이름과 그 하나의 mm */
  unit: string;
  per: number;
}
const FACE = /^(BACK)?_?(POCKET|DRILL|SINK|VEE|DOVETAIL|TSLOT|FOLD)?_/;
/** 도면층 → 그림에서의 갈래와, 뒷면의 것인가 */
function kindOf(layer: string): { kind: Kind; back: boolean } {
  if (layer === 'OUTLINE') return { kind: 'outline', back: false };
  if (layer === 'HOLES') return { kind: 'hole', back: false };
  const m = FACE.exec(layer);
  return m && (m[1] || m[2]) ? { kind: m[2] === 'FOLD' ? 'fold' : 'pocket', back: !!m[1] } : { kind: 'side', back: false };
}

export function drawingOf(ask: Ask): Drawing {
  const { size: [L, W], loops, layers, unit, per, file, bar } = ask;
  const n = remembered(ask.n);
  const segs = loops.map((l) => l && l.segs.map((s) => mm(s, file)));
  const rings = segs.map((l) => (l ? (chain(l, 1) ?? chain(l, -1)) : null));
  let next = 0;
  /** 크기가 같은 것끼리 모은다: 글(하나일 때의 것) → 개수를 넣어 적는 법과 자리들 */
  type Group = Map<string, { say: (count: number) => Mixed; seats: { seat: Seat; r?: number }[] }>;
  const [front, back]: [Group, Group] = [new Map(), new Map()];
  const add = (g: Group, x: PlateMill | PlateCarve, say: (count: number) => Mixed, seat: Seat, r?: number): void => {
    const key = sameKey(x, n);
    const had = g.get(key);
    const one = { seat, ...(r === undefined ? {} : { r }) };
    if (had) had.seats.push(one);
    else g.set(key, { say, seats: [one] });
  };
  const seated = (k: number | undefined): Seat => { const l = k === undefined ? null : rings[k]; return l ? seatOf(l) : { lost: true }; };
  /** 넓은 면의 원뿔과 홈. 입구의 끝이 네모가 아닌 홈은 중심선의 두 끝으로 적는다(적은 길이와 같은 자). 재단하면서 짧아진 것은 재단한 입구까지 자르고, 그 길이가 적은 길이와 맞을 때만 쓴다 */
  const grooved = (x: PlateCarve, i: number): Seat => {
    const [on, ...line] = ask.seats?.[i] ?? [];
    const seat = seated(on);
    if (!seat.odd || line.length < 4) return seat;
    const [dx, dy] = ask.from;
    const [lo, hi] = seat.box!;
    const ends = [[line[0]! - dx, line[1]! - dy], [line[2]! - dx, line[3]! - dy]].map((p): P2 => [Math.min(Math.max(p[0]!, lo[0]), hi[0]), Math.min(Math.max(p[1]!, lo[1]), hi[1])]) as [P2, P2];
    return Math.abs(Math.hypot(ends[1][0] - ends[0][0], ends[1][1] - ends[0][1]) - x.len!) < 0.05 ? laid(ends, x.wide!) : seat;
  };
  const same = <X,>(x: X, count: number): X[] => Array.from({ length: count }, () => x);
  for (const { back: under, ...x } of millSort(ask.mills ?? [], (x) => x)) {
    const g = under ? back : front;
    const say = (one: PlateMill) => (count: number): Mixed => millTexts(same(one, count), n, unit)[0]!;
    if (x.kind === 'pocket' && x.runs) {
      const own = [x.on, ...(x.isles ?? [])].map((k) => rings[k]);
      const strips = own.every((l) => !!l) ? [...(stripsOf(own as Part[][], 0.05) ?? [])] : [];
      const bits = millBits(x).map((one) => {
        const k = strips.findIndex((s) => Math.abs(s.len - one.len!) < SAME && Math.abs(s.wide - one.wide!) < SAME);
        return { one, strip: k < 0 ? null : strips.splice(k, 1)[0]! };
      });
      if (bits.every(({ strip }) => strip)) for (const { one, strip } of bits) add(g, one, say(one), laid(strip!.ends, strip!.wide));
      else {
        // 저마다의 자리를 모르면 이어진 통째로
        const { runs: _r, ...whole } = x;
        add(g, whole, say(whole), seated(x.on));
      }
    } else add(g, x, say(x), seated(x.on), x.d && x.d / 2);
  }
  (ask.carves ?? []).forEach(({ back: under, ...x }, i) => add(under ? back : front, x, (count) => carveTexts(same(x, count), n, unit)[0]!, grooved(x, i), x.d && x.d / 2));

  /** 모은 것 → 이름을 붙인 것들. flip: 좌우로 뒤집어 본 쪽 */
  const named = (g: Group, flip: boolean): Work[] => [...g.values()].map(({ say, seats }) => {
    const seen = flip ? seats.map((x) => ({ ...x, seat: over(x.seat, L) })) : seats;
    const r = seats[0]!.r;
    const dots = seen.flatMap(({ seat }) => (seat.at ? [seat.at] : []));
    const all: Seat[] = [...rowsOf(dots), ...seen.flatMap(({ seat }) => (seat.at ? [] : [seat]))];
    const name = letter(next++);
    return { name, said: say(seats.length), seats: all.map((seat, k) => ({ name: all.length > 1 ? `${name}${k + 1}` : name, seat, ...(r ? { r } : {}) })) };
  });
  const isles = new Map((ask.mills ?? []).flatMap((x) => (x.isles ? [[x.on, x.isles] as const] : [])));
  const inner = new Set([...isles.values()].flat());
  const shapes = (flip: boolean, rear = false): Shape[] => {
    const turn = ({ a, b, round }: Part): Part => ({ a: [L - a[0], a[1]], b: [L - b[0], b[1]], ...(round ? { round: { c: [L - round.c[0], round.c[1]] as P2, r: round.r, sweep: -round.sweep } } : {}) });
    const see = (l: readonly Part[]): Part[] => (flip ? l.map(turn) : [...l]);
    const out: (Shape & { area: number })[] = [];
    segs.forEach((l, k) => {
      if (!l || inner.has(k)) return;
      const { kind, back: under } = kindOf(layers[k]!);
      const shown = bar ? kind : kind === 'side' ? (flip ? null : kind) : kind === 'outline' || kind === 'hole' ? kind : under === flip ? kind : null;
      if (!shown) return;
      const own = rings[k];
      const [x0, y0, x1, y1] = at0(own ?? l.map(loose));
      const face = bar && under !== rear && (kind === 'pocket' || kind === 'fold') ? 'under' : shown;
      out.push({ kind: face, area: (x1 - x0) * (y1 - y0), ...(own ? { rings: [see(own), ...(isles.get(k) ?? []).flatMap((i) => (rings[i] ? [see(rings[i])] : []))] } : { rings: l.map((s) => see([loose(s)])), open: true as const }) });
    });
    // 큰 자리 위에 작은 자리, 그 위에 뚫린 것
    const rank: Record<Kind, number> = { outline: 0, pocket: 1, hole: 2, fold: 3, under: 4, side: 5, edge: 6 };
    out.sort((a, b) => rank[a.kind] - rank[b.kind] || b.area - a.area);
    for (const { segs: l } of ask.edges ?? []) out.push({ kind: 'edge', area: 0, rings: l.map((s) => see([loose(mm(s, file))])), open: true });
    return out.map(({ area: _a, ...x }) => x);
  };

  const works = named(front, false);
  const face: Pick<Ask, 'size'> & { size: [number, number, number] } = { size: [...ask.size] as [number, number, number] };
  // 옆면의 것: 자리를 뺀 글이 같은 것끼리 한 이름
  const sides: Drawing['sides'] = [];
  const spot = (x: PlateBore | PlateSlot): Drawing['sides'][number]['at'] => {
    const l = rings[x.on[1]];
    if (!l) return [];
    const [x0, y0, x1, y1] = at0(l);
    const c: P2 = [(x0 + x1) / 2, (y0 + y1) / 2];
    if (x.side === 0) return [{ p: [x0, c[1]], out: [-1, 0] }];
    if (x.side === 1) return [{ p: [x1, c[1]], out: [1, 0] }];
    if (x.side === 2) return [{ p: [c[0], y1], out: [0, 1] }];
    if (x.side === 3) return [{ p: [c[0], y0], out: [0, -1] }];
    const [dx, dy] = [c[0] - L / 2, c[1] - W / 2];
    const far = Math.hypot(dx, dy) || 1;
    return [{ p: c, out: [dx / far, dy / far] }];
  };
  const gather = <X extends PlateBore | PlateSlot>(l: readonly X[], say: (l: readonly X[]) => Mixed): void => {
    const by = new Map<string, X[]>();
    for (const x of l) {
      const key = sameKey(x, n);
      const had = by.get(key);
      if (had) had.push(x);
      else by.set(key, [x]);
    }
    for (const own of by.values()) sides.push({ name: letter(next++), said: say(own), at: own.flatMap(spot) });
  };
  if (!bar) {
    const seats = along(n, per);
    gather(ask.bores ?? [], (l) => boreTexts(face, l, n, unit, seats)[0]!);
    gather(ask.slots ?? [], (l) => slotTexts(face, l, n, unit, seats)[0]!);
  }
  const views: View[] = [{ back: false, shapes: shapes(false), works }];
  if (bar) views.push({ back: true, shapes: shapes(false, true), works: [] });
  else if (back.size) views.push({ back: true, shapes: shapes(true), works: named(back, true) });

  const edges: Drawing['edges'] = [];
  const kinds = new Set((ask.edges ?? []).map((l) => l.layer));
  if (kinds.size > 1)
    for (const { layer, segs: l } of ask.edges!) {
      const own = l.map((s) => loose(mm(s, file)));
      const long = own.reduce((m, x) => (Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]) > Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) ? x : m), own[0]!);
      const p: P2 = [(long.a[0] + long.b[0]) / 2, (long.a[1] + long.b[1]) / 2];
      const [dx, dy] = [long.b[1] - long.a[1], long.a[0] - long.b[0]];
      const far = Math.hypot(dx, dy) || 1;
      // 바깥 윤곽은 반시계라 오른쪽이 바깥이다
      edges.push({ name: layer, p, out: [dx / far, dy / far] });
    }
  const outline = rings[layers.indexOf('OUTLINE')];
  const corners = outline && cornersOf(outline);
  return { size: [L, W], views, sides, edges, ...(corners && !bar ? { corners } : {}) };
}
/** 네모가 아닌 윤곽의 꼭짓점. 네모면 null */
export function cornersOf(outline: readonly Part[]): Corners | null {
  if (outline.length === 1 && outline[0]!.round) return { d: 2 * outline[0]!.round.r };
  if (outline.length === 4 && outline.every(({ a, b, round }) => !round && (Math.abs(a[0] - b[0]) < SAME || Math.abs(a[1] - b[1]) < SAME))) return null;
  if (outline.length > CORNERS) return { many: outline.length };
  const first = outline.reduce((m, p, i) => (p.a[0] + p.a[1] < outline[m]!.a[0] + outline[m]!.a[1] - SAME ? i : m), 0);
  return { at: [...outline.slice(first), ...outline.slice(0, first)].map(({ a, round }) => ({ p: a, ...(round ? { r: round.r, ...(round.sweep < 0 ? { in: true as const } : {}) } : {}) })) };
}

/** 그림에 쓰는 축척(모형 길이 ÷ 종이 길이). 작은 부품은 키운다 */
export const SCALES = [0.2, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300, 500, 1000];
/** 그림 둘레의 빈 데(mm): 전체 크기와 옆면의 이름이 든다 */
export const ROOM = { left: 16, right: 12, top: 9, bottom: 15 } as const;
/** 폭 w, 높이 h(mm)인 자리에 드는 가장 큰 그림의 축척 */
export function fitScale([L, W]: readonly [number, number], w: number, h: number): number {
  const need = Math.max(L / (w - ROOM.left - ROOM.right), W / (h - ROOM.top - ROOM.bottom));
  return SCALES.find((s) => s >= need - 1e-9) ?? Math.ceil(need / 1000) * 1000;
}

type Box = readonly [x0: number, y0: number, x1: number, y1: number];
/** 종이에서 이미 쓴 자리: 글(hard)은 겹치면 안 되고, 도형은 되도록 비킨다 */
export class Taken {
  private readonly cells = new Map<string, { b: Box; hard: boolean }[]>();
  private each([x0, y0, x1, y1]: Box, f: (key: string) => void): void {
    for (let i = Math.floor(x0 / 8); i <= Math.floor(x1 / 8); i++) for (let j = Math.floor(y0 / 8); j <= Math.floor(y1 / 8); j++) f(`${i},${j}`);
  }
  add(b: Box, hard: boolean): void {
    this.each(b, (key) => {
      const l = this.cells.get(key);
      if (l) l.push({ b, hard });
      else this.cells.set(key, [{ b, hard }]);
    });
  }
  /** 겹치는 도형의 수. 글과 겹치면 null */
  hits(b: Box): number | null {
    const seen = new Set<Box>();
    let bad = false;
    this.each(b, (key) => {
      for (const x of this.cells.get(key) ?? []) {
        if (x.b[0] >= b[2] || x.b[2] <= b[0] || x.b[1] >= b[3] || x.b[3] <= b[1]) continue;
        if (x.hard) bad = true;
        else seen.add(x.b);
      }
    });
    return bad ? null : seen.size;
  }
}
/** 이름의 글자 높이(mm)와 한 글자의 폭(높이의 배) */
const [TALL, GLYPH] = [2.7, 0.68];
const wideOf = (s: string, tall: number): number => s.length * GLYPH * tall;
const g = (v: number): string => String(+v.toFixed(2));
/** 도형의 자리와 반지름: 반원의 끝이 어긋나지 않게 더 잘게 */
const fine = (v: number): string => String(+v.toFixed(4));
const DIRS: readonly P2[] = [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [1, 0], [-1, 0], [0, 1]];

/** 보는 쪽 하나의 그림(종이의 mm). lost: 자리가 없어 그림에 적지 못한 이름의 수 */
export function viewSvg(d: Drawing, view: View, scale: number, n: Num): { svg: string; lost: number } {
  const [L, W] = [d.size[0] / scale, d.size[1] / scale];
  const [w, h] = [L + ROOM.left + ROOM.right, W + ROOM.top + ROOM.bottom];
  const [fx, fy] = view.flip ?? [false, false];
  const at = ([x, y]: P2): P2 => [ROOM.left + (fx ? L - x / scale : x / scale), ROOM.top + (fy ? y / scale : W - y / scale)];
  const xy = (p: P2): string => at(p).map(fine).join(' ');
  const path = (parts: readonly Part[], open: boolean): string => {
    if (parts.length === 1 && parts[0]!.round && Math.abs(parts[0]!.round.sweep) > 6.28) {
      const { c, r } = parts[0]!.round;
      const k = fine(r / scale);
      return `M${xy([c[0] - r, c[1]])}A${k} ${k} 0 1 0 ${xy([c[0] + r, c[1]])}A${k} ${k} 0 1 0 ${xy([c[0] - r, c[1]])}Z`;
    }
    // 호는 반시계(y가 위)면 그림에서 sweep 0. 한쪽만 뒤집은 도면에서는 거꾸로
    return `M${xy(parts[0]!.a)}${parts.map(({ b, round }) => (round ? `A${fine(round.r / scale)} ${fine(round.r / scale)} 0 ${Math.abs(round.sweep) > Math.PI ? 1 : 0} ${round.sweep > 0 === (fx === fy) ? 0 : 1} ${xy(b)}` : `L${xy(b)}`)).join('')}${open ? '' : 'Z'}`;
  };
  const STYLE: Record<Kind, string> = {
    outline: 'fill="#fff" stroke-width=".4"',
    pocket: 'fill="#ddd" fill-rule="evenodd" stroke-width=".18"',
    hole: 'fill="#fff" stroke-width=".3"',
    fold: 'fill="none" stroke-width=".2" stroke-dasharray="3 .8 .6 .8"',
    side: 'fill="none" stroke-width=".15" stroke-dasharray="1 .6"',
    under: 'fill="none" stroke-width=".15" stroke-dasharray="1 .6"',
    edge: 'fill="none" stroke-width=".9"',
  };
  const out: string[] = view.shapes.map((s) => `<path ${STYLE[s.kind]} d="${s.rings.map((l) => path(l, !!s.open)).join('')}"/>`);
  const taken = new Taken();
  const keep = (a: P2, b: P2): void => taken.add([Math.min(a[0], b[0]) - 0.15, Math.min(a[1], b[1]) - 0.15, Math.max(a[0], b[0]) + 0.15, Math.max(a[1], b[1]) + 0.15], false);
  const line = (a: P2, b: P2, more = ''): void => {
    out.push(`<path stroke-width=".13" fill="none"${more} d="M${a.map(g).join(' ')}L${b.map(g).join(' ')}"/>`);
    // 비스듬한 줄은 두른 네모가 커서 넣지 않는다
    if (Math.abs(a[0] - b[0]) < 0.01 || Math.abs(a[1] - b[1]) < 0.01) keep(a, b);
  };
  /** 글: 가운데의 자리 */
  const word = (s: string, [x, y]: P2, tall: number, turned = false): void => {
    const half = wideOf(s, tall) / 2;
    taken.add(turned ? [x - tall / 2, y - half, x + tall / 2, y + half] : [x - half, y - tall / 2, x + half, y + tall / 2], true);
    // 도형 위에 놓여도 읽히게 흰 테두리를 두른다
    out.push(`<text fill="#000" stroke="#fff" stroke-width=".7" paint-order="stroke" x="${g(x)}" y="${g(y + 0.35 * tall)}" font-size="${g(tall)}"${turned ? ` transform="rotate(-90 ${g(x)} ${g(y)})"` : ''}>${s}</text>`);
  };
  // 전체 크기: 아래와 왼쪽
  const [x0, y0] = [ROOM.left, ROOM.top + W];
  const arrow = ([x, y]: P2, [dx, dy]: P2): void => {
    out.push(`<path fill="#000" stroke="none" d="M${g(x)} ${g(y)}L${g(x - 1.8 * dx - 0.5 * dy)} ${g(y - 1.8 * dy - 0.5 * dx)}L${g(x - 1.8 * dx + 0.5 * dy)} ${g(y - 1.8 * dy + 0.5 * dx)}Z"/>`);
  };
  const [low, left] = [y0 + 11, x0 - 11];
  for (const x of [x0, x0 + L]) line([x, y0 + 1], [x, low + 1]);
  for (const y of [y0 - W, y0]) line([x0 - 1, y], [left - 1, y]);
  line([x0, low], [x0 + L, low]);
  line([left, y0 - W], [left, y0]);
  if (L > 5) for (const k of [1, -1] as const) arrow([k > 0 ? x0 + L : x0, low], [k, 0]);
  if (W > 5) for (const k of [1, -1] as const) arrow([left, k > 0 ? y0 : y0 - W], [0, k]);
  word(n(d.size[0]), [x0 + L / 2, low - 2.1], 3.2);
  word(n(d.size[1]), [left - 2.1, y0 - W / 2], 3.2, true);
  // 재는 데: 왼쪽 아래 모퉁이에서 오른쪽(X)과 위(Y). 각재의 면에서는 그 모퉁이가 오른쪽이나 위쪽에 있을 수 있다
  const [ox, oy] = at([0, 0]);
  const [sx, sy] = [fx ? -1 : 1, fy ? -1 : 1];
  line([ox, oy + 3.4 * sy], [ox + 6 * sx, oy + 3.4 * sy]);
  arrow([ox + 6 * sx, oy + 3.4 * sy], [sx, 0]);
  line([ox - 3.4 * sx, oy], [ox - 3.4 * sx, oy - 6 * sy]);
  arrow([ox - 3.4 * sx, oy - 6 * sy], [0, -sy]);
  word('X', [ox + 7.6 * sx, oy + 3.4 * sy], 2.7);
  word('Y', [ox - 5.4 * sx, oy - 3.6 * sy], 2.7);
  out.push(`<circle cx="${g(ox)}" cy="${g(oy)}" r=".8" fill="#000" stroke="none"/>`);
  const hold = (a: P2, b: P2): void => taken.add([Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], true);
  hold([ox - 0.8 * sx, oy + 2.9 * sy], [ox + 6.2 * sx, oy + 3.9 * sy]);
  hold([ox - 3.9 * sx, oy - 6.2 * sy], [ox - 2.9 * sx, oy + 0.8 * sy]);

  // 도형이 차지한 자리: 작은 것은 두른 네모, 큰 것은 둘레의 선만(4 mm씩 나눠)
  const area = ([a, b]: readonly [P2, P2]): Box => { const [p, q] = [at(a), at(b)]; return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; };
  for (const { kind, rings } of view.shapes)
    for (const l of kind === 'edge' ? [] : rings) {
      const [x, y, x1, y1] = at0(l);
      const b = area([[x, y], [x1, y1]]);
      if (b[2] - b[0] < 8 && b[3] - b[1] < 8) taken.add(b, false);
      else for (const x of l) {
        const long = (x.round ? x.round.r * Math.abs(x.round.sweep) : Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1])) / scale;
        const count = Math.max(1, Math.ceil(long / 4));
        const from = x.round ? Math.atan2(x.a[1] - x.round.c[1], x.a[0] - x.round.c[0]) : 0;
        const step = (k: number): P2 => at(x.round ? [x.round.c[0] + x.round.r * Math.cos(from + (x.round.sweep * k) / count), x.round.c[1] + x.round.r * Math.sin(from + (x.round.sweep * k) / count)] : [x.a[0] + ((x.b[0] - x.a[0]) * k) / count, x.a[1] + ((x.b[1] - x.a[1]) * k) / count]);
        for (let k = 0; k < count; k++) keep(step(k), step(k + 1));
      }
    }
  // 둥근 것의 가운데 표시와, 늘어선 줄
  const cross = (p: P2, r: number): void => {
    const k = r > 1.2 ? 0.5 : r + 0.5;
    const [x, y] = at(p);
    out.push(`<path stroke-width=".1" fill="none" d="M${g(x - k)} ${g(y)}h${g(2 * k)}M${g(x)} ${g(y - k)}v${g(2 * k)}"/>`);
  };
  /** 이름 하나: 가까운 데부터 글과 겹치지 않고 도형을 가장 적게 가리는 자리. 멀면 줄로 잇는다 */
  const mark = (s: string, tries: readonly (readonly [c: P2, from: P2 | null])[]): boolean => {
    const [hw, hh] = [wideOf(s, TALL) / 2 + 0.3, TALL / 2 + 0.1];
    let best: { c: P2; from: P2 | null; hits: number } | null = null;
    for (const [c, from] of tries) {
      const b: Box = [c[0] - hw, c[1] - hh, c[0] + hw, c[1] + hh];
      if (b[0] < 0 || b[1] < 0 || b[2] > w || b[3] > h) continue;
      const hits = taken.hits(b);
      if (hits === null || (best && hits >= best.hits)) continue;
      best = { c, from, hits };
      if (!hits) break;
    }
    if (!best) return false;
    if (best.from) {
      const [dx, dy] = [best.from[0] - best.c[0], best.from[1] - best.c[1]];
      const k = Math.min(Math.abs(hw / (dx || 1e-9)), Math.abs(hh / (dy || 1e-9)), 1);
      line([best.c[0] + dx * k, best.c[1] + dy * k], best.from);
    }
    word(s, best.c, TALL);
    return true;
  };
  const around = (s: string, p: P2, r: number): (readonly [P2, P2 | null])[] => {
    const [hw, hh] = [wideOf(s, TALL) / 2 + 0.3, TALL / 2 + 0.1];
    return [0.4, 2.5, 5, 8, 12, 17].flatMap((far) => DIRS.map(([dx, dy]): readonly [P2, P2 | null] => {
      const l = Math.hypot(dx, dy);
      const c: P2 = [p[0] + (dx / l) * (r + far) + dx * hw, p[1] + (dy / l) * (r + far) + dy * hh];
      return [c, far > 1 ? [p[0] + (dx / l) * r, p[1] + (dy / l) * r] : null];
    }));
  };
  /** 길쭉한 것: 길이 쪽의 몇 군데에서 직각으로 벗어난 데 */
  const aside = (s: string, spots: readonly P2[], p: P2, q: P2, half: number): (readonly [P2, P2 | null])[] => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const [nx, ny] = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
    const reach = Math.abs(nx) * (wideOf(s, TALL) / 2 + 0.3) + Math.abs(ny) * (TALL / 2 + 0.1) + half;
    return [0.4, 3, 6, 10, 15].flatMap((far) => spots.flatMap((c) => [1, -1].map((k): readonly [P2, P2 | null] => [[c[0] + nx * k * (reach + far), c[1] + ny * k * (reach + far)], far > 1 ? [c[0] + nx * k * half, c[1] + ny * k * half] : null])));
  };
  let lost = 0;
  const todo: { s: string; room: number; tries: () => (readonly [P2, P2 | null])[] }[] = [];
  for (const { seats } of view.works)
    for (const { name, seat, r = 0 } of seats) {
      const hw = wideOf(name, TALL) / 2 + 0.4;
      if (seat.at) {
        const [p, k] = [at(seat.at), r / scale];
        cross(seat.at, k);
        todo.push({ s: name, room: k, tries: () => [...(k > Math.hypot(hw, TALL / 2) + 0.6 ? [[[p[0], p[1] - TALL / 2 - 0.7], null] as [P2, null]] : []), ...around(name, p, k)] });
      } else if (seat.run) {
        const { axis, from, to, n: count } = seat.run;
        for (let i = 0; i < count; i++) { const t = i / (count - 1); cross([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t], r / scale); }
        line(at(from), at(to), ' stroke-dasharray="2 .5 .5 .5"');
        const ends = axis ? [to, from] : [from, to];
        todo.push({ s: name, room: r / scale, tries: () => ends.flatMap((p) => around(name, at(p), r / scale)) });
      } else if (seat.box || seat.ends) {
        const b = seat.box ? area(seat.box) : null;
        const [p, q]: [P2, P2] = seat.ends ? [at(seat.ends[0]), at(seat.ends[1])] : b![2] - b![0] >= b![3] - b![1] ? [[b![0], (b![1] + b![3]) / 2], [b![2], (b![1] + b![3]) / 2]] : [[(b![0] + b![2]) / 2, b![1]], [(b![0] + b![2]) / 2, b![3]]];
        const half = seat.ends ? seat.wide! / scale / 2 : Math.min(b![2] - b![0], b![3] - b![1]) / 2;
        const spots = [0.5, 0.3, 0.7, 0.12, 0.88].map((t): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
        const inside = b && b[2] - b[0] > 2 * hw && b[3] - b[1] > TALL + 0.8;
        todo.push({ s: name, room: half, tries: () => [...(inside ? spots.map((c) => [c, null] as const) : []), ...aside(name, spots, p, q, half)] });
      }
    }
  // 옆면의 것: 변의 바깥에
  const beside = (s: string, p: P2, [ox, oy]: P2) => (): (readonly [P2, P2 | null])[] => {
    const [hw, hh] = [wideOf(s, TALL) / 2 + 0.3, TALL / 2 + 0.1];
    const reach = Math.abs(ox) * hw + Math.abs(oy) * hh;
    return [1, 3, 5].flatMap((far) => [0, 3, -3, 6, -6, 9, -9].map((t): readonly [P2, P2 | null] => [[p[0] + ox * (far + reach) - oy * t, p[1] - oy * (far + reach) - ox * t], far > 1 || t ? p : null]));
  };
  if (!view.back)
    for (const { name, at: l } of d.sides) {
      let put = false;
      // 많이 늘어선 것은 첫째 것에만
      for (const { p, out: way } of l.length > 12 ? l.slice(0, 1) : l) if (mark(name, beside(name, at(p), way)())) put = true;
      if (l.length && !put) lost++;
    }
  if (!view.back) for (const { name, p, out: way } of d.edges) mark(name, beside(name, at(p), way)());
  // 넓은 자리가 있는 것부터
  for (const { s, tries } of todo.sort((a, b) => b.room - a.room)) if (!mark(s, tries())) lost++;
  // 꼭짓점의 번호(차례는 표에 적는 대로라 자리가 없으면 두지 않는다)
  if (!view.back && d.corners && 'at' in d.corners) for (const [i, { p }] of d.corners.at.entries()) mark(String(i + 1), around(String(i + 1), at(p), 0).slice(0, 16));
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g(w)} ${g(h)}" width="${g(w)}mm" height="${g(h)}mm" stroke="#000" stroke-linejoin="round" fill="none" font-family="system-ui, sans-serif" text-anchor="middle">${out.join('')}</svg>`, lost };
}
