/**
 * 파일 단면 → 코어 여러 단면 평면(순수 함수, DOM 없음). 55차: 구간 단면(코어 0.44.0)을 더하며 첫 화면 조각에서 빼 코어와 함께 받는다
 * (core.ts loadViewerCore — 단면은 뷰어가 있어야 쓰므로 뷰어를 만들 때 늘 받아 있다).
 */
import type { Scene3d, SectionItem, SectionPlane, Viewer3d } from 'opencad-viewer3d';
import type { SkpSectionPlaneMeta } from '../meta';
import { MAX_SECTION_PLANES, sectionIndexOfId, type SkpDoc } from './doc';
import { triangleCount } from './faces';
import type { MeshCut } from './protocol';
import { isAncestor, isSplit, nodeItemIds, nodeRanges, type TreeView } from './tree';

/**
 * 그룹·컴포넌트 안 단면이 자를 것(코어 SectionPlane.items): 따로 나눈 노드는 그 노드의 항목 id, 나누지 않은 깊은 노드는 그 노드 구간(nodeRanges —
 * 해석기가 재질·태그로 합친 그물 안의 삼각형·선분 번호, 코어 0.44.0 구간 단면 { id, start, count }). 카메라를 보는 그물은 삼각형을 모두 자르면
 * 그 윤곽선(그 배치의 모서리)도 자른다(edges: true — 숨김 구간과 같은 규칙). 구간을 버린 큰 나무(runsDropped)면 빈 목록(자를 수 없음).
 * 잘린 면 채우기: 노드 구간은 늘 배치 단위로 이어지고(구간 = 그 노드 아래 배치들의 면), 닫힌 입체 묶음(capGroup)에는 닫힌 배치만 들므로
 * 그 구간은 닫힌 입체들이다 — 코어는 같은 capGroup의 같은 갈래(같은 평면 모음)를 한 단위로 홀짝을 센다
 */
export function sectionItems(t: TreeView, scene: Scene3d, node: number): SectionItem[] {
  if (node < 0 || node >= t.count) return [];
  if (isSplit(t, node)) return nodeItemIds(t, scene, node);
  const out: SectionItem[] = [];
  for (const [it, list] of nodeRanges(t, scene, node)) {
    if (it < scene.meshes.length) {
      const mesh = scene.meshes[it]!;
      for (const r of list) out.push({ id: mesh.id, start: r.start, count: r.count });
      const e = mesh.edges;
      if (e && e.length >= 6 && list.length === 1 && list[0]!.start <= 0 && list[0]!.start + list[0]!.count >= triangleCount(mesh))
        out.push({ id: mesh.id, start: 0, count: Math.floor(e.length / 6), edges: true });
    } else {
      const line = scene.lines[it - scene.meshes.length];
      if (line) for (const r of list) out.push({ id: line.id, start: r.start, count: r.count });
    }
  }
  return out;
}

/**
 * 553차: 그 노드(와 안쪽)에 놓인 주석 선분 구간(치수선·지시선·안내선 — 묶음마다 노드 구간 meta.annotationRuns). 주석 선분은 형상 항목에 들지 않아
 * 그룹 안 단면이 글만 거르고 그 치수선·지시선은 잘린 쪽 허공에 남겼다. 이제 모형 단면처럼 선도 함께 자른다.
 * 단면 기호는 자르지 않는다(기호는 그 평면 위에 놓여 셈 오차로 끊길 수 있다 — 전처럼 모두 보인다)
 */
export function sectionNoteItems(d: Pick<SkpDoc, 'tree' | 'scene'> & Partial<Pick<SkpDoc, 'annotationRuns' | 'annotationKind'>>, node: number): SectionItem[] {
  const out: SectionItem[] = [];
  const t = d.tree;
  if (!t || node < 0 || node >= t.count || !d.annotationRuns?.size) return out;
  for (const line of d.scene.lines) {
    const runs = d.annotationRuns.get(line.id);
    if (!runs || d.annotationKind?.get(line.id) === 'sectionPlanes') continue;
    const total = Math.floor(line.positions.length / 6);
    for (let k = 0; k < runs.node.length; k++) {
      const n = runs.node[k]!;
      if (n !== node && !(n >= 0 && isAncestor(t, node, n))) continue;
      const end = k + 1 < runs.start.length ? runs.start[k + 1]! : total;
      if (end > runs.start[k]!) out.push({ id: line.id, start: runs.start[k]!, count: end - runs.start[k]! });
    }
  }
  return out;
}

