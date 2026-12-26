/**
 * 두 판이 돌리고 뒤집어 포개지는가(순수 셈) — 목록에서 한 줄로 묶기(plates.ts), 두 판 견주기의 「그대로인 부품」(versus.ts), 부품 번호를 이어 가기(app/partnos.ts)가 같은 셈을 쓴다. 594차에 plates.ts와 versus.ts에서 옮김
 *
 * - 594차: 셋이 다른 말을 하면 「그대로인 부품」의 번호가 달라진다. 그래서 번호를 이을 때도 0.1 mm로 셈하고, 기억해 둔 것(partprint.ts)은 셈에 드는 값 그대로다
 */
import type { PlateBarWork } from '../app/protocol';
import type { P2 } from './dxf';
import type { V3 } from './remesh';

/** 견줄 자리 하나: 가운데에서의 자리와 아래 겉면에서의 높이. up: 어느 겉면 쪽을 보나(0 = 상관없음). weak: 거의 곧은 자리의 점이라 짝이 없어도 된다 */
export interface Mark {
  p: P2;
  z: number;
  kind: string;
  size: number;
  up: -1 | 0 | 1;
  weak: boolean;
}
/** 견주는 데 드는 것(plates.ts Plate의 일부) */
export interface Twin {
  size: V3;
  deep: number;
  spin: number;
  far: readonly [number, number];
  marks: readonly Mark[];
  mats: readonly [string, string, string];
  holes: number;
  cuts: { readonly length: number };
  /** 615차: 결이 짧은 쪽을 따라간다(크기를 바꾸며 긴 쪽이 바뀐 판). 꼴이 같아도 결이 다르면 다른 부품이다 */
  cross?: true;
}
const gap = (a: P2, b: P2): number => Math.hypot(a[0] - b[0], a[1] - b[1]);
const push = (m: Map<string, number[]>, k: string, i: number): void => {
  const l = m.get(k);
  if (l) l.push(i);
  else m.set(k, [i]);
};

/** 견줄 자리의 찾아보기: 가까운 칸만 본다 */
export class Spots {
  private readonly cells = new Map<string, Mark[]>();
  readonly strong: Mark[];
  /** 가운데에서 먼 차례 */
  constructor(
    readonly marks: readonly Mark[],
    private readonly tol: number,
  ) {
    this.strong = marks.filter((m) => !m.weak).sort((a, b) => Math.hypot(...b.p) - Math.hypot(...a.p));
    for (const m of marks) {
      const k = this.key(m.kind, Math.floor(m.p[0] / (8 * tol)), Math.floor(m.p[1] / (8 * tol)));
      const l = this.cells.get(k);
      if (l) l.push(m);
      else this.cells.set(k, [m]);
    }
  }
  private key(kind: string, x: number, y: number): string {
    return `${kind}|${x}|${y}`;
  }
  has(p: P2, z: number, kind: string, size: number, up: number): boolean {
    const { tol } = this;
    const c = 8 * tol;
    for (let x = Math.floor((p[0] - tol) / c); x <= Math.floor((p[0] + tol) / c); x++)
      for (let y = Math.floor((p[1] - tol) / c); y <= Math.floor((p[1] + tol) / c); y++)
        for (const m of this.cells.get(this.key(kind, x, y)) ?? []) if (m.up === up && Math.abs(m.z - z) <= tol && Math.abs(m.size - size) <= tol && gap(m.p, p) <= tol) return true;
    return false;
  }
}

