/**
 * 589차: 조립 그림의 부품 번호를 놓을 자리(순수 셈) — 3D 보기(apartview.ts)와 인쇄가 함께 쓴다.
 *
 * - 번호는 그 부품의 보이는 면 위에 놓는다. 면마다 놓을 만한 점을 미리 고르고, 카메라가 멈추면 그 점이 다른 것에 가렸는지 본다(가렸는지는 부르는 쪽이 코어 고르기로 판정한다)
 * - 모든 점이 가린 부품에는 번호를 붙이지 않는다. 가린 번호를 흐리게 비치면 앞에 있는 부품의 번호로 읽힌다. 몇 개를 붙이지 못했는지는 탭에 적는다
 * - 번호끼리 겹치지 않게 화면에서 크게 보이는 부품부터 놓고, 자리가 없으면 둘레로 비켜 지시선을 긋는다. 지시선과 그 끝의 점도 다른 번호와 겹치지 않는다. 그래도 자리가 없으면 붙이지 않는다
 * - 일의 양: 번호의 수 × 비켜 볼 자리(25) × 그 둘레 칸에 이미 놓은 것
 */
type P2 = [number, number];
type V3 = [number, number, number];

/** 번호를 놓을 만한 점: 자리, 면이 보는 쪽, 그 면의 넓이 */
export interface Spot {
  p: V3;
  n: V3;
  area: number;
}
const PLANES = 8;

/** 부품의 삼각형(아홉 수씩)에서: 넓은 면부터 여덟까지, 면의 가운데에 가장 가까운 자리와 가장 큰 삼각형들의 가운데 */
export function spotsOf(t: ArrayLike<number>): Spot[] {
  interface Plane { n: V3; area: number; c: V3; tris: { k: number; area: number }[] }
  const planes = new Map<string, Plane>();
  const mid = (k: number): V3 => [0, 1, 2].map((c) => (t[k + c]! + t[k + 3 + c]! + t[k + 6 + c]!) / 3) as V3;
  for (let k = 0; k < t.length; k += 9) {
    const [a, b] = [3, 6].map((o) => [0, 1, 2].map((c) => t[k + o + c]! - t[k + c]!)) as [V3, V3];
    const n: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const l = Math.hypot(n[0], n[1], n[2]);
    if (!l) continue;
    for (let c = 0; c < 3; c++) n[c]! /= l;
    const m = mid(k);
    const key = [...n.map((v) => Math.round(50 * v)), Math.round((n[0] * m[0] + n[1] * m[1] + n[2] * m[2]) / 0.5)].join();
    let p = planes.get(key);
    if (!p) planes.set(key, (p = { n, area: 0, c: [0, 0, 0], tris: [] }));
    p.area += l / 2;
    for (let c = 0; c < 3; c++) p.c[c]! += (m[c]! * l) / 2;
    p.tris.push({ k, area: l / 2 });
  }
  const top = [...planes.values()].sort((x, y) => y.area - x.area).slice(0, PLANES);
  return top.flatMap(({ n, area, c, tris }) => {
    const at = c.map((v) => v / area) as V3;
    const far = (k: number): number => mid(k).reduce((s, v, i) => s + (v - at[i]!) ** 2, 0);
    const inside = tris.some(({ k }) => {
      const s = [0, 3, 6].map((o) => {
        const [p, q] = [o, (o + 3) % 9].map((i) => [0, 1, 2].map((d) => t[k + i + d]! - at[d]!)) as [V3, V3];
        return (p[1] * q[2] - p[2] * q[1]) * n[0] + (p[2] * q[0] - p[0] * q[2]) * n[1] + (p[0] * q[1] - p[1] * q[0]) * n[2];
      });
      return s.every((v) => v >= 0) || s.every((v) => v <= 0);
    });
    const big = [...tris].sort((x, y) => y.area - x.area).slice(0, 3).map(({ k }) => mid(k));
    const near = tris.reduce((m, { k }) => (far(k) < far(m) ? k : m), tris[0]!.k);
    return [inside ? at : mid(near), ...big].map((p) => ({ p, n, area }));
  });
}

