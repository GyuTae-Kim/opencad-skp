/**
 * 태그가 꺼진 그룹·컴포넌트의 안쪽 숨기기(508차, 순수 함수 — 첫 화면에는 싣지 않는다: 앱은 annotations.ts와 함께 받고, STL 변환은 openingMeshes를 쓴다).
 *
 * 장면 묶음(그물·모서리의 group)은 형상에 가장 가까운 태그 하나라, 바깥 그룹의 태그를 꺼도 안쪽 그룹·면이 다른 태그를 달았으면 그대로 보였다.
 * SketchUp은 요소 자신과 감싼 그룹·컴포넌트의 태그가 모두 켜져 있어야 보인다 — 그 노드를 사용자가 숨긴 노드처럼 다룬다(doc.ts itemVisible·hiddenNodeRanges·nodeHiddenByUser).
 */
import type { IndexRange } from 'opencad-viewer3d';
import type { LineSet3d, Mesh3d, Scene3d } from 'opencad-viewer3d/types';
import { folderHidden, MODEL_EDGE_ID, openingTags, readExtras, readReveal, tagHidden, type SkpDoc } from './doc';
import { triangleCount } from './faces';
import type { SceneParts } from './protocol';
import { isSplit, mergeNodeRanges, nodePath, nodeRanges, nodeTag, readTree, subtractRanges } from './tree';

type TagState = Pick<SkpDoc, 'scene' | 'tree' | 'tags' | 'tagFolders' | 'hiddenFolders' | 'hiddenTags' | 'annotationRuns' | 'lineIndex'>;

/** 실제로 꺼진 태그 이름(태그 자신 또는 든 폴더) */
export const offTags = (d: TagState): Set<string> => new Set(d.tags.filter((t) => d.hiddenTags.has(t.name) || folderHidden(d, t.folder)).map((t) => t.name));

/** 항목(그물 차례, 모서리는 그물 수 + 차례)의 묶음 태그 */
const groupOf = (d: TagState, item: number): string | undefined => (d.scene.meshes[item] ?? d.scene.lines[item - d.scene.meshes.length])?.group;

/** 노드마다 태그가 꺼진 맨 바깥 조상(자신 포함, 없으면 -1). 태그 없는 노드는 바깥 태그를 따른다(맨 위면 기본 태그) — 부모가 늘 먼저 온다 */
function topOff(d: TagState, off: ReadonlySet<string>): Int32Array {
  const t = d.tree!;
  const base = d.tags.find((x) => x.default)?.name;
  const top = new Int32Array(t.count);
  for (let i = 0; i < t.count; i++) {
    const p = t.parent[i]!;
    const tag = nodeTag(t, i);
    top[i] = p >= 0 && top[p]! >= 0 ? top[p]! : off.has(tag) && (tag !== base || p < 0) ? i : -1;
  }
  return top;
}

/**
 * 태그가 꺼진 노드 가운데 그 태그 묶음을 꺼도 안쪽에 다른 태그 형상(그물·모서리·치수선 등)이 남는 맨 바깥 노드들(SkpDoc.hiddenTagNodes).
 * 안쪽이 모두 같은 태그인 흔한 노드는 묶음 끄기로 다 숨으므로 넣지 않는다(큰 모형에서 태그마다 수만 노드의 구간을 다시 모으지 않게)
 */
export function tagHiddenNodes(d: TagState): Set<number> {
  const out = new Set<number>();
  const t = d.tree;
  const off = offTags(d);
  if (!t || !t.tagNames.some((n) => off.has(n))) return out;
  const top = topOff(d, off);
  const see = (group: string | undefined, node: number): void => {
    if (node >= 0 && top[node]! >= 0 && !off.has(group ?? '')) out.add(top[node]!);
  };
  t.itemOwner.forEach((n, i) => see(groupOf(d, i), n));
  t.runItem.forEach((item, r) => see(groupOf(d, item), t.runNode[r]!));
  for (const [id, runs] of d.annotationRuns) {
    const group = d.scene.lines[d.lineIndex.get(id) ?? -1]?.group;
    for (const n of runs.node) see(group, n);
  }
  return out;
}

/** 노드 안쪽 형상이 모두 꺼진 태그로 숨었으면 그 태그 이름들(노드·조상의 태그와 안쪽 묶음), 하나라도 태그로는 켜져 있으면 빈 목록 */
export function tagsHiding(d: TagState, node: number): string[] {
  const t = d.tree!;
  const off = offTags(d);
  const top = topOff(d, off);
  const names = new Set(nodePath(t, node).map((n) => nodeTag(t, n)));
  for (let r = t.runFirst[node]!; r < t.runEnd[node]!; r++) {
    const group = groupOf(d, t.runItem[r]!) ?? '';
    if (!off.has(group) && top[t.runNode[r]!]! < 0) return [];
    names.add(group);
  }
  return [...names].filter((n) => off.has(n));
}

/** 노드 안쪽 형상이 하나도 보이지 않는지(항목 보이기와 숨긴 구간 — 형상이 없거나 구간을 모르면 거짓) */
export function nodeEmpty(d: Pick<SkpDoc, 'scene' | 'tree'>, node: number, visible: (item: number) => boolean, hidden: ReadonlyMap<number, readonly IndexRange[]>): boolean {
  const own = [...nodeRanges(d.tree!, d.scene, node)];
  return own.length > 0 && !own.some(([item, list]) => visible(item) && subtractRanges(list, hidden.get(item)).length);
}

