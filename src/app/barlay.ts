/**
 * 591차: 각재의 여섯 면 도면 — 가공 도면(drawview.ts)에서 각재는 앞쪽 면 하나만 그리고 나머지 면의 구멍과 홈은 글로만 적던 것을, 가공이 있는 면마다 그 면을 바로 본 모양으로 그린다(DOM 없음. 종이에 그리는 것은 drawlay.ts viewSvg).
 *
 * - 네 면은 길이를 축으로 굴려 본 것이다: 어느 면이든 왼쪽 끝이 도면의 왼쪽이라, 길이는 늘 같은 끝에서 잰다. 위쪽 면은 앞쪽 면이 도면의 아래에, 아래쪽 면은 위에, 뒤쪽 면은 아래쪽 면이 위에 온다. 두 끝면은 밖에서 본 것이다
 * - 자리(X, Y)는 도면의 왼쪽 아래가 아니라 목록 · CSV와 같은 기준에서 잰다: 길이는 왼쪽 끝, 높이는 아래쪽 면, 두께 쪽은 앞쪽 면. 기준 모퉁이는 도면마다 점과 화살로 보인다(View.flip)
 * - 앞뒤 면의 모양은 DXF의 고리로, 나머지 네 면의 것은 가공의 크기와 자리(PlateBarWork)로 그린다. 다른 면의 것은 점선이다. 두 끝면에는 그 끝에 닿는 것만 점선으로 둔다(길이를 따라 난 구멍이 모두 겹쳐 보이지 않게)
 * - 앞쪽 면은 가공이 없어도 그린다(전체 크기와, 면의 이름을 읽는 기준). 비스듬히 자른 끝, 네모가 아닌 윤곽, 비스듬한 면의 것은 글로 남긴다(rest)
 */
import type { P2 } from '../convert/dxf';
import type { Part } from '../convert/outline';
import { type Ask, type Drawing, drawingOf, letter, rowsOf, type Seat, type Shape, seatOf, type View, type Work } from './drawlay';
import { alike, barSaid } from './platetext';
import type { PlateBarWork } from './protocol';

type Face = PlateBarWork['face'];
type Box3 = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];
/** 그리는 차례 */
const ORDER = [4, 2, 5, 3, 0, 1] as const;
/** 면마다 도면의 가로와 세로가 부재의 어느 축인가(0 길이 · 1 높이 · 2 앞쪽 면에서의 거리), 기준 모퉁이가 오른쪽 · 위쪽에 있나 */
const SEEN: Readonly<Record<(typeof ORDER)[number], { axes: readonly [0 | 2, 1 | 2]; flip: readonly [boolean, boolean] }>> = {
  4: { axes: [0, 1], flip: [false, false] },
  2: { axes: [0, 2], flip: [false, false] },
  5: { axes: [0, 1], flip: [false, true] },
  3: { axes: [0, 2], flip: [false, true] },
  0: { axes: [2, 1], flip: [true, false] },
  1: { axes: [2, 1], flip: [false, false] },
};
/** 끝에 닿았다고 볼 거리(mm) */
const NEAR = 0.05;

/** 모퉁이마다 반지름이 다를 수 있는 네모(왼쪽 아래부터 반시계) */
function rounded([u0, v0]: P2, [u1, v1]: P2, r: readonly [number, number, number, number] = [0, 0, 0, 0]): Part[] {
  const at: P2[] = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  const way: P2[] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const out: Part[] = [];
  at.forEach((p, k) => {
    const next = (k + 1) % 4;
    const [dx, dy] = way[k]!;
    const a: P2 = [p[0] + dx * r[k]!, p[1] + dy * r[k]!];
    const b: P2 = [at[next]![0] - dx * r[next]!, at[next]![1] - dy * r[next]!];
    if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 1e-6) out.push({ a, b });
    if (!r[next]) return;
    const [ex, ey] = way[next]!;
    const q = at[next]!;
    out.push({ a: b, b: [q[0] + ex * r[next]!, q[1] + ey * r[next]!], round: { c: [b[0] + ex * r[next]!, b[1] + ey * r[next]!], r: r[next]!, sweep: Math.PI / 2 } });
  });
  return out;
}
const ring = (c: P2, r: number): Part[] => [{ a: [c[0] + r, c[1]], b: [c[0] + r, c[1]], round: { c, r, sweep: 2 * Math.PI } }];

