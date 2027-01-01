/** 628차: 그룹으로 나눈 장들과 따로 놓은 판을 표에서 지어 SKP로 적는다(시험 전용 — 앱의 셈을 쓰지 않는다). 저마다 상자이고, turned는 안팎이 뒤집힌 부품, split은 윗면을 둘로 나눠 그린 부품이다. 629차: 고리를 주면 위에서 본 그 모양의 판이다(크기의 셋째가 두께) */
import { skpToScene } from '../src/index';
import type { Scene } from './finishents';
import { board, carved, type P2 } from './plateents';
import { type Ents, type Model, type V, vffOf } from './twowriters';

export type Part = readonly [name: string, at: V, size: V, how?: 'turned' | 'split' | P2[]];
export type Group = readonly [name: string, at: V, parts: readonly Part[]];
const place = (at: V): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, ...at.map((v) => v / 25.4), 1];
/** 윗면이 x의 40%에서 나뉜 상자. 옆면에는 금의 끝에 점이 있다 */
function halved([w, d, t]: V): Ents {
  const m = 0.4 * w;
  const pts: V[] = [[0, 0, t], [w, 0, t], [w, d, t], [0, d, t], [0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0], [m, 0, t], [m, d, t]];
  return { pts: pts.map((p) => p.map((v) => v / 25.4) as V), faces: [[0, 8, 9, 3], [8, 1, 2, 9], [7, 6, 5, 4], [0, 4, 5, 1, 8], [1, 5, 6, 2], [2, 6, 7, 3, 9], [3, 7, 4, 0]].map((l) => ({ loops: [l] })) } as Ents;
}
const bytesOf = (groups: readonly Group[], loose: readonly Part[]): Uint8Array => {
  const defs: NonNullable<Model['defs']> = [];
  const put = ([name, at, size, how]: Part) => {
    const ents = Array.isArray(how) ? board(how, size[2], []) : how === 'split' ? halved(size) : carved(size, []);
    if (how === 'turned') for (const f of ents.faces!) f.loops = f.loops.map((l) => [...l].reverse());
    return { kind: 'component' as const, def: defs.push({ name, kind: 'component', ents }) - 1, m: place(at) };
  };
  const insts = [...groups.map(([name, at, parts]) => ({ kind: 'group' as const, def: defs.push({ name, kind: 'group', ents: { insts: parts.map(put) } }) - 1, m: place(at) })), ...loose.map(put)];
  return vffOf({ defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as Model);
};
/** 635차: 놓인 배치까지 읽을 때 */
export const kitchenBytes = (groups: readonly Group[], loose: readonly Part[] = []): Uint8Array => bytesOf(groups, loose);
export const kitchen = (groups: readonly Group[], loose: readonly Part[] = []): Scene => skpToScene(bytesOf(groups, loose), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
/** 아래장 하나(폭 w, 깊이 560, 높이 720) */
export const cabinet = (k: string, w: number): Part[] => [[`${k}옆판`, [0, 0, 0], [18, 560, 720]], [`${k}옆판`, [w - 18, 0, 0], [18, 560, 720]], [`${k}밑판`, [18, 0, 100], [w - 36, 560, 18]], [`${k}뒤판`, [18, 540, 118], [w - 36, 9, 602]], [`${k}가로대`, [18, 0, 702], [w - 36, 100, 18]]];
/** 629차: 왼쪽 벽에 등을 댄 아래장(벽을 따라 d, 앞으로 나온 깊이 560) */
export const sideways = (k: string, d: number): Part[] => [[`${k}옆판`, [0, 0, 0], [560, 18, 720]], [`${k}옆판`, [0, d - 18, 0], [560, 18, 720]], [`${k}밑판`, [0, 18, 100], [560, d - 36, 18]], [`${k}뒤판`, [11, 18, 118], [9, d - 36, 602]], [`${k}가로대`, [460, 18, 702], [100, d - 36, 18]]];
/** 629차: ㄱ자 부엌. 뒤벽(y = 0)에 900 · 800 장이 왼쪽 귀까지, 왼쪽 벽(x = 0)에 1000 장이 귀에서 640 떨어져. 상판은 한 장이고 앞으로 20 나왔다 */
const ELL: readonly [Group[], Part[]] = [[['A장', [0, -560, 0], cabinet('A', 900)], ['B장', [900, -560, 0], cabinet('B', 800)], ['C장', [0, -1640, 0], sideways('C', 1000)]], [['상판', [0, 0, 720], [1700, 1640, 30], [[0, -1640], [580, -1640], [580, -580], [1700, -580], [1700, 0], [0, 0]]]]];
export const ell = (): Scene => kitchen(...ELL);
export const ellBytes = (): Uint8Array => bytesOf(...ELL);
/** 629차: 귀에 ㄱ자 장(900 × 900)을 놓은 부엌. 상판은 귀에서 45°로 나뉜 두 장이다 */
export const cornered = (): Scene => {
  const el = (a: number, d: number): P2[] => [[0, -a], [d, -a], [d, -d], [a, -d], [a, 0], [0, 0]];
  const corner: Part[] = [['귀옆판', [882, -560, 0], [18, 560, 720]], ['귀옆판', [0, -900, 0], [560, 18, 720]], ['귀밑판', [0, 0, 100], [882, 882, 18], el(882, 560)], ['귀윗판', [0, 0, 702], [882, 882, 18], el(882, 560)], ['귀뒤판', [20, -29, 118], [862, 9, 584]], ['귀뒤판', [20, -882, 118], [9, 853, 584]]];
  return kitchen([['귀장', [0, 0, 0], corner], ['B장', [900, -560, 0], cabinet('B', 800)], ['C장', [0, -1700, 0], sideways('C', 800)]], [['상판 1', [0, 0, 720], [1700, 580, 30], [[580, -580], [1700, -580], [1700, 0], [0, 0]]], ['상판 2', [0, 0, 720], [580, 1700, 30], [[0, -1700], [580, -1700], [580, -580], [0, 0]]]]);
};
