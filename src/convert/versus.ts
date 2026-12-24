/**
 * 572차: 두 판의 부품 견주기 — 앞 판과 지금 판의 「판 부품」 목록에서 무엇을 다시 자르고, 무엇을 다시 뚫고, 무엇이 개수만 다르고, 무엇이 그대로인지 가린다(순수 셈). 앞 판을 고를 때만 받는 조각이다.
 * 부품을 가르고 크기·구멍·홈을 재는 것은 목록의 셈(plates.ts)을 그대로 쓴다. 번호도 저마다의 목록과 같다.
 *
 * - 1단계, 같은 것: 목록에서 한 줄로 묶는 규칙(돌리고 뒤집어 포개 윤곽·구멍·홈·재질이 0.1 mm 안에서 맞음)이 두 판 사이에서도 맞는 줄끼리. 놓인 자리와 이름은 보지 않는다.
 * - 2단계, 바뀐 것: 그러고도 개수가 남은 줄끼리만. 근거는 셋이다 — 이름이 같음, 놓인 자리가 같음(상자가 절반 넘게 겹침), 모양이 가까움(바뀐 것의 모임이 작음).
 *   서로에게 하나뿐인 가장 나은 짝만 짓는다. 이름과 자리가 서로 다른 것을 가리키거나 비기면 짓지 않고 까닭과 함께 따로 둔다. 정한 짝을 뺀 다음 되풀이하므로 남은 것이 하나로 좁혀지면 그때 짓는다.
 *   한 줄이 여럿으로 갈라진 것(다섯 개 가운데 둘은 길게, 셋은 짧게)은 갈래마다 그 줄이 하나뿐인 짝이고 개수가 모자라지 않을 때만 짓는다.
 *   모두 앞뒤를 바꿔도 같은 규칙이라, 두 판을 바꿔 넣으면 더함과 빠짐만 서로 바뀐다.
 * - 모양만으로는: 바탕(크기·두께·윤곽·재질)이 모두 같으면 짝이 될 수 있고, 바탕의 하나만 다른 것은 이름도 자리도 아니라고 말하지 않을 때만이다. 폭과 두께가 같은 판은 흔하다.
 * - 자리는 똑같은 부품의 절반이 제자리일 때만 쓴다(모형을 통째로 옮겼으면 쓰지 않는다).
 * - 580차: 크기나 윤곽이 바뀐 짝은 바뀐 변마다 구멍·홈이 어느 끝에서 잰 거리를 지켰는지 가린다(ends.ts)
 * - 셈의 양: 1단계는 목록과 같은 칸으로 찾는다. 2단계는 바뀐 줄 가운데 이름이나 두 치수가 같은 것끼리만 견주고, 한 번 견주는 것은 정수 몇 개의 비교다.
 */
import { isAppName } from '../app/filetext';
import type { PlateBarWork, PlateBit, PlateWork, PlateWorkDiff, VersusItem, VersusPart } from '../app/protocol';
import { barWorks, spun } from './bars';
import { type Bore, partAt } from './bores';
import { type Cone, cornersAt } from './carves';
import type { P2 } from './dxf';
import { classes, type Ended, ended, world } from './ends';
import { Grid, roundRing, touching } from './mates';
import { areaOf, dot, gap, type Part, reachOf, type Ring, roundOf } from './outline';
import { Alike, boreMarks, boreRows, coneMarks, edgesOf, flipped, type Mark, marksOf, middle, mirrored, type Plate, type PlateSheet, samePlate, settle, shapeRow, slotMarks, slotRows, Spots, still, trenchMarks, trenchShape, turnsOf, walk, weigh } from './plates';
import type { V3 } from './remesh';
import { agreed, laidOver, midOf, type Rim, rimRows } from './rims';
import { cornerOf, shapeOf, type Slot } from './slots';
import { veeLong, veeLoop, veeMid } from './vees';

/** 제자리로 볼 거리(mm) */
const STAY_MM = 1;
/** 놓인 상자가 이만큼 겹치면 같은 자리다(큰 쪽 부피의 몫) */
const LAP = 0.5;
/** 둥근 판의 도는 각을 찾을 때 대 볼 가공의 수 */
const LEADS = 4;
/** 짝이 없는 가공끼리의 거리를 재 볼 수(앞 판 × 지금 판) */
const CLOSE = 10_000;

/** 바뀐 것: 두께, 길이, 폭, 윤곽, 넓은 면의 재질, 옆면 재질, 구멍·홈의 종류와 크기, 구멍·홈의 자리 */
const [T, L, W, FORM, FACE, EDGE, WORK, SPOT] = [1, 2, 4, 8, 16, 32, 64, 128] as const;
const BASE = T | L | W | FORM | FACE;
const ones = (v: number): number => {
  let n = 0;
  for (let x = v; x; x &= x - 1) n++;
  return n;
};

/** 가공(구멍·홈) 하나. 자리는 윤곽의 가운데에서 잰다 */
interface Work {
  /** 갈래와 크기. 같은 규격이면 key가 같다 */
  said: PlateWork;
  sort: string;
  nums: number[];
  key: string;
  /** 가운데와 입구 */
  c: P2;
  at: P2;
  z: number;
  marks: Mark[];
  bore?: Bore;
  slot?: Slot;
}
/** 견줄 줄 하나 */
interface Line {
  side: 0 | 1;
  row: number;
  rep: Plate;
  /** 아직 짝이 없는 판의 수와, 제자리의 짝을 찾지 못한 판(줄의 차례). pool이 더 많으면 어느 것이 남은 것인지 모른다 */
  left: number;
  pool: number[];
}
/** 2단계에서만 쓰는 값: 정수로 바꿔 둔 치수·윤곽·재질·가공과, 이름 */
interface Key {
  t: number;
  l: number;
  w: number;
  out: number;
  form: number;
  sig: number;
  face: number;
  edge: number;
  /** 579차: 어느 면인지 가리지 않은 재질의 모임(각재가 낀 짝은 이것으로) */
  skin: number;
  work: number;
  geo: number;
  names: string[];
  bases: string[];
  works: Work[];
  /** 윤곽과 비스듬한 옆면·빈 데만 남긴 것(가운데는 윤곽의 것) */
  bare: Plate;
  /** 579차: 각재의 가공(정사각 단면은 이웃한 면을 앞으로 삼아 읽은 것도) */
  bars?: PlateBarWork[][];
}
interface Link {
  a: number;
  b: number;
  n: number;
  /** 짝을 지은 근거. null이면 똑같은 것 */
  by: { name: boolean; place: boolean } | null;
}