/** 가공 하나의 살을 없앤 자리(장부는 남은 살)를 두른 상자. 상자로 볼 수 없는 것은 null */
function boxOf(w: PlateBarWork, [L, W, T]: readonly number[]): Box3 | null {
  const { face, kind, at: [a, b], len = 0, wide = 0, thick = 0, d = 0, sunk = 0 } = w;
  if (face === 6 || kind === 'miter' || kind === 'shape') return null;
  const deep = kind === 'tenon' ? len : Math.max(w.depth ?? 0, w.tip?.depth ?? 0);
  // 면 위의 두 축: 두 끝은 높이와 앞쪽에서의 거리, 앞뒤 면은 길이와 높이, 위아래 면은 길이와 앞쪽에서의 거리
  const [along, across]: [P2, P2] = kind === 'slot' ? [[a, a + len], [b, b + wide]] : kind === 'tenon' ? [[a, a + wide], [b, b + thick]] : kind === 'hole' || kind === 'sink' ? [[a - d / 2, a + d / 2], [b - d / 2, b + d / 2]] : [[a - len / 2, a + len / 2], [b - wide / 2, b + wide / 2]];
  const far = (size: number): P2 => [size - sunk - deep, size - sunk];
  const near: P2 = [sunk, sunk + deep];
  const [x, y, z] = face < 2 ? [face ? far(L!) : near, along, across] : face < 4 ? [along, face === 2 ? far(W!) : near, across] : [along, across, face === 4 ? near : far(T!)];
  return [x[0], y[0], z[0], x[1], y[1], z[1]];
}
/** 그 면에 난 가공의 입구 모양 */
function mouth(w: PlateBarWork, p: P2, q: P2): Part[] {
  if (w.kind === 'hole' || w.kind === 'sink') return ring([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], (w.d ?? 0) / 2);
  const half = Math.min(q[0] - p[0], q[1] - p[1]) / 2;
  if (w.round === true) return rounded(p, q, [half, half, half, half]);
  if (w.round === 'end' && w.tipped) {
    // 둥근 끝: 길이를 따라 왼쪽 · 오른쪽, 두 끝면에서는 아래쪽 · 위쪽
    const low = w.tipped === 1;
    const on = w.face < 2 ? [low, low, !low, !low] : [low, !low, !low, low];
    return rounded(p, q, on.map((x) => (x ? half : 0)) as [number, number, number, number]);
  }
  // 모퉁이 가운데 몇만 둥글면 어느 것인지 적혀 있지 않다
  const r = w.corner && !w.corner.some ? Math.min(w.corner.r, half) : 0;
  return rounded(p, q, [r, r, r, r]);
}

