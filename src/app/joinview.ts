/**
 * 571차: 「판 부품」 탭의 「맞닿는 판과 구멍 맞춤」 — 어느 판이 어느 판에 어떻게 붙는지와, 붙는 자리의 구멍이 서로 맞는지(셈은 convert/mates.ts). platesview.ts가 부품 목록 뒤에 그린다.
 *
 * - 판은 부품 목록의 번호와 「몇째/모두」로 부른다(1. 옆판 [2/4]). 줄의 차례는 살필 것이 먼저고, 번호는 그 차례이며 CSV도 같다
 * - 장부와 구멍의 맞춤(573차): 폭·두께·깊이의 여유를 적는다. 여유가 0보다 작으면 들어가지 않는 자리다
 *   578차: 둥근 장부와 도미노 조각은 모퉁이의 반지름을, 끝을 깎은 장부는 깎지 않은 데의 여유와 좁아진 길이를 적는다. 둥근 자리를 파고든 각진 모퉁이는 살필 것이고, 각진 자리에 둥근 장부가 들어 남은 틈은 살필 것이 아니다
 *   584차: 주먹장 홈에 끼운 혀는 목과 끝의 폭, 든 깊이와 여유를 적는다. 벽의 각이 다르면 입구 쪽과 바닥 쪽을 저마다 적고, 걸리는 데가 없어 곧게 빠지는 것은 살필 것이다
 * - 두 판이 서로 파여 물린 맞춤(576차): 손가락 장부는 판마다 손가락의 수 · 폭 · 깊이 · 옆 여유를 한 마디로 묶고(서로 다르면 가장 작은 것과 큰 것), 반턱은 물린 자리의 여유를, 턱에 놓은 판은 벽과 바닥까지의 거리를 적는다. 들어가지 않음 · 겹침 · 덜 들어감의 기준은 장부와 같다
 * - 살필 것: 떨어짐(홈에 끼우거나 물린 것의 여유는 빼고), 파고듦, 들어가지 않거나 한쪽이 겹친 장부, 크기가 다르거나 어긋나거나 한쪽에만 있는 구멍, 읽지 못한 구멍이 있는 자리, 입구에 붙은 판이 없는 옆면 구멍. 틀렸다는 뜻이 아니다
 * - 줄을 누르면 두 판을 강조하고(platesview.ts) 붙는 자리의 네모와 구멍을 3D 보기 위에 덧그린다. 맞는 구멍은 동그라미, 살필 구멍과 겹친 모퉁이는 가위표를 넣은 동그라미
 */
