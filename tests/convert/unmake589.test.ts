/**
 * 589차: 조립 그림의 떨어뜨리는 셈(src/convert/unmake.ts) — 상자로 지은 가구를 떼어, 어느 진행에서도 두 부품이 새로 겹치지 않고 끝에서는 닿았던 것이 모두 떨어졌는지 본다. 답은 지은 상자에서 바로 낸다.
 * 돌리고 기울이고 뒤집어 놓고 부품의 차례를 섞는다. 무작위 가구 760개의 견줌은 따로 한 번 했다(README)
 */
import { describe, expect, it } from 'vitest';
import { part, unmake, type Unmade } from '../../src/convert/unmake';

type V = [number, number, number];
type B = [number, number, number, number, number, number];
interface P { name: string; boxes: B[]; path?: number[] }
const one = (name: string, x: number, y: number, z: number, w: number, d: number, h: number, path?: number[]): P => ({ name, boxes: [[x, y, z, x + w, y + d, z + h]], ...(path ? { path } : {}) });
/** 상자에서 상자를 뺀 상자들 */
function minus(a: B, b: B): B[] {
  if ([0, 1, 2].some((k) => b[k]! >= a[k + 3]! || b[k + 3]! <= a[k]!)) return [a];
  const out: B[] = [], r = [...a] as B;
  for (let k = 0; k < 3; k++) {
    if (b[k]! > r[k]!) { const p = [...r] as B; p[k + 3] = b[k]!; out.push(p); r[k] = b[k]!; }
    if (b[k + 3]! < r[k + 3]!) { const p = [...r] as B; p[k] = b[k + 3]!; out.push(p); r[k + 3] = b[k + 3]!; }
  }
  return out;
}
/** 앞의 것들에서 뒤의 것이 든 자리를 파낸다 */
const dug = (hosts: P[], guests: P[]): P[] => hosts.map((p) => ({ ...p, boxes: guests.flatMap((g) => g.boxes).reduce((l, b) => l.flatMap((a) => minus(a, b)), p.boxes) }));
const FACES = [[0, 2, 1, 1, 2, 3], [4, 5, 6, 5, 7, 6], [0, 1, 4, 1, 5, 4], [2, 6, 3, 3, 6, 7], [0, 4, 2, 2, 4, 6], [1, 3, 5, 3, 7, 5]].flat();
/** 돌림(뒤집음은 첫 축): 줄마다 나가는 축 */
const pose = (a: number, b: number, flip: boolean): number[] => {
  const [c, s, d, t] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
  return [c, -s * d, s * t, s, c * d, -c * t, 0, t, d].map((v, k) => (flip && k % 3 === 0 ? -v : v));
};
function run(list: P[], m: number[]): { u: Unmade; at: (i: number, t: number) => V } {
  const u = (() => {
    const it = unmake(list.map(({ boxes, path = [] }) => ({ path, tris: Float64Array.from(boxes.flatMap((b) => FACES.flatMap((k) => { const q = [b[k & 1 ? 3 : 0]!, b[k & 2 ? 4 : 1]!, b[k & 4 ? 5 : 2]!]; return [0, 1, 2].map((r) => Math.fround(m[3 * r]! * q[0]! + m[3 * r + 1]! * q[1]! + m[3 * r + 2]! * q[2]! + 700 * r)); }))) })));
    let r = it.next();
    while (!r.done) r = it.next();
    return r.value;
  })();
  // 지은 틀에서 본 옮긴 거리
  return { u, at: (i, t) => { const v = part(u.moves[i]!, u.phases, t); return [0, 1, 2].map((c) => m[c]! * v[0] + m[3 + c]! * v[1] + m[6 + c]! * v[2]) as V; } };
}
const depth = (p: P, a: V, q: P, b: V): number => Math.max(...p.boxes.map((x) => Math.max(...q.boxes.map((y) => Math.min(...[0, 1, 2].map((c) => Math.min(x[c + 3]! + a[c]!, y[c + 3]! + b[c]!) - Math.max(x[c]! + a[c]!, y[c]! + b[c]!)))))));
/** 어긋난 것들: 새로 겹친 짝과 끝에서 여전히 닿은 짝 */
function wrong(list: P[], { u, at }: ReturnType<typeof run>): string[] {
  const held = new Set(u.stuck.flat());
  return list.flatMap((p, i) => list.slice(i + 1).flatMap((q, k) => {
    const j = i + 1 + k, home = depth(p, [0, 0, 0], q, [0, 0, 0]);
    const lap = [0.04, 0.12, 0.2, 0.3, 0.45, 0.6, 0.75, 0.9, 1].find((t) => depth(p, at(i, t), q, at(j, t)) > Math.max(0, home) + 0.35);
    if (lap !== undefined) return [`${p.name}×${q.name} 겹침(${lap})`];
    return home > -1 && depth(p, at(i, 1), q, at(j, 1)) > -5 && !(held.has(i) && held.has(j)) ? [`${p.name}~${q.name} 붙음`] : [];
  }));
}
const S = 18;
/** 몸통. dado: 끼운 깊이, bite: 파고든 깊이, back: 뒤판을 홈에 끼웠나 */
function carcass({ x = 0, dado = 0, bite = 0, back = true, shelves = 2, path }: { x?: number; dado?: number; bite?: number; back?: boolean; shelves?: number; path?: number[] } = {}): P[] {
  const [W, H, D] = [800, 720, 500];
  const sides = [one('왼옆', x, 0, 0, S, D, H, path), one('오른옆', x + W - S, 0, 0, S, D, H, path)];
  const flat = (name: string, z: number, y: number, d: number): P => one(name, x + S - dado - bite, y, z, W - 2 * S + 2 * (dado + bite), d, S, path);
  const ends = [flat('밑', 0, 0, D), flat('위', H - S, 0, D)];
  const inside = Array.from({ length: shelves }, (_, k) => flat(`선반${k}`, ((k + 1) * H) / (shelves + 1), 16, D - 40));
  const rear = back ? [one('뒤', x + S - 8, 10, S - 8, W - 2 * S + 16, 6, H - 2 * S + 16, path)] : [];
  const trimmed = [...ends, ...inside].map((p) => ({ ...p, boxes: p.boxes.map((b): B => [b[0] + bite, b[1], b[2], b[3] - bite, b[4], b[5]]) }));
  return [...dug(sides, [...trimmed, ...rear]), ...dug(ends, rear), ...inside, ...rear];
}
const drawer = (path?: number[]): P[] => {
  const bottom = one('서랍밑', 40, 40, 110, 720, 440, 6, path);
  return [one('서랍앞', 2, 500, 95, 796, S, 200, path), ...dug([one('서랍왼', 34, 30, 100, 12, 470, 150, path), one('서랍오른', 754, 30, 100, 12, 470, 150, path), one('서랍뒤', 46, 30, 100, 708, 12, 150, path)], [bottom]), bottom];
};
const cross = (): P[] => { const [a, b] = [one('가로', 0, 40, 0, 200, 20, 20), one('세로', 90, 0, 0, 20, 100, 20)]; return [{ ...a, boxes: minus(a.boxes[0]!, [90, 40, 10, 110, 60, 20]) }, { ...b, boxes: minus(b.boxes[0]!, [90, 40, 0, 110, 60, 10]) }]; };
const rings = (): P[] => [
  { name: '고리1', boxes: [[0, 0, 0, 100, 10, 10], [0, 0, 90, 100, 10, 100], [0, 0, 10, 10, 10, 90], [90, 0, 10, 100, 10, 90]] },
  { name: '고리2', boxes: [[45, -50, 10, 55, 50, 20], [145, -50, 10, 155, 50, 20], [55, -50, 10, 145, -40, 20], [55, 40, 10, 145, 50, 20]] },
  one('판', -50, -100, -18, 300, 200, 18),
];
const MADE: [string, () => P[]][] = [
  ['맞댄 몸통', () => carcass()],
  ['홈에 끼운 몸통', () => carcass({ dado: 6, shelves: 3 })],
  ['1 mm 파고든 몸통', () => carcass({ bite: 1 })],
  ['문 두 짝과 손잡이', () => [...carcass(), one('문0', 1.5, 502, 0, 397, S, 720), one('문1', 401.5, 502, 0, 397, S, 720), one('손잡이', 360, 520, 300, 10, 30, 120)]],
  ['서랍(묶음 없이)', () => [...carcass({ shelves: 0 }), ...drawer()]],
  ['서랍 묶음', () => [...carcass({ shelves: 0 }), ...drawer([7])]],
  ['나란한 두 몸통', () => [...carcass({ path: [1] }), ...carcass({ x: 800, path: [2], back: false })]],
  ['탁자', () => [one('상판', 0, 0, 700, 1200, 700, 25), ...[[40, 40], [1100, 40], [40, 600], [1100, 600]].map(([x, y], k) => one(`다리${k}`, x!, y!, 0, 60, 60, 700)), one('앞대', 100, 50, 610, 1000, 20, 90), one('뒤대', 100, 630, 610, 1000, 20, 90)]],
  ['겹쳐 붙인 판', () => [0, 1, 2, 3].map((k) => one(`켜${k}`, 0, 0, S * k, 600, 400, S))],
  ['반턱', cross],
  ['구멍 없이 박은 나사', () => [one('왼', 0, 0, 0, S, 300, 400), one('선반', S, 0, 200, 500, 300, S), ...[60, 240].map((y) => one('나사', 0, y, 207, 50, 4, 4))]],
];

