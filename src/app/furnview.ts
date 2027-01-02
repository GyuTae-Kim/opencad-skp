/**
 * 592차: 「판 부품」 탭의 「가구 나누기」(누를 때 받는 조각) — 모형을 가구마다 나눈 것을 목록으로 보이고 사람이 고친다. 치수 도면(sizeview.ts) · 조립 그림(apartview.ts) · 작업 묶음(packview.ts)이 이 답을 쓴다.
 *
 * - 처음의 답은 furniture.ts가 모형의 묶음에서 낸다. 줄마다의 번호를 고쳐 합치고(같은 번호), 떼고(다른 번호), 뺀다(비움). 묶음 안의 묶음이 저마다 가구이면 「안을 나누기」
 * - 번호는 사람이 적은 그대로 종이에 나온다. 부품 번호는 온 모형의 것이고 원판 배치와 각재 자르기도 나누지 않는다
 * - 가구가 하나로 남고 빠진 것도 없으면 나누지 않은 것이다(units가 비었다). 셋 다 전과 같다
 * - 줄을 누르면 3D 보기에서 그 묶음을 강조한다
 * - 593차: 고친 번호와 나눈 안, 정한 앞을 파일마다 이 브라우저에 기억하고 되살린다(keep.ts · keepview.ts). 파일이 달라졌으면 맞는 묶음만이다. 앞은 부품들이 놓인 꼴까지 같거나(594차) GUID로 이어지고 놓인 방향이 그대로일 때만: 돌려 놓은 가구에 전의 쪽을 되살리면 뒤를 그린다
 * - 601차: 작업장에서 부품마다 한 표시도 여기서 기억하고 고친 파일로 잇는다(shopmarks.ts · 화면은 shopview.ts). 표시하면 그 번호가 작업장에서 쓰는 번호이므로 뽑은 것처럼 기억한다. 「지우고 처음대로」는 표시와 그 번호를 남긴다
 * - 602차: 자르기 시작한 원판과 원재의 배치도 표시와 함께 기억하고 잇는다(laid.ts). 배치를 보이고 다시 앉히는 nestview.ts · barview.ts가 여기서 받아 가고(desk) 적는다(lay)
 * - 619차: 다른 기기의 표시를 합칠 때는 단계마다 늦게 누른 쪽을 쓴다(shopmarks.ts mergeMarks). 이름표의 QR에 적을 것과 읽은 것을 찾는 것도 여기서 준다(tagger)
 * - 594차: 뽑은 이름표와 도면의 부품 번호도 여기서 기억하고 이어 간다(partnos.ts). 번호는 가구를 나누기 전에 정해 목록에 적는다
 * - 628차: 고친 가구(벽에 맞춤 · 구멍 · 상판을 나눔)는 고치기 전에 나눈 것을 따른다(past): 번호와 앞, 바로 놓는 각, 부품을 알아볼 글. 토막은 처음 상판이 든 가구의 것이다. 전에는 처음부터 다시 짐작해, 토막이 어느 가구에도 들지 않고 필러를 더한 장은 앞이 달라질 수 있었다
 * - 593차: 이름표(labelview.ts)와 원판 배치(nestview.ts)가 부품 하나하나의 가구를 여기서 묻는다(owner)
 * - 596차: 그 셈을 조금씩 나눠 한다(compare). 재료로 켜 버린 남은 부품도 여기서 기억한다(spend)
 * - 597차: 철물의 조각은 목록에서 빠져도 가구에는 든다(row가 −1인 부품). 무엇을 뺄지도 파일마다 기억한 것이라, 기억을 읽은 다음 목록을 다시 뺀다(recut → 화면의 trim). 묶음을 알아보는 판의 수에는 뺀 것도 센다
 * - 612차: 가구가 하나뿐이라 나누지 않은 모형에서도 앞을 고르고 기억한다(whole · seat). 치수 도면에서 고른 앞을 무늬 잇기 · 만들기 전 점검 · 조립 설명서 · 견적서의 그림 · 출고 · 설치도가 모두 따른다
 * - 595차: 기억한 번호와 개수에서 새로 자를 것과 남는 것을 낸다(redo — 고르는 화면은 recut.ts). 남는 부품을 「가구 3」의 것이라고 부르려고 번호를 뽑을 때 부품마다 든 가구의 번호도 적는다
 */
import { type Apart, apartsOf, pace, pieceOf, runsOf, SLICE, within } from './apartmesh';
import type { Cut } from './aside';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { fileText as F, isAppName, joinMixed, mix, type Mixed, nameText } from './filetext';
import { fmtCount } from './format';
import { chunksOf, type Chunk, frontOf, inside, kindsOf, type Lap, lapsOf, numbersOf, type Side, Shapes } from './furniture';
import { mixNodes, mixText, uiText } from './i18n';
import { type Found, Keep, type Kept, type KeptTurn, lasting, lastingMatch, lastingWays, type Look, type Mark, pairs, stood, told } from './keep';
import { carryLaid, cutKeys, type Laid, mergeLaid, renewed, tidy } from './laid';
import { lastingFit } from './fitstore';
import { lastingHung } from './hingestore';
import { lastingHoles } from './holestore';
import { lastingDrop } from './dropstore';
import { lastingHang } from './hangstore';
import { lastingLight } from './lightstore';
import { lastingSeats } from './nichestore';
import { lastingTops } from './topstore';
import { lastingRails } from './railstore';
import { lastingInstall, mergePuts } from './installs';
import { anyLoaded, carryLoads, mergeLoads, renewLoads } from './loads';
import { held } from './press';
import { carryMarks, cutCounts, type DonePiece, type KeptDone, keyOf, type Mask, mergeExtras, mergeMarks, mergeRedo, type PieceId, type Pieces, readMarks, renamed, retimed, type Timed, writeMarks } from './shopmarks';
import { type Tagger, taggerOf } from './piecetag';
import { drawKept, type Missed } from './keepview';
import { moreBtn } from './more';
import { lotMark } from './neststore';
import { originsOf } from './origins';
import { kindName } from './owners';
import { groupSection, hint } from './panel';
import { names, put } from './platetext';
import { noOf } from './partno';
import { burn, cutOnly, diffOf, type KeptParts, type Numbered, numbering, numberingCut, type PartDiff, partsOf, pinned, redoSteps, refit } from './partnos';
import type { PartPrints, PlateList, PlateVersus } from './protocol';
import type { FromNumbers, Spare } from './recut';
import { nodeName, nodePath } from './tree';
import type { Lit } from './worksview';

export { Keep, kindName };

/** 가구 하나. own: 든 부품(aparts의 차례). 든 것이 그대로면 같은 것을 돌려준다 */
export interface Unit {
  no: number;
  name: Mixed;
  own: readonly number[];
  /** 609차: 가구가 아니라 모은 현장 하나다(pool.ts) */
  site?: true;
}
/** 똑같은 가구들. 첫째를 그린다 */
export type Kind = readonly [Unit, ...Unit[]];
/** 지금 화면에 보이는 그물과 구간(exportparts.ts visibleParts) */
export type Seen = ReadonlyMap<number, readonly { start: number; count: number }[] | null>;

/** 한 번에 그리는 줄의 수 */
const LINES = 60;
const SKIP = { 'data-i18n-skip': '' };

/** 592차: 가구를 고르는 칸(치수 도면과 조립 그림). 나누지 않았으면 감춘다 */
export function unitOptions(el: HTMLSelectElement, units: readonly Unit[], now: Unit | null): void {
  const l: [string, string][] = [['', uiText('모두 함께')], ...units.map((u): [string, string] => [String(u.no), mixText(kindName([u]))])];
  // 같은 것이면 펴 놓은 목록을 건드리지 않는다
  if (l.length !== el.length || l.some(([v, s], i) => el.options[i]!.value !== v || el.options[i]!.text !== s)) el.replaceChildren(...l.map(([value, s]) => h('option', { value }, s)));
  el.value = now ? String(now.no) : '';
  el.closest<HTMLElement>('.unit-field')!.hidden = !units.length;
}

/** 묶음들과 그 가구 번호 */
interface Split {
  chunks: Chunk[];
  no: number[];
}
/** 가구 번호의 차례로, 어느 가구에도 들지 않은 것은 끝에 */
const sorted = (chunks: readonly Chunk[], no: readonly number[]): Split => {
  const at = [...chunks.keys()].sort((a, b) => (no[a]! || Infinity) - (no[b]! || Infinity) || a - b);
  return { chunks: at.map((k) => chunks[k]!), no: at.map((k) => no[k]!) };
};

/** 594차: 고친 가구에서 앞으로 볼 쪽. was: 앞을 정한 때, now: 지금. 셈한 앞이 달라졌으면(묶음은 두고 안의 것을 돌렸을 수 있다) null */
function facingOf(side: Side, was: Look | [], now: Look): Side | null {
  if (!was.length) return null;
  // 45°쯤으로 놓은 가구는 조금만 고쳐도 도면이 돌리는 각이 90° 옆으로 넘어간다
  const by = Math.round((was[1] - now[1]) / 90);
  if (Math.abs(was[1] - now[1] - 90 * by) > 0.5) return null;
  const at = (s: number): Side => ((((s + by) % 4) + 4) % 4) as Side;
  return at(was[0]) === now[0] ? at(side) : null;
}

/** 597차: 철물의 조각을 뺀 목록(뺄 것이 없으면 cut이 null이고 목록은 찾은 그대로) */
export interface Trimmed {
  list: PlateList;
  prints: PartPrints | null;
  cut: Cut | null;
}
/** 돌리기나 작업 묶음에 넣을 것, 철물 목록에서 고른 것, 재료비에 넣은 값(598차), 고친 조립 차례(603차), 고른 경첩의 쪽과 견적서에 적은 것(605차) */
type Part = Pick<Kept, 'turns' | 'pack' | 'goods' | 'aside' | 'costs' | 'steps' | 'ways' | 'shelves' | 'match' | 'quote' | 'finish' | 'load' | 'install' | 'fit' | 'lead' | 'paint' | 'hung' | 'holes' | 'tops' | 'rails' | 'deeds' | 'size' | 'row' | 'front' | 'doors' | 'inside' | 'niches' | 'hang' | 'light' | 'drop'>;

/** 다른 기기에서 온 조립 차례와 경첩의 쪽. mine: 이 파일에서 저장한 것인가 */
const handed = ({ steps, ways, match, load, install, hung, holes, tops, rails }: Kept, mine: boolean): Pick<Kept, 'steps' | 'ways' | 'match' | 'load' | 'install' | 'hung' | 'holes' | 'tops' | 'rails'> => { const [s, w, m, i, g, o, t, r] = mine ? [steps, ways, match, install, hung, holes, tops, rails] : [lasting(steps), lastingWays(ways), lastingMatch(match), lastingInstall(install), lastingHung(hung), lastingHoles(holes), lastingTops(tops), lastingRails(rails)]; return { ...(g ? { hung: g } : {}), ...(o ? { holes: o } : {}), ...(t ? { tops: t } : {}), ...(r ? { rails: r } : {}), ...(s ? { steps: s } : {}), ...(w ? { ways: w } : {}), ...(m ? { match: m } : {}), ...(load ? { load } : {}), ...(i ? { install: i } : {}) }; };
const most = (no: readonly number[]): number => no.reduce((m, v) => Math.max(m, v), 0);
/** k째 묶음을 그 안의 것들로 바꾼다. got: 안에서 나눈 번호 */
function spread({ chunks, no }: Split, k: number, own: readonly Chunk[], got: readonly number[]): Split {
  const top = most(no);
  // 첫째는 그 묶음의 번호를 잇고 나머지는 지금 가장 큰 번호 다음부터
  const next = (v: number): number => (v < 2 ? v && (no[k] || top + 1) : (no[k] ? top : top + 1) + v - 1);
  const l = sorted(own, got.map(next));
  return { chunks: [...chunks.slice(0, k), ...l.chunks, ...chunks.slice(k + 1)], no: [...no.slice(0, k), ...l.no, ...no.slice(k + 1)] };
}

