/**
 * 563차: 「판 부품」 탭 — 정보 탭 「판 부품 목록…」을 누를 때 받는 조각. 화면에 보이는 것(또는 고른 것)의 판 부품을 같은 것끼리 묶어 보이고, 표(CSV)와 부품마다의 윤곽을
 * 줄지어 놓은 DXF 한 장으로 저장한다. 셈은 연 파일을 새 해석 워커에서 다시 읽어 한다(3D 파일 저장과 같은 길 — convert/make.ts, 규칙은 convert/plates.ts).
 *
 * - 목록은 찾은 때의 것이다: 그 뒤 숨기거나 켠 것은 「다시 찾기」를 눌러야 바뀐다
 * - 564차: 옆면 구멍(다보·연결 철물 자리)은 어느 변의 어디에 지름·깊이가 얼마인지 줄의 세부와 CSV의 끝 칸에 적는다. 없으면 세부도 CSV도 전과 같다
 * - 566차: 옆면의 네모난 홈과 구멍도 변·자리·길이·폭·깊이를 같은 꼴로 적는다(CSV는 끝 칸 「옆면 홈」)
 * - 570차: 서로 이어진 홈과 구멍(단이 진 홈, 모퉁이를 돌아 이어진 홈 등)은 저마다 옆면에서 잰 크기로 나눠 적고 「이어짐」을 붙인다. 이어진 것이 없으면 글이 전과 같다
 * - 568차: 속이 막힌 빈 데의 벽은 부품으로 세지 않고 「판이 아니어서 넣지 않은 것」에 따로 센다. 그런 판은 바깥 치수의 판 하나이고 세부와 CSV의 비고에 빈 데가 있다고 적는다
 * - 565차: 「원판에 앉히기」는 찾은 부품을 원판에 앉힌 재단 배치를 보인다(nestview.ts). 쓰지 않으면 목록·DXF·CSV가 전과 같다
 * - 571차: 맞닿는 판과 구멍 맞춤(joinview.ts)은 부품 목록 뒤에. 붙은 판도 옆면 구멍도 없으면 전과 같다
 * - 571차: 「이름표 인쇄」(labelview.ts)는 부품마다의 이름표를 용지에 맞춰 인쇄한다
 * - 줄을 누르면 3D 보기에서 그 부품들을 강조한다(카메라와 숨긴 것은 그대로). 564차: 한 그룹 안의 떨어진 판과 그룹에 넣지 않은 판은 노드가 아니라 삼각형 구간으로 강조한다. 3D 보기에서 부품을 고르면 그 줄을 표시한다
 */
import type { IndexRange, Viewer3d } from 'opencad-viewer3d';
import { MeshMaker } from '../convert/make';
import { MeshRefused, type MeshFile } from '../convert/rules';
import { litIds, litRanges, nodeSelection, selectedNode, type Selection, type SkpDoc } from './doc';
import { h } from './dom';
import { downloadBlob } from './exporter';
import { exportScope, scopeEmpty } from './exportparts';
import { fileText as F, isAppName, joinMixed, mix, nameText, type Mixed } from './filetext';
import { fmtCount, fmtNum, formatBytes } from './format';
import { errorParts, mixNodes, mixText, uiText } from './i18n';
import { JoinsView } from './joinview';
import { LabelView } from './labelview';
import { moreBtn } from './more';
import { NestView } from './nestview';
import type { Overlay } from './overlay';
import { groupSection, hint, section } from './panel';
import { nameOf, num, save, table, text } from './partscsv';
import type { MeshScope, PlateBore, PlateList, PlateRow, PlateSlot, PlateWhy } from './protocol';
import { normalizeRanges } from './tree';
import { plainUnit, usesDecimalComma, type UnitsDisplay } from './units';

/** 앱이 넘기는 몫 */
export interface PlatesHost {
  viewer(): Viewer3d | null;
  overlay(): Overlay | null;
  doc(): SkpDoc | null;
  select(sel: Selection | null): void;
  /** 탭을 다시 그린다. open이면 패널을 열어 그 탭으로 */
  show(open?: boolean): void;
  notify(kind: 'info' | 'error', title: Mixed, text: Mixed): void;
  /** 저장을 마쳤다(방문 통계) */
  track(format: 'dxf' | 'csv'): void;
}

const WHYS: Readonly<Record<PlateWhy, string>> = {
  block: '막대나 덩어리',
  curved: '휜 면이 있음',
  sloped: '비스듬해서 두께가 고르지 않음',
  hollow: '깊이 파였거나 꺾인 모양',
  open: '닫힌 입체가 아님',
  void: '막힌 빈 데의 안쪽 벽',
};
const ROWS = 100;

