/**
 * 585차: 끝이 둥글거나 서로 만난 V홈(순수 셈). 단면이 끝에서 끝까지 고르지 않아 carves.ts의 sectionOf가 읽지 못한 것을 trenchesOf가 여기로 넘긴다.
 *
 * - V 모양의 날이 한 깊이로 지나간 자리는 줄 몇 개로 정해진다: 깊이는 가장 가까운 줄에서 멀어지는 만큼 고르게 얕아진다. 그 줄은 모형에 홈의 가장 깊은 모서리로 있다.
 *   그 모서리들을 곧게 이어지는 것끼리 묶은 것이 홈 하나하나다. 십자는 둘, T자도 둘, 네모 둘레는 넷이다.
 * - 이어진 면이 하나도 빠짐없이 다음 넷 가운데 하나여야 한다: 어느 홈의 벽(모두 폭과 깊이가 같다), 줄의 끝이나 꺾인 데를 도는 날의 원뿔, 홈에 직각으로 선 끝.
 *   하나라도 아니면(깊이나 날의 각이 바뀌는 것, 끝이 비스듬히 올라오는 것, 휜 길, 다른 가공과 이어진 것) null이고 부르는 쪽이 전처럼 「있다」고만 적는다.
 * - 바닥이 평평한 것은 바닥을 떼고 벽을 늘인 그물로 바꿔 여기로 온다(586차 — flatvees.ts)
 * - 길이는 입구의 가운데 줄에서 잰다(584차와 같다). 둥근 끝은 그 끝까지, 다른 홈과 만난 데는 두 줄이 만나는 점까지다.
 * - 입구의 모양(capOf): 만난 데는 두 홈이 나누는 줄에서 나뉜다 — 모형을 위에서 본 모서리와 같다.
 * - 셈의 양: 면의 변의 수에 비례한다(면은 이웃에게서 어느 홈의 것인지를 이어받아 견준다). 한 점에서 만나는 홈끼리만 서로 견준다.
 */
import { eachEdge } from './bores';
import type { P2 } from './dxf';
import { type Faces, gap, type Net, off, type Part } from './outline';

/** 홈의 한 끝의 꼴. 적지 않은 것은 곧은 끝 */
export interface End {
  /** 날의 모양대로 둥글다(줄의 끝에서 폭의 절반만큼 더 간다) */
  round?: true;
  /** 다른 홈과 만났다 */
  met?: true;
  /** 입구의 두 모퉁이가 줄의 끝에서 더 나간 거리(폭의 절반의 배). 끝에서 바깥을 볼 때 오른쪽과 왼쪽 */
  skew?: P2;
  /** 만난 데의 바깥쪽을 둥글게 도는 각(라디안). skew와 같은 차례 */
  bend?: P2;
}
/** 줄 하나로 정해지는 홈. a–b: 줄의 두 끝 */
export interface Vee {
  a: P2;
  b: P2;
  ends: [End, End];
  /** 두 끝이 모두 판의 끝으로 트였다 */
  across: boolean;
}

/** 원으로 볼 가장 적은 토막 수와, 꺾인 것으로 볼 가장 작은 각(이보다 작게 꺾여 이어진 것은 휜 길을 나눈 것이다 — 팔각형은 45°) */
const SIDES = 8;
const BENT = (41 * Math.PI) / 180;
const minus = (a: P2, b: P2): P2 => [a[0] - b[0], a[1] - b[1]];
const inner = (a: P2, b: P2): number => a[0] * b[0] + a[1] * b[1];

/** 줄 하나와 그 끝 */
interface Line {
  a: P2;
  e: P2;
  long: number;
  /** 두 끝의 점 번호 */
  tips: [number, number];
}
/** 면이 무엇인가: 홈 k의 벽(side: 줄의 왼쪽 1, 오른쪽 −1), 점 at을 도는 원뿔, 홈 k의 끝(end)에 곧게 선 면 */
type Label = { k: number; side: 1 | -1 } | { at: number } | { k: number; end: 0 | 1 };