/** 628차: 고치기 전의 가구와, 새 노드마다 그것을 낸 부품(더한 판이면 −1) */
export interface Past {
  furn: FurnView;
  pieces: readonly number[];
  /** 630차: 크기를 바꾼 것이다: 구멍과 이음의 자리는 바꾼 뒤의 끝에서 잰다 */
  sized?: true;
}
export class FurnView {
  private list: PlateList | null = null;
  /** 628차: 부품마다 고치기 전의 어느 부품인가(past가 있을 때) */
  private links: { of: readonly Apart[]; got: ReturnType<typeof originsOf>; fresh: Map<number, string> } | null = null;
  /** 597차: 부품들. 철물이라 뺀 것까지 처음 찾은 목록의 차례이고, row와 nth는 지금 목록의 것이다 */
  aparts: readonly Apart[] = [];
  private cut: Cut | null = null;
  private found: { list: PlateList; aparts: readonly Apart[] } | null = null;
  /** 지우고 처음대로 돌리는 중: 앞 판의 것도 되살리지 않는다 */
  private bare = false;
  private shapes!: Shapes;
  private chunks: Chunk[] = [];
  /** 묶음마다의 가구 번호. 0: 어느 가구에도 들지 않음 */
  private no: number[] = [];
  private home: Split | null = null;
  /** 593차: 안을 나눈 묶음(누른 차례), 숨겨서 지금 목록에 없는 묶음과 그 번호, 앞 판의 것 가운데 되살리지 않은 것, 지운 것 */
  private opened: Mark[] = [];
  private carried: { mark: Mark; no: number }[] = [];
  private missed: Missed | null = null;
  private wiped: Kept | null = null;
  /** 번호를 적은 종이나 파일을 내보냈다: 고치지 않았어도 번호를 기억한다 */
  private pinned = false;
  /** 594차: 부품마다의 지문과 이어받은 번호(없으면 목록의 차례). named: 번호를 정했거나, 이어받을 것이 없는 것을 알았다 */
  private prints: PartPrints | null = null;
  private some = false;
  private parts: Numbered | null = null;
  private listed: Set<string> | null = null;
  /** 596차: 이미 뽑은 번호와 견준 답과, 견주는 일의 차례 */
  private redone: FromNumbers | null = null;
  private asking = 0;
  /** 이 목록에 되살릴 것이 없는 것을 알았다: 배치가 기다리지 않는다 */
  blank = false;
  private named: Promise<void> = Promise.resolve();
  private name_: () => void = () => {};
  /** 601차: 작업장에서 한 표시와, 번호까지 기억해 둔 목록, 다른 기기에서 온 것, 새로 자를 것을 표시한 개수에서 셌는가 */
  private done: KeptDone | null = null;
  private held: PlateList | null = null;
  private given: { rec: Kept; mine: boolean } | null = null;
  private byMarks = false;
  private paths = new Map<number, string>();
  private readonly marks = new WeakMap<Chunk, Mark>();
  private ids_: Map<string, number> | null = null;
  private owners: { of: readonly Unit[]; at: Map<string, Unit> } | null = null;
  private keptAt: HTMLElement | null = null;
  private units_: Unit[] = [];
  private whole_: (Unit & { of: readonly Apart[] }) | null = null;
  /** 사람이 정한 앞(가구 번호마다)과 셈한 앞 */
  private readonly sides = new Map<number, Side>();
  private readonly fronts = new WeakMap<Unit, Side>();
  /** 594차: 앞을 정한 가구의 셈한 앞과 돌린 각 */
  private readonly looks = new WeakMap<Unit, Look>();
  private job: Promise<boolean> | null = null;
  private turn = 0;
  private busy = false;
  private failed = '';
  private bad = -1;
  private shown = LINES;
  private at = -1;
  private body: HTMLElement | null = null;
  private told = '';

  constructor(
    /** changed: 나눈 것이 달라졌다, show: 탭을 다시 그린다, light: 3D 보기에서 강조한다(null이면 푼다). 593차 apply: 기억한 돌리기와 작업 묶음에 넣을 것을 되살리고(null이면 처음대로) 되살리지 못한 돌리기의 수를 준다. turns: 지금의 돌리기 */
    private readonly host: { changed(): void; show(): void; light(x: Lit | null): void; apply?(kept: Kept | null, exact: boolean): number; turns?(): KeptTurn[] | undefined; /** 594차: 줄마다의 부품 번호를 정했다(null이면 목록의 차례 그대로). 되살리기 전에 부른다 */ number?(nos: readonly number[] | null): void; /** 595차: 새로 자를 것이 달라졌을 수 있다(redo를 다시 묻는다) */ redo?(): void; /** 597차: 고른 것대로 철물의 조각을 뺀 목록. 지금 쓰는 것과 같으면 null */ trim?(kept: Kept | null): Trimmed | null; /** 철물의 조각을 가려 뺀 목록인가(뺄 것이 없었어도) */ wood?(): boolean; /** 601차: 작업장의 표시를 되살렸거나 다른 기기의 것을 읽었다. cut: 이미 잘랐다고 표시한 부품인가 */ shop?(cut: (row: number, nth: number) => boolean): void; /** 611차: 앞으로 볼 쪽을 고쳤다 */ faced?(): void; /** 628차: 고친 가구면 고치기 전의 것 */ past?: Past },
    private readonly d: SkpDoc,
    private readonly keep?: Keep,
  ) {}

  /** prints(594차): 줄마다의 지문. some: 고른 것만 찾은 목록. cut(597차): 철물의 조각을 뺀 목록이면 처음 것과의 이음 */
  set(list: PlateList | null, prints: PartPrints | null = null, some = false, cut: Cut | null = null): void {
    this.turn++;
    this.clear();
    [this.list, this.cut, this.bare] = [list, cut, false];
    if (!list) this.found = null;
    [this.prints, this.some, this.parts, this.listed, this.blank] = [prints, some, null, null, false];
    this.redone = null;
    this.asking++;
    this.named = new Promise((r) => (this.name_ = r));
    this.aparts = [];
    [this.chunks, this.no, this.units_, this.home, this.job] = [[], [], [], null, null];
    this.sides.clear();
    [this.busy, this.failed, this.bad, this.shown] = [false, '', -1, LINES];
    [this.opened, this.carried, this.wiped, this.pinned] = [[], [], null, false];
    [this.done, this.held, this.given, this.byMarks] = [null, null, null, false];
  }
  /** 나눈 가구들(번호의 차례). 나눌 것이 없으면 빈 목록 */
  get units(): readonly Unit[] {
    return this.units_;
  }
  /** 608차: 묶음마다 든 부품과 가구 번호(어느 가구에도 들지 않았으면 0). 판이 아닌 것과 벽까지 */
  get groups(): readonly { own: readonly number[]; no: number }[] {
    return this.chunks.map((c, k) => ({ own: c.own, no: this.no[k]! }));
  }
  /** 612차: 나누지 않은 모형이면 모두가 든 가구 하나(0번). 나눈 모형에서는 모두 함께 본 것이다 */
  get whole(): Unit {
    if (this.whole_?.own.length !== this.aparts.length || this.whole_.of !== this.aparts) this.whole_ = { no: 0, name: [], own: this.aparts.map((_, i) => i), of: this.aparts };
    return this.whole_;
  }
  /** 612차: 앞을 적어 둘 가구 번호. 나누지 않은 모형이면 모든 묶음이 지닌 그 번호다: 다음 판에서 장이 하나 더해지거나, 둘 가운데 하나를 지워도 이어진다 */
  private seat({ no }: Pick<Unit, 'no'>): number {
    return no || (this.units_.length ? 0 : (this.no[0] ?? 0));
  }
  /** 어느 가구에도 들지 않은 부품(판이 아닌 것은 빼고) */
  get rest(): number[] {
    return this.units_.length ? this.chunks.flatMap((c, k) => (this.no[k] ? [] : c.own)).filter((i) => this.aparts[i]!.row >= 0) : [];
  }
  /** 처음이면 나눈다. 그사이 목록이 바뀌었거나 나누지 못했으면 false(나누지 않은 것으로 쓴다) */
  ready(): Promise<boolean> {
    return (this.job ??= this.start());
  }
  /** 594차: 부품 번호를 정할 때까지. 이 파일과 이어지는 것이 기억에 없으면 가구를 나누는 것을 기다리지 않는다 */
  numbered(): Promise<void> {
    void this.ready();
    return this.named;
  }
  private async start(): Promise<boolean> {
    const { turn, name_: named, keep } = this;
    if (!this.list) {
      named();
      return false;
    }
    const alive = (): boolean => turn === this.turn;
    try {
      const has = (own: string): boolean => this.ids.has(own);
      await keep?.open();
      await this.host.past?.furn.ready();
      if (!alive()) return false;
      const { bare, given } = this;
      this.blank = !given && (bare || !keep?.may(has));
      if (!bare) this.recut(this.kept);
      if (this.blank) named();
      let got = await pace(this.first(), alive);
      if (!got) return false;
      const marks = (): Mark[] => got!.chunks.map((c) => this.known(c));
      const own = bare ? this.kept : null;
      const found = given ? { rec: { ...this.kept, ...given.rec }, exact: given.mine, at: 0, known: given.mine || this.kin(given.rec) } : bare ? null : keep?.find(marks, has);
      const old = given ? { own: given.mine, list: [given.rec.parts!] } : bare ? own?.done && { own: true, list: own.parts ? [own.parts] : [] } : keep?.parts(marks, has);
      // 601차: 작업장에서 한 표시
      const shop = given ? { own: given.mine, rec: given.rec } : bare ? own?.done && { own: true, rec: own } : keep?.work(marks, has);
      // 597차: 앞 판에서 고른 대로 철물을 빼고 다시 나눈다
      if (!given && found && !found.exact && this.recut(found.rec)) got = await pace(this.first(), alive);
      if (got && found?.rec.no) got = await pace(this.likened(got, found), alive);
      if (!got) return false;
      if (old?.list.length && this.prints) {
        const parts = await pace(this.numbers(old.list, old.own), alive);
        if (!alive()) return false;
        // 601차: 앞 판에서 잘랐다고 표시했으면 표시한 것만 자른 것이다
        this.byMarks = !!shop && (shop.own ? !!shop.rec.done!.from : !old.own);
        this.parts = parts ? (shop && !shop.own && !old.own ? { ...parts, kept: cutOnly(parts.kept, cutCounts(shop.rec.done!), shop.rec.parts!) } : parts) : null;
      }
      this.host.number?.(this.parts?.nos ?? null);
      this.compare();
      named();
      const now = found ? await pace(this.revive(got, found), () => turn === this.turn) : got;
      if (!now) return false;
      this.home = got;
      this.take(now.chunks, now.no);
      if (shop) {
        const done = shop.own ? shop.rec.done : await pace(this.inherit(shop.rec), alive);
        if (!alive()) return false;
        this.done = done ?? null;
      }
      if (found && !found.exact) this.save({ turns: this.host.turns?.(), pack: found.rec.pack, goods: found.rec.goods, aside: found.rec.aside, costs: found.rec.costs, steps: lasting(found.rec.steps), ways: lastingWays(found.rec.ways), shelves: found.rec.shelves?.filter(([id]) => !id.startsWith('@')), match: lastingMatch(found.rec.match), quote: found.rec.quote, finish: found.rec.finish, load: found.rec.load, install: lastingInstall(found.rec.install), fit: lastingFit(found.rec.fit), lead: found.rec.lead, paint: found.rec.paint, hung: lastingHung(found.rec.hung), holes: lastingHoles(found.rec.holes), tops: lastingTops(found.rec.tops), rails: lastingRails(found.rec.rails), niches: lastingSeats(found.rec.niches), hang: lastingHang(found.rec.hang), light: lastingLight(found.rec.light), drop: lastingDrop(found.rec.drop), deeds: this.host.past ? undefined : found.rec.deeds?.filter((k) => k !== 'size' && k !== 'row' && k !== 'front') });
      else if (given || (shop && !shop.own)) this.save(given ? handed(given.rec, given.mine) : {});
      this.tellKept();
      this.tellShop();
      if (this.body?.isConnected) this.host.show();
      return true;
    } catch (e) {
      console.error(e);
      if (turn !== this.turn) return false;
      this.failed = '가구를 나누지 못했습니다.';
      this.tell();
      return false;
    } finally {
      named();
    }
  }
  private *first(): Generator<void, Split> {
    yield;
    const [list, cut] = [this.list!, this.cut];
    const full = cut?.full ?? list;
    // 뺄 것만 바뀌었으면 형상은 다시 모으지 않는다
    if (this.found?.list !== full) this.found = { list: full, aparts: apartsOf(this.d, full) };
    this.aparts = !cut ? this.found.aparts : this.found.aparts.map((a) => {
      if (a.row < 0) return a;
      const to = cut.seat(a.row, a.nth);
      return to ? { ...a, row: to[0], nth: to[1] } : { ...a, row: -1, aside: true };
    });
    this.shapes = new Shapes(this.d, this.aparts);
    yield;
    if (this.host.past?.furn.chunks.length) return this.followed(this.host.past.furn);
    const chunks = chunksOf(this.aparts);
    return sorted(chunks, yield* numbersOf(chunks, this.shapes, list.rows));
  }