import { h } from './dom';
import { fileText as F, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { screenPoint, screenSegment, svgEl, type Overlay } from './overlay';
import { groupSection, hint } from './panel';
import { noOf } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { boreWide } from './platetext';
import type { SkpDoc } from './doc';
import type { PlateBit, PlateDove, PlateJoin, PlateList, PlateLone, PlateMouth, PlatePair, PlatePiece, PlateTenon, PlateTooth } from './protocol';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

const ROWS = 100;
const KEY = 'joins';
const KINDS: Readonly<Record<PlateJoin['kind'], string>> = {
  edge: '옆면을 넓은 면에 댐',
  ends: '옆면끼리 댐',
  faces: '넓은 면끼리 댐',
  groove: '홈이나 구멍에 끼움',
  bevel: '비스듬한 면으로 댐',
  finger: '손가락 장부로 물림',
  cross: '십자 반턱으로 물림',
  tee: 'T자 반턱으로 물림',
  corner: 'ㄱ자 반턱으로 물림',
  rabbet: '턱에 놓음',
};
/** 579차: 맞대기만 한 꼴의 말. 각재는 길이를 따라간 네 면을 「면」, 두 끝을 「끝」이라 한다. a가 옆면이나 끝을 댄 쪽이다 */
function kindName({ rows }: Pick<PlateList, 'rows'>, { kind, a, b }: Pick<PlateJoin, 'kind' | 'a' | 'b'>): string {
  const [p, q] = [a, b].map(([row]) => !!rows[row]!.bar);
  if (!p && !q) return KINDS[kind];
  if (kind === 'edge') return !p ? '옆면을 각재의 면에 댐' : q ? '각재의 끝을 각재의 면에 댐' : '각재의 끝을 넓은 면에 댐';
  if (kind === 'ends') return p && q ? '각재의 끝끼리 댐' : '각재의 끝과 옆면을 맞댐';
  if (kind === 'faces') return p && q ? '각재의 면끼리 댐' : '각재의 면과 넓은 면을 맞댐';
  return KINDS[kind];
}
/** 맞대기만 한 꼴. 나머지는 끼우거나 물린 것이라 떨어진 것이 여유다 */
const BUTT: readonly PlateJoin['kind'][] = ['edge', 'ends', 'faces', 'bevel'];
/** 한 판이 다른 판에 드는 꼴 */
const INTO: readonly PlateJoin['kind'][] = ['edge', 'groove', 'tee', 'rabbet'];
/** 줄 하나: 붙은 자리나, 붙은 판이 없는 옆면 구멍. look: 살필 것 */
export type JoinRow = ({ join: PlateJoin } | { lone: PlateLone }) & { look: boolean };
/** 장부의 맞춤: 들어감 · 구멍보다 큼 · 크기로는 들어가지만 자리가 치우쳐 겹침 · 덜 들어감 */
const tight = ({ room, over, up, jut }: Pick<PlateTenon, 'up' | 'jut'> & { room: readonly (number | null)[]; over?: unknown }): 'fits' | 'big' | 'over' | 'up' => (jut?.never || room.some((v) => v !== null && v < 0) ? 'big' : over || jut ? 'over' : up ? 'up' : 'fits');
const sound = (p: PlatePair): boolean => p.what === 'fit' || p.what === 'screw';
/** 살필 것이 먼저 */
export function joinRows({ joins = [], lone = [] }: Pick<PlateList, 'joins' | 'lone'>): JoinRow[] {
  const all = joins.map((join): JoinRow => ({ join, look: !!join.bite || !!join.dim || (!!join.gap && BUTT.includes(join.kind)) || !join.pairs.every(sound) || [...(join.tenons ?? []), ...(join.teeth ?? [])].some((t) => tight(t) !== 'fits') || (join.doves ?? []).some((t) => t.free || tight(t) !== 'fits') }));
  return [...all.filter((x) => x.look), ...lone.map((x): JoinRow => ({ lone: x, look: true })), ...all.filter((x) => !x.look)];
}
const piecesOf = (x: JoinRow): PlatePiece[] => ('join' in x ? [x.join.a, x.join.b] : [x.lone.a]);
/** 「1. 옆판 [2/4]」 */
function pieceName({ rows }: Pick<PlateList, 'rows'>, [row, nth]: PlatePiece): Mixed {
  const r = rows[row]!;
  const name = nameText(r.names[r.who?.[nth] ?? 0]!);
  return r.count > 1 ? mix`${noOf(rows, row)}. ${name} [${fmtCount(nth + 1)}/${fmtCount(r.count)}]` : mix`${noOf(rows, row)}. ${name}`;
}
export const joinName = (l: Pick<PlateList, 'rows'>, x: JoinRow): Mixed => {
  const [a, b] = piecesOf(x).map((p) => pieceName(l, p));
  return b ? mix`${a!} ${'join' in x && INTO.includes(x.join.kind) ? '→' : '↔'} ${b}` : a!;
};
const app = (s: string): Mixed => [{ file: s, ui: true }];
// 틀 안의 틀은 옮겨지지 않는다 — 먼저 옮겨서 끼운다
const put = (m: Mixed): ReturnType<typeof F> => F(mixText(m));
/** 줄의 세부. n: 크기, fine: 떨어짐·어긋남(한 자리 더) */
export function joinDetails(l: Pick<PlateList, 'rows'>, x: JoinRow, n: (mm: number) => string, fine: (mm: number) => string, unit: string, edging: ReadonlySet<string> = new Set()): Mixed[] {
  const mouth = (m: PlateMouth): ReturnType<typeof F> => put(m.len ? [`폭 ${n(m.d)}, 길이 ${n(m.len)} ${unit}`] : mix`지름 ${boreWide(m.d, m.sink, n)} ${unit}`);
  /** 같은 글끼리 세어 한 마디로 */
  const alike = <T,>(list: readonly T[], key: (v: T) => unknown[]): T[][] => {
    const by = new Map<string, T[]>();
    for (const v of list) {
      const k = key(v).join('|');
      const same = by.get(k);
      if (same) same.push(v);
      else by.set(k, [v]);
    }
    return [...by.values()];
  };
  const size = (m?: PlateMouth): string => (m ? `${n(m.d)}/${m.len ? n(m.len) : ''}${m.sink ? `/${n(m.sink.d)}/${m.sink.angle}` : ''}` : '');
  if (!('join' in x)) return alike(x.lone.holes, (m) => [size(m)]).map((g) => (l.rows[x.lone.a[0]]!.bar ? mix`붙은 부품이 없는 끝의 구멍 ${fmtCount(g.length)}개(${mouth(g[0]!)})` : mix`붙은 판이 없는 옆면 구멍 ${fmtCount(g.length)}개(${mouth(g[0]!)})`));
  const { kind, a, b, axes, gap, bite, pairs, tenons = [], doves = [], teeth = [], bare = [], dim, size: at } = x.join;
  const side = (word: string, axis: string): ReturnType<typeof F> => put(axis ? mix`${app(word)}(${F(axis)}축)` : app(word));
  const says: Record<PlatePair['what'], (g: PlatePair[]) => Mixed> = {
    fit: (g) => mix`맞는 구멍 ${fmtCount(g.length)}쌍(${mouth(g[0]!.a!)})`,
    screw: (g) => mix`나사 자리 ${fmtCount(g.length)}곳(${both(g[0]!)})`,
    size: (g) => mix`크기가 다른 구멍 ${fmtCount(g.length)}쌍(${both(g[0]!)})`,
    off: (g) => mix`어긋난 구멍 ${fmtCount(g.length)}쌍(${both(g[0]!)}): ${side('긴 쪽', axes[0])} ${fine(g[0]!.by![0])}, ${side('짧은 쪽', axes[1])} ${fine(g[0]!.by![1])} ${unit}`,
    only: (g) => mix`짝이 없는 구멍 ${fmtCount(g.length)}개(${mouth((g[0]!.a ?? g[0]!.b)!)}): ${put(pieceName(l, g[0]!.a ? a : b))}에만 있음`,
  };
  const both = (p: PlatePair): ReturnType<typeof F> | Mixed => (size(p.a) === size(p.b) ? mouth(p.a!) : mix`${mouth(p.a!)} ↔ ${mouth(p.b!)}`);
  /** 폭·두께·깊이 가운데 말할 것만 「폭 0.4, 깊이 2」로 */
  const sides = (l: readonly (number | null | undefined)[], on: (v: number) => boolean): ReturnType<typeof F> => {
    const [w, t, d] = [0, 1, 2].map((k) => (typeof l[k] === 'number' && on(l[k]) ? fine(Math.abs(l[k])) : ''));
    if (w && t) return F(uiText(d ? `폭 ${w}, 두께 ${t}, 깊이 ${d}` : `폭 ${w}, 두께 ${t}`));
    if (d && (w || t)) return F(uiText(w ? `폭 ${w}, 깊이 ${d}` : `두께 ${t}, 깊이 ${d}`));
    return F(uiText(w ? `폭 쪽 ${w}` : t ? `두께 쪽 ${t}` : `깊이 쪽 ${d!}`));
  };
  const tenon = (g: PlateTenon[]): Mixed => {
    const [{ size: [wide, thick], room, over, up, r, tip, jut, loose, both }, what] = [g[0]!, tight(g[0]!)];
    // 덧붙이는 말은 단위 뒤에 이어 쓴다(네모 장부의 글은 그대로다)
    let of: ReturnType<typeof F> | string = unit;
    if (r) of = put(n(r[0]) === n(r[1]) ? mix`${of}, 모퉁이 반지름 ${n(r[1])} ${unit}` : mix`${of}, 모퉁이 반지름 ${n(r[0])}~${n(r[1])} ${unit}`);
    if (tip) of = put(mix`${of}, 끝에서 ${n(tip)} ${unit}까지 좁아짐`);
    let end: ReturnType<typeof F> | string = unit;
    if (both !== undefined) end = put(mix`${end}, 두 끝을 더한 깊이의 여유 ${fine(both)} ${unit}`);
    if (loose) end = put(mix`${end}, 자리의 모퉁이에 틈이 남음`);
    /** 겹친 모퉁이. after: 앞에 적은 단위에 이어서 */
    const dug = (j: NonNullable<PlateTenon['jut']>, after = false): ReturnType<typeof F> =>
      put(after ? mix`${unit}, 모퉁이 ${fmtCount(j.n)}개가 ${fine(j.by)} ${unit} 겹침(자리의 모퉁이 반지름 ${n(j.r)} ${unit})` : mix`모퉁이 ${fmtCount(j.n)}개가 ${fine(j.by)} ${unit} 겹침(자리의 모퉁이 반지름 ${n(j.r)} ${unit})`);
    if (what === 'big' && room.some((v) => v !== null && v < 0)) return mix`들어가지 않는 자리 ${fmtCount(g.length)}곳(${n(wide)} × ${n(thick)} ${of}): 모자람 ${sides(room, (v) => v < 0)} ${jut ? dug(jut, true) : unit}`;
    if (what === 'over' && over) return mix`한쪽이 겹친 자리 ${fmtCount(g.length)}곳(${n(wide)} × ${n(thick)} ${of}): 겹침 ${sides(over, (v) => v > 0)} ${jut ? dug(jut, true) : unit}, 여유 ${sides(room, () => true)} ${end}`;
    if (jut) {
      const said = room.some((v) => v !== null) ? put(mix`${dug(jut)}, 여유 ${sides(room, () => true)} ${end}`) : dug(jut);
      return what === 'big' ? mix`들어가지 않는 자리 ${fmtCount(g.length)}곳(${n(wide)} × ${n(thick)} ${of}): ${said}` : mix`한쪽이 겹친 자리 ${fmtCount(g.length)}곳(${n(wide)} × ${n(thick)} ${of}): ${said}`;
    }
    if (what === 'up') return mix`덜 들어간 자리 ${fmtCount(g.length)}곳(${n(wide)} × ${n(thick)} ${of}): 어깨까지 ${fine(up!)} ${unit} 남음, 여유 ${sides(room, () => true)} ${end}`;
    return mix`끼운 자리 ${fmtCount(g.length)}곳(${n(wide)} × ${n(thick)} ${of}): 여유 ${sides(room, () => true)} ${end}`;
  };
  /** 584차: 주먹장 홈에 끼운 혀(크기와 맞춤이 같은 것끼리) */
  const dove = (g: PlateDove[]): Mixed[] => {
    const [{ size: [neck, end, high], room: [a, b, deep], over, up, free }, what] = [g[0]!, tight(g[0]!)];
    const least = Math.min(a, b);
    const spare = fine(a) === fine(b) ? sides([a, null, deep], () => true) : F(uiText(`입구 쪽 폭 ${fine(Math.abs(a))}, 바닥 쪽 폭 ${fine(Math.abs(b))}, 깊이 ${fine(Math.abs(deep))}`));
    const said = {
      big: () => mix`들어가지 않음, 모자람 ${sides([least, null, deep], (v) => v < 0)} ${unit}`,
      over: () => mix`한쪽 벽에 ${fine(over!)} ${unit} 겹침, 여유 ${spare} ${unit}`,
      up: () => mix`어깨까지 ${fine(up!)} ${unit} 남음, 여유 ${spare} ${unit}`,
      fits: () => mix`여유 ${spare} ${unit}`,
    }[what]();
    return [mix`주먹장 혀 ${fmtCount(g.length)}곳(목의 폭 ${n(neck)}, 끝의 폭 ${n(end)}, 깊이 ${n(high)} ${unit}): ${put(said)}`, ...(free ? [['혀의 끝이 홈의 입구보다 넓지 않아 곧게 빠짐']] : [])];
  };
  /** 576차: 여럿의 가장 작은 것과 큰 것. 적는 글이 같으면 하나만 */
  const ends = (l: readonly number[], say: (v: number) => string): string[] => [...new Set([l.reduce((m, v) => Math.min(m, v)), l.reduce((m, v) => Math.max(m, v))].map(say))];
  const wideDeep = (g: readonly PlateTooth[]): ReturnType<typeof F> => {
    const [[w, w1], [d, d1]] = ([0, 1] as const).map((k) => ends(g.map((t) => t.size[k]), n)) as [string[], string[]];
    return F(uiText(w1 ? (d1 ? `폭 ${w}~${w1}, 깊이 ${d}~${d1}` : `폭 ${w}~${w1}, 깊이 ${d}`) : d1 ? `폭 ${w}, 깊이 ${d}~${d1}` : `폭 ${w}, 깊이 ${d}`));
  };
  /** 옆 여유나 겹침: 「폭 쪽 0.4」, 서로 다르면 「폭 쪽 0.2~0.6」. 잴 수 있는 것이 없으면 null */
  const beside = (l: readonly (number | null | undefined)[]): ReturnType<typeof F> | null => {
    const some = l.flatMap((v) => (typeof v === 'number' ? [Math.abs(v)] : []));
    if (!some.length) return null;
    const [v, v1] = ends(some, fine);
    return F(uiText(v1 ? `폭 쪽 ${v}~${v1}` : `폭 쪽 ${v}`));
  };
  /** 한 판의 손가락들(맞춤이 같은 것끼리) */
  const finger = (g: PlateTooth[]): Mixed => {
    const [who, what] = [put(pieceName(l, x.join[g[0]!.of])), tight(g[0]!)];
    const [spare, past] = [beside(g.map((t) => t.room[0])), beside(g.map((t) => t.over))];
    if (what === 'big') return mix`${who}의 들어가지 않는 손가락 ${fmtCount(g.length)}개(${wideDeep(g)} ${unit}): 모자람 ${spare!} ${unit}`;
    if (what === 'over')
      return spare
        ? mix`${who}의 한쪽이 겹친 손가락 ${fmtCount(g.length)}개(${wideDeep(g)} ${unit}): 겹침 ${past!} ${unit}, 여유 ${spare} ${unit}`
        : mix`${who}의 한쪽이 겹친 손가락 ${fmtCount(g.length)}개(${wideDeep(g)} ${unit}): 겹침 ${past!} ${unit}`;
    if (what === 'up') {
      const [v, v1] = ends(g.map((t) => t.up!), fine);
      const left = F(uiText(v1 ? `어깨까지 ${v}~${v1}` : `어깨까지 ${v!}`));
      return spare
        ? mix`${who}의 덜 들어간 손가락 ${fmtCount(g.length)}개(${wideDeep(g)} ${unit}): ${left} ${unit} 남음, 여유 ${spare} ${unit}`
        : mix`${who}의 덜 들어간 손가락 ${fmtCount(g.length)}개(${wideDeep(g)} ${unit}): ${left} ${unit} 남음`;
    }
    return spare ? mix`${who}의 손가락 ${fmtCount(g.length)}개(${wideDeep(g)} ${unit}): 여유 ${spare} ${unit}` : mix`${who}의 손가락 ${fmtCount(g.length)}개(${wideDeep(g)} ${unit})`;
  };
  /** 반턱의 물린 자리와, 따낸 자리나 턱에 든 판(크기와 맞춤이 같은 것끼리) */
  const lapped = (g: PlateTooth[]): Mixed => {
    const t = g[0]!;
    const [who, what] = [put(pieceName(l, x.join[t.of])), tight(t)];
    const at = [t.room[0], null, t.room[1]];
    const [lack, spare, past] = [sides(at, (v) => v < 0), sides(at, () => true), beside([t.over])];
    const left = fine(t.up ?? 0);
    if (t.wall !== undefined) {
      const [wall, floor, off] = [fine(t.wall), fine(t.room[1]!), sides([-(t.over ?? 0), null, t.room[1]], (v) => v < 0)];
      if (what === 'big' || what === 'over') return mix`턱(${wideDeep(g)} ${unit}): 겹침 ${off} ${unit}`;
      return t.up
        ? mix`턱(${wideDeep(g)} ${unit}): 어깨까지 ${left}, 벽까지 ${wall}, 바닥까지 ${floor} ${unit}`
        : mix`턱(${wideDeep(g)} ${unit}): 벽까지 ${wall}, 바닥까지 ${floor} ${unit}`;
    }
    if (what === 'big') return mix`${who}의 들어가지 않는 자리 ${fmtCount(g.length)}곳(${wideDeep(g)} ${unit}): 모자람 ${lack} ${unit}`;
    if (what === 'over') return mix`${who}의 한쪽이 겹친 자리 ${fmtCount(g.length)}곳(${wideDeep(g)} ${unit}): 겹침 ${past!} ${unit}, 여유 ${spare} ${unit}`;
    if (what === 'up') return mix`${who}의 덜 들어간 자리 ${fmtCount(g.length)}곳(${wideDeep(g)} ${unit}): 어깨까지 ${left} ${unit} 남음, 여유 ${spare} ${unit}`;
    return mix`${who}의 물린 자리 ${fmtCount(g.length)}곳(${wideDeep(g)} ${unit}): 여유 ${spare} ${unit}`;
  };
  // 575차: 붙는 변에 엣지로 고른 재질이 있나. 옆면끼리 댄 자리와 물린 자리(576차)는 어느 판의 변인지도
  const taped = (['a', 'b'] as const).flatMap((k) => (x.join.rims?.[k] ?? []).filter((mat) => edging.has(mat)).map((mat) => (kind === 'ends' || teeth.length ? mix`붙는 변에 엣지 ${nameText(mat)}: ${put(pieceName(l, x.join[k]))}` : mix`붙는 변에 엣지 ${nameText(mat)}`)));
  return [
    [kindName(l, x.join)],
    [`${n(at[0])} × ${n(at[1])} ${unit}`],
    ...taped,
    ...(gap ? [[`${fine(gap)} ${unit} 떨어짐`]] : []),
    ...(bite ? [[`${fine(bite)} ${unit} 파고듦`]] : []),
    ...(['big', 'over', 'up', 'fits'] as const).flatMap((what) => alike(tenons.filter((t) => tight(t) === what), ({ size, room, over = [], up = 0, r = [], tip = 0, jut, loose, both }) => [...[...size, ...r, tip].map(n), jut ? `${jut.n}/${fine(jut.by)}/${n(jut.r)}` : '', loose ? 1 : '', ...[...room, up, both, ...over].map((v) => (typeof v === 'number' ? fine(v) : ''))]).map(tenon)),
    ...alike(doves, ({ size, room, over = 0, up = 0, free }) => [...size.map(n), ...[...room, over, up].map(fine), free ? 1 : '']).flatMap(dove),
    ...(['big', 'over', 'up', 'fits'] as const).flatMap((what) => alike(teeth.filter((t) => tight(t) === what), ({ of, size, room, up = 0, over = 0, wall = '' }) => (kind === 'finger' ? [of] : [of, ...size.map(n), ...room.map((v) => (v === null ? '' : fine(v))), fine(up), fine(over), wall])).map(kind === 'finger' ? finger : lapped)),
    ...(['a', 'b'] as const).flatMap((k, i) => (bare[i] ? [mix`${put(pieceName(l, x.join[k]))}에서 손가락이 들지 않은 빈 자리 ${fmtCount(bare[i])}곳`] : [])),
    ...(['off', 'size', 'only', 'screw', 'fit'] as const).flatMap((what) => alike(pairs.filter((p) => p.what === what), (p) => [size(p.a), size(p.b), ...(p.by ?? []).map(fine)]).map(says[what])),
    ...(dim ? [['읽지 못한 구멍이나 홈이 붙는 자리에 있음']] : []),
  ];
}
const digitsOf = (per: number): number => 1 + Math.ceil(Math.log10(per));

/** 붙는 자리 CSV(partscsv.ts와 같은 꼴). 번호는 화면의 차례, 판의 번호는 부품 목록과 같다 */
export function joinsCsv(l: Pick<PlateList, 'rows' | 'joins' | 'lone'>, u: UnitsDisplay, lang: string, edging: ReadonlySet<string> = new Set()): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const len = (mm: number | undefined): string => (mm === undefined ? '' : num(mm / per, digitsOf(per) + 1, comma));
  const piece = (p?: PlatePiece): string[] => {
    if (!p) return ['', '', '""'];
    const r = l.rows[p[0]]!;
    return [String(noOf(l.rows, p[0])), String(p[1] + 1), text(mixText([nameText(r.names[r.who?.[p[1]] ?? 0]!)]))];
  };
  return table(
    ['번호', '살필 것', '판 번호', '몇째', '이름', '붙은 판 번호', '붙은 판의 몇째', '붙은 판의 이름', '붙는 꼴', '자리의 길이', '자리의 폭', '떨어짐', '파고듦', '단위', '맞는 구멍', '나사 자리', '크기가 다른 구멍', '어긋난 구멍', '짝이 없는 구멍', '세부'],
    joinRows(l).map((x, i) => {
      const j = 'join' in x ? x.join : null;
      const count = (what: PlatePair['what']): string => (j ? String(j.pairs.filter((p) => p.what === what).length) : '');
      const [a, b] = piecesOf(x);
      return [
        String(i + 1),
        text(x.look ? uiText('살필 것') : ''),
        ...piece(a),
        ...piece(b),
        text(j ? uiText(kindName(l, j)) : ''),
        ...[j?.size[0], j?.size[1], j?.gap, j?.bite].map(len),
        text(unit),
        ...(['fit', 'screw', 'size', 'off'] as const).map(count),
        j ? count('only') : String((x as { lone: PlateLone }).lone.holes.length),
        text(joinDetails(l, x, len, len, unit, edging).slice(j ? 2 : 0).map(mixText).join(' · ')),
      ];
    }),
    comma,
  );
}

