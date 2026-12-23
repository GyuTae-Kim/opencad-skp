/** 판 부품의 이름과 옆면 구멍·홈, 넓은 면의 원뿔과 V홈 등(573차)을 적는 글(목록의 세부와 CSV — platesview.ts, 두 판 견주기 — versusview.ts). 572차에 platesview.ts에서 옮겼다 */
import { fileText as F, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixText } from './i18n';
import type { PlateBore, PlateCarve, PlateRow, PlateShape, PlateSlot } from './protocol';

/** 이름들(앞의 셋까지) */
export function names(r: PlateRow): Mixed {
  const first = joinMixed(r.names.slice(0, 3).map((n) => [nameText(n)]), ', ');
  return r.names.length > 3 ? mix`${first} 외 ${fmtCount(r.names.length - 3)}개` : first;
}
export const app = (s: string): Mixed => [{ file: s, ui: true }];
/** 변의 이름(PlateBore.side 차례) */
const SIDES = ['왼쪽 변', '오른쪽 변', '위쪽 변', '아래쪽 변', '비스듬한 변'] as const;
/** 적는 글이 같은 것끼리 */
export function alike<T extends object>(l: readonly T[], key: (x: T) => unknown[]): T[][] {
  const by = new Map<string, T[]>();
  for (const x of l) {
    const k = key(x).join('|');
    const same = by.get(k);
    if (same) same.push(x);
    else by.set(k, [x]);
  }
  return [...by.values()];
}
// 틀 안의 틀은 옮겨지지 않는다 — 먼저 옮겨서 끼운다
export const put = (m: Mixed): ReturnType<typeof F> => F(mixText(m));
/** 변의 이름. 변이 판의 길이·폭보다 짧으면(꺾인 판) 어느 변인지 길이로 알린다 */
const sideName = ({ size }: Pick<PlateRow, 'size'>, { side, edge }: Pick<PlateBore, 'side' | 'edge'>, n: (mm: number) => string): Mixed | ReturnType<typeof F> =>
  side < 4 && Math.abs(edge - size[side < 2 ? 1 : 0]) < 0.15 ? app(SIDES[side]) : put(mix`${app(SIDES[side])}(길이 ${n(edge)})`);
/** 570차: 다른 홈·구멍과 이어진 것 */
const tied = (x: { joined?: true }, said: Mixed): Mixed => (x.joined ? mix`${put(said)}(이어짐)` : said);
type Num = (mm: number) => string;
type Bit = string | ReturnType<typeof F>;
/** 573차: 구멍의 지름. 입구가 접시 자리면 그 지름과 각도 */
export const boreWide = (d: number, sink: PlateBore['sink'], n: Num): Bit => (sink ? put(mix`${n(d)}(입구는 접시 자리로 ${n(sink.d)}, ${fmtCount(sink.angle)}°)`) : n(d));
/** 구멍의 깊이. 573차: 끝이 뾰족하면 곧은 데까지의 깊이와 뾰족한 끝까지의 깊이를 갈라 적는다 */
export const boreDeep = ({ depth, through, tip }: Pick<PlateBore, 'depth' | 'through' | 'tip'>, n: Num): Bit =>
  through ? put(mix`${n(depth)}(관통)`)
  : !tip ? n(depth)
  : depth ? put(mix`${n(depth)}(곧은 데까지, 뾰족한 끝까지는 ${n(tip.depth)}, 끝의 각 ${fmtCount(tip.angle)}°)`)
  : put(mix`${n(tip.depth)}(곧은 데 없이 뾰족한 끝까지, 끝의 각 ${fmtCount(tip.angle)}°)`);