/**
 * 553차: 파일 단면의 반투명 평면(코어 SectionOptions.plane)은 「단면 기호 보기」를 켰을 때 모형 단면에만 그린다. SketchUp은 단면 평면과 자른 모습을
 * 따로 켜고 끄는데(도움말), 전에는 단면 평면을 끈 파일도 모형 전체 크기의 평면이 겹쳐 형상을 덮었다. 그룹 안 단면은 그 그룹만 자르므로 모형 전체 크기 평면이 없다
 * (파일의 단면 기호가 그 그룹 크기로 그려진다)
 */
const planeShown = (d: Partial<Pick<SkpDoc, 'showSectionPlanes'>>, node: number): boolean => node < 0 && d.showSectionPlanes !== false;

/** 켜진 단면마다 자르는 노드(글·치수 라벨과 치수·지시선 끝 표시가 쓴다): 그룹 안 단면은 그 노드와 안쪽만, 모형 단면·축 단면은 null(모두) */
export function sectionScopes(
  v: Pick<Viewer3d, 'sections'>,
  d: Pick<SkpDoc, 'sectionPlanes' | 'tree'>,
): { normal: readonly number[]; offset: number; scope: ((node: number) => boolean) | null }[] {
  const t = d.tree;
  return v.sections.map((s) => {
    const k = sectionIndexOfId(s.id);
    const node = k === null ? -1 : (d.sectionPlanes.find((p) => p.index === k)?.node ?? -1);
    return { normal: s.normal, offset: s.offset, scope: node >= 0 && t ? (n: number): boolean => n === node || (n >= 0 && isAncestor(t, node, n)) : null };
  });
}

/** 560차: 켜진 단면을 「3D 파일 저장」의 자르기로(convert/cut.ts). 뒤집기는 코어의 normal·offset에 들어 있다 */
export const meshCuts = (v: Pick<Viewer3d, 'sections'>, d: Pick<SkpDoc, 'sectionPlanes'>): MeshCut[] =>
  v.sections.map((s) => ({ normal: [s.normal[0], s.normal[1], s.normal[2]], offset: s.offset, node: d.sectionPlanes.find((p) => p.index === sectionIndexOfId(s.id))?.node ?? -1 }));

/** 「단면 기호 보기」를 켜고 끄거나 장면이 바꾸면 켜져 있는 파일 단면의 반투명 평면을 맞춘다(축 단면은 그대로) */
export function syncSectionPlanes(v: Pick<Viewer3d, 'sections' | 'setSectionOptions'>, d: Pick<SkpDoc, 'sectionPlanes' | 'showSectionPlanes'>): void {
  v.sections.forEach((s, i) => {
    const k = sectionIndexOfId(s.id);
    if (k === null) return;
    const plane = planeShown(d, d.sectionPlanes.find((p) => p.index === k)?.node ?? -1);
    if (s.plane !== plane) v.setSectionOptions({ plane }, i);
  });
}

/**
 * 파일 단면(activeSections) → 코어 setSections 평면: 모형 단면은 장면 전체, 그룹·컴포넌트 안 단면은 그 노드 안쪽만 자른다(sectionItems —
 * 따로 나눈 노드는 항목, 나누지 않은 노드는 구간). 자를 것을 모르는 단면(구간을 버린 큰 나무·나무 밖 노드)과 코어 한도(MAX_SECTION_PLANES)를 넘는
 * 단면은 건너뛰고 수를 센다
 */
export function sectionPlanesFor(
  d: Pick<SkpDoc, 'tree' | 'scene'> & Partial<Pick<SkpDoc, 'annotationRuns' | 'annotationKind' | 'showSectionPlanes'>>,
  list: readonly { index: number; plane: Pick<SkpSectionPlaneMeta, 'node'>; normal: readonly number[]; offset: number }[],
  caps: 'closed' | 'none' | 'all',
): { planes: SectionPlane[]; applied: number[]; skipped: { scope: number; limit: number } } {
  const planes: SectionPlane[] = [];
  const applied: number[] = [];
  const skipped = { scope: 0, limit: 0 };
  for (const s of list) {
    const base: SectionPlane = { normal: [s.normal[0]!, s.normal[1]!, s.normal[2]!], offset: s.offset, caps, plane: planeShown(d, s.plane.node), id: `skp-section-${s.index}` };
    const node = s.plane.node;
    if (node >= 0) {
      const items = d.tree ? sectionItems(d.tree, d.scene, node) : [];
      if (!items.length) {
        skipped.scope++;
        continue;
      }
      // 형상을 자를 수 없는 단면이면 주석만 자르지 않는다(위에서 건너뜀)
      base.items = [...items, ...sectionNoteItems(d, node)];
    }
    if (planes.length >= MAX_SECTION_PLANES) {
      skipped.limit++;
      continue;
    }
    planes.push(base);
    applied.push(s.index);
  }
  return { planes, applied, skipped };
}