export interface FaceDrawing {
  face: (typeof ORDER)[number];
  drawing: Drawing;
}
/** 각재 하나의 도면들과, 그리지 않고 글로 남기는 가공 */
export function barFaces(ask: Omit<Ask, 'mills' | 'carves' | 'seats' | 'bores' | 'slots'>, works: readonly PlateBarWork[]): { faces: FaceDrawing[]; rest: PlateBarWork[] } {
  const { size, n, unit } = ask;
  const [L, W, T] = size;
  const front = drawingOf({ ...ask, bar: true });
  const solids = works.map((w) => ({ w, box: boxOf(w, size) }));
  /** 도면의 축으로: 상자의 두 모퉁이 */
  const flat = (face: (typeof ORDER)[number], b: Box3): [P2, P2] => {
    const [u, v] = SEEN[face].axes;
    return [[b[u], b[v]], [b[u + 3]!, b[v + 3]!]];
  };
  const drawn = (w: PlateBarWork): boolean => w.face !== 6 && w.kind !== 'miter' && w.kind !== 'shape';
  let next = 0;
  const faces = ORDER.flatMap((face): FaceDrawing[] => {
    const own = works.filter((w) => w.face === face && drawn(w));
    if (!own.length && face !== 4) return [];
    const { axes, flip } = SEEN[face];
    const reach = [L, W, T] as const;
    const area = [reach[axes[0]], reach[axes[1]]] as const;
    const base = front.views[face === 5 ? 1 : 0]!;
    /** V홈 등은 놓인 방향이 적혀 있지 않아 그 면의 고리에서 찾는다 */
    const seat = (w: PlateBarWork): Seat => {
      const [p, q] = flat(face, boxOf(w, size)!);
      if (w.kind === 'hole' || w.kind === 'sink') return { at: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] };
      if (w.kind === 'odd') return { box: [p, q], odd: true };
      if (w.kind !== 'groove') return { box: [p, q] };
      for (const { kind, rings, open } of base.shapes) {
        if (kind !== 'pocket' || open) continue;
        const own = seatOf(rings[0]!);
        const [a, b] = own.ends ?? own.box ?? [];
        if (a && b && Math.hypot((a[0] + b[0]) / 2 - w.at[0], (a[1] + b[1]) / 2 - w.at[1]) < 0.1) return own;
      }
      return { lost: true };
    };
    const key = (w: PlateBarWork): unknown[] => [w.kind, w.sunk && n(w.sunk), w.round, w.tipped, !!w.joined, JSON.stringify(barSaid(w, 1, n, unit))];
    const named = alike(own, key).map((l): Work => {
      const seats = l.map(seat);
      const dots = seats.flatMap((s) => (s.at ? [s.at] : []));
      const all = [...rowsOf(dots), ...seats.filter((s) => !s.at)];
      const name = letter(next++);
      const r = l[0]!.d;
      return { name, said: barSaid(l[0]!, l.length, n, unit), seats: all.map((s, k) => ({ name: all.length > 1 ? `${name}${k + 1}` : name, seat: s, ...(r ? { r: r / 2 } : {}) })) };
    });
    const view = (shapes: Shape[]): View => ({ back: false, shapes, works: named, flip });
    if (face > 3) return [{ face, drawing: { size: area, views: [view(base.shapes)], sides: [], edges: [] } }];
    const shapes: Shape[] = [{ kind: 'outline', rings: [ends(face, area, works)] }];
    const solid: Shape[] = [], dotted: Shape[] = [];
    for (const { w, box } of solids) {
      if (!box) continue;
      const [p, q] = flat(face, box);
      if (w.face === face) solid.push({ kind: w.kind === 'tenon' || w.through ? 'hole' : 'pocket', rings: [mouth(w, p, q)] });
      // 두 끝면에는 그 끝에 닿는 것만
      else if (face > 1 || (face ? box[3] > L - NEAR : box[0] < NEAR)) dotted.push({ kind: 'under', rings: [(w.kind === 'hole' || w.kind === 'sink') && w.face >> 1 === face >> 1 ? ring([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], w.d! / 2) : rounded(p, q)] });
    }
    // 큰 자리 위에 작은 자리
    const room = ({ rings: [l] }: Shape): number => (l![0]!.round && l!.length === 1 ? Math.PI * l![0]!.round.r ** 2 : Math.abs(l!.reduce((s, x) => s + x.a[0] * x.b[1] - x.b[0] * x.a[1], 0)) / 2);
    solid.sort((a, b) => room(b) - room(a));
    return [{ face, drawing: { size: area, views: [view([...shapes, ...solid, ...dotted])], sides: [], edges: [] } }];
  });
  return { faces, rest: works.filter((w) => !drawn(w)) };
}
/** 면의 윤곽: 네모. 위아래 면은 두께 쪽으로 비스듬히 자른 끝까지 */
function ends(face: Face, [u, v]: readonly [number, number], works: readonly PlateBarWork[]): Part[] {
  const lean = (end: 0 | 1, short: 4 | 5): number => (face < 2 ? 0 : works.reduce((m, w) => (w.kind === 'miter' && w.face === end && w.short === short ? Math.max(m, v * Math.tan(((w.angle ?? 0) * Math.PI) / 180)) : m), 0));
  const at: P2[] = [[lean(0, 4), 0], [u - lean(1, 4), 0], [u - lean(1, 5), v], [lean(0, 5), v]];
  return at.map((a, k) => ({ a, b: at[(k + 1) % 4]! }));
}
