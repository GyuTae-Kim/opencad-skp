/** 판 부품의 이름과 옆면 구멍·홈, 넓은 면의 원뿔과 V홈 등(573차)을 적는 글(목록의 세부와 CSV — platesview.ts, 두 판 견주기 — versusview.ts). 572차에 platesview.ts에서 옮겼다 */
import { fileText as F, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount } from './format';
import { mixText } from './i18n';
import type { PlateBore, PlateCarve, PlateRim, PlateRimSpan, PlateRow, PlateShape, PlateSlot } from './protocol';

/** 이름들(앞의 셋까지) */
export function names(r: PlateRow): Mixed {
  const first = joinMixed(r.names.slice(0, 3).map((n) => [nameText(n)]), ', ');
  return r.names.length > 3 ? mix`${first} 외 ${fmtCount(r.names.length - 3)}개` : first;
}
export const app = (s: string): Mixed => [{ file: s, ui: true }];
/** 변의 이름(PlateBore.side 차례, 끝은 574차 PlateRimSpan) */
const SIDES = ['왼쪽 변', '오른쪽 변', '위쪽 변', '아래쪽 변', '비스듬한 변', '휜 변'] as const;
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

/** 574차: 재질 하나를 칠한 변과 길이: 긴 쪽의 변부터. 변의 일부면 그 변의 길이와 함께, 비스듬한 변과 휜 변은 곳의 수와 길이의 합으로 */
export function rimSaid({ len, spans, around, inner, vary }: Pick<PlateRim, 'len' | 'spans' | 'around' | 'inner' | 'vary'>, n: Num): Mixed {
  // 조각마다 따로 옮긴다: 쉼표나 +로 이은 글을 한 틀로 옮기면 뒤의 것이 한국어로 남는다
  const part = (m: Mixed, thin: boolean): Mixed => [put(thin ? mix`${put(m)}(두께의 일부만)` : m)];
  const sides = ([2, 3, 0, 1, 4, 5] as const).flatMap((side): Mixed[] => {
    const l = spans.filter((s) => s.side === side);
    if (!l.length) return [];
    const name = app(SIDES[side]);
    if (side < 4) return [joinMixed([name, joinMixed(l.map((s) => part(s.edge - s.len < 0.15 ? [n(s.len)] : mix`${n(s.edge)} 가운데 ${n(s.len)}`, !!s.thin)), ' + ')], ' ')];
    return [false, true].flatMap((some): Mixed[] => {
      const own = l.filter((s) => !!s.thin === some);
      const [k, sum] = [fmtCount(own.length), n(own.reduce((v, s) => v + s.len, 0))];
      return own.length ? [part(own.length < 2 ? joinMixed([name, [sum]], ' ') : side === 4 ? mix`비스듬한 변 ${k}곳 ${sum}` : mix`휜 변 ${k}곳 ${sum}`, some)] : [];
    });
  });
  const said = joinMixed([...(around ? [part(mix`둘레 모두 ${n(len)}`, false)] : sides), ...(inner ? [part(mix`안쪽 구멍 둘레 ${n(inner)}`, false)] : [])], ', ');
  return vary ? mix`${put(said)}(낱개마다 다름)` : said;
}
/** 574차: 줄에 적을 옆면 재질: 엣지로 고른 것과, 넓은 면에 없는 것 */
export const rimsShown = (r: Pick<PlateRow, 'rims' | 'mats'>, edging: ReadonlySet<string>): PlateRim[] => (r.rims ?? []).filter((x) => edging.has(x.mat) || !r.mats.includes(x.mat));
export function rimTexts(r: Pick<PlateRow, 'rims' | 'mats'>, edging: ReadonlySet<string>, n: Num, unit: string): Mixed[] {
  return rimsShown(r, edging).map((x) => (edging.has(x.mat) ? mix`엣지 ${nameText(x.mat)}: ${put([put(rimSaid(x, n)), ` ${unit}`])}` : mix`옆면 재질 ${nameText(x.mat)}: ${put([put(rimSaid(x, n)), ` ${unit}`])}`));
}
const seatsOf = (l: readonly PlateRim[]): Set<string> => new Set(l.flatMap((r) => r.spans.map((s) => `${r.mat}|${s.side}`)));
/**
 * 크기가 달라 포개지 못한 두 판: 어느 쪽을 왼쪽·위쪽으로 놓았는지는 저마다라, 앞 판을 뒤집거나 돌려 지금 판과 변이 가장 많이 맞는 쪽으로 읽는다.
 * 긴 쪽이 바뀌었을 수 있는 짝(정사각이거나 앞 판의 길이가 지금 폭으로 남은 것)은 90° 돌린 쪽도 본다
 */
function facing(a: PlateRow, b: PlateRow): PlateRim[] {
  const [was, has] = [a.rims ?? [], seatsOf(b.rims ?? [])];
  const near = (x: number, y: number): boolean => Math.abs(x - y) < 0.15;
  const cross = [a, b].some((r) => near(r.size[0], r.size[1])) || near(a.size[0], b.size[1]) || near(a.size[1], b.size[0]);
  const turn = ({ side }: PlateRimSpan, k: number): PlateRimSpan['side'] => {
    if (side > 3) return side;
    const s = k & 4 ? 3 - side : side;
    return (s < 2 ? (k & 1 ? 1 - s : s) : k & 2 ? 5 - s : s) as PlateRimSpan['side'];
  };
  const fit = (k: number): number => was.reduce((v, r) => v + r.spans.filter((s) => has.has(`${r.mat}|${turn(s, k)}`)).length, 0);
  const best = (cross ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 3]).reduce((m, k) => (fit(k) > fit(m) ? k : m), 0);
  return was.map((r) => ({ ...r, spans: r.spans.map((s) => ({ ...s, side: turn(s, best) })) }));
}
/** 574차: 크기만 다른 두 판에서 칠한 변이 다른가(길이는 크기를 따라 달라지므로 보지 않는다) */
export function rimsMoved(a: PlateRow, b: PlateRow): boolean {
  const [was, now] = [seatsOf(facing(a, b)), seatsOf(b.rims ?? [])];
  return was.size !== now.size || [...was].some((x) => !now.has(x));
}
/** 574차: 두 판에서 달라진 옆면 재질마다 앞 판의 변 → 지금 변. laid: 앞 판의 것을 지금 판의 쪽으로 옮긴 것 */
export function rimChanges(a: PlateRow, b: PlateRow, laid: readonly PlateRim[] | undefined, edging: ReadonlySet<string>, n: Num, unit: string): Mixed[] {
  const now = b.rims ?? [];
  const was = laid ?? facing(a, b);
  const said = (l: readonly PlateRim[], mat: string): Mixed => {
    const x = l.find((r) => r.mat === mat);
    return x ? [put(rimSaid(x, n)), ` ${unit}`] : app('없음');
  };
  return [...new Set([...now, ...was].map((r) => r.mat))]
    // 그 판의 넓은 면과 같은 것은 목록에도 적지 않는다(판을 통째로 다시 칠한 것은 재질이 바뀐 것으로 족하다)
    .filter((mat) => edging.has(mat) || [[was, a.mats] as const, [now, b.mats] as const].some(([l, faces]) => !faces.includes(mat) && l.some((r) => r.mat === mat)))
    .flatMap((mat): Mixed[] => {
      const [p, q] = [put(said(was, mat)), put(said(now, mat))];
      if (p.file === q.file) return [];
      return [edging.has(mat) ? mix`엣지 ${nameText(mat)}: ${p} → ${q}` : mix`옆면 재질 ${nameText(mat)}: ${p} → ${q}`];
    });
}
