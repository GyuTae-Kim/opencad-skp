/**
 * 565차: 「판 부품」 탭의 「원판에 앉히기」 — 찾은 판 부품을 원판에 앉혀 몇 장이 드는지, 장마다 어떻게 놓이는지를 그림으로 보이고 배치한 DXF와 CSV로 저장한다.
 * 셈은 convert/nest.ts(파일을 다시 읽지 않는다), DXF는 convert/nestdxf.ts. 목록·DXF·CSV의 앞 단추는 이 묶음과 상관없이 전과 같다.
 *
 * - 원판 크기·톱날 폭·가장자리 여유의 처음 값은 흔한 크기로 정해 둔 것이다(미터 모형 2440 × 1220 · 4 · 10 mm, 피트·인치 모형 96 × 48 · 1/8 · 1/4 in). 단위를 붙여 칠 수 있다
 * - 566차: 묶음(두께·재질)이 둘 이상이면 「묶음마다 다른 원판」을 펴서 그 묶음의 원판 길이·폭과 돌려도 되는지를(569차: 톱날 폭과 가장자리 여유도) 따로 정한다. 비워 둔 칸은 위의 값을 따른다.
 *   따로 정한 것이 있을 때만 원판 크기를 묶음·원판의 글, CSV의 끝 칸, DXF의 원판 글에 적는다. 배치에 쓴 값은 이 브라우저에 기억한다(neststore.ts)
 * - 567차: 「처음 값으로」는 칸과 이 파일의 묶음에 준 원판을 비우고 앞 배치를 거둔다. 기억한 값은 배치할 때 바뀐다(배치에 쓴 값만 기억하는 규칙 그대로)
 * - 568차: 부품이 둘 이상이면 「부품마다 90° 돌리기」를 펴서 줄마다 따로 정한다(고르지 않은 줄은 묶음이나 위의 것). 고른 것은 기억하지 않는다 — 부품은 이름과 크기로만 알아볼 수 있어,
 *   다른 파일의 같은 이름 부품을 묻지 않고 돌리면 결이 어긋난 채 자르게 된다. 같은 파일에서 다시 찾으면 남는다
 * - 569차: 「남은 토막부터 쓰기」를 펴서 묶음마다 가진 토막의 길이·폭과 장수를 적으면 그 토막부터 앉히고 모자라는 만큼만 새 원판을 쓴다. 토막은 자르고 나면 없어지므로 기억하지 않는다 —
 *   다음에 열었을 때 이미 써 버린 토막에 앉히면 재료가 모자란다. 같은 파일에서 다시 찾으면 남는다. 토막은 그림(굵은 테두리)·머리글·CSV의 비고와 크기 칸·DXF의 도면층 SCRAP으로 새 원판과 가른다.
 *   토막을 쓰지 않은 배치의 화면·CSV·DXF는 전과 같다
 * - 570차: 자르고 남는 토막(다시 쓸 만한 것만 — nest.ts OFFCUT)의 크기를 장마다 적고, 그림에는 빈 네모에 크기를, CSV에는 번호와 개수를 비운 줄을, DXF에는 도면층 LEFTOVER에 둔다.
 *   「남는 토막을 옮겨 적기」는 이 배치대로 자른 뒤의 토막(쓴 것은 빼고 새로 남는 것을 더한다)으로 「남은 토막부터 쓰기」의 칸을 고친다. 저절로 넣지는 않는다 — 같은 부품을 다시 배치하면 아직 없는 토막에 앉히게 된다
 * - 575차: 엣지 테이프의 두께를 넣었으면(edgeview.ts) 재단 크기로 앉히고, 크기를 적는 곳마다 「재단」을 붙인다. 셈하지 못한 부품은 마감 크기로 앉히고 그렇다고 적으며, 배치 DXF에는 자르는 윤곽 없이 마감 윤곽(FINISH)만 둔다.
 *   엣지로 고른 변은 배치도에 굵게, 배치 CSV의 끝 칸에 적는다. 두께가 바뀌면 앞 배치는 버린다
 * - 578차: 앞 판과 견준 뒤 「고른 부품만」이면(recut.ts) 고르지 않은 줄의 개수를 0으로 두고 앉힌다. 번호는 부품 목록 그대로이고, 저장하는 파일은 이름에 -recut을 붙여 모두 앉힌 것과 가른다
 * - 593차: 가구가 여럿인 모형이면(furnview.ts) 배치도의 번호 아래와 장마다의 부품, CSV의 끝 칸, DXF의 글에 어느 가구의 것인지 적는다. 배치는 바뀌지 않는다. 색으로는 가르지 않는다: 흑백으로 인쇄하면 사라지고, 가구가 여남은이면 가릴 수 없다
 * - 595차: 설계가 바뀌어 남는 부품(recut.ts)도 「남은 토막부터 쓰기」에서 골라 쓴다(spares.ts). 어느 부품을 켜는지를 배치도 · CSV · DXF · 이름표에 「남은 부품 7번(가구 3)에서」로 적고, 못 쓰는 자리는 배치도에 빗금으로 칠한다.
 *   남는 부품 없이도 한 번 앉혀 새 원판이 몇 장 줄었는지 말한다. 고르지 않은 배치는 전과 같다
 * - 596차: 남은 부품을 쓴 배치에는 「이 배치로 켰습니다」를 둔다. 누르면 쓴 남은 부품을 이 파일의 것으로 기억해 다음에 열어도 재료로 나오지 않는다. 배치는 그대로 두어 이름표와 배치도를 이어서 뽑을 수 있다
 * - 602차: 부품을 하나라도 잘랐다고 표시한 원판은 굳는다(작업장 — shopview.ts, 셈은 laid.ts). 다시 배치해도 번호와 자리가 그대로이고 나머지 부품만 새로 앉힌다. 그래서 굳은 원판이 있으면 원판의 번호가 차례와 다를 수 있다.
 *   굳은 것이 하나라도 있으면 온 배치를 적어 두어, 다시 열어도 인쇄한 배치도와 같은 배치가 바로 나온다(restore). 손으로도 굳히고 푼다. 부품이 없어진 자리는 크기와 함께 말하고, 새 부품을 앉힐지는 사람이 고른다
 * - 611차: 나란한 문짝과 서랍 앞판의 무늬를 잇는 묶음(matchview.ts)은 덩이 하나로 앉혀 그 판들로 푼다(convert/match.ts). 묶지 않았을 때보다 새 원판과 버리는 자리가 얼마나 느는지 함께 말하고,
 *   배치도 · CSV · DXF · 이름표 · 작업장에 묶음의 이름과 몇째인지를 적는다. 한 장에 들지 않는 묶음이 있으면 앉히지 않고 나눌 자리를 묻는다
 * - 612차: 원판마다 켜는 차례를 걸음으로 적는다(셈은 convert/sequence.ts, 글과 그림은 sawview.ts). 톱의 한계와 어느 쪽부터 켤지, 겹쳐 켤 장수를 고르고, 배치도 인쇄와 이름표에도 번호를 넣을 수 있다.
 *   자르기 시작한 원판은 그때 본 차례를 적어 두고 그대로 쓴다: 화면에 보였거나 인쇄한 차례만이다
 * - 613차: 다시 앉힐 때 굳은 원판에서 자르고 남는 토막부터 쓸지 고른다. 쓰지 않을 토막은 하나씩 뺀다: 이미 다른 데 썼거나 버렸을 수 있다. 앉힌 부품은 그 원판의 것이 되고, 켜는 차례는 앞에서 본 걸음 다음에 이어진다.
 *   두 면의 재질이 다른 판이면 굳은 원판에서 위를 보는 면에 맞춰 놓는다(전에는 빈 자리에 앉힌 것이 새 원판의 면을 따라 뒤집혔다)
 * - 624차: 「라우터 프로그램」을 펴면 배치한 원판마다 G코드를 짓는다(routeview.ts — 누를 때 받는 조각). 여기서는 앉힌 자리와 자르는 윤곽, 구멍과 홈, 이미 자른 부품을 넘기기만 한다(routed)
 * - 593차: 부품마다 고른 90° 돌리기는 이 파일의 것으로 기억한다(keep.ts). 568차에 기억하지 않은 까닭은 다른 파일의 같은 이름 부품을 돌리게 되어서였다
 * - 셈과 DXF 쓰기는 화면이 멈추지 않게 조금씩 나눠 하고 멈출 수 있다. 부품이나 장수가 많아도 자르지 않는다 — 그림은 몇 장씩 「더 보기」로 끝까지
 */
import { freshOf, isOver, misfit, nestLots, nestSteps, OFFCUT, offcutsOf, ordered, overOf, poolSteps, type PoolWay, rankSheets, sizeOf, totals, usable, type NestBoard, type NestGroup, type NestLeft, type NestLot, type NestPiece, type NestPlace, type NestPlan, type NestScrap, type NestSetup, type NestSheet, type Turn, type TurnPick } from '../convert/nest';
import { moved, nestDxfSteps, type SawLine } from '../convert/nestdxf';
import { MESH_MIME } from '../convert/rules';
import { marksOf, type SawBoard, type SawBox, sawOrder, type SawPlan, type SawRules } from '../convert/sequence';
import { pace } from './apartmesh';
import { safeStorage } from './backdrop';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { fileText as F, isAppName, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum, formatBytes } from './format';
import { loadTapes } from './edgestore';
import { mixNodes, mixText, uiText } from './i18n';
import { moreBtn } from './more';
import { loadNest, lotMark, NEST_FIELDS as FIELDS, NEST_FIRST, nestLength, NO_BOARD, saveNest, type NestField as Field, type OwnBoard } from './neststore';
import type { EdgeView, PlateCut } from './edgeview';
import { outlinePath } from './labelview';
import type { KeptTurn } from './keep';
import { type Block, blockOf, blockRow, type MatchAsk, type Matched, type Rect, spreadBlocks, worst } from '../convert/match';
import { clumps, type Mated, mateOf, paired, pairName, slanted, trimmedBy } from '../convert/mitre';
import { aimOf, cutKeys, handed, type HeldRest, holesOf, idKey, isHeld, joinLaid, type Laid, type LaidSheet, outOf, type Seated, seatLaid, sheetOf, sparesOf, spoiled, type Spot } from './laid';
import { type Owners, seatsOf, type Seats, type Unit, unitNo, unitNos } from './owners';
import { groupSection, hint } from './panel';
import { noOf, noText, noTextOf, SITE, siteLetter } from './partno';
import { nameOf, num, save, table, text } from './partscsv';
import { inked, put, rimTexts } from './platetext';
import type { PartPrints, PlateList, PlateLoop, PlateRow } from './protocol';
import type { Picks, RecutView, Spare } from './recut';
import type { RouteInput, RouteWorks } from './routejob';
import type { RouteView } from './routeview';
import type { OneBase } from './remakejob';
import { loadSaw, SAW_FIRST, SAW_LIMITS, type SawLimit, type SawPick, saveSaw, STACK } from './sawstore';
import { sawCuts, sawLines, sawNumbers, sawSaid, sawSum, type SawTold, stuckText } from './sawview';
import { type KeptDone, keyOf, levelOf, type Pieces, readMarks } from './shopmarks';
import { facesOf, type SpareLot, spareName, Spares } from './spares';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

/** 엣지에서 쓰는 것(609차: 모은 목록은 이만큼만 짓는다 — poolview.ts) */
export type NestEdges = Pick<EdgeView, 'rows' | 'cut' | 'chosen' | 'cutting' | 'lost' | 'bold' | 'worn' | 'legend' | 'pieces'> & { drawing?(row: number, sawn: boolean): { from?: readonly [number, number] } };
/** 611차: 무늬를 이을 묶음들(matchview.ts. 모은 현장의 것은 poolview.ts) */
export interface NestMatch {
  /** 616차: 묶은 것이 없어도 여기서 묶을 수 있다(모은 현장) */
  readonly can?: boolean;
  /** 앉힐 수 있는 묶음들 */
  asks(): readonly MatchAsk[];
  /** 묶음의 수(앉힐 수 없는 것까지) */
  readonly count: number;
  render(el: HTMLElement, busy: boolean): void;
  /** 한 장에 들지 않는 묶음의 나눌 자리로 */
  land(name: string): void;
}
/** 탭이 넘기는 몫 */
export interface NestHost {
  /** 탭을 다시 그린다 */
  show(): void;
  track(format: 'dxf' | 'csv'): void;
  /** 593차: 가구를 나눈 것(아직 받지 않았으면 null)과, 기억한 것을 되살리는 중이면 기다릴 것 */
  owners?(): Owners | null;
  wait?(): Promise<unknown> | null;
  /** 부품마다의 돌리기를 고쳤다 */
  turned?(): void;
  /** 609차: 여러 현장을 모은 목록이면 줄마다 어떻게 앉히나와 부품의 색, 뺀 현장의 부품이 잘려 나간 자리의 몫, 배치에 덧붙일 말 */
  way?(): PoolWay;
  tint?(row: number): string;
  ghost?(no: number): Unit | null;
  said?(plan: NestPlan, alone: number | null): HTMLElement[];
  /** 611차: 무늬를 이을 묶음(아직 받지 않았으면 null)과, 그 칸을 처음 폈을 때 할 일 */
  match?(): NestMatch | null;
  wantMatch?(): void;
  /** 624차: 모은 현장의 구멍과 홈(이 파일의 목록이면 없다). 담지 않은 모음이면 null */
  bored?(row: number): RouteWorks | null;
}
/** 칸의 이름({0}은 단위) */
const label = (f: Field, unit: string): string =>
  f === 'length' ? `원판 길이(${unit})` : f === 'width' ? `원판 폭(${unit})` : f === 'kerf' ? `톱날 폭(${unit})` : `가장자리 여유(${unit})`;
/** 한 번에 그리는 원판 그림과 앉히지 못한 줄의 수 */
const SHEETS = 10;
const LEFT = 50;
/** 맞물려 볼 짝의 수. 짝을 하나 늘릴 때마다 그 묶음을 다시 앉힌다 */
const PAIRS = 12;
/** 한 번에 보이는 묶음의 칸 */
const LOTS = 12;
/** 한 번에 보이는 부품의 돌리기 */
const TURNS = 30;
/** 같은 두께로 볼 차이(mm — nest.ts와 같다) */
const SAME = 0.1001;
/** 화면에 돌려주기까지 한 번에 셈하는 시간(ms) */
const SLICE = 12;

/** 줄의 이름: 많은 것 하나와 나머지 수(DXF 글과 같은 꼴) */
const title = (r: PlateRow): Mixed => (r.names.length > 1 ? mix`${nameText(r.names[0]!)} +${r.names.length - 1}` : [nameText(r.names[0]!)]);
/** 이름 하나의 글(CSV·DXF) */
const plain = (s: string): string => (isAppName(s) ? uiText(s) : s);
/** 611차: 무늬를 이은 판의 묶음과 몇째: 「무늬 A 1/3」. 아니면 빈 글 */
export const matchText = (m: Pick<Matched, 'name' | 'k' | 'n'> | undefined): string => (!m ? '' : paired(m) ? mixText([`맞물림 ${m.name.slice(1)}`]) : mixText(mix`무늬 ${F(`${m.name} ${m.k}/${m.n}`)}`));

/** 글의 폭(글자 높이의 배) */
const em = (s: string): number => [...s].reduce((w, c) => w + (c.codePointAt(0)! >= 0x1100 ? 1 : 0.6), 0);
/** 595차: 남은 부품에서 못 쓰는 자리의 빗금(여러 네모의 길 하나). high: 그림의 높이, most: 빗금 사이의 거리. 598차: 각재의 그림도 쓴다 */
export function hatched(rects: readonly (readonly [x: number, y: number, w: number, h: number])[], high: number, most: number): string {
  const n = (v: number): string => String(+v.toFixed(2));
  return rects.filter(([, , w, h]) => w > 0.01 && h > 0.01).flatMap(([x, y, w, h]) => {
    const out: string[] = [];
    for (let c = (Math.floor((x + y) / most) + 1) * most; c < x + y + w + h; c += most) out.push(`M${n(Math.max(x, c - y - h))} ${n(high - Math.min(y + h, c - x))}L${n(Math.min(x + w, c - y))} ${n(high - Math.max(y, c - x - w))}`);
    return [...out, `M${n(x)} ${n(high - y - h)}h${n(w)}v${n(h)}h${n(-w)}z`];
  }).join('');
}
/** 원판 한 장의 그림: 부품을 감싸는 네모와 번호, 끝까지 자르는 줄. rest(570차): 자르고 남는 토막과 그 크기의 글. bold(575차): 엣지로 고른 변의 길(outlinePath)과 그 단위(mm). tag(593차): 번호 아래에 작게 적을 글(들지 않으면 적지 않는다 — 아래 글에 모두 있다) */
export function sheetSvg({ pieces, cuts, scrap, laid }: NestSheet, length: number, width: number, rest: readonly { x: number; y: number; length: number; width: number; text: string }[] = [], bold: { d: string; per: number } | null = null, tag: (p: NestSheet['pieces'][number]) => string = () => '', noAt: (row: number) => number | string = (row) => row + 1, /** 609차: 부품의 색(현장마다). 색만으로 가르지 않는다: 번호에 현장의 글자가 있다 */ tint: ((row: number) => string) | null = null): string {
  const n = (v: number): string => String(+v.toFixed(2));
  // 폭 300 px쯤으로 보인다: 번호는 11 px쯤, 작은 부품에서는 줄이고 5 px이 안 되면 적지 않는다(아래 글에 모두 있다)
  const most = Math.max(length, width) / 27;
  // 부품은 한 길에 모아 그린다(작은 부품이 한 장에 수천 개여도 요소는 몇 개)
  const parts: string[] = [];
  const out: string[] = [];
  for (const p of pieces) {
    const { row, x, y, dx, dy } = p;
    parts.push(paired(p.match) ? `M${trimmedBy(p, cuts).map((q) => `${n(q[0])} ${n(width - q[1])}`).join('L')}z` : `M${n(x)} ${n(width - y - dy)}h${n(dx)}v${n(dy)}h${n(-dx)}z`);
    const no = String(noAt(row));
    const size = Math.min(most, 0.8 * dy, (1.4 * dx) / no.length);
    if (size <= 0.45 * most) continue;
    const said = tag(p);
    const small = said ? Math.min(0.85 * size, 0.82 * most, (0.95 * dx) / em(said)) : 0;
    // 두 줄이 들지 않는 띠는 번호 옆에
    const [two, one] = [size + 1.1 * small <= 0.95 * dy, 0.62 * no.length * size + small * (em(said) + 0.4) <= 0.95 * dx];
    const [mid, base] = [x + dx / 2, width - y - dy / 2];
    if (small <= 0.35 * most || (!two && !one)) out.push(`<text x="${n(mid)}" y="${n(base + 0.36 * size)}" font-size="${n(size)}">${no}</text>`);
    else if (two) out.push(`<text x="${n(mid)}" y="${n(base + 0.36 * size - 0.55 * small)}" font-size="${n(size)}">${no}</text><text class="nest-unit" x="${n(mid)}" y="${n(base + 0.45 * size + 0.5 * small)}" font-size="${n(small)}">${said}</text>`);
    else out.push(`<text x="${n(mid)}" y="${n(base + 0.36 * size)}" font-size="${n(size)}">${no}<tspan class="nest-unit" dx="${n(0.4 * small)}" font-size="${n(small)}">${said}</tspan></text>`);
  }
  // 602차: 이미 잘라 냈거나 못 쓰는 자리, 숨긴 부품의 자리
  const gone = laid?.used ?? [];
  for (const p of gone) {
    const no = noText(p.no);
    const size = Math.min(most, 0.8 * p.dy, (1.4 * p.dx) / no.length);
    if (size > 0.45 * most) out.push(`<text class="nest-gone" x="${n(p.x + p.dx / 2)}" y="${n(width - p.y - p.dy / 2 + 0.36 * size)}" font-size="${n(size)}">${no}</text>`);
  }
  for (const r of rest) {
    // 부품의 번호와 헷갈리지 않게 작고 기울인 글로. 세로로 긴 토막은 눕혀 적고, 너무 작아지면 적지 않는다(아래 글에 모두 있다)
    const tall = r.width > r.length;
    const size = Math.min(0.75 * most, 0.6 * Math.min(r.length, r.width), (1.6 * Math.max(r.length, r.width)) / r.text.length);
    const [x, y] = [r.x + r.length / 2, width - r.y - r.width / 2];
    if (size > 0.4 * most) out.push(`<text class="nest-rest-size" x="${n(x)}" y="${n(y + 0.36 * size)}" font-size="${n(size)}"${tall ? ` transform="rotate(-90 ${n(x)} ${n(y)})"` : ''}>${r.text}</text>`);
  }
  // 595차: 남은 부품에서 못 쓰는 자리(성한 네모의 둘레)는 빗금으로
  const [rx, ry, rl, rw] = scrap?.room ? scrap.room : ([0, 0, length, width] as const);
  const dead = hatched([[0, 0, rx, width], [rx + rl, 0, length - rx - rl, width], [rx, 0, rl, ry], [rx, ry + rw, rl, width - ry - rw], ...gone.map((p) => [p.x, p.y, p.dx, p.dy] as const)], width, most);
  const free = rest.map((r) => `M${n(r.x)} ${n(width - r.y - r.width)}h${n(r.length)}v${n(r.width)}h${n(-r.length)}z`).join('');
  const taped = bold?.d ? `<path class="nest-edge" transform="translate(0 ${n(width)}) scale(${bold.per})" d="${bold.d}"/>` : '';
  const lines = cuts.map(([x0, y0, x1, y1]) => `M${n(x0)} ${n(width - y0)}L${n(x1)} ${n(width - y1)}`).join('');
  const tints = new Map<string, string>();
  if (tint) pieces.forEach((p, i) => { const c = tint(p.row); tints.set(c, (tints.get(c) ?? '') + parts[i]!); });
  return `<svg viewBox="0 0 ${n(length)} ${n(width)}" aria-hidden="true"><rect class="nest-board${scrap ? ' nest-scrap' : ''}" width="${n(length)}" height="${n(width)}"/>${dead && `<path class="nest-dead" d="${dead}"/>`}${free && `<path class="nest-rest" d="${free}"/>`}${[...tints].map(([c, d]) => `<path class="nest-site" fill="${c}" d="${d}"/>`).join('')}<path class="nest-part" d="${parts.join('')}"/>${taped}${out.join('')}<path class="nest-cut" d="${lines}"/></svg>`;
}

