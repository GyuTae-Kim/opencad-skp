/**
 * 591차: 「판 부품」 탭의 「작업 묶음 인쇄」(누를 때 받는 조각) — 치수 도면 · 조립 그림 · 부품표 · 가공 도면 · 원판 배치 · 각재 자르기 · 가공 합계 가운데 고른 것을 한 번에 인쇄한다(PDF로도).
 * 전에는 저마다의 단추를 차례로 눌러 따로 인쇄해야 했고, 종이와 재는 기준이 서로 어긋날 수 있었다.
 *
 * - 쪽은 저마다의 묶음이 내준다(pack). 단추로 따로 낸 종이와 같은 글과 그림이다. 여기서는 부품표와 첫 쪽만 만든다
 * - 고르는 것은 하나다: 종이, 재는 기준(마감 · 재단), 앞 판과 견줘 고른 부품만인지(recut.ts). 기준이 늘 정해져 있는 것(완성된 가구의 치수 도면, 재단 크기로 앉힌 원판 배치)은 첫 쪽에 무엇으로 쟀는지 적는다
 * - 차례는 늘 같고 저마다 새 쪽에서 시작한다. 첫 쪽에 무엇이 몇 쪽부터인지, 쪽마다 문서 이름 · 날짜 · 이름 · 몇째 쪽인지를 머리에 적는다. 쪽을 인쇄하기 전에 스스로 나누므로(packlay.ts) 수가 맞는다
 * - 넣을 것이 없는 것(원판에 앉히지 않았다)은 빼고, 뺐다고 탭과 첫 쪽에 적는다
 * - 조금씩 나눠 만들고 멈출 수 있다. 그사이 목록 · 고른 부품 · 테이프 · 보이는 것 · 언어가 바뀌었으면 서로 다른 때의 쪽이 섞이므로 인쇄하지 않는다
 * - 이름표는 용지가 달라 넣지 않는다
 * - 592차: 모형에 가구가 여럿이면(furnview.ts) 치수 도면 · 조립 그림 · 부품표를 가구마다 묶어 넣는다. 모두 함께 그린 치수 도면과 어느 것이 몇 번 가구인지의 그림을 앞에, 어느 가구에도 들지 않은 부품의 표를 뒤에 둔다.
 *   똑같은 가구는 한 번만 넣고 몇 벌인지 적는다. 온 모형의 부품표와 가공 도면, 원판 배치, 각재 자르기, 가공 합계는 나누지 않는다: 자르고 파는 일은 함께 한다
 * - 596차: 철물 목록(goodsview.ts)도 넣는다. 온 모형의 것 한 벌에 가구마다의 수를 적고, 가구마다의 쪽에도 그 가구의 것을 넣는다. 모양이 같은 가구라도 철물의 정의가 다르면 따로 넣는다
 * - 598차: 재료비(costview.ts)도 고르면 끝에 넣는다. 처음에는 고르지 않은 채다
 * - 608차: 만들기 전 점검(checkview.ts)과 조립 설명서(stepview.ts)도 고르면 넣는다. 점검은 자르기 전에 보는 것이라 맨 앞에, 조립 설명서는 조립 그림 다음에(가구마다 나누면 그 가구의 쪽에). 처음에는 고르지 않은 채다
 * - 609차: 설치도(installview.ts)도 고르면 넣는다. 다 만든 다음의 일이라 재료비 앞의 끝에. 온 모형의 것이라 가구마다 나누지 않는다. 처음에는 고르지 않은 채다
 * - 626차: 가구마다 확인(surveyview.ts)도 고르면 맨 앞에 넣는다
 * - 625차: 서랍과 레일(railview.ts)도 같다
 * - 623차: 문의 경첩과 쇼바(hingeview.ts)도 고르면 점검 다음에 넣는다. 처음에는 고르지 않은 채다
 * - 633차: 가구 속의 조명(lightview.ts)과 위에서 놓는 인덕션과 개수대(dropview.ts)도 고르면 넣는다
 * - 593차: 넣을 것과 재는 기준, 가구마다 나눠 넣을지는 파일마다 기억한다(keep.ts). 종이는 어디서나 쓴다(paperstore.ts). 넣을 가구 번호는 기억하지 않는다: 다음에 열었을 때 그 가구만 나오면 빠진 것을 모른다
 */
import type { ApartView } from './apartview';
import { pace } from './apartmesh';
import type { BarView } from './barview';
import type { CheckView } from './checkview';
import type { SkpDoc } from './doc';
import { h } from './dom';
import { type DrawView, readRows } from './drawview';
import type { EdgeView } from './edgeview';
import { printPages } from './exporter';
import { visibleParts } from './exportparts';
import { fileText as F, joinMixed, type Mixed, nameText } from './filetext';
import { fmtCount, fmtNum } from './format';
import { type FurnView, type Kind, kindName, type Unit } from './furnview';
import { mixNodes, mixText, uiText } from './i18n';
import type { CostView } from './costview';
import type { GoodsView } from './goodsview';
import type { KeptPack } from './keep';
import type { HingeView } from './hingeview';
import type { DropView } from './dropview';
import type { HangView } from './hangview';
import type { LightView } from './lightview';
import type { NicheView } from './nicheview';
import type { RailView } from './railview';
import type { SurveyView } from './surveyview';
import type { InstallView } from './installview';
import type { NestView } from './nestview';
import { folder } from './packlay';
import { groupSection, hint } from './panel';
import { loadPaper, savePaper } from './paperstore';
import { noOf } from './partno';
import { names, rimTexts, rowNotes } from './platetext';
import { MARGIN, PAPERS } from './printscale';
import type { PlateList, PlateRow } from './protocol';
import type { RecutView } from './recut';
import type { SizeView } from './sizeview';
import type { StepView } from './stepview';
import { plainUnit, type UnitsDisplay } from './units';
import type { WorksView } from './worksview';

