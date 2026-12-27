/**
 * 572차: 「판 부품」 탭의 「앞 판의 부품과 견주기…」 — 설계를 고친 파일을 다시 받았을 때 무엇을 다시 자르고, 무엇을 다시 뚫고, 무엇이 개수만 다르고, 무엇이 그대로인지(셈은 convert/versus.ts). platesview.ts가 단추 아래에 그린다.
 *
 * - 두 파일은 새 해석 워커에서 차례로 읽는다. 지금 문서의 장면·카메라·숨긴 것은 건드리지 않는다. 번호는 저마다의 목록과 같다(앞 판의 3번 → 지금 5번). 594차: 앞 판에서 이름표나 표를 뽑았으면 그때의 번호다
 * - 앞 판은 파일을 열었을 때 보이는 것에서, 지금 판은 이미 찾은 목록의 범위에서 찾는다. 「고른 것만」 찾은 목록은 나머지가 모두 없어진 것으로 나오므로 견주지 않는다
 * - 줄을 누르면 지금 부품을 강조하고(platesview.ts), 달라지거나 없어진 앞 판의 부품을 주황 점선으로 겹쳐 그린다
 * - 580차: 크기나 윤곽이 바뀐 짝에서는 바뀐 변마다 구멍·홈이 어느 끝에서 잰 거리를 지켰는지 견준다(convert/ends.ts). 가까운 끝에서의 거리가 달라진 것은 줄의 맨 앞에 적고 「살필 것」을 붙이고, 줄을 누르면 3D 보기에 치수선으로 긋는다(endsview.ts)
 * - 574차: 옆면 재질이 달라졌으면 재질마다 앞 판의 변과 지금 변을 적는다. 엣지로 고른 재질(edgeview.ts)은 「엣지」로
 * - 583차: 엣지가 변의 일부에만 있는 데를 「그 변 모두」로 정했으면 앞 판의 같은 변도 그렇게 보고 견준다(edgewhole.ts wholeVersus). 짝은 모형 그대로 지은 것이고, 정한 것을 입힌 뒤 같아진 줄은 「그대로인 부품」으로 옮긴다
 * - 597차: 철물의 조각은 두 판에서 모두 빼고 견준다. 뺄 것을 달리 고르면 같은 파일로 다시 견준다
 * - 578차: 새로 잘라야 하는 부품만 골라 원판에 앉힐 수 있다(recut.ts)
 * - CSV와 인쇄는 화면의 줄과 같은 차례이고, 화면에서 줄인 구멍·홈까지 모두 적는다
 */