/** 601차: 작업장 화면에 보일 원판 한 장. 크기와 자리는 mm이고 자리는 왼쪽 아래에서 잰다 */
export interface ShopSheet {
  name: string;
  what: Mixed;
  size: readonly [length: number, width: number];
  svg(): string;
  pieces: { row: number; nth: number; x: number; y: number; dx: number; dy: number; /** 611차: 무늬를 이은 묶음과 몇째 */ tag?: string }[];
  /** 602차: 번호, 굳었는가, 부품이 없어진 자리의 크기들 */
  no: number;
  held: boolean;
  free: string[];
  /** 612차: 켜는 차례. 겹쳐 켤 원판들(이것까지)의 번호와 함께. 원재면 없다 */
  saw?(): ShopSaw;
}
/** 612차: 작업장 화면에서 하나씩 넘길 걸음들. pieces: 그 걸음에서 다 나오는 부품(겹친 장의 것까지) */
export interface ShopSaw {
  told: SawTold;
  pieces: readonly (readonly (readonly [row: number, nth: number])[])[];
  nos: readonly number[];
  said: Mixed[];
}
/** 610차: 발주 목록이 쓸 장 하나(원판이나 원재). 길이는 mm */
export interface StockSheet {
  no: number;
  /** 묶음의 열쇠와 재질, 두께(각재면 단면의 두 변), 장의 크기 */
  key: string;
  mats: readonly string[];
  dims: number[];
  size: number[];
  turn: boolean;
  /** 가진 토막, 설계가 바뀌어 남은 부품을 켠 것(장부의 것이 아니다) */
  off: boolean;
  part: boolean;
  /** 자른 것이 없다 · 자르는 중이다 · 다 잘랐다 */
  cut: 0 | 1 | 2;
  /** 다 자르고 남는 쓸 만한 토막 */
  rest: number[][];
  /** 가구(모은 것이면 현장)마다의 몫 */
  by: Map<Unit | null, number>;
  /** 어느 장인지: 번호와 크기, 자리들의 지문. 이어서 앉히거나 고친 파일로 이어도 그대로다 */
  mark: string;
}
/** 장의 지문 */
export const sheetMark = (no: number, size: readonly number[], places: readonly (readonly number[])[]): string => `${no}|${size.map((v) => v.toFixed(1)).join('x')}|${lotMark(places.map((p) => p.map((v) => (Math.round(10 * v + 0.137) / 10).toFixed(1)).join(' ')).sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)).join())}`;
/** 재어 보는 수까지 줄인 토막의 크기: 1 mm, 0.001 in */
export const offSize = (mm: readonly number[], unit: 'mm' | 'in'): number[] => mm.map((v) => (unit === 'in' ? Number((25.4 * (Math.floor((v / 25.4) * 1000 + 1e-3) / 1000)).toFixed(4)) : Math.floor(v + 1e-3)));
const SIDES = ['length', 'width'] as const;
const filled = (o: OwnBoard): boolean => !!(o.turn || FIELDS.some((f) => o[f].trim()));
/** 569차: 남은 토막 한 갈래의 칸 */
interface ScrapBox {
  length: string;
  width: string;
  count: string;
}
/** 칸이 잘못된 곳: 묶음의 칸이면 몇째 묶음인지, 토막의 칸이면 몇째 토막인지 */
interface Wrong {
  field: Field | 'count';
  lot?: number;
  scrap?: number;
  /** 595차: 남는 부품의 장수 칸 */
  spare?: string;
  why: string;
}
const NO_ROOM = '가장자리 여유를 빼면 원판에 남는 자리가 없습니다.';
/** 크기를 치지 않은 줄은 없는 것으로 본다 */
const blank = (b: ScrapBox): boolean => !b.length.trim() && !b.width.trim();

const UNITS = '번호 곁의 작은 글은 그 부품이 든 가구의 번호입니다. 자리가 없어 적지 못한 것은 배치도 아래의 글에 있습니다. 같은 번호의 부품은 서로 바꿔도 같습니다.';
/** 611차: 무늬를 이은 판이 있으면 */
const UNITS_RUN = '번호 곁의 작은 글은 그 부품이 든 가구의 번호입니다. 자리가 없어 적지 못한 것은 배치도 아래의 글에 있습니다. 무늬를 이은 것이 아니면 같은 번호의 부품은 서로 바꿔도 같습니다.';
const DEAD = '남은 부품은 그 이름표의 윤곽과 같은 쪽으로 놓은 것입니다. 빗금 친 데는 구멍이나 홈, 비스듬한 변이 있어 쓰지 않습니다.';
const NO_SPARES: readonly Spare[] = [];
/** 앉히지 못한 까닭 */
const WHYS = { big: '원판에 들어가지 않음', grain: '돌리면 들어가지만 결 방향을 지켜야 함' } as const;

/** 배치 CSV: 앉힌 부품마다 한 줄(장 번호와 자리), 앉히지 못한 것은 끝에 장 번호 없이. 원판을 따로 준 묶음이 있거나(566차) 남은 토막을 썼으면(569차) 끝 칸에 원판 크기. 570차: 자르고 남는 토막은 맨 끝에, 부품으로 세지 않게 번호와 개수를 비워 적는다. 575차: 엣지로 고른 재질이 있으면 끝 칸에 그 변, 두께까지 넣었으면 가로와 세로는 재단 크기. 593차: 가구를 나눴으면 끝의 두 칸에 가구 번호와 이름. 앉히지 못한 줄은 가구마다 한 줄이다. 614차: 켜는 차례를 적기로 했으면 맨 끝에 그것이 다 나오는 걸음(켤 것이 없거나 차례를 짓지 못했으면 비운다) */
export function nestCsv(plan: NestPlan, rows: readonly PlateRow[], u: UnitsDisplay, lang: string, unitOf: 'mm' | 'in' = 'mm', { edging = new Set(), cut = () => null, seats = null, from = new Map(), saws }: { edging?: ReadonlySet<string>; cut?: (row: number) => PlateCut | null; seats?: Seats | null; /** 595차: 남은 부품을 켠 장의 이름 */ from?: ReadonlyMap<NestSheet, string>; /** 614차: 장마다, 네모(부품 · 잘라 낸 자리 · 남는 토막의 차례)마다 그것이 다 나오는 걸음. 없으면 −1 */ saws?: (at: ReturnType<typeof ordered>[number]) => readonly number[] } = {}): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const digits = Math.ceil(2 + Math.log10(per));
  const len = (mm: number): string => num(mm / per, digits, comma);
  const sized = plan.own || !!plan.scraps;
  const site = !!seats && [...seats.of.values()].some((u) => u?.site);
  const taped = rows.map((r) => (r.rims ? rimTexts({ mats: r.mats, rims: r.rims.filter((x) => edging.has(x.mat)) }, edging, len, unit).map(mixText).join(' · ') : ''));
  const edged = taped.some(Boolean);
  const [cuts, whole] = [rows.map((_, i) => cut(i)), '재단 크기를 셈하지 못해 마감 크기로 앉힘'];
  type Owner = NonNullable<ReturnType<Seats['of']['get']>> | null;
  const stepped = (k: number): string[] => (saws ? [k < 0 ? '' : String(k + 1)] : []);
  const line = (no: string, row: number, count: number, at: string[], notes: string[], board: Pick<NestBoard, 'length' | 'width'>, unit_: Owner = null, step = -1): string[] => {
    const r = rows[row]!;
    const c = cuts[row];
    if (c && 'why' in c) notes = [...notes, whole];
    return [no, noOf(rows, row) < SITE ? String(noOf(rows, row)) : text(noTextOf(rows, row)), text(r.names.map(plain).join(' / ')), String(count), ...at, len(r.size[2]), text(unit), text(r.mats.map(plain).join(' / ')), text(notes.map(uiText).join(' · ')), ...(sized ? [text(`${len(board.length)} × ${len(board.width)}`)] : []), ...(edged ? [text(taped[row]!)] : []), ...(seats ? [unit_ ? (unit_.site ? text(siteLetter(unit_.no)) : String(unit_.no)) : '', text(unit_ ? mixText(unit_.name) : '')] : []), ...stepped(step)];
  };
  const lines: string[][] = [];
  const all = ordered(plan);
  for (const one of all) {
    const { group, sheet, no } = one;
    const over = overOf(group, sheet);
    const when = saws?.(one) ?? [];
    for (const [i, p] of sheet.pieces.entries()) {
      const { row, x, y, dx, dy, turned } = p;
      lines.push(line(String(no), row, 1, [x, y, dx, dy].map(len), [...(sheet.scrap ? [from.get(sheet) ?? '남은 토막'] : []), ...(turned ? ['90° 돌림'] : []), ...(isOver(over, p) ? ['뒤집어 놓음'] : []), ...(p.match?.half ? ['반 바퀴 돌림'] : []), ...(p.match ? [matchText(p.match)] : [])], sizeOf(group, sheet), seats?.of.get(p), when[i]));
    }
  }
  for (const x of plan.left) {
    const by = new Map<Owner, number>(seats ? [] : [[null, x.count]]);
    for (const u of seats?.left.get(x) ?? []) by.set(u, (by.get(u) ?? 0) + 1);
    for (const [u, n] of by) lines.push(line('', x.row, n, ['', '', len(rows[x.row]!.size[0]), len(rows[x.row]!.size[1])], ['앉히지 못함', WHYS[x.why]], x.board, u));
  }
  for (const one of all) {
    const { group, sheet, no } = one;
    const when = saws?.(one) ?? [];
    for (const [i, { x, y, length, width }] of offcutsOf(sheet, unitOf).entries()) {
      const { length: l, width: w } = sizeOf(group, sheet);
      lines.push([String(no), '', text(uiText('자르고 남는 토막')), '', ...[x, y, length, width, group.thick].map(len), text(unit), text(group.mats.map(plain).join(' / ')), text(uiText('부품이 아님')), ...(sized ? [text(`${len(l)} × ${len(w)}`)] : []), ...(edged ? [text('')] : []), ...(seats ? ['', ''] : []), ...stepped(when[sheet.pieces.length + (sheet.laid?.used.length ?? 0) + i] ?? -1)]);
    }
  }
  return table(['원판', '번호', '이름', '개수', '왼쪽에서', '아래에서', ...(cuts.some(Boolean) ? ['재단 가로', '재단 세로'] : ['가로', '세로']), '두께', '단위', '재질', '비고', ...(sized ? ['원판 크기'] : []), ...(edged ? ['엣지'] : []), ...(seats ? (site ? ['현장의 글자', '현장'] : ['가구 번호', '가구 이름']) : []), ...(saws ? ['켜는 걸음'] : [])], lines, comma);
}

export class NestView {
  private readonly unit: 'mm' | 'in';
  /** 모두의 값과, 기억해 둔 묶음의 원판 */
  private readonly saved: ReturnType<typeof loadNest>;
  private readonly typed: Record<Field, string>;
  private turn: boolean;
  private lots: NestLot[] = [];
  /** 줄 → 묶음의 열쇠 */
  private lotOf = new Map<number, string>();
  /** 묶음의 열쇠 → 따로 준 원판(다시 찾아도 남는다) */
  private readonly own = new Map<string, OwnBoard>();
  private open = false;
  private lotsShown = LOTS;
  /** 568차: 줄마다의 열쇠와, 열쇠 → 따로 정한 돌리기 */
  private keys: string[] = [];
  private readonly turns = new Map<string, TurnPick>();
  /** 593차: 기억한 돌리기 가운데 지금 목록에 없는 부품의 것(숨겼거나 고른 것만 찾았다) */
  private carried: KeptTurn[] = [];
  /** 줄의 글마다 몇 줄인가(왼쪽과 오른쪽 옆판) */
  private twins = new Map<string, number>();
  private turnsOpen = false;
  private turnsShown = TURNS;
  /** 569차: 묶음의 열쇠 → 남은 토막들(다시 찾아도 남는다) */
  private readonly scraps = new Map<string, ScrapBox[]>();
  private scrapsOpen = false;
  /** 595차: 남는 부품과, 줄마다의 지문, 남는 부품 없이 앉혔을 때의 새 원판 수(쓰지 않았으면 null) */
  private readonly spares = new Spares(() => this.host.owners?.() ?? null);
  private prints: PartPrints | null = null;
  private without: number | null = null;
  /** 609차: 현장마다 따로 앉히면 드는 새 원판의 수(모은 목록일 때만) */
  private alone: number | null = null;
  private scrapsShown = LOTS;
  /** 토막을 적고 한 배치인가 */
  private asked = false;
  /** 570차: 이 배치에서 남는 토막을 이미 옮겨 적었나 */
  private kept = false;
  /** 596차: 이 배치로 켰다고 기억했나 */
  private burnt = false;
  private list: PlateList | null = null;
  private shapes: readonly (readonly PlateLoop[])[] = [];
  private plan: NestPlan | null = null;
  /** 575차: 배치에 쓴 줄(테이프의 두께를 넣었으면 재단 크기) */
  private rows: PlateRow[] = [];
  /** 578차: 앉힐 줄들과 그것을 만든 바탕(재단 크기의 줄, 고른 부품) */
  private used: { rows: PlateRow[]; picks: Picks | null; spares: readonly Spare[]; now: PlateRow[] } | null = null;
  /** 568차: 이 목록의 바로 앞 배치(부품을 풀어 주었다고 장수가 늘지 않게 후보로 넣는다) */
  private last: NestPlan | null = null;
  /** 611차: 그 배치에 든 덩이들, 그 배치를 지은 묶음들의 글, 묶지 않았을 때의 새 원판의 수와 앉힌 판의 넓이(묶음이 없었으면 null). 칸을 폈는가 */
  private lastSign = '';
  private matched: { sign: string; blocks: Block[]; without: { fresh: number; area: number } | null } | null = null;
  private matchOpen = false;
  /** 602차: 적어 둔 배치에서 온 판마다 그 줄의 몇째인가, 앉힐 부품들(잘못 잘라 다시 자를 것까지), 굳은 장의 빈 자리에도 앉히나, 굳은 토막으로 칸에서 뺀 것과 이번에 토막으로 앉힌 장들, 남는 토막을 옮겨 적은 굳은 장들 */
  private readonly fixed = new WeakMap<NestPlan, ReadonlyMap<NestPiece, number>>();
  private aim: Picks | null = null;
  private fill = false;
  /** 613차: 굳은 장의 남는 토막부터 쓰나, 그 가운데 쓰지 않기로 한 것(HeldRest.mark) */
  private spare = false;
  private readonly unused = new Set<string>();
  private restsShown = LOTS;
  /** 새로 자를 부품만 앉힐 때 앉히지 않기로 한 것의 자리 */
  private skipped: ReadonlySet<string> = new Set();
  private readonly sawn = new Map<number, { key: string; size: [number, number] }>();
  private typedNos = new Map<number, { key: string; size: [number, number] }>();
  private readonly tidied = new Set<number>();
  /** 굳지 않은 원판이 앞의 배치와 달라졌다 */
  private shifted = false;
  /** 배치를 새로 할 때마다 는다 */
  round = 0;
  /** 도는 일(멈추면 바뀐다) */
  private job: object | null = null;
  private failed = false;
  /** 567차: 처음 값으로 되돌린 뒤 아직 배치하지 않았다 */
  private cleared = false;
  private shown = SHEETS;
  private leftShown = LEFT;
  private said: Mixed[] = [];
  private body: HTMLElement | null = null;
  /** 593차: 앉힌 판마다의 가구와 그것을 낸 바탕 */
  private seated: { plan: NestPlan; of: Owners['units'] | null; seats: Seats } | null = null;
  /** 612차: 톱의 한계와 고른 것, 잘못 친 칸, 장마다 지은 차례, 펴 둔 장들 */
  private pick: SawPick;
  private readonly sawBad = new Map<SawLimit | 'stack', string>();
  private readonly saws = new WeakMap<NestSheet, { rules: string; marks: readonly number[] | undefined; board: SawBoard; plan: SawPlan; own?: number[][] }>();
  private sawOpen = false;
  /** 624차: 라우터 프로그램의 조각과, 폈는가, 받지 못했는가 */
  private router: RouteView | null = null;
  private routeOpen = false;
  private routed_: { plan: NestPlan; cuts: string; input: RouteInput } | null = null;
  private readonly sawShown = new Set<number>();
  /** 595차: 이 배치에서 남은 부품을 켠 장의 이름과, 그것을 적은 언어의 글 하나 */
  private named: { plan: NestPlan; said: string; of: Map<NestSheet, string> } | null = null;

  constructor(
    private readonly host: NestHost,
    private readonly d: SkpDoc,
    private readonly edges: NestEdges,
    private readonly recut?: Pick<RecutView, 'picks' | 'notice'> & Partial<Pick<RecutView, 'spares' | 'had' | 'leftovers'>>,
  ) {
    this.unit = ['in', 'ft', 'yd'].includes(plainUnit(d.units).name) ? 'in' : 'mm';
    this.saved = loadNest(safeStorage(), this.unit, this.comma());
    this.typed = this.saved.typed;
    this.turn = this.saved.turn;
    this.pick = loadSaw(safeStorage(), this.unit, this.comma());
  }

  private comma(): boolean {
    return usesDecimalComma(document.documentElement.lang);
  }

  /** 찾은 목록이 바뀌었다: 앞 배치는 버리고 친 값은 둔다 */
  set(list: PlateList | null, shapes: readonly (readonly PlateLoop[])[] = [], prints: PartPrints | null = null): void {
    this.stop();
    this.list = list;
    this.shapes = shapes;
    this.prints = prints;
    this.lots = list ? nestLots(list.rows) : [];
    this.lotOf = new Map(this.lots.flatMap(({ key, rows }) => rows.map((row): [number, string] => [row, key])));
    for (const { key } of this.lots) if (!this.own.has(key)) this.own.set(key, { ...(this.saved.lots.get(lotMark(key)) ?? NO_BOARD) });
    this.lotsShown = this.scrapsShown = LOTS;
    // 같은 글의 줄(왼쪽·오른쪽 옆판)은 몇째인지로 가른다. 579차: 판 뒤에 오는 각재는 원판에 앉히지 않는다
    const seen = new Map<string, number>();
    this.keys = (list?.rows ?? []).filter((r) => !r.bar).map((r) => {
      const k = JSON.stringify([r.names[0], r.size, r.mats, r.holes, r.depths]);
      seen.set(k, (seen.get(k) ?? 0) + 1);
      return `${seen.get(k)} ${k}`;
    });
    this.twins = seen;
    this.turnsShown = TURNS;
    this.plan = this.last = this.matched = null;
    this.failed = this.cleared = false;
    this.said = [];
    [this.fill, this.spare, this.shifted, this.restsShown] = [false, false, false, LOTS];
    this.unused.clear();
  }

  /** 593차: 기억한 돌리기를 되살린다(null이면 모두 거둔다). 이름과 크기, 재질, 구멍이 모두 같고 그런 줄의 수까지 같은 부품에만. exact: 이 파일의 것이라 없는 부품은 숨긴 것이다. 되살리지 못한 수를 준다 */
  revive(kept: readonly KeptTurn[] | null, exact: boolean): number {
    if (!kept) this.turns.clear();
    this.carried = [];
    const at = new Map(this.keys.map((k) => [lotMark(k), k]));
    let lost = 0;
    for (const x of kept ?? []) {
      const key = at.get(x[0]);
      if (key !== undefined && (exact || this.twins.get(key.slice(key.indexOf(' ') + 1)) === x[2])) {
        // 되살리기 전에 이 창에서 고른 것이 먼저다
        if (!this.turns.has(key)) this.turns.set(key, x[1]);
      } else if (exact) this.carried.push(x);
      else lost++;
    }
    return lost;
  }
  /** 기억할 돌리기(없으면 undefined) */
  keptTurns(): KeptTurn[] | undefined {
    const l = [...[...this.turns].map(([k, v]): KeptTurn => [lotMark(k), v, this.twins.get(k.slice(k.indexOf(' ') + 1)) ?? 0]), ...this.carried];
    return l.length ? l : undefined;
  }
  /** 593차: 가구를 나눈 것이 달라졌다: 배치는 두고 적은 것만 다시. 칸의 초점은 그대로다 */
  regroup(): void {
    if (this.plan && !this.job) this.body?.querySelector('.nest-out')?.replaceWith(this.result(this.plan));
  }
  /** 앉힌 판마다의 가구. 나누지 않았으면 null */
  private seats(plan: NestPlan): Seats | null {
    return this.host.owners?.()?.units.length ? this.seat(plan) : null;
  }
  private seat(plan: NestPlan): Seats {
    const o = this.host.owners?.() ?? null;
    const of = o?.units.length ? o.units : null;
    if (this.seated?.plan !== plan || this.seated.of !== of) this.seated = { plan, of, seats: seatsOf(plan, this.rows, this.aim, of && o, this.fixed.get(plan)) };
    return this.seated.seats;
  }
  /** 595차: 남은 부품을 켠 장마다의 이름 */
  private from(plan: NestPlan): Map<NestSheet, string> {
    const said = uiText('남은 부품 모두 고르기');
    if (this.named?.plan !== plan || this.named.said !== said) this.named = { plan, said, of: new Map([...plan.groups.flatMap((g) => g.sheets).flatMap((s): [NestSheet, string][] => (s.laid?.from ? [[s, spareName({ no: s.laid.from.no, units: s.laid.from.unit === undefined ? undefined : [s.laid.from.unit] }, 0)]] : [])), ...this.spares.names(plan)]) };
    return this.named.of;
  }
  /** 595차: 지금 배치에서 그 줄의 몇째 부품을 켤 남은 부품의 이름(원판이나 토막에서 자르면 빈 글). 이름표가 쓴다 */
  fromOf(): (row: number, nth: number) => string {
    const plan = this.now();
    const names = plan && this.from(plan);
    if (!names?.size) return () => '';
    const { nth } = this.seat(plan!);
    const at = new Map([...names].flatMap(([{ pieces }, name]) => pieces.map((p): [string, string] => [`${p.row} ${nth.get(p)}`, name])));
    return (row, k) => at.get(`${row} ${k}`) ?? '';
  }

  /** 앉힐 줄들. 바탕이 그대로면 같은 배열을 돌려준다 */
  private use(): PlateRow[] {
    const [rows, picks] = [this.edges.rows(this.list!.rows), this.recut?.picks() ?? null];
    const spares = this.recut?.spares?.() ?? NO_SPARES;
    if (this.used?.rows !== rows || this.used.picks !== picks || (this.used.spares !== spares && (spares.length || this.used.spares.length))) {
      this.used = { rows, picks, spares, now: picks ? rows.map((r, i) => ({ ...r, count: picks.get(i)?.length ?? 0 })) : rows };
      const { now } = this.used;
      this.spares.set(spares, this.spareLots(), (row) => now[row]!.count, (row) => { const p = this.prints?.rows[row]; return p ? facesOf(p.one) : '?'; }, loadTapes(safeStorage()));
      // 595차: 남는 부품이 있으면 고르는 칸을 펴 둔다
      if (this.spares.any) this.scrapsOpen = true;
    }
    return this.used!.now;
  }

  private spareLots(): SpareLot[] {
    return this.lots.map(({ key, rows, thick }) => ({ key, rows, like: ([, , t]) => Math.abs(thick - t!) <= SAME }));
  }
  /** 609차: 사람이 정한 그 줄의 돌리기 */
  turnOf(row: number): TurnPick | undefined {
    return this.turns.get(this.keys[row]!);
  }
  /** 609차: 저마다의 파일에서 부품마다 정해 둔 돌리기. 여기서 고른 것이 먼저다 */
  preset(turn: (row: number) => TurnPick | undefined): void {
    this.keys.forEach((k, row) => { const t = turn(row); if (t && !this.turns.has(k)) this.turns.set(k, t); });
  }
  /** 571차: 지금 고른 대로면 이 줄의 부품은 돌려도 되는가(이름표에 결을 적을지) */
  free(row: number): boolean {
    const own = this.turns.get(this.keys[row]!) || this.own.get(this.lotOf.get(row)!)?.turn;
    return own ? own === '1' : this.turn;
  }
  /** 615차: 그 줄을 어떻게 놓나. 크기를 바꾸며 긴 쪽이 바뀐 판(cross)은 고르지 않아도 처음의 결을 지킨다 */
  grainOf(row: number): Turn {
    return this.free(row) || (!!this.list!.rows[row]!.cross !== (this.turnOf(row) === '2') && 'cross');
  }

