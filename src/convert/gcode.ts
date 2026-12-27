/**
 * 624차: 깎는 길(route.ts) → 라우터 프로그램의 글(순수). 흔한 G코드만 쓴다: 곧은 줄(G0 · G1)과 원호(G2 · G3, I · J는 시작점에서 가운데까지). 구멍 사이클은 쓰지 않는다: 컨트롤러마다 뜻이 다르다
 *
 * - 자리는 고른 귀를 0으로, 원판의 긴 쪽을 고른 축에 놓은 것이다. Z는 윗면이나 받침판의 윗면이 0이다
 * - 옮길 때는 늘 안전 높이까지 든다. 맨 처음과 공구를 바꾼 다음의 첫 움직임은 Z다
 * - 수에는 늘 소수점을 적는다: 소수점이 없으면 0.001 mm로 읽는 컨트롤러가 있다. 원호는 120°까지로 나눠 적고, 끝자리로 줄이면 두 끝이 같아지는 원호는 뺀다(한 바퀴로 읽는다)
 * - 설명은 아스키로만 적는다. 한글과 겹친 괄호에서 멈추는 컨트롤러가 있다
 * - 컨트롤러마다 다른 것은 고르게 한다: 공구 바꾸기 · 설명의 꼴 · 앞뒤의 % · 원호 대신 짧은 줄
 * - 625차: 끝밀에 들어가는 각(RouteTool.ramp)을 넣으면, 걸음마다 길의 처음을 오가며 그 각으로 내려가 처음 자리로 돌아온 다음 돈다. 이미 깎은 깊이까지는 곧게 간다. 각이 없으면 전과 같이 곧게 내려간다
 * - 일의 양: 길의 토막 수 × 걸음의 수
 */
import type { P2 } from './dxf';
import { between, lengthOf, pointAt, reversed } from './offset';
import { gap, type Part } from './outline';
import { type RouteOp, type RouteTool, type RouteWhat, slice } from './route';

/** 원점의 귀: 사람이 보는 쪽에서 왼쪽 앞 · 오른쪽 앞 · 왼쪽 뒤 · 오른쪽 뒤 */
export const CORNERS = ['fl', 'fr', 'bl', 'br'] as const;
export type CornerKey = (typeof CORNERS)[number];
/** m6g43: T와 M6, G43 H · m6: T와 M6 · stop: M0에서 멈춤 · split: 공구마다 파일을 나눔 */
export const CHANGES = ['m6g43', 'm6', 'stop', 'split'] as const;
export const NOTES = ['paren', 'semi'] as const;
export interface GcodeStyle {
  unit: 'mm' | 'in';
  corner: CornerKey;
  /** 원판의 긴 쪽(결 방향)을 놓는 축 */
  axis: 'x' | 'y';
  zero: 'top' | 'table';
  /** 윗면에서의 안전 높이(mm) */
  safe: number;
  change: (typeof CHANGES)[number];
  note: (typeof NOTES)[number];
  percent: boolean;
  arcs: boolean;
}
export interface GcodeAsk {
  /** 원판의 길이와 폭, 잰 두께(mm) */
  board: readonly [length: number, width: number, thick: number];
  ops: readonly RouteOp[];
  tools: readonly RouteTool[];
  style: GcodeStyle;
  /** 머리에 적을 줄들과, 부품마다의 번호 */
  head: readonly string[];
  part: (seat: number) => string;
}
export interface GcodeTool {
  tool: number;
  /** 깎는 길이와 내려가는 길이(mm), 이송으로만 셈한 시간(분) */
  cut: number;
  down: number;
  minutes: number;
}
export interface Gcode {
  files: { tool: number | null; text: string }[];
  /** 공구의 가운데가 가는 자리(프로그램의 좌표, mm)와 가장 낮은 Z */
  box: [x0: number, y0: number, x1: number, y1: number];
  low: number;
  /** 625차: 들어가는 각을 넣었는데 오갈 자리가 짧아 곧게 내려간 수 */
  steep: number;
  tools: GcodeTool[];
}
/** 짧은 줄로 적을 때 원호에서 벗어나는 만큼(mm) */
const CHORD = 0.01;
/** 비스듬히 들어가려면 길이 적어도 이만큼은 있어야 한다(mm) */
const LEG = 1;
const WHAT: Readonly<Record<RouteWhat, string>> = { hole: 'HOLE', pocket: 'POCKET', inner: 'CUTOUT', outer: 'OUTLINE' };

