/**
 * 588차: 「판 부품」 탭의 「가공 도면 인쇄」 — 부품마다 한 쪽에 윤곽과 구멍 · 홈을 축척에 맞춰 그리고 자리 · 지름 · 깊이 · 엣지 · 재질 · 개수를 적어 인쇄한다(브라우저의 인쇄 창에서 PDF로도 저장한다. 글꼴을 넣지 않는다).
 * 작업대에서는 CAD 없이 종이를 본다. 전에는 부품의 도면이 DXF로만 나왔다. 자리를 재고 그리는 것은 drawlay.ts다. 파일을 다시 읽지 않는다.
 *
 * - 치수는 마감 크기(모형 그대로)로 적는다. 테이프의 두께를 넣었으면 재단 크기로 적게 고를 수 있고, 어느 크기인지 쪽마다 적는다. 재단 크기를 셈하지 못한 부품은 까닭과 함께 마감 크기로 그린다
 * - 크기를 읽지 못한 구멍과 홈, 그림에 자리가 없어 적지 못한 이름은 그 부품의 쪽에 그렇다고 적는다. 빠진 것이 있는데 다 적은 것처럼 보이지 않게 한다
 * - 표가 길면 다음 쪽으로 이어지고, 이어진 쪽의 머리에도 번호와 이름, 크기가 나온다(표의 머리 줄)
 * - 591차: 각재는 가공이 있는 면마다 그린다(barlay.ts). 전에는 앞쪽 면 하나만 그리고 나머지 면의 구멍과 홈은 글로만 적었다
 * - 601차: 작업장 화면(shopview.ts)도 부품 하나의 도면을 이것으로 그린다. 화면의 폭에 맞추고 축척은 적지 않는다
 * - 번호와 이름, 개수는 목록 · DXF · CSV · 이름표와 같다. 앞 판과 견줘 고른 부품만 쓰는 중이면(recut.ts) 그 부품과 그 개수다
 * - 611차: 모은 현장(poolview.ts)의 도면도 여기에서 한 번에 인쇄한다(DrawSite). 쪽을 그리는 함수가 같고, 번호는 「가-12」나 「가-3~5」, 현장 하나는 「가」로 친다
 */
import { barFaces, type FaceDrawing } from './barlay';
import { h } from './dom';
import type { SkpDoc } from './doc';
import { along, type Drawing, drawingOf, fitScale, type Seat, stretch, type View, viewSvg } from './drawlay';
import type { EdgeView } from './edgeview';
import { printPages } from './exporter';
import { fileText as F, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum } from './format';
import { mixNodes, mixText } from './i18n';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { noOf, noText, noTextOf, SITE, siteLetter, twinNo } from './partno';
import { barTexts, CAVITY, lostNote, names, put, rimsShown, rimTexts, sideNote, slopeNote, tieNote, tiltNote, untold } from './platetext';
import { MARGIN, PAPERS, scaleName } from './printscale';
import type { PlateList, PlateLoop, PlateRow } from './protocol';
import type { RecutView } from './recut';
import { plainUnit, usesDecimalComma } from './units';

/** 고른 것: 이 창에서만 남는다. 593차: 종이는 이 브라우저에 기억한다(paperstore.ts) */
interface Typed {
  paper: string;
  sawn: boolean;
  /** 가공이 있는 부품만 */
  worked: boolean;
  /** 부품 번호 */
  rows: string;
}
/** 부품의 줄과 만들 개수 */
export interface Chosen {
  row: number;
  count: number;
}
const typed = new Map<string, Typed>();
/** 처음으로(시험) */
export const resetDrawings = (): void => typed.clear();
/** 611차: 모은 현장의 도면. 줄마다 그 파일의 단위와 자리가 달라 쪽은 모은 쪽이 짓는다 */
export interface DrawSite {
  page(x: Chosen, paper: string, sawn: boolean): HTMLElement;
  /** 쪽의 머리에 적을 현장과 가구 */
  whose(row: number): Mixed;
  works(row: number): boolean;
  /** 그릴 자리를 담지 않은 줄(앞에 모은 현장)인가와, 그런 현장들의 이름 */
  bare(row: number): boolean;
  bares(): Mixed | null;
}