import type { Rgba, Viewer3d } from 'opencad-viewer3d';
import { MeshMaker } from '../convert/make';
import { MeshRefused } from '../convert/rules';
import type { Selection, SkpDoc } from './doc';
import { h } from './dom';
import { endTexts, ShiftMarks } from './endsview';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, nameText, type Mixed } from './filetext';
import { baseName, fmtCount, fmtNum } from './format';
import { errorParts, mixNodes, mixText, uiText } from './i18n';
import { anyKept } from './keepkey';
import { moreBtn } from './more';
import { groupSection, hint, section } from './panel';
import type { Overlay } from './overlay';
import { noOf } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { alike, app, barSums, barTexts, boreDeep, boreTexts, boreWide, names, put, rimChanges, rimsMoved, runDeep, runLong, sinkDeep, slotTexts, slotWide } from './platetext';
import type { EdgeView } from './edgeview';
import type { WholeItem } from './edgewhole';
import type { GoodsPicks, MeshScope, PlateBit, PlateList, PlateRow, PlateVersus, PlateWork, PlateWorkDiff, VersusItem, VersusPart } from './protocol';
import type { RecutView } from './recut';
import { mmPerSceneUnit, plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

/** 갈래마다 처음 보이는 줄 */
const ROWS = 100;
/** 줄의 세부에 적는 다른 구멍·홈(나머지는 CSV와 인쇄에) */
const WORKS = 6;
/** 앞 판의 부품: 견주기 탭의 「빠짐」과 같은 색 */
const OLD: Rgba = [0.92, 0.4, 0.02, 1];
const GROUPS: readonly (readonly [VersusItem['what'], string])[] = [
  ['cut', '다시 자를 부품'],
  ['drill', '다시 뚫을 부품'],
  ['edge', '옆면 재질만 다른 부품'],
  ['new', '새로 생긴 부품'],
  ['gone', '없어진 부품'],
  ['unsure', '짝을 정하지 못한 부품'],
  ['count', '개수만 다른 부품'],
  ['same', '그대로인 부품'],
];
type Num = (mm: number) => string;
const digitsOf = (per: number): number => 1 + Math.ceil(Math.log10(per));
const total = (l: readonly VersusPart[]): number => l.reduce((n, x) => n + x.n, 0);
const fromTo = (a: string, b: string): string => (a === b ? b : `${a} → ${b}`);

/** 크기를 모르는 것은 면마다 하나씩이라 수를 적지 않고 다르다는 것만 */
const DIM = { slant: '넓은 면에 비스듬히 깎인 데가 다름', dark: '크기를 읽지 못한 옆면 구멍이나 홈이 다름' } as const;
const dimOf = ({ spec: { kind } }: PlateWorkDiff): keyof typeof DIM | null => (kind === 'slant' || kind === 'dark' ? kind : null);
/** 구멍·홈 하나의 갈래와 크기 */
function workName(w: PlateWork, n: Num, unit: string): Mixed {
  const { kind, d, len = 0, wide = 0, depth = 0, odd, through, round, corner, back, tip, sink, shape, hole = 0, angle = 0 } = w;
  const say = (): Mixed => {
    const [across, deeper] = [boreWide(d ?? 0, sink, n), boreDeep({ depth, tip }, n)];
    if (kind === 'bore') return through ? mix`지름 ${across} ${unit} 옆면 관통 구멍` : mix`지름 ${across}, 깊이 ${deeper} ${unit} 옆면 구멍`;
    if (kind === 'sink') return mix`입구 지름 ${n(d!)}, 구멍 지름 ${n(hole)}, 깊이 ${sinkDeep({ ...w, depth }, n)} ${unit}, 각 ${fmtCount(angle)}° 접시 자리`;
    if (kind === 'groove') return mix`길이 ${runLong(len, shape, n)}, 폭 ${slotWide(wide, shape, n)}, 깊이 ${runDeep(depth, shape, n)} ${unit} 넓은 면 홈`;
    if (kind === 'slot') return mix`길이 ${n(len)}, 폭 ${slotWide(wide, shape, n, corner)}, 깊이 ${n(depth)} ${unit} ${app(round === 'floor' ? '바닥이 둥근 옆면 홈' : round === 'end' ? '한쪽 끝만 둥근 옆면 홈' : round ? '끝이 둥근 옆면 홈' : '옆면 홈')}`;
    const deep = kind === 'pocket';
    if (d !== undefined && w.len !== undefined) return deep ? [`폭 ${n(d)}, 길이 ${n(len)}, 깊이 ${n(depth)} ${unit} 끝이 둥근 홈`] : [`폭 ${n(d)}, 길이 ${n(len)} ${unit} 끝이 둥근 관통 홈`];
    if (d !== undefined) return deep ? mix`지름 ${n(d)}, 깊이 ${deeper} ${unit} 막힌 구멍` : [`지름 ${n(d)} ${unit} 관통 구멍`];
    if (kind === 'notch') return odd ? [`${n(len)} × ${n(wide)} ${unit} 비스듬하거나 둥글게 따낸 데`] : [`${n(len)} × ${n(wide)} ${unit} 따낸 데`];
    if (odd) return deep ? [`${n(len)} × ${n(wide)}, 깊이 ${n(depth)} ${unit} 네모나지 않은 홈`] : [`${n(len)} × ${n(wide)} ${unit} 네모나지 않은 관통 구멍`];
    return deep ? [`${n(len)} × ${n(wide)}, 깊이 ${n(depth)} ${unit} 네모난 홈`] : [`${n(len)} × ${n(wide)} ${unit} 네모난 관통 구멍`];
  };
  return back ? mix`${put(say())}(뒷면)` : say();
}

/** 594차: 번호의 글. 앞 판에서 뽑은 적이 없는 부품은 번호가 없다 */
const noText = (rows: readonly PlateRow[], row: number): string => String(noOf(rows, row) || '–');

/** 앞 판의 번호와 어긋나는가: 그대로인 부품의 번호가 다르거나, 다른 부품이 앞 판의 번호를 쓴다 */
export function shifted({ rows, items }: Pick<PlateVersus, 'rows' | 'items'>, list: Pick<PlateList, 'rows'>): boolean {
  const was = new Set(rows.map((_, i) => noOf(rows, i)));
  const same = new Map(items.flatMap((x) => (x.what === 'same' || x.what === 'count' ? [[x.now[0]!.row, noOf(rows, x.was[0]!.row)] as const] : [])));
  return list.rows.some((_, i) => { const no = noOf(list.rows, i); return same.has(i) ? !!same.get(i) && same.get(i) !== no : was.has(no); });
}

/** 줄 하나의 글 */
export interface VersusSay {
  /** 앞 판의 번호 → 지금 번호 */
  no: string;
  name: Mixed;
  count: string;
  size: Mixed | null;
  diffs: Mixed[];
  works: Mixed[];
  notes: Mixed[];
  /** 580차: 가까운 끝에서의 거리가 달라진 것이 있다(works의 맨 앞) */
  look: boolean;
}
export function versusSay(v: Pick<PlateVersus, 'rows'>, list: Pick<PlateList, 'rows'>, x: WholeItem, u: UnitsDisplay, o: { n?: Num; sep?: string; edging?: ReadonlySet<string> } = {}): VersusSay {
  const { per, name: unit } = plainUnit(u);
  const { n = (mm) => fmtNum(mm / per, digitsOf(per)), sep = ', ', edging = new Set<string>() } = o;
  const [a, b] = [x.was[0] && (x.old ?? v.rows[x.was[0].row]!), x.now[0] && list.rows[x.now[0].row]!];
  const size = (r: PlateRow): string => r.size.map(n).join(' × ');
  const count = fromTo(fmtCount(total(x.was)), fmtCount(total(x.now)));
  if (x.what === 'unsure') {
    const side = (l: readonly VersusPart[], rows: readonly PlateRow[]): ReturnType<typeof F> => put(joinMixed(l.map((p) => [put(mix`${noText(rows, p.row)}번 ${put(names(rows[p.row]!))}(${size(rows[p.row]!)} ${unit}) ${fmtCount(p.n)}개`)]), ', '));
    return {
      no: '',
      name: [x.why === 'clash' ? '이름과 자리가 서로 다른 부품을 가리킴' : '비슷한 부품이 여럿이라 하나로 정해지지 않음'],
      count,
      size: null,
      diffs: [mix`앞 판: ${side(x.was, v.rows)}`, mix`지금: ${side(x.now, list.rows)}`],
      works: [],
      notes: x.blank ? [['크기·두께·윤곽·재질은 모두 같음']] : [],
      look: false,
    };
  }
  if (!a || !b) {
    const [r, p] = [(a ?? b)!, (x.was[0] ?? x.now[0])!];
    return { no: a ? `${noText(v.rows, p.row)} →` : `→ ${noText(list.rows, p.row)}`, name: names(r), count: fmtCount(p.n), size: [`${size(r)} ${unit}`], diffs: [], works: [], notes: maybe(x), look: false };
  }
  const paint = (l: readonly string[]): ReturnType<typeof F> => put(joinMixed(l.map((s) => (s ? [nameText(s)] : app('기본 재질'))), ', '));
  const { diff = {}, resized = [] } = x;
  const works = (x.works ?? []).filter((w) => !dimOf(w));
  const dim = [...new Set((x.works ?? []).flatMap((w) => dimOf(w) ?? []))].map((k): Mixed => [DIM[k]]);
  const [m0, m1] = (x.mats ?? [[], []]).map(paint) as [ReturnType<typeof F>, ReturnType<typeof F>];
  const [e0, e1] = (x.edges ?? [[], []]).map(paint) as [ReturnType<typeof F>, ReturnType<typeof F>];
  const [old, now] = [names(a), names(b)];
  const changed = x.what === 'cut' || x.what === 'drill' || x.what === 'edge';
  // 574차: 크기만 다른 짝은 칠한 변이 다를 때만(길이는 크기를 따라 달라진다)
  const rims = (a.rims || b.rims) && (diff.edges || (x.what === 'cut' && (!diff.form || x.ways) && (!x.spots || x.ends) && rimsMoved(a, b, x.ways, !!x.ways && !diff.form))) ? rimChanges(a, b, x.rims, edging, n, unit, x.ways) : [];
  /** 585차: 길이는 같은데 두께의 다른 쪽에 칠한 변 — 변과 길이만으로는 말할 것이 없다 */
  const half = diff.edges && x.halves ? [['두께의 다른 쪽에 칠한 변이 있음']] : [];
  /** 580차: 지금 판에서 본 쪽으로 놓은 앞 판의 크기. 옆면의 것은 저마다 그 변의 길이를 안다(PlateBore.edge) */
  const laid = x.ends?.was ?? a.size;
  const ends = x.ends ? endTexts(x.ends, !!b.bar, (w) => workName(w, n, unit), n, unit) : { moved: [], kept: [] };
  /** 자리까지 아는 것은 자리를, 모르는 것은 개수만 */
  const spots = (l: readonly PlateWork[], less: boolean): Mixed[] => {
    const r = { size: x.ends && less ? laid : b.size };
    const bores = l.flatMap((w) => w.bore ?? []);
    const slots = l.flatMap((w) => w.slot ?? []);
    const flat = alike(l.filter((w) => !w.bore && !w.slot), (w) => [mixText(workName(w, n, unit)), !w.at]).map((g): Mixed => {
      const name = put(workName(g[0]!, n, unit));
      if (!g[0]!.at) return less ? mix`없어진 구멍·홈 ${fmtCount(g.length)}개: ${name}` : mix`더해진 구멍·홈 ${fmtCount(g.length)}개: ${name}`;
      const at = g.map((w) => w.at!.map(n).join(' / ')).join(sep);
      return less ? mix`없어진 구멍·홈 ${fmtCount(g.length)}개: ${name}, 왼쪽 끝과 아래 끝에서 ${at} ${unit}` : mix`더해진 구멍·홈 ${fmtCount(g.length)}개: ${name}, 왼쪽 끝과 아래 끝에서 ${at} ${unit}`;
    });
    return [...flat, ...[...boreTexts(r, bores, n, unit, sep), ...slotTexts(r, slots, n, unit, sep)].map((m): Mixed => (less ? mix`없어진 것: ${put(m)}` : mix`더해진 것: ${put(m)}`))];
  };
  const grown = alike(resized.map(([p, q]) => ({ p, q })), ({ p, q }) => [mixText(workName(p, n, unit)), mixText(workName(q, n, unit)), q.at ? '' : JSON.stringify(q)]).map((g): Mixed => {
    const { p, q } = g[0]!;
    const own = (w: PlateWork): Mixed | undefined => (w.bore ? boreTexts(b, [w.bore], n, unit)[0] : w.slot ? slotTexts(b, [w.slot], n, unit)[0] : undefined);
    const [from, to] = [put(workName(p, n, unit)), put(own(q) ?? workName(q, n, unit))];
    return q.at ? mix`달라진 구멍·홈 ${fmtCount(g.length)}개: ${from} → ${to}, 왼쪽 끝과 아래 끝에서 ${g.map((w) => w.q.at!.map(n).join(' / ')).join(sep)} ${unit}` : mix`달라진 구멍·홈 ${fmtCount(g.length)}개: ${from} → ${to}`;
  });
  /** 구멍·홈이 있는 판의 크기나 윤곽이 바뀌었으면 자리는 견주지 않았다 */
  const blind = x.what === 'cut' && !x.spots && [a, b].some((r) => r.holes || r.depths.length || r.bores || r.slots || r.carves || r.side || r.tilt || r.works);
  const by = x.by ?? [];
  return {
    no: `${noText(v.rows, x.was[0]!.row)} → ${noText(list.rows, x.now[0]!.row)}`,
    name: mixText(old) === mixText(now) ? now : mix`${put(old)} → ${put(now)}`,
    count,
    size: [`${changed ? fromTo(size(a), size(b)) : size(b)} ${unit}`],
    diffs: [
      ...(diff.thick ? [['두께가 다름']] : []),
      ...(diff.form ? [['윤곽이 다름']] : []),
      ...(diff.mirror ? [['앞 판의 것과 거울 모양']] : []),
      ...(diff.mats ? [m0.file === m1.file ? ['넓은 면의 재질이 다름'] : mix`재질 ${m0} → ${m1}`] : []),
      ...(diff.swap ? [['앞뒤 재질이 서로 바뀜']] : []),
      ...(rims.length ? rims : diff.edges && !(half.length && e0.file === e1.file) ? [e0.file === e1.file ? ['옆면 재질의 자리가 다름'] : mix`옆면 재질 ${e0} → ${e1}`] : []),
      ...half,
    ],
    works: [
      ...ends.moved,
      ...(x.spots
        ? [...works.flatMap((w) => spots(w.lost ?? [], true)), ...grown, ...works.flatMap((w) => spots(w.more ?? [], false))]
        : works.map((w) => mix`구멍·홈 ${fmtCount(w.was)}개 → ${fmtCount(w.now)}개: ${put(workName(w.spec, n, unit))}`)),
      ...dim,
      ...(x.bar?.sums ? barSums(x.bar.sums, n, unit) : []),
      ...barTexts(x.bar?.lost ?? [], n, unit, sep).map((m) => mix`없어진 것: ${put(m)}`),
      ...barTexts(x.bar?.more ?? [], n, unit, sep).map((m) => mix`더해진 것: ${put(m)}`),
      ...ends.kept,
    ],
    look: ends.moved.length > 0,
    notes: [
      ...(x.add ? [['더 뚫기만 하면 됨']] : []),
      ...(x.old && (rims.length || !changed) ? [['「그 변 모두」로 정한 엣지를 두 판에 넣고 견줌']] : []),
      ...(ends.moved.length ? [['거리가 달라진 구멍·홈이 있음: 옮기는 것을 잊은 것인지 살필 것']] : []),
      ...(x.ends && (x.bar?.lost || works.some((w) => w.lost)) ? [['없어진 것의 자리는 앞 판의 끝에서 잰 것']] : []),
      // 584차: 구멍·홈과 따낸 데로 앞 판의 쪽을 정하지 못했다(둥근 데가 많거나 윤곽이 크게 달라진 것)
      ...(rims.length && a.rims && !x.rims && !x.ways && x.what === 'cut' ? [['앞 판을 어느 쪽으로 놓고 볼지 정해지지 않아, 칠한 변이 가장 많이 맞는 쪽으로 놓고 견줌']] : []),
      ...(blind ? [['구멍·홈의 자리는 견주지 않음']] : []),
      ...(changed ? [[by.length === 2 ? '이름과 자리로 짝을 지음' : by[0] === 'name' ? '이름으로 짝을 지음' : by[0] === 'place' ? '놓인 자리로 짝을 지음' : '모양으로만 짝을 지음']] : []),
      ...maybe(x),
    ],
  };
}
const maybe = ({ was, now }: VersusItem): Mixed[] => ([...was, ...now].some((p) => p.maybe) ? [['같은 부품 가운데 어느 것인지는 알 수 없음']] : []);

/** 갈래마다의 수: 종과 개수(짝을 정하지 못한 것은 묶음의 수) */
export function versusSums({ items }: Pick<PlateVersus, 'items'>): Mixed[] {
  const look = items.filter((x) => x.ends?.moved).length;
  return [...GROUPS.flatMap(([what, title]): Mixed[] => {
    const l = items.filter((x) => x.what === what);
    if (!l.length) return [];
    const [a, b] = [l.reduce((n, x) => n + total(x.was), 0), l.reduce((n, x) => n + total(x.now), 0)].map(fmtCount) as [string, string];
    const k = what === 'gone' ? a : what === 'new' ? b : fromTo(a, b);
    return [what === 'unsure' ? mix`${app(title)}: ${fmtCount(l.length)}묶음, 모두 ${k}개` : mix`${app(title)}: ${fmtCount(l.length)}종, 모두 ${k}개`];
  }), ...(look ? [mix`구멍·홈의 거리를 살필 부품: ${fmtCount(look)}종`] : [])];
}
/** 견준 바탕에 대해 알릴 것 */
export const versusNotes = (v: PlateVersus): Mixed[] => [
  ...(v.aside ? [[`철물이나 소품이라 목록에서 뺀 부품은 견주지 않았습니다(앞 판 ${fmtCount(v.aside[0])}개, 지금 ${fmtCount(v.aside[1])}개).`]] : []),
  ...(v.units ? [mix`두 판의 단위가 다릅니다(앞 판 ${F(v.units[0])}, 지금 ${F(v.units[1])}). 길이는 모두 지금 파일의 단위로 적습니다.`] : []),
  ...(v.moved ? [['똑같은 부품이 대부분 다른 자리에 있어, 놓인 자리는 짝을 짓는 데 쓰지 않았습니다.']] : []),
  ...(v.notice ? [v.notice.title, v.notice.text] : []),
  ...(v.warnings ?? []),
];

/** 견준 표 CSV(partscsv.ts와 같은 꼴). 짝을 정하지 못한 묶음은 부품마다 한 줄씩이고 비고에 묶음의 번호를 적는다 */
export function versusCsv(v: PlateVersus, list: Pick<PlateList, 'rows'>, u: UnitsDisplay, lang: string, edging?: ReadonlySet<string>): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const len: Num = (mm) => num(mm / per, Math.ceil(2 + Math.log10(per)), comma);
  const title = new Map(GROUPS);
  let pack = 0;
  const said = (l: readonly Mixed[]): string => text(l.map(mixText).join(' · '));
  const line = (x: VersusItem, p: VersusPart | undefined, q: VersusPart | undefined, more: string[]): string[] => {
    const [a, b] = [p && v.rows[p.row]!, q && list.rows[q.row]!];
    const cell = (r: PlateRow | undefined): string => text(r ? mixText(names(r)) : '');
    const three = (r: PlateRow | undefined): string[] => (r ? r.size.map(len) : ['', '', '']);
    return [text(uiText(title.get(x.what)!)), p ? noText(v.rows, p.row) : '', q ? noText(list.rows, q.row) : '', cell(a), cell(b), p ? String(p.n) : '', q ? String(q.n) : '', ...three(a), ...three(b), text(unit), ...more];
  };
  return table(
    ['갈래', '앞 판 번호', '지금 번호', '앞 판 이름', '지금 이름', '앞 판 개수', '지금 개수', '앞 판 길이', '앞 판 폭', '앞 판 두께', '지금 길이', '지금 폭', '지금 두께', '단위', '다른 점', '구멍·홈', '비고'],
    v.items.flatMap((x) => {
      const s = versusSay(v, list, x, u, { n: len, sep: ' · ', edging });
      if (x.what !== 'unsure') return [line(x, x.was[0], x.now[0], [said(s.diffs), said(s.works), said(s.notes)])];
      const more = [text(''), text(''), said([[`부품 묶음 ${fmtCount(++pack)}`], s.name, ...s.notes])];
      return [...x.was.map((p) => line(x, p, undefined, more)), ...x.now.map((q) => line(x, undefined, q, more))];
    }),
    comma,
  );
}

