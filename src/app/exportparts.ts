/**
 * 559차: 앱 화면에서 STL·OBJ·GLB로 저장할 범위 — 지금 보이는 항목(그물·모형 모서리)과 그 안의 구간, 고른 것의 구간(순수 셈, 저장 창 exportmesh.ts가 쓴다).
 *
 * - 보이는 것 = 뷰어에 건 것과 같은 판정(app.ts refreshItemVisibility·setGroupVisible): 켜 둔 태그·폴더, 숨기거나 분리한 것, 「숨긴 형상 보기」·「숨긴 개체 보기」,
 *   장면이 다시 보인 숨긴 개체. 파일을 막 연 상태에서는 STL 변환 쪽의 openingParts와 같은 구간이다.
 * - 고른 것 = 강조하는 것과 같다. 노드는 그 안쪽까지, 정의는 놓인 인스턴스를 모두. 그 가운데 지금 보이는 것만 넣는다.
 * - 단면·그리기 방식·태그 색 칠하기는 형상을 바꾸지 않으므로 보지 않는다. 주석(치수·지시선·보조선·단면 기호)은 모형의 모서리가 아니라 넣지 않는다.
 * - 모형에 놓은 그림(SketchUp Image)은 GLB에만 넣는다(STL·OBJ는 519차 — SketchUp의 STL 내보내기처럼 면·그룹·컴포넌트만).
 */
import type { IndexRange } from 'opencad-viewer3d';
import type { Scene3d } from 'opencad-viewer3d/types';
import { hiddenNodeRanges, itemVisible, MODEL_EDGE_ID, revealGhostRanges, revealHiddenRanges, selectedDefinitionNodes, selectedNode, selectionIds, selectionRanges, type Selection, type SkpDoc } from './doc';
import { triangleCount } from './faces';
import type { MeshScope, SceneParts } from './protocol';
import { offTags } from './tagnodes';
import { isSplit, mergeNodeRanges, normalizeRanges, subtractRanges, type TreeView } from './tree';

/** 항목의 삼각형(그물)·선분(모서리 묶음) 수 */
const primCount = (s: Scene3d, item: number): number => {
  const m = s.meshes[item];
  return m ? triangleCount(m) : Math.floor((s.lines[item - s.meshes.length]?.positions.length ?? 0) / 6);
};
const itemCount = (s: Scene3d, item: number, shown: readonly IndexRange[] | null): number => (shown ? shown.reduce((n, r) => n + r.count, 0) : primCount(s, item));

/** 지금 화면에 보이는 그물과 모형 모서리(부드러운·숨긴 모서리는 켜 둔 때만) */
export function visibleParts(d: SkpDoc): SceneParts {
  const s = d.scene;
  const off = offTags(d);
  const hidden = new Map<number, IndexRange[]>();
  for (const from of [hiddenNodeRanges(d), revealGhostRanges(d), revealHiddenRanges(d)])
    for (const [item, list] of from) {
      const cur = hidden.get(item);
      hidden.set(item, cur ? normalizeRanges([...cur, ...list]) : list);
    }
  const out: SceneParts = [];
  for (let item = 0; item < s.meshes.length + s.lines.length; item++) {
    const x = s.meshes[item] ?? s.lines[item - s.meshes.length]!;
    if (item >= s.meshes.length && !MODEL_EDGE_ID.test(x.id)) continue;
    if ((x.group !== undefined && off.has(x.group)) || !itemVisible(d, item)) continue;
    const gone = hidden.get(item);
    const shown = gone ? subtractRanges([{ start: 0, count: primCount(s, item) }], gone) : null;
    if (!shown || shown.length) out.push([item, shown]);
  }
  return out;
}

/** 고른 것의 항목과 구간(보이지 않는 것까지) — 강조(doc.ts selectionIds·selectionRanges)와 같은 것 */
function selectedParts(d: SkpDoc, sel: Selection): SceneParts {
  const s = d.scene;
  const t = d.tree;
  const node = sel.kind === 'outline' || sel.kind === 'node' ? selectedNode(d, sel) : null;
  const nodes = node !== null && node >= 0 ? [node] : selectedDefinitionNodes(d, sel);
  if (t && nodes.length && !t.runsDropped) {
    const own = new Map<number, IndexRange[] | null>(mergeNodeRanges(t, s, nodes));
    // 삼각형 없이 모서리만 실은 그물(선으로만 그린 「항상 카메라 보기」 — 556차)은 구간이 없다
    for (const n of nodes) if (isSplit(t, n)) for (let k = t.meshFirst[n]!; k < t.meshEnd[n]!; k++) if (!own.has(k) && s.meshes[k]!.edges) own.set(k, null);
    return [...own].sort((a, b) => a[0] - b[0]);
  }
  // 구간을 모르는 큰 나무나 나무 없는 문서: 강조하는 항목째
  const at = (id: string): number => d.meshIndex.get(id) ?? (d.lineIndex.has(id) ? s.meshes.length + d.lineIndex.get(id)! : -1);
  const out = new Map<number, IndexRange[] | null>();
  for (const [id, list] of selectionRanges(d, sel) ?? []) out.set(at(id), list);
  for (const id of selectionIds(d, sel)) out.set(at(id), null);
  return [...out].filter(([item]) => item >= 0).sort((a, b) => a[0] - b[0]);
}