/** 부품 번호의 글 → 줄들(0부터, 차례대로 한 번씩). 비었으면 모두, 읽을 수 없거나 없는 번호면 null. nos(594차): 줄마다의 번호(없으면 차례 + 1). 「3~8」 사이에 없는 번호가 있는 것은 괜찮다 */
export function readRows(s: string, count: number, nos: readonly number[] = Array.from({ length: count }, (_, i) => i + 1)): number[] | null {
  const all = s.normalize('NFKC').toUpperCase().split(/[,;\s]+/).filter(Boolean).join(',').replace(/,?([~\-–]),?/g, '$1');
  if (!all) return Array.from({ length: count }, (_, i) => i);
  const at = new Map(nos.map((no, row) => [no, row]));
  const most = nos.reduce((m, v) => Math.max(m, v), 0);
  // 611차: 모은 목록이면 현장의 글자까지. 글자 없이 친 수는 현장이 하나일 때만
  const sites = [...new Set(nos.map((v) => Math.floor(v / SITE)))];
  const letters = new Map(sites.flatMap((k) => (k ? [[siteLetter(k), k * SITE] as const] : [])));
  const out = new Set<number>();
  for (const x of all.split(',')) {
    const sited = letters.size ? /^([가-힣A-Z]+)(?:[-–]?(\d{1,6})(?:[~\-–](?:\1[-–]?)?(\d{1,6}))?)?$/.exec(x) : null;
    const base = sited ? letters.get(sited[1]!) : letters.size ? (sites.length === 1 ? sites[0]! * SITE : undefined) : 0;
    if (base === undefined) return null;
    if (sited && !sited[2]) {
      nos.forEach((v, row) => { if (Math.floor(v / SITE) * SITE === base) out.add(row); });
      continue;
    }
    const m = sited ? [x, sited[2], sited[3]] : /^(\d{1,7})(?:[~\-–](\d{1,7}))?$/.exec(x);
    const [from, to] = m ? [base + Number(m[1]), base + Number(m[2] ?? m[1])] : [0, 0];
    if (from < 1 || to < from || to > most || (from === to && !at.has(from))) return null;
    for (let k = from; k <= to; k++) if (at.has(k)) out.add(at.get(k)!);
  }
  return out.size ? [...out].sort((a, b) => a - b) : null;
}
/** 591차: 각재의 면마다 무엇을 어디에서 잰 것인지. 네 면은 왼쪽 끝을 왼쪽에 두고 굴려 본 것이다 */
const BAR_FACES: Readonly<Record<FaceDrawing['face'], readonly [seen: string, from: string]>> = {
  4: ['앞쪽 면에서 본 모양', 'X는 왼쪽 끝에서, Y는 아래쪽 면에서 잰 거리입니다.'],
  2: ['위쪽 면에서 본 모양', 'X는 왼쪽 끝에서, Y는 앞쪽 면에서 잰 거리입니다. 앞쪽 면은 도면의 아래에 있습니다.'],
  5: ['뒤쪽 면에서 본 모양', 'X는 왼쪽 끝에서, Y는 아래쪽 면에서 잰 거리입니다. 아래쪽 면은 도면의 위에 있습니다.'],
  3: ['아래쪽 면에서 본 모양', 'X는 왼쪽 끝에서, Y는 앞쪽 면에서 잰 거리입니다. 앞쪽 면은 도면의 위에 있습니다.'],
  0: ['왼쪽 끝면에서 본 모양', 'X는 앞쪽 면에서, Y는 아래쪽 면에서 잰 거리입니다. 앞쪽 면은 도면의 오른쪽에 있습니다.'],
  1: ['오른쪽 끝면에서 본 모양', 'X는 앞쪽 면에서, Y는 아래쪽 면에서 잰 거리입니다. 앞쪽 면은 도면의 왼쪽에 있습니다.'],
};
/** 가공이 있는 부품인가: 읽지 못한 것이 있거나 윤곽이 네모가 아닌 것도 */
const worked = (r: PlateRow, loops: readonly PlateLoop[]): boolean =>
  !!(r.mills || r.carves || r.bores || r.slots || r.works || r.side || r.slope || r.tilt || r.cavity) || (loops.find((l) => l.layer === 'OUTLINE')?.segs.length ?? 0) !== 4;