/** 탭이 넘기는 몫. sizes · apart: 누를 때 받는 묶음(받지 못했으면 알리고 null) */
export interface PackHost {
  sizes(): Promise<SizeView | null>;
  apart(): Promise<ApartView | null>;
  goods(): Promise<GoodsView | null>;
  cost(): Promise<CostView | null>;
  /** 608차 */
  checks(): Promise<CheckView | null>;
  steps(): Promise<StepView | null>;
  /** 609차 */
  installs(): Promise<InstallView | null>;
  /** 623차 */
  hinges(): Promise<HingeView | null>;
  /** 625차 */
  rails(): Promise<RailView | null>;
  /** 630차 */
  niches(): Promise<NicheView | null>;
  /** 631차 */
  hangs(): Promise<HangView | null>;
  /** 633차 */
  lights(): Promise<LightView | null>;
  drops(): Promise<DropView | null>;
  survey(): Promise<SurveyView | null>;
  draws: DrawView;
  nest: NestView;
  bars: BarView;
  works: WorksView;
  /** 594차: 부품 번호를 적은 종이를 인쇄했다 */
  out?(): void;
}
const NAMES = { survey: '가구마다 확인', check: '만들기 전 점검', hinge: '문의 경첩과 쇼바', rail: '서랍과 레일', niche: '가전이 들어갈 자리', hang: '벽에 다는 장의 고정', drop: '위에서 놓는 인덕션과 개수대', light: '가구 속의 조명', size: '치수 도면', apart: '조립 그림', steps: '조립 설명서', parts: '부품표', goods: '철물 목록', draw: '가공 도면', nest: '원판 배치', bars: '각재 자르기', sums: '가공 합계', puts: '설치도', cost: '재료비' } as const;
type Key = keyof typeof NAMES;
const KEYS = Object.keys(NAMES) as Key[];
/** 고른 때만 넣는 것. 598차: 재료비는 작업장에 주는 종이에 값이 나가면 안 될 수 있다. 608차: 점검과 조립 설명서(609차: 설치도도)는 쪽이 많아, 전에 고른 묶음의 종이가 말없이 늘지 않게 */
const LATER: readonly Key[] = ['survey', 'check', 'hinge', 'rail', 'niche', 'hang', 'drop', 'light', 'steps', 'puts', 'cost'];
const FIRST = KEYS.filter((k) => !LATER.includes(k));
/** 넣지 못하는 까닭과, 넣으려면 할 일 */
const WHYS: Partial<Record<Key, readonly [why: string, how: string]>> = {
  survey: ['가구마다의 답을 모으지 못함', ''],
  check: ['점검의 칸에 읽지 못한 값이 있음', '「만들기 전 점검」에서 칸을 고치면 넣습니다.'],
  hinge: ['여닫거나 접는 문이 없음', ''],
  rail: ['서랍이 없음', ''],
  niche: ['넣을 가전을 정하지 않음', '「가전이 들어갈 자리」에서 칸을 고르면 넣습니다.'],
  hang: ['고정에 쓸 값을 넣지 않음', '「벽에 다는 장의 고정」에서 고정하는 법과 무게를 넣으면 넣습니다.'],
  drop: ['놓을 기구를 정하지 않음', '「위에서 놓는 인덕션과 개수대」에서 놓을 자리를 넣으면 넣습니다.'],
  light: ['단 조명이 없음', '「가구 속의 조명」에서 조명을 달면 넣습니다.'],
  steps: ['보이는 부품이 없음', ''],
  size: ['보이는 부품이 없음', ''],
  apart: ['3D 보기를 찍지 못함', ''],
  parts: ['고른 부품이 없음', ''],
  goods: ['셀 철물이 없음', '「철물 목록」에서 세는 것을 켜면 넣습니다.'],
  draw: ['가공이 있는 부품이 없음', ''],
  nest: ['원판에 앉히지 않음', '「원판에 앉히기」에서 배치하면 넣습니다.'],
  bars: ['각재를 자르는 셈을 하지 않음', '「각재 자르기」에서 셈하면 넣습니다.'],
  sums: ['고른 부품이 없음', ''],
  puts: ['놓을 가구가 없음', ''],
  cost: ['넣은 값이 없음', '「재료비 셈」에서 값을 넣으면 넣습니다.'],
};
/** 넣지 못한 것과 그 까닭 */
const left = (key: Key): Mixed => joinMixed([[NAMES[key]], [WHYS[key]![0]]]);

/** 묶음에 넣을 것 하나: 이름과 재는 기준, 새 쪽에서 시작하는 것들. whole: 고른 부품만이 아니라 가구 전체인 것 */
interface Part {
  name: Mixed;
  basis: string;
  docs: { el: HTMLElement; whole?: boolean }[];
}
const LOOSE = '어느 가구에도 들지 않은 부품';

