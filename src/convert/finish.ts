/**
 * 615차: 마감을 바꾼 장면(순수 셈, DOM 없음) — 고른 부품의 재질을 다른 재질로 바꾼 장면을 짓는다. 해석 워커가 부르고(platesjob.ts finishedPlates), 그 장면에서 부품을 다시 찾으므로 목록 · 재단 · 견적이 처음부터 그 재질로 그린 모형과 같은 길로 나온다. 화면은 app/finishview.ts다.
 * 모형 파일은 고치지 않는다.
 *
 * - 재질의 이름으로 바꾼다. 면의 앞과 뒤를 저마다 본다: 앞뒤가 다른 판에서 한쪽만 바꾸면 그쪽만 바뀌고, 두 쪽이 같은 재질이 되면 처음부터 그렇게 칠한 것과 같다
 * - 빈 이름은 재질을 칠하지 않은 면이다. 앞뒤 모두 칠하지 않은 면만 그렇게 본다(한쪽만 칠했으면 목록은 칠한 쪽의 재질을 적는다)
 * - 그룹에서 물려받은 재질도 그물에 이미 적혀 있어 따로 볼 것이 없다
 * - 그물 하나를 여러 부품이 나눠 쓴다: 바뀐 면만 떼어 새 그물로 두고, 새 재질과 그물의 이음(meta.materialStats)을 적는다. 자리와 모서리, 구성 나무는 그대로다
 * - 일의 양: 면의 수
 */
import type { Mesh3d, Rgba, Scene3d } from 'opencad-viewer3d/types';
import type { Apart } from '../app/apartmesh';
import type { FinishAsk, SceneParts } from '../app/protocol';
import type { SkpMaterialStat } from '../scene';
import { inOrder, type Made, rebuild, shownIn, splitOff } from './remesh';

/** 재질을 칠하지 않은 면에 해석기가 붙인 이름 */
export const BARE = '기본 재질';
const WHITE: Rgba = [1, 1, 1, 1];
type Swap = ReadonlyMap<string, string>;
/** 면의 앞뒤 재질 → 바꾼 앞뒤. 그대로면 null */
export function swapped(front: string, back: string, swap: Swap): [string, string] | null {
  if (!front && !back) { const to = swap.get(''); return to === undefined ? null : [to, to]; }
  const [f, b] = [front, back].map((s) => (s ? (swap.get(s) ?? s) : s)) as [string, string];
  return f === front && b === back ? null : [f, b];
}
/** 그물의 앞뒤를 그 재질로. 뒤가 앞과 같으면 앞뒤를 가르지 않은 그물이다. color: 재질의 색(칠하지 않은 것은 null) */
export function painted(m: Mesh3d, was: readonly [string, string], [front, back]: readonly [string, string], color: (name: string) => Rgba | null): Mesh3d {
  const { backColor, backTexture, backUvs, backUvTransform, ...rest } = m;
  const same = front === back || (!back && !backColor);
  const out: Mesh3d = { ...rest };
  if (front !== was[0]) {
    for (const k of ['texture', 'uvs', 'uvTransform', 'colors', 'normalTexture', 'normalScale', 'normalFlipY', 'roughness', 'metallic', 'metallicRoughnessTexture', 'roughnessTexture', 'metallicTexture', 'roughnessInvert', 'occlusionTexture'] as const) delete (out as unknown as Record<string, unknown>)[k];
    out.color = color(front) ?? m.color;
  }
  if (same) return out;
  if (back === was[1] && backColor) return { ...out, backColor, ...(backTexture ? { backTexture } : {}), ...(backUvs ? { backUvs } : {}), ...(backUvTransform ? { backUvTransform } : {}) };
  return { ...out, backColor: color(back) ?? backColor ?? m.color };
}