/** 617차: 도면의 어느 변을 몇 도 눕혀 켜나 */
const RIPS = [
  (deg: string): string => `왼쪽 변을 뒷면이 좁게 ${deg}° 눕혀 켬`,
  (deg: string): string => `오른쪽 변을 뒷면이 좁게 ${deg}° 눕혀 켬`,
  (deg: string): string => `위쪽 변을 뒷면이 좁게 ${deg}° 눕혀 켬`,
  (deg: string): string => `아래쪽 변을 뒷면이 좁게 ${deg}° 눕혀 켬`,
] as const;
/** 617차: 눕혀 켤 변 하나(0 왼쪽 · 1 오른쪽 · 2 위쪽 · 3 아래쪽)와 각(도) */
export type Rip = [side: 0 | 1 | 2 | 3, deg: number];

export type DrawEdges = Pick<EdgeView, 'cut' | 'drawing' | 'chosen' | 'layers' | 'cutting'>;
/** 부품 하나의 쪽. 표 하나로 두어 다음 쪽에도 머리(번호 · 이름 · 크기)가 나온다 */
export function drawingPage(o: { list: PlateList; shapes: readonly (readonly PlateLoop[])[]; /** 610차: 모은 현장의 부품은 이만큼만 짓는다(poolview.ts) */ edges: DrawEdges; row: number; count: number; units: SkpDoc['units']; paper: string; sawn: boolean; /** 601차: 화면에 그릴 폭과 높이(mm) */ room?: readonly [w: number, h: number]; /** 613차: 철물 구멍의 묶음들(setsview.ts) */ sets?: readonly Mixed[]; /** 617차 */ rips?: readonly Rip[] }): HTMLElement {
  const { list, shapes, edges, row, count } = o;
  const r = list.rows[row]!;
  const { per, name: unit } = plainUnit(o.units);
  // 목록보다 한 자리 더(CSV와 같다): 자리와 간격을 이어 더해도 어긋나지 않게
  const n = (mm: number): string => fmtNum(mm / per, 2 + Math.ceil(Math.log10(per)));
  const cut = edges.cut(row);
  const lost = cut && 'why' in cut ? cut.why : null;
  const sized = cut && !('why' in cut) ? cut : null;
  const now = o.sawn ? sized : null;
  const area = (s: readonly number[]): string => `${s.map(n).join(' × ')} ${unit}`;
  const [L, W] = now ? now.size : r.size;
  const size: [number, number, number] = [L, W, r.size[2]];
  const drawn = edges.drawing(row, !!now);
  const own = <X extends object>(l: readonly (X | 'gone' | 'edge')[] | undefined): X[] => (l ?? []).flatMap((x) => (typeof x === 'object' ? [x] : []));
  const sides = now?.sides;
  const missed = (kind: 'gone' | 'edge'): number => [...(sides?.bores ?? []), ...(sides?.slots ?? [])].filter((x) => x === kind).length;
  const file = list.unit === 'in' ? 25.4 : 1;
  const ask: Parameters<typeof barFaces>[0] = { size, unit, per, n, file, loops: drawn.loops, layers: (shapes[row] ?? []).map((l) => l.layer), edges: drawn.edges, from: [drawn.from[0] * file, drawn.from[1] * file] };
  const bar = r.bar ? barFaces(ask, r.works ?? []) : null;
  const d: Drawing = bar ? bar.faces[0]!.drawing : drawingOf({ ...ask, mills: now?.mills ?? r.mills ?? [], carves: sides?.carves ?? r.carves ?? [], seats: r.seats ?? [], bores: own(sides?.bores ?? r.bores), slots: own(sides?.slots ?? r.slots) });

  const p = (m: Mixed, cls = ''): HTMLElement => h('p', cls ? { class: cls } : {}, ...mixNodes(m));
  const tr = (cls: string, ...kids: (HTMLElement | null)[]): HTMLElement => h('tr', cls ? { class: cls } : {}, h('td', {}, ...kids));
  const seated = ({ at, box, ends, run, odd, lost: none }: Seat): Mixed => {
    if (none) return ['자리를 재지 못함: DXF에서 확인하세요'];
    if (at) return [`X ${n(at[0])} · Y ${n(at[1])}`];
    if (run) {
      const k = run.axis;
      const line = F(stretch(run.from[k], run.to[k], run.n, n, per));
      return k ? mix`X ${n(run.from[0])} · Y ${line}` : mix`X ${line} · Y ${n(run.from[1])}`;
    }
    if (ends) return mix`중심선 (${n(ends[0][0])}; ${n(ends[0][1])}) → (${n(ends[1][0])}; ${n(ends[1][1])})`;
    const said = mix`X ${n(box![0][0])}에서 ${n(box![1][0])}까지 · Y ${n(box![0][1])}에서 ${n(box![1][1])}까지`;
    return odd ? mix`${put(said)}(두른 네모)` : said;
  };
  const seatList = (l: readonly { name: string; seat: Seat }[]): HTMLElement =>
    h('ul', { class: 'draw-seats' }, ...l.map(({ name, seat }) => h('li', {}, ...(l.length > 1 ? [h('b', {}, name), ' '] : []), ...mixNodes(seated(seat)))));

  // ── 머리와 적을 것 ──
  const chosen = edges.chosen;
  const rims = rimTexts(r, chosen, n, unit);
  const tags = new Map(edges.layers());
  // 엣지가 둘이면 어느 변이 어느 것인지 DXF의 도면층과 같은 이름으로
  const shown = d.edges.length ? rimsShown(r, chosen).map((x) => tags.get(x.mat)) : [];
  const warn: Mixed[] = [];
  const rest = untold(r);
  if (r.side) warn.push([sideNote(r)]);
  if (r.tilt) warn.push([tiltNote(r)]);
  if (r.slope) warn.push([slopeNote(r)]);
  if (r.cavity) warn.push([CAVITY]);
  if (!r.bar && rest.holes > 0) warn.push([`크기를 읽지 못한 관통 구멍 ${fmtCount(rest.holes)}개`]);
  if (!r.bar && rest.depths.length) warn.push([`크기를 읽지 못한 홈의 깊이 ${rest.depths.map(n).join(', ')} ${unit}`]);
  if (missed('gone')) warn.push([`테이프에만 있어 재단한 판에는 없는 것 ${fmtCount(missed('gone'))}개`]);
  if (missed('edge')) warn.push([`재단한 판의 끝에 걸려 자리를 적지 않은 것 ${fmtCount(missed('edge'))}개`]);
  if (o.sawn && lost) warn.push(lostNote(r, lost));

  const [pw, ph] = PAPERS[o.paper]!;
  const [w, tall] = o.room ?? [pw - 2 * MARGIN, ph - 2 * MARGIN];
  // 두 쪽을 그리면 저마다 낮게: 표까지 한 쪽에 들도록
  const scale = fitScale([L, W], w, d.views.length > 1 ? 0.32 * tall : 0.48 * tall);
  // 각재: 네 면은 같은 축척으로, 두 끝면은 작으므로 저마다의 축척으로
  const long = fitScale([L, Math.max(W, size[2])], w, 0.3 * tall);
  const end = fitScale([size[2], W], w, 0.24 * tall);
  const seen: { d: Drawing; v: View; scale: number; said: string; from?: string }[] = bar
    ? bar.faces.map(({ face, drawing }) => ({ d: drawing, v: drawing.views[0]!, scale: face < 2 ? end : long, said: BAR_FACES[face][0], from: BAR_FACES[face][1] }))
    : d.views.map((v) => ({ d, v, scale, said: v.back ? '뒷면에서 본 모양(좌우로 뒤집음)' : '앞면에서 본 모양' }));
  const comma = usesDecimalComma(document.documentElement.lang);
  const views = seen.flatMap(({ d, v, scale, said, from }) => {
    const { svg, lost: hid } = viewSvg(d, v, scale, n);
    const pic = h('div', { html: svg });
    return [
      tr('draw-fig', p(o.room ? [put([said])] : joinMixed([[put([said])], mix`축척 ${scaleName(scale, comma)}`]), 'draw-cap'), from && v.works.length ? p([from]) : null, pic, hid ? p([`도면에 자리가 없어 이름을 적지 못한 것 ${fmtCount(hid)}개: 표의 자리로 찾으세요`]) : null),
      ...v.works.map((x) => tr('', h('p', {}, h('b', {}, x.name), ' ', ...mixNodes(x.said)), seatList(x.seats))),
      ...(v.back ? [] : d.sides.map((x) => tr('', h('p', {}, h('b', {}, x.name), ' ', ...mixNodes(x.said))))),
    ];
  });
  const bars = bar ? barTexts(bar.rest, n, unit, along(n, per)).map((m) => tr('', p(m))) : [];
  const { corners } = d;
  const outline = !corners ? []
    : 'd' in corners ? [tr('', p(mix`둥근 윤곽: 지름 ${n(corners.d)} ${unit}`))]
    : 'many' in corners ? [tr('', p([`윤곽의 꼭짓점이 ${fmtCount(corners.many)}개라 자리를 적지 않았습니다. 윤곽은 DXF로 옮기세요.`]))]
    : [tr('', p(['윤곽의 꼭짓점: 왼쪽 아래에서 시작해 반시계로']), h('ul', { class: 'draw-seats' }, ...corners.at.map(({ p: q, r: round, in: hollow }, i) => h('li', {}, h('b', {}, String(i + 1)), ' ', `X ${n(q[0])} · Y ${n(q[1])}`, ...(round ? mixNodes([' ', put(hollow ? mix`(다음까지 안으로 파인 호, 반지름 ${n(round)})` : mix`(다음까지 호, 반지름 ${n(round)})`)]) : [])))))];
  const some = (f: (s: Seat) => boolean): boolean => seen.some(({ v }) => v.works.some((x) => x.seats.some((s) => f(s.seat))));
  const how: Mixed[] = [
    ...(bar && some(() => true) ? [['둥근 것은 가운데, 네모와 홈과 장부는 두 끝의 자리입니다.']] : []),
    ...(!bar && (d.views.some((v) => v.works.length) || outline.length) ? [['X는 도면의 왼쪽 끝에서, Y는 아래 끝에서 잰 거리입니다. 둥근 것은 가운데, 네모와 홈은 두 끝의 자리입니다.']] : []),
    ...(some((s) => !!s.ends) ? [['비스듬히 놓인 것은 중심선의 두 끝을 (X; Y)로 적었습니다.']] : []),
    ...(!r.bar && r.carves?.some((x) => x.shape?.met) ? [['다른 홈과 만난 V홈의 끝은 두 중심선이 만나는 점입니다.']] : []),
    ...(!r.bar && r.mills?.some((x) => x.runs) ? [['서로 이어진 홈의 자리는 파낸 데의 두 끝이라, 다른 홈에서 멈춘 끝은 적힌 길이보다 그 홈의 폭의 반만큼 깁니다.']] : []),
    ...(some((s) => !!s.odd) ? [['네모나지 않은 것은 두른 네모의 자리입니다. 모양은 DXF로 옮기세요.']] : []),
    ...(d.sides.length ? [['옆면의 것은 앞면 도면에 점선으로 그렸고, 변과 끝은 그 도면에서 본 쪽입니다.']] : []),
    ...(bar && r.works ? [['자리는 부재의 가장 바깥에서 잰 것이고, 면과 끝의 이름은 앞쪽 면에서 본 도면의 쪽입니다. 점선은 다른 면의 것입니다.']] : []),
    ...(bar && bar.faces.length > 1 ? [['네 면의 도면은 왼쪽 끝을 왼쪽에 둔 채 굴려 본 것이고, 두 끝면은 밖에서 본 것입니다.']] : []),
    ['도면에서 재지 말고 적힌 값을 쓰세요.'],
  ];
  const basis = !edges.cutting || r.bar ? null : now ? '이 쪽의 자리와 크기는 재단 크기(테이프를 붙이기 전)에서 잰 것입니다.' : '이 쪽의 자리와 크기는 마감 크기(테이프를 붙인 뒤)에서 잰 것입니다.';
  const told = [
    ...(basis ? [p([basis], 'draw-basis')] : []),
    ...(r.mats.length ? [p(mix`재질 ${joinMixed(r.mats.map((x) => [nameText(x)]), ', ')}`)] : []),
    ...rims.map((m, i) => p(shown[i] ? [`${shown[i]} · `, ...m] : m)),
    ...(r.rims?.some((x) => chosen.has(x.mat)) ? [p(['굵은 선은 엣지를 붙이는 변입니다.'])] : []),
    ...(r.twin === undefined ? [] : [p([`${noText(twinNo(r))}번과 거울 모양`])]),
    ...(tieNote(r) ? [p([tieNote(r)!])] : []),
    ...(o.rips ?? []).map(([side, deg]) => p([RIPS[side](fmtNum(deg, 1))], 'draw-rip')),
    ...(o.sets?.length ? [p(['철물 구멍의 묶음(자리는 앞면에서 본 것)'], 'draw-sets'), h('ul', { class: 'draw-seats' }, ...o.sets.map((m) => h('li', {}, ...mixNodes(m))))] : []),
  ];
  return h(
    'table',
    { class: 'draw-part' },
    h('thead', {}, h('tr', {}, h('td', {},
      h('p', { class: 'draw-name' }, h('b', {}, noTextOf(list.rows, row)), ' ', ...mixNodes(names(r)), ' · ', ...mixNodes([count < r.count ? `부품 ${fmtCount(count)}개(모두 ${fmtCount(r.count)}개 가운데)` : `부품 ${fmtCount(count)}개`])),
      p(cut ? joinMixed([[`마감 ${area(r.size)}`], ...(sized ? [[`재단 ${area([...sized.size, r.size[2]])}`]] : [])]) : [area(r.size)], 'draw-size'),
    ))),
    h(
      'tbody',
      {},
      ...(told.length ? [tr('', ...told)] : []),
      ...(warn.length ? [tr('draw-warn', p(['이 쪽에 적지 못했거나 따로 볼 것']), h('ul', {}, ...warn.map((m) => h('li', {}, ...mixNodes(m)))))] : []),
      ...views,
      ...bars,
      ...outline,
      tr('draw-how', ...how.map((m) => p(m))),
    ),
  );
}