/** 이름들(앞의 셋까지) */
function names(r: PlateRow): Mixed {
  const first = joinMixed(r.names.slice(0, 3).map((n) => [nameText(n)]), ', ');
  return r.names.length > 3 ? mix`${first} 외 ${fmtCount(r.names.length - 3)}개` : first;
}
const app = (s: string): Mixed => [{ file: s, ui: true }];
/** 변의 이름(PlateBore.side 차례) */
const SIDES = ['왼쪽 변', '오른쪽 변', '위쪽 변', '아래쪽 변', '비스듬한 변'] as const;
/** 줄 하나의 세부에 적는 옆면 구멍과 옆면 홈의 갈래 수(저마다) */
const BORES = 6;
/** 적는 글이 같은 것끼리 */
function alike<T extends object>(l: readonly T[], key: (x: T) => unknown[]): T[][] {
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
const put = (m: Mixed): ReturnType<typeof F> => F(mixText(m));
/** 변의 이름. 변이 판의 길이·폭보다 짧으면(꺾인 판) 어느 변인지 길이로 알린다 */
const sideName = ({ size }: Pick<PlateRow, 'size'>, { side, edge }: Pick<PlateBore, 'side' | 'edge'>, n: (mm: number) => string): Mixed | ReturnType<typeof F> =>
  side < 4 && Math.abs(edge - size[side < 2 ? 1 : 0]) < 0.15 ? app(SIDES[side]) : put(mix`${app(SIDES[side])}(길이 ${n(edge)})`);
/** 570차: 다른 홈·구멍과 이어진 것 */
const tied = (x: { joined?: true }, said: Mixed): Mixed => (x.joined ? mix`${put(said)}(이어짐)` : said);
/** 옆면 구멍: 변과 크기, 앞면에서의 거리가 같은 것끼리 한 마디 */
export function boreTexts(r: Pick<PlateRow, 'size'>, bores: readonly PlateBore[], n: (mm: number) => string, unit: string, sep = ', '): Mixed[] {
  return alike(bores, (x) => [x.side, n(x.edge), n(x.d), n(x.depth), n(x.z), !!x.through, !!x.joined]).map((l) => {
    const { side, d, depth, z, through } = l[0]!;
    const name = sideName(r, l[0]!, n);
    const deep = through ? put(mix`${n(depth)}(관통)`) : n(depth);
    const at = l.map((x) => n(x.at)).join(sep);
    return tied(l[0]!, side < 2
      ? mix`${name} 구멍 ${fmtCount(l.length)}개: 지름 ${n(d)}, 깊이 ${deep}, 앞면에서 ${n(z)}, 아래 끝에서 ${at} ${unit}`
      : mix`${name} 구멍 ${fmtCount(l.length)}개: 지름 ${n(d)}, 깊이 ${deep}, 앞면에서 ${n(z)}, 왼쪽 끝에서 ${at} ${unit}`);
  });
}
/** 566차: 옆면의 네모난 홈과 구멍: 변과 크기, 앞면에서의 거리가 같은 것끼리 한 마디. 끝이 트인 것은 그 끝부터의 길이로 */
export function slotTexts(r: Pick<PlateRow, 'size'>, slots: readonly PlateSlot[], n: (mm: number) => string, unit: string, sep = ', '): Mixed[] {
  const say = (l: readonly PlateSlot[]): Mixed => {
    const { side, len, wide, depth, z, open, through, round, tip } = l[0]!;
    const name = sideName(r, l[0]!, n);
    const long = n(len);
    const deep = through ? put(mix`${n(depth)}(관통)`) : n(depth);
    if (open) {
      const from: Mixed =
        open === 3 ? ['끝에서 끝까지']
        : side < 2 ? (open === 1 ? [`아래 끝부터 길이 ${long}`] : [`위 끝부터 길이 ${long}`])
        : open === 1 ? [`왼쪽 끝부터 길이 ${long}`] : [`오른쪽 끝부터 길이 ${long}`];
      // 570차: 바닥이 반원인 것 — 깊이는 가장 깊은 데까지
      if (round === 'floor') return mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
      // 569차: 트이지 않은 끝만 반원인 것 — 길이는 트인 끝에서 둥근 끝까지
      if (round) return mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
      return mix`${name} 홈 ${fmtCount(l.length)}개: ${put(from)}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)} ${unit}`;
    }
    const at = l.map((x) => n(x.at)).join(sep);
    if (round === 'floor')
      return side < 2
        ? mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
        : mix`${name} 바닥이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
    // 570차: 두 끝이 막힌 채 한쪽만 반원인 것 — 길이는 곧은 끝에서 둥근 끝까지
    if (round === 'end') {
      const end = put([side < 2 ? (tip === 1 ? '아래쪽 끝' : '위쪽 끝') : tip === 1 ? '왼쪽 끝' : '오른쪽 끝']);
      return side < 2
        ? mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`
        : mix`${name} 한쪽 끝만 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}, 둥근 쪽은 ${end}`;
    }
    // 567차: 두 끝이 반원인 것(도미노) — 길이는 둥근 끝에서 끝까지
    if (round)
      return side < 2
        ? mix`${name} 끝이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
        : mix`${name} 끝이 둥근 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
    return side < 2
      ? mix`${name} 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 아래 끝에서 홈까지 ${at} ${unit}`
      : mix`${name} 홈 ${fmtCount(l.length)}개: 길이 ${long}, 폭 ${n(wide)}, 깊이 ${deep}, 앞면에서 홈까지 ${n(z)}, 왼쪽 끝에서 홈까지 ${at} ${unit}`;
  };
  return alike(slots, (x) => [x.side, n(x.edge), n(x.len), n(x.wide), n(x.depth), n(x.z), x.open, !!x.through, x.round, x.tip, !!x.joined]).map((l) => tied(l[0]!, say(l)));
}
/** 자리와 크기를 적지 못한 옆면의 구멍·홈. 바깥 옆면에 닿지 않는 것(567차 — 막힌 T홈 등)은 옆면이라고 하지 않는다 */
const sideNote = (r: PlateRow): string =>
  r.hidden ? (r.bores || r.slots ? '그 밖에 판 속에 가려진 홈이 더 있음(윤곽에 없음)' : '판 속에 가려진 홈이 있음(윤곽에 없음)')
  : (r.bores || r.slots ? '그 밖에 옆면에 구멍이나 홈이 더 있음(윤곽에 없음)' : '옆면에 구멍이나 홈이 있음(윤곽에 없음)');