/** 인쇄 쪽: 두 파일의 이름과 날짜, 갈래마다의 수, 견준 표 */
export function versusSheet(v: PlateVersus, list: Pick<PlateList, 'rows'>, u: UnitsDisplay, files: readonly [was: string, now: string], edging?: ReadonlySet<string>): HTMLElement {
  const cell = (m: Mixed, cls?: string): HTMLElement => h('td', { class: cls }, ...mixNodes(m));
  const rows = GROUPS.flatMap(([what, title]) => {
    const l = v.items.filter((x) => x.what === what);
    return l.length
      ? [
          h('tbody', {}, h('tr', {}, h('th', { colspan: '5', scope: 'rowgroup' }, uiText(title))), ...l.map((x) => {
            const s = versusSay(v, list, x, u, { edging });
            return h('tr', {}, cell([s.no]), cell(s.name), cell([s.count]), cell(s.size ?? []), h('td', {}, ...[...s.diffs, ...s.works, ...s.notes].map((m) => h('div', {}, ...mixNodes(m)))));
          })),
        ]
      : [];
  });
  return h(
    'div',
    { class: 'print-sheet print-parts', 'data-i18n-skip': '' },
    h('h1', {}, uiText('앞 판과 견준 부품')),
    h('p', {}, ...mixNodes(mix`앞 판: ${F(files[0])}`), h('br', {}), ...mixNodes(mix`지금: ${F(files[1])}`), h('br', {}), new Date().toLocaleDateString(document.documentElement.lang || undefined)),
    h('ul', {}, ...versusSums(v).map((m) => h('li', {}, ...mixNodes(m)))),
    ...[...versusNotes(v), ['번호는 앞 판의 목록에서의 번호 → 지금 목록에서의 번호입니다. 0.1 mm보다 작은 차이는 같은 것으로 봅니다.']].map((m) => h('p', {}, ...mixNodes(m))),
    h('table', {}, h('thead', {}, h('tr', {}, ...['번호', '이름', '개수', '크기', '다른 점'].map((s) => h('th', { scope: 'col' }, uiText(s))))), ...rows),
  );
}