/** 뒤집은 것의 자리: x를 뒤집고, 겉면이나 높이가 있는 것은 두께에서 뺀다 */
export const flipped = (m: Mark, T: number): Mark => ({ ...m, p: [-m.p[0], m.p[1]], z: m.up || !/^(OUTLINE|HOLES)/.test(m.kind) ? T - m.z : m.z, up: -m.up as Mark['up'] });
/** b를 (flip이면 뒤집은 다음) 어느 각만큼 돌려 a와 견줄 자리가 모두 맞는 각들. 가운데에 원 하나뿐인 것(둥근 상판)은 어느 각이든 같아 0만 낸다 */
export function* turnsOf(sa: Spots, sb: Spots, T: number, flip: boolean, tol: number): Generator<number> {
  const over = (m: Mark): Mark => (flip ? flipped(m, T) : m);
  const from = sb.strong[0];
  if (!from) return void (yield 0);
  const lead = over(from);
  const r = Math.hypot(...lead.p);
  const fits = (t: number): boolean => {
    const [c, s] = [Math.cos(t), Math.sin(t)];
    for (const x of sb.strong) {
      const m = over(x);
      if (!sa.has([m.p[0] * c - m.p[1] * s, m.p[0] * s + m.p[1] * c], m.z, m.kind, m.size, m.up)) return false;
    }
    for (const x of sa.strong) {
      const m = over({ ...x, p: [x.p[0] * c + x.p[1] * s, -x.p[0] * s + x.p[1] * c] });
      if (!sb.has(m.p, m.z, m.kind, m.size, m.up)) return false;
    }
    return true;
  };
  if (r <= 10 * tol) {
    if (fits(0)) yield 0;
    return;
  }
  for (const m of sa.strong) {
    const x = Math.hypot(...m.p);
    if (x < r - tol) break;
    if (x > r + tol || m.kind !== lead.kind || m.up !== lead.up || Math.abs(m.z - lead.z) > tol || Math.abs(m.size - lead.size) > tol) continue;
    const t = Math.atan2(m.p[1], m.p[0]) - Math.atan2(lead.p[1], lead.p[0]);
    if (fits(t)) yield t;
  }
}
/** 611차: b를 a에 포개는 법: 뒤집고(flipped) 나서 가운데를 두고 도는 각 */
export interface Over {
  flip: boolean;
  turn: number;
}
/** 두 판이 돌리거나 뒤집어 포개지나. 치수·부피는 미리 견줬다. 포개지지 않으면 null */
export function overPlate(a: Twin, b: Twin, sa: Spots, sb: Spots, tol: number): Over | null {
  if (a.mats[2] !== b.mats[2] || a.holes !== b.holes || a.cuts.length !== b.cuts.length) return null;
  for (const flip of [false, true]) {
    if (a.mats[0] !== b.mats[flip ? 1 : 0] || a.mats[1] !== b.mats[flip ? 0 : 1]) continue;
    const got = turnsOf(sa, sb, a.size[2], flip, tol).next();
    if (!got.done) return { flip, turn: got.value };
  }
  return null;
}

export const samePlate = (...x: Parameters<typeof overPlate>): boolean => !!overPlate(...x);

/** 돌리거나 뒤집어도 그대로인 값 */
export const still = (p: Twin): number[] => [...p.size, p.deep, p.spin, ...p.far];

