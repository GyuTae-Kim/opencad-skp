/** 562차: 워커 안의 「2D 윤곽(DXF) 저장」 한 건 — 장면과 범위 → DXF 바이트와 셈, 만들지 못하면 그 까닭(순수 — 시험이 워커 없이 부른다) */
import type { Scene3d } from 'opencad-viewer3d/types';
import type { MeshResult, MeshScope } from '../app/protocol';
import type { cutScene } from './cut';
import { outlineDxf } from './dxf';
import { checkScope, meshNotes, meshRefusal } from './meshjob';
import { sceneOutline } from './outline';

export function sceneToOutline(scene: Scene3d, name: string, scope: MeshScope, cut?: typeof cutScene): MeshResult {
  const refused = meshRefusal(scene, name);
  if (refused) return refused;
  checkScope(scene, scope);
  const did = cut?.(scene, { ...scope, edges: true });
  const r = did ? sceneOutline(did.scene, did.scope, scene) : sceneOutline(scene, scope);
  const out: MeshResult = { data: new ArrayBuffer(0), triangles: 0, meshes: 0, outline: typeof r === 'string' ? r : r.info };
  if (typeof r === 'string') return out;
  // 숨겨서 넣지 않은 수는 이 면과 상관없으므로 뺀다
  const { notice, warnings } = meshNotes(scene, name, scope);
  return { ...out, data: new TextEncoder().encode(outlineDxf(r.loops, r.info.size, r.info.unit)).slice().buffer, ...(notice ? { notice } : {}), ...(warnings ? { warnings } : {}) };
}