/** 선들(두 끝의 장면 좌표 여섯 수씩) → 점선. 긴 선은 토막에서 시작해 토막으로 끝나고, 짧은 선(곡선)은 이어진 앞 선에 이어 센다. 원점에서 먼 모형도 떨리지 않게 첫 점에서 잰다 */
export function dashed(lines: Float64Array, step: number): { positions: Float32Array; origin: [number, number, number] } {
  const origin: [number, number, number] = [lines[0] ?? 0, lines[1] ?? 0, lines[2] ?? 0];
  const out: number[] = [];
  let run = 0;
  for (let i = 0; i < lines.length; i += 6) {
    const p = [0, 1, 2].map((c) => lines[i + c]! - origin[c]!);
    const d = [0, 1, 2].map((c) => lines[i + 3 + c]! - lines[i + c]!);
    const len = Math.hypot(...d);
    if (!(len > 0)) continue;
    if (!i || [0, 1, 2].some((c) => lines[i + c] !== lines[i - 3 + c])) run = 0;
    const long = len > 3 * step;
    const one = long ? len / (2 * Math.round(len / step / 2) + 1) : step;
    const from = long ? 0 : run;
    for (let n = Math.floor(from / one); n * one < from + len - 1e-9 * one; n++) {
      if (n % 2) continue;
      for (const t of [Math.max(0, n * one - from) / len, Math.min(len, (n + 1) * one - from) / len]) for (let c = 0; c < 3; c++) out.push(p[c]! + d[c]! * t);
    }
    run = long ? 0 : from + len;
  }
  return { positions: Float32Array.from(out), origin };
}

