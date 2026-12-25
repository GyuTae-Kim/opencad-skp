/** 592차: 묶음이 여러 겹인 가구들을 mm로 지어 SKP로 적는다(시험 전용 — 앱의 셈을 쓰지 않는다). 부품마다 어느 장의 것인지는 이름의 머리로 안다 */
import { carved, I, spin, T } from './plateents';
import { type Ents, type Model, type V, vffOf } from './twowriters';

/** 판 하나: 이름, 왼쪽 앞 아래의 자리, 폭 · 깊이 · 높이 */
export type Board = readonly [name: string, at: V, size: V];
export interface Group {
  name: string;
  boards?: readonly Board[];
  kids?: readonly Placed[];
}
/** guid(593차): 놓인 것의 GUID를 정하는 수 */
export type Placed = readonly [what: Group | Board, at?: V, m?: readonly number[], guid?: number];
const isGroup = (x: Group | Board): x is Group => !Array.isArray(x);
const row = (m: readonly number[], v: readonly number[]): V => [0, 1, 2].map((i) => m[3 * i]! * v[0]! + m[3 * i + 1]! * v[1]! + m[3 * i + 2]! * v[2]!) as V;
const mul = (a: readonly number[], b: readonly number[]): number[] => Array.from({ length: 9 }, (_, i) => [0, 1, 2].reduce((s, k) => s + a[3 * Math.floor(i / 3) + k]! * b[3 * k + (i % 3)]!, 0));

/** 온 모형을 deg만큼 돌려 적는다. mat: 모든 판에 칠할 재질의 이름 */
export function suites(placed: readonly Placed[], deg = 0, mat?: string): Uint8Array {
  const defs: NonNullable<Model['defs']> = [];
  const known = new Map<unknown, number>();
  const R = spin(deg);
  const inst = ([what, at = [0, 0, 0], m = I, guid]: Placed, turn: readonly number[] = I): NonNullable<Ents['insts']>[number] => {
    let def = known.get(what);
    const kind = isGroup(what) ? ('group' as const) : ('component' as const);
    if (def === undefined) {
      const ents: Ents = isGroup(what) ? { insts: [...(what.kids ?? []).map((k) => inst(k)), ...(what.boards ?? []).map((b) => inst([b, b[1]]))].sort((a, b) => +(a.kind === 'component') - +(b.kind === 'component')) } : carved(what[2], [], mat ? { mat: 0 } : {});
      known.set(what, (def = defs.push({ name: isGroup(what) ? what.name : what[0], kind, ents }) - 1));
    }
    return { kind, def, m: T(mul(turn, m), ...row(turn, at)), ...(guid ? { guid: Uint8Array.from({ length: 16 }, (_, k) => (guid * (2 * k + 37) + 11 * k) & 255) } : {}) };
  };
  const insts = placed.map((p) => inst(p, R)).sort((a, b) => +(a.kind === 'component') - +(b.kind === 'component'));
  return vffOf({ ...(mat ? { materials: [{ name: mat, rgb: [200, 160, 110] as V }] } : {}), defs, root: { insts }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] });
}
/** 장의 판들: 옆판 둘, 밑판과 윗판, 얇은 뒤판, 선반. 부품의 이름은 「장의 이름-판의 이름」 */
export const cabinet = (name: string, W: number, H = 720, shelf?: number, D = 500): Board[] => [
  [`${name}-옆판`, [0, 0, 0], [18, D, H]],
  [`${name}-옆판`, [W - 18, 0, 0], [18, D, H]],
  [`${name}-밑판`, [18, 0, 0], [W - 36, D, 18]],
  [`${name}-윗판`, [18, 0, H - 18], [W - 36, D, 18]],
  [`${name}-뒤판`, [18, D - 6, 18], [W - 36, 6, H - 36]],
  ...(shelf ? [[`${name}-선반`, [18, 20, shelf], [W - 118, D - 40, 18]] as Board] : []),
];
/** 서랍의 판들(앞판까지). 묶음의 왼쪽 앞 아래가 0 */
export const drawer = (name: string, W: number): Board[] => [
  [`${name}-서랍옆`, [0, 0, 0], [12, 440, 120]],
  [`${name}-서랍옆`, [W - 12, 0, 0], [12, 440, 120]],
  [`${name}-서랍뒤`, [12, 428, 0], [W - 24, 12, 120]],
  [`${name}-서랍밑`, [12, 0, 8], [W - 24, 428, 6]],
  [`${name}-서랍앞`, [0, -18, 0], [W, 18, 120]],
];
