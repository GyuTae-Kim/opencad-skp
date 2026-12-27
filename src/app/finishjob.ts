/**
 * 615차: 마감을 바꿔 보는 셈(DOM 없음) — 부품마다의 갈래(문짝 · 서랍 앞판 · 상판 · 몸통)와 칠한 재질을 읽고, 고른 바꾸기를 해석 워커에 줄 꼴(FinishAsk)로 짓는다. 화면은 finishview.ts, 장면을 다시 칠하는 것은 convert/finish.ts다.
 *
 * - 문짝과 서랍은 만들기 전 점검이 찾은 것 그대로다(checkjob.ts modelOf). 서랍의 통은 몸통이고, 낮고 긴 판(걸레받이)은 문이 아니다
 * - 상판: 누운 판이 다른 판 위에 얹혀 있고, 위에 놓인 것이 없고, 제 가구의 옆판이 양옆을 막지 않고, 바닥에서 HIGH까지인 것(스스로 정한 값이라 화면에 적는다). 다르면 사람이 고친다
 * - 철물과, 판도 각재도 아닌 것은 「그 밖」이다: 값이 저마다인 다른 물건이라, 모든 부품을 바꿀 때 함께 바꾸지 않는다
 * - 갈래에 준 것이 모두에 준 것보다 먼저다. 바꾸기는 모두 처음 재질에서 한 번에 한다: A를 B로, B를 A로 하면 서로 바뀐다
 * - 재질은 이름으로 안다. 빈 이름은 칠하지 않은 면이다. 기억할 때는 지문만 둔다(keep.ts)
 * - 일의 양: 상판을 찾는 것이 누운 판의 수 × 부품의 수, 그 밖은 부품의 수
 */
import { between, type Sight, sightFor } from '../convert/clash';
import { BARE } from '../convert/finish';
import type { Model } from './checkjob';
import type { Apart } from './apartmesh';
import type { SkpDoc } from './doc';
import { lotMark } from './neststore';
import type { FinishAsk, PlateGoods, PlateList, PlateRow } from './protocol';

export const ROLES = { door: '문짝', front: '서랍 앞판', top: '상판', body: '몸통', other: '판이 아닌 것과 철물' } as const;
export type Role = keyof typeof ROLES;
export const ROLE_KEYS = Object.keys(ROLES) as Role[];
/** 사람이 고칠 수 있는 갈래 */
export const PICKED = ['door', 'front', 'top', 'body'] as const satisfies readonly Role[];
/** 바꾸기 하나. role이 비었으면 「그 밖」을 뺀 모든 부품. to가 from과 같으면 그 갈래는 바꾸지 않는다 */
export interface Swap {
  role: Role | '';
  from: string;
  to: string;
}
/** 부품 하나: 갈래와 칠한 재질들(넓은 면, 옆면에만). 칠하지 않은 면이 있으면 빈 이름도 */
export interface Painted {
  role: Role;
  face: string[];
  edge: string[];
}
/** 상판으로 볼 가장 높은 윗면(mm)과, 가장 두꺼운 것, 가장 좁은 폭 */
export const HIGH = 1300;
const [THICK, SPAN, TOUCH, LEVEL] = [80, 200, 2, 30];

