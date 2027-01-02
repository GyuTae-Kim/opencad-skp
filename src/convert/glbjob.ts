/**
 * 558차: 해석 워커의 GLB 요청(parse.worker.ts가 GLB를 고른 때만 받는 조각). 무늬 그림을 glTF가 받는 꼴(PNG·JPEG)로 갖춰 glb.ts에 넘긴다.
 *
 * - PNG·JPEG는 파일의 바이트 그대로 넣는다(다시 누르지 않고 크기도 줄이지 않는다). 색을 바꾼 무늬는 앱이 여는 것과 같은 손질(worker/textures.ts)로 PNG를 만들고,
 *   GIF·BMP·WebP는 풀어 PNG로 바꾼다. 못 하면 그 재질은 평균색이고 앱 열기와 같은 경고 줄을 남긴다.
 * - 559차: 재질의 법선·거칠기·금속·가림 그림도 넣는다(파일의 그림을 그대로 쓸 수 있으면 그 바이트). glTF는 거칠기·금속이 한 그림의 초록·파랑 채널이고
 *   법선의 초록이 위라, 따로인 거칠기·금속 그림은 한 장으로 모으고 매끈함(roughness_texture_invert)과 DirectX 꼴 법선은 뒤집어 PNG로 다시 만든다.
 * - 크기로 막지 않는다. 모으다 메모리가 모자라면 그대로 던져 워커가 메모리 글로 답한다(oom.ts).
 * - 보이는 면·알림·숨겨서 뺀 수는 STL·OBJ와 같다(meshjob.ts). 다만 모형에 놓은 그림(SketchUp Image)은 무늬를 입힌 면이라 넣는다.
 */
import type { Mesh3d, Scene3d, Texture3d } from 'opencad-viewer3d/types';
import { imageInfo } from 'opencad-viewer3d/texture';
import { openingParts } from '../app/tagnodes';
import type { MeshResult, MeshScope, ObjNames, SceneParts } from '../app/protocol';
import type { SkpTextureInfo } from '../index';
import { isOutOfMemory } from '../oom';
import type { SkpMaterialStat } from '../scene';
import { dropPbrMaps, dropTexture, prepareSceneTextures } from '../worker/textures';
import { flattenPerspective } from './bend';
import { type GlbImage, mapKeys, sceneToGlb } from './glb';
import { triCount } from './meshfile';
import { checkScope, hiddenTriangles, meshNotes, meshRefusal, modelUnitOf, WRITE_SHARE } from './meshjob';

/** 푼 그림 → PNG 바이트(보통 방향) */
async function toPng(bmp: ImageBitmap): Promise<Uint8Array> {
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2D 그리기 문맥이 없습니다');
  ctx.drawImage(bmp, 0, 0);
  bmp.close();
  return new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());
}

/** 무늬 하나 → GLB에 넣을 그림. 앱이 여는 것과 같은 손질(색 바꾸기·투명 화소 재기 — 줄이지 않는다)이 안 되면 null */
export async function glbImage(t: Texture3d, info: SkpTextureInfo | undefined): Promise<GlbImage | null> {
  // 무늬 하나만 든 장면으로 손질한다(그물이 없어 못 하면 그 장면에서 무늬만 빠진다)
  const one = { name: '', units: 'unknown', meshes: [], lines: [], textures: [t], meta: { textures: info ? [info] : [] } } satisfies Scene3d;
  if ((await prepareSceneTextures(one, Infinity, undefined, { swatches: false })).dropped) return null;
  const mime = imageInfo(t.data!)?.mime;
  if (!info?.colorize && (mime === 'image/png' || mime === 'image/jpeg')) {
    t.bitmap?.close();
    return { data: t.data!, mime, alpha: !!t.alpha };
  }
  const bmp = t.bitmap ?? (await decode(t));
  return { data: await toPng(bmp), mime: 'image/png', alpha: !!t.alpha };
}

const decode = (t: Texture3d): Promise<ImageBitmap> =>
  createImageBitmap(new Blob([t.data as Uint8Array<ArrayBuffer>], { type: t.mime ?? 'application/octet-stream' }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });

