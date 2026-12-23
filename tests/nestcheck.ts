/** 565차: 재단 배치를 배치 코드(src/convert/nest.ts)와 따로 살피는 셈(시험 전용 — 그 파일의 셈을 하나도 쓰지 않는다) */
export interface Box {
  x: number;
  y: number;
  dx: number;
  dy: number;
}
export interface Board {
  length: number;
  width: number;
  kerf: number;
  trim: number;
}
/** 0.001 mm로 반올림한 치수를 받아 주는 몫보다 조금 크게 */
export const EPS = 0.05;

/** 한 장의 어긋남: 원판(가장자리 여유 안) 밖, 서로 톱날 폭보다 가까움 */
export function faults(list: readonly Box[], b: Board): string[] {
  const out: string[] = [];
  list.forEach((p, i) => {
    if (p.x < b.trim - EPS || p.y < b.trim - EPS || p.x + p.dx > b.length - b.trim + EPS || p.y + p.dy > b.width - b.trim + EPS) out.push(`밖 ${i}`);
    for (let j = 0; j < i; j++) {
      const q = list[j]!;
      const apart = Math.max(q.x - (p.x + p.dx), p.x - (q.x + q.dx), q.y - (p.y + p.dy), p.y - (q.y + q.dy));
      if (apart < b.kerf - EPS) out.push(`겹침 ${j} ${i} ${apart.toFixed(3)}`);
    }
  });
  return out;
}

/** 끝까지 자르기만으로 하나씩 나눌 수 있나: 부품을 하나도 건드리지 않는 톱날 폭의 곧은 띠를 찾아 둘로 가르고, 두 쪽을 되풀이한다(어느 띠로 갈라도 나눌 수 있는지는 같다) */
export function guillotine(list: readonly Box[], kerf: number): boolean {
  if (list.length < 2) return true;
  for (const [at, size] of [['x', 'dx'], ['y', 'dy']] as const) {
    const order = [...list].sort((a, b) => a[at] - b[at]);
    let end = -Infinity;
    for (let i = 0; i < order.length; i++) {
      if (i && order[i]![at] >= end + kerf - EPS) return guillotine(order.slice(0, i), kerf) && guillotine(order.slice(i), kerf);
      end = Math.max(end, order[i]![at] + order[i]![size]);
    }
  }
  return false;
}

/** 적힌 차례대로 잘라 본다: 자를 때마다 지금 있는 조각 하나를 끝에서 끝까지 가로질러야 하고, 다 자르면 부품마다 꼭 그 크기의 조각이 있어야 한다. 어긋난 것을 돌려준다 */
export function sawn(list: readonly Box[], cuts: readonly (readonly [number, number, number, number])[], b: Board): string[] {
  return cutting(list, cuts, b).out;
}
/** 적힌 차례대로 자르면 부품 말고 남는 네모(왼쪽·아래·가로·세로) — 570차 */
export function remains(list: readonly Box[], cuts: readonly (readonly [number, number, number, number])[], b: Board): number[][] {
  return cutting(list, cuts, b).bits.filter(([l, d, r, u]) => r - l > EPS && u - d > EPS).map(([l, d, r, u]) => [l, d, r - l, u - d]);
}
const near = (u: number, v: number): boolean => Math.abs(u - v) <= EPS;
function cutting(list: readonly Box[], cuts: readonly (readonly [number, number, number, number])[], b: Board): { out: string[]; bits: [number, number, number, number][] } {
  const out: string[] = [];
  const bits: [number, number, number, number][] = [[b.trim, b.trim, b.length - b.trim, b.width - b.trim]];
  cuts.forEach(([x0, y0, x1, y1], i) => {
    const flat = near(y0, y1);
    const k = bits.findIndex(([l, d, r, u]) => (flat ? near(x0, l) && near(x1, r) && y0 > d - EPS && y0 < u + EPS : near(y0, d) && near(y1, u) && x0 > l - EPS && x0 < r + EPS));
    if (k < 0) return void out.push(`자르기 ${i}`);
    const [l, d, r, u] = bits.splice(k, 1)[0]!;
    if (flat) bits.push([l, d, r, y0], [l, y0 + b.kerf, r, u]);
    else bits.push([l, d, x0, u], [x0 + b.kerf, d, r, u]);
  });
  list.forEach((p, i) => {
    const k = bits.findIndex(([l, d, r, u]) => near(l, p.x) && near(d, p.y) && near(r, p.x + p.dx) && near(u, p.y + p.dy));
    if (k < 0) out.push(`조각 ${i}`);
    else bits.splice(k, 1);
  });
  return { out, bits };
}
