/**
 * 603차: 조립 설명서의 단계마다의 그림과 글감(순수 셈, DOM 없음). 차례는 convert/assemble.ts, 선과 가림은 convert/hide.ts의 것이고 화면과 종이는 stepview.ts다.
 *
 * - 그림 하나: 이미 붙인 것은 옅은 선, 이번에 붙일 것은 떼는 쪽으로 비켜 놓고 진한 선. 가려진 선은 그리지 않는다. 맞닿을 두 자리는 파선으로 잇는다(보이는 데만)
 * - 보는 쪽은 오른쪽 앞 위다. 붙일 것이 뒤나 왼쪽, 아래에서 오면 가려서 보이지 않으므로 그것이 보이는 쪽으로 돌아가 보고, 어디에서 본 것인지 적는다
 * - 번호는 붙일 것의 보이는 면 위에 놓는다. 자리가 없으면 비켜 놓고 줄을 긋는다(apartmarks.ts). 붙일 자리의 부품에도 옅은 번호를 붙인다
 * - 일의 양: 단계마다 그때까지 놓인 삼각형과 선의 수. 단계의 수를 곱하면 부품 수의 제곱에 비례한다
 */
import { alike, type Group, type Item, leavesOf, type Ties, type Way } from '../convert/assemble';
import { type Frame, type Shape, sightOf, tolOf } from '../convert/hide';
import type { V3 } from '../convert/remesh';
import { type Mark, placeMarks, spotsOf } from './apartmarks';

type P2 = readonly [number, number];
const dot = (a: ArrayLike<number>, b: ArrayLike<number>): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;

/** 가구의 오른쪽과 앞(위는 늘 모형의 위) */
export interface Stand {
  right: V3;
  front: V3;
}
/** 치수 도면(sizelay.ts planOf)과 같은 약속: 바로 놓으려고 돌리는 각(도)과 앞으로 볼 쪽 */
export function standOf(tilt: number, side: number): Stand {
  const t = (tilt * Math.PI) / 180;
  const [c, s] = [[Math.cos(t), Math.sin(t)], [-Math.sin(t), Math.cos(t)], [-Math.cos(t), -Math.sin(t)], [Math.sin(t), -Math.cos(t)]][((side % 4) + 4) % 4] as [number, number];
  return { right: [c, s, 0], front: [s, -c, 0] };
}
/** 보는 자리들: 앞에서 오른쪽으로 돈 각과 올려다본 각(도). 앞의 것부터 고른다 */
const VIEWS = [
  [35, 28, ''],
  [-35, 28, '왼쪽 앞에서 본 모양'],
  [145, 28, '오른쪽 뒤에서 본 모양'],
  [-145, 28, '왼쪽 뒤에서 본 모양'],
  [35, -28, '아래에서 본 모양'],
  [145, -28, '뒤쪽 아래에서 본 모양'],
] as const;
/** 오는 쪽이 이만큼은 보는 사람을 향해야 한다 */
const FACING = 0.12;
export function viewFor(at: Stand, ways: readonly V3[]): { frame: Frame; name: string } {
  let best = null as { frame: Frame; name: string; by: number } | null;
  for (const [yaw, pitch, name] of VIEWS) {
    const [y, p] = [(yaw * Math.PI) / 180, (pitch * Math.PI) / 180];
    const flat = at.front.map((v, c) => v * Math.cos(y) + at.right[c]! * Math.sin(y)) as V3;
    const X = at.right.map((v, c) => v * Math.cos(y) - at.front[c]! * Math.sin(y)) as V3;
    const N: V3 = [flat[0] * Math.cos(p), flat[1] * Math.cos(p), Math.sin(p)];
    const Y: V3 = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]];
    const by = ways.reduce((m, w) => Math.min(m, dot(w, N)), Infinity);
    if (by > FACING) return { frame: [X, Y, N], name };
    if (!best || by > best.by) best = { frame: [X, Y, N], name, by };
  }
  return best!;
}
/** 오는 쪽의 말 */
export function fromText(at: Stand, dir: V3): string {
  const [r, f, u] = [dot(dir, at.right), dot(dir, at.front), dir[2]];
  if (u > 0.9) return '위에서 붙임';
  if (u < -0.9) return '아래에서 붙임';
  if (f > 0.9) return '앞에서 붙임';
  if (f < -0.9) return '뒤에서 붙임';
  if (r > 0.9) return '오른쪽에서 붙임';
  if (r < -0.9) return '왼쪽에서 붙임';
  return '비스듬히 붙임';
}