/** 부품표: 줄마다 번호 · 이름 · 크기 · 개수, 있으면 재질과 엣지, 비고. name(592차): 온 모형이 아니라 그것의 몫이다. each: 여러 벌 가운데 하나의 개수다 */
export function partsPage(o: { list: Pick<PlateList, 'rows'>; units: UnitsDisplay; edges: Pick<EdgeView, 'cut' | 'cutting' | 'chosen'>; count: (row: number) => number; name?: Mixed; each?: boolean }): HTMLElement {
  const { list, edges } = o;
  const { per, name: unit } = plainUnit(o.units);
  // 가공 도면과 같은 자리까지
  const n = (mm: number): string => fmtNum(mm / per, 2 + Math.ceil(Math.log10(per)));
  const area = (s: readonly number[]): string => `${s.map(n).join(' × ')} ${unit}`;
  const taped = (r: PlateRow): Mixed => joinMixed(rimTexts({ mats: r.mats, rims: (r.rims ?? []).filter((x) => edges.chosen.has(x.mat)) }, edges.chosen, n, unit));
  const rows = list.rows.flatMap((r, row) => {
    const count = o.count(row);
    if (!count) return [];
    const cut = edges.cut(row);
    const lost = cut && 'why' in cut ? cut.why : null;
    return [{ row, r, count, cut: !edges.cutting ? '' : cut && !('why' in cut) ? area([...cut.size, r.size[2]]) : lost === null ? area(r.size) : '', edge: taped(r), notes: rowNotes(r, lost) }];
  });
  const [clad, edged, noted] = [rows.some((x) => x.r.mats.length), rows.some((x) => x.edge.length), rows.some((x) => x.notes.length)];
  const heads = ['번호', '이름', ...(edges.cutting ? ['마감 크기', '재단 크기'] : ['크기']), '개수', ...(clad ? ['재질'] : []), ...(edged ? ['엣지'] : []), ...(noted ? ['비고'] : [])];
  const td = (cls: string, ...x: (string | Node)[]): HTMLElement => h('td', cls ? { class: cls } : {}, ...x);
  return h(
    'div',
    { class: 'print-list print-table' },
    h('h1', {}, ...(o.name ? mixNodes(o.name) : [uiText('부품표')])),
    o.each ? h('p', {}, uiText('개수는 가구 하나에 드는 것입니다.')) : null,
    h(
      'table',
      {},
      h('thead', {}, h('tr', {}, ...heads.map((x) => h('th', {}, uiText(x))))),
      h('tbody', {}, ...rows.map(({ row, r, count, cut, edge, notes }) => h(
        'tr',
        {},
        td('', String(noOf(list.rows, row))),
        td('is-name', ...mixNodes(names(r))),
        td('is-size', area(r.size)),
        edges.cutting ? td('is-size', cut) : null,
        td('', ...mixNodes([count < r.count && !o.name ? `${fmtCount(count)}개(모두 ${fmtCount(r.count)}개 가운데)` : `${fmtCount(count)}개`])),
        clad ? td('is-name', ...mixNodes(joinMixed(r.mats.map((x) => [nameText(x)]), ', '))) : null,
        edged ? td('is-name', ...mixNodes(edge)) : null,
        noted ? td('is-name', notes.join(' · ')) : null,
      ))),
    ),
  );
}

export class PackView {
  private list: PlateList | null = null;
  private on = new Set<Key>(FIRST);
  private paper: string;
  /** 재는 기준. 처음에는 재단 크기: 한 묶음에 든 원판 배치와 가공 합계가 재단 크기다 */
  private sawn = true;
  private worked = false;
  /** 592차: 가구마다 나눠 넣는다. asked: 넣을 가구 번호의 글(비우면 모두) */
  private split = true;
  private asked = '';
  /** 만드는 일을 멈추는 표 */
  private turn = 0;
  private busy = false;
  /** 가구를 처음 나누는 것을 기다리는 중 */
  private waiting = false;
  private said: Mixed[] = [];
  private failed = '';
  private told = '';
  private body: HTMLElement | null = null;

  constructor(
    private readonly host: PackHost,
    private readonly d: SkpDoc,
    private readonly edges: EdgeView,
    private readonly recut: Pick<RecutView, 'picks' | 'notice'>,
    private readonly furn: FurnView,
    /** 이미 받은 철물 목록 */
    private readonly goods: () => GoodsView | null = () => null,
    /** 598차: 이미 받은 재료비 셈 */
    private readonly cost: () => CostView | null = () => null,
    /** 608차: 이미 받은 점검 */
    private readonly checks: () => CheckView | null = () => null,
    /** 609차: 이미 받은 설치도 */
    private readonly installs: () => InstallView | null = () => null,
    private readonly hinges: () => HingeView | null = () => null,
    private readonly rails: () => RailView | null = () => null,
    private readonly survey: () => SurveyView | null = () => null,
    private readonly niches: () => NicheView | null = () => null,
    private readonly hangs: () => HangView | null = () => null,
    /** 630차: 넣을 가전을 기억하는 곳(고친 가구에서는 처음 모형의 것) */
    private readonly memo: FurnView = furn,
  ) {
    this.paper = loadPaper(d.units);
    this.apply(furn.kept?.pack ?? null);
  }

  set(list: PlateList | null): void {
    this.stop();
    this.list = list;
    this.said = [];
    this.failed = '';
    this.asked = '';
  }
  /** 593차: 이 파일에 기억한 대로(null이면 처음대로) */
  apply(p: KeptPack | null): void {
    this.on = new Set(KEYS.filter((k) => (k === 'cost' ? !!p?.cost : LATER.includes(k) ? !!p?.more?.includes(k) : !p?.off.includes(k))));
    [this.worked, this.sawn, this.split] = [!!p?.worked, !p?.finish, !p?.whole];
  }
  /** 처음 값과 다르게 고른 것 */
  private keep(): void {
    const more = LATER.filter((k) => k !== 'cost' && this.on.has(k));
    const p: KeptPack = { off: FIRST.filter((k) => !this.on.has(k)), ...(this.on.has('cost') ? { cost: true } : {}), ...(more.length ? { more } : {}), ...(this.worked ? { worked: true } : {}), ...(this.sawn ? {} : { finish: true }), ...(this.split ? {} : { whole: true }) };
    this.furn.remember(() => ({ pack: p.off.length || Object.keys(p).length > 1 ? p : undefined }));
  }
  /** 592차: 가구를 나눈 것이 달라졌다 */
  regroup(): void {
    if (this.busy && !this.waiting) {
      this.stop();
      this.failed = '만드는 동안 바뀐 것이 있어 인쇄하지 않았습니다. 다시 누르세요.';
    }
    this.tell();
  }
  /** 가구마다 넣을 가구들. 나누지 않으면 빈 목록, 번호를 읽을 수 없거나 그런 가구가 없으면 null */
  private chosen(): readonly Unit[] | null {
    const { units } = this.furn;
    if (!this.split || !units.length || !['size', 'apart', 'steps', 'parts', 'goods'].some((k) => this.on.has(k as Key))) return [];
    const rows = readRows(this.asked, units.at(-1)!.no);
    const own = rows && new Set(rows);
    const l = own && (this.asked.trim() ? units.filter((u) => own.has(u.no - 1)) : units);
    return l?.length ? l : null;
  }
  /** 만들던 것을 멈춘다(접기, 다시 찾기, 다른 문서) */
  stop(): void {
    this.turn++;
    this.busy = this.waiting = false;
  }