/** 570차: 이어진 것을 나눠 적은 줄에 붙이는 글(없으면 null) */
const tieNote = (r: Pick<PlateRow, 'bores' | 'slots'>): string | null => (r.bores?.some((x) => x.joined) || r.slots?.some((x) => x.joined) ? '이어진 옆면 홈·구멍은 저마다 옆면에서 잰 깊이로 나눠 적음' : null);
/** 줄의 세부 */
export function plateDetails(r: PlateRow, u: UnitsDisplay): Mixed[] {
  const { per, name: unit } = plainUnit(u);
  const n = (mm: number): string => fmtNum(mm / per, 1 + Math.ceil(Math.log10(per)));
  const list = (l: readonly string[]): Mixed => joinMixed(l.map((x) => [nameText(x)]), ', ');
  const bores = boreTexts(r, r.bores ?? [], n, unit);
  const slots = slotTexts(r, r.slots ?? [], n, unit);
  const tie = tieNote(r);
  return [
    [`${r.size.map(n).join(' × ')} ${unit}`],
    ...(r.mats.length ? [mix`재질 ${list(r.mats)}`] : []),
    ...(r.edges.length ? [mix`옆면 재질 ${list(r.edges)}`] : []),
    // 모두 기본 태그(파일에는 늘 Layer0)면 적지 않는다
    ...(r.tags.some((t) => t !== 'Layer0') ? [mix`태그 ${list(r.tags)}`] : []),
    ...(r.holes ? [[`구멍 ${fmtCount(r.holes)}개`]] : []),
    ...(r.depths.length ? [[`홈 깊이 ${r.depths.map(n).join(', ')} ${unit}`]] : []),
    ...bores.slice(0, BORES),
    ...(bores.length > BORES ? [[`옆면 구멍 ${fmtCount(bores.length - BORES)}갈래 더`]] : []),
    ...slots.slice(0, BORES),
    ...(slots.length > BORES ? [[`옆면 홈 ${fmtCount(slots.length - BORES)}갈래 더`]] : []),
    ...(tie ? [[tie]] : []),
    ...(r.twin === undefined ? [] : [[`${r.twin + 1}번과 거울 모양`]]),
    ...(r.side ? [[sideNote(r)]] : []),
    ...(r.slope ? [['옆면이 비스듬함(가장 바깥이 윤곽)']] : []),
    ...(r.tilt ? [['넓은 면에 비스듬히 깎인 데가 있음(윤곽에 없음)']] : []),
    ...(r.cavity ? [['속에 막힌 빈 데가 있음(크기는 바깥, 윤곽에 없음)']] : []),
  ];
}