/** 원판의 자리 → 프로그램의 자리 */
export function placer([L, W]: readonly number[], { corner, axis }: Pick<GcodeStyle, 'corner' | 'axis'>): (p: P2) => P2 {
  const [a, b] = axis === 'x' ? [L!, W!] : [W!, L!];
  const [ox, oy] = [corner === 'fr' || corner === 'br' ? a : 0, corner === 'bl' || corner === 'br' ? b : 0];
  // 긴 쪽을 Y에 놓으면 왼쪽으로 90° 돌린 것이다: 거울이 아니라 원호의 도는 쪽이 그대로다
  return ([x, y]) => (axis === 'x' ? [x - ox, y - oy] : [W! - y - ox, x - oy]);
}
/** 설명 글: 아스키만 */
export const plainText = (s: string): string => s.replace(/[()[\]{}%;]/g, ' ').replace(/[^ -~]/g, '?').replace(/ +/g, ' ').trim().slice(0, 72);

export function gcodeOf({ board, ops, tools, style, head, part }: GcodeAsk): Gcode {
  const [k, dec] = style.unit === 'in' ? [1 / 25.4, 4] : [1, 3];
  const T = board[2];
  const put = placer(board, style);
  const num = (mm: number): string => { const s = (mm * k).toFixed(dec).replace(/0+$/, '').replace(/\.$/, '.0'); return /^-0\.0*$/.test(s) ? '0.0' : s; };
  const high = (deep: number): number => (style.zero === 'top' ? 0 : T) - deep;
  const up = high(0 - style.safe);
  const note = (s: string): string[] => [style.note === 'semi' ? `; ${plainText(s)}` : `(${plainText(s)})`];
  const box: Gcode['box'] = [Infinity, Infinity, -Infinity, -Infinity];
  let low = up;
  const sums = new Map<number, GcodeTool>();
  let steep = 0;
  const said = (t: RouteTool): string => `T${t.no} ${t.kind === 'drill' ? 'DRILL' : 'END MILL'} D${num(t.d)} S${Math.round(t.rpm)}${t.ramp ? ` RAMP ${+t.ramp.toFixed(2)} DEG` : ''}`;

  const top = (own: readonly number[]): string[] => [
    ...(style.percent ? ['%'] : []),
    ...head.flatMap(note),
    ...note(`STOCK X${num(style.axis === 'x' ? board[0] : board[1])} Y${num(style.axis === 'x' ? board[1] : board[0])} THICKNESS ${num(T)} ${style.unit === 'in' ? 'INCH' : 'MM'}`),
    ...note(`ORIGIN ${{ fl: 'FRONT LEFT', fr: 'FRONT RIGHT', bl: 'BACK LEFT', br: 'BACK RIGHT' }[style.corner]} CORNER OF STOCK, Z0 = ${style.zero === 'top' ? 'TOP OF STOCK' : 'TOP OF TABLE'}`),
    ...own.flatMap((i) => note(said(tools[i]!))),
    ...note('RUN IN THE AIR FIRST'),
    `${style.unit === 'in' ? 'G20' : 'G21'}`, 'G90 G17 G40 G49 G80 G94', 'G54',
  ];
  const tail = (): string[] => [`G0 Z${num(up)}`, 'M5', 'M30', ...(style.percent ? ['%'] : [])];

  /** 공구 하나의 걸음들 */
  const run = (tool: number, own: readonly RouteOp[], first: boolean): string[] => {
    const t = tools[tool]!;
    const sum = sums.get(tool) ?? { tool, cut: 0, down: 0, minutes: 0 };
    sums.set(tool, sum);
    const out: string[] = [];
    const say = (s: string): void => { for (const l of note(s)) out.push(l); };
    const swap = style.change === 'm6' || style.change === 'm6g43';
    if (!first && style.change !== 'split') out.push('M5');
    say(style.change === 'stop' && !first ? `CHANGE TO ${said(t)}` : said(t));
    if (swap) out.push(`T${t.no} M6`);
    else if (style.change === 'stop' && !first) out.push('M0');
    out.push(`S${Math.round(t.rpm)} M3`, style.change === 'm6g43' ? `G43 H${t.no} G0 Z${num(up)}` : `G0 Z${num(up)}`);
    let [F, Z, at] = ['', up, '']; // 지금의 이송 · 높이 · 자리(적은 글)
    const xy = (p: P2): string => { const [x, y] = put(p); [box[0], box[1], box[2], box[3]] = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)]; return `X${num(x)} Y${num(y)}`; };
    const feed = (mm: number): string => { const s = `F${(mm * k).toFixed(1)}`; if (s === F) return ''; F = s; return ` ${s}`; };
    const down = (z: number): void => { if (num(z) === num(Z)) return; out.push(`G1 Z${num(z)}${feed(t.plunge)}`); sum.down += Math.abs(z - Z); sum.minutes += Math.abs(z - Z) / t.plunge; Z = z; low = Math.min(low, z); };
    const lift = (): void => { if (num(Z) !== num(up)) out.push(`G0 Z${num(up)}`); Z = up; };
    const go = (p: P2): void => { const s = xy(p); if (s !== at) out.push(`G0 ${s}`); at = s; };
    const cut = (p: Part): void => {
      const long = lengthOf(p);
      sum.cut += long;
      sum.minutes += long / t.feed;
      const { round } = p;
      const to = (q: P2, word: string, more = ''): void => { const s = xy(q); if (s === at) return; out.push(`${word} ${s}${more}${feed(t.feed)}`); at = s; };
      if (!round) return to(p.b, 'G1');
      const n = style.arcs ? Math.max(1, Math.ceil(Math.abs(round.sweep) / (2 * Math.PI / 3) - 1e-9)) : Math.max(1, Math.ceil(Math.abs(round.sweep) / (2 * Math.acos(Math.max(0, 1 - CHORD / round.r)))));
      const mid = put(round.c);
      for (let i = 1; i <= n; i++) {
        const q = i === n ? p.b : pointAt(p, i / n);
        if (!style.arcs) { to(q, 'G1'); continue; }
        const a = put(pointAt(p, (i - 1) / n));
        const b = put(q);
        // 가운데의 상자까지: 원호가 불룩한 쪽
        for (let j = 1; j < 8; j++) xy(pointAt(p, (i - 1 + j / 8) / n));
        // 짧은 원호는 끝자리 때문에 반지름이 어긋난다
        to(q, gap(a, b) < 0.02 ? 'G1' : round.sweep < 0 ? 'G2' : 'G3', gap(a, b) < 0.02 ? '' : ` I${num(mid[0] - a[0])} J${num(mid[1] - a[1])}`);
      }
    };
    /** 넣은 각의 기울기와, 그 각으로 내려갈 때의 이송: 아래로 가는 빠르기가 내려가는 이송을 넘지 않게 */
    const slant = t.kind === 'mill' && t.ramp ? Math.tan((t.ramp * Math.PI) / 180) : 0;
    const slow = slant ? Math.min(t.feed, t.plunge / Math.sin(Math.atan(slant))) : 0;
    const slide = (parts: readonly Part[], z1: number): void => {
      const [z0, all] = [Z, parts.reduce((n, p) => n + lengthOf(p), 0)];
      let gone = 0;
      for (const p of parts) {
        const long = lengthOf(p);
        const n = p.round ? Math.max(1, Math.ceil(Math.abs(p.round.sweep) / (2 * Math.acos(Math.max(0, 1 - CHORD / p.round.r))))) : 1;
        for (let i = 1; i <= n; i++) {
          const s = xy(i === n ? p.b : pointAt(p, i / n));
          Z = z0 + ((z1 - z0) * (gone + (long * i) / n)) / all;
          out.push(`G1 ${s} Z${num(Z)}${feed(slow)}`);
          at = s;
        }
        gone += long;
      }
      Z = z1;
      low = Math.min(low, z1);
      sum.cut += all;
      sum.minutes += all / slow;
    };
    /** 길의 s0에서 깊이 z까지. had: 거기에서 이미 깎은 깊이 */
    const enter = (path: readonly Part[], s0: number, s1: number, had: number, z: number): void => {
      if (!slant || z - had < 1e-6) return down(high(z));
      if (s1 - s0 < LEG) { steep++; return down(high(z)); }
      down(high(had));
      const trips = Math.ceil((z - had) / slant / 2 / (s1 - s0) - 1e-9);
      const way = slice(path, s0, s0 + (z - had) / slant / 2 / trips).filter((p) => lengthOf(p) > 1e-6);
      const back = reversed(way);
      for (let i = 1; i <= 2 * trips; i++) slide(i % 2 ? way : back, high(had + ((z - had) * i) / (2 * trips)));
    };
    let last = '';
    for (const op of own) {
      const name = `PART ${part(op.seat)} ${WHAT[op.what]}`;
      if (name !== last) say(name);
      last = name;
      lift();
      if (!op.path.length) { go(op.at); op.zs.forEach((z, i) => { if (i) lift(); down(high(z)); }); continue; }
      const both = !op.closed && op.path.length === 1;
      op.zs.forEach((z, i) => {
        const path = both && i % 2 ? reversed(op.path) : op.path;
        if (!i || (!op.closed && !both)) { lift(); go(path[0]!.a); }
        const { tabs } = op;
        const [had, whole] = [i ? op.zs[i - 1]! : 0, slant ? path.reduce((n, p) => n + lengthOf(p), 0) : 0];
        if (!tabs || z <= tabs.z + 1e-6) { enter(path, 0, whole, had, z); for (const p of path) cut(p); return; }
        if (slant) {
          const marks = [0, ...tabs.at.flat().filter((s) => s > 1e-6 && s < whole - 1e-6).sort((a, b) => a - b), whole];
          marks.slice(1).forEach((b, j) => {
            const a = marks[j]!;
            if (b - a < 1e-6) return;
            const on = tabs.at.some(([u, v]) => (a + b) / 2 > u && (a + b) / 2 < v);
            // 다리에서 나온 데는 다리의 높이까지, 앞 걸음이 더 깊었으면 거기까지 이미 깎였다
            if (on && j) down(high(tabs.z));
            else enter(path, a, b, on ? Math.min(had, tabs.z) : j ? Math.max(had, tabs.z) : had, on ? tabs.z : z);
            for (const p of slice(path, a, b)) if (lengthOf(p) > 1e-6) cut(p);
          });
          return;
        }
        // 다리: 구간에 들면 들고, 나오면 내려간다. 이웃의 다리가 시작점에 걸릴 수도 있다
        let from = 0;
        for (const p of path) {
          const long = lengthOf(p);
          const marks = tabs.at.flat().map((s) => (s - from) / long).filter((v) => v > 1e-6 && v < 1 - 1e-6);
          const l = [0, ...marks, 1];
          l.slice(1).forEach((b, j) => {
            const a = l[j]!;
            const s = from + ((a + b) / 2) * long;
            down(high(tabs.at.some(([u, v]) => s > u && s < v) ? tabs.z : z));
            cut(between(p, a, b));
          });
          from += long;
        }
      });
    }
    lift();
    return out;
  };

  /** 이어서 같은 공구를 쓰는 묶음 */
  const runs: { tool: number; ops: RouteOp[] }[] = [];
  for (const op of ops) { const last = runs.at(-1); if (last?.tool === op.tool) last.ops.push(op); else runs.push({ tool: op.tool, ops: [op] }); }
  const files = style.change === 'split'
    ? runs.map(({ tool, ops: own }) => ({ tool, text: [...top([tool]), ...run(tool, own, true), ...tail()].join('\r\n') + '\r\n' }))
    : runs.length ? [{ tool: null, text: [...top([...new Set(runs.map((r) => r.tool))]), ...runs.flatMap((r, i) => run(r.tool, r.ops, !i)), ...tail()].join('\r\n') + '\r\n' }] : [];
  return { files, box, low, steep, tools: [...sums.values()] };
}