export interface VersusHost {
  show(open?: boolean): void;
  doc(): SkpDoc | null;
  select(sel: Selection | null): void;
  overlay(): Overlay | null;
  notify(kind: 'info' | 'error', title: Mixed, text: Mixed): void;
  track(format: 'csv'): void;
  /** 594차: 부품 번호를 적은 종이를 인쇄했다 */
  out?(): void;
  /** 594차: 앞 판에서 뽑은 번호를 그 줄들에 적는다 */
  older?(v: PlateVersus): Promise<void>;
  /** 594차: 앞 판의 번호를 지금 목록에서 이어 간다 */
  adopt?(v: PlateVersus): void;
  /** 597차: 지금 목록에서 철물이라 뺀 부품들과, 철물 목록에서 고른 것. 가릴 수 없으면 null */
  less?(): { out: number[]; picks: GoodsPicks } | null;
}

export class VersusView {
  private list: PlateList | null = null;
  private result: PlateVersus | null = null;
  /** 583차: result에 「그 변 모두」로 정한 것을 입힌 것(정한 것이 없으면 v와 list는 받은 것 그대로) */
  private worn: ReturnType<EdgeView['compared']> | null = null;
  private failed: Mixed | null = null;
  private maker: MeshMaker | null = null;
  /** 597차: 견주던 앞 판. 뺄 것이 바뀌면 다시 견준다 */
  private asked: Parameters<VersusView['start']> | null = null;
  /** 앞 판의 파일 이름 */
  private name = '';
  private said: Mixed | null = null;
  private body: HTMLElement | null = null;
  private readonly shown = new Map<VersusItem['what'], number>();
  /** 580차: 자리가 달라진 구멍·홈의 치수선 */
  private readonly shifts = new ShiftMarks(() => this.host.overlay());
  /** 지금 줄(-1 = 없음) */
  at = -1;