/** 단계 하나를 부르는 것 */
export interface Leg {
  /** 「3」, 묶음의 것이면 「A-2」 */
  id: string;
  group: Group;
  /** group.steps의 몇째 */
  at: number;
  /** 어느 묶음의 것인가(몸통이면 빈 글)와, 그런 묶음이 몇 개인가 */
  pack: string;
  twins: number;
}
const letter = (n: number): string => (n < 26 ? '' : letter(Math.floor(n / 26) - 1)) + String.fromCharCode(65 + (n % 26));
/** 차례대로 늘어놓는다: 따로 맞출 묶음은 그것을 붙이는 단계 바로 앞에. 똑같은 묶음은 한 번만 */
export function legsOf(t: Ties, top: Group, kind: (i: number) => number): { legs: Leg[]; letters: Map<Group, string> } {
  const legs: Leg[] = [];
  const letters = new Map<Group, string>();
  const firsts: { g: Group; leg: Leg[] }[] = [];
  const pack = (g: Group): void => {
    const same = firsts.find((x) => alike(t, x.g, g, kind));
    if (same) {
      letters.set(g, letters.get(same.g)!);
      for (const l of same.leg) l.twins++;
      return;
    }
    const name = letter(firsts.length);
    letters.set(g, name);
    const mine: Leg[] = [];
    firsts.push({ g, leg: mine });
    walk(g, name, mine);
  };
  const walk = (g: Group, name: string, mine: Leg[]): void => {
    const add = (at: number): void => {
      const leg: Leg = { id: name ? `${name}-${mine.length + 1}` : `${mine.length + 1}`, group: g, at, pack: name, twins: 1 };
      mine.push(leg);
      legs.push(leg);
    };
    g.steps.forEach((l, at) => {
      for (const x of l) if (typeof x !== 'number') pack(x);
      // 처음에 놓는 것 하나는 첫 단계와 함께 적는다. 서로 물려 둘 이상이거나 그것뿐이면 저 혼자 한 단계다
      if (at || l.length > 1 || g.steps.length < 2) add(at);
    });
  };
  walk(top, '', []);
  return { legs, letters };
}
/** 그 단계에서 처음 놓는 것(바로 앞에 적지 않은 처음 것) */
export const startOf = ({ group: { steps }, at }: Leg): readonly Item[] => (at === 1 && steps[0]!.length === 1 ? steps[0]! : []);
export const placedAt = ({ group: { steps }, at }: Leg): number[] => leavesOf(steps.slice(0, at).flat());

export interface FigAsk {
  /** 부품과 철물마다의 모양(mm) */
  shapes: readonly Shape[];
  /** 이미 있는 것 */
  light: readonly number[];
  /** 붙일 것마다: 든 것과 비켜 놓을 만큼 */
  dark: readonly { own: readonly number[]; by: V3 }[];
  frame: Frame;
  /** 그림이 들 종이의 칸(mm) */
  room: P2;
  /** 번호: 어느 것에(그 가운데 가장 잘 보이는 데 하나), 진한 것인가 */
  words: readonly { own: readonly number[]; text: string; on: boolean }[];
  /** 맞닿을 자리: 제자리에서의 점과 비킨 만큼 */
  ties: readonly { p: V3; by: V3 }[];
}
export interface Fig {
  size: P2;
  light: number[];
  dark: number[];
  dash: number[];
  marks: (Mark & { text: string; on: boolean })[];
  /** 자리가 없거나 가려서 붙이지 못한 번호 */
  lost: string[];
}
/** 번호의 글자 크기(mm) */
export const WORD = 3.2;
const LOOKS = 12;
const ZERO: V3 = [0, 0, 0];