/** aparts: 부품들(apartsOf의 차례), parts: 그 부품들을 찾은 범위. 새 장면에서의 같은 범위도 준다 */
export function finishScene(scene: Scene3d, aparts: readonly Apart[], ask: FinishAsk, parts: SceneParts): { scene: Scene3d; parts: SceneParts } {
  const stats = (scene.meta?.materialStats ?? []) as SkpMaterialStat[];
  const [fronts, backs] = [new Map<string, string>(), new Map<string, string>()];
  for (const s of stats) { const behind = new Set(s.backMeshIds); for (const id of s.meshIds) (behind.has(id) ? backs : fronts).set(id, s.name === BARE ? '' : s.name); }
  const colors = new Map<string, Rgba>([...stats.map((s) => [s.name, s.color] as const), ...ask.paints]);
  const color = (name: string): Rgba | null => (name ? (colors.get(name) ?? null) : (colors.get(BARE) ?? null));
  /** 부품마다 바꿀 것 */
  const by = new Map<number, Map<string, string>>();
  for (const { own, from, to } of ask.swaps) for (const i of own) by.set(i, (by.get(i) ?? new Map<string, string>()).set(from, to));
  /** 그물마다: 삼각형 → 새 앞뒤의 번호(0: 그대로) */
  const marks = new Map<number, { of: Uint16Array; kinds: [string, string][] }>();
  for (const [i, swap] of by) for (const { item, tris } of aparts[i]?.from ?? []) {
    const { id } = scene.meshes[item]!;
    const to = swapped(fronts.get(id) ?? '', backs.get(id) ?? '', swap);
    if (!to) continue;
    let m = marks.get(item);
    if (!m) marks.set(item, (m = { of: new Uint16Array((scene.meshes[item]!.indices?.length ?? scene.meshes[item]!.positions.length / 3) / 3), kinds: [] }));
    let k = m.kinds.findIndex((x) => x[0] === to[0] && x[1] === to[1]);
    if (k < 0) k = m.kinds.push(to) - 1;
    for (const t of tris) m.of[t] = k + 1;
  }
  if (!marks.size) return { scene, parts };
  const more: Made<Mesh3d>[] = [];
  const added: (Uint32Array | null)[] = [];
  /** 재질의 이름 → 새 그물들과, 뒷면에만 칠한 것 */
  const seats = new Map<string, { ids: string[]; behind: string[] }>();
  const seat = (name: string): { ids: string[]; behind: string[] } => { const key = name || BARE; let s = seats.get(key); if (!s) seats.set(key, (s = { ids: [], behind: [] })); return s; };
  const { mesh, faceRuns, left } = splitOff(scene, parts, new Map([...marks].map(([item, { of, kinds }]) => [item, { of, kinds: kinds.length }])), ({ item, kind, cut, runs, first }) => {
    const m = scene.meshes[item]!;
    const [front, back] = marks.get(item)!.kinds[kind - 1]!;
    const id = `${m.id}~${kind}`;
    const { edges: _, ...bare } = painted(cut, [fronts.get(m.id) ?? '', backs.get(m.id) ?? ''], [front, back], color);
    void _;
    more.push({ item: { ...bare, id }, runs });
    added.push(first);
    seat(front).ids.push(id);
    if (back && back !== front) { const s = seat(back); s.ids.push(id); s.behind.push(id); }
  });
  const got = rebuild(scene, parts, { mesh, more });
  const known = new Set(stats.map((s) => s.name));
  const fresh = [...seats.keys()].filter((name) => !known.has(name)).map((name): SkpMaterialStat => ({ name, color: [...(color(name === BARE ? '' : name) ?? WHITE)] as SkpMaterialStat['color'], textured: false, faces: 0, area: 0, meshIds: [] }));
  const next = [...stats, ...fresh].map((s): SkpMaterialStat => { const x = seats.get(s.name); return x ? { ...s, meshIds: [...s.meshIds, ...x.ids], ...(s.backMeshIds || x.behind.length ? { backMeshIds: [...(s.backMeshIds ?? []), ...x.behind] } : {}) } : s; });
  const out = inOrder(scene, got.scene);
  out.meta = { ...out.meta, materialStats: next, faceRuns: [...faceRuns, ...added] };
  return { scene: out, parts: shownIn(got.parts, left) };
}