  constructor(
    private readonly host: VersusHost,
    private readonly d: SkpDoc,
    /** 574차: 이 목록의 부품에서 엣지로 고른 재질. 575차: 테이프의 두께를 넣었나. 583차: 「그 변 모두」로 정한 것을 입힌 것 */
    private readonly edges: Pick<EdgeView, 'edging' | 'cutting' | 'compared'>,
    private readonly recut?: Pick<RecutView, 'set' | 'swap' | 'render'>,
  ) {}

  /** 지금 판의 목록이 바뀌었다(null이면 놓는다). 앞의 것과 견준 것은 놓는다 */
  set(list: PlateList | null): void {
    this.halt();
    this.list = list;
    this.close();
  }
  /** 597차: 같은 모형에서 철물이라 뺀 것만 달라졌다: 견주던 것이 있으면 다시 견준다 */
  again(list: PlateList | null): void {
    const { asked } = this;
    this.set(list);
    if (asked) void this.start(...asked);
  }
  private close(): void {
    this.asked = null;
    this.at = -1;
    this.shifts.clear();
    this.result = this.worn = this.failed = this.said = null;
    this.name = '';
    this.recut?.set([], []);
    this.shown.clear();
  }
  /** 583차: 엣지로 고른 것이 바뀌었을 수 있다. 줄의 차례가 바뀌면 지금 줄도 따라간다 */
  sync(): void {
    if (!this.result) return;
    const [was, now] = [this.worn, this.edges.compared(this.result)];
    if (was === now) return;
    this.worn = now;
    if (this.at >= 0) this.at = now.from.indexOf(was ? was.from[this.at]! : this.at);
    if (was) this.recut?.swap(now.v.items);
    else this.recut?.set(now.v.items, this.list!.rows, (this.result.prints?.rows ?? []).map(({ one }, i) => ({ no: noOf(this.result!.rows, i), print: one })));
  }
  private halt(): void {
    const m = this.maker;
    this.maker = null;
    m?.release();
  }

  /** 고른 앞 판과 견준다. scope: 지금 목록을 찾은 범위(null이면 고른 것만 찾은 것) */
  async start(file: File, scope: MeshScope | null, guess: boolean): Promise<void> {
    const { d, host } = this;
    this.halt();
    const lit = this.at >= 0;
    this.close();
    if (lit) host.select(null);
    this.name = file.name;
    this.asked = [file, scope, guess];
    if (!scope) {
      this.failed = ['고른 것만 찾은 목록은 견주지 않습니다. 「화면에 보이는 것만」으로 바꾼 뒤 다시 고르세요.'];
      return host.show(true);
    }
    const maker = (this.maker = new MeshMaker());
    const less = host.less?.() ?? null;
    host.show(true);
    let [result, failed]: [PlateVersus | null, Mixed | null] = [null, null];
    try {
      const { versus } = await maker.make(
        new File([d.source!], d.name),
        { format: 'dxf' },
        (f) => {
          const bar = this.body?.querySelector<HTMLProgressElement>('.ver-bar');
          if (bar && this.maker === maker) bar.value = f;
        },
        { ...scope, plates: { label: '', guess, ...(less ? { out: less.out } : {}), was: { name: baseName(file.name), file, ...(anyKept() ? { print: true } : {}), ...(less ? { picks: less.picks } : {}) } } },
      );
      if (!versus) failed = ['모형이 커서 구성 나무가 없어 부품을 나눌 수 없습니다.'];
      else if ('refused' in versus) failed = joinMixed([versus.refused.title, versus.refused.text], '\n');
      else result = versus;
    } catch (e) {
      failed = e instanceof MeshRefused ? e.failure.text : errorParts(e);
    }
    if (result?.print) await host.older?.(result);
    if (this.maker !== maker) return;
    this.halt();
    [this.result, this.failed] = [result, failed];
    this.sync();
    const open = !!this.body?.isConnected && host.doc()?.panelTab === 'plates';
    host.show();
    if (!open) host.notify(failed ? 'error' : 'info', ['앞 판과 견준 부품'], failed ?? this.summary());
  }

