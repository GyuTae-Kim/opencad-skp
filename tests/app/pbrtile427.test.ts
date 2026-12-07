/**
 * 427차: 재질 무늬·PBR 그림 한 장 크기 칸이 규격 밖(0·음수·글·무한·아주 작음·아주 큼)일 때 무엇이 그려지는지.
 * - 색 무늬(2021+ material.xml texture xScale·yScale, 2020 이하 CMaterial 무늬 크기): 388차 tileSizeOk 밖이면 1인치로 그린다 —
 *   무늬 좌표는 유한하고 무늬는 그대로(셈 0 — 가드로 굳힘).
 * - 색 무늬 없는 PBR 재질(56차 — <mat:pbrMR xScale yScale>가 그림 한 장 크기): 크기가 규격 밖이면 무늬 좌표를 만들지 않아 법선·거칠기 그림을
 *   경고 없이 뺐다(재질 색·값으로만 칠함). 그림은 그대로 두고(1인치로 대신 그리기는 SketchUp이 어떻게 보이는지 근거가 없다) 알림을 단다.
 *   색 무늬가 있는 재질의 PBR 그림은 색 무늬 한 장 크기를 쓰므로 PBR 칸이 깨져도 그대로 그린다(알림 없음).
 */
import { describe, expect, it } from 'vitest';
import type { Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import { readSkpImages, skpToScene } from '../../src/index';
import { edge, entities, face, materialXml, modelDat, pngRgb, skpFile, vertex } from '../build';
import { mfcFile, squareEntities, type MfcSpec } from '../mfcwrite';

const sq = (id0: number, x: number): { vertices: Uint8Array[]; edges: Uint8Array[] } => ({
  vertices: [vertex(id0, x, 0, 0), vertex(id0 + 1, x + 100, 0, 0), vertex(id0 + 2, x + 100, 100, 0), vertex(id0 + 3, x, 100, 0)],
  edges: [edge(id0 + 10, id0, id0 + 1), edge(id0 + 11, id0 + 1, id0 + 2), edge(id0 + 12, id0 + 2, id0 + 3), edge(id0 + 13, id0 + 3, id0)],
});
const loop = (id0: number): [number, boolean][][] => [[0, 1, 2, 3].map((k) => [id0 + 10 + k, false] as [number, boolean])];

/** <mat:pbrMR>(표본 꼴 — 법선·거칠기 그림 켬, 한 장 크기 xs·ys 글 그대로) */
const pbrBlock = (xs: string, ys: string): string =>
  `    <mat:pbrMR xScale="${xs}" yScale="${ys}">\n` +
  '      <mat:enable_metalness>0</mat:enable_metalness>\n      <mat:enable_roughness>1</mat:enable_roughness>\n' +
  '      <mat:roughness_texture_invert>0</mat:roughness_texture_invert>\n      <mat:enable_normal>1</mat:enable_normal>\n' +
  '      <mat:enable_occlusion>0</mat:enable_occlusion>\n' +
  '      <mat:roughness_texture id="3" path="./pr.png" file_name="C:/x/pr.png"/>\n' +
  '      <mat:normal_texture id="4" path="./pn.png" file_name="C:/x/pn.png"/>\n' +
  '      <mat:metallicFactor>1</mat:metallicFactor>\n      <mat:roughnessFactor>0.7</mat:roughnessFactor>\n' +
  '      <mat:normalMapStyle>0</mat:normalMapStyle>\n      <mat:normalScale>1</mat:normalScale>\n' +
  '      <mat:occlusionStrength>1</mat:occlusionStrength>\n      <mat:baseColorFactor>4294967295</mat:baseColorFactor>\n' +
  '    </mat:pbrMR>\n';
const plainPbr = (name: string, xs: string, ys: string): string =>
  '<?xml version="1.0" encoding="UTF-8" standalone="no" ?>\n<materialDocument>\n' +
  `  <mat:material name="${name}" type="0" colorRed="90" colorGreen="90" colorBlue="95" colorizeType="0" trans="1" useTrans="0" hasTexture="0">\n` +
  `${pbrBlock(xs, ys)}  </mat:material>\n</materialDocument>\n`;

/** 면 셋: 1 색무늬(한 장 cw × 39.37 인치), 2 PBR만(색 무늬 없음 — 한 장 px × py), 3 색과PBR(색 무늬 10 × 10 + PBR 칸 qx × 5) */
function model(o: { cw?: number; px?: string; py?: string; qx?: string } = {}): Uint8Array {
  const a = sq(100, 0);
  const b = sq(200, 150);
  const c = sq(300, 300);
  const root = entities(undefined, {
    vertices: [...a.vertices, ...b.vertices, ...c.vertices],
    edges: [...a.edges, ...b.edges, ...c.edges],
    faces: [
      face(150, [0, 0, 1, 0], loop(100), { material: 1 }),
      face(250, [0, 0, 1, 0], loop(200), { material: 2 }),
      face(350, [0, 0, 1, 0], loop(300), { material: 3 }),
    ],
  });
  const both = materialXml('색과PBR', [120, 120, 120], 1, 0, true, { file: 'c.png', width: 10, height: 10 }).replace('  </mat:material>', `${pbrBlock(o.qx ?? '10', '5')}  </mat:material>`);
  const img = (seed: number): Uint8Array => pngRgb(2, 2, (x, y) => [x * 100 + seed, y * 100, seed * 3]);
  return skpFile(
    modelDat({
      materials: [
        [1, '색무늬'],
        [2, 'PBR만'],
        [3, '색과PBR'],
      ],
      root,
    }),
    {
      materials: [
        ['색무늬', materialXml('색무늬', [100, 100, 100], 1, 0, true, { file: 'a.png', width: o.cw ?? 39.37, height: 39.37 })],
        ['PBR만', plainPbr('PBR만', o.px ?? '20', o.py ?? '5')],
        ['색과PBR', both],
      ],
      extra: [
        { name: 'materials/색무늬/a.png', data: img(1) },
        { name: 'materials/PBR만/pn.png', data: img(2) },
        { name: 'materials/PBR만/pr.png', data: img(3) },
        { name: 'materials/색과PBR/c.png', data: img(4) },
        { name: 'materials/색과PBR/pn.png', data: img(5) },
        { name: 'materials/색과PBR/pr.png', data: img(6) },
      ],
    },
  );
}

const open = (bytes: Uint8Array, pbr = true): Scene3d => {
  const img = readSkpImages(bytes);
  return skpToScene(bytes, { textures: img.materials, ...(pbr ? { pbrTextures: img.pbr } : {}) });
};
const meshOf = (s: Scene3d, mat: string): Mesh3d => s.meshes.find((m) => m.name?.startsWith(`${mat} ·`))!;
const finite = (a: ArrayLike<number> | undefined): boolean => !!a && Array.from(a).every(Number.isFinite);
const WARN = /^그림 한 장 크기가 깨진 PBR 재질 1개는 PBR 그림 없이 칠했습니다$/;

describe('427차 무늬·PBR 그림 한 장 크기 칸이 규격 밖', () => {
  it('2021 이후 색 무늬 한 장 크기 0·음수·수가 아님·무한·아주 작음·큼: 1인치로 그린다 — 무늬 좌표 유한, 무늬 그대로, 알림 없음(388차 꼴 가드)', () => {
    const one = meshOf(open(model({ cw: 1 })), '색무늬');
    expect(one.texture).toBeDefined();
    expect(finite(one.uvs)).toBe(true);
    for (const cw of [0, -1, NaN, Infinity, -Infinity, 1e-40, 1e300]) {
      const s = open(model({ cw }));
      const m = meshOf(s, '색무늬');
      expect(m.texture, String(cw)).toBe(one.texture);
      expect(finite(m.uvs), String(cw)).toBe(true);
      expect(Array.from(m.uvs!), String(cw)).toEqual(Array.from(one.uvs!));
      expect(s.warnings ?? [], String(cw)).toEqual([]);
    }
  });

  it('2020 이하 무늬 크기 0·음수·수가 아님·무한: 1인치로 그린다(388차 꼴 가드)', () => {
    const tiny = pngRgb(2, 2, () => [120, 80, 40]);
    const spec = (width: number): MfcSpec => ({
      schemas: 'v15',
      materials: [{ name: '나무', color: [0, 0, 0, 0], texture: { image: tiny, path: 'wood.png', width, height: 10, avg: [140, 100, 60, 255] } }],
      root: squareEntities({ faces: [{ ...squareEntities().faces![0]!, front: 0 }] }),
    });
    const uvOf = (s: Scene3d): number[] => Array.from(s.meshes.find((m) => m.uvs)?.uvs ?? []);
    const one = uvOf(open(mfcFile(spec(1))));
    expect(one.length).toBeGreaterThan(0);
    for (const width of [0, -1, NaN, Infinity]) {
      const s = open(mfcFile(spec(width)));
      expect(uvOf(s), String(width)).toEqual(one);
      expect(one.every(Number.isFinite)).toBe(true);
    }
  });

  it('색 무늬 없는 PBR 재질의 한 장 크기가 규격 밖: 그림 없이 재질 색·값으로 칠하고 알림 하나(전에는 알림 없이 뺌)', () => {
    const good = open(model());
    expect(good.warnings ?? []).toEqual([]);
    const g = meshOf(good, 'PBR만');
    expect(g.normalTexture).toBeDefined();
    expect(g.roughnessTexture).toBeDefined();
    expect(finite(g.uvs)).toBe(true);
    const bads: [string, string][] = [
      ['0', '5'],
      ['-1', '5'],
      ['a', '5'],
      ['Infinity', '5'],
      ['5', '1e300'],
      ['1e-40', '5'],
      ['NaN', 'NaN'],
    ];
    const silent: string[] = [];
    for (const [px, py] of bads) {
      const what = `${px} × ${py}`;
      const s = open(model({ px, py }));
      const m = meshOf(s, 'PBR만');
      // 그림은 그대로(PBR 그림·무늬 좌표 없음 — 그림을 받지 못한 칸의 배율도 값으로 쓰지 않는 55차 규칙, 재질 색은 남음) — 다른 재질은 멀쩡한 파일과 같다
      expect(m.normalTexture, what).toBeUndefined();
      expect(m.roughnessTexture, what).toBeUndefined();
      expect(m.uvs, what).toBeUndefined();
      expect(m.roughness, what).toBeUndefined();
      expect(Array.from(m.colors ?? []).slice(0, 3), what).toEqual(Array.from(g.colors ?? []).slice(0, 3));
      expect(meshOf(s, '색과PBR').normalTexture, what).toBeDefined();
      if (!(s.warnings ?? []).some((w) => WARN.test(w))) silent.push(what);
      else expect(s.warnings, what).toHaveLength(1);
    }
    expect(silent).toEqual([]);
  });

  it('색 무늬가 있는 재질의 PBR 칸이 깨져도(색 무늬 한 장 크기를 씀) 그대로·알림 없음, PBR을 받지 않으면(휴대 기기 꼴) 알림 없음', () => {
    const s = open(model({ qx: '0' }));
    const m = meshOf(s, '색과PBR');
    expect(m.normalTexture).toBeDefined();
    expect(m.roughnessTexture).toBeDefined();
    expect(finite(m.uvs)).toBe(true);
    expect(s.warnings ?? []).toEqual([]);
    expect(open(model({ px: '0' }), false).warnings ?? []).toEqual([]);
  });
});