  /** 만들 개수: 고른 부품만 쓰는 중이면 고른 것만 */
  private count(row: number): number {
    const picks = this.recut.picks();
    return picks ? (picks.get(row)?.length ?? 0) : this.list!.rows[row]!.count;
  }
  /** 이 목록에서 고를 수 있는 것: 원판 배치와 각재 자르기는 만들 판과 각재가 있을 때만 */
  private keys(): Key[] {
    const has = (bar: boolean): boolean => this.list!.rows.some((r, i) => !!r.bar === bar && this.count(i) > 0);
    return KEYS.filter((k) => (k === 'nest' ? has(false) : k === 'bars' ? has(true) : true));
  }
  /** 만들기 전에 이미 아는, 넣을 것이 없는 것 */
  private empty(key: Key): boolean {
    const { nest, bars, draws } = this.host;
    return key === 'check' ? !!this.checks()?.unread : key === 'hinge' ? !!this.hinges()?.empty : key === 'rail' ? !!this.rails()?.empty : key === 'niche' ? !this.memo.kept?.niches?.length : key === 'hang' ? !this.memo.kept?.hang : key === 'drop' ? !this.memo.kept?.drop?.seats.length : key === 'light' ? !this.memo.kept?.light?.lamps.length : key === 'puts' ? !!this.installs()?.empty : key === 'goods' ? !!this.goods()?.empty : key === 'cost' ? this.on.has('cost') && !!this.cost()?.empty : key === 'nest' ? !nest.now() : key === 'bars' ? !bars.now() : key === 'draw' ? !draws.chosen(this.worked).rows.length : (key === 'parts' || key === 'sums') && !this.list!.rows.some((_, i) => this.count(i));
  }
  /** 넣을 것들과 적어도 몇 쪽인지(첫 쪽까지) */
  private least(): number {
    const own = this.keys().filter((k) => this.on.has(k) && !this.empty(k));
    // 가구마다의 것은 모두 똑같은 가구일 수 있어 한 벌만 센다
    const more = this.chosen()?.length ? own.filter((k) => k === 'size' || k === 'apart' || k === 'parts').length : 0;
    return own.length && 1 + more + own.reduce((n, k) => n + (k === 'draw' ? this.host.draws.chosen(this.worked).rows.length : 1), 0);
  }
  /** 이것이 달라지면 만들던 쪽과 맞지 않는다 */
  private sign(): readonly unknown[] {
    const { list, edges, recut, host } = this;
    return [list, this.furn.units, JSON.stringify(this.furn.kept?.sides), this.goods()?.kinds.map((k) => k.key).join(), this.on.has('cost') ? this.cost()?.sign() : '', recut.picks(), edges.seen(list!), edges.rows(list!.rows), edges.chosen, host.nest.now(), host.nest.sawSign(), host.bars.now(), document.documentElement.lang, JSON.stringify(visibleParts(this.d)), this.bookSign()];
  }

  /** 608차: 점검에 넣은 값과 여는 법, 고친 조립 차례. 609차: 설치도에서 고른 것 */
  private bookSign(): string {
    return `${this.on.has('check') ? (this.checks()?.sign ?? '') : ''} ${this.on.has('steps') ? JSON.stringify([this.furn.kept?.steps, this.furn.kept?.ways]) : ''} ${this.on.has('puts') ? (this.installs()?.sign ?? '') : ''} ${this.on.has('hinge') ? (this.hinges()?.sign ?? '') : ''} ${this.on.has('rail') ? (this.rails()?.sign ?? '') : ''} ${this.on.has('niche') ? (this.niches()?.sign ?? '') : ''} ${this.on.has('hang') ? (this.hangs()?.sign ?? '') : ''} ${this.on.has('survey') ? (this.survey()?.sign ?? '') : ''} ${(['light', 'drop'] as const).map((k) => (this.on.has(k) || (k === 'light' && this.on.has('steps')) ? JSON.stringify(this.memo.kept?.[k]) : '')).join(' ')}`;
  }

  // ───────────────────────── 만들기 ─────────────────────────

