/**
 * 558차: 컴포넌트 목록 — 정의마다 놓인 수(그룹·컴포넌트 안에 든 것까지 놓인 자리 수대로)와 크기·태그·재질. 구성 탭 「CSV 받기」(partscsv.ts)와 정의를 골랐을 때의
 * 선택 탭 줄이 함께 쓴다. 전에는 구성 탭 표에 정의 이름과 개수뿐이라, 배율을 달리해 놓은 것(크기가 다름)이나 태그·재질이 다른 것을 하나씩 골라 봐야 했다.
 *
 * - 정의·크기·태그·재질·숨김이 모두 같은 것을 한 줄로 묶는다(total은 그 정의 전체 수). 줄의 count를 모두 더하면 표의 개수와 같다
 * - 크기는 정의의 가로·세로·높이에 놓은 배율을 곱한 것(선택 탭 「크기」와 같은 값 — 비스듬히 놓인 것이 든 정의는 정점으로 다시 세고, 셀 수 없으면 어림)
 * - 재질은 그 안(안쪽 그룹·컴포넌트까지)의 면에 보이는 재질 이름(앞·뒷면). 재질이 없는 면은 넣지 않는다
 */
import { countedSize, type SkpDoc } from './doc';
import { nameOrder } from './format';
import { NODE_HIDDEN, nodeDefinition, nodeTag, treeDefinitionCounts, type TreeView } from './tree';
import { coordNoise, mmPerSceneUnit } from './units';

export interface PartRow {
  name: string;
  /** 이 크기·태그·재질로 놓인 수, 그 정의 전체 수 */
  count: number;
  total: number;
  /** 가로·세로·높이(장면 단위, 모르면 null)와 어림인지, 32비트 좌표 잡음(mm) */
  size: readonly number[] | null;
  /** 크기를 견주고 CSV에 적는 mm 값: 32비트 값의 믿을 자릿수(7자리)와 0.001 mm까지(배율을 곱하며 남은 끝 잡음으로 같은 크기가 갈라지지 않게) */
  mm: readonly number[] | null;
  loose: boolean;
  noise?: number;
  tag: string;
  /** 면에 보이는 재질 이름(가나다순). null = 알 수 없음(항목이 너무 많아 노드마다의 면을 모르는 문서) */
  materials: readonly string[] | null;
  hidden: boolean;
}

/** 노드 → 그 안 면의 재질 이름들. 같은 묶음은 하나만 들고 번호로 잇는다(노드 수십만에 이름 목록을 따로 두지 않게) */
export interface MaterialSets {
  /** 노드 → 묶음 번호 */
  own: Int32Array;
  list(set: number): readonly string[];
}
const materialSets = new WeakMap<TreeView, MaterialSets>();

export function materialsOf(d: SkpDoc, t: TreeView): MaterialSets {
  const had = materialSets.get(t);
  if (had) return had;
  const names: string[] = [];
  const nameId = new Map<string, number>();
  const sets: number[][] = [[]];
  const setId = new Map<string, number>([['', 0]]);
  const intern = (list: number[]): number => {
    const key = list.join();
    let i = setId.get(key);
    if (i === undefined) setId.set(key, (i = sets.push(list) - 1));
    return i;
  };
  const joined = new Map<string, number>();
  const union = (a: number, b: number): number => {
    if (a === b || !b) return a;
    if (!a) return b;
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let i = joined.get(key);
    if (i === undefined) joined.set(key, (i = intern([...new Set([...sets[a]!, ...sets[b]!])].sort((x, y) => x - y))));
    return i;
  };
  const ofItem = d.scene.meshes.map((mesh) => {
    const ids: number[] = [];
    for (const name of new Set([d.meshMaterial.get(mesh.id), d.meshBackMaterial.get(mesh.id)])) {
      // 재질이 없는 면은 앱이 붙인 「기본 재질」이다(파일의 재질이 아님)
      if (!name || name === '기본 재질') continue;
      let i = nameId.get(name);
      if (i === undefined) nameId.set(name, (i = names.push(name) - 1));
      ids.push(i);
    }
    return intern(ids.sort((x, y) => x - y));
  });
  const own = new Int32Array(t.count);
  for (let r = 0; r < t.runNode.length; r++) {
    const n = t.runNode[r]!;
    if (n >= 0) own[n] = union(own[n]!, ofItem[t.runItem[r]!] ?? 0);
  }
  // 아이는 늘 부모보다 뒤에 있다(단계 차례)
  for (let n = t.count - 1; n >= 0; n--) if (t.parent[n]! >= 0) own[t.parent[n]!] = union(own[t.parent[n]!]!, own[n]!);
  const lists = new Map<number, string[]>();
  const list = (set: number): readonly string[] => {
    let x = lists.get(set);
    if (!x) lists.set(set, (x = sets[set]!.map((i) => names[i]!).sort(nameOrder)));
    return x;
  };
  const out = { own, list };
  materialSets.set(t, out);
  return out;
}

/** 컴포넌트 목록의 줄(정의는 표와 같은 차례 — 많은 것 먼저, 한 정의 안에서도 많은 것 먼저). only를 주면 그 정의만 */
export function partRows(d: SkpDoc, only?: string): PartRow[] {
  const t = d.tree;
  if (!t) return [];
  const info = d.treeInfo;
  const k = mmPerSceneUnit(d.scene.units);
  const materials = t.runsDropped ? null : materialsOf(d, t);
  const loose = new Set(info?.looseNodes);
  /** 정의·어림 크기 → 정점으로 센 크기(같은 정의를 같은 배율로 놓았으면 한 번만 센다) */
  const counted = new Map<string, ReturnType<typeof countedSize>>();
  const defs = new Map<string, Map<string, PartRow>>();
  for (let n = 0; n < t.count; n++) {
    if (t.kind[n] !== 1) continue;
    const name = nodeDefinition(t, n);
    if (only !== undefined && name !== only) continue;
    let size: readonly number[] | null = info ? [info.size[3 * n]!, info.size[3 * n + 1]!, info.size[3 * n + 2]!] : null;
    let rough = loose.has(n);
    let noise: number | undefined;
    if (size && rough) {
      const at = `${t.definition[n]},${size.join()}`;
      let s = counted.get(at);
      if (s === undefined) counted.set(at, (s = countedSize(d, info!, n, size)));
      if (s) {
        size = s.slice(0, 3);
        rough = false;
        noise = coordNoise(k, [s[3]]);
      }
    }
    const hidden = (t.flags[n]! & NODE_HIDDEN) !== 0;
    const mats = !materials ? -1 : materials.own[n]!;
    const tag = nodeTag(t, n);
    let rows = defs.get(name);
    if (!rows) defs.set(name, (rows = new Map()));
    const mm = size && size.map((v) => Number(Number((v * k).toPrecision(7)).toFixed(3)));
    const key = JSON.stringify([mm, rough, tag, mats, hidden]);
    const row = rows.get(key);
    if (row) row.count++;
    else rows.set(key, { name, count: 1, total: 0, size, mm, loose: rough, noise, tag, materials: mats < 0 ? null : materials!.list(mats), hidden });
  }
  const out: PartRow[] = [];
  for (const { name, count } of treeDefinitionCounts(t)) {
    for (const r of [...(defs.get(name)?.values() ?? [])].sort((a, b) => b.count - a.count)) {
      r.total = count;
      out.push(r);
    }
  }
  return out;
}