/** 부품마다의 갈래(aparts의 차례). fixed: 사람이 고친 것(줄의 지문 → 갈래) */
export function* rolesOf(list: Pick<PlateList, 'rows'>, aparts: readonly Apart[], model: Model, fixed: ReadonlyMap<string, Role> = new Map()): Generator<void, Role[]> {
  const out = aparts.map(({ row }): Role => (row < 0 ? 'other' : 'body'));
  const set = (k: number, role: Role): void => { for (const i of model.aparts[k]!) if (out[i] === 'body') out[i] = role; };
  for (const { sight, fronts } of model.units) {
    for (const { own, still } of fronts.leaves) if (still !== 'low') for (const k of own) set(k, 'door');
    for (const { own, lo } of fronts.drawers) for (const k of own) { const s = sight.of(k); if (s.lo[1] <= lo[1] + 1 && s.hi[1] - s.lo[1] <= THICK) set(k, 'front'); }
  }
  yield;
  // 상판. 가구마다의 틀에서 보고, 가구에 들지 않은 판(여러 장에 걸친 것)은 모형의 축에서 본다
  const { solids } = model;
  const boards = solids.flatMap((s, k) => (s.board && model.aparts[k]!.length === 1 ? [k] : []));
  const seen = new Set<number>();
  const looks: [Sight, readonly number[]][] = model.units.map(({ sight, ask }) => [sight, ask.own]);
  const loose = sightFor(solids, { right: [1, 0, 0], front: [0, -1, 0] });
  looks.push([loose, boards]);
  const floor = boards.reduce((m, k) => Math.min(m, loose.of(k).lo[2]), Infinity);
  for (const [sight, own] of looks) { const mine = new Set(own); for (const k of own) {
    if (seen.has(k) || !solids[k]!.board) continue;
    seen.add(k);
    const s = sight.of(k);
    const [w, d, t] = [0, 1, 2].map((c) => s.hi[c]! - s.lo[c]!) as [number, number, number];
    if (t > THICK || Math.min(w, d) < SPAN || s.hi[2] - floor > HIGH) continue;
    let [under, over, left, right] = [false, false, false, false];
    for (const j of boards) {
      if (j === k) continue;
      const o = sight.of(j);
      const [x, y] = [0, 1].map((c) => Math.min(s.hi[c]!, o.hi[c]!) - Math.max(s.lo[c]!, o.lo[c]!)) as [number, number];
      if (x > TOUCH && y > TOUCH) {
        // 620차 검토: 비스듬히 선 판은 이 틀의 상자가 부풀어 겹쳐 보인다. 정말 닿았는지까지 본다: 전에는 다른 각으로 선 옆 장의 서랍이 선반을 받치거나 상판의 위를 막은 것이 되었다
        const [low, high] = [Math.abs(o.hi[2] - s.lo[2]) <= TOUCH, Math.abs(o.lo[2] - s.hi[2]) <= TOUCH];
        if (((low && !under) || (high && !over)) && between(solids[k]!.tris, solids[j]!.tris) <= TOUCH) [under, over] = [under || low, over || high];
        // 620차 검토: 두 끝이 옆판이나 칸막이의 홈에 든 것도 양옆이 막힌 선반이다. 전에는 맞댄 것만 보아, 홈에 끼운 선반이 칸막이 위에 얹혔으면 상판이라고 했다
        if (mine.has(j) && y > d / 2 && o.hi[0] - o.lo[0] <= THICK && o.lo[2] < s.lo[2] && o.hi[2] > s.hi[2]) {
          if (s.lo[0] > o.lo[0] && s.lo[0] < o.hi[0]) left = true;
          if (s.hi[0] > o.lo[0] && s.hi[0] < o.hi[0]) right = true;
        }
      } else if (y > d / 2 && Math.abs(x) <= TOUCH && (Math.abs(o.hi[2] - s.hi[2]) <= LEVEL ? o.lo[2] < s.lo[2] - LEVEL : mine.has(j) && o.hi[2] > s.hi[2] && o.lo[2] < s.hi[2])) {
        if (o.lo[0] < s.lo[0]) left = true;
        else right = true;
      }
    }
    if (under && !over && !(left && right)) set(k, 'top');
    yield;
  } }
  if (fixed.size) { const marks = list.rows.map(rowMark); aparts.forEach(({ row }, i) => { const to = row < 0 ? undefined : fixed.get(marks[row]!); if (to) out[i] = to; }); }
  return out;
}
/** 줄을 알아보는 지문: 이름과 크기와 구멍. 재질은 넣지 않는다 */
export const rowMark = ({ names, size, holes, depths, bar }: PlateRow): string => lotMark(JSON.stringify([names[0], size, holes, depths, !!bar]));