/** 판 부품 CSV(partscsv.ts와 같은 꼴 — BOM·CRLF·수식 막기·독일어는 `;`). 번호는 DXF의 글과 같다. 564차: 옆면 구멍 칸과 옆면 홈 칸(566차)은 그런 부품이 있을 때만 끝에 더한다 */
export function platesCsv(l: Pick<PlateList, 'rows'>, u: UnitsDisplay, lang: string): string {
  const comma = usesDecimalComma(lang);
  const { per, name: unit } = plainUnit(u);
  const digits = Math.ceil(2 + Math.log10(per));
  const len = (mm: number): string => num(mm / per, digits, comma);
  const list = (x: readonly string[]): string => text(x.map((s) => (isAppName(s) ? uiText(s) : s)).join(' / '));
  const bored = l.rows.some((r) => r.bores);
  const slotted = l.rows.some((r) => r.slots);
  return table(
    ['번호', '이름', '개수', '길이', '폭', '두께', '단위', '재질', '옆면 재질', '태그', '관통 구멍', '홈 깊이', '비고', ...(bored ? ['옆면 구멍'] : []), ...(slotted ? ['옆면 홈'] : [])],
    l.rows.map((r, i) => [
      String(i + 1),
      list(r.names),
      String(r.count),
      ...r.size.map(len),
      text(unit),
      list(r.mats),
      list(r.edges),
      list(r.tags),
      String(r.holes),
      text(r.depths.map(len).join(' / ')),
      text([r.twin === undefined ? '' : `${r.twin + 1}번과 거울 모양`, tieNote(r) ?? '', r.side ? sideNote(r) : '', r.slope ? '옆면이 비스듬함(가장 바깥이 윤곽)' : '', r.tilt ? '넓은 면에 비스듬히 깎인 데가 있음(윤곽에 없음)' : '', r.cavity ? '속에 막힌 빈 데가 있음(크기는 바깥, 윤곽에 없음)' : ''].filter(Boolean).map(uiText).join(' · ')),
      ...(bored ? [text(boreTexts(r, r.bores ?? [], len, unit, ' / ').map(mixText).join(' · '))] : []),
      ...(slotted ? [text(slotTexts(r, r.slots ?? [], len, unit, ' / ').map(mixText).join(' · '))] : []),
    ]),
    comma,
  );
}

export class PlatesView {
  private maker: MeshMaker | null = null;
  private failed: Mixed | null = null;
  private file: MeshFile | null = null;
  private list: PlateList | null = null;
  /** 찾는 범위: 다각형을 원으로 바꿔 다시 찾을 때는 처음 범위 그대로 */
  private scope: MeshScope | null = null;
  private picked = false;
  private guess = false;
  /** 지금 줄(부품 줄, 그 뒤에 판이 아닌 것의 줄. -1 = 없음)과 그때 고른 것 */
  private at = -1;
  private sel: Selection | null = null;
  private going = false;
  private shown = ROWS;
  private said: Mixed[] = [];
  private body: HTMLElement | null = null;
  /** 노드 → 줄(여러 줄에 걸친 노드는 -1) */
  private rowOf = new Map<number, number>();
  private readonly nest: NestView;
  private readonly joins: JoinsView;
  private nesting = false;
  private readonly labels: LabelView;
  private labeling = false;

  constructor(
    private readonly host: PlatesHost,
    private readonly d: SkpDoc,
  ) {
    this.nest = new NestView(host, d);
    this.joins = new JoinsView(host, d);
    this.labels = new LabelView(d, (row) => this.nest.free(row));
  }