  // ───────────────────────── 628차: 고치기 전의 것을 따른다 ─────────────────────────

  private get origins(): ReturnType<typeof originsOf> | null {
    const { past } = this.host;
    if (!past) return null;
    const { found } = this;
    if (!found) return null;
    if (this.links?.of !== found.aparts) {
      const got = originsOf({ d: past.furn.d, aparts: past.furn.aparts }, { d: this.d, aparts: found.aparts }, past.pieces);
      // 더한 판과 토막은 이름과, 이름이 같은 것 가운데 몇째인가로 알아본다: 다른 필러가 없어져도 같은 글이다
      const [count, fresh, twins] = [past.furn.d.tree?.count ?? 0, new Map<number, string>(), new Map<string, number>()];
      const order = found.aparts.flatMap((a, i) => { const at = a.node >= 0 ? a.node : (a.path.at(-1) ?? -1); return got.of[i]! < 0 && at >= count && at >= 0 ? [[at, i] as const] : []; }).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      for (const [at, i] of order) { const name = nodeName(this.d.tree!, at); const n = twins.get(name) ?? 0; twins.set(name, n + 1); fresh.set(i, lotMark(['fit', name, n].join('/'))); }
      this.links = { of: found.aparts, got, fresh };
    }
    return this.links.got;
  }
  /** 고치기 전의 묶음과 번호 그대로. 토막은 처음 상판의 묶음에, 더한 판은 어느 가구에도 들지 않는다(나누지 않은 모형이면 그 가구의 것이다) */
  private followed(was: FurnView): Split {
    const { of, cut } = this.origins!;
    const seat = new Map(was.chunks.flatMap((c, k) => c.own.map((i) => [i, k] as const)));
    const by = new Map<number, Chunk>();
    const [chunks, no]: [Chunk[], number[]] = [[], []];
    this.aparts.forEach((a, i) => {
      const k = seat.get(of[i]! >= 0 ? of[i]! : cut[i]!);
      const from = k === undefined ? null : was.chunks[k]!;
      const one = from && from.node >= 0 ? by.get(k!) : undefined;
      const c = one ?? { node: from?.node ?? -1, depth: from?.depth ?? 0, own: [], boards: 0 };
      if (!one) {
        chunks.push(c);
        no.push(k === undefined ? (was.units_.length ? 0 : (was.no[0] ?? 1)) : was.no[k]!);
        if (c.node >= 0) by.set(k!, c);
      }
      c.own.push(i);
      if (a.row >= 0) c.boards++;
    });
    return sorted(chunks, no);
  }
  /** 고치기 전의 그 가구: 든 부품이 가장 많이 온 데. 없으면 null */
  private elder(u: Unit): Unit | null {
    const { past } = this.host;
    const got = this.origins;
    if (!past || !got) return null;
    if (!past.furn.units_.length) return past.furn.whole;
    const at = new Map(past.furn.units_.flatMap((x) => x.own.map((i) => [i, x] as const)));
    const n = new Map<Unit, number>();
    for (const i of u.own) { const x = at.get(got.of[i]! >= 0 ? got.of[i]! : got.cut[i]!); if (x) n.set(x, (n.get(x) ?? 0) + 1); }
    return [...n].reduce<[Unit, number] | null>((m, x) => (!m || x[1] > m[1] ? x : m), null)?.[0] ?? null;
  }
  /** 가구를 바로 놓는 각. 고친 가구가 아니면 null: 부르는 쪽이 잰다. 벽에 맞춰 비스듬히 깎인 변이 각을 조금 돌리면, 멀리 떨어진 구멍의 자리가 밀린다 */
  tiltOf(u: Unit): number | null {
    const [was, past] = [this.elder(u), this.host.past?.furn];
    return was && past ? (past.tiltOf(was) ?? past.shapes.lean(was.own)) : null;
  }
  /** 맨 처음 모형의 그 부품: 알아볼 글과 줄, 크기, base에서 잰 삼각형. 630차: 크기를 바꾼 가구면 크기와 삼각형은 바꾼 다음의 것이다. 이 가구가 처음 모형이거나 더한 판과 토막이면 null */
  before(i: number, base: readonly number[]): { id: string; at: number; row: number; size: readonly number[]; tris: Float64Array } | null {
    let [furn, k]: [FurnView, number] = [this, i];
    let seat: [FurnView, number] | null = null;
    while (furn.host.past) {
      const to = furn.origins?.of[k] ?? -1;
      if (to < 0) return null;
      if (furn.host.past.sized) seat = [furn, k];
      [furn, k] = [furn.host.past.furn, to];
    }
    if (furn === this) return null;
    const [own, j] = seat ?? [furn, k];
    const a = own.aparts[j];
    const r = a && own.list?.rows[a.row];
    return r ? { id: furn.idOf(k), at: k, row: furn.aparts[k]!.row, size: r.size, tris: pieceOf(own.d, a, base).tris } : null;
  }
  /** 고치기를 거듭해도 같은 글: 처음 모형의 것이면 거기서의 글, 더한 판과 토막이면 이름으로 지은 글 */
  markOf(i: number): string {
    let [furn, k]: [FurnView, number] = [this, i];
    while (furn.host.past) {
      const got = furn.origins;
      const fresh = furn.links?.fresh.get(k);
      if (fresh) return fresh;
      const to = got?.of[k] ?? -1;
      if (to < 0) break;
      [furn, k] = [furn.host.past.furn, to];
    }
    return furn.idOf(k);
  }
  /** 597차: 철물의 조각까지 판으로 세어 나눈 묶음에 붙인 번호면(가구 하나와 따로 놓은 손잡이) 그 묶음을 그대로 쓴다 */
  private *likened(got: Split, { rec, known }: Pick<Found, 'rec' | 'known'>): Generator<void, Split> {
    if (!this.cut) return got;
    const all = chunksOf(this.aparts.map((a) => (a.aside ? { ...a, row: 0 } : a))).map((c): Chunk => ({ ...c, boards: c.own.reduce((n, i) => n + (this.aparts[i]!.row < 0 ? 0 : 1), 0) }));
    if (all.length === got.chunks.length && all.every((c) => got.chunks.some((x) => x.node === c.node && x.own[0] === c.own[0]))) return got;
    yield;
    const met = (l: readonly Chunk[]): number => pairs(rec.marks, l.map((c) => this.known(c)), known).reduce((n, j) => n + (j < 0 ? 0 : 1), 0);
    return met(all) > met(got.chunks) ? sorted(all, yield* numbersOf(all, this.shapes, this.list!.rows)) : got;
  }
  /** 597차: 고른 것대로 목록을 다시 뺀다. 그대로면 false */
  private recut(rec: Kept | null): boolean {
    const x = this.host.trim?.(rec);
    if (x) [this.list, this.prints, this.cut, this.listed] = [x.list, x.prints, x.cut, null];
    return !!x;
  }
  /** 597차: 철물 목록에서 고른 것이 바뀌었다: 목록에서 빼는 것이 달라졌으면 이 파일에 기억한 것으로 처음부터. 그대로면 false */
  retrim(rec: Kept | null = this.kept, bare = false): boolean {
    const x = this.host.trim?.(rec);
    if (!x) return false;
    this.set(x.list, x.prints, this.some, x.cut);
    this.bare = bare;
    void this.ready();
    return true;
  }
  private numbers(old: readonly KeptParts[], own: boolean): Generator<void, Numbered | null> {
    const { cut, list, prints } = this;
    return cut?.whole ? numberingCut(cut, old, own) : numbering(list!.rows, prints!, old, own);
  }
  private take(chunks: Chunk[], no: number[]): void {
    if (chunks !== this.chunks) void this.lap(chunks);
    [this.chunks, this.no] = [chunks, no];
    const by = new Map<number, number[]>();
    no.forEach((n, k) => n && by.set(n, [...(by.get(n) ?? []), k]));
    const had = this.units_;
    const units = [...by].sort((a, b) => a[0] - b[0]).map(([n, ks]): Unit => {
      const own = ks.flatMap((k) => chunks[k]!.own).sort((a, b) => a - b);
      const same = had.find((u) => u.no === n && u.own.length === own.length && u.own.every((x, i) => x === own[i]));
      // 이름은 부품이 가장 많은 묶음의 것
      const main = chunks[ks.reduce((a, b) => (chunks[b]!.boards > chunks[a]!.boards ? b : a))]!;
      return same ?? { no: n, name: this.name(main), own };
    });
    this.units_ = units.length > 1 || (units.length && no.includes(0)) ? units : [];
    this.tell();
    this.host.changed();
    // 595차: 남는 부품을 부를 가구
    if (this.parts) this.compare();
  }
  /** 621차: 겹쳐 놓인 묶음들을 찾는다. 나누는 것은 기다리지 않고, 찾으면 말한다 */
  private laps: { of: readonly Chunk[]; l: Lap[] } | null = null;
  private async lap(chunks: Chunk[]): Promise<void> {
    const { turn } = this;
    const l = await pace(lapsOf(chunks, this.shapes), () => turn === this.turn && (chunks === this.chunks || !this.chunks.length)).catch((e: unknown) => { console.error(e); return undefined; });
    if (!l || chunks !== this.chunks) return;
    this.laps = { of: chunks, l };
    this.tell();
    if (l.length) this.host.changed();
  }
  /** 621차: 겹쳐 놓인 두 묶음마다의 말(줄마다 한 문장). 한 가구로 센 것을 먼저 말한다 */
  lapped(): Mixed[] {
    const { laps, chunks, no } = this;
    if (!laps || laps.of !== chunks) return [];
    const two = ([a, b]: Lap): Mixed => mix`${F(mixText(this.name(chunks[a]!)))} · ${F(mixText(this.name(chunks[b]!)))}`;
    const own = (k: number): Mixed => [no[k] ? `가구 ${fmtCount(no[k]!)}` : '번호 없는 묶음'];
    const [one, apart] = [laps.l.filter(([a, b]) => no[a] === no[b]), laps.l.filter(([a, b]) => no[a] !== no[b])];
    return [
      ...one.flatMap((x): Mixed[] => [mix`겹쳐 놓인 두 묶음을 한 가구로 셌습니다(${put(own(x[0]))}): ${two(x)}`, ['두 장이면 모형에서 하나를 옮긴 뒤 다시 여세요. 겹친 채로는 앞과 문, 갈래가 틀릴 수 있습니다.']]),
      ...apart.flatMap((x): Mixed[] => [mix`두 묶음이 서로 겹쳐 놓였습니다(${put(joinMixed([own(x[0]), own(x[1])]))}): ${two(x)}`, ['하나가 잘못 붙은 사본이면 부품을 두 번 셉니다.']]),
    ];
  }
  private name(c: Chunk): Mixed {
    if (c.node >= 0) return [nameText(nodeName(this.d.tree!, c.node))];
    const { row } = this.aparts[c.own[0]!]!;
    return row < 0 ? ['판이 아닌 것'] : names(this.list!.rows[row]!);
  }