const shifted = (a: Float64Array, by: V3): Float64Array => (by.some(Boolean) ? a.map((v, k) => v + by[k % 3]!) : a);
function joined(l: readonly { s: Shape; by: V3 }[]): Pick<Shape, 'tris' | 'edges' | 'folds'> {
  const flat = (of: (x: Shape) => Float64Array): Float64Array => {
    const out = new Float64Array(l.reduce((n, x) => n + of(x.s).length, 0));
    let k = 0;
    for (const { s, by } of l) {
      out.set(shifted(of(s), by), k);
      k += of(s).length;
    }
    return out;
  };
  return { tris: flat((x) => x.tris), edges: flat((x) => x.edges), folds: { ends: flat((x) => x.folds.ends), third: l.flatMap(({ s, by }) => s.folds.third.map((t) => shifted(t, by))) } };
}

/** 단계 하나의 그림. 조금씩 나눠 돈다 */
export function* figOf({ shapes, light, dark, frame, room, words, ties }: FigAsk): Generator<void, Fig> {
  const offs = new Map<number, V3>(light.map((i) => [i, ZERO]));
  for (const { own, by } of dark) for (const i of own) offs.set(i, by);
  const of = (l: readonly number[]): { s: Shape; by: V3 }[] => l.map((i) => ({ s: shapes[i]!, by: offs.get(i)! }));
  const [a, b] = [joined(of(light)), joined(of(dark.flatMap((x) => [...x.own])))];
  yield;
  const tris = new Float64Array(a.tris.length + b.tris.length);
  tris.set(a.tris);
  tris.set(b.tris, a.tris.length);
  let [low, high] = [Infinity, -Infinity];
  for (const v of tris) {
    if (v < low) low = v;
    if (v > high) high = v;
  }
  const sight = yield* sightOf({ ...a, tris, round: [], tol: tolOf(high > low ? high - low : 0) }, frame);
  const seen = function* (x: typeof a): Generator<void, number[]> {
    return (yield* sight.own(x)).flatMap((l) => (l.hidden ? [] : [l.a[0], l.a[1], l.b[0], l.b[1]]));
  };
  const [L, D] = [yield* seen(a), yield* seen(b)];
  const lines = Float64Array.from(ties.flatMap(({ p, by }) => [...p, ...p.map((v, c) => v + by[c]!)]));
  const T = (yield* sight.of(lines)).flatMap((l) => (l.hidden ? [] : [l.a[0], l.a[1], l.b[0], l.b[1]]));
  // 종이의 칸에 맞춘다. 번호가 놓일 가장자리를 둔다
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const l of [L, D])
    for (let k = 0; k < l.length; k += 2) {
      x0 = Math.min(x0, l[k]!);
      x1 = Math.max(x1, l[k]!);
      y0 = Math.min(y0, l[k + 1]!);
      y1 = Math.max(y1, l[k + 1]!);
    }
  if (x1 < x0) return { size: [room[0], 10], light: [], dark: [], dash: [], marks: [], lost: words.map((w) => w.text) };
  const pad = 1.6 * WORD;
  const k = Math.min((room[0] - 2 * pad) / Math.max(1, x1 - x0), (room[1] - 2 * pad) / Math.max(1, y1 - y0));
  const size: P2 = [room[0], (y1 - y0) * k + 2 * pad];
  const left = (room[0] - (x1 - x0) * k) / 2;
  const at = (x: number, y: number): [number, number] => [left + (x - x0) * k, size[1] - pad - (y - y0) * k];
  const page = (l: readonly number[]): number[] => {
    const out: number[] = [];
    for (let i = 0; i < l.length; i += 2) {
      const [x, y] = at(l[i]!, l[i + 1]!);
      out.push(x, y);
    }
    return out;
  };
  const [X, Y, N] = frame;
  const wants = [];
  for (const w of words) {
    const spots = w.own.flatMap((i) => spotsOf(shifted(shapes[i]!.tris, offs.get(i) ?? ZERO))).map((s) => ({ ...s, by: s.area * dot(s.n, N) })).filter((s) => s.by > 0).sort((p, q) => q.by - p.by).slice(0, LOOKS);
    const open = spots.filter((s) => !sight.covered(s.p));
    wants.push({ text: w.text, at: open.map((s) => at(dot(s.p, X), dot(s.p, Y))), size: (w.on ? 1e12 : 0) + (open[0]?.by ?? 0) });
    yield;
  }
  const marks = placeMarks(wants, WORD, size[0], size[1]).map((m) => ({ ...m, text: words[m.of]!.text, on: words[m.of]!.on }));
  const put = new Set(marks.map((m) => m.of));
  return { size, light: page(L), dark: page(D), dash: page(T), marks, lost: words.flatMap((w, i) => (w.on && !put.has(i) ? [w.text] : [])) };
}

