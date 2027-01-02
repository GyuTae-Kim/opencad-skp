/**
 * 563차: 워커 안의 「판 부품 목록」 한 건 — 장면과 범위 → 목록과, 윤곽을 줄지어 놓은 DXF 바이트(순수 — 시험이 워커 없이 부른다)
 * 572차: 앞 판과 견주기(platesVersus) — 두 파일을 차례로 읽어 저마다 목록을 만든 다음 목록끼리 견준다. 장면은 한 번에 하나만 쥔다
 * 597차: 어느 묶음을 철물로 셀지 고르는 데 드는 표(app/goods.ts)를 목록과 함께 준다. 견줄 때는 철물의 조각을 두 판에서 모두 빼고 견준다: 지금 판은 화면이 뺀 것 그대로, 앞 판은 고른 것을 같은 셈에 넣어
 */
import type { Scene3d } from 'opencad-viewer3d/types';
import type { FaceReport, FacesAsk, GoodsPicks, InsideReport, MeshResult, MeshScope, PastAsk, PlateGoods, PlateList, PlatePiece, PlateRow, RowAsk, RowReport, SizeReport } from '../app/protocol';
import type { SkpTreeInfo } from '../meta';
import type { SkpMaterialStat } from '../scene';
import { apartsOf, boxOf } from '../app/apartmesh';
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