  private summary(): Mixed {
    const { v } = this.worn!;
    const { items } = v;
    if (!items.length) return ['두 판에 판으로 볼 수 있는 부품이 없습니다.'];
    return items.every((x) => x.what === 'same') ? [`다른 부품이 없습니다. ${fmtCount(items.length)}종 모두 그대로입니다.`] : joinMixed(versusSums(v));
  }

  /** 그 줄의 지금 부품들 */
  parts(k: number): { nodes: number[]; bits?: PlateBit[] } {
    const nodes: number[] = [];
    const bits: PlateBit[] = [];
    for (const p of this.worn!.v.items[k]!.now) {
      const r = p.nodes || p.bits ? p : this.list!.rows[p.row]!;
      for (const n of r.nodes ?? []) nodes.push(n);
      for (const b of r.bits ?? []) bits.push(b);
    }
    return bits.length ? { nodes, bits } : { nodes };
  }
  show(k: number): void {
    this.at = k;
    this.mark();
    const { ends, now } = this.worn!.v.items[k]!;
    const { per, name } = plainUnit(this.d.units);
    this.shifts.draw(ends?.moved ?? [], !!(now[0] && this.list!.rows[now[0].row]!.bar), (mm) => fmtNum(mm / per, digitsOf(per)), name);
  }
  clear(): void {
    if (this.at < 0) return;
    this.at = -1;
    this.shifts.clear();
    this.mark();
  }
  /** 고른 것을 칠한 뒤: 지금 줄의 앞 판 부품을 점선으로(app.ts paintSelection이 앞의 것을 걷어 둔다). 그렸으면 true */
  draw(v: Viewer3d): boolean {
    const x = this.at < 0 ? null : this.worn!.v.items[this.at]!;
    if (!x?.lines?.length) return false;
    // 토막은 부품의 긴 쪽에 여덟 개쯤(더 촘촘하면 작은 부품이 전화 화면에서 실선처럼 보인다)
    const long = x.was.reduce((n, p) => Math.max(n, this.result!.rows[p.row]!.size[0]), 1) / mmPerSceneUnit(this.d.scene.units);
    const { positions, origin } = dashed(x.lines, long / 16);
    v.setHighlightSegments(positions, { color: OLD, width: 3, hidden: 0.5, origin });
    return true;
  }
  private mark(): void {
    for (const b of this.body?.querySelectorAll<HTMLElement>('.ver-row') ?? [])
      if (Number(b.dataset.item) === this.at) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
  }

