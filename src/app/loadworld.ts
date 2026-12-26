/**
 * 606차: 묶음의 셈(loads.ts)에 줄 것을 모형에서 모은다(DOM 없음) — 부품마다의 부피와 무게, 가구를 조립한 채의 바깥 크기, 가구마다의 철물.
 *
 * - 부피: 닫힌 그룹이나 구성 요소면 해석기가 구한 입체의 부피, 한 그룹에 여럿을 함께 그렸거나 닫히지 않은 것은 윤곽의 넓이 × 두께에서 뚫은 구멍과 곧게 판 자리를 뺀 것
 * - 무게는 부피 × 사람이 넣은 밀도다. 밀도를 넣지 않은 재질의 부품은 무게를 모른다. 넓은 두 면의 재질이 다르면 그 둘의 이름으로 밀도 하나를 묻는다
 * - 조립한 채의 크기: 바로 놓고 앞에서 본 폭 · 깊이 · 높이. 손잡이처럼 나온 것까지 넣는다. 따로 쌀 것과 사람이 다른 묶음으로 옮긴 것(607차)은 뺀다
 * - 철물로 센 것에 든 부품은 부품으로 세지 않는다(두 번 싸지 않게)
 * - 일의 양: 부품에 든 삼각형의 수
 */
import type { Seg } from '../convert/dxf';
import { boxOf, pieceOf } from './apartmesh';
import type { SkpDoc } from './doc';
import type { Mixed } from './filetext';
import type { FurnView, Unit } from './furnview';
import { type LoadGood, type LoadPart, type LoadRules, type LoadWorld, soloGood, soloPart } from './loads';
import { lotMark } from './neststore';
import { noOf } from './partno';
import type { PlateList, PlateLoop } from './protocol';
import { keyOf } from './shopmarks';
import { turnOf } from './sizelay';
import { type Stand, standOf } from './steplay';
import { mmPerSceneUnit } from './units';

/** 철물 목록에서 세는 종류 하나(goodsview.ts loads) */
export interface LoadKind {
  key: string;
  name: Mixed;
  size: readonly number[];
  items: readonly { unit: number; own: readonly number[] }[];
}
/** 재질을 부르는 지문. 앞뒤가 달라도 한 판의 밀도는 하나다 */
export const matMark = (mats: readonly string[]): string => lotMark(mats.join('\n'));