/** 앞 판의 것을 지금 판의 단위(k배)와 재질 번호로 */
function fitted(p: Plate, k: number, mat: (list: string) => string): Plate {
  const two = ([x, y]: P2): P2 => [x * k, y * k];
  const three = (v: V3): V3 => [v[0] * k, v[1] * k, v[2] * k];
  const part = ({ a, b, round }: Part): Part => ({ a: two(a), b: two(b), ...(round ? { round: { ...round, c: two(round.c), r: round.r * k } } : {}) });
  return {
    ...p,
    size: three(p.size),
    deep: p.deep * k,
    spin: p.spin * k,
    far: two(p.far),
    rings: p.rings.map((r) => ({ ...r, parts: r.parts.map(part) })),
    marks: p.marks.map((m) => ({ ...m, p: two(m.p), z: m.z * k, size: m.size * k, kind: m.kind.startsWith('mat') ? `mat${mat(m.kind.slice(3))}` : m.kind })),
    mats: p.mats.map(mat) as Plate['mats'],
    rims: p.rims.map((x) => ({ ...x, mat: Number(mat(String(x.mat))), from: x.from * k, to: x.to * k, ...(x.bands ? { bands: x.bands.map((v) => ({ from: v.from * k, to: v.to * k, z: v.z.map(two) })) } : {}) })),
    inner: p.inner.map(([m, l]) => [Number(mat(String(m))), l * k]),
    bores: p.bores.map((x) => ({ ...x, a: two(x.a), b: two(x.b), r: x.r * k, z: x.z * k, ...(x.tip ? { tip: { ...x.tip, deep: x.tip.deep * k } } : {}), ...(x.sink ? { sink: { ...x.sink, r: x.sink.r * k, deep: x.sink.deep * k } } : {}) })),
    slots: p.slots.map((x) => ({ ...x, a: two(x.a), b: two(x.b), a1: two(x.a1), b1: two(x.b1), lo: x.lo * k, hi: x.hi * k, ...(x.corners ? { corners: x.corners.map((v) => v * k) as Slot['corners'] & {} } : {}), ...(x.form ? { foot: x.foot! * k } : {}), ...(x.neck === undefined ? {} : { neck: x.neck * k }) })),
    cones: p.cones.map((x) => ({ ...x, c: two(x.c), r: x.r * k, r1: x.r1 * k, z0: x.z0 * k, z1: x.z1 * k })),
    trenches: p.trenches.map((x) => ({ ...x, a: two(x.a), b: two(x.b), wide: x.wide * k, foot: x.foot * k, deep: x.deep * k, ...(x.neck === undefined ? {} : { neck: x.neck * k }) })),
    cuts: p.cuts.map((x) => ({ ...x, z: x.z * k })),
    pose: { ...p.pose, o: three(p.pose.o), at: three(p.pose.at) },
    tol: p.tol * k,
    ...(p.turn ? { turn: fitted(p.turn, k, mat) } : {}),
  };
}
/** 579차: 정사각 단면의 각재는 어느 옆면을 앞으로 삼을지가 가공에 따라 갈리므로 두 읽기로 본다 */
const readings = (p: Plate): Plate[] => (p.bar && p.turn ? [p, { ...p.turn, bar: true }] : [p]);
/** 각재의 가공의 규격(면과 자리를 뺀 것)과, 같은 가공으로 볼 허용치 */
const specOf = ({ kind, d, depth, len, wide, thick, corner, through, round, shape, tip, sink, hole, from, angle }: PlateBarWork): PlateBarWork => ({
  face: 4, kind, at: [0, 0], ...Object.fromEntries(Object.entries({ d, depth, len, wide, thick, corner, through, round, shape, tip, sink, hole, from, angle }).filter(([, v]) => v !== undefined)),
});
const BAR_MM = 0.15;
/** 두 가공이 같은가: 수는 허용치 안에서, 그 밖은 그대로 */
function twin(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= BAR_MM;
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return a === b;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => twin((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

/** 앞·뒤·옆의 재질이 차례를 빼고 같은가 */
const sameMats = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((m) => a.filter((x) => x === m).length === b.filter((x) => x === m).length);
const outlineOf = (p: Plate): Ring => p.rings.find((r) => r.layer === 'OUTLINE')!;
const boxOf = (p: Plate): ReturnType<typeof reachOf> => reachOf([outlineOf(p)]);
/** 놓인 상자의 가운데 */
function centre(p: Plate, k: number): V3 {
  const [x0, y0, x1, y1] = boxOf(p);
  return world(p, (x0 + x1) / 2, (y0 + y1) / 2, p.size[2] / 2).map((v) => v * k) as V3;
}
/** 놓인 판을 감싸는 상자(작은 쪽 셋, 큰 쪽 셋) */
function placed(p: Plate, k: number): number[] {
  const [x0, y0, x1, y1] = boxOf(p);
  const out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [0, p.size[2]]) world(p, x, y, z).forEach((v, a) => ([out[a], out[a + 3]] = [Math.min(out[a]!, v * k), Math.max(out[a + 3]!, v * k)]));
  return out;
}
/** 놓인 판의 선(두 끝의 장면 좌표 여섯 수씩): 두 겉면의 윤곽과 구멍, 홈의 입구와 바닥, 옆면 구멍과 홈 */
function wires(p: Plate, k: number, out: number[]): void {
  const H = p.size[2];
  const put = (a: V3, b: V3): void => void out.push(a[0] * k, a[1] * k, a[2] * k, b[0] * k, b[1] * k, b[2] * k);
  const loop = (l: readonly V3[]): void => l.forEach((a, i) => put(a, l[(i + 1) % l.length]!));
  const holes = p.rings.length - p.cuts.length;
  p.rings.forEach((r, i) => {
    const cut = p.cuts[i - holes];
    if (cut?.own) return;
    const [lo, hi] = cut ? [cut.z, cut.up > 0 ? H : 0] : [0, H];
    const l = walk(r);
    for (const z of [lo, hi]) loop(l.map(([x, y]) => world(p, x, y, z)));
    r.parts.forEach(({ a, round }, n) => {
      if (!round && !r.parts[(n || r.parts.length) - 1]!.round) put(world(p, ...a, lo), world(p, ...a, hi));
    });
  });
  const wheel = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
  for (const { a, b, r, z, again, tip, sink } of p.bores) {
    const l = gap(a, b);
    if (again || !l) continue;
    const [ux, uy] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    /** 입구에서 d만큼 들어간 데의 원 */
    const ring = (d: number, R: number): V3[] => wheel.map((t) => world(p, a[0] + ux * d - uy * R * Math.cos(t), a[1] + uy * d + ux * R * Math.cos(t), z + R * Math.sin(t)));
    const end = ring(l, r);
    for (const c of [...(sink ? [ring(0, sink.r), ring(sink.deep, r)] : [ring(0, r)]), end]) loop(c);
    if (tip) for (const i of [0, 4, 8, 12]) put(end[i]!, world(p, a[0] + ux * tip.deep, a[1] + uy * tip.deep, z));
  }
  // 573차: 넓은 면의 원뿔과, 단면이 네모가 아닌 홈의 입구·바닥
  for (const { c, r, r1, z0, z1 } of p.cones) {
    const ring = (R: number, z: number): V3[] => wheel.map((t) => world(p, c[0] + R * Math.cos(t), c[1] + R * Math.sin(t), z));
    const [from, to] = [ring(r, z0), ring(r1, z1)];
    loop(from);
    if (r1) loop(to);
    for (const i of [0, 4, 8, 12]) put(from[i]!, to[i]!);
  }
  const drawn = (lines: readonly (readonly V3[])[]): void => {
    for (const l of lines) loop(l);
    lines.forEach((l, i) => i && l.forEach((v, j) => put(lines[i - 1]![j]!, v)));
  };
  for (const x of p.trenches) {
    const at = (deep: number, across: number): V3[] => (x.ends ? veeLoop(x, across) : cornersAt(x, across)).map(([a, b]) => world(p, a, b, x.up > 0 ? H - deep : deep));
    drawn([at(0, x.wide), ...(x.neck === undefined ? [] : [at(x.neck, x.wide), at(x.neck, x.foot)]), at(x.deep, x.foot)]);
  }
  for (const { a, b, b1, a1, lo, hi, form, foot = 0, neck } of p.slots) {
    if (form) {
      const deep = gap(a, a1);
      const on = (o: P2, e: P2, d: number): P2 => [o[0] + ((e[0] - o[0]) * d) / deep, o[1] + ((e[1] - o[1]) * d) / deep];
      const at = (d: number, across: number): V3[] => ([[a, a1, -1], [b, b1, -1], [b, b1, 1], [a, a1, 1]] as const).map(([o, e, s]) => world(p, ...on(o, e, d), (lo + hi) / 2 + (s * across) / 2));
      drawn([at(0, hi - lo), ...(neck === undefined ? [] : [at(neck, hi - lo), at(neck, foot)]), at(deep, foot)]);
      continue;
    }
    const l = [a, b, b1, a1];
    for (const z of [lo, hi]) loop(l.map(([x, y]) => world(p, x, y, z)));
    for (const c of l) put(world(p, ...c, lo), world(p, ...c, hi));
  }
}

/** 판의 가공들 */
function worksOf(p: Plate, mm: number, c0: P2, all: P2): Work[] {
  const out: Work[] = [];
  const rel = (q: P2): P2 => [q[0] - c0[0], q[1] - c0[1]];
  const near = (l: readonly Mark[]): Mark[] => l.map((m) => ({ ...m, p: rel(m.p) }));
  const n = (v: number): number => Number((v * mm).toFixed(3));
  const holes = p.rings.length - p.cuts.length;
  const deepOf = (z: number, up: number): number => (up > 0 ? p.size[2] - z : z);
  const tipOf = (x: Cone): PlateWork['tip'] => ({ depth: n(deepOf(x.z1, x.up)), angle: Math.round(x.angle) });
  p.rings.forEach((r, i) => {
    if (r.layer === 'OUTLINE') return;
    const cut = p.cuts[i - holes];
    // 573차: V홈 등의 바닥은 그 홈으로 적는다. 끝이 뾰족한 구멍은 뾰족한 끝까지 함께
    if (cut?.own) return;
    const cone = cut?.cone === undefined ? undefined : p.cones[cut.cone]!;
    const deep = cut ? (cut.up > 0 ? p.size[2] - cut.z : cut.z) : 0;
    const kind = cut ? 'pocket' : 'hole';
    const more: Partial<PlateWork> = cut ? { depth: n(deep), ...(cut.up < 0 ? { back: true } : {}), ...(cone ? { tip: tipOf(cone) } : {}) } : {};
    const c = rel(middle(r));
    const base = { key: '', c, at: c, z: cut?.z ?? 0, marks: near([...marksOf([r], cut?.z ?? 0, cut?.up ?? 0, 0.05 / mm, 0.2 / mm), ...(cone ? coneMarks(cone) : [])]) };
    const x = roundRing(r, mm, p.tol);
    if (x) return void out.push({ ...base, said: { kind, d: n(2 * x.r), ...(x.half ? { len: n(2 * (x.r + x.half)) } : {}), ...more }, sort: `${kind}${x.half ? '~' : cone ? '^' : 'o'}`, nums: [x.r, x.r + x.half, deep, ...(cone ? [deepOf(cone.z1, cone.up)] : [])] });
    const [x0, y0, x1, y1] = reachOf(settle([r], 1));
    const strong = base.marks.filter((m) => !m.weak);
    const l = walk(r);
    const odd = strong.length !== 4 || strong.some((m) => m.kind.endsWith(' arc')) || Math.abs(areaOf(l)) < 0.99 * (x1 - x0) * (y1 - y0);
    out.push({ ...base, said: { kind, len: n(x1 - x0), wide: n(y1 - y0), ...(odd ? { odd: true } : {}), ...more }, sort: `${kind}${odd ? '?' : '#'}`, nums: [(x1 - x0) / 2, (y1 - y0) / 2, deep, ...(odd ? [roundOf(l) / 8, Math.sqrt(Math.abs(areaOf(l))) / 2] : [])] });
  });
  // 573차: 넓은 면의 접시 자리와 곧은 데가 없는 원뿔, V홈·주먹장 홈·T홈
  const drills = new Set(p.cuts.flatMap((x) => x.cone ?? []));
  p.cones.forEach((x, i) => {
    if (drills.has(i)) return;
    const [from, deep] = [deepOf(x.z0, x.up), deepOf(x.z1, x.up)];
    const c = rel(x.c);
    const back = x.up < 0 ? { back: true as const } : {};
    const said: PlateWork = x.r1 ? { kind: 'sink', d: n(2 * x.r), hole: n(2 * x.r1), depth: n(deep), ...(n(from) ? { from: n(from) } : {}), angle: Math.round(x.angle), ...back } : { kind: 'pocket', d: n(2 * x.r), depth: 0, tip: tipOf(x), ...back };
    out.push({ said, sort: x.r1 ? 'sink' : 'pocket^', nums: [x.r, x.r1, from, deep], key: '', c, at: c, z: x.z0, marks: near(coneMarks(x)) });
  });
  for (const x of p.trenches) {
    const long = veeLong(x);
    const c = rel(veeMid(x));
    const shape = trenchShape(x, p.size[2], mm);
    out.push({ said: { kind: 'groove', len: n(long), wide: n(x.wide), depth: n(x.deep), shape, ...(x.up < 0 ? { back: true } : {}) }, sort: `${x.form}${shape.round ? `o${shape.round}` : ''}${shape.met ? `+${shape.met}` : ''}`, nums: [long / 2, x.wide / 2, x.deep, x.foot / 2, x.neck ?? 0], key: '', c, at: c, z: x.up > 0 ? p.size[2] : 0, marks: near(trenchMarks(x, p.size[2])) });
  }
  for (const x of p.bores) {
    if (x.again) continue;
    // 뚫린 구멍은 어느 쪽에서 보아도 같다
    const ends: P2 = [(x.a[0] + x.b[0]) / 2, (x.a[1] + x.b[1]) / 2];
    const c = rel(x.through ? ends : x.a);
    const marks = near(boreMarks(x)).map((m) => (x.through && m.kind === 'bore end' ? { ...m, kind: 'bore' } : m));
    const deep = gap(x.a, x.b);
    out.push({ said: { kind: 'bore', d: n(2 * x.r), depth: n(deep), ...(x.through ? { through: true } : {}), ...(x.tip ? { tip: { depth: n(x.tip.deep), angle: Math.round(x.tip.angle) } } : {}), ...(x.sink ? { sink: { d: n(2 * x.sink.r), angle: Math.round(x.sink.angle) } } : {}) }, sort: `bore${x.through ? '=' : ''}${x.tip ? '^' : ''}${x.sink ? 'v' : ''}`, nums: [x.r, deep, ...(x.tip ? [x.tip.deep] : []), ...(x.sink ? [x.sink.r, x.sink.deep] : [])], key: '', c, at: c, z: x.z, marks, bore: x });
  }
  for (const x of p.slots) {
    const [long, wide, deep] = [gap(x.a, x.b), x.hi - x.lo, gap(x.b, x.b1)];
    const [shape, corner] = [shapeOf(x), cornerOf(x)];
    const mid = (q: P2, r: P2): P2 => [(q[0] + r[0]) / 2, (q[1] + r[1]) / 2];
    out.push({ said: { kind: 'slot', len: n(long), wide: n(wide), depth: n(deep), ...(x.through ? { through: true } : {}), ...(x.round ? { round: x.round } : {}), ...(corner ? { corner: { ...corner, r: n(corner.r) } } : {}), ...(shape ? { shape: shapeRow(shape, wide, deep, mm) } : {}) }, sort: `slot${x.round ?? x.form ?? (corner ? `r${corner.some ?? 4}` : '')}${x.through ? '=' : ''}`, nums: [long / 2, wide / 2, deep, ...(corner ? [corner.r] : []), ...(shape ? [shape.foot / 2, shape.neck ?? 0] : [])], key: '', c: rel(mid(x.a, x.b1)), at: rel(mid(x.a, x.b)), z: (x.lo + x.hi) / 2, marks: near(slotMarks(x)), slot: x });
  }
  // 크기를 모르는 것: 면마다의 점(판의 가운데에서 잰 자리)
  for (const m of p.marks) {
    const kind = m.kind === 'vee' ? 'slant' : m.kind === 'side' ? 'dark' : null;
    const c = rel([m.p[0] + all[0], m.p[1] + all[1]]);
    if (kind) out.push({ said: { kind }, sort: kind, nums: [], key: '', c, at: c, z: m.z, marks: [{ ...m, p: c }] });
  }
  return out;
}

/** SketchUp이 붙이는 번호(「선반#1」은 「선반」을 따로 만든 것)를 뗀 이름. 이름이라 할 것이 없으면 '' */
function baseName(name: string): string {
  const s = name.replace(/#\d+$/, '').trim();
  return isAppName(name) || /^(group|component|그룹|구성 ?요소|컴포넌트|グループ|コンポーネント|gruppe|komponente|组|组件|群组|groupe|composant|grupo|componente)$/i.test(s) ? '' : s;
}

/** 근거를 정수 하나로: 자리, 이름(2 = 그대로, 1 = 번호를 떼면), 바뀐 것 */
const code = (place: boolean, name: number, s: number): number => (place ? 4096 : 0) | (name << 8) | s;
const placeOf = (x: number): number => x >> 12;
const nameLevel = (x: number): number => (x >> 8) & 3;
/** x가 y보다 분명히 나은 짝인가: 자리와 이름이 못하지 않고 하나는 낫다(모양이 더 먼 것은 둘 다 나을 때만). 둘이 같으면 바뀐 것이 그 일부일 때 */
export function better(x: number, y: number): boolean {
  const [p, n] = [placeOf(x) - placeOf(y), Math.sign(nameLevel(x) - nameLevel(y))];
  if (p * n < 0 || p + n < 0) return false;
  const [a, b] = [x & 255, y & 255];
  const s = a === b ? 0 : !(a & ~b) ? 1 : !(b & ~a) ? -1 : 0;
  return p + n > 0 ? s >= 0 || (p > 0 && n > 0) : s > 0;
}
const clash = (x: number, y: number): boolean => (placeOf(x) - placeOf(y)) * (nameLevel(x) - nameLevel(y)) < 0;

export interface VersusSide {
  sheet: PlateSheet;
  /** 장면 단위 하나의 mm */
  mm: number;
}

/** 두 목록의 줄마다 무엇이 바뀌었나. 앞 판의 선은 지금 장면의 단위로 */
export function versus(was: VersusSide, now: VersusSide): { items: VersusItem[]; moved: boolean } {
  const { mm } = now;
  const k = was.mm / mm;
  const same = Math.max(now.sheet.same, was.sheet.same * k);
  const tol = 1.5 * same;
  // 재질 번호는 파일마다 다르므로 이름으로 잇는다
  const names = [...now.sheet.paints];
  const id = new Map(names.map((s, i) => [s, i]));
  const to = was.sheet.paints.map((s) => {
    let i = id.get(s);
    if (i === undefined) id.set(s, (i = names.push(s) - 1));
    return i;
  });
  const mat = (l: string): string => (l ? l.split(',').map((x) => to[Number(x)]!).sort((x, y) => x - y).join() : l);
  const sheets = [was.sheet, now.sheet] as const;
  const scale = [k, 1] as const;
  const line = (side: 0 | 1) => (rep: Plate, row: number): Line => ({ side, row, rep, left: sheets[side].pieces[row]!.length, pool: sheets[side].pieces[row]!.map((_, i) => i) });
  const all: Line[] = [...was.sheet.reps.map((p) => fitted(p, k, mat)).map(line(0)), ...now.sheet.reps.map(line(1))];
  const first = was.sheet.reps.length;
  const pieceOf = ({ side, row }: Line, i: number): Plate => sheets[side].pieces[row]![i]!;

  // ── 1단계: 같은 것
  const kinds = new Alike(same);
  for (const { rep } of all.slice(first)) kinds.add(rep, kinds.spots(rep.marks));
  const alike: { a: number; b: number; d: number }[] = [];
  for (let a = 0; a < first; a++) {
    const { rep } = all[a]!;
    const [spots, v] = [kinds.spots(rep.marks), still(rep)];
    const off = (i: number): number => still(kinds.reps[i]!.p).reduce((m, x, j) => Math.max(m, Math.abs(x - v[j]!)), 0);
    const seen = new Set(kinds.near(rep).filter((i) => kinds.fits(i, rep, spots) && !all[first + i]!.rep.bar === !rep.bar));
    for (const i of seen) alike.push({ a, b: first + i, d: off(i) });
    // 579차: 정사각 단면의 각재는 이웃한 면을 앞으로 삼아 읽은 것으로도
    for (const p of readings(rep).slice(1)) {
      const over = kinds.spots(p.marks);
      for (const i of kinds.near(p)) {
        if (seen.has(i) || !all[first + i]!.rep.bar || !kinds.fits(i, p, over)) continue;
        seen.add(i);
        alike.push({ a, b: first + i, d: 0 });
      }
    }
    // 여섯 면의 가공이 모두 같은 네모난 각재도 같은 것이다: 원으로 그린 구멍과 같은 크기의 다각형 구멍은 점만 다르다
    const plain = ({ bar, side, cavity, marks }: Plate): boolean => !!bar && !side && !cavity && !marks.some((m) => m.kind.startsWith('mat'));
    if (!plain(rep)) continue;
    const mine = readings(rep).map((p) => barWorks(p, mm));
    for (const i of kinds.near(rep)) {
      const other = all[first + i]!.rep;
      if (seen.has(i) || !plain(other) || !sameMats(rep.mats, other.mats)) continue;
      const works = barWorks(other, mm);
      if (works.length !== mine[0]!.length || works.some((w) => w.kind === 'shape')) continue;
      const { lost, more } = turned(rep, other, mine, works);
      if (!lost.length && !more.length) alike.push({ a, b: first + i, d: off(i) });
    }
  }
  const links: Link[] = [];
  const join = (a: number, b: number, by: Link['by']): void => {
    const n = Math.min(all[a]!.left, all[b]!.left);
    if (!n) return;
    links.push({ a, b, n, by });
    all[a]!.left -= n;
    all[b]!.left -= n;
  };
  for (const { a, b } of alike.sort((x, y) => x.d - y.d)) join(a, b, null);
  /** 똑같은 것의 수와, 그 가운데 제자리인 것 */
  let [exact, stay] = [0, 0];
  const reach = STAY_MM / mm;
  for (const { a, b, n } of links) {
    const [A, B] = [all[a]!, all[b]!];
    const cells = new Map<string, { i: number; c: V3 }[]>();
    const cell = (c: V3, by = [0, 0, 0]): string => c.map((v, i) => Math.floor(v / (2 * reach)) + by[i]!).join();
    for (const i of B.pool) {
      const c = centre(pieceOf(B, i), 1);
      const l = cells.get(cell(c));
      if (l) l.push({ i, c });
      else cells.set(cell(c), [{ i, c }]);
    }
    const gone = [new Set<number>(), new Set<number>()] as const;
    for (const i of A.pool) {
      if (gone[0].size === n) break;
      const c = centre(pieceOf(A, i), k);
      find: for (const x of [0, -1, 1])
        for (const y of [0, -1, 1])
          for (const z of [0, -1, 1])
            for (const o of cells.get(cell(c, [x, y, z])) ?? [])
              if (!gone[1].has(o.i) && Math.hypot(c[0] - o.c[0], c[1] - o.c[1], c[2] - o.c[2]) <= reach) {
                gone[0].add(i);
                gone[1].add(o.i);
                break find;
              }
    }
    exact += n;
    stay += gone[0].size;
    A.pool = A.pool.filter((i) => !gone[0].has(i));
    B.pool = B.pool.filter((i) => !gone[1].has(i));
  }
  /** 자리를 근거로 쓸 수 있나, 자리가 다르다는 것도 말이 되나 */
  const usable = 2 * stay >= exact;
  const sure = usable && exact > 0;

  // ── 2단계: 바뀐 것
  const some = all.flatMap((x, i) => (x.left ? [i] : []));
  const keys = new Map<number, Key>();
  const changed = some.some((i) => i < first) && some.some((i) => i >= first);
  if (changed) keysOf(some);

  function keysOf(list: readonly number[]): void {
    const size = [0, 1, 2].map((a) => classes(list.map((i) => all[i]!.rep.size[a]!), same));
    const [outs, forms, geos] = [new Alike(same), new Alike(same), new Alike(same)];
    const place = (x: Alike, p: Plate): number => {
      const spots = x.spots(p.marks);
      return x.near(p).find((i) => x.fits(i, p, spots)) ?? x.add(p, spots);
    };
    /** 정사각 단면의 각재: 두 읽기 가운데 하나라도 앞에서 본 것과 맞으면 그것 */
    const spread = (x: Alike, p: Plate): number => {
      const ways = readings(p).map((q): Plate => ({ ...q, mats, marks: q.marks.filter((m) => !m.kind.startsWith('mat')) }));
      for (const q of ways) {
        const spots = x.spots(q.marks);
        const i = x.near(q).find((k) => x.fits(k, q, spots));
        if (i !== undefined) return i;
      }
      return place(x, ways[0]!);
    };
    const words = new Map<string, number>();
    const word = (s: string): number => {
      let i = words.get(s);
      if (i === undefined) words.set(s, (i = words.size));
      return i;
    };
    /** 차례를 보지 않는 모음 */
    const set = (l: readonly string[]): string => l.map((s) => word(`one ${s}`)).sort((a, b) => a - b).join();
    const mats: Plate['mats'] = ['', '', ''];
    const made = list.map((i) => {
      const { rep } = all[i]!;
      const ring = [outlineOf(rep)];
      const { c, spin } = weigh(ring);
      const whole = weigh(rep.rings.slice(0, rep.rings.length - rep.cuts.length)).c;
      const shift = (m: Mark): Mark => ({ ...m, p: [m.p[0] + whole[0] - c[0], m.p[1] + whole[1] - c[1]] });
      const edge = marksOf(ring, 0, 0, 0.05 / mm, 0.2 / mm).map((m): Mark => ({ ...m, p: [m.p[0] - c[0], m.p[1] - c[1]] }));
      const none = { ...rep, deep: 0, spin, far: [0, 0] as [number, number], mats, holes: 0, cuts: [] };
      const bars = rep.bar ? readings(rep).map((p) => barWorks(p, mm)) : undefined;
      return { i, rep, bars, c, edge, out: { ...none, size: [rep.size[0], rep.size[1], 0] as V3, marks: edge }, bare: { ...none, marks: [...edge, ...rep.marks.filter((m) => m.kind === 'bevel' || m.kind === 'void').map(shift)] }, works: rep.bar ? [] : worksOf(rep, mm, c, whole) };
    });
    // 579차: 각재의 가공은 면과 자리를 뺀 규격으로(어느 면을 앞으로 삼았는지에 따라 달라지지 않는다)
    const sizes: number[] = [];
    const specs = new Map(made.flatMap(({ bars }) => (bars?.[0] ?? []).map((w): [PlateBarWork, PlateBarWork] => [w, specOf(w)])));
    JSON.stringify([...specs.values()], (_, v: unknown) => (typeof v === 'number' ? (sizes.push(v), v) : v));
    const rung = classes(sizes, BAR_MM);
    const kindAt = (w: PlateBarWork): string => JSON.stringify(specs.get(w), (_, v: unknown) => (typeof v === 'number' ? rung(v) : v));
    const step = classes(made.flatMap((x) => x.works.flatMap((w) => w.nums)), tol);
    for (const { i, rep, bars, edge, out, bare, works } of made) {
      const count = new Map<string, number>();
      for (const w of works) {
        w.key = `${w.sort}|${w.nums.map(step).join()}`;
        count.set(w.key, (count.get(w.key) ?? 0) + 1);
      }
      const { side, row, pool } = all[i]!;
      const { names, who } = sheets[side].list.rows[row]!;
      const called = [...new Set(pool.map((n) => names[who?.[n] ?? 0]!))].filter(baseName);
      const strong = edge.filter((m) => !m.weak);
      const odd = bars && bars[0]!.some((w) => w.kind === 'shape');
      const flat = rep.marks.filter((m) => !m.kind.startsWith('mat'));
      keys.set(i, {
        ...(bars ? { bars } : {}),
        l: size[0]!(rep.size[0]),
        w: size[1]!(rep.size[1]),
        t: size[2]!(rep.size[2]),
        // 579차: 각재는 위아래 면의 따냄도 윤곽에 드러나므로 가공으로 견주고, 네모가 아닌 윤곽만 윤곽으로 본다
        out: bars && !odd ? -1 : place(outs, out),
        form: bars && !odd ? -1 : place(forms, bare),
        sig: word(bars && !odd ? 'bar' : `form ${strong.filter((m) => m.kind === 'OUTLINE').length}/${strong.length} ${rep.slope} ${rep.cavity}`),
        face: word(`face ${set([rep.mats[0], rep.mats[1]])}`),
        skin: word(`skin ${set([...new Set(rep.mats.flatMap((m) => m.split(/[,/]/)))])}`),
        edge: word(`edge ${rep.mats[2]}|${set(rep.marks.filter((m) => m.kind.startsWith('mat')).map((m) => m.kind))}`),
        work: word(bars ? `bar ${set(bars[0]!.map(kindAt))}` : `work ${set([...count].map(([s, n]) => `${s}×${n}`))}`),
        geo: bars ? spread(geos, rep) : place(geos, { ...rep, mats, marks: flat }),
        names: called,
        bases: [...new Set(called.map(baseName))],
        works,
        bare,
      });
    }
  }
  /** 바뀐 것의 모임 */
  const diff = (x: Key, y: Key): number => {
    const flat = x.l === y.l && x.w === y.w;
    const stick = !!(x.bars ?? y.bars);
    const form = !flat ? x.sig !== y.sig : x.t === y.t ? x.form !== y.form : x.out !== y.out || x.sig !== y.sig;
    const s = (x.t !== y.t ? T : 0) | (x.l !== y.l ? L : 0) | (x.w !== y.w ? W : 0) | (form ? FORM : 0) | ((stick ? x.skin !== y.skin : x.face !== y.face) ? FACE : 0) | (!stick && x.edge !== y.edge ? EDGE : 0) | (x.work !== y.work ? WORK : 0);
    return s | (s & (T | L | W | FORM | WORK) || x.geo === y.geo ? 0 : SPOT);
  };
  // 놓인 자리: 남은 판끼리만
  const laps = new Map<string, [number, number][]>();
  if (changed && usable) {
    const own = some.flatMap((i) => all[i]!.pool.map((n): [number, number] => [i, n]));
    const box = new Float64Array(6 * own.length);
    own.forEach(([i, n], at) => box.set(placed(pieceOf(all[i]!, n), scale[all[i]!.side]), 6 * at));
    const side = (i: number, a: number): number => box[6 * i + a + 3]! - box[6 * i + a]!;
    const bulk = (i: number): number => side(i, 0) * side(i, 1) * side(i, 2);
    touching(box, (i, j) => {
      const [x, y] = [own[i]!, own[j]!];
      if (x[0] < first === y[0] < first) return;
      const both = [0, 1, 2].reduce((v, a) => v * Math.max(0, Math.min(box[6 * i + a + 3]!, box[6 * j + a + 3]!) - Math.max(box[6 * i + a]!, box[6 * j + a]!)), 1);
      if (both < LAP * Math.max(bulk(i), bulk(j))) return;
      const [a, b] = x[0] < first ? [x, y] : [y, x];
      const l = laps.get(`${a[0]},${b[0]}`);
      if (l) l.push([a[1], b[1]]);
      else laps.set(`${a[0]},${b[0]}`, [[a[1], b[1]]]);
    });
  }
  /** 짝이 될 수 있는 것을 찾는 칸: 이름, 두 치수, 자리 */
  const slots = new Map<string, number[]>();
  const partners = new Map<number, Set<number>>();
  const asks = (i: number): string[] => {
    const { l, w, t, bases } = keys.get(i)!;
    return [...bases.map((s) => `n${s}`), `a${t},${l}`, `b${t},${w}`, `c${l},${w}`];
  };
  if (changed) {
    for (const i of some)
      for (const s of asks(i)) {
        const at = `${i < first ? 0 : 1}${s}`;
        const l = slots.get(at);
        if (l) l.push(i);
        else slots.set(at, [i]);
      }
    for (const at of laps.keys()) {
      const [a, b] = at.split(',').map(Number) as [number, number];
      for (const [x, y] of [[a, b], [b, a]] as const) {
        const l = partners.get(x);
        if (l) l.add(y);
        else partners.set(x, new Set([y]));
      }
    }
  }
  /** 두 줄이 짝이 될 만한 근거. 없으면 -1 */
  const weighed = (i: number, j: number): number => {
    const [a, b] = i < first ? [i, j] : [j, i];
    const [x, y] = [keys.get(a)!, keys.get(b)!];
    const lap = laps.get(`${a},${b}`);
    const place = !!lap && 2 * lap.length >= Math.min(all[a]!.left, all[b]!.left);
    const name = x.names.some((s) => y.names.includes(s)) ? 2 : x.bases.some((s) => y.bases.includes(s)) ? 1 : 0;
    const s = diff(x, y);
    if (name) return code(place, name, s);
    const base = ones(s & BASE);
    /** 두 이름이 서로 다른 것이라고 말한다 */
    const other = x.bases.length > 0 && y.bases.length > 0;
    if (place) return other && base > 1 ? -1 : code(true, 0, s);
    return base === 0 ? (other && sure ? -1 : code(false, 0, s)) : base === 1 && !other && !sure ? code(false, 0, s) : -1;
  };
  /** 근거마다 그런 줄들 */
  const rivals = (i: number): Map<number, number[]> => {
    const out = new Map<number, number[]>();
    const seen = new Set<number>();
    const see = (j: number): void => {
      if (seen.has(j) || !all[j]!.left) return;
      seen.add(j);
      const x = weighed(i, j);
      if (x < 0) return;
      const l = out.get(x);
      if (l) l.push(j);
      else out.set(x, [j]);
    };
    for (const j of partners.get(i) ?? []) see(j);
    for (const s of asks(i)) for (const j of slots.get(`${i < first ? 1 : 0}${s}`) ?? []) see(j);
    return out;
  };
  /** 가장 나은 하나, 아니면 다른 것에 지지 않는 것들 */
  interface Choice {
    win: number;
    code: number;
    ties: number[];
    clash: boolean;
  }
  const choose = (i: number): Choice => {
    const by = rivals(i);
    const l = [...by.keys()];
    const top = l.filter((x) => !l.some((y) => better(y, x)));
    const one = top.length === 1 && by.get(top[0]!)!.length === 1 && l.every((y) => y === top[0] || better(top[0]!, y));
    return { win: one ? by.get(top[0]!)![0]! : -1, code: top[0] ?? 0, ties: one ? [] : (top.length ? top : l).flatMap((x) => by.get(x)!), clash: top.some((x) => top.some((y) => clash(x, y))) };
  };
  const picks = new Map<number, Choice>();
  const fresh = new Set(changed ? some : []);
  while (fresh.size) {
    for (const i of fresh) {
      const p = choose(i);
      // 남은 개수보다 많으면 갈라진 것일 수 없다(자리만 차지하므로 놓는다)
      picks.set(i, p.ties.length > all[i]!.left ? { ...p, ties: [] } : p);
    }
    fresh.clear();
    const got: [number, number, number][] = [];
    for (const [i, { win, code: x, ties }] of picks) {
      if (win >= 0) {
        if (i < first && picks.get(win)?.win === i) got.push([i, win, x]);
      } else if (ties.length > 1 && ties.every((j) => picks.get(j)?.win === i) && ties.reduce((n, j) => n + all[j]!.left, 0) <= all[i]!.left)
        for (const j of ties) got.push(i < first ? [i, j, picks.get(j)!.code] : [j, i, picks.get(j)!.code]);
    }
    // 이 짝으로 달라질 수 있는 줄: 두 줄과, 두 줄을 짝으로 볼 수 있던 것
    for (const [a, b] of got)
      for (const i of [a, b]) {
        fresh.add(i);
        for (const l of rivals(i).values()) for (const j of l) fresh.add(j);
      }
    for (const [a, b, x] of got) join(a, b, { name: nameLevel(x) > 0, place: placeOf(x) > 0 });
    for (const i of fresh)
      if (!all[i]!.left) {
        fresh.delete(i);
        picks.delete(i);
      }
  }

  // ── 짝을 정하지 못한 것: 서로를 짝으로 볼 수 있는 줄끼리 한 묶음
  const up = new Map<number, number>();
  const root = (i: number): number => {
    let r = i;
    while (up.get(r) !== r) r = up.get(r)!;
    for (let x = i; x !== r; ) {
      const y = up.get(x)!;
      up.set(x, r);
      x = y;
    }
    return r;
  };
  const crossed = new Set<number>();
  if (changed)
    for (const i of some) {
      if (!all[i]!.left) continue;
      const { win, ties, clash: odd } = choose(i);
      for (const j of win >= 0 ? [win] : ties) {
        for (const x of [i, j]) if (!up.has(x)) up.set(x, x);
        const [p, q] = [root(i), root(j)];
        if (p !== q) up.set(Math.max(p, q), Math.min(p, q));
      }
      if (odd) crossed.add(i);
    }

  // ── 줄로
  /** 줄에서 이 일에 든 판을 고른다: 남은 것이 꼭 그 수면 그것들, 자리가 겹친 것이 그 수면 그것들, 아니면 어느 것인지 모른다 */
  const take = (x: Line, n: number, lap: readonly number[] = []): { own: number[]; maybe: boolean } => {
    const seen = new Set(x.pool);
    const sure = [...new Set(lap)].filter((i) => seen.has(i)).slice(0, n);
    const own = x.pool.length === n ? x.pool : sure.length === n ? sure : null;
    if (!own) return { own: x.pool, maybe: true };
    const gone = new Set(own);
    x.pool = x.pool.filter((i) => !gone.has(i));
    return { own, maybe: false };
  };
  const wired = (x: Line, own: readonly number[], out: number[]): void => {
    for (const i of own) wires(pieceOf(x, i), k, out);
  };
  type Lit = Pick<VersusPart, 'nodes' | 'bits' | 'maybe'>;
  /** 지금 판의 부품 가운데 이 일에 든 것만(줄의 모두면 적지 않는다) */
  const lit = (x: Line, { own, maybe }: ReturnType<typeof take>): Lit => {
    const { nodes, bits = [], count } = sheets[1].list.rows[x.row]!;
    if (own.length === count) return {};
    const some: PlateBit[] = own.flatMap((i) => (i < nodes.length ? [] : [bits[i - nodes.length]!]));
    return { nodes: own.flatMap((i) => (i < nodes.length ? [nodes[i]!] : [])), ...(some.length ? { bits: some } : {}), ...(maybe ? { maybe: true } : {}) };
  };
  const items: VersusItem[] = [];
  /** 줄마다 지은 짝 */
  const tied = new Map<number, Link[]>();
  for (const x of links) for (const i of [x.a, x.b]) tied.set(i, [...(tied.get(i) ?? []), x]);
  /** 짝이 있는 줄에 남은 개수: 똑같은 것이 있으면 개수만 다른 것이고, 바뀐 짝이 하나면 그 짝의 개수가 다른 것이다 */
  const spare = (i: number): Link | null => {
    if (!all[i]!.left || up.has(i)) return null;
    const mine = tied.get(i) ?? [];
    return mine.find((x) => !x.by) ?? (mine.length === 1 ? mine[0]! : null);
  };
  const extra = new Map<Link, [number, number]>();
  if (links.length)
    for (const i of some) {
      const x = spare(i);
      if (!x) continue;
      const e = extra.get(x) ?? [0, 0];
      e[i < first ? 0 : 1] = all[i]!.left;
      extra.set(x, e);
      all[i]!.left = 0;
    }
  for (const x of links.filter((y) => y.by)) {
    const [a, b] = [all[x.a]!, all[x.b]!];
    const lap = laps.get(`${x.a},${x.b}`) ?? [];
    const [m, n] = extra.get(x) ?? [0, 0];
    const old = take(a, x.n + m, m ? [] : lap.map((y) => y[0]));
    const out: number[] = [];
    wired(a, old.own, out);
    const { name, place } = x.by!;
    const mine = take(b, x.n + n, n ? [] : lap.map((y) => y[1]));
    const d = detail(a.rep, b.rep, keys.get(x.a)!, keys.get(x.b)!, mine.own.some((i) => pieceOf(b, i) === b.rep) ? b.rep : pieceOf(b, mine.own[0]!));
    items.push({
      ...d,
      ...(d.diff!.mats ? { mats: a.rep.bar || b.rep.bar ? [skins(a.rep, 0, 1, 2), skins(b.rep, 0, 1, 2)] : [skins(a.rep, 0, 1), skins(b.rep, 0, 1)] } : {}),
      ...(d.diff!.edges ? { edges: [skins(a.rep, 2), skins(b.rep, 2)] } : {}),
      was: [{ row: a.row, n: x.n + m, ...(old.maybe ? { maybe: true } : {}) }],
      now: [{ row: b.row, n: x.n + n, ...lit(b, mine) }],
      by: [...(name ? (['name'] as const) : []), ...(place ? (['place'] as const) : [])],
      lines: Float64Array.from(out),
    });
  }
  for (const x of links.filter((y) => !y.by)) {
    const [a, b] = [all[x.a]!, all[x.b]!];
    const e = extra.get(x);
    const item: VersusItem = { what: e ? 'count' : 'same', was: [{ row: a.row, n: x.n + (e?.[0] ?? 0) }], now: [{ row: b.row, n: x.n + (e?.[1] ?? 0) }] };
    if (e?.[0]) {
      const old = take(a, e[0]);
      const out: number[] = [];
      wired(a, old.own, out);
      item.lines = Float64Array.from(out);
      if (old.maybe) item.was[0]!.maybe = true;
    }
    if (e?.[1]) Object.assign(item.now[0]!, lit(b, take(b, e[1])));
    items.push(item);
  }
  const packs = new Map<number, number[]>();
  for (const i of some) {
    if (!all[i]!.left) continue;
    const at = up.has(i) ? root(i) : -1 - i;
    const l = packs.get(at);
    if (l) l.push(i);
    else packs.set(at, [i]);
  }
  for (const [at, l] of packs) {
    const out: number[] = [];
    const parts: [VersusPart[], VersusPart[]] = [[], []];
    for (const i of l) {
      const x = all[i]!;
      const got = take(x, x.left);
      if (x.side) parts[1].push({ row: x.row, n: x.left, ...lit(x, got) });
      else {
        parts[0].push({ row: x.row, n: x.left, ...(got.maybe ? { maybe: true } : {}) });
        wired(x, got.own, out);
      }
    }
    const head = keys.get(l[0]!);
    const blank = at >= 0 && l.every((i) => !(diff(head!, keys.get(i)!) & BASE));
    items.push({ what: at >= 0 ? 'unsure' : parts[0].length ? 'gone' : 'new', was: parts[0], now: parts[1], ...(at >= 0 ? { why: l.some((i) => crossed.has(i)) ? 'clash' : 'many' } : {}), ...(blank ? { blank: true } : {}), ...(out.length ? { lines: Float64Array.from(out) } : {}) });
  }
  const order: VersusItem['what'][] = ['cut', 'drill', 'edge', 'new', 'gone', 'unsure', 'count', 'same'];
  const rank = (x: VersusItem): number => (x.now[0] ?? x.was[0])!.row;
  items.sort((x, y) => order.indexOf(x.what) - order.indexOf(y.what) || rank(x) - rank(y));
  return { items, moved: !usable };

  /** 그 쪽들에 칠한 재질의 이름 */
  function skins(p: Plate, ...sides: (0 | 1 | 2)[]): string[] {
    return [...new Set(sides.flatMap((i) => p.mats[i].split(/[,/]/).map(Number)))].map((i) => (i ? names[i]! : ''));
  }
  /** 짝이 된 두 부품의 다른 점. on: 지금 판에서 이 짝에 든 부품 하나(치수선을 그을 데) */
  function detail(a: Plate, b: Plate, x: Key, y: Key, on: Plate): Pick<VersusItem, 'what' | 'diff' | 'works' | 'resized' | 'spots' | 'add' | 'rims' | 'halves' | 'bar' | 'ends' | 'ways'> {
    if (a.bar || b.bar) return stick(a, b, x, y, on);
    const far = (i: number): boolean => Math.abs(a.size[i]! - b.size[i]!) > same;
    const [size, thick] = [far(0) || far(1), far(2)];
    const s = diff(x, y);
    const d: NonNullable<VersusItem['diff']> = { ...(size ? { size: true } : {}), ...(thick ? { thick: true } : {}), ...(s & FORM ? { form: true } : {}), ...(s & FACE ? { mats: true } : {}), ...(s & EDGE ? { edges: true } : {}) };
    if (!size && !thick && s & (FORM | SPOT) && samePlate({ ...b, mats: ['', '', ''] }, { ...a, mats: ['', '', ''] }, new Spots(bared(b), tol), new Spots(mirrored(bared(a)), tol), tol)) d.mirror = true;
    const flat = !size && !thick && !d.form;
    if (!flat) {
      // 580차: 바뀐 변마다 어느 끝에서 잰 자리를 지켰는지. 끝이라 할 것이 없으면(둥근 판) 규격마다의 개수만
      const got = ended([a], b, mm, same, x.face !== y.face || a.mats[0] === a.mats[1] ? [false, true] : [a.mats[0] !== b.mats[0]], on, a.rims.length > 0);
      const sums = tallied(x.works, y.works);
      if (!got) return { what: 'cut', diff: d, works: sums };
      if (got.mirror) d.mirror = true;
      const { ends, resized, ways } = got;
      return { what: 'cut', diff: d, works: [...listed(x.works, y.works, got), ...sums.filter(({ spec: { kind } }) => kind === 'slant' || kind === 'dark')], ...(resized.length ? { resized } : {}), spots: true, ends, ...(ways.length ? { ways } : {}) };
    }
    const { laid, ...works } = spotted(a, b, x, y);
    // 574차: 포갠 자리에서 옆면 재질의 변이나 길이가 다르면(칠한 면의 수만 세면 자리만 바뀐 것을 놓친다)
    const met = laid && agreed(laid, b.rims, 4 * tol, 4 * tol);
    if (met?.off) d.edges = true;
    const over = laid ? { rims: laid.length ? rimRows({ rings: b.rings, rims: laid, inner: a.inner }, [{ rims: laid }], names, mm) : [], ...(met!.halves.length ? { halves: met!.halves } : {}) } : {};
    const rims = d.edges ? over : {};
    const cut = d.mats;
    if (cut || works.works.length || works.resized) return { what: cut ? 'cut' : 'drill', diff: d, ...works, ...rims };
    if (d.edges) return { what: 'edge', diff: d, ...rims };
    // 갈라 본 것은 모두 같은데 포개지지 않는다: 옆면 재질의 자리, 앞뒤 재질의 자리, 허용치에 걸친 것
    const off = (p: Plate): Plate => ({ ...p, mats: [p.mats[0], p.mats[1], ''] });
    // 584차: 변과 길이는 같다(두께의 어느 쪽 절반인지 등). 어느 변이 어느 변인지는 포갠 대로 넘긴다
    if (samePlate(off(b), off(a), new Spots(bared(b), tol), new Spots(bared(a), tol), tol)) return { what: 'edge', diff: { edges: true }, ...over };
    return { what: 'cut', diff: x.geo === y.geo ? { swap: true } : { form: true } };
  }
  /** 579차: 앞 판의 각재 a의 가공(읽기마다)을 상자의 자세마다 돌려, 지금 것과 가장 많이 맞는 쪽에서 없어진 것과 더해진 것 */
  function turned(a: Plate, b: Plate, was: readonly PlateBarWork[][], now: readonly PlateBarWork[]): { lost: PlateBarWork[]; more: PlateBarWork[] } {
    const box = b.size.map((v) => v * mm);
    /** 지금 판의 가공을 면과 갈래, 첫째 자리(1 mm)의 칸으로 */
    const cells = new Map<string, number[]>();
    const cell = (w: PlateBarWork, by = 0): string => `${w.face}|${w.kind}|${Math.floor(w.at[0]) + by}`;
    now.forEach((w, i) => {
      const l = cells.get(cell(w));
      if (l) l.push(i);
      else cells.set(cell(w), [i]);
    });
    let best: { lost: PlateBarWork[]; more: PlateBarWork[]; apart: number; near: number } | null = null;
    readings(a).forEach((p, k) => {
      for (const ends of [false, true])
        for (const flip of [false, true]) {
          const met = new Set<number>();
          const lost = spun(was[k]!, box, ends, flip).filter((w) => {
            const i = [0, -1, 1].flatMap((by) => cells.get(cell(w, by)) ?? []).find((j) => !met.has(j) && twin(now[j], w));
            if (i !== undefined) met.add(i);
            return i === undefined;
          });
          const more = now.filter((_, i) => !met.has(i));
          // 맞지 않은 것끼리 얼마나 떨어졌나: 같은 면의 같은 갈래까지, 없으면 부재의 길이만큼
          const apart = (l: readonly PlateBarWork[], o: readonly PlateBarWork[]): number => l.reduce((n, w) => n + o.reduce((m, v) => (v.face === w.face && v.kind === w.kind ? Math.min(m, Math.hypot(v.at[0] - w.at[0], v.at[1] - w.at[1])) : m), box[0]!), 0);
          const gone = lost.length * more.length > CLOSE ? 0 : apart(lost, more) + apart(more, lost);
          /** 놓인 방향이 얼마나 가까운가 */
          const near = (ends ? -1 : 1) * dot(p.pose.u, b.pose.u) + (ends !== flip ? -1 : 1) * dot(p.pose.v, b.pose.v) + (flip ? -1 : 1) * dot(p.pose.n, b.pose.n);
          const [m, o] = [lost.length + more.length, best ? best.lost.length + best.more.length : Infinity];
          if (m < o || (m === o && (gone < best!.apart - BAR_MM || (gone < best!.apart + BAR_MM && near > best!.near + 1e-6)))) best = { lost, more, apart: gone, near };
        }
    });
    return best!;
  }
  /**
   * 579차: 각재끼리(한쪽이 판이 된 것도). 크기가 같으면 앞 판의 가공을 상자의 여덟 자세(정사각이 아니면 넷)로 돌려 지금 것과 가장 많이 맞는 쪽에서 없어진 것과 더해진 것을,
   * 크기가 다르면 바뀐 변마다 어느 끝에서 잰 자리를 지켰는지를(580차 — ends.ts. 끝이라 할 것이 없으면 규격마다의 개수만)
   */
  function stick(a: Plate, b: Plate, x: Key, y: Key, on: Plate): ReturnType<typeof detail> {
    const far = (i: number): boolean => Math.abs(a.size[i]! - b.size[i]!) > same;
    const [size, thick] = [far(0) || far(1), far(2)];
    const s = diff(x, y);
    const mats = !!(s & FACE);
    const [was, now] = [x.bars ?? [barWorks(a, mm)], (y.bars ?? [barWorks(b, mm)])[0]!];
    const head: NonNullable<VersusItem['diff']> = { ...(size ? { size: true } : {}), ...(thick ? { thick: true } : {}), ...(mats ? { mats: true } : {}) };
    if (size || thick) {
      const got = ended(readings(a), b, mm, same, [false, true], on);
      if (!got) {
        const sums: NonNullable<NonNullable<VersusItem['bar']>['sums']> = [];
        for (const [side, l] of [['was', was[0]!], ['now', now]] as const)
          for (const w of l) {
            if (w.kind === 'shape') continue;
            const spec = specOf(w);
            let sum = sums.find((v) => twin(v.spec, spec));
            if (!sum) sums.push((sum = { spec, was: 0, now: 0 }));
            sum[side]++;
          }
        const off = sums.filter((v) => v.was !== v.now);
        return { what: 'cut', diff: head, ...(off.length ? { bar: { sums: off } } : {}) };
      }
      const own = { ...head, ...(got.mirror ? { mirror: true as const } : {}) };
      // 지금 것이 판이면 판의 말로
      if (!b.bar) return { what: 'cut', diff: own, works: listed(worksOf(a, mm, [0, 0], [0, 0]), y.works, got), ...(got.resized.length ? { resized: got.resized } : {}), spots: true, ends: got.ends };
      const [gone, came] = [got.lost, got.more] as [PlateBarWork[], PlateBarWork[]];
      return { what: 'cut', diff: own, ...(gone.length + came.length ? { bar: { ...(gone.length ? { lost: gone } : {}), ...(came.length ? { more: came } : {}) } } : {}), spots: true, ends: got.ends };
    }
    const { lost, more } = turned(a, b, was, now);
    const shaped = (l: readonly PlateBarWork[]): PlateBarWork[] => l.filter((w) => w.kind !== 'shape');
    const [gone, added] = [shaped(lost), shaped(more)];
    const [p, q] = [was[0]!, now].map((l) => l.some((w) => w.kind === 'shape')) as [boolean, boolean];
    // 네모가 아닌 윤곽은 수로 적지 않는다: 한쪽에만 있거나, 두 읽기 어느 것도 지금 윤곽에 포개지지 않으면 윤곽이 다르다
    const off = (v: Plate): Plate => ({ ...v, mats: ['', '', ''] });
    const fits = (over: boolean): boolean => readings(a).some((v) => samePlate(off(b), off(v), new Spots(bared(b), tol), new Spots(over ? mirrored(bared(v)) : bared(v), tol), tol));
    const laid = fits(false);
    const mirror = !laid && fits(true);
    const works = gone.length + added.length > 0;
    // 네모가 아닌 윤곽끼리는 구멍·홈을 뺀 윤곽만 포개 본다
    const ring = (v: Plate): [Plate, Spots] => {
      const { c } = weigh([outlineOf(v)]);
      const l = marksOf([outlineOf(v)], 0, 0, 0.05 / mm, 0.2 / mm).map((m): Mark => ({ ...m, p: [m.p[0] - c[0], m.p[1] - c[1]] }));
      return [off({ ...v, marks: l }), new Spots(l, tol)];
    };
    const traced = (): boolean => {
      const [o, so] = ring(b);
      return readings(a).some((v) => { const [w, sw] = ring(v); return samePlate(o, w, so, sw, tol); });
    };
    const form = !mirror && !laid && (p !== q || !works || (p && !traced()));
    // 모두 같은데 한 줄로 묶이지 않은 것은 칠한 옆면의 자리가 다르다
    if (laid && !mats) return { what: 'edge', diff: { edges: true } };
    const cut = mats || form || mirror || [...gone, ...added].some((w) => w.kind === 'tenon' || w.kind === 'miter');
    return {
      what: cut ? 'cut' : 'drill',
      diff: { ...head, ...(form ? { form: true } : {}), ...(mirror ? { mirror: true } : {}) },
      ...(works ? { bar: { ...(gone.length ? { lost: gone } : {}), ...(added.length ? { more: added } : {}) } } : {}),
      spots: true,
      ...(added.length && !gone.length && !cut ? { add: true } : {}),
    };
  }
  function bared(p: Plate): Mark[] {
    return p.marks.filter((m) => !m.kind.startsWith('mat'));
  }
  /** 580차: 크기가 바뀐 판에서 없어진 것과 더해진 것을 규격마다 */
  function listed(a: readonly Work[], b: readonly Work[], { lost, more }: Pick<Ended, 'lost' | 'more'>): PlateWorkDiff[] {
    const plain = ({ back: _, at: _at, bore: _b, slot: _s, ...spec }: PlateWork): PlateWork => spec;
    const key = (w: PlateWork): string => Object.entries(plain(w)).map(([k, v]) => `${k}${JSON.stringify(v, (_, x: unknown) => (typeof x === 'number' ? Math.round(5 * x) : x))}`).sort((p, q) => (p < q ? -1 : 1)).join();
    const by = new Map<string, PlateWorkDiff>();
    for (const [side, l] of [['lost', lost], ['more', more]] as const)
      for (const w of l as PlateWork[]) {
        const x = by.get(key(w)) ?? { spec: plain(w), was: 0, now: 0 };
        (x[side] ??= []).push(w);
        by.set(key(w), x);
      }
    for (const [side, l] of [['was', a], ['now', b]] as const) for (const w of by.size ? l : []) { const x = by.get(key(w.said)); if (x) x[side]++; }
    // 따낸 데는 목록의 가공이 아니라 윤곽에서 찾은 것이다
    return [...by.values()].map((x) => (x.spec.kind === 'notch' ? { ...x, was: x.lost?.length ?? 0, now: x.more?.length ?? 0 } : x));
  }
  /** 규격마다 개수가 다른 것 */
  function tallied(a: readonly Work[], b: readonly Work[]): PlateWorkDiff[] {
    const by = new Map<string, PlateWorkDiff>();
    for (const [side, l] of [[0, a], [1, b]] as const)
      for (const w of l) {
        // 앞뒤 어느 면의 것인지는 크기가 바뀐 판에서는 견줄 수 없다
        const { back: _, ...spec } = w.said;
        const x = by.get(w.key) ?? { spec, was: 0, now: 0 };
        x[side ? 'now' : 'was']++;
        by.set(w.key, x);
      }
    return [...by.values()].filter((x) => x.was !== x.now);
  }
  /** 윤곽과 두께가 같은 두 부품: 포갠 다음 자리까지 견준다. 여러 가지로 포개지면(네모난 판은 네 가지) 다른 것이 가장 적은 것, 비기면 다른 것끼리의 자리가 가까운 것, 그래도 비기면 놓인 방향이 가까운 것 */
  function spotted(a: Plate, b: Plate, x: Key, y: Key): { works: PlateWorkDiff[]; resized?: [PlateWork, PlateWork][]; spots: true; add?: true; /** 앞 판의 옆면 재질을 지금 판의 변으로 */ laid: Rim[] | null } {
    const H = b.size[2];
    const [sa, sb] = [new Spots(x.bare.marks, tol), new Spots(y.bare.marks, tol)];
    // 앞뒤 재질이 다르면 뒤집는지가 정해진다
    const flips = x.face !== y.face || a.mats[0] === a.mats[1] ? [false, true] : [a.mats[0] !== b.mats[0]];
    const kindOf = ({ said: { kind } }: Work): string => (kind === 'pocket' ? 'hole' : kind);
    const cells = new Grid<number>(8 * tol);
    y.works.forEach((w, i) => cells.put(w.c, i));
    const spots: Spots[] = [];
    const go = (flip: boolean, t: number): ((m: Mark) => Mark) => {
      const [c, s] = [Math.cos(t), Math.sin(t)];
      return (m) => {
        const o = flip ? flipped(m, H) : m;
        return { ...o, p: [o.p[0] * c - o.p[1] * s, o.p[0] * s + o.p[1] * c] };
      };
    };
    const dotted = (p: P2, z = 0): Mark => ({ p, z, kind: 'at', size: 0, up: 0, weak: false });
    /** 맞는 짝(앞 → 지금). 못 맞춘 것이 most보다 많아지면 그만둔다 */
    const match = (turn: (m: Mark) => Mark, most: number): Map<number, number> | null => {
      const out = new Map<number, number>();
      const used = new Set<number>();
      let miss = 0;
      for (const [i, w] of x.works.entries()) {
        const marks = w.marks.filter((m) => !m.weak).map(turn);
        let own: Spots | null = null;
        const j = cells.near(turn(dotted(w.c)).p).find((n) => {
          const o = y.works[n]!;
          if (used.has(n) || o.said.kind !== w.said.kind) return false;
          spots[n] ??= new Spots(o.marks, tol);
          if (!marks.every((m) => spots[n]!.has(m.p, m.z, m.kind, m.size, m.up))) return false;
          own ??= new Spots(w.marks.map(turn), tol);
          return spots[n]!.strong.every((m) => own!.has(m.p, m.z, m.kind, m.size, m.up));
        });
        if (j !== undefined) {
          out.set(i, j);
          used.add(j);
        } else if (++miss > most) return null;
      }
      return out;
    };
    /** 놓인 방향이 얼마나 가까운가 */
    const facing = (flip: boolean, t: number): number => {
      const [c, s] = [Math.cos(t), Math.sin(t)];
      const { u, v, n } = b.pose;
      const way = (p: number, q: number): V3 => [0, 1, 2].map((i) => p * u[i]! + q * v[i]!) as V3;
      const f = flip ? -1 : 1;
      return dot(a.pose.u, way(f * c, f * s)) + dot(a.pose.v, way(-s, c)) + f * dot(a.pose.n, n);
    };
    /** 짝이 없는 것끼리 얼마나 떨어졌나(저마다 가장 가까운 같은 갈래까지의 합). 아주 많으면 보지 않는다 */
    const apart = (turn: (m: Mark) => Mark, got: ReadonlyMap<number, number>): number => {
      const used = new Set(got.values());
      const p = x.works.flatMap((w, i) => (got.has(i) ? [] : [{ kind: kindOf(w), p: turn(dotted(w.at)).p }]));
      const q = y.works.flatMap((w, i) => (used.has(i) ? [] : [{ kind: kindOf(w), p: w.at }]));
      if (p.length * q.length > CLOSE) return 0;
      const sum = (l: typeof p, o: typeof p): number => l.reduce((s, v) => s + o.reduce((m, u) => (u.kind === v.kind ? Math.min(m, gap(u.p, v.p)) : m), b.size[0]), 0);
      return sum(p, q) + sum(q, p);
    };
    // 574차: 옆면 재질. 토막의 짝은 가운데 점으로 찾는다
    const [ax, bx] = [edgesOf(a), edgesOf(b)];
    const mids = new Grid<number>(8 * tol);
    if (a.rims.length) bx.forEach((p, i) => mids.put(midOf(p), i));
    const [ca, cb] = [weigh([outlineOf(a)]).c, weigh([outlineOf(b)]).c];
    const laidBy = (turn: (m: Mark) => Mark, flip: boolean): Rim[] | null =>
      laidOver(a.rims, ax, bx, (p) => mids.near(p).find((i) => gap(midOf(bx[i]!), p) <= 4 * tol), (p) => {
        const q = turn(dotted([p[0] - ca[0], p[1] - ca[1]])).p;
        return [q[0] + cb[0], q[1] + cb[1]];
      }, flip, H);
    let best: { flip: boolean; t: number; got: Map<number, number>; far: number; near: number; laid: Rim[] | null; rim: number } | null = null;
    const round = Math.hypot(...(sa.strong[0]?.p ?? [0, 0])) <= 10 * tol;
    /** 둥근 판의 도는 각: 지금 판에 가장 드문 규격의 가공부터, 가운데에서 먼 것으로 */
    const count = new Map<string, number>();
    if (round) for (const w of y.works) count.set(w.key, (count.get(w.key) ?? 0) + 1);
    const leads = round ? x.works.filter((w) => count.has(w.key) && Math.hypot(...w.c) > 10 * tol).sort((p, q) => count.get(p.key)! - count.get(q.key)! || Math.hypot(...q.c) - Math.hypot(...p.c)).slice(0, LEADS) : [];
    for (const flip of flips) {
      const turns = [...turnsOf(sb, sa, H, flip, tol)];
      if (round && turns.length)
        for (const w of leads) {
          const [p, q] = go(flip, 0)(dotted(w.c)).p;
          for (const o of y.works) if (o.key === w.key && Math.abs(Math.hypot(...o.c) - Math.hypot(p, q)) <= tol) turns.push(Math.atan2(o.c[1], o.c[0]) - Math.atan2(q, p));
        }
      for (const t of turns) {
        const got = match(go(flip, t), best ? x.works.length - best.got.size : Infinity);
        if (!got || (best && got.size < best.got.size)) continue;
        const [far, near] = [apart(go(flip, t), got), facing(flip, t)];
        const laid = laidBy(go(flip, t), flip);
        const rim = laid ? agreed(laid, b.rims, 0, 4 * tol).len : 0;
        /** 못 맞춘 가공이 가까운 것, 옆면 재질이 더 길게 맞는 것, 놓인 방향이 가까운 것의 차례 */
        const nearer = !best || got.size > best.got.size || far < best.far - tol || (far < best.far + tol && (rim > best.rim + tol || (rim > best.rim - tol && near > best.near + 1e-6)));
        if (nearer) best = { flip, t, got, far, near, laid, rim };
      }
    }
    const { flip, t, got, laid } = best ?? { flip: false, t: 0, got: new Map<number, number>(), laid: null };
    const turn = go(flip, t);
    const kept = new Set(got.values());
    const [x0, y0] = boxOf(b);
    const { c } = weigh([outlineOf(b)]);
    const parts = edgesOf(b);
    const on = partAt(parts, 4 * tol);
    const n = (v: number): number => Number((v * mm).toFixed(3));
    const full = (p: P2): P2 => [p[0] + c[0], p[1] + c[1]];
    const { c: c0 } = weigh([outlineOf(a)]);
    /** 앞 판의 점 → 지금 판의 좌표 */
    const over = (p: P2): P2 => full(turn(dotted([p[0] - c0[0], p[1] - c0[1]])).p);
    /** 자리까지 적은 것(지금 판의 목록과 DXF에서 본 쪽). old: 앞 판의 것 */
    const say = (w: Work, old: boolean): PlateWork => {
      const { said, bore, slot } = w;
      const spin = old && flip;
      if (bore) {
        const m = old ? { ...bore, a: over(bore.a), b: over(bore.b), z: spin ? H - bore.z : bore.z } : bore;
        const part = old ? on(m.a) : bore.part;
        return part < 0 ? said : { ...said, bore: boreRows({ rings: b.rings, size: b.size, bores: [{ ...m, part }] }, mm)[0]! };
      }
      if (slot) {
        let m = slot;
        if (old) {
          const [p, q, p1, q1] = [over(slot.a), over(slot.b), over(slot.a1), over(slot.b1)];
          // 뒤집으면 윤곽을 도는 쪽이 바뀌어 두 끝도 바뀐다
          m = !spin ? { ...slot, a: p, b: q, a1: p1, b1: q1 } : { ...slot, a: q, b: p, a1: q1, b1: p1, lo: H - slot.hi, hi: H - slot.lo, ...(slot.corners ? { corners: [2, 3, 0, 1].map((k) => slot.corners![k]) as Slot['corners'] & {} } : {}), open: [slot.open[1], slot.open[0]], ...(slot.tip === undefined ? {} : { tip: slot.tip ? 0 : 1 }) };
        }
        const part = old ? on([(m.a[0] + m.b[0]) / 2, (m.a[1] + m.b[1]) / 2]) : slot.part;
        return part < 0 ? said : { ...said, slot: slotRows({ rings: b.rings, size: b.size, slots: [{ ...m, part }] }, mm)[0]! };
      }
      if (said.kind === 'slant' || said.kind === 'dark') return said;
      const p = full(old ? turn(dotted(w.at)).p : w.at);
      const { back, ...rest } = said;
      return { ...rest, ...(said.kind !== 'hole' && !!back !== spin ? { back: true } : {}), at: [n(p[0] - x0), n(p[1] - y0)] };
    };
    let lost = x.works.filter((_, i) => !got.has(i));
    let more = y.works.filter((_, i) => !kept.has(i));
    // 같은 자리에서 크기만 바뀐 것
    const resized: [PlateWork, PlateWork][] = [];
    const spot = new Grid<Work>(8 * tol);
    for (const w of more) if (w.nums.length) spot.put(w.at, w);
    const paired = new Set<Work>();
    for (const w of lost) {
      if (!w.nums.length) continue;
      const m = turn(dotted(w.at, w.z));
      const side = kindOf(w) !== 'hole';
      const o = spot.near(m.p).find((v) => !paired.has(v) && kindOf(v) === kindOf(w) && gap(v.at, m.p) <= tol && (!side || Math.abs(v.z - m.z) <= tol));
      if (!o || (o.key === w.key && !side && say(w, true).back === say(o, false).back)) continue;
      paired.add(o).add(w);
      resized.push([say(w, true), say(o, false)]);
    }
    lost = lost.filter((w) => !paired.has(w));
    more = more.filter((w) => !paired.has(w));
    const total = (l: readonly Work[], key: string): number => l.reduce((s, w) => s + (w.key === key ? 1 : 0), 0);
    const works = [...new Set([...lost, ...more].map((w) => w.key))].map((key): PlateWorkDiff => {
      const [p, q] = [lost, more].map((l) => l.filter((w) => w.key === key)) as [Work[], Work[]];
      const { back: _, ...spec } = (q[0] ?? p[0])!.said;
      return { spec, was: total(x.works, key), now: total(y.works, key), ...(p.length ? { lost: p.map((w) => say(w, true)) } : {}), ...(q.length ? { more: q.map((w) => say(w, false)) } : {}) };
    });
    return { works, ...(resized.length ? { resized } : {}), spots: true, ...(more.length && !lost.length && !resized.length ? { add: true } : {}), laid };
  }
}