/**
 * 파일을 막 열었을 때 보이는 그물(SKP STL 변환 쪽 — convert/meshjob.ts가 해석 워커 안에서 부른다). 앱이 문서를 처음 보일 때와 같은 판정:
 * 파일에서 숨긴 태그·태그 폴더(createDoc — 뷰어 setGroupVisible), 부드러운·숨긴 형상과 장면이 다시 보이는 숨김 인스턴스(itemVisible — 처음에는 끈다),
 * 꺼진 태그를 단 그룹의 안쪽(508차 — 다른 태그를 단 것도. 나누지 않은 깊은 노드는 그 삼각형만 뺀다).
 * 처음 열 때는 사용자가 숨긴 나무 노드·바깥 목록 항목이 없고, 주석(치수·지시선·보조선·단면 기호)은 선분이라 그물에 없다.
 * 519차: images가 거짓이면 그림(SketchUp Image — 나무 노드 종류 2)과 그 안쪽도 뺀다(STL·OBJ 변환 — SketchUp STL 내보내기는 면·그룹·컴포넌트만 담고 그림은 건너뛴다).
 * 나누지 않은 깊은 그림은 그 삼각형만 빼므로, 구간을 버린 큰 나무(구간 200만 넘음)나 나무에 들지 못한 단계(노드 50만 넘음)의 그림은 남는다(508차 태그와 같은 한계)
 */
export function openingMeshes(scene: Scene3d, images = true): Mesh3d[] {
  return cutMeshes(scene, openingParts(scene, images));
}

/**
 * 그물의 그 구간만(559차 — 앱 화면에서 고른 범위도 이것으로 자른다). null = 그물 그대로.
 * 560차: 구간이 쓰는 꼭짓점만 남긴다 — OBJ는 꼭짓점을 모두 적어, 숨기거나 고르지 않은 것의 꼭짓점이 면 없는 점으로 남았다
 */
export function cutMeshes(scene: Scene3d, parts: SceneParts): Mesh3d[] {
  return parts.map(([item, shown]) => {
    const m = scene.meshes[item]!;
    if (!shown) return m;
    const at = new Map<number, number>();
    const indices: number[] = [];
    const positions: number[] = [];
    for (const r of shown)
      for (let k = 3 * r.start; k < 3 * (r.start + r.count); k++) {
        const i = m.indices?.[k] ?? k;
        let to = at.get(i);
        if (to === undefined) {
          at.set(i, (to = at.size));
          positions.push(m.positions[3 * i]!, m.positions[3 * i + 1]!, m.positions[3 * i + 2]!);
        }
        indices.push(to);
      }
    return { ...m, positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
  });
}

/**
 * 558차: openingMeshes의 판정만 — 보이는 그물의 차례(scene.meshes)와 보이는 삼각형 구간(null = 전부). GLB는 이것으로 나무 구간을 노드마다 나눈다.
 * 560차: edges면 보이는 모형 모서리 묶음(그물 수 + 차례)도 — GLB에 모서리 선을 넣을 때(앱의 exportparts.ts visibleParts와 같은 구간)
 */
export function openingParts(scene: Scene3d, images = true, edges = false): SceneParts {
  const extras = readExtras(scene);
  const reveal = readReveal(scene);
  const t = readTree(scene);
  const d: TagState = { scene, tree: t, ...openingTags(scene), annotationRuns: new Map(), lineIndex: new Map() };
  const items: (Mesh3d | LineSet3d)[] = edges ? [...scene.meshes, ...scene.lines] : scene.meshes;
  const shown = [...items.entries()].filter(([item, m]) => (item < scene.meshes.length || MODEL_EDGE_ID.test(m.id)) && !reveal.has(m.id) && !extras?.soft.has(m.id) && !extras?.hidden.has(m.id) && !(m.group !== undefined && tagHidden(d, m.group)));
  const nodes = tagHiddenNodes(d);
  // 그림이거나 그림 안인 노드(부모가 늘 먼저 온다) — 맨 바깥 그림만 구간을 모은다
  const pic = !images && t?.kind.includes(2) ? new Uint8Array(t.count) : null;
  if (pic)
    for (let i = 0; i < t!.count; i++) {
      const p = t!.parent[i]!;
      if (p >= 0 && pic[p]) pic[i] = 1;
      else if (t!.kind[i] === 2) {
        pic[i] = 1;
        nodes.add(i);
      }
    }
  if (!t || !nodes.size) return shown.map(([item]) => [item, null]);
  const top = topOff(d, offTags(d));
  const ranges = mergeNodeRanges(t, scene, [...nodes].filter((n) => !isSplit(t, n)));
  return shown.flatMap(([item, m]): SceneParts => {
    const owner = t.itemOwner[item]!;
    if (owner >= 0 && (top[owner]! >= 0 || pic?.[owner])) return [];
    const hidden = ranges.get(item);
    return [[item, hidden ? subtractRanges([{ start: 0, count: item < scene.meshes.length ? triangleCount(m as Mesh3d) : m.positions.length / 6 }], hidden) : null]];
  });
}