  /** 567차: 모두의 칸과 이 파일의 묶음을 처음 값으로. 기억한 값은 배치할 때 바뀐다 */
  private reset(): void {
    Object.assign(this.typed, NEST_FIRST[this.unit]);
    this.turn = false;
    for (const { key } of this.lots) this.own.set(key, { ...NO_BOARD });
    this.turns.clear();
    this.carried = [];
    this.host.turned?.();
    this.scraps.clear();
    this.spares.clear();
    this.fill = this.spare = false;
    this.unused.clear();
    this.plan = this.last = null;
    this.failed = false;
    this.cleared = true;
    this.said = [];
    this.host.show();
  }

  /** 도는 셈을 멈춘다 */
  stop(): void {
    this.job = null;
  }

  /** 조금씩 셈한다. 처음 한 몫에 끝나지 않으면 기다리는 글을 보인다. 멈췄으면 null */
  private async run<T>(steps: Generator<void, T>): Promise<T | null> {
    const job = (this.job = {});
    for (let first = true; ; first = false) {
      const end = performance.now() + SLICE;
      do {
        const r = steps.next();
        if (r.done) {
          this.job = null;
          return r.value;
        }
      } while (performance.now() < end);
      if (first) this.host.show();
      await new Promise<void>((r) => setTimeout(r, 0));
      if (this.job !== job) return null;
    }
  }

  /** 묶음의 칸을 보이는지: 묶음이 하나뿐이면 위의 칸으로 된다(기억한 것이 있으면 고칠 수 있게 보인다) */
  private split(): boolean {
    return this.lots.length > 1 || this.lots.some(({ key }) => filled(this.own.get(key)!));
  }

  /** 칸의 값(mm). 읽지 못했거나 쓸 수 없으면 그 칸과 까닭 */
  private read(): { setup: NestSetup; own: Map<string, Partial<NestBoard>>; turns: Map<number, Turn>; scraps: Map<string, NestScrap[]>; spares: Map<string, NestScrap[]> } | Wrong {
    const comma = this.comma();
    const setup: NestSetup = { length: 0, width: 0, kerf: 0, trim: 0, turn: this.turn };
    const above = '0보다 큰 길이를 넣으세요.';
    const what = (field: Field): string => (field === 'length' || field === 'width' ? above : '0이거나 0보다 큰 길이를 넣으세요.');
    for (const field of FIELDS) {
      const mm = nestLength(field, this.typed[field], this.unit, comma);
      if (mm === null) return { field, why: what(field) };
      setup[field] = mm;
    }
    const room = (b: Pick<NestBoard, 'length' | 'width'>, trim = setup.trim): boolean => usable(b, { trim }).every((v) => v > 0);
    if (!room(setup)) return { field: 'trim', why: NO_ROOM };
    const own = new Map<string, Partial<NestBoard>>();
    for (const [lot, { key }] of this.lots.entries()) {
      const o = this.own.get(key)!;
      if (!filled(o)) continue;
      const b: Partial<NestBoard> = o.turn ? { turn: o.turn === '1' } : {};
      for (const field of FIELDS) {
        if (!o[field].trim()) continue;
        const mm = nestLength(field, o[field], this.unit, comma);
        if (mm === null) return { field, lot, why: what(field) };
        b[field] = mm;
      }
      if (!room({ ...setup, ...b }, b.trim)) return { field: b.trim !== undefined ? 'trim' : b.length === undefined ? 'width' : 'length', lot, why: NO_ROOM };
      own.set(key, b);
    }
    const scraps = new Map<string, NestScrap[]>();
    for (const [lot, { key }] of this.lots.entries()) {
      const list: NestScrap[] = [];
      const trim = own.get(key)?.trim ?? setup.trim;
      for (const [scrap, b] of (this.scraps.get(key) ?? []).entries()) {
        if (blank(b)) continue;
        const [length, width] = SIDES.map((field) => nestLength(field, b[field], this.unit, comma));
        if (length == null || width == null) return { field: length == null ? 'length' : 'width', lot, scrap, why: above };
        // 길이 칸처럼 전각 숫자도 읽는다
        const count = b.count.normalize('NFKC').trim();
        if (!/^\d+$/.test(count) || !Number(count)) return { field: 'count', lot, scrap, why: '1 이상의 정수를 넣으세요.' };
        if (!room({ length, width }, trim)) return { field: length <= 2 * trim ? 'length' : 'width', lot, scrap, why: '가장자리 여유를 빼면 토막에 남는 자리가 없습니다.' };
        list.push({ length, width, count: Number(count) });
      }
      if (list.length) scraps.set(key, list);
    }
    const spares = this.spares.stock();
    if ('wrong' in spares) return { field: 'count', lot: this.lots.findIndex(({ key }) => key === spares.lot), spare: spares.wrong, why: '1부터 남은 장수까지의 정수를 넣으세요.' };
    return { setup, own, scraps, spares, turns: new Map(this.keys.flatMap((k, i): [number, Turn][] => (this.turns.has(k) || this.list!.rows[i]!.cross ? [[i, this.grainOf(i)]] : []))) };
  }

  /** 604차: 지금 적힌 원판에 들지 않는 줄들과 그 원판의 쓸 수 있는 자리(만들기 전 점검). 칸의 값이 잘못됐으면 그 까닭 */
  unfit(): { row: number; why: NestLeft['why']; size: readonly number[]; room: readonly number[] }[] | { why: string } {
    const v = this.read();
    if ('why' in v) return v;
    const rows = this.edges.rows(this.list!.rows);
    return this.lots.flatMap(({ key, rows: of }) => {
      const b = { ...v.setup, ...v.own.get(key) };
      const room = usable(b, b);
      return of.flatMap((row) => { const { size } = rows[row]!; const why = misfit(size, room, v.turns.get(row) ?? b.turn); return why ? [{ row, why, size, room }] : []; });
    });
  }

