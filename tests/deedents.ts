/** 628차: 그룹으로 나눈 장들과 따로 놓은 판을 표에서 지어 SKP로 적는다(시험 전용 — 앱의 셈을 쓰지 않는다). 저마다 상자이고, turned는 안팎이 뒤집힌 부품, split은 윗면을 둘로 나눠 그린 부품이다 */
import { skpToScene } from '../src/index';
import type { Scene } from './finishents';
import { carved } from './plateents';
import { type Ents, type Model, type V, vffOf } from './twowriters';

export type Part = readonly [name: string, at: V, size: V, how?: 'turned' | 'split'];
export type Group = readonly [name: string, at: V, parts: readonly Part[]];
const place = (at: V): number[] => [1, 0, 0, 0, 1, 0, 0, 0, 1, ...at.map((v) => v / 25.4), 1];
/** 윗면이 x의 40%에서 나뉜 상자. 옆면에는 금의 끝에 점이 있다 */
function halved([w, d, t]: V): Ents {
  const m = 0.4 * w;
  const pts: V[] = [[0, 0, t], [w, 0, t], [w, d, t], [0, d, t], [0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0], [m, 0, t], [m, d, t]];
  return { pts: pts.map((p) => p.map((v) => v / 25.4) as V), faces: [[0, 8, 9, 3], [8, 1, 2, 9], [7, 6, 5, 4], [0, 4, 5, 1, 8], [1, 5, 6, 2], [2, 6, 7, 3, 9], [3, 7, 4, 0]].map((l) => ({ loops: [l] })) } as Ents;
}
export function kitchen(groups: readonly Group[], loose: readonly Part[] = []): Scene {
  const defs: NonNullable<Model['defs']> = [];
  const put = ([name, at, size, how]: Part) => {
    const ents = how === 'split' ? halved(size) : carved(size, []);
    if (how === 'turned') for (const f of ents.faces!) f.loops = f.loops.map((l) => [...l].reverse());
    return { kind: 'component' as const, def: defs.push({ name, kind: 'component', ents }) - 1, m: place(at) };
  };
  const insts = [...groups.map(([name, at, parts]) => ({ kind: 'group' as const, def: defs.push({ name, kind: 'group', ents: { insts: parts.map(put) } }) - 1, m: place(at) })), ...loose.map(put)];
  return skpToScene(vffOf({ defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as Model), { name: 'a.skp', outline: true, extras: true, smooth: true, fine: true });
}
/** 아래장 하나(폭 w, 깊이 560, 높이 720) */
export const cabinet = (k: string, w: number): Part[] => [[`${k}옆판`, [0, 0, 0], [18, 560, 720]], [`${k}옆판`, [w - 18, 0, 0], [18, 560, 720]], [`${k}밑판`, [18, 0, 100], [w - 36, 560, 18]], [`${k}뒤판`, [18, 540, 118], [w - 36, 9, 602]], [`${k}가로대`, [18, 0, 702], [w - 36, 100, 18]]];