export class JoinsView {
  private list: PlateList | null = null;
  private worn: PlateList | null = null;
  private rows: JoinRow[] = [];
  private shown = ROWS;
  private said: Mixed | null = null;
  private body: HTMLElement | null = null;
  private g: SVGGElement | null = null;
  /** 지금 줄(-1 = 없음) */
  at = -1;

  constructor(
    private readonly host: { overlay(): Overlay | null; track(format: 'csv'): void },
    private readonly d: SkpDoc,
    /** 575차: 엣지로 고른 재질 */
    private readonly edging: () => ReadonlySet<string> = () => new Set(),
    /** 583차: 「그 변 모두」로 정한 것을 입힌 목록(붙는 변의 엣지만 다르다) */
    private readonly seen: (list: PlateList) => PlateList = (l) => l,
  ) {}

  /** 새 목록으로(null이면 놓는다) */
  set(list: PlateList | null): void {
    this.clear();
    this.list = this.worn = list;
    this.rows = list ? joinRows(list) : [];
    this.shown = ROWS;
    this.said = null;
  }

  /** 지금 목록. 입힌 것이 바뀌었으면 줄도 그것으로 */
  private now(): PlateList | null {
    const list = this.list && this.seen(this.list);
    if (list && list !== this.worn) this.rows = joinRows(list);
    return (this.worn = list);
  }
  /** 그 줄의 판들 */
  parts(k: number): { nodes: number[]; bits?: PlateBit[] } {
    const nodes: number[] = [], bits: PlateBit[] = [];
    for (const [row, nth] of piecesOf(this.rows[k]!)) {
      const r = this.list!.rows[row]!;
      if (nth < r.nodes.length) nodes.push(r.nodes[nth]!);
      else bits.push(r.bits![nth - r.nodes.length]!);
    }
    return bits.length ? { nodes, bits } : { nodes };
  }