  /** 저마다의 묶음에서 쪽이 될 것을 받는다. 넣을 것이 없으면 빈 목록, 받지 못했거나 멈췄으면 null */
  private async docs(key: Exclude<Key, 'apart'>, alive: () => boolean, step: () => void): Promise<HTMLElement[] | null> {
    const { host, paper } = this;
    const list = this.edges.seen(this.list!);
    if (key === 'size') {
      const view = await host.sizes();
      const page = view && alive() ? await view.pack(paper, alive) : null;
      return view && (page ? [page] : []);
    }
    if (key === 'check') {
      const view = await host.checks();
      const page = view && alive() && !view.unread ? await view.pack(paper, alive) : null;
      return view && (page ? [page] : []);
    }
    if (key === 'survey') {
      const view = await host.survey();
      const page = view && alive() ? await view.pack(alive) : null;
      return view && (page ? [page] : []);
    }
    if (key === 'hinge') {
      const view = await host.hinges();
      const page = view && alive() ? await view.pack(alive) : null;
      return view && (page ? [page] : []);
    }
    if (key === 'rail') {
      const view = await host.rails();
      const page = view && alive() ? await view.pack(alive) : null;
      return view && (page ? [page] : []);
    }
    if (key === 'hang') {
      const view = await host.hangs();
      const page = view && alive() ? await view.pack(alive) : null;
      return view && (page ? [page] : []);
    }
    if (key === 'light' || key === 'drop') {
      const view = key === 'light' ? await host.lights() : await host.drops();
      const page = view && alive() ? await view.pack(alive) : null;
      return view && (page ? [page] : []);
    }
    if (key === 'niche') {
      const view = await host.niches();
      const page = view && alive() ? await view.pack(alive) : null;
      return view && (page ? [page] : []);
    }
    if (key === 'steps') {
      const view = await host.steps();
      return view && (await view.pack(paper, alive));
    }
    if (key === 'puts') {
      const view = await host.installs();
      return view && (await view.pack(paper, alive));
    }
    if (key === 'parts') {
      return [partsPage({ list, units: this.d.units, edges: this.edges, count: (row) => this.count(row) })];
    }
    if (key === 'goods') {
      const page = this.goods()?.pack();
      return page ? [page] : [];
    }
    if (key === 'cost') {
      const page = this.cost()?.pack();
      return page ? [page] : [];
    }
    if (key === 'draw') {
      const { rows } = host.draws.chosen(this.worked);
      const { sawn } = this;
      return (await pace((function* () {
        const out: HTMLElement[] = [];
        for (const x of rows) {
          out.push(h('div', { class: 'print-draws' }, host.draws.page(x, paper, sawn)));
          step();
          yield;
        }
        return out;
      })(), alive)) ?? null;
    }
    const page = key === 'nest' ? await pace(host.nest.pack(), alive) : key === 'bars' ? host.bars.pack() : host.works.pack();
    return page ? [page] : [];
  }
  /** 넣을 것들과 넣지 못한 것들. 받지 못했거나 멈췄으면 null */
  private async parts(alive: () => boolean, drops: (() => void)[], step: () => void, more: (n: number) => void): Promise<{ parts: Part[]; missing: Mixed[] } | null> {
    const { host, paper, furn, edges, d } = this;
    const picks = this.recut.picks();
    const list = edges.seen(this.list!);
    const on = this.keys().filter((k) => this.on.has(k));
    const parts: Part[] = [];
    const missing: Mixed[] = [];
    const basis: Record<Key, string> = { survey: '마감 크기', check: '마감 크기', hinge: '마감 크기', rail: '마감 크기', niche: '마감 크기', hang: '마감 크기', drop: '마감 크기', light: '마감 크기', size: '마감 크기', apart: '마감 크기', steps: '마감 크기', parts: '마감 크기와 재단 크기', goods: '', draw: this.sawn ? '재단 크기' : '마감 크기', nest: '재단 크기', bars: '', sums: '재단 크기', puts: '마감 크기', cost: '' };
    const put = (key: Key, docs: readonly HTMLElement[], name: Mixed = [NAMES[key]]): void => void (docs.length ? parts.push({ name, basis: basis[key], docs: docs.map((el) => ({ el, whole: ['survey', 'check', 'hinge', 'rail', 'niche', 'hang', 'drop', 'light', 'size', 'apart', 'steps', 'goods', 'puts'].includes(key) })) }) : missing.push(left(key)));
    const view = on.includes('apart') ? await host.apart() : null;
    if (!alive() || (on.includes('apart') && !view)) return null;
    // 592차: 가구마다. 몇째까지 붙이면 번호가, 고른 부품만이면 개수가 가구마다 달라 묶지 않는다
    const units = this.chosen() ?? [];
    const goods = on.includes('goods') ? this.goods() : null;
    const got = units.length ? await pace(furn.kinds(units, new Map(visibleParts(d)), !!picks || !!view?.nth, goods ? (u) => goods.mark(u) : undefined), alive) : { kinds: [], gone: [] };
    if (!got) return null;
    const { kinds, gone } = got;
    const each = (['size', 'apart', 'steps', 'parts', 'goods'] as const).filter((k) => on.includes(k)).length;
    more(each * Math.max(0, kinds.length - 1));
    const shots = view && (await view.packs(paper, units.length ? [{ all: furn.units }, ...kinds.map((kind) => ({ kind }))] : [{}], alive));
    shots?.forEach((x) => drops.push(x.drop));
    if (!alive()) return null;
    const own = async (kind: Kind): Promise<Part | null> => {
      const docs: Part['docs'] = [];
      if (on.includes('size')) {
        const sizes = await host.sizes();
        const page = sizes && alive() ? await sizes.pack(paper, alive, kind) : null;
        if (page) docs.push({ el: page, whole: true });
        if (!alive()) return null;
      }
      const shot = shots?.[1 + kinds.indexOf(kind)];
      if (shot) docs.push({ el: shot.sheet, whole: true });
      if (on.includes('steps')) {
        const steps = await host.steps();
        const pages = steps && alive() ? await steps.pack(paper, alive, kind) : null;
        if (!pages) return null;
        for (const el of pages) docs.push({ el, whole: true });
      }
      const count = furn.count(kind[0].own, picks);
      if (on.includes('parts') && count.size) {
        const el = partsPage({ list, units: d.units, edges, count: (row) => count.get(row) ?? 0, name: joinMixed([kindName(kind), ['부품표']]), each: kind.length > 1 });
        // 번호 · 이름 · 크기 · 개수뿐이면 조립 그림의 표와 같은 것이라 쪽을 더하지 않는다
        if (!shot || picks || el.querySelectorAll('th').length > 4) docs.push({ el });
      }
      const iron = goods?.pack({ unit: kind[0], name: joinMixed([kindName(kind), ['철물 목록']]), each: kind.length > 1 });
      // 부품표가 있으면 그 아래에: 가구 하나의 것이 한 장에 모인다. 고른 부품만 쓰는 중이면 부품표와 달리 가구 전체의 것이라 따로
      const above = docs.at(-1);
      if (iron && above && !above.whole && !picks) above.el.append(h('h4', {}, uiText('철물 목록')), ...iron.querySelectorAll(':scope > table, :scope > .draw-how'));
      else if (iron) docs.push({ el: iron, whole: true });
      step();
      return { name: kindName(kind), basis: basis[on.includes('parts') ? 'parts' : on.some((k) => k === 'size' || k === 'apart' || k === 'steps') ? 'size' : 'goods'], docs };
    };
    /** 가구마다의 것과 어느 가구에도 들지 않은 부품 */
    const apiece = async (): Promise<boolean> => {
      for (const kind of kinds) {
        const x = await own(kind);
        if (!x) return false;
        if (x.docs.length) parts.push(x);
      }
      const rest = furn.count(furn.rest, picks);
      if (on.includes('parts') && rest.size) put('parts', [partsPage({ list, units: d.units, edges, count: (row) => rest.get(row) ?? 0, name: [LOOSE] })], [LOOSE]);
      return true;
    };
    // 608차: 가구마다 나누면 조립 설명서는 그 가구의 쪽에만 있다
    const first = on.filter((k) => k === 'survey' || k === 'check' || k === 'hinge' || k === 'rail' || k === 'niche' || k === 'hang' || k === 'drop' || k === 'light' || k === 'size' || k === 'apart' || (k === 'steps' && !units.length));
    for (const key of [...first, null, ...on.filter((k) => !first.includes(k) && k !== 'steps')]) {
      if (!key) {
        if (units.length && !(await apiece())) return null;
        continue;
      }
      const docs = this.empty(key) ? [] : key === 'apart' ? (shots ? [shots[0]!.sheet] : []) : await this.docs(key, alive, step);
      if (!alive() || !docs) return null;
      put(key, docs, key === 'apart' && units.length ? ['가구 배치'] : undefined);
    }
    for (const u of gone) missing.push(joinMixed([kindName([u]), ['모두 숨겨져 있음']]));
    return { parts, missing };
  }