/**
 * 이어진 면(body)이 V 모양의 날이 한 깊이로 지나간 줄들인가. flat: 평면의 자리, deepAt: 겉면에서의 깊이, ways: 바깥 옆면에 닿은 변(두 끝과 윤곽의 토막, 그 변이 난 면), lean: 그 토막 가운데 비스듬한 면의 것
 */
export function veesOf(faces: Faces, net: Net, body: ReadonlySet<number>, { flat, deepAt, near: level, ways, lean, area = (f) => faces.area[f]! }: { flat: (v: number) => P2; deepAt: (v: number) => number; near: number; /** 586차: 바닥을 떼고 늘인 벽의 넓이(flatvees.ts) */ area?: (f: number) => number; ways: readonly (readonly [i: number, j: number, part: number, f?: number])[]; lean: ReadonlySet<number> }): { lines: Vee[]; wide: number; deep: number } | null {
  // 깊이가 꼭 0.1 mm 다른 것이 놓인 자리에 따라 갈리지 않게 허용치를 딱 떨어지는 값에서 비켜 둔다
  const near = 0.93 * level;
  let deep = 0;
  for (const f of body) for (const v of net.rim.get(f)!) deep = Math.max(deep, deepAt(v));
  if (deep < 3 * near) return null;
  const low = (v: number): boolean => deepAt(v) >= deep - near;
  // 가장 깊은 모서리들. 원·호의 토막이면 휜 길이다
  const links = new Map<number, { to: number; key: number }[]>();
  const along = new Map<number, [i: number, j: number]>();
  let ok = true;
  for (const f of body) {
    if (net.rim.get(f)!.every(low)) return null;
    eachEdge(net, f, (i, j, key, g) => {
      if (!body.has(g) || along.has(key) || !low(i) || !low(j)) return;
      if (net.curve.has(key)) ok = false;
      along.set(key, [i, j]);
      for (const [v, to] of [[i, j], [j, i]] as const) {
        const l = links.get(v);
        if (l) l.push({ to, key });
        else links.set(v, [{ to, key }]);
      }
    });
  }
  if (!ok || !along.size) return null;
  /** 점에서 만나는 모서리 가운데 key를 곧게 잇는 것 */
  const ahead = (v: number, from: number, key: number): { to: number; key: number } | null => {
    const u = minus(flat(v), flat(from));
    const l = Math.hypot(...u);
    let best: { to: number; key: number } | null = null;
    let least = Infinity;
    for (const x of links.get(v)!) {
      const w = minus(flat(x.to), flat(v));
      const m = Math.hypot(...w);
      if (x.key === key || inner(u, w) <= 0) continue;
      const slip = (Math.abs(u[0] * w[1] - u[1] * w[0]) / (l * m)) * Math.min(l, m);
      if (slip <= near && slip < least) [best, least] = [x, slip];
    }
    return best;
  };
  const lines: Line[] = [];
  const of = new Map<number, number>();
  /** 줄의 끝인 점 → 거기서 끝나는 줄들 */
  const tips = new Map<number, { k: number; end: 0 | 1 }[]>();
  for (const [key, [i, j]] of along) {
    if (of.has(key)) continue;
    const chain = [i, j];
    of.set(key, lines.length);
    for (const back of [false, true]) {
      if (back) chain.reverse();
      for (let last = key; ; ) {
        const x = ahead(chain.at(-1)!, chain.at(-2)!, last);
        if (!x || of.has(x.key)) break;
        of.set(x.key, lines.length);
        chain.push(x.to);
        last = x.key;
      }
    }
    const [p, q] = [chain[0]!, chain.at(-1)!];
    const [a, b] = [flat(p), flat(q)];
    const long = gap(a, b);
    if (long < 3 * near || chain.some((v) => off(flat(v), a, b) > near)) return null;
    for (const [v, end] of [[p, 0], [q, 1]] as const) {
      const l = tips.get(v);
      if (l) l.push({ k: lines.length, end });
      else tips.set(v, [{ k: lines.length, end }]);
    }
    lines.push({ a, e: [(b[0] - a[0]) / long, (b[1] - a[1]) / long], long, tips: [p, q] });
  }
  /** 줄 k에서 본 자리: 길이 방향, 왼쪽으로 떨어진 거리 */
  const seen = ({ a, e }: Line, p: P2): P2 => {
    const d = minus(p, a);
    return [inner(d, e), d[1] * e[0] - d[0] * e[1]];
  };
  // 입구의 폭의 절반: 모든 홈의 두 벽이 같아야 한다(날이 하나다)
  let [least, most] = [Infinity, 0];
  const wall = new Map<number, Label>();
  const wide = lines.map(() => [false, false]);
  for (const f of body)
    eachEdge(net, f, (_i, _j, key) => {
      const k = of.get(key);
      if (k === undefined) return;
      const spots = net.rim.get(f)!.map((v) => [seen(lines[k]!, flat(v))[1], deepAt(v)] as const);
      const side = spots.reduce((m, [x]) => (Math.abs(x) > Math.abs(m) ? x : m), 0) > 0 ? 1 : -1;
      wall.set(f, { k, side });
      for (const [x, t] of spots) if (t <= near) {
        [least, most] = [Math.min(least, side * x), Math.max(most, side * x)];
        wide[k]![side > 0 ? 1 : 0] = true;
      }
    });
  const half = (least + most) / 2;
  // 한쪽 벽이 입구까지 가지 못한 홈(판의 끝에 걸쳐 판 것 등)은 폭이 하나가 아니다. 폭이 0.1 mm만 달라도 가운데 값을 적지 않는다
  if (!(least > near) || most - least > near / 2 || wide.some((x) => x.includes(false))) return null;
  const steep = Math.hypot(half, deep);
  const outside = new Set(ways.flatMap(([i, j]) => [i, j]));
  const opened = (v: number): boolean => outside.has(v);

  /** 한 점에서 만나는 모서리들의 방향(돌아가는 차례) */
  const fans = new Map<number, number[]>();
  const fan = (v: number): number[] => {
    let l = fans.get(v);
    if (!l) fans.set(v, (l = links.get(v)!.map(({ to }) => { const d = minus(flat(to), flat(v)); return Math.atan2(d[1], d[0]); }).sort((x, y) => x - y)));
    return l;
  };
  const FULL = 2 * Math.PI;
  /** 줄의 끝에서 바깥을 볼 때 오른쪽과 왼쪽의, 다음 홈까지의 각. 혼자면 한 바퀴 */
  const around = ({ e, tips: t }: Line, end: 0 | 1): P2 => {
    const mine = Math.atan2(end ? -e[1] : e[1], end ? -e[0] : e[0]);
    const l = fan(t[end]).map((x) => (((x - mine) % FULL) + FULL) % FULL).filter((x) => x > 1e-6 && x < FULL - 1e-6);
    return l.length ? [l.reduce((m, x) => Math.min(m, x)), FULL - l.reduce((m, x) => Math.max(m, x))] : [FULL, FULL];
  };
  const turns = lines.map((x) => [around(x, 0), around(x, 1)] as const);
  for (const [v, l] of links) if (l.length === 2 && tips.get(v)?.length === 2) {
    const { k, end } = tips.get(v)![0]!;
    if (Math.abs(turns[k]![end][0] - Math.PI) < BENT) return null;
  }

  /** 끝마다: 벽이 줄의 끝을 지나 뻗었나(오른쪽·왼쪽), 점마다: 원뿔이 덮은 넓이, 끝마다: 곧게 선 면의 넓이 */
  const beyond = lines.map(() => [[false, false], [false, false]] as [[boolean, boolean], [boolean, boolean]]);
  const swept = new Map<number, number>();
  const stood = new Map<string, number>();
  /** 홈마다 왼쪽과 오른쪽의 입구가 줄의 어디부터 어디까지인가 */
  const mouth = lines.map(() => [[Infinity, -Infinity], [Infinity, -Infinity]] as [P2, P2]);
  const isWall = (k: number, side: 1 | -1, f: number): boolean => {
    const line = lines[k]!;
    const past: [k: 0 | 1, i: 0 | 1][] = [];
    const lips: number[] = [];
    for (const v of net.rim.get(f)!) {
      const [s, w] = seen(line, flat(v));
      const x = side * w;
      if (x < -near || (Math.abs(deepAt(v) - deep * (1 - x / half)) * half) / steep > near) return false;
      if (deepAt(v) <= near) lips.push(s);
      const end = s < 0 ? 0 : 1;
      const over = end ? s - line.long : -s;
      if (over <= near || opened(line.tips[end])) continue;
      // 끝에서 바깥을 볼 때: 뒤쪽 끝에서는 왼쪽 벽이 왼쪽, 앞쪽 끝에서는 오른쪽이다
      const i = (side > 0) === (end === 1) ? 1 : 0;
      const by = turns[k]![end][i];
      if (by <= Math.PI || by >= FULL - 1e-6 || over > x * -(1 / Math.tan(by / 2)) + near) return false;
      past.push([end, i]);
    }
    for (const [end, i] of past) beyond[k]![end][i] = true;
    const m = mouth[k]![side > 0 ? 0 : 1];
    for (const s of lips) [m[0], m[1]] = [Math.min(m[0], s), Math.max(m[1], s)];
    return true;
  };
  const isCone = (at: number, f: number): boolean => {
    const p = flat(at);
    const rim = net.rim.get(f)!;
    for (const v of rim) if (((gap(flat(v), p) - half * (1 - deepAt(v) / deep)) * deep) / steep > near) return false;
    // 면이 놓인 평면이 날의 끝을 지나고, 거기서 원에 내접하거나 접한다
    const q = plane(rim.map((v) => { const d = minus(flat(v), p); return [d[0], d[1], deep - deepAt(v)]; }));
    if (!q || Math.abs(q.d) > near || Math.abs(q.up) < 1e-6) return false;
    const r = (deep * Math.abs(q.up)) / Math.hypot(q.x, q.y);
    if (!(r <= half + near) || r < half * Math.cos(Math.PI / SIDES) - near) return false;
    swept.set(at, (swept.get(at) ?? 0) + area(f) * Math.abs(q.up));
    return true;
  };
  const isEnd = (k: number, end: 0 | 1, f: number): boolean => {
    const line = lines[k]!;
    if (net.rim.get(f)!.some((v) => { const [s, w] = seen(line, flat(v)); return Math.abs(s - (end ? line.long : 0)) > near || Math.abs(w) > half + near; })) return false;
    const key = `${k},${end}`;
    stood.set(key, (stood.get(key) ?? 0) + area(f));
    return true;
  };
  for (const [f, x] of wall) if (!('side' in x) || !isWall(x.k, x.side, f)) return null;
  const done = new Map(wall);
  for (const [f, mine] of done)
    eachEdge(net, f, (_i, _j, _key, g) => {
      if (!body.has(g) || done.has(g)) return;
      // 원뿔부터 본다: 잘게 나눈 원의 첫 토막은 벽의 평면에서 허용치만큼도 벗어나지 않는다
      for (const at of new Set([...('at' in mine ? [mine.at] : []), ...net.rim.get(g)!.filter((v) => tips.has(v))])) if (isCone(at, g)) return void done.set(g, { at });
      if ('side' in mine && isWall(mine.k, mine.side, g)) return void done.set(g, mine);
      if ('k' in mine) for (const end of [0, 1] as const) if (isEnd(mine.k, end, g)) return void done.set(g, { k: mine.k, end });
    });
  if (done.size < body.size) return null;

  /** 비스듬한 면 하나가 줄 k의 두 벽을 함께 자른 끝인가 */
  const leaning = new Map<number, [part: number, x: Label][]>();
  for (const [i, j, part, f = -1] of ways) if (lean.has(part) && done.has(f)) for (const v of [i, j]) leaning.set(v, [...(leaning.get(v) ?? []), [part, done.get(f)!]]);
  const sliced = (k: number, v: number): boolean => {
    const [left, right] = [1, -1].map((side) => new Set((leaning.get(v) ?? []).flatMap(([part, x]) => ('side' in x && x.k === k && x.side === side ? [part] : [])))) as [Set<number>, Set<number>];
    return [...left].some((part) => right.has(part));
  };
  /** 판의 끝으로 트인 끝에서 입구의 두 모퉁이가 줄의 끝(tip)에서 더 나간 거리(폭의 절반의 배): 바깥을 볼 때 오른쪽과 왼쪽 */
  const lips = (k: number, end: 0 | 1, tip: number): P2 => {
    const [left, right] = mouth[k]!.map((m) => (end ? m[1] - tip : tip - m[0])) as P2;
    return (end ? [right, left] : [left, right]).map((v) => (Math.abs(v) <= near ? 0 : v / half)) as P2;
  };
  const out: Vee[] = [];
  for (const [k, line] of lines.entries()) {
    const tip: P2 = [0, line.long];
    const ends: End[] = [];
    for (const end of [0, 1] as const) {
      const v = line.tips[end];
      const by = turns[k]![end];
      const alone = links.get(v)!.length === 1;
      // 비스듬한 면으로 트인 끝은 입구의 두 모퉁이의 가운데까지다. 다른 홈과 만난 데면 줄이 만나는 점까지다
      if (alone && sliced(k, v)) tip[end] += ((end ? 1 : -1) * half * lips(k, end, tip[end]).reduce((s, x) => s + x, 0)) / 2;
      const cone = swept.get(v) ?? 0;
      const face = stood.get(`${k},${end}`) ?? 0;
      if (opened(v)) {
        if (cone || face) return null;
        const skew = lips(k, end, tip[end]);
        // 입구가 줄의 끝에서 멀리 벗어나면(판의 끝을 따라 비스듬히 걸친 홈) 끝이 어디인지 하나로 말할 수 없다
        if (skew.some((x) => Math.abs(x) > 4)) return null;
        ends.push({ ...(alone ? {} : { met: true }), ...(skew.some(Boolean) ? { skew } : {}) });
      } else if (alone) {
        // 반원이거나 곧은 끝이거나 — 일부만 그런 것은 모르는 꼴이다. 반원은 팔각형에서 원의 0.9배다
        const [round, flatEnd] = [cone > 0.88 * (Math.PI / 2) * half * half && cone < 1.02 * (Math.PI / 2) * half * half + near * half, Math.abs(face - half * deep) <= 2 * near * (half + deep)];
        if (round === flatEnd || (round ? face : cone)) return null;
        ends.push(round ? { round: true } : {});
      } else {
        const wedge = by.reduce((m, x) => Math.max(m, x), 0) - Math.PI;
        const full = (wedge / 2) * half * half;
        if (cone && (wedge <= 0 || cone < 0.88 * full - near * half || cone > 1.02 * full + near * half)) return null;
        ends.push(shaped(by, beyond[k]![end], cone ? wedge / 2 : 0));
      }
    }
    // 두 끝에서 들어온 모퉁이가 엇갈리면 입구를 그릴 수 없다
    for (const side of [0, 1] as const) if (tip[1] - tip[0] + half * ((ends[0]!.skew?.[side] ?? 0) + (ends[1]!.skew?.[1 - side] ?? 0)) < -near) return null;
    const [a, b] = tip.map((s): P2 => [line.a[0] + line.e[0] * s, line.a[1] + line.e[1] * s]) as [P2, P2];
    out.push({ a, b, ends: ends as [End, End], across: line.tips.every(opened) });
  }
  return { lines: out, wide: 2 * half, deep };
}
/** 만난 끝의 꼴. by: 오른쪽과 왼쪽의 다음 홈까지의 각, past: 벽이 줄의 끝을 지나 두 홈이 나누는 줄까지 뻗었나, bend: 바깥쪽을 둥글게 도는 각 */
function shaped(by: P2, past: readonly boolean[], bend: number): End {
  const skew = by.map((x, i) => (x < Math.PI - 1e-6 || past[i] ? -1 / Math.tan(x / 2) : 0)) as P2;
  return { met: true, skew, ...(bend ? { bend: by.map((x) => (x > Math.PI + 1e-6 ? bend : 0)) as P2 } : {}) };
}
/** 점들이 놓인 평면: 길이가 1인 수직(x, y, up)과 원점에서의 거리 */
function plane(pts: readonly (readonly number[])[]): { x: number; y: number; up: number; d: number } | null {
  // 고리의 변(둘씩)이 두르는 넓이. 변의 차례와 상관없이 가장 먼 세 점에서 낸다
  const a = pts[0]!;
  let b = a;
  let far = 0;
  const from = (p: readonly number[], q: readonly number[]): [number, number, number] => [p[0]! - q[0]!, p[1]! - q[1]!, p[2]! - q[2]!];
  for (const p of pts) { const l = Math.hypot(...from(p, a)); if (l > far) [b, far] = [p, l]; }
  let n: [number, number, number] = [0, 0, 0];
  let most = 0;
  const u = from(b, a);
  for (const p of pts) {
    const w = from(p, a);
    const c: [number, number, number] = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const l = Math.hypot(...c);
    if (l > most) [n, most] = [c, l];
  }
  if (!most) return null;
  const [x, y, up] = n.map((v) => v / most) as [number, number, number];
  return { x, y, up, d: x * a[0]! + y * a[1]! + up * a[2]! };
}

