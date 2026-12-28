/**
 * 629차: 비스듬히 끝난 판 둘을 마주 대어 네모 하나로 앉히는 셈(순수 셈, DOM 없음) — 45° 이음으로 나눈 상판의 토막들. 상판을 나누는 셈(app/topjob.ts)과 원판 배치(app/nestview.ts)가 함께 쓴다.
 * 전에는 토막마다 두른 네모로 앉혀, 두 토막의 비스듬한 끝이 저마다 세모를 버렸다.
 *
 * - 판은 그대로 두거나 반 바퀴 돌리기만 한다: 결의 쪽이 그대로이고 앞면이 위다. 좌우를 뒤집어야 맞는 둘(ㄱ자 하나를 귀에서 나눈 두 토막)은 맞물리지 않는다
 * - 네모를 먼저 끝까지 켠 다음, 비스듬한 줄 하나로 네모의 끝에서 끝까지 잘라 둘로 나눈다. 두 판은 그 줄의 두 쪽에 톱날 폭만큼 떨어져 있다
 * - 각이 조금 다른 두 끝도 된다: 줄은 한쪽 끝을 따라가고 다른 쪽은 닿지 않는 데까지만 붙인다
 * - 일의 양: 두 판의 변의 수 × 꼭짓점의 수
 */
type P2 = readonly [number, number];
export interface Seat {
  x: number;
  y: number;
  /** 반 바퀴 돌렸다 */
  half: boolean;
}
export interface Mated {
  /** 네모의 가로(윤곽의 x)와 세로 */
  size: [number, number];
  /** 두 판을 두른 네모의 왼쪽 아래 */
  seats: [Seat, Seat];
  /** 네모의 끝에서 끝까지 자르는 줄 */
  line: [x0: number, y0: number, x1: number, y1: number];
  /** 두른 네모 둘을 나란히 놓을 때보다 줄어든 길이 */
  less: number;
}
/** 비스듬한 끝으로 볼 기울기(변의 x가 간 만큼 / y가 간 만큼)와, 줄어든 것으로 볼 길이(mm), 끝수 */
const [LEAN, LESS, EPS] = [0.15, 1, 1e-6];
const span = (l: readonly P2[], k: 0 | 1): [number, number] => l.reduce<[number, number]>((m, p) => [Math.min(m[0], p[k]!), Math.max(m[1], p[k]!)], [Infinity, -Infinity]);
/** 왼쪽 아래가 0이게 */
const placed = (l: readonly P2[]): P2[] => { const [x, y] = [span(l, 0)[0], span(l, 1)[0]]; return l.map((p) => [p[0] - x, p[1] - y]); };
const flip = (l: readonly P2[]): P2[] => placed(l.map((p) => [0 - p[0], 0 - p[1]]));

/** x로 나란히: a의 오른쪽 끝과 b의 왼쪽 끝을 마주 댄다 */
function beside(a: readonly P2[], b: readonly P2[], kerf: number): Mated | null {
  let best: Mated | null = null;
  const [la, lb] = [span(a, 0)[1], span(b, 0)[1]];
  const [wa, wb] = [span(a, 1)[1], span(b, 1)[1]];
  const wide = Math.max(wa, wb);
  /** l의 변 가운데 비스듬하고, 판이 모두 그 한쪽(side 1이면 왼쪽)에 있는 것 */
  const ends = (l: readonly P2[], side: 1 | -1): { p: P2; k: number }[] => l.flatMap((p, i) => {
    const q = l[(i + 1) % l.length]!;
    const [x, y] = [q[0] - p[0], q[1] - p[1]];
    if (Math.abs(y) < EPS || Math.abs(x / y) < LEAN) return [];
    const k = x / y;
    return l.every((r) => side * (r[0] - p[0] - k * (r[1] - p[1])) < EPS * 1e3) ? [{ p, k }] : [];
  });
  for (const [ya, yb] of wa === wb ? [[0, 0]] : [[0, 0], [wide - wa, wide - wb]]) {
    const [p1, p2] = [a.map((p): P2 => [p[0], p[1] + ya!]), b.map((p): P2 => [p[0], p[1] + yb!])];
    // 줄 x = c + k·y: a는 왼쪽에, b는 톱날만큼 뗀 오른쪽에
    for (const [own, side] of [[p1, 1], [p2, -1]] as const) for (const { k } of ends(own, side)) {
      const gap = kerf * Math.hypot(1, k);
      const left = p1.reduce((m, p) => Math.max(m, p[0] - k * p[1]), -Infinity);
      const at = left + gap - p2.reduce((m, p) => Math.min(m, p[0] - k * p[1]), Infinity);
      const size: [number, number] = [Math.max(la, at + lb), wide];
      if (at < 0) continue;
      const less = la + kerf + lb - size[0];
      if (less < LESS || (best && less <= best.less + EPS)) continue;
      // 줄은 톱날의 왼쪽 끝이다. 네모 안의 몫만
      const cut = (y: number): number => left + k * y;
      const ys = [0, wide].map((y) => { const x = cut(y); return x < 0 ? (0 - left) / k : x > size[0] ? (size[0] - left) / k : y; }) as [number, number];
      best = { size, seats: [{ x: 0, y: ya!, half: false }, { x: at, y: yb!, half: false }], line: [cut(ys[0]), ys[0], cut(ys[1]), ys[1]], less };
    }
  }
  return best;
}
/** 두 윤곽(닫힌 고리)을 맞물린 네모 가운데 가장 많이 줄어드는 것. 줄어들지 않으면 null */
export function mateOf(a: readonly P2[], b: readonly P2[], kerf: number): Mated | null {
  let best: Mated | null = null;
  const turns = (l: readonly P2[]): [P2[], boolean][] => [[placed(l), false], [flip(l), true]];
  const swap = (l: readonly P2[]): P2[] => l.map((p) => [p[1], p[0]]);
  for (const [p, hp] of turns(a)) for (const [q, hq] of turns(b)) for (const first of [true, false]) for (const up of [false, true]) {
    const [l, r] = first ? [p, q] : [q, p];
    const got = up ? beside(swap(l), swap(r), kerf) : beside(l, r, kerf);
    if (!got || (best && got.less <= best.less + EPS)) continue;
    const { size, seats: [s, t], line: [x0, y0, x1, y1], less } = got;
    const [u, v]: [Seat, Seat] = first ? [s, t] : [t, s];
    const seat = (z: Seat, half: boolean): Seat => (up ? { x: z.y, y: z.x, half } : { ...z, half });
    best = { size: up ? [size[1], size[0]] : size, seats: [seat(u, hp), seat(v, hq)], line: up ? [y0, x0, y1, x1] : [x0, y0, x1, y1], less };
  }
  return best;
}
/** 비스듬한 끝이 있어 맞물려 볼 만한가 */
export const slanted = (l: readonly P2[]): boolean => l.some((p, i) => { const q = l[(i + 1) % l.length]!; const [x, y] = [Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1])]; return Math.min(x, y) > LEAN * Math.max(x, y) && Math.max(x, y) > 50; });