export class DrawView {
  private readonly unit: 'mm' | 'in';
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];

  constructor(
    private readonly d: SkpDoc,
    private readonly edges: Pick<EdgeView, 'cutting' | 'chosen' | 'seen'> & Partial<DrawEdges>,
    private readonly recut: Pick<RecutView, 'picks' | 'notice'>,
    /** 594차: 부품 번호를 적은 종이를 인쇄했다 */
    private readonly out: () => void = () => {},
    /** 611차: 모은 현장의 것이면 */
    private readonly site: DrawSite | null = null,
    /** 613차: 그 부품에 든 철물 구멍의 묶음들(없으면 빈 목록) */
    private readonly sets: (row: number) => readonly Mixed[] = () => [],
    /** 617차: 눕혀 켤 변들 */
    private readonly rips: (row: number) => readonly Rip[] = () => [],
  ) {
    this.unit = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'in' : 'mm';
  }

  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = []): void {
    this.list = list;
    this.shapes = shapes;
    const v = typed.get(this.key);
    // 모은 것은 표시할 때마다 다시 짓는다: 친 번호는 둔다
    if (v && !this.site) v.rows = '';
  }
  private get key(): string {
    return `${this.unit}${this.site ? ' pool' : ''}`;
  }
  private typed(): Typed {
    let v = typed.get(this.key);
    if (!v) typed.set(this.key, (v = { paper: loadPaper(this.d.units), sawn: false, worked: false, rows: '' }));
    return v;
  }
  /** 막 폈다: 줄을 골라 둔 채면 그 부품만(칸에 보이므로 지우면 모두다) */
  open(row: number): void {
    this.typed().rows = row >= 0 && row < (this.list?.rows.length ?? 0) ? String(noOf(this.list!.rows, row)) : '';
  }
  /** 그릴 부품과 개수, 가공이 없어 뺀 부품의 수. 번호를 읽을 수 없으면 null */
  private parts(): { rows: Chosen[]; plain: number } | null {
    const v = this.typed();
    const { rows } = this.list!;
    const asked = readRows(v.rows, rows.length, rows.map((_, row) => noOf(rows, row)));
    return asked && this.chosen(v.worked, asked);
  }
  /** 앞 판과 견줘 고른 부품만 쓰는 중이면 그것만. 591차: 작업 묶음도 쓴다 */
  chosen(only: boolean, asked: Iterable<number> = this.list!.rows.keys()): { rows: Chosen[]; plain: number } {
    const list = this.list!;
    const picks = this.recut.picks();
    const { site } = this;
    const all = [...asked].flatMap((row) => { const count = picks ? (picks.get(row)?.length ?? 0) : list.rows[row]!.count; return count && !site?.bare(row) ? [{ row, count }] : []; });
    const rows = only ? all.filter(({ row }) => (site ? site.works(row) : worked(list.rows[row]!, this.shapes[row] ?? []))) : all;
    return { rows, plain: all.length - rows.length };
  }
  /** 부품 하나의 쪽 */
  page({ row, count }: Chosen, paper: string, sawn: boolean): HTMLElement {
    if (this.site) return this.site.page({ row, count }, paper, sawn);
    return drawingPage({ list: this.edges.seen(this.list!), shapes: this.shapes, edges: this.edges as DrawEdges, row, count, units: this.d.units, paper, sawn: sawn && this.edges.cutting, sets: this.sets(row), rips: this.rips(row) });
  }
  /** 601차: 가공할 것이 있는 부품인가. 엣지로 고른 재질을 붙이는 것도 */
  works(row: number): boolean {
    const r = this.list!.rows[row]!;
    return worked(r, this.shapes[row] ?? []) || !!r.rims?.some((x) => this.edges.chosen.has(x.mat));
  }
  /** 601차: 작업장 화면에 그릴 부품 하나의 도면. 재단 크기를 셈했으면 자를 때는 그 크기로 */
  screen(row: number, sawn: boolean, room: readonly [w: number, h: number], /** 621차: 다시 만들 한 장이면 1 */ count?: number): HTMLElement {
    const list = this.edges.seen(this.list!);
    return drawingPage({ list, shapes: this.shapes, edges: this.edges as DrawEdges, row, count: count ?? list.rows[row]!.count, units: this.d.units, paper: this.typed().paper, sawn: sawn && this.edges.cutting, room, sets: this.sets(row), rips: this.rips(row) });
  }
  /** 인쇄할 쪽들 */
  private sheet(rows: readonly Chosen[]): HTMLElement {
    const v = this.typed();
    const [w, tall] = PAPERS[v.paper]!;
    const date = new Date().toLocaleDateString(document.documentElement.lang || undefined);
    const pages = rows.map((x) => this.page(x, v.paper, v.sawn));
    // 문서 이름과 날짜는 머리의 오른쪽에(쪽 끝에 두면 그 한 줄 때문에 쪽이 하나 더 나온다)
    pages.forEach((x, i) => x.querySelector('thead td')!.prepend(h('p', { class: 'draw-doc' }, ...mixNodes(this.site?.whose(rows[i]!.row) ?? [F(this.d.name)]), ` · ${date}`)));
    return h(
      'div',
      { class: 'print-sheet print-draws', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' },
      h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`),
      ...pages,
    );
  }

  render(body: HTMLElement): void {
    const { list, edges, site } = this;
    if (!list) return;
    const v = this.typed();
    const form = h('form', { class: 'nest-form draw-form', novalidate: true });
    const error = h('p', { class: 'nest-error', id: site ? 'pool-draw-error' : 'draw-error', role: 'alert', hidden: true }, site ? '모은 현장에 있는 번호를 「가-1, 가-3~5」처럼 넣으세요. 현장 하나를 모두 넣으려면 그 글자만 적습니다.' : '부품 목록에 있는 번호를 「1, 3~5」처럼 넣으세요.');
    const sum = h('p', { class: 'cmp-status draw-sum', role: 'status' });
    const input = h('input', { type: 'text', class: 'nest-input', 'data-draw': 'rows', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go' });
    input.value = v.rows;
    let last = '';
    const update = (): void => {
      const got = this.parts();
      const said = got ? mixText(joinMixed([[`부품 ${fmtCount(got.rows.length)}종을 저마다 새 쪽에`], ...(got.plain ? [[`가공이 없어 뺀 부품 ${fmtCount(got.plain)}종`]] : [])])) : '';
      // 같은 글을 다시 넣으면 화면 읽기가 거듭 읽는다
      if (said !== last) sum.textContent = last = said;
    };
    sum.setAttribute('data-i18n-skip', '');
    input.addEventListener('input', () => {
      v.rows = input.value;
      error.hidden = true;
      ['aria-invalid', 'aria-describedby'].forEach((x) => input.removeAttribute(x));
      update();
    });
    // 고른 값을 적기만 한다(인쇄는 단추로)
    const select = (name: string, options: readonly (readonly [value: string, name: string])[], value: string, set: (s: string) => void): HTMLSelectElement => {
      const pick = h('select', { class: 'nest-input', 'data-draw': name }, ...options.map(([v, s]) => h('option', { value: v }, s)));
      pick.value = value;
      pick.addEventListener('change', () => set(pick.value));
      return pick;
    };
    const field = (name: string, x: HTMLElement): HTMLElement => h('label', { class: 'nest-field' }, h('span', {}, name), x);
    const only = h('input', { type: 'checkbox', 'data-draw': 'worked' });
    only.checked = v.worked;
    only.addEventListener('change', () => {
      v.worked = only.checked;
      update();
    });
    form.append(
      h(
        'div',
        { class: 'nest-fields' },
        field('부품 번호(비우면 모두)', input),
        field('종이', select('paper', Object.entries(PAPERS).map(([value, [, , name]]) => [value, name] as const), v.paper, (s) => savePaper(this.d.units, (v.paper = s)))),
        edges.cutting ? field('재는 기준', select('size', [['finish', '마감 크기'], ['cut', '재단 크기']], v.sawn ? 'cut' : 'finish', (s) => (v.sawn = s === 'cut'))) : null,
      ),
      error,
      h('label', { class: 'prow opt' }, only, h('span', { class: 'name' }, '가공이 있는 부품만')),
      sum,
      h('div', { class: 'file-acts' }, h('button', { class: 'mini-btn draw-go', type: 'submit' }, '인쇄')),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const got = this.parts();
      if (got?.rows.length) {
        printPages(this.sheet(got.rows));
        this.out();
      }
      if (got) return;
      error.hidden = false;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', error.id);
      input.focus();
      input.select();
    });
    update();
    body.append(
      groupSection(
        '가공 도면 인쇄',
        h(
          'div',
          { class: 'nest draws' },
          hint(site ? '모은 현장의 부품마다 한 쪽에 윤곽과 구멍, 홈을 그리고 자리와 크기를 적습니다. 그 파일을 열어 인쇄한 것과 같은 도면이고, 쪽마다 어느 현장의 어느 가구에 드는지 적습니다.' : '부품마다 한 쪽에 윤곽과 구멍, 홈을 그리고 자리와 지름, 깊이, 엣지, 재질, 개수를 적습니다. 인쇄 창에서 PDF로 저장할 수도 있습니다. 번호는 「부품」 목록·DXF·CSV·이름표와 같습니다.'),
          ...(site?.bares() ? [h('p', { class: 'hint', 'data-i18n-skip': '' }, ...mixNodes(mix`구멍과 홈의 자리를 담지 않은 현장은 인쇄하지 않습니다. 그 파일을 다시 더하면 들어갑니다: ${F(mixText(site.bares()!))}`))] : []),
          hint('앞면은 DXF와 같은 쪽에서 본 모양이고, 뒷면에 판 것은 좌우로 뒤집어 본 도면에 따로 그립니다. 크기를 읽지 못한 구멍이나 홈이 있으면 그 쪽에 적습니다.'),
          ...(list.rows.some((r) => r.bar) ? [hint('각재는 구멍이나 홈이 있는 면마다 그 면을 바로 본 모양으로 그립니다.')] : []),
          ...(edges.cutting ? [hint('마감 크기는 테이프를 붙인 뒤, 재단 크기는 붙이기 전의 크기입니다. 어느 크기로 쟀는지 쪽마다 적습니다.')] : []),
          ...this.recut.notice(),
          form,
          hint('축척대로 나오게 하려면 인쇄 창에서 배율을 100%로 두세요.'),
        ),
      ),
    );
  }
}