/** 부품마다 칠한 재질 */
export function paintedOf(d: Pick<SkpDoc, 'scene' | 'meshMaterial' | 'meshBackMaterial'>, list: Pick<PlateList, 'rows'>, aparts: readonly Apart[], roles: readonly Role[]): Painted[] {
  const { meshes } = d.scene;
  const name = (s: string | undefined): string => (s && s !== BARE ? s : '');
  const sides = meshes.map(({ id }) => [name(d.meshMaterial.get(id)), name(d.meshBackMaterial.get(id))] as const);
  return aparts.map(({ row, from }, i): Painted => {
    const r = list.rows[row];
    const bare = from.some(({ item }) => !sides[item]![0] && !sides[item]![1]) ? [''] : [];
    // 부품이면 목록에 적힌 것: 막힌 속의 재질은 보이지 않는다
    if (r) return { role: roles[i]!, face: [...r.mats, ...bare], edge: r.edges.filter((s) => !r.mats.includes(s)) };
    return { role: roles[i]!, face: [...new Set(from.flatMap(({ item }) => { const [f, b] = sides[item]!; return f || b ? [f || b] : []; })), ...bare], edge: [] };
  });
}
/** 그 부품의 그 재질을 무엇으로. 그대로면 null */
export function targetOf({ role }: Pick<Painted, 'role'>, name: string, swaps: readonly Swap[]): string | null {
  const own = swaps.find((x) => x.role === role && x.from === name) ?? (role === 'other' ? undefined : swaps.find((x) => !x.role && x.from === name));
  return own && own.to !== name ? own.to : null;
}
/** 워커에 줄 것. 바꿀 것이 없으면 null. changed: 바뀐 부품들 */
export function askOf(parts: readonly Painted[], swaps: readonly Swap[], paints: FinishAsk['paints']): { ask: FinishAsk; changed: Set<number> } | null {
  const by = new Map<string, FinishAsk['swaps'][number]>();
  const changed = new Set<number>();
  // 바꿀 이름은 부품에 보이는 것만이 아니라 고른 것 모두다: 안쪽의 면도 함께 바꿔야 처음부터 칠한 것과 같다
  const names = [...new Set(swaps.map((x) => x.from))];
  parts.forEach((p, i) => {
    for (const from of names) {
      const to = targetOf(p, from, swaps);
      if (to === null) continue;
      const key = JSON.stringify([from, to]);
      let x = by.get(key);
      if (!x) by.set(key, (x = { own: [], from, to }));
      x.own.push(i);
      if (p.face.includes(from) || p.edge.includes(from)) changed.add(i);
    }
  });
  if (!changed.size) return null;
  const used = new Set([...by.values()].map((x) => x.to));
  return { ask: { swaps: [...by.values()], paints: paints.filter(([name]) => used.has(name)) }, changed };
}
/** 엣지로 고른 재질을 바꾸면 새 재질도 엣지다: 새 재질 → 테이프의 두께(mm. 새 재질의 것을 알면 그것) */
export function tapesOf(parts: readonly Painted[], swaps: readonly Swap[], chosen: ReadonlySet<string>, thick: (mat: string) => number): Map<string, number> {
  const out = new Map<string, number>();
  for (const p of parts) for (const from of [...p.face, ...p.edge]) { const to = chosen.has(from) ? targetOf(p, from, swaps) : null; if (to) out.set(to, Math.max(out.get(to) ?? 0, thick(from))); }
  return out;
}
/** 철물 목록에서 고른 것의 지문을 새 표의 것으로: 재질이 바뀐 철물은 지문도 바뀐다. 묶음의 차례는 두 표가 같다 */
export function picksAfter(was: PlateGoods, now: PlateGoods, keys: readonly string[]): string[] {
  const wanted = new Set(keys);
  const out = new Set(keys);
  for (let i = 0; i + 3 < was.nodes.length; i += 4) { const [a, b] = [was.kinds[was.nodes[i + 2]!]!, now.kinds[now.nodes[i + 2]!]]; if (b && wanted.has(a.key)) out.add(b.key); }
  return [...out];
}