  /** 찾는다. again: 범위는 그대로 */
  async start(again = false): Promise<void> {
    const { d, host } = this;
    this.halt();
    if (this.at >= 0 || this.joins.at >= 0) host.select(null);
    this.at = -1;
    this.file = this.list = this.failed = null;
    this.nest.set(null);
    this.joins.set(null);
    this.labels.set(null);
    this.said = [];
    this.shown = ROWS;
    this.rowOf.clear();
    if (!again || !this.scope) {
      const sel = this.picked ? d.selection : null;
      this.scope = this.picked && !sel ? null : exportScope(d, { sel, pictures: false, edges: false });
    }
    if (!this.scope) this.failed = ['고른 것이 없습니다. 3D 보기나 구성 탭에서 고른 뒤 다시 누르세요.'];
    else if (scopeEmpty(d, this.scope)) this.failed = [this.picked ? '고른 것에 저장할 수 있는 보이는 면이 없습니다.' : '화면에 저장할 수 있는 면이 없습니다.'];
    if (this.failed || !this.scope) return host.show(true);
    const maker = (this.maker = new MeshMaker());
    host.show(true);
    let file: MeshFile | null = null;
    try {
      file = await maker.make(
        new File([d.source!], d.name),
        { format: 'dxf' },
        (f) => {
          const bar = this.body?.querySelector('progress');
          if (bar && this.maker === maker) bar.value = f;
        },
        { ...this.scope, plates: { label: uiText('{0}개 · 두께 {1}'), loose: uiText('모형에 바로 놓인 형상'), guess: this.guess } },
      );
    } catch (e) {
      if (this.maker !== maker) return;
      this.failed = e instanceof MeshRefused ? e.failure.text : errorParts(e);
    }
    if (this.maker !== maker) return;
    this.halt();
    if (file) {
      if (typeof file.plates === 'object') {
        this.list = file.plates;
        this.file = file;
        this.nest.set(this.list, file.shapes);
        this.joins.set(this.list);
        this.labels.set(this.list, file.shapes);
        this.lines().forEach((l, i) => {
          // 568차: 빈 데의 벽은 그 판의 일부라, 그 그룹을 고르면 판의 줄을 표시한다
          if ('why' in l && l.why === 'void') return;
          const { nodes, bits = [] } = l;
          for (const n of nodes) this.rowOf.set(n, i);
          for (const { node } of bits) this.rowOf.set(node, (this.rowOf.get(node) ?? i) === i ? i : -1);
        });
      } else this.failed = ['모형이 커서 구성 나무가 없어 부품을 나눌 수 없습니다.'];
    }
    const open = !!this.body?.isConnected && host.doc()?.panelTab === 'plates';
    host.show();
    // 다른 탭이나 닫은 패널에서 기다렸으면 끝난 것을 알린다
    if (!open) host.notify(this.failed ? 'error' : 'info', ['판 부품 목록'], this.failed ?? this.summary());
  }

  private halt(): void {
    const m = this.maker;
    this.maker = null;
    m?.release();
  }

  /** 도는 일을 멈추고 놓는다(다른 문서를 열 때) */
  drop(): void {
    this.halt();
    this.nest.set(null);
    this.joins.set(null);
    this.labels.set(null);
    this.at = -1;
    this.list = this.file = null;
  }

  stop(): void {
    const { d, host } = this;
    const lit = this.at >= 0 || this.joins.at >= 0;
    this.drop();
    delete d.plates;
    if (d.panelTab === 'plates') d.panelTab = 'info';
    if (lit) host.select(null);
    host.show();
  }

  /** 줄마다의 노드(부품 줄 → 판이 아닌 것의 줄) */
  private lines(): (PlateList['rows'] | PlateList['other'])[number][] {
    return this.list ? [...this.list.rows, ...this.list.other] : [];
  }
  /** 고른 것이 든 줄(없거나 여럿이면 -1). 면을 골랐으면 그 면이 든 덩이로 찾는다 */
  private find(sel: Selection | null): number {
    if (sel?.kind === 'face')
      return this.lines().findIndex(({ bits = [] }) => bits.some(({ tris }) => {
        for (let k = 0; k < tris.length; k += 3) if (tris[k] === sel.item && sel.start >= tris[k + 1]! && sel.start < tris[k + 1]! + tris[k + 2]!) return true;
        return false;
      }));
    const n = selectedNode(this.d, sel);
    return (n === null ? undefined : this.rowOf.get(n)) ?? -1;
  }

  /** 고른 것을 칠한 뒤(app.ts paintSelection): 줄을 눌렀으면 그 부품들을 모두, 다른 것을 골랐으면 그것이 든 줄을 표시한다 */
  paint(sel: Selection | null): void {
    const { d } = this;
    if (!this.list) return;
    if (!this.going && (!sel || sel !== this.sel)) {
      if (sel !== d.selection) return;
      this.joins.clear();
      this.at = this.find(sel);
      this.sel = sel;
      this.mark();
      return;
    }
    const v = this.host.viewer();
    const { nodes = [], bits } = this.joins.at < 0 ? (this.lines()[this.at] ?? {}) : this.joins.parts(this.joins.at);
    if (!v || (nodes.length < 2 && !bits)) return;
    const ids = litIds(d, nodes);
    v.highlight(ids.length ? ids : null);
    const lit = litRanges(d, nodes) ?? new Map<string, IndexRange[]>();
    const more = new Map<string, IndexRange[]>();
    for (const { tris } of bits ?? [])
      for (let k = 0; k < tris.length; k += 3) {
        const id = d.scene.meshes[tris[k]!]!.id;
        const l = more.get(id);
        const run = { start: tris[k + 1]!, count: tris[k + 2]! };
        if (l) l.push(run);
        else more.set(id, [run]);
      }
    for (const [id, l] of more) lit.set(id, normalizeRanges([...(lit.get(id) ?? []), ...l]));
    v.highlightRanges(lit.size ? lit : null);
  }