/** 놓을 번호 하나: 글, 화면에서 놓을 만한 점들(좋은 것부터), 화면에서의 크기(큰 것부터 놓는다) */
export interface Want {
  text: string;
  at: readonly P2[];
  size: number;
}
/** 놓은 번호: 가운데, 비켜 놓았으면 가리키는 점 */
export interface Mark {
  /** 부르는 쪽 목록의 차례와, 그 at의 몇째 점인가 */
  of: number;
  spot: number;
  x: number;
  y: number;
  w: number;
  h: number;
  lead?: P2;
}
/** 글자 크기에서 번호 상자의 너비와 높이 */
export const markSize = (text: string, px: number): P2 => [Math.max(1.55 * px, (0.62 * text.length + 0.8) * px), 1.5 * px];
const RINGS = [1.9, 3, 4.4];

/** 놓은 상자들을 칸에 담아 겹치는지 본다 */
export class Room {
  private readonly cells = new Map<string, { x: number; y: number; w: number; h: number }[]>();
  constructor(
    private readonly step: number,
    private readonly wide: number,
    private readonly tall: number,
  ) {}
  private keys(x: number, y: number, w: number, h: number): string[] {
    const [a, b, c, d] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2].map((v) => Math.floor(v / this.step)) as [number, number, number, number];
    const out: string[] = [];
    for (let i = a; i <= b; i++) for (let j = c; j <= d; j++) out.push(`${i},${j}`);
    return out;
  }
  free(x: number, y: number, w: number, h: number): boolean {
    if (x - w / 2 < 1 || y - h / 2 < 1 || x + w / 2 > this.wide - 1 || y + h / 2 > this.tall - 1) return false;
    return this.keys(x, y, w, h).every((k) => (this.cells.get(k) ?? []).every((o) => Math.abs(o.x - x) >= (o.w + w) / 2 + 1 || Math.abs(o.y - y) >= (o.h + h) / 2 + 1));
  }
  put(x: number, y: number, w: number, h: number): void {
    for (const k of this.keys(x, y, w, h)) {
      const l = this.cells.get(k);
      if (l) l.push({ x, y, w, h });
      else this.cells.set(k, [{ x, y, w, h }]);
    }
  }
}

/** 지시선 위의 점들: 가리키는 점에서 번호 상자 앞까지 */
const line = (from: P2, to: P2, px: number): P2[] => {
  const n = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1]) / (0.5 * px)));
  return Array.from({ length: n }, (_, k) => [from[0] + ((to[0] - from[0]) * k) / n, from[1] + ((to[1] - from[1]) * k) / n]);
};

/** 번호들을 서로 겹치지 않게. taken: 이미 있는 것(뷰 큐브)의 네모 [왼쪽, 위, 너비, 높이] */
export function placeMarks(wants: readonly Want[], px: number, wide: number, tall: number, taken: readonly (readonly [number, number, number, number])[] = []): Mark[] {
  const room = new Room(4 * px, wide, tall);
  for (const [x, y, w, h] of taken) room.put(x + w / 2, y + h / 2, w, h);
  const out: Mark[] = [];
  for (const { w: want, of } of wants.map((w, of) => ({ w, of })).sort((a, b) => b.w.size - a.w.size || a.of - b.of)) {
    const [w, h] = markSize(want.text, px);
    const put = (spot: number, x: number, y: number, lead?: P2): true => {
      room.put(x, y, w, h);
      if (lead) for (const [u, v] of line(lead, [x, y], px)) room.put(u, v, 4, 4);
      out.push({ of, spot, x, y, w, h, ...(lead ? { lead } : {}) });
      return true;
    };
    if (want.at.some(([x, y], k) => room.free(x, y, w, h) && put(k, x, y))) continue;
    want.at.slice(0, 3).some(([x, y], k) =>
      RINGS.some((r) => [1, 7, 3, 5, 0, 4, 2, 6].some((i) => {
        const [u, v] = [x + Math.cos((i * Math.PI) / 4) * r * Math.max(px, 0.6 * w), y - Math.sin((i * Math.PI) / 4) * r * px];
        return room.free(u, v, w, h) && line([x, y], [u, v], px).every(([a, b]) => room.free(a, b, 4, 4)) && put(k, u, v, [x, y]);
      })),
    );
  }
  return out;
}