/** 모형에 놓은 그림(나무 노드 종류 2)과 그 안쪽을 뺀다(tagnodes.ts openingParts와 같은 뜻) */
function withoutPictures(scene: Scene3d, t: TreeView | null, parts: SceneParts): SceneParts {
  if (!t?.kind.includes(2)) return parts;
  const pic = new Uint8Array(t.count);
  const deep: number[] = [];
  for (let i = 0; i < t.count; i++) {
    const p = t.parent[i]!;
    if (p >= 0 && pic[p]) pic[i] = 1;
    else if (t.kind[i] === 2) {
      pic[i] = 1;
      if (!isSplit(t, i)) deep.push(i);
    }
  }
  const ranges = mergeNodeRanges(t, scene, deep);
  return parts.flatMap(([item, shown]): SceneParts => {
    const owner = t.itemOwner[item]!;
    if (owner >= 0 && pic[owner]) return [];
    const gone = ranges.get(item);
    if (!gone) return [[item, shown]];
    const left = subtractRanges(shown ?? [{ start: 0, count: primCount(scene, item) }], gone);
    return left.length ? [[item, left]] : [];
  });
}

/** 두 구간 목록이 겹치는 곳(null = 전부) */
const overlap = (a: IndexRange[] | null, b: IndexRange[] | null, count: number): IndexRange[] | null => (!a ? b : !b ? a : subtractRanges(a, subtractRanges([{ start: 0, count }], b)));

/**
 * 저장할 범위. sel을 주면 고른 것 가운데 보이는 것만. pictures: 모형에 놓은 그림도(GLB), edges: 모형 모서리도(GLB에서 고른 때).
 * hidden은 범위 안에서 보이지 않아 뺀 삼각형 수 — 장면이 다시 보인 숨긴 개체는 보통 색 사본이 보이므로 뺀 것이 아니다(변환 쪽 meshjob.ts hiddenTriangles와 같은 셈)
 */
export function exportScope(d: SkpDoc, o: { sel?: Selection | null; pictures: boolean; edges: boolean }): MeshScope {
  const s = d.scene;
  const all = visibleParts(d);
  const want: SceneParts = o.sel ? selectedParts(d, o.sel) : s.meshes.map((_, item) => [item, null]);
  const seen = new Map(all);
  let parts = !o.sel
    ? all
    : want.flatMap(([item, list]): SceneParts => {
        const shown = seen.get(item);
        if (shown === undefined) return [];
        const both = overlap(list, shown, primCount(s, item));
        return !both || both.length ? [[item, both]] : [];
      });
  const mesh = ([item]: SceneParts[number]): boolean => item < s.meshes.length;
  let hidden = 0;
  for (const [item, list] of want.filter(mesh)) if (!d.revealOf.has(s.meshes[item]!.id)) hidden += itemCount(s, item, list);
  for (const [item, list] of parts.filter(mesh)) hidden -= itemCount(s, item, list);
  if (!o.edges) parts = parts.filter(mesh);
  if (!o.pictures) parts = withoutPictures(s, d.tree, parts);
  return { parts, ...(o.edges ? { edges: true } : {}), hidden: Math.max(0, hidden), meshes: s.meshes.length, triangles: s.meshes.reduce((n, m) => n + triangleCount(m), 0) };
}

/** 범위에 적을 것이 있나: 삼각형, 모서리를 넣는 때는 선분(카메라를 보는 그물의 모서리는 그물에 실려 있다)도 */
export const scopeEmpty = (d: Pick<SkpDoc, 'scene'>, scope: MeshScope): boolean =>
  !scope.parts.some(([item, list]) => itemCount(d.scene, item, list) > 0 || (scope.edges && !!d.scene.meshes[item]?.edges?.length));
