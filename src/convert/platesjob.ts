/**
 * 563차: 워커 안의 「판 부품 목록」 한 건 — 장면과 범위 → 목록과, 윤곽을 줄지어 놓은 DXF 바이트(순수 — 시험이 워커 없이 부른다)
 * 572차: 앞 판과 견주기(platesVersus) — 두 파일을 차례로 읽어 저마다 목록을 만든 다음 목록끼리 견준다. 장면은 한 번에 하나만 쥔다
 * 597차: 어느 묶음을 철물로 셀지 고르는 데 드는 표(app/goods.ts)를 목록과 함께 준다. 견줄 때는 철물의 조각을 두 판에서 모두 빼고 견준다: 지금 판은 화면이 뺀 것 그대로, 앞 판은 고른 것을 같은 셈에 넣어
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import type { GoodsPicks, MeshResult, MeshScope, PlateGoods, PlatePiece } from '../app/protocol';
import type { SkpTreeInfo } from '../meta';
import type { SkpMaterialStat } from '../scene';
import { apartsOf } from '../app/apartmesh';
import { type Cut, cutList, spotsOf } from '../app/aside';
import { meshMaterials, readTreeInfo } from '../app/doc';
import { asideOf, goodsTable } from '../app/goods';
import { openingParts } from '../app/tagnodes';
import { readTree } from '../app/tree';
import { mmPerSceneUnit } from '../app/units';
import { barMiters, barWorks } from './bars';
import { outlineDxf } from './dxf';
import { laysOf } from './lays';
import { matesOf } from './mates';
import { millRows } from './mills';
import { triCount } from './meshfile';
import { checkScope, meshNotes, meshRefusal, modelUnitOf } from './meshjob';
import { reachOf } from './outline';
import { partPrints } from './partprint';
import { carveSeats, type Plate, type PlateSheet, plateShapes, plateSheet, scenePlates } from './plates';
import type { VersusSide } from './versus';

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
  const { loops, texts, size } = plateSheet(r, mmPerSceneUnit(scene.units), scope.plates!.label, scope.plates!.loose, scope.plates!.bar);
  r.list.size = size;
  // 579차: 각재의 가공은 면마다의 자리로
  r.reps.forEach((p, i) => {
    const works = p.bar ? barWorks(p, mmPerSceneUnit(scene.units)) : [];
    if (works.length) r.list.rows[i]!.works = works;
    // 586차: 판의 넓은 면에 곧게 판 것의 크기(가공마다의 합계)
    const mills = p.bar ? [] : millRows(p, mmPerSceneUnit(scene.units));
    if (mills.length) r.list.rows[i]!.mills = mills;
    // 588차: 원뿔과 V홈 등의 고리(가공 도면의 자리)
    if (r.list.rows[i]!.carves && !p.bar) r.list.rows[i]!.seats = carveSeats(p, mmPerSceneUnit(scene.units));
    const miters = barMiters(p, mmPerSceneUnit(scene.units), works);
    if (miters) r.list.rows[i]!.miters = miters;
    if (p.bar) r.list.rows[i]!.frame = frameOf(r.pieces[i]![0]!);
  });
  const turns = turnsOf(scene);
  if (turns) r.list.turns = turns;
  const { joins, lone, bare } = matesOf(r, mmPerSceneUnit(scene.units));
  if (joins.length) r.list.joins = joins;
  if (lone.length) r.list.lone = lone;
  const goods = tableOf(scene, r);
  const loose = new Set(spotsOf(goods, asideOf(goods, { goods: goods.kinds.map((x) => x.key) })).concat(spotsOf(goods, asideOf(goods, {}))).map((x) => `${x.row} ${x.nth}`));
  const mouths = loose.size ? bare(([row, nth]: PlatePiece) => loose.has(`${row} ${nth}`)) : [];
  goods.rounds = Int32Array.from(r.reps.flatMap((p) => [p.rough, p.guessed]));
  const frames = r.pieces.flatMap((l, row): [number, number[][]][] => (r.reps[row]!.bar && l.length > 1 ? [[row, l.map(frameOf)]] : []));
  if (frames.length) goods.frames = new Map(frames);
  if (mouths.length) goods.mouths = mouths;
  return { ...said, goods, shapes: plateShapes(r, mmPerSceneUnit(scene.units)), prints: partPrints(r, mmPerSceneUnit(scene.units)), lays: laysOf(r), data: new TextEncoder().encode(outlineDxf(loops, size, r.list.unit, texts)).slice().buffer };
}

/** 597차: 어느 묶음을 철물 하나로 셀지 고르는 데 드는 표. 목록에 놓인 방향(turns)을 먼저 적어 두어야 한다 */
function tableOf(scene: Scene3d, { list }: Pick<PlateSheet, 'list'>): PlateGoods {
  const tree = readTree(scene);
  const d = { scene, tree, treeInfo: readTreeInfo(scene, tree), ...meshMaterials(scene, (scene.meta?.materialStats ?? []) as SkpMaterialStat[]) };
  const steps = goodsTable(d, list, apartsOf(d, list));
  for (;;) {
    const x = steps.next();
    if (x.done) return x.value;
  }
}
/** 597차: 목록에서 뺀 부품들을 셈하던 것에서도 뺀다 */
function cutSheet(r: PlateSheet, x: Cut | null): PlateSheet {
  if (!x) return r;
  const of = <T,>(l: readonly T[]): T[] => x.from.map((row) => l[row]!);
  return { ...r, list: x.list, rings: of(r.rings), bores: of(r.bores), slots: of(r.slots), cones: of(r.cones), trenches: of(r.trenches), reps: of(r.reps), pieces: x.from.map((row) => r.pieces[row]!.filter((_, nth) => x.seat(row, nth))) };
}

