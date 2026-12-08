/**
 * 438차: 재질이 가리킨 색 무늬 그림이 꾸러미에 없을 때 고르는 대체 그림(README 남은 일 — 77차 「가리킨 항목이 꾸러미에 없으면
 * 예전처럼 자기 폴더의 첫 그림」). 자기 폴더의 첫 그림(꾸러미 차례)이 법선·거칠기 같은 PBR 그림이면 그것을 색 무늬로 입혔다
 * (56·57차는 색 무늬 없는 PBR 재질만 PBR 그림을 뺐다). 이제 같은 규칙으로 PBR 그림이 아닌 첫 그림을 고르고(미리보기 thumbnail.jpg면
 * 미리보기 그대로 — 미리보기와 재질 색 가운데 어느 쪽이 맞는지는 근거가 없어 바꾸지 않음), 그런 그림이 없으면 색 무늬 그림을 두지 않는다(재질 색).
 * 가리킨 그림이 있는 재질·PBR 칸이 없는 재질은 그대로다(대조).
 */
import { describe, expect, it } from 'vitest';
import type { Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import { readSkpImages, skpToScene } from '../../src/index';
import { edge, entities, face, materialXml, modelDat, pngRgb, skpFile, vertex } from '../build';

const sq = (id0: number, x: number): { vertices: Uint8Array[]; edges: Uint8Array[] } => ({
  vertices: [vertex(id0, x, 0, 0), vertex(id0 + 1, x + 100, 0, 0), vertex(id0 + 2, x + 100, 100, 0), vertex(id0 + 3, x, 100, 0)],
  edges: [edge(id0 + 10, id0, id0 + 1), edge(id0 + 11, id0 + 1, id0 + 2), edge(id0 + 12, id0 + 2, id0 + 3), edge(id0 + 13, id0 + 3, id0)],
});
const loop = (id0: number): [number, boolean][][] => [[0, 1, 2, 3].map((k) => [id0 + 10 + k, false] as [number, boolean])];

/** <mat:pbrMR>(표본 꼴 — 법선 pn.png·거칠기 pr.png 켬) */
const PBR =
  '    <mat:pbrMR xScale="10" yScale="10">\n' +
  '      <mat:enable_metalness>0</mat:enable_metalness>\n      <mat:enable_roughness>1</mat:enable_roughness>\n' +
  '      <mat:roughness_texture_invert>0</mat:roughness_texture_invert>\n      <mat:enable_normal>1</mat:enable_normal>\n' +
  '      <mat:enable_occlusion>0</mat:enable_occlusion>\n' +
  '      <mat:roughness_texture id="3" path="./pr.png" file_name="C:/x/pr.png"/>\n' +
  '      <mat:normal_texture id="4" path="./pn.png" file_name="C:/x/pn.png"/>\n' +
  '      <mat:metallicFactor>1</mat:metallicFactor>\n      <mat:roughnessFactor>0.7</mat:roughnessFactor>\n' +
  '      <mat:normalMapStyle>0</mat:normalMapStyle>\n      <mat:normalScale>1</mat:normalScale>\n' +
  '      <mat:occlusionStrength>1</mat:occlusionStrength>\n      <mat:baseColorFactor>4294967295</mat:baseColorFactor>\n' +
  '    </mat:pbrMR>\n';
/** 색 무늬 a.png를 가리키는 material.xml — to를 주면 꾸러미 뿌리 꼴 공유 경로로(77차), pbr이면 PBR 칸을 붙인다 */
const texXml = (name: string, o: { to?: string; pbr?: boolean } = {}): string => {
  let s = materialXml(name, [120, 100, 80], 1, 0, true, { file: 'a.png', width: 8, height: 8 });
  if (o.to) s = s.replace('path="./a.png"', `path="${o.to}"`);
  if (o.pbr) s = s.replace('  </mat:material>', `${PBR}  </mat:material>`);
  return s;
};

const MATS: [number, string][] = [
  [1, '공유없음'],
  [2, '자기없음'],
  [3, '이름다름'],
  [4, '주인'],
  [5, '공유있음'],
  [6, '미리보기만'],
];
const img = (seed: number): Uint8Array => pngRgb(2, 2, (x, y) => [x * 100 + seed, y * 100, seed * 3]);

function file(): Uint8Array {
  const sqs = MATS.map(([id], k) => sq(id * 100, k * 150));
  const root = entities(undefined, {
    vertices: sqs.flatMap((s) => s.vertices),
    edges: sqs.flatMap((s) => s.edges),
    faces: MATS.map(([id]) => face(id * 100 + 50, [0, 0, 1, 0], loop(id * 100), { material: id })),
  });
  return skpFile(modelDat({ materials: MATS, root }), {
    materials: [
      // 공유 경로가 꾸러미에 없는 그림을 가리킴 — 자기 폴더는 법선 그림이 꾸러미 차례로 미리보기보다 앞
      ['공유없음', texXml('공유없음', { to: 'materials/없음/a.png', pbr: true })],
      // 자기 폴더 ./a.png를 가리키는데 a.png가 없고 거칠기 그림만 있음
      ['자기없음', texXml('자기없음', { pbr: true })],
      // 자기 폴더 ./a.png가 없고 법선 그림 뒤에 이름이 다른 그림(b.png)이 있음
      ['이름다름', texXml('이름다름', { pbr: true })],
      ['주인', texXml('주인')],
      ['공유있음', texXml('공유있음', { to: 'materials/주인/a.png', pbr: true })],
      ['미리보기만', texXml('미리보기만', { to: 'materials/없음/a.png' })],
    ],
    extra: [
      { name: 'materials/공유없음/pn.png', data: img(1) },
      { name: 'materials/공유없음/thumbnail.jpg', data: img(2) },
      { name: 'materials/자기없음/pr.png', data: img(3) },
      { name: 'materials/이름다름/pn.png', data: img(4) },
      { name: 'materials/이름다름/b.png', data: img(5) },
      { name: 'materials/주인/a.png', data: img(6) },
      { name: 'materials/공유있음/pn.png', data: img(7) },
      { name: 'materials/공유있음/thumbnail.jpg', data: img(8) },
      { name: 'materials/미리보기만/thumbnail.jpg', data: img(9) },
    ],
  });
}

const meshOf = (s: Scene3d, mat: string): Mesh3d | undefined => s.meshes.find((m) => m.name?.startsWith(`${mat} ·`));

describe('가리킨 색 무늬 그림이 꾸러미에 없을 때의 대체 그림(438차)', () => {
  it('PBR 그림을 색 무늬로 고르지 않는다 — PBR 그림이 아닌 첫 그림, 없으면 색 무늬 그림 없음', () => {
    const imgs = readSkpImages(file());
    const path = new Map(imgs.materials.map((m) => [m.folder, m.path] as const));
    expect(path.get('공유없음')).toBe('materials/공유없음/thumbnail.jpg');
    expect(path.has('자기없음')).toBe(false);
    expect(path.get('이름다름')).toBe('materials/이름다름/b.png');
  });

  it('대조: 가리킨 그림이 있으면 그것, PBR 칸이 없는 재질의 대체는 예전처럼 첫 그림(미리보기)', () => {
    const imgs = readSkpImages(file());
    const path = new Map(imgs.materials.map((m) => [m.folder, m.path] as const));
    expect(path.get('주인')).toBe('materials/주인/a.png');
    expect(path.get('공유있음')).toBe('materials/주인/a.png');
    expect(path.get('미리보기만')).toBe('materials/미리보기만/thumbnail.jpg');
    expect(imgs.materials.length).toBe(5);
  });

  it('장면: 대체 그림이 PBR 그림뿐인 재질은 색 무늬 없이 재질 색으로, 다른 재질은 무늬 그대로', () => {
    const bytes = file();
    const s = skpToScene(bytes, { textures: readSkpImages(bytes).materials });
    expect(meshOf(s, '자기없음')!.texture).toBeUndefined();
    for (const m of ['공유없음', '이름다름', '주인', '공유있음', '미리보기만']) expect(meshOf(s, m)!.texture).toBeDefined();
  });
});