  /** 줄을 표시하고 붙는 자리를 덧그린다 */
  show(k: number): void {
    this.clear();
    this.at = k;
    this.mark();
    const o = this.host.overlay();
    if (!o) return;
    const x = this.rows[k]!;
    const box = 'join' in x ? x.join.at : [];
    const holes: { p: readonly number[]; ok: boolean }[] = 'join' in x ? x.join.pairs.map((p) => ({ p: p.p, ok: sound(p) })) : x.lone.holes.map(({ p }) => ({ p, ok: false }));
    if ('join' in x) for (const { jut } of x.join.tenons ?? []) for (let i = 0; jut && i < jut.at.length; i += 3) holes.push({ p: jut.at.slice(i, i + 3), ok: false });
    const g = (this.g = svgEl('g', { class: 'join-marks' }));
    const lines = [0, 1].map((k) => svgEl('path', { fill: 'none', stroke: k ? 'currentColor' : '#ffffff', 'stroke-width': k ? 2 : 4.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    g.append(...lines);
    o.svg.append(g);
    o.set(KEY, (f) => {
      const d: string[] = [];
      for (let i = 0; i < box.length; i += 3) {
        const s = screenSegment(f, box.slice(i, i + 3), i + 3 < box.length ? box.slice(i + 3, i + 6) : box.slice(0, 3));
        if (s) d.push(`M${s[0].toFixed(1)} ${s[1].toFixed(1)}L${s[2].toFixed(1)} ${s[3].toFixed(1)}`);
      }
      for (const { p, ok } of holes) {
        const s = screenPoint(f, p, 8);
        if (s) d.push(`M${(s[0] - 6).toFixed(1)} ${s[1].toFixed(1)}a6 6 0 1 0 12 0a6 6 0 1 0 -12 0${ok ? '' : 'm2.5 -3.5l7 7m0 -7l-7 7'}`);
      }
      for (const l of lines) l.setAttribute('d', d.join(''));
    });
  }

  /** 표시와 덧그림을 지운다 */
  clear(): void {
    if (this.g) {
      this.g.remove();
      this.host.overlay()?.set(KEY, null);
      this.g = null;
    }
    if (this.at < 0) return;
    this.at = -1;
    this.mark();
  }

  private mark(): void {
    for (const b of this.body?.querySelectorAll<HTMLElement>('.join-row') ?? [])
      if (Number(b.dataset.join) === this.at) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
  }

  /** go: 줄을 눌렀다(강조는 platesview.ts가) */
  render(body: HTMLElement, go: (k: number) => void): void {
    this.body = body;
    const list = this.now();
    const { rows } = this;
    if (!list || !rows.length) return;
    const { per, name: unit } = plainUnit(this.d.units);
    const digits = digitsOf(per);
    const ul = h('ul', {});
    const add = (k: number): HTMLElement => {
      const x = rows[k]!;
      const b = h(
        'button',
        { class: 'cmp-row join-row', 'data-join': k },
        h('span', { class: 'cmp-what' }, `${k + 1}`),
        h('span', { class: 'cmp-name', 'data-i18n-skip': '' }, ...mixNodes(joinName(list, x))),
        x.look ? h('span', { class: 'join-look' }, '살필 것') : null,
        h('small', { 'data-i18n-skip': '' }, ...mixNodes(joinMixed(joinDetails(list, x, (mm) => fmtNum(mm / per, digits), (mm) => fmtNum(mm / per, digits + 1), unit, this.edging())))),
      );
      b.addEventListener('click', () => go(k));
      ul.append(h('li', {}, b));
      return b;
    };
    const n = Math.min(this.shown, rows.length);
    for (let k = 0; k < n; k++) add(k);
    const more = moreBtn(rows.length, n, ROWS, (from, to) => {
      this.shown = to;
      const first = add(from);
      for (let k = from + 1; k < to; k++) add(k);
      this.mark();
      return first;
    });
    const csv = h('button', { class: 'mini-btn join-csv' }, '붙는 자리 CSV 받기');
    csv.addEventListener('click', () => this.saveCsv());
    const look = rows.filter((x) => x.look).length;
    body.append(
      groupSection(
        '맞닿는 판과 구멍 맞춤',
        h(
          'div',
          { class: 'cmp-list' },
          h('p', { class: 'join-sum' }, `붙은 자리 ${fmtCount(list.joins?.length ?? 0)}곳, 살필 것 ${fmtCount(look)}개`),
          hint('줄을 누르면 3D 보기에서 두 판을 강조하고 붙는 자리와 구멍을 표시합니다. 가위표가 든 동그라미가 살필 구멍이나 겹친 모퉁이입니다.'),
          h('div', { class: 'file-acts' }, csv),
          h('div', { class: 'join-said', role: 'status', 'data-i18n-skip': '' }),
          ul,
          more,
          look ? hint('「살필 것」은 틀렸다는 뜻이 아닙니다. 나사를 바로 박는 자리나 선반 핀 구멍처럼 한쪽 판에만 있는 것이 맞을 수도 있습니다.') : null,
          hint('평평한 면이 0.2 mm 안에서 맞닿고 폭 1 mm 이상 겹친 판을 붙은 것으로 봅니다. 1 mm까지 떨어진 것과 서로 파고든 것은 얼마인지 적습니다.'),
          hint('구멍은 지름이나 폭이 50 mm까지인 둥근 구멍과 두 끝이 둥근 홈만 견줍니다. 0.2 mm 안이면 같은 자리로, 10 mm까지 벗어난 것은 어긋난 짝으로 봅니다.'),
          list.joins?.some((x) => x.tenons)
            ? hint('끼운 자리의 크기는 들어간 끝의 폭(긴 쪽) × 두께(짧은 쪽)입니다. 여유는 구멍의 폭·두께·깊이에서 끝의 폭·두께와 어깨까지의 길이를 뺀 값입니다. 판의 끝을 통째로 끼운 것은 지금 놓인 자리에서 바닥까지 남은 거리가 깊이의 여유입니다.')
            : null,
          list.joins?.some((x) => x.tenons?.some((t) => t.r || t.tip || t.jut || t.both !== undefined))
            ? hint('모퉁이 반지름은 끝의 단면에서 잰 것이고, 두께의 절반이면 끝이 반원입니다. 끝을 깎거나 둥글린 것은 깎지 않은 데의 폭과 두께로 견줍니다. 각진 모퉁이가 둥근 자리의 살을 파고들면 겹친 길이를 적습니다. 두 끝이 모두 구멍에 든 조각은 두 구멍을 더한 깊이로 견줍니다.')
            : null,
          list.joins?.some((x) => x.doves)
            ? hint('주먹장 혀의 목의 폭은 홈의 입구 높이에서, 끝의 폭은 가장 깊이 든 데서 잰 것입니다. 여유는 그 두 높이에서 홈의 폭에서 혀의 폭을 뺀 값이고, 둘이 다르면 저마다 적습니다.')
            : null,
          list.joins?.some((x) => x.teeth)
            ? hint('서로 파여 물린 자리에는 판마다 상대의 파인 자리에 든 살의 폭과 깊이를 적습니다. 여유는 그 살의 두 옆에 남은 틈을 더한 값이고, 한쪽이 트인 끝 손가락에는 없습니다. 손가락마다 다르면 가장 작은 것과 큰 것을 적습니다. 턱에 놓은 판은 턱의 벽과 바닥까지 남은 거리입니다.')
            : null,
        ),
      ),
    );
    this.mark();
    this.say();
  }

  private say(): void {
    this.body?.querySelector('.join-said')?.replaceChildren(...(this.said ? [h('p', { class: 'hint' }, ...mixNodes(this.said))] : []));
  }

  private saveCsv(): void {
    const name = nameOf(this.d.name, '-joints.csv');
    save(joinsCsv(this.worn!, this.d.units, document.documentElement.lang, this.edging()), name);
    this.said = [F(name)];
    this.say();
    this.host.track('csv');
  }
}