  /** 만들기 시작한다 */
  start(): void {
    if (this.list && !this.busy) void this.make();
  }
  private async make(): Promise<void> {
    const turn = ++this.turn;
    const alive = (): boolean => turn === this.turn;
    const { d, paper } = this;
    const [w, tall] = PAPERS[paper]!;
    this.busy = true;
    this.said = [];
    this.failed = '';
    const sign = [...this.sign()];
    let most = this.least();
    let done = 0;
    const step = (): void => {
      const bar = this.body?.querySelector('progress');
      if (bar && alive()) bar.value = Math.min(1, ++done / (2 * most));
    };
    this.tell();
    this.waiting = true;
    await this.furn.ready();
    const counted = !alive() || !this.on.has('goods') || !!(await (await this.host.goods())?.ready());
    if (alive() && this.on.has('cost')) await (await this.host.cost())?.ready();
    // 608차: 점검과 조립 설명서도 철물을 센다. 만드는 동안 처음 세면 넣을 것이 달라진 것으로 보인다
    if (alive() && (this.on.has('survey') || this.on.has('check') || this.on.has('hinge') || this.on.has('rail') || this.on.has('niche') || this.on.has('hang') || this.on.has('drop') || this.on.has('light') || this.on.has('steps'))) await (await this.host.goods())?.ready();
    if (alive() && this.on.has('check')) await this.host.checks();
    if (alive() && this.on.has('puts')) await this.host.installs();
    if (alive() && this.on.has('hinge')) await (await this.host.hinges())?.ready();
    if (alive() && this.on.has('survey')) await (await this.host.survey())?.ready();
    if (alive() && this.on.has('rail')) await (await this.host.rails())?.ready();
    if (alive() && this.on.has('niche') && this.memo.kept?.niches?.length) await (await this.host.niches())?.ready();
    if (alive() && this.on.has('hang') && this.memo.kept?.hang) await (await this.host.hangs())?.ready();
    if (alive() && this.on.has('drop') && this.memo.kept?.drop?.seats.length) await (await this.host.drops())?.ready();
    if (alive() && (this.on.has('light') || this.on.has('steps')) && this.memo.kept?.light?.lamps.length) await (await this.host.lights())?.ready();
    this.waiting = false;
    if (!alive()) return;
    if (!counted) {
      this.stop();
      this.failed = '철물을 세지 못했습니다.';
      return this.tell();
    }
    if (!this.chosen()) {
      this.stop();
      return this.tell();
    }
    // 가구를 이제 막 나눴거나 철물을 이제 막 셌을 수 있다. 값도 그때 처음 읽는다
    const met = this.sign();
    for (const i of [1, 2, 3, sign.length - 1]) sign[i] = met[i];
    most = this.least();
    const drops: (() => void)[] = [];
    const drop = (): void => drops.splice(0).forEach((f) => f());
    // 화면 밖에서 종이의 폭으로 놓고 잰다
    let fold: ReturnType<typeof folder> | null = null;
    let printed = false;
    try {
      const got = await this.parts(alive, drops, step, (n) => void (most += n));
      if (!alive()) return;
      if (!got) return this.stop();
      const { parts, missing } = got;
      const { cut: folded } = (fold = folder(paper));
      const date = new Date().toLocaleDateString(document.documentElement.lang || undefined);
      const head = (name: Mixed): HTMLElement => h('p', { class: 'pack-top' }, h('span', {}, ...mixNodes([F(d.name)]), ` · ${date}`), h('b', {}, ...(name.length ? [...mixNodes(name), ' · '] : []), h('span', { class: 'pack-no' }, '000 / 000')));
      const page = (name: Mixed, x: HTMLElement): HTMLElement => h('section', { class: 'pack-page' }, head(name), x);
      const pages: (Omit<Part, 'docs'> & { pages: HTMLElement[] })[] = [];
      const cut = (name: Mixed, doc: HTMLElement): HTMLElement[] => {
        // 종이의 크기와 문서 이름은 묶음의 것을 쓴다
        doc.querySelectorAll('style, .draw-doc').forEach((x) => x.remove());
        return folded(doc, head(name)).map((x) => page(name, x));
      };
      const whole = this.recut.picks() ? [this.whole()] : [];
      const steps = function* (): Generator<void, true> {
        for (const { docs, ...x } of parts) {
          const own: HTMLElement[] = [];
          for (const doc of docs) {
            if (doc.whole) doc.el.prepend(...whole.map((x) => x.cloneNode(true)));
            for (const p of cut(x.name, doc.el)) own.push(p);
            step();
            yield;
          }
          pages.push({ ...x, pages: own });
        }
        return true;
      };
      if (!(await pace(steps(), alive))) return;
      // 첫 쪽이 한 쪽을 넘으면 그만큼 뒤로 민다
      let first = cut([], this.cover(pages, missing, 1));
      if (first.length > 1) first = cut([], this.cover(pages, missing, first.length));
      const all = [...first, ...pages.flatMap((x) => x.pages)];
      all.forEach((x, i) => (x.querySelector('.pack-no')!.textContent = `${i + 1} / ${all.length}`));
      if (this.sign().some((x, i) => x !== sign[i])) {
        this.stop();
        this.failed = '만드는 동안 바뀐 것이 있어 인쇄하지 않았습니다. 다시 누르세요.';
        return;
      }
      const sheet = h('div', { class: 'print-sheet print-pack', 'aria-hidden': 'true', 'data-i18n-skip': '', translate: 'no' }, h('style', {}, `@page{size:${w}mm ${tall}mm;margin:${MARGIN}mm}`), ...all);
      this.stop();
      this.said = [[`모두 ${fmtCount(all.length)}쪽`], ...missing];
      printed = true;
      // 593차: 가구 번호를 적은 종이를 뽑았다
      if (this.chosen()?.length) this.furn.pin();
      printPages(sheet, sheet.querySelector('img') ?? undefined, drop);
      this.host.out?.();
    } catch (e) {
      console.error(e);
      if (!alive()) return;
      this.stop();
      this.failed = '작업 묶음을 만들지 못했습니다.';
    } finally {
      fold?.drop();
      if (!printed) drop();
      if (!this.busy) this.tell();
    }
  }
  /** 고른 부품만 쓰는 중에도 가구 전체인 쪽에 */
  private whole(): HTMLElement {
    return h('p', { class: 'draw-basis' }, uiText('고른 부품만이 아니라 가구 전체입니다.'));
  }
  /** 첫 쪽: 무엇이 몇 쪽부터인지, 무엇으로 쟀는지, 넣지 않은 것 */
  private cover(parts: readonly (Omit<Part, 'docs'> & { pages: readonly HTMLElement[] })[], missing: readonly Mixed[], own: number): HTMLElement {
    const { edges } = this;
    const picks = this.recut.picks();
    const chosen = picks && [...picks.values()].reduce((s, l) => s + l.length, 0);
    const count = (bar: boolean): [kinds: number, all: number] => { const l = this.list!.rows.filter((r) => !!r.bar === bar); return [l.length, l.reduce((s, r) => s + r.count, 0)]; };
    const [[flat, flats], [bar, bars]] = [count(false), count(true)];
    let from = own + 1;
    return h(
      'div',
      { class: 'print-list print-cover' },
      h('h1', {}, uiText('작업 묶음')),
      h('p', { class: 'draw-size' }, ...mixNodes([F(this.d.name)])),
      h('p', {}, ...mixNodes(joinMixed([...(flat ? [[`판 부품 ${fmtCount(flat)}종, 모두 ${fmtCount(flats)}개`]] : []), ...(bar ? [[`각재 ${fmtCount(bar)}종, 모두 ${fmtCount(bars)}개`]] : [])]))),
      chosen ? h('p', {}, ...mixNodes([`앞 판과 견줘 고른 부품 ${fmtCount(chosen)}개만 씁니다. 번호는 「부품」 목록의 번호 그대로입니다.`])) : null,
      h(
        'table',
        {},
        h('thead', {}, h('tr', {}, ...['들어 있는 것', '쪽', ...(edges.cutting ? ['재는 기준'] : [])].map((x) => h('th', {}, uiText(x))))),
        h('tbody', {}, ...parts.map(({ name, basis, pages }) => {
          const at = from;
          from += pages.length;
          return h('tr', {}, h('td', {}, ...mixNodes(name)), h('td', {}, pages.length > 1 ? `${at}~${from - 1}` : String(at)), edges.cutting ? h('td', {}, uiText(basis)) : null);
        })),
      ),
      ...(missing.length ? [h('p', {}, uiText('넣지 않은 것')), h('ul', {}, ...missing.map((m) => h('li', {}, ...mixNodes(m))))] : []),
      h('p', { class: 'draw-how' }, uiText('번호는 부품 목록·DXF·이름표·가공 도면과 같습니다.')),
      h('p', { class: 'draw-how' }, uiText('도면에서 재지 말고 적힌 값을 쓰세요.')),
    );
  }