  private go(k: number): void {
    this.joins.clear();
    this.at = k;
    this.light(this.lines()[k]!);
  }
  /** 571차: 붙는 자리의 줄 */
  private goJoin(k: number): void {
    this.at = -1;
    this.joins.show(k);
    this.light(this.joins.parts(k));
  }
  private light({ nodes, bits }: Pick<PlateRow, 'nodes' | 'bits'>): void {
    this.sel = nodes.length === 1 && !bits ? nodeSelection(this.d, nodes[0]!) : null;
    this.going = true;
    this.host.select(this.sel);
    this.going = false;
    this.mark();
  }

  /** 지금 줄만 다시 표시한다(목록·초점은 그대로) */
  private mark(): void {
    for (const b of this.body?.querySelectorAll<HTMLElement>('.plate-row') ?? [])
      if (Number(b.dataset.row) === this.at) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
  }

  private summary(): Mixed {
    const { rows } = this.list!;
    return rows.length ? [`판 부품 ${fmtCount(rows.length)}종, 모두 ${fmtCount(rows.reduce((n, r) => n + r.count, 0))}개`] : ['판으로 볼 수 있는 부품이 없습니다.'];
  }

  // ───────────────────────── 탭 ─────────────────────────

  render(body: HTMLElement): void {
    this.body = body;
    const { failed, list } = this;
    const busy = !!this.maker;
    const btn = (label: string, run: () => void, name: string): HTMLButtonElement => {
      const b = h('button', { class: `mini-btn ${name}` }, label);
      b.addEventListener('click', run);
      return b;
    };
    const radio = (): HTMLInputElement => h('input', { type: 'radio', name: 'plates-scope' });
    const check = (): HTMLInputElement => h('input', { type: 'checkbox' });
    const opt = (type: 'radio' | 'checkbox', label: string, on: boolean, set: (on: boolean) => void): HTMLElement => {
      const x = type === 'radio' ? radio() : check();
      x.checked = on;
      x.disabled = busy;
      x.addEventListener('change', () => set(x.checked));
      return h('label', { class: 'prow opt' }, x, h('span', { class: 'name' }, label));
    };
    const status = h('p', { class: 'cmp-status', role: failed ? 'alert' : 'status' });
    if (failed || list) {
      status.setAttribute('data-i18n-skip', '');
      status.append(...mixNodes(failed ?? this.summary()));
    } else if (busy) status.textContent = '판 부품 찾는 중…';
    const notes: string[] = [];
    if (list?.rough) notes.push(`원이 아닌 휜 곳 ${fmtCount(list.rough)}개는 꺾은선으로 저장합니다.`);
    if (list?.guessed) notes.push(this.guess ? `다각형 ${fmtCount(list.guessed)}개를 원·호로 저장합니다.` : `원처럼 그려진 다각형이 ${fmtCount(list.guessed)}개 있습니다. 파일에 원으로 적혀 있지 않아 꺾은선으로 저장합니다.`);
    const { notice, warnings = [] } = this.file ?? {};
    const nest = list?.rows.length ? btn('원판에 앉히기', () => this.toggleNest(), 'plate-nest') : null;
    nest?.setAttribute('aria-expanded', String(this.nesting));
    const tags = nest && btn('이름표 인쇄', () => this.toggleLabels(), 'plate-labels');
    tags?.setAttribute('aria-expanded', String(this.labeling));
    body.append(
      section(
        '판 부품',
        h(
          'div',
          { role: 'radiogroup', 'aria-label': '담을 것' },
          opt('radio', '화면에 보이는 것만', !this.picked, () => this.pick(false)),
          opt('radio', '고른 것만', this.picked, () => this.pick(true)),
        ),
        opt('checkbox', '원처럼 그려진 다각형을 원·호로', this.guess, (on) => {
          this.guess = on;
          void this.start(true);
        }),
        status,
        busy ? h('progress', { max: 1, 'aria-label': '판 부품 찾는 중…', style: 'width:100%' }) : null,
        ...notes.map((x) => hint(x)),
        ...[...(notice ? [notice.title, notice.text] : []), ...warnings].map((m) => h('p', { class: 'hint', 'data-i18n-skip': '' }, ...mixNodes(m))),
        h(
          'div',
          { class: 'file-acts' },
          list?.rows.length ? btn('DXF 저장', () => this.saveDxf(), 'plate-dxf') : null,
          list?.rows.length ? btn('CSV 받기', () => this.saveCsv(), 'plate-csv') : null,
          nest,
          tags,
          busy ? null : btn('다시 찾기', () => void this.start(), 'plate-again'),
          btn(busy ? '취소' : '목록 닫기', () => this.stop(), 'plate-off'),
        ),
        h('div', { class: 'plate-said', role: 'status', 'data-i18n-skip': '' }),
      ),
    );
    this.say();
    if (nest && this.nesting) this.nest.render(body);
    if (tags && this.labeling) this.labels.render(body);
    if (list) this.renderRows(body, list);
    this.joins.render(body, (k) => this.goJoin(k));
    if (!busy)
      body.append(
        section(
          '찾는 방법',
          hint('나란한 넓은 두 면과 그 사이 옆면으로 닫힌 그룹·컴포넌트를 판으로 봅니다. 안에 다른 그룹이 들었으면 안쪽 것마다 따로 봅니다.'),
          hint('한 그룹 안에 그린 것과 그룹에 넣지 않은 것은 서로 떨어진 덩이마다 따로 봅니다. 맞닿아 변을 함께 쓰는 판은 나눌 수 없어 한 덩이로 봅니다.'),
          hint('돌리거나 뒤집어 포개지고 재질까지 같은 것을 한 줄로 묶습니다. 0.1 mm보다 작은 차이는 같은 것으로 봅니다. 거울로만 맞는 것은 다른 부품입니다.'),
          hint('긴 쪽을 길이로 적습니다. 나뭇결 방향은 파일에 없으므로 재단하기 전에 확인하세요.'),
          hint('DXF에는 부품마다 하나씩 실제 크기로 줄지어 놓습니다. 재료를 아끼는 배치는 「원판에 앉히기」에서 합니다.'),
          hint('구멍은 도면층 HOLES에, 홈과 막힌 구멍은 깊이를 붙인 도면층(POCKET, 뒷면은 BACK)에 둡니다. 번호와 이름, 개수, 두께는 도면층 TEXT에 적습니다.'),
        ),
      );
  }

