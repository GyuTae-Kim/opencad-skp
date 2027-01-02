/** 638차: 칸막이와 선반이 든 장을 표에서 지어 SKP로 적는다(시험 전용 — 앱의 셈을 쓰지 않는다). 좌표는 장의 왼쪽 앞 아래에서 잰 mm다: x 오른쪽, y 뒤, z 위 */
import type { Scene } from './finishents';
import { type Drill, drilled } from './mateents';
import { carved } from './plateents';
import { type Model, type V, vffOf } from './twowriters';
import { skpToScene } from '../src/index';

/** row: 줄 구멍에 꽂은 다보에 얹음(다보 넷을 그림), screw: 옆에서 뚫고 박음, open: 앞뒤로 트인 깊이 6의 홈에 끼움 */
export interface Shelf { name: string; cell: number; z: number; how: 'row' | 'screw' | 'open' }
/** post: 칸막이의 왼쪽 면(없으면 한 칸). 칸막이는 밑판과 윗판에 다보 둘씩으로 섰다. plates: 왼쪽 옆판에 난 경첩 받침의 구멍 높이 */
export interface Closet { post?: number; shelves: Shelf[]; rows?: boolean; plates?: number[]; rod?: number; drawer?: boolean }
export const [W, D, H, T] = [900, 400, 1000, 18];
/** 줄 구멍: 높이 310부터 32마다 열, 앞에서 40과 뒤에서 60 */
const ROWS = Array.from({ length: 10 }, (_, k) => 310 + 32 * k);
const [FRONT, BACK] = [40, D - 60];
interface Part { name: string; lo: V; size: V; drills: Drill[]; bites: [number, number, number, number, number, number][] }
export const cellOf = (c: Closet, k: number): [number, number] => [k ? c.post! + T : T, k || c.post === undefined ? W - T : c.post];
export function partsOf(c: Closet): Part[] {
  const out: Part[] = [];
  const put = (name: string, lo: V, size: V): Part => { const p: Part = { name, lo, size, drills: [], bites: [] }; out.push(p); return p; };
  const [left, right] = [put('왼옆판', [0, 0, 0], [T, D, H]), put('오른옆판', [W - T, 0, 0], [T, D, H])];
  const [low, top] = [put('밑판', [T, 0, 0], [W - 2 * T, D, T]), put('윗판', [T, 0, H - T], [W - 2 * T, D, T])];
  const post = c.post === undefined ? null : put('칸막이', [c.post, 0, T], [T, D, H - 2 * T]);
  const pin = (p: Part, y: number, z: number, side: 'x+' | 'x-', depth?: number, r = 2.5): void => void p.drills.push({ on: side, at: [y - p.lo[1], z - p.lo[2]], r, n: 12, ...(depth === undefined ? {} : { depth }) });
  if (post) for (const y of [60, D - 60]) {
    for (const [p, on] of [[low, 'z+'], [top, 'z-']] as const) p.drills.push({ on, at: [c.post! + T / 2 - p.lo[0], y], r: 4, depth: 10, n: 12 });
    for (const on of ['z-', 'z+'] as const) post.drills.push({ on, at: [T / 2, y], r: 4, depth: 25, n: 12 });
  }
  const walls = [left, ...(post ? [post] : []), right];
  if (c.rows) for (let k = 0; k + 1 < walls.length; k++) for (const z of ROWS) for (const y of [FRONT, BACK]) { pin(walls[k]!, y, z, 'x+', 7); pin(walls[k + 1]!, y, z, 'x-', 7); }
  for (const z of c.plates ?? []) for (const dz of [-16, 16]) pin(left, 37, z + dz, 'x+', 8, 1.5);
  /** 칸막이를 지나는 나사 구멍은 양쪽 칸이 함께 쓴다 */
  const through = new Set<string>();
  for (const s of c.shelves) {
    const [x0, x1] = cellOf(c, s.cell);
    const [l, r] = [walls[s.cell]!, walls[s.cell + 1]!];
    const g = s.how === 'open' ? 6 : 0;
    const b = put(s.name, [x0 - g, 0, s.z], [x1 - x0 + 2 * g, D, T]);
    if (s.how === 'row') for (const [y, x] of [[FRONT, x0], [BACK, x0], [FRONT, x1 - 6], [BACK, x1 - 6]] as const) put('다보', [x, y - 2.5, s.z - 5], [6, 5, 5]);
    if (s.how === 'open') { l.bites.push([T - 6, 0, s.z - l.lo[2], T, D, s.z - l.lo[2] + T]); r.bites.push([0, 0, s.z - r.lo[2], 6, D, s.z - r.lo[2] + T]); }
    if (s.how === 'screw') for (const y of [80, D - 80]) {
      for (const p of [l, r]) { const key = `${p.name} ${y} ${s.z}`; if (!through.has(key)) pin(p, y, s.z + T / 2, 'x+', undefined, 2); through.add(key); }
      pin(b, y, s.z + T / 2, 'x-', 30, 1.5); pin(b, y, s.z + T / 2, 'x+', 30, 1.5);
    }
  }
  if (c.rod !== undefined) put('걸이봉', [T, D / 2 - 12, c.rod], [cellOf(c, 0)[1] - T, 24, 24]);
  if (c.drawer) { const [x0, x1] = cellOf(c, 0); const [a, b] = [x0 + 13, x1 - 13]; put('서랍옆', [a, 20, 30], [12, 340, 120]); put('서랍옆', [b - 12, 20, 30], [12, 340, 120]); put('서랍앞', [a + 12, 20, 30], [b - a - 24, 12, 120]); put('서랍뒤', [a + 12, 348, 30], [b - a - 24, 12, 120]); put('서랍밑', [a + 12, 32, 38], [b - a - 24, 316, 6]); }
  return out;
}
export function closet(c: Closet, at: V = [0, 0, 0]): Uint8Array {
  const defs: NonNullable<Model['defs']> = [];
  const insts = partsOf(c).map((p) => ({ kind: 'component' as const, def: defs.push({ name: p.name, kind: 'component', ents: p.bites.length ? carved(p.size, p.bites) : drilled(p.size, p.drills) }) - 1, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...p.lo.map((v) => v / 25.4), 1] }));
  return vffOf({ defs, root: { insts: [{ kind: 'group', def: defs.push({ name: '장', kind: 'group', ents: { insts } }) - 1, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...at.map((v) => v / 25.4), 1] }] }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as Model);
}
export const closetScene = (c: Closet): Scene => skpToScene(closet(c), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