/** 594차: 노드마다 온 모형에서의 세 축(PlateList.turns). 배치 행렬을 내지 않은 장면이면 null */
function turnsOf(scene: Scene3d): Int16Array | null {
  const m = (scene.meta?.treeInfo as SkpTreeInfo | undefined)?.matrix;
  const t = readTree(scene);
  if (!m || !t) return null;
  const world = new Float64Array(9 * t.count);
  const out = new Int16Array(9 * t.count);
  // 부모는 늘 자식보다 앞에 있다
  for (let i = 0; i < t.count; i++) {
    const up = t.parent[i]!;
    for (let c = 0; c < 3; c++) {
      const v = [0, 1, 2].map((r) => m[16 * i + 4 * c + r]!);
      if (up >= 0) v.splice(0, 3, ...[0, 1, 2].map((r) => v.reduce((s, x, k) => s + world[9 * up + 3 * k + r]! * x, 0)));
      const long = Math.hypot(...v) || 1;
      v.forEach((x, r) => {
        world[9 * i + 3 * c + r] = x;
        out[9 * i + 3 * c + r] = Math.round((1000 * x) / long);
      });
    }
  }
  return out;
}

/** 579차: 놓인 각재의 여섯 면의 가운데(PlateBarWork.face의 차례로 왼쪽 끝부터 뒷면까지, 장면 좌표 세 수씩) */
function frameOf({ pose: { u, v, n, o, at }, size: [L, W, T], rings }: Plate): number[] {
  const [x0, y0] = reachOf(rings.filter((r) => r.layer === 'OUTLINE'));
  const [x, y, z] = [x0 + L / 2 - at[0], y0 + W / 2 - at[1], T / 2 - at[2]];
  const c = [0, 1, 2].map((k) => o[k]! + x * u[k]! + y * v[k]! + z * n[k]!);
  return ([[u, -L], [u, L], [v, W], [v, -W], [n, T], [n, -T]] as const).flatMap(([way, by]) => c.map((q, k) => q + (way[k]! * by) / 2));
}