  /** 재단 배치 묶음을 펴고 접는다. 펴면 첫 칸으로 */
  private toggleNest(): void {
    this.nesting = !this.nesting;
    if (!this.nesting) this.nest.stop();
    this.host.show();
    if (this.nesting) this.body?.querySelector<HTMLElement>('.nest-input')?.focus();
  }

  /** 571차: 이름표 묶음을 펴고 접는다 */
  private toggleLabels(): void {
    this.labeling = !this.labeling;
    this.host.show();
    if (this.labeling) this.body?.querySelector<HTMLElement>('.label-form .nest-input')?.focus();
  }

  private pick(on: boolean): void {
    this.picked = on;
    void this.start();
  }

  private renderRows(body: HTMLElement, l: PlateList): void {
    const line = (k: number, ...parts: HTMLElement[]): HTMLElement => {
      const b = h('button', { class: 'cmp-row plate-row', 'data-row': k }, ...parts);
      b.addEventListener('click', () => this.go(k));
      return b;
    };
    const ul = h('ul', {});
    const add = (k: number): HTMLElement => {
      const r = l.rows[k]!;
      const b = line(
        k,
        h('span', { class: 'cmp-what' }, `${k + 1}`),
        h('span', { class: 'cmp-name', 'data-i18n-skip': '' }, ...mixNodes(names(r))),
        h('span', { class: 'count' }, `${fmtCount(r.count)}개`),
        h('small', { 'data-i18n-skip': '' }, ...mixNodes(joinMixed(plateDetails(r, this.d.units)))),
      );
      ul.append(h('li', {}, b));
      return b;
    };
    const n = Math.min(this.shown, l.rows.length);
    for (let i = 0; i < n; i++) add(i);
    const more = moreBtn(l.rows.length, n, ROWS, (from, to) => {
      this.shown = to;
      const first = add(from);
      for (let i = from + 1; i < to; i++) add(i);
      this.mark();
      return first;
    });
    if (n) body.append(groupSection('부품', h('div', { class: 'cmp-list' }, hint('줄을 누르면 3D 보기에서 그 부품을 모두 강조합니다.'), l.rows.some((r) => r.bores) ? hint('옆면 구멍의 변과 끝은 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽입니다. DXF에는 위에서 본 네모로 도면층 SIDE에 두고, 도면층 이름 끝에 앞면에서 구멍 가운데까지의 거리를 붙입니다.') : null, l.rows.some((r) => r.slots?.some((x) => !x.round)) ? hint('옆면 홈과 네모난 구멍도 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽으로 적습니다. DXF에는 위에서 본 네모로 도면층 SLOT에 두고, 도면층 이름 끝에 앞면에서 홈의 가까운 벽까지의 거리와 폭(W)을 붙입니다.') : null, l.rows.some((r) => r.slots?.some((x) => x.round === true)) ? hint('끝이 둥근 홈(도미노 등)도 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽으로 적고, 길이는 둥근 끝에서 끝까지입니다. DXF에는 위에서 본 네모로 도면층 OBLONG에 두고, 도면층 이름 끝에 앞면에서 홈의 가까운 벽까지의 거리와 폭(W)을 붙입니다.') : null, l.rows.some((r) => r.slots?.some((x) => x.round === 'end' && !x.tip)) ? hint('한쪽 끝만 둥근 홈(판의 끝에서 들어와 멈춘 것)도 긴 쪽을 가로로, 앞면이 보이게 놓은 모양(DXF)에서 본 쪽으로 적고, 길이는 판의 끝에서 둥근 끝까지입니다. DXF에는 위에서 본 네모로 도면층 HALFROUND에 두고, 도면층 이름 끝에 앞면에서 홈의 가까운 벽까지의 거리와 폭(W)을 붙입니다.') : null, l.rows.some((r) => r.slots?.some((x) => x.tip)) ? hint('두 끝이 막히고 한쪽만 둥근 홈의 길이는 곧은 끝에서 둥근 끝까지입니다. DXF에는 위에서 본 네모로 도면층 HALFROUND에 둡니다.') : null, l.rows.some((r) => r.slots?.some((x) => x.round === 'floor')) ? hint('바닥이 둥근 홈은 바닥이 반원이고, 깊이는 가장 깊은 데까지입니다. DXF에는 위에서 본 네모로 도면층 ROUNDBOTTOM에 둡니다.') : null, l.rows.some((r) => tieNote(r)) ? hint('서로 이어진 홈과 구멍(단이 진 홈, 모퉁이를 돌아 이어진 홈 등)은 저마다 옆면에서 곧게 판 것으로 나눠 적고 「이어짐」을 붙입니다. 깊이는 모두 옆면에서 잰 값이라, 적힌 것을 모두 파내면 모형과 같아집니다. DXF에도 저마다 따로 둡니다.') : null, ul, more)));
    if (l.other.length)
      body.append(
        groupSection(
          '판이 아니어서 넣지 않은 것',
          h('div', { class: 'cmp-list' }, l.other.some((o) => o.why === 'void') ? hint('막힌 빈 데의 안쪽 벽은 다른 덩이의 속에 통째로 들었고 면이 그 덩이와 반대쪽을 보는 것입니다. 따로 넣은 판이면 SketchUp에서 그룹으로 묶어 저장하면 부품으로 셉니다.') : null, h('ul', {}, ...l.other.map((o, i) => h('li', {}, line(l.rows.length + i, h('span', { class: 'cmp-name' }, WHYS[o.why]), h('span', { class: 'count' }, `${fmtCount(o.count)}개`)))))),
        ),
      );
    this.mark();
  }

  /** 저장한 것을 알린다 */
  private say(): void {
    this.body?.querySelector('.plate-said')?.replaceChildren(...this.said.map((m) => h('p', { class: 'hint' }, ...mixNodes(m))));
  }

  private saveDxf(): void {
    const { size, unit } = this.list!;
    const { blob } = this.file!;
    const name = nameOf(this.d.name, '-panels.dxf');
    downloadBlob(blob, name);
    const [w, t] = size.map((v) => fmtNum(v, unit === 'mm' ? 2 : 4));
    this.said = [[F(name)], [`실제 크기 ${w} × ${t} ${unit === 'in' ? 'in' : 'mm'} · ${formatBytes(blob.size)}`]];
    this.say();
    this.host.track('dxf');
  }

  private saveCsv(): void {
    const name = nameOf(this.d.name, '-panels.csv');
    save(platesCsv(this.list!, this.d.units, document.documentElement.lang), name);
    this.said = [[F(name)]];
    this.say();
    this.host.track('csv');
  }
}