/** 573차: 홈의 폭과, 네모가 아닌 단면 */
export function slotWide(wide: number, shape: PlateShape | undefined, n: Num): Bit {
  if (!shape) return n(wide);
  const { form, foot, neck = 0, angle = 0 } = shape;
  if (form === 'tee') return put(mix`${n(wide)}(T홈, 속의 폭 ${n(foot)}, 속은 깊이 ${n(neck)}부터)`);
  if (form === 'dove') return put(mix`${n(wide)}(주먹장 홈, 바닥의 폭 ${n(foot)})`);
  return foot ? put(mix`${n(wide)}(V홈, 바닥의 폭 ${n(foot)}, 각 ${fmtCount(angle)}°)`) : put(mix`${n(wide)}(V홈, 각 ${fmtCount(angle)}°)`);
}
/** 573차: 접시 자리의 깊이. 겉면보다 낮은 데서 시작하면 그 깊이부터 */
export const sinkDeep = ({ depth, from }: Pick<PlateCarve, 'depth' | 'from'>, n: Num): Bit => (from ? put(mix`${n(depth)}(${n(from)}부터)`) : n(depth));
/** 573차: 넓은 면의 끝이 뾰족한 구멍, 접시 자리, V홈·주먹장 홈·T홈: 크기가 같은 것끼리 한 마디 */
export function carveTexts(carves: readonly PlateCarve[], n: Num, unit: string): Mixed[] {
  const say = (x: PlateCarve, many: number): Mixed => {
    const { kind, depth, tip = 0, angle = 0, shape, d = 0, hole = 0, len = 0, wide = 0 } = x;
    if (kind === 'tip') return mix`끝이 뾰족한 구멍 ${fmtCount(many)}개: 지름 ${n(d)}, 깊이 ${boreDeep({ depth, tip: { depth: tip, angle } }, n)} ${unit}`;
    if (kind === 'sink') return mix`접시 자리 ${fmtCount(many)}개: 입구 지름 ${n(d)}, 구멍 지름 ${n(hole)}, 깊이 ${sinkDeep(x, n)} ${unit}, 각 ${fmtCount(angle)}°`;
    return mix`넓은 면 홈 ${fmtCount(many)}개: 길이 ${n(len)}, 폭 ${slotWide(wide, shape, n)}, 깊이 ${n(depth)} ${unit}`;
  };
  return alike(carves, (x) => [!!x.back, mixText(say(x, 1))]).map((l) => {
    const m = say(l[0]!, l.length);
    return l[0]!.back ? mix`${put(m)}(뒷면)` : m;
  });
}
/** 옆면 구멍: 변과 크기, 앞면에서의 거리가 같은 것끼리 한 마디 */
export function boreTexts(r: Pick<PlateRow, 'size'>, bores: readonly PlateBore[], n: (mm: number) => string, unit: string, sep = ', '): Mixed[] {
  return alike(bores, (x) => [x.side, n(x.edge), n(x.d), n(x.depth), n(x.z), !!x.through, !!x.joined, x.tip && [n(x.tip.depth), x.tip.angle], x.sink && [n(x.sink.d), x.sink.angle]]).map((l) => {
    const { side, d, z, sink } = l[0]!;
    const name = sideName(r, l[0]!, n);
    const [across, deep] = [boreWide(d, sink, n), boreDeep(l[0]!, n)];
    const at = l.map((x) => n(x.at)).join(sep);
    return tied(l[0]!, side < 2
      ? mix`${name} 구멍 ${fmtCount(l.length)}개: 지름 ${across}, 깊이 ${deep}, 앞면에서 ${n(z)}, 아래 끝에서 ${at} ${unit}`
      : mix`${name} 구멍 ${fmtCount(l.length)}개: 지름 ${across}, 깊이 ${deep}, 앞면에서 ${n(z)}, 왼쪽 끝에서 ${at} ${unit}`);
  });
}
/** 566차: 옆면의 네모난 홈과 구멍: 변과 크기, 앞면에서의 거리가 같은 것끼리 한 마디. 끝이 트인 것은 그 끝부터의 길이로 */
export function slotTexts(r: Pick<PlateRow, 'size'>, slots: readonly PlateSlot[], n: (mm: number) => string, unit: string, sep = ', '): Mixed[] {
  const say = (l: readonly PlateSlot[]): Mixed => {
    const { side, len, depth, z, open, through, round, tip } = l[0]!;
    const wide = slotWide(l[0]!.wide, l[0]!.shape, n);
    const name = sideName(r, l[0]!, n);
    const long = n(len);
    const deep = through ? put(mix`${n(depth)}(관통)`) : n(depth);
    if (open) {
      const from: Mixed =
        open === 3 ? ['끝에서 끝까지']
        : side < 2 ? (open === 1 ? [`아래 끝부터 길이 ${long}`] : [`위 끝부터 길이 ${long}`])
        : open === 1 ? [`왼쪽 끝부터 길이 ${long}`] : [`오른쪽 끝부터 길이 ${long}`];
      // 570차: 바닥이 반원인 것 — 깊이는 가장 깊은 데까지
      if (round === 'floor') return mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
      // 569차: 트이지 않은 끝만 반원인 것 — 길이는 트인 끝에서 둥근 끝까지
      if (round) return mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
      return mix`${name} 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
    }
    const at = l.map((x) => n(x.at)).join(sep);
    if (round === 'floor')
      return side < 2
        ? mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
        : mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
    // 570차: 두 끝이 막힌 채 한쪽만 반원인 것 — 길이는 곧은 끝에서 둥근 끝까지
    if (round === 'end') {
      const end = put([side < 2 ? (tip === 1 ? '아래쪽 끝' : '위쪽 끝') : tip === 1 ? '왼쪽 끝' : '오른쪽 끝']);
      return side < 2
        ? mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`
        : mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`;
    }
    // 567차: 두 끝이 반원인 것(도미노) — 길이는 둥근 끝에서 끝까지
    if (round)
      return side < 2
        ? mix`${name} 끝이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
        : mix`${name} 끝이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
    return side < 2
      ? mix`${name} 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
      : mix`${name} 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${wide}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
  };
  return alike(slots, (x) => [x.side, n(x.edge), n(x.len), n(x.wide), n(x.depth), n(x.z), x.open, !!x.through, x.round, x.tip, !!x.joined, x.shape && mixText([slotWide(x.wide, x.shape, n)])]).map((l) => tied(l[0]!, say(l)));
}