// ───────────────────────── 배치에서 ─────────────────────────

/** 맞물린 짝의 이름(Matched.name)은 이것으로 시작한다. 무늬를 이은 묶음과 가른다 */
const MARK = '/';
export const pairName = (k: number): string => `${MARK}${k}`;
export const paired = (m: { name: string } | undefined): boolean => !!m?.name.startsWith(MARK);
type Rect = { x: number; y: number; dx: number; dy: number };
const over = (a: Rect, b: Rect): boolean => Math.min(a.x + a.dx, b.x + b.dx) - Math.max(a.x, b.x) > 0.05 && Math.min(a.y + a.dy, b.y + b.dy) - Math.max(a.y, b.y) > 0.05;
/** 두른 네모가 겹친 것끼리 묶는다(맞물린 짝뿐이다). 묶음마다 든 것의 차례와, 모두 두른 네모 */
export function clumps(l: readonly Rect[]): { own: number[]; box: Rect }[] {
  const out: { own: number[]; box: Rect }[] = [];
  l.forEach((r, i) => {
    const had = out.find((x) => x.own.some((k) => over(l[k]!, r)));
    if (!had) { out.push({ own: [i], box: { x: r.x, y: r.y, dx: r.dx, dy: r.dy } }); return; }
    const { box: b } = had;
    const [x, y] = [Math.min(b.x, r.x), Math.min(b.y, r.y)];
    had.own.push(i);
    had.box = { x, y, dx: Math.max(b.x + b.dx, r.x + r.dx) - x, dy: Math.max(b.y + b.dy, r.y + r.dy) - y };
  });
  return out;
}
/** 부품을 두른 네모에서 비스듬한 줄 너머를 뺀 고리(배치도에 그릴 모양). 줄이 네모를 지나지 않으면 네모 그대로 */
export function trimmedBy(r: Rect, cuts: readonly (readonly [number, number, number, number])[]): P2[] {
  const mid: P2 = [r.x + r.dx / 2, r.y + r.dy / 2];
  let ring: P2[] = [[r.x, r.y], [r.x + r.dx, r.y], [r.x + r.dx, r.y + r.dy], [r.x, r.y + r.dy]];
  for (const [x0, y0, x1, y1] of cuts) {
    if (Math.abs(x1 - x0) < 0.05 || Math.abs(y1 - y0) < 0.05 || !over(r, { x: Math.min(x0, x1), y: Math.min(y0, y1), dx: Math.abs(x1 - x0), dy: Math.abs(y1 - y0) })) continue;
    const side = ([x, y]: P2): number => { const v = ((x1 - x0) * (y - y0) - (y1 - y0) * (x - x0)) / Math.hypot(x1 - x0, y1 - y0); return Math.abs(v) < 1e-3 ? 0 : v; };
    const s = Math.sign(side(mid));
    ring = ring.flatMap((p, i): P2[] => { const q = ring[(i + 1) % ring.length]!; const [a, b] = [s * side(p), s * side(q)]; const t = a / (a - b); return [...(a >= 0 ? [p] : []), ...((a > 0 && b < 0) || (a < 0 && b > 0) ? [[p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])] as P2] : [])]; });
  }
  return ring;
}
