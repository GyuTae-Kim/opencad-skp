/**
 * 586차: 바닥이 평평한 V홈이 둥글게 끝나거나 서로 만난 것(순수 셈). 끝이 평평한 날은 끝이 뾰족한 날이 더 깊이 들어간 것의 아랫부분을 자른 것과 같다.
 *
 * - 바닥을 떼고 벽을 한 점까지 늘인 그물을 지어 뾰족한 V홈을 읽는 셈(vees.ts)에 그대로 넘긴다. 바닥의 점은 이웃한 두 변을 바닥의 폭의 절반만큼 안으로 옮긴 줄이 만나는 데로 간다. 둥글게 도는 데의 점들은 그 앞뒤의 곧은 두 변에서 낸 원의 가운데로 모인다
 * - 바닥의 폭은 가장 긴 변과 나란히 마주 보는 가장 가까운 변까지다. 폭이 고르지 않거나 다른 꼴이면 늘인 벽이 한 줄에서 만나지 않으므로 vees.ts가 거른다(그러면 전처럼 「있다」고만 적는다)
 * - 바닥이 비스듬한 바깥 옆면으로 트인 것은 하지 않는다(바닥과 입구에서 끝의 자리가 다르다)
 * - 셈의 양: 바닥의 변의 수에 비례한다(줄 위의 점은 칸에 나눠 찾는다)
 */
import type { P2 } from './dxf';
import { edgeKey, type Faces, gap, type Net, off, push, Weld } from './outline';
import { eachEdge } from './bores';
import { veesOf } from './vees';

type Ask = Parameters<typeof veesOf>[3];
type V3 = [number, number, number];
const less = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const dot = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];
const cross = (a: P2, b: P2): number => a[0] * b[1] - a[1] * b[0];
/** 판의 끝에 놓인 변의 토막 번호(윤곽의 토막은 0부터다) */
const ALONE = -2;
/** 원의 토막으로 볼 가장 큰 꺾임(팔각형까지) */
const STEP = (46 * Math.PI) / 180;

/** 바닥의 둘레의 변 하나. e: 방향, n: 바닥 쪽, by: 가운데 줄까지 옮길 거리(곧게 선 끝이나 트인 끝은 0) */
interface Side {
  i: number;
  j: number;
  e: P2;
  n: P2;
  long: number;
  by: number;
  /** 그 변에 선 벽 */
  f: number;
}

