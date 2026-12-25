/**
 * 600차: 「도면 한 벌」의 음영 그림 — 보고 있는 뷰어를 그 장면의 모습으로 잠깐 바꿔 찍고 곧 되돌린다. 그리는 일이 부른 자리에서 끝나므로 화면은 깜박이지 않고 보기 기록에도 남지 않는다(561차의 renderPaper와 같다)
 *
 * - 흰 바탕에 밝은 테마로, 하늘 · 땅 · 격자 · 축선 · 안개 · 고른 것의 강조 없이. 그리기 방식과 모서리 색, 그림자는 장면의 것
 * - 치수와 글은 찍지 않는다: 선 그림과 같은 것을 위에 얹는다(sheetlay.ts linesSvg)
 * - 되돌리는 것은 앱이 지금 문서에서 다시 건다(restore)
 */
import type { SectionPlane, Viewer3d } from 'opencad-viewer3d';
import type { CameraState } from 'opencad-viewer3d/camera';
import { h } from './dom';
import { hiddenNodeRanges, hiddenSelection, itemVisible, revealGhostRanges, revealHiddenRanges, type SkpDoc, tagColors } from './doc';
import { DEFAULT_EDGE_COLOR, edgeLooks, lineColorOverrides, type LineView } from './linecontrast';
import type { MeshCut } from './protocol';
import { withFov } from './scenecam';
import { sectionItems } from './sections';
import type { Subject } from './sheetscene';
import { lightingForShadow, shadowOrDefault, usesSun } from './sun';
import { offTags } from './tagnodes';
import { normalizeRanges } from './tree';

/** 그림의 촘촘함(인치마다 화소) */
const DPI = 220;

/** 그림 자리에 꼭 맞게 자른 그림. d: 그 장면의 모습으로 바꾼 문서의 사본 */
export async function shootScene(v: Viewer3d, d: SkpDoc, s: Subject, cuts: readonly MeshCut[], camera: CameraState, size: readonly [number, number], restore: () => void): Promise<Blob> {
  const [w, tall] = size;
  const view = v.canvas.clientWidth / v.canvas.clientHeight;
  // 3D 보기 안에 그림 자리가 다 들어오게 넓힌다
  const more = Math.max(tall, w / view) / tall;
  const put = camera.projection === 'perspective' ? withFov(camera, 2 * Math.atan(Math.tan(camera.fovY / 2) * more)) : { ...camera, distance: camera.distance * more };
  const { meshes, lines, points = [] } = d.scene;
  const was = v.getCamera();
  const planes = v.sections.map(({ normal, offset, id, caps, outline, plane, items, ranges }): SectionPlane => ({ normal, offset, caps, outline, plane, ...(id ? { id } : {}), ...(items || ranges ? { items: [...(items ?? []), ...(ranges ?? [])] } : {}) }));
  const [grid, axes, look, mode] = [v.gridVisible, v.axesVisible, v.axesStyle, s.plan?.renderMode ?? null];
  const ranges = hiddenNodeRanges(d);
  for (const [item, list] of [...revealGhostRanges(d), ...revealHiddenRanges(d)]) ranges.set(item, normalizeRanges([...(ranges.get(item) ?? []), ...list]));
  const idOf = (item: number): string => (meshes[item] ?? lines[item - meshes.length])!.id;
  // 떨어뜨려 놓은 부품의 사본이나 견주는 앞 판처럼 문서의 것이 아닌 그물
  const extra = (v.scene?.meshes ?? []).filter((m) => !d.meshIndex.has(m.id));
  let shot: Promise<Blob>;
  try {
    const off = offTags(d);
    for (const t of d.tags) v.setGroupVisible(t.name, !off.has(t.name));
    for (let i = 0; i < meshes.length + lines.length; i++) v.setItemVisible(idOf(i), itemVisible(d, i) && !d.annotationKind.has(idOf(i)));
    for (const p of [...points, ...extra]) v.setItemVisible(p.id, false);
    // 화면에서 숨겨 둔 구간도 이 장면에서는 보일 수 있다
    for (let i = 0; i < meshes.length + lines.length; i++) v.setHiddenRanges(idOf(i), ranges.has(i) ? hiddenSelection(d, i, ranges.get(i)!) : null);
    v.setSections(cuts.length ? cuts.map((c): SectionPlane => ({ normal: c.normal, offset: c.offset, caps: 'closed', plane: false, ...(c.node >= 0 && d.tree ? { items: sectionItems(d.tree, d.scene, c.node) } : {}) })) : null);
    if (mode) v.setRenderMode(mode);
    v.highlight(null);
    v.highlightRanges(null);
    v.setHighlightSegments(null);
    v.setBackground(null);
    v.setGridVisible(false);
    v.setAxesStyle(null);
    v.setAxesVisible(false);
    v.setFog(null);
    const shadow = s.page?.shadow && { ...d.shadow, ...s.page.shadow };
    if (shadow) v.setLighting(shadow.display || usesSun(shadow) ? lightingForShadow(shadowOrDefault(shadow), shadow.display === true) : null);
    // 자른 자리는 화면의 분홍 대신 회색으로
    v.setTheme({ base: 'light', background: '#ffffff', section: '#404040' });
    const edge = s.plan?.style?.edgeColor ?? d.style?.edgeColor ?? null;
    const paper = { mode: mode ?? 'shadedEdges', theme: 'light', backdrop: [1, 1, 1], sky: null } as const satisfies LineView;
    const colors = lineColorOverrides(lines, paper, (id) => d.annotationKind.has(id), edge, !!d.edgeColoring);
    for (const l of lines) if (!d.annotationKind.has(l.id)) v.setItemColor(l.id, colors.get(l.id) ?? null);
    const looks = edgeLooks(paper, edge, DEFAULT_EDGE_COLOR);
    const { profiles, hiddenEdges, hiddenEdgesShaded } = v.renderOptions;
    v.setRenderOptions({ profiles: profiles && { width: profiles.width, color: looks.profile }, hiddenEdges: hiddenEdges ? { opacity: hiddenEdges, shaded: hiddenEdgesShaded, color: looks.edge } : null, edgeColor: looks.edge });
    const tagged = s.plan?.style?.colorByTag;
    if (tagged !== undefined) {
      const tags = tagged ? tagColors(d) : null;
      for (const m of meshes) v.setItemColor(m.id, tags?.get(m.id) ?? null);
    }
    v.setCamera(put);
    shot = v.toBlob({ scale: (Math.max(tall, w / view) * DPI) / 25.4 / v.canvas.clientHeight / (v.snapshotSize().width / v.canvas.clientWidth), overlays: false });
  } finally {
    v.setCamera(was);
    v.setSections(planes.length ? planes : null);
    for (const item of ranges.keys()) v.setHiddenRanges(idOf(item), null);
    for (const m of extra) v.setItemVisible(m.id, true);
    for (const l of lines) if (!d.annotationKind.has(l.id)) v.setItemColor(l.id, null);
    v.setGridVisible(grid);
    v.setAxesVisible(axes);
    v.setAxesStyle(look);
    restore();
  }
  const bmp = await createImageBitmap(await shot);
  const q = bmp.height / Math.max(tall, w / view);
  const c = h('canvas', { width: Math.max(1, Math.round(w * q)), height: Math.max(1, Math.round(tall * q)) });
  c.getContext('2d')!.drawImage(bmp, (c.width - bmp.width) / 2, (c.height - bmp.height) / 2);
  bmp.close();
  return await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('그림을 만들지 못했습니다'))), 'image/png'));
}