describe('589차 떨어뜨리는 셈', () => {
  it.each(MADE)('%s: 어느 진행에서도 새로 겹치지 않고 끝에서 모두 떨어진다', (_, make) => {
    const poses: [number, number, boolean][] = [[0, 0, false], [0.7, 0, true], [2.3, 0.6, false], [4.1, -1.1, true]];
    expect(poses.map(([a, b, flip], s) => {
      const list = make().map((p, k) => [(k * 7 + s * 3) % 11, p] as const).sort((x, y) => (s ? x[0] - y[0] : 0)).map(([, p]) => p);
      const r = run(list, pose(a, b, flip));
      return [wrong(list, r), r.u.stuck.length, r.u.phases > 0];
    })).toEqual(poses.map(() => [[], 0, true]));
  });
  it('옆판은 옆으로, 위아래는 위아래로, 선반은 앞으로 뺀다. 홈에 끼운 것은 옆판이 빠진 다음 단계다', () => {
    const list = carcass({ dado: 6 });
    const { u, at } = run(list, pose(0.7, 0, false));
    const way = list.map((_, i) => at(i, 1).map((v) => (Math.abs(v) < 1e-3 ? 0 : Math.sign(v))).join());
    expect(Object.fromEntries(list.map((p, i) => [p.name, way[i]]))).toEqual({ 왼옆: '-1,0,0', 오른옆: '1,0,0', 밑: '0,0,-1', 위: '0,0,1', 선반0: '0,1,0', 선반1: '0,1,0', 뒤: '0,0,0' });
    expect(list.map((p, i) => [p.name, u.moves[i]![0]]).filter(([, k]) => k)).toEqual([['왼옆', 1], ['오른옆', 1], ['밑', 2], ['위', 2], ['선반0', 2], ['선반1', 2]]);
  });
  it('묶음은 먼저 통째로 나오고 그다음 그 안이 떨어진다', () => {
    const list = [...carcass({ shelves: 0 }), ...drawer([7])];
    const { u, at } = run(list, pose(0, 0, false));
    const own = list.flatMap((p, i) => (p.path ? [i] : []));
    const first = Math.min(...own.flatMap((i) => (u.moves[i]!.length > 4 ? [u.moves[i]![4]!] : [])));
    // 안이 떨어지기 앞에는 모두 같은 거리를 간다
    const before = own.map((i) => at(i, (first - 1) / u.phases).map((v) => Math.round(v)).join());
    expect([new Set(before).size, before[0]]).toEqual([1, expect.stringMatching(/^0,[1-9]\d*,0$/)]);
    expect(new Set(own.map((i) => at(i, 1).map((v) => Math.round(v)).join())).size).toBeGreaterThan(3);
  });
  it('서로 꿰인 고리는 함께 두고 알리며, 그 밑의 판은 그래도 뗀다', () => {
    const list = rings();
    const r = run(list, pose(1.2, 0.4, false));
    expect([r.u.stuck, wrong(list, r), r.u.moves.map((l) => l.length > 0)]).toEqual([[[0, 1]], [], [false, false, true]]);
  });
  it('진행이 0이면 아무것도 움직이지 않고, 하나뿐이면 단계가 없다', () => {
    const { u } = run(carcass(), pose(0, 0, false));
    expect(u.moves.every((l) => part(l, u.phases, 0).every((v) => v === 0))).toBe(true);
    expect(run([one('판', 0, 0, 0, 100, 50, 18)], pose(0, 0, false)).u).toEqual({ phases: 0, moves: [[]], stuck: [] });
  });
});
