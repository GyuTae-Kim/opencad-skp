/** 639차: 서랍이 쌓인 장을 표에서 지어 SKP로 적는다(시험 전용 — 앱의 셈을 쓰지 않는다). 좌표는 장의 왼쪽 앞 아래에서 잰 mm다: x 오른쪽, y 뒤, z 위. 앞판은 몸통의 앞(y −18 ~ 0)에 덧댄다 */
import type { Scene } from './finishents';
import { type Drill, drilled } from './mateents';
import { type Model, type V, vffOf } from './twowriters';
import { skpToScene } from '../src/index';

/** z · tall: 앞판의 밑과 높이, box: 통의 높이, under: 앞판의 밑에서 통의 밑까지, grip: 손잡이 구멍 둘(사이 96)과 그린 손잡이 */
export interface Chest1 { name: string; z: number; tall: number; box: number; under: number; grip?: boolean }
/** rows: 레일을 32 mm 줄 구멍에 닮, rails: 레일을 상자 하나로(box) · 얇은 쇠 둘을 묶은 철물로(metal) 그림, beams: 서랍 사이의 가로대 */
export interface Chest { drawers: Chest1[]; rows?: boolean; rails?: 'box' | 'metal'; beams?: boolean; w?: number; at?: V; /** 앞판이 몸통과 통에서 떨어진 만큼 */ loose?: number; /** 칸막이의 왼쪽 면과 그 오른쪽 칸의 서랍들. 그 레일의 구멍은 칸막이를 뚫고, 가로대는 없다 */ right?: { at: number; drawers: Chest1[] }; /** 구멍을 몇 각으로 그리나(없으면 12각, 줄 구멍은 8각) */ facets?: number; /** 앞판 대신 온 높이를 덮은 문: 왼쪽 경첩의 컵의 높이들. 받침의 구멍은 왼 옆판에 컵의 위아래 16, 앞에서 57. 서랍은 문에서 30 들어간 안쪽 서랍이 된다 */ door?: number[]; /** 640차: 덧댄 문들. left: 왼쪽 경첩, cups: 컵의 높이들(문의 경첩 쪽 변에서 22). 받침의 구멍은 그 변 바로 안쪽의 판에 컵의 위아래 16, 앞에서 37. thru: 판을 뚫음 */ doors?: { name: string; x: [number, number]; z: [number, number]; left: boolean; cups: number[]; thru?: true }[]; /** 640차: 다보에 얹은 선반(밑면의 높이). 다보 구멍은 앞에서 70 · 370, 밑면에서 2.5 아래. right: 칸막이 오른쪽 칸 */ shelves?: { name: string; z: number; right?: true }[]; /** 그 밖의 것: 처음 끝과 맞은 끝 */ more?: [name: string, lo: V, hi: V][] }
export const [CD, CH, CT] = [450, 720, 18];
/** 레일의 구멍: 통의 밑에서 위로, 앞에서 뒤로 */
export const [LIFT, FIRST, LAST] = [30, 37, 261];
interface Part { name: string; lo: V; size: V; drills: Drill[]; metal?: true }
export function chestParts({ drawers, rows, rails, beams, w = 600, loose = 0, right, door, more = [], facets, doors = [], shelves = [] }: Chest): Part[] {
  const out: Part[] = [];
  const put = (name: string, lo: V, hi: V): Part => { const p: Part = { name, lo, size: hi.map((v, c) => v - lo[c]!) as V, drills: [] }; out.push(p); return p; };
  const [left, far] = [put('왼옆판', [0, 0, 0], [CT, CD, CH]), put('오른옆판', [w - CT, 0, 0], [w, CD, CH])];
  put('밑판', [CT, 0, 0], [w - CT, CD, CT]);
  put('윗판', [CT, 0, CH - CT], [w - CT, CD, CH]);
  put('뒤판', [CT, CD - 8, CT], [w - CT, CD, CH - CT]);
  const pin = (p: Part, on: Drill['on'], a: number, b: number, rad: number, depth?: number, n = facets ?? 12): void => void p.drills.push({ on, at: on[0] === 'x' ? [a - p.lo[1], b - p.lo[2]] : [a - p.lo[0], b - p.lo[2]], r: rad, n, ...(depth === undefined ? {} : { depth }) });
  if (rows) for (let z = 64; z < 560; z += 32) for (const y of [FIRST, LAST]) { pin(left, 'x+', y, z, 2.5, 9, 8); pin(far, 'x-', y, z, 2.5, 9, 8); }
  const post = right && put('칸막이', [right.at, 0, CT], [right.at + CT, CD - 8, CH - CT]);
  /** 그 칸의 서랍: 안치수 [x0, x1], 앞판 [f0, f1] */
  const fill = (list: Chest1[], l: Part, r: Part, [x0, x1]: [number, number], [f0, f1]: [number, number]): void => list.forEach((d, k) => {
    const [a, b, z, y0, y1, m0] = [x0 + 13, x1 - 13, d.z + d.under, door ? 30 : 0, 400, (f0 + f1) / 2];
    const front = !door && put(`앞판 ${d.name}`.trim(), [f0, -18 - loose, d.z], [f1, 0 - loose, d.z + d.tall]);
    put(`통옆 ${d.name}`.trim(), [a, y0, z], [a + 12, y1, z + d.box]);
    put(`통옆 ${d.name}`.trim(), [b - 12, y0, z], [b, y1, z + d.box]);
    const nose = put(`앞널 ${d.name}`.trim(), [a + 12, y0, z], [b - 12, y0 + 12, z + d.box]);
    put(`뒤널 ${d.name}`.trim(), [a + 12, y1 - 12, z], [b - 12, y1, z + d.box]);
    put(`통밑 ${d.name}`.trim(), [a + 12, y0 + 12, z], [b - 12, y1 - 12, z + 6]);
    if (!rows) for (const y of [FIRST, LAST]) { pin(l, 'x+', y, z + LIFT, 2, l === post ? undefined : 9); pin(r, 'x-', y, z + LIFT, 2, 9); }
    if (rails) for (const [u0, u1] of [[x0, a], [b, x1]] as const) { const p = put('레일', [u0, 10, z + LIFT - 20], [u1, 380, z + LIFT + 20]); if (rails === 'metal') p.metal = true; }
    for (const x of [a + 50, b - 50]) if (front) { pin(front, 'y+', x, z + 15, 1.5, 10); pin(nose, 'y-', x, z + 15, 2); }
    if (d.grip && front) { const c = d.z + d.tall / 2; for (const x of [m0 - 48, m0 + 48]) { pin(front, 'y-', x, c, 2.5); if (c > z + 4 && c < z + d.box - 4) pin(nose, 'y-', x, c, 2.5); } put('손잡이', [m0 - 54, -48 - loose, c - 6], [m0 + 54, -18 - loose, c + 6]); }
    const next = list[k + 1];
    if (beams && next && l !== post) { const m = (d.z + d.tall + next.z) / 2; const beam = put('가로대', [x0, 0, m - 9], [x1, 90, m + 9]); for (const y of [25, 65]) { pin(l, 'x+', y, m, 2.2); pin(r, 'x-', y, m, 2.2); pin(beam, 'x-', y, m, 1.5, 28); pin(beam, 'x+', y, m, 1.5, 28); } }
  });
  fill(drawers, left, post ?? far, [CT, right?.at ?? w - CT], [2, right ? right.at + 7.5 : w - 2]);
  if (right) fill(right.drawers, post!, far, [right.at + CT, w - CT], [right.at + 10.5, w - 2]);
  if (door) { const leaf = put('문', [2, -18, 2], [w - 2, 0, CH - 2]); for (const z of door) { leaf.drills.push({ on: 'y+', at: [22, z - 2], r: 17.5, n: 24, depth: 12 }); for (const by of [-16, 16]) pin(left, 'x+', 57, z + by, 2.5, 10); } }
  const walls = [left, ...(post ? [post] : []), far];
  for (const d of doors) {
    const leaf = put(d.name, [d.x[0], -18, d.z[0]], [d.x[1], 0, d.z[1]]);
    const cup = d.left ? d.x[0] + 22 : d.x[1] - 22;
    const host = d.left ? walls.filter((w) => w.lo[0] + w.size[0] < cup).at(-1)! : walls.find((w) => w.lo[0] > cup)!;
    for (const z of d.cups) { leaf.drills.push({ on: 'y+', at: [cup - d.x[0], z - d.z[0]], r: 17.5, n: 24, depth: 12 }); for (const by of [-16, 16]) pin(host, d.left ? 'x+' : 'x-', 37, z + by, 2.5, d.thru ? undefined : 10); }
  }
  // 칸막이를 뚫은 같은 자리의 구멍은 하나다
  if (post) post.drills = post.drills.filter((d, k) => d.depth !== undefined || !post.drills.slice(0, k).some((q) => q.depth === undefined && q.at.every((v, c) => Math.abs(v - d.at[c]!) < 0.01)));
  for (const s of shelves) {
    const [l, r] = s.right ? [post!, far] : [left, post ?? far];
    put(s.name, [l.lo[0] + l.size[0], 30, s.z], [r.lo[0], CD - 10, s.z + CT]);
    for (const y of [70, 370]) { pin(l, 'x+', y, s.z - 2.5, 2.5, 8); pin(r, 'x-', y, s.z - 2.5, 2.5, 8); }
  }
  for (const [name, lo, hi] of more) put(name, lo, hi);
  return out;
}
export const chestBytes = (...list: Chest[]): Uint8Array => {
  const defs: NonNullable<Model['defs']> = [];
  const at = (name: string, ents: NonNullable<Model['defs']>[number]['ents'], lo: V) => ({ kind: 'component' as const, def: defs.push({ name, kind: 'component', ents }) - 1, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...lo.map((v) => v / 25.4), 1] });
  const insts = list.map((c, k) => ({
    kind: 'group' as const, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...(c.at ?? [0, 0, 0]).map((v) => v / 25.4), 1],
    def: defs.push({ name: `장 ${k + 1}`, kind: 'group', ents: { insts: chestParts(c).map((p) => at(p.name, p.metal ? { insts: [at('바깥', drilled([1.5, p.size[1], p.size[2]]), [0, 0, 0]), at('안', drilled([1.5, p.size[1], p.size[2] - 10]), [p.size[0] - 1.5, 0, 5])] } : drilled(p.size, p.drills), p.lo)) } }) - 1,
  }));
  return vffOf({ defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as Model);
};
export const chestScene = (...list: Chest[]): Scene => skpToScene(chestBytes(...list), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true, placements: true });
/** 앞판의 밑부터 높이들을 차례로(틈 3) 쌓은 서랍들. 통은 높이마다 box, 맨 아래는 밑판 위로 */
export const stacked = (tall: readonly number[], box: number | readonly number[], more: Partial<Chest1> = {}): Chest1[] => { let z = 2; return tall.map((h, k): Chest1 => { const d = { name: String.fromCharCode(97 + k), z, tall: h, box: typeof box === 'number' ? box : box[k]!, under: k ? 12 : 24, ...more }; z += h + 3; return d; }); };