const g = (v: number): string => String(+v.toFixed(2));
/** 그림(mm). 좌표와 번호뿐이다(파일 글 없음) */
export function figSvg({ size: [w, tall], light, dark, dash, marks }: Fig): string {
  const path = (l: readonly number[], cls: string): string => {
    let d = '';
    for (let k = 0; k < l.length; k += 4) d += `M${g(l[k]!)} ${g(l[k + 1]!)}L${g(l[k + 2]!)} ${g(l[k + 3]!)}`;
    return d ? `<path class="${cls}" d="${d}"/>` : '';
  };
  const lead = marks.flatMap((m) => (m.lead ? [m.x, m.y, m.lead[0], m.lead[1]] : []));
  const box = marks.map((m) => `<g class="${m.on ? 'step-on' : 'step-off'}"><rect x="${g(m.x - m.w / 2)}" y="${g(m.y - m.h / 2)}" width="${g(m.w)}" height="${g(m.h)}" rx="${g(m.h / 2)}"/><text x="${g(m.x)}" y="${g(m.y + 0.36 * WORD)}" font-size="${WORD}">${m.text}</text></g>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${g(w)} ${g(tall)}" width="${g(w)}mm" height="${g(tall)}mm" fill="none" stroke-linecap="round" font-family="system-ui, sans-serif" text-anchor="middle">${path(light, 'step-light')}${path(dash, 'step-dash')}${path(dark, 'step-dark')}${path(lead, 'step-lead')}${box.join('')}</svg>`;
}
/** 비켜 놓을 만큼: 옆의 것을 다 벗어난 데서 조금 더 */
export const offOf = ({ dir, far }: Way, space: number): V3 => dir.map((v) => v * (far + space)) as V3;

/** 603차: 고친 차례를 적는 꼴. 부품의 번호와 묶음(단계들의 목록) */
export type Tree = (number | Tree)[][];
export const treeOf = (x: Group): Tree => x.steps.map((l) => l.map((y) => (typeof y === 'number' ? y : treeOf(y))));
/** 적은 것을 읽는다. of: 적은 번호 → 지금 부품. 모든 부품이 꼭 한 번씩이 아니면 null */
export function groupOf(tree: unknown, of: (i: number) => number, count: number): Group | null {
  const seen = new Set<number>();
  const read = (v: unknown): Group | null => {
    if (!Array.isArray(v) || !v.length) return null;
    const steps: Item[][] = [];
    for (const l of v as unknown[]) {
      if (!Array.isArray(l) || !l.length) return null;
      const own: Item[] = [];
      for (const x of l as unknown[]) {
        const y = typeof x === 'number' ? of(x) : read(x);
        if (y === null || (typeof y === 'number' && (!(y >= 0 && y < count) || seen.has(y)))) return null;
        if (typeof y === 'number') seen.add(y);
        own.push(y);
      }
      steps.push(own);
    }
    return { steps };
  };
  const out = read(tree);
  return out && seen.size === count ? out : null;
}