/** faces: 홈의 것으로 읽은 면들, beside: 날이 판의 끝을 따라 반쪽만 지나간 비스듬한 바깥 옆면 */
export function flatVees(faces: Faces, net: Net, body: ReadonlySet<number>, ask: Ask): (NonNullable<ReturnType<typeof veesOf>> & { foot: number; faces: number[]; beside: number[] }) | null {
  const { flat, deepAt, near, ways, lean } = ask;
  let deep = 0;
  for (const f of body) for (const v of net.rim.get(f)!) deep = Math.max(deep, deepAt(v));
  const floors = new Set([...body].filter((f) => net.rim.get(f)!.every((v) => deepAt(v) >= deep - near)));
  if (!floors.size || deep < 3 * near) return null;

  // 바닥의 둘레: 벽이 비스듬하면 옮길 변이다
  const sides: Side[] = [];
  let ok = true;
  /** 변에서 바깥으로 가장 멀리 간 벽의 점까지 */
  const reach = (g: number, a: P2, n: P2): number => net.rim.get(g)!.reduce((m, v) => Math.max(m, -dot(less(flat(v), a), n)), 0);
  for (const f of floors) {
    const rim = net.rim.get(f)!;
    let turn = 0;
    for (let k = 0; k < rim.length; k += 2) turn += cross(flat(rim[k]!), flat(rim[k + 1]!));
    eachEdge(net, f, (i, j, _key, g) => {
      if (floors.has(g)) return;
      const [a, b] = [flat(i), flat(j)];
      const long = gap(a, b);
      if (g < 0 || !long || (!body.has(g) && net.rim.get(g)!.some((v) => off(flat(v), a, b) > near))) return void (ok = false);
      const e: P2 = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
      const n: P2 = turn > 0 ? [-e[1], e[0]] : [e[1], -e[0]];
      sides.push({ i, j, e, n, long, f: g, by: body.has(g) && reach(g, a, n) > near ? 1 : 0 });
    });
  }
  const main = sides.reduce<Side | null>((m, x) => (x.by && (!m || x.long > m.long) ? x : m), null);
  if (!ok || !main) return null;
  // 바닥의 폭과, 가장 긴 변의 벽이 깊이마다 벌어지는 폭
  const from = flat(main.i);
  const foot = sides.reduce((m, x) => {
    const [p, q] = [less(flat(x.i), from), less(flat(x.j), from)];
    const [s, t] = [dot(p, main.e), dot(q, main.e)];
    const away = dot(p, main.n);
    return x.by && dot(x.e, main.e) < -0.9999 && away > near && Math.min(Math.max(s, t), main.long) - Math.max(Math.min(s, t), 0) > near ? Math.min(m, away) : m;
  }, Infinity);
  const wide = reach(main.f, from, main.n);
  const h = foot / 2;
  if (!(foot < Infinity)) return null;
  for (const x of sides) x.by *= h;
  const more = (h * deep) / wide;

  // 바닥의 점마다 옮긴 자리. 원의 토막(짧은 변)이 이어진 데는 그 앞뒤의 긴 두 변에서 낸 한 점으로 모은다
  const next = new Map(sides.map((x) => [x.i, x]));
  if (next.size < sides.length) return null;
  const small = 2 * h * Math.sin(STEP / 2) + near;
  const long = (x: Side): boolean => !x.by || x.long > small;
  const spots = new Weld(near);
  const base = net.weld.p.length;
  const to = new Map<number, number>();
  const put = (l: readonly number[], q: P2): void => {
    const id = base + spots.id([q[0], q[1], 0]);
    for (const v of l) to.set(v, id);
  };
  const moved = (v: number, { n, by }: Side): P2 => [flat(v)[0] + n[0] * by, flat(v)[1] + n[1] * by];
  for (const x of sides) {
    if (!long(x)) continue;
    const run = [x.j];
    let y = next.get(x.j);
    while (y && !long(y) && run.length <= sides.length) {
      run.push(y.j);
      y = next.get(y.j);
    }
    if (!y || !long(y)) return null;
    const [p, q] = [moved(x.j, x), moved(run.at(-1)!, y)];
    const turn = cross(x.e, y.e);
    if (Math.abs(turn) > (run.length > 1 ? 0.1 : 1e-3)) {
      // 옮긴 두 줄이 만나는 데
      const t = cross(less(q, p), y.e) / turn;
      put(run, [p[0] + x.e[0] * t, p[1] + x.e[1] * t]);
    } else if (run.length < 2) put(run, p);
    else if (dot(x.e, y.e) < 0 && gap(p, q) <= 3 * near) put(run, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]);
    else return null;
  }
  if (to.size < next.size) return null;
  const spot = (v: number): P2 => (v < base ? flat(v) : (spots.p[v - base]!.slice(0, 2) as P2));
  const down = (v: number): number => (v < base ? deepAt(v) : deep + more);

  // 옮긴 변 위에 놓인 다른 점에서 변을 나눈다(맞은편 벽의 변과 짝이 맞게)
  const walls = [...body].filter((f) => !floors.has(f));
  const lines = sides.reduce((s, x) => s + x.long, 0) / sides.length;
  const cells = new Map<string, number[]>();
  const cell = (p: P2): P2 => [Math.floor(p[0] / lines), Math.floor(p[1] / lines)];
  spots.p.forEach((p, k) => {
    const key = cell([p[0], p[1]]).join();
    const l = cells.get(key);
    if (l) l.push(base + k);
    else cells.set(key, [base + k]);
  });
  const between = (i: number, j: number): number[] => {
    const [a, b] = [spot(i), spot(j)];
    const l = gap(a, b);
    const near2 = new Set<number>();
    const n = Math.ceil(l / lines) * 2;
    for (let k = 0; k <= n; k++) {
      const [x, y] = cell([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
      for (let u = x - 1; u <= x + 1; u++) for (let w = y - 1; w <= y + 1; w++) for (const v of cells.get(`${u},${w}`) ?? []) near2.add(v);
    }
    const e: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    return [...near2].flatMap((v): [number, number][] => {
      const s = dot(less(spot(v), a), e);
      return v !== i && v !== j && s > near && s < l - near && off(spot(v), a, b) <= near ? [[v, s]] : [];
    }).sort((x, y) => x[1] - y[1]).map(([v]) => v);
  };
  const rim = new Map<number, number[]>();
  const links: Net['at'] = new Map();
  for (const f of walls) {
    const own = new Map<string, [number, number]>();
    const old = net.rim.get(f)!;
    for (let k = 0; k < old.length; k += 2) {
      const [i, j] = [to.get(old[k]!) ?? old[k]!, to.get(old[k + 1]!) ?? old[k + 1]!];
      if (i === j) continue;
      const line = i >= base && j >= base ? [i, ...between(i, j), j] : [i, j];
      for (let n = 1; n < line.length; n++) if (!own.delete(`${line[n]},${line[n - 1]}`)) own.set(`${line[n - 1]},${line[n]}`, [line[n - 1]!, line[n]!]);
    }
    // 바닥의 변에만 붙었던 둥근 끝의 세모는 줄 하나로 눌려 없어진다
    if (!own.size) continue;
    rim.set(f, [...own.values()].flat());
    for (const [i, j] of own.values()) {
      const key = edgeKey(i, j);
      if (i < base && j < base) links.set(key, net.at.get(key)!);
      else push(links, key, f);
    }
  }
  const level = (f: number, g: number): boolean => Math.abs(faces.n[f]!.reduce((k, v, i) => k + v * faces.n[g]![i]!, 0)) > 1 - 1e-6;
  /** 늘인 면의 넓이(고리의 넓이 벡터) */
  const area = (f: number): number => {
    const l = rim.get(f)!;
    const sum: V3 = [0, 0, 0];
    for (let k = 0; k < l.length; k += 2) {
      const [[a, b], [x, y]] = [spot(l[k]!), spot(l[k + 1]!)];
      const [c, z] = [down(l[k]!), down(l[k + 1]!)];
      sum[0] += (b * z - c * y) / 2;
      sum[1] += (c * x - a * z) / 2;
      sum[2] += (a * y - b * x) / 2;
    }
    return Math.hypot(...sum);
  };
  /** 판의 끝에 놓인 바닥의 변을 옮긴 것 */
  const outline = new Set<number>();
  for (const { i, j, f } of sides) {
    const [a, b] = [to.get(i)!, to.get(j)!];
    if (body.has(f) || a === b) continue;
    const line = [a, ...between(a, b), b];
    for (let k = 1; k < line.length; k++) outline.add(edgeKey(line[k - 1]!, line[k]!));
  }
  // 판의 끝을 따라 날의 반쪽만 지나간 데(접는 상자의 날개 옆)는 늘인 벽의 아랫변이 판의 끝에 놓여 짝이 없다. 그런 변만 가진 벽은 홈의 것이 아니라 비스듬한 바깥 옆면이다
  const edges = ways.flatMap(([i, j, part, f = -1]) => (floors.has(f) || !rim.has(f) ? [] : [[to.get(i) ?? i, to.get(j) ?? j, part, f] as [number, number, number, number]]));
  const beside = new Set<number>();
  const past = new Set<number>();
  const pairs = (f: number): [number, number][] => { const l = rim.get(f)!; return l.flatMap((v, k) => (k % 2 ? [] : [[v, l[k + 1]!] as [number, number]])); };
  for (const f of rim.keys()) {
    const low = pairs(f).filter(([i, j]) => i >= base && j >= base);
    const alone = low.filter(([i, j]) => links.get(edgeKey(i, j))!.length === 1);
    // 판의 끝이 아닌데 짝이 없으면 바닥의 폭이 하나가 아니다
    if (alone.some(([i, j]) => !outline.has(edgeKey(i, j)))) return null;
    for (const [i, j] of alone) edges.push([i, j, ALONE, f]);
    if (alone.length && alone.length === low.length) beside.add(f);
  }
  // 한 평면으로 이어진 조각도 함께
  for (const f of beside) for (const [i, j] of pairs(f)) for (const g of links.get(edgeKey(i, j))!) if (g !== f && rim.has(g) && !beside.has(g) && !pairs(g).some(([p, q]) => p >= base && q >= base) && level(f, g)) beside.add(g);
  for (const f of beside) for (const [i, j] of pairs(f)) for (const g of links.get(edgeKey(i, j))!) if (rim.has(g) && !beside.has(g)) {
    edges.push([i, j, ALONE - 1 - f, g]);
    past.add(ALONE - 1 - f);
  }
  const own = new Set([...rim.keys()].filter((f) => !beside.has(f)));
  const got = own.size ? veesOf(faces, { ...net, rim, at: links }, own, { flat: spot, deepAt: down, near, area, ways: edges, lean: new Set([...lean, ...past]) }) : null;
  return got && { ...got, deep, foot, faces: [...body].filter((f) => !beside.has(f)), beside: [...beside] };
}
