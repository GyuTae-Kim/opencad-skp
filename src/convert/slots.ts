/**
 * 566차: 판 부품의 옆면에 난 네모난 홈과 구멍(뒤판·알판을 끼우는 홈, 장부 구멍)의 자리·길이·폭·깊이(순수 셈). plates.ts가 옆면에 덮인 면이 있는 판에서만, 둥근 구멍(bores.ts)을 본 다음 부른다.
 *
 * - 홈 하나: 겉면에 덮인 면에서 시작해 바깥 윤곽에 닿기까지 변으로 이어진 면들. 그 면이 모두 판의 겉면에 나란한 상자 하나의 여섯 평면 위에 있고, 면마다의 테두리가 그 상자의 모서리 위에 있어야 한다.
 *   그러면 있는 면은 상자의 그 쪽을 빈틈없이 덮고(테두리가 네모의 테두리 안에 들면 넓이는 네모 전체다), 없는 쪽은 윤곽으로 트인 쪽이다. 구멍이 하나 더 뚫렸거나 바닥이 비스듬하면 여기서 걸린다.
 * - 트인 쪽의 수로 가른다: 하나면 사방이 막힌 홈·장부 구멍, 이웃한 둘이면 한쪽 끝이 트인 홈(긴 쪽이 홈이 난 변), 마주 보는 둘이면 맞은편까지 뚫린 구멍, 셋이면 끝에서 끝까지 뚫린 홈(막힌 쪽이 바닥).
 * - 넓은 면으로도 트인 ㄴ자 턱은 여기 오지 않는다: 넓은 면에서 바닥이 보이므로 겉면에 덮인 면이 없고, 563차부터 그 면의 홈(POCKET·BACK)이다.
 * - 569차: 한쪽 끝만 둥근 홈(한쪽은 옆 변으로 트이고 다른 끝은 반원): 상자의 한 쪽이 평면이 아니라 반원 기둥인 것. 어느 쪽인지는 바닥의 테두리로 정한다 — 넓은 면에 나란한 곧은 줄 둘, 트인 끝의 줄 하나, 반원 하나.
 *   원으로 볼지는 둥근 구멍·두 끝이 둥근 홈(bores.ts)과 같은 규칙(traced·guessRounds)이고, 길이는 트인 끝에서 반원의 끝까지다. 두 쪽이 트인 것만 본다(맞은편까지 뚫린 것은 바닥이 둥근 홈이고, 한쪽만 트인 채 한쪽만 둥근 것은 트인 끝이 없다).
 * - 넣지 않은 것(V자·주먹장, 단이 지거나 바닥에 구멍이 더 난 홈, 모퉁이를 돌아 이어진 홈, 비스듬한 끝으로 트인 홈, 휜 변의 홈)은 부르는 쪽이 「있다」고만 적는다: used에 그 면이 없다.
 */
import { type BoreAsk, eachEdge, partAt } from './bores';
import type { P2 } from './dxf';
import { cached, edgeKey, type Faces, type Fit, fitCurve, gap, guessRounds, type Net, rings, type Tols, traced } from './outline';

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
  /** 567차: 두 끝이 반원이다(도미노·긴 구멍 — bores.ts가 찾는다). end(569차): 트이지 않은 끝만 반원이다 */
  round?: true | 'end';
}

/** 상자의 여섯 쪽: 윤곽의 도는 차례로 옆 넷(입구의 변 · 다음 끝 · 안쪽 · 앞 끝), 아래, 위 */
const LOW = 4;
const HIGH = 5;

type SlotAsk = Pick<BoreAsk, 'wall' | 'inner' | 'outline' | 'flat' | 'high' | 'level' | 'mm'>;