/** cross(615차): 결이 짧은 쪽을 따라가는 부품인가(plates.ts scenePlates) */
export function sceneToPlates(scene: Scene3d, name: string, scope: MeshScope, cross?: Parameters<typeof scenePlates>[2]): MeshResult {
  const refused = meshRefusal(scene, name);
  if (refused) return refused;
  checkScope(scene, scope);
  const r = scenePlates(scene, scope, cross);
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

/**
 * 614차: 가구 하나의 치수를 바꿔 지은 다음(resize.ts) 그 장면에서 같은 길로 부품을 다시 찾는다. 지은 것이 셈한 크기로 읽히는지와, 처음에는 맞던 붙는 자리와 구멍이 그대로 맞는지도 여기서 본다.
 * 짓지 못했으면 까닭만 준다
 */
export async function sizedPlates(scene: Scene3d, name: string, scope: MeshScope): Promise<MeshResult> {
  const { resizeScene } = await import('./resize');
  const { size: ask, hold: _, ...plates } = scope.plates!;
  void _;
  checkScope(scene, scope);
  const was = scenePlates(scene, scope);
  const none: MeshResult = { data: new ArrayBuffer(0), triangles: 0, meshes: 0, plates: was ? was.list : 'none' };
  if (!was) return none;
  const got = resizeScene(scene, was, ask!, scope.parts);
  if (!got.scene) return { ...none, sized: got.report };
  const { report } = got;
  const { out } = provedIn(scene, name, { ...scope, plates }, got, !!ask!.rest);
  if (!out) return { ...none, sized: report };
  const { meshes, lines, meta } = got.scene;
  const { tree, faceRuns, segmentCurves, materialStats } = meta as Record<string, unknown>;
  return { ...out, sized: { ...report, scene: { meshes, lines, meta: { tree, faceRuns, segmentCurves, ...(ask!.rest ? { materialStats } : {}) } } } };
}

type Resized = ReturnType<typeof import('./resize').resizeScene>;
/** 지은 장면에서 부품을 다시 찾아, 셈한 크기로 읽히는지와 처음에 맞던 붙는 자리와 구멍이 그대로 맞는지 본다(634차에 떼어 냄 — 줄의 폭을 나눈 것도 쓴다). 잃은 부품이 있으면 report.stops에 적고 out이 없다. rest: 나머지도 둔 온 장면이다, had: 앞의 고침에서 결이 짧은 쪽을 따라가게 된 부품 */
function provedIn(scene: Scene3d, name: string, scope: MeshScope, { report, scene: made, parts, before: first_, checks }: Resized, rest: boolean, had?: Parameters<typeof scenePlates>[2], /** 638차: 장 안의 선반 · 서랍 · 칸막이를 바꾼 것 */ inner = false): { out: MeshResult | null; crossed: Parameters<typeof scenePlates>[2] } {
  const [next, before] = [made!, first_!];
  const mm = mmPerSceneUnit(scene.units);
  const read = (x: { scene: Scene3d; parts: MeshScope['parts'] }, cross?: Parameters<typeof scenePlates>[2]): MeshResult => sceneToPlates(x.scene, name, { ...scope, parts: x.parts, hidden: rest && x.scene === next ? scope.hidden : 0, meshes: x.scene.meshes.length, triangles: x.scene.meshes.reduce((n, m) => n + triCount(m), 0) }, cross);
  const { sits, crossed: turned } = crossedIn(next, report, checks, mm);
  const crossed = had && turned ? ((node, bit) => had(node, bit) !== turned(node, bit)) as typeof turned : (turned ?? had);
  const [old, out] = [read(before), read({ scene: next, parts: parts! }, crossed)];
  if (typeof old.plates !== 'object' || typeof out.plates !== 'object') { report.stops = [{ why: 'lost', axis: 0 }]; return { out: null, crossed }; }
  /** 목록의 부품 하나하나가 처음의 어느 부품인가: 노드이거나, 한 노드에 여럿이면 자리로 */
  const known = (at: Scene3d, list: PlateList, where: 'was' | 'box'): { at: Map<number, PlateRow>; of: Map<string, number> } => {
    const l = apartsOf({ scene: at, tree: readTree(at) }, list);
    const byNode = new Map(l.flatMap((a) => (a.node >= 0 ? [[a.node, a] as const] : [])));
    const loose = l.flatMap((a) => (a.node >= 0 ? [] : [{ a, b: boxOf({ scene: at }, a) }]));
    const got = { at: new Map<number, PlateRow>(), of: new Map<string, number>() };
    for (const x of checks) {
      // 638차: 더한 부품은 처음 장면에 없다
      if (where === 'was' && x.like !== undefined) continue;
      const a = x.node >= 0 ? byNode.get(x.node) : loose.find(({ b }) => sits(b, x[where]))?.a;
      if (!a || a.row < 0) continue;
      got.at.set(x.i, list.rows[a.row]!);
      got.of.set(`${a.row} ${a.nth}`, x.i);
    }
    return got;
  };
  const [first, last] = [known(before.scene, old.plates, 'was'), known(next, out.plates, 'box')];
  // 두께와 가공의 수가 그대로여야 한다. 다보 줄을 더하거나 뺀 부품은 그만큼 다르다
  const count = (r: PlateRow): number => (r.mills?.length ?? 0) + (r.bores?.length ?? 0) + (r.slots?.length ?? 0) + (r.carves?.length ?? 0) + (r.works?.length ?? 0);
  // 638차: 더한 부품은 본보기와 견준다
  for (const { i, filled, more, loose, front, like = i } of checks) {
    const [p, q] = [first.at.get(like), last.at.get(i)];
    if (p && (loose || (inner && q && !!q.bar !== !!p.bar))) {
      // 한 줄에 묶인 것의 크기는 첫 것의 크기라 0.1 mm쯤 다를 수 있다. 638차: 판인지 각재인지는 같은 단면이 목록에 얼마나 있는지로도 갈리므로, 선반을 더하거나 빼 달리 읽혔으면 크기만 본다
      const up = (l: readonly number[]): number[] => [...l].sort((a, b) => a - b);
      const want = up([0, 1, 2].map((c) => front[1][1][c]! - front[1][0][c]!));
      if (!q || up(q.size).some((v, c) => Math.abs(v - want[c]!) > 0.3)) report.stops.push({ why: 'lost', axis: report.axes[0]?.axis ?? 0, i });
    } else if (p && (!q || !!q.bar !== !!p.bar || (!p.bar && Math.abs(q.size[2] - p.size[2] - more) > 0.05) || (!filled && count(q) !== count(p)) || (q.side !== p.side && !(inner && filled)))) report.stops.push({ why: 'lost', axis: report.axes[0]?.axis ?? 0, i });
  }
  if (report.stops.length) return { out: null, crossed };
  // 붙는 자리: 처음과 견줘 나빠진 것만
  const joints = (r: PlateList, of: ReadonlyMap<string, number>): Map<string, { off: number; bite: number; gap: number }> => {
    const m = new Map<string, { off: number; bite: number; gap: number }>();
    const own = (r.joins ?? []).filter((j) => [j.a, j.b].every(([row, nth]) => of.has(`${row} ${nth}`)));
    // 638차: 칸막이를 지나 너머의 선반에 박은 구멍은 이쪽 선반의 끝에 덮여도 어긋난 것이 아니다: 그 판의 두께만큼 떨어진 맞은편 면에서 짝을 만났다
    const met = inner ? own.flatMap((j) => j.pairs.flatMap((x) => (x.what === 'off' || x.what === 'only' ? [] : [{ j, p: x.p }]))) : [];
    const passed = (j: (typeof own)[number], p: readonly number[]): boolean => met.some((x) => x.j !== j && [x.j.a, x.j.b].some(([row, nth]) => [j.a, j.b].some((q) => q[0] === row && q[1] === nth) && Math.abs(Math.hypot(p[0]! - x.p[0], p[1]! - x.p[1], p[2]! - x.p[2]) * mm - r.rows[row]!.size[2]) < 0.2));
    for (const j of own) {
      const [a, b] = [j.a, j.b].map(([row, nth]) => of.get(`${row} ${nth}`)!) as [number, number];
      const key = `${Math.min(a, b)} ${Math.max(a, b)}`;
      const had = m.get(key) ?? { off: 0, bite: 0, gap: 0 };
      m.set(key, { off: had.off + j.pairs.filter((x) => x.what === 'off' || (x.what === 'only' && !passed(j, x.p))).length, bite: Math.max(had.bite, j.bite ?? 0), gap: Math.max(had.gap, j.gap ?? 0) });
    }
    return m;
  };
  const front = new Map(checks.map((x) => [x.i, x.front] as const));
  /** 처음에도 1 mm쯤 떨어져 있던 것은 소수 끝자리만으로 붙는 자리에 들고 난다: 네모끼리의 사이가 그대로면 떨어진 것이 아니다 */
  const kept = (a: number, b: number): boolean => {
    const [p, q] = [front.get(a)!, front.get(b)!];
    const [was, now] = ([0, 1] as const).map((k) => [0, 1, 2].reduce((m, c) => Math.max(m, p[k][0][c]! - q[k][1][c]!, q[k][0][c]! - p[k][1][c]!), -Infinity)) as [number, number];
    return was > -0.1 && now < was + 0.1;
  };
  const [was2, now2] = [joints(old.plates, first.of), joints(out.plates, last.of)];
  // 638차: 더한 부품의 붙는 자리는 본보기의 것과 견준다. 본보기가 그 판에 붙지 않았으면(다른 칸에 더한 것) 어긋난 것이 없어야 한다
  const model = new Map(checks.flatMap((x) => (x.like === undefined ? [] : [[x.i, x.like] as const])));
  for (const key of [...now2.keys()]) {
    const [a, b] = key.split(' ').map(Number) as [number, number];
    if (!model.has(a) && !model.has(b)) continue;
    const [p, q] = [model.get(a) ?? a, model.get(b) ?? b];
    was2.set(key, was2.get(`${Math.min(p, q)} ${Math.max(p, q)}`) ?? { off: 0, bite: 0, gap: Infinity });
  }
  for (const key of new Set([...was2.keys(), ...now2.keys()])) {
    const [p, q] = [was2.get(key), now2.get(key)];
    const [a, b] = key.split(' ').map(Number) as [number, number];
    const why = !q ? ((inner && (!front.has(a) || !front.has(b))) || kept(a, b) ? null : 'apart') : q.off > (p?.off ?? 0) ? 'holes' : q.bite > (p?.bite ?? 0) + 0.1 ? 'bite' : p && q.gap > p.gap + 0.1 ? 'apart' : null;
    if (why) report.worse.push({ a, b, why });
  }
  return { out, crossed };
}

/** 636차: 서랍의 통과 레일은 몸통에 붙은 것이 아니다. 바로 위의 판에서 멀어진 것을 맞던 자리가 떨어진 것으로 말하지 않는다 */
function unhung(report: FaceReport, { faces, make }: FacesAsk): void {
  // 637차: 홈에 넣은 알판은 여유만큼 울거미에서 떨어져 있다. 맞던 자리가 벌어진 것이 아니다
  const loose = new Set(make?.flatMap((m) => m.panes));
  report.worse = report.worse.filter((w) => w.why !== 'apart' || !(loose.has(w.a) || loose.has(w.b)));
  const [slid, front] = [new Map<number, number>(), new Map<number, number>()];
  faces.forEach((f, k) => { if (!f.box) return; front.set(f.i, k); for (const i of [...f.box.own, ...f.box.rails.flat()]) slid.set(i, k); });
  const of = (i: number): number | undefined => slid.get(i) ?? front.get(i);
  report.worse = report.worse.filter((w) => w.why !== 'apart' || of(w.a) === of(w.b) || !(slid.has(w.a) || slid.has(w.b)));
}

/** 615차: 긴 쪽이 바뀐 판은 처음의 결을 지킨다. 같은 크기가 된 다른 판과 한 줄로 묶이지 않는다. crossed: 그런 부품인가(없으면 undefined), sits: 상자가 셈한 자리에 있나(장면의 좌표) */
function crossedIn(next: Scene3d, report: SizeReport, checks: ReturnType<typeof import('./resize').resizeScene>['checks'], mm: number): { sits(b: ReturnType<typeof boxOf>, box: (typeof checks)[number]['box']): boolean; crossed: Parameters<typeof scenePlates>[2] } {
  const sits = (b: ReturnType<typeof boxOf>, [lo, hi]: (typeof checks)[number]['box']): boolean => b.min.every((v, c) => Math.abs(v - lo[c]!) * mm < 0.05) && b.max.every((v, c) => Math.abs(v - hi[c]!) * mm < 0.05);
  const flips = checks.filter((x) => report.flips.includes(x.i));
  const tris = (l: Uint32Array): { item: number; tris: Uint32Array }[] => Array.from({ length: l.length / 3 }, (_, k) => ({ item: l[3 * k]!, tris: Uint32Array.from({ length: l[3 * k + 2]! }, (_, t) => l[3 * k + 1]! + t) }));
  return { sits, crossed: flips.length ? (node, bit) => { if (!bit) return flips.some((x) => x.node === node); const box = boxOf({ scene: next }, { from: tris(bit.tris) }); return flips.some((x) => x.node < 0 && sits(box, x.box)); } : undefined };
}

/** 615차: 마감을 바꾼 장면(finish.ts)에서 같은 길로 부품을 다시 찾는다 */
export async function finishedPlates(scene: Scene3d, name: string, scope: MeshScope): Promise<MeshResult> {
  const { finishScene } = await import('./finish');
  const { finish: ask, back, ...plates } = scope.plates!;
  checkScope(scene, scope);
  const was = scenePlates(scene, scope);
  if (!was) return { data: new ArrayBuffer(0), triangles: 0, meshes: 0, plates: 'none' };
  const { scene: next, parts } = finishScene(scene, apartsOf({ scene, tree: readTree(scene) }, was.list), ask!, scope.parts);
  if (back) return returned(scene, scope, name, { scene: next, parts }, back);
  const out = sceneToPlates(next, name, { ...scope, parts, meshes: next.meshes.length, triangles: next.meshes.reduce((n, m) => n + triCount(m), 0), plates });
  const { meshes, lines, meta } = next;
  const { tree, faceRuns, segmentCurves, materialStats } = meta as Record<string, unknown>;
  return { ...out, made: { meshes, lines, meta: { tree, faceRuns, segmentCurves, materialStats } } };
}
/** 629차: 차례로 하는 고침이 나눠 쓰는 것: 지금까지 한 고침의 글과 저마다의 장면. 장면은 바꾸지 않고 새로 짓는다 */
export interface FitMemo {
  sign: string;
  asks: string[];
  made: Step[];
}
/** 고침 하나를 한 장면. crossed(630차): 크기를 바꾸며 긴 쪽이 바뀐 부품 */
type Step = ReturnType<typeof import('./fit').fitScene> & { crossed?: Parameters<typeof scenePlates>[2]; /** 636차: 처음 모형의 부품마다 지금 어디 있나(노드, 노드의 일부면 그 네모) */ seats?: Seat[] };
interface Seat { node: number; box: ReturnType<typeof boxOf> }
/** 636차: 귀에서 만나는 두 줄은 한 줄씩 차례로 한다 */
type Turn = { row: Omit<RowAsk, 'also'>; /** 앞의 줄과 한 고침이다 */ second: true };
const oneByOne = (x: PastAsk): (PastAsk | Turn)[] => { if (!('row' in x) || !x.row.also) return [x]; const { also, ...row } = x.row; return [{ row }, { row: also, second: true }]; };
/** 처음 모형의 차례로 적은 부품들을 지금 목록의 차례로. 찾지 못한 것은 뺀다 */
function reseat(ask: Omit<RowAsk, 'also'>, to: readonly number[]): Omit<RowAsk, 'also'> {
  const of = (l: readonly number[]): number[] => l.flatMap((i) => (to[i]! >= 0 ? [to[i]!] : []));
  return { ...ask, members: ask.members.map((m) => ({ ...m, own: of(m.own), irons: m.irons.map(of) })), shared: ask.shared.flatMap((s) => (to[s.i]! >= 0 ? [{ ...s, i: to[s.i]! }] : [])), flip: ask.flip.flatMap(([i, ...x]) => (to[i]! >= 0 ? [[to[i]!, ...x] as RowAsk['flip'][number]] : [])) };
}
/** 답의 부품을 처음 모형의 차례로 */
function retold(r: RowReport, from: readonly number[]): RowReport {
  const at = (i: number): number => from[i] ?? -1;
  const one = <T extends { i: number }>(l: readonly T[]): T[] => l.map((x) => ({ ...x, i: at(x.i) }));
  const rest = r.rest && { ...r.rest, boxes: new Float32Array(r.rest.boxes.length).fill(NaN) };
  if (rest) from.forEach((to, i) => { if (to >= 0 && 6 * to + 6 <= rest.boxes.length) rest.boxes.set(r.rest!.boxes.subarray(6 * i, 6 * i + 6), 6 * to); });
  return {
    ...r, parts: one(r.parts), off: one(r.off), opened: one(r.opened), perched: one(r.perched), parted: one(r.parted), flips: r.flips.map(at), short: r.short.map((x) => ({ ...x, own: x.own.map(at) })), worse: r.worse.map((x) => ({ ...x, a: at(x.a), b: at(x.b) })),
    stops: r.stops.map((x) => ({ ...x, ...(x.i === undefined ? {} : { i: at(x.i) }), ...(x.own ? { own: x.own.map(at) } : {}) })), halts: r.halts.map((x) => ({ ...x, i: at(x.i), ...(x.j === undefined ? {} : { j: at(x.j) }) })), holes: one(r.holes),
    ...(r.boxes ? { boxes: one(r.boxes) } : {}), ...(r.near ? { near: one(r.near) } : {}), ...(rest ? { rest } : {}),
  };
}
/** 616차: 필러와 걸레받이를 더하고 구멍을 뚫은 장면(fit.ts)에서 같은 길로 부품을 다시 찾는다. 628차: 앞에 한 고침(past)이 있으면 처음 장면에서 차례로 한 다음에 한다. 저마다 앞의 것까지 고친 장면에서 부품을 다시 찾으므로, 깎인 상판의 구멍과 이음도 한 번 고칠 때와 같은 길이다 */
export async function fittedPlates(first: Scene3d, name: string, scope: MeshScope, memo?: FitMemo): Promise<MeshResult> {
  const { fitScene } = await import('./fit');
  const { fit: ask, past = [], hold: _, back, ...plates } = scope.plates!;
  void _;
  checkScope(first, scope);
  const none: MeshResult = { data: new ArrayBuffer(0), triangles: 0, meshes: 0, plates: 'none' };
  let [scene, at] = [first, scope];
  // 629차: 앞에서 이미 한 고침은 그 장면에서 이어 한다. 범위가 다르면 처음부터다
  const sign = memo && JSON.stringify([scope.parts, plates.guess]);
  if (memo && memo.sign !== sign) [memo.sign, memo.asks, memo.made] = [sign!, [], []];
  const asks = memo ? [...past, ...(ask ? [ask] : [])].flatMap(oneByOne).map((x) => JSON.stringify(x)) : [];
  let done = 0;
  /** 630차: 크기를 바꾼 다음이면 긴 쪽이 바뀐 부품 */
  let cross: Step['crossed'];
  const { resizeScene } = past.some((x) => 'size' in x) ? await import('./resize') : { resizeScene: null };
  const { rowScene } = [...past, ...(ask ? [ask] : [])].some((x) => 'row' in x) ? await import('./rowed') : { rowScene: null };
  const { facesScene } = [...past, ...(ask ? [ask] : [])].some((x) => 'faces' in x) ? await import('./fronts') : { facesScene: null };
  const { insideScene } = [...past, ...(ask ? [ask] : [])].some((x) => 'inside' in x) ? await import('./inside') : { insideScene: null };
  /** 634차: 줄의 폭을 나눈 것을 처음 지을 때만 다시 읽어 견준다: 그 답과 까닭 */
  let rowed: { report: RowReport; out: MeshResult | null; list: PlateList } | null = null;
  let faced: { report: FaceReport; out: MeshResult | null; list: PlateList } | null = null;
  let insided: { report: InsideReport; out: MeshResult | null; list: PlateList } | null = null;
  /** 636차: 앞의 줄을 고친 다음 처음 모형의 부품마다의 자리 */
  let seats: Seat[] | undefined;
  const step = (own: PastAsk | Turn, last = false): Step | null => {
    let got = memo?.asks[done] === asks[done] && !(last && ('row' in own || 'faces' in own || 'inside' in own)) ? memo?.made[done] : undefined;
    if (!got) {
      const was = scenePlates(scene, at, cross);
      if (!was) return null;
      if ('size' in own || 'row' in own || 'faces' in own || 'inside' in own) {
        const l = 'row' in own ? apartsOf({ scene, tree: readTree(scene) }, was.list) : [];
        let [row, from]: [Omit<RowAsk, 'also'> | null, number[] | null] = ['row' in own ? own.row : null, null];
        if (row && 'second' in own) {
          const byNode = new Map(l.flatMap((a, i) => (a.node >= 0 ? [[a.node, i] as const] : [])));
          const loose = l.flatMap((a, i) => (a.node >= 0 ? [] : [{ i, b: boxOf({ scene }, a) }]));
          const mm = mmPerSceneUnit(scene.units);
          const to = (seats ?? []).map(({ node, box }) => (node >= 0 ? byNode.get(node) : loose.find(({ b }) => [0, 1, 2].every((c) => Math.abs(b.min[c]! - box.min[c]!) * mm < 0.1 && Math.abs(b.max[c]! - box.max[c]!) * mm < 0.1))?.i) ?? -1);
          row = reseat(row, to);
          from = l.map(() => -1);
          to.forEach((j, i) => { if (j >= 0) from![j] = i; });
        }
        const made = 'size' in own ? resizeScene!(scene, was, own.size, at.parts) : 'faces' in own ? facesScene!(scene, was, own.faces, at.parts) : 'inside' in own ? insideScene!(scene, was, own.inside, at.parts) : rowScene!(scene, was, row!, at.parts);
        const { report, scene: next, parts, checks } = made;
        if (last && 'row' in own) { const told = report as RowReport; if (from && rowed) { rowed.report.also = retold(told, from); rowed.out = null; } else rowed = { report: told, out: null, list: was.list }; }
        if (last && 'faces' in own) faced = { report: report as FaceReport, out: null, list: was.list };
        if (last && 'inside' in own) insided = { report: report as InsideReport, out: null, list: was.list };
        if (!next || !parts) return null;
        let { crossed } = crossedIn(next, report, checks, mmPerSceneUnit(scene.units));
        if (rowed) { const proof = provedIn(scene, name, at, made, true, cross); crossed = proof.crossed; rowed.out = proof.out; if (from) rowed.report.also = retold(report as RowReport, from); if (!proof.out) return null; }
        else if (faced) { const proof = provedIn(scene, name, at, made, true, cross); crossed = proof.crossed; faced.out = proof.out; if ('faces' in own) unhung(faced.report, own.faces); if (!proof.out) return null; }
        else if (insided) {
          const proof = provedIn(scene, name, at, made, true, cross, true);
          [crossed, insided.out] = [proof.crossed, proof.out];
          // 더한 부품은 처음 목록에 없다: 본보기로 부른다
          const like = new Map(checks.flatMap((x) => (x.like === undefined ? [] : [[x.i, x.like] as const])));
          // 떨어졌다는 것은 선반이나 칸막이와 그것을 받친 판 사이에서만 본다: 얇은 칸막이 너머의 두 선반은 서로 붙은 것이 아니다
          const posts = new Set([...insided.report.cells.flatMap((c) => [c.left, c.right, c.floor, c.ceil]), ...insided.report.posts.map((p) => p.i)]);
          // 639차: 서랍은 몸통에 붙은 것이 아니다. 같은 서랍의 널끼리만 본다
          const box = new Map('inside' in own ? own.inside.drawers.flatMap((l, n) => l.map((i) => [i, n] as const)) : []);
          const drawerOf = (i: number): number | undefined => box.get(like.get(i) ?? i);
          // 더한 레일과 손잡이를 판으로 그린 것: 거기에는 제 구멍이 없어 옆판의 구멍이 늘 짝 없이 보인다. 레일의 구멍은 지을 때 본보기와 맞췄다(stack.ts)
          // 손잡이는 있던 것도 그렇다: 앞널의 구멍과 짝이던 앞판의 구멍이, 손잡이가 앞널을 벗어나면 짝 없이 보인다
          const grips = new Set('inside' in own ? (own.inside.trays ?? []).flatMap((t) => t.grips.flat()) : []);
          const metal = new Set('inside' in own ? [...(own.inside.trays ?? []), ...(own.inside.guests ?? []).flatMap((g) => g.trays)].flatMap((t) => [...t.rails.flat(), ...t.grips.flat()]) : []);
          const added = (i: number): boolean => grips.has(i) || metal.has(like.get(i) ?? -1);
          insided.report.worse = insided.report.worse.filter((w) => w.why !== 'holes' || !(added(w.a) || added(w.b)));
          insided.report.worse = insided.report.worse.filter((w) => w.why !== 'apart' || (drawerOf(w.a) === drawerOf(w.b) && (drawerOf(w.a) !== undefined || posts.has(w.a) || posts.has(w.b)))).map((w) => ({ ...w, a: like.get(w.a) ?? w.a, b: like.get(w.b) ?? w.b }));
          insided.report.flips = [...new Set(insided.report.flips.map((i) => like.get(i) ?? i))];
          insided.report.stops = insided.report.stops.map((x) => (x.i !== undefined && like.has(x.i) ? { ...x, i: like.get(x.i)! } : x));
          if (!proof.out) return null;
        } else if (cross && crossed) { const [p, q] = [cross, crossed]; crossed = (node, bit) => p(node, bit) !== q(node, bit); }
        got = { scene: next, parts, stops: [], kept: [], whole: [], unsplit: [], ...(crossed ? { crossed } : {}), ...(row && !from ? { seats: l.map((a, i): Seat => { const b = made.spots?.get(i); return { node: a.node, box: b ? { min: b[0], max: b[1] } : boxOf({ scene }, a) }; }) } : {}) };
      } else got = fitScene(scene, apartsOf({ scene, tree: readTree(scene) }, was.list), own, at.parts);
      if (memo) { memo.asks.splice(done, Infinity, asks[done]!); memo.made.splice(done, Infinity, got); }
    }
    done++;
    seats = got.seats;
    cross = got.crossed ?? cross;
    [scene, at] = [got.scene, { ...scope, parts: got.parts, meshes: got.scene.meshes.length, triangles: got.scene.meshes.reduce((n, m) => n + triCount(m), 0), plates }];
    return got;
  };
  // 앞의 것은 화면이 이미 되는 것을 보고 넘겼다
  for (const own of past.flatMap(oneByOne)) if (!step(own)) return none;
  // 635차: 앞의 것을 모두 한 장면을 SketchUp이 여는 파일로
  if (back) return returned(first, scope, name, { scene, parts: at.parts, cross }, back);
  let last: Step | null = null;
  for (const own of oneByOne(ask!)) if (!(last = step(own, true))) break;
  const told = rowed as { report: RowReport; out: MeshResult | null; list: PlateList } | null;
  const lined = faced as { report: FaceReport; out: MeshResult | null; list: PlateList } | null;
  const within = insided as { report: InsideReport; out: MeshResult | null; list: PlateList } | null;
  const said = { ...(told ? { rowed: told.report } : {}), ...(lined ? { faced: lined.report } : {}), ...(within ? { insided: within.report } : {}) };
  if (!last) return told || lined || within ? { ...none, plates: (told ?? lined ?? within)!.list, ...said } : none;
  const { stops, kept, whole, unsplit } = last;
  const next = scene;
  const out = told?.out ?? lined?.out ?? within?.out ?? sceneToPlates(next, name, at, cross);
  const { meshes, lines, meta } = next;
  const { tree, treeInfo, faceRuns, segmentCurves, materialStats } = meta as Record<string, unknown>;
  // 617차: 눕혀 켠 변이 그 줄의 도면에서 어느 변인지. 이름이 같은 것이 여럿이면 가장 가까운 것
  const mm = mmPerSceneUnit(scene.units);
  const bevels = [...past, ask!].flatMap((x) => ('size' in x || 'row' in x || 'faces' in x || 'inside' in x ? [] : x.adds)).flatMap(({ name: own, bevel }): NonNullable<NonNullable<MeshResult['fitted']>['bevels']> => {
    if (!bevel || typeof out.plates !== 'object') return [];
    const { rows } = out.plates;
    const all = rows.flatMap((r, row) => (r.names.includes(own) ? (out.lays?.[row] ?? []).map((l) => ({ row, l: l as readonly number[], size: r.size })) : [])).map(({ row, l, size: [L, W] }) => {
      const d = [0, 1, 2].map((c) => bevel.at[c]! - l[c]! * mm);
      const [x, y] = [3, 6].map((o) => d.reduce((s, v, c) => s + v * l[o + c]!, 0)) as [number, number];
      const off = [Math.abs(x), Math.abs(L - x), Math.abs(W - y), Math.abs(y)];
      const side = off.reduce((m, v, k) => (v < off[m]! ? k : m), 0) as 0 | 1 | 2 | 3;
      return { row, side, deg: bevel.deg, off: off[side]! };
    });
    const best = all.reduce<(typeof all)[number] | null>((m, x) => (!m || x.off < m.off ? x : m), null);
    return best ? [{ row: best.row, side: best.side, deg: best.deg }] : [];
  });
  return { ...out, ...said, fitted: { stops, ...(whole.length ? { whole } : {}), ...(kept.length ? { kept } : {}), ...(unsplit.length ? { unsplit } : {}), ...(bevels.length ? { bevels } : {}) }, made: { meshes, lines, meta: { tree, ...(treeInfo ? { treeInfo } : {}), faceRuns, segmentCurves, materialStats } } };
}
/** 635차: 고친 장면을 파일로. 두 판의 목록은 무엇이 달라졌는지 적는 데 쓴다 */
async function returned(first: Scene3d, scope: MeshScope, name: string, made: { scene: Scene3d; parts: MeshScope['parts']; cross?: Parameters<typeof scenePlates>[2] }, back: NonNullable<MeshScope['plates']>['back'] & object): Promise<MeshResult> {
  const { backFile } = await import('./backjob');
  const [was, now] = [scenePlates(first, scope), scenePlates(made.scene, { ...scope, parts: made.parts }, made.cross)];
  if (!was || !now) return { data: new ArrayBuffer(0), triangles: 0, meshes: 0, plates: 'none' };
  return backFile({ scene: first, parts: scope.parts, list: was.list }, { scene: made.scene, parts: made.parts, list: now.list }, back, name.replace(/\.skp$/i, ''));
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