/** 같은 부품 찾기: 돌려도 그대로인 일곱 값의 칸. same: 치수·자리의 차이(장면 단위) */
export class Alike {
  readonly reps: { p: Twin; spots: Spots }[] = [];
  private readonly cells = new Map<string, number[]>();
  private readonly c: number;
  constructor(readonly same: number) {
    this.c = 16 * same;
  }
  spots(marks: readonly Mark[]): Spots {
    return new Spots(marks, 1.5 * this.same);
  }
  private kind({ mats: [up, down, side], holes, cuts, cross }: Twin): string {
    return `${cross ? 'x' : ''}${up < down ? `${up}|${down}` : `${down}|${up}`}|${side}|${holes}|${cuts.length}|`;
  }
  /** 재질과 구멍·홈의 수, 돌려도 그대로인 값이 맞는 것들 */
  near(p: Twin): number[] {
    const { c, same } = this;
    const v = still(p);
    // 칸 끝에 걸친 값은 이웃 칸도 본다(칸이 허용치보다 넉넉해 대개 한 칸)
    let keys: string[] = [this.kind(p)];
    for (const x of v) keys = keys.flatMap((k) => [...new Set([Math.floor((x - same) / c), Math.floor((x + same) / c)])].map((i) => `${k}${i},`));
    return keys.flatMap((k) => this.cells.get(k) ?? []).filter((i) => still(this.reps[i]!.p).every((x, j) => Math.abs(x - v[j]!) <= same));
  }
  /** near 가운데 포개지는 것 */
  fits(i: number, p: Twin, spots: Spots): boolean {
    return !!this.over(i, p, spots);
  }
  over(i: number, p: Twin, spots: Spots): Over | null {
    return overPlate(this.reps[i]!.p, p, this.reps[i]!.spots, spots, 1.5 * this.same);
  }
  add(p: Twin, spots: Spots): number {
    const me = this.reps.push({ p, spots }) - 1;
    push(this.cells, this.kind(p) + still(p).map((x) => `${Math.floor(x / this.c)},`).join(''), me);
    return me;
  }
}
/** 거울로 본 자리 */
export const mirrored = (marks: readonly Mark[]): Mark[] => marks.map((m) => ({ ...m, p: [-m.p[0], m.p[1]] }));


// ───────────────────────── 두 목록에서 같은 것 ─────────────────────────