/** 고리 하나의 넓이(파일 단위) */
export function loopArea(segs: readonly Seg[]): number {
  let sum = 0;
  for (const s of segs) {
    if (s.kind === 'line') sum += (s.a[0] * s.b[1] - s.b[0] * s.a[1]) / 2;
    else if (s.kind === 'circle') sum += Math.PI * s.r * s.r;
    else {
      const turn = (((s.to - s.from) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      sum += (s.r * (s.r * turn + s.c[0] * (Math.sin(s.from + turn) - Math.sin(s.from)) - s.c[1] * (Math.cos(s.from + turn) - Math.cos(s.from)))) / 2;
    }
  }
  return Math.abs(sum);
}
/** 줄마다 부품 하나의 부피(mm³) */
export function volumesOf(d: Pick<SkpDoc, 'scene' | 'treeInfo'>, list: Pick<PlateList, 'rows' | 'unit'>, shapes: readonly (readonly PlateLoop[])[]): number[] {
  const solid = mmPerSceneUnit(d.scene.units) ** 3;
  const per = list.unit === 'in' ? 25.4 : 1;
  return list.rows.map(({ nodes, size: [l, w, t], mills = [] }, row) => {
    for (const n of nodes) { const v = d.treeInfo?.volume?.[n]; if (v && Number.isFinite(v)) return v * solid; }
    const loops = shapes[row] ?? [];
    const area = (i: number): number => loopArea(loops[i]?.segs ?? []) * per * per;
    const sum = (layer: string): number => loops.reduce((n, x, i) => n + (x.layer === layer ? area(i) : 0), 0);
    const cut = mills.reduce((n, x) => n + (x.kind === 'pocket' ? x.depth * (area(x.on) - (x.isles ?? []).reduce((m, i) => m + area(i), 0)) : 0), 0);
    return Math.max(0, ((sum('OUTLINE') || l * w) - sum('HOLES')) * t - cut);
  });
}
/** 바로 놓고 앞에서 본 자리와 폭 · 깊이 · 높이(mm). own: 부품들(aparts의 차례), unit: 앞을 정할 가구 */
export function* standing(d: SkpDoc, furn: Pick<FurnView, 'aparts' | 'facing'>, own: readonly number[], unit: Unit): Generator<void, { at: Stand; size: number[] }> {
  const { aparts } = furn;
  const base = boxOf(d, aparts[own[0]!]!).min;
  const bodies = own.map((i) => ({ row: aparts[i]!.row, tris: pieceOf(d, aparts[i]!, base).tris }));
  yield;
  const side = yield* furn.facing(unit);
  const at = standOf(turnOf(bodies), side);
  const [lo, hi] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (const { tris } of bodies) {
    for (let k = 0; k < tris.length; k += 3) [at.right, at.front].forEach((a, c) => { const v = tris[k]! * a[0]! + tris[k + 1]! * a[1]!; lo[c] = Math.min(lo[c]!, v); hi[c] = Math.max(hi[c]!, v); });
    for (let k = 2; k < tris.length; k += 3) [lo[2], hi[2]] = [Math.min(lo[2]!, tris[k]!), Math.max(hi[2]!, tris[k]!)];
    yield;
  }
  return { at, size: lo.map((v, c) => Math.max(0, hi[c]! - v)) };
}

/** 그 가구에 통째로 든 철물마다의 조각들(크기를 바꿀 때와 보관할 때 늘리지 않는다). goods: 철물 목록이 센 것 */
export const ironsIn = (goods: readonly { items: readonly { own: readonly number[] }[] }[], unit: Pick<Unit, 'own'>): number[][] => { const own = new Set(unit.own); return goods.flatMap((k) => k.items.flatMap((x) => (x.own.length && x.own.every((i) => own.has(i)) ? [[...x.own]] : []))); };
/** 나누지 않은 모형이면 모두가 든 가구 하나(0번) */
export const unitsOf = (furn: Pick<FurnView, 'aparts' | 'units'>): readonly Unit[] => (furn.units.length ? furn.units : [{ no: 0, name: [], own: furn.aparts.map((_, i) => i) }]);
export interface Gathered extends LoadWorld {
  /** 판도 각재도 철물도 아니어서 묶음에 넣지 못한 것의 수(가구마다) */
  odd: ReadonlyMap<number, number>;
}
/** sizes: 가구마다 구한 크기를 두는 곳(든 것이 같으면 다시 재지 않는다), heavy: 재질의 지문 → 밀도(kg/m³), moved: 다른 묶음으로 옮긴 부품들 */
export function* gatherLoads(d: SkpDoc, furn: Pick<FurnView, 'aparts' | 'units' | 'facing' | 'owner'>, list: PlateList, volumes: readonly number[], kinds: readonly LoadKind[], rules: Pick<LoadRules, 'solo'>, heavy: ReadonlyMap<string, string>, per: number, sizes: Map<string, readonly number[]>, moved: ReadonlySet<string> = new Set(), /** 612차: 철물의 종류 → 하나의 무게(kg) */ iron: ReadonlyMap<string, string> = new Map()): Generator<void, Gathered> {
  const { aparts } = furn;
  const units = unitsOf(furn);
  const unitAt = new Map(units.flatMap((u) => u.own.map((i) => [i, u.no] as const)));
  const solo = new Set(rules.solo);
  const [counted, away] = [new Set<number>(), new Set<number>()];
  const goods = new Map<string, LoadGood>();
  for (const k of kinds)
    for (const x of k.items) {
      const id = `${k.key} ${x.unit}`;
      goods.set(id, { key: k.key, unit: x.unit, n: (goods.get(id)?.n ?? 0) + 1 });
      for (const i of x.own) {
        counted.add(i);
        if (solo.has(soloGood(k.key))) away.add(i);
      }
    }
  yield;
  const parts: LoadPart[] = [];
  const odd = new Map<number, number>();
  aparts.forEach(({ row, nth, aside }, i) => {
    const unit = unitAt.get(i) ?? 0;
    if (counted.has(i)) return;
    if (row < 0) {
      if (!aside) odd.set(unit, (odd.get(unit) ?? 0) + 1);
      return;
    }
    const r = list.rows[row]!;
    const no = noOf(list.rows, row);
    if (solo.has(soloPart(no)) || moved.has(keyOf(row, nth))) away.add(i);
    const dense = heavy.get(matMark(r.mats));
    parts.push({ key: keyOf(row, nth), no, unit, size: r.size, kg: dense ? (volumes[row]! * Number(dense)) / 1e9 : null });
  });
  yield;
  const made: { no: number; size: readonly number[] | null }[] = [];
  for (const u of units) {
    const own = u.own.filter((i) => !away.has(i));
    const id = `${u.no} ${own.join()}`;
    if (own.length && !sizes.has(id)) sizes.set(id, (yield* standing(d, furn, own, u)).size);
    made.push({ no: u.no, size: sizes.get(id) ?? null });
  }
  return { parts, goods: [...goods.values()], units: made, sizes: new Map(kinds.map((k) => [k.key, k.size])), weights: new Map(kinds.flatMap(({ key }): [string, number][] => { const kg = iron.get(key); return kg ? [[key, Number(kg)]] : []; })), per, odd };
}