/** 그림들을 풀어(크기가 다르면 큰 쪽에 맞춰) 화소마다 paint가 RGB를 적은 PNG로. 없는 그림은 null 화소 */
async function repaint(list: readonly (Texture3d | undefined)[], paint: (out: Uint8ClampedArray, i: number, px: readonly (Uint8ClampedArray | null)[]) => void): Promise<GlbImage> {
  const bmps: (ImageBitmap | null)[] = [];
  try {
    for (const t of list) bmps.push(t ? await decode(t) : null);
    const width = Math.max(...bmps.map((b) => b?.width ?? 0));
    const height = Math.max(...bmps.map((b) => b?.height ?? 0));
    const c = new OffscreenCanvas(width, height);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('2D 그리기 문맥이 없습니다');
    const px = bmps.map((b) => {
      if (!b) return null;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(b, 0, 0, width, height);
      return ctx.getImageData(0, 0, width, height).data;
    });
    const out = ctx.getImageData(0, 0, width, height);
    for (let i = 0; i < out.data.length; i += 4) {
      paint(out.data, i, px);
      out.data[i + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
    return { data: new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()), mime: 'image/png', alpha: false };
  } finally {
    for (const b of bmps) b?.close();
  }
}

/** 재질 그림 하나(glb.ts mapKeys의 열쇠) → GLB에 넣을 그림 */
function mapImage(scene: Scene3d, m: Mesh3d, role: string, key: string): Promise<GlbImage> {
  const find = (id: string | undefined): Texture3d | undefined => (id === undefined ? undefined : scene.textures?.find((t) => t.id === id));
  const plain = find(key);
  if (plain) {
    const mime = imageInfo(plain.data!)?.mime;
    if (mime === 'image/png' || mime === 'image/jpeg') return Promise.resolve({ data: plain.data!, mime, alpha: false });
    return decode(plain).then(async (b) => ({ data: await toPng(b), mime: 'image/png', alpha: false }));
  }
  if (role === 'normal')
    return repaint([find(m.normalTexture)], (out, i, [n]) => {
      out[i] = n![i]!;
      out[i + 1] = 255 - n![i + 1]!;
      out[i + 2] = n![i + 2]!;
    });
  // 없는 쪽은 배율만 남게 흰색(1)
  return repaint([find(m.roughnessTexture), find(m.metallicTexture)], (out, i, [r, b]) => {
    out[i] = 255;
    out[i + 1] = !r ? 255 : m.roughnessInvert ? 255 - r[i + 1]! : r[i + 1]!;
    out[i + 2] = b ? b[i + 2]! : 255;
  });
}

/** 보이는 면이 쓰는 색 무늬 → 그림. 못 만든 무늬는 장면에서 떼고(평균색) 경고 줄을 남긴다. 푼 그림을 여럿 함께 들지 않게 하나씩 한다 */
async function glbImages(scene: Scene3d, parts: SceneParts): Promise<Map<string, GlbImage>> {
  const out = new Map<string, GlbImage>();
  const meshes = parts.flatMap(([i]) => scene.meshes[i] ?? []);
  const none = (e: unknown): null => {
    if (isOutOfMemory(e)) throw e;
    return null;
  };
  const infos = new Map(((scene.meta?.textures ?? []) as SkpTextureInfo[]).map((t) => [t.id, t] as const));
  const used = new Set(meshes.flatMap((m) => [m.texture, m.backTexture]));
  let dropped = 0;
  for (const t of scene.textures ?? []) {
    if (!used.has(t.id) || !t.data) continue;
    const img = await glbImage({ ...t }, infos.get(t.id)).catch(none);
    if (img) out.set(t.id, img);
    else {
      dropTexture(scene, t.id);
      dropped++;
    }
  }
  // 재질 그림: 하나라도 못 만들면 그 그물은 색 무늬만(앱이 여는 것처럼 배율도 함께 뗀다)
  const bad = new Set<string>();
  for (const m of meshes) {
    if (!m.uvs) continue;
    for (const [role, key] of Object.entries(mapKeys(m))) {
      if (out.has(key) || bad.has(key)) continue;
      const img = await mapImage(scene, m, role, key).catch(none);
      if (img) out.set(key, img);
      else bad.add(key);
    }
  }
  if (bad.size) {
    dropPbrMaps(scene, (m) => Object.values(mapKeys(m)).some((k) => bad.has(k)));
    scene.warnings = [...(scene.warnings ?? []), `재질의 법선·거칠기·금속 그림 ${bad.size.toLocaleString('en-US')}개는 풀지 못해 넣지 않았습니다`];
  }
  if (dropped) scene.warnings = [...(scene.warnings ?? []), `무늬 그림 ${dropped.toLocaleString('en-US')}개는 풀거나 색을 바꾸지 못해 평균색으로 그렸습니다`];
  return out;
}

/** 560차: 파일을 막 열었을 때 보이는 것에 모서리 선까지(변환 쪽) — 앱에서 막 연 파일을 그대로 저장할 때와 같은 범위 */
const openingScope = (s: Scene3d): MeshScope => ({ parts: openingParts(s, true, true), edges: true, hidden: hiddenTriangles(s), meshes: s.meshes.length, triangles: s.meshes.reduce((n, m) => n + triCount(m), 0) });

/** 장면 → GLB(meshjob.ts sceneToMeshFile과 같은 결과 꼴). 준 장면은 그대로 둔다(무늬 손질은 사본에). scope: 앱 화면에서 고른 범위(559차), edges: 범위 없이 모서리 선도(560차 변환 쪽) */
export async function sceneToGlbFile(from: Scene3d, name: string, progress: (fraction: number, stage: string) => void = () => {}, names?: ObjNames, chosen?: MeshScope, edges = false): Promise<MeshResult> {
  const refused = meshRefusal(from, name);
  if (refused) return refused;
  const scope = chosen ?? (edges ? openingScope(from) : undefined);
  checkScope(from, scope);
  progress(1 - WRITE_SHARE, 'glb');
  const stats = from.meta?.materialStats as SkpMaterialStat[] | undefined;
  const scene: Scene3d = { ...from, meshes: from.meshes.map((m) => ({ ...m })), meta: { ...from.meta, ...(stats ? { materialStats: stats.map((s) => ({ ...s })) } : {}) } };
  const parts = scope?.parts ?? openingParts(scene);
  const images = await glbImages(scene, parts);
  // 560차: 원근 무늬는 삼각형을 나눠 편다. 그림을 넣는 면만
  const has = (id: string | undefined): boolean => id !== undefined && images.has(id);
  const flat = flattenPerspective(scene, parts, (m) => [has(m.texture) || Object.values(mapKeys(m)).some(has), has(m.backTexture)]);
  const { data, triangles, segments, meshes } = sceneToGlb(flat.scene, images, names, flat.scene === scene ? scope : { hidden: 0, meshes: 0, triangles: 0, ...scope, parts: flat.parts });
  const modelUnit = modelUnitOf(from);
  const base = modelUnit ? { modelUnit } : {};
  if (!triangles && !segments) return { ...base, data: new ArrayBuffer(0), triangles: 0, meshes: 0 };
  return { ...base, data, triangles, meshes, ...meshNotes(scene, name, scope), ...(flat.bent ? { bent: true } : {}), ...(segments ? { segments } : {}) };
}