  // ───────────────────────── 593차: 기억하기 ─────────────────────────

  /** GUID의 지문 → 노드(여럿이면 −1) */
  private get ids(): Map<string, number> {
    if (!this.ids_) {
      this.ids_ = new Map();
      for (const [node, g] of (this.d.treeInfo?.guid ?? []).entries()) if (g) this.ids_.set(lotMark(g), this.ids_.has(lotMark(g)) ? -1 : node);
    }
    return this.ids_;
  }
  /** 묶음을 알아보는 것 */
  private known(c: Chunk): Mark {
    let m = this.marks.get(c);
    if (!m) {
      const { tree: t, treeInfo: info } = this.d;
      const node = c.node >= 0 ? c.node : this.aparts[c.own[0]!]!.node;
      const guids = node < 0 ? [] : nodePath(t!, node).map((n) => info?.guid[n] ?? '');
      const name = node < 0 ? '' : nodeName(t!, node);
      const def = node < 0 ? '' : (info?.definitionGuid[t!.definition[node]!] ?? '');
      const mark = (s: string): string => (s ? lotMark(s) : '');
      m = { path: guids.every(Boolean) ? mark(guids.join('/')) : '', own: mark(guids.at(-1) ?? ''), name: isAppName(name) ? '' : mark(name), def: mark(def), n: c.boards + c.own.reduce((s, i) => s + (this.aparts[i]!.aside ? 1 : 0), 0), ...this.shapes.placed(c.own), ...this.turns(c, node) };
      this.marks.set(c, m);
    }
    return m;
  }
  /** 594차: 묶음과 든 부품이 놓인 방향 */
  private turns(c: Chunk, node: number): Pick<Mark, 'turn' | 'inner'> {
    const { turns: all } = this.list!;
    if (!all || node < 0) return {};
    const { tree: t, treeInfo: info } = this.d;
    const at = (n: number): number[] => Array.from(all.subarray(9 * n, 9 * n + 9));
    const inner = new Map<string, number[]>();
    for (const i of c.own) {
      const { node: n } = this.aparts[i]!;
      if (n < 0 || n === node) continue;
      const way = nodePath(t!, n);
      const ids = way.slice(way.indexOf(node) + 1).map((k) => info?.guid[k] ?? '');
      if (ids.every(Boolean)) inner.set(lotMark(ids.join('/')), at(n));
    }
    return { turn: at(node), inner: [...inner].sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
  }
  /** 이 파일에 있지만 지금 목록에는 없다(숨겼거나 고른 것만 찾았다). 다른 묶음의 안으로 들어갔거나 그것이 가른 것이면 아니다 */
  private unseen({ own }: Mark, chunks: readonly Chunk[]): boolean {
    const node = own ? this.ids.get(own) : undefined;
    if (node === undefined || node < 0) return node !== undefined;
    const t = this.d.tree!;
    const nodes = chunks.map((c) => (c.node >= 0 ? c.node : this.aparts[c.own[0]!]!.node)).filter((n) => n >= 0);
    const above = new Set(nodePath(t, node));
    return !nodes.some((n) => above.has(n) || nodePath(t, n).includes(node));
  }
  /** 기억한 번호를 지금의 묶음에. 짝이 없는 묶음은 처음 나눈 대로 따라가거나(다른 묶음 속의 서랍) 새 번호를 받는다 */
  private *revive(home: Split, { rec, exact, known, at }: Pick<Found, 'rec' | 'exact' | 'known' | 'at'>): Generator<void, Split> {
    let now = home;
    [this.opened, this.carried, this.pinned] = [[], [], !!rec.no];
    for (const o of rec.open ?? []) {
      const marks = now.chunks.map((c) => this.known(c));
      const k = pairs([o], marks, known)[0]!;
      const own = k < 0 ? null : inside(this.aparts, now.chunks[k]!);
      if (!own) continue;
      now = spread(now, k, own, yield* numbersOf(own, this.shapes, this.list!.rows));
      this.opened.push(marks[k]!);
      yield;
    }
    const { chunks } = now;
    const marks = chunks.map((c) => this.known(c));
    yield;
    const to = pairs(rec.marks, marks, known);
    yield;
    const missed: Missed = { at, gone: [], fresh: [], sides: [], turns: 0 };
    const { no } = rec;
    if (no) {
      const from = new Map(to.flatMap((j, i) => (j < 0 ? [] : [[j, i] as const])));
      // 612차: 가구가 하나뿐인 파일의 묶음은 그 가구 안의 판이다. 장을 더하거나 지워 둘이 되고 하나가 되면 묶음의 층이 달라지므로, GUID로 어느 가구 안의 것인지 본다
      const nodes = rec.marks.map((m, i) => (to[i]! < 0 && m.own ? (this.ids.get(m.own) ?? -1) : -1));
      const near = this.around(nodes, chunks, false);
      near.forEach((l, k) => { if (!from.has(k) && l.length && l.every((i) => no[i] === no[l[0]!])) from.set(k, l[0]!); });
      const held = new Set(near.flat());
      const gone = new Map<number, Mark[]>();
      rec.marks.forEach((m, i) => {
        if (to[i]! >= 0 || (!exact && held.has(i))) return;
        if (exact || this.unseen(m, chunks)) this.carried.push({ mark: m, no: no[i]! });
        else if (no[i]) gone.set(no[i]!, [...(gone.get(no[i]!) ?? []), m]);
      });
      missed.gone = [...gone].sort((a, b) => a[0] - b[0]).map(([n, l]) => {
        const box = l.reduce((b, m) => b.map((v, c) => (c < 3 ? Math.min(v, m.box[c]!) : Math.max(v, m.box[c]!))), [...l[0]!.box]);
        return { no: n, n: l.reduce((s, m) => s + m.n, 0), size: [0, 1, 2].map((c) => box[c + 3]! - box[c]!) };
      });
      /** 처음 나눈 번호 → 되살린 번호(부품이 가장 많은 묶음의 것) */
      const host = new Map<number, { no: number; boards: number }>();
      chunks.forEach((c, k) => {
        const i = from.get(k);
        if (i !== undefined && now.no[k] && c.boards > (host.get(now.no[k]!)?.boards ?? -1)) host.set(now.no[k]!, { no: no[i]!, boards: c.boards });
      });
      let next = most(no);
      const fresh = new Map<number, number>();
      const l = chunks.map((_, k) => {
        const i = from.get(k);
        if (i !== undefined) return no[i]!;
        const v = now.no[k]!;
        if (!v || host.has(v)) return host.get(v)?.no ?? 0;
        if (!fresh.has(v)) fresh.set(v, ++next);
        return fresh.get(v)!;
      });
      missed.fresh = [...fresh.values()];
      for (const [n, side, ...look] of rec.sides ?? []) {
        const own = rec.marks.flatMap((_, i) => (no[i] === n ? [i] : []));
        const parts = chunks.flatMap((c, k) => (l[k] === n ? c.own : []));
        const met = own.filter((i) => to[i]! >= 0);
        const stand = met.length ? met.map((i) => stood(rec.marks[i]!, marks[to[i]!]!)) : own.filter((i) => held.has(i)).map((i) => this.standing(rec.marks[i]!, chunks.flatMap((c, k) => (near[k]!.includes(i) ? c.own : []))));
        const shape = met.map((i) => marks[to[i]!]!.sum === rec.marks[i]!.sum);
        const same = met.length > 0 && met.length === own.length && shape.every((x, k) => x && stand[k] !== false) && l.filter((v) => v === n).length === own.length;
        if (exact || same) this.sides.set(n, side);
        else if (parts.length) {
          // 594차: 고쳤어도 돌리지 않은 가구면 앞도 그대로다
          const still = known && stand.includes(true) && stand.every((x, k) => x ?? shape[k] ?? false);
          const now = still ? facingOf(side, look, yield* this.lookAt(parts)) : null;
          if (now === null) missed.sides.push(n);
          else this.sides.set(n, now);
        }
      }
      now = sorted(chunks, l);
    }
    const { lone } = rec;
    if (lone) {
      const n = exact ? now.no[0]! : this.loneIn(lone[0], now);
      const parts = now.chunks.flatMap((c, k) => (now.no[k] === n ? c.own : []));
      const side = exact ? lone[1] : n && this.standing(lone[0], parts) ? facingOf(lone[1], lone.slice(2) as Look | [], yield* this.lookAt(parts)) : null;
      if (side !== null) this.sides.set(n, side);
      else missed.sides.push(n || now.no[0]!);
    }
    missed.turns = this.host.apply?.(rec, exact) ?? 0;
    // 부품 번호만 이어받았으면 되살린 것이 없다
    if (!exact && told({ ...rec, parts: undefined })) this.missed = missed;
    return now;
  }
  /** 612차: 나누지 않은 판의 가구가 지금 몇 번인가. 그것을 감싼 묶음을 GUID로 찾고, 여러 가구에 걸쳤거나 찾지 못하면 0. GUID가 없는 파일이면 지금도 하나뿐이고 놓인 꼴이 같을 때만 */
  private loneIn({ own, sum }: Mark, { chunks, no }: Split): number {
    const node = own ? (this.ids.get(own) ?? -1) : -1;
    if (node < 0) return !own && new Set(no).size === 1 && this.loneMark().sum === sum ? no[0]! : 0;
    const got = new Set(this.around([node], chunks, true).flatMap((l, k) => (l.length ? [no[k]!] : [])));
    return got.size === 1 ? [...got][0]! : 0;
  }
  /** 그 묶음이 그때와 같은 방향으로 놓였나. 방향을 모르면 든 부품(own)이 놓인 꼴로 */
  private standing(m: Mark, own: readonly number[]): boolean {
    const [node, { turns }] = [m.own ? (this.ids.get(m.own) ?? -1) : -1, this.list!];
    return (node >= 0 && turns ? stood(m, { ...m, turn: Array.from(turns.subarray(9 * node, 9 * node + 9)) }) : null) ?? this.shapes.placed(own).sum === m.sum;
  }
  /** 612차: 모두를 감싼 가장 안쪽의 묶음. 없으면 놓인 꼴만 적는다 */
  private loneMark(): Mark {
    const [first, ...others] = this.aparts.map((a) => a.path);
    const node = (first ?? []).filter((x, k) => others.every((l) => l[k] === x)).at(-1) ?? -1;
    const own = this.aparts.map((_, i) => i);
    const m = this.known({ node, depth: 0, own, boards: own.filter((i) => this.aparts[i]!.row >= 0).length });
    return node < 0 ? { ...m, path: '', own: '', name: '', def: '', turn: undefined, inner: undefined } : { ...m, inner: undefined };
  }
  /** 612차: 묶음마다, 그 안에 들었거나 그것을 품은 노드의 자리들(nodes의 몇째). 일의 양은 묶음과 노드의 수에 깊이를 곱한 것이다 */
  private around(nodes: readonly number[], chunks: readonly Chunk[], /** 그 묶음 자신도 */ self: boolean): number[][] {
    const { tree: t } = this.d;
    const out = chunks.map((): number[] => []);
    if (!t) return out;
    const at = new Map(chunks.flatMap((c, k) => (c.node >= 0 ? [[c.node, k] as const] : [])));
    const seat = new Map(nodes.flatMap((n, i) => (n >= 0 ? [[n, i] as const] : [])));
    nodes.forEach((n, i) => { if (n >= 0) for (const up of nodePath(t, n).slice(0, self ? undefined : -1)) { const k = at.get(up); if (k !== undefined) out[k]!.push(i); } });
    chunks.forEach((c, k) => { for (const up of c.node >= 0 ? nodePath(t, c.node).slice(0, -1) : this.aparts[c.own[0]!]!.path) { const i = seat.get(up); if (i !== undefined) out[k]!.push(i); } });
    return out;
  }
  private *lookAt(own: readonly number[]): Generator<void, Look> {
    const tilt = this.shapes.lean(own);
    yield;
    return [yield* frontOf(own, this.shapes, this.list!.rows), Math.round(1000 * tilt) / 1000];
  }
  /** 적어 둘 앞들. 셈한 앞과 돌린 각은 가구가 바뀌었을 때만 다시 잰다 */
  private sidesNow(): Kept['sides'] {
    return [...this.sides].filter(([no]) => this.units_.length || no !== this.no[0]).map(([no, side]) => {
      const u = this.units_.find((x) => x.no === no);
      return u ? ([no, side, ...this.lookOf(u)] as const) : ([no, side] as const);
    });
  }
  private lookOf(u: Unit): Look {
    let look = this.looks.get(u);
    if (!look) {
      const steps = this.lookAt(u.own);
      for (let r = steps.next(); !look; r = steps.next()) if (r.done) look = r.value;
      this.looks.set(u, look);
    }
    return look;
  }
  /** 고친 것을 적는다. part: 돌리기나 작업 묶음에 넣을 것, 철물 목록에서 고른 것 */
  private save(part: Part = {}): void {
    const { home, chunks, no, keep } = this;
    if (!keep || !home) return;
    const sides = this.sidesNow();
    // 612차: 나누지 않은 파일의 앞
    const lone = this.units_.length ? undefined : this.sides.get(no[0]!);
    const edited = this.pinned || chunks !== home.chunks || no.some((v, k) => v !== home.no[k]) || !!sides?.length || this.carried.length > 0;
    const l = [...chunks.map((c, k) => ({ mark: this.known(c), no: no[k]! })), ...this.carried];
    keep.put({
      marks: l.map((x) => x.mark),
      no: edited ? l.map((x) => x.no) : undefined,
      open: edited && this.opened.length ? this.opened : undefined,
      sides: sides?.length ? sides : undefined,
      lone: lone === undefined ? undefined : [this.loneMark(), lone, ...this.lookOf(this.whole)],
      ...('turns' in part ? { turns: part.turns } : {}),
      ...('pack' in part ? { pack: part.pack } : {}),
      ...('goods' in part ? { goods: part.goods } : {}),
      ...('aside' in part ? { aside: part.aside } : {}),
      ...('costs' in part ? { costs: part.costs } : {}),
      ...('steps' in part ? { steps: part.steps } : {}),
      ...('ways' in part ? { ways: part.ways } : {}),
      ...('shelves' in part ? { shelves: part.shelves } : {}),
      ...('match' in part ? { match: part.match } : {}),
      ...('quote' in part ? { quote: part.quote } : {}),
      ...('finish' in part ? { finish: part.finish } : {}),
      ...('load' in part ? { load: part.load } : {}),
      ...('install' in part ? { install: part.install } : {}),
      ...('fit' in part ? { fit: part.fit } : {}),
      ...('lead' in part ? { lead: part.lead } : {}),
      ...('paint' in part ? { paint: part.paint } : {}),
      ...('hung' in part ? { hung: part.hung } : {}),
      ...('holes' in part ? { holes: part.holes } : {}),
      ...('tops' in part ? { tops: part.tops } : {}),
      ...('rails' in part ? { rails: part.rails } : {}),
      ...('deeds' in part ? { deeds: part.deeds } : {}),
      ...('size' in part ? { size: part.size } : {}),
      ...('row' in part ? { row: part.row } : {}),
      ...('front' in part ? { front: part.front } : {}),
      ...('doors' in part ? { doors: part.doors } : {}),
      ...('inside' in part ? { inside: part.inside } : {}),
      ...('niches' in part ? { niches: part.niches } : {}),
      ...('hang' in part ? { hang: part.hang } : {}),
      ...('light' in part ? { light: part.light } : {}),
      ...('drop' in part ? { drop: part.drop } : {}),
      ...(this.parts ? { parts: this.parts.kept } : {}),
      ...(this.done ? { done: (this.done = this.renew(this.done)) } : {}),
    });
    this.wiped = null;
    this.tellKept();
  }
  /** 가구 번호를 적은 이름표나 작업 묶음, 원판 배치를 내보냈다. 왼쪽에 장을 하나 더하면 처음 나눈 번호가 모두 밀려 이미 붙인 이름표와 달라지므로, 고치지 않았어도 그 번호를 기억한다 */
  pin(): void {
    if (this.pinned || !this.units_.length) return;
    this.pinned = true;
    this.save();
  }
  /** 594차: 부품 번호를 적은 종이나 파일을 내보냈다. 이때부터 그 번호를 기억하고, 고친 파일에서도 그대로인 부품에는 같은 번호를 쓴다 */
  pinParts(): void {
    const { prints, list, d, parts } = this;
    if (!prints || !list || !this.keep || !this.home) return;
    this.parts = pinned(list.rows, prints, parts, (node) => d.treeInfo?.guid[node] ?? '', this.some, this.unseenPart, this.unitsIn, !!this.host.wood?.());
    this.held = list;
    this.save();
    this.compare();
  }

  // ───────────────────────── 601차: 작업장의 표시 ─────────────────────────

  /** 노드의 GUID의 길(맨 위부터)의 지문. 하나라도 없으면 빈 글 */
  private pathOf(node: number): string {
    let s = this.paths.get(node);
    if (s === undefined) {
      const guids = node < 0 ? [] : nodePath(this.d.tree!, node).map((n) => this.d.treeInfo?.guid[n] ?? '');
      this.paths.set(node, (s = guids.length && guids.every(Boolean) ? lotMark(guids.join('/')) : ''));
    }
    return s;
  }
  /** 지금 목록의 부품 하나하나 */
  pieces(): Pieces {
    const { list, chunks, no: of, parts, aparts } = this;
    const now = [list, chunks, of, parts, aparts];
    if (!this.pieces_ || this.pieces_.from.some((x, i) => x !== now[i])) this.pieces_ = { from: now, of: this.pieced() };
    return this.pieces_.of;
  }
  private pieces_: { from: readonly unknown[]; of: Pieces } | null = null;
  private pieced(): Pieces {
    const { rows } = this.list!;
    const id = (row: number, nth: number): PieceId => {
      const { nodes, bits = [] } = rows[row]!;
      const bit = bits[nth - nodes.length];
      const node = nodes[nth] ?? bit?.node ?? -1;
      const g = this.d.treeInfo?.guid[node];
      return { at: nth < nodes.length || !bit ? `${node}` : `${bit.node}/${bit.tris[0]}/${bit.tris[1]}`, path: this.pathOf(node), own: g ? lotMark(g) : '' };
    };
    // 가구가 하나뿐이라 나누지 않은 것으로 보일 때도 그 묶음의 번호로: 다음 판에서 하나가 더해지거나 빠져도 이어지게
    const at = new Map(this.chunks.flatMap((c, k) => c.own.map((i) => [`${this.aparts[i]!.row} ${this.aparts[i]!.nth}`, this.no[k]!] as const)));
    return { rows: rows.map((r, i) => ({ no: noOf(rows, i), count: r.count })), id, unit: (row, nth) => at.get(`${row} ${nth}`) ?? 0 };
  }
  /** 표시를 되살렸거나 읽었다 */
  private tellShop(): void {
    const { of } = readMarks(this.done ?? { list: [] }, this.pieces());
    if (this.done) this.host.shop?.((row, nth) => of.has(keyOf(row, nth)));
  }
  /** 번호와 가구 번호를 지금 것으로 */
  private renew(done: KeptDone): KeptDone {
    const now = this.pieces();
    return { ...done, list: writeMarks(readMarks(done, now), now), ...(done.laid ? { laid: renewed(done.laid, now) } : {}), ...(done.load ? { load: renewLoads(done.load, now) } : {}), ...(done.put ? { put: renewLoads(done.put, now) } : {}) };
  }
  /** 표시한 부품이 이 파일에 있지만 숨겨서 목록에 없는가. 그 자리나 그 안에 목록의 부품이 있으면 숨긴 것이 아니라 고친 것이다(한 그룹에 함께 그린 판들을 저마다 묶은 것 등). 일의 양은 노드의 수와 깊이의 곱이다 */
  private *hidden(): Generator<void, (x: PieceId) => boolean> {
    const { tree: t } = this.d;
    const [all, listed] = [new Set<string>(), new Set<string>()];
    for (let n = 0; t && n < t.count; n++) {
      all.add(this.pathOf(n));
      if (n % 2000 === 1999) yield;
    }
    for (const r of this.list!.rows) for (const n of new Set([...r.nodes, ...(r.bits ?? []).map((b) => b.node)])) if (t && n >= 0) for (const k of nodePath(t, n)) listed.add(this.pathOf(k));
    yield;
    return ({ path, own }) => (path ? all.has(path) && !listed.has(path) : !!own && this.unseenPart(own));
  }
  /** 앞 판의 표시를 지금 목록에 */
  private *inherit(rec: Kept): Generator<void, KeptDone> {
    const got = yield* this.numbers([rec.parts!], false);
    const now = this.pieces();
    // 가구의 번호는 그 판의 것이다. 지금 번호는 다른 판에서 이어받았을 수 있으므로, 어느 묶음이 어느 묶음인지로 바꾼다
    const hidden = yield* this.hidden();
    const units = new Map<number, number>();
    if (rec.no) for (const [i, j] of pairs(rec.marks, this.chunks.map((c) => this.known(c)), this.kin(rec)).entries()) if (j >= 0 && rec.no[i] && !units.has(rec.no[i]!)) units.set(rec.no[i]!, this.no[j]!);
    yield;
    const own = <T extends { unit: number }>(x: T): T => (rec.no && x.unit ? { ...x, unit: units.get(x.unit) ?? -1 } : x);
    const was: KeptDone = { ...rec.done!, list: rec.done!.list.map(own) };
    const from = this.list!.rows.map((_, i) => got?.from[i]?.no ?? 0);
    const carried = carryMarks(was, from, new Map(rec.parts!.list.map((x) => [x.no, x.print.still.slice(0, 3)])), now, hidden);
    const { marks, lost } = carried;
    yield;
    // 602차: 자르기 시작한 배치
    const { laid } = rec.done!;
    const units_ = (l: Laid['sheets']): Laid['sheets'] => l.map((x) => ({ ...x, spots: x.spots.map(own) }));
    const { load, put } = rec.done!;
    const [loads, puts] = [load, put].map((x) => x && carryLoads(x, from, new Map(rec.parts!.list.map((y) => [y.no, y.print.still.slice(0, 3)])), now, hidden, (no) => (rec.no ? (units.get(no) ?? -2) : no)));
    const next = laid && carryLaid({ ...laid, sheets: units_(laid.sheets), ...(laid.bars ? { bars: units_(laid.bars) } : {}) }, was, carried, from, now, hidden);
    // 새로 푼 것이 없으면 이미 본 것이다
    const told = was.seen && lost.every((x) => x.why !== 'apart' && was.lost?.some((y) => y.no === x.no && y.why === x.why && x.n.every((c, i) => c === y.n[i])));
    // 619차: 누른 때도 잇는다. 푼 것은 GUID의 길이 하나로 이어지는 부품에만
    const times = new Map((rec.done!.when ?? []).map((x) => [x.at, x] as const));
    const when = new Map<string, Timed>();
    if (times.size) {
      const at = (key: string): PieceId => { const [row, nth] = key.split(' ').map(Number) as [number, number]; return now.id(row, nth); };
      for (const [x, key] of carried.to) { const t = times.get(x.at); if (x.at && t) { const id = at(key); when.set(id.at, { at: id.at, path: id.path, t: t.t }); times.delete(x.at); } }
      const paths = new Map<string, PieceId | null>();
      now.rows.forEach(({ count }, row) => { for (let k = 0; k < count; k++) { const id = now.id(row, k); if (id.path) paths.set(id.path, paths.has(id.path) ? null : id); } });
      for (const x of times.values()) { const id = x.path ? paths.get(x.path) : null; if (id && !when.has(id.at) && x.t.every((v) => v <= 0)) when.set(id.at, { at: id.at, path: id.path, t: x.t }); }
      yield;
    }
    const { extra, redo, unredo } = rec.done!;
    // 621차: 다시 만든 기록은 GUID의 길로 잇는다. 자리는 앞 파일의 것이라 비운다
    return tidy({ list: writeMarks(marks, now), ...(redo?.length ? { redo: redo.map((x) => ({ ...x, at: '' })) } : {}), ...(unredo?.length ? { unredo } : {}), ...(extra?.length ? { extra } : {}), ...(when.size ? { when: [...when.values()] } : {}), ...(lost.length ? { lost } : {}), ...(told ? { seen: true as const } : {}), from: true, ...(next ? { laid: next } : {}), ...(loads ? { load: loads } : {}), ...(puts ? { put: puts } : {}) });
  }
  /** 지금의 표시. 같은 파일을 연 다른 창이 그사이 적은 것이 있으면 그것 */
  marked(): KeptDone | null {
    return (this.done = this.kept?.done ?? this.done);
  }
  /** 표시를 적는다. 처음이면 부품 번호와 가구 번호까지: 작업장에서 부르는 번호이고, 조립한 부품이 어느 가구의 것인지를 가구 번호로 잇는다 */
  tick(done: KeptDone): void {
    this.done = tidy(done);
    this.pinned = true;
    if (this.held === this.list) this.save();
    else this.pinParts();
  }
  /** 602차: 배치가 쓸 지금의 부품과 표시. 가구를 아직 나누지 않았으면(부품을 알아볼 수 없다) null */
  desk(): { pieces: Pieces; done: KeptDone } | null {
    return this.list && this.home ? { pieces: this.pieces(), done: this.marked() ?? { list: [] } } : null;
  }
  /** 602차: 자르기 시작한 배치를 적는다 */
  lay(laid: Laid): void {
    this.tick({ ...(this.marked() ?? { list: [] }), laid });
  }
  /** 이 브라우저에 두지 못했다 */
  get lost(): boolean {
    return !!this.keep?.failed;
  }
  /** 다른 기기로 옮길 글(표시한 적이 없으면 null) */
  workText(): string | null {
    return this.done && (this.keep?.workFile() ?? null);
  }
  /** 619차: 이름표의 QR에 적을 것과, 읽은 것이 이 목록의 어느 한 장인지 */
  tagger(): Tagger | null {
    return this.list && this.home ? taggerOf(this.keep?.mark ?? null, () => this.pieces()) : null;
  }
  /** 다른 기기에서 저장한 표시를 읽는다. 이 기기에 번호도 표시도 없으면 번호와 가구까지 그대로 쓰고, 있으면 합친다(619차: 단계마다 늦게 누른 쪽으로 — 전에는 더 나아간 쪽이라 푼 것이 되살아났다). none: 이 모형의 부품과 맞는 것이 없다 */
  async takeWork(text: string): Promise<{ read: number; whole: boolean; other: boolean; /** 602차: 두 기기의 배치가 달라 저쪽의 굳은 장을 다 쓰지 못했다 */ apart?: boolean; /** 606차: 두 기기에서 싼 묶음이 달라 저쪽에서 실은 것을 쓰지 못했다 */ packed?: boolean; /** 619차: 이 기기에 새로 더해진 부품의 수, 한쪽에서 풀어 풀린 부품들, 자리가 없어 옮기지 못한 단계의 이름 */ more?: number; less?: { row: number; nth: number; mine: Mask; theirs: Mask; now: Mask }[]; full?: string[] } | 'bad' | 'new' | 'none'> {
    const got = this.keep?.readWork(text);
    if (!got || got === 'new') return got ?? 'bad';
    if (!(await this.ready()) || !this.prints) return 'none';
    const { turn, list, prints, some, cut } = this;
    const { rec, mine } = got;
    const read = rec.done!.list.length;
    if (!mine) {
      const fit = await pace(this.numbers([rec.parts!], false), () => turn === this.turn);
      if (!fit?.from.some(Boolean)) return 'none';
    }
    const { kept } = this;
    if (!kept?.no && !kept?.parts && !kept?.done) {
      this.set(list, prints, some, cut);
      this.given = got;
      if (!(await this.ready())) return 'none';
      this.pinParts();
      return { read, whole: true, other: false };
    }
    const now = this.pieces();
    const had = this.marked() ?? { list: [] };
    const all = readMarks(had, now);
    const from: KeptDone | undefined = mine ? rec.done! : await pace(this.inherit(rec), () => turn === this.turn);
    if (!from) return 'none';
    const add = readMarks(from, now);
    // 619차: 단계는 이름으로 잇고, 단계마다 늦게 누른 쪽을 쓴다. 지금 목록에 없는(숨긴) 부품의 것도 함께
    const { extra, to, full } = mergeExtras(had.extra ?? [], from.extra ?? []);
    const keyAt = new Map<string, string>();
    now.rows.forEach(({ count }, row) => { for (let k = 0; k < count; k++) keyAt.set(now.id(row, k).at, keyOf(row, k)); });
    const idAt = new Map([...keyAt].map(([at, key]) => [key, at] as const));
    const side = ({ of, rest }: typeof all, when: readonly Timed[] | undefined, turn_: ReadonlyMap<number, number> | null): Parameters<typeof mergeMarks>[0] => ({
      of: new Map([...[...of].map(([key, m]) => [idAt.get(key)!, m] as const), ...rest.flatMap((x) => (x.at ? [[x.at, x.mask] as const] : []))].map(([at, m]) => [at, turn_ ? renamed(m, turn_) : m])),
      when: new Map((when ?? []).map((x) => [x.at, turn_ ? retimed(x.t, turn_) : x.t])),
    });
    const merged = mergeMarks(side(all, had.when, null), side(add, from.when, to));
    const rest = new Map<string, DonePiece>([...add.rest, ...all.rest].map((x) => [x.at || x.path, x]));
    [all.of, all.rest] = [new Map(), []];
    for (const [at, mask] of merged.of) { const key = keyAt.get(at); if (key) all.of.set(key, mask); }
    for (const x of rest.values()) { const mask = x.at ? (merged.of.get(x.at) ?? 0) : x.mask; if (mask) all.rest.push({ ...x, mask }); }
    const pathAt = new Map([...(from.when ?? []), ...(had.when ?? [])].map((x) => [x.at, x.path] as const));
    const when = [...merged.when].map(([at, t]): Timed => ({ at, path: pathAt.get(at) ?? '', t }));
    const less = merged.less.flatMap(({ at, mine: a, theirs: b, now: c }) => { const key = keyAt.get(at); if (!key) return []; const [row, nth] = key.split(' ').map(Number) as [number, number]; return [{ row, nth, mine: a, theirs: b, now: c }]; });
    const lost = [...(had.lost ?? []), ...(from.lost ?? []).filter((x) => !had.lost?.some((y) => y.no === x.no && y.why === x.why))];
    const nos = new Map(now.rows.flatMap(({ no, count }, row) => Array.from({ length: count }, (_, k) => [now.id(row, k).at, no] as const)));
    const marks = writeMarks(all, now);
    const both = mergeLaid(had.laid, from.laid, cutKeys({ list: marks }));
    const packed = mergeLoads(had.load, from.load);
    const put = mergePuts(had.put, from.put);
    this.tick({ ...had, list: marks, ...(extra.length ? { extra } : {}), ...(when.length ? { when } : {}), ...(lost.length ? { lost } : {}), ...(from.lost?.length ? { seen: undefined } : {}), ...(both.laid ? { laid: both.laid } : {}), ...(packed.load ? { load: packed.load } : {}), ...(put ? { put } : {}), redo: undefined, unredo: undefined, ...mergeRedo(had, from) });
    // 603차: 이 기기에서 조립 차례를 고친 적이 없으면 그 기기의 것을 쓴다
    const { steps, ways, match, load, install, hung, holes, tops, rails } = handed(rec, mine);
    // 605차: 경첩의 쪽은 문마다 이 기기에서 고른 것이 먼저다
    const mineWays = this.kept?.ways ?? [];
    const more = ways?.filter(([id]) => !mineWays.some((x) => x[0] === id)) ?? [];
    const part: Part = { ...(steps && !this.kept?.steps ? { steps } : {}), ...(more.length ? { ways: [...mineWays, ...more] } : {}), ...(match && !this.kept?.match ? { match } : {}), ...(load && !this.kept?.load ? { load } : {}), ...(install && !this.kept?.install ? { install } : {}), ...(hung && !this.kept?.hung ? { hung } : {}), ...(holes && !this.kept?.holes ? { holes } : {}), ...(tops && !this.kept?.tops ? { tops } : {}), ...(rails && !this.kept?.rails ? { rails } : {}) };
    if (Object.keys(part).length) {
      this.save(part);
      this.host.changed();
    }
    this.tellShop();
    return { read, whole: false, more: merged.more, ...(less.length ? { less } : {}), ...(full.length ? { full } : {}), ...(both.other ? { apart: true } : {}), ...(packed.other ? { packed: true } : {}), other: mine && rec.done!.list.some((x) => x.at && nos.has(x.at) && nos.get(x.at) !== x.no) };
  }
  /** GUID가 이어지는 파일의 것인가 */
  private kin(rec: Kept): boolean {
    const own = [...new Set(rec.marks.map((m) => m.own).filter(Boolean))];
    const hits = own.filter((x) => this.ids.has(x)).length;
    return hits > 0 && 2 * hits >= own.length;
  }
  /** 595차: 그 줄의 부품들이 든 가구의 번호(0은 어느 가구에도 들지 않음). 나누지 않았으면 없다 */
  private readonly unitsIn = (row: number): number[] | undefined => (this.units_.length ? Array.from({ length: this.list!.rows[row]!.count }, (_, k) => this.owner(row, k)?.no ?? 0) : undefined);
  /** 595차: 이미 뽑은 번호와 견줘 새로 자를 것과 남는 것. 기억한 번호가 없거나 달라진 것이 없으면 null */
  redo(): FromNumbers | null {
    return this.redone;
  }
  /** 596차: 다시 견준다. 한 몫에 끝나지 않으면 나눠 셈하고 끝난 때 탭을 다시 그린다. whole: 칸에 치는 중이라 끝까지(짝은 이미 포개 봤다) */
  private compare(whole = false): void {
    const at = ++this.asking;
    const alive = (): boolean => at === this.asking;
    const steps = this.comparing();
    const done = (x: FromNumbers | null): void => {
      this.redone = x;
      this.host.redo?.();
    };
    const end = performance.now() + SLICE[0];
    do {
      const r = steps.next();
      if (r.done) return done(r.value);
    } while (whole || performance.now() < end);
    pace(steps, alive).then((x) => {
      if (x === undefined || !alive()) return;
      done(x);
      this.host.show();
    }, (e: unknown) => console.error(e));
  }
  /** 고른 것만 찾은 목록은 나머지를 모르므로 견주지 않는다 */
  private *comparing(): Generator<void, FromNumbers | null> {
    const { parts, list, prints, some, d } = this;
    if (!parts || !list || !prints || some) return null;
    const { items, old, made } = yield* redoSteps(list.rows, prints, parts, {
      unseen: this.unseenPart,
      guid: (row) => { const { nodes, bits } = list.rows[row]!; const g = d.treeInfo?.guid[nodes[0] ?? bits?.[0]?.node ?? -1]; return g ? lotMark(g) : ''; },
      units: this.unitsIn,
    });
    if (items.every((x) => x.what === 'same') && made.every((x) => x.count === x.first)) return null;
    return { items, rows: list.rows, old, made, ...(this.byMarks ? { marked: true as const } : {}), change: (no, count) => this.refit(no, count) };
  }
  /** 이미 자른 개수를 고쳤다 */
  private refit(no: number, count: number): void {
    if (!this.parts) return;
    this.parts = { ...this.parts, kept: refit(this.parts.kept, no, count) };
    this.save();
    this.compare(true);
  }
  /** 596차: 기억한 그 번호의 부품인가. 앞 판의 파일과 견준 것은 뽑은 적이 없는 목록의 차례일 수 있다 */
  private knows({ no, print }: Pick<Spare, 'no' | 'print'>): boolean {
    const { same, list = [] } = this.parts?.kept ?? {};
    const x = list.find((y) => y.no === no);
    return !!x && x.print.still.every((v, i) => Math.abs(v - print.still[i]!) <= same!);
  }
  /** 596차: 재료로 켜 버렸다고 기억한 그 부품의 수 */
  spent(x: Pick<Spare, 'no' | 'print'>): number {
    return this.knows(x) ? (this.parts!.kept.used?.find(([no]) => no === x.no)?.[1] ?? 0) : 0;
  }
  /** 596차: 재료로 켰다고 적는다(n이 음수면 되돌린다). 기억한 번호가 아닌 것은 적지 않고 돌려준다 */
  spend(l: readonly Spare[]): Spare[] {
    const own = l.filter((x) => this.knows(x));
    if (own.length) {
      this.parts = { ...this.parts!, kept: own.reduce((k, x) => burn(k, x.no, x.n), this.parts!.kept) };
      this.save();
    }
    return l.filter((x) => !own.includes(x));
  }
  /** 597차: 견주는 앞 판에서 뽑은 번호들 */
  private readonly olds = new WeakMap<PlateVersus, KeptParts>();
  /** 견주는 앞 판에서 뽑은 번호를 그 줄들에 적는다. 뽑은 적이 없는 파일이면 그 목록의 차례 그대로다 */
  async older(v: PlateVersus): Promise<void> {
    const kept = v.print && this.keep?.partsOf(v.print);
    if (!kept || !v.prints) return;
    this.olds.set(v, kept);
    try {
      const got = await pace(numbering(v.rows, v.prints, [kept], true), () => true);
      v.rows.forEach((r, i) => (r.no = got?.from[i]?.no ?? 0));
    } catch (e) {
      // 견준 것은 그대로 보인다(번호는 그 목록의 차례)
      console.error(e);
    }
  }
  /** 견주는 앞 판의 번호를 이 목록에서 이어 간다. 이 파일에 기억하던 부품 번호는 버린다 */
  async adopt(v: PlateVersus): Promise<void> {
    const { list, prints, turn } = this;
    if (!list || !prints || !v.prints || !(await this.ready())) return;
    try {
      const parts = await pace(numbering(list.rows, prints, [partsOf(v.rows, v.prints, this.olds.get(v) ?? null)], false), () => turn === this.turn);
      if (!parts || turn !== this.turn) return;
      this.parts = parts;
      this.host.number?.(parts.nos);
      this.held = null;
      this.save();
      this.compare();
    } catch (e) {
      // 단추가 남아 다시 누를 수 있다
      console.error(e);
    }
  }
  /** 앞에 뽑은 것과 다른 점 */
  private diff(): PartDiff | null {
    const { parts, list } = this;
    return parts && list && diffOf(list.rows, parts, this.unseenPart, this.some);
  }
  /** 그 GUID의 것이 이 파일에 있지만 숨겨서 목록에 없는가 */
  private readonly unseenPart = (own: string): boolean => {
    const guid = this.d.treeInfo?.guid ?? [];
    this.listed ??= new Set(this.list!.rows.flatMap((r) => [...r.nodes, ...(r.bits ?? []).map((b) => b.node)]).map((n) => (guid[n] ? lotMark(guid[n]) : '')));
    return this.ids.has(own) && !this.listed.has(own);
  };
  /** 돌리기나 작업 묶음에 넣을 것, 철물 목록에서 고른 것이 바뀌었다 */
  remember(part: () => Part): Promise<void> {
    const { turn } = this;
    // 되살리는 중이면 그 뒤에 본다
    return this.ready().then((ok) => { if (ok && turn === this.turn) this.save(part()); });
  }
  /** 이 파일에 기억한 것 */
  get kept(): Kept | null {
    return this.keep?.find(() => [], () => false)?.rec ?? null;
  }
  /** 지우고 처음대로 */
  private forget(): void {
    const had = this.kept;
    this.keep!.drop();
    // 601차: 자르는 중에 지워지면 안 된다
    const done = this.done?.list.length || this.done?.lost || this.done?.laid || anyLoaded(this.done?.load) || this.done?.put ? this.done : null;
    if (had && done) this.keep!.put({ marks: had.marks, parts: had.parts, done });
    this.missed = null;
    // 597차: 빼던 것이 달라지면 목록째 처음대로
    if (this.retrim(null, true)) {
      this.host.apply?.(null, true);
      this.wiped = had;
      void this.ready().then((ok) => {
        if (!ok) return;
        this.host.show();
        this.keptAt?.querySelector<HTMLElement>('.keep-undo')?.focus({ preventScroll: true });
      });
      return;
    }
    if (this.parts && !done) {
      this.parts = null;
      this.host.number?.(null);
      this.compare();
    }
    this.reset();
    this.host.apply?.(null, true);
    this.wiped = had;
    this.host.show();
    this.keptAt?.querySelector<HTMLElement>('.keep-undo')?.focus({ preventScroll: true });
  }
  /** 지운 것을 되돌린다 */
  private async back(): Promise<void> {
    const { wiped, home, turn } = this;
    if (!wiped || !home) return;
    // 597차: 빼던 것이 달라지면 적어 둔 것째 되돌려 처음부터 되살린다
    if (wiped.goods || wiped.aside) {
      this.keep!.put(wiped);
      if (this.retrim()) {
        if (await this.ready()) this.host.show();
        this.keptAt?.querySelector<HTMLElement>('.keep-drop')?.focus({ preventScroll: true });
        return;
      }
    }
    this.sides.clear();
    let now: Split | undefined;
    try {
      if (wiped.parts && this.prints) {
        const parts = await pace(numbering(this.list!.rows, this.prints, [wiped.parts], true), () => turn === this.turn);
        if (turn !== this.turn) return;
        this.parts = parts ?? null;
        this.host.number?.(this.parts?.nos ?? null);
        this.compare();
      }
      now = await pace(this.revive(home, { rec: wiped, exact: true, known: true, at: 0 }), () => turn === this.turn);
    } catch (e) {
      console.error(e);
      this.failed = '가구를 나누지 못했습니다.';
      this.tell();
    }
    if (!now) return;
    this.take(now.chunks, now.no);
    this.save({ turns: this.host.turns?.(), pack: wiped.pack, goods: wiped.goods, aside: wiped.aside, costs: wiped.costs, steps: wiped.steps, ways: wiped.ways, shelves: wiped.shelves, match: wiped.match, quote: wiped.quote, load: wiped.load, install: wiped.install, fit: wiped.fit, lead: wiped.lead, paint: wiped.paint, hung: wiped.hung, holes: wiped.holes, tops: wiped.tops, rails: wiped.rails, deeds: wiped.deeds, size: wiped.size, niches: wiped.niches, hang: wiped.hang, light: wiped.light, drop: wiped.drop });
    // 603차: 되돌린 조립 차례로, 605차: 되돌린 경첩의 쪽으로 다시
    if (wiped.steps || wiped.ways || wiped.match) this.host.changed();
    this.host.show();
    this.keptAt?.querySelector<HTMLElement>('.keep-drop')?.focus({ preventScroll: true });
  }
  /** 번호와 앞을 처음 나눈 대로 */
  private reset(): void {
    this.clear();
    [this.bad, this.failed, this.opened, this.carried, this.pinned] = [-1, '', [], [], false];
    this.sides.clear();
    this.take(this.home!.chunks, this.home!.no);
  }
  private tellKept(): void {
    // 619차: 탭의 위쪽이 늘면 누르던 단추가 밀려난다
    if (!this.keptAt || held(this, () => this.tellKept())) return;
    const { kept } = this;
    drawKept(this.keptAt, { kept: kept && told(kept) ? kept : null, failed: !!this.keep?.failed, missed: this.missed, parts: this.diff(), undo: !!this.wiped }, this.d.units, () => this.forget(), () => void this.back());
  }
  /** 탭의 「이 파일에서 고친 것」 */
  renderKept(host: HTMLElement): void {
    host.append((this.keptAt = h('div', { class: 'plate-piece' })));
    if (this.home) this.tellKept();
  }

  // ───────────────────────── 쓰는 쪽에 ─────────────────────────

  /** 603차: 부품(aparts의 차례)을 다음에 열었을 때 알아볼 글. GUID의 길이 없으면 이 파일에서만 맞는 자리다 */
  idOf(i: number): string {
    const { node, from } = this.aparts[i]!;
    return (node >= 0 && this.pathOf(node)) || `@${node}/${from[0]!.item}/${from[0]!.tris[0]}`;
  }

  /** 그 줄의 몇째 부품이 든 가구(없으면 null). 이름표의 몇째와 같은 차례다 */
  owner(row: number, nth: number): Unit | null {
    if (this.owners?.of !== this.units_) {
      const at = new Map<string, Unit>();
      for (const u of this.units_) for (const i of u.own) at.set(`${this.aparts[i]!.row} ${this.aparts[i]!.nth}`, u);
      this.owners = { of: this.units_, at };
    }
    return this.owners!.at.get(`${row} ${nth}`) ?? null;
  }

  /** 앞으로 볼 쪽. 사람이 정한 것이 먼저다 */
  *facing(u: Unit): Generator<void, Side> {
    const set = this.sides.get(this.seat(u));
    if (set !== undefined) return set;
    let side = this.fronts.get(u);
    if (side === undefined) { const was = this.elder(u); this.fronts.set(u, (side = was ? yield* this.host.past!.furn.facing(was) : yield* frontOf(u.own, this.shapes, this.list!.rows))); }
    return side;
  }
  /** 626차: 사람이 정한 앞이 달라졌는지 볼 글 */
  get sidesSign(): string {
    return JSON.stringify([...this.sides]);
  }
  /** 이미 아는 앞 */
  sideOf(u: Unit): Side {
    return this.sides.get(this.seat(u)) ?? this.fronts.get(u) ?? 0;
  }
  face(u: Unit, side: Side): void {
    this.sides.set(this.seat(u), side);
    this.save();
    this.host.faced?.();
  }
  /** 똑같은 가구끼리. 지금 보이는 것으로 견주고, 사람이 앞을 달리 정한 것은 묶지 않는다. mark(596차): 이것이 다른 것도 묶지 않는다. gone: 모두 숨긴 가구 */
  *kinds(units: readonly Unit[], seen: Seen, each: boolean, mark: (u: Unit) => string = () => ''): Generator<void, { kinds: Kind[]; gone: Unit[] }> {
    const { aparts, shapes } = this;
    const got = yield* kindsOf(units.map((u) => u.own), shapes, (i) => {
      const a = aparts[i]!;
      const from = a.from.flatMap(({ item, tris }) => {
        if (!seen.has(item)) return [];
        const some = seen.get(item);
        const left = some ? Uint32Array.from(within({ tris }, some).flatMap(({ start, count }) => [...tris.subarray(start, start + count)])) : tris;
        return left.length ? [{ item, tris: left }] : [];
      });
      return from.length ? shapes.body(i, { ...a, from }).tris : null;
    });
    const kinds: Kind[] = got.kinds.flatMap((l) => {
      const own = l.map((k) => units[k]!);
      if (each) return own.map((u): Kind => [u]);
      const by = new Map<string, Unit[]>();
      for (const u of own) { const key = `${this.sides.get(u.no)} ${mark(u)}`; by.set(key, [...(by.get(key) ?? []), u]); }
      return [...by.values()] as unknown as Kind[];
    });
    return { kinds: kinds.sort((a, b) => a[0].no - b[0].no), gone: got.gone.map((k) => units[k]!) };
  }
  /** 부품들이 든 줄마다의 개수. picks: 앞 판과 견줘 고른 부품만(줄 → 몇째 것들) */
  count(own: readonly number[], picks: ReadonlyMap<number, readonly number[]> | null = null): Map<number, number> {
    const out = new Map<number, number>();
    for (const i of own) {
      const { row, nth } = this.aparts[i]!;
      if (row >= 0 && (!picks || picks.get(row)?.includes(nth))) out.set(row, (out.get(row) ?? 0) + 1);
    }
    return out;
  }

  // ───────────────────────── 강조 ─────────────────────────

  now(): Lit | null {
    const c = this.chunks[this.at];
    if (!c) return null;
    if (c.node >= 0) return { nodes: [c.node] };
    const { row, nth, from } = this.aparts[c.own[0]!]!;
    // 판이 아닌 것은 어느 줄의 것인지 적어 두지 않아 형상으로
    const r = this.list!.rows[row];
    if (!r) return { nodes: [], bits: [{ node: -1, tris: Uint32Array.from(from.flatMap(({ item, tris }) => runsOf(tris).flatMap((x) => [item, x.start, x.count]))) }] };
    return nth < r.nodes.length ? { nodes: [r.nodes[nth]!] } : { nodes: [], bits: [r.bits![nth - r.nodes.length]!] };
  }
  clear(): void {
    this.at = -1;
    this.mark();
  }
  private mark(): void {
    for (const b of this.body?.querySelectorAll<HTMLElement>('.furn-row') ?? []) b.setAttribute('aria-pressed', String(Number(b.dataset.chunk) === this.at));
  }

  // ───────────────────────── 탭 ─────────────────────────

  private number(k: number, no: number): void {
    const l = [...this.no];
    l[k] = no;
    this.take(this.chunks, l);
    this.save();
  }
  /** 묶음의 안을 저마다. 안에서 가구를 둘 이상 찾으면 그 번호로, 아니면 모두 그 묶음의 번호로 */
  private async open(k: number): Promise<void> {
    const { turn, chunks, no } = this;
    const own = inside(this.aparts, chunks[k]!);
    if (!own || this.busy) return;
    this.busy = true;
    this.tell();
    let got: number[] | undefined;
    try {
      got = await pace(numbersOf(own, this.shapes, this.list!.rows), () => turn === this.turn);
    } catch (e) {
      console.error(e);
      if (turn === this.turn) this.failed = '가구를 나누지 못했습니다.';
    }
    if (turn !== this.turn) return;
    this.busy = false;
    if (!got) return this.tell();
    this.opened.push(this.known(chunks[k]!));
    this.clear();
    const now = spread({ chunks, no }, k, own, got);
    this.take(now.chunks, now.no);
    this.save();
    this.shown = Math.max(this.shown, k + own.length);
    this.host.show();
    this.body?.querySelector<HTMLElement>(`[data-furn="${k}"]`)?.focus({ preventScroll: true });
  }

  /** 상태만 다시 쓴다(칸의 초점은 그대로) */
  private tell(): void {
    const { body } = this;
    if (!body) return;
    const { units, rest, bad } = this;
    const failed = bad >= 0 ? '가구 번호는 1부터 9999까지 넣으세요. 비우면 어느 가구에도 넣지 않습니다.' : this.failed;
    const error = body.querySelector<HTMLElement>('.nest-error')!;
    error.hidden = !failed;
    if (error.textContent !== failed) error.textContent = failed;
    const said: Mixed[] = this.busy || !this.home && !this.failed ? [['가구를 나누는 중…']]
      : units.length ? [[`가구 ${fmtCount(units.length)}개로 나눔`], ...(rest.length ? [[`어느 가구에도 들지 않은 부품 ${fmtCount(rest.length)}개`]] : [])]
      : [[this.chunks.some((c) => c.node >= 0) ? '지금은 모두 가구 하나입니다. 나누려면 번호를 다르게 넣으세요.' : '그룹이나 구성 요소로 묶은 가구가 없어 나눌 것이 없습니다.']];
    if (!this.busy) for (const m of this.lapped()) said.push(m);
    const told = JSON.stringify(said.map(mixText));
    if (told !== this.told) body.querySelector('.furn-said')!.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    this.told = told;
    for (const x of body.querySelectorAll<HTMLInputElement | HTMLButtonElement>('.furn-no, .furn-open, .furn-home')) x.disabled = this.busy;
  }

  render(host: HTMLElement): void {
    if (!this.list) return;
    const ul = h('ul', { class: 'furn-list' });
    const add = (k: number): HTMLElement => {
      const c = this.chunks[k]!;
      const input = h('input', { type: 'text', inputmode: 'numeric', class: 'nest-input furn-no', 'data-furn': k, autocomplete: 'off', enterkeyhint: 'done', maxlength: 4, 'aria-label': '가구 번호' });
      input.value = this.no[k] ? String(this.no[k]) : '';
      input.addEventListener('change', () => {
        const s = input.value.normalize('NFKC').trim();
        const ok = /^(?:[1-9]\d{0,3})?$/.test(s);
        this.bad = ok ? -1 : k;
        for (const x of ul.querySelectorAll('[aria-invalid]')) ['aria-invalid', 'aria-describedby'].forEach((a) => x.removeAttribute(a));
        if (ok) {
          input.value = s;
          return this.number(k, Number(s));
        }
        input.setAttribute('aria-invalid', 'true');
        input.setAttribute('aria-describedby', 'furn-error');
        this.tell();
      });
      const b = h('button', { class: 'cmp-row furn-row', type: 'button', 'data-chunk': k, 'aria-pressed': String(this.at === k) }, h('span', { class: 'cmp-name', ...SKIP }, ...mixNodes(this.name(c))), c.node < 0 ? null : h('span', { class: 'count' }, `부품 ${fmtCount(c.boards)}개`));
      b.addEventListener('click', () => {
        this.at = this.at === k ? -1 : k;
        this.mark();
        this.host.light(this.now());
      });
      const open = inside(this.aparts, c) ? h('button', { class: 'mini-btn furn-open', type: 'button' }, '안을 나누기') : null;
      open?.addEventListener('click', () => void this.open(k));
      ul.append(h('li', { class: 'furn-line' }, input, b, open));
      return input;
    };
    const to = Math.min(this.shown, this.chunks.length);
    for (let k = 0; k < to; k++) add(k);
    const more = moreBtn(this.chunks.length, to, LINES, (from, end) => {
      this.shown = end;
      const first = add(from);
      for (let k = from + 1; k < end; k++) add(k);
      return first;
    });
    const home = h('button', { class: 'mini-btn furn-home', type: 'button' }, '처음 나눈 대로');
    home.addEventListener('click', () => {
      if (!this.home) return;
      this.reset();
      this.save();
      this.host.show();
      this.body?.querySelector<HTMLElement>('.furn-home')?.focus({ preventScroll: true });
    });
    const some = this.chunks.some((c) => c.node >= 0);
    this.body = h(
      'div',
      { class: 'nest furn cmp-list' },
      hint('맨 위의 그룹이나 구성 요소 하나를 가구 하나로 봅니다. 온 모형을 감싼 것 하나뿐이면 그 안을 봅니다. 치수 도면, 조립 그림, 작업 묶음을 이 가구마다 낼 수 있습니다.'),
      h('div', { class: 'furn-said', role: 'status', ...SKIP }),
      h('p', { class: 'nest-error', id: 'furn-error', role: 'alert', hidden: true }),
      ...(some
        ? [
            hint('같은 번호를 넣으면 한 가구로 합치고, 비우면 어느 가구에도 넣지 않습니다. 줄을 누르면 3D 보기에서 강조합니다.'),
            ul,
            ...(more ? [more] : []),
            h('div', { class: 'file-acts' }, home),
            hint('다른 묶음 속에 든 서랍은 그 가구에 넣고, 부품 하나뿐인 묶음과 한 겹으로 짠 문짝은 따로 둡니다. 부품 번호, 원판 배치, 각재 자르기는 온 모형에서 하나 그대로입니다.'),
          ]
        : []),
    );
    host.append(groupSection('가구 나누기', this.body));
    this.told = '';
    this.tell();
  }
}