/** used: 둥근 구멍이 쓴 면. hidden: 모르는 것이 있는데 모두 바깥 옆면에 닿지 않는다(넓은 면의 홈 안에서 옆으로 파고든 자리 등) */
export function slotsOf(faces: Faces, net: Net, ask: SlotAsk, used: ReadonlySet<number>, tols: Tols): { slots: Slot[]; used: Set<number>; hidden: boolean } {
  const { outline, flat, level } = ask;
  const pt = net.weld.p;
  const side = new Set(ask.wall);
  const covered = new Set(ask.inner);
  const on = partAt(outline, level);
  const xy = cached((i) => flat(pt[i]!));
  const slots: Slot[] = [];
  const out = new Set<number>();
  const seen = new Set<number>(used);
  let [within, reaching] = [false, false];
  for (const seed of ask.inner) {
    if (seen.has(seed)) continue;
    seen.add(seed);
    const body = new Set([seed]);
    /** 윤곽에 닿은 변: 두 끝과 토막 */
    const mouth: [number, number, number][] = [];
    let ok = true;
    // 이어진 면을 끝까지 모은다(중간에 틀린 것을 알아도 — 다른 면에서 다시 모으지 않게)
    for (const f of body)
      eachEdge(net, f, (i, j, _, g) => {
        if (body.has(g)) return;
        const [p, q] = [xy(i), xy(j)];
        const part = side.has(g) ? on([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]) : -1;
        if (part >= 0) mouth.push([i, j, part]);
        else if (!seen.has(g) && (side.has(g) || covered.has(g))) {
          seen.add(g);
          body.add(g);
        } else ok = false;
      });
    const slot = ok && mouth.length ? boxOf(faces, net, [...body], mouth, ask, xy, tols) : null;
    if (!slot) {
      if (mouth.length) reaching = true;
      else within = true;
      continue;
    }
    slots.push(slot);
    for (const f of body) out.add(f);
  }
  return { slots, used: out, hidden: within && !reaching };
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

/** 바닥의 테두리가 한쪽 끝만 둥근 홈의 것인가: 나란한 곧은 줄 둘, 트인 끝의 줄, 바깥으로 볼록한 반원. q: 바닥에서 본 자리(길이 방향, 높이) */
function endOf(faces: Faces, net: Net, floor: readonly number[], q: (i: number) => P2, on: (i: number) => boolean, { level, mm }: SlotAsk, { tol, roundTol }: Tols): Omit<End, 'k' | 'floor'> | null {
  const tri: number[] = [];
  for (const f of floor) for (let t = faces.start[f]!; t < faces.start[f]! + faces.count[f]!; t++) for (const p of faces.tri(faces.item[f]!, t)) tri.push(net.weld.id(p, false));
  const loops = rings(tri, q, tol);
  if (loops?.length !== 1) return null;
  const fits = new Map<number, Fit>();
  const fit = (c: number | undefined): Fit | undefined => {
    if (c === undefined) return undefined;
    let x = fits.get(c);
    if (!x) fits.set(c, (x = fitCurve(net.curves[c]!, on, q, roundTol)));
    return x;
  };
  const ring = traced(loops[0]!, q, (i, j) => net.curve.get(edgeKey(i, j)), fit, { tol, roundTol });
  guessRounds([ring], mm, roundTol);
  const { parts } = ring;
  const k = parts.findIndex((p) => p.round);
  if (parts.length !== 4 || k < 0 || parts.some((p, i) => i !== k && p.round)) return null;
  const { a, b, round } = parts[k]!;
  const { c, r, sweep } = round!;
  const [x, y, z] = [1, 2, 3].map((n) => parts[(k + n) % 4]!) as [(typeof parts)[0], (typeof parts)[0], (typeof parts)[0]];
  const near = (u: number, v: number): boolean => Math.abs(u - v) <= level;
  // 반원이면 두 끝이 가운데의 바로 위아래에 있다. 도는 쪽이 고리와 다르면 안으로 파인 것이다
  if (!near(Math.abs(a[1] - b[1]), 2 * r) || !near(a[0], c[0]) || !near(b[0], c[0]) || sweep * ring.size <= 0) return null;
  if (!near(x.a[1], x.b[1]) || !near(z.a[1], z.b[1]) || !near(y.a[0], y.b[0])) return null;
  return { along: c[0], z: c[1], r, dir: c[0] > y.a[0] ? 1 : -1 };
}

/** 모은 면이 상자 하나(569차: 또는 한 끝이 반원 기둥인 상자)를 이루나 */
function boxOf(faces: Faces, net: Net, body: readonly number[], mouth: readonly (readonly [number, number, number])[], ask: SlotAsk, xy: (i: number) => P2, tols: Tols): Slot | null {
  const { outline, high, level } = ask;
  const { a: o, b: e } = outline[mouth[0]![2]]!;
  const l = gap(o, e);
  const [tx, ty] = [(e[0] - o[0]) / l, (e[1] - o[1]) / l];
  /** 변을 따라간 자리 · 안으로 들어간 거리 · 높이 */
  const at = (i: number): [number, number, number] => {
    const [x, y] = [xy(i)[0] - o[0], xy(i)[1] - o[1]];
    return [x * tx + y * ty, y * tx - x * ty, high(net.weld.p[i]!)];
  };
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
    for (let k = 0; k < 4 && !end; k++) {
      const floor = body.filter((_, i) => flats[i]! >> k & 1);
      if (!floor.length) continue;
      const got = endOf(faces, net, floor, cached((i): P2 => [at(i)[k % 2], at(i)[2]]), (i) => (sides(i) >> k & 1) === 1, ask, tols);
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
  const long = (k: number): number => (k % 2 ? d1 - d0 : s1 - s0);
  const edge = (k: number): number => {
    const { a, b } = outline[open[k]!]!;
    return gap(a, b);
  };
  const through = free.length === 2 && free[1]! - free[0]! === 2;
  if (end && (free.length !== 2 || through)) return null;
  // 홈이 난 변: 한쪽 끝이 둥글면 그 둥근 모양이 보이는 변, 셋이 트였으면 막힌 쪽의 맞은편, 아니면 긴 쪽(같으면 긴 변, 그것도 같으면 앞 토막)
  const k = end ? (end.floor + 2) % 4 : free.length === 3 ? ([0, 1, 2, 3].find((x) => open[x] === undefined)! + 2) % 4 : [...free].sort((x, y) => (Math.abs(long(x) - long(y)) > level ? long(y) - long(x) : Math.abs(edge(x) - edge(y)) > level ? edge(y) - edge(x) : open[x]! - open[y]!))[0]!;
  const corner = ([[s0, d0], [s1, d0], [s1, d1], [s0, d1]] as const).map(([s, d]): P2 => [o[0] + tx * s - ty * d, o[1] + ty * s + tx * d]);
  const c = (n: number): P2 => corner[(k + n) % 4]!;
  return { a: c(0), b: c(1), b1: c(2), a1: c(3), lo: z0, hi: z1, part: open[k]!, open: [open[(k + 3) % 4] !== undefined, open[(k + 1) % 4] !== undefined], through, ...(end ? { round: 'end' as const } : {}) };
}