/** 홈의 줄과 폭, 두 끝(없으면 둘 다 곧다) */
export interface Run {
  a: P2;
  b: P2;
  wide: number;
  ends?: readonly [End, End];
}
interface Cap {
  p: P2;
  end: End;
  first: P2;
  last: P2;
  parts: Part[];
}
/** 두 끝의 테두리: 앞쪽 끝(b)과 뒤쪽 끝(a). 저마다 바깥을 볼 때의 오른쪽 모퉁이에서 왼쪽 모퉁이로(반시계) */
function capsOf({ a, b, wide, ends }: Run): [Cap, Cap] {
  const l = gap(a, b);
  const e: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const h = wide / 2;
  const tiny = 1e-3 * wide;
  return ([[b, e, ends?.[1]], [a, [-e[0], -e[1]], ends?.[0]]] as const).map(([p, o, end = {}]): Cap => {
    /** 끝에서 바깥으로 s, 왼쪽으로 w만큼(폭의 절반의 배) */
    const at = (s: number, w: number): P2 => [p[0] + (o[0] * s - o[1] * w) * h, p[1] + (o[1] * s + o[0] * w) * h];
    const { skew: [s0, s1] = [0, 0], bend: [t0, t1] = [0, 0] } = end;
    const arc = (from: P2, to: P2, sweep: number): Part => ({ a: from, b: to, round: { c: p, r: h, sweep } });
    const [first, last] = [at(s0, -1), at(s1, 1)];
    if (end.round) return { p, end, first, last, parts: [arc(first, last, Math.PI)] };
    const parts: Part[] = [];
    let now = first;
    if (t0) {
      now = at(Math.sin(t0), -Math.cos(t0));
      parts.push(arc(first, now, t0));
    }
    const then = t1 ? at(Math.sin(t1), Math.cos(t1)) : last;
    if (off(p, now, then) > tiny) {
      parts.push({ a: now, b: p });
      now = p;
    }
    parts.push({ a: now, b: then });
    if (t1) parts.push(arc(then, last, t1));
    return { p, end, first, last, parts };
  }) as [Cap, Cap];
}
/** 홈의 입구의 테두리의 토막들(반시계). 첫째는 줄의 오른쪽에서 a쪽에서 b쪽으로 가는 곧은 줄이다 */
export function veeRim(x: Run): Part[] {
  const [far, back] = capsOf(x);
  const tiny = 1e-6 * x.wide;
  return [{ a: back.last, b: far.first }, ...far.parts, { a: far.last, b: back.first }, ...back.parts].filter((p) => gap(p.a, p.b) > tiny);
}
/** 입구의 테두리를 따라가는 점들(둥근 데는 잘게)을 홈의 폭이 across인 깊이로 옮긴 것. 점의 수는 깊이와 상관없다 */
export function veeLoop(x: Run, across = x.wide): P2[] {
  const k = across / x.wide;
  return capsOf(x).flatMap(({ p, first, parts }) =>
    [first, ...parts.flatMap(({ b, a, round }): P2[] => {
      const n = round ? Math.max(1, Math.ceil(round.sweep / (Math.PI / 8) - 1e-6)) : 1;
      const t = round ? Math.atan2(a[1] - p[1], a[0] - p[0]) : 0;
      return [...Array.from({ length: n - 1 }, (_, i): P2 => [p[0] + round!.r * Math.cos(t + (round!.sweep * (i + 1)) / n), p[1] + round!.r * Math.sin(t + (round!.sweep * (i + 1)) / n)]), b];
    })].map((q): P2 => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]));
}
/** 견줄 자리: 입구의 네 모퉁이와 둥근 끝의 끝. 모퉁이에는 그 끝의 꼴을 붙인다 */
export const veeSpots = (x: Run): { p: P2; kind: string }[] =>
  capsOf(x).flatMap(({ p, end, first, last }) => {
    const kind = (i: 0 | 1): string => (end.round ? ' round' : end.bend?.[i] ? ' bend' : '');
    return [{ p: first, kind: kind(0) }, { p: last, kind: kind(1) }, ...(end.round ? [{ p: [p[0] + (first[1] - p[1]) * -1, p[1] + (first[0] - p[0])] as P2, kind: ' tip' }] : [])];
  });
