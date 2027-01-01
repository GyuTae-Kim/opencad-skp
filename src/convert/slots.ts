/**
 * 566차: 판 부품의 옆면에 난 네모난 홈과 구멍(뒤판·알판을 끼우는 홈, 장부 구멍)의 자리·길이·폭·깊이(순수 셈). plates.ts가 옆면에 덮인 면이 있는 판에서만, 둥근 구멍(bores.ts)을 본 다음 부른다.
 *
 * - 홈 하나: 겉면에 덮인 면에서 시작해 바깥 윤곽에 닿기까지 변으로 이어진 면들. 그 면이 모두 판의 겉면에 나란한 상자 하나의 여섯 평면 위에 있고, 면마다의 테두리가 그 상자의 모서리 위에 있어야 한다.
 *   그러면 있는 면은 상자의 그 쪽을 빈틈없이 덮고(테두리가 네모의 테두리 안에 들면 넓이는 네모 전체다), 없는 쪽은 윤곽으로 트인 쪽이다. 구멍이 하나 더 뚫렸거나 바닥이 비스듬하면 여기서 걸린다.
 * - 트인 쪽의 수로 가른다: 하나면 사방이 막힌 홈·장부 구멍, 이웃한 둘이면 한쪽 끝이 트인 홈(긴 쪽이 홈이 난 변), 마주 보는 둘이면 맞은편까지 뚫린 구멍, 셋이면 끝에서 끝까지 뚫린 홈(막힌 쪽이 바닥).
 * - 넓은 면으로도 트인 ㄴ자 턱은 여기 오지 않는다: 넓은 면에서 바닥이 보이므로 겉면에 덮인 면이 없고, 563차부터 그 면의 홈(POCKET·BACK)이다.
 * - 569차: 한쪽 끝만 둥근 홈(한쪽은 옆 변으로 트이고 다른 끝은 반원): 상자의 한 쪽이 평면이 아니라 반원 기둥인 것. 어느 쪽인지는 바닥의 테두리로 정한다 — 넓은 면에 나란한 곧은 줄 둘, 트인 끝의 줄 하나, 반원 하나.
 *   원으로 볼지는 둥근 구멍·두 끝이 둥근 홈(bores.ts)과 같은 규칙(traced·guessRounds)이고, 길이는 트인 끝에서 반원의 끝까지다. 두 쪽이 트인 것만 본다(맞은편까지 뚫렸거나 두 끝이 막힌 것은 joins.ts가 본다).
 * - 570차: 바닥이 둥근 홈(둥근 날로 판 것): 반원 기둥이 홈이 난 변의 맞은편인 것. 끝에서 끝까지 가면 바닥의 테두리가 없으므로 트인 끝의 모양으로 본다. 깊이는 반원의 가장 깊은 데까지다.
 *   상자 하나가 아닌 것(단이 진 홈, 모퉁이를 돌아 이어진 홈, 바닥에 구멍이 더 난 홈, 한쪽만 둥글고 두 끝이 막힌 홈)은 joins.ts가 저마다 옆면에서 판 것으로 나눈다.
 * - 573차: V홈·주먹장 홈·T홈은 단면이 끝에서 끝까지 고른 것만(sectionOf — carves.ts). 폭은 입구의 폭이고 바닥이나 속의 폭을 함께 둔다.
 * - 584차: 비스듬한 끝으로 트인 홈(연귀로 자른 끝, 비스듬히 자른 판): 트인 끝의 점을 홈의 방향으로 가장 먼 데까지 옮겨 놓으면 위의 상자나 고른 단면이 되는 것(pullOf — carves.ts). 홈이 난 변은 곧게 선 옆면이어야 한다.
 *   적는 길이는 옮기기 전의 입구가 가장 먼 데까지 간 것이다.
 * - 637차: 끝에 혀나 장부를 낸 막대의 변에 난 홈(짠 문의 가로 울거미): 홈의 바닥이 혀의 옆면과 한 평면이라 홈의 벽보다 양쪽으로 길다. 바닥을 벽이 있는 데까지로 줄여 보면 위의 상자다(tonguedOf). 전에는 홈이 있다고만 적어, 알판이 들 홈의 깊이가 도면에 없었다
 * - 넣지 않은 것(한쪽으로 기운 V자 홈, 비스듬한 면에 난 홈, 휜 변의 홈, 나누는 법이 여럿인 것)은 부르는 쪽이 「있다」고만 적는다: used에 그 면이 없다.
 */