/** 각재의 가공에서 같은 것으로 볼 차이(mm) */
export const BAR_MM = 0.15;
/** 두 가공이 같은가: 수는 허용치 안에서, 그 밖은 그대로 */
export function twin(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= BAR_MM;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return a === b;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => twin((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}
/** a의 가공 가운데 b에 짝이 없는 것 */
function unmet(a: readonly PlateBarWork[], b: readonly PlateBarWork[]): PlateBarWork[] {
  const cells = new Map<string, number[]>();
  const cell = (w: PlateBarWork, by = 0): string => `${w.face}|${w.kind}|${Math.floor(w.at[0]) + by}`;
  b.forEach((w, i) => push(cells, cell(w), i));
  const met = new Set<number>();
  return a.filter((w) => {
    const i = [0, -1, 1].flatMap((by) => cells.get(cell(w, by)) ?? []).find((j) => !met.has(j) && twin(b[j], w));
    if (i !== undefined) met.add(i);
    return i === undefined;
  });
}
/** 가공마다 짝이 하나씩 있는가 */
const matched = (a: readonly PlateBarWork[], b: readonly PlateBarWork[]): boolean => a.length === b.length && !unmet(a, b).length;
/** 앞·뒤·옆의 재질이 차례를 빼고 같은가 */
const sameMats = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((m) => a.filter((x) => x === m).length === b.filter((x) => x === m).length);

/** 목록의 줄 하나. 찾는 쪽(from)의 각재는 두 읽기와 놓을 수 있는 자세를 모두 준다 */
export interface Reading {
  rep: Twin;
  bar?: boolean;
  /** 정사각 단면의 각재: 이웃한 면을 앞으로 삼아 읽은 것 */
  turn?: Twin;
  /** 여섯 면의 가공이 모두 같으면 같은 것으로 볼 네모난 각재면 그 가공(읽지 못한 데가 있거나 옆면의 재질을 가리는 것이면 없다) */
  works?: () => readonly PlateBarWork[];
  /** 상자째 돌려 놓을 수 있는 자세마다의 가공 */
  ways?: () => readonly (readonly PlateBarWork[])[];
}
/** from의 줄(a)마다 그것과 같은 to의 줄(b)들. d: 돌려도 그대로인 값이 얼마나 떨어졌나 */
export function* twinRows(from: readonly Reading[], to: readonly Reading[], same: number): Generator<void, { a: number; b: number; d: number }[]> {
  const kinds = new Alike(same);
  for (const [i, { rep }] of to.entries()) {
    kinds.add(rep, kinds.spots(rep.marks));
    if (i % 256 === 255) yield;
  }
  const out: { a: number; b: number; d: number }[] = [];
  for (const [a, { rep, bar, turn, works, ways }] of from.entries()) {
    if (a % 256 === 255) yield;
    const [spots, v] = [kinds.spots(rep.marks), still(rep)];
    const off = (i: number): number => still(kinds.reps[i]!.p).reduce((m, x, j) => Math.max(m, Math.abs(x - v[j]!)), 0);
    const near = kinds.near(rep);
    const seen = new Set(near.filter((i) => kinds.fits(i, rep, spots) && !to[i]!.bar === !bar));
    for (const b of seen) out.push({ a, b, d: off(b) });
    // 579차: 정사각 단면의 각재는 이웃한 면을 앞으로 삼아 읽은 것으로도
    if (bar && turn) {
      const over = kinds.spots(turn.marks);
      for (const b of kinds.near(turn)) {
        if (seen.has(b) || !to[b]!.bar || !kinds.fits(b, turn, over)) continue;
        seen.add(b);
        out.push({ a, b, d: 0 });
      }
    }
    // 여섯 면의 가공이 모두 같은 네모난 각재도 같은 것이다: 원으로 그린 구멍과 같은 크기의 다각형 구멍은 점만 다르다
    if (!works || !ways) continue;
    let all: ReturnType<typeof ways> | null = null;
    for (const b of near) {
      const other = to[b]!;
      if (seen.has(b) || !other.works || !sameMats(rep.mats, other.rep.mats)) continue;
      const l = other.works();
      if (l.some((w) => w.kind === 'shape')) continue;
      all ??= ways();
      if (all.some((x) => matched(x, l))) out.push({ a, b, d: off(b) });
    }
  }
  return out.sort((x, y) => x.d - y.d);
}

// ───────────────────────── 구멍과 홈만 다른 것 ─────────────────────────

/** 595차: 크기와 윤곽, 넓은 면의 재질이 같은 두 부품(a가 앞의 것)이 무엇만 다른가. add: 구멍이나 홈이 더해지기만 함, drill: 있던 것이 없어지거나 달라짐, edge: 옆면의 재질. 바탕이 다르면 null.
 * 두 판 견주기의 「다시 뚫을 부품」과 같은 뜻이다(versus.ts detail). 거기서는 이름과 놓인 자리까지 보고 짝을 짓고, 여기서는 두 부품만 본다 */
export function onlyWorks(a: Reading, b: Reading, same: number): 'add' | 'drill' | 'edge' | null {
  if (!a.bar !== !b.bar || a.rep.size.some((v, i) => Math.abs(v - b.rep.size[i]!) > same)) return null;
  const kind = (lost: number, more: number): 'add' | 'drill' | 'edge' => (lost ? 'drill' : more ? 'add' : 'edge');
  if (a.bar) {
    if (!a.works || !b.ways || !sameMats(a.rep.mats, b.rep.mats)) return null;
    const was = a.works();
    let best: [number, number] | null = null;
    for (const now of b.ways()) {
      const [lost, more] = [unmet(was, now), unmet(now, was)];
      // 끝을 다르게 자른 것은 다시 잘라야 한다
      if ([...lost, ...more].some((w) => w.kind === 'shape' || w.kind === 'tenon' || w.kind === 'miter')) continue;
      if (!best || lost.length < best[0] || (lost.length === best[0] && more.length < best[1])) best = [lost.length, more.length];
    }
    return best && kind(...best);
  }
  const tol = 1.5 * same;
  const T = b.rep.size[2];
  const [p, q] = [bareOf(a.rep, tol), bareOf(b.rep, tol)];
  // 가공의 수가 줄었거나, 수와 옆면 재질이 같은데 똑같은 부품이 아니면 없어진 것이 있다
  const lost = p.works.marks.length > q.works.marks.length || (p.works.marks.length === q.works.marks.length && p.edges === q.edges);
  const said = new Set<'add' | 'drill' | 'edge'>();
  for (const flip of [false, true]) {
    if (a.rep.mats[0] !== b.rep.mats[flip ? 1 : 0] || a.rep.mats[1] !== b.rep.mats[flip ? 0 : 1]) continue;
    for (const t of turnsOf(q.base, p.base, T, flip, tol)) {
      if (lost) return 'drill';
      const [c, s] = [Math.cos(t), Math.sin(t)];
      const gone = p.works.strong.some((x) => {
        const m = flip ? flipped(x, T) : x;
        return !q.works.has([m.p[0] * c - m.p[1] * s, m.p[0] * s + m.p[1] * c], m.z, m.kind, m.size, m.up);
      });
      said.add(gone ? 'drill' : q.works.marks.length > p.works.marks.length ? 'add' : 'edge');
    }
  }
  return (['edge', 'add', 'drill'] as const).find((x) => said.has(x)) ?? null;
}
/** 596차: onlyWorks의 답이 기껏해야 무엇인가. 바탕을 돌려 포개 보기 전에 구멍과 홈의 수, 윤곽의 가운데에서 떨어진 거리만 본다(돌리고 뒤집어도 그대로다). 같은 크기의 부품 삼백 종이 함께 바뀌면 짝이 구만 개인데, 거의 모두 여기서 drill로 갈려 뒤로 미룬다 */
export function hopeOf(a: Reading, b: Reading, same: number): 'add' | 'drill' | 'edge' {
  if (a.bar) {
    const [was, now] = [a.works?.().length ?? 0, (b.ways?.() ?? []).reduce((m, l) => Math.max(m, l.length), 0)];
    return was > now ? 'drill' : was === now ? 'edge' : 'add';
  }
  const tol = 1.5 * same;
  const [p, q] = [bareOf(a.rep, tol), bareOf(b.rep, tol)];
  const [was, now] = [p.works.marks.length, q.works.marks.length];
  if (was > now || (was === now && p.edges === q.edges)) return 'drill';
  const near = tol + 1e-6;
  return p.far.every((x) => q.far.some((y) => y.kind === x.kind && Math.abs(y.r - x.r) <= near && Math.abs(y.size - x.size) <= near)) ? (was === now ? 'edge' : 'add') : 'drill';
}
/** 바탕(윤곽과 비스듬한 옆면, 빈 데)과 가공으로 가른 것(윤곽의 점들의 가운데에서 잰 자리)과, 옆면의 재질. 부품마다 한 번만 셈한다 */
interface Bare {
  base: Spots;
  works: Spots;
  edges: string;
  /** 가공마다 갈래와 크기, 가운데에서 떨어진 거리 */
  far: { kind: string; size: number; r: number }[];
}
const bares = new WeakMap<Twin, Bare>();
function bareOf(rep: Twin, tol: number): Bare {
  let x = bares.get(rep);
  if (!x) {
    const rim = rep.marks.filter((m) => m.kind.startsWith('OUTLINE') && !m.weak);
    const c = rim.reduce((s, m): P2 => [s[0] + m.p[0] / rim.length, s[1] + m.p[1] / rim.length], [0, 0] as P2);
    const l = rep.marks.filter((m) => !m.kind.startsWith('mat') && !m.weak).map((m): Mark => ({ ...m, p: [m.p[0] - c[0], m.p[1] - c[1]] }));
    const base = (m: Mark): boolean => /^(OUTLINE|bevel|void)/.test(m.kind);
    const works = l.filter((m) => !base(m));
    x = { base: new Spots(l.filter(base), tol), works: new Spots(works, tol), far: works.map(({ kind, size, p }) => ({ kind, size, r: Math.hypot(...p) })), edges: `${rep.mats[2]}|${rep.marks.flatMap((m) => (m.kind.startsWith('mat') ? [m.kind] : [])).sort((p, q) => (p < q ? -1 : 1)).join()}` };
    bares.set(rep, x);
  }
  return x;
}
