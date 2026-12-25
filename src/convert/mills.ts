/**
 * 586차: 판의 넓은 면에 곧게 판 구멍과 홈의 크기 — 가공마다의 합계(app/worksum.ts)와, 588차부터 부품의 줄 · CSV · 가공 도면이 쓴다(순수 셈). 넓은 면의 것은 윤곽 그림(DXF)과 개수 · 깊이로만 보여, 지름이나 폭이 줄에 없었다. 크기를 재는 자는 mouths.ts다.
 *
 * - 끝이 뾰족한 구멍, 접시 자리, V홈 등은 여기 없다(PlateRow.carves). V홈 등의 평평한 바닥도 그 홈의 것이라 세지 않는다
 * - 비스듬한 벽의 크기를 읽지 못한 자리도 넣지 않는다. 바닥의 크기는 판 것의 크기가 아니다(줄에 비스듬히 깎인 데가 있다고 적히고, 합계도 그 부품을 따로 적는다)
 * - 가운데가 섬으로 남은 자리는 섬의 고리를 따로 세지 않고, 그 자리를 크기를 하나로 말할 수 없는 것(odd)으로 둔다. 네모난 홈들이 이어진 것이면 저마다의 길이와 폭도(runs)
 * - 셈의 양: 고리마다 토막 수에 비례한다. 섬은 같은 깊이의 고리를 칸에 나눠 한 번에 찾는다
 */
import type { PlateMill } from '../app/protocol';
import { partAt } from './bores';
import type { P2 } from './dxf';
import { mouthRow, readMouth, runRows } from './mouths';
import { areaOf, type Ring } from './outline';
import { edgesOf, holderOf, type Plate, walk } from './plates';

/** 판 하나의 것들(mm). on: 그 줄의 shapes의 몇째 고리인가 */
export function millRows(p: Plate, mm: number): PlateMill[] {
  const near = Math.max(4 * p.tol, 0.05 / mm);
  const holes = p.rings.length - p.cuts.length;
  const spin = Math.sign(areaOf(walk(p.rings.find((r) => r.layer === 'OUTLINE')!)));
  const edge = partAt(edgesOf(p), 2 * near);
  // 섬으로 남은 고리와, 그 섬이 든 고리(깊이와 보는 쪽이 같은 것 가운데)
  const [isle, around] = [new Set<Ring>(), new Map<Ring, number[]>()];
  const levels = new Map<string, { outer: Ring[]; inner: { q: P2; i: number }[] }>();
  p.rings.slice(holes).forEach((ring, k) => {
    const { z, up, cone, own, skew } = p.cuts[k]!;
    if (cone !== undefined || own || skew) return;
    const l = walk(ring);
    const key = `${z},${up}`;
    let level = levels.get(key);
    if (!level) levels.set(key, (level = { outer: [], inner: [] }));
    if (areaOf(l) * spin > 0) return void level.outer.push(ring);
    isle.add(ring);
    level.inner.push({ q: l[0]!, i: holes + k });
  });
  for (const { outer, inner } of levels.values()) {
    if (!inner.length) continue;
    const holder = holderOf(outer.map(walk));
    for (const { q, i } of inner) {
      const own = outer[holder(q)];
      if (own) around.set(own, [...(around.get(own) ?? []), i]);
    }
  }
  return p.rings.flatMap((ring, i): PlateMill[] => {
    const cut = p.cuts[i - holes];
    if (ring.layer === 'OUTLINE' || cut?.own || cut?.skew || cut?.cone !== undefined || isle.has(ring)) return [];
    const mouth = readMouth(ring.parts, mm, p.tol);
    const isles = around.get(ring);
    const runs = cut && (mouth.odd || isles) ? runRows([ring, ...(isles ?? []).map((k) => p.rings[k]!)].map((r) => r.parts), mm, p.tol) : null;
    return [{
      kind: cut ? 'pocket' : 'hole', ...(cut && cut.up < 0 ? { back: true as const } : {}), depth: Number(((cut ? (cut.up > 0 ? p.size[2] - cut.z : cut.z) : p.size[2]) * mm).toFixed(3)), on: i,
      ...mouthRow(mouth, mm), ...(isles ? { odd: true as const, isles } : {}), ...(runs ? { runs } : {}),
      ...(cut && mouth.ends?.every((q) => edge(q) >= 0) ? { open: true as const } : {}),
    }];
  });
}
