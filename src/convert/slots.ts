/**
 * 566차: 판 부품의 옆면에 난 네모난 홈과 구멍(뒤판·알판을 끼우는 홈, 장부 구멍)의 자리·길이·폭·깊이(순수 셈). plates.ts가 옆면에 덮인 면이 있는 판에서만, 둥근 구멍(bores.ts)을 본 다음 부른다.
 *
 * - 홈 하나: 겉면에 덮인 면에서 시작해 바깥 윤곽에 닿기까지 변으로 이어진 면들. 그 면이 모두 판의 겉면에 나란한 상자 하나의 여섯 평면 위에 있고, 면마다의 테두리가 그 상자의 모서리 위에 있어야 한다.
 *   그러면 있는 면은 상자의 그 쪽을 빈틈없이 덮고(테두리가 네모의 테두리 안에 들면 넓이는 네모 전체다), 없는 쪽은 윤곽으로 트인 쪽이다. 구멍이 하나 더 뚫렸거나 바닥이 비스듬하면 여기서 걸린다.
 * - 트인 쪽의 수로 가른다: 하나면 사방이 막힌 홈·장부 구멍, 이웃한 둘이면 한쪽 끝이 트인 홈(긴 쪽이 홈이 난 변), 마주 보는 둘이면 맞은편까지 뚫린 구멍, 셋이면 끝에서 끝까지 뚫린 홈(막힌 쪽이 바닥).
 * - 넓은 면으로도 트인 ㄴ자 턱은 여기 오지 않는다: 넓은 면에서 바닥이 보이므로 겉면에 덮인 면이 없고, 563차부터 그 면의 홈(POCKET·BACK)이다.
 * - 넣지 않은 것(한쪽 끝만 둥근 홈, V자·주먹장, 바닥에 구멍이 더 난 홈, 모퉁이를 돌아 이어진 홈, 비스듬한 끝으로 트인 홈, 휜 변의 홈)은 부르는 쪽이 「있다」고만 적는다: used에 그 면이 없다.
 */
import { type BoreAsk, eachEdge, partAt } from './bores';
import type { P2 } from './dxf';
import { cached, gap, type Net } from './outline';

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
  /** 567차: 두 끝이 반원이다(도미노·긴 구멍 — bores.ts가 찾는다) */
  round?: true;
}

/** 상자의 여섯 쪽: 윤곽의 도는 차례로 옆 넷(입구의 변 · 다음 끝 · 안쪽 · 앞 끝), 아래, 위 */
const LOW = 4;
const HIGH = 5;

type SlotAsk = Pick<BoreAsk, 'wall' | 'inner' | 'outline' | 'flat' | 'high' | 'level'>;

/** used: 둥근 구멍이 쓴 면. hidden: 모르는 것이 있는데 모두 바깥 옆면에 닿지 않는다(넓은 면의 홈 안에서 옆으로 파고든 자리 등) */
export function slotsOf(net: Net, ask: SlotAsk, used: ReadonlySet<number>): { slots: Slot[]; used: Set<number>; hidden: boolean } {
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
    const slot = ok && mouth.length ? boxOf(net, [...body], mouth, ask, xy) : null;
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

/** 모은 면이 상자 하나를 이루나 */
function boxOf(net: Net, body: readonly number[], mouth: readonly (readonly [number, number, number])[], { outline, high, level }: SlotAsk, xy: (i: number) => P2): Slot | null {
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
  const [s0, d0, z0, s1, d1, z1] = [...lo, ...hi] as [number, number, number, number, number, number];
  /** 점이 놓인 쪽들(비트) */
  const sides = (i: number): number => {
    const [s, d, z] = at(i);
    const near = (x: number, y: number): boolean => Math.abs(x - y) <= level;
    return [near(d, d0), near(s, s1), near(d, d1), near(s, s0), near(z, z0), near(z, z1)].reduce((m, x, k) => m | (x ? 1 << k : 0), 0);
  };
  const all = (1 << 6) - 1;
  const of = new Map<number, number>();
  const have = new Set<number>();
  for (const f of body) {
    const m = net.rim.get(f)!.reduce((x, v) => x & sides(v), all);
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
  // 홈이 난 변: 셋이 트였으면 막힌 쪽의 맞은편, 아니면 긴 쪽(같으면 긴 변, 그것도 같으면 앞 토막)
  const k = free.length === 3 ? ([0, 1, 2, 3].find((x) => open[x] === undefined)! + 2) % 4 : [...free].sort((x, y) => (Math.abs(long(x) - long(y)) > level ? long(y) - long(x) : Math.abs(edge(x) - edge(y)) > level ? edge(y) - edge(x) : open[x]! - open[y]!))[0]!;
  const corner = ([[s0, d0], [s1, d0], [s1, d1], [s0, d1]] as const).map(([s, d]): P2 => [o[0] + tx * s - ty * d, o[1] + ty * s + tx * d]);
  const c = (n: number): P2 => corner[(k + n) % 4]!;
  return { a: c(0), b: c(1), b1: c(2), a1: c(3), lo: z0, hi: z1, part: open[k]!, open: [open[(k + 3) % 4] !== undefined, open[(k + 1) % 4] !== undefined], through };
}
