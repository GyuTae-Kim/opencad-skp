/** 570차: 서로 이어진 옆면 홈의 견줌에 쓰는 무작위 판과 답(시험 전용 — 앱의 셈을 쓰지 않는다) */
import type { PlateRow } from '../src/app/protocol';
import { bored, carved, type Bite, type Tube } from './plateents';
import type { Ents, V } from './twowriters';

const f1 = (v: number): number => +v.toFixed(1) || 0;
export const SIZE: V = [500, 300, 18];

/** 칸으로 나눠 이어진 덩이마다: 더 늘릴 수 없는 빈 상자를 모두 세어, 그 가운데 다른 상자로는 덮이지 않는 칸을 가진 것들. 그것으로 다 덮이면 답이 하나다. only는 상자마다 옆면에 닿기까지 해야 참이다 */
export function cutsOf(size: V, bites: readonly Bite[]): { boxes: Bite[]; only: boolean }[] {
  const at = [0, 1, 2].map((a) => [...new Set([0, size[a]!, ...bites.flatMap((b) => [b[a]!, b[a + 3]!])])].sort((x, y) => x - y));
  const n = at.map((l) => l.length - 1) as V;
  const key = (x: number, y: number, z: number): number => x + n[0] * (y + n[1] * z);
  const cell = (k: number): V => [k % n[0], Math.floor(k / n[0]) % n[1], Math.floor(k / (n[0] * n[1]))];
  const empty = new Set<number>();
  for (const b of bites) {
    const [lo, hi] = [0, 3].map((o) => [0, 1, 2].map((a) => at[a]!.indexOf(b[a + o]!)) as V) as [V, V];
    for (let x = lo[0]; x < hi[0]; x++) for (let y = lo[1]; y < hi[1]; y++) for (let z = lo[2]; z < hi[2]; z++) empty.add(key(x, y, z));
  }
  const out: { boxes: Bite[]; only: boolean }[] = [];
  const done = new Set<number>();
  for (const seed of empty) {
    if (done.has(seed)) continue;
    const part = new Set([seed]);
    for (const k of part) {
      done.add(k);
      const c = cell(k);
      for (let a = 0; a < 3; a++)
        for (const s of [-1, 1]) {
          const d: V = [...c];
          d[a] += s;
          if (d[a]! >= 0 && d[a]! < n[a]! && empty.has(key(...d))) part.add(key(...d));
        }
    }
    // 앞쪽 모퉁이까지의 빈 칸 수로 상자가 비었는지를 바로 안다
    const m = n.map((v) => v + 1) as V;
    const sum = new Float64Array(m[0] * m[1] * m[2]);
    const s = (x: number, y: number, z: number): number => sum[x + m[0] * (y + m[1] * z)]!;
    for (let z = 1; z < m[2]; z++) for (let y = 1; y < m[1]; y++) for (let x = 1; x < m[0]; x++) sum[x + m[0] * (y + m[1] * z)] = (part.has(key(x - 1, y - 1, z - 1)) ? 1 : 0) + s(x - 1, y, z) + s(x, y - 1, z) + s(x, y, z - 1) - s(x - 1, y - 1, z) - s(x - 1, y, z - 1) - s(x, y - 1, z - 1) + s(x - 1, y - 1, z - 1);
    const whole = ([a, b, c]: V, [x, y, z]: V): boolean => a >= 0 && b >= 0 && c >= 0 && x <= n[0] && y <= n[1] && z <= n[2] && s(x, y, z) - s(a, y, z) - s(x, b, z) - s(x, y, c) + s(a, b, z) + s(a, y, c) + s(x, b, c) - s(a, b, c) === (x - a) * (y - b) * (z - c);
    const most: [V, V][] = [];
    for (let a = 0; a < n[0]; a++) for (let x = a + 1; x <= n[0]; x++) for (let b = 0; b < n[1]; b++) for (let y = b + 1; y <= n[1]; y++) for (let c = 0; c < n[2]; ) {
      if (!whole([a, b, c], [x, y, c + 1])) {
        c++;
        continue;
      }
      let z = c + 1;
      while (whole([a, b, c], [x, y, z + 1])) z++;
      if (![[-1, 0, 0, 0], [0, -1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]].some(([da, db, dx, dy]) => whole([a + da!, b + db!, c], [x + dx!, y + dy!, z]))) most.push([[a, b, c], [x, y, z]]);
      c = z;
    }
    const cells = ([lo, hi]: [V, V]): number[] => [...part].filter((k) => cell(k).every((v, a) => v >= lo[a]! && v < hi[a]!));
    const count = new Map<number, number>();
    for (const b of most) for (const k of cells(b)) count.set(k, (count.get(k) ?? 0) + 1);
    const need = most.filter((b) => cells(b).some((k) => count.get(k) === 1));
    const boxes = need.map(([lo, hi]) => [...lo.map((v, a) => at[a]![v]!), ...hi.map((v, a) => at[a]![v]!)] as unknown as Bite);
    out.push({ boxes, only: new Set(need.flatMap(cells)).size === part.size && boxes.every((q) => q[0] === 0 || q[1] === 0 || q[3] === size[0] || q[4] === size[1]) });
  }
  return out;
}