  /** 601차: 작업장 화면이 칸을 거치지 않고 지금 값으로 앉힌다. 칸의 값이 잘못됐거나 앉히지 못했으면 false */
  async begin(): Promise<boolean> {
    if (this.job || !this.lots.length || 'why' in this.read()) return false;
    await this.start(null);
    return !!this.now();
  }
  /** form: 잘못 친 칸을 알릴 곳(없으면 알리지 않는다) */
  private async start(form: HTMLElement | null): Promise<void> {
    let v = this.read();
    if ('why' in v) return form ? this.refuse(form, v) : undefined;
    // 593차: 이 파일에 기억한 돌리기를 되살리는 중이면 그것까지. 기다리는 동안 다시 그렸으면 새 칸으로
    const wait = this.host.wait?.();
    if (wait) {
      const { list } = this;
      await wait;
      if (this.list !== list || (form && !this.body?.isConnected) || this.job) return;
      v = this.read();
      if ('why' in v) return form ? this.refuse(this.body!.querySelector('form')!, v) : undefined;
    }
    // 602차: 굳은 원판에 쓴 토막과 남은 부품을 뺀 다음의 것으로
    const used = this.use();
    const held = this.hold(used);
    v = this.read();
    if ('why' in v) return form ? this.refuse(form, v) : undefined;
    saveNest(safeStorage(), this.unit, this.comma(), { typed: this.typed, turn: this.turn, lots: new Map(this.lots.map(({ key }) => [lotMark(key), this.own.get(key)!])) });
    this.plan = null;
    this.failed = this.cleared = false;
    this.said = [];
    this.asked = v.scraps.size > 0;
    this.without = null;
    this.kept = this.burnt = false;
    this.shown = SHEETS;
    this.leftShown = LEFT;
    try {
      this.rows = used;
      const count = this.aimed(held);
      const desk = this.desk();
      this.skipped = desk ? outOf(this.aim, desk.pieces, cutKeys(desk.done), (row) => !used[row]!.bar) : new Set();
      const pool = held || this.aim !== this.used!.picks ? used.map((r, row) => ({ ...r, count: count(row) })) : used;
      const add = (a: ReadonlyMap<string, NestScrap[]>, b: ReadonlyMap<string, NestScrap[]>): Map<string, NestScrap[]> => new Map([...new Set([...a.keys(), ...b.keys()])].map((key) => [key, [...(a.get(key) ?? []), ...(b.get(key) ?? [])]]));
      const holes = held && this.fill ? add(v.scraps, holesOf(held.list)) : v.scraps;
      const scraps = held && this.spare ? add(holes, sparesOf(held.list, this.unit, (x) => this.usable(x)).stock) : holes;
      const flip = (g: NestPlan['groups'][number], s: NestSheet): boolean => !!held && this.flipped(g, s, held.list, used);
      const way = this.host.way?.();
      const asks = this.host.match?.()?.asks() ?? [];
      const free = (row: number, nth: number): boolean => (this.aim ? !!this.aim.get(row)?.includes(nth) : nth < used[row]!.count) && !held?.taken.has(keyOf(row, nth));
      const made = this.blocksOf(asks, v, free);
      if (made.big[0]) {
        const [name] = made.big;
        this.said = [];
        this.matchOpen = true;
        this.host.show();
        this.host.match!()!.land(name);
        return;
      }
      if (made.sign !== this.lastSign) this.last = null;
      this.lastSign = made.sign;
      const [rows, turns, wayOf] = this.withBlocks(pool, made, v.turns, way);
      const steps = (rows: PlateRow[], turns: ReadonlyMap<number, Turn>, wayOf: PoolWay | undefined, last: NestPlan | null): Generator<void, { plan: NestPlan; alone: number | null }> => (wayOf ? poolSteps([rows, v.setup, v.own, turns, last, scraps], wayOf) : (function* () { return { plan: yield* nestSteps(rows, v.setup, v.own, turns, last, scraps), alone: null }; })());
      const got = await this.run(steps(rows, turns, wayOf, this.last));
      if (!got) return;
      // 611차: 묶지 않았으면 몇 장이었나
      const bare = made.list.length ? await this.run(steps(pool, v.turns, way, null)) : null;
      if (made.list.length && !bare) return;
      const { plan: plain } = got;
      this.alone = got.alone;
      // 595차: 남는 부품을 골랐으면 그것까지. 몇 장이 줄었는지 말하고, 늘어나는 일이 없게 앞의 것을 함께 견준다
      const last = v.spares.size ? await this.run(nestSteps(rows, v.setup, v.own, turns, [plain, this.last], add(scraps, v.spares))) : plain;
      if (!last) return;
      // 609차: 급한 현장의 부품이 든 장부터 번호를 준다(재질의 묶음을 넘어)
      const rank = way ? (s: NestSheet): number => (s.pieces.some((p) => way.rush(p.row)) ? 0 : 1) : null;
      const whole = made.list.length ? spreadBlocks(last, used.length, made.list, (k) => made.under[k]!, flip) : last;
      // 629차: 비스듬히 끝난 부품 둘씩을 맞물려 앉혀 새 원판이 주는 묶음만 다시 앉힌다
      const leaning = this.leaning(whole, used, v, way ? 0 : 1);
      const spare = (row: number): number[] => Array.from({ length: this.list!.rows[row]!.count }, (_, k) => k).filter((k) => free(row, k) && !made.list.some((b) => b.ask.pieces.some((p) => p.row === row && p.nth === k)));
      const own = !leaning.length ? whole : await this.run(this.mated(whole, leaning, used, v, add(scraps, v.spares), spare, way));
      if (!own) return;
      // 631차: 견줄 「현장마다 따로」도 맞물려 앉힌 것이어야 한다
      if (way && leaning.length && !made.list.length) {
        const alone = await this.run(this.apartMated(leaning, pool, v, spare, way));
        if (alone === null) return;
        this.alone = alone;
      }
      const plan = held ? joinLaid(own, held.list, this.boardsNow(v, held.list), rank, flip) : own;
      this.matched = asks.length || this.host.match?.() ? { sign: this.matchSign(asks), blocks: made.list, without: bare && this.spent(bare.plan) } : null;
      const now = this.spent(own);
      if (this.matched?.without) this.matched.without = { fresh: this.matched.without.fresh - now.fresh, area: this.matched.without.area - now.area };
      if (rank && !held) rankSheets(plan, rank);
      if (v.spares.size) this.without = plain.sheets - (plain.scraps ?? 0) + (held ? freshOf(held.list.map((x) => x.sheet)) : 0);
      this.fixed.set(plan, new Map([...(held?.nth ?? []), ...plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces.flatMap((p): [NestPiece, number][] => (p.match ? [[p, p.match.nth]] : []))))]));
      this.spares.began(plan);
      this.plan = plan;
      this.last = last;
      this.round++;
      this.began(plan, held?.laid ?? null);
    } catch (e) {
      console.error(e);
      this.failed = true;
      this.job = null;
    }
    this.host.show();
  }

  // ───────────────────────── 611차: 무늬를 이은 묶음 ─────────────────────────

  /** 도면에서 재단한 판의 네모와 마감한 네모(mm) */
  private boxesOf(row: number): [cut: Rect, whole: Rect] {
    const [l, w] = this.list!.rows[row]!.size;
    const whole: Rect = [0, 0, l, w];
    const cut = this.edges.cut(row);
    if (!cut || 'why' in cut) return [whole, whole];
    const [w1, h1] = cut.size;
    const from = this.edges.drawing?.(row, true).from;
    // 앞에 모은 현장에는 재단한 판의 자리가 없다: 가운데에 맞춘다
    if (!from) return [[(l - w1) / 2, (w - h1) / 2, (l + w1) / 2, (w + h1) / 2], whole];
    const per = this.list!.unit === 'in' ? 25.4 : 1;
    const [x, y] = [from[0] * per, from[1] * per];
    return [[x, y, x + w1, y + h1], whole];
  }
  /** 그 줄의 판에 쓸 원판과 톱날 */
  private boardFor(row: number, { setup, own }: Exclude<ReturnType<NestView['read']>, Wrong>): NestSetup {
    return { ...setup, ...own.get(this.lotOf.get(row)!) };
  }
  /** 묶음들 → 앉힐 덩이. free: 새로 앉힐 부품인가. less: 줄마다 덩이에 든 수, big: 한 장에 들지 않는 묶음의 이름 */
  private blocksOf(asks: readonly MatchAsk[], v: Exclude<ReturnType<NestView['read']>, Wrong>, free: (row: number, nth: number) => boolean): { list: Block[]; under: Block[]; rows: PlateRow[]; less: Map<number, number>; big: string[]; sign: string } {
    const rows = this.use();
    const [list, under, big]: [Block[], Block[], string[]] = [[], [], []];
    const less = new Map<number, number>();
    for (const ask of asks) {
      const left = ask.pieces.map((p, i) => ({ ...p, no: p.no ?? i + 1 })).filter((p) => free(p.row, p.nth));
      // 하나만 남았으면 이을 것이 없다
      if (left.length < 2) continue;
      const s = this.boardFor(left[0]!.row, v);
      const now = left.length < ask.pieces.length ? { ...ask, pieces: left, all: ask.all ?? ask.pieces.length } : ask;
      const boxes = left.map((p) => this.boxesOf(p.row));
      const [b, down] = [false, true].map((d) => blockOf(now, boxes.map((x) => x[0]), boxes.map((x) => x[1]), s.kerf, d)) as [Block | null, Block | null];
      if (!b || !down) continue;
      if (misfit(b.size, usable(s, s), false)) {
        big.push(ask.name);
        continue;
      }
      list.push(b);
      under.push(down);
      for (const { row } of left) less.set(row, (less.get(row) ?? 0) + 1);
    }
    return { list, under, big, less, rows: list.map((b) => blockRow(b, rows)), sign: JSON.stringify(list.map((b) => [b.size, b.ask.pieces.map((p) => [p.row, p.nth])])) };
  }
  /** 덩이까지 넣은 줄들. 덩이는 돌리지 않고, 모은 목록이면 첫 판의 현장의 것이다 */
  private withBlocks(pool: PlateRow[], made: ReturnType<NestView['blocksOf']>, turns: ReadonlyMap<number, Turn>, way: PoolWay | undefined): [PlateRow[], ReadonlyMap<number, Turn>, PoolWay | undefined] {
    if (!made.list.length) return [pool, turns, way];
    const from = pool.length;
    const first = (row: number): number => (row < from ? row : made.list[row - from]!.ask.pieces[0]!.row);
    return [
      [...pool.map((r, row) => (made.less.has(row) ? { ...r, count: r.count - made.less.get(row)! } : r)), ...made.rows],
      new Map([...turns, ...made.rows.map((_, k) => [from + k, false] as const)]),
      way && { ...way, job: (row) => way.job(first(row)), rush: (row) => way.rush(first(row)) },
    ];
  }
  /** 쓴 새 원판의 수와, 쓴 판(토막까지)의 넓이 */
  private spent(plan: NestPlan): { fresh: number; area: number } {
    return { fresh: plan.sheets - (plan.scraps ?? 0), area: plan.groups.reduce((n, g) => n + g.sheets.reduce((m, s) => { const b = sizeOf(g, s); return m + b.length * b.width; }, 0), 0) };
  }
  /** 무늬를 이은 판이 든 배치인가 */
  private runs(plan: NestPlan): boolean {
    return plan.groups.some((g) => g.sheets.some((s) => s.pieces.some((p) => p.match && !paired(p.match))));
  }
  /** 새 원판이 둘 넘게(least보다 많이) 드는 묶음의, 비스듬히 끝난 줄과 그 윤곽(mm). 짧은 쪽이 결인 줄은 뺀다 */
  private leaning(plan: NestPlan, rows: readonly PlateRow[], v: Exclude<ReturnType<NestView['read']>, Wrong>, least = 1): { row: number; ring: [number, number][]; mats: string }[] {
    const own = [...new Set(plan.groups.filter((g) => freshOf(g.sheets) > least).flatMap((g) => g.sheets.flatMap((s) => s.pieces.flatMap((p) => (p.match || v.turns.get(p.row) === 'cross' ? [] : [p.row])))))];
    if (!own.length) return [];
    const loops = this.edges.pieces();
    const per = this.list!.unit === 'in' ? 25.4 : 1;
    return own.flatMap((row) => {
      const ring = (loops[row]?.find((l) => l.layer === 'OUTLINE')?.segs ?? []).flatMap((s): [number, number][] => {
        if (s.kind === 'line') return [[s.a[0] * per, s.a[1] * per]];
        const [from, to] = s.kind === 'arc' ? [s.from, s.to] : [0, 2 * Math.PI];
        const by = to > from ? to - from : to - from + 2 * Math.PI;
        const n = Math.max(2, Math.ceil(by / 0.1));
        return Array.from({ length: n + 1 }, (_, k) => { const t = from + (by * k) / n; return [(s.c[0] + s.r * Math.cos(t)) * per, (s.c[1] + s.r * Math.sin(t)) * per]; });
      });
      return ring.length > 2 && slanted(ring) ? [{ row, ring, mats: JSON.stringify(rows[row]!.mats) }] : [];
    });
  }
  /**
   * 629차: 비스듬히 끝난 부품 둘을 마주 대어(반 바퀴만 돌린다) 네모 하나로 앉혀 본다. 새 원판이 줄 때만 그 묶음의 배치를 바꾼다. 많이 줄어드는 짝부터 하나씩 늘려 보고, 원판이 가장 적은 것 가운데 짝이 가장 적은 것이다. spare: 줄마다 앉힐 부품들의 몇째
   * 631차: 여러 현장을 함께 앉힐 때도 한다(way). 전에는 하나의 파일에서만 맞물려, 모으면 원판이 도로 늘 수 있었다. 다른 현장의 토막끼리도 맞물리지만, 급한 현장의 것은 급한 것끼리, 현장마다 이어 앉히기로 했으면 한 현장의 것끼리만이다
   * 일의 양: 비스듬한 줄의 수의 제곱 + 그 묶음을 짝의 수만큼 다시 앉히는 셈
   */
  private *mated(plan: NestPlan, leaning: readonly { row: number; ring: [number, number][]; mats: string }[], rows: readonly PlateRow[], v: Exclude<ReturnType<NestView['read']>, Wrong>, scraps: ReadonlyMap<string, readonly NestScrap[]>, spare: (row: number) => number[], way?: PoolWay): Generator<void, NestPlan> {
    const with_ = (a: number, b: number): boolean => !way || (way.rush(a) === way.rush(b) && (!way.each || way.job(a) === way.job(b)));
    let pairs = 0;
    const groups: NestGroup[] = [];
    for (const g of plan.groups) {
      groups.push(g);
      const fresh = freshOf(g.sheets);
      if (fresh < 2) continue;
      const s = this.boardFor(g.sheets[0]!.pieces[0]!.row, v);
      const own = [...new Set(g.sheets.flatMap((x) => x.pieces.flatMap((p) => (p.match ? [] : [p.row]))))];
      // 632차: 그 배치에 놓인 차례로. 똑같이 주는 짝은 앞의 것부터라, 함께 앉힌 차례를 쓰면 현장마다 따로의 수가 그 현장만 앉힌 것과 달랐다
      const lean = own.flatMap((row) => leaning.filter((x) => x.row === row));
      const kinds = lean.flatMap((a, i) => lean.slice(i).flatMap((b) => { const got = a.mats === b.mats && with_(a.row, b.row) ? mateOf(a.ring, b.ring, s.kerf) : null; return got && !misfit(got.size, usable(s, s), false) ? [{ a: a.row, b: b.row, got, saves: got.less * Math.min(got.size[0], got.size[1]) }] : []; })).sort((p, q) => q.saves - p.saves);
      yield;
      const left = new Map(lean.map(({ row }) => [row, spare(row)]));
      const list: { a: [number, number]; b: [number, number]; got: Mated }[] = [];
      for (const { a, b, got } of kinds) while (list.length < PAIRS && left.get(a)!.length && left.get(b)!.length > +(a === b)) list.push({ a: [a, left.get(a)!.pop()!], b: [b, left.get(b)!.pop()!], got });
      let best: { sheets: NestGroup; n: number; fresh: number } | null = null;
      const mine = new Set(own);
      for (let n = 1; n <= list.length; n++) {
        const some = list.slice(0, n);
        const less = new Map<number, number>();
        for (const x of some) for (const [row] of [x.a, x.b]) less.set(row, (less.get(row) ?? 0) + 1);
        const pool = [...rows.map((r, row) => ({ ...r, count: mine.has(row) ? spare(row).length - (less.get(row) ?? 0) : 0 })), ...some.map(({ a, got }): PlateRow => ({ ...rows[a[0]]!, count: 1, size: [got.size[0], got.size[1], rows[a[0]]!.size[2]], edges: [], nodes: [], holes: 0, depths: [], no: 0 }))];
        const turns = new Map([...v.turns, ...some.map((_, k) => [rows.length + k, false] as const)]);
        const first = (row: number): number => (row < rows.length ? row : some[row - rows.length]!.a[0]);
        const got: NestPlan = way ? (yield* poolSteps([pool, v.setup, v.own, turns, null, scraps], { ...way, job: (row) => way.job(first(row)), rush: (row) => way.rush(first(row)) }, true)).plan : yield* nestSteps(pool, v.setup, v.own, turns, null, scraps);
        const to = got.groups[0];
        if (got.groups.length === 1 && !got.left.some((x) => mine.has(x.row) || x.row >= rows.length) && freshOf(to!.sheets) < (best?.fresh ?? fresh)) best = { sheets: to!, n, fresh: freshOf(to!.sheets) };
      }
      // 무늬를 이은 덩이가 든 묶음은 그 덩이까지 다시 앉히지 못한다
      if (!best || g.sheets.some((x) => x.pieces.some((p) => p.match))) continue;
      const from = pairs;
      pairs += best.n;
      groups[groups.length - 1] = { ...best.sheets, over: new Set([...best.sheets.over].filter((row) => row < rows.length)), sheets: best.sheets.sheets.map((sheet): NestSheet => {
        const out: NestSheet = { ...sheet, pieces: [], cuts: [...sheet.cuts] };
        for (const p of sheet.pieces) {
          if (p.row < rows.length) { out.pieces.push(p); continue; }
          const { a, b, got: { size: [w], seats, line: [x0, y0, x1, y1] } } = list[p.row - rows.length]!;
          // 뒤집어 놓는 줄이면 덩이도 좌우를 바꾼다
          const down = best!.sheets.over.has(p.row);
          [a, b].forEach(([row, nth], k) => {
            const [dx, dy] = rows[row]!.size;
            const q = seats[k]!;
            out.pieces.push({ row, x: p.x + (down ? w - q.x - dx! : q.x), y: p.y + q.y, dx: dx!, dy: dy!, turned: false, match: { name: pairName(from + p.row - rows.length + 1), k: k + 1, n: 2, nth, over: down, half: q.half } });
          });
          const at = (x: number): number => p.x + (down ? w - x : x);
          out.cuts.push([at(x0), p.y + y0, at(x1), p.y + y1]);
        }
        return out;
      }) };
    }
    return pairs ? { ...plan, groups, ...totals(groups) } : plan;
  }
  /** 631차: 현장마다 따로 앉히면(남은 토막 없이, 맞물리는 것은 맞물려) 드는 원판의 수 */
  private *apartMated(leaning: Parameters<NestView['mated']>[1], rows: readonly PlateRow[], v: Exclude<ReturnType<NestView['read']>, Wrong>, spare: (row: number) => number[], way: PoolWay): Generator<void, number> {
    let n = 0;
    for (const job of new Set(rows.flatMap((r, row) => (r.count && !r.bar ? [way.job(row)] : [])))) {
      const mine = rows.map((r, row) => (way.job(row) === job ? r : { ...r, count: 0 }));
      const lean = leaning.filter((x) => way.job(x.row) === job);
      // 632차: 그 현장만 모아 앉힐 때와 같은 셈으로. 전에는 한 장을 더 세어, 줄지 않은 원판을 줄었다고 말할 수 있었다
      const { plan } = yield* poolSteps([mine, v.setup, v.own, v.turns], way, true);
      n += (lean.length ? yield* this.mated(plan, lean, mine, v, new Map(), spare, way) : plan).sheets;
    }
    return n;
  }
  private matchSign(asks: readonly MatchAsk[]): string {
    return JSON.stringify(asks.map(({ name, grain, join, pieces }) => [name, grain, join, pieces.map(({ row, nth, at }) => [row, nth, ...at.map((x) => Math.round(100 * x))])]));
  }
  /** 이미 자르기 시작한 원판에 든 부품들 */
  taken(): ReadonlySet<string> {
    const desk = this.desk();
    if (!desk?.done.laid) return new Set();
    const cuts = cutKeys(desk.done);
    return this.revived(desk.done.laid.sheets.filter((x) => isHeld(x, cuts)), desk, this.use()).taken;
  }
  /** 그 묶음을 지금 값으로 지은 덩이와, 원판의 쓸 수 있는 자리, 드는지. 칸의 값이 잘못됐으면 null */
  room(ask: MatchAsk): { block: Block; room: [number, number]; fits: boolean; kerf: number } | null {
    const v = this.read();
    if ('why' in v) return null;
    const s = this.boardFor(ask.pieces[0]!.row, v);
    const boxes = ask.pieces.map((p) => this.boxesOf(p.row));
    const block = blockOf(ask, boxes.map((x) => x[0]), boxes.map((x) => x[1]), s.kerf);
    const room = usable(s, s);
    return block && { block, room, fits: !misfit(block.size, room, false), kerf: s.kerf };
  }
  /** 지금 칸에 적힌 값들의 글(달라졌는지 보는 데만 쓴다) */
  valuesSign(): string {
    const v = this.read();
    return 'why' in v ? '' : JSON.stringify([v.setup, [...v.own], [...v.turns]]);
  }
  lotKey(row: number): string | undefined {
    return this.lotOf.get(row);
  }
  wholeOf(row: number): Rect {
    return this.boxesOf(row)[1];
  }
  /** 그 묶음들로 앉히면 드는 새 원판의 수. 한 장에 들지 않는 것은 묶지 않은 것으로 센다. 토막은 쓰지 않은 것으로 본다. 칸의 값이 잘못됐으면 null */
  *trial(asks: readonly MatchAsk[]): Generator<void, number | null> {
    const v = this.read();
    if ('why' in v) return null;
    const [rows, held] = [this.use(), this.taken()];
    const picks = this.used!.picks;
    const free = (row: number, nth: number): boolean => (picks ? !!picks.get(row)?.includes(nth) : nth < rows[row]!.count) && !held.has(keyOf(row, nth));
    const pool = rows.map((r, row) => { const n = r.bar ? 0 : Array.from({ length: this.list!.rows[row]!.count }, (_, k) => k).filter((k) => free(row, k)).length; return n === r.count ? r : { ...r, count: n }; });
    const [now, turns] = this.withBlocks(pool, this.blocksOf(asks, v, free), v.turns, undefined);
    return (yield* nestSteps(now, v.setup, v.own, turns)).sheets;
  }
  /** 이름표에 적을 것: 지금 배치의 것이 먼저이고, 앉히기 전이면 고른 묶음의 것 */
  matchOf(): (row: number, nth: number) => string {
    const [plan, at] = [this.now(), new Map<string, string>()];
    for (const { name, pieces, all = pieces.length } of this.host.match?.()?.asks() ?? []) pieces.forEach((p, k) => at.set(keyOf(p.row, p.nth), matchText({ name, k: p.no ?? k + 1, n: all })));
    for (const p of plan?.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces)) ?? []) if (p.match) at.set(keyOf(p.row, p.match.nth), matchText(p.match));
    // 612차: 몇 번 원판의 몇 번 걸음에서 나오나
    if (plan && this.pick.print) {
      const [{ nth }, locks] = [this.seat(plan), this.locks(plan)];
      for (const { group, sheet, no } of ordered(plan)) {
        const { when } = this.sequence(plan, group, sheet, locks.has(sheet)).plan;
        sheet.pieces.forEach((p, i) => { if (when[i]! < 0) return; const key = keyOf(p.row, nth.get(p)!); at.set(key, [at.get(key), mixText([`원판 ${no} 걸음 ${when[i]! + 1}`])].filter(Boolean).join(' · ')); });
      }
    }
    return (row, nth) => at.get(keyOf(row, nth)) ?? '';
  }
  /** 묶음을 고친 뒤 아직 앉히지 않았나. 적어 둔 것을 되살린 배치면 어떻게 앉혔는지 모르므로 묶음이 통째로 빠졌는지만 본다 */
  private unmatched(plan: NestPlan, asks: readonly MatchAsk[]): boolean {
    const { matched } = this;
    if (this.job || !this.host.match?.()) return false;
    if (matched) return matched.sign !== this.matchSign(asks);
    const names = new Set(plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces.flatMap((p) => p.match?.name ?? []))));
    const held = asks.length ? this.taken() : new Set();
    return asks.some((x) => !names.has(x.name) && x.pieces.filter((p) => !held.has(keyOf(p.row, p.nth))).length > 1);
  }
  /** 배치 아래에 적을 말 */
  private matchNotes(plan: NestPlan): HTMLElement[] {
    const all = plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces));
    const pieces = all.filter((p) => p.match && !paired(p.match));
    const pairs = new Set(all.flatMap((p) => (paired(p.match) ? [p.match!.name] : []))).size;
    const asks = this.host.match?.()?.asks() ?? [];
    const { matched } = this;
    const { name: unit } = plainUnit(this.d.units);
    const stale = this.unmatched(plan, asks);
    const off = matched?.blocks.reduce((m, b) => Math.max(m, worst(b)), 0) ?? 0;
    const w = matched?.without;
    const m2 = (v: number): string => { const inch = this.unit === 'in'; return `${fmtNum(v / (inch ? 92903.04 : 1e6), 2)} ${inch ? 'ft²' : 'm²'}`; };
    return [
      ...(stale ? [h('p', { class: 'hint nest-match-stale' }, '무늬를 이을 묶음을 고쳤습니다. 「배치하기」를 누르면 새로 앉힙니다.')] : []),
      ...(w ? [h('p', { class: 'hint nest-match-cost' }, w.fresh < 0 ? `무늬를 잇느라 더 드는 새 원판 ${fmtCount(-w.fresh)}장 · 늘어난 버리는 자리 ${m2(-w.area)}` : '무늬를 이어도 새 원판은 늘지 않습니다.')] : []),
      ...(matched?.blocks.length ? [hint(off > 0.05 ? `무늬를 이은 자리의 가장 큰 어긋남: ${this.len(off)} ${unit}` : '무늬를 이은 자리는 모두 어긋남 없이 이어집니다.')] : []),
      ...(pieces.length ? [hint('무늬를 이은 부품은 번호가 같아도 서로 바꾸지 마세요. 차례는 앞에서 보아 왼쪽부터, 위부터입니다.')] : []),
      ...(pairs ? [h('p', { class: 'hint nest-pairs' }, `비스듬히 끝난 부품 ${fmtCount(pairs)}쌍을 마주 대어 앉혀 새 원판이 줄었습니다. 둘을 함께 네모로 켠 다음, 배치도의 비스듬한 줄로 잘라 나눕니다.`)] : []),
    ];
  }
  /** 번호 아래에 적을 글: 무늬의 묶음, 그다음 가구 */
  private tagOf(seats: Seats | null): ((p: NestPiece) => string) | undefined {
    return (p) => [matchText(p.match), seats ? unitNo(seats.of.get(p) ?? null) : ''].filter(Boolean).join(' · ');
  }

  // ───────────────────────── 612차: 켜는 차례 ─────────────────────────

  /** 톱으로 켜는 길이의 글. 테이프의 두께는 0.45 같을 수 있어 재단 크기면 한 자리 더 */
  private get sawDigits(): number {
    return (this.edges.cutting ? 2 : 1) + Math.ceil(Math.log10(plainUnit(this.d.units).per));
  }
  private readonly sawLen = (mm: number): string => fmtNum(mm / plainUnit(this.d.units).per, this.sawDigits);
  private sawRules(): SawRules {
    const { first, limit, tidy } = this.pick;
    const [far, long] = SAW_LIMITS.map((f) => (limit[f] && nestLength('length', limit[f], this.unit, this.comma())) || 0) as [number, number];
    return { first, far, long, tidy, step: plainUnit(this.d.units).per / 10 ** this.sawDigits };
  }
  /** 장 하나를 켜는 차례. held: 굳은 장이면 적어 둔 차례를 따라간다 */
  private sequence(plan: NestPlan, group: NestPlan['groups'][number], sheet: NestSheet, held: boolean): { board: SawBoard; plan: SawPlan; own?: number[][] } {
    const rules = this.sawRules();
    const [ruled, marks] = [JSON.stringify(rules), held ? sheet.saw : undefined];
    let made = this.saws.get(sheet);
    if (made?.rules !== ruled || made.marks !== marks) {
      const { length, width } = sizeOf(group, sheet);
      const box = (what: SawBox['what']) => ({ x, y, dx, dy }: Pick<NestPiece, 'x' | 'y' | 'dx' | 'dy'>): SawBox => ({ what, x, y, dx, dy });
      const each = [...sheet.pieces.map(box('part')), ...(sheet.laid?.used ?? []).map(box('gone')), ...offcutsOf(sheet, this.unit).map((r) => box('rest')({ x: r.x, y: r.y, dx: r.length, dy: r.width }))];
      // 629차: 맞물린 짝은 네모 하나로 켠다. own: 켤 네모마다 거기 든 것들
      const own = sheet.pieces.some((p) => paired(p.match)) ? clumps(each) : null;
      const board: SawBoard = {
        size: [length, width], kerf: sheet.laid?.board.kerf ?? group.board.kerf ?? plan.setup.kerf, tape: sheet.scrap?.tape ?? 0,
        boxes: own ? own.map(({ own: l, box: b }) => ({ what: l.some((i) => each[i]!.what === 'part') ? 'part' : each[l[0]!]!.what, ...b })) : each,
      };
      const sawn = sawOrder(board, rules, marks);
      if (own) { const when = each.map(() => -1); own.forEach(({ own: l }, k) => { for (const i of l) when[i] = sawn.when[k]!; }); sawn.when = when; }
      this.saws.set(sheet, (made = { rules: ruled, marks, board, plan: sawn, ...(own ? { own: own.map((x) => x.own) } : {}) }));
    }
    return made;
  }
  private told(plan: NestPlan, group: NestPlan['groups'][number], sheet: NestSheet, held: boolean): SawTold {
    const { rows, sawLen: len } = this;
    const { per, name: unit } = plainUnit(this.d.units);
    const seats = this.seats(plan);
    const over = overOf(group, sheet);
    const { pieces, laid } = sheet;
    const limit = (f: SawLimit): string => { const v = this.sawRules()[f]; return v ? `${len(v)} ${unit}` : ''; };
    const one = (i: number): string => (i < pieces.length ? noTextOf(rows, pieces[i]!.row) : noText(laid!.used[i - pieces.length]!.no));
    const { own, ...made } = this.sequence(plan, group, sheet, held);
    const no = (i: number): string => (own ? own[i]!.map(one).join('+') : one(i));
    return {
      ...made, step: per / 10 ** this.sawDigits, len, unit, no, far: limit('far'), long: limit('long'),
      name: (at) => {
        const both = '맞물린 두 부품. 네모로 켠 다음 배치도의 비스듬한 줄로 잘라 나눔';
        if (own && own[at]!.length > 1) return mix`${F(mixText([`${no(at)}번`]))} ${put([both])}`;
        const i = own ? own[at]![0]! : at;
        const p = pieces[i];
        if (!p) return laid && i < pieces.length + laid.used.length ? [`${one(i)}번이 있던 자리`] : ['자르고 남는 토막'];
        const u = seats ? unitNo(seats.of.get(p) ?? null) : '';
        return joinMixed([mix`${F(mixText([`${one(i)}번`]))} ${title(rows[p.row]!)}`, ...(p.match ? [[F(matchText(p.match))]] : []), ...(u ? [[F(u)]] : []), [`${len(p.dx)} × ${len(p.dy)} ${unit}`], [isOver(over, p) ? '앞면이 아래' : '앞면이 위'], ...(p.turned ? [['90° 돌림']] : []), ...(p.match?.half ? [['반 바퀴 돌림']] : [])]);
      },
    };
  }
  /** 겹쳐 켤 장들: 원판과 톱날, 부품과 자리, 놓은 법, 표시까지 모두 같은 것. 무늬를 이은 것은 저마다 달라 겹치지 않는다. 장마다 함께 켤 장들(저까지) */
  private stacks(plan: NestPlan): Map<NestSheet, { sheet: NestSheet; no: number }[]> {
    const { stack } = this.pick;
    const all = ordered(plan);
    const out = new Map<NestSheet, { sheet: NestSheet; no: number }[]>(all.map(({ sheet, no }) => [sheet, [{ sheet, no }]]));
    if (stack < 2) return out;
    const { nth } = this.seat(plan);
    const desk = this.desk();
    const of = desk ? readMarks(desk.done, desk.pieces).of : new Map<string, number>();
    const by = new Map<string, { sheet: NestSheet; no: number }[]>();
    for (const { group, sheet, no } of all) {
      if (sheet.pieces.some((p) => p.match) || sheet.scrap?.part) continue;
      const over = overOf(group, sheet);
      const { length, width } = sizeOf(group, sheet);
      const place = (p: Pick<NestPiece, 'x' | 'y' | 'dx' | 'dy'>, ...more: unknown[]): [x: number, y: number, ...unknown[]] => [Math.round(100 * p.x), Math.round(100 * p.y), Math.round(100 * p.dx), Math.round(100 * p.dy), ...more];
      const key = JSON.stringify([group.key, length, width, sheet.laid?.board.kerf, ...[...sheet.pieces.map((p) => place(p, p.row, p.turned, isOver(over, p), of.has(keyOf(p.row, nth.get(p)!)))), ...(sheet.laid?.used ?? []).map((p) => place(p, 'used', p.no)), ...(sheet.laid?.free ?? []).map((p) => place(p, 'free'))].sort((a, b) => a[0] - b[0] || a[1] - b[1])]);
      const l = by.get(key);
      if (l && l.length < stack) l.push({ sheet, no });
      else by.set(key, [{ sheet, no }]);
      out.set(sheet, by.get(key)!);
    }
    return out;
  }
  private stackSaid(nos: readonly number[]): Mixed {
    return mix`${F(nos.join(', '))}번 원판은 부품과 자리가 모두 같아 겹쳐 켭니다.`;
  }
  /** 걸음들. 화면과 인쇄가 같다 */
  private sawSteps(told: SawTold): HTMLElement {
    return h('ol', { class: 'saw-steps', 'data-i18n-skip': '' }, ...told.plan.steps.map((_, k) => {
      const s = sawSaid(told, k);
      return h('li', { class: s.moved ? 'saw-moved' : '' },
        h('p', { class: 'saw-set' }, h('b', {}, `${k + 1}`), ' ', h('strong', {}, ...mixNodes(s.fence)), ' ', h('small', {}, uiText(s.moved ? '옮김' : s.bare ? '그대로' : ''))),
        h('p', {}, ...mixNodes(joinMixed([s.cut, s.hold]))),
        h('p', {}, ...mixNodes(s.piece)),
        h('p', { class: 'saw-out' }, '→ ', ...mixNodes(s.kept), ...(s.left ? [' | ', ...mixNodes(s.left)] : [])),
        ...s.notes.map((m) => h('p', { class: 'saw-note' }, ...mixNodes(m))),
      );
    }));
  }
  /** 어느 면이 위인가와 재단 크기인가: 걸음마다 달라지지 않는 것 */
  private sawFace(group: NestPlan['groups'][number], sheet: NestSheet): Mixed {
    // 굳은 원판은 그때 놓은 대로다: 묶음의 것이 아니라 놓인 부품에서 낸다
    const [p] = sheet.pieces;
    const mats = p ? this.rows[p.row]!.mats : group.mats;
    const top = p && isOver(overOf(group, sheet), p) ? mats[mats.length - 1] : mats[0];
    return joinMixed([top !== undefined ? mix`위를 보는 면은 ${nameText(top)}` : ['원판은 처음 놓은 면이 위'], ['뒤집지 말고 돌리기만 하세요'], ['결은 배치도의 가로 방향']]);
  }
  private sawForm(plan: NestPlan): HTMLElement {
    const { pick } = this;
    const id = this.host.way ? 'pool-saw-error' : 'saw-error';
    const again = (key: string): void => {
      if (!saveSaw(safeStorage(), this.unit, this.comma(), pick)) this.said = [['고른 것을 이 브라우저에 기억하지 못했습니다. 이 창에서만 씁니다.']];
      this.regroup();
      this.say();
      this.body?.querySelector<HTMLElement>(`[data-saw="${key}"]`)?.focus({ preventScroll: true });
    };
    const cell = (key: SawLimit | 'stack', name: string, value: string, why: string, set: (s: string) => boolean): HTMLElement => {
      const bad = this.sawBad.get(key);
      const x = h('input', { type: 'text', class: 'nest-input', 'data-saw': key, inputmode: key === 'stack' ? 'numeric' : 'text', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done', maxlength: '40', ...(bad === undefined ? {} : { 'aria-invalid': 'true', 'aria-describedby': id }) });
      x.value = bad ?? value;
      x.addEventListener('change', () => {
        this.sawBad.delete(key);
        if (!set(x.value.trim())) this.sawBad.set(key, x.value);
        again(key);
      });
      if (bad !== undefined) whys.push(why);
      return h('label', { class: 'nest-field' }, h('span', {}, name), x);
    };
    const whys: string[] = [];
    const check = (key: 'tidy' | 'print', name: string): HTMLElement => {
      const x = h('input', { type: 'checkbox', 'data-saw': key });
      x.checked = pick[key];
      x.addEventListener('change', () => { pick[key] = x.checked; again(key); });
      return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, name));
    };
    const first = h('select', { class: 'nest-input', 'data-saw': 'first' }, ...SAW_FIRST.map((v) => h('option', { value: v }, { auto: '조기대를 덜 옮기는 쪽', rip: '길이로 켤 것부터(결 따라)', cross: '폭으로 켤 것부터(결을 가로질러)' }[v])));
    first.value = pick.first;
    first.addEventListener('change', () => { pick.first = first.value as SawPick['first']; again('first'); });
    const limit = (f: SawLimit) => (s: string): boolean => { if (s && nestLength('length', s, this.unit, this.comma()) === null) return false; pick.limit[f] = s; return true; };
    const above = '0보다 큰 길이를 넣으세요. 비우면 한계가 없습니다.';
    const fields = h('div', { class: 'nest-fields' },
      h('label', { class: 'nest-field' }, h('span', {}, '먼저 켤 쪽'), first),
      cell('far', `조기대의 가장 먼 자리(${this.unit})`, pick.limit.far, above, limit('far')),
      cell('long', `톱의 가장 긴 켜기(${this.unit})`, pick.limit.long, above, limit('long')),
      cell('stack', '겹쳐 켤 장수', pick.stack > 1 ? String(pick.stack) : '', `1부터 ${fmtCount(STACK)}까지의 정수를 넣으세요. 비우면 겹치지 않습니다.`, (s) => { const v = s ? s.normalize('NFKC') : '1'; if (!/^\d+$/.test(v) || !Number(v) || Number(v) > STACK) return false; pick.stack = Number(v); return true; }),
    );
    const sum = h('p', { class: 'hint saw-sum', role: 'status', 'data-i18n-skip': '' });
    const el = h('details', { class: 'nest-turns nest-saw', open: this.sawOpen }, h('summary', { 'data-saw': 'fold' }, '원판을 켜는 차례'),
      hint('원판마다 어느 조각을 조기대 몇 mm로 켜면 무엇이 나오는지를 차례대로 적습니다. 조기대가 같은 것은 이어서 켜 덜 옮깁니다. 저마다의 차례는 배치도 아래에 있고, 「작업장」의 원판에서는 한 걸음씩 크게 보며 표시합니다.'),
      fields, h('p', { class: 'nest-error', id, role: 'alert', hidden: !whys.length }, whys[0] ?? ''),
      check('tidy', '남는 토막도 가장자리 여유까지 걷기'), check('print', '배치도 인쇄, 이름표, 배치 CSV와 DXF에 차례 적기'), sum,
      hint(this.edges.cutting ? '크기는 모두 엣지를 붙이기 전의 재단 크기입니다.' : '크기는 모두 톱으로 켜는 크기입니다. 엣지의 두께를 뺄 것이면 「옆면 재질과 엣지」에 테이프의 두께를 넣으세요.'),
      hint('가장자리 여유가 있으면 먼저 두 변을 걷어 곧은 변을 만들고, 늘 그 변을 조기대에 댑니다. 톱날 폭은 이미 뺐으니 적힌 값 그대로 맞추세요. 부품과 자리가 모두 같은 원판만 겹쳐 켭니다. 자르기 시작한 원판은 그때 본 차례가 바뀌지 않습니다. 여기서 고른 것은 이 브라우저에 기억합니다.'),
    );
    el.addEventListener('toggle', () => {
      if (el.open === this.sawOpen) return;
      this.sawOpen = el.open;
      if (el.open) void this.sawTotal(plan, sum);
    });
    if (this.sawOpen) void this.sawTotal(plan, sum);
    return el;
  }
  /** 모든 원판의 걸음을 더한다(겹쳐 켤 것은 한 번만). 장이 많아도 화면이 멈추지 않게 나눠 셈한다 */
  private async sawTotal(plan: NestPlan, el: HTMLElement): Promise<void> {
    const stacks = this.stacks(plan);
    const locks = this.locks(plan);
    const { sequence } = this;
    const all = ordered(plan);
    const steps = function* (this: NestView): Generator<void, { length: number; moves: number; plain: number; cant: number; stuck: number; sets: number }> {
      const out = { length: 0, moves: 0, plain: 0, cant: 0, stuck: 0, sets: 0 };
      for (const { group, sheet } of all) {
        if (stacks.get(sheet)![0]!.sheet !== sheet) continue;
        const p = sequence.call(this, plan, group, sheet, locks.has(sheet)).plan;
        out.sets++;
        if (p.stuck) out.stuck++;
        [out.length, out.moves, out.plain, out.cant] = [out.length + p.steps.length, out.moves + p.moves, out.plain + p.plain, out.cant + p.cant];
        yield;
      }
      return out;
    };
    const got = await pace(steps.call(this), () => this.plan === plan).catch((e: unknown) => console.error(e));
    if (!got) return;
    const said = joinMixed([[`원판 ${fmtCount(all.length)}장`], ...(got.sets < all.length ? [[`겹쳐서 켜는 수 ${fmtCount(got.sets)}번`]] : []), sawSum({ ...got, steps: got }), ...(got.stuck ? [[`차례를 짓지 못한 원판 ${fmtCount(got.stuck)}장`]] : [])]);
    el.replaceChildren(...mixNodes(said));
  }
  /** 배치도 아래의 차례. 펴면 걸음을 적는다 */
  private sawList(plan: NestPlan, { group, sheet, no }: ReturnType<typeof ordered>[number], held: boolean, stack: readonly { sheet: NestSheet; no: number }[]): HTMLElement {
    const [first] = stack as [{ sheet: NestSheet; no: number }];
    if (first.sheet !== sheet) return h('p', { class: 'hint saw-twin', 'data-i18n-skip': '' }, ...mixNodes([`${first.no}번 원판과 겹쳐 켭니다. 차례는 ${first.no}번 원판에 있습니다.`]));
    const { plan: saw } = this.sequence(plan, group, sheet, held);
    if (saw.stuck) return h('p', { class: 'hint saw-stuck', 'data-i18n-skip': '' }, ...mixNodes(stuckText(this.told(plan, group, sheet, held))));
    const head = h('summary', { 'data-i18n-skip': '', 'data-saw': `list-${no}` }, ...mixNodes(saw.steps.length ? joinMixed([['켜는 차례'], sawSum(saw)]) : ['켤 것이 없습니다. 원판이 그대로 부품입니다.']));
    const el = h('details', { class: 'bar-order saw-order', open: this.sawShown.has(no) }, head);
    const fill = (): void => {
      if (el.childElementCount > 1) return;
      if (stack.length > 1) el.append(h('p', { class: 'hint', 'data-i18n-skip': '' }, ...mixNodes(this.stackSaid(stack.map((x) => x.no)))));
      el.append(h('p', { class: 'hint', 'data-i18n-skip': '' }, ...mixNodes(this.sawFace(group, sheet))), this.sawSteps(this.told(plan, group, sheet, held)));
    };
    if (el.open) fill();
    el.addEventListener('toggle', () => {
      this.sawShown[el.open ? 'add' : 'delete'](no);
      if (el.open) fill();
    });
    return el;
  }
  /** 차례를 적은 배치도와 인쇄에 만든 것이 달라지는 것: 작업 묶음이 다시 만들지 본다 */
  sawSign(): string {
    return JSON.stringify([this.pick, this.sawDigits]);
  }

  // ───────────────────────── 602차: 굳은 원판 ─────────────────────────

  /** 지금의 부품과 표시(가구 나누기를 받은 뒤에만) */
  private desk(): { pieces: Pieces; done: KeptDone } | null {
    return this.host.owners?.()?.desk?.() ?? null;
  }
  /** 적어 둔 장들을 지금 목록에 되살린다. rows: 앉힐 크기의 줄 */
  private revived(sheets: readonly LaidSheet[], { pieces, done }: { pieces: Pieces; done: KeptDone }, rows: readonly PlateRow[]): { list: { key: string; sheet: NestSheet }[]; seated: Seated[]; nth: Map<NestPiece, number>; taken: Set<string>; again: Set<string> } {
    const { list: seated, taken, again } = seatLaid(sheets, pieces, cutKeys(done), (row, s) => {
      const [l, w] = rows[row]!.size;
      return !rows[row]!.bar && Math.abs((s.turned ? w : l) - s.dx) < 0.02 && Math.abs((s.turned ? l : w) - s.dy) < 0.02;
    });
    const nth = new Map<NestPiece, number>();
    const marks = new Map(this.lots.map(({ key }) => [lotMark(key), key]));
    const list = seated.map((x) => ({ key: x.pieces.map((p) => this.lotOf.get(p.row)).find(Boolean) ?? marks.get(x.of.lot) ?? `~${x.of.lot}`, sheet: sheetOf(x, nth) }));
    return { list, seated, nth, taken, again };
  }
  /** 굳은 원판들(없으면 null). 거기에 쓴 남은 부품과 적은 토막은 이미 켠 것이다 */
  private hold(rows: readonly PlateRow[]): (ReturnType<NestView['revived']> & { laid: Laid }) | null {
    const desk = this.desk();
    const laid = desk?.done.laid;
    const cuts = desk ? cutKeys(desk.done) : new Set<string>();
    const held = laid?.sheets.filter((x) => isHeld(x, cuts)) ?? [];
    const parts = new Map<string, number>();
    for (const { from } of held) if (from && !from.burnt) parts.set(String(from.no), (parts.get(String(from.no)) ?? 0) + 1);
    this.spares.hold(parts);
    const nos = new Set(held.map((x) => x.no));
    for (const x of held) {
      const t = this.typedNos.get(x.no);
      if (!t || this.sawn.has(x.no)) continue;
      this.sawn.set(x.no, t);
      this.addScrap(t.key, t.size, -1);
    }
    for (const [no, t] of this.sawn) if (!nos.has(no)) {
      this.sawn.delete(no);
      this.addScrap(t.key, t.size, 1);
    }
    return held.length ? { ...this.revived(held, desk!, rows), laid: laid! } : null;
  }
  /** 적은 토막의 장수를 고친다 */
  private addScrap(key: string, [l, w]: readonly [number, number], by: number): void {
    const comma = this.comma();
    const list = this.scraps.get(key) ?? [];
    const has = (b: ScrapBox): number => { const n = b.count.normalize('NFKC').trim(); return /^\d+$/.test(n) ? Number(n) : 0; };
    const b = list.find((x) => SIDES.every((f, i) => Math.abs((nestLength(f, x[f], this.unit, comma) ?? NaN) - [l, w][i]!) < 0.06));
    if (b) b.count = String(Math.max(0, has(b) + by));
    else if (by > 0) {
      const [per, digits] = this.unit === 'in' ? [25.4, 3] : [1, 1];
      list.push({ length: num(l / per, digits, comma), width: num(w / per, digits, comma), count: String(by) });
    }
    this.scraps.set(key, list.filter((x) => x !== b || b.count !== '0'));
  }
  /** 줄마다 새로 앉힐 개수를 내는 셈. 고른 부품만 쓰는 중이면 다시 자를 것도 더한다 */
  private aimed(held: Pick<ReturnType<NestView['revived']>, 'taken' | 'again'> | null): (row: number) => number {
    const { picks } = this.used!;
    const desk = this.desk();
    const aim = (this.aim = desk ? aimOf(picks, held?.again ?? new Set(), desk.pieces, cutKeys(desk.done), this.recut?.had ?? (() => false)) : picks);
    const n = new Map<number, number>();
    for (const key of held?.taken ?? []) {
      const row = Number(key.split(' ')[0]);
      n.set(row, (n.get(row) ?? 0) + 1);
    }
    return (row) => (aim ? (aim.get(row) ?? []).filter((k) => !held?.taken.has(keyOf(row, k))).length : this.rows[row]!.count - (n.get(row) ?? 0));
  }
  /** 묶음마다 지금 값의 원판. 지금 묶음에 없는 굳은 원판이면 그 두께만 안다 */
  private boardsNow({ setup, own }: Exclude<ReturnType<NestView['read']>, Wrong>, held: readonly { key: string; sheet: NestSheet }[]): { key: string; thick: number; mats: string[]; board: NestBoard }[] {
    const board = (key: string): NestBoard => ({ length: setup.length, width: setup.width, turn: setup.turn, ...own.get(key) });
    const thick = new Map((this.desk()?.done.laid?.sheets ?? []).map((x) => [x.no, x.thick]));
    const lost = [...new Map(held.filter((x) => x.key.startsWith('~')).map((x) => [x.key, x])).values()];
    return [...this.lots.map(({ key, thick, mats }) => ({ key, thick, mats, board: board(key) })), ...lost.map(({ key, sheet }) => ({ key, thick: thick.get(sheet.no!) ?? 0, mats: [], board: board(key) }))];
  }
  /** 새로 앉힌 다음: 새 원판은 굳지 않은 것으로 두고, 적어 둔 배치가 있었으면 고쳐 적는다 */
  private began(plan: NestPlan, laid: Laid | null): void {
    const desk = this.desk();
    if (!desk) return;
    const all = ordered(plan);
    const old = this.release(plan, desk);
    this.typedNos = new Map(all.flatMap(({ group, sheet, no }) => (sheet.scrap && !sheet.laid && sheet.scrap.part === undefined ? [[no, { key: group.key!, size: [sheet.scrap.length, sheet.scrap.width] as [number, number] }]] : [])));
    for (const no of this.tidied) if (!laid?.sheets.some((x) => x.no === no)) this.tidied.delete(no);
    this.shifted = false;
    if (!desk.done.laid && !old) return;
    const now = this.record()!;
    const cuts = cutKeys(desk.done);
    const loose = (l: readonly LaidSheet[]): string[] => l.filter((x) => !isHeld(x, cuts)).flatMap((x) => [`${x.no}`, ...x.spots.map((s) => `${s.no} ${Math.round(s.x)} ${Math.round(s.y)}`)]);
    const [a, b] = [loose(desk.done.laid?.sheets ?? now.sheets), loose(now.sheets)];
    this.shifted = a.length !== b.length || a.some((s, i) => s !== b[i]);
    this.host.owners!()!.lay!(now);
  }
  /** 지금 배치를 적을 꼴로. 각재의 것은 앞에 적은 그대로다. 배치가 없거나 가구 나누기를 받지 않았으면 null */
  record(): Laid | null {
    const [plan, desk] = [this.now(), this.desk()];
    if (!plan || !desk) return null;
    const { pieces, done } = desk;
    const { nth } = this.seat(plan);
    const whose = this.spares.whose(plan);
    const [locks, ruled] = [this.locks(plan), JSON.stringify(this.sawRules())];
    const sheets = ordered(plan).map(({ group, sheet, no }): LaidSheet => {
      // 612차: 지금 톱의 한계로 지어 본 차례만 적는다. 굳은 장은 적어 둔 것 그대로다
      const seen = this.saws.get(sheet);
      const saw = seen?.rules === ruled && !seen.plan.stuck ? marksOf(seen.plan) : locks.has(sheet) ? sheet.saw : undefined;
      if (saw) sheet.saw = saw;
      const { laid, scrap, hand } = sheet;
      const { length, width, kerf = plan.setup.kerf, trim = plan.setup.trim } = group.board;
      const over = overOf(group, sheet);
      const part = whose.get(sheet);
      const from = laid?.from ?? (part && { ...part, ...(this.burnt ? { burnt: true as const } : {}) });
      const spots = sheet.pieces.map((p): Spot => {
        const k = nth.get(p)!;
        return { ...pieces.id(p.row, k), no: pieces.rows[p.row]!.no, unit: pieces.unit(p.row, k), x: p.x, y: p.y, dx: p.dx, dy: p.dy, ...(p.turned ? { turned: true } : {}), ...(isOver(over, p) ? { over: true } : {}), ...(p.match ? { match: { name: p.match.name, k: p.match.k, n: p.match.n, over: p.match.over, half: p.match.half } } : {}) };
      });
      const key = group.key!;
      return {
        no, lot: key.startsWith('~') ? key.slice(1) : lotMark(key), thick: group.thick, board: laid?.board ?? { length, width, kerf, trim },
        ...(scrap ? { scrap: { length: scrap.length, width: scrap.width, ...(scrap.tape ? { tape: scrap.tape } : {}), ...(scrap.room ? { room: scrap.room } : {}) } } : {}),
        ...(from ? { from } : {}), ...(hand ? { hand } : {}),
        spots: [...spots, ...((laid ? [...laid.used, ...laid.free] : []) as Spot[])], cuts: sheet.cuts, rest: sheet.rest, ...(saw?.length ? { saw } : {}),
      };
    });
    const { bars, barsOut } = done.laid ?? {};
    return { sheets, ...(bars ? { bars } : {}), ...(this.skipped.size ? { out: [...this.skipped] } : {}), ...(barsOut ? { barsOut } : {}) };
  }
  /** 적어 둔 배치를 셈 없이 그대로 보인다. 지금 부품과 맞지 않으면(고친 파일, 다른 크기) 두고 false: 다시 앉혀야 한다. sure: 맞는지 보지 않는다(방금 적은 것이다) */
  restore(sure = false): boolean {
    if (this.job || !this.list) return false;
    if (!sure && this.now()) return true;
    const desk = this.desk();
    const laid = desk?.done.laid;
    return !!laid?.sheets.length && this.follow(laid, sure);
  }
  /** laid: 보일 배치. sure: 부품이 빠져 있어도 */
  follow(laid: Laid, sure = true): boolean {
    const desk = this.desk();
    const v = this.read();
    if (!desk || 'why' in v) return false;
    const rows = this.use();
    const cuts = cutKeys(desk.done);
    const got = this.revived(laid.sheets, desk, rows);
    // 굳지 않은 원판에 빈 자리나 숨긴 부품이 있으면 다시 앉힌다
    if (!sure && got.seated.some((x) => !isHeld(x.of, cuts) && (x.moved || x.free.length || x.used.some((s) => !s.gone)))) return false;
    const { rows: had } = this;
    this.rows = rows;
    const count = this.aimed(got);
    let left = sure ? (this.plan?.left ?? []) : [];
    if (!sure) {
      const { of } = readMarks(desk.done, desk.pieces);
      // 어느 원판에서 잘랐는지 모르는, 이미 자른 부품과 앉히지 않기로 한 부품은 앉히지 않은 채로 둔다
      const out = new Set(laid.out);
      const wait = rows.map((r, row) => ({ ...r, count: !count(row) ? 0 : (this.aim ? (this.aim.get(row) ?? []) : Array.from({ length: r.count }, (_, k) => k)).filter((k) => !got.taken.has(keyOf(row, k)) && !of.has(keyOf(row, k)) && !out.has(desk.pieces.id(row, k).at)).length }));
      if (wait.some((r) => r.count)) {
        // 앉히지 못하는 것뿐이면 한 걸음에 끝난다
        const r = nestSteps(wait, v.setup, v.own, v.turns).next();
        if (!r.done || r.value.sheets) {
          this.rows = had;
          return false;
        }
        left = r.value.left;
      }
    }
    const plan = joinLaid({ setup: v.setup, own: v.own.size > 0, groups: [], left, sheets: 0, count: 0, share: 0 }, got.list, this.boardsNow(v, got.list));
    this.fixed.set(plan, got.nth);
    this.plan = plan;
    this.last = null;
    if (!sure) this.matched = null;
    this.skipped = new Set(laid.out);
    [this.failed, this.cleared, this.kept, this.burnt, this.asked, this.without, this.alone] = [false, false, false, false, false, null, null];
    if (!sure) [this.said, this.shown, this.leftShown, this.shifted, this.typedNos] = [[], SHEETS, LEFT, false, new Map()];
    return true;
  }
  /** 그 번호의 장을 굳히거나 푼 배치 */
  locked(no: number, on: boolean): Laid | null {
    const laid = this.record();
    return laid && { ...laid, sheets: handed(laid.sheets, no, on) };
  }
  /** 그 부품을 잘못 잘라 자리를 못 쓰게 된 배치. 부품은 다시 앉힐 것이 된다 */
  spoilt(row: number, nth: number): Laid | null {
    const [laid, id] = [this.record(), this.desk()?.pieces.id(row, nth)];
    return laid && { ...laid, sheets: spoiled(laid.sheets, id!.at) };
  }
  /** 621차: 부품 한 장만 다시 앉힐 바탕(remakejob.ts). 칸의 값이 잘못됐으면 그 까닭 */
  oneOf(row: number): OneBase | { why: string } {
    // 앉히는 중에 적으면 다 앉힌 배치가 덮어써 새 자리를 잃는다
    if (this.job) return { why: '원판에 앉히는 중입니다. 끝난 뒤 다시 여세요.' };
    const rows = this.use();
    // 굳은 장에 쓴 토막을 칸에서 먼저 뺀다
    this.hold(rows);
    const v = this.read();
    if ('why' in v) return { why: v.why };
    const lot = this.lots.find((x) => x.key === this.lotOf.get(row))!;
    const { length, width, kerf, trim, turn } = this.boardFor(row, v);
    const [desk, mark] = [this.desk(), lotMark(lot.key)];
    const laid = this.record() ?? desk?.done.laid ?? null;
    const cuts = desk ? cutKeys(desk.done) : new Set<string>();
    const mine = laid?.sheets.filter((x) => x.lot === mark) ?? [];
    const top = this.topOf(row, new Set(lot.mats).size > 1 ? desk?.pieces : undefined);
    // 622차: 굳은 장에 쓴 남은 부품은 hold가 이미 뺐고, 켰다고 기억한 것과 옮겨 적은 것도 뺀 것이다
    const loose = (no: number): number => (this.kept ? 0 : mine.filter((x) => x.from?.no === no && !x.from.burnt && !isHeld(x, cuts)).length);
    return {
      parts: this.spares.offers(this.recut?.leftovers?.() ?? NO_SPARES, this.spareLots(), (r) => { const p = this.prints?.rows[r]; return p ? facesOf(p.one) : '?'; }, loadTapes(safeStorage()), lot.key, loose),
      lot: mark, thick: lot.thick, mats: lot.mats, size: [rows[row]!.size[0], rows[row]!.size[1]], turn: v.turns.get(row) ?? turn, board: { length, width, kerf, trim }, laid,
      typed: (v.scraps.get(lot.key) ?? []).map((b) => ({ length: b.length, width: b.width, n: b.count, spoken: mine.filter((x) => x.scrap && !x.from && !isHeld(x, cuts) && Math.abs(x.scrap.length - b.length) < SAME && Math.abs(x.scrap.width - b.width) < SAME).length })),
      rests: mine.filter((x) => isHeld(x, cuts) && !this.tidied.has(x.no)).flatMap((x) => x.rest.flatMap((r, rest) => (offcutsOf({ rest: [r] }, this.unit).length && !this.unused.has([x.no, ...r.map((n) => Math.round(10 * n))].join(' ')) ? [{ no: x.no, rest, length: r[2], width: r[3], kerf: x.board.kerf, over: top(x) }] : []))),
    };
  }
  /** 그 장에서 이 줄의 판은 뒤집어 놓아야 하나: 먼저 놓인 판에서 위를 보는 면과 견준다. pieces가 없으면(앞뒤가 같은 재질) 언제나 아니다 */
  private topOf(row: number, pieces: Pieces | undefined): (x: LaidSheet) => boolean {
    if (!pieces) return () => false;
    const { rows } = this.list!;
    const at = new Map(pieces.rows.flatMap(({ count }, r) => Array.from({ length: count }, (_, k) => [pieces.id(r, k).at, r] as const)));
    return ({ spots }) => {
      const s = spots.find((p) => at.has(p.at));
      if (!s) return false;
      const up = [...rows[at.get(s.at)!]!.mats];
      if (s.match?.over ?? s.over) up.reverse();
      return up.join('\n') !== rows[row]!.mats.join('\n');
    };
  }
  /** 621차: 다시 만들 장에 쓴 토막이 「남은 토막부터 쓰기」의 것이면 그 칸에서 뺄 수 있게 적어 둔다 */
  lent(no: number, row: number, size: readonly [number, number]): void {
    this.typedNos.set(no, { key: this.lotOf.get(row)!, size: [...size] });
  }
  /** 621차: 무늬를 이을 묶음들 */
  asksNow(): readonly MatchAsk[] {
    return this.host.match?.()?.asks() ?? [];
  }
  /** 방금 자른 부품이 든 장: 사람이 풀어 두었어도 다시 굳는다 */
  touch(keys: ReadonlySet<string>): void {
    const plan = this.now();
    if (!plan) return;
    const { nth } = this.seat(plan);
    for (const { sheet } of ordered(plan)) if (sheet.hand === 'off' && sheet.pieces.some((p) => keys.has(keyOf(p.row, nth.get(p)!)))) delete sheet.hand;
  }
  /** 적어 둔 배치가 없어졌다(되돌렸거나 모두 지웠다): 굳은 것이 없다 */
  loosen(): void {
    const [plan, desk] = [this.now(), this.desk()];
    if (plan && desk) this.release(plan, desk);
  }
  /** 이미 자른 부품이 들었어도 굳지 않은 것으로 둔다: 어느 원판에서 잘랐는지 모른다. 601차에 적은 그 배치면 true */
  private release(plan: NestPlan, { pieces, done }: { pieces: Pieces; done: KeptDone }): boolean {
    // 601차에 표시만 적어 둔 파일: 그때 본 배치 그대로면 표시한 부품이 든 원판이 자르던 원판이다
    if (!done.laid && !!done.plan && done.plan === this.boardsOf()?.sign) return true;
    const { of } = readMarks(done, pieces);
    const { nth } = this.seat(plan);
    for (const { sheet } of ordered(plan)) {
      if (sheet.laid && done.laid) continue;
      if (sheet.pieces.some((p) => of.has(keyOf(p.row, nth.get(p)!)))) sheet.hand = 'off';
      else delete sheet.hand;
    }
    return false;
  }
  /** 굳은 장들 */
  private locks(plan: NestPlan): Set<NestSheet> {
    const desk = this.desk();
    if (!desk) return new Set();
    const { of } = readMarks(desk.done, desk.pieces);
    const { nth } = this.seat(plan);
    return new Set(plan.groups.flatMap((g) => g.sheets).filter(({ hand, laid, pieces }) => hand === 'on' || (hand !== 'off' && (laid?.used.some((s) => s.gone) || (of.size > 0 && pieces.some((p) => of.has(keyOf(p.row, nth.get(p)!))))))));
  }
  /** 적어 둔 굳은 장마다 부품이 없어진 자리들 */
  private holes(): { no: number; free: NestPlace[] }[] {
    const desk = this.desk();
    if (!desk?.done.laid) return [];
    const cuts = cutKeys(desk.done);
    return this.revived(desk.done.laid.sheets.filter((x) => isHeld(x, cuts)), desk, this.use()).seated.flatMap(({ of, free }) => (free.length ? [{ no: of.no, free }] : []));
  }
  /** 613차: 굳은 장마다 자르고 남는 토막. 옮겨 적은 장의 것은 이미 「남은 토막부터 쓰기」에 있다 */
  private rests(): HeldRest[] {
    const desk = this.desk();
    if (!desk?.done.laid) return [];
    const cuts = cutKeys(desk.done);
    return sparesOf(this.revived(desk.done.laid.sheets.filter((x) => isHeld(x, cuts)), desk, this.use()).list, this.unit, () => false).all.filter((x) => !this.tidied.has(x.no));
  }
  private usable({ no, mark }: HeldRest): boolean {
    return !this.tidied.has(no) && !this.unused.has(mark);
  }
  /** 굳은 장의 빈 자리나 남는 토막에 앉힌 장이면, 그 굳은 장에서 위를 보는 면이 새로 앉힌 묶음과 다른가 */
  private flipped({ mats }: NestPlan['groups'][number], { scrap }: NestSheet, held: readonly { sheet: NestSheet }[], rows: readonly PlateRow[]): boolean {
    const k = /^[@+](\d+) /.exec(scrap?.part ?? '')?.[1];
    const { pieces: [p], laid } = k === undefined ? { pieces: [] as NestPiece[], laid: undefined } : held[Number(k)]!.sheet;
    if (!p) return false;
    const top = [...rows[p.row]!.mats];
    if (isOver(laid!.over, p)) top.reverse();
    return top.some((m, i) => m !== mats[i]);
  }
  private holeSaid(l: readonly NestPlace[]): string {
    return l.map((p) => `${this.len(p.dx)} × ${this.len(p.dy)}`).join(', ');
  }
  /** 아직 어느 장에도 없는, 자르지 않은 부품의 수. 앉힌 뒤에 표시를 푼 것도 센다 */
  loose(): number {
    const [plan, desk] = [this.now(), this.desk()];
    if (!plan || !desk) return 0;
    const { nth } = this.seat(plan);
    const at = new Set(plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces.map((p) => keyOf(p.row, nth.get(p)!)))));
    const { of } = readMarks(desk.done, desk.pieces);
    const all = this.rows.reduce((s, r, row) => s + (r.bar ? 0 : Array.from({ length: desk.pieces.rows[row]!.count }, (_, k) => k).filter((k) => !at.has(keyOf(row, k)) && !of.has(keyOf(row, k)) && !this.skipped.has(desk.pieces.id(row, k).at)).length), 0);
    return Math.max(0, all - plan.left.reduce((s, x) => s + x.count, 0));
  }
  /** 굳은 원판의 빈 자리에도(613차: 또는 남는 토막에) 앉힌다(이번만) */
  refill(what: 'fill' | 'spare' = 'fill'): Promise<boolean> {
    const was = this[what];
    this[what] = true;
    return this.begin().finally(() => (this[what] = was));
  }
  /** 613차: 굳은 원판에 쓸 수 있는 남는 토막의 수 */
  restsLeft(): number {
    return this.rests().filter((x) => this.usable(x)).length;
  }

  /** 570차: 이 배치대로 자른 뒤의 토막으로 칸을 고친다: 쓴 토막은 빼고, 새로 남는 것은 더한다(칸에 맞게 조금 줄여 적는다) */
  private keep(plan: NestPlan): void {
    const comma = this.comma();
    const [per, digits] = this.unit === 'in' ? [25.4, 3] : [1, 1];
    const locks = this.locks(plan);
    let made = 0;
    for (const { sheets, key = '' } of plan.groups) {
      const at = this.lots.findIndex((x) => x.key === key);
      if (at < 0) continue;
      const list = (this.scraps.get(key) ?? []).filter((b) => !blank(b));
      const same = (l: number, w: number): ScrapBox | undefined => list.find((b) => SIDES.every((f) => Math.abs((nestLength(f, b[f], this.unit, comma) ?? NaN) - (f === 'length' ? l : w)) < 0.06));
      // 배치한 뒤에 칸을 고쳤을 수 있다: 수로 읽히지 않으면 없는 것으로 친다
      const add = (b: ScrapBox, by: number): void => {
        const has = b.count.normalize('NFKC').trim();
        b.count = String(Math.max(0, (/^\d+$/.test(has) ? Number(has) : 0) + by));
      };
      for (const { scrap, laid } of sheets) {
        // 602차: 굳은 토막은 이미 뺐다
        const b = scrap && !scrap.part && !laid && same(scrap.length, scrap.width);
        if (b) add(b, -1);
      }
      for (const sheet of sheets)
        for (const { length, width } of this.tidied.has(sheet.no ?? 0) ? [] : offcutsOf(sheet, this.unit)) {
          const [l, w] = [length, width].map((mm) => Math.floor((mm / per) * 10 ** digits + 1e-3) / 10 ** digits) as [number, number];
          made++;
          const b = same(l * per, w * per);
          if (b) add(b, 1);
          else list.push({ length: num(l, digits, comma), width: num(w, digits, comma), count: '1' });
        }
      this.scraps.set(key, list.filter((b) => b.count !== '0'));
      this.scrapsShown = Math.max(this.scrapsShown, at + 1);
    }
    for (const { sheet, no } of ordered(plan)) if (locks.has(sheet)) this.tidied.add(no);
    this.typedNos.clear();
    if (!this.burnt) this.spares.spend(plan);
    this.kept = this.scrapsOpen = true;
    this.said = [[`토막 ${fmtCount(made)}장을 「남은 토막부터 쓰기」에 적었습니다. 이 배치대로 자른 다음, 다른 부품을 앉힐 때 쓰세요.`]];
    this.host.show();
    this.body?.querySelector<HTMLElement>('.nest-scraps > summary')?.focus();
  }

  /** 596차: 이 배치로 켰다: 쓴 남은 부품을 기억해 다음부터 뺀다. 배치도의 번호대로 잘랐으므로, 저장하거나 인쇄하지 않았어도 번호와 개수를 뽑은 것으로 기억한다(다음 판에서 이미 자른 것이 된다) */
  private burn(plan: NestPlan): void {
    const all = this.spares.whose(plan).size;
    const lost = this.spares.burn(plan, this.kept);
    this.host.owners?.()?.pinParts?.();
    this.burnt = this.scrapsOpen = true;
    this.said = [
      ...(all > lost ? [[`재료로 쓴 남은 부품 ${fmtCount(all - lost)}장을 기억했습니다. 다음에 이 파일을 열어도 고르는 칸에 나오지 않습니다. 「남은 토막부터 쓰기」에서 되돌릴 수 있습니다.`]] : []),
      ...(lost ? [[`번호를 뽑은 적이 없는 남은 부품 ${fmtCount(lost)}장은 이 파일을 열어 둔 동안만 뺍니다.`]] : []),
    ];
    this.host.show();
    this.body?.querySelector<HTMLElement>('.nest-csv')?.focus({ preventScroll: true });
  }

  /** 잘못 친 칸을 알리고 그 칸으로 */
  private refuse(form: HTMLElement, { field, lot, scrap, spare, why }: Wrong): void {
    if (lot !== undefined) {
      // 접혀 있거나 아직 펴지 않은 묶음이면 편다
      const own = scrap === undefined && spare === undefined;
      this[own ? 'open' : 'scrapsOpen'] = true;
      if (lot >= this[own ? 'lotsShown' : 'scrapsShown']) {
        this[own ? 'lotsShown' : 'scrapsShown'] = lot + 1;
        this.host.show();
        form = this.body!.querySelector('form')!;
      }
      form.querySelector<HTMLDetailsElement>(own ? '.nest-own' : '.nest-scraps')!.open = true;
    }
    const input = form.querySelector<HTMLInputElement>(`[data-nest="${spare !== undefined ? `spare-${spare}` : lot === undefined ? field : scrap === undefined ? `${field}-${lot}` : `scrap-${field}-${lot}-${scrap}`}"]`)!;
    const error = form.querySelector<HTMLElement>('.nest-error')!;
    error.replaceChildren(why);
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', error.id);
    input.focus();
    input.select();
  }

  // ───────────────────────── 화면 ─────────────────────────

  render(body: HTMLElement): void {
    // 575차: 재단 크기나 고른 부품(578차), 남는 부품(595차)이 바뀌었으면 앞 배치는 맞지 않는다
    const now = this.use();
    if ((this.plan || this.job) && this.rows !== now) {
      this.stop();
      this.plan = this.last = null;
      this.said = [];
    }
    const busy = !!this.job;
    const form = h('form', { class: 'nest-form', novalidate: true });
    const error = h('p', { class: 'nest-error', id: this.host.way ? 'pool-nest-error' : 'nest-error', role: 'alert', hidden: true });
    const cell = (id: string, name: string, placeholder: string | null, value: string, set: (v: string) => void): HTMLElement => {
      const input = h('input', { type: 'text', class: 'nest-input', 'data-nest': id, placeholder, autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go' });
      input.value = value;
      // 셈하는 동안에도 초점은 그대로 둔다
      input.readOnly = busy;
      input.addEventListener('input', () => {
        set(input.value);
        // 고쳐 치면 앞 까닭은 거둔다
        if (error.hidden) return;
        error.hidden = true;
        for (const x of form.querySelectorAll('[aria-invalid]')) {
          x.removeAttribute('aria-invalid');
          x.removeAttribute('aria-describedby');
        }
      });
      return h('label', { class: 'nest-field' }, h('span', {}, name), input);
    };
    const box = (f: Field, value: string, set: (v: string) => void, lot?: number): HTMLElement => cell(lot === undefined ? f : `${f}-${lot}`, label(f, this.unit), lot === undefined ? null : this.typed[f], value, set);
    const all = FIELDS.map((f) =>
      box(f, this.typed[f], (v) => {
        this.typed[f] = v;
        for (const x of form.querySelectorAll<HTMLInputElement>(`[data-nest^="${f}-"]`)) x.placeholder = v;
      }),
    );
    const turn = h('input', { type: 'checkbox' });
    turn.checked = this.turn;
    turn.disabled = busy;
    turn.addEventListener('change', () => (this.turn = turn.checked));
    // 셈하는 동안에는 같은 자리가 취소 단추(키보드 초점이 그 자리에 남는다)
    const go = h('button', { class: `mini-btn ${busy ? 'nest-stop' : 'nest-go'}`, type: busy ? 'button' : 'submit' }, busy ? '취소' : '배치하기');
    if (busy)
      go.addEventListener('click', () => {
        this.stop();
        this.host.show();
      });
    const first = busy ? null : h('button', { class: 'mini-btn nest-first', type: 'button' }, '처음 값으로');
    first?.addEventListener('click', () => this.reset());
    form.append(h('div', { class: 'nest-fields' }, ...all), h('label', { class: 'prow opt' }, turn, h('span', { class: 'name' }, '부품을 90° 돌려도 됨(결이 없는 판)')), ...(this.split() ? [this.lotForm(box, busy)] : []), ...(this.keys.length > 1 ? [this.turnForm(busy)] : []), ...this.matchForm(busy), ...(this.lots.length ? [this.scrapForm(cell, busy)] : []), ...this.holeForm(busy), ...this.restForm(busy), error, h('div', { class: 'file-acts' }, go, first));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!busy) void this.start(form);
    });
    const { plan } = this;
    const status = h('p', { class: 'cmp-status', role: 'status' });
    if (busy) status.textContent = plan ? '배치 DXF를 만드는 중…' : '원판에 앉히는 중…';
    else if (this.cleared) status.textContent = '처음 값으로 되돌렸습니다. 배치하면 이 값을 기억합니다.';
    else if (this.failed) status.textContent = '배치하지 못했습니다. 값을 바꿔 다시 해 보세요.';
    else if (plan) status.textContent = plan.sheets ? `${this.from(plan).size ? this.sum(plan) : plan.scraps ? `남은 토막 ${fmtCount(plan.scraps)}장과 새 원판 ${fmtCount(plan.sheets - plan.scraps)}장에 부품 ${fmtCount(plan.count)}개` : `원판 ${fmtCount(plan.sheets)}장에 부품 ${fmtCount(plan.count)}개`} · 쓴 넓이 ${fmtNum(100 * plan.share, 0)} %` : '원판에 앉힐 수 있는 부품이 없습니다.';
    this.body = h(
      'div',
      { class: 'nest' },
      hint('톱으로 한쪽 끝에서 다른 쪽 끝까지 곧게 자르는 배치입니다. 부품을 감싸는 네모로 앉히고, 두께와 재질이 같은 부품끼리 한 원판에 놓습니다.'),
      hint('처음 값은 흔한 크기로 정해 둔 것입니다. 쓰는 원판과 톱에 맞게 고치세요. 결은 원판의 길이 방향이고 부품의 긴 쪽을 결에 맞춥니다.'),
      hint('배치에 쓴 값은 이 브라우저에 기억해 두고 다음에도 씁니다.'),
      ...(this.recut?.notice() ?? []),
      form,
      status,
      plan ? this.result(plan) : null,
    );
    body.append(groupSection(this.host.way ? '모아서 원판에 앉히기' : '원판에 앉히기', this.body));
    this.say();
  }

  /** 602차: 굳은 원판에서 부품이 없어진 자리에 새 부품을 앉힐지 */
  private holeForm(busy: boolean): HTMLElement[] {
    const holes = this.holes();
    if (!holes.length) return [];
    const box = h('input', { type: 'checkbox', class: 'nest-fill' });
    box.checked = this.fill;
    box.disabled = busy;
    box.addEventListener('change', () => (this.fill = box.checked));
    const { name: unit } = plainUnit(this.d.units);
    return [
      h('div', { class: 'nest-holes', role: 'group', 'aria-label': '굳은 원판의 빈 자리' },
        h('p', { class: 'hint', 'data-i18n-skip': '' }, ...mixNodes(mix`굳은 원판에서 부품이 없어진 자리: ${F(holes.map(({ no, free }) => mixText([`${no}번 원판의 빈 자리 ${this.holeSaid(free)} ${unit}`])).join(' · '))}`)),
        h('label', { class: 'prow opt' }, box, h('span', { class: 'name' }, '그 자리에도 새 부품을 앉히기'))),
    ];
  }

  /** 613차: 굳은 원판에서 자르고 남는 토막부터 쓸지 */
  private restForm(busy: boolean): HTMLElement[] {
    const all = this.rests();
    if (!all.length) return [];
    const { name: unit } = plainUnit(this.d.units);
    const check = (cls: string, on: boolean, name: string | Mixed, set: (on: boolean) => void): HTMLElement => {
      const x = h('input', { type: 'checkbox', class: cls });
      [x.checked, x.disabled] = [on, busy];
      x.addEventListener('change', () => set(x.checked));
      return h('label', { class: 'prow opt' }, x, typeof name === 'string' ? h('span', { class: 'name' }, name) : h('span', { class: 'name', 'data-i18n-skip': '' }, ...mixNodes(name)));
    };
    const list = h('div', { class: 'nest-rest-list', hidden: !this.spare });
    const add = (k: number): HTMLElement => {
      const { no, size, mark } = all[k]!;
      const row = check('nest-rest-on', !this.unused.has(mark), [`${no}번 원판에서 남는 토막 ${this.len(size[0])} × ${this.len(size[1])} ${unit}`], (on) => void this.unused[on ? 'delete' : 'add'](mark));
      list.insertBefore(row, list.querySelector(':scope > .more-btn'));
      return row;
    };
    list.append(hint('이미 다른 데 썼거나 버린 토막은 표시를 푸세요. 앉힌 부품은 그 원판의 것이 되고, 켜는 차례는 앞의 걸음에 이어서 나옵니다.'));
    const to = Math.min(this.restsShown, all.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(all.length, to, LOTS, (from, end) => {
      this.restsShown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) list.append(more);
    return [h('div', { class: 'nest-holes nest-rests-on', role: 'group', 'aria-label': '굳은 원판의 남는 토막' }, check('nest-spare', this.spare, `굳은 원판에서 자르고 남는 토막 ${fmtCount(all.length)}장부터 쓰기`, (on) => { this.spare = on; list.hidden = !on; }), list)];
  }

  /** 611차: 나란한 문짝의 무늬 잇기 */
  private matchForm(busy: boolean): HTMLElement[] {
    const { host } = this;
    const own = host.match?.();
    // 판이 둘은 있어야 이을 것이 있다
    if (!host.match || this.list!.rows.reduce((n, r) => n + (r.bar ? 0 : r.count), 0) < 2 || (!host.wantMatch && !own?.count && !own?.can)) return [];
    const box = h('div');
    const el = h('details', { class: 'nest-turns nest-match', open: this.matchOpen }, h('summary', {}, own?.count ? `나란한 문짝의 무늬 잇기 · 묶음 ${fmtCount(own.count)}개` : '나란한 문짝의 무늬 잇기'), box);
    const fill = (): void => {
      if (own) own.render(box, busy);
      else host.wantMatch?.();
    };
    if (this.matchOpen) fill();
    el.addEventListener('toggle', () => {
      const first = el.open && !this.matchOpen;
      this.matchOpen = el.open;
      if (first && !box.childNodes.length) fill();
    });
    return [el];
  }

  /** 566차: 묶음마다 다른 원판 */
  private lotForm(box: (f: Field, value: string, set: (v: string) => void, lot: number) => HTMLElement, busy: boolean): HTMLElement {
    const { lots } = this;
    const head = h('summary');
    const count = (): void => {
      const n = lots.reduce((s, { key }) => s + (filled(this.own.get(key)!) ? 1 : 0), 0);
      head.textContent = n ? `묶음마다 다른 원판 · ${fmtCount(n)}개 고침` : '묶음마다 다른 원판';
    };
    count();
    const el = h('details', { class: 'nest-own', open: this.open }, head, hint('두께와 재질이 다른 묶음에 다른 원판이나 톱날을 쓸 때 고칩니다. 비워 둔 칸은 위의 「원판 길이」·「원판 폭」·「톱날 폭」·「가장자리 여유」 값을 따릅니다.'));
    el.addEventListener('toggle', () => (this.open = el.open));
    const add = (k: number): HTMLElement => {
      const { key } = lots[k]!;
      const o = this.own.get(key)!;
      const set = (f: Field) => (v: string): void => {
        o[f] = v;
        count();
      };
      const turn = h('select', { class: 'nest-input', 'data-nest': `turn-${k}` }, ...([['', '위와 같음'], ['1', '돌려도 됨'], ['0', '결을 지킴']] as const).map(([value, name]) => h('option', { value }, name)));
      turn.value = o.turn;
      turn.disabled = busy;
      turn.addEventListener('change', () => {
        o.turn = turn.value as OwnBoard['turn'];
        count();
      });
      const row = h(
        'fieldset',
        { class: 'nest-lot' },
        h('legend', { 'data-i18n-skip': '' }, ...mixNodes(this.what(lots[k]!))),
        h('div', { class: 'nest-fields' }, ...FIELDS.map((f) => box(f, o[f], set(f), k)), h('label', { class: 'nest-field' }, h('span', {}, '90° 돌리기'), turn)),
      );
      el.insertBefore(row, el.querySelector(':scope > .more-btn'));
      return row;
    };
    const to = Math.min(this.lotsShown, lots.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(lots.length, to, LOTS, (from, end) => {
      this.lotsShown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) el.append(more);
    return el;
  }

  /** 568차: 부품마다 90° 돌리기 */
  private turnForm(busy: boolean): HTMLElement {
    const { keys, turns } = this;
    const rows = this.edges.rows(this.list!.rows);
    const head = h('summary');
    const count = (): void => {
      const n = keys.reduce((s, k) => s + (turns.has(k) ? 1 : 0), 0);
      head.textContent = n ? `부품마다 90° 돌리기 · ${fmtCount(n)}개 고침` : '부품마다 90° 돌리기';
    };
    count();
    const el = h('details', { class: 'nest-turns', open: this.turnsOpen }, head, hint('결이 상관없는 부품만 돌려도 되게 하거나, 돌리면 안 되는 부품만 결을 지키게 합니다. 여기서 고른 것은 이 파일의 것으로 이 브라우저에 기억합니다.'), ...(rows.some((r) => r.cross) ? [hint('크기를 바꾸며 긴 쪽이 바뀐 부품은 처음의 결을 지키게 짧은 쪽을 결에 맞춥니다.')] : []));
    el.addEventListener('toggle', () => (this.turnsOpen = el.open));
    const add = (k: number): HTMLElement => {
      const pick = h('select', { class: 'nest-input', 'data-nest': `part-${k}` }, ...([['', '위와 같음'], ['1', '돌려도 됨'], ['0', '결을 지킴'], ['2', rows[k]!.cross ? '긴 쪽을 결에 맞춤' : '짧은 쪽을 결에 맞춤']] as const).map(([value, name]) => h('option', { value }, name)));
      pick.value = turns.get(keys[k]!) ?? '';
      pick.disabled = busy;
      pick.addEventListener('change', () => {
        if (pick.value) turns.set(keys[k]!, pick.value as TurnPick);
        else turns.delete(keys[k]!);
        this.host.turned?.();
        count();
      });
      const row = h('label', { class: 'nest-turn' }, h('span', { 'data-i18n-skip': '' }, ...mixNodes(joinMixed([mix`${F(noTextOf(rows, k))}. ${title(rows[k]!)}`, this.area(rows, k)]))), pick);
      el.insertBefore(row, el.querySelector(':scope > .more-btn'));
      return row;
    };
    const to = Math.min(this.turnsShown, keys.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(keys.length, to, TURNS, (from, end) => {
      this.turnsShown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) el.append(more);
    return el;
  }

  /** 595차: 남은 부품을 쓴 배치의 장수 */
  private sum(plan: NestPlan): string {
    const parts = this.from(plan).size;
    const [scraps, fresh] = [plan.scraps! - parts, plan.sheets - plan.scraps!];
    return scraps ? `남은 부품 ${fmtCount(parts)}장, 남은 토막 ${fmtCount(scraps)}장, 새 원판 ${fmtCount(fresh)}장에 부품 ${fmtCount(plan.count)}개` : `남은 부품 ${fmtCount(parts)}장과 새 원판 ${fmtCount(fresh)}장에 부품 ${fmtCount(plan.count)}개`;
  }

  /** 569차: 남은 토막부터 쓰기 */
  private scrapForm(cell: (id: string, name: string, placeholder: string | null, value: string, set: (v: string) => void) => HTMLElement, busy: boolean): HTMLElement {
    const { lots } = this;
    const head = h('summary');
    const count = (): void => {
      const n = lots.reduce((s, { key }) => s + (this.scraps.get(key) ?? []).filter((b) => !blank(b)).length, this.spares.chosen);
      head.textContent = n ? `남은 토막부터 쓰기 · ${fmtCount(n)}갈래` : '남은 토막부터 쓰기';
    };
    count();
    const tail = this.spares.tail(busy, () => {
      this.host.show();
      this.body?.querySelector<HTMLElement>('.nest-spare-all')?.focus({ preventScroll: true });
    }, () => {
      // 이 배치에 쓴 것을 모두 되돌렸으면 다시 켰다고 할 수 있다
      if (this.plan && !this.spares.burning(this.plan)) [this.burnt, this.said] = [false, []];
      this.host.show();
      (this.body?.querySelector<HTMLElement>('.nest-unburn') ?? this.body?.querySelector<HTMLElement>('.nest-spare-all'))?.focus({ preventScroll: true });
    });
    const el = h('details', { class: 'nest-scraps', open: this.scrapsOpen }, head, ...tail, hint('가진 토막의 크기와 장수를 적으면 그 토막부터 앉히고 모자라는 만큼만 새 원판을 씁니다. 토막의 길이는 결 방향이고, 톱날 폭과 가장자리 여유는 원판과 같습니다. 토막은 자르면 없어지므로 기억하지 않고 이 파일을 열어 둔 동안만 씁니다.'));
    el.addEventListener('toggle', () => (this.scrapsOpen = el.open));
    const add = (k: number): HTMLElement => {
      const { key } = lots[k]!;
      const list = this.scraps.get(key) ?? [];
      this.scraps.set(key, list);
      const rows = h('div');
      const plus = h('button', { class: 'mini-btn nest-more', type: 'button' }, '토막 더하기');
      plus.disabled = busy;
      const draw = (): void => {
        rows.replaceChildren(
          ...list.map((b, i) => {
            const set = (f: keyof ScrapBox) => (v: string): void => {
              b[f] = v;
              count();
            };
            const id = (f: keyof ScrapBox): string => `scrap-${f}-${k}-${i}`;
            const del = h('button', { class: 'mini-btn nest-del', type: 'button', 'aria-label': `토막 ${fmtCount(i + 1)} 지우기` }, '지우기');
            del.disabled = busy;
            del.addEventListener('click', () => {
              list.splice(i, 1);
              count();
              draw();
              // 지운 자리의 다음 줄로, 없으면 더하는 단추로
              (rows.children[i]?.querySelector<HTMLElement>('.nest-del') ?? plus).focus();
            });
            return h('div', { class: 'nest-scrap-row', role: 'group', 'aria-label': `토막 ${fmtCount(i + 1)}` }, cell(id('length'), `길이(${this.unit})`, null, b.length, set('length')), cell(id('width'), `폭(${this.unit})`, null, b.width, set('width')), cell(id('count'), '장수', null, b.count, set('count')), del);
          }),
        );
      };
      plus.addEventListener('click', () => {
        list.push({ length: '', width: '', count: '1' });
        draw();
        rows.lastElementChild!.querySelector('input')!.focus();
      });
      draw();
      const spares = this.spares.form(key, busy, (l, w) => `${this.len(l)} × ${this.len(w)} ${plainUnit(this.d.units).name}`, count, (id, value, set) => cell(id, '쓸 장수', null, value, set));
      const row = h('fieldset', { class: 'nest-lot' }, h('legend', { 'data-i18n-skip': '' }, ...mixNodes(this.what(lots[k]!))), spares, rows, plus);
      el.insertBefore(row, el.querySelector(':scope > .more-btn'));
      return row;
    };
    const to = Math.min(this.scrapsShown, lots.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(lots.length, to, LOTS, (from, end) => {
      this.scrapsShown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) el.append(more);
    return el;
  }

  /** 파일 단위로 적은 길이 */
  private len(mm: number): string {
    const { per } = plainUnit(this.d.units);
    return fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
  }
  /** 부품의 크기. 575차: 테이프의 두께를 넣었으면 재단 크기인지 마감 크기인지 */
  private area(rows: readonly PlateRow[], row: number): Mixed {
    const [l, w] = rows[row]!.size;
    const { per, name } = plainUnit(this.d.units);
    const cut = this.edges.cut(row);
    // 재단 크기는 테이프의 두께가 0.45 같을 수 있어 한 자리 더
    const n = (mm: number): string => fmtNum(mm / per, (cut && !('why' in cut) ? 2 : 1) + Math.ceil(Math.log10(per)));
    const said = `${n(l)} × ${n(w)} ${name}`;
    return [!cut ? said : 'why' in cut ? `마감 ${said}` : `재단 ${said}`];
  }
  /** 묶음의 두께와 재질 */
  private what(g: Pick<NestLot, 'thick' | 'mats'>): Mixed {
    return joinMixed([[`두께 ${this.len(g.thick)} ${plainUnit(this.d.units).name}`], ...(g.mats.length ? [mix`재질 ${joinMixed(g.mats.map((x) => [nameText(x)]), ', ')}`] : [])]);
  }

  private result(plan: NestPlan): HTMLElement {
    const { edges } = this;
    const skip = { 'data-i18n-skip': '' };
    const out = h('div', { class: 'nest-out' });
    const offcuts = this.offcuts(plan);
    if (plan.sheets) {
      out.append(
        h('ul', { class: 'nest-lots', ...skip }, ...plan.groups.map((g) => h('li', {}, ...mixNodes(joinMixed([this.what(g), ...this.sheetsOf(plan, g)]))))),
        hint('어림한 배치입니다. 다르게 앉히면 원판이 더 적게 들 수도 있습니다.'),
        ...(edges.cutting ? [hint('엣지 테이프의 두께를 뺀 재단 크기로 앉혔습니다.')] : []),
        ...(edges.lost ? [hint('재단 크기를 셈하지 못한 부품은 마감 크기로 앉혔습니다. 배치 DXF에는 자르는 윤곽 없이 마감 윤곽만 도면층 FINISH에 둡니다.')] : []),
        hint(this.restSaid(offcuts)),
        ...(this.from(plan).size ? [hint(this.savedSaid(plan))] : []),
        ...this.heldNotes(plan),
        ...this.matchNotes(plan),
        ...(this.host.said?.(plan, this.alone) ?? []),
        ...(this.without !== null && !this.from(plan).size ? [hint('고른 남은 부품은 쓰지 않았습니다. 드는 부품이 없거나, 쓰면 새 원판이 더 듭니다.')] : []),
        ...(this.asked && !plan.groups.some((g) => g.sheets.some((s) => s.scrap && !s.laid && !this.from(plan).has(s))) ? [hint('적은 토막은 쓰지 않았습니다. 토막에 드는 부품이 없거나, 토막을 쓰면 새 원판이 더 듭니다.')] : []),
        ...(plan.groups.some((g) => g.sheets.some((s) => !s.scrap && sizeOf(g, s).width > sizeOf(g, s).length)) ? [hint('폭이 길이보다 긴 원판이 있습니다. 결은 짧은 쪽인 길이 방향이고, 배치도에서는 가로입니다.')] : []),
        ...(plan.groups.some((g) => g.sheets.some(({ scrap: b }) => b && b.width > b.length)) ? [hint('폭이 길이보다 긴 토막이 있습니다. 결은 짧은 쪽인 길이 방향이고, 배치도에서는 가로입니다.')] : []),
      );
      const acts = h('div', { class: 'file-acts' });
      for (const [text, run, cls] of [['배치 DXF 저장', () => void this.saveDxf(plan), 'nest-dxf'], ['배치 CSV 받기', () => this.saveCsv(plan), 'nest-csv'], ...(offcuts && !this.kept ? [['남는 토막을 옮겨 적기', () => this.keep(plan), 'nest-keep'] as const] : []), ...(this.spares.whose(plan).size && !this.burnt ? [['이 배치로 켰습니다', () => this.burn(plan), 'nest-burn'] as const] : [])] as const) {
        const b = h('button', { class: `mini-btn ${cls}` }, text);
        b.addEventListener('click', run);
        acts.append(b);
      }
      if (this.spares.whose(plan).size && !this.burnt) out.append(hint('이 배치대로 자른 뒤 「이 배치로 켰습니다」를 누르면 재료로 쓴 남은 부품을 기억해 다음부터 뺍니다. 누르지 않으면 다음에 열었을 때 다시 남은 부품으로 나옵니다.'));
      out.append(acts, h('div', { class: 'nest-said', role: 'status', ...skip }));
    }
    if (plan.left.length) {
      const ul = h('ul', { class: 'nest-left', ...skip });
      const { head, one } = this.lefts(plan);
      const add = (k: number): HTMLElement => {
        const li = one(k);
        ul.append(li);
        return li;
      };
      const to = Math.min(this.leftShown, plan.left.length);
      for (let k = 0; k < to; k++) add(k);
      out.append(...head, ul);
      const more = moreBtn(plan.left.length, to, LEFT, (from, end) => {
        this.leftShown = end;
        const first = add(from);
        for (let k = from + 1; k < end; k++) add(k);
        return first;
      });
      if (more) out.append(more);
    }
    if (!plan.sheets) return out;
    out.append(this.sawForm(plan), this.routeForm());
    const ul = h('ul', { class: 'nest-sheets' });
    const one = this.boards(plan, !!this.desk());
    const add = (k: number): HTMLElement => {
      const li = one(k);
      ul.append(li);
      return li;
    };
    const to = Math.min(this.shown, plan.sheets);
    for (let k = 0; k < to; k++) add(k);
    out.append(ul);
    const more = moreBtn(plan.sheets, to, SHEETS, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    if (more) out.append(more);
    out.append(
      hint('배치도의 번호는 「부품」 목록의 번호이고, 점선은 끝까지 자르는 자리입니다.'),
      ...(this.seats(plan) && !this.host.way ? [hint(this.runs(plan) ? UNITS_RUN : UNITS)] : []),
      ...(edges.chosen.size ? [hint('굵은 선은 엣지로 고른 재질의 변입니다.')] : []),
      ...(this.from(plan).size ? [hint(DEAD), hint('남은 부품의 쓸 수 있는 자리는 배치 DXF의 도면층 USABLE에 둡니다. 그 밖에는 구멍이나 홈이 있습니다.')] : []),
      ...(plan.scraps ? [hint('남은 토막은 배치도의 테두리가 굵고, 배치 DXF에서는 테두리를 도면층 SCRAP에 둡니다.')] : []),
      ...(plan.groups.some((g) => g.sheets.some((s) => s.laid?.used.length)) ? [hint('굳은 원판에서 빗금 친 자리는 이미 잘라 냈거나 못 쓰거나, 숨긴 부품의 자리입니다. 배치 DXF에서는 도면층 USED에 둡니다.')] : []),
      ...(offcuts ? [hint('자르고 남는 토막은 배치도에서 칠하지 않은 네모에 크기를 기울여 적고, 배치 DXF에서는 도면층 LEFTOVER에 둡니다. 배치 CSV에서는 끝에 번호와 개수를 비워 적습니다.')] : []),
      hint('배치 DXF에는 원판의 테두리를 도면층 SHEET에 따로 둡니다. 앞뒤 재질이 다른 부품은 같은 재질이 위로 오게 뒤집어 놓습니다.'),
    );
    return out;
  }

  // 591차: 화면과 인쇄가 같은 글과 그림을 쓴다

  /** 원판을 따로 준 묶음이 있거나 토막을 썼으면 저마다의 크기 */
  private boardOf(plan: NestPlan, b: Pick<NestBoard, 'length' | 'width'>): Mixed[] {
    return plan.own || plan.scraps ? [[`${this.len(b.length)} × ${this.len(b.width)} ${plainUnit(this.d.units).name}`]] : [];
  }
  /** 묶음의 장수: 토막을 썼으면 토막과 새 원판을 따로 */
  private sheetsOf(plan: NestPlan, { sheets, board }: NestPlan['groups'][number]): Mixed[] {
    const fresh = freshOf(sheets);
    const parts = sheets.reduce((n, s) => n + (s.scrap?.part ? 1 : 0), 0);
    const scraps = sheets.length - fresh - parts;
    return [...(parts ? [[`남은 부품 ${fmtCount(parts)}장`]] : []), ...(scraps ? [[`남은 토막 ${fmtCount(scraps)}장`]] : []), ...this.bySize({ sheets, board }).flatMap(({ size, own }) => [[plan.scraps ? `새 원판 ${fmtCount(own.length)}장` : `원판 ${fmtCount(own.length)}장`], ...this.boardOf(plan, size)])];
  }
  /** 602차: 새 원판을 크기마다. 굳은 원판이 없으면 한 갈래다 */
  private bySize({ sheets, board }: Pick<NestPlan['groups'][number], 'sheets' | 'board'>): { size: Pick<NestBoard, 'length' | 'width'>; own: NestSheet[] }[] {
    const by = new Map<string, { size: Pick<NestBoard, 'length' | 'width'>; own: NestSheet[] }>([[`${board.length} ${board.width}`, { size: board, own: [] }]]);
    for (const s of sheets) {
      if (s.scrap) continue;
      const size = sizeOf({ board }, s);
      const key = `${size.length} ${size.width}`;
      if (!by.has(key)) by.set(key, { size, own: [] });
      by.get(key)!.own.push(s);
    }
    return [...by.values()].filter((x) => x.own.length);
  }
  /** 602차: 굳은 원판에 대한 말 */
  private heldNotes(plan: NestPlan): HTMLElement[] {
    const locks = this.locks(plan);
    if (!locks.size) return [];
    const nos = ordered(plan).flatMap(({ sheet, no }) => (locks.has(sheet) ? [no] : []));
    const loose = this.loose();
    return [
      h('p', { class: 'hint nest-held' }, `굳은 원판: ${nos.join(', ')}번. 자르기 시작한 원판이라 다시 배치해도 번호와 자리가 그대로이고, 나머지 부품만 새로 앉힙니다.`),
      ...(this.shifted ? [hint('굳지 않은 원판은 번호나 자리가 달라졌습니다. 앞에 인쇄한 배치도가 있으면 다시 인쇄하세요.')] : []),
      ...(loose ? [hint(`아직 앉히지 않은 부품이 ${fmtCount(loose)}개 있습니다. 「배치하기」를 누르면 굳은 원판은 그대로 두고 앉힙니다.`)] : []),
    ];
  }
  /** 595차: 남는 부품을 써서 새 원판이 얼마나 줄었나 */
  private savedSaid(plan: NestPlan): string {
    const [was, now] = [this.without ?? 0, plan.sheets - plan.scraps!];
    return now < was ? `남은 부품을 써서 새 원판이 ${fmtCount(was - now)}장 줄었습니다(${fmtCount(was)}장 → ${fmtCount(now)}장).` : `남은 부품을 써도 새 원판은 ${fmtCount(now)}장 그대로입니다.`;
  }
  private offcuts(plan: NestPlan): number {
    return plan.groups.reduce((s, g) => s + g.sheets.reduce((m, x) => m + offcutsOf(x, this.unit).length, 0), 0);
  }
  private restSaid(offcuts: number): string {
    const [short, long] = OFFCUT[this.unit].map((v) => `${v} ${this.unit}`);
    return offcuts ? `자르고 남는 토막이 ${fmtCount(offcuts)}장 있습니다. 크기는 톱날 폭과 가장자리 여유를 뺀 것이고 앞의 수가 결 방향입니다. 짧은 쪽이 ${short}보다 작거나 긴 쪽이 ${long}보다 작은 것은 적지 않습니다.` : `자르고 남는 토막 가운데 다시 쓸 만한 것은 없습니다. 짧은 쪽이 ${short}보다 작거나 긴 쪽이 ${long}보다 작은 것은 적지 않습니다.`;
  }
  /** 앉히지 못한 부품: 머리글과 줄 하나씩 */
  private lefts(plan: NestPlan): { head: HTMLElement[]; one: (k: number) => HTMLElement } {
    const { rows } = this;
    const { name: unit } = plainUnit(this.d.units);
    const room = (b: NestBoard): string[] => usable(b, { ...plan.setup, ...b }).map((v) => this.len(v));
    const seats = this.seats(plan);
    // 자리가 모두 같으면 한 번만 적는다
    const [l0, w0] = room(plan.left[0]!.board);
    const same = plan.left.every(({ board: b }) => room(b).join() === `${l0},${w0}`);
    return {
      head: [h('h4', { class: 'nest-head' }, `앉히지 못한 부품 ${fmtCount(plan.left.reduce((s, x) => s + x.count, 0))}개`), ...(same ? [hint(`가장자리 여유를 뺀 자리는 ${l0} × ${w0} ${unit}입니다.`)] : [])],
      one: (k) => {
        const { row, count, why, board } = plan.left[k]!;
        const [l, w] = room(board);
        return h('li', {}, ...mixNodes(joinMixed([mix`${F(noTextOf(rows, row))}. ${title(rows[row]!)}`, [`${fmtCount(count)}개`], ...(seats ? [[F(unitNos(seats.left.get(plan.left[k]!)!))]] : []), this.area(rows, row), [WHYS[why]], ...(same ? [] : [[`쓸 자리 ${l} × ${w} ${unit}`]])])));
      },
    };
  }
  /** 원판마다: 몇째·묶음, 그림, 든 부품의 수 */
  private boards(plan: NestPlan, /** 602차: 굳히는 단추를 둔다(인쇄에는 없다) */ lock = false, /** 612차: 인쇄할 쪽이다 */ paper = false): (k: number) => HTMLElement {
    const { rows, edges } = this;
    const { name: unit } = plainUnit(this.d.units);
    const n = (mm: number): string => this.len(mm);
    const skip = { 'data-i18n-skip': '' };
    const seats = this.seats(plan);
    const names = this.from(plan);
    const all = ordered(plan);
    const locks = this.locks(plan);
    const stacks = this.stacks(plan);
    const per = this.list!.unit === 'in' ? 25.4 : 1;
    const bold = new Map<number, PlateLoop[]>();
    const edgesOf = (row: number): PlateLoop[] => {
      let l = bold.get(row);
      if (!l) bold.set(row, (l = edges.bold(row)));
      return l;
    };
    return (k) => {
      const { group: g, sheet, no } = all[k]!;
      const { length, width } = sizeOf(g, sheet);
      const [turned, flat] = [overOf(g, sheet), sheet.laid?.free ?? []];
      const held = locks.has(sheet);
      const counts = new Map<number, number>();
      for (const { row } of sheet.pieces) counts.set(row, (counts.get(row) ?? 0) + 1);
      const has = [...counts].sort((a, b) => a[0] - b[0]);
      // 앱 글 조각은 따로 옮겨 끼운다
      const whose = (row: number): Mixed => (seats ? [' (', F(unitNos(sheet.pieces.flatMap((p) => (p.row === row ? [seats.of.get(p) ?? null] : [])))), ')'] : []);
      const parts = has.map(([row, c]): Mixed => mix`${F(noTextOf(rows, row))}. ${title(rows[row]!)} × ${fmtCount(c)}${whose(row)}`);
      const rest = offcutsOf(sheet, this.unit).map((b) => ({ ...b, text: `${n(b.length)} × ${n(b.width)}` }));
      const sizes = new Map<string, number>();
      for (const { text } of rest) sizes.set(text, (sizes.get(text) ?? 0) + 1);
      const over = [...new Set(sheet.pieces.filter((p) => isOver(turned, p)).map((p) => p.row))].sort((a, b) => a - b).map((row) => noTextOf(rows, row));
      // 611차: 무늬를 이은 묶음마다 차례대로의 번호
      const runs = new Map<string, NestPiece[]>();
      for (const p of sheet.pieces) if (p.match && !paired(p.match)) runs.set(p.match.name, [...(runs.get(p.match.name) ?? []), p]);
      const taped = edges.chosen.size
        ? sheet.pieces.flatMap((p) => edgesOf(p.row).map((l): PlateLoop => ({ ...l, segs: l.segs.map((s) => moved(s, isOver(turned, p), p.turned, [rows[p.row]!.size[0] / per, rows[p.row]!.size[1] / per], [p.x / per, p.y / per], p.match?.half)) })))
        : [];
      // 612차: 인쇄에는 점선 대신 켜는 줄과 그 번호
      const stack = stacks.get(sheet)!;
      const saw = paper && this.pick.print ? this.told(plan, g, sheet, held) : null;
      const drawn = saw && !saw.plan.stuck ? { ...sheet, cuts: [...sawCuts(saw.plan), ...sheet.cuts.filter(([x0, y0, x1, y1]) => Math.abs(x1 - x0) > 0.05 && Math.abs(y1 - y0) > 0.05)] } : sheet;
      const plain = sheetSvg(drawn, length, width, rest, { d: outlinePath(taped), per }, this.tagOf(seats), (row) => noTextOf(rows, row), this.host.tint);
      const pic = saw && !saw.plan.stuck ? plain.replace('</svg>', () => `${sawNumbers(saw.plan, length, width)}</svg>`) : plain;
      const twin = stack[0]!.sheet !== sheet;
      return h(
        'li',
        {},
        h('h4', { class: 'nest-head', ...skip }, ...mixNodes(joinMixed([[names.has(sheet) ? `${no}번 장` : sheet.scrap ? `${no}번 남은 토막` : `${no}번 원판`], ...(held ? [['굳음']] : []), ...(names.has(sheet) ? [[F(names.get(sheet)!)]] : []), this.what(g), ...this.boardOf(plan, sizeOf(g, sheet)), ...this.sawOf(plan, g, sheet)]))),
        h('div', { role: 'img', 'aria-label': names.has(sheet) ? `${no}번 장의 배치도` : sheet.scrap ? `${no}번 남은 토막의 배치도` : `${no}번 원판의 배치도`, html: pic }),
        h('p', { class: 'hint' }, `부품 ${fmtCount(sheet.pieces.length)}개 · 쓴 넓이 ${fmtNum((100 * sheet.area) / (length * width), 0)} %`),
        h('p', { class: 'nest-parts', ...skip }, ...mixNodes(joinMixed(parts, ', '))),
        ...[...runs].map(([name, l]) => h('p', { class: 'nest-parts nest-run', ...skip }, ...mixNodes(mix`무늬 ${F(name)}: ${F(l.sort((a, b) => a.match!.k - b.match!.k).map((p) => `${p.match!.k}/${p.match!.n} → ${mixText([`${noTextOf(rows, p.row)}번`])}`).join(', '))}`))),
        ...(sheet.scrap?.room ? [h('p', { class: 'hint' }, `쓸 수 있는 자리: 왼쪽 끝에서 ${n(sheet.scrap.room[0])}, 아래 끝에서 ${n(sheet.scrap.room[1])}부터 ${n(sheet.scrap.room[2])} × ${n(sheet.scrap.room[3])} ${unit}`)] : []),
        rest.length ? h('p', { class: 'nest-rests', ...skip }, ...mixNodes(mix`자르고 남는 토막: ${joinMixed([...sizes].map(([t, c]): Mixed => [c > 1 ? F(mixText([`${t}(${fmtCount(c)}장)`])) : t]), ', ')} ${unit}`)) : null,
        over.length ? h('p', { class: 'hint nest-over' }, ...mixNodes(mix`뒤집어 놓은 부품: ${F(over.join(', '))}`)) : null,
        flat.length ? h('p', { class: 'hint nest-free' }, `부품이 없어진 자리: ${this.holeSaid(flat)} ${unit}`) : null,
        ...(paper ? [] : [this.sawList(plan, all[k]!, held, stack)]),
        ...(!saw ? [] : saw.plan.stuck ? [h('p', { class: 'hint saw-stuck', ...skip }, ...mixNodes(stuckText(saw)))] : twin ? [h('p', { class: 'hint saw-twin', ...skip }, ...mixNodes([`${stack[0]!.no}번 원판과 겹쳐 켭니다. 차례는 ${stack[0]!.no}번 원판에 있습니다.`]))] : [
          h('p', { class: 'hint saw-sum', ...skip }, ...mixNodes(joinMixed([['켜는 차례'], sawSum(saw.plan)]))),
          ...(stack.length > 1 ? [h('p', { class: 'hint', ...skip }, ...mixNodes(this.stackSaid(stack.map((x) => x.no))))] : []),
          h('p', { class: 'hint', ...skip }, ...mixNodes(this.sawFace(g, sheet))),
          this.sawSteps(saw),
        ]),
        lock ? this.lockBtn(no, held) : null,
      );
    };
  }
  /** 602차: 굳은 원판의 톱날이나 여유가 지금 값과 다르면 */
  private sawOf(plan: NestPlan, { board }: NestPlan['groups'][number], { laid }: NestSheet): Mixed[] {
    if (!laid) return [];
    const { name: unit } = plainUnit(this.d.units);
    const { kerf = plan.setup.kerf, trim = plan.setup.trim } = board;
    return [...(Math.abs(laid.board.kerf - kerf) > 1e-3 ? [[`톱날 폭 ${this.len(laid.board.kerf)} ${unit}`]] : []), ...(Math.abs(laid.board.trim - trim) > 1e-3 ? [[`가장자리 여유 ${this.len(laid.board.trim)} ${unit}`]] : [])];
  }
  private lockBtn(no: number, held: boolean): HTMLElement {
    const b = h('button', { class: 'mini-btn nest-lock', type: 'button', 'data-lock': no, 'aria-pressed': String(held), 'aria-label': `${no}번 원판 굳히기` }, held ? '굳힌 것 풀기' : '굳히기');
    b.addEventListener('click', () => {
      const laid = this.locked(no, !held);
      if (!laid) return;
      this.host.owners!()!.lay!(laid);
      this.follow(laid);
      this.host.show();
      this.body?.querySelector<HTMLElement>(`[data-lock="${no}"]`)?.focus({ preventScroll: true });
    });
    return h('div', { class: 'file-acts' }, b);
  }
  /** 624차: 라우터 프로그램에 넘길 것. 배치와 표시가 그대로면 같은 것을 준다. 이미 자른 부품은 따로 넘긴다: 뒤집어 놓고 팔 것이 남았을 수 있다 */
  routed(): RouteInput | null {
    const plan = this.now();
    if (!plan) return null;
    const desk = this.desk();
    const { nth } = this.seat(plan);
    const marks = desk ? readMarks(desk.done, desk.pieces).of : null;
    /** 0 아직, 1 잘랐음, 2 가공까지 함 */
    const cut = (p: NestPiece): number => Math.min(2, levelOf(marks?.get(keyOf(p.row, nth.get(p)!)) ?? 0));
    const cuts = plan.groups.flatMap((g) => g.sheets.flatMap((s) => s.pieces.map(cut))).join('');
    if (this.routed_?.plan === plan && this.routed_.cuts === cuts) return this.routed_.input;
    const names = this.from(plan);
    const input: RouteInput = {
      unit: this.list!.unit, rows: this.rows, loops: this.edges.pieces(), works: (row) => (this.host.bored ? this.host.bored(row) : this.list!.rows[row]!),
      boards: ordered(plan).map(({ group: g, sheet, no }) => {
        const { length, width } = sizeOf(g, sheet);
        const over = overOf(g, sheet);
        const seated = (level: number): RouteInput['boards'][number]['cut'] => sheet.pieces.flatMap((p) => (cut(p) === level ? [{ row: p.row, x: p.x, y: p.y, turned: p.turned, over: isOver(over, p), half: !!p.match?.half }] : []));
        return { no, key: g.key ?? '', name: [names.has(sheet) ? `${no}번 장` : sheet.scrap ? `${no}번 남은 토막` : `${no}번 원판`], what: this.what(g), size: [length, width] as const, thick: g.thick, seats: seated(0), cut: seated(1) };
      }),
    };
    this.routed_ = { plan, cuts, input };
    return input;
  }
  private routeForm(): HTMLElement {
    const own = h('div', { class: 'route-slot' });
    const el = h('details', { class: 'nest-turns nest-route', open: this.routeOpen }, h('summary', { 'data-saw': 'route' }, '라우터 프로그램(G코드)'), own);
    const fill = async (): Promise<void> => {
      if (!this.router) {
        own.replaceChildren(h('p', { class: 'cmp-status', role: 'status' }, '받는 중…'));
        try {
          const { RouteView } = await import('./routeview');
          this.router ??= new RouteView({ input: () => this.routed(), track: () => this.host.track('dxf'), pool: !!this.host.way }, this.d, this.unit);
        } catch (e) {
          console.error(e);
          const again = h('button', { class: 'mini-btn', type: 'button' }, '다시 시도');
          again.addEventListener('click', () => void fill());
          own.replaceChildren(h('p', { class: 'nest-error', role: 'alert' }, '라우터 프로그램을 받지 못했습니다.'), again);
          return;
        }
      }
      if (own.isConnected || !this.body) this.router.render(own);
    };
    if (this.routeOpen) { if (this.router) this.router.render(own); else void fill(); }
    el.addEventListener('toggle', () => {
      if (el.open === this.routeOpen) return;
      this.routeOpen = el.open;
      if (el.open) void fill();
    });
    return el;
  }
  /** 작업 묶음이 쓸 배치: 재단 크기나 고른 부품이 그 뒤로 바뀌었으면 null */
  now(): NestPlan | null {
    return this.plan && !this.job && this.rows === this.use() ? this.plan : null;
  }
  /** 601차: 작업장 화면(shopview.ts)이 쓸 원판들. 부품마다 그 줄의 몇째인지는 이름표의 것과 같다. sign: 어느 배치인지 */
  boardsOf(): { sheets: ShopSheet[]; sign: string } | null {
    const plan = this.now();
    if (!plan) return null;
    const { nth } = this.seat(plan);
    const [names, seats] = [this.from(plan), this.seats(plan)];
    const { rows } = this;
    const locks = this.locks(plan);
    const { name: unit } = plainUnit(this.d.units);
    const all = ordered(plan);
    const sheets = all.map(({ group: g, sheet, no }): ShopSheet => {
      const { length, width } = sizeOf(g, sheet);
      const free = (sheet.laid?.free ?? []).map((p) => ({ x: p.x, y: p.y, length: p.dx, width: p.dy, text: this.holeSaid([p]) }));
      return {
        no,
        held: locks.has(sheet),
        free: free.map((p) => `${p.text} ${unit}`),
        name: names.has(sheet) ? `${no}번 장` : sheet.scrap ? `${no}번 남은 토막` : `${no}번 원판`,
        what: joinMixed([...(names.has(sheet) ? [[F(names.get(sheet)!)]] : []), this.what(g), [`${this.len(length)} × ${this.len(width)} ${plainUnit(this.d.units).name}`]]),
        size: [length, width],
        svg: () => sheetSvg(sheet, length, width, free, null, this.tagOf(seats), (row) => noTextOf(rows, row), this.host.tint),
        pieces: sheet.pieces.map((p) => ({ row: p.row, nth: nth.get(p) ?? 0, x: p.x, y: p.y, dx: p.dx, dy: p.dy, ...(p.match ? { tag: matchText(p.match) } : {}) })),
        saw: () => {
          const stack = this.stacks(plan).get(sheet)!;
          // 함께 켤 장의 차례도 본 것이 된다
          const of = stack.map((x) => ({ ...x, group: all.find((y) => y.sheet === x.sheet)!.group }));
          for (const x of of) this.sequence(plan, x.group, x.sheet, locks.has(x.sheet));
          const told = this.told(plan, of[0]!.group, of[0]!.sheet, locks.has(of[0]!.sheet));
          const sorted = of.map((x) => [...x.sheet.pieces].sort((a, b) => a.x - b.x || a.y - b.y));
          const rank = new Map(sorted[0]!.map((p, i) => [p, i]));
          return {
            told, nos: of.map((x) => x.no),
            pieces: told.plan.steps.map((_, k) => told.plan.when.flatMap((at, i) => { const p = at === k ? of[0]!.sheet.pieces[i] : undefined; return p ? sorted.map((l) => l[rank.get(p)!]!).map((q) => [q.row, nth.get(q) ?? 0] as const) : []; })),
            said: [...(of.length > 1 ? [this.stackSaid(of.map((x) => x.no))] : []), this.sawFace(g, sheet)],
          };
        },
      };
    });
    return { sheets, sign: lotMark(JSON.stringify(sheets.map((s) => s.pieces.map((p) => [p.row, p.x, p.y, p.dx, p.dy])))) };
  }
  /** 598차: 재료비 셈(costview.ts)에 쓸 것. 묶음마다 새로 살 원판의 장수, 앉힌 부품을 감싼 네모의 넓이(토막에 앉힌 것까지, 0.01 mm²의 정수)를 가구마다, 자르는 줄의 길이(mm)와, 앉히지 못한 부품의 수. 배치하지 않았으면 null */
  usage(): { groups: { say: Mixed; mats: readonly string[]; thick: number; board: Pick<NestBoard, 'length' | 'width'>; fresh: number; by: Map<Unit | null, number>; cut: number }[]; left: number } | null {
    const plan = this.now();
    if (!plan) return null;
    const { of } = this.seat(plan);
    return {
      // 602차: 굳은 원판의 크기가 지금 것과 다르면 저마다 한 갈래다
      groups: plan.groups.flatMap((g) => { const l = this.bySize(g); const rest = g.sheets.filter((s) => s.scrap); return l.length ? l.map(({ size, own }, i) => ({ ...g, board: { ...g.board, ...size }, sheets: i ? own : [...rest, ...own] })) : [g]; }).map((g) => {
        const by = new Map<Unit | null, number>();
        const add = (u: Unit | null, { dx, dy }: Pick<NestPiece, 'dx' | 'dy'>): void => { by.set(u, (by.get(u) ?? 0) + Math.round(100 * dx * dy)); };
        for (const p of g.sheets.flatMap((s) => s.pieces)) add(of.get(p) ?? null, p);
        // 609차: 뺀 현장이 이미 자른 자리는 그 현장의 몫이다. 남은 현장에 얹지 않는다
        if (this.host.ghost) for (const p of g.sheets.flatMap((s) => s.laid?.used ?? [])) if (p.gone === 'cut') { const u = this.host.ghost(p.no); if (u) add(u, p); }
        const { mats, thick, board } = g;
        return { say: joinMixed([this.what(g), [`${this.len(board.length)} × ${this.len(board.width)} ${plainUnit(this.d.units).name}`]]), mats, thick, board, fresh: freshOf(g.sheets), by, cut: g.sheets.reduce((s, x) => s + x.cuts.reduce((m, [x0, y0, x1, y1]) => m + Math.hypot(x1 - x0, y1 - y0), 0), 0) };
      }),
      left: plan.left.reduce((s, x) => s + x.count, 0),
    };
  }
  /** 610차: 발주 목록(stockneeds.ts)에 쓸 장들과 앉히지 못한 부품의 수. 배치하지 않았으면 null */
  stock(): { sheets: StockSheet[]; left: number } | null {
    const [plan, desk] = [this.now(), this.desk()];
    if (!plan || !desk) return null;
    const { nth, of } = this.seat(plan);
    const cuts = cutKeys(desk.done);
    const marks = readMarks(desk.done, desk.pieces).of;
    const locks = this.locks(plan);
    const sheets = ordered(plan).map(({ group: g, sheet, no }): StockSheet => {
      const { length, width } = sizeOf(g, sheet);
      const { used = [], free = [] } = sheet.laid ?? {};
      const cut = [...sheet.pieces.map((p) => marks.has(keyOf(p.row, nth.get(p)!))), ...used.map((s) => !!s.gone || cuts.has(idKey(s as Spot)))];
      const by = new Map<Unit | null, number>();
      for (const p of sheet.pieces) { const u = of.get(p) ?? null; by.set(u, (by.get(u) ?? 0) + Math.round(100 * p.dx * p.dy)); }
      return {
        no, key: g.key!, mats: g.mats, dims: [g.thick], size: [length, width], turn: g.board.turn ?? plan.setup.turn, off: !!sheet.scrap, part: !!(sheet.scrap?.part || sheet.laid?.from),
        cut: !locks.has(sheet) || !cut.includes(true) ? 0 : cut.includes(false) ? 1 : 2, rest: offcutsOf(sheet, this.unit).map((r) => offSize([r.length, r.width], this.unit)), by,
        mark: sheetMark(no, [length, width], [...sheet.pieces, ...used, ...free].map((p) => [p.x, p.y, p.dx, p.dy])),
      };
    });
    return { sheets, left: plan.left.reduce((s, x) => s + x.count, 0) };
  }
  /** 615차: 원판의 묶음마다의 지문과 이름, 따로 정한 돌리기 */
  lotsNow(): { mark: string; say: Mixed; turn: OwnBoard['turn'] }[] {
    return this.lots.map((x) => ({ mark: lotMark(x.key), say: this.what(x), turn: this.own.get(x.key)!.turn }));
  }
  /** 610차: 원판의 묶음들(배치하지 않았어도) */
  kinds(): readonly Pick<NestLot, 'mats' | 'thick'>[] {
    return this.lots;
  }
  /** 610차: 묶음마다의 재질과 두께, 크기가 같은 장부의 토막들을 「남은 토막부터 쓰기」의 칸에 적는다. 같은 크기를 이미 적었으면 그 장수로 고친다. 적은 장수를 준다 */
  lend(of: (lot: Pick<NestLot, 'key' | 'mats' | 'thick'>) => readonly { size: readonly number[]; n: number }[]): number {
    let all = 0;
    for (const lot of this.lots) for (const { size, n } of of(lot)) {
      const [l, w] = size as [number, number];
      this.addScrap(lot.key, [l, w], -1e6);
      this.addScrap(lot.key, [l, w], n);
      all += n;
    }
    if (all) this.scrapsOpen = true;
    return all;
  }
  /** 작업 묶음에 넣을 쪽: 배치에 쓴 원판과 톱날, 묶음마다의 장수, 앉히지 못한 부품, 원판마다의 그림. 배치하지 않았으면 null */
  *pack(): Generator<void, HTMLElement | null> {
    const plan = this.now();
    if (!plan) return null;
    const { edges } = this;
    const { name: unit } = plainUnit(this.d.units);
    const skip = { 'data-i18n-skip': '' };
    const said = ({ board }: NestPlan['groups'][number]): Mixed[] => [
      ...(plan.own || plan.scraps ? [] : [[`${this.len(board.length)} × ${this.len(board.width)} ${unit}`]]),
      [`톱날 폭 ${this.len(board.kerf ?? plan.setup.kerf)} ${unit}`],
      [`가장자리 여유 ${this.len(board.trim ?? plan.setup.trim)} ${unit}`],
    ];
    const offcuts = this.offcuts(plan);
    const ul = h('ul', { class: 'nest-sheets' });
    const one = this.boards(plan, false, true);
    const left = plan.left.length ? this.lefts(plan) : null;
    const out = h(
      'div',
      { class: 'print-list print-nest' },
      h('h1', {}, '원판 배치'),
      plan.sheets ? h('ul', { class: 'nest-lots', ...skip }, ...plan.groups.map((g) => h('li', {}, ...mixNodes(joinMixed([this.what(g), ...this.sheetsOf(plan, g), ...said(g)]))))) : null,
      ...(left ? [...left.head, h('ul', { class: 'nest-left', ...skip }, ...plan.left.map((_, k) => left.one(k)))] : []),
      ...(plan.sheets
        ? [
            ...(edges.cutting ? [hint('엣지 테이프의 두께를 뺀 재단 크기로 앉혔습니다.')] : []),
            ...(edges.lost ? [hint('재단 크기를 셈하지 못한 부품은 마감 크기로 앉혔습니다.')] : []),
            hint(this.pick.print ? '배치도의 큰 번호는 「부품」 목록의 번호이고, 점선 위의 작은 번호는 켜는 차례입니다. 결은 배치도의 가로 방향입니다.' : '배치도의 번호는 「부품」 목록의 번호이고, 점선은 끝까지 자르는 자리입니다. 결은 배치도의 가로 방향입니다.'),
            ...(this.host.way ? [...(this.host.said?.(plan, this.alone) ?? [])] : this.seats(plan) ? [hint(this.runs(plan) ? UNITS_RUN : UNITS)] : []),
            ...(edges.chosen.size ? [hint('굵은 선은 엣지로 고른 재질의 변입니다.')] : []),
            ...(this.from(plan).size ? [hint(this.savedSaid(plan)), hint(DEAD)] : []),
            ...(plan.scraps ? [hint('남은 토막은 배치도의 테두리가 굵습니다.')] : []),
            ...this.matchNotes(plan).filter((x) => !x.classList.contains('nest-match-stale')),
            hint(this.restSaid(offcuts)),
            ul,
          ]
        : []),
    );
    for (let k = 0; k < plan.sheets; k++) {
      ul.append(one(k));
      yield;
    }
    return inked(out);
  }

  /** 저장한 것을 알린다 */
  private say(): void {
    this.body?.querySelector('.nest-said')?.replaceChildren(...this.said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
  }

  private async saveDxf(plan: NestPlan): Promise<void> {
    if (this.job) return;
    const { unit } = this.list!;
    const { rows, edges } = this;
    const [word, offcut, left] = [uiText('원판 {0}/{1} · 두께 {2}'), uiText('남은 토막 {0}/{1} · 두께 {2}'), uiText('자르고 남는 토막 {0}')] as [string, string, string];
    const mm = (v: number): string => num(v / (unit === 'in' ? 25.4 : 1), unit === 'in' ? 4 : 2, false);
    const thick = (g: NestPlan['groups'][number], b: Pick<NestBoard, 'length' | 'width'>): string => [`${mm(g.thick)} ${unit}`, ...g.mats.map(plain), ...(plan.own || plan.scraps ? [`${mm(b.length)} × ${mm(b.width)} ${unit}`] : [])].join(' · ');
    const [names, locks] = [this.from(plan), this.locks(plan)];
    const last = ordered(plan).reduce((m, x) => Math.max(m, x.no), plan.sheets);
    const words = { nos: rows.map((_, i) => noTextOf(rows, i)), no: noText, names: rows.map((r, i) => `${mixText(title(r))}${'why' in (edges.cut(i) ?? {}) ? ` · ${uiText('마감 크기')}` : ''}`), sheet: (no: number, g: number, scrap?: NestSheet['scrap'], sheet?: NestSheet): string => `${names.has(sheet!) ? `${names.get(sheet!)} · ` : ''}${(scrap ? offcut : word).replace('{0}', () => String(no)).replace('{1}', () => String(last)).replace('{2}', () => thick(plan.groups[g]!, sizeOf(plan.groups[g]!, sheet!)))}`, rest: (l: number, w: number): string => left.replace('{0}', () => `${mm(l)} × ${mm(w)} ${unit}`), legend: edges.legend(edges.lost), ...(this.seats(plan) ? { owner: (p: NestSheet['pieces'][number]) => unitNo(this.seats(plan)?.of.get(p) ?? null) } : {}), match: (p: NestSheet['pieces'][number]) => matchText(p.match), ...(this.pick.print ? { saw: (g: NestPlan['groups'][number], sheet: NestSheet): readonly SawLine[] => { const { plan: saw, board } = this.sequence(plan, g, sheet, locks.has(sheet)); return saw.stuck ? [] : sawLines(saw, board.kerf); } } : {}) };
    // 574차: 엣지로 고른 변도 부품과 함께 옮긴다
    const shapes = words.legend.length ? edges.pieces() : this.shapes;
    try {
      const dxf = await this.run(nestDxfSteps(plan, shapes, rows.map((r) => r.size), unit, words));
      if (dxf === null) return;
      const blob = new Blob([dxf], { type: MESH_MIME.dxf });
      const name = nameOf(this.d.name, this.used!.picks ? '-recut-sheets.dxf' : '-sheets.dxf');
      downloadBlob(blob, name);
      this.host.track('dxf');
      this.done(joinMixed([[F(name)], [formatBytes(blob.size)]]));
    } catch (e) {
      console.error(e);
      this.job = null;
      this.done(['배치 DXF를 만들지 못했습니다.']);
    }
  }

  /** 614차: 장마다의 걸음(CSV와 DXF에 적을 것) */
  private whens(plan: NestPlan): (at: ReturnType<typeof ordered>[number]) => readonly number[] {
    const locks = this.locks(plan);
    return ({ group, sheet }) => this.sequence(plan, group, sheet, locks.has(sheet)).plan.when;
  }
  private saveCsv(plan: NestPlan): void {
    const name = nameOf(this.d.name, this.used!.picks ? '-recut-sheets.csv' : '-sheets.csv');
    save(nestCsv(plan, this.edges.worn(this.rows), this.d.units, document.documentElement.lang, this.unit, { edging: this.edges.chosen, cut: (row) => this.edges.cut(row), seats: this.seats(plan), from: this.from(plan), ...(this.pick.print ? { saws: this.whens(plan) } : {}) }), name);
    this.host.track('csv');
    this.done([F(name)]);
  }

  private done(said: Mixed): void {
    if (this.seated?.plan === this.plan) this.host.owners?.()?.pin?.();
    this.said = [said];
    // 나눠 적느라 기다리는 글을 보였으면 다시 그린다
    if (this.body?.querySelector('.nest-stop')) this.host.show();
    else this.say();
  }
}