import { type Bore, eachEdge, partAt } from './bores';
import { type Form, pullOf, sectionOf, type Shape, sizeOf } from './carves';
import type { P2 } from './dxf';
import { along, axesOf, cornersOf, facing, halfOf, joinedOf, type Mouth, type SlotAsk } from './joins';
import { areaOf, cached, edgeKey, type Faces, type Fit, fitCurve, guessRounds, type Net, push, rings, type Tols, traced, trisOf } from './outline';

/** 옆면의 홈 하나(장면 단위, 돌려 맞춘 평면 좌표) */
export interface Slot {
  /** 입구의 두 끝(바깥 윤곽이 도는 차례)과, 그 안쪽 바닥의 두 끝 */
  a: P2;
  b: P2;
  a1: P2;
  b1: P2;
  /** 아래 벽과 위 벽의 높이(부르는 쪽의 high) */
  lo: number;
  hi: number;
  /** 바깥 윤곽의 몇째 토막 */
  part: number;
  /** a쪽·b쪽 끝이 트였나 */
  open: [boolean, boolean];
  /** 맞은편 옆면까지 뚫렸다 */
  through: boolean;
  /** 567차: 두 끝이 반원이다(도미노·긴 구멍 — bores.ts가 찾는다). end(569차): 한쪽 끝만 반원이다. floor(570차): 바닥이 반원이다(둥근 날로 판 홈) */
  round?: true | 'end' | 'floor';
  /** 579차: 모퉁이가 둥근 네모 자리의 모퉁이마다의 반지름(bores.ts가 찾는다): a쪽 lo · b쪽 lo · b쪽 hi · a쪽 hi. 각진 모퉁이는 0이고, 이때 round는 없다 */
  corners?: [number, number, number, number];
  /** 570차: end인데 두 끝이 모두 막혔으면 둥근 끝(0 = a쪽, 1 = b쪽). 한쪽이 트였으면 트이지 않은 끝이 둥글다 */
  tip?: 0 | 1;
  /** 570차: 다른 홈·구멍과 이어진 것(joins.ts) — 깊이는 옆면에서 잰다 */
  joined?: true;
  /** 573차: V홈·주먹장 홈·T홈이면 그 단면. lo·hi는 입구의 것이고, foot은 바닥(T홈은 속)의 폭, neck은 T홈의 목의 깊이다 */
  form?: Form;
  foot?: number;
  neck?: number;
}
/** 573차: 홈의 단면(네모난 홈이면 null) */
export const shapeOf = ({ form, foot = 0, neck }: Pick<Slot, 'form' | 'foot' | 'neck'>): Shape | null => (form ? { form, foot, ...(neck === undefined ? {} : { neck }) } : null);

/** 579차: 글과 도면층에 적을 모퉁이의 반지름과 둥근 모퉁이의 수(넷 모두면 적지 않는다) */
export const cornerOf = ({ corners = [0, 0, 0, 0] }: Pick<Slot, 'corners'>): { r: number; some?: 1 | 2 | 3 } | null => {
  const n = corners.filter(Boolean).length;
  return n ? { r: corners.reduce((m, x) => Math.max(m, x), 0), ...(n < 4 ? { some: n as 1 | 2 | 3 } : {}) } : null;
};