/** 상자들을 판을 돌리고 뒤집는 네 가지 가운데 글로 가장 앞서는 것으로(어느 면을 앞면으로 볼지는 앱이 정한다) */
export const nameOf = ([w, d, h]: V, list: readonly Bite[]): string => {
  const turns: ((b: Bite) => Bite)[] = [
    (b) => b,
    ([a, b, c, x, y, z]) => [w - x, d - y, c, w - a, d - b, z],
    ([a, b, c, x, y, z]) => [a, d - y, h - z, x, d - b, h - c],
    ([a, b, c, x, y, z]) => [w - x, b, h - z, w - a, y, h - c],
  ];
  return turns.map((f) => list.map((b) => f(b).map(f1).join(' ')).sort().join(' | ')).sort()[0]!;
};
/** 줄에 적힌 네모 홈 → 상자 */
export const boxesOf = ({ slots = [] }: Pick<PlateRow, 'slots'>, [w, d, h]: V): Bite[] =>
  slots.map(({ side, at, len, wide, depth, z }): Bite => {
    const [lo, hi] = [h - z - wide, h - z];
    if (side === 0) return [0, at, lo, depth, at + len, hi];
    if (side === 1) return [w - depth, at, lo, w, at + len, hi];
    if (side === 2) return [at, d - depth, lo, at + len, d, hi];
    return [at, 0, lo, at + len, depth, hi];
  });

/** 옆면에서 판 상자 두셋: 한 변의 겹(단), 이웃한 두 변(모퉁이), 아무렇게나 가까운 것, 속에서 넓어지거나(T꼴) 옆으로 파고든 것(밑 — 옆면에서 곧게 팔 수 없다) */
export function joinedBoard(r: () => number): { ents: Ents; bites: Bite[]; kind: string } {
  const pick = <A>(l: readonly A[]): A => l[Math.floor(r() * l.length)]!;
  const [w, d] = SIZE;
  const Z = [3, 5, 6, 8, 10, 12, 13, 15];
  const tall = (): [number, number] => {
    const i = Math.floor(r() * (Z.length - 1));
    return [Z[i]!, Z[i + 1 + Math.floor(r() * (Z.length - 1 - i))]!];
  };
  const deep = (): number => pick([4, 8, 12, 20, 45]);
  const spot = (l: number): [number, number] => {
    const from = pick([0, 0, 40, 90, 140]);
    return pick([[from, from + pick([10, 30, 60, 130])], [from, l], [0, l]] as [number, number][]);
  };
  /** 변 k(왼·오·위·아)에서 [s0, s1] 자리를 deep만큼 */
  const cut = (k: number, [s0, s1]: [number, number], [z0, z1]: [number, number], by: number): Bite => (k === 0 ? [0, s0, z0, by, s1, z1] : k === 1 ? [w - by, s0, z0, w, s1, z1] : k === 2 ? [s0, d - by, z0, s1, d, z1] : [s0, 0, z0, s1, by, z1]);
  const kind = pick(['겹', '겹', '모퉁이', '모퉁이', '아무', '밑']);
  const k = Math.floor(r() * 4);
  const l = k < 2 ? d : w;
  const bites: Bite[] = [];
  if (kind === '겹') {
    const [s, z, by] = [spot(l), tall(), pick([4, 8, 12])];
    bites.push(cut(k, s, z, by));
    // 겉 겹의 안에서 더 깊이. 더러는 폭이 겉 겹을 벗어난다
    for (let i = 0; i < pick([1, 1, 2]); i++) {
      const [a, b] = [s[0] + pick([0, 10, 20]), s[1] - pick([0, 10, 20])];
      const mid = (a + b) / 2;
      bites.push(cut(k, b - a > 12 ? (i ? [a, a + (b - a) / 2 - 3] : pick([[a, b], [mid, b]] as [number, number][])) : s, r() < 0.7 ? [z[0], z[1]] : tall(), by + pick([4, 20, 60])));
    }
  } else if (kind === '모퉁이') {
    const [z, side] = [tall(), pick([2, 3])];
    const own = pick([0, 1]);
    bites.push(cut(side, pick([[0, w], own ? [w - 200, w] : [0, 200]] as [number, number][]), z, deep()), cut(own, pick([[0, d], side === 3 ? [0, 120] : [d - 120, d]] as [number, number][]), r() < 0.7 ? z : tall(), deep()));
    if (r() < 0.3) bites.push(cut(1 - own, [0, d], z, deep()));
  } else if (kind === '밑') {
    const [s, by] = [spot(l), pick([10, 20])];
    const under = cut(k, pick([s, [s[0] + 2, s[1] - 2], [s[0], s[1] + (s[1] < l ? 6 : 0)]] as [number, number][]), pick([[3, 15], [8, 14], [5, 10]] as [number, number][]), by);
    // 옆면에서 4 mm 들어간 데부터
    const from = pick([4, 6]);
    if (k === 0) under[0] = from;
    else if (k === 1) under[3] = w - from;
    else if (k === 2) under[4] = d - from;
    else under[1] = from;
    bites.push(cut(k, s, [8, 10], pick([by, by - 2, by + 6])), under);
  } else for (let i = 0; i < 3; i++) bites.push(cut(pick([k, k, 3]), spot(k < 2 ? d : w), tall(), deep()));
  return { ents: carved(SIZE, bites, { digits: pick([undefined, 3, 4]), lines: r() < 0.3 }), bites, kind };
}

