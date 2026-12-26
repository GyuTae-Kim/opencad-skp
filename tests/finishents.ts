/** 615차: 면마다 칠한 부엌을 표에서 지어 SKP로 적는다(시험 전용 — 앱의 셈을 쓰지 않는다). 장 하나(옆판 둘 · 밑판 · 윗판 · 얇은 뒤판) · 문 둘 · 옆으로 나온 상판 · 한 상자로 그린 철물. 칠은 coat가 정한다: 부품의 이름과 면이 보는 쪽(out 넓은 면의 밖, in 안, rim 옆면) → 앞과 뒤의 재질 */
import { readSkpImages, skpToScene } from '../src/index';
import { openingScope } from '../src/convert/platesjob';
import { carved } from './plateents';
import { cabinet } from './suites';
import { type Ents, type Model, type V, vffOf } from './twowriters';

export type Side = 'out' | 'in' | 'rim';
export type Coat = (name: string, side: Side) => string | readonly [front: string, back: string];
export type Scene = ReturnType<typeof skpToScene>;
const SHADES: Record<string, V> = { White: [240, 240, 240], Oak: [200, 160, 110], Walnut: [90, 60, 40], 'ABS White': [250, 250, 250] };
export const PARTS: readonly (readonly [name: string, at: V, size: V])[] = [...cabinet('A', 600), ['문', [2, -18, 2], [297, 18, 716]], ['문', [301, -18, 2], [297, 18, 716]], ['상판', [-20, -30, 720], [640, 540, 30]]];
/** grain: 이 재질은 무늬(가로 20 × 세로 10인치)다 */
export function painted(coat: Coat, parts = PARTS, grain = ''): Scene {
  const names = Object.keys(SHADES);
  const no = (s: string): number | undefined => (s ? names.indexOf(s) : undefined);
  const defs: NonNullable<Model['defs']> = parts.map(([name, , size]) => {
    const ents: Ents = carved(size, []);
    const thin = size.indexOf(Math.min(...size));
    for (const f of ents.faces!) {
      const p = f.loops[0]!.map((i) => ents.pts![i]!);
      const flat = [0, 1, 2].find((c) => p.every((q) => Math.abs(q[c]! - p[0]![c]!) < 1e-9))!;
      // 문의 밖은 앞(−y), 그 밖은 축의 +쪽
      const side: Side = flat !== thin ? 'rim' : p[0]![flat]! < 1e-9 === (thin === 1) ? 'out' : 'in';
      const c = coat(name, side);
      const [front, back] = typeof c === 'string' ? [c, c] : c;
      Object.assign(f, no(front) === undefined ? {} : { mat: no(front) }, no(back) === undefined ? {} : { back: no(back) });
    }
    return { name, kind: 'component', ents };
  });
  const insts = parts.map(([, at], def) => ({ kind: 'component' as const, def, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, ...at.map((v) => v / 25.4), 1] }));
  const kit = defs.push({ name: '장', kind: 'group', ents: { insts } }) - 1;
  const bytes = vffOf({ materials: names.map((name) => ({ name, rgb: SHADES[name]!, ...(name === grain ? { texture: { file: 'g.png', width: 20, height: 10, avg: SHADES[name]! } } : {}) })), defs, root: { insts: [{ kind: 'group', def: kit, m: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1] }] }, options: [['UnitsOptions', [['LengthUnit', { i32: 2 }]]]] } as Model);
  return skpToScene(bytes, { name: '비밀 원가표.skp', outline: true, extras: true, smooth: true, fine: true, ...(grain ? { textures: readSkpImages(bytes).materials } : {}) });
}
export const scopeOf = (scene: Scene) => ({ ...openingScope(scene), plates: { label: '{0}', bar: '{0}', guess: false } });