/** 평면의 점이 줄에서 떨어진 거리의 갑절: 홈의 폭이 이보다 넓은 깊이까지 파였다. 입구(veeLoop) 안의 점에만 쓴다 */
export function veeAway({ a, b, ends }: Run, c: P2): number {
  const l = gap(a, b);
  const e: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const d = minus(c, a);
  const [s, w] = [inner(d, e), d[1] * e[0] - d[0] * e[1]];
  const k = s < 0 ? 0 : 1;
  const over = k ? s - l : -s;
  const end = ends?.[k];
  // 둥근 끝 너머는 줄의 끝에서 잰다(끝에서 바깥을 볼 때 왼쪽은 앞쪽 끝에서 줄의 왼쪽이다)
  return 2 * (over > 0 && (end?.round || end?.bend?.[(w > 0) === (k === 1) ? 1 : 0]) ? Math.hypot(w, over) : Math.abs(w));
}
/** 홈의 길이: 입구의 가운데 줄에서, 둥근 끝은 그 끝까지 */
export const veeLong = ({ a, b, wide, ends }: Run): number => gap(a, b) + (wide / 2) * (ends?.filter((x) => x.round).length ?? 0);
/** 홈의 가운데(입구의 두 끝의 가운데) */
export function veeMid({ a, b, wide, ends }: Run): P2 {
  const l = gap(a, b);
  const by = ((wide / 4) * ((ends?.[1].round ? 1 : 0) - (ends?.[0].round ? 1 : 0))) / l;
  return [(a[0] + b[0]) / 2 + (b[0] - a[0]) * by, (a[1] + b[1]) / 2 + (b[1] - a[1]) * by];
}