/** 앞쪽 변에서 겹쳐 판 둥근 것과 네모: 겉 겹 하나와 그 안의 더 깊은 하나 둘. want: 적혀야 할 것(글 차례로) */
export function nestedBoard(r: () => number): { ents: Ents; want: string[]; kinds: string[]; n: number } {
  const pick = <A>(l: readonly A[]): A => l[Math.floor(r() * l.length)]!;
  // bored의 원은 위아래가 같은 다각형이라 토막은 짝수다(홀수는 halfslot으로 따로 본다)
  const n = pick([12, 14, 24, 26, 48, 96]);
  const tubes: Tube[] = [], boxes: Bite[] = [], want: string[] = [], kinds: string[] = [];
  const cx = 150 + 10 * Math.floor(r() * 20), cz = pick([8, 9, 10]);
  /** 가운데 x, 반 폭, 반 길이(둥근 끝까지), 깊이 */
  const add = (what: string, x: number, h: number, half: number, y1: number): void => {
    kinds.push(what);
    const z = f1(SIZE[2] - cz - h);
    if (what === '네모') boxes.push([x - half, 0, cz - h, x + half, y1, cz + h]);
    else if (what === '구멍') tubes.push({ cx: x, s: 0, cz, r: h, y0: 0, y1, n });
    else if (what === '두끝') tubes.push({ cx: x, s: half - h, cz, r: h, y0: 0, y1, n });
    else {
      // 한끝: 오른쪽이나 왼쪽 끝만 둥글다. 둥근 쪽의 반은 구멍, 나머지는 네모
      const right = what === '한끝2';
      tubes.push({ cx: x, s: half - h, cz, r: h, y0: 0, y1, n });
      boxes.push(right ? [x - half, 0, cz - h, x, y1, cz + h] : [x, 0, cz - h, x + half, y1, cz + h]);
    }
    want.push(what === '구멍' ? `구멍 아 ${f1(x)} ${f1(SIZE[2] - cz)} ${f1(2 * h)}×${y1}` : `${what} 아 ${f1(x - half)} ${z} ${f1(2 * half)}×${f1(2 * h)}×${y1}`);
  };
  const outer = pick(['네모', '두끝', '한끝1', '한끝2', '띠']);
  // 폭이 같은 겹은 벽에 닿는 데의 토막이 벽과 거의 겹친다(반지름 3을 96토막으로 나누면 0.006)
  const H = pick([3, 4, 5, 6]);
  const d0 = pick([3, 5, 8]);
  if (outer === '띠') {
    boxes.push([0, 0, cz - H, SIZE[0], d0, cz + H]);
    kinds.push('네모');
    want.push(`네모 아 0 ${f1(SIZE[2] - cz - H)} 500×${2 * H}×${d0} 끝까지`);
  } else add(outer, cx, H, 60, d0);
  const inner = (): string => pick(['네모', '두끝', '구멍', '구멍', '한끝1', '한끝2']);
  const small = (): number => Math.min(H, pick([3, 4, H, H]));
  // 안쪽 겹의 네모·둥근 끝은 겉 겹의 둥근 끝에 걸치지 않는다
  if (r() < 0.5) add(inner(), cx, small(), 25, d0 + pick([10, 22]));
  else for (const [x, y] of [[cx - 26, 9], [cx + 26, 30]] as const) add(inner(), x, small(), 15, d0 + y);
  const lines: [0 | 1, number][] = r() < 0.3 ? [[0, cx + 3.5], [1, 2]] : [];
  return { ents: bored(SIZE, tubes, boxes, { digits: pick([undefined, undefined, 4]), lines }), want: want.sort(), kinds, n };
}