  /** go: 줄을 눌렀다(강조는 platesview.ts가) */
  render(body: HTMLElement, go: (k: number) => void): void {
    this.body = body;
    this.sync();
    const { failed, worn } = this;
    const [v, list] = [worn?.v ?? null, worn?.list];
    const busy = !!this.maker;
    if (!busy && !failed && !v) return;
    const btn = (label: string, name: string, run: () => void): HTMLElement => {
      const b = h('button', { class: `mini-btn ${name}` }, label);
      b.addEventListener('click', run);
      return b;
    };
    const done = busy ? null : v;
    const carry = !!done && !!this.host.adopt && !!this.result!.prints && shifted(done, list!);
    const equal = done?.items.every((x) => x.what === 'same');
    const status =
      busy ? h('p', { class: 'cmp-status', role: 'status' }, '앞 판의 부품과 견주는 중…')
      : done && !equal ? h('div', { role: 'status', 'data-i18n-skip': '' }, h('ul', { class: 'ver-sum' }, ...versusSums(done).map((m) => h('li', {}, ...mixNodes(m)))))
      : h('p', { class: 'cmp-status', role: failed ? 'alert' : 'status', 'data-i18n-skip': '' }, ...mixNodes(failed ?? this.summary()));
    body.append(
      section(
        '앞 판과 견준 부품',
        h('p', { class: 'ver-file', 'data-i18n-skip': '' }, ...mixNodes(mix`앞 판: ${F(this.name)}`)),
        status,
        busy ? h('progress', { class: 'ver-bar', max: 1, 'aria-label': '앞 판의 부품과 견주는 중…', style: 'width:100%' }) : null,
        ...(done ? versusNotes(done) : []).map((m) => h('p', { class: 'hint', 'data-i18n-skip': '' }, ...mixNodes(m))),
        carry ? hint('앞 판에서 이름표를 이미 붙였으면 「앞 판의 번호 이어 쓰기」를 누르세요. 그대로인 부품은 앞 판의 번호를 쓰고, 달라졌거나 새로 생긴 부품은 새 번호를 받습니다.') : null,
        done?.rows.some((r) => r.no === 0) ? hint('「–」는 번호를 뽑은 적이 없는 앞 판의 부품입니다.') : null,
        done && worn!.any ? hint('「그 변 모두」로 정한 엣지는 앞 판의 같은 변에서도 변 모두에 있는 것으로 보고 견줍니다. 앞 판의 그 변에 그 엣지가 없으면 달라진 것으로 적습니다.') : null,
        done && this.edges.cutting ? hint('여기의 크기와 구멍·홈의 자리는 마감 크기의 것입니다. 크기가 그대로여도 엣지를 붙인 변이 달라졌으면 재단 크기가 달라져 다시 잘라야 할 수 있습니다.') : null,
        h(
          'div',
          { class: 'file-acts' },
          done?.items.length ? btn('견준 표 CSV 받기', 'ver-csv', () => this.saveCsv()) : null,
          done?.items.length ? btn('견준 표 인쇄', 'ver-print', () => {
            printPages(versusSheet(done, list!, this.d.units, [this.name, this.d.name], this.edges.edging(done.rows)));
            this.host.out?.();
          }) : null,
          carry ? btn('앞 판의 번호 이어 쓰기', 'ver-carry', () => this.host.adopt!(this.result!)) : null,
          btn(busy ? '견주기 취소' : '견준 것 닫기', 'ver-off', () => this.off()),
        ),
        h('div', { class: 'ver-said', role: 'status', 'data-i18n-skip': '' }),
      ),
    );
    if (!done) return;
    this.recut?.render(body);
    let from = 0;
    for (const [what, title] of GROUPS) {
      const at = from;
      const n = done.items.filter((x) => x.what === what).length;
      from += n;
      if (n) body.append(groupSection(title, this.rows(done, what, at, n, go)));
    }
    if (done.items.length)
      body.append(
        section(
          '부품을 견주는 방법',
          hint('번호는 앞 판의 목록에서의 번호 → 지금 목록에서의 번호입니다. 줄을 누르면 3D 보기에서 지금 부품을 강조하고, 달라지거나 없어진 앞 판의 부품을 주황 점선으로 겹쳐 그립니다.'),
          hint('0.1 mm보다 작은 차이는 같은 것으로 봅니다. 자리만 옮겼거나 이름만 바꾼 부품은 그대로인 것으로 셉니다. 재질은 이름으로 견줍니다.'),
          hint('바뀐 부품은 이름과 놓인 자리, 모양으로 짝을 짓습니다. 하나로 정해지지 않으면 짝을 짓지 않고 따로 적습니다.'),
          hint('구멍과 홈의 자리는 지금 목록의 DXF에서 본 왼쪽 끝과 아래 끝에서 가운데까지의 거리입니다.'),
          hint('크기가 바뀐 부품에서는 구멍과 홈마다 바뀐 변의 어느 끝에서 잰 거리가 그대로인지 봅니다. 가까운 끝에서의 거리가 달라진 것을 먼저 적고, 줄을 누르면 3D 보기에 그 거리를 치수선으로 긋습니다. 「살필 것」은 틀렸다는 뜻이 아닙니다.'),
          hint('앞 판에서는 파일을 열었을 때 보이는 부품만 찾습니다. 한쪽에서만 숨긴 부품은 없어지거나 새로 생긴 것으로 나옵니다.'),
        ),
      );
    this.mark();
    this.say();
  }

  /** 갈래 하나의 줄들. at: 첫 줄의 차례 */
  private rows(v: PlateVersus, what: VersusItem['what'], at: number, n: number, go: (k: number) => void): HTMLElement {
    const ul = h('ul', {});
    const edging = this.edges.edging(v.rows);
    const { list } = this.worn!;
    const add = (i: number): HTMLElement => {
      const k = at + i;
      const s = versusSay(v, list, v.items[k]!, this.d.units, { edging });
      const rest = s.works.length - WORKS;
      const b = h(
        'button',
        { class: `cmp-row ver-row${s.look ? ' ver-look' : ''}`, 'data-item': k },
        s.no ? h('span', { class: 'cmp-what', 'data-i18n-skip': '' }, s.no) : null,
        h('span', { class: 'cmp-name', 'data-i18n-skip': '' }, ...mixNodes(s.name)),
        s.look ? h('span', { class: 'join-look' }, '살필 것') : null,
        h('span', { class: 'count' }, `${s.count}개`),
        h('small', { 'data-i18n-skip': '' }, ...mixNodes(joinMixed([...(s.size ? [s.size] : []), ...s.diffs, ...s.works.slice(0, WORKS), ...(rest > 0 ? [[`다른 구멍·홈 ${fmtCount(rest)}가지 더`]] : []), ...s.notes]))),
      );
      b.addEventListener('click', () => go(k));
      ul.append(h('li', {}, b));
      return b;
    };
    const m = Math.min(this.shown.get(what) ?? ROWS, n);
    for (let i = 0; i < m; i++) add(i);
    const more = moreBtn(n, m, ROWS, (from, to) => {
      this.shown.set(what, to);
      const first = add(from);
      for (let i = from + 1; i < to; i++) add(i);
      this.mark();
      return first;
    });
    return h('div', { class: 'cmp-list' }, ul, more);
  }

  private off(): void {
    this.halt();
    const lit = this.at >= 0;
    this.close();
    if (lit) this.host.select(null);
    this.host.show();
    // 575차: 넘겨받은 자리는 이 묶음만의 것이라 단추는 그 밖에 있다
    this.body?.parentElement?.querySelector<HTMLElement>('.plate-versus')?.focus({ preventScroll: true });
  }

  private say(): void {
    this.body?.querySelector('.ver-said')?.replaceChildren(...(this.said ? [h('p', { class: 'hint' }, ...mixNodes(this.said))] : []));
  }
  private saveCsv(): void {
    const name = nameOf(this.d.name, '-changes.csv');
    save(versusCsv(this.worn!.v, this.worn!.list, this.d.units, document.documentElement.lang, this.edges.edging(this.result!.rows)), name);
    this.said = [F(name)];
    this.say();
    this.host.track('csv');
  }
}