  // ───────────────────────── 탭 ─────────────────────────

  /** 상태와 단추만 다시 쓴다(칸의 초점은 그대로) */
  private tell(): void {
    const { body, busy } = this;
    if (!body || !this.list) return;
    const least = this.least();
    const error = body.querySelector<HTMLElement>('.nest-error')!;
    const units = this.chosen();
    const failed = this.failed || (busy || this.keys().some((k) => this.on.has(k)) ? (units ? '' : '나눈 가구에 있는 번호를 「1, 3~5」처럼 넣으세요.') : '넣을 것을 하나 이상 고르세요.');
    error.hidden = !failed;
    if (error.textContent !== failed) error.textContent = failed;
    const said: Mixed[] = busy ? [['쪽을 만드는 중…']] : this.said.length ? this.said : least ? [[`적어도 ${fmtCount(least)}쪽`]] : [];
    const told = JSON.stringify(said.map(mixText));
    if (told !== this.told) body.querySelector('.pack-said')!.replaceChildren(...said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
    this.told = told;
    const bar = body.querySelector('progress')!;
    bar.hidden = !busy;
    if (!busy) bar.value = 0;
    for (const x of body.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')) x.disabled = busy;
    const go = body.querySelector<HTMLButtonElement>('.pack-go')!;
    go.textContent = busy ? '취소' : '인쇄';
    go.disabled = !busy && (!least || !units);
    // 592차
    const many = this.furn.units.length;
    body.querySelector<HTMLElement>('.pack-split')!.hidden = !many;
    body.querySelector<HTMLElement>('.pack-units')!.hidden = !this.split;
    const asked = body.querySelector<HTMLInputElement>('[data-pack="units"]')!;
    if (units || busy) ['aria-invalid', 'aria-describedby'].forEach((x) => asked.removeAttribute(x));
    else {
      asked.setAttribute('aria-invalid', 'true');
      asked.setAttribute('aria-describedby', 'pack-error');
    }
    const kinds = body.querySelector('.pack-many')!;
    const sum = `${fmtCount(many)}개`;
    if (kinds.textContent !== sum) kinds.textContent = sum;
    for (const key of this.keys()) {
      const why = body.querySelector<HTMLElement>(`[data-why="${key}"]`);
      if (why) why.hidden = !this.empty(key);
    }
    const count = body.querySelector('.pack-count');
    if (count) count.textContent = `${fmtCount(this.host.draws.chosen(this.worked).rows.length)}쪽 이상`;
  }

  render(host: HTMLElement): void {
    if (!this.list) return;
    /** 고른 것이 바뀌었다: 앞의 말은 거둔다 */
    const set = (f: () => void, kept = false) => (): void => {
      f();
      if (kept) this.keep();
      this.said = [];
      this.failed = '';
      this.tell();
    };
    const check = (key: Key): (HTMLElement | null)[] => {
      const box = h('input', { type: 'checkbox', 'data-pack': key });
      box.checked = this.on.has(key);
      box.addEventListener('change', set(() => (box.checked ? this.on.add(key) : this.on.delete(key)), true));
      const [why, how] = WHYS[key] ?? [];
      return [
        h('label', { class: 'prow opt' }, box, h('span', { class: 'name' }, NAMES[key]), key === 'draw' ? h('span', { class: 'count pack-count' }) : null),
        key === 'draw' ? h('label', { class: 'prow opt pack-sub' }, only, h('span', { class: 'name' }, '가공이 있는 부품만')) : null,
        why && key !== 'size' && key !== 'apart' && key !== 'steps' ? h('p', { class: 'hint pack-why', 'data-why': key, hidden: true }, h('span', {}, why), ...(how ? [' · ', h('span', {}, how)] : [])) : null,
      ];
    };
    const only = h('input', { type: 'checkbox', 'data-pack': 'worked' });
    only.checked = this.worked;
    only.addEventListener('change', set(() => (this.worked = only.checked), true));
    const paper = h('select', { class: 'nest-input', 'data-pack': 'paper' }, ...Object.entries(PAPERS).map(([value, [, , name]]) => h('option', { value }, name)));
    paper.value = this.paper;
    paper.addEventListener('change', set(() => savePaper(this.d.units, (this.paper = paper.value))));
    const size = h('select', { class: 'nest-input', 'data-pack': 'basis' }, h('option', { value: 'cut' }, '재단 크기'), h('option', { value: 'finish' }, '마감 크기'));
    size.value = this.sawn ? 'cut' : 'finish';
    size.addEventListener('change', set(() => (this.sawn = size.value === 'cut'), true));
    const split = h('input', { type: 'checkbox', 'data-pack': 'split' });
    split.checked = this.split;
    split.addEventListener('change', set(() => (this.split = split.checked), true));
    const asked = h('input', { type: 'text', class: 'nest-input', 'data-pack': 'units', autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'done' });
    asked.value = this.asked;
    asked.addEventListener('input', set(() => (this.asked = asked.value)));
    const go = h('button', { class: 'mini-btn pack-go', type: 'button' }, '인쇄');
    go.addEventListener('click', () => {
      if (!this.busy) return this.start();
      this.stop();
      this.tell();
    });
    this.body = h(
      'div',
      { class: 'nest pack' },
      hint('고른 것을 늘 이 차례로 묶어 한 번에 인쇄합니다. 첫 쪽에 무엇이 몇 쪽부터인지, 쪽마다 문서 이름과 날짜, 쪽 번호를 적습니다. 인쇄 창에서 PDF로 저장할 수도 있습니다.'),
      ...this.recut.notice(),
      h('div', { role: 'group', 'aria-label': '넣을 것' }, ...this.keys().flatMap(check)),
      h(
        'div',
        { class: 'pack-split', hidden: true },
        h('label', { class: 'prow opt' }, split, h('span', { class: 'name' }, '가구마다 나눠 넣기'), h('span', { class: 'count pack-many' })),
        h(
          'div',
          { class: 'pack-units' },
          h('div', { class: 'nest-fields' }, h('label', { class: 'nest-field' }, h('span', {}, '넣을 가구 번호(비우면 모두)'), asked)),
          hint('치수 도면, 조립 그림, 조립 설명서, 부품표, 철물 목록을 가구마다 묶어 넣습니다. 똑같은 가구는 한 번만 넣고 몇 벌인지 적습니다. 나눈 것은 「가구 나누기」에서 고칩니다.'),
        ),
      ),
      h(
        'div',
        { class: 'nest-fields' },
        h('label', { class: 'nest-field' }, h('span', {}, '종이'), paper),
        this.edges.cutting ? h('label', { class: 'nest-field' }, h('span', {}, '가공 도면을 재는 기준'), size) : null,
      ),
      h('p', { class: 'nest-error', id: 'pack-error', role: 'alert', hidden: true }),
      h('div', { class: 'pack-said', role: 'status', 'data-i18n-skip': '' }),
      h('progress', { max: 1, value: 0, 'aria-label': '쪽을 만드는 중…', style: 'width:100%', hidden: true }),
      h('div', { class: 'file-acts' }, go),
      hint('치수 도면과 조립 그림은 저마다의 묶음에서 고른 대로 들어갑니다. 조립 그림은 지금 3D 보기에서 보는 방향이고, 떨어뜨려 놓았으면 떨어뜨린 그림입니다.'),
      hint('만들기 전 점검은 그 묶음에 넣은 값과 끈 것 그대로이고, 조립 설명서와 설치도는 거기서 고친 차례 그대로입니다. 펴 두지 않았어도 넣습니다.'),
      ...(this.edges.cutting ? [hint('치수 도면과 조립 그림은 완성된 가구라 마감 크기이고, 원판 배치와 가공 합계는 재단 크기입니다. 부품표에는 둘 다 적습니다.')] : []),
      hint('이름표는 용지가 달라 넣지 않습니다. 「이름표 인쇄」에서 따로 인쇄하세요.'),
      hint('인쇄 창에서는 종이와 배율(100%)을 그대로 두세요. 바꾸면 쪽이 어긋납니다.'),
    );
    host.append(groupSection('작업 묶음 인쇄', this.body));
    this.told = '';
    this.tell();
    // 나눈 답이 나오면 regroup이 다시 쓴다
    void this.furn.ready();
  }
}