/** 상자의 여섯 쪽: 윤곽의 도는 차례로 옆 넷(입구의 변 · 다음 끝 · 안쪽 · 앞 끝), 아래, 위 */
const LOW = 4;
const HIGH = 5;

/** used: 둥근 구멍이 쓴 면. hidden: 모르는 것이 있는데 모두 바깥 옆면에 닿지 않는다(넓은 면의 홈 안에서 옆으로 파고든 자리 등) */
export function slotsOf(faces: Faces, net: Net, ask: SlotAsk, used: ReadonlySet<number>, tols: Tols): { slots: Slot[]; bores: Bore[]; used: Set<number>; hidden: boolean } {
  const { outline, flat, level, sign, skirt } = ask;
  const pt = net.weld.p;
  const side = new Set(ask.wall);
  const covered = new Set(ask.inner);
  const on = partAt(outline, level);
  const xy = cached((i) => flat(pt[i]!));
  const slots: Slot[] = [];
  const bores: Bore[] = [];
  const out = new Set<number>();
  const seen = new Set<number>(used);
  let [within, reaching] = [false, false];
  for (const seed of ask.inner) {
    if (seen.has(seed)) continue;
    seen.add(seed);
    const body = new Set([seed]);
    const mouth: Mouth[] = [];
    let ok = true;
    /** 비스듬한 바깥 옆면에 닿은 변이 놓인 토막들 */
    const bent = new Set<number>();
    // 이어진 면을 끝까지 모은다(중간에 틀린 것을 알아도 — 다른 면에서 다시 모으지 않게)
    for (const f of body)
      eachEdge(net, f, (i, j, _, g) => {
        if (body.has(g)) return;
        const [p, q] = [xy(i), xy(j)];
        const lean = skirt.get(g);
        const part = lean ?? (side.has(g) ? on([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) : -1);
        if (lean !== undefined) bent.add(lean);
        if (part >= 0) mouth.push(sign.get(f)! > 0 ? [i, j, part] : [j, i, part]);
        else if (!seen.has(g) && (side.has(g) || covered.has(g))) {
          seen.add(g);
          body.add(g);
        } else ok = false;
      });
    const whole = ok && mouth.length > 0;
    const slot = whole && !bent.size ? boxOf(faces, net, [...body], mouth, ask, xy, tols) : null;
    const tied = slot || !whole || bent.size ? null : joinedOf(faces, net, [...body], mouth, ask, xy, tols);
    const shaped = slot ?? (tied || !ok ? null : (leanOf(faces, net, body, mouth, bent, ask, xy, tols) ?? (bent.size ? null : carvedOf(faces, net, body, mouth, ask, xy))));
    const tongue = shaped || tied || bent.size ? null : tonguedOf(faces, net, [...body], ask, xy, tols, on);
    const got = shaped || tongue ? { slots: [(shaped ?? tongue)!], bores: [] } : tied;
    if (!got) {
      if (mouth.length) reaching = true;
      else within = true;
      continue;
    }
    for (const x of got.slots) slots.push(x);
    for (const x of got.bores) bores.push(x);
    for (const f of body) out.add(f);
  }
  return { slots, bores, used: out, hidden: within && !reaching };
}

/** 637차: 바닥이 혀의 옆면까지 이어진 홈. 벽은 넓은 면에 나란한 면들이고, 바닥의 나머지 변은 혀의 넓은 면(넓은 면에 나란한 것)이나 바깥 옆면에만 닿는다 */
function tonguedOf(faces: Faces, net: Net, body: readonly number[], ask: SlotAsk, xy: (i: number) => P2, tols: Tols, on: (p: P2) => number): Slot | null {
  const { outline, high, level, wall, sign } = ask;
  const pt = net.weld.p;
  const side = new Set(wall);
  const own = new Set(body);
  const flatFace = (f: number): boolean => { const z = net.rim.get(f)!.map((v) => high(pt[v]!)); return z.reduce((m, v) => Math.max(m, v), -Infinity) - z.reduce((m, v) => Math.min(m, v), Infinity) <= level; };
  const walls = body.filter(flatFace);
  const floors = body.filter((f) => !walls.includes(f));
  if (walls.length < 2 || !floors.length) return null;
  const mouth: Mouth[] = [];
  let ok = true;
  const partOf = (i: number, j: number): number => { const [p, q] = [xy(i), xy(j)]; return on([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]); };
  for (const f of walls) eachEdge(net, f, (i, j, _, g) => { if (own.has(g)) return; const part = side.has(g) ? partOf(i, j) : -1; if (part < 0) ok = false; else mouth.push(sign.get(f)! > 0 ? [i, j, part] : [j, i, part]); });
  for (const f of floors) eachEdge(net, f, (i, j, _, g) => { if (!own.has(g) && !(side.has(g) ? partOf(i, j) >= 0 : g >= 0 && flatFace(g))) ok = false; });
  if (!ok) return null;
  for (const front of new Set(mouth.map((m) => m[2]))) {
    const axes = axesOf(outline[front]!);
    const real = (i: number): [number, number, number] => [...along(axes, xy(i)), high(pt[i]!)];
    // 바닥은 한 깊이의 평면이다. 모따기하거나 둥글린 끝으로 막은 홈은 끝의 벽이 깊이를 따라 서므로 아니다: 그 끝을 잘라낸 네모로 적으면 없는 크기가 된다
    const deep = floors.flatMap((f) => net.rim.get(f)!.map((v) => real(v)[1]));
    if (deep.reduce((m, v) => Math.max(m, v), -Infinity) - deep.reduce((m, v) => Math.min(m, v), Infinity) > level) continue;
    const s = walls.flatMap((f) => net.rim.get(f)!.map((v) => real(v)[0]));
    const [s0, s1] = [s.reduce((m, v) => Math.min(m, v), Infinity), s.reduce((m, v) => Math.max(m, v), -Infinity)];
    const at = (v: number): [number, number, number] => { const [a, d, z] = real(v); return [Math.min(Math.max(a, s0), s1), d, z]; };
    const got = boxOf(faces, net, body, mouth, ask, xy, tols, { front, at });
    if (got) return got;
  }
  return null;
}

/** 573차: 모은 면이 옆면의 한 토막에서 깎은, 단면이 고른 홈 하나를 이루나 */
function carvedOf(faces: Faces, net: Net, body: ReadonlySet<number>, mouth: readonly Mouth[], { outline, high, level }: SlotAsk, xy: (i: number) => P2, pulled?: Pulled): Slot | null {
  for (const part of pulled ? [pulled.front] : new Set(mouth.map((m) => m[2]))) {
    const axes = axesOf(outline[part]!);
    const got = pulled ? sectionOf(faces, net, body, pulled.at, level, sizeOf(faces, net, pulled.at)) : sectionOf(faces, net, body, (v) => [...along(axes, xy(v)), high(net.weld.p[v]!)], level);
    if (!got) continue;
    const { s, open, mid, wide, deep, form, foot, neck } = got;
    return { ...cornersOf(axes, [s[0], 0, s[1], deep], 0), lo: mid - wide / 2, hi: mid + wide / 2, part, open, through: false, form, foot, ...(neck === undefined ? {} : { neck }) };
  }
  return null;
}

/** 584차: 끝이 비스듬히 트인 홈. 홈이 난 변(front)마다 트인 끝을 곧게 늘여 보고, 상자나 고른 단면이 되면 늘이기 전의 자리를 돌려준다 */
function leanOf(faces: Faces, net: Net, body: ReadonlySet<number>, mouth: readonly Mouth[], bent: ReadonlySet<number>, ask: SlotAsk, xy: (i: number) => P2, tols: Tols): Slot | null {
  const { outline, high, level } = ask;
  for (const front of new Set(mouth.map((m) => m[2]))) {
    if (bent.has(front)) continue;
    const axes = axesOf(outline[front]!);
    const real = (i: number): [number, number, number] => [...along(axes, xy(i)), high(net.weld.p[i]!)];
    const all = [...body].flatMap((f) => net.rim.get(f)!.map((v) => real(v)[0]));
    const pull = pullOf(mouth.filter((m) => m[2] !== front), (v) => real(v)[0], (all.reduce((m, v) => Math.min(m, v)) + all.reduce((m, v) => Math.max(m, v))) / 2, level);
    if (!pull?.size) continue;
    const at = (v: number): [number, number, number] => {
      const [s, d, z] = real(v);
      return [pull.get(v) ?? s, d, z];
    };
    const got = boxOf(faces, net, [...body], mouth, ask, xy, tols, { front, at }) ?? carvedOf(faces, net, body, mouth, ask, xy, { front, at });
    if (!got) continue;
    // 트인 끝에서 입구가 어디까지 가나. 바닥은 입구와 나란히 둔다(깊이는 변에서 곧게 잰 것이다)
    const [[a], [b], [, deep]] = [got.a, got.b, got.a1].map((p) => along(axes, p)) as [P2, P2, P2];
    const tip = (from: number, sign: 1 | -1): number => {
      const l = [...pull].filter(([v, to]) => Math.abs(to - from) <= level && Math.abs(real(v)[1]) <= level).map(([v]) => sign * real(v)[0]);
      return l.length ? sign * l.reduce((m, v) => Math.max(m, v)) : from;
    };
    return { ...got, ...cornersOf(axes, [tip(a, -1), 0, tip(b, 1), deep], 0) };
  }
  return null;
}
/** 홈이 난 변과, 트인 끝을 늘인 자리(변을 따라간 자리 · 안으로 들어간 거리 · 높이) */
interface Pulled {
  front: number;
  at: (v: number) => [number, number, number];
}

/** 569차: 상자의 둥근 쪽. 바닥(floor)에서 본 반원의 가운데(along: 그 쪽으로 간 자리, z: 높이)와 반지름, 그 쪽이 자리가 커지는 쪽인가(dir) */
interface End {
  k: number;
  floor: number;
  along: number;
  z: number;
  r: number;
  dir: 1 | -1;
}

/** 고리(점 번호)가 한쪽 끝만 둥근 홈의 것인가. q: 옆에서 본 자리(길이 방향, 높이), on: 그 평면의 점인가 */
function endOf(net: Net, loop: readonly number[], q: (i: number) => P2, on: (i: number) => boolean, { level, mm }: SlotAsk, { tol, roundTol }: Tols): Omit<End, 'k' | 'floor'> | null {
  const fits = new Map<number, Fit>();
  const fit = (c: number | undefined): Fit | undefined => {
    if (c === undefined) return undefined;
    let x = fits.get(c);
    if (!x) fits.set(c, (x = fitCurve(net.curves[c]!, on, q, roundTol)));
    return x;
  };
  const ring = traced(loop, q, (i, j) => net.curve.get(edgeKey(i, j)), fit, { tol, roundTol });
  guessRounds([ring], mm, roundTol);
  return halfOf(ring, level);
}
/** 바닥의 테두리(하나가 아니면 null) */
function rimOf(faces: Faces, net: Net, floor: readonly number[], q: (i: number) => P2, tol: number): readonly number[] | null {
  const tri: number[] = [];
  for (const f of floor) for (const v of trisOf(faces, net, f)) tri.push(v);
  const loops = rings(tri, q, tol);
  return loops?.length === 1 ? loops[0]! : null;
}
/** 570차: 트인 쪽의 변들을 이은 줄(모퉁이로 트인 데는 곧게 닫는다). 한 줄이 아니면 null */
function lineOf(edges: readonly Mouth[], q: (i: number) => P2): readonly number[] | null {
  const next = new Map<number, number[]>();
  for (const [i, j] of edges) {
    push(next, i, j);
    push(next, j, i);
  }
  const tips = [...next].filter(([, l]) => l.length === 1).map(([v]) => v);
  if (tips.length !== 2 || [...next.values()].some((l) => l.length > 2)) return null;
  const line = [tips[0]!];
  for (let v: number | undefined = tips[0]; v !== undefined; ) {
    const from: number | undefined = line[line.length - 2];
    v = next.get(v)!.find((x) => x !== from);
    if (v !== undefined) line.push(v);
  }
  if (line.length !== next.size) return null;
  return areaOf(line.map(q)) < 0 ? line.reverse() : line;
}

/** 모은 면이 상자 하나(569차: 또는 한 끝이 반원 기둥인 상자)를 이루나 */
function boxOf(faces: Faces, net: Net, body: readonly number[], mouth: readonly Mouth[], ask: SlotAsk, xy: (i: number) => P2, tols: Tols, pulled?: Pulled): Slot | null {
  const { outline, high, level } = ask;
  const axes = axesOf(outline[pulled?.front ?? mouth[0]![2]]!);
  /** 변을 따라간 자리 · 안으로 들어간 거리 · 높이 */
  const at = pulled?.at ?? ((i: number): [number, number, number] => [...along(axes, xy(i)), high(net.weld.p[i]!)]);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const f of body)
    for (const v of net.rim.get(f)!)
      at(v).forEach((x, k) => {
        lo[k] = Math.min(lo[k]!, x);
        hi[k] = Math.max(hi[k]!, x);
      });
  // 허용치보다 넉넉히 커야 어느 쪽의 면인지 갈린다
  if (lo.some((x, k) => hi[k]! - x < 3 * level)) return null;
  let [s0, d0, z0, s1, d1, z1] = [...lo, ...hi] as [number, number, number, number, number, number];
  let end: End | null = null;
  const near = (x: number, y: number): boolean => Math.abs(x - y) <= level;
  /** 점이 놓인 쪽들(비트). 둥근 쪽은 그 반원 기둥 위 */
  const sides = (i: number): number => {
    const [s, d, z] = at(i);
    const m = [near(d, d0), near(s, s1), near(d, d1), near(s, s0), near(z, z0), near(z, z1)].reduce((m, x, k) => m | (x ? 1 << k : 0), 0);
    if (!end) return m;
    const x = (end.k % 2 ? s : d) - end.along;
    return (m & ~(1 << end.k)) | (x * end.dir >= -level && near(Math.hypot(x, z - end.z), end.r) ? 1 << end.k : 0);
  };
  const all = (1 << 6) - 1;
  const flats = body.map((f) => net.rim.get(f)!.reduce((x, v) => x & sides(v), all));
  if (flats.includes(0)) {
    // 여섯 평면에 들지 않는 면이 있다: 바닥이 한쪽 끝만 둥근 것인지 본다
    // 그런 벽이 없으면(570차 — 끝에서 끝까지 간, 바닥이 둥근 홈) 트인 쪽의 모양으로 본다
    for (let j = 0; j < 8 && !end; j++) {
      const k = j % 4;
      const q = cached((i): P2 => [at(i)[k % 2], at(i)[2]]);
      const on = (i: number): boolean => (sides(i) >> k & 1) === 1;
      const floor = j < 4 ? body.filter((_, i) => flats[i]! >> k & 1) : [];
      const loop = j < 4 ? (floor.length ? rimOf(faces, net, floor, q, tols.tol) : null) : lineOf(mouth.filter(([a, b]) => on(a) && on(b)), q);
      const got = loop && endOf(net, loop, q, on, ask, tols);
      if (got) end = { ...got, floor: k, k: k % 2 ? (got.dir > 0 ? 2 : 0) : got.dir > 0 ? 1 : 3 };
    }
    if (!end || !near(end.z - end.r, z0) || !near(end.z + end.r, z1)) return null;
    // 토막이 홀수면 가장 먼 꼭짓점이 반원의 끝에 못 미친다
    const tip = end.along + end.dir * end.r;
    if (end.k === 0) d0 = tip;
    else if (end.k === 1) s1 = tip;
    else if (end.k === 2) d1 = tip;
    else s0 = tip;
  }
  const of = new Map<number, number>();
  const have = new Set<number>();
  for (const [i, f] of body.entries()) {
    let m = flats[i]!;
    if (end) {
      m = net.rim.get(f)!.reduce((x, v) => x & sides(v), all);
      // 바닥을 선으로 나눈 활꼴은 꼭짓점이 모두 반원 위이고, 곧은 벽에 이어진 잔 토막은 그 벽의 평면에도 든다
      if (m >> end.floor & 1) m = 1 << end.floor;
      else if (m >> end.k & 1) m = 1 << end.k;
    }
    if (!m || m & (m - 1)) return null;
    of.set(f, m);
    have.add(m);
  }
  if (!have.has(1 << LOW) || !have.has(1 << HIGH)) return null;
  // 면마다의 테두리(같은 쪽의 면과 닿은 변은 빼고)는 상자의 모서리 위에 있다
  let ok = true;
  for (const f of body)
    eachEdge(net, f, (i, j, _, g) => {
      const mine = of.get(f)!;
      if (of.get(g) !== mine && !(sides(i) & sides(j) & ~mine)) ok = false;
    });
  // 윤곽에 닿은 변이 놓인 쪽이 트인 쪽이고, 한 쪽은 윤곽의 한 토막이다
  const open: (number | undefined)[] = [];
  for (const [i, j, part] of mouth) {
    const m = sides(i) & sides(j);
    const k = [0, 1, 2, 3].find((x) => m >> x & 1 && !have.has(1 << x));
    if (k === undefined || (open[k] ?? part) !== part) ok = false;
    else open[k] = part;
  }
  // 네 쪽은 저마다 트였거나 벽이 있다(둘 다이거나 둘 다 아니면 모르는 꼴)
  for (let k = 0; k < 4; k++) if ((open[k] === undefined) !== have.has(1 << k)) ok = false;
  const free = [0, 1, 2, 3].filter((k) => open[k] !== undefined);
  if (!ok || !free.length || free.length === 4) return null;
  const through = free.length === 2 && free[1]! - free[0]! === 2;
  // 바닥이 둥근 홈(570차): 둥근 쪽이 홈이 난 변의 맞은편이다. 한쪽 끝만 둥근 것(569차)은 이웃한 두 쪽이 트인 것이고, 그 밖의 것은 겹마다 보는 쪽(joins.ts)이 본다
  const under = !!end && (free.length === 3 || (free.length === 1 && (end.k + 2) % 4 === free[0]));
  if (end && !under && (free.length !== 2 || through)) return null;
  // 한쪽 끝이 둥글면 그 둥근 모양이 보이는 변의 홈이다. 573차: 바닥의 테두리를 잇지 못해 트인 쪽의 줄에서 둥근 모양을 찾았으면 그 쪽이 홈이 난 변이다(전에는 맞은편을 봐서 셈이 멈췄다)
  const front = end && (open[(end.floor + 2) % 4] === undefined ? end.floor : (end.floor + 2) % 4);
  if (pulled && (open[0] !== pulled.front || open[2] !== undefined)) return null;
  const k = pulled ? 0 : front !== null && !under ? front : facing(outline, open, [s1 - s0, d1 - d0], level);
  return { ...cornersOf(axes, [s0, d0, s1, d1], k), lo: z0, hi: z1, part: open[k]!, open: [open[(k + 3) % 4] !== undefined, open[(k + 1) % 4] !== undefined], through, ...(end ? { round: under ? ('floor' as const) : ('end' as const) } : {}) };
}
