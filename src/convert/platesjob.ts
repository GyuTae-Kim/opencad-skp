/** 563차: 워커 안의 「판 부품 목록」 한 건 — 장면과 범위 → 목록과, 윤곽을 줄지어 놓은 DXF 바이트(순수 — 시험이 워커 없이 부른다) */
import type { Scene3d } from 'opencad-viewer3d/types';
import type { MeshResult, MeshScope } from '../app/protocol';
import { mmPerSceneUnit } from '../app/units';
import { outlineDxf } from './dxf';
import { matesOf } from './mates';
import { checkScope, meshNotes, meshRefusal } from './meshjob';
import { plateShapes, plateSheet, scenePlates } from './plates';

export function sceneToPlates(scene: Scene3d, name: string, scope: MeshScope): MeshResult {
  const refused = meshRefusal(scene, name);
  if (refused) return refused;
  checkScope(scene, scope);
  const r = scenePlates(scene, scope);
  const out: MeshResult = { data: new ArrayBuffer(0), triangles: 0, meshes: 0, plates: r ? r.list : 'none' };
  if (!r) return out;
  const { notice, warnings } = meshNotes(scene, name, scope);
  const said = { ...out, ...(notice ? { notice } : {}), ...(warnings ? { warnings } : {}) };
  if (!r.list.rows.length) return said;
  const { loops, texts, size } = plateSheet(r, mmPerSceneUnit(scene.units), scope.plates!.label, scope.plates!.loose);
  r.list.size = size;
  const { joins, lone } = matesOf(r, mmPerSceneUnit(scene.units));
  if (joins.length) r.list.joins = joins;
  if (lone.length) r.list.lone = lone;
  return { ...said, shapes: plateShapes(r, mmPerSceneUnit(scene.units)), data: new TextEncoder().encode(outlineDxf(loops, size, r.list.unit, texts)).slice().buffer };
}