/** 572차: 파일을 막 열었을 때 화면에 보이는 것만(그림은 빼고) — 앞 판에서 볼 범위 */
export const openingScope = (scene: Scene3d): Pick<MeshScope, 'parts' | 'hidden' | 'meshes' | 'triangles'> => ({ parts: openingParts(scene, false), hidden: 0, meshes: scene.meshes.length, triangles: scene.meshes.reduce((n, m) => n + triCount(m), 0) });

type Side = VersusSide & Pick<MeshResult, 'notice' | 'warnings' | 'modelUnit'> & { /** 597차: 철물이라 뺀 부품의 수 */ aside: number };
/** 한 파일의 목록. 읽지 못했으면 그 알림. out: 뺄 부품들의 자리, picks: 철물 목록에서 고른 것 */
function sideOf(scene: Scene3d, name: string, scope: MeshScope, { out, picks }: { out?: readonly number[]; picks?: GoodsPicks }): Side | { refused: MeshResult } {
  const refused = meshRefusal(scene, name);
  if (refused) return { refused };
  checkScope(scene, scope);
  const all = scenePlates(scene, scope);
  if (!all) return { refused: { data: new ArrayBuffer(0), triangles: 0, meshes: 0, plates: 'none' } };
  // 578차: 면들은 장면을 쥔다
  delete all.faces;
  let spots = (out ?? []).flatMap((row, k) => (k % 2 ? [] : [{ row, nth: out![k + 1]!, why: 1 }]));
  if (picks) {
    const turns = turnsOf(scene);
    const goods = tableOf(scene, { list: turns ? { ...all.list, turns } : all.list });
    spots = spotsOf(goods, asideOf(goods, picks));
  }
  const sheet = cutSheet(all, cutList(all.list, spots, { tree: readTree(scene) }));
  const { hidden: _, ...notes } = meshNotes(scene, name, scope);
  const modelUnit = modelUnitOf(scene);
  return { sheet, mm: mmPerSceneUnit(scene.units), aside: spots.length, ...notes, ...(modelUnit ? { modelUnit } : {}) };
}

/** 앞 판과 지금 판의 부품을 견준다. read: 파일 하나를 장면으로(차례로 한 번씩) */
export async function platesVersus(scope: MeshScope, name: string, read: (which: 'was' | 'now') => Promise<Scene3d>): Promise<MeshResult> {
  // 읽기 전에 받는다(받지 못하면 오래 읽기 전에 끝난다)
  const { versus } = await import('./versus');
  const { was: old, guess, label, out: less } = scope.plates!;
  const now = sideOf(await read('now'), name, scope, less ? { out: less } : {});
  if ('refused' in now) return now.refused;
  const side = async (): Promise<Side | { refused: MeshResult }> => {
    const scene = await read('was');
    return sideOf(scene, old!.name, { ...openingScope(scene), plates: { label, guess } }, old!.picks ? { picks: old!.picks } : {});
  };
  const was = await side();
  const out: MeshResult = { data: new ArrayBuffer(0), triangles: 0, meshes: 0, plates: now.sheet.list };
  if ('refused' in was) return { ...out, versus: { refused: was.refused.unsupported ?? was.refused.empty ?? { title: ['앞 판의 부품을 나눌 수 없습니다.'], text: ['모형이 커서 구성 나무가 없어 부품을 나눌 수 없습니다.'] } } };
  const { items, moved } = versus(was, now);
  return {
    ...out,
    versus: {
      rows: was.sheet.list.rows,
      prints: partPrints(was.sheet, was.mm),
      items,
      ...(moved ? { moved } : {}),
      ...(was.aside || now.aside ? { aside: [was.aside, now.aside] as [number, number] } : {}),
      ...(was.modelUnit && now.modelUnit && was.modelUnit !== now.modelUnit ? { units: [was.modelUnit, now.modelUnit] } : {}),
      ...(was.notice ? { notice: was.notice } : {}),
      ...(was.warnings ? { warnings: was.warnings } : {}),
    },
  };
}
